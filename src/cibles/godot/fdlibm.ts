/**
 * Les fonctions mathématiques de V8 en GDScript (cible Godot, étape G5) : sinus, cosinus, tangente, leurs inverses,
 * exponentielle et logarithme, portés de fdlibm, la bibliothèque qu'emploie V8 (src/base/ieee754.cc), opération par
 * opération. Godot prend celles de la bibliothèque du système, qui diffèrent parfois d'un bit : un jeu qui tourne ou
 * oscille s'écartait ainsi du moteur de Humalis.
 *
 * Les constantes sont écrites par leurs bits (deux mots de 32 bits, ceux que fdlibm donne en commentaire), parce que
 * Godot lit mal certains nombres décimaux de 16 chiffres ou plus. `CONSTANTES_FDLIBM` garde aussi leur écriture
 * décimale, et les essais vérifient que les deux s'accordent.
 *
 * Licence de fdlibm (reprise telle quelle dans le code produit, comme elle le demande) :
 *   Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
 *   Developed at SunSoft, a Sun Microsystems, Inc. business.
 *   Permission to use, copy, modify, and distribute this software is freely granted, provided that this notice is
 *   preserved.
 * L'adaptation de V8, que ce portage suit : Copyright 2016 the V8 project authors, licence de type BSD.
 */

/** Une constante de fdlibm : son nom en GDScript, ses deux mots (haut, bas), et sa valeur décimale dans fdlibm. */
export type ConstanteFdlibm = [nom: string, haut: number, bas: number, decimale: string];

