/**
 * Jouer un jeu 3D image par image, avec des entrées simulées, sur le moteur de Humalis et dans Godot, et relever après
 * chaque pas la caméra, les transformations des formes et leurs lumières (cible Godot, étape G4).
 *
 * - Le moteur de Humalis : le projet web produit tourne dans Node avec le faux navigateur de G3. La scène 3d ne dessine
 *   pas (pas de WebGL dans Node) : `scene3dHumalis` est remplacée, dans le module même du moteur, par une scène qui
 *   relève à chaque pas ce que le moteur dessinerait, avec ses propres fonctions (cameraDe et son lissage, quaternionDe,
 *   depuisTRS, ecrireMatriceInstance, le rayon du doigt). La physique (étape G5) est éteinte des deux côtés : les corps
 *   restent où leur fiche les met.
 * - Godot : un script de lancement (`-s res://essai3d.gd`) charge principale.tscn, envoie les mêmes entrées, et relève
 *   après chaque pas la Camera3D, les nœuds du nœud Formes, le soleil et l'environnement (nombres de 32 bits).
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { axesLumiere, couleurGodot, lineaire } from '../src/cibles/godot/jeux3d.js';
import { joltWebDuCache } from '../src/machine/jolt-cache.js';
import { octetsAEcrire } from '../src/cibles/binaire.js';

/** Une entrée, donnée juste avant le pas de son image. */
export type Entree3d =
  | { image: number; genre: 'appuyer' | 'relacher'; touche: 'gauche' | 'droite' | 'haut' | 'bas' | 'espace' }
  | { image: number; genre: 'poser' | 'lever'; x: number; y: number }
  | { image: number; genre: 'souris'; dx: number; dy: number };

export interface Scenario3d {
  images: number;
  entrees: Entree3d[];
  /** La physique allumée des deux côtés (Jolt) ; sinon, elle est éteinte et les corps restent à leur place. */
  physique?: boolean;
  /** Les variables du jeu relevées dans Godot à chaque pas (par exemple le nombre de heurts). */
  variables?: string[];
  /** Le son 3d relevé des deux côtés (étape G6) : ce que Humalis veut pour chaque source, à chaque pas. */
  son?: boolean;
  /** Dans une vraie fenêtre : les images à capturer, et leur dossier. */
  fenetre?: boolean;
  captures?: number[];
  dossierCaptures?: string;
}

/** Ce qu'un pas montre : la caméra, puis les formes dans l'ordre du dessin (sans la caméra ni l'atmosphère). */
export interface Image3d {
  camera: { m: number[]; champ: number };
  formes: { g: string; m: number[]; couleur?: number[]; energie?: number; portee?: number; instances?: number[][] }[];
  soleil: { m: number[]; couleur: number[]; energie: number; ombres: boolean };
}

const TOUCHES_WEB: Record<string, string> = { gauche: 'ArrowLeft', droite: 'ArrowRight', haut: 'ArrowUp', bas: 'ArrowDown', espace: ' ' };

/**
 * La scène qui remplace scene3dHumalis dans le module du moteur : elle relève ce que `dessiner` placerait (une matrice
 * 4 × 4 par colonnes, comme le moteur la donne à WebGL), sans rien peindre.
 */
