/**
 * Algèbre linéaire avancée (Z2.4) pour la cible Android (Kotlin) :
 * - resoudreSystemeHumalis
 * - valeursPropresHumalis
 * - vecteursPropresHumalis
 * - decompositionLuHumalis, decompositionQrHumalis, decompositionCholeskyHumalis, decompositionSvdHumalis
 *
 * Les gabarits Kotlin s'écrivent `#{...}` (remis en `${...}` par `kotlin()`).
 */
export const ALGEBRE_KT = String.raw`
// ─── Algèbre linéaire avancée (Z2.4) ────────────────────────────────────

private fun normeInfMatriceHumalis(m: List<List<Double>>): Double {
    var maxLigne = 0.0
    for (lig in m) {
        var s = 0.0
        for (v in lig) s += Math.abs(v)
        if (s > maxLigne) maxLigne = s
    }
    return maxLigne
}

private fun arrondiUnitaireHumalis(m: Array<DoubleArray>): List<List<Double>> =
    m.map { lig -> lig.map { v -> if (Math.abs(v) <= 1e-12) 0.0 else douzeChiffresHumalis(v) } }

private fun arrondiMatriceTabHumalis(m: Array<DoubleArray>): List<List<Double>> =
    arrondiMatriceHumalis(m.map { it.toList() })

/**
 * Met à 0 le bruit du calcul dans une solution (1,9e-16 au lieu de 0) : un coefficient tout petit à l'échelle du
 * système et qui ne pèse rien (1e-13) dans aucune équation. Un petit coefficient demandé par une équation (1e-14) reste.
 */
private fun effacerNegligeablesHumalis(x: List<List<Double>>, rhs: Array<DoubleArray>, sol: DoubleArray, nrhs: Int) {
    val n = x.size
    var maxA = 0.0
    for (lig in x) for (v in lig) maxA = maxOf(maxA, Math.abs(v))
    val echelle = DoubleArray(n)
    for (c in 0 until nrhs) {
        var maxB = 0.0
        for (r in 0 until n) {
            var s = Math.abs(rhs[r][c])
            maxB = maxOf(maxB, s)
            for (j in 0 until n) s += Math.abs(x[r][j] * sol[j * nrhs + c])
            echelle[r] = s * 1e-13
        }
        if (!echelle.all { it.isFinite() }) continue
        val seuil = 1e-13 * (maxB / maxA)
        for (i in 0 until n) {
            val v = sol[i * nrhs + c]
            if (Math.abs(v) <= seuil && (0 until n).all { r -> Math.abs(x[r][i] * v) <= echelle[r] }) sol[i * nrhs + c] = 0.0
        }
    }
}

/** « resoudre systeme a et b » : résout A x = b (b vecteur ou matrice). */
fun resoudreSystemeHumalis(a: Any?, b: Any?): Any {
    val x = matriceCarreeHumalis("resoudre systeme", a)
    val n = x.size
    val estMatB = b is List<*> && b.isNotEmpty() && b[0] is List<*>
    val rhs: Array<DoubleArray>
    val nrhs: Int
    if (estMatB) {
        val mb = matriceLueHumalis("resoudre systeme", b)
        if (mb.size != n) {
            throw IllegalArgumentException("« resoudre systeme » : la matrice a #{plurielHumalis(n, "ligne")}, le second membre en a #{mb.size} ; il en faut autant.")
        }
        nrhs = mb[0].size
        rhs = Array(n) { i -> DoubleArray(nrhs) { c -> mb[i][c] } }
    } else {
        val vec = collectionLueHumalis("resoudre systeme", b)
        if (vec.size != n) {
            throw IllegalArgumentException("« resoudre systeme » : la matrice a #{plurielHumalis(n, "ligne")}, le second membre en a #{vec.size} ; il en faut autant.")
        }
        nrhs = 1
        rhs = Array(n) { i -> doubleArrayOf(nombre(vec[i])) }
    }
    // Deux lignes entières : former les mineurs avant de diviser, sans arrondir les pivots.
    if (n == 2 && matriceEntiereHumalis(x) && rhs.all { lig -> lig.all { it.isFinite() && it == Math.floor(it) } }) {
        val det = mineurEntierHumalis(x[0][0], x[0][1], x[1][0], x[1][1])
        if (det == 0.0) throw IllegalArgumentException("« resoudre systeme » : ce système n'a pas de solution unique (la matrice n'est pas inversible).")
        val exacte = listOf(
            List(nrhs) { j -> mineurEntierHumalis(rhs[0][j], x[0][1], rhs[1][j], x[1][1]) / det },
            List(nrhs) { j -> mineurEntierHumalis(x[0][0], rhs[0][j], x[1][0], rhs[1][j]) / det },
        )
        if (det.isFinite() && exacte.all { lig -> lig.all { it.isFinite() } }) {
            val r = exacte.map { lig -> lig.map { douzeChiffresHumalis(it) } }
            return if (estMatB) r else listOf(r[0][0], r[1][0])
        }
    }
    val lu = DoubleArray(n * n) { idx -> x[idx / n][idx % n] }
    val sol = DoubleArray(n * nrhs) { idx -> rhs[idx / nrhs][idx % nrhs] }
    var maxP = 0.0
    var minP = Double.POSITIVE_INFINITY
    var pivotNul = false
    for (k in 0 until n) {
        var piv = k
        var valMax = Math.abs(lu[k * n + k])
        for (i in k + 1 until n) {
            val av = Math.abs(lu[i * n + k])
            if (av > valMax) { valMax = av; piv = i }
        }
        if (valMax == 0.0) { pivotNul = true; break }
        if (piv != k) {
            for (j in k until n) { val t = lu[k * n + j]; lu[k * n + j] = lu[piv * n + j]; lu[piv * n + j] = t }
            for (c in 0 until nrhs) { val t = sol[k * nrhs + c]; sol[k * nrhs + c] = sol[piv * nrhs + c]; sol[piv * nrhs + c] = t }
        }
        val p = lu[k * n + k]
        val ap = Math.abs(p)
        if (ap > maxP) maxP = ap
        if (ap < minP) minP = ap
        for (i in k + 1 until n) {
            val f = lu[i * n + k] / p
            if (f == 0.0) continue
            for (j in k + 1 until n) lu[i * n + j] -= f * lu[k * n + j]
            for (c in 0 until nrhs) sol[i * nrhs + c] -= f * sol[k * nrhs + c]
        }
    }
    if (pivotNul || !(maxP > 0.0) || (minP / maxP < 1e-15 && determinantHumalis(x) == 0.0)) {
        throw IllegalArgumentException("« resoudre systeme » : ce système n'a pas de solution unique (la matrice n'est pas inversible).")
    }
    for (i in n - 1 downTo 0) {
        val diag = lu[i * n + i]
        for (c in 0 until nrhs) {
            var s = sol[i * nrhs + c]
            for (j in i + 1 until n) s -= lu[i * n + j] * sol[j * nrhs + c]
            sol[i * nrhs + c] = s / diag
        }
    }
    effacerNegligeablesHumalis(x, rhs, sol, nrhs)
    if (!estMatB) return List(n) { i -> douzeChiffresHumalis(sol[i]) }
    return List(n) { i -> List(nrhs) { c -> douzeChiffresHumalis(sol[i * nrhs + c]) } }
}

/** « decomposition lu de m » : A = P * L * U. */
fun decompositionLuHumalis(a: Any?): Map<String, Any?> {
    val x = matriceLueHumalis("decomposition lu de", a)
    val m = x.size
    val n = x[0].size
    val k = minOf(m, n)
    val w = DoubleArray(m * n) { idx -> x[idx / n][idx % n] }
    val perm = IntArray(m) { it }
    for (j in 0 until k) {
        var piv = j
        var valMax = Math.abs(w[j * n + j])
        for (i in j + 1 until m) {
            val av = Math.abs(w[i * n + j])
            if (av > valMax) { valMax = av; piv = i }
        }
        if (piv != j) {
            for (c in 0 until n) { val t = w[j * n + c]; w[j * n + c] = w[piv * n + c]; w[piv * n + c] = t }
            val tp = perm[j]; perm[j] = perm[piv]; perm[piv] = tp
        }
        val diag = w[j * n + j]
        if (diag != 0.0) {
            for (i in j + 1 until m) {
                val f = w[i * n + j] / diag
                w[i * n + j] = f
                for (c in j + 1 until n) w[i * n + c] -= f * w[j * n + c]
            }
        }
    }
    val pMat = Array(m) { DoubleArray(m) }
    for (i in 0 until m) pMat[perm[i]][i] = 1.0
    val lMat = Array(m) { i -> DoubleArray(k) { j -> if (i == j) 1.0 else if (i > j) w[i * n + j] else 0.0 } }
    val uMat = Array(k) { i -> DoubleArray(n) { j -> if (i <= j) w[i * n + j] else 0.0 } }
    return fiche("l" to arrondiMatriceTabHumalis(lMat), "u" to arrondiMatriceTabHumalis(uMat), "p" to pMat.map { it.toList() })
}

/** « decomposition qr de m » : A = Q * R par Householder. */
fun decompositionQrHumalis(a: Any?): Map<String, Any?> {
    val x = matriceLueHumalis("decomposition qr de", a)
    val m = x.size
    val n = x[0].size
    val k = minOf(m, n)
    val r = DoubleArray(m * n) { idx -> x[idx / n][idx % n] }
    val taus = DoubleArray(k)
    for (j in 0 until k) {
        var norm2 = 0.0
        for (i in j until m) norm2 += r[i * n + j] * r[i * n + j]
        val norm = Math.sqrt(norm2)
        if (norm == 0.0) continue
        val rjj = r[j * n + j]
        val alpha = if (rjj >= 0.0) -norm else norm
        val v0 = rjj - alpha
        val tau = -v0 / alpha
        taus[j] = tau
        r[j * n + j] = alpha
        for (i in j + 1 until m) r[i * n + j] /= v0
        for (c in j + 1 until n) {
            var dot = r[j * n + c]
            for (i in j + 1 until m) dot += r[i * n + j] * r[i * n + c]
            dot *= tau
            r[j * n + c] -= dot
            for (i in j + 1 until m) r[i * n + c] -= dot * r[i * n + j]
        }
    }
    val qMat = Array(m) { i -> DoubleArray(k) { j -> if (i == j) 1.0 else 0.0 } }
    for (j in k - 1 downTo 0) {
        val tau = taus[j]
        if (tau == 0.0) continue
        for (c in j until k) {
            var dot = qMat[j][c]
            for (i in j + 1 until m) dot += r[i * n + j] * qMat[i][c]
            dot *= tau
            qMat[j][c] -= dot
            for (i in j + 1 until m) qMat[i][c] -= dot * r[i * n + j]
        }
    }
    val rMat = Array(k) { i -> DoubleArray(n) { j -> if (i <= j) r[i * n + j] else 0.0 } }
    for (j in 0 until k) {
        if (rMat[j][j] < 0.0) {
            for (i in 0 until m) qMat[i][j] = -qMat[i][j]
            for (c in j until n) rMat[j][c] = -rMat[j][c]
        }
    }
    val rArr = arrondiMatriceTabHumalis(rMat).mapIndexed { i, lig -> lig.mapIndexed { j, v -> if (j < i) 0.0 else v } }
    return fiche("q" to arrondiUnitaireHumalis(qMat), "r" to rArr)
}

/** « decomposition cholesky de m » : L triangulaire inférieure telle que L * L^T = m. */
fun decompositionCholeskyHumalis(a: Any?): List<List<Double>> {
    val x = matriceCarreeHumalis("decomposition cholesky de", a)
    val n = x.size
    for (i in 0 until n) {
        for (j in i + 1 until n) {
            val ref = maxOf(1.0, Math.abs(x[i][j]), Math.abs(x[j][i]))
            if (Math.abs(x[i][j] - x[j][i]) > 1e-10 * ref) {
                throw IllegalArgumentException("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.")
            }
        }
    }
    val l = Array(n) { DoubleArray(n) }
    for (i in 0 until n) {
        for (j in 0 until i) {
            var s = x[i][j]
            for (k in 0 until j) s -= l[i][k] * l[j][k]
            l[i][j] = s / l[j][j]
        }
        var d = x[i][i]
        for (k in 0 until i) d -= l[i][k] * l[i][k]
        if (!(d > 0.0) || d <= 1e-15 * x[i][i]) {
            throw IllegalArgumentException("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.")
        }
        l[i][i] = Math.sqrt(d)
    }
    return arrondiMatriceTabHumalis(l).mapIndexed { i, lig -> lig.mapIndexed { j, v -> if (j > i) 0.0 else v } }
}

private fun cdivHumalis(xr: Double, xi: Double, yr: Double, yi: Double): DoubleArray {
    if (Math.abs(yr) > Math.abs(yi)) {
        val r = yi / yr; val d = yr + r * yi
        return doubleArrayOf((xr + r * xi) / d, (xi - r * xr) / d)
    }
    val r = yr / yi; val d = yi + r * yr
    return doubleArrayOf((r * xr + xi) / d, (r * xi - xr) / d)
}

private fun eigenSymetriqueHumalis(x: List<List<Double>>, n: Int): Triple<DoubleArray, DoubleArray, DoubleArray> {
    val v = DoubleArray(n * n) { idx -> x[idx / n][idx % n] }
    val d = DoubleArray(n) { j -> v[(n - 1) * n + j] }
    val e = DoubleArray(n)
    for (i in n - 1 downTo 1) {
        var scale = 0.0; var h = 0.0
        for (k in 0 until i) scale += Math.abs(d[k])
        if (scale == 0.0) {
            e[i] = d[i - 1]
            for (j in 0 until i) { d[j] = v[(i - 1) * n + j]; v[i * n + j] = 0.0; v[j * n + i] = 0.0 }
        } else {
            for (k in 0 until i) { d[k] /= scale; h += d[k] * d[k] }
            var f = d[i - 1]; var g = Math.sqrt(h)
            if (f > 0.0) g = -g
            e[i] = scale * g; h -= f * g; d[i - 1] = f - g
            for (j in 0 until i) e[j] = 0.0
            for (j in 0 until i) {
                f = d[j]; v[j * n + i] = f; g = e[j] + v[j * n + j] * f
                for (k in j + 1 until i) { g += v[k * n + j] * d[k]; e[k] += v[k * n + j] * f }
                e[j] = g
            }
            f = 0.0
            for (j in 0 until i) { e[j] /= h; f += e[j] * d[j] }
            val hh = f / (h + h)
            for (j in 0 until i) e[j] -= hh * d[j]
            for (j in 0 until i) {
                f = d[j]; g = e[j]
                for (k in j until i) v[k * n + j] -= f * e[k] + g * d[k]
                d[j] = v[(i - 1) * n + j]; v[i * n + j] = 0.0
            }
        }
        d[i] = h
    }
    for (i in 0 until n - 1) {
        v[(n - 1) * n + i] = v[i * n + i]; v[i * n + i] = 1.0
        val h = d[i + 1]
        if (h != 0.0) {
            for (k in 0..i) d[k] = v[k * n + (i + 1)] / h
            for (j in 0..i) {
                var g = 0.0
                for (k in 0..i) g += v[k * n + (i + 1)] * v[k * n + j]
                for (k in 0..i) v[k * n + j] -= g * d[k]
            }
        }
        for (k in 0..i) v[k * n + (i + 1)] = 0.0
    }
    for (j in 0 until n) { d[j] = v[(n - 1) * n + j]; v[(n - 1) * n + j] = 0.0 }
    v[(n - 1) * n + (n - 1)] = 1.0
    e[0] = 0.0
    for (i in 1 until n) e[i - 1] = e[i]
    e[n - 1] = 0.0
    var f = 0.0; var tst1 = 0.0; val eps = 2.220446049250313e-16
    for (l in 0 until n) {
        tst1 = maxOf(tst1, Math.abs(d[l]) + Math.abs(e[l]))
        var m = l
        while (m < n && Math.abs(e[m]) > eps * tst1) m++
        if (m > l) {
            var iter = 0
            do {
                iter++
                var g = d[l]; var p = (d[l + 1] - g) / (2.0 * e[l]); var r = Math.hypot(p, 1.0)
                if (p < 0.0) r = -r
                d[l] = e[l] / (p + r); d[l + 1] = e[l] * (p + r)
                val dl1 = d[l + 1]; var h = g - d[l]
                for (i in l + 2 until n) d[i] -= h
                f += h; p = d[m]
                var c = 1.0; var c2 = 1.0; var c3 = 1.0; val el1 = e[l + 1]; var s = 0.0; var s2 = 0.0
                for (i in m - 1 downTo l) {
                    c3 = c2; c2 = c; s2 = s; g = c * e[i]; h = c * p; r = Math.hypot(p, e[i])
                    e[i + 1] = s * r; s = e[i] / r; c = p / r; p = c * d[i] - s * g
                    d[i + 1] = h + s * (c * g + s * d[i])
                    for (k in 0 until n) {
                        h = v[k * n + (i + 1)]
                        v[k * n + (i + 1)] = s * v[k * n + i] + c * h
                        v[k * n + i] = c * v[k * n + i] - s * h
                    }
                }
                p = -s * s2 * c3 * el1 * e[l] / dl1; e[l] = s * p; d[l] = c * p
            } while (Math.abs(e[l]) > eps * tst1 && iter < 200)
        }
        d[l] += f; e[l] = 0.0
    }
    return Triple(d, DoubleArray(n), v)
}

private fun eigenGeneralHumalis(x: List<List<Double>>, n: Int): Triple<DoubleArray, DoubleArray, DoubleArray> {
    val H = DoubleArray(n * n) { idx -> x[idx / n][idx % n] }
    val V = DoubleArray(n * n) { idx -> if (idx / n == idx % n) 1.0 else 0.0 }
    val ort = DoubleArray(n)
    val high = n - 1
    for (m in 1 until high) {
        var scale = 0.0
        for (i in m..high) scale += Math.abs(H[i * n + (m - 1)])
        if (scale != 0.0) {
            var h = 0.0
            for (i in high downTo m) { ort[i] = H[i * n + (m - 1)] / scale; h += ort[i] * ort[i] }
            var g = Math.sqrt(h); if (ort[m] > 0.0) g = -g
            h -= ort[m] * g; ort[m] -= g
            for (j in m until n) {
                var f = 0.0; for (i in high downTo m) f += ort[i] * H[i * n + j]; f /= h
                for (i in m..high) H[i * n + j] -= f * ort[i]
            }
            for (i in 0..high) {
                var f = 0.0; for (j in high downTo m) f += ort[j] * H[i * n + j]; f /= h
                for (j in m..high) H[i * n + j] -= f * ort[j]
            }
            ort[m] *= scale; H[m * n + (m - 1)] = scale * g
        }
    }
    for (m in high - 1 downTo 1) {
        if (H[m * n + (m - 1)] != 0.0) {
            for (i in m + 1..high) ort[i] = H[i * n + (m - 1)]
            for (j in m..high) {
                var g = 0.0; for (i in m..high) g += ort[i] * V[i * n + j]
                g = (g / ort[m]) / H[m * n + (m - 1)]
                for (i in m..high) V[i * n + j] += g * ort[i]
            }
        }
    }
    val d = DoubleArray(n); val e = DoubleArray(n); val eps = 2.220446049250313e-16
    var norm = 0.0
    for (i in 0 until n) for (j in maxOf(i - 1, 0) until n) norm += Math.abs(H[i * n + j])
    var nn = n - 1; var exshift = 0.0
    var p = 0.0; var q = 0.0; var r = 0.0; var s = 0.0; var z = 0.0; var iter = 0
    while (nn >= 0) {
        var l = nn
        while (l > 0) {
            s = Math.abs(H[(l - 1) * n + (l - 1)]) + Math.abs(H[l * n + l])
            if (s == 0.0) s = norm
            if (Math.abs(H[l * n + (l - 1)]) < eps * s) { H[l * n + (l - 1)] = 0.0; break }
            l--
        }
        if (l == nn) {
            H[nn * n + nn] += exshift; d[nn] = H[nn * n + nn]; e[nn] = 0.0; nn--; iter = 0
        } else if (l == nn - 1) {
            val w = H[nn * n + (nn - 1)] * H[(nn - 1) * n + nn]
            p = (H[(nn - 1) * n + (nn - 1)] - H[nn * n + nn]) / 2.0; q = p * p + w; z = Math.sqrt(Math.abs(q))
            H[nn * n + nn] += exshift; H[(nn - 1) * n + (nn - 1)] += exshift
            val xv = H[nn * n + nn]
            if (q >= 0.0) {
                z = if (p >= 0.0) p + z else p - z
                d[nn - 1] = xv + z; d[nn] = if (z != 0.0) xv - w / z else d[nn - 1]
                e[nn - 1] = 0.0; e[nn] = 0.0
                val x2 = H[nn * n + (nn - 1)]; s = Math.abs(x2) + Math.abs(z); p = x2 / s; q = z / s; r = Math.hypot(p, q); p /= r; q /= r
                for (j in nn - 1 until n) { z = H[(nn - 1) * n + j]; H[(nn - 1) * n + j] = q * z + p * H[nn * n + j]; H[nn * n + j] = q * H[nn * n + j] - p * z }
                for (i in 0..nn) { z = H[i * n + (nn - 1)]; H[i * n + (nn - 1)] = q * z + p * H[i * n + nn]; H[i * n + nn] = q * H[i * n + nn] - p * z }
                for (i in 0 until n) { z = V[i * n + (nn - 1)]; V[i * n + (nn - 1)] = q * z + p * V[i * n + nn]; V[i * n + nn] = q * V[i * n + nn] - p * z }
            } else {
                d[nn - 1] = xv + p; d[nn] = xv + p; e[nn - 1] = z; e[nn] = -z
            }
            nn -= 2; iter = 0
        } else {
            var xv = H[nn * n + nn]; var yv = 0.0; var w = 0.0
            if (l < nn) { yv = H[(nn - 1) * n + (nn - 1)]; w = H[nn * n + (nn - 1)] * H[(nn - 1) * n + nn] }
            if (iter == 10) {
                exshift += xv; for (i in 0..nn) H[i * n + i] -= xv
                s = Math.abs(H[nn * n + (nn - 1)]) + Math.abs(H[(nn - 1) * n + (nn - 2)])
                xv = 0.75 * s; yv = xv; w = -0.4375 * s * s
            }
            if (iter == 30) {
                s = (yv - xv) / 2.0; s = s * s + w
                if (s > 0.0) {
                    s = Math.sqrt(s); if (yv < xv) s = -s; s = xv - w / ((yv - xv) / 2.0 + s)
                    for (i in 0..nn) H[i * n + i] -= s; exshift += s; xv = 0.964; yv = 0.964; w = 0.964
                }
            }
            iter++; if (iter > 300) break
            var m = nn - 2
            while (m >= l) {
                z = H[m * n + m]; r = xv - z; s = yv - z
                p = (r * s - w) / H[(m + 1) * n + m] + H[m * n + (m + 1)]
                q = H[(m + 1) * n + (m + 1)] - z - r - s; r = H[(m + 2) * n + (m + 1)]
                s = Math.abs(p) + Math.abs(q) + Math.abs(r); p /= s; q /= s; r /= s
                if (m == l) break
                if (Math.abs(H[m * n + (m - 1)]) * (Math.abs(q) + Math.abs(r)) <
                    eps * (Math.abs(p) * (Math.abs(H[(m - 1) * n + (m - 1)]) + Math.abs(z) + Math.abs(H[(m + 1) * n + (m + 1)])))) break
                m--
            }
            for (i in m + 2..nn) { H[i * n + (i - 2)] = 0.0; if (i > m + 2) H[i * n + (i - 3)] = 0.0 }
            for (k in m until nn) {
                val notlast = k != nn - 1
                if (k != m) {
                    p = H[k * n + (k - 1)]; q = H[(k + 1) * n + (k - 1)]; r = if (notlast) H[(k + 2) * n + (k - 1)] else 0.0
                    xv = Math.abs(p) + Math.abs(q) + Math.abs(r); if (xv == 0.0) continue
                    p /= xv; q /= xv; r /= xv
                }
                s = Math.sqrt(p * p + q * q + r * r); if (p < 0.0) s = -s
                if (s != 0.0) {
                    if (k != m) H[k * n + (k - 1)] = -s * xv else if (l != m) H[k * n + (k - 1)] = -H[k * n + (k - 1)]
                    p += s; xv = p / s; yv = q / s; z = r / s; q /= p; r /= p
                    for (j in k until n) {
                        p = H[k * n + j] + q * H[(k + 1) * n + j]
                        if (notlast) { p += r * H[(k + 2) * n + j]; H[(k + 2) * n + j] -= p * z }
                        H[k * n + j] -= p * xv; H[(k + 1) * n + j] -= p * yv
                    }
                    for (i in 0..minOf(nn, k + 3)) {
                        p = xv * H[i * n + k] + yv * H[i * n + (k + 1)]
                        if (notlast) { p += z * H[i * n + (k + 2)]; H[i * n + (k + 2)] -= p * r }
                        H[i * n + k] -= p; H[i * n + (k + 1)] -= p * q
                    }
                    for (i in 0 until n) {
                        p = xv * V[i * n + k] + yv * V[i * n + (k + 1)]
                        if (notlast) { p += z * V[i * n + (k + 2)]; V[i * n + (k + 2)] -= p * r }
                        V[i * n + k] -= p; V[i * n + (k + 1)] -= p * q
                    }
                }
            }
        }
    }
    if (norm != 0.0) {
        for (k in n - 1 downTo 0) {
            p = d[k]; q = e[k]
            if (q == 0.0) {
                var l = k; H[k * n + k] = 1.0
                for (i in k - 1 downTo 0) {
                    val w = H[i * n + i] - p; r = 0.0; for (j in l..k) r += H[i * n + j] * H[j * n + k]
                    if (e[i] < 0.0) { z = w; s = r }
                    else {
                        l = i
                        if (e[i] == 0.0) H[i * n + k] = if (w != 0.0) -r / w else -r / (eps * norm)
                        else {
                            val x1 = H[i * n + (i + 1)]; val y1 = H[(i + 1) * n + i]
                            val q1 = (d[i] - p) * (d[i] - p) + e[i] * e[i]; val t1 = (x1 * s - z * r) / q1
                            H[i * n + k] = t1
                            H[(i + 1) * n + k] = if (Math.abs(x1) > Math.abs(z)) (-r - w * t1) / x1 else (-s - y1 * t1) / z
                        }
                        val tmax = Math.abs(H[i * n + k])
                        if ((eps * tmax) * tmax > 1.0) for (j in i..k) H[j * n + k] /= tmax
                    }
                }
            } else if (q < 0.0) {
                var l = k - 1
                if (Math.abs(H[k * n + (k - 1)]) > Math.abs(H[(k - 1) * n + k])) {
                    H[(k - 1) * n + (k - 1)] = q / H[k * n + (k - 1)]
                    H[(k - 1) * n + k] = -(H[k * n + k] - p) / H[k * n + (k - 1)]
                } else {
                    val cd = cdivHumalis(0.0, -H[(k - 1) * n + k], H[(k - 1) * n + (k - 1)] - p, q)
                    H[(k - 1) * n + (k - 1)] = cd[0]; H[(k - 1) * n + k] = cd[1]
                }
                H[k * n + (k - 1)] = 0.0; H[k * n + k] = 1.0
                for (i in k - 2 downTo 0) {
                    var ra = 0.0; var sa = 0.0
                    for (j in l..k) { ra += H[i * n + j] * H[j * n + (k - 1)]; sa += H[i * n + j] * H[j * n + k] }
                    val w = H[i * n + i] - p
                    if (e[i] < 0.0) { z = w; r = ra; s = sa }
                    else {
                        l = i
                        if (e[i] == 0.0) {
                            val cd = cdivHumalis(-ra, -sa, w, q)
                            H[i * n + (k - 1)] = cd[0]; H[i * n + k] = cd[1]
                        } else {
                            val x1 = H[i * n + (i + 1)]; val y1 = H[(i + 1) * n + i]
                            var vr = (d[i] - p) * (d[i] - p) + e[i] * e[i] - q * q; val vi = (d[i] - p) * 2.0 * q
                            if (vr == 0.0 && vi == 0.0) vr = eps * norm * (Math.abs(w) + Math.abs(q) + Math.abs(x1) + Math.abs(y1) + Math.abs(z))
                            val cd = cdivHumalis(x1 * r - z * ra + q * sa, x1 * s - z * sa - q * ra, vr, vi)
                            H[i * n + (k - 1)] = cd[0]; H[i * n + k] = cd[1]
                            if (Math.abs(x1) > Math.abs(z) + Math.abs(q)) {
                                H[(i + 1) * n + (k - 1)] = (-ra - w * H[i * n + (k - 1)] + q * H[i * n + k]) / x1
                                H[(i + 1) * n + k] = (-sa - w * H[i * n + k] - q * H[i * n + (k - 1)]) / x1
                            } else {
                                val cd2 = cdivHumalis(-r - y1 * H[i * n + (k - 1)], -s - y1 * H[i * n + k], z, q)
                                H[(i + 1) * n + (k - 1)] = cd2[0]; H[(i + 1) * n + k] = cd2[1]
                            }
                        }
                        val tmax = maxOf(Math.abs(H[i * n + (k - 1)]), Math.abs(H[i * n + k]))
                        if ((eps * tmax) * tmax > 1.0) for (j in i..k) { H[j * n + (k - 1)] /= tmax; H[j * n + k] /= tmax }
                    }
                }
            }
        }
        for (j in n - 1 downTo 0) {
            for (i in 0 until n) {
                var sum = 0.0; for (k in 0..j) sum += V[i * n + k] * H[k * n + j]
                V[i * n + j] = sum
            }
        }
    }
    return Triple(d, e, V)
}

private data class BlocEigenHumalis(val re: Double, val im: Double, val paire: Boolean, val u: DoubleArray, val w: DoubleArray)

private fun calculerEigenHumalis(mot: String, a: Any?, avecVecteurs: Boolean): Pair<List<Map<String, Any?>>, List<List<Double>>> {
    val x = matriceCarreeHumalis(mot, a)
    val n = x.size
    var maxA = 0.0
    for (lig in x) for (v in lig) if (Math.abs(v) > maxA) maxA = Math.abs(v)
    var sym = true
    for (i in 0 until n) {
        if (!sym) break
        for (j in i + 1 until n) if (Math.abs(x[i][j] - x[j][i]) > 1e-14 * if (maxA > 0.0) maxA else 1.0) { sym = false; break }
    }
    val (wr, wi, vPlat) = if (sym) eigenSymetriqueHumalis(x, n) else eigenGeneralHumalis(x, n)
    var echelle = normeInfMatriceHumalis(x)
    for (k in 0 until n) { val md = Math.hypot(wr[k], wi[k]); if (md > echelle) echelle = md }
    val seuil = echelle * 1e-12
    val blocs = mutableListOf<BlocEigenHumalis>()
    var k = 0
    while (k < n) {
        val re = if (Math.abs(wr[k]) <= seuil) 0.0 else douzeChiffresHumalis(wr[k])
        val im = if (Math.abs(wi[k]) <= seuil) 0.0 else douzeChiffresHumalis(wi[k])
        if (im != 0.0 && k + 1 < n) {
            val imPos = Math.abs(im)
            val re2 = if (Math.abs(wr[k + 1]) <= seuil) 0.0 else douzeChiffresHumalis(wr[k + 1])
            val reMoy = douzeChiffresHumalis((re + re2) / 2.0)
            val reFin = if (Math.abs(reMoy) <= seuil) 0.0 else reMoy
            val u = DoubleArray(n); val w = DoubleArray(n)
            if (avecVecteurs) {
                val signeIm = if (wi[k] < 0.0) -1.0 else 1.0
                var n2 = 0.0
                for (i in 0 until n) { u[i] = vPlat[i * n + k]; w[i] = signeIm * vPlat[i * n + (k + 1)]; n2 += u[i] * u[i] + w[i] * w[i] }
                val nr = Math.sqrt(n2)
                if (nr > 0.0) for (i in 0 until n) { u[i] /= nr; w[i] /= nr }
                var maxMod = 0.0
                for (i in 0 until n) { val md = Math.hypot(u[i], w[i]); if (md > maxMod) maxMod = md }
                if (maxMod > 0.0) {
                    var idx = 0
                    for (i in 0 until n) if (Math.hypot(u[i], w[i]) >= maxMod * (1.0 - 1e-9)) { idx = i; break }
                    val md = Math.hypot(u[idx], w[idx]); val c = u[idx] / md; val s = w[idx] / md
                    for (i in 0 until n) { val ui = u[i]; val wi_ = w[i]; u[i] = c * ui + s * wi_; w[i] = -s * ui + c * wi_ }
                }
            }
            blocs.add(BlocEigenHumalis(reFin, imPos, true, u, w))
            k += 2
        } else {
            val u = DoubleArray(n)
            if (avecVecteurs) {
                var n2 = 0.0
                for (i in 0 until n) { u[i] = vPlat[i * n + k]; n2 += u[i] * u[i] }
                val nr = Math.sqrt(n2); if (nr > 0.0) for (i in 0 until n) u[i] /= nr
                var maxAbs = 0.0; for (i in 0 until n) if (Math.abs(u[i]) > maxAbs) maxAbs = Math.abs(u[i])
                if (maxAbs > 0.0) {
                    var idx = 0; for (i in 0 until n) if (Math.abs(u[i]) >= maxAbs * (1.0 - 1e-9)) { idx = i; break }
                    if (u[idx] < 0.0) for (i in 0 until n) u[i] = -u[i]
                }
            }
            blocs.add(BlocEigenHumalis(re, 0.0, false, u, DoubleArray(0)))
            k += 1
        }
    }
    blocs.sortWith(Comparator { b1, b2 -> if (b1.re != b2.re) b2.re.compareTo(b1.re) else b2.im.compareTo(b1.im) })
    val valeurs = mutableListOf<Map<String, Any?>>()
    val vecs = if (avecVecteurs) Array(n) { DoubleArray(n) } else emptyArray()
    var col = 0
    for (bl in blocs) {
        if (bl.paire) {
            valeurs.add(fiche("reelle" to bl.re, "imaginaire" to bl.im))
            valeurs.add(fiche("reelle" to bl.re, "imaginaire" to -bl.im))
            if (avecVecteurs) for (i in 0 until n) { vecs[i][col] = bl.u[i]; vecs[i][col + 1] = bl.w[i] }
            col += 2
        } else {
            valeurs.add(fiche("reelle" to bl.re, "imaginaire" to 0.0))
            if (avecVecteurs) for (i in 0 until n) vecs[i][col] = bl.u[i]
            col += 1
        }
    }
    return valeurs to if (avecVecteurs) arrondiUnitaireHumalis(vecs) else emptyList()
}

/** « valeurs propres de m » : liste de fiches { reelle, imaginaire }. */
fun valeursPropresHumalis(a: Any?): List<Map<String, Any?>> = calculerEigenHumalis("valeurs propres de", a, false).first

/** « vecteurs propres de m » : fiche { valeurs, vecteurs }. */
fun vecteursPropresHumalis(a: Any?): Map<String, Any?> {
    val (vals, vecs) = calculerEigenHumalis("vecteurs propres de", a, true)
    return fiche("valeurs" to vals, "vecteurs" to vecs)
}

private fun svdGrandHumalis(a: List<List<Double>>, m: Int, n: Int): Triple<DoubleArray, DoubleArray, DoubleArray> {
    val A = DoubleArray(m * n) { idx -> a[idx / n][idx % n] }
    val nu = n
    val s = DoubleArray(n); val U = DoubleArray(m * nu); val V = DoubleArray(n * n)
    val e = DoubleArray(n); val work = DoubleArray(m)
    val nct = minOf(m - 1, n); val nrt = maxOf(0, n - 2)
    for (k in 0 until maxOf(nct, nrt)) {
        if (k < nct) {
            s[k] = 0.0; for (i in k until m) s[k] = Math.hypot(s[k], A[i * n + k])
            if (s[k] != 0.0) {
                if (A[k * n + k] < 0.0) s[k] = -s[k]
                for (i in k until m) A[i * n + k] /= s[k]; A[k * n + k] += 1.0
            }
            s[k] = -s[k]
        }
        for (j in k + 1 until n) {
            if (k < nct && s[k] != 0.0) {
                var t = 0.0; for (i in k until m) t += A[i * n + k] * A[i * n + j]; t = -t / A[k * n + k]
                for (i in k until m) A[i * n + j] += t * A[i * n + k]
            }
            e[j] = A[k * n + j]
        }
        if (k < nct) for (i in k until m) U[i * nu + k] = A[i * n + k]
        if (k < nrt) {
            e[k] = 0.0; for (i in k + 1 until n) e[k] = Math.hypot(e[k], e[i])
            if (e[k] != 0.0) {
                if (e[k + 1] < 0.0) e[k] = -e[k]
                for (i in k + 1 until n) e[i] /= e[k]; e[k + 1] += 1.0
            }
            e[k] = -e[k]
            if (k + 1 < m && e[k] != 0.0) {
                for (i in k + 1 until m) work[i] = 0.0
                for (j in k + 1 until n) for (i in k + 1 until m) work[i] += e[j] * A[i * n + j]
                for (j in k + 1 until n) { val t = -e[j] / e[k + 1]; for (i in k + 1 until m) A[i * n + j] += t * work[i] }
            }
            for (i in k + 1 until n) V[i * n + k] = e[i]
        }
    }
    var p = n
    if (nct < n) s[nct] = A[nct * n + nct]
    if (nrt + 1 < p) e[nrt] = A[nrt * n + (p - 1)]
    e[p - 1] = 0.0
    for (j in nct until nu) { for (i in 0 until m) U[i * nu + j] = 0.0; U[j * nu + j] = 1.0 }
    for (k in nct - 1 downTo 0) {
        if (s[k] != 0.0) {
            for (j in k + 1 until nu) {
                var t = 0.0; for (i in k until m) t += U[i * nu + k] * U[i * nu + j]; t = -t / U[k * nu + k]
                for (i in k until m) U[i * nu + j] += t * U[i * nu + k]
            }
            for (i in k until m) U[i * nu + k] = -U[i * nu + k]
            U[k * nu + k] += 1.0
            for (i in 0 until k) U[i * nu + k] = 0.0
        } else { for (i in 0 until m) U[i * nu + k] = 0.0; U[k * nu + k] = 1.0 }
    }
    for (k in n - 1 downTo 0) {
        if (k < nrt && e[k] != 0.0) {
            for (j in k + 1 until nu) {
                var t = 0.0; for (i in k + 1 until n) t += V[i * n + k] * V[i * n + j]; t = -t / V[(k + 1) * n + k]
                for (i in k + 1 until n) V[i * n + j] += t * V[i * n + k]
            }
        }
        for (i in 0 until n) V[i * n + k] = 0.0; V[k * n + k] = 1.0
    }
    val pp = p - 1; val eps = 2.220446049250313e-16; val tiny = 1e-290; var iter = 0
    while (p > 0 && iter < 500) {
        var k = p - 2; var kase = 0
        while (k >= -1) {
            if (k == -1) break
            if (Math.abs(e[k]) <= tiny + eps * (Math.abs(s[k]) + Math.abs(s[k + 1]))) { e[k] = 0.0; break }
            k--
        }
        if (k == p - 2) kase = 4
        else {
            var ks = p - 1
            while (ks >= k) {
                if (ks == k) break
                val t = (if (ks != p) Math.abs(e[ks]) else 0.0) + (if (ks != k + 1) Math.abs(e[ks - 1]) else 0.0)
                if (Math.abs(s[ks]) <= tiny + eps * t) { s[ks] = 0.0; break }
                ks--
            }
            if (ks == k) kase = 3 else if (ks == p - 1) kase = 1 else { kase = 2; k = ks }
        }
        k++
        when (kase) {
            1 -> {
                var f = e[p - 2]; e[p - 2] = 0.0
                for (j in p - 2 downTo k) {
                    val t = Math.hypot(s[j], f); val cs = s[j] / t; val sn = f / t; s[j] = t
                    if (j != k) { f = -sn * e[j - 1]; e[j - 1] = cs * e[j - 1] }
                    for (i in 0 until n) { val tv = cs * V[i * n + j] + sn * V[i * n + (p - 1)]; V[i * n + (p - 1)] = -sn * V[i * n + j] + cs * V[i * n + (p - 1)]; V[i * n + j] = tv }
                }
            }
            2 -> {
                var f = e[k - 1]; e[k - 1] = 0.0
                for (j in k until p) {
                    val t = Math.hypot(s[j], f); val cs = s[j] / t; val sn = f / t; s[j] = t
                    f = -sn * e[j]; e[j] = cs * e[j]
                    for (i in 0 until m) { val tu = cs * U[i * nu + j] + sn * U[i * nu + (k - 1)]; U[i * nu + (k - 1)] = -sn * U[i * nu + j] + cs * U[i * nu + (k - 1)]; U[i * nu + j] = tu }
                }
            }
            3 -> {
                val scale = maxOf(Math.abs(s[p - 1]), Math.abs(s[p - 2]), Math.abs(e[p - 2]), Math.abs(s[k]), Math.abs(e[k]))
                val sp = s[p - 1] / scale; val spm1 = s[p - 2] / scale; val epm1 = e[p - 2] / scale
                val sk = s[k] / scale; val ek = e[k] / scale
                val b = ((spm1 + sp) * (spm1 - sp) + epm1 * epm1) / 2.0; val c = (sp * epm1) * (sp * epm1)
                var shift = 0.0
                if (b != 0.0 || c != 0.0) { shift = Math.sqrt(b * b + c); if (b < 0.0) shift = -shift; shift = c / (b + shift) }
                var f = (sk + sp) * (sk - sp) + shift; var g = sk * ek
                for (j in k until p - 1) {
                    var t = Math.hypot(f, g); var cs = f / t; var sn = g / t
                    if (j != k) e[j - 1] = t
                    f = cs * s[j] + sn * e[j]; e[j] = cs * e[j] - sn * s[j]; g = sn * s[j + 1]; s[j + 1] = cs * s[j + 1]
                    for (i in 0 until n) { val tv = cs * V[i * n + j] + sn * V[i * n + (j + 1)]; V[i * n + (j + 1)] = -sn * V[i * n + j] + cs * V[i * n + (j + 1)]; V[i * n + j] = tv }
                    t = Math.hypot(f, g); cs = f / t; sn = g / t; s[j] = t
                    f = cs * e[j] + sn * s[j + 1]; s[j + 1] = -sn * e[j] + cs * s[j + 1]; g = sn * e[j + 1]; e[j + 1] = cs * e[j + 1]
                    for (i in 0 until m) { val tu = cs * U[i * nu + j] + sn * U[i * nu + (j + 1)]; U[i * nu + (j + 1)] = -sn * U[i * nu + j] + cs * U[i * nu + (j + 1)]; U[i * nu + j] = tu }
                }
                e[p - 2] = f; iter++
            }
            else -> {
                if (s[k] <= 0.0) { s[k] = if (s[k] < 0.0) -s[k] else 0.0; for (i in 0..pp) V[i * n + k] = -V[i * n + k] }
                while (k < pp) {
                    if (s[k] >= s[k + 1]) break
                    var t = s[k]; s[k] = s[k + 1]; s[k + 1] = t
                    for (i in 0 until n) { t = V[i * n + (k + 1)]; V[i * n + (k + 1)] = V[i * n + k]; V[i * n + k] = t }
                    for (i in 0 until m) { t = U[i * nu + (k + 1)]; U[i * nu + (k + 1)] = U[i * nu + k]; U[i * nu + k] = t }
                    k++
                }
                iter = 0; p--
            }
        }
    }
    return Triple(U, s, V)
}

/** « decomposition svd de m » : A = U * diag(valeurs) * Vt. */
fun decompositionSvdHumalis(a: Any?): Map<String, Any?> {
    val x = matriceLueHumalis("decomposition svd de", a)
    val m = x.size; val n = x[0].size; val k = minOf(m, n)
    val uMat = Array(m) { DoubleArray(k) }
    val vtMat = Array(k) { DoubleArray(n) }
    val sArr: DoubleArray
    if (m >= n) {
        val (u, s, v) = svdGrandHumalis(x, m, n)
        sArr = s
        for (i in 0 until m) for (j in 0 until k) uMat[i][j] = u[i * k + j]
        for (j in 0 until k) for (i in 0 until n) vtMat[j][i] = v[i * n + j]
    } else {
        val xt = List(n) { j -> List(m) { i -> x[i][j] } }
        val (u, s, v) = svdGrandHumalis(xt, n, m)
        sArr = s
        for (i in 0 until m) for (j in 0 until k) uMat[i][j] = v[i * k + j]
        for (j in 0 until k) for (i in 0 until n) vtMat[j][i] = u[i * k + j]
    }
    for (j in 0 until k) {
        var maxAbs = 0.0
        for (i in 0 until m) if (Math.abs(uMat[i][j]) > maxAbs) maxAbs = Math.abs(uMat[i][j])
        if (maxAbs > 0.0) {
            var idx = 0
            for (i in 0 until m) if (Math.abs(uMat[i][j]) >= maxAbs * (1.0 - 1e-9)) { idx = i; break }
            if (uMat[idx][j] < 0.0) {
                for (i in 0 until m) uMat[i][j] = -uMat[i][j]
                for (c in 0 until n) vtMat[j][c] = -vtMat[j][c]
            }
        }
    }
    val sMax = if (k > 0) sArr[0] else 0.0
    val vals = List(k) { j -> if (Math.abs(sArr[j]) <= sMax * 1e-13) 0.0 else douzeChiffresHumalis(sArr[j]) }
    return fiche("u" to arrondiUnitaireHumalis(uMat), "valeurs" to vals, "vt" to arrondiUnitaireHumalis(vtMat))
}
`;
