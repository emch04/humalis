/**
 * Les fonctions mathématiques arrondies exactement, en GDScript (cible Godot) : sinus, cosinus, tangente, arc sinus,
 * arc cosinus, arc tangente, atan2, exponentielle, logarithme et puissance rendent la valeur exacte arrondie au plus
 * près, comme sur toutes les cibles de Humalis. C'est le portage, opération par opération, de src/cibles/commun/maths-exactes.ts
 * (la copie de référence, où sont expliqués les algorithmes et leurs bornes) : les mêmes opérations, dans le même
 * ordre, en nombres de 64 bits, sans opération fusionnée ; les entiers du chemin lent en membres de 24 bits.
 *
 * Les constantes sont écrites par leurs bits (deux mots de 32 bits), parce que Godot lit mal certains nombres
 * décimaux longs ; les tables sont en base 64 (maths-exactes-tables.ts), lues telles quelles.
 */
import * as T from '../commun/maths-exactes-tables.js';
import { hexa, deuxPuissance } from '../commun/maths-exactes.js';

const vue = new DataView(new ArrayBuffer(8));
const hexa8 = (n: number) => '0x' + n.toString(16).toUpperCase().padStart(8, '0');
/** Un nombre de 64 bits, écrit par ses deux mots. */
export function motsGD(x: number): string {
  vue.setFloat64(0, x);
  return `_me_mots(${hexa8(vue.getUint32(0))}, ${hexa8(vue.getUint32(4))})`;
}
const h = (s: string) => motsGD(hexa(s));
const n = (v: number) => motsGD(v);
/** Une table en base 64, coupée en lignes. */
const b64 = (s: string) => '"' + s + '"';

/** Les constantes de humalis.gd : leur nom et leur valeur (vérifiées contre la copie TypeScript par les essais). */
export const CONSTANTES_MATHS_GD: [string, number][] = [
  ['_ME_DEUX64', 18446744073709551616],
  ['_ME_DEUX_M64', deuxPuissance(-64)],
  ['_ME_DEUX1023', deuxPuissance(1023)],
  ['_ME_DEUX_M1022', deuxPuissance(-1022)],
  ['_ME_PLUS_PETIT', 5e-324],
  ['_ME_INVPI', hexa('0x1.45f306dc9c883p+12')],
  ['_ME_PIH', hexa('-0x1.921fb54442d18p-13')],
  ['_ME_PIL', hexa('-0x1.1a62633145c07p-67')],
  ['_ME_PIL2', hexa('0x1.f1976b7ed8fbcp-123')],
  ['_ME_SIN_C3', hexa('0x1.55555553068fp-3')],
  ['_ME_COS_C4', hexa('0x1.55555553bfd3p-5')],
  ['_ME_EPS_SIN', hexa('0x1.dep-64')],
  ['_ME_EXP_S', hexa('0x1.71547652b82fep+12')],
  ['_ME_EXP_L2H', hexa('0x1.62e42ffp-13')],
  ['_ME_EXP_L2L', hexa('0x1.718432a1b0e26p-47')],
  ['_ME_EXP_C2', hexa('0x1.55555557e54ffp-3')],
  ['_ME_EXP_C3', hexa('0x1.55555553a12f4p-5')],
  ['_ME_EXP_EPS', hexa('0x1.27p-62')],
  ['_ME_EXP_MAX', hexa('0x1.62e42fefa39fp+9')],
  ['_ME_EXP_MIN', hexa('0x1.74910d52d3052p+9')],
  ['_ME_EXP_SOUS', hexa('-0x1.6232bdd7abcd2p+9')],
  ['_ME_LOG_P1', hexa('-0x1.ffffffffffffap-2')],
  ['_ME_LOG_P2', hexa('0x1.555555554f4d8p-2')],
  ['_ME_LOG_P3', hexa('-0x1.0000000537df6p-2')],
  ['_ME_LOG_P4', hexa('0x1.999a14758b084p-3')],
  ['_ME_LOG_P5', hexa('-0x1.55362255e0f63p-3')],
  ['_ME_LOG2_H', hexa('0x1.62e42fefa38p-1')],
  ['_ME_LOG2_L', hexa('0x1.ef35793c7673p-45')],
  ['_ME_LOG_ERR', hexa('0x1.b8p-69')],
  ['_ME_LT0', hexa('-0x1p-1')],
  ['_ME_LT1', hexa('0x1.5555555555555p-2')],
  ['_ME_LT2', hexa('-0x1.fffffffff7999p-3')],
  ['_ME_LT3', hexa('0x1.9999999a0bbcfp-3')],
  ['_ME_LT4', hexa('-0x1.5555b5558ae3p-3')],
  ['_ME_LT5', hexa('0x1.24915abb06a9p-3')],
  ['_ME_LOG_TINY_EPS', hexa('0x1.d1p-61')],
  ['_ME_ATAN_CH1', hexa('-0x1.555555555552bp-2')],
  ['_ME_ATAN_CH2', hexa('0x1.9999999069c2p-3')],
  ['_ME_ATAN_CH3', hexa('-0x1.248d2c8444ac6p-3')],
  ['_ME_ATAN_D0', hexa('-0x1.5555555555555p-2')],
  ['_ME_ATAN_D1', hexa('0x1.99999999998c1p-3')],
  ['_ME_ATAN_D2', hexa('-0x1.249249176aecp-3')],
  ['_ME_ATAN_D3', hexa('0x1.c711fd121ae8p-4')],
  ['_ME_ATAN_PETIT', hexa('0x1.b21c475e6362ap-8')],
  ['_ME_ATAN_GRAND', hexa('0x1.2ded8e34a9035p+7')],
  ['_ME_ATAN_ENORME', hexa('0x1.d02967c31cdb5p+53')],
  ['_ME_ATAN_PI256_H', hexa('0x1.921fb54442dp-7')],
  ['_ME_ATAN_PI256_L', hexa('0x1.8469898cc517p-55')],
  ['_ME_ATAN_E', hexa('0x4.8p-52')],
  ['_ME_ATAN_EPSP', hexa('0x1.6p-50')],
  ['_ME_ATAN_EPSM', hexa('0x1.6p-51')],
  ['_ME_ATAN_R_CH0', hexa('-0x1.5555555555555p-2')],
  ['_ME_ATAN_R_CL0', hexa('-0x1.5555555555555p-56')],
  ['_ME_ATAN_R_CH1', hexa('0x1.999999999999ap-3')],
  ['_ME_ATAN_R_CL1', hexa('-0x1.999999999bcb8p-57')],
  ['_ME_ATAN_R_CH2', hexa('-0x1.2492492492492p-3')],
  ['_ME_ATAN_R_CL2', hexa('-0x1.249242093c016p-57')],
  ['_ME_ATAN_R_D0', hexa('0x1.c71c71c71c71cp-4')],
  ['_ME_ATAN_R_D1', hexa('-0x1.745d1745d1265p-4')],
  ['_ME_ATAN_R_D2', hexa('0x1.3b13b115bcbc4p-4')],
  ['_ME_ATAN_R_D3', hexa('-0x1.1107c41ad3253p-4')],
  ['_ME_ATAN_R_PI0', hexa('0x1.921fb54442dp-7')],
  ['_ME_ATAN_R_PI1', hexa('0x1.8469898cc518p-55')],
  ['_ME_ATAN_R_PI2', hexa('-0x1.fc8f8cbb5bf8p-104')],
  ['_ME_PI_H', hexa('0x1.921fb54442d18p+1')],
  ['_ME_PI_L', hexa('0x1.1a62633145c07p-53')],
  ['_ME_PI2_H', hexa('0x1.921fb54442d18p+0')],
  ['_ME_PI2_L', hexa('0x1.1a62633145c07p-54')],
  ['_ME_PI4_H', hexa('0x1.921fb54442d18p-1')],
  ['_ME_PI_L2_2', hexa('-0x1.f1976b7ed8fbcp-110')],
  ['_ME_TROIS_PI4', 2.356194490192345],
  ['_ME_ASIN_EPS_GRAND', hexa('0x1.99p-52')],
  ['_ME_ASIN_EPS_PETIT', hexa('0x1.77p-52')],
  ['_ME_ASIN_TOUT_PETIT', hexa('0x1.7137449123ef6p-26')],
  ['_ME_ACOS_EPS_GRAND', hexa('0x1.8cp-52')],
  ['_ME_ACOS_EPS_PETIT', hexa('0x1.81p-52')],
  ['_ME_ACOS_EPS1', hexa('0x1.34p-79')],
  ['_ME_ACOS_C', hexa('-0x1.5555555555555p-3')],
  ['_ME_ACOS_RIEN', hexa('0x1.cb3b3869747f4p-55')],
  ['_ME_EPS_PRECIS', deuxPuissance(-97)],
  ['_ME_SPA0', hexa('-0x1.5555555555555p-3')],
  ['_ME_SPA1', hexa('0x1.1111111111111p-7')],
  ['_ME_SPA2', hexa('-0x1.a01a01a01a01ap-13')],
  ['_ME_SPA3', hexa('0x1.71de3a556c734p-19')],
  ['_ME_TPA0', hexa('0x1.5555555555555p-2')],
  ['_ME_TPA1', hexa('0x1.1111111111111p-3')],
  ['_ME_TPA2', hexa('0x1.ba1ba1ba1ba1cp-5')],
  ['_ME_TPA3', hexa('0x1.664f4882c10fap-6')],
  ['_ME_TPA4', hexa('0x1.226e355e6c23dp-7')],
  ['_ME_EPS_PETIT_ARG', deuxPuissance(-49)],
  ['_ME_LQ0', hexa('0x1.999999999999ap-3')],
  ['_ME_LQ1', hexa('-0x1.5555555555555p-3')],
  ['_ME_LQ2', hexa('0x1.2492492492492p-3')],
  ['_ME_LQ3', hexa('-0x1.0000000000000p-3')],
  ['_ME_LQ4', hexa('0x1.c71c71c71c71cp-4')],
  ['_ME_LQ5', hexa('-0x1.999999999999ap-4')],
  ['_ME_LQ6', hexa('0x1.745d1745d1746p-4')],
  ['_ME_TIERS_H', hexa('0x1.5555555555555p-2')],
  ['_ME_TIERS_L', hexa('0x1.5555555555555p-56')],
  ['_ME_LOG2_LL', hexa('0x1.f97b57a079a19p-103')],
  ['_ME_EXP_L2LL', hexa('0x1.9ff0342542fc3p-102')],
  ['_ME_EXPA_H6', hexa('0x1.a01a019eb7f31p-13')],
  ['_ME_EXPA_L6', hexa('-0x1.9091d845ecd36p-67')],
  ['_ME_EPS_LOGDD', deuxPuissance(-92)],
  ['_ME_EPS_EXPDD', deuxPuissance(-97)],
  ['_ME_DEUX_M102', deuxPuissance(-102)],
  ['_ME_DEUX_M1000', deuxPuissance(-1000)],
  ['_ME_DEUX1000', deuxPuissance(1000)],
  ['_ME_SIN_P0', hexa('-0x1.5555555555555p-3')],
  ['_ME_SIN_P1', hexa('-0x1.55554b00de7e8p-57')],
  ['_ME_SIN_P2', hexa('0x1.111111110848p-7')],
  // Les nombres décimaux de la copie TypeScript, par leurs bits.
  ['_ME_1_120', 0.008333333333333333],
  ['_ME_1_5040', 0.0001984126984126984],
  ['_ME_M1_6_H', -0.16666666666666666],
  ['_ME_M1_6_L', -9.25185853854297e-18],
  ['_ME_1_24', 0.041666666666666664],
  ['_ME_1_720', 0.001388888888888889],
  ['_ME_DEUX_M52', 2.220446049250313e-16],
  ['_ME_DEUX_M53', 1.1102230246251565e-16],
  ['_ME_DEUX_M100', 7.888609052210118e-31],
  ['_ME_DEUX_M105', 2.465190328815662e-32],
  ['_ME_E115', 2.4e-35],
  ['_ME_E32', 1e-32],
  ['_ME_E31', 1e-31],
  ['_ME_2E32', 2e-32],
  ['_ME_12E33', 1.2e-32],
  ['_ME_MARGE', 1.0000001],
  ['_ME_LN2', 0.6931471805599453],
  ['_ME_DEUX_M26', 1.4901161193847656e-8],
  ['_ME_DEUX_M27', 7.450580596923828e-9],
  ['_ME_DEUX_M16', 1.52587890625e-5],
  ['_ME_DEUX_M15', 3.0517578125e-5],
  ['_ME_DEUX_M54', 5.551115123125783e-17],
  ['_ME_LOG_BAS', 0.998046875],
  ['_ME_LOG_HAUT', 1.001953125],
  ['_ME_E150', 1e150],
  ['_ME_EM150', 1e-150],
  ['_ME_DEUX_M970', 2.2250738585072014e-308 * 4503599627370496],
  ['_ME_DEUX104', 4503599627370496 * 4503599627370496],
];

