import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import type { Application } from '../../src/ri/types.js';
import { importerProjet } from '../aide-godot-jeux.js';
import { contenuBinaire } from '../../src/cibles/binaire.js';

// La porte de sortie vers Godot (suites de G9, phrase validée par le responsable le 8 décembre) :
//   utiliser composant "Ocean" sur web "./ocean.js" et sur godot "./ocean.gd"
// puis « Ocean a 0, 0, 0 » dans une scène 3d. Un script GDScript ou une scène Godot (.tscn) écrits à la main, joints
// au projet produit (natif/), posés dans la scène par le moteur de Humalis en GDScript ; sur le web, le même composant
// est un dessin écrit à la main (la même interface que « utiliser dessin 3d »).
//
// HUMALIS_GODOT : l'exécutable de Godot (le composant joint vu dans la scène). HUMALIS_GODOT_FENETRE=1 : la même scène
// dans une vraie fenêtre, ses images gardées dans HUMALIS_CAPTURES.

const godot = process.env.HUMALIS_GODOT;
const avecGodot = Boolean(godot && existsSync(godot));
const fenetre = process.env.HUMALIS_GODOT_FENETRE === '1';
const cli = new URL('../../dist/cli.js', import.meta.url).pathname;

const PLAGE = (declaration: string, place = 'Ocean a 0, 0, 0 avec hauteur des vagues 0,5') => `${declaration}

page "plage" :
    titre "Plage"
    scene 3d "plage" de 640 par 360 avec description "Une plage au coucher du soleil" et fond "#f4a261" :
        camera a 0, 4, 9 regardant 0, 0, 0
        lumiere du soleil venant de -1, -2, -0,5 avec intensite 2
        lumiere ambiante 0,4
        cube a 2, 0,5, 0 de 1 par 1 par 1 avec couleur "#e9c46a"
        ${place}
`;
const DECLARATION = 'utiliser composant "Ocean" sur web "./ocean.js" et sur godot "./ocean.gd"';

/** La mer d'essai : un plan bleu de 6 m ; « hauteur des vagues » le soulève (en mètres). Propre : aucun avertissement. */
const OCEAN_GD = `extends MeshInstance3D
## Une mer d'essai, écrite à la main pour Godot : un plan bleu ; Humalis lui donne sa place et ses réglages.

@export var hauteur_vagues := 0.0

func _ready() -> void:
\tvar plan := PlaneMesh.new()
\tplan.size = Vector2(6, 6)
\tmesh = plan
\tvar matiere := StandardMaterial3D.new()
\tmatiere.albedo_color = Color(0.05, 0.35, 0.75)
\tmaterial_override = matiere
`;
const OCEAN_JS = 'export function Ocean({ gl }) { void gl; }\n';
/** La même scène, telle que l'éditeur de Godot l'enregistre : avec ses uid. */
const OCEAN_TSCN_UID = `[gd_scene load_steps=2 format=3 uid="uid://b6x3k2m1n0p9q"]

[ext_resource type="Script" uid="uid://c0a1b2c3d4e5f" path="res://natif/ocean.gd" id="1_ocean"]

[node name="Ocean" type="MeshInstance3D"]
script = ExtResource("1_ocean")
`;
const OCEAN_TSCN = `[gd_scene load_steps=2 format=3]

[ext_resource type="Script" path="res://natif/ocean.gd" id="1_ocean"]

[node name="Ocean" type="MeshInstance3D"]
script = ExtResource("1_ocean")
`;

function compile(texte: string): Application {
  const r = compiler(texte);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return r.application!;
}

const erreursDe = (texte: string) => compiler(texte).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);

/** Le projet Godot d'un programme, ses fichiers Godot donnés comme la commande les lit. */
function projet(texte: string, contenus: Record<string, string>, autres?: Map<string, string>) {
  const application = compile(texte);
  for (const d of application.dessins3d ?? []) {
    d.contenus = {};
    for (const p of ['web', 'godot'] as const) if (d[p] !== undefined && contenus[d[p]!] !== undefined) d.contenus[p] = contenus[d[p]!];
  }
  return genererProjetGodot(application, { nom: 'plage', source: 'plage.humalis', ...(autres ? { fichiersNatifs: autres } : {}) });
}

