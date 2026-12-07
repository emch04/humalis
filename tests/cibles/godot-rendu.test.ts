import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, copyFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot, fichiers3dDuJeu, fichiers3dDesMorceaux } from '../../src/cibles/godot/projet.js';
import { cielPhysique } from '../../src/cibles/godot/jeux3d.js';
import { nombreTscn } from '../../src/cibles/godot/jeux2d.js';
import { ATMOSPHERE, ECLAIRAGE, MATERIAU_RICHE, traduireNuanceur } from '../../src/cibles/commun/nuanceurs.js';
import { EAU } from '../../src/cibles/commun/eau.js';
import { chargerMorceaux3d } from '../../src/ri/hscene.js';
import { chargerModeles3d } from '../../src/ri/modeles.js';
import { chargerTerrains3d } from '../../src/ri/terrain.js';
import { chargerNavigation3d } from '../../src/ri/navigation/index.js';
import { chargerEtalonnages3d } from '../../src/ri/etalonnages.js';
import { mediasLocaux, type InfoMedia } from '../../src/ri/medias.js';
import { mediasDesJeux } from '../../src/ri/jeux.js';
import type { Application } from '../../src/ri/types.js';
import { importerProjet } from '../aide-godot-jeux.js';
import { capturerGodot, capturerWeb, couleurMoyenne, ecartImages, playwright } from '../aide-godot-rendu.js';

// La cible Godot, étape G7 (plan 2026-12-06-cibles-moteurs) : le rendu. L'éclairage du moteur de Humalis est reproduit
// par un nuanceur de Godot (la même source, traduite : la lumière ambiante sur les métaux comprise), le ciel physique et
// ses nuages, le brouillard mêlé après la compression comme dans le moteur, les modèles lointains et la portée des
// instances ; puis le rendu réaliste vers l'environnement de Godot (AgX, exposition, halo, ombre de contact,
// étalonnage), la lumière indirecte (SDFGI), les lieux de reflets, l'eau et le vent. Les essais en vraie fenêtre
// comparent les images de Godot à celles du moteur de Humalis (dans Chromium), à la même image du jeu.

const EXEMPLES = new URL('../../exemples/jeux/', import.meta.url).pathname;
const CLI = new URL('../../dist/cli.js', import.meta.url).pathname;
const godot = process.env.HUMALIS_GODOT;
const avecGodot = Boolean(godot && existsSync(godot));
const fenetre = avecGodot && process.env.HUMALIS_GODOT_FENETRE === '1' && Boolean(playwright()) && existsSync(CLI);
const captures = process.env.HUMALIS_CAPTURES;

const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};