const constantes = CONSTANTES_MATHS_GD.map(([nom, v]) => `static var ${nom} := ${n(v)}`).join('\n');

/**
 * Les lignes GDScript du reste exact a·b − p (méthode de Dekker, comme _me_reste_produit), écrites sur place pour
 * éviter un appel de fonction, coûteux en GDScript : `sortie` reçoit le reste ; `n` rend les noms uniques.
 */
function dk(a: string, b: string, p: string, sortie: string, n: number, tab = '\t'): string {
  return [
    `var _ta${n} := _ME_SCINDE * ${a}`,
    `var _ah${n} := _ta${n} - (_ta${n} - ${a})`,
    `var _al${n} := ${a} - _ah${n}`,
    `var _tb${n} := _ME_SCINDE * ${b}`,
    `var _bh${n} := _tb${n} - (_tb${n} - ${b})`,
    `var _bl${n} := ${b} - _bh${n}`,
    `var ${sortie} := ((_ah${n} * _bh${n} - ${p}) + _ah${n} * _bl${n} + _al${n} * _bh${n}) + _al${n} * _bl${n}`,
  ].map((l, i) => (i === 0 ? '' : tab) + l).join('\n');
}

/** Les lignes GDScript qui coupent `a` en deux moitiés (Veltkamp) : `${a}_h`, `${a}_b` (un nom simple). */
function coupe(a: string, tab = '\t'): string {
  return [`var _tc_${a} := _ME_SCINDE * ${a}`, `var ${a}_h := _tc_${a} - (_tc_${a} - ${a})`, `var ${a}_b := ${a} - ${a}_h`].map((l, i) => (i === 0 ? '' : tab) + l).join('\n');
}
/** Le reste exact a·b − p quand `a` est déjà coupé (coupe) : les mêmes opérations que _me_reste_produit. */
function dkc(a: string, b: string, p: string, sortie: string, n: number, tab = '\t'): string {
  return [
    `var _tb${n} := _ME_SCINDE * ${b}`,
    `var _bh${n} := _tb${n} - (_tb${n} - ${b})`,
    `var _bl${n} := ${b} - _bh${n}`,
    `var ${sortie} := ((${a}_h * _bh${n} - ${p}) + ${a}_h * _bl${n} + ${a}_b * _bh${n}) + ${a}_b * _bl${n}`,
  ].map((l, i) => (i === 0 ? '' : tab) + l).join('\n');
}

/** La réduction commune du sinus et du cosinus rapides (sin.c, cos.c), et la lecture des tables. */
const REDUCTION_GD = (n: number) => String.raw`	var k := _ME_INVPI * ax + _ME_MAGIQUE - _ME_MAGIQUE
	var ph := k * _ME_PIH
	${dk('k', '_ME_PIH', 'ph', 'pr', n)}
	var rh := (ax + ph) + pr
	var r := rh + k * _ME_PIL
	var r2 := r * r
	var ki := int(k)
	_me_rimpair = (ki >> 14) & 1
	var i1 := 4 * ((ki >> 7) & 0x7F)
	var i2 := 4 * (ki & 0x7F)
	var s1 := _me_U1[i1]
	var s1b := _me_U1[i1 + 1]
	var c1 := _me_U1[i1 + 2]
	var c1b := _me_U1[i1 + 3]
	var s2 := _me_U2[i2]
	var s2b := _me_U2[i2 + 1]
	var c2 := _me_U2[i2 + 2]
	var c2b := _me_U2[i2 + 3]
	var sh := r * (1.0 - _ME_SIN_C3 * r2)
	var ch := r2 * (-0.5 + _ME_COS_C4 * r2)`;

