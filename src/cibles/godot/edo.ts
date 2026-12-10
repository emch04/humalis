/**
 * Équations différentielles ordinaires (Z2.6) pour la cible Godot (GDScript 4.6).
 * Mode standard : Dormand-Prince RK45 adaptatif ; Mode raide : SDIRK3(2) Alexander L-stable.
 * Ne jamais nommer de variable locale `e` dans `class H`.
 */
export const EDO_GD = String.raw`
# ─── Équations différentielles ordinaires (Z2.6) ──────────────────────────

static func _edo_lu_fact(mat: Array, piv: Array, n: int) -> bool:
	for i in range(n):
		piv[i] = i
	for k in range(n):
		var max_r: int = k
		var max_v: float = absf(mat[k * n + k])
		for i in range(k + 1, n):
			var av: float = absf(mat[i * n + k])
			if av > max_v:
				max_v = av
				max_r = i
		if max_v == 0.0 or is_nan(max_v) or is_inf(max_v):
			return false
		if max_r != k:
			var tp: int = piv[k]
			piv[k] = piv[max_r]
			piv[max_r] = tp
			for j in range(n):
				var tmp: float = mat[k * n + j]
				mat[k * n + j] = mat[max_r * n + j]
				mat[max_r * n + j] = tmp
		var diag: float = mat[k * n + k]
		# Les zéros exacts de la ligne pivot ne contribuent pas à l'élimination.
		var dernier: int = n - 1
		while dernier > k and mat[k * n + dernier] == 0.0:
			dernier -= 1
		for i in range(k + 1, n):
			var coef: float = mat[i * n + k]
			if coef == 0.0:
				continue
			var fac: float = coef / diag
			mat[i * n + k] = fac
			for j in range(k + 1, dernier + 1):
				mat[i * n + j] -= fac * mat[k * n + j]
	return true

static func _edo_lu_resoudre(lu: Array, piv: Array, rhs: Array, dst: Array, n: int) -> void:
	for i in range(n):
		dst[i] = rhs[piv[i]]
	for i in range(1, n):
		var s: float = dst[i]
		for j in range(i):
			s -= lu[i * n + j] * dst[j]
		dst[i] = s
	for i in range(n - 1, -1, -1):
		var s: float = dst[i]
		for j in range(i + 1, n):
			s -= lu[i * n + j] * dst[j]
		dst[i] = s / lu[i * n + i]

static func _edo_evaluer(f: Callable, t: float, y: Array, dst: Array, n: int) -> bool:
	var yl := []
	for i in range(n):
		yl.append(y[i])
	var brut = _appel(f, [t, yl])
	if e:
		return false
	if not (brut is Array) or brut.size() != n:
		erreur("« resoudre equation differentielle » : la fonction dérivée doit rendre une liste de %d nombres." % n)
		return false
	for i in range(n):
		var v: float = _nombre_lu("resoudre equation differentielle", brut[i])
		if e:
			return false
		if is_nan(v) or is_inf(v):
			erreur("« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).")
			return false
		dst[i] = v
	return true

static func _edo_point(t: float, y: Array, n: int) -> Dictionary:
	var yl := []
	for i in range(n):
		yl.append(_arrondir_stat(y[i]))
	return {"t": _arrondir_stat(t), "y": yl}

static func resoudre_edo(f_brut, y0_brut, t0_brut, t1_brut, pas_brut, raide_brut):
	if not (f_brut is Callable):
		erreur("« resoudre equation differentielle » attend une fonction dérivée f(t, y).")
		return null
	var f: Callable = f_brut
	var y0 = _nombres_stat("resoudre equation differentielle", y0_brut)
	if y0 == null:
		return null
	var n: int = y0.size()
	if n == 0:
		erreur("« resoudre equation differentielle » attend un état initial non vide (liste de nombres).")
		return null
	var t0: float = _nombre_lu("resoudre equation differentielle", t0_brut)
	var t1: float = _nombre_lu("resoudre equation differentielle", t1_brut)
	var pas: float = _nombre_lu("resoudre equation differentielle", pas_brut)
	if e:
		return null
	var raide: bool = raide_brut == true
	if is_nan(pas) or is_inf(pas) or pas <= 0.0:
		erreur("« resoudre equation differentielle » attend un pas strictement positif.")
		return null
	if is_nan(t0) or is_inf(t0) or is_nan(t1) or is_inf(t1) or t1 < t0:
		erreur("« resoudre equation differentielle » attend un temps de fin supérieur ou égal au temps de départ.")
		return null
	var y := []
	y.resize(n)
	for i in range(n):
		y[i] = y0[i]
	var nb: int = int(floor((t1 - t0) / pas + 1e-12))
	var temps := []
	for k in range(nb + 1):
		var raw: float = t0 + float(k) * pas
		var tk: float = t1 if (k == nb and absf(raw - t1) <= 1e-12 * pas) else minf(raw, t1)
		temps.append(tk)
	if t1 - temps[temps.size() - 1] > 1e-12 * pas:
		temps.append(t1)
	var trajectoire := [_edo_point(temps[0], y, n)]
	var pas_total := 0
	for idx in range(1, temps.size()):
		var t_depart: float = temps[idx - 1]
		var t_cible: float = temps[idx]
		if not raide:
			var rtol := 1e-9
			var atol := 1e-11
			var t: float = t_depart
			var h: float = minf(t_cible - t, maxf((t_cible - t) * 0.05, 1e-6))
			var k1 := []; k1.resize(n)
			var k2 := []; k2.resize(n)
			var k3 := []; k3.resize(n)
			var k4 := []; k4.resize(n)
			var k5 := []; k5.resize(n)
			var k6 := []; k6.resize(n)
			var k7 := []; k7.resize(n)
			var yt := []; yt.resize(n)
			var y_new := []; y_new.resize(n)
			if not _edo_evaluer(f, t, y, k1, n):
				return null
			while t < t_cible - 1e-15:
				if pas_total >= 200000:
					erreur("« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).")
					return null
				if t + h > t_cible:
					h = t_cible - t
				for i in range(n):
					yt[i] = y[i] + h * (0.2 * k1[i])
				if not _edo_evaluer(f, t + 0.2 * h, yt, k2, n): return null
				for i in range(n):
					yt[i] = y[i] + h * ((3.0 / 40.0) * k1[i] + (9.0 / 40.0) * k2[i])
				if not _edo_evaluer(f, t + 0.3 * h, yt, k3, n): return null
				for i in range(n):
					yt[i] = y[i] + h * ((44.0 / 45.0) * k1[i] - (56.0 / 15.0) * k2[i] + (32.0 / 9.0) * k3[i])
				if not _edo_evaluer(f, t + 0.8 * h, yt, k4, n): return null
				for i in range(n):
					yt[i] = y[i] + h * ((19372.0 / 6561.0) * k1[i] - (25360.0 / 2187.0) * k2[i] + (64448.0 / 6561.0) * k3[i] - (212.0 / 729.0) * k4[i])
				if not _edo_evaluer(f, t + (8.0 / 9.0) * h, yt, k5, n): return null
				for i in range(n):
					yt[i] = y[i] + h * ((9017.0 / 3168.0) * k1[i] - (355.0 / 33.0) * k2[i] + (46732.0 / 5247.0) * k3[i] + (49.0 / 176.0) * k4[i] - (5103.0 / 18656.0) * k5[i])
				if not _edo_evaluer(f, t + h, yt, k6, n): return null
				for i in range(n):
					y_new[i] = y[i] + h * ((35.0 / 384.0) * k1[i] + (500.0 / 1113.0) * k3[i] + (125.0 / 192.0) * k4[i] - (2187.0 / 6784.0) * k5[i] + (11.0 / 84.0) * k6[i])
				if not _edo_evaluer(f, t + h, y_new, k7, n): return null
				var err_sq := 0.0
				for i in range(n):
					var ev: float = h * ((71.0 / 57600.0) * k1[i] - (71.0 / 16695.0) * k3[i] + (71.0 / 1920.0) * k4[i] - (17253.0 / 339200.0) * k5[i] + (22.0 / 525.0) * k6[i] - (1.0 / 40.0) * k7[i])
					var sc: float = atol + rtol * maxf(absf(y[i]), absf(y_new[i]))
					var r: float = ev / sc
					err_sq += r * r
				var err_v: float = sqrt(err_sq / float(n))
				pas_total += 1
				if err_v <= 1.0 or h <= 1e-14:
					t += h
					for i in range(n):
						y[i] = y_new[i]
						k1[i] = k7[i]
					h *= minf(5.0, maxf(0.2, 0.9 * pow(err_v + 1e-16, -0.2)))
				else:
					h *= maxf(0.1, 0.9 * pow(err_v, -0.25))
		else:
			var gamma := 0.43586652150845899941601945119356
			var c1: float = gamma
			var c2: float = (1.0 + gamma) * 0.5
			var b1: float = -(6.0 * gamma * gamma - 16.0 * gamma + 1.0) * 0.25
			var b2: float = (6.0 * gamma * gamma - 20.0 * gamma + 5.0) * 0.25
			var b3: float = gamma
			var bhat2: float = (0.5 - c1) / (c2 - c1)
			var bhat1: float = 1.0 - bhat2
			var rtol := 1e-7
			var atol := 1e-10
			var t: float = t_depart
			var h: float = minf(t_cible - t, minf((t_cible - t) * 0.01, 1e-3))
			if h <= 0.0:
				h = t_cible - t
			var f0 := []; f0.resize(n)
			var fp := []; fp.resize(n)
			var yp := []; yp.resize(n)
			var J := []; J.resize(n * n)
			var M := []; M.resize(n * n)
			var piv := []; piv.resize(n)
			var rhs := []; rhs.resize(n)
			var res := []; res.resize(n)
			var dY := []; dY.resize(n)
			var F := []; F.resize(n)
			var Y1 := []; Y1.resize(n)
			var Y2 := []; Y2.resize(n)
			var Y3 := []; Y3.resize(n)
			var k1 := []; k1.resize(n)
			var k2 := []; k2.resize(n)
			var k3 := []; k3.resize(n)
			while t < t_cible - 1e-15:
				if pas_total >= 200000:
					erreur("« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).")
					return null
				if t + h > t_cible:
					h = t_cible - t
				if not _edo_evaluer(f, t, y, f0, n): return null
				for j in range(n):
					for i in range(n):
						yp[i] = y[i]
					var eps: float = 1e-8 * maxf(absf(y[j]), 1.0)
					yp[j] += eps
					if not _edo_evaluer(f, t, yp, fp, n): return null
					for i in range(n):
						J[i * n + j] = (fp[i] - f0[i]) / eps
				for i in range(n):
					for j in range(n):
						M[i * n + j] = (1.0 if i == j else 0.0) - gamma * h * J[i * n + j]
				if not _edo_lu_fact(M, piv, n):
					h *= 0.25
					pas_total += 1
					continue
				var ok := true
				for etape in range(1, 4):
					var tc: float = t + c1 * h if etape == 1 else (t + c2 * h if etape == 2 else t + h)
					var Y: Array = Y1 if etape == 1 else (Y2 if etape == 2 else Y3)
					var k_out: Array = k1 if etape == 1 else (k2 if etape == 2 else k3)
					for i in range(n):
						if etape == 1:
							rhs[i] = y[i]
							Y[i] = y[i] + c1 * h * f0[i]
						elif etape == 2:
							rhs[i] = y[i] + (c2 - gamma) * h * k1[i]
							Y[i] = Y1[i]
						else:
							rhs[i] = y[i] + h * (b1 * k1[i] + b2 * k2[i])
							Y[i] = Y2[i]
					var conv := false
					for it in range(12):
						if not _edo_evaluer(f, tc, Y, F, n): return null
						for i in range(n):
							res[i] = -(Y[i] - rhs[i] - gamma * h * F[i])
						_edo_lu_resoudre(M, piv, res, dY, n)
						var max_r := 0.0
						for i in range(n):
							Y[i] += dY[i]
							var r: float = absf(dY[i]) / (atol + rtol * absf(Y[i]))
							if r > max_r:
								max_r = r
						if max_r < 1e-2:
							conv = true
							break
					if not conv and h > 1e-13:
						ok = false
						break
					if not _edo_evaluer(f, tc, Y, k_out, n): return null
				pas_total += 1
				if not ok:
					h *= 0.25
					continue
				var err_sq := 0.0
				for i in range(n):
					var ev: float = h * ((b1 - bhat1) * k1[i] + (b2 - bhat2) * k2[i] + b3 * k3[i])
					var sc: float = atol + rtol * maxf(absf(y[i]), absf(Y3[i]))
					var r: float = ev / sc
					err_sq += r * r
				var err_v: float = sqrt(err_sq / float(n))
				if err_v <= 1.0 or h <= 1e-14:
					t += h
					for i in range(n):
						y[i] = Y3[i]
					h *= minf(5.0, maxf(0.2, 0.9 * pow(err_v + 1e-16, -1.0 / 3.0)))
				else:
					h *= maxf(0.1, 0.9 * pow(err_v, -1.0 / 3.0))
		trajectoire.append(_edo_point(t_cible, y, n))
	return trajectoire
`;
