/**
 * La petite bibliothèque d'aide recopiée dans chaque projet Apple : ce que
 * SwiftUI ne donne pas tout fait (le format français, une valeur souple, la
 * ligne qui passe à la ligne, les messages). Ce n'est pas un framework : du
 * Swift lisible, que l'on peut lire et changer.
 */

import { DUREES_SWIFT } from '../commun/depuis.js';
import { DATES_SWIFT } from '../commun/dates.js';
import { DECIMAUX_OCTETS_SWIFT } from './decimaux-octets.js';
import { MATHS_EXACTES_SWIFT } from './maths-exactes.js';
import { STATISTIQUES_SWIFT } from './statistiques.js';
import { EDO_SWIFT } from './edo.js';

const VALEURS_SWIFT_BASE = String.raw`// Produit par Humalis : les valeurs dont le type n'est connu qu'à l'exécution.
import Foundation
import CryptoKit

/** Ce qui s'écrit dans un texte : « {x} ». */
protocol AffichableHumalis {
    var enTexteHumalis: String { get }
}

/** Une donnée du serveur ou une fiche. */
protocol FicheHumalis: Codable, Hashable, Sendable, AffichableHumalis, VideHumalis {
    init()
}

extension FicheHumalis {
    var enTexteHumalis: String { "" }
    static var videHumalis: Self { Self() }
}

/** La valeur vide de chaque type : ce qui s'affiche quand une valeur ne se calcule pas. */
protocol VideHumalis { static var videHumalis: Self { get } }
extension String: VideHumalis { static var videHumalis: String { "" } }
extension Double: VideHumalis { static var videHumalis: Double { 0 } }
extension Int: VideHumalis { static var videHumalis: Int { 0 } }
extension UInt32: VideHumalis { static var videHumalis: UInt32 { 0 } }
extension Bool: VideHumalis { static var videHumalis: Bool { false } }
extension Array: VideHumalis { static var videHumalis: [Element] { [] } }
extension Dictionary: VideHumalis { static var videHumalis: [Key: Value] { [:] } }
extension Optional: VideHumalis { static var videHumalis: Wrapped? { nil } }

/**
 * Une valeur lue hors d'une action (un texte de la page, un calcul) ne ferme jamais l'application. Une fiche vidée pendant que
 * l'écran la montre encore, une date vide, une position hors de la liste : la valeur est vide, et le journal dit pourquoi. Dans
 * une action, la même erreur arrive à « essayer », ou s'affiche.
 */
func valeurOuVideHumalis<T>(_ lire: () throws -> T) -> T {
    sansArretHumalis(viensDuVideHumalis(T.self), lire)
}
func sansArretHumalis<T>(_ vide: @autoclosure () -> T, _ lire: () throws -> T) -> T {
    do { return try lire() } catch {
        noterAuJournalHumalis((error as? any LocalizedError)?.errorDescription ?? error.localizedDescription)
        return vide()
    }
}
private func viensDuVideHumalis<T>(_ type: T.Type) -> T {
    if let vide = (type as? any VideHumalis.Type)?.videHumalis as? T { return vide }
    fatalError("Humalis : aucune valeur vide pour \(type).")
}
func videDeHumalis<T>() -> T { viensDuVideHumalis(T.self) }

/** Une ligne dans la console de Xcode et le journal de l'appareil ; la même ne s'écrit qu'une fois. */
func noterAuJournalHumalis(_ raison: String) {
    guard JournalHumalis.nouvelle(raison) else { return }
    NSLog("Humalis : %@", raison)
}
private enum JournalHumalis {
    private static let verrou = NSLock()
    nonisolated(unsafe) private static var dites: Set<String> = []
    static func nouvelle(_ raison: String) -> Bool { verrou.withLock { dites.count < 200 && dites.insert(raison).inserted } }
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
enum ValeurHumalis: Codable, Hashable, Sendable, AffichableHumalis, VideHumalis {
    static var videHumalis: ValeurHumalis { .rien }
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

/** Une liste dont un élément est abîmé (rien, une autre forme) : les bons restent, au lieu de tout perdre pour un seul. */
private struct BonOuRienHumalis<E: Decodable>: Decodable {
    let bon: E?
    init(from decodeur: Decoder) throws { bon = try? E(from: decodeur) }
}
private protocol ListeLueHumalis { static func lesBons(_ decodeur: Decoder) -> Self? }
extension Array: ListeLueHumalis where Element: Decodable {
    fileprivate static func lesBons(_ decodeur: Decoder) -> [Element]? { (try? [BonOuRienHumalis<Element>](from: decodeur))?.compactMap(\.bon) }
}

extension KeyedDecodingContainer {
    /** Un champ absent ou d'une autre forme prend sa valeur vide : une réponse incomplète n'arrête pas l'application. */
    func lire<T: Decodable>(_ cle: Key, _ sinon: T) -> T {
        if let lue = try? decodeIfPresent(T.self, forKey: cle) { return lue }
        if let liste = T.self as? any ListeLueHumalis.Type, let decodeur = try? superDecoder(forKey: cle), let bons = liste.lesBons(decodeur) as? T { return bons }
        return sinon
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

${DATES_SWIFT.trim()}

func heureDansFuseauHumalis(_ instant: String, _ nom: String) -> String {
    fuseauSansErreurHumalis { try heureDansFuseauHumalisEssai(instant, nom) }
}

func dateEtHeureHumalis(_ texte: String, _ nom: String) -> String {
    fuseauSansErreurHumalis { try dateEtHeureHumalisEssai(texte, nom) }
}

private func fuseauSansErreurHumalis(_ lire: () throws -> String) -> String { sansArretHumalis("", lire) }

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
        default:
            noterAuJournalHumalis("« trier … avec » trie selon des nombres ou des textes ; la fonction a rendu \(extraitHumalis(valeur.brutHumalis)).")
            return liste
        }
    }
    if !nombres.isEmpty && !textes.isEmpty {
        noterAuJournalHumalis("« trier … avec » trie selon des nombres ou des textes, tous du même genre ; la fonction a rendu des nombres et des textes mêlés.")
        return liste
    }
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
`;

