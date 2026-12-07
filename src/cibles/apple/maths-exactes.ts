/**
 * Les 10 fonctions mathématiques arrondies exactement en Swift 6 (cible Apple).
 * Portage fidèle de `src/cibles/commun/maths-exactes.ts`, sans FMA, thread-safe (Sendable),
 * avec tables importées directement de `src/cibles/commun/maths-exactes-tables.ts`.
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
} from '../commun/maths-exactes-tables.js';

export const MATHS_EXACTES_SWIFT = `
/*
 * Fonctions mathématiques arrondies exactement (sinus, cosinus, tangente, arc sinus, arc cosinus,
 * arc tangente, atan2, exponentielle, logarithme, puissance) : valeur mathématique exacte arrondie
 * au plus près en Double IEEE 754 (à égalité vers le pair).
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
enum MathsExactesHumalis {
    private static let base: UInt64 = 16_777_216
    private static let mask: UInt64 = 0xFF_FFFF
    private static let bitsConstantes: Int = ${BITS_CONSTANTES}

    private static let u1: [Double] = lireTable("${SC_U1}")
    private static let u2: [Double] = lireTable("${SC_U2}")
    private static let t0: [Double] = lireTable("${EXP_T0}")
    private static let t1: [Double] = lireTable("${EXP_T1}")
    private static let inverse: [Double] = lireTable("${LOG_INVERSE}")
    private static let logInv: [Double] = lireTable("${LOG_LOG_INV}")
    private static let atanA: [Double] = lireTable("${ATAN_A}")
    private static let atanC: [Double] = lireTable("${ATAN_C}")
    private static let asinCC: [Double] = lireTable("${ASIN_CC}")
    private static let piGrand: [UInt32] = gHexa("${PI_BITS}")
    private static let ln2Grand: [UInt32] = gHexa("${LN2_BITS}")

    private static func lireTable(_ b64: String) -> [Double] {
        let data = Data(base64Encoded: b64)!
        let n = data.count / 8
        var out = [Double](repeating: 0, count: n)
        data.withUnsafeBytes { raw in
            for i in 0..<n {
                var u: UInt64 = 0
                let off = 8 * i
                for j in 0..<8 { u |= UInt64(raw[off + j]) << UInt64(8 * j) }
                out[i] = Double(bitPattern: u)
            }
        }
        return out
    }

    private static func gHexa(_ h: String) -> [UInt32] {
        let octets = Array(h.utf8)
        var r: [UInt32] = []
        r.reserveCapacity((octets.count + 5) / 6)
        var fin = octets.count
        while fin > 0 {
            let deb = Swift.max(0, fin - 6)
            var v: UInt32 = 0
            for k in deb..<fin {
                let c = octets[k]
                let d: UInt32 = c <= 57 ? UInt32(c - 48) : (c <= 70 ? UInt32(c - 55) : UInt32(c - 87))
                v = (v << 4) | d
            }
            r.append(v)
            fin = deb
        }
        while let last = r.last, last == 0 { r.removeLast() }
        return r
    }

    // ─── Opérations IEEE 754 et double-double ────────────────────────────

    @inline(__always)
    private static func deuxPuissance(_ n: Int) -> Double {
        if n < -1022 { return deuxPuissance(n + 64) * 0x1p-64 }
        return Double(bitPattern: UInt64(n + 1023) << 52)
    }

    @inline(__always)
    private static func fois2(_ x: Double, _ n: Int) -> Double {
        if n > 1023 { return x * 0x1p+1023 * deuxPuissance(n - 1023) }
        if n < -1022 { return x * 0x1p-1022 * deuxPuissance(n + 1022) }
        return x * deuxPuissance(n)
    }

    @inline(__always)
    private static func exposant(_ x: Double) -> Int {
        let e = Int((x.bitPattern >> 52) & 0x7ff)
        if e != 0 { return e - 1023 }
        return exposant(x * 0x1p+64) - 64
    }

    @inline(__always)
    private static func decomposer(_ x: Double) -> (UInt64, Int) {
        let ax = Swift.abs(x)
        let e = Swift.max(exposant(ax) - 52, -1074)
        return (UInt64(fois2(ax, -e)), e)
    }

    @inline(__always)
    private static func arrondiPair(_ v: Double) -> Double {
        let m = 0x1.8p+52
        return (v + m) - m
    }

    @inline(__always)
    private static func resteProduit(_ a: Double, _ b: Double, _ p: Double) -> Double {
        let scinde = 134_217_729.0
        var t = scinde * a
        let ah = t - (t - a)
        let al = a - ah
        t = scinde * b
        let bh = t - (t - b)
        let bl = b - bh
        return ((ah * bh - p) + ah * bl + al * bh) + al * bl
    }

    @inline(__always)
    private static func sommeRapide(_ a: Double, _ b: Double) -> (Double, Double) {
        let s = a + b
        return (s, b - (s - a))
    }

    @inline(__always)
    private static func sommeExacte(_ a: Double, _ b: Double) -> (Double, Double) {
        let s = a + b
        let bb = s - a
        return (s, (a - (s - bb)) + (b - bb))
    }

    @inline(__always)
    private static func sommeDD(_ xh: Double, _ xl: Double, _ yh: Double, _ yl: Double) -> (Double, Double) {
        let (s, e) = sommeRapide(xh, yh)
        return (s, (xl + yl) + e)
    }

    @inline(__always)
    private static func produitDD(_ xh: Double, _ xl: Double, _ ch: Double, _ cl: Double) -> (Double, Double) {
        let p = xh * ch
        return (p, (xh * cl + xl * ch) + resteProduit(xh, ch, p))
    }

    @inline(__always)
    private static func produitDDRenorme(_ xh: Double, _ xl: Double, _ ch: Double, _ cl: Double) -> (Double, Double) {
        let ahlh = ch * xl
        let alhh = cl * xh
        let ahhh = ch * xh
        let ahhl = resteProduit(ch, xh, ahhh) + alhh + ahlh
        return sommeRapide(ahhh, ahhl)
    }

    @inline(__always)
    private static func sommeDDAtan(_ xh: Double, _ xl: Double, _ ch: Double, _ cl: Double) -> (Double, Double) {
        let s = xh + ch
        let d = s - xh
        return (s, ((ch - d) + (xh + (d - s))) + (xl + cl))
    }

    @inline(__always)
    private static func quotientDD(_ ah: Double, _ al: Double, _ bh: Double, _ bl: Double) -> (Double, Double) {
        let q = ah / bh
        let p = q * bh
        let reste = ((ah - p) - resteProduit(q, bh, p) + al) - q * bl
        return (q, reste / bh)
    }

    @inline(__always)
    private static func racineDD(_ h: Double, _ l: Double) -> (Double, Double) {
        let r = h.squareRoot()
        let p = r * r
        return (r, (((h - p) - resteProduit(r, r, p)) + l) * (0.5 / r))
    }

    @inline(__always)
    private static func arrondiTeste(_ h: Double, _ l: Double, _ eps: Double) -> Double {
        let lb = h + (l - eps)
        let ub = h + (l + eps)
        return lb == ub ? lb : .nan
    }

    // ─── Constantes des chemins rapide et précis ─────────────────────────

    private static let invPi = 0x1.45f306dc9c883p+12
    private static let piH = -0x1.921fb54442d18p-13
    private static let piL = -0x1.1a62633145c07p-67
    private static let piL2 = 0x1.f1976b7ed8fbcp-123
    private static let sinC3 = 0x1.55555553068fp-3
    private static let cosC4 = 0x1.55555553bfd3p-5
    private static let epsSin = 0x1.dep-64
    private static let epsPrecis = 0x1p-97

    private static let expS = 0x1.71547652b82fep+12
    private static let expL2H = 0x1.62e42ffp-13
    private static let expL2L = 0x1.718432a1b0e26p-47
    private static let expL2LL = 0x1.9ff0342542fc3p-102
    private static let expC2 = 0x1.55555557e54ffp-3
    private static let expC3 = 0x1.55555553a12f4p-5
    private static let expEps = 0x1.27p-62
    private static let expMax = 0x1.62e42fefa39fp+9
    private static let expMin = 0x1.74910d52d3052p+9
    private static let expSous = -0x1.6232bdd7abcd2p+9

    private static let logP: [Double] = [0x1p+0, -0x1.ffffffffffffap-2, 0x1.555555554f4d8p-2, -0x1.0000000537df6p-2, 0x1.999a14758b084p-3, -0x1.55362255e0f63p-3]
    private static let log2H = 0x1.62e42fefa38p-1
    private static let log2L = 0x1.ef35793c7673p-45
    private static let log2LL = 0x1.f97b57a079a19p-103
    private static let logRacine2: UInt64 = 6_369_051_672_525_773
    private static let logErr = 0x1.b8p-69
    private static let logTiny: [Double] = [-0x1p-1, 0x1.5555555555555p-2, -0x1.fffffffff7999p-3, 0x1.9999999a0bbcfp-3, -0x1.5555b5558ae3p-3, 0x1.24915abb06a9p-3]
    private static let logTinyEps = 0x1.d1p-61
    private static let logQ: [Double] = [0x1.999999999999ap-3, -0x1.5555555555555p-3, 0x1.2492492492492p-3, -0x1.0000000000000p-3, 0x1.c71c71c71c71cp-4, -0x1.999999999999ap-4, 0x1.745d1745d1746p-4]

    private static let atanCh: [Double] = [0x1p+0, -0x1.555555555552bp-2, 0x1.9999999069c2p-3, -0x1.248d2c8444ac6p-3]
    private static let atanCh2: [Double] = [-0x1.5555555555555p-2, 0x1.99999999998c1p-3, -0x1.249249176aecp-3, 0x1.c711fd121ae8p-4]
    private static let atanPetit = 0x1.b21c475e6362ap-8
    private static let atanGrand = 0x1.2ded8e34a9035p+7
    private static let atanEnorme = 0x1.d02967c31cdb5p+53
    private static let atanPi256H = 0x1.921fb54442dp-7
    private static let atanPi256L = 0x1.8469898cc517p-55
    private static let atanE = 0x4.8p-52
    private static let atanEpsP = 0x1.6p-50
    private static let atanEpsM = 0x1.6p-51
    private static let atanRCh: [(Double, Double)] = [
        (-0x1.5555555555555p-2, -0x1.5555555555555p-56),
        (0x1.999999999999ap-3, -0x1.999999999bcb8p-57),
        (-0x1.2492492492492p-3, -0x1.249242093c016p-57),
    ]
    private static let atanRCl: [Double] = [0x1.c71c71c71c71cp-4, -0x1.745d1745d1265p-4, 0x1.3b13b115bcbc4p-4, -0x1.1107c41ad3253p-4]
    private static let atanRPi256: (Double, Double, Double) = (0x1.921fb54442dp-7, 0x1.8469898cc518p-55, -0x1.fc8f8cbb5bf8p-104)

    private static let grandPiH = 0x1.921fb54442d18p+1
    private static let grandPiL = 0x1.1a62633145c07p-53
    private static let grandPiL2 = -0x1.f1976b7ed8fbcp-109
    private static let demiPiH = 0x1.921fb54442d18p+0
    private static let demiPiL = 0x1.1a62633145c07p-54
    private static let demiPiL2 = -0x1.f1976b7ed8fbcp-110

    private static let asinEpsGrand = 0x1.99p-52
    private static let asinEpsPetit = 0x1.77p-52
    private static let asinToutPetit = 0x1.7137449123ef6p-26
    private static let acosEpsGrand = 0x1.8cp-52
    private static let acosEpsPetit = 0x1.81p-52
    private static let acosEps1 = 0x1.34p-79
    private static let acosC = -0x1.5555555555555p-3
    private static let acosRien = 0x1.cb3b3869747f4p-55

    private static let expaCh: [(Double, Double)] = [
        (0x1p+0, 0x0p+0),
        (0x1p-1, 0x1.712f72ecec2cfp-99),
        (0x1.5555555555555p-3, 0x1.5555555554d07p-57),
        (0x1.5555555555555p-5, 0x1.55194d28275dap-59),
        (0x1.1111111111111p-7, 0x1.12faa0e1c0f7bp-63),
        (0x1.6c16c16da6973p-10, -0x1.4ba45ab25d2a3p-64),
        (0x1.a01a019eb7f31p-13, -0x1.9091d845ecd36p-67),
    ]

    // ─── Chemin lent : grands entiers en membres de 24 bits ──────────────

    private static func gNormaliser(_ a: inout [UInt32]) -> [UInt32] {
        while let last = a.last, last == 0 { a.removeLast() }
        return a
    }

    private static func gDepuis(_ n: UInt64) -> [UInt32] {
        var v = n
        var r: [UInt32] = []
        while v > 0 {
            r.append(UInt32(v & mask))
            v >>= 24
        }
        return r
    }

    private static func gNombre(_ a: [UInt32]) -> UInt64 {
        var v: UInt64 = 0
        for i in stride(from: a.count - 1, through: 0, by: -1) { v = (v << 24) | UInt64(a[i]) }
        return v
    }

    private static func gLongueur(_ a: [UInt32]) -> Int {
        guard let last = a.last else { return 0 }
        return (a.count - 1) * 24 + (32 - last.leadingZeroBitCount)
    }

    private static func gComparer(_ a: [UInt32], _ b: [UInt32]) -> Int {
        if a.count != b.count { return a.count < b.count ? -1 : 1 }
        for i in stride(from: a.count - 1, through: 0, by: -1) {
            if a[i] != b[i] { return a[i] < b[i] ? -1 : 1 }
        }
        return 0
    }

    private static func gAjouter(_ a: [UInt32], _ b: [UInt32]) -> [UInt32] {
        let n = Swift.max(a.count, b.count)
        if n == 0 { return [] }
        var r = [UInt32](repeating: 0, count: n)
        var ret: UInt32 = 0
        for i in 0..<n {
            var t = (i < a.count ? a[i] : 0) + (i < b.count ? b[i] : 0) + ret
            ret = t >= 16_777_216 ? 1 : 0
            if ret != 0 { t -= 16_777_216 }
            r[i] = t
        }
        if ret != 0 { r.append(1) }
        return r
    }

    private static func gSoustraire(_ a: [UInt32], _ b: [UInt32]) -> [UInt32] {
        if a.isEmpty { return [] }
        var r = [UInt32](repeating: 0, count: a.count)
        var emp: Int32 = 0
        for i in 0..<a.count {
            var t = Int32(a[i]) - Int32(i < b.count ? b[i] : 0) - emp
            emp = t < 0 ? 1 : 0
            if emp != 0 { t += 16_777_216 }
            r[i] = UInt32(t)
        }
        return gNormaliser(&r)
    }

    private static func gEcart(_ a: [UInt32], _ b: [UInt32]) -> ([UInt32], Bool) {
        gComparer(a, b) >= 0 ? (gSoustraire(a, b), false) : (gSoustraire(b, a), true)
    }

    private static func gGauche(_ a: [UInt32], _ n: Int) -> [UInt32] {
        if a.isEmpty { return [] }
        let m = n / 24
        let b = n - m * 24
        var r = [UInt32](repeating: 0, count: m + a.count + 1)
        if b == 0 {
            for i in 0..<a.count { r[m + i] = a[i] }
            return gNormaliser(&r)
        }
        var ret: UInt64 = 0
        for i in 0..<a.count {
            let t = (UInt64(a[i]) << UInt64(b)) | ret
            r[m + i] = UInt32(t & mask)
            ret = t >> 24
        }
        r[m + a.count] = UInt32(ret)
        return gNormaliser(&r)
    }

    private static func gDroite(_ a: [UInt32], _ n: Int) -> [UInt32] {
        let m = n / 24
        if m >= a.count { return [] }
        let b = n - m * 24
        let rn = a.count - m
        var r = [UInt32](repeating: 0, count: rn)
        if b == 0 {
            for i in 0..<rn { r[i] = a[m + i] }
            return gNormaliser(&r)
        }
        let q = 24 - b
        let msk: UInt32 = (UInt32(1) << UInt32(b)) - 1
        for i in 0..<rn {
            let lo = a[m + i] >> UInt32(b)
            let hi = (m + i + 1 < a.count) ? ((a[m + i + 1] & msk) << UInt32(q)) : 0
            r[i] = lo | hi
        }
        return gNormaliser(&r)
    }

    private static func gMultiplier(_ a: [UInt32], _ b: [UInt32]) -> [UInt32] {
        if a.isEmpty || b.isEmpty { return [] }
        var r = [UInt32](repeating: 0, count: a.count + b.count)
        for i in 0..<a.count {
            let ai = UInt64(a[i])
            if ai == 0 { continue }
            var ret: UInt64 = 0
            for j in 0..<b.count {
                let t = UInt64(r[i + j]) + ai * UInt64(b[j]) + ret
                r[i + j] = UInt32(t & mask)
                ret = t >> 24
            }
            r[i + b.count] = UInt32(ret)
        }
        return gNormaliser(&r)
    }

    private static func gFoisPetit(_ a: [UInt32], _ k: UInt32) -> [UInt32] {
        if a.isEmpty || k == 0 { return [] }
        var r = [UInt32](repeating: 0, count: a.count + 1)
        var ret: UInt64 = 0
        let ku = UInt64(k)
        for i in 0..<a.count {
            let t = UInt64(a[i]) * ku + ret
            r[i] = UInt32(t & mask)
            ret = t >> 24
        }
        r[a.count] = UInt32(ret)
        return gNormaliser(&r)
    }

    private static func gDiviserPetit(_ a: [UInt32], _ k: UInt32) -> [UInt32] {
        if a.isEmpty { return [] }
        var r = [UInt32](repeating: 0, count: a.count)
        var reste: UInt64 = 0
        let ku = UInt64(k)
        for i in stride(from: a.count - 1, through: 0, by: -1) {
            let t = (reste << 24) | UInt64(a[i])
            let q = t / ku
            r[i] = UInt32(q)
            reste = t - q * ku
        }
        return gNormaliser(&r)
    }

    private static func gDiviser(_ a: [UInt32], _ b: [UInt32]) -> [UInt32] {
        if gComparer(a, b) < 0 { return [] }
        if b.count == 1 { return gDiviserPetit(a, b[0]) }
        let s = 24 - (gLongueur(b) - (b.count - 1) * 24)
        let v = gGauche(b, s)
        var u = gGauche(a, s)
        let n = v.count
        while u.count < a.count + 1 { u.append(0) }
        let m = u.count - n - 1
        var q = [UInt32](repeating: 0, count: m + 1)
        let vh = UInt64(v[n - 1])
        let vn = UInt64(v[n - 2])
        for j in stride(from: m, through: 0, by: -1) {
            let num = (UInt64(u[j + n]) << 24) | UInt64(u[j + n - 1])
            var qc = num / vh
            var rc = num - qc * vh
            while qc >= base || qc * vn > (rc << 24) + UInt64(u[j + n - 2]) {
                qc -= 1
                rc += vh
                if rc >= base { break }
            }
            var emp: Int32 = 0
            var ret: UInt64 = 0
            for i in 0..<n {
                let p = qc * UInt64(v[i]) + ret
                ret = p >> 24
                var t = Int32(u[i + j]) - Int32(p & mask) - emp
                emp = t < 0 ? 1 : 0
                if emp != 0 { t += 16_777_216 }
                u[i + j] = UInt32(t)
            }
            let t = Int32(u[j + n]) - Int32(ret) - emp
            if t < 0 {
                u[j + n] = UInt32(t + 16_777_216)
                qc -= 1
                var r2: UInt32 = 0
                for i in 0..<n {
                    var w = u[i + j] + v[i] + r2
                    r2 = w >= 16_777_216 ? 1 : 0
                    if r2 != 0 { w -= 16_777_216 }
                    u[i + j] = w
                }
                u[j + n] = (u[j + n] + r2) & 0xFF_FFFF
            } else {
                u[j + n] = UInt32(t)
            }
            q[j] = UInt32(qc)
        }
        return gNormaliser(&q)
    }

    private static func gRacine(_ a: [UInt32]) -> [UInt32] {
        let L = gLongueur(a)
        if L == 0 { return [] }
        let d = L > 52 ? 2 * ((L - 52) / 2) : 0
        let haut = gNombre(gDroite(a, d))
        var x = gGauche(gDepuis(UInt64(Double(haut).squareRoot().rounded(.down)) + 2), d / 2)
        while true {
            let y = gDroite(gAjouter(x, gDiviser(a, x)), 1)
            if gComparer(y, x) >= 0 { return x }
            x = y
        }
    }

    private static func gBit(_ a: [UInt32], _ i: Int) -> Bool {
        let m = i / 24
        if m >= a.count { return false }
        return ((a[m] >> UInt32(i - m * 24)) & 1) != 0
    }

    private static func gBitsSous(_ a: [UInt32], _ i: Int) -> Bool {
        let m = i / 24
        for k in 0..<Swift.min(m, a.count) { if a[k] != 0 { return true } }
        if m >= a.count { return false }
        let b = i - m * 24
        return (a[m] & ((UInt32(1) << UInt32(b)) - 1)) != 0
    }

    private static func unGrand(_ S: Int) -> [UInt32] { gGauche([1], S) }
    private static func piG(_ S: Int) -> [UInt32] { gDroite(piGrand, bitsConstantes - S) }
    private static func ln2G(_ S: Int) -> [UInt32] { gDroite(ln2Grand, bitsConstantes - S) }
    private static func gMul(_ a: [UInt32], _ b: [UInt32], _ S: Int) -> [UInt32] { gDroite(gMultiplier(a, b), S) }
    private static func gDiv(_ a: [UInt32], _ b: [UInt32], _ S: Int) -> [UInt32] { gDiviser(gGauche(a, S), b) }

    private static func gArrondi(_ N: [UInt32], _ S: Int) -> Double {
        let L = gLongueur(N)
        if L == 0 { return 0 }
        let e2 = L - 1 - S
        if e2 > 1023 { return .infinity }
        var u = Swift.max(e2 - 52, -1074)
        let dec = S + u
        var q: UInt64
        if dec <= 0 { q = gNombre(gGauche(N, -dec)) }
        else {
            q = gNombre(gDroite(N, dec))
            if gBit(N, dec - 1) && (gBitsSous(N, dec - 1) || (q & 1) == 1) { q += 1 }
        }
        if q == 9_007_199_254_740_992 {
            q = 4_503_599_627_370_496
            u += 1
            if u + 52 > 1023 { return .infinity }
        }
        return Double(q) * deuxPuissance(u)
    }

    private static func aEchelle(_ m: UInt64, _ e: Int, _ S: Int) -> [UInt32] {
        let d = e + S
        return d >= 0 ? gGauche(gDepuis(m), d) : gDroite(gDepuis(m), -d)
    }

    private static func gSigne(_ a: [UInt32], _ na: Bool, _ b: [UInt32], _ nb: Bool) -> ([UInt32], Bool) {
        if na == nb { return (gAjouter(a, b), na) }
        let (d, inv) = gEcart(a, b)
        return (d, inv ? nb : na)
    }

    private struct Calcul { let N: [UInt32]; let S: Int; let E: [UInt32]; let negatif: Bool }

    private static func arrondiSur(_ c: Calcul) -> Double {
        if gComparer(c.N, c.E) <= 0 { return .nan }
        let b = gArrondi(gSoustraire(c.N, c.E), c.S)
        let h = gArrondi(gAjouter(c.N, c.E), c.S)
        if b != h { return .nan }
        return c.negatif ? -b : b
    }

    private static func gSinCos(_ R: [UInt32], _ S: Int) -> ([UInt32], [UInt32], UInt32) {
        let R2 = gMul(R, R, S)
        var terme = R
        var s = R
        var n: UInt32 = 0
        var k: UInt32 = 1
        while !terme.isEmpty {
            terme = gDiviserPetit(gMul(terme, R2, S), 2 * k * (2 * k + 1))
            s = (k & 1) == 1 ? gSoustraire(s, terme) : gAjouter(s, terme)
            n += 1; k += 1
        }
        terme = unGrand(S)
        var c = terme
        var n2: UInt32 = 0
        k = 1
        while !terme.isEmpty {
            terme = gDiviserPetit(gMul(terme, R2, S), (2 * k - 1) * (2 * k))
            c = (k & 1) == 1 ? gSoustraire(c, terme) : gAjouter(c, terme)
            n2 += 1; k += 1
        }
        return (s, c, 3 * Swift.max(n, n2) + 6)
    }

    private static func gAtanReduit(_ T0: [UInt32], _ S: Int, _ Et: Double) -> ([UInt32], UInt32) {
        var T = T0
        var E = Et
        let UN = unGrand(S)
        for _ in 0..<3 {
            let r = gRacine(gGauche(gAjouter(UN, gMul(T, T, S)), S))
            T = gDiv(T, gAjouter(UN, r), S)
            E = E * 0.5 + 3.0
        }
        let T2 = gMul(T, T, S)
        var terme = T
        var somme = T
        var n: UInt32 = 0
        var k: UInt32 = 1
        while !terme.isEmpty {
            terme = gMul(terme, T2, S)
            let t = gDiviserPetit(terme, 2 * k + 1)
            somme = (k & 1) == 1 ? gSoustraire(somme, t) : gAjouter(somme, t)
            n += 1; k += 1
        }
        return (gFoisPetit(somme, 8), 8 * (UInt32(E.rounded(.up)) + 2 * n + 4))
    }

    private static func gLog(_ x: Double, _ S: Int) -> ([UInt32], Bool, UInt32) {
        let (m, e) = decomposer(x)
        let L = gLongueur(gDepuis(m))
        var E2 = e + L - 1
        var U = aEchelle(m, -(L - 1), S)
        if gComparer(gMultiplier(U, U), unGrand(2 * S + 1)) > 0 {
            U = gDroite(U, 1)
            E2 += 1
        }
        let UN = unGrand(S)
        let (D, tNeg) = gEcart(U, UN)
        let T = gDiv(D, gAjouter(U, UN), S)
        let T2 = gMul(T, T, S)
        var terme = T
        var somme = T
        var n: UInt32 = 0
        var k: UInt32 = 1
        while !terme.isEmpty {
            terme = gMul(terme, T2, S)
            somme = gAjouter(somme, gDiviserPetit(terme, 2 * k + 1))
            n += 1; k += 1
        }
        let ae2 = UInt32(Swift.abs(E2))
        let (v, neg) = gSigne(gFoisPetit(somme, 2), tNeg, gFoisPetit(ln2G(S), ae2), E2 < 0)
        return (v, neg, 4 * n + 3 * ae2 + 12)
    }

    private static func gExp(_ Z: [UInt32], _ zNeg: Bool, _ T: Int, _ S: Int) -> Calcul {
        let L = gLongueur(Z)
        let d = Swift.max(0, L - 53)
        let zd = fois2(Double(gNombre(gDroite(Z, d))), d - T)
        let k = Int(((zNeg ? -zd : zd) / 0.6931471805599453 + 0.5).rounded(.down))
        let ak = UInt32(Swift.abs(k))
        var (R, rNeg) = gSigne(Z, zNeg, gFoisPetit(ln2G(T), ak), k > 0)
        R = gDroite(R, T - S)
        var terme = unGrand(S)
        var somme = terme
        var n: UInt32 = 0
        var i: UInt32 = 1
        while !terme.isEmpty {
            terme = gDiviserPetit(gMul(terme, R, S), i)
            somme = (rNeg && (i & 1) == 1) ? gSoustraire(somme, terme) : gAjouter(somme, terme)
            n += 1; i += 1
        }
        return Calcul(N: somme, S: S - k, E: gDepuis(UInt64(2 * n + 8)), negatif: false)
    }

    private enum Fonction { case sin, cos, tan, asin, acos, atan, exp, log, atan2, pow }

    private static func calculer(_ f: Fonction, _ x: Double, _ y: Double, _ P: Int) -> Calcul {
        switch f {
        case .exp:
            let S = P + 64, T = S + 24
            let (m, e) = decomposer(x)
            var X = aEchelle(m, e, T)
            if x < 0 { X = gAjouter(X, [1]) }
            return gExp(X, x < 0, T, S)
        case .log:
            let S = P + 128
            let (v, neg, e) = gLog(x, S)
            return Calcul(N: v, S: S, E: gDepuis(UInt64(e)), negatif: neg)
        case .pow:
            let S = P + 64, T = S + 24
            let (my, ey) = decomposer(y)
            let ly = gLongueur(gDepuis(my))
            let SL = Swift.max(T + ey + ly + 16, 96)
            let (Lv, lNeg, _) = gLog(x, SL)
            let d = SL - ey - T
            let Z = gDroite(gMultiplier(gDepuis(my), Lv), d)
            return gExp(Z, lNeg != (y < 0), T, S)
        case .sin, .cos, .tan:
            let (m, e) = decomposer(x)
            let ex = exposant(x)
            let S = P + 128 + Swift.max(0, -ex)
            let W = S + Swift.max(0, ex + 2) + 24
            let P2 = gDroite(piG(W), 1)
            let XW = aEchelle(m, e, W)
            let q = gDiviser(gAjouter(gGauche(XW, 1), P2), gGauche(P2, 1))
            let (Rw, rNeg) = gEcart(XW, gMultiplier(q, P2))
            let R = gDroite(Rw, W - S)
            let (s, c, es) = gSinCos(R, S)
            let E = es + 2
            let quad = (q.first ?? 0) & 3
            let sn: [UInt32]; let sNeg: Bool; let cn: [UInt32]; let cNeg: Bool
            switch quad {
            case 0: sn = s; sNeg = rNeg;  cn = c; cNeg = false
            case 1: sn = c; sNeg = false; cn = s; cNeg = !rNeg
            case 2: sn = s; sNeg = !rNeg; cn = c; cNeg = true
            default: sn = c; sNeg = true; cn = s; cNeg = rNeg
            }
            if f == .sin { return Calcul(N: sn, S: S, E: gDepuis(UInt64(E)), negatif: sNeg != (x < 0)) }
            if f == .cos { return Calcul(N: cn, S: S, E: gDepuis(UInt64(E)), negatif: cNeg) }
            let Eg = gDepuis(UInt64(E))
            if gComparer(cn, Eg) <= 0 { return Calcul(N: [1], S: S, E: [2], negatif: false) }
            let t = gDiv(sn, cn, S)
            let Et = gAjouter(gDiviser(gAjouter(gGauche(Eg, S), gFoisPetit(t, E)), gSoustraire(cn, Eg)), [2])
            return Calcul(N: t, S: S, E: Et, negatif: (sNeg != cNeg) != (x < 0))
        case .atan:
            let (m, e) = decomposer(x)
            let ex = exposant(x)
            if ex < 0 {
                let S = P + 64 + Swift.max(0, -ex)
                let (v, re) = gAtanReduit(aEchelle(m, e, S), S, 0)
                return Calcul(N: v, S: S, E: gDepuis(UInt64(re)), negatif: x < 0)
            }
            let S = P + 64
            let (v, re) = gAtanReduit(gDiviser(unGrand(2 * S), aEchelle(m, e, S)), S, 1)
            return Calcul(N: gSoustraire(gDroite(piG(S), 1), v), S: S, E: gDepuis(UInt64(re + 2)), negatif: x < 0)
        case .asin, .acos:
            let (m, e) = decomposer(x)
            let ex = exposant(x)
            let S = P + 64 + Swift.max(0, -ex)
            let Ax = aEchelle(m, e, S)
            let A2 = gMultiplier(Ax, Ax)
            let C = gRacine(gSoustraire(unGrand(2 * S), A2))
            let demiPi = gDroite(piG(S), 1)
            let pres = gComparer(gGauche(A2, 1), unGrand(2 * S)) <= 0
            let (rv, re) = pres ? gAtanReduit(gDiv(Ax, C, S), S, 3) : gAtanReduit(gDiv(C, Ax, S), S, 3)
            if f == .asin {
                return pres
                    ? Calcul(N: rv, S: S, E: gDepuis(UInt64(re)), negatif: x < 0)
                    : Calcul(N: gSoustraire(demiPi, rv), S: S, E: gDepuis(UInt64(re + 2)), negatif: x < 0)
            }
            let acosAbs = pres ? gSoustraire(demiPi, rv) : rv
            return x < 0
                ? Calcul(N: gSoustraire(piG(S), acosAbs), S: S, E: gDepuis(UInt64(re + 6)), negatif: false)
                : Calcul(N: acosAbs, S: S, E: gDepuis(UInt64(re + 2)), negatif: false)
        case .atan2:
            let (my, ey) = decomposer(x)
            let (mx, ex) = decomposer(y)
            let petit = Swift.abs(x) <= Swift.abs(y)
            let nm = petit ? my : mx, dm = petit ? mx : my
            let ne = petit ? ey : ex, de = petit ? ex : ey
            let logRap = gLongueur(gDepuis(nm)) + ne - (gLongueur(gDepuis(dm)) + de)
            let S = P + 64 + (y > 0 ? Swift.max(0, -logRap) : 0)
            let d = ne - de + S
            let T = d >= 0
                ? gDiviser(gGauche(gDepuis(nm), d), gDepuis(dm))
                : gDiviser(gDepuis(nm), gGauche(gDepuis(dm), -d))
            let (rv, re) = gAtanReduit(T, S, 1)
            let a = petit ? rv : gSoustraire(gDroite(piG(S), 1), rv)
            let v = y > 0 ? a : gSoustraire(piG(S), a)
            return Calcul(N: v, S: S, E: gDepuis(UInt64(re + 6)), negatif: x < 0)
        }
    }

    private static func ziv(_ f: Fonction, _ x: Double, _ y: Double) -> Double {
        var P = 160
        while true {
            let c = calculer(f, x, y, P)
            let r = arrondiSur(c)
            if !r.isNaN || P >= 2560 {
                return r.isNaN ? (c.negatif ? -gArrondi(c.N, c.S) : gArrondi(c.N, c.S)) : r
            }
            P *= 2
        }
    }

    // ─── sin, cos, tan ───────────────────────────────────────────────────

    private struct SinCosR { let sh, sl, ch, cl: Double; let impair: Int }
    private struct SinCosP { let sh, sl, ch, cl, smag, cmag: Double }

    private static func sinCosRapides(_ ax: Double) -> SinCosR {
        let k = arrondiPair(invPi * ax)
        let ph = k * piH
        let rh = (ax + ph) + resteProduit(k, piH, ph)
        let rl = k * piL
        let r = rh + rl
        let r2 = r * r
        let ku = UInt64(k)
        let impair = Int((ku >> 14) & 1)
        let i1 = Int(4 * ((ku >> 7) & 127))
        let i2 = Int(4 * (ku & 127))
        let (s1h, s1l) = produitDD(u1[i1], u1[i1 + 1], u2[i2 + 2], u2[i2 + 3])
        let (s2h, s2l) = produitDD(u2[i2], u2[i2 + 1], u1[i1 + 2], u1[i1 + 3])
        let (Sh, Sl) = sommeDD(s1h, s1l, s2h, s2l)
        let (c1h, c1l) = produitDD(u1[i1 + 2], u1[i1 + 3], u2[i2 + 2], u2[i2 + 3])
        let (c2h, c2l) = produitDD(u2[i2], u2[i2 + 1], u1[i1], u1[i1 + 1])
        let (Ch2, Cl2) = sommeDD(c1h, c1l, -c2h, -c2l)
        let Ch = u1[i1 + 2] * u2[i2 + 2] - u1[i1] * u2[i2]
        let Sh2 = u1[i1] * u2[i2 + 2] + u1[i1 + 2] * u2[i2]
        let sh = r * (1.0 - sinC3 * r2)
        let ch = r2 * (-0.5 + cosC4 * r2)
        return SinCosR(sh: Sh, sl: Sl + Sh * ch + Ch * sh, ch: Ch2, cl: Cl2 + Ch2 * ch - Sh2 * sh, impair: impair)
    }

    private static func sinCosPrecis(_ ax: Double) -> SinCosP {
        let k = arrondiPair(invPi * ax)
        let ph = k * piH
        let rh = (ax + ph) + resteProduit(k, piH, ph)
        let qh = k * piL
        let ql = resteProduit(k, piL, qh)
        let (r0, r0e) = sommeExacte(rh, qh)
        let (rr, rl) = sommeRapide(r0, r0e + (ql + k * piL2))
        let r2h = rr * rr
        let r2l = resteProduit(rr, rr, r2h) + 2.0 * rr * rl
        var v = r2h * (0.008333333333333333 - r2h * 0.0001984126984126984)
        var (th, tl) = sommeRapide(-0.16666666666666666, v)
        tl -= 9.25185853854297e-18
        var (uh, ul) = produitDD(r2h, r2l, th, tl)
        let (wh, wl) = produitDD(rr, rl, uh, ul)
        let (Sh, Sl) = sommeDD(rr, rl, wh, wl)
        v = r2h * (0.041666666666666664 - r2h * 0.001388888888888889)
        (th, tl) = sommeRapide(-0.5, v)
        (uh, ul) = produitDD(r2h, r2l, th, tl)
        let (Ch, Cl) = sommeDD(1.0, 0.0, uh, ul)
        let ku = UInt64(k)
        let i1 = Int(4 * ((ku >> 7) & 127))
        let i2 = Int(4 * (ku & 127))
        let (a, al) = produitDD(u1[i1], u1[i1 + 1], u2[i2 + 2], u2[i2 + 3])
        let (b, bl) = produitDD(u1[i1 + 2], u1[i1 + 3], u2[i2], u2[i2 + 1])
        let (STh, STe) = sommeExacte(a, b)
        let STl = STe + (al + bl)
        let (c, cl) = produitDD(u1[i1 + 2], u1[i1 + 3], u2[i2 + 2], u2[i2 + 3])
        let (d, dl) = produitDD(u1[i1], u1[i1 + 1], u2[i2], u2[i2 + 1])
        let (CTh, CTe) = sommeExacte(c, -d)
        let CTl = CTe + (cl - dl)
        let (p1, p1l) = produitDD(STh, STl, Ch, Cl)
        let (p2, p2l) = produitDD(CTh, CTl, Sh, Sl)
        var (psh, pse) = sommeExacte(p1, p2)
        var psl = pse + (p1l + p2l)
        let smag = Swift.abs(p1) + Swift.abs(p2)
        let (q1, q1l) = produitDD(CTh, CTl, Ch, Cl)
        let (q2, q2l) = produitDD(STh, STl, Sh, Sl)
        var (pch, pce) = sommeExacte(q1, -q2)
        var pcl = pce + (q1l - q2l)
        let cmag = Swift.abs(q1) + Swift.abs(q2)
        (psh, psl) = sommeRapide(psh, psl)
        (pch, pcl) = sommeRapide(pch, pcl)
        if ((ku >> 14) & 1) == 1 { psh = -psh; psl = -psl; pch = -pch; pcl = -pcl }
        return SinCosP(sh: psh, sl: psl, ch: pch, cl: pcl, smag: smag, cmag: cmag)
    }

    private static func epsPrecisSC(_ mag: Double) -> Double { epsPrecis * mag + 2.4e-35 }

    private static func sinPetitPrecis(_ x: Double) -> Double {
        let c0 = -0x1.5555555555555p-3, c1 = -0x1.55554b00de7e8p-57, c2 = 0x1.111111110848p-7
        let x2h = x * x
        let x2l = resteProduit(x, x, x2h)
        var (h, l) = sommeRapide(c0, c2 * x2h + c1)
        (h, l) = produitDD(h, l, x2h, x2l)
        (h, l) = produitDD(h, l, x, 0)
        let (s, e) = sommeRapide(x, h)
        return arrondiTeste(s, l + e, Swift.abs(x) * epsPrecis)
    }

    private static let sinPA: [Double] = [-0x1.5555555555555p-3, 0x1.1111111111111p-7, -0x1.a01a01a01a01ap-13, 0x1.71de3a556c734p-19]
    private static let tanPA: [Double] = [0x1.5555555555555p-2, 0x1.1111111111111p-3, 0x1.ba1ba1ba1ba1cp-5, 0x1.664f4882c10fap-6, 0x1.226e355e6c23dp-7]

    private static func petitArgument(_ x: Double, _ P: [Double]) -> Double {
        let x2 = x * x
        var p = P[P.count - 1]
        for i in stride(from: P.count - 2, through: 0, by: -1) { p = P[i] + x2 * p }
        let f = (x * x2) * p
        let e = Swift.abs(f) * 0x1p-49
        let ub = (f + e) + x
        let lb = (f - e) + x
        return ub == lb ? ub : .nan
    }

    static func sinus(_ x: Double) -> Double {
        let ax = Swift.abs(x)
        if !(ax < .infinity) { return .nan }
        if ax < 0x1p-26 { return x }
        if ax < 0.03125 {
            var r = petitArgument(x, sinPA)
            if !r.isNaN { return r }
            if ax < 0x1p-16 { r = sinPetitPrecis(x) }
            else {
                let p = sinCosPrecis(ax)
                r = arrondiTeste(p.sh, p.sl, epsPrecisSC(p.smag))
                if !r.isNaN && x < 0 { r = -r }
            }
            if !r.isNaN { return r }
        } else if ax < 2_147_483_648.0 {
            let q = sinCosRapides(ax)
            let neg = (x < 0) != (q.impair == 1)
            var r = arrondiTeste(q.sh, q.sl, epsSin)
            if !r.isNaN { return neg ? -r : r }
            let p = sinCosPrecis(ax)
            r = arrondiTeste(p.sh, p.sl, epsPrecisSC(p.smag))
            if !r.isNaN { return x < 0 ? -r : r }
        }
        return ziv(.sin, x, 0)
    }

    static func cosinus(_ x: Double) -> Double {
        let ax = Swift.abs(x)
        if !(ax < .infinity) { return .nan }
        if ax < 0x1p-27 { return 1.0 }
        if ax < 2_147_483_648.0 {
            let q = sinCosRapides(ax)
            var r = arrondiTeste(q.ch, q.cl, epsSin)
            if !r.isNaN { return q.impair == 1 ? -r : r }
            let p = sinCosPrecis(ax)
            r = arrondiTeste(p.ch, p.cl, epsPrecisSC(p.cmag))
            if !r.isNaN { return r }
        }
        return ziv(.cos, x, 0)
    }

    static func tangente(_ x: Double) -> Double {
        let ax = Swift.abs(x)
        if !(ax < .infinity) { return .nan }
        if ax < 0x1p-27 { return x }
        if ax < 0.03125 {
            let r = petitArgument(x, tanPA)
            if !r.isNaN { return r }
        }
        if ax < 2_147_483_648.0 {
            if ax >= 0.03125 {
                let q = sinCosRapides(ax)
                let (nh, nl) = sommeExacte(q.sh, q.sl)
                let (dh, dl) = sommeExacte(q.ch, q.cl)
                let (t, tl) = quotientDD(nh, nl, dh, dl)
                let eps = ((epsSin + Swift.abs(t) * epsSin) / Swift.abs(dh)) * 1.0000001 + Swift.abs(t) * 0x1p-100
                let r = arrondiTeste(t, tl, eps)
                if !r.isNaN { return x < 0 ? -r : r }
            }
            let p = sinCosPrecis(ax)
            let (t, tl) = quotientDD(p.sh, p.sl, p.ch, p.cl)
            let es = epsPrecisSC(p.smag), ec = epsPrecisSC(p.cmag)
            let eps = ((es + Swift.abs(t) * ec) / Swift.abs(p.ch)) * 1.0000001 + Swift.abs(t) * 0x1p-100
            let r = arrondiTeste(t, tl, eps)
            if !r.isNaN { return x < 0 ? -r : r }
        }
        return ziv(.tan, x, 0)
    }

    // ─── exp ─────────────────────────────────────────────────────────────

    static func exponentielle(_ x: Double) -> Double {
        let ax = Swift.abs(x)
        if ax <= 0x1p-54 { return 1.0 + x }
        if x.isNaN { return .nan }
        if ax >= expMax {
            if ax == .infinity { return x < 0 ? 0.0 : .infinity }
            if x > 0 { return .infinity }
            if ax >= expMin { return 0.0 }
        }
        let t = arrondiPair(x * expS)
        let ie = Int((t / 4096.0).rounded(.down))
        let tMod = Int(Int64(t) - Int64(ie) * 4096)
        let i0 = 2 * (tMod >> 6)
        let i1 = 2 * (tMod & 63)
        let (th, tl) = produitDD(t0[i0 + 1], t0[i0], t1[i1 + 1], t1[i1])
        let dx = (x - expL2H * t) + expL2L * t
        let dx2 = dx * dx
        let p = (1.0 + dx * 0.5) + dx2 * (expC2 + dx * expC3)
        var fh = th
        var fl = tl + (th * dx) * p
        if x < expSous {
            let c2 = deuxPuissance(-ie - 1022)
            let (s, e) = sommeRapide(c2, fh)
            fh = s; fl += e
            let ub = fh + (fl + expEps)
            let lb = fh + (fl - expEps)
            if ub != lb { return ziv(.exp, x, 0) }
            return (lb - c2) * deuxPuissance(ie + 64) * 0x1p-64
        }
        let ub = fh + (fl + expEps)
        let lb = fh + (fl - expEps)
        if ub != lb { return ziv(.exp, x, 0) }
        return ie > 1023 ? lb * deuxPuissance(ie - 1) * 2.0 : lb * deuxPuissance(ie)
    }

    // ─── log ─────────────────────────────────────────────────────────────

    private static func logMinuscule(_ x: Double) -> Double {
        if x == 1.0 { return 0.0 }
        let r = x - 1.0, r2 = r * r
        let p6 = logTiny[4] + r * logTiny[5]
        let p4 = (logTiny[2] + r * logTiny[3]) + r2 * p6
        let p2 = (logTiny[0] + r * logTiny[1]) + r2 * p4
        let (h, l) = sommeRapide(r, r2 * p2)
        let lb = h + (l - logTinyEps * r)
        let ub = h + (l + logTinyEps * r)
        if lb == ub { return lb }
        return ziv(.log, x, 0)
    }

    static func logarithme(_ x: Double) -> Double {
        if !(x > 0) { return x == 0 ? -.infinity : .nan }
        if x == .infinity { return .infinity }
        if x >= 0.998046875 && x < 1.001953125 { return logMinuscule(x) }
        var e = exposant(x)
        let m = UInt64(fois2(x, 52 - e))
        let c = m >= logRacine2 ? 1 : 0
        e += c
        let i = Int(m >> UInt64(c != 0 ? 44 : 43))
        let y = (Double(m) * 0x1p-52) * (c != 0 ? 0.5 : 1.0)
        let j = i - 362
        let r = inverse[j]
        let l1 = logInv[2 * j], l2 = logInv[2 * j + 1]
        let ry = r * y
        let z = (ry - 1.0) + resteProduit(r, y, ry)
        let z2 = z * z
        let p45 = logP[5] * z + logP[4]
        let p23 = logP[3] * z + logP[2]
        let ph = ((p45 * z2 + p23) * z + logP[1]) * z2
        let ee = Double(e)
        let (h, l0) = sommeRapide(ee * log2H + l1, z)
        let l = ee * log2L + (ph + (l0 + l2))
        let gauche = h + (l - logErr)
        let droite = h + (l + logErr)
        if gauche == droite { return gauche }
        return ziv(.log, x, 0)
    }

    // ─── atan, atan2 ─────────────────────────────────────────────────────

    private static func indiceAtan(_ ax: Double) -> Int {
        let haut = UInt32(ax.bitPattern >> 32)
        let ic = Int(3 * ((haut >> 19) - 2030))
        let ut = UInt64((haut >> 3) & 0xffff)
        let ut2 = (ut * ut) >> 16
        return Int(((atanC[ic] * 65536.0 + Double(ut) * atanC[ic + 1] - Double(ut2) * atanC[ic + 2]) / 33_554_432.0).rounded(.down))
    }

    private static func atanMorceaux(_ x: Double) -> (Double, Double, Double) {
        let ax = Swift.abs(x)
        let sgn = x < 0 ? -1.0 : 1.0
        let aH: Double; var aL: Double; let h: Double
        if ax > atanGrand {
            aH = sgn * demiPiH; aL = sgn * demiPiL; h = -1.0 / x
        } else {
            let i = indiceAtan(ax)
            let ta = sgn * atanA[2 * i]
            let id = sgn * Double(i)
            aL = sgn * atanA[2 * i + 1] + atanPi256L * id
            h = (x - ta) / (1.0 + x * ta)
            aH = atanPi256H * id
        }
        let h2 = h * h, h4 = h2 * h2
        let f = (atanCh[0] + h2 * atanCh[1]) + h4 * (atanCh[2] + h2 * atanCh[3])
        aL = h * f + aL
        return (aH, aL, h * atanE)
    }

    private static func atanPrecis(_ qh: Double, _ ql: Double) -> (Double, Double, Double) {
        let i = qh < atanPetit ? 0 : indiceAtan(qh)
        let h: Double; let hl: Double
        if i == 0 {
            h = qh; hl = ql
        } else {
            let ta = atanA[2 * i]
            let zta = qh * ta
            let ztal = resteProduit(qh, ta, zta) + ql * ta
            let (zmta, zmtal) = sommeExacte(qh - ta, ql)
            let v = 1.0 + zta
            let dv = 1.0 - v
            let ev = (dv + zta) - ((dv + v) - 1.0) + ztal
            let r = 1.0 / v
            let rv = r * v
            let rl = (((1.0 - rv) - resteProduit(r, v, rv)) - ev * r) * r
            h = r * zmta
            hl = resteProduit(r, zmta, h) + rl * zmta + r * zmtal
        }
        let (h2, h2l) = produitDDRenorme(h, hl, h, hl)
        let h4 = h2 * h2
        let (h3, h3l) = produitDDRenorme(h, hl, h2, h2l)
        var fl = h2 * ((atanRCl[0] + h2 * atanRCl[1]) + h4 * (atanRCl[2] + h2 * atanRCl[3]))
        var ch = atanRCh[2].0 + fl
        var cll = (atanRCh[2].0 - ch) + fl + atanRCh[2].1
        for k in stride(from: 1, through: 0, by: -1) {
            (ch, cll) = produitDDRenorme(h2, h2l, ch, cll)
            let th = ch + atanRCh[k].0
            let tl = (atanRCh[k].0 - th) + ch
            ch = th
            cll += tl + atanRCh[k].1
        }
        let (f, fl2) = produitDDRenorme(h3, h3l, ch, cll)
        fl = fl2
        let ah: Double; var al: Double; var at: Double
        if i == 0 {
            ah = h; al = f; at = fl + hl
        } else {
            let df = atanA[2 * i + 1]
            let id = Double(i)
            ah = atanRPi256.0 * id; al = atanRPi256.1 * id; at = atanRPi256.2 * id
            (al, at) = sommeDDAtan(al, at, df, 0)
            (al, at) = sommeDDAtan(al, at, h, hl)
            (al, at) = sommeDDAtan(al, at, f, fl)
        }
        let (v0, v2a) = sommeRapide(ah, al)
        let (v1, v2b) = sommeExacte(v2a, at)
        return (v0, v1 + v2b, Swift.abs(ah) + Swift.abs(al) + Swift.abs(h))
    }

    static func arcTangente(_ x: Double) -> Double {
        let ax = Swift.abs(x)
        if x.isNaN { return .nan }
        if ax < atanPetit {
            if ax < 0x1p-27 { return x }
            let x2 = x * x, x3 = x * x2, x4 = x2 * x2
            let f = x3 * ((atanCh2[0] + x2 * atanCh2[1]) + x4 * (atanCh2[2] + x2 * atanCh2[3]))
            let ub = (f + f * atanEpsP) + x
            let lb = (f - f * atanEpsM) + x
            if ub == lb { return ub }
            let (dH, dL, dMag) = atanPrecis(ax, 0)
            let r = arrondiTeste(dH, dL, epsPrecis * dMag)
            if !r.isNaN { return x < 0 ? -r : r }
            return ziv(.atan, x, 0)
        }
        if ax >= atanEnorme { return x < 0 ? -(demiPiH + demiPiL) : demiPiH + demiPiL }
        let (aH, aL, aE) = atanMorceaux(x)
        let ub = (aL + aE) + aH
        let lb = (aL - aE) + aH
        if ub == lb { return ub }
        if ax <= 1.0 {
            let (dH, dL, dMag) = atanPrecis(ax, 0)
            let r = arrondiTeste(dH, dL, epsPrecis * dMag)
            if !r.isNaN { return x < 0 ? -r : r }
        } else {
            let qh = 1.0 / ax
            let p = qh * ax
            let ql = ((1.0 - p) - resteProduit(qh, ax, p)) / ax
            let (dH, dL, dMag) = atanPrecis(qh, ql)
            let (h, e) = sommeRapide(demiPiH, -dH)
            let l = e + (demiPiL - dL) + demiPiL2
            let r = arrondiTeste(h, l, epsPrecis * (dMag + demiPiH))
            if !r.isNaN { return x < 0 ? -r : r }
        }
        return ziv(.atan, x, 0)
    }

    private static func quotientMinuscule(_ num: Double, _ den: Double) -> Double {
        let en = exposant(num), ed = exposant(den)
        let nn = fois2(num, -en), dd = fois2(den, -ed)
        let qh = nn / dd
        let ph = qh * dd
        let reste = (nn - ph) - resteProduit(qh, dd, ph)
        let E = en - ed
        let eq = E + exposant(qh)
        if eq >= -1022 { return fois2(qh, E) }
        if eq < -1076 { return 0.0 }
        let a = qh * deuxPuissance(1074 + E)
        let fl = a.rounded(.down)
        let f = a - fl
        let n = (f > 0.5 || (f == 0.5 && reste > 0)) ? fl + 1.0 : fl
        return n * 0x1p-1074
    }

    static func arcTangente2(_ y: Double, _ x: Double) -> Double {
        if x.isNaN || y.isNaN { return .nan }
        let neg = y.sign == .minus
        let ax = Swift.abs(x), ay = Swift.abs(y)
        if ay == 0 { return x.sign == .plus ? y : (neg ? -grandPiH : grandPiH) }
        if ax == 0 { return neg ? -demiPiH : demiPiH }
        if ay == .infinity {
            let v = ax == .infinity ? (x > 0 ? grandPiH * 0.25 : 2.356194490192345) : demiPiH
            return neg ? -v : v
        }
        if ax == .infinity {
            let v = x > 0 ? 0.0 : grandPiH
            return neg ? -v : v
        }
        let echange = ay > ax
        let num = echange ? ax : ay
        let den = echange ? ay : ax
        if exposant(num) - exposant(den) <= -62 {
            if !echange && x > 0 { let r = quotientMinuscule(num, den); return neg ? -r : r }
            let q = num / den
            let oh = echange ? demiPiH : grandPiH, ol = echange ? demiPiL : grandPiL
            let sq = echange ? (x > 0 ? -1.0 : 1.0) : -1.0
            let (h, e0) = sommeRapide(oh, sq * q)
            let r = arrondiTeste(h, e0 + ol, Swift.abs(q) * 0x1p-52 + 1e-31)
            if !r.isNaN { return neg ? -r : r }
            return ziv(.atan2, y, x)
        }
        let k = den > 1e150 ? 0x1p-970 : (den < 1e-150 ? 0x1p+104 : 1.0)
        let nn = num * k, dd = den * k
        let qh = nn / dd
        let ph = qh * dd
        let ql = ((nn - ph) - resteProduit(qh, dd, ph)) / dd
        let ah: Double; let al: Double; let e: Double
        if qh < atanPetit {
            let q2 = qh * qh
            let f = qh * q2 * ((atanCh2[0] + q2 * atanCh2[1]) + q2 * q2 * (atanCh2[2] + q2 * atanCh2[3]))
            ah = qh; al = f + ql
            e = Swift.abs(f) * atanEpsP + Swift.abs(ql) * (q2 + 0x1p-52) + qh * 1.2e-32
        } else {
            let (mH, mL, mE) = atanMorceaux(qh)
            ah = mH; al = mL + ql / (1.0 + qh * qh)
            e = Swift.abs(mE) + Swift.abs(ql) * 0x1p-52 + Swift.abs(al) * 0x1p-53
        }
        var oh = 0.0, ol = 0.0, sgn = 1.0
        if echange { oh = demiPiH; ol = demiPiL; sgn = -1.0 }
        if x < 0 { oh = grandPiH - oh; ol = grandPiL - ol; sgn = -sgn }
        var (h, b0) = sommeExacte(oh, sgn * ah)
        var l = b0 + (ol + sgn * al)
        var r = arrondiTeste(h, l, e + Swift.abs(l) * 0x1p-53 + (oh != 0 ? 2e-32 : 0))
        if !r.isNaN { return neg ? -r : r }
        let (dH, dL, dMag) = atanPrecis(qh, ql)
        (h, b0) = sommeExacte(oh, sgn * dH)
        l = b0 + (ol + sgn * dL)
        r = arrondiTeste(h, l, epsPrecis * (dMag + Swift.abs(oh)) + (oh != 0 ? 1e-32 : 0))
        if !r.isNaN { return neg ? -r : r }
        return ziv(.atan2, y, x)
    }

    // ─── asin, acos ──────────────────────────────────────────────────────

    private static func asinAcosPrecis(_ x: Double, _ acos: Bool) -> Double {
        let ax = Swift.abs(x)
        if ax <= 0.5 {
            let p = ax * ax
            let (d, de) = sommeRapide(1.0, -p)
            let dl = de - resteProduit(ax, ax, p)
            let (c, cl) = racineDD(d, dl)
            let (q, ql) = quotientDD(ax, 0, c, cl)
            let (dH, dL, dMag) = atanPrecis(q, ql)
            if !acos { return arrondiTeste(dH, dL, epsPrecis * dMag) * (x < 0 ? -1.0 : 1.0) }
            let sg = x < 0 ? 1.0 : -1.0
            let (h, b0) = sommeExacte(demiPiH, sg * dH)
            return arrondiTeste(h, b0 + (demiPiL + sg * dL), epsPrecis * (dMag + demiPiH) + 1e-32)
        }
        let n = 1.0 - ax
        let (dh, dl) = sommeExacte(1.0, ax)
        let (q, ql) = quotientDD(n, 0, dh, dl)
        let (t, tl) = racineDD(q, ql)
        let (dH, dL, dMag) = atanPrecis(t, tl)
        let a2h = 2.0 * dH, a2l = 2.0 * dL
        if acos && x > 0 { return arrondiTeste(a2h, a2l, 2.0 * epsPrecis * dMag) }
        if acos {
            let (h, b0) = sommeRapide(grandPiH, -a2h)
            return arrondiTeste(h, b0 + (grandPiL - a2l), 2.0 * epsPrecis * dMag + epsPrecis * grandPiH + 1e-31)
        }
        let (h, b0) = sommeRapide(demiPiH, -a2h)
        return arrondiTeste(h, b0 + (demiPiL - a2l), 2.0 * epsPrecis * dMag + epsPrecis * demiPiH + 1e-32) * (x < 0 ? -1.0 : 1.0)
    }

    private static func asinNoyau(_ z: Double, _ zl: Double, _ t: Double, _ jd: Int, _ f0h: Double, _ f0l: Double, _ eps: Double) -> Double {
        let j = 8 * jd
        let t2 = t * t
        let d = t * ((asinCC[j + 2] + t * asinCC[j + 3]) + t2 * ((asinCC[j + 4] + t * asinCC[j + 5]) + t2 * (asinCC[j + 6] + t * asinCC[j + 7])))
        let (pH, pL) = produitDD(z, zl, asinCC[j], asinCC[j + 1] + d)
        let (sH, sL) = sommeDD(f0h, f0l, pH, pL)
        return arrondiTeste(sH, sL, eps)
    }

    static func arcSinus(_ x: Double) -> Double {
        let ax = Swift.abs(x)
        if !(ax <= 1.0) { return .nan }
        let t: Double; let z: Double; let zl: Double; let jd: Int; let f0h: Double; let f0l: Double; let eps: Double
        if ax > 0.5 {
            f0h = x < 0 ? -demiPiH : demiPiH
            f0l = x < 0 ? -demiPiL : demiPiL
            if ax == 1.0 { return f0h + f0l }
            let t0v = 2.0 - 2.0 * ax
            jd = Int(arrondiPair(t0v * 32.0))
            z = t0v.squareRoot() * (x < 0 ? 1.0 : -1.0)
            let zz = z * z
            zl = ((zz - t0v) + resteProduit(z, z, zz)) * ((-0.5 / t0v) * z)
            t = 0.25 * t0v - Double(jd) * 0.0078125
            eps = Swift.abs(z * t) * asinEpsGrand
        } else {
            if ax < asinToutPetit { return x }
            f0h = 0; f0l = 0
            let xx = x * x
            jd = Int(arrondiPair(xx * 128.0))
            t = (xx - Double(jd) * 0.0078125) + resteProduit(x, x, xx)
            z = x; zl = 0
            eps = Swift.abs(z * t) * asinEpsPetit
        }
        let r = asinNoyau(z, zl, t, jd, f0h, f0l, eps)
        if !r.isNaN { return r }
        let p = asinAcosPrecis(x, false)
        if !p.isNaN { return p }
        return ziv(.asin, x, 0)
    }

    static func arcCosinus(_ x: Double) -> Double {
        let ax = Swift.abs(x)
        if !(ax <= 1.0) { return .nan }
        let t: Double; let z: Double; let zl: Double; let jd: Int; let f0h: Double; let f0l: Double; let eps: Double
        if ax > 0.5 {
            f0h = x < 0 ? grandPiH : 0
            f0l = x < 0 ? grandPiL : 0
            if ax == 1.0 { return f0h + f0l }
            let t0v = 2.0 - 2.0 * ax
            jd = Int(arrondiPair(t0v * 32.0))
            z = t0v.squareRoot() * (x < 0 ? -1.0 : 1.0)
            let zz = z * z
            zl = ((zz - t0v) + resteProduit(z, z, zz)) * ((-0.5 / t0v) * z)
            t = 0.25 * t0v - Double(jd) * 0.0078125
            eps = Swift.abs(z * t) * acosEpsGrand + 0x1p-105
        } else {
            f0h = demiPiH; f0l = demiPiL
            if ax <= 0x1p-15 {
                let v = ax <= acosRien ? 0.0 : (x * x) * (acosC * x)
                let (h, b0) = sommeRapide(f0h, -x)
                let l = v + (b0 + f0l)
                let lb = h + (l - acosEps1)
                let ub = h + (l + acosEps1)
                if lb == ub { return lb }
                let p = asinAcosPrecis(x, true)
                return p.isNaN ? ziv(.acos, x, 0) : p
            }
            let xx = x * x
            jd = Int(arrondiPair(xx * 128.0))
            t = (xx - Double(jd) * 0.0078125) + resteProduit(x, x, xx)
            z = -x; zl = 0
            eps = (z * t) * acosEpsPetit
        }
        let r = asinNoyau(z, zl, t, jd, f0h, f0l, eps)
        if !r.isNaN { return r }
        let p = asinAcosPrecis(x, true)
        if !p.isNaN { return p }
        return ziv(.acos, x, 0)
    }

    // ─── pow ─────────────────────────────────────────────────────────────

    private static func logDD(_ a: Double) -> (Double, Double) {
        var e = exposant(a)
        let m = UInt64(fois2(a, 52 - e))
        let c = m >= logRacine2 ? 1 : 0
        e += c
        let i = Int(m >> UInt64(c != 0 ? 44 : 43))
        let y = (Double(m) * 0x1p-52) * (c != 0 ? 0.5 : 1.0)
        let j = i - 362
        let r = inverse[j]
        let l1 = logInv[2 * j], l2 = logInv[2 * j + 1]
        let ry = r * y
        let z = (ry - 1.0) + resteProduit(r, y, ry)
        let Q = logQ[0] + z * (logQ[1] + z * (logQ[2] + z * (logQ[3] + z * (logQ[4] + z * (logQ[5] + z * logQ[6])))))
        var ph = z * Q, pl = resteProduit(z, Q, ph)
        var (th, tl) = sommeRapide(-0.25, ph); tl += pl
        ph = z * th; pl = resteProduit(z, th, ph) + z * tl
        (th, tl) = sommeRapide(0x1.5555555555555p-2, ph); tl += 0x1.5555555555555p-56 + pl
        ph = z * th; pl = resteProduit(z, th, ph) + z * tl
        (th, tl) = sommeRapide(-0.5, ph); tl += pl
        ph = z * th; pl = resteProduit(z, th, ph) + z * tl
        (th, tl) = sommeRapide(1.0, ph); tl += pl
        let L1h = z * th, L1l = resteProduit(z, th, L1h) + z * tl
        let ee = Double(e)
        let A = ee * log2H + l1
        let bh = ee * log2L
        let bl = resteProduit(ee, log2L, bh) + ee * log2LL
        let (h1, e1) = sommeExacte(A, L1h)
        let (h2, e2) = sommeExacte(h1, bh)
        return sommeRapide(h2, ((e1 + e2) + (l2 + L1l)) + bl)
    }

    private static func expDD(_ zh: Double, _ zl: Double) -> (Double, Double, Int) {
        let t = arrondiPair(zh * expS)
        let ie = Int((t / 4096.0).rounded(.down))
        let tMod = Int(Int64(t) - Int64(ie) * 4096)
        let i0 = 2 * (tMod >> 6)
        let i1 = 2 * (tMod & 63)
        let (th, tl) = produitDD(t0[i0 + 1], t0[i0], t1[i1 + 1], t1[i1])
        let dx = zh - expL2H * t
        let dxl = expL2L * t
        let dxll = expL2LL * t + resteProduit(expL2L, t, dxl)
        let (dx1, b1) = sommeExacte(dx, dxl)
        let (dxh, dxl2) = sommeExacte(dx1, (b1 + dxll) + zl)
        var fh = expaCh[6].0, fl = expaCh[6].1
        for i in stride(from: 5, through: 0, by: -1) {
            let (p, pl) = produitDD(dxh, dxl2, fh, fl)
            let (s, e) = sommeExacte(expaCh[i].0, p)
            fh = s; fl = e + (expaCh[i].1 + pl)
        }
        let (gh, gl) = produitDD(dxh, dxl2, fh, fl)
        let (g2, g2l) = produitDD(gh, gl, th, tl)
        let (xH, xL) = sommeDD(th, tl, g2, g2l)
        return (xH, xL, ie)
    }

    private static func puissanceDeDeux(_ E: Int) -> Double {
        if E > 1023 { return .infinity }
        if E >= -1074 { return deuxPuissance(E) }
        return 0.0
    }

    private static func puissanceExacte(_ a: Double, _ y: Double) -> Double {
        var (ma, ea) = decomposer(a)
        while (ma & 1) == 0 { ma >>= 1; ea += 1 }
        var (my, ey) = decomposer(y)
        while (my & 1) == 0 { my >>= 1; ey += 1 }
        let sgnY = y < 0 ? -1 : 1
        var base = ma
        let n: Int
        let E: Int
        if ey >= 0 {
            if ma == 1 {
                if ey > 20 { return puissanceDeDeux(sgnY * ea > 0 ? 4096 : -4096) }
                let prod = Double(ea) * y
                return puissanceDeDeux(Int(Swift.max(-4096.0, Swift.min(4096.0, prod))))
            }
            if y < 0 || ey > 6 || Double(exposant(Double(ma))) * y > 54.0 { return .nan }
            n = Int(y)
            E = ea * n
        } else {
            let k = -ey
            if k > 60 { return .nan }
            let dk = Int64(1) << Int64(k)
            if Int64(ea) % dk != 0 { return .nan }
            if ma == 1 {
                let prod = Double(Int64(ea) / dk) * Double(my) * Double(sgnY)
                return puissanceDeDeux(Int(Swift.max(-4096.0, Swift.min(4096.0, prod))))
            }
            if k > 5 || y < 0 { return .nan }
            for _ in 0..<k {
                var s = UInt64(Double(base).squareRoot().rounded(.down))
                while (s + 1) * (s + 1) <= base { s += 1 }
                while s * s > base { s -= 1 }
                if s * s != base { return .nan }
                base = s
            }
            if Double(exposant(Double(base))) * Double(my) > 54.0 { return .nan }
            n = Int(my)
            E = Int(Int64(ea) / dk) * n
        }
        var P: [UInt32] = [1]
        let B = gDepuis(base)
        for _ in 0..<n { P = gMultiplier(P, B) }
        return gArrondi(P, -E)
    }

    private static func puissanceEntiere(_ a: Double, _ n: Int) -> Double {
        var k = Swift.abs(n)
        var bh = a, bl = 0.0, rh = 1.0, rl = 0.0
        while true {
            if (k & 1) == 1 {
                let (p, pl) = produitDD(rh, rl, bh, bl)
                (rh, rl) = sommeRapide(p, pl)
            }
            k >>= 1
            if k == 0 { break }
            let (q, ql) = produitDD(bh, bl, bh, bl)
            (bh, bl) = sommeRapide(q, ql)
        }
        if n < 0 {
            let (q, ql) = quotientDD(1.0, 0.0, rh, rl)
            (rh, rl) = sommeRapide(q, ql)
        }
        if !(rh > 9.332636185032189e-302 && rh < 1.0715086071862673e301) { return .nan }
        return arrondiTeste(rh, rl, Swift.abs(rh) * epsPrecis)
    }

    private static func puissancePositive(_ a: Double, _ y: Double) -> Double {
        if Swift.abs(y) <= 64.0 && y.rounded(.down) == y {
            let r = puissanceEntiere(a, Int(y))
            if !r.isNaN { return r }
        }
        let (lH, lL) = logDD(a)
        let zh = y * lH
        let zl = resteProduit(y, lH, zh) + y * lL
        if zh > 2000.0 { return .infinity }
        if zh < -2000.0 { return 0.0 }
        if Swift.abs(zh) <= 708.0 {
            let (xH, xL, xE) = expDD(zh, zl)
            let eps = Swift.abs(xH) * (Swift.abs(y) * 0x1p-92 + epsPrecis + Swift.abs(zh) * 0x1p-102)
            let r = arrondiTeste(xH, xL, eps)
            if !r.isNaN { return r * deuxPuissance(xE) }
        }
        let exacte = puissanceExacte(a, y)
        if !exacte.isNaN { return exacte }
        return ziv(.pow, a, y)
    }

    static func puissance(_ x: Double, _ y: Double) -> Double {
        if y.isNaN { return .nan }
        if y == 0.0 { return 1.0 }
        if x.isNaN { return .nan }
        let ay = Swift.abs(y)
        let entier = ay < .infinity && ay.rounded(.down) == ay
        let impair = entier && ay < 9_007_199_254_740_992.0 && (UInt64(ay) & 1) == 1
        if x == .infinity { return y > 0 ? .infinity : 0.0 }
        if x == -.infinity { return y > 0 ? (impair ? -.infinity : .infinity) : (impair ? -0.0 : 0.0) }
        if x == 0.0 {
            let neg = x.sign == .minus && impair
            if y > 0 { return neg ? -0.0 : 0.0 }
            return neg ? -.infinity : .infinity
        }
        let ax = Swift.abs(x)
        if ay == .infinity {
            if ax == 1.0 { return .nan }
            return (ax > 1.0) == (y > 0) ? .infinity : 0.0
        }
        if x < 0 && !entier { return .nan }
        let sgn = (x < 0 && impair) ? -1.0 : 1.0
        if y == 1.0 { return x }
        if y == -1.0 { return 1.0 / x }
        if y == 2.0 { return x * x }
        if y == 0.5 { return x.squareRoot() }
        if ax == 1.0 { return sgn }
        return sgn * puissancePositive(ax, y)
    }
}

func sinusExactHumalis(_ x: Double) -> Double { MathsExactesHumalis.sinus(x) }
func cosinusExactHumalis(_ x: Double) -> Double { MathsExactesHumalis.cosinus(x) }
func tangenteExactHumalis(_ x: Double) -> Double { MathsExactesHumalis.tangente(x) }
func arcSinusExactHumalis(_ x: Double) -> Double { MathsExactesHumalis.arcSinus(x) }
func arcCosinusExactHumalis(_ x: Double) -> Double { MathsExactesHumalis.arcCosinus(x) }
func arcTangenteExactHumalis(_ x: Double) -> Double { MathsExactesHumalis.arcTangente(x) }
func atan2ExactHumalis(_ y: Double, _ x: Double) -> Double { MathsExactesHumalis.arcTangente2(y, x) }
func exponentielleExacteHumalis(_ x: Double) -> Double { MathsExactesHumalis.exponentielle(x) }
func logarithmeExactHumalis(_ x: Double) -> Double { MathsExactesHumalis.logarithme(x) }
func puissanceExacteHumalis(_ x: Double, _ y: Double) -> Double { MathsExactesHumalis.puissance(x, y) }
`;
