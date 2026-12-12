/**
 * humalis.gd : les parties et les succès locaux (cible Godot), comme sur les autres cibles
 * (src/cibles/commun/persistance-js.ts) : chaque partie ou succès est un fichier JSON précédé de son empreinte
 * SHA-256, nommé d'après l'empreinte de son nom, dans le dossier `user://sauvegardes` du jeu (celui que Godot donne à
 * chaque projet : Application Support sur macOS, AppData sur Windows, ~/.local/share sur Linux, le stockage de
 * l'application sur mobile, IndexedDB sur le web). Une partie est écrite d'un coup (un fichier à côté, puis renommé).
 */
export const PERSISTANCE_GD = String.raw`
# ─── Les parties et les succès ─────────────────────────────────────────────

## Le dossier des parties : user://sauvegardes pour un jeu (celui que Godot donne au projet), à côté d'un programme.
static var _dossier_parties := "user://sauvegardes"
static var _titres_succes := {}
const TAILLE_PARTIE_MAX := 4 * 1024 * 1024
const TAILLE_SUCCES_MAX := 64 * 1024
const FICHIERS_PARTIES_MAX := 512
const PROFONDEUR_PARTIE_MAX := 64

static func _cle_partie(genre: String, nom) -> String:
	return genre + "-" + empreinte(nom) + ".json"

## Une valeur qu'une partie peut garder : nombres finis, textes, booléens, listes et fiches de ces valeurs.
static func _fiche_partie(v, profondeur := 0) -> bool:
	if profondeur > PROFONDEUR_PARTIE_MAX:
		return false
	match typeof(v):
		TYPE_STRING, TYPE_BOOL:
			return true
		TYPE_FLOAT, TYPE_INT:
			return is_finite(float(v))
		TYPE_ARRAY:
			for x in v:
				if not _fiche_partie(x, profondeur + 1):
					return false
			return true
		TYPE_DICTIONARY:
			for k in v:
				if typeof(k) != TYPE_STRING or not _fiche_partie(v[k], profondeur + 1):
					return false
			return true
	return false

static func verifier_modele_partie(v, modele, profondeur := 0) -> bool:
	if modele == null:
		return true
	if profondeur > PROFONDEUR_PARTIE_MAX or typeof(modele) != TYPE_DICTIONARY:
		return false
	var g: String = modele.get("g", "")
	match g:
		"nombre":
			if not est_nombre(v) or not is_finite(float(v)):
				return false
			var x := float(v)
			if modele.get("e", false) and x != _tronquer(x):
				return false
			if modele.has("min") and x < float(modele["min"]):
				return false
			if modele.has("max") and x > float(modele["max"]):
				return false
			return true
		"texte":
			return typeof(v) == TYPE_STRING
		"booleen":
			return typeof(v) == TYPE_BOOL
		"liste":
			if typeof(v) != TYPE_ARRAY:
				return false
			var sous = modele.get("de", null)
			if sous != null:
				for el in (v as Array):
					if not verifier_modele_partie(el, sous, profondeur + 1):
						return false
			return true
		"fiche":
			if typeof(v) != TYPE_DICTIONARY:
				return false
			var champs_modele: Dictionary = modele.get("c", {})
			var d: Dictionary = v
			for k in champs_modele:
				# Un champ absent vient d'un ancien format : le jeu le complète d'après « version de la partie … ».
				if d.has(k) and not verifier_modele_partie(d[k], champs_modele[k], profondeur + 1):
					return false
			return true
	return true

static func valider_partie_chargee(v, modele) -> bool:
	if verifier_modele_partie(v, modele, 0):
		return true
	erreur("La partie est illisible.")
	return false

static func _ecrire_partie(cle: String, valeur) -> void:
	var texte := json(valeur, false)
	var contenu := empreinte(texte) + "\n" + texte
	var plafond := TAILLE_PARTIE_MAX if cle.begins_with("partie-") else TAILLE_SUCCES_MAX
	if contenu.to_utf8_buffer().size() > plafond:
		erreur("La partie dépasse la taille maximale autorisée.")
		return
	if DirAccess.make_dir_recursive_absolute(_dossier_parties) != OK:
		erreur("Impossible d’écrire dans le stockage local.")
		return
	var temporaire := _dossier_parties + "/." + identifiant_unique() + ".tmp"
	var f := FileAccess.open(temporaire, FileAccess.WRITE)
	if f == null:
		erreur("Impossible d’écrire dans le stockage local.")
		return
	f.store_string(contenu)
	f.flush()
	f.close()
	if DirAccess.rename_absolute(temporaire, _dossier_parties + "/" + cle) != OK:
		DirAccess.remove_absolute(temporaire)
		erreur("Impossible d’écrire dans le stockage local.")

## Le fichier d'une partie ou d'un succès, vérifié (empreinte, nom, forme) : sa fiche, ou null (une erreur si obligatoire).
static func _lire_fichier_partie(cle: String, obligatoire: bool) -> Variant:
	var chemin := _dossier_parties + "/" + cle
	var present := FileAccess.file_exists(chemin)
	if present:
		var partie := cle.begins_with("partie-")
		var plafond := TAILLE_PARTIE_MAX if partie else TAILLE_SUCCES_MAX
		var f := FileAccess.open(chemin, FileAccess.READ)
		var source := ""
		if f != null:
			if f.get_length() <= plafond:
				source = f.get_as_text()
			f.close()
		if source.length() > 65 and source[64] == "\n":
			var texte := source.substr(65)
			if empreinte(texte) == source.substr(0, 64):
				var avant := _sauver_contexte()
				var lu: Variant = lire_json(texte)
				var lisible := not e
				_restaurer_contexte(avant)
				if lisible and typeof(lu) == TYPE_DICTIONARY and typeof(lu.get("nom")) == TYPE_STRING:
					var fiche: Dictionary = lu
					if cle == _cle_partie("partie" if partie else "succes", fiche["nom"]):
						if partie:
							var version = fiche.get("version")
							if typeof(fiche.get("date")) == TYPE_STRING and est_nombre(version) and float(version) == _tronquer(float(version)) and float(version) > 0.0 and absf(float(version)) <= 9007199254740991.0 and typeof(fiche.get("etat")) == TYPE_DICTIONARY and _fiche_partie(fiche["etat"]):
								return fiche
						elif typeof(fiche.get("titre")) == TYPE_STRING and typeof(fiche.get("description")) == TYPE_STRING and (fiche["nom"] as String).length() <= 1024 and (fiche["titre"] as String).length() <= 4096 and (fiche["description"] as String).length() <= 16384:
							return {"nom": fiche["nom"], "titre": fiche["titre"], "description": fiche["description"]}
	if obligatoire:
		erreur("La partie est illisible." if present else "La partie est absente.")
	return null

## « sauvegarder etat dans la partie "départ" avec version 2 ».
static func enregistrer_partie(etat, nom, version) -> void:
	if e:
		return
	if typeof(etat) != TYPE_DICTIONARY or not _fiche_partie(etat):
		erreur("La partie doit contenir une fiche sérialisable.")
		return
	if not est_nombre(version) or float(version) != _tronquer(float(version)) or float(version) < 1.0 or float(version) > 9007199254740991.0:
		erreur("La version de la partie doit être un entier positif.")
		return
	_ecrire_partie(_cle_partie("partie", nom), {"nom": nom, "date": maintenant(), "version": float(version), "etat": copie(etat)})

## « charger la partie "départ" dans etat » : l'état gardé (une erreur si la partie manque ou est illisible).
static func lire_partie(nom):
	if e:
		return null
	var fiche: Variant = _lire_fichier_partie(_cle_partie("partie", nom), true)
	if fiche == null:
		return null
	return (fiche as Dictionary)["etat"]

static func version_partie(nom):
	if e:
		return null
	var fiche: Variant = _lire_fichier_partie(_cle_partie("partie", nom), true)
	if fiche == null:
		return null
	return (fiche as Dictionary)["version"]

static func partie_existe(nom) -> bool:
	return _lire_fichier_partie(_cle_partie("partie", nom), false) != null

static func supprimer_partie(nom) -> void:
	if e:
		return
	var chemin := _dossier_parties + "/" + _cle_partie("partie", nom)
	if FileAccess.file_exists(chemin) and DirAccess.remove_absolute(chemin) != OK:
		erreur("Impossible de supprimer la partie.")

static func _enumerer_parties(genre: String) -> Array:
	var fiches := []
	var rep := DirAccess.open(_dossier_parties)
	if rep == null:
		return fiches
	var vus := 0
	for cle in rep.get_files():
		if cle.begins_with(genre + "-") and cle.ends_with(".json"):
			vus += 1
			if vus > FICHIERS_PARTIES_MAX:
				break
			var fiche = _lire_fichier_partie(cle, false)
			if fiche != null:
				fiches.append(fiche)
	return _trier(fiches, func(a, b): return _comparer_utf16(a["nom"], b["nom"]))

## « parties sauvegardees » : le nom, la date et la version de chacune, dans l'ordre des noms.
static func parties_sauvegardees() -> Array:
	var r := []
	for fiche in _enumerer_parties("partie"):
		r.append({"nom": fiche["nom"], "date": fiche["date"], "version": fiche["version"]})
	return r

## « succes "balise" titre "Balise" avec description "…" ».
static func declarer_succes(nom, titre, description) -> void:
	if e:
		return
	_titres_succes[nom] = {"nom": nom, "titre": titre, "description": description}

static func debloquer_succes(nom) -> void:
	if e or succes_est_debloque(nom):
		return
	var succes = _titres_succes.get(nom, {"nom": nom, "titre": nom, "description": ""})
	_ecrire_partie(_cle_partie("succes", nom), succes)

static func succes_est_debloque(nom) -> bool:
	return _lire_fichier_partie(_cle_partie("succes", nom), false) != null

## « succes debloques » : chacun avec son nom, son titre et sa description.
static func succes_debloques() -> Array:
	var r := []
	for fiche in _enumerer_parties("succes"):
		r.append(copie(_titres_succes.get(fiche["nom"], fiche)))
	return r
`;
