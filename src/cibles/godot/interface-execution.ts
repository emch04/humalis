/**
 * L'interface d'un jeu pour Godot (cible Godot, étape G8) : `humalis_interface.gd`. Les éléments de la page autour de
 * la scène (textes, boutons, champs…) et ceux de « par-dessus la scene » sont des nœuds `Control` du `CanvasLayer`
 * « Interface » de `principale.tscn` : une case (`VBoxContainer`) par place de l'écran, plus la page, en haut à gauche.
 *
 * Comme les formes, l'interface est accordée après chaque événement : le script racine rend la liste de ses éléments
 * (`_interface`), chacun repéré par sa clé (sa place dans le fichier et son rang dans un « pour chaque ») ; le moteur
 * crée, met à jour, range ou retire les nœuds. Un bouton appelle `_clic` du script racine avec l'identifiant de
 * l'élément ; un champ garde ce qu'on y écrit tant qu'il est affiché.
 *
 * La vue de dessus (la mini-carte) est un `SubViewport` qui partage le monde de la scène, avec sa propre caméra : en 2D,
 * toute la scène (ou le monde de la caméra qui suit) et un cadre blanc autour de ce que voit la caméra ; en 3D, une
 * caméra à 60° au-dessus de la fiche suivie (ou du milieu des formes posées), le nord en haut (src/cibles/commun/vue-dessus.ts).
 *
 * Les places suivent le moteur de Humalis (src/cibles/commun/jeux-web.ts) : une marge de 12 du bord, 8 entre deux
 * éléments ; deux éléments à la même place s'empilent du bord vers le centre (en bas, le premier écrit est au bord).
 */
