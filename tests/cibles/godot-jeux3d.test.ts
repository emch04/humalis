import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { octetsAEcrire } from '../../src/cibles/binaire.js';
import { axesVue, lineaire, quaternionDe, tableEtalonnage, trs } from '../../src/cibles/godot/jeux3d.js';
import { nombreTscn } from '../../src/cibles/godot/jeux2d.js';
import type { InfoMedia } from '../../src/ri/medias.js';
import { importerProjet } from '../aide-godot-jeux.js';
import { glbEnGltf, imageAttendue, jouerDansGodot3d, jouerSurLeMoteur3d, relu, type Scenario3d } from '../aide-godot-jeux3d.js';

// La cible Godot, étape G4 (plan 2026-12-06-cibles-moteurs) : les jeux 3D. Caméras, primitives, matériaux, lumières,
// ombres, modèles glTF (et instances), ciel et brouillard deviennent des nœuds natifs de Godot. Les essais qui lancent
// Godot ne tournent que si HUMALIS_GODOT donne le chemin de son exécutable : ils jouent le même scénario sur le moteur
// de Humalis (dans Node, sans physique : elle vient à l'étape G5) et dans Godot, et comparent après chaque pas la caméra,
// les transformations des nœuds, leurs couleurs et leurs lumières.

const EXEMPLES = new URL('../../exemples/jeux/', import.meta.url).pathname;
const GARAGE = readFileSync(join(EXEMPLES, 'garage/garage.humalis'), 'utf8');
const ATELIER = readFileSync(join(EXEMPLES, 'atelier/atelier.humalis'), 'utf8');
const godot = process.env.HUMALIS_GODOT;
const avecGodot = Boolean(godot && existsSync(godot));

const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};

const lire = (dossier: string, chemins: string[]) => new Map(chemins.map((c) => [c, readFileSync(join(EXEMPLES, dossier, c)).toString('base64')] as const));
const medias = (dossier: string, chemins: string[]): Map<string, InfoMedia> => new Map([...lire(dossier, chemins)].map(([c, contenu]) => [c, { octets: contenu.length, contenu }]));

const projetAtelier = () => genererProjetGodot(compile(ATELIER), { nom: 'atelier', source: 'atelier.humalis', medias: medias('atelier', ['feuille.png']), fichiers3d: lire('atelier', ['atelier.glb']) });
const projetGarage = () => genererProjetGodot(compile(GARAGE), { nom: 'garage', source: 'garage.humalis', medias: medias('garage', ['choc.wav']), fichiers3d: lire('garage', ['voiture.glb', 'bras.glb']) });

/** Un jeu d'essai : la boîte avance au clavier et tourne à chaque image, la caméra la vise, la souris tourne la caméra, le doigt touche la boîte. */
const ESSAI = `page "essai3d" :
    materiau "rouge" avec couleur "#e63946" et metal 0,2 et rugosite 0,4
    variable boite = fiche avec x 0 et y 0,5 et z 0 et largeur 1 et hauteur 1 et profondeur 1 et rotation 0
    variable angle = 0
    variable teinte = "#2a9d8f"
    variable arbres = [fiche avec x -3 et y 0 et z -2 et rotation 30, fiche avec x 3 et y 0 et z -2 et rotation 90 et echelle 0,5]
    variable touchee = faux
    titre "Essai 3d"
    scene 3d "essai" de 640 par 360 avec description "Une boîte rouge, des boules, des voitures" et fond "#101820" :
        camera a 0, 3, 8 regardant boite.x, 0,5, 0 avec champ de vision 50 degres
        plan a 0, 0, 0 de 20 par 20 avec couleur "#556b2f"
        cube a boite.x, boite.y, boite.z de 1 par 1 par 1 avec materiau "rouge" et rotation 0, angle, 0 degres
        pour chaque arbre dans arbres :
            sphere a arbre.x, 1, arbre.z de rayon 0,5 avec couleur teinte
        modele "voiture.glb" a 2, 0, 2 avec echelle 0,5 et rotation 0, angle * 2, 0 degres
        modeles "voiture.glb" selon arbres
        si touchee :
            cube a 0, 2, 0 de 0,3 par 0,3 par 0,3 avec couleur "#ffffff"
        lumiere a boite.x, 2, 1 avec couleur "#ffd2a0" et portee 6
        lumiere du soleil venant de -1, -2, -0,5 avec intensite 2,5 et ombres sur 30 metres
        lumiere ambiante 0,3

    a chaque image :
        si la touche "droite" est enfoncee :
            changer boite.x par boite.x + 0,05
        si la touche "gauche" est enfoncee :
            changer boite.x par boite.x - 0,05
        changer angle par angle + 1,5
        tourner la camera de axe horizontal de la souris
        si l'utilisateur touche boite :
            changer touchee par vrai
            changer teinte par "#e9c46a"
`;
const projetEssai = () => genererProjetGodot(compile(ESSAI), { nom: 'essai3d', source: 'essai3d.humalis', fichiers3d: lire('garage', ['voiture.glb']) });

