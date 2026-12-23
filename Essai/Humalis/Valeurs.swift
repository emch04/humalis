// Produit par Humalis : les valeurs dont le type n'est connu qu'à l'exécution.
import Foundation
import CryptoKit

/** Ce qui s'écrit dans un texte : « {x} ». */
protocol AffichableHumalis {
    var enTexteHumalis: String { get }
}

/** Une donnée du serveur ou une fiche. */
protocol FicheHumalis: Codable, Hashable, Sendable, AffichableHumalis {
    init()
}

extension FicheHumalis {
    var enTexteHumalis: String { "" }
}

extension String: AffichableHumalis { var enTexteHumalis: String { self } }
extension Double: AffichableHumalis { var enTexteHumalis: String { formaterNombre(self) } }
extension Int: AffichableHumalis { var enTexteHumalis: String { formaterNombre(self) } }
extension Bool: AffichableHumalis { var enTexteHumalis: String { self ? "vrai" : "faux" } }
extension Array: AffichableHumalis where Element: AffichableHumalis {
    var enTexteHumalis: String { map(\.enTexteHumalis).joined(separator: ", ") }
}
extension Optional: AffichableHumalis where Wrapped: AffichableHumalis {
    var enTexteHumalis: String { self?.enTexteHumalis ?? "" }
}

func texteDe<T: AffichableHumalis>(_ valeur: T) -> String { valeur.enTexteHumalis }

/** Un nombre écrit à la française (« 4,5 ») ou à l'anglaise ; 0 pour ce qui n'en est pas un. */
func nombreDe(_ texte: String) -> Double {
    Double(texte.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: ",", with: ".")) ?? 0
}

/** Vrai si le texte se lit comme un nombre. */
func estUnNombre(_ texte: String) -> Bool {
    Double(texte.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: ",", with: ".")) != nil
}

/** Une valeur reçue dont la forme n'est pas déclarée dans le programme. */
enum ValeurHumalis: Codable, Hashable, Sendable, AffichableHumalis {
    case rien
    case booleen(Bool)
    case nombre(Double)
    case texte(String)
    case decimal(DecimalHumalis)
    case octets(OctetsHumalis)
    case liste([ValeurHumalis])
    case fiche([String: ValeurHumalis])

    init(from decoder: Decoder) throws {
        let boite = try decoder.singleValueContainer()
        if boite.decodeNil() { self = .rien }
        else if let v = try? boite.decode(Bool.self) { self = .booleen(v) }
        else if let v = try? boite.decode(Double.self) { self = .nombre(v) }
        else if let v = try? boite.decode(String.self) { self = .texte(v) }
        else if let v = try? boite.decode([ValeurHumalis].self) { self = .liste(v) }
        else if let v = try? boite.decode([String: ValeurHumalis].self) { self = .fiche(v) }
        else { self = .rien }
    }

    func encode(to encoder: Encoder) throws {
        var boite = encoder.singleValueContainer()
        switch self {
        case .rien: try boite.encodeNil()
        case .booleen(let v): try boite.encode(v)
        case .nombre(let v): try boite.encode(v)
        case .texte(let v): try boite.encode(v)
        case .decimal(let v): try boite.encode(v)
        case .octets(let v): try boite.encode(v)
        case .liste(let v): try boite.encode(v)
        case .fiche(let v): try boite.encode(v)
        }
    }

    /** Toute valeur du programme, passée par sa forme JSON. */
    init<T: Encodable>(_ valeur: T) {
        if let deja = valeur as? ValeurHumalis { self = deja; return }
        if let decimal = valeur as? DecimalHumalis { self = .decimal(decimal); return }
        if let octets = valeur as? OctetsHumalis { self = .octets(octets); return }
        guard let donnees = try? JSONEncoder().encode(valeur), let lue = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees) else {
            self = .rien
            return
        }
        self = lue
    }

    subscript(cle: String) -> ValeurHumalis {
        get {
            if case .fiche(let champs) = self { return champs[cle] ?? .rien }
            return .rien
        }
        set {
            if case .fiche(var champs) = self {
                champs[cle] = newValue
                self = .fiche(champs)
            }
        }
    }

    var enTexte: String {
        switch self {
        case .texte(let v): return v
        case .nombre(let v): return formaterNombre(v)
        case .decimal(let v): return v.enTexteHumalis
        case .octets(let v): return v.enTexteHumalis
        case .booleen(let v): return v ? "vrai" : "faux"
        case .liste(let v): return v.map(\.enTexte).joined(separator: ", ")
        default: return ""
        }
    }
    var enTexteHumalis: String { enTexte }

    var enNombre: Double {
        switch self {
        case .nombre(let v): return v
        case .decimal(let v): return v.enNombre
        case .texte(let v): return nombreDe(v)
        case .booleen(let v): return v ? 1 : 0
        default: return 0
        }
    }

    var enBooleen: Bool {
        switch self {
        case .booleen(let v): return v
        case .rien: return false
        case .nombre(let v): return v != 0
        case .texte(let v): return !v.isEmpty
        default: return true
        }
    }

    var enListe: [ValeurHumalis] {
        if case .liste(let v) = self { return v }
        return []
    }

    var longueur: Double {
        switch self {
        case .liste(let v): return Double(v.count)
        case .texte(let v): return Double(v.count)
        default: return 0
        }
    }

    var estRien: Bool { self == .rien }
    var estPresent: Bool { self != .rien }

    var estVide: Bool {
        switch self {
        case .rien: return true
        case .texte(let v): return v.isEmpty
        case .liste(let v): return v.isEmpty
        case .fiche(let v): return v.isEmpty
        default: return false
        }
    }

    /** La valeur lue comme un type du programme ; sinon la valeur donnée. */
    func converti<T: Decodable>(sinon: T) -> T {
        guard let donnees = try? JSONEncoder().encode(self), let lue = try? JSONDecoder().decode(T.self, from: donnees) else { return sinon }
        return lue
    }
}

/** Une fiche vers une autre de forme proche : les champs communs sont gardés. */
func convertirHumalis<A: Encodable, B: Decodable>(_ valeur: A, sinon: B) -> B {
    ValeurHumalis(valeur).converti(sinon: sinon)
}

extension KeyedDecodingContainer {
    /** Un champ absent ou d'une autre forme prend sa valeur vide : une réponse incomplète n'arrête pas l'application. */
    func lire<T: Decodable>(_ cle: Key, _ sinon: T) -> T {
        (try? decodeIfPresent(T.self, forKey: cle)) ?? sinon
    }

    /** Un identifiant : un texte, ou un nombre que l'on écrit en texte. */
    func lireIdentifiant(_ cle: Key) -> String {
        if let texte = try? decode(String.self, forKey: cle) { return texte }
        if let entier = try? decode(Int.self, forKey: cle) { return String(entier) }
        if let nombre = try? decode(Double.self, forKey: cle) { return String(nombre) }
        return ""
    }
}

// ─── Listes et nombres ─────────────────────────────────────────────────────

func somme(_ nombres: [Double]) -> Double { nombres.reduce(0, +) }
func moyenne(_ nombres: [Double]) -> Double { nombres.isEmpty ? 0 : somme(nombres) / Double(nombres.count) }
func minimum(_ nombres: [Double]) -> Double { nombres.min() ?? 0 }
func maximum(_ nombres: [Double]) -> Double { nombres.max() ?? 0 }

/**
 * « arrondi de x a 2 chiffres » : la moitié s'éloigne de zéro, sur le nombre tel qu'il s'écrit (1,005 donne 1,01, alors
 * que 1,005 × 100 vaut 100,49999999999999 en machine). Loin d'une moitié, la multiplication suffit et va plus vite.
 */
func arrondi(_ valeur: Double, chiffres: Int) -> Double {
    if !valeur.isFinite || valeur == valeur.rounded(.towardZero) { return valeur }
    let absolu = abs(valeur), signe = valeur < 0 ? -1.0 : 1.0
    if chiffres <= 22 {
        let facteur = pow(10, Double(chiffres))
        let p = absolu * facteur
        if p < 1_099_511_627_776 && abs(p - p.rounded(.down) - 0.5) > 1e-3 {
            let r = p.rounded() / facteur
            return r == 0 ? 0 : signe * r
        }
    }
    // Les chiffres les plus courts qui redonnent le nombre, et la place de la virgule.
    let ecrit = "\(absolu)"
    var mantisse = Substring(ecrit)
    var exposant = 0
    if let e = ecrit.firstIndex(where: { $0 == "e" || $0 == "E" }) {
        mantisse = ecrit[..<e]
        exposant = Int(ecrit[ecrit.index(after: e)...]) ?? 0
    }
    let morceaux = mantisse.split(separator: ".", omittingEmptySubsequences: false)
    let suite = Array((String(morceaux[0]) + (morceaux.count > 1 ? String(morceaux[1]) : "")).utf8)
    let garde = morceaux[0].count + exposant + chiffres
    if garde >= suite.count { return valeur }
    if garde < 0 { return 0 }
    let entier = (UInt64(String(decoding: suite[..<garde], as: UTF8.self)) ?? 0) + (suite[garde] >= 53 ? 1 : 0)
    if entier == 0 { return 0 }
    return signe * (Double("\(entier)e-\(chiffres)") ?? absolu)
}

/** « de 1 a 3 » : les entiers du début à la fin (rien si la fin est plus petite), 10 000 au plus. */
func intervalle(_ debut: Double, _ fin: Double) -> [Double] {
    guard debut.isFinite, fin.isFinite else { return [] }
    let bas = Int(debut.rounded(.down))
    let haut = min(Int(fin.rounded(.down)), bas + 9_999)
    return bas <= haut ? (bas...haut).map { Double($0) } : []
}

// ─── Le texte, le JSON et les dictionnaires ────────────────────────────────

/**
 * Un nombre écrit comme JavaScript l'écrit (String(x)) : les chiffres les plus courts qui redonnent le nombre (ceux
 * de Swift), puis la forme de JavaScript (1e+21, 1e-7, 0.000001, 100), toujours avec un « e » minuscule.
 */
func texteNombreJsHumalis(_ x: Double) -> String {
    if x.isNaN { return "NaN" }
    if x.isInfinite { return x < 0 ? "-Infinity" : "Infinity" }
    if x == 0 { return "0" }
    let ecrit = "\(abs(x))"
    var mantisse = Substring(ecrit)
    var exposant = 0
    if let e = ecrit.firstIndex(where: { $0 == "e" || $0 == "E" }) {
        mantisse = ecrit[..<e]
        exposant = Int(ecrit[ecrit.index(after: e)...]) ?? 0
    }
    let morceaux = mantisse.split(separator: ".", omittingEmptySubsequences: false)
    var chiffres = String(morceaux[0]) + (morceaux.count > 1 ? String(morceaux[1]) : "")
    var n = morceaux[0].count + exposant
    while chiffres.count > 1 && chiffres.hasPrefix("0") { chiffres.removeFirst(); n -= 1 }
    while chiffres.count > 1 && chiffres.hasSuffix("0") { chiffres.removeLast() }
    let k = chiffres.count
    var texte: String
    if k <= n && n <= 21 { texte = chiffres + String(repeating: "0", count: n - k) }
    else if 0 < n && n <= 21 { texte = String(chiffres.prefix(n)) + "." + String(chiffres.dropFirst(n)) }
    else if -6 < n && n <= 0 { texte = "0." + String(repeating: "0", count: -n) + chiffres }
    else {
        let e = n - 1
        let signe = e >= 0 ? "+" : "-"
        texte = (k == 1 ? chiffres : String(chiffres.prefix(1)) + "." + String(chiffres.dropFirst())) + "e" + signe + String(abs(e))
    }
    return x < 0 ? "-" + texte : texte
}

/** Un texte en JSON, échappé comme JSON.stringify. */
func jsonTexteHumalis(_ t: String) -> String {
    var sortie = "\""
    for s in t.unicodeScalars {
        switch s {
        case "\"": sortie += "\\\""
        case "\\": sortie += "\\\\"
        case "\n": sortie += "\\n"
        case "\r": sortie += "\\r"
        case "\t": sortie += "\\t"
        case "\u{08}": sortie += "\\b"
        case "\u{0C}": sortie += "\\f"
        default:
            if s.value < 0x20 { sortie += String(format: "\\u%04x", s.value) } else { sortie.unicodeScalars.append(s) }
        }
    }
    return sortie + "\""
}

extension ValeurHumalis {
    /** Comme JavaScript l'écrit : 3 (pas 3,0), un texte tel quel, une liste ou une fiche en JSON. */
    var brutHumalis: String {
        switch self {
        case .rien: return ""
        case .booleen(let v): return v ? "true" : "false"
        case .nombre(let v): return texteNombreJsHumalis(v)
        case .texte(let v): return v
        case .decimal(let v): return v.enTexteHumalis
        case .octets(let v): return v.enTexteHumalis
        case .liste, .fiche: return enJsonHumalis(self)
        }
    }
}

/** Un texte pour un message d'erreur : coupé s'il est long. */
func extraitHumalis(_ texte: String) -> String {
    texte.unicodeScalars.count > 40 ? String(String.UnicodeScalarView(texte.unicodeScalars.prefix(39))) + "…" : texte
}

/** « decouper t par "," » : les morceaux du texte ; par "" : chaque caractère. */
func decouperHumalis(_ texte: String, _ separateur: String) -> [String] {
    if separateur.isEmpty { return texte.unicodeScalars.map { String($0) } }
    return texte.components(separatedBy: separateur)
}

/** « joindre l avec ", " » : les éléments, mis bout à bout. */
func joindreHumalis(_ liste: [ValeurHumalis], _ separateur: String) -> String {
    liste.map(\.brutHumalis).joined(separator: separateur)
}

/** « caractere 3 de t », « caracteres 2 a 5 de t » : les positions vont de 1 à la longueur du texte. */
func caracteresHumalis(_ texte: String, _ debut: Double, _ fin: Double? = nil) -> String {
    let lettres = Array(texte.unicodeScalars)
    let mot = fin == nil ? "caractere \(ValeurHumalis.nombre(debut).brutHumalis)" : "caracteres \(ValeurHumalis.nombre(debut).brutHumalis) a \(ValeurHumalis.nombre(fin!).brutHumalis)"
    for position in fin == nil ? [debut] : [debut, fin!] {
        guard position.isFinite, position.rounded(.towardZero) == position, position >= 1, position <= Double(lettres.count) else {
            let taille = lettres.isEmpty ? "le texte est vide" : "le texte a \(lettres.count) caractère\(lettres.count > 1 ? "s" : ""), de la position 1 à \(lettres.count)"
            fatalError("« \(mot) de … » : \(position.rounded(.towardZero) == position ? taille : "la position est un nombre entier").")
        }
    }
    let a = Int(debut) - 1
    let b = fin.map { Int($0) } ?? Int(debut)
    return b <= a ? "" : String(String.UnicodeScalarView(lettres[a..<b]))
}

/** « place de "x" dans t » : la position du premier « x », à partir de 1 ; 0 s'il n'y est pas. */
func placeHumalis(_ cherche: String, _ texte: String) -> Double {
    guard let ici = texte.range(of: cherche) else { return 0 }
    return Double(texte[..<ici.lowerBound].unicodeScalars.count + 1)
}

/** « sans espaces de t ». */
func sansEspacesHumalis(_ texte: String) -> String {
    texte.trimmingCharacters(in: .whitespacesAndNewlines)
}

/** « en nombre de "4,5" » : la virgule ou le point, et les espaces des milliers, sont acceptés. */
func enNombreHumalis(_ texte: String) -> Double {
    var ecrit = texte.trimmingCharacters(in: .whitespacesAndNewlines).unicodeScalars.filter { !CharacterSet.whitespaces.contains($0) }.map { String($0) }.joined()
    if let virgule = ecrit.range(of: ",") { ecrit.replaceSubrange(virgule, with: ".") }
    guard let nombre = Double(ecrit), nombre.isFinite else { fatalError("« en nombre de » : « \(extraitHumalis(texte)) » n'est pas un nombre.") }
    return nombre
}

