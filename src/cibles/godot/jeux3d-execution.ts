/**
 * Le moteur des jeux 3D dans Godot (`humalis_jeux3d.gd`, cible Godot) : les formes d'une scène 3d accordées
 * avec des nœuds natifs de Godot.
 *
 * Il prolonge le moteur des jeux 2D (`humalis_jeux.gd`) : le clavier, les manettes, le doigt, la souris, les
 * collisions, les sons et les variables mémorisées sont les mêmes. Chaque règle de placement est celle du moteur de
 * Humalis (src/cibles/commun/jeux3d-web.ts) : même caméra (l'œil, ce qu'il regarde, le lissage de la caméra qui suit,
 * « tourner la camera »), mêmes rotations (en degrés, autour de y, puis x, puis z), mêmes tailles (des formes de taille
 * 1 agrandies), même soleil par défaut, même lumière ambiante, même rayon du doigt. Les calculs se font en nombres de
 * 64 bits, comme en JavaScript ; seules les transformations des nœuds de Godot sont rangées en 32 bits.
 *
 * Une forme devient un nœud : cube, sphère et plan → MeshInstance3D (BoxMesh, SphereMesh, PlaneMesh de taille 1) et
 * leur matière sur le nuanceur de l'éclairage du moteur de Humalis (eclairage.ts ; les matières des modèles
 * importées par Godot y sont reprises) ; modèle et véhicule → la scène du .glb importé par Godot (son AnimationPlayer joue
 * l'animation demandée) ; modèles placés en nombre → MultiMeshInstance3D ; lumière → OmniLight3D ; la caméra →
 * Camera3D ; le soleil → DirectionalLight3D (avec ses ombres) ; la lumière ambiante et le ciel → le WorldEnvironment ;
 * le brouillard → un quadrilatère plein écran (humalis_brouillard.gdshader) ; l'eau → une grille sur humalis_eau.gdshader ;
 * un lieu de reflets → ReflectionProbe ; le rendu réaliste → l'environnement de Godot (AgX, glow, SSAO, exposition).
 */
import { MARGE_DECHARGEMENT_ZONE, RAYON_DECOR } from '../commun/zones3d.js';
import { MARGE_LOD, PORTEE_INSTANCES_DEFAUT } from '../commun/instances3d.js';
import { CASES_EAU } from '../commun/eau.js';

