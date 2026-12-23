// Produit par Humalis : les nombres, les dates et les montants, comme sur les autres cibles.
import Foundation

/** Les nombres de chaque langue, comme sur le web (le lingala suit l'usage français de Kinshasa). */
private func region(_ langue: String) -> Locale {
    Locale(identifier: ["en": "en_US", "es": "es_ES", "pt": "pt_PT", "sw": "sw"][langue] ?? "fr_FR")
}

/** Les dates de chaque langue. */
private func regionDesDates(_ langue: String) -> Locale {
    Locale(identifier: ["en": "en_GB", "es": "es_ES", "pt": "pt_PT", "sw": "sw", "ln": "ln_CD"][langue] ?? "fr_FR")
}

/**
 * Une valeur dans les paramètres d'une adresse (« ?limite=21&depuis=1000 ») : un nombre s'y écrit pour une
 * machine, sans espace ni virgule (1000 et 3.5, jamais « 1 000 » ni « 3,5 ») ; rien pour une valeur absente.
 */
func parametreDe(_ valeur: Double?) -> String {
    guard let valeur, valeur.isFinite else { return "" }
    return texteNombreJsHumalis(valeur)
}
func parametreDe<T: AffichableHumalis>(_ valeur: T) -> String { texteDe(valeur) }
/** Un vrai ou faux part pour une machine (true, false), même s'il s'affiche « vrai » ou « faux ». */
func parametreDe(_ valeur: Bool) -> String { valeur ? "true" : "false" }

/** 28000 → « 28 000 », 3.5 → « 3,5 » ; rien pour une valeur absente. */
/** Un nombre entier (Int) : chaque chiffre exact, même au-delà de 2⁵³ (9 007 199 254 740 993). */
func formaterNombre(_ valeur: Int, langue: String = "fr") -> String {
    valeur.formatted(.number.locale(region(langue)))
}

func formaterNombre(_ valeur: Double?, langue: String = "fr") -> String {
    guard let valeur, valeur.isFinite else { return "" }
    return (abs(valeur) < 0.0005 ? 0 : valeur).formatted(.number.locale(region(langue)).precision(.fractionLength(0...3)))
}

enum DeviseHumalis { case FC, EUR, USD }

/** 15000, FC → « 15 000 FC » ; 12.5, EUR → « 12,50 € » ; 12.5, USD → « 12,50 $ ». */
func formaterArgent(_ valeur: Double?, _ devise: DeviseHumalis, langue: String = "fr") -> String {
    guard let valeur, valeur.isFinite else { return "" }
    switch devise {
    case .FC:
        return "\(formaterNombre(valeur, langue: langue)) FC"
    case .EUR:
        return valeur.formatted(.currency(code: "EUR").locale(region(langue)))
    case .USD:
        if langue != "fr" { return valeur.formatted(.currency(code: "USD").locale(region(langue))) }
        return "\(valeur.formatted(.number.locale(region(langue)).precision(.fractionLength(valeur.rounded() == valeur ? 0 : 2)))) $"
    }
}