/** Les médias d'un jeu, comme la commande les prépare : images et sons, morceaux, modèles, terrains, cartes, étalonnages. */
function mediasDuJeu(app: Application, dossier: string): Map<string, InfoMedia> {
  const lire = (c: string) => (existsSync(join(dossier, c)) ? new Uint8Array(readFileSync(join(dossier, c))) : undefined);
  const medias = new Map<string, InfoMedia>();
  for (const m of [...mediasLocaux(app), ...mediasDesJeux(app.ecrans.map((e) => ({ vue: e.vue, gestionnaires: e.gestionnaires })))]) {
    const o = lire(m.chemin);
    if (o) medias.set(m.chemin, { octets: o.byteLength, contenu: Buffer.from(o).toString('base64'), ...(m.genre === 'audio' ? { genre: 'audio' as const } : {}) });
  }
  for (const mat of app.ecrans.flatMap((e) => JSON.stringify(e.vue).match(/"(texture|relief|carteRugosite)":"[^"]+"/g) ?? [])) {
    const chemin = mat.replace(/^"[^"]+":"|"$/g, '');
    const o = lire(chemin);
    if (o && !medias.has(chemin)) medias.set(chemin, { octets: o.byteLength, contenu: Buffer.from(o).toString('base64') });
  }
  const morceaux = chargerMorceaux3d(app, (c) => { const o = lire(c); return o === undefined ? undefined : new TextDecoder().decode(o); });
  const modeles = chargerModeles3d(app, lire, morceaux.modelesSupplementaires);
  const terrains = chargerTerrains3d(app, lire, morceaux.terrainsSupplementaires);
  const etalonnages = chargerEtalonnages3d(app, lire);
  expect([...morceaux.erreurs, ...modeles.erreurs, ...terrains.erreurs, ...etalonnages.erreurs]).toEqual([]);
  for (const [c, i] of [...morceaux.medias, ...modeles.medias, ...terrains.medias, ...etalonnages.medias]) medias.set(c, i);
  const nav = chargerNavigation3d(app, medias);
  for (const [c, i] of nav.medias) medias.set(c, i);
  return medias;
}

/** Un jeu de exemples/jeux (ou un source écrit ici, avec les fichiers d'un exemple) : son projet Godot. */
function projet(dossier: string, source?: string, nom = dossier) {
  const ici = join(EXEMPLES, dossier);
  const texte = source ?? readFileSync(join(ici, `${dossier}.humalis`), 'utf8');
  const application = compile(texte);
  const medias = mediasDuJeu(application, ici);
  const fichiers3d = new Map<string, string>();
  for (const f of [...fichiers3dDuJeu(application).map((x) => x.fichier), ...fichiers3dDesMorceaux(medias)]) fichiers3d.set(f, readFileSync(join(ici, f)).toString('base64'));
  return genererProjetGodot(application, { nom, source: `${nom}.humalis`, medias, fichiers3d });
}

/** Une scène qui réunit le rendu réaliste et ce qui l'accompagne (l'atelier du cinéma, les sapins de la vitrine). */
const REALISTE = `page "realiste" :
    materiau "neon" avec couleur "#0c0c0c" et lueur 5 de couleur "#3cc8ff"
    materiau "verre" avec couleur "#e8f4ff" et rugosite 0,05 et transparence 0,8
    materiau "chrome" avec couleur "#d6d6d6" et metal 1 et rugosite 0,15
    variable plante = fiche avec x -1 et y 0,5 et z 0,7 et largeur 0,5 et hauteur 0,9 et profondeur 0,5
    variable arbres = [fiche avec x -7 et y 0 et z -5, fiche avec x 6 et y 0 et z -6]
    titre "Réaliste"
    scene 3d "avec" de 960 par 540 avec description "L'atelier en image de cinéma" et fond "#20242e" :
        rendu realiste avec halo 0,6
        mise au point sur plante avec flou 0,4
        etalonnage "soir-dore.cube" a 60 %
        lumiere indirecte
        vent venant de 1, 0, 0,3 avec force 0,5
        camera a 0, 2,2, 6,5 regardant 0, 1,1, 0 avec champ de vision 50 degres
        modele "atelier.glb" a 0, 0, 0
        modeles "sapin.glb" selon arbres avec feuillage
        cube a -2,7, 2,2, -2,9 de 0,08 par 1,4 par 0,08 avec materiau "neon" sans ombre
        plan a 0,9, 0,6, 1,3 de 0,8 par 1,2 avec materiau "verre" et rotation 90, 0, 0 degres
        sphere a -1,9, 0,35, -0,3 de rayon 0,35 avec materiau "chrome"
        lumiere du soleil venant de -0,4, -1, -0,5 avec intensite 2 et ombres sur 15 metres
        lumiere a 1,5, 2,2, 1,2 avec couleur "#ffd2a0" et portee 8
        lumiere ambiante 0,25
        reflets a 0, 1, 0 dans 6 par 3 par 6 metres
        eau a 0, 0,05, 3 de 4 par 2 avec couleur "#2f6f73" et vagues 0,15
        brouillard entre 10 et 60 metres
`;

/** La scène réaliste dans un dossier : ses fichiers pris dans le cinéma et la vitrine. */
function projetRealiste() {
  const ici = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-godot-g7-realiste-'));
  for (const [d, f] of [['cinema', 'atelier.glb'], ['cinema', 'soir-dore.cube'], ['vitrine', 'sapin.glb']] as const) copyFileSync(join(EXEMPLES, d, f), join(ici, f));
  const application = compile(REALISTE);
  const lire = (c: string) => (existsSync(join(ici, c)) ? new Uint8Array(readFileSync(join(ici, c))) : undefined);
  const medias = new Map<string, InfoMedia>();
  const modeles = chargerModeles3d(application, lire, []);
  const etalonnages = chargerEtalonnages3d(application, lire);
  for (const [c, i] of [...modeles.medias, ...etalonnages.medias]) medias.set(c, i);
  const fichiers3d = new Map(fichiers3dDuJeu(application).map((x) => [x.fichier, readFileSync(join(ici, x.fichier)).toString('base64')] as const));
  rmSync(ici, { recursive: true, force: true });
  return genererProjetGodot(application, { nom: 'realiste', source: 'realiste.humalis', medias, fichiers3d });
}

// ─── Le projet produit ────────────────────────────────────────────────────

describe('cible Godot — le rendu (G7) : le projet produit', () => {
  it('le nuanceur de l’éclairage est le calcul du moteur de Humalis, traduit (lumière, atmosphère, matière) ; le ciel et l’eau aussi', () => {
    const { fichiers } = projet('foret');
    const inclus = fichiers.get('humalis_eclairage.gdshaderinc')!;
    expect(inclus).toContain(traduireNuanceur(ECLAIRAGE + ATMOSPHERE + MATERIAU_RICHE, 'glsl'));
    expect(inclus).not.toContain('#define HUMALIS_GI');
    // La lumière ambiante passe par Godot (le métal de Godot à 0 : ambiante × base, comme le moteur), le soleil par light().
    expect(inclus).toMatch(/METALLIC = 0\.0;\n {2}SPECULAR = 0\.0;/);
    expect(inclus).toContain('SPECULAR_LIGHT += lumiereHumalis(normalize(l_normale), VIEW, LIGHT, LIGHT_COLOR * (recoit_ombre ? ATTENUATION : 1.0), l_base, l_metal, l_rugosite);');
    expect(fichiers.get('humalis_eclairage.gdshader')).toContain('#include "res://humalis_eclairage.gdshaderinc"');
    expect(fichiers.get('humalis_eclairage_melange.gdshader')).toContain('#define HUMALIS_MELANGE');
    expect(fichiers.get('humalis_ciel.gdshader')).toContain('COLOR = max(cielPhysiqueHumalis(EYEDIR, soleil_ciel, nuages_ciel), vec3(0.0));');
    expect(fichiers.get('humalis_brouillard.gdshader')).toContain('sortie = t / (vec3(1.0) - t);');
    // Les variables globales : les 8 lampes, le ciel physique de 16 h 12 (ses reflets), le brouillard de 75 à 235 m.
    const projetGodot = fichiers.get('project.godot')!;
    expect(projetGodot.match(/^humalis_lampe_\d=\{/gm)).toHaveLength(8);
    expect(projetGodot).toContain('humalis_mode_env={\n"type": "int",\n"value": 1\n}');
    const soleil = cielPhysique(16.2).versSoleil.map((v) => String(Math.fround(v)));
    expect(projetGodot).toContain(`humalis_soleil_ciel={\n"type": "vec3",\n"value": Vector3(${soleil.join(', ')})\n}`);
    expect(projetGodot).toContain('humalis_brouillard={\n"type": "vec4",\n"value": Vector4(75.0, 235.0, 0.0, 1.0)\n}');
    expect(projetGodot).toContain('lights_and_shadows/directional_shadow/size=2048');
    // L'environnement de la scène n'a pas le brouillard de Godot (le quadrilatère le pose) ; le soleil a les tranches du moteur.
    expect(fichiers.get('principale.tscn')).not.toContain('fog_enabled');
    expect(fichiers.get('principale.tscn')).toContain('directional_shadow_split_1 = 0.15\ndirectional_shadow_split_2 = 0.45\ndirectional_shadow_split_3 = 0.75\ndirectional_shadow_fade_start = 0.88');
  });

  it('la forêt : les nuages du ciel, la portée des sapins et leur modèle lointain, la tour lointaine (sans avertissement)', () => {
    const { fichiers, diagnostics } = projet('foret');
    expect(diagnostics).toEqual([]);
    for (const f of ['modeles/sapin.glb', 'modeles/sapin-loin.glb', 'modeles/tour.glb', 'modeles/tour-loin.glb']) expect(fichiers.has(f), f).toBe(true);
    const jeu = fichiers.get('jeu.gd')!;
    expect(jeu).toContain('"forme": "ciel", "heure": 16.2, "nuages": 0.32}');
    expect(jeu).toContain('"forme": "modeles", "modele": "res://modeles/sapin.glb", "selon": foret, "portee": 240.0, "lointain": "res://modeles/sapin-loin.glb", "apres": 75.0}');
    expect(jeu).toMatch(/"forme": "modele", "modele": "res:\/\/modeles\/tour\.glb", [^\n]*"lointain": "res:\/\/modeles\/tour-loin\.glb", "apres": 95\.0\}/);
  });

  it('le rendu réaliste vers l’environnement de Godot : AgX, halo, ombre de contact, exposition automatique, lissage, SDFGI ; l’étalonnage préparé', () => {
    const { fichiers, diagnostics } = projetRealiste();
    expect(diagnostics).toEqual([]);
    const tscn = fichiers.get('principale.tscn')!;
    expect(tscn).toContain('tonemap_mode = 4');
    // Le halo du moteur : 0,6 × 15 % de l'image, mêlé.
    expect(tscn).toContain(`glow_enabled = true\nglow_normalized = true\nglow_blend_mode = 4\nglow_mix = ${nombreTscn(0.6 * 0.15)}`);
    expect(tscn).toContain('ssao_enabled = true\nssao_radius = 0.5');
    expect(tscn).toContain('ssr_enabled = true');
    expect(tscn).toContain('sdfgi_enabled = true');
    expect(tscn).toContain('[sub_resource type="CameraAttributesPractical" id="CameraAttributesPractical_scene"]\nauto_exposure_enabled = true');
    expect(tscn).toContain('camera_attributes = SubResource("CameraAttributesPractical_scene")');
    expect(tscn).not.toContain('Gradient_etalonnage');
    expect(fichiers.get('project.godot')).toContain('anti_aliasing/quality/use_taa=true');
    expect(fichiers.get('humalis_eclairage.gdshaderinc')).toContain('#define HUMALIS_GI');
    const jeu = fichiers.get('jeu.gd')!;
    for (const l of ['_jeu.realiste = true', '_jeu.indirecte = true', '_jeu.sdfgi = true', '_jeu.vent = {"x": ', '_jeu.etalonnage = "res://etalonnage/soir-dore.cube.hlut"']) expect(jeu).toContain(l);
    expect(jeu).toContain('"forme": "miseAuPoint", "suit": plante, "flou": 0.4}');
    expect(jeu).toMatch(/"forme": "eau", "x": 0\.0, "y": 0\.05, "z": 3\.0, "largeur": 4\.0, "profondeur": 2\.0, "vagues": 0\.15, "couleur": "#2f6f73"\}/);
    expect(jeu).toMatch(/"forme": "reflets", "x": 0\.0, "y": 1\.0, "z": 0\.0, "largeur": 6\.0, "hauteur": 3\.0, "profondeur": 6\.0\}/);
    expect(jeu).toMatch(/"forme": "modeles", "modele": "res:\/\/modeles\/sapin\.glb", "selon": arbres, "feuillage": true\}/);
    expect(fichiers.has('humalis_eau.gdshader')).toBe(true);
    expect(fichiers.get('humalis_eau.gdshader')).toContain(traduireNuanceur(EAU, 'glsl'));
    // L'étalonnage : la table du .cube (17 cases) rééchantillonnée en 33 au centre des cases, mêlée à 60 % à l'identité.
    const table = Buffer.from(fichiers.get('etalonnage/soir-dore.cube.hlut')!.replace(/^humalis-base64:/, ''), 'base64');
    expect(table.subarray(0, 4).toString()).toBe('HLUT');
    expect(table.readUInt32LE(8)).toBe(33);
    expect(table.byteLength).toBe(12 + 33 ** 3 * 4);
  });

  it('les textures placées des modèles (la rotation du damier de l’atelier) sont relues pour Godot, qui ne les garde pas', () => {
    const { fichiers } = projet('cinema');
    const placements = JSON.parse(fichiers.get('modeles/placements.json')!) as Record<string, Record<string, { transformations?: Record<string, number[]>; uv2?: string[] }>>;
    const sol = placements['res://modeles/atelier.glb']!.sol!;
    expect(sol.transformations!.texture).toHaveLength(6);
    expect(Math.abs(sol.transformations!.texture![1]!)).toBeGreaterThan(0.1);
    expect(placements['res://modeles/atelier.glb']!.bac!.uv2).toEqual(['occlusion']);
  });
});