export const JEUX3D_GD = String.raw`## Produit par Humalis : les jeux 3D dans Godot. Les formes de la scène deviennent des nœuds natifs (MeshInstance3D,
## la scène d'un .glb, MultiMeshInstance3D, OmniLight3D, Camera3D, DirectionalLight3D, WorldEnvironment), accordés à
## chaque image avec ce que le jeu dessine ; les places suivent les règles du moteur de Humalis.
extends "res://humalis_jeux.gd"

const RAD := PI / 180.0
## Le moteur de Humalis éclaire au plus 8 lumières à la fois.
const LUMIERES_MAX := 8
## Les modèles placés en nombre : leur portée sans réglage (m), et la marge du modèle lointain (5 %).
const PORTEE_INSTANCES_DEFAUT := ${PORTEE_INSTANCES_DEFAUT}.0
const MARGE_LOD := ${MARGE_LOD}
## L'eau : sa grille (cases par côté), comme le moteur de Humalis.
const CASES_EAU := ${CASES_EAU}
## La lumière d'un soleil ou d'une lampe : Godot multiplie l'énergie d'une lumière par π, le moteur de Humalis divise
## la lumière diffuse par π. Une force de 3 donne une énergie de 3 / π.
const PAR_PI := 1.0 / PI

## Les matériaux de la page (nom → réglages), relus après chaque événement.
var materiaux := {}
## « tourner la camera de 15 » : l'angle horizontal ajouté à la caméra, en degrés.
var angle_camera := 0.0
## Un clic dans la scène prend la souris (la page lit « axe … de la souris ») ; Échap la rend.
var capturer := false
## La caméra telle que le moteur de Humalis la calcule : l'œil, ce qu'il regarde, le champ de vision ; vue × projection.
var camera3d := {"oeil": [0.0, 2.0, 8.0], "cible": [0.0, 0.0, 0.0], "champ": 60.0}
var vue_projection := []
## L'œil lissé de la caméra qui suit (il rejoint sa place de 15 % à chaque pas) ; il saute à sa place la première fois.
var _oeil = null
var _sauter := true
## La hauteur visée au-dessus d'un personnage suivi : celle de ce pas, et celle qu'elle rejoint.
var _haut_vise = null
var _haut_voulu := 0.0

var _cam: Camera3D
var _soleil: DirectionalLight3D
var _env: WorldEnvironment
var _maillages := {}
var _matieres := {}
var _scenes_modeles := {}
var _gabarits := {}
var _ciel_degrade: ShaderMaterial
## Les nuanceurs de l'éclairage du moteur de Humalis (humalis_eclairage.gdshader), le ciel physique, le
## brouillard posé après la scène, et les matières des modèles converties (une par matière importée par Godot).
var _nuanceur_opaque: Shader
var _nuanceur_melange: Shader
var _ciel_physique_matiere: ShaderMaterial
var _brouillard: MeshInstance3D
var _converties := {}
var _globales := {}
## « rendu realiste » (la chaîne d'image de Godot : AgX, exposition, halo, ombre de contact) : réglé par jeu.gd.
var realiste := false
## « lumiere indirecte » ou des lieux de reflets : Godot calcule la lumière indirecte (SDFGI, sondes, reflets à l'écran).
var indirecte := false
## « lumiere indirecte » : SDFGI remplace la lumière ambiante automatique (une lumière ambiante écrite s'y ajoute).
var sdfgi := false
## « vent venant de … avec force … » : la direction sur le sol (normée) et la force.
var vent = null
## L'étalonnage du rendu réaliste (sa table, déjà mêlée selon sa force), posé une fois.
var etalonnage := ""
var _etalonnage_pose := false

# ─── Les zones, les décors, les terrains, les chemins, le son 3d ─

## La marge au déchargement d'une zone (+15 % de son rayon), et le rayon d'un décor (toujours chargé).
const MARGE_DECHARGEMENT_ZONE := ${MARGE_DECHARGEMENT_ZONE}
const RAYON_DECOR := ${RAYON_DECOR.toExponential()}
## Les formes qui ne sont pas des nœuds de la scène (une source sonore, l'acoustique, une zone…).
const SANS_NOEUD := ["personnage", "son", "acoustique", "navigation", "zone", "fin_zone", "morceau"]
## L'état de chaque zone et de chaque morceau (« dechargee », « chargement », « chargee ») ; ceux qui sont chargés.
var zones_etat := {}
var zones_chargees := {}
## Les morceaux posés : leur nœud (la scène de leur .hscene) et leurs formes ; les scènes qui se chargent.
var _morceaux := {}
var _attentes := {}
var _decors: Node3D
## Les chemins (humalis_chemins.gd), et les cartes navigables chargées (par clé : la scène "", ou un morceau).
var chemins = null
var _cartes := {}
## Le son 3d (humalis_son3d.gd) : les sources du dernier dessin, l'acoustique, et si la scène a déjà eu du son.
var son3d = null
var _sources := []
var _acoustique = null
var _du_son := false
## Les terrains posés, par nom d'image : leur fichier converti et leur place (pour « hauteur du terrain »).
var _placements_terrains := {}
var _materiaux_vus := ""
var _camera_calculee := false
## Les nœuds de la scène dans l'ordre du dessin (formes du jeu et formes des décors), relevés par les essais.
var ordre_du_dessin: Array = []
## Lecteur déterministe de séquence cinématographique (humalis_sequence.gd).
var sequence = null


func configurer_sequences(s) -> void:
	sequence = s
	if s != null:
		s.attacher(racine)


func jouer_sequence(nom: String) -> void:
	if sequence != null:
		sequence.jouer(nom)


func _init(r: Node, l: float, h: float) -> void:
	super(r, l, h)
	_cam = r.get_node_or_null("Camera")
	_soleil = r.get_node_or_null("Soleil")
	_env = r.get_node_or_null("Environnement")
	# La carte navigable de principale.tscn ne sert qu'à l'éditeur : les chemins sont ceux de Humalis.
	var carte := r.get_node_or_null("CarteNavigable")
	if carte != null:
		r.remove_child(carte)
		carte.queue_free()


# ─── Les nombres et les vecteurs (64 bits, comme JavaScript) ─────────────

## nombre(v, défaut) du moteur de Humalis : un nombre fini, sinon le défaut.
static func _nb(v, defaut := 0.0) -> float:
	if (typeof(v) == TYPE_FLOAT or typeof(v) == TYPE_INT) and is_finite(float(v)):
		return float(v)
	return defaut

## Math.hypot de JavaScript (V8) : chaque valeur divisée par la plus grande, sommée avec compensation (Kahan).
static func _hypot(a: float, b: float, c: float) -> float:
	var valeurs := [absf(a), absf(b), absf(c)]
	var plus_grande := 0.0
	var nan := false
	for v in valeurs:
		if is_inf(v):
			return INF
		if is_nan(v):
			nan = true
		elif v > plus_grande:
			plus_grande = v
	if nan:
		return NAN
	if plus_grande == 0.0:
		return 0.0
	var somme := 0.0
	var compensation := 0.0
	for v in valeurs:
		var n: float = v / plus_grande
		var terme := n * n - compensation
		var provisoire := somme + terme
		compensation = (provisoire - somme) - terme
		somme = provisoire
	return sqrt(somme) * plus_grande

static func _sous(a: Array, b: Array) -> Array:
	return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

static func _croix(a: Array, b: Array) -> Array:
	return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

static func _point(a: Array, b: Array) -> float:
	return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

static func _unite(a: Array) -> Array:
	var l := _hypot(a[0], a[1], a[2])
	if l == 0.0 or is_nan(l):
		l = 1.0
	return [a[0] / l, a[1] / l, a[2] / l]

## Une rotation en degrés, appliquée en y, puis x, puis z : un quaternion [x, y, z, w].
static func quaternion_de(rx: float, ry: float, rz: float) -> Array:
	var qy := _demi([0.0, 1.0, 0.0], ry)
	var qx := _demi([1.0, 0.0, 0.0], rx)
	var qz := _demi([0.0, 0.0, 1.0], rz)
	return _produit(_produit(qy, qx), qz)

static func _demi(sens: Array, a: float) -> Array:
	var s := H.sinus_js((a * RAD) / 2.0)
	return [sens[0] * s, sens[1] * s, sens[2] * s, H.cosinus_js((a * RAD) / 2.0)]

static func _produit(a: Array, b: Array) -> Array:
	return [
		a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
		a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
		a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
		a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
	]

## La place, la rotation (un quaternion) et la taille d'une forme : sa transformation (depuisTRS du moteur de Humalis).
static func trs(t: Array, q: Array, s: Array) -> Transform3D:
	var x: float = q[0]
	var y: float = q[1]
	var z: float = q[2]
	var w: float = q[3]
	var colonne_x := Vector3((1.0 - 2.0 * (y * y + z * z)) * s[0], 2.0 * (x * y + z * w) * s[0], 2.0 * (x * z - y * w) * s[0])
	var colonne_y := Vector3(2.0 * (x * y - z * w) * s[1], (1.0 - 2.0 * (x * x + z * z)) * s[1], 2.0 * (y * z + x * w) * s[1])
	var colonne_z := Vector3(2.0 * (x * z + y * w) * s[2], 2.0 * (y * z - x * w) * s[2], (1.0 - 2.0 * (x * x + y * y)) * s[2])
	return Transform3D(Basis(colonne_x, colonne_y, colonne_z), Vector3(t[0], t[1], t[2]))

## Une instance de « modeles … selon » : la transformation que le moteur de Humalis écrit pour elle.
static func trs_instance(x: float, y: float, z: float, rx: float, ry: float, rz: float, e: float) -> Transform3D:
	var sx := H.sinus_js((rx * RAD) * 0.5)
	var cx := H.cosinus_js((rx * RAD) * 0.5)
	var sy := H.sinus_js((ry * RAD) * 0.5)
	var cy := H.cosinus_js((ry * RAD) * 0.5)
	var sz := H.sinus_js((rz * RAD) * 0.5)
	var cz := H.cosinus_js((rz * RAD) * 0.5)
	var yx := cy * sx
	var yy := sy * cx
	var yz := -sy * sx
	var yw := cy * cx
	var qx := yx * cz + yy * sz
	var qy := -yx * sz + yy * cz
	var qz := yw * sz + yz * cz
	var qw := yw * cz - yz * sz
	return Transform3D(Basis(
		Vector3((1.0 - 2.0 * (qy * qy + qz * qz)) * e, 2.0 * (qx * qy + qz * qw) * e, 2.0 * (qx * qz - qy * qw) * e),
		Vector3(2.0 * (qx * qy - qz * qw) * e, (1.0 - 2.0 * (qx * qx + qz * qz)) * e, 2.0 * (qy * qz + qx * qw) * e),
		Vector3(2.0 * (qx * qz + qy * qw) * e, 2.0 * (qy * qz - qx * qw) * e, (1.0 - 2.0 * (qx * qx + qy * qy)) * e)), Vector3(x, y, z))

## Les axes d'une vue de l'œil vers la cible (regarder du moteur de Humalis) : x, y, z (z de la cible vers l'œil).
static func axes_vue(oeil: Array, cible: Array) -> Array:
	var z := _unite(_sous(oeil, cible))
	var x := _croix([0.0, 1.0, 0.0], z)
	if _hypot(x[0], x[1], x[2]) < 1e-6:
		x = [1.0, 0.0, 0.0]
	x = _unite(x)
	return [x, _croix(z, x), z]

## Une matrice 4 × 4 par colonnes, comme le moteur de Humalis : a × b.
static func _multiplier(a: Array, b: Array) -> Array:
	var r := []
	r.resize(16)
	r.fill(0.0)
	for c in 4:
		for l in 4:
			for k in 4:
				r[c * 4 + l] += a[k * 4 + l] * b[c * 4 + k]
	return r

static func _vue(oeil: Array, cible: Array) -> Array:
	var a := axes_vue(oeil, cible)
	var x: Array = a[0]
	var y: Array = a[1]
	var z: Array = a[2]
	return [x[0], y[0], z[0], 0.0, x[1], y[1], z[1], 0.0, x[2], y[2], z[2], 0.0, -_point(x, oeil), -_point(y, oeil), -_point(z, oeil), 1.0]

static func _perspective(champ: float, rapport: float, pres: float, loin: float) -> Array:
	var f := 1.0 / H.tangente_js((champ * RAD) / 2.0)
	return [f / rapport, 0.0, 0.0, 0.0, 0.0, f, 0.0, 0.0, 0.0, 0.0, (loin + pres) / (pres - loin), -1.0, 0.0, 0.0, (2.0 * loin * pres) / (pres - loin), 0.0]

static func _inverser(m: Array) -> Array:
	var a00: float = m[0]
	var a01: float = m[1]
	var a02: float = m[2]
	var a03: float = m[3]
	var a10: float = m[4]
	var a11: float = m[5]
	var a12: float = m[6]
	var a13: float = m[7]
	var a20: float = m[8]
	var a21: float = m[9]
	var a22: float = m[10]
	var a23: float = m[11]
	var a30: float = m[12]
	var a31: float = m[13]
	var a32: float = m[14]
	var a33: float = m[15]
	var b00 := a00 * a11 - a01 * a10
	var b01 := a00 * a12 - a02 * a10
	var b02 := a00 * a13 - a03 * a10
	var b03 := a01 * a12 - a02 * a11
	var b04 := a01 * a13 - a03 * a11
	var b05 := a02 * a13 - a03 * a12
	var b06 := a20 * a31 - a21 * a30
	var b07 := a20 * a32 - a22 * a30
	var b08 := a20 * a33 - a23 * a30
	var b09 := a21 * a32 - a22 * a31
	var b10 := a21 * a33 - a23 * a31
	var b11 := a22 * a33 - a23 * a32
	var det := b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06
	if det == 0.0 or is_nan(det):
		det = 1.0
	return [
		(a11 * b11 - a12 * b10 + a13 * b09) / det, (a02 * b10 - a01 * b11 - a03 * b09) / det, (a31 * b05 - a32 * b04 + a33 * b03) / det, (a22 * b04 - a21 * b05 - a23 * b03) / det,
		(a12 * b08 - a10 * b11 - a13 * b07) / det, (a00 * b11 - a02 * b08 + a03 * b07) / det, (a32 * b02 - a30 * b05 - a33 * b01) / det, (a20 * b05 - a22 * b02 + a23 * b01) / det,
		(a10 * b10 - a11 * b08 + a13 * b06) / det, (a01 * b08 - a00 * b10 - a03 * b06) / det, (a30 * b04 - a31 * b02 + a33 * b00) / det, (a21 * b02 - a20 * b04 - a23 * b00) / det,
		(a11 * b07 - a10 * b09 - a12 * b06) / det, (a00 * b09 - a01 * b07 + a02 * b06) / det, (a31 * b01 - a30 * b03 - a32 * b00) / det, (a20 * b03 - a21 * b01 + a22 * b00) / det,
	]


# ─── Les couleurs ────────────────────────────────────────────────────────

## "#rrggbb" en couleur linéaire, comme le moteur de Humalis : chaque composante à la puissance 2,2. Une couleur fausse
## est dite une fois, et le défaut est pris.
func _lineaire(c, defaut: Array) -> Array:
	if c == null:
		return defaut
	var couleur = _couleur(c, "#000000")
	if couleur == null:
		return defaut
	var t := String(c).substr(1)
	if t.length() == 3:
		t = t[0] + t[0] + t[1] + t[1] + t[2] + t[2]
	var n := t.hex_to_int()
	return [pow(float((n >> 16) & 255) / 255.0, 2.2), pow(float((n >> 8) & 255) / 255.0, 2.2), pow(float(n & 255) / 255.0, 2.2)]

## Une composante linéaire dans la courbe de l'écran (sRGB) : Godot la ramène en linéaire pour ses calculs.
static func _srgb(v: float) -> float:
	if v <= 0.0031308:
		return 12.92 * v
	return 1.055 * pow(v, 1.0 / 2.4) - 0.055

## Une couleur linéaire, telle que Godot l'attend (ses Color sont dans la courbe de l'écran).
static func couleur_godot(lin: Array, alpha := 1.0) -> Color:
	return Color(_srgb(lin[0]), _srgb(lin[1]), _srgb(lin[2]), alpha)

## Le moteur de Humalis finit l'image par t = c / (c + 1) ; Godot fait de même (Reinhard, blanc lointain). Une couleur
## écrite pour l'écran (le fond, le ciel en dégradé) est donc rendue linéaire puis dé-tonalisée : c = t / (1 - t).
static func avant_tonalite(lin: Array) -> Array:
	var r := []
	for v in lin:
		var t := minf(float(v), 0.999)
		r.append(t / (1.0 - t))
	return r


# ─── La caméra ───────────────────────────────────────────────────────────

# ─── La physique (humalis_physique.gd) ───────────────────────────────────

## Le monde de la physique de la scène (Jolt), ou null pour une scène sans physique.
var monde = null
var _premier_pas := true

## Une scène qui a de la physique : son monde, sa gravité relue à chaque pas. Un essai peut l'éteindre (la méta
## « sans_physique » de la racine) : les corps restent alors à la place que leur fiche donne.
func allumer_physique(gravite: Callable) -> void:
	if racine.has_meta("sans_physique"):
		return
	monde = load("res://humalis_physique.gd").new(self, racine, gravite)

## Le monde de Godot avance entre deux images : la toute première attend son premier pas.
func attendre_premier_pas() -> bool:
	if monde == null or not _premier_pas:
		return false
	_premier_pas = false
	return true

## « avancer », en tête de « a chaque image ».
func avancer_physique() -> void:
	if monde != null:
		monde.avancer()

## La fiche relue dans son corps (x, y, z, et les champs donnés).
func relire(fiche, champs: Array):
	return monde.relire(fiche, champs) if monde != null else fiche

func relire_liste(liste, champs: Array):
	return monde.relire_liste(liste, champs) if monde != null else liste

func pousser(fiche, x, y, z) -> void:
	if monde != null:
		monde.pousser(fiche, x, y, z)

func appliquer_force(fiche, x, y, z) -> void:
	if monde != null:
		monde.force(fiche, x, y, z)

func conduire(fiche, acceleration, direction, frein) -> void:
	if monde != null:
		monde.conduire(fiche, acceleration, direction, frein)

## « deplacer heros de dx, dy, dz » (un personnage ; « deplacer … sans traverser la couche » est celui des jeux 2D).
func deplacer_personnage(fiche, x, y, z) -> void:
	if monde != null:
		monde.deplacer(fiche, x, y, z)

## « vitesse de caisse » : en m/s.
func vitesse_de(fiche) -> float:
	return monde.vitesse_de(fiche) if monde != null else 0.0

## « ce que touche le rayon depuis … vers … sur … metres » : {touche, distance, x, y, z}.
func rayon(fiche, dx, dy, dz, longueur) -> Dictionary:
	if monde != null:
		return monde.rayon(fiche, dx, dy, dz, longueur)
	var o := [_nb(fiche.get("x")), _nb(fiche.get("y")), _nb(fiche.get("z"))] if typeof(fiche) == TYPE_DICTIONARY else [0.0, 0.0, 0.0]
	var l := maxf(0.0, _nb(longueur))
	var n := _hypot(_nb(dx), _nb(dy), _nb(dz))
	if n == 0.0:
		n = 1.0
	return {"touche": false, "distance": l, "x": o[0] + _nb(dx) / n * l, "y": o[1] + _nb(dy) / n * l, "z": o[2] + _nb(dz) / n * l}

## « si caisse touche mur » : un vrai contact quand les deux fiches sont des corps ; sinon leurs boîtes.
func collision_3d(a, b) -> bool:
	if a == null or b == null:
		return false
	if monde != null and typeof(a) == TYPE_DICTIONARY and typeof(b) == TYPE_DICTIONARY and _est_nombre(a.get("z")) and _est_nombre(b.get("z")):
		var contact = monde.contact(a, b)
		if contact != null:
			return contact
	return collision(a, b)

func collisions_3d(liste, autre, contraire := false) -> Array:
	var r := []
	for f in a_parcourir(liste):
		if collision_3d(f, autre) != contraire:
			r.append(f)
	return r

## « tourner la camera de 15 ».
func tourner_camera(degres) -> void:
	angle_camera += _nb(degres, 0.0)

## La boîte d'une fiche 3d : son centre, et ses demi-tailles ou son rayon.
static func boite3d(f):
	if typeof(f) != TYPE_DICTIONARY:
		return null
	var c := [_nb(f.get("x")), _nb(f.get("y")), _nb(f.get("z"))]
	if typeof(f.get("rayon")) == TYPE_FLOAT or typeof(f.get("rayon")) == TYPE_INT:
		return {"c": c, "r": float(f.rayon)}
	return {"c": c, "d": [_nb(f.get("largeur")) / 2.0, _nb(f.get("hauteur")) / 2.0, _nb(f.get("profondeur")) / 2.0]}

## La caméra d'une scène à ce pas : l'œil, ce qu'il regarde, le champ de vision (cameraDe du moteur de Humalis).
func _camera_3d(cam) -> Dictionary:
	var champ := 60.0
	if cam != null and cam.get("focale") != null:
		champ = 2.0 * H.arc_tangente_js(12.0 / maxf(10.0, minf(300.0, _nb(cam.get("focale"), 50.0)))) * (180.0 / PI)
	elif cam != null and cam.get("champ") != null:
		champ = maxf(10.0, minf(170.0, _nb(cam.get("champ"), 60.0)))
	var ouverture = null
	if cam != null and cam.get("ouverture") != null:
		ouverture = clampf(_nb(cam.get("ouverture"), 2.8), 1.0, 22.0)
	if cam != null and cam.forme == "poursuite":
		var b = boite3d(cam.get("suit"))
		var vise: Array = b.c.duplicate() if b != null else [0.0, 0.0, 0.0]
		# La fiche d'un personnage : la caméra vise le haut de son corps ; accroupi ou grandi, elle suit sans à-coup.
		_haut_voulu = _nb(cam.get("cy"))
		if _haut_vise == null or _sauter:
			_haut_vise = _haut_voulu
		vise[1] += _haut_vise
		var d := maxf(0.1, _nb(cam.get("distance"), 6.0))
		var suivie = cam.get("suit")
		var tour := (_nb(suivie.get("rotation") if typeof(suivie) == TYPE_DICTIONARY else null, 0.0) + angle_camera) * RAD
		var voulu := [vise[0] - H.sinus_js(tour) * d, vise[1] + d / 3.0, vise[2] - H.cosinus_js(tour) * d]
		# « sans traverser les murs » : l'œil s'arrête devant le premier mur entre la cible et lui.
		var murs: bool = cam.get("sans_traverser", false) and monde != null
		var regard: Array = vise if _haut_voulu > 0.0 else [vise[0], vise[1] + 1.0, vise[2]]
		if murs:
			voulu = monde.camera(regard, voulu)
		if _oeil == null or _sauter:
			_oeil = voulu
			_sauter = false
		return {"oeil": monde.camera(regard, _oeil) if murs else _oeil, "cible": vise, "voulu": voulu, "champ": champ, "ouverture": ouverture}
	var oeil := [0.0, 2.0, 8.0]
	var cible := [0.0, 0.0, 0.0]
	if cam != null:
		oeil = [_nb(cam.get("x")), _nb(cam.get("y"), 2.0), _nb(cam.get("z"), 8.0)]
		cible = [_nb(cam.get("cx")), _nb(cam.get("cy")), _nb(cam.get("cz"))]
	if angle_camera != 0.0:
		var v := _sous(cible, oeil)
		var a := -angle_camera * RAD
		cible = [oeil[0] + v[0] * H.cosinus_js(a) - v[2] * H.sinus_js(a), cible[1], oeil[2] + v[0] * H.sinus_js(a) + v[2] * H.cosinus_js(a)]
	return {"oeil": oeil, "cible": cible, "champ": champ, "ouverture": ouverture}

## Un pas de la scène : la caméra qui suit rejoint sa place de 15 %.
func avancer() -> void:
	super()
	if sequence != null:
		sequence.avancer()
	var voulu = camera3d.get("voulu")
	if voulu != null and _oeil != null:
		_oeil = [_oeil[0] + (voulu[0] - _oeil[0]) * 0.15, _oeil[1] + (voulu[1] - _oeil[1]) * 0.15, _oeil[2] + (voulu[2] - _oeil[2]) * 0.15]
	if _haut_vise != null:
		_haut_vise += (_haut_voulu - _haut_vise) * 0.15
	# Le son 3d : à chaque pas, l'auditeur suit la caméra, chaque source suit sa place (celle du dernier dessin).
	if son3d != null and _camera_calculee:
		son3d.pas(camera3d.oeil, camera3d.cible, _sources, _acoustique, Callable(monde, "occulte") if monde != null else Callable())

func _placer_camera_3d(fixe: bool) -> void:
	if _cam == null:
		_cam = Camera3D.new()
		_cam.name = "Camera"
		racine.add_child(_cam)
	if not fixe:
		var a := axes_vue(camera3d.oeil, camera3d.cible)
		_cam.transform = Transform3D(Basis(Vector3(a[0][0], a[0][1], a[0][2]), Vector3(a[1][0], a[1][1], a[1][2]), Vector3(a[2][0], a[2][1], a[2][2])), Vector3(camera3d.oeil[0], camera3d.oeil[1], camera3d.oeil[2]))
		_cam.fov = camera3d.champ
		_cam.near = 0.1
		_cam.far = 1000.0
	if _cam.is_inside_tree() and not _cam.current:
		_cam.make_current()


# ─── Le doigt dans une scène 3d ──────────────────────────────────────────

func evenement(e: InputEvent) -> bool:
	if capturer and e is InputEventMouseButton and e.pressed and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	if e is InputEventKey and e.pressed and e.keycode == KEY_ESCAPE and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	return super(e)

## Le rayon de l'œil vers un point touché (coordonnées de la scène à l'écran) : son départ et sa direction.
func _rayon(p: Vector2):
	if vue_projection.is_empty():
		return null
	var inv := _inverser(vue_projection)
	var ndc := [(float(p.x) / largeur) * 2.0 - 1.0, 1.0 - (float(p.y) / hauteur) * 2.0]
	var ouvrir := func(z: float) -> Array:
		var v := []
		for l in 4:
			v.append(inv[l] * ndc[0] + inv[4 + l] * ndc[1] + inv[8 + l] * z + inv[12 + l])
		return [v[0] / v[3], v[1] / v[3], v[2] / v[3]]
	var a: Array = ouvrir.call(-1.0)
	var b: Array = ouvrir.call(1.0)
	return {"o": a, "d": _unite(_sous(b, a))}

static func _touche(r, b) -> bool:
	if r == null or b == null:
		return false
	if b.has("r"):
		var oc := _sous(r.o, b.c)
		var p := _point(oc, r.d)
		var q := _point(oc, oc) - float(b.r) * float(b.r)
		return p * p - q >= 0.0 and (-p + sqrt(maxf(0.0, p * p - q))) >= 0.0
	var tmin := -INF
	var tmax := INF
	for k in 3:
		var lo: float = b.c[k] - b.d[k]
		var hi: float = b.c[k] + b.d[k]
		if absf(r.d[k]) < 1e-9:
			if r.o[k] < lo or r.o[k] > hi:
				return false
			continue
		var t1: float = (lo - r.o[k]) / r.d[k]
		var t2: float = (hi - r.o[k]) / r.d[k]
		if t1 > t2:
			var t := t1
			t1 = t2
			t2 = t
		tmin = maxf(tmin, t1)
		tmax = minf(tmax, t2)
	return tmax >= maxf(tmin, 0.0)

## « si l'utilisateur touche voiture » : un doigt posé sur la scène, dont le rayon rencontre la fiche.
func objet_touche(fiche) -> bool:
	var b = boite3d(fiche)
	for id in _poses:
		if _touche(_rayon(_poses[id]), b):
			return true
	return false


# ─── Les formes ──────────────────────────────────────────────────────────

const NOMS_3D := {"cube": "Cube", "sphere": "Sphere", "plan": "Plan", "modele": "Modele", "vehicule": "Vehicule", "modeles": "Modeles", "lumiere": "Lumiere", "projecteur": "Projecteur", "panneau": "Panneau", "terrain": "Terrain", "eau": "Eau", "reflets": "Reflets", "natif": "Natif"}
const SINGULIERES := ["vue", "poursuite", "soleil", "ambiante", "ciel", "brouillard", "miseAuPoint"]

## Accorde les nœuds de la scène avec les formes que le jeu vient de dessiner.
func accorder(liste: Array) -> void:
	derniere_image = liste
	# Les zones et les morceaux : les formes actives sont celles de la scène et des zones chargées.
	var actives := _evaluer_zones(liste)
	if sequence != null:
		actives = sequence.appliquer(actives)
	var materiaux_changes := _materiaux_ont_change()
	# La physique : chaque forme solide retrouve son corps, ou en crée un.
	if monde != null:
		monde.synchroniser(actives)
		monde.apres_le_dessin()
	_lire_les_sons(liste, actives)
	var cam = null
	var soleil = null
	var ambiante = null
	var ciel = null
	var brouillard = null
	var mise_au_point = null
	var lumieres := 0
	var vues := {}
	for f in actives:
		if f.get("decor", false):
			if f.forme == "lumiere":
				lumieres += 1
			continue
		match f.forme:
			"vue", "poursuite":
				cam = f
			"soleil":
				if soleil == null:
					soleil = f
			"ambiante":
				if ambiante == null:
					ambiante = f
			"ciel":
				if ciel == null:
					ciel = f
			"brouillard":
				if brouillard == null:
					brouillard = f
			"miseAuPoint":
				mise_au_point = f
			"lumiere", "projecteur", "panneau":
				lumieres += 1
				vues[f.cle] = true
			"personnage", "son", "acoustique", "navigation", "zone", "fin_zone", "morceau", "dessus":
				pass
			"terrain":
				vues[f.cle] = true
				_placements_terrains[f.get("fichier", "")] = {"chemin": f.get("terrain", ""), "ox": _nb(f.get("x")), "oy": _nb(f.get("y")), "oz": _nb(f.get("z")), "largeur": maxf(0.1, _nb(f.get("largeur"), 100.0)), "profondeur": maxf(0.1, _nb(f.get("profondeur"), 100.0)), "hauteur": maxf(0.01, _nb(f.get("hauteur"), 20.0))}
			_:
				vues[f.cle] = true
	_ciel_vu = ciel
	camera3d = _camera_3d(cam)
	_camera_calculee = true
	vue_projection = _multiplier(_perspective(camera3d.champ, largeur / hauteur, 0.1, 1000.0), _vue(camera3d.oeil, camera3d.cible))
	_placer_camera_3d(cam != null and cam.get("fixe", false))
	_accorder_soleil(soleil, lumieres)
	_accorder_environnement(ambiante, ciel, brouillard)
	_poser_lampes(actives)
	_accorder_realiste(mise_au_point)
	for cle in _noeuds.keys():
		if not vues.has(cle):
			_retirer(cle)
	var rang := 0
	var allumees := 0
	ordre_du_dessin = []
	for f in actives:
		if SINGULIERES.has(f.forme) or SANS_NOEUD.has(f.forme):
			continue
		if f.get("decor", false):
			# Une forme d'un décor ou d'un morceau : son nœud est dans la scène du décor ; il compte parmi les lumières.
			var dn: Node3D = f.noeud
			if f.forme == "lumiere":
				allumees += 1
				dn.visible = allumees <= LUMIERES_MAX
				if not dn.visible:
					continue
			elif materiaux_changes:
				_matieres_du_decor(dn, f)
			ordre_du_dessin.append(dn)
			continue
		var n = _noeuds.get(f.cle)
		if f.get("fixe", false):
			if n != null:
				if n.get_index() != rang:
					formes.move_child(n, rang)
				rang += 1
				if f.forme == "lumiere":
					allumees += 1
					n.visible = allumees <= LUMIERES_MAX
				elif f.forme == "terrain":
					# Le terrain écrit dans principale.tscn garde sa place ; sa matière suit les matériaux de la page.
					n.reglages = _reglages_terrain(f)
				elif f.forme == "natif":
					# Une scène jointe écrite dans principale.tscn garde sa place ; elle reçoit ses réglages.
					_natif_reglages(n, f)
				if not (n is Node3D) or n.visible:
					ordre_du_dessin.append(n)
			continue
		if n != null and n.get_meta("forme") != f.forme:
			_retirer(f.cle)
			n = null
		if n == null:
			n = _creer(f)
			formes.add_child(n)
			_noeuds[f.cle] = n
		if n.get_index() != rang:
			formes.move_child(n, rang)
		rang += 1
		if f.forme == "lumiere":
			allumees += 1
			n.visible = allumees <= LUMIERES_MAX
			if not n.visible:
				continue
		ordre_du_dessin.append(n)
		_mettre_a_jour(n, f)

func _retirer(cle) -> void:
	var n: Node = _noeuds[cle]
	_noeuds.erase(cle)
	formes.remove_child(n)
	n.queue_free()

func _creer(f: Dictionary) -> Node:
	var n: Node
	match f.forme:
		"cube", "sphere", "plan":
			var m := MeshInstance3D.new()
			m.mesh = _maillage(f.forme)
			n = m
		"lumiere":
			var o := OmniLight3D.new()
			o.omni_attenuation = 2.0
			o.shadow_enabled = false
			n = o
		"projecteur":
			var sp := SpotLight3D.new()
			sp.spot_attenuation = 2.0
			sp.spot_angle_attenuation = 1.0
			n = sp
		"panneau":
			var pn := SpotLight3D.new()
			pn.spot_attenuation = 2.0
			pn.spot_angle_attenuation = 0.5
			pn.spot_angle = 80.0
			n = pn
		"modeles":
			n = Node3D.new()
		"terrain":
			var t := MeshInstance3D.new()
			t.set_script(load("res://humalis_terrain.gd"))
			n = t
		"eau":
			# L'eau du moteur : une grille de 96 × 96 cases (ses sommets suivent les vagues), sur le nuanceur de l'eau.
			var e := MeshInstance3D.new()
			var grille := PlaneMesh.new()
			grille.size = Vector2(1, 1)
			grille.subdivide_width = CASES_EAU - 1
			grille.subdivide_depth = CASES_EAU - 1
			e.mesh = grille
			var m := ShaderMaterial.new()
			m.shader = load("res://humalis_eau.gdshader")
			e.material_override = m
			e.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			n = e
		"reflets":
			# Un lieu de reflets : une sonde de reflets de Godot (sa boîte), photographiée une fois.
			var r := ReflectionProbe.new()
			r.update_mode = ReflectionProbe.UPDATE_ONCE
			r.box_projection = true
			# Dans sa boîte, la lumière ambiante reste celle de la scène (comme le moteur) : la sonde ne donne que les reflets.
			r.ambient_mode = ReflectionProbe.AMBIENT_DISABLED
			r.enable_shadows = true
			n = r
		"natif":
			n = _natif(f)
		_:
			n = Node3D.new()
	n.name = "%s_%s" % [f.get("nom", NOMS_3D.get(f.forme, "Forme")), String(f.cle).replace("/", "_")]
	n.set_meta("forme", f.forme)
	n.set_meta("cle", f.cle)
	return n

func _mettre_a_jour(n: Node, f: Dictionary) -> void:
	match f.forme:
		"cube", "sphere", "plan":
			_primitive(n, f)
		"modele", "vehicule":
			_modele(n, f)
		"modeles":
			_instances(n, f)
		"lumiere":
			_lumiere(n, f)
		"projecteur":
			_projecteur(n, f)
		"panneau":
			_panneau(n, f)
		"terrain":
			_terrain(n, f)
		"eau":
			_eau(n, f)
		"reflets":
			_reflets(n, f)
		"natif":
			(n as Node3D).position = Vector3(_nb(f.get("x")), _nb(f.get("y")), _nb(f.get("z")))
			_natif_reglages(n, f)

## Un composant écrit à la main pour Godot (« utiliser composant "Ocean" … sur godot "./ocean.gd" ») : la scène jointe
## instanciée, ou le script joint créé. Ce qui n'est pas un nœud 3d est dit à la console et remplacé par un Node3D vide.
func _natif(f: Dictionary) -> Node3D:
	var joint = load(f.natif)
	var n = null
	if joint is PackedScene:
		n = joint.instantiate()
	elif joint is Script and joint.can_instantiate():
		n = joint.new()
	if n is Node3D:
		return n
	push_error("Humalis : le composant « %s » (%s) doit être un nœud 3d : extends Node3D, MeshInstance3D…" % [f.get("nom", ""), f.natif])
	if n is Object and not (n is RefCounted):
		n.free()
	return Node3D.new()

## Les réglages d'un composant joint (« avec hauteur des vagues 0,5 ») : la propriété du même nom (hauteurVagues), ou
## son nom en snake_case (hauteur_vagues), quand le nœud l'a ; donnés seulement quand ils changent.
func _natif_reglages(n: Node, f: Dictionary) -> void:
	var reglages: Dictionary = f.get("reglages", {})
	if n.get_meta("reglages", {}) == reglages and n.has_meta("reglages"):
		return
	n.set_meta("reglages", reglages.duplicate())
	for nom in reglages:
		var propriete := String(nom)
		if not (propriete in n):
			propriete = propriete.to_snake_case()
		if propriete in n:
			n.set(propriete, reglages[nom])

func _maillage(genre: String) -> Mesh:
	if _maillages.has(genre):
		return _maillages[genre]
	var m: Mesh
	match genre:
		"cube":
			m = BoxMesh.new()
		"sphere":
			var s := SphereMesh.new()
			s.radius = 1.0
			s.height = 2.0
			m = s
		_:
			m = PlaneMesh.new()
			(m as PlaneMesh).size = Vector2(1, 1)
	_maillages[genre] = m
	return m

## La rotation d'une forme (un quaternion) : celle de son corps quand il bouge, sinon l'écrite (en degrés).
func _rotation(f: Dictionary) -> Array:
	if f.get("ph") == "mobile" and monde != null:
		var q = monde.orientation(f)
		if q != null:
			return q
	return quaternion_de(_nb(f.get("rx")), _nb(f.get("ry")), _nb(f.get("rz")))

func _primitive(n: MeshInstance3D, f: Dictionary) -> void:
	var e := _nb(f.get("echelle"), 1.0)
	var taille: Array
	if f.forme == "sphere":
		taille = [_nb(f.get("rayon"), 1.0), _nb(f.get("rayon"), 1.0), _nb(f.get("rayon"), 1.0)]
	else:
		taille = [_nb(f.get("largeur"), 1.0), 1.0 if f.forme == "plan" else _nb(f.get("hauteur"), 1.0), _nb(f.get("profondeur"), 1.0)]
	n.transform = trs([_nb(f.get("x")), _nb(f.get("y")), _nb(f.get("z"))], _rotation(f), [taille[0] * e, taille[1] * e, taille[2] * e])
	var mat = materiaux.get(f.materiau) if f.get("materiau") != null else null
	var matiere := _matiere(mat, f.get("couleur"), f.forme == "cube", f.get("sans_ombre", false))
	if n.material_override != matiere:
		n.material_override = matiere
	var transparente: bool = matiere.get_meta("transparente", false)
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if f.get("sans_ombre", false) or transparente else GeometryInstance3D.SHADOW_CASTING_SETTING_ON

## Les nuanceurs de l'éclairage du moteur de Humalis : opaque (et découpe), et mêlé (transparence).
func _nuanceur(melange: bool) -> Shader:
	if _nuanceur_opaque == null:
		_nuanceur_opaque = load("res://humalis_eclairage.gdshader")
		_nuanceur_melange = load("res://humalis_eclairage_melange.gdshader")
	return _nuanceur_melange if melange else _nuanceur_opaque

## La matière d'un matériau de la page (ou d'une couleur), sur le nuanceur de l'éclairage du moteur de Humalis ;
## partagée par les formes qui ont les mêmes réglages.
func _matiere(mat, couleur, cube: bool, sans_ombre: bool) -> ShaderMaterial:
	var cle := var_to_str([mat, couleur if mat == null else null, cube and mat != null and mat.get("texture") != null, sans_ombre])
	if _matieres.has(cle):
		return _matieres[cle]
	var lin := _lineaire(mat.get("couleur") if mat != null else couleur, [0.8, 0.8, 0.8])
	var alpha := 1.0
	var transparente := false
	var m := ShaderMaterial.new()
	var metal := 0.0
	var rugosite := 0.5
	var uv := Vector2.ONE
	if mat != null:
		metal = _nb(mat.get("metal"), 0.0)
		rugosite = _nb(mat.get("rugosite"), 0.5) if mat.get("rugosite") != null else (1.0 if mat.get("carte_rugosite") != null else 0.5)
		var repetition := _nb(mat.get("repetition"), 1.0) if mat.get("repetition") != null else 1.0
		uv = Vector2(repetition, repetition)
		if mat.get("texture") != null:
			m.set_shader_parameter("image", _texture(mat.texture))
			# Une BoxMesh range ses six faces sur une image de 3 par 2 : chaque face montre l'image entière, comme sur le web.
			if cube:
				uv = Vector2(repetition * 3.0, repetition * 2.0)
		if mat.get("relief") != null:
			m.set_shader_parameter("relief", _texture(mat.relief))
			m.set_shader_parameter("relief_actif", true)
		if mat.get("carte_rugosite") != null:
			m.set_shader_parameter("carte_rugosite", _texture(mat.carte_rugosite))
		if mat.get("lueur") != null:
			var force := maxf(0.0, _nb(mat.get("lueur"), 0.0))
			var l: Array = _lineaire(mat.get("couleur_lueur"), lin) if mat.get("couleur_lueur") != null else lin
			m.set_shader_parameter("matiere_lueur", Vector3(l[0] * force, l[1] * force, l[2] * force))
		if mat.get("transparence") != null:
			alpha = 1.0 - clampf(_nb(mat.get("transparence"), 0.0), 0.0, 1.0)
			transparente = true
			m.set_shader_parameter("mode_alpha", 2)
		elif mat.get("decoupe", false):
			m.set_shader_parameter("mode_alpha", 1)
			m.set_shader_parameter("seuil_decoupe", 0.5)
	m.shader = _nuanceur(transparente)
	m.set_shader_parameter("matiere_couleur", Vector4(lin[0], lin[1], lin[2], alpha))
	m.set_shader_parameter("matiere_metal", clampf(metal, 0.0, 1.0))
	m.set_shader_parameter("matiere_rugosite", clampf(rugosite, 0.0, 1.0))
	m.set_shader_parameter("uv_echelle", uv)
	if sans_ombre:
		m.set_shader_parameter("recoit_ombre", false)
	m.set_meta("transparente", transparente)
	_matieres[cle] = m
	return m

## La matière d'un modèle glTF (importée par Godot en StandardMaterial3D), reprise sur le nuanceur du moteur de Humalis :
## mêmes couleurs (linéaires), mêmes images, même métal et même rugosité, relief, lueur, occlusion, découpe, mélange.
## Le feuillage : la boîte du modèle et la place du maillage dans le modèle, pour plier au vent comme le moteur.
func convertir_matiere(source: Material, feuillage = null, place := Transform3D.IDENTITY, placements = null) -> Material:
	var cle := [source, feuillage, null]
	if feuillage != null:
		cle[2] = place
	if _converties.has(cle):
		return _converties[cle]
	var m := ShaderMaterial.new()
	var transparente := false
	if source is BaseMaterial3D:
		var b: BaseMaterial3D = source
		var c := b.albedo_color.srgb_to_linear()
		transparente = b.transparency == BaseMaterial3D.TRANSPARENCY_ALPHA or b.transparency == BaseMaterial3D.TRANSPARENCY_ALPHA_DEPTH_PRE_PASS
		m.set_shader_parameter("matiere_couleur", Vector4(c.r, c.g, c.b, b.albedo_color.a))
		if b.albedo_texture != null:
			m.set_shader_parameter("image", b.albedo_texture)
		m.set_shader_parameter("matiere_metal", b.metallic)
		m.set_shader_parameter("matiere_rugosite", b.roughness)
		var carte: Texture2D = b.roughness_texture if b.roughness_texture != null else b.metallic_texture
		if carte != null:
			m.set_shader_parameter("carte_rugosite", carte)
		if b.normal_enabled and b.normal_texture != null:
			m.set_shader_parameter("relief", b.normal_texture)
			m.set_shader_parameter("relief_actif", true)
		if b.emission_enabled:
			var e := b.emission.srgb_to_linear()
			var f := b.emission_energy_multiplier
			m.set_shader_parameter("matiere_lueur", Vector3(e.r * f, e.g * f, e.b * f))
			if b.emission_texture != null:
				m.set_shader_parameter("image_lueur", b.emission_texture)
				m.set_shader_parameter("lueur_image", true)
		if b.ao_enabled and b.ao_texture != null:
			m.set_shader_parameter("occlusion", b.ao_texture)
			m.set_shader_parameter("force_occlusion", 1.0)
		# Le placement des textures : celui du glTF (relu par Humalis), sinon celui que Godot a gardé.
		var placement = placements.get(b.resource_name) if typeof(placements) == TYPE_DICTIONARY else null
		if placement == null:
			m.set_shader_parameter("uv_echelle", Vector2(b.uv1_scale.x, b.uv1_scale.y))
			m.set_shader_parameter("uv_decalage", Vector2(b.uv1_offset.x, b.uv1_offset.y))
			m.set_shader_parameter("uv2_occlusion", b.ao_on_uv2)
			m.set_shader_parameter("uv2_lueur", b.emission_on_uv2)
		else:
			var transformations: Dictionary = placement.get("transformations", {})
			for nom in transformations:
				var t: Array = transformations[nom]
				m.set_shader_parameter("uv_%s_a" % EMPLACEMENTS[nom], Vector3(t[0], t[1], t[2]))
				m.set_shader_parameter("uv_%s_b" % EMPLACEMENTS[nom], Vector3(t[3], t[4], t[5]))
			for nom in placement.get("uv2", []):
				m.set_shader_parameter("uv2_%s" % EMPLACEMENTS[nom], true)
		if transparente:
			m.set_shader_parameter("mode_alpha", 2)
		elif b.transparency == BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR:
			m.set_shader_parameter("mode_alpha", 1)
			m.set_shader_parameter("seuil_decoupe", b.alpha_scissor_threshold)
	else:
		# Un maillage sans matière : celle du glTF par défaut (blanc, métal 1, rugosité 1).
		m.set_shader_parameter("matiere_couleur", Vector4(1.0, 1.0, 1.0, 1.0))
		m.set_shader_parameter("matiere_metal", 1.0)
		m.set_shader_parameter("matiere_rugosite", 1.0)
	if feuillage != null:
		m.set_shader_parameter("feuillage", true)
		m.set_shader_parameter("boite_feuillage", feuillage)
		m.set_shader_parameter("place_dans_modele", Projection(place))
	m.shader = _nuanceur(transparente)
	_converties[cle] = m
	return m

## Les textures placées des modèles (modeles/placements.json, écrit par Humalis) : par modèle, puis par matériau.
const EMPLACEMENTS := {"texture": "image", "relief": "relief", "carteRugosite": "carte", "textureLueur": "lueur", "occlusion": "occlusion"}
var _placements = null

func placements_de(chemin: String):
	if _placements == null:
		_placements = {}
		if FileAccess.file_exists("res://modeles/placements.json"):
			var lu = JSON.parse_string(FileAccess.get_file_as_string("res://modeles/placements.json"))
			if typeof(lu) == TYPE_DICTIONARY:
				_placements = lu
	return _placements.get(chemin)

## Les matières d'un modèle posé (ses MeshInstance3D), reprises sur le nuanceur du moteur de Humalis.
func convertir_modele(racine_modele: Node, feuillage := false) -> void:
	var boite = null
	if feuillage:
		boite = _boite_y(racine_modele)
	var placements = placements_de(racine_modele.scene_file_path)
	var parcourir := func(noeud: Node, place: Transform3D, soi: Callable) -> void:
		for c in noeud.get_children():
			var ici: Transform3D = place * c.transform if c is Node3D else place
			if c is MeshInstance3D and c.mesh != null:
				for i in c.mesh.get_surface_count():
					c.set_surface_override_material(i, convertir_matiere(c.get_active_material(i), boite, ici, placements))
			soi.call(c, ici, soi)
	parcourir.call(racine_modele, Transform3D.IDENTITY, parcourir)

## La boîte d'un modèle en y (son bas, son haut, dans le modèle) : ce qui plie au vent, du pied à la cime.
static func _boite_y(racine_modele: Node) -> Vector2:
	var bornes := [INF, -INF]
	var parcourir := func(noeud: Node, place: Transform3D, soi: Callable) -> void:
		for c in noeud.get_children():
			var ici: Transform3D = place * c.transform if c is Node3D else place
			if c is MeshInstance3D and c.mesh != null:
				var b: AABB = ici * c.mesh.get_aabb()
				bornes[0] = minf(bornes[0], b.position.y)
				bornes[1] = maxf(bornes[1], b.end.y)
			soi.call(c, ici, soi)
	parcourir.call(racine_modele, Transform3D.IDENTITY, parcourir)
	return Vector2(0.0, 1.0) if bornes[0] > bornes[1] else Vector2(bornes[0], bornes[1])

func _scene_modele(chemin: String):
	if _scenes_modeles.has(chemin):
		return _scenes_modeles[chemin]
	var s = null
	if (chemin.get_extension().to_lower() in ["glb", "gltf"]) and ResourceLoader.exists(chemin):
		var charge = load(chemin)
		s = charge if charge is PackedScene else null
	else:
		_dire_une_fois("le modèle « %s » est introuvable (ouvrez le projet une fois dans l'éditeur de Godot, ou lancez godot --headless --import, pour l'importer)." % chemin.trim_prefix("res://"))
	_scenes_modeles[chemin] = s
	return s

static func _lecteur(n: Node) -> AnimationPlayer:
	for c in n.get_children():
		if c is AnimationPlayer:
			return c
		var trouve := _lecteur(c)
		if trouve != null:
			return trouve
	return null

static func _sans_ombre(n: Node, sans: bool) -> void:
	if n is GeometryInstance3D:
		n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if sans else GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	for c in n.get_children():
		_sans_ombre(c, sans)

## Un modèle glTF (ou un véhicule, dessiné par son modèle) : la scène du .glb, placée et tournée, et son animation.
func _modele(n: Node3D, f: Dictionary) -> void:
	var e := _nb(f.get("echelle"), 1.0)
	n.transform = trs([_nb(f.get("x")), _nb(f.get("y")), _nb(f.get("z"))], _rotation(f), [e, e, e])
	if n.get_child_count() == 0:
		if not _poser_scene(n, f.modele, "Scene", f):
			return
		if f.get("lointain") != null:
			_poser_scene(n, f.lointain, "Lointain", f)
	# Le modèle lointain (« modele lointain … apres … metres »), choisi comme le moteur de Humalis : la distance de
	# l'œil à la place du modèle, avec 5 % de marge.
	var proche: Node3D = n.get_node_or_null("Scene")
	var lointain: Node3D = n.get_node_or_null("Lointain")
	if lointain != null and proche != null:
		var seuil := maxf(0.0, _nb(f.get("apres"), 0.0))
		var d := _hypot(_nb(f.get("x")) - camera3d.oeil[0], _nb(f.get("y")) - camera3d.oeil[1], _nb(f.get("z")) - camera3d.oeil[2])
		var loin := choisir_lod(d, seuil, n.get_meta("lod") if n.has_meta("lod") else null)
		n.set_meta("lod", loin)
		proche.visible = not loin
		lointain.visible = loin
	for c in n.get_children():
		_animer(_lecteur(c), f)

## La scène d'un .glb posée sous un modèle, ses matières reprises sur le nuanceur du moteur ; false si elle manque.
func _poser_scene(n: Node3D, chemin: String, nom: String, f: Dictionary) -> bool:
	var s = _scene_modele(chemin)
	if s == null:
		return false
	var modele: Node = s.instantiate()
	modele.name = nom
	n.add_child(modele)
	convertir_modele(modele, f.get("feuillage", false))
	_sans_ombre(modele, f.get("sans_ombre", false))
	var neuf := _lecteur(modele)
	if neuf != null:
		# Les animations avancent avec les pas de la scène, 60 par seconde.
		neuf.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_PHYSICS
	return true

## L'animation demandée d'un modèle (en boucle, ou une fois), sa vitesse et son fondu.
func _animer(lecteur: AnimationPlayer, f: Dictionary) -> void:
	if lecteur == null:
		return
	var nom = f.get("animation")
	var voulue := "" if nom == null else H.en_texte(nom)
	if voulue == "":
		if lecteur.is_playing():
			lecteur.stop()
		return
	if not lecteur.has_animation(voulue):
		_dire_une_fois("le modèle « %s » n’a pas d’animation « %s ». Animations : %s." % [String(f.modele).trim_prefix("res://modeles/"), voulue, ", ".join(lecteur.get_animation_list())])
		return
	var animation := lecteur.get_animation(voulue)
	var boucle := Animation.LOOP_NONE if f.get("sans_boucle", false) else Animation.LOOP_LINEAR
	if animation.loop_mode != boucle:
		animation.loop_mode = boucle
	lecteur.speed_scale = _nb(f.get("vitesse"), 1.0) if f.get("vitesse") != null and _nb(f.get("vitesse"), 1.0) > 0.0 else 1.0
	if lecteur.current_animation != voulue or not lecteur.is_playing():
		var fondu := maxf(0.0, _nb(f.get("fondu"), 0.0)) if f.get("fondu") != null else 0.0
		lecteur.play(voulue, fondu if lecteur.current_animation != "" else 0.0)
		lecteur.seek(0.0, true)

## « modeles "arbre.glb" selon arbres » : chaque maillage du modèle devient un MultiMeshInstance3D, une instance par fiche.
## Comme le moteur de Humalis : une instance plus loin que la portée (300 m sans réglage) n'est pas dessinée, et au-delà de
## « modele lointain … apres … metres », elle prend le modèle lointain (avec 5 % de marge pour ne pas battre).
func _instances(n: Node3D, f: Dictionary) -> void:
	var fiches = f.get("selon")
	var liste: Array = fiches if typeof(fiches) == TYPE_ARRAY else []
	var feuillage: bool = f.get("feuillage", false)
	var proche = _maillages_du_modele(f.modele, feuillage)
	if proche == null:
		return
	var lointain = _maillages_du_modele(f.lointain, feuillage) if f.get("lointain") != null else null
	if n.get_child_count() == 0:
		for groupe in [proche.maillages, lointain.maillages if lointain != null else []]:
			for m in groupe:
				var mmi := MultiMeshInstance3D.new()
				var mm := MultiMesh.new()
				mm.transform_format = MultiMesh.TRANSFORM_3D
				mm.mesh = m.maillage
				mmi.multimesh = mm
				mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if f.get("sans_ombre", false) else GeometryInstance3D.SHADOW_CASTING_SETTING_ON
				n.add_child(mmi)
	# La transformation de chaque instance, comme le moteur de Humalis l'écrit ; gardée aussi sur le nœud.
	var places := []
	for it in liste:
		var d: Dictionary = it if typeof(it) == TYPE_DICTIONARY else {}
		var ry := _nb(d.get("ry"), 0.0) if d.get("ry") != null else _nb(d.get("rotation"), 0.0)
		places.append(trs_instance(_nb(d.get("x")), _nb(d.get("y")), _nb(d.get("z")), _nb(d.get("rx")), ry, _nb(d.get("rz")), _nb(d.get("echelle"), 1.0)))
	n.set_meta("instances", places)
	# La portée et le modèle lointain : la sphère du modèle proche autour de chaque instance, vue de l'œil.
	var portee := maxf(0.1, _nb(f.get("portee"), PORTEE_INSTANCES_DEFAUT)) if f.get("portee") != null else PORTEE_INSTANCES_DEFAUT
	var seuil := maxf(0.0, _nb(f.get("apres"), 0.0)) if lointain != null and f.get("apres") != null else 0.0
	var etats: Dictionary = n.get_meta("lods", {})
	var pres := []
	var loin := []
	var oeil := Vector3(camera3d.oeil[0], camera3d.oeil[1], camera3d.oeil[2])
	for i in places.size():
		var t: Transform3D = places[i]
		var centre: Vector3 = t * proche.centre
		var r: float = proche.rayon * absf(_nb(liste[i].get("echelle") if typeof(liste[i]) == TYPE_DICTIONARY else null, 1.0))
		var distance := _hypot(centre.x - oeil.x, centre.y - oeil.y, centre.z - oeil.z)
		if distance - r > portee:
			continue
		var est_loin := false
		if seuil > 0.0:
			est_loin = choisir_lod(distance, seuil, etats.get(i))
			etats[i] = est_loin
		if est_loin:
			loin.append(t)
		else:
			pres.append(t)
	n.set_meta("lods", etats)
	var k := 0
	for groupe in [[proche.maillages, pres], [lointain.maillages if lointain != null else [], loin]]:
		for m in groupe[0]:
			var mm: MultiMesh = (n.get_child(k) as MultiMeshInstance3D).multimesh
			k += 1
			var choisies: Array = groupe[1]
			if mm.instance_count != choisies.size():
				mm.instance_count = choisies.size()
			for i in choisies.size():
				mm.set_instance_transform(i, choisies[i] * m.place)

## Le choix du modèle lointain (choisirLod du moteur de Humalis) : au-delà du seuil, avec 5 % de marge dans chaque sens.
static func choisir_lod(distance: float, seuil: float, etait_lointain) -> bool:
	if not (seuil > 0.0):
		return false
	if etait_lointain == null:
		return distance > seuil
	var marge := seuil * MARGE_LOD
	return distance >= seuil - marge if etait_lointain else distance > seuil + marge

## Les maillages d'un modèle et leur place dans le modèle, lus une fois dans sa scène, avec leurs matières reprises sur
## le nuanceur du moteur de Humalis ; la sphère qui l'englobe (sphereBoiteModele du moteur).
func _maillages_du_modele(chemin: String, feuillage := false):
	var cle := chemin + ("#feuillage" if feuillage else "")
	if _gabarits.has(cle):
		return _gabarits[cle]
	var s = _scene_modele(chemin)
	if s == null:
		return null
	var gabarit: Node = s.instantiate()
	var boite = null
	if feuillage:
		boite = _boite_y(gabarit)
	var trouves := []
	var boites := []
	var parcourir := func(noeud: Node, place: Transform3D, soi: Callable) -> void:
		for c in noeud.get_children():
			var ici: Transform3D = place * c.transform if c is Node3D else place
			if c is MeshInstance3D and c.mesh != null:
				var copie: Mesh = c.mesh.duplicate()
				for i in copie.get_surface_count():
					copie.surface_set_material(i, convertir_matiere(c.get_active_material(i), boite, ici, placements_de(chemin)))
				trouves.append({"maillage": copie, "place": ici})
				boites.append(ici * c.mesh.get_aabb())
			soi.call(c, ici, soi)
	parcourir.call(gabarit, Transform3D.IDENTITY, parcourir)
	gabarit.free()
	var mn := Vector3(-0.5, 0.0, -0.5)
	var mx := Vector3(0.5, 1.0, 0.5)
	if not boites.is_empty():
		var englobe: AABB = boites[0]
		for b in boites:
			englobe = englobe.merge(b)
		mn = englobe.position
		mx = englobe.end
	var r := maxf(0.25, _hypot(mx.x - mn.x, mx.y - mn.y, mx.z - mn.z) * 0.5)
	_gabarits[cle] = {"maillages": trouves, "centre": (mn + mx) * 0.5, "rayon": r}
	return _gabarits[cle]

func _lumiere(n: OmniLight3D, f: Dictionary) -> void:
	n.transform = Transform3D(Basis.IDENTITY, Vector3(_nb(f.get("x")), _nb(f.get("y")), _nb(f.get("z"))))
	n.light_color = couleur_godot(_lineaire(f.get("couleur"), [1.0, 1.0, 1.0]))
	n.light_energy = maxf(0.0, _nb(f.get("intensite"), 10.0)) * PAR_PI
	n.omni_range = maxf(0.01, _nb(f.get("portee"), 10.0))

func _projecteur(n: SpotLight3D, f: Dictionary) -> void:
	var pos := [_nb(f.get("x")), _nb(f.get("y")), _nb(f.get("z"))]
	var cible := [_nb(f.get("cx")), _nb(f.get("cy")), _nb(f.get("cz"))]
	var a := axes_vue(pos, cible)
	n.transform = Transform3D(Basis(Vector3(a[0][0], a[0][1], a[0][2]), Vector3(a[1][0], a[1][1], a[1][2]), Vector3(a[2][0], a[2][1], a[2][2])), Vector3(pos[0], pos[1], pos[2]))
	n.light_color = couleur_godot(_lineaire(f.get("couleur"), [1.0, 1.0, 1.0]))
	n.light_energy = maxf(0.0, _nb(f.get("intensite"), 10.0)) * PAR_PI
	n.spot_range = maxf(0.01, _nb(f.get("portee"), 15.0))
	n.spot_angle = clampf(_nb(f.get("angle"), 45.0), 5.0, 170.0) * 0.5
	n.shadow_enabled = bool(f.get("ombres", false))

func _panneau(n: SpotLight3D, f: Dictionary) -> void:
	var pos := [_nb(f.get("x")), _nb(f.get("y")), _nb(f.get("z"))]
	var cible := [_nb(f.get("cx")), _nb(f.get("cy")), _nb(f.get("cz"))]
	var a := axes_vue(pos, cible)
	n.transform = Transform3D(Basis(Vector3(a[0][0], a[0][1], a[0][2]), Vector3(a[1][0], a[1][1], a[1][2]), Vector3(a[2][0], a[2][1], a[2][2])), Vector3(pos[0], pos[1], pos[2]))
	n.light_color = couleur_godot(_lineaire(f.get("couleur"), [1.0, 1.0, 1.0]))
	n.light_energy = maxf(0.0, _nb(f.get("intensite"), 8.0)) * PAR_PI
	n.spot_range = maxf(0.01, _nb(f.get("portee"), 15.0))
	n.spot_angle = 80.0
	n.light_size = maxf(0.05, minf(_nb(f.get("largeur"), 2.0), _nb(f.get("hauteur"), 1.0)) * 0.5)
	n.shadow_enabled = bool(f.get("ombres", false))


# ─── L'eau et les lieux de reflets ────────────────────────────

## « eau a x, y, z de l par p avec vagues 0,3 » : sa place, sa taille, ses vagues (× (0,5 + force) au vent, tournées
## dans le sens du vent), sa couleur ; le soleil et la lumière ambiante de la scène, comme le moteur de Humalis.
func _eau(n: MeshInstance3D, f: Dictionary) -> void:
	n.transform = Transform3D(Basis.from_scale(Vector3(maxf(0.01, _nb(f.get("largeur"), 10.0)), 1.0, maxf(0.01, _nb(f.get("profondeur"), 10.0)))), Vector3(_nb(f.get("x")), _nb(f.get("y")), _nb(f.get("z"))))
	var m: ShaderMaterial = n.material_override
	var force := clampf(_nb(f.get("vagues"), 0.2), 0.0, 1.0) if f.get("vagues") != null else 0.2
	if vent != null:
		force *= 0.5 + float(vent.force)
		var a := H.arc_tangente2_js(float(vent.z), float(vent.x)) - H.arc_tangente2_js(0.6, 0.8)
		m.set_shader_parameter("vent_eau", Vector2(H.cosinus_js(a), H.sinus_js(a)))
	m.set_shader_parameter("force_vagues", force)
	var c := _lineaire(f.get("couleur"), [0.03, 0.16, 0.17])
	m.set_shader_parameter("couleur_eau", Vector3(c[0], c[1], c[2]))
	m.set_shader_parameter("realiste", realiste)
	m.set_shader_parameter("soleil_direction", _eclairage.direction)
	m.set_shader_parameter("soleil_eau", _eclairage.soleil)
	m.set_shader_parameter("ambiante_eau", _eclairage.ambiante)

## « reflets a x, y, z dans l par h par p metres » : une sonde de reflets de Godot, sa boîte ; photographiée une fois.
func _reflets(n: ReflectionProbe, f: Dictionary) -> void:
	var place := Vector3(_nb(f.get("x")), _nb(f.get("y")), _nb(f.get("z")))
	var taille := Vector3(maxf(0.1, _nb(f.get("largeur"), 10.0)), maxf(0.1, _nb(f.get("hauteur"), 4.0)), maxf(0.1, _nb(f.get("profondeur"), 10.0)))
	if n.position != place:
		n.position = place
	if n.size != taille:
		n.size = taille


# ─── Les terrains ─────────────────────────────────────────────

## Un terrain (humalis_terrain.gd) : son fichier converti, sa place et sa taille, la matière de ses matériaux.
func _terrain(n, f: Dictionary) -> void:
	var chemin_terrain: String = f.get("terrain", "")
	if n.fichier != chemin_terrain:
		n.fichier = chemin_terrain
	var o := Vector3(_nb(f.get("x")), _nb(f.get("y")), _nb(f.get("z")))
	if n.origine != o:
		n.origine = o
	var l := maxf(0.1, _nb(f.get("largeur"), 100.0))
	var p := maxf(0.1, _nb(f.get("profondeur"), 100.0))
	var h := maxf(0.01, _nb(f.get("hauteur"), 20.0))
	if n.largeur != l:
		n.largeur = l
	if n.profondeur != p:
		n.profondeur = p
	if n.hauteur != h:
		n.hauteur = h
	n.reglages = _reglages_terrain(f)

## La matière d'un terrain : son matériau de la page (ou sa couleur), celui de sa pente.
func _reglages_terrain(f: Dictionary) -> Dictionary:
	var r := {}
	var mat = materiaux.get(f.materiau) if f.get("materiau") != null else null
	if mat != null:
		r["materiau"] = mat
	elif f.get("couleur") != null:
		r["couleur"] = f.couleur
	var pente = materiaux.get(f.materiau_pente) if f.get("materiau_pente") != null else null
	if pente != null:
		r["pente"] = pente
	if f.get("sans_ombre", false):
		r["sans_ombre"] = true
	return r

## « hauteur du terrain "vallee.png" a x, z » : l'altitude du terrain posé (lecture bilinéaire), 0 hors du terrain.
func hauteur_terrain(fichier: String, chemin_terrain: String, x, z) -> float:
	var T = load("res://humalis_terrain.gd")
	var p = _placements_terrains.get(fichier)
	var t: Dictionary = T.lire(p.chemin if p != null else chemin_terrain)
	if t.is_empty():
		return 0.0
	if p == null:
		p = {"ox": float(t.origine[0]), "oy": float(t.origine[1]), "oz": float(t.origine[2]), "largeur": float(t.largeur), "profondeur": float(t.profondeur), "hauteur": float(t.hauteur)}
	return T.hauteur_en(t, p, _nb(x), _nb(z))


# ─── Les chemins ──────────────────────────────────────────────

## La carte navigable de la scène (clé "") ou d'un morceau : chargée une fois ; celle d'un morceau remplace les tuiles
## de la scène autour de lui.
func charger_navigation(cle: String, carte: String) -> void:
	if _cartes.get(cle) == carte:
		return
	if chemins == null:
		chemins = load("res://humalis_chemins.gd").new()
	_cartes[cle] = carte
	if not chemins.charger(cle, carte):
		_dire_une_fois("la carte navigable « %s » est introuvable : « chemin » rend une liste vide." % carte.trim_prefix("res://"))

## « chemin depuis sentinelle vers voyageur » : la liste des étapes {x, y, z}, vide sans passage.
func chemin_entre(depart, arrivee, carte := "") -> Array:
	if carte != "":
		charger_navigation("", carte)
	if chemins == null:
		return []
	return chemins.chemin(depart, arrivee)


# ─── Le son 3d ────────────────────────────────────────────────

## Les sources de ce dessin (les formes actives : une zone déchargée se tait) et l'acoustique de la scène.
func _lire_les_sons(liste: Array, actives: Array) -> void:
	_sources = []
	var rangs := {}
	for f in actives:
		if f.forme != "son" or f.get("son") == null:
			continue
		var rang: int = rangs.get(f.k, 0) + 1
		rangs[f.k] = rang
		var suivie = f.get("suit")
		var place := [_nb(suivie.get("x")), _nb(suivie.get("y")), _nb(suivie.get("z"))] if typeof(suivie) == TYPE_DICTIONARY else [_nb(f.get("x")), _nb(f.get("y")), _nb(f.get("z"))]
		_sources.append({"cle": "%s#%d" % [f.k, rang], "chemin": f.son, "x": place[0], "y": place[1], "z": place[2], "portee": f.get("portee"), "volume": f.get("volume")})
	_du_son = _du_son or not _sources.is_empty()
	_acoustique = null
	for f in liste:
		if f.forme == "acoustique":
			_acoustique = {"ambiance": f.get("ambiance"), "reverberation": f.get("reverberation"), "murs": f.get("murs", false)}
			break
	if son3d == null and (_du_son or _acoustique != null):
		son3d = load("res://humalis_son3d.gd").new(racine)

## « jouer le son "cloche.wav" depuis cloche » : un son court placé à la fiche, entendu depuis la caméra ; sans son 3d
## dans la scène, il est joué sans place (comme le moteur de Humalis).
func jouer_son_3d(chemin_son: String, volume, depuis) -> void:
	if H.e:
		return
	var b = boite3d(depuis)
	if b != null and son3d != null and son3d.auditeur != null:
		son3d.ponctuel(chemin_son, volume, b.c)
	else:
		jouer_son(chemin_son, volume)


# ─── Les zones, les morceaux et les décors ────────────────────

## « si la zone "village" est chargee ».
func zone_chargee(nom: String) -> bool:
	return zones_chargees.get(nom, false)

## Les matériaux de la page ont changé depuis le dernier dessin (les formes des décors reprennent leur matière).
func _materiaux_ont_change() -> bool:
	var t := var_to_str(materiaux)
	if t == _materiaux_vus:
		return false
	_materiaux_vus = t
	return true

## Le point qui décide du chargement des zones : la fiche suivie par la caméra, sinon l'œil de la caméra.
func _ancre_zones(liste: Array) -> Array:
	var cam = null
	for f in liste:
		if f.forme == "vue" or f.forme == "poursuite":
			cam = f
	if cam != null and cam.forme == "poursuite" and typeof(cam.get("suit")) == TYPE_DICTIONARY:
		return [_nb(cam.suit.get("x")), _nb(cam.suit.get("y")), _nb(cam.suit.get("z"))]
	if _camera_calculee:
		return camera3d.oeil
	if cam != null and cam.forme == "vue":
		return [_nb(cam.get("x")), _nb(cam.get("y"), 2.0), _nb(cam.get("z"), 8.0)]
	return [0.0, 2.0, 8.0]

## Les zones et les morceaux autour de l'ancre, comme le moteur de Humalis : une zone se charge quand l'ancre entre dans
## son rayon, et se décharge au-delà de 115 % de ce rayon ; un décor est toujours chargé. Rend les formes actives (celles
## de la scène, et celles des zones chargées à la place de leur zone), et dit à la physique les zones pas encore chargées.
func _evaluer_zones(liste: Array) -> Array:
	# La carte navigable de la scène : chargée une fois.
	for f in liste:
		if f.forme == "navigation" and f.get("carte") != null:
			charger_navigation("", f.carte)
	var a_des_zones := false
	for f in liste:
		if f.forme == "zone" or f.forme == "morceau":
			a_des_zones = true
			break
	if not a_des_zones:
		if monde != null:
			monde.zones_non_chargees = []
		return liste
	var ancre := _ancre_zones(liste)
	var actives := []
	var non_chargees := []
	var k := 0
	while k < liste.size():
		var f: Dictionary = liste[k]
		k += 1
		if f.forme != "zone" and f.forme != "morceau":
			actives.append(f)
			continue
		# Les formes d'une zone la suivent dans la liste, jusqu'à la marque de sa fin.
		var enfants := []
		if f.forme == "zone":
			while k < liste.size() and liste[k].forme != "fin_zone":
				enfants.append(liste[k])
				k += 1
			k += 1
		var nom: String = f.get("nom", "")
		var centre := [_nb(f.get("x")), _nb(f.get("y")), _nb(f.get("z"))]
		var toujours: bool = f.get("toujours", false)
		var rayon_zone := RAYON_DECOR if toujours else maxf(0.001, _nb(f.get("rayon"), 100.0))
		var distance := 0.0 if toujours else _hypot(ancre[0] - centre[0], ancre[1] - centre[1], ancre[2] - centre[2])
		var seuil := rayon_zone + rayon_zone * MARGE_DECHARGEMENT_ZONE
		var etat: String = zones_etat.get(nom, "dechargee")
		if etat == "dechargee":
			if distance <= rayon_zone:
				etat = "chargement"
		elif distance > seuil:
			etat = "dechargee"
			_liberer_zone(nom)
			if f.get("carte") != null and chemins != null:
				chemins.retirer(nom)
				_cartes.erase(nom)
			zones_chargees[nom] = false
		zones_etat[nom] = etat
		var zone := {"nom": nom, "x": centre[0], "y": centre[1], "z": centre[2], "r": rayon_zone}
		if etat == "dechargee":
			non_chargees.append(zone)
			continue
		var formes_zone = enfants
		if f.forme == "morceau":
			formes_zone = _formes_du_morceau(nom, f)
			if formes_zone == null:
				non_chargees.append(zone)
				continue
		# Godot charge les modèles d'une zone aussitôt (load) : ses formes sont prêtes.
		if etat != "chargee":
			zones_etat[nom] = "chargee"
			zones_chargees[nom] = true
			# Les tuiles de la carte navigable du morceau remplacent celles de la scène.
			if f.get("carte") != null:
				charger_navigation(nom, f.carte)
		for sub in formes_zone:
			actives.append(sub)
	if monde != null:
		monde.zones_non_chargees = non_chargees
	return actives

## Le nœud qui porte les décors et les morceaux posés.
func _noeud_des_decors() -> Node3D:
	if _decors == null:
		_decors = racine.get_node_or_null("Decors")
		if _decors == null:
			_decors = Node3D.new()
			_decors.name = "Decors"
			racine.add_child(_decors)
	return _decors

## Les formes d'un morceau posé, quand sa scène est chargée (un décor tout de suite ; un morceau en arrière-plan, sans
## arrêter le jeu) ; null tant qu'elle se charge.
func _formes_du_morceau(nom: String, f: Dictionary):
	var m = _morceaux.get(nom)
	if m != null:
		return m.formes
	var chemin_scene: String = f.get("scene", "")
	if not ResourceLoader.exists(chemin_scene):
		_dire_une_fois("le décor « %s » est introuvable." % chemin_scene.trim_prefix("res://"))
		return null
	var res = null
	if f.get("toujours", false):
		res = load(chemin_scene)
	else:
		if not _attentes.has(chemin_scene):
			ResourceLoader.load_threaded_request(chemin_scene)
			_attentes[chemin_scene] = true
		var etat := ResourceLoader.load_threaded_get_status(chemin_scene)
		if etat == ResourceLoader.THREAD_LOAD_IN_PROGRESS:
			return null
		_attentes.erase(chemin_scene)
		if etat != ResourceLoader.THREAD_LOAD_LOADED:
			_dire_une_fois("le morceau « %s » ne se charge pas (ses modèles sont-ils importés ?)." % chemin_scene.trim_prefix("res://"))
			return null
		res = ResourceLoader.load_threaded_get(chemin_scene)
	if res == null:
		_dire_une_fois("le décor « %s » ne se charge pas (ses modèles sont-ils importés ? ouvrez le projet une fois dans l'éditeur de Godot, ou lancez godot --headless --import)." % chemin_scene.trim_prefix("res://"))
		return null
	var noeud: Node3D = res.instantiate()
	_noeud_des_decors().add_child(noeud)
	var formes_m := []
	var rang := 0
	for n in noeud.get_children():
		if not n.has_meta("humalis"):
			continue
		var d: Dictionary = _relire(n.get_meta("humalis"))
		d["cle"] = "%s#%d" % [nom, rang]
		d["decor"] = true
		d["noeud"] = n
		rang += 1
		formes_m.append(d)
		_preparer_decor(n, d)
	_morceaux[nom] = {"noeud": noeud, "formes": formes_m}
	return formes_m

## Une zone déchargée : la scène de son morceau est retirée (ses corps le sont par la physique, au dessin).
func _liberer_zone(nom: String) -> void:
	var m = _morceaux.get(nom)
	if m == null:
		return
	_morceaux.erase(nom)
	m.noeud.queue_free()

## La forme du moteur de Humalis gardée sur un nœud d'un décor : ses nombres de 64 bits (« #bits:… » quand leur écriture
## courte ne se relirait pas exactement).
static func _relire(v):
	if typeof(v) == TYPE_DICTIONARY:
		var d := {}
		for cle in v:
			d[cle] = _relire(v[cle])
		return d
	if typeof(v) == TYPE_ARRAY:
		var a := []
		for x in v:
			a.append(_relire(x))
		return a
	if typeof(v) == TYPE_STRING and v.begins_with("#bits:"):
		var octets := PackedByteArray()
		var h: String = v.substr(6)
		for i in range(7, -1, -1):
			octets.append(("0x" + h.substr(i * 2, 2)).hex_to_int())
		return octets.decode_double(0)
	return v

## Un nœud d'un décor qui vient d'arriver : placé comme les autres formes (mêmes calculs), sa matière, ses instances.
func _preparer_decor(n, d: Dictionary) -> void:
	match d.forme:
		"cube", "sphere", "plan":
			_primitive(n, d)
		"modele":
			var e := _nb(d.get("echelle"), 1.0)
			n.transform = trs([_nb(d.get("x")), _nb(d.get("y")), _nb(d.get("z"))], _rotation(d), [e, e, e])
			convertir_modele(n)
			_sans_ombre(n, d.get("sans_ombre", false))
			var lecteur := _lecteur(n)
			if lecteur != null:
				lecteur.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_PHYSICS
			_animer(lecteur, d)
		"modeles":
			_instances(n, d)
		"lumiere":
			_lumiere(n, d)
		"terrain":
			n.reglages = _reglages_terrain(d)

## Les matériaux de la page ont changé : les formes d'un décor reprennent leur matière.
func _matieres_du_decor(n, d: Dictionary) -> void:
	match d.forme:
		"cube", "sphere", "plan":
			_primitive(n, d)
		"terrain":
			n.reglages = _reglages_terrain(d)


# ─── Le soleil, la lumière ambiante, le ciel et le brouillard ────────────

## L'état du ciel physique à une heure (0 à 24) : la direction du soleil, sa couleur et sa force, la lumière ambiante.
static func ciel_physique(heure: float) -> Dictionary:
	var h := fmod(fmod(heure, 24.0) + 24.0, 24.0)
	var angle := ((h - 6.0) / 12.0) * PI
	var vers_soleil := _unite([H.cosinus_js(angle), H.sinus_js(angle), -0.35])
	var sh: float = vers_soleil[1]
	var jour := clampf((sh + 0.05) / 0.35, 0.0, 1.0)
	var soir := clampf(1.0 - absf(sh - 0.04) / 0.26, 0.0, 1.0)
	var melange := func(u: Array, v: Array, t: float) -> Array:
		return [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, u[2] + (v[2] - u[2]) * t]
	var horizon: Array = melange.call(melange.call([0.02, 0.035, 0.075], [0.76, 0.92, 1.12], jour), [1.45, 0.58, 0.22], soir * 0.78)
	return {
		"vers_soleil": vers_soleil,
		"direction": [-vers_soleil[0], -vers_soleil[1], -vers_soleil[2]],
		"couleur": melange.call([1.0, 0.48, 0.16], [1.0, 0.96, 0.88], jour),
		"force": 3.2 * clampf((sh + 0.03) / 0.25, 0.0, 1.0),
		"ambiante": melange.call(melange.call([0.04, 0.06, 0.12], [0.22, 0.28, 0.38], jour), [0.28, 0.18, 0.18], soir * 0.65),
		"horizon": horizon,
		# L'horizon comprimé (Reinhard) : la couleur du brouillard sans couleur écrite, comme dans le moteur de Humalis.
		"horizon_ecran": [horizon[0] / (horizon[0] + 1.0), horizon[1] / (horizon[1] + 1.0), horizon[2] / (horizon[2] + 1.0)],
	}

## Un nœud tourné pour que son axe -z suive une direction (une lumière éclaire vers son -z).
static func vers(direction: Array) -> Basis:
	var z := _unite([-direction[0], -direction[1], -direction[2]])
	var x := _croix([0.0, 1.0, 0.0], z)
	if _hypot(x[0], x[1], x[2]) < 1e-6:
		x = [1.0, 0.0, 0.0]
	x = _unite(x)
	var y := _croix(z, x)
	return Basis(Vector3(x[0], x[1], x[2]), Vector3(y[0], y[1], y[2]), Vector3(z[0], z[1], z[2]))

## La lumière de la scène telle que le moteur de Humalis la calcule (direction du soleil, soleil × force, lumière
## ambiante) : l'eau la reçoit.
var _eclairage := {"direction": Vector3(0.0, -1.0, 0.0), "soleil": Vector3.ZERO, "ambiante": Vector3(0.15, 0.15, 0.15)}

func _accorder_soleil(soleil, lumieres: int) -> void:
	var direction := [1.0, -1.0, -0.5]
	var force := 3.0 if lumieres == 0 else 0.0
	var couleur := [1.0, 1.0, 1.0]
	var physique = null if soleil != null else _ciel_physique_de()
	if soleil != null:
		direction = [_nb(soleil.get("dx")), _nb(soleil.get("dy"), -1.0), _nb(soleil.get("dz"))]
		force = maxf(0.0, _nb(soleil.get("intensite"), 3.0))
		couleur = _lineaire(soleil.get("couleur"), [1.0, 1.0, 1.0])
	elif physique != null:
		direction = physique.direction
		force = physique.force
		couleur = physique.couleur
	var d := _unite(direction)
	_eclairage.direction = Vector3(d[0], d[1], d[2])
	_eclairage.soleil = Vector3(couleur[0] * force, couleur[1] * force, couleur[2] * force)
	if _soleil != null and _soleil.has_meta("fixe"):
		return
	if _soleil == null:
		_soleil = DirectionalLight3D.new()
		_soleil.name = "Soleil"
		racine.add_child(_soleil)
	_soleil.transform = Transform3D(vers(d), Vector3.ZERO)
	_soleil.light_color = couleur_godot(couleur)
	_soleil.light_energy = force * PAR_PI
	var ombres: bool = soleil != null and soleil.get("ombres", false)
	_soleil.shadow_enabled = ombres
	if ombres:
		_soleil.directional_shadow_max_distance = maxf(5.0, _nb(soleil.get("portee_ombres"), 60.0))
		# Les tranches du moteur de Humalis : à 15 % et 45 % de la portée ; effacées sur les derniers 12 %.
		_soleil.directional_shadow_split_1 = 0.15
		_soleil.directional_shadow_split_2 = 0.45
		_soleil.directional_shadow_split_3 = 0.75
		_soleil.directional_shadow_fade_start = 0.88

## Une variable globale des nuanceurs (project.godot, [shader_globals]), posée quand elle change.
func _globale(nom: String, valeur) -> void:
	if _globales.has(nom) and _globales[nom] == valeur:
		return
	_globales[nom] = valeur
	RenderingServer.global_shader_parameter_set(nom, valeur)

## Les lampes de la scène (au plus 8, dans l'ordre du dessin, celles des décors comprises), pour le nuanceur de
## l'éclairage : leur place, leur portée, leur couleur × leur force (la décroissance est celle du moteur de Humalis).
func _poser_lampes(actives: Array) -> void:
	var k := 0
	for f in actives:
		if f.forme != "lumiere" or k >= LUMIERES_MAX:
			continue
		var c := _lineaire(f.get("couleur"), [1.0, 1.0, 1.0])
		var i := maxf(0.0, _nb(f.get("intensite"), 10.0))
		_globale("humalis_lampe_%d" % k, Vector4(_nb(f.get("x")), _nb(f.get("y")), _nb(f.get("z")), maxf(0.01, _nb(f.get("portee"), 10.0))))
		_globale("humalis_couleur_lampe_%d" % k, Vector3(c[0] * i, c[1] * i, c[2] * i))
		k += 1
	_globale("humalis_lumieres", k)
	_globale("humalis_temps", float(pas) / 60.0)

var _ciel_vu = null

func _ciel_physique_de():
	if _ciel_vu == null or _ciel_vu.get("heure") == null:
		return null
	return ciel_physique(_nb(_ciel_vu.heure, 12.0))

## Le fond de la scène (« fond "#20242e" », ou « fond "ciel" ») : écrit une fois par jeu.gd.
var fond_scene = null
var ciel_degrade := false

## « fond … » calculé pendant la partie.
func fond(c) -> void:
	fond_scene = c

func _accorder_environnement(ambiante, ciel, brouillard) -> void:
	if _env == null:
		_env = WorldEnvironment.new()
		_env.name = "Environnement"
		racine.add_child(_env)
	if _env.environment == null:
		_env.environment = Environment.new()
	var env := _env.environment
	if not realiste:
		_courbe_ecran(env)
	var physique = _ciel_physique_de()
	var panorama: String = ciel.get("panorama", "") if ciel != null else ""
	var nuages := clampf(_nb(ciel.get("nuages"), 0.0), 0.0, 1.0) if ciel != null else 0.0
	# Le ciel du moteur, pour les reflets des matières (le ciel physique × 0,45), et le vent.
	_globale("humalis_mode_env", 1 if physique != null and panorama == "" else 0)
	var vers_soleil: Array = physique.vers_soleil if physique != null else [-_eclairage.direction.x, -_eclairage.direction.y, -_eclairage.direction.z]
	_globale("humalis_soleil_ciel", Vector3(vers_soleil[0], vers_soleil[1], vers_soleil[2]))
	_globale("humalis_nuages", nuages)
	_globale("humalis_vent", Vector4(float(vent.x), float(vent.z), float(vent.force), 0.0) if vent != null else Vector4(1.0, 0.0, 0.0, 0.0))
	# La lumière ambiante (Godot la multiplie par la couleur de base, comme le moteur).
	var lin_ambiante := [0.15, 0.15, 0.15]
	if ambiante != null:
		var l := _lineaire(ambiante.get("couleur"), [1.0, 1.0, 1.0])
		var i := clampf(_nb(ambiante.get("intensite"), 0.2), 0.0, 1.0)
		lin_ambiante = [l[0] * i, l[1] * i, l[2] * i]
	elif physique != null:
		lin_ambiante = physique.ambiante
	_eclairage.ambiante = Vector3(lin_ambiante[0], lin_ambiante[1], lin_ambiante[2])
	if indirecte:
		var ecrite: Vector3 = _eclairage.ambiante if ambiante != null else Vector3.ZERO
		_globale("humalis_ambiante_metal", Vector3.ZERO if sdfgi else _eclairage.ambiante)
		_globale("humalis_ambiante_plus", ecrite if sdfgi else Vector3.ZERO)
	# Le brouillard du moteur, posé après la scène (humalis_brouillard.gdshader) : de la couleur de l'horizon (comprimée
	# comme dans le moteur) sans couleur écrite.
	var horizon: Array = physique.horizon_ecran if physique != null else ([pow(0.81, 2.2), pow(0.91, 2.2), 1.0] if ciel_degrade else [0.7, 0.78, 0.85])
	var teinte := _lineaire(brouillard.get("couleur"), horizon) if brouillard != null and brouillard.get("couleur") != null else horizon
	_globale("humalis_teinte", Vector3(teinte[0], teinte[1], teinte[2]))
	_globale("humalis_brouillard", Vector4(maxf(0.0, _nb(brouillard.get("debut"), 40.0)), maxf(0.0, _nb(brouillard.get("fin"), 220.0)), 1.0 if realiste else 0.0, 1.0) if brouillard != null else Vector4(0.0, 0.0, 0.0, 0.0))
	if brouillard != null:
		_poser_brouillard()
	if _env.has_meta("fixe"):
		return
	if not realiste:
		env.tonemap_mode = Environment.TONE_MAPPER_REINHARDT
		env.tonemap_white = 100.0
	env.fog_enabled = false
	# Le fond.
	if panorama != "" and (panorama.get_extension().to_lower() in ["hdr", "png", "jpg", "jpeg"]) and ResourceLoader.exists(panorama):
		var m := PanoramaSkyMaterial.new()
		var tex = load(panorama)
		m.panorama = tex if tex is Texture2D else null
		_sky(env, m)
	elif physique != null:
		if _ciel_physique_matiere == null:
			_ciel_physique_matiere = ShaderMaterial.new()
			_ciel_physique_matiere.shader = load("res://humalis_ciel.gdshader")
		_ciel_physique_matiere.set_shader_parameter("soleil_ciel", Vector3(vers_soleil[0], vers_soleil[1], vers_soleil[2]))
		_ciel_physique_matiere.set_shader_parameter("nuages_ciel", nuages)
		_sky(env, _ciel_physique_matiere)
	elif ciel_degrade:
		_sky(env, _degrade())
	elif fond_scene != null:
		var lin := _lineaire(fond_scene, [0.0, 0.0, 0.0])
		env.background_mode = Environment.BG_COLOR
		env.background_color = couleur_godot(lin if realiste else avant_tonalite(lin))
	else:
		env.background_mode = Environment.BG_CLEAR_COLOR
	if panorama != "" and ambiante == null:
		env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	else:
		env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
		env.ambient_light_color = couleur_godot(lin_ambiante)
		env.ambient_light_energy = 1.0
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY if indirecte else Environment.REFLECTION_SOURCE_DISABLED

## Le quadrilatère plein écran du brouillard (humalis_brouillard.gdshader), devant la caméra : il est dessiné après les
## formes opaques et avant les transparentes.
func _poser_brouillard() -> void:
	if _brouillard != null or _cam == null:
		return
	_brouillard = MeshInstance3D.new()
	_brouillard.name = "Brouillard"
	var q := QuadMesh.new()
	q.size = Vector2(1, 1)
	_brouillard.mesh = q
	var m := ShaderMaterial.new()
	m.shader = load("res://humalis_brouillard.gdshader")
	m.render_priority = -128
	_brouillard.material_override = m
	_brouillard.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_brouillard.extra_cull_margin = 16384.0
	_brouillard.position = Vector3(0.0, 0.0, -1.0)
	_cam.add_child(_brouillard)

## « rendu realiste » : la mise au point suit sa fiche (ou sa distance) à chaque image ; l'étalonnage est posé une fois.
func _accorder_realiste(mise_au_point) -> void:
	if not realiste or _cam == null:
		return
	var attributs: CameraAttributesPractical = _env.camera_attributes as CameraAttributesPractical if _env != null else null
	if attributs != null and mise_au_point != null:
		var nette := maxf(0.05, _nb(mise_au_point.get("distance"), 10.0))
		var b = boite3d(mise_au_point.get("suit"))
		if b != null:
			nette = _hypot(b.c[0] - camera3d.oeil[0], b.c[1] - camera3d.oeil[1], b.c[2] - camera3d.oeil[2])
		var flou := clampf(_nb(mise_au_point.get("flou"), 0.5), 0.0, 1.0) if mise_au_point.get("flou") != null else (clampf(1.4 / _nb(camera3d.get("ouverture"), 2.8), 0.0, 1.0) if camera3d.get("ouverture") != null else 0.5)
		attributs.dof_blur_far_enabled = true
		attributs.dof_blur_near_enabled = true
		attributs.dof_blur_far_distance = nette
		attributs.dof_blur_near_distance = nette
		# Le cercle de confusion du moteur croît avec |1 − nette / distance| : peu à peu au loin (la moitié du flou au double de
		# la distance nette), vite devant. Le plus grand flou du moteur : (2 + 12 × flou) points pour 1 080 de haut.
		attributs.dof_blur_far_transition = nette * 2.0
		attributs.dof_blur_near_transition = nette * 0.5
		attributs.dof_blur_amount = (2.0 + 12.0 * flou) * 0.003
	if sequence != null and sequence.exposition_courante != null and _env != null and _env.environment != null:
		_env.environment.tonemap_exposure = float(sequence.exposition_courante)
	if etalonnage != "" and not _etalonnage_pose and _env != null:
		_etalonnage_pose = true
		var table = table_etalonnage(etalonnage)
		if table != null:
			_env.environment.adjustment_enabled = true
			_env.environment.adjustment_color_correction = table

## La table d'étalonnage (.hlut de Humalis, déjà mêlée à sa force et rééchantillonnée pour Godot) en texture 3D.
static func table_etalonnage(chemin: String):
	if not FileAccess.file_exists(chemin):
		return null
	var o := FileAccess.get_file_as_bytes(chemin)
	if o.size() < 12 or o.decode_u32(0) != 0x54554c48 or o.decode_u32(4) != 1:
		return null
	var n := o.decode_u32(8)
	if n < 2 or n > 128 or o.size() < 12 + n * n * n * 4:
		return null
	var tranches: Array[Image] = []
	for b in n:
		tranches.append(Image.create_from_data(n, n, false, Image.FORMAT_RGBA8, o.slice(12 + b * n * n * 4, 12 + (b + 1) * n * n * 4)))
	var t := ImageTexture3D.new()
	t.create(Image.FORMAT_RGBA8, n, n, n, false, tranches)
	return t

## Le moteur de Humalis finit l'image par une puissance 1/2,2 ; Godot, par la courbe sRGB, plus sombre dans les tons
## foncés. La table d'étalonnage de l'environnement (appliquée après la courbe de Godot) passe de l'une à l'autre. Elle
## est écrite dans principale.tscn (l'éditeur montre ainsi les mêmes tons) ; le jeu ne la pose que si elle manque.
func _courbe_ecran(env: Environment) -> void:
	if env.adjustment_color_correction == null:
		env.adjustment_enabled = true
		env.adjustment_color_correction = courbe_ecran()

## La table d'étalonnage : 256 points (les mêmes que ceux de principale.tscn).
static func courbe_ecran() -> GradientTexture1D:
	var g := Gradient.new()
	var places := PackedFloat32Array()
	var couleurs := PackedColorArray()
	for i in 256:
		var x := float(i) / 255.0
		var lin := x / 12.92 if x <= 0.04045 else pow((x + 0.055) / 1.055, 2.4)
		var v := pow(lin, 1.0 / 2.2)
		places.append(x)
		couleurs.append(Color(v, v, v, 1.0))
	g.offsets = places
	g.colors = couleurs
	var courbe := GradientTexture1D.new()
	courbe.gradient = g
	courbe.width = 256
	return courbe

func _sky(env: Environment, matiere: Material) -> void:
	env.background_mode = Environment.BG_SKY
	if env.sky == null:
		env.sky = Sky.new()
	if env.sky.sky_material != matiere:
		env.sky.sky_material = matiere

## « fond "ciel" » : un dégradé du bas vers le haut de l'écran, comme le moteur de Humalis.
func _degrade() -> ShaderMaterial:
	if _ciel_degrade != null:
		return _ciel_degrade
	var s := Shader.new()
	s.code = DEGRADE
	_ciel_degrade = ShaderMaterial.new()
	_ciel_degrade.shader = s
	return _ciel_degrade

## Le dégradé du ciel : ses couleurs sont celles de l'écran, rendues linéaires puis dé-tonalisées (voir avant_tonalite).
const DEGRADE := """shader_type sky;

const vec3 BAS = vec3(0.81, 0.91, 1.0);
const vec3 HAUT = vec3(0.29, 0.56, 0.85);

void sky() {
	vec3 ecran = mix(BAS, HAUT, clamp((1.0 - SCREEN_UV.y) * 1.2 - 0.1, 0.0, 1.0));
	vec3 t = min(pow(ecran, vec3(2.2)), vec3(0.999));
	COLOR = t / (vec3(1.0) - t);
}
"""
`;
