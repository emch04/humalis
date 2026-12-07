/**
 * Les 10 fonctions mathématiques arrondies exactement en Kotlin (cible Android / JVM).
 * Portage fidèle de `src/cibles/commun/maths-exactes.ts`, sans FMA ni `java.util.Base64`
 * (compatible Android API 26+ et JVM 8+), thread-safe (`object` + `by lazy`),
 * avec tables importées directement de `src/cibles/commun/maths-exactes-tables.ts`.
 */
import {
  ASIN_CC,
  ATAN_A,
  ATAN_C,
  BITS_CONSTANTES,
  EXP_T0,
  EXP_T1,
  LN2_BITS,
  LOG_INVERSE,
  LOG_LOG_INV,
  PI_BITS,
  SC_U1,
  SC_U2,
} from '../commun/maths-exactes-tables.js';

/** Convertit un littéral flottant hexadécimal positif (`0x1.555p-3`) en bits IEEE 754 (64 bits). */
function bitsHexaFlottant(lit: string): string {
  const m = /^0x([0-9a-f]+)(?:\.([0-9a-f]+))?p([+-]?\d+)$/i.exec(lit);
  if (!m) throw new Error(`Littéral flottant hexadécimal invalide : ${lit}`);
  const ent = m[1]!;
  const frac = m[2] ?? '';
  let exp = parseInt(m[3]!, 10) - 4 * frac.length;
  let mant = BigInt(`0x${ent}${frac}`);
  if (mant === 0n) return '0x0L';
  const bits = mant.toString(2).length;
  exp += bits - 1;
  if (bits > 53) {
    const dec = bits - 53;
    const bas = mant & ((1n << BigInt(dec)) - 1n);
    const moitie = 1n << BigInt(dec - 1);
    mant >>= BigInt(dec);
    if (bas > moitie || (bas === moitie && (mant & 1n) === 1n)) {
      mant += 1n;
      if (mant === (1n << 53n)) { mant >>= 1n; exp += 1; }
    }
  } else if (bits < 53) {
    mant <<= BigInt(53 - bits);
  }
  let code: bigint;
  if (exp < -1022) {
    const shift = -1022 - exp;
    code = mant >> BigInt(shift);
  } else {
    code = (BigInt(exp + 1023) << 52n) | (mant & ((1n << 52n) - 1n));
  }
  return `0x${code.toString(16).padStart(16, '0')}L`;
}

/** Remplace tous les littéraux flottants hexadécimaux par `java.lang.Double.longBitsToDouble(0x...L)`. */
function convertirHexaKotlin(code: string): string {
  return code.replace(/\b0x[0-9a-fA-F]+(?:\.[0-9a-fA-F]+)?p[+-]?\d+\b/g, (lit) => `java.lang.Double.longBitsToDouble(${bitsHexaFlottant(lit)})`);
}