describe('porte de sortie Godot — la phrase', () => {
  it('« utiliser composant … sur web … et sur godot … » : un composant posé dans une scène 3d, avec ses réglages', () => {
    const application = compile(PLAGE(DECLARATION));
    expect(application.dessins3d).toEqual([{ nom: 'Ocean', web: './ocean.js', godot: './ocean.gd', ligne: 1, composant: true }]);
  });

  it('une scène Godot (.tscn) se joint aussi ; « sur godot » seul suffit', () => {
    expect(compile(PLAGE('utiliser composant "Ocean" sur godot "./natif/ocean.tscn"')).dessins3d).toEqual([{ nom: 'Ocean', godot: './natif/ocean.tscn', ligne: 1, composant: true }]);
  });

  it('« utiliser dessin 3d … et sur godot … » (phrase validée le 8 décembre) : le dessin a aussi son fichier Godot', () => {
    expect(compile(PLAGE('utiliser dessin 3d "Ocean" sur web "./ocean.js" et sur godot "./natif/ocean.gd"')).dessins3d).toEqual([{ nom: 'Ocean', web: './ocean.js', godot: './natif/ocean.gd', ligne: 1 }]);
    expect(compile(PLAGE('utiliser dessin 3d "Ocean" sur godot "./natif/ocean.tscn"')).dessins3d).toEqual([{ nom: 'Ocean', godot: './natif/ocean.tscn', ligne: 1 }]);
    expect(erreursDe(PLAGE('utiliser dessin 3d "Ocean" sur web "./ocean.js" et sur godot "./ocean.cs"'))).toEqual([
      '1 : « ./ocean.cs » : sur godot, le dessin est un script GDScript (.gd) ou une scène Godot (.tscn).',
    ]);
    expect(erreursDe(PLAGE('utiliser dessin 3d "Ocean" sur godot "./a.gd" et sur godot "./b.gd"'))).toEqual(['1 : « sur godot » est donné deux fois pour « Ocean ».']);
    expect(erreursDe(PLAGE('utiliser dessin 3d "Ocean" sur linux "./ocean.c"'))[0]).toContain('web (JavaScript), apple (Swift), android (Kotlin), windows (C#), godot (GDScript ou scène Godot) ou unreal (C++)');
  });

  it('les vues de page écrites à la main restent ce qu’elles sont (sur apple, android, windows)', () => {
    const application = compile('utiliser composant "Carte" sur apple "./Carte.swift"\n\npage "a" :\n    titre "A"\n    Carte\n');
    expect(application.dessins3d ?? []).toEqual([]);
    expect(application.composantsExternes.map((c) => c.nom)).toEqual(['Carte']);
  });

  it('refuse avec sa ligne un fichier Godot qui n’est ni un script .gd ni une scène .tscn', () => {
    expect(erreursDe(PLAGE('utiliser composant "Ocean" sur web "./ocean.js" et sur godot "./ocean.cs"'))).toEqual([
      '1 : « ./ocean.cs » : sur godot, le composant est un script GDScript (.gd) ou une scène Godot (.tscn).',
    ]);
    expect(erreursDe(PLAGE('utiliser composant "Ocean" sur web "./ocean.ts" et sur godot "./ocean.gd"'))[0]).toBe('1 : « ./ocean.ts » : sur web, le composant posé dans une scène est un dessin écrit en JavaScript, dans un fichier .js.');
  });

  it('refuse « sur godot » donné deux fois, et un nom sans majuscule (c’est aussi son nom dans la scène)', () => {
    expect(erreursDe(PLAGE('utiliser composant "Ocean" sur godot "./a.gd" et sur godot "./b.gd"'))).toEqual(['1 : « sur godot » est donné deux fois pour « Ocean ».']);
    expect(erreursDe(PLAGE('utiliser composant "ocean" sur godot "./ocean.gd"', 'cube a 0, 0, 0 de 1 par 1 par 1'))[0]).toMatch(/^1 : un composant posé dans une scène a un nom qui commence par une majuscule/);
  });

  it('le web reçoit le même composant comme un dessin écrit à la main (src/natif/ocean.js)', () => {
    const application = compile(PLAGE(DECLARATION));
    application.dessins3d![0]!.contenus = { web: OCEAN_JS };
    const fichiers = genererProjetMoteur(application, { nom: 'plage', source: 'plage.humalis' });
    expect(fichiers.get('src/natif/ocean.js')).toBe(OCEAN_JS);
    expect(fichiers.get('src/humalis/dessins3d.js')).toContain('"Ocean": d0["Ocean"] ?? d0.default');
  });
});