func enNombreHumalis(_ valeur: ValeurHumalis) -> Double {
    switch valeur {
    case .decimal(let nombre): return nombre.enNombre
    case .nombre(let nombre): return nombre
    default: return enNombreHumalis(valeur.enTexte)
    }
}

/** « lire json t » : la valeur écrite en JSON. */
func lireJsonHumalis(_ texte: String) -> ValeurHumalis {
    guard let donnees = texte.data(using: .utf8), let valeur = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees),
          (try? JSONSerialization.jsonObject(with: donnees, options: [.fragmentsAllowed])) != nil else {
        fatalError("« lire json » : ce texte n'est pas du JSON valide.")
    }
    return valeur
}

/** « en json de v » : la valeur écrite en JSON, comme JavaScript (clés dans l'ordre alphabétique). */
func enJsonHumalis(_ valeur: ValeurHumalis) -> String {
    switch valeur {
    case .rien: return "null"
    case .booleen(let v): return v ? "true" : "false"
    case .nombre(let v): return v.isFinite ? texteNombreJsHumalis(v) : "null"
    case .texte(let v): return jsonTexteHumalis(v)
    case .decimal(let v): return jsonTexteHumalis(v.canonique)
    case .octets(let v): return "[" + v.donnees.map { String($0) }.joined(separator: ",") + "]"
    case .liste(let v): return "[" + v.map { enJsonHumalis($0) }.joined(separator: ",") + "]"
    case .fiche(let v):
        let paires = v.sorted { $0.key < $1.key }.map { jsonTexteHumalis($0.key) + ":" + enJsonHumalis($0.value) }
        return "{" + paires.joined(separator: ",") + "}"
    }
}

/** « dictionnaire vide ». */
func dictionnaireHumalis() -> ValeurHumalis { .fiche([:]) }

/** Les clés et valeurs d'un dictionnaire, sinon l'application s'arrête en disant comment en créer un. */
func dictionnaireLuHumalis(_ valeur: ValeurHumalis, _ mot: String) -> [String: ValeurHumalis] {
    guard case .fiche(let champs) = valeur else { fatalError("« \(mot) » lit un dictionnaire ; \(extraitHumalis(valeur.brutHumalis)) n'en est pas un (variable compte = dictionnaire vide).") }
    return champs
}

/** « valeur de cle dans d » : rien si la clé n'y est pas. */
func valeurDansHumalis(_ cle: ValeurHumalis, _ dictionnaire: ValeurHumalis) -> ValeurHumalis {
    dictionnaireLuHumalis(dictionnaire, "valeur de … dans")[cle.brutHumalis] ?? .rien
}

/** « cles de d » : dans l'ordre alphabétique (le même sur toutes les cibles). */
func clesHumalis(_ dictionnaire: ValeurHumalis) -> [String] {
    dictionnaireLuHumalis(dictionnaire, "cles de").keys.sorted()
}

/** « d a la cle k ». */
func aLaCleHumalis(_ cle: ValeurHumalis, _ dictionnaire: ValeurHumalis) -> Bool {
    dictionnaireLuHumalis(dictionnaire, "a la cle")[cle.brutHumalis] != nil
}

/** « changer valeur de cle dans d par v ». */
/** « retirer la cle k de d » : la clé quitte le dictionnaire (une clé absente ne change rien). */
func retirerCleHumalis(_ dictionnaire: inout ValeurHumalis, _ cle: ValeurHumalis) {
    var champs = dictionnaireLuHumalis(dictionnaire, "retirer la cle … de")
    dictionnaire = .rien
    champs.removeValue(forKey: cle.brutHumalis)
    dictionnaire = .fiche(champs)
}

/** Une valeur souple, ou rien : « null » d'une API reste une absence, jamais un zéro ou un texte vide. */
func presenteHumalis(_ v: ValeurHumalis) -> ValeurHumalis? { v.estRien ? nil : v }

func changerValeurHumalis(_ dictionnaire: inout ValeurHumalis, _ cle: ValeurHumalis, _ valeur: ValeurHumalis) {
    var champs = dictionnaireLuHumalis(dictionnaire, "changer valeur de … dans")
    // La valeur lâche son dictionnaire avant le changement : Swift le change alors sur place.
    dictionnaire = .rien
    champs[cle.brutHumalis] = valeur
    dictionnaire = .fiche(champs)
}

/** « pour chaque n de 1 a fin » dans une fonction : tous les entiers du début à la fin, sans plafond. */
func tousLesEntiers(_ debut: Double, _ fin: Double) -> StrideThrough<Double> {
    guard debut.isFinite, fin.isFinite else { return stride(from: 1, through: 0, by: 1) }
    return stride(from: debut.rounded(.down), through: fin.rounded(.down), by: 1)
}

/** Pourquoi une position ne convient pas à une liste : elle est vide, ou va de 1 à sa taille. */
func positionRefusee(_ position: Double, _ taille: Int) -> String {
    let lue = position.rounded(.towardZero) == position && position.isFinite ? String(Int(position)) : String(position)
    if position.rounded(.towardZero) != position || !position.isFinite { return "« element \(lue) de … » : la position est un nombre entier." }
    return taille == 0 ? "« element \(lue) de … » : la liste est vide." : "« element \(lue) de … » : la liste a \(taille) élément\(taille > 1 ? "s" : ""), de la position 1 à \(taille)."
}

/** « element 3 de nombres » : l'élément à cette position (la première est 1) ; hors de la liste, l'application s'arrête en le disant. */
func elementHumalis<T>(_ position: Double, _ liste: [T]) -> T {
    guard position.isFinite, position.rounded(.towardZero) == position, position >= 1, position <= Double(liste.count) else {
        fatalError(positionRefusee(position, liste.count))
    }
    return liste[Int(position) - 1]
}

/** « changer element 3 de nombres par v » : la liste change à cette position. */
func changerElementHumalis<T>(_ liste: inout [T], _ position: Double, _ valeur: T) {
    guard position.isFinite, position.rounded(.towardZero) == position, position >= 1, position <= Double(liste.count) else {
        fatalError(positionRefusee(position, liste.count))
    }
    liste[Int(position) - 1] = valeur
}

/** « changer element 3 de l par v » sur une valeur souple (une liste dont le type n'est connu qu'à l'exécution). */
func changerElementHumalis(_ liste: inout ValeurHumalis, _ position: Double, _ valeur: ValeurHumalis) {
    guard case .liste(var elements) = liste else { fatalError(positionRefusee(position, 0)) }
    // La valeur lâche sa liste avant le changement : Swift la change alors sur place, sans la recopier.
    liste = .rien
    changerElementHumalis(&elements, position, valeur)
    liste = .liste(elements)
}

/** « liste de 10 fois 0 » : n fois la même valeur. */
func listeHumalis<T>(_ nombre: Double, _ valeur: T) -> [T] {
    guard nombre.isFinite, nombre.rounded(.towardZero) == nombre, nombre >= 0 else {
        fatalError("« liste de \(nombre) fois … » : le nombre d'éléments est un entier, zéro ou plus.")
    }
    return Array(repeating: valeur, count: Int(nombre))
}

/** « racine de x » : un nombre négatif n'a pas de racine. */
func racineHumalis(_ nombre: Double) -> Double {
    guard nombre >= 0 else { fatalError("« racine de \(nombre) » : un nombre négatif n'a pas de racine.") }
    return nombre.squareRoot()
}

/** « reste de a par b » : le signe suit celui de a. */
func resteHumalis(_ nombre: Double, _ diviseur: Double) -> Double {
    guard diviseur != 0 else { fatalError("« reste de \(nombre) par 0 » : on ne divise pas par zéro.") }
    return nombre.truncatingRemainder(dividingBy: diviseur)
}

/** « quotient de a par b » : la division entière, arrondie vers zéro. */
func quotientHumalis(_ nombre: Double, _ diviseur: Double) -> Double {
    guard diviseur != 0 else { fatalError("« quotient de \(nombre) par 0 » : on ne divise pas par zéro.") }
    return (nombre / diviseur).rounded(.towardZero)
}

func hasard(_ minimum: Double, _ maximum: Double) -> Double {
    let bas = Int(minimum.rounded())
    let haut = Int(maximum.rounded())
    return bas <= haut ? Double(Int.random(in: bas...haut)) : minimum
}

func trier<T>(_ liste: [T], decroissant: Bool, par cle: (T) -> String) -> [T] {
    liste.sorted {
        let ordre = cle($0).compare(cle($1), locale: Locale(identifier: "fr_FR"))
        return decroissant ? ordre == .orderedDescending : ordre == .orderedAscending
    }
}

func trier<T>(_ liste: [T], decroissant: Bool, par cle: (T) -> Double) -> [T] {
    liste.sorted { decroissant ? cle($0) > cle($1) : cle($0) < cle($1) }
}

// ─── Les nombres, les dates et les motifs ────────────────────────────────

func puissanceHumalis(_ base: Double, _ exposant: Double) -> Double { puissanceExacteHumalis(base, exposant) }
func valeurAbsolueHumalis(_ n: Double) -> Double { Swift.abs(n) }

// Les nombres du matériel : des entiers de 32 bits sans signe.
func motBinaireHumalis(_ mot: String, _ n: Double) -> UInt32 {
    guard n >= 0, n <= 4294967295, n == n.rounded() else { fatalError("« \(mot) » calcule sur des nombres entiers de 0 à 4294967295 ; \(formaterNombre(n)) n'en est pas un.") }
    return UInt32(n)
}
func rangBinaireHumalis(_ n: Double) -> UInt32 {
    guard n >= 0, n <= 31, n == n.rounded() else { fatalError("un décalage va de 0 à 31 bits ; \(formaterNombre(n)) n'y est pas.") }
    return UInt32(n)
}
func etBinaireHumalis(_ a: Double, _ b: Double) -> Double { Double(motBinaireHumalis("et binaire", a) & motBinaireHumalis("et binaire", b)) }
func ouBinaireHumalis(_ a: Double, _ b: Double) -> Double { Double(motBinaireHumalis("ou binaire", a) | motBinaireHumalis("ou binaire", b)) }
func ouExclusifHumalis(_ a: Double, _ b: Double) -> Double { Double(motBinaireHumalis("ou exclusif", a) ^ motBinaireHumalis("ou exclusif", b)) }
func nonBinaireHumalis(_ a: Double) -> Double { Double(~motBinaireHumalis("non binaire", a)) }
func decalageGaucheHumalis(_ a: Double, _ n: Double) -> Double { Double(motBinaireHumalis("decale de", a) << rangBinaireHumalis(n)) }
func decalageDroiteHumalis(_ a: Double, _ n: Double) -> Double { Double(motBinaireHumalis("decale de", a) >> rangBinaireHumalis(n)) }
func bitHumalis(_ a: Double, _ n: Double) -> Bool { (motBinaireHumalis("bit … de", a) >> rangBinaireHumalis(n)) & 1 == 1 }
func entierDeOctetsHumalis(_ liste: [Double], _ debut: Double, _ fin: Double, _ fort: Bool, _ signe: Bool) -> Double {
    guard debut == debut.rounded(), fin == fin.rounded(), debut >= 1, fin >= debut, Int(fin) <= liste.count, fin - debut <= 5 else {
        fatalError("« entier de » prend de 1 à 6 octets de la liste (positions 1 à \(liste.count)) ; \(formaterNombre(debut)) a \(formaterNombre(fin)) n'y est pas.")
    }
    var octets = Array(liste[(Int(debut) - 1)..<Int(fin)])
    if !fort { octets.reverse() }
    var n = 0.0
    for o in octets {
        guard o >= 0, o <= 255, o == o.rounded() else { fatalError("« entier de » assemble des octets (de 0 à 255) ; \(formaterNombre(o)) n'en est pas un.") }
        n = n * 256 + o
    }
    if signe && n >= pow(2, Double(8 * octets.count - 1)) { n -= pow(2, Double(8 * octets.count)) }
    return n
}
/// « entier de » sur de vrais octets : seulement les 1 à 6 octets demandés sont lus (mêmes contrôles, mêmes messages).
func entierDeOctetsHumalis(octets donnees: Data, _ debut: Double, _ fin: Double, _ fort: Bool, _ signe: Bool) -> Double {
    guard debut == debut.rounded(), fin == fin.rounded(), debut >= 1, fin >= debut, Int(fin) <= donnees.count, fin - debut <= 5 else {
        fatalError("« entier de » prend de 1 à 6 octets de la liste (positions 1 à \(donnees.count)) ; \(formaterNombre(debut)) a \(formaterNombre(fin)) n'y est pas.")
    }
    let depart = donnees.startIndex + Int(debut) - 1
    var octets = donnees[depart..<(depart + Int(fin - debut) + 1)].map { Double($0) }
    if !fort { octets.reverse() }
    var n = 0.0
    for o in octets { n = n * 256 + o }
    if signe && n >= pow(2, Double(8 * octets.count - 1)) { n -= pow(2, Double(8 * octets.count)) }
    return n
}
func arrondiInferieurHumalis(_ n: Double) -> Double { n.rounded(.down) }
func arrondiSuperieurHumalis(_ n: Double) -> Double { n.rounded(.up) }
func sinusHumalis(_ n: Double) -> Double { sinusExactHumalis(n) }
func cosinusHumalis(_ n: Double) -> Double { cosinusExactHumalis(n) }

/** L'état de chaque graine : « hasard entre 1 et 6 avec la graine 42 » donne la même suite à chaque lancement. */
@MainActor var grainesHumalis: [UInt32: UInt32] = [:]

/** Le tirage suivant de la graine (mulberry32, le même calcul en 32 bits que sur les autres cibles), bornes comprises. */
@MainActor func hasardGraineHumalis(_ minimum: Double, _ maximum: Double, _ graine: Double) -> Double {
    let bas = (minimum + 0.5).rounded(.down)
    let haut = (maximum + 0.5).rounded(.down)
    let cle = graine.isFinite ? UInt32(truncatingIfNeeded: Int64(graine.rounded(.towardZero))) : 0
    var etat = grainesHumalis[cle] ?? cle
    etat = etat &+ 0x6D2B79F5
    grainesHumalis[cle] = etat
    var t = etat
    t = (t ^ (t >> 15)) &* (t | 1)
    t ^= t &+ ((t ^ (t >> 7)) &* (t | 61))
    let tirage = Double(t ^ (t >> 14)) / 4294967296
    return haut < bas ? bas : bas + (tirage * (haut - bas + 1)).rounded(.down)
}

/** L'année, le mois et le jour d'une date (AAAA-MM-JJ, une heure peut suivre). */
func dateLueHumalis(_ mot: String, _ date: String) -> (Int, Int, Int) {
    let morceaux = jourLocalHumalis(date).split(separator: "-")
    guard date.count >= 10, morceaux.count == 3, morceaux[0].count == 4, let a = Int(morceaux[0]), let m = Int(morceaux[1]), let j = Int(morceaux[2]) else {
        fatalError("« \(mot) » lit une date (AAAA-MM-JJ) ; « \(extraitHumalis(date)) » n'en est pas une.")
    }
    return (a, m, j)
}

func anneeHumalis(_ date: String) -> Double {
    Double(dateLueHumalis("annee de", date).0)
}
func moisHumalis(_ date: String) -> Double {
    Double(dateLueHumalis("mois de", date).1)
}
func jourDuMoisHumalis(_ date: String) -> Double {
    Double(dateLueHumalis("jour du mois de", date).2)
}

