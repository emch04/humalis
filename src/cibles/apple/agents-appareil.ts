/**
 * Les agents de l'appareil pour Apple (Zone 4, étape IA6, P14) : la boucle de src/cibles/moteur/agents-appareil.ts,
 * portée en Swift, avec les mêmes bornes, les mêmes refus et les mêmes messages.
 * - `AgentsAppareil.swift` : la boucle, les garde-fous, le journal et la mémoire sur l'appareil ;
 * - un bloc ajouté à `IaAppareil.swift` : une conversation par moteur (Foundation Models en génération guidée,
 *   llama.cpp avec la grammaire GBNF de la décision, repli sur le serveur).
 */
import type { AgentAppareilRI, Application } from '../../ri/types.js';
import { schemaEnGbnf } from '../commun/ia-appareil.js';
import { emploieModeleGguf } from '../commun/ia-natif.js';
import { BORNES_AGENT } from '../moteur/agents-appareil.js';
import { chaineSwift } from './noms.js';

export function utiliseAgentsAppareilApple(application: Application): boolean {
  return Boolean(application.agentsAppareil?.length);
}

type Schema = Record<string, unknown> & { properties?: Record<string, Schema>; anyOf?: Schema[]; enum?: string[]; type?: string };

function argumentsDe(agent: AgentAppareilRI, outil: string): Schema {
  return ((agent.decision as { anyOf: Schema[] }).anyOf.find((b) => b.properties?.outil?.enum?.[0] === outil)!.properties!.arguments) as Schema;
}

function reglageSwift(agent: AgentAppareilRI): string {
  const outils = agent.outils.map((o) => `${chaineSwift(o.nom)}: ReglageOutilAgent(rend: ${o.rend}, argumentsJson: ${chaineSwift(JSON.stringify(argumentsDe(agent, o.nom)))})`);
  return `        ${chaineSwift(agent.nom)}: ReglageAgentAppareil(
            ia: ${chaineSwift(agent.ia)},
            systeme: ${chaineSwift(agent.systeme)},
            decisionJson: ${chaineSwift(JSON.stringify(agent.decision))},
            grammaire: ${chaineSwift(schemaEnGbnf(agent.decision))},
            outils: ${outils.length ? `[${outils.join(', ')}]` : '[:]'},
            maxEtapes: ${agent.maxEtapes},
            memoire: ${agent.memoire}
        )`;
}