describe('porte de sortie Godot — le projet produit', () => {
  it('un script .gd : recopié dans natif/, créé par le moteur à sa place, ses réglages donnés ; aucun avertissement', () => {
    const { fichiers, diagnostics } = projet(PLAGE(DECLARATION), { './ocean.gd': OCEAN_GD, './ocean.js': OCEAN_JS });
    expect(diagnostics).toEqual([]);
    expect(fichiers.get('natif/ocean.gd')).toBe(OCEAN_GD);
    expect(fichiers.has('natif/ocean.js')).toBe(false);
    const jeu = fichiers.get('jeu.gd')!;
    expect(jeu).toContain('"forme": "natif", "natif": "res://natif/ocean.gd", "nom": "Ocean", "x": 0.0, "y": 0.0, "z": 0.0, "reglages": {"hauteurVagues": 0.5}');
    expect(fichiers.get('humalis_jeux3d.gd')).toContain('func _natif(');
  });

  it('une scène .tscn posée à une place écrite en toutes lettres : écrite dans principale.tscn (on la voit dans l’éditeur)', () => {
    const texte = PLAGE('utiliser composant "Ocean" sur godot "./natif/ocean.tscn"', 'Ocean a 1, 0, -2 avec hauteur des vagues 0,25');
    const { fichiers, diagnostics } = projet(texte, { './natif/ocean.tscn': OCEAN_TSCN }, new Map([['natif/ocean.gd', Buffer.from(OCEAN_GD).toString('base64')]]));
    expect(diagnostics).toEqual([]);
    expect(fichiers.get('natif/ocean.tscn')).toBe(OCEAN_TSCN);
    expect(fichiers.get('natif/ocean.gd')).toBe(contenuBinaire(Buffer.from(OCEAN_GD).toString('base64')));
    const tscn = fichiers.get('principale.tscn')!;
    expect(tscn).toMatch(/\[ext_resource type="PackedScene" path="res:\/\/natif\/ocean\.tscn" id="(\w+)"\]/);
    const id = /\[ext_resource type="PackedScene" path="res:\/\/natif\/ocean\.tscn" id="(\w+)"\]/.exec(tscn)![1];
    expect(tscn).toContain(`[node name="Ocean_f4" parent="Formes" instance=ExtResource("${id}")]\ntransform = Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 0, -2)\nmetadata/forme = "natif"\nmetadata/cle = "f4"`);
    expect(fichiers.get('jeu.gd')).toContain('{"cle": "f4", "forme": "natif", "reglages": {"hauteurVagues": 0.25}, "fixe": true}');
  });

  it('une scène enregistrée par l’éditeur : l’uid d’un voisin sans son fichier .uid est retiré (Godot suit le chemin), gardé avec lui', () => {
    const texte = PLAGE('utiliser composant "Ocean" sur godot "./natif/ocean.tscn"');
    const script = Buffer.from(OCEAN_GD).toString('base64');
    const sans = projet(texte, { './natif/ocean.tscn': OCEAN_TSCN_UID }, new Map([['natif/ocean.gd', script]]));
    expect(sans.diagnostics).toEqual([]);
    expect(sans.fichiers.get('natif/ocean.tscn')).toBe(OCEAN_TSCN_UID.replace(' uid="uid://c0a1b2c3d4e5f"', ''));
    const avec = projet(texte, { './natif/ocean.tscn': OCEAN_TSCN_UID }, new Map([['natif/ocean.gd', script], ['natif/ocean.gd.uid', Buffer.from('uid://c0a1b2c3d4e5f\n').toString('base64')]]));
    expect(avec.fichiers.get('natif/ocean.tscn')).toBe(OCEAN_TSCN_UID);
    expect(avec.fichiers.get('natif/ocean.gd.uid')).toBe(contenuBinaire(Buffer.from('uid://c0a1b2c3d4e5f\n').toString('base64')));
  });

  it('un dessin 3d avec son fichier Godot est joint et posé comme le composant ; sans lui, un avertissement avec la phrase à écrire', () => {
    const avec = projet(PLAGE('utiliser dessin 3d "Ocean" sur web "./ocean.js" et sur godot "./ocean.gd"'), { './ocean.gd': OCEAN_GD, './ocean.js': OCEAN_JS });
    expect(avec.diagnostics).toEqual([]);
    expect(avec.fichiers.get('natif/ocean.gd')).toBe(OCEAN_GD);
    expect(avec.fichiers.get('jeu.gd')).toContain('"forme": "natif", "natif": "res://natif/ocean.gd", "nom": "Ocean"');
    expect(projet(PLAGE('utiliser dessin 3d "Ocean" sur godot "./ocean.gd"'), { './ocean.gd': 'func _ready():\n\tpass\n' }).diagnostics.map((d) => d.message)[0]).toContain('n’a pas de ligne « extends »');
    const texte = PLAGE('utiliser dessin 3d "Ocean" sur web "./ocean.js"');
    const { diagnostics } = projet(texte, { './ocean.js': OCEAN_JS });
    expect(diagnostics.map((d) => `${d.gravite} ${d.ligne} ${d.message}`)).toEqual([
      'avertissement 10 le dessin écrit à la main « Ocean » n’a pas de fichier pour Godot : déclarez-le avec utiliser dessin 3d "Ocean" sur web "…" et sur godot "./natif/ocean.gd" ; le projet s’ouvre sans lui.',
    ]);
  });

  it('refuse avec sa ligne une scène qui n’en est pas une, un script sans « extends », un chemin res:// absent du projet', () => {
    const scene = PLAGE('utiliser composant "Ocean" sur godot "./natif/ocean.tscn"');
    const mauvais = (contenu: string, autres?: Map<string, string>) => projet(scene, { './natif/ocean.tscn': contenu }, autres).diagnostics.map((d) => `${d.gravite} ${d.ligne} ${d.message}`);
    expect(mauvais('<html></html>')).toEqual(['erreur 1 « ./natif/ocean.tscn » n’est pas une scène Godot : une scène .tscn commence par [gd_scene (enregistrez-la depuis l’éditeur de Godot).']);
    expect(mauvais(OCEAN_TSCN)).toEqual(['erreur 1 la scène « ./natif/ocean.tscn » nomme « res://natif/ocean.gd », qui n’est pas joint au projet : posez-le à côté d’elle (natif/ocean.gd).']);
    expect(mauvais(OCEAN_TSCN.replace('res://natif/ocean.gd', 'res://ailleurs/eau.gd'))).toEqual(['erreur 1 la scène « ./natif/ocean.tscn » nomme « res://ailleurs/eau.gd », qui n’est pas dans le projet produit : un fichier joint nomme ses voisins par res://natif/….']);
    const script = PLAGE(DECLARATION);
    expect(projet(script, { './ocean.gd': 'func _ready():\n\tpass\n' }).diagnostics.map((d) => `${d.gravite} ${d.ligne} ${d.message}`)).toEqual([
      'erreur 1 le script « ./ocean.gd » n’a pas de ligne « extends » : un composant posé dans une scène 3d prolonge un nœud 3d (extends Node3D, MeshInstance3D…).',
    ]);
  });
});

