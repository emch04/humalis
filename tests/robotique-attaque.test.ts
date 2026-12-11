import { describe, it, expect } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { compiler } from '../src/compilateur.js';
import { compilerProjet } from '../src/fichiers.js';
import { importerUrdf } from '../src/robotique/import.js';
import { assemblerMonde, simulerLeMonde, type FichierCompile } from '../src/robotique/lanceur.js';
import { genererGazebo } from '../src/robotique/gazebo.js';
import { dossierCacheHumalis } from '../src/cibles/commun/whisper-natif.js';
import { VERSION_OPENCV } from '../src/cibles/commun/vision-natif.js';
import { VERSION_MUJOCO } from '../src/robotique/mujoco.js';
import { dossierDEssai } from './aide-installation.js';

// Zone 5, S9 : la revue d'attaque. Ce qu'un fichier, une image ou un programme venus d'ailleurs peuvent faire au
// simulateur, à la vision et au dossier produit pour Gazebo, et ce que Humalis en fait : un refus clair, jamais un
// plantage, une attente sans fin ni un fichier lu hors du projet. Les imports XML (DOCTYPE, ENTITY, package://, « .. »,
// profondeur, <include>) ont déjà leurs essais dans robotique-import.

const racine = dossierDEssai('robotique-attaque');
mkdirSync(racine, { recursive: true });
const lire = (c: string) => (existsSync(c) ? readFileSync(c, 'utf8') : undefined);
const dans = (dossier: string, nom: string, source: string): FichierCompile => {
  const chemin = join(dossier, nom);
  writeFileSync(chemin, source);
  const r = compilerProjet(chemin, lire, source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return { chemin, application: r.application! };
};
const cc = spawnSync(process.env.CC || 'cc', ['--version']).status === 0;
const mujoco = join(dossierCacheHumalis(), 'mujoco', `wasm-${VERSION_MUJOCO}`, 'package', 'mujoco.js');
const opencv = join(dossierCacheHumalis(), 'opencv', `natif-${VERSION_OPENCV}`, 'lib');
const avecOpencv = cc && (existsSync(join(opencv, 'libopencv_core.a')) || existsSync(join(opencv, 'libopencv_core.dylib')));

describe('les chemins venus d\'ailleurs', () => {
  it('refuse un caractère de contrôle dans le chemin d\'un modèle (URDF et Humalis)', () => {
    const urdf = (f: string) => `<robot name="r"><link name="a"><inertial><mass value="1"/></inertial><collision><geometry><mesh filename="${f}"/></geometry></collision></link></robot>`;
    expect(() => importerUrdf(urdf('a\u0000.stl'), 'r.urdf', 'r')).toThrow(/doit être un chemin relatif/);
    expect(() => importerUrdf(urdf('a&#7;.stl'), 'r.urdf', 'r')).toThrow(/doit être un chemin relatif/);
    const r = compiler('robot "r" :\n    corps : modele "a\t.obj", 1 kilogramme\n');
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message).join('\n')).toContain('doit être un chemin relatif, dans le dossier du programme');
  });

  it('un robot importé par un lien symbolique qui sort du dossier est refusé (le monde MuJoCo)', () => {
    const dossier = mkdtempSync(join(racine, 'lien-'));
    const dehors = mkdtempSync(join(racine, 'dehors-'));
    writeFileSync(join(dehors, 'secret.urdf'), '<robot name="s"><link name="a"><inertial><mass value="1"/></inertial></link></robot>');
    symlinkSync(join(dehors, 'secret.urdf'), join(dossier, 'bras.urdf'));
    const monde = dans(dossier, 'cour.humalis', 'robot "bras" depuis "bras.urdf" :\n\nmonde "cour" :\n    sol de 2 par 2 metres\n    robot "bras" a 0, 0, 0 regardant vers 1, 0, 0\n');
    expect(assemblerMonde(monde, []).erreurs[0]).toContain('« bras.urdf » est introuvable à côté de cour.humalis (ou il sort de son dossier, ou il dépasse 16 Mo)');
  });

  it('Gazebo : un modèle 3d est copié dans le dossier produit ; un lien symbolique qui sort du dossier est refusé', () => {
    const dossier = mkdtempSync(join(racine, 'gazebo-'));
    writeFileSync(join(dossier, 'caisse.obj'), 'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n');
    const dehors = mkdtempSync(join(racine, 'dehors-'));
    writeFileSync(join(dehors, 'secret.obj'), 'v 0 0 0\n');
    symlinkSync(join(dehors, 'secret.obj'), join(dossier, 'piege.obj'));
    const robot = 'robot "base" :\n    corps : boite de 10 par 10 par 10 centimetres, 1 kilogramme\n';
    const bon = dans(dossier, 'bon.humalis', `${robot}\nmonde "cour" :\n    sol de 2 par 2 metres\n    modele "caisse.obj" a 1, 0, 0 metres\n    robot "base" a 0, 0, 0 metres regardant vers 1, 0, 0\n`);
    const p = genererGazebo(bon, [bon]);
    expect(p.erreurs).toEqual([]);
    expect(p.copies).toEqual([{ source: join(dossier, 'caisse.obj'), cible: 'modeles/humalis_monde/meshes/caisse.obj' }]);
    expect(p.fichiers.get('monde.sdf')).toContain('<mesh><uri>model://humalis_monde/meshes/caisse.obj</uri></mesh>');
    const piege = dans(dossier, 'piege.humalis', `${robot}\nmonde "cour" :\n    sol de 2 par 2 metres\n    modele "piege.obj" a 1, 0, 0 metres\n    robot "base" a 0, 0, 0 metres regardant vers 1, 0, 0\n`);
    expect(genererGazebo(piege, [piege]).erreurs).toEqual(['piege.humalis, ligne 6 : le modèle « piege.obj » est introuvable à côté de piege.humalis (ou il sort de son dossier, ou il dépasse 64 Mo).']);
  });
});

