/**
 * Équations différentielles ordinaires (Z2.6) pour la cible Android (Kotlin / Valeurs.kt).
 * Mode standard : Dormand-Prince RK45 adaptatif ; Mode raide : SDIRK3(2) Alexander L-stable.
 * Attention : utiliser `#{...}` pour les interpolations Kotlin.
 */
export const EDO_KT = String.raw`
// ─── Équations différentielles ordinaires (Z2.6) ──────────────────────────

private fun luFactoriserEdoHumalis(mat: DoubleArray, piv: IntArray, n: Int): Boolean {
    for (i in 0 until n) piv[i] = i
    for (k in 0 until n) {
        var maxR = k
        var maxV = Math.abs(mat[k * n + k])
        for (i in k + 1 until n) {
            val av = Math.abs(mat[i * n + k])
            if (av > maxV) { maxV = av; maxR = i }
        }
        if (maxV == 0.0 || !maxV.isFinite()) return false
        if (maxR != k) {
            val tp = piv[k]; piv[k] = piv[maxR]; piv[maxR] = tp
            for (j in 0 until n) {
                val tmp = mat[k * n + j]
                mat[k * n + j] = mat[maxR * n + j]
                mat[maxR * n + j] = tmp
            }
        }
        val diag = mat[k * n + k]
        // Les zéros exacts de la ligne pivot ne contribuent pas à l'élimination.
        var dernier = n - 1
        while (dernier > k && mat[k * n + dernier] == 0.0) dernier--
        for (i in k + 1 until n) {
            val coef = mat[i * n + k]
            if (coef == 0.0) continue
            val fac = coef / diag
            mat[i * n + k] = fac
            for (j in k + 1..dernier) mat[i * n + j] -= fac * mat[k * n + j]
        }
    }
    return true
}

private fun luResoudreEdoHumalis(lu: DoubleArray, piv: IntArray, rhs: DoubleArray, out: DoubleArray, n: Int) {
    for (i in 0 until n) out[i] = rhs[piv[i]]
    for (i in 1 until n) {
        var s = out[i]
        for (j in 0 until i) s -= lu[i * n + j] * out[j]
        out[i] = s
    }
    for (i in n - 1 downTo 0) {
        var s = out[i]
        for (j in i + 1 until n) s -= lu[i * n + j] * out[j]
        out[i] = s / lu[i * n + i]
    }
}

private fun evaluerEdoHumalis(f: FonctionHumalis, t: Double, y: DoubleArray, out: DoubleArray, n: Int) {
    val yl = List<Any?>(n) { y[it] }
    val brut = f.corps(listOf(t, yl))
    if (brut !is List<*> || brut.size != n) {
        throw IllegalArgumentException("« resoudre equation differentielle » : la fonction dérivée doit rendre une liste de #{n} nombres.")
    }
    for (i in 0 until n) {
        val v = nombre(brut[i])
        if (!v.isFinite()) {
            throw IllegalArgumentException("« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).")
        }
        out[i] = v
    }
}

fun resoudreEdoHumalis(fBrut: Any?, y0Brut: Any?, t0Brut: Any?, t1Brut: Any?, pasBrut: Any?, raideBrut: Any?): List<Map<String, Any?>> {
    if (fBrut !is FonctionHumalis) {
        throw IllegalArgumentException("« resoudre equation differentielle » attend une fonction dérivée f(t, y).")
    }
    val y0 = nombresStatHumalis("resoudre equation differentielle", y0Brut)
    if (y0.isEmpty()) {
        throw IllegalArgumentException("« resoudre equation differentielle » attend un état initial non vide (liste de nombres).")
    }
    val t0 = nombre(t0Brut)
    val t1 = nombre(t1Brut)
    val pas = nombre(pasBrut)
    val raide = raideBrut == true
    if (!pas.isFinite() || pas <= 0.0) {
        throw IllegalArgumentException("« resoudre equation differentielle » attend un pas strictement positif.")
    }
    if (!t0.isFinite() || !t1.isFinite() || t1 < t0) {
        throw IllegalArgumentException("« resoudre equation differentielle » attend un temps de fin supérieur ou égal au temps de départ.")
    }
    val n = y0.size
    val y = y0.copyOf()
    val nb = Math.floor((t1 - t0) / pas + 1e-12).toInt()
    val temps = mutableListOf<Double>()
    for (k in 0..nb) {
        val raw = t0 + k * pas
        val tk = if (k == nb && Math.abs(raw - t1) <= 1e-12 * pas) t1 else Math.min(raw, t1)
        temps.add(tk)
    }
    if (t1 - temps.last() > 1e-12 * pas) temps.add(t1)
    val trajectoire = mutableListOf<Map<String, Any?>>()
    trajectoire.add(linkedMapOf("t" to arrondirStatHumalis(temps[0]), "y" to List(n) { arrondirStatHumalis(y[it]) }))
    var pasTotal = 0
    for (idx in 1 until temps.size) {
        val tDepart = temps[idx - 1]
        val tCible = temps[idx]
        if (!raide) {
            val rtol = 1e-9; val atol = 1e-11
            var t = tDepart
            var h = Math.min(tCible - t, Math.max((tCible - t) * 0.05, 1e-6))
            val k1 = DoubleArray(n); val k2 = DoubleArray(n); val k3 = DoubleArray(n); val k4 = DoubleArray(n)
            val k5 = DoubleArray(n); val k6 = DoubleArray(n); val k7 = DoubleArray(n)
            val yt = DoubleArray(n); val yNew = DoubleArray(n)
            evaluerEdoHumalis(fBrut, t, y, k1, n)
            while (t < tCible - 1e-15) {
                if (pasTotal >= 200000) throw IllegalArgumentException("« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).")
                if (t + h > tCible) h = tCible - t
                for (i in 0 until n) yt[i] = y[i] + h * (0.2 * k1[i])
                evaluerEdoHumalis(fBrut, t + 0.2 * h, yt, k2, n)
                for (i in 0 until n) yt[i] = y[i] + h * ((3.0 / 40.0) * k1[i] + (9.0 / 40.0) * k2[i])
                evaluerEdoHumalis(fBrut, t + 0.3 * h, yt, k3, n)
                for (i in 0 until n) yt[i] = y[i] + h * ((44.0 / 45.0) * k1[i] - (56.0 / 15.0) * k2[i] + (32.0 / 9.0) * k3[i])
                evaluerEdoHumalis(fBrut, t + 0.8 * h, yt, k4, n)
                for (i in 0 until n) yt[i] = y[i] + h * ((19372.0 / 6561.0) * k1[i] - (25360.0 / 2187.0) * k2[i] + (64448.0 / 6561.0) * k3[i] - (212.0 / 729.0) * k4[i])
                evaluerEdoHumalis(fBrut, t + (8.0 / 9.0) * h, yt, k5, n)
                for (i in 0 until n) yt[i] = y[i] + h * ((9017.0 / 3168.0) * k1[i] - (355.0 / 33.0) * k2[i] + (46732.0 / 5247.0) * k3[i] + (49.0 / 176.0) * k4[i] - (5103.0 / 18656.0) * k5[i])
                evaluerEdoHumalis(fBrut, t + h, yt, k6, n)
                for (i in 0 until n) yNew[i] = y[i] + h * ((35.0 / 384.0) * k1[i] + (500.0 / 1113.0) * k3[i] + (125.0 / 192.0) * k4[i] - (2187.0 / 6784.0) * k5[i] + (11.0 / 84.0) * k6[i])
                evaluerEdoHumalis(fBrut, t + h, yNew, k7, n)
                var errSq = 0.0
                for (i in 0 until n) {
                    val ev = h * ((71.0 / 57600.0) * k1[i] - (71.0 / 16695.0) * k3[i] + (71.0 / 1920.0) * k4[i] - (17253.0 / 339200.0) * k5[i] + (22.0 / 525.0) * k6[i] - (1.0 / 40.0) * k7[i])
                    val sc = atol + rtol * Math.max(Math.abs(y[i]), Math.abs(yNew[i]))
                    val r = ev / sc
                    errSq += r * r
                }
                val err = Math.sqrt(errSq / n)
                pasTotal++
                if (err <= 1.0 || h <= 1e-14) {
                    t += h
                    for (i in 0 until n) { y[i] = yNew[i]; k1[i] = k7[i] }
                    h *= Math.min(5.0, Math.max(0.2, 0.9 * puissanceExacteHumalis(err + 1e-16, -0.2)))
                } else {
                    h *= Math.max(0.1, 0.9 * puissanceExacteHumalis(err, -0.25))
                }
            }
        } else {
            val gamma = 0.43586652150845899941601945119356
            val c1 = gamma; val c2 = (1.0 + gamma) * 0.5
            val b1 = -(6.0 * gamma * gamma - 16.0 * gamma + 1.0) * 0.25
            val b2 = (6.0 * gamma * gamma - 20.0 * gamma + 5.0) * 0.25
            val b3 = gamma
            val bhat2 = (0.5 - c1) / (c2 - c1)
            val bhat1 = 1.0 - bhat2
            val rtol = 1e-7; val atol = 1e-10
            var t = tDepart
            var h = Math.min(tCible - t, Math.min((tCible - t) * 0.01, 1e-3))
            if (h <= 0.0) h = tCible - t
            val f0 = DoubleArray(n); val fp = DoubleArray(n); val yp = DoubleArray(n)
            val J = DoubleArray(n * n); val M = DoubleArray(n * n); val piv = IntArray(n)
            val rhs = DoubleArray(n); val res = DoubleArray(n); val dY = DoubleArray(n); val F = DoubleArray(n)
            val Y1 = DoubleArray(n); val Y2 = DoubleArray(n); val Y3 = DoubleArray(n)
            val k1 = DoubleArray(n); val k2 = DoubleArray(n); val k3 = DoubleArray(n)
            while (t < tCible - 1e-15) {
                if (pasTotal >= 200000) throw IllegalArgumentException("« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).")
                if (t + h > tCible) h = tCible - t
                evaluerEdoHumalis(fBrut, t, y, f0, n)
                for (j in 0 until n) {
                    for (i in 0 until n) yp[i] = y[i]
                    val eps = 1e-8 * Math.max(Math.abs(y[j]), 1.0)
                    yp[j] += eps
                    evaluerEdoHumalis(fBrut, t, yp, fp, n)
                    for (i in 0 until n) J[i * n + j] = (fp[i] - f0[i]) / eps
                }
                for (i in 0 until n) {
                    for (j in 0 until n) M[i * n + j] = (if (i == j) 1.0 else 0.0) - gamma * h * J[i * n + j]
                }
                if (!luFactoriserEdoHumalis(M, piv, n)) {
                    h *= 0.25; pasTotal++; continue
                }
                var ok = true
                for (etape in 1..3) {
                    val tc = if (etape == 1) t + c1 * h else if (etape == 2) t + c2 * h else t + h
                    val Y = if (etape == 1) Y1 else if (etape == 2) Y2 else Y3
                    val kOut = if (etape == 1) k1 else if (etape == 2) k2 else k3
                    for (i in 0 until n) {
                        if (etape == 1) { rhs[i] = y[i]; Y[i] = y[i] + c1 * h * f0[i] }
                        else if (etape == 2) { rhs[i] = y[i] + (c2 - gamma) * h * k1[i]; Y[i] = Y1[i] }
                        else { rhs[i] = y[i] + h * (b1 * k1[i] + b2 * k2[i]); Y[i] = Y2[i] }
                    }
                    var conv = false
                    for (it in 0 until 12) {
                        evaluerEdoHumalis(fBrut, tc, Y, F, n)
                        for (i in 0 until n) res[i] = -(Y[i] - rhs[i] - gamma * h * F[i])
                        luResoudreEdoHumalis(M, piv, res, dY, n)
                        var maxR = 0.0
                        for (i in 0 until n) {
                            Y[i] += dY[i]
                            val r = Math.abs(dY[i]) / (atol + rtol * Math.abs(Y[i]))
                            if (r > maxR) maxR = r
                        }
                        if (maxR < 1e-2) { conv = true; break }
                    }
                    if (!conv && h > 1e-13) { ok = false; break }
                    evaluerEdoHumalis(fBrut, tc, Y, kOut, n)
                }
                pasTotal++
                if (!ok) { h *= 0.25; continue }
                var errSq = 0.0
                for (i in 0 until n) {
                    val ev = h * ((b1 - bhat1) * k1[i] + (b2 - bhat2) * k2[i] + b3 * k3[i])
                    val sc = atol + rtol * Math.max(Math.abs(y[i]), Math.abs(Y3[i]))
                    val r = ev / sc
                    errSq += r * r
                }
                val err = Math.sqrt(errSq / n)
                if (err <= 1.0 || h <= 1e-14) {
                    t += h
                    for (i in 0 until n) y[i] = Y3[i]
                    h *= Math.min(5.0, Math.max(0.2, 0.9 * puissanceExacteHumalis(err + 1e-16, -1.0 / 3.0)))
                } else {
                    h *= Math.max(0.1, 0.9 * puissanceExacteHumalis(err, -1.0 / 3.0))
                }
            }
        }
        trajectoire.add(linkedMapOf("t" to arrondirStatHumalis(tCible), "y" to List(n) { arrondirStatHumalis(y[it]) }))
    }
    return trajectoire
}
`;