const SCENE_RELEVEE = String.raw`export function scene3dHumalis(toile, options) {
  const etat = { pas: 0, sauter: true, monde: options.monde };
  const poses = new Map();
  scenes.add({ etat, options, poses });
  const ecran = (e) => {
    const r = toile.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * options.largeur) / (r.width || 1), y: ((e.clientY - r.top) * options.hauteur) / (r.height || 1) };
  };
  toile.addEventListener('pointerdown', (e) => poses.set(e.pointerId, ecran(e)));
  toile.addEventListener('pointermove', (e) => { if (poses.has(e.pointerId)) poses.set(e.pointerId, ecran(e)); });
  toile.addEventListener('pointerup', (e) => poses.delete(e.pointerId));
  let sonsLus = [], aDuSon = false;
  globalThis.__scene3d = {
    pas() {
      avancer(etat);
      if (options.sequence) options.sequence.avancer();
      // Le son 3d (G6), comme l'horloge de la scène : après le pas, l'auditeur suit la caméra.
      if (etat.camera && (aDuSon || etat.acoustique)) sonsScene3d('releve', { oeil: etat.camera.oeil, cible: etat.camera.cible, sources: sonsLus, acoustique: etat.acoustique, occulte: etat.monde ? (a, b) => etat.monde.occulte(a, b) : undefined });
    },
    releve() {
      // Les zones, les morceaux et les décors (G6) : les formes actives, comme au dessin du moteur.
      const brute = options.dessiner();
      const actives = evaluerZonesWeb(null, etat, options, brute);
      const seqRes = options.sequence ? options.sequence.appliquer(actives) : null;
      const liste = seqRes ? seqRes.liste : actives;
      for (const f of liste) {
        if (f.g === 'terrain' && f.ht && f.hf) {
          placementsTerrains.set(f.hf, { url: f.ht, ox: nombre(f.x), oy: nombre(f.y), oz: nombre(f.z), largeur: Math.max(0.1, nombre(f.l, 100)), profondeur: Math.max(0.1, nombre(f.p, 100)), hauteur: Math.max(0.01, nombre(f.h, 20)) });
          terrainDe(f.ht);
        }
      }
      sonsLus = sourcesDe(liste);
      aDuSon = aDuSon || sonsLus.length > 0;
      const acoustique = brute.find((f) => f.g === 'acoustique');
      etat.acoustique = acoustique ? { ambiance: acoustique.am, reverberation: acoustique.rv === undefined ? undefined : nombre(acoustique.rv), murs: Boolean(acoustique.me) } : undefined;
      etat.materiaux = options.materiaux;
      // La physique (allumée) : chaque forme solide retrouve son corps, comme au dessin du moteur.
      etat.monde?.synchroniser(liste, (f) => geometrieDe(f, () => {}));
      const camera = (etat.camera = cameraDe(etat, liste));
      etat.vueProjection = multiplier(perspective(camera.champ, options.largeur / options.hauteur, 0.1, 1000), regarder(camera.oeil, camera.cible));
      const formes = [];
      let lumieres = 0;
      for (const f of liste) {
        const position = [nombre(f.x), nombre(f.y), nombre(f.z)];
        const rotation = (f.ph === 'mobile' && etat.monde?.orientation(f)) || quaternionDe(nombre(f.rx), nombre(f.ry), nombre(f.rz));
        const e = nombre(f.e, 1);
        if (f.g === 'cube' || f.g === 'sphere' || f.g === 'plan') {
          const taille = f.g === 'sphere' ? [nombre(f.r, 1), nombre(f.r, 1), nombre(f.r, 1)] : [nombre(f.l, 1), f.g === 'plan' ? 1 : nombre(f.h, 1), nombre(f.p, 1)];
          const mat = f.mat ? etat.materiaux?.[f.mat] : undefined;
          formes.push({ g: f.g, m: depuisTRS(position, rotation, taille.map((t) => t * e)), c: mat ? mat.c : f.c, mat: mat ?? null });
        } else if (f.g === 'mod' || f.g === 'veh') {
          formes.push({ g: f.g === 'mod' ? 'modele' : 'vehicule', m: depuisTRS(position, rotation, [e, e, e]) });
        } else if (f.g === 'mods') {
          const fiches = Array.isArray(f.src) ? f.src : [];
          const m = new Float32Array(16 * fiches.length);
          const instances = fiches.map((it, i) => {
            const x = it ? nombre(it.x, 0) : 0, y = it ? nombre(it.y, 0) : 0, z = it ? nombre(it.z, 0) : 0;
            const rx = it ? nombre(it.rx, 0) : 0, ry = it ? (it.ry !== undefined ? nombre(it.ry, 0) : nombre(it.rotation, 0)) : 0, rz = it ? nombre(it.rz, 0) : 0;
            const tab = new Array(16);
            ecrireMatriceInstance(tab, 0, x, y, z, rx, ry, rz, it ? nombre(it.echelle, 1) : 1);
            return tab;
          });
          formes.push({ g: 'modeles', m: depuisTRS([0, 0, 0], [0, 0, 0, 1], [1, 1, 1]), instances });
        } else if (f.g === 'lum') {
          lumieres++;
          if (lumieres <= 8) formes.push({ g: 'lumiere', m: depuisTRS(position, [0, 0, 0, 1], [1, 1, 1]), c: f.c, i: f.i, p: f.p });
        }
      }
      const soleil = liste.find((f) => f.g === 'soleil');
      return { camera, formes, soleil: soleil ? { dx: nombre(soleil.dx), dy: nombre(soleil.dy, -1), dz: nombre(soleil.dz), i: soleil.i, c: soleil.c, om: Boolean(soleil.om) } : null, lumieres: liste.filter((f) => f.g === 'lum').length, zones: Object.fromEntries([...(etat.zonesEtat ?? new Map())].map(([nom, z]) => [nom, z.etat])), sons: globalThis.__sons3d?.() };
    },
  };
}
function __sceneDOrigine(toile, options) {`;