export const CONSTANTES_FDLIBM: ConstanteFdlibm[] = [
  // La réduction modulo π/2 (__ieee754_rem_pio2).
  ['_fd_INVPIO2', 0x3fe45f30, 0x6dc9c883, '6.36619772367581382433e-01'],
  ['_fd_PIO2_1', 0x3ff921fb, 0x54400000, '1.57079632673412561417e+00'],
  ['_fd_PIO2_1T', 0x3dd0b461, 0x1a626331, '6.07710050650619224932e-11'],
  ['_fd_PIO2_2', 0x3dd0b461, 0x1a600000, '6.07710050630396597660e-11'],
  ['_fd_PIO2_2T', 0x3ba3198a, 0x2e037073, '2.02226624879595063154e-21'],
  ['_fd_PIO2_3', 0x3ba3198a, 0x2e000000, '2.02226624871116645580e-21'],
  ['_fd_PIO2_3T', 0x397b839a, 0x252049c1, '8.47842766036889956997e-32'],
  // π/2 en morceaux de 24 bits (__kernel_rem_pio2).
  ['_fd_PIO2_0', 0x3ff921fb, 0x40000000, '1.57079625129699707031e+00'],
  ['_fd_PIO2_24', 0x3e74442d, 0x00000000, '7.54978941586159635335e-08'],
  ['_fd_PIO2_48', 0x3cf84698, 0x80000000, '5.39030252995776476554e-15'],
  ['_fd_PIO2_72', 0x3b78cc51, 0x60000000, '3.28200341580791294123e-22'],
  ['_fd_PIO2_96', 0x39f01b83, 0x80000000, '1.27065575308067607349e-29'],
  ['_fd_PIO2_120', 0x387a2520, 0x40000000, '1.22933308981111328932e-36'],
  ['_fd_PIO2_144', 0x36e38222, 0x80000000, '2.73370053816464559624e-44'],
  ['_fd_PIO2_168', 0x3569f31d, 0x00000000, '2.16741683877804819444e-51'],
  // __kernel_sin.
  ['_fd_S1', 0xbfc55555, 0x55555549, '-1.66666666666666324348e-01'],
  ['_fd_S2', 0x3f811111, 0x1110f8a6, '8.33333333332248946124e-03'],
  ['_fd_S3', 0xbf2a01a0, 0x19c161d5, '-1.98412698298579493134e-04'],
  ['_fd_S4', 0x3ec71de3, 0x57b1fe7d, '2.75573137070700676789e-06'],
  ['_fd_S5', 0xbe5ae5e6, 0x8a2b9ceb, '-2.50507602534068634195e-08'],
  ['_fd_S6', 0x3de5d93a, 0x5acfd57c, '1.58969099521155010221e-10'],
  // __kernel_cos.
  ['_fd_C1', 0x3fa55555, 0x5555554c, '4.16666666666666019037e-02'],
  ['_fd_C2', 0xbf56c16c, 0x16c15177, '-1.38888888888741095749e-03'],
  ['_fd_C3', 0x3efa01a0, 0x19cb1590, '2.48015872894767294178e-05'],
  ['_fd_C4', 0xbe927e4f, 0x809c52ad, '-2.75573143513906633035e-07'],
  ['_fd_C5', 0x3e21ee9e, 0xbdb4b1c4, '2.08757232129817482790e-09'],
  ['_fd_C6', 0xbda8fae9, 0xbe8838d4, '-1.13596475577881948265e-11'],
  // __kernel_tan.
  ['_fd_T0', 0x3fd55555, 0x55555563, '3.33333333333334091986e-01'],
  ['_fd_T1', 0x3fc11111, 0x1110fe7a, '1.33333333333201242699e-01'],
  ['_fd_T2', 0x3faba1ba, 0x1bb341fe, '5.39682539762260521377e-02'],
  ['_fd_T3', 0x3f9664f4, 0x8406d637, '2.18694882948595424599e-02'],
  ['_fd_T4', 0x3f8226e3, 0xe96e8493, '8.86323982359930005737e-03'],
  ['_fd_T5', 0x3f6d6d22, 0xc9560328, '3.59207910759131235356e-03'],
  ['_fd_T6', 0x3f57dbc8, 0xfee08315, '1.45620945432529025516e-03'],
  ['_fd_T7', 0x3f4344d8, 0xf2f26501, '5.88041240820264096874e-04'],
  ['_fd_T8', 0x3f3026f7, 0x1a8d1068, '2.46463134818469906812e-04'],
  ['_fd_T9', 0x3f147e88, 0xa03792a6, '7.81794442939557092300e-05'],
  ['_fd_T10', 0x3f12b80f, 0x32f0a7e9, '7.14072491382608190305e-05'],
  ['_fd_T11', 0xbef375cb, 0xdb605373, '-1.85586374855275456654e-05'],
  ['_fd_T12', 0x3efb2a70, 0x74bf7ad4, '2.59073051863633712884e-05'],
  ['_fd_PIO4', 0x3fe921fb, 0x54442d18, '7.85398163397448278999e-01'],
  ['_fd_PIO4LO', 0x3c81a626, 0x33145c07, '3.06161699786838301793e-17'],
  // asin, acos.
  ['_fd_PI', 0x400921fb, 0x54442d18, '3.14159265358979311600e+00'],
  ['_fd_PIO2_HI', 0x3ff921fb, 0x54442d18, '1.57079632679489655800e+00'],
  ['_fd_PIO2_LO', 0x3c91a626, 0x33145c07, '6.12323399573676603587e-17'],
  ['_fd_PS0', 0x3fc55555, 0x55555555, '1.66666666666666657415e-01'],
  ['_fd_PS1', 0xbfd4d612, 0x03eb6f7d, '-3.25565818622400915405e-01'],
  ['_fd_PS2', 0x3fc9c155, 0x0e884455, '2.01212532134862925881e-01'],
  ['_fd_PS3', 0xbfa48228, 0xb5688f3b, '-4.00555345006794114027e-02'],
  ['_fd_PS4', 0x3f49efe0, 0x7501b288, '7.91534994289814532176e-04'],
  ['_fd_PS5', 0x3f023de1, 0x0dfdf709, '3.47933107596021167570e-05'],
  ['_fd_QS1', 0xc0033a27, 0x1c8a2d4b, '-2.40339491173441421878e+00'],
  ['_fd_QS2', 0x40002ae5, 0x9c598ac8, '2.02094576023350569471e+00'],
  ['_fd_QS3', 0xbfe6066c, 0x1b8d0159, '-6.88283971605453293030e-01'],
  ['_fd_QS4', 0x3fb3b8c5, 0xb12e9282, '7.70381505559019352791e-02'],
  // atan, atan2.
  ['_fd_ATANHI0', 0x3fddac67, 0x0561bb4f, '4.63647609000806093515e-01'],
  ['_fd_ATANHI1', 0x3fe921fb, 0x54442d18, '7.85398163397448278999e-01'],
  ['_fd_ATANHI2', 0x3fef730b, 0xd281f69b, '9.82793723247329054082e-01'],
  ['_fd_ATANHI3', 0x3ff921fb, 0x54442d18, '1.57079632679489655800e+00'],
  ['_fd_ATANLO0', 0x3c7a2b7f, 0x222f65e2, '2.26987774529616870924e-17'],
  ['_fd_ATANLO1', 0x3c81a626, 0x33145c07, '3.06161699786838301793e-17'],
  ['_fd_ATANLO2', 0x3c700788, 0x7af0cbbd, '1.39033110312309984516e-17'],
  ['_fd_ATANLO3', 0x3c91a626, 0x33145c07, '6.12323399573676603587e-17'],
  ['_fd_AT0', 0x3fd55555, 0x5555550d, '3.33333333333329318027e-01'],
  ['_fd_AT1', 0xbfc99999, 0x9998ebc4, '-1.99999999998764832476e-01'],
  ['_fd_AT2', 0x3fc24924, 0x920083ff, '1.42857142725034663711e-01'],
  ['_fd_AT3', 0xbfbc71c6, 0xfe231671, '-1.11111104054623557880e-01'],
  ['_fd_AT4', 0x3fb745cd, 0xc54c206e, '9.09088713343650656196e-02'],
  ['_fd_AT5', 0xbfb3b0f2, 0xaf749a6d, '-7.69187620504482999495e-02'],
  ['_fd_AT6', 0x3fb10d66, 0xa0d03d51, '6.66107313738753120669e-02'],
  ['_fd_AT7', 0xbfadde2d, 0x52defd9a, '-5.83357013379057348645e-02'],
  ['_fd_AT8', 0x3fa97b4b, 0x24760deb, '4.97687799461593236017e-02'],
  ['_fd_AT9', 0xbfa2b444, 0x2c6a6c2f, '-3.65315727442169155270e-02'],
  ['_fd_AT10', 0x3f90ad3a, 0xe322da11, '1.62858201153657823623e-02'],
  ['_fd_PI_LO', 0x3ca1a626, 0x33145c07, '1.2246467991473531772E-16'],
  // exp.
  ['_fd_O_SEUIL', 0x40862e42, 0xfefa39ef, '7.09782712893383973096e+02'],
  ['_fd_U_SEUIL', 0xc0874910, 0xd52d3051, '-7.45133219101941108420e+02'],
  ['_fd_LN2HI', 0x3fe62e42, 0xfee00000, '6.93147180369123816490e-01'],
  ['_fd_LN2LO', 0x3dea39ef, 0x35793c76, '1.90821492927058770002e-10'],
  ['_fd_INVLN2', 0x3ff71547, 0x652b82fe, '1.44269504088896338700e+00'],
  ['_fd_P1', 0x3fc55555, 0x5555553e, '1.66666666666666019037e-01'],
  ['_fd_P2', 0xbf66c16c, 0x16bebd93, '-2.77777777770155933842e-03'],
  ['_fd_P3', 0x3f11566a, 0xaf25de2c, '6.61375632143793436117e-05'],
  ['_fd_P4', 0xbebbbd41, 0xc5d26bf1, '-1.65339022054652515390e-06'],
  ['_fd_P5', 0x3e663769, 0x72bea4d0, '4.13813679705723846039e-08'],
  ['_fd_E', 0x4005bf0a, 0x8b145769, '2.718281828459045'],
  ['_fd_DEUX_M1000', 0x01700000, 0x00000000, '9.33263618503218878990e-302'],
  ['_fd_DEUX_1023', 0x7fe00000, 0x00000000, '8.988465674311579539e307'],
  // log.
  ['_fd_LG1', 0x3fe55555, 0x55555593, '6.666666666666735130e-01'],
  ['_fd_LG2', 0x3fd99999, 0x9997fa04, '3.999999999940941908e-01'],
  ['_fd_LG3', 0x3fd24924, 0x94229359, '2.857142874366239149e-01'],
  ['_fd_LG4', 0x3fcc71c5, 0x1d8e78af, '2.222219843214978396e-01'],
  ['_fd_LG5', 0x3fc74664, 0x96cb03de, '1.818357216161805012e-01'],
  ['_fd_LG6', 0x3fc39a09, 0xd078c69f, '1.531383769920937332e-01'],
  ['_fd_LG7', 0x3fc2f112, 0xdf3e5244, '1.479819860511658591e-01'],
  ['_fd_TIERS', 0x3fd55555, 0x55555555, '0.33333333333333333'],
  ['_fd_DEUX_54', 0x43500000, 0x00000000, '1.80143985094819840000e+16'],
];