describe('cible Godot — les jeux 3D : le projet de l’atelier (G4)', () => {
  const { fichiers, diagnostics } = projetAtelier();
  const tscn = fichiers.get('principale.tscn')!;
  const jeu = fichiers.get('jeu.gd')!;

  it('se traduit sans erreur ni avertissement, avec le moteur des jeux 3D, le modèle .glb tel qu’il est écrit et l’image du lierre', () => {
    expect(diagnostics).toEqual([]);
    for (const f of ['project.godot', 'principale.tscn', 'jeu.gd', 'humalis.gd', 'humalis_jeux.gd', 'humalis_jeux3d.gd', 'modeles/atelier.glb', 'images/feuille.png', 'LISEZMOI.md']) expect(fichiers.has(f), f).toBe(true);
    expect(octetsAEcrire(fichiers.get('modeles/atelier.glb')!)).toEqual(new Uint8Array(readFileSync(join(EXEMPLES, 'atelier/atelier.glb'))));
    expect(fichiers.get('humalis_jeux3d.gd')).toMatch(/^## Produit par Humalis[^\n]*\n(##[^\n]*\n)*extends "res:\/\/humalis_jeux.gd"\n/);
    expect(fichiers.get('LISEZMOI.md')).toContain('MeshInstance3D');
  });

  it('principale.tscn : la caméra, le soleil, l’environnement et les formes écrites en toutes lettres, déplaçables dans l’éditeur', () => {
    expect(tscn).toMatch(/^\[gd_scene load_steps=11 format=3\]/);
    expect(tscn).toContain('[node name="Atelier" type="Node3D"]');
    // La caméra : l'œil à 0, 2,2, 6,5, qui regarde 0, 1,1, 0 (la base ligne par ligne, puis la place), 50 degrés.
    expect(tscn).toContain('[node name="Camera" type="Camera3D" parent="."]\ntransform = Transform3D(1, 0, 0, 0, 0.98598087, 0.1668583, 0, -0.1668583, 0.98598087, 0, 2.2, 6.5)\ncurrent = true\nfov = 50');
    // Le néon : un cube de taille 1 agrandi, sans ombre, sa lueur de 5 en bleu.
    expect(tscn).toContain('[node name="Cube_f2" type="MeshInstance3D" parent="Formes"]\ntransform = Transform3D(0.08, 0, 0, 0, 1.4, 0, 0, 0, 0.08, -2.7, 2.2, -2.9)\ncast_shadow = 0');
    // Sa matière, sur le nuanceur de l'éclairage du moteur de Humalis (G7) : couleur linéaire, lueur = couleur × 5.
    const v = (x: number[]) => `Vector${x.length}(${x.map((n) => nombreTscn(n)).join(', ')})`;
    expect(tscn).toContain(`shader = ExtResource("4_eclairage")\nshader_parameter/matiere_couleur = ${v([...lineaire('#0c0c0c', [0, 0, 0]), 1])}\nshader_parameter/matiere_metal = 0\nshader_parameter/matiere_rugosite = 0.5\nshader_parameter/uv_echelle = Vector2(1, 1)\nshader_parameter/matiere_lueur = ${v(lineaire('#3cc8ff', [0, 0, 0]).map((c) => c * 5))}\nshader_parameter/recoit_ombre = false`);
    expect(tscn).toContain('[ext_resource type="Shader" path="res://humalis_eclairage.gdshader" id="4_eclairage"]');
    // La vitre : tournée de 90 degrés autour de x, transparente à 80 %.
    expect(tscn).toContain('transform = Transform3D(0.8, 0, 0, 0, 2.220446e-16, -1.2, 0, 1, 2.6645354e-16, 0.9, 0.6, 1.3)');
    expect(tscn).toContain(`shader = ExtResource("5_melange")\nshader_parameter/matiere_couleur = ${v([...lineaire('#e8f4ff', [0, 0, 0]), 0.2])}\nshader_parameter/matiere_metal = 0\nshader_parameter/matiere_rugosite = 0.05\nshader_parameter/uv_echelle = Vector2(1, 1)\nshader_parameter/mode_alpha = 2`);
    // Le soleil (une force de 2 : une énergie de 2 / π) et ses ombres sur 15 mètres ; la lampe.
    expect(tscn).toContain('[node name="Soleil" type="DirectionalLight3D" parent="."]');
    expect(tscn).toContain('light_energy = 0.63661975\nshadow_enabled = true\ndirectional_shadow_max_distance = 15');
    expect(tscn).toContain('[node name="Lumiere_f6" type="OmniLight3D" parent="Formes"]\ntransform = Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, 1.5, 2.2, 1.2)\nlight_color = Color(1, 0.8279951, 0.6331777, 1)\nlight_energy = 3.1830988\nomni_range = 8');
    // Le fond (dé-tonalisé) et la lumière ambiante de 0,25.
    expect(tscn).toContain('background_mode = 1\nbackground_color = Color(0.1030773, 0.12132853, 0.16665715, 1)\nambient_light_source = 2\nambient_light_color = Color(0.5370987, 0.5370987, 0.5370987, 1)');
    expect(tscn).toContain('tonemap_mode = 1\ntonemap_white = 100.0');
  });

  it('jeu.gd : le modèle et le lierre (une image : créé par le script), les matériaux relus après chaque événement', () => {
    expect(jeu).toMatch(/^extends Node3D\n/);
    expect(jeu).toContain('const J = preload("res://humalis_jeux3d.gd")');
    expect(jeu).toContain('_dessin.append({"cle": "f1", "forme": "modele", "modele": "res://modeles/atelier.glb", "x": 0.0, "y": 0.0, "z": 0.0})');
    expect(jeu).toContain('"forme": "plan", "x": 2.5, "y": 1.7, "z": -2.9, "rx": 90.0, "ry": 0.0, "rz": 0.0, "largeur": 1.4, "profondeur": 1.4, "materiau": "lierre"');
    expect(jeu).toContain('m["lierre"] = {"texture": "res://images/feuille.png", "decoupe": true}');
    expect(jeu).toContain('_jeu.materiaux = _materiaux()');
    // La caméra fixe garde ses valeurs : le rayon du doigt part d'elle.
    expect(jeu).toContain('{"cle": "f0", "forme": "vue", "x": 0.0, "y": 2.2, "z": 6.5, "cx": 0.0, "cy": 1.1, "cz": 0.0, "champ": 50.0, "fixe": true}');
  });
});

describe('cible Godot — les jeux 3D : le garage (G4 ; sa physique : godot-physique.test.ts)', () => {
  const { fichiers, diagnostics } = projetGarage();
  const jeu = fichiers.get('jeu.gd')!;

  it('se traduit : le fanion écrit à la main est dit en avertissement, avec sa ligne (la physique est traduite, G5 ; le son placé, G6)', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dits = diagnostics.map((d) => `${d.ligne} ${d.message}`);
    expect(dits.map((d) => d.slice(0, 39))).toEqual(['40 le dessin écrit à la main « Fanion »']);
    expect(jeu).toContain('_jeu.jouer_son_3d("res://sons/choc.wav", null, mur)');
    for (const f of ['modeles/voiture.glb', 'modeles/bras.glb', 'sons/choc.wav']) expect(fichiers.has(f), f).toBe(true);
  });

  it('jeu.gd : la caméra qui suit, « tourner la camera », le doigt sur la boule, le modèle animé', () => {
    expect(jeu).toContain('"forme": "poursuite", "suit": voiture, "distance": 7.0, "champ": 60.0');
    expect(jeu).toContain('_jeu.tourner_camera(_jeu.souris("horizontal"))');
    expect(jeu).toContain('_jeu.objet_touche(boule)');
    expect(jeu).toContain('"forme": "modele", "modele": "res://modeles/bras.glb", "x": -6.0, "y": 0.0, "z": -6.0, "echelle": 1.5, "ph": "fixe", "k": "38", "animation": "plier"');
    expect(jeu).toContain('"forme": "vehicule", "modele": "res://modeles/voiture.glb"');
    expect(jeu).toContain('_jeu.capturer = true');
    expect(jeu).toContain('_jeu.ciel_degrade = true');
    // La physique (G5) : la fiche relue dans son corps, la voiture conduite.
    expect(jeu).toContain('_jeu.conduire(voiture, gaz, volant, freinage)');
  });
});