/** La physique éteinte (étape G5) : chaque fonction du module physique ne fait rien, et un corps reste sa fiche. */
function physiqueEteinte(source: string): string {
  const noms = [...source.matchAll(/^export (?:async )?function (\w+)/gm)].map((m) => m[1]!);
  const corps: Record<string, string> = { jeuCorps: 'return a[0];', jeuCorpsListe: 'return a[0];', jeuVitesse: 'return 0;' };
  return noms.map((n) => `export function ${n}(...a) { ${corps[n] ?? 'return undefined;'} }`).join('\n') + '\n';
}

/** Le script qui fait tourner une couche du moteur dans Node. Arguments : la couche, le scénario. */
const REFERENCE3D_MJS = String.raw`import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [coucheFichier, scenarioFichier] = process.argv.slice(2);
const scenario = JSON.parse(readFileSync(scenarioFichier, 'utf8'));
const TOUCHES = ${JSON.stringify(TOUCHES_WEB)};
const fenetre = new Map();
const captures = new Map();
globalThis.Element = class {};
globalThis.window = {
  devicePixelRatio: 1,
  addEventListener(type, f, o) {
    const table = o === true || o?.capture ? captures : fenetre;
    if (!table.has(type)) table.set(type, []);
    table.get(type).push(f);
  },
  removeEventListener() {},
};
// Les fichiers du jeu (décors, modèles, terrains, cartes navigables, sons) : servis depuis public/, comme par le site.
const publique = new URL('./public/', pathToFileURL(scenarioFichier));
globalThis.fetch = async (adresse) => {
  try {
    const o = readFileSync(new URL(decodeURIComponent(String(adresse).replace(/^\/+/, '')), publique));
    return { ok: true, status: 200, arrayBuffer: async () => o.buffer.slice(o.byteOffset, o.byteOffset + o.byteLength) };
  } catch {
    return { ok: false, status: 404 };
  }
};
// Un contexte audio qui note ce que le moteur demande (le son 3d, G6) : la dernière valeur visée de chaque réglage.
class Reglage { constructor(v) { this.value = v; this.cible = v; this.vise = false; } setTargetAtTime(v) { this.cible = v; this.value = v; this.vise = true; } cancelScheduledValues() {} }
class NoeudSon { connect(n) { return n; } }
globalThis.window.AudioContext = class {
  constructor() { this.currentTime = 0; this.sampleRate = 8000; this.destination = new NoeudSon(); this.listener = Object.fromEntries(['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ'].map((k) => [k, new Reglage(0)])); }
  resume() {} suspend() {}
  createBufferSource() { return Object.assign(new NoeudSon(), { playbackRate: new Reglage(1), start() { this.joue = true; }, stop() {} }); }
  createPanner() { return Object.assign(new NoeudSon(), { positionX: new Reglage(0), positionY: new Reglage(0), positionZ: new Reglage(0) }); }
  createBiquadFilter() { return Object.assign(new NoeudSon(), { frequency: new Reglage(20000), Q: new Reglage(1) }); }
  createGain() { return Object.assign(new NoeudSon(), { gain: new Reglage(1) }); }
  createConvolver() { return new NoeudSon(); }
  createStereoPanner() { return Object.assign(new NoeudSon(), { pan: new Reglage(0) }); }
  createBuffer(_c, n) { return { getChannelData: () => new Float32Array(n) }; }
  decodeAudioData() { return Promise.resolve({ duration: 1 }); }
};
globalThis.document = { hidden: false, documentElement: { dataset: {}, lang: 'fr', classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, style: {} }, addEventListener() {}, removeEventListener() {}, createTextNode: (data) => ({ nodeType: 3, data, nextSibling: null }) };
globalThis.Image = class { addEventListener() {} };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
Object.defineProperty(globalThis.navigator, 'getGamepads', { configurable: true, value: () => [] });
let file = [];
let numero = 0;
globalThis.requestAnimationFrame = (f) => { file.push({ id: ++numero, f }); return numero; };
globalThis.cancelAnimationFrame = (id) => { file = file.filter((x) => x.id !== id); };
const ecouteursToile = {};
const noeud = () => ({
  nodeType: 1, firstChild: null, style: {}, width: 0, height: 0, clientWidth: 0, textContent: '', parentElement: null,
  insertBefore(n) { this.firstChild = n; return n; }, removeChild() {}, setAttribute() {}, getAttribute() { return null; },
  getContext: () => null, addEventListener(type, f) { ecouteursToile[type] = f; }, removeEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: scenario.largeur, height: scenario.hauteur }), setPointerCapture() {},
});
const r = new Proxy([], { get: (cible, cle) => (typeof cle === 'string' && /^\d+$/.test(cle) ? (cible[cle] ??= Object.assign(noeud(), { clientWidth: scenario.largeur })) : cible[cle]) });
const { default: couche } = await import(pathToFileURL(coucheFichier).href);
couche(r, '/');
// La physique allumée : Jolt (WebAssembly) se charge avant la première image.
if (scenario.physique) {
  const physique = await import(new URL('../humalis/physique.js', pathToFileURL(coucheFichier)).href);
  for (let i = 0; i < 2000 && !physique.__pret(); i++) await new Promise((fin) => setTimeout(fin, 5));
  if (!physique.__pret()) throw new Error('Jolt ne se charge pas');
}
const attendre = () => new Promise((fin) => setImmediate(fin));
// Le premier geste de la personne (le web ne joue aucun son avant lui) : donné avant la première image.
if (scenario.son) for (const f of captures.get('keydown') ?? []) f({ key: 'Shift', target: {} });
const parImage = new Map();
for (const e of scenario.entrees) {
  if (!parImage.has(e.image)) parImage.set(e.image, []);
  parImage.get(e.image).push(e);
}
const evenement = (type, e) => { for (const f of fenetre.get(type) ?? []) f(e); };
const scene = () => globalThis.__scene3d;
await attendre();
const sortie = [];
const releve = () => JSON.parse(JSON.stringify(scene().releve()));
const PAS = 1000 / 60;
let t = 1000;
// Le premier tour d'animation ne fait que noter l'heure (la boucle de la page démarre au suivant).
const amorce = file;
file = [];
for (const x of amorce) x.f(t);
await attendre();
releve();
// Les fichiers du jeu arrivent par fetch (décors, modèles, terrains, cartes navigables) : le moteur de Humalis les
// attend quelques tours avant la première image ; Godot les lit tout de suite sur le disque.
for (let i = 0; i < 40; i++) {
  await new Promise((fin) => setTimeout(fin, 2));
  releve();
}
for (let k = 0; k < scenario.images; k++) {
  for (const e of parImage.get(k) ?? []) {
    if (e.genre === 'appuyer') evenement('keydown', { key: TOUCHES[e.touche], target: {}, preventDefault() {} });
    else if (e.genre === 'relacher') evenement('keyup', { key: TOUCHES[e.touche], target: {}, preventDefault() {} });
    else if (e.genre === 'poser') ecouteursToile.pointerdown?.({ pointerId: 1, pointerType: 'mouse', clientX: e.x, clientY: e.y, buttons: 1 });
    else if (e.genre === 'lever') ecouteursToile.pointerup?.({ pointerId: 1, pointerType: 'mouse', clientX: e.x, clientY: e.y, buttons: 0 });
    else if (e.genre === 'souris') evenement('pointermove', { movementX: e.dx, movementY: e.dy, buttons: 1 });
  }
  await attendre();
  // Un pas : la caméra qui suit se lisse, puis « a chaque image », puis le dessin.
  scene().pas();
  t += PAS;
  const boucles = file;
  file = [];
  for (const x of boucles) x.f(t);
  await attendre();
  sortie.push(releve());
}
process.stdout.write(JSON.stringify(sortie));
`;