/** Le tableau des chiffres de 2/π (24 bits par case), pour la réduction des grands angles. */
const DEUX_SUR_PI = [
  0xa2f983, 0x6e4e44, 0x1529fc, 0x2757d1, 0xf534dd, 0xc0db62, 0x95993c, 0x439041, 0xfe5163, 0xabdebb, 0xc561b7, 0x246e3a,
  0x424dd2, 0xe00649, 0x2eea09, 0xd1921c, 0xfe1deb, 0x1cb129, 0xa73ee8, 0x8235f5, 0x2ebb44, 0x84e99c, 0x7026b4, 0x5f7e41,
  0x3991d6, 0x398353, 0x39f49c, 0x845f8b, 0xbdf928, 0x3b1ff8, 0x97ffde, 0x05980f, 0xef2f11, 0x8b5a0a, 0x6d1f6d, 0x367ecf,
  0x27cb09, 0xb74f46, 0x3f669e, 0x5fea2d, 0x7527ba, 0xc7ebe5, 0xf17b3d, 0x0739f7, 0x8a5292, 0xea6bfb, 0x5fb11f, 0x8d5d08,
  0x560330, 0x46fc7b, 0x6babf0, 0xcfbc20, 0x9af436, 0x1da9e3, 0x91615e, 0xe61b08, 0x659985, 0x5f14a0, 0x68408d, 0xffd880,
  0x4d7327, 0x310606, 0x1556ca, 0x73a8c9, 0x60e27b, 0xc08c6b,
];

/** Les mots hauts de n·π/2 (n = 1 … 32) : pour savoir quand la réduction rapide perd des chiffres. */
const NPIO2_HAUT = [
  0x3ff921fb, 0x400921fb, 0x4012d97c, 0x401921fb, 0x401f6a7a, 0x4022d97c, 0x4025fdbb, 0x402921fb, 0x402c463a, 0x402f6a7a,
  0x4031475c, 0x4032d97c, 0x40346b9c, 0x4035fdbb, 0x40378fdb, 0x403921fb, 0x403ab41b, 0x403c463a, 0x403dd85a, 0x403f6a7a,
  0x40407e4c, 0x4041475c, 0x4042106c, 0x4042d97c, 0x4043a28c, 0x40446b9c, 0x404534ac, 0x4045fdbb, 0x4046c6cb, 0x40478fdb,
  0x404858eb, 0x404921fb,
];

const hexa = (n: number) => '0x' + n.toString(16).toUpperCase().padStart(8, '0');
const liste = (l: number[]) => l.map(hexa).join(', ');