describe.skipIf(!existsSync(cli))('porte de sortie Godot — la commande', () => {
  const compilerDans = (dossier: string, sortie = 'sortie') => spawnSync(process.execPath, [cli, 'compile', 'plage.humalis', '--cible', 'godot', '--sortie', sortie, '--sans-importer'], { cwd: dossier, encoding: 'utf8' });

  it('lit le script à côté du fichier Humalis et le joint ; une scène .tscn emporte ses voisins res://natif/…', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-godot-natif-'));
    try {
      writeFileSync(join(dossier, 'plage.humalis'), PLAGE(DECLARATION));
      writeFileSync(join(dossier, 'ocean.gd'), OCEAN_GD);
      writeFileSync(join(dossier, 'ocean.js'), OCEAN_JS);
      const fini = compilerDans(dossier);
      expect(fini.status, fini.stderr).toBe(0);
      expect(readFileSync(join(dossier, 'sortie/natif/ocean.gd'), 'utf8')).toBe(OCEAN_GD);
      writeFileSync(join(dossier, 'plage.humalis'), PLAGE('utiliser dessin 3d "Ocean" sur web "./ocean.js" et sur godot "./ocean.gd"'));
      const dessin = compilerDans(dossier, 'sortie-dessin');
      expect(dessin.status, dessin.stderr).toBe(0);
      expect(readFileSync(join(dossier, 'sortie-dessin/natif/ocean.gd'), 'utf8')).toBe(OCEAN_GD);
      // La scène et son script, rangés dans natif/.
      mkdirSync(join(dossier, 'natif'));
      writeFileSync(join(dossier, 'natif/ocean.gd'), OCEAN_GD);
      writeFileSync(join(dossier, 'natif/ocean.gd.uid'), 'uid://c0a1b2c3d4e5f\n');
      writeFileSync(join(dossier, 'natif/ocean.tscn'), OCEAN_TSCN_UID);
      writeFileSync(join(dossier, 'plage.humalis'), PLAGE('utiliser composant "Ocean" sur godot "./natif/ocean.tscn"'));
      const scene = compilerDans(dossier, 'sortie2');
      expect(scene.status, scene.stderr).toBe(0);
      expect(readFileSync(join(dossier, 'sortie2/natif/ocean.tscn'), 'utf8')).toBe(OCEAN_TSCN_UID);
      expect(readFileSync(join(dossier, 'sortie2/natif/ocean.gd.uid'), 'utf8')).toBe('uid://c0a1b2c3d4e5f\n');
      expect(readFileSync(join(dossier, 'sortie2/natif/ocean.gd'), 'utf8')).toBe(OCEAN_GD);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('refuse avec sa ligne un fichier absent, un chemin qui sort du projet, un lien qui en sort, un voisin absent : rien n’est écrit', () => {
    const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-natif-refus-'));
    const dossier = join(racine, 'jeu');
    mkdirSync(dossier);
    try {
      writeFileSync(join(racine, 'secret.gd'), 'extends Node3D\n# SECRET_HORS_DU_PROJET\n');
      const refus = (declaration: string) => {
        writeFileSync(join(dossier, 'plage.humalis'), PLAGE(declaration));
        const fini = compilerDans(dossier);
        expect(fini.status).toBe(1);
        expect(existsSync(join(dossier, 'sortie'))).toBe(false);
        return fini.stderr;
      };
      expect(refus('utiliser composant "Ocean" sur godot "./absent.gd"')).toMatch(/ligne 1\b.*le fichier du composant « Ocean » pour godot est introuvable \(\.\/absent\.gd/);
      expect(refus('utiliser dessin 3d "Ocean" sur godot "./absent.gd"')).toMatch(/ligne 1\b.*le fichier du dessin « Ocean » pour godot est introuvable \(\.\/absent\.gd/);
      expect(refus('utiliser dessin 3d "Ocean" sur godot "../secret.gd"')).toMatch(/ligne 1\b/);
      expect(refus('utiliser composant "Ocean" sur godot "../secret.gd"')).toMatch(/ligne 1\b/);
      symlinkSync(join(racine, 'secret.gd'), join(dossier, 'lien.gd'));
      expect(refus('utiliser composant "Ocean" sur godot "./lien.gd"')).toMatch(/ligne 1\b/);
      writeFileSync(join(dossier, 'seule.tscn'), OCEAN_TSCN);
      expect(refus('utiliser composant "Ocean" sur godot "./seule.tscn"')).toMatch(/ligne 1\b.*« res:\/\/natif\/ocean\.gd ».*introuvable/);
      // Un voisin qui sort du projet par un lien : refusé aussi.
      mkdirSync(join(dossier, 'natif'));
      writeFileSync(join(dossier, 'natif/ocean.tscn'), OCEAN_TSCN);
      symlinkSync(join(racine, 'secret.gd'), join(dossier, 'natif/ocean.gd'));
      const sortie = refus('utiliser composant "Ocean" sur godot "./natif/ocean.tscn"');
      expect(sortie).toMatch(/ligne 1\b/);
      expect(sortie).not.toContain('SECRET_HORS_DU_PROJET');
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  }, 60_000);
});

/** La sonde : 30 pas de la scène, puis le composant joint tel que Godot le voit. */
const SONDE_NATIF = String.raw`extends SceneTree
var n := 0
var jeu: Node
func _initialize() -> void:
	jeu = load("res://principale.tscn").instantiate()
	root.add_child(jeu)
func _physics_process(_d: float) -> bool:
	n += 1
	if n < 30:
		return false
	var vus := []
	for c in jeu.get_node("Formes").get_children():
		if c.get_meta("forme", "") == "natif":
			vus.append({"classe": c.get_class(), "script": c.get_script().resource_path if c.get_script() != null else "", "x": c.position.x, "y": c.position.y, "z": c.position.z, "vagues": c.get("hauteur_vagues"), "maillage": c.mesh != null if c is MeshInstance3D else false, "nom": String(c.name)})
	print("NATIF " + JSON.stringify(vus))
	return true
`;

describe.skipIf(!avecGodot)('porte de sortie Godot — dans un vrai Godot', () => {
  const jouer = (fichiers: Map<string, string>, nom: string) => {
    const dossier = mkdtempSync(join(tmpdir(), `humalis-godot-natif-${nom}-`));
    expect(importerProjet(godot!, fichiers, dossier)).toBe(0);
    writeFileSync(join(dossier, 'sonde.gd'), SONDE_NATIF);
    const fini = spawnSync(godot!, ['--headless', '--path', dossier, '-s', 'res://sonde.gd'], { encoding: 'utf8', timeout: 120_000 });
    const sortie = `${fini.stdout}${fini.stderr}`;
    expect(sortie).not.toMatch(/SCRIPT ERROR|ERROR:|WARNING:/);
    const ligne = sortie.split('\n').find((l) => l.startsWith('NATIF '));
    expect(ligne, sortie).toBeDefined();
    return { dossier, vus: JSON.parse(ligne!.slice(6)) as Record<string, unknown>[] };
  };

  it('le script joint : un MeshInstance3D de la scène, à sa place, son réglage reçu ; la scène jointe, écrite dans principale.tscn', () => {
    const script = jouer(projet(PLAGE(DECLARATION, 'Ocean a 0, 0,25, 1 avec hauteur des vagues 0,5'), { './ocean.gd': OCEAN_GD, './ocean.js': OCEAN_JS }).fichiers, 'script');
    expect(script.vus).toEqual([{ classe: 'MeshInstance3D', script: 'res://natif/ocean.gd', x: 0, y: 0.25, z: 1, vagues: 0.5, maillage: true, nom: 'Ocean_f4' }]);
    rmSync(script.dossier, { recursive: true, force: true });
    const texte = PLAGE('utiliser composant "Ocean" sur godot "./natif/ocean.tscn"', 'Ocean a 1, 0, -2 avec hauteur des vagues 0,25');
    const scene = jouer(projet(texte, { './natif/ocean.tscn': OCEAN_TSCN_UID }, new Map([['natif/ocean.gd', Buffer.from(OCEAN_GD).toString('base64')]])).fichiers, 'scene');
    expect(scene.vus).toEqual([{ classe: 'MeshInstance3D', script: 'res://natif/ocean.gd', x: 1, y: 0, z: -2, vagues: 0.25, maillage: true, nom: 'Ocean_f4' }]);
    rmSync(scene.dossier, { recursive: true, force: true });
    // La même mer déclarée par « utiliser dessin 3d … et sur godot … ».
    const dessin = jouer(projet(PLAGE('utiliser dessin 3d "Ocean" sur web "./ocean.js" et sur godot "./ocean.gd"', 'Ocean a 2, 0, 0 avec hauteur des vagues 0,75'), { './ocean.gd': OCEAN_GD, './ocean.js': OCEAN_JS }).fichiers, 'dessin');
    expect(dessin.vus).toEqual([{ classe: 'MeshInstance3D', script: 'res://natif/ocean.gd', x: 2, y: 0, z: 0, vagues: 0.75, maillage: true, nom: 'Ocean_f4' }]);
    rmSync(dessin.dossier, { recursive: true, force: true });
  }, 300_000);

  it.skipIf(!fenetre)('dans une vraie fenêtre : la mer jointe se voit sous le cube (images gardées)', () => {
    const { fichiers } = projet(PLAGE(DECLARATION), { './ocean.gd': OCEAN_GD, './ocean.js': OCEAN_JS });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-godot-natif-fenetre-'));
    try {
      expect(importerProjet(godot!, fichiers, dossier)).toBe(0);
      const images = join(dossier, 'images');
      mkdirSync(images);
      const film = spawnSync(godot!, ['--path', dossier, '--write-movie', join(images, 'plage.png'), '--fixed-fps', '60', '--quit-after', '60'], { encoding: 'utf8', timeout: 120_000 });
      expect(film.status, film.stderr).toBe(0);
      const ecrites = readdirSync(images).filter((f) => f.endsWith('.png')).sort();
      expect(ecrites.length).toBeGreaterThanOrEqual(59);
      if (process.env.HUMALIS_CAPTURES) {
        mkdirSync(process.env.HUMALIS_CAPTURES, { recursive: true });
        copyFileSync(join(images, ecrites.at(-1)!), join(process.env.HUMALIS_CAPTURES, 'porte-sortie-godot.png'));
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 300_000);
});
