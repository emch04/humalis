/**
 * Le son 3D des scènes dans Godot (`humalis_son3d.gd`, cible Godot, étape G6) : « son "riviere.wav" a 12, 0, -20 en
 * boucle avec portee 40 metres », « son "moteur.wav" sur voiture », « acoustique "grotte" avec murs qui etouffent le
 * son », « jouer le son "cloche.wav" depuis cloche ».
 *
 * Comme sur les autres plateformes, le moteur ne fait que la direction (le `AudioStreamPlayer3D` de Godot, entendu
 * depuis la caméra, sa baisse avec la distance et son Doppler coupés) ; Humalis calcule le reste avec les formules
 * communes (src/cibles/commun/son3d.ts), recopiées ici : la baisse avec la distance, le Doppler estimé des vitesses de
 * la source et de la caméra, l'étouffement derrière un mur (un rayon de la physique dix fois par seconde, lissé en
 * 0,15 s) et l'acoustique du lieu. Les valeurs voulues sont celles du moteur de Humalis, pas à pas ; les glissements
 * (setTargetAtTime du web) sont refaits pas à pas, avec les mêmes temps.
 *
 * Ce que Godot n'a pas : la réverbération par convolution du web. L'acoustique passe par un `AudioEffectReverb` sur un
 * bus « Humalis » (la durée du lieu en taille de pièce, sa force en part « humide ») : même force, autre traîne.
 */
import {
  ACOUSTIQUES, COUPURE_LIBRE, COUPURE_OCCLUSION, DOPPLER_MAX, DOPPLER_MIN, FONDU_ARRET_SON, GAIN_OCCLUSION, HUMIDE_MAX,
  LISSAGE_OCCLUSION, LISSAGE_VITESSE, PORTEE_SON_DEFAUT, TRANSITION_ACOUSTIQUE, VITESSE_SON,
} from '../commun/son3d.js';

const flottant = (n: number): string => (Number.isInteger(n) ? `${n}.0` : String(n));