/** Le morceau de humalis.gd : les fonctions de fdlibm (sinus_js, cosinus_js…), en nombres de 64 bits. */
export const FDLIBM_GD = String.raw`
# ─── Les fonctions mathématiques de V8 (fdlibm) ──────────────────────────
#
# Portées de fdlibm, telles que V8 les emploie (src/base/ieee754.cc), opération par opération : elles rendent les mêmes
# nombres que Math.sin, Math.cos… de JavaScript calculés sans opération fusionnée (FMA). Godot prend celles de la
# bibliothèque du système, qui diffèrent parfois d'un bit. Les noms des fonctions de fdlibm sont rappelés en
# commentaire.
#
# Licence de fdlibm :
#   Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
#   Developed at SunSoft, a Sun Microsystems, Inc. business.
#   Permission to use, copy, modify, and distribute this
#   software is freely granted, provided that this notice
#   is preserved.
# Adaptation de V8 : Copyright 2016 the V8 project authors, licence de type BSD.

## Huit octets pour lire et écrire les bits d'un nombre (petit-boutiste : le mot haut est aux octets 4 à 7).
static var _fd_o8 := PackedByteArray([0, 0, 0, 0, 0, 0, 0, 0])

## Le mot haut d'un nombre (entier signé de 32 bits), comme GET_HIGH_WORD.
static func _fd_haut(x: float) -> int:
	_fd_o8.encode_double(0, x)
	return _fd_o8.decode_s32(4)

## Le mot bas (entier de 32 bits sans signe), comme GET_LOW_WORD.
static func _fd_bas(x: float) -> int:
	_fd_o8.encode_double(0, x)
	return _fd_o8.decode_u32(0)

## Le nombre fait de deux mots, comme INSERT_WORDS.
static func _fd_mots(haut: int, bas: int) -> float:
	_fd_o8.encode_u32(4, haut & 0xFFFFFFFF)
	_fd_o8.encode_u32(0, bas & 0xFFFFFFFF)
	return _fd_o8.decode_double(0)

## x avec un autre mot bas (SET_LOW_WORD).
static func _fd_avec_bas(x: float, bas: int) -> float:
	_fd_o8.encode_double(0, x)
	_fd_o8.encode_u32(0, bas & 0xFFFFFFFF)
	return _fd_o8.decode_double(0)

## x avec un autre mot haut (SET_HIGH_WORD).
static func _fd_avec_haut(x: float, haut: int) -> float:
	_fd_o8.encode_double(0, x)
	_fd_o8.encode_u32(4, haut & 0xFFFFFFFF)
	return _fd_o8.decode_double(0)

## x × 2^n, exactement (scalbn), pour les n de la réduction (bien en deçà des bornes des nombres).
static func _fd_fois_deux_puissance(x: float, n: int) -> float:
	while n > 1000:
		x *= _fd_mots(0x7FE00000, 0)
		n -= 1023
	while n < -1000:
		x *= _fd_mots(0x00100000, 0)
		n += 1022
	return x * _fd_mots((0x3FF + n) << 20, 0)

${CONSTANTES_FDLIBM.map(([nom, haut, bas, decimale]) => `static var ${nom} := _fd_mots(${hexa(haut)}, ${hexa(bas)}) # ${decimale}`).join('\n')}
const _fd_DEUX_SUR_PI := [${liste(DEUX_SUR_PI)}]
const _fd_NPIO2_HAUT := [${liste(NPIO2_HAUT)}]
const _fd_DEUX_24 := 16777216.0
const _fd_DEUX_M24 := 1.0 / 16777216.0

## La réduction d'un angle modulo π/2 (__ieee754_rem_pio2) : rend n, et le reste r = y[0] + y[1], |r| ≤ π/4.
static func _fd_reduire(x: float, y: PackedFloat64Array) -> int:
	var hx := _fd_haut(x)
	var ix := hx & 0x7FFFFFFF
	var z := 0.0
	var n := 0
	if ix <= 0x3FE921FB:
		y[0] = x
		y[1] = 0.0
		return 0
	if ix < 0x4002D97C:
		if hx > 0:
			z = x - _fd_PIO2_1
			if ix != 0x3FF921FB:
				y[0] = z - _fd_PIO2_1T
				y[1] = (z - y[0]) - _fd_PIO2_1T
			else:
				z -= _fd_PIO2_2
				y[0] = z - _fd_PIO2_2T
				y[1] = (z - y[0]) - _fd_PIO2_2T
			return 1
		z = x + _fd_PIO2_1
		if ix != 0x3FF921FB:
			y[0] = z + _fd_PIO2_1T
			y[1] = (z - y[0]) + _fd_PIO2_1T
		else:
			z += _fd_PIO2_2
			y[0] = z + _fd_PIO2_2T
			y[1] = (z - y[0]) + _fd_PIO2_2T
		return -1
	if ix <= 0x413921FB:
		var t := absf(x)
		n = int(t * _fd_INVPIO2 + 0.5)
		var fn := float(n)
		var r := t - fn * _fd_PIO2_1
		var w := fn * _fd_PIO2_1T
		if n < 32 and ix != _fd_NPIO2_HAUT[n - 1]:
			y[0] = r - w
		else:
			var j := ix >> 20
			y[0] = r - w
			var i := j - ((_fd_haut(y[0]) >> 20) & 0x7FF)
			if i > 16:
				t = r
				w = fn * _fd_PIO2_2
				r = t - w
				w = fn * _fd_PIO2_2T - ((t - r) - w)
				y[0] = r - w
				i = j - ((_fd_haut(y[0]) >> 20) & 0x7FF)
				if i > 49:
					t = r
					w = fn * _fd_PIO2_3
					r = t - w
					w = fn * _fd_PIO2_3T - ((t - r) - w)
					y[0] = r - w
		y[1] = (r - y[0]) - w
		if hx < 0:
			y[0] = -y[0]
			y[1] = -y[1]
			return -n
		return n
	if ix >= 0x7FF00000:
		y[0] = x - x
		y[1] = y[0]
		return 0
	# Les grands angles : |x| coupé en trois morceaux de 24 bits, z = scalbn(|x|, ilogb(x) - 23).
	z = _fd_avec_bas(0.0, _fd_bas(x))
	var e0 := (ix >> 20) - 1046
	z = _fd_avec_haut(z, ix - e0 * 0x100000)
	var tx := PackedFloat64Array([0.0, 0.0, 0.0])
	for i in 2:
		tx[i] = float(int(z))
		z = (z - tx[i]) * _fd_DEUX_24
	tx[2] = z
	var nx := 3
	while tx[nx - 1] == 0.0:
		nx -= 1
	n = _fd_reduire_grand(tx, y, e0, nx)
	if hx < 0:
		y[0] = -y[0]
		y[1] = -y[1]
		return -n
	return n