/** Joue le scénario sur le moteur de Humalis (projet web : ses fichiers `src/…`) ; rend ce qui est placé après chaque pas. */
export function jouerSurLeMoteur3d(fichiers: Map<string, string>, dossier: string, couche: string, scenario: Scenario3d & { largeur: number; hauteur: number }): unknown[] {
  for (const [chemin, contenu] of fichiers) {
    if (!chemin.startsWith('src/') && !chemin.startsWith('public/')) continue;
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), octetsAEcrire(contenu));
  }
  // Le son 3d (G6) : ce que le moteur veut pour chaque source, relevé dans son module des jeux.
  const moduleJeux = join(dossier, 'src/humalis/jeux.js');
  if (scenario.son) writeFileSync(moduleJeux, readFileSync(moduleJeux, 'utf8') + `
globalThis.__sons3d = () => Object.fromEntries([...sources3d].filter(([, v]) => v.voix && v.voix.gain.gain.vise).map(([cle, v]) => [cle.replace(/^[^:]*:/, ''), { gain: v.voix.gain.gain.cible, coupure: v.voix.passeBas.frequency.cible, hauteur: v.voix.source.playbackRate.cible, humide: humideScene }]));
`);
  const module3d = join(dossier, 'src/humalis/jeux3d.js');
  const source = readFileSync(module3d, 'utf8');
  if (!source.includes('export function scene3dHumalis(toile, options) {')) throw new Error('scene3dHumalis introuvable dans le module 3d du moteur');
  writeFileSync(module3d, source.replace('export function scene3dHumalis(toile, options) {', SCENE_RELEVEE));
  const physique = join(dossier, 'src/humalis/physique.js');
  if (scenario.physique) {
    // Jolt en WebAssembly (jolt-physics, du cache de Humalis), et de quoi savoir quand il est prêt.
    writeFileSync(physique, readFileSync(physique, 'utf8') + '\nexport function __pret() { return [...mondes].every((m) => m.pret); }\n');
    const jolt = join(dossier, 'node_modules/jolt-physics');
    mkdirSync(join(jolt, 'dist'), { recursive: true });
    writeFileSync(join(jolt, 'package.json'), JSON.stringify({ name: 'jolt-physics', exports: { './wasm-compat': './dist/jolt-physics.wasm-compat.js' } }));
    writeFileSync(join(jolt, 'dist/jolt-physics.wasm-compat.js'), joltWebDuCache().module);
  } else {
    try {
      writeFileSync(physique, physiqueEteinte(readFileSync(physique, 'utf8')));
    } catch {
      // Une scène sans physique n'a pas ce module.
    }
  }
  writeFileSync(join(dossier, 'package.json'), '{ "type": "module" }\n');
  writeFileSync(join(dossier, 'reference3d.mjs'), REFERENCE3D_MJS);
  writeFileSync(join(dossier, 'scenario.json'), JSON.stringify(scenario));
  const fini = spawnSync(process.execPath, [join(dossier, 'reference3d.mjs'), join(dossier, couche), join(dossier, 'scenario.json')], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, timeout: 300_000 });
  if (fini.status !== 0) throw new Error(`le moteur de Humalis n'a pas joué le scénario :\n${fini.stderr}`);
  return JSON.parse(fini.stdout) as unknown[];
}