const CORPS_KT = `
/*
 * Fonctions mathématiques arrondies exactement (sinus, cosinus, tangente, arc sinus, arc cosinus,
 * arc tangente, atan2, exponentielle, logarithme, puissance) : valeur mathématique exacte arrondie
 * au plus près en Double IEEE 754 (à égalité vers le pair).
 *
 * Licence de CORE-MATH (https://core-math.gitlabpages.inria.fr/), dont viennent les chemins rapides,
 * leurs polynômes, leurs bornes et leurs tables :
 *   sin.c : Copyright (c) 2026 Paul Zimmermann and Alexei Sibidanov
 *   cos.c : Copyright (c) 2026 Paul Zimmermann
 *   exp.c : Copyright (c) 2022-2026 Alexei Sibidanov <sibid@uvic.ca>.
 *   log.c : Copyright (c) 2022-2026 INRIA and CERN.
 *   atan.c : Copyright (c) 2023-2026 Alexei Sibidanov <sibid@uvic.ca>.
 *   asin.c : Copyright (c) 2022-2026 Alexei Sibidanov <sibid@uvic.ca>.
 *   acos.c : Copyright (c) 2024-2025 Alexei Sibidanov.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the "Software"), to deal in the Software without restriction, including without limitation
 * the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
 * to permit persons to whom the Software is furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all copies or substantial portions of
 * the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
 * THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
 * CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
 * IN THE SOFTWARE.
 */
object MathsExactesHumalis {
    private const val BASE: Long = 16777216L
    private const val BASE_I: Int = 16777216
    private const val MASK: Long = 0xFFFFFFL
    private const val BITS_CONSTANTES: Int = ${BITS_CONSTANTES}

    private val u1: DoubleArray by lazy { lireTable("${SC_U1}") }
    private val u2: DoubleArray by lazy { lireTable("${SC_U2}") }
    private val t0: DoubleArray by lazy { lireTable("${EXP_T0}") }
    private val t1: DoubleArray by lazy { lireTable("${EXP_T1}") }
    private val inverse: DoubleArray by lazy { lireTable("${LOG_INVERSE}") }
    private val logInv: DoubleArray by lazy { lireTable("${LOG_LOG_INV}") }
    private val atanA: DoubleArray by lazy { lireTable("${ATAN_A}") }
    private val atanC: DoubleArray by lazy { lireTable("${ATAN_C}") }
    private val asinCC: DoubleArray by lazy { lireTable("${ASIN_CC}") }
    private val piGrand: IntArray by lazy { gHexa("${PI_BITS}") }
    private val ln2Grand: IntArray by lazy { gHexa("${LN2_BITS}") }

    private fun b64Val(c: Char): Int = when (c) {
        in 'A'..'Z' -> c.code - 65
        in 'a'..'z' -> c.code - 71
        in '0'..'9' -> c.code + 4
        '+' -> 62
        '/' -> 63
        else -> -1
    }

    private fun lireTable(b64: String): DoubleArray {
        val octets = ByteArray((b64.length * 3) / 4 + 4)
        var pos = 0
        var acc = 0
        var bits = 0
        for (i in 0 until b64.length) {
            val v = b64Val(b64[i])
            if (v < 0) continue
            acc = (acc shl 6) or v
            bits += 6
            if (bits >= 8) {
                bits -= 8
                octets[pos++] = ((acc ushr bits) and 0xFF).toByte()
            }
        }
        val n = pos / 8
        val out = DoubleArray(n)
        for (i in 0 until n) {
            var u = 0L
            val off = 8 * i
            for (j in 0 until 8) u = u or ((octets[off + j].toLong() and 0xFFL) shl (8 * j))
            out[i] = java.lang.Double.longBitsToDouble(u)
        }
        return out
    }

    private fun gHexa(h: String): IntArray {
        val n = (h.length + 5) / 6
        val r = IntArray(n)
        var fin = h.length
        var idx = 0
        while (fin > 0) {
            val deb = if (fin > 6) fin - 6 else 0
            var v = 0
            for (k in deb until fin) {
                val c = h[k].code
                val d = if (c <= 57) c - 48 else if (c <= 70) c - 55 else c - 87
                v = (v shl 4) or d
            }
            r[idx++] = v
            fin = deb
        }
        return gNormaliser(r, idx)
    }

    // ─── Opérations IEEE 754 et double-double ────────────────────────────

    private class DD(val h: Double, val l: Double)
    private class DDD(val a: Double, val b: Double, val c: Double)
    private class DDI(val h: Double, val l: Double, val e: Int)
    private class Decomp(val m: Long, val e: Int)

    private fun deuxPuissance(n: Int): Double {
        if (n < -1022) return deuxPuissance(n + 64) * 0x1p-64
        return java.lang.Double.longBitsToDouble((n + 1023).toLong() shl 52)
    }

    private fun fois2(x: Double, n: Int): Double {
        if (n > 1023) return x * 0x1p+1023 * deuxPuissance(n - 1023)
        if (n < -1022) return x * 0x1p-1022 * deuxPuissance(n + 1022)
        return x * deuxPuissance(n)
    }

    private fun exposant(x: Double): Int {
        val e = ((java.lang.Double.doubleToRawLongBits(x) ushr 52) and 0x7ffL).toInt()
        if (e != 0) return e - 1023
        return exposant(x * 0x1p+64) - 64
    }

    private fun decomposer(x: Double): Decomp {
        val ax = Math.abs(x)
        val e = Math.max(exposant(ax) - 52, -1074)
        return Decomp(fois2(ax, -e).toLong(), e)
    }

    private fun arrondiPair(v: Double): Double {
        val m = 0x1.8p+52
        return (v + m) - m
    }

    private fun resteProduit(a: Double, b: Double, p: Double): Double {
        val scinde = 134217729.0
        var t = scinde * a
        val ah = t - (t - a)
        val al = a - ah
        t = scinde * b
        val bh = t - (t - b)
        val bl = b - bh
        return ((ah * bh - p) + ah * bl + al * bh) + al * bl
    }

    private fun sommeRapide(a: Double, b: Double): DD {
        val s = a + b
        return DD(s, b - (s - a))
    }

    private fun sommeExacte(a: Double, b: Double): DD {
        val s = a + b
        val bb = s - a
        return DD(s, (a - (s - bb)) + (b - bb))
    }

    private fun sommeDD(xh: Double, xl: Double, yh: Double, yl: Double): DD {
        val s = xh + yh
        return DD(s, (xl + yl) + (yh - (s - xh)))
    }

    private fun produitDD(xh: Double, xl: Double, ch: Double, cl: Double): DD {
        val p = xh * ch
        return DD(p, (xh * cl + xl * ch) + resteProduit(xh, ch, p))
    }

    private fun produitDDRenorme(xh: Double, xl: Double, ch: Double, cl: Double): DD {
        val ahlh = ch * xl
        val alhh = cl * xh
        val ahhh = ch * xh
        val ahhl = resteProduit(ch, xh, ahhh) + alhh + ahlh
        val s = ahhh + ahhl
        return DD(s, ahhl - (s - ahhh))
    }

    private fun sommeDDAtan(xh: Double, xl: Double, ch: Double, cl: Double): DD {
        val s = xh + ch
        val d = s - xh
        return DD(s, ((ch - d) + (xh + (d - s))) + (xl + cl))
    }

    private fun quotientDD(ah: Double, al: Double, bh: Double, bl: Double): DD {
        val q = ah / bh
        val p = q * bh
        val reste = ((ah - p) - resteProduit(q, bh, p) + al) - q * bl
        return DD(q, reste / bh)
    }

    private fun racineDD(h: Double, l: Double): DD {
        val r = Math.sqrt(h)
        val p = r * r
        return DD(r, (((h - p) - resteProduit(r, r, p)) + l) * (0.5 / r))
    }

    private fun arrondiTeste(h: Double, l: Double, eps: Double): Double {
        val lb = h + (l - eps)
        val ub = h + (l + eps)
        return if (lb == ub) lb else Double.NaN
    }

    // ─── Constantes des chemins rapide et précis ─────────────────────────

    private val invPi = 0x1.45f306dc9c883p+12
    private val piH = -0x1.921fb54442d18p-13
    private val piL = -0x1.1a62633145c07p-67
    private val piL2 = 0x1.f1976b7ed8fbcp-123
    private val sinC3 = 0x1.55555553068fp-3
    private val cosC4 = 0x1.55555553bfd3p-5
    private val epsSin = 0x1.dep-64
    private val epsPrecis = 0x1p-97

    private val expS = 0x1.71547652b82fep+12
    private val expL2H = 0x1.62e42ffp-13
    private val expL2L = 0x1.718432a1b0e26p-47
    private val expL2LL = 0x1.9ff0342542fc3p-102
    private val expC2 = 0x1.55555557e54ffp-3
    private val expC3 = 0x1.55555553a12f4p-5
    private val expEps = 0x1.27p-62
    private val expMax = 0x1.62e42fefa39fp+9
    private val expMin = 0x1.74910d52d3052p+9
    private val expSous = -0x1.6232bdd7abcd2p+9

    private val logP = doubleArrayOf(0x1p+0, -0x1.ffffffffffffap-2, 0x1.555555554f4d8p-2, -0x1.0000000537df6p-2, 0x1.999a14758b084p-3, -0x1.55362255e0f63p-3)
    private val log2H = 0x1.62e42fefa38p-1
    private val log2L = 0x1.ef35793c7673p-45
    private val log2LL = 0x1.f97b57a079a19p-103
    private const val logRacine2: Long = 6369051672525773L
    private val logErr = 0x1.b8p-69
    private val logTiny = doubleArrayOf(-0x1p-1, 0x1.5555555555555p-2, -0x1.fffffffff7999p-3, 0x1.9999999a0bbcfp-3, -0x1.5555b5558ae3p-3, 0x1.24915abb06a9p-3)
    private val logTinyEps = 0x1.d1p-61
    private val logQ = doubleArrayOf(0x1.999999999999ap-3, -0x1.5555555555555p-3, 0x1.2492492492492p-3, -0x1.0000000000000p-3, 0x1.c71c71c71c71cp-4, -0x1.999999999999ap-4, 0x1.745d1745d1746p-4)

    private val atanCh = doubleArrayOf(0x1p+0, -0x1.555555555552bp-2, 0x1.9999999069c2p-3, -0x1.248d2c8444ac6p-3)
    private val atanCh2 = doubleArrayOf(-0x1.5555555555555p-2, 0x1.99999999998c1p-3, -0x1.249249176aecp-3, 0x1.c711fd121ae8p-4)
    private val atanPetit = 0x1.b21c475e6362ap-8
    private val atanGrand = 0x1.2ded8e34a9035p+7
    private val atanEnorme = 0x1.d02967c31cdb5p+53
    private val atanPi256H = 0x1.921fb54442dp-7
    private val atanPi256L = 0x1.8469898cc517p-55
    private val atanE = 0x4.8p-52
    private val atanEpsP = 0x1.6p-50
    private val atanEpsM = 0x1.6p-51
    private val atanRChH = doubleArrayOf(-0x1.5555555555555p-2, 0x1.999999999999ap-3, -0x1.2492492492492p-3)
    private val atanRChL = doubleArrayOf(-0x1.5555555555555p-56, -0x1.999999999bcb8p-57, -0x1.249242093c016p-57)
    private val atanRCl = doubleArrayOf(0x1.c71c71c71c71cp-4, -0x1.745d1745d1265p-4, 0x1.3b13b115bcbc4p-4, -0x1.1107c41ad3253p-4)
    private val atanRPi256_0 = 0x1.921fb54442dp-7
    private val atanRPi256_1 = 0x1.8469898cc518p-55
    private val atanRPi256_2 = -0x1.fc8f8cbb5bf8p-104

    private val grandPiH = 0x1.921fb54442d18p+1
    private val grandPiL = 0x1.1a62633145c07p-53
    private val demiPiH = 0x1.921fb54442d18p+0
    private val demiPiL = 0x1.1a62633145c07p-54
    private val demiPiL2 = -0x1.f1976b7ed8fbcp-110

    private val asinEpsGrand = 0x1.99p-52
    private val asinEpsPetit = 0x1.77p-52
    private val asinToutPetit = 0x1.7137449123ef6p-26
    private val acosEpsGrand = 0x1.8cp-52
    private val acosEpsPetit = 0x1.81p-52
    private val acosEps1 = 0x1.34p-79
    private val acosC = -0x1.5555555555555p-3
    private val acosRien = 0x1.cb3b3869747f4p-55

    private val expaChH = doubleArrayOf(
        0x1p+0, 0x1p-1, 0x1.5555555555555p-3, 0x1.5555555555555p-5,
        0x1.1111111111111p-7, 0x1.6c16c16da6973p-10, 0x1.a01a019eb7f31p-13
    )
    private val expaChL = doubleArrayOf(
        0x0p+0, 0x1.712f72ecec2cfp-99, 0x1.5555555554d07p-57, 0x1.55194d28275dap-59,
        0x1.12faa0e1c0f7bp-63, -0x1.4ba45ab25d2a3p-64, -0x1.9091d845ecd36p-67
    )

    // ─── Chemin lent : grands entiers en membres de 24 bits ──────────────

    private val ZERO = IntArray(0)
    private val UN_MOT = intArrayOf(1)

    private fun gNormaliser(a: IntArray, taille: Int = a.size): IntArray {
        var n = taille
        while (n > 0 && a[n - 1] == 0) n--
        if (n == 0) return ZERO
        return if (n == a.size) a else a.copyOf(n)
    }

    private fun gDepuis(n: Long): IntArray {
        if (n == 0L) return ZERO
        var v = n
        val r = IntArray(3)
        var k = 0
        while (v != 0L) {
            r[k++] = (v and MASK).toInt()
            v = v ushr 24
        }
        return if (k == 3) r else r.copyOf(k)
    }

    private fun gNombre(a: IntArray): Long {
        var v = 0L
        for (i in a.size - 1 downTo 0) v = (v shl 24) or (a[i].toLong() and MASK)
        return v
    }

    private fun gLongueur(a: IntArray): Int {
        if (a.isEmpty()) return 0
        return (a.size - 1) * 24 + (32 - Integer.numberOfLeadingZeros(a[a.size - 1]))
    }

    private fun gComparer(a: IntArray, b: IntArray): Int {
        if (a.size != b.size) return if (a.size < b.size) -1 else 1
        for (i in a.size - 1 downTo 0) {
            if (a[i] != b[i]) return if (a[i] < b[i]) -1 else 1
        }
        return 0
    }

    private fun gAjouter(a: IntArray, b: IntArray): IntArray {
        val n = Math.max(a.size, b.size)
        if (n == 0) return ZERO
        val r = IntArray(n + 1)
        var ret = 0
        for (i in 0 until n) {
            var t = (if (i < a.size) a[i] else 0) + (if (i < b.size) b[i] else 0) + ret
            ret = if (t >= BASE_I) 1 else 0
            if (ret != 0) t -= BASE_I
            r[i] = t
        }
        r[n] = ret
        return gNormaliser(r, if (ret != 0) n + 1 else n)
    }

    private fun gSoustraire(a: IntArray, b: IntArray): IntArray {
        if (a.isEmpty()) return ZERO
        val r = IntArray(a.size)
        var emp = 0
        for (i in 0 until a.size) {
            var t = a[i] - (if (i < b.size) b[i] else 0) - emp
            emp = if (t < 0) 1 else 0
            if (emp != 0) t += BASE_I
            r[i] = t
        }
        return gNormaliser(r)
    }

    private class GrandSigne(val v: IntArray, val neg: Boolean)

    private fun gEcart(a: IntArray, b: IntArray): GrandSigne =
        if (gComparer(a, b) >= 0) GrandSigne(gSoustraire(a, b), false) else GrandSigne(gSoustraire(b, a), true)

    private fun gGauche(a: IntArray, n: Int): IntArray {
        if (a.isEmpty()) return ZERO
        val m = n / 24
        val b = n - m * 24
        val r = IntArray(m + a.size + 1)
        if (b == 0) {
            for (i in 0 until a.size) r[m + i] = a[i]
            return gNormaliser(r)
        }
        var ret = 0L
        for (i in 0 until a.size) {
            val t = (a[i].toLong() shl b) or ret
            r[m + i] = (t and MASK).toInt()
            ret = t ushr 24
        }
        r[m + a.size] = ret.toInt()
        return gNormaliser(r)
    }

    private fun gDroite(a: IntArray, n: Int): IntArray {
        val m = n / 24
        if (m >= a.size) return ZERO
        val b = n - m * 24
        val rn = a.size - m
        val r = IntArray(rn)
        if (b == 0) {
            for (i in 0 until rn) r[i] = a[m + i]
            return gNormaliser(r)
        }
        val q = 24 - b
        val msk = (1 shl b) - 1
        for (i in 0 until rn) {
            val lo = a[m + i] ushr b
            val hi = if (m + i + 1 < a.size) ((a[m + i + 1] and msk) shl q) else 0
            r[i] = lo or hi
        }
        return gNormaliser(r)
    }

    private fun gMultiplier(a: IntArray, b: IntArray): IntArray {
        if (a.isEmpty() || b.isEmpty()) return ZERO
        val r = IntArray(a.size + b.size)
        for (i in 0 until a.size) {
            val ai = a[i].toLong()
            if (ai == 0L) continue
            var ret = 0L
            for (j in 0 until b.size) {
                val t = r[i + j].toLong() + ai * b[j].toLong() + ret
                r[i + j] = (t and MASK).toInt()
                ret = t ushr 24
            }
            r[i + b.size] = ret.toInt()
        }
        return gNormaliser(r)
    }

    private fun gFoisPetit(a: IntArray, k: Int): IntArray {
        if (a.isEmpty() || k == 0) return ZERO
        val r = IntArray(a.size + 1)
        var ret = 0L
        val ku = k.toLong() and 0xFFFFFFFFL
        for (i in 0 until a.size) {
            val t = a[i].toLong() * ku + ret
            r[i] = (t and MASK).toInt()
            ret = t ushr 24
        }
        r[a.size] = ret.toInt()
        return gNormaliser(r)
    }

    private fun gDiviserPetit(a: IntArray, k: Int): IntArray {
        if (a.isEmpty()) return ZERO
        val r = IntArray(a.size)
        var reste = 0L
        val ku = k.toLong() and 0xFFFFFFFFL
        for (i in a.size - 1 downTo 0) {
            val t = (reste shl 24) or a[i].toLong()
            val q = t / ku
            r[i] = q.toInt()
            reste = t - q * ku
        }
        return gNormaliser(r)
    }

    private fun gDiviser(a: IntArray, b: IntArray): IntArray {
        if (gComparer(a, b) < 0) return ZERO
        if (b.size == 1) return gDiviserPetit(a, b[0])
        val s = 24 - (gLongueur(b) - (b.size - 1) * 24)
        val v = gGauche(b, s)
        val u0 = gGauche(a, s)
        val n = v.size
        val u = if (u0.size < a.size + 1) u0.copyOf(a.size + 1) else u0.copyOf()
        val m = u.size - n - 1
        val q = IntArray(m + 1)
        val vh = v[n - 1].toLong()
        val vn = v[n - 2].toLong()
        for (j in m downTo 0) {
            val num = (u[j + n].toLong() shl 24) or u[j + n - 1].toLong()
            var qc = num / vh
            var rc = num - qc * vh
            while (qc >= BASE || qc * vn > (rc shl 24) + u[j + n - 2].toLong()) {
                qc -= 1L
                rc += vh
                if (rc >= BASE) break
            }
            var emp = 0
            var ret = 0L
            for (i in 0 until n) {
                val p = qc * v[i].toLong() + ret
                ret = p ushr 24
                var t = u[i + j] - (p and MASK).toInt() - emp
                emp = if (t < 0) 1 else 0
                if (emp != 0) t += BASE_I
                u[i + j] = t
            }
            val t = u[j + n] - ret.toInt() - emp
            if (t < 0) {
                u[j + n] = t + BASE_I
                qc -= 1L
                var r2 = 0
                for (i in 0 until n) {
                    var w = u[i + j] + v[i] + r2
                    r2 = if (w >= BASE_I) 1 else 0
                    if (r2 != 0) w -= BASE_I
                    u[i + j] = w
                }
                u[j + n] = (u[j + n] + r2) and 0xFFFFFF
            } else {
                u[j + n] = t
            }
            q[j] = qc.toInt()
        }
        return gNormaliser(q)
    }

    private fun gRacine(a: IntArray): IntArray {
        val L = gLongueur(a)
        if (L == 0) return ZERO
        val d = if (L > 52) 2 * ((L - 52) / 2) else 0
        val haut = gNombre(gDroite(a, d))
        var x = gGauche(gDepuis(Math.floor(Math.sqrt(haut.toDouble())).toLong() + 2L), d / 2)
        while (true) {
            val y = gDroite(gAjouter(x, gDiviser(a, x)), 1)
            if (gComparer(y, x) >= 0) return x
            x = y
        }
    }

    private fun gBit(a: IntArray, i: Int): Boolean {
        val m = i / 24
        if (m >= a.size) return false
        return ((a[m] ushr (i - m * 24)) and 1) != 0
    }

    private fun gBitsSous(a: IntArray, i: Int): Boolean {
        val m = i / 24
        val lim = Math.min(m, a.size)
        for (k in 0 until lim) if (a[k] != 0) return true
        if (m >= a.size) return false
        val b = i - m * 24
        return (a[m] and ((1 shl b) - 1)) != 0
    }

    private fun unGrand(S: Int): IntArray = gGauche(UN_MOT, S)
    private fun piG(S: Int): IntArray = gDroite(piGrand, BITS_CONSTANTES - S)
    private fun ln2G(S: Int): IntArray = gDroite(ln2Grand, BITS_CONSTANTES - S)
    private fun gMul(a: IntArray, b: IntArray, S: Int): IntArray = gDroite(gMultiplier(a, b), S)
    private fun gDiv(a: IntArray, b: IntArray, S: Int): IntArray = gDiviser(gGauche(a, S), b)

    private fun gArrondi(N: IntArray, S: Int): Double {
        val L = gLongueur(N)
        if (L == 0) return 0.0
        val e2 = L - 1 - S
        if (e2 > 1023) return Double.POSITIVE_INFINITY
        var u = Math.max(e2 - 52, -1074)
        val dec = S + u
        var q: Long
        if (dec <= 0) {
            q = gNombre(gGauche(N, -dec))
        } else {
            q = gNombre(gDroite(N, dec))
            if (gBit(N, dec - 1) && (gBitsSous(N, dec - 1) || (q and 1L) == 1L)) q += 1L
        }
        if (q == 9007199254740992L) {
            q = 4503599627370496L
            u += 1
            if (u + 52 > 1023) return Double.POSITIVE_INFINITY
        }
        return q.toDouble() * deuxPuissance(u)
    }

    private fun aEchelle(m: Long, e: Int, S: Int): IntArray {
        val d = e + S
        return if (d >= 0) gGauche(gDepuis(m), d) else gDroite(gDepuis(m), -d)
    }

    private fun gSigne(a: IntArray, na: Boolean, b: IntArray, nb: Boolean): GrandSigne {
        if (na == nb) return GrandSigne(gAjouter(a, b), na)
        val ec = gEcart(a, b)
        return GrandSigne(ec.v, if (ec.neg) nb else na)
    }

    private class Calcul(val N: IntArray, val S: Int, val E: IntArray, val negatif: Boolean)

    private fun arrondiSur(c: Calcul): Double {
        if (gComparer(c.N, c.E) <= 0) return Double.NaN
        val b = gArrondi(gSoustraire(c.N, c.E), c.S)
        val h = gArrondi(gAjouter(c.N, c.E), c.S)
        if (b != h) return Double.NaN
        return if (c.negatif) -b else b
    }

    private class GSinCosR(val s: IntArray, val c: IntArray, val e: Int)

    private fun gSinCos(R: IntArray, S: Int): GSinCosR {
        val R2 = gMul(R, R, S)
        var terme = R
        var s = R
        var n = 0
        var k = 1
        while (terme.isNotEmpty()) {
            terme = gDiviserPetit(gMul(terme, R2, S), 2 * k * (2 * k + 1))
            s = if ((k and 1) == 1) gSoustraire(s, terme) else gAjouter(s, terme)
            n++; k++
        }
        terme = unGrand(S)
        var c = terme
        var n2 = 0
        k = 1
        while (terme.isNotEmpty()) {
            terme = gDiviserPetit(gMul(terme, R2, S), (2 * k - 1) * (2 * k))
            c = if ((k and 1) == 1) gSoustraire(c, terme) else gAjouter(c, terme)
            n2++; k++
        }
        return GSinCosR(s, c, 3 * Math.max(n, n2) + 6)
    }

    private class GAtanR(val v: IntArray, val e: Int)

    private fun gAtanReduit(T0: IntArray, S: Int, Et: Double): GAtanR {
        var T = T0
        var E = Et
        val UN = unGrand(S)
        for (step in 0 until 3) {
            val r = gRacine(gGauche(gAjouter(UN, gMul(T, T, S)), S))
            T = gDiv(T, gAjouter(UN, r), S)
            E = E * 0.5 + 3.0
        }
        val T2 = gMul(T, T, S)
        var terme = T
        var somme = T
        var n = 0
        var k = 1
        while (terme.isNotEmpty()) {
            terme = gMul(terme, T2, S)
            val t = gDiviserPetit(terme, 2 * k + 1)
            somme = if ((k and 1) == 1) gSoustraire(somme, t) else gAjouter(somme, t)
            n++; k++
        }
        return GAtanR(gFoisPetit(somme, 8), 8 * (Math.ceil(E).toInt() + 2 * n + 4))
    }

    private class GLogR(val v: IntArray, val neg: Boolean, val e: Int)

    private fun gLog(x: Double, S: Int): GLogR {
        val dec = decomposer(x)
        val L = gLongueur(gDepuis(dec.m))
        var E2 = dec.e + L - 1
        var U = aEchelle(dec.m, -(L - 1), S)
        if (gComparer(gMultiplier(U, U), unGrand(2 * S + 1)) > 0) {
            U = gDroite(U, 1)
            E2 += 1
        }
        val UN = unGrand(S)
        val ec = gEcart(U, UN)
        val T = gDiv(ec.v, gAjouter(U, UN), S)
        val T2 = gMul(T, T, S)
        var terme = T
        var somme = T
        var n = 0
        var k = 1
        while (terme.isNotEmpty()) {
            terme = gMul(terme, T2, S)
            somme = gAjouter(somme, gDiviserPetit(terme, 2 * k + 1))
            n++; k++
        }
        val ae2 = Math.abs(E2)
        val sg = gSigne(gFoisPetit(somme, 2), ec.neg, gFoisPetit(ln2G(S), ae2), E2 < 0)
        return GLogR(sg.v, sg.neg, 4 * n + 3 * ae2 + 12)
    }

    private fun gExp(Z: IntArray, zNeg: Boolean, T: Int, S: Int): Calcul {
        val L = gLongueur(Z)
        val d = Math.max(0, L - 53)
        val zd = fois2(gNombre(gDroite(Z, d)).toDouble(), d - T)
        val k = Math.floor((if (zNeg) -zd else zd) / 0.6931471805599453 + 0.5).toInt()
        val ak = Math.abs(k)
        val sg = gSigne(Z, zNeg, gFoisPetit(ln2G(T), ak), k > 0)
        val R = gDroite(sg.v, T - S)
        var terme = unGrand(S)
        var somme = terme
        var n = 0
        var i = 1
        while (terme.isNotEmpty()) {
            terme = gDiviserPetit(gMul(terme, R, S), i)
            somme = if (sg.neg && (i and 1) == 1) gSoustraire(somme, terme) else gAjouter(somme, terme)
            n++; i++
        }
        return Calcul(somme, S - k, gDepuis((2 * n + 8).toLong()), false)
    }

    private const val F_SIN = 0
    private const val F_COS = 1
    private const val F_TAN = 2
    private const val F_ASIN = 3
    private const val F_ACOS = 4
    private const val F_ATAN = 5
    private const val F_EXP = 6
    private const val F_LOG = 7
    private const val F_ATAN2 = 8
    private const val F_POW = 9

    private fun calculer(f: Int, x: Double, y: Double, P: Int): Calcul {
        when (f) {
            F_EXP -> {
                val S = P + 64; val T = S + 24
                val dec = decomposer(x)
                var X = aEchelle(dec.m, dec.e, T)
                if (x < 0) X = gAjouter(X, UN_MOT)
                return gExp(X, x < 0, T, S)
            }
            F_LOG -> {
                val S = P + 128
                val lr = gLog(x, S)
                return Calcul(lr.v, S, gDepuis(lr.e.toLong()), lr.neg)
            }
            F_POW -> {
                val S = P + 64; val T = S + 24
                val dec = decomposer(y)
                val ly = gLongueur(gDepuis(dec.m))
                val SL = Math.max(T + dec.e + ly + 16, 96)
                val lr = gLog(x, SL)
                val d = SL - dec.e - T
                val Z = gDroite(gMultiplier(gDepuis(dec.m), lr.v), d)
                return gExp(Z, lr.neg != (y < 0), T, S)
            }
            F_SIN, F_COS, F_TAN -> {
                val dec = decomposer(x)
                val ex = exposant(x)
                val S = P + 128 + Math.max(0, -ex)
                val W = S + Math.max(0, ex + 2) + 24
                val P2 = gDroite(piG(W), 1)
                val XW = aEchelle(dec.m, dec.e, W)
                val q = gDiviser(gAjouter(gGauche(XW, 1), P2), gGauche(P2, 1))
                val rw = gEcart(XW, gMultiplier(q, P2))
                val R = gDroite(rw.v, W - S)
                val sc = gSinCos(R, S)
                val E = sc.e + 2
                val quad = (if (q.isEmpty()) 0 else q[0]) and 3
                val sn: IntArray; val sNeg: Boolean; val cn: IntArray; val cNeg: Boolean
                when (quad) {
                    0 -> { sn = sc.s; sNeg = rw.neg;  cn = sc.c; cNeg = false }
                    1 -> { sn = sc.c; sNeg = false;   cn = sc.s; cNeg = !rw.neg }
                    2 -> { sn = sc.s; sNeg = !rw.neg; cn = sc.c; cNeg = true }
                    else -> { sn = sc.c; sNeg = true; cn = sc.s; cNeg = rw.neg }
                }
                if (f == F_SIN) return Calcul(sn, S, gDepuis(E.toLong()), sNeg != (x < 0))
                if (f == F_COS) return Calcul(cn, S, gDepuis(E.toLong()), cNeg)
                val Eg = gDepuis(E.toLong())
                if (gComparer(cn, Eg) <= 0) return Calcul(UN_MOT, S, intArrayOf(2), false)
                val t = gDiv(sn, cn, S)
                val Et = gAjouter(gDiviser(gAjouter(gGauche(Eg, S), gFoisPetit(t, E)), gSoustraire(cn, Eg)), intArrayOf(2))
                return Calcul(t, S, Et, (sNeg != cNeg) != (x < 0))
            }
            F_ATAN -> {
                val dec = decomposer(x)
                val ex = exposant(x)
                if (ex < 0) {
                    val S = P + 64 + Math.max(0, -ex)
                    val ar = gAtanReduit(aEchelle(dec.m, dec.e, S), S, 0.0)
                    return Calcul(ar.v, S, gDepuis(ar.e.toLong()), x < 0)
                }
                val S = P + 64
                val ar = gAtanReduit(gDiviser(unGrand(2 * S), aEchelle(dec.m, dec.e, S)), S, 1.0)
                return Calcul(gSoustraire(gDroite(piG(S), 1), ar.v), S, gDepuis((ar.e + 2).toLong()), x < 0)
            }
            F_ASIN, F_ACOS -> {
                val dec = decomposer(x)
                val ex = exposant(x)
                val S = P + 64 + Math.max(0, -ex)
                val Ax = aEchelle(dec.m, dec.e, S)
                val A2 = gMultiplier(Ax, Ax)
                val C = gRacine(gSoustraire(unGrand(2 * S), A2))
                val demiPi = gDroite(piG(S), 1)
                val pres = gComparer(gGauche(A2, 1), unGrand(2 * S)) <= 0
                val ar = if (pres) gAtanReduit(gDiv(Ax, C, S), S, 3.0) else gAtanReduit(gDiv(C, Ax, S), S, 3.0)
                if (f == F_ASIN) {
                    return if (pres) Calcul(ar.v, S, gDepuis(ar.e.toLong()), x < 0)
                    else Calcul(gSoustraire(demiPi, ar.v), S, gDepuis((ar.e + 2).toLong()), x < 0)
                }
                val acosAbs = if (pres) gSoustraire(demiPi, ar.v) else ar.v
                return if (x < 0) Calcul(gSoustraire(piG(S), acosAbs), S, gDepuis((ar.e + 6).toLong()), false)
                else Calcul(acosAbs, S, gDepuis((ar.e + 2).toLong()), false)
            }
            else -> {
                val dy = decomposer(x)
                val dx = decomposer(y)
                val petit = Math.abs(x) <= Math.abs(y)
                val nm = if (petit) dy.m else dx.m
                val dm = if (petit) dx.m else dy.m
                val ne = if (petit) dy.e else dx.e
                val de = if (petit) dx.e else dy.e
                val logRap = gLongueur(gDepuis(nm)) + ne - (gLongueur(gDepuis(dm)) + de)
                val S = P + 64 + (if (y > 0) Math.max(0, -logRap) else 0)
                val d = ne - de + S
                val T = if (d >= 0) gDiviser(gGauche(gDepuis(nm), d), gDepuis(dm)) else gDiviser(gDepuis(nm), gGauche(gDepuis(dm), -d))
                val ar = gAtanReduit(T, S, 1.0)
                val a = if (petit) ar.v else gSoustraire(gDroite(piG(S), 1), ar.v)
                val v = if (y > 0) a else gSoustraire(piG(S), a)
                return Calcul(v, S, gDepuis((ar.e + 6).toLong()), x < 0)
            }
        }
    }

    private fun ziv(f: Int, x: Double, y: Double): Double {
        var P = 160
        while (true) {
            val c = calculer(f, x, y, P)
            val r = arrondiSur(c)
            if (!r.isNaN() || P >= 2560) {
                return if (r.isNaN()) (if (c.negatif) -gArrondi(c.N, c.S) else gArrondi(c.N, c.S)) else r
            }
            P *= 2
        }
    }

    // ─── sin, cos, tan ───────────────────────────────────────────────────

    private class SinCosR(val sh: Double, val sl: Double, val ch: Double, val cl: Double, val impair: Int)
    private class SinCosP(val sh: Double, val sl: Double, val ch: Double, val cl: Double, val smag: Double, val cmag: Double)

    private fun sinCosRapides(ax: Double): SinCosR {
        val k = arrondiPair(invPi * ax)
        val ph = k * piH
        val rh = (ax + ph) + resteProduit(k, piH, ph)
        val rl = k * piL
        val r = rh + rl
        val r2 = r * r
        val ku = k.toLong()
        val impair = ((ku ushr 14) and 1L).toInt()
        val i1 = (4L * ((ku ushr 7) and 127L)).toInt()
        val i2 = (4L * (ku and 127L)).toInt()
        val s1 = produitDD(u1[i1], u1[i1 + 1], u2[i2 + 2], u2[i2 + 3])
        val s2 = produitDD(u2[i2], u2[i2 + 1], u1[i1 + 2], u1[i1 + 3])
        val S = sommeDD(s1.h, s1.l, s2.h, s2.l)
        val c1 = produitDD(u1[i1 + 2], u1[i1 + 3], u2[i2 + 2], u2[i2 + 3])
        val c2 = produitDD(u2[i2], u2[i2 + 1], u1[i1], u1[i1 + 1])
        val C2 = sommeDD(c1.h, c1.l, -c2.h, -c2.l)
        val Ch = u1[i1 + 2] * u2[i2 + 2] - u1[i1] * u2[i2]
        val Sh2 = u1[i1] * u2[i2 + 2] + u1[i1 + 2] * u2[i2]
        val sh = r * (1.0 - sinC3 * r2)
        val ch = r2 * (-0.5 + cosC4 * r2)
        return SinCosR(S.h, S.l + S.h * ch + Ch * sh, C2.h, C2.l + C2.h * ch - Sh2 * sh, impair)
    }

    private fun sinCosPrecis(ax: Double): SinCosP {
        val k = arrondiPair(invPi * ax)
        val ph = k * piH
        val rh = (ax + ph) + resteProduit(k, piH, ph)
        val qh = k * piL
        val ql = resteProduit(k, piL, qh)
        val r0 = sommeExacte(rh, qh)
        val rr0 = sommeRapide(r0.h, r0.l + (ql + k * piL2))
        val rr = rr0.h; val rl = rr0.l
        val r2h = rr * rr
        val r2l = resteProduit(rr, rr, r2h) + 2.0 * rr * rl
        var v = r2h * (0.008333333333333333 - r2h * 0.0001984126984126984)
        var t = sommeRapide(-0.16666666666666666, v)
        var u = produitDD(r2h, r2l, t.h, t.l - 9.25185853854297e-18)
        val w = produitDD(rr, rl, u.h, u.l)
        val S = sommeDD(rr, rl, w.h, w.l)
        v = r2h * (0.041666666666666664 - r2h * 0.001388888888888889)
        t = sommeRapide(-0.5, v)
        u = produitDD(r2h, r2l, t.h, t.l)
        val C = sommeDD(1.0, 0.0, u.h, u.l)
        val ku = k.toLong()
        val i1 = (4L * ((ku ushr 7) and 127L)).toInt()
        val i2 = (4L * (ku and 127L)).toInt()
        val a = produitDD(u1[i1], u1[i1 + 1], u2[i2 + 2], u2[i2 + 3])
        val b = produitDD(u1[i1 + 2], u1[i1 + 3], u2[i2], u2[i2 + 1])
        val ST = sommeExacte(a.h, b.h)
        val STl = ST.l + (a.l + b.l)
        val c = produitDD(u1[i1 + 2], u1[i1 + 3], u2[i2 + 2], u2[i2 + 3])
        val d = produitDD(u1[i1], u1[i1 + 1], u2[i2], u2[i2 + 1])
        val CT = sommeExacte(c.h, -d.h)
        val CTl = CT.l + (c.l - d.l)
        val p1 = produitDD(ST.h, STl, C.h, C.l)
        val p2 = produitDD(CT.h, CTl, S.h, S.l)
        val ps0 = sommeExacte(p1.h, p2.h)
        val smag = Math.abs(p1.h) + Math.abs(p2.h)
        val q1 = produitDD(CT.h, CTl, C.h, C.l)
        val q2 = produitDD(ST.h, STl, S.h, S.l)
        val pc0 = sommeExacte(q1.h, -q2.h)
        val cmag = Math.abs(q1.h) + Math.abs(q2.h)
        val ps = sommeRapide(ps0.h, ps0.l + (p1.l + p2.l))
        val pc = sommeRapide(pc0.h, pc0.l + (q1.l - q2.l))
        var psh = ps.h; var psl = ps.l; var pch = pc.h; var pcl = pc.l
        if (((ku ushr 14) and 1L) == 1L) { psh = -psh; psl = -psl; pch = -pch; pcl = -pcl }
        return SinCosP(psh, psl, pch, pcl, smag, cmag)
    }

    private fun epsPrecisSC(mag: Double): Double = epsPrecis * mag + 2.4e-35

    private fun sinPetitPrecis(x: Double): Double {
        val c0 = -0x1.5555555555555p-3; val c1 = -0x1.55554b00de7e8p-57; val c2 = 0x1.111111110848p-7
        val x2h = x * x
        val x2l = resteProduit(x, x, x2h)
        var r = sommeRapide(c0, c2 * x2h + c1)
        r = produitDD(r.h, r.l, x2h, x2l)
        r = produitDD(r.h, r.l, x, 0.0)
        val s = sommeRapide(x, r.h)
        return arrondiTeste(s.h, r.l + s.l, Math.abs(x) * epsPrecis)
    }

    private val sinPA = doubleArrayOf(-0x1.5555555555555p-3, 0x1.1111111111111p-7, -0x1.a01a01a01a01ap-13, 0x1.71de3a556c734p-19)
    private val tanPA = doubleArrayOf(0x1.5555555555555p-2, 0x1.1111111111111p-3, 0x1.ba1ba1ba1ba1cp-5, 0x1.664f4882c10fap-6, 0x1.226e355e6c23dp-7)

    private fun petitArgument(x: Double, P: DoubleArray): Double {
        val x2 = x * x
        var p = P[P.size - 1]
        for (i in P.size - 2 downTo 0) p = P[i] + x2 * p
        val f = (x * x2) * p
        val e = Math.abs(f) * 0x1p-49
        val ub = (f + e) + x
        val lb = (f - e) + x
        return if (ub == lb) ub else Double.NaN
    }

    fun sinus(x: Double): Double {
        val ax = Math.abs(x)
        if (!(ax < Double.POSITIVE_INFINITY)) return Double.NaN
        if (ax < 0x1p-26) return x
        if (ax < 0.03125) {
            var r = petitArgument(x, sinPA)
            if (!r.isNaN()) return r
            if (ax < 0x1p-16) {
                r = sinPetitPrecis(x)
            } else {
                val p = sinCosPrecis(ax)
                r = arrondiTeste(p.sh, p.sl, epsPrecisSC(p.smag))
                if (!r.isNaN() && x < 0) r = -r
            }
            if (!r.isNaN()) return r
        } else if (ax < 2147483648.0) {
            val q = sinCosRapides(ax)
            val neg = (x < 0) != (q.impair == 1)
            var r = arrondiTeste(q.sh, q.sl, epsSin)
            if (!r.isNaN()) return if (neg) -r else r
            val p = sinCosPrecis(ax)
            r = arrondiTeste(p.sh, p.sl, epsPrecisSC(p.smag))
            if (!r.isNaN()) return if (x < 0) -r else r
        }
        return ziv(F_SIN, x, 0.0)
    }

    fun cosinus(x: Double): Double {
        val ax = Math.abs(x)
        if (!(ax < Double.POSITIVE_INFINITY)) return Double.NaN
        if (ax < 0x1p-27) return 1.0
        if (ax < 2147483648.0) {
            val q = sinCosRapides(ax)
            var r = arrondiTeste(q.ch, q.cl, epsSin)
            if (!r.isNaN()) return if (q.impair == 1) -r else r
            val p = sinCosPrecis(ax)
            r = arrondiTeste(p.ch, p.cl, epsPrecisSC(p.cmag))
            if (!r.isNaN()) return r
        }
        return ziv(F_COS, x, 0.0)
    }

    fun tangente(x: Double): Double {
        val ax = Math.abs(x)
        if (!(ax < Double.POSITIVE_INFINITY)) return Double.NaN
        if (ax < 0x1p-27) return x
        if (ax < 0.03125) {
            val r = petitArgument(x, tanPA)
            if (!r.isNaN()) return r
        }
        if (ax < 2147483648.0) {
            if (ax >= 0.03125) {
                val q = sinCosRapides(ax)
                val n = sommeExacte(q.sh, q.sl)
                val d = sommeExacte(q.ch, q.cl)
                val t = quotientDD(n.h, n.l, d.h, d.l)
                val eps = ((epsSin + Math.abs(t.h) * epsSin) / Math.abs(d.h)) * 1.0000001 + Math.abs(t.h) * 0x1p-100
                val r = arrondiTeste(t.h, t.l, eps)
                if (!r.isNaN()) return if (x < 0) -r else r
            }
            val p = sinCosPrecis(ax)
            val t = quotientDD(p.sh, p.sl, p.ch, p.cl)
            val es = epsPrecisSC(p.smag); val ec = epsPrecisSC(p.cmag)
            val eps = ((es + Math.abs(t.h) * ec) / Math.abs(p.ch)) * 1.0000001 + Math.abs(t.h) * 0x1p-100
            val r = arrondiTeste(t.h, t.l, eps)
            if (!r.isNaN()) return if (x < 0) -r else r
        }
        return ziv(F_TAN, x, 0.0)
    }

    // ─── exp ─────────────────────────────────────────────────────────────

    fun exponentielle(x: Double): Double {
        val ax = Math.abs(x)
        if (ax <= 0x1p-54) return 1.0 + x
        if (x.isNaN()) return Double.NaN
        if (ax >= expMax) {
            if (ax == Double.POSITIVE_INFINITY) return if (x < 0) 0.0 else Double.POSITIVE_INFINITY
            if (x > 0) return Double.POSITIVE_INFINITY
            if (ax >= expMin) return 0.0
        }
        val t = arrondiPair(x * expS)
        val ie = Math.floor(t / 4096.0).toInt()
        val tMod = (t.toLong() - ie.toLong() * 4096L).toInt()
        val i0 = 2 * (tMod ushr 6)
        val i1 = 2 * (tMod and 63)
        val thl = produitDD(t0[i0 + 1], t0[i0], t1[i1 + 1], t1[i1])
        val dx = (x - expL2H * t) + expL2L * t
        val dx2 = dx * dx
        val p = (1.0 + dx * 0.5) + dx2 * (expC2 + dx * expC3)
        var fh = thl.h
        var fl = thl.l + (thl.h * dx) * p
        if (x < expSous) {
            val c2 = deuxPuissance(-ie - 1022)
            val s = sommeRapide(c2, fh)
            fh = s.h; fl += s.l
            val ub = fh + (fl + expEps)
            val lb = fh + (fl - expEps)
            if (ub != lb) return ziv(F_EXP, x, 0.0)
            return (lb - c2) * deuxPuissance(ie + 64) * 0x1p-64
        }
        val ub = fh + (fl + expEps)
        val lb = fh + (fl - expEps)
        if (ub != lb) return ziv(F_EXP, x, 0.0)
        return if (ie > 1023) lb * deuxPuissance(ie - 1) * 2.0 else lb * deuxPuissance(ie)
    }

    // ─── log ─────────────────────────────────────────────────────────────

    private fun logMinuscule(x: Double): Double {
        if (x == 1.0) return 0.0
        val r = x - 1.0; val r2 = r * r
        val p6 = logTiny[4] + r * logTiny[5]
        val p4 = (logTiny[2] + r * logTiny[3]) + r2 * p6
        val p2 = (logTiny[0] + r * logTiny[1]) + r2 * p4
        val hl = sommeRapide(r, r2 * p2)
        val lb = hl.h + (hl.l - logTinyEps * r)
        val ub = hl.h + (hl.l + logTinyEps * r)
        if (lb == ub) return lb
        return ziv(F_LOG, x, 0.0)
    }

    fun logarithme(x: Double): Double {
        if (!(x > 0)) return if (x == 0.0) Double.NEGATIVE_INFINITY else Double.NaN
        if (x == Double.POSITIVE_INFINITY) return Double.POSITIVE_INFINITY
        if (x >= 0.998046875 && x < 1.001953125) return logMinuscule(x)
        var e = exposant(x)
        val m = fois2(x, 52 - e).toLong()
        val c = if (m >= logRacine2) 1 else 0
        e += c
        val i = (m ushr (if (c != 0) 44 else 43)).toInt()
        val y = (m.toDouble() * 0x1p-52) * (if (c != 0) 0.5 else 1.0)
        val j = i - 362
        val r = inverse[j]
        val l1 = logInv[2 * j]; val l2 = logInv[2 * j + 1]
        val ry = r * y
        val z = (ry - 1.0) + resteProduit(r, y, ry)
        val z2 = z * z
        val p45 = logP[5] * z + logP[4]
        val p23 = logP[3] * z + logP[2]
        val ph = ((p45 * z2 + p23) * z + logP[1]) * z2
        val ee = e.toDouble()
        val hl0 = sommeRapide(ee * log2H + l1, z)
        val l = ee * log2L + (ph + (hl0.l + l2))
        val gauche = hl0.h + (l - logErr)
        val droite = hl0.h + (l + logErr)
        if (gauche == droite) return gauche
        return ziv(F_LOG, x, 0.0)
    }

    // ─── atan, atan2 ─────────────────────────────────────────────────────

    private fun indiceAtan(ax: Double): Int {
        val haut = (java.lang.Double.doubleToRawLongBits(ax) ushr 32).toInt()
        val ic = 3 * ((haut ushr 19) - 2030)
        val ut = ((haut ushr 3) and 0xffff).toLong()
        val ut2 = (ut * ut) ushr 16
        return Math.floor((atanC[ic] * 65536.0 + ut.toDouble() * atanC[ic + 1] - ut2.toDouble() * atanC[ic + 2]) / 33554432.0).toInt()
    }

    private fun atanMorceaux(x: Double): DDD {
        val ax = Math.abs(x)
        val sgn = if (x < 0) -1.0 else 1.0
        val aH: Double; var aL: Double; val h: Double
        if (ax > atanGrand) {
            aH = sgn * demiPiH; aL = sgn * demiPiL; h = -1.0 / x
        } else {
            val i = indiceAtan(ax)
            val ta = sgn * atanA[2 * i]
            val id = sgn * i.toDouble()
            aL = sgn * atanA[2 * i + 1] + atanPi256L * id
            h = (x - ta) / (1.0 + x * ta)
            aH = atanPi256H * id
        }
        val h2 = h * h; val h4 = h2 * h2
        val f = (atanCh[0] + h2 * atanCh[1]) + h4 * (atanCh[2] + h2 * atanCh[3])
        aL = h * f + aL
        return DDD(aH, aL, h * atanE)
    }

    private fun atanPrecis(qh: Double, ql: Double): DDD {
        val i = if (qh < atanPetit) 0 else indiceAtan(qh)
        val h: Double; val hl: Double
        if (i == 0) {
            h = qh; hl = ql
        } else {
            val ta = atanA[2 * i]
            val zta = qh * ta
            val ztal = resteProduit(qh, ta, zta) + ql * ta
            val zm = sommeExacte(qh - ta, ql)
            val v = 1.0 + zta
            val dv = 1.0 - v
            val ev = (dv + zta) - ((dv + v) - 1.0) + ztal
            val r = 1.0 / v
            val rv = r * v
            val rl = (((1.0 - rv) - resteProduit(r, v, rv)) - ev * r) * r
            h = r * zm.h
            hl = resteProduit(r, zm.h, h) + rl * zm.h + r * zm.l
        }
        val h2p = produitDDRenorme(h, hl, h, hl)
        val h4 = h2p.h * h2p.h
        val h3p = produitDDRenorme(h, hl, h2p.h, h2p.l)
        var fl = h2p.h * ((atanRCl[0] + h2p.h * atanRCl[1]) + h4 * (atanRCl[2] + h2p.h * atanRCl[3]))
        var ch = atanRChH[2] + fl
        var cll = (atanRChH[2] - ch) + fl + atanRChL[2]
        for (k in 1 downTo 0) {
            val pr = produitDDRenorme(h2p.h, h2p.l, ch, cll)
            val th = pr.h + atanRChH[k]
            val tl = (atanRChH[k] - th) + pr.h
            ch = th
            cll = pr.l + tl + atanRChL[k]
        }
        val fp = produitDDRenorme(h3p.h, h3p.l, ch, cll)
        val ah: Double; var al: Double; var at: Double
        if (i == 0) {
            ah = h; al = fp.h; at = fp.l + hl
        } else {
            val df = atanA[2 * i + 1]
            val id = i.toDouble()
            ah = atanRPi256_0 * id; al = atanRPi256_1 * id; at = atanRPi256_2 * id
            var s = sommeDDAtan(al, at, df, 0.0); al = s.h; at = s.l
            s = sommeDDAtan(al, at, h, hl); al = s.h; at = s.l
            s = sommeDDAtan(al, at, fp.h, fp.l); al = s.h; at = s.l
        }
        val v0 = sommeRapide(ah, al)
        val v1 = sommeExacte(v0.l, at)
        return DDD(v0.h, v1.h + v1.l, Math.abs(ah) + Math.abs(al) + Math.abs(h))
    }

    fun arcTangente(x: Double): Double {
        val ax = Math.abs(x)
        if (x.isNaN()) return Double.NaN
        if (ax < atanPetit) {
            if (ax < 0x1p-27) return x
            val x2 = x * x; val x3 = x * x2; val x4 = x2 * x2
            val f = x3 * ((atanCh2[0] + x2 * atanCh2[1]) + x4 * (atanCh2[2] + x2 * atanCh2[3]))
            val ub = (f + f * atanEpsP) + x
            val lb = (f - f * atanEpsM) + x
            if (ub == lb) return ub
            val d = atanPrecis(ax, 0.0)
            val r = arrondiTeste(d.a, d.b, epsPrecis * d.c)
            if (!r.isNaN()) return if (x < 0) -r else r
            return ziv(F_ATAN, x, 0.0)
        }
        if (ax >= atanEnorme) return if (x < 0) -(demiPiH + demiPiL) else demiPiH + demiPiL
        val a = atanMorceaux(x)
        val ub = (a.b + a.c) + a.a
        val lb = (a.b - a.c) + a.a
        if (ub == lb) return ub
        if (ax <= 1.0) {
            val d = atanPrecis(ax, 0.0)
            val r = arrondiTeste(d.a, d.b, epsPrecis * d.c)
            if (!r.isNaN()) return if (x < 0) -r else r
        } else {
            val qh = 1.0 / ax
            val p = qh * ax
            val ql = ((1.0 - p) - resteProduit(qh, ax, p)) / ax
            val d = atanPrecis(qh, ql)
            val he = sommeRapide(demiPiH, -d.a)
            val l = he.l + (demiPiL - d.b) + demiPiL2
            val r = arrondiTeste(he.h, l, epsPrecis * (d.c + demiPiH))
            if (!r.isNaN()) return if (x < 0) -r else r
        }
        return ziv(F_ATAN, x, 0.0)
    }

    private fun quotientMinuscule(num: Double, den: Double): Double {
        val en = exposant(num); val ed = exposant(den)
        val nn = fois2(num, -en); val dd = fois2(den, -ed)
        val qh = nn / dd
        val ph = qh * dd
        val reste = (nn - ph) - resteProduit(qh, dd, ph)
        val E = en - ed
        val eq = E + exposant(qh)
        if (eq >= -1022) return fois2(qh, E)
        if (eq < -1076) return 0.0
        val a = qh * deuxPuissance(1074 + E)
        val fl = Math.floor(a)
        val f = a - fl
        val n = if (f > 0.5 || (f == 0.5 && reste > 0)) fl + 1.0 else fl
        return n * 0x1p-1074
    }

    fun arcTangente2(y: Double, x: Double): Double {
        if (x.isNaN() || y.isNaN()) return Double.NaN
        val neg = (java.lang.Double.doubleToRawLongBits(y) ushr 63) != 0L
        val ax = Math.abs(x); val ay = Math.abs(y)
        if (ay == 0.0) return if ((java.lang.Double.doubleToRawLongBits(x) ushr 63) == 0L) y else (if (neg) -grandPiH else grandPiH)
        if (ax == 0.0) return if (neg) -demiPiH else demiPiH
        if (ay == Double.POSITIVE_INFINITY) {
            val v = if (ax == Double.POSITIVE_INFINITY) (if (x > 0) grandPiH * 0.25 else 2.356194490192345) else demiPiH
            return if (neg) -v else v
        }
        if (ax == Double.POSITIVE_INFINITY) {
            val v = if (x > 0) 0.0 else grandPiH
            return if (neg) -v else v
        }
        val echange = ay > ax
        val num = if (echange) ax else ay
        val den = if (echange) ay else ax
        if (exposant(num) - exposant(den) <= -62) {
            if (!echange && x > 0) { val r = quotientMinuscule(num, den); return if (neg) -r else r }
            val q = num / den
            val oh = if (echange) demiPiH else grandPiH
            val ol = if (echange) demiPiL else grandPiL
            val sq = if (echange) (if (x > 0) -1.0 else 1.0) else -1.0
            val he = sommeRapide(oh, sq * q)
            val r = arrondiTeste(he.h, he.l + ol, Math.abs(q) * 0x1p-52 + 1e-31)
            if (!r.isNaN()) return if (neg) -r else r
            return ziv(F_ATAN2, y, x)
        }
        val k = if (den > 1e150) 0x1p-970 else if (den < 1e-150) 0x1p+104 else 1.0
        val nn = num * k; val dd = den * k
        val qh = nn / dd
        val ph = qh * dd
        val ql = ((nn - ph) - resteProduit(qh, dd, ph)) / dd
        val ah: Double; val al: Double; val e: Double
        if (qh < atanPetit) {
            val q2 = qh * qh
            val f = qh * q2 * ((atanCh2[0] + q2 * atanCh2[1]) + q2 * q2 * (atanCh2[2] + q2 * atanCh2[3]))
            ah = qh; al = f + ql
            e = Math.abs(f) * atanEpsP + Math.abs(ql) * (q2 + 0x1p-52) + qh * 1.2e-32
        } else {
            val m = atanMorceaux(qh)
            ah = m.a; al = m.b + ql / (1.0 + qh * qh)
            e = Math.abs(m.c) + Math.abs(ql) * 0x1p-52 + Math.abs(al) * 0x1p-53
        }
        var oh = 0.0; var ol = 0.0; var sgn = 1.0
        if (echange) { oh = demiPiH; ol = demiPiL; sgn = -1.0 }
        if (x < 0) { oh = grandPiH - oh; ol = grandPiL - ol; sgn = -sgn }
        var hb = sommeExacte(oh, sgn * ah)
        var l = hb.l + (ol + sgn * al)
        var r = arrondiTeste(hb.h, l, e + Math.abs(l) * 0x1p-53 + (if (oh != 0.0) 2e-32 else 0.0))
        if (!r.isNaN()) return if (neg) -r else r
        val d = atanPrecis(qh, ql)
        hb = sommeExacte(oh, sgn * d.a)
        l = hb.l + (ol + sgn * d.b)
        r = arrondiTeste(hb.h, l, epsPrecis * (d.c + Math.abs(oh)) + (if (oh != 0.0) 1e-32 else 0.0))
        if (!r.isNaN()) return if (neg) -r else r
        return ziv(F_ATAN2, y, x)
    }

    // ─── asin, acos ──────────────────────────────────────────────────────

    private fun asinAcosPrecis(x: Double, acos: Boolean): Double {
        val ax = Math.abs(x)
        if (ax <= 0.5) {
            val p = ax * ax
            val d = sommeRapide(1.0, -p)
            val dl = d.l - resteProduit(ax, ax, p)
            val c = racineDD(d.h, dl)
            val q = quotientDD(ax, 0.0, c.h, c.l)
            val r = atanPrecis(q.h, q.l)
            if (!acos) return arrondiTeste(r.a, r.b, epsPrecis * r.c) * (if (x < 0) -1.0 else 1.0)
            val sg = if (x < 0) 1.0 else -1.0
            val hb = sommeExacte(demiPiH, sg * r.a)
            return arrondiTeste(hb.h, hb.l + (demiPiL + sg * r.b), epsPrecis * (r.c + demiPiH) + 1e-32)
        }
        val n = 1.0 - ax
        val d = sommeExacte(1.0, ax)
        val q = quotientDD(n, 0.0, d.h, d.l)
        val t = racineDD(q.h, q.l)
        val r = atanPrecis(t.h, t.l)
        val a2h = 2.0 * r.a; val a2l = 2.0 * r.b
        if (acos && x > 0) return arrondiTeste(a2h, a2l, 2.0 * epsPrecis * r.c)
        if (acos) {
            val hb = sommeRapide(grandPiH, -a2h)
            return arrondiTeste(hb.h, hb.l + (grandPiL - a2l), 2.0 * epsPrecis * r.c + epsPrecis * grandPiH + 1e-31)
        }
        val hb = sommeRapide(demiPiH, -a2h)
        return arrondiTeste(hb.h, hb.l + (demiPiL - a2l), 2.0 * epsPrecis * r.c + epsPrecis * demiPiH + 1e-32) * (if (x < 0) -1.0 else 1.0)
    }

    private fun asinNoyau(z: Double, zl: Double, t: Double, jd: Int, f0h: Double, f0l: Double, eps: Double): Double {
        val j = 8 * jd
        val t2 = t * t
        val d = t * ((asinCC[j + 2] + t * asinCC[j + 3]) + t2 * ((asinCC[j + 4] + t * asinCC[j + 5]) + t2 * (asinCC[j + 6] + t * asinCC[j + 7])))
        val p = produitDD(z, zl, asinCC[j], asinCC[j + 1] + d)
        val s = sommeDD(f0h, f0l, p.h, p.l)
        return arrondiTeste(s.h, s.l, eps)
    }

    fun arcSinus(x: Double): Double {
        val ax = Math.abs(x)
        if (!(ax <= 1.0)) return Double.NaN
        val t: Double; val z: Double; val zl: Double; val jd: Int; val f0h: Double; val f0l: Double; val eps: Double
        if (ax > 0.5) {
            f0h = if (x < 0) -demiPiH else demiPiH
            f0l = if (x < 0) -demiPiL else demiPiL
            if (ax == 1.0) return f0h + f0l
            val t0v = 2.0 - 2.0 * ax
            jd = arrondiPair(t0v * 32.0).toInt()
            z = Math.sqrt(t0v) * (if (x < 0) 1.0 else -1.0)
            val zz = z * z
            zl = ((zz - t0v) + resteProduit(z, z, zz)) * ((-0.5 / t0v) * z)
            t = 0.25 * t0v - jd.toDouble() * 0.0078125
            eps = Math.abs(z * t) * asinEpsGrand
        } else {
            if (ax < asinToutPetit) return x
            f0h = 0.0; f0l = 0.0
            val xx = x * x
            jd = arrondiPair(xx * 128.0).toInt()
            t = (xx - jd.toDouble() * 0.0078125) + resteProduit(x, x, xx)
            z = x; zl = 0.0
            eps = Math.abs(z * t) * asinEpsPetit
        }
        val r = asinNoyau(z, zl, t, jd, f0h, f0l, eps)
        if (!r.isNaN()) return r
        val p = asinAcosPrecis(x, false)
        if (!p.isNaN()) return p
        return ziv(F_ASIN, x, 0.0)
    }

    fun arcCosinus(x: Double): Double {
        val ax = Math.abs(x)
        if (!(ax <= 1.0)) return Double.NaN
        val t: Double; val z: Double; val zl: Double; val jd: Int; val f0h: Double; val f0l: Double; val eps: Double
        if (ax > 0.5) {
            f0h = if (x < 0) grandPiH else 0.0
            f0l = if (x < 0) grandPiL else 0.0
            if (ax == 1.0) return f0h + f0l
            val t0v = 2.0 - 2.0 * ax
            jd = arrondiPair(t0v * 32.0).toInt()
            z = Math.sqrt(t0v) * (if (x < 0) -1.0 else 1.0)
            val zz = z * z
            zl = ((zz - t0v) + resteProduit(z, z, zz)) * ((-0.5 / t0v) * z)
            t = 0.25 * t0v - jd.toDouble() * 0.0078125
            eps = Math.abs(z * t) * acosEpsGrand + 0x1p-105
        } else {
            f0h = demiPiH; f0l = demiPiL
            if (ax <= 0x1p-15) {
                val v = if (ax <= acosRien) 0.0 else (x * x) * (acosC * x)
                val hb = sommeRapide(f0h, -x)
                val l = v + (hb.l + f0l)
                val lb = hb.h + (l - acosEps1)
                val ub = hb.h + (l + acosEps1)
                if (lb == ub) return lb
                val p = asinAcosPrecis(x, true)
                return if (p.isNaN()) ziv(F_ACOS, x, 0.0) else p
            }
            val xx = x * x
            jd = arrondiPair(xx * 128.0).toInt()
            t = (xx - jd.toDouble() * 0.0078125) + resteProduit(x, x, xx)
            z = -x; zl = 0.0
            eps = (z * t) * acosEpsPetit
        }
        val r = asinNoyau(z, zl, t, jd, f0h, f0l, eps)
        if (!r.isNaN()) return r
        val p = asinAcosPrecis(x, true)
        if (!p.isNaN()) return p
        return ziv(F_ACOS, x, 0.0)
    }

    // ─── pow ─────────────────────────────────────────────────────────────

    private fun logDD(a: Double): DD {
        var e = exposant(a)
        val m = fois2(a, 52 - e).toLong()
        val c = if (m >= logRacine2) 1 else 0
        e += c
        val i = (m ushr (if (c != 0) 44 else 43)).toInt()
        val y = (m.toDouble() * 0x1p-52) * (if (c != 0) 0.5 else 1.0)
        val j = i - 362
        val r = inverse[j]
        val l1 = logInv[2 * j]; val l2 = logInv[2 * j + 1]
        val ry = r * y
        val z = (ry - 1.0) + resteProduit(r, y, ry)
        val Q = logQ[0] + z * (logQ[1] + z * (logQ[2] + z * (logQ[3] + z * (logQ[4] + z * (logQ[5] + z * logQ[6])))))
        var ph = z * Q; var pl = resteProduit(z, Q, ph)
        var t = sommeRapide(-0.25, ph); var tl = t.l + pl
        ph = z * t.h; pl = resteProduit(z, t.h, ph) + z * tl
        t = sommeRapide(0x1.5555555555555p-2, ph); tl = t.l + 0x1.5555555555555p-56 + pl
        ph = z * t.h; pl = resteProduit(z, t.h, ph) + z * tl
        t = sommeRapide(-0.5, ph); tl = t.l + pl
        ph = z * t.h; pl = resteProduit(z, t.h, ph) + z * tl
        t = sommeRapide(1.0, ph); tl = t.l + pl
        val L1h = z * t.h; val L1l = resteProduit(z, t.h, L1h) + z * tl
        val ee = e.toDouble()
        val A = ee * log2H + l1
        val bh = ee * log2L
        val bl = resteProduit(ee, log2L, bh) + ee * log2LL
        val s1 = sommeExacte(A, L1h)
        val s2 = sommeExacte(s1.h, bh)
        return sommeRapide(s2.h, ((s1.l + s2.l) + (l2 + L1l)) + bl)
    }

    private fun expDD(zh: Double, zl: Double): DDI {
        val t = arrondiPair(zh * expS)
        val ie = Math.floor(t / 4096.0).toInt()
        val tMod = (t.toLong() - ie.toLong() * 4096L).toInt()
        val i0 = 2 * (tMod ushr 6)
        val i1 = 2 * (tMod and 63)
        val thl = produitDD(t0[i0 + 1], t0[i0], t1[i1 + 1], t1[i1])
        val dx = zh - expL2H * t
        val dxl = expL2L * t
        val dxll = expL2LL * t + resteProduit(expL2L, t, dxl)
        val dx1 = sommeExacte(dx, dxl)
        val dxh = sommeExacte(dx1.h, (dx1.l + dxll) + zl)
        var fh = expaChH[6]; var fl = expaChL[6]
        for (i in 5 downTo 0) {
            val p = produitDD(dxh.h, dxh.l, fh, fl)
            val s = sommeExacte(expaChH[i], p.h)
            fh = s.h; fl = s.l + (expaChL[i] + p.l)
        }
        val g = produitDD(dxh.h, dxh.l, fh, fl)
        val g2 = produitDD(g.h, g.l, thl.h, thl.l)
        val x = sommeDD(thl.h, thl.l, g2.h, g2.l)
        return DDI(x.h, x.l, ie)
    }

    private fun puissanceDeDeux(E: Int): Double {
        if (E > 1023) return Double.POSITIVE_INFINITY
        if (E >= -1074) return deuxPuissance(E)
        return 0.0
    }

    private fun puissanceExacte(a: Double, y: Double): Double {
        val da = decomposer(a); var ma = da.m; var ea = da.e
        while ((ma and 1L) == 0L) { ma = ma ushr 1; ea += 1 }
        val dy = decomposer(y); var my = dy.m; var ey = dy.e
        while ((my and 1L) == 0L) { my = my ushr 1; ey += 1 }
        val sgnY = if (y < 0) -1 else 1
        var base = ma
        val n: Int; val E: Int
        if (ey >= 0) {
            if (ma == 1L) {
                if (ey > 20) return puissanceDeDeux(if (sgnY * ea > 0) 4096 else -4096)
                val prod = ea.toDouble() * y
                return puissanceDeDeux(Math.max(-4096.0, Math.min(4096.0, prod)).toInt())
            }
            if (y < 0 || ey > 6 || exposant(ma.toDouble()).toDouble() * y > 54.0) return Double.NaN
            n = y.toInt()
            E = ea * n
        } else {
            val k = -ey
            if (k > 60) return Double.NaN
            val dk = 1L shl k
            if (ea.toLong() % dk != 0L) return Double.NaN
            if (ma == 1L) {
                val prod = (ea.toLong() / dk).toDouble() * my.toDouble() * sgnY.toDouble()
                return puissanceDeDeux(Math.max(-4096.0, Math.min(4096.0, prod)).toInt())
            }
            if (k > 5 || y < 0) return Double.NaN
            for (step in 0 until k) {
                var s = Math.floor(Math.sqrt(base.toDouble())).toLong()
                while ((s + 1L) * (s + 1L) <= base) s += 1L
                while (s * s > base) s -= 1L
                if (s * s != base) return Double.NaN
                base = s
            }
            if (exposant(base.toDouble()).toDouble() * my.toDouble() > 54.0) return Double.NaN
            n = my.toInt()
            E = (ea.toLong() / dk).toInt() * n
        }
        var P = UN_MOT
        val B = gDepuis(base)
        for (step in 0 until n) P = gMultiplier(P, B)
        return gArrondi(P, -E)
    }

    private fun puissanceEntiere(a: Double, n: Int): Double {
        var k = Math.abs(n)
        var bh = a; var bl = 0.0; var rh = 1.0; var rl = 0.0
        while (true) {
            if ((k and 1) == 1) {
                val p = produitDD(rh, rl, bh, bl)
                val s = sommeRapide(p.h, p.l)
                rh = s.h; rl = s.l
            }
            k = k ushr 1
            if (k == 0) break
            val q = produitDD(bh, bl, bh, bl)
            val s = sommeRapide(q.h, q.l)
            bh = s.h; bl = s.l
        }
        if (n < 0) {
            val q = quotientDD(1.0, 0.0, rh, rl)
            val s = sommeRapide(q.h, q.l)
            rh = s.h; rl = s.l
        }
        if (!(rh > 9.332636185032189e-302 && rh < 1.0715086071862673e301)) return Double.NaN
        return arrondiTeste(rh, rl, Math.abs(rh) * epsPrecis)
    }

    private fun puissancePositive(a: Double, y: Double): Double {
        if (Math.abs(y) <= 64.0 && Math.floor(y) == y) {
            val r = puissanceEntiere(a, y.toInt())
            if (!r.isNaN()) return r
        }
        val l = logDD(a)
        val zh = y * l.h
        val zl = resteProduit(y, l.h, zh) + y * l.l
        if (zh > 2000.0) return Double.POSITIVE_INFINITY
        if (zh < -2000.0) return 0.0
        if (Math.abs(zh) <= 708.0) {
            val x = expDD(zh, zl)
            val eps = Math.abs(x.h) * (Math.abs(y) * 0x1p-92 + epsPrecis + Math.abs(zh) * 0x1p-102)
            val r = arrondiTeste(x.h, x.l, eps)
            if (!r.isNaN()) return r * deuxPuissance(x.e)
        }
        val exacte = puissanceExacte(a, y)
        if (!exacte.isNaN()) return exacte
        return ziv(F_POW, a, y)
    }

    fun puissance(x: Double, y: Double): Double {
        if (y.isNaN()) return Double.NaN
        if (y == 0.0) return 1.0
        if (x.isNaN()) return Double.NaN
        val ay = Math.abs(y)
        val entier = ay < Double.POSITIVE_INFINITY && Math.floor(ay) == ay
        val impair = entier && ay < 9007199254740992.0 && (ay.toLong() and 1L) == 1L
        if (x == Double.POSITIVE_INFINITY) return if (y > 0) Double.POSITIVE_INFINITY else 0.0
        if (x == Double.NEGATIVE_INFINITY) return if (y > 0) (if (impair) Double.NEGATIVE_INFINITY else Double.POSITIVE_INFINITY) else (if (impair) -0.0 else 0.0)
        if (x == 0.0) {
            val neg = (java.lang.Double.doubleToRawLongBits(x) ushr 63) != 0L && impair
            if (y > 0) return if (neg) -0.0 else 0.0
            return if (neg) Double.NEGATIVE_INFINITY else Double.POSITIVE_INFINITY
        }
        val ax = Math.abs(x)
        if (ay == Double.POSITIVE_INFINITY) {
            if (ax == 1.0) return Double.NaN
            return if ((ax > 1.0) == (y > 0)) Double.POSITIVE_INFINITY else 0.0
        }
        if (x < 0 && !entier) return Double.NaN
        val sgn = if (x < 0 && impair) -1.0 else 1.0
        if (y == 1.0) return x
        if (y == -1.0) return 1.0 / x
        if (y == 2.0) return x * x
        if (y == 0.5) return Math.sqrt(x)
        if (ax == 1.0) return sgn
        return sgn * puissancePositive(ax, y)
    }
}

fun sinusExactHumalis(x: Double): Double = MathsExactesHumalis.sinus(x)
fun cosinusExactHumalis(x: Double): Double = MathsExactesHumalis.cosinus(x)
fun tangenteExactHumalis(x: Double): Double = MathsExactesHumalis.tangente(x)
fun arcSinusExactHumalis(x: Double): Double = MathsExactesHumalis.arcSinus(x)
fun arcCosinusExactHumalis(x: Double): Double = MathsExactesHumalis.arcCosinus(x)
fun arcTangenteExactHumalis(x: Double): Double = MathsExactesHumalis.arcTangente(x)
fun atan2ExactHumalis(y: Double, x: Double): Double = MathsExactesHumalis.arcTangente2(y, x)
fun exponentielleExacteHumalis(x: Double): Double = MathsExactesHumalis.exponentielle(x)
fun logarithmeExactHumalis(x: Double): Double = MathsExactesHumalis.logarithme(x)
fun puissanceExacteHumalis(x: Double, y: Double): Double = MathsExactesHumalis.puissance(x, y)
`;

export const MATHS_EXACTES_KT = convertirHexaKotlin(CORPS_KT);