// ─── Dans Godot (sans écran) ──────────────────────────────────────────────

/** Ce que le jeu a réglé après 20 pas : l'environnement, la mise au point, l'étalonnage, l'eau, les reflets, le vent. */
const SONDE_RENDU = String.raw`extends SceneTree
var jeu: Node
var n := 0
func _initialize() -> void:
	jeu = load("res://principale.tscn").instantiate()
	root.add_child(jeu)
func _physics_process(_d: float) -> bool:
	n += 1
	if n < 20:
		return false
	var we: WorldEnvironment = jeu.get_node("Environnement")
	var e := we.environment
	var a: CameraAttributesPractical = we.camera_attributes
	var eau := []
	var reflets := []
	var matieres := []
	for c in jeu.get_node("Formes").get_children():
		if c.get_meta("forme", "") == "eau":
			var m: ShaderMaterial = c.material_override
			eau.append({"force": m.get_shader_parameter("force_vagues"), "realiste": m.get_shader_parameter("realiste"), "taille": [c.transform.basis.x.x, c.transform.basis.z.z]})
		if c is ReflectionProbe:
			reflets.append([c.size.x, c.size.y, c.size.z])
		if c is MeshInstance3D and c.material_override is ShaderMaterial and c.get_meta("forme", "") != "eau":
			matieres.append(c.material_override.shader.resource_path)
	var oeil: Vector3 = jeu.get_node("Camera").global_position
	var t = e.adjustment_color_correction
	var vent: Vector4 = jeu._jeu._globales["humalis_vent"]
	var table = null
	if t != null:
		table = [t.get_class(), t.get_width(), t.get_depth()]
	print("RENDU " + JSON.stringify({
		"tonemap": e.tonemap_mode, "glow": e.glow_enabled, "ssao": e.ssao_enabled, "sdfgi": e.sdfgi_enabled,
		"exposition": a.auto_exposure_enabled, "nette": a.dof_blur_far_distance, "attendue": oeil.distance_to(Vector3(-1, 0.5, 0.7)),
		"etalonnage": table,
		"eau": eau, "reflets": reflets, "matieres": matieres,
		"vent": [vent.x, vent.y, vent.z, vent.w],
		"brouillard": jeu.get_node_or_null("Camera/Brouillard") != null,
	}))
	return true
`;

