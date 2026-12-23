/** Les décimaux et les octets du programme, dans la bibliothèque Swift. */
export const DECIMAUX_OCTETS_SWIFT = String.raw`
// ─── Décimaux exacts et octets ────────────────────────────────────────────

private let localeDecimaleHumalis = Locale(identifier: "en_US_POSIX")
// Les mêmes caractères blancs que ceux ignorés par la conversion JavaScript.
private let espacesDecimauxHumalis = CharacterSet(charactersIn:
    "\u{0009}\u{000A}\u{000B}\u{000C}\u{000D}\u{0020}\u{00A0}\u{1680}" +
    "\u{2000}\u{2001}\u{2002}\u{2003}\u{2004}\u{2005}\u{2006}\u{2007}\u{2008}\u{2009}\u{200A}" +
    "\u{2028}\u{2029}\u{202F}\u{205F}\u{3000}\u{FEFF}"
)
private typealias PartiesDecimalesHumalis = (chiffres: String, echelle: Int, negatif: Bool)

private let erreurPrecisionDecimaleHumalis = "un décimal exact est limité à 28 chiffres et à 28 décimales."

struct DecimalHumalis: Codable, Hashable, Sendable, AffichableHumalis, VideHumalis {
    static var videHumalis: DecimalHumalis { DecimalHumalis() }
    private let valeur: Decimal

    init() { valeur = 0 }
    fileprivate init(valeur: Decimal) { self.valeur = valeur }

    init(from decoder: Decoder) throws {
        let boite = try decoder.singleValueContainer()
        self = try enDecimalHumalisEssai(.texte(boite.decode(String.self)))
    }

    func encode(to encoder: Encoder) throws {
        var boite = encoder.singleValueContainer()
        try boite.encode(canonique)
    }

    var canonique: String {
        var nombre = valeur
        return NSDecimalString(&nombre, localeDecimaleHumalis)
    }

    var enTexteHumalis: String { formaterDecimalHumalis(self) }
    var enNombre: Double { Double(canonique)! }

    fileprivate var decimal: Decimal { valeur }
    fileprivate var parties: PartiesDecimalesHumalis {
        let texte = canonique
        let negatif = texte.hasPrefix("-")
        let morceaux = (negatif ? texte.dropFirst() : texte[...]).split(separator: ".")
        let fraction = morceaux.count == 2 ? morceaux[1] : ""
        let chiffres = morceaux[0] + fraction
        let sansZeros = chiffres.drop(while: { $0 == "0" })
        return (sansZeros.isEmpty ? "0" : String(sansZeros), fraction.count, negatif)
    }
}

private func sansLeverDecimalHumalis<T>(_ calcul: () throws -> T) -> T {
    sansArretHumalis(videDeHumalis(), calcul)
}

/** Enlève les zéros inutiles avant de vérifier les deux limites du décimal exact. */
private func decimalHumalis(_ chiffres: String, _ echelle: Int, _ negatif: Bool) throws -> DecimalHumalis {
    var coefficient = chiffres.drop(while: { $0 == "0" })
    if coefficient.isEmpty { return DecimalHumalis() }
    var decimales = echelle
    while decimales > 0 && coefficient.last == "0" {
        coefficient.removeLast()
        decimales -= 1
    }
    guard (-28...28).contains(decimales), coefficient.count - min(decimales, 0) <= 28 else {
        throw ErreurHumalis.refus(erreurPrecisionDecimaleHumalis)
    }
    let texte = (negatif ? "-" : "") + coefficient + "e" + String(-decimales)
    guard let valeur = Decimal(string: texte, locale: localeDecimaleHumalis) else {
        throw ErreurHumalis.refus(erreurPrecisionDecimaleHumalis)
    }
    return DecimalHumalis(valeur: valeur)
}

func enDecimalHumalis(_ valeur: ValeurHumalis) -> DecimalHumalis {
    sansLeverDecimalHumalis { try enDecimalHumalisEssai(valeur) }
}

func enDecimalHumalisEssai(_ valeur: ValeurHumalis) throws -> DecimalHumalis {
    let source: String
    switch valeur {
    case .decimal(let nombre): return nombre
    case .texte(let texte): source = texte
    case .nombre(let nombre) where nombre.isFinite: source = String(nombre)
    default: source = ""
    }
    let nettoye = String(String.UnicodeScalarView(source.unicodeScalars.filter { !espacesDecimauxHumalis.contains($0) }))
    let texte = nettoye.replacingOccurrences(of: ",", with: ".")
    guard texte.range(of: #"\A[+-]?[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?\z"#, options: .regularExpression) != nil else {
        throw ErreurHumalis.refus("« en decimal de » attend un nombre ou un texte décimal valide.")
    }
    let negatif = texte.hasPrefix("-")
    let sansSigne = negatif || texte.hasPrefix("+") ? texte.dropFirst() : texte[...]
    let notation = sansSigne.lowercased().split(separator: "e")
    let morceaux = notation[0].split(separator: ".")
    let fraction = morceaux.count == 2 ? morceaux[1] : ""
    let chiffres = morceaux[0] + fraction
    if chiffres.allSatisfy({ $0 == "0" }) { return DecimalHumalis() }
    let exposant = notation.count == 2 ? notation[1] : "0"
    let signeExposant = exposant.hasPrefix("-") ? "-" : ""
    let chiffresExposant = exposant.drop(while: { $0 == "+" || $0 == "-" || $0 == "0" })
    guard let puissance = chiffresExposant.isEmpty ? 0 : Int(signeExposant + chiffresExposant) else {
        throw ErreurHumalis.refus(erreurPrecisionDecimaleHumalis)
    }
    let (echelle, deborde) = fraction.count.subtractingReportingOverflow(puissance)
    guard !deborde else { throw ErreurHumalis.refus(erreurPrecisionDecimaleHumalis) }
    return try decimalHumalis(String(chiffres), echelle, negatif)
}

/** Aligne les écritures et additionne chiffre par chiffre, y compris au-delà de la capacité de Decimal. */
private func sommeExacteHumalis(_ gauche: PartiesDecimalesHumalis, _ droite: PartiesDecimalesHumalis) -> PartiesDecimalesHumalis {
    if gauche.chiffres == "0" { return droite }
    if droite.chiffres == "0" { return gauche }
    let echelle = max(gauche.echelle, droite.echelle)
    let premier = gauche.chiffres + String(repeating: "0", count: echelle - gauche.echelle)
    let second = droite.chiffres + String(repeating: "0", count: echelle - droite.echelle)
    let inverse = premier.count < second.count || (premier.count == second.count && premier < second)
    let a = Array((inverse ? second : premier).reversed().compactMap(\.wholeNumberValue))
    let b = Array((inverse ? premier : second).reversed().compactMap(\.wholeNumberValue))
    let signe = gauche.negatif == droite.negatif ? 1 : -1
    var retenue = 0
    var resultat: [Int] = []
    for i in a.indices {
        let total = a[i] + retenue + (i < b.count ? signe * b[i] : 0)
        let chiffre = (total + 10) % 10
        resultat.append(chiffre)
        retenue = (total - chiffre) / 10
    }
    if retenue > 0 { resultat.append(retenue) }
    let chiffres = resultat.reversed().drop(while: { $0 == 0 }).map(String.init).joined()
    return (chiffres.isEmpty ? "0" : chiffres, echelle, inverse ? droite.negatif : gauche.negatif)
}

/** Arrondit une seule fois depuis les chiffres exacts, à la précision disponible. */
private func arrondirDecimalHumalis(_ valeur: PartiesDecimalesHumalis, demiOuPlus: Bool = false) throws -> DecimalHumalis {
    let aSupprimer = max(0, valeur.echelle - 28, valeur.chiffres.count - 28)
    guard aSupprimer <= valeur.echelle else { throw ErreurHumalis.refus(erreurPrecisionDecimaleHumalis) }
    var coefficient = valeur.chiffres.dropLast(aSupprimer)
    let arrondir = aSupprimer == 0
        ? demiOuPlus
        : aSupprimer <= valeur.chiffres.count && valeur.chiffres.dropFirst(coefficient.count).first! >= "5"
    if arrondir {
        let un: PartiesDecimalesHumalis = ("1", 0, false)
        coefficient = sommeExacteHumalis((coefficient.isEmpty ? "0" : String(coefficient), 0, false), un).chiffres[...]
    }
    return try decimalHumalis(String(coefficient), valeur.echelle - aSupprimer, valeur.negatif)
}

func additionDecimaleHumalis(_ gauche: DecimalHumalis, _ droite: DecimalHumalis) -> DecimalHumalis {
    sansLeverDecimalHumalis { try additionDecimaleHumalisEssai(gauche, droite) }
}

func additionDecimaleHumalisEssai(_ gauche: DecimalHumalis, _ droite: DecimalHumalis) throws -> DecimalHumalis {
    try arrondirDecimalHumalis(sommeExacteHumalis(gauche.parties, droite.parties))
}

func soustractionDecimaleHumalis(_ gauche: DecimalHumalis, _ droite: DecimalHumalis) -> DecimalHumalis {
    sansLeverDecimalHumalis { try soustractionDecimaleHumalisEssai(gauche, droite) }
}

func soustractionDecimaleHumalisEssai(_ gauche: DecimalHumalis, _ droite: DecimalHumalis) throws -> DecimalHumalis {
    var oppose = droite.parties
    oppose.negatif.toggle()
    return try arrondirDecimalHumalis(sommeExacteHumalis(gauche.parties, oppose))
}

func produitDecimalHumalis(_ gauche: DecimalHumalis, _ droite: DecimalHumalis) -> DecimalHumalis {
    sansLeverDecimalHumalis { try produitDecimalHumalisEssai(gauche, droite) }
}

func produitDecimalHumalisEssai(_ gauche: DecimalHumalis, _ droite: DecimalHumalis) throws -> DecimalHumalis {
    let premier = gauche.parties
    let second = droite.parties
    let a = premier.chiffres.reversed().compactMap(\.wholeNumberValue)
    let b = second.chiffres.reversed().compactMap(\.wholeNumberValue)
    // Le produit intermédiaire peut atteindre 56 chiffres, puis se simplifier.
    var chiffres = Array(repeating: 0, count: a.count + b.count)
    for (i, x) in a.enumerated() {
        for (j, y) in b.enumerated() { chiffres[i + j] += x * y }
    }
    for i in 0..<(chiffres.count - 1) {
        chiffres[i + 1] += chiffres[i] / 10
        chiffres[i] %= 10
    }
    let produit = chiffres.reversed().drop(while: { $0 == 0 }).map(String.init).joined()
    return try arrondirDecimalHumalis((produit, premier.echelle + second.echelle, premier.negatif != second.negatif))
}

func divisionDecimaleHumalis(_ gauche: DecimalHumalis, _ droite: DecimalHumalis) -> DecimalHumalis {
    sansLeverDecimalHumalis { try divisionDecimaleHumalisEssai(gauche, droite) }
}

func divisionDecimaleHumalisEssai(_ gauche: DecimalHumalis, _ droite: DecimalHumalis) throws -> DecimalHumalis {
    try quotientDecimalHumalis(gauche.parties, droite.parties)
}

private func quotientDecimalHumalis(_ premier: PartiesDecimalesHumalis, _ second: PartiesDecimalesHumalis) throws -> DecimalHumalis {
    guard second.chiffres != "0" else { throw ErreurHumalis.refus("division par zéro : le diviseur décimal est nul.") }
    let echelle = 20
    let decalage = echelle + second.echelle - premier.echelle
    let dividende = premier.chiffres + String(repeating: "0", count: max(0, decalage))
    let diviseur = Decimal(string: second.chiffres + String(repeating: "0", count: max(0, -decalage)), locale: localeDecimaleHumalis)!
    // Une division posée : le reste fait au plus 37 chiffres à chaque étape, dans la capacité de Decimal.
    var reste = Decimal(0)
    var quotient: [Int] = []
    for chiffre in dividende {
        reste = reste * 10 + Decimal(chiffre.wholeNumberValue!)
        var rang = 0
        while reste >= diviseur {
            reste -= diviseur
            rang += 1
        }
        quotient.append(rang)
    }
    let chiffres = quotient.drop(while: { $0 == 0 }).map(String.init).joined()
    // Les vingt chiffres calculés sont tronqués. Si la précision impose d'en retirer, le premier
    // chiffre retiré décide de l'arrondi ; sinon on examine le reste exact de la division.
    return try arrondirDecimalHumalis((chiffres, echelle, premier.negatif != second.negatif), demiOuPlus: reste * 2 >= diviseur)
}

func comparerDecimauxHumalis(_ gauche: DecimalHumalis, _ droite: DecimalHumalis) -> Double {
    gauche.decimal < droite.decimal ? -1 : gauche.decimal > droite.decimal ? 1 : 0
}

func trierDecimauxHumalis(_ liste: [DecimalHumalis], _ decroissant: Bool) -> [DecimalHumalis] {
    liste.sorted { decroissant ? $0.decimal > $1.decimal : $0.decimal < $1.decimal }
}

func agregatDecimalHumalis(_ liste: [DecimalHumalis], _ operation: String) -> DecimalHumalis {
    sansLeverDecimalHumalis { try agregatDecimalHumalisEssai(liste, operation) }
}

func agregatDecimalHumalisEssai(_ liste: [DecimalHumalis], _ operation: String) throws -> DecimalHumalis {
    if liste.isEmpty { return DecimalHumalis() }
    if operation == "minimum" { return liste.min { $0.decimal < $1.decimal }! }
    if operation == "maximum" { return liste.max { $0.decimal < $1.decimal }! }
    let somme = liste.reduce(("0", 0, false)) { sommeExacteHumalis($0, $1.parties) }
    if operation == "moyenne" { return try quotientDecimalHumalis(somme, (String(liste.count), 0, false)) }
    return try arrondirDecimalHumalis(somme)
}

func formaterDecimalHumalis(_ valeur: DecimalHumalis, _ devise: String? = nil) -> String {
    var nombre = valeur.decimal
    let decimales = devise.map { $0 == "FC" ? 0 : 2 }
    if let decimales {
        var arrondi = Decimal()
        NSDecimalRound(&arrondi, &nombre, decimales, .plain)
        nombre = arrondi == 0 ? 0 : arrondi
    }
    let morceaux = NSDecimalString(&nombre, localeDecimaleHumalis).split(separator: ".")
    let negatif = morceaux[0].hasPrefix("-")
    let entier = negatif ? morceaux[0].dropFirst() : morceaux[0]
    var ecrit = negatif ? "-" : ""
    for (i, chiffre) in entier.enumerated() {
        if i > 0 && (entier.count - i) % 3 == 0 { ecrit += "\u{202F}" }
        ecrit.append(chiffre)
    }
    var fraction = morceaux.count == 2 ? String(morceaux[1]) : ""
    if let decimales { fraction += String(repeating: "0", count: max(0, decimales - fraction.count)) }
    if !fraction.isEmpty { ecrit += "," + fraction }
    if let devise { ecrit += "\u{00A0}" + (devise == "EUR" ? "€" : devise == "USD" ? "$" : devise) }
    return ecrit
}

struct OctetsHumalis: Codable, Hashable, Sendable, AffichableHumalis, VideHumalis {
    static var videHumalis: OctetsHumalis { OctetsHumalis() }
    let donnees: Data

    init(_ donnees: Data = Data()) { self.donnees = donnees }

    init(from decoder: Decoder) throws {
        self = try octetsDeJsonHumalisEssai(ValeurHumalis(from: decoder))
    }

    func encode(to encoder: Encoder) throws {
        var boite = encoder.singleValueContainer()
        try boite.encode(Array(donnees))
    }

    var enTexteHumalis: String { donnees.map { String($0) }.joined(separator: ", ") }
}

func octetsDeJsonHumalis(_ valeur: ValeurHumalis) -> OctetsHumalis {
    sansLeverDecimalHumalis { try octetsDeJsonHumalisEssai(valeur) }
}

func octetsDeJsonHumalisEssai(_ valeur: ValeurHumalis) throws -> OctetsHumalis {
    if case .octets(let octets) = valeur { return octets }
    let erreur = ErreurHumalis.refus("une suite d’octets en JSON contient des entiers de 0 à 255.")
    guard case .liste(let nombres) = valeur else { throw erreur }
    return OctetsHumalis(Data(try nombres.map { nombre in
        guard case .nombre(let valeur) = nombre, let octet = UInt8(exactly: valeur) else { throw erreur }
        return octet
    }))
}

func comparerOctetsHumalis(_ gauche: OctetsHumalis, _ droite: OctetsHumalis) -> Double {
    gauche == droite ? 0 : 1
}

func octetsDeHumalis(_ texte: String) -> OctetsHumalis { OctetsHumalis(Data(texte.utf8)) }

func texteDesOctetsHumalis(_ octets: OctetsHumalis) -> String {
    guard String(bytes: octets.donnees, encoding: .utf8) != nil else {
        fatalError("« texte de » : les octets ne forment pas un texte UTF-8 valide.")
    }
    // String(bytes:encoding:) valide le contenu, mais retire le BOM initial.
    return String(decoding: octets.donnees, as: UTF8.self)
}

func compterOctetsHumalis(_ octets: OctetsHumalis) -> Double { Double(octets.donnees.count) }

func elementOctetsHumalis(_ rang: Double, _ octets: OctetsHumalis) -> Double {
    guard rang >= 1, rang <= Double(octets.donnees.count), let indice = Int(exactly: rang) else {
        fatalError("« element … de » : la position dans les octets est hors des bornes.")
    }
    return Double(octets.donnees[octets.donnees.index(octets.donnees.startIndex, offsetBy: indice - 1)])
}
`;