func fuseauHoraireHumalis() -> String { TimeZone.current.identifier }

private func fuseauLuHumalis(_ nom: String) throws -> TimeZone {
    guard nom.range(of: "^[A-Za-z][A-Za-z0-9_+/-]*$", options: .regularExpression) != nil,
          let fuseau = TimeZone(identifier: nom) else {
        throw ErreurHumalis.refus("le fuseau « \(nom) » est inconnu.")
    }
    return fuseau
}

private func formatFuseauHumalis(_ format: String, _ fuseau: TimeZone) -> DateFormatter {
    let resultat = DateFormatter()
    resultat.locale = Locale(identifier: "en_US_POSIX")
    resultat.calendar = Calendar(identifier: .gregorian)
    resultat.timeZone = fuseau
    resultat.dateFormat = format
    return resultat
}

private func heureLueHumalis(_ instant: String, _ fuseau: TimeZone) throws -> String {
    if let heure = heureDInstantHumalis(instant, fuseau) { return heure }
    let iso = ISO8601DateFormatter()
    iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    let avecFractions = iso.date(from: instant)
    iso.formatOptions = [.withInternetDateTime]
    guard let date = avecFractions ?? iso.date(from: instant) else {
        throw ErreurHumalis.refus("« heure de » attend un instant ; « \(instant) » n’en est pas un.")
    }
    return formatFuseauHumalis("HH:mm", fuseau).string(from: date)
}

func heureLocaleHumalisEssai(_ instant: String) throws -> String {
    try heureLueHumalis(instant, TimeZone.current)
}

func heureDansFuseauHumalisEssai(_ instant: String, _ nom: String) throws -> String {
    try heureLueHumalis(instant, fuseauLuHumalis(nom))
}

func dateEtHeureHumalisEssai(_ texte: String, _ nom: String) throws -> String {
    let fuseau = try fuseauLuHumalis(nom)
    let utc = TimeZone(secondsFromGMT: 0)!
    let format = formatFuseauHumalis("yyyy-MM-dd HH:mm", utc)
    guard let murale = format.date(from: texte), format.string(from: murale) == texte, !texte.hasPrefix("0000") else {
        throw ErreurHumalis.refus("« date et heure » attend une date au format AAAA-MM-JJ HH:MM ; « \(texte) » n’en est pas une.")
    }
    let candidats = [-86400.0, 0, 86400].map { delta in
        let decalage = fuseau.secondsFromGMT(for: murale.addingTimeInterval(delta))
        return murale.addingTimeInterval(-Double(decalage))
    }.filter { candidat in
        candidat.addingTimeInterval(Double(fuseau.secondsFromGMT(for: candidat))) == murale
    }
    guard let instant = candidats.min() else {
        throw ErreurHumalis.refus("la date et heure « \(texte) » n’existe pas dans le fuseau « \(nom) ».")
    }
    let iso = ISO8601DateFormatter()
    iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return iso.string(from: instant)
}

func heureLocaleHumalis(_ instant: String) -> String {
    fuseauSansErreurHumalis { try heureLocaleHumalisEssai(instant) }
}

/** Un seul calendrier pour toute l'application : en créer un à chaque date se voyait dans une longue liste. */
let calendrierHumalis: Calendar = {
    var c = Calendar(identifier: .gregorian)
    c.timeZone = .autoupdatingCurrent
    return c
}()

/** Le nombre de jours depuis le 1er janvier 1970 ; un jour qui n'existe pas (31 février) déborde sur le mois suivant. */
private func joursDepuis1970(_ annee: Int, _ mois: Int, _ jour: Int) -> Int {
    let a = mois <= 2 ? annee - 1 : annee
    let ere = (a >= 0 ? a : a - 399) / 400, dansEre = a - ere * 400
    let dansAnnee = (153 * (mois + (mois > 2 ? -3 : 9)) + 2) / 5 + jour - 1
    return ere * 146097 + dansEre * 365 + dansEre / 4 - dansEre / 100 + dansAnnee - 719468
}

/** L'année, le mois et le jour d'un nombre de jours depuis le 1er janvier 1970. */
private func dateDesJours(_ jours: Int) -> (Int, Int, Int) {
    let z = jours + 719468, ere = (z >= 0 ? z : z - 146096) / 146097, dansEre = z - ere * 146097
    let an = (dansEre - dansEre / 1460 + dansEre / 36524 - dansEre / 146096) / 365
    let dansAnnee = dansEre - (365 * an + an / 4 - an / 100), m = (5 * dansAnnee + 2) / 153
    let mois = m < 10 ? m + 3 : m - 9
    return (an + ere * 400 + (mois <= 2 ? 1 : 0), mois, dansAnnee - (153 * m + 2) / 5 + 1)
}

/**
 * Les millisecondes d'un jour ou d'un instant écrit ; « aFuseau » : il dit le sien (« Z », « +02:00 ») ; « secondes » : il
 * les écrit. Lu caractère par caractère : une expression régulière coûtait plusieurs millièmes de seconde par date.
 */
private func instantLuHumalis(_ texte: String?) -> (ms: Double, aFuseau: Bool, secondes: Bool) {
    let illisible = (ms: Double.nan, aFuseau: false, secondes: false)
    guard var texte = texte?.trimmingCharacters(in: .whitespacesAndNewlines) else { return illisible }
    return texte.withUTF8 { c in
        var i = 0
        func chiffres(_ combien: Int) -> Int? {
            guard i + combien <= c.count else { return nil }
            var n = 0
            for k in i..<(i + combien) { guard c[k] >= 48, c[k] <= 57 else { return nil }; n = n * 10 + Int(c[k] - 48) }
            i += combien
            return n
        }
        func signe(_ s: UInt8) -> Bool { if i < c.count, c[i] == s { i += 1; return true }; return false }
        guard let annee = chiffres(4), signe(45), let mois = chiffres(2), signe(45), let jour = chiffres(2), (1...12).contains(mois), (1...31).contains(jour) else { return illisible }
        var heure = 0, minute = 0, seconde = 0, milli = 0, decalage: Int?, aSecondes = false
        if i < c.count {
            guard signe(84) || signe(116) || signe(32), let h = chiffres(2), signe(58), let m = chiffres(2), h < 24, m < 60 else { return illisible }
            (heure, minute) = (h, m)
            if signe(58) { guard let s = chiffres(2), s < 60 else { return illisible }; seconde = s; aSecondes = true }
            if signe(46) {
                var lus = 0
                while let d = chiffres(1) { if lus < 3 { milli = milli * 10 + d }; lus += 1; if lus > 9 { return illisible } }
                guard lus > 0 else { return illisible }
                for _ in min(lus, 3)..<3 { milli *= 10 }
            }
            if signe(90) || signe(122) { decalage = 0 } else if i < c.count {
                let moins = c[i] == 45
                guard signe(43) || signe(45), let h = chiffres(2) else { return illisible }
                _ = signe(58)
                guard let m = chiffres(2), h * 60 + m <= 18 * 60 else { return illisible }
                decalage = (h * 3600 + m * 60) * (moins ? -1 : 1)
            }
            guard i == c.count else { return illisible }
        }
        if let decalage {
            let total = joursDepuis1970(annee, mois, jour) * 86400 + heure * 3600 + minute * 60 + seconde - decalage
            return (Double(total) * 1000 + Double(milli), true, aSecondes)
        }
        guard let date = calendrierHumalis.date(from: DateComponents(year: annee, month: mois, day: jour, hour: heure, minute: minute, second: seconde)) else { return illisible }
        return ((date.timeIntervalSince1970 * 1000).rounded() + Double(milli), false, aSecondes)
    }
}

/** L'ordre de deux dates d'une API : -1, 0 ou 1 ; « pas un nombre » si l'une manque ou ne se lit pas. */
func comparerDatesHumalis(_ gauche: String?, _ droite: String?) -> Double {
    let ecart = instantLuHumalis(gauche).ms - instantLuHumalis(droite).ms
    return ecart.isNaN ? .nan : ecart < 0 ? -1 : ecart > 0 ? 1 : 0
}

/** Le jour d'une date, « AAAA-MM-JJ » : celui de l'appareil pour un instant avec son fuseau, sinon le jour écrit. */
func jourLocalHumalis(_ texte: String) -> String {
    let lu = instantLuHumalis(texte)
    guard lu.aFuseau, !lu.ms.isNaN else { return String(texte.prefix(10)) }
    let secondes = Int((lu.ms / 1000).rounded(.down)) + TimeZone.autoupdatingCurrent.secondsFromGMT(for: Date(timeIntervalSince1970: lu.ms / 1000))
    let (a, m, j) = dateDesJours(Int((Double(secondes) / 86400).rounded(.down)))
    return ecrireDateHumalis(a, m, j)
}

/** « 2026-01-07 ». */
func ecrireDateHumalis(_ annee: Int, _ mois: Int, _ jour: Int) -> String {
    func deux(_ n: Int) -> String { n < 10 ? "0\(n)" : "\(n)" }
    return "\(annee < 1000 ? String(repeating: "0", count: max(0, 4 - "\(annee)".count)) : "")\(annee)-\(deux(mois))-\(deux(jour))"
}

/** « 14:05 », l'heure d'un instant complet dans un fuseau ; rien si le texte n'en est pas un. */
func heureDInstantHumalis(_ texte: String, _ fuseau: TimeZone) -> String? {
    let lu = instantLuHumalis(texte)
    guard lu.aFuseau, lu.secondes, !lu.ms.isNaN else { return nil }
    let secondes = Int((lu.ms / 1000).rounded(.down)) + fuseau.secondsFromGMT(for: Date(timeIntervalSince1970: lu.ms / 1000))
    let minutes = ((secondes % 86400 + 86400) % 86400) / 60
    return "\(minutes / 60 < 10 ? "0" : "")\(minutes / 60):\(minutes % 60 < 10 ? "0" : "")\(minutes % 60)"
}

func heureDansFuseauHumalis(_ instant: String, _ nom: String) -> String {
    fuseauSansErreurHumalis { try heureDansFuseauHumalisEssai(instant, nom) }
}

func dateEtHeureHumalis(_ texte: String, _ nom: String) -> String {
    fuseauSansErreurHumalis { try dateEtHeureHumalisEssai(texte, nom) }
}

private func fuseauSansErreurHumalis(_ lire: () throws -> String) -> String {
    do { return try lire() }
    catch { fatalError(raisonDe(error)) }
}

/** « jour de la semaine de d » : « lundi »… « dimanche ». */
func jourDeLaSemaineHumalis(_ date: String) -> String {
    let (a, m, j) = dateLueHumalis("jour de la semaine de", date)
    var calendrier = Calendar(identifier: .gregorian)
    calendrier.timeZone = TimeZone(identifier: "UTC")!
    let jour = calendrier.date(from: DateComponents(year: a, month: m, day: j)).map { calendrier.component(.weekday, from: $0) } ?? 1
    return ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"][jour - 1]
}

/** Un motif (expression régulière) ; les motifs de JavaScript courants s'écrivent de la même façon ici. */
func motifLuHumalis(_ mot: String, _ motif: String) -> NSRegularExpression {
    guard let expression = try? NSRegularExpression(pattern: motif) else {
        fatalError("« \(mot) » : le motif « \(extraitHumalis(motif)) » n'est pas valide.")
    }
    return expression
}

/** « t correspond au motif "…" » (le nom « correspondHumalis » est pris par la vérification des champs). */
func correspondAuMotifHumalis(_ texte: String, _ motif: String) -> Bool {
    motifLuHumalis("correspond au motif", motif).firstMatch(in: texte, range: NSRange(texte.startIndex..., in: texte)) != nil
}

/** « trouver le motif "…" dans t » : chaque morceau trouvé, dans l'ordre. */
func trouverMotifHumalis(_ motif: String, _ texte: String) -> [String] {
    motifLuHumalis("trouver le motif", motif).matches(in: texte, range: NSRange(texte.startIndex..., in: texte)).compactMap { Range($0.range, in: texte).map { String(texte[$0]) } }
}

// ─── Les ensembles, les nombres, les listes, les dates, l'empreinte, base64 et CSV ─────

/** « (nombre entre -90 et 90) » : vérifié à l'entrée d'une fonction. */
func bornesHumalis(_ n: Double, _ min: Double, _ max: Double, _ ou: String) {
    guard n >= min, n <= max else { fatalError("\(ou) un nombre entre \(formaterNombre(min)) et \(formaterNombre(max)) ; \(formaterNombre(n)) n'y est pas.") }
}

/** Un nombre devenu « nombre entier » (Int) : une virgule est une erreur qui dit où. */
func entierDeHumalis(_ n: Double, _ ou: String) -> Int {
    guard n == n.rounded(), n.isFinite, abs(n) < 9.2e18 else { fatalError("\(ou) attend un nombre entier ; \(formaterNombre(n)) n'en est pas un.") }
    return Int(n)
}

/** « + », « - », « * » entre nombres entiers (Int) : exacts, et une erreur qui le dit au-delà du plus grand Int. */
func plusEntierHumalis(_ a: Int, _ b: Int) -> Int {
    let (r, depasse) = a.addingReportingOverflow(b)
    if depasse { fatalError("« + » : le résultat dépasse le plus grand nombre entier (9 223 372 036 854 775 807).") }
    return r
}
func moinsEntierHumalis(_ a: Int, _ b: Int) -> Int {
    let (r, depasse) = a.subtractingReportingOverflow(b)
    if depasse { fatalError("« - » : le résultat dépasse le plus grand nombre entier (9 223 372 036 854 775 807).") }
    return r
}
/** « quotient de a par b » entre nombres entiers : la division entière, arrondie vers zéro, exacte. */
func quotientEntierHumalis(_ a: Int, _ b: Int) -> Int {
    guard b != 0 else { fatalError("« quotient de \(a) par 0 » : on ne divise pas par zéro.") }
    let (r, depasse) = a.dividedReportingOverflow(by: b)
    if depasse { fatalError("« quotient » : le résultat dépasse le plus grand nombre entier (9 223 372 036 854 775 807).") }
    return r
}
/** « reste de a par b » entre nombres entiers : le signe suit celui de a. */
func resteEntierHumalis(_ a: Int, _ b: Int) -> Int {
    guard b != 0 else { fatalError("« reste de \(a) par 0 » : on ne divise pas par zéro.") }
    return a.remainderReportingOverflow(dividingBy: b).partialValue
}
func foisEntierHumalis(_ a: Int, _ b: Int) -> Int {
    let (r, depasse) = a.multipliedReportingOverflow(by: b)
    if depasse { fatalError("« * » : le résultat dépasse le plus grand nombre entier (9 223 372 036 854 775 807).") }
    return r
}

/** « (nombre entier) » : vérifié à l'entrée d'une fonction. */
func entierHumalis(_ n: Double, _ ou: String) {
    guard n == n.rounded(), n.isFinite else { fatalError("\(ou) attend un nombre entier ; \(formaterNombre(n)) n'en est pas un.") }
}

/** « ensemble de l » : chaque valeur une fois, dans l'ordre où elle apparaît. */
func ensembleDeHumalis<T: Equatable>(_ liste: [T]) -> [T] {
    var resultat: [T] = []
    for v in liste where !resultat.contains(v) { resultat.append(v) }
    return resultat
}
func unionHumalis<T: Equatable>(_ a: [T], _ b: [T]) -> [T] { ensembleDeHumalis(a + b) }
func intersectionHumalis<T: Equatable>(_ a: [T], _ b: [T]) -> [T] { ensembleDeHumalis(a.filter { b.contains($0) }) }
func differenceHumalis<T: Equatable>(_ a: [T], _ b: [T]) -> [T] { ensembleDeHumalis(a.filter { !b.contains($0) }) }

