/**
 * humalis.gd : les tâches, les canaux et les suites (cible Godot), avec la même sémantique que le programme Node et
 * que la cible C (src/cibles/c/execution-taches.ts, dont l'ordonnanceur est porté règle par règle) :
 *
 * - une tâche travaille à côté ; elle avance chaque fois que les autres attendent ;
 * - « envoyer » ne fait jamais attendre ; « recevoir » attend une valeur (une erreur si le canal est fermé et vide) ;
 *   « pour chaque v dans m » finit à la fermeture du canal ;
 * - « arreter t » arrête la tâche à sa prochaine attente (elle est réveillée si elle attend un canal) ;
 * - « avec relance 3 fois » : une erreur la relance, au plus 3 fois ;
 * - l'erreur d'une tâche que personne n'attend est dite à la fin, et le programme rend 1 ;
 * - un programme qui attend ce qui n'arrivera jamais le dit, et rend 1.
 *
 * Chaque tâche est une coroutine de GDScript (`await`), pas un fil d'exécution : un seul pilote (`_piloter`) choisit
 * la tâche suivante et la reprend ; elle rend la main à sa prochaine attente. Les coroutines n'ont pas la petite pile
 * des fils de Godot et s'exportent partout, web compris. Chaque tâche garde sa propre erreur en cours (`H.e`, la
 * raison, la ligne) : le pilote la range quand la tâche rend la main et la remet quand elle reprend.
 *
 * Une suite (« rend suite de … », « produire ») est une coroutine reprise par celui qui la parcourt : « produire » lui
 * rend la valeur et attend la demande suivante. Une suite qui attend (un canal, une tâche, une durée) n'est pas encore
 * traduite (refusée à la compilation).
 */
