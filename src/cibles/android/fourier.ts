/**
 * Transformée de Fourier (Z2.5) pour la cible Android (Kotlin / Valeurs.kt).
 * Algorithme Cooley-Tukey radix-2 + Bluestein O(N log N) pour toutes tailles N >= 1.
 */
export const FOURIER_KT = String.raw`
// ─── Transformée de Fourier (Z2.5) ────────────────────────────────────────

private fun fftRadix2Humalis(re: DoubleArray, im: DoubleArray, n: Int, inverse: Boolean) {
    var j = 0
    for (i in 1 until n) {
        var bit = n shr 1
        while ((j and bit) != 0) {
            j = j xor bit
            bit = bit shr 1
        }
        j = j xor bit
        if (i < j) {
            val tr = re[i]; re[i] = re[j]; re[j] = tr
            val ti = im[i]; im[i] = im[j]; im[j] = ti
        }
    }
    val signe = if (inverse) 1.0 else -1.0
    var len = 2
    while (len <= n) {
        val ang = (signe * 2.0 * Math.PI) / len
        val wlenRe = cosinusExactHumalis(ang)
        val wlenIm = sinusExactHumalis(ang)
        val demi = len shr 1
        var i = 0
        while (i < n) {
            var wRe = 1.0
            var wIm = 0.0
            for (k in 0 until demi) {
                val i1 = i + k
                val i2 = i1 + demi
                val uRe = re[i1]
                val uIm = im[i1]
                val vRe = re[i2] * wRe - im[i2] * wIm
                val vIm = re[i2] * wIm + im[i2] * wRe
                re[i1] = uRe + vRe
                im[i1] = uIm + vIm
                re[i2] = uRe - vRe
                im[i2] = uIm - vIm
                val nwRe = wRe * wlenRe - wIm * wlenIm
                wIm = wRe * wlenIm + wIm * wlenRe
                wRe = nwRe
            }
            i += len
        }
        len = len shl 1
    }
}

private fun fftComplexeHumalis(re: DoubleArray, im: DoubleArray, n: Int, inverse: Boolean) {
    if (n <= 1) return
    if ((n and (n - 1)) == 0) {
        fftRadix2Humalis(re, im, n, inverse)
        return
    }
    var m = 1
    while (m < 2 * n - 1) m = m shl 1
    val signe = if (inverse) 1.0 else -1.0
    val cosT = DoubleArray(n)
    val sinT = DoubleArray(n)
    val deuxN = n.toLong() * 2L
    for (k in 0 until n) {
        val k2 = (k.toLong() * k.toLong()) % deuxN
        val ang = (signe * Math.PI * k2.toDouble()) / n.toDouble()
        cosT[k] = cosinusExactHumalis(ang)
        sinT[k] = sinusExactHumalis(ang)
    }
    val aRe = DoubleArray(m)
    val aIm = DoubleArray(m)
    val bRe = DoubleArray(m)
    val bIm = DoubleArray(m)
    for (k in 0 until n) {
        aRe[k] = re[k] * cosT[k] - im[k] * sinT[k]
        aIm[k] = re[k] * sinT[k] + im[k] * cosT[k]
    }
    bRe[0] = cosT[0]
    bIm[0] = -sinT[0]
    for (k in 1 until n) {
        bRe[k] = cosT[k]
        bIm[k] = -sinT[k]
        bRe[m - k] = cosT[k]
        bIm[m - k] = -sinT[k]
    }
    fftRadix2Humalis(aRe, aIm, m, false)
    fftRadix2Humalis(bRe, bIm, m, false)
    for (k in 0 until m) {
        val nr = aRe[k] * bRe[k] - aIm[k] * bIm[k]
        val ni = aRe[k] * bIm[k] + aIm[k] * bRe[k]
        aRe[k] = nr
        aIm[k] = ni
    }
    fftRadix2Humalis(aRe, aIm, m, true)
    val invM = 1.0 / m.toDouble()
    for (k in 0 until n) {
        val cr = aRe[k] * invM
        val ci = aIm[k] * invM
        re[k] = cr * cosT[k] - ci * sinT[k]
        im[k] = cr * sinT[k] + ci * cosT[k]
    }
}

fun transformeeFourierHumalis(l: Any?): List<Map<String, Any?>> {
    val xs = nombresLusHumalis("transformee de fourier de", l)
    val n = xs.size
    val re = DoubleArray(n) { xs[it] }
    val im = DoubleArray(n)
    fftComplexeHumalis(re, im, n, false)
    var maxAmp = 0.0
    for (i in 0 until n) {
        val a = Math.hypot(re[i], im[i])
        if (a > maxAmp) maxAmp = a
    }
    val seuil = maxAmp * 1e-12
    return List(n) { i ->
        var r = if (Math.abs(re[i]) <= seuil) 0.0 else re[i]
        var g = if (Math.abs(im[i]) <= seuil) 0.0 else im[i]
        var amp = Math.hypot(r, g)
        if (amp <= seuil) { r = 0.0; g = 0.0; amp = 0.0 }
        val ph = if (r == 0.0 && g == 0.0) 0.0 else atan2ExactHumalis(g, r)
        linkedMapOf<String, Any?>(
            "amplitude" to arrondirStatHumalis(amp),
            "imaginaire" to arrondirStatHumalis(g),
            "phase" to arrondirStatHumalis(ph),
            "reelle" to arrondirStatHumalis(r),
        )
    }
}

fun spectreHumalis(l: Any?): List<Double> {
    val xs = nombresLusHumalis("spectre de", l)
    val n = xs.size
    val re = DoubleArray(n) { xs[it] }
    val im = DoubleArray(n)
    fftComplexeHumalis(re, im, n, false)
    var maxAmp = 0.0
    val amps = DoubleArray(n)
    for (i in 0 until n) {
        val a = Math.hypot(re[i], im[i])
        amps[i] = a
        if (a > maxAmp) maxAmp = a
    }
    val seuil = maxAmp * 1e-12
    return List(n) { i -> if (amps[i] <= seuil) 0.0 else arrondirStatHumalis(amps[i]) }
}

fun transformeeInverseFourierHumalis(l: Any?): List<Double> {
    val pts = collectionLueHumalis("transformee inverse de fourier de", l)
    val n = pts.size
    if (n == 0) {
        throw IllegalArgumentException("« transformee inverse de fourier de » attend une liste non vide de points (avec reelle et imaginaire) ; celle-ci est vide.")
    }
    val re = DoubleArray(n)
    val im = DoubleArray(n)
    for (i in 0 until n) {
        val pt = pts[i]
        if (pt !is Map<*, *> || !pt.containsKey("reelle") || !pt.containsKey("imaginaire")) {
            throw IllegalArgumentException("« transformee inverse de fourier de » attend une liste de points avec « reelle » et « imaginaire ».")
        }
        re[i] = nombre(pt["reelle"])
        im[i] = nombre(pt["imaginaire"])
    }
    fftComplexeHumalis(re, im, n, true)
    var maxVal = 0.0
    for (i in 0 until n) {
        re[i] /= n.toDouble()
        val a = Math.abs(re[i])
        if (a > maxVal) maxVal = a
    }
    val seuil = maxVal * 1e-12
    return List(n) { i -> if (Math.abs(re[i]) <= seuil) 0.0 else arrondirStatHumalis(re[i]) }
}
`;
