/**
 * Transformée de Fourier pour la cible Apple (Swift 6 + Accelerate vDSP).
 * Utilise vDSP_fft_zopD (Accelerate) pour les puissances de 2 >= 8, et Bluestein O(N log N) sinon.
 * Fonctions en colonne 0 pour la génération automatique des variantes `...Essai` via `variantesQuiLevent`.
 */
import { sansArret, variantesQuiLevent } from './bibliotheque.js';

const FOURIER_SWIFT_BASE = String.raw`// Produit par Humalis : transformée de Fourier, avec Accelerate (vDSP) sur Apple.
import Foundation
#if canImport(Accelerate)
import Accelerate
#endif

// ─── Transformée de Fourier ───

private func fftRadix2Humalis(_ re: inout [Double], _ im: inout [Double], _ n: Int, _ inverse: Bool) {
    #if canImport(Accelerate)
    if n >= 8 && (n & (n - 1)) == 0 {
        let log2n = vDSP_Length(Int(Foundation.log2(Double(n)).rounded()))
        if let setup = vDSP_create_fftsetupD(log2n, FFTRadix(kFFTRadix2)) {
            defer { vDSP_destroy_fftsetupD(setup) }
            var inRe = re
            var inIm = im
            var outRe = [Double](repeating: 0, count: n)
            var outIm = [Double](repeating: 0, count: n)
            inRe.withUnsafeMutableBufferPointer { ir in
                inIm.withUnsafeMutableBufferPointer { ii in
                    outRe.withUnsafeMutableBufferPointer { orp in
                        outIm.withUnsafeMutableBufferPointer { oip in
                            var splitIn = DSPDoubleSplitComplex(realp: ir.baseAddress!, imagp: ii.baseAddress!)
                            var splitOut = DSPDoubleSplitComplex(realp: orp.baseAddress!, imagp: oip.baseAddress!)
                            let dir = FFTDirection(inverse ? kFFTDirection_Inverse : kFFTDirection_Forward)
                            vDSP_fft_zopD(setup, &splitIn, 1, &splitOut, 1, log2n, dir)
                        }
                    }
                }
            }
            re = outRe
            im = outIm
            return
        }
    }
    #endif
    var j = 0
    for i in 1..<n {
        var bit = n >> 1
        while (j & bit) != 0 {
            j ^= bit
            bit >>= 1
        }
        j ^= bit
        if i < j {
            re.swapAt(i, j)
            im.swapAt(i, j)
        }
    }
    let signe = inverse ? 1.0 : -1.0
    var len = 2
    while len <= n {
        let ang = (signe * 2.0 * Double.pi) / Double(len)
        let wlenRe = cosinusExactHumalis(ang)
        let wlenIm = sinusExactHumalis(ang)
        let demi = len >> 1
        var i = 0
        while i < n {
            var wRe = 1.0
            var wIm = 0.0
            for k in 0..<demi {
                let i1 = i + k
                let i2 = i1 + demi
                let uRe = re[i1]
                let uIm = im[i1]
                let vRe = re[i2] * wRe - im[i2] * wIm
                let vIm = re[i2] * wIm + im[i2] * wRe
                re[i1] = uRe + vRe
                im[i1] = uIm + vIm
                re[i2] = uRe - vRe
                im[i2] = uIm - vIm
                let nwRe = wRe * wlenRe - wIm * wlenIm
                wIm = wRe * wlenIm + wIm * wlenRe
                wRe = nwRe
            }
            i += len
        }
        len <<= 1
    }
}

private func fftComplexeHumalis(_ re: inout [Double], _ im: inout [Double], _ n: Int, _ inverse: Bool) {
    if n <= 1 { return }
    if (n & (n - 1)) == 0 {
        fftRadix2Humalis(&re, &im, n, inverse)
        return
    }
    var m = 1
    while m < 2 * n - 1 { m <<= 1 }
    let signe = inverse ? 1.0 : -1.0
    var cosT = [Double](repeating: 0, count: n)
    var sinT = [Double](repeating: 0, count: n)
    let deuxN = UInt64(n) * 2
    for k in 0..<n {
        let k2 = (UInt64(k) * UInt64(k)) % deuxN
        let ang = (signe * Double.pi * Double(k2)) / Double(n)
        cosT[k] = cosinusExactHumalis(ang)
        sinT[k] = sinusExactHumalis(ang)
    }
    var aRe = [Double](repeating: 0, count: m)
    var aIm = [Double](repeating: 0, count: m)
    var bRe = [Double](repeating: 0, count: m)
    var bIm = [Double](repeating: 0, count: m)
    for k in 0..<n {
        aRe[k] = re[k] * cosT[k] - im[k] * sinT[k]
        aIm[k] = re[k] * sinT[k] + im[k] * cosT[k]
    }
    bRe[0] = cosT[0]
    bIm[0] = -sinT[0]
    for k in 1..<n {
        bRe[k] = cosT[k]
        bIm[k] = -sinT[k]
        bRe[m - k] = cosT[k]
        bIm[m - k] = -sinT[k]
    }
    fftRadix2Humalis(&aRe, &aIm, m, false)
    fftRadix2Humalis(&bRe, &bIm, m, false)
    for k in 0..<m {
        let nr = aRe[k] * bRe[k] - aIm[k] * bIm[k]
        let ni = aRe[k] * bIm[k] + aIm[k] * bRe[k]
        aRe[k] = nr
        aIm[k] = ni
    }
    fftRadix2Humalis(&aRe, &aIm, m, true)
    let invM = 1.0 / Double(m)
    for k in 0..<n {
        let cr = aRe[k] * invM
        let ci = aIm[k] * invM
        re[k] = cr * cosT[k] - ci * sinT[k]
        im[k] = cr * sinT[k] + ci * cosT[k]
    }
}

func transformeeFourierHumalis(_ liste: [Double]) -> [(amplitude: Double, imaginaire: Double, phase: Double, reelle: Double)] {
    guard !liste.isEmpty else { fatalError("« transformee de fourier de » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.") }
    let n = liste.count
    var re = liste
    var im = [Double](repeating: 0, count: n)
    fftComplexeHumalis(&re, &im, n, false)
    var maxAmp = 0.0
    for i in 0..<n {
        let a = Foundation.hypot(re[i], im[i])
        if a > maxAmp { maxAmp = a }
    }
    let seuil = maxAmp * 1e-12
    var res: [(amplitude: Double, imaginaire: Double, phase: Double, reelle: Double)] = []
    res.reserveCapacity(n)
    for i in 0..<n {
        var r = abs(re[i]) <= seuil ? 0.0 : re[i]
        var g = abs(im[i]) <= seuil ? 0.0 : im[i]
        var amp = Foundation.hypot(r, g)
        if amp <= seuil { r = 0; g = 0; amp = 0 }
        let ph = (r == 0 && g == 0) ? 0.0 : atan2ExactHumalis(g, r)
        res.append((amplitude: arrondirStatHumalis(amp), imaginaire: arrondirStatHumalis(g), phase: arrondirStatHumalis(ph), reelle: arrondirStatHumalis(r)))
    }
    return res
}

func spectreHumalis(_ liste: [Double]) -> [Double] {
    guard !liste.isEmpty else { fatalError("« spectre de » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.") }
    let n = liste.count
    var re = liste
    var im = [Double](repeating: 0, count: n)
    fftComplexeHumalis(&re, &im, n, false)
    var maxAmp = 0.0
    var amps = [Double](repeating: 0, count: n)
    for i in 0..<n {
        let a = Foundation.hypot(re[i], im[i])
        amps[i] = a
        if a > maxAmp { maxAmp = a }
    }
    let seuil = maxAmp * 1e-12
    for i in 0..<n {
        amps[i] = amps[i] <= seuil ? 0.0 : arrondirStatHumalis(amps[i])
    }
    return amps
}

func transformeeInverseFourierHumalis(_ points: [(reelle: Double, imaginaire: Double)]) -> [Double] {
    guard !points.isEmpty else { fatalError("« transformee inverse de fourier de » attend une liste non vide de points (avec reelle et imaginaire) ; celle-ci est vide.") }
    let n = points.count
    var re = points.map { $0.reelle }
    var im = points.map { $0.imaginaire }
    fftComplexeHumalis(&re, &im, n, true)
    var maxVal = 0.0
    for i in 0..<n {
        re[i] /= Double(n)
        let a = abs(re[i])
        if a > maxVal { maxVal = a }
    }
    let seuil = maxVal * 1e-12
    return re.map { abs($0) <= seuil ? 0.0 : arrondirStatHumalis($0) }
}
`;

export const FOURIER_SWIFT = sansArret(FOURIER_SWIFT_BASE) + variantesQuiLevent(FOURIER_SWIFT_BASE);
