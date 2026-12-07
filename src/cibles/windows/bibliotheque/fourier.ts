/**
 * Transformée de Fourier (Z2.5) pour la cible Windows (C# / Humalis/Valeurs.cs) :
 * - TransformeeFourier, Spectre, TransformeeInverseFourier
 * Algorithme Cooley-Tukey radix-2 + Bluestein O(N log N) pour toutes tailles N >= 1.
 */
export const FOURIER_CS = String.raw`
    // ─── Transformée de Fourier (Z2.5) ─────────────────────────────────

    static void FftRadix2(double[] re, double[] im, int n, bool inverse)
    {
        var j = 0;
        for (var i = 1; i < n; i++)
        {
            var bit = n >> 1;
            for (; (j & bit) != 0; bit >>= 1) j ^= bit;
            j ^= bit;
            if (i < j)
            {
                (re[i], re[j]) = (re[j], re[i]);
                (im[i], im[j]) = (im[j], im[i]);
            }
        }
        var signe = inverse ? 1.0 : -1.0;
        for (var len = 2; len <= n; len <<= 1)
        {
            var ang = (signe * 2.0 * Math.PI) / len;
            double wlenRe = MathsExactes.Cosinus(ang), wlenIm = MathsExactes.Sinus(ang);
            var demi = len >> 1;
            for (var i = 0; i < n; i += len)
            {
                double wRe = 1.0, wIm = 0.0;
                for (var k = 0; k < demi; k++)
                {
                    int i1 = i + k, i2 = i1 + demi;
                    double uRe = re[i1], uIm = im[i1];
                    double vRe = re[i2] * wRe - im[i2] * wIm;
                    double vIm = re[i2] * wIm + im[i2] * wRe;
                    re[i1] = uRe + vRe; im[i1] = uIm + vIm;
                    re[i2] = uRe - vRe; im[i2] = uIm - vIm;
                    var nwRe = wRe * wlenRe - wIm * wlenIm;
                    wIm = wRe * wlenIm + wIm * wlenRe;
                    wRe = nwRe;
                }
            }
        }
    }

    static void FftComplexe(double[] re, double[] im, int n, bool inverse)
    {
        if (n <= 1) return;
        if ((n & (n - 1)) == 0) { FftRadix2(re, im, n, inverse); return; }
        var m = 1;
        while (m < 2 * n - 1) m <<= 1;
        var signe = inverse ? 1.0 : -1.0;
        var cosT = new double[n];
        var sinT = new double[n];
        var deuxN = (long)n * 2L;
        for (var k = 0; k < n; k++)
        {
            var k2 = ((long)k * k) % deuxN;
            var ang = (signe * Math.PI * k2) / n;
            cosT[k] = MathsExactes.Cosinus(ang);
            sinT[k] = MathsExactes.Sinus(ang);
        }
        double[] aRe = new double[m], aIm = new double[m], bRe = new double[m], bIm = new double[m];
        for (var k = 0; k < n; k++)
        {
            aRe[k] = re[k] * cosT[k] - im[k] * sinT[k];
            aIm[k] = re[k] * sinT[k] + im[k] * cosT[k];
        }
        bRe[0] = cosT[0]; bIm[0] = -sinT[0];
        for (var k = 1; k < n; k++)
        {
            bRe[k] = cosT[k]; bIm[k] = -sinT[k];
            bRe[m - k] = cosT[k]; bIm[m - k] = -sinT[k];
        }
        FftRadix2(aRe, aIm, m, false);
        FftRadix2(bRe, bIm, m, false);
        for (var k = 0; k < m; k++)
        {
            var nr = aRe[k] * bRe[k] - aIm[k] * bIm[k];
            var ni = aRe[k] * bIm[k] + aIm[k] * bRe[k];
            aRe[k] = nr; aIm[k] = ni;
        }
        FftRadix2(aRe, aIm, m, true);
        var invM = 1.0 / m;
        for (var k = 0; k < n; k++)
        {
            double cr = aRe[k] * invM, ci = aIm[k] * invM;
            re[k] = cr * cosT[k] - ci * sinT[k];
            im[k] = cr * sinT[k] + ci * cosT[k];
        }
    }

    public static Liste TransformeeFourier(object? l)
    {
        var xs = NombresLus("transformee de fourier de", l);
        var n = xs.Count;
        var re = xs.ToArray();
        var im = new double[n];
        FftComplexe(re, im, n, false);
        var maxAmp = 0.0;
        for (var i = 0; i < n; i++)
        {
            var a = Hypot(re[i], im[i]);
            if (a > maxAmp) maxAmp = a;
        }
        var seuil = maxAmp * 1e-12;
        var res = new Liste();
        for (var i = 0; i < n; i++)
        {
            var r = Math.Abs(re[i]) <= seuil ? 0.0 : re[i];
            var g = Math.Abs(im[i]) <= seuil ? 0.0 : im[i];
            var amp = Hypot(r, g);
            if (amp <= seuil) { r = 0.0; g = 0.0; amp = 0.0; }
            var ph = (r == 0.0 && g == 0.0) ? 0.0 : MathsExactes.ArcTangente2(g, r);
            res.Add(new Fiche
            {
                ["amplitude"] = ArrondirStat(amp),
                ["imaginaire"] = ArrondirStat(g),
                ["phase"] = ArrondirStat(ph),
                ["reelle"] = ArrondirStat(r),
            });
        }
        return res;
    }

    public static Liste Spectre(object? l)
    {
        var xs = NombresLus("spectre de", l);
        var n = xs.Count;
        var re = xs.ToArray();
        var im = new double[n];
        FftComplexe(re, im, n, false);
        var maxAmp = 0.0;
        var amps = new double[n];
        for (var i = 0; i < n; i++)
        {
            amps[i] = Hypot(re[i], im[i]);
            if (amps[i] > maxAmp) maxAmp = amps[i];
        }
        var seuil = maxAmp * 1e-12;
        var res = new Liste();
        for (var i = 0; i < n; i++) res.Add(amps[i] <= seuil ? 0.0 : ArrondirStat(amps[i]));
        return res;
    }

    public static Liste TransformeeInverseFourier(object? l)
    {
        var pts = CollectionLue("transformee inverse de fourier de", l);
        var n = pts.Count;
        if (n == 0)
            throw new ArgumentException("« transformee inverse de fourier de » attend une liste non vide de points (avec reelle et imaginaire) ; celle-ci est vide.");
        var re = new double[n];
        var im = new double[n];
        for (var i = 0; i < n; i++)
        {
            if (pts[i] is not IDictionary<string, object?> pt || !pt.ContainsKey("reelle") || !pt.ContainsKey("imaginaire"))
                throw new ArgumentException("« transformee inverse de fourier de » attend une liste de points avec « reelle » et « imaginaire ».");
            re[i] = N(pt["reelle"]);
            im[i] = N(pt["imaginaire"]);
        }
        FftComplexe(re, im, n, true);
        var maxVal = 0.0;
        for (var i = 0; i < n; i++)
        {
            re[i] /= n;
            var a = Math.Abs(re[i]);
            if (a > maxVal) maxVal = a;
        }
        var seuil = maxVal * 1e-12;
        var res = new Liste();
        for (var i = 0; i < n; i++) res.Add(Math.Abs(re[i]) <= seuil ? 0.0 : ArrondirStat(re[i]));
        return res;
    }
`;
