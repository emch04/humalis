/**
 * Équations différentielles ordinaires (Z2.6) pour la cible Apple (Swift 6).
 * Mode standard : Dormand-Prince RK45 adaptatif (ordre 5(4)).
 * Mode raide : SDIRK3(2) Alexander L-stable (ordre 3(2)).
 * Fonctions en colonne 0 pour la génération automatique des variantes `...Essai`.
 */
export const EDO_SWIFT = String.raw`
// ─── Équations différentielles ordinaires (Z2.6) ───

private func luFactoriserEdoHumalis(_ mat: inout [Double], _ piv: inout [Int], _ n: Int) -> Bool {
    for i in 0..<n { piv[i] = i }
    for k in 0..<n {
        var maxR = k
        var maxV = abs(mat[k * n + k])
        for i in (k + 1)..<n {
            let av = abs(mat[i * n + k])
            if av > maxV { maxV = av; maxR = i }
        }
        if maxV == 0 || !maxV.isFinite { return false }
        if maxR != k {
            piv.swapAt(k, maxR)
            for j in 0..<n { mat.swapAt(k * n + j, maxR * n + j) }
        }
        let diag = mat[k * n + k]
        // Les zéros exacts de la ligne pivot ne contribuent pas à l'élimination.
        var dernier = n - 1
        while dernier > k && mat[k * n + dernier] == 0 { dernier -= 1 }
        for i in (k + 1)..<n {
            let coef = mat[i * n + k]
            if coef == 0 { continue }
            let f = coef / diag
            mat[i * n + k] = f
            for j in (k + 1)..<(dernier + 1) { mat[i * n + j] -= f * mat[k * n + j] }
        }
    }
    return true
}

private func luResoudreEdoHumalis(_ lu: [Double], _ piv: [Int], _ rhs: [Double], _ out: inout [Double], _ n: Int) {
    for i in 0..<n { out[i] = rhs[piv[i]] }
    for i in 1..<n {
        var s = out[i]
        for j in 0..<i { s -= lu[i * n + j] * out[j] }
        out[i] = s
    }
    for i in stride(from: n - 1, through: 0, by: -1) {
        var s = out[i]
        for j in (i + 1)..<n { s -= lu[i * n + j] * out[j] }
        out[i] = s / lu[i * n + i]
    }
}

private func resoudreEdoCoeurHumalis(_ f: (Double, [Double]) throws -> [Double], _ y0: [Double], _ t0: Double, _ t1: Double, _ pas: Double, _ raide: Bool) -> (pts: [(t: Double, y: [Double])], erreur: String?) {
    if y0.isEmpty { return ([], "« resoudre equation differentielle » attend un état initial non vide (liste de nombres).") }
    if !pas.isFinite || pas <= 0 { return ([], "« resoudre equation differentielle » attend un pas strictement positif.") }
    if !t0.isFinite || !t1.isFinite || t1 < t0 { return ([], "« resoudre equation differentielle » attend un temps de fin supérieur ou égal au temps de départ.") }
    let n = y0.count
    var errMsg: String? = nil
    func evalF(_ tc: Double, _ yc: [Double]) -> [Double]? {
        do {
            let r = try f(tc, yc)
            if r.count != n { errMsg = "« resoudre equation differentielle » : la fonction dérivée doit rendre une liste de \(n) nombres."; return nil }
            for v in r {
                if !v.isFinite { errMsg = "« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit)."; return nil }
            }
            return r
        } catch ErreurHumalis.refus(let m) {
            errMsg = m; return nil
        } catch {
            errMsg = "\(error)"; return nil
        }
    }
    var y = y0
    let nb = Int(Foundation.floor((t1 - t0) / pas + 1e-12))
    var temps: [Double] = []
    temps.reserveCapacity(nb + 2)
    for k in 0...nb {
        let raw = t0 + Double(k) * pas
        let tk = (k == nb && abs(raw - t1) <= 1e-12 * pas) ? t1 : min(raw, t1)
        temps.append(tk)
    }
    if t1 - temps[temps.count - 1] > 1e-12 * pas { temps.append(t1) }
    var trajectoire: [(t: Double, y: [Double])] = [(t: arrondirStatHumalis(temps[0]), y: y.map(arrondirStatHumalis))]
    var pasTotal = 0
    for idx in 1..<temps.count {
        let tDepart = temps[idx - 1]
        let tCible = temps[idx]
        if !raide {
            let rtol = 1e-9, atol = 1e-11
            var t = tDepart
            var h = min(tCible - t, max((tCible - t) * 0.05, 1e-6))
            guard var k1 = evalF(t, y) else { return ([], errMsg) }
            var yt = [Double](repeating: 0, count: n)
            var yNew = [Double](repeating: 0, count: n)
            while t < tCible - 1e-15 {
                if pasTotal >= 200000 { return ([], "« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).") }
                if t + h > tCible { h = tCible - t }
                for i in 0..<n { yt[i] = y[i] + h * (0.2 * k1[i]) }
                guard let k2 = evalF(t + 0.2 * h, yt) else { return ([], errMsg) }
                for i in 0..<n { yt[i] = y[i] + h * ((3.0 / 40.0) * k1[i] + (9.0 / 40.0) * k2[i]) }
                guard let k3 = evalF(t + 0.3 * h, yt) else { return ([], errMsg) }
                for i in 0..<n { yt[i] = y[i] + h * ((44.0 / 45.0) * k1[i] - (56.0 / 15.0) * k2[i] + (32.0 / 9.0) * k3[i]) }
                guard let k4 = evalF(t + 0.8 * h, yt) else { return ([], errMsg) }
                for i in 0..<n { yt[i] = y[i] + h * ((19372.0 / 6561.0) * k1[i] - (25360.0 / 2187.0) * k2[i] + (64448.0 / 6561.0) * k3[i] - (212.0 / 729.0) * k4[i]) }
                guard let k5 = evalF(t + (8.0 / 9.0) * h, yt) else { return ([], errMsg) }
                for i in 0..<n { yt[i] = y[i] + h * ((9017.0 / 3168.0) * k1[i] - (355.0 / 33.0) * k2[i] + (46732.0 / 5247.0) * k3[i] + (49.0 / 176.0) * k4[i] - (5103.0 / 18656.0) * k5[i]) }
                guard let k6 = evalF(t + h, yt) else { return ([], errMsg) }
                for i in 0..<n { yNew[i] = y[i] + h * ((35.0 / 384.0) * k1[i] + (500.0 / 1113.0) * k3[i] + (125.0 / 192.0) * k4[i] - (2187.0 / 6784.0) * k5[i] + (11.0 / 84.0) * k6[i]) }
                guard let k7 = evalF(t + h, yNew) else { return ([], errMsg) }
                var errSq = 0.0
                for i in 0..<n {
                    let ev = h * ((71.0 / 57600.0) * k1[i] - (71.0 / 16695.0) * k3[i] + (71.0 / 1920.0) * k4[i] - (17253.0 / 339200.0) * k5[i] + (22.0 / 525.0) * k6[i] - (1.0 / 40.0) * k7[i])
                    let sc = atol + rtol * max(abs(y[i]), abs(yNew[i]))
                    let r = ev / sc
                    errSq += r * r
                }
                let err = (errSq / Double(n)).squareRoot()
                pasTotal += 1
                if err <= 1.0 || h <= 1e-14 {
                    t += h; y = yNew; k1 = k7
                    h *= min(5.0, max(0.2, 0.9 * puissanceExacteHumalis(err + 1e-16, -0.2)))
                } else {
                    h *= max(0.1, 0.9 * puissanceExacteHumalis(err, -0.25))
                }
            }
        } else {
            let gamma = 0.43586652150845899941601945119356
            let c1 = gamma, c2 = (1.0 + gamma) * 0.5
            let b1 = -(6.0 * gamma * gamma - 16.0 * gamma + 1.0) * 0.25
            let b2 = (6.0 * gamma * gamma - 20.0 * gamma + 5.0) * 0.25
            let b3 = gamma
            let bhat2 = (0.5 - c1) / (c2 - c1)
            let bhat1 = 1.0 - bhat2
            let rtol = 1e-7, atol = 1e-10
            var t = tDepart
            var h = min(tCible - t, min((tCible - t) * 0.01, 1e-3))
            if h <= 0 { h = tCible - t }
            var J = [Double](repeating: 0, count: n * n)
            var M = [Double](repeating: 0, count: n * n)
            var piv = [Int](repeating: 0, count: n)
            var rhs = [Double](repeating: 0, count: n)
            var res = [Double](repeating: 0, count: n)
            var dY = [Double](repeating: 0, count: n)
            var Y1 = [Double](repeating: 0, count: n)
            var Y2 = [Double](repeating: 0, count: n)
            var Y3 = [Double](repeating: 0, count: n)
            var k1 = [Double](repeating: 0, count: n)
            var k2 = [Double](repeating: 0, count: n)
            var k3 = [Double](repeating: 0, count: n)
            while t < tCible - 1e-15 {
                if pasTotal >= 200000 { return ([], "« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).") }
                if t + h > tCible { h = tCible - t }
                guard let f0 = evalF(t, y) else { return ([], errMsg) }
                for j in 0..<n {
                    var yp = y
                    let eps = 1e-8 * max(abs(y[j]), 1.0)
                    yp[j] += eps
                    guard let fp = evalF(t, yp) else { return ([], errMsg) }
                    for i in 0..<n { J[i * n + j] = (fp[i] - f0[i]) / eps }
                }
                for i in 0..<n {
                    for j in 0..<n { M[i * n + j] = (i == j ? 1.0 : 0.0) - gamma * h * J[i * n + j] }
                }
                if !luFactoriserEdoHumalis(&M, &piv, n) {
                    h *= 0.25; pasTotal += 1; continue
                }
                var ok = true
                for etape in 1...3 {
                    let tc = etape == 1 ? t + c1 * h : (etape == 2 ? t + c2 * h : t + h)
                    var Y = [Double](repeating: 0, count: n)
                    for i in 0..<n {
                        if etape == 1 { rhs[i] = y[i]; Y[i] = y[i] + c1 * h * f0[i] }
                        else if etape == 2 { rhs[i] = y[i] + (c2 - gamma) * h * k1[i]; Y[i] = Y1[i] }
                        else { rhs[i] = y[i] + h * (b1 * k1[i] + b2 * k2[i]); Y[i] = Y2[i] }
                    }
                    var conv = false
                    for _ in 0..<12 {
                        guard let F = evalF(tc, Y) else { return ([], errMsg) }
                        for i in 0..<n { res[i] = -(Y[i] - rhs[i] - gamma * h * F[i]) }
                        luResoudreEdoHumalis(M, piv, res, &dY, n)
                        var maxR = 0.0
                        for i in 0..<n {
                            Y[i] += dY[i]
                            let r = abs(dY[i]) / (atol + rtol * abs(Y[i]))
                            if r > maxR { maxR = r }
                        }
                        if maxR < 1e-2 { conv = true; break }
                    }
                    if !conv && h > 1e-13 { ok = false; break }
                    guard let kOut = evalF(tc, Y) else { return ([], errMsg) }
                    if etape == 1 { Y1 = Y; k1 = kOut }
                    else if etape == 2 { Y2 = Y; k2 = kOut }
                    else { Y3 = Y; k3 = kOut }
                }
                pasTotal += 1
                if !ok { h *= 0.25; continue }
                var errSq = 0.0
                for i in 0..<n {
                    let ev = h * ((b1 - bhat1) * k1[i] + (b2 - bhat2) * k2[i] + b3 * k3[i])
                    let sc = atol + rtol * max(abs(y[i]), abs(Y3[i]))
                    let r = ev / sc
                    errSq += r * r
                }
                let err = (errSq / Double(n)).squareRoot()
                if err <= 1.0 || h <= 1e-14 {
                    t += h; y = Y3
                    h *= min(5.0, max(0.2, 0.9 * puissanceExacteHumalis(err + 1e-16, -1.0 / 3.0)))
                } else {
                    h *= max(0.1, 0.9 * puissanceExacteHumalis(err, -1.0 / 3.0))
                }
            }
        }
        trajectoire.append((t: arrondirStatHumalis(tCible), y: y.map(arrondirStatHumalis)))
    }
    return (trajectoire, nil)
}

func resoudreEdoHumalis(_ f: (Double, [Double]) throws -> [Double], _ y0: [Double], _ t0: Double, _ t1: Double, _ pas: Double, _ raide: Bool) -> [(t: Double, y: [Double])] {
    let r = resoudreEdoCoeurHumalis(f, y0, t0, t1, pas, raide)
    if let err = r.erreur { fatalError(err) }
    return r.pts
}
`;