export const TACHES_GD = String.raw`
# ─── Les tâches et les canaux ──────────────────────────────────────────────
# Le même ordonnanceur que la cible C : les tâches prêtes passent dans l'ordre où elles le sont devenues ; quand
# aucune n'est prête, les durées (« attendre 5 millisecondes ») s'écoulent.

const _T_PRETE := 0
const _T_COURT := 1
const _T_CANAL := 2
const _T_TACHE := 3
const _T_DORT := 4
const _T_CALME := 5
const _T_FINIE := 6
const _R_RIEN := 0
const _R_VALEUR := 1
const _R_FINI := 2
const _R_ARRET := 3
const _R_FORCE := 4

## Une tâche (« lancer tache f(x) dans t » : la valeur de t), ou la partie principale (le programme, ou le jeu).
class Tache extends RefCounted:
	## Le pilote la reprend par ce signal (émis par humalis.gd, attendu par la tâche).
	@warning_ignore("unused_signal")
	signal tour
	var etat := 0
	var reveil := 0
	var attendue = null
	var canal = null
	var recu = null
	var echeance := 0.0
	var ordre := 0
	var tour_reveil := 0
	var reveil_differe := false
	var principale := false
	var arretee := false
	var attendue_par_quelqu_un := false
	var quitte := false
	var code := 0
	## L'erreur qui l'a arrêtée (un texte), ou null, et sa ligne.
	var raison = null
	var ligne_erreur := 0
	## Un événement d'un jeu qui attend (« quand l'utilisateur clique sur … ») : son erreur est dite dès qu'il finit.
	var evenement := false
	var nom := ""
	var ligne := 0
	var relances := 0
	var corps: Callable
	var valeurs := []
	var demarree := false
	## Son erreur en cours et sa ligne, rangées pendant qu'elle attend.
	var contexte := []

## Un canal (« variable m = canal »).
class Canal extends RefCounted:
	var valeurs := []
	var ferme := false
	## Les tâches qui attendent une valeur, dans l'ordre.
	var attente := []

## Une suite (« rend suite de … ») : sa coroutine, reprise à chaque demande ; ou une liste parcourue une à une.
class Suite extends RefCounted:
	@warning_ignore("unused_signal")
	signal reprise
	var corps: Callable
	var valeurs := []
	var liste = null
	var position := 0
	var demarree := false
	var terminee := false
	var fermee := false
	var a_valeur := false
	var valeur = null
	var raison = null
	var ligne_erreur := 0
	var quitte := false
	var code := 0

## « arreter t », la fin du programme : la tâche remonte comme une erreur qu'aucun « essayer » n'arrête, sans rien dire.
static var arret := false
## La valeur lue par la dernière boucle sur un canal ou une suite.
static var recu = null
## La suite dont la coroutine tourne (celle à qui « produire » rend sa valeur).
static var suite_courante = null

static var _principale = null
static var _courante = null
## La dernière tâche reprise : le tour change quand une autre prend la main.
static var _derniere = null
static var _pretes := []
static var _taches := []
static var _suites := []
static var _ordre_dodo := 0
static var _tour := 0
static var _bloque := false
static var _extinction := false
## Dans un jeu, la partie principale est la boucle des images : quand rien n'est prêt, le pilote lui rend la main
## au lieu de dormir (les durées s'écoulent d'une image à l'autre).
static var _dans_un_jeu := false

static func _horloge_ms() -> float:
	return Time.get_ticks_usec() / 1000.0

static func _sauver_contexte() -> Array:
	return [e, e_raison, e_ligne, quitte, code_quitter, ligne, arret, suite_courante]

static func _restaurer_contexte(c: Array) -> void:
	if c.is_empty():
		_contexte_neuf()
		return
	e = c[0]
	e_raison = c[1]
	e_ligne = c[2]
	quitte = c[3]
	code_quitter = c[4]
	ligne = c[5]
	arret = c[6]
	suite_courante = c[7]

static func _contexte_neuf() -> void:
	e = false
	e_raison = ""
	e_ligne = 0
	quitte = false
	code_quitter = 0
	ligne = 0
	arret = false
	suite_courante = null

## L'erreur en cours est oubliée (la tâche a fini, ou recommence).
static func _effacer_erreur() -> void:
	e = false
	e_raison = ""
	quitte = false
	arret = false

## La tâche s'arrête ici : elle remonte jusqu'à son bas, sans erreur.
static func _remonter_au_bas() -> void:
	if e and not quitte:
		e_raison = ""
	e = true
	arret = true

static func _ordonnanceur_debut(dans_un_jeu: bool) -> void:
	_principale = Tache.new()
	_principale.principale = true
	_principale.demarree = true
	_principale.etat = _T_COURT
	_principale.nom = "programme"
	_courante = _principale
	_derniere = _principale
	_pretes = []
	_taches = []
	_suites = []
	_ordre_dodo = 0
	_tour = 0
	_bloque = false
	_extinction = false
	_dans_un_jeu = dans_un_jeu
	arret = false
	recu = null
	suite_courante = null

static func _rendre_prete(t, reveil: int) -> void:
	t.etat = _T_PRETE
	t.reveil = reveil
	t.reveil_differe = false
	_pretes.append(t)

## Une tâche qui attendait (une valeur, une autre tâche) est prête ; elle passera après celle qui cède sans attendre.
static func _reveiller(t, reveil: int) -> void:
	_rendre_prete(t, reveil)
	t.reveil_differe = true
	t.tour_reveil = _tour

static func _canal_retirer(c, t) -> void:
	c.attente.erase(t)

## La tâche qui dort et dont l'échéance est la plus proche (à égalité, la première endormie) ; jusqu'à « avant » si
## « avant » est donné.
static func _dormeuse(avant: float, borne: bool):
	var dort = null
	var candidates := [_principale]
	candidates.append_array(_taches)
	for t in candidates:
		if t.etat != _T_DORT or (borne and t.echeance > avant):
			continue
		if dort == null or t.echeance < dort.echeance or (t.echeance == dort.echeance and t.ordre < dort.ordre):
			dort = t
	return dort

## Les tâches dont la durée est passée, prêtes dans l'ordre de leur échéance.
static func _reveiller_les_echues(instant: float) -> void:
	while true:
		var prochaine = _dormeuse(instant, true)
		if prochaine == null:
			return
		_rendre_prete(prochaine, _R_RIEN)

## La prochaine tâche à tourner : une prête ; sinon, la durée la plus proche s'écoule ; sinon, le programme est bloqué.
static func _prochaine():
	while true:
		if not _pretes.is_empty():
			return _pretes.pop_front()
		if _dans_un_jeu and _principale.etat == _T_CALME:
			# Dans un jeu, rien n'est prêt : la boucle des images reprend (les durées s'écouleront entre deux images).
			_principale.reveil = _R_RIEN
			return _principale
		var dort = _dormeuse(0.0, false)
		if dort != null:
			var restant: float = dort.echeance - _horloge_ms()
			if restant > 0.0:
				OS.delay_usec(int(ceilf(restant * 1000.0)))
			_reveiller_les_echues(_horloge_ms())
			if _pretes.is_empty():
				_rendre_prete(dort, _R_RIEN)
			continue
		# Plus rien de prêt, plus rien qui dort : le programme a fini, ou il attend ce qui n'arrivera jamais.
		if _principale.etat == _T_CALME:
			_principale.reveil = _R_RIEN
			return _principale
		_bloque = true
		if _principale.etat == _T_CANAL and _principale.canal != null:
			_canal_retirer(_principale.canal, _principale)
			_principale.canal = null
		_principale.reveil = _R_FORCE
		return _principale

## Le pilote : reprend la tâche suivante tant que la partie principale n'est pas calme et seule.
static func _piloter() -> void:
	while true:
		var s = _prochaine()
		if s == _principale and _principale.etat == _T_CALME:
			_courante = s
			if s != _derniere:
				_tour += 1
			_derniere = s
			s.etat = _T_COURT
			return
		_reprendre(s)

## Donne la main à s : sa coroutine démarre, ou reprend ; elle la rend à sa prochaine attente (ou à sa fin).
static func _reprendre(s) -> void:
	_courante = s
	s.etat = _T_COURT
	if s != _derniere:
		_tour += 1
	_derniere = s
	_restaurer_contexte(s.contexte)
	if not s.demarree:
		s.demarree = true
		_vie_tache(s)
	else:
		s.tour.emit()
	s.contexte = _sauver_contexte()

## Une attente qui ne bloque pas (« await » d'une valeur déjà là) : les autres tâches prêtes passent d'abord.
static func _ceder() -> void:
	var autre := false
	for t in _pretes:
		if not (t.reveil_differe and t.tour_reveil == _tour):
			autre = true
			break
	if not autre:
		return
	var moi = _courante
	_rendre_prete(moi, _R_RIEN)
	await moi.tour

## Réveillée : la fin du programme la force à finir, « arreter » l'arrête.
static func _apres_reveil(moi) -> void:
	if moi.reveil == _R_FORCE or (_extinction and not moi.principale):
		_remonter_au_bas()
	elif moi.reveil == _R_ARRET:
		_remonter_au_bas()

## Une tâche arrêtée s'arrête à sa prochaine attente.
static func _verifier_arret() -> void:
	if not _courante.principale and _courante.arretee:
		_remonter_au_bas()

static func _executer_tache(t) -> void:
	var essai := 0
	while true:
		# Chaque essai commence quand les autres ont eu leur tour (await Promise.resolve()).
		if essai > 0:
			await _ceder()
		_verifier_arret()
		if not e:
			await t.corps.callv(t.valeurs)
		if not e:
			return
		# Arrêtée (« arreter t », la fin du programme) : elle finit sans erreur.
		if arret or t.arretee:
			_effacer_erreur()
			return
		if quitte or essai >= t.relances:
			t.quitte = quitte
			t.code = code_quitter
			if not quitte:
				t.raison = e_raison
				t.ligne_erreur = e_ligne
			_effacer_erreur()
			return
		_effacer_erreur()
		essai += 1

## La vie d'une tâche : son travail, puis celles qui l'attendaient sont prêtes.
static func _vie_tache(t) -> void:
	if not _extinction:
		await _executer_tache(t)
	_effacer_erreur()
	t.etat = _T_FINIE
	# Dans un jeu, l'erreur d'une tâche que personne n'attend est dite aussitôt (le jeu continue), comme sur le web.
	if _dans_un_jeu and t.raison != null and (t.evenement or not t.attendue_par_quelqu_un):
		if t.ligne_erreur > 0:
			printerr("Erreur, ligne %d : %s" % [t.ligne_erreur, t.raison])
		else:
			printerr("Erreur : %s" % t.raison)
		t.attendue_par_quelqu_un = true
	if t.quitte and t.evenement:
		_quitter_le_jeu = true
		_code_du_jeu = t.code
	if _principale.etat == _T_TACHE and _principale.attendue == t:
		_reveiller(_principale, _R_RIEN)
	for x in _taches:
		if x.etat == _T_TACHE and x.attendue == t:
			_reveiller(x, _R_RIEN)
	# Un événement d'un jeu fini : personne ne l'attendra, il quitte la liste (un jeu en lance à chaque clic).
	if t.evenement:
		_taches.erase(t)
		t.valeurs = []
		t.contexte = []

static func _tache_lue(mot: String, v):
	if not (v is Tache):
		erreur("« %s » attend une tâche (lancer tache compter(10) dans t) ; %s n'en est pas une." % [mot, extrait(v)])
		return null
	return v

## « lancer tache f(x) » : la tâche est prête, et partira quand la partie en cours attendra.
static func lancer_tache(nom: String, ligne_lancee: int, relances: int, corps: Callable, valeurs: Array):
	if e:
		return null
	if _principale == null:
		_ordonnanceur_debut(false)
	var t := Tache.new()
	t.nom = nom
	t.ligne = ligne_lancee
	t.relances = relances
	t.corps = corps
	for v in valeurs:
		t.valeurs.append(copie(v))
	_taches.append(t)
	_rendre_prete(t, _R_RIEN)
	return t

## « attendre t ».
static func attendre_tache(v) -> void:
	if e:
		return
	var t = _tache_lue("attendre", v)
	if e:
		return
	t.attendue_par_quelqu_un = true
	_verifier_arret()
	if e:
		return
	var moi = _courante
	if t.etat != _T_FINIE:
		moi.etat = _T_TACHE
		moi.attendue = t
		await moi.tour
		moi.attendue = null
		_apres_reveil(moi)
		if e:
			return
	else:
		await _ceder()
	_verifier_arret()
	if e:
		return
	if t.quitte:
		quitter(t.code)
		return
	if t.raison != null:
		erreur(t.raison)

## « arreter t ».
static func arreter_tache(v) -> void:
	if e:
		return
	var t = _tache_lue("arreter", v)
	if e:
		return
	t.arretee = true
	if t.etat == _T_CANAL:
		_canal_retirer(t.canal, t)
		t.canal = null
		_rendre_prete(t, _R_ARRET)

## « canal ».
static func canal() -> Canal:
	return Canal.new()

static func _canal_lu(mot: String, v):
	if not (v is Canal):
		erreur("« %s » attend un canal (variable m = canal) ; %s n'en est pas un." % [mot, extrait(v)])
		return null
	return v

## « envoyer v dans m » : jamais d'attente ; la première tâche qui attend reçoit la valeur.
static func envoyer(m, valeur) -> void:
	if e:
		return
	var c = _canal_lu("envoyer … dans", m)
	if e:
		return
	if c.ferme:
		erreur("« envoyer … dans » : ce canal est fermé, il ne reçoit plus rien.")
		return
	_verifier_arret()
	if e:
		return
	var v = copie(valeur)
	if not c.attente.is_empty():
		var t = c.attente.pop_front()
		t.canal = null
		t.recu = v
		_reveiller(t, _R_VALEUR)
		return
	c.valeurs.append(v)

## La prochaine valeur du canal : [vrai, valeur], ou [faux, null] quand il est fermé et vide.
static func _prochaine_valeur(c) -> Array:
	_verifier_arret()
	if e:
		return [false, null]
	if not c.valeurs.is_empty():
		var lue = c.valeurs.pop_front()
		await _ceder()
		return [true, lue]
	if c.ferme:
		await _ceder()
		return [false, null]
	var moi = _courante
	moi.etat = _T_CANAL
	moi.canal = c
	c.attente.append(moi)
	await moi.tour
	_apres_reveil(moi)
	if e:
		return [false, null]
	if moi.reveil == _R_VALEUR:
		var lue = moi.recu
		moi.recu = null
		return [true, lue]
	return [false, null]

## « recevoir v depuis m ».
static func recevoir(m):
	if e:
		return null
	var c = _canal_lu("recevoir … depuis", m)
	if e:
		return null
	var r: Array = await _prochaine_valeur(c)
	if e:
		return null
	if not r[0]:
		erreur("« recevoir … depuis » : ce canal est fermé et vide, plus rien n'y arrivera.")
		return null
	return r[1]

## « pour chaque v dans m » sur un canal (ou une liste) : vrai et la valeur dans H.recu, faux à la fin.
static func canal_suivant(source, position: Array) -> bool:
	if e:
		return false
	if typeof(source) == TYPE_ARRAY:
		if position[0] >= source.size():
			return false
		recu = copie(source[position[0]])
		position[0] += 1
		return true
	var c = _canal_lu("pour chaque … dans", source)
	if e:
		return false
	var r: Array = await _prochaine_valeur(c)
	if e or not r[0]:
		return false
	recu = r[1]
	return true

## « fermer m » : celles qui attendaient une valeur sont réveillées, sans valeur.
static func fermer_canal(m) -> void:
	if e:
		return
	var c = _canal_lu("fermer", m)
	if e:
		return
	c.ferme = true
	while not c.attente.is_empty():
		var t = c.attente.pop_front()
		t.canal = null
		_reveiller(t, _R_FINI)

## « attendre 2 secondes » : la tâche dort ; les autres avancent pendant ce temps.
static func attendre(millisecondes) -> void:
	if e:
		return
	var ms := en_double(millisecondes)
	if not is_finite(ms) or ms < 0.0:
		erreur("« attendre » : la durée est un nombre positif ; %s n'en est pas un." % extrait(millisecondes))
		return
	if _principale == null:
		_ordonnanceur_debut(false)
	var moi = _courante
	moi.etat = _T_DORT
	moi.echeance = _horloge_ms() + ms
	moi.ordre = _ordre_dodo
	_ordre_dodo += 1
	await moi.tour
	_apres_reveil(moi)
	# Une tâche arrêtée pendant qu'elle dormait s'arrête à son réveil.
	_verifier_arret()

# ─── Les tâches dans un jeu ────────────────────────────────────────────────
# La partie principale est la boucle des images de Godot : elle ne s'arrête jamais pour attendre. Un événement qui
# attend (une durée, un canal, la réponse du serveur des salons) est une tâche ; après chaque événement et à chaque
# image, le pilote fait avancer les tâches prêtes (et celles dont la durée est passée), puis rend la main au jeu.

## « quitter avec le code … » dans un événement qui attend : le jeu se ferme à la fin de l'image.
static var _quitter_le_jeu := false
static var _code_du_jeu := 0

static func demarrer_jeu() -> void:
	_ordonnanceur_debut(true)
	_principale.etat = _T_CALME
	_quitter_le_jeu = false

## « quand l'utilisateur clique sur … » qui attend : une tâche, qui part au prochain passage du pilote.
## Le nombre de tâches que l'ordonnanceur garde (pour les essais : les événements finis n'y restent pas).
static func taches_gardees() -> int:
	return _taches.size()

static func lancer_evenement(corps: Callable, titre: String, ligne_lancee: int) -> void:
	var avant := _sauver_contexte()
	_contexte_neuf()
	var t = lancer_tache(titre, ligne_lancee, 0, corps, [])
	t.evenement = true
	t.attendue_par_quelqu_un = true
	_restaurer_contexte(avant)

## Les tâches prêtes avancent jusqu'à ce qu'elles attendent toutes ; l'erreur en cours du jeu est gardée à part.
static func piloter_jeu() -> void:
	if _principale == null or not _dans_un_jeu:
		return
	var avant := _sauver_contexte()
	_reveiller_les_echues(_horloge_ms())
	if not _pretes.is_empty():
		_principale.etat = _T_CALME
		_piloter()
		_principale.etat = _T_CALME
	_restaurer_contexte(avant)
	if _quitter_le_jeu:
		quitter(_code_du_jeu)

## Le programme a fini (ou s'est arrêté) : les tâches qui travaillent encore finissent leur travail ; l'erreur d'une
## tâche que personne n'a attendue est dite ; puis celles qui attendent encore sont arrêtées.
static func _ordonnanceur_fin(code: int) -> int:
	_principale.etat = _T_CALME
	_piloter()
	for t in _taches:
		if t.raison == null or t.attendue_par_quelqu_un or t.quitte:
			continue
		printerr("Erreur dans la tâche « %s » (lancée ligne %d) : %s" % [t.nom, t.ligne, t.raison])
		code = 1
	if _bloque:
		printerr("Erreur : le programme attend encore, et plus rien ne peut arriver (un canal vide que personne ne remplit, une tâche qui ne finit pas). Fermez le canal avec « fermer », ou envoyez-y ce qui est attendu.")
		code = 1
	# Celles qui attendent encore (un canal vide, une tâche) : réveillées pour finir sans rien faire de plus.
	_extinction = true
	for t in _taches:
		if t.etat == _T_CANAL and t.canal != null:
			_canal_retirer(t.canal, t)
			t.canal = null
		if t.etat == _T_CANAL or t.etat == _T_TACHE or t.etat == _T_DORT:
			_rendre_prete(t, _R_FORCE)
	_principale.etat = _T_CALME
	_piloter()
	_fermer_les_suites()
	_contexte_neuf()
	for t in _taches:
		t.attendue = null
		t.canal = null
		t.valeurs = []
		t.contexte = []
	_taches = []
	_pretes = []
	_principale = null
	_courante = null
	_derniere = null
	recu = null
	return code

# ─── Les suites paresseuses ────────────────────────────────────────────────

## « pairs(10) » : la suite ; sa coroutine ne part qu'à la première demande.
static func suite_creer(corps: Callable, valeurs: Array):
	if e:
		return null
	var s := Suite.new()
	s.corps = corps
	for v in valeurs:
		s.valeurs.append(copie(v))
	return s

## Ce que parcourt « pour chaque … dans » une suite : une suite, ou une liste (« lignes du fichier »).
static func suite_de(v):
	if typeof(v) == TYPE_ARRAY:
		var s := Suite.new()
		s.liste = v
		return s
	return v

static func _vie_suite(s) -> void:
	await s.corps.callv(s.valeurs)
	if e:
		if arret or s.fermee:
			pass
		elif quitte:
			s.quitte = true
			s.code = code_quitter
		else:
			s.raison = e_raison
			s.ligne_erreur = e_ligne
	s.terminee = true

## La coroutine de la suite tourne jusqu'à sa prochaine valeur (ou sa fin) ; l'erreur en cours de celui qui la
## parcourt est gardée à part pendant ce temps.
static func _reprendre_suite(s) -> void:
	var avant := _sauver_contexte()
	_contexte_neuf()
	suite_courante = s
	s.a_valeur = false
	if not s.demarree:
		s.demarree = true
		_suites.append(s)
		_vie_suite(s)
	else:
		s.reprise.emit()
	_restaurer_contexte(avant)

## « pour chaque n dans pairs(10) » : vrai et la valeur dans H.recu, faux à la fin (l'erreur de la suite remonte ici).
static func suite_suivant(s) -> bool:
	if e:
		return false
	if not (s is Suite):
		erreur("« pour chaque … dans » attend une suite ; %s n'en est pas une." % extrait(s))
		return false
	if s.liste != null:
		if s.fermee or s.position >= s.liste.size():
			return false
		recu = copie(s.liste[s.position])
		s.position += 1
		return true
	if s.fermee:
		return false
	if not s.terminee:
		_reprendre_suite(s)
		if s.a_valeur:
			s.a_valeur = false
			recu = s.valeur
			s.valeur = null
			return true
	if s.quitte:
		s.quitte = false
		quitter(s.code)
		return false
	if s.raison != null:
		var raison: String = s.raison
		s.raison = null
		if s.ligne_erreur > 0:
			ligne = s.ligne_erreur
		erreur(raison)
	return false

## « produire v » : la valeur va à celui qui parcourt la suite, et la coroutine attend la demande suivante.
static func produire(v) -> void:
	if e:
		return
	var s = suite_courante
	if s == null:
		erreur("« produire » ne peut s'exécuter que dans une suite.")
		return
	if s.fermee:
		_remonter_au_bas()
		return
	s.valeur = copie(v)
	s.a_valeur = true
	var moi := _sauver_contexte()
	await s.reprise
	_restaurer_contexte(moi)
	if s.fermee:
		_remonter_au_bas()

## La boucle a fini (ou s'arrête, ou rend) : la coroutine de la suite remonte sans rien faire de plus.
static func suite_fermer(s) -> void:
	if not (s is Suite):
		return
	s.fermee = true
	if s.liste == null and s.demarree and not s.terminee:
		_reprendre_suite(s)

static func _fermer_les_suites() -> void:
	for s in _suites:
		suite_fermer(s)
	_suites = []
`;