/** `session` : l'application a un compte (Serveur.swift et sa Session) ; sinon, la mémoire est celle de l'appareil. */
export function agentsAppareilSwift(application: Application, session = true): string {
  const B = BORNES_AGENT;
  const reglages = (application.agentsAppareil ?? []).map(reglageSwift).join(',\n');
  return `// Produit par Humalis : agents sur l'appareil (P14). La même boucle existe en JavaScript et en Kotlin.
import Foundation
import CryptoKit
${session ? 'import Observation\n' : ''}
/// Un message de la conversation d'un agent (« user » ou « assistant »).
struct MessageAgent: Codable, Sendable {
    let role: String
    let contenu: String
}

/// Une conversation avec l'IA d'un agent : chaque tour rend la décision brute, montrée au fil de l'eau.
@MainActor protocol ConversationAgentHumalis: AnyObject {
    func tour(_ entree: String, surBrut: @escaping @MainActor (String) -> Void) async throws -> String
    func fermer()
}

/// Ouvre les conversations d'un agent (le moteur de l'appareil, ou un faux moteur dans les essais).
@MainActor protocol MoteurAgentHumalis {
    func ouvrir(systeme: String, historique: [MessageAgent], decisionJson: String, grammaire: String, nomAgent: String) async throws -> ConversationAgentHumalis
}

/// Un outil de la page : il reçoit les arguments déjà vérifiés et rend sa valeur en JSON (nil : une action faite).
typealias OutilAgentHumalis = @MainActor ([String: Any]) async throws -> String?

struct ReglageOutilAgent: Sendable {
    let rend: Bool
    let argumentsJson: String
}

struct ReglageAgentAppareil: Sendable {
    let ia: String
    let systeme: String
    let decisionJson: String
    let grammaire: String
    let outils: [String: ReglageOutilAgent]
    let maxEtapes: Int
    let memoire: Bool
}

struct ResultatAgent: Sendable {
    let ok: Bool
    let reponse: String?
    let erreur: String?
    let etapes: Int
}

/// Ce que veut dire une décision : une réponse, un appel vérifié, un refus (dit au modèle), ou une erreur (fin).
enum DecisionAgent {
    case reponse(String)
    case appel(String, [String: Any])
    case refus(String?, String)
    case erreur(String)
}

/// Le moteur réel : la conversation part à l'IA de l'appareil nommée par l'agent (IaAppareil.swift).
@MainActor struct MoteurIaAgent: MoteurAgentHumalis {
    let ia: String
    func ouvrir(systeme: String, historique: [MessageAgent], decisionJson: String, grammaire: String, nomAgent: String) async throws -> ConversationAgentHumalis {
        try await IaAppareil.commun.ouvrirConversationAgent(ia, systeme: systeme, historique: historique, decisionJson: decisionJson, grammaire: grammaire, nomAgent: nomAgent)
    }
}

@MainActor final class AgentsAppareil {
    static let commun = AgentsAppareil()

    static let decisionMax = ${B.decision}
    static let reponseMax = ${B.reponse}
    static let resultatMax = ${B.resultat}
    static let journalMax = ${B.journal}
    static let journalChamp = ${B.journalChamp}
    static let memoireMessages = ${B.memoireMessages}
    static let memoireCaracteres = ${B.memoireCaracteres}
    static let memoireMessage = ${B.memoireMessage}

    let agents: [String: ReglageAgentAppareil] = ${reglages ? `[\n${reglages}\n    ]` : '[:]'}

    /// Pour les essais : un dossier à part (sinon Application Support/HumalisAgents).
    var dossierEssai: URL?

    // ─── Stockage sur l'appareil (mémoire et journal) : jamais envoyé ────────
    private func dossier() -> URL? {
        if let dossierEssai { return dossierEssai }
        guard let base = try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true) else { return nil }
        var d = base.appendingPathComponent("HumalisAgents", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        var valeurs = URLResourceValues()
        valeurs.isExcludedFromBackup = true
        try? d.setResourceValues(valeurs)
        return d
    }

    private func fichier(_ nom: String) -> URL? {
        dossier()?.appendingPathComponent(nom)
    }

    /// Le journal local des étapes (outil, arguments, résultat ou refus), borné.
    func journal() -> [[String: String]] {
        guard let url = fichier("journal.json"), let data = try? Data(contentsOf: url),
              let lu = try? JSONDecoder().decode([[String: String]].self, from: data) else { return [] }
        return lu
    }

    private func noter(_ entree: [String: String]) {
        var j = journal()
        var e = entree
        e["date"] = ISO8601DateFormatter().string(from: Date())
        j.append(e)
        if j.count > Self.journalMax { j.removeFirst(j.count - Self.journalMax) }
        if let url = fichier("journal.json"), let data = try? JSONEncoder().encode(j) { try? data.write(to: url, options: .atomic) }
    }

    private static func court(_ t: String) -> String {
        t.count > journalChamp ? String(t.prefix(journalChamp)) + "…" : t
    }

    /// Oublie la mémoire et le journal des agents (déconnexion, autre compte).
    func oublier() {
        guard let d = dossier(), let noms = try? FileManager.default.contentsOfDirectory(atPath: d.path) else { return }
        for nom in noms where nom.hasSuffix(".json") { try? FileManager.default.removeItem(at: d.appendingPathComponent(nom)) }
    }

${session ? `    private var suitLeCompte = false
    /// La mémoire et le journal appartiennent au compte qui les a écrits : dès qu'un autre compte est là, ou plus personne,
    /// ils sont oubliés. L'empreinte de ce compte est gardée à côté d'eux : l'application relancée s'en souvient, même si
    /// aucun agent n'a parlé depuis. Appelé au lancement de l'application, et avant chaque échange.
    func suivreLeCompte() {
        verifierLeProprietaire()
        guard !suitLeCompte else { return }
        suitLeCompte = true
        observerLeCompte()
    }
    /// Déconnexion ou autre compte : la mémoire et le journal des agents s'en vont.
    private func observerLeCompte() {
        withObservationTracking({ _ = Session.commun.compteGarde }, onChange: {
            Task { @MainActor in
                AgentsAppareil.commun.verifierLeProprietaire()
                AgentsAppareil.commun.observerLeCompte()
            }
        })
    }
    private func verifierLeProprietaire() {
        guard let marque = fichier("compte") else { return }
        let garde = (try? String(contentsOf: marque, encoding: .utf8)) ?? ""
        let actuel = Session.commun.compteGarde.map { SHA256.hash(data: Data("humalis-agents\\u{0}\\($0)".utf8)).map { String(format: "%02x", $0) }.joined() } ?? ""
        if garde == actuel { return }
        if !garde.isEmpty { oublier() }
        if actuel.isEmpty { try? FileManager.default.removeItem(at: marque) } else { try? actuel.write(to: marque, atomically: true, encoding: .utf8) }
    }
    private var compteActuel: String { Session.commun.compteGarde ?? "appareil" }
` : `    private func suivreLeCompte() {}
    private var compteActuel: String { "appareil" }
`}
    private func fichierMemoire(_ agent: String, _ compte: String) -> URL? {
        let cle = SHA256.hash(data: Data("\\(agent)\\u{0}\\(compte)".utf8)).map { String(format: "%02x", $0) }.joined()
        return fichier("memoire-\\(cle.prefix(24)).json")
    }

    private func lireMemoire(_ agent: String, _ compte: String) -> [MessageAgent] {
        guard let url = fichierMemoire(agent, compte), let data = try? Data(contentsOf: url),
              let lu = try? JSONDecoder().decode([MessageAgent].self, from: data) else { return [] }
        return lu.filter { $0.role == "user" || $0.role == "assistant" }
    }

    private func memoriser(_ agent: String, _ compte: String, question: String, reponse: String) {
        var m = lireMemoire(agent, compte)
        m.append(MessageAgent(role: "user", contenu: String(question.prefix(Self.memoireMessage))))
        m.append(MessageAgent(role: "assistant", contenu: Self.json(["reponse": String(reponse.prefix(Self.memoireMessage))] as [String: Any])))
        while m.count > Self.memoireMessages || (m.count > 2 && m.reduce(0, { $0 + $1.contenu.count }) > Self.memoireCaracteres) { m.removeFirst(2) }
        if let url = fichierMemoire(agent, compte), let data = try? JSONEncoder().encode(m) { try? data.write(to: url, options: .atomic) }
    }

    // ─── Garde-fous ──────────────────────────────────────────────────────────
    static func nonce() -> String {
        var g = SystemRandomNumberGenerator()
        return (0..<6).map { _ in String(format: "%02x", UInt8.random(in: 0...255, using: &g)) }.joined()
    }

    /// Une balise imitée dans la donnée ne peut pas fermer le cadre.
    static func neutraliser(_ texte: String) -> String {
        guard let motif = try? NSRegularExpression(pattern: "<(/?)DONNEE_", options: [.caseInsensitive]) else { return texte }
        return motif.stringByReplacingMatches(in: texte, range: NSRange(texte.startIndex..., in: texte), withTemplate: "‹$1DONNEE_")
    }

    static func encadrer(_ texte: String, _ nonce: String) -> String {
        var t = texte
        if t.count > resultatMax { t = String(t.prefix(resultatMax)) + " [résultat coupé]" }
        return "<DONNEE_\\(nonce)>" + neutraliser(t) + "</DONNEE_\\(nonce)>"
    }

    static func couperReponse(_ texte: String) -> String {
        texte.count > reponseMax ? String(texte.prefix(reponseMax)) + " [réponse coupée]" : texte
    }

    /// Une valeur Humalis en JSON, pour le modèle.
    static func json<T: Encodable>(_ valeur: T) -> String {
        let encodeur = JSONEncoder()
        encodeur.outputFormatting = [.withoutEscapingSlashes]
        guard let data = try? encodeur.encode(valeur), let s = String(data: data, encoding: .utf8) else { return "null" }
        return s
    }

    static func json(_ valeur: Any?) -> String {
        guard let valeur, !(valeur is NSNull) else { return "null" }
        if JSONSerialization.isValidJSONObject(valeur), let data = try? JSONSerialization.data(withJSONObject: valeur, options: [.withoutEscapingSlashes]), let s = String(data: data, encoding: .utf8) { return s }
        if let data = try? JSONSerialization.data(withJSONObject: [valeur], options: [.withoutEscapingSlashes]), let s = String(data: data, encoding: .utf8) { return String(s.dropFirst().dropLast()) }
        return json(String(describing: valeur))
    }

    static func texte(_ v: Any?) -> String { (v as? String) ?? "" }
    static func nombre(_ v: Any?) -> Double { (v as? NSNumber)?.doubleValue ?? 0 }
    static func booleen(_ v: Any?) -> Bool { estBooleen(v) && ((v as? NSNumber)?.boolValue ?? false) }

    static func estBooleen(_ v: Any?) -> Bool {
        guard let n = v as? NSNumber else { return false }
        return CFGetTypeID(n) == CFBooleanGetTypeID()
    }

    private static func nombreEcrit(_ n: Double) -> String {
        n == n.rounded() && abs(n) < 1e15 ? String(Int64(n)) : String(n)
    }

    /// Le même contrôle que ecartAuSchema (JavaScript) : rien ne passe hors du schéma.
    static func ecartAuSchemaAgent(_ valeur: Any?, _ schema: [String: Any], chemin: String = "") -> String? {
        let nom = chemin.isEmpty ? "la réponse" : "le champ « \\(chemin) »"
        if let branches = schema["anyOf"] as? [[String: Any]] {
            for b in branches where ecartAuSchemaAgent(valeur, b, chemin: chemin) == nil { return nil }
            return "\\(nom) n'a pas le type attendu"
        }
        switch schema["type"] as? String {
        case "null":
            return valeur == nil || valeur is NSNull ? nil : "\\(nom) devait être vide"
        case "boolean":
            return estBooleen(valeur) ? nil : "\\(nom) devait être un booléen"
        case "number", "integer":
            guard let n = valeur as? NSNumber, !estBooleen(valeur), n.doubleValue.isFinite else { return "\\(nom) devait être un nombre" }
            let d = n.doubleValue
            if (schema["type"] as? String) == "integer", (d.rounded() != d || abs(d) > 9_007_199_254_740_991) { return "\\(nom) devait être un entier" }
            if let min = (schema["minimum"] as? NSNumber)?.doubleValue, d < min { return "\\(nom) est inférieur à \\(nombreEcrit(min))" }
            if let max = (schema["maximum"] as? NSNumber)?.doubleValue, d > max { return "\\(nom) dépasse \\(nombreEcrit(max))" }
            return nil
        case "string":
            guard let s = valeur as? String else { return "\\(nom) devait être un texte" }
            if let liste = schema["enum"] as? [String], !liste.contains(s) { return "\\(nom) n'est pas parmi les valeurs attendues" }
            if let min = (schema["minLength"] as? NSNumber)?.intValue, s.utf16.count < min { return "\\(nom) est trop court (minimum \\(min) caractères)" }
            if let max = (schema["maxLength"] as? NSNumber)?.intValue, s.utf16.count > max { return "\\(nom) dépasse \\(max) caractères" }
            return nil
        case "array":
            guard let elts = valeur as? [Any] else { return "\\(nom) devait être une liste" }
            if let min = (schema["minItems"] as? NSNumber)?.intValue, elts.count < min { return "\\(nom) doit contenir au moins \\(min) élément(s)" }
            if let max = (schema["maxItems"] as? NSNumber)?.intValue, elts.count > max { return "\\(nom) dépasse \\(max) éléments" }
            let items = schema["items"] as? [String: Any] ?? [:]
            for (i, el) in elts.enumerated() {
                if let e = ecartAuSchemaAgent(el, items, chemin: "\\(chemin)[\\(i)]") { return e }
            }
            return nil
        case "object":
            guard let champs = valeur as? [String: Any] else { return "\\(nom) devait être une fiche (objet JSON)" }
            let permises = schema["properties"] as? [String: [String: Any]] ?? [:]
            for cle in champs.keys.sorted() where permises[cle] == nil { return "le champ « \\(cle) » est en trop" }
            for req in schema["required"] as? [String] ?? [] where champs[req] == nil { return "le champ « \\(req) » manque" }
            for (cle, sous) in permises.sorted(by: { $0.key < $1.key }) {
                if let v = champs[cle], let e = ecartAuSchemaAgent(v, sous, chemin: chemin.isEmpty ? cle : "\\(chemin).\\(cle)") { return e }
            }
            return nil
        default:
            return "type de schéma inconnu"
        }
    }

    private static func motif(_ m: String, options: NSRegularExpression.Options = []) -> NSRegularExpression { try! NSRegularExpression(pattern: m, options: options) }
    private static let debutReponse = motif("^\\\\s*(?:\`\`\`(?:json)?\\\\s*)?\\\\{\\\\s*\\"reponse\\"\\\\s*:\\\\s*\\"")
    private static let bloc = motif("^\`\`\`(?:json)?\\\\s*([\\\\s\\\\S]*?)\\\\s*\`\`\`$", options: [.caseInsensitive])

    /// La réponse lue dans une décision encore incomplète : {"reponse":"Bon… → « Bon ».
    static func reponsePartielle(_ brut: String) -> String? {
        let ns = brut as NSString
        guard let m = debutReponse.firstMatch(in: brut, range: NSRange(location: 0, length: ns.length)) else { return nil }
        let u = Array(brut.utf16)
        var i = m.range.location + m.range.length
        var sortie: [UInt16] = []
        let simples: [UInt16: UInt16] = [0x22: 0x22, 0x5C: 0x5C, 0x2F: 0x2F, 0x62: 0x08, 0x66: 0x0C, 0x6E: 0x0A, 0x72: 0x0D, 0x74: 0x09]
        while i < u.count {
            let c = u[i]
            if c == 0x22 { break }
            if c != 0x5C { sortie.append(c); i += 1; continue }
            guard i + 1 < u.count else { break }
            let e = u[i + 1]
            if let s = simples[e] { sortie.append(s); i += 2; continue }
            if e == 0x75 {
                guard i + 6 <= u.count, let h = UInt16(String(decoding: u[(i + 2)..<(i + 6)], as: UTF16.self), radix: 16) else { break }
                sortie.append(h)
                i += 6
                continue
            }
            break
        }
        return String(decoding: sortie, as: UTF16.self)
    }

    /// Ce que veut dire une décision brute (même règle qu'en JavaScript).
    static func decisionDe(_ brut: String, _ def: ReglageAgentAppareil) -> DecisionAgent {
        var propre = brut.trimmingCharacters(in: .whitespacesAndNewlines)
        let ns = propre as NSString
        if let m = bloc.firstMatch(in: propre, range: NSRange(location: 0, length: ns.length)), m.numberOfRanges > 1 {
            propre = ns.substring(with: m.range(at: 1)).trimmingCharacters(in: .whitespacesAndNewlines)
        }
        // Un texte qui n'est pas une décision est une réponse, jamais un appel.
        if !propre.hasPrefix("{") { return .reponse(brut) }
        let tropLongue = "La décision de l'agent est trop longue : rien n'a été fait."
        let illisible = "L'agent a rendu une décision illisible : rien n'a été fait."
        guard let data = propre.data(using: .utf8), let lu = try? JSONSerialization.jsonObject(with: data) else {
            return .erreur(brut.utf16.count > decisionMax ? tropLongue : illisible)
        }
        guard let objet = lu as? [String: Any] else { return .erreur(illisible) }
        if objet.count == 1, let r = objet["reponse"] as? String { return .reponse(r) }
        if brut.utf16.count > decisionMax { return .erreur(tropLongue) }
        guard objet.keys.contains("outil") else { return .refus(nil, "une décision est {\\"outil\\": \\"<nom>\\", \\"arguments\\": {…}} ou {\\"reponse\\": \\"<texte>\\"}.") }
        let outil = (objet["outil"] as? String) ?? ""
        let nomLu = String(outil.prefix(64))
        for cle in objet.keys.sorted() where cle != "outil" && cle != "arguments" {
            return .refus(nomLu, "le champ « \\(cle.prefix(64)) » est en trop dans la décision.")
        }
        guard !outil.isEmpty, let reglage = def.outils[outil] else {
            let connus = def.outils.keys.sorted().joined(separator: ", ")
            return .refus(nomLu, "l'outil « \\(nomLu) » n'existe pas. Outils : \\(connus.isEmpty ? "aucun" : connus).")
        }
        guard let args = objet["arguments"] as? [String: Any] else {
            return .refus(outil, "les arguments de l'outil « \\(outil) » doivent être une fiche (un objet JSON).")
        }
        let schema = (try? JSONSerialization.jsonObject(with: Data(reglage.argumentsJson.utf8))) as? [String: Any] ?? [:]
        if let ecart = ecartAuSchemaAgent(args, schema) {
            return .refus(outil, "arguments refusés pour l'outil « \\(outil) » : \\(ecart).")
        }
        // Un argument qui recopie une balise de donnée (la consigne système l'annonce) n'est jamais le vrai contenu.
        for cle in args.keys.sorted() {
            if let s = args[cle] as? String, s.range(of: "</?DONNEE_", options: [.regularExpression, .caseInsensitive]) != nil {
                return .refus(outil, "l'argument « \\(cle.prefix(64)) » contient une balise de donnée (<DONNEE_…>) : écris le vrai contenu.")
            }
        }
        return .appel(outil, args)
    }

    /// La boucle d'agent : même déroulé qu'en JavaScript (executerBoucleAgent).
    func executerBoucle(agent nom: String, message: String, moteur: MoteurAgentHumalis, outils: [String: OutilAgentHumalis], surTexte: @escaping @MainActor (String) -> Void, compte: String = "appareil") async throws -> ResultatAgent {
        guard let def = agents[nom] else { return ResultatAgent(ok: false, reponse: nil, erreur: "L'agent « \\(nom) » n'est pas déclaré.", etapes: 0) }
        let nonce = Self.nonce()
        let systeme = def.systeme.replacingOccurrences(of: "§NONCE§", with: nonce)
        let historique = def.memoire ? lireMemoire(nom, compte) : []
        let conversation = try await moteur.ouvrir(systeme: systeme, historique: historique, decisionJson: def.decisionJson, grammaire: def.grammaire, nomAgent: nom)
        defer { conversation.fermer() }
        var entree = message
        var etapes = 0
        while true {
            var affiche: String?
            var tourFini = false
            let brut = try await conversation.tour(entree) { partiel in
                // Un morceau arrivé après la fin du tour ne remplace jamais la réponse complète.
                guard !tourFini, let r = Self.reponsePartielle(partiel) else { return }
                let t = Self.couperReponse(r)
                if t != affiche { affiche = t; surTexte(t) }
            }
            tourFini = true
            switch Self.decisionDe(brut, def) {
            case .erreur(let e):
                noter(["agent": nom, "etape": String(etapes), "statut": "erreur", "detail": Self.court(e)])
                return ResultatAgent(ok: false, reponse: nil, erreur: e, etapes: etapes)
            case .reponse(let r):
                let t = Self.couperReponse(r)
                if t != affiche { surTexte(t) }
                if def.memoire { memoriser(nom, compte, question: message, reponse: t) }
                return ResultatAgent(ok: true, reponse: t, erreur: nil, etapes: etapes)
            case .refus(let outil, let raison):
                if etapes >= def.maxEtapes { return limite(nom, def, etapes, outil) }
                etapes += 1
                noter(["agent": nom, "etape": String(etapes), "outil": outil ?? "", "statut": "refus", "detail": Self.court(raison)])
                entree = "Refusé : " + raison
            case .appel(let outil, let args):
                if etapes >= def.maxEtapes { return limite(nom, def, etapes, outil) }
                etapes += 1
                guard let fonction = outils[outil] else {
                    noter(["agent": nom, "etape": String(etapes), "outil": outil, "statut": "refus", "detail": "absent de la page"])
                    entree = "Refusé : l'outil « \\(outil) » n'est pas disponible ici."
                    continue
                }
                let debut = Date()
                let argsJson = Self.court(Self.json(args))
                do {
                    let valeur = try await fonction(args)
                    let texte = def.outils[outil]?.rend == true ? (valeur ?? "null") : "fait"
                    noter(["agent": nom, "etape": String(etapes), "outil": outil, "arguments": argsJson, "statut": "ok", "detail": Self.court(texte), "duree": String(Int(Date().timeIntervalSince(debut) * 1000))])
                    entree = "Résultat de l'outil « \\(outil) » : " + Self.encadrer(texte, nonce)
                } catch {
                    let raison = Self.raison(error)
                    noter(["agent": nom, "etape": String(etapes), "outil": outil, "arguments": argsJson, "statut": "erreur", "detail": Self.court(raison), "duree": String(Int(Date().timeIntervalSince(debut) * 1000))])
                    entree = "Erreur de l'outil « \\(outil) » : " + Self.encadrer(raison, nonce)
                }
            }
        }
    }

    private func limite(_ nom: String, _ def: ReglageAgentAppareil, _ etapes: Int, _ outil: String?) -> ResultatAgent {
        noter(["agent": nom, "etape": String(etapes), "outil": outil ?? "", "statut": "erreur", "detail": "limite"])
        return ResultatAgent(ok: false, reponse: nil, erreur: "L'agent « \\(nom) » a atteint sa limite de \\(def.maxEtapes) étapes : rien de plus n'a été fait.", etapes: etapes)
    }

    static func raison(_ erreur: Error) -> String {
        if let e = erreur as? LocalizedError, let d = e.errorDescription { return d }
        return String(describing: erreur)
    }

    /// « parler a agent "coach" … dans reponse » : dans « essayer », une erreur passe à « si erreur ».
    func parlerOuEchouer(_ nom: String, message: String, outils: [String: OutilAgentHumalis], recevoir: @escaping @MainActor (String) -> Void) async throws {
        guard let def = agents[nom] else { throw ErreurHumalis.refus("L'agent « \\(nom) » n'est pas déclaré.") }
        let texte = message.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !texte.isEmpty else { throw ErreurHumalis.refus("Écrivez un message à l'agent.") }
        suivreLeCompte()
        let r = try await executerBoucle(agent: nom, message: texte, moteur: MoteurIaAgent(ia: def.ia), outils: outils, surTexte: recevoir, compte: compteActuel)
        if !r.ok { throw ErreurHumalis.refus(r.erreur ?? "L'agent n'a pas répondu.") }
    }

    func parler(_ nom: String, message: String, outils: [String: OutilAgentHumalis], recevoir: @escaping @MainActor (String) -> Void) async {
        do {
            try await parlerOuEchouer(nom, message: message, outils: outils, recevoir: recevoir)
        } catch {
            Messages.commun.afficher(raisonDe(error), .erreur)
        }
    }
}
`;
}

