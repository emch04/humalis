/**
 * Lecteur déterministe de séquences pour Godot (`humalis_sequence.gd`, Zone 8, U4).
 *
 * Même algorithme et mêmes fonctions exactes (`H.sinus_js`, `H.cosinus_js`, `H.arc_tangente_js`)
 * que le moteur de Humalis (`sequence-calcul.ts` et `sequence-web.ts`) : temps virtuel `pas / 60.0`,
 * courbe douce `t²(3 - 2t)` et linéaire, spline Catmull-Rom `sur chemin`, orbite, focales/ouvertures,
 * déplacements/rotations/animations d'objets ancrés et voile de fondu au noir.
 */
import type { Valeur } from '../../ri/types.js';
import type { CibleRegardRI, SequenceRI } from '../../ri/sequences.js';
import { chaineGd, nombreGd } from './gdscript.js';

export const SEQUENCE_GD = String.raw`## Produit par Humalis : lecteur déterministe de séquences cinématographiques (Zone 8, U4).
extends RefCounted

const H := preload("res://humalis.gd")
const RAD := PI / 180.0

var _par_nom := {}
var _sequences: Array = []
var _active = null
var _pas: int = 0
var _temps_manuel = null
var _en_cours := false
var _racine: Node = null
var _couche_fondu: CanvasLayer = null
var _voile_fondu: ColorRect = null
var exposition_courante = null


func _init(sequences: Array, auto_demarrer: bool = true) -> void:
	_sequences = sequences
	for s in sequences:
		_par_nom[s.nom] = s
	if auto_demarrer and sequences.size() > 0:
		_active = sequences[0]
		_en_cours = true


func attacher(racine: Node) -> void:
	_racine = racine


func jouer(nom: String) -> void:
	if not _par_nom.has(nom):
		return
	_active = _par_nom[nom]
	_pas = 0
	_temps_manuel = null
	_en_cours = true


func aller_a(t: float):
	if _active == null and _sequences.size() > 0:
		_active = _sequences[0]
	if _active == null:
		return null
	_temps_manuel = clampf(t, 0.0, float(_active.duree))
	_en_cours = false
	return evaluer(_active, _temps_manuel)


func avancer() -> void:
	if _active == null or not _en_cours:
		return
	_pas += 1
	if float(_pas) / 60.0 >= float(_active.duree):
		_en_cours = false


func _temps_actuel() -> float:
	if _temps_manuel != null:
		return float(_temps_manuel)
	return float(_pas) / 60.0


static func _nb(v, defaut: float = 0.0) -> float:
	if (typeof(v) == TYPE_FLOAT or typeof(v) == TYPE_INT) and is_finite(float(v)):
		return float(v)
	return defaut


static func focale_en_champ(f: float) -> float:
	var fc := maxf(10.0, minf(300.0, _nb(f, 50.0)))
	return 2.0 * H.arc_tangente_js(12.0 / fc) * (180.0 / PI)


static func _courbe(u: float, genre: String) -> float:
	var c := clampf(u, 0.0, 1.0)
	if genre == "douce":
		return c * c * (3.0 - 2.0 * c)
	return c


static func _lerp3(a: Array, b: Array, k: float) -> Array:
	return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]


static func _evaluer_spline(points: Array, k: float) -> Array:
	var n := points.size()
	if n == 0:
		return [0.0, 0.0, 0.0]
	if n == 1:
		return [points[0][0], points[0][1], points[0][2]]
	var c := clampf(k, 0.0, 1.0)
	var s := c * float(n - 1)
	var i := mini(n - 2, maxi(0, int(floor(s))))
	var f := s - float(i)
	var f2 := f * f
	var f3 := f2 * f
	var p0: Array = points[maxi(0, i - 1)]
	var p1: Array = points[i]
	var p2: Array = points[i + 1]
	var p3: Array = points[mini(n - 1, i + 2)]
	var out := []
	for j in 3:
		out.append(0.5 * (
			2.0 * p1[j] +
			(-p0[j] + p2[j]) * f +
			(2.0 * p0[j] - 5.0 * p1[j] + 4.0 * p2[j] - p3[j]) * f2 +
			(-p0[j] + 3.0 * p1[j] - 3.0 * p2[j] + p3[j]) * f3
		))
	return out


static func _lire_point(v) -> Array:
	if typeof(v) == TYPE_DICTIONARY:
		return [_nb(v.get("x")), _nb(v.get("y")), _nb(v.get("z"))]
	return [0.0, 0.0, 0.0]


static func _resoudre_regard(r: Dictionary, positions: Dictionary) -> Array:
	if r.g == "p":
		return r.v.call()
	if r.has("n") and positions.has(r.n):
		return positions[r.n]
	return _lire_point(r.v.call())


static func evaluer(seq: Dictionary, t: float) -> Dictionary:
	var tc := clampf(_nb(t, 0.0), 0.0, float(seq.duree))
	var positions := {}
	var rotations := {}
	var animations := {}
	var plan_actif = null
	var focale = null
	var ouverture = null
	var heure = null
	var exposition = null
	var mise_au_point = null
	var camera = null
	var fondu_noir := 0.0

	var plans: Array = seq.plans
	for idx in plans.size():
		var p: Dictionary = plans[idx]
		if tc < float(p.debut):
			break
		var est_dernier := idx == plans.size() - 1
		var fini := tc >= float(p.fin) and not est_dernier
		var u := clampf((tc - float(p.debut)) / (float(p.fin) - float(p.debut)), 0.0, 1.0) if float(p.fin) > float(p.debut) else 1.0

		for d in p.deplacements:
			positions[d.n] = _lerp3(d.de.call(), d.vers.call(), _courbe(u, d.c))
		for r in p.rotations:
			rotations[r.n] = _lerp3(r.de.call(), r.vers.call(), _courbe(u, r.c))
		for a in p.animations:
			if tc >= float(a.t):
				animations[a.n] = {"nom": a.a, "temps": (tc - float(a.t)) * float(a.v), "sans_boucle": a.sb, "vitesse": float(a.v)}

		if p.has("focale"):
			var fc_def: Dictionary = p.focale
			focale = float(fc_def.v) if fc_def.m == "f" else float(fc_def.d) + (float(fc_def.f) - float(fc_def.d)) * u
		if p.has("ouverture"):
			ouverture = float(p.ouverture)
		if p.has("heure"):
			heure = float(p.heure.d) + (float(p.heure.f) - float(p.heure.d)) * u
		if p.has("exposition"):
			exposition = float(p.exposition.d) + (float(p.exposition.f) - float(p.exposition.d)) * u
		if p.has("map"):
			var mp: Dictionary = p.map
			if mp.m == "d":
				mise_au_point = {"mode": "distance", "distance": float(mp.d) + (float(mp.f) - float(mp.d)) * u}
			else:
				var pos: Array = positions[mp.n] if (mp.has("n") and positions.has(mp.n)) else _lire_point(mp.v.call())
				mise_au_point = {"mode": "fiche", "position": pos}

		if p.has("cam"):
			var c_def: Dictionary = p.cam
			var k := _courbe(u, c_def.c)
			if c_def.g == "d":
				camera = {"oeil": _lerp3(c_def.de.call(), c_def.vers.call(), k), "cible": _resoudre_regard(c_def.reg, positions)}
			elif c_def.g == "ch":
				var brute = c_def.ch.call()
				var pts := []
				if typeof(brute) == TYPE_ARRAY:
					for el in brute:
						pts.append(_lire_point(el))
				camera = {"oeil": _evaluer_spline(pts, k), "cible": _resoudre_regard(c_def.reg, positions)}
			elif c_def.g == "o":
				var centre := _resoudre_regard(c_def.aut, positions)
				var h := _nb(c_def.h.call())
				var a1 := _nb(c_def.a1.call())
				var a2 := _nb(c_def.a2.call())
				var rad := (a1 + (a2 - a1) * k) * RAD
				camera = {
					"oeil": [centre[0] + H.sinus_js(rad) * float(c_def.r), centre[1] + h, centre[2] + H.cosinus_js(rad) * float(c_def.r)],
					"cible": centre,
				}

		plan_actif = p
		if not fini:
			var fondu := 0.0
			if p.has("fd") and float(p.fd) > 0.0 and tc - float(p.debut) < float(p.fd):
				fondu = maxf(fondu, 1.0 - (tc - float(p.debut)) / float(p.fd))
			if p.has("fv") and float(p.fv) > 0.0 and float(p.fin) - tc < float(p.fv):
				fondu = maxf(fondu, 1.0 - (float(p.fin) - tc) / float(p.fv))
			fondu_noir = clampf(fondu, 0.0, 1.0)
			break
		else:
			fondu_noir = 1.0 if (p.has("fv") and float(p.fv) > 0.0) else 0.0

	var champ_courant = null
	if focale != null:
		champ_courant = focale_en_champ(focale)
	return {
		"plan": plan_actif.nom if plan_actif != null else "",
		"temps": tc,
		"camera": camera,
		"focale": focale,
		"champ": champ_courant,
		"ouverture": ouverture,
		"heure": heure,
		"exposition": exposition,
		"mise_au_point": mise_au_point,
		"positions": positions,
		"rotations": rotations,
		"animations": animations,
		"fondu_noir": fondu_noir,
	}


func _mettre_a_jour_fondu(alpha: float) -> void:
	if _racine == null:
		return
	if alpha <= 0.0:
		if _voile_fondu != null:
			_voile_fondu.visible = false
		return
	if _couche_fondu == null:
		_couche_fondu = CanvasLayer.new()
		_couche_fondu.layer = 100
		_voile_fondu = ColorRect.new()
		_voile_fondu.set_anchors_preset(Control.PRESET_FULL_RECT)
		_voile_fondu.mouse_filter = Control.MOUSE_FILTER_IGNORE
		_couche_fondu.add_child(_voile_fondu)
		_racine.add_child(_couche_fondu)
	_voile_fondu.visible = true
	_voile_fondu.color = Color(0.0, 0.0, 0.0, clampf(alpha, 0.0, 1.0))


func appliquer(liste: Array) -> Array:
	if _active == null:
		return liste
	var etat := evaluer(_active, _temps_actuel())
	exposition_courante = etat.exposition
	_mettre_a_jour_fondu(float(etat.fondu_noir))
	var out := []
	var a_cam := false
	var a_ciel := false
	var a_map := false
	var positions: Dictionary = etat.positions
	var rotations: Dictionary = etat.rotations
	var animations: Dictionary = etat.animations

	for f in liste:
		var forme_nom: String = str(f.get("forme", ""))
		if (forme_nom == "vue" or forme_nom == "poursuite") and (etat.camera != null or etat.focale != null or etat.ouverture != null):
			a_cam = true
			var copie: Dictionary = f.duplicate()
			copie.erase("fixe")
			if etat.camera != null:
				copie["forme"] = "vue"
				copie["x"] = etat.camera.oeil[0]
				copie["y"] = etat.camera.oeil[1]
				copie["z"] = etat.camera.oeil[2]
				copie["cx"] = etat.camera.cible[0]
				copie["cy"] = etat.camera.cible[1]
				copie["cz"] = etat.camera.cible[2]
			if etat.focale != null:
				copie["focale"] = etat.focale
				copie.erase("champ")
			if etat.ouverture != null:
				copie["ouverture"] = etat.ouverture
			out.append(copie)
			continue
		if forme_nom == "ciel" and etat.heure != null:
			a_ciel = true
			var copie: Dictionary = f.duplicate()
			copie["heure"] = etat.heure
			out.append(copie)
			continue
		if forme_nom == "miseAuPoint" and etat.mise_au_point != null:
			a_map = true
			var copie: Dictionary = f.duplicate()
			if etat.mise_au_point.mode == "distance":
				copie.erase("suit")
				copie["distance"] = etat.mise_au_point.distance
			else:
				var p3: Array = etat.mise_au_point.position
				copie["suit"] = {"x": p3[0], "y": p3[1], "z": p3[2]}
			out.append(copie)
			continue
		var ancre = f.get("ancre")
		if ancre != null and (positions.has(ancre) or rotations.has(ancre) or animations.has(ancre)):
			var copie: Dictionary = f.duplicate()
			copie.erase("fixe")
			if positions.has(ancre):
				var pos: Array = positions[ancre]
				copie["x"] = pos[0]
				copie["y"] = pos[1]
				copie["z"] = pos[2]
			if rotations.has(ancre):
				var rot: Array = rotations[ancre]
				copie["rx"] = rot[0]
				copie["ry"] = rot[1]
				copie["rz"] = rot[2]
			if animations.has(ancre):
				var anim: Dictionary = animations[ancre]
				copie["animation"] = anim.nom
				copie["sans_boucle"] = anim.sans_boucle
				copie["vitesse_animation"] = anim.vitesse
			out.append(copie)
			continue
		out.append(f)

	if not a_cam and (etat.camera != null or etat.focale != null or etat.ouverture != null):
		var cam := {
			"cle": "seq_cam",
			"forme": "vue",
			"x": etat.camera.oeil[0] if etat.camera != null else 0.0,
			"y": etat.camera.oeil[1] if etat.camera != null else 2.0,
			"z": etat.camera.oeil[2] if etat.camera != null else 8.0,
			"cx": etat.camera.cible[0] if etat.camera != null else 0.0,
			"cy": etat.camera.cible[1] if etat.camera != null else 0.0,
			"cz": etat.camera.cible[2] if etat.camera != null else 0.0,
		}
		if etat.focale != null:
			cam["focale"] = etat.focale
		if etat.ouverture != null:
			cam["ouverture"] = etat.ouverture
		out.append(cam)
	if not a_ciel and etat.heure != null:
		out.append({"cle": "seq_ciel", "forme": "ciel", "heure": etat.heure, "nuages": 0.0})
	if not a_map and etat.mise_au_point != null:
		if etat.mise_au_point.mode == "distance":
			out.append({"cle": "seq_map", "forme": "miseAuPoint", "distance": etat.mise_au_point.distance})
		else:
			var p3: Array = etat.mise_au_point.position
			out.append({"cle": "seq_map", "forme": "miseAuPoint", "suit": {"x": p3[0], "y": p3[1], "z": p3[2]}})
	return out
`;

