/** Les éléments XML en Swift et leur lecture avec Foundation. */
export const XML_SWIFT = String.raw`// Produit par Humalis : les éléments XML, leur lecture et leur écriture.
import Foundation
import Observation

/** Un élément XML garde les morceaux de texte entre ses enfants. */
final class ElementXmlHumalis: Codable, Hashable, AffichableHumalis, Observable, @unchecked Sendable {
    fileprivate enum Contenu {
        case texte(String)
        case enfant(ElementXmlHumalis)
    }

    let nom: String
    fileprivate let attributs: [String: String]
    private let observation = ObservationRegistrar()
    private var morceaux: [Contenu] = []
    fileprivate var contenu: [Contenu] {
        observation.access(self, keyPath: \.contenu)
        return morceaux
    }
    fileprivate weak var parent: ElementXmlHumalis?

    fileprivate init(_ nom: String, _ attributs: [String: String]) {
        self.nom = nom
        self.attributs = attributs
    }

    convenience init() { self.init("", [:]) }

    init(from decoder: Decoder) throws {
        let element = try XmlHumalis.lire(decoder.singleValueContainer().decode(String.self), 0)
        nom = element.nom
        attributs = element.attributs
        morceaux = element.morceaux
        for enfant in XmlHumalis.enfants(self, 0) { enfant.parent = self }
    }

    func encode(to encoder: Encoder) throws {
        var boite = encoder.singleValueContainer()
        try boite.encode(XmlHumalis.ecrire(self, 0))
    }

    static func == (gauche: ElementXmlHumalis, droite: ElementXmlHumalis) -> Bool { gauche === droite }
    func hash(into hasher: inout Hasher) { hasher.combine(ObjectIdentifier(self)) }
    var enTexteHumalis: String { XmlHumalis.texte(self, 0) }

    fileprivate func ajouter(_ enfant: ElementXmlHumalis, notifier: Bool = false) {
        enfant.parent = self
        if notifier {
            observation.withMutation(of: self, keyPath: \.contenu) { morceaux.append(.enfant(enfant)) }
        } else {
            morceaux.append(.enfant(enfant))
        }
    }

    fileprivate func ajouterTexte(_ texte: String) {
        morceaux.append(.texte(texte))
    }

    fileprivate func copie() -> ElementXmlHumalis {
        let resultat = ElementXmlHumalis(nom, attributs)
        for morceau in contenu {
            switch morceau {
            case .texte(let texte): resultat.ajouterTexte(texte)
            case .enfant(let enfant): resultat.ajouter(enfant.copie())
            }
        }
        return resultat
    }
}

private final class LectureXmlHumalis: NSObject, XMLParserDelegate {
    var racine: ElementXmlHumalis?
    var pile: [ElementXmlHumalis] = []
    var refus: String?

    func parser(_ parser: XMLParser, didStartElement nom: String, namespaceURI: String?, qualifiedName: String?,
                attributes attributs: [String: String]) {
        guard pile.count < XmlHumalis.profondeurMaximale else {
            refus = "la profondeur du XML dépasse 256 éléments"
            parser.abortParsing()
            return
        }
        let element = ElementXmlHumalis(nom, attributs)
        if let parent = pile.last {
            parent.ajouter(element)
        } else if racine == nil {
            racine = element
        } else {
            refus = "le XML contient plusieurs éléments à la racine"
            parser.abortParsing()
            return
        }
        pile.append(element)
    }

    func parser(_ parser: XMLParser, didEndElement: String, namespaceURI: String?, qualifiedName: String?) {
        _ = pile.popLast()
    }

    func parser(_ parser: XMLParser, foundCharacters texte: String) {
        pile.last?.ajouterTexte(texte)
    }

    func parser(_ parser: XMLParser, foundIgnorableWhitespace texte: String) {
        self.parser(parser, foundCharacters: texte)
    }

    func parser(_ parser: XMLParser, foundCDATA donnees: Data) {
        guard let texte = String(data: donnees, encoding: .utf8) else {
            refus = "une section CDATA est illisible"
            parser.abortParsing()
            return
        }
        self.parser(parser, foundCharacters: texte)
    }
}

enum XmlHumalis {
    fileprivate static let profondeurMaximale = 256
    private static let encodage = try! NSRegularExpression(pattern: #"^(\uFEFF?<\?xml[\t\r\n ][^?]*?[\t\r\n ]encoding[\t\r\n ]*=[\t\r\n ]*)(["'])([A-Za-z][A-Za-z0-9._-]*)\2"#)
    private static let debutNom = ":A-Z_a-z\u{00C0}-\u{00D6}\u{00D8}-\u{00F6}\u{00F8}-\u{02FF}\u{0370}-\u{037D}\u{037F}-\u{1FFF}\u{200C}-\u{200D}\u{2070}-\u{218F}\u{2C00}-\u{2FEF}\u{3001}-\u{D7FF}\u{F900}-\u{FDCF}\u{FDF0}-\u{FFFD}\u{10000}-\u{EFFFF}"
    private static let nomValide = try! NSRegularExpression(pattern: "\\A[\(debutNom)][\(debutNom).0-9\u{00B7}\u{0300}-\u{036F}\u{203F}-\u{2040}-]*\\z")

    private static func erreur(_ ligne: Int, _ raison: String) -> ErreurHumalis {
        .refus("ligne \(ligne) : \(raison).")
    }

    static func exiger(_ element: ElementXmlHumalis?, _ ligne: Int) throws -> ElementXmlHumalis {
        guard let element else { throw erreur(ligne, "un élément XML est attendu") }
        return element
    }

    private static func verifierTexte(_ texte: String, _ ligne: Int) throws {
        for caractere in texte.unicodeScalars {
            switch caractere.value {
            case 9, 10, 13, 0x20...0xD7FF, 0xE000...0xFFFD, 0x10000...0x10FFFF: break
            default: throw erreur(ligne, "un caractère est interdit en XML")
            }
        }
    }

    private static func verifierNom(_ nom: String, _ ligne: Int) throws {
        if nomValide.firstMatch(in: nom, range: NSRange(nom.startIndex..., in: nom)) == nil {
            throw erreur(ligne, "nom XML invalide « \(nom) »")
        }
    }

    private static func verifierSansDoctype(_ texte: String, _ ligne: Int) throws {
        var i = texte.startIndex
        while i < texte.endIndex {
            guard let debut = texte[i...].firstIndex(of: "<") else { return }
            let suite = texte[debut...]
            if suite.hasPrefix("<!--") {
                let depart = texte.index(debut, offsetBy: 4)
                guard let fin = texte.range(of: "-->", range: depart..<texte.endIndex) else { return }
                i = fin.upperBound
            } else if suite.hasPrefix("<![CDATA[") {
                let depart = texte.index(debut, offsetBy: 9)
                guard let fin = texte.range(of: "]]>", range: depart..<texte.endIndex) else { return }
                i = fin.upperBound
            } else if suite.hasPrefix("<?") {
                let depart = texte.index(debut, offsetBy: 2)
                guard let fin = texte.range(of: "?>", range: depart..<texte.endIndex) else { return }
                i = fin.upperBound
            } else if suite.hasPrefix("<!DOCTYPE") {
                throw erreur(ligne, "DOCTYPE est interdit en XML")
            } else {
                var j = texte.index(after: debut)
                var guillemet: Character? = nil
                while j < texte.endIndex {
                    let c = texte[j]
                    if let g = guillemet {
                        if c == g { guillemet = nil }
                    } else if c == "\"" || c == "'" {
                        guillemet = c
                    } else if c == ">" {
                        j = texte.index(after: j)
                        break
                    }
                    j = texte.index(after: j)
                }
                i = j
            }
        }
    }

    static func lire(_ texte: String, _ ligne: Int) throws -> ElementXmlHumalis {
        try verifierTexte(texte, ligne)
        try verifierSansDoctype(texte, ligne)
        let plage = NSRange(texte.startIndex..., in: texte)
        // Le texte Humalis est déjà décodé. La déclaration ne doit pas recoder ses octets UTF-8.
        let utf8 = encodage.stringByReplacingMatches(in: texte, range: plage, withTemplate: "$1$2UTF-8$2")
        let parser = XMLParser(data: Data(utf8.utf8))
        parser.shouldProcessNamespaces = false
        parser.shouldResolveExternalEntities = false
        parser.externalEntityResolvingPolicy = .never
        let lecture = LectureXmlHumalis()
        parser.delegate = lecture
        guard parser.parse(), parser.parserError == nil, let racine = lecture.racine, lecture.pile.isEmpty else {
            throw erreur(ligne, lecture.refus ?? "le texte ne forme pas un document XML valide")
        }
        return racine
    }

    static func creer(_ nom: String, _ texte: String?, _ paires: [[String]], _ ligne: Int) throws -> ElementXmlHumalis {
        try verifierNom(nom, ligne)
        var attributs: [String: String] = [:]
        for paire in paires {
            guard paire.count == 2 else { throw erreur(ligne, "un attribut XML attend un nom et un texte") }
            let cle = paire[0], valeur = paire[1]
            try verifierNom(cle, ligne)
            try verifierTexte(valeur, ligne)
            guard attributs.updateValue(valeur, forKey: cle) == nil else {
                throw erreur(ligne, "attribut XML répété « \(cle) »")
            }
        }
        let resultat = ElementXmlHumalis(nom, attributs)
        if let texte {
            try verifierTexte(texte, ligne)
            resultat.ajouterTexte(texte)
        }
        return resultat
    }

    static func nom(_ element: ElementXmlHumalis, _ ligne: Int) -> String { element.nom }

    static func enfants(_ element: ElementXmlHumalis, _ ligne: Int) -> [ElementXmlHumalis] {
        element.contenu.compactMap { morceau in
            if case .enfant(let enfant) = morceau { return enfant }
            return nil
        }
    }

    static func enfantsNom(_ nom: String, _ element: ElementXmlHumalis, _ ligne: Int) -> [ElementXmlHumalis] {
        enfants(element, ligne).filter { $0.nom.utf8.elementsEqual(nom.utf8) }
    }

    static func premierEnfant(_ nom: String, _ element: ElementXmlHumalis, _ ligne: Int) -> ElementXmlHumalis? {
        enfants(element, ligne).first { $0.nom.utf8.elementsEqual(nom.utf8) }
    }

    static func attribut(_ nom: String, _ element: ElementXmlHumalis, _ ligne: Int) -> String? { element.attributs[nom] }
    static func aAttribut(_ element: ElementXmlHumalis, _ nom: String, _ ligne: Int) -> Bool { attribut(nom, element, ligne) != nil }

    static func texte(_ element: ElementXmlHumalis, _ ligne: Int) -> String {
        var resultat = ""
        func lire(_ element: ElementXmlHumalis) {
            for morceau in element.contenu {
                switch morceau {
                case .texte(let texte): resultat += texte
                case .enfant(let enfant): lire(enfant)
                }
            }
        }
        lire(element)
        return resultat
    }

    static func ajouter(_ enfant: ElementXmlHumalis, _ parent: ElementXmlHumalis, _ ligne: Int) throws {
        var profondeur = 1
        var ancetre: ElementXmlHumalis? = parent
        while let courant = ancetre {
            guard courant !== enfant else { throw erreur(ligne, "ajouter cet élément XML créerait une boucle") }
            profondeur += 1
            ancetre = courant.parent
        }
        func verifier(_ courant: ElementXmlHumalis, _ niveau: Int) throws {
            guard niveau <= profondeurMaximale else { throw erreur(ligne, "la profondeur du XML dépasse 256 éléments") }
            for descendant in enfants(courant, ligne) { try verifier(descendant, niveau + 1) }
        }
        try verifier(enfant, profondeur)
        parent.ajouter(enfant.copie(), notifier: true)
    }

    private static func echapper(_ texte: String, attribut: Bool) -> String {
        var resultat = ""
        for caractere in texte.unicodeScalars {
            switch caractere {
            case "&": resultat += "&amp;"
            case "<": resultat += "&lt;"
            case ">": resultat += "&gt;"
            case "\"" where attribut: resultat += "&quot;"
            case "\t" where attribut: resultat += "&#9;"
            case "\n" where attribut: resultat += "&#10;"
            case "\r": resultat += "&#13;"
            default: resultat.unicodeScalars.append(caractere)
            }
        }
        return resultat
    }

    static func ecrire(_ element: ElementXmlHumalis, _ ligne: Int) throws -> String {
        var resultat = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"
        func ecrireElement(_ element: ElementXmlHumalis) throws {
            try verifierNom(element.nom, ligne)
            resultat += "<\(element.nom)"
            for cle in element.attributs.keys.sorted() {
                resultat += " \(cle)=\"\(echapper(element.attributs[cle]!, attribut: true))\""
            }
            if element.contenu.isEmpty {
                resultat += "/>"
                return
            }
            resultat += ">"
            for morceau in element.contenu {
                switch morceau {
                case .texte(let texte): resultat += echapper(texte, attribut: false)
                case .enfant(let enfant): try ecrireElement(enfant)
                }
            }
            resultat += "</\(element.nom)>"
        }
        try ecrireElement(element)
        return resultat
    }
}
`;