/** 1, « article » → « 1 article » ; 3 → « 3 articles » ; 2, « journal » → « 2 journaux ». */
func accorder(_ nombre: Double?, _ mot: String, langue: String = "fr") -> String {
    guard let nombre else { return "" }
    let ecrit = formaterNombre(nombre, langue: langue)
    if langue == "en" {
        if nombre == 1 { return "\(ecrit) \(mot)" }
        if mot.range(of: "(s|x|z|ch|sh)$", options: .regularExpression) != nil { return "\(ecrit) \(mot)es" }
        if mot.range(of: "[^aeiou]y$", options: .regularExpression) != nil { return "\(ecrit) \(mot.dropLast())ies" }
        return "\(ecrit) \(mot)s"
    }
    if langue == "es" {
        if nombre == 1 { return "\(ecrit) \(mot)" }
        if mot.hasSuffix("ión") { return "\(ecrit) \(mot.dropLast(3))iones" }
        if mot.hasSuffix("z") { return "\(ecrit) \(mot.dropLast())ces" }
        if mot.range(of: "[aeiouáéó]$", options: .regularExpression) != nil { return "\(ecrit) \(mot)s" }
        return "\(ecrit) \(mot)es"
    }
    if langue == "pt" {
        if nombre == 1 { return "\(ecrit) \(mot)" }
        if mot.hasSuffix("ão") { return "\(ecrit) \(mot.dropLast(2))ões" }
        if mot.hasSuffix("m") { return "\(ecrit) \(mot.dropLast())ns" }
        if mot.range(of: "[rz]$", options: .regularExpression) != nil { return "\(ecrit) \(mot)es" }
        if mot.hasSuffix("al") { return "\(ecrit) \(mot.dropLast())is" }
        if mot.hasSuffix("s") { return "\(ecrit) \(mot)" }
        return "\(ecrit) \(mot)s"
    }
    // En swahili et en lingala, le pluriel change le début du mot : il reste tel qu'écrit.
    if langue == "sw" || langue == "ln" { return "\(ecrit) \(mot)" }
    if abs(nombre) < 2 { return "\(ecrit) \(mot)" }
    if mot.range(of: "[sxz]$", options: .regularExpression) != nil { return "\(ecrit) \(mot)" }
    if mot.hasSuffix("al") { return "\(ecrit) \(mot.dropLast(2))aux" }
    if mot.range(of: "(eau|au|eu)$", options: .regularExpression) != nil { return "\(ecrit) \(mot)x" }
    return "\(ecrit) \(mot)s"
}

/** 1572864 octets, « Mo » → « 1,5 Mo ». */
func formaterTaille(_ octets: Double?, _ unite: String, langue: String = "fr") -> String {
    guard let octets else { return "" }
    let valeur = unite == "Mo" ? octets / 1_048_576 : octets / 1024
    let ecrit = valeur.formatted(.number.locale(region(langue)).precision(.fractionLength(0...1)))
    return "\(ecrit) \(langue == "fr" || langue == "ln" ? unite : (unite == "Mo" ? "MB" : "KB"))"
}

/** « 2026-11-07 », lu comme un jour de l'appareil. */
private func jourDe(_ texte: String) -> Date? {
    let morceaux = jourLocalHumalis(texte).split(separator: "-").compactMap { Int($0) }
    guard morceaux.count == 3 else { return nil }
    return calendrierHumalis.date(from: DateComponents(year: morceaux[0], month: morceaux[1], day: morceaux[2]))
}

private func ecrireJour(_ date: Date) -> String {
    let c = calendrierHumalis.dateComponents([.year, .month, .day], from: date)
    return ecrireDateHumalis(c.year ?? 0, c.month ?? 0, c.day ?? 0)
}

/** Les noms écrits ici, comme sur le web : tous les systèmes n'ont pas ces langues. */
private let MOIS: [String: [String]] = [
    "sw": ["Januari", "Februari", "Machi", "Aprili", "Mei", "Juni", "Julai", "Agosti", "Septemba", "Oktoba", "Novemba", "Desemba"],
    "ln": ["sánzá ya yambo", "sánzá ya míbalé", "sánzá ya mísáto", "sánzá ya mínei", "sánzá ya mítáno", "sánzá ya motóbá", "sánzá ya nsambo", "sánzá ya mwambe", "sánzá ya libwa", "sánzá ya zómi", "sánzá ya zómi na mɔ̌kɔ́", "sánzá ya zómi na míbalé"],
]
private let JOURS: [String: [String]] = [
    "sw": ["Jumapili", "Jumatatu", "Jumanne", "Jumatano", "Alhamisi", "Ijumaa", "Jumamosi"],
    "ln": ["eyenga", "mokɔlɔ mwa yambo", "mokɔlɔ mwa míbalé", "mokɔlɔ mwa mísáto", "mokɔlɔ ya mínéi", "mokɔlɔ ya mítáno", "mpɔ́sɔ"],
]