// ─── Godot ────────────────────────────────────────────────────────────────

/** Le script de lancement de l'essai 3d, posé dans le projet Godot : il ne fait pas partie du projet produit. */
export const ESSAI3D_GD = String.raw`extends SceneTree
## Essai : joue principale.tscn image par image avec les entrées de scenario.json, et relève après chaque pas la caméra,
## les nœuds du nœud Formes, le soleil.

const H = preload("res://humalis.gd")
const TOUCHES := {"gauche": KEY_LEFT, "droite": KEY_RIGHT, "haut": KEY_UP, "bas": KEY_DOWN, "espace": KEY_SPACE}

var jeu: Node
var image := 0
var images := 0
var par_image := {}
var fenetre := false
var captures := []
var dossier_captures := ""
var tenues := {}
var variables := []
## Avec la physique, la première image de Godot attend le premier pas du monde : tout est décalé d'une image.
var decalage := 0


func _initialize() -> void:
	var s = JSON.parse_string(FileAccess.get_file_as_string("res://scenario.json"))
	images = int(s.images)
	for e in s.entrees:
		var k := int(e.image)
		if not par_image.has(k):
			par_image[k] = []
		par_image[k].append(e)
	fenetre = s.get("fenetre", false)
	for c in s.get("captures", []):
		captures.append(int(c))
	dossier_captures = s.get("dossierCaptures", "")
	DirAccess.remove_absolute(ProjectSettings.globalize_path("user://memoire.cfg"))
	if not fenetre:
		root.content_scale_mode = Window.CONTENT_SCALE_MODE_DISABLED
	jeu = load("res://principale.tscn").instantiate()
	if not s.get("physique", false):
		jeu.set_meta("sans_physique", true)
	variables = s.get("variables", [])
	decalage = 1 if s.get("physique", false) else 0
	root.add_child(jeu)
	if not "_jeu" in jeu:
		printerr("ESSAI : jeu.gd ne s'est pas chargé.")
		quit(1)


static func _n(v) -> String:
	return H.nombre_js(float(v))

## Une transformation : la base colonne par colonne, puis la place (comme une matrice 4 × 4 par colonnes, sans sa
## dernière ligne).
static func _m(t: Transform3D) -> Array:
	return [_n(t.basis.x.x), _n(t.basis.x.y), _n(t.basis.x.z), _n(t.basis.y.x), _n(t.basis.y.y), _n(t.basis.y.z), _n(t.basis.z.x), _n(t.basis.z.y), _n(t.basis.z.z), _n(t.origin.x), _n(t.origin.y), _n(t.origin.z)]

static func _c(c: Color) -> Array:
	return [_n(c.r), _n(c.g), _n(c.b), _n(c.a)]

func _place(e) -> Vector2:
	var p := Vector2(e.x, e.y)
	return root.get_final_transform() * p if fenetre else p

func _touche(nom: String, enfoncee: bool) -> void:
	var k := InputEventKey.new()
	k.keycode = TOUCHES[nom]
	k.physical_keycode = TOUCHES[nom]
	k.pressed = enfoncee
	Input.parse_input_event(k)
	if enfoncee:
		tenues[nom] = true
	else:
		tenues.erase(nom)


func _physics_process(_delta: float) -> bool:
	if not "_jeu" in jeu:
		return true
	for nom in tenues:
		if not Input.is_key_pressed(TOUCHES[nom]):
			_touche(nom, true)
	for e in par_image.get(image - decalage, []):
		var ev: InputEvent = null
		match e.genre:
			"appuyer", "relacher":
				_touche(e.touche, e.genre == "appuyer")
			"poser", "lever":
				var b := InputEventMouseButton.new()
				b.button_index = MOUSE_BUTTON_LEFT
				b.position = _place(e)
				b.global_position = b.position
				b.pressed = e.genre == "poser"
				b.button_mask = MOUSE_BUTTON_MASK_LEFT if b.pressed else 0
				ev = b
			"souris":
				var m := InputEventMouseMotion.new()
				m.relative = Vector2(e.dx, e.dy)
				m.button_mask = MOUSE_BUTTON_MASK_LEFT
				ev = m
		if ev != null:
			Input.parse_input_event(ev)
	Input.flush_buffered_events()
	return false


func _process(_delta: float) -> bool:
	if not "_jeu" in jeu:
		return true
	if image < decalage:
		image += 1
		return false
	var k := image - decalage
	if captures.has(k - 1):
		root.get_texture().get_image().save_png(dossier_captures.path_join("image-%04d.png" % (k - 1)))
	var camera: Camera3D = jeu.get_node("Camera")
	var formes := []
	# Les nœuds dans l'ordre du dessin : les formes du jeu, et celles des décors et des morceaux chargés (G6).
	for n in jeu._jeu.ordre_du_dessin:
		if n is Node3D and not n.visible:
			continue
		var genre = n.get_meta("forme") if n.has_meta("forme") else n.get_meta("humalis", {}).get("forme", "")
		if genre == "terrain":
			continue
		var f := {"g": genre, "m": _m(n.transform)}
		if n is MeshInstance3D and genre != "eau":
			# La matière, sur le nuanceur de l'éclairage du moteur de Humalis : sa couleur linéaire, son métal, sa rugosité.
			var mat: ShaderMaterial = n.material_override
			var c: Vector4 = mat.get_shader_parameter("matiere_couleur")
			f["couleur"] = [_n(c.x), _n(c.y), _n(c.z), _n(c.w)]
			# Un nombre de la matière va à la carte graphique en 32 bits (comme Godot le range dans un StandardMaterial3D).
			f["metal"] = _n(PackedFloat32Array([mat.get_shader_parameter("matiere_metal")])[0])
			f["rugosite"] = _n(PackedFloat32Array([mat.get_shader_parameter("matiere_rugosite")])[0])
		elif n is OmniLight3D:
			f["couleur"] = _c(n.light_color)
			f["energie"] = _n(n.light_energy)
			f["portee"] = _n(n.omni_range)
		elif genre == "modeles":
			# Les instances, avant la place de chaque maillage dans le modèle (Godot range leur produit).
			var instances := []
			for t in n.get_meta("instances", []):
				instances.append(_m(t))
			f["instances"] = instances
		formes.append(f)
	var soleil: DirectionalLight3D = jeu.get_node("Soleil")
	var releve := {
		"image": k,
		"camera": {"m": _m(camera.transform), "champ": _n(camera.fov), "courante": camera.current},
		"formes": formes,
		"soleil": {"m": _m(soleil.transform), "couleur": _c(soleil.light_color), "energie": _n(soleil.light_energy), "ombres": soleil.shadow_enabled},
	}
	if not variables.is_empty():
		var v := {}
		for nom in variables:
			v[nom] = jeu.get(nom)
		releve["variables"] = v
	if not jeu._jeu.zones_etat.is_empty():
		releve["zones"] = jeu._jeu.zones_etat.duplicate()
	if jeu._jeu.son3d != null:
		var sons := {}
		for cle in jeu._jeu.son3d.voulu:
			var s: Dictionary = jeu._jeu.son3d.voulu[cle]
			var r := {}
			for champ in s:
				r[champ] = _n(s[champ]) if typeof(s[champ]) == TYPE_FLOAT or typeof(s[champ]) == TYPE_INT else s[champ]
			sons[cle] = r
		releve["sons"] = sons
	print("IMAGE " + JSON.stringify(releve))
	image += 1
	return image - decalage >= images + (1 if captures.has(images - 1) else 0)
`;