## La réduction des grands angles (__kernel_rem_pio2, avec la précision « 2 » que V8 lui demande).
static func _fd_reduire_grand(x: PackedFloat64Array, y: PackedFloat64Array, e0: int, nx: int) -> int:
	var pio2 := [_fd_PIO2_0, _fd_PIO2_24, _fd_PIO2_48, _fd_PIO2_72, _fd_PIO2_96, _fd_PIO2_120, _fd_PIO2_144, _fd_PIO2_168]
	var jk := 4
	var jp := jk
	var iq := PackedInt64Array()
	iq.resize(20)
	var f := PackedFloat64Array()
	f.resize(20)
	var fq := PackedFloat64Array()
	fq.resize(20)
	var q := PackedFloat64Array()
	q.resize(20)
	var i := 0
	var k := 0
	var jx := nx - 1
	@warning_ignore("integer_division")
	var jv := (e0 - 3) / 24
	if jv < 0:
		jv = 0
	var q0 := e0 - 24 * (jv + 1)
	var j := jv - jx
	var m := jx + jk
	for a in m + 1:
		f[a] = 0.0 if j < 0 else float(_fd_DEUX_SUR_PI[j])
		j += 1
	var fw := 0.0
	for a in jk + 1:
		fw = 0.0
		for b in jx + 1:
			fw += x[b] * f[jx + a - b]
		q[a] = fw
	var jz := jk
	var z := 0.0
	var n := 0
	var ih := 0
	var carry := 0
	while true:
		# Les morceaux de q, de 24 bits chacun, à rebours.
		i = 0
		j = jz
		z = q[jz]
		while j > 0:
			fw = float(int(_fd_DEUX_M24 * z))
			iq[i] = int(z - _fd_DEUX_24 * fw)
			z = q[j - 1] + fw
			i += 1
			j -= 1
		z = _fd_fois_deux_puissance(z, q0)
		z -= 8.0 * floorf(z * 0.125)
		n = int(z)
		z -= float(n)
		ih = 0
		if q0 > 0:
			i = iq[jz - 1] >> (24 - q0)
			n += i
			iq[jz - 1] -= i << (24 - q0)
			ih = iq[jz - 1] >> (23 - q0)
		elif q0 == 0:
			ih = iq[jz - 1] >> 23
		elif z >= 0.5:
			ih = 2
		if ih > 0:
			n += 1
			carry = 0
			for a in jz:
				j = iq[a]
				if carry == 0:
					if j != 0:
						carry = 1
						iq[a] = 0x1000000 - j
				else:
					iq[a] = 0xFFFFFF - j
			if q0 == 1:
				iq[jz - 1] &= 0x7FFFFF
			elif q0 == 2:
				iq[jz - 1] &= 0x3FFFFF
			if ih == 2:
				z = 1.0 - z
				if carry != 0:
					z -= _fd_fois_deux_puissance(1.0, q0)
		# Faut-il d'autres chiffres de 2/π ?
		if z == 0.0:
			j = 0
			i = jz - 1
			while i >= jk:
				j |= iq[i]
				i -= 1
			if j == 0:
				k = 1
				while jk >= k and iq[jk - k] == 0:
					k += 1
				for r in range(jz + 1, jz + k + 1):
					f[jx + r] = float(_fd_DEUX_SUR_PI[jv + r])
					fw = 0.0
					for t in jx + 1:
						fw += x[t] * f[jx + r - t]
					q[r] = fw
				jz += k
				continue
		break
	if z == 0.0:
		jz -= 1
		q0 -= 24
		while iq[jz] == 0:
			jz -= 1
			q0 -= 24
	else:
		z = _fd_fois_deux_puissance(z, -q0)
		if z >= _fd_DEUX_24:
			fw = float(int(_fd_DEUX_M24 * z))
			iq[jz] = int(z - _fd_DEUX_24 * fw)
			jz += 1
			q0 += 24
			iq[jz] = int(fw)
		else:
			iq[jz] = int(z)
	fw = _fd_fois_deux_puissance(1.0, q0)
	i = jz
	while i >= 0:
		q[i] = fw * float(iq[i])
		fw *= _fd_DEUX_M24
		i -= 1
	i = jz
	while i >= 0:
		fw = 0.0
		k = 0
		while k <= jp and k <= jz - i:
			fw += pio2[k] * q[i + k]
			k += 1
		fq[jz - i] = fw
		i -= 1
	fw = 0.0
	i = jz
	while i >= 0:
		fw += fq[i]
		i -= 1
	y[0] = fw if ih == 0 else -fw
	fw = fq[0] - fw
	for a in range(1, jz + 1):
		fw += fq[a]
	y[1] = fw if ih == 0 else -fw
	return n & 7

