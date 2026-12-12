/**
 * Le multijoueur pour Godot (cible Godot, étape G8) : `humalis_salons.gd`, le client des salons du serveur produit par
 * Humalis (`/humalis/salons/<nom>`), par le `WebSocketPeer` de Godot. Il suit règle par règle le module du moteur de
 * Humalis (src/cibles/commun/salons-js.ts) : même protocole, mêmes délais de reprise, même lissage des autres joueurs
 * (montrés 100 ms en arrière, entre deux états reçus), mêmes limites (état de 4 Kio, événement de 16 Kio).
 *
 * Le jeu l'avance à chaque image (`avancer`) : il lit les messages reçus, envoie l'état partagé à la cadence du salon et
 * recalcule les autres joueurs. Entrer dans un salon attend la réponse du serveur : l'événement qui le demande est une
 * tâche (humalis.gd), réveillée par un canal quand la réponse arrive.
 */
import { chaineGd } from './gdscript.js';

/** L'adresse du serveur par défaut, comme les autres cibles (le développeur la donne par --serveur). */
export const SERVEUR_PAR_DEFAUT = 'http://localhost:3000';

export function salonsGd(serveur: string = SERVEUR_PAR_DEFAUT): string {
  return String.raw`extends RefCounted
## Produit par Humalis : les salons du multijoueur, servis par le serveur Humalis (/humalis/salons/<nom>), par WebSocket.
## Une seule connexion à la fois (un salon par jeu) ; le jeu l'avance à chaque image.

const H = preload("res://humalis.gd")

## Le serveur des salons. Pour essayer un autre serveur sans recompiler : la variable d'environnement HUMALIS_SERVEUR,
## dans une construction de débogage seulement (jamais dans le jeu exporté).
const SERVEUR := ${chaineGd(serveur)}
## On montre les autres 100 ms en arrière : il y a presque toujours deux états autour de l'instant montré.
const RETARD := 100.0
const REMONTEE := 0.5
const TAILLE_ETAT := 4 * 1024
const TAILLE_EVENEMENT := 16 * 1024
const ENTIER_SUR_MAX := 9007199254740991.0
const PROFONDEUR_MAX := 6
const JOUEURS_MAX := 256
const FILE_MAX := 256
const SAUT_HORLOGE_MAX := 60000.0
const RELANCES := [500, 1000, 2000]
const DEFINITIFS := [1008, 1009, 4001, 4002, 4003, 4004, 4005]

## Le nœud racine du jeu : il reçoit les événements du salon (_evenement_salon).
var racine: Node
var serveur := SERVEUR
var connecte := false
var joueurs := []
var code := ""
var _ws: WebSocketPeer = null
var _entree_envoyee := false
var _demande := {}
var _nom = null
var _jeton = null
var _cadence := 20.0
var _refus = null
## Le canal qui réveille la tâche qui attend d'entrer (vrai, ou la raison du refus).
var _attente = null
var _fini := true
var _recu := 0.0
var _numero := 0
var _file := []
var _partage = null
var _partage_texte := ""
var _dernier_envoi := -INF
var _prochain_envoi := INF
var _essais := 0
var _relance := -1.0
var _decalage := INF
var _affiche := -INF
var _tampons := {}
var _infos := {}
var _vus := ""
var _courant = null
var _averti_clair := false


func _init(r: Node) -> void:
	racine = r
	if OS.is_debug_build() and OS.get_environment("HUMALIS_SERVEUR") != "":
		serveur = OS.get_environment("HUMALIS_SERVEUR")


## L'heure du système en millisecondes (celle du serveur : Date.now()).
static func _maintenant() -> float:
	return floorf(Time.get_unix_time_from_system() * 1000.0)


static func _est_nombre_fini(v) -> bool:
	return (typeof(v) == TYPE_INT or typeof(v) == TYPE_FLOAT) and is_finite(float(v))


static func _est_horodatage(v) -> bool:
	return _est_nombre_fini(v) and float(v) >= 0.0 and float(v) <= ENTIER_SUR_MAX


static func _est_numero(v, minimum := 0.0) -> bool:
	if not _est_nombre_fini(v):
		return false
	var n := float(v)
	return n >= minimum and n <= ENTIER_SUR_MAX and floorf(n) == n


static func _est_valeur_saine(v, profondeur := 0) -> bool:
	if profondeur > PROFONDEUR_MAX:
		return false
	var g := typeof(v)
	if g == TYPE_NIL or g == TYPE_BOOL or g == TYPE_STRING:
		return true
	if g == TYPE_INT or g == TYPE_FLOAT:
		return is_finite(float(v))
	if g == TYPE_ARRAY:
		for element in v:
			if not _est_valeur_saine(element, profondeur + 1):
				return false
		return true
	if g == TYPE_DICTIONARY:
		for cle in v:
			if typeof(cle) != TYPE_STRING or not _est_valeur_saine(v[cle], profondeur + 1):
				return false
		return true
	return false


## Entre deux états : x, y, z au prorata du temps, rotation par le plus court chemin ; le reste, l'état d'avant.
static func interpoler(echantillons: Array, t: float) -> Dictionary:
	if echantillons.is_empty():
		return {}
	var i := echantillons.size() - 1
	while i >= 0 and float(echantillons[i]["h"]) > t:
		i -= 1
	if i < 0:
		var premier = echantillons[0].get("d", {})
		return premier.duplicate(true) if typeof(premier) == TYPE_DICTIONARY else {}
	var a: Dictionary = echantillons[i]
	var da = a.get("d", {})
	if typeof(da) != TYPE_DICTIONARY:
		return {}
	if i + 1 >= echantillons.size() or float(echantillons[i + 1]["h"]) <= float(a["h"]):
		return da.duplicate(true)
	var b: Dictionary = echantillons[i + 1]
	var db = b.get("d", {})
	if typeof(db) != TYPE_DICTIONARY:
		return da.duplicate(true)
	var denom := float(b["h"]) - float(a["h"])
	if not is_finite(denom) or denom <= 0.0:
		return da.duplicate(true)
	var f := clampf((t - float(a["h"])) / denom, 0.0, 1.0)
	var r: Dictionary = da.duplicate(true)
	for cle in ["x", "y", "z"]:
		var va = da.get(cle)
		var vb = db.get(cle)
		if _est_nombre_fini(va) and _est_nombre_fini(vb):
			var fa := float(va)
			var fb := float(vb)
			var diff := fb - fa
			var melange := fa + diff * f if is_finite(diff) else fa * (1.0 - f) + fb * f
			r[cle] = melange if is_finite(melange) else fa
	var ra = da.get("rotation")
	var rb = db.get("rotation")
	if _est_nombre_fini(ra) and _est_nombre_fini(rb):
		var fra := float(ra)
		var frb := float(rb)
		var diff_r := frb - fra
		var brut := diff_r if is_finite(diff_r) else fmod(frb, 360.0) - fmod(fra, 360.0)
		var ecart := fmod(fmod(brut, 360.0) + 540.0, 360.0) - 180.0
		var rot := fra + ecart * f
		r["rotation"] = rot if is_finite(rot) else fmod(fra, 360.0) + ecart * f
	return r


static func _est_clair_distant(url: String) -> bool:
	var bas := url.to_lower()
	var reste := ""
	if bas.begins_with("http://"):
		reste = bas.substr(7)
	elif bas.begins_with("ws://"):
		reste = bas.substr(5)
	else:
		return false
	var barre := reste.find("/")
	var autorite := reste.substr(0, barre) if barre >= 0 else reste
	var hote := autorite
	if autorite.begins_with("["):
		var fin := autorite.find("]")
		hote = autorite.substr(0, fin + 1) if fin >= 0 else autorite
	else:
		var deux_points := autorite.find(":")
		if deux_points >= 0:
			hote = autorite.substr(0, deux_points)
	return hote != "localhost" and hote != "127.0.0.1" and hote != "[::1]"


func _adresse(nom_salon: String) -> String:
	var racine_ws := serveur
	if not _averti_clair and _est_clair_distant(racine_ws):
		_averti_clair = true
		push_warning("Connexion WebSocket non chiffrée vers « " + serveur + " » : utilisez https:// (wss://) pour un jeu publié.")
	if racine_ws.begins_with("http"):
		racine_ws = "ws" + racine_ws.substr(4)
	return racine_ws.trim_suffix("/") + "/humalis/salons/" + nom_salon.uri_encode()


func _envoyer_texte(objet: Dictionary) -> void:
	if _ws != null and _ws.get_ready_state() == WebSocketPeer.STATE_OPEN and _jeton != null:
		_ws.send_text(H.json(objet, false))


func _remettre() -> void:
	_entree_envoyee = false
	_jeton = null
	code = ""
	_refus = null
	_recu = 0.0
	_numero = 0
	_file = []
	_partage = null
	_partage_texte = ""
	_essais = 0
	_decalage = INF
	_affiche = -INF
	_prochain_envoi = INF
	_relance = -1.0
	_vus = ""
	_tampons.clear()
	_infos.clear()
	connecte = false
	joueurs = []


func _ouvrir(demande: Dictionary) -> void:
	_demande = demande
	_entree_envoyee = false
	_ws = WebSocketPeer.new()
	if _ws.connect_to_url(_adresse(str(_nom))) != OK:
		var ws := _ws
		_fermeture(ws, 1006, "")


## Un message du serveur : le JSON lu par humalis.gd (le lecteur de Godot arrondit mal certains nombres à beaucoup de
## chiffres), sans toucher à l'erreur en cours du jeu ; null s'il est illisible.
static func _lire(texte: String):
	if H.e:
		return null
	var lu = H.lire_json(texte)
	if H.e:
		H.e = false
		H.e_raison = ""
		return null
	return lu


func _accuser(a) -> void:
	if _est_numero(a, 0.0):
		var gardes := []
		var seuil := float(a)
		for m in _file:
			if float(m["s"]) > seuil:
				gardes.append(m)
		_file = gardes


func _recevoir(m) -> void:
	if typeof(m) != TYPE_DICTIONARY:
		return
	var genre = m.get("t")
	if typeof(genre) != TYPE_STRING:
		return
	match genre:
		"entre":
			var jeton = m.get("jeton")
			if typeof(jeton) != TYPE_STRING or jeton == "" or jeton.length() >= 2048:
				return
			_jeton = jeton
			var c = m.get("code", "")
			code = c if typeof(c) == TYPE_STRING and c.length() <= 64 else ""
			var cad = m.get("cadence", 20)
			_cadence = clampf(float(cad), 1.0, 120.0) if _est_nombre_fini(cad) and float(cad) > 0.0 else 20.0
			_essais = 0
			if _recu == 0.0:
				var s0 = m.get("s", 0)
				_recu = float(s0) if _est_numero(s0, 0.0) else 0.0
			_accuser(m.get("a"))
			if _ws != null and _ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
				for ev in _file:
					_ws.send_text(H.json(ev, false))
			connecte = true
			_prochain_envoi = _maintenant() + roundf(1000.0 / _cadence)
			if _attente != null:
				var attente = _attente
				_attente = null
				H.envoyer(attente, true)
		"etats":
			if not connecte or not _est_horodatage(m.get("h")):
				return
			var liste_j = m.get("j", [])
			if typeof(liste_j) != TYPE_ARRAY:
				return
			var h := float(m["h"])
			var local := _maintenant()
			var ecart: float = local - h
			if not is_finite(_decalage) or absf(ecart - _decalage) > SAUT_HORLOGE_MAX:
				_decalage = ecart
				_affiche = local - _decalage - RETARD
			else:
				_decalage = ecart if ecart < _decalage else minf(ecart, _decalage + REMONTEE)
			var presents := {}
			var limite := mini(liste_j.size(), JOUEURS_MAX)
			for idx in limite:
				var j = liste_j[idx]
				if typeof(j) != TYPE_DICTIONARY:
					continue
				var id = j.get("id")
				if typeof(id) != TYPE_STRING or id == "" or id.length() > 128:
					continue
				var d = j.get("d", {})
				if typeof(d) != TYPE_DICTIONARY or not _est_valeur_saine(d):
					continue
				presents[id] = true
				var tampon: Array = _tampons.get(id, [])
				tampon.append({"h": h, "d": d})
				if tampon.size() > 64:
					tampon = tampon.slice(tampon.size() - 64)
				_tampons[id] = tampon
				var nom_j = j.get("nom")
				var lat = j.get("latence")
				var conn = j.get("connecte")
				_infos[id] = {
					"id": id,
					"nom": nom_j.substr(0, 80) if typeof(nom_j) == TYPE_STRING else "",
					"latence": maxi(0, int(roundf(float(lat)))) if _est_nombre_fini(lat) else 0,
					"connecte": conn if typeof(conn) == TYPE_BOOL else true,
				}
			for id in _infos.keys():
				if not presents.has(id):
					_infos.erase(id)
					_tampons.erase(id)
			_accuser(m.get("a"))
		"ev":
			if not connecte or not _est_numero(m.get("s"), 1.0):
				return
			var nom_ev = m.get("n")
			if typeof(nom_ev) != TYPE_STRING or nom_ev == "" or nom_ev.length() > 128:
				return
			var donnees = m.get("d", {})
			if donnees == null:
				donnees = {}
			if typeof(donnees) != TYPE_DICTIONARY or not _est_valeur_saine(donnees):
				return
			var s_ev := float(m["s"])
			if s_ev <= _recu:
				return
			_recu = s_ev
			var de_ev = m.get("de", "")
			var avant = _courant
			_courant = {"n": nom_ev, "d": donnees, "de": de_ev if typeof(de_ev) == TYPE_STRING and de_ev.length() <= 128 else ""}
			if racine != null:
				racine._evenement_salon(nom_ev)
			_courant = avant
		"ping":
			if connecte and _est_horodatage(m.get("h")):
				_envoyer_texte({"t": "pong", "h": float(m["h"])})
		"refus":
			var r_texte = m.get("raison", "")
			_refus = {"raison": r_texte.substr(0, 512) if typeof(r_texte) == TYPE_STRING else ""}


func _fermeture(ws: WebSocketPeer, code_fermeture: int, raison_fermeture: String) -> void:
	if ws != _ws:
		return
	_ws = null
	connecte = false
	var definitif: bool = _fini or _refus != null or code_fermeture in DEFINITIFS or _jeton == null
	if definitif:
		var raison: String
		if _refus != null:
			raison = str(_refus.get("raison", ""))
		elif _jeton != null:
			raison = raison_fermeture if raison_fermeture != "" else "le salon a fermé la connexion"
		else:
			raison = "le serveur des salons ne répond pas"
		var attente = _attente
		_attente = null
		_remettre()
		_nom = null
		_fini = true
		if attente != null:
			H.envoyer(attente, raison)
		return
	# Une coupure : on revient avec le jeton, 0,5 s puis 1 s, 2 s, puis toutes les 5 s (le serveur garde la place 15 s).
	var delai: float = RELANCES[_essais] if _essais < RELANCES.size() else 5000.0
	_essais += 1
	_relance = _maintenant() + delai


func _envoyer_etat() -> void:
	if _partage == null:
		return
	var texte := H.json(_partage, false)
	var maintenant := _maintenant()
	if texte == _partage_texte and maintenant - _dernier_envoi < 1000.0:
		return
	_partage_texte = texte
	_dernier_envoi = maintenant
	_envoyer_texte({"t": "etat", "d": _partage})


## À chaque image : les messages reçus, l'état partagé à la cadence du salon, les autres joueurs lissés.
func avancer() -> void:
	var maintenant := _maintenant()
	if _relance >= 0.0 and maintenant >= _relance and _nom != null:
		_relance = -1.0
		_ouvrir({"reprise": {"jeton": _jeton, "recu": _recu}})
	if _ws != null:
		var ws := _ws
		ws.poll()
		var etat := ws.get_ready_state()
		if etat == WebSocketPeer.STATE_OPEN and not _entree_envoyee:
			_entree_envoyee = true
			var entree := {"t": "entrer"}
			entree.merge(_demande)
			ws.send_text(H.json(entree, false))
		while ws == _ws and ws.get_available_packet_count() > 0:
			_recevoir(_lire(ws.get_packet().get_string_from_utf8()))
		if ws == _ws and etat == WebSocketPeer.STATE_CLOSED:
			_fermeture(ws, ws.get_close_code(), ws.get_close_reason())
	if connecte and maintenant >= _prochain_envoi:
		_prochain_envoi = maintenant + roundf(1000.0 / _cadence)
		_envoyer_etat()
	_image(maintenant)


func _image(maintenant: float) -> void:
	if not is_finite(_decalage):
		return
	_affiche = maxf(_affiche, maintenant - _decalage - RETARD)
	var t := _affiche
	var liste := []
	for id in _infos:
		var tampon: Array = _tampons.get(id, [])
		while tampon.size() > 2 and tampon[1]["h"] <= t - 1000.0:
			tampon.pop_front()
		var j := interpoler(tampon, t)
		var info: Dictionary = _infos[id]
		for cle in info:
			j[cle] = info[cle]
		liste.append(j)
	var texte := H.json(liste, false)
	if texte != _vus:
		_vus = texte
		joueurs = liste


## « creer un salon "circuit" », « rejoindre le salon "circuit" [avec code c] » : attend la réponse du serveur ; un refus
## (salon plein, code inconnu, entrée refusée) est une erreur qu'« essayer » rattrape.
func entrer(nom_salon: String, demande: Dictionary) -> void:
	if H.e:
		return
	if _nom != null:
		quitter()
	_nom = nom_salon
	_fini = false
	var attente = H.canal()
	_attente = attente
	_ouvrir(demande)
	var reponse = await H.recevoir(attente)
	if H.e:
		return
	if typeof(reponse) == TYPE_STRING:
		H.erreur(reponse)


func rejoindre(nom_salon: String, code_salon = null) -> void:
	if code_salon == null:
		await entrer(nom_salon, {"mode": "ouvert"})
	else:
		await entrer(nom_salon, {"mode": "code", "code": H.en_texte(code_salon)})


func creer(nom_salon: String) -> void:
	await entrer(nom_salon, {"mode": "creer"})


## « quitter le salon ».
func quitter() -> void:
	if H.e or _nom == null:
		return
	_fini = true
	var ws := _ws
	if ws != null and ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
		ws.send_text("{\"t\":\"quitter\"}")
	var attente = _attente
	_attente = null
	_remettre()
	_ws = null
	_nom = null
	if ws != null:
		ws.close(1000)
	if attente != null:
		H.envoyer(attente, "vous avez quitté le salon")


func _dans_un_salon(phrase: String) -> bool:
	if _nom == null:
		H.erreur("« " + phrase + " » : rejoignez un salon d'abord.")
		return false
	return true


## « partager v avec le salon » : la dernière fiche part à la cadence du salon.
func partager(valeur) -> void:
	if H.e or not _dans_un_salon("partager … avec le salon"):
		return
	if typeof(valeur) != TYPE_DICTIONARY:
		H.erreur("« partager … avec le salon » attend une fiche.")
		return
	if H.json(valeur, false).to_utf8_buffer().size() > TAILLE_ETAT:
		H.erreur("la fiche partagée dépasse 4 Kio : partagez seulement ce que les autres doivent voir.")
		return
	_partage = H.copie(valeur)


## « envoyer evenement "x" avec v au salon » : fiable et dans l'ordre (gardé jusqu'à l'accusé du serveur).
func envoyer(nom_evenement: String, valeur = null) -> void:
	if H.e or not _dans_un_salon("envoyer evenement … au salon"):
		return
	_numero += 1
	var ev := {"t": "ev", "n": nom_evenement, "d": {} if valeur == null else H.copie(valeur), "s": float(_numero)}
	if H.json(ev, false).to_utf8_buffer().size() > TAILLE_EVENEMENT:
		_numero -= 1
		H.erreur("l'événement « " + nom_evenement + " » dépasse 16 Kio.")
		return
	if _file.size() >= FILE_MAX:
		_file.pop_front()
	_file.append(ev)
	if _ws != null and _ws.get_ready_state() == WebSocketPeer.STATE_OPEN and _jeton != null:
		_ws.send_text(H.json(ev, false))


## Dans « quand un evenement … arrive » : la fiche reçue et son expéditeur.
func evenement():
	return H.copie(_courant.get("d", {})) if _courant != null else {}


func expediteur() -> String:
	return str(_courant.get("de", "")) if _courant != null else ""


## La partie s'arrête (la fenêtre se ferme) : le salon est quitté proprement.
func fermer() -> void:
	if _nom != null:
		quitter()
	racine = null
`;
}