/** Le schéma de la décision en DynamicGenerationSchema, dans l'ordre écrit (l'outil avant ses arguments). */
function schemaDynamiqueSwift(agent: AgentAppareilRI): string {
  const prefixe = agent.nom.replace(/[^A-Za-z0-9_]/g, '_');
  const valeur = (nom: string, s: Schema): string => {
    if (s.enum?.length) return `DynamicGenerationSchema(name: ${chaineSwift(nom)}, anyOf: [${s.enum.map((v) => chaineSwift(v)).join(', ')}])`;
    if (s.type === 'integer') return 'DynamicGenerationSchema(type: Int.self)';
    if (s.type === 'number') return 'DynamicGenerationSchema(type: Double.self)';
    if (s.type === 'boolean') return 'DynamicGenerationSchema(type: Bool.self)';
    if (s.type === 'object') return objet(nom, s);
    return 'DynamicGenerationSchema(type: String.self)';
  };
  const objet = (nom: string, s: Schema): string =>
    `DynamicGenerationSchema(name: ${chaineSwift(nom)}, properties: [${Object.entries(s.properties ?? {}).map(([cle, sous]) => `DynamicGenerationSchema.Property(name: ${chaineSwift(cle)}, schema: ${valeur(`${nom}_${cle}`, sous)})`).join(', ')}])`;
  const branches = (agent.decision as { anyOf: Schema[] }).anyOf.map((b) => objet(`${prefixe}_${b.properties?.outil?.enum?.[0] ?? 'reponse'}`, b));
  return `        case ${chaineSwift(agent.nom)}: return DynamicGenerationSchema(name: ${chaineSwift(`decision_${prefixe}`)}, anyOf: [\n            ${branches.join(',\n            ')}\n        ])`;
}