export const INTERFACE_GD = String.raw`extends RefCounted
## Produit par Humalis : l'interface du jeu (la page autour de la scène, et « par-dessus la scene »), en nœuds Control.
## Chaque élément est un nœud, repéré par sa clé ; il est créé, mis à jour, rangé ou retiré après chaque événement.

const H = preload("res://humalis.gd")

## Les cases de l'écran (nœuds de Interface/Cadre), dans l'ordre des places de Humalis ; la page est en haut à gauche,
## sur un fond clair translucide (le PanelContainer « Page »), pour se lire sur toute scène.
const CASES := {
	"page": "HautGauche/Page/Elements", "haut-gauche": "HautGauche", "haut": "Haut", "haut-droite": "HautDroite",
	"gauche": "Gauche", "centre": "Centre", "droite": "Droite",
	"bas-gauche": "BasGauche", "bas": "Bas", "bas-droite": "BasDroite",
}
## En bas, le premier écrit est au bord : la case se remplit de bas en haut.
const DU_BAS := ["bas-gauche", "bas", "bas-droite"]
const A_DROITE := ["haut-droite", "droite", "bas-droite"]
const AU_MILIEU := ["haut", "centre", "bas"]
const TAILLES := {"petite": 13, "normale": 16, "grande": 28, "tres_grande": 48}
## Les couleurs nommées de Humalis, et l'encre lisible sur chacune quand elle sert de fond.
const COULEURS := {
	"bleu": "#1f5fbf", "rouge": "#c62828", "vert": "#2e7d32", "jaune": "#f2c200", "orange": "#e65100",
	"violet": "#6a3fb5", "rose": "#c2185b", "gris": "#5f6368", "noir": "#1d1d1f", "blanc": "#ffffff",
}
## La vue de dessus d'une scène 3d (src/cibles/commun/vue-dessus.ts).
const TAN_DEMI_CHAMP := 0.5773502691896257
const HAUTEUR_MIN := 30.0
const MARGE_VUE := 1.1
const DEMI_ETENDUE_VIDE := 20.0
const GENRES_ETENDUE := ["cube", "sphere", "plan", "modele", "vehicule", "personnage", "terrain", "zone", "morceau"]
const FOND_VUE := Color(0.11, 0.13, 0.15)
## L'encre de la page, sur son fond clair : foncée et sans ombre, comme sur le web.
const ENCRE_PAGE := Color(0.114, 0.114, 0.122)
const ENCRES := {
	"bleu": "#ffffff", "rouge": "#ffffff", "vert": "#ffffff", "jaune": "#1d1d1f", "orange": "#ffffff",
	"violet": "#ffffff", "rose": "#ffffff", "gris": "#ffffff", "noir": "#ffffff", "blanc": "#1d1d1f",
}

var racine: Node
var _cases := {}
var _noeuds := {}
var _genres := {}
## La clé d'un élément → son identifiant (celui que visent les « quand l'utilisateur clique sur … »).
var _ids := {}
## L'identifiant d'un champ → son nœud de saisie (le dernier affiché).
var _champs := {}
var _sortes := {}
## Les identifiants que vise un « quand l'utilisateur survole … » (réglé par le script racine) : la souris y est suivie.
var survols := {}


var _messages: VBoxContainer


func _init(r: Node, cadre: Control) -> void:
	racine = r
	for place in CASES:
		_cases[place] = cadre.get_node(CASES[place])
	# Les messages (« afficher "…" ») : en haut, au milieu, trois au plus, 4 secondes (8 pour une erreur).
	_messages = VBoxContainer.new()
	_messages.name = "Messages"
	_messages.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_messages.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_messages.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_messages.position.y = 16
	cadre.add_child(_messages)
	H.afficheur = _afficher_message


func _afficher_message(texte: String, erreur: bool) -> void:
	var l := Label.new()
	l.text = texte
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	# Lu par les lecteurs d'écran : tout de suite pour une erreur (2), poliment sinon (1). Par son numéro : l'énumération
	# est rangée dans DisplayServer en 4.6, dans AccessibilityServer depuis 4.7.
	l.set("accessibility_live", 2 if erreur else 1)
	var style := StyleBoxFlat.new()
	style.bg_color = Color.html("#c62828") if erreur else Color(0.11, 0.11, 0.12, 0.92)
	style.set_corner_radius_all(8)
	style.content_margin_left = 14
	style.content_margin_right = 14
	style.content_margin_top = 8
	style.content_margin_bottom = 8
	l.add_theme_stylebox_override("normal", style)
	l.add_theme_color_override("font_color", Color.WHITE)
	_messages.add_child(l)
	while _messages.get_child_count() > 3:
		var vieux := _messages.get_child(0)
		_messages.remove_child(vieux)
		vieux.queue_free()
	racine.get_tree().create_timer(8.0 if erreur else 4.0).timeout.connect(func():
		if is_instance_valid(l):
			l.queue_free())


static func _couleur(nom, defaut: Color) -> Color:
	if nom == null:
		return defaut
	var t := str(nom)
	if COULEURS.has(t):
		return Color.html(COULEURS[t])
	if t.begins_with("#") and Color.html_is_valid(t):
		return Color.html(t)
	return defaut


## L'interface de cette image : un nœud par élément, dans l'ordre écrit.
func accorder(liste: Array) -> void:
	var gardes := {}
	var ordre := {}
	for d in liste:
		var cle: String = d["cle"]
		var place: String = d.get("place", "page")
		var conteneur: Control = _cases[place]
		var n: Control = _noeuds.get(cle)
		if n != null and (_genres[cle] != d["genre"] or n.get_parent() != conteneur):
			n.get_parent().remove_child(n)
			n.queue_free()
			n = null
		if n == null:
			n = _creer(cle, d)
			conteneur.add_child(n)
			_noeuds[cle] = n
			_genres[cle] = d["genre"]
		gardes[cle] = true
		_ids[cle] = d.get("id", "")
		_mettre_a_jour(n, d, place)
		if survols.has(_ids[cle]):
			_suivre_la_souris(cle, n)
		if not ordre.has(place):
			ordre[place] = []
		ordre[place].append(n)
	for cle in _noeuds.keys():
		if not gardes.has(cle):
			var n: Control = _noeuds[cle]
			n.get_parent().remove_child(n)
			n.queue_free()
			_noeuds.erase(cle)
			_genres.erase(cle)
			_ids.erase(cle)
	for place in ordre:
		var noeuds: Array = ordre[place]
		if place in DU_BAS:
			noeuds.reverse()
		# En haut à gauche, la page vient d'abord (au bord), puis les éléments de « par-dessus la scene ».
		var debut := 1 if place == "haut-gauche" else 0
		for i in noeuds.size():
			_cases[place].move_child(noeuds[i], debut + i)
	# La page n'a de fond que si elle a des éléments.
	_cases["page"].get_parent().visible = ordre.has("page")


func _creer(cle: String, d: Dictionary) -> Control:
	var n: Control
	match d["genre"]:
		"bouton":
			var b := Button.new()
			b.pressed.connect(_clic.bind(cle))
			n = b
		"champ":
			var boite := VBoxContainer.new()
			var libelle := Label.new()
			libelle.name = "Libelle"
			libelle.mouse_filter = Control.MOUSE_FILTER_IGNORE
			boite.add_child(libelle)
			var saisie := LineEdit.new()
			saisie.name = "Saisie"
			saisie.custom_minimum_size = Vector2(200, 0)
			saisie.text_changed.connect(func(_t): _frappe(cle))
			saisie.text_submitted.connect(func(_t):
				saisie.release_focus()
				_entree(cle))
			boite.add_child(saisie)
			boite.mouse_filter = Control.MOUSE_FILTER_IGNORE
			if d.has("valeur"):
				saisie.text = H.en_texte(d["valeur"])
			n = boite
		"progression":
			var p := ProgressBar.new()
			p.custom_minimum_size = Vector2(160, 0)
			p.show_percentage = false
			p.mouse_filter = Control.MOUSE_FILTER_IGNORE
			n = p
		"dessus":
			n = _vue_dessus(d)
		"image":
			var t := TextureRect.new()
			t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
			t.mouse_filter = Control.MOUSE_FILTER_IGNORE
			n = t
		_:
			var l := Label.new()
			l.mouse_filter = Control.MOUSE_FILTER_IGNORE
			n = l
	n.name = "E_" + cle
	return n


func _mettre_a_jour(n: Control, d: Dictionary, place: String) -> void:
	var options: Dictionary = d.get("options", {})
	if place in A_DROITE:
		n.size_flags_horizontal = Control.SIZE_SHRINK_END
	elif place in AU_MILIEU:
		n.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	else:
		n.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	var taille: int = TAILLES.get(options.get("taille"), d.get("taille_defaut", 16))
	var texte := H.en_texte(d.get("texte", ""))
	var fond = options.get("fond")
	var dans_la_page := place == "page"
	var encre := _couleur(options.get("couleur", options.get("texte")), Color.html(ENCRES[fond]) if ENCRES.has(fond) else (ENCRE_PAGE if dans_la_page else Color.WHITE))
	match d["genre"]:
		"bouton":
			var b := n as Button
			b.text = texte
			b.add_theme_font_size_override("font_size", taille)
			b.disabled = bool(d.get("desactive", false))
			if fond != null:
				var style := StyleBoxFlat.new()
				style.bg_color = _couleur(fond, Color(0.2, 0.2, 0.2))
				style.set_corner_radius_all(6)
				style.content_margin_left = 12
				style.content_margin_right = 12
				style.content_margin_top = 6
				style.content_margin_bottom = 6
				var survol := style.duplicate()
				survol.bg_color = style.bg_color.lightened(0.15)
				for etat in ["normal", "focus"]:
					b.add_theme_stylebox_override(etat, style)
				b.add_theme_stylebox_override("hover", survol)
				b.add_theme_stylebox_override("pressed", survol)
				for etat in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
					b.add_theme_color_override(etat, encre)
		"champ":
			var libelle := n.get_node("Libelle") as Label
			libelle.text = texte
			_ombrer(libelle, not dans_la_page, _couleur(options.get("couleur"), ENCRE_PAGE if dans_la_page else Color.WHITE), taille)
			var saisie := n.get_node("Saisie") as LineEdit
			saisie.placeholder_text = H.en_texte(d.get("indice", ""))
			saisie.accessibility_name = texte
			_champs[d.get("id", "")] = saisie
			_sortes[d.get("id", "")] = d.get("sorte", "texte")
		"progression":
			var p := n as ProgressBar
			p.max_value = float(d.get("maximum", 100.0))
			p.value = H.en_double(d.get("valeur", 0.0))
			p.accessibility_name = texte
		"dessus":
			_accorder_vue_dessus(n, d)
		"image":
			var t := n as TextureRect
			var chemin: String = d.get("image", "")
			if t.get_meta("chemin", "") != chemin:
				t.set_meta("chemin", chemin)
				var charge = load(chemin) if (chemin.get_extension().to_lower() in ["png", "jpg", "jpeg", "webp", "gif", "svg", "bmp", "ico", "avif", "ktx2"]) and ResourceLoader.exists(chemin) else null
				t.texture = charge if charge is Texture2D else null
			t.custom_minimum_size = Vector2(float(d.get("largeur", 64.0)), float(d.get("hauteur", 64.0)))
		_:
			var l := n as Label
			l.text = texte
			if fond != null:
				var style := StyleBoxFlat.new()
				style.bg_color = _couleur(fond, Color(0.2, 0.2, 0.2))
				style.set_corner_radius_all(999 if d["genre"] == "badge" else 4)
				style.content_margin_left = 8
				style.content_margin_right = 8
				style.content_margin_top = 4
				style.content_margin_bottom = 4
				l.add_theme_stylebox_override("normal", style)
			if place in A_DROITE:
				l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
			elif place in AU_MILIEU:
				l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			_ombrer(l, fond == null and not dans_la_page, encre, taille)


## La vue de dessus : un SubViewport qui partage le monde de la scène, avec sa caméra (et, en 2D, le cadre de la vue).
func _vue_dessus(d: Dictionary) -> Control:
	var boite := Control.new()
	boite.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var conteneur := SubViewportContainer.new()
	conteneur.name = "Conteneur"
	conteneur.stretch = true
	conteneur.mouse_filter = Control.MOUSE_FILTER_IGNORE
	conteneur.set_anchors_preset(Control.PRESET_FULL_RECT)
	boite.add_child(conteneur)
	var vue := SubViewport.new()
	vue.name = "Vue"
	vue.handle_input_locally = false
	vue.gui_disable_input = true
	conteneur.add_child(vue)
	if d.get("trois_d", false):
		var c := Camera3D.new()
		c.name = "Camera"
		c.fov = 60.0
		c.keep_aspect = Camera3D.KEEP_WIDTH
		c.near = 0.1
		var env := Environment.new()
		env.background_mode = Environment.BG_COLOR
		env.background_color = FOND_VUE
		env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
		env.ambient_light_color = Color(0.6, 0.6, 0.6)
		c.environment = env
		vue.add_child(c)
		c.current = true
	else:
		vue.world_2d = racine.get_viewport().world_2d
		vue.transparent_bg = false
		var c := Camera2D.new()
		c.name = "Camera"
		c.anchor_mode = Camera2D.ANCHOR_MODE_FIXED_TOP_LEFT
		vue.add_child(c)
		c.make_current()
		var cadre := ReferenceRect.new()
		cadre.name = "Cadre"
		cadre.editor_only = false
		cadre.border_color = Color(1, 1, 1, 0.9)
		cadre.border_width = 2.0
		cadre.mouse_filter = Control.MOUSE_FILTER_IGNORE
		boite.add_child(cadre)
	var bord := ReferenceRect.new()
	bord.name = "Bord"
	bord.editor_only = false
	bord.border_color = Color(1, 1, 1, 0.85)
	bord.border_width = 2.0
	bord.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bord.set_anchors_preset(Control.PRESET_FULL_RECT)
	boite.add_child(bord)
	return boite


## La forme « dessus » de ce rang, que le jeu vient de dessiner (ce qu'elle suit, sa hauteur).
func _forme_dessus(rang: int):
	for f in racine._jeu.derniere_image:
		if f.get("forme") == "dessus" and int(f.get("rang", 0)) == rang:
			return f
	return null


func _accorder_vue_dessus(n: Control, d: Dictionary) -> void:
	var taille := Vector2(float(d.get("largeur", 160.0)), float(d.get("hauteur", 160.0)))
	n.custom_minimum_size = taille
	var vue := n.get_node("Conteneur/Vue") as SubViewport
	var f = _forme_dessus(int(d.get("rang", 0)))
	var suit = f.get("suit") if f != null else null
	if d.get("trois_d", false):
		var c := vue.get_node("Camera") as Camera3D
		var centre := Vector3.ZERO
		var demi := DEMI_ETENDUE_VIDE
		if typeof(suit) == TYPE_DICTIONARY:
			centre = Vector3(H.en_double(suit.get("x", 0.0)), H.en_double(suit.get("y", 0.0)), H.en_double(suit.get("z", 0.0)))
		var x0 := INF
		var x1 := -INF
		var z0 := INF
		var z1 := -INF
		for g in racine._jeu.derniere_image:
			if not GENRES_ETENDUE.has(g.get("forme")):
				continue
			var x := H.en_double(g.get("x", 0.0))
			var z := H.en_double(g.get("z", 0.0))
			if not is_finite(x) or not is_finite(z):
				continue
			var dx := H.en_double(g.get("largeur", g.get("rayon", 1.0))) / (1.0 if g.has("rayon") and not g.has("largeur") else 2.0)
			var dz := H.en_double(g.get("profondeur", g.get("rayon", 1.0))) / (1.0 if g.has("rayon") and not g.has("profondeur") else 2.0)
			x0 = minf(x0, x - dx)
			x1 = maxf(x1, x + dx)
			z0 = minf(z0, z - dz)
			z1 = maxf(z1, z + dz)
		if x0 <= x1:
			demi = maxf(maxf((x1 - x0) / 2.0, (z1 - z0) / 2.0), 1.0)
			if typeof(suit) != TYPE_DICTIONARY:
				centre = Vector3((x0 + x1) / 2.0, 0.0, (z0 + z1) / 2.0)
		var hauteur := maxf(HAUTEUR_MIN, demi * MARGE_VUE / TAN_DEMI_CHAMP)
		if f != null and f.get("distance") != null:
			hauteur = maxf(0.1, H.en_double(f.get("distance")))
		c.far = hauteur + 1000.0
		# L'œil au-dessus du centre, le regard vers le bas, le nord (−z) en haut de la case.
		c.transform = Transform3D(Basis(Vector3(1, 0, 0), Vector3(0, 0, -1), Vector3(0, 1, 0)), centre + Vector3(0, hauteur, 0))
	else:
		# Toute la scène, ou le monde de la caméra qui suit ; un cadre blanc autour de ce que voit la caméra.
		var jeu = racine._jeu
		var monde := Vector2(jeu.largeur, jeu.hauteur)
		var cam_forme = null
		for g in jeu.derniere_image:
			if g.get("forme") == "camera":
				cam_forme = g
		if cam_forme != null:
			monde = Vector2(H.en_double(cam_forme.get("monde_largeur", jeu.largeur)), H.en_double(cam_forme.get("monde_hauteur", jeu.hauteur)))
		var zoom := minf(taille.x / maxf(1.0, monde.x), taille.y / maxf(1.0, monde.y))
		var depart := Vector2(-(taille.x / zoom - monde.x) / 2.0, -(taille.y / zoom - monde.y) / 2.0)
		var c := vue.get_node("Camera") as Camera2D
		c.zoom = Vector2(zoom, zoom)
		c.position = depart
		var cadre := n.get_node("Cadre") as ReferenceRect
		cadre.visible = cam_forme != null
		cadre.position = (Vector2(jeu.camera.x, jeu.camera.y) - depart) * zoom
		cadre.size = Vector2(jeu.largeur, jeu.hauteur) / jeu.camera.z * zoom


## Un texte posé sur la scène : blanc (ou sa couleur) avec une ombre, comme sur le web.
static func _ombrer(l: Label, ombre: bool, couleur: Color, taille: int) -> void:
	l.add_theme_color_override("font_color", couleur)
	l.add_theme_font_size_override("font_size", taille)
	if ombre:
		l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.85))
		l.add_theme_constant_override("shadow_offset_x", 1)
		l.add_theme_constant_override("shadow_offset_y", 1)


func _clic(cle: String) -> void:
	if _ids.has(cle):
		racine._clic(_ids[cle])


## « quand l'utilisateur survole … » : la souris est suivie sur l'élément (sa zone de saisie, pour un champ).
func _suivre_la_souris(cle: String, n: Control) -> void:
	var cible: Control = n.get_node("Saisie") if n.has_node("Saisie") else n
	if cible.has_meta("survol"):
		return
	cible.set_meta("survol", true)
	if cible.mouse_filter == Control.MOUSE_FILTER_IGNORE:
		cible.mouse_filter = Control.MOUSE_FILTER_PASS
	cible.mouse_entered.connect(func():
		if _ids.has(cle) and racine.has_method("_survol"):
			racine._survol(_ids[cle]))


## Une frappe dans un champ (« quand l'utilisateur ecrit dans … », « arrete d'ecrire dans … »).
func _frappe(cle: String) -> void:
	if _ids.has(cle) and racine.has_method("_saisie"):
		racine._saisie(_ids[cle])


## La touche Entrée dans un champ : « arrete d'ecrire dans … » part tout de suite, comme sur le web.
func _entree(cle: String) -> void:
	if _ids.has(cle) and racine.has_method("_fin_saisie"):
		racine._fin_saisie(_ids[cle])


## « champ "Libellé" » : ce que la personne y a écrit (un nombre pour un champ nombre), "" s'il n'est pas affiché.
func champ(id: String):
	var saisie = _champs.get(id)
	if saisie == null or not is_instance_valid(saisie):
		return ""
	if _sortes.get(id) == "nombre":
		return H.en_nombre(saisie.text)
	return saisie.text


## « vider champ "Libellé" », « remplir champ "Libellé" avec … ».
func remplir(id: String, valeur) -> void:
	var saisie = _champs.get(id)
	if saisie != null and is_instance_valid(saisie):
		saisie.text = "" if valeur == null else H.en_texte(valeur)


## Pour les essais : les éléments affichés (clé, genre, texte, place), dans l'ordre des cases.
func releve() -> Array:
	var r := []
	for place in CASES:
		for n in _cases[place].get_children():
			if not n.name.begins_with("E_"):
				continue
			var cle := String(n.name).substr(2)
			var texte := ""
			if n is Label or n is Button:
				texte = n.text
			elif n.has_node("Libelle"):
				texte = n.get_node("Libelle").text + " = " + n.get_node("Saisie").text
			r.append({"cle": cle, "genre": _genres.get(cle, ""), "place": place, "texte": texte, "visible": n.is_visible_in_tree()})
	return r
`;