/**
 * Les outils qui peuvent échouer (une position hors de la liste, une division par zéro, un texte qui n'est pas un
 * nombre…). Écrits avec « fatalError » dans la bibliothèque, ils n'arrêtent pas l'application : « sansArret » leur fait rendre une
 * valeur vide et le dire au journal ; leur variante « …Essai », produite depuis le même texte, lève l'erreur : là où « essayer » la
 * rattrape, ou dans une fonction qui la transmet (« throws »).
 */
export const OUTILS_QUI_ECHOUENT = ['dateLueHumalis', 'anneeHumalis', 'moisHumalis', 'jourDuMoisHumalis', 'jourDeLaSemaineHumalis', 'motifLuHumalis', 'correspondAuMotifHumalis', 'trouverMotifHumalis', 'remplacerMotifHumalis', 'caracteresHumalis', 'enNombreHumalis', 'lireJsonHumalis', 'dictionnaireLuHumalis', 'valeurDansHumalis', 'clesHumalis', 'aLaCleHumalis', 'changerValeurHumalis', 'elementHumalis', 'changerElementHumalis', 'listeHumalis', 'racineHumalis', 'resteHumalis', 'quotientHumalis', 'logarithmeHumalis', 'medianeHumalis', 'ecartTypeHumalis', 'varianceHumalis', 'ecartTypeEchantillonHumalis', 'quantileListeHumalis', 'covarianceHumalis', 'correlationHumalis', 'regressionLineaireHumalis', 'testStudentHumalis', 'transformeeFourierHumalis', 'spectreHumalis', 'transformeeInverseFourierHumalis', 'resoudreEdoHumalis', 'trancheHumalis', 'depuisBase64Humalis', 'retirerCleHumalis', 'entierHumalis', 'entierDeHumalis', 'plusEntierHumalis', 'moinsEntierHumalis', 'foisEntierHumalis', 'quotientEntierHumalis', 'resteEntierHumalis', 'bornesHumalis', 'matriceLueHumalis', 'matriceHumalis', 'produitMatricesHumalis', 'ajoutMatricesHumalis', 'additionMatricesHumalis', 'soustractionMatricesHumalis', 'echelleMatriceHumalis', 'transposeeHumalis', 'matriceCarreeHumalis', 'determinantHumalis', 'inverseMatriceHumalis', 'identiteHumalis', 'produitScalaireHumalis', 'elementMatriceHumalis', 'resoudreSystemeHumalis', 'resoudreSystemeMatriceHumalis', 'valeursPropresHumalis', 'vecteursPropresHumalis', 'decompositionLuHumalis', 'decompositionQrHumalis', 'decompositionCholeskyHumalis', 'decompositionSvdHumalis', 'texteDesOctetsHumalis', 'elementOctetsHumalis'];

