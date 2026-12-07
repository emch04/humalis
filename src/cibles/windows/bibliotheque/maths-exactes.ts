/**
 * Les 10 fonctions mathématiques arrondies exactement en C# (cible Windows / .NET).
 * Portage fidèle de `src/cibles/commun/maths-exactes.ts`, sans FMA, thread-safe (initialisation
 * statique du CLR et zéro état mutable), avec tables importées directement de
 * `src/cibles/commun/maths-exactes-tables.ts`.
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
} from '../../commun/maths-exactes-tables.js';

/** Convertit un littéral flottant hexadécimal positif (`0x1.555p-3`) en bits IEEE 754 (64 bits non signés). */
function bitsHexaFlottantCs(lit: string): string {
  const m = /^0x([0-9a-f]+)(?:\.([0-9a-f]+))?p([+-]?\d+)$/i.exec(lit);
  if (!m) throw new Error(`Littéral flottant hexadécimal invalide : ${lit}`);
  const ent = m[1]!;
  const frac = m[2] ?? '';
  let exp = parseInt(m[3]!, 10) - 4 * frac.length;
  let mant = BigInt(`0x${ent}${frac}`);
  if (mant === 0n) return '0x0UL';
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
  return `0x${code.toString(16).padStart(16, '0')}UL`;
}

/** Remplace tous les littéraux flottants hexadécimaux par `BitConverter.UInt64BitsToDouble(0x...UL)`. */
function convertirHexaCs(code: string): string {
  return code.replace(/\b0x[0-9a-fA-F]+(?:\.[0-9a-fA-F]+)?p[+-]?\d+\b/g, (lit) => `BitConverter.UInt64BitsToDouble(${bitsHexaFlottantCs(lit)})`);
}

