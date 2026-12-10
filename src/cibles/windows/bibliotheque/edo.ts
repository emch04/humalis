/**
 * Équations différentielles ordinaires (Z2.6) pour la cible Windows (C# / Humalis/Valeurs.cs) :
 * - ResoudreEdo : RK45 Dormand-Prince adaptatif (standard) et SDIRK3(2) Alexander L-stable (raide).
 */
export const EDO_CS = String.raw`
    // ─── Équations différentielles ordinaires (Z2.6) ───────────────────

    static bool LuFactoriserEdo(double[] mat, int[] piv, int n)
    {
        for (var i = 0; i < n; i++) piv[i] = i;
        for (var k = 0; k < n; k++)
        {
            var maxR = k;
            var maxV = Math.Abs(mat[k * n + k]);
            for (var i = k + 1; i < n; i++)
            {
                var av = Math.Abs(mat[i * n + k]);
                if (av > maxV) { maxV = av; maxR = i; }
            }
            if (maxV == 0.0 || !double.IsFinite(maxV)) return false;
            if (maxR != k)
            {
                (piv[k], piv[maxR]) = (piv[maxR], piv[k]);
                for (var j = 0; j < n; j++) (mat[k * n + j], mat[maxR * n + j]) = (mat[maxR * n + j], mat[k * n + j]);
            }
            var diag = mat[k * n + k];
            // Les zéros exacts de la ligne pivot ne contribuent pas à l'élimination.
            var dernier = n - 1;
            while (dernier > k && mat[k * n + dernier] == 0.0) dernier--;
            for (var i = k + 1; i < n; i++)
            {
                var coef = mat[i * n + k];
                if (coef == 0.0) continue;
                var fac = coef / diag;
                mat[i * n + k] = fac;
                for (var j = k + 1; j <= dernier; j++) mat[i * n + j] -= fac * mat[k * n + j];
            }
        }
        return true;
    }

    static void LuResoudreEdo(double[] lu, int[] piv, double[] rhs, double[] dst, int n)
    {
        for (var i = 0; i < n; i++) dst[i] = rhs[piv[i]];
        for (var i = 1; i < n; i++)
        {
            var s = dst[i];
            for (var j = 0; j < i; j++) s -= lu[i * n + j] * dst[j];
            dst[i] = s;
        }
        for (var i = n - 1; i >= 0; i--)
        {
            var s = dst[i];
            for (var j = i + 1; j < n; j++) s -= lu[i * n + j] * dst[j];
            dst[i] = s / lu[i * n + i];
        }
    }

    static void EvaluerEdo(FonctionHumalis f, double t, double[] y, double[] dst, int n)
    {
        var yl = new Liste();
        for (var i = 0; i < n; i++) yl.Add(y[i]);
        var brut = f.Corps(new object?[] { t, yl });
        if (brut is not Liste bl || bl.Count != n)
            throw new ArgumentException($"« resoudre equation differentielle » : la fonction dérivée doit rendre une liste de {n} nombres.");
        for (var i = 0; i < n; i++)
        {
            var v = N(bl[i]);
            if (!double.IsFinite(v))
                throw new ArgumentException("« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).");
            dst[i] = v;
        }
    }

    static Fiche PointEdo(double t, double[] y, int n)
    {
        var yl = new Liste();
        for (var i = 0; i < n; i++) yl.Add(ArrondirStat(y[i]));
        return new Fiche { ["t"] = ArrondirStat(t), ["y"] = yl };
    }

    public static Liste ResoudreEdo(object? fBrut, object? y0Brut, object? t0Brut, object? t1Brut, object? pasBrut, object? raideBrut)
    {
        if (fBrut is not FonctionHumalis f)
            throw new ArgumentException("« resoudre equation differentielle » attend une fonction dérivée f(t, y).");
        var y0 = NombresStat("resoudre equation differentielle", y0Brut);
        if (y0.Count == 0)
            throw new ArgumentException("« resoudre equation differentielle » attend un état initial non vide (liste de nombres).");
        double t0 = N(t0Brut), t1 = N(t1Brut), pas = N(pasBrut);
        var raide = raideBrut is bool b && b;
        if (!double.IsFinite(pas) || pas <= 0.0)
            throw new ArgumentException("« resoudre equation differentielle » attend un pas strictement positif.");
        if (!double.IsFinite(t0) || !double.IsFinite(t1) || t1 < t0)
            throw new ArgumentException("« resoudre equation differentielle » attend un temps de fin supérieur ou égal au temps de départ.");
        var n = y0.Count;
        var y = y0.ToArray();
        var nb = (int)Math.Floor((t1 - t0) / pas + 1e-12);
        var temps = new List<double>(nb + 2);
        for (var k = 0; k <= nb; k++)
        {
            var raw = t0 + k * pas;
            var tk = (k == nb && Math.Abs(raw - t1) <= 1e-12 * pas) ? t1 : Math.Min(raw, t1);
            temps.Add(tk);
        }
        if (t1 - temps[^1] > 1e-12 * pas) temps.Add(t1);
        var trajectoire = new Liste { PointEdo(temps[0], y, n) };
        var pasTotal = 0;
        for (var idx = 1; idx < temps.Count; idx++)
        {
            double tDepart = temps[idx - 1], tCible = temps[idx];
            if (!raide)
            {
                const double rtol = 1e-9, atol = 1e-11;
                var t = tDepart;
                var h = Math.Min(tCible - t, Math.Max((tCible - t) * 0.05, 1e-6));
                double[] k1 = new double[n], k2 = new double[n], k3 = new double[n], k4 = new double[n];
                double[] k5 = new double[n], k6 = new double[n], k7 = new double[n];
                double[] yt = new double[n], yNew = new double[n];
                EvaluerEdo(f, t, y, k1, n);
                while (t < tCible - 1e-15)
                {
                    if (pasTotal >= 200000) throw new ArgumentException("« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).");
                    if (t + h > tCible) h = tCible - t;
                    for (var i = 0; i < n; i++) yt[i] = y[i] + h * (0.2 * k1[i]);
                    EvaluerEdo(f, t + 0.2 * h, yt, k2, n);
                    for (var i = 0; i < n; i++) yt[i] = y[i] + h * ((3.0 / 40.0) * k1[i] + (9.0 / 40.0) * k2[i]);
                    EvaluerEdo(f, t + 0.3 * h, yt, k3, n);
                    for (var i = 0; i < n; i++) yt[i] = y[i] + h * ((44.0 / 45.0) * k1[i] - (56.0 / 15.0) * k2[i] + (32.0 / 9.0) * k3[i]);
                    EvaluerEdo(f, t + 0.8 * h, yt, k4, n);
                    for (var i = 0; i < n; i++) yt[i] = y[i] + h * ((19372.0 / 6561.0) * k1[i] - (25360.0 / 2187.0) * k2[i] + (64448.0 / 6561.0) * k3[i] - (212.0 / 729.0) * k4[i]);
                    EvaluerEdo(f, t + (8.0 / 9.0) * h, yt, k5, n);
                    for (var i = 0; i < n; i++) yt[i] = y[i] + h * ((9017.0 / 3168.0) * k1[i] - (355.0 / 33.0) * k2[i] + (46732.0 / 5247.0) * k3[i] + (49.0 / 176.0) * k4[i] - (5103.0 / 18656.0) * k5[i]);
                    EvaluerEdo(f, t + h, yt, k6, n);
                    for (var i = 0; i < n; i++) yNew[i] = y[i] + h * ((35.0 / 384.0) * k1[i] + (500.0 / 1113.0) * k3[i] + (125.0 / 192.0) * k4[i] - (2187.0 / 6784.0) * k5[i] + (11.0 / 84.0) * k6[i]);
                    EvaluerEdo(f, t + h, yNew, k7, n);
                    var errSq = 0.0;
                    for (var i = 0; i < n; i++)
                    {
                        var ev = h * ((71.0 / 57600.0) * k1[i] - (71.0 / 16695.0) * k3[i] + (71.0 / 1920.0) * k4[i] - (17253.0 / 339200.0) * k5[i] + (22.0 / 525.0) * k6[i] - (1.0 / 40.0) * k7[i]);
                        var sc = atol + rtol * Math.Max(Math.Abs(y[i]), Math.Abs(yNew[i]));
                        var r = ev / sc;
                        errSq += r * r;
                    }
                    var err = Math.Sqrt(errSq / n);
                    pasTotal++;
                    if (err <= 1.0 || h <= 1e-14)
                    {
                        t += h;
                        for (var i = 0; i < n; i++) { y[i] = yNew[i]; k1[i] = k7[i]; }
                        h *= Math.Min(5.0, Math.Max(0.2, 0.9 * MathsExactes.Puissance(err + 1e-16, -0.2)));
                    }
                    else
                    {
                        h *= Math.Max(0.1, 0.9 * MathsExactes.Puissance(err, -0.25));
                    }
                }
            }
            else
            {
                const double gamma = 0.43586652150845899941601945119356;
                const double c1 = gamma, c2 = (1.0 + gamma) * 0.5;
                const double b1 = -(6.0 * gamma * gamma - 16.0 * gamma + 1.0) * 0.25;
                const double b2 = (6.0 * gamma * gamma - 20.0 * gamma + 5.0) * 0.25;
                const double b3 = gamma;
                const double bhat2 = (0.5 - c1) / (c2 - c1), bhat1 = 1.0 - bhat2;
                const double rtol = 1e-7, atol = 1e-10;
                var t = tDepart;
                var h = Math.Min(tCible - t, Math.Min((tCible - t) * 0.01, 1e-3));
                if (h <= 0.0) h = tCible - t;
                double[] f0 = new double[n], fp = new double[n], yp = new double[n];
                double[] J = new double[n * n], M = new double[n * n];
                var piv = new int[n];
                double[] rhs = new double[n], res = new double[n], dY = new double[n], F = new double[n];
                double[] Y1 = new double[n], Y2 = new double[n], Y3 = new double[n];
                double[] k1 = new double[n], k2 = new double[n], k3 = new double[n];
                while (t < tCible - 1e-15)
                {
                    if (pasTotal >= 200000) throw new ArgumentException("« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).");
                    if (t + h > tCible) h = tCible - t;
                    EvaluerEdo(f, t, y, f0, n);
                    for (var j = 0; j < n; j++)
                    {
                        for (var i = 0; i < n; i++) yp[i] = y[i];
                        var eps = 1e-8 * Math.Max(Math.Abs(y[j]), 1.0);
                        yp[j] += eps;
                        EvaluerEdo(f, t, yp, fp, n);
                        for (var i = 0; i < n; i++) J[i * n + j] = (fp[i] - f0[i]) / eps;
                    }
                    for (var i = 0; i < n; i++)
                        for (var j = 0; j < n; j++) M[i * n + j] = (i == j ? 1.0 : 0.0) - gamma * h * J[i * n + j];
                    if (!LuFactoriserEdo(M, piv, n)) { h *= 0.25; pasTotal++; continue; }
                    var ok = true;
                    for (var etape = 1; etape <= 3; etape++)
                    {
                        var tc = etape == 1 ? t + c1 * h : (etape == 2 ? t + c2 * h : t + h);
                        var Y = etape == 1 ? Y1 : (etape == 2 ? Y2 : Y3);
                        var kOut = etape == 1 ? k1 : (etape == 2 ? k2 : k3);
                        for (var i = 0; i < n; i++)
                        {
                            if (etape == 1) { rhs[i] = y[i]; Y[i] = y[i] + c1 * h * f0[i]; }
                            else if (etape == 2) { rhs[i] = y[i] + (c2 - gamma) * h * k1[i]; Y[i] = Y1[i]; }
                            else { rhs[i] = y[i] + h * (b1 * k1[i] + b2 * k2[i]); Y[i] = Y2[i]; }
                        }
                        var conv = false;
                        for (var it = 0; it < 12; it++)
                        {
                            EvaluerEdo(f, tc, Y, F, n);
                            for (var i = 0; i < n; i++) res[i] = -(Y[i] - rhs[i] - gamma * h * F[i]);
                            LuResoudreEdo(M, piv, res, dY, n);
                            var maxR = 0.0;
                            for (var i = 0; i < n; i++)
                            {
                                Y[i] += dY[i];
                                var r = Math.Abs(dY[i]) / (atol + rtol * Math.Abs(Y[i]));
                                if (r > maxR) maxR = r;
                            }
                            if (maxR < 1e-2) { conv = true; break; }
                        }
                        if (!conv && h > 1e-13) { ok = false; break; }
                        EvaluerEdo(f, tc, Y, kOut, n);
                    }
                    pasTotal++;
                    if (!ok) { h *= 0.25; continue; }
                    var errSq = 0.0;
                    for (var i = 0; i < n; i++)
                    {
                        var ev = h * ((b1 - bhat1) * k1[i] + (b2 - bhat2) * k2[i] + b3 * k3[i]);
                        var sc = atol + rtol * Math.Max(Math.Abs(y[i]), Math.Abs(Y3[i]));
                        var r = ev / sc;
                        errSq += r * r;
                    }
                    var err = Math.Sqrt(errSq / n);
                    if (err <= 1.0 || h <= 1e-14)
                    {
                        t += h;
                        for (var i = 0; i < n; i++) y[i] = Y3[i];
                        h *= Math.Min(5.0, Math.Max(0.2, 0.9 * MathsExactes.Puissance(err + 1e-16, -1.0 / 3.0)));
                    }
                    else
                    {
                        h *= Math.Max(0.1, 0.9 * MathsExactes.Puissance(err, -1.0 / 3.0));
                    }
                }
            }
            trajectoire.Add(PointEdo(tCible, y, n));
        }
        return trajectoire;
    }
`;