/** « 2026-11-07 » → « 7 novembre 2026 » ; un texte qui n'est pas une date reste tel quel. */
func formaterDate(_ valeur: String?, langue: String = "fr") -> String {
    guard let valeur, !valeur.isEmpty else { return "" }
    guard let date = jourDe(valeur) else { return valeur }
    if let mois = MOIS[langue] {
        let c = calendrierHumalis.dateComponents([.year, .month, .day], from: date)
        return "\(c.day ?? 1) \(mois[(c.month ?? 1) - 1]) \(c.year ?? 0)"
    }
    return date.formatted(.dateTime.day().month(.wide).year().locale(regionDesDates(langue)))
}

func dateDuJour() -> String { ecrireJour(Date()) }

func maintenant() -> String {
    Date().formatted(.iso8601.year().month().day().dateSeparator(.dash).time(includingFractionalSeconds: true).timeSeparator(.colon).timeZone(separator: .omitted))
}

enum UniteDate { case jours, semaines, mois }

/** « 2026-10-30 » plus 3 jours → « 2026-11-02 » ; un mois trop court garde son dernier jour. */
func decalerDate(_ valeur: String?, _ nombre: Double, _ unite: UniteDate) -> String {
    guard let valeur, let date = jourDe(valeur) else { return "" }
    let calendrier = calendrierHumalis
    let n = Int(nombre)
    let decale: Date?
    switch unite {
    case .jours: decale = calendrier.date(byAdding: .day, value: n, to: date)
    case .semaines: decale = calendrier.date(byAdding: .day, value: n * 7, to: date)
    case .mois: decale = calendrier.date(byAdding: .month, value: n, to: date)
    }
    return decale.map(ecrireJour) ?? ""
}

/** Le nombre de jours de la première date à la seconde (négatif si elle est avant). */
func joursEntre(_ debut: String?, _ fin: String?) -> Double {
    guard let debut, let fin, let a = jourDe(debut), let b = jourDe(fin) else { return 0 }
    return Double(calendrierHumalis.dateComponents([.day], from: a, to: b).day ?? 0)
}

/** « 2026-11-09 » → « lundi 9 novembre » (« Monday 9 November », « lunes, 9 de noviembre ») ; un texte qui n'est pas une date reste tel quel. */
func formaterDateLongue(_ valeur: String?, langue: String = "fr") -> String {
    guard let valeur, !valeur.isEmpty else { return "" }
    guard let date = jourDe(valeur) else { return valeur }
    if let jours = JOURS[langue], let mois = MOIS[langue] {
        let c = calendrierHumalis.dateComponents([.weekday, .month, .day], from: date)
        return "\(jours[(c.weekday ?? 1) - 1])\(langue == "sw" ? "," : "") \(c.day ?? 1) \(mois[(c.month ?? 1) - 1])"
    }
    // Un DateFormatter coûte cher à créer : un par langue et par fil, gardé.
    let cle = "humalis.dateLongue.\(langue)"
    let garde = Thread.current.threadDictionary
    let f = garde[cle] as? DateFormatter ?? {
        let neuf = DateFormatter()
        neuf.locale = regionDesDates(langue)
        neuf.dateFormat = ["en": "EEEE d MMMM", "es": "EEEE, d 'de' MMMM", "pt": "EEEE, d 'de' MMMM"][langue] ?? "EEEE d MMMM"
        neuf.timeZone = .autoupdatingCurrent
        garde[cle] = neuf
        return neuf
    }()
    return f.string(from: date)
}