describe('cible Godot — le rendu (G7), dans Godot', () => {
  it.skipIf(!avecGodot)('la scène réaliste s’importe et tourne sans erreur ni avertissement (nuanceurs compilés) ; le jeu règle son environnement', () => {
    const racine = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-godot-g7-'));
    try {
      const { fichiers } = projetRealiste();
      const dossier = join(racine, 'g');
      expect(importerProjet(godot!, fichiers, dossier)).toBe(0);
      writeFileSync(join(dossier, 'sonde_rendu.gd'), SONDE_RENDU);
      const fini = spawnSync(godot!, ['--headless', '--path', dossier, '--fixed-fps', '60', '-s', 'res://sonde_rendu.gd'], { encoding: 'utf8', timeout: 300_000 });
      expect(fini.stderr).not.toMatch(/SCRIPT ERROR|SHADER ERROR|ERROR:|WARNING:/);
      const r = JSON.parse(/RENDU (.*)/.exec(fini.stdout)![1]!);
      expect(r).toMatchObject({ tonemap: 4, glow: true, ssao: true, sdfgi: true, exposition: true, etalonnage: ['ImageTexture3D', 33, 33], brouillard: true, reflets: [[6, 3, 6]] });
      expect(r.nette).toBeCloseTo(r.attendue, 4);
      expect(r.eau).toEqual([{ force: 0.15 * (0.5 + 0.5), realiste: true, taille: [4, 2] }]);
      // Le vent : sa direction sur le sol, normée (1, 0,3), et sa force.
      const l = Math.hypot(1, 0.3);
      for (const [k, attendu] of [1 / l, 0.3 / l, 0.5, 0].entries()) expect(r.vent[k]).toBeCloseTo(attendu, 6);
      expect(r.matieres).toEqual(['res://humalis_eclairage.gdshader', 'res://humalis_eclairage_melange.gdshader', 'res://humalis_eclairage.gdshader']);
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  }, 600_000);
});

// ─── En images, contre le moteur de Humalis ───────────────────────────────

/**
 * Les bornes des écarts (différence moyenne des composantes, de 0 à 255, sans les 40 premières lignes où Godot pose le
 * texte de la page), mesurées le 7 déc. dans Godot 4.6.3 (Metal) et Chromium (Metal), avec une marge :
 * - l'atmosphère : 0,44 mesuré (les bords lissés, le bord flou de l'ombre de la boule) ;
 * - la forêt : 1,26 mesuré (les ombres des étages des sapins les uns sur les autres : les tranches et le filtrage des
 *   ombres de Godot ne sont pas ceux du moteur ; les bords des branches) ;
 * - le garage : 0,47 mesuré (la caisse du haut de la pile, qui tombe un peu ailleurs : deux constructions de Jolt, G5).
 */
const BORNES: Record<string, number> = { atmosphere: 1, foret: 2.5, garage: 1.2 };

describe('cible Godot — le rendu (G7) en images, contre le moteur de Humalis', () => {
  for (const [nom, image, largeur] of [['atmosphere', 30, 800], ['foret', 60, 960], ['garage', 60, 800]] as const) {
    it.skipIf(!fenetre)(`${nom} : mêmes objets, mêmes places, même caméra, des tons proches (image ${image})`, async () => {
      const racine = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), `humalis-godot-g7-${nom}-`));
      try {
        const { fichiers } = projet(nom);
        const dossier = join(racine, 'g');
        expect(importerProjet(godot!, fichiers, dossier)).toBe(0);
        const sortieGodot = join(captures ?? racine, `${nom}-godot-${String(image).padStart(4, '0')}.png`);
        const sortieWeb = join(captures ?? racine, `${nom}-moteur-humalis-${String(image).padStart(4, '0')}.png`);
        if (captures) mkdirSync(captures, { recursive: true });
        expect(capturerGodot(godot!, dossier, image, sortieGodot)).not.toMatch(/SCRIPT ERROR|SHADER ERROR/);
        // Le fanion du garage est un dessin écrit à la main sans fichier pour le web : la page le dit, sans rien d'autre.
        const erreurs = await capturerWeb(CLI, join(EXEMPLES, nom, `${nom}.humalis`), image, largeur, sortieWeb);
        expect(erreurs.filter((e) => !/Fanion/.test(e))).toEqual([]);
        const ecart = ecartImages(godot!, dossier, sortieWeb, sortieGodot, 40);
        console.log(`G7 ${nom} : ${JSON.stringify(ecart)}`);
        expect(ecart.moyenne).toBeLessThan(BORNES[nom]!);
        if (nom === 'garage') {
          // La boule chromée : grise comme sur le web (la lumière ambiante sur le métal), plus noire.
          const boule = couleurMoyenne(godot!, dossier, sortieGodot, 40, 250, 80, 100);
          const reference = couleurMoyenne(godot!, dossier, sortieWeb, 40, 251, 80, 100);
          for (let c = 0; c < 3; c++) expect(Math.abs(boule[c]! - reference[c]!)).toBeLessThan(6);
          expect(Math.min(...boule)).toBeGreaterThan(80);
        }
      } finally {
        rmSync(racine, { recursive: true, force: true });
      }
    }, 900_000);
  }
});
