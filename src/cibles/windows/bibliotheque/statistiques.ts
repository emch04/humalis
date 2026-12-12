/**
 * Statistiques avancées (Z2.7) pour la cible Windows (C# / Humalis/Valeurs.cs) :
 * - Variance, EcartTypeEchantillon, Quantile, Covariance, Correlation, RegressionLineaire, TestStudent
 */
export const STATISTIQUES_CS = String.raw`
    // ─── Statistiques avancées (Z2.7) ──────────────────────────────────

    static double ArrondirStat(double x)
    {
        if (!double.IsFinite(x) || x == 0.0) return 0.0;
        var v = double.Parse(x.ToString("G12", System.Globalization.CultureInfo.InvariantCulture), System.Globalization.CultureInfo.InvariantCulture);
        return v == 0.0 ? 0.0 : v;
    }

    static double LgammaStat(double z)
    {
        double[] p =
        {
            0.99999999999980993,
            676.5203681218851,
            -1259.1392167224028,
            771.32342877765313,
            -176.61502916214059,
            12.507343278686905,
            -0.13857109526572012,
            9.9843695780195716e-6,
            1.5056327351493116e-7,
        };
        if (z < 0.5)
            return MathsExactes.Logarithme(Math.PI / MathsExactes.Sinus(Math.PI * z)) - LgammaStat(1.0 - z);
        var zz = z - 1.0;
        var x = p[0];
        for (var i = 1; i < p.Length; i++) x += p[i] / (zz + i);
        var t = zz + 7.5;
        return 0.5 * MathsExactes.Logarithme(2.0 * Math.PI) + (zz + 0.5) * MathsExactes.Logarithme(t) - t + MathsExactes.Logarithme(x);
    }

    static double BetacfStat(double a, double b, double x)
    {
        const double fpmin = 1e-300;
        const double eps = 3e-15;
        double qab = a + b, qap = a + 1.0, qam = a - 1.0;
        double c = 1.0, d = 1.0 - (qab * x) / qap;
        if (Math.Abs(d) < fpmin) d = fpmin;
        d = 1.0 / d;
        var h = d;
        for (var m = 1; m <= 200; m++)
        {
            double dm = m, m2 = 2.0 * dm;
            var aa = (dm * (b - dm) * x) / ((qam + m2) * (a + m2));
            d = 1.0 + aa * d;
            if (Math.Abs(d) < fpmin) d = fpmin;
            c = 1.0 + aa / c;
            if (Math.Abs(c) < fpmin) c = fpmin;
            d = 1.0 / d;
            h *= d * c;
            aa = (-(a + dm) * (qab + dm) * x) / ((a + m2) * (qap + m2));
            d = 1.0 + aa * d;
            if (Math.Abs(d) < fpmin) d = fpmin;
            c = 1.0 + aa / c;
            if (Math.Abs(c) < fpmin) c = fpmin;
            d = 1.0 / d;
            var del = d * c;
            h *= del;
            if (Math.Abs(del - 1.0) < eps) break;
        }
        return h;
    }

    static double BetaIncStat(double a, double b, double x)
    {
        if (x <= 0.0) return 0.0;
        if (x >= 1.0) return 1.0;
        var bt = MathsExactes.Exponentielle(
            LgammaStat(a + b) - LgammaStat(a) - LgammaStat(b) +
            a * MathsExactes.Logarithme(x) + b * MathsExactes.Logarithme(1.0 - x));
        if (x < (a + 1.0) / (a + b + 2.0))
            return (bt * BetacfStat(a, b, x)) / a;
        return 1.0 - (bt * BetacfStat(b, a, 1.0 - x)) / b;
    }

    static List<double> NombresStat(string mot, object? l) => CollectionLue(mot, l).Select(N).ToList();

    public static double Variance(object? l)
    {
        var n = NombresLus("variance de", l);
        var moy = n.Average();
        var ecarts = n.Sum(x => (x - moy) * (x - moy));
        return ArrondirStat(ecarts / n.Count);
    }

    public static double EcartTypeEchantillon(object? l)
    {
        var n = NombresStat("ecart type echantillon de", l);
        if (n.Count < 2)
            throw new ArgumentException($"« ecart type echantillon de » se calcule sur une liste qui a au moins deux nombres ; celle-ci en a {n.Count}.");
        var moy = n.Average();
        var ecarts = n.Sum(x => (x - moy) * (x - moy));
        return ArrondirStat(Math.Sqrt(ecarts / (n.Count - 1)));
    }

    public static double Quantile(object? qBrut, object? l)
    {
        var q = N(qBrut);
        if (!double.IsFinite(q) || q < 0.0 || q > 1.0)
            throw new ArgumentException("« quantile … de » attend une proportion entre 0 et 1.");
        var n = NombresLus("quantile … de", l).OrderBy(x => x).ToList();
        var pos = (n.Count - 1) * q;
        var bas = (int)Math.Floor(pos);
        var haut = (int)Math.Ceiling(pos);
        var frac = pos - bas;
        var valeur = bas == haut ? n[bas] : n[bas] * (1.0 - frac) + n[haut] * frac;
        return ArrondirStat(valeur);
    }

    public static double Covariance(object? u, object? v)
    {
        var xs = NombresStat("covariance de … et …", u);
        var ys = NombresStat("covariance de … et …", v);
        if (xs.Count != ys.Count)
            throw new ArgumentException($"« covariance de … et … » : les deux listes ont autant de nombres ; ici {xs.Count} et {ys.Count}.");
        if (xs.Count < 2)
            throw new ArgumentException($"« covariance de … et … » se calcule sur des listes d'au moins deux nombres ; ici {xs.Count}.");
        double mx = xs.Average(), my = ys.Average(), sxy = 0.0;
        for (var i = 0; i < xs.Count; i++) sxy += (xs[i] - mx) * (ys[i] - my);
        return ArrondirStat(sxy / (xs.Count - 1));
    }

    public static double Correlation(object? u, object? v)
    {
        var xs = NombresStat("correlation de … et …", u);
        var ys = NombresStat("correlation de … et …", v);
        if (xs.Count != ys.Count)
            throw new ArgumentException($"« correlation de … et … » : les deux listes ont autant de nombres ; ici {xs.Count} et {ys.Count}.");
        if (xs.Count < 2)
            throw new ArgumentException($"« correlation de … et … » se calcule sur des listes d'au moins deux nombres ; ici {xs.Count}.");
        double mx = xs.Average(), my = ys.Average(), sxx = 0.0, syy = 0.0, sxy = 0.0;
        for (var i = 0; i < xs.Count; i++)
        {
            double dx = xs[i] - mx, dy = ys[i] - my;
            sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
        }
        if (sxx == 0.0 || syy == 0.0)
            throw new ArgumentException("« correlation de … et … » : une des listes est constante (sa variance est 0).");
        var r = sxy / Math.Sqrt(sxx * syy);
        if (r > 1.0) r = 1.0;
        if (r < -1.0) r = -1.0;
        return ArrondirStat(r);
    }

    public static Fiche RegressionLineaire(object? u, object? v)
    {
        var xs = NombresStat("regression lineaire de … et …", u);
        var ys = NombresStat("regression lineaire de … et …", v);
        if (xs.Count != ys.Count)
            throw new ArgumentException($"« regression lineaire de … et … » : les deux listes ont autant de nombres ; ici {xs.Count} et {ys.Count}.");
        if (xs.Count < 2)
            throw new ArgumentException($"« regression lineaire de … et … » se calcule sur des listes d'au moins deux nombres ; ici {xs.Count}.");
        double mx = xs.Average(), my = ys.Average(), sxx = 0.0, syy = 0.0, sxy = 0.0;
        for (var i = 0; i < xs.Count; i++)
        {
            double dx = xs[i] - mx, dy = ys[i] - my;
            sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
        }
        if (sxx == 0.0)
            throw new ArgumentException("« regression lineaire de … et … » : tous les x sont identiques (impossible de tracer une droite).");
        var pente = sxy / sxx;
        var ordonnee = my - pente * mx;
        var r2 = syy == 0.0 ? 1.0 : (sxy * sxy) / (sxx * syy);
        if (r2 > 1.0) r2 = 1.0;
        if (r2 < 0.0) r2 = 0.0;
        return new Fiche
        {
            ["ordonnee"] = ArrondirStat(ordonnee),
            ["pente"] = ArrondirStat(pente),
            ["r2"] = ArrondirStat(r2),
        };
    }

    public static Fiche TestStudent(object? u, object? v)
    {
        var xs = NombresStat("test de student de … et …", u);
        var ys = NombresStat("test de student de … et …", v);
        if (xs.Count < 2 || ys.Count < 2)
            throw new ArgumentException($"« test de student de … et … » se calcule sur deux listes d'au moins deux nombres ; ici {xs.Count} et {ys.Count}.");
        double mx = xs.Average(), my = ys.Average();
        // Une liste constante a une variance nulle, même si sa moyenne s'arrondit (0,1 + 0,1 + 0,1 divisé par 3).
        var ssa = xs.All(v => v == xs[0]) ? 0.0 : xs.Sum(v => (v - mx) * (v - mx));
        var ssb = ys.All(v => v == ys[0]) ? 0.0 : ys.Sum(v => (v - my) * (v - my));
        // Test de Welch : chaque liste garde sa propre variance ; degrés de liberté de Welch-Satterthwaite.
        double da = xs.Count - 1, db = ys.Count - 1;
        double va = ssa / da / xs.Count, vb = ssb / db / ys.Count;
        var s2 = va + vb;
        if (s2 == 0.0)
            throw new ArgumentException("« test de student de … et … » : les deux listes sont constantes (variance nulle).");
        var df = 1.0 / ((va / s2) * (va / s2) / da + (vb / s2) * (vb / s2) / db);
        var t = (mx - my) / Math.Sqrt(s2);
        var x = df / (df + t * t);
        var p = BetaIncStat(df / 2.0, 0.5, x);
        if (p > 1.0) p = 1.0;
        if (p < 0.0) p = 0.0;
        return new Fiche
        {
            ["p"] = ArrondirStat(p),
            ["t"] = ArrondirStat(t),
        };
    }
`;
