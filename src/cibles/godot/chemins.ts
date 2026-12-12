/**
 * Les chemins des scènes 3d dans Godot (`humalis_chemins.gd`, cible Godot, étape G6) : « chemin depuis sentinelle vers
 * voyageur », sur la carte navigable (`.hnav`) construite à la compilation (src/ri/navigation/).
 *
 * C'est l'algorithme du moteur de Humalis (src/cibles/commun/navigation3d.ts), porté ligne à ligne comme il l'est déjà
 * en Swift, en Kotlin et en C# : les tuiles raccordées par leurs arêtes de bord, le point le plus proche sur la carte,
 * A* sur les polygones (coût et heuristique entre milieux de portails, heuristique × 0,999, le même tas binaire), puis
 * l'entonnoir, le lissage par visibilité et l'arrondi au millimètre. Les nombres sont ceux de JavaScript (64 bits) ; la
 * longueur d'un vecteur est celle de `Math.hypot` de V8, et l'arrondi celui de `Math.round` : les mêmes étapes, au bit
 * près, que le moteur de Humalis.
 *
 * La navigation de Godot (`NavigationServer3D`) n'est pas employée : elle trouverait d'autres chemins, sur une autre
 * carte. La carte de Humalis est déjà faite à la compilation, la même pour toutes les cibles.
 */
import { lireHnav, type CarteNav } from '../../ri/navigation/hnav.js';
import { chaineGd } from './gdscript.js';
import { nombreTscn } from './jeux2d.js';