describe.skipIf(!avecOpencv)('les images venues d\'ailleurs (vision dans un nœud, carte simulée)', { timeout: 120_000 }, () => {
  it('une image qui ment sur sa taille, son codage ou son pas est refusée avec la ligne ; le nœud continue', () => {
    const dossier = mkdtempSync(join(racine, 'images-'));
    const scenario = join(dossier, 'images.txt');
    writeFileSync(scenario, [
      '100 ms : /image recoit hauteur 100000, largeur 100000, codage "rgb8", pas 300000, donnees [1; 2; 3]',
      '200 ms : /image recoit hauteur 2, largeur 2, codage "rgb8", pas 6, donnees [1; 2; 3]',
      '300 ms : /image recoit hauteur 2, largeur 2, codage "inconnu", pas 6, donnees [1; 2; 3; 4; 5; 6; 7; 8; 9; 10; 11; 12]',
      '400 ms : /image recoit hauteur -5, largeur 1000000000000000000000000000000, codage "rgb8", pas -1, donnees [1]',
      '500 ms : /image recoit hauteur 2, largeur 2, codage "rgb8", pas 99999999999999999999999, donnees [255; 0; 0; 255; 0; 0; 255; 0; 0; 255; 0; 0]',
      '600 ms : /image recoit hauteur 2, largeur 2, codage "rgb8", pas 6, donnees [255; 0; 0; 255; 0; 0; 255; 0; 0; 255; 0; 0]',
      '',
    ].join('\n'));
    const r = spawnSync('npx', ['tsx', 'src/cli.ts', 'lancer', 'exemples/robotique/chercheur.humalis', '--scenario', scenario], { encoding: 'utf8', env: { ...process.env } });
    const sortie = r.stdout + r.stderr;
    const erreurs = sortie.split('\n').filter((l) => l.includes('Erreur dans « recevoir vue (Image) sur "/image" », ligne 11 : vision :'));
    expect(erreurs.map((l) => l.replace(/^\[\d+ ms\] /, '').split(' : vision : ')[1])).toEqual([
      "dimensions d'image hors limites (100000x100000, maximum 8192).",
      "tampon d'image brute trop court pour ses dimensions.",
      "codage d'image ROS non pris en charge : inconnu.",
      "la largeur de l'image ROS hors limites.",
      "le pas de l'image ROS hors limites.",
    ]);
    // La bonne image d'après : vue, et la consigne publiée.
    expect(sortie).toMatch(/\[600 ms\] \/cmd_vel : angulaire\.z 0,005/);
  });
});

describe.skipIf(!cc || !existsSync(mujoco))('un programme qui ne rend plus la main', { timeout: 120_000 }, () => {
  it('le monde l\'arrête au bout de 10 s de temps réel, le dit, et va au bout de la simulation', async () => {
    const dossier = mkdtempSync(join(racine, 'boucle-'));
    const programme = dans(dossier, 'boucle.humalis', [
      'branchements :', '    led sur la broche 2 en sortie', '',
      'variable x = 0', '',
      'robot "boite" :', '    corps : boite de 10 par 10 par 10 centimetres, 1 kilogramme', '',
      'tache tourner toutes les 10 millisecondes :', '    tant que x est superieur ou egal a 0 :', '        changer x par x + 1', '',
      'micrologiciel pour "esp32-s3" :', '    afficher "prêt"', '',
    ].join('\n'));
    const monde = dans(dossier, 'monde.humalis', 'monde "piece" :\n    sol de 2 par 2 metres\n    robot "boite" a 0, 0, 0 metres regardant vers 1, 0, 0\n');
    const assemble = assemblerMonde(monde, [programme]);
    expect(assemble.erreurs).toEqual([]);
    const journal: string[] = [];
    const debut = Date.now();
    const fini = await simulerLeMonde(assemble, [programme], dossier, mujoco, { pendant: 2e6, vitesse: 'max', ecrire: (l) => journal.push(l) });
    expect(fini).toEqual({ code: 0 });
    expect(Date.now() - debut).toBeLessThan(60_000);
    expect(journal[0]).toBe("[0 ms] le programme ne rend plus la main depuis 10 s (une boucle sans fin dans une tâche ?) : il est arrêté ; ses moteurs n'ont plus de commande");
    expect(journal.at(-1)).toBe('[2000 ms] monde : fin de la simulation');
  });
});
