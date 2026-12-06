/**
 * Jouer un jeu 2D image par image, avec des entrées simulées, sur le moteur de Humalis et dans Godot, et relever ce
 * que chacun dessine après chaque image (cible Godot, étape G3).
 *
 * - Le moteur de Humalis : le projet web produit (src/couches, src/humalis/jeux.js…) tourne dans Node, avec un faux
 *   navigateur juste assez grand (fenêtre, canevas qui note ce qu'on y peint, images d'animation données une à une).
 *   Les touches passent par les écouteurs de la fenêtre, le doigt par ceux du canevas, la manette par
 *   navigator.getGamepads : le vrai chemin du moteur.
 * - Godot : un script de lancement (`-s res://essai.gd`) charge principale.tscn, envoie les mêmes entrées à Godot
 *   (Input.parse_input_event), et relève après chaque pas les formes que le jeu a dessinées (en nombres de 64 bits) et
 *   les nœuds de Godot (en nombres de 32 bits).
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import { dirname, join } from 'node:path';

/** Une entrée, donnée juste avant le pas de son image. */
export type Entree =
  | { image: number; genre: 'appuyer' | 'relacher'; touche: 'gauche' | 'droite' | 'haut' | 'bas' | 'espace' }
  | { image: number; genre: 'poser' | 'bouger' | 'lever'; x: number; y: number; /** Un doigt de l'écran tactile (0, 1…) ; sans lui, la souris. */ doigt?: number }
  | { image: number; genre: 'bouton'; bouton: 'gauche' | 'droite' | 'a'; enfonce: boolean }
  | { image: number; genre: 'axe'; valeur: number };

export interface Scenario {
  images: number;
  entrees: Entree[];
  /** La scène a une caméra : sa place est relevée à chaque image. */
  camera?: boolean;
  /** Les images du jeu dont on compare le dessin (pas les tuiles), et le dossier où les lire. */
  imagesComparees?: string[];
  dossierImages?: string;
  /** Dans une vraie fenêtre (rendu de la carte graphique) : les images à capturer, et le dossier des captures. */
  fenetre?: boolean;
  captures?: number[];
  dossierCaptures?: string;
  /**
   * Un pilote au clavier, le même sur les deux moteurs : après chaque image, il regarde la raquette (le premier
   * rectangle dessiné) et la balle (le premier cercle), et tient « droite » ou « gauche » pour aller vers la balle.
   */
  pilote?: boolean;
}

/** Ce qui est dessiné, dans l'ordre du dessin : la caméra, un rectangle, un cercle, un texte, un morceau d'image. */
export type Dessin =
  | { g: 'cam'; e: number; f: number; z: number }
  | { g: 'r'; x: number; y: number; l: number; h: number; c: string; a: number; o: number }
  | { g: 'c'; x: number; y: number; r: number; c: string; a: number; o: number }
  | { g: 't'; t: string; x: number; y: number; c: string; a: number; o: number }
  | { g: 'l'; x: number; y: number; x2: number; y2: number; c: string; a: number; o: number }
  | { g: 'i'; sx: number; sy: number; sw: number; sh: number; dx: number; dy: number; dw: number; dh: number };

/** Les nœuds de Godot, lus après le pas (places en nombres de 32 bits, écrits comme JavaScript les écrit). */
export type NoeudLu = Record<string, string>;

// ─── Le moteur de Humalis, dans Node ──────────────────────────────────────

const TOUCHES_WEB: Record<string, string> = { gauche: 'ArrowLeft', droite: 'ArrowRight', haut: 'ArrowUp', bas: 'ArrowDown', espace: ' ' };