describe('cible Godot — les jeux 3D : ce qui vient aux étapes suivantes', () => {
  const diagnosticsDe = (scene: string, image = '') => genererProjetGodot(compile(`page "p" :\n    variable v = fiche avec x 0 et y 0 et z 0\n    scene 3d "s" de 400 par 300 avec description "d" :\n${scene}${image}`), { nom: 'p', source: 'p.humalis' }).diagnostics;


  it('le rendu réaliste est traduit (G7) ; les rayons du soleil dans le brouillard sont dits en avertissement', () => {
    expect(diagnosticsDe('        rendu realiste\n        cube a 0, 0, 0 de 1 par 1 par 1\n')).toEqual([]);
    const d = diagnosticsDe('        lumiere du soleil venant de 1, -1, 0 avec ombres\n        brouillard entre 10 et 50 metres avec rayons du soleil\n');
    expect(d).toEqual([expect.objectContaining({ gravite: 'avertissement', ligne: 5, message: expect.stringContaining('les rayons du soleil dans le brouillard ne sont pas encore traduits pour Godot') })]);
  });

  it('les calculs de la cible sont ceux du moteur : rotation en y, puis x, puis z ; taille 1 agrandie ; la vue vers la cible', () => {
    // Un quart de tour autour de y : x devient -z.
    const [x, y, z, o] = trs([1, 2, 3], quaternionDe(0, 90, 0), [2, 1, 1]);
    expect(x!.map((v) => Math.round(v * 1e12) / 1e12)).toEqual([0, 0, -2]);
    expect(y).toEqual([0, 1, 0]);
    expect(z!.map((v) => Math.round(v * 1e12) / 1e12)).toEqual([1, 0, 0]);
    expect(o).toEqual([1, 2, 3]);
    // La caméra regarde vers son -z.
    expect(axesVue([0, 0, 5], [0, 0, 0])).toEqual([[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
  });
});

// ─── Image par image, contre le moteur de Humalis ─────────────────────────

/** La caméra du moteur (regarder), en 64 bits, comme humalis_jeux3d.gd. */
const axes = (oeil: number[], cible: number[]) => axesVue(oeil, cible);

function comparer(nom: string, source: string, projet: Map<string, string>, couche: string, scenario: Scenario3d & { largeur: number; hauteur: number }, modeles: string[]) {
  const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-g4-'));
  try {
    const application = compile(source);
    const web = genererProjetMoteur(application, { nom, source: `${nom}.humalis` });
    const reference = jouerSurLeMoteur3d(web, join(racine, 'web'), couche, scenario);
    expect(importerProjet(godot!, projet, join(racine, 'godot'))).toBe(0);
    for (const m of modeles) expect(existsSync(join(racine, 'godot', 'modeles', m)), m).toBe(true);
    const joue = jouerDansGodot3d(godot!, join(racine, 'godot'), scenario);
    expect(joue).toHaveLength(scenario.images);
    for (let k = 0; k < scenario.images; k++) {
      expect(relu(joue[k]), `l'image ${k}`).toEqual(relu(imageAttendue(reference[k], axes)));
    }
    return { joue, reference };
  } finally {
    rmSync(racine, { recursive: true, force: true });
  }
}

/** La boîte avance à droite, la souris glisse (la caméra tourne), puis le doigt touche la boîte : un cube blanc apparaît. */
const SCENARIO_ESSAI: Scenario3d & { largeur: number; hauteur: number } = {
  images: 240,
  largeur: 640,
  hauteur: 360,
  entrees: [
    { image: 10, genre: 'appuyer', touche: 'droite' },
    { image: 60, genre: 'relacher', touche: 'droite' },
    { image: 70, genre: 'souris', dx: 12, dy: 0 },
    { image: 71, genre: 'souris', dx: 30, dy: 3 },
    { image: 90, genre: 'souris', dx: -20, dy: 0 },
    { image: 100, genre: 'appuyer', touche: 'gauche' },
    { image: 130, genre: 'relacher', touche: 'gauche' },
    // Le doigt à côté de la boîte, puis dessus.
    { image: 150, genre: 'poser', x: 40, y: 40 },
    { image: 152, genre: 'lever', x: 40, y: 40 },
    { image: 170, genre: 'poser', x: 348, y: 180 },
    { image: 172, genre: 'lever', x: 348, y: 180 },
  ],
};

describe('cible Godot — les jeux 3D se placent dans Godot comme sur le moteur de Humalis, image par image', () => {
  it.skipIf(!avecGodot)('le jeu d’essai : caméra visée et tournée à la souris, boîte au clavier, rotations, modèle, instances, lumière qui suit, doigt sur la boîte', () => {
    const { joue } = comparer('essai3d', ESSAI, projetEssai().fichiers, 'src/couches/essai3d.js', SCENARIO_ESSAI, ['voiture.glb']);
    // La partie a eu lieu : la boîte a avancé, la caméra a tourné, le doigt a fait paraître le cube blanc.
    const formes = (k: number) => (joue[k]!.formes as { g: string; m: string[] }[]);
    expect(Number(formes(59).find((f) => f.g === 'cube')!.m[9])).toBeGreaterThan(2);
    expect(formes(160).filter((f) => f.g === 'cube')).toHaveLength(1);
    expect(formes(200).filter((f) => f.g === 'cube')).toHaveLength(2);
  }, 600_000);

  it.skipIf(!avecGodot)('l’atelier : 120 images', () => {
    comparer('atelier', ATELIER, projetAtelier().fichiers, 'src/couches/atelier.js', { images: 120, largeur: 960, hauteur: 540, entrees: [] }, ['atelier.glb']);
  }, 600_000);

  it.skipIf(!avecGodot)('le garage, sans la physique : la caméra qui suit, tournée à la souris ; le mur, la boule, les caisses, la voiture, le bras', () => {
    comparer('garage', GARAGE, projetGarage().fichiers, 'src/couches/garage.js', {
      images: 300, largeur: 800, hauteur: 500,
      entrees: [{ image: 20, genre: 'souris', dx: 40, dy: 0 }, { image: 21, genre: 'souris', dx: 60, dy: 0 }, { image: 120, genre: 'souris', dx: -90, dy: 0 }, { image: 200, genre: 'appuyer', touche: 'haut' }, { image: 260, genre: 'relacher', touche: 'haut' }],
    }, ['voiture.glb', 'bras.glb']);
  }, 600_000);
});

// ─── Dans une vraie fenêtre ───────────────────────────────────────────────
// Avec HUMALIS_GODOT_FENETRE=1, l'atelier et le garage sont joués dans une fenêtre de Godot (rendu par la carte
// graphique) ; les captures sont écrites dans HUMALIS_CAPTURES (sinon un dossier temporaire, effacé ensuite).

describe('cible Godot — l’atelier et le garage dans une vraie fenêtre de Godot', () => {
  for (const [nom, source, projet, couche, largeur, hauteur, modeles] of [
    ['atelier', ATELIER, projetAtelier, 'src/couches/atelier.js', 960, 540, ['atelier.glb']],
    ['garage', GARAGE, projetGarage, 'src/couches/garage.js', 800, 500, ['voiture.glb', 'bras.glb']],
  ] as const) {
    it.skipIf(!avecGodot || process.env.HUMALIS_GODOT_FENETRE !== '1')(`${nom} : s’affiche, placé comme sur le moteur de Humalis à chaque image`, () => {
      const captures = join(process.env.HUMALIS_CAPTURES ?? mkdtempSync(join(tmpdir(), 'humalis-godot-g4-captures-')), nom);
      mkdirSync(captures, { recursive: true });
      const scenario: Scenario3d & { largeur: number; hauteur: number } = {
        images: 240, largeur, hauteur, fenetre: true, captures: [0, 60, 239], dossierCaptures: captures,
        entrees: nom === 'garage' ? [{ image: 120, genre: 'souris', dx: 150, dy: 0 }] : [],
      };
      comparer(nom, source, projet().fichiers, couche, scenario, [...modeles]);
      for (const k of [0, 60, 239]) expect(existsSync(join(captures, `image-${String(k).padStart(4, '0')}.png`)), `capture ${k}`).toBe(true);
    }, 600_000);
  }
});

// ─── Le ciel, le brouillard, les matériaux à images (qu'aucun exemple ne montre encore) ─

/** L'exemple « Vallée » du guide, et un cube de roche aux images répétées (texture, relief, rugosité et métal). */
const VALLEE = `page "vallee" :
    materiau "pierre" avec couleur "#8c8d91" et metal 0 et rugosite 0,85
    materiau "roche" avec texture "roche.png" et relief "roche-relief.png" et rugosite "roche-rugosite.png" et repetition 4
    variable heure_du_jour = 17,5
    titre "Vallée"
    scene 3d "vallee" de 800 par 500 avec description "Une vallée au coucher du soleil avec ombres et brouillard" :
        camera a 0, 4, 12 regardant 0, 1, 0
        ciel avec heure heure_du_jour
        brouillard entre 30 et 180 metres
        plan a 0, 0, 0 de 120 par 120 avec materiau "pierre"
        cube a -2, 1, 0 de 2 par 2 par 2 avec materiau "roche"
    a chaque image :
        changer heure_du_jour par heure_du_jour + 0,05 * ecart
`;
const PANORAMA = `page "panorama" :
    scene 3d "panorama" de 640 par 360 avec description "Un cube sous un ciel en image" :
        ciel avec image "herbe.png"
        cube a 0, 0, 0 de 1 par 1 par 1
`;

/** Le script qui lance la scène 30 pas, puis dit son environnement et les matériaux de ses cubes. */
const SONDE_ENVIRONNEMENT = String.raw`extends SceneTree
var n := 0
var jeu: Node
func _initialize() -> void:
	jeu = load("res://principale.tscn").instantiate()
	root.add_child(jeu)
func _physics_process(_d: float) -> bool:
	n += 1
	if n < 30:
		return false
	var e: Environment = jeu.get_node("Environnement").environment
	var ciel = e.sky.sky_material.get_class() if e.sky != null and e.sky.sky_material != null else ""
	var mats := []
	for c in jeu.get_node("Formes").get_children():
		if c is MeshInstance3D:
			var m: ShaderMaterial = c.material_override
			var uv: Vector2 = m.get_shader_parameter("uv_echelle")
			mats.append({"texture": m.get_shader_parameter("image") != null, "relief": m.get_shader_parameter("relief_actif") == true and m.get_shader_parameter("relief") != null, "rugosite": m.get_shader_parameter("carte_rugosite") != null, "uv": [uv.x, uv.y]})
	# Le brouillard du moteur (G7) : le quadrilatère posé après la scène, et ses bornes dans les variables globales.
	var b: Vector4 = jeu._jeu._globales["humalis_brouillard"]
	var nuanceur_ciel: String = e.sky.sky_material.shader.resource_path if e.sky != null and e.sky.sky_material is ShaderMaterial else ""
	print("ENV " + JSON.stringify({"fond": e.background_mode, "ciel": ciel, "nuanceur_ciel": nuanceur_ciel, "brouillard": jeu.get_node_or_null("Camera/Brouillard") != null and not e.fog_enabled, "debut": b.x, "fin": b.y, "ambiante": e.ambient_light_source, "soleil": jeu.get_node("Soleil").light_energy > 0.0, "materiaux": mats}))
	return true
`;

describe('cible Godot — le ciel, le brouillard et les matériaux à images', () => {
  it.skipIf(!avecGodot)('le ciel physique à une heure (et le soleil qu’il règle), le brouillard linéaire, une roche aux images répétées : dans Godot, sans erreur', () => {
    const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-g4-'));
    try {
      const { fichiers, diagnostics } = genererProjetGodot(compile(VALLEE), { nom: 'vallee', source: 'vallee.humalis', medias: medias('terrain', ['roche.png', 'roche-relief.png', 'roche-rugosite.png']) });
      expect(diagnostics).toEqual([]);
      expect(importerProjet(godot!, fichiers, join(racine, 'g'))).toBe(0);
      const sortie = lancerSonde(join(racine, 'g'));
      expect(sortie).toEqual({ fond: 2, ciel: 'ShaderMaterial', nuanceur_ciel: 'res://humalis_ciel.gdshader', brouillard: true, debut: 30, fin: 180, ambiante: 2, soleil: true, materiaux: [
        { texture: false, relief: false, rugosite: false, uv: [1, 1] },
        // Une BoxMesh range ses faces sur une image de 3 par 2 : chaque face montre l'image entière, 4 fois.
        { texture: true, relief: true, rugosite: true, uv: [12, 8] },
      ] });
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  }, 300_000);

  it.skipIf(!avecGodot)('le ciel en image : un panorama recopié tel qu’il est écrit, importé par Godot', () => {
    const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-g4-'));
    try {
      const { fichiers, diagnostics } = genererProjetGodot(compile(PANORAMA), { nom: 'panorama', source: 'panorama.humalis', fichiers3d: lire('terrain', ['herbe.png']) });
      expect(diagnostics).toEqual([]);
      expect(fichiers.has('ciels/herbe.png')).toBe(true);
      expect(importerProjet(godot!, fichiers, join(racine, 'g'))).toBe(0);
      expect(lancerSonde(join(racine, 'g'))).toMatchObject({ fond: 2, ciel: 'PanoramaSkyMaterial', ambiante: 3 });
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  }, 300_000);
});

function lancerSonde(dossier: string): unknown {
  writeFileSync(join(dossier, 'sonde.gd'), SONDE_ENVIRONNEMENT);
  const fini = spawnSync(godot!, ['--headless', '--path', dossier, '-s', 'res://sonde.gd'], { encoding: 'utf8', timeout: 120_000 });
  expect(fini.stderr).not.toMatch(/SCRIPT ERROR|ERROR:|WARNING:/);
  const ligne = fini.stdout.split('\n').find((l) => l.startsWith('ENV '));
  return JSON.parse(ligne!.slice(4));
}

// ─── G5, étape 1 : les restes de G4 décidés par le responsable ────────────

/** Des nombres de 32 bits en octets (petit-boutiste), écrits en hexadécimal : comme to_byte_array().hex_encode() de Godot. */
const hexa32 = (nombres: number[]) => Buffer.from(new Float32Array(nombres).buffer).toString('hex');

/** La table attendue : ses places, et ses couleurs (gris, opaques). */
function tableAttendue(): { places: string; couleurs: string } {
  const { places, valeurs } = tableEtalonnage();
  return { places: hexa32(places), couleurs: hexa32(valeurs.flatMap((v) => [v, v, v, 1])) };
}

/** Relit dans principale.tscn la table écrite (ses nombres tels que Godot les lira, en 32 bits). */
function tableEcrite(tscn: string): { places: string; couleurs: string } {
  const lire = (nom: string) => (new RegExp(`\\n${nom} = Packed(?:Float32|Color)Array\\(([^)]*)\\)`).exec(tscn)?.[1] ?? '').split(', ').map(Number);
  return { places: hexa32(lire('offsets')), couleurs: hexa32(lire('colors')) };
}

/** Le script qui lit la table de la scène sans lancer le jeu, celle que le moteur calcule, puis celle du jeu lancé. */
const SONDE_ETALONNAGE = String.raw`extends SceneTree
const J = preload("res://humalis_jeux3d.gd")
var n := 0
var jeu: Node
static func _table(t: GradientTexture1D) -> Dictionary:
	if t == null or t.gradient == null:
		return {}
	return {"places": t.gradient.offsets.to_byte_array().hex_encode(), "couleurs": t.gradient.colors.to_byte_array().hex_encode(), "largeur": t.width}
func _initialize() -> void:
	var s: PackedScene = load("res://principale.tscn")
	var avant := s.instantiate()
	var env: Environment = avant.get_node("Environnement").environment
	print("SCENE " + JSON.stringify({"table": _table(env.adjustment_color_correction), "active": env.adjustment_enabled, "fixe": avant.get_node("Environnement").has_meta("fixe")}))
	print("CALCUL " + JSON.stringify({"table": _table(J.courbe_ecran())}))
	avant.free()
	jeu = s.instantiate()
	root.add_child(jeu)
func _physics_process(_d: float) -> bool:
	n += 1
	if n < 10:
		return false
	var env: Environment = jeu.get_node("Environnement").environment
	print("JEU " + JSON.stringify({"table": _table(env.adjustment_color_correction), "active": env.adjustment_enabled}))
	return true
`;

describe('cible Godot — la table d’étalonnage écrite dans principale.tscn (décision du responsable)', () => {
  it('l’atelier (environnement écrit en entier) et la vallée (ciel calculé) portent la table : 256 points, les nombres du moteur', () => {
    const atelier = projetAtelier().fichiers.get('principale.tscn')!;
    const vallee = genererProjetGodot(compile(VALLEE), { nom: 'vallee', source: 'vallee.humalis' }).fichiers.get('principale.tscn')!;
    for (const tscn of [atelier, vallee]) {
      expect(tscn).toContain('[sub_resource type="Gradient" id="Gradient_etalonnage"]\noffsets = PackedFloat32Array(0, 0.003921569, 0.007843138, ');
      expect(tscn).toContain('[sub_resource type="GradientTexture1D" id="GradientTexture1D_etalonnage"]\ngradient = SubResource("Gradient_etalonnage")');
      expect(tscn).toContain('tonemap_mode = 1\ntonemap_white = 100.0\nadjustment_enabled = true\nadjustment_color_correction = SubResource("GradientTexture1D_etalonnage")');
      expect(tableEcrite(tscn)).toEqual(tableAttendue());
      // Les ressources sont écrites avant ce qui les nomme.
      expect(tscn.indexOf('id="GradientTexture1D_etalonnage"]')).toBeLessThan(tscn.indexOf('id="Environment_scene"]'));
    }
    // L'environnement de la vallée dépend de l'heure du ciel : le jeu le règle (il n'est pas « fixe »).
    expect(vallee).toContain('[node name="Environnement" type="WorldEnvironment" parent="."]\nenvironment = SubResource("Environment_scene")\n');
    expect(vallee).not.toMatch(/Environment_scene"\)\nmetadata\/fixe/);
    expect(atelier).toMatch(/Environment_scene"\)\nmetadata\/fixe = true/);
  });

  for (const [nom, source, fixe] of [['l’atelier', ATELIER, true], ['la vallée', VALLEE, false]] as const) {
    it.skipIf(!avecGodot)(`dans Godot, ${nom} : la table de la scène (ce que montre l’éditeur) est, bit pour bit, celle que le moteur calcule, et le jeu la garde`, () => {
      const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-g5-'));
      try {
        const { fichiers } = nom === 'l’atelier' ? projetAtelier() : genererProjetGodot(compile(source), { nom: 'vallee', source: 'vallee.humalis', medias: medias('terrain', ['roche.png', 'roche-relief.png', 'roche-rugosite.png']) });
        expect(importerProjet(godot!, fichiers, join(racine, 'g'))).toBe(0);
        writeFileSync(join(racine, 'g', 'sonde.gd'), SONDE_ETALONNAGE);
        const fini = spawnSync(godot!, ['--headless', '--path', join(racine, 'g'), '-s', 'res://sonde.gd'], { encoding: 'utf8', timeout: 120_000 });
        expect(fini.stderr).not.toMatch(/SCRIPT ERROR|ERROR:|WARNING:/);
        const ligne = (debut: string) => JSON.parse(fini.stdout.split('\n').find((l) => l.startsWith(`${debut} `))!.slice(debut.length + 1));
        const table = { ...tableAttendue(), largeur: 256 };
        expect(ligne('SCENE')).toEqual({ table, active: true, fixe });
        expect(ligne('CALCUL')).toEqual({ table });
        expect(ligne('JEU')).toEqual({ table, active: true });
      } finally {
        rmSync(racine, { recursive: true, force: true });
      }
    }, 300_000);
  }
});

/** L'atelier, son modèle défait en .gltf (texte), .bin et images, rangé dans un dossier à part. */
const ATELIER_GLTF = ATELIER.replace('modele "atelier.glb"', 'modele "atelier-gltf/atelier.gltf"');
const morceauxGltf = () => glbEnGltf(new Uint8Array(readFileSync(join(EXEMPLES, 'atelier/atelier.glb'))), 'atelier');
const projetAtelierGltf = () => genererProjetGodot(compile(ATELIER_GLTF), {
  nom: 'atelier', source: 'atelier.humalis', medias: medias('atelier', ['feuille.png']),
  fichiers3d: new Map([...morceauxGltf()].map(([c, o]) => [`atelier-gltf/${c}`, Buffer.from(o).toString('base64')])),
});

/** Ce que Godot a importé du modèle : ses maillages, et ceux de ses matériaux qui ont une image. */
const SONDE_MODELE = String.raw`extends SceneTree
var n := 0
var jeu: Node
var maillages := 0
var images := 0
func _initialize() -> void:
	jeu = load("res://principale.tscn").instantiate()
	root.add_child(jeu)
func _compter(noeud: Node) -> void:
	for c in noeud.get_children():
		if c is MeshInstance3D and c.mesh != null:
			maillages += 1
			for k in c.mesh.get_surface_count():
				var m = c.mesh.surface_get_material(k)
				if m is BaseMaterial3D and m.albedo_texture != null:
					images += 1
		_compter(c)
func _physics_process(_d: float) -> bool:
	n += 1
	if n < 5:
		return false
	for c in jeu.get_node("Formes").get_children():
		if c.get_meta("forme", "") == "modele":
			_compter(c)
	print("MODELE " + JSON.stringify({"maillages": maillages, "images": images}))
	return true
`;

describe('cible Godot — les modèles .gltf, recopiés avec leurs fichiers (décision du responsable)', () => {
  it('le .gltf, son .bin et ses images sont recopiés sous modeles/, à la même place relative, tels qu’ils sont écrits', () => {
    const { fichiers, diagnostics } = projetAtelierGltf();
    expect(diagnostics).toEqual([]);
    for (const [chemin, octets] of morceauxGltf()) {
      expect(octetsAEcrire(fichiers.get(`modeles/atelier-gltf/${chemin}`)!), chemin).toEqual(octets);
    }
    expect([...fichiers.keys()].filter((c) => c.startsWith('modeles/') && c !== 'modeles/placements.json').sort()).toEqual(['modeles/atelier-gltf/atelier.bin', 'modeles/atelier-gltf/atelier.gltf', 'modeles/atelier-gltf/textures/bac-occlusion.png', 'modeles/atelier-gltf/textures/damier.png', 'modeles/atelier-gltf/textures/enseigne.png', 'modeles/atelier-gltf/textures/feuille.png']);
    expect(fichiers.get('jeu.gd')).toContain('"modele": "res://modeles/atelier-gltf/atelier.gltf"');
  });

  it('refuse avec sa ligne un .gltf posé hors du dossier du jeu (un modèle qui n’est pas glTF est refusé dès l’analyse)', () => {
    const diagnosticsDe = (modele: string) => genererProjetGodot(compile(`page "p" :\n    scene 3d "s" de 400 par 300 avec description "d" :\n        modele "${modele}" a 0, 0, 0\n`), { nom: 'p', source: 'p.humalis' }).diagnostics;
    expect(compiler('page "p" :\n    scene 3d "s" de 400 par 300 avec description "d" :\n        modele "arbre.obj" a 0, 0, 0\n').diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([expect.objectContaining({ gravite: 'erreur', ligne: 3 })]);
    expect(diagnosticsDe('../arbre.gltf')).toEqual([expect.objectContaining({ gravite: 'erreur', ligne: 3, message: expect.stringContaining('qui sort du dossier du jeu') })]);
    expect(diagnosticsDe('./arbres/arbre.gltf')).toEqual([]);
  });

  it.skipIf(!avecGodot)('dans Godot : importé avec ses images, placé comme sur le moteur de Humalis à chaque image', () => {
    comparer('atelier', ATELIER_GLTF, projetAtelierGltf().fichiers, 'src/couches/atelier.js', { images: 30, largeur: 960, hauteur: 540, entrees: [] }, ['atelier-gltf/atelier.gltf']);
    // Le .glb et le .gltf donnent le même modèle : mêmes maillages, mêmes images.
    const importe = (fichiers: Map<string, string>) => {
      const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-g5-'));
      try {
        expect(importerProjet(godot!, fichiers, join(racine, 'g'))).toBe(0);
        writeFileSync(join(racine, 'g', 'sonde.gd'), SONDE_MODELE);
        const fini = spawnSync(godot!, ['--headless', '--path', join(racine, 'g'), '-s', 'res://sonde.gd'], { encoding: 'utf8', timeout: 120_000 });
        expect(fini.stderr).not.toMatch(/SCRIPT ERROR|ERROR:|WARNING:/);
        return JSON.parse(fini.stdout.split('\n').find((l) => l.startsWith('MODELE '))!.slice(7)) as { maillages: number; images: number };
      } finally {
        rmSync(racine, { recursive: true, force: true });
      }
    };
    const gltf = importe(projetAtelierGltf().fichiers);
    expect(gltf.maillages).toBeGreaterThan(3);
    expect(gltf.images).toBeGreaterThan(0);
    expect(gltf).toEqual(importe(projetAtelier().fichiers));
  }, 600_000);
});

describe('cible Godot — la commande recopie un .gltf et ses fichiers', () => {
  const cli = new URL('../../dist/cli.js', import.meta.url).pathname;

  it.skipIf(!existsSync(cli))('humalis compile lit le .gltf, son .bin et ses images à côté du jeu ; un fichier manquant est dit avec sa ligne', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-godot-gltf-'));
    try {
      writeFileSync(join(dossier, 'atelier.humalis'), ATELIER_GLTF);
      writeFileSync(join(dossier, 'feuille.png'), readFileSync(join(EXEMPLES, 'atelier/feuille.png')));
      for (const [chemin, octets] of morceauxGltf()) {
        mkdirSync(join(dossier, 'atelier-gltf', chemin, '..'), { recursive: true });
        writeFileSync(join(dossier, 'atelier-gltf', chemin), octets);
      }
      const fini = spawnSync(process.execPath, [cli, 'compile', 'atelier.humalis', '--cible', 'godot', '--sortie', 'sortie', '--sans-importer'], { cwd: dossier, encoding: 'utf8' });
      expect(fini.stderr).toContain('Projet Godot');
      expect(fini.status).toBe(0);
      for (const [chemin, octets] of morceauxGltf()) expect(new Uint8Array(readFileSync(join(dossier, 'sortie/modeles/atelier-gltf', chemin))), chemin).toEqual(octets);
      // Sans son .bin, le modèle ne se recopie pas : la ligne du modèle est dite, et rien n'est écrit.
      rmSync(join(dossier, 'atelier-gltf/atelier.bin'));
      const sans = spawnSync(process.execPath, [cli, 'compile', 'atelier.humalis', '--cible', 'godot', '--sortie', 'autre'], { cwd: dossier, encoding: 'utf8' });
      expect(sans.status).toBe(1);
      expect(sans.stderr).toMatch(/ligne 17\b.*« atelier-gltf\/atelier\.bin ».*« atelier-gltf\/atelier\.gltf ».*introuvable/);
      expect(existsSync(join(dossier, 'autre'))).toBe(false);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});