/**
 * Les lignes d'une boucle, avec leur rang et le total : la liste n'est lue qu'une fois, pas à chaque ligne. « cle » est
 * l'identité de la ligne dans toute la page : sa boucle, son identifiant, son texte ou son nombre, sinon sa place, et ce qui
 * l'entoure (« dans »). Un autre texte est une autre ligne : ce qu'elle contient repart de zéro.
 * SwiftUI ne dessine qu'une des lignes qui auraient la même : un identifiant déjà vu dans la boucle reçoit un numéro
 * (« 7 », puis « 7/2 »), et la première ligne garde le sien.
 */
func enumererHumalis<C: Collection>(_ c: C, boucle: Int, dans: String = "", _ identifiant: ((C.Element) -> String)? = nil) -> [(offset: Int, element: C.Element, total: Int, cle: String)] {
    let n = c.count
    var fois: [String: Int] = [:]
    return c.enumerated().map { rang, element in
        var ligne = String(rang)
        if let propre = identifiant?(element) ?? texteDeLigneHumalis(element) {
            ligne = propre
            while let deja = fois[ligne] {
                fois[ligne] = deja + 1
                ligne = "\(propre)/\(deja + 1)"
            }
            fois[ligne] = 1
        }
        return (rang, element, n, "\(dans)\(boucle).\(ligne)/")
    }
}

/** Une ligne qui est un texte, un nombre ou vrai/faux se reconnaît à sa valeur ; une fiche sans identifiant, à sa place. */
func texteDeLigneHumalis<E>(_ element: E) -> String? {
    switch element as Any {
    case let texte as String: "=" + texte
    case let nombre as Double: "=\(nombre)"
    case let nombre as Int: "=\(nombre)"
    case let vrai as Bool: "=\(vrai)"
    default: nil
    }
}

/** Les mêmes lignes, quand elles ont des champs : leur identité est suivie d'une liste à la suivante. */
@MainActor func enumererHumalis<C: Collection>(_ c: C, boucle: Int, dans: String = "", suivi: LignesHumalis, _ identifiant: ((C.Element) -> String)? = nil) -> [(offset: Int, element: C.Element, total: Int, cle: String)] {
    let cles = suivi.cles(c, dans: "\(dans)\(boucle).", identifiant)
    return c.enumerated().map { rang, element in (rang, element, cles.count, cles[rang]) }
}

/**
 * L'identité des lignes d'une boucle qui contient des champs. Une ligne garde la sienne quand la liste change autour d'elle,
 * et quand un événement modifie sa fiche : par son identifiant, sinon par son contenu, sinon par sa place. Un autre texte ou un
 * autre nombre est une autre ligne. Ce que la personne a écrit dans une ligne la suit donc, et une ligne ajoutée part vide.
 */
@MainActor final class LignesHumalis {
    private var gardees: [String: [(contenu: AnyHashable?, cle: String)]] = [:]
    private var dernier = 0

    func cles<C: Collection>(_ c: C, dans: String = "", _ identifiant: ((C.Element) -> String)? = nil) -> [String] {
        let contenus = c.map { element in identifiant.map { AnyHashable($0(element)) } ?? (element as? any Hashable).map { AnyHashable($0) } }
        let avant = gardees[dans] ?? []
        if avant.count == contenus.count, zip(avant, contenus).allSatisfy({ $0.contenu == $1 }) { return avant.map(\.cle) }
        var prises = [String?](repeating: nil, count: contenus.count)
        var libres = Array(repeating: true, count: avant.count)
        var parContenu: [AnyHashable: [Int]] = [:]
        for (i, ligne) in avant.enumerated().reversed() { if let contenu = ligne.contenu { parContenu[contenu, default: []].append(i) } }
        for (i, contenu) in contenus.enumerated() {
            guard let contenu, let place = parContenu[contenu]?.popLast() else { continue }
            prises[i] = avant[place].cle
            libres[place] = false
        }
        // Une fiche modifiée sur place. Un autre identifiant, un autre texte ou un autre nombre est une autre ligne.
        if identifiant == nil, avant.count == contenus.count {
            let simples = c.map { texteDeLigneHumalis($0) != nil }
            for i in contenus.indices where prises[i] == nil && libres[i] && !simples[i] { prises[i] = avant[i].cle }
        }
        let cles = prises.map { prise -> String in
            if let prise { return prise }
            dernier += 1
            return "\(dans)\(dernier)/"
        }
        gardees[dans] = zip(contenus, cles).map { ($0, $1) }
        return cles
    }
}