/** Le script qui fait tourner une couche du moteur dans Node. Arguments : la couche, le scénario. */
const REFERENCE_MJS = String.raw`import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
const [coucheFichier, scenarioFichier] = process.argv.slice(2);
const scenario = JSON.parse(readFileSync(scenarioFichier, 'utf8'));
const TOUCHES = ${JSON.stringify(TOUCHES_WEB)};

// ─── Un faux navigateur ───
const fenetre = new Map();
globalThis.Element = class {};
globalThis.window = {
  devicePixelRatio: 1,
  addEventListener(type, f, o) {
    // Les écouteurs « capture » du moteur ouvrent le son au premier geste : pas de son ici.
    if (o === true || o?.capture) return;
    if (!fenetre.has(type)) fenetre.set(type, []);
    fenetre.get(type).push(f);
  },
  removeEventListener() {},
};
globalThis.document = { hidden: false, documentElement: { dataset: {}, lang: 'fr', classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, style: {} }, addEventListener() {}, removeEventListener() {}, createTextNode: (data) => ({ nodeType: 3, data, nextSibling: null }) };
// Les images : leur taille est lue dans l'en-tête du PNG ; elles sont prêtes tout de suite.
globalThis.Image = class {
  constructor() { this.complete = false; this.naturalWidth = 0; this.naturalHeight = 0; }
  set src(adresse) {
    this._src = adresse;
    try {
      const octets = readFileSync(join(scenario.dossierImages ?? '.', basename(adresse)));
      this.naturalWidth = octets.readUInt32BE(16);
      this.naturalHeight = octets.readUInt32BE(20);
    } catch {}
    this.complete = true;
  }
  get src() { return this._src; }
  addEventListener() {}
};
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const manette = { connected: true, buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] };
let manetteBranchee = false;
Object.defineProperty(globalThis.navigator, 'getGamepads', { configurable: true, value: () => (manetteBranchee ? [manette] : []) });
let file = [];
let numero = 0;
globalThis.requestAnimationFrame = (f) => { file.push({ id: ++numero, f }); return numero; };
globalThis.cancelAnimationFrame = (id) => { file = file.filter((x) => x.id !== id); };

let traces = [];
let transformations = 0;
// L'angle de la forme en cours (ctx.rotate entre save et restore), et le début de la ligne en cours.
let angle = 0;
let debut = [0, 0];
const ctx = {
  fillStyle: '#000000', globalAlpha: 1, font: '', textBaseline: '', strokeStyle: '', lineWidth: 1, lineCap: '', imageSmoothingEnabled: true,
  setTransform(a, b, c, d, e, f) {
    transformations++;
    // La troisième : celle de la caméra (k, 0, 0, k, -x·k, -y·k).
    if (transformations === 3 && scenario.camera) traces.push({ g: 'cam', e, f, z: a });
  },
  fillRect(x, y, l, h) {
    // Les particules (des carrés de 4 qui s'effacent) : leur hasard est à chaque moteur, elles ne sont pas comparées.
    if (this.globalAlpha < 1 && l === 4 && h === 4) return;
    if (transformations >= 3) traces.push({ g: 'r', x, y, l, h, c: this.fillStyle, a: angle, o: this.globalAlpha });
  },
  arc(x, y, r) { traces.push({ g: 'c', x, y, r, c: this.fillStyle, a: angle, o: this.globalAlpha }); },
  fillText(t, x, y) { traces.push({ g: 't', t, x, y, c: this.fillStyle, a: angle, o: this.globalAlpha }); },
  moveTo(x, y) { debut = [x, y]; },
  lineTo(x2, y2) { traces.push({ g: 'l', x: debut[0], y: debut[1], x2, y2, c: this.strokeStyle, a: angle, o: this.globalAlpha }); },
  rotate(a) { angle = a; },
  restore() { angle = 0; this.globalAlpha = 1; },
  clearRect() {}, save() {}, translate() {}, beginPath() {}, fill() {}, stroke() {},
  drawImage(image, ...n) {
    if (!(scenario.imagesComparees ?? []).includes(basename(image.src))) return;
    const [sx, sy, sw, sh, dx, dy, dw, dh] = n.length === 8 ? n : [0, 0, image.naturalWidth, image.naturalHeight, ...n];
    traces.push({ g: 'i', sx, sy, sw, sh, dx, dy, dw, dh });
  },
  rect() {}, clip() {}, strokeRect() {},
};
const ecouteursToile = {};
const noeud = () => ({
  nodeType: 1, firstChild: null, style: {}, width: 0, height: 0, clientWidth: 0, textContent: '', parentElement: null,
  insertBefore(n) { this.firstChild = n; return n; }, removeChild() {}, setAttribute() {}, getAttribute() { return null; },
  getContext: () => ctx, addEventListener(type, f) { ecouteursToile[type] = f; }, removeEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: scenario.largeur, height: scenario.hauteur }), setPointerCapture() {},
});
const r = new Proxy([], { get: (cible, cle) => (typeof cle === 'string' && /^\d+$/.test(cle) ? (cible[cle] ??= Object.assign(noeud(), { clientWidth: scenario.largeur })) : cible[cle]) });

const { default: couche } = await import(pathToFileURL(coucheFichier).href);
couche(r, '/');

const attendre = () => new Promise((fin) => setImmediate(fin));
const estPeinture = (x) => x.f.toString().includes('peindre(');
/** Donne une image d'animation : la boucle de jeu d'abord, puis la peinture de ce qu'elle a changé. */
async function image(t, noter) {
  const boucles = file.filter((x) => !estPeinture(x));
  file = file.filter((x) => estPeinture(x));
  for (const x of boucles) x.f(t);
  await attendre();
  const peintures = file.filter(estPeinture);
  file = file.filter((x) => !estPeinture(x));
  traces = [];
  transformations = 0;
  for (const x of peintures) x.f(t);
  // Rien n'a changé : le moteur ne repeint pas, l'image reste celle d'avant.
  if (noter && peintures.length) return traces;
  return undefined;
}
const PAS = 1000 / 60;
let t = 1000;
let derniere = await image(t, true);
const sortie = [];
const parImage = new Map();
for (const e of scenario.entrees) {
  if (!parImage.has(e.image)) parImage.set(e.image, []);
  parImage.get(e.image).push(e);
}
const evenement = (type, e) => { for (const f of fenetre.get(type) ?? []) f(e); };
let tenue = null;
/** Le pilote : vers la balle, à 12 près. */
function piloter(dessins) {
  const r = dessins.find((d) => d.g === 'r');
  const c = dessins.find((d) => d.g === 'c');
  const voulue = !r || !c ? null : c.x > r.x + r.l / 2 + 12 ? 'droite' : c.x < r.x + r.l / 2 - 12 ? 'gauche' : null;
  if (voulue === tenue) return;
  if (tenue) evenement('keyup', { key: TOUCHES[tenue], target: {}, preventDefault() {} });
  if (voulue) evenement('keydown', { key: TOUCHES[voulue], target: {}, preventDefault() {} });
  tenue = voulue;
}
const doigt = (type, e) => ecouteursToile[type]?.({ pointerId: e.doigt === undefined ? 1 : e.doigt + 2, pointerType: e.doigt === undefined ? 'mouse' : 'touch', clientX: e.x, clientY: e.y, buttons: type === 'pointerup' ? 0 : 1 });
for (let k = 0; k < scenario.images; k++) {
  if (scenario.pilote) piloter(derniere);
  for (const e of parImage.get(k) ?? []) {
    if (e.genre === 'appuyer') evenement('keydown', { key: TOUCHES[e.touche], target: {}, preventDefault() {} });
    else if (e.genre === 'relacher') evenement('keyup', { key: TOUCHES[e.touche], target: {}, preventDefault() {} });
    else if (e.genre === 'poser') doigt('pointerdown', e);
    else if (e.genre === 'bouger') doigt('pointermove', e);
    else if (e.genre === 'lever') doigt('pointerup', e);
    else if (e.genre === 'bouton') { manetteBranchee = true; const i = { a: 0, gauche: 14, droite: 15 }[e.bouton]; manette.buttons[i] = { pressed: e.enfonce, value: e.enfonce ? 1 : 0 }; }
    else if (e.genre === 'axe') { manetteBranchee = true; manette.axes[0] = e.valeur; }
  }
  // Comme dans un navigateur : les effets d'un événement passent avant l'image suivante.
  await attendre();
  t += PAS;
  const traces = await image(t, true);
  if (traces) derniere = traces;
  sortie.push(derniere);
}
process.stdout.write(JSON.stringify(sortie));
`;

