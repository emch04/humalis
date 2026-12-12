/**
 * Algèbre linéaire avancée (Z2.4) pour la cible Godot (GDScript, PackedFloat64Array).
 * Attention : la classe H possède un champ statique `e` (état d'erreur) ; aucune variable locale
 * ne s'appelle `e` ici.
 */
export const ALGEBRE_GD = String.raw`
# ─── Algèbre linéaire avancée (Z2.4) ────────────────────────────────────

static func _hypot(a: float, b: float) -> float:
	var aa := absf(a)
	var bb := absf(b)
	if aa > bb:
		var r := bb / aa
		return aa * sqrt(1.0 + r * r)
	if bb == 0.0:
		return 0.0
	var r2 := aa / bb
	return bb * sqrt(1.0 + r2 * r2)

static func _norme_inf_mat(lignes: int, colonnes: int, m: PackedFloat64Array) -> float:
	var max_l := 0.0
	for i in lignes:
		var s := 0.0
		for j in colonnes:
			s += absf(m[i * colonnes + j])
		if s > max_l:
			max_l = s
	return max_l

static func _arrondi_rect_plat(lignes: int, colonnes: int, r: PackedFloat64Array) -> void:
	var max_ligne := PackedFloat64Array()
	max_ligne.resize(lignes)
	max_ligne.fill(0.0)
	var max_colonne := PackedFloat64Array()
	max_colonne.resize(colonnes)
	max_colonne.fill(0.0)
	for i in lignes:
		var ml := 0.0
		for j in colonnes:
			var ax := absf(r[i * colonnes + j])
			if ax > ml:
				ml = ax
			if ax > max_colonne[j]:
				max_colonne[j] = ax
		max_ligne[i] = ml
	for i in lignes:
		var ml := max_ligne[i]
		for j in colonnes:
			var idx := i * colonnes + j
			var ref := minf(ml, max_colonne[j])
			r[idx] = 0.0 if absf(r[idx]) <= ref * 1e-13 else _douze_chiffres(r[idx])

static func _arrondi_unitaire_plat(lignes: int, colonnes: int, r: PackedFloat64Array) -> Array:
	for i in lignes * colonnes:
		r[i] = 0.0 if absf(r[i]) <= 1e-12 else _douze_chiffres(r[i])
	return _depuis_matrice(lignes, colonnes, r)

## Met à 0 le bruit du calcul dans une solution (1,9e-16 au lieu de 0) : un coefficient tout petit à l'échelle du système
## et qui ne pèse rien (1e-13) dans aucune équation. Un petit coefficient demandé par une équation (1e-14) reste.
static func _effacer_negligeables(n: int, x: PackedFloat64Array, rhs: PackedFloat64Array, sol: PackedFloat64Array, nrhs: int) -> void:
	var max_a := 0.0
	for v in x:
		max_a = maxf(max_a, absf(v))
	var echelle := PackedFloat64Array()
	echelle.resize(n)
	for c in nrhs:
		var max_b := 0.0
		var fini := true
		for r in n:
			var s := absf(rhs[r * nrhs + c])
			max_b = maxf(max_b, s)
			for j in n:
				s += absf(x[r * n + j] * sol[j * nrhs + c])
			echelle[r] = s * 1e-13
			fini = fini and is_finite(echelle[r])
		if not fini:
			continue
		var seuil := 1e-13 * (max_b / max_a)
		for i in n:
			var v := sol[i * nrhs + c]
			if not (absf(v) <= seuil):
				continue
			var r := 0
			while r < n and absf(x[r * n + i] * v) <= echelle[r]:
				r += 1
			if r == n:
				sol[i * nrhs + c] = 0.0

static func resoudre_systeme(a, b):
	var x = _matrice_carree("resoudre systeme", a)
	if x == null:
		return null
	var n: int = x[0]
	var est_mat_b: bool = b is Array and b.size() > 0 and b[0] is Array
	var nrhs := 1
	var rhs := PackedFloat64Array()
	if est_mat_b:
		var mb = _matrice_lue("resoudre systeme", b)
		if mb == null:
			return null
		if mb[0] != n:
			erreur("« resoudre systeme » : la matrice a %d ligne%s, le second membre en a %d ; il en faut autant." % [n, _s(n), mb[0]])
			return null
		nrhs = mb[1]
		rhs = mb[2].duplicate()
	else:
		var vec = _liste_lue(b, "resoudre systeme")
		if vec == null:
			return null
		if vec.size() != n:
			erreur("« resoudre systeme » : la matrice a %d ligne%s, le second membre en a %d ; il en faut autant." % [n, _s(n), vec.size()])
			return null
		rhs.resize(n)
		for i in n:
			rhs[i] = _nombre_lu("resoudre systeme", vec[i])
			if e:
				return null
	# Deux lignes entières : former les mineurs avant de diviser, sans arrondir les pivots.
	if n == 2 and _tous_entiers(x[2]) and _tous_entiers(rhs):
		var det := _mineur_entier(x[2][0], x[2][1], x[2][2], x[2][3])
		if det == 0.0:
			erreur("« resoudre systeme » : ce système n'a pas de solution unique (la matrice n'est pas inversible).")
			return null
		var exacte := PackedFloat64Array()
		exacte.resize(2 * nrhs)
		var fini := is_finite(det)
		for j in nrhs:
			exacte[j] = _douze_chiffres(_mineur_entier(rhs[j], x[2][1], rhs[nrhs + j], x[2][3]) / det)
			exacte[nrhs + j] = _douze_chiffres(_mineur_entier(x[2][0], rhs[j], x[2][2], rhs[nrhs + j]) / det)
			fini = fini and is_finite(exacte[j]) and is_finite(exacte[nrhs + j])
		if fini:
			return _depuis_matrice(2, nrhs, exacte) if est_mat_b else [exacte[0], exacte[1]]
	var lu: PackedFloat64Array = x[2].duplicate()
	var sol := rhs.duplicate()
	var max_p := 0.0
	var min_p := INF
	var pivot_nul := false
	for k in n:
		var piv := k
		var val_max := absf(lu[k * n + k])
		for i in range(k + 1, n):
			var av := absf(lu[i * n + k])
			if av > val_max:
				val_max = av
				piv = i
		if val_max == 0.0:
			pivot_nul = true
			break
		if piv != k:
			for j in range(k, n):
				var t := lu[k * n + j]
				lu[k * n + j] = lu[piv * n + j]
				lu[piv * n + j] = t
			for c in nrhs:
				var t := sol[k * nrhs + c]
				sol[k * nrhs + c] = sol[piv * nrhs + c]
				sol[piv * nrhs + c] = t
		var p := lu[k * n + k]
		var ap := absf(p)
		if ap > max_p:
			max_p = ap
		if ap < min_p:
			min_p = ap
		for i in range(k + 1, n):
			var f := lu[i * n + k] / p
			if f == 0.0:
				continue
			for j in range(k + 1, n):
				lu[i * n + j] -= f * lu[k * n + j]
			for c in nrhs:
				sol[i * nrhs + c] -= f * sol[k * nrhs + c]
	if pivot_nul or not (max_p > 0.0):
		erreur("« resoudre systeme » : ce système n'a pas de solution unique (la matrice n'est pas inversible).")
		return null
	if min_p / max_p < 1e-15:
		var copie_b: PackedFloat64Array = x[2].duplicate()
		if _bareiss(n, copie_b, _tous_entiers(x[2])) == 0.0:
			erreur("« resoudre systeme » : ce système n'a pas de solution unique (la matrice n'est pas inversible).")
			return null
	for i in range(n - 1, -1, -1):
		var diag := lu[i * n + i]
		for c in nrhs:
			var s := sol[i * nrhs + c]
			for j in range(i + 1, n):
				s -= lu[i * n + j] * sol[j * nrhs + c]
			sol[i * nrhs + c] = s / diag
	_effacer_negligeables(n, x[2], rhs, sol, nrhs)
	for i in sol.size():
		sol[i] = _douze_chiffres(sol[i])
	if not est_mat_b:
		return Array(sol)
	return _depuis_matrice(n, nrhs, sol)

static func decomposition_lu(a):
	var x = _matrice_lue("decomposition lu de", a)
	if x == null:
		return null
	var m: int = x[0]
	var n: int = x[1]
	var k := mini(m, n)
	var w: PackedFloat64Array = x[2].duplicate()
	var perm := PackedInt32Array()
	perm.resize(m)
	for i in m:
		perm[i] = i
	for j in k:
		var piv := j
		var val_max := absf(w[j * n + j])
		for i in range(j + 1, m):
			var av := absf(w[i * n + j])
			if av > val_max:
				val_max = av
				piv = i
		if piv != j:
			for c in n:
				var t := w[j * n + c]
				w[j * n + c] = w[piv * n + c]
				w[piv * n + c] = t
			var tp := perm[j]
			perm[j] = perm[piv]
			perm[piv] = tp
		var diag := w[j * n + j]
		if diag != 0.0:
			for i in range(j + 1, m):
				var f := w[i * n + j] / diag
				w[i * n + j] = f
				for c in range(j + 1, n):
					w[i * n + c] -= f * w[j * n + c]
	var p_plat := PackedFloat64Array()
	p_plat.resize(m * m)
	p_plat.fill(0.0)
	for i in m:
		p_plat[perm[i] * m + i] = 1.0
	var l_plat := PackedFloat64Array()
	l_plat.resize(m * k)
	l_plat.fill(0.0)
	for i in m:
		for j in k:
			if i == j:
				l_plat[i * k + j] = 1.0
			elif i > j:
				l_plat[i * k + j] = w[i * n + j]
	var u_plat := PackedFloat64Array()
	u_plat.resize(k * n)
	u_plat.fill(0.0)
	for i in k:
		for j in range(i, n):
			u_plat[i * n + j] = w[i * n + j]
	_arrondi_rect_plat(m, k, l_plat)
	_arrondi_rect_plat(k, n, u_plat)
	return {"l": _depuis_matrice(m, k, l_plat), "u": _depuis_matrice(k, n, u_plat), "p": _depuis_matrice(m, m, p_plat)}

static func decomposition_qr(a):
	var x = _matrice_lue("decomposition qr de", a)
	if x == null:
		return null
	var m: int = x[0]
	var n: int = x[1]
	var k := mini(m, n)
	var r: PackedFloat64Array = x[2].duplicate()
	var taus := PackedFloat64Array()
	taus.resize(k)
	taus.fill(0.0)
	for j in k:
		var norm2 := 0.0
		for i in range(j, m):
			norm2 += r[i * n + j] * r[i * n + j]
		var norm := sqrt(norm2)
		if norm == 0.0:
			continue
		var rjj := r[j * n + j]
		var alpha := -norm if rjj >= 0.0 else norm
		var v0 := rjj - alpha
		var tau := -v0 / alpha
		taus[j] = tau
		r[j * n + j] = alpha
		for i in range(j + 1, m):
			r[i * n + j] /= v0
		for c in range(j + 1, n):
			var dot := r[j * n + c]
			for i in range(j + 1, m):
				dot += r[i * n + j] * r[i * n + c]
			dot *= tau
			r[j * n + c] -= dot
			for i in range(j + 1, m):
				r[i * n + c] -= dot * r[i * n + j]
	var q_plat := PackedFloat64Array()
	q_plat.resize(m * k)
	q_plat.fill(0.0)
	for i in k:
		q_plat[i * k + i] = 1.0
	for j in range(k - 1, -1, -1):
		var tau := taus[j]
		if tau == 0.0:
			continue
		for c in range(j, k):
			var dot := q_plat[j * k + c]
			for i in range(j + 1, m):
				dot += r[i * n + j] * q_plat[i * k + c]
			dot *= tau
			q_plat[j * k + c] -= dot
			for i in range(j + 1, m):
				q_plat[i * k + c] -= dot * r[i * n + j]
	var r_plat := PackedFloat64Array()
	r_plat.resize(k * n)
	r_plat.fill(0.0)
	for i in k:
		for j in range(i, n):
			r_plat[i * n + j] = r[i * n + j]
	for j in k:
		if r_plat[j * n + j] < 0.0:
			for i in m:
				q_plat[i * k + j] = -q_plat[i * k + j]
			for c in range(j, n):
				r_plat[j * n + c] = -r_plat[j * n + c]
	_arrondi_rect_plat(k, n, r_plat)
	for i in k:
		for j in i:
			r_plat[i * n + j] = 0.0
	return {"q": _arrondi_unitaire_plat(m, k, q_plat), "r": _depuis_matrice(k, n, r_plat)}

static func decomposition_cholesky(a):
	var x = _matrice_carree("decomposition cholesky de", a)
	if x == null:
		return null
	var n: int = x[0]
	var xv: PackedFloat64Array = x[2]
	for i in n:
		for j in range(i + 1, n):
			var ref := maxf(1.0, maxf(absf(xv[i * n + j]), absf(xv[j * n + i])))
			if absf(xv[i * n + j] - xv[j * n + i]) > 1e-10 * ref:
				erreur("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.")
				return null
	var l_plat := PackedFloat64Array()
	l_plat.resize(n * n)
	l_plat.fill(0.0)
	for i in n:
		for j in i:
			var s := xv[i * n + j]
			for k in j:
				s -= l_plat[i * n + k] * l_plat[j * n + k]
			l_plat[i * n + j] = s / l_plat[j * n + j]
		var d := xv[i * n + i]
		for k in i:
			d -= l_plat[i * n + k] * l_plat[i * n + k]
		if not (d > 0.0) or d <= 1e-15 * xv[i * n + i]:
			erreur("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.")
			return null
		l_plat[i * n + i] = sqrt(d)
	_arrondi_rect_plat(n, n, l_plat)
	for i in n:
		for j in range(i + 1, n):
			l_plat[i * n + j] = 0.0
	return _depuis_matrice(n, n, l_plat)

static func _cdiv(xr: float, xi: float, yr: float, yi: float) -> Array:
	if absf(yr) > absf(yi):
		var r := yi / yr
		var d := yr + r * yi
		return [(xr + r * xi) / d, (xi - r * xr) / d]
	var r2 := yr / yi
	var d2 := yi + r2 * yr
	return [(r2 * xr + xi) / d2, (r2 * xi - xr) / d2]

static func _eigen_sym(xv: PackedFloat64Array, n: int) -> Array:
	var v: PackedFloat64Array = xv.duplicate()
	var d := PackedFloat64Array()
	d.resize(n)
	var ee := PackedFloat64Array()
	ee.resize(n)
	ee.fill(0.0)
	for j in n:
		d[j] = v[(n - 1) * n + j]
	for i in range(n - 1, 0, -1):
		var scale := 0.0
		var h := 0.0
		for k in i:
			scale += absf(d[k])
		if scale == 0.0:
			ee[i] = d[i - 1]
			for j in i:
				d[j] = v[(i - 1) * n + j]
				v[i * n + j] = 0.0
				v[j * n + i] = 0.0
		else:
			for k in i:
				d[k] /= scale
				h += d[k] * d[k]
			var f := d[i - 1]
			var g := sqrt(h)
			if f > 0.0:
				g = -g
			ee[i] = scale * g
			h -= f * g
			d[i - 1] = f - g
			for j in i:
				ee[j] = 0.0
			for j in i:
				f = d[j]
				v[j * n + i] = f
				g = ee[j] + v[j * n + j] * f
				for k in range(j + 1, i):
					g += v[k * n + j] * d[k]
					ee[k] += v[k * n + j] * f
				ee[j] = g
			f = 0.0
			for j in i:
				ee[j] /= h
				f += ee[j] * d[j]
			var hh := f / (h + h)
			for j in i:
				ee[j] -= hh * d[j]
			for j in i:
				f = d[j]
				g = ee[j]
				for k in range(j, i):
					v[k * n + j] -= f * ee[k] + g * d[k]
				d[j] = v[(i - 1) * n + j]
				v[i * n + j] = 0.0
		d[i] = h
	for i in n - 1:
		v[(n - 1) * n + i] = v[i * n + i]
		v[i * n + i] = 1.0
		var h := d[i + 1]
		if h != 0.0:
			for k in i + 1:
				d[k] = v[k * n + (i + 1)] / h
			for j in i + 1:
				var g := 0.0
				for k in i + 1:
					g += v[k * n + (i + 1)] * v[k * n + j]
				for k in i + 1:
					v[k * n + j] -= g * d[k]
		for k in i + 1:
			v[k * n + (i + 1)] = 0.0
	for j in n:
		d[j] = v[(n - 1) * n + j]
		v[(n - 1) * n + j] = 0.0
	v[(n - 1) * n + (n - 1)] = 1.0
	ee[0] = 0.0
	for i in range(1, n):
		ee[i - 1] = ee[i]
	ee[n - 1] = 0.0
	var f0 := 0.0
	var tst1 := 0.0
	var eps := 2.220446049250313e-16
	for l in n:
		tst1 = maxf(tst1, absf(d[l]) + absf(ee[l]))
		var m := l
		while m < n and absf(ee[m]) > eps * tst1:
			m += 1
		if m > l:
			var iter := 0
			while true:
				iter += 1
				var g := d[l]
				var p := (d[l + 1] - g) / (2.0 * ee[l])
				var r := _hypot(p, 1.0)
				if p < 0.0:
					r = -r
				d[l] = ee[l] / (p + r)
				d[l + 1] = ee[l] * (p + r)
				var dl1 := d[l + 1]
				var h := g - d[l]
				for i in range(l + 2, n):
					d[i] -= h
				f0 += h
				p = d[m]
				var c := 1.0
				var c2 := 1.0
				var c3 := 1.0
				var el1 := ee[l + 1]
				var s := 0.0
				var s2 := 0.0
				for i in range(m - 1, l - 1, -1):
					c3 = c2
					c2 = c
					s2 = s
					g = c * ee[i]
					h = c * p
					r = _hypot(p, ee[i])
					ee[i + 1] = s * r
					s = ee[i] / r
					c = p / r
					p = c * d[i] - s * g
					d[i + 1] = h + s * (c * g + s * d[i])
					for k in n:
						h = v[k * n + (i + 1)]
						v[k * n + (i + 1)] = s * v[k * n + i] + c * h
						v[k * n + i] = c * v[k * n + i] - s * h
				p = -s * s2 * c3 * el1 * ee[l] / dl1
				ee[l] = s * p
				d[l] = c * p
				if absf(ee[l]) <= eps * tst1 or iter >= 200:
					break
		d[l] += f0
		ee[l] = 0.0
	var wi := PackedFloat64Array()
	wi.resize(n)
	wi.fill(0.0)
	return [d, wi, v]

static func _eigen_gen(xv: PackedFloat64Array, n: int) -> Array:
	var H_m: PackedFloat64Array = xv.duplicate()
	var V := PackedFloat64Array()
	V.resize(n * n)
	V.fill(0.0)
	for i in n:
		V[i * n + i] = 1.0
	var ort := PackedFloat64Array()
	ort.resize(n)
	ort.fill(0.0)
	var high := n - 1
	for m in range(1, high):
		var scale := 0.0
		for i in range(m, high + 1):
			scale += absf(H_m[i * n + (m - 1)])
		if scale != 0.0:
			var h := 0.0
			for i in range(high, m - 1, -1):
				ort[i] = H_m[i * n + (m - 1)] / scale
				h += ort[i] * ort[i]
			var g := sqrt(h)
			if ort[m] > 0.0:
				g = -g
			h -= ort[m] * g
			ort[m] -= g
			for j in range(m, n):
				var f := 0.0
				for i in range(high, m - 1, -1):
					f += ort[i] * H_m[i * n + j]
				f /= h
				for i in range(m, high + 1):
					H_m[i * n + j] -= f * ort[i]
			for i in range(0, high + 1):
				var f := 0.0
				for j in range(high, m - 1, -1):
					f += ort[j] * H_m[i * n + j]
				f /= h
				for j in range(m, high + 1):
					H_m[i * n + j] -= f * ort[j]
			ort[m] *= scale
			H_m[m * n + (m - 1)] = scale * g
	for m in range(high - 1, 0, -1):
		if H_m[m * n + (m - 1)] != 0.0:
			for i in range(m + 1, high + 1):
				ort[i] = H_m[i * n + (m - 1)]
			for j in range(m, high + 1):
				var g := 0.0
				for i in range(m, high + 1):
					g += ort[i] * V[i * n + j]
				g = (g / ort[m]) / H_m[m * n + (m - 1)]
				for i in range(m, high + 1):
					V[i * n + j] += g * ort[i]
	var d := PackedFloat64Array()
	d.resize(n)
	d.fill(0.0)
	var ee := PackedFloat64Array()
	ee.resize(n)
	ee.fill(0.0)
	var eps := 2.220446049250313e-16
	var norm := 0.0
	for i in n:
		for j in range(maxi(i - 1, 0), n):
			norm += absf(H_m[i * n + j])
	var nn := n - 1
	var exshift := 0.0
	var p := 0.0
	var q := 0.0
	var r := 0.0
	var s := 0.0
	var z := 0.0
	var iter := 0
	while nn >= 0:
		var l := nn
		while l > 0:
			s = absf(H_m[(l - 1) * n + (l - 1)]) + absf(H_m[l * n + l])
			if s == 0.0:
				s = norm
			if absf(H_m[l * n + (l - 1)]) < eps * s:
				H_m[l * n + (l - 1)] = 0.0
				break
			l -= 1
		if l == nn:
			H_m[nn * n + nn] += exshift
			d[nn] = H_m[nn * n + nn]
			ee[nn] = 0.0
			nn -= 1
			iter = 0
		elif l == nn - 1:
			var w := H_m[nn * n + (nn - 1)] * H_m[(nn - 1) * n + nn]
			p = (H_m[(nn - 1) * n + (nn - 1)] - H_m[nn * n + nn]) / 2.0
			q = p * p + w
			z = sqrt(absf(q))
			H_m[nn * n + nn] += exshift
			H_m[(nn - 1) * n + (nn - 1)] += exshift
			var xval := H_m[nn * n + nn]
			if q >= 0.0:
				z = p + z if p >= 0.0 else p - z
				d[nn - 1] = xval + z
				d[nn] = xval - w / z if z != 0.0 else d[nn - 1]
				ee[nn - 1] = 0.0
				ee[nn] = 0.0
				var x2 := H_m[nn * n + (nn - 1)]
				s = absf(x2) + absf(z)
				p = x2 / s
				q = z / s
				r = _hypot(p, q)
				p /= r
				q /= r
				for j in range(nn - 1, n):
					z = H_m[(nn - 1) * n + j]
					H_m[(nn - 1) * n + j] = q * z + p * H_m[nn * n + j]
					H_m[nn * n + j] = q * H_m[nn * n + j] - p * z
				for i in range(0, nn + 1):
					z = H_m[i * n + (nn - 1)]
					H_m[i * n + (nn - 1)] = q * z + p * H_m[i * n + nn]
					H_m[i * n + nn] = q * H_m[i * n + nn] - p * z
				for i in n:
					z = V[i * n + (nn - 1)]
					V[i * n + (nn - 1)] = q * z + p * V[i * n + nn]
					V[i * n + nn] = q * V[i * n + nn] - p * z
			else:
				d[nn - 1] = xval + p
				d[nn] = xval + p
				ee[nn - 1] = z
				ee[nn] = -z
			nn -= 2
			iter = 0
		else:
			var xval := H_m[nn * n + nn]
			var yval := 0.0
			var w := 0.0
			if l < nn:
				yval = H_m[(nn - 1) * n + (nn - 1)]
				w = H_m[nn * n + (nn - 1)] * H_m[(nn - 1) * n + nn]
			if iter == 10:
				exshift += xval
				for i in range(0, nn + 1):
					H_m[i * n + i] -= xval
				s = absf(H_m[nn * n + (nn - 1)]) + absf(H_m[(nn - 1) * n + (nn - 2)])
				xval = 0.75 * s
				yval = xval
				w = -0.4375 * s * s
			if iter == 30:
				s = (yval - xval) / 2.0
				s = s * s + w
				if s > 0.0:
					s = sqrt(s)
					if yval < xval:
						s = -s
					s = xval - w / ((yval - xval) / 2.0 + s)
					for i in range(0, nn + 1):
						H_m[i * n + i] -= s
					exshift += s
					xval = 0.964
					yval = 0.964
					w = 0.964
			iter += 1
			if iter > 300:
				break
			var m := nn - 2
			while m >= l:
				z = H_m[m * n + m]
				r = xval - z
				s = yval - z
				p = (r * s - w) / H_m[(m + 1) * n + m] + H_m[m * n + (m + 1)]
				q = H_m[(m + 1) * n + (m + 1)] - z - r - s
				r = H_m[(m + 2) * n + (m + 1)]
				s = absf(p) + absf(q) + absf(r)
				p /= s
				q /= s
				r /= s
				if m == l:
					break
				if absf(H_m[m * n + (m - 1)]) * (absf(q) + absf(r)) < eps * (absf(p) * (absf(H_m[(m - 1) * n + (m - 1)]) + absf(z) + absf(H_m[(m + 1) * n + (m + 1)]))):
					break
				m -= 1
			for i in range(m + 2, nn + 1):
				H_m[i * n + (i - 2)] = 0.0
				if i > m + 2:
					H_m[i * n + (i - 3)] = 0.0
			for k in range(m, nn):
				var notlast := k != nn - 1
				if k != m:
					p = H_m[k * n + (k - 1)]
					q = H_m[(k + 1) * n + (k - 1)]
					r = H_m[(k + 2) * n + (k - 1)] if notlast else 0.0
					xval = absf(p) + absf(q) + absf(r)
					if xval == 0.0:
						continue
					p /= xval
					q /= xval
					r /= xval
				s = sqrt(p * p + q * q + r * r)
				if p < 0.0:
					s = -s
				if s != 0.0:
					if k != m:
						H_m[k * n + (k - 1)] = -s * xval
					elif l != m:
						H_m[k * n + (k - 1)] = -H_m[k * n + (k - 1)]
					p += s
					xval = p / s
					yval = q / s
					z = r / s
					q /= p
					r /= p
					for j in range(k, n):
						p = H_m[k * n + j] + q * H_m[(k + 1) * n + j]
						if notlast:
							p += r * H_m[(k + 2) * n + j]
							H_m[(k + 2) * n + j] -= p * z
						H_m[k * n + j] -= p * xval
						H_m[(k + 1) * n + j] -= p * yval
					for i in range(0, mini(nn, k + 3) + 1):
						p = xval * H_m[i * n + k] + yval * H_m[i * n + (k + 1)]
						if notlast:
							p += z * H_m[i * n + (k + 2)]
							H_m[i * n + (k + 2)] -= p * r
						H_m[i * n + k] -= p
						H_m[i * n + (k + 1)] -= p * q
					for i in n:
						p = xval * V[i * n + k] + yval * V[i * n + (k + 1)]
						if notlast:
							p += z * V[i * n + (k + 2)]
							V[i * n + (k + 2)] -= p * r
						V[i * n + k] -= p
						V[i * n + (k + 1)] -= p * q
	if norm != 0.0:
		for k in range(n - 1, -1, -1):
			p = d[k]
			q = ee[k]
			if q == 0.0:
				var l := k
				H_m[k * n + k] = 1.0
				for i in range(k - 1, -1, -1):
					var w := H_m[i * n + i] - p
					r = 0.0
					for j in range(l, k + 1):
						r += H_m[i * n + j] * H_m[j * n + k]
					if ee[i] < 0.0:
						z = w
						s = r
					else:
						l = i
						if ee[i] == 0.0:
							H_m[i * n + k] = -r / w if w != 0.0 else -r / (eps * norm)
						else:
							var x1 := H_m[i * n + (i + 1)]
							var y1 := H_m[(i + 1) * n + i]
							var q1 := (d[i] - p) * (d[i] - p) + ee[i] * ee[i]
							var t1 := (x1 * s - z * r) / q1
							H_m[i * n + k] = t1
							H_m[(i + 1) * n + k] = (-r - w * t1) / x1 if absf(x1) > absf(z) else (-s - y1 * t1) / z
						var tmax := absf(H_m[i * n + k])
						if (eps * tmax) * tmax > 1.0:
							for j in range(i, k + 1):
								H_m[j * n + k] /= tmax
			elif q < 0.0:
				var l := k - 1
				if absf(H_m[k * n + (k - 1)]) > absf(H_m[(k - 1) * n + k]):
					H_m[(k - 1) * n + (k - 1)] = q / H_m[k * n + (k - 1)]
					H_m[(k - 1) * n + k] = -(H_m[k * n + k] - p) / H_m[k * n + (k - 1)]
				else:
					var cd := _cdiv(0.0, -H_m[(k - 1) * n + k], H_m[(k - 1) * n + (k - 1)] - p, q)
					H_m[(k - 1) * n + (k - 1)] = cd[0]
					H_m[(k - 1) * n + k] = cd[1]
				H_m[k * n + (k - 1)] = 0.0
				H_m[k * n + k] = 1.0
				for i in range(k - 2, -1, -1):
					var ra := 0.0
					var sa := 0.0
					for j in range(l, k + 1):
						ra += H_m[i * n + j] * H_m[j * n + (k - 1)]
						sa += H_m[i * n + j] * H_m[j * n + k]
					var w := H_m[i * n + i] - p
					if ee[i] < 0.0:
						z = w
						r = ra
						s = sa
					else:
						l = i
						if ee[i] == 0.0:
							var cd := _cdiv(-ra, -sa, w, q)
							H_m[i * n + (k - 1)] = cd[0]
							H_m[i * n + k] = cd[1]
						else:
							var x1 := H_m[i * n + (i + 1)]
							var y1 := H_m[(i + 1) * n + i]
							var vr := (d[i] - p) * (d[i] - p) + ee[i] * ee[i] - q * q
							var vi := (d[i] - p) * 2.0 * q
							if vr == 0.0 and vi == 0.0:
								vr = eps * norm * (absf(w) + absf(q) + absf(x1) + absf(y1) + absf(z))
							var cd := _cdiv(x1 * r - z * ra + q * sa, x1 * s - z * sa - q * ra, vr, vi)
							H_m[i * n + (k - 1)] = cd[0]
							H_m[i * n + k] = cd[1]
							if absf(x1) > absf(z) + absf(q):
								H_m[(i + 1) * n + (k - 1)] = (-ra - w * H_m[i * n + (k - 1)] + q * H_m[i * n + k]) / x1
								H_m[(i + 1) * n + k] = (-sa - w * H_m[i * n + k] - q * H_m[i * n + (k - 1)]) / x1
							else:
								var cd2 := _cdiv(-r - y1 * H_m[i * n + (k - 1)], -s - y1 * H_m[i * n + k], z, q)
								H_m[(i + 1) * n + (k - 1)] = cd2[0]
								H_m[(i + 1) * n + k] = cd2[1]
						var tmax := maxf(absf(H_m[i * n + (k - 1)]), absf(H_m[i * n + k]))
						if (eps * tmax) * tmax > 1.0:
							for j in range(i, k + 1):
								H_m[j * n + (k - 1)] /= tmax
								H_m[j * n + k] /= tmax
		for j in range(n - 1, -1, -1):
			for i in n:
				var sum := 0.0
				for k in range(0, j + 1):
					sum += V[i * n + k] * H_m[k * n + j]
				V[i * n + j] = sum
	return [d, ee, V]

static func _calculer_eigen(mot: String, a, avec_vecteurs: bool):
	var x = _matrice_carree(mot, a)
	if x == null:
		return null
	var n: int = x[0]
	var xv: PackedFloat64Array = x[2]
	var max_a := 0.0
	for v in xv:
		if absf(v) > max_a:
			max_a = absf(v)
	var sym := true
	for i in n:
		if not sym:
			break
		for j in range(i + 1, n):
			if absf(xv[i * n + j] - xv[j * n + i]) > 1e-14 * (max_a if max_a > 0.0 else 1.0):
				sym = false
				break
	var res := _eigen_sym(xv, n) if sym else _eigen_gen(xv, n)
	var wr: PackedFloat64Array = res[0]
	var wi: PackedFloat64Array = res[1]
	var v_plat: PackedFloat64Array = res[2]
	var echelle := _norme_inf_mat(n, n, xv)
	for k in n:
		var md := _hypot(wr[k], wi[k])
		if md > echelle:
			echelle = md
	var seuil := echelle * 1e-12
	var blocs := []
	var k := 0
	while k < n:
		var re := 0.0 if absf(wr[k]) <= seuil else _douze_chiffres(wr[k])
		var im := 0.0 if absf(wi[k]) <= seuil else _douze_chiffres(wi[k])
		if im != 0.0 and k + 1 < n:
			var im_pos := absf(im)
			var re2 := 0.0 if absf(wr[k + 1]) <= seuil else _douze_chiffres(wr[k + 1])
			var re_moy := _douze_chiffres((re + re2) / 2.0)
			var re_fin := 0.0 if absf(re_moy) <= seuil else re_moy
			var u := PackedFloat64Array()
			var w := PackedFloat64Array()
			if avec_vecteurs:
				u.resize(n)
				w.resize(n)
				var signe_im := -1.0 if wi[k] < 0.0 else 1.0
				var n2 := 0.0
				for i in n:
					u[i] = v_plat[i * n + k]
					w[i] = signe_im * v_plat[i * n + (k + 1)]
					n2 += u[i] * u[i] + w[i] * w[i]
				var nr := sqrt(n2)
				if nr > 0.0:
					for i in n:
						u[i] /= nr
						w[i] /= nr
				var max_mod := 0.0
				for i in n:
					var md := _hypot(u[i], w[i])
					if md > max_mod:
						max_mod = md
				if max_mod > 0.0:
					var idx := 0
					for i in n:
						if _hypot(u[i], w[i]) >= max_mod * (1.0 - 1e-9):
							idx = i
							break
					var md := _hypot(u[idx], w[idx])
					var c := u[idx] / md
					var s := w[idx] / md
					for i in n:
						var ui := u[i]
						var wi_ := w[i]
						u[i] = c * ui + s * wi_
						w[i] = -s * ui + c * wi_
			blocs.append([re_fin, im_pos, true, u, w])
			k += 2
		else:
			var u := PackedFloat64Array()
			if avec_vecteurs:
				u.resize(n)
				var n2 := 0.0
				for i in n:
					u[i] = v_plat[i * n + k]
					n2 += u[i] * u[i]
				var nr := sqrt(n2)
				if nr > 0.0:
					for i in n:
						u[i] /= nr
				var max_abs := 0.0
				for i in n:
					if absf(u[i]) > max_abs:
						max_abs = absf(u[i])
				if max_abs > 0.0:
					var idx := 0
					for i in n:
						if absf(u[i]) >= max_abs * (1.0 - 1e-9):
							idx = i
							break
					if u[idx] < 0.0:
						for i in n:
							u[i] = -u[i]
			blocs.append([re, 0.0, false, u, PackedFloat64Array()])
			k += 1
	for i in range(1, blocs.size()):
		var cle = blocs[i]
		var j := i - 1
		while j >= 0 and (blocs[j][0] < cle[0] or (blocs[j][0] == cle[0] and blocs[j][1] < cle[1])):
			blocs[j + 1] = blocs[j]
			j -= 1
		blocs[j + 1] = cle
	var valeurs := []
	var vecs := PackedFloat64Array()
	if avec_vecteurs:
		vecs.resize(n * n)
		vecs.fill(0.0)
	var col := 0
	for bl in blocs:
		if bl[2]:
			valeurs.append({"reelle": bl[0], "imaginaire": bl[1]})
			valeurs.append({"reelle": bl[0], "imaginaire": -bl[1]})
			if avec_vecteurs:
				for i in n:
					vecs[i * n + col] = bl[3][i]
					vecs[i * n + col + 1] = bl[4][i]
			col += 2
		else:
			valeurs.append({"reelle": bl[0], "imaginaire": 0.0})
			if avec_vecteurs:
				for i in n:
					vecs[i * n + col] = bl[3][i]
			col += 1
	if not avec_vecteurs:
		return valeurs
	return {"valeurs": valeurs, "vecteurs": _arrondi_unitaire_plat(n, n, vecs)}

static func valeurs_propres(a):
	return _calculer_eigen("valeurs propres de", a, false)

static func vecteurs_propres(a):
	return _calculer_eigen("vecteurs propres de", a, true)

static func _svd_grand(a_in: PackedFloat64Array, m: int, n: int) -> Array:
	var A: PackedFloat64Array = a_in.duplicate()
	var nu := n
	var s := PackedFloat64Array()
	s.resize(n)
	s.fill(0.0)
	var U := PackedFloat64Array()
	U.resize(m * nu)
	U.fill(0.0)
	var V := PackedFloat64Array()
	V.resize(n * n)
	V.fill(0.0)
	var ee := PackedFloat64Array()
	ee.resize(n)
	ee.fill(0.0)
	var work := PackedFloat64Array()
	work.resize(m)
	work.fill(0.0)
	var nct := mini(m - 1, n)
	var nrt := maxi(0, n - 2)
	for k in maxi(nct, nrt):
		if k < nct:
			s[k] = 0.0
			for i in range(k, m):
				s[k] = _hypot(s[k], A[i * n + k])
			if s[k] != 0.0:
				if A[k * n + k] < 0.0:
					s[k] = -s[k]
				for i in range(k, m):
					A[i * n + k] /= s[k]
				A[k * n + k] += 1.0
			s[k] = -s[k]
		for j in range(k + 1, n):
			if k < nct and s[k] != 0.0:
				var t := 0.0
				for i in range(k, m):
					t += A[i * n + k] * A[i * n + j]
				t = -t / A[k * n + k]
				for i in range(k, m):
					A[i * n + j] += t * A[i * n + k]
			ee[j] = A[k * n + j]
		if k < nct:
			for i in range(k, m):
				U[i * nu + k] = A[i * n + k]
		if k < nrt:
			ee[k] = 0.0
			for i in range(k + 1, n):
				ee[k] = _hypot(ee[k], ee[i])
			if ee[k] != 0.0:
				if ee[k + 1] < 0.0:
					ee[k] = -ee[k]
				for i in range(k + 1, n):
					ee[i] /= ee[k]
				ee[k + 1] += 1.0
			ee[k] = -ee[k]
			if k + 1 < m and ee[k] != 0.0:
				for i in range(k + 1, m):
					work[i] = 0.0
				for j in range(k + 1, n):
					for i in range(k + 1, m):
						work[i] += ee[j] * A[i * n + j]
				for j in range(k + 1, n):
					var t := -ee[j] / ee[k + 1]
					for i in range(k + 1, m):
						A[i * n + j] += t * work[i]
			for i in range(k + 1, n):
				V[i * n + k] = ee[i]
	var p := n
	if nct < n:
		s[nct] = A[nct * n + nct]
	if nrt + 1 < p:
		ee[nrt] = A[nrt * n + (p - 1)]
	ee[p - 1] = 0.0
	for j in range(nct, nu):
		for i in m:
			U[i * nu + j] = 0.0
		U[j * nu + j] = 1.0
	for k in range(nct - 1, -1, -1):
		if s[k] != 0.0:
			for j in range(k + 1, nu):
				var t := 0.0
				for i in range(k, m):
					t += U[i * nu + k] * U[i * nu + j]
				t = -t / U[k * nu + k]
				for i in range(k, m):
					U[i * nu + j] += t * U[i * nu + k]
			for i in range(k, m):
				U[i * nu + k] = -U[i * nu + k]
			U[k * nu + k] += 1.0
			for i in k:
				U[i * nu + k] = 0.0
		else:
			for i in m:
				U[i * nu + k] = 0.0
			U[k * nu + k] = 1.0
	for k in range(n - 1, -1, -1):
		if k < nrt and ee[k] != 0.0:
			for j in range(k + 1, nu):
				var t := 0.0
				for i in range(k + 1, n):
					t += V[i * n + k] * V[i * n + j]
				t = -t / V[(k + 1) * n + k]
				for i in range(k + 1, n):
					V[i * n + j] += t * V[i * n + k]
		for i in n:
			V[i * n + k] = 0.0
		V[k * n + k] = 1.0
	var pp := p - 1
	var eps := 2.220446049250313e-16
	var tiny := 1e-290
	var iter := 0
	while p > 0 and iter < 500:
		var k := p - 2
		var kase := 0
		while k >= -1:
			if k == -1:
				break
			if absf(ee[k]) <= tiny + eps * (absf(s[k]) + absf(s[k + 1])):
				ee[k] = 0.0
				break
			k -= 1
		if k == p - 2:
			kase = 4
		else:
			var ks := p - 1
			while ks >= k:
				if ks == k:
					break
				var t := (absf(ee[ks]) if ks != p else 0.0) + (absf(ee[ks - 1]) if ks != k + 1 else 0.0)
				if absf(s[ks]) <= tiny + eps * t:
					s[ks] = 0.0
					break
				ks -= 1
			if ks == k:
				kase = 3
			elif ks == p - 1:
				kase = 1
			else:
				kase = 2
				k = ks
		k += 1
		if kase == 1:
			var f := ee[p - 2]
			ee[p - 2] = 0.0
			for j in range(p - 2, k - 1, -1):
				var t := _hypot(s[j], f)
				var cs := s[j] / t
				var sn := f / t
				s[j] = t
				if j != k:
					f = -sn * ee[j - 1]
					ee[j - 1] = cs * ee[j - 1]
				for i in n:
					var tv := cs * V[i * n + j] + sn * V[i * n + (p - 1)]
					V[i * n + (p - 1)] = -sn * V[i * n + j] + cs * V[i * n + (p - 1)]
					V[i * n + j] = tv
		elif kase == 2:
			var f := ee[k - 1]
			ee[k - 1] = 0.0
			for j in range(k, p):
				var t := _hypot(s[j], f)
				var cs := s[j] / t
				var sn := f / t
				s[j] = t
				f = -sn * ee[j]
				ee[j] = cs * ee[j]
				for i in m:
					var tu := cs * U[i * nu + j] + sn * U[i * nu + (k - 1)]
					U[i * nu + (k - 1)] = -sn * U[i * nu + j] + cs * U[i * nu + (k - 1)]
					U[i * nu + j] = tu
		elif kase == 3:
			var scale := maxf(maxf(maxf(absf(s[p - 1]), absf(s[p - 2])), maxf(absf(ee[p - 2]), absf(s[k]))), absf(ee[k]))
			var sp := s[p - 1] / scale
			var spm1 := s[p - 2] / scale
			var epm1 := ee[p - 2] / scale
			var sk := s[k] / scale
			var ek := ee[k] / scale
			var b := ((spm1 + sp) * (spm1 - sp) + epm1 * epm1) / 2.0
			var c := (sp * epm1) * (sp * epm1)
			var shift := 0.0
			if b != 0.0 or c != 0.0:
				shift = sqrt(b * b + c)
				if b < 0.0:
					shift = -shift
				shift = c / (b + shift)
			var f := (sk + sp) * (sk - sp) + shift
			var g := sk * ek
			for j in range(k, p - 1):
				var t := _hypot(f, g)
				var cs := f / t
				var sn := g / t
				if j != k:
					ee[j - 1] = t
				f = cs * s[j] + sn * ee[j]
				ee[j] = cs * ee[j] - sn * s[j]
				g = sn * s[j + 1]
				s[j + 1] = cs * s[j + 1]
				for i in n:
					var tv := cs * V[i * n + j] + sn * V[i * n + (j + 1)]
					V[i * n + (j + 1)] = -sn * V[i * n + j] + cs * V[i * n + (j + 1)]
					V[i * n + j] = tv
				t = _hypot(f, g)
				cs = f / t
				sn = g / t
				s[j] = t
				f = cs * ee[j] + sn * s[j + 1]
				s[j + 1] = -sn * ee[j] + cs * s[j + 1]
				g = sn * ee[j + 1]
				ee[j + 1] = cs * ee[j + 1]
				for i in m:
					var tu := cs * U[i * nu + j] + sn * U[i * nu + (j + 1)]
					U[i * nu + (j + 1)] = -sn * U[i * nu + j] + cs * U[i * nu + (j + 1)]
					U[i * nu + j] = tu
			ee[p - 2] = f
			iter += 1
		else:
			if s[k] <= 0.0:
				s[k] = -s[k] if s[k] < 0.0 else 0.0
				for i in pp + 1:
					V[i * n + k] = -V[i * n + k]
			while k < pp:
				if s[k] >= s[k + 1]:
					break
				var t := s[k]
				s[k] = s[k + 1]
				s[k + 1] = t
				for i in n:
					t = V[i * n + (k + 1)]
					V[i * n + (k + 1)] = V[i * n + k]
					V[i * n + k] = t
				for i in m:
					t = U[i * nu + (k + 1)]
					U[i * nu + (k + 1)] = U[i * nu + k]
					U[i * nu + k] = t
				k += 1
			iter = 0
			p -= 1
	return [U, s, V]

static func decomposition_svd(a):
	var x = _matrice_lue("decomposition svd de", a)
	if x == null:
		return null
	var m: int = x[0]
	var n: int = x[1]
	var k := mini(m, n)
	var u_plat := PackedFloat64Array()
	u_plat.resize(m * k)
	var vt_plat := PackedFloat64Array()
	vt_plat.resize(k * n)
	var s_arr: PackedFloat64Array
	if m >= n:
		var r := _svd_grand(x[2], m, n)
		u_plat = r[0]
		s_arr = r[1]
		var v: PackedFloat64Array = r[2]
		for j in k:
			for i in n:
				vt_plat[j * n + i] = v[i * n + j]
	else:
		var xt := PackedFloat64Array()
		xt.resize(n * m)
		for i in m:
			for j in n:
				xt[j * m + i] = x[2][i * n + j]
		var r := _svd_grand(xt, n, m)
		u_plat = r[2]
		s_arr = r[1]
		var u_t: PackedFloat64Array = r[0]
		for j in k:
			for i in n:
				vt_plat[j * n + i] = u_t[i * k + j]
	for j in k:
		var max_abs := 0.0
		for i in m:
			if absf(u_plat[i * k + j]) > max_abs:
				max_abs = absf(u_plat[i * k + j])
		if max_abs > 0.0:
			var idx := 0
			for i in m:
				if absf(u_plat[i * k + j]) >= max_abs * (1.0 - 1e-9):
					idx = i
					break
			if u_plat[idx * k + j] < 0.0:
				for i in m:
					u_plat[i * k + j] = -u_plat[i * k + j]
				for c in n:
					vt_plat[j * n + c] = -vt_plat[j * n + c]
	var s_max := s_arr[0] if k > 0 else 0.0
	var vals := []
	for j in k:
		vals.append(0.0 if absf(s_arr[j]) <= s_max * 1e-13 else _douze_chiffres(s_arr[j]))
	return {"u": _arrondi_unitaire_plat(m, k, u_plat), "valeurs": vals, "vt": _arrondi_unitaire_plat(k, n, vt_plat)}
`;
