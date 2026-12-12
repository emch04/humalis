/**
 * Algèbre linéaire avancée (Z2.4) pour la cible Windows (C# / Humalis/Valeurs.cs) :
 * - ResoudreSysteme, ValeursPropres, VecteursPropres
 * - DecompositionLu, DecompositionQr, DecompositionCholesky, DecompositionSvd
 */
export const ALGEBRE_CS = String.raw`
    // ─── Algèbre linéaire avancée (Z2.4) ────────────────────────────────

    static double Hypot(double a, double b)
    {
        a = Math.Abs(a); b = Math.Abs(b);
        if (a > b) { var r = b / a; return a * Math.Sqrt(1.0 + r * r); }
        if (b == 0.0) return 0.0;
        var r2 = a / b;
        return b * Math.Sqrt(1.0 + r2 * r2);
    }

    static double NormeInfMatrice(double[][] m)
    {
        double maxL = 0.0;
        foreach (var lig in m)
        {
            double s = 0.0;
            foreach (var v in lig) s += Math.Abs(v);
            if (s > maxL) maxL = s;
        }
        return maxL;
    }

    static Liste ArrondiUnitaire(double[][] m)
    {
        var r = new Liste();
        foreach (var lig in m)
        {
            var l = new Liste();
            foreach (var v in lig) l.Add(Math.Abs(v) <= 1e-12 ? 0.0 : DouzeChiffres(v));
            r.Add(l);
        }
        return r;
    }

    /// <summary>
    /// Met à 0 le bruit du calcul dans une solution (1,9e-16 au lieu de 0) : un coefficient tout petit à l'échelle du
    /// système et qui ne pèse rien (1e-13) dans aucune équation. Un petit coefficient demandé par une équation reste.
    /// </summary>
    static void EffacerNegligeables(double[][] x, double[][] rhs, double[] sol, int nrhs)
    {
        var n = x.Length;
        var maxA = x.Max(l => l.Max(Math.Abs));
        var echelle = new double[n];
        for (var c = 0; c < nrhs; c++)
        {
            var maxB = 0.0;
            for (var r = 0; r < n; r++)
            {
                var s = Math.Abs(rhs[r][c]);
                if (s > maxB) maxB = s;
                for (var j = 0; j < n; j++) s += Math.Abs(x[r][j] * sol[j * nrhs + c]);
                echelle[r] = s * 1e-13;
            }
            if (!echelle.All(double.IsFinite)) continue;
            var seuil = 1e-13 * (maxB / maxA);
            for (var i = 0; i < n; i++)
            {
                var v = sol[i * nrhs + c];
                if (!(Math.Abs(v) <= seuil)) continue;
                var r = 0;
                while (r < n && Math.Abs(x[r][i] * v) <= echelle[r]) r++;
                if (r == n) sol[i * nrhs + c] = 0.0;
            }
        }
    }

    /// <summary>« resoudre systeme a et b » : résout A x = b (vecteur ou matrice).</summary>
    public static object ResoudreSysteme(object? a, object? b)
    {
        var x = MatriceCarree("resoudre systeme", a);
        var n = x.Length;
        var estMatB = b is System.Collections.IList lb && lb.Count > 0 && lb[0] is System.Collections.IList;
        double[][] rhs;
        int nrhs;
        if (estMatB)
        {
            rhs = MatriceLue("resoudre systeme", b);
            if (rhs.Length != n)
                throw new ArgumentException($"« resoudre systeme » : la matrice a {Pluriel(n, "ligne")}, le second membre en a {rhs.Length} ; il en faut autant.");
            nrhs = rhs[0].Length;
        }
        else
        {
            var vec = CollectionLue("resoudre systeme", b);
            if (vec.Count != n)
                throw new ArgumentException($"« resoudre systeme » : la matrice a {Pluriel(n, "ligne")}, le second membre en a {vec.Count} ; il en faut autant.");
            nrhs = 1;
            rhs = new double[n][];
            for (var i = 0; i < n; i++) rhs[i] = new[] { N(vec[i]) };
        }
        // Deux lignes entières : former les mineurs avant de diviser, sans arrondir les pivots.
        if (n == 2 && MatriceEntiere(x) && MatriceEntiere(rhs))
        {
            var det = MineurEntier(x[0][0], x[0][1], x[1][0], x[1][1]);
            if (det == 0.0) throw new ArgumentException("« resoudre systeme » : ce système n'a pas de solution unique (la matrice n'est pas inversible).");
            var exacte = new[] { new double[nrhs], new double[nrhs] };
            for (var j = 0; j < nrhs; j++)
            {
                exacte[0][j] = DouzeChiffres(MineurEntier(rhs[0][j], x[0][1], rhs[1][j], x[1][1]) / det);
                exacte[1][j] = DouzeChiffres(MineurEntier(x[0][0], rhs[0][j], x[1][0], rhs[1][j]) / det);
            }
            if (double.IsFinite(det) && exacte.All(l => l.All(double.IsFinite))) return estMatB ? EnMatrice(exacte) : new Liste { exacte[0][0], exacte[1][0] };
        }
        var lu = new double[n * n];
        for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) lu[i * n + j] = x[i][j];
        var sol = new double[n * nrhs];
        for (var i = 0; i < n; i++) for (var c = 0; c < nrhs; c++) sol[i * nrhs + c] = rhs[i][c];
        double maxP = 0.0, minP = double.PositiveInfinity;
        var pivotNul = false;
        for (var k = 0; k < n; k++)
        {
            var piv = k;
            var valMax = Math.Abs(lu[k * n + k]);
            for (var i = k + 1; i < n; i++)
            {
                var av = Math.Abs(lu[i * n + k]);
                if (av > valMax) { valMax = av; piv = i; }
            }
            if (valMax == 0.0) { pivotNul = true; break; }
            if (piv != k)
            {
                for (var j = k; j < n; j++) (lu[k * n + j], lu[piv * n + j]) = (lu[piv * n + j], lu[k * n + j]);
                for (var c = 0; c < nrhs; c++) (sol[k * nrhs + c], sol[piv * nrhs + c]) = (sol[piv * nrhs + c], sol[k * nrhs + c]);
            }
            var p = lu[k * n + k];
            var ap = Math.Abs(p);
            if (ap > maxP) maxP = ap;
            if (ap < minP) minP = ap;
            for (var i = k + 1; i < n; i++)
            {
                var f = lu[i * n + k] / p;
                if (f == 0.0) continue;
                for (var j = k + 1; j < n; j++) lu[i * n + j] -= f * lu[k * n + j];
                for (var c = 0; c < nrhs; c++) sol[i * nrhs + c] -= f * sol[k * nrhs + c];
            }
        }
        if (pivotNul || !(maxP > 0.0) || (minP / maxP < 1e-15 && DeterminantDe(x) == 0.0))
            throw new ArgumentException("« resoudre systeme » : ce système n'a pas de solution unique (la matrice n'est pas inversible).");
        for (var i = n - 1; i >= 0; i--)
        {
            var diag = lu[i * n + i];
            for (var c = 0; c < nrhs; c++)
            {
                var s = sol[i * nrhs + c];
                for (var j = i + 1; j < n; j++) s -= lu[i * n + j] * sol[j * nrhs + c];
                sol[i * nrhs + c] = s / diag;
            }
        }
        EffacerNegligeables(x, rhs, sol, nrhs);
        if (!estMatB)
        {
            var res = new Liste();
            for (var i = 0; i < n; i++)
            {
                var v = sol[i];
                res.Add(DouzeChiffres(v));
            }
            return res;
        }
        var outM = new double[n][];
        for (var i = 0; i < n; i++) outM[i] = new double[nrhs];
        for (var c = 0; c < nrhs; c++)
        {
            for (var i = 0; i < n; i++)
            {
                var v = sol[i * nrhs + c];
                outM[i][c] = DouzeChiffres(v);
            }
        }
        return EnMatrice(outM);
    }

    /// <summary>« decomposition lu de m » : A = P * L * U.</summary>
    public static Fiche DecompositionLu(object? a)
    {
        var x = MatriceLue("decomposition lu de", a);
        int m = x.Length, n = x[0].Length, k = Math.Min(m, n);
        var w = new double[m * n];
        for (var i = 0; i < m; i++) for (var j = 0; j < n; j++) w[i * n + j] = x[i][j];
        var perm = Enumerable.Range(0, m).ToArray();
        for (var j = 0; j < k; j++)
        {
            var piv = j;
            var valMax = Math.Abs(w[j * n + j]);
            for (var i = j + 1; i < m; i++)
            {
                var av = Math.Abs(w[i * n + j]);
                if (av > valMax) { valMax = av; piv = i; }
            }
            if (piv != j)
            {
                for (var c = 0; c < n; c++) (w[j * n + c], w[piv * n + c]) = (w[piv * n + c], w[j * n + c]);
                (perm[j], perm[piv]) = (perm[piv], perm[j]);
            }
            var diag = w[j * n + j];
            if (diag != 0.0)
            {
                for (var i = j + 1; i < m; i++)
                {
                    var f = w[i * n + j] / diag;
                    w[i * n + j] = f;
                    for (var c = j + 1; c < n; c++) w[i * n + c] -= f * w[j * n + c];
                }
            }
        }
        var pMat = Enumerable.Range(0, m).Select(_ => new double[m]).ToArray();
        for (var i = 0; i < m; i++) pMat[perm[i]][i] = 1.0;
        var lMat = Enumerable.Range(0, m).Select(i => Enumerable.Range(0, k).Select(j => i == j ? 1.0 : (i > j ? w[i * n + j] : 0.0)).ToArray()).ToArray();
        var uMat = Enumerable.Range(0, k).Select(i => Enumerable.Range(0, n).Select(j => i <= j ? w[i * n + j] : 0.0).ToArray()).ToArray();
        return new Fiche { ["l"] = EnMatrice(ArrondiMatrice(lMat)), ["u"] = EnMatrice(ArrondiMatrice(uMat)), ["p"] = EnMatrice(pMat) };
    }

    /// <summary>« decomposition qr de m » : A = Q * R par Householder.</summary>
    public static Fiche DecompositionQr(object? a)
    {
        var x = MatriceLue("decomposition qr de", a);
        int m = x.Length, n = x[0].Length, k = Math.Min(m, n);
        var r = new double[m * n];
        for (var i = 0; i < m; i++) for (var j = 0; j < n; j++) r[i * n + j] = x[i][j];
        var taus = new double[k];
        for (var j = 0; j < k; j++)
        {
            double norm2 = 0.0;
            for (var i = j; i < m; i++) norm2 += r[i * n + j] * r[i * n + j];
            var norm = Math.Sqrt(norm2);
            if (norm == 0.0) continue;
            var rjj = r[j * n + j];
            var alpha = rjj >= 0.0 ? -norm : norm;
            var v0 = rjj - alpha;
            var tau = -v0 / alpha;
            taus[j] = tau;
            r[j * n + j] = alpha;
            for (var i = j + 1; i < m; i++) r[i * n + j] /= v0;
            for (var c = j + 1; c < n; c++)
            {
                var dot = r[j * n + c];
                for (var i = j + 1; i < m; i++) dot += r[i * n + j] * r[i * n + c];
                dot *= tau;
                r[j * n + c] -= dot;
                for (var i = j + 1; i < m; i++) r[i * n + c] -= dot * r[i * n + j];
            }
        }
        var qMat = Enumerable.Range(0, m).Select(i => Enumerable.Range(0, k).Select(j => i == j ? 1.0 : 0.0).ToArray()).ToArray();
        for (var j = k - 1; j >= 0; j--)
        {
            var tau = taus[j];
            if (tau == 0.0) continue;
            for (var c = j; c < k; c++)
            {
                var dot = qMat[j][c];
                for (var i = j + 1; i < m; i++) dot += r[i * n + j] * qMat[i][c];
                dot *= tau;
                qMat[j][c] -= dot;
                for (var i = j + 1; i < m; i++) qMat[i][c] -= dot * r[i * n + j];
            }
        }
        var rMat = Enumerable.Range(0, k).Select(i => Enumerable.Range(0, n).Select(j => i <= j ? r[i * n + j] : 0.0).ToArray()).ToArray();
        for (var j = 0; j < k; j++)
        {
            if (rMat[j][j] < 0.0)
            {
                for (var i = 0; i < m; i++) qMat[i][j] = -qMat[i][j];
                for (var c = j; c < n; c++) rMat[j][c] = -rMat[j][c];
            }
        }
        var rArr = ArrondiMatrice(rMat);
        for (var i = 0; i < k; i++) for (var j = 0; j < i; j++) rArr[i][j] = 0.0;
        return new Fiche { ["q"] = ArrondiUnitaire(qMat), ["r"] = EnMatrice(rArr) };
    }

    /// <summary>« decomposition cholesky de m » : L triangulaire inférieure.</summary>
    public static Liste DecompositionCholesky(object? a)
    {
        var x = MatriceCarree("decomposition cholesky de", a);
        var n = x.Length;
        for (var i = 0; i < n; i++)
        {
            for (var j = i + 1; j < n; j++)
            {
                var refv = Math.Max(1.0, Math.Max(Math.Abs(x[i][j]), Math.Abs(x[j][i])));
                if (Math.Abs(x[i][j] - x[j][i]) > 1e-10 * refv)
                    throw new ArgumentException("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.");
            }
        }
        var l = Enumerable.Range(0, n).Select(_ => new double[n]).ToArray();
        for (var i = 0; i < n; i++)
        {
            for (var j = 0; j < i; j++)
            {
                var s = x[i][j];
                for (var k = 0; k < j; k++) s -= l[i][k] * l[j][k];
                l[i][j] = s / l[j][j];
            }
            var d = x[i][i];
            for (var k = 0; k < i; k++) d -= l[i][k] * l[i][k];
            if (!(d > 0.0) || d <= 1e-15 * x[i][i])
                throw new ArgumentException("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.");
            l[i][i] = Math.Sqrt(d);
        }
        var lArr = ArrondiMatrice(l);
        for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) lArr[i][j] = 0.0;
        return EnMatrice(lArr);
    }

    static (double cr, double ci) Cdiv(double xr, double xi, double yr, double yi)
    {
        if (Math.Abs(yr) > Math.Abs(yi)) { var r = yi / yr; var d = yr + r * yi; return ((xr + r * xi) / d, (xi - r * xr) / d); }
        var r2 = yr / yi; var d2 = yi + r2 * yr; return ((r2 * xr + xi) / d2, (r2 * xi - xr) / d2);
    }

    static (double[] wr, double[] wi, double[] v) EigenSymetrique(double[][] x, int n)
    {
        var v = new double[n * n];
        for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) v[i * n + j] = x[i][j];
        var d = new double[n]; var e = new double[n];
        for (var j = 0; j < n; j++) d[j] = v[(n - 1) * n + j];
        for (var i = n - 1; i > 0; i--)
        {
            double scale = 0.0, h = 0.0;
            for (var k = 0; k < i; k++) scale += Math.Abs(d[k]);
            if (scale == 0.0)
            {
                e[i] = d[i - 1];
                for (var j = 0; j < i; j++) { d[j] = v[(i - 1) * n + j]; v[i * n + j] = 0.0; v[j * n + i] = 0.0; }
            }
            else
            {
                for (var k = 0; k < i; k++) { d[k] /= scale; h += d[k] * d[k]; }
                var f = d[i - 1]; var g = Math.Sqrt(h);
                if (f > 0.0) g = -g;
                e[i] = scale * g; h -= f * g; d[i - 1] = f - g;
                for (var j = 0; j < i; j++) e[j] = 0.0;
                for (var j = 0; j < i; j++)
                {
                    f = d[j]; v[j * n + i] = f; g = e[j] + v[j * n + j] * f;
                    for (var k = j + 1; k < i; k++) { g += v[k * n + j] * d[k]; e[k] += v[k * n + j] * f; }
                    e[j] = g;
                }
                f = 0.0;
                for (var j = 0; j < i; j++) { e[j] /= h; f += e[j] * d[j]; }
                var hh = f / (h + h);
                for (var j = 0; j < i; j++) e[j] -= hh * d[j];
                for (var j = 0; j < i; j++)
                {
                    f = d[j]; g = e[j];
                    for (var k = j; k < i; k++) v[k * n + j] -= f * e[k] + g * d[k];
                    d[j] = v[(i - 1) * n + j]; v[i * n + j] = 0.0;
                }
            }
            d[i] = h;
        }
        for (var i = 0; i < n - 1; i++)
        {
            v[(n - 1) * n + i] = v[i * n + i]; v[i * n + i] = 1.0;
            var h = d[i + 1];
            if (h != 0.0)
            {
                for (var k = 0; k <= i; k++) d[k] = v[k * n + (i + 1)] / h;
                for (var j = 0; j <= i; j++)
                {
                    double g = 0.0;
                    for (var k = 0; k <= i; k++) g += v[k * n + (i + 1)] * v[k * n + j];
                    for (var k = 0; k <= i; k++) v[k * n + j] -= g * d[k];
                }
            }
            for (var k = 0; k <= i; k++) v[k * n + (i + 1)] = 0.0;
        }
        for (var j = 0; j < n; j++) { d[j] = v[(n - 1) * n + j]; v[(n - 1) * n + j] = 0.0; }
        v[(n - 1) * n + (n - 1)] = 1.0;
        e[0] = 0.0; for (var i = 1; i < n; i++) e[i - 1] = e[i]; e[n - 1] = 0.0;
        double f0 = 0.0, tst1 = 0.0; const double eps = 2.220446049250313e-16;
        for (var l = 0; l < n; l++)
        {
            tst1 = Math.Max(tst1, Math.Abs(d[l]) + Math.Abs(e[l]));
            var m = l;
            while (m < n && Math.Abs(e[m]) > eps * tst1) m++;
            if (m > l)
            {
                var iter = 0;
                do
                {
                    iter++;
                    var g = d[l]; var p = (d[l + 1] - g) / (2.0 * e[l]); var r = Hypot(p, 1.0);
                    if (p < 0.0) r = -r;
                    d[l] = e[l] / (p + r); d[l + 1] = e[l] * (p + r);
                    var dl1 = d[l + 1]; var h = g - d[l];
                    for (var i = l + 2; i < n; i++) d[i] -= h;
                    f0 += h; p = d[m];
                    double c = 1.0, c2 = 1.0, c3 = 1.0, el1 = e[l + 1], s = 0.0, s2 = 0.0;
                    for (var i = m - 1; i >= l; i--)
                    {
                        c3 = c2; c2 = c; s2 = s; g = c * e[i]; h = c * p; r = Hypot(p, e[i]);
                        e[i + 1] = s * r; s = e[i] / r; c = p / r; p = c * d[i] - s * g;
                        d[i + 1] = h + s * (c * g + s * d[i]);
                        for (var k = 0; k < n; k++)
                        {
                            h = v[k * n + (i + 1)];
                            v[k * n + (i + 1)] = s * v[k * n + i] + c * h;
                            v[k * n + i] = c * v[k * n + i] - s * h;
                        }
                    }
                    p = -s * s2 * c3 * el1 * e[l] / dl1; e[l] = s * p; d[l] = c * p;
                } while (Math.Abs(e[l]) > eps * tst1 && iter < 200);
            }
            d[l] += f0; e[l] = 0.0;
        }
        return (d, new double[n], v);
    }

    static (double[] wr, double[] wi, double[] v) EigenGeneral(double[][] x, int n)
    {
        var H = new double[n * n]; var V = new double[n * n];
        for (var i = 0; i < n; i++) { for (var j = 0; j < n; j++) H[i * n + j] = x[i][j]; V[i * n + i] = 1.0; }
        var ort = new double[n]; var high = n - 1;
        for (var m = 1; m <= high - 1; m++)
        {
            double scale = 0.0;
            for (var i = m; i <= high; i++) scale += Math.Abs(H[i * n + (m - 1)]);
            if (scale != 0.0)
            {
                double h = 0.0;
                for (var i = high; i >= m; i--) { ort[i] = H[i * n + (m - 1)] / scale; h += ort[i] * ort[i]; }
                var g = Math.Sqrt(h); if (ort[m] > 0.0) g = -g;
                h -= ort[m] * g; ort[m] -= g;
                for (var j = m; j < n; j++) { double f = 0.0; for (var i = high; i >= m; i--) f += ort[i] * H[i * n + j]; f /= h; for (var i = m; i <= high; i++) H[i * n + j] -= f * ort[i]; }
                for (var i = 0; i <= high; i++) { double f = 0.0; for (var j = high; j >= m; j--) f += ort[j] * H[i * n + j]; f /= h; for (var j = m; j <= high; j++) H[i * n + j] -= f * ort[j]; }
                ort[m] *= scale; H[m * n + (m - 1)] = scale * g;
            }
        }
        for (var m = high - 1; m >= 1; m--)
        {
            if (H[m * n + (m - 1)] != 0.0)
            {
                for (var i = m + 1; i <= high; i++) ort[i] = H[i * n + (m - 1)];
                for (var j = m; j <= high; j++)
                {
                    double g = 0.0; for (var i = m; i <= high; i++) g += ort[i] * V[i * n + j];
                    g = (g / ort[m]) / H[m * n + (m - 1)];
                    for (var i = m; i <= high; i++) V[i * n + j] += g * ort[i];
                }
            }
        }
        var d = new double[n]; var e = new double[n]; const double eps = 2.220446049250313e-16;
        double norm = 0.0;
        for (var i = 0; i < n; i++) for (var j = Math.Max(i - 1, 0); j < n; j++) norm += Math.Abs(H[i * n + j]);
        int nn = n - 1, iter = 0; double exshift = 0.0, p = 0.0, q = 0.0, r = 0.0, s = 0.0, z = 0.0;
        while (nn >= 0)
        {
            var l = nn;
            while (l > 0)
            {
                s = Math.Abs(H[(l - 1) * n + (l - 1)]) + Math.Abs(H[l * n + l]);
                if (s == 0.0) s = norm;
                if (Math.Abs(H[l * n + (l - 1)]) < eps * s) { H[l * n + (l - 1)] = 0.0; break; }
                l--;
            }
            if (l == nn) { H[nn * n + nn] += exshift; d[nn] = H[nn * n + nn]; e[nn] = 0.0; nn--; iter = 0; }
            else if (l == nn - 1)
            {
                var w = H[nn * n + (nn - 1)] * H[(nn - 1) * n + nn];
                p = (H[(nn - 1) * n + (nn - 1)] - H[nn * n + nn]) / 2.0; q = p * p + w; z = Math.Sqrt(Math.Abs(q));
                H[nn * n + nn] += exshift; H[(nn - 1) * n + (nn - 1)] += exshift;
                var xv = H[nn * n + nn];
                if (q >= 0.0)
                {
                    z = p >= 0.0 ? p + z : p - z;
                    d[nn - 1] = xv + z; d[nn] = z != 0.0 ? xv - w / z : d[nn - 1]; e[nn - 1] = 0.0; e[nn] = 0.0;
                    var x2 = H[nn * n + (nn - 1)]; s = Math.Abs(x2) + Math.Abs(z); p = x2 / s; q = z / s; r = Hypot(p, q); p /= r; q /= r;
                    for (var j = nn - 1; j < n; j++) { z = H[(nn - 1) * n + j]; H[(nn - 1) * n + j] = q * z + p * H[nn * n + j]; H[nn * n + j] = q * H[nn * n + j] - p * z; }
                    for (var i = 0; i <= nn; i++) { z = H[i * n + (nn - 1)]; H[i * n + (nn - 1)] = q * z + p * H[i * n + nn]; H[i * n + nn] = q * H[i * n + nn] - p * z; }
                    for (var i = 0; i < n; i++) { z = V[i * n + (nn - 1)]; V[i * n + (nn - 1)] = q * z + p * V[i * n + nn]; V[i * n + nn] = q * V[i * n + nn] - p * z; }
                }
                else { d[nn - 1] = xv + p; d[nn] = xv + p; e[nn - 1] = z; e[nn] = -z; }
                nn -= 2; iter = 0;
            }
            else
            {
                double xv = H[nn * n + nn], yv = 0.0, w = 0.0;
                if (l < nn) { yv = H[(nn - 1) * n + (nn - 1)]; w = H[nn * n + (nn - 1)] * H[(nn - 1) * n + nn]; }
                if (iter == 10) { exshift += xv; for (var i = 0; i <= nn; i++) H[i * n + i] -= xv; s = Math.Abs(H[nn * n + (nn - 1)]) + Math.Abs(H[(nn - 1) * n + (nn - 2)]); xv = yv = 0.75 * s; w = -0.4375 * s * s; }
                if (iter == 30) { s = (yv - xv) / 2.0; s = s * s + w; if (s > 0.0) { s = Math.Sqrt(s); if (yv < xv) s = -s; s = xv - w / ((yv - xv) / 2.0 + s); for (var i = 0; i <= nn; i++) H[i * n + i] -= s; exshift += s; xv = yv = w = 0.964; } }
                iter++; if (iter > 300) break;
                var m = nn - 2;
                while (m >= l)
                {
                    z = H[m * n + m]; r = xv - z; s = yv - z;
                    p = (r * s - w) / H[(m + 1) * n + m] + H[m * n + (m + 1)];
                    q = H[(m + 1) * n + (m + 1)] - z - r - s; r = H[(m + 2) * n + (m + 1)];
                    s = Math.Abs(p) + Math.Abs(q) + Math.Abs(r); p /= s; q /= s; r /= s;
                    if (m == l) break;
                    if (Math.Abs(H[m * n + (m - 1)]) * (Math.Abs(q) + Math.Abs(r)) < eps * (Math.Abs(p) * (Math.Abs(H[(m - 1) * n + (m - 1)]) + Math.Abs(z) + Math.Abs(H[(m + 1) * n + (m + 1)])))) break;
                    m--;
                }
                for (var i = m + 2; i <= nn; i++) { H[i * n + (i - 2)] = 0.0; if (i > m + 2) H[i * n + (i - 3)] = 0.0; }
                for (var k = m; k <= nn - 1; k++)
                {
                    var notlast = k != nn - 1;
                    if (k != m) { p = H[k * n + (k - 1)]; q = H[(k + 1) * n + (k - 1)]; r = notlast ? H[(k + 2) * n + (k - 1)] : 0.0; xv = Math.Abs(p) + Math.Abs(q) + Math.Abs(r); if (xv == 0.0) continue; p /= xv; q /= xv; r /= xv; }
                    s = Math.Sqrt(p * p + q * q + r * r); if (p < 0.0) s = -s;
                    if (s != 0.0)
                    {
                        if (k != m) H[k * n + (k - 1)] = -s * xv; else if (l != m) H[k * n + (k - 1)] = -H[k * n + (k - 1)];
                        p += s; xv = p / s; yv = q / s; z = r / s; q /= p; r /= p;
                        for (var j = k; j < n; j++) { p = H[k * n + j] + q * H[(k + 1) * n + j]; if (notlast) { p += r * H[(k + 2) * n + j]; H[(k + 2) * n + j] -= p * z; } H[k * n + j] -= p * xv; H[(k + 1) * n + j] -= p * yv; }
                        for (var i = 0; i <= Math.Min(nn, k + 3); i++) { p = xv * H[i * n + k] + yv * H[i * n + (k + 1)]; if (notlast) { p += z * H[i * n + (k + 2)]; H[i * n + (k + 2)] -= p * r; } H[i * n + k] -= p; H[i * n + (k + 1)] -= p * q; }
                        for (var i = 0; i < n; i++) { p = xv * V[i * n + k] + yv * V[i * n + (k + 1)]; if (notlast) { p += z * V[i * n + (k + 2)]; V[i * n + (k + 2)] -= p * r; } V[i * n + k] -= p; V[i * n + (k + 1)] -= p * q; }
                    }
                }
            }
        }
        if (norm != 0.0)
        {
            for (var k = n - 1; k >= 0; k--)
            {
                p = d[k]; q = e[k];
                if (q == 0.0)
                {
                    var l = k; H[k * n + k] = 1.0;
                    for (var i = k - 1; i >= 0; i--)
                    {
                        var w = H[i * n + i] - p; r = 0.0; for (var j = l; j <= k; j++) r += H[i * n + j] * H[j * n + k];
                        if (e[i] < 0.0) { z = w; s = r; }
                        else
                        {
                            l = i;
                            if (e[i] == 0.0) H[i * n + k] = w != 0.0 ? -r / w : -r / (eps * norm);
                            else
                            {
                                double x1 = H[i * n + (i + 1)], y1 = H[(i + 1) * n + i], q1 = (d[i] - p) * (d[i] - p) + e[i] * e[i], t1 = (x1 * s - z * r) / q1;
                                H[i * n + k] = t1;
                                H[(i + 1) * n + k] = Math.Abs(x1) > Math.Abs(z) ? (-r - w * t1) / x1 : (-s - y1 * t1) / z;
                            }
                            var tmax = Math.Abs(H[i * n + k]);
                            if ((eps * tmax) * tmax > 1.0) for (var j = i; j <= k; j++) H[j * n + k] /= tmax;
                        }
                    }
                }
                else if (q < 0.0)
                {
                    var l = k - 1;
                    if (Math.Abs(H[k * n + (k - 1)]) > Math.Abs(H[(k - 1) * n + k])) { H[(k - 1) * n + (k - 1)] = q / H[k * n + (k - 1)]; H[(k - 1) * n + k] = -(H[k * n + k] - p) / H[k * n + (k - 1)]; }
                    else { var cd = Cdiv(0.0, -H[(k - 1) * n + k], H[(k - 1) * n + (k - 1)] - p, q); H[(k - 1) * n + (k - 1)] = cd.cr; H[(k - 1) * n + k] = cd.ci; }
                    H[k * n + (k - 1)] = 0.0; H[k * n + k] = 1.0;
                    for (var i = k - 2; i >= 0; i--)
                    {
                        double ra = 0.0, sa = 0.0;
                        for (var j = l; j <= k; j++) { ra += H[i * n + j] * H[j * n + (k - 1)]; sa += H[i * n + j] * H[j * n + k]; }
                        var w = H[i * n + i] - p;
                        if (e[i] < 0.0) { z = w; r = ra; s = sa; }
                        else
                        {
                            l = i;
                            if (e[i] == 0.0) { var cd = Cdiv(-ra, -sa, w, q); H[i * n + (k - 1)] = cd.cr; H[i * n + k] = cd.ci; }
                            else
                            {
                                double x1 = H[i * n + (i + 1)], y1 = H[(i + 1) * n + i], vr = (d[i] - p) * (d[i] - p) + e[i] * e[i] - q * q, vi = (d[i] - p) * 2.0 * q;
                                if (vr == 0.0 && vi == 0.0) vr = eps * norm * (Math.Abs(w) + Math.Abs(q) + Math.Abs(x1) + Math.Abs(y1) + Math.Abs(z));
                                var cd = Cdiv(x1 * r - z * ra + q * sa, x1 * s - z * sa - q * ra, vr, vi);
                                H[i * n + (k - 1)] = cd.cr; H[i * n + k] = cd.ci;
                                if (Math.Abs(x1) > Math.Abs(z) + Math.Abs(q))
                                {
                                    H[(i + 1) * n + (k - 1)] = (-ra - w * H[i * n + (k - 1)] + q * H[i * n + k]) / x1;
                                    H[(i + 1) * n + k] = (-sa - w * H[i * n + k] - q * H[i * n + (k - 1)]) / x1;
                                }
                                else { var cd2 = Cdiv(-r - y1 * H[i * n + (k - 1)], -s - y1 * H[i * n + k], z, q); H[(i + 1) * n + (k - 1)] = cd2.cr; H[(i + 1) * n + k] = cd2.ci; }
                            }
                            var tmax = Math.Max(Math.Abs(H[i * n + (k - 1)]), Math.Abs(H[i * n + k]));
                            if ((eps * tmax) * tmax > 1.0) for (var j = i; j <= k; j++) { H[j * n + (k - 1)] /= tmax; H[j * n + k] /= tmax; }
                        }
                    }
                }
            }
            for (var j = n - 1; j >= 0; j--) for (var i = 0; i < n; i++) { double sum = 0.0; for (var k = 0; k <= j; k++) sum += V[i * n + k] * H[k * n + j]; V[i * n + j] = sum; }
        }
        return (d, e, V);
    }

    static (Liste valeurs, Liste vecteurs) CalculerEigen(string mot, object? a, bool avecVecteurs)
    {
        var x = MatriceCarree(mot, a);
        var n = x.Length;
        double maxA = 0.0;
        for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) if (Math.Abs(x[i][j]) > maxA) maxA = Math.Abs(x[i][j]);
        var sym = true;
        for (var i = 0; i < n && sym; i++) for (var j = i + 1; j < n; j++) if (Math.Abs(x[i][j] - x[j][i]) > 1e-14 * (maxA > 0.0 ? maxA : 1.0)) { sym = false; break; }
        var (wr, wi, vPlat) = sym ? EigenSymetrique(x, n) : EigenGeneral(x, n);
        var echelle = NormeInfMatrice(x);
        for (var k = 0; k < n; k++) { var md = Hypot(wr[k], wi[k]); if (md > echelle) echelle = md; }
        var seuil = echelle * 1e-12;
        var blocs = new List<(double re, double im, bool paire, double[] u, double[] w)>();
        var idxK = 0;
        while (idxK < n)
        {
            var re = Math.Abs(wr[idxK]) <= seuil ? 0.0 : DouzeChiffres(wr[idxK]);
            var im = Math.Abs(wi[idxK]) <= seuil ? 0.0 : DouzeChiffres(wi[idxK]);
            if (im != 0.0 && idxK + 1 < n)
            {
                var imPos = Math.Abs(im);
                var re2 = Math.Abs(wr[idxK + 1]) <= seuil ? 0.0 : DouzeChiffres(wr[idxK + 1]);
                var reMoy = DouzeChiffres((re + re2) / 2.0);
                var reFin = Math.Abs(reMoy) <= seuil ? 0.0 : reMoy;
                var u = new double[n]; var w = new double[n];
                if (avecVecteurs)
                {
                    var signeIm = wi[idxK] < 0.0 ? -1.0 : 1.0;
                    double n2 = 0.0;
                    for (var i = 0; i < n; i++) { u[i] = vPlat[i * n + idxK]; w[i] = signeIm * vPlat[i * n + (idxK + 1)]; n2 += u[i] * u[i] + w[i] * w[i]; }
                    var nr = Math.Sqrt(n2); if (nr > 0.0) for (var i = 0; i < n; i++) { u[i] /= nr; w[i] /= nr; }
                    double maxMod = 0.0; for (var i = 0; i < n; i++) { var md = Hypot(u[i], w[i]); if (md > maxMod) maxMod = md; }
                    if (maxMod > 0.0)
                    {
                        var pIdx = 0; for (var i = 0; i < n; i++) if (Hypot(u[i], w[i]) >= maxMod * (1.0 - 1e-9)) { pIdx = i; break; }
                        var md = Hypot(u[pIdx], w[pIdx]); double c = u[pIdx] / md, s = w[pIdx] / md;
                        for (var i = 0; i < n; i++) { double ui = u[i], wi_ = w[i]; u[i] = c * ui + s * wi_; w[i] = -s * ui + c * wi_; }
                    }
                }
                blocs.Add((reFin, imPos, true, u, w));
                idxK += 2;
            }
            else
            {
                var u = new double[n];
                if (avecVecteurs)
                {
                    double n2 = 0.0; for (var i = 0; i < n; i++) { u[i] = vPlat[i * n + idxK]; n2 += u[i] * u[i]; }
                    var nr = Math.Sqrt(n2); if (nr > 0.0) for (var i = 0; i < n; i++) u[i] /= nr;
                    double maxAbs = 0.0; for (var i = 0; i < n; i++) if (Math.Abs(u[i]) > maxAbs) maxAbs = Math.Abs(u[i]);
                    if (maxAbs > 0.0)
                    {
                        var pIdx = 0; for (var i = 0; i < n; i++) if (Math.Abs(u[i]) >= maxAbs * (1.0 - 1e-9)) { pIdx = i; break; }
                        if (u[pIdx] < 0.0) for (var i = 0; i < n; i++) u[i] = -u[i];
                    }
                }
                blocs.Add((re, 0.0, false, u, Array.Empty<double>()));
                idxK += 1;
            }
        }
        blocs.Sort((b1, b2) => b1.re != b2.re ? b2.re.CompareTo(b1.re) : b2.im.CompareTo(b1.im));
        var vals = new Liste();
        var vecs = avecVecteurs ? Enumerable.Range(0, n).Select(_ => new double[n]).ToArray() : Array.Empty<double[]>();
        var col = 0;
        foreach (var bl in blocs)
        {
            if (bl.paire)
            {
                vals.Add(new Fiche { ["imaginaire"] = bl.im, ["reelle"] = bl.re });
                vals.Add(new Fiche { ["imaginaire"] = -bl.im, ["reelle"] = bl.re });
                if (avecVecteurs) for (var i = 0; i < n; i++) { vecs[i][col] = bl.u[i]; vecs[i][col + 1] = bl.w[i]; }
                col += 2;
            }
            else
            {
                vals.Add(new Fiche { ["imaginaire"] = 0.0, ["reelle"] = bl.re });
                if (avecVecteurs) for (var i = 0; i < n; i++) vecs[i][col] = bl.u[i];
                col += 1;
            }
        }
        return (vals, avecVecteurs ? ArrondiUnitaire(vecs) : new Liste());
    }

    /// <summary>« valeurs propres de m » : liste de fiches { reelle, imaginaire }.</summary>
    public static Liste ValeursPropres(object? a) => CalculerEigen("valeurs propres de", a, false).valeurs;

    /// <summary>« vecteurs propres de m » : fiche { valeurs, vecteurs }.</summary>
    public static Fiche VecteursPropres(object? a)
    {
        var (vals, vecs) = CalculerEigen("vecteurs propres de", a, true);
        return new Fiche { ["valeurs"] = vals, ["vecteurs"] = vecs };
    }

    static (double[] u, double[] s, double[] v) SvdGrand(double[][] a, int m, int n)
    {
        var A = new double[m * n];
        for (var i = 0; i < m; i++) for (var j = 0; j < n; j++) A[i * n + j] = a[i][j];
        var nu = n; var s = new double[n]; var U = new double[m * nu]; var V = new double[n * n]; var e = new double[n]; var work = new double[m];
        int nct = Math.Min(m - 1, n), nrt = Math.Max(0, n - 2);
        for (var k = 0; k < Math.Max(nct, nrt); k++)
        {
            if (k < nct)
            {
                s[k] = 0.0; for (var i = k; i < m; i++) s[k] = Hypot(s[k], A[i * n + k]);
                if (s[k] != 0.0) { if (A[k * n + k] < 0.0) s[k] = -s[k]; for (var i = k; i < m; i++) A[i * n + k] /= s[k]; A[k * n + k] += 1.0; }
                s[k] = -s[k];
            }
            for (var j = k + 1; j < n; j++)
            {
                if (k < nct && s[k] != 0.0) { double t = 0.0; for (var i = k; i < m; i++) t += A[i * n + k] * A[i * n + j]; t = -t / A[k * n + k]; for (var i = k; i < m; i++) A[i * n + j] += t * A[i * n + k]; }
                e[j] = A[k * n + j];
            }
            if (k < nct) for (var i = k; i < m; i++) U[i * nu + k] = A[i * n + k];
            if (k < nrt)
            {
                e[k] = 0.0; for (var i = k + 1; i < n; i++) e[k] = Hypot(e[k], e[i]);
                if (e[k] != 0.0) { if (e[k + 1] < 0.0) e[k] = -e[k]; for (var i = k + 1; i < n; i++) e[i] /= e[k]; e[k + 1] += 1.0; }
                e[k] = -e[k];
                if (k + 1 < m && e[k] != 0.0)
                {
                    for (var i = k + 1; i < m; i++) work[i] = 0.0;
                    for (var j = k + 1; j < n; j++) for (var i = k + 1; i < m; i++) work[i] += e[j] * A[i * n + j];
                    for (var j = k + 1; j < n; j++) { var t = -e[j] / e[k + 1]; for (var i = k + 1; i < m; i++) A[i * n + j] += t * work[i]; }
                }
                for (var i = k + 1; i < n; i++) V[i * n + k] = e[i];
            }
        }
        var p = n;
        if (nct < n) s[nct] = A[nct * n + nct];
        if (nrt + 1 < p) e[nrt] = A[nrt * n + (p - 1)];
        e[p - 1] = 0.0;
        for (var j = nct; j < nu; j++) { for (var i = 0; i < m; i++) U[i * nu + j] = 0.0; U[j * nu + j] = 1.0; }
        for (var k = nct - 1; k >= 0; k--)
        {
            if (s[k] != 0.0)
            {
                for (var j = k + 1; j < nu; j++) { double t = 0.0; for (var i = k; i < m; i++) t += U[i * nu + k] * U[i * nu + j]; t = -t / U[k * nu + k]; for (var i = k; i < m; i++) U[i * nu + j] += t * U[i * nu + k]; }
                for (var i = k; i < m; i++) U[i * nu + k] = -U[i * nu + k]; U[k * nu + k] += 1.0;
                for (var i = 0; i < k; i++) U[i * nu + k] = 0.0;
            }
            else { for (var i = 0; i < m; i++) U[i * nu + k] = 0.0; U[k * nu + k] = 1.0; }
        }
        for (var k = n - 1; k >= 0; k--)
        {
            if (k < nrt && e[k] != 0.0)
            {
                for (var j = k + 1; j < nu; j++) { double t = 0.0; for (var i = k + 1; i < n; i++) t += V[i * n + k] * V[i * n + j]; t = -t / V[(k + 1) * n + k]; for (var i = k + 1; i < n; i++) V[i * n + j] += t * V[i * n + k]; }
            }
            for (var i = 0; i < n; i++) V[i * n + k] = 0.0; V[k * n + k] = 1.0;
        }
        int pp = p - 1, iter = 0; const double eps = 2.220446049250313e-16, tiny = 1e-290;
        while (p > 0 && iter < 500)
        {
            int k = p - 2, kase;
            for (; k >= -1; k--) { if (k == -1) break; if (Math.Abs(e[k]) <= tiny + eps * (Math.Abs(s[k]) + Math.Abs(s[k + 1]))) { e[k] = 0.0; break; } }
            if (k == p - 2) kase = 4;
            else
            {
                var ks = p - 1;
                for (; ks >= k; ks--) { if (ks == k) break; var t = (ks != p ? Math.Abs(e[ks]) : 0.0) + (ks != k + 1 ? Math.Abs(e[ks - 1]) : 0.0); if (Math.Abs(s[ks]) <= tiny + eps * t) { s[ks] = 0.0; break; } }
                if (ks == k) kase = 3; else if (ks == p - 1) kase = 1; else { kase = 2; k = ks; }
            }
            k++;
            if (kase == 1)
            {
                var f = e[p - 2]; e[p - 2] = 0.0;
                for (var j = p - 2; j >= k; j--)
                {
                    double t = Hypot(s[j], f), cs = s[j] / t, sn = f / t; s[j] = t;
                    if (j != k) { f = -sn * e[j - 1]; e[j - 1] = cs * e[j - 1]; }
                    for (var i = 0; i < n; i++) { var tv = cs * V[i * n + j] + sn * V[i * n + (p - 1)]; V[i * n + (p - 1)] = -sn * V[i * n + j] + cs * V[i * n + (p - 1)]; V[i * n + j] = tv; }
                }
            }
            else if (kase == 2)
            {
                var f = e[k - 1]; e[k - 1] = 0.0;
                for (var j = k; j < p; j++)
                {
                    double t = Hypot(s[j], f), cs = s[j] / t, sn = f / t; s[j] = t; f = -sn * e[j]; e[j] = cs * e[j];
                    for (var i = 0; i < m; i++) { var tu = cs * U[i * nu + j] + sn * U[i * nu + (k - 1)]; U[i * nu + (k - 1)] = -sn * U[i * nu + j] + cs * U[i * nu + (k - 1)]; U[i * nu + j] = tu; }
                }
            }
            else if (kase == 3)
            {
                var scale = Math.Max(Math.Max(Math.Max(Math.Abs(s[p - 1]), Math.Abs(s[p - 2])), Math.Max(Math.Abs(e[p - 2]), Math.Abs(s[k]))), Math.Abs(e[k]));
                double sp = s[p - 1] / scale, spm1 = s[p - 2] / scale, epm1 = e[p - 2] / scale, sk = s[k] / scale, ek = e[k] / scale;
                double b = ((spm1 + sp) * (spm1 - sp) + epm1 * epm1) / 2.0, c = (sp * epm1) * (sp * epm1), shift = 0.0;
                if (b != 0.0 || c != 0.0) { shift = Math.Sqrt(b * b + c); if (b < 0.0) shift = -shift; shift = c / (b + shift); }
                double f = (sk + sp) * (sk - sp) + shift, g = sk * ek;
                for (var j = k; j < p - 1; j++)
                {
                    double t = Hypot(f, g), cs = f / t, sn = g / t; if (j != k) e[j - 1] = t;
                    f = cs * s[j] + sn * e[j]; e[j] = cs * e[j] - sn * s[j]; g = sn * s[j + 1]; s[j + 1] = cs * s[j + 1];
                    for (var i = 0; i < n; i++) { var tv = cs * V[i * n + j] + sn * V[i * n + (j + 1)]; V[i * n + (j + 1)] = -sn * V[i * n + j] + cs * V[i * n + (j + 1)]; V[i * n + j] = tv; }
                    t = Hypot(f, g); cs = f / t; sn = g / t; s[j] = t;
                    f = cs * e[j] + sn * s[j + 1]; s[j + 1] = -sn * e[j] + cs * s[j + 1]; g = sn * e[j + 1]; e[j + 1] = cs * e[j + 1];
                    for (var i = 0; i < m; i++) { var tu = cs * U[i * nu + j] + sn * U[i * nu + (j + 1)]; U[i * nu + (j + 1)] = -sn * U[i * nu + j] + cs * U[i * nu + (j + 1)]; U[i * nu + j] = tu; }
                }
                e[p - 2] = f; iter++;
            }
            else
            {
                if (s[k] <= 0.0) { s[k] = s[k] < 0.0 ? -s[k] : 0.0; for (var i = 0; i <= pp; i++) V[i * n + k] = -V[i * n + k]; }
                while (k < pp)
                {
                    if (s[k] >= s[k + 1]) break;
                    (s[k], s[k + 1]) = (s[k + 1], s[k]);
                    for (var i = 0; i < n; i++) (V[i * n + k], V[i * n + (k + 1)]) = (V[i * n + (k + 1)], V[i * n + k]);
                    for (var i = 0; i < m; i++) (U[i * nu + k], U[i * nu + (k + 1)]) = (U[i * nu + (k + 1)], U[i * nu + k]);
                    k++;
                }
                iter = 0; p--;
            }
        }
        return (U, s, V);
    }

    /// <summary>« decomposition svd de m » : A = U * diag(valeurs) * Vt.</summary>
    public static Fiche DecompositionSvd(object? a)
    {
        var x = MatriceLue("decomposition svd de", a);
        int m = x.Length, n = x[0].Length, k = Math.Min(m, n);
        var uMat = Enumerable.Range(0, m).Select(_ => new double[k]).ToArray();
        var vtMat = Enumerable.Range(0, k).Select(_ => new double[n]).ToArray();
        double[] sArr;
        if (m >= n)
        {
            var (u, s, v) = SvdGrand(x, m, n); sArr = s;
            for (var i = 0; i < m; i++) for (var j = 0; j < k; j++) uMat[i][j] = u[i * k + j];
            for (var j = 0; j < k; j++) for (var i = 0; i < n; i++) vtMat[j][i] = v[i * n + j];
        }
        else
        {
            var xt = Enumerable.Range(0, n).Select(j => Enumerable.Range(0, m).Select(i => x[i][j]).ToArray()).ToArray();
            var (u, s, v) = SvdGrand(xt, n, m); sArr = s;
            for (var i = 0; i < m; i++) for (var j = 0; j < k; j++) uMat[i][j] = v[i * k + j];
            for (var j = 0; j < k; j++) for (var i = 0; i < n; i++) vtMat[j][i] = u[i * k + j];
        }
        for (var j = 0; j < k; j++)
        {
            double maxAbs = 0.0; for (var i = 0; i < m; i++) if (Math.Abs(uMat[i][j]) > maxAbs) maxAbs = Math.Abs(uMat[i][j]);
            if (maxAbs > 0.0)
            {
                var idx = 0; for (var i = 0; i < m; i++) if (Math.Abs(uMat[i][j]) >= maxAbs * (1.0 - 1e-9)) { idx = i; break; }
                if (uMat[idx][j] < 0.0) { for (var i = 0; i < m; i++) uMat[i][j] = -uMat[i][j]; for (var c = 0; c < n; c++) vtMat[j][c] = -vtMat[j][c]; }
            }
        }
        var sMax = k > 0 ? sArr[0] : 0.0;
        var vals = new Liste();
        for (var j = 0; j < k; j++) vals.Add(Math.Abs(sArr[j]) <= sMax * 1e-13 ? 0.0 : DouzeChiffres(sArr[j]));
        return new Fiche { ["u"] = ArrondiUnitaire(uMat), ["valeurs"] = vals, ["vt"] = ArrondiUnitaire(vtMat) };
    }
`;