/** Le morceau de humalis.gd : les fonctions arrondies exactement (sinus_js, cosinus_js…). */
export const MATHS_EXACTES_GD = String.raw`
# ─── Les fonctions mathématiques arrondies exactement ────────────────────
#
# sinus, cosinus, tangente, arc sinus, arc cosinus, arc tangente, atan2, exponentielle, logarithme et puissance rendent
# la valeur mathématique exacte, arrondie au plus près (à égalité, vers le pair) : les mêmes bits que sur toutes les cibles de
# Humalis, quelle que soit la bibliothèque du système. Trois étages (méthode de Ziv) : le chemin rapide de CORE-MATH,
# un chemin précis en double-double, puis un chemin lent en entiers de taille quelconque, dont la précision double
# tant que l'arrondi n'est pas sûr. Portage opération par opération de la copie de référence en TypeScript de Humalis
# (src/cibles/commun/maths-exactes.ts), où sont expliqués les algorithmes et leurs bornes d'erreur. Sans opération
# fusionnée : le terme d'erreur exact d'un produit par la méthode de Dekker.
#
# Les chemins rapides, leurs polynômes, leurs bornes et leurs tables viennent de CORE-MATH
# (https://core-math.gitlabpages.inria.fr/). Avis de droits d'auteur des fichiers repris, tels quels :
#   sin.c : Copyright (c) 2026 Paul Zimmermann and Alexei Sibidanov
#   cos.c : Copyright (c) 2026 Paul Zimmermann
#   exp.c : Copyright (c) 2022-2026 Alexei Sibidanov <sibid@uvic.ca>.
#   log.c : Copyright (c) 2022-2026 INRIA and CERN.
#   atan.c : Copyright (c) 2023-2026 Alexei Sibidanov <sibid@uvic.ca>.
#   asin.c : Copyright (c) 2022-2026 Alexei Sibidanov <sibid@uvic.ca>.
#   acos.c : Copyright (c) 2024-2025 Alexei Sibidanov.
# Licence (MIT) :
#   Permission is hereby granted, free of charge, to any person obtaining a copy
#   of this software and associated documentation files (the "Software"), to deal
#   in the Software without restriction, including without limitation the rights
#   to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
#   copies of the Software, and to permit persons to whom the Software is
#   furnished to do so, subject to the following conditions:
#   The above copyright notice and this permission notice shall be included in all
#   copies or substantial portions of the Software.
#   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
#   IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
#   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
#   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
#   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
#   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
#   SOFTWARE.

## Huit octets pour lire et écrire les bits d'un nombre (petit-boutiste : le mot haut est aux octets 4 à 7).
static var _me_o8 := PackedByteArray([0, 0, 0, 0, 0, 0, 0, 0])
## Le second résultat des opérations exactes (la partie basse).
static var _me_bas := 0.0

## Le nombre fait de deux mots de 32 bits (haut, bas).
static func _me_mots(haut: int, bas: int) -> float:
	_me_o8.encode_u32(4, haut & 0xFFFFFFFF)
	_me_o8.encode_u32(0, bas & 0xFFFFFFFF)
	return _me_o8.decode_double(0)

## Le mot haut d'un nombre (entier de 32 bits sans signe).
static func _me_haut(x: float) -> int:
	_me_o8.encode_double(0, x)
	return _me_o8.decode_u32(4)

## Vrai si le bit de signe de x vaut 1 (−0 compris).
static func _me_negatif(x: float) -> bool:
	return _me_haut(x) >= 0x80000000

## 2^n, exactement, pour −1074 ≤ n ≤ 1023 (lu dans une table faite au chargement).
static func _me_deux(n: int) -> float:
	return _me_P2[n + 1074]

static func _me_deux_calcule(n: int) -> float:
	if n < -1022:
		return _me_deux_calcule(n + 64) * _me_mots(0x3BF00000, 0)
	_me_o8.encode_u32(0, 0)
	_me_o8.encode_u32(4, (n + 1023) << 20)
	return _me_o8.decode_double(0)

static func _me_table_deux() -> PackedFloat64Array:
	var t := PackedFloat64Array()
	t.resize(2098)
	for n in range(-1074, 1024):
		t[n + 1074] = _me_deux_calcule(n)
	return t

static var _me_P2 := _me_table_deux()

## x · 2^n, exactement quand le résultat est représentable.
static func _me_fois2(x: float, n: int) -> float:
	if n > 1023:
		return x * _ME_DEUX1023 * _me_deux(n - 1023)
	if n < -1022:
		return x * _ME_DEUX_M1022 * _me_deux(n + 1022)
	return x * _me_deux(n)

## Le plancher de log2 |x|, pour x fini et non nul.
static func _me_exposant(x: float) -> int:
	var eb := (_me_haut(x) >> 20) & 0x7FF
	if eb != 0:
		return eb - 1023
	return _me_exposant(x * _ME_DEUX64) - 64

static func _me_table(texte: String) -> PackedFloat64Array:
	return Marshalls.base64_to_raw(texte).to_float64_array()

static var _ME_MAGIQUE := float(6755399441055744)
static var _ME_SCINDE := float(134217729)
static var _ME_DEUX53 := float(9007199254740992)
static var _ME_DEUX52 := float(4503599627370496)
static var _ME_RACINE2_52 := float(6369051672525773)
static var _ME_DEUX31 := float(2147483648)
## −0 (le littéral -0.0 de GDScript perd son signe).
static var _ME_MOINS_ZERO := _me_mots(0x80000000, 0)

${constantes}

static var _me_EXPA_H := PackedFloat64Array([1.0, 0.5, ${h('0x1.5555555555555p-3')}, ${h('0x1.5555555555555p-5')}, ${h('0x1.1111111111111p-7')}, ${h('0x1.6c16c16da6973p-10')}])
static var _me_EXPA_L := PackedFloat64Array([0.0, ${h('0x1.712f72ecec2cfp-99')}, ${h('0x1.5555555554d07p-57')}, ${h('0x1.55194d28275dap-59')}, ${h('0x1.12faa0e1c0f7bp-63')}, ${h('-0x1.4ba45ab25d2a3p-64')}])
static var _me_U1 := _me_table(${b64(T.SC_U1)})
static var _me_U2 := _me_table(${b64(T.SC_U2)})
static var _me_T0 := _me_table(${b64(T.EXP_T0)})
static var _me_T1 := _me_table(${b64(T.EXP_T1)})
static var _me_INV := _me_table(${b64(T.LOG_INVERSE)})
static var _me_LOGINV := _me_table(${b64(T.LOG_LOG_INV)})
static var _me_A := _me_table(${b64(T.ATAN_A)})
static var _me_CA := _me_table(${b64(T.ATAN_C)})
static var _me_CC := _me_table(${b64(T.ASIN_CC)})

## L'entier le plus proche, à égalité vers le pair, pour |v| < 2^51.
static func _me_arrondi_pair(v: float) -> float:
	return v + _ME_MAGIQUE - _ME_MAGIQUE

# ─── Les opérations exactes ─────────────────────────────────────────────

## a·b − p exactement, pour p = a·b arrondi (méthode de Dekker).
static func _me_reste_produit(a: float, b: float, p: float) -> float:
	var t := _ME_SCINDE * a
	var ah := t - (t - a)
	var al := a - ah
	t = _ME_SCINDE * b
	var bh := t - (t - b)
	var bl := b - bh
	return ((ah * bh - p) + ah * bl + al * bh) + al * bl

## a + b = s + _me_bas exactement, quand |a| ≥ |b|.
static func _me_somme_rapide(a: float, b: float) -> float:
	var s := a + b
	_me_bas = b - (s - a)
	return s

## a + b = s + _me_bas exactement.
static func _me_somme_exacte(a: float, b: float) -> float:
	var s := a + b
	var bb := s - a
	_me_bas = (a - (s - bb)) + (b - bb)
	return s

static func _me_somme_dd(xh: float, xl: float, yh: float, yl: float) -> float:
	var s := _me_somme_rapide(xh, yh)
	_me_bas = (xl + yl) + _me_bas
	return s

static func _me_produit_dd(xh: float, xl: float, ch: float, cl: float) -> float:
	var p := xh * ch
	_me_bas = (xh * cl + xl * ch) + _me_reste_produit(xh, ch, p)
	return p

static func _me_produit_dd_renorme(xh: float, xl: float, ch: float, cl: float) -> float:
	var ahlh := ch * xl
	var alhh := cl * xh
	var ahhh := ch * xh
	var ahhl := _me_reste_produit(ch, xh, ahhh)
	ahhl += alhh + ahlh
	return _me_somme_rapide(ahhh, ahhl)

static func _me_somme_dd_atan(xh: float, xl: float, ch: float, cl: float) -> float:
	var s := xh + ch
	var d := s - xh
	_me_bas = ((ch - d) + (xh + (d - s))) + (xl + cl)
	return s

static func _me_quotient_dd(ah: float, al: float, bh: float, bl: float) -> float:
	var q := ah / bh
	var p := q * bh
	var rst := ((ah - p) - _me_reste_produit(q, bh, p) + al) - q * bl
	_me_bas = rst / bh
	return q

static func _me_racine_dd(hh: float, l: float) -> float:
	var r := sqrt(hh)
	var p := r * r
	_me_bas = (((hh - p) - _me_reste_produit(r, r, p)) + l) * (0.5 / r)
	return r

## L'arrondi de h + l à eps près, ou NAN s'il n'est pas sûr.
static func _me_arrondi_teste(hh: float, l: float, eps: float) -> float:
	var lb := hh + (l - eps)
	var ub := hh + (l + eps)
	return lb if lb == ub else NAN

# ─── Le chemin lent : des entiers en membres de 24 bits ──────────────────

static func _g_norm(a: PackedInt64Array) -> PackedInt64Array:
	var k := a.size()
	while k > 0 and a[k - 1] == 0:
		k -= 1
	a.resize(k)
	return a

static func _g_depuis(v: int) -> PackedInt64Array:
	var r := PackedInt64Array()
	while v > 0:
		r.push_back(v & 0xFFFFFF)
		v >>= 24
	return r

static func _g_nombre(a: PackedInt64Array) -> float:
	var v := 0.0
	for i in range(a.size() - 1, -1, -1):
		v = v * 16777216.0 + float(a[i])
	return v

static func _g_longueur(a: PackedInt64Array) -> int:
	if a.is_empty():
		return 0
	var t := a[a.size() - 1]
	var b := 0
	while t > 0:
		b += 1
		t >>= 1
	return (a.size() - 1) * 24 + b

static func _g_comparer(a: PackedInt64Array, b: PackedInt64Array) -> int:
	if a.size() != b.size():
		return -1 if a.size() < b.size() else 1
	for i in range(a.size() - 1, -1, -1):
		if a[i] != b[i]:
			return -1 if a[i] < b[i] else 1
	return 0

static func _g_ajouter(a: PackedInt64Array, b: PackedInt64Array) -> PackedInt64Array:
	var k := maxi(a.size(), b.size())
	var r := PackedInt64Array()
	r.resize(k)
	var retenue := 0
	for i in k:
		var t := (a[i] if i < a.size() else 0) + (b[i] if i < b.size() else 0) + retenue
		retenue = t >> 24
		r[i] = t & 0xFFFFFF
	if retenue != 0:
		r.push_back(retenue)
	return r

static func _g_soustraire(a: PackedInt64Array, b: PackedInt64Array) -> PackedInt64Array:
	var r := PackedInt64Array()
	r.resize(a.size())
	var emprunt := 0
	for i in a.size():
		var t := a[i] - (b[i] if i < b.size() else 0) - emprunt
		emprunt = 1 if t < 0 else 0
		if emprunt == 1:
			t += 16777216
		r[i] = t
	return _g_norm(r)

## |a − b| ; _g_inverse dit si a < b.
static var _g_inverse := false
static func _g_ecart(a: PackedInt64Array, b: PackedInt64Array) -> PackedInt64Array:
	if _g_comparer(a, b) >= 0:
		_g_inverse = false
		return _g_soustraire(a, b)
	_g_inverse = true
	return _g_soustraire(b, a)

static func _g_gauche(a: PackedInt64Array, k: int) -> PackedInt64Array:
	if a.is_empty():
		return PackedInt64Array()
	@warning_ignore("integer_division")
	var membres := k / 24
	var b := k - membres * 24
	var r := PackedInt64Array()
	r.resize(membres)
	var retenue := 0
	for i in a.size():
		var t := (a[i] << b) + retenue
		retenue = t >> 24
		r.push_back(t & 0xFFFFFF)
	if retenue != 0:
		r.push_back(retenue)
	return r

static func _g_droite(a: PackedInt64Array, k: int) -> PackedInt64Array:
	@warning_ignore("integer_division")
	var membres := k / 24
	if membres >= a.size():
		return PackedInt64Array()
	var b := k - membres * 24
	var r := PackedInt64Array()
	r.resize(a.size() - membres)
	for i in range(membres, a.size()):
		var haut := a[i + 1] if i + 1 < a.size() else 0
		r[i - membres] = (a[i] >> b) | ((haut << (24 - b)) & 0xFFFFFF)
	return _g_norm(r)

static func _g_multiplier(a: PackedInt64Array, b: PackedInt64Array) -> PackedInt64Array:
	if a.is_empty() or b.is_empty():
		return PackedInt64Array()
	var r := PackedInt64Array()
	r.resize(a.size() + b.size())
	var nb := b.size()
	for i in a.size():
		var ai := a[i]
		if ai == 0:
			continue
		var retenue := 0
		for j in nb:
			var t := r[i + j] + ai * b[j] + retenue
			retenue = t >> 24
			r[i + j] = t & 0xFFFFFF
		r[i + nb] = retenue
	return _g_norm(r)

static func _g_fois_petit(a: PackedInt64Array, k: int) -> PackedInt64Array:
	if k == 0:
		return PackedInt64Array()
	var r := PackedInt64Array()
	r.resize(a.size())
	var retenue := 0
	for i in a.size():
		var t := a[i] * k + retenue
		retenue = t >> 24
		r[i] = t & 0xFFFFFF
	if retenue != 0:
		r.push_back(retenue)
	return r

static func _g_diviser_petit(a: PackedInt64Array, k: int) -> PackedInt64Array:
	var r := PackedInt64Array()
	r.resize(a.size())
	var rst := 0
	for i in range(a.size() - 1, -1, -1):
		var t := (rst << 24) + a[i]
		@warning_ignore("integer_division")
		var q := t / k
		r[i] = q
		rst = t - q * k
	return _g_norm(r)

## Le plancher de a / b, b > 0 (Knuth, algorithme D).
static func _g_diviser(a: PackedInt64Array, b: PackedInt64Array) -> PackedInt64Array:
	if _g_comparer(a, b) < 0:
		return PackedInt64Array()
	if b.size() == 1:
		return _g_diviser_petit(a, b[0])
	var s := 24 - (_g_longueur(b) - (b.size() - 1) * 24)
	var v := _g_gauche(b, s)
	var u := _g_gauche(a, s)
	var nv := v.size()
	while u.size() < a.size() + 1:
		u.push_back(0)
	var m := u.size() - nv - 1
	var q := PackedInt64Array()
	q.resize(m + 1)
	var vh := v[nv - 1]
	var vn := v[nv - 2]
	for j in range(m, -1, -1):
		var num := (u[j + nv] << 24) + u[j + nv - 1]
		@warning_ignore("integer_division")
		var qc := num / vh
		var rc := num - qc * vh
		while qc >= 16777216 or qc * vn > (rc << 24) + u[j + nv - 2]:
			qc -= 1
			rc += vh
			if rc >= 16777216:
				break
		var emprunt := 0
		var retenue := 0
		for i in nv:
			var p := qc * v[i] + retenue
			retenue = p >> 24
			var t := u[i + j] - (p & 0xFFFFFF) - emprunt
			emprunt = 1 if t < 0 else 0
			if emprunt == 1:
				t += 16777216
			u[i + j] = t
		var t2 := u[j + nv] - retenue - emprunt
		if t2 < 0:
			u[j + nv] = t2 + 16777216
			qc -= 1
			var r := 0
			for i in nv:
				var w := u[i + j] + v[i] + r
				r = 1 if w >= 16777216 else 0
				if r == 1:
					w -= 16777216
				u[i + j] = w
			u[j + nv] = (u[j + nv] + r) & 0xFFFFFF
		else:
			u[j + nv] = t2
		q[j] = qc
	return _g_norm(q)

## Le plancher de √a.
static func _g_racine(a: PackedInt64Array) -> PackedInt64Array:
	var L := _g_longueur(a)
	if L == 0:
		return PackedInt64Array()
	@warning_ignore("integer_division")
	var d := 2 * ((L - 52) / 2) if L > 52 else 0
	var haut := _g_nombre(_g_droite(a, d))
	@warning_ignore("integer_division")
	var x := _g_gauche(_g_depuis(int(floorf(sqrt(haut))) + 2), d / 2)
	while true:
		var y := _g_droite(_g_ajouter(x, _g_diviser(a, x)), 1)
		if _g_comparer(y, x) >= 0:
			return x
		x = y
	return x

static func _g_bit(a: PackedInt64Array, i: int) -> bool:
	@warning_ignore("integer_division")
	var m := i / 24
	if m >= a.size():
		return false
	return ((a[m] >> (i - m * 24)) & 1) == 1

static func _g_bits_sous(a: PackedInt64Array, i: int) -> bool:
	@warning_ignore("integer_division")
	var m := i / 24
	for k in mini(m, a.size()):
		if a[k] != 0:
			return true
	if m >= a.size():
		return false
	var b := i - m * 24
	return (a[m] & ((1 << b) - 1)) != 0

static func _g_hexa(texte: String) -> PackedInt64Array:
	var r := PackedInt64Array()
	var fin := texte.length()
	while fin > 0:
		var debut := maxi(0, fin - 6)
		r.push_back(texte.substr(debut, fin - debut).hex_to_int())
		fin -= 6
	return _g_norm(r)

static var _g_PI := _g_hexa("${T.PI_BITS}")
static var _g_LN2 := _g_hexa("${T.LN2_BITS}")
const _G_BITS := ${T.BITS_CONSTANTES}

static func _g_un(S: int) -> PackedInt64Array:
	return _g_gauche(PackedInt64Array([1]), S)

static func _g_pi(S: int) -> PackedInt64Array:
	return _g_droite(_g_PI, _G_BITS - S)

static func _g_ln2(S: int) -> PackedInt64Array:
	return _g_droite(_g_LN2, _G_BITS - S)

static func _g_mul(a: PackedInt64Array, b: PackedInt64Array, S: int) -> PackedInt64Array:
	return _g_droite(_g_multiplier(a, b), S)

static func _g_div(a: PackedInt64Array, b: PackedInt64Array, S: int) -> PackedInt64Array:
	return _g_diviser(_g_gauche(a, S), b)

## N · 2^−S (N ≥ 0) arrondi au plus près, à égalité vers le pair.
static func _g_arrondi(N: PackedInt64Array, S: int) -> float:
	var L := _g_longueur(N)
	if L == 0:
		return 0.0
	var e2 := L - 1 - S
	if e2 > 1023:
		return INF
	var u := maxi(e2 - 52, -1074)
	var decalage := S + u
	var q := 0.0
	if decalage <= 0:
		q = _g_nombre(_g_gauche(N, -decalage))
	else:
		q = _g_nombre(_g_droite(N, decalage))
		if _g_bit(N, decalage - 1) and (_g_bits_sous(N, decalage - 1) or fmod(q, 2.0) == 1.0):
			q += 1.0
	if q == _ME_DEUX53:
		q = _ME_DEUX52
		u += 1
		if u + 52 > 1023:
			return INF
	return q * _me_deux(u)

## |x| = _g_m · 2^_g_e (m entier de 53 bits au plus).
static var _g_m := 0.0
static var _g_e := 0
static func _g_decomposer(x: float) -> void:
	var ex := _me_exposant(x)
	_g_e = maxi(ex - 52, -1074)
	_g_m = _me_fois2(absf(x), -_g_e)

static func _g_a_echelle(m: float, ex: int, S: int) -> PackedInt64Array:
	var d := ex + S
	return _g_gauche(_g_depuis(int(m)), d) if d >= 0 else _g_droite(_g_depuis(int(m)), -d)

## Un calcul du chemin lent : |valeur| ∈ [N − E, N + E] · 2^−S.
static var _g_N := PackedInt64Array()
static var _g_S := 0
static var _g_E := PackedInt64Array()
static var _g_neg := false

static func _g_resultat(N: PackedInt64Array, S: int, E: PackedInt64Array, negatif: bool) -> void:
	_g_N = N
	_g_S = S
	_g_E = E
	_g_neg = negatif

static func _g_arrondi_sur() -> float:
	if _g_comparer(_g_N, _g_E) <= 0:
		return NAN
	var b := _g_arrondi(_g_soustraire(_g_N, _g_E), _g_S)
	var hh := _g_arrondi(_g_ajouter(_g_N, _g_E), _g_S)
	if b != hh:
		return NAN
	return -b if _g_neg else b

## sin r et cos r (0 ≤ r ≤ 1) à l'échelle S : _g_s, _g_c, et leur erreur _g_es.
static var _g_s := PackedInt64Array()
static var _g_c := PackedInt64Array()
static var _g_es := 0
static func _g_sin_cos(R: PackedInt64Array, S: int) -> void:
	var R2 := _g_mul(R, R, S)
	var terme := R
	var s := R
	var n1 := 0
	var k := 1
	while not terme.is_empty():
		terme = _g_diviser_petit(_g_mul(terme, R2, S), 2 * k * (2 * k + 1))
		s = _g_soustraire(s, terme) if k % 2 == 1 else _g_ajouter(s, terme)
		n1 += 1
		k += 1
	terme = _g_un(S)
	var c := _g_un(S)
	var n2 := 0
	k = 1
	while not terme.is_empty():
		terme = _g_diviser_petit(_g_mul(terme, R2, S), (2 * k - 1) * (2 * k))
		c = _g_soustraire(c, terme) if k % 2 == 1 else _g_ajouter(c, terme)
		n2 += 1
		k += 1
	_g_s = s
	_g_c = c
	_g_es = 3 * maxi(n1, n2) + 6

## atan t (0 ≤ t ≤ 1) à l'échelle S : _g_av et son erreur _g_ae (et celle de t : Et).
static var _g_av := PackedInt64Array()
static var _g_ae := 0
static func _g_atan_reduit(T: PackedInt64Array, S: int, Et: int) -> void:
	var E := float(Et)
	var UN := _g_un(S)
	for i in 3:
		var r := _g_racine(_g_gauche(_g_ajouter(UN, _g_mul(T, T, S)), S))
		T = _g_div(T, _g_ajouter(UN, r), S)
		E = E / 2.0 + 3.0
	var T2 := _g_mul(T, T, S)
	var terme := T
	var sm := T
	var n1 := 0
	var k := 1
	while not terme.is_empty():
		terme = _g_mul(terme, T2, S)
		var t := _g_diviser_petit(terme, 2 * k + 1)
		sm = _g_soustraire(sm, t) if k % 2 == 1 else _g_ajouter(sm, t)
		n1 += 1
		k += 1
	_g_av = _g_fois_petit(sm, 8)
	_g_ae = 8 * (int(ceilf(E)) + 2 * n1 + 4)

## a ± b (signes : vrai = négatif) ; _g_inverse rend le signe du résultat.
static func _g_signe(a: PackedInt64Array, na: bool, b: PackedInt64Array, nb: bool) -> PackedInt64Array:
	if na == nb:
		_g_inverse = na
		return _g_ajouter(a, b)
	var d := _g_ecart(a, b)
	_g_inverse = nb if _g_inverse else na
	return d

## Le chemin lent, à une précision P (plus une garde) ; x et y : comme dans la copie TypeScript (atan2 : x est
## l'ordonnée, y l'abscisse).
static func _g_calculer(f: String, x: float, y: float, P: int) -> void:
	match f:
		"exp":
			var S := P + 64
			var T := S + 24
			_g_decomposer(x)
			var X := _g_a_echelle(_g_m, _g_e, T)
			if x < 0.0:
				X = _g_ajouter(X, PackedInt64Array([1]))
			_g_exp(X, x < 0.0, T, S)
		"log":
			var S := P + 128
			var v := _g_log(x, S)
			_g_resultat(v, S, _g_depuis(_g_le), _g_inverse)
		"pow":
			var S := P + 64
			var T := S + 24
			_g_decomposer(y)
			var my := _g_m
			var ey := _g_e
			var ly := _g_longueur(_g_depuis(int(my)))
			var SL := maxi(T + ey + ly + 16, 96)
			var Lv := _g_log(x, SL)
			var l_negatif := _g_inverse
			var d := SL - ey - T
			var Z := _g_droite(_g_multiplier(_g_depuis(int(my)), Lv), d)
			_g_exp(Z, l_negatif != (y < 0.0), T, S)
		"sin", "cos", "tan":
			_g_decomposer(x)
			var ex := _me_exposant(x)
			var S := P + 128 + maxi(0, -ex)
			var W := S + maxi(0, ex + 2) + 24
			var P2 := _g_droite(_g_pi(W), 1)
			var XW := _g_a_echelle(_g_m, _g_e, W)
			var q := _g_diviser(_g_ajouter(_g_gauche(XW, 1), P2), _g_gauche(P2, 1))
			var Rw := _g_ecart(XW, _g_multiplier(q, P2))
			var r_negatif := _g_inverse
			var R := _g_droite(Rw, W - S)
			_g_sin_cos(R, S)
			var s := _g_s
			var c := _g_c
			var E := _g_es + 2
			var quadrant := (q[0] if q.size() > 0 else 0) % 4
			var sin_v: PackedInt64Array = [s, c, s, c][quadrant]
			var sin_n: bool = [r_negatif, false, not r_negatif, true][quadrant]
			var cos_v: PackedInt64Array = [c, s, c, s][quadrant]
			var cos_n: bool = [false, not r_negatif, true, r_negatif][quadrant]
			if f == "sin":
				_g_resultat(sin_v, S, _g_depuis(E), sin_n != (x < 0.0))
			elif f == "cos":
				_g_resultat(cos_v, S, _g_depuis(E), cos_n)
			else:
				var t := _g_div(sin_v, cos_v, S)
				if _g_comparer(cos_v, _g_depuis(E)) <= 0:
					_g_resultat(PackedInt64Array([1]), S, PackedInt64Array([2]), false)
					return
				var Et := _g_ajouter(_g_diviser(_g_ajouter(_g_gauche(_g_depuis(E), S), _g_fois_petit(t, E)), _g_soustraire(cos_v, _g_depuis(E))), PackedInt64Array([2]))
				_g_resultat(t, S, Et, (sin_n != cos_n) != (x < 0.0))
		"atan":
			_g_decomposer(x)
			var ex := _me_exposant(x)
			if ex < 0:
				var S := P + 64 + maxi(0, -ex)
				_g_atan_reduit(_g_a_echelle(_g_m, _g_e, S), S, 0)
				_g_resultat(_g_av, S, _g_depuis(_g_ae), x < 0.0)
			else:
				var S := P + 64
				_g_atan_reduit(_g_diviser(_g_un(2 * S), _g_a_echelle(_g_m, _g_e, S)), S, 1)
				_g_resultat(_g_soustraire(_g_droite(_g_pi(S), 1), _g_av), S, _g_depuis(_g_ae + 2), x < 0.0)
		"asin", "acos":
			_g_decomposer(x)
			var ex := _me_exposant(x)
			var S := P + 64 + maxi(0, -ex)
			var Ax := _g_a_echelle(_g_m, _g_e, S)
			var A2 := _g_multiplier(Ax, Ax)
			var C := _g_racine(_g_soustraire(_g_un(2 * S), A2))
			var demi_pi := _g_droite(_g_pi(S), 1)
			var pres := _g_comparer(_g_gauche(A2, 1), _g_un(2 * S)) <= 0
			if pres:
				_g_atan_reduit(_g_div(Ax, C, S), S, 3)
			else:
				_g_atan_reduit(_g_div(C, Ax, S), S, 3)
			if f == "asin":
				if pres:
					_g_resultat(_g_av, S, _g_depuis(_g_ae), x < 0.0)
				else:
					_g_resultat(_g_soustraire(demi_pi, _g_av), S, _g_depuis(_g_ae + 2), x < 0.0)
			else:
				var acos_abs := _g_soustraire(demi_pi, _g_av) if pres else _g_av
				if x < 0.0:
					_g_resultat(_g_soustraire(_g_pi(S), acos_abs), S, _g_depuis(_g_ae + 6), false)
				else:
					_g_resultat(acos_abs, S, _g_depuis(_g_ae + 2), false)
		"atan2":
			_g_decomposer(x)
			var my := _g_m
			var ey := _g_e
			_g_decomposer(y)
			var mx := _g_m
			var exx := _g_e
			var petit := absf(x) <= absf(y)
			var nm := my if petit else mx
			var ne := ey if petit else exx
			var dm := mx if petit else my
			var de := exx if petit else ey
			var log_rapport := _g_longueur(_g_depuis(int(nm))) + ne - (_g_longueur(_g_depuis(int(dm))) + de)
			var S := P + 64 + (maxi(0, -log_rapport) if y > 0.0 else 0)
			var d := ne - de + S
			var T := _g_diviser(_g_gauche(_g_depuis(int(nm)), d), _g_depuis(int(dm))) if d >= 0 else _g_diviser(_g_depuis(int(nm)), _g_gauche(_g_depuis(int(dm)), -d))
			_g_atan_reduit(T, S, 1)
			var a := _g_av if petit else _g_soustraire(_g_droite(_g_pi(S), 1), _g_av)
			var v := a if y > 0.0 else _g_soustraire(_g_pi(S), a)
			_g_resultat(v, S, _g_depuis(_g_ae + 6), x < 0.0)

## log x (x > 0) à l'échelle S : rend |v| ; _g_inverse dit son signe, _g_le borne son erreur (en unités).
static var _g_le := 0
static func _g_log(x: float, S: int) -> PackedInt64Array:
	_g_decomposer(x)
	var m := _g_m
	var e1 := _g_e
	var L := _g_longueur(_g_depuis(int(m)))
	var E2 := e1 + L - 1
	var U := _g_a_echelle(m, -(L - 1), S)
	if _g_comparer(_g_multiplier(U, U), _g_un(2 * S + 1)) > 0:
		U = _g_droite(U, 1)
		E2 += 1
	var UN := _g_un(S)
	var D := _g_ecart(U, UN)
	var t_negatif := _g_inverse
	var T := _g_div(D, _g_ajouter(U, UN), S)
	var T2 := _g_mul(T, T, S)
	var terme := T
	var sm := T
	var n1 := 0
	var k := 1
	while not terme.is_empty():
		terme = _g_mul(terme, T2, S)
		sm = _g_ajouter(sm, _g_diviser_petit(terme, 2 * k + 1))
		n1 += 1
		k += 1
	var v := _g_signe(_g_fois_petit(sm, 2), t_negatif, _g_fois_petit(_g_ln2(S), absi(E2)), E2 < 0)
	_g_le = 4 * n1 + 3 * absi(E2) + 12
	return v

## exp z, pour z = ±Z/2^T (à 2 unités près, T ≥ S + 24) : le résultat du chemin lent (N · 2^(k − S)).
static func _g_exp(Z: PackedInt64Array, z_negatif: bool, T: int, S: int) -> void:
	var L := _g_longueur(Z)
	var d := maxi(0, L - 53)
	var zd := _me_fois2(_g_nombre(_g_droite(Z, d)), d - T)
	var k := int(floorf((-zd if z_negatif else zd) / _ME_LN2 + 0.5))
	var R := _g_signe(Z, z_negatif, _g_fois_petit(_g_ln2(T), absi(k)), k > 0)
	var r_negatif := _g_inverse
	R = _g_droite(R, T - S)
	var terme := _g_un(S)
	var sm := _g_un(S)
	var n1 := 0
	var i := 1
	while not terme.is_empty():
		terme = _g_diviser_petit(_g_mul(terme, R, S), i)
		sm = _g_soustraire(sm, terme) if r_negatif and i % 2 == 1 else _g_ajouter(sm, terme)
		n1 += 1
		i += 1
	_g_resultat(sm, S - k, _g_depuis(2 * n1 + 8), false)

## La boucle de Ziv : 160 bits, puis deux fois plus tant que l'arrondi n'est pas sûr.
static func _me_ziv(f: String, x: float, y: float) -> float:
	var P := 160
	while true:
		_g_calculer(f, x, y, P)
		var r := _g_arrondi_sur()
		if not is_nan(r):
			return r
		if P >= 2560:
			var v := _g_arrondi(_g_N, _g_S)
			return -v if _g_neg else v
		P *= 2
	return NAN

# ─── atan2 quand le rapport est minuscule ───────────────────────────────

static func _me_quotient_minuscule(num: float, den: float) -> float:
	var en := _me_exposant(num)
	var ed := _me_exposant(den)
	var nn := _me_fois2(num, -en)
	var dd := _me_fois2(den, -ed)
	var qh := nn / dd
	var ph := qh * dd
	var rst := (nn - ph) - _me_reste_produit(qh, dd, ph)
	var E := en - ed
	var eq := E + _me_exposant(qh)
	if eq >= -1022:
		return _me_fois2(qh, E)
	if eq < -1076:
		return 0.0
	var a := qh * _me_deux(1074 + E)
	var fl := floorf(a)
	var f := a - fl
	var k := fl
	if f > 0.5 or (f == 0.5 and rst > 0.0):
		k = fl + 1.0
	return k * _ME_PLUS_PETIT

# ─── sin, cos, tan ──────────────────────────────────────────────────────

static var _me_rsh := 0.0
static var _me_rsl := 0.0
static var _me_rch := 0.0
static var _me_rcl := 0.0
static var _me_rimpair := 0

## Le sinus du chemin rapide de sin.c, sans son signe (_me_rimpair dit s'il faut le changer).
static func _me_sin_rapide(ax: float) -> void:
${REDUCTION_GD(1)}
	var a1 := s1 * c2
	${dk('s1', 'c2', 'a1', 'e1', 2)}
	var a1l := (s1 * c2b + s1b * c2) + e1
	var a2 := s2 * c1
	${dk('s2', 'c1', 'a2', 'e2', 3)}
	var a2l := (s2 * c1b + s2b * c1) + e2
	var Sh := a1 + a2
	var Sl := (a1l + a2l) + (a2 - (Sh - a1))
	var Ch := c1 * c2 - s1 * s2
	_me_rsh = Sh
	_me_rsl = Sl + Sh * ch + Ch * sh

## Le sinus et le cosinus du chemin rapide (pour la tangente), sans leur signe : une seule réduction.
static func _me_sin_cos_rapide(ax: float) -> void:
${REDUCTION_GD(1)}
	var a1 := s1 * c2
	${dk('s1', 'c2', 'a1', 'e1', 2)}
	var a1l := (s1 * c2b + s1b * c2) + e1
	var a2 := s2 * c1
	${dk('s2', 'c1', 'a2', 'e2', 3)}
	var a2l := (s2 * c1b + s2b * c1) + e2
	var Sh := a1 + a2
	var Sl := (a1l + a2l) + (a2 - (Sh - a1))
	var Ch := c1 * c2 - s1 * s2
	_me_rsh = Sh
	_me_rsl = Sl + Sh * ch + Ch * sh
	var b1 := c1 * c2
	${dk('c1', 'c2', 'b1', 'f1', 4)}
	var b1l := (c1 * c2b + c1b * c2) + f1
	var b2 := s2 * s1
	${dk('s2', 's1', 'b2', 'f2', 5)}
	var b2l := (s2 * s1b + s2b * s1) + f2
	var Ch2 := b1 + -b2
	var Cl2 := (b1l + -b2l) + (-b2 - (Ch2 - b1))
	var Sh2 := s1 * c2 + c1 * s2
	_me_rch = Ch2
	_me_rcl = Cl2 + Ch2 * ch - Sh2 * sh

## Le cosinus du chemin rapide de cos.c, sans son signe.
static func _me_cos_rapide(ax: float) -> void:
${REDUCTION_GD(1)}
	var b1 := c1 * c2
	${dk('c1', 'c2', 'b1', 'f1', 2)}
	var b1l := (c1 * c2b + c1b * c2) + f1
	var b2 := s2 * s1
	${dk('s2', 's1', 'b2', 'f2', 3)}
	var b2l := (s2 * s1b + s2b * s1) + f2
	var Ch2 := b1 + -b2
	var Cl2 := (b1l + -b2l) + (-b2 - (Ch2 - b1))
	var Sh2 := s1 * c2 + c1 * s2
	_me_rch = Ch2
	_me_rcl = Cl2 + Ch2 * ch - Sh2 * sh

static var _me_psh := 0.0
static var _me_psl := 0.0
static var _me_pch := 0.0
static var _me_pcl := 0.0
static var _me_psm := 0.0
static var _me_pcm := 0.0

static func _me_sin_cos_precis(ax: float) -> void:
	var k := _me_arrondi_pair(_ME_INVPI * ax)
	var ph := k * _ME_PIH
	var rh := (ax + ph) + _me_reste_produit(k, _ME_PIH, ph)
	var qh := k * _ME_PIL
	var ql := _me_reste_produit(k, _ME_PIL, qh)
	var r0 := _me_somme_exacte(rh, qh)
	var r0l := _me_bas + (ql + k * _ME_PIL2)
	var r := _me_somme_rapide(r0, r0l)
	var rl := _me_bas
	var r2h := r * r
	var r2l := _me_reste_produit(r, r, r2h) + 2.0 * r * rl
	var v := r2h * (_ME_1_120 - r2h * _ME_1_5040)
	var th := _me_somme_rapide(_ME_M1_6_H, v)
	var tl := _me_bas + _ME_M1_6_L
	var uh := _me_produit_dd(r2h, r2l, th, tl)
	var ul := _me_bas
	var wh := _me_produit_dd(r, rl, uh, ul)
	var wl := _me_bas
	var Sh := _me_somme_dd(r, rl, wh, wl)
	var Sl := _me_bas
	v = r2h * (_ME_1_24 - r2h * _ME_1_720)
	th = _me_somme_rapide(-0.5, v)
	tl = _me_bas
	uh = _me_produit_dd(r2h, r2l, th, tl)
	ul = _me_bas
	var Ch := _me_somme_dd(1.0, 0.0, uh, ul)
	var Cl := _me_bas
	var ki := int(k)
	var i1 := 4 * ((ki >> 7) & 0x7F)
	var i2 := 4 * (ki & 0x7F)
	var U1 := _me_U1
	var U2 := _me_U2
	var a := _me_produit_dd(U1[i1], U1[i1 + 1], U2[i2 + 2], U2[i2 + 3])
	var al := _me_bas
	var b := _me_produit_dd(U1[i1 + 2], U1[i1 + 3], U2[i2], U2[i2 + 1])
	var bl := _me_bas
	var STh := _me_somme_exacte(a, b)
	var STl := _me_bas + (al + bl)
	var c := _me_produit_dd(U1[i1 + 2], U1[i1 + 3], U2[i2 + 2], U2[i2 + 3])
	var cl := _me_bas
	var d := _me_produit_dd(U1[i1], U1[i1 + 1], U2[i2], U2[i2 + 1])
	var dl := _me_bas
	var CTh := _me_somme_exacte(c, -d)
	var CTl := _me_bas + (cl - dl)
	var p1 := _me_produit_dd(STh, STl, Ch, Cl)
	var p1l := _me_bas
	var p2 := _me_produit_dd(CTh, CTl, Sh, Sl)
	var p2l := _me_bas
	_me_psh = _me_somme_exacte(p1, p2)
	_me_psl = _me_bas + (p1l + p2l)
	_me_psm = absf(p1) + absf(p2)
	var q1 := _me_produit_dd(CTh, CTl, Ch, Cl)
	var q1l := _me_bas
	var q2 := _me_produit_dd(STh, STl, Sh, Sl)
	var q2l := _me_bas
	_me_pch = _me_somme_exacte(q1, -q2)
	_me_pcl = _me_bas + (q1l - q2l)
	_me_pcm = absf(q1) + absf(q2)
	var hh := _me_somme_rapide(_me_psh, _me_psl)
	_me_psl = _me_bas
	_me_psh = hh
	var g := _me_somme_rapide(_me_pch, _me_pcl)
	_me_pcl = _me_bas
	_me_pch = g
	if ((ki >> 14) & 1) == 1:
		_me_psh = -_me_psh
		_me_psl = -_me_psl
		_me_pch = -_me_pch
		_me_pcl = -_me_pcl

static func _me_eps_precis_sin_cos(mag: float) -> float:
	return _ME_EPS_PRECIS * mag + _ME_E115

static func _me_sin_petit_precis(x: float) -> float:
	var x2h := x * x
	var x2l := _me_reste_produit(x, x, x2h)
	var hh := _ME_SIN_P2 * x2h
	hh += _ME_SIN_P1
	hh = _me_somme_rapide(_ME_SIN_P0, hh)
	var l := _me_bas
	hh = _me_produit_dd(hh, l, x2h, x2l)
	l = _me_bas
	hh = _me_produit_dd(hh, l, x, 0.0)
	l = _me_bas
	hh = _me_somme_rapide(x, hh)
	l += _me_bas
	return _me_arrondi_teste(hh, l, absf(x) * _ME_EPS_PRECIS)

## Math.sin de JavaScript, arrondi exactement.
static func sinus_js(x: float) -> float:
	var ax := absf(x)
	if not (ax < INF):
		return NAN
	if ax < _ME_DEUX_M26:
		return x
	if ax < 0.03125:
		# Les petits arguments : x + x³·P(x²), borne 2^-49·|f| (voir la copie TypeScript).
		var x2 := x * x
		var f := (x * x2) * (_ME_SPA0 + x2 * (_ME_SPA1 + x2 * (_ME_SPA2 + x2 * _ME_SPA3)))
		var eb := absf(f) * _ME_EPS_PETIT_ARG
		var ub := (f + eb) + x
		if ub == (f - eb) + x:
			return ub
		var r := 0.0
		if ax < _ME_DEUX_M16:
			r = _me_sin_petit_precis(x)
		else:
			_me_sin_cos_precis(ax)
			r = _me_arrondi_teste(_me_psh, _me_psl, _me_eps_precis_sin_cos(_me_psm))
			if not is_nan(r) and x < 0.0:
				r = -r
		if not is_nan(r):
			return r
	elif ax < _ME_DEUX31:
		_me_sin_rapide(ax)
		var lb := _me_rsh + (_me_rsl - _ME_EPS_SIN)
		if lb == _me_rsh + (_me_rsl + _ME_EPS_SIN):
			return -lb if (x < 0.0) != (_me_rimpair == 1) else lb
		_me_sin_cos_precis(ax)
		var r2 := _me_arrondi_teste(_me_psh, _me_psl, _me_eps_precis_sin_cos(_me_psm))
		if not is_nan(r2):
			return -r2 if x < 0.0 else r2
	return _me_ziv("sin", x, 0.0)

## Math.cos de JavaScript, arrondi exactement.
static func cosinus_js(x: float) -> float:
	var ax := absf(x)
	if not (ax < INF):
		return NAN
	if ax < _ME_DEUX_M27:
		return 1.0
	if ax < _ME_DEUX31:
		_me_cos_rapide(ax)
		var lb := _me_rch + (_me_rcl - _ME_EPS_SIN)
		if lb == _me_rch + (_me_rcl + _ME_EPS_SIN):
			return -lb if _me_rimpair == 1 else lb
		_me_sin_cos_precis(ax)
		var r := _me_arrondi_teste(_me_pch, _me_pcl, _me_eps_precis_sin_cos(_me_pcm))
		if not is_nan(r):
			return r
	return _me_ziv("cos", x, 0.0)

## Math.tan de JavaScript, arrondi exactement.
static func tangente_js(x: float) -> float:
	var ax := absf(x)
	if not (ax < INF):
		return NAN
	if ax < _ME_DEUX_M27:
		return x
	if ax < 0.03125:
		var x2 := x * x
		var f := (x * x2) * (_ME_TPA0 + x2 * (_ME_TPA1 + x2 * (_ME_TPA2 + x2 * (_ME_TPA3 + x2 * _ME_TPA4))))
		var eb := absf(f) * _ME_EPS_PETIT_ARG
		var ub := (f + eb) + x
		if ub == (f - eb) + x:
			return ub
	if ax < _ME_DEUX31:
		if ax >= 0.03125:
			_me_sin_cos_rapide(ax)
			var nh := _me_somme_exacte(_me_rsh, _me_rsl)
			var nl := _me_bas
			var dh := _me_somme_exacte(_me_rch, _me_rcl)
			var dl := _me_bas
			var t := _me_quotient_dd(nh, nl, dh, dl)
			var tl := _me_bas
			var eps := ((_ME_EPS_SIN + absf(t) * _ME_EPS_SIN) / absf(dh)) * _ME_MARGE + absf(t) * _ME_DEUX_M100
			var r := _me_arrondi_teste(t, tl, eps)
			if not is_nan(r):
				return -r if x < 0.0 else r
		_me_sin_cos_precis(ax)
		var t2 := _me_quotient_dd(_me_psh, _me_psl, _me_pch, _me_pcl)
		var tl2 := _me_bas
		var es := _me_eps_precis_sin_cos(_me_psm)
		var ec := _me_eps_precis_sin_cos(_me_pcm)
		var eps2 := ((es + absf(t2) * ec) / absf(_me_pch)) * _ME_MARGE + absf(t2) * _ME_DEUX_M100
		var r2 := _me_arrondi_teste(t2, tl2, eps2)
		if not is_nan(r2):
			return -r2 if x < 0.0 else r2
	return _me_ziv("tan", x, 0.0)

# ─── exp ────────────────────────────────────────────────────────────────

## Math.exp de JavaScript, arrondi exactement.
static func exp_js(x: float) -> float:
	var ax := absf(x)
	if ax <= _ME_DEUX_M54:
		return 1.0 + x
	if is_nan(x):
		return NAN
	if ax >= _ME_EXP_MAX:
		if ax == INF:
			return 0.0 if x < 0.0 else INF
		if x > 0.0:
			return INF
		if ax >= _ME_EXP_MIN:
			return 0.0
	var t := x * _ME_EXP_S + _ME_MAGIQUE - _ME_MAGIQUE
	var jt := int(t)
	var i0 := 2 * ((jt >> 6) & 0x3F)
	var i1 := 2 * (jt & 0x3F)
	var ie := jt >> 12
	var t0h := _me_T0[i0 + 1]
	var t0l := _me_T0[i0]
	var t1h := _me_T1[i1 + 1]
	var t1l := _me_T1[i1]
	var th := t0h * t1h
	${dk('t0h', 't1h', 'th', 'eT', 1)}
	var tl := (t0h * t1l + t0l * t1h) + eT
	var dx := (x - _ME_EXP_L2H * t) + _ME_EXP_L2L * t
	var dx2 := dx * dx
	var p := (1.0 + dx * 0.5) + dx2 * (_ME_EXP_C2 + dx * _ME_EXP_C3)
	var fh := th
	var tx := th * dx
	var fl := tl + tx * p
	if x < _ME_EXP_SOUS:
		var c2 := _me_deux(-ie - 1022)
		var sc := c2 + fh
		fl += fh - (sc - c2)
		fh = sc
		var ub := fh + (fl + _ME_EXP_EPS)
		var lb := fh + (fl - _ME_EXP_EPS)
		if ub != lb:
			return _me_ziv("exp", x, 0.0)
		return (lb - c2) * _me_deux(ie + 64) * _ME_DEUX_M64
	var ub2 := fh + (fl + _ME_EXP_EPS)
	var lb2 := fh + (fl - _ME_EXP_EPS)
	if ub2 != lb2:
		return _me_ziv("exp", x, 0.0)
	return lb2 * _me_P2[ie + 1073] * 2.0 if ie > 1023 else lb2 * _me_P2[ie + 1074]

# ─── log ────────────────────────────────────────────────────────────────

static func _me_log_minuscule(x: float) -> float:
	if x == 1.0:
		return 0.0
	var r := x - 1.0
	var r2 := r * r
	var p6 := _ME_LT4 + r * _ME_LT5
	var p4 := _ME_LT2 + r * _ME_LT3
	var p2 := _ME_LT0 + r * _ME_LT1
	p4 = p4 + r2 * p6
	p2 = p2 + r2 * p4
	var hh := _me_somme_rapide(r, r2 * p2)
	var l := _me_bas
	var lb := hh + (l - _ME_LOG_TINY_EPS * r)
	var ub := hh + (l + _ME_LOG_TINY_EPS * r)
	if lb == ub:
		return lb
	return _me_ziv("log", x, 0.0)

## Math.log de JavaScript, arrondi exactement.
static func log_js(x: float) -> float:
	if not (x > 0.0):
		return -INF if x == 0.0 else NAN
	if x == INF:
		return INF
	if x >= _ME_LOG_BAS and x < _ME_LOG_HAUT:
		return _me_log_minuscule(x)
	var ex := _me_exposant(x)
	var m := _me_fois2(x, 52 - ex)
	var c := 1 if m >= _ME_RACINE2_52 else 0
	ex += c
	var i := (int(m) >> 44) if c == 1 else (int(m) >> 43)
	var y := (m * _ME_DEUX_M52) * (0.5 if c == 1 else 1.0)
	var j := i - 362
	var r := _me_INV[j]
	var l1 := _me_LOGINV[2 * j]
	var l2 := _me_LOGINV[2 * j + 1]
	var ry := r * y
	${dk('r', 'y', 'ry', 'ez', 1)}
	var z := (ry - 1.0) + ez
	var z2 := z * z
	var p45 := _ME_LOG_P5 * z + _ME_LOG_P4
	var p23 := _ME_LOG_P3 * z + _ME_LOG_P2
	var ph := p45 * z2 + p23
	ph = ph * z + _ME_LOG_P1
	ph *= z2
	var ee := float(ex)
	var aa := ee * _ME_LOG2_H + l1
	var hh := aa + z
	var l := z - (hh - aa)
	l = ph + (l + l2)
	l = ee * _ME_LOG2_L + l
	var gauche := hh + (l - _ME_LOG_ERR)
	var droite := hh + (l + _ME_LOG_ERR)
	if gauche == droite:
		return gauche
	return _me_ziv("log", x, 0.0)

# ─── atan, atan2 ────────────────────────────────────────────────────────

static func _me_indice_atan(ax: float) -> int:
	var haut := _me_haut(ax)
	var ic := 3 * ((haut >> 19) - 2030)
	var ut := (haut >> 3) & 0xFFFF
	var ut2 := (ut * ut) >> 16
	return ((int(_me_CA[ic]) << 16) + ut * int(_me_CA[ic + 1]) - ut2 * int(_me_CA[ic + 2])) >> 25

static var _me_ah := 0.0
static var _me_al := 0.0
static var _me_ae := 0.0

## Les morceaux du chemin rapide de atan.c, pour ATAN_PETIT ≤ |x| < ATAN_ENORME.
static func _me_atan_morceaux(x: float) -> void:
	var ax := absf(x)
	var signe := -1.0 if x < 0.0 else 1.0
	var h := 0.0
	if ax > _ME_ATAN_GRAND:
		_me_ah = signe * _ME_PI2_H
		_me_al = signe * _ME_PI2_L
		h = -1.0 / x
	else:
		var i := _me_indice_atan(ax)
		var ta := signe * _me_A[2 * i]
		var id := signe * float(i)
		_me_al = signe * _me_A[2 * i + 1] + _ME_ATAN_PI256_L * id
		h = (x - ta) / (1.0 + x * ta)
		_me_ah = _ME_ATAN_PI256_H * id
	var h2 := h * h
	var h4 := h2 * h2
	var f := (1.0 + h2 * _ME_ATAN_CH1) + h4 * (_ME_ATAN_CH2 + h2 * _ME_ATAN_CH3)
	_me_al = h * f + _me_al
	_me_ae = h * _ME_ATAN_E

static var _me_dh := 0.0
static var _me_dl := 0.0
static var _me_dm := 0.0

## Le chemin précis de atan (as_atan_refine2 de atan.c), sur q = qh + ql, 0 ≤ q ≤ 1.
static func _me_atan_precis(qh: float, ql: float) -> void:
	var i := 0 if qh < _ME_ATAN_PETIT else _me_indice_atan(qh)
	var h := 0.0
	var hl := 0.0
	if i == 0:
		h = qh
		hl = ql
	else:
		var ta := _me_A[2 * i]
		var zta := qh * ta
		var ztal := _me_reste_produit(qh, ta, zta) + ql * ta
		var zmta := _me_somme_exacte(qh - ta, ql)
		var zmtal := _me_bas
		var v := 1.0 + zta
		var dv := 1.0 - v
		var ev := (dv + zta) - ((dv + v) - 1.0) + ztal
		var r := 1.0 / v
		var rv := r * v
		var rl := (((1.0 - rv) - _me_reste_produit(r, v, rv)) - ev * r) * r
		h = r * zmta
		hl = _me_reste_produit(r, zmta, h) + rl * zmta + r * zmtal
	var h2 := _me_produit_dd_renorme(h, hl, h, hl)
	var h2l := _me_bas
	var h4 := h2 * h2
	var h3 := _me_produit_dd_renorme(h, hl, h2, h2l)
	var h3l := _me_bas
	var fl := h2 * ((_ME_ATAN_R_D0 + h2 * _ME_ATAN_R_D1) + h4 * (_ME_ATAN_R_D2 + h2 * _ME_ATAN_R_D3))
	var ch := _ME_ATAN_R_CH2 + fl
	var cll := (_ME_ATAN_R_CH2 - ch) + fl + _ME_ATAN_R_CL2
	ch = _me_produit_dd_renorme(h2, h2l, ch, cll)
	cll = _me_bas
	var th := ch + _ME_ATAN_R_CH1
	var tl := (_ME_ATAN_R_CH1 - th) + ch
	ch = th
	cll += tl + _ME_ATAN_R_CL1
	ch = _me_produit_dd_renorme(h2, h2l, ch, cll)
	cll = _me_bas
	th = ch + _ME_ATAN_R_CH0
	tl = (_ME_ATAN_R_CH0 - th) + ch
	ch = th
	cll += tl + _ME_ATAN_R_CL0
	var f := _me_produit_dd_renorme(h3, h3l, ch, cll)
	fl = _me_bas
	var ah := 0.0
	var al := 0.0
	var at := 0.0
	if i == 0:
		ah = h
		al = f
		at = fl + hl
	else:
		var df := _me_A[2 * i + 1]
		ah = _ME_ATAN_R_PI0 * float(i)
		al = _ME_ATAN_R_PI1 * float(i)
		at = _ME_ATAN_R_PI2 * float(i)
		al = _me_somme_dd_atan(al, at, df, 0.0)
		at = _me_bas
		al = _me_somme_dd_atan(al, at, h, hl)
		at = _me_bas
		al = _me_somme_dd_atan(al, at, f, fl)
		at = _me_bas
	var v0 := _me_somme_rapide(ah, al)
	var v2 := _me_bas
	var v1 := _me_somme_exacte(v2, at)
	v2 = _me_bas
	_me_dh = v0
	_me_dl = v1 + v2
	_me_dm = absf(ah) + absf(al) + absf(h)

## Math.atan de JavaScript, arrondi exactement.
static func arc_tangente_js(x: float) -> float:
	var ax := absf(x)
	if is_nan(x):
		return NAN
	if ax < _ME_ATAN_PETIT:
		if ax < _ME_DEUX_M27:
			return x
		var x2 := x * x
		var x3 := x * x2
		var x4 := x2 * x2
		var f := x3 * ((_ME_ATAN_D0 + x2 * _ME_ATAN_D1) + x4 * (_ME_ATAN_D2 + x2 * _ME_ATAN_D3))
		var ub := (f + f * _ME_ATAN_EPSP) + x
		var lb := (f - f * _ME_ATAN_EPSM) + x
		if ub == lb:
			return ub
		_me_atan_precis(ax, 0.0)
		var r := _me_arrondi_teste(_me_dh, _me_dl, _ME_EPS_PRECIS * _me_dm)
		if not is_nan(r):
			return -r if x < 0.0 else r
		return _me_ziv("atan", x, 0.0)
	if ax >= _ME_ATAN_ENORME:
		return -(_ME_PI2_H + _ME_PI2_L) if x < 0.0 else _ME_PI2_H + _ME_PI2_L
	_me_atan_morceaux(x)
	var ub2 := (_me_al + _me_ae) + _me_ah
	var lb2 := (_me_al - _me_ae) + _me_ah
	if ub2 == lb2:
		return ub2
	if ax <= 1.0:
		_me_atan_precis(ax, 0.0)
		var r := _me_arrondi_teste(_me_dh, _me_dl, _ME_EPS_PRECIS * _me_dm)
		if not is_nan(r):
			return -r if x < 0.0 else r
	else:
		var qh := 1.0 / ax
		var p := qh * ax
		var ql := ((1.0 - p) - _me_reste_produit(qh, ax, p)) / ax
		_me_atan_precis(qh, ql)
		var hh := _me_somme_rapide(_ME_PI2_H, -_me_dh)
		var l := _me_bas + (_ME_PI2_L - _me_dl) + _ME_PI_L2_2
		var r := _me_arrondi_teste(hh, l, _ME_EPS_PRECIS * (_me_dm + _ME_PI2_H))
		if not is_nan(r):
			return -r if x < 0.0 else r
	return _me_ziv("atan", x, 0.0)

## Math.atan2 de JavaScript (atan2(y, x)), arrondi exactement.
static func arc_tangente2_js(y: float, x: float) -> float:
	if is_nan(x) or is_nan(y):
		return NAN
	var negatif := _me_negatif(y)
	var s := -1.0 if negatif else 1.0
	var ax := absf(x)
	var ay := absf(y)
	if ay == 0.0:
		if x > 0.0 or (x == 0.0 and not _me_negatif(x)):
			return y
		return s * _ME_PI_H
	if ax == 0.0:
		return s * _ME_PI2_H
	if ay == INF:
		if ax == INF:
			return s * (_ME_PI4_H if x > 0.0 else _ME_TROIS_PI4)
		return s * _ME_PI2_H
	if ax == INF:
		return s * 0.0 if x > 0.0 else s * _ME_PI_H
	var echange := ay > ax
	var num := ax if echange else ay
	var den := ay if echange else ax
	var ecart := _me_exposant(num) - _me_exposant(den)
	if ecart <= -62:
		if not echange and x > 0.0:
			return s * _me_quotient_minuscule(num, den)
		var q := num / den
		var oh := _ME_PI2_H if echange else _ME_PI_H
		var ol := _ME_PI2_L if echange else _ME_PI_L
		var signe_q := (-1.0 if x > 0.0 else 1.0) if echange else -1.0
		var hh := _me_somme_rapide(oh, signe_q * q)
		var l := _me_bas + ol
		var r := _me_arrondi_teste(hh, l, absf(q) * _ME_DEUX_M52 + _ME_E31)
		if not is_nan(r):
			return s * r
		return _me_ziv("atan2", y, x)
	var k := 1.0
	if den > _ME_E150:
		k = _ME_DEUX_M970
	elif den < _ME_EM150:
		k = _ME_DEUX104
	var nn := num * k
	var dd := den * k
	var qh := nn / dd
	var ph := qh * dd
	var ql := ((nn - ph) - _me_reste_produit(qh, dd, ph)) / dd
	var ah := 0.0
	var al := 0.0
	var er := 0.0
	if qh < _ME_ATAN_PETIT:
		var q2 := qh * qh
		var f := qh * q2 * ((_ME_ATAN_D0 + q2 * _ME_ATAN_D1) + q2 * q2 * (_ME_ATAN_D2 + q2 * _ME_ATAN_D3))
		ah = qh
		al = f + ql
		er = absf(f) * _ME_ATAN_EPSP + absf(ql) * (q2 + _ME_DEUX_M52) + qh * _ME_12E33
	else:
		_me_atan_morceaux(qh)
		ah = _me_ah
		al = _me_al + ql / (1.0 + qh * qh)
		er = absf(_me_ae) + absf(ql) * _ME_DEUX_M52 + absf(al) * _ME_DEUX_M53
	var oh2 := 0.0
	var ol2 := 0.0
	var sgn := 1.0
	if echange:
		oh2 = _ME_PI2_H
		ol2 = _ME_PI2_L
		sgn = -1.0
	if x < 0.0:
		oh2 = _ME_PI_H - oh2
		ol2 = _ME_PI_L - ol2
		sgn = -sgn
	var h := _me_somme_exacte(oh2, sgn * ah)
	var l2 := _me_bas + (ol2 + sgn * al)
	var r2 := _me_arrondi_teste(h, l2, er + absf(l2) * _ME_DEUX_M53 + (_ME_2E32 if oh2 != 0.0 else 0.0))
	if not is_nan(r2):
		return s * r2
	_me_atan_precis(qh, ql)
	h = _me_somme_exacte(oh2, sgn * _me_dh)
	l2 = _me_bas + (ol2 + sgn * _me_dl)
	r2 = _me_arrondi_teste(h, l2, _ME_EPS_PRECIS * (_me_dm + absf(oh2)) + (_ME_E32 if oh2 != 0.0 else 0.0))
	if not is_nan(r2):
		return s * r2
	return _me_ziv("atan2", y, x)

# ─── asin, acos ─────────────────────────────────────────────────────────

static func _me_asin_acos_precis(x: float, est_acos: bool) -> float:
	var ax := absf(x)
	if ax <= 0.5:
		var p := ax * ax
		var d := _me_somme_rapide(1.0, -p)
		var dl := _me_bas - _me_reste_produit(ax, ax, p)
		var c := _me_racine_dd(d, dl)
		var cl := _me_bas
		var q := _me_quotient_dd(ax, 0.0, c, cl)
		_me_atan_precis(q, _me_bas)
		if not est_acos:
			return _me_arrondi_teste(_me_dh, _me_dl, _ME_EPS_PRECIS * _me_dm) * (-1.0 if x < 0.0 else 1.0)
		var sg := 1.0 if x < 0.0 else -1.0
		var hh := _me_somme_exacte(_ME_PI2_H, sg * _me_dh)
		var l := _me_bas + (_ME_PI2_L + sg * _me_dl)
		return _me_arrondi_teste(hh, l, _ME_EPS_PRECIS * (_me_dm + _ME_PI2_H) + _ME_E32)
	var n := 1.0 - ax
	var dh := _me_somme_exacte(1.0, ax)
	var dl2 := _me_bas
	var q2 := _me_quotient_dd(n, 0.0, dh, dl2)
	var t := _me_racine_dd(q2, _me_bas)
	_me_atan_precis(t, _me_bas)
	var a2h := 2.0 * _me_dh
	var a2l := 2.0 * _me_dl
	if est_acos and x > 0.0:
		return _me_arrondi_teste(a2h, a2l, 2.0 * _ME_EPS_PRECIS * _me_dm)
	if est_acos:
		var hh := _me_somme_rapide(_ME_PI_H, -a2h)
		var l := _me_bas + (_ME_PI_L - a2l)
		return _me_arrondi_teste(hh, l, 2.0 * _ME_EPS_PRECIS * _me_dm + _ME_EPS_PRECIS * _ME_PI_H + _ME_E31)
	var hh2 := _me_somme_rapide(_ME_PI2_H, -a2h)
	var l2 := _me_bas + (_ME_PI2_L - a2l)
	return _me_arrondi_teste(hh2, l2, 2.0 * _ME_EPS_PRECIS * _me_dm + _ME_EPS_PRECIS * _ME_PI2_H + _ME_E32) * (-1.0 if x < 0.0 else 1.0)

static func _me_asin_noyau(z: float, zl: float, t: float, jd: float, f0h: float, f0l: float, eps: float) -> float:
	var j := 8 * int(jd)
	var c := _me_CC
	var t2 := t * t
	var d := t * ((c[j + 2] + t * c[j + 3]) + t2 * ((c[j + 4] + t * c[j + 5]) + t2 * (c[j + 6] + t * c[j + 7])))
	var fh := c[j]
	var fl := c[j + 1] + d
	var p := z * fh
	${dk('z', 'fh', 'p', 'ep', 1)}
	var pl := (z * fl + zl * fh) + ep
	var sh := f0h + p
	var sl := (f0l + pl) + (p - (sh - f0h))
	var lb := sh + (sl - eps)
	return lb if lb == sh + (sl + eps) else NAN

## Math.asin de JavaScript, arrondi exactement.
static func arc_sinus_js(x: float) -> float:
	var ax := absf(x)
	if not (ax <= 1.0):
		return NAN
	var t := 0.0
	var z := 0.0
	var zl := 0.0
	var jd := 0.0
	var f0h := 0.0
	var f0l := 0.0
	var eps := 0.0
	if ax > 0.5:
		f0h = -_ME_PI2_H if x < 0.0 else _ME_PI2_H
		f0l = -_ME_PI2_L if x < 0.0 else _ME_PI2_L
		if ax == 1.0:
			return f0h + f0l
		t = 2.0 - 2.0 * ax
		jd = t * 32.0 + _ME_MAGIQUE - _ME_MAGIQUE
		z = sqrt(t) * (1.0 if x < 0.0 else -1.0)
		var zz := z * z
		${dk('z', 'z', 'zz', 'ez', 1, '\t\t')}
		zl = ((zz - t) + ez) * ((-0.5 / t) * z)
		t = 0.25 * t - jd * 0.0078125
		eps = absf(z * t) * _ME_ASIN_EPS_GRAND
	else:
		if ax < _ME_ASIN_TOUT_PETIT:
			return x
		t = x * x
		jd = t * 128.0 + _ME_MAGIQUE - _ME_MAGIQUE
		var xx := x * x
		${dk('x', 'x', 'xx', 'ex2', 2, '\t\t')}
		t = (xx - jd * 0.0078125) + ex2
		z = x
		zl = 0.0
		eps = absf(z * t) * _ME_ASIN_EPS_PETIT
	var r := _me_asin_noyau(z, zl, t, jd, f0h, f0l, eps)
	if not is_nan(r):
		return r
	var p := _me_asin_acos_precis(x, false)
	if not is_nan(p):
		return p
	return _me_ziv("asin", x, 0.0)

## Math.acos de JavaScript, arrondi exactement.
static func arc_cosinus_js(x: float) -> float:
	var ax := absf(x)
	if not (ax <= 1.0):
		return NAN
	var t := 0.0
	var z := 0.0
	var zl := 0.0
	var jd := 0.0
	var f0h := 0.0
	var f0l := 0.0
	var eps := 0.0
	if ax > 0.5:
		f0h = _ME_PI_H if x < 0.0 else 0.0
		f0l = _ME_PI_L if x < 0.0 else 0.0
		if ax == 1.0:
			return f0h + f0l
		t = 2.0 - 2.0 * ax
		jd = t * 32.0 + _ME_MAGIQUE - _ME_MAGIQUE
		z = sqrt(t) * (-1.0 if x < 0.0 else 1.0)
		var zz := z * z
		${dk('z', 'z', 'zz', 'ez', 1, '\t\t')}
		zl = ((zz - t) + ez) * ((-0.5 / t) * z)
		t = 0.25 * t - jd * 0.0078125
		eps = absf(z * t) * _ME_ACOS_EPS_GRAND + _ME_DEUX_M105
	else:
		f0h = _ME_PI2_H
		f0l = _ME_PI2_L
		if ax <= _ME_DEUX_M15:
			var v := 0.0 if ax <= _ME_ACOS_RIEN else (x * x) * (_ME_ACOS_C * x)
			var hh := _me_somme_rapide(f0h, -x)
			var l := v + (_me_bas + f0l)
			var lb := hh + (l - _ME_ACOS_EPS1)
			var ub := hh + (l + _ME_ACOS_EPS1)
			if lb == ub:
				return lb
			var p0 := _me_asin_acos_precis(x, true)
			return _me_ziv("acos", x, 0.0) if is_nan(p0) else p0
		t = x * x
		jd = t * 128.0 + _ME_MAGIQUE - _ME_MAGIQUE
		var xx := x * x
		${dk('x', 'x', 'xx', 'ex2', 2, '\t\t')}
		t = (xx - jd * 0.0078125) + ex2
		z = -x
		zl = 0.0
		eps = (z * t) * _ME_ACOS_EPS_PETIT
	var r := _me_asin_noyau(z, zl, t, jd, f0h, f0l, eps)
	if not is_nan(r):
		return r
	var p := _me_asin_acos_precis(x, true)
	if not is_nan(p):
		return p
	return _me_ziv("acos", x, 0.0)

## Le chemin lent seul (pour les essais) : il doit rendre le même résultat que la fonction.
static func _me_chemin_lent(f: String, x: float, y: float) -> float:
	var ax := absf(x)
	var trivial := not (ax < INF) or x == 0.0
	match f:
		"sin":
			trivial = trivial or ax < _ME_DEUX_M26
		"tan", "cos":
			trivial = trivial or ax < _ME_DEUX_M27
		"atan":
			trivial = trivial or ax < _ME_DEUX_M27 or ax >= _ME_ATAN_ENORME
		"asin":
			trivial = trivial or ax < _ME_ASIN_TOUT_PETIT or ax >= 1.0
		"acos":
			trivial = trivial or ax >= 1.0
		"exp":
			trivial = trivial or ax <= _ME_DEUX_M54 or x >= _ME_EXP_MAX or x <= -_ME_EXP_MIN
		"log":
			trivial = trivial or x < 0.0 or x == 1.0
		"atan2":
			trivial = trivial or not (absf(y) < INF) or y == 0.0 or (ax <= absf(y) and y > 0.0 and _me_exposant(ax) - _me_exposant(absf(y)) <= -62)
	if f == "pow":
		var ay := absf(y)
		if not (ax < INF) or not (ay < INF) or x == 0.0 or y == 0.0 or ax == 1.0 or x < 0.0 or ay == 1.0 or y == 2.0 or y == 0.5:
			return puissance_js(x, y)
		var exacte := _me_puissance_exacte(ax, y)
		if not is_nan(exacte):
			return exacte
		_me_log_dd(ax)
		if absf(y * _me_lh) > 1500.0:
			return puissance_js(x, y)
		return _me_ziv("pow", ax, y)
	if trivial:
		match f:
			"sin":
				return sinus_js(x)
			"cos":
				return cosinus_js(x)
			"tan":
				return tangente_js(x)
			"asin":
				return arc_sinus_js(x)
			"acos":
				return arc_cosinus_js(x)
			"atan":
				return arc_tangente_js(x)
			"exp":
				return exp_js(x)
			"log":
				return log_js(x)
			"atan2":
				return arc_tangente2_js(x, y)
	return _me_ziv(f, x, y)

# ─── La puissance ───────────────────────────────────────────────────────
#
# Math.pow rend aussi la valeur exacte arrondie au plus près (voir la copie TypeScript) : log x et exp en
# double-double, le test d'arrondi ; les résultats exacts et les milieux exacts arrondis exactement ; sinon le
# chemin lent.

static var _me_lh := 0.0
static var _me_ll := 0.0

## log a (a > 0 fini) en double-double : _me_lh + _me_ll (les opérations de logDD, en ligne).
static func _me_log_dd(a: float) -> void:
	var ex := _me_exposant(a)
	var m := _me_fois2(a, 52 - ex)
	var c := 1 if m >= _ME_RACINE2_52 else 0
	ex += c
	var i := (int(m) >> 44) if c == 1 else (int(m) >> 43)
	var y := (m * _ME_DEUX_M52) * (0.5 if c == 1 else 1.0)
	var j := i - 362
	var r := _me_INV[j]
	var l1 := _me_LOGINV[2 * j]
	var l2 := _me_LOGINV[2 * j + 1]
	var ry := r * y
	${dk('r', 'y', 'ry', 'ez', 1)}
	var z := (ry - 1.0) + ez
	${coupe('z')}
	var Q := _ME_LQ0 + z * (_ME_LQ1 + z * (_ME_LQ2 + z * (_ME_LQ3 + z * (_ME_LQ4 + z * (_ME_LQ5 + z * _ME_LQ6)))))
	var ph := z * Q
	${dkc('z', 'Q', 'ph', 'pl', 2)}
	var th := -0.25 + ph
	var tl := (ph - (th - -0.25)) + pl
	var ph2 := z * th
	${dkc('z', 'th', 'ph2', 'e3', 3)}
	var pl2 := e3 + z * tl
	var th2 := _ME_TIERS_H + ph2
	var tl2 := (ph2 - (th2 - _ME_TIERS_H)) + (_ME_TIERS_L + pl2)
	var ph3 := z * th2
	${dkc('z', 'th2', 'ph3', 'e4', 4)}
	var pl3 := e4 + z * tl2
	var th3 := -0.5 + ph3
	var tl3 := (ph3 - (th3 - -0.5)) + pl3
	var ph4 := z * th3
	${dkc('z', 'th3', 'ph4', 'e5', 5)}
	var pl4 := e5 + z * tl3
	var th4 := 1.0 + ph4
	var tl4 := (ph4 - (th4 - 1.0)) + pl4
	var L1h := z * th4
	${dkc('z', 'th4', 'L1h', 'e6', 6)}
	var L1l := e6 + z * tl4
	var ee := float(ex)
	var A := ee * _ME_LOG2_H + l1
	var bh := ee * _ME_LOG2_L
	${dk('ee', '_ME_LOG2_L', 'bh', 'e7', 7)}
	var bl := e7 + ee * _ME_LOG2_LL
	var h1 := A + L1h
	var b1 := h1 - A
	var e1 := (A - (h1 - b1)) + (L1h - b1)
	var h2 := h1 + bh
	var b2 := h2 - h1
	var e2 := (h1 - (h2 - b2)) + (bh - b2)
	var w := ((e1 + e2) + (l2 + L1l)) + bl
	_me_lh = h2 + w
	_me_ll = w - (_me_lh - h2)

static var _me_xh := 0.0
static var _me_xl := 0.0
static var _me_xe := 0

## exp(zh + zl) en double-double (|zh| ≤ 708) : (_me_xh + _me_xl) · 2^_me_xe.
static func _me_exp_dd(zh: float, zl: float) -> void:
	var t := zh * _ME_EXP_S + _ME_MAGIQUE - _ME_MAGIQUE
	var jt := int(t)
	var i0 := 2 * ((jt >> 6) & 0x3F)
	var i1 := 2 * (jt & 0x3F)
	_me_xe = jt >> 12
	var th := _me_produit_dd(_me_T0[i0 + 1], _me_T0[i0], _me_T1[i1 + 1], _me_T1[i1])
	var tl := _me_bas
	var dx := zh - _ME_EXP_L2H * t
	var dxl := _ME_EXP_L2L * t
	var dxll := _ME_EXP_L2LL * t + _me_reste_produit(_ME_EXP_L2L, t, dxl)
	var dx1 := _me_somme_exacte(dx, dxl)
	var dxh := _me_somme_exacte(dx1, (_me_bas + dxll) + zl)
	dxl = _me_bas
	var fh := _ME_EXPA_H6
	var fl := _ME_EXPA_L6
	${coupe('dxh')}
	for i in range(5, -1, -1):
		var p := dxh * fh
		${dkc('dxh', 'fh', 'p', 'ep', 1, '\t\t')}
		var pl := (dxh * fl + dxl * fh) + ep
		var ch := _me_EXPA_H[i]
		var sf := ch + p
		var bf := sf - ch
		fl = ((ch - (sf - bf)) + (p - bf)) + (_me_EXPA_L[i] + pl)
		fh = sf
	var gh := _me_produit_dd(dxh, dxl, fh, fl)
	var gl := _me_bas
	var g2 := _me_produit_dd(gh, gl, th, tl)
	var g2l := _me_bas
	_me_xh = _me_somme_dd(th, tl, g2, g2l)
	_me_xl = _me_bas

## 2^E arrondi au plus près (2^-1075, milieu entre 0 et 2^-1074, va vers 0).
static func _me_puissance_de_deux(E: int) -> float:
	if E > 1023:
		return INF
	if E >= -1074:
		return _me_deux(E)
	return 0.0

## x^y quand il est dyadique et assez court pour être un nombre ou un milieu exact : son arrondi exact ; sinon NAN.
static func _me_puissance_exacte(a: float, y: float) -> float:
	_g_decomposer(a)
	var ma := int(_g_m)
	var ea := _g_e
	while (ma & 1) == 0:
		ma >>= 1
		ea += 1
	_g_decomposer(y)
	var my := int(_g_m)
	var ey := _g_e
	while (my & 1) == 0:
		my >>= 1
		ey += 1
	var signe_y := -1.0 if y < 0.0 else 1.0
	var base := ma
	var n := 0
	var E := 0
	if ey >= 0:
		if ma == 1:
			if ey > 20:
				return _me_puissance_de_deux(4096 if signe_y * ea > 0.0 else -4096)
			return _me_puissance_de_deux(int(clampf(float(ea) * y, -4096.0, 4096.0)))
		if y < 0.0 or ey > 6 or float(_me_exposant(float(ma))) * y > 54.0:
			return NAN
		n = int(y)
		E = ea * n
	else:
		var k := -ey
		if k > 60:
			return NAN
		var dk := 1 << k
		if ea % dk != 0:
			return NAN
		@warning_ignore("integer_division")
		var eak := ea / dk
		if ma == 1:
			return _me_puissance_de_deux(int(clampf(float(eak) * float(my) * signe_y, -4096.0, 4096.0)))
		if k > 5 or y < 0.0:
			return NAN
		for i in k:
			var sq := int(floorf(sqrt(float(base))))
			if sq * sq != base:
				return NAN
			base = sq
		if _me_exposant(float(base)) * my > 54:
			return NAN
		n = my
		E = eak * my
	var P := PackedInt64Array([1])
	for i in n:
		P = _g_multiplier(P, _g_depuis(base))
	return _g_arrondi(P, -E)

## a^n, 2 ≤ |n| ≤ 64 : l'élévation au carré en double-double (voir la copie TypeScript) ; NAN si l'arrondi n'est pas sûr.
static func _me_puissance_entiere(a: float, n: int) -> float:
	var k := absi(n)
	var bh := a
	var bl := 0.0
	var rh := 1.0
	var rl := 0.0
	while true:
		if (k & 1) == 1:
			var p := rh * bh
			${dk('rh', 'bh', 'p', 'ep', 1, '\t\t\t')}
			var pl := (rh * bl + rl * bh) + ep
			rh = p + pl
			rl = pl - (rh - p)
		k >>= 1
		if k == 0:
			break
		var q := bh * bh
		${dk('bh', 'bh', 'q', 'eq', 2, '\t\t')}
		var ql := (bh * bl + bl * bh) + eq
		bh = q + ql
		bl = ql - (bh - q)
	if n < 0:
		var q2 := _me_quotient_dd(1.0, 0.0, rh, rl)
		rh = q2 + _me_bas
		rl = _me_bas - (rh - q2)
	if not (rh > _ME_DEUX_M1000 and rh < _ME_DEUX1000):
		return NAN
	return _me_arrondi_teste(rh, rl, absf(rh) * _ME_EPS_PRECIS)

## |x|^y, pour a = |x| > 0 fini, a ≠ 1, y fini et non nul.
static func _me_puissance_positive(a: float, y: float) -> float:
	if absf(y) <= 64.0 and floorf(y) == y:
		var re := _me_puissance_entiere(a, int(y))
		if not is_nan(re):
			return re
	_me_log_dd(a)
	var zh := y * _me_lh
	var zl := _me_reste_produit(y, _me_lh, zh) + y * _me_ll
	if zh > 2000.0:
		return INF
	if zh < -2000.0:
		return 0.0
	if absf(zh) <= 708.0:
		_me_exp_dd(zh, zl)
		var eps := absf(_me_xh) * (absf(y) * _ME_EPS_LOGDD + _ME_EPS_EXPDD + absf(zh) * _ME_DEUX_M102)
		var r := _me_arrondi_teste(_me_xh, _me_xl, eps)
		if not is_nan(r):
			return r * _me_deux(_me_xe)
	var exacte := _me_puissance_exacte(a, y)
	if not is_nan(exacte):
		return exacte
	return _me_ziv("pow", a, y)

## Math.pow de JavaScript (Number::exponentiate), arrondi exactement.
static func puissance_js(x: float, y: float) -> float:
	if is_nan(y):
		return NAN
	if y == 0.0:
		return 1.0
	if is_nan(x):
		return NAN
	var ay := absf(y)
	var entier := ay < INF and floorf(ay) == ay
	var impair := entier and ay < _ME_DEUX53 and fmod(ay, 2.0) == 1.0
	if x == INF:
		return INF if y > 0.0 else 0.0
	if x == -INF:
		if y > 0.0:
			return -INF if impair else INF
		return _ME_MOINS_ZERO if impair else 0.0
	if x == 0.0:
		var negatif := _me_negatif(x) and impair
		if y > 0.0:
			return _ME_MOINS_ZERO if negatif else 0.0
		return -INF if negatif else INF
	var ax := absf(x)
	if ay == INF:
		if ax == 1.0:
			return NAN
		return INF if (ax > 1.0) == (y > 0.0) else 0.0
	if x < 0.0 and not entier:
		return NAN
	var signe := -1.0 if x < 0.0 and impair else 1.0
	if y == 1.0:
		return x
	if y == -1.0:
		return 1.0 / x
	if y == 2.0:
		return x * x
	if y == 0.5:
		return sqrt(x)
	if ax == 1.0:
		return signe
	return signe * _me_puissance_positive(ax, y)
`;