func logarithmeHumalis(_ n: Double) -> Double {
    guard n > 0 else { fatalError("« logarithme de » se calcule sur un nombre plus grand que 0 ; \(formaterNombre(n)) ne l'est pas.") }
    return logarithmeExactHumalis(n)
}
func exponentielleHumalis(_ n: Double) -> Double { exponentielleExacteHumalis(n) }
func tangenteHumalis(_ n: Double) -> Double { tangenteExactHumalis(n) }

func medianeHumalis(_ liste: [Double]) -> Double {
    guard !liste.isEmpty else { fatalError("« mediane de » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.") }
    let n = liste.sorted()
    let milieu = n.count / 2
    return n.count % 2 == 1 ? n[milieu] : (n[milieu - 1] + n[milieu]) / 2
}
/** L'écart type de toute la population (comme en statistique scolaire). */
func ecartTypeHumalis(_ liste: [Double]) -> Double {
    guard !liste.isEmpty else { fatalError("« ecart type de » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.") }
    let moyenne = liste.reduce(0, +) / Double(liste.count)
    return (liste.reduce(0) { $0 + ($1 - moyenne) * ($1 - moyenne) } / Double(liste.count)).squareRoot()
}

/** « elements 2 a 4 de l » : de la position 2 à la 4, comprises. */
func trancheHumalis<T>(_ liste: [T], _ debut: Double, _ fin: Double) -> [T] {
    guard debut == debut.rounded(), fin == fin.rounded(), debut >= 1, fin >= debut - 1, Int(fin) <= liste.count else {
        fatalError("« elements \(formaterNombre(debut)) a \(formaterNombre(fin)) de … » : la liste a \(liste.count) élément\(liste.count > 1 ? "s" : ""), de la position 1 à \(liste.count).")
    }
    return Array(liste[(Int(debut) - 1)..<Int(fin)])
}

/** « empreinte de t » : SHA-256 du texte (UTF-8), en hexadécimal. */
func empreinteHumalis(_ texte: String) -> String {
    empreinteHumalis(OctetsHumalis(Data(texte.utf8)))
}

func empreinteHumalis(_ octets: OctetsHumalis) -> String {
    SHA256.hash(data: octets.donnees).map { String(format: "%02x", $0) }.joined()
}

func empreinteHumalis(_ valeur: ValeurHumalis) -> String {
    if case .octets(let octets) = valeur { return empreinteHumalis(octets) }
    return empreinteHumalis(valeur.enTexte)
}

/** « identifiant unique » : un UUID v4. */
func identifiantUniqueHumalis() -> String { UUID().uuidString.lowercased() }

/** « en base64 de t », « depuis base64 de t » : le texte en UTF-8. */
func enBase64Humalis(_ texte: String) -> String { Data(texte.utf8).base64EncodedString() }
func enBase64Humalis(_ octets: OctetsHumalis) -> String { octets.donnees.base64EncodedString() }
func enHexadecimalHumalis(_ texte: String) -> String { Data(texte.utf8).map { String(format: "%02x", $0) }.joined() }
func enHexadecimalHumalis(_ octets: OctetsHumalis) -> String { octets.donnees.map { String(format: "%02x", $0) }.joined() }
func enHexadecimalHumalis(_ valeur: ValeurHumalis) -> String {
    if case .octets(let octets) = valeur { return enHexadecimalHumalis(octets) }
    return enHexadecimalHumalis(valeur.enTexte)
}
func enBase64Humalis(_ valeur: ValeurHumalis) -> String {
    if case .octets(let octets) = valeur { return enBase64Humalis(octets) }
    return enBase64Humalis(valeur.enTexte)
}
func depuisBase64Humalis(_ texte: String) -> String {
    guard let octets = Data(base64Encoded: texte.trimmingCharacters(in: .whitespacesAndNewlines)), let lu = String(data: octets, encoding: .utf8) else {
        fatalError("« depuis base64 de » lit un texte en base64 ; « \(extraitHumalis(texte)) » n'en est pas un.")
    }
    return lu
}

/** « lire csv t » : la première ligne nomme les champs ; chaque ligne suivante est une fiche de textes. « ; » ou « , » se reconnaît. */
func lireCsvHumalis(_ texte: String) -> ValeurHumalis {
    let source = texte.hasPrefix("\u{FEFF}") ? String(texte.dropFirst()) : texte
    let premiere = source.split(separator: "\n", maxSplits: 1, omittingEmptySubsequences: false).first.map(String.init) ?? ""
    let separateur: Character = premiere.filter { $0 == ";" }.count >= premiere.filter { $0 == "," }.count ? ";" : ","
    var lignes: [[String]] = []
    var ligne: [String] = []
    var cellule = ""
    var guillemets = false
    let caracteres = Array(source)
    var i = 0
    while i < caracteres.count {
        let c = caracteres[i]
        if guillemets {
            if c == "\"" && i + 1 < caracteres.count && caracteres[i + 1] == "\"" { cellule.append("\""); i += 1 }
            else if c == "\"" { guillemets = false }
            else { cellule.append(c) }
        } else if c == "\"" { guillemets = true }
        else if c == separateur { ligne.append(cellule); cellule = "" }
        else if c == "\n" || c == "\r" || c == "\r\n" {
            ligne.append(cellule); cellule = ""
            if ligne.count > 1 || ligne.first != "" { lignes.append(ligne) }
            ligne = []
        } else { cellule.append(c) }
        i += 1
    }
    if !cellule.isEmpty || !ligne.isEmpty { ligne.append(cellule); lignes.append(ligne) }
    guard let entete = lignes.first else { return .liste([]) }
    let champs = entete.map { $0.trimmingCharacters(in: .whitespaces) }
    return .liste(lignes.dropFirst().map { l in
        var fiche: [String: ValeurHumalis] = [:]
        for (rang, champ) in champs.enumerated() { fiche[champ] = .texte(rang < l.count ? l[rang] : "") }
        return .fiche(fiche)
    })
}

/** « en csv de l » : une ligne d'en-tête, puis une ligne par élément, « ; » comme séparateur. */
func enCsvHumalis(_ valeur: ValeurHumalis) -> String {
    guard case .liste(let elements) = valeur else { return "" }
    let lignes: [[String: ValeurHumalis]] = elements.map { if case .fiche(let f) = $0 { return f } else { return ["valeur": $0] } }
    var champs: [String] = []
    for l in lignes { for c in l.keys.sorted() where !champs.contains(c) { champs.append(c) } }
    func cellule(_ v: ValeurHumalis?) -> String {
        let lu = v?.brutHumalis ?? ""
        let formule = lu.unicodeScalars.first.map { "=+-@\t\r".unicodeScalars.contains($0) } ?? false
        let sur = formule && lu.range(of: "^[+-]?[0-9 \t\n\r\u{00A0}\u{2009}\u{202F}().,-]+$", options: .regularExpression) == nil ? "'" + lu : lu
        return sur.unicodeScalars.contains(where: { ";\"\n\r".unicodeScalars.contains($0) }) ? "\"" + sur.replacingOccurrences(of: "\"", with: "\"\"") + "\"" : sur
    }
    return ([champs.map { cellule(.texte($0)) }] + lignes.map { l in champs.map { cellule(l[$0]) } }).map { $0.joined(separator: ";") }.joined(separator: "\r\n")
}

// Les matrices vivent dans Humalis/Matrices.swift (Accelerate), émis uniquement quand le programme s'en sert.

/** « remplacer le motif "…" par "…" dans t » : « $1 » reprend le premier groupe. */
func remplacerMotifHumalis(_ motif: String, _ par: String, _ texte: String) -> String {
    motifLuHumalis("remplacer le motif", motif).stringByReplacingMatches(in: texte, range: NSRange(texte.startIndex..., in: texte), withTemplate: par)
}

// ─── Les tâches et les canaux ───────────────────────────────────
// Une tâche est une fonction qui travaille à côté, sur l'acteur principal : elle avance chaque fois que les autres
// attendent. La tâche en cours est passée à chaque fonction qui attend (« tacheHumalis ») : « arreter t » l'arrête à
// sa prochaine attente, et la réveille si elle attend un canal.

/** « arreter t » : levée dans la tâche à sa prochaine attente ; elle finit sans erreur. */
struct ArretTacheHumalis: Error {}

@MainActor final class TacheHumalis {
    let nom: String
    let ligne: Int
    var arretee = false
    var attendue = false
    var erreur: Error?
    var reveiller: (() -> Void)?
    var travail: Task<Void, Error>?
    init(nom: String, ligne: Int) {
        self.nom = nom
        self.ligne = ligne
    }
    /** Une tâche déjà finie : la valeur d'une variable de tâche pas encore lancée. */
    static var finie: TacheHumalis { TacheHumalis(nom: "", ligne: 0) }
}

/** Toutes les tâches lancées. */
@MainActor var tachesHumalis: [TacheHumalis] = []

/** Une attente dans une tâche arrêtée l'arrête. */
@MainActor func verifierArretHumalis(_ tache: TacheHumalis?) throws {
    if tache?.arretee == true { throw ArretTacheHumalis() }
}

/** L'erreur d'une tâche que personne n'attend : écrite dans la console, avec sa ligne Humalis. */
@MainActor func erreurDeTacheHumalis(_ tache: TacheHumalis, _ erreur: Error) {
    print("Erreur dans la tâche « \(tache.nom) » (lancée ligne \(tache.ligne)) : \(erreur.localizedDescription)")
}

/** « lancer tache f(x) dans t avec relance 3 fois » : f travaille à côté ; une erreur la relance, au plus « relances » fois. */
@MainActor func lancerTacheHumalis(_ nom: String, _ ligne: Int, _ relances: Int, _ travail: @escaping @MainActor (TacheHumalis) async throws -> Void) -> TacheHumalis {
    let tache = TacheHumalis(nom: nom, ligne: ligne)
    tache.travail = Task { @MainActor in
        var essai = 0
        while true {
            await Task.yield()
            do {
                try verifierArretHumalis(tache)
                try await travail(tache)
                return
            } catch is ArretTacheHumalis {
                return
            } catch {
                if tache.arretee { return }
                if essai >= relances {
                    tache.erreur = error
                    if !tache.attendue { erreurDeTacheHumalis(tache, error) }
                    throw error
                }
                essai += 1
            }
        }
    }
    tachesHumalis.append(tache)
    return tache
}

/** « attendre t » : la suite attend que la tâche finisse ; son erreur remonte ici (« essayer » la rattrape). */
@MainActor func attendreTacheHumalis(_ tache: TacheHumalis, _ courante: TacheHumalis?) async throws {
    tache.attendue = true
    try verifierArretHumalis(courante)
    try await tache.travail?.value
    try verifierArretHumalis(courante)
}

/** « arreter t » : la tâche s'arrête à sa prochaine attente (réveillée si elle attend un canal ou une durée). */
@MainActor func arreterTacheHumalis(_ tache: TacheHumalis) {
    tache.arretee = true
    tache.reveiller?()
    tache.travail?.cancel()
}

/** Ce que rend l'attente d'un canal : une valeur, la fin (fermé et vide), ou l'arrêt de la tâche. */
enum LuCanalHumalis {
    case valeur(ValeurHumalis)
    case fini
    case arret
}

@MainActor final class AttenteCanalHumalis {
    let suite: CheckedContinuation<LuCanalHumalis, Never>
    init(_ suite: CheckedContinuation<LuCanalHumalis, Never>) { self.suite = suite }
}

/** « variable m = canal » : une file de valeurs ; « envoyer » ne fait jamais attendre, « recevoir » attend une valeur. */
@MainActor final class CanalHumalis {
    var valeurs: [ValeurHumalis] = []
    var attentes: [AttenteCanalHumalis] = []
    var ferme = false
}

/** « envoyer v dans m ». */
@MainActor func envoyerCanalHumalis(_ canal: CanalHumalis, _ valeur: ValeurHumalis, _ courante: TacheHumalis?) throws {
    if canal.ferme { throw ErreurHumalis.refus("« envoyer … dans » : ce canal est fermé, il ne reçoit plus rien.") }
    try verifierArretHumalis(courante)
    if canal.attentes.isEmpty {
        canal.valeurs.append(valeur)
    } else {
        canal.attentes.removeFirst().suite.resume(returning: .valeur(valeur))
    }
}

/** La prochaine valeur du canal, ou nil quand il est fermé et vide. */
@MainActor func prochaineValeurHumalis(_ canal: CanalHumalis, _ courante: TacheHumalis?) async throws -> ValeurHumalis? {
    try verifierArretHumalis(courante)
    if !canal.valeurs.isEmpty { return canal.valeurs.removeFirst() }
    if canal.ferme { return nil }
    let lu: LuCanalHumalis = await withCheckedContinuation { suite in
        let attente = AttenteCanalHumalis(suite)
        canal.attentes.append(attente)
        // « arreter t » pendant que la tâche attend : elle se réveille, et s'arrête.
        courante?.reveiller = {
            if let place = canal.attentes.firstIndex(where: { $0 === attente }) {
                canal.attentes.remove(at: place)
                attente.suite.resume(returning: .arret)
            }
        }
    }
    courante?.reveiller = nil
    switch lu {
    case .valeur(let v):
        return v
    case .fini:
        return nil
    case .arret:
        throw ArretTacheHumalis()
    }
}

/** « recevoir v depuis m » : attend une valeur ; une erreur si le canal est fermé et vide. */
@MainActor func recevoirCanalHumalis(_ canal: CanalHumalis, _ courante: TacheHumalis?) async throws -> ValeurHumalis {
    guard let v = try await prochaineValeurHumalis(canal, courante) else {
        throw ErreurHumalis.refus("« recevoir … depuis » : ce canal est fermé et vide, plus rien n'y arrivera.")
    }
    return v
}

/** « fermer m » : plus rien n'y entre ; ceux qui attendent finissent leur « pour chaque ». */
@MainActor func fermerCanalHumalis(_ canal: CanalHumalis) {
    canal.ferme = true
    let attentes = canal.attentes
    canal.attentes = []
    for attente in attentes { attente.suite.resume(returning: .fini) }
}

// ─── Les suites paresseuses (« rend suite de … », « produire n ») ───

/// Erreur interne qui arrête le fil producteur d'une suite quand la boucle fait « arreter » ou finit tôt.
private struct ArretSuiteHumalis: Error {}

private struct BoiteCorpsSuiteHumalis<Element>: @unchecked Sendable {
    let executer: ((Element) throws -> Void) throws -> Void
}

/// Une suite produite à la demande (« rend suite de … », « produire n »).
/// Swift n'ayant pas de « yield », un fil producteur dédié attend chaque demande grâce à deux sémaphores.
/// Quand la suite a des effets visibles, lotMax vaut 1 (pas-à-pas strict : rien n'est exécuté en avance).
/// Quand la suite est sans effet visible, le producteur remplit des lots progressifs (1 -> 8 -> 64 -> lotMax)
/// avant de rendre la main, divisant les changements de fil par plusieurs centaines tout en gardant
/// l'arrêt immédiat sur « arreter » (fin de l'itérateur, deinit).
struct SuiteHumalis<Element>: Sequence, @unchecked Sendable {
    private let corps: BoiteCorpsSuiteHumalis<Element>
    private let lotMax: Int

    init(lotMax: Int = 1, _ corps: @escaping ((Element) throws -> Void) throws -> Void) {
        self.lotMax = Swift.max(1, lotMax)
        self.corps = BoiteCorpsSuiteHumalis(executer: corps)
    }

    func makeIterator() -> IterateurSuiteHumalis<Element> {
        IterateurSuiteHumalis(corps, lotMax: lotMax)
    }
}