## __kernel_sin : le sinus sur [-π/4, π/4] de x + y (y nul si iy vaut 0).
static func _fd_noyau_sin(x: float, y: float, iy: int) -> float:
	var ix := _fd_haut(x) & 0x7FFFFFFF
	if ix < 0x3E400000 and int(x) == 0:
		return x
	var z := x * x
	var v := z * x
	var r := _fd_S2 + z * (_fd_S3 + z * (_fd_S4 + z * (_fd_S5 + z * _fd_S6)))
	if iy == 0:
		return x + v * (_fd_S1 + z * r)
	return x - ((z * (0.5 * y - v * r) - y) - v * _fd_S1)

## __kernel_cos : le cosinus sur [-π/4, π/4] de x + y.
static func _fd_noyau_cos(x: float, y: float) -> float:
	var ix := _fd_haut(x) & 0x7FFFFFFF
	if ix < 0x3E400000 and int(x) == 0:
		return 1.0
	var z := x * x
	var r := z * (_fd_C1 + z * (_fd_C2 + z * (_fd_C3 + z * (_fd_C4 + z * (_fd_C5 + z * _fd_C6)))))
	if ix < 0x3FD33333:
		return 1.0 - (0.5 * z - (z * r - x * y))
	var qx := 0.28125 if ix > 0x3FE90000 else _fd_mots(ix - 0x00200000, 0)
	var iz := 0.5 * z - qx
	var a := 1.0 - qx
	return a - (iz - (z * r - x * y))

## __kernel_tan : tan(x + y) si iy vaut 1, -1/tan(x + y) si iy vaut -1.
static func _fd_noyau_tan(x: float, y: float, iy: int) -> float:
	var hx := _fd_haut(x)
	var ix := hx & 0x7FFFFFFF
	var z := 0.0
	var w := 0.0
	var v := 0.0
	var s := 0.0
	if ix < 0x3E300000 and int(x) == 0:
		if ((ix | _fd_bas(x)) | (iy + 1)) == 0:
			return 1.0 / absf(x)
		if iy == 1:
			return x
		w = x + y
		z = _fd_avec_bas(w, 0)
		v = y - (z - x)
		var a0 := -1.0 / w
		var t0 := _fd_avec_bas(a0, 0)
		s = 1.0 + t0 * z
		return t0 + a0 * (s + t0 * v)
	if ix >= 0x3FE59428:
		if hx < 0:
			x = -x
			y = -y
		z = _fd_PIO4 - x
		w = _fd_PIO4LO - y
		x = z + w
		y = 0.0
	z = x * x
	w = z * z
	var r := _fd_T1 + w * (_fd_T3 + w * (_fd_T5 + w * (_fd_T7 + w * (_fd_T9 + w * _fd_T11))))
	v = z * (_fd_T2 + w * (_fd_T4 + w * (_fd_T6 + w * (_fd_T8 + w * (_fd_T10 + w * _fd_T12)))))
	s = z * x
	r = y + z * (s * (r + v) + y)
	r += _fd_T0 * s
	w = x + r
	if ix >= 0x3FE59428:
		v = float(iy)
		return float(1 - ((hx >> 30) & 2)) * (v - 2.0 * (x - (w * w / (w + v) - r)))
	if iy == 1:
		return w
	z = _fd_avec_bas(w, 0)
	v = r - (z - x)
	var a := -1.0 / w
	var t := _fd_avec_bas(a, 0)
	s = 1.0 + t * z
	return t + a * (s + t * v)

## Math.sin de JavaScript.
static func sinus_js(x: float) -> float:
	var ix := _fd_haut(x) & 0x7FFFFFFF
	if ix <= 0x3FE921FB:
		return _fd_noyau_sin(x, 0.0, 0)
	if ix >= 0x7FF00000:
		return x - x
	var y := PackedFloat64Array([0.0, 0.0])
	match _fd_reduire(x, y) & 3:
		0:
			return _fd_noyau_sin(y[0], y[1], 1)
		1:
			return _fd_noyau_cos(y[0], y[1])
		2:
			return -_fd_noyau_sin(y[0], y[1], 1)
	return -_fd_noyau_cos(y[0], y[1])

## Math.cos de JavaScript.
static func cosinus_js(x: float) -> float:
	var ix := _fd_haut(x) & 0x7FFFFFFF
	if ix <= 0x3FE921FB:
		return _fd_noyau_cos(x, 0.0)
	if ix >= 0x7FF00000:
		return x - x
	var y := PackedFloat64Array([0.0, 0.0])
	match _fd_reduire(x, y) & 3:
		0:
			return _fd_noyau_cos(y[0], y[1])
		1:
			return -_fd_noyau_sin(y[0], y[1], 1)
		2:
			return -_fd_noyau_cos(y[0], y[1])
	return _fd_noyau_sin(y[0], y[1], 1)

## Math.tan de JavaScript.
static func tangente_js(x: float) -> float:
	var ix := _fd_haut(x) & 0x7FFFFFFF
	if ix <= 0x3FE921FB:
		return _fd_noyau_tan(x, 0.0, 1)
	if ix >= 0x7FF00000:
		return x - x
	var y := PackedFloat64Array([0.0, 0.0])
	var n := _fd_reduire(x, y)
	return _fd_noyau_tan(y[0], y[1], 1 - ((n & 1) << 1))

## Le rapport p(z)/q(z) commun à asin et acos.
static func _fd_rapport_asin(z: float) -> float:
	var p := z * (_fd_PS0 + z * (_fd_PS1 + z * (_fd_PS2 + z * (_fd_PS3 + z * (_fd_PS4 + z * _fd_PS5)))))
	var q := 1.0 + z * (_fd_QS1 + z * (_fd_QS2 + z * (_fd_QS3 + z * _fd_QS4)))
	return p / q