/** Joue le scénario sur le moteur de Humalis (projet web déjà écrit dans `dossier`) ; rend ce qui est peint après chaque pas. */
export function jouerSurLeMoteur(fichiers: Map<string, string>, dossier: string, couche: string, scenario: Scenario & { largeur: number; hauteur: number }): Dessin[][] {
  for (const [chemin, contenu] of fichiers) {
    if (!chemin.startsWith('src/')) continue;
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  writeFileSync(join(dossier, 'package.json'), '{ "type": "module" }\n');
  writeFileSync(join(dossier, 'reference.mjs'), REFERENCE_MJS);
  writeFileSync(join(dossier, 'scenario.json'), JSON.stringify(scenario));
  const fini = spawnSync(process.execPath, [join(dossier, 'reference.mjs'), join(dossier, couche), join(dossier, 'scenario.json')], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, timeout: 300_000 });
  if (fini.status !== 0) throw new Error(`le moteur de Humalis n'a pas joué le scénario :\n${fini.stderr}`);
  return JSON.parse(fini.stdout) as Dessin[][];
}

// ─── Godot ────────────────────────────────────────────────────────────────

/** Le script de lancement de l'essai, posé dans le projet Godot : il ne fait pas partie du projet produit. */
export const ESSAI_GD = String.raw`extends SceneTree
## Essai : joue principale.tscn image par image avec les entrées de scenario.json, et relève après chaque pas les
## formes dessinées par le jeu et les nœuds de Godot.

const H = preload("res://humalis.gd")
const TOUCHES := {"gauche": KEY_LEFT, "droite": KEY_RIGHT, "haut": KEY_UP, "bas": KEY_DOWN, "espace": KEY_SPACE}
const BOUTONS := {"a": JOY_BUTTON_A, "gauche": JOY_BUTTON_DPAD_LEFT, "droite": JOY_BUTTON_DPAD_RIGHT}

var jeu: Node
var image := 0
var images := 0
var par_image := {}
var fenetre := false
var captures := []
var dossier_captures := ""
var pilote := false
var tenue := ""
var voulue := ""
var decide := false
## Les touches tenues : comme un joueur qui garde le doigt dessus, elles sont renvoyées si Godot les a relâchées
## (une fenêtre qui perd le focus relâche tout).
var tenues := {}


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
	pilote = s.get("pilote", false)
	# Une partie neuve : rien de gardé d'une partie d'avant (« avec memorisee »).
	DirAccess.remove_absolute(ProjectSettings.globalize_path("user://memoire.cfg"))
	# Sans écran, la fenêtre de Godot ne fait que quelques points : sans étirement, les places données sont celles de
	# la scène, exactement. Avec une vraie fenêtre, Godot convertit lui-même les places (mode canvas_items).
	if not fenetre:
		root.content_scale_mode = Window.CONTENT_SCALE_MODE_DISABLED
	jeu = load("res://principale.tscn").instantiate()
	root.add_child(jeu)
	if not "_jeu" in jeu:
		printerr("ESSAI : jeu.gd ne s'est pas chargé.")
		quit(1)


static func _n(v) -> String:
	return H.nombre_js(float(v))

## L'angle et l'opacité d'une forme, comme le moteur de Humalis les applique (pas d'angle : 0 ; pas d'opacité : 1).
static func _angle(f) -> String:
	var a = f.get("rotation")
	return _n(a if a != null and not is_nan(float(a)) and float(a) != 0.0 else 0.0)

static func _opacite(f) -> String:
	var o = f.get("opacite")
	return _n(1.0 if o == null else clampf(0.0 if is_nan(float(o)) else float(o), 0.0, 1.0))

## Une place de la scène, dans la fenêtre.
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
	if pilote and not decide:
		_decider()
		decide = true
	if pilote and voulue != tenue:
		if tenue != "":
			_touche(tenue, false)
		if voulue != "":
			_touche(voulue, true)
		tenue = voulue
	for nom in tenues:
		if not Input.is_key_pressed(TOUCHES[nom]):
			_touche(nom, true)
	for e in par_image.get(image, []):
		var ev: InputEvent = null
		match e.genre:
			"appuyer", "relacher":
				_touche(e.touche, e.genre == "appuyer")
			"poser", "lever", "bouger" when e.get("doigt") != null:
				if e.genre == "bouger":
					var g := InputEventScreenDrag.new()
					g.index = int(e.doigt)
					g.position = _place(e)
					ev = g
				else:
					var t := InputEventScreenTouch.new()
					t.index = int(e.doigt)
					t.position = _place(e)
					t.pressed = e.genre == "poser"
					ev = t
			"poser", "lever":
				var b := InputEventMouseButton.new()
				b.button_index = MOUSE_BUTTON_LEFT
				b.position = _place(e)
				b.global_position = b.position
				b.pressed = e.genre == "poser"
				b.button_mask = MOUSE_BUTTON_MASK_LEFT if b.pressed else 0
				ev = b
			"bouger":
				var m := InputEventMouseMotion.new()
				m.position = _place(e)
				m.global_position = m.position
				m.button_mask = MOUSE_BUTTON_MASK_LEFT
				ev = m
			"bouton":
				var j := InputEventJoypadButton.new()
				j.device = 0
				j.button_index = BOUTONS[e.bouton]
				j.pressed = e.enfonce
				ev = j
			"axe":
				var a := InputEventJoypadMotion.new()
				a.device = 0
				a.axis = JOY_AXIS_LEFT_X
				a.axis_value = e.valeur
				ev = a
		if ev != null:
			Input.parse_input_event(ev)
	Input.flush_buffered_events()
	return false


func _process(_delta: float) -> bool:
	if not "_jeu" in jeu:
		return true
	# La texture de la fenêtre montre l'image d'avant, dessinée à la fin du tour précédent.
	if captures.has(image - 1):
		root.get_texture().get_image().save_png(dossier_captures.path_join("image-%04d.png" % (image - 1)))
	var formes := []
	var j = jeu._jeu
	for f in j.derniere_image:
		if f.forme == "camera":
			# La transformation de la caméra, telle que le moteur de Humalis la pose sur son canevas : (-x × zoom, -y × zoom).
			formes.push_front({"g": "cam", "e": _n(-j.camera.x * j.camera.z), "f": _n(-j.camera.y * j.camera.z), "z": _n(j.camera.z)})
	for f in j.derniere_image:
		# Une forme fixe est dans principale.tscn : seul son nœud est relevé.
		if f.get("fixe", false):
			continue
		match f.forme:
			"image", "animation":
				var s = j._noeuds.get(f.cle)
				if s != null and s.visible:
					var r: Rect2 = s.region_rect
					formes.append({"g": "i", "sx": _n(r.position.x), "sy": _n(r.position.y), "sw": _n(r.size.x), "sh": _n(r.size.y), "dx": _n(f.x), "dy": _n(f.y), "dw": _n(f.largeur), "dh": _n(f.hauteur)})
			"rectangle":
				formes.append({"g": "r", "x": _n(f.x), "y": _n(f.y), "l": _n(maxf(0.0, f.largeur)), "h": _n(maxf(0.0, f.hauteur)), "c": f.couleur, "a": _angle(f), "o": _opacite(f)})
			"cercle":
				formes.append({"g": "c", "x": _n(f.x), "y": _n(f.y), "r": _n(maxf(0.0, f.rayon)), "c": f.couleur, "a": _angle(f), "o": _opacite(f)})
			"texte":
				formes.append({"g": "t", "t": f.texte, "x": _n(f.x), "y": _n(f.y), "c": f.couleur, "a": _angle(f), "o": _opacite(f)})
			"ligne":
				formes.append({"g": "l", "x": _n(f.x), "y": _n(f.y), "x2": _n(f.x2), "y2": _n(f.y2), "c": f.couleur, "a": _angle(f), "o": _opacite(f)})
	var noeuds := []
	var camera = jeu.get_node_or_null("Camera")
	if camera != null and camera.enabled:
		# La Camera2D porte la place et le zoom calculés (en nombres de 32 bits).
		var juste: bool = camera.position == Vector2(jeu._jeu.camera.x, jeu._jeu.camera.y) and camera.zoom == Vector2(jeu._jeu.camera.z, jeu._jeu.camera.z)
		noeuds.append({"g": "cam", "juste": "oui" if juste else "non", "z": _n(camera.zoom.x)})
	for n in jeu.get_node("Formes").get_children():
		if not n.visible:
			continue
		match n.get_meta("forme"):
			"image", "animation":
				var r: Rect2 = n.region_rect
				noeuds.append({"g": "i", "px": _n(n.position.x), "py": _n(n.position.y), "sx": _n(r.position.x), "sy": _n(r.position.y), "sw": _n(r.size.x), "sh": _n(r.size.y), "ex": _n(n.scale.x), "ey": _n(n.scale.y)})
			"rectangle":
				noeuds.append({"g": "r", "px": _n(n.position.x), "py": _n(n.position.y), "dx": _n(n.polygon[2].x), "dy": _n(n.polygon[2].y), "c": "#" + n.color.to_html(false), "a": _n(n.rotation), "o": _n(n.modulate.a)})
			"cercle":
				noeuds.append({"g": "c", "px": _n(n.position.x), "py": _n(n.position.y), "r": _n(n.polygon[0].x), "c": "#" + n.color.to_html(false), "a": _n(n.rotation), "o": _n(n.modulate.a)})
			"texte":
				noeuds.append({"g": "t", "px": _n(n.position.x), "py": _n(n.position.y), "t": n.text, "c": "#" + n.get_theme_color("font_color").to_html(false), "a": _n(n.rotation), "o": _n(n.modulate.a)})
			"ligne":
				noeuds.append({"g": "l", "px": _n(n.position.x), "py": _n(n.position.y), "ax": _n(n.points[0].x), "ay": _n(n.points[0].y), "bx": _n(n.points[1].x), "by": _n(n.points[1].y), "c": "#" + n.default_color.to_html(false), "a": _n(n.rotation), "o": _n(n.modulate.a)})
	print("IMAGE " + JSON.stringify({"image": image, "formes": formes, "noeuds": noeuds}))
	_decider()
	image += 1
	return image >= images + (1 if captures.has(images - 1) else 0)


## Le pilote : vers la balle, à 12 près (la même règle que sur le moteur de Humalis).
func _decider() -> void:
	var j = jeu._jeu
	if pilote:
		var r = null
		var c = null
		for f in j.derniere_image:
			if f.forme == "rectangle" and r == null and not f.get("fixe", false):
				r = f
			if f.forme == "cercle" and c == null and not f.get("fixe", false):
				c = f
		voulue = ""
		if r != null and c != null:
			var centre: float = r.x + r.largeur / 2.0
			if c.x > centre + 12.0:
				voulue = "droite"
			elif c.x < centre - 12.0:
				voulue = "gauche"
`;

