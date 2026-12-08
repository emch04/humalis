import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot, verifierPourGodot, MARQUE_GODOT } from '../../src/cibles/godot/projet.js';

// La cible Godot (plan 2026-12-06-cibles-moteurs, étape G1) : un projet Godot 4.6 natif, en texte (project.godot,
// une scène .tscn, des scripts GDScript), pour un jeu. Les essais qui lancent Godot ne tournent que si HUMALIS_GODOT
// donne le chemin de son exécutable.

const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};

/** La scène vide : une scène 3d qui n'a que sa caméra. */
const VIDE_3D = `page "jeu" :
    titre "Le plateau"
    scene 3d "plateau" de 800 par 600 avec description "Une scène vide" et fond "#101820" :
        camera a 0, 5, 6 regardant 0, 0, 0
`;

const PLATEAU_2D = `page "jeu" :
    titre "Le plateau"
    scene "plateau" de 640 par 360 avec description "Un rectangle" :
        rectangle a 0, 0 de 10 par 10 avec couleur "#000000"
`;

const SANS_SCENE = `page "accueil" :
    titre "Bonjour"
`;

const PROGRAMME = `fonction double avec n :
    rendre n * 2

programme :
    afficher double(21)
`;

describe('cible Godot — le squelette du projet (G1)', () => {
  const { fichiers, diagnostics } = genererProjetGodot(compile(VIDE_3D), { nom: 'jeu', source: 'jeu.humalis' });

  it('écrit project.godot, principale.tscn, jeu.gd et LISEZMOI.md (et la marque du dossier)', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const f of ['project.godot', 'principale.tscn', 'jeu.gd', 'LISEZMOI.md', MARQUE_GODOT, '.gitignore']) expect(fichiers.has(f), f).toBe(true);
  });

  it('project.godot : Godot 4.6, la scène principale, 60 pas par seconde, Jolt écrit explicitement, la taille de la scène', () => {
    const projet = fichiers.get('project.godot')!;
    expect(projet).toContain('config_version=5');
    // Le titre de la page nomme la fenêtre.
    expect(projet).toContain('config/name="Le plateau"');
    expect(projet).toContain('run/main_scene="res://principale.tscn"');
    expect(projet).toContain('config/features=PackedStringArray("4.6", "Forward Plus")');
    expect(projet).toContain('common/physics_ticks_per_second=60');
    expect(projet).toContain('3d/physics_engine="Jolt Physics"');
    expect(projet).toContain('window/size/viewport_width=800');
    expect(projet).toContain('window/size/viewport_height=600');
    // Le fond de la scène (« fond "#101820" ») devient la couleur d'effacement.
    expect(projet).toContain('environment/defaults/default_clear_color=Color(0.0627451, 0.0941176, 0.12549, 1)');
  });

  it('principale.tscn : une scène en texte (format 3) dont la racine porte jeu.gd ; une scène 3d a une racine Node3D', () => {
    const scene = fichiers.get('principale.tscn')!;
    expect(scene).toMatch(/^\[gd_scene load_steps=\d+ format=3\]\n/);
    expect(scene).toContain('[ext_resource type="Script" path="res://jeu.gd" id="1_jeu"]');
    expect(scene).toContain('[node name="Plateau" type="Node3D"]');
    expect(scene).toContain('script = ExtResource("1_jeu")');
    const script = fichiers.get('jeu.gd')!;
    expect(script).toMatch(/^extends Node3D\n/);
    expect(script).toContain('Engine.physics_ticks_per_second = 60');
    // GDScript s'indente avec des tabulations.
    expect(script).toContain('\n\tEngine.physics_ticks_per_second = 60');
  });

  it('une scène 2d a une racine Node2D', () => {
    const { fichiers: f2 } = genererProjetGodot(compile(PLATEAU_2D), { nom: 'plateau', source: 'plateau.humalis' });
    expect(f2.get('principale.tscn')).toContain('[node name="Plateau" type="Node2D"]');
    expect(f2.get('jeu.gd')).toMatch(/^extends Node2D\n/);
    expect(f2.get('project.godot')).toContain('window/size/viewport_width=640');
    expect(f2.get('project.godot')).not.toContain('default_clear_color');
  });

  it('dit, avec sa ligne, un terrain dont l’image n’a pas été convertie à la compilation (étape G6), sans le perdre en silence', () => {
    const { diagnostics: d3 } = genererProjetGodot(compile(`page "jeu" :
    scene 3d "plateau" de 800 par 600 avec description "Un cube" :
        camera a 0, 5, 6 regardant 0, 0, 0
        cube a 0, 0, 0 de 1 par 1 par 1
        terrain "vallee.png" a 0, 0, 0 de 100 par 100 et hauteur 20
`), { nom: 'plateau', source: 'plateau.humalis' });
    // Le terrain est traduit (G6) à partir de son image convertie par la commande ; sans elle, il est refusé.
    expect(d3.map((d) => [d.gravite, d.ligne])).toEqual([['erreur', 5]]);
    expect(d3[0]!.message).toContain('le terrain « vallee.png », qui n’a pas été converti à la compilation');
    // La caméra et le cube sont traduits (étape G4, tests/cibles/godot-jeux3d.test.ts).
    // Une scène 2d, elle, est traduite (étape G3, tests/cibles/godot-jeux2d.test.ts).
    expect(genererProjetGodot(compile(PLATEAU_2D), { nom: 'plateau', source: 'plateau.humalis' }).diagnostics).toEqual([]);
  });

  it('LISEZMOI.md dit comment ouvrir et lancer le projet, et la version minimale de Godot', () => {
    const lisezmoi = fichiers.get('LISEZMOI.md')!;
    expect(lisezmoi).toContain('Godot 4.6');
    expect(lisezmoi).toContain('godot --path .');
    expect(lisezmoi).toContain('Jolt');
  });

  it('le dépôt public : aucun chemin d’une machine dans les fichiers produits', () => {
    expect([...fichiers.values()].join('\n')).not.toMatch(/\/Volumes\/|\/Users\/|C:\\\\/);
  });
});