export const SON3D_GD = String.raw`## Produit par Humalis : le son 3D d'une scène. L'auditeur est la caméra ; chaque source a sa direction (Godot), sa
## baisse avec la distance, son Doppler, son étouffement derrière un mur et l'acoustique du lieu, calculés par les
## formules communes de Humalis (les mêmes sur chaque plateforme).
extends RefCounted

const H = preload("res://humalis.gd")
const VITESSE_SON := ${flottant(VITESSE_SON)}
const PORTEE_SON_DEFAUT := ${flottant(PORTEE_SON_DEFAUT)}
const FONDU_ARRET_SON := ${flottant(FONDU_ARRET_SON)}
const COUPURE_LIBRE := ${flottant(COUPURE_LIBRE)}
const COUPURE_OCCLUSION := ${flottant(COUPURE_OCCLUSION)}
const GAIN_OCCLUSION := ${flottant(GAIN_OCCLUSION)}
const LISSAGE_OCCLUSION := ${flottant(LISSAGE_OCCLUSION)}
const TRANSITION_ACOUSTIQUE := ${flottant(TRANSITION_ACOUSTIQUE)}
const HUMIDE_MAX := ${flottant(HUMIDE_MAX)}
const LISSAGE_VITESSE := ${flottant(LISSAGE_VITESSE)}
const DOPPLER_MIN := ${flottant(DOPPLER_MIN)}
const DOPPLER_MAX := ${flottant(DOPPLER_MAX)}
const ACOUSTIQUES := {${Object.entries(ACOUSTIQUES).map(([nom, a]) => `"${nom}": [${flottant(a.duree)}, ${flottant(a.reverberation)}]`).join(', ')}}
const PAS_SON := 1.0 / 60.0
## Les bus de Godot : la réverbération du lieu (toutes les sources y passent), et l'étouffement d'un son ponctuel.
const BUS := "Humalis"
const BUS_ETOUFFE := "Humalis étouffé"

var racine: Node
var noeud: Node3D
## Les sources de la scène, par clé (la ligne, puis le rang) : leur fichier, leur place, leur vitesse estimée, leur
## étouffement, leur lecteur Godot.
var sources := {}
## La caméra au pas d'avant (sa place et sa vitesse lissée), et si les murs étouffent le son.
var auditeur = null
var humide := 0.0
var duree := 0.0
## Ce que Humalis a voulu pour chaque source à ce pas (gain, coupure, hauteur, part humide) : les mêmes nombres que le
## moteur de Humalis (relevés par les essais).
var voulu := {}
var _humide_lisse := 0.0
var _flux := {}
var _reverbe: AudioEffectReverb


func _init(r: Node) -> void:
	racine = r
	noeud = Node3D.new()
	noeud.name = "Sons"
	r.add_child(noeud)
	_bus(BUS, "Master", AudioEffectReverb.new())
	var passe_bas := AudioEffectLowPassFilter.new()
	passe_bas.cutoff_hz = COUPURE_OCCLUSION
	passe_bas.resonance = sqrt(0.5)
	_bus(BUS_ETOUFFE, BUS, passe_bas)
	_reverbe = AudioServer.get_bus_effect(AudioServer.get_bus_index(BUS), 0)
	_reverbe.dry = 1.0
	_reverbe.wet = 0.0
	# Le jeu se ferme : les sons s'arrêtent (une lecture en cours resterait dans le mélangeur de Godot).
	r.tree_exiting.connect(arreter)

## Arrête tous les sons de la scène et retire leurs bus.
func arreter() -> void:
	var arretes := 0
	for cle in sources:
		var v: Dictionary = sources[cle]
		if v.lecteur != null:
			arretes += 1
			v.lecteur.stop()
		if v.bus != "" and AudioServer.get_bus_index(v.bus) >= 0:
			AudioServer.remove_bus(AudioServer.get_bus_index(v.bus))
	sources.clear()
	for n in noeud.get_children():
		if n is AudioStreamPlayer3D:
			arretes += 1
			n.stop()
	_flux.clear()
	# Godot 4.6.3 retire une lecture arrêtée après un fondu, dans son fil du son ; un jeu qui se ferme avant laisse la
	# lecture dans le mélangeur (« ObjectDB instances leaked at exit »). À la fermeture seulement, on lui laisse ce temps.
	if arretes > 0:
		OS.delay_msec(250)

## Un bus de Godot (créé une fois) : son nom, le bus où il se déverse, son effet.
static func _bus(nom: String, vers: String, effet: AudioEffect) -> int:
	var i := AudioServer.get_bus_index(nom)
	if i >= 0:
		return i
	AudioServer.add_bus()
	i = AudioServer.bus_count - 1
	AudioServer.set_bus_name(i, nom)
	AudioServer.set_bus_send(i, vers)
	AudioServer.add_bus_effect(i, effet)
	return i


# ─── Les formules communes (src/cibles/commun/son3d.ts) ──────────────────

## Le gain d'une source de la scène à cette distance : une baisse en 1/d au-delà du dixième de la portée (au moins
## 1 mètre), multipliée par une pente qui s'annule à la portée.
static func gain_distance(distance: float, portee: float) -> float:
	var p := maxf(portee, 0.01)
	if not (distance < p):
		return 0.0
	var proche := maxf(1.0, p / 10.0)
	return minf(1.0, proche / maxf(distance, 1e-6)) * (1.0 - distance / p)

## Le gain d'un son ponctuel (« jouer le son … depuis … »).
static func gain_ponctuel(distance: float) -> float:
	return 1.0 / maxf(1.0, distance / 2.0)

## Le Doppler : la hauteur (1 : inchangée) d'une source qui bouge, entendue par un auditeur qui bouge.
static func hauteur_doppler(source: Array, vitesse_source: Array, ecoute: Array, vitesse_ecoute: Array) -> float:
	var ux: float = ecoute[0] - source[0]
	var uy: float = ecoute[1] - source[1]
	var uz: float = ecoute[2] - source[2]
	var d := sqrt(ux * ux + uy * uy + uz * uz)
	if d < 1e-6:
		return 1.0
	var vs: float = (vitesse_source[0] * ux + vitesse_source[1] * uy + vitesse_source[2] * uz) / d
	var va: float = (vitesse_ecoute[0] * ux + vitesse_ecoute[1] * uy + vitesse_ecoute[2] * uz) / d
	var borne := VITESSE_SON * 0.5
	var h := (VITESSE_SON - maxf(-borne, minf(borne, va))) / (VITESSE_SON - maxf(-borne, minf(borne, vs)))
	return maxf(DOPPLER_MIN, minf(DOPPLER_MAX, h))

## Les réglages d'une acoustique : la durée de sa réverbération et sa part « humide » (0 à 0,7).
static func reglages_acoustique(ambiance, reverberation) -> Array:
	var a: Array = ACOUSTIQUES.get(ambiance, ACOUSTIQUES.exterieur)
	var r: float = a[1]
	if (typeof(reverberation) == TYPE_FLOAT or typeof(reverberation) == TYPE_INT) and is_finite(float(reverberation)):
		r = maxf(0.0, minf(1.0, float(reverberation)))
	return [a[0], r * HUMIDE_MAX]

## Math.hypot de JavaScript (V8).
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

static func _nb(v, defaut := 0.0) -> float:
	if (typeof(v) == TYPE_FLOAT or typeof(v) == TYPE_INT) and is_finite(float(v)):
		return float(v)
	return defaut

## setTargetAtTime du web, refait pas à pas : la valeur rejoint la cible avec ce temps (en secondes).
static func _glisser(valeur: float, cible: float, temps: float) -> float:
	return cible + (valeur - cible) * exp(-PAS_SON / temps)


# ─── Les lecteurs de Godot ───────────────────────────────────────────────

## Le son d'un fichier, une fois ; en boucle pour une source de la scène.
func _son(chemin: String, boucle: bool):
	var cle := chemin + ("#boucle" if boucle else "")
	if _flux.has(cle):
		return _flux[cle]
	var s = null
	if (chemin.get_extension().to_lower() in ["wav", "mp3", "ogg", "flac", "opus", "m4a", "aac"]) and ResourceLoader.exists(chemin):
		var charge = load(chemin)
		s = charge if charge is AudioStream else null
		if boucle and s != null:
			s = s.duplicate()
			if s is AudioStreamWAV:
				s.loop_mode = AudioStreamWAV.LOOP_FORWARD
				s.loop_begin = 0
				s.loop_end = int(s.get_length() * s.mix_rate)
			elif "loop" in s:
				s.loop = true
	else:
		printerr("Erreur : le son « %s » est introuvable (ouvrez le projet une fois dans l'éditeur de Godot, ou lancez godot --headless --import, pour l'importer)." % chemin.trim_prefix("res://"))
	_flux[cle] = s
	return s

## Un lecteur placé : la baisse et le Doppler de Godot coupés (Humalis applique les siens), la direction gardée.
func _lecteur(flux, bus: String) -> AudioStreamPlayer3D:
	var l := AudioStreamPlayer3D.new()
	l.stream = flux
	l.attenuation_model = AudioStreamPlayer3D.ATTENUATION_DISABLED
	l.attenuation_filter_db = 0.0
	l.max_distance = 0.0
	l.bus = bus
	noeud.add_child(l)
	return l

## Une source qui a besoin de s'étouffer (« murs qui etouffent le son ») a son bus à elle, avec son passe-bas.
func _bus_de_source(cle: String) -> String:
	var nom := "Humalis %s" % cle
	var passe_bas := AudioEffectLowPassFilter.new()
	passe_bas.cutoff_hz = COUPURE_LIBRE
	passe_bas.resonance = sqrt(0.5)
	_bus(nom, BUS, passe_bas)
	return nom

func _eteindre(v: Dictionary) -> void:
	var l: AudioStreamPlayer3D = v.get("lecteur")
	if l != null:
		# Le fondu de 50 ms du moteur de Humalis, sans claquement.
		var t := l.create_tween()
		t.tween_property(l, "volume_db", -80.0, FONDU_ARRET_SON)
		t.tween_callback(l.queue_free)
	if v.get("bus", "") != "":
		var i := AudioServer.get_bus_index(v.bus)
		if i >= 0:
			AudioServer.remove_bus(i)


# ─── Un pas ──────────────────────────────────────────────────────────────

## Les sons de la scène à ce pas (60 par seconde) : la caméra (oeil, cible), les sources lues au dernier dessin
## ({cle, chemin, x, y, z, portee, volume}), l'acoustique ({ambiance, reverberation, murs}) et le rayon des murs.
func pas(oeil: Array, _cible: Array, liste: Array, acoustique, occulte: Callable) -> void:
	var avant = auditeur
	var vitesse_ecoute := [0.0, 0.0, 0.0]
	if avant != null:
		for i in 3:
			vitesse_ecoute[i] = avant.vitesse[i] + ((oeil[i] - avant.oeil[i]) / PAS_SON - avant.vitesse[i]) * LISSAGE_VITESSE
	var murs: bool = acoustique != null and acoustique.get("murs", false)
	auditeur = {"oeil": oeil, "vitesse": vitesse_ecoute, "murs": murs, "occulte": occulte}
	# L'acoustique du lieu : la traîne change aussitôt, sa force glisse en une seconde.
	var r := reglages_acoustique(acoustique.get("ambiance"), acoustique.get("reverberation")) if acoustique != null else [0.0, 0.0]
	if r[0] > 0.0 and r[0] != duree:
		duree = r[0]
		_reverbe.room_size = clampf(duree / 6.0, 0.05, 1.0)
		_reverbe.damping = 0.5
	humide = r[1]
	_humide_lisse = _glisser(_humide_lisse, humide, TRANSITION_ACOUSTIQUE / 3.0)
	_reverbe.wet = _humide_lisse
	voulu = {}
	var vus := {}
	for s in liste:
		var cle: String = s.cle
		vus[cle] = true
		var p := [_nb(s.get("x")), _nb(s.get("y")), _nb(s.get("z"))]
		var v = sources.get(cle)
		if v == null or v.chemin != s.chemin:
			if v != null:
				_eteindre(v)
			v = {"chemin": s.chemin, "place": p, "vitesse": [0.0, 0.0, 0.0], "occlusion": 0.0, "rayon": 0, "derriere": 0.0, "lecteur": null, "bus": "", "gain": 0.0, "coupure": COUPURE_LIBRE, "hauteur": 1.0}
			sources[cle] = v
			var flux = _son(s.chemin, true)
			if flux != null:
				if murs:
					v.bus = _bus_de_source(cle)
				v.lecteur = _lecteur(flux, v.bus if v.bus != "" else BUS)
				v.lecteur.position = Vector3(p[0], p[1], p[2])
				v.lecteur.volume_db = -80.0
				v.lecteur.play()
		for i in 3:
			v.vitesse[i] = v.vitesse[i] + ((p[i] - v.place[i]) / PAS_SON - v.vitesse[i]) * LISSAGE_VITESSE
		v.place = p
		var portee := _nb(s.get("portee")) if _nb(s.get("portee")) > 0.0 else PORTEE_SON_DEFAUT
		var volume := 1.0 if s.get("volume") == null else maxf(0.0, minf(1.0, _nb(s.get("volume"))))
		var distance := _hypot(p[0] - oeil[0], p[1] - oeil[1], p[2] - oeil[2])
		# Les murs : un rayon caméra → source dix fois par seconde, et un glissement de 0,15 s.
		if murs and occulte.is_valid() and distance < portee:
			var reste: int = v.rayon
			v.rayon = reste - 1
			if reste <= 0:
				v.rayon = 5
				v.derriere = 1.0 if occulte.call(oeil, p) else 0.0
		else:
			v.derriere = 0.0
		v.occlusion += (v.derriere - v.occlusion) * minf(1.0, PAS_SON / LISSAGE_OCCLUSION)
		var gain: float = gain_distance(distance, portee) * volume * (1.0 - (1.0 - GAIN_OCCLUSION) * v.occlusion)
		var coupure := COUPURE_LIBRE * H.puissance_js(COUPURE_OCCLUSION / COUPURE_LIBRE, v.occlusion)
		var hauteur := hauteur_doppler(p, v.vitesse, oeil, vitesse_ecoute)
		voulu[cle] = {"gain": gain, "coupure": coupure, "hauteur": hauteur, "humide": humide}
		var l: AudioStreamPlayer3D = v.lecteur
		if l != null:
			l.position = Vector3(p[0], p[1], p[2])
			v.gain = _glisser(v.gain, gain, 0.03)
			v.coupure = _glisser(v.coupure, coupure, 0.03)
			v.hauteur = _glisser(v.hauteur, hauteur, 0.05)
			l.volume_db = maxf(linear_to_db(v.gain), -80.0)
			l.pitch_scale = clampf(v.hauteur, DOPPLER_MIN, DOPPLER_MAX)
			if v.bus != "":
				var i := AudioServer.get_bus_index(v.bus)
				if i >= 0:
					(AudioServer.get_bus_effect(i, 0) as AudioEffectLowPassFilter).cutoff_hz = v.coupure
	# Une ligne disparue (un « si », une zone déchargée) : un fondu de 50 ms, sans claquement.
	for cle in sources.keys():
		if not vus.has(cle):
			_eteindre(sources[cle])
			sources.erase(cle)

## Un son ponctuel venu d'une fiche (« jouer le son "…" depuis caisse ») : placé, entendu depuis la caméra.
func ponctuel(chemin: String, volume, place: Array) -> void:
	var flux = _son(chemin, false)
	if flux == null:
		return
	var a = auditeur
	var oeil: Array = a.oeil if a != null else place
	var distance := _hypot(place[0] - oeil[0], place[1] - oeil[1], place[2] - oeil[2])
	var derriere: bool = a != null and a.murs and a.occulte.is_valid() and a.occulte.call(oeil, place)
	var v := 1.0 if volume == null else maxf(0.0, minf(1.0, _nb(volume)))
	var gain := v * gain_ponctuel(distance) * (GAIN_OCCLUSION if derriere else 1.0)
	voulu["ponctuel"] = {"gain": gain, "coupure": COUPURE_OCCLUSION if derriere else COUPURE_LIBRE, "chemin": chemin}
	var l := _lecteur(flux, BUS_ETOUFFE if derriere else BUS)
	l.position = Vector3(place[0], place[1], place[2])
	l.volume_db = maxf(linear_to_db(gain), -80.0)
	l.finished.connect(l.queue_free)
	l.play()
`;
