/**
 * Humalis/Matrices.swift (suite) : algèbre linéaire avancée (Z2.4) pour la cible Apple,
 * accélérée par Accelerate (LAPACK dgetrf_/dgecon_/dgetrs_, dsyev_, dgeev_, dgeqrf_/dorgqr_,
 * dpotrf_, dgesvd_), avec repli Swift pur si Accelerate n'est pas disponible.
 */
export const ALGEBRE_SWIFT_BASE = String.raw`
// ─── Algèbre linéaire avancée (Z2.4) ────────────────────────────────────

private func arrondiUnitaireHumalis(_ m: inout [[Double]]) {
    let grand = m.count * (m.first?.count ?? 0) > 256
    for i in 0..<m.count {
        for j in 0..<m[i].count {
            let v = m[i][j]
            m[i][j] = abs(v) <= 1e-12 ? 0.0 : (grand ? douzeChiffresRapideHumalis(v) : douzeChiffresExactHumalis(v))
        }
    }
}

private func resoudreLuRepliHumalis(_ x: [[Double]], _ rhs: [Double], _ nrhs: Int) -> [Double]? {
    let n = x.count
    var lu = aplatirMatriceHumalis(x)
    var sol = rhs
    var maxP = 0.0
    var minP = Double.infinity
    for k in 0..<n {
        var piv = k
        var valMax = abs(lu[k * n + k])
        if k + 1 < n {
            for i in (k + 1)..<n {
                let av = abs(lu[i * n + k])
                if av > valMax { valMax = av; piv = i }
            }
        }
        if valMax == 0.0 { return nil }
        if piv != k {
            for j in k..<n { lu.swapAt(k * n + j, piv * n + j) }
            for c in 0..<nrhs { sol.swapAt(k * nrhs + c, piv * nrhs + c) }
        }
        let p = lu[k * n + k]
        let ap = abs(p)
        if ap > maxP { maxP = ap }
        if ap < minP { minP = ap }
        if k + 1 < n {
            for i in (k + 1)..<n {
                let f = lu[i * n + k] / p
                if f == 0.0 { continue }
                if k + 1 < n {
                    for j in (k + 1)..<n { lu[i * n + j] -= f * lu[k * n + j] }
                }
                for c in 0..<nrhs { sol[i * nrhs + c] -= f * sol[k * nrhs + c] }
            }
        }
    }
    if !(maxP > 0.0) || (minP / maxP < 1e-15 && bareissHumalis(x, false) == 0.0) { return nil }
    for i in stride(from: n - 1, through: 0, by: -1) {
        let diag = lu[i * n + i]
        for c in 0..<nrhs {
            var s = sol[i * nrhs + c]
            if i + 1 < n {
                for j in (i + 1)..<n { s -= lu[i * n + j] * sol[j * nrhs + c] }
            }
            sol[i * nrhs + c] = s / diag
        }
    }
    return sol
}

/**
 * Met à 0 le bruit du calcul dans une solution (1,9e-16 au lieu de 0) : un coefficient tout petit à l'échelle du
 * système et qui ne pèse rien (1e-13) dans aucune équation. Un petit coefficient demandé par une équation (1e-14) reste.
 */
private func effacerNegligeablesHumalis(_ x: [[Double]], _ rhs: [Double], _ sol: inout [Double], _ nrhs: Int) {
    let n = x.count
    var maxA = 0.0
    for lig in x { for v in lig { maxA = max(maxA, abs(v)) } }
    var echelle = [Double](repeating: 0.0, count: n)
    for c in 0..<nrhs {
        var maxB = 0.0
        for r in 0..<n {
            var s = abs(rhs[r * nrhs + c])
            maxB = max(maxB, s)
            for j in 0..<n { s += abs(x[r][j] * sol[j * nrhs + c]) }
            echelle[r] = s * 1e-13
        }
        if !echelle.allSatisfy({ $0.isFinite }) { continue }
        let seuil = 1e-13 * (maxB / maxA)
        for i in 0..<n {
            let v = sol[i * nrhs + c]
            if abs(v) <= seuil && (0..<n).allSatisfy({ abs(x[$0][i] * v) <= echelle[$0] }) { sol[i * nrhs + c] = 0.0 }
        }
    }
}

private func resoudreCommunHumalis(_ x: [[Double]], _ rhs: [Double], _ nrhs: Int) -> [Double]? {
    let n = x.count
    // Deux lignes entières : former les mineurs avant de diviser, sans arrondir les pivots.
    if n == 2 && tousEntiersHumalis(x[0]) && tousEntiersHumalis(x[1]) && tousEntiersHumalis(rhs) {
        let det = mineurEntierHumalis(x[0][0], x[0][1], x[1][0], x[1][1])
        if det == 0 { return nil }
        var exacte = [Double](repeating: 0.0, count: 2 * nrhs)
        for j in 0..<nrhs {
            exacte[j] = mineurEntierHumalis(rhs[j], x[0][1], rhs[nrhs + j], x[1][1]) / det
            exacte[nrhs + j] = mineurEntierHumalis(x[0][0], rhs[j], x[1][0], rhs[nrhs + j]) / det
        }
        if det.isFinite && exacte.allSatisfy({ $0.isFinite }) { return exacte }
    }
    guard var sol = resoudreLuHumalis(x, rhs, nrhs) else { return nil }
    effacerNegligeablesHumalis(x, rhs, &sol, nrhs)
    return sol
}

private func resoudreLuHumalis(_ x: [[Double]], _ rhs: [Double], _ nrhs: Int) -> [Double]? {
    let n = x.count
    #if canImport(Accelerate)
    var ni = __LAPACK_int(n)
    var nr = __LAPACK_int(nrhs)
    var ac = [Double](repeating: 0.0, count: n * n)
    var bc = [Double](repeating: 0.0, count: n * nrhs)
    var anorm = 0.0
    for j in 0..<n {
        var scol = 0.0
        for i in 0..<n {
            let v = x[i][j]
            ac[j * n + i] = v
            scol += abs(v)
        }
        if scol > anorm { anorm = scol }
    }
    for c in 0..<nrhs {
        for i in 0..<n { bc[c * n + i] = rhs[i * nrhs + c] }
    }
    var ipiv = [__LAPACK_int](repeating: 0, count: n)
    var info: __LAPACK_int = 0
    dgetrf_(&ni, &ni, &ac, &ni, &ipiv, &info)
    if info == 0 && anorm > 0.0 {
        var rcond = 0.0
        var work = [Double](repeating: 0.0, count: max(1, 4 * n))
        var iwork = [__LAPACK_int](repeating: 0, count: max(1, n))
        var normC: CChar = 49
        var infoCon: __LAPACK_int = 0
        dgecon_(&normC, &ni, &ac, &ni, &anorm, &rcond, &work, &iwork, &infoCon)
        if infoCon == 0 && rcond.isFinite && rcond >= 1e-15 {
            var trans: CChar = 78
            dgetrs_(&trans, &ni, &nr, &ac, &ni, &ipiv, &bc, &ni, &info)
            if info == 0 {
                var sol = [Double](repeating: 0.0, count: n * nrhs)
                for i in 0..<n {
                    for c in 0..<nrhs { sol[i * nrhs + c] = bc[c * n + i] }
                }
                return sol
            }
        }
    }
    #endif
    return resoudreLuRepliHumalis(x, rhs, nrhs)
}

/** « resoudre systeme a et b » (second membre vecteur). */
func resoudreSystemeHumalis(_ a: [[Double]], _ b: [Double]) -> [Double] {
    let x = matriceCarreeHumalis("resoudre systeme", a)
    let n = x.count
    guard b.count == n else {
        fatalError("« resoudre systeme » : la matrice a \(plurielHumalis(n, "ligne")), le second membre en a \(b.count) ; il en faut autant.")
    }
    for v in b where !v.isFinite {
        fatalError("« resoudre systeme » calcule avec un nombre ; \(formaterNombre(v)) n'en est pas un.")
    }
    guard let sol = resoudreCommunHumalis(x, b, 1) else {
        fatalError("« resoudre systeme » : ce système n'a pas de solution unique (la matrice n'est pas inversible).")
    }
    let grand = n > 256
    return sol.map { grand ? douzeChiffresRapideHumalis($0) : douzeChiffresExactHumalis($0) }
}

/** « resoudre systeme a et b » (second membre matrice). */
func resoudreSystemeMatriceHumalis(_ a: [[Double]], _ b: [[Double]]) -> [[Double]] {
    let x = matriceCarreeHumalis("resoudre systeme", a)
    let mb = matriceLueHumalis("resoudre systeme", b)
    let n = x.count
    guard mb.count == n else {
        fatalError("« resoudre systeme » : la matrice a \(plurielHumalis(n, "ligne")), le second membre en a \(mb.count) ; il en faut autant.")
    }
    let nrhs = mb[0].count
    let rhs = aplatirMatriceHumalis(mb)
    guard let sol = resoudreCommunHumalis(x, rhs, nrhs) else {
        fatalError("« resoudre systeme » : ce système n'a pas de solution unique (la matrice n'est pas inversible).")
    }
    var out = Array(repeating: Array(repeating: 0.0, count: nrhs), count: n)
    let grand = n * nrhs > 256
    for c in 0..<nrhs {
        for i in 0..<n {
            let v = sol[i * nrhs + c]
            out[i][c] = grand ? douzeChiffresRapideHumalis(v) : douzeChiffresExactHumalis(v)
        }
    }
    return out
}

/** « decomposition lu de m » : A = P * L * U. */
func decompositionLuHumalis(_ a: [[Double]]) -> (l: [[Double]], u: [[Double]], p: [[Double]]) {
    let x = matriceLueHumalis("decomposition lu de", a)
    let m = x.count
    let n = x[0].count
    let k = min(m, n)
    var perm = Array(0..<m)
    var lPlat = [Double](repeating: 0.0, count: m * k)
    var uPlat = [Double](repeating: 0.0, count: k * n)
    var faitBlas = false
    #if canImport(Accelerate)
    var mi = __LAPACK_int(m)
    var ni = __LAPACK_int(n)
    var ac = [Double](repeating: 0.0, count: m * n)
    for j in 0..<n { for i in 0..<m { ac[j * m + i] = x[i][j] } }
    var ipiv = [__LAPACK_int](repeating: 0, count: max(1, k))
    var info: __LAPACK_int = 0
    dgetrf_(&mi, &ni, &ac, &mi, &ipiv, &info)
    if info >= 0 {
        for j in 0..<k {
            let p = Int(ipiv[j]) - 1
            if p != j && p >= 0 && p < m { perm.swapAt(j, p) }
        }
        for i in 0..<m {
            for j in 0..<k { lPlat[i * k + j] = i == j ? 1.0 : (i > j ? ac[j * m + i] : 0.0) }
        }
        for i in 0..<k {
            for j in i..<n { uPlat[i * n + j] = ac[j * m + i] }
        }
        faitBlas = true
    }
    #endif
    if !faitBlas {
        var w = aplatirMatriceHumalis(x)
        for j in 0..<k {
            var piv = j
            var valMax = abs(w[j * n + j])
            if j + 1 < m {
                for i in (j + 1)..<m {
                    let av = abs(w[i * n + j])
                    if av > valMax { valMax = av; piv = i }
                }
            }
            if piv != j {
                for c in 0..<n { w.swapAt(j * n + c, piv * n + c) }
                perm.swapAt(j, piv)
            }
            let diag = w[j * n + j]
            if diag != 0.0 && j + 1 < m {
                for i in (j + 1)..<m {
                    let f = w[i * n + j] / diag
                    w[i * n + j] = f
                    if j + 1 < n {
                        for c in (j + 1)..<n { w[i * n + c] -= f * w[j * n + c] }
                    }
                }
            }
        }
        for i in 0..<m {
            for j in 0..<k { lPlat[i * k + j] = i == j ? 1.0 : (i > j ? w[i * n + j] : 0.0) }
        }
        for i in 0..<k {
            for j in i..<n { uPlat[i * n + j] = w[i * n + j] }
        }
    }
    var pMat = Array(repeating: Array(repeating: 0.0, count: m), count: m)
    for i in 0..<m { pMat[perm[i]][i] = 1.0 }
    arrondiPlatRectHumalis(&lPlat, m, k)
    arrondiPlatRectHumalis(&uPlat, k, n)
    return (reconstruireMatriceHumalis(lPlat, m, k), reconstruireMatriceHumalis(uPlat, k, n), pMat)
}

private func arrondiPlatRectHumalis(_ plat: inout [Double], _ lignes: Int, _ colonnes: Int) {
    var maxLigne = [Double](repeating: 0.0, count: lignes)
    var maxColonne = [Double](repeating: 0.0, count: colonnes)
    for i in 0..<lignes {
        var ml = 0.0
        for j in 0..<colonnes {
            let ax = abs(plat[i * colonnes + j])
            if ax > ml { ml = ax }
            if ax > maxColonne[j] { maxColonne[j] = ax }
        }
        maxLigne[i] = ml
    }
    let grand = lignes * colonnes > 256
    for i in 0..<lignes {
        let ml = maxLigne[i]
        for j in 0..<colonnes {
            let idx = i * colonnes + j
            let ref = min(ml, maxColonne[j])
            let v = plat[idx]
            plat[idx] = abs(v) <= ref * 1e-13 ? 0.0 : (grand ? douzeChiffresRapideHumalis(v) : douzeChiffresExactHumalis(v))
        }
    }
}

/** « decomposition qr de m » : A = Q * R (mode réduit, diagonale de R >= 0). */
func decompositionQrHumalis(_ a: [[Double]]) -> (q: [[Double]], r: [[Double]]) {
    let x = matriceLueHumalis("decomposition qr de", a)
    let m = x.count
    let n = x[0].count
    let k = min(m, n)
    var qMat = Array(repeating: Array(repeating: 0.0, count: k), count: m)
    var rPlat = [Double](repeating: 0.0, count: k * n)
    var faitBlas = false
    #if canImport(Accelerate)
    var mi = __LAPACK_int(m)
    var ni = __LAPACK_int(n)
    var ki = __LAPACK_int(k)
    var ac = [Double](repeating: 0.0, count: m * n)
    for j in 0..<n { for i in 0..<m { ac[j * m + i] = x[i][j] } }
    var tau = [Double](repeating: 0.0, count: max(1, k))
    var info: __LAPACK_int = 0
    var lwork: __LAPACK_int = -1
    var wopt = 0.0
    dgeqrf_(&mi, &ni, &ac, &mi, &tau, &wopt, &lwork, &info)
    if info == 0 {
        lwork = max(1, __LAPACK_int(wopt))
        var work = [Double](repeating: 0.0, count: Int(lwork))
        dgeqrf_(&mi, &ni, &ac, &mi, &tau, &work, &lwork, &info)
    }
    if info == 0 {
        for i in 0..<k { for j in i..<n { rPlat[i * n + j] = ac[j * m + i] } }
        lwork = -1
        wopt = 0.0
        dorgqr_(&mi, &ki, &ki, &ac, &mi, &tau, &wopt, &lwork, &info)
        if info == 0 {
            lwork = max(1, __LAPACK_int(wopt))
            var work = [Double](repeating: 0.0, count: Int(lwork))
            dorgqr_(&mi, &ki, &ki, &ac, &mi, &tau, &work, &lwork, &info)
        }
        if info == 0 {
            for i in 0..<m { for j in 0..<k { qMat[i][j] = ac[j * m + i] } }
            faitBlas = true
        }
    }
    #endif
    if !faitBlas {
        var r = aplatirMatriceHumalis(x)
        var taus = [Double](repeating: 0.0, count: k)
        for j in 0..<k {
            var norm2 = 0.0
            for i in j..<m { norm2 += r[i * n + j] * r[i * n + j] }
            let norm = norm2.squareRoot()
            if norm == 0.0 { continue }
            let rjj = r[j * n + j]
            let alpha = rjj >= 0.0 ? -norm : norm
            let v0 = rjj - alpha
            let tau = -v0 / alpha
            taus[j] = tau
            r[j * n + j] = alpha
            if j + 1 < m { for i in (j + 1)..<m { r[i * n + j] /= v0 } }
            if j + 1 < n {
                for c in (j + 1)..<n {
                    var dot = r[j * n + c]
                    if j + 1 < m { for i in (j + 1)..<m { dot += r[i * n + j] * r[i * n + c] } }
                    dot *= tau
                    r[j * n + c] -= dot
                    if j + 1 < m { for i in (j + 1)..<m { r[i * n + c] -= dot * r[i * n + j] } }
                }
            }
        }
        for i in 0..<k { qMat[i][i] = 1.0 }
        for j in stride(from: k - 1, through: 0, by: -1) {
            let tau = taus[j]
            if tau == 0.0 { continue }
            for c in j..<k {
                var dot = qMat[j][c]
                if j + 1 < m { for i in (j + 1)..<m { dot += r[i * n + j] * qMat[i][c] } }
                dot *= tau
                qMat[j][c] -= dot
                if j + 1 < m { for i in (j + 1)..<m { qMat[i][c] -= dot * r[i * n + j] } }
            }
        }
        for i in 0..<k { for j in i..<n { rPlat[i * n + j] = r[i * n + j] } }
    }
    for j in 0..<k {
        if rPlat[j * n + j] < 0.0 {
            for i in 0..<m { qMat[i][j] = -qMat[i][j] }
            for c in j..<n { rPlat[j * n + c] = -rPlat[j * n + c] }
        }
    }
    arrondiPlatRectHumalis(&rPlat, k, n)
    for i in 0..<k { for j in 0..<i { rPlat[i * n + j] = 0.0 } }
    arrondiUnitaireHumalis(&qMat)
    return (qMat, reconstruireMatriceHumalis(rPlat, k, n))
}

/** « decomposition cholesky de m » : L triangulaire inférieure telle que L * L^T = m. */
func decompositionCholeskyHumalis(_ a: [[Double]]) -> [[Double]] {
    let x = matriceCarreeHumalis("decomposition cholesky de", a)
    let n = x.count
    for i in 0..<n {
        if i + 1 < n {
            for j in (i + 1)..<n {
                let ref = max(1.0, max(abs(x[i][j]), abs(x[j][i])))
                if abs(x[i][j] - x[j][i]) > 1e-10 * ref {
                    fatalError("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.")
                }
            }
        }
    }
    var lPlat = [Double](repeating: 0.0, count: n * n)
    #if canImport(Accelerate)
    var ni = __LAPACK_int(n)
    var ac = [Double](repeating: 0.0, count: n * n)
    for j in 0..<n { for i in 0..<n { ac[j * n + i] = x[i][j] } }
    var uplo: CChar = 76
    var info: __LAPACK_int = 0
    dpotrf_(&uplo, &ni, &ac, &ni, &info)
    if info != 0 {
        fatalError("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.")
    }
    for i in 0..<n {
        let d = ac[i * n + i]
        if !(d > 0.0) || d * d <= 1e-15 * x[i][i] {
            fatalError("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.")
        }
        for j in 0...i { lPlat[i * n + j] = ac[j * n + i] }
    }
    #else
    for i in 0..<n {
        for j in 0..<i {
            var s = x[i][j]
            for k in 0..<j { s -= lPlat[i * n + k] * lPlat[j * n + k] }
            lPlat[i * n + j] = s / lPlat[j * n + j]
        }
        var d = x[i][i]
        for k in 0..<i { d -= lPlat[i * n + k] * lPlat[i * n + k] }
        if !(d > 0.0) || d <= 1e-15 * x[i][i] {
            fatalError("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.")
        }
        lPlat[i * n + i] = d.squareRoot()
    }
    #endif
    arrondiPlatRectHumalis(&lPlat, n, n)
    for i in 0..<n { if i + 1 < n { for j in (i + 1)..<n { lPlat[i * n + j] = 0.0 } } }
    return reconstruireMatriceHumalis(lPlat, n, n)
}

private struct BlocEigenHumalis {
    var re: Double
    var im: Double
    var paire: Bool
    var u: [Double]
    var w: [Double]
}

private func calculerEigenBrutHumalis(_ x: [[Double]], _ avecVecteurs: Bool) -> ([(reelle: Double, imaginaire: Double)], [[Double]]) {
    let n = x.count
    var maxA = 0.0
    for lig in x { for v in lig { if abs(v) > maxA { maxA = abs(v) } } }
    var sym = true
    for i in 0..<n where sym {
        if i + 1 < n {
            for j in (i + 1)..<n {
                if abs(x[i][j] - x[j][i]) > 1e-14 * (maxA > 0.0 ? maxA : 1.0) { sym = false; break }
            }
        }
    }
    var wr = [Double](repeating: 0.0, count: n)
    var wi = [Double](repeating: 0.0, count: n)
    var vPlat = avecVecteurs ? [Double](repeating: 0.0, count: n * n) : []
    #if canImport(Accelerate)
    var ni = __LAPACK_int(n)
    var ac = [Double](repeating: 0.0, count: n * n)
    for j in 0..<n { for i in 0..<n { ac[j * n + i] = x[i][j] } }
    var info: __LAPACK_int = 0
    var lwork: __LAPACK_int = -1
    var wopt = 0.0
    if sym {
        var jobz: CChar = avecVecteurs ? 86 : 78
        var uplo: CChar = 76
        dsyev_(&jobz, &uplo, &ni, &ac, &ni, &wr, &wopt, &lwork, &info)
        lwork = max(1, __LAPACK_int(wopt))
        var work = [Double](repeating: 0.0, count: Int(lwork))
        dsyev_(&jobz, &uplo, &ni, &ac, &ni, &wr, &work, &lwork, &info)
        if avecVecteurs {
            for i in 0..<n { for k in 0..<n { vPlat[i * n + k] = ac[k * n + i] } }
        }
    } else {
        var jobvl: CChar = 78
        var jobvr: CChar = avecVecteurs ? 86 : 78
        var ldvl: __LAPACK_int = 1
        var ldvr: __LAPACK_int = avecVecteurs ? ni : 1
        var vl = [Double](repeating: 0.0, count: 1)
        var vr = [Double](repeating: 0.0, count: avecVecteurs ? n * n : 1)
        dgeev_(&jobvl, &jobvr, &ni, &ac, &ni, &wr, &wi, &vl, &ldvl, &vr, &ldvr, &wopt, &lwork, &info)
        lwork = max(1, __LAPACK_int(wopt))
        var work = [Double](repeating: 0.0, count: Int(lwork))
        dgeev_(&jobvl, &jobvr, &ni, &ac, &ni, &wr, &wi, &vl, &ldvl, &vr, &ldvr, &work, &lwork, &info)
        if avecVecteurs {
            for i in 0..<n { for k in 0..<n { vPlat[i * n + k] = vr[k * n + i] } }
        }
    }
    #endif
    var echelle = normeInfMatriceHumalis(aplatirMatriceHumalis(x), n)
    for k in 0..<n {
        let md = hypot(wr[k], wi[k])
        if md > echelle { echelle = md }
    }
    let seuil = echelle * 1e-12
    var blocs: [BlocEigenHumalis] = []
    var k = 0
    while k < n {
        let re = abs(wr[k]) <= seuil ? 0.0 : douzeChiffresExactHumalis(wr[k])
        let im = abs(wi[k]) <= seuil ? 0.0 : douzeChiffresExactHumalis(wi[k])
        if im != 0.0 && k + 1 < n {
            let imPos = abs(im)
            let re2 = abs(wr[k + 1]) <= seuil ? 0.0 : douzeChiffresExactHumalis(wr[k + 1])
            let reMoy = douzeChiffresExactHumalis((re + re2) / 2.0)
            let reFin = abs(reMoy) <= seuil ? 0.0 : reMoy
            var u = [Double](repeating: 0.0, count: n)
            var w = [Double](repeating: 0.0, count: n)
            if avecVecteurs {
                let signeIm = wi[k] < 0.0 ? -1.0 : 1.0
                var n2 = 0.0
                for i in 0..<n {
                    u[i] = vPlat[i * n + k]
                    w[i] = signeIm * vPlat[i * n + (k + 1)]
                    n2 += u[i] * u[i] + w[i] * w[i]
                }
                let nr = n2.squareRoot()
                if nr > 0.0 { for i in 0..<n { u[i] /= nr; w[i] /= nr } }
                var maxMod = 0.0
                for i in 0..<n { let md = hypot(u[i], w[i]); if md > maxMod { maxMod = md } }
                if maxMod > 0.0 {
                    var idx = 0
                    for i in 0..<n { if hypot(u[i], w[i]) >= maxMod * (1.0 - 1e-9) { idx = i; break } }
                    let md = hypot(u[idx], w[idx])
                    let c = u[idx] / md, s = w[idx] / md
                    for i in 0..<n {
                        let ui = u[i], wi_ = w[i]
                        u[i] = c * ui + s * wi_
                        w[i] = -s * ui + c * wi_
                    }
                }
            }
            blocs.append(BlocEigenHumalis(re: reFin, im: imPos, paire: true, u: u, w: w))
            k += 2
        } else {
            var u = [Double](repeating: 0.0, count: n)
            if avecVecteurs {
                var n2 = 0.0
                for i in 0..<n { u[i] = vPlat[i * n + k]; n2 += u[i] * u[i] }
                let nr = n2.squareRoot()
                if nr > 0.0 { for i in 0..<n { u[i] /= nr } }
                var maxAbs = 0.0
                for i in 0..<n { if abs(u[i]) > maxAbs { maxAbs = abs(u[i]) } }
                if maxAbs > 0.0 {
                    var idx = 0
                    for i in 0..<n { if abs(u[i]) >= maxAbs * (1.0 - 1e-9) { idx = i; break } }
                    if u[idx] < 0.0 { for i in 0..<n { u[i] = -u[i] } }
                }
            }
            blocs.append(BlocEigenHumalis(re: re, im: 0.0, paire: false, u: u, w: []))
            k += 1
        }
    }
    blocs.sort { $0.re != $1.re ? $0.re > $1.re : $0.im > $1.im }
    var valeurs: [(reelle: Double, imaginaire: Double)] = []
    var vecteurs = avecVecteurs ? Array(repeating: Array(repeating: 0.0, count: n), count: n) : []
    var col = 0
    for bl in blocs {
        if bl.paire {
            valeurs.append((bl.re, bl.im))
            valeurs.append((bl.re, -bl.im))
            if avecVecteurs {
                for i in 0..<n { vecteurs[i][col] = bl.u[i]; vecteurs[i][col + 1] = bl.w[i] }
            }
            col += 2
        } else {
            valeurs.append((bl.re, 0.0))
            if avecVecteurs {
                for i in 0..<n { vecteurs[i][col] = bl.u[i] }
            }
            col += 1
        }
    }
    if avecVecteurs { arrondiUnitaireHumalis(&vecteurs) }
    return (valeurs, vecteurs)
}

/** « valeurs propres de m » : liste de (reelle, imaginaire). */
func valeursPropresHumalis(_ a: [[Double]]) -> [(reelle: Double, imaginaire: Double)] {
    let x = matriceCarreeHumalis("valeurs propres de", a)
    return calculerEigenBrutHumalis(x, false).0
}

/** « vecteurs propres de m » : (valeurs, vecteurs). */
func vecteursPropresHumalis(_ a: [[Double]]) -> (valeurs: [(reelle: Double, imaginaire: Double)], vecteurs: [[Double]]) {
    let x = matriceCarreeHumalis("vecteurs propres de", a)
    let r = calculerEigenBrutHumalis(x, true)
    return (r.0, r.1)
}

/** « decomposition svd de m » : A = U * diag(valeurs) * Vt (mode économique). */
func decompositionSvdHumalis(_ a: [[Double]]) -> (u: [[Double]], valeurs: [Double], vt: [[Double]]) {
    let x = matriceLueHumalis("decomposition svd de", a)
    let m = x.count
    let n = x[0].count
    let k = min(m, n)
    var uMat = Array(repeating: Array(repeating: 0.0, count: k), count: m)
    var vtMat = Array(repeating: Array(repeating: 0.0, count: n), count: k)
    var s = [Double](repeating: 0.0, count: k)
    #if canImport(Accelerate)
    var mi = __LAPACK_int(m)
    var ni = __LAPACK_int(n)
    var ki = __LAPACK_int(k)
    var ac = [Double](repeating: 0.0, count: m * n)
    for j in 0..<n { for i in 0..<m { ac[j * m + i] = x[i][j] } }
    var uc = [Double](repeating: 0.0, count: m * k)
    var vtc = [Double](repeating: 0.0, count: k * n)
    var jobu: CChar = 83
    var jobvt: CChar = 83
    var info: __LAPACK_int = 0
    var lwork: __LAPACK_int = -1
    var wopt = 0.0
    dgesvd_(&jobu, &jobvt, &mi, &ni, &ac, &mi, &s, &uc, &mi, &vtc, &ki, &wopt, &lwork, &info)
    lwork = max(1, __LAPACK_int(wopt))
    var work = [Double](repeating: 0.0, count: Int(lwork))
    dgesvd_(&jobu, &jobvt, &mi, &ni, &ac, &mi, &s, &uc, &mi, &vtc, &ki, &work, &lwork, &info)
    for i in 0..<m { for j in 0..<k { uMat[i][j] = uc[j * m + i] } }
    for i in 0..<k { for j in 0..<n { vtMat[i][j] = vtc[j * k + i] } }
    #endif
    for j in 0..<k {
        var maxAbs = 0.0
        for i in 0..<m { if abs(uMat[i][j]) > maxAbs { maxAbs = abs(uMat[i][j]) } }
        if maxAbs > 0.0 {
            var idx = 0
            for i in 0..<m { if abs(uMat[i][j]) >= maxAbs * (1.0 - 1e-9) { idx = i; break } }
            if uMat[idx][j] < 0.0 {
                for i in 0..<m { uMat[i][j] = -uMat[i][j] }
                for c in 0..<n { vtMat[j][c] = -vtMat[j][c] }
            }
        }
    }
    let sMax = s.first ?? 0.0
    for j in 0..<k {
        s[j] = abs(s[j]) <= sMax * 1e-13 ? 0.0 : douzeChiffresExactHumalis(s[j])
    }
    arrondiUnitaireHumalis(&uMat)
    arrondiUnitaireHumalis(&vtMat)
    return (uMat, s, vtMat)
}
`;