/** Joue le scénario dans Godot (le projet produit est dans `dossier`, déjà importé). */
export function jouerDansGodot(godot: string, dossier: string, scenario: Scenario): { formes: { g: string; [cle: string]: string }[]; noeuds: NoeudLu[] }[] {
  writeFileSync(join(dossier, 'essai.gd'), ESSAI_GD);
  writeFileSync(join(dossier, 'scenario.json'), JSON.stringify(scenario));
  const fini = spawnSync(godot, [...(scenario.fenetre ? [] : ['--headless']), '--path', dossier, '--fixed-fps', '60', '-s', 'res://essai.gd'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: 300_000 });
  if (fini.error) throw new Error(`Godot n'a pas fini le scénario (${fini.error.message}) :\n${String(fini.stderr ?? '').slice(0, 4000)}`);
  const lignes = fini.stdout.split('\n').filter((l) => l.startsWith('IMAGE ')).slice(0, scenario.images);
  if (/SCRIPT ERROR|^ERROR:|\nERROR:/.test(fini.stderr)) throw new Error(`Godot a dit une erreur :\n${fini.stderr.slice(0, 4000)}`);
  if (fini.status !== 0 || lignes.length !== scenario.images) throw new Error(`Godot n'a pas joué le scénario (code ${fini.status}, ${lignes.length} images sur ${scenario.images}) :\n${fini.stderr}\n${fini.stdout.slice(-2000)}`);
  return lignes.map((l) => JSON.parse(l.slice('IMAGE '.length)));
}

