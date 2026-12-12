/**
 * Statistiques avancées (Z2.7) pour la cible Godot (GDScript 4.6).
 * Attention : dans `class H`, `static var e: bool` est le drapeau d'erreur ;
 * ne jamais nommer de variable locale `e`.
 */
export const STATISTIQUES_GD = String.raw`
# ─── Statistiques avancées (Z2.7) ─────────────────────────────────────────

static func _arrondir_stat(x: float) -> float:
	if is_nan(x) or is_inf(x) or x == 0.0:
		return 0.0
	var v: float = _douze_chiffres(x)
	return 0.0 if v == 0.0 else v

static func _lgamma_stat(z: float) -> float:
	var p := [
		0.99999999999980993,
		676.5203681218851,
		-1259.1392167224028,
		771.32342877765313,
		-176.61502916214059,
		12.507343278686905,
		-0.13857109526572012,
		9.9843695780195716e-6,
		1.5056327351493116e-7,
	]
	if z < 0.5:
		return log(PI / sin(PI * z)) - _lgamma_stat(1.0 - z)
	var zz: float = z - 1.0
	var x: float = p[0]
	for i in range(1, p.size()):
		x += p[i] / (zz + float(i))
	var t: float = zz + 7.5
	return 0.5 * log(2.0 * PI) + (zz + 0.5) * log(t) - t + log(x)

static func _betacf_stat(a: float, b: float, x: float) -> float:
	var fpmin := 1e-300
	var eps := 3e-15
	var qab: float = a + b
	var qap: float = a + 1.0
	var qam: float = a - 1.0
	var c := 1.0
	var d: float = 1.0 - (qab * x) / qap
	if absf(d) < fpmin:
		d = fpmin
	d = 1.0 / d
	var h: float = d
	for m in range(1, 201):
		var dm := float(m)
		var m2: float = 2.0 * dm
		var aa: float = (dm * (b - dm) * x) / ((qam + m2) * (a + m2))
		d = 1.0 + aa * d
		if absf(d) < fpmin:
			d = fpmin
		c = 1.0 + aa / c
		if absf(c) < fpmin:
			c = fpmin
		d = 1.0 / d
		h *= d * c
		aa = (-(a + dm) * (qab + dm) * x) / ((a + m2) * (qap + m2))
		d = 1.0 + aa * d
		if absf(d) < fpmin:
			d = fpmin
		c = 1.0 + aa / c
		if absf(c) < fpmin:
			c = fpmin
		d = 1.0 / d
		var delta: float = d * c
		h *= delta
		if absf(delta - 1.0) < eps:
			break
	return h

static func _betainc_stat(a: float, b: float, x: float) -> float:
	if x <= 0.0:
		return 0.0
	if x >= 1.0:
		return 1.0
	var bt: float = exp(_lgamma_stat(a + b) - _lgamma_stat(a) - _lgamma_stat(b) + a * log(x) + b * log(1.0 - x))
	if x < (a + 1.0) / (a + b + 2.0):
		return (bt * _betacf_stat(a, b, x)) / a
	return 1.0 - (bt * _betacf_stat(b, a, 1.0 - x)) / b

static func _nombres_stat(mot: String, liste):
	var l = _liste_lue(liste, mot)
	if l == null:
		return null
	var xs := []
	for v in l:
		xs.append(_nombre_lu(mot, v))
		if e:
			return null
	return xs

static func variance(liste):
	var x = _nombres_lus("variance de", liste)
	if x == null:
		return null
	var total := 0.0
	for v in x:
		total += v
	var moy: float = total / float(x.size())
	var ecarts := 0.0
	for v in x:
		var d: float = v - moy
		ecarts += d * d
	return _arrondir_stat(ecarts / float(x.size()))

static func ecart_type_echantillon(liste):
	var x = _nombres_stat("ecart type echantillon de", liste)
	if x == null:
		return null
	var n: int = x.size()
	if n < 2:
		erreur("« ecart type echantillon de » se calcule sur une liste qui a au moins deux nombres ; celle-ci en a %d." % n)
		return null
	var total := 0.0
	for v in x:
		total += v
	var moy: float = total / float(n)
	var ecarts := 0.0
	for v in x:
		var d: float = v - moy
		ecarts += d * d
	return _arrondir_stat(sqrt(ecarts / float(n - 1)))

static func quantile(q_brut, liste):
	var q: float = _nombre_lu("quantile … de", q_brut)
	if e:
		return null
	if is_nan(q) or is_inf(q) or q < 0.0 or q > 1.0:
		erreur("« quantile … de » attend une proportion entre 0 et 1.")
		return null
	var x = _nombres_lus("quantile … de", liste)
	if x == null:
		return null
	x.sort()
	var pos: float = float(x.size() - 1) * q
	var bas: int = int(floor(pos))
	var haut: int = int(ceil(pos))
	var frac: float = pos - float(bas)
	var valeur: float = x[bas] if bas == haut else x[bas] * (1.0 - frac) + x[haut] * frac
	return _arrondir_stat(valeur)

static func covariance(u, v):
	var xs = _nombres_stat("covariance de … et …", u)
	if xs == null:
		return null
	var ys = _nombres_stat("covariance de … et …", v)
	if ys == null:
		return null
	if xs.size() != ys.size():
		erreur("« covariance de … et … » : les deux listes ont autant de nombres ; ici %d et %d." % [xs.size(), ys.size()])
		return null
	if xs.size() < 2:
		erreur("« covariance de … et … » se calcule sur des listes d'au moins deux nombres ; ici %d." % xs.size())
		return null
	var n: int = xs.size()
	var sx := 0.0
	var sy := 0.0
	for i in range(n):
		sx += xs[i]
		sy += ys[i]
	var mx: float = sx / float(n)
	var my: float = sy / float(n)
	var sxy := 0.0
	for i in range(n):
		sxy += (xs[i] - mx) * (ys[i] - my)
	return _arrondir_stat(sxy / float(n - 1))

static func correlation(u, v):
	var xs = _nombres_stat("correlation de … et …", u)
	if xs == null:
		return null
	var ys = _nombres_stat("correlation de … et …", v)
	if ys == null:
		return null
	if xs.size() != ys.size():
		erreur("« correlation de … et … » : les deux listes ont autant de nombres ; ici %d et %d." % [xs.size(), ys.size()])
		return null
	if xs.size() < 2:
		erreur("« correlation de … et … » se calcule sur des listes d'au moins deux nombres ; ici %d." % xs.size())
		return null
	var n: int = xs.size()
	var sx := 0.0
	var sy := 0.0
	for i in range(n):
		sx += xs[i]
		sy += ys[i]
	var mx: float = sx / float(n)
	var my: float = sy / float(n)
	var sxx := 0.0
	var syy := 0.0
	var sxy := 0.0
	for i in range(n):
		var dx: float = xs[i] - mx
		var dy: float = ys[i] - my
		sxx += dx * dx
		syy += dy * dy
		sxy += dx * dy
	if sxx == 0.0 or syy == 0.0:
		erreur("« correlation de … et … » : une des listes est constante (sa variance est 0).")
		return null
	var r: float = sxy / sqrt(sxx * syy)
	if r > 1.0:
		r = 1.0
	if r < -1.0:
		r = -1.0
	return _arrondir_stat(r)

static func regression_lineaire(u, v):
	var xs = _nombres_stat("regression lineaire de … et …", u)
	if xs == null:
		return null
	var ys = _nombres_stat("regression lineaire de … et …", v)
	if ys == null:
		return null
	if xs.size() != ys.size():
		erreur("« regression lineaire de … et … » : les deux listes ont autant de nombres ; ici %d et %d." % [xs.size(), ys.size()])
		return null
	if xs.size() < 2:
		erreur("« regression lineaire de … et … » se calcule sur des listes d'au moins deux nombres ; ici %d." % xs.size())
		return null
	var n: int = xs.size()
	var sx := 0.0
	var sy := 0.0
	for i in range(n):
		sx += xs[i]
		sy += ys[i]
	var mx: float = sx / float(n)
	var my: float = sy / float(n)
	var sxx := 0.0
	var syy := 0.0
	var sxy := 0.0
	for i in range(n):
		var dx: float = xs[i] - mx
		var dy: float = ys[i] - my
		sxx += dx * dx
		syy += dy * dy
		sxy += dx * dy
	if sxx == 0.0:
		erreur("« regression lineaire de … et … » : tous les x sont identiques (impossible de tracer une droite).")
		return null
	var pente: float = sxy / sxx
	var ordonnee: float = my - pente * mx
	var r2: float = 1.0 if syy == 0.0 else (sxy * sxy) / (sxx * syy)
	if r2 > 1.0:
		r2 = 1.0
	if r2 < 0.0:
		r2 = 0.0
	return {
		"ordonnee": _arrondir_stat(ordonnee),
		"pente": _arrondir_stat(pente),
		"r2": _arrondir_stat(r2),
	}

static func test_student(u, v):
	var xs = _nombres_stat("test de student de … et …", u)
	if xs == null:
		return null
	var ys = _nombres_stat("test de student de … et …", v)
	if ys == null:
		return null
	var na: int = xs.size()
	var nb: int = ys.size()
	if na < 2 or nb < 2:
		erreur("« test de student de … et … » se calcule sur deux listes d'au moins deux nombres ; ici %d et %d." % [na, nb])
		return null
	var sx := 0.0
	var sy := 0.0
	for val in xs:
		sx += val
	for val in ys:
		sy += val
	var mx: float = sx / float(na)
	var my: float = sy / float(nb)
	var ssa := 0.0
	var ssb := 0.0
	for val in xs:
		var d: float = val - mx
		ssa += d * d
	for val in ys:
		var d: float = val - my
		ssb += d * d
	# Une liste constante a une variance nulle, même si sa moyenne s'arrondit (0,1 + 0,1 + 0,1 divisé par 3).
	if xs.count(xs[0]) == na:
		ssa = 0.0
	if ys.count(ys[0]) == nb:
		ssb = 0.0
	# Test de Welch : chaque liste garde sa propre variance ; degrés de liberté de Welch-Satterthwaite.
	var da := float(na - 1)
	var db := float(nb - 1)
	var va: float = ssa / da / float(na)
	var vb: float = ssb / db / float(nb)
	var s2: float = va + vb
	if s2 == 0.0:
		erreur("« test de student de … et … » : les deux listes sont constantes (variance nulle).")
		return null
	var df: float = 1.0 / ((va / s2) * (va / s2) / da + (vb / s2) * (vb / s2) / db)
	var t_val: float = (mx - my) / sqrt(s2)
	var x: float = df / (df + t_val * t_val)
	var p_val: float = _betainc_stat(df / 2.0, 0.5, x)
	if p_val > 1.0:
		p_val = 1.0
	if p_val < 0.0:
		p_val = 0.0
	return {
		"p": _arrondir_stat(p_val),
		"t": _arrondir_stat(t_val),
	}
`;