final class IterateurSuiteHumalis<Element>: IteratorProtocol, @unchecked Sendable {
    private final class Boite: @unchecked Sendable {
        let demande = DispatchSemaphore(value: 0)
        let pret = DispatchSemaphore(value: 0)
        let fini = DispatchSemaphore(value: 0)
        var lot: [Element] = []
        var lotCible = 1
        var termine = false
        var arrete = false
    }

    private let boite = Boite()
    private var demarre = false
    private let corps: BoiteCorpsSuiteHumalis<Element>
    private let lotMax: Int
    private var tampon: [Element] = []
    private var index = 0

    fileprivate init(_ corps: BoiteCorpsSuiteHumalis<Element>, lotMax: Int) {
        self.corps = corps
        self.lotMax = lotMax
    }

    func next() -> Element? {
        if index < tampon.count {
            let v = tampon[index]
            index += 1
            return v
        }
        if boite.termine || boite.arrete { return nil }
        if !demarre {
            demarre = true
            boite.lotCible = 1
            boite.lot.reserveCapacity(lotMax)
            tampon.reserveCapacity(lotMax)
            let boite = self.boite
            let corps = self.corps
            let fil = Thread {
                boite.demande.wait()
                if !boite.arrete {
                    do {
                        try corps.executer { valeur in
                            boite.lot.append(valeur)
                            if boite.lot.count >= boite.lotCible {
                                boite.pret.signal()
                                boite.demande.wait()
                                if boite.arrete { throw ArretSuiteHumalis() }
                            }
                        }
                    } catch is ArretSuiteHumalis {
                        // Arrêt demandé par le consommateur (« arreter » ou sortie de boucle).
                    } catch {
                        // Toute autre erreur interrompt la suite proprement après les valeurs déjà produites.
                    }
                }
                boite.termine = true
                boite.pret.signal()
                boite.fini.signal()
            }
            fil.stackSize = 8 * 1024 * 1024
            fil.start()
        } else if boite.lotCible < lotMax {
            boite.lotCible = Swift.min(boite.lotCible * 8, lotMax)
        }
        boite.lot.removeAll(keepingCapacity: true)
        boite.demande.signal()
        boite.pret.wait()
        swap(&tampon, &boite.lot)
        index = 0
        if index < tampon.count {
            let v = tampon[index]
            index += 1
            return v
        }
        return nil
    }

    deinit {
        guard demarre else { return }
        if !boite.termine {
            boite.arrete = true
            boite.demande.signal()
        }
        boite.fini.wait()
    }
}

// ─── Fin des suites paresseuses ───

// ─── Le calcul en parallèle (« transformer … en parallele », « filtrer … en parallele ») ───

private final class BoiteTravailParalleleHumalis<T, R>: @unchecked Sendable {
    let elements: [T]
    let corps: (T) throws -> R
    var tranches: [[R]]
    let verrou = NSLock()
    var premiereErreur: (rang: Int, erreur: Error)?

    init(elements: [T], tranches: Int, corps: @escaping (T) throws -> R) {
        self.elements = elements
        self.corps = corps
        self.tranches = Array(repeating: [], count: tranches)
    }

    func noterErreur(rang: Int, erreur: Error) {
        verrou.lock()
        defer { verrou.unlock() }
        if let existante = premiereErreur, existante.rang <= rang { return }
        premiereErreur = (rang, erreur)
    }
}

/// « transformer liste avec f en parallele » : répartit la liste sur les cœurs disponibles via DispatchQueue.concurrentPerform
/// tout en garantissant exactement le même ordre qu'en séquentiel.
func transformerEnParalleleHumalis<T, R>(_ liste: [T], _ corps: @escaping (T) throws -> R) throws -> [R] {
    let n = liste.count
    let coeurs = max(1, ProcessInfo.processInfo.activeProcessorCount)
    if n < 64 || coeurs <= 1 {
        return try liste.map(corps)
    }
    let morceaux = min(coeurs, max(2, n / 32))
    let taille = (n + morceaux - 1) / morceaux
    let boite = BoiteTravailParalleleHumalis(elements: liste, tranches: morceaux, corps: corps)
    DispatchQueue.concurrentPerform(iterations: morceaux) { k in
        let debut = k * taille
        let fin = min(n, debut + taille)
        if debut >= fin { return }
        var local: [R] = []
        local.reserveCapacity(fin - debut)
        do {
            for i in debut..<fin {
                local.append(try boite.corps(boite.elements[i]))
            }
            boite.tranches[k] = local
        } catch {
            boite.noterErreur(rang: k, erreur: error)
        }
    }
    if let echec = boite.premiereErreur { throw echec.erreur }
    var sortie: [R] = []
    sortie.reserveCapacity(n)
    for tranche in boite.tranches { sortie.append(contentsOf: tranche) }
    return sortie
}

/// « filtrer liste avec f en parallele » : évalue la condition en parallèle sur les cœurs disponibles,
/// puis rassemble les éléments retenus dans leur ordre d'origine.
func filtrerEnParalleleHumalis<T>(_ liste: [T], _ corps: @escaping (T) throws -> Bool) throws -> [T] {
    let n = liste.count
    let coeurs = max(1, ProcessInfo.processInfo.activeProcessorCount)
    if n < 64 || coeurs <= 1 {
        return try liste.filter(corps)
    }
    let morceaux = min(coeurs, max(2, n / 32))
    let taille = (n + morceaux - 1) / morceaux
    let boite = BoiteTravailParalleleHumalis<T, T>(elements: liste, tranches: morceaux, corps: { $0 })
    let verif = BoiteTravailParalleleHumalis<T, Bool>(elements: liste, tranches: morceaux, corps: corps)
    DispatchQueue.concurrentPerform(iterations: morceaux) { k in
        let debut = k * taille
        let fin = min(n, debut + taille)
        if debut >= fin { return }
        var local: [T] = []
        do {
            for i in debut..<fin {
                let item = boite.elements[i]
                if try verif.corps(item) { local.append(item) }
            }
            boite.tranches[k] = local
        } catch {
            boite.noterErreur(rang: k, erreur: error)
        }
    }
    if let echec = boite.premiereErreur { throw echec.erreur }
    var sortie: [T] = []
    for tranche in boite.tranches { sortie.append(contentsOf: tranche) }
    return sortie
}

// ─── Fin du calcul en parallèle ───

/** Un échec : un refus (« refuser », le serveur), le réseau, ou une fenêtre fermée par la personne. */
enum ErreurHumalis: LocalizedError {
    case refus(String)
    /** Une réponse refusée par un serveur : sa raison, et son statut (« erreur.statut » : 401, 429…). */
    case refusDuServeur(String, statut: Int)
    /** Pas de réponse à cause du réseau : l'envoi n'est peut-être pas arrivé, on peut le recommencer sous le même identifiant. */
    case sansReseau
    /** La personne a fermé la fenêtre du code : rien à lui dire, et la suite ne s'exécute pas. */
    case annulee
    var errorDescription: String? {
        switch self {
        case .refus(let raison), .refusDuServeur(let raison, _): return raison
        default: return nil
        }
    }
}

let pasDeReponse = "Le serveur n'a pas répondu."

/** La raison d'un échec : une phrase écrite pour la personne, jamais le texte anglais du système. */
func raisonDe(_ erreur: Error) -> String {
    switch erreur {
    case ErreurHumalis.refus(let raison), ErreurHumalis.refusDuServeur(let raison, _): return raison
    default: return pasDeReponse
    }
}

/** « erreur.statut » : le statut de la réponse refusée ; rien sans réponse, ou pour une autre erreur. */
func statutDe(_ erreur: Error) -> Double? {
    if case ErreurHumalis.refusDuServeur(_, let statut) = erreur { return Double(statut) }
    return nil
}

/**
 * Une fonction passée comme valeur (« double », « (n donne n * 2) ») : combien de valeurs elle reçoit, et son calcul,
 * qui reçoit et rend des valeurs souples. Deux fonctions ne sont égales que si c'est la même.
 */
struct FonctionHumalis: Hashable, @unchecked Sendable {
    let nombre: Int
    let corps: @MainActor ([ValeurHumalis]) throws -> ValeurHumalis
    private let id = UUID()

    init(nombre: Int, _ corps: @escaping @MainActor ([ValeurHumalis]) throws -> ValeurHumalis) {
        self.nombre = nombre
        self.corps = corps
    }

    /** Une variable de fonction pas encore donnée : l'appeler est une erreur qui le dit. */
    init() {
        self.init(nombre: 0) { _ in throw ErreurHumalis.refus("cette fonction n'a pas encore reçu de valeur.") }
    }

    static func == (a: FonctionHumalis, b: FonctionHumalis) -> Bool { a.id == b.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }

    /** « f(x) » : autant de valeurs que la fonction en reçoit. */
    @MainActor func appeler(_ nom: String, _ valeurs: ValeurHumalis...) throws -> ValeurHumalis {
        guard valeurs.count == nombre else {
            throw ErreurHumalis.refus("« \(nom) » reçoit \(nombre) valeur\(nombre > 1 ? "s" : ""), mais on lui en donne \(valeurs.count).")
        }
        return try corps(valeurs)
    }
}

/** « trier l avec f » : selon le nombre que f rend pour chaque élément (calculé une fois) ; deux éléments égaux gardent leur ordre. */
func trierAvecHumalis<T>(_ liste: [T], decroissant: Bool, par cle: (T) throws -> Double) rethrows -> [T] {
    let cles = try liste.map(cle)
    return liste.indices.sorted { a, b in cles[a] != cles[b] ? (decroissant ? cles[a] > cles[b] : cles[a] < cles[b]) : a < b }.map { liste[$0] }
}

/** « trier l avec f » : selon le texte que f rend, dans l'ordre du français. */
func trierAvecHumalis<T>(_ liste: [T], decroissant: Bool, par cle: (T) throws -> String) rethrows -> [T] {
    let cles = try liste.map(cle)
    let francais = Locale(identifier: "fr_FR")
    return liste.indices.sorted { a, b in
        let ordre = cles[a].compare(cles[b], locale: francais)
        return ordre == .orderedSame ? a < b : (decroissant ? ordre == .orderedDescending : ordre == .orderedAscending)
    }.map { liste[$0] }
}

/** « trier l avec f » quand f rend une valeur souple : des nombres ou des textes, tous du même genre. */
func trierAvecHumalis<T>(_ liste: [T], decroissant: Bool, par cle: (T) throws -> ValeurHumalis) rethrows -> [T] {
    let cles = try liste.map(cle)
    var nombres: [Double] = []
    var textes: [String] = []
    for valeur in cles {
        switch valeur {
        case .nombre(let n): nombres.append(n)
        case .texte(let t): textes.append(t)
        default: fatalError("« trier … avec » trie selon des nombres ou des textes ; la fonction a rendu \(extraitHumalis(valeur.brutHumalis)).")
        }
    }
    if !nombres.isEmpty && !textes.isEmpty { fatalError("« trier … avec » trie selon des nombres ou des textes, tous du même genre ; la fonction a rendu des nombres et des textes mêlés.") }
    let indices = Array(liste.indices)
    if textes.isEmpty { return trierAvecHumalis(indices, decroissant: decroissant) { nombres[$0] }.map { liste[$0] } }
    return trierAvecHumalis(indices, decroissant: decroissant) { textes[$0] }.map { liste[$0] }
}

/** Les groupes, dans l'ordre d'apparition. */
func grouper<T>(_ liste: [T], par cle: (T) -> String) -> [(nom: String, elements: [T])] {
    var groupes: [(nom: String, elements: [T])] = []
    for element in liste {
        let nom = cle(element)
        if let i = groupes.firstIndex(where: { $0.nom == nom }) { groupes[i].elements.append(element) }
        else { groupes.append((nom, [element])) }
    }
    return groupes
}

