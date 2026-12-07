import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererMicrologiciel, verifierPourCarte } from '../src/cibles/carte/projet.js';
import { programme } from './analyse/aide.js';
import { dossierDEssai } from './aide-installation.js';
import { avecReperes, appliquerLignesHumalis } from '../src/cibles/lignes-humalis.js';

// Le micrologiciel exécuté : la carte simulée (le même C, compilé pour cette machine, avec un temps virtuel et un
// scénario), puis le projet ESP-IDF (compilé seulement si ESP-IDF est là : HUMALIS_ESP_IDF ou IDF_PATH).

const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;
const racine = dossierDEssai('embarque-carte');
mkdirSync(racine, { recursive: true });
const asan = ccPresent && (() => {
  writeFileSync(join(racine, 'asan.c'), 'int main(void) { return 0; }\n');
  return spawnSync(compilateurC, ['-fsanitize=address,undefined', '-o', join(racine, 'asan'), join(racine, 'asan.c')], { encoding: 'utf8' }).status === 0;
})();

/** Compile le micrologiciel pour la carte simulée, le lance avec ce scénario, et rend sa sortie et son code. */
function simuler(source: string, scenario: string): { sortie: string; erreur: string; code: number | null } {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  expect(verifierPourCarte(r.application!, 'm.humalis')).toEqual([]);
  const dossier = mkdtempSync(join(racine, 'sim-'));
  // Comme la commande : les repères de lignes, puis les lignes Humalis dans le C (les erreurs disent leur ligne).
  const produits = avecReperes(() => genererMicrologiciel(r.application!, { nom: 'm', source: 'm.humalis', simulee: true }));
  const fichiers = appliquerLignesHumalis(produits, { fichiers: ['m.humalis'], versLesSources: '..', dossierAbsolu: dossier, lire: () => source });
  for (const [chemin, contenu] of fichiers) {
    mkdirSync(join(dossier, chemin, '..'), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  const srcsMaths = [...fichiers.keys()].filter((f) => f.startsWith('maths/') && f.endsWith('.c')).sort();
  const options = asan ? ['-O1', '-g', '-fsanitize=address,undefined', '-fno-omit-frame-pointer'] : ['-O1'];
  const cc = spawnSync(compilateurC, [...options, '-std=c11', '-ffp-contract=off', '-pthread', '-Wall', '-Wextra', '-DH_CARTE', '-DH_CARTE_SIMULEE', '-o', 'micrologiciel', 'programme.c', 'humalis.c', 'carte-simulee.c', ...srcsMaths, '-lm'], { cwd: dossier, encoding: 'utf8' });
  expect(cc.stderr).not.toMatch(/warning|error/);
  expect(cc.status).toBe(0);
  writeFileSync(join(dossier, 'scenario.txt'), scenario);
  const fini = spawnSync(join(dossier, 'micrologiciel'), ['scenario.txt'], { cwd: dossier, encoding: 'utf8', timeout: 30_000, env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0' } });
  return { sortie: fini.stdout, erreur: fini.stderr, code: fini.status };
}

const BRANCHEMENTS = [
  'branchements :',
  '>led sur la broche 2 en sortie',
  '>bouton sur la broche 0 en entree, tiree vers le haut',
  '>ventilateur sur la broche 5 en modulation a 25 kilohertz, entre 0 et 80 %',
  '>sonde sur la broche 4 en analogique',
  '',
];

// Chaque essai compile du C : 60 s sous la charge de la suite complète.
describe.skipIf(!ccPresent)('la carte simulée', { timeout: 60_000 }, () => {
  it('une fiche locale et sa méthode dans deux tâches sans cache de clés partagé', () => {
    const source = programme(
      'type compteur_local :',
      '>total : nombre',
      '>fonction compter avec ajout (nombre) rend nombre :',
      '>>changer total par total + ajout',
      '>>rendre total',
      '',
      'fonction mesure_locale avec depart (nombre) rend nombre :',
      '>variable compteur = compteur_local avec total depart',
      '>variable resultat = compteur.compter(2)',
      '>rendre resultat',
      '',
      'tache mesure toutes les 100 millisecondes :',
      '>afficher mesure_locale(10)',
      '',
      'tache controle toutes les 100 millisecondes :',
      '>afficher mesure_locale(20)',
      '',
      'micrologiciel pour "esp32-s3" :',
      '>afficher "prêt"',
    );
    const r = simuler(source, 'fin a 300 ms');
    expect(r.code, r.erreur).toBe(0);
    expect(r.sortie.match(/\] 12\b/g)).toHaveLength(3);
    expect(r.sortie.match(/\] 22\b/g)).toHaveLength(3);
    const carte = compiler(source).application!;
    const produit = genererMicrologiciel(carte, { nom: 'mesure', source: 'm.humalis', simulee: false });
    expect(produit.get('main/programme.c')).not.toContain('static HCle');
  });

  it('tâches périodiques, interruption, canal, minuterie, modulation, entrée analogique', () => {
    const r = simuler(
      programme(
        ...BRANCHEMENTS,
        'variable appuis = canal',
        'variable compte = 0',
        '',
        'tache mesure toutes les 100 millisecondes, priorite haute :',
        '>variable v = tension de sonde',
        '>si v est plus grand que 2 volts :',
        '>>regler ventilateur a 80 %',
        '>sinon :',
        '>>regler ventilateur a 20 %',
        '',
        'tache boutons :',
        '>pour chaque n dans appuis :',
        '>>changer compte par compte + n',
        '>>afficher "appuis : {compte}"',
        '',
        'quand bouton descend :',
        '>envoyer 1 dans appuis',
        '',
        'toutes les 250 millisecondes :',
        '>basculer led',
        '',
        'micrologiciel pour "esp32-s3" :',
        '>allumer led',
        '>afficher "démarrage"',
      ),
      ['# le scénario de l’essai', '0 ms : sonde a 2,5 volts', '150 ms : sonde a 1 volt', '250 ms : sonde a 2,5 volts', '120 ms : bouton descend', '130 ms : bouton monte', 'fin a 500 ms', ''].join('\n'),
    );
    expect(r.erreur).toBe('');
    expect(r.sortie).toBe(
      ['[0 ms] led : haut', '[0 ms] démarrage', '[0 ms] ventilateur : 80 %', '[120 ms] appuis : 1', '[200 ms] ventilateur : 20 %', '[250 ms] led : bas', '[300 ms] ventilateur : 80 %', '[500 ms] fin de la simulation', ''].join('\n'),
    );
    expect(r.code).toBe(0);
  });

  it('échéance dépassée, liste bornée pleine (l’erreur d’un tour est dite, la tâche continue), « essayer » dans un tour', () => {
    const r = simuler(
      programme(
        'branchements :',
        '>led sur la broche 2 en sortie',
        '',
        'variable historique = liste de nombres de 3 au plus',
        '',
        'tache lente toutes les 100 millisecondes, au plus 20 millisecondes :',
        '>attendre 30 millisecondes',
        '>si elle depasse :',
        '>>afficher "en retard"',
        '',
        'tache remplir toutes les 100 millisecondes :',
        '>ajouter 1 a historique',
        '>afficher "{nombre de historique} : {somme de historique}"',
        '',
        'tache prudente toutes les 250 millisecondes :',
        '>variable locale = liste de nombres de 1 au plus',
        '>essayer :',
        '>>ajouter 1 a locale',
        '>>ajouter 2 a locale',
        '>si erreur :',
        '>>afficher raison',
        '',
        'micrologiciel pour "esp32-s3" :',
        '>afficher "go"',
      ),
      'fin a 320 ms\n',
    );
    expect(r.erreur).toBe('');
    expect(r.sortie).toBe(
      [
        '[0 ms] go',
        '[0 ms] 1 : 1',
        '[0 ms] la liste est pleine : 1 élément au plus.',
        '[30 ms] en retard',
        '[100 ms] 2 : 2',
        '[130 ms] en retard',
        '[200 ms] 3 : 3',
        '[230 ms] en retard',
        '[250 ms] la liste est pleine : 1 élément au plus.',
        '[300 ms] Erreur dans la tâche « remplir », ligne 12 : la liste est pleine : 3 éléments au plus.',
        '[320 ms] fin de la simulation',
        '',
      ].join('\n'),
    );
  });

  it('le chien de garde fait redémarrer la carte quand un tour ne finit pas', () => {
    const r = simuler(
      programme('branchements :', '>led sur la broche 2 en sortie', '', 'chien de garde 1 seconde', '', 'tache bloquee toutes les 5 secondes :', '>attendre 3 secondes', '', 'micrologiciel pour "esp32-s3" :', '>allumer led'),
      'fin a 10 secondes\n',
    );
    expect(r.sortie).toBe(['[0 ms] led : haut', '[1000 ms] chien de garde : la tâche « bloquee » n\'a pas fini son tour depuis 1 s ; la carte redémarre.', ''].join('\n'));
    expect(r.code).toBe(3);
  });

  it('une zone pleine est une erreur qui dit la tâche et sa mémoire ; la zone est vidée à chaque tour', () => {
    const r = simuler(
      programme(
        'branchements :',
        '>led sur la broche 2 en sortie',
        '',
        'tache gourmande toutes les 100 millisecondes, memoire 2 kilooctets :',
        '>variable t = ""',
        '>essayer :',
        '>>repeter 200 fois :',
        '>>>changer t par "{t}0123456789"',
        '>si erreur :',
        '>>afficher raison',
        '',
        'micrologiciel pour "esp32-s3" :',
        '>allumer led',
      ),
      'fin a 250 ms\n',
    );
    expect(r.erreur).toBe('');
    expect(r.sortie).toBe(
      [
        '[0 ms] led : haut',
        '[0 ms] la tâche « gourmande » n\'a plus de mémoire (2 ko) : donnez-lui plus de mémoire (memoire 16 kilooctets).',
        '[100 ms] la tâche « gourmande » n\'a plus de mémoire (2 ko) : donnez-lui plus de mémoire (memoire 16 kilooctets).',
        '[200 ms] la tâche « gourmande » n\'a plus de mémoire (2 ko) : donnez-lui plus de mémoire (memoire 16 kilooctets).',
        '[250 ms] fin de la simulation',
        '',
      ].join('\n'),
    );
  });

  it('l’exemple du régulateur de serre tourne avec son scénario (régulation, surchauffe, alerte par un canal, bouton)', () => {
    const lire = (f: string) => readFileSync(new URL(`../exemples/${f}`, import.meta.url), 'utf8');
    const r = simuler(lire('regulateur-de-serre.humalis'), lire('regulateur-de-serre-scenario.txt'));
    expect(r.erreur).toBe('');
    expect(r.sortie).toBe(
      [
        "[0 ms] chauffage : bas",
        "[0 ms] alarme : bas",
        "[0 ms] ventilateur : 0 %",
        "[0 ms] voyant : haut",
        "[0 ms] Régulateur de serre : consigne 24 °C.",
        "[0 ms] chauffage : haut",
        "[0 ms] Serre : 20 °C ; moyenne de l'heure : 20 °C",
        "[4000 ms] chauffage : bas",
        "[4000 ms] ventilateur : 90 %",
        "[7000 ms] alarme : haut",
        "[7000 ms] Alerte : surchauffe à 39,243 °C.",
        "[7250 ms] voyant : bas",
        "[7500 ms] voyant : haut",
        "[7750 ms] voyant : bas",
        "[8000 ms] voyant : haut",
        "[8250 ms] voyant : bas",
        "[8500 ms] voyant : haut",
        "[8750 ms] voyant : bas",
        "[9000 ms] voyant : haut",
        "[9250 ms] voyant : bas",
        "[9500 ms] voyant : haut",
        "[9750 ms] voyant : bas",
        "[10000 ms] voyant : haut",
        "[10000 ms] chauffage : haut",
        "[10000 ms] ventilateur : 0 %",
        "[10000 ms] alarme : bas",
        "[10000 ms] Fin de l'alerte : 21,62 °C.",
        "[12000 ms] chauffage : bas",
        "[12000 ms] Mode manuel : chauffage et ventilateur arrêtés.",
        "[14000 ms] Mode automatique.",
        "[15000 ms] chauffage : haut",
        "[60000 ms] Serre : 19,9 °C ; moyenne de l'heure : 20 °C",
        "[61000 ms] fin de la simulation",
        '',
      ].join('\n'),
    );
    expect(r.code).toBe(0);
  });
});

describe('le projet ESP-IDF', () => {
  const SOURCE = programme(...BRANCHEMENTS, 'chien de garde 2 secondes', '', 'variable appuis = canal', '', 'tache mesure toutes les 100 millisecondes, priorite haute, au plus 5 millisecondes, sur le coeur 1 :', '>regler ventilateur a 50 %', '', 'quand bouton descend :', '>envoyer 1 dans appuis', '', 'toutes les 500 millisecondes :', '>basculer led', '', 'micrologiciel pour "esp32-s3" :', '>afficher "démarrage"');

  it('écrit un projet ESP-IDF complet', () => {
    const r = compiler(SOURCE);
    expect(verifierPourCarte(r.application!, 'm.humalis')).toEqual([]);
    const fichiers = genererMicrologiciel(r.application!, { nom: 'station', source: 'm.humalis', simulee: false });
    expect([...fichiers.keys()].sort()).toEqual(['CMakeLists.txt', 'LISEZMOI.md', 'main/CMakeLists.txt', 'main/carte-esp32.c', 'main/humalis-carte.h', 'main/humalis.c', 'main/humalis.h', 'main/programme.c', 'sdkconfig.defaults']);
    expect(fichiers.get('CMakeLists.txt')).toContain('project(station)');
    expect(fichiers.get('sdkconfig.defaults')).toContain('CONFIG_FREERTOS_HZ=1000');
    expect(fichiers.get('main/programme.c')).toContain('"mesure"');
    expect(fichiers.get('LISEZMOI.md')).toContain('idf.py set-target esp32s3');
  });

  const idf = process.env.HUMALIS_ESP_IDF || process.env.IDF_PATH;
  it.skipIf(!idf || !existsSync(join(idf, 'tools', 'idf.py')))('se compile avec ESP-IDF pour l’ESP32-S3', () => {
    const r = compiler(SOURCE);
    const dossier = mkdtempSync(join(racine, 'idf-'));
    for (const [chemin, contenu] of genererMicrologiciel(r.application!, { nom: 'station', source: 'm.humalis', simulee: false })) {
      mkdirSync(join(dossier, chemin, '..'), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    const script = `. "${idf}/export.sh" >/dev/null 2>&1 && idf.py set-target esp32s3 >/dev/null && idf.py build`;
    const fini = spawnSync('bash', ['-c', script], { cwd: dossier, encoding: 'utf8', timeout: 900_000, env: { ...process.env, IDF_TOOLS_PATH: process.env.IDF_TOOLS_PATH || `${process.env.HOME ?? ''}/.espressif` } });
    expect(fini.status, fini.stdout.slice(-4000) + fini.stderr.slice(-4000)).toBe(0);
    expect(existsSync(join(dossier, 'build', 'station.bin'))).toBe(true);
    expect(readFileSync(join(dossier, 'build', 'station.map'), 'utf8')).toContain('hc_lancer');
    // Les variables propres à chaque tâche (_Thread_local) sont recopiées dans la pile de TOUTES les tâches, celles
    // d'ESP-IDF comprises (ipc0 et ipc1 n'ont que 1 280 octets) : au-delà, la carte s'arrête dès le démarrage.
    const tls = spawnSync('bash', ['-c', `. "${idf}/export.sh" >/dev/null 2>&1 && xtensa-esp32s3-elf-readelf -lW build/station.elf`], { cwd: dossier, encoding: 'utf8', env: { ...process.env, IDF_TOOLS_PATH: process.env.IDF_TOOLS_PATH || `${process.env.HOME ?? ''}/.espressif` } });
    const ligneTls = tls.stdout.split('\n').find((l) => l.trim().startsWith('TLS'));
    expect(ligneTls, tls.stdout + tls.stderr).toBeDefined();
    expect(parseInt(ligneTls!.trim().split(/\s+/)[5]!, 16)).toBeLessThanOrEqual(512);
  }, 900_000);

  // QEMU d'Espressif (idf_tools.py install qemu-xtensa) : le micrologiciel démarre et ses tâches tournent sur un ESP32-S3
  // émulé. QEMU n'émule pas l'ADC (son étalonnage bloque au démarrage) : cet essai n'a pas d'entrée analogique.
  const qemu = idf && existsSync(join(process.env.IDF_TOOLS_PATH || `${process.env.HOME ?? ''}/.espressif`, 'tools', 'qemu-xtensa'));
  it.skipIf(!qemu || !existsSync(join(idf ?? '', 'tools', 'idf.py')))('tourne dans QEMU : démarrage, tâches sur les deux cœurs, minuterie, liste bornée de la carte', () => {
    const source = programme(
      'branchements :',
      '>led sur la broche 2 en sortie',
      '',
      'chien de garde 2 secondes',
      '',
      'variable compte = 0',
      'variable historique = liste de nombres de 3 au plus',
      '',
      'tache rapide toutes les 200 millisecondes, priorite haute, au plus 50 millisecondes :',
      '>changer compte par compte + 1',
      '>basculer led',
      '',
      'tache rapport toutes les 1 seconde, sur le coeur 1 :',
      '>si nombre de historique est egal a 3 :',
      '>>retirer element 1 de historique de historique',
      '>ajouter compte a historique',
      '>afficher "rapport : {nombre de historique} valeurs"',
      '',
      'toutes les 500 millisecondes :',
      '>changer compte par compte + 100',
      '',
      'micrologiciel pour "esp32-s3" :',
      '>afficher "démarrage dans QEMU"',
    );
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = mkdtempSync(join(racine, 'qemu-'));
    for (const [chemin, contenu] of genererMicrologiciel(r.application!, { nom: 'essai', source: 'm.humalis', simulee: false })) {
      mkdirSync(join(dossier, chemin, '..'), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    const outils = process.env.IDF_TOOLS_PATH || `${process.env.HOME ?? ''}/.espressif`;
    const script = [
      `. "${idf}/export.sh" >/dev/null 2>&1`,
      'idf.py set-target esp32s3 >/dev/null 2>&1',
      'idf.py build >/dev/null',
      'cd build && python -m esptool --chip esp32s3 merge-bin --fill-flash-size 4MB -o flash.bin @flash_args >/dev/null',
      `Q=$(ls -d "${outils}"/tools/qemu-xtensa/*/qemu/bin | head -1)`,
      'timeout 15 "$Q/qemu-system-xtensa" -nographic -machine esp32s3 -drive file=flash.bin,if=mtd,format=raw -nic none > qemu.log 2>&1; cat qemu.log',
    ].join(' && ');
    const fini = spawnSync('bash', ['-c', script], { cwd: dossier, encoding: 'utf8', timeout: 900_000, env: { ...process.env, IDF_TOOLS_PATH: outils } });
    const lignes = fini.stdout.split('\n').map((l) => l.trim());
    expect(lignes, fini.stdout.slice(-3000) + fini.stderr.slice(-2000)).toContain('démarrage dans QEMU');
    const rapports = lignes.filter((l) => l.startsWith('rapport :'));
    // Une ligne par seconde (le démarrage de QEMU en prend quelques-unes) ; la liste de la carte ne dépasse pas sa borne.
    expect(rapports.length).toBeGreaterThanOrEqual(4);
    expect(rapports.slice(0, 4)).toEqual(['rapport : 1 valeurs', 'rapport : 2 valeurs', 'rapport : 3 valeurs', 'rapport : 3 valeurs']);
    // Le chien de garde (2 s) ne fait jamais redémarrer la carte : aucune tâche ne bloque son tour.
    expect(fini.stdout).not.toMatch(/Task watchdog|abort\(\)|Guru Meditation/);
  }, 900_000);
});

describe('les sauvegardes de partie sur une carte', () => {
  it('sont refusées avec leur raison : une carte n’a pas de dossier de sauvegardes', () => {
    const r = compiler(
      programme(
        'branchements :',
        '>led sur la broche 2 en sortie',
        '',
        'micrologiciel pour "esp32-s3" :',
        '>variable etat = fiche avec score 1',
        '>sauvegarder etat dans la partie "depart"',
        '>allumer led',
      ),
    );
    const refus = r.application ? verifierPourCarte(r.application, 'm.humalis') : r.diagnostics;
    expect(refus.map((d) => d.message).join('\n')).toContain('sauvegardes');
  });
});