/** Les valeurs d'un champ écrit dans un « pour chaque » : une par ligne, celle de départ tant que la personne n'y a rien mis. */
struct ChampsDeLignes<Valeur> {
    private let depart: Valeur
    private var valeurs: [String: Valeur] = [:]

    init(_ depart: Valeur) { self.depart = depart }

    subscript(ligne: String) -> Valeur {
        get { valeurs[ligne] ?? depart }
        set { valeurs[ligne] = newValue }
    }
}

/** Un nombre entier en lettres, dans la langue (comme src/cibles/format.ts) ; un nombre à virgule, trop grand ou en lingala reste en chiffres. */
func formaterEnLettres(_ valeur: Double?, langue: String = "fr") -> String {
    guard let valeur, valeur.isFinite else { return "" }
    let limite: Double = langue == "pt" ? 1e9 : 1e12
    guard valeur == valeur.rounded(), abs(valeur) < limite, ["fr", "en", "es", "pt", "sw"].contains(langue) else { return formaterNombre(valeur, langue: langue) }
    let n = Int(abs(valeur))
    let signe = valeur < 0 ? (["en": "minus ", "es": "menos ", "pt": "menos ", "sw": "hasi "][langue] ?? "moins ") : ""
    let groupes = [n / 1_000_000_000, (n / 1_000_000) % 1000, (n / 1000) % 1000, n % 1000]
    func joindre(_ mots: [String], _ separateur: String) -> String { mots.filter { !$0.isEmpty }.joined(separator: separateur) }
    switch langue {
    case "en":
        let U = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"]
        let T = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]
        func deux(_ x: Int) -> String { x < 20 ? U[x] : T[x / 10] + (x % 10 > 0 ? "-" + U[x % 10] : "") }
        func trois(_ x: Int) -> String { joindre([x / 100 > 0 ? U[x / 100] + " hundred" : "", x % 100 > 0 ? deux(x % 100) : ""], " ") }
        if n == 0 { return U[0] }
        let echelles = [" billion", " million", " thousand", ""]
        return signe + joindre(groupes.enumerated().map { $0.element > 0 ? trois($0.element) + echelles[$0.offset] : "" }, " ")
    case "es":
        let U = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"]
        let T = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"]
        let C = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"]
        func deux(_ x: Int) -> String { x < 30 ? U[x] : T[x / 10] + (x % 10 > 0 ? " y " + U[x % 10] : "") }
        func trois(_ x: Int) -> String { x == 100 ? "cien" : joindre([C[x / 100], x % 100 > 0 ? deux(x % 100) : ""], " ") }
        // Devant « mil » et « millones », « uno » s'écrit « un » (« veintiún mil »).
        func court(_ mots: String) -> String {
            if mots.hasSuffix("veintiuno") { return String(mots.dropLast(9)) + "veintiún" }
            if mots.hasSuffix("uno") { return String(mots.dropLast(3)) + "un" }
            return mots
        }
        func sousLeMillion(_ x: Int, _ devant: Bool) -> String {
            let m = x / 1000, r = x % 1000
            return joindre([m > 0 ? (m == 1 ? "mil" : court(trois(m)) + " mil") : "", r > 0 ? (devant ? court(trois(r)) : trois(r)) : ""], " ")
        }
        if n == 0 { return U[0] }
        let millones = n / 1_000_000, reste = n % 1_000_000
        return signe + joindre([millones > 0 ? (millones == 1 ? "un millón" : sousLeMillion(millones, true) + " millones") : "", reste > 0 ? sousLeMillion(reste, false) : ""], " ")
    case "pt":
        let U = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "catorze", "quinze", "dezasseis", "dezassete", "dezoito", "dezanove"]
        let T = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"]
        let C = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"]
        func deux(_ x: Int) -> String { x < 20 ? U[x] : T[x / 10] + (x % 10 > 0 ? " e " + U[x % 10] : "") }
        func trois(_ x: Int) -> String { x == 100 ? "cem" : joindre([C[x / 100], x % 100 > 0 ? deux(x % 100) : ""], " e ") }
        if n == 0 { return U[0] }
        let (milhoes, milhares, unidades) = (groupes[1], groupes[2], groupes[3])
        let mots = [
            (milhoes, milhoes == 1 ? "um milhão" : trois(milhoes) + " milhões"),
            (milhares, milhares == 1 ? "mil" : trois(milhares) + " mil"),
            (unidades, trois(unidades)),
        ].filter { $0.0 > 0 }
        // « e » devant le dernier groupe s'il est plus petit que cent, ou un nombre rond de centaines : « mil e cem ».
        var texte = ""
        for (i, mot) in mots.enumerated() {
            if i > 0 { texte += i == mots.count - 1 && (mot.0 < 100 || mot.0 % 100 == 0) ? " e " : " " }
            texte += mot.1
        }
        return signe + texte
    case "sw":
        let U = ["sifuri", "moja", "mbili", "tatu", "nne", "tano", "sita", "saba", "nane", "tisa"]
        let T = ["", "kumi", "ishirini", "thelathini", "arobaini", "hamsini", "sitini", "sabini", "themanini", "tisini"]
        func deux(_ x: Int) -> String { x < 10 ? U[x] : T[x / 10] + (x % 10 > 0 ? " na " + U[x % 10] : "") }
        func trois(_ x: Int) -> String { joindre([x / 100 > 0 ? "mia " + U[x / 100] : "", x % 100 > 0 ? deux(x % 100) : ""], " na ") }
        if n == 0 { return U[0] }
        // Le nom de l'échelle vient d'abord : « elfu mbili » (deux mille), « milioni tatu ».
        let echelles = ["bilioni ", "milioni ", "elfu ", ""]
        return signe + joindre(groupes.enumerated().map { $0.element > 0 ? echelles[$0.offset] + trois($0.element) : "" }, " na ")
    default:
        break
    }
    let U = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"]
    let D = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"]
    func dizaines(_ n: Int) -> String {
        if n < 20 { return U[n] }
        let d = n / 10, u = n % 10
        if d == 7 || d == 9 { return D[d] + (n == 71 ? " et " : "-") + U[n - (d - 1) * 10] }
        if u == 0 { return d == 8 ? "quatre-vingts" : D[d] }
        if u == 1 && d != 8 { return D[d] + " et un" }
        return D[d] + "-" + U[u]
    }
    // « final » : devant « mille », ni « cents » ni « quatre-vingts » ne prennent de s.
    func centaines(_ n: Int, _ final: Bool) -> String {
        let c = n / 100, r = n % 100
        var fin = r == 0 ? "" : dizaines(r)
        if !final && fin.hasSuffix("quatre-vingts") { fin.removeLast() }
        if c == 0 { return fin }
        let tete = c == 1 ? "cent" : U[c] + " cent" + (r == 0 && final ? "s" : "")
        return fin.isEmpty ? tete : tete + " " + fin
    }
    if n == 0 { return U[0] }
    let (milliards, millions, milliers, reste) = (groupes[0], groupes[1], groupes[2], groupes[3])
    var mots: [String] = []
    if milliards > 0 { mots.append(centaines(milliards, true) + " milliard" + (milliards > 1 ? "s" : "")) }
    if millions > 0 { mots.append(centaines(millions, true) + " million" + (millions > 1 ? "s" : "")) }
    if milliers > 0 { mots.append(milliers == 1 ? "mille" : centaines(milliers, false) + " mille") }
    if reste > 0 { mots.append(centaines(reste, true)) }
    return signe + mots.joined(separator: " ")
}