/** Retire la première valeur égale ; ne fait rien si la liste ne la contient pas. */
func retirerPremier<T: Equatable>(_ liste: inout [T], _ valeur: T) {
    if let i = liste.firstIndex(of: valeur) { liste.remove(at: i) }
}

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
    private static let bitsConstantes: Int = 6144

    private static let u1: [Double] = lireTable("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")
    private static let u2: [Double] = lireTable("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")
    private static let t0: [Double] = lireTable("AAAAAAAAAAAAAAAAAADwP1wIW1ODkHG8YYB3Ppos8D9mtHWk4nONPHSFFdOwWfA//YSyS76GYTzIm3UYRYfwPwth3Eouppg8D4n5bFi18D9Ve8UnFzpAPKLR0zLs4/A/OptEORDFlrxRWxLQARPxP5428Zq/L5O84C2prppC8T92ite5QZCBvHtRfTy4cvE/5GhJe0xbjjx1y2/rW6PxPzxkogBuAZ48qrloMYfU8T+WhEqBdceNPNaMYog7BvI/cgXHtn6wmTw4YnVuejjyP9rpQJkzvYI83XziZUVr8j9VEq2v6BKGPOHeH/WdnvI/1EHbVEcCkDwLA+SmhdLyP+SCMdJq9IY8FbcxCv4G8z+mWTaEISeTPP8WZLIIPPM/4OpCv+o6lrzLqTo3p3HzP9v1YdY25HW895/lNNun8z+6nvARCdqKPCI0Ekym3vM/eJIwHGnzXrwqLvchChb0P9CA7wR6m0g8LYlhYAhO9D/wYpC2o8FzPNA8wbWihvQ/4kLsr5dDfTwnKjbV2r/0P+NXWdIJs5S8pyyddrL59D+rPLEdvnqAvIJPnVYrNPU/rJMdASy7mTzaJ7U2R2/1P6xHRgVMMpY8KVRI3Qer9T9e5oAw+aabPEghrRVv5/U/l7RAfsGDk7yFVTqwfiT2PzQcWYcJtpu8JSJVgjhi9j9WZLITNN2bvM07f2aeoPY/qog8aDq+a7wvGmU8st/2P5p6iIZHboG8dF/s6HUf9z/UbTFXWSSQvMlnQlbrX/c/MJkE7ncVhLyHAetzFKH3P355FboCXXA8Yk7PNvPi9z/YMhXUHUydvBPOTJmJJfg/uvbUm/jGn7ztkkSb2Wj4PylLhlbx6ZY826AqQuWs+D9vl+OiE8yFPDZ3FZmu8fg/vH61gcdfZ7zlxc2wNzf5P9CFG3xbGJ28UE7en4J9+T++8nGwRnx8PJDwo4KRxPk/MtUcXUlZk7xl5V17Zgz6P+NBjdtuL528XSU+sgNV+j8y/fcOyfqQPL/9eVVrnvo/gsxdNM2hlzyt01qZn+j6PwjXhDBegGK8+xVPuKIz+z87rFR+T1h1vEde+/J2f/s/hJ4tetA9gjzSwUuQHsz7P95IUIllEIE8nFKF3ZsZ/D+tPEj/TYiSPEvRVy7xZ/w/2Unp0csDdTxpkO/cILf8P5x6eUM3vJy8fIkHSi0H/T8GN1vXAu2CPIek+9wYWP0/M7VtaQAjnDyFMtsD5qn9P1xLGE/NpZG8X5t7M5f8/T+QzKmAiZ6DPPY/i+cuUP4/lCicFyOcnrzakKSir6T+P7G2pIb0x508J1ph7hv6/j+Nodgt4dOZPEBFblt2UP8/H5Ol81NIhzzYkJ6Bwaf/Pw==")
    private static let t1: [Double] = lireTable("AAAAAAAAAAAAAAAAAADwPyzHWYzj6Jo8x/3vdbEA8D/0qI7V0LVXvFJAkPNiAfA/jWqxtlwRlDzmHOF4FALwPy67AfKWfI28z+jiBcYC8D+gXsPUEUeYPFn5lZp3A/A/eDckRUJIgLzYo/o2KQTwP/olINo3spS8oD0R29oE8D8Os9ZiDuB1vAoc2oaMBfA/gJS77WwdmjxzlFU6PgbwP0EBoJfxrJS8PfyD9e8G8D+mkSOkLq9uvMqoZbihB/A/el+DkD+pfTyD7/qCUwjwPzcJq4SQp4a81CVEVQUJ8D/46Pv4ZGOYPCuhQS+3CfA/CxHjFI4uiLz9tvMQaQrwP3KfYKey9oS8v7xa+hoL8D8a96iOJRp+vOwHd+vMC/A/8ia8pSw2dDwC7kjkfgzwPwKdkWyllZA8g8TQ5DAN8D9GpoFOrAZkvPXgDu3iDfA/CH52AmlamzzgmAP9lA7wPyCThWAgG5m800GvFEcP8D8GI7KKBieEPFwxEjT5D/A/CE5SYAYdnDwRvSxbqxDwP+hLILPfe568izr/iV0R8D/Gu5yLqkOIPGP/icAPEvA/6Np+7gRBc7w7Yc3+wRLwP5JoF7autnK8tbXJRHQT8D+zG4o704x6PHhSf5ImFPA/mqldjsDtcjwvje7n2BTwP3IMftyie4U8iLsXRYsV8D+4zbiaKWGbPDUz+6k9FvA/Q18skGUFmbztSZkW8BbwP1QtXBzED4c8Z1XyiqIX8D9s10XhprmUPGKrBgdVGPA/+isU9e8IcLyfodaKBxnwP97HM/Bpdpe84o1iFroZ8D8Kre6Ot5uQvPPFqqlsGvA/5Ox3FCNxkzyen69EHxvwP1rrIWZi53U8tHBx59Eb8D+kKAgQK8ebvAiP8JGEHPA/vouru5zjbLxwUC1ENx3wP+WinXCWaYE8yAoo/ukd8D829Zsj9RGMvO8T4b+cHvA/tMbttU4djjzGwViJTx/wP/DjbpSZ+5q8NWqPWgIg8D8yihSKbfCYvCRjhTO1IPA/uE7FDzG/gryBAjsUaCHwP3dB6zWglZy8Pp6w/Boi8D9Mg0Y+eZGUvE+M5uzNIvA/j5DE2dDoc7ytIt3kgCPwP6SKJxaqFJO8VbeU5DMk8D9Qlo6Ir42EPEagDezmJPA/9CFoBMhthTyFM0j7mSXwP0adazVCW5Q8GcdEEk0m8D9+HbZR74JwvA6xAzEAJ/A/MgqS0G4QcjxyR4VXsyfwPxFd6ibP1J+8WeDJhWYo8D+FgOd1h5+QvNjR0bsZKfA/JcoCqbtMVjwKcp35zCnwPwjSMfI+OJQ8DRctP4Aq8D9GOltQeqSUPAMXgYwzK/A/f0YjAhJHnjwRyJnh5ivwPw==")
    private static let inverse: [Double] = lireTable("AAAAAACY9j8AAAAAAIj2PwAAAAAAePY/AAAAAABo9j8AAAAAAFj2PwAAAAAASPY/AAAAAAA49j8AAAAAADD2PwAAAAAAIPY/AAAAAAAQ9j8AAAAAAAD2PwAAAAAA8PU/AAAAAADg9T8AAAAAAND1PwAAAAAAwPU/AAAAAACw9T8AAAAAAKj1PwAAAAAAmPU/AAAAAACI9T8AAAAAAHj1PwAAAAAAaPU/AAAAAABg9T8AAAAAAFD1PwAAAAAAQPU/AAAAAAAw9T8AAAAAACD1PwAAAAAAGPU/AAAAAAAI9T8AAAAAAPj0PwAAAAAA8PQ/AAAAAADg9D8AAAAAAND0PwAAAAAAwPQ/AAAAAAC49D8AAAAAAKj0PwAAAAAAoPQ/AAAAAACQ9D8AAAAAAID0PwAAAAAAePQ/AAAAAABo9D8AAAAAAFj0PwAAAAAAUPQ/AAAAAABA9D8AAAAAADD0PwAAAAAAKPQ/AAAAAAAY9D8AAAAAABD0PwAAAAAAAPQ/AAAAAAD48z8AAAAAAOjzPwAAAAAA4PM/AAAAAADQ8z8AAAAAAMDzPwAAAAAAuPM/AAAAAACo8z8AAAAAAKDzPwAAAAAAkPM/AAAAAACI8z8AAAAAAHjzPwAAAAAAcPM/AAAAAABg8z8AAAAAAFjzPwAAAAAAUPM/AAAAAABA8z8AAAAAADjzPwAAAAAAKPM/AAAAAAAg8z8AAAAAABDzPwAAAAAACPM/AAAAAAAA8z8AAAAAAPDyPwAAAAAA6PI/AAAAAADY8j8AAAAAANDyPwAAAAAAyPI/AAAAAAC48j8AAAAAALDyPwAAAAAAoPI/AAAAAACY8j8AAAAAAJDyPwAAAAAAgPI/AAAAAAB48j8AAAAAAHDyPwAAAAAAYPI/AAAAAABY8j8AAAAAAFDyPwAAAAAAQPI/AAAAAAA48j8AAAAAADDyPwAAAAAAKPI/AAAAAAAY8j8AAAAAABDyPwAAAAAACPI/AAAAAAAA8j8AAAAAAPDxPwAAAAAA6PE/AAAAAADg8T8AAAAAANDxPwAAAAAAyPE/AAAAAADA8T8AAAAAALjxPwAAAAAAsPE/AAAAAACg8T8AAAAAAJjxPwAAAAAAkPE/AAAAAACI8T8AAAAAAIDxPwAAAAAAcPE/AAAAAABo8T8AAAAAAGDxPwAAAAAAWPE/AAAAAABQ8T8AAAAAAEDxPwAAAAAAOPE/AAAAAAAw8T8AAAAAACjxPwAAAAAAIPE/AAAAAAAY8T8AAAAAABDxPwAAAAAAAPE/AAAAAAD48D8AAAAAAPDwPwAAAAAA6PA/AAAAAADg8D8AAAAAANjwPwAAAAAA0PA/AAAAAADI8D8AAAAAAMDwPwAAAAAAsPA/AAAAAACo8D8AAAAAAKDwPwAAAAAAmPA/AAAAAACQ8D8AAAAAAIjwPwAAAAAAgPA/AAAAAAB48D8AAAAAAHDwPwAAAAAAaPA/AAAAAABg8D8AAAAAAFjwPwAAAAAAUPA/AAAAAABI8D8AAAAAAEDwPwAAAAAAOPA/AAAAAAAw8D8AAAAAACjwPwAAAAAAIPA/AAAAAAAY8D8AAAAAABDwPwAAAAAAAPA/AAAAAAAA8D8AAAAAAOjvPwAAAAAA2O8/AAAAAADI7z8AAAAAALjvPwAAAAAAqO8/AAAAAACY7z8AAAAAAIjvPwAAAAAAeO8/AAAAAABo7z8AAAAAAFjvPwAAAAAAUO8/AAAAAABA7z8AAAAAADDvPwAAAAAAIO8/AAAAAAAQ7z8AAAAAAADvPwAAAAAA8O4/AAAAAADg7j8AAAAAANDuPwAAAAAAyO4/AAAAAAC47j8AAAAAAKjuPwAAAAAAmO4/AAAAAACI7j8AAAAAAHjuPwAAAAAAcO4/AAAAAABg7j8AAAAAAFDuPwAAAAAAQO4/AAAAAAAw7j8AAAAAACjuPwAAAAAAGO4/AAAAAAAI7j8AAAAAAPjtPwAAAAAA8O0/AAAAAADg7T8AAAAAANDtPwAAAAAAwO0/AAAAAAC47T8AAAAAAKjtPwAAAAAAmO0/AAAAAACQ7T8AAAAAAIDtPwAAAAAAcO0/AAAAAABg7T8AAAAAAFjtPwAAAAAASO0/AAAAAAA47T8AAAAAADDtPwAAAAAAIO0/AAAAAAAQ7T8AAAAAAAjtPwAAAAAA+Ow/AAAAAADo7D8AAAAAAODsPwAAAAAA0Ow/AAAAAADI7D8AAAAAALjsPwAAAAAAqOw/AAAAAACg7D8AAAAAAJDsPwAAAAAAiOw/AAAAAAB47D8AAAAAAGjsPwAAAAAAYOw/AAAAAABQ7D8AAAAAAEjsPwAAAAAAOOw/AAAAAAAw7D8AAAAAACDsPwAAAAAAGOw/AAAAAAAI7D8AAAAAAPjrPwAAAAAA8Os/AAAAAADg6z8AAAAAANjrPwAAAAAAyOs/AAAAAADA6z8AAAAAALDrPwAAAAAAqOs/AAAAAACY6z8AAAAAAJDrPwAAAAAAgOs/AAAAAAB46z8AAAAAAGjrPwAAAAAAYOs/AAAAAABY6z8AAAAAAEjrPwAAAAAAQOs/AAAAAAAw6z8AAAAAACjrPwAAAAAAGOs/AAAAAAAQ6z8AAAAAAADrPwAAAAAA+Oo/AAAAAADw6j8AAAAAAODqPwAAAAAA2Oo/AAAAAADI6j8AAAAAAMDqPwAAAAAAuOo/AAAAAACo6j8AAAAAAKDqPwAAAAAAkOo/AAAAAACI6j8AAAAAAIDqPwAAAAAAcOo/AAAAAABo6j8AAAAAAGDqPwAAAAAAUOo/AAAAAABI6j8AAAAAAEDqPwAAAAAAMOo/AAAAAAAo6j8AAAAAACDqPwAAAAAAEOo/AAAAAAAI6j8AAAAAAADqPwAAAAAA8Ok/AAAAAADo6T8AAAAAAODpPwAAAAAA0Ok/AAAAAADI6T8AAAAAAMDpPwAAAAAAsOk/AAAAAACo6T8AAAAAAKDpPwAAAAAAmOk/AAAAAACI6T8AAAAAAIDpPwAAAAAAeOk/AAAAAABo6T8AAAAAAGDpPwAAAAAAWOk/AAAAAABQ6T8AAAAAAEDpPwAAAAAAOOk/AAAAAAAw6T8AAAAAACjpPwAAAAAAIOk/AAAAAAAQ6T8AAAAAAAjpPwAAAAAAAOk/AAAAAAD46D8AAAAAAOjoPwAAAAAA4Og/AAAAAADY6D8AAAAAANDoPwAAAAAAyOg/AAAAAAC46D8AAAAAALDoPwAAAAAAqOg/AAAAAACg6D8AAAAAAJjoPwAAAAAAiOg/AAAAAACA6D8AAAAAAHjoPwAAAAAAcOg/AAAAAABo6D8AAAAAAGDoPwAAAAAAUOg/AAAAAABI6D8AAAAAAEDoPwAAAAAAOOg/AAAAAAAw6D8AAAAAACjoPwAAAAAAIOg/AAAAAAAQ6D8AAAAAAAjoPwAAAAAAAOg/AAAAAAD45z8AAAAAAPDnPwAAAAAA6Oc/AAAAAADg5z8AAAAAANjnPwAAAAAAyOc/AAAAAADA5z8AAAAAALjnPwAAAAAAsOc/AAAAAACo5z8AAAAAAKDnPwAAAAAAmOc/AAAAAACQ5z8AAAAAAIjnPwAAAAAAgOc/AAAAAAB45z8AAAAAAHDnPwAAAAAAYOc/AAAAAABY5z8AAAAAAFDnPwAAAAAASOc/AAAAAABA5z8AAAAAADjnPwAAAAAAMOc/AAAAAAAo5z8AAAAAACDnPwAAAAAAGOc/AAAAAAAQ5z8AAAAAAAjnPwAAAAAAAOc/AAAAAAD45j8AAAAAAPDmPwAAAAAA6OY/AAAAAADg5j8AAAAAANjmPwAAAAAA0OY/AAAAAADI5j8AAAAAAMDmPwAAAAAAuOY/AAAAAACw5j8AAAAAAKjmPwAAAAAAoOY/")
    private static let logInv: [Double] = lireTable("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")
    private static let atanA: [Double] = lireTable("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")
    private static let atanC: [Double] = lireTable("AAAAAAAwekAAAAAAAEBUQAAAAAAAAAAAAAAAAABAf0AAAAAAAEBUQAAAAAAAAAAAAAAAAAAwgkAAAAAAAGBkQAAAAAAAAAAAAAAAAABIh0AAAAAAAGBkQAAAAAAAAAAAAAAAAABgjEAAAAAAAGB0QAAAAAAAAAAAAAAAAABIk0AAAAAAAGB0QAAAAAAAAAAAAAAAAABcmEAAAAAAAFiEQAAAAAAAAAAAAAAAAABEoUAAAAAAAFCEQAAAAAAAAPA/AAAAAABYpkAAAAAAAEyUQAAAAAAAAAhAAAAAAAA8sEAAAAAAADSUQAAAAAAAABBAAAAAAABEtUAAAAAAABKkQAAAAAAAADhAAAAAAAA1v0AAAAAAALCjQAAAAAAAAEBAAAAAAAB2xEAAAAAAADWzQAAAAAAAAGVAAAAAAAC8zUAAAAAAAOCxQAAAAAAAAGlAAAAAAEAk00AAAAAAgErAQAAAAAAAMIpAAAAAAEB42kAAAAAAAPi5QAAAAAAA2IZAAAAAAIAh4EAAAAAAAPHDQAAAAAAAOJ9AAAAAAEAm5EAAAAAAAJS4QAAAAAAAdJFAAAAAAKCw5kAAAAAAAPa+QAAAAAAAAKBAAAAAAOCS6UAAAAAAAIyvQAAAAAAAiIpAAAAAAGAk60AAAAAAAO+xQAAAAAAALJRAAAAAAEDD7EAAAAAAAPigQAAAAAAA8H1AAAAAAICY7UAAAAAAAKyiQAAAAAAAgIVAAAAAAKBu7kAAAAAAAEyRQAAAAAAA4G5AAAAAAADb7kAAAAAAANySQAAAAAAA0HVAAAAAAABH70AAAAAAAGCBQAAAAAAAAF9AAAAAAGB970AAAAAAAOiCQAAAAAAA4GVAAAAAAGCz70AAAAAAAGBxQAAAAAAAAE9AAAAAAKDO70AAAAAAAPByQAAAAAAAAFZAAAAAAMDp70AAAAAAAGBhQAAAAAAAAD9AAAAAAGD370AAAAAAAOBiQAAAAAAAAEZA")
    private static let asinCC: [Double] = lireTable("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")
    private static let piGrand: [UInt32] = gHexa("3243f6a8885a308d313198a2e03707344a4093822299f31d0082efa98ec4e6c89452821e638d01377be5466cf34e90c6cc0ac29b7c97c50dd3f84d5b5b54709179216d5d98979fb1bd1310ba698dfb5ac2ffd72dbd01adfb7b8e1afed6a267e96ba7c9045f12c7f9924a19947b3916cf70801f2e2858efc16636920d871574e69a458fea3f4933d7e0d95748f728eb658718bcd5882154aee7b54a41dc25a59b59c30d5392af26013c5d1b023286085f0ca417918b8db38ef8e79dcb0603a180e6c9e0e8bb01e8a3ed71577c1bd314b2778af2fda55605c60e65525f3aa55ab945748986263e8144055ca396a2aab10b6b4cc5c341141e8cea15486af7c72e993b3ee1411636fbc2a2ba9c55d741831f6ce5c3e169b87931eafd6ba336c24cf5c7a325381289586773b8f48986b4bb9afc4bfe81b6628219361d809ccfb21a991487cac605dec8032ef845d5de98575b1dc262302eb651b8823893e81d396acc50f6d6ff383f442392e0b4482a484200469c8f04a9e1f9b5e21c66842f6e96c9a670c9c61abd388f06a51a0d2d8542f68960fa728ab5133a36eef0b6c137a3be4ba3bf0507efb2a98a1f1651d39af017666ca593e82430e888cee8619456f9fb47d84a5c33b8b5ebee06f75d885c12073401a449f56c16aa64ed3aa62363f77061bfedf72429b023d37d0d724d00a1248db0fead349f1c09b075372c980991b7b25d479d8f6e8def7e3fe501ab6794c3b976ce0bd04c006bac1a94fb6409f60c45e5c9ec2196a246368fb6faf3e6c53b51339b2eb3b52ec6f6dfc511f9b30952ccc814544af5ebd09bee3d004de334afd660f2807192e4bb3c0cba85745c8740fd20b5f39b9d3fbdb5579c0bd1a60320ad6a100c6402c7279679f25fefb1fa3cc8ea5e9f8db3222f83c7516dffd616b152f501ec8ad0552ab323db5fafd23876053317b483e00df829e5c57bbca6f8ca01a87562edf1769dbd542a8f6287effc3ac6732c68c4f5573695b27b0bbca58c8e1ffa35db8f011a010fa3d98fd2183b84afcb56c2dd1d35b9a53e479b6f84565d28e49bc4bfb9790e1ddf2daa4cb7e33")
    private static let ln2Grand: [UInt32] = gHexa("b17217f7d1cf79abc9e3b39803f2f6af40f343267298b62d8a0d175b8baafa2be7b876206debac98559552fb4afa1b10ed2eae35c138214427573b291169b8253e96ca16224ae8c51acbda11317c387eb9ea9bc3b136603b256fa0ec7657f74b72ce87b19d6548caf5dfa6bd38303248655fa1872f20e3a2da2d97c50f3fd5c607f4ca11fb5bfb90610d30f88fe551a2ee569d6dfc1efa157d2e23de1400b39617460775db8990e5c943e732b479cd33cccc4e659393514c4c1a1e0bd1d6095d25669b333564a3376a9c7f8a5e148e82074db6015cfe7aa30c480a5417350d2c955d5179b1e17b9dae313cdb6c606cb1078f735d1b2db31b5f50b5185064c18b4d162db3b365853d7598a1951ae273ee5570b6c68f96983496d4e6d330af889b44a02554731cdc8ea17293d1228a4ef98d6f5177fbcf0755268a5c1f9538b98261affd446b1ca3cf5e9222b88c66d3c5422183edc99421090bbb16faf3d949f236e02b20cee886b905c128d53d0bd2f9621363196af503020060e49908391a0c57339ba2beba7d052ac5b61cc4e9207cef2f0ce2d7373958d7622658901e646a95184460dc4e7487156e0c292413d5e361c1696dd24aaebd473826fda0c238b90ab111bbbd67c724972cd18bfbbd9d426c472096e76115c05f6f7cebac9f45aececb72f19c38339d8f6826250dea891ef07afff3a892374e175eb4afc8daadd885db6ab03a49bd0dc0b1b31d8a0e23fac5e5767df95884e06425a41526fac51c3ea8449fe8f70edd062b1a63a6c4c60c52ab33161e238438897a39ce78b63c9f364f5b8aef22ec2fee6e0850eca42d06fb0c75df5497e00c554b03d7d2874a000ca8f58d94f0341cbe2ec92156c9f949db4a9316f281501e53daec3f64f1b783154c60320e2ff79333ce3573facc5fdcf11785903155bbd90f023b220224fcd8471bf4f445f0a88a14f0cd976ea354bb20cdb5ccb3db239288d586554e2a0e8a6fe51a8cfaa72ef2ad8a43dc4212b210b779dfe49d7307cc846532e4b9694edad162af053b1751f3a3d091f65665815412b5e8c202461069ac14b958784934b8")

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