export const CHEMINS_GD = String.raw`## Produit par Humalis : les chemins des scènes 3d, sur les cartes navigables (.hnav) construites à la compilation.
## Le même algorithme que le moteur de Humalis (le point le plus proche, A* sur les polygones, l'entonnoir, le
## lissage), avec les mêmes nombres : les mêmes étapes sur toutes les cibles.
extends RefCounted

const AUCUN := 0xffff
const BORD := 0x8000
const ECHELLE_H := 0.999

## Les cartes chargées : celle de la scène (clé "") et celles des morceaux, dans l'ordre où elles sont arrivées.
var couches := {}
## Les tuiles raccordées, prêtes pour la recherche (dans l'ordre de leur arrivée) ; par « tx,tz ».
var liste: Array = []
var pretes := {}
var cs := 0.2
var rayon := 0.4
var montee := 0.4
var taille := 25.6


# ─── La carte ────────────────────────────────────────────────────────────

## Relit un .hnav (src/ri/navigation/hnav.ts) ; un dictionnaire vide s'il est illisible.
static func lire_hnav(octets: PackedByteArray) -> Dictionary:
	# « HNAV » lu comme un entier petit-boutiste, puis la version 1.
	if octets.size() < 32 or octets.decode_u32(0) != 0x56414e48 or octets.decode_u32(4) != 1:
		return {}
	var n := octets.decode_u32(8)
	if n > 65536:
		return {}
	var cs_lu := octets.decode_float(12)
	var h_lu := octets.decode_float(16)
	var r_lu := octets.decode_float(20)
	var m_lu := octets.decode_float(24)
	var taille_lue := octets.decode_float(28)
	if not (is_finite(cs_lu) and cs_lu > 0.0 and is_finite(h_lu) and h_lu >= 0.0 and is_finite(r_lu) and r_lu >= 0.0 and is_finite(m_lu) and m_lu >= 0.0 and is_finite(taille_lue) and taille_lue > 0.0):
		return {}
	var carte := {"cs": cs_lu, "hauteur": h_lu, "rayon": r_lu, "montee": m_lu, "taille": taille_lue, "tuiles": []}
	var o := 32
	for _i in n:
		if o + 16 > octets.size():
			return {}
		var tx := octets.decode_s32(o)
		var tz := octets.decode_s32(o + 4)
		var ns := octets.decode_u32(o + 8)
		var np := octets.decode_u32(o + 12)
		if ns > 65535 or np > 65535:
			return {}
		o += 16
		var rembourrage := 2 if (np * 12) % 2 == 1 else 0
		if o + ns * 12 + np * 24 + rembourrage > octets.size():
			return {}
		var s := PackedFloat64Array()
		s.resize(ns * 3)
		for k in ns * 3:
			var coord := octets.decode_float(o)
			if not is_finite(coord):
				return {}
			s[k] = coord
			o += 4
		var p := PackedInt32Array()
		p.resize(np * 12)
		for k in np * 12:
			p[k] = octets.decode_u16(o)
			o += 2
		o += rembourrage
		for i in np:
			var nb_s := 0
			while nb_s < 6 and p[i * 12 + nb_s] != AUCUN:
				if p[i * 12 + nb_s] >= ns:
					return {}
				nb_s += 1
			if nb_s < 3:
				return {}
			for j in range(nb_s, 6):
				if p[i * 12 + j] != AUCUN:
					return {}
			for j in nb_s:
				var voisin := p[i * 12 + 6 + j]
				if voisin != AUCUN and (voisin & BORD) == 0 and voisin >= np:
					return {}
		carte.tuiles.append({"tx": tx, "tz": tz, "s": s, "p": p})
	return carte

## Ajoute la carte de la scène (clé "") ou d'un morceau, lue dans le projet.
func charger(cle: String, fichier: String) -> bool:
	if not FileAccess.file_exists(fichier):
		return false
	var c := lire_hnav(FileAccess.get_file_as_bytes(fichier))
	if c.is_empty():
		return false
	if cle == "" or couches.is_empty():
		cs = c.cs
		rayon = c.rayon
		montee = c.montee
		taille = c.taille
	couches.erase(cle)
	couches[cle] = c.tuiles
	reconstruire()
	return true

func retirer(cle: String) -> void:
	if couches.erase(cle):
		reconstruire()

## La scène d'abord, puis les morceaux dans l'ordre où ils sont arrivés : chacun remplace les tuiles qu'il refait.
func reconstruire() -> void:
	var tuiles := {}
	var cles: Array = []
	if couches.has(""):
		cles.append("")
	for cle in couches:
		if cle != "":
			cles.append(cle)
	for cle in cles:
		for t in couches[cle]:
			tuiles["%d,%d" % [t.tx, t.tz]] = t
	liste = []
	pretes = {}
	var id := 0
	for t in tuiles.values():
		var prete := _preparer(t, id)
		liste.append(prete)
		pretes["%d,%d" % [prete.tx, prete.tz]] = prete
		id += 1
	for t in liste:
		_relier(t)

static func _sommet(t: Dictionary, k: int) -> Array:
	return [t.s[k * 3], t.s[k * 3 + 1], t.s[k * 3 + 2]]

static func _nombre_sommets(t: Dictionary, i: int) -> int:
	var n := 0
	while n < 6 and t.p[i * 12 + n] != AUCUN:
		n += 1
	return n

func _preparer(t: Dictionary, id: int) -> Dictionary:
	var np: int = t.p.size() / 12
	var boites := PackedFloat64Array()
	boites.resize(np * 6)
	for i in np:
		var n := _nombre_sommets(t, i)
		var a := [INF, INF, INF]
		var b := [-INF, -INF, -INF]
		for j in n:
			var v := _sommet(t, t.p[i * 12 + j])
			for k in 3:
				a[k] = minf(a[k], v[k])
				b[k] = maxf(b[k], v[k])
		for k in 3:
			boites[i * 6 + k] = a[k]
			boites[i * 6 + 3 + k] = b[k]
	return {"tx": t.tx, "tz": t.tz, "s": t.s, "p": t.p, "np": np, "id": id, "boites": boites, "liens": []}

func _tuile_prete(tx: int, tz: int):
	return pretes.get("%d,%d" % [tx, tz])

func _relier(t: Dictionary) -> void:
	var liens_tuile := []
	for i in t.np:
		var n := _nombre_sommets(t, i)
		var liens := []
		for j in n:
			var voisin: int = t.p[i * 12 + 6 + j]
			if voisin == AUCUN:
				continue
			var a := _sommet(t, t.p[i * 12 + j])
			var b := _sommet(t, t.p[i * 12 + (j + 1) % n])
			if (voisin & BORD) == 0:
				liens.append({"t": t.id, "i": voisin, "a": a, "b": b, "j": j})
				continue
			var cote := voisin & 3
			var voisine = _tuile_prete(t.tx + (-1 if cote == 0 else (1 if cote == 2 else 0)), t.tz + (1 if cote == 1 else (-1 if cote == 3 else 0)))
			if voisine == null:
				continue
			var oppose := BORD | ((cote + 2) & 3)
			var u := 2 if cote == 0 or cote == 2 else 0
			for k in voisine.np:
				var m := _nombre_sommets(voisine, k)
				for l in m:
					if voisine.p[k * 12 + 6 + l] != oppose:
						continue
					var c := _sommet(voisine, voisine.p[k * 12 + l])
					var d := _sommet(voisine, voisine.p[k * 12 + (l + 1) % m])
					if absf(a[2 - u] - c[2 - u]) > cs * 0.5:
						continue
					var lo := maxf(minf(a[u], b[u]), minf(c[u], d[u]))
					var hi := minf(maxf(a[u], b[u]), maxf(c[u], d[u]))
					if hi - lo < 0.01:
						continue
					var p0 := _entre(a, b, (lo - a[u]) / _ou_un(b[u] - a[u]))
					var p1 := _entre(a, b, (hi - a[u]) / _ou_un(b[u] - a[u]))
					var q0 := _entre(c, d, (lo - c[u]) / _ou_un(d[u] - c[u]))
					var q1 := _entre(c, d, (hi - c[u]) / _ou_un(d[u] - c[u]))
					if maxf(absf(p0[1] - q0[1]), absf(p1[1] - q1[1])) > montee + cs:
						continue
					var devant: bool = (b[u] - a[u]) >= 0.0
					liens.append({"t": voisine.id, "i": k, "a": p0 if devant else p1, "b": p1 if devant else p0, "j": j})
		liens_tuile.append(liens)
	t.liens = liens_tuile

## « x || 1 » de JavaScript, pour un nombre : 1 quand il vaut 0 (ou NaN).
static func _ou_un(x: float) -> float:
	return 1.0 if x == 0.0 or is_nan(x) else x


# ─── Les calculs (64 bits, comme JavaScript) ─────────────────────────────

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
		var x: float = v / plus_grande
		var terme := x * x - compensation
		var provisoire := somme + terme
		compensation = (provisoire - somme) - terme
		somme = provisoire
	return sqrt(somme) * plus_grande

## Math.hypot à deux nombres (un troisième nul changerait la somme compensée : ce n'est pas le même calcul).
static func _hypot2(a: float, b: float) -> float:
	var x := absf(a)
	var y := absf(b)
	if is_inf(x) or is_inf(y):
		return INF
	if is_nan(x) or is_nan(y):
		return NAN
	var plus_grande := maxf(x, y)
	if plus_grande == 0.0:
		return 0.0
	var somme := 0.0
	var compensation := 0.0
	for v in [x, y]:
		var n: float = v / plus_grande
		var terme := n * n - compensation
		var provisoire := somme + terme
		compensation = (provisoire - somme) - terme
		somme = provisoire
	return sqrt(somme) * plus_grande

static func _distance(a: Array, b: Array) -> float:
	return _hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])

static func _aire2d(a: Array, b: Array, c: Array) -> float:
	return (c[0] - a[0]) * (b[2] - a[2]) - (b[0] - a[0]) * (c[2] - a[2])

static func _memes(a: Array, b: Array) -> bool:
	return absf(a[0] - b[0]) < 1e-6 and absf(a[2] - b[2]) < 1e-6

static func _entre(a: Array, b: Array, t: float) -> Array:
	return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

## Math.round de JavaScript : le plus proche entier, la moitié vers +∞.
static func _arrondi(x: float) -> float:
	if not is_finite(x):
		return x
	var f := floorf(x)
	return f + 1.0 if x - f >= 0.5 else f

## Le point du portail [a, b] que croise le segment p → q (vu de dessus) ; sinon le bout de a ou b le plus court.
static func _point_de_passage(p: Array, q: Array, a: Array, b: Array) -> Array:
	var rx: float = q[0] - p[0]
	var rz: float = q[2] - p[2]
	var sx: float = b[0] - a[0]
	var sz: float = b[2] - a[2]
	var den := rx * sz - rz * sx
	if absf(den) > 1e-12:
		var t: float = ((a[0] - p[0]) * rz - (a[2] - p[2]) * rx) / den
		var u: float = ((a[0] - p[0]) * sz - (a[2] - p[2]) * sx) / den
		if t >= 0.0 and t <= 1.0 and u >= 0.0 and u <= 1.0:
			return _entre(a, b, t)
	return a if _distance(p, a) + _distance(a, q) <= _distance(p, b) + _distance(b, q) else b


# ─── La recherche ────────────────────────────────────────────────────────

## Le point le plus proche de p dans le polygone i de la tuile t, et s'il est au-dessus du polygone.
func _point_dans(t: Dictionary, i: int, p: Array) -> Dictionary:
	var n := _nombre_sommets(t, i)
	var vs := []
	for j in n:
		vs.append(_sommet(t, t.p[i * 12 + j]))
	var dedans := false
	var k := n - 1
	for j in n:
		var a: Array = vs[j]
		var b: Array = vs[k]
		if (a[2] > p[2]) != (b[2] > p[2]) and p[0] < (b[0] - a[0]) * (p[2] - a[2]) / (b[2] - a[2]) + a[0]:
			dedans = not dedans
		k = j
	if dedans:
		return {"q": [p[0], _hauteur_dans(vs, p), p[2]], "dessus": true}
	var meilleur = null
	var dmin := INF
	for j in n:
		var a: Array = vs[j]
		var b: Array = vs[(j + 1) % n]
		var dx: float = b[0] - a[0]
		var dz: float = b[2] - a[2]
		var l := dx * dx + dz * dz
		var s: float = ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / l if l > 0.0 else 0.0
		s = maxf(0.0, minf(1.0, s))
		var q := _entre(a, b, s)
		var ex: float = q[0] - p[0]
		var ez: float = q[2] - p[2]
		var d := ex * ex + ez * ez
		if d < dmin:
			dmin = d
			meilleur = q
	return {"q": meilleur, "dessus": false}

## L'altitude dans un polygone : ses triangles en éventail.
static func _hauteur_dans(vs: Array, p: Array) -> float:
	for k in range(1, vs.size() - 1):
		var a: Array = vs[0]
		var b: Array = vs[k]
		var c: Array = vs[k + 1]
		var v0x: float = c[0] - a[0]
		var v0z: float = c[2] - a[2]
		var v1x: float = b[0] - a[0]
		var v1z: float = b[2] - a[2]
		var v2x: float = p[0] - a[0]
		var v2z: float = p[2] - a[2]
		var d00 := v0x * v0x + v0z * v0z
		var d01 := v0x * v1x + v0z * v1z
		var d02 := v0x * v2x + v0z * v2z
		var d11 := v1x * v1x + v1z * v1z
		var d12 := v1x * v2x + v1z * v2z
		var den := d00 * d11 - d01 * d01
		if absf(den) < 1e-12:
			continue
		var u := (d11 * d02 - d01 * d12) / den
		var w := (d00 * d12 - d01 * d02) / den
		if u >= -1e-4 and w >= -1e-4 and u + w <= 1.0 + 1e-4:
			return a[1] + (c[1] - a[1]) * u + (b[1] - a[1]) * w
	var y := 0.0
	for v in vs:
		y += v[1]
	return y / vs.size()

## Le polygone le plus proche de p (et le point qu'il touche), ou null loin de la carte.
func _plus_proche(p: Array):
	var ex := 2.0 + rayon
	var ey := 4.0
	var t0x := int(floorf((p[0] - ex) / taille))
	var t1x := int(floorf((p[0] + ex) / taille))
	var t0z := int(floorf((p[2] - ex) / taille))
	var t1z := int(floorf((p[2] + ex) / taille))
	var meilleur = null
	var dmin := INF
	for tz in range(t0z, t1z + 1):
		for tx in range(t0x, t1x + 1):
			var t = _tuile_prete(tx, tz)
			if t == null:
				continue
			var b: PackedFloat64Array = t.boites
			for i in t.np:
				if b[i * 6] > p[0] + ex or b[i * 6 + 3] < p[0] - ex or b[i * 6 + 1] > p[1] + ey or b[i * 6 + 4] < p[1] - ey or b[i * 6 + 2] > p[2] + ex or b[i * 6 + 5] < p[2] - ex:
					continue
				var r := _point_dans(t, i, p)
				var q: Array = r.q
				var d: float
				if r.dessus:
					var dy := absf(p[1] - q[1]) - montee
					d = dy * dy if dy > 0.0 else 0.0
				else:
					var ax: float = q[0] - p[0]
					var ay: float = q[1] - p[1]
					var az: float = q[2] - p[2]
					d = ax * ax + ay * ay + az * az
				if d < dmin:
					dmin = d
					meilleur = {"t": t, "i": i, "q": q}
	return meilleur

## Vrai si le segment p → q (vu de dessus) reste sur la carte : il suit les polygones qu'il traverse.
func _visible(p: Array, q: Array) -> bool:
	var depart = _plus_proche(p)
	if depart == null:
		return false
	var t: Dictionary = depart.t
	var i: int = depart.i
	var dx: float = q[0] - p[0]
	var dz: float = q[2] - p[2]
	for _pas in 1024:
		var n := _nombre_sommets(t, i)
		var tmin := 0.0
		var tmax := 1.0
		var sortie := -1
		var j := n - 1
		for k in n:
			var vk := _sommet(t, t.p[i * 12 + k])
			var vj := _sommet(t, t.p[i * 12 + j])
			var ex: float = vk[0] - vj[0]
			var ez: float = vk[2] - vj[2]
			var nn: float = ez * (p[0] - vj[0]) - ex * (p[2] - vj[2])
			var d := dz * ex - dx * ez
			if absf(d) < 1e-8:
				if nn < 0.0:
					return false
				j = k
				continue
			var s := nn / d
			if d < 0.0:
				if s > tmin:
					tmin = s
					if tmin > tmax:
						return false
			elif s < tmax:
				tmax = s
				sortie = j
				if tmax < tmin:
					return false
			j = k
		if sortie < 0:
			return true
		var x: float = p[0] + dx * tmax
		var z: float = p[2] + dz * tmax
		var suivant = null
		for lien in (t.liens[i] if i < t.liens.size() else []):
			if lien.j != sortie:
				continue
			var lx: float = lien.b[0] - lien.a[0]
			var lz: float = lien.b[2] - lien.a[2]
			var l := lx * lx + lz * lz
			var u: float = ((x - lien.a[0]) * lx + (z - lien.a[2]) * lz) / l if l > 0.0 else 0.0
			if u >= -0.01 and u <= 1.01:
				suivant = lien
				break
		if suivant == null:
			return false
		t = liste[suivant.t]
		i = suivant.i
	return false

## Le tas binaire de l'A* : le même que celui du moteur de Humalis (mêmes échanges, donc mêmes égalités départagées).
static func _monter(tas: Array, k: int) -> void:
	while k > 0:
		var p := (k - 1) >> 1
		if tas[p].total <= tas[k].total:
			break
		var e = tas[p]
		tas[p] = tas[k]
		tas[k] = e
		tas[p].place = p
		tas[k].place = k
		k = p

static func _descendre(tas: Array, k: int) -> void:
	while true:
		var l := 2 * k + 1
		var r := l + 1
		var m := k
		if l < tas.size() and tas[l].total < tas[m].total:
			m = l
		if r < tas.size() and tas[r].total < tas[m].total:
			m = r
		if m == k:
			break
		var e = tas[m]
		tas[m] = tas[k]
		tas[k] = e
		tas[m].place = m
		tas[k].place = k
		k = m

## Le plus court chemin de a vers b : la liste des étapes [x, y, z] ; vide sans passage.
func chemin_brut(a: Array, b: Array) -> Array:
	if liste.is_empty():
		return []
	var depart = _plus_proche(a)
	var arrivee = _plus_proche(b)
	if depart == null or arrivee == null:
		return []
	var fin: int = arrivee.t.id * 65536 + arrivee.i
	var noeuds := {}
	var tas := []
	var premier := {"r": depart.t.id * 65536 + depart.i, "t": depart.t.id, "i": depart.i, "pos": depart.q, "cout": 0.0, "total": _distance(depart.q, arrivee.q) * ECHELLE_H, "parent": null, "ouvert": true, "ferme": false, "place": 0}
	noeuds[premier.r] = premier
	tas.append(premier)
	var trouve = null
	if premier.r == fin:
		trouve = premier
	var iterations := 0
	while trouve == null and not tas.is_empty() and iterations < 65536:
		iterations += 1
		var meilleur: Dictionary = tas[0]
		var dernier = tas.pop_back()
		if not tas.is_empty():
			tas[0] = dernier
			dernier.place = 0
			_descendre(tas, 0)
		meilleur.ouvert = false
		meilleur.ferme = true
		if meilleur.r == fin:
			trouve = meilleur
			break
		var tm: Dictionary = liste[meilleur.t]
		for lien in (tm.liens[meilleur.i] if meilleur.i < tm.liens.size() else []):
			var r: int = lien.t * 65536 + lien.i
			if meilleur.parent != null and r == meilleur.parent.r:
				continue
			var n = noeuds.get(r)
			if n == null:
				n = {"r": r, "t": lien.t, "i": lien.i, "pos": null, "cout": 0.0, "total": 0.0, "parent": null, "ouvert": false, "ferme": false, "place": -1}
				noeuds[r] = n
			# Le point du portail où passerait la ligne droite vers l'arrivée (sinon le bout le plus court).
			var pos := _point_de_passage(meilleur.pos, arrivee.q, lien.a, lien.b)
			var cout: float
			var h: float
			if r == fin:
				cout = meilleur.cout + _distance(meilleur.pos, pos) + _distance(pos, arrivee.q)
				h = 0.0
			else:
				cout = meilleur.cout + _distance(meilleur.pos, pos)
				h = _distance(pos, arrivee.q) * ECHELLE_H
			var total := cout + h
			if (n.ouvert or n.ferme) and total >= n.total:
				continue
			n.parent = meilleur
			n.pos = pos
			n.cout = cout
			n.total = total
			n.ferme = false
			if n.ouvert:
				_monter(tas, n.place)
			else:
				n.ouvert = true
				n.place = tas.size()
				tas.append(n)
				_monter(tas, n.place)
	if trouve == null:
		return []
	var couloir := []
	var nn = trouve
	while nn != null:
		couloir.append(nn)
		nn = nn.parent
	couloir.reverse()
	# Les portails entre polygones voisins du couloir, puis l'arrivée.
	var portails := []
	for c in couloir.size() - 1:
		var tk: Dictionary = liste[couloir[c].t]
		for l in (tk.liens[couloir[c].i] if couloir[c].i < tk.liens.size() else []):
			if l.t == couloir[c + 1].t and l.i == couloir[c + 1].i:
				portails.append([l.a, l.b])
				break
	portails.append([arrivee.q, arrivee.q])
	var etapes := [depart.q]
	var apex: Array = depart.q
	var gauche: Array = depart.q
	var droite: Array = depart.q
	var i_apex := 0
	var i_gauche := 0
	var i_droite := 0
	var k := 0
	while k < portails.size():
		var g: Array = portails[k][0]
		var d: Array = portails[k][1]
		if _aire2d(apex, droite, d) <= 0.0:
			if _memes(apex, droite) or _aire2d(apex, gauche, d) > 0.0:
				droite = d
				i_droite = k
			else:
				if not _memes(etapes[etapes.size() - 1], gauche):
					etapes.append(gauche)
				apex = gauche
				i_apex = i_gauche
				gauche = apex
				droite = apex
				i_gauche = i_apex
				i_droite = i_apex
				k = i_apex + 1
				continue
		if _aire2d(apex, gauche, g) >= 0.0:
			if _memes(apex, gauche) or _aire2d(apex, droite, g) < 0.0:
				gauche = g
				i_gauche = k
			else:
				if not _memes(etapes[etapes.size() - 1], droite):
					etapes.append(droite)
				apex = droite
				i_apex = i_droite
				gauche = apex
				droite = apex
				i_gauche = i_apex
				i_droite = i_apex
				k = i_apex + 1
				continue
		k += 1
	if not _memes(etapes[etapes.size() - 1], arrivee.q) or (etapes.size() == 1 and _distance(etapes[0], arrivee.q) > 1e-3):
		etapes.append(arrivee.q)
	# Le lissage : une étape d'où l'on voit plus loin sur la carte saute les coins intermédiaires.
	var lisses := [etapes[0]]
	var e := 0
	while e < etapes.size() - 1:
		var l := etapes.size() - 1
		while l > e + 1 and not _visible(etapes[e], etapes[l]):
			l -= 1
		lisses.append(etapes[l])
		e = l
	# Un coin à moins d'une cellule de l'étape d'avant (le marcheur est déjà dessus) n'est pas une étape.
	var utiles := [lisses[0]]
	for m in range(1, lisses.size()):
		var p: Array = lisses[m]
		var prec: Array = utiles[utiles.size() - 1]
		if m < lisses.size() - 1 and _hypot2(p[0] - prec[0], p[2] - prec[2]) < cs:
			continue
		utiles.append(p)
	var rendu := []
	for u in utiles:
		rendu.append([_arrondi(u[0] * 1000.0) / 1000.0, _arrondi(u[1] * 1000.0) / 1000.0, _arrondi(u[2] * 1000.0) / 1000.0])
	return rendu

static func _nombre(v) -> float:
	if (typeof(v) == TYPE_FLOAT or typeof(v) == TYPE_INT) and is_finite(float(v)):
		return float(v)
	return 0.0

## « chemin depuis sentinelle vers voyageur » : la liste des étapes {x, y, z}, vide sans passage.
func chemin(depart, arrivee) -> Array:
	if typeof(depart) != TYPE_DICTIONARY or typeof(arrivee) != TYPE_DICTIONARY:
		return []
	var etapes := []
	for e in chemin_brut([_nombre(depart.get("x")), _nombre(depart.get("y")), _nombre(depart.get("z"))], [_nombre(arrivee.get("x")), _nombre(arrivee.get("y")), _nombre(arrivee.get("z"))]):
		etapes.append({"x": e[0], "y": e[1], "z": e[2]})
	return etapes
`;