/** « lundi 9 novembre » → « Lundi 9 novembre ». */
func avecMajuscule(_ texte: String?, langue: String = "fr") -> String {
    guard let texte, let premiere = texte.first else { return "" }
    return String(premiere).uppercased(with: Locale(identifier: langue)) + texte.dropFirst()
}

/** « Direction générale » → « DG » : la première lettre des deux premiers mots. */
func initialesDe(_ texte: String?, langue: String = "fr") -> String {
    (texte ?? "").split(whereSeparator: { $0.isWhitespace }).prefix(2).compactMap { $0.first.map(String.init) }.joined().uppercased(with: Locale(identifier: langue))
}

private let MOTS_DES_DUREES: [String: [String]] = [
    "fr": ["à l’instant", "il y a # minute", "il y a # minutes", "il y a # heure", "il y a # heures", "il y a # jour", "il y a # jours", "il y a # mois", "il y a # mois", "il y a # an", "il y a # ans"],
    "en": ["just now", "# minute ago", "# minutes ago", "# hour ago", "# hours ago", "# day ago", "# days ago", "# month ago", "# months ago", "# year ago", "# years ago"],
    "es": ["ahora mismo", "hace # minuto", "hace # minutos", "hace # hora", "hace # horas", "hace # día", "hace # días", "hace # mes", "hace # meses", "hace # año", "hace # años"],
    "pt": ["agora mesmo", "há # minuto", "há # minutos", "há # hora", "há # horas", "há # dia", "há # dias", "há # mês", "há # meses", "há # ano", "há # anos"],
    "sw": ["sasa hivi", "dakika # iliyopita", "dakika # zilizopita", "saa # iliyopita", "saa # zilizopita", "siku # iliyopita", "siku # zilizopita", "mwezi # uliopita", "miezi # iliyopita", "mwaka # uliopita", "miaka # iliyopita"],
    "ln": ["sika oyo", "eleki miniti #", "eleki miniti #", "eleki ngonga #", "eleki ngonga #", "eleki mokɔlɔ #", "eleki mikɔlɔ #", "eleki sánzá #", "eleki sánzá #", "eleki mobú #", "eleki mibú #"],
]

