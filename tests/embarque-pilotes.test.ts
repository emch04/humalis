import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compilerProjet } from '../src/fichiers.js';
import { genererMicrologiciel, verifierPourCarte } from '../src/cibles/carte/projet.js';
import { dossierDEssai } from './aide-installation.js';

// Les pilotes du paquet officiel @humalis/pilotes (paquets/@humalis/pilotes/) : de vrais composants, essayés sur la carte simulée avec des
// registres tirés de leur fiche technique. La compensation du BME280 est refaite ici, en JavaScript, pour comparer.

const ccPresent = spawnSync(process.env.CC || 'cc', ['--version'], { encoding: 'utf8' }).status === 0;
const racine = dossierDEssai('embarque-pilotes');
mkdirSync(racine, { recursive: true });

/** Un projet : le fichier principal (dans exemples/, qui trouve paquets/ au-dessus), compilé et lancé sur la carte simulée. */
function compilerAvecPaquets(source: string) {
  const lire = (chemin: string) => {
    if (chemin === 'exemples/essai.humalis') return source;
    try {
      return readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8');
    } catch {
      return undefined;
    }
  };
  const r = compilerProjet('exemples/essai.humalis', lire);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  expect(verifierPourCarte(r.application!, 'essai.humalis')).toEqual([]);
  return r;
}