/**
 * La carte navigable d'une scène dans principale.tscn (décision du responsable, 7 déc.) : un `NavigationRegion3D` dont
 * le `NavigationMesh` porte les polygones de la carte, pour la voir dans l'éditeur de Godot (l'éditeur ne dessine que
 * les régions allumées). Le jeu la retire dès son départ : la navigation de Godot ne s'en sert pas, les chemins restent
 * ceux de Humalis (humalis_chemins.gd). Les polygones de toutes les tuiles sont rangés dans un seul maillage, tournés dans
 * le sens que Godot attend (aire positive en x, z, comme ceux qu'il construit lui-même) ; la région est montée de 5 cm,
 * pour que le sol ne la cache pas dans l'éditeur. Rend la ressource et le nœud, ou undefined pour une carte illisible.
 */
export function navigationTscn(octets: Uint8Array, nom: string): { ressource: string; noeud: string } | undefined {
  let carte: CarteNav;
  try {
    carte = lireHnav(octets, nom);
  } catch {
    return undefined;
  }
  const sommets: string[] = [];
  const polygones: string[] = [];
  let base = 0;
  for (const t of carte.tuiles) {
    const n = t.sommets.length / 3;
    for (let i = 0; i < n; i++) sommets.push(`${nombreTscn(t.sommets[i * 3]!)}, ${nombreTscn(t.sommets[i * 3 + 1]!)}, ${nombreTscn(t.sommets[i * 3 + 2]!)}`);
    for (let p = 0; p < t.polygones.length / 12; p++) {
      const indices: number[] = [];
      for (let k = 0; k < 6; k++) {
        const s = t.polygones[p * 12 + k]!;
        if (s !== 0xffff) indices.push(s);
      }
      if (indices.length < 3) continue;
      let aire = 0;
      for (let k = 0; k < indices.length; k++) {
        const a = indices[k]!;
        const b = indices[(k + 1) % indices.length]!;
        aire += t.sommets[a * 3]! * t.sommets[b * 3 + 2]! - t.sommets[b * 3]! * t.sommets[a * 3 + 2]!;
      }
      if (aire < 0) indices.reverse();
      polygones.push(`PackedInt32Array(${indices.map((i) => i + base).join(', ')})`);
    }
    base += n;
  }
  const ressource = [
    '[sub_resource type="NavigationMesh" id="NavigationMesh_scene"]',
    `vertices = PackedVector3Array(${sommets.join(', ')})`,
    `polygons = [${polygones.join(', ')}]`,
    `cell_size = ${nombreTscn(carte.cs)}`,
    `agent_height = ${nombreTscn(carte.hauteur)}`,
    `agent_radius = ${nombreTscn(carte.rayon)}`,
    `agent_max_climb = ${nombreTscn(carte.montee)}`,
  ].join('\n');
  const noeud = [
    '[node name="CarteNavigable" type="NavigationRegion3D" parent="."]',
    'transform = Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0.05, 0)',
    'navigation_mesh = SubResource("NavigationMesh_scene")',
    `metadata/humalis_carte = ${chaineGd(`res://navigation/${nom}`)}`,
  ].join('\n');
  return { ressource, noeud };
}