/** Joue le scénario dans Godot (le projet produit est dans `dossier`, déjà importé). */
export function jouerDansGodot3d(godot: string, dossier: string, scenario: Scenario3d): Record<string, unknown>[] {
  writeFileSync(join(dossier, 'essai3d.gd'), ESSAI3D_GD);
  writeFileSync(join(dossier, 'scenario.json'), JSON.stringify(scenario));
  const fini = spawnSync(godot, [...(scenario.fenetre ? [] : ['--headless']), '--path', dossier, '--fixed-fps', '60', '-s', 'res://essai3d.gd'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: 300_000 });
  if (fini.error) throw new Error(`Godot n'a pas fini le scénario (${fini.error.message}) :\n${String(fini.stderr ?? '').slice(0, 4000)}`);
  const lignes = fini.stdout.split('\n').filter((l) => l.startsWith('IMAGE ')).slice(0, scenario.images);
  if (/SCRIPT ERROR|^ERROR:|\nERROR:|WARNING:/.test(fini.stderr)) throw new Error(`Godot a dit une erreur :\n${fini.stderr.slice(0, 4000)}`);
  if (fini.status !== 0 || lignes.length !== scenario.images) throw new Error(`Godot n'a pas joué le scénario (code ${fini.status}, ${lignes.length} images sur ${scenario.images}) :\n${fini.stderr}\n${fini.stdout.slice(-2000)}`);
  return lignes.map((l) => JSON.parse(l.slice('IMAGE '.length)));
}