/** Ce qu'un dessin du moteur doit donner dans Godot : les formes en nombres de 64 bits, écrites comme JavaScript. */
export function formesAttendues(dessins: Dessin[]): Record<string, string>[] {
  return dessins.map((d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, typeof v === 'number' ? String(v) : v])));
}

/** Ce que les nœuds de Godot doivent porter : les mêmes places, rangées en nombres de 32 bits. */
export function noeudsAttendus(dessins: Dessin[]): NoeudLu[] {
  const f = (n: number) => String(Math.fround(n));
  return dessins.map((d) => (d.g === 'cam'
    ? { g: 'cam', juste: 'oui', z: f(d.z) }
    : d.g === 'i'
      ? { g: 'i', px: f(d.dx + d.dw / 2), py: f(d.dy + d.dh / 2), sx: f(d.sx), sy: f(d.sy), sw: f(d.sw), sh: f(d.sh), ex: f(d.dw / Math.fround(d.sw)), ey: f(d.dh / Math.fround(d.sh)) }
      : d.g === 'r'
        ? { g: 'r', px: f(d.x + d.l / 2), py: f(d.y + d.h / 2), dx: f(d.l / 2), dy: f(d.h / 2), c: d.c, a: f(d.a), o: f(d.o) }
        : d.g === 'c'
          ? { g: 'c', px: f(d.x), py: f(d.y), r: f(d.r), c: d.c, a: f(d.a), o: f(d.o) }
          : d.g === 'l'
            ? ligneAttendue(d)
            : { g: 't', px: f(d.x), py: f(d.y), t: d.t, c: d.c, a: f(d.a), o: f(d.o) }));
}