function vec3Gd(v: [Valeur, Valeur, Valeur], x: (v: Valeur) => string): string {
  return `func(): return [${x(v[0])}, ${x(v[1])}, ${x(v[2])}]`;
}

function regardGd(r: CibleRegardRI, x: (v: Valeur) => string): string {
  if (r.genre === 'point') return `{"g": "p", "v": ${vec3Gd(r.point, x)}}`;
  return `{"g": "f", ${r.cibleNom !== undefined ? `"n": ${chaineGd(r.cibleNom)}, ` : ''}"v": func(): return ${x(r.fiche)}}`;
}

/** Sérialise les séquences d'une page en tableau GDScript pour `humalis_sequence.gd`. */
export function sequencesGd(sequences: SequenceRI[], x: (v: Valeur) => string): string {
  const items = sequences.map((seq) => {
    const plans = seq.plans.map((p) => {
      const champs: string[] = [
        `"nom": ${chaineGd(p.nom)}`,
        `"debut": ${nombreGd(p.debut)}`,
        `"fin": ${nombreGd(p.fin)}`,
      ];
      if (p.camera) {
        if (p.camera.genre === 'deplacement') {
          champs.push(`"cam": {"g": "d", "de": ${vec3Gd(p.camera.de, x)}, "vers": ${vec3Gd(p.camera.vers, x)}, "reg": ${regardGd(p.camera.regardant, x)}, "c": ${chaineGd(p.camera.courbe)}}`);
        } else if (p.camera.genre === 'chemin') {
          champs.push(`"cam": {"g": "ch", "ch": func(): return ${x(p.camera.chemin)}, "reg": ${regardGd(p.camera.regardant, x)}, "c": ${chaineGd(p.camera.courbe)}}`);
        } else {
          champs.push(`"cam": {"g": "o", "aut": ${regardGd(p.camera.autour, x)}, "r": ${nombreGd(p.camera.rayon)}, "h": func(): return ${x(p.camera.hauteur)}, "a1": func(): return ${x(p.camera.angleDebut)}, "a2": func(): return ${x(p.camera.angleFin)}, "c": ${chaineGd(p.camera.courbe)}}`);
        }
      }
      if (p.focale) {
        champs.push(p.focale.mode === 'fixe' ? `"focale": {"m": "f", "v": ${nombreGd(p.focale.valeur)}}` : `"focale": {"m": "a", "d": ${nombreGd(p.focale.debut)}, "f": ${nombreGd(p.focale.fin)}}`);
      }
      if (p.ouverture !== undefined) champs.push(`"ouverture": ${nombreGd(p.ouverture)}`);
      if (p.heure) champs.push(`"heure": {"d": ${nombreGd(p.heure.debut)}, "f": ${nombreGd(p.heure.fin)}}`);
      if (p.exposition) champs.push(`"exposition": {"d": ${nombreGd(p.exposition.debut)}, "f": ${nombreGd(p.exposition.fin)}}`);
      if (p.miseAuPoint) {
        champs.push(
          p.miseAuPoint.mode === 'distance'
            ? `"map": {"m": "d", "d": ${nombreGd(p.miseAuPoint.debut)}, "f": ${nombreGd(p.miseAuPoint.fin)}}`
            : `"map": {"m": "f", ${p.miseAuPoint.cibleNom !== undefined ? `"n": ${chaineGd(p.miseAuPoint.cibleNom)}, ` : ''}"v": func(): return ${x(p.miseAuPoint.cible)}}`,
        );
      }
      champs.push(
        `"deplacements": [${p.deplacements.map((d) => `{"n": ${chaineGd(d.cibleNom)}, "de": ${vec3Gd(d.de, x)}, "vers": ${vec3Gd(d.vers, x)}, "c": ${chaineGd(d.courbe)}}`).join(', ')}]`,
      );
      champs.push(
        `"rotations": [${p.rotations.map((r) => `{"n": ${chaineGd(r.cibleNom)}, "de": ${vec3Gd(r.de, x)}, "vers": ${vec3Gd(r.vers, x)}, "c": ${chaineGd(r.courbe)}}`).join(', ')}]`,
      );
      champs.push(
        `"animations": [${p.animations.map((a) => `{"n": ${chaineGd(a.cibleNom)}, "a": ${chaineGd(a.nom)}, "t": ${nombreGd(a.instant)}, "sb": ${a.sansBoucle ? 'true' : 'false'}, "v": ${nombreGd(a.vitesse)}}`).join(', ')}]`,
      );
      if (p.fonduDepuisNoir !== undefined) champs.push(`"fd": ${nombreGd(p.fonduDepuisNoir)}`);
      if (p.fonduVersNoir !== undefined) champs.push(`"fv": ${nombreGd(p.fonduVersNoir)}`);
      return `{${champs.join(', ')}}`;
    });
    return `{"nom": ${chaineGd(seq.nom)}, "largeur": ${nombreGd(seq.largeur)}, "hauteur": ${nombreGd(seq.hauteur)}, "cadence": ${nombreGd(seq.cadence)}, "duree": ${nombreGd(seq.duree)}, "qualite": ${chaineGd(seq.qualite)}, "plans": [${plans.join(', ')}]}`;
  });
  return `[${items.join(', ')}]`;
}