## Math.asin de JavaScript.
static func arc_sinus_js(x: float) -> float:
	var hx := _fd_haut(x)
	var ix := hx & 0x7FFFFFFF
	var t := 0.0
	var p := 0.0
	var q := 0.0
	if ix >= 0x3FF00000:
		if ((ix - 0x3FF00000) | _fd_bas(x)) == 0:
			return x * _fd_PIO2_HI + x * _fd_PIO2_LO
		return NAN
	if ix < 0x3FE00000:
		if ix < 0x3E400000:
			return x
		t = x * x
		p = t * (_fd_PS0 + t * (_fd_PS1 + t * (_fd_PS2 + t * (_fd_PS3 + t * (_fd_PS4 + t * _fd_PS5)))))
		q = 1.0 + t * (_fd_QS1 + t * (_fd_QS2 + t * (_fd_QS3 + t * _fd_QS4)))
		return x + x * (p / q)
	var w := 1.0 - absf(x)
	t = w * 0.5
	p = t * (_fd_PS0 + t * (_fd_PS1 + t * (_fd_PS2 + t * (_fd_PS3 + t * (_fd_PS4 + t * _fd_PS5)))))
	q = 1.0 + t * (_fd_QS1 + t * (_fd_QS2 + t * (_fd_QS3 + t * _fd_QS4)))
	var s := sqrt(t)
	if ix >= 0x3FEF3333:
		w = p / q
		t = _fd_PIO2_HI - (2.0 * (s + s * w) - _fd_PIO2_LO)
	else:
		w = _fd_avec_bas(s, 0)
		var c := (t - w * w) / (s + w)
		var r := p / q
		p = 2.0 * s * r - (_fd_PIO2_LO - 2.0 * c)
		q = _fd_PIO4 - 2.0 * w
		t = _fd_PIO4 - (p - q)
	return t if hx > 0 else -t

## Math.acos de JavaScript.
static func arc_cosinus_js(x: float) -> float:
	var hx := _fd_haut(x)
	var ix := hx & 0x7FFFFFFF
	var z := 0.0
	var s := 0.0
	var w := 0.0
	if ix >= 0x3FF00000:
		if ((ix - 0x3FF00000) | _fd_bas(x)) == 0:
			return 0.0 if hx > 0 else _fd_PI + 2.0 * _fd_PIO2_LO
		return NAN
	if ix < 0x3FE00000:
		if ix <= 0x3C600000:
			return _fd_PIO2_HI + _fd_PIO2_LO
		z = x * x
		return _fd_PIO2_HI - (x - (_fd_PIO2_LO - x * _fd_rapport_asin(z)))
	if hx < 0:
		z = (1.0 + x) * 0.5
		s = sqrt(z)
		w = _fd_rapport_asin(z) * s - _fd_PIO2_LO
		return _fd_PI - 2.0 * (s + w)
	z = (1.0 - x) * 0.5
	s = sqrt(z)
	var df := _fd_avec_bas(s, 0)
	var c := (z - df * df) / (s + df)
	w = _fd_rapport_asin(z) * s + c
	return 2.0 * (df + w)

## Math.atan de JavaScript.
static func arc_tangente_js(x: float) -> float:
	var hx := _fd_haut(x)
	var ix := hx & 0x7FFFFFFF
	var id := -1
	if ix >= 0x44100000:
		if ix > 0x7FF00000 or (ix == 0x7FF00000 and _fd_bas(x) != 0):
			return x + x
		return _fd_ATANHI3 + _fd_ATANLO3 if hx > 0 else -_fd_ATANHI3 - _fd_ATANLO3
	if ix < 0x3FDC0000:
		if ix < 0x3E400000:
			return x
	else:
		x = absf(x)
		if ix < 0x3FF30000:
			if ix < 0x3FE60000:
				id = 0
				x = (2.0 * x - 1.0) / (2.0 + x)
			else:
				id = 1
				x = (x - 1.0) / (x + 1.0)
		elif ix < 0x40038000:
			id = 2
			x = (x - 1.5) / (1.0 + 1.5 * x)
		else:
			id = 3
			x = -1.0 / x
	var z := x * x
	var w := z * z
	var s1 := z * (_fd_AT0 + w * (_fd_AT2 + w * (_fd_AT4 + w * (_fd_AT6 + w * (_fd_AT8 + w * _fd_AT10)))))
	var s2 := w * (_fd_AT1 + w * (_fd_AT3 + w * (_fd_AT5 + w * (_fd_AT7 + w * _fd_AT9))))
	if id < 0:
		return x - x * (s1 + s2)
	var hi: float = [_fd_ATANHI0, _fd_ATANHI1, _fd_ATANHI2, _fd_ATANHI3][id]
	var lo: float = [_fd_ATANLO0, _fd_ATANLO1, _fd_ATANLO2, _fd_ATANLO3][id]
	z = hi - ((x * (s1 + s2) - lo) - x)
	return -z if hx < 0 else z

