/**
 * Le banc du multijoueur pour Godot (étape G8) : deux Godot (ou plus) dans le même salon, reliés au vrai serveur
 * produit par Humalis (`--cible serveur`). Chaque Godot joue l'arène (`exemples/jeux/salon/salon.humalis`) avec un
 * script de lancement (`-s res://essai_salon.gd -- <rôle> <dossier partagé>`) qui appuie sur les boutons de
 * l'interface (le signal `pressed` du bouton, celui qu'un clic émet), écrit le code du salon dans le champ, et tient
 * les touches par `Input.parse_input_event` (renvoyées à chaque image : deux fenêtres se disputent le focus, et une
 * fenêtre qui le perd relâche tout). Les deux Godot se donnent rendez-vous par des fichiers du dossier partagé.
 *
 * Chaque Godot relève, à chaque image, l'heure, sa place (« moi ») et celles des autres joueurs (« joueurs du salon »,
 * lissés), puis l'écrit dans `<dossier>/releve-<rôle>.json`.
 */
export const ESSAI_SALON_GD = String.raw`extends SceneTree
## Essai du multijoueur : un joueur de l'arène, piloté par le rôle donné (« a » crée le salon, « b » le rejoint par son
## code). Les deux se donnent rendez-vous par des fichiers du dossier partagé.

var jeu: Node
var role := "a"
var partage := ""
var fenetre := false
var image := 0
var etape := "debut"
var depuis := 0
var tenue := ""
var releve := []
var captures := {}
var notes := {}
var code := ""
var fin := false


func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	role = args[0]
	partage = args[1]
	fenetre = args.size() > 2 and args[2] == "fenetre"
	jeu = load("res://principale.tscn").instantiate()
	root.add_child(jeu)
	if fenetre:
		root.title = "Arène — joueur " + role
		root.position = Vector2i(40 if role == "a" else 880, 80)


## Le bouton de l'interface qui porte ce texte (affiché).
func _bouton(texte: String) -> Button:
	for n in jeu.get_node("Interface").find_children("*", "Button", true, false):
		if n.text == texte and n.is_visible_in_tree():
			return n
	return null


func _appuyer(texte: String) -> bool:
	var b := _bouton(texte)
	if b == null:
		return false
	b.pressed.emit()
	return true


func _touche(nom: String, enfoncee: bool) -> void:
	var codes := {"gauche": KEY_LEFT, "droite": KEY_RIGHT, "haut": KEY_UP, "bas": KEY_DOWN}
	var k := InputEventKey.new()
	k.keycode = codes[nom]
	k.physical_keycode = codes[nom]
	k.pressed = enfoncee
	Input.parse_input_event(k)


func _fichier(nom: String) -> String:
	return partage.path_join(nom)


func _ecrire(nom: String, texte: String) -> void:
	var f := FileAccess.open(_fichier(nom), FileAccess.WRITE)
	f.store_string(texte)
	f.close()


func _lire(nom: String) -> String:
	return FileAccess.get_file_as_string(_fichier(nom)) if FileAccess.file_exists(_fichier(nom)) else ""


func _capture(nom: String) -> void:
	if fenetre and not captures.has(nom):
		captures[nom] = image
		root.get_texture().get_image().save_png(_fichier("capture-%s-%s.png" % [role, nom]))


func _passer(nouvelle: String) -> void:
	etape = nouvelle
	depuis = image


func _physics_process(_delta: float) -> bool:
	image += 1
	if not "_salon" in jeu or jeu._salon == null:
		return false
	var s = jeu._salon
	if tenue != "":
		_touche(tenue, true)
	var autres := []
	for j in s.joueurs:
		autres.append({"id": j.get("id"), "nom": j.get("nom"), "x": j.get("x"), "y": j.get("y")})
	releve.append({"i": image, "t": Time.get_ticks_msec(), "etape": etape, "connecte": s.connecte, "x": jeu.moi.x, "y": jeu.moi.y, "autres": autres, "nouvelles": jeu.nouvelles})
	match etape:
		"debut":
			if image == 15:
				_capture("page")
			if image >= 20:
				if role == "a":
					if _appuyer("Créer un salon"):
						_passer("entree")
				else:
					code = _lire("code.txt")
					if code != "":
						var saisie: LineEdit = jeu.get_node("Interface").find_children("Saisie", "LineEdit", true, false)[0]
						saisie.text = code
						saisie.text_changed.emit(code)
						if _appuyer("Rejoindre"):
							_passer("entree")
		"entree":
			if s.connecte:
				if role == "a":
					code = jeu.code_salon
					_ecrire("code.txt", code)
				notes["code"] = code
				notes["code_salon"] = jeu.code_salon
				_passer("attente")
			elif image - depuis > 600:
				notes["erreur"] = "pas entré : " + str(jeu.nouvelles)
				fin = true
		"attente":
			if s.joueurs.size() == 1:
				_ecrire("pret-" + role + ".txt", "1")
				if _lire("pret-a.txt") != "" and _lire("pret-b.txt") != "":
					_capture("ensemble")
					_passer("mouvement")
					tenue = "droite" if role == "a" else "bas"
					notes["depart"] = {"x": jeu.moi.x, "y": jeu.moi.y}
			elif image - depuis > 900:
				notes["erreur"] = "l'autre joueur n'est pas venu"
				fin = true
		"mouvement":
			if image - depuis == 30:
				_capture("mouvement")
			if image - depuis >= 60:
				_touche(tenue, false)
				tenue = ""
				notes["arrivee"] = {"x": jeu.moi.x, "y": jeu.moi.y}
				_passer("repos")
		"repos":
			# Une demi-seconde de plus : les autres voient la dernière place (on les montre 100 ms en arrière).
			if image - depuis == 45:
				_capture("repos")
				notes["vu_au_repos"] = autres
				notes["moi_au_repos"] = {"x": jeu.moi.x, "y": jeu.moi.y}
				_ecrire("repos-" + role + ".txt", "1")
			if image - depuis > 45 and _lire("repos-a.txt") != "" and _lire("repos-b.txt") != "":
				_passer("signe")
		"signe":
			if role == "b":
				if image - depuis == 5:
					_appuyer("Faire signe")
				if image - depuis == 40:
					_capture("signe")
					_ecrire("signe-b.txt", "1")
					_passer("depart")
			else:
				if str(jeu.nouvelles).contains("fait signe"):
					notes["signe_recu"] = jeu.nouvelles
					notes["autre_signe"] = jeu.autre_signe
					_capture("signe")
					_passer("attendre_depart")
				elif image - depuis > 600:
					notes["erreur"] = "le signe n'est pas arrivé"
					fin = true
		"depart":
			if image - depuis == 20:
				_appuyer("Quitter le salon")
			if image - depuis == 40:
				notes["apres_depart"] = {"connecte": s.connecte, "nouvelles": jeu.nouvelles}
				fin = true
		"attendre_depart":
			if str(jeu.nouvelles).contains("quitte"):
				notes["depart_annonce"] = jeu.nouvelles
				_passer("apres_depart")
		"apres_depart":
			# Le serveur retire le joueur parti de son état suivant (au plus une seconde après l'annonce).
			if image - depuis == 60:
				notes["joueurs_apres_depart"] = s.joueurs.size()
				_capture("depart")
				fin = true
			elif image - depuis > 900:
				notes["erreur"] = "le départ n'a pas été annoncé"
				fin = true
	if image > 4800:
		notes["erreur"] = "trop long, à l'étape " + etape
		fin = true
	if fin:
		var sortie := {"role": role, "notes": notes, "releve": releve, "captures": captures}
		_ecrire("releve-" + role + ".json", JSON.stringify(sortie))
		quit(0)
	return false
`;