/** Un nombre de minutes écoulées, en mots. */
func dureeEcoulee(_ minutes: Int, langue: String = "fr") -> String {
    let mots = MOTS_DES_DUREES[langue] ?? MOTS_DES_DUREES["fr"]!
    if minutes < 1 { return mots[0] }
    let (rang, n) = minutes < 60 ? (1, minutes) : minutes < 1440 ? (3, minutes / 60) : minutes < 43200 ? (5, minutes / 1440) : minutes < 525600 ? (7, minutes / 43200) : (9, minutes / 525600)
    return mots[n > 1 ? rang + 1 : rang].replacingOccurrences(of: "#", with: String(n))
}

/** « il y a 3 jours », « 3 days ago » ; rien pour une valeur absente. */
func formaterDepuis(_ valeur: String?, langue: String = "fr") -> String {
    guard let valeur, !valeur.isEmpty else { return "" }
    let lue: Date?
    if valeur.count == 10 { lue = jourDe(valeur) }
    else { lue = (try? Date(valeur, strategy: .iso8601.year().month().day().dateSeparator(.dash).time(includingFractionalSeconds: true).timeSeparator(.colon).timeZone(separator: .omitted))) ?? (try? Date(valeur, strategy: .iso8601)) }
    guard let lue else { return "" }
    return dureeEcoulee(Int((Date().timeIntervalSince(lue) / 60).rounded(.down)), langue: langue)
}