struct DecimalHumalis: Codable, Hashable, Sendable, AffichableHumalis {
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
    do { return try calcul() }
    catch { fatalError(error.localizedDescription) }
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

struct OctetsHumalis: Codable, Hashable, Sendable, AffichableHumalis {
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

// ─── Statistiques avancées ───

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

// ─── Équations différentielles ordinaires ───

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

// ─── Les mêmes outils, qui lèvent l'erreur au lieu d'arrêter l'application (« essayer », « throws ») ───

func caracteresHumalisEssai(_ texte: String, _ debut: Double, _ fin: Double? = nil) throws -> String {
    let lettres = Array(texte.unicodeScalars)
    let mot = fin == nil ? "caractere \(ValeurHumalis.nombre(debut).brutHumalis)" : "caracteres \(ValeurHumalis.nombre(debut).brutHumalis) a \(ValeurHumalis.nombre(fin!).brutHumalis)"
    for position in fin == nil ? [debut] : [debut, fin!] {
        guard position.isFinite, position.rounded(.towardZero) == position, position >= 1, position <= Double(lettres.count) else {
            let taille = lettres.isEmpty ? "le texte est vide" : "le texte a \(lettres.count) caractère\(lettres.count > 1 ? "s" : ""), de la position 1 à \(lettres.count)"
            throw ErreurHumalis.refus("« \(mot) de … » : \(position.rounded(.towardZero) == position ? taille : "la position est un nombre entier").")
        }
    }
    let a = Int(debut) - 1
    let b = fin.map { Int($0) } ?? Int(debut)
    return b <= a ? "" : String(String.UnicodeScalarView(lettres[a..<b]))
}

func enNombreHumalisEssai(_ texte: String) throws -> Double {
    var ecrit = texte.trimmingCharacters(in: .whitespacesAndNewlines).unicodeScalars.filter { !CharacterSet.whitespaces.contains($0) }.map { String($0) }.joined()
    if let virgule = ecrit.range(of: ",") { ecrit.replaceSubrange(virgule, with: ".") }
    guard let nombre = Double(ecrit), nombre.isFinite else { throw ErreurHumalis.refus("« en nombre de » : « \(extraitHumalis(texte)) » n'est pas un nombre.") }
    return nombre
}

func enNombreHumalisEssai(_ valeur: ValeurHumalis) throws -> Double {
    switch valeur {
    case .decimal(let nombre): return nombre.enNombre
    case .nombre(let nombre): return nombre
    default: return try enNombreHumalisEssai(valeur.enTexte)
    }
}

func lireJsonHumalisEssai(_ texte: String) throws -> ValeurHumalis {
    guard let donnees = texte.data(using: .utf8), let valeur = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees),
          (try? JSONSerialization.jsonObject(with: donnees, options: [.fragmentsAllowed])) != nil else {
        throw ErreurHumalis.refus("« lire json » : ce texte n'est pas du JSON valide.")
    }
    return valeur
}

func dictionnaireLuHumalisEssai(_ valeur: ValeurHumalis, _ mot: String) throws -> [String: ValeurHumalis] {
    guard case .fiche(let champs) = valeur else { throw ErreurHumalis.refus("« \(mot) » lit un dictionnaire ; \(extraitHumalis(valeur.brutHumalis)) n'en est pas un (variable compte = dictionnaire vide).") }
    return champs
}

func valeurDansHumalisEssai(_ cle: ValeurHumalis, _ dictionnaire: ValeurHumalis) throws -> ValeurHumalis {
    try dictionnaireLuHumalisEssai(dictionnaire, "valeur de … dans")[cle.brutHumalis] ?? .rien
}

func clesHumalisEssai(_ dictionnaire: ValeurHumalis) throws -> [String] {
    try dictionnaireLuHumalisEssai(dictionnaire, "cles de").keys.sorted()
}

func aLaCleHumalisEssai(_ cle: ValeurHumalis, _ dictionnaire: ValeurHumalis) throws -> Bool {
    try dictionnaireLuHumalisEssai(dictionnaire, "a la cle")[cle.brutHumalis] != nil
}

func retirerCleHumalisEssai(_ dictionnaire: inout ValeurHumalis, _ cle: ValeurHumalis) throws {
    var champs = try dictionnaireLuHumalisEssai(dictionnaire, "retirer la cle … de")
    dictionnaire = .rien
    champs.removeValue(forKey: cle.brutHumalis)
    dictionnaire = .fiche(champs)
}

func changerValeurHumalisEssai(_ dictionnaire: inout ValeurHumalis, _ cle: ValeurHumalis, _ valeur: ValeurHumalis) throws {
    var champs = try dictionnaireLuHumalisEssai(dictionnaire, "changer valeur de … dans")
    // La valeur lâche son dictionnaire avant le changement : Swift le change alors sur place.
    dictionnaire = .rien
    champs[cle.brutHumalis] = valeur
    dictionnaire = .fiche(champs)
}

func elementHumalisEssai<T>(_ position: Double, _ liste: [T]) throws -> T {
    guard position.isFinite, position.rounded(.towardZero) == position, position >= 1, position <= Double(liste.count) else {
        throw ErreurHumalis.refus(positionRefusee(position, liste.count))
    }
    return liste[Int(position) - 1]
}

func changerElementHumalisEssai<T>(_ liste: inout [T], _ position: Double, _ valeur: T) throws {
    guard position.isFinite, position.rounded(.towardZero) == position, position >= 1, position <= Double(liste.count) else {
        throw ErreurHumalis.refus(positionRefusee(position, liste.count))
    }
    liste[Int(position) - 1] = valeur
}

func changerElementHumalisEssai(_ liste: inout ValeurHumalis, _ position: Double, _ valeur: ValeurHumalis) throws {
    guard case .liste(var elements) = liste else { throw ErreurHumalis.refus(positionRefusee(position, 0)) }
    // La valeur lâche sa liste avant le changement : Swift la change alors sur place, sans la recopier.
    liste = .rien
    try changerElementHumalisEssai(&elements, position, valeur)
    liste = .liste(elements)
}

func listeHumalisEssai<T>(_ nombre: Double, _ valeur: T) throws -> [T] {
    guard nombre.isFinite, nombre.rounded(.towardZero) == nombre, nombre >= 0 else {
        throw ErreurHumalis.refus("« liste de \(nombre) fois … » : le nombre d'éléments est un entier, zéro ou plus.")
    }
    return Array(repeating: valeur, count: Int(nombre))
}

func racineHumalisEssai(_ nombre: Double) throws -> Double {
    guard nombre >= 0 else { throw ErreurHumalis.refus("« racine de \(nombre) » : un nombre négatif n'a pas de racine.") }
    return nombre.squareRoot()
}

func resteHumalisEssai(_ nombre: Double, _ diviseur: Double) throws -> Double {
    guard diviseur != 0 else { throw ErreurHumalis.refus("« reste de \(nombre) par 0 » : on ne divise pas par zéro.") }
    return nombre.truncatingRemainder(dividingBy: diviseur)
}

func quotientHumalisEssai(_ nombre: Double, _ diviseur: Double) throws -> Double {
    guard diviseur != 0 else { throw ErreurHumalis.refus("« quotient de \(nombre) par 0 » : on ne divise pas par zéro.") }
    return (nombre / diviseur).rounded(.towardZero)
}

func dateLueHumalisEssai(_ mot: String, _ date: String) throws -> (Int, Int, Int) {
    let morceaux = jourLocalHumalis(date).split(separator: "-")
    guard date.count >= 10, morceaux.count == 3, morceaux[0].count == 4, let a = Int(morceaux[0]), let m = Int(morceaux[1]), let j = Int(morceaux[2]) else {
        throw ErreurHumalis.refus("« \(mot) » lit une date (AAAA-MM-JJ) ; « \(extraitHumalis(date)) » n'en est pas une.")
    }
    return (a, m, j)
}

func anneeHumalisEssai(_ date: String) throws -> Double {
    Double(try dateLueHumalisEssai("annee de", date).0)
}

func moisHumalisEssai(_ date: String) throws -> Double {
    Double(try dateLueHumalisEssai("mois de", date).1)
}

func jourDuMoisHumalisEssai(_ date: String) throws -> Double {
    Double(try dateLueHumalisEssai("jour du mois de", date).2)
}

func jourDeLaSemaineHumalisEssai(_ date: String) throws -> String {
    let (a, m, j) = try dateLueHumalisEssai("jour de la semaine de", date)
    var calendrier = Calendar(identifier: .gregorian)
    calendrier.timeZone = TimeZone(identifier: "UTC")!
    let jour = calendrier.date(from: DateComponents(year: a, month: m, day: j)).map { calendrier.component(.weekday, from: $0) } ?? 1
    return ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"][jour - 1]
}

func motifLuHumalisEssai(_ mot: String, _ motif: String) throws -> NSRegularExpression {
    guard let expression = try? NSRegularExpression(pattern: motif) else {
        throw ErreurHumalis.refus("« \(mot) » : le motif « \(extraitHumalis(motif)) » n'est pas valide.")
    }
    return expression
}

func correspondAuMotifHumalisEssai(_ texte: String, _ motif: String) throws -> Bool {
    try motifLuHumalisEssai("correspond au motif", motif).firstMatch(in: texte, range: NSRange(texte.startIndex..., in: texte)) != nil
}

func trouverMotifHumalisEssai(_ motif: String, _ texte: String) throws -> [String] {
    try motifLuHumalisEssai("trouver le motif", motif).matches(in: texte, range: NSRange(texte.startIndex..., in: texte)).compactMap { Range($0.range, in: texte).map { String(texte[$0]) } }
}

func bornesHumalisEssai(_ n: Double, _ min: Double, _ max: Double, _ ou: String) throws {
    guard n >= min, n <= max else { throw ErreurHumalis.refus("\(ou) un nombre entre \(formaterNombre(min)) et \(formaterNombre(max)) ; \(formaterNombre(n)) n'y est pas.") }
}

func entierDeHumalisEssai(_ n: Double, _ ou: String) throws -> Int {
    guard n == n.rounded(), n.isFinite, abs(n) < 9.2e18 else { throw ErreurHumalis.refus("\(ou) attend un nombre entier ; \(formaterNombre(n)) n'en est pas un.") }
    return Int(n)
}

func plusEntierHumalisEssai(_ a: Int, _ b: Int) throws -> Int {
    let (r, depasse) = a.addingReportingOverflow(b)
    if depasse { throw ErreurHumalis.refus("« + » : le résultat dépasse le plus grand nombre entier (9 223 372 036 854 775 807).") }
    return r
}

func moinsEntierHumalisEssai(_ a: Int, _ b: Int) throws -> Int {
    let (r, depasse) = a.subtractingReportingOverflow(b)
    if depasse { throw ErreurHumalis.refus("« - » : le résultat dépasse le plus grand nombre entier (9 223 372 036 854 775 807).") }
    return r
}

func quotientEntierHumalisEssai(_ a: Int, _ b: Int) throws -> Int {
    guard b != 0 else { throw ErreurHumalis.refus("« quotient de \(a) par 0 » : on ne divise pas par zéro.") }
    let (r, depasse) = a.dividedReportingOverflow(by: b)
    if depasse { throw ErreurHumalis.refus("« quotient » : le résultat dépasse le plus grand nombre entier (9 223 372 036 854 775 807).") }
    return r
}

func resteEntierHumalisEssai(_ a: Int, _ b: Int) throws -> Int {
    guard b != 0 else { throw ErreurHumalis.refus("« reste de \(a) par 0 » : on ne divise pas par zéro.") }
    return a.remainderReportingOverflow(dividingBy: b).partialValue
}

func foisEntierHumalisEssai(_ a: Int, _ b: Int) throws -> Int {
    let (r, depasse) = a.multipliedReportingOverflow(by: b)
    if depasse { throw ErreurHumalis.refus("« * » : le résultat dépasse le plus grand nombre entier (9 223 372 036 854 775 807).") }
    return r
}

func entierHumalisEssai(_ n: Double, _ ou: String) throws {
    guard n == n.rounded(), n.isFinite else { throw ErreurHumalis.refus("\(ou) attend un nombre entier ; \(formaterNombre(n)) n'en est pas un.") }
}

func logarithmeHumalisEssai(_ n: Double) throws -> Double {
    guard n > 0 else { throw ErreurHumalis.refus("« logarithme de » se calcule sur un nombre plus grand que 0 ; \(formaterNombre(n)) ne l'est pas.") }
    return logarithmeExactHumalis(n)
}

func medianeHumalisEssai(_ liste: [Double]) throws -> Double {
    guard !liste.isEmpty else { throw ErreurHumalis.refus("« mediane de » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.") }
    let n = liste.sorted()
    let milieu = n.count / 2
    return n.count % 2 == 1 ? n[milieu] : (n[milieu - 1] + n[milieu]) / 2
}

func ecartTypeHumalisEssai(_ liste: [Double]) throws -> Double {
    guard !liste.isEmpty else { throw ErreurHumalis.refus("« ecart type de » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.") }
    let moyenne = liste.reduce(0, +) / Double(liste.count)
    return (liste.reduce(0) { $0 + ($1 - moyenne) * ($1 - moyenne) } / Double(liste.count)).squareRoot()
}

func trancheHumalisEssai<T>(_ liste: [T], _ debut: Double, _ fin: Double) throws -> [T] {
    guard debut == debut.rounded(), fin == fin.rounded(), debut >= 1, fin >= debut - 1, Int(fin) <= liste.count else {
        throw ErreurHumalis.refus("« elements \(formaterNombre(debut)) a \(formaterNombre(fin)) de … » : la liste a \(liste.count) élément\(liste.count > 1 ? "s" : ""), de la position 1 à \(liste.count).")
    }
    return Array(liste[(Int(debut) - 1)..<Int(fin)])
}

func depuisBase64HumalisEssai(_ texte: String) throws -> String {
    guard let octets = Data(base64Encoded: texte.trimmingCharacters(in: .whitespacesAndNewlines)), let lu = String(data: octets, encoding: .utf8) else {
        throw ErreurHumalis.refus("« depuis base64 de » lit un texte en base64 ; « \(extraitHumalis(texte)) » n'en est pas un.")
    }
    return lu
}

func remplacerMotifHumalisEssai(_ motif: String, _ par: String, _ texte: String) throws -> String {
    try motifLuHumalisEssai("remplacer le motif", motif).stringByReplacingMatches(in: texte, range: NSRange(texte.startIndex..., in: texte), withTemplate: par)
}

func texteDesOctetsHumalisEssai(_ octets: OctetsHumalis) throws -> String {
    guard String(bytes: octets.donnees, encoding: .utf8) != nil else {
        throw ErreurHumalis.refus("« texte de » : les octets ne forment pas un texte UTF-8 valide.")
    }
    // String(bytes:encoding:) valide le contenu, mais retire le BOM initial.
    return String(decoding: octets.donnees, as: UTF8.self)
}

func elementOctetsHumalisEssai(_ rang: Double, _ octets: OctetsHumalis) throws -> Double {
    guard rang >= 1, rang <= Double(octets.donnees.count), let indice = Int(exactly: rang) else {
        throw ErreurHumalis.refus("« element … de » : la position dans les octets est hors des bornes.")
    }
    return Double(octets.donnees[octets.donnees.index(octets.donnees.startIndex, offsetBy: indice - 1)])
}

func varianceHumalisEssai(_ liste: [Double]) throws -> Double {
    guard !liste.isEmpty else { throw ErreurHumalis.refus("« variance de » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.") }
    let moy = liste.reduce(0, +) / Double(liste.count)
    let ecarts = liste.reduce(0) { $0 + ($1 - moy) * ($1 - moy) }
    return arrondirStatHumalis(ecarts / Double(liste.count))
}

func ecartTypeEchantillonHumalisEssai(_ liste: [Double]) throws -> Double {
    guard liste.count >= 2 else { throw ErreurHumalis.refus("« ecart type echantillon de » se calcule sur une liste qui a au moins deux nombres ; celle-ci en a \(liste.count).") }
    let moy = liste.reduce(0, +) / Double(liste.count)
    let ecarts = liste.reduce(0) { $0 + ($1 - moy) * ($1 - moy) }
    return arrondirStatHumalis((ecarts / Double(liste.count - 1)).squareRoot())
}

func quantileListeHumalisEssai(_ q: Double, _ liste: [Double]) throws -> Double {
    guard q.isFinite && q >= 0 && q <= 1 else { throw ErreurHumalis.refus("« quantile … de » attend une proportion entre 0 et 1.") }
    guard !liste.isEmpty else { throw ErreurHumalis.refus("« quantile … de » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.") }
    let n = liste.sorted()
    let pos = Double(n.count - 1) * q
    let bas = Int(Foundation.floor(pos))
    let haut = Int(Foundation.ceil(pos))
    let frac = pos - Double(bas)
    let val = bas == haut ? n[bas] : n[bas] * (1 - frac) + n[haut] * frac
    return arrondirStatHumalis(val)
}

func covarianceHumalisEssai(_ xs: [Double], _ ys: [Double]) throws -> Double {
    guard xs.count == ys.count else { throw ErreurHumalis.refus("« covariance de … et … » : les deux listes ont autant de nombres ; ici \(xs.count) et \(ys.count).") }
    guard xs.count >= 2 else { throw ErreurHumalis.refus("« covariance de … et … » se calcule sur des listes d'au moins deux nombres ; ici \(xs.count).") }
    let mx = xs.reduce(0, +) / Double(xs.count)
    let my = ys.reduce(0, +) / Double(ys.count)
    var sxy = 0.0
    for i in 0..<xs.count { sxy += (xs[i] - mx) * (ys[i] - my) }
    return arrondirStatHumalis(sxy / Double(xs.count - 1))
}

func correlationHumalisEssai(_ xs: [Double], _ ys: [Double]) throws -> Double {
    guard xs.count == ys.count else { throw ErreurHumalis.refus("« correlation de … et … » : les deux listes ont autant de nombres ; ici \(xs.count) et \(ys.count).") }
    guard xs.count >= 2 else { throw ErreurHumalis.refus("« correlation de … et … » se calcule sur des listes d'au moins deux nombres ; ici \(xs.count).") }
    let mx = xs.reduce(0, +) / Double(xs.count)
    let my = ys.reduce(0, +) / Double(ys.count)
    var sxx = 0.0, syy = 0.0, sxy = 0.0
    for i in 0..<xs.count {
        let dx = xs[i] - mx, dy = ys[i] - my
        sxx += dx * dx; syy += dy * dy; sxy += dx * dy
    }
    guard sxx != 0 && syy != 0 else { throw ErreurHumalis.refus("« correlation de … et … » : une des listes est constante (sa variance est 0).") }
    var r = sxy / (sxx * syy).squareRoot()
    if r > 1 { r = 1 }
    if r < -1 { r = -1 }
    return arrondirStatHumalis(r)
}

func regressionLineaireHumalisEssai(_ xs: [Double], _ ys: [Double]) throws -> (ordonnee: Double, pente: Double, r2: Double) {
    guard xs.count == ys.count else { throw ErreurHumalis.refus("« regression lineaire de … et … » : les deux listes ont autant de nombres ; ici \(xs.count) et \(ys.count).") }
    guard xs.count >= 2 else { throw ErreurHumalis.refus("« regression lineaire de … et … » se calcule sur des listes d'au moins deux nombres ; ici \(xs.count).") }
    let mx = xs.reduce(0, +) / Double(xs.count)
    let my = ys.reduce(0, +) / Double(ys.count)
    var sxx = 0.0, syy = 0.0, sxy = 0.0
    for i in 0..<xs.count {
        let dx = xs[i] - mx, dy = ys[i] - my
        sxx += dx * dx; syy += dy * dy; sxy += dx * dy
    }
    guard sxx != 0 else { throw ErreurHumalis.refus("« regression lineaire de … et … » : tous les x sont identiques (impossible de tracer une droite).") }
    let pente = sxy / sxx
    let ordonnee = my - pente * mx
    var r2 = syy == 0 ? 1.0 : (sxy * sxy) / (sxx * syy)
    if r2 > 1 { r2 = 1 }
    if r2 < 0 { r2 = 0 }
    return (ordonnee: arrondirStatHumalis(ordonnee), pente: arrondirStatHumalis(pente), r2: arrondirStatHumalis(r2))
}

func testStudentHumalisEssai(_ xs: [Double], _ ys: [Double]) throws -> (p: Double, t: Double) {
    guard xs.count >= 2 && ys.count >= 2 else { throw ErreurHumalis.refus("« test de student de … et … » se calcule sur deux listes d'au moins deux nombres ; ici \(xs.count) et \(ys.count).") }
    let mx = xs.reduce(0, +) / Double(xs.count)
    let my = ys.reduce(0, +) / Double(ys.count)
    // Une liste constante a une variance nulle, même si sa moyenne s'arrondit (0,1 + 0,1 + 0,1 divisé par 3).
    let ssa = xs.allSatisfy({ $0 == xs[0] }) ? 0.0 : xs.reduce(0) { $0 + ($1 - mx) * ($1 - mx) }
    let ssb = ys.allSatisfy({ $0 == ys[0] }) ? 0.0 : ys.reduce(0) { $0 + ($1 - my) * ($1 - my) }
    // Test de Welch : chaque liste garde sa propre variance ; degrés de liberté de Welch-Satterthwaite.
    let da = Double(xs.count - 1), db = Double(ys.count - 1)
    let va = ssa / da / Double(xs.count), vb = ssb / db / Double(ys.count)
    let s2 = va + vb
    guard s2 != 0 else { throw ErreurHumalis.refus("« test de student de … et … » : les deux listes sont constantes (variance nulle).") }
    let ra = va / s2, rb = vb / s2
    let df = 1.0 / (ra * ra / da + rb * rb / db)
    let t = (mx - my) / s2.squareRoot()
    let x = df / (df + t * t)
    var p = betaIncStatHumalis(df / 2.0, 0.5, x)
    if p > 1 { p = 1 }
    if p < 0 { p = 0 }
    return (p: arrondirStatHumalis(p), t: arrondirStatHumalis(t))
}

func resoudreEdoHumalisEssai(_ f: (Double, [Double]) throws -> [Double], _ y0: [Double], _ t0: Double, _ t1: Double, _ pas: Double, _ raide: Bool) throws -> [(t: Double, y: [Double])] {
    let r = resoudreEdoCoeurHumalis(f, y0, t0, t1, pas, raide)
    if let err = r.erreur { throw ErreurHumalis.refus(err) }
    return r.pts
}

/**
 * Une réponse du réseau lue d'un coup, jamais plus grosse que ce plafond : « data(for:) » garderait en entier un corps sans
 * fin, jusqu'à l'arrêt de l'application. Au-delà, la lecture s'arrête et lève « dataLengthExceedsMaximum ».
 */
final class ReponseBorneeHumalis: NSObject, URLSessionDataDelegate, @unchecked Sendable {
    private let octetsMax: Int
    private let verrou = NSLock()
    private var donnees = Data()
    private var tropLong = false
    private var suite: CheckedContinuation<(Data, URLResponse), any Error>?
    private var tache: URLSessionDataTask?

