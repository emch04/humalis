/**
 * Transformée de Fourier (Z2.5) pour la cible Godot (GDScript 4.6).
 * Algorithme Cooley-Tukey radix-2 + Bluestein O(N log N) pour toutes tailles N >= 1.
 * Ne jamais nommer de variable locale `e` dans `class H`.
 */
export const FOURIER_GD = String.raw`
# ─── Transformée de Fourier (Z2.5) ────────────────────────────────────────

static func _fft_hypot(a: float, b: float) -> float:
	var aa: float = absf(a)
	var bb: float = absf(b)
	if aa > bb:
		var r: float = bb / aa
		return aa * sqrt(1.0 + r * r)
	if bb == 0.0:
		return 0.0
	var r2: float = aa / bb
	return bb * sqrt(1.0 + r2 * r2)

static func _fft_radix2(re: PackedFloat64Array, im: PackedFloat64Array, n: int, est_inverse: bool) -> void:
	var j := 0
	for i in range(1, n):
		var bit: int = n >> 1
		while (j & bit) != 0:
			j ^= bit
			bit >>= 1
		j ^= bit
		if i < j:
			var tmp_re: float = re[i]
			re[i] = re[j]
			re[j] = tmp_re
			var tmp_im: float = im[i]
			im[i] = im[j]
			im[j] = tmp_im
	var signe: float = 1.0 if est_inverse else -1.0
	var taille := 2
	while taille <= n:
		var ang: float = (signe * 2.0 * PI) / float(taille)
		var wlen_re: float = cos(ang)
		var wlen_im: float = sin(ang)
		var demi: int = taille >> 1
		var i := 0
		while i < n:
			var w_re := 1.0
			var w_im := 0.0
			for k in range(demi):
				var i1: int = i + k
				var i2: int = i1 + demi
				var u_re: float = re[i1]
				var u_im: float = im[i1]
				var v_re: float = re[i2] * w_re - im[i2] * w_im
				var v_im: float = re[i2] * w_im + im[i2] * w_re
				re[i1] = u_re + v_re
				im[i1] = u_im + v_im
				re[i2] = u_re - v_re
				im[i2] = u_im - v_im
				var nw_re: float = w_re * wlen_re - w_im * wlen_im
				w_im = w_re * wlen_im + w_im * wlen_re
				w_re = nw_re
			i += taille
		taille <<= 1

static func _fft_complexe(re: PackedFloat64Array, im: PackedFloat64Array, n: int, est_inverse: bool) -> void:
	if n <= 1:
		return
	if (n & (n - 1)) == 0:
		_fft_radix2(re, im, n, est_inverse)
		return
	var m := 1
	while m < 2 * n - 1:
		m <<= 1
	var signe: float = 1.0 if est_inverse else -1.0
	var cos_t := PackedFloat64Array()
	cos_t.resize(n)
	var sin_t := PackedFloat64Array()
	sin_t.resize(n)
	var deux_n: int = n * 2
	for k in range(n):
		var k2: int = (k * k) % deux_n
		var ang: float = (signe * PI * float(k2)) / float(n)
		cos_t[k] = cos(ang)
		sin_t[k] = sin(ang)
	var a_re := PackedFloat64Array()
	a_re.resize(m)
	var a_im := PackedFloat64Array()
	a_im.resize(m)
	var b_re := PackedFloat64Array()
	b_re.resize(m)
	var b_im := PackedFloat64Array()
	b_im.resize(m)
	for k in range(n):
		a_re[k] = re[k] * cos_t[k] - im[k] * sin_t[k]
		a_im[k] = re[k] * sin_t[k] + im[k] * cos_t[k]
	b_re[0] = cos_t[0]
	b_im[0] = -sin_t[0]
	for k in range(1, n):
		b_re[k] = cos_t[k]
		b_im[k] = -sin_t[k]
		b_re[m - k] = cos_t[k]
		b_im[m - k] = -sin_t[k]
	_fft_radix2(a_re, a_im, m, false)
	_fft_radix2(b_re, b_im, m, false)
	for k in range(m):
		var nr: float = a_re[k] * b_re[k] - a_im[k] * b_im[k]
		var ni: float = a_re[k] * b_im[k] + a_im[k] * b_re[k]
		a_re[k] = nr
		a_im[k] = ni
	_fft_radix2(a_re, a_im, m, true)
	var inv_m: float = 1.0 / float(m)
	for k in range(n):
		var cr: float = a_re[k] * inv_m
		var ci: float = a_im[k] * inv_m
		re[k] = cr * cos_t[k] - ci * sin_t[k]
		im[k] = cr * sin_t[k] + ci * cos_t[k]

static func transformee_fourier(liste):
	var xs = _nombres_lus("transformee de fourier de", liste)
	if xs == null:
		return null
	var n: int = xs.size()
	var re := PackedFloat64Array()
	re.resize(n)
	var im := PackedFloat64Array()
	im.resize(n)
	for i in range(n):
		re[i] = xs[i]
		im[i] = 0.0
	_fft_complexe(re, im, n, false)
	var max_amp := 0.0
	for i in range(n):
		var a: float = _fft_hypot(re[i], im[i])
		if a > max_amp:
			max_amp = a
	var seuil: float = max_amp * 1e-12
	var res := []
	for i in range(n):
		var r: float = 0.0 if absf(re[i]) <= seuil else re[i]
		var g: float = 0.0 if absf(im[i]) <= seuil else im[i]
		var amp: float = _fft_hypot(r, g)
		if amp <= seuil:
			r = 0.0
			g = 0.0
			amp = 0.0
		var ph: float = 0.0 if (r == 0.0 and g == 0.0) else atan2(g, r)
		res.append({
			"amplitude": _arrondir_stat(amp),
			"imaginaire": _arrondir_stat(g),
			"phase": _arrondir_stat(ph),
			"reelle": _arrondir_stat(r),
		})
	return res

static func spectre(liste):
	var xs = _nombres_lus("spectre de", liste)
	if xs == null:
		return null
	var n: int = xs.size()
	var re := PackedFloat64Array()
	re.resize(n)
	var im := PackedFloat64Array()
	im.resize(n)
	for i in range(n):
		re[i] = xs[i]
		im[i] = 0.0
	_fft_complexe(re, im, n, false)
	var max_amp := 0.0
	var amps := PackedFloat64Array()
	amps.resize(n)
	for i in range(n):
		amps[i] = _fft_hypot(re[i], im[i])
		if amps[i] > max_amp:
			max_amp = amps[i]
	var seuil: float = max_amp * 1e-12
	var res := []
	for i in range(n):
		res.append(0.0 if amps[i] <= seuil else _arrondir_stat(amps[i]))
	return res

static func transformee_inverse_fourier(liste):
	var pts = _liste_lue(liste, "transformee inverse de fourier de")
	if pts == null:
		return null
	var n: int = pts.size()
	if n == 0:
		erreur("« transformee inverse de fourier de » attend une liste non vide de points (avec reelle et imaginaire) ; celle-ci est vide.")
		return null
	var re := PackedFloat64Array()
	re.resize(n)
	var im := PackedFloat64Array()
	im.resize(n)
	for i in range(n):
		var pt = pts[i]
		if not (pt is Dictionary) or not pt.has("reelle") or not pt.has("imaginaire"):
			erreur("« transformee inverse de fourier de » attend une liste de points avec « reelle » et « imaginaire ».")
			return null
		re[i] = _nombre_lu("transformee inverse de fourier de", pt["reelle"])
		im[i] = _nombre_lu("transformee inverse de fourier de", pt["imaginaire"])
		if e:
			return null
	_fft_complexe(re, im, n, true)
	var max_val := 0.0
	for i in range(n):
		re[i] /= float(n)
		var a: float = absf(re[i])
		if a > max_val:
			max_val = a
	var seuil: float = max_val * 1e-12
	var res := []
	for i in range(n):
		res.append(0.0 if absf(re[i]) <= seuil else _arrondir_stat(re[i]))
	return res
`;