// ─── Ce que Godot doit montrer ───────────────────────────────────────────

const f32 = (n: number) => Math.fround(n);
/** Une matrice 4 × 4 par colonnes du moteur : les 12 nombres que Godot range (en 32 bits). */
const transformation = (m: number[]) => [m[0]!, m[1]!, m[2]!, m[4]!, m[5]!, m[6]!, m[8]!, m[9]!, m[10]!, m[12]!, m[13]!, m[14]!].map(f32);

interface Releve {
  camera: { oeil: number[]; cible: number[]; champ: number };
  formes: { g: string; m: number[]; c?: string; mat?: { m?: number; r?: number; tr?: number } | null; i?: number; p?: number; instances?: number[][] }[];
  soleil: { dx: number; dy: number; dz: number; i?: number; c?: string; om: boolean } | null;
  lumieres: number;
}

/** Les axes de la caméra (regarder du moteur), en 32 bits : x, y, z puis l'œil. */
function cameraAttendue(c: Releve['camera'], axes: (oeil: number[], cible: number[]) => number[][]): number[] {
  const [x, y, z] = axes(c.oeil, c.cible);
  return [...x!, ...y!, ...z!, ...c.oeil].map(f32);
}

const nombre = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/**
 * Ce que Godot doit relever pour un pas du moteur de Humalis : la même caméra (axes, œil, champ), les mêmes
 * transformations dans le même ordre, les mêmes couleurs et énergies (traduites par les règles de la cible).
 */