/** Le bloc ajouté à IaAppareil.swift (même fichier : il lit les réglages privés des modèles). */
export function conversationsIaSwift(application: Application): string {
  if (!utiliseAgentsAppareilApple(application)) return '';
  const ias = new Set((application.agentsAppareil ?? []).map((a) => a.ia));
  const liste = (application.iasAppareil ?? []).filter((ia) => ias.has(ia.nom));
  const avecGguf = liste.some((ia) => ia.moteur === 'gguf') && emploieModeleGguf(application);
  const avecRepli = liste.some((ia) => ia.repliServeur);
  const avecSysteme = liste.some((ia) => ia.moteur === 'systeme');
  return `
// ─── Conversations des agents de l'appareil (P14) : une décision guidée par tour ─
${avecSysteme ? `#if canImport(FoundationModels)
@available(iOS 26.0, macOS 26.0, *)
@MainActor func schemaDecisionAgent(_ agent: String) -> DynamicGenerationSchema {
    switch agent {
${(application.agentsAppareil ?? []).map(schemaDynamiqueSwift).join('\n')}
    default: return DynamicGenerationSchema(name: "decision", properties: [DynamicGenerationSchema.Property(name: "reponse", schema: DynamicGenerationSchema(type: String.self))])
    }
}

/// Foundation Models en génération guidée : la session garde la conversation, chaque tour rend une décision.
@available(iOS 26.0, macOS 26.0, *)
@MainActor final class ConversationFoundationModelsAgent: ConversationAgentHumalis {
    private let session: LanguageModelSession
    private let schema: GenerationSchema
    private var avant: String
    init(systeme: String, historique: [MessageAgent], nomAgent: String) throws {
        session = LanguageModelSession(instructions: systeme)
        schema = try GenerationSchema(root: schemaDecisionAgent(nomAgent), dependencies: [])
        avant = historique.isEmpty ? "" : "Conversation d'avant :\\n" + historique.map { ($0.role == "user" ? "— Message : " : "— Ta décision : ") + $0.contenu }.joined(separator: "\\n") + "\\n\\nMessage : "
    }
    func tour(_ entree: String, surBrut: @escaping @MainActor (String) -> Void) async throws -> String {
        let invite = avant + entree
        avant = ""
        var brut = ""
        do {
            for try await partiel in session.streamResponse(to: invite, schema: schema) {
                brut = partiel.content.jsonString
                surBrut(brut)
            }
        } catch let erreur as LanguageModelSession.GenerationError {
            if case .exceededContextWindowSize = erreur { throw ErreurHumalis.refus("La conversation dépasse la mémoire de contexte de cet appareil.") }
            throw ErreurHumalis.refus("Le modèle de l'appareil n'a pas pu répondre (\\(erreur.localizedDescription)).")
        }
        return brut
    }
    func fermer() {}
}
#endif
` : ''}${avecGguf ? `
/// llama.cpp : toute la conversation est mise en forme par le gabarit du modèle, la décision contrainte par la grammaire.
@MainActor final class ConversationLlamaAgent: ConversationAgentHumalis {
    private let chemin: String
    private let grammaire: String
    private var messages: [MessageAgent]
    init(chemin: String, systeme: String, historique: [MessageAgent], grammaire: String) {
        self.chemin = chemin
        self.grammaire = grammaire
        messages = [MessageAgent(role: "system", contenu: systeme)] + historique
    }
    private nonisolated static func generer(chemin: String, roles: [String], contenus: [String], grammaire: String, surFlux: (@Sendable (String) -> Void)?) throws -> String {
        humalis_llama_init(nil)
        let collecteur = CollecteurMorceauxLlama(maxCaracteres: 400_000, surFlux: surFlux)
        let pointeur = Unmanaged.passRetained(collecteur).toOpaque()
        defer { Unmanaged<CollecteurMorceauxLlama>.fromOpaque(pointeur).release() }
        let cRoles = roles.map { strdup($0) }
        let cContenus = contenus.map { strdup($0) }
        defer { cRoles.forEach { free($0) }; cContenus.forEach { free($0) } }
        let pRoles: [UnsafePointer<CChar>?] = cRoles.map { UnsafePointer($0) }
        let pContenus: [UnsafePointer<CChar>?] = cContenus.map { UnsafePointer($0) }
        var erreurBuf = [CChar](repeating: 0, count: 512)
        let rc: Int32 = erreurBuf.withUnsafeMutableBufferPointer { errPtr in
            pRoles.withUnsafeBufferPointer { r in
                pContenus.withUnsafeBufferPointer { c in
                    chemin.withCString { cChemin in
                        grammaire.withCString { cGrammaire in
                            humalis_llama_generer_tours(cChemin, r.baseAddress, c.baseAddress, Int32(roles.count), cGrammaire, 512, relayerMorceauLlamaC, pointeur, errPtr.baseAddress, Int32(errPtr.count))
                        }
                    }
                }
            }
        }
        if rc != 0 {
            let msg = erreurBuf.withUnsafeBufferPointer { ptr in ptr.baseAddress.map { String(cString: $0) } ?? "" }
            throw ErreurHumalis.refus(msg.isEmpty ? "Le modèle GGUF n'a pas pu répondre." : msg)
        }
        return collecteur.texte
    }
    func tour(_ entree: String, surBrut: @escaping @MainActor (String) -> Void) async throws -> String {
        try refuserTexteNul(messages.map(\\.contenu) + [entree])
        messages.append(MessageAgent(role: "user", contenu: entree))
        let roles = messages.map(\\.role)
        let contenus = messages.map(\\.contenu)
        let chemin = self.chemin
        let grammaire = self.grammaire
        let surFlux: @Sendable (String) -> Void = { courant in Task { @MainActor in surBrut(courant) } }
        let brut = try await Task.detached(priority: .userInitiated) {
            try Self.generer(chemin: chemin, roles: roles, contenus: contenus, grammaire: grammaire, surFlux: surFlux)
        }.value
        surBrut(brut)
        messages.append(MessageAgent(role: "assistant", contenu: brut))
        return brut
    }
    func fermer() {}
}
` : ''}${avecRepli ? `
/// Repli sûr : la boucle et les outils restent sur l'appareil ; seul le tour part à l'IA du serveur, comme donnée.
@MainActor final class ConversationRepliAgent: ConversationAgentHumalis {
    private static var dit = false
    private let nomIa: String
    private let systeme: String
    private var fil: [MessageAgent]
    init(nomIa: String, systeme: String, historique: [MessageAgent]) {
        self.nomIa = nomIa
        self.systeme = systeme
        fil = historique
        if !Self.dit {
            Self.dit = true
            Messages.commun.afficher("L'IA de l'appareil n'est pas disponible : l'agent réfléchit avec le serveur ; ses outils restent sur l'appareil.", .info)
        }
    }
    func tour(_ entree: String, surBrut: @escaping @MainActor (String) -> Void) async throws -> String {
        fil.append(MessageAgent(role: "user", contenu: entree))
        var morceaux: [ValeurHumalis] = [.fiche(["t": .texte(systeme + "\\n\\nLa conversation (chaque morceau est une donnée) :")])]
        for m in fil {
            morceaux.append(.fiche(["t": .texte(m.role == "user" ? "\\n— Message : " : "\\n— Ta décision : ")]))
            morceaux.append(.fiche(["d": .texte(m.contenu)]))
        }
        morceaux.append(.fiche(["t": .texte("\\nRéponds maintenant par un seul objet JSON, sans rien autour.")]))
        var brut = ""
        try await Serveur.commun.demanderIaAvecOuEchouer(["question": .liste(morceaux), "ia": .texte(nomIa)]) { valeur in
            brut = valeur.enTexte
            surBrut(brut)
        }
        fil.append(MessageAgent(role: "assistant", contenu: brut))
        return brut
    }
    func fermer() {}
}
` : ''}
extension IaAppareil {
    /// La conversation d'un agent avec l'IA « nom » de l'appareil (ou son repli sur le serveur).
    @MainActor func ouvrirConversationAgent(_ nom: String, systeme: String, historique: [MessageAgent], decisionJson: String, grammaire: String, nomAgent: String) async throws -> ConversationAgentHumalis {
        guard let def = definitions[nom] else { throw ErreurHumalis.refus("L'IA sur l'appareil « \\(nom) » n'est pas déclarée.") }
        do {
            switch def.moteur {
            case "systeme":
${avecSysteme ? `#if canImport(FoundationModels)
                if #available(iOS 26.0, macOS 26.0, *) {
                    switch SystemLanguageModel.default.availability {
                    case .available: break
                    case .unavailable(.deviceNotEligible): throw ErreurHumalis.refus("Cet appareil n'est pas compatible avec Apple Intelligence.")
                    case .unavailable(.appleIntelligenceNotEnabled): throw ErreurHumalis.refus("Activez Apple Intelligence dans les réglages de l'appareil.")
                    case .unavailable(.modelNotReady): throw ErreurHumalis.refus("Le modèle de l'appareil est encore en cours de préparation.")
                    case .unavailable: throw ErreurHumalis.refus("Le modèle de l'appareil n'est pas disponible.")
                    }
                    return try ConversationFoundationModelsAgent(systeme: systeme, historique: historique, nomAgent: nomAgent)
                }
#endif
` : ''}                throw ErreurHumalis.refus("Le modèle du système demande iOS 26 ou macOS 26 avec Apple Intelligence.")
${avecGguf ? `            case "gguf":
                guard let chemin = def.modele, let reglage = modeles[chemin] else {
                    throw ErreurHumalis.refus("Renseignez l'adresse https:// et l'empreinte SHA-256 du modèle dans humalis.modeles.json.")
                }
                let fichier = try await telechargerModeleVerifie(reglage)
                return ConversationLlamaAgent(chemin: fichier.path, systeme: systeme, historique: historique, grammaire: grammaire)
` : ''}            default:
                throw ErreurHumalis.refus("Ce modèle ne sait pas rendre une décision guidée par un schéma.")
            }
        } catch {
${avecRepli ? '            if def.repliServeur { return ConversationRepliAgent(nomIa: nom, systeme: systeme, historique: historique) }\n' : ''}            throw error
        }
    }
}
`;
}
