import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererMicrologiciel, verifierPourCarte } from '../src/cibles/carte/projet.js';
import { avecReperes, appliquerLignesHumalis } from '../src/cibles/lignes-humalis.js';
import { programme } from './analyse/aide.js';
import { dossierDEssai } from './aide-installation.js';

// Le niveau 3 de l'embarqué (validé par le responsable le 1er déc. 2026) : le Wi-Fi, la messagerie (MQTT), le Bluetooth, les
// variables mémorisées dans la flash, le sommeil profond et les variables gardées pendant le sommeil.

const ccPresent = spawnSync(process.env.CC || 'cc', ['--version'], { encoding: 'utf8' }).status === 0;
const racine = dossierDEssai('embarque-connecte');
mkdirSync(racine, { recursive: true });
const e = ' ';
const premiereErreur = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)[0] ?? '';

function simuler(source: string, scenario: string) {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  expect(verifierPourCarte(r.application!, 'm.humalis')).toEqual([]);
  const dossier = mkdtempSync(join(racine, 'sim-'));
  const produits = avecReperes(() => genererMicrologiciel(r.application!, { nom: 'm', source: 'm.humalis', simulee: true }));
  for (const [chemin, contenu] of appliquerLignesHumalis(produits, { fichiers: ['m.humalis'], versLesSources: '..', dossierAbsolu: dossier, lire: () => source })) writeFileSync(join(dossier, chemin), contenu);
  const cc = spawnSync(process.env.CC || 'cc', ['-O1', '-g', '-std=c11', '-pthread', '-Wall', '-Wextra', '-DH_CARTE', '-DH_CARTE_SIMULEE', '-o', 'micrologiciel', 'programme.c', 'humalis.c', 'carte-simulee.c', '-lm'], { cwd: dossier, encoding: 'utf8' });
  expect(cc.stderr).not.toMatch(/warning|error/);
  writeFileSync(join(dossier, 'scenario.txt'), scenario);
  return spawnSync(join(dossier, 'micrologiciel'), ['scenario.txt'], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
}

const STATION = [
  'branchements :',
  '>led sur la broche 2 en sortie',
  '>bouton sur la broche 0 en entree, tiree vers le haut',
  '',
  'variable reseau = "Atelier" avec memorisee en secret',
  'variable cle_reseau = "" avec memorisee en secret',
  'variable intervalle = 30 avec memorisee',
  'variable temperature = 21,5',
  'variable reveils = 0 gardee pendant le sommeil',
  '',
  'messagerie "mqtts://messages.exemple:8883" :',
  '>quand un message arrive sur "station/commandes" :',
  '>>afficher "commande : {message}"',
  '>>si message est egal a "dors" :',
  '>>>dormir 2 secondes',
  '',
  'bluetooth "Station" :',
  '>service "181A" :',
  '>>caracteristique temperature "2A6E" en lecture et en notification',
  '>>caracteristique intervalle "2A21" en lecture et en ecriture',
  '>>caracteristique reseau "FF01" en ecriture',
  '',
  'quand le wifi se coupe :',
  '>eteindre led',
  '',
  'quand le wifi revient :',
  '>allumer led',
  '',
  'tache mesure toutes les 1 seconde :',
  '>publier temperature sur "station/mesures"',
  '>notifier temperature',
  '',
  'micrologiciel pour "esp32-s3" :',
  '>changer reveils par reveils + 1',
  '>afficher "réveil n° {reveils}, intervalle {intervalle} s, réseau {reseau}"',
  '>se connecter au wifi reseau avec cle_reseau',
];

describe('le niveau 3 : les règles', () => {
  it('un micrologiciel connecté se lit, s’analyse et donne sa RI', () => {
    const r = compiler(programme(...STATION));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
    const m = r.application!.micrologiciel!;
    expect(m.messagerie!.abonnements.map((a) => a.sujet)).toEqual(['station/commandes']);
    expect(m.bluetooth!.services[0]!.caracteristiques.map((c) => [c.variable, c.uuid, c.lecture, c.ecriture, c.notification])).toEqual([
      ['temperature', '2A6E', true, false, true],
      ['intervalle', '2A21', true, true, false],
      ['reseau', 'FF01', false, true, false],
    ]);
    expect(m.variables.filter((v) => v.memorisee).map((v) => [v.nom, v.sorte, v.secret ?? false])).toEqual([['reseau', 'texte', true], ['cle_reseau', 'texte', true], ['intervalle', 'nombre', false]]);
    expect(m.variables.find((v) => v.nom === 'reveils')!.gardee).toBe(true);
    expect(m.evenements.map((x) => x.genre)).toEqual(['wifi', 'wifi']);
  });

  it('les actions connectées ont ce qu’il leur faut', () => {
    const sans = (l: string) => programme('branchements :', '>led sur la broche 2 en sortie', '>bouton sur la broche 0 en entree', '>sonde sur la broche 4 en analogique', '', 'variable t = 0', '', 'tache t1 :', `>${l}`, '', 'micrologiciel pour "esp32-s3" :', '>allumer led');
    expect(premiereErreur(sans('publier t sur "a/b"'))).toContain('« publier » envoie à la messagerie : déclarez-la');
    expect(premiereErreur(sans('notifier t'))).toContain('« notifier t » prévient le téléphone qui écoute une caractéristique Bluetooth');
    expect(premiereErreur(sans('dormir 10 metres'))).toContain('« dormir » attend une durée écrite avec son unité');
    expect(premiereErreur(sans('dormir jusqu\'a ce que led descende'))).toContain('la carte se réveille par une entrée ; « led » est une sortie');
    expect(premiereErreur(sans('se connecter au wifi 3 avec "x"'))).toContain('le nom du réseau Wi-Fi est un texte');
    expect(premiereErreur(programme('branchements :', '>led sur la broche 2 en sortie', '', 'variable compte = 0 avec partagee', '', 'micrologiciel pour "esp32-s3" :', '>allumer led'))).toContain('une variable de la carte n\'est pas partagée entre des pages');
    expect(premiereErreur(programme('branchements :', '>led sur la broche 2 en sortie', '', 'messagerie "http://x" :', '>quand un message arrive sur "a" :', '>>allumer led', '', 'micrologiciel pour "esp32-s3" :', '>allumer led'))).toContain('commence par mqtt:// ou mqtts://');
    expect(premiereErreur(programme('branchements :', '>led sur la broche 2 en sortie', '', 'bluetooth "B" :', '>service "181A" :', '>>caracteristique inconnue "2A6E" en lecture', '', 'micrologiciel pour "esp32-s3" :', '>allumer led'))).toContain('la caractéristique « inconnue » montre une variable de la carte');
    expect(premiereErreur(programme('branchements :', '>led sur la broche 2 en sortie', '', 'quand led monte :', '>publier 1 sur "a"', '', 'micrologiciel pour "esp32-s3" :', '>allumer led'))).toBeTruthy();
  });
});

describe.skipIf(!ccPresent)('le niveau 3 sur la carte simulée', { timeout: 60_000 }, () => {
  it('Wi-Fi, messagerie, Bluetooth, flash, sommeil profond et réveil', () => {
    const r = simuler(
      programme(...STATION),
      [
        '500 ms : bluetooth ecrit intervalle = 45',
        '1500 ms : wifi se coupe',
        '1800 ms : wifi revient',
        '2200 ms : messagerie station/commandes recoit "bonjour"',
        '2500 ms : messagerie station/commandes recoit "dors"',
        'fin a 6 secondes',
        '',
      ].join('\n'),
    );
    expect(r.stderr).toBe('');
    // Un nombre publié part avec un point (21.5) : d'autres programmes le lisent.
    const mesure = (t: number) => [`[${t} ms] messagerie → station/mesures : 21.5`, `[${t} ms] bluetooth → temperature : 66 08`];
    expect(r.stdout).toBe(
      [
        '[0 ms] bluetooth : « Station » visible',
        '[0 ms] réveil n° 1, intervalle 30 s, réseau Atelier',
        '[0 ms] wifi : connecté à « Atelier »',
        '[0 ms] messagerie : connectée à mqtts://messages.exemple:8883',
        ...mesure(0),
        '[500 ms] bluetooth ← intervalle',
        ...mesure(1000),
        '[1500 ms] wifi : coupé (« Atelier »)',
        '[1500 ms] led : éteinte',
        '[1800 ms] wifi : revenu (« Atelier »)',
        '[1800 ms] led : allumée',
        ...mesure(2000),
        '[2200 ms] messagerie ← station/commandes : bonjour',
        '[2200 ms] commande : bonjour',
        '[2500 ms] messagerie ← station/commandes : dors',
        '[2500 ms] commande : dors',
        '[2500 ms] la carte dort 2000 ms',
        '[4500 ms] réveil',
        '[4500 ms] bluetooth : « Station » visible',
        '[4500 ms] réveil n° 2, intervalle 45 s, réseau Atelier',
        '[4500 ms] wifi : connecté à « Atelier »',
        '[4500 ms] messagerie : connectée à mqtts://messages.exemple:8883',
        ...mesure(4500),
        ...mesure(5500),
        '[6000 ms] fin de la simulation',
        '',
      ].join('\n'),
    );
  });

  it('la messagerie se relie après le Wi-Fi, pas avant', () => {
    const r = simuler(
      programme(
        'branchements :', '>led sur la broche 2 en sortie', '',
        'messagerie "mqtts://messages.exemple:8883" :', '>quand un message arrive sur "station/commandes" :', '>>afficher message', '',
        'tache reseau_wifi toutes les 1 seconde :', '>se connecter au wifi "Atelier" avec "cle"', '',
        'micrologiciel pour "esp32-s3" :', '>afficher "prête"',
      ),
      '500 ms : messagerie station/commandes recoit "recu"\nfin a 1500 ms\n',
    );
    expect(r.stdout).toBe(
      ['[0 ms] prête', '[0 ms] wifi : connecté à « Atelier »', '[0 ms] messagerie : connectée à mqtts://messages.exemple:8883', '[500 ms] messagerie ← station/commandes : recu', '[500 ms] recu', '[1000 ms] wifi : connecté à « Atelier »', '[1500 ms] fin de la simulation', ''].join('\n'),
    );
  });

  it('dormir jusqu’à ce qu’une broche descende : la carte se réveille à l’appui', () => {
    const r = simuler(
      programme('branchements :', '>bouton sur la broche 0 en entree, tiree vers le haut', '', 'variable appuis = 0 gardee pendant le sommeil', '', 'micrologiciel pour "esp32-s3" :', '>afficher "éveillée ({appuis} appuis)"', '>changer appuis par appuis + 1', '>dormir jusqu\'a ce que bouton descende'),
      ['700 ms : bouton descend', '800 ms : bouton monte', '1900 ms : bouton descend', 'fin a 3 secondes', ''].join('\n'),
    );
    expect(r.stdout).toBe(
      [
        '[0 ms] éveillée (0 appuis)',
        '[0 ms] la carte dort jusqu\'à ce que la broche 0 descende',
        '[700 ms] réveil',
        '[700 ms] éveillée (1 appuis)',
        '[700 ms] la carte dort jusqu\'à ce que la broche 0 descende',
        '[1900 ms] réveil',
        '[1900 ms] éveillée (2 appuis)',
        '[1900 ms] la carte dort jusqu\'à ce que la broche 0 descende',
        '[3000 ms] fin de la simulation',
        '',
      ].join('\n'),
    );
  });
});

describe('le niveau 3 dans ESP-IDF', () => {
  const idf = process.env.HUMALIS_ESP_IDF || process.env.IDF_PATH;
  it.skipIf(!idf || !existsSync(join(idf ?? '', 'tools', 'idf.py')))('le micrologiciel connecté se compile pour l’ESP32-S3', () => {
    const r = compiler(programme(...STATION, '', 'sommeil leger autorise', '', 'tache maj toutes les 1 heure :', '>mettre a jour depuis "https://maj.exemple/station.bin" signee par "-----BEGIN PUBLIC KEY-----"', '>valider la mise a jour'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = mkdtempSync(join(racine, 'idf-'));
    for (const [chemin, contenu] of genererMicrologiciel(r.application!, { nom: 'station', source: 'm.humalis', simulee: false })) {
      mkdirSync(join(dossier, chemin, '..'), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    const script = `. "${idf}/export.sh" >/dev/null 2>&1 && idf.py set-target esp32s3 >/dev/null && idf.py build`;
    const fini = spawnSync('bash', ['-c', script], { cwd: dossier, encoding: 'utf8', timeout: 900_000, env: { ...process.env, IDF_TOOLS_PATH: process.env.IDF_TOOLS_PATH || '/Volumes/MacSSD/outils/espressif' } });
    expect(fini.status, fini.stdout.slice(-5000) + fini.stderr.slice(-2000)).toBe(0);
    expect(existsSync(join(dossier, 'build', 'station.bin'))).toBe(true);
    // Deux emplacements pour la mise à jour, le retour en arrière, le sommeil léger automatique.
    expect(readFileSync(join(dossier, 'partitions.csv'), 'utf8')).toContain('ota_1');
    const reglages = readFileSync(join(dossier, 'sdkconfig'), 'utf8');
    for (const r of ['CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE=y', 'CONFIG_PM_ENABLE=y', 'CONFIG_BT_NIMBLE_ENABLED=y']) expect(reglages).toContain(r);
  }, 900_000);
});
