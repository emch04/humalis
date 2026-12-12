/**
 * Le moteur des jeux 2D dans Godot (`humalis_jeux.gd`, cible Godot, étape G3) : les formes d'une scène accordées
 * avec des nœuds natifs de Godot, le clavier, les manettes, le doigt, les collisions et les sons.
 *
 * Chaque règle est celle du moteur de Humalis (src/cibles/commun/jeux-web.ts) : même collision, même « rebondir »,
 * même « deplacer » sur une carte de Tiled, même caméra qui suit, même place du doigt, mêmes messages. Les calculs
 * se font en nombres à virgule de 64 bits, comme en JavaScript ; seules les places des nœuds de Godot (Vector2) sont
 * rangées en 32 bits.
 *
 * Une forme Humalis devient un nœud : rectangle et cercle → Polygon2D, ligne → Line2D, texte → Label, image et
 * animation → Sprite2D (une case de la planche par `region_rect`), caméra → Camera2D, tuiles → TileMapLayer (une
 * par couche de la carte), particules → GPUParticles2D. Chaque nœud est repéré par la clé de sa forme (sa place dans
 * la scène, et son rang dans un « pour chaque ») : créé, mis à jour ou retiré à chaque image, dans l'ordre du dessin.
 */
export const JEUX2D_GD = String.raw`## Produit par Humalis : les jeux 2D dans Godot. Les formes de la scène deviennent des nœuds natifs (Polygon2D,
## Line2D, Label, Sprite2D, Camera2D, TileMapLayer, GPUParticles2D), accordés à chaque image avec ce que le jeu dessine ;
## le clavier, les manettes, le doigt, les collisions et les sons suivent les règles du moteur de Humalis.
extends RefCounted

const H = preload("res://humalis.gd")

## La scène : sa racine (le nœud qui porte jeu.gd), ses formes, sa taille écrite. En 3d, humalis_jeux3d.gd prolonge
## ce moteur : les mêmes entrées, collisions, sons et mémoires, d'autres formes.
var racine: Node
var formes: Node
var orphelines: Node
var largeur := 0.0
var hauteur := 0.0
## « a chaque image » s'est arrêté sur une erreur : la scène reste, le doigt aussi.
var boucle_arretee := false
## Les pas de la scène (60 par seconde) : les animations avancent avec eux.
var pas := 0
## Les cartes de Tiled du jeu (cartes.gd), lues à la compilation.
var cartes := {}
## La caméra : le coin du monde montré en haut à gauche, et le zoom.
var camera := {"x": 0.0, "y": 0.0, "z": 1.0}
## Les formes de la dernière image, telles que le jeu les a dessinées (en nombres de 64 bits).
var derniere_image := []

var _noeuds := {}
var _camera2d: Camera2D
var _textures := {}
var _jeux_de_tuiles := {}
var _places_cartes := {}
var _grilles := {}
var _couleurs_dites := {}
var _dites := {}
var _sons := {}
var _musique: AudioStreamPlayer
var _musique_boucle := false
var _memoire := {}
var _pixel: ImageTexture
var _couleur_re := RegEx.create_from_string("^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")


func _init(r: Node, l: float, h: float) -> void:
	racine = r
	largeur = l
	hauteur = h
	formes = r.get_node("Formes")
	orphelines = r.get_node("Orphelines")
	# Les formes fixes, écrites dans principale.tscn : elles gardent leur place et leurs réglages de l'éditeur.
	for n in formes.get_children():
		if n.has_meta("cle"):
			_noeuds[n.get_meta("cle")] = n


# ─── Les erreurs ─────────────────────────────────────────────────────────

## Dit l'erreur en cours (avec sa ligne), puis l'arrête : le jeu continue.
func dire_erreur() -> void:
	if not H.e:
		return
	if H.quitte:
		racine.get_tree().quit(H.code_quitter)
		return
	if H.e_ligne > 0:
		printerr("Erreur, ligne %d : %s" % [H.e_ligne, H.e_raison])
	else:
		printerr("Erreur : %s" % H.e_raison)
	H.e = false
	H.e_raison = ""
	H.e_ligne = 0

## Une erreur dans « a chaque image » : 60 par seconde en feraient trop ; la partie s'arrête, l'erreur est dite une fois.
func erreur_de_partie() -> bool:
	if not H.e:
		return false
	boucle_arretee = not H.quitte
	dire_erreur()
	return true

## « a chaque image tant que … » : la boucle s'arrête dès que le test est faux, et quand il redevient vrai elle reprend
## à l'image suivante (comme le moteur de Humalis, qui relance sa boucle) ; rend vrai quand le pas doit se jouer.
var _en_pause := {}

func pas_voulu(rang: int, voulu: bool) -> bool:
	if not voulu:
		_en_pause[rang] = true
		return false
	if _en_pause.get(rang, false):
		_en_pause[rang] = false
		return false
	return true

## Une erreur qui ne vient pas d'une ligne du jeu (un son introuvable) : dite une fois.
func _dire_une_fois(message: String) -> void:
	if _dites.has(message):
		return
	_dites[message] = true
	printerr("Erreur : %s" % message)


# ─── Le clavier ──────────────────────────────────────────────────────────

const TOUCHES := {
	"gauche": KEY_LEFT, "droite": KEY_RIGHT, "haut": KEY_UP, "bas": KEY_DOWN, "espace": KEY_SPACE, "echap": KEY_ESCAPE,
	"tab": KEY_TAB, "suppr": KEY_DELETE, "retour": KEY_BACKSPACE, "debut": KEY_HOME, "fin": KEY_END, "maj": KEY_SHIFT,
	"alt": KEY_ALT,
}

## « la touche "gauche" est enfoncee » : la touche telle que la disposition du clavier la nomme.
func touche(nom: String) -> bool:
	if nom == "controle":
		return Input.is_key_pressed(KEY_CTRL) or Input.is_key_pressed(KEY_META)
	if nom == "entree":
		return Input.is_key_pressed(KEY_ENTER) or Input.is_key_pressed(KEY_KP_ENTER)
	if nom == "plus":
		return Input.is_key_pressed(KEY_PLUS) or Input.is_key_pressed(KEY_KP_ADD)
	if nom == "moins":
		return Input.is_key_pressed(KEY_MINUS) or Input.is_key_pressed(KEY_KP_SUBTRACT)
	if TOUCHES.has(nom):
		return Input.is_key_pressed(TOUCHES[nom])
	if nom.length() == 1:
		var c := nom.unicode_at(0)
		if c >= 97 and c <= 122:
			return Input.is_key_pressed((KEY_A + c - 97) as Key)
		if c >= 48 and c <= 57:
			return Input.is_key_pressed((KEY_0 + c - 48) as Key) or Input.is_key_pressed((KEY_KP_0 + c - 48) as Key)
	return false


# ─── Les manettes ────────────────────────────────────────────────────────

## La disposition standard : a, b, x, y, les épaules, les gâchettes, menu et la croix.
const BOUTONS := {
	"a": JOY_BUTTON_A, "b": JOY_BUTTON_B, "x": JOY_BUTTON_X, "y": JOY_BUTTON_Y, "epaule gauche": JOY_BUTTON_LEFT_SHOULDER,
	"epaule droite": JOY_BUTTON_RIGHT_SHOULDER, "menu": JOY_BUTTON_START, "haut": JOY_BUTTON_DPAD_UP,
	"bas": JOY_BUTTON_DPAD_DOWN, "gauche": JOY_BUTTON_DPAD_LEFT, "droite": JOY_BUTTON_DPAD_RIGHT,
}

## La manette 1 à 4 : la première branchée, la deuxième…
func _manette(numero) -> int:
	var ids := Input.get_connected_joypads()
	var n := int(numero) - 1
	return ids[n] if n >= 0 and n < ids.size() else n

## « le bouton "a" de la manette est enfonce ».
func bouton(nom: String, numero := 1) -> bool:
	var d := _manette(numero)
	if nom == "gachette gauche":
		return Input.get_joy_axis(d, JOY_AXIS_TRIGGER_LEFT) > 0.5
	if nom == "gachette droite":
		return Input.get_joy_axis(d, JOY_AXIS_TRIGGER_RIGHT) > 0.5
	return BOUTONS.has(nom) and Input.is_joy_button_pressed(d, BOUTONS[nom])

## « axe horizontal de la manette » : de -1 à 1, avec une zone morte de 0,15 ; la croix compte si le levier est au repos.
func axe(nom: String, numero := 1) -> float:
	var d := _manette(numero)
	var v := Input.get_joy_axis(d, JOY_AXIS_LEFT_X if nom == "horizontal" else JOY_AXIS_LEFT_Y)
	v = 0.0 if absf(v) < 0.15 else clampf(v, -1.0, 1.0)
	if v != 0.0:
		return v
	var plus := "droite" if nom == "horizontal" else "bas"
	var moins := "gauche" if nom == "horizontal" else "haut"
	return (1.0 if bouton(plus, numero) else 0.0) - (1.0 if bouton(moins, numero) else 0.0)

## « faire vibrer la manette pendant 0,2 seconde ».
func vibrer(duree, numero := 1) -> void:
	if H.e:
		return
	var s := clampf(_nombre_ou(duree, 0.0), 0.0, 5.0)
	Input.start_joy_vibration(_manette(numero), 0.6, 0.8, s)


# ─── Le doigt (et la souris) ─────────────────────────────────────────────

var _pose := false
var _doigt := Vector2.ZERO
var _poses := {}
var _souris_cumul := Vector2.ZERO
var _souris_pas := Vector2.ZERO

## Reçoit un événement de la fenêtre ; rend vrai quand un doigt (ou le bouton de la souris) vient de se poser.
## Les places sont gardées dans les coordonnées de la scène à l'écran ; la caméra les rend dans celles du monde.
func evenement(e: InputEvent) -> bool:
	if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT:
		return _poser(-1, e.position) if e.pressed else _lever(-1)
	if e is InputEventScreenTouch:
		return _poser(e.index, e.position) if e.pressed else _lever(e.index)
	if e is InputEventMouseMotion:
		_placer(-1, e.position)
		if e.button_mask != 0 or Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
			_souris_cumul += e.relative
		return false
	if e is InputEventScreenDrag:
		_placer(e.index, e.position)
		return false
	return false

func _poser(id: int, p: Vector2) -> bool:
	_poses[id] = p
	_placer(id, p)
	_pose = true
	return true

func _lever(id: int) -> bool:
	_poses.erase(id)
	_pose = _poses.size() > 0
	return false

func _placer(id: int, p: Vector2) -> void:
	_doigt = p
	if _poses.has(id):
		_poses[id] = p

func _dans_le_monde(p: Vector2) -> Dictionary:
	return {"x": camera.x + float(p.x) / camera.z, "y": camera.y + float(p.y) / camera.z}

## « l'utilisateur touche "terrain" ».
func scene_touchee() -> bool:
	return _pose

## « point » : la place du doigt dans le monde.
func point() -> Dictionary:
	return _dans_le_monde(_doigt)

## « pour chaque doigt sur "niveau" » : les doigts posés, dans l'ordre de la pose.
func doigts() -> Array:
	var l := []
	for id in _poses:
		l.append(_dans_le_monde(_poses[id]))
	return l

## « axe horizontal de la souris » : le mouvement depuis le pas d'avant, à peu près en degrés (0,2 par pixel).
func souris(nom: String) -> float:
	return (_souris_pas.x if nom == "horizontal" else _souris_pas.y) * 0.2

## Un pas de la scène, avant « a chaque image » : la souris est prise, les animations avancent.
# ─── Les mesures de la scène (« mesures de la scene », src/cibles/commun/mesures-scene.ts) ───
# La moyenne glissante sur 500 ms des dernières images : leur durée, le temps de la logique Humalis (le pas, le dessin
# et l'interface), celui de la physique de Godot, celui du dessin (mesuré par le serveur de rendu), les appels de dessin,
# et en 3d les triangles et la mémoire des textures.

var mesurer := false
var corps_actifs := 0
var _points_mesures := []
var _debut_image := -1
var _debut_logique := 0
var _logique_us := 0
var _resume_mesures := {"images_par_seconde": 0.0, "duree_ms": 0.0, "logique_ms": 0.0, "physique_ms": 0.0, "dessin_ms": 0.0, "appels": 0.0, "triangles": 0.0, "textures_mo": 0.0}
var _mesure_rendu := false

func mesurer_debut() -> void:
	var t := Time.get_ticks_usec()
	if not _mesure_rendu:
		_mesure_rendu = true
		RenderingServer.viewport_set_measure_render_time(racine.get_viewport().get_viewport_rid(), true)
	if _debut_image >= 0:
		var trois_d := racine is Node3D
		var rid := racine.get_viewport().get_viewport_rid()
		_points_mesures.append({
			"t": t / 1000.0, "duree": (t - _debut_image) / 1000.0, "logique": _logique_us / 1000.0,
			"physique": Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS) * 1000.0,
			"dessin": RenderingServer.viewport_get_measured_render_time_cpu(rid) + RenderingServer.viewport_get_measured_render_time_gpu(rid),
			"appels": Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME),
			"triangles": Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME) if trois_d else 0.0,
			"textures": Performance.get_monitor(Performance.RENDER_TEXTURE_MEM_USED) / 1048576.0 if trois_d else 0.0,
		})
		var seuil: float = t / 1000.0 - 500.0
		while _points_mesures.size() > 1 and _points_mesures[0].t < seuil:
			_points_mesures.pop_front()
		_resumer_mesures()
	_debut_image = t
	_debut_logique = t

func mesurer_fin() -> void:
	_logique_us = Time.get_ticks_usec() - _debut_logique

func _resumer_mesures() -> void:
	var n := _points_mesures.size()
	var somme := {"duree": 0.0, "logique": 0.0, "physique": 0.0, "dessin": 0.0, "appels": 0.0, "triangles": 0.0}
	for p in _points_mesures:
		for cle in somme:
			somme[cle] += p[cle]
	var un := func(v: float) -> float: return roundf(maxf(0.0, v) * 10.0) / 10.0
	var duree: float = somme.duree / n
	_resume_mesures = {
		"images_par_seconde": roundf(1000.0 / duree) if duree > 0.0 else 0.0, "duree_ms": un.call(duree),
		"logique_ms": un.call(somme.logique / n), "physique_ms": un.call(somme.physique / n), "dessin_ms": un.call(somme.dessin / n),
		"appels": roundf(somme.appels / n), "triangles": roundf(somme.triangles / n),
		"textures_mo": roundf(maxf(0.0, _points_mesures[n - 1].textures) * 100.0) / 100.0,
	}

## « mesures de la scene » : la fiche des huit mesures.
func mesures() -> Dictionary:
	return _resume_mesures.duplicate()

## Le bandeau de « montrer les mesures de la scene », comme sur les autres cibles.
func texte_mesures() -> String:
	var m := _resume_mesures
	var d := func(v: float) -> String: return String.num(v, 1).replace(".", ",") if String.num(v, 1).contains(".") else String.num(v, 1) + ",0"
	var e := func(v: float) -> String: return H.formater_nombre(roundf(v))
	return "%s img/s · %s ms
Logique %s ms · Physique %s ms · Dessin %s ms
%s appels · %s triangles · %s Mo · %s corps" % [
		e.call(m.images_par_seconde), d.call(m.duree_ms), d.call(m.logique_ms), d.call(m.physique_ms), d.call(m.dessin_ms),
		e.call(m.appels), e.call(m.triangles), d.call(m.textures_mo), e.call(float(corps_actifs))]

func avancer() -> void:
	pas += 1
	_souris_pas = _souris_cumul
	_souris_cumul = Vector2.ZERO


# ─── Les collisions ──────────────────────────────────────────────────────

## Ce que « pour chaque » parcourt dans une scène : rien ne se dessine pour une liste vide (rien).
static func a_parcourir(v) -> Array:
	return [] if v == null else H.parcourir(v)

static func _n(v) -> float:
	return float(v) if typeof(v) == TYPE_FLOAT or typeof(v) == TYPE_INT else NAN

static func _nombre_ou(v, defaut: float) -> float:
	var x := _n(v)
	return defaut if is_nan(x) or x == 0.0 else x

static func _champ(f, nom: String):
	return f.get(nom) if typeof(f) == TYPE_DICTIONARY else null

static func _est_nombre(v) -> bool:
	return typeof(v) == TYPE_FLOAT or typeof(v) == TYPE_INT

static func _cercle(f) -> bool:
	return _est_nombre(_champ(f, "rayon"))

## En 3d (les deux fiches ont z) : des boîtes centrées (largeur, hauteur, profondeur) ou des sphères (rayon).
static func _collision3d(a, b) -> bool:
	var pa := [_n(_champ(a, "x")), _n(_champ(a, "y")), _n(_champ(a, "z"))]
	var pb := [_n(_champ(b, "x")), _n(_champ(b, "y")), _n(_champ(b, "z"))]
	if _cercle(a) and _cercle(b):
		var r := _n(_champ(a, "rayon")) + _n(_champ(b, "rayon"))
		return pow(pa[0] - pb[0], 2) + pow(pa[1] - pb[1], 2) + pow(pa[2] - pb[2], 2) <= r * r
	var demi := func(f): return [_n(_champ(f, "largeur")) / 2.0, _n(_champ(f, "hauteur")) / 2.0, _n(_champ(f, "profondeur")) / 2.0]
	if _cercle(a) or _cercle(b):
		var s = a if _cercle(a) else b
		var k = b if _cercle(a) else a
		var p: Array = pa if _cercle(a) else pb
		var q: Array = pb if _cercle(a) else pa
		var e: Array = demi.call(k)
		var somme := 0.0
		for i in 3:
			somme += pow(p[i] - maxf(q[i] - e[i], minf(p[i], q[i] + e[i])), 2)
		return somme <= pow(_n(_champ(s, "rayon")), 2)
	var ea: Array = demi.call(a)
	var eb: Array = demi.call(b)
	for i in 3:
		if not (absf(pa[i] - pb[i]) <= ea[i] + eb[i]):
			return false
	return true

## « balle touche raquette » : rectangles (x, y, largeur, hauteur) et cercles (x, y au centre, rayon), bords compris.
static func collision(a, b) -> bool:
	if a == null or b == null:
		return false
	if _est_nombre(_champ(a, "z")) and _est_nombre(_champ(b, "z")):
		return _collision3d(a, b)
	if _cercle(a) and _cercle(b):
		var dx := _n(_champ(a, "x")) - _n(_champ(b, "x"))
		var dy := _n(_champ(a, "y")) - _n(_champ(b, "y"))
		var r := _n(_champ(a, "rayon")) + _n(_champ(b, "rayon"))
		return dx * dx + dy * dy <= r * r
	if _cercle(a) or _cercle(b):
		var c = a if _cercle(a) else b
		var q = b if _cercle(a) else a
		var px := _js_max(_n(_champ(q, "x")), _js_min(_n(_champ(c, "x")), _n(_champ(q, "x")) + _n(_champ(q, "largeur"))))
		var py := _js_max(_n(_champ(q, "y")), _js_min(_n(_champ(c, "y")), _n(_champ(q, "y")) + _n(_champ(q, "hauteur"))))
		var dx := _n(_champ(c, "x")) - px
		var dy := _n(_champ(c, "y")) - py
		return dx * dx + dy * dy <= _n(_champ(c, "rayon")) * _n(_champ(c, "rayon"))
	var ax := _n(_champ(a, "x"))
	var ay := _n(_champ(a, "y"))
	var bx := _n(_champ(b, "x"))
	var by := _n(_champ(b, "y"))
	return ax <= bx + _n(_champ(b, "largeur")) and bx <= ax + _n(_champ(a, "largeur")) and ay <= by + _n(_champ(b, "hauteur")) and by <= ay + _n(_champ(a, "hauteur"))

## « briques qui touchent balle », « … qui ne touchent pas … ».
static func collisions(liste, autre, contraire := false) -> Array:
	var r := []
	if typeof(liste) != TYPE_ARRAY:
		return r
	for f in liste:
		if collision(f, autre) != contraire:
			r.append(f)
	return r

## Math.max et Math.min de JavaScript : un NaN l'emporte.
static func _js_max(a: float, b: float) -> float:
	return NAN if is_nan(a) or is_nan(b) else maxf(a, b)

static func _js_min(a: float, b: float) -> float:
	return NAN if is_nan(a) or is_nan(b) else minf(a, b)


# ─── Déplacer, rebondir ──────────────────────────────────────────────────

## La boîte d'une fiche : un rectangle (x, y, largeur, hauteur), ou le carré autour d'un cercle (x, y au centre).
static func _boite(f, phrase: String):
	if typeof(f) != TYPE_DICTIONARY:
		H.erreur("« %s » attend une fiche avec x et y, et largeur et hauteur ou rayon." % phrase)
		return null
	if _est_nombre(f.get("rayon")):
		var r := float(f.rayon)
		return {"x": _n(f.get("x")) - r, "y": _n(f.get("y")) - r, "l": 2.0 * r, "h": 2.0 * r, "r": r}
	return {"x": _n(f.get("x")), "y": _n(f.get("y")), "l": _n(f.get("largeur")), "h": _n(f.get("hauteur")), "r": null}

static func _resultat(b: Dictionary, vx: float, vy: float) -> Dictionary:
	return {"x": b.x if b.r == null else b.x + b.r, "y": b.y if b.r == null else b.y + b.r, "vx": vx, "vy": vy}

## « rebondir balle sur raquette » : sortie par le côté le moins enfoncé, la vitesse change de signe sur cet axe.
static func rebondir(f, obstacle):
	if H.e:
		return null
	var a = _boite(f, "rebondir")
	if a == null:
		return null
	var o = _boite(obstacle, "rebondir")
	if o == null:
		return null
	var vx := _n(f.get("vx"))
	var vy := _n(f.get("vy"))
	var ex := _js_min(a.x + a.l - o.x, o.x + o.l - a.x)
	var ey := _js_min(a.y + a.h - o.y, o.y + o.h - a.y)
	if not (ex >= 0.0 and ey >= 0.0):
		return _resultat(a, vx, vy)
	if ex < ey:
		if a.x + a.l / 2.0 < o.x + o.l / 2.0:
			a.x = o.x - a.l
			vx = -absf(vx)
		else:
			a.x = o.x + o.l
			vx = absf(vx)
	elif a.y + a.h / 2.0 < o.y + o.h / 2.0:
		a.y = o.y - a.h
		vy = -absf(vy)
	else:
		a.y = o.y + o.h
		vy = absf(vy)
	return _resultat(a, vx, vy)

func _grille(fichier: String, couche: String):
	var cle := fichier + "|" + couche
	if _grilles.has(cle):
		return _grilles[cle]
	var carte = cartes.get(fichier)
	var trouvee = null
	if carte != null:
		for c in carte.couches:
			if c.nom == couche:
				trouvee = c
	if trouvee == null:
		H.erreur("la carte « %s » n’a pas de couche « %s »." % [fichier, couche])
		return null
	var cases := PackedInt32Array()
	for t in String(trouvee.donnees).split(","):
		cases.append(int(t))
	var g := {"carte": carte, "cases": cases}
	_grilles[cle] = g
	return g

## « deplacer heros sans traverser la couche "murs" de "niveau1.tmj" » : avance en x, puis en y, sans entrer dans
## une case pleine ; rend la nouvelle place, la vitesse (mise à 0 contre un mur) et « au_sol ».
func deplacer(f, fichier: String, couche: String):
	if H.e:
		return null
	var b = _boite(f, "deplacer")
	if b == null:
		return null
	var vx := _n(f.get("vx"))
	var vy := _n(f.get("vy"))
	var g = _grille(fichier, couche)
	if g == null:
		return null
	var carte: Dictionary = g.carte
	var cases: PackedInt32Array = g.cases
	var place: Dictionary = _places_cartes.get(fichier, {"x": 0.0, "y": 0.0})
	var tl := float(carte.largeurTuile)
	var th := float(carte.hauteurTuile)
	var colonnes := int(carte.colonnes)
	var lignes := int(carte.lignes)
	var pleine := func(c: float, r: float) -> bool:
		return c >= 0.0 and r >= 0.0 and c < colonnes and r < lignes and cases[int(r) * colonnes + int(c)] != 0
	var ecart := 1.0 / 60.0
	if vx != 0.0:
		var nx: float = b.x + vx * ecart
		var r0 := floorf((b.y - place.y) / th)
		var r1 := ceilf((b.y + b.h - place.y) / th) - 1.0
		var arret = null
		if vx > 0.0:
			var c := ceilf((b.x + b.l - place.x) / tl) - 1.0 + 1.0
			var c_fin := ceilf((nx + b.l - place.x) / tl) - 1.0
			while c <= c_fin and arret == null:
				var r := r0
				while r <= r1:
					if pleine.call(c, r):
						arret = c * tl + place.x - b.l
						break
					r += 1.0
				c += 1.0
		else:
			var c := floorf((b.x - place.x) / tl) - 1.0
			var c_fin := floorf((nx - place.x) / tl)
			while c >= c_fin and arret == null:
				var r := r0
				while r <= r1:
					if pleine.call(c, r):
						arret = (c + 1.0) * tl + place.x
						break
					r += 1.0
				c -= 1.0
		if arret == null:
			b.x = nx
		else:
			b.x = arret
			vx = 0.0
	var sol := false
	if vy != 0.0:
		var ny: float = b.y + vy * ecart
		var c0 := floorf((b.x - place.x) / tl)
		var c1 := ceilf((b.x + b.l - place.x) / tl) - 1.0
		var arret = null
		if vy > 0.0:
			var r := ceilf((b.y + b.h - place.y) / th) - 1.0 + 1.0
			var r_fin := ceilf((ny + b.h - place.y) / th) - 1.0
			while r <= r_fin and arret == null:
				var c := c0
				while c <= c1:
					if pleine.call(c, r):
						arret = r * th + place.y - b.h
						break
					c += 1.0
				r += 1.0
		else:
			var r := floorf((b.y - place.y) / th) - 1.0
			var r_fin := floorf((ny - place.y) / th)
			while r >= r_fin and arret == null:
				var c := c0
				while c <= c1:
					if pleine.call(c, r):
						arret = (r + 1.0) * th + place.y
						break
					c += 1.0
				r -= 1.0
		if arret == null:
			b.y = ny
		else:
			b.y = arret
			sol = vy > 0.0
			vy = 0.0
	var res := _resultat(b, vx, vy)
	res["auSol"] = sol
	return res


# ─── Les sons ────────────────────────────────────────────────────────────

static func _volume(v) -> float:
	if v == null:
		return 1.0
	var x := _n(v)
	return 0.0 if is_nan(x) else clampf(x, 0.0, 1.0)

static func _decibels(v) -> float:
	return maxf(linear_to_db(_volume(v)), -80.0)

const EXTENSIONS_IMAGES_SURES := ["png", "jpg", "jpeg", "webp", "gif", "svg", "bmp", "ico", "avif", "ktx2", "hdr"]
const EXTENSIONS_SONS_SURS := ["wav", "mp3", "ogg", "flac", "opus", "m4a", "aac"]

func _flux(chemin: String):
	if not (chemin.get_extension().to_lower() in EXTENSIONS_SONS_SURS) or not ResourceLoader.exists(chemin):
		_dire_une_fois("le son « %s » est introuvable (ouvrez le projet une fois dans l'éditeur de Godot, ou lancez godot --headless --import, pour l'importer)." % chemin.trim_prefix("res://"))
		return null
	var charge = load(chemin)
	return charge if charge is AudioStream else null

## « jouer le son "rebond.wav" avec volume 0,6 » : plusieurs fois à la fois s'il le faut.
func jouer_son(chemin: String, volume = null) -> void:
	if H.e:
		return
	var lecteur: AudioStreamPlayer = _sons.get(chemin)
	if lecteur == null:
		var flux = _flux(chemin)
		if flux == null:
			return
		lecteur = AudioStreamPlayer.new()
		lecteur.name = "Son_" + chemin.get_file().get_basename().validate_node_name()
		lecteur.stream = flux
		lecteur.max_polyphony = 8
		racine.add_child(lecteur)
		_sons[chemin] = lecteur
	lecteur.volume_db = _decibels(volume)
	lecteur.play()

## « jouer la musique "theme.mp3" en boucle » : une seule musique à la fois.
func jouer_musique(chemin: String, boucle: bool, volume = null) -> void:
	if H.e:
		return
	if _musique == null:
		_musique = AudioStreamPlayer.new()
		_musique.name = "Musique"
		racine.add_child(_musique)
		_musique.finished.connect(func(): if _musique_boucle: _musique.play())
	if _musique.stream == null or _musique.stream.resource_path != chemin:
		var flux = _flux(chemin)
		if flux == null:
			return
		_musique.stream = flux
	_musique_boucle = boucle
	_musique.volume_db = _decibels(volume)
	if not _musique.playing:
		_musique.play()

## « arreter la musique ».
func arreter_musique() -> void:
	if H.e or _musique == null:
		return
	_musique_boucle = false
	_musique.stop()


# ─── Les variables mémorisées ────────────────────────────────────────────

const MEMOIRE := "user://memoire.cfg"
## Comme une partie sauvegardée : au-delà, rien n'est lu. Une valeur trop grande n'est pas gardée non plus (garder_memoire).
const TAILLE_MEMOIRE_MAX := 4 * 1024 * 1024
const PROFONDEUR_MEMOIRE_MAX := 16

## Refuse tout appel de constructeur VariantParser (Object(...), Resource(...), Callable(...)) hors chaîne entre guillemets.
static func _contient_constructeur_cfg(texte: String) -> bool:
	var dans_chaine := false
	var echappe := false
	var mot := ""
	var i := 0
	var n := texte.length()
	while i < n:
		var c := texte[i]
		if dans_chaine:
			if echappe:
				echappe = false
			elif c == "\\":
				echappe = true
			elif c == "\"":
				dans_chaine = false
			i += 1
			continue
		if c == "\"":
			dans_chaine = true
			mot = ""
			i += 1
			continue
		if c == ";":
			while i < n and texte[i] != "\n":
				i += 1
			mot = ""
			continue
		var code := c.unicode_at(0)
		if (code >= 65 and code <= 90) or (code >= 97 and code <= 122) or (code >= 48 and code <= 57) or c == "_":
			mot += c
		else:
			if c == "(" and mot != "":
				return true
			mot = ""
		i += 1
	return false

static func _charger_cfg_memoire() -> ConfigFile:
	if not FileAccess.file_exists(MEMOIRE):
		return null
	var f := FileAccess.open(MEMOIRE, FileAccess.READ)
	if f == null:
		return null
	if f.get_length() > TAILLE_MEMOIRE_MAX:
		f.close()
		return null
	var texte := f.get_as_text()
	f.close()
	if _contient_constructeur_cfg(texte):
		return null
	var cfg := ConfigFile.new()
	if cfg.parse(texte) != OK:
		return null
	return cfg

static func _valeur_json_saine(v, profondeur: int) -> Dictionary:
	if profondeur > PROFONDEUR_MEMOIRE_MAX:
		return {"ok": false}
	match typeof(v):
		TYPE_INT, TYPE_FLOAT:
			var x := float(v)
			return {"ok": true, "v": x} if is_finite(x) else {"ok": false}
		TYPE_STRING:
			return {"ok": true, "v": v}
		TYPE_BOOL:
			return {"ok": true, "v": v}
		TYPE_ARRAY:
			var arr: Array = v
			var res := []
			for el in arr:
				var r := _valeur_json_saine(el, profondeur + 1)
				if not r.get("ok", false):
					return {"ok": false}
				res.append(r["v"])
			return {"ok": true, "v": res}
		TYPE_DICTIONARY:
			var d: Dictionary = v
			var res := {}
			for k in d:
				if typeof(k) != TYPE_STRING:
					return {"ok": false}
				var r := _valeur_json_saine(d[k], profondeur + 1)
				if not r.get("ok", false):
					return {"ok": false}
				res[k] = r["v"]
			return {"ok": true, "v": res}
	return {"ok": false}

static func _normaliser_memoire(valeur, modele, profondeur := 0) -> Dictionary:
	if profondeur > PROFONDEUR_MEMOIRE_MAX:
		return {"ok": false}
	match typeof(modele):
		TYPE_INT, TYPE_FLOAT:
			if (typeof(valeur) == TYPE_INT or typeof(valeur) == TYPE_FLOAT) and is_finite(float(valeur)):
				return {"ok": true, "v": float(valeur)}
			return {"ok": false}
		TYPE_STRING:
			if typeof(valeur) == TYPE_STRING:
				return {"ok": true, "v": valeur}
			return {"ok": false}
		TYPE_BOOL:
			return {"ok": true, "v": valeur} if typeof(valeur) == TYPE_BOOL else {"ok": false}
		TYPE_ARRAY:
			if typeof(valeur) != TYPE_ARRAY:
				return {"ok": false}
			var mod_arr: Array = modele
			var res := []
			for el in (valeur as Array):
				var r := _normaliser_memoire(el, mod_arr[0], profondeur + 1) if mod_arr.size() > 0 else _valeur_json_saine(el, profondeur + 1)
				if not r.get("ok", false):
					return {"ok": false}
				res.append(r["v"])
			return {"ok": true, "v": res}
		TYPE_DICTIONARY:
			if typeof(valeur) != TYPE_DICTIONARY:
				return {"ok": false}
			var mod_d: Dictionary = modele
			var val_d: Dictionary = valeur
			var res := {}
			for k in mod_d:
				if not val_d.has(k):
					# Un champ ajouté depuis par une nouvelle version du jeu : sa valeur de départ, sans perdre le reste.
					res[k] = H.copie(mod_d[k])
					continue
				var r := _normaliser_memoire(val_d[k], mod_d[k], profondeur + 1)
				if not r.get("ok", false):
					return {"ok": false}
				res[k] = r["v"]
			for k in val_d:
				if typeof(k) != TYPE_STRING:
					return {"ok": false}
				if not res.has(k):
					var r := _valeur_json_saine(val_d[k], profondeur + 1)
					if not r.get("ok", false):
						return {"ok": false}
					res[k] = r["v"]
			return {"ok": true, "v": res}
		TYPE_NIL:
			if valeur == null:
				return {"ok": true, "v": null}
			return _valeur_json_saine(valeur, profondeur + 1)
	return {"ok": false}

## « variable meilleur = 0 avec memorisee » : la valeur gardée à la dernière partie, sinon celle de départ.
func lire_memoire(cle: String, actuelle):
	var valeur = H.copie(actuelle)
	var cfg := _charger_cfg_memoire()
	if cfg != null and cfg.has_section_key("memoire", cle):
		var norm := _normaliser_memoire(cfg.get_value("memoire", cle), actuelle, 0)
		if norm.get("ok", false):
			valeur = norm["v"]
	_memoire[cle] = H.copie(valeur)
	return H.copie(valeur)

## Gardée dès qu'elle change.
func garder_memoire(cle: String, valeur) -> void:
	if _memoire.has(cle) and H.egal(_memoire[cle], valeur):
		return
	_memoire[cle] = H.copie(valeur)
	var cfg := _charger_cfg_memoire()
	if cfg == null:
		cfg = ConfigFile.new()
		for k in _memoire:
			cfg.set_value("memoire", k, _memoire[k])
	else:
		cfg.set_value("memoire", cle, valeur)
	if cfg.encode_to_text().to_utf8_buffer().size() > TAILLE_MEMOIRE_MAX:
		_dire_une_fois("les variables mémorisées dépassent 4 Mio : les derniers changements ne sont pas gardés (une grande partie se range avec « sauvegarder … dans la partie … »).")
		return
	cfg.save(MEMOIRE)


# ─── La scène ────────────────────────────────────────────────────────────

## Une couleur "#e63946" (ou "#e34") ; une couleur fausse saute sa forme, et l'erreur est dite une fois.
func _couleur(c, defaut: String):
	if c == null:
		return Color.html(defaut)
	var t := H.en_texte(c)
	if _couleur_re.search(t) == null:
		if not _couleurs_dites.has(t):
			_couleurs_dites[t] = true
			printerr("Erreur : « %s » n’est pas une couleur : écrivez \"#e63946\" (ou \"#e34\")." % t)
		return null
	return Color.html(t)

## « fond … » calculé pendant la partie.
func fond(c) -> void:
	var couleur = _couleur(c, "#000000")
	if couleur != null:
		RenderingServer.set_default_clear_color(couleur)

func _texture(chemin: String):
	if _textures.has(chemin):
		return _textures[chemin]
	var t = null
	if (chemin.get_extension().to_lower() in EXTENSIONS_IMAGES_SURES) and ResourceLoader.exists(chemin):
		var charge = load(chemin)
		if charge is Texture2D:
			t = charge
	else:
		_dire_une_fois("l'image « %s » est introuvable (ouvrez le projet une fois dans l'éditeur de Godot, ou lancez godot --headless --import, pour l'importer)." % chemin.trim_prefix("res://"))
	_textures[chemin] = t
	return t

## La caméra d'une scène : le coin du monde montré en haut à gauche, et le zoom. Sans caméra, le monde est la scène.
func _camera_de(f):
	if f == null:
		return {"x": 0.0, "y": 0.0, "z": 1.0}
	var z := 1.0 if f.get("zoom") == null else maxf(0.01, _nombre_ou(f.get("zoom"), 1.0))
	var vl := largeur / z
	var vh := hauteur / z
	var b = _boite(f.get("suit"), "camera qui suit")
	if b == null:
		return null
	var borne := func(centre: float, vue: float, monde: float) -> float:
		return (monde - vue) / 2.0 if monde <= vue else _js_max(0.0, _js_min(monde - vue, centre - vue / 2.0))
	return {"x": borne.call(b.x + b.l / 2.0, vl, _n(f.get("monde_largeur"))), "y": borne.call(b.y + b.h / 2.0, vh, _n(f.get("monde_hauteur"))), "z": z}

## Accorde les nœuds de la scène avec les formes que le jeu vient de dessiner, dans l'ordre du dessin.
func accorder(liste: Array) -> void:
	derniere_image = liste
	var cam = null
	var vues := {}
	for f in liste:
		if f.forme == "camera":
			cam = f
		elif f.forme != "dessus":
			vues[f.cle] = true
	var c = _camera_de(cam)
	if c == null:
		return
	camera = c
	_placer_camera(cam != null)
	for cle in _noeuds.keys():
		if not vues.has(cle):
			_retirer(cle)
	var rang := 0
	for f in liste:
		# La caméra pose la vue ; la vue de dessus est dessinée par l'interface (humalis_interface.gd).
		if f.forme == "camera" or f.forme == "dessus":
			continue
		var n = _noeuds.get(f.cle)
		if f.get("fixe", false):
			if n != null:
				if n.get_index() != rang:
					formes.move_child(n, rang)
				rang += 1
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
		_mettre_a_jour(n, f)

func _placer_camera(voulue: bool) -> void:
	if not voulue:
		if _camera2d != null:
			_camera2d.enabled = false
		return
	if _camera2d == null:
		_camera2d = Camera2D.new()
		_camera2d.name = "Camera"
		_camera2d.anchor_mode = Camera2D.ANCHOR_MODE_FIXED_TOP_LEFT
		_camera2d.process_callback = Camera2D.CAMERA2D_PROCESS_PHYSICS
		racine.add_child(_camera2d)
	_camera2d.enabled = true
	_camera2d.position = Vector2(camera.x, camera.y)
	_camera2d.zoom = Vector2(camera.z, camera.z)
	if _camera2d.is_inside_tree():
		_camera2d.make_current()
		_camera2d.force_update_scroll()

func _retirer(cle) -> void:
	var n: Node = _noeuds[cle]
	_noeuds.erase(cle)
	if n is GPUParticles2D:
		# Une source disparue : ses particules finissent leur vie.
		n.emitting = false
		n.reparent(orphelines)
		racine.get_tree().create_timer(n.lifetime).timeout.connect(n.queue_free)
		return
	formes.remove_child(n)
	n.queue_free()

const NOMS := {"rectangle": "Rectangle", "cercle": "Cercle", "ligne": "Ligne", "texte": "Texte", "image": "Image", "animation": "Animation", "tuiles": "Tuiles", "particules": "Particules"}

func _creer(f: Dictionary) -> Node:
	var n: Node
	match f.forme:
		"rectangle", "cercle":
			var p := Polygon2D.new()
			p.antialiased = true
			n = p
		"ligne":
			var l := Line2D.new()
			l.width = 2.0
			l.begin_cap_mode = Line2D.LINE_CAP_ROUND
			l.end_cap_mode = Line2D.LINE_CAP_ROUND
			l.antialiased = true
			l.points = PackedVector2Array([Vector2.ZERO, Vector2.ZERO])
			n = l
		"texte":
			var t := Label.new()
			t.mouse_filter = Control.MOUSE_FILTER_IGNORE
			n = t
		"image", "animation":
			var s := Sprite2D.new()
			s.region_enabled = true
			n = s
		"tuiles":
			n = Node2D.new()
		"particules":
			n = _particules()
		_:
			n = Node2D.new()
	n.name = "%s_%s" % [NOMS.get(f.forme, "Forme"), String(f.cle).replace("/", "_")]
	n.set_meta("forme", f.forme)
	n.set_meta("cle", f.cle)
	return n

func _mettre_a_jour(n: Node, f: Dictionary) -> void:
	match f.forme:
		"rectangle":
			_rectangle(n, f)
		"cercle":
			_cercle_noeud(n, f)
		"ligne":
			_ligne(n, f)
		"texte":
			_texte(n, f)
		"image":
			_image(n, f)
		"animation":
			_animation(n, f)
		"tuiles":
			_tuiles(n, f)
		"particules":
			_mettre_particules(n, f)

## L'opacité et la rotation, communes à toutes les formes ; vrai si la forme se dessine (sa couleur est juste).
func _commun(n: CanvasItem, f: Dictionary, couleur_voulue := true) -> bool:
	var o = f.get("opacite")
	var a := 1.0 if o == null else clampf(_nombre_ou_zero(o), 0.0, 1.0)
	if n.modulate.a != a:
		n.modulate = Color(1, 1, 1, a)
	if couleur_voulue and _couleur(f.get("couleur"), "#1d1d1f") == null:
		n.visible = false
		return false
	var r := _n(f.get("rotation"))
	n.set("rotation", 0.0 if is_nan(r) else r)
	return true

static func _nombre_ou_zero(v) -> float:
	var x := _n(v)
	return 0.0 if is_nan(x) else x

static func _place_valable(v: Vector2) -> bool:
	return is_finite(v.x) and is_finite(v.y)

func _rectangle(n: Polygon2D, f: Dictionary) -> void:
	if not _commun(n, f):
		return
	var x := _n(f.get("x"))
	var y := _n(f.get("y"))
	var l := _n(f.get("largeur"))
	var h := _n(f.get("hauteur"))
	var centre := Vector2(x + l / 2.0, y + h / 2.0)
	var demi := Vector2(maxf(0.0, l) / 2.0, maxf(0.0, h) / 2.0)
	n.visible = _place_valable(centre) and _place_valable(demi)
	if not n.visible:
		return
	n.position = centre
	if n.polygon.size() != 4 or n.polygon[2] != demi:
		n.polygon = PackedVector2Array([-demi, Vector2(demi.x, -demi.y), demi, Vector2(-demi.x, demi.y)])
	n.color = _couleur(f.get("couleur"), "#1d1d1f")

func _cercle_noeud(n: Polygon2D, f: Dictionary) -> void:
	if not _commun(n, f):
		return
	var centre := Vector2(_n(f.get("x")), _n(f.get("y")))
	var r := maxf(0.0, _n(f.get("rayon")))
	n.visible = _place_valable(centre) and is_finite(r)
	if not n.visible:
		return
	n.position = centre
	if n.polygon.size() == 0 or n.polygon[0].x != float(Vector2(r, 0).x):
		var cotes := clampi(int(ceil(r * 0.75)), 24, 96)
		var points := PackedVector2Array()
		for i in cotes:
			var angle := TAU * i / cotes
			points.append(Vector2(r * cos(angle), r * sin(angle)))
		points[0] = Vector2(r, 0)
		n.polygon = points
	n.color = _couleur(f.get("couleur"), "#1d1d1f")

func _ligne(n: Line2D, f: Dictionary) -> void:
	if not _commun(n, f):
		return
	var a := Vector2(_n(f.get("x")), _n(f.get("y")))
	var b := Vector2(_n(f.get("x2")), _n(f.get("y2")))
	n.visible = _place_valable(a) and _place_valable(b)
	if not n.visible:
		return
	# Le centre de la rotation : le milieu de la ligne.
	var milieu := Vector2((_n(f.get("x")) + _n(f.get("x2"))) / 2.0, (_n(f.get("y")) + _n(f.get("y2"))) / 2.0)
	n.position = milieu
	n.points = PackedVector2Array([a - milieu, b - milieu])
	n.default_color = _couleur(f.get("couleur"), "#1d1d1f")

func _texte(n: Label, f: Dictionary) -> void:
	if not _commun(n, f):
		return
	var place := Vector2(_n(f.get("x")), _n(f.get("y")))
	n.visible = _place_valable(place)
	if not n.visible:
		return
	n.position = place
	var t = f.get("texte")
	n.text = "" if t == null else (t if typeof(t) == TYPE_STRING else H.en_texte(t))
	n.add_theme_font_size_override("font_size", int(f.get("taille", 20)))
	n.add_theme_color_override("font_color", _couleur(f.get("couleur"), "#1d1d1f"))

## Une image, ou une case de sa planche (« avec case 2 sur 4 ») : la case est un morceau de l'image, sans la recouper.
func _image(n: Sprite2D, f: Dictionary) -> void:
	if not _commun(n, f, false):
		return
	var t = _texture(f.image)
	n.visible = t != null
	if t == null:
		return
	n.texture = t
	var tl := float(t.get_width())
	var th := float(t.get_height())
	var region := Rect2(0, 0, tl, th)
	if f.get("cases") != null:
		var total := int(f.cases)
		var cote := tl / total
		var k := (((int(floor(_nombre_ou(f.get("case"), 1.0))) - 1) % total) + total) % total
		region = Rect2(k * cote, 0, cote, th)
	_poser_sprite(n, f, region)

## Une bande d'images : chaque case a les proportions de la taille écrite ; elle avance de « vitesse » cases par seconde.
func _animation(n: Sprite2D, f: Dictionary) -> void:
	if not _commun(n, f, false):
		return
	var t = _texture(f.image)
	var l := _n(f.get("largeur"))
	var h := _n(f.get("hauteur"))
	n.visible = t != null and h > 0.0 and l > 0.0
	if not n.visible:
		return
	n.texture = t
	var cote := float(t.get_height()) * l / h
	var total := maxi(1, int(floor(t.get_width() / cote + 1e-6)))
	var a := maxi(1, int(floor(_nombre_ou(f.get("debut"), 1.0))))
	var b := maxi(a, int(floor(_nombre_ou(f.get("fin"), a))))
	var v := maxf(0.0, _nombre_ou_zero(f.get("vitesse")))
	var kk := mini(total, a + int(floor(pas * v / 60.0)) % (b - a + 1))
	_poser_sprite(n, f, Rect2((kk - 1) * cote, 0, cote, t.get_height()))

func _poser_sprite(n: Sprite2D, f: Dictionary, region: Rect2) -> void:
	var x := _n(f.get("x"))
	var y := _n(f.get("y"))
	var l := _n(f.get("largeur"))
	var h := _n(f.get("hauteur"))
	var centre := Vector2(x + l / 2.0, y + h / 2.0)
	n.visible = _place_valable(centre) and region.size.x > 0 and region.size.y > 0
	if not n.visible:
		return
	n.region_rect = region
	n.centered = true
	n.position = centre
	n.scale = Vector2(l / region.size.x, h / region.size.y)

## « tuiles "niveau1.tmj" a 0, 0 » : une TileMapLayer par couche de la carte, construite une fois.
func _tuiles(n: Node2D, f: Dictionary) -> void:
	var fichier: String = f.carte
	var place := {"x": _n(f.get("x")), "y": _n(f.get("y"))}
	_places_cartes[fichier] = place
	n.position = Vector2(place.x, place.y)
	if n.get_child_count() > 0:
		return
	var carte = cartes.get(fichier)
	if carte == null:
		return
	var jeu := _jeu_de_tuiles(fichier, carte)
	var colonnes := int(carte.colonnes)
	for couche in carte.couches:
		var calque := TileMapLayer.new()
		calque.name = String(couche.nom).validate_node_name()
		calque.tile_set = jeu
		calque.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
		calque.visible = couche.visible
		calque.modulate = Color(1, 1, 1, couche.opacite)
		var i := 0
		for t in String(couche.donnees).split(","):
			var numero := int(t)
			if numero != 0:
				var source := -1
				for s in carte.jeux.size():
					if carte.jeux[s].premier <= numero:
						source = s
				if source >= 0:
					var j = carte.jeux[source]
					var k: int = numero - int(j.premier)
					@warning_ignore("integer_division")
					calque.set_cell(Vector2i(i % colonnes, i / colonnes), source, Vector2i(k % int(j.colonnes), k / int(j.colonnes)))
			i += 1
		n.add_child(calque)

func _jeu_de_tuiles(fichier: String, carte: Dictionary) -> TileSet:
	if _jeux_de_tuiles.has(fichier):
		return _jeux_de_tuiles[fichier]
	var ts := TileSet.new()
	ts.tile_size = Vector2i(int(carte.largeurTuile), int(carte.hauteurTuile))
	for s in carte.jeux.size():
		var j = carte.jeux[s]
		var atlas := TileSetAtlasSource.new()
		atlas.texture = _texture("res://images/" + String(j.image))
		atlas.margins = Vector2i(int(j.marge), int(j.marge))
		atlas.separation = Vector2i(int(j.espacement), int(j.espacement))
		atlas.texture_region_size = Vector2i(int(j.largeurTuile), int(j.hauteurTuile))
		ts.add_source(atlas, s)
		for k in int(j.nombre):
			@warning_ignore("integer_division")
			var coords := Vector2i(k % int(j.colonnes), k / int(j.colonnes))
			atlas.create_tile(coords)
			# Une tuile plus haute que sa case dépasse vers le haut, comme dans Tiled.
			var depasse := int(j.hauteurTuile) - int(carte.hauteurTuile)
			if depasse > 0:
				atlas.get_tile_data(coords, 0).texture_origin = Vector2i(0, floori(depasse / 2.0))
	_jeux_de_tuiles[fichier] = ts
	return ts

## Une source de particules : une gerbe de « nombre » points de 4 unités toutes les « duree » secondes, lancés au hasard
## à 60 à 180 unités par seconde, qui s'effacent pendant leur vie.
func _particules() -> GPUParticles2D:
	var p := GPUParticles2D.new()
	var m := ParticleProcessMaterial.new()
	m.particle_flag_disable_z = true
	m.direction = Vector3(1, 0, 0)
	m.spread = 180.0
	m.initial_velocity_min = 60.0
	m.initial_velocity_max = 180.0
	m.gravity = Vector3.ZERO
	m.scale_min = 4.0
	m.scale_max = 4.0
	var degrade := Gradient.new()
	degrade.set_color(0, Color(1, 1, 1, 1))
	degrade.set_color(1, Color(1, 1, 1, 0))
	var rampe := GradientTexture1D.new()
	rampe.gradient = degrade
	m.color_ramp = rampe
	p.process_material = m
	if _pixel == null:
		var image := Image.create(1, 1, false, Image.FORMAT_RGBA8)
		image.fill(Color.WHITE)
		_pixel = ImageTexture.create_from_image(image)
	p.texture = _pixel
	p.explosiveness = 1.0
	p.local_coords = false
	return p

func _mettre_particules(n: GPUParticles2D, f: Dictionary) -> void:
	var couleur = _couleur(f.get("couleur"), "#ffffff")
	if couleur == null:
		n.emitting = false
		return
	n.position = Vector2(_n(f.get("x")), _n(f.get("y")))
	var nombre := 20 if f.get("nombre") == null else clampi(int(floor(_nombre_ou_zero(f.nombre))), 0, 1000)
	var duree := 0.5 if f.get("duree") == null else maxf(1.0 / 60.0, _nombre_ou(f.duree, 0.5))
	if n.amount != maxi(1, nombre):
		n.amount = maxi(1, nombre)
	if n.lifetime != duree:
		n.lifetime = duree
	(n.process_material as ParticleProcessMaterial).color = couleur
	n.emitting = nombre > 0
`;
