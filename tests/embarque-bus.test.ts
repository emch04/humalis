import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererMicrologiciel, verifierPourCarte } from '../src/cibles/carte/projet.js';
import { avecReperes, appliquerLignesHumalis } from '../src/cibles/lignes-humalis.js';
import { programme } from './analyse/aide.js';
import { dossierDEssai } from './aide-installation.js';

// Les bus et les pilotes (niveau 2 de l'embarqué, validé par le responsable le 1er déc. 2026) : la lecture, les règles, la carte
// simulée (des composants i2c imités par le scénario, une liaison série qui reçoit des lignes), et ESP-IDF.

const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;
const racine = dossierDEssai('embarque-bus');
mkdirSync(racine, { recursive: true });
const e = ' ';
const premiereErreur = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)[0] ?? '';

const BRANCHEMENTS = [
  'branchements :',
  '>led sur la broche 2 en sortie',
  '>bus i2c capteurs : donnees 8, horloge 9, a 400 kilohertz',
  '>bus spi ecran : horloge 12, donnees 11, retour 13, choix 10, a 20 megahertz',
  '>liaison serie gps : emission 17, reception 18, a 9600 bauds',
  '>thermo sur le bus capteurs en tmp102',
  '>position sur la liaison gps en nmea',
  '',
];
const PILOTES = [
  'pilote tmp102 sur i2c a l\'adresse 0x48 :',
  '>lectures : nombre',
  '',
  '>fonction preparer :',
  '>>ecrire [0xF4, 0x27]',
  '',
  '>fonction temperature rend degres celsius :',
  '>>lire 2 octets au registre 0x00 dans brut',
  '>>changer lectures par lectures + 1',
  '>>variable brute = entier de brut 1 a 2, poids fort d\'abord, signe',
  '>>rendre (quotient de brute par 16) * 0,0625 degres celsius',
  '',
  '>fonction combien rend nombre :',
  '>>rendre lectures',
  '',
  'pilote nmea sur liaison serie :',
  '>phrases : nombre',
  '',
  '>fonction phrase_suivante rend texte :',
  '>>lire une ligne dans phrase',
  '>>changer phrases par phrases + 1',
  '>>rendre phrase',
  '',
];
const DEMARRAGE = ['micrologiciel pour "esp32-s3" :', '>thermo.preparer()', '>ecrire "AT\\r\\n" sur gps'];
const fichier = (...taches: string[]) => programme(...BRANCHEMENTS, ...PILOTES, ...taches, '', ...DEMARRAGE);