describe('cible Godot — réservée aux jeux', () => {
  it('refuse un fichier sans scène, avec la ligne de sa page, et renvoie vers les cibles des applications', () => {
    const d = verifierPourGodot(compile(SANS_SCENE));
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ gravite: 'erreur', ligne: 1 });
    for (const cible of ['--cible web', 'apple', 'android', 'windows']) expect(d[0]!.message).toContain(cible);
  });

  it('refuse un programme sans scène, avec la ligne de son bloc « programme : »', () => {
    const d = verifierPourGodot(compile(PROGRAMME));
    expect(d).toEqual([expect.objectContaining({ gravite: 'erreur', ligne: 4 })]);
    expect(d[0]!.message).toContain('programme');
  });

  it('accepte un fichier qui a une scène', () => {
    expect(verifierPourGodot(compile(VIDE_3D))).toEqual([]);
  });
});

describe('cible Godot — la commande', () => {
  const cli = new URL('../../dist/cli.js', import.meta.url).pathname;
  const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-'));

  it.skipIf(!existsSync(cli))('humalis compile jeu.humalis --cible godot --sortie dossier écrit le projet', () => {
    const dossier = mkdtempSync(join(racine, 'cli-'));
    writeFileSync(join(dossier, 'jeu.humalis'), VIDE_3D);
    const fini = spawnSync(process.execPath, [cli, 'compile', 'jeu.humalis', '--cible', 'godot', '--sortie', 'sortie', '--sans-importer'], { cwd: dossier, encoding: 'utf8' });
    expect(fini.stderr).toContain('Projet Godot');
    expect(fini.stderr).toContain('publier.sh macos | windows | linux | web | android | play | ios');
    expect(fini.stderr).not.toContain('Import des fichiers');
    expect(fini.status).toBe(0);
    expect(readdirSync(join(dossier, 'sortie')).sort()).toEqual(['.gitignore', '.humalis-fichiers.json', MARQUE_GODOT, 'LISEZMOI.md', 'export_presets.cfg', 'publier.sh', 'publier.ps1', 'icon.svg', 'humalis.gd', 'humalis_jeux.gd', 'humalis_jeux3d.gd', 'humalis_eclairage.gdshaderinc', 'humalis_eclairage.gdshader', 'humalis_eclairage_melange.gdshader', 'humalis_ciel.gdshader', 'humalis_brouillard.gdshader', 'jeu.gd', 'principale.tscn', 'project.godot'].sort());
    // Une deuxième compilation dans le même dossier est acceptée (il porte la marque).
    expect(spawnSync(process.execPath, [cli, 'compile', 'jeu.humalis', '--cible', 'godot', '--sortie', 'sortie', '--sans-importer'], { cwd: dossier, encoding: 'utf8' }).status).toBe(0);
  });

  it.skipIf(!existsSync(cli))('refuse un identifiant ou une équipe mal formés, sans rien écrire', () => {
    const dossier = mkdtempSync(join(racine, 'reglages-'));
    writeFileSync(join(dossier, 'jeu.humalis'), VIDE_3D);
    const identifiant = spawnSync(process.execPath, [cli, 'compile', 'jeu.humalis', '--cible', 'godot', '--sortie', 'sortie', '--identifiant', 'jeu'], { cwd: dossier, encoding: 'utf8' });
    expect(identifiant.status).toBe(2);
    expect(identifiant.stderr).toContain('--identifiant org.exemple.jeu');
    const equipe = spawnSync(process.execPath, [cli, 'compile', 'jeu.humalis', '--cible', 'godot', '--sortie', 'sortie', '--equipe', 'abc'], { cwd: dossier, encoding: 'utf8' });
    expect(equipe.status).toBe(2);
    expect(equipe.stderr).toContain('--equipe ABCDE12345');
    expect(existsSync(join(dossier, 'sortie'))).toBe(false);
  });

  it.skipIf(!existsSync(cli))('refuse un fichier sans scène : rien n’est écrit, la ligne et les autres cibles sont dites', () => {
    const dossier = mkdtempSync(join(racine, 'refus-'));
    writeFileSync(join(dossier, 'site.humalis'), SANS_SCENE);
    const fini = spawnSync(process.execPath, [cli, 'compile', 'site.humalis', '--cible', 'godot', '--sortie', 'sortie'], { cwd: dossier, encoding: 'utf8' });
    expect(fini.status).toBe(1);
    expect(fini.stderr).toContain('Erreur, ligne 1 :');
    expect(fini.stderr).toContain('--cible web');
    expect(existsSync(join(dossier, 'sortie'))).toBe(false);
  });

  it.skipIf(!existsSync(cli))('n’écrit pas dans un dossier non vide qui ne vient pas de Humalis', () => {
    const dossier = mkdtempSync(join(racine, 'occupe-'));
    writeFileSync(join(dossier, 'jeu.humalis'), VIDE_3D);
    mkdirSync(join(dossier, 'sortie'));
    writeFileSync(join(dossier, 'sortie', 'a-moi.txt'), 'garde-moi');
    const fini = spawnSync(process.execPath, [cli, 'compile', 'jeu.humalis', '--cible', 'godot', '--sortie', 'sortie'], { cwd: dossier, encoding: 'utf8' });
    expect(fini.status).toBe(1);
    expect(readdirSync(join(dossier, 'sortie'))).toEqual(['a-moi.txt']);
  });

  // Godot pour de vrai : HUMALIS_GODOT donne son exécutable (ou un lanceur).
  const godot = process.env.HUMALIS_GODOT;
  it.skipIf(!godot || !existsSync(godot))('le projet produit s’ouvre dans Godot et tourne 60 images sans erreur', () => {
    const dossier = mkdtempSync(join(racine, 'godot-'));
    for (const [chemin, contenu] of genererProjetGodot(compile(VIDE_3D), { nom: 'jeu', source: 'jeu.humalis' }).fichiers) writeFileSync(join(dossier, chemin), contenu);
    const fini = spawnSync(godot!, ['--headless', '--path', dossier, '--quit-after', '60'], { encoding: 'utf8', timeout: 120_000 });
    expect(fini.stderr).not.toMatch(/ERROR|WARNING/);
    expect(fini.stdout).not.toMatch(/ERROR|WARNING/);
    expect(fini.status).toBe(0);
    // L'éditeur, sans fenêtre : il importe le projet (comme à la première ouverture) sans erreur.
    const editeur = spawnSync(godot!, ['--headless', '--path', dossier, '--import'], { encoding: 'utf8', timeout: 120_000 });
    expect(editeur.stderr).not.toMatch(/ERROR|WARNING/);
    expect(editeur.status).toBe(0);
    expect(existsSync(join(dossier, '.godot'))).toBe(true);
    rmSync(dossier, { recursive: true, force: true });
  }, 300_000);
});