/** Une ligne : posée en son milieu (le centre de sa rotation), ses deux bouts autour, en nombres de 32 bits. */
function ligneAttendue(d: Extract<Dessin, { g: 'l' }>): NoeudLu {
  const f = Math.fround;
  const [mx, my] = [f((d.x + d.x2) / 2), f((d.y + d.y2) / 2)];
  return { g: 'l', px: String(mx), py: String(my), ax: String(f(f(d.x) - mx)), ay: String(f(f(d.y) - my)), bx: String(f(f(d.x2) - mx)), by: String(f(f(d.y2) - my)), c: d.c, a: String(f(d.a)), o: String(f(d.o)) };
}

/**
 * Les nombres écrits relus en nombres : la comparaison est exacte (un nombre de 64 bits s'écrit d'une seule façon
 * relue), sans dépendre du choix entre deux écritures aussi courtes l'une que l'autre.
 */
export function enNombres(liste: Record<string, unknown>[]): Record<string, unknown>[] {
  return liste.map((o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' && k !== 't' && k !== 'c' && k !== 'g' ? Number(v) : v])));
}

/** Les avertissements que l'éditeur de Godot montre par défaut dans un script : traités comme des erreurs par les essais. */
export const AVERTISSEMENTS_PAR_DEFAUT = ['unassigned_variable', 'unassigned_variable_op_assign', 'unused_variable', 'unused_local_constant', 'unused_private_class_variable', 'unused_parameter', 'unused_signal',
  'shadowed_variable', 'shadowed_variable_base_class', 'shadowed_global_identifier', 'unreachable_code', 'unreachable_pattern', 'standalone_expression', 'standalone_ternary', 'incompatible_ternary',
  'static_called_on_instance', 'redundant_static_unload', 'redundant_await', 'assert_always_true', 'assert_always_false', 'integer_division', 'narrowing_conversion', 'int_as_enum_without_cast',
  'int_as_enum_without_match', 'enum_variable_without_default', 'empty_file', 'deprecated_keyword', 'confusable_identifier', 'confusable_local_declaration', 'confusable_local_usage',
  'confusable_capture_reassignment', 'inference_on_variant', 'native_method_override', 'get_node_default_without_onready', 'onready_with_export'];

/** Écrit le projet Godot (ses scripts sans aucun avertissement de l'éditeur), et l'importe comme à la première ouverture ; rend le code de sortie. */
export function importerProjet(godot: string, fichiers: Map<string, string>, dossier: string): number | null {
  for (const [chemin, contenu] of fichiers) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), octetsAEcrire(contenu));
  }
  writeFileSync(join(dossier, 'project.godot'), `${fichiers.get('project.godot')}\n[debug]\n\n${AVERTISSEMENTS_PAR_DEFAUT.map((a) => `gdscript/warnings/${a}=2`).join('\n')}\n`);
  return spawnSync(godot, ['--headless', '--path', dossier, '--import'], { encoding: 'utf8', timeout: 300_000 }).status;
}
