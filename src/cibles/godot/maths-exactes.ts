/**
 * Les fonctions mathématiques de humalis.gd arrondies exactement (cible Godot, décision du responsable du 7 décembre :
 * le choix « B ») : sinus, cosinus, tangente, arc sinus, arc cosinus, arc tangente, atan2, exponentielle et
 * logarithme rendent la valeur exacte arrondie au plus près (à égalité, le pair), comme V8 dans Chrome, la même sur
 * toute machine.
 *
 * La méthode est celle de CORE-MATH (Inria, Paul Zimmermann et ses coauteurs, licence MIT ; « The CORE-MATH Project »,
 * ARITH 2022) et de Ziv :
 * 1. un calcul rapide en double-double (une centaine de bits justes), avec une réduction d'argument et des tables ;
 * 2. un test d'arrondi : si la valeur, à l'erreur près, s'arrondit au même nombre de 64 bits, c'est le résultat ;
 * 3. sinon (environ une fois sur un milliard), un calcul lent en grands nombres flottants (336 bits) tranche.
 * Le code est écrit ici pour GDScript (sans opération fusionnée, en nombres de 64 bits) : aucun fichier de CORE-MATH
 * n'est recopié. Les tables viennent de maths-tables.ts.
 */
import { DEUX_SUR_PI_HEXA, LN2_HEXA, PI_HEXA, T_ATAN, T_CONSTANTES, T_EXP, T_FACTORIELLES, T_INVERSES, T_LOG, T_SIN_COS } from './maths-tables.js';

const hexa = (n: number) => '0x' + n.toString(16).toUpperCase().padStart(8, '0');
const tableau = (nom: string, mots: number[]) => `static var ${nom} := _mx_tableau([${mots.map(hexa).join(', ')}])`;

