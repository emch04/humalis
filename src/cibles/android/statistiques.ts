/**
 * Statistiques avancées (Z2.7) pour la cible Android (Kotlin / Valeurs.kt).
 * Attention : utiliser `#{...}` pour les interpolations Kotlin (converti en `${...}` par `kotlin()`).
 */
export const STATISTIQUES_KT = String.raw`
// ─── Statistiques avancées (Z2.7) ─────────────────────────────────────────

private fun arrondirStatHumalis(x: Double): Double {
    if (!x.isFinite() || x == 0.0) return 0.0
    val v = String.format(java.util.Locale.US, "%.12g", x).toDouble()
    return if (v == 0.0) 0.0 else v
}

private fun lgammaStatHumalis(z: Double): Double {
    val p = doubleArrayOf(
        0.99999999999980993,
        676.5203681218851,
        -1259.1392167224028,
        771.32342877765313,
        -176.61502916214059,
        12.507343278686905,
        -0.13857109526572012,
        9.9843695780195716e-6,
        1.5056327351493116e-7,
    )
    if (z < 0.5) {
        return logarithmeExactHumalis(Math.PI / sinusExactHumalis(Math.PI * z)) - lgammaStatHumalis(1.0 - z)
    }
    val zz = z - 1.0
    var x = p[0]
    for (i in 1 until p.size) x += p[i] / (zz + i)
    val t = zz + 7.5
    return 0.5 * logarithmeExactHumalis(2.0 * Math.PI) + (zz + 0.5) * logarithmeExactHumalis(t) - t + logarithmeExactHumalis(x)
}

private fun betacfStatHumalis(a: Double, b: Double, x: Double): Double {
    val fpmin = 1e-300
    val eps = 3e-15
    val qab = a + b
    val qap = a + 1.0
    val qam = a - 1.0
    var c = 1.0
    var d = 1.0 - (qab * x) / qap
    if (Math.abs(d) < fpmin) d = fpmin
    d = 1.0 / d
    var h = d
    for (m in 1..200) {
        val dm = m.toDouble()
        val m2 = 2.0 * dm
        var aa = (dm * (b - dm) * x) / ((qam + m2) * (a + m2))
        d = 1.0 + aa * d
        if (Math.abs(d) < fpmin) d = fpmin
        c = 1.0 + aa / c
        if (Math.abs(c) < fpmin) c = fpmin
        d = 1.0 / d
        h *= d * c
        aa = (-(a + dm) * (qab + dm) * x) / ((a + m2) * (qap + m2))
        d = 1.0 + aa * d
        if (Math.abs(d) < fpmin) d = fpmin
        c = 1.0 + aa / c
        if (Math.abs(c) < fpmin) c = fpmin
        d = 1.0 / d
        val del = d * c
        h *= del
        if (Math.abs(del - 1.0) < eps) break
    }
    return h
}

private fun betaIncStatHumalis(a: Double, b: Double, x: Double): Double {
    if (x <= 0.0) return 0.0
    if (x >= 1.0) return 1.0
    val bt = exponentielleExacteHumalis(
        lgammaStatHumalis(a + b) - lgammaStatHumalis(a) - lgammaStatHumalis(b) +
        a * logarithmeExactHumalis(x) + b * logarithmeExactHumalis(1.0 - x)
    )
    return if (x < (a + 1.0) / (a + b + 2.0)) {
        (bt * betacfStatHumalis(a, b, x)) / a
    } else {
        1.0 - (bt * betacfStatHumalis(b, a, 1.0 - x)) / b
    }
}

private fun nombresStatHumalis(mot: String, l: Any?): DoubleArray {
    val brut = collectionLueHumalis(mot, l)
    return DoubleArray(brut.size) { nombre(brut[it]) }
}

fun varianceHumalis(l: Any?): Double {
    val n = nombresLusHumalis("variance de", l)
    val moy = n.sum() / n.size
    val ecarts = n.sumOf { (it - moy) * (it - moy) }
    return arrondirStatHumalis(ecarts / n.size)
}

fun ecartTypeEchantillonHumalis(l: Any?): Double {
    val n = nombresStatHumalis("ecart type echantillon de", l)
    if (n.size < 2) {
        throw IllegalArgumentException("« ecart type echantillon de » se calcule sur une liste qui a au moins deux nombres ; celle-ci en a #{n.size}.")
    }
    val moy = n.sum() / n.size
    var ecarts = 0.0
    for (x in n) { val d = x - moy; ecarts += d * d }
    return arrondirStatHumalis(Math.sqrt(ecarts / (n.size - 1)))
}

fun quantileListeHumalis(qBrut: Any?, l: Any?): Double {
    val q = nombre(qBrut)
    if (!q.isFinite() || q < 0.0 || q > 1.0) {
        throw IllegalArgumentException("« quantile … de » attend une proportion entre 0 et 1.")
    }
    val n = nombresLusHumalis("quantile … de", l).sorted()
    val pos = (n.size - 1) * q
    val bas = Math.floor(pos).toInt()
    val haut = Math.ceil(pos).toInt()
    val frac = pos - bas
    val valeur = if (bas == haut) n[bas] else n[bas] * (1.0 - frac) + n[haut] * frac
    return arrondirStatHumalis(valeur)
}

fun covarianceHumalis(u: Any?, v: Any?): Double {
    val xs = nombresStatHumalis("covariance de … et …", u)
    val ys = nombresStatHumalis("covariance de … et …", v)
    if (xs.size != ys.size) {
        throw IllegalArgumentException("« covariance de … et … » : les deux listes ont autant de nombres ; ici #{xs.size} et #{ys.size}.")
    }
    if (xs.size < 2) {
        throw IllegalArgumentException("« covariance de … et … » se calcule sur des listes d'au moins deux nombres ; ici #{xs.size}.")
    }
    val mx = xs.sum() / xs.size
    val my = ys.sum() / ys.size
    var sxy = 0.0
    for (i in xs.indices) sxy += (xs[i] - mx) * (ys[i] - my)
    return arrondirStatHumalis(sxy / (xs.size - 1))
}

fun correlationHumalis(u: Any?, v: Any?): Double {
    val xs = nombresStatHumalis("correlation de … et …", u)
    val ys = nombresStatHumalis("correlation de … et …", v)
    if (xs.size != ys.size) {
        throw IllegalArgumentException("« correlation de … et … » : les deux listes ont autant de nombres ; ici #{xs.size} et #{ys.size}.")
    }
    if (xs.size < 2) {
        throw IllegalArgumentException("« correlation de … et … » se calcule sur des listes d'au moins deux nombres ; ici #{xs.size}.")
    }
    val mx = xs.sum() / xs.size
    val my = ys.sum() / ys.size
    var sxx = 0.0; var syy = 0.0; var sxy = 0.0
    for (i in xs.indices) {
        val dx = xs[i] - mx; val dy = ys[i] - my
        sxx += dx * dx; syy += dy * dy; sxy += dx * dy
    }
    if (sxx == 0.0 || syy == 0.0) {
        throw IllegalArgumentException("« correlation de … et … » : une des listes est constante (sa variance est 0).")
    }
    var r = sxy / Math.sqrt(sxx * syy)
    if (r > 1.0) r = 1.0
    if (r < -1.0) r = -1.0
    return arrondirStatHumalis(r)
}

fun regressionLineaireHumalis(u: Any?, v: Any?): Map<String, Any?> {
    val xs = nombresStatHumalis("regression lineaire de … et …", u)
    val ys = nombresStatHumalis("regression lineaire de … et …", v)
    if (xs.size != ys.size) {
        throw IllegalArgumentException("« regression lineaire de … et … » : les deux listes ont autant de nombres ; ici #{xs.size} et #{ys.size}.")
    }
    if (xs.size < 2) {
        throw IllegalArgumentException("« regression lineaire de … et … » se calcule sur des listes d'au moins deux nombres ; ici #{xs.size}.")
    }
    val mx = xs.sum() / xs.size
    val my = ys.sum() / ys.size
    var sxx = 0.0; var syy = 0.0; var sxy = 0.0
    for (i in xs.indices) {
        val dx = xs[i] - mx; val dy = ys[i] - my
        sxx += dx * dx; syy += dy * dy; sxy += dx * dy
    }
    if (sxx == 0.0) {
        throw IllegalArgumentException("« regression lineaire de … et … » : tous les x sont identiques (impossible de tracer une droite).")
    }
    val pente = sxy / sxx
    val ordonnee = my - pente * mx
    var r2 = if (syy == 0.0) 1.0 else (sxy * sxy) / (sxx * syy)
    if (r2 > 1.0) r2 = 1.0
    if (r2 < 0.0) r2 = 0.0
    return linkedMapOf(
        "ordonnee" to arrondirStatHumalis(ordonnee),
        "pente" to arrondirStatHumalis(pente),
        "r2" to arrondirStatHumalis(r2),
    )
}

fun testStudentHumalis(u: Any?, v: Any?): Map<String, Any?> {
    val xs = nombresStatHumalis("test de student de … et …", u)
    val ys = nombresStatHumalis("test de student de … et …", v)
    if (xs.size < 2 || ys.size < 2) {
        throw IllegalArgumentException("« test de student de … et … » se calcule sur deux listes d'au moins deux nombres ; ici #{xs.size} et #{ys.size}.")
    }
    val mx = xs.sum() / xs.size
    val my = ys.sum() / ys.size
    var ssa = 0.0; var ssb = 0.0
    for (x in xs) { val d = x - mx; ssa += d * d }
    for (y in ys) { val d = y - my; ssb += d * d }
    // Une liste constante a une variance nulle, même si sa moyenne s'arrondit (0,1 + 0,1 + 0,1 divisé par 3).
    if (xs.all { it == xs[0] }) ssa = 0.0
    if (ys.all { it == ys[0] }) ssb = 0.0
    // Test de Welch : chaque liste garde sa propre variance ; degrés de liberté de Welch-Satterthwaite.
    val da = (xs.size - 1).toDouble()
    val db = (ys.size - 1).toDouble()
    val va = ssa / da / xs.size
    val vb = ssb / db / ys.size
    val s2 = va + vb
    if (s2 == 0.0) {
        throw IllegalArgumentException("« test de student de … et … » : les deux listes sont constantes (variance nulle).")
    }
    val df = 1.0 / ((va / s2) * (va / s2) / da + (vb / s2) * (vb / s2) / db)
    val t = (mx - my) / Math.sqrt(s2)
    val x = df / (df + t * t)
    var p = betaIncStatHumalis(df / 2.0, 0.5, x)
    if (p > 1.0) p = 1.0
    if (p < 0.0) p = 0.0
    return linkedMapOf(
        "p" to arrondirStatHumalis(p),
        "t" to arrondirStatHumalis(t),
    )
}
`;