export function imageAttendue(r: unknown, axes: (oeil: number[], cible: number[]) => number[][]): Record<string, unknown> {
  const releve = r as Releve;
  const soleil = releve.soleil;
  const direction = soleil ? [soleil.dx, soleil.dy, soleil.dz] : [1, -1, -0.5];
  const force = soleil ? Math.max(0, nombre(soleil.i, 3)) : releve.lumieres ? 0 : 3;
  const [sx, sy, sz] = axesLumiere(direction);
  return {
    camera: { m: cameraAttendue(releve.camera, axes), champ: f32(releve.camera.champ), courante: true },
    formes: releve.formes.map((f) => {
      const base = { g: f.g, m: transformation(f.m) };
      if (f.g === 'cube' || f.g === 'sphere' || f.g === 'plan') {
        const mat = f.mat;
        const alpha = mat && mat.tr !== undefined ? 1 - Math.max(0, Math.min(1, nombre(mat.tr))) : 1;
        return { ...base, couleur: [...lineaire(f.c, [0.8, 0.8, 0.8]), alpha].map(f32), metal: f32(mat ? nombre(mat.m) : 0), rugosite: f32(mat && mat.r !== undefined ? nombre(mat.r, 0.5) : 0.5) };
      }
      if (f.g === 'lumiere') return { ...base, couleur: couleurGodot(lineaire(f.c, [1, 1, 1])), energie: f32(Math.max(0, nombre(f.i, 10)) / Math.PI), portee: f32(Math.max(0.01, nombre(f.p, 10))) };
      if (f.g === 'modeles') return { ...base, instances: (f.instances ?? []).map(transformation) };
      return base;
    }),
    soleil: { m: [...sx!, ...sy!, ...sz!, 0, 0, 0].map(f32), couleur: couleurGodot(lineaire(soleil?.c, [1, 1, 1])), energie: f32(force / Math.PI), ombres: Boolean(soleil?.om) },
  };
}

/**
 * Les nombres écrits par Godot relus en nombres (la comparaison est exacte). Un zéro négatif s'écrit « 0 », comme
 * String(-0) en JavaScript : les deux côtés sont relus de la même façon.
 */
export function relu(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(relu);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'image').map(([k, x]) => [k, k === 'g' ? x : relu(x)]));
  if (typeof v === 'number') return v === 0 ? 0 : v;
  return typeof v === 'string' ? Number(v) : v;
}

// ─── Un modèle .gltf avec ses fichiers ───────────────────────────────────

/**
 * Un .glb défait en .gltf (texte), avec son tampon dans un .bin et ses images dans des fichiers à part (sous
 * `textures/`) : rend les fichiers par leur chemin depuis le dossier du .gltf.
 */
export function glbEnGltf(octets: Uint8Array, nom: string): Map<string, Uint8Array> {
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  let position = 12;
  let json: Record<string, unknown> | undefined;
  let bin = new Uint8Array(0);
  while (position + 8 <= octets.byteLength) {
    const longueur = vue.getUint32(position, true);
    const genre = vue.getUint32(position + 4, true);
    const morceau = octets.subarray(position + 8, position + 8 + longueur);
    if (genre === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(morceau)) as Record<string, unknown>;
    else if (genre === 0x004e4942) bin = morceau;
    position += 8 + longueur;
  }
  const fichiers = new Map<string, Uint8Array>();
  const vues = (json!.bufferViews ?? []) as { byteOffset?: number; byteLength: number }[];
  for (const [i, image] of ((json!.images ?? []) as Record<string, unknown>[]).entries()) {
    if (typeof image.bufferView !== 'number') continue;
    const v = vues[image.bufferView]!;
    const chemin = `textures/${String(image.name ?? `image${i}`)}.png`;
    fichiers.set(chemin, bin.slice(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
    delete image.bufferView;
    delete image.mimeType;
    image.uri = chemin;
  }
  (json!.buffers as Record<string, unknown>[])[0]!.uri = `${nom}.bin`;
  fichiers.set(`${nom}.bin`, bin.slice());
  fichiers.set(`${nom}.gltf`, new TextEncoder().encode(JSON.stringify(json, null, 2)));
  return fichiers;
}