const CORPS_CS = `
/*
 * Fonctions mathématiques arrondies exactement (sinus, cosinus, tangente, arc sinus, arc cosinus,
 * arc tangente, atan2, exponentielle, logarithme, puissance) : valeur mathématique exacte arrondie
 * au plus près en double IEEE 754 (à égalité vers le pair).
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
public static class MathsExactes
{
    private const ulong BASE = 16777216UL;
    private const uint BASE_U = 16777216U;
    private const ulong MASK = 0xFFFFFFUL;
    private const int BITS_CONSTANTES = ${BITS_CONSTANTES};

    private static readonly double[] u1 = LireTable("${SC_U1}");
    private static readonly double[] u2 = LireTable("${SC_U2}");
    private static readonly double[] t0 = LireTable("${EXP_T0}");
    private static readonly double[] t1 = LireTable("${EXP_T1}");
    private static readonly double[] inverse = LireTable("${LOG_INVERSE}");
    private static readonly double[] logInv = LireTable("${LOG_LOG_INV}");
    private static readonly double[] atanA = LireTable("${ATAN_A}");
    private static readonly double[] atanC = LireTable("${ATAN_C}");
    private static readonly double[] asinCC = LireTable("${ASIN_CC}");
    private static readonly uint[] piGrand = GHexa("${PI_BITS}");
    private static readonly uint[] ln2Grand = GHexa("${LN2_BITS}");

    private static double[] LireTable(string b64)
    {
        var octets = Convert.FromBase64String(b64);
        int n = octets.Length / 8;
        var sortie = new double[n];
        for (int i = 0; i < n; i++)
        {
            ulong u = 0;
            int off = 8 * i;
            for (int j = 0; j < 8; j++) u |= (ulong)octets[off + j] << (8 * j);
            sortie[i] = BitConverter.UInt64BitsToDouble(u);
        }
        return sortie;
    }

    private static uint[] GHexa(string h)
    {
        int n = (h.Length + 5) / 6;
        var r = new uint[n];
        int fin = h.Length;
        int idx = 0;
        while (fin > 0)
        {
            int deb = fin > 6 ? fin - 6 : 0;
            uint v = 0;
            for (int k = deb; k < fin; k++)
            {
                char c = h[k];
                uint d = c <= '9' ? (uint)(c - '0') : (c <= 'F' ? (uint)(c - 'A' + 10) : (uint)(c - 'a' + 10));
                v = (v << 4) | d;
            }
            r[idx++] = v;
            fin = deb;
        }
        return GNormaliser(r, idx);
    }

    // ─── Opérations IEEE 754 et double-double ────────────────────────────

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    private static double DeuxPuissance(int n)
    {
        if (n < -1022) return DeuxPuissance(n + 64) * 0x1p-64;
        return BitConverter.UInt64BitsToDouble((ulong)(n + 1023) << 52);
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    private static double Fois2(double x, int n)
    {
        if (n > 1023) return x * 0x1p+1023 * DeuxPuissance(n - 1023);
        if (n < -1022) return x * 0x1p-1022 * DeuxPuissance(n + 1022);
        return x * DeuxPuissance(n);
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    private static int Exposant(double x)
    {
        int e = (int)((BitConverter.DoubleToUInt64Bits(x) >> 52) & 0x7ffUL);
        if (e != 0) return e - 1023;
        return Exposant(x * 0x1p+64) - 64;
    }

    private static (ulong m, int e) Decomposer(double x)
    {
        double ax = Math.Abs(x);
        int e = Math.Max(Exposant(ax) - 52, -1074);
        return ((ulong)Fois2(ax, -e), e);
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    private static double ArrondiPair(double v)
    {
        double m = 0x1.8p+52;
        return (v + m) - m;
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    private static double ResteProduit(double a, double b, double p)
    {
        const double scinde = 134217729.0;
        double t = scinde * a;
        double ah = t - (t - a);
        double al = a - ah;
        t = scinde * b;
        double bh = t - (t - b);
        double bl = b - bh;
        return ((ah * bh - p) + ah * bl + al * bh) + al * bl;
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    private static (double h, double l) SommeRapide(double a, double b)
    {
        double s = a + b;
        return (s, b - (s - a));
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    private static (double h, double l) SommeExacte(double a, double b)
    {
        double s = a + b;
        double bb = s - a;
        return (s, (a - (s - bb)) + (b - bb));
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    private static (double h, double l) SommeDD(double xh, double xl, double yh, double yl)
    {
        var (s, e) = SommeRapide(xh, yh);
        return (s, (xl + yl) + e);
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    private static (double h, double l) ProduitDD(double xh, double xl, double ch, double cl)
    {
        double p = xh * ch;
        return (p, (xh * cl + xl * ch) + ResteProduit(xh, ch, p));
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    private static (double h, double l) ProduitDDRenorme(double xh, double xl, double ch, double cl)
    {
        double ahlh = ch * xl;
        double alhh = cl * xh;
        double ahhh = ch * xh;
        double ahhl = ResteProduit(ch, xh, ahhh) + alhh + ahlh;
        return SommeRapide(ahhh, ahhl);
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    private static (double h, double l) SommeDDAtan(double xh, double xl, double ch, double cl)
    {
        double s = xh + ch;
        double d = s - xh;
        return (s, ((ch - d) + (xh + (d - s))) + (xl + cl));
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    private static (double h, double l) QuotientDD(double ah, double al, double bh, double bl)
    {
        double q = ah / bh;
        double p = q * bh;
        double reste = ((ah - p) - ResteProduit(q, bh, p) + al) - q * bl;
        return (q, reste / bh);
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    private static (double h, double l) RacineDD(double h, double l)
    {
        double r = Math.Sqrt(h);
        double p = r * r;
        return (r, (((h - p) - ResteProduit(r, r, p)) + l) * (0.5 / r));
    }

    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
    private static double ArrondiTeste(double h, double l, double eps)
    {
        double lb = h + (l - eps);
        double ub = h + (l + eps);
        return lb == ub ? lb : double.NaN;
    }

    // ─── Constantes des chemins rapide et précis ─────────────────────────

    private static readonly double invPi = 0x1.45f306dc9c883p+12;
    private static readonly double piH = -0x1.921fb54442d18p-13;
    private static readonly double piL = -0x1.1a62633145c07p-67;
    private static readonly double piL2 = 0x1.f1976b7ed8fbcp-123;
    private static readonly double sinC3 = 0x1.55555553068fp-3;
    private static readonly double cosC4 = 0x1.55555553bfd3p-5;
    private static readonly double epsSin = 0x1.dep-64;
    private static readonly double epsPrecis = 0x1p-97;

    private static readonly double expS = 0x1.71547652b82fep+12;
    private static readonly double expL2H = 0x1.62e42ffp-13;
    private static readonly double expL2L = 0x1.718432a1b0e26p-47;
    private static readonly double expL2LL = 0x1.9ff0342542fc3p-102;
    private static readonly double expC2 = 0x1.55555557e54ffp-3;
    private static readonly double expC3 = 0x1.55555553a12f4p-5;
    private static readonly double expEps = 0x1.27p-62;
    private static readonly double expMax = 0x1.62e42fefa39fp+9;
    private static readonly double expMin = 0x1.74910d52d3052p+9;
    private static readonly double expSous = -0x1.6232bdd7abcd2p+9;

    private static readonly double[] logP = new[] { 0x1p+0, -0x1.ffffffffffffap-2, 0x1.555555554f4d8p-2, -0x1.0000000537df6p-2, 0x1.999a14758b084p-3, -0x1.55362255e0f63p-3 };
    private static readonly double log2H = 0x1.62e42fefa38p-1;
    private static readonly double log2L = 0x1.ef35793c7673p-45;
    private static readonly double log2LL = 0x1.f97b57a079a19p-103;
    private const ulong logRacine2 = 6369051672525773UL;
    private static readonly double logErr = 0x1.b8p-69;
    private static readonly double[] logTiny = new[] { -0x1p-1, 0x1.5555555555555p-2, -0x1.fffffffff7999p-3, 0x1.9999999a0bbcfp-3, -0x1.5555b5558ae3p-3, 0x1.24915abb06a9p-3 };
    private static readonly double logTinyEps = 0x1.d1p-61;
    private static readonly double[] logQ = new[] { 0x1.999999999999ap-3, -0x1.5555555555555p-3, 0x1.2492492492492p-3, -0x1.0000000000000p-3, 0x1.c71c71c71c71cp-4, -0x1.999999999999ap-4, 0x1.745d1745d1746p-4 };

    private static readonly double[] atanCh = new[] { 0x1p+0, -0x1.555555555552bp-2, 0x1.9999999069c2p-3, -0x1.248d2c8444ac6p-3 };
    private static readonly double[] atanCh2 = new[] { -0x1.5555555555555p-2, 0x1.99999999998c1p-3, -0x1.249249176aecp-3, 0x1.c711fd121ae8p-4 };
    private static readonly double atanPetit = 0x1.b21c475e6362ap-8;
    private static readonly double atanGrand = 0x1.2ded8e34a9035p+7;
    private static readonly double atanEnorme = 0x1.d02967c31cdb5p+53;
    private static readonly double atanPi256H = 0x1.921fb54442dp-7;
    private static readonly double atanPi256L = 0x1.8469898cc517p-55;
    private static readonly double atanE = 0x4.8p-52;
    private static readonly double atanEpsP = 0x1.6p-50;
    private static readonly double atanEpsM = 0x1.6p-51;
    private static readonly double[] atanRChH = new[] { -0x1.5555555555555p-2, 0x1.999999999999ap-3, -0x1.2492492492492p-3 };
    private static readonly double[] atanRChL = new[] { -0x1.5555555555555p-56, -0x1.999999999bcb8p-57, -0x1.249242093c016p-57 };
    private static readonly double[] atanRCl = new[] { 0x1.c71c71c71c71cp-4, -0x1.745d1745d1265p-4, 0x1.3b13b115bcbc4p-4, -0x1.1107c41ad3253p-4 };
    private static readonly double atanRPi256_0 = 0x1.921fb54442dp-7;
    private static readonly double atanRPi256_1 = 0x1.8469898cc518p-55;
    private static readonly double atanRPi256_2 = -0x1.fc8f8cbb5bf8p-104;

    private static readonly double grandPiH = 0x1.921fb54442d18p+1;
    private static readonly double grandPiL = 0x1.1a62633145c07p-53;
    private static readonly double demiPiH = 0x1.921fb54442d18p+0;
    private static readonly double demiPiL = 0x1.1a62633145c07p-54;
    private static readonly double demiPiL2 = -0x1.f1976b7ed8fbcp-110;

    private static readonly double asinEpsGrand = 0x1.99p-52;
    private static readonly double asinEpsPetit = 0x1.77p-52;
    private static readonly double asinToutPetit = 0x1.7137449123ef6p-26;
    private static readonly double acosEpsGrand = 0x1.8cp-52;
    private static readonly double acosEpsPetit = 0x1.81p-52;
    private static readonly double acosEps1 = 0x1.34p-79;
    private static readonly double acosC = -0x1.5555555555555p-3;
    private static readonly double acosRien = 0x1.cb3b3869747f4p-55;

    private static readonly double[] expaChH = new[] {
        0x1p+0, 0x1p-1, 0x1.5555555555555p-3, 0x1.5555555555555p-5,
        0x1.1111111111111p-7, 0x1.6c16c16da6973p-10, 0x1.a01a019eb7f31p-13
    };
    private static readonly double[] expaChL = new[] {
        0x0p+0, 0x1.712f72ecec2cfp-99, 0x1.5555555554d07p-57, 0x1.55194d28275dap-59,
        0x1.12faa0e1c0f7bp-63, -0x1.4ba45ab25d2a3p-64, -0x1.9091d845ecd36p-67
    };

    // ─── Chemin lent : grands entiers en membres de 24 bits ──────────────

    private static readonly uint[] ZERO = Array.Empty<uint>();
    private static readonly uint[] UN_MOT = new uint[] { 1u };

    private static uint[] GNormaliser(uint[] a, int taille)
    {
        int n = taille;
        while (n > 0 && a[n - 1] == 0u) n--;
        if (n == 0) return ZERO;
        if (n == a.Length) return a;
        var res = new uint[n];
        Array.Copy(a, res, n);
        return res;
    }

    private static uint[] GNormaliser(uint[] a) => GNormaliser(a, a.Length);

    private static uint[] GDepuis(ulong n)
    {
        if (n == 0UL) return ZERO;
        var r = new uint[3];
        int k = 0;
        while (n != 0UL)
        {
            r[k++] = (uint)(n & MASK);
            n >>= 24;
        }
        return GNormaliser(r, k);
    }

    private static ulong GNombre(uint[] a)
    {
        ulong v = 0;
        for (int i = a.Length - 1; i >= 0; i--) v = (v << 24) | a[i];
        return v;
    }

    private static int GLongueur(uint[] a)
    {
        if (a.Length == 0) return 0;
        return (a.Length - 1) * 24 + (32 - BitOperations.LeadingZeroCount(a[a.Length - 1]));
    }

    private static int GComparer(uint[] a, uint[] b)
    {
        if (a.Length != b.Length) return a.Length < b.Length ? -1 : 1;
        for (int i = a.Length - 1; i >= 0; i--)
        {
            if (a[i] != b[i]) return a[i] < b[i] ? -1 : 1;
        }
        return 0;
    }

    private static uint[] GAjouter(uint[] a, uint[] b)
    {
        int n = Math.Max(a.Length, b.Length);
        if (n == 0) return ZERO;
        var r = new uint[n + 1];
        uint ret = 0;
        for (int i = 0; i < n; i++)
        {
            uint t = (i < a.Length ? a[i] : 0u) + (i < b.Length ? b[i] : 0u) + ret;
            ret = t >= BASE_U ? 1u : 0u;
            if (ret != 0u) t -= BASE_U;
            r[i] = t;
        }
        r[n] = ret;
        return GNormaliser(r, ret != 0u ? n + 1 : n);
    }

    private static uint[] GSoustraire(uint[] a, uint[] b)
    {
        if (a.Length == 0) return ZERO;
        var r = new uint[a.Length];
        int emp = 0;
        for (int i = 0; i < a.Length; i++)
        {
            int t = (int)a[i] - (i < b.Length ? (int)b[i] : 0) - emp;
            emp = t < 0 ? 1 : 0;
            if (emp != 0) t += (int)BASE_U;
            r[i] = (uint)t;
        }
        return GNormaliser(r);
    }

    private static (uint[] v, bool neg) GEcart(uint[] a, uint[] b) =>
        GComparer(a, b) >= 0 ? (GSoustraire(a, b), false) : (GSoustraire(b, a), true);

    private static uint[] GGauche(uint[] a, int n)
    {
        if (a.Length == 0) return ZERO;
        int m = n / 24;
        int b = n - m * 24;
        var r = new uint[m + a.Length + 1];
        if (b == 0)
        {
            for (int i = 0; i < a.Length; i++) r[m + i] = a[i];
            return GNormaliser(r);
        }
        ulong ret = 0;
        for (int i = 0; i < a.Length; i++)
        {
            ulong t = ((ulong)a[i] << b) | ret;
            r[m + i] = (uint)(t & MASK);
            ret = t >> 24;
        }
        r[m + a.Length] = (uint)ret;
        return GNormaliser(r);
    }

    private static uint[] GDroite(uint[] a, int n)
    {
        int m = n / 24;
        if (m >= a.Length) return ZERO;
        int b = n - m * 24;
        int rn = a.Length - m;
        var r = new uint[rn];
        if (b == 0)
        {
            for (int i = 0; i < rn; i++) r[i] = a[m + i];
            return GNormaliser(r);
        }
        int q = 24 - b;
        uint msk = (1u << b) - 1u;
        for (int i = 0; i < rn; i++)
        {
            uint lo = a[m + i] >> b;
            uint hi = (m + i + 1 < a.Length) ? ((a[m + i + 1] & msk) << q) : 0u;
            r[i] = lo | hi;
        }
        return GNormaliser(r);
    }

    private static uint[] GMultiplier(uint[] a, uint[] b)
    {
        if (a.Length == 0 || b.Length == 0) return ZERO;
        var r = new uint[a.Length + b.Length];
        for (int i = 0; i < a.Length; i++)
        {
            ulong ai = a[i];
            if (ai == 0UL) continue;
            ulong ret = 0;
            for (int j = 0; j < b.Length; j++)
            {
                ulong t = r[i + j] + ai * b[j] + ret;
                r[i + j] = (uint)(t & MASK);
                ret = t >> 24;
            }
            r[i + b.Length] = (uint)ret;
        }
        return GNormaliser(r);
    }

    private static uint[] GFoisPetit(uint[] a, uint k)
    {
        if (a.Length == 0 || k == 0u) return ZERO;
        var r = new uint[a.Length + 1];
        ulong ret = 0;
        ulong ku = k;
        for (int i = 0; i < a.Length; i++)
        {
            ulong t = a[i] * ku + ret;
            r[i] = (uint)(t & MASK);
            ret = t >> 24;
        }
        r[a.Length] = (uint)ret;
        return GNormaliser(r);
    }

    private static uint[] GDiviserPetit(uint[] a, uint k)
    {
        if (a.Length == 0) return ZERO;
        var r = new uint[a.Length];
        ulong reste = 0;
        ulong ku = k;
        for (int i = a.Length - 1; i >= 0; i--)
        {
            ulong t = (reste << 24) | a[i];
            ulong q = t / ku;
            r[i] = (uint)q;
            reste = t - q * ku;
        }
        return GNormaliser(r);
    }

    private static uint[] GDiviser(uint[] a, uint[] b)
    {
        if (GComparer(a, b) < 0) return ZERO;
        if (b.Length == 1) return GDiviserPetit(a, b[0]);
        int s = 24 - (GLongueur(b) - (b.Length - 1) * 24);
        var v = GGauche(b, s);
        var u0 = GGauche(a, s);
        int n = v.Length;
        int uLen = Math.Max(u0.Length, a.Length + 1);
        var u = new uint[uLen];
        Array.Copy(u0, u, u0.Length);
        int m = u.Length - n - 1;
        var q = new uint[m + 1];
        ulong vh = v[n - 1];
        ulong vn = v[n - 2];
        for (int j = m; j >= 0; j--)
        {
            ulong num = ((ulong)u[j + n] << 24) | u[j + n - 1];
            ulong qc = num / vh;
            ulong rc = num - qc * vh;
            while (qc >= BASE || qc * vn > (rc << 24) + u[j + n - 2])
            {
                qc -= 1UL;
                rc += vh;
                if (rc >= BASE) break;
            }
            int emp = 0;
            ulong ret = 0;
            for (int i = 0; i < n; i++)
            {
                ulong p = qc * v[i] + ret;
                ret = p >> 24;
                int t = (int)u[i + j] - (int)(p & MASK) - emp;
                emp = t < 0 ? 1 : 0;
                if (emp != 0) t += (int)BASE_U;
                u[i + j] = (uint)t;
            }
            int tn = (int)u[j + n] - (int)ret - emp;
            if (tn < 0)
            {
                u[j + n] = (uint)(tn + (int)BASE_U);
                qc -= 1UL;
                uint r2 = 0;
                for (int i = 0; i < n; i++)
                {
                    uint w = u[i + j] + v[i] + r2;
                    r2 = w >= BASE_U ? 1u : 0u;
                    if (r2 != 0u) w -= BASE_U;
                    u[i + j] = w;
                }
                u[j + n] = (u[j + n] + r2) & 0xFFFFFFu;
            }
            else
            {
                u[j + n] = (uint)tn;
            }
            q[j] = (uint)qc;
        }
        return GNormaliser(q);
    }

    private static uint[] GRacine(uint[] a)
    {
        int L = GLongueur(a);
        if (L == 0) return ZERO;
        int d = L > 52 ? 2 * ((L - 52) / 2) : 0;
        ulong haut = GNombre(GDroite(a, d));
        var x = GGauche(GDepuis((ulong)Math.Floor(Math.Sqrt((double)haut)) + 2UL), d / 2);
        while (true)
        {
            var y = GDroite(GAjouter(x, GDiviser(a, x)), 1);
            if (GComparer(y, x) >= 0) return x;
            x = y;
        }
    }

    private static bool GBit(uint[] a, int i)
    {
        int m = i / 24;
        if (m >= a.Length) return false;
        return ((a[m] >> (i - m * 24)) & 1u) != 0u;
    }

    private static bool GBitsSous(uint[] a, int i)
    {
        int m = i / 24;
        int lim = Math.Min(m, a.Length);
        for (int k = 0; k < lim; k++) if (a[k] != 0u) return true;
        if (m >= a.Length) return false;
        int b = i - m * 24;
        return (a[m] & ((1u << b) - 1u)) != 0u;
    }

    private static uint[] UnGrand(int S) => GGauche(UN_MOT, S);
    private static uint[] PiG(int S) => GDroite(piGrand, BITS_CONSTANTES - S);
    private static uint[] Ln2G(int S) => GDroite(ln2Grand, BITS_CONSTANTES - S);
    private static uint[] GMul(uint[] a, uint[] b, int S) => GDroite(GMultiplier(a, b), S);
    private static uint[] GDiv(uint[] a, uint[] b, int S) => GDiviser(GGauche(a, S), b);

    private static double GArrondi(uint[] N, int S)
    {
        int L = GLongueur(N);
        if (L == 0) return 0.0;
        int e2 = L - 1 - S;
        if (e2 > 1023) return double.PositiveInfinity;
        int u = Math.Max(e2 - 52, -1074);
        int dec = S + u;
        ulong q;
        if (dec <= 0)
        {
            q = GNombre(GGauche(N, -dec));
        }
        else
        {
            q = GNombre(GDroite(N, dec));
            if (GBit(N, dec - 1) && (GBitsSous(N, dec - 1) || (q & 1UL) == 1UL)) q += 1UL;
        }
        if (q == 9007199254740992UL)
        {
            q = 4503599627370496UL;
            u += 1;
            if (u + 52 > 1023) return double.PositiveInfinity;
        }
        return (double)q * DeuxPuissance(u);
    }

    private static uint[] AEchelle(ulong m, int e, int S)
    {
        int d = e + S;
        return d >= 0 ? GGauche(GDepuis(m), d) : GDroite(GDepuis(m), -d);
    }

    private static (uint[] v, bool neg) GSigne(uint[] a, bool na, uint[] b, bool nb)
    {
        if (na == nb) return (GAjouter(a, b), na);
        var (d, inv) = GEcart(a, b);
        return (d, inv ? nb : na);
    }

    private readonly struct Calcul
    {
        public readonly uint[] N;
        public readonly int S;
        public readonly uint[] E;
        public readonly bool Negatif;
        public Calcul(uint[] n, int s, uint[] e, bool negatif) { N = n; S = s; E = e; Negatif = negatif; }
    }

    private static double ArrondiSur(Calcul c)
    {
        if (GComparer(c.N, c.E) <= 0) return double.NaN;
        double b = GArrondi(GSoustraire(c.N, c.E), c.S);
        double h = GArrondi(GAjouter(c.N, c.E), c.S);
        if (b != h) return double.NaN;
        return c.Negatif ? -b : b;
    }

    private static (uint[] s, uint[] c, uint e) GSinCos(uint[] R, int S)
    {
        var R2 = GMul(R, R, S);
        var terme = R;
        var s = R;
        uint n = 0;
        uint k = 1;
        while (terme.Length > 0)
        {
            terme = GDiviserPetit(GMul(terme, R2, S), 2u * k * (2u * k + 1u));
            s = (k & 1u) == 1u ? GSoustraire(s, terme) : GAjouter(s, terme);
            n++; k++;
        }
        terme = UnGrand(S);
        var c = terme;
        uint n2 = 0;
        k = 1;
        while (terme.Length > 0)
        {
            terme = GDiviserPetit(GMul(terme, R2, S), (2u * k - 1u) * (2u * k));
            c = (k & 1u) == 1u ? GSoustraire(c, terme) : GAjouter(c, terme);
            n2++; k++;
        }
        return (s, c, 3u * Math.Max(n, n2) + 6u);
    }

    private static (uint[] v, uint e) GAtanReduit(uint[] T0, int S, double Et)
    {
        var T = T0;
        double E = Et;
        var UN = UnGrand(S);
        for (int step = 0; step < 3; step++)
        {
            var r = GRacine(GGauche(GAjouter(UN, GMul(T, T, S)), S));
            T = GDiv(T, GAjouter(UN, r), S);
            E = E * 0.5 + 3.0;
        }
        var T2 = GMul(T, T, S);
        var terme = T;
        var somme = T;
        uint n = 0;
        uint k = 1;
        while (terme.Length > 0)
        {
            terme = GMul(terme, T2, S);
            var t = GDiviserPetit(terme, 2u * k + 1u);
            somme = (k & 1u) == 1u ? GSoustraire(somme, t) : GAjouter(somme, t);
            n++; k++;
        }
        return (GFoisPetit(somme, 8u), 8u * ((uint)Math.Ceiling(E) + 2u * n + 4u));
    }

    private static (uint[] v, bool neg, uint e) GLog(double x, int S)
    {
        var (m, e) = Decomposer(x);
        int L = GLongueur(GDepuis(m));
        int E2 = e + L - 1;
        var U = AEchelle(m, -(L - 1), S);
        if (GComparer(GMultiplier(U, U), UnGrand(2 * S + 1)) > 0)
        {
            U = GDroite(U, 1);
            E2 += 1;
        }
        var UN = UnGrand(S);
        var (D, tNeg) = GEcart(U, UN);
        var T = GDiv(D, GAjouter(U, UN), S);
        var T2 = GMul(T, T, S);
        var terme = T;
        var somme = T;
        uint n = 0;
        uint k = 1;
        while (terme.Length > 0)
        {
            terme = GMul(terme, T2, S);
            somme = GAjouter(somme, GDiviserPetit(terme, 2u * k + 1u));
            n++; k++;
        }
        uint ae2 = (uint)Math.Abs(E2);
        var (v, neg) = GSigne(GFoisPetit(somme, 2u), tNeg, GFoisPetit(Ln2G(S), ae2), E2 < 0);
        return (v, neg, 4u * n + 3u * ae2 + 12u);
    }

    private static Calcul GExp(uint[] Z, bool zNeg, int T, int S)
    {
        int L = GLongueur(Z);
        int d = Math.Max(0, L - 53);
        double zd = Fois2((double)GNombre(GDroite(Z, d)), d - T);
        int k = (int)Math.Floor((zNeg ? -zd : zd) / 0.6931471805599453 + 0.5);
        uint ak = (uint)Math.Abs(k);
        var (R0, rNeg) = GSigne(Z, zNeg, GFoisPetit(Ln2G(T), ak), k > 0);
        var R = GDroite(R0, T - S);
        var terme = UnGrand(S);
        var somme = terme;
        uint n = 0;
        uint i = 1;
        while (terme.Length > 0)
        {
            terme = GDiviserPetit(GMul(terme, R, S), i);
            somme = (rNeg && (i & 1u) == 1u) ? GSoustraire(somme, terme) : GAjouter(somme, terme);
            n++; i++;
        }
        return new Calcul(somme, S - k, GDepuis(2UL * n + 8UL), false);
    }

    private enum Fonction { Sin, Cos, Tan, Asin, Acos, Atan, Exp, Log, Atan2, Pow }

    private static Calcul Calculer(Fonction f, double x, double y, int P)
    {
        switch (f)
        {
            case Fonction.Exp:
            {
                int S = P + 64, T = S + 24;
                var (m, e) = Decomposer(x);
                var X = AEchelle(m, e, T);
                if (x < 0) X = GAjouter(X, UN_MOT);
                return GExp(X, x < 0, T, S);
            }
            case Fonction.Log:
            {
                int S = P + 128;
                var (v, neg, e) = GLog(x, S);
                return new Calcul(v, S, GDepuis(e), neg);
            }
            case Fonction.Pow:
            {
                int S = P + 64, T = S + 24;
                var (my, ey) = Decomposer(y);
                int ly = GLongueur(GDepuis(my));
                int SL = Math.Max(T + ey + ly + 16, 96);
                var (Lv, lNeg, _) = GLog(x, SL);
                int d = SL - ey - T;
                var Z = GDroite(GMultiplier(GDepuis(my), Lv), d);
                return GExp(Z, lNeg != (y < 0), T, S);
            }
            case Fonction.Sin:
            case Fonction.Cos:
            case Fonction.Tan:
            {
                var (m, e) = Decomposer(x);
                int ex = Exposant(x);
                int S = P + 128 + Math.Max(0, -ex);
                int W = S + Math.Max(0, ex + 2) + 24;
                var P2 = GDroite(PiG(W), 1);
                var XW = AEchelle(m, e, W);
                var q = GDiviser(GAjouter(GGauche(XW, 1), P2), GGauche(P2, 1));
                var (Rw, rNeg) = GEcart(XW, GMultiplier(q, P2));
                var R = GDroite(Rw, W - S);
                var (s, c, es) = GSinCos(R, S);
                uint E = es + 2u;
                uint quad = (q.Length > 0 ? q[0] : 0u) & 3u;
                uint[] sn, cn;
                bool sNeg, cNeg;
                switch (quad)
                {
                    case 0: sn = s; sNeg = rNeg;  cn = c; cNeg = false; break;
                    case 1: sn = c; sNeg = false; cn = s; cNeg = !rNeg; break;
                    case 2: sn = s; sNeg = !rNeg; cn = c; cNeg = true;  break;
                    default: sn = c; sNeg = true; cn = s; cNeg = rNeg;  break;
                }
                if (f == Fonction.Sin) return new Calcul(sn, S, GDepuis(E), sNeg != (x < 0));
                if (f == Fonction.Cos) return new Calcul(cn, S, GDepuis(E), cNeg);
                var Eg = GDepuis(E);
                if (GComparer(cn, Eg) <= 0) return new Calcul(UN_MOT, S, new uint[] { 2u }, false);
                var t = GDiv(sn, cn, S);
                var Et = GAjouter(GDiviser(GAjouter(GGauche(Eg, S), GFoisPetit(t, E)), GSoustraire(cn, Eg)), new uint[] { 2u });
                return new Calcul(t, S, Et, (sNeg != cNeg) != (x < 0));
            }
            case Fonction.Atan:
            {
                var (m, e) = Decomposer(x);
                int ex = Exposant(x);
                if (ex < 0)
                {
                    int S0 = P + 64 + Math.Max(0, -ex);
                    var (v0, re0) = GAtanReduit(AEchelle(m, e, S0), S0, 0.0);
                    return new Calcul(v0, S0, GDepuis(re0), x < 0);
                }
                int S = P + 64;
                var (v, re) = GAtanReduit(GDiviser(UnGrand(2 * S), AEchelle(m, e, S)), S, 1.0);
                return new Calcul(GSoustraire(GDroite(PiG(S), 1), v), S, GDepuis(re + 2u), x < 0);
            }
            case Fonction.Asin:
            case Fonction.Acos:
            {
                var (m, e) = Decomposer(x);
                int ex = Exposant(x);
                int S = P + 64 + Math.Max(0, -ex);
                var Ax = AEchelle(m, e, S);
                var A2 = GMultiplier(Ax, Ax);
                var C = GRacine(GSoustraire(UnGrand(2 * S), A2));
                var demiPi = GDroite(PiG(S), 1);
                bool pres = GComparer(GGauche(A2, 1), UnGrand(2 * S)) <= 0;
                var (rv, re) = pres ? GAtanReduit(GDiv(Ax, C, S), S, 3.0) : GAtanReduit(GDiv(C, Ax, S), S, 3.0);
                if (f == Fonction.Asin)
                {
                    return pres
                        ? new Calcul(rv, S, GDepuis(re), x < 0)
                        : new Calcul(GSoustraire(demiPi, rv), S, GDepuis(re + 2u), x < 0);
                }
                var acosAbs = pres ? GSoustraire(demiPi, rv) : rv;
                return x < 0
                    ? new Calcul(GSoustraire(PiG(S), acosAbs), S, GDepuis(re + 6u), false)
                    : new Calcul(acosAbs, S, GDepuis(re + 2u), false);
            }
            default:
            {
                var (my, ey) = Decomposer(x);
                var (mx, ex) = Decomposer(y);
                bool petit = Math.Abs(x) <= Math.Abs(y);
                ulong nm = petit ? my : mx, dm = petit ? mx : my;
                int ne = petit ? ey : ex, de = petit ? ex : ey;
                int logRap = GLongueur(GDepuis(nm)) + ne - (GLongueur(GDepuis(dm)) + de);
                int S = P + 64 + (y > 0 ? Math.Max(0, -logRap) : 0);
                int d = ne - de + S;
                var T = d >= 0
                    ? GDiviser(GGauche(GDepuis(nm), d), GDepuis(dm))
                    : GDiviser(GDepuis(nm), GGauche(GDepuis(dm), -d));
                var (rv, re) = GAtanReduit(T, S, 1.0);
                var a = petit ? rv : GSoustraire(GDroite(PiG(S), 1), rv);
                var v = y > 0 ? a : GSoustraire(PiG(S), a);
                return new Calcul(v, S, GDepuis(re + 6u), x < 0);
            }
        }
    }

    private static double Ziv(Fonction f, double x, double y)
    {
        int P = 160;
        while (true)
        {
            var c = Calculer(f, x, y, P);
            double r = ArrondiSur(c);
            if (!double.IsNaN(r) || P >= 2560)
            {
                return double.IsNaN(r) ? (c.Negatif ? -GArrondi(c.N, c.S) : GArrondi(c.N, c.S)) : r;
            }
            P *= 2;
        }
    }

    // ─── sin, cos, tan ───────────────────────────────────────────────────

    private readonly struct SinCosR
    {
        public readonly double Sh, Sl, Ch, Cl;
        public readonly int Impair;
        public SinCosR(double sh, double sl, double ch, double cl, int impair) { Sh = sh; Sl = sl; Ch = ch; Cl = cl; Impair = impair; }
    }

    private readonly struct SinCosP
    {
        public readonly double Sh, Sl, Ch, Cl, Smag, Cmag;
        public SinCosP(double sh, double sl, double ch, double cl, double smag, double cmag) { Sh = sh; Sl = sl; Ch = ch; Cl = cl; Smag = smag; Cmag = cmag; }
    }

    private static SinCosR SinCosRapides(double ax)
    {
        double k = ArrondiPair(invPi * ax);
        double ph = k * piH;
        double rh = (ax + ph) + ResteProduit(k, piH, ph);
        double rl = k * piL;
        double r = rh + rl;
        double r2 = r * r;
        ulong ku = (ulong)k;
        int impair = (int)((ku >> 14) & 1UL);
        int i1 = (int)(4UL * ((ku >> 7) & 127UL));
        int i2 = (int)(4UL * (ku & 127UL));
        var (s1h, s1l) = ProduitDD(u1[i1], u1[i1 + 1], u2[i2 + 2], u2[i2 + 3]);
        var (s2h, s2l) = ProduitDD(u2[i2], u2[i2 + 1], u1[i1 + 2], u1[i1 + 3]);
        var (Sh, Sl) = SommeDD(s1h, s1l, s2h, s2l);
        var (c1h, c1l) = ProduitDD(u1[i1 + 2], u1[i1 + 3], u2[i2 + 2], u2[i2 + 3]);
        var (c2h, c2l) = ProduitDD(u2[i2], u2[i2 + 1], u1[i1], u1[i1 + 1]);
        var (Ch2, Cl2) = SommeDD(c1h, c1l, -c2h, -c2l);
        double Ch = u1[i1 + 2] * u2[i2 + 2] - u1[i1] * u2[i2];
        double Sh2 = u1[i1] * u2[i2 + 2] + u1[i1 + 2] * u2[i2];
        double sh = r * (1.0 - sinC3 * r2);
        double ch = r2 * (-0.5 + cosC4 * r2);
        return new SinCosR(Sh, Sl + Sh * ch + Ch * sh, Ch2, Cl2 + Ch2 * ch - Sh2 * sh, impair);
    }

    private static SinCosP SinCosPrecis(double ax)
    {
        double k = ArrondiPair(invPi * ax);
        double ph = k * piH;
        double rh = (ax + ph) + ResteProduit(k, piH, ph);
        double qh = k * piL;
        double ql = ResteProduit(k, piL, qh);
        var (r0, r0e) = SommeExacte(rh, qh);
        var (rr, rl) = SommeRapide(r0, r0e + (ql + k * piL2));
        double r2h = rr * rr;
        double r2l = ResteProduit(rr, rr, r2h) + 2.0 * rr * rl;
        double v = r2h * (0.008333333333333333 - r2h * 0.0001984126984126984);
        var (th, tl) = SommeRapide(-0.16666666666666666, v);
        tl -= 9.25185853854297e-18;
        var (uh, ul) = ProduitDD(r2h, r2l, th, tl);
        var (wh, wl) = ProduitDD(rr, rl, uh, ul);
        var (Sh, Sl) = SommeDD(rr, rl, wh, wl);
        v = r2h * (0.041666666666666664 - r2h * 0.001388888888888889);
        (th, tl) = SommeRapide(-0.5, v);
        (uh, ul) = ProduitDD(r2h, r2l, th, tl);
        var (Ch, Cl) = SommeDD(1.0, 0.0, uh, ul);
        ulong ku = (ulong)k;
        int i1 = (int)(4UL * ((ku >> 7) & 127UL));
        int i2 = (int)(4UL * (ku & 127UL));
        var (a, al) = ProduitDD(u1[i1], u1[i1 + 1], u2[i2 + 2], u2[i2 + 3]);
        var (b, bl) = ProduitDD(u1[i1 + 2], u1[i1 + 3], u2[i2], u2[i2 + 1]);
        var (STh, STe) = SommeExacte(a, b);
        double STl = STe + (al + bl);
        var (c, cl) = ProduitDD(u1[i1 + 2], u1[i1 + 3], u2[i2 + 2], u2[i2 + 3]);
        var (d, dl) = ProduitDD(u1[i1], u1[i1 + 1], u2[i2], u2[i2 + 1]);
        var (CTh, CTe) = SommeExacte(c, -d);
        double CTl = CTe + (cl - dl);
        var (p1, p1l) = ProduitDD(STh, STl, Ch, Cl);
        var (p2, p2l) = ProduitDD(CTh, CTl, Sh, Sl);
        var (psh, pse) = SommeExacte(p1, p2);
        double psl = pse + (p1l + p2l);
        double smag = Math.Abs(p1) + Math.Abs(p2);
        var (q1, q1l) = ProduitDD(CTh, CTl, Ch, Cl);
        var (q2, q2l) = ProduitDD(STh, STl, Sh, Sl);
        var (pch, pce) = SommeExacte(q1, -q2);
        double pcl = pce + (q1l - q2l);
        double cmag = Math.Abs(q1) + Math.Abs(q2);
        (psh, psl) = SommeRapide(psh, psl);
        (pch, pcl) = SommeRapide(pch, pcl);
        if (((ku >> 14) & 1UL) == 1UL) { psh = -psh; psl = -psl; pch = -pch; pcl = -pcl; }
        return new SinCosP(psh, psl, pch, pcl, smag, cmag);
    }

    private static double EpsPrecisSC(double mag) => epsPrecis * mag + 2.4e-35;

    private static double SinPetitPrecis(double x)
    {
        double c0 = -0x1.5555555555555p-3, c1 = -0x1.55554b00de7e8p-57, c2 = 0x1.111111110848p-7;
        double x2h = x * x;
        double x2l = ResteProduit(x, x, x2h);
        var (h, l) = SommeRapide(c0, c2 * x2h + c1);
        (h, l) = ProduitDD(h, l, x2h, x2l);
        (h, l) = ProduitDD(h, l, x, 0.0);
        var (s, e) = SommeRapide(x, h);
        return ArrondiTeste(s, l + e, Math.Abs(x) * epsPrecis);
    }

    private static readonly double[] sinPA = new[] { -0x1.5555555555555p-3, 0x1.1111111111111p-7, -0x1.a01a01a01a01ap-13, 0x1.71de3a556c734p-19 };
    private static readonly double[] tanPA = new[] { 0x1.5555555555555p-2, 0x1.1111111111111p-3, 0x1.ba1ba1ba1ba1cp-5, 0x1.664f4882c10fap-6, 0x1.226e355e6c23dp-7 };

    private static double PetitArgument(double x, double[] P)
    {
        double x2 = x * x;
        double p = P[P.Length - 1];
        for (int i = P.Length - 2; i >= 0; i--) p = P[i] + x2 * p;
        double f = (x * x2) * p;
        double e = Math.Abs(f) * 0x1p-49;
        double ub = (f + e) + x;
        double lb = (f - e) + x;
        return ub == lb ? ub : double.NaN;
    }

    public static double Sinus(double x)
    {
        double ax = Math.Abs(x);
        if (!(ax < double.PositiveInfinity)) return double.NaN;
        if (ax < 0x1p-26) return x;
        if (ax < 0.03125)
        {
            double r = PetitArgument(x, sinPA);
            if (!double.IsNaN(r)) return r;
            if (ax < 0x1p-16) r = SinPetitPrecis(x);
            else
            {
                var p = SinCosPrecis(ax);
                r = ArrondiTeste(p.Sh, p.Sl, EpsPrecisSC(p.Smag));
                if (!double.IsNaN(r) && x < 0) r = -r;
            }
            if (!double.IsNaN(r)) return r;
        }
        else if (ax < 2147483648.0)
        {
            var q = SinCosRapides(ax);
            bool neg = (x < 0) != (q.Impair == 1);
            double r = ArrondiTeste(q.Sh, q.Sl, epsSin);
            if (!double.IsNaN(r)) return neg ? -r : r;
            var p = SinCosPrecis(ax);
            r = ArrondiTeste(p.Sh, p.Sl, EpsPrecisSC(p.Smag));
            if (!double.IsNaN(r)) return x < 0 ? -r : r;
        }
        return Ziv(Fonction.Sin, x, 0.0);
    }

    public static double Cosinus(double x)
    {
        double ax = Math.Abs(x);
        if (!(ax < double.PositiveInfinity)) return double.NaN;
        if (ax < 0x1p-27) return 1.0;
        if (ax < 2147483648.0)
        {
            var q = SinCosRapides(ax);
            double r = ArrondiTeste(q.Ch, q.Cl, epsSin);
            if (!double.IsNaN(r)) return q.Impair == 1 ? -r : r;
            var p = SinCosPrecis(ax);
            r = ArrondiTeste(p.Ch, p.Cl, EpsPrecisSC(p.Cmag));
            if (!double.IsNaN(r)) return r;
        }
        return Ziv(Fonction.Cos, x, 0.0);
    }

    public static double Tangente(double x)
    {
        double ax = Math.Abs(x);
        if (!(ax < double.PositiveInfinity)) return double.NaN;
        if (ax < 0x1p-27) return x;
        if (ax < 0.03125)
        {
            double r = PetitArgument(x, tanPA);
            if (!double.IsNaN(r)) return r;
        }
        if (ax < 2147483648.0)
        {
            if (ax >= 0.03125)
            {
                var q = SinCosRapides(ax);
                var (nh, nl) = SommeExacte(q.Sh, q.Sl);
                var (dh, dl) = SommeExacte(q.Ch, q.Cl);
                var (t, tl) = QuotientDD(nh, nl, dh, dl);
                double eps = ((epsSin + Math.Abs(t) * epsSin) / Math.Abs(dh)) * 1.0000001 + Math.Abs(t) * 0x1p-100;
                double r = ArrondiTeste(t, tl, eps);
                if (!double.IsNaN(r)) return x < 0 ? -r : r;
            }
            var p = SinCosPrecis(ax);
            var (t2, tl2) = QuotientDD(p.Sh, p.Sl, p.Ch, p.Cl);
            double es = EpsPrecisSC(p.Smag), ec = EpsPrecisSC(p.Cmag);
            double eps2 = ((es + Math.Abs(t2) * ec) / Math.Abs(p.Ch)) * 1.0000001 + Math.Abs(t2) * 0x1p-100;
            double r2 = ArrondiTeste(t2, tl2, eps2);
            if (!double.IsNaN(r2)) return x < 0 ? -r2 : r2;
        }
        return Ziv(Fonction.Tan, x, 0.0);
    }

    // ─── exp ─────────────────────────────────────────────────────────────

    public static double Exponentielle(double x)
    {
        double ax = Math.Abs(x);
        if (ax <= 0x1p-54) return 1.0 + x;
        if (double.IsNaN(x)) return double.NaN;
        if (ax >= expMax)
        {
            if (ax == double.PositiveInfinity) return x < 0 ? 0.0 : double.PositiveInfinity;
            if (x > 0) return double.PositiveInfinity;
            if (ax >= expMin) return 0.0;
        }
        double t = ArrondiPair(x * expS);
        int ie = (int)Math.Floor(t / 4096.0);
        int tMod = (int)((long)t - (long)ie * 4096L);
        int i0 = 2 * (tMod >> 6);
        int i1 = 2 * (tMod & 63);
        var (th, tl) = ProduitDD(t0[i0 + 1], t0[i0], t1[i1 + 1], t1[i1]);
        double dx = (x - expL2H * t) + expL2L * t;
        double dx2 = dx * dx;
        double p = (1.0 + dx * 0.5) + dx2 * (expC2 + dx * expC3);
        double fh = th;
        double fl = tl + (th * dx) * p;
        if (x < expSous)
        {
            double c2 = DeuxPuissance(-ie - 1022);
            var (s, e) = SommeRapide(c2, fh);
            fh = s; fl += e;
            double ub0 = fh + (fl + expEps);
            double lb0 = fh + (fl - expEps);
            if (ub0 != lb0) return Ziv(Fonction.Exp, x, 0.0);
            return (lb0 - c2) * DeuxPuissance(ie + 64) * 0x1p-64;
        }
        double ub = fh + (fl + expEps);
        double lb = fh + (fl - expEps);
        if (ub != lb) return Ziv(Fonction.Exp, x, 0.0);
        return ie > 1023 ? lb * DeuxPuissance(ie - 1) * 2.0 : lb * DeuxPuissance(ie);
    }

    // ─── log ─────────────────────────────────────────────────────────────

    private static double LogMinuscule(double x)
    {
        if (x == 1.0) return 0.0;
        double r = x - 1.0, r2 = r * r;
        double p6 = logTiny[4] + r * logTiny[5];
        double p4 = (logTiny[2] + r * logTiny[3]) + r2 * p6;
        double p2 = (logTiny[0] + r * logTiny[1]) + r2 * p4;
        var (h, l) = SommeRapide(r, r2 * p2);
        double lb = h + (l - logTinyEps * r);
        double ub = h + (l + logTinyEps * r);
        if (lb == ub) return lb;
        return Ziv(Fonction.Log, x, 0.0);
    }

    public static double Logarithme(double x)
    {
        if (!(x > 0)) return x == 0.0 ? double.NegativeInfinity : double.NaN;
        if (x == double.PositiveInfinity) return double.PositiveInfinity;
        if (x >= 0.998046875 && x < 1.001953125) return LogMinuscule(x);
        int e = Exposant(x);
        ulong m = (ulong)Fois2(x, 52 - e);
        int c = m >= logRacine2 ? 1 : 0;
        e += c;
        int i = (int)(m >> (c != 0 ? 44 : 43));
        double y = ((double)m * 0x1p-52) * (c != 0 ? 0.5 : 1.0);
        int j = i - 362;
        double r = inverse[j];
        double l1 = logInv[2 * j], l2 = logInv[2 * j + 1];
        double ry = r * y;
        double z = (ry - 1.0) + ResteProduit(r, y, ry);
        double z2 = z * z;
        double p45 = logP[5] * z + logP[4];
        double p23 = logP[3] * z + logP[2];
        double ph = ((p45 * z2 + p23) * z + logP[1]) * z2;
        double ee = e;
        var (h, l0) = SommeRapide(ee * log2H + l1, z);
        double l = ee * log2L + (ph + (l0 + l2));
        double gauche = h + (l - logErr);
        double droite = h + (l + logErr);
        if (gauche == droite) return gauche;
        return Ziv(Fonction.Log, x, 0.0);
    }

    // ─── atan, atan2 ─────────────────────────────────────────────────────

    private static int IndiceAtan(double ax)
    {
        uint haut = (uint)(BitConverter.DoubleToUInt64Bits(ax) >> 32);
        int ic = (int)(3u * ((haut >> 19) - 2030u));
        ulong ut = (haut >> 3) & 0xffffUL;
        ulong ut2 = (ut * ut) >> 16;
        return (int)Math.Floor((atanC[ic] * 65536.0 + (double)ut * atanC[ic + 1] - (double)ut2 * atanC[ic + 2]) / 33554432.0);
    }

    private static (double h, double l, double e) AtanMorceaux(double x)
    {
        double ax = Math.Abs(x);
        double sgn = x < 0 ? -1.0 : 1.0;
        double aH, aL, h;
        if (ax > atanGrand)
        {
            aH = sgn * demiPiH; aL = sgn * demiPiL; h = -1.0 / x;
        }
        else
        {
            int i = IndiceAtan(ax);
            double ta = sgn * atanA[2 * i];
            double id = sgn * i;
            aL = sgn * atanA[2 * i + 1] + atanPi256L * id;
            h = (x - ta) / (1.0 + x * ta);
            aH = atanPi256H * id;
        }
        double h2 = h * h, h4 = h2 * h2;
        double f = (atanCh[0] + h2 * atanCh[1]) + h4 * (atanCh[2] + h2 * atanCh[3]);
        aL = h * f + aL;
        return (aH, aL, h * atanE);
    }

    private static (double h, double l, double mag) AtanPrecis(double qh, double ql)
    {
        int i = qh < atanPetit ? 0 : IndiceAtan(qh);
        double h, hl;
        if (i == 0)
        {
            h = qh; hl = ql;
        }
        else
        {
            double ta = atanA[2 * i];
            double zta = qh * ta;
            double ztal = ResteProduit(qh, ta, zta) + ql * ta;
            var (zmta, zmtal) = SommeExacte(qh - ta, ql);
            double v = 1.0 + zta;
            double dv = 1.0 - v;
            double ev = (dv + zta) - ((dv + v) - 1.0) + ztal;
            double r = 1.0 / v;
            double rv = r * v;
            double rl = (((1.0 - rv) - ResteProduit(r, v, rv)) - ev * r) * r;
            h = r * zmta;
            hl = ResteProduit(r, zmta, h) + rl * zmta + r * zmtal;
        }
        var (h2, h2l) = ProduitDDRenorme(h, hl, h, hl);
        double h4 = h2 * h2;
        var (h3, h3l) = ProduitDDRenorme(h, hl, h2, h2l);
        double fl = h2 * ((atanRCl[0] + h2 * atanRCl[1]) + h4 * (atanRCl[2] + h2 * atanRCl[3]));
        double ch = atanRChH[2] + fl;
        double cll = (atanRChH[2] - ch) + fl + atanRChL[2];
        for (int k = 1; k >= 0; k--)
        {
            (ch, cll) = ProduitDDRenorme(h2, h2l, ch, cll);
            double th = ch + atanRChH[k];
            double tl = (atanRChH[k] - th) + ch;
            ch = th;
            cll += tl + atanRChL[k];
        }
        var (f, fl2) = ProduitDDRenorme(h3, h3l, ch, cll);
        double ah, al, at;
        if (i == 0)
        {
            ah = h; al = f; at = fl2 + hl;
        }
        else
        {
            double df = atanA[2 * i + 1];
            double id = i;
            ah = atanRPi256_0 * id; al = atanRPi256_1 * id; at = atanRPi256_2 * id;
            (al, at) = SommeDDAtan(al, at, df, 0.0);
            (al, at) = SommeDDAtan(al, at, h, hl);
            (al, at) = SommeDDAtan(al, at, f, fl2);
        }
        var (v0, v2a) = SommeRapide(ah, al);
        var (v1, v2b) = SommeExacte(v2a, at);
        return (v0, v1 + v2b, Math.Abs(ah) + Math.Abs(al) + Math.Abs(h));
    }

    public static double ArcTangente(double x)
    {
        double ax = Math.Abs(x);
        if (double.IsNaN(x)) return double.NaN;
        if (ax < atanPetit)
        {
            if (ax < 0x1p-27) return x;
            double x2 = x * x, x3 = x * x2, x4 = x2 * x2;
            double f = x3 * ((atanCh2[0] + x2 * atanCh2[1]) + x4 * (atanCh2[2] + x2 * atanCh2[3]));
            double ub0 = (f + f * atanEpsP) + x;
            double lb0 = (f - f * atanEpsM) + x;
            if (ub0 == lb0) return ub0;
            var (dH, dL, dMag) = AtanPrecis(ax, 0.0);
            double r0 = ArrondiTeste(dH, dL, epsPrecis * dMag);
            if (!double.IsNaN(r0)) return x < 0 ? -r0 : r0;
            return Ziv(Fonction.Atan, x, 0.0);
        }
        if (ax >= atanEnorme) return x < 0 ? -(demiPiH + demiPiL) : demiPiH + demiPiL;
        var (aH, aL, aE) = AtanMorceaux(x);
        double ub = (aL + aE) + aH;
        double lb = (aL - aE) + aH;
        if (ub == lb) return ub;
        if (ax <= 1.0)
        {
            var (dH, dL, dMag) = AtanPrecis(ax, 0.0);
            double r = ArrondiTeste(dH, dL, epsPrecis * dMag);
            if (!double.IsNaN(r)) return x < 0 ? -r : r;
        }
        else
        {
            double qh = 1.0 / ax;
            double p = qh * ax;
            double ql = ((1.0 - p) - ResteProduit(qh, ax, p)) / ax;
            var (dH, dL, dMag) = AtanPrecis(qh, ql);
            var (h, e) = SommeRapide(demiPiH, -dH);
            double l = e + (demiPiL - dL) + demiPiL2;
            double r = ArrondiTeste(h, l, epsPrecis * (dMag + demiPiH));
            if (!double.IsNaN(r)) return x < 0 ? -r : r;
        }
        return Ziv(Fonction.Atan, x, 0.0);
    }

    private static double QuotientMinuscule(double num, double den)
    {
        int en = Exposant(num), ed = Exposant(den);
        double nn = Fois2(num, -en), dd = Fois2(den, -ed);
        double qh = nn / dd;
        double ph = qh * dd;
        double reste = (nn - ph) - ResteProduit(qh, dd, ph);
        int E = en - ed;
        int eq = E + Exposant(qh);
        if (eq >= -1022) return Fois2(qh, E);
        if (eq < -1076) return 0.0;
        double a = qh * DeuxPuissance(1074 + E);
        double fl = Math.Floor(a);
        double f = a - fl;
        double n = (f > 0.5 || (f == 0.5 && reste > 0)) ? fl + 1.0 : fl;
        return n * 0x1p-1074;
    }

    public static double ArcTangente2(double y, double x)
    {
        if (double.IsNaN(x) || double.IsNaN(y)) return double.NaN;
        bool neg = double.IsNegative(y);
        double ax = Math.Abs(x), ay = Math.Abs(y);
        if (ay == 0.0) return !double.IsNegative(x) ? y : (neg ? -grandPiH : grandPiH);
        if (ax == 0.0) return neg ? -demiPiH : demiPiH;
        if (ay == double.PositiveInfinity)
        {
            double v = ax == double.PositiveInfinity ? (x > 0 ? grandPiH * 0.25 : 2.356194490192345) : demiPiH;
            return neg ? -v : v;
        }
        if (ax == double.PositiveInfinity)
        {
            double v = x > 0 ? 0.0 : grandPiH;
            return neg ? -v : v;
        }
        bool echange = ay > ax;
        double num = echange ? ax : ay;
        double den = echange ? ay : ax;
        if (Exposant(num) - Exposant(den) <= -62)
        {
            if (!echange && x > 0) { double r0 = QuotientMinuscule(num, den); return neg ? -r0 : r0; }
            double q = num / den;
            double oh0 = echange ? demiPiH : grandPiH, ol0 = echange ? demiPiL : grandPiL;
            double sq = echange ? (x > 0 ? -1.0 : 1.0) : -1.0;
            var (h0, e0) = SommeRapide(oh0, sq * q);
            double r1 = ArrondiTeste(h0, e0 + ol0, Math.Abs(q) * 0x1p-52 + 1e-31);
            if (!double.IsNaN(r1)) return neg ? -r1 : r1;
            return Ziv(Fonction.Atan2, y, x);
        }
        double k = den > 1e150 ? 0x1p-970 : (den < 1e-150 ? 0x1p+104 : 1.0);
        double nn = num * k, dd = den * k;
        double qh = nn / dd;
        double ph = qh * dd;
        double ql = ((nn - ph) - ResteProduit(qh, dd, ph)) / dd;
        double ah, al, e;
        if (qh < atanPetit)
        {
            double q2 = qh * qh;
            double f = qh * q2 * ((atanCh2[0] + q2 * atanCh2[1]) + q2 * q2 * (atanCh2[2] + q2 * atanCh2[3]));
            ah = qh; al = f + ql;
            e = Math.Abs(f) * atanEpsP + Math.Abs(ql) * (q2 + 0x1p-52) + qh * 1.2e-32;
        }
        else
        {
            var (mH, mL, mE) = AtanMorceaux(qh);
            ah = mH; al = mL + ql / (1.0 + qh * qh);
            e = Math.Abs(mE) + Math.Abs(ql) * 0x1p-52 + Math.Abs(al) * 0x1p-53;
        }
        double oh = 0.0, ol = 0.0, sgn = 1.0;
        if (echange) { oh = demiPiH; ol = demiPiL; sgn = -1.0; }
        if (x < 0) { oh = grandPiH - oh; ol = grandPiL - ol; sgn = -sgn; }
        var (h, b0) = SommeExacte(oh, sgn * ah);
        double l = b0 + (ol + sgn * al);
        double r = ArrondiTeste(h, l, e + Math.Abs(l) * 0x1p-53 + (oh != 0.0 ? 2e-32 : 0.0));
        if (!double.IsNaN(r)) return neg ? -r : r;
        var (dH, dL, dMag) = AtanPrecis(qh, ql);
        (h, b0) = SommeExacte(oh, sgn * dH);
        l = b0 + (ol + sgn * dL);
        r = ArrondiTeste(h, l, epsPrecis * (dMag + Math.Abs(oh)) + (oh != 0.0 ? 1e-32 : 0.0));
        if (!double.IsNaN(r)) return neg ? -r : r;
        return Ziv(Fonction.Atan2, y, x);
    }

    // ─── asin, acos ──────────────────────────────────────────────────────

    private static double AsinAcosPrecis(double x, bool acos)
    {
        double ax = Math.Abs(x);
        if (ax <= 0.5)
        {
            double p = ax * ax;
            var (d, de) = SommeRapide(1.0, -p);
            double dl = de - ResteProduit(ax, ax, p);
            var (c, cl) = RacineDD(d, dl);
            var (q, ql) = QuotientDD(ax, 0.0, c, cl);
            var (dH, dL, dMag) = AtanPrecis(q, ql);
            if (!acos) return ArrondiTeste(dH, dL, epsPrecis * dMag) * (x < 0 ? -1.0 : 1.0);
            double sg = x < 0 ? 1.0 : -1.0;
            var (h0, b00) = SommeExacte(demiPiH, sg * dH);
            return ArrondiTeste(h0, b00 + (demiPiL + sg * dL), epsPrecis * (dMag + demiPiH) + 1e-32);
        }
        double n = 1.0 - ax;
        var (dh, dl2) = SommeExacte(1.0, ax);
        var (q2, ql2) = QuotientDD(n, 0.0, dh, dl2);
        var (t, tl) = RacineDD(q2, ql2);
        var (rH, rL, rMag) = AtanPrecis(t, tl);
        double a2h = 2.0 * rH, a2l = 2.0 * rL;
        if (acos && x > 0) return ArrondiTeste(a2h, a2l, 2.0 * epsPrecis * rMag);
        if (acos)
        {
            var (h1, b1) = SommeRapide(grandPiH, -a2h);
            return ArrondiTeste(h1, b1 + (grandPiL - a2l), 2.0 * epsPrecis * rMag + epsPrecis * grandPiH + 1e-31);
        }
        var (h2, b2) = SommeRapide(demiPiH, -a2h);
        return ArrondiTeste(h2, b2 + (demiPiL - a2l), 2.0 * epsPrecis * rMag + epsPrecis * demiPiH + 1e-32) * (x < 0 ? -1.0 : 1.0);
    }

    private static double AsinNoyau(double z, double zl, double t, int jd, double f0h, double f0l, double eps)
    {
        int j = 8 * jd;
        double t2 = t * t;
        double d = t * ((asinCC[j + 2] + t * asinCC[j + 3]) + t2 * ((asinCC[j + 4] + t * asinCC[j + 5]) + t2 * (asinCC[j + 6] + t * asinCC[j + 7])));
        var (pH, pL) = ProduitDD(z, zl, asinCC[j], asinCC[j + 1] + d);
        var (sH, sL) = SommeDD(f0h, f0l, pH, pL);
        return ArrondiTeste(sH, sL, eps);
    }

    public static double ArcSinus(double x)
    {
        double ax = Math.Abs(x);
        if (!(ax <= 1.0)) return double.NaN;
        double t, z, zl, f0h, f0l, eps;
        int jd;
        if (ax > 0.5)
        {
            f0h = x < 0 ? -demiPiH : demiPiH;
            f0l = x < 0 ? -demiPiL : demiPiL;
            if (ax == 1.0) return f0h + f0l;
            double t0v = 2.0 - 2.0 * ax;
            jd = (int)ArrondiPair(t0v * 32.0);
            z = Math.Sqrt(t0v) * (x < 0 ? 1.0 : -1.0);
            double zz = z * z;
            zl = ((zz - t0v) + ResteProduit(z, z, zz)) * ((-0.5 / t0v) * z);
            t = 0.25 * t0v - jd * 0.0078125;
            eps = Math.Abs(z * t) * asinEpsGrand;
        }
        else
        {
            if (ax < asinToutPetit) return x;
            f0h = 0.0; f0l = 0.0;
            double xx = x * x;
            jd = (int)ArrondiPair(xx * 128.0);
            t = (xx - jd * 0.0078125) + ResteProduit(x, x, xx);
            z = x; zl = 0.0;
            eps = Math.Abs(z * t) * asinEpsPetit;
        }
        double r = AsinNoyau(z, zl, t, jd, f0h, f0l, eps);
        if (!double.IsNaN(r)) return r;
        double p = AsinAcosPrecis(x, false);
        if (!double.IsNaN(p)) return p;
        return Ziv(Fonction.Asin, x, 0.0);
    }

    public static double ArcCosinus(double x)
    {
        double ax = Math.Abs(x);
        if (!(ax <= 1.0)) return double.NaN;
        double t, z, zl, f0h, f0l, eps;
        int jd;
        if (ax > 0.5)
        {
            f0h = x < 0 ? grandPiH : 0.0;
            f0l = x < 0 ? grandPiL : 0.0;
            if (ax == 1.0) return f0h + f0l;
            double t0v = 2.0 - 2.0 * ax;
            jd = (int)ArrondiPair(t0v * 32.0);
            z = Math.Sqrt(t0v) * (x < 0 ? -1.0 : 1.0);
            double zz = z * z;
            zl = ((zz - t0v) + ResteProduit(z, z, zz)) * ((-0.5 / t0v) * z);
            t = 0.25 * t0v - jd * 0.0078125;
            eps = Math.Abs(z * t) * acosEpsGrand + 0x1p-105;
        }
        else
        {
            f0h = demiPiH; f0l = demiPiL;
            if (ax <= 0x1p-15)
            {
                double v = ax <= acosRien ? 0.0 : (x * x) * (acosC * x);
                var (h, b0) = SommeRapide(f0h, -x);
                double l = v + (b0 + f0l);
                double lb = h + (l - acosEps1);
                double ub = h + (l + acosEps1);
                if (lb == ub) return lb;
                double p0 = AsinAcosPrecis(x, true);
                return double.IsNaN(p0) ? Ziv(Fonction.Acos, x, 0.0) : p0;
            }
            double xx = x * x;
            jd = (int)ArrondiPair(xx * 128.0);
            t = (xx - jd * 0.0078125) + ResteProduit(x, x, xx);
            z = -x; zl = 0.0;
            eps = (z * t) * acosEpsPetit;
        }
        double r = AsinNoyau(z, zl, t, jd, f0h, f0l, eps);
        if (!double.IsNaN(r)) return r;
        double p = AsinAcosPrecis(x, true);
        if (!double.IsNaN(p)) return p;
        return Ziv(Fonction.Acos, x, 0.0);
    }

    // ─── pow ─────────────────────────────────────────────────────────────

    private static (double h, double l) LogDD(double a)
    {
        int e = Exposant(a);
        ulong m = (ulong)Fois2(a, 52 - e);
        int c = m >= logRacine2 ? 1 : 0;
        e += c;
        int i = (int)(m >> (c != 0 ? 44 : 43));
        double y = ((double)m * 0x1p-52) * (c != 0 ? 0.5 : 1.0);
        int j = i - 362;
        double r = inverse[j];
        double l1 = logInv[2 * j], l2 = logInv[2 * j + 1];
        double ry = r * y;
        double z = (ry - 1.0) + ResteProduit(r, y, ry);
        double Q = logQ[0] + z * (logQ[1] + z * (logQ[2] + z * (logQ[3] + z * (logQ[4] + z * (logQ[5] + z * logQ[6])))));
        double ph = z * Q, pl = ResteProduit(z, Q, ph);
        var (th, tl) = SommeRapide(-0.25, ph); tl += pl;
        ph = z * th; pl = ResteProduit(z, th, ph) + z * tl;
        (th, tl) = SommeRapide(0x1.5555555555555p-2, ph); tl += 0x1.5555555555555p-56 + pl;
        ph = z * th; pl = ResteProduit(z, th, ph) + z * tl;
        (th, tl) = SommeRapide(-0.5, ph); tl += pl;
        ph = z * th; pl = ResteProduit(z, th, ph) + z * tl;
        (th, tl) = SommeRapide(1.0, ph); tl += pl;
        double L1h = z * th, L1l = ResteProduit(z, th, L1h) + z * tl;
        double ee = e;
        double A = ee * log2H + l1;
        double bh = ee * log2L;
        double bl = ResteProduit(ee, log2L, bh) + ee * log2LL;
        var (h1, e1) = SommeExacte(A, L1h);
        var (h2, e2) = SommeExacte(h1, bh);
        return SommeRapide(h2, ((e1 + e2) + (l2 + L1l)) + bl);
    }

    private static (double h, double l, int e) ExpDD(double zh, double zl)
    {
        double t = ArrondiPair(zh * expS);
        int ie = (int)Math.Floor(t / 4096.0);
        int tMod = (int)((long)t - (long)ie * 4096L);
        int i0 = 2 * (tMod >> 6);
        int i1 = 2 * (tMod & 63);
        var (th, tl) = ProduitDD(t0[i0 + 1], t0[i0], t1[i1 + 1], t1[i1]);
        double dx = zh - expL2H * t;
        double dxl = expL2L * t;
        double dxll = expL2LL * t + ResteProduit(expL2L, t, dxl);
        var (dx1, b1) = SommeExacte(dx, dxl);
        var (dxh, dxl2) = SommeExacte(dx1, (b1 + dxll) + zl);
        double fh = expaChH[6], fl = expaChL[6];
        for (int i = 5; i >= 0; i--)
        {
            var (p, pl) = ProduitDD(dxh, dxl2, fh, fl);
            var (s, e) = SommeExacte(expaChH[i], p);
            fh = s; fl = e + (expaChL[i] + pl);
        }
        var (gh, gl) = ProduitDD(dxh, dxl2, fh, fl);
        var (g2, g2l) = ProduitDD(gh, gl, th, tl);
        var (xH, xL) = SommeDD(th, tl, g2, g2l);
        return (xH, xL, ie);
    }

    private static double PuissanceDeDeux(int E)
    {
        if (E > 1023) return double.PositiveInfinity;
        if (E >= -1074) return DeuxPuissance(E);
        return 0.0;
    }

    private static double PuissanceExacte(double a, double y)
    {
        var (ma, ea) = Decomposer(a);
        while ((ma & 1UL) == 0UL) { ma >>= 1; ea += 1; }
        var (my, ey) = Decomposer(y);
        while ((my & 1UL) == 0UL) { my >>= 1; ey += 1; }
        int sgnY = y < 0 ? -1 : 1;
        ulong b = ma;
        int n, E;
        if (ey >= 0)
        {
            if (ma == 1UL)
            {
                if (ey > 20) return PuissanceDeDeux(sgnY * ea > 0 ? 4096 : -4096);
                double prod = (double)ea * y;
                return PuissanceDeDeux((int)Math.Max(-4096.0, Math.Min(4096.0, prod)));
            }
            if (y < 0 || ey > 6 || (double)Exposant((double)ma) * y > 54.0) return double.NaN;
            n = (int)y;
            E = ea * n;
        }
        else
        {
            int k = -ey;
            if (k > 60) return double.NaN;
            long dk = 1L << k;
            if ((long)ea % dk != 0L) return double.NaN;
            if (ma == 1UL)
            {
                double prod = (double)((long)ea / dk) * (double)my * (double)sgnY;
                return PuissanceDeDeux((int)Math.Max(-4096.0, Math.Min(4096.0, prod)));
            }
            if (k > 5 || y < 0) return double.NaN;
            for (int step = 0; step < k; step++)
            {
                ulong s = (ulong)Math.Floor(Math.Sqrt((double)b));
                while ((s + 1UL) * (s + 1UL) <= b) s += 1UL;
                while (s * s > b) s -= 1UL;
                if (s * s != b) return double.NaN;
                b = s;
            }
            if ((double)Exposant((double)b) * (double)my > 54.0) return double.NaN;
            n = (int)my;
            E = (int)((long)ea / dk) * n;
        }
        var P = UN_MOT;
        var B = GDepuis(b);
        for (int step = 0; step < n; step++) P = GMultiplier(P, B);
        return GArrondi(P, -E);
    }

    private static double PuissanceEntiere(double a, int n)
    {
        int k = Math.Abs(n);
        double bh = a, bl = 0.0, rh = 1.0, rl = 0.0;
        while (true)
        {
            if ((k & 1) == 1)
            {
                var (p, pl) = ProduitDD(rh, rl, bh, bl);
                (rh, rl) = SommeRapide(p, pl);
            }
            k >>= 1;
            if (k == 0) break;
            var (q, ql) = ProduitDD(bh, bl, bh, bl);
            (bh, bl) = SommeRapide(q, ql);
        }
        if (n < 0)
        {
            var (q, ql) = QuotientDD(1.0, 0.0, rh, rl);
            (rh, rl) = SommeRapide(q, ql);
        }
        if (!(rh > 9.332636185032189e-302 && rh < 1.0715086071862673e301)) return double.NaN;
        return ArrondiTeste(rh, rl, Math.Abs(rh) * epsPrecis);
    }

    private static double PuissancePositive(double a, double y)
    {
        if (Math.Abs(y) <= 64.0 && Math.Floor(y) == y)
        {
            double r = PuissanceEntiere(a, (int)y);
            if (!double.IsNaN(r)) return r;
        }
        var (lH, lL) = LogDD(a);
        double zh = y * lH;
        double zl = ResteProduit(y, lH, zh) + y * lL;
        if (zh > 2000.0) return double.PositiveInfinity;
        if (zh < -2000.0) return 0.0;
        if (Math.Abs(zh) <= 708.0)
        {
            var (xH, xL, xE) = ExpDD(zh, zl);
            double eps = Math.Abs(xH) * (Math.Abs(y) * 0x1p-92 + epsPrecis + Math.Abs(zh) * 0x1p-102);
            double r = ArrondiTeste(xH, xL, eps);
            if (!double.IsNaN(r)) return r * DeuxPuissance(xE);
        }
        double exacte = PuissanceExacte(a, y);
        if (!double.IsNaN(exacte)) return exacte;
        return Ziv(Fonction.Pow, a, y);
    }

    public static double Puissance(double x, double y)
    {
        if (double.IsNaN(y)) return double.NaN;
        if (y == 0.0) return 1.0;
        if (double.IsNaN(x)) return double.NaN;
        double ay = Math.Abs(y);
        bool entier = ay < double.PositiveInfinity && Math.Floor(ay) == ay;
        bool impair = entier && ay < 9007199254740992.0 && ((ulong)ay & 1UL) == 1UL;
        if (x == double.PositiveInfinity) return y > 0 ? double.PositiveInfinity : 0.0;
        if (x == double.NegativeInfinity) return y > 0 ? (impair ? double.NegativeInfinity : double.PositiveInfinity) : (impair ? -0.0 : 0.0);
        if (x == 0.0)
        {
            bool neg = double.IsNegative(x) && impair;
            if (y > 0) return neg ? -0.0 : 0.0;
            return neg ? double.NegativeInfinity : double.PositiveInfinity;
        }
        double ax = Math.Abs(x);
        if (ay == double.PositiveInfinity)
        {
            if (ax == 1.0) return double.NaN;
            return (ax > 1.0) == (y > 0) ? double.PositiveInfinity : 0.0;
        }
        if (x < 0 && !entier) return double.NaN;
        double sgn = (x < 0 && impair) ? -1.0 : 1.0;
        if (y == 1.0) return x;
        if (y == -1.0) return 1.0 / x;
        if (y == 2.0) return x * x;
        if (y == 0.5) return Math.Sqrt(x);
        if (ax == 1.0) return sgn;
        return sgn * PuissancePositive(ax, y);
    }
}
`;

export const MATHS_EXACTES_CS = convertirHexaCs(CORPS_CS);