    private init(_ octetsMax: Int) { self.octetsMax = octetsMax }

    static func lire(_ requete: URLRequest, _ session: URLSession = .shared, octetsMax: Int = 67_108_864) async throws -> (Data, URLResponse) {
        let lecture = ReponseBorneeHumalis(octetsMax)
        return try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { suite in
                let tache = session.dataTask(with: requete)
                tache.delegate = lecture
                lecture.verrou.withLock { lecture.suite = suite; lecture.tache = tache }
                tache.resume()
                if Task.isCancelled { tache.cancel() }
            }
        } onCancel: {
            lecture.verrou.withLock { lecture.tache }?.cancel()
        }
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive recues: Data) {
        let trop = verrou.withLock {
            if donnees.count + recues.count > octetsMax { tropLong = true; donnees = Data() } else if !tropLong { donnees.append(recues) }
            return tropLong
        }
        if trop { dataTask.cancel() }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError erreur: (any Error)?) {
        let (suite, donnees, trop) = verrou.withLock { () -> (CheckedContinuation<(Data, URLResponse), any Error>?, Data, Bool) in
            defer { self.suite = nil; tache = nil }
            return (self.suite, self.donnees, tropLong)
        }
        if trop { suite?.resume(throwing: URLError(.dataLengthExceedsMaximum)) }
        else if let erreur { suite?.resume(throwing: erreur) }
        else if let reponse = task.response { suite?.resume(returning: (donnees, reponse)) }
        else { suite?.resume(throwing: URLError(.badServerResponse)) }
    }
}


/** « noter … » : la console de Xcode pendant le développement ; rien en Release. */
enum HumalisNotes {
    static func noter(_ lieu: String, _ valeurs: @autoclosure () -> [(String, Any?, Bool)]) {
        #if DEBUG
        let texte = valeurs().map { $0.2 ? apercu($0.1, guillemets: false) : "\($0.0) = \(apercu($0.1))" }.joined(separator: " ; ")
        print(lieu.isEmpty ? texte : "[\(lieu)] \(texte)")
        #endif
    }

    static func apercu(_ valeur: Any?, guillemets: Bool = true, estSecret: ((String) -> Bool)? = nil, profondeur: Int = 0) -> String {
        guard let valeur else { return "rien" }
        if let estSecret {
            if let dynamique = valeur as? ValeurHumalis {
                switch dynamique {
                case .fiche(let champs): return apercu(champs, estSecret: estSecret, profondeur: profondeur)
                case .liste(let liste): return apercu(liste, estSecret: estSecret, profondeur: profondeur)
                default: break
                }
            }
            if let champs = valeur as? [String: Any] {
                return fiche(champs.sorted { $0.key < $1.key }.map { ($0.key, $0.value) }, estSecret, profondeur)
            }
            if valeur is any FicheHumalis {
                let champs = Mirror(reflecting: valeur).children.compactMap { champ in champ.label.map { ($0, champ.value) } }
                return fiche(champs, estSecret, profondeur)
            }
            let miroir = Mirror(reflecting: valeur)
            if miroir.displayStyle == .optional {
                return apercu(miroir.children.first?.value, guillemets: guillemets, estSecret: estSecret, profondeur: profondeur)
            }
        }
        if let texte = valeur as? String { return guillemets ? "\"\(texte)\"" : texte }
        if let vrai = valeur as? Bool { return vrai ? "vrai" : "faux" }
        if let nombre = valeur as? Double { return formaterNombre(nombre) }
        if let liste = valeur as? [Any] {
            if estSecret != nil && profondeur > 4 { return "[…]" }
            let debut = liste.prefix(5).map { apercu($0, estSecret: estSecret, profondeur: profondeur + 1) }.joined(separator: ", ")
            return "[\(debut)\(liste.count > 5 ? ", … (\(liste.count) éléments)" : "")]"
        }
        if let affichable = valeur as? AffichableHumalis { return affichable.enTexteHumalis }
        return String(describing: valeur)
    }

    private static func fiche(_ champs: [(String, Any)], _ estSecret: @escaping (String) -> Bool, _ profondeur: Int) -> String {
        if profondeur > 4 { return "{…}" }
        let debut = champs.prefix(8).map { nom, valeur in
            nom + ": " + (estSecret(nom) ? "«masqué»" : apercu(valeur, estSecret: estSecret, profondeur: profondeur + 1))
        }.joined(separator: ", ")
        return "{ " + debut + (champs.count > 8 ? ", …" : "") + " }"
    }
}