const quiLeve = (corps: string): string => corps
  .replace(/fatalError\(/g, 'throw ErreurHumalis.refus(')
  .replace(new RegExp(`\\b(${OUTILS_QUI_ECHOUENT.join('|')})\\(`, 'g'), 'try $1Essai(');

/** Ce que rend un outil qui n'a pas pu répondre, d'après son type Swift : la valeur vide de chaque partie. */
function videSwift(type: string): string {
  if (type === '') return '()';
  if (type === 'NSRegularExpression') return '(try! NSRegularExpression(pattern: "(?!)"))';
  const parties = /^\((.*)\)$/.exec(type)?.[1];
  if (parties === undefined) return 'videDeHumalis()';
  let niveau = 0, partie = '';
  const lues: string[] = [];
  for (const c of `${parties},`) {
    if (c === ',' && niveau === 0) { lues.push(partie.trim()); partie = ''; continue; }
    niveau += '([<'.includes(c) ? 1 : ')]>'.includes(c) ? -1 : 0;
    partie += c;
  }
  return `(${lues.map((p) => { const nom = /^(\w+):\s/.exec(p)?.[1]; return `${nom ? `${nom}: ` : ''}videDeHumalis()`; }).join(', ')})`;
}

/** Les mêmes outils, sans jamais arrêter l'application : chaque « fatalError » d'une fonction devient une valeur vide, dite au journal. */
export function sansArret(source: string): string {
  return source.replace(/^((?:private |fileprivate )?func \w+(?:<[^>]*>)?\([^\n]*?\) (?:-> ([^\n]*?) )?\{)\n([\s\S]*?)^\}$/gm, (tout, entete: string, retour: string | undefined, corps: string) => {
    if (!corps.includes('fatalError(') || /aucune valeur vide pour/.test(corps)) return tout;
    const type = (retour ?? '').trim();
    return `${entete}\n    sansArretHumalis(${videSwift(type)}) { () throws -> ${type || 'Void'} in\n${quiLeve(corps).replace(/^(?=.)/gm, '    ')}    }\n}`;
  });
}

export function variantesQuiLevent(source: string): string {
  const noms = OUTILS_QUI_ECHOUENT.join('|');
  const variantes: string[] = [];
  for (const m of source.matchAll(new RegExp(`^func (${noms})(<[^>]*>)?\\(([^\\n]*?)\\) (-> [^\\n]*?)?\\{\\n([\\s\\S]*?)^\\}$`, 'gm'))) {
    const [, nom, generiques = '', parametres, retour = '', corps] = m;
    const leve = quiLeve(corps!);
    variantes.push(`func ${nom}Essai${generiques}(${parametres}) throws ${retour}{\n${leve}}`);
  }
  return `\n// ─── Les mêmes outils, qui lèvent l'erreur au lieu d'arrêter l'application (« essayer », « throws ») ───\n\n${variantes.join('\n\n')}\n`;
}

const REPONSE_BORNEE_SWIFT = String.raw`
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
`;

export const VALEURS_SWIFT = sansArret(VALEURS_SWIFT_BASE) + MATHS_EXACTES_SWIFT + sansArret(DECIMAUX_OCTETS_SWIFT + STATISTIQUES_SWIFT + EDO_SWIFT) + variantesQuiLevent(VALEURS_SWIFT_BASE + DECIMAUX_OCTETS_SWIFT + STATISTIQUES_SWIFT + EDO_SWIFT) + REPONSE_BORNEE_SWIFT;

export const FORMATS_SWIFT = String.raw`// Produit par Humalis : les nombres, les dates et les montants, comme sur les autres cibles.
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

${DUREES_SWIFT}

/** « il y a 3 jours », « 3 days ago » ; rien pour une valeur absente. */
func formaterDepuis(_ valeur: String?, langue: String = "fr") -> String {
    guard let valeur, !valeur.isEmpty else { return "" }
    let lue: Date?
    if valeur.count == 10 { lue = jourDe(valeur) }
    else { lue = (try? Date(valeur, strategy: .iso8601.year().month().day().dateSeparator(.dash).time(includingFractionalSeconds: true).timeSeparator(.colon).timeZone(separator: .omitted))) ?? (try? Date(valeur, strategy: .iso8601)) }
    guard let lue else { return "" }
    return dureeEcoulee(Int((Date().timeIntervalSince(lue) / 60).rounded(.down)), langue: langue)
}
`;

export const INTERFACE_SWIFT = String.raw`// Produit par Humalis : la page, la ligne et la grille, partagées par l'iPhone, l'iPad et le Mac.
import os
import SwiftUI

/** Le nom réel de chaque police du thème, lu dans son fichier au lancement. */
enum PolicesHumalis {
    /** Pour chaque nom du thème, ses fichiers : la graisse écrite, et le nom réel. */
    nonisolated(unsafe) static var fichiers: [String: [(graisse: Double, vrai: String)]] = [:]

    /** Le fichier de la graisse voulue, sinon la plus proche, comme un navigateur (à partir de 600 : d'abord plus gras). */
    static func fichier(_ nom: String, _ graisse: Double = 400) -> (graisse: Double, vrai: String)? {
        fichiers[nom]?.min { a, b in
            func ecart(_ g: Double) -> Double { abs(g - graisse) + ((graisse > 500 ? g < graisse : g > graisse) ? 1000 : 0) }
            return ecart(a.graisse) < ecart(b.graisse)
        }
    }
    static func vrai(_ nom: String, _ graisse: Double = 400) -> String { fichier(nom, graisse)?.vrai ?? nom }

    /**
     * Une police du thème, de cette graisse. Le fichier qui la porte, ou le plus proche, s'emploie tel quel : lui
     * redemander une graisse ferait chercher au système un autre fichier de la même famille. Le système ne grossit
     * qu'un fichier trop maigre, comme un navigateur, ou un fichier seul (il peut porter toutes les graisses).
     */
    static func police(_ nom: String, _ graisse: Double, _ taille: CGFloat, _ poids: Font.Weight) -> Font {
        guard let lu = fichier(nom, graisse) else { return Font.custom(nom, fixedSize: taille).weight(poids) }
        let base = Font.custom(lu.vrai, fixedSize: taille)
        if lu.graisse == graisse { return base }
        return fichiers[nom]!.count == 1 || (graisse >= 600 && lu.graisse < 600) ? base.weight(poids) : base
    }
}

/** « avec fond translucide » : le verre des systèmes récents, sinon le matériau translucide. */
struct FondTranslucideHumalis: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 26, macOS 26, watchOS 26, tvOS 26, *) {
            content.glassEffect(in: RoundedRectangle(cornerRadius: 12))
        } else {
            content.background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 12))
        }
    }
}

/** Une ligne d'une « table » : un tableau Mac demande un identifiant par ligne. */
struct LigneTableHumalis<Valeur>: Identifiable {
    let id: Int
    let valeur: Valeur
    let cles: [CleTriHumalis]
}

/** Un nombre se compare comme un nombre, un texte selon la langue. */
enum CleTriHumalis: Comparable {
    case nombre(Double)
    case texte(String)

    static func < (a: CleTriHumalis, b: CleTriHumalis) -> Bool {
        switch (a, b) {
        case let (.nombre(x), .nombre(y)): return x < y
        case let (.texte(x), .texte(y)): return x.localizedStandardCompare(y) == .orderedAscending
        case (.nombre, .texte): return true
        case (.texte, .nombre): return false
        }
    }
}

enum RacinePageHumalis { case defilement, liste, reglages }

/** L'écart entre les enfants d'un bloc, quand iOS et macOS en ont un différent. */
func ecartHumalis(ios: CGFloat, mac: CGFloat) -> CGFloat {
    #if os(iOS)
    return ios
    #else
    return mac
    #endif
}

/** Une couleur en clair et en sombre. */
func couleurHumalis(_ clair: UInt32, _ sombre: UInt32) -> Color {
    func composante(_ valeur: UInt32, _ decalage: UInt32) -> CGFloat { CGFloat((valeur >> decalage) & 255) / 255 }
    #if os(macOS)
    return Color(nsColor: NSColor(name: nil) { apparence in
        let v = apparence.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? sombre : clair
        return NSColor(srgbRed: composante(v, 16), green: composante(v, 8), blue: composante(v, 0), alpha: 1)
    })
    #elseif os(watchOS)
    // La montre est toujours sombre.
    return Color(red: composante(sombre, 16), green: composante(sombre, 8), blue: composante(sombre, 0))
    #else
    return Color(uiColor: UIColor { traits in
        let v = traits.userInterfaceStyle == .dark ? sombre : clair
        return UIColor(red: composante(v, 16), green: composante(v, 8), blue: composante(v, 0), alpha: 1)
    })
    #endif
}

/** Une page : elle défile, garde une largeur lisible et donne son titre à la fenêtre. */
extension EnvironmentValues {
    /** Le pied commun qui n'est pas « colle » : il défile à la fin de chaque page, comme sur un site. */
    @Entry var piedHumalis: AnyView? = nil
    /** Sur iPhone, un en-tête de site trop haut défile avec la page au lieu de cacher l'écran. */
    @Entry var enteteHumalis: AnyView? = nil
    /** La place d'un composant dans la page : ses listes ont ainsi des lignes à elles, même s'il y est deux fois. */
    @Entry var cheminHumalis = ""
}

struct PageHumalis<Contenu: View>: View {
    @Environment(\.piedHumalis) private var pied
    @Environment(\.enteteHumalis) private var enteteDefilante
    let titre: String
    var largeur: CGFloat = 768
    /** Une page avec une liste : seules les lignes visibles sont construites. */
    var paresseuse = false
    /** Une liste système (pour glisser une ligne) ou un formulaire façon Réglages remplacent le défilement. */
    var racine: RacinePageHumalis = .defilement
    /** « en pleine fenetre » : le contenu va jusqu'aux bords. */
    var pleineFenetre = false
    /** La petite fenêtre de la barre des menus : le verre du système, ses espaces et ses boutons, sans le fond du thème. */
    var barre = false
    @ViewBuilder let contenu: () -> Contenu

    private var pageDeLaBarre: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) { contenu() }
                .padding(20)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .scrollBounceBehavior(.basedOnSize)
    }

    private var natif: Bool {
        #if os(iOS)
        return racine != .defilement
        #else
        return racine == .reglages
        #endif
    }

    @ViewBuilder private var pageNative: some View {
        if racine == .reglages {
            Form {
                if let enteteDefilante { enteteDefilante }
                contenu()
                if let pied { pied }
            }
            .formStyle(.grouped)
        } else {
            List {
                if let enteteDefilante { enteteDefilante }
                contenu()
                    #if !os(watchOS) && !os(tvOS)
                    .listRowSeparator(.hidden)
                    #endif
                if let pied { pied }
            }
            .listStyle(.plain)
        }
    }

    var body: some View {
        if barre { pageDeLaBarre } else { page }
    }

    private var page: some View {
        Group {
            if natif {
                pageNative.navigationTitle(titre)
                    #if os(iOS)
                    // Le titre est déjà dans la page : la barre du haut ne le répète pas.
                    .toolbarTitleDisplayMode(.inline)
                    .toolbar { ToolbarItem(placement: .principal) { Color.clear.frame(width: 1, height: 1).accessibilityHidden(true) } }
                    #endif
            } else { pageDefilante }
        }
        .fondDePageHumalis()
    }

    private var pageDefilante: some View {
        ScrollViewReader { lecteur in
            ScrollView {
                VStack(spacing: 0) {
                    if let enteteDefilante { enteteDefilante }
                    Group {
                        if paresseuse {
                            LazyVStack(alignment: .leading, spacing: 12) { contenu() }
                        } else {
                            VStack(alignment: .leading, spacing: 12) { contenu() }
                        }
                    }
                    .padding(pleineFenetre ? 0 : 16)
                    .padding(.bottom, pleineFenetre ? 0 : 32)
                    .frame(maxWidth: pleineFenetre ? .infinity : largeur, alignment: .leading)
                    .frame(maxWidth: .infinity)
                    if let pied { pied }
                }
            }
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: Routeur.commun.ancre) { _, ancre in
                guard let ancre else { return }
                withAnimation { lecteur.scrollTo(ancre, anchor: .top) }
                Routeur.commun.ancre = nil
            }
        }
        .navigationTitle(titre)
        #if os(iOS)
        .toolbarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .principal) { Color.clear.frame(width: 1, height: 1).accessibilityHidden(true) }
            // Le pavé numérique de l'iPhone n'a pas de touche pour se fermer.
            #if !HUMALIS_SANS_FENETRE
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("OK") { UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil) }
            }
            #endif
        }
        #endif
    }
}

extension View {
    /** « couleur fond … » et « couleur texte … » du thème : le fond et l'encre de toutes les pages ; sans eux, ceux du système. */
    @ViewBuilder func fondDePageHumalis() -> some View {
        if let page = Couleurs.page {
            encreDePageHumalis()
                #if !os(tvOS)
                .scrollContentBackground(.hidden)
                #endif
                .background(page.ignoresSafeArea())
        } else {
            encreDePageHumalis()
        }
    }

    @ViewBuilder private func encreDePageHumalis() -> some View {
        if let encre = Couleurs.encre { foregroundStyle(encre) } else { self }
    }
}

extension EnvironmentValues {
    /** Sur iPad et Mac, le menu de l'en-tête passe dans la barre latérale. */
    @Entry var menuLateral = false
    /** L'écart de la pile où l'on est, pour AncreHumalis. */
    @Entry var ecartHumalis: CGFloat = 12
}

extension View {
    /** « avec style "choisi" si … » : le style de chaque cas, choisi selon la condition. */
    @ViewBuilder func siHumalis<Alors: View, Sinon: View>(_ condition: Bool, _ alors: (Self) -> Alors, sinon: (Self) -> Sinon) -> some View {
        if condition { alors(self) } else { sinon(self) }
    }

    /** Nomme un groupe sans donner ce nom à chacun de ses éléments. */
    func identifiantHumalis(_ id: String) -> some View {
        accessibilityElement(children: .contain).accessibilityIdentifier(id)
    }
}

enum RepartitionHumalis { case debut, centree, fin, entre, autour }

/** Une zone « defilement interne », ou un bloc qui en tient une : il prend la place qui reste au lieu de s'étaler. */
struct BorneeHumalis: LayoutValueKey { static let defaultValue = false }

/** Le contenu garde sa hauteur tant qu'elle tient dans la place donnée, sinon dans la hauteur visible de la page. */
private struct HauteurBorneeHumalis: Layout {
    var plafond: CGFloat

    private func taille(_ proposition: ProposedViewSize, _ vues: Subviews) -> CGSize {
        guard let vue = vues.first else { return .zero }
        let place = proposition.height.flatMap { $0.isFinite ? $0 : nil } ?? plafond
        let ideale = vue.sizeThatFits(ProposedViewSize(width: proposition.width, height: nil))
        return CGSize(width: ideale.width, height: Swift.min(ideale.height, place))
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { taille(proposal, subviews) }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size))
    }
}

/**
 * Où en est la personne dans un fil : en bas, il la suit ; remontée, il ne bouge plus. SwiftUI garde bien le bas, mais le perd
 * quand le contenu grandit pendant le rebond de la fin : c'est ici qu'on le rejoint.
 */
@MainActor
private final class SuiviDuFilHumalis {
    struct Place: Equatable { var haut, contenu, vue: CGFloat }

    private var enBas = true
    private var avant: Place?
    /** L'instant où l'on a demandé de rejoindre la fin : d'ici là, la fin du rebond ne compte pas pour un geste. */
    private var demande: Date?
    var remonte: Bool { !enBas }
    func revenir() { enBas = true; demande = Date() }

    func doitRejoindre(_ place: Place) -> Bool {
        let reste = place.contenu - place.vue - place.haut
        defer { avant = place }
        guard place.vue > 0 else { return false }
        if reste <= 1 {
            enBas = true
            demande = nil
            return false
        }
        if let demande, Date().timeIntervalSince(demande) > 0.4 { self.demande = nil }
        if let avant, avant.contenu == place.contenu, avant.vue == place.vue, demande == nil {
            // Vers le haut : la personne relit. Vers le bas, jusqu'à la fin : elle revient, et le fil repart.
            if place.haut < avant.haut { enBas = false } else if place.haut > avant.haut, reste <= 24 { enBas = true }
        }
        if enBas, demande == nil { demande = Date() }
        return enBas
    }
}

/** Un fil nommé : la personne est-elle remontée (« "fil" est remonte ») ; « aller en bas de "fil" » l'y ramène. */
@MainActor @Observable final class FilHumalis {
    fileprivate(set) var remonte = false
    fileprivate(set) var demandes = 0
    func allerEnBas() { demandes += 1 }
}

@MainActor final class FilsHumalis {
    static let communs = FilsHumalis()
    private var fils: [String: FilHumalis] = [:]
    func fil(_ nom: String) -> FilHumalis {
        if let fil = fils[nom] { return fil }
        let neuf = FilHumalis()
        fils[nom] = neuf
        return neuf
    }
}

/**
 * « defilement interne » : le bloc défile seul, au doigt. « depuis le bas » : il s'ouvre sur sa fin et suit ce qui s'ajoute,
 * un dernier message qui grandit compris, tant que la personne n'est pas remontée.
 */
struct ZoneDefilanteHumalis<Contenu: View>: View {
    var depuisLeBas = false
    var suiviPar: FilHumalis? = nil
    @ViewBuilder var contenu: () -> Contenu
    @State private var plafond: CGFloat = 480

    var body: some View {
        HauteurBorneeHumalis(plafond: plafond) {
            if depuisLeBas { DefilementDuFilHumalis(suiviPar: suiviPar, contenu: contenu) } else { ScrollView(.vertical) { contenu() } }
        }
        .background(alignment: .top) {
            Color.clear
                .containerRelativeFrame(.vertical)
                .onGeometryChange(for: CGFloat.self, of: { $0.size.height }) { if $0 > 0 { plafond = $0 } }
                .allowsHitTesting(false)
                .accessibilityHidden(true)
        }
    }
}

/** Le défilement d'un fil, dans une page ordinaire ou dessinée : ouvert sur sa fin, il la suit tant que la personne y est. */
struct DefilementDuFilHumalis<Contenu: View>: View {
    var suiviPar: FilHumalis? = nil
    @ViewBuilder var contenu: () -> Contenu
    @State private var suivi = SuiviDuFilHumalis()

    var body: some View {
        ScrollViewReader { lecteur in
            ScrollView(.vertical) {
                VStack(alignment: .leading, spacing: 0) { contenu() }
                    .id("humalis-fil")
                    .onGeometryChange(for: SuiviDuFilHumalis.Place.self) { g in
                        .init(haut: -g.frame(in: .scrollView).minY, contenu: g.size.height, vue: g.bounds(of: .scrollView)?.height ?? 0)
                    } action: { place in
                        if suivi.doitRejoindre(place) { lecteur.scrollTo("humalis-fil", anchor: .bottom) }
                        if let suiviPar, suiviPar.remonte != suivi.remonte { suiviPar.remonte = suivi.remonte }
                    }
            }
            .defaultScrollAnchor(.bottom)
            .onChange(of: suiviPar?.demandes) {
                suivi.revenir()
                lecteur.scrollTo("humalis-fil", anchor: .bottom)
            }
            .onDisappear { suiviPar?.remonte = false }
        }
    }
}

/**
 * « largeur reglable » : le bord d'un bloc, du côté de son voisin, se glisse à la souris ou au doigt. Les flèches font pareil
 * (20 points, 80 avec Majuscule) ; un double-clic, un double toucher ou la touche Début rend la largeur de départ.
 */
struct BordReglableHumalis: View {
    let couleur: Color
    @Binding var largeur: Double?
    let depart: Double?
    let droite: Bool
    let nom: String
    /** Le conseil que VoiceOver lit après le nom. */
    var aide: String? = nil
    var echelle: CGFloat = 1
    /** Le trait au repos, et son épaisseur : ce que le style en dit (« .humalis-largeur::after »). */
    var repos: Double? = nil
    var epaisseur: CGFloat? = nil
    /** La largeur la plus proche dans les limites du bloc. */
    let tenir: (CGFloat) -> CGFloat
    @State private var auDebut: CGFloat?
    @State private var survol = false
    @FocusState private var focus: Bool

    private func points(_ v: CGFloat) -> Double { Double((tenir(v) / echelle).rounded()) }
    private var force: Double {
        #if os(macOS)
        Swift.max(repos ?? 0, focus ? 0.8 : survol || auDebut != nil ? 0.35 : 0)
        #else
        // Au doigt, rien ne survole : un repère discret reste visible.
        auDebut != nil ? Swift.max(repos ?? 0, 0.6) : repos ?? 0.25
        #endif
    }

    var body: some View {
        #if os(macOS) || os(iOS) || os(visionOS)
        GeometryReader { g in
            Group {
                #if os(macOS)
                Rectangle().fill(couleur).frame(width: Swift.max(epaisseur ?? 2, focus ? 3 : 0)).frame(width: 10, height: g.size.height)
                #else
                Capsule().fill(couleur).frame(width: 4, height: 36).frame(width: 28, height: g.size.height, alignment: droite ? .trailing : .leading)
                #endif
            }
            .opacity(force)
            .contentShape(Rectangle())
            #if os(macOS)
            .onHover { dessus in survol = dessus; if dessus { NSCursor.resizeLeftRight.push() } else { NSCursor.pop() } }
            #endif
            .onTapGesture(count: 2) { largeur = depart }
            .highPriorityGesture(DragGesture(minimumDistance: 2, coordinateSpace: .global)
                .onChanged { t in
                    let debut = auDebut ?? g.size.width
                    auDebut = debut
                    largeur = points(debut + (droite ? 1 : -1) * t.translation.width)
                }
                // Un voisin a pu arrêter le bord avant : la largeur gardée est celle qui se voit.
                .onEnded { _ in auDebut = nil; largeur = points(g.size.width) })
            .focusable()
            .focusEffectDisabled()
            .focused($focus)
            .onKeyPress(keys: [.leftArrow, .rightArrow, .home]) { touche in
                guard touche.key != .home else { largeur = depart; return .handled }
                let sens: CGFloat = (touche.key == .rightArrow) == droite ? 1 : -1
                largeur = points(g.size.width + sens * (touche.modifiers.contains(.shift) ? 80 : 20) * echelle)
                return .handled
            }
            .accessibilityElement()
            .accessibilityLabel(Text(verbatim: nom))
            .accessibilityHint(Text(verbatim: aide ?? ""))
            .accessibilityValue(Text(verbatim: "\(Int((g.size.width / echelle).rounded()))"))
            .accessibilityAdjustableAction { sens in largeur = points(g.size.width + (sens == .increment ? 20 : -20) * echelle) }
            .frame(width: g.size.width, height: g.size.height, alignment: droite ? .trailing : .leading)
        }
        #else
        EmptyView()
        #endif
    }
}

/** Ce que la ligne dit au bord d'un bloc réglable : le côté de son voisin (0 : aucun, pas de bord) et ses limites. */
@MainActor @Observable final class ReglageHumalis {
    struct Mesure: Sendable { var cote = 0; var limites: ClosedRange<CGFloat> = 0...CGFloat.greatestFiniteMagnitude }
    /** Change avec une mesure : réveille le bloc. */
    private var tour = 0
    /**
     * Une mesure par largeur de ligne : le système place aussi la ligne à d'autres largeurs, pour connaître la plus petite fenêtre, et
     * ces essais ne disent rien du bord qui se voit. La mise en page n'est pas tenue au fil principal : elles passent par un verrou.
     */
    @ObservationIgnored private nonisolated let mesures = OSAllocatedUnfairLock(initialState: [Int: Mesure]())
    /** Pour la ligne telle qu'elle est affichée. */
    func dans(_ ligne: CGFloat) -> Mesure {
        _ = tour
        return mesures.withLock { $0[Int(ligne.rounded())] } ?? Mesure()
    }
    nonisolated func placer(_ ligne: CGFloat, _ cote: Int, _ limites: ClosedRange<CGFloat>) {
        guard ligne.isFinite else { return }
        let change = mesures.withLock { m in
            let cle = Int(ligne.rounded()), autre = m[cle]?.cote != cote
            // Une fenêtre qu'on agrandit passe par cent largeurs : seules les dernières servent.
            if autre, m.count > 60 { m.removeAll() }
            m[cle] = Mesure(cote: cote, limites: limites)
            return autre
        }
        // La mise en page est en cours : le bord change après elle.
        if change { Task { @MainActor in self.tour &+= 1 } }
    }
}

private struct CleDeLigneHumalis: EnvironmentKey { static let defaultValue: CGFloat = 0 }
extension EnvironmentValues {
    /** La largeur affichée de la ligne qui entoure un bloc réglable. */
    fileprivate var ligneHumalis: CGFloat { get { self[CleDeLigneHumalis.self] } set { self[CleDeLigneHumalis.self] = newValue } }
}
/** Une ligne qui a un bord réglable : ses blocs savent à quelle largeur elle est affichée. */
struct LigneReglableHumalis: ViewModifier {
    @State private var largeur: CGFloat = 0
    func body(content: Content) -> some View {
        content.environment(\.ligneHumalis, largeur).onGeometryChange(for: CGFloat.self) { $0.size.width } action: { largeur = $0 }
    }
}

/** Le bloc réglable d'une ligne, et ses mesures : la largeur choisie, celle de son style, ses limites. */
struct MesuresReglablesHumalis {
    let reglage: ReglageHumalis
    let largeur: CGFloat?
    let naturelle: CGFloat?
    let minimum: CGFloat
    let maximum: CGFloat
}
struct CleReglableHumalis: LayoutValueKey { static let defaultValue: MesuresReglablesHumalis? = nil }
/** « min-width » d'un bloc à côté d'un bloc réglable. */
struct MinimumHumalis: LayoutValueKey { static let defaultValue: CGFloat = 120 }

/** « bloc avec largeur reglable dans l », dans une ligne : elle le place à la largeur choisie, et son voisin prend la place qui reste. */
struct BlocReglableHumalis<Contenu: View>: View {
    @Binding var largeur: Double?
    let depart: Double?
    var naturelle: CGFloat? = nil
    var minimum: CGFloat = 120
    var maximum: CGFloat = .greatestFiniteMagnitude
    let nom: String
    var aide: String? = nil
    var repos: Double? = nil
    @ViewBuilder let contenu: () -> Contenu
    @State private var reglage = ReglageHumalis()
    @Environment(\.ligneHumalis) private var ligne

    var body: some View {
        let mesure = reglage.dans(ligne)
        contenu()
            .overlay {
                if mesure.cote != 0 {
                    BordReglableHumalis(couleur: .primary, largeur: $largeur, depart: depart, droite: mesure.cote > 0, nom: nom, aide: aide, repos: repos) { v in
                        let limites = reglage.dans(ligne).limites
                        return Swift.max(limites.lowerBound, Swift.min(limites.upperBound, v))
                    }
                }
            }
            .layoutValue(key: CleReglableHumalis.self, value: MesuresReglablesHumalis(reglage: reglage, largeur: largeur.flatMap { $0 > 0 && $0.isFinite ? CGFloat($0) : nil }, naturelle: naturelle, minimum: minimum, maximum: maximum))
            .layoutValue(key: MinimumHumalis.self, value: minimum)
    }
}

/** Une ligne d'éléments qui passe à la ligne quand la place manque. */
struct LigneHumalis: Layout {
    var espacement: CGFloat = 12
    var alignement: VerticalAlignment = .center
    var repartition: RepartitionHumalis = .debut

    private struct Rangee {
        var indices: [Int] = []
        var largeur: CGFloat = 0
        var hauteur: CGFloat = 0
    }

    private func rangees(_ largeurMax: CGFloat, _ tailles: [CGSize]) -> [Rangee] {
        var liste: [Rangee] = []
        var courante = Rangee()
        for (i, taille) in tailles.enumerated() {
            let ajout = (courante.indices.isEmpty ? 0 : espacement) + taille.width
            if !courante.indices.isEmpty && courante.largeur + ajout > largeurMax {
                liste.append(courante)
                courante = Rangee(indices: [i], largeur: taille.width, hauteur: taille.height)
            } else {
                courante.indices.append(i)
                courante.largeur += ajout
                courante.hauteur = Swift.max(courante.hauteur, taille.height)
            }
        }
        if !courante.indices.isEmpty { liste.append(courante) }
        return liste
    }

    /**
     * « largeur reglable » : chaque bloc réglable à la largeur choisie, et un voisin sur toute la place qui reste. nil : pas de tel
     * bloc, ou pas la place pour le minimum de chacun ; la ligne se place alors comme d'habitude, sans bord. « poser » : la vraie place ;
     * SwiftUI mesure aussi la ligne à d'autres largeurs, et le bord ne suit pas ces essais.
     */
    private func reglees(_ largeur: CGFloat, _ hauteur: CGFloat, _ vues: Subviews, poser: Bool) -> [CGSize]? {
        let blocs = vues.indices.filter { vues[$0][CleReglableHumalis.self] != nil }
        guard let premier = blocs.first else { return nil }
        let place = largeur - espacement * CGFloat(vues.count - 1)
        var largeurs = vues.map { $0[MinimumHumalis.self] }
        guard vues.count > 1, place.isFinite, largeurs.reduce(0, +) <= place else {
            if poser { for i in blocs { vues[i][CleReglableHumalis.self]?.reglage.placer(largeur, 0, 0...0) } }
            return nil
        }
        // Le voisin qui s'étire : après le premier bloc réglable, ou avant lui.
        let voisin = (Array(vues.indices[(premier + 1)...]) + vues.indices[..<premier].reversed()).first { !blocs.contains($0) } ?? (premier + 1 < vues.count ? premier + 1 : premier - 1)
        for i in vues.indices where !blocs.contains(i) && i != voisin { largeurs[i] = vues[i].sizeThatFits(.unspecified).width }
        for i in blocs {
            guard let m = vues[i][CleReglableHumalis.self] else { continue }
            // Ce que les autres prennent, ou leur minimum : le bord s'arrête là.
            let autres = largeurs.enumerated().reduce(CGFloat(0)) { $1.offset == i ? $0 : $0 + $1.element }
            let maximum = Swift.max(m.minimum, Swift.min(m.maximum, place - autres))
            if poser { m.reglage.placer(largeur, i == vues.count - 1 ? -1 : 1, m.minimum...maximum) }
            if i != voisin { largeurs[i] = Swift.min(maximum, Swift.max(m.minimum, m.largeur ?? m.naturelle ?? vues[i].sizeThatFits(.unspecified).width)) }
        }
        largeurs[voisin] = Swift.max(largeurs[voisin], place - largeurs.enumerated().reduce(CGFloat(0)) { $1.offset == voisin ? $0 : $0 + $1.element })
        return vues.indices.map { i in
            let taille = vues[i].sizeThatFits(ProposedViewSize(width: largeurs[i], height: vues[i][BorneeHumalis.self] && hauteur.isFinite ? hauteur : nil))
            return CGSize(width: largeurs[i], height: taille.height)
        }
    }

    private func tailles(_ proposition: ProposedViewSize, _ vues: Subviews, poser: Bool = false) -> [CGSize] {
        let largeur = proposition.width ?? .infinity
        let hauteur = proposition.height ?? .infinity
        if let reglees = reglees(largeur, hauteur, vues, poser: poser) { return reglees }
        return vues.map { vue in
            let ideale = vue.sizeThatFits(.unspecified)
            let taille = ideale.width > largeur ? vue.sizeThatFits(ProposedViewSize(width: largeur, height: nil)) : ideale
            // Une zone « defilement interne », ou le bloc qui la tient, s'arrête à la hauteur de la ligne.
            guard taille.height > hauteur, vue[BorneeHumalis.self] else { return taille }
            return vue.sizeThatFits(ProposedViewSize(width: taille.width, height: hauteur))
        }
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let mesures = tailles(proposal, subviews)
        let lignes = rangees(proposal.width ?? .infinity, mesures)
        let hauteur = lignes.map(\.hauteur).reduce(0, +) + espacement * CGFloat(Swift.max(0, lignes.count - 1))
        let largeurContenu = lignes.map(\.largeur).max() ?? 0
        return CGSize(width: repartition == .debut ? largeurContenu : (proposal.width ?? largeurContenu), height: hauteur)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let mesures = tailles(ProposedViewSize(width: bounds.width, height: proposal.height), subviews, poser: true)
        var y = bounds.minY
        for rangee in rangees(bounds.width, mesures) {
            let libre = Swift.max(0, bounds.width - rangee.largeur)
            let nombre = CGFloat(rangee.indices.count)
            var x = bounds.minX
            var ecart = espacement
            switch repartition {
            case .debut: break
            case .centree: x += libre / 2
            case .fin: x += libre
            case .entre: if nombre > 1 { ecart += libre / (nombre - 1) }
            case .autour:
                x += libre / (nombre * 2)
                ecart += libre / nombre
            }
            for i in rangee.indices {
                let taille = mesures[i]
                let decalage: CGFloat
                switch alignement {
                case .top: decalage = 0
                case .bottom: decalage = rangee.hauteur - taille.height
                default: decalage = (rangee.hauteur - taille.height) / 2
                }
                subviews[i].place(at: CGPoint(x: x, y: y + decalage), proposal: ProposedViewSize(taille))
                x += taille.width + ecart
            }
            y += rangee.hauteur + espacement
        }
    }
}

/**
 * Toujours là, jamais vue : elle porte les chargements d'un composant qui n'a rien à montrer. SwiftUI n'affiche pas un groupe
 * vide, et sa tâche ne partirait pas. Sa taille négative rend à la pile l'écart qu'elle y ajoute.
 */
struct AncreHumalis: View {
    @Environment(\.ecartHumalis) private var ecart
    private struct Rien: Layout {
        let ecart: CGFloat
        func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { CGSize(width: -ecart, height: -ecart) }
        func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {}
    }
    var body: some View { Rien(ecart: ecart) {}.accessibilityHidden(true) }
}

/** Une grille : une seule colonne sur un écran étroit. */
struct GrilleHumalis<Contenu: View>: View {
    var colonnes: Int = 3
    var espacement: CGFloat = 16
    @ViewBuilder let contenu: () -> Contenu
    #if os(iOS)
    @Environment(\.horizontalSizeClass) private var classe
    private var nombre: Int { classe == .compact ? 1 : colonnes }
    #else
    private var nombre: Int { colonnes }
    #endif

    var body: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: espacement, alignment: .topLeading), count: Swift.max(1, nombre)), alignment: .leading, spacing: espacement) {
            contenu()
        }
    }
}

/** La barre d'un groupe d'onglets : VoiceOver y dit « onglet », et sa place parmi les autres. */
struct OngletsLusHumalis: ViewModifier {
    func body(content: Content) -> some View { content.accessibilityElement(children: .contain).accessibilityAddTraits(.isTabBar) }
}

/** Un repère de navigation (<nav>, <header>, <footer>, <section>) exposé au rotor « Repères » de VoiceOver. */
enum GenreRegionHumalis: String {
    case menu, entete, pied, section
    var nom: String {
        switch self {
        case .menu: return "Navigation"
        case .entete: return "En-tête"
        case .pied: return "Pied de page"
        case .section: return "Section"
        }
    }
}

struct RegionHumalis: ViewModifier {
    let genre: GenreRegionHumalis
    @Namespace private var repere
    func body(content: Content) -> some View {
        content
            .accessibilityElement(children: .contain)
            .accessibilityLabel(Text(verbatim: genre.nom))
            .accessibilityRotorEntry(id: "region", in: repere)
            .accessibilityRotor(.landmarks) {
                AccessibilityRotorEntry(Text(verbatim: genre.nom), id: "region", in: repere)
            }
    }
}
`;
