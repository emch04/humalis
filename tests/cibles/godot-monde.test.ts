import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot, fichiers3dDuJeu, fichiers3dDesMorceaux } from '../../src/cibles/godot/projet.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { axesVue } from '../../src/cibles/godot/jeux3d.js';
import { CHEMINS_JS } from '../../src/cibles/commun/navigation3d.js';
import { chargerMorceaux3d } from '../../src/ri/hscene.js';
import { chargerModeles3d } from '../../src/ri/modeles.js';
import { chargerTerrains3d } from '../../src/ri/terrain.js';
import { chargerNavigation3d } from '../../src/ri/navigation/index.js';
import { lireHnav } from '../../src/ri/navigation/hnav.js';
import { mediasLocaux, type InfoMedia } from '../../src/ri/medias.js';
import { mediasDesJeux } from '../../src/ri/jeux.js';
import type { Application } from '../../src/ri/types.js';
import { importerProjet } from '../aide-godot-jeux.js';
import { octetsAEcrire } from '../../src/cibles/binaire.js';
import { imageAttendue, jouerDansGodot3d, jouerSurLeMoteur3d, relu, type Scenario3d } from '../aide-godot-jeux3d.js';

// La cible Godot, étape G6 (plan 2026-12-06-cibles-moteurs) : le son 3d et l'acoustique, la navigation et les chemins,
// les décors .hscene traduits en scènes .tscn chargées à la demande, les zones et les morceaux, les terrains. Les essais
// qui lancent Godot jouent le même scénario sur le moteur de Humalis (dans Node) et dans Godot, et comparent image par
// image ce qui est déterministe (places, chemins, zones, sons voulus) ; ce qui ne l'est pas a ses écarts bornés et
// justifiés là où ils sont posés.

const EXEMPLES = new URL('../../exemples/jeux/', import.meta.url).pathname;
const godot = process.env.HUMALIS_GODOT;
const avecGodot = Boolean(godot && existsSync(godot));
const fenetre = avecGodot && process.env.HUMALIS_GODOT_FENETRE === '1';

const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};