function simulerProjet(source: string, scenario: string) {
  const r = compilerAvecPaquets(source);
  const dossier = mkdtempSync(join(racine, 'p-'));
  const produits = genererMicrologiciel(r.application!, { nom: 'essai', source: 'essai.humalis', simulee: true });
  for (const [chemin, contenu] of produits) {
    mkdirSync(join(dossier, chemin, '..'), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  const maj = produits.has('hm-mldsa.c') ? ['-DHC_AVEC_OTA', '-I.', 'hm-mldsa.c'] : [];
  const cc = spawnSync(process.env.CC || 'cc', ['-O1', '-std=c11', '-pthread', '-Wall', '-Wextra', '-DH_CARTE', '-DH_CARTE_SIMULEE', '-o', 'micrologiciel', 'programme.c', 'humalis.c', 'carte-simulee.c', ...maj, '-lm'], { cwd: dossier, encoding: 'utf8' });
  expect(cc.stderr).not.toMatch(/warning|error/);
  writeFileSync(join(dossier, 'scenario.txt'), scenario);
  return spawnSync(join(dossier, 'micrologiciel'), ['scenario.txt'], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
}

const hexa = (o: number[]) => `[${o.map((x) => `0x${x.toString(16).toUpperCase().padStart(2, '0')}`).join(', ')}]`;
const le16 = (v: number) => [v & 0xff, (v >> 8) & 0xff];

// L'étalonnage et les mesures d'exemple de la fiche technique de Bosch (et une humidité plausible).
const T = [27504, 26435, -1000];
const P = [36477, -10685, 3024, 2855, 140, -7, 15500, -14600, 6000];
const H = { h1: 75, h2: 362, h3: 0, h4: 324, h5: 50, h6: 30 };
const brut = { t: 519888, p: 415148, h: 31565 };

/** La compensation de la fiche technique (section 8.1), en JavaScript. */
function compenser() {
  const [t1, t2, t3] = T as [number, number, number];
  const [p1, p2, p3, p4, p5, p6, p7, p8, p9] = P as [number, number, number, number, number, number, number, number, number];
  const a1 = (brut.t / 16384 - t1 / 1024) * t2;
  const a2 = (brut.t / 131072 - t1 / 8192) * (brut.t / 131072 - t1 / 8192) * t3;
  const fin = a1 + a2;
  let v1 = fin / 2 - 64000;
  let v2 = (v1 * v1 * p6) / 32768;
  v2 = v2 + v1 * p5 * 2;
  v2 = v2 / 4 + p4 * 65536;
  v1 = ((p3 * v1 * v1) / 524288 + p2 * v1) / 524288;
  v1 = (1 + v1 / 32768) * p1;
  let p = 1048576 - brut.p;
  p = ((p - v2 / 4096) * 6250) / v1;
  v1 = (p9 * p * p) / 2147483648;
  v2 = (p * p8) / 32768;
  p = p + (v1 + v2 + p7) / 16;
  let h = fin - 76800;
  h = (brut.h - (H.h4 * 64 + (H.h5 / 16384) * h)) * ((H.h2 / 65536) * (1 + (H.h6 / 67108864) * h * (1 + (H.h3 / 67108864) * h)));
  h = h * (1 - (H.h1 * h) / 524288);
  return { t: fin / 5120, p, h: Math.min(100, Math.max(0, h)) };
}

const virgule = (n: number, chiffres: number) => String(Math.round(n * 10 ** chiffres) / 10 ** chiffres).replace('.', ',');

describe.skipIf(!ccPresent)('les pilotes des paquets, sur la carte simulée', { timeout: 60_000 }, () => {
  it('le BME280 : identité, remise à zéro, étalonnage, mesure compensée comme la fiche technique', () => {
    const etalonnage = [...T.flatMap(le16), ...P.flatMap(le16), 0, H.h1];
    const e = [...le16(H.h2), H.h3, (H.h4 >> 4) & 0xff, (H.h4 & 0x0f) | ((H.h5 & 0x0f) << 4), (H.h5 >> 4) & 0xff, H.h6 & 0xff];
    const donnees = [brut.p >> 12, (brut.p >> 4) & 0xff, (brut.p & 0x0f) << 4, brut.t >> 12, (brut.t >> 4) & 0xff, (brut.t & 0x0f) << 4, brut.h >> 8, brut.h & 0xff];
    const source = [
      'utiliser paquet "@humalis/pilotes" version "1.0"',
      '',
      'branchements :',
      '    bus i2c capteurs : donnees 8, horloge 9, a 400 kilohertz',
      '    meteo sur le bus capteurs en bme280',
      '',
      'tache mesure toutes les 1 seconde :',
      '    meteo.mesurer()',
      '    variable t = arrondi de (meteo.temperature() / 1 degres celsius) a 2 chiffres',
      '    variable p = arrondi de (meteo.pression() / 1 pascal) a 2 chiffres',
      '    variable h = arrondi de (meteo.humidite() / 1 pourcent) a 2 chiffres',
      '    afficher "{t} °C ; {p} Pa ; {h} %"',
      '',
      'micrologiciel pour "esp32-s3" :',
      '    meteo.preparer()',
    ].join('\n');
    const scenario = [
      `0 ms : capteurs a 0x76, registre 0xD0 = [0x60]`,
      `0 ms : capteurs a 0x76, registre 0x88 = ${hexa(etalonnage)}`,
      `0 ms : capteurs a 0x76, registre 0xE1 = ${hexa(e)}`,
      `0 ms : capteurs a 0x76, registre 0xF7 = ${hexa(donnees)}`,
      'fin a 500 ms',
      '',
    ].join('\n');
    const r = simulerProjet(source, scenario);
    const attendu = compenser();
    // Les valeurs d'exemple de Bosch : 25,08 °C et 100 653,27 Pa.
    expect(virgule(attendu.t, 2)).toBe('25,08');
    expect(virgule(attendu.p, 2)).toBe('100653,27');
    const milliers = (s: string) => s.replace(/^(\d+)(\d{3})(,|$)/, '$1 $2$3');
    expect(r.stdout).toBe(
      [
        '[0 ms] capteurs → 0x76 : E0 B6',
        '[3 ms] capteurs → 0x76 : F2 01',
        '[3 ms] capteurs → 0x76 : F5 20',
        '[3 ms] capteurs → 0x76 : F4 27',
        `[3 ms] ${virgule(attendu.t, 2)} °C ; ${milliers(virgule(attendu.p, 2))} Pa ; ${virgule(attendu.h, 2)} %`,
        '[500 ms] fin de la simulation',
        '',
      ].join('\n'),
    );
  });

  it('le BME280 refuse un autre composant à son adresse', () => {
    const source = ['utiliser paquet "@humalis/pilotes" version "1.0"', '', 'branchements :', '    bus i2c capteurs : donnees 8, horloge 9, a 400 kilohertz', '    meteo sur le bus capteurs en bme280', '', 'micrologiciel pour "esp32-s3" :', '    meteo.preparer()'].join('\n');
    const r = simulerProjet(source, '0 ms : capteurs a 0x76, registre 0xD0 = [0x58]\nfin a 10 ms\n');
    expect(r.stdout).toContain('Erreur dans le démarrage (micrologiciel)');
    expect(r.stdout).toContain('le composant à cette adresse n\'est pas un BME280 (identité 88, attendu 96)');
  });

  it('le PMS5003 : synchronisation sur 0x42 0x4D, somme de contrôle, trame abîmée refusée et comptée', () => {
    /** Une trame de 32 octets : 0x42 0x4D, la longueur 28, treize mesures, la somme des 30 premiers octets. */
    const trame = (pm1: number, pm25: number, pm10: number, abimee = false) => {
      const mesures = [pm1, pm25, pm10, pm1, pm25, pm10, 1200, 350, 40, 6, 2, 0, 0];
      const debut = [0x42, 0x4d, 0, 28, ...mesures.flatMap((m) => [m >> 8, m & 0xff])];
      const somme = debut.reduce((a, b) => a + b, 0) + (abimee ? 1 : 0);
      return [...debut, somme >> 8, somme & 0xff];
    };
    const source = [
      'utiliser paquet "@humalis/pilotes" version "1.0"',
      '',
      'branchements :',
      '    liaison serie air : emission 17, reception 18, a 9600 bauds',
      '    particules sur la liaison air en pms5003',
      '',
      'tache air :',
      '    pour chaque i de 1 a 3 :',
      '        essayer :',
      '            particules.mesurer()',
      '            afficher "PM1 {particules.pm1() en microgrammes par metre cube} ; PM2,5 {particules.pm25() en microgrammes par metre cube} ; PM10 {particules.pm10() en microgrammes par metre cube}"',
      '        si erreur :',
      '            afficher raison',
      '    variable lues = particules.trames_lues()',
      '    variable refusees = particules.trames_refusees()',
      '    afficher "{lues} trames lues, {refusees} refusée"',
      '',
      'micrologiciel pour "esp32-s3" :',
      '    afficher "prêt"',
    ].join('\n');
    const scenario = [
      // Du bruit avant la première trame : le pilote se synchronise sur 0x42 0x4D.
      `100 ms : air recoit ${hexa([0x00, 0x13, 0x42, ...trame(5, 12, 18)])}`,
      `1100 ms : air recoit ${hexa(trame(6, 14, 20, true))}`,
      `2100 ms : air recoit ${hexa(trame(7, 15, 22))}`,
      'fin a 3 secondes',
      '',
    ].join('\n');
    const r = simulerProjet(source, scenario);
    expect(r.stdout).toBe(
      [
        '[0 ms] prêt',
        `[100 ms] PM1 5\u00a0µg/m³ ; PM2,5 12\u00a0µg/m³ ; PM10 18\u00a0µg/m³`,
        '[1100 ms] trame du PMS5003 abîmée : somme 574 au lieu de 575',
        `[2100 ms] PM1 7\u00a0µg/m³ ; PM2,5 15\u00a0µg/m³ ; PM10 22\u00a0µg/m³`,
        '[2100 ms] 2 trames lues, 1 refusée',
        '[3000 ms] fin de la simulation',
        '',
      ].join('\n'),
    );
  });
});

const exemple = (nom: string) => readFileSync(new URL(`../exemples/${nom}`, import.meta.url), 'utf8');

describe.skipIf(!ccPresent)('l’exemple de la station de mesure, sur la carte simulée', { timeout: 60_000 }, () => {
  it('réglée par Bluetooth, reliée, publie à l’intervalle reçu, refuse un intervalle hors bornes, suit le Wi-Fi', () => {
    const r = simulerProjet(exemple('station-de-mesure.humalis'), exemple('station-de-mesure-scenario.txt'));
    expect(r.stderr).toBe('');
    const lignes = r.stdout.split('\n');
    // Les lignes attendues, dans cet ordre (les notifications Bluetooth, toutes les deux secondes, sont entre elles).
    const attendues = [
      '[3 ms] Station : aucun réseau. Réglez-le par Bluetooth (« Station »).',
      '[3 ms] bluetooth → temperature : CC 09',
      '[3 ms] bluetooth → humidite : 5B 17',
      '[3000 ms] bluetooth ← reseau',
      '[3000 ms] bluetooth ← cle_reseau',
      '[10003 ms] wifi : connecté à « Atelier »',
      '[10003 ms] messagerie : connectée à mqtts://messages.exemple:8883',
      '[12000 ms] Intervalle : 20 s.',
      '[13000 ms] Intervalle refusé : 2 (de 10 à 3600 secondes).',
      '[20003 ms] messagerie → station/temperature : 25.08',
      '[20003 ms] messagerie → station/humidite : 59.79',
      '[20003 ms] messagerie → station/pression : 100653.3',
      '[20003 ms] messagerie → station/pm25 : 13',
      '[24000 ms] wifi : coupé (« Atelier »)',
      '[27000 ms] wifi : revenu (« Atelier »)',
      '[33000 ms] messagerie ← station/commandes : mettre a jour',
      '[36000 ms] fin de la simulation',
    ];
    let k = 0;
    for (const l of lignes) if (l === attendues[k]) k++;
    expect(attendues[k], r.stdout).toBeUndefined();
    // Aucune trame du PMS5003 refusée, aucun tour arrêté par le chien de garde.
    expect(r.stdout).not.toMatch(/abîmée|chien de garde|Erreur/);
  });
});

describe('l’exemple de la station de mesure dans ESP-IDF', () => {
  const idf = process.env.HUMALIS_ESP_IDF || process.env.IDF_PATH;
  it.skipIf(!idf || !existsSync(join(idf ?? '', 'tools', 'idf.py')))('se compile pour l’ESP32-S3', () => {
    const r = compilerAvecPaquets(exemple('station-de-mesure.humalis'));
    const dossier = mkdtempSync(join(racine, 'idf-'));
    for (const [chemin, contenu] of genererMicrologiciel(r.application!, { nom: 'station', source: 'station-de-mesure.humalis', simulee: false })) {
      mkdirSync(join(dossier, chemin, '..'), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    const script = `. "${idf}/export.sh" >/dev/null 2>&1 && idf.py set-target esp32s3 >/dev/null && idf.py build`;
    const fini = spawnSync('bash', ['-c', script], { cwd: dossier, encoding: 'utf8', timeout: 900_000, env: { ...process.env, IDF_TOOLS_PATH: process.env.IDF_TOOLS_PATH || `${process.env.HOME ?? ''}/.espressif` } });
    expect(fini.status, fini.stdout.slice(-5000) + fini.stderr.slice(-2000)).toBe(0);
    expect(existsSync(join(dossier, 'build', 'station.bin'))).toBe(true);
  }, 900_000);
});

describe('le paquet @humalis/pilotes sur une carte', () => {
  it('seuls les pilotes branchés entrent dans le micrologiciel', () => {
    const r = compilerAvecPaquets(
      [
        'utiliser paquet "@humalis/pilotes" version "1.0"',
        '',
        'branchements :',
        '    bus i2c capteurs : donnees 8, horloge 9, a 400 kilohertz',
        '    meteo sur le bus capteurs en bme280',
        '',
        'tache mesure toutes les 1 seconde :',
        '    meteo.mesurer()',
        '',
        'micrologiciel pour "esp32-s3" :',
        '    meteo.preparer()',
        '',
      ].join('\n'),
    );
    const code = [...genererMicrologiciel(r.application!, { nom: 'essai', source: 'essai.humalis', simulee: true }).values()].join('\n');
    expect(code).toMatch(/bme280/);
    expect(code).not.toMatch(/pms5003/);
  });
});
