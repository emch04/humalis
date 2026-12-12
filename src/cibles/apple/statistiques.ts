/**
 * Statistiques avancées (Z2.7) pour la cible Apple (Swift 6).
 * Les fonctions commencent en colonne 0 et se terminent par `}` en colonne 0
 * pour que `variantesQuiLevent` génère automatiquement les versions `…Essai(...) throws`.
 */
export const STATISTIQUES_SWIFT = String.raw`
// ─── Statistiques avancées (Z2.7) ───

internal func arrondirStatHumalis(_ x: Double) -> Double {
    if !x.isFinite || x == 0 { return 0 }
    let v = Double(String(format: "%.12g", locale: Locale(identifier: "en_US_POSIX"), x)) ?? x
    return v == 0 ? 0 : v
}

private func lgammaStatHumalis(_ z: Double) -> Double {
    let p: [Double] = [
        0.99999999999980993,
        676.5203681218851,
        -1259.1392167224028,
        771.32342877765313,
        -176.61502916214059,
        12.507343278686905,
        -0.13857109526572012,
        9.9843695780195716e-6,
        1.5056327351493116e-7,
    ]
    if z < 0.5 {
        return logarithmeExactHumalis(Double.pi / sinusExactHumalis(Double.pi * z)) - lgammaStatHumalis(1 - z)
    }
    let zz = z - 1
    var x = p[0]
    for i in 1..<p.count { x += p[i] / (zz + Double(i)) }
    let t = zz + 7.5
    return 0.5 * logarithmeExactHumalis(2 * Double.pi) + (zz + 0.5) * logarithmeExactHumalis(t) - t + logarithmeExactHumalis(x)
}

private func betacfStatHumalis(_ a: Double, _ b: Double, _ x: Double) -> Double {
    let fpmin = 1e-300
    let eps = 3e-15
    let qab = a + b
    let qap = a + 1
    let qam = a - 1
    var c = 1.0
    var d = 1.0 - (qab * x) / qap
    if abs(d) < fpmin { d = fpmin }
    d = 1.0 / d
    var h = d
    for m in 1...200 {
        let dm = Double(m)
        let m2 = 2.0 * dm
        var aa = (dm * (b - dm) * x) / ((qam + m2) * (a + m2))
        d = 1.0 + aa * d
        if abs(d) < fpmin { d = fpmin }
        c = 1.0 + aa / c
        if abs(c) < fpmin { c = fpmin }
        d = 1.0 / d
        h *= d * c
        aa = (-(a + dm) * (qab + dm) * x) / ((a + m2) * (qap + m2))
        d = 1.0 + aa * d
        if abs(d) < fpmin { d = fpmin }
        c = 1.0 + aa / c
        if abs(c) < fpmin { c = fpmin }
        d = 1.0 / d
        let del = d * c
        h *= del
        if abs(del - 1.0) < eps { break }
    }
    return h
}

private func betaIncStatHumalis(_ a: Double, _ b: Double, _ x: Double) -> Double {
    if x <= 0 { return 0 }
    if x >= 1 { return 1 }
    let bt = exponentielleExacteHumalis(
        lgammaStatHumalis(a + b) - lgammaStatHumalis(a) - lgammaStatHumalis(b) +
        a * logarithmeExactHumalis(x) + b * logarithmeExactHumalis(1 - x)
    )
    if x < (a + 1) / (a + b + 2) {
        return (bt * betacfStatHumalis(a, b, x)) / a
    }
    return 1 - (bt * betacfStatHumalis(b, a, 1 - x)) / b
}

func varianceHumalis(_ liste: [Double]) -> Double {
    guard !liste.isEmpty else { fatalError("« variance de » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.") }
    let moy = liste.reduce(0, +) / Double(liste.count)
    let ecarts = liste.reduce(0) { $0 + ($1 - moy) * ($1 - moy) }
    return arrondirStatHumalis(ecarts / Double(liste.count))
}

func ecartTypeEchantillonHumalis(_ liste: [Double]) -> Double {
    guard liste.count >= 2 else { fatalError("« ecart type echantillon de » se calcule sur une liste qui a au moins deux nombres ; celle-ci en a \(liste.count).") }
    let moy = liste.reduce(0, +) / Double(liste.count)
    let ecarts = liste.reduce(0) { $0 + ($1 - moy) * ($1 - moy) }
    return arrondirStatHumalis((ecarts / Double(liste.count - 1)).squareRoot())
}

func quantileListeHumalis(_ q: Double, _ liste: [Double]) -> Double {
    guard q.isFinite && q >= 0 && q <= 1 else { fatalError("« quantile … de » attend une proportion entre 0 et 1.") }
    guard !liste.isEmpty else { fatalError("« quantile … de » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.") }
    let n = liste.sorted()
    let pos = Double(n.count - 1) * q
    let bas = Int(Foundation.floor(pos))
    let haut = Int(Foundation.ceil(pos))
    let frac = pos - Double(bas)
    let val = bas == haut ? n[bas] : n[bas] * (1 - frac) + n[haut] * frac
    return arrondirStatHumalis(val)
}

func covarianceHumalis(_ xs: [Double], _ ys: [Double]) -> Double {
    guard xs.count == ys.count else { fatalError("« covariance de … et … » : les deux listes ont autant de nombres ; ici \(xs.count) et \(ys.count).") }
    guard xs.count >= 2 else { fatalError("« covariance de … et … » se calcule sur des listes d'au moins deux nombres ; ici \(xs.count).") }
    let mx = xs.reduce(0, +) / Double(xs.count)
    let my = ys.reduce(0, +) / Double(ys.count)
    var sxy = 0.0
    for i in 0..<xs.count { sxy += (xs[i] - mx) * (ys[i] - my) }
    return arrondirStatHumalis(sxy / Double(xs.count - 1))
}

func correlationHumalis(_ xs: [Double], _ ys: [Double]) -> Double {
    guard xs.count == ys.count else { fatalError("« correlation de … et … » : les deux listes ont autant de nombres ; ici \(xs.count) et \(ys.count).") }
    guard xs.count >= 2 else { fatalError("« correlation de … et … » se calcule sur des listes d'au moins deux nombres ; ici \(xs.count).") }
    let mx = xs.reduce(0, +) / Double(xs.count)
    let my = ys.reduce(0, +) / Double(ys.count)
    var sxx = 0.0, syy = 0.0, sxy = 0.0
    for i in 0..<xs.count {
        let dx = xs[i] - mx, dy = ys[i] - my
        sxx += dx * dx; syy += dy * dy; sxy += dx * dy
    }
    guard sxx != 0 && syy != 0 else { fatalError("« correlation de … et … » : une des listes est constante (sa variance est 0).") }
    var r = sxy / (sxx * syy).squareRoot()
    if r > 1 { r = 1 }
    if r < -1 { r = -1 }
    return arrondirStatHumalis(r)
}

func regressionLineaireHumalis(_ xs: [Double], _ ys: [Double]) -> (ordonnee: Double, pente: Double, r2: Double) {
    guard xs.count == ys.count else { fatalError("« regression lineaire de … et … » : les deux listes ont autant de nombres ; ici \(xs.count) et \(ys.count).") }
    guard xs.count >= 2 else { fatalError("« regression lineaire de … et … » se calcule sur des listes d'au moins deux nombres ; ici \(xs.count).") }
    let mx = xs.reduce(0, +) / Double(xs.count)
    let my = ys.reduce(0, +) / Double(ys.count)
    var sxx = 0.0, syy = 0.0, sxy = 0.0
    for i in 0..<xs.count {
        let dx = xs[i] - mx, dy = ys[i] - my
        sxx += dx * dx; syy += dy * dy; sxy += dx * dy
    }
    guard sxx != 0 else { fatalError("« regression lineaire de … et … » : tous les x sont identiques (impossible de tracer une droite).") }
    let pente = sxy / sxx
    let ordonnee = my - pente * mx
    var r2 = syy == 0 ? 1.0 : (sxy * sxy) / (sxx * syy)
    if r2 > 1 { r2 = 1 }
    if r2 < 0 { r2 = 0 }
    return (ordonnee: arrondirStatHumalis(ordonnee), pente: arrondirStatHumalis(pente), r2: arrondirStatHumalis(r2))
}

func testStudentHumalis(_ xs: [Double], _ ys: [Double]) -> (p: Double, t: Double) {
    guard xs.count >= 2 && ys.count >= 2 else { fatalError("« test de student de … et … » se calcule sur deux listes d'au moins deux nombres ; ici \(xs.count) et \(ys.count).") }
    let mx = xs.reduce(0, +) / Double(xs.count)
    let my = ys.reduce(0, +) / Double(ys.count)
    // Une liste constante a une variance nulle, même si sa moyenne s'arrondit (0,1 + 0,1 + 0,1 divisé par 3).
    let ssa = xs.allSatisfy({ $0 == xs[0] }) ? 0.0 : xs.reduce(0) { $0 + ($1 - mx) * ($1 - mx) }
    let ssb = ys.allSatisfy({ $0 == ys[0] }) ? 0.0 : ys.reduce(0) { $0 + ($1 - my) * ($1 - my) }
    // Test de Welch : chaque liste garde sa propre variance ; degrés de liberté de Welch-Satterthwaite.
    let da = Double(xs.count - 1), db = Double(ys.count - 1)
    let va = ssa / da / Double(xs.count), vb = ssb / db / Double(ys.count)
    let s2 = va + vb
    guard s2 != 0 else { fatalError("« test de student de … et … » : les deux listes sont constantes (variance nulle).") }
    let ra = va / s2, rb = vb / s2
    let df = 1.0 / (ra * ra / da + rb * rb / db)
    let t = (mx - my) / s2.squareRoot()
    let x = df / (df + t * t)
    var p = betaIncStatHumalis(df / 2.0, 0.5, x)
    if p > 1 { p = 1 }
    if p < 0 { p = 0 }
    return (p: arrondirStatHumalis(p), t: arrondirStatHumalis(t))
}
`;