/** Les médias d'un jeu, comme la commande les prépare : images et sons, morceaux, modèles, terrains, cartes navigables. */
function mediasDuJeu(app: Application, dossier: string): Map<string, InfoMedia> {
  const lire = (c: string) => (existsSync(join(dossier, c)) ? new Uint8Array(readFileSync(join(dossier, c))) : undefined);
  const medias = new Map<string, InfoMedia>();
  const locaux = [...mediasLocaux(app), ...mediasDesJeux(app.ecrans.map((e) => ({ vue: e.vue, gestionnaires: e.gestionnaires })))];
  for (const m of locaux) {
    const o = lire(m.chemin);
    if (o) medias.set(m.chemin, { octets: o.byteLength, contenu: Buffer.from(o).toString('base64'), ...(m.genre === 'audio' ? { genre: 'audio' as const } : {}) });
  }
  for (const mat of app.ecrans.flatMap((e) => JSON.stringify(e.vue).match(/"(texture|relief|carteRugosite)":"[^"]+"/g) ?? [])) {
    const chemin = mat.replace(/^"[^"]+":"|"$/g, '');
    const o = lire(chemin);
    if (o && !medias.has(chemin)) medias.set(chemin, { octets: o.byteLength, contenu: Buffer.from(o).toString('base64') });
  }
  const morceaux = chargerMorceaux3d(app, (c) => { const o = lire(c); return o === undefined ? undefined : new TextDecoder().decode(o); });
  expect(morceaux.erreurs).toEqual([]);
  const modeles = chargerModeles3d(app, lire, morceaux.modelesSupplementaires);
  const terrains = chargerTerrains3d(app, lire, morceaux.terrainsSupplementaires);
  expect([...modeles.erreurs, ...terrains.erreurs]).toEqual([]);
  for (const [c, i] of [...morceaux.medias, ...modeles.medias, ...terrains.medias]) medias.set(c, i);
  const nav = chargerNavigation3d(app, medias);
  expect(nav.erreurs).toEqual([]);
  for (const [c, i] of nav.medias) medias.set(c, i);
  return medias;
}

interface Jeu {
  nom: string;
  application: Application;
  medias: Map<string, InfoMedia>;
  godot: () => ReturnType<typeof genererProjetGodot>;
  web: () => Map<string, string>;
}

/** Un exemple de exemples/jeux : compilé, ses médias lus, ses deux projets (Godot et moteur de Humalis). */
function exemple(dossier: string, fichier = `${dossier}.humalis`): Jeu {
  const ici = join(EXEMPLES, dossier);
  const application = compile(readFileSync(join(ici, fichier), 'utf8'));
  // Les repères sont lus avec les morceaux (chargerMorceaux3d) : les médias d'abord, puis les projets.
  const medias = mediasDuJeu(application, ici);
  const nom = fichier.replace(/\.humalis$/, '');
  const fichiers3d = new Map<string, string>();
  for (const f of [...fichiers3dDuJeu(application).map((x) => x.fichier), ...fichiers3dDesMorceaux(medias)]) fichiers3d.set(f, readFileSync(join(ici, f)).toString('base64'));
  return {
    nom,
    application,
    medias,
    godot: () => genererProjetGodot(application, { nom, source: fichier, medias, fichiers3d }),
    web: () => genererProjetMoteur(application, { nom, source: fichier, medias }),
  };
}

const village = exemple('village');
const chemins = exemple('chemins');
const monde = exemple('monde');
const son = exemple('son');

// ─── Le projet produit ────────────────────────────────────────────────────

describe('cible Godot — le son, la navigation et les décors (G6) : le projet produit', () => {
  it('le village : ses deux décors en scènes .tscn (un par place posée), leurs modèles recopiés, les repères lus à la compilation', () => {
    const { fichiers, diagnostics } = village.godot();
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    // Seuls les nuages du ciel (G7) restent dits.
    expect(diagnostics.map((d) => d.message).filter((m) => !/nuages/.test(m))).toEqual([]);
    expect(fichiers.has('decors/village.tscn')).toBe(true);
    expect(fichiers.has('decors/bois.decale_60_0_-30.tscn')).toBe(true);
    for (const m of ['modeles/maison.glb', 'modeles/moulin.glb', 'modeles/sapin.glb']) expect(fichiers.has(m), m).toBe(true);
    const jeu = fichiers.get('jeu.gd')!;
    expect(jeu).toContain('depart = {"x": 0.0, "y": 0.0, "z": 22.0, "rotation": 180.0}');
    expect(jeu).toContain('{"x": 60.0, "y": 0.0, "z": -30.0, "rotation": 0.0}');
    expect(jeu).toMatch(/"forme": "morceau", "nom": "decor:village\.hscene", "scene": "res:\/\/decors\/village\.tscn"[^\n]*"toujours": true/);
    expect(jeu).toMatch(/"scene": "res:\/\/decors\/bois\.decale_60_0_-30\.tscn", "x": 60\.0, "y": 0\.0, "z": -30\.0[^\n]*"toujours": true/);
    // Le décor du village : la place de sable, la fontaine, quatre maisons, le moulin, deux lanternes (le décalage du bois
    // est dans les places de ses sapins).
    const decor = fichiers.get('decors/village.tscn')!;
    expect(decor.match(/^\[node name="Modele_\d+" parent="\." instance=ExtResource/gm)).toHaveLength(5);
    expect(decor.match(/type="OmniLight3D"/g)).toHaveLength(2);
    expect(decor).toContain('[ext_resource type="PackedScene" path="res://modeles/maison.glb" id="2_modele"]');
    const bois = fichiers.get('decors/bois.decale_60_0_-30.tscn')!;
    expect(bois).toMatch(/"forme": "modeles",\n"modele": "res:\/\/modeles\/sapin\.glb",\n"selon": \[\{\n"x": 51\.0,/);
  });

  it('les chemins : le terrain écrit dans la scène (il se construit dans l’éditeur), la carte navigable recopiée, « chemin »', () => {
    const { fichiers, diagnostics } = chemins.godot();
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(diagnostics.map((d) => d.message).filter((m) => !/nuages/.test(m))).toEqual([]);
    for (const f of ['humalis_terrain.gd', 'humalis_chemins.gd', 'terrains/colline.png.hterr', 'navigation/scene-chemins.hnav', 'images/herbe.png', 'images/roche.png']) expect(fichiers.has(f), f).toBe(true);
    const scene = fichiers.get('principale.tscn')!;
    expect(scene).toContain('[ext_resource type="Script" path="res://humalis_terrain.gd" id="2_terrain"]');
    expect(scene).toMatch(/\[node name="Terrain_f3" type="MeshInstance3D" parent="Formes"\]\nscript = ExtResource\("2_terrain"\)\nfichier = "res:\/\/terrains\/colline\.png\.hterr"\norigine = Vector3\(0, 0, 0\)\nlargeur = 64\.0\nprofondeur = 64\.0\nhauteur = 8\.0/);
    expect(scene).toContain('reglages = {\n"materiau": {\n"repetition": 14.0,\n"texture": "res://images/herbe.png"\n},\n"pente": {\n"repetition": 8.0,\n"texture": "res://images/roche.png"\n}\n}');
    const jeu = fichiers.get('jeu.gd')!;
    expect(jeu).toMatch(/etapes = _jeu\.chemin_entre\(marcheur, cible(, "res:\/\/navigation\/scene-chemins\.hnav")?\)/);
    expect(jeu).toContain('"forme": "navigation", "carte": "res://navigation/scene-chemins.hnav"');
    // Le terrain est solide (un corps de la physique), et garde ses valeurs dans _formes.
    expect(jeu).toMatch(/"forme": "terrain", "terrain": "res:\/\/terrains\/colline\.png\.hterr", "fichier": "colline\.png", [^\n]*"ph": "fixe"[^\n]*"fixe": true\}\)/);
  });

  it('la clairière : les sources placées et suivies, l’acoustique, le son joué depuis une fiche', () => {
    const { fichiers, diagnostics } = son.godot();
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(diagnostics.filter((d) => /son|acoustique|G6/.test(d.message))).toEqual([]);
    expect(fichiers.has('humalis_son3d.gd')).toBe(true);
    for (const s of ['riviere.wav', 'bourdon.wav', 'moteur.wav', 'cloche.wav']) expect(fichiers.has(`sons/${s}`), s).toBe(true);
    const jeu = fichiers.get('jeu.gd')!;
    expect(jeu).toContain('"forme": "acoustique", "ambiance": "foret", "murs": true}');
    expect(jeu).toMatch(/"forme": "son", "son": "res:\/\/sons\/riviere\.wav", "k": "\d+", "x": 12\.0, "y": 0\.0, "z": -20\.0, "portee": 40\.0, "volume": 0\.7\}/);
    expect(jeu).toMatch(/"forme": "son", "son": "res:\/\/sons\/bourdon\.wav", "k": "\d+", "suit": H\.copie\(abeille\)|"suit": abeille/);
    expect(jeu).toContain('_jeu.jouer_son_3d("res://sons/cloche.wav", null, cloche)');
  });

  it('le monde : les zones (leurs formes, puis la marque de leur fin) et le morceau chargé à la demande', () => {
    const { fichiers, diagnostics } = monde.godot();
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(diagnostics.filter((d) => /zone|morceau|G6/.test(d.message))).toEqual([]);
    expect(fichiers.has('decors/foret-nord.tscn')).toBe(true);
    const jeu = fichiers.get('jeu.gd')!;
    expect(jeu).toContain('"forme": "zone", "nom": "village", "x": 200.0, "y": 0.0, "z": -150.0, "rayon": 180.0}');
    expect(jeu).toContain('_dessin.append({"forme": "fin_zone"})');
    expect(jeu).toMatch(/"forme": "morceau", "nom": "foret-nord", "scene": "res:\/\/decors\/foret-nord\.tscn", "x": 0\.0, "y": 0\.0, "z": -400\.0, "rayon": 240\.0\}/);
  });

  it('la carte navigable de la scène dans un NavigationRegion3D (pour la voir dans l’éditeur) : tous ses polygones', () => {
    const { fichiers } = chemins.godot();
    const scene = fichiers.get('principale.tscn')!;
    const carte = lireHnav(Buffer.from(chemins.medias.get('scene-chemins.hnav')!.contenu!, 'base64'));
    const sommets = carte.tuiles.reduce((s, t) => s + t.sommets.length / 3, 0);
    const polygones = carte.tuiles.reduce((s, t) => s + t.polygones.length / 12, 0);
    expect(polygones).toBeGreaterThan(10);
    expect(scene).toContain('[node name="CarteNavigable" type="NavigationRegion3D" parent="."]\ntransform = Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0.05, 0)\nnavigation_mesh = SubResource("NavigationMesh_scene")\nmetadata/humalis_carte = "res://navigation/scene-chemins.hnav"');
    const ressource = /\[sub_resource type="NavigationMesh" id="NavigationMesh_scene"\]\nvertices = PackedVector3Array\(([^)]*)\)\npolygons = \[(.*)\]\ncell_size = 0\.2/.exec(scene);
    expect(ressource).not.toBeNull();
    expect(ressource![1]!.split(',').length).toBe(sommets * 3);
    expect(ressource![2]!.match(/PackedInt32Array\(/g)).toHaveLength(polygones);
    // Sans carte (le village), pas de région.
    expect(village.godot().fichiers.get('principale.tscn')).not.toContain('NavigationRegion3D');
  });

  it('les décors montrés dans principale.tscn par l’aperçu de l’éditeur (leurs chemins seulement : la scène s’ouvre sans les modèles importés)', () => {
    const { fichiers } = village.godot();
    const scene = fichiers.get('principale.tscn')!;
    expect(scene).toContain('[ext_resource type="Script" path="res://humalis_apercu.gd" id="3_apercu"]');
    expect(scene).toContain('[node name="ApercuDecors" type="Node3D" parent="."]\nscript = ExtResource("3_apercu")\nscenes = PackedStringArray("res://decors/village.tscn", "res://decors/bois.decale_60_0_-30.tscn")');
    expect(scene).not.toMatch(/PackedScene/);
    expect(fichiers.get('humalis_apercu.gd')).toMatch(/^@tool\n/);
    // Le monde : son morceau aussi. Les chemins n’ont pas de décor : pas d’aperçu.
    expect(monde.godot().fichiers.get('principale.tscn')).toContain('scenes = PackedStringArray("res://decors/foret-nord.tscn")');
    expect(chemins.godot().fichiers.has('humalis_apercu.gd')).toBe(false);
  });

  it('sans les fichiers lus par la commande, un décor et un terrain sont refusés avec leur ligne (rien n’est perdu en silence)', () => {
    const { diagnostics } = genererProjetGodot(village.application, { nom: 'village', source: 'village.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} ${d.message}`)).toEqual(expect.arrayContaining([expect.stringMatching(/^28 .*le morceau « village\.hscene », qui n’a pas été lu à la compilation/)]));
    const sansTerrain = genererProjetGodot(chemins.application, { nom: 'chemins', source: 'chemins.humalis' });
    expect(sansTerrain.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} ${d.message}`)).toEqual(expect.arrayContaining([expect.stringMatching(/^28 .*le terrain « colline\.png », qui n’a pas été converti/)]));
  });
});

// ─── Image par image, contre le moteur de Humalis ─────────────────────────

const axes = (oeil: number[], cible: number[]) => axesVue(oeil, cible);
type Releve = Record<string, unknown> & { formes: { g: string; m: (number | string)[]; instances?: (number | string)[][] }[]; zones?: Record<string, string>; sons?: Record<string, Record<string, number | string>>; variables?: Record<string, unknown> };

/** Joue le même scénario sur le moteur de Humalis (dans Node) et dans Godot ; rend les relevés des deux côtés. */
function jouerLesDeux(jeu: Jeu, scenario: Scenario3d & { largeur: number; hauteur: number }) {
  const racine = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-godot-g6-'));
  try {
    const reference = jouerSurLeMoteur3d(jeu.web(), join(racine, 'web'), `src/couches/${jeu.nom}.js`, scenario) as Releve[];
    const projet = jeu.godot();
    expect(projet.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(importerProjet(godot!, projet.fichiers, join(racine, 'godot'))).toBe(0);
    const joue = jouerDansGodot3d(godot!, join(racine, 'godot'), scenario) as unknown as Releve[];
    expect(joue).toHaveLength(scenario.images);
    return { reference, joue };
  } finally {
    rmSync(racine, { recursive: true, force: true });
  }
}

/** Ce que Godot doit montrer pour un pas du moteur de Humalis (les nœuds, la caméra, le soleil), sans le reste. */
const image = (r: Releve) => relu({ camera: r.camera, formes: r.formes, soleil: r.soleil });

describe('cible Godot — les décors, les chemins, les zones et le son, contre le moteur de Humalis', () => {
  it.skipIf(!avecGodot)('le village : le voyageur va de repère en repère ; les décors posés à leur place — identique à chaque image', () => {
    const scenario = { images: 1500, largeur: 960, hauteur: 540, entrees: [], variables: ['arrivees', 'numero'] };
    const { reference, joue } = jouerLesDeux(village, scenario);
    for (let k = 0; k < scenario.images; k++) expect(image(joue[k]!), `l'image ${k}`).toEqual(relu(imageAttendue(reference[k], axes)));
    // Les deux décors sont là dès la première image : 3 cubes, 5 modèles, 2 lanternes, les 12 sapins ; avec le voyageur.
    const premiere = joue[0]!.formes;
    expect(premiere.filter((f) => f.g === 'modele')).toHaveLength(5);
    expect(premiere.filter((f) => f.g === 'lumiere')).toHaveLength(2);
    expect(premiere.find((f) => f.g === 'modeles')!.instances).toHaveLength(12);
    // Il a atteint la fontaine, puis la clairière du bois.
    expect(Number(joue[scenario.images - 1]!.variables!.arrivees)).toBeGreaterThanOrEqual(2);
  }, 900_000);

  it.skipIf(!avecGodot)('les chemins, la physique éteinte : les étapes du chemin (les balises) identiques à chaque image', () => {
    const scenario = { images: 30, largeur: 960, hauteur: 540, entrees: [], variables: ['etapes'] };
    const { reference, joue } = jouerLesDeux(chemins, scenario);
    for (let k = 0; k < scenario.images; k++) expect(image(joue[k]!), `l'image ${k}`).toEqual(relu(imageAttendue(reference[k], axes)));
    // Le chemin contourne : plus de deux étapes, les balises au sol.
    const etapes = joue[0]!.variables!.etapes as unknown[];
    expect(etapes.length).toBeGreaterThan(2);
  }, 900_000);
});

// ─── La carte navigable et l'aperçu des décors, dans Godot ─────────────────

/** Ce que l'éditeur verrait : la région de la carte, l'aperçu des décors recréé comme dans l'éditeur ; puis le jeu lancé. */
const ESSAI_EDITEUR = String.raw`extends SceneTree
var jeu: Node
var images := 0
func _initialize() -> void:
	var sortie := {}
	var paquet: PackedScene = load("res://principale.tscn")
	var etat := paquet.get_state()
	for i in etat.get_node_count():
		if etat.get_node_type(i) == "NavigationRegion3D":
			for k in etat.get_node_property_count(i):
				var nom := etat.get_node_property_name(i, k)
				if nom == "navigation_mesh":
					var m: NavigationMesh = etat.get_node_property_value(i, k)
					sortie["polygones"] = m.get_polygon_count()
					sortie["sommets"] = m.get_vertices().size()
		if String(etat.get_node_name(i)) == "ApercuDecors":
			for k in etat.get_node_property_count(i):
				if etat.get_node_property_name(i, k) == "scenes":
					var apercu := Node3D.new()
					apercu.set_script(load("res://humalis_apercu.gd"))
					apercu.scenes = etat.get_node_property_value(i, k)
					apercu.montrer()
					var decors := []
					for d in apercu.get_children():
						decors.append(d.get_child_count())
					sortie["apercu"] = decors
					apercu.free()
	jeu = paquet.instantiate()
	root.add_child(jeu)
	print("EDITEUR " + JSON.stringify(sortie))

func _process(_delta: float) -> bool:
	images += 1
	if images < 3:
		return false
	var decors = jeu.get_node_or_null("Decors")
	print("JEU " + JSON.stringify({"apercu": jeu.get_node_or_null("ApercuDecors") != null, "carte": jeu.get_node_or_null("CarteNavigable") != null, "decors": decors.get_child_count() if decors != null else 0}))
	return true
`;

/** Ouvre principale.tscn sans rien lancer, dans un projet dont les modèles ne sont pas importés. */
const ESSAI_SANS_IMPORT = String.raw`extends SceneTree
func _initialize() -> void:
	var paquet = load("res://principale.tscn")
	print("OUVERTE " + str(paquet != null and paquet.can_instantiate()))
	quit(0)
`;

describe('cible Godot — la carte navigable et l’aperçu des décors, dans Godot', () => {
  it.skipIf(!avecGodot)('la région de la carte porte tous ses polygones ; l’aperçu montre les deux décors du village ; le jeu retire l’une et l’autre, et charge ses décors', () => {
    const racine = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-godot-g7-editeur-'));
    try {
      const lancer = (dossier: string, script: string, code: string) => {
        writeFileSync(join(dossier, script), code);
        const fini = spawnSync(godot!, ['--headless', '--path', dossier, '-s', `res://${script}`], { encoding: 'utf8', timeout: 300_000 });
        expect(fini.stderr).not.toMatch(/SCRIPT ERROR|^ERROR:|\nERROR:|WARNING:/);
        return fini.stdout;
      };
      // Les chemins : la carte entière, éteinte.
      const carte = lireHnav(Buffer.from(chemins.medias.get('scene-chemins.hnav')!.contenu!, 'base64'));
      const dossierChemins = join(racine, 'chemins');
      expect(importerProjet(godot!, chemins.godot().fichiers, dossierChemins)).toBe(0);
      const sortieChemins = lancer(dossierChemins, 'essai_editeur.gd', ESSAI_EDITEUR);
      const editeurChemins = JSON.parse(/EDITEUR (.*)/.exec(sortieChemins)![1]!);
      expect(editeurChemins).toEqual({ polygones: carte.tuiles.reduce((s, t) => s + t.polygones.length / 12, 0), sommets: carte.tuiles.reduce((s, t) => s + t.sommets.length / 3, 0) });
      // Le jeu la retire au départ : la navigation de Godot ne s'en sert pas.
      expect(JSON.parse(/JEU (.*)/.exec(sortieChemins)![1]!)).toMatchObject({ carte: false });
      // Le village : l'aperçu recrée les deux décors (leurs nœuds), puis le jeu le retire et pose les siens.
      const dossierVillage = join(racine, 'village');
      expect(importerProjet(godot!, village.godot().fichiers, dossierVillage)).toBe(0);
      const sortie = lancer(dossierVillage, 'essai_editeur.gd', ESSAI_EDITEUR);
      const editeur = JSON.parse(/EDITEUR (.*)/.exec(sortie)![1]!) as { apercu: number[] };
      expect(editeur.apercu).toHaveLength(2);
      expect(editeur.apercu.every((n) => n > 0)).toBe(true);
      expect(JSON.parse(/JEU (.*)/.exec(sortie)![1]!)).toEqual({ apercu: false, carte: false, decors: 2 });
      // Sans les modèles importés (le projet tel qu'il est écrit), principale.tscn s'ouvre quand même.
      const brut = join(racine, 'brut');
      for (const [chemin, contenu] of village.godot().fichiers) {
        mkdirSync(join(brut, chemin, '..'), { recursive: true });
        writeFileSync(join(brut, chemin), octetsAEcrire(contenu));
      }
      writeFileSync(join(brut, 'essai_ouvrir.gd'), ESSAI_SANS_IMPORT);
      const ouverte = spawnSync(godot!, ['--headless', '--path', brut, '-s', 'res://essai_ouvrir.gd'], { encoding: 'utf8', timeout: 300_000 });
      expect(ouverte.stdout).toContain('OUVERTE true');
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  }, 900_000);
});

// ─── La recherche de chemins, au bit près ─────────────────────────────────

type Carte = { ajouter(cle: string, o: Uint8Array): void; chemin(a: number[], b: number[]): number[][] };

/** Le script qui cherche des chemins dans Godot (humalis_chemins.gd), pour des paires de points lues dans un fichier. */
const ESSAI_CHEMINS = String.raw`extends SceneTree
func _initialize() -> void:
	var C = load("res://humalis_chemins.gd").new()
	C.charger("", "res://navigation/scene-chemins.hnav")
	var paires = JSON.parse_string(FileAccess.get_file_as_string("res://paires.json"))
	var H = preload("res://humalis.gd")
	var sortie := []
	for p in paires:
		var etapes := []
		for e in C.chemin_brut(p[0], p[1]):
			etapes.append([H.nombre_js(e[0]), H.nombre_js(e[1]), H.nombre_js(e[2])])
		sortie.append(etapes)
	print("CHEMINS " + JSON.stringify(sortie))
	quit(0)
`;

describe('cible Godot — la recherche de chemins est celle du moteur de Humalis, au bit près', () => {
  it.skipIf(!avecGodot)('2 000 paires de points tirées sur la carte des chemins (et autour) : les mêmes étapes', async () => {
    const racine = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-godot-g6-chemins-'));
    try {
      writeFileSync(join(racine, 'chemins.mjs'), CHEMINS_JS);
      const { CarteHumalis } = (await import(pathToFileURL(join(racine, 'chemins.mjs')).href)) as { CarteHumalis: new () => Carte };
      const carte = new CarteHumalis();
      carte.ajouter('', Buffer.from(chemins.medias.get('scene-chemins.hnav')!.contenu!, 'base64'));
      // Des points tirés (graine fixe) sur et autour du terrain de 64 m, à des hauteurs variées, et les drapeaux de l'exemple.
      let graine = 12345;
      const hasard = () => ((graine = (Math.imul(graine, 1103515245) + 12345) >>> 0) / 4294967296);
      // Surtout sur le terrain (64 m de côté, de 0 à 8 m de haut), quelques-uns au-delà.
      // Écrits au millionième : Godot relit exactement un nombre de 12 chiffres au plus (pas toujours un de 17 : le
      // défaut vu à l'étape G3), et les deux côtés doivent partir des mêmes points.
      const court = (x: number) => Math.round(x * 1e6) / 1e6;
      const point = () => [court(hasard() * 72 - 36), court(hasard() * 4 - 0.5), court(hasard() * 72 - 36)];
      const paires: number[][][] = [[[-22, 1, 22], [22, 0, -22]], [[22, 0, -22], [-24, 0, -18]], [[-24, 0, -18], [22, 0, 20]], [[22, 0, 20], [-22, 0, 22]]];
      while (paires.length < 2000) paires.push([point(), point()]);
      const attendu = paires.map(([a, b]) => carte.chemin(a!, b!));
      const projet = chemins.godot();
      const dossier = join(racine, 'godot');
      expect(importerProjet(godot!, projet.fichiers, dossier)).toBe(0);
      writeFileSync(join(dossier, 'essai_chemins.gd'), ESSAI_CHEMINS);
      writeFileSync(join(dossier, 'paires.json'), JSON.stringify(paires));
      const fini = spawnSync(godot!, ['--headless', '--path', dossier, '-s', 'res://essai_chemins.gd'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: 600_000 });
      expect(fini.stderr).not.toMatch(/SCRIPT ERROR|ERROR:/);
      const ligne = fini.stdout.split('\n').find((l) => l.startsWith('CHEMINS '))!;
      const obtenu = (JSON.parse(ligne.slice('CHEMINS '.length)) as string[][][]).map((c) => c.map((e) => e.map(Number)));
      let vides = 0;
      for (let i = 0; i < paires.length; i++) {
        expect(obtenu[i], `la paire ${i} : ${JSON.stringify(paires[i])}`).toEqual(attendu[i]);
        if (attendu[i]!.length === 0) vides++;
      }
      // Le tirage couvre les deux cas : des chemins trouvés, et des points loin de la carte (liste vide).
      expect(vides).toBeGreaterThan(50);
      expect(paires.length - vides).toBeGreaterThan(500);
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  }, 900_000);
});

// ─── Ce qui dépend de la physique ou du chargement : écarts bornés ────────

/** La place (x, y, z) d'une forme relevée : le web range une matrice 4 × 4 par colonnes, Godot ses 12 nombres. */
const place = (f: { m: (number | string)[] }, cote: 'web' | 'godot') => (cote === 'web' ? [12, 13, 14] : [9, 10, 11]).map((i) => Number(f.m[i]));
const distance = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
/** Le marcheur de l'exemple des chemins : le quatrième cube (après les trois murs). */
const marcheur = (r: Releve, cote: 'web' | 'godot') => place(r.formes.filter((f) => f.g === 'cube')[3]!, cote);
const mesures: Record<string, number> = {};
const noter = (nom: string, v: number) => {
  mesures[nom] = Math.max(mesures[nom] ?? 0, v);
  if (process.env.HUMALIS_TRAJECTOIRES) {
    mkdirSync(process.env.HUMALIS_TRAJECTOIRES, { recursive: true });
    writeFileSync(join(process.env.HUMALIS_TRAJECTOIRES, 'g6-mesures.json'), JSON.stringify(mesures, null, 2));
  }
  return v;
};

/** Le marcheur des chemins, physique allumée (le personnage de Jolt sur le terrain) : les deux parties côte à côte. */
function partieDesChemins(scenario: Scenario3d & { largeur: number; hauteur: number }) {
  const { reference, joue } = jouerLesDeux(chemins, { ...scenario, physique: true, variables: ['atteints', 'etapes'] });
  if (process.env.HUMALIS_TRAJECTOIRES) {
    mkdirSync(process.env.HUMALIS_TRAJECTOIRES, { recursive: true });
    writeFileSync(join(process.env.HUMALIS_TRAJECTOIRES, `chemins${scenario.fenetre ? '-fenetre' : ''}.json`), JSON.stringify({ web: reference.map((r) => marcheur(r, 'web')), godot: joue.map((r) => ({ place: marcheur(r, 'godot'), atteints: r.variables!.atteints })) }));
  }
  // Les drapeaux atteints, des deux côtés : l'image où chacun l'est.
  const atteintsWeb: number[] = [];
  const atteintsGodot: number[] = [];
  let avantWeb = [-22, 1, 22];
  for (let k = 0; k < scenario.images; k++) {
    // Le web ne relève pas les variables : un drapeau est atteint quand le drapeau change de place.
    const drapeauWeb = (reference[k]!.formes.filter((f) => f.g === 'modeles')[1]?.instances?.[0] ?? []).slice(12, 15).map(Number);
    if (drapeauWeb.length === 3 && distance(drapeauWeb, avantWeb) > 1 && k > 0 && distance(drapeauWeb, [22, 0, -22]) > 1e-9) atteintsWeb.push(k);
    if (drapeauWeb.length === 3) avantWeb = drapeauWeb;
    if (k > 0 && Number(joue[k]!.variables!.atteints) > Number(joue[k - 1]!.variables!.atteints)) atteintsGodot.push(k);
  }
  return { reference, joue, atteintsWeb, atteintsGodot };
}

describe('cible Godot — les chemins avec la physique, les zones du monde, le son, contre le moteur de Humalis', () => {
  it.skipIf(!avecGodot)('les chemins : le marcheur (le personnage de Jolt, sur le terrain) rejoint les drapeaux comme sur le moteur de Humalis', () => {
    const scenario = { images: 2400, largeur: 960, hauteur: 540, entrees: [] };
    const { reference, joue, atteintsGodot } = partieDesChemins(scenario);
    let ecart = 0;
    for (let k = 0; k < scenario.images; k++) ecart = Math.max(ecart, distance(marcheur(reference[k]!, 'web'), marcheur(joue[k]!, 'godot')));
    noter('chemins : place du marcheur (m)', ecart);
    // Le marcheur a atteint des drapeaux en contournant les murs et la colline.
    expect(atteintsGodot.length).toBeGreaterThanOrEqual(2);
    // Borne : deux constructions de Jolt et deux personnages (CharacterVirtual de Jolt, move_and_slide de Godot) ; le
    // marcheur suit le chemin recalculé depuis sa place à chaque image : l'écart ne grandit pas, il se résorbe à chaque
    // drapeau (voir le compte rendu pour la mesure).
    expect(ecart).toBeLessThan(0.5);
  }, 900_000);

  it.skipIf(!avecGodot)('le monde : les zones et le morceau se chargent et se déchargent aux mêmes images (à leur arrivée près)', () => {
    const scenario = { images: 2400, largeur: 960, hauteur: 540, entrees: [] };
    const { reference, joue } = jouerLesDeux(monde, scenario);
    const noms = ['village', 'foret-nord', 'ruines'];
    let retard = 0;
    for (const nom of noms) {
      for (let k = 0; k < scenario.images; k++) {
        const w = reference[k]!.zones?.[nom] ?? 'dechargee';
        const g = joue[k]!.zones?.[nom] ?? 'dechargee';
        // La décision de charger ou de décharger est la même, à chaque image (la distance de la caméra à la zone).
        expect(g === 'dechargee', `${nom}, image ${k} : web ${w}, Godot ${g}`).toBe(w === 'dechargee');
      }
      // L'arrivée : le web attend ses fichiers (fetch, décodage), Godot charge une zone aussitôt et un morceau en
      // arrière-plan ; la zone est « chargee » à quelques images près.
      const premiere = (rs: Releve[]) => rs.findIndex((r) => r.zones?.[nom] === 'chargee');
      const w = premiere(reference);
      const g = premiere(joue);
      expect(w >= 0, nom).toBe(g >= 0);
      if (w >= 0) retard = Math.max(retard, Math.abs(w - g));
    }
    noter('monde : arrivée des zones (images)', retard);
    expect(retard).toBeLessThanOrEqual(10);
    // La caméra a fait plus de la moitié d'un tour : chaque quartier a été chargé au moins une fois.
    for (const nom of noms) expect(joue.some((r) => r.zones?.[nom] === 'chargee'), nom).toBe(true);
  }, 900_000);

  it.skipIf(!avecGodot)('la clairière : le gain, l’étouffement, le Doppler et l’acoustique voulus par Humalis, pas à pas', () => {
    const scenario = { images: 900, largeur: 800, hauteur: 500, son: true, physique: true, entrees: [
      { image: 300, genre: 'appuyer' as const, touche: 'droite' as const }, { image: 420, genre: 'relacher' as const, touche: 'droite' as const },
      { image: 500, genre: 'appuyer' as const, touche: 'espace' as const }, { image: 504, genre: 'relacher' as const, touche: 'espace' as const },
    ] };
    const { reference, joue } = jouerLesDeux(son, scenario);
    if (process.env.HUMALIS_TRAJECTOIRES) {
      mkdirSync(process.env.HUMALIS_TRAJECTOIRES, { recursive: true });
      writeFileSync(join(process.env.HUMALIS_TRAJECTOIRES, 'clairiere-sons.json'), JSON.stringify({ web: reference.map((r) => r.sons ?? {}), godot: joue.map((r) => r.sons ?? {}) }));
    }
    let compares = 0;
    let ecart = 0;
    for (let k = 0; k < scenario.images; k++) {
      const w = reference[k]!.sons ?? {};
      const g = joue[k]!.sons ?? {};
      for (const cle of Object.keys(w)) {
        expect(g[cle], `la source ${cle}, image ${k}`).toBeDefined();
        for (const champ of ['gain', 'coupure', 'hauteur', 'humide']) {
          const a = Number(w[cle]![champ]);
          const b = Number(g[cle]![champ]);
          ecart = Math.max(ecart, Math.abs(a - b) / Math.max(1e-12, Math.abs(a)));
          compares++;
        }
      }
    }
    noter('clairière : son voulu (écart relatif)', ecart);
    expect(compares).toBeGreaterThan(1000);
    // Les mêmes formules ; l'abeille tourne par sinus et cosinus (arrondis exactement dans Godot, ceux de V8 sur le web)
    // et l'étouffement suit une puissance (de même) : l'écart reste au niveau du dernier chiffre (mesuré : 6·10⁻¹⁶).
    expect(ecart).toBeLessThan(1e-12);
    // Le coup de cloche : un son placé à la cloche, entendu depuis la caméra (la baisse du son ponctuel).
    const cloche = joue.slice(500, 510).map((r) => r.sons?.ponctuel).find(Boolean);
    expect(cloche).toBeDefined();
    // Le promeneur est à 6, 1,7, 6 (il est allé à droite 2 s) ; la cloche à -6, 2,5, -2 : 1 / max(1, d / 2), sans mur.
    expect(Number(cloche!.gain)).toBeCloseTo(1 / (Math.hypot(12, 0.8, 8) / 2), 12);
  }, 900_000);
});

// ─── Dans une vraie fenêtre ───────────────────────────────────────────────
// Avec HUMALIS_GODOT_FENETRE=1, le village et les chemins sont joués dans une fenêtre de Godot (rendu par la carte
// graphique) ; les captures vont dans HUMALIS_CAPTURES (sinon un dossier temporaire). Un seul fichier en fenêtre à la fois.

describe('cible Godot — le village et les chemins dans une vraie fenêtre de Godot', () => {
  const dossierCaptures = (nom: string) => {
    const d = join(process.env.HUMALIS_CAPTURES ?? mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-godot-g6-captures-')), nom);
    mkdirSync(d, { recursive: true });
    return d;
  };

  it.skipIf(!fenetre)('le village : le voyageur va de repère en repère, identique au moteur de Humalis à chaque image', () => {
    const captures = [0, 120, 300, 600, 900, 1499];
    const dossier = dossierCaptures('village');
    const scenario = { images: 1500, largeur: 960, hauteur: 540, entrees: [], variables: ['arrivees'], fenetre: true, captures, dossierCaptures: dossier };
    const { reference, joue } = jouerLesDeux(village, scenario);
    for (let k = 0; k < scenario.images; k++) expect(image(joue[k]!), `l'image ${k}`).toEqual(relu(imageAttendue(reference[k], axes)));
    for (const k of captures) expect(existsSync(join(dossier, `image-${String(k).padStart(4, '0')}.png`)), `capture ${k}`).toBe(true);
  }, 900_000);

  it.skipIf(!fenetre)('les chemins : le marcheur contourne les murs et la colline et rejoint les drapeaux', () => {
    const captures = [0, 120, 300, 600, 1200, 2399];
    const dossier = dossierCaptures('chemins');
    const { reference, joue, atteintsGodot } = partieDesChemins({ images: 2400, largeur: 960, hauteur: 540, entrees: [], fenetre: true, captures, dossierCaptures: dossier });
    let ecart = 0;
    for (let k = 0; k < joue.length; k++) ecart = Math.max(ecart, distance(marcheur(reference[k]!, 'web'), marcheur(joue[k]!, 'godot')));
    noter('chemins en fenêtre : place du marcheur (m)', ecart);
    expect(atteintsGodot.length).toBeGreaterThanOrEqual(2);
    expect(ecart).toBeLessThan(0.5);
    for (const k of captures) expect(existsSync(join(dossier, `image-${String(k).padStart(4, '0')}.png`)), `capture ${k}`).toBe(true);
  }, 900_000);
});