## Math.atan2 de JavaScript (y d'abord, comme en JavaScript).
static func arc_tangente2_js(y: float, x: float) -> float:
	var hx := _fd_haut(x)
	var lx := _fd_bas(x)
	var ix := hx & 0x7FFFFFFF
	var hy := _fd_haut(y)
	var ly := _fd_bas(y)
	var iy := hy & 0x7FFFFFFF
	if (ix | (1 if lx != 0 else 0)) > 0x7FF00000 or (iy | (1 if ly != 0 else 0)) > 0x7FF00000:
		return x + y
	if hx == 0x3FF00000 and lx == 0:
		return arc_tangente_js(y)
	var m := ((hy >> 31) & 1) | ((hx >> 30) & 2)
	if (iy | ly) == 0:
		match m:
			0, 1:
				return y
			2:
				return _fd_PI
		return -_fd_PI
	if (ix | lx) == 0:
		return -_fd_PIO2_HI if hy < 0 else _fd_PIO2_HI
	if ix == 0x7FF00000:
		if iy == 0x7FF00000:
			match m:
				0:
					return _fd_PIO4
				1:
					return -_fd_PIO4
				2:
					return 3.0 * _fd_PIO4
			return -3.0 * _fd_PIO4
		match m:
			0:
				return 0.0
			1:
				return -0.0
			2:
				return _fd_PI
		return -_fd_PI
	if iy == 0x7FF00000:
		return -_fd_PIO2_HI if hy < 0 else _fd_PIO2_HI
	var k := (iy - ix) >> 20
	var z := 0.0
	if k > 60:
		z = _fd_PIO2_HI + 0.5 * _fd_PI_LO
		m &= 1
	elif hx < 0 and k < -60:
		z = 0.0
	else:
		z = arc_tangente_js(absf(y / x))
	match m:
		0:
			return z
		1:
			return -z
		2:
			return _fd_PI - (z - _fd_PI_LO)
	return (z - _fd_PI_LO) - _fd_PI

## Math.exp de JavaScript.
static func exp_js(x: float) -> float:
	var hx := _fd_haut(x) & 0xFFFFFFFF
	var xsb := (hx >> 31) & 1
	hx &= 0x7FFFFFFF
	var hi := 0.0
	var lo := 0.0
	var k := 0
	if hx >= 0x40862E42:
		if hx >= 0x7FF00000:
			if ((hx & 0xFFFFF) | _fd_bas(x)) != 0:
				return x + x
			return x if xsb == 0 else 0.0
		if x > _fd_O_SEUIL:
			return INF
		if x < _fd_U_SEUIL:
			return 0.0
	if hx > 0x3FD62E42:
		if hx < 0x3FF0A2B2:
			if x == 1.0:
				return _fd_E
			hi = x - (_fd_LN2HI if xsb == 0 else -_fd_LN2HI)
			lo = _fd_LN2LO if xsb == 0 else -_fd_LN2LO
			k = 1 - xsb - xsb
		else:
			k = int(_fd_INVLN2 * x + (0.5 if xsb == 0 else -0.5))
			var tk := float(k)
			hi = x - tk * _fd_LN2HI
			lo = tk * _fd_LN2LO
		x = hi - lo
	elif hx < 0x3E300000:
		return 1.0 + x
	var t := x * x
	var deux_k := _fd_mots(0x3FF00000 + k * 0x100000, 0) if k >= -1021 else _fd_mots(0x3FF00000 + (k + 1000) * 0x100000, 0)
	var c := x - t * (_fd_P1 + t * (_fd_P2 + t * (_fd_P3 + t * (_fd_P4 + t * _fd_P5))))
	if k == 0:
		return 1.0 - ((x * c) / (c - 2.0) - x)
	var y := 1.0 - ((lo - (x * c) / (2.0 - c)) - hi)
	if k >= -1021:
		if k == 1024:
			return y * 2.0 * _fd_DEUX_1023
		return y * deux_k
	return y * deux_k * _fd_DEUX_M1000

## Math.log de JavaScript.
static func log_js(x: float) -> float:
	var hx := _fd_haut(x)
	var lx := _fd_bas(x)
	var k := 0
	if hx < 0x00100000:
		if ((hx & 0x7FFFFFFF) | lx) == 0:
			return -INF
		if hx < 0:
			return NAN
		k -= 54
		x *= _fd_DEUX_54
		hx = _fd_haut(x)
	if hx >= 0x7FF00000:
		return x + x
	k += (hx >> 20) - 1023
	hx &= 0x000FFFFF
	var i := (hx + 0x95F64) & 0x100000
	x = _fd_avec_haut(x, hx | (i ^ 0x3FF00000))
	k += i >> 20
	var f := x - 1.0
	var dk := float(k)
	if (0x000FFFFF & (2 + hx)) < 3:
		if f == 0.0:
			if k == 0:
				return 0.0
			return dk * _fd_LN2HI + dk * _fd_LN2LO
		var r0 := f * f * (0.5 - _fd_TIERS * f)
		if k == 0:
			return f - r0
		return dk * _fd_LN2HI - ((r0 - dk * _fd_LN2LO) - f)
	var s := f / (2.0 + f)
	var z := s * s
	i = hx - 0x6147A
	var w := z * z
	var j := 0x6B851 - hx
	var t1 := w * (_fd_LG2 + w * (_fd_LG4 + w * _fd_LG6))
	var t2 := z * (_fd_LG1 + w * (_fd_LG3 + w * (_fd_LG5 + w * _fd_LG7)))
	i |= j
	var r := t2 + t1
	if i > 0:
		var hfsq := 0.5 * f * f
		if k == 0:
			return f - (hfsq - s * (hfsq + r))
		return dk * _fd_LN2HI - ((hfsq - (s * (hfsq + r) + dk * _fd_LN2LO)) - f)
	if k == 0:
		return f - s * (f - r)
	return dk * _fd_LN2HI - ((s * (f - r) - dk * _fd_LN2LO) - f)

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
`;
