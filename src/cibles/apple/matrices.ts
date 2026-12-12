/**
 * Humalis/Matrices.swift : les matrices (niveau 5) pour la cible Apple, accélérées par Accelerate
 * (BLAS cblas_dgemm, vDSP_dotprD, LAPACK dgetrf_ / dgecon_ / dgetri_), avec repli Swift pur si
 * Accelerate n'est pas disponible. Émis uniquement dans les projets qui utilisent des matrices ou
 * le produit scalaire.
 */
import { variantesQuiLevent } from './bibliotheque.js';
import { ALGEBRE_SWIFT_BASE } from './algebre.js';

const MATRICES_SWIFT_BASE = String.raw`// Produit par Humalis : les matrices (niveau 5), accélérées par Accelerate (BLAS, LAPACK, vDSP).
import Foundation
#if canImport(Accelerate)
import Accelerate
#endif

private func plurielHumalis(_ n: Int, _ mot: String) -> String {
    "\(n) \(mot)\(n > 1 ? "s" : "")"
}

private func tailleMatriceHumalis(_ m: [[Double]]) -> String {
    "\(m.count) × \(m.first?.count ?? 0)"
}

private func aplatirMatriceHumalis(_ m: [[Double]]) -> [Double] {
    let lignes = m.count
    let colonnes = m[0].count
    var plat = [Double](repeating: 0, count: lignes * colonnes)
    plat.withUnsafeMutableBufferPointer { dst in
        guard let base = dst.baseAddress else { return }
        for i in 0..<lignes {
            m[i].withUnsafeBufferPointer { src in
                if let s = src.baseAddress {
                    base.advanced(by: i * colonnes).update(from: s, count: colonnes)
                }
            }
        }
    }
    return plat
}

private func reconstruireMatriceHumalis(_ plat: [Double], _ lignes: Int, _ colonnes: Int) -> [[Double]] {
    var resultat: [[Double]] = []
    resultat.reserveCapacity(lignes)
    for i in 0..<lignes {
        let debut = i * colonnes
        resultat.append(Array(plat[debut..<(debut + colonnes)]))
    }
    return resultat
}

private func normeInfMatriceHumalis(_ plat: [Double], _ n: Int) -> Double {
    var maxLigne = 0.0
    for i in 0..<n {
        var somme = 0.0
        let debut = i * n
        for j in 0..<n { somme += abs(plat[debut + j]) }
        if somme > maxLigne { maxLigne = somme }
    }
    return maxLigne
}

private let puissancesDixHumalis: [Double] = [
    1e0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11,
    1e12, 1e13, 1e14, 1e15, 1e16, 1e17, 1e18, 1e19, 1e20, 1e21, 1e22
]

/** Arrondi décimal à 12 chiffres significatifs (nettoyage à 14 chiffres puis moitié en s'éloignant de zéro). */
private func douzeChiffresExactHumalis(_ x: Double) -> Double {
    if !x.isFinite || x == 0 { return x == 0 ? 0 : x }
    let t = String(format: "%.30e", abs(x))
    guard let idxE = t.firstIndex(of: "e") else { return x }
    var chiffres: [UInt8] = []
    chiffres.reserveCapacity(32)
    for b in t[..<idxE].utf8 where b >= 48 && b <= 57 { chiffres.append(b) }
    var exposant = Int(t[t.index(after: idxE)...]) ?? 0
    if chiffres.count <= 12 { return x }
    if chiffres.count > 14 && chiffres[14] >= 53 {
        var i = 13
        while i >= 0 && chiffres[i] == 57 {
            chiffres[i] = 48
            i -= 1
        }
        if i >= 0 {
            chiffres[i] += 1
        } else {
            chiffres.insert(49, at: 0)
            exposant += 1
        }
    }
    var garde = Array(chiffres[0..<12])
    if chiffres[12] >= 53 {
        var i = 11
        while i >= 0 && garde[i] == 57 {
            garde[i] = 48
            i -= 1
        }
        if i >= 0 {
            garde[i] += 1
        } else {
            garde.insert(49, at: 0)
            garde.removeLast()
            exposant += 1
        }
    }
    let mantisse = String(decoding: garde, as: UTF8.self)
    let signe = x < 0 ? "-" : ""
    let s = "\(signe)\(mantisse.prefix(1)).\(mantisse.dropFirst())e\(exposant)"
    let r = Double(s) ?? x
    return r == 0 ? 0 : r
}

private func douzeChiffresRapideHumalis(_ x: Double) -> Double {
    if !x.isFinite || x == 0 { return x == 0 ? 0 : x }
    let ax = abs(x)
    let exp10 = Int(floor(log10(ax)))
    let k = 11 - exp10
    if k < -22 || k > 22 { return douzeChiffresExactHumalis(x) }
    let r: Double
    if k >= 0 {
        let p = puissancesDixHumalis[k]
        let y = ax * p
        if abs(y - floor(y) - 0.5) < 6e-3 || y >= 1e12 - 1.0 { return douzeChiffresExactHumalis(x) }
        r = y.rounded() / p
    } else {
        let p = puissancesDixHumalis[-k]
        let y = ax / p
        if abs(y - floor(y) - 0.5) < 6e-3 || y >= 1e12 - 1.0 { return douzeChiffresExactHumalis(x) }
        r = y.rounded() * p
    }
    return r == 0 ? 0 : (x < 0 ? -r : r)
}

private func tousEntiersHumalis(_ v: [Double]) -> Bool {
    v.allSatisfy { $0 == trunc($0) }
}

private func arrondiResultatMatriceHumalis(_ x: Double, _ entiers: Bool, _ rapide: Bool) -> Double {
    if !x.isFinite || x == 0 { return x == 0 ? 0 : x }
    if entiers && x == trunc(x) && abs(x) <= 9007199254740991.0 { return x }
    return rapide ? douzeChiffresRapideHumalis(x) : douzeChiffresExactHumalis(x)
}

/** Arrondit les résultats de l'inverse à plat (même règle que JavaScript : 0 sous min(maxLigne, maxColonne) * 1e-13, puis 12 chiffres significatifs). */
private func arrondiPlatHumalis(_ plat: inout [Double], _ n: Int) {
    let total = plat.count
    var maxLigne = [Double](repeating: 0, count: n)
    var maxColonne = [Double](repeating: 0, count: n)
    for i in 0..<n {
        let base = i * n
        var ml = 0.0
        for j in 0..<n {
            let ax = abs(plat[base + j])
            if ax > ml { ml = ax }
            if ax > maxColonne[j] { maxColonne[j] = ax }
        }
        maxLigne[i] = ml
    }
    if total <= 256 {
        for i in 0..<n {
            let base = i * n
            let ml = maxLigne[i]
            for j in 0..<n {
                let v = plat[base + j]
                let ref = ml < maxColonne[j] ? ml : maxColonne[j]
                plat[base + j] = abs(v) <= ref * 1e-13 ? 0 : douzeChiffresExactHumalis(v)
            }
        }
    } else {
        for i in 0..<n {
            let base = i * n
            let ml = maxLigne[i]
            for j in 0..<n {
                let v = plat[base + j]
                let ref = ml < maxColonne[j] ? ml : maxColonne[j]
                plat[base + j] = abs(v) <= ref * 1e-13 ? 0 : douzeChiffresRapideHumalis(v)
            }
        }
    }
}

/** a·d − b·c pour des entiers : les restes des deux multiplications sont repris, la différence ne se perd pas. */
private func mineurEntierHumalis(_ a: Double, _ b: Double, _ c: Double, _ d: Double) -> Double {
    let bc = b * c
    return (-bc).addingProduct(a, d) + bc.addingProduct(-b, c)
}

/** Déterminant par la méthode de Bareiss (exacte sur les petites matrices entières, identique à JavaScript). */
private func bareissHumalis(_ a: [[Double]], _ entiers: Bool) -> Double {
    var m = a
    let n = m.count
    var signe = 1.0
    var precedent = 1.0
    for k in 0..<(n - 1) {
        if m[k][k] == 0 {
            guard let r = ((k + 1)..<n).first(where: { m[$0][k] != 0 }) else { return 0 }
            m.swapAt(k, r)
            signe = -signe
        }
        for i in (k + 1)..<n {
            for j in (k + 1)..<n { m[i][j] = (m[i][j] * m[k][k] - m[i][k] * m[k][j]) / precedent }
        }
        precedent = m[k][k]
    }
    let d = signe * m[n - 1][n - 1]
    return arrondiResultatMatriceHumalis(d, entiers, false)
}

/** Ancien chemin exact (Bareiss + Gauss-Jordan + arrondi) pour les cas rares mal équilibrés ou singuliers ; nil si non inversible. */
private func inverseClassiqueHumalis(_ x: [[Double]], _ pivotNulLu: Bool) -> [[Double]]? {
    let n = x.count
    let entiers = x.allSatisfy { $0.allSatisfy { $0 == trunc($0) } }
    let det = bareissHumalis(x, entiers)
    if det == 0 || (pivotNulLu && !det.isFinite) { return nil }
    var m = (0..<n).map { i in x[i] + (0..<n).map { j in i == j ? 1.0 : 0.0 } }
    for k in 0..<n {
        let pivot = (k..<n).max(by: { abs(m[$0][k]) < abs(m[$1][k]) }) ?? k
        m.swapAt(k, pivot)
        let p = m[k][k]
        if p == 0 { return nil }
        m[k] = m[k].map { $0 / p }
        for i in 0..<n where i != k && m[i][k] != 0 {
            let f = m[i][k]
            m[i] = (0..<(2 * n)).map { j in m[i][j] - f * m[k][j] }
        }
    }
    var plat = [Double](repeating: 0, count: n * n)
    for i in 0..<n { for j in 0..<n { plat[i * n + j] = m[i][n + j] } }
    arrondiPlatHumalis(&plat, n)
    return reconstruireMatriceHumalis(plat, n, n)
}

/** Produit des pivots diagonaux d'une factorisation LU sans débordement ni perte de précision intermédiaire. */
private func produitDiagonaleLuHumalis(_ u: [Double], _ n: Int, _ signe: Double, _ entiers: Bool) -> Double {
    var mantisse = signe
    var exposant = 0
    for i in 0..<n {
        let d = u[i * n + i]
        if d == 0 { return 0 }
        if !d.isFinite { return d * mantisse }
        let e1 = d.exponent
        let m1 = Double(sign: d.sign, exponent: 0, significand: d.significand)
        let prod = mantisse * m1
        exposant += e1 + prod.exponent
        mantisse = Double(sign: prod.sign, exponent: 0, significand: prod.significand)
    }
    let res = scalbn(mantisse, exposant)
    return arrondiResultatMatriceHumalis(res, entiers, false)
}

/** Repli Swift pur : factorisation LU sur place avec pivotage partiel. */
private func luRepliHumalis(_ plat: inout [Double], _ n: Int) -> (ok: Bool, perm: [Int], signe: Double, minPivot: Double, maxPivot: Double) {
    var perm = Array(0..<n)
    var signe = 1.0
    var minP = Double.infinity
    var maxP = 0.0
    for k in 0..<n {
        var pivot = k
        var best = abs(plat[k * n + k])
        if k + 1 < n {
            for i in (k + 1)..<n {
                let v = abs(plat[i * n + k])
                if v > best { best = v; pivot = i }
            }
        }
        if best == 0 { return (false, perm, 0, 0, maxP) }
        if best < minP { minP = best }
        if best > maxP { maxP = best }
        if pivot != k {
            for j in 0..<n { plat.swapAt(k * n + j, pivot * n + j) }
            perm.swapAt(k, pivot)
            signe = -signe
        }
        let piv = plat[k * n + k]
        if k + 1 < n {
            for i in (k + 1)..<n {
                let f = plat[i * n + k] / piv
                plat[i * n + k] = f
                if f == 0 { continue }
                for j in (k + 1)..<n { plat[i * n + j] -= f * plat[k * n + j] }
            }
        }
    }
    return (true, perm, signe, minP, maxP)
}

/** La matrice lue, vérifiée : au moins une ligne, au moins un nombre fini, des lignes de même longueur. */
func matriceLueHumalis(_ mot: String, _ m: [[Double]]) -> [[Double]] {
    guard let premiere = m.first, !premiere.isEmpty else { fatalError("« \(mot) » lit une matrice d'au moins une ligne d'au moins un nombre (matrice [[1, 2], [3, 4]]).") }
    guard m.allSatisfy({ $0.count == premiere.count }) else {
        fatalError("« \(mot) » : chaque ligne d'une matrice a autant de nombres ; ici \(m.map { String($0.count) }.joined(separator: ", ")).")
    }
    for ligne in m {
        for x in ligne where !x.isFinite {
            fatalError("« \(mot) » calcule avec un nombre ; cette valeur n'en est pas un.")
        }
    }
    return m
}

/** « matrice [[1, 2], [3, 4]] ». */
func matriceHumalis(_ m: [[Double]]) -> [[Double]] {
    matriceLueHumalis("matrice", m)
}

/** « a fois b » : le produit de deux matrices (BLAS cblas_dgemm via Accelerate). */
func produitMatricesHumalis(_ a: [[Double]], _ b: [[Double]]) -> [[Double]] {
    let x = matriceLueHumalis("fois", a)
    let y = matriceLueHumalis("fois", b)
    let m = x.count
    let k = x[0].count
    let n = y[0].count
    guard k == y.count else {
        fatalError("« a fois b » : la première matrice a \(plurielHumalis(k, "colonne")), la seconde \(plurielHumalis(y.count, "ligne")) ; il en faut autant.")
    }
    let platA = aplatirMatriceHumalis(x)
    let platB = aplatirMatriceHumalis(y)
    let entiers = tousEntiersHumalis(platA) && tousEntiersHumalis(platB)
    var platC = [Double](repeating: 0, count: m * n)
    #if canImport(Accelerate)
    cblas_dgemm(
        CblasRowMajor, CblasNoTrans, CblasNoTrans,
        __LAPACK_int(m), __LAPACK_int(n), __LAPACK_int(k),
        1.0,
        platA, __LAPACK_int(k),
        platB, __LAPACK_int(n),
        0.0,
        &platC, __LAPACK_int(n)
    )
    #else
    for i in 0..<m {
        for p in 0..<k {
            let aip = platA[i * k + p]
            if aip == 0 { continue }
            for j in 0..<n { platC[i * n + j] += aip * platB[p * n + j] }
        }
    }
    #endif
    let rapide = platC.count > 256
    for i in 0..<platC.count {
        platC[i] = arrondiResultatMatriceHumalis(platC[i], entiers, rapide)
    }
    return reconstruireMatriceHumalis(platC, m, n)
}

func ajoutMatricesHumalis(_ mot: String, _ a: [[Double]], _ b: [[Double]], _ signe: Double) -> [[Double]] {
    let x = matriceLueHumalis(mot, a)
    let y = matriceLueHumalis(mot, b)
    guard x.count == y.count, x[0].count == y[0].count else {
        fatalError("« \(mot) » réunit deux matrices de même taille ; ici \(tailleMatriceHumalis(x)) et \(tailleMatriceHumalis(y)).")
    }
    return (0..<x.count).map { i in (0..<x[0].count).map { j in x[i][j] + signe * y[i][j] } }
}

/** « a + b ». */
func additionMatricesHumalis(_ a: [[Double]], _ b: [[Double]]) -> [[Double]] {
    ajoutMatricesHumalis("+", a, b, 1)
}

/** « a - b ». */
func soustractionMatricesHumalis(_ a: [[Double]], _ b: [[Double]]) -> [[Double]] {
    ajoutMatricesHumalis("-", a, b, -1)
}

/** « 2 * a ». */
func echelleMatriceHumalis(_ k: Double, _ a: [[Double]]) -> [[Double]] {
    matriceLueHumalis("*", a).map { ligne in ligne.map { k * $0 } }
}

/** « transposee de a » : les lignes deviennent les colonnes. */
func transposeeHumalis(_ a: [[Double]]) -> [[Double]] {
    let x = matriceLueHumalis("transposee de", a)
    return (0..<x[0].count).map { j in x.map { $0[j] } }
}

func matriceCarreeHumalis(_ mot: String, _ a: [[Double]]) -> [[Double]] {
    let x = matriceLueHumalis(mot, a)
    guard x.count == x[0].count else {
        fatalError("« \(mot) » se calcule sur une matrice carrée ; celle-ci a \(plurielHumalis(x.count, "ligne")) et \(plurielHumalis(x[0].count, "colonne")).")
    }
    return x
}

/** « determinant de a » : Bareiss pour les petites matrices (exact sur entiers), LAPACK dgetrf_ au-delà. */
func determinantHumalis(_ a: [[Double]]) -> Double {
    let x = matriceCarreeHumalis("determinant de", a)
    let n = x.count
    let entiers = x.allSatisfy { $0.allSatisfy { $0 == trunc($0) } }
    if n == 1 { return arrondiResultatMatriceHumalis(x[0][0], entiers, false) }
    if n == 2 && entiers {
        let d = mineurEntierHumalis(x[0][0], x[0][1], x[1][0], x[1][1])
        if d.isFinite { return arrondiResultatMatriceHumalis(d, true, false) }
    }
    if n <= 12 {
        let d = bareissHumalis(x, entiers)
        if d.isFinite { return d }
    }
    var plat = aplatirMatriceHumalis(x)
    #if canImport(Accelerate)
    var nn = __LAPACK_int(n)
    var ipiv = [__LAPACK_int](repeating: 0, count: n)
    var info: __LAPACK_int = 0
    dgetrf_(&nn, &nn, &plat, &nn, &ipiv, &info)
    if info > 0 { return 0 }
    var signe = 1.0
    for i in 0..<n where ipiv[i] != __LAPACK_int(i + 1) { signe = -signe }
    return produitDiagonaleLuHumalis(plat, n, signe, entiers)
    #else
    let lu = luRepliHumalis(&plat, n)
    if !lu.ok { return 0 }
    return produitDiagonaleLuHumalis(plat, n, lu.signe, entiers)
    #endif
}

/** « matrice inverse de a » : LAPACK dgetrf_ / dgecon_ / dgetri_ via Accelerate, avec repli exact sur Bareiss/Gauss-Jordan pour les cas rares. */
func inverseMatriceHumalis(_ a: [[Double]]) -> [[Double]] {
    let x = matriceCarreeHumalis("matrice inverse de", a)
    let n = x.count
    if n == 1 {
        guard x[0][0] != 0 else { fatalError("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).") }
        return [[douzeChiffresExactHumalis(1.0 / x[0][0])]]
    }
    if n == 2 && tousEntiersHumalis(x[0]) && tousEntiersHumalis(x[1]) {
        let det = mineurEntierHumalis(x[0][0], x[0][1], x[1][0], x[1][1])
        guard det != 0 else { fatalError("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).") }
        if det.isFinite {
            return [[douzeChiffresExactHumalis(x[1][1] / det), douzeChiffresExactHumalis(-x[0][1] / det)],
                    [douzeChiffresExactHumalis(-x[1][0] / det), douzeChiffresExactHumalis(x[0][0] / det)]]
        }
    }
    var plat = aplatirMatriceHumalis(x)
    var anorm = normeInfMatriceHumalis(plat, n)
    guard anorm > 0 else { fatalError("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).") }
    #if canImport(Accelerate)
    var nn = __LAPACK_int(n)
    var ipiv = [__LAPACK_int](repeating: 0, count: n)
    var info: __LAPACK_int = 0
    dgetrf_(&nn, &nn, &plat, &nn, &ipiv, &info)
    if info == 0 {
        var norme: CChar = CChar(UInt8(ascii: "1"))
        var rcond = 0.0
        var workCon = [Double](repeating: 0, count: 4 * n)
        var iwork = [__LAPACK_int](repeating: 0, count: n)
        var infoCon: __LAPACK_int = 0
        dgecon_(&norme, &nn, &plat, &nn, &anorm, &rcond, &workCon, &iwork, &infoCon)
        if infoCon == 0, rcond.isFinite, rcond >= 1e-15 {
            var lwork: __LAPACK_int = -1
            var workOpt = 0.0
            dgetri_(&nn, &plat, &nn, &ipiv, &workOpt, &lwork, &info)
            lwork = (info == 0 && workOpt >= Double(n)) ? __LAPACK_int(workOpt) : nn
            var work = [Double](repeating: 0, count: Int(lwork))
            dgetri_(&nn, &plat, &nn, &ipiv, &work, &lwork, &info)
            if info == 0 {
                arrondiPlatHumalis(&plat, n)
                return reconstruireMatriceHumalis(plat, n, n)
            }
        }
    }
    guard let classique = inverseClassiqueHumalis(x, info > 0) else {
        fatalError("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).")
    }
    return classique
    #else
    if n <= 16 {
        guard let classique = inverseClassiqueHumalis(x, false) else {
            fatalError("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).")
        }
        return classique
    }
    let lu = luRepliHumalis(&plat, n)
    guard lu.ok, lu.maxPivot > 0, lu.minPivot / lu.maxPivot >= 1e-15 else {
        guard let classique = inverseClassiqueHumalis(x, !lu.ok) else {
            fatalError("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).")
        }
        return classique
    }
    var res = [Double](repeating: 0, count: n * n)
    var col = [Double](repeating: 0, count: n)
    for j in 0..<n {
        for i in 0..<n { col[i] = lu.perm[i] == j ? 1.0 : 0.0 }
        for i in 0..<n {
            var s = col[i]
            for k in 0..<i { s -= plat[i * n + k] * col[k] }
            col[i] = s
        }
        for i in stride(from: n - 1, through: 0, by: -1) {
            var s = col[i]
            if i + 1 < n {
                for k in (i + 1)..<n { s -= plat[i * n + k] * col[k] }
            }
            col[i] = s / plat[i * n + i]
            res[i * n + j] = col[i]
        }
    }
    arrondiPlatHumalis(&res, n)
    return reconstruireMatriceHumalis(res, n, n)
    #endif
}

/** « identite de 3 » : des 1 sur la diagonale, des 0 ailleurs. */
func identiteHumalis(_ taille: Double) -> [[Double]] {
    guard taille == taille.rounded(), taille >= 1, taille.isFinite else {
        fatalError("« identite de » : la taille est un nombre entier, au moins 1 ; \(formaterNombre(taille)) n'en est pas un.")
    }
    let n = Int(taille)
    return (0..<n).map { i in (0..<n).map { j in i == j ? 1.0 : 0.0 } }
}

/** « produit scalaire de u et v » (vDSP_dotprD via Accelerate). */
func produitScalaireHumalis(_ u: [Double], _ v: [Double]) -> Double {
    guard u.count == v.count else {
        fatalError("« produit scalaire de … et … » : les deux listes ont autant de nombres ; ici \(u.count) et \(v.count).")
    }
    for x in u where !x.isFinite { fatalError("« produit scalaire de » calcule avec un nombre ; cette valeur n'en est pas un.") }
    for x in v where !x.isFinite { fatalError("« produit scalaire de … et » calcule avec un nombre ; cette valeur n'en est pas un.") }
    if u.isEmpty { return 0 }
    let entiers = tousEntiersHumalis(u) && tousEntiersHumalis(v)
    #if canImport(Accelerate)
    var resultat = 0.0
    vDSP_dotprD(u, 1, v, 1, &resultat, vDSP_Length(u.count))
    return arrondiResultatMatriceHumalis(resultat, entiers, false)
    #else
    return arrondiResultatMatriceHumalis(zip(u, v).reduce(0.0) { $0 + $1.0 * $1.1 }, entiers, false)
    #endif
}

/** « element 1, 2 de a » : la ligne 1, la colonne 2. */
func elementMatriceHumalis(_ a: [[Double]], _ ligne: Double, _ colonne: Double) -> Double {
    let x = matriceLueHumalis("element … , … de", a)
    guard ligne == ligne.rounded(), colonne == colonne.rounded(), ligne >= 1, colonne >= 1, ligne <= Double(x.count), colonne <= Double(x[0].count) else {
        fatalError("« element \(formaterNombre(ligne)), \(formaterNombre(colonne)) de … » : la matrice a \(plurielHumalis(x.count, "ligne")) et \(plurielHumalis(x[0].count, "colonne")), à partir de 1.")
    }
    return x[Int(ligne) - 1][Int(colonne) - 1]
}
`;

export const MATRICES_SWIFT = MATRICES_SWIFT_BASE + ALGEBRE_SWIFT_BASE + variantesQuiLevent(MATRICES_SWIFT_BASE + ALGEBRE_SWIFT_BASE);