export const MATHS_EXACTES_GD = String.raw`
# ─── Les fonctions mathématiques, arrondies exactement ───────────────────
#
# sinus_js, cosinus_js, tangente_js, arc_sinus_js, arc_cosinus_js, arc_tangente_js, arc_tangente2_js, exp_js et log_js
# rendent la valeur exacte arrondie au plus près, comme Math de JavaScript dans Chrome, la même sur toute machine.
# La méthode est celle de CORE-MATH (Inria, licence MIT) et de Ziv : un calcul rapide en double-double, un test
# d'arrondi, et, s'il ne tranche pas, un calcul lent en grands nombres flottants de 336 bits. Aucun fichier de
# CORE-MATH n'est recopié.

## Huit octets pour lire et écrire les bits d'un nombre (petit-boutiste : le mot haut est aux octets 4 à 7).
static var _mx_o8 := PackedByteArray([0, 0, 0, 0, 0, 0, 0, 0])
## La partie basse rendue par les opérations en double-double (la partie haute est leur résultat).
static var _mx_lo := 0.0
## Pour les essais : toujours le calcul lent.
static var toujours_lent := false
## Les derniers résultats de chaque fonction (un jeu redemande les mêmes angles à chaque image) : au plus 2 048 par
## fonction, oubliés d'un coup au-delà. Ces fonctions sont pures : la mémoire ne change aucun résultat.
static var _mx_memoire := [{}, {}, {}, {}, {}, {}, {}, {}]

static func _mx_garder(f: int, x: float, y: float) -> float:
	var m: Dictionary = _mx_memoire[f]
	if m.size() >= 2048:
		m.clear()
	m[x] = y
	return y

static func _mx_mots(haut: int, bas: int) -> float:
	_mx_o8.encode_u32(4, haut & 0xFFFFFFFF)
	_mx_o8.encode_u32(0, bas & 0xFFFFFFFF)
	return _mx_o8.decode_double(0)

static func _mx_haut(x: float) -> int:
	_mx_o8.encode_double(0, x)
	return _mx_o8.decode_s32(4)

static func _mx_tableau(mots: Array) -> PackedFloat64Array:
	var t := PackedFloat64Array()
	for i in range(0, mots.size(), 2):
		t.append(_mx_mots(mots[i], mots[i + 1]))
	return t

## 2^n, exactement (n de -1074 à 1023).
static func _mx_deux(n: int) -> float:
	if n >= -1022:
		return _mx_mots((n + 1023) * 0x100000, 0)
	var k := n + 1074
	return _mx_mots(0, 1 << k) if k < 32 else _mx_mots(1 << (k - 32), 0)

${tableau('_MX_EXP', T_EXP)}
${tableau('_MX_LOG', T_LOG)}
${tableau('_MX_SIN_COS', T_SIN_COS)}
${tableau('_MX_ATAN', T_ATAN)}
${tableau('_MX_FACT', T_FACTORIELLES)}
${tableau('_MX_INV', T_INVERSES)}
${tableau('_MX_K', T_CONSTANTES)}
## Les morceaux de π/2 de fdlibm (31, 32, 28 et 53 bits) : n·P1, n·P2, n·P3 sont exacts pour |n| < 2^20.
static var _MX_P1 := _mx_mots(0x3FF921FB, 0x54400000)
static var _MX_P2 := _mx_mots(0x3DD0B461, 0x1A600000)
static var _MX_P3 := _mx_mots(0x3BA3198A, 0x2E000000)
static var _MX_P4 := _mx_mots(0x397B839A, 0x252049C1)
const _MX_SCINDE := 134217729.0
## Les seuils exacts (2^-54, 2^-26, 2^-27, 2^20), écrits par leurs bits : Godot lit mal certains décimaux longs.
static var _MX_2M54 := _mx_deux(-54)
static var _MX_2M26 := _mx_deux(-26)
static var _MX_2M27 := _mx_deux(-27)

# ─── Le double-double ─────────────────────────────────────────────────────

static func _mx_deux_somme(a: float, b: float) -> float:
	var s := a + b
	var bb := s - a
	_mx_lo = (a - (s - bb)) + (b - bb)
	return s

## a + b quand |a| ≥ |b|.
static func _mx_somme_rapide(a: float, b: float) -> float:
	var s := a + b
	_mx_lo = b - (s - a)
	return s

## a · b exactement (Dekker, sans opération fusionnée).
static func _mx_deux_produit(a: float, b: float) -> float:
	var p := a * b
	var t := _MX_SCINDE * a
	var ah := t - (t - a)
	var al := a - ah
	t = _MX_SCINDE * b
	var bh := t - (t - b)
	var bl := b - bh
	_mx_lo = ((ah * bh - p) + ah * bl + al * bh) + al * bl
	return p

static func _mx_add(ah: float, al: float, bh: float, bl: float) -> float:
	var s := _mx_deux_somme(ah, bh)
	var err := _mx_lo
	var t := _mx_deux_somme(al, bl)
	var f := _mx_lo
	err += t
	s = _mx_somme_rapide(s, err)
	err = _mx_lo + f
	return _mx_somme_rapide(s, err)

static func _mx_mul(ah: float, al: float, bh: float, bl: float) -> float:
	var p := _mx_deux_produit(ah, bh)
	var err := _mx_lo + (ah * bl + al * bh)
	return _mx_somme_rapide(p, err)

static func _mx_div(ah: float, al: float, bh: float, bl: float) -> float:
	var q1 := ah / bh
	var p := _mx_mul(q1, 0.0, bh, bl)
	var pl := _mx_lo
	var rh := _mx_add(ah, al, -p, -pl)
	var rl := _mx_lo
	var q2 := rh / bh
	p = _mx_mul(q2, 0.0, bh, bl)
	pl = _mx_lo
	rh = _mx_add(rh, rl, -p, -pl)
	var q3 := rh / bh
	var q := _mx_somme_rapide(q1, q2)
	return _mx_add(q, _mx_lo, q3, 0.0)

## √a, a > 0, en double-double.
static func _mx_racine(ah: float, al: float) -> float:
	var s := sqrt(ah)
	var p := _mx_deux_produit(s, s)
	var pl := _mx_lo
	var d := _mx_add(ah, al, -p, -pl)
	return _mx_somme_rapide(s, d / (2.0 * s))

## Le coefficient 1/n! (double-double), avec un signe.
static func _mx_f(n: int) -> float:
	_mx_lo = _MX_FACT[2 * n + 1]
	return _MX_FACT[2 * n]

## Le résultat, si la valeur hi + lo (à « marge » près) s'arrondit sûrement à un seul nombre ; sinon NAN.
static func _mx_sur(hi: float, lo: float, marge: float) -> float:
	var a := hi + (lo - marge)
	var b := hi + (lo + marge)
	return a if a == b else NAN

# ─── L'exponentielle ─────────────────────────────────────────────────────

## Math.exp de JavaScript, arrondie exactement.
static func exp_js(x: float) -> float:
	if is_nan(x):
		return x
	if x > 709.8:
		return INF
	if x < -745.2:
		return 0.0
	if absf(x) < _MX_2M54:
		return 1.0
	var _deja: Variant = _mx_memoire[0].get(x)
	if _deja != null and not toujours_lent:
		return _deja
	return _mx_garder(0, x, _exp_js(x))

static func _exp_js(x: float) -> float:
	if toujours_lent or x > 709.0 or x < -660.0:
		return _mx_lent_exp(x)
	# x = (64m + j)·ln2/64 + r, |r| ≤ ln2/128 : e^x = 2^m · 2^(j/64) · e^r.
	var k := int(round(x * _MX_K[10]))
	var j := k & 63
	var m := (k - j) >> 6
	var kf := float(k)
	var r1 := x - kf * _MX_K[0]
	var p := _mx_deux_produit(kf, _MX_K[1])
	var rh := _mx_add(r1, 0.0, -p, -_mx_lo)
	var rl := _mx_lo - kf * _MX_K[2]
	rh = _mx_somme_rapide(rh, rl)
	rl = _mx_lo
	# e^r - 1 = r + r²/2 + … : les termes de degré 5 à 11 en nombres de 64 bits, les autres en double-double.
	var q := _MX_FACT[22]
	for d in [10, 9, 8, 7, 6, 5]:
		q = _MX_FACT[2 * d] + rh * q
	var uh := _mx_mul(rh, rl, q, 0.0)
	var ul := _mx_lo
	for d in [4, 3, 2, 1]:
		var ch := _mx_f(d)
		uh = _mx_add(ch, _mx_lo, uh, ul)
		ul = _mx_lo
		uh = _mx_mul(rh, rl, uh, ul)
		ul = _mx_lo
	# 2^(j/64) · (1 + u).
	var th := _MX_EXP[2 * j]
	var tl := _MX_EXP[2 * j + 1]
	uh = _mx_mul(th, tl, uh, ul)
	ul = _mx_lo
	var yh := _mx_add(th, tl, uh, ul)
	var yl := _mx_lo
	var echelle := _mx_deux(m)
	var y := _mx_sur(yh * echelle, yl * echelle, absf(yh * echelle) * 8.0e-28)
	return _mx_lent_exp(x) if is_nan(y) else y

# ─── Le logarithme ───────────────────────────────────────────────────────

## Math.log de JavaScript, arrondi exactement.
static func log_js(x: float) -> float:
	if is_nan(x) or x < 0.0:
		return NAN
	if x == 0.0:
		return -INF
	if is_inf(x):
		return x
	if x == 1.0:
		return 0.0
	var _deja: Variant = _mx_memoire[1].get(x)
	if _deja != null and not toujours_lent:
		return _deja
	return _mx_garder(1, x, _log_js(x))

static func _log_js(x: float) -> float:
	if toujours_lent:
		return _mx_lent_log(x)
	var x0 := x
	var ex := 0
	# Un sous-normal (exposant nul) : ramené parmi les nombres normaux.
	if _mx_haut(x) & 0x7FF00000 == 0:
		x *= 18014398509481984.0
		ex = -54
	var hx := _mx_haut(x)
	ex += ((hx >> 20) & 0x7FF) - 1023
	_mx_o8.encode_double(0, x)
	_mx_o8.encode_u32(4, (hx & 0x000FFFFF) | 0x3FF00000)
	var m := _mx_o8.decode_double(0)
	if m > 1.4142135623730951:
		m *= 0.5
		ex += 1
	# m·r = 1 + t (exactement), r l'inverse du milieu de sa case ; près de 1, r = 1.
	var th := 0.0
	var tl := 0.0
	var lh := 0.0
	var ll := 0.0
	if absf(m - 1.0) < 0.0078125:
		th = m - 1.0
	else:
		var i := int(m * 128.0) - 90
		var r := _MX_LOG[3 * i]
		lh = _MX_LOG[3 * i + 1]
		ll = _MX_LOG[3 * i + 2]
		var p := _mx_deux_produit(m, r)
		th = _mx_deux_somme(p - 1.0, _mx_lo)
		tl = _mx_lo
	# log(1 + t) = t - t²/2 + t³/3 - … : les termes de degré 5 à 16 en nombres de 64 bits, les autres en double-double.
	var q := -_MX_INV[30]
	for d in [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5]:
		q = (_MX_INV[2 * (d - 1)] if d % 2 == 1 else -_MX_INV[2 * (d - 1)]) + th * q
	var uh := _mx_mul(th, tl, q, 0.0)
	var ul := _mx_lo
	for d in [4, 3, 2, 1]:
		var signe := 1.0 if d % 2 == 1 else -1.0
		uh = _mx_add(signe * _MX_INV[2 * (d - 1)], signe * _MX_INV[2 * (d - 1) + 1], uh, ul)
		ul = _mx_lo
		uh = _mx_mul(th, tl, uh, ul)
		ul = _mx_lo
	# e·ln2 + (-log r) + log(1 + t).
	var ef := float(ex)
	var a := _mx_add(lh, ll, uh, ul)
	var al := _mx_lo
	if ex != 0:
		var p2 := _mx_deux_produit(ef, _MX_K[4])
		var bh := _mx_add(ef * _MX_K[3], 0.0, p2, _mx_lo + ef * _MX_K[5])
		a = _mx_add(bh, _mx_lo, a, al)
		al = _mx_lo
	var y := _mx_sur(a, al, absf(a) * 8.0e-28)
	return _mx_lent_log(x0) if is_nan(y) else y

# ─── Le sinus, le cosinus et la tangente ─────────────────────────────────

## La réduction modulo π/2 (|x| < 2^20) : rend r (double-double, |r| ≤ π/4) ; le quadrant est dans _mx_quadrant.
static var _mx_quadrant := 0

static func _mx_reduire(x: float) -> float:
	if absf(x) <= 0.7853981633974483:
		_mx_quadrant = 0
		_mx_lo = 0.0
		return x
	var n := int(round(x * 0.6366197723675814))
	_mx_quadrant = n & 3
	var nf := float(n)
	var a := x - nf * _MX_P1
	var h := _mx_deux_somme(a, -nf * _MX_P2)
	var l := _mx_lo
	h = _mx_add(h, l, -nf * _MX_P3, 0.0)
	l = _mx_lo
	var p := _mx_deux_produit(nf, _MX_P4)
	return _mx_add(h, l, -p, -_mx_lo)

## sin r et cos r (r double-double, |r| ≤ π/4) : rend sin r ; cos r est dans _mx_cos_h, _mx_cos_l.
static var _mx_cos_h := 0.0
static var _mx_cos_l := 0.0

static func _mx_sin_cos(rh: float, rl: float) -> float:
	# r = j/64 + t, |t| ≤ 1/128.
	var j := int(round(rh * 64.0))
	var th := _mx_deux_somme(rh - float(j) / 64.0, rl)
	var tl := _mx_lo
	var t2h := _mx_mul(th, tl, th, tl)
	var t2l := _mx_lo
	# sin t = t·(1 - t²/3! + t⁴/5! - …), cos t = 1 - t²/2! + t⁴/4! - … : les termes en t⁶ et au-delà en 64 bits.
	var qs := _MX_FACT[26]
	qs = -_MX_FACT[22] + t2h * qs
	qs = _MX_FACT[18] + t2h * qs
	qs = -_MX_FACT[14] + t2h * qs
	var qc := _MX_FACT[24]
	qc = -_MX_FACT[20] + t2h * qc
	qc = _MX_FACT[16] + t2h * qc
	qc = -_MX_FACT[12] + t2h * qc
	var sh := _mx_mul(t2h, t2l, qs, 0.0)
	var sl := _mx_lo
	sh = _mx_add(_MX_FACT[10], _MX_FACT[11], sh, sl)
	sl = _mx_lo
	sh = _mx_mul(t2h, t2l, sh, sl)
	sl = _mx_lo
	sh = _mx_add(-_MX_FACT[6], -_MX_FACT[7], sh, sl)
	sl = _mx_lo
	sh = _mx_mul(t2h, t2l, sh, sl)
	sl = _mx_lo
	sh = _mx_add(1.0, 0.0, sh, sl)
	sl = _mx_lo
	sh = _mx_mul(th, tl, sh, sl)
	sl = _mx_lo
	var ch := _mx_mul(t2h, t2l, qc, 0.0)
	var cl := _mx_lo
	ch = _mx_add(_MX_FACT[8], _MX_FACT[9], ch, cl)
	cl = _mx_lo
	ch = _mx_mul(t2h, t2l, ch, cl)
	cl = _mx_lo
	ch = _mx_add(-_MX_FACT[4], -_MX_FACT[5], ch, cl)
	cl = _mx_lo
	ch = _mx_mul(t2h, t2l, ch, cl)
	cl = _mx_lo
	ch = _mx_add(1.0, 0.0, ch, cl)
	cl = _mx_lo
	if j == 0:
		_mx_cos_h = ch
		_mx_cos_l = cl
		_mx_lo = sl
		return sh
	# sin r = S cos t + C sin t, cos r = C cos t - S sin t (S, C : sin et cos de j/64).
	var k := absi(j)
	var signe := 1.0 if j > 0 else -1.0
	var s_h := signe * _MX_SIN_COS[4 * k]
	var s_l := signe * _MX_SIN_COS[4 * k + 1]
	var c_h := _MX_SIN_COS[4 * k + 2]
	var c_l := _MX_SIN_COS[4 * k + 3]
	var a := _mx_mul(s_h, s_l, ch, cl)
	var al := _mx_lo
	var b := _mx_mul(c_h, c_l, sh, sl)
	var bl := _mx_lo
	var sinus := _mx_add(a, al, b, bl)
	var sinus_l := _mx_lo
	a = _mx_mul(c_h, c_l, ch, cl)
	al = _mx_lo
	b = _mx_mul(s_h, s_l, sh, sl)
	bl = _mx_lo
	_mx_cos_h = _mx_add(a, al, -b, -bl)
	_mx_cos_l = _mx_lo
	_mx_lo = sinus_l
	return sinus

## L'erreur de la réduction d'un angle |r| : 2^-130 + 2^-100·|r|.
static func _mx_erreur_reduite(r: float) -> float:
	return 7.346839692639297e-40 + absf(r) * 7.888609052210118e-31

## Math.sin de JavaScript, arrondi exactement.
static func sinus_js(x: float) -> float:
	if is_nan(x) or is_inf(x):
		return NAN
	if absf(x) < _MX_2M26:
		return x
	var _deja: Variant = _mx_memoire[2].get(x)
	if _deja != null and not toujours_lent:
		return _deja
	return _mx_garder(2, x, _sinus_js(x))

static func _sinus_js(x: float) -> float:
	if toujours_lent or absf(x) >= 1048576.0:
		return _mx_lent_sin_cos(x, 0)
	var rh := _mx_reduire(x)
	var rl := _mx_lo
	var sh := _mx_sin_cos(rh, rl)
	var sl := _mx_lo
	var yh := sh
	var yl := sl
	match _mx_quadrant:
		1:
			yh = _mx_cos_h
			yl = _mx_cos_l
		2:
			yh = -sh
			yl = -sl
		3:
			yh = -_mx_cos_h
			yl = -_mx_cos_l
	var y := _mx_sur(yh, yl, absf(yh) * 8.0e-28 + _mx_erreur_reduite(rh))
	return _mx_lent_sin_cos(x, 0) if is_nan(y) else y

## Math.cos de JavaScript, arrondi exactement.
static func cosinus_js(x: float) -> float:
	if is_nan(x) or is_inf(x):
		return NAN
	if absf(x) < _MX_2M27:
		return 1.0
	var _deja: Variant = _mx_memoire[3].get(x)
	if _deja != null and not toujours_lent:
		return _deja
	return _mx_garder(3, x, _cosinus_js(x))

static func _cosinus_js(x: float) -> float:
	if toujours_lent or absf(x) >= 1048576.0:
		return _mx_lent_sin_cos(x, 1)
	var rh := _mx_reduire(x)
	var rl := _mx_lo
	var sh := _mx_sin_cos(rh, rl)
	var sl := _mx_lo
	var yh := _mx_cos_h
	var yl := _mx_cos_l
	match _mx_quadrant:
		1:
			yh = -sh
			yl = -sl
		2:
			yh = -_mx_cos_h
			yl = -_mx_cos_l
		3:
			yh = sh
			yl = sl
	var y := _mx_sur(yh, yl, absf(yh) * 8.0e-28 + _mx_erreur_reduite(rh))
	return _mx_lent_sin_cos(x, 1) if is_nan(y) else y

## Math.tan de JavaScript, arrondie exactement.
static func tangente_js(x: float) -> float:
	if is_nan(x) or is_inf(x):
		return NAN
	if absf(x) < _MX_2M27:
		return x
	var _deja: Variant = _mx_memoire[4].get(x)
	if _deja != null and not toujours_lent:
		return _deja
	return _mx_garder(4, x, _tangente_js(x))

static func _tangente_js(x: float) -> float:
	if toujours_lent or absf(x) >= 1048576.0:
		return _mx_lent_sin_cos(x, 2)
	var rh := _mx_reduire(x)
	var rl := _mx_lo
	var sh := _mx_sin_cos(rh, rl)
	var sl := _mx_lo
	var ch := _mx_cos_h
	var cl := _mx_cos_l
	var e_r := _mx_erreur_reduite(rh)
	# Erreurs relatives du sinus et du cosinus, puis celle du quotient.
	var rel := 8.0e-28 + e_r / absf(sh) + e_r / absf(ch)
	var yh := 0.0
	var yl := 0.0
	if _mx_quadrant & 1 == 0:
		yh = _mx_div(sh, sl, ch, cl)
		yl = _mx_lo
	else:
		yh = _mx_div(-ch, -cl, sh, sl)
		yl = _mx_lo
	var y := _mx_sur(yh, yl, absf(yh) * rel) if is_finite(rel) else NAN
	return _mx_lent_sin_cos(x, 2) if is_nan(y) else y

# ─── L'arc tangente, l'arc sinus, l'arc cosinus ──────────────────────────

## atan(u), u ≥ 0 en double-double : rend la partie haute (la basse dans _mx_lo). Erreur relative sous 2^-100.
static func _mx_atan(uh: float, ul: float) -> float:
	var a_l_envers := uh > 1.0
	if a_l_envers:
		uh = _mx_div(1.0, 0.0, uh, ul)
		ul = _mx_lo
	# u = j/64 + …, d = (u - j/64)/(1 + u·j/64), atan u = atan(j/64) + atan d.
	var j := int(round(uh * 64.0))
	var c := float(j) / 64.0
	var nh := _mx_deux_somme(uh - c, ul)
	var nl := _mx_lo
	var dh := _mx_mul(uh, ul, c, 0.0)
	var dl := _mx_lo
	dh = _mx_add(1.0, 0.0, dh, dl)
	dl = _mx_lo
	var xh := _mx_div(nh, nl, dh, dl)
	var xl := _mx_lo
	var x2h := _mx_mul(xh, xl, xh, xl)
	var x2l := _mx_lo
	# atan d = d·(1 - d²/3 + d⁴/5 - …) : les termes de degré 7 à 17 en 64 bits.
	var q := _MX_INV[32]
	for d in [15, 13, 11, 9, 7]:
		q = (_MX_INV[2 * (d - 1)] if (d - 1) % 4 == 0 else -_MX_INV[2 * (d - 1)]) + x2h * q
	return _mx_atan_fin(xh, xl, x2h, x2l, q, j, a_l_envers)

## La fin de _mx_atan (le polynôme en double-double, la table, π/2 - … pour u > 1).
static func _mx_atan_fin(xh: float, xl: float, x2h: float, x2l: float, q: float, j: int, a_l_envers: bool) -> float:
	# p = 1/5 + d²·q ; p = -1/3 + d²·p ; p = 1 + d²·p ; atan d = d·p.
	var ph := _mx_mul(x2h, x2l, q, 0.0)
	var pl := _mx_lo
	ph = _mx_add(_MX_INV[8], _MX_INV[9], ph, pl)
	pl = _mx_lo
	ph = _mx_mul(x2h, x2l, ph, pl)
	pl = _mx_lo
	ph = _mx_add(-_MX_INV[4], -_MX_INV[5], ph, pl)
	pl = _mx_lo
	ph = _mx_mul(x2h, x2l, ph, pl)
	pl = _mx_lo
	ph = _mx_add(1.0, 0.0, ph, pl)
	pl = _mx_lo
	ph = _mx_mul(xh, xl, ph, pl)
	pl = _mx_lo
	var rh := _mx_add(_MX_ATAN[2 * j], _MX_ATAN[2 * j + 1], ph, pl)
	if a_l_envers:
		var rl := _mx_lo
		return _mx_add(_MX_K[8], _MX_K[9], -rh, -rl)
	return rh

## Math.atan de JavaScript, arrondie exactement.
static func arc_tangente_js(x: float) -> float:
	if is_nan(x):
		return x
	if is_inf(x):
		return _MX_K[8] if x > 0.0 else -_MX_K[8]
	if absf(x) < _MX_2M27:
		return x
	var _deja: Variant = _mx_memoire[5].get(x)
	if _deja != null and not toujours_lent:
		return _deja
	return _mx_garder(5, x, _arc_tangente_js(x))

static func _arc_tangente_js(x: float) -> float:
	if toujours_lent:
		return _mx_lent_atan2(x, 1.0)
	var a := _mx_atan(absf(x), 0.0)
	var al := _mx_lo
	var y := _mx_sur(a, al, a * 8.0e-28)
	if is_nan(y):
		return _mx_lent_atan2(x, 1.0)
	return y if x > 0.0 else -y

## Math.atan2 de JavaScript (y d'abord), arrondie exactement.
static func arc_tangente2_js(y: float, x: float) -> float:
	if is_nan(x) or is_nan(y):
		return NAN
	var sy := -1.0 if y < 0.0 or (y == 0.0 and 1.0 / y < 0.0) else 1.0
	var x_negatif := x < 0.0 or (x == 0.0 and 1.0 / x < 0.0)
	if y == 0.0:
		return sy * _MX_K[6] if x_negatif else y
	if x == 0.0:
		return sy * _MX_K[8]
	if is_inf(x):
		if is_inf(y):
			return sy * (_mx_mul(_MX_K[6], _MX_K[7], 0.75, 0.0) if x_negatif else _MX_K[6] * 0.25)
		return sy * _MX_K[6] if x_negatif else sy * 0.0
	if is_inf(y):
		return sy * _MX_K[8]
	if toujours_lent:
		return _mx_lent_atan2(y, x)
	var ay := absf(y)
	var ax := absf(x)
	# x et y ramenés près de 1 par une même puissance de 2 (exact ; atan2 n'en dépend pas) : les produits de Dekker
	# ne doivent jamais passer sous les nombres normaux. Un rapport hors de [2^-500, 2^500] va au calcul lent.
	var haut := maxi((_mx_haut(ay) >> 20) & 0x7FF, (_mx_haut(ax) >> 20) & 0x7FF) - 1023
	if haut != 0:
		var k := -haut
		var moitie := _mx_deux(k >> 1)
		var reste_k := _mx_deux(k - (k >> 1))
		ay = (ay * moitie) * reste_k
		ax = (ax * moitie) * reste_k
	var qh := ay / ax
	if not is_finite(qh) or qh > 3.273390607896142e150 or qh < 3.054936363499605e-151 or ay == 0.0 or ax == 0.0:
		return _mx_lent_atan2(y, x)
	# q = |y|/|x| en double-double : le r_div |y| - q·|x| est exact.
	var p := _mx_deux_produit(qh, ax)
	var ql := ((ay - p) - _mx_lo) / ax
	var a := _mx_atan(qh, ql)
	var al := _mx_lo
	if x_negatif:
		a = _mx_add(_MX_K[6], _MX_K[7], -a, -al)
		al = _mx_lo
	var r := _mx_sur(a, al, a * 8.0e-28)
	if is_nan(r):
		return _mx_lent_atan2(y, x)
	return sy * r

## Math.asin de JavaScript, arrondi exactement : 2·atan(x / (1 + √(1 - x²))).
static func arc_sinus_js(x: float) -> float:
	if is_nan(x) or absf(x) > 1.0:
		return NAN
	if absf(x) < _MX_2M27:
		return x
	if absf(x) == 1.0:
		return x * _MX_K[8]
	var _deja: Variant = _mx_memoire[6].get(x)
	if _deja != null and not toujours_lent:
		return _deja
	return _mx_garder(6, x, _arc_sinus_js(x))

static func _arc_sinus_js(x: float) -> float:
	if toujours_lent:
		return _mx_lent_asin(x)
	var ax := absf(x)
	var p := _mx_deux_produit(ax, ax)
	var wh := _mx_add(1.0, 0.0, -p, -_mx_lo)
	var wl := _mx_lo
	wh = _mx_racine(wh, wl)
	wl = _mx_lo
	wh = _mx_add(1.0, 0.0, wh, wl)
	wl = _mx_lo
	var qh := _mx_div(ax, 0.0, wh, wl)
	var a := _mx_atan(qh, _mx_lo)
	var al := _mx_lo
	var r := _mx_sur(2.0 * a, 2.0 * al, a * 1.6e-27)
	if is_nan(r):
		return _mx_lent_asin(x)
	return r if x > 0.0 else -r

## Math.acos de JavaScript, arrondi exactement : 2·atan(√((1 - x)/(1 + x))).
static func arc_cosinus_js(x: float) -> float:
	if is_nan(x) or absf(x) > 1.0:
		return NAN
	if x == 1.0:
		return 0.0
	if x == -1.0:
		return _MX_K[6]
	var _deja: Variant = _mx_memoire[7].get(x)
	if _deja != null and not toujours_lent:
		return _deja
	return _mx_garder(7, x, _arc_cosinus_js(x))

static func _arc_cosinus_js(x: float) -> float:
	if toujours_lent:
		return _mx_lent_acos(x)
	var nh := _mx_deux_somme(1.0, -x)
	var nl := _mx_lo
	var dh := _mx_deux_somme(1.0, x)
	var dl := _mx_lo
	var qh := _mx_div(nh, nl, dh, dl)
	var ql := _mx_lo
	qh = _mx_racine(qh, ql)
	var a := _mx_atan(qh, _mx_lo)
	var al := _mx_lo
	var r := _mx_sur(2.0 * a, 2.0 * al, a * 1.6e-27)
	return _mx_lent_acos(x) if is_nan(r) else r

## Math.pow de JavaScript : V8 prend pow de la bibliothèque du système (comme Godot), après ses cas particuliers.
static func puissance_js(x: float, y: float) -> float:
	if is_nan(y):
		return NAN
	if is_inf(y) and (x == 1.0 or x == -1.0):
		return NAN
	if y == 2.0:
		return x * x
	if y == 0.5:
		if is_inf(x):
			return INF
		return sqrt(x + 0.0)
	return pow(x, y)

# ─── Le calcul lent : des grands nombres flottants ───────────────────────
@warning_ignore_start("integer_division")
#
# Un grand nombre est [signe, exposant, mantisse] : signe · M · 2^exposant, M un entier de 336 bits (12 chiffres de
# 28 bits, le plus faible d'abord), le bit le plus fort toujours à 1. Chaque opération tronque à 336 bits : l'erreur
# relative d'une opération r_div sous 2^-334 ; celle d'un calcul entier, sous 2^-300, bien en deçà des 2^-170 qu'il
# faut pour trancher les cas les plus difficiles connus.

const _G_N := 12
const _G_B := 28
const _G_MASQUE := 0x0FFFFFFF

## Le nombre de bits d'un entier (chiffres de 28 bits).
static func _n_bits(a: PackedInt64Array) -> int:
	for i in range(a.size() - 1, -1, -1):
		if a[i] != 0:
			var v := a[i]
			var b := 0
			while v > 0:
				v >>= 1
				b += 1
			return i * _G_B + b
	return 0

static func _n_gauche(a: PackedInt64Array, n: int) -> PackedInt64Array:
	var q := n / _G_B
	var r := n % _G_B
	var c := PackedInt64Array()
	c.resize(a.size() + q + 1)
	for i in a.size():
		var v := a[i] << r
		c[i + q] += v & _G_MASQUE
		c[i + q + 1] += v >> _G_B
	return c

static func _n_droite(a: PackedInt64Array, n: int) -> PackedInt64Array:
	var q := n / _G_B
	var r := n % _G_B
	var c := PackedInt64Array()
	c.resize(maxi(0, a.size() - q))
	for i in c.size():
		var v := a[i + q] >> r
		if i + q + 1 < a.size():
			v |= (a[i + q + 1] << (_G_B - r)) & _G_MASQUE
		c[i] = v
	return c

static func _n_add(a: PackedInt64Array, b: PackedInt64Array) -> PackedInt64Array:
	var n := maxi(a.size(), b.size()) + 1
	var c := PackedInt64Array()
	c.resize(n)
	var retenue := 0
	for i in n:
		var v := retenue + (a[i] if i < a.size() else 0) + (b[i] if i < b.size() else 0)
		c[i] = v & _G_MASQUE
		retenue = v >> _G_B
	return c

## a - b, a ≥ b.
static func _n_sub(a: PackedInt64Array, b: PackedInt64Array) -> PackedInt64Array:
	var c := PackedInt64Array()
	c.resize(a.size())
	var emprunt := 0
	for i in a.size():
		var v := a[i] - emprunt - (b[i] if i < b.size() else 0)
		emprunt = 0
		if v < 0:
			v += 1 << _G_B
			emprunt = 1
		c[i] = v
	return c

static func _n_cmp(a: PackedInt64Array, b: PackedInt64Array) -> int:
	for i in range(maxi(a.size(), b.size()) - 1, -1, -1):
		var x := a[i] if i < a.size() else 0
		var y := b[i] if i < b.size() else 0
		if x != y:
			return 1 if x > y else -1
	return 0

static func _n_mul(a: PackedInt64Array, b: PackedInt64Array) -> PackedInt64Array:
	var c := PackedInt64Array()
	c.resize(a.size() + b.size() + 1)
	for i in a.size():
		var ai := a[i]
		if ai == 0:
			continue
		for j in b.size():
			c[i + j] += ai * b[j]
		# Les retenues, à chaque ligne : chaque case r_div sous 2^63.
		var retenue := 0
		for k in range(i, c.size()):
			var v := c[k] + retenue
			c[k] = v & _G_MASQUE
			retenue = v >> _G_B
			if retenue == 0 and k >= i + b.size():
				break
	return c

## Un grand nombre normalisé (336 bits, le plus fort à 1).
static func _g(signe: int, ex: int, m: PackedInt64Array) -> Array:
	var b := _n_bits(m)
	if b == 0 or signe == 0:
		var z := PackedInt64Array()
		z.resize(_G_N)
		return [0, 0, z]
	var voulu := _G_N * _G_B
	if b > voulu:
		m = _n_droite(m, b - voulu)
		ex += b - voulu
	elif b < voulu:
		m = _n_gauche(m, voulu - b)
		ex -= voulu - b
	m.resize(_G_N)
	return [signe, ex, m]

static func _g_de(x: float) -> Array:
	if x == 0.0:
		return _g(0, 0, PackedInt64Array())
	_mx_o8.encode_double(0, absf(x))
	var tout := _mx_o8.decode_s64(0)
	var champ_e := (tout >> 52) & 0x7FF
	var mant := tout & 0xFFFFFFFFFFFFF
	var ex := -1074
	if champ_e != 0:
		mant |= 1 << 52
		ex = champ_e - 1075
	return _g(1 if x > 0.0 else -1, ex, PackedInt64Array([mant & _G_MASQUE, (mant >> _G_B) & _G_MASQUE]))

static func _g_entier(k: int) -> Array:
	var a := absi(k)
	return _g(signi(k), 0, PackedInt64Array([a & _G_MASQUE, (a >> _G_B) & _G_MASQUE, a >> (2 * _G_B)]))

## Un grand nombre écrit en hexadécimal (un entier), multiplié par 2^e.
static func _g_hexa(h: String, ex: int) -> Array:
	var m := PackedInt64Array()
	var i := h.length()
	while i > 0:
		var debut := maxi(0, i - 7)
		m.append(h.substr(debut, i - debut).hex_to_int())
		i = debut
	return _g(1, ex, m)

static func _g_zero(a: Array) -> bool:
	return a[0] == 0

## log2 de |a|, à un près (la place de son bit le plus fort).
static func _g_ordre(a: Array) -> int:
	return a[1] + _G_N * _G_B

static func _g_mul(a: Array, b: Array) -> Array:
	if a[0] == 0 or b[0] == 0:
		return _g(0, 0, PackedInt64Array())
	return _g(a[0] * b[0], a[1] + b[1], _n_mul(a[2], b[2]))

static func _g_neg(a: Array) -> Array:
	return [-a[0], a[1], a[2]]

## a · 2^k (un nouveau nombre : ceux des calculs ne sont jamais changés sur place).
static func _g_fois_deux(a: Array, k: int) -> Array:
	return [a[0], a[1] + k, a[2]] if a[0] != 0 else a

static func _g_add(a: Array, b: Array) -> Array:
	if a[0] == 0:
		return b
	if b[0] == 0:
		return a
	if a[1] < b[1]:
		var t := a
		a = b
		b = t
	var d: int = a[1] - b[1]
	if d > _G_N * _G_B + 8:
		return a
	var ma := _n_gauche(a[2], d)
	var mb: PackedInt64Array = b[2]
	if a[0] == b[0]:
		return _g(a[0], b[1], _n_add(ma, mb))
	var c := _n_cmp(ma, mb)
	if c == 0:
		return _g(0, 0, PackedInt64Array())
	if c > 0:
		return _g(a[0], b[1], _n_sub(ma, mb))
	return _g(b[0], b[1], _n_sub(mb, ma))

static func _g_sub(a: Array, b: Array) -> Array:
	return _g_add(a, _g_neg(b))

## a / k, k entier (0 < k < 2^28).
static func _g_div_entier(a: Array, k: int) -> Array:
	if a[0] == 0:
		return a
	var m := _n_gauche(a[2], 40)
	var q := PackedInt64Array()
	q.resize(m.size())
	var r_div := 0
	for i in range(m.size() - 1, -1, -1):
		var v := (r_div << _G_B) | m[i]
		q[i] = v / k
		r_div = v % k
	return _g(a[0], a[1] - 40, q)

## Un nombre de 64 bits proche de a, et son exposant à part (pour les très grands et très petits).
static func _g_approche(a: Array) -> float:
	var m: PackedInt64Array = a[2]
	return float(a[0]) * (float(m[_G_N - 1]) + float(m[_G_N - 2]) / 268435456.0) / 134217728.0

## 1/b par Newton (y ← y·(2 - b·y), de 53 à plus de 336 bits).
static func _g_inverse(b: Array) -> Array:
	var y := _g_fois_deux(_g_de(1.0 / _g_approche(b)), 1 - _g_ordre(b))
	var deux := _g_entier(2)
	for _i in 4:
		y = _g_mul(y, _g_sub(deux, _g_mul(b, y)))
	return y

static func _g_div(a: Array, b: Array) -> Array:
	return _g_mul(a, _g_inverse(b))

## √a (a > 0) par Newton sur 1/√a (y ← y·(3 - a·y²)/2), puis a·y.
static func _g_racine(a: Array) -> Array:
	# a ≈ approche · 2^k, k rendu pair.
	var k := _g_ordre(a) - 1
	var approche := _g_approche(a)
	if k % 2 != 0:
		approche *= 2.0
		k -= 1
	var y := _g_fois_deux(_g_de(1.0 / sqrt(approche)), -(k / 2))
	var trois := _g_entier(3)
	for _i in 4:
		y = _g_div_entier(_g_mul(y, _g_sub(trois, _g_mul(a, _g_mul(y, y)))), 2)
	return _g_mul(a, y)

## Le nombre de 64 bits le plus proche (à égalité, le pair), sous-normaux et infinis compris.
static func _g_nombre(a: Array) -> float:
	if a[0] == 0:
		return 0.0
	var m: PackedInt64Array = a[2]
	var ex: int = a[1]
	var ordre := ex + _G_N * _G_B - 1
	if ordre > 1023:
		return INF * a[0]
	var lsb := maxi(ordre - 52, -1074)
	var d := lsb - ex
	if d > _G_N * _G_B:
		return 0.0 * a[0]
	var q := _n_droite(m, d)
	var v := 0
	for i in range(q.size() - 1, -1, -1):
		v = (v << _G_B) | q[i]
	# Le bit juste sous le dernier gardé, et ceux d'en dessous.
	var moitie := (m[(d - 1) / _G_B] >> ((d - 1) % _G_B)) & 1
	var dessous := false
	for i in (d - 1) / _G_B:
		if m[i] != 0:
			dessous = true
	if m[(d - 1) / _G_B] & ((1 << ((d - 1) % _G_B)) - 1) != 0:
		dessous = true
	if moitie == 1 and (dessous or (v & 1) == 1):
		v += 1
	return float(a[0]) * float(v) * _mx_deux(lsb)

static var _G_PI := _g_hexa("${PI_HEXA}", -400)
static var _G_PI_2 := _g_fois_deux(_G_PI, -1)
static var _G_LN2 := _g_hexa("${LN2_HEXA}", -400)
## 2/π · 2^1800 (un entier, en chiffres de 28 bits).
static var _G_DEUX_SUR_PI: PackedInt64Array = _g_hexa_entier("${DEUX_SUR_PI_HEXA}")

static func _g_hexa_entier(h: String) -> PackedInt64Array:
	var m := PackedInt64Array()
	var i := h.length()
	while i > 0:
		var debut := maxi(0, i - 7)
		m.append(h.substr(debut, i - debut).hex_to_int())
		i = debut
	return m

## Assez petit devant 2^-336 · |reference| pour arrêter une série.
static func _g_negligeable(terme: Array, ordre_ref: int) -> bool:
	return terme[0] == 0 or _g_ordre(terme) < ordre_ref - 345

## e^x, lentement : x = k·ln2 + r ; e^r par la série, sur r/2^10, puis élevé au carré dix fois.
static func _mx_lent_exp(x: float) -> float:
	var k := int(round(x * 1.4426950408889634))
	var r := _g_fois_deux(_g_sub(_g_de(x), _g_mul(_g_entier(k), _G_LN2)), -10)
	var total := _g_entier(1)
	var terme := _g_entier(1)
	for i in range(1, 200):
		terme = _g_div_entier(_g_mul(terme, r), i)
		total = _g_add(total, terme)
		if _g_negligeable(terme, 0):
			break
	for _i in 10:
		total = _g_mul(total, total)
	return _g_nombre(_g_fois_deux(total, k))

## log x, lentement : x = m·2^k, m ∈ [√½, √2) ; log m = 2 atanh((m - 1)/(m + 1)).
static func _mx_lent_log(x: float) -> float:
	var a := _g_de(x)
	var k := _g_ordre(a) - 1
	var m := _g_fois_deux(a, -k)
	if _g_approche(m) > 1.4142135623730951:
		k += 1
		m = _g_fois_deux(m, -1)
	var t := _g_div(_g_sub(m, _g_entier(1)), _g_add(m, _g_entier(1)))
	var t2 := _g_mul(t, t)
	var total := t
	var puiss := t
	for i in range(3, 2000, 2):
		puiss = _g_mul(puiss, t2)
		var terme := _g_div_entier(puiss, i)
		total = _g_add(total, terme)
		if _g_negligeable(terme, _g_ordre(total)):
			break
	return _g_nombre(_g_add(_g_mul(_g_entier(k), _G_LN2), _g_fois_deux(total, 1)))

## sin, cos (quoi = 0, 1) ou tan (2) de x, lentement : x·2/π par les bits de 2/π, puis les séries.
static func _mx_lent_sin_cos(x: float, quoi: int) -> float:
	_mx_o8.encode_double(0, absf(x))
	var tout := _mx_o8.decode_s64(0)
	var champ_e := (tout >> 52) & 0x7FF
	var mant := tout & 0xFFFFFFFFFFFFF
	var ex := -1074
	if champ_e != 0:
		mant |= 1 << 52
		ex = champ_e - 1075
	# |x|·2/π = mant·D·2^(e - 1800) : partie entière (mod 4) et partie après la virgule (S bits).
	var q := _n_mul(PackedInt64Array([mant & _G_MASQUE, (mant >> _G_B) & _G_MASQUE]), _G_DEUX_SUR_PI)
	var s := 1800 - ex
	var entier := _n_droite(q, s)
	var n := entier[0] & 3 if entier.size() > 0 else 0
	var f := q.duplicate()
	f.resize(s / _G_B + 1)
	f[s / _G_B] &= (1 << (s % _G_B)) - 1
	var signe := 1
	# Au-delà d'une moitié : le r_div négatif, et un quart de tour de plus.
	if (f[(s - 1) / _G_B] >> ((s - 1) % _G_B)) & 1 == 1:
		var un := PackedInt64Array()
		un.resize(s / _G_B + 1)
		un[s / _G_B] = 1 << (s % _G_B)
		f = _n_sub(un, f)
		signe = -1
		n = (n + 1) & 3
	var r := _g_mul(_g(signe, -s, f), _G_PI_2)
	var r2 := _g_mul(r, r)
	var sinus := r
	var cosinus := _g_entier(1)
	var ts := r
	var tc := _g_entier(1)
	for i in range(1, 300):
		ts = _g_neg(_g_div_entier(_g_mul(ts, r2), (2 * i) * (2 * i + 1)))
		tc = _g_neg(_g_div_entier(_g_mul(tc, r2), (2 * i - 1) * (2 * i)))
		sinus = _g_add(sinus, ts)
		cosinus = _g_add(cosinus, tc)
		if _g_negligeable(ts, _g_ordre(r)) and _g_negligeable(tc, 0):
			break
	var sin_x := sinus
	var cos_x := cosinus
	match n:
		1:
			sin_x = cosinus
			cos_x = _g_neg(sinus)
		2:
			sin_x = _g_neg(sinus)
			cos_x = _g_neg(cosinus)
		3:
			sin_x = _g_neg(cosinus)
			cos_x = sinus
	if x < 0.0:
		sin_x = _g_neg(sin_x)
	if quoi == 0:
		return _g_nombre(sin_x)
	if quoi == 1:
		return _g_nombre(cos_x)
	return _g_nombre(_g_div(sin_x, cos_x))

## atan t (t ≥ 0), lentement : 1/t au-delà de 1, trois réductions de moitié, puis la série.
static func _g_atan(t: Array) -> Array:
	if t[0] == 0:
		return t
	if _g_ordre(t) > 1 or (_g_ordre(t) == 1 and _g_approche(t) > 1.0):
		return _g_sub(_G_PI_2, _g_atan(_g_inverse(t)))
	var un := _g_entier(1)
	var u := t
	for _i in 3:
		u = _g_div(u, _g_add(un, _g_racine(_g_add(un, _g_mul(u, u)))))
	var u2 := _g_mul(u, u)
	var total := u
	var puiss := u
	for i in range(3, 4000, 2):
		puiss = _g_neg(_g_mul(puiss, u2))
		var terme := _g_div_entier(puiss, i)
		total = _g_add(total, terme)
		if _g_negligeable(terme, _g_ordre(u)):
			break
	return _g_fois_deux(total, 3)

static func _mx_lent_atan2(y: float, x: float) -> float:
	var a := _g_atan(_g_div(_g_de(absf(y)), _g_de(absf(x))))
	if x < 0.0:
		a = _g_sub(_G_PI, a)
	return _g_nombre(a) * (-1.0 if y < 0.0 else 1.0)

static func _mx_lent_asin(x: float) -> float:
	var a := _g_de(absf(x))
	var un := _g_entier(1)
	var r := _g_atan(_g_div(a, _g_racine(_g_sub(un, _g_mul(a, a)))))
	return _g_nombre(r) * (-1.0 if x < 0.0 else 1.0)

static func _mx_lent_acos(x: float) -> float:
	var a := _g_de(x)
	var un := _g_entier(1)
	var r := _g_atan(_g_racine(_g_div(_g_sub(un, a), _g_add(un, a))))
	return _g_nombre(_g_fois_deux(r, 1))
@warning_ignore_restore("integer_division")
`;