function simuler(source: string, scenario: string) {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  expect(verifierPourCarte(r.application!, 'm.humalis')).toEqual([]);
  const dossier = mkdtempSync(join(racine, 'sim-'));
  const produits = avecReperes(() => genererMicrologiciel(r.application!, { nom: 'm', source: 'm.humalis', simulee: true }));
  for (const [chemin, contenu] of appliquerLignesHumalis(produits, { fichiers: ['m.humalis'], versLesSources: '..', dossierAbsolu: dossier, lire: () => source })) writeFileSync(join(dossier, chemin), contenu);
  const cc = spawnSync(compilateurC, ['-O1', '-g', '-std=c11', '-pthread', '-Wall', '-Wextra', '-DH_CARTE', '-DH_CARTE_SIMULEE', '-o', 'micrologiciel', 'programme.c', 'humalis.c', 'carte-simulee.c', '-lm'], { cwd: dossier, encoding: 'utf8' });
  expect(cc.stderr).not.toMatch(/warning|error/);
  expect(cc.status).toBe(0);
  writeFileSync(join(dossier, 'scenario.txt'), scenario);
  return spawnSync(join(dossier, 'micrologiciel'), ['scenario.txt'], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
}

describe('les bus et les pilotes : les règles', () => {
  it('un micrologiciel avec bus, appareils et pilotes se lit et s’analyse', () => {
    const r = compiler(fichier('tache mesure toutes les 1 seconde :', '>variable t = thermo.temperature()', '>afficher "{t}"'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
    const m = r.application!.micrologiciel!;
    expect(m.bus.map((b) => [b.nom, b.genre, b.frequence])).toEqual([['capteurs', 'i2c', 400_000], ['ecran', 'spi', 20_000_000], ['gps', 'serie', 9600]]);
    expect(m.appareils).toEqual([expect.objectContaining({ nom: 'thermo', bus: 'capteurs', pilote: 'tmp102', adresse: 0x48 }), expect.objectContaining({ nom: 'position', bus: 'gps', pilote: 'nmea' })]);
    expect(r.application!.pilotes!.map((p) => [p.nom, p.genre, p.fonctions.map((f) => f.nom)])).toEqual([['tmp102', 'i2c', ['preparer', 'temperature', 'combien']], ['nmea', 'serie', ['phrase_suivante']]]);
  });

  it('les bus, les appareils et leurs pilotes sont vérifiés', () => {
    expect(premiereErreur(programme('branchements :', '>led sur la broche 8 en sortie', '>bus i2c capteurs : donnees 8, horloge 9, a 400 kilohertz', '', 'micrologiciel pour "esp32-s3" :', '>allumer led'))).toContain('la broche 8 est déjà prise par « led »');
    expect(premiereErreur(programme('branchements :', '>bus i2c capteurs : donnees 8, horloge 9, a 4 megahertz', '', 'micrologiciel pour "esp32-s3" :', '>attendre 1 seconde'))).toContain('la fréquence d\'un bus i2c va de 1 kilohertz à 1 megahertz');
    expect(premiereErreur(programme('branchements :', '>bus i2c capteurs : donnees 8, a 400 kilohertz', '', 'micrologiciel pour "esp32-s3" :', '>attendre 1 seconde'))).toContain('il manque la broche « horloge »');
    expect(premiereErreur(fichier().replace('thermo sur le bus capteurs en tmp102', 'thermo sur le bus capteurs en bmp180'))).toContain('le pilote « bmp180 » n\'existe pas');
    expect(premiereErreur(fichier().replace('position sur la liaison gps en nmea', 'position sur la liaison gps en tmp102'))).toContain('« tmp102 » est un pilote i2c : « gps » est une liaison série');
    expect(premiereErreur(fichier('tache mesure :', '>afficher thermo.humidite()'))).toContain('le pilote « tmp102 » n\'a pas de fonction « humidite » ; ses fonctions : preparer, temperature, combien');
    expect(premiereErreur(fichier('tache a1 :', '>afficher thermo.temperature()', '', 'tache a2 :', '>afficher thermo.combien()'))).toContain('« thermo » s\'emploie dans les tâches « a1 » et « a2 » : un appareil (et une liaison série) appartient à une seule tâche');
    expect(premiereErreur(fichier('quand thermo monte :', '>basculer led'))).toBeTruthy();
    expect(premiereErreur(fichier('toutes les 1 seconde :', '>ecrire [1] sur capteurs a 0x50'))).toContain('seulement ce qui est court et sûr');
    expect(premiereErreur(fichier('tache t :', '>lire une ligne de capteurs dans x'))).toContain('« lire une ligne » se fait sur une liaison série');
    expect(premiereErreur(fichier('tache t :', '>ecrire "texte" sur capteurs a 0x50'))).toContain('envoie une liste d\'octets');
  });
});

describe.skipIf(!ccPresent)('les bus sur la carte simulée', { timeout: 60_000 }, () => {
  it('un pilote i2c, une écriture et une lecture de registres, un échange spi, une liaison série qui reçoit des lignes', () => {
    const r = simuler(
      fichier(
        'tache mesure toutes les 500 millisecondes :',
        '>variable t = thermo.temperature()',
        '>variable n = thermo.combien()',
        '>afficher "température : {t} ({n} lectures)"',
        '>ecrire [0xAA] sur capteurs a 0x50',
        '>lire 4 octets de capteurs a 0x50 au registre 0x10 dans brut',
        '>afficher "{joindre brut avec " "}"',
        '>echanger [0x01, 0x02] avec ecran dans retour',
        '>afficher "{nombre de retour} octets reçus"',
        '',
        'tache lecteur :',
        '>pour chaque i de 1 a 2 :',
        '>>afficher position.phrase_suivante()',
      ),
      [
        '0 ms : capteurs a 0x48, registre 0x00 = [0x19, 0x00]',
        '0 ms : capteurs a 0x50, registre 0x10 = [1, 2, 3, 4]',
        '300 ms : gps recoit "$GPGGA,123519,4807.038,N"',
        '600 ms : capteurs a 0x48, registre 0x00 = [0x1A, 0x80]',
        '700 ms : gps recoit "$GPRMC,123520"',
        'fin a 1 seconde',
        '',
      ].join('\n'),
    );
    expect(r.stderr).toBe('');
    expect(r.stdout).toBe(
      [
        '[0 ms] capteurs → 0x48 : F4 27',
        '[0 ms] gps → "AT\\r\\n"',
        `[0 ms] température : 25${e}°C (1 lectures)`,
        '[0 ms] capteurs → 0x50 : AA',
        '[0 ms] 1 2 3 4',
        '[0 ms] ecran → 01 02',
        '[0 ms] 2 octets reçus',
        '[300 ms] $GPGGA,123519,4807.038,N',
        `[500 ms] température : 25${e}°C (2 lectures)`,
        '[500 ms] capteurs → 0x50 : AA',
        '[500 ms] 1 2 3 4',
        '[500 ms] ecran → 01 02',
        '[500 ms] 2 octets reçus',
        '[700 ms] $GPRMC,123520',
        '[1000 ms] fin de la simulation',
        '',
      ].join('\n'),
    );
  });

  it('un composant qui ne répond pas est une erreur qui dit le bus et l’adresse', () => {
    const r = simuler(fichier('tache t toutes les 1 seconde :', '>lire 1 octets de capteurs a 0x51 dans brut'), 'fin a 500 ms\n');
    expect(r.stdout).toContain('[0 ms] Erreur dans la tâche « t », ligne');
    expect(r.stdout).toContain(': le bus « capteurs » : rien ne répond à l\'adresse 0x51.');
  });
});

describe('les bus dans ESP-IDF', () => {
  const idf = process.env.HUMALIS_ESP_IDF || process.env.IDF_PATH;
  it.skipIf(!idf || !existsSync(join(idf ?? '', 'tools', 'idf.py')))('le micrologiciel avec ses bus se compile pour l’ESP32-S3', () => {
    const r = compiler(fichier('tache mesure toutes les 500 millisecondes :', '>afficher thermo.temperature()', '>echanger [1] avec ecran dans retour', '', 'tache lecteur :', '>afficher position.phrase_suivante()'));
    const dossier = mkdtempSync(join(racine, 'idf-'));
    for (const [chemin, contenu] of genererMicrologiciel(r.application!, { nom: 'bus', source: 'm.humalis', simulee: false })) {
      mkdirSync(join(dossier, chemin, '..'), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    const script = `. "${idf}/export.sh" >/dev/null 2>&1 && idf.py set-target esp32s3 >/dev/null && idf.py build`;
    const fini = spawnSync('bash', ['-c', script], { cwd: dossier, encoding: 'utf8', timeout: 900_000, env: { ...process.env, IDF_TOOLS_PATH: process.env.IDF_TOOLS_PATH || `${process.env.HOME ?? ''}/.espressif` } });
    expect(fini.status, fini.stdout.slice(-4000) + fini.stderr.slice(-2000)).toBe(0);
    expect(existsSync(join(dossier, 'build', 'bus.bin'))).toBe(true);
  }, 900_000);
});
