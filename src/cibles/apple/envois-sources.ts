/**
 * « … hors ligne » vers une source, sur iPhone, iPad et Mac : la file, chiffrée et rangée par compte, et ce que chaque envoi a
 * changé à l'écran (src/ri/envois-gardes.ts). Les retouches suivent src/cibles/commun/retouches-js.ts.
 */
import type { Application, FormeGardee } from '../../ri/types.js';
import { JOURS_ENVOIS_GARDES } from '../envois-gardes.js';
import { MORCEAU_INTERDIT, motifDAdresse } from '../commun/adresses.js';

const chaine = (t: string): string => JSON.stringify(t).replace(/\\u([0-9a-f]{4})/g, '\\u{$1}');
export const formeSwift = (f: FormeGardee): string => (Array.isArray(f) ? `.liste(${chaine(f[0])})` : `.fiche(${chaine(f)})`);

export const envoisSourcesSwift = (application: Application): string => `// Produit par Humalis : les envois « hors ligne » vers une source, gardés avec ce qu'ils ont changé à l'écran.
import CryptoKit
import Foundation
import Network

/** La forme d'une réponse : une fiche d'une donnée, ou la liste de ces fiches. */
enum FormeHumalis: Sendable {
    case fiche(String), liste(String)

    /** Les champs de chaque donnée qui contiennent d'autres fiches. */
    static let champs: [String: [String: FormeHumalis]] = [${Object.entries(application.envoisGardes!.formes).map(([nom, c]) => `\n        ${chaine(nom)}: [${Object.entries(c).map(([n, f]) => `${chaine(n)}: ${formeSwift(f)}`).join(', ') || ':'}],`).join('')}
    ]
    /** Les seules adresses qui partent de la file, « * » étant un morceau : une file retouchée ne peut rien envoyer d'autre. */
    static let permis: [(source: SourceHumalis, methode: String, adresse: String)] = [${application.envoisGardes!.permis.map((p) => `\n        (Sources.NOM_${p.source}, ${chaine(p.methode)}, ${chaine(`^${motifDAdresse(p.adresse)}\\z`)}),`).join('')}
    ]
    static let interdit = ${chaine(MORCEAU_INTERDIT.replace('$', '\\z'))}
}
${ENVOIS_SOURCES}`;

const ENVOIS_SOURCES = String.raw`
/** Une lecture : la forme de sa réponse, et les variables qu'elle remplit. */
struct PoseHumalis: Sendable {
    let forme: FormeHumalis
    let variables: [(repere: String, chemin: [String])]
    init(_ forme: FormeHumalis, _ variables: [(String, [String])]) { self.forme = forme; self.variables = variables.map { (repere: $0.0, chemin: $0.1) } }
}

/** L'écran d'avant, pour les variables qu'un événement change. */
struct PhotoHumalis {
    private var gardees: [String: ValeurHumalis] = [:]
    subscript(repere: String) -> ValeurHumalis { gardees[repere] ?? .rien }
    mutating func prendre<T: Encodable>(_ repere: String, _ valeur: T?) { gardees[repere] = valeur.map { ValeurHumalis($0) } ?? .rien }
}

/** Ce qu'un envoi a changé à l'écran : une fiche connue, retirée, ou ce qu'une réponse précise contient. */
struct RetoucheHumalis: Codable, Equatable, Sendable {
    var t: String?
    var id: String?
    var k: String?
    var n: [String]?
    var c: [String: ValeurHumalis]?
    var r: Bool?
    var a: ValeurHumalis?
    var fin: Bool?
    /** Une liste de fiches sans identifiant, gardée entière. */
    var e: ValeurHumalis?

    static func identifiant(_ v: ValeurHumalis) -> String? {
        switch v["id"] {
        case .texte(let t): return t.isEmpty ? nil : t
        case .nombre(let n): return n == n.rounded() && abs(n) < 1e15 ? String(Int64(n)) : String(n)
        default: return nil
        }
    }

    /** Aucune de ces fiches n'a d'identifiant : rien ne dit laquelle a changé, la liste se garde entière. */
    private static func sansIdentifiants(_ v: ValeurHumalis) -> Bool {
        guard case .liste(let l) = v, !l.isEmpty else { return false }
        return l.allSatisfy { identifiant($0) == nil }
    }

    static func differences(_ forme: FormeHumalis, _ avant: ValeurHumalis, _ apres: ValeurHumalis, _ lecture: (cle: String, chemin: [String])?) -> [RetoucheHumalis] {
        var trouvees: [RetoucheHumalis] = []
        func comparer(_ f: FormeHumalis, _ a: ValeurHumalis, _ b: ValeurHumalis, _ chemin: [String]?) {
            switch (f, a, b) {
            case (.liste, .liste, .liste) where sansIdentifiants(a):
                if let chemin, let lecture, a != b { trouvees.append(RetoucheHumalis(k: lecture.cle, n: chemin, e: b)) }
            case (.liste(let sorte), .liste(let anciennes), .liste(let neuves)):
                var connues: [String: ValeurHumalis] = [:], ordre: [String] = []
                for x in anciennes { if let id = identifiant(x) { if connues.updateValue(x, forKey: id) == nil { ordre.append(id) } } }
                var vue = false, presentes: Set<String> = []
                for x in neuves {
                    let id = identifiant(x)
                    if let id { presentes.insert(id) }
                    if let id, let ancienne = connues[id] { vue = true; comparer(.fiche(sorte), ancienne, x, nil) }
                    else if let chemin, let lecture, case .fiche = x, !anciennes.contains(x) { trouvees.append(RetoucheHumalis(k: lecture.cle, n: chemin, a: x, fin: vue || anciennes.isEmpty)) }
                }
                for id in ordre where !presentes.contains(id) { trouvees.append(RetoucheHumalis(t: sorte, id: id, r: true)) }
            case (.fiche(let sorte), .fiche(let ancienne), .fiche(let neuve)):
                var champs: [String: ValeurHumalis] = [:]
                for (nom, valeur) in neuve.sorted(by: { $0.key < $1.key }) {
                    let deja = ancienne[nom] ?? .rien
                    if let dedans = FormeHumalis.champs[sorte]?[nom], deja != .rien, valeur != .rien, !sansIdentifiants(deja) { comparer(dedans, deja, valeur, chemin.map { $0 + [nom] }) }
                    else if deja != valeur { champs[nom] = valeur }
                }
                if champs.isEmpty { return }
                if let id = identifiant(b) { trouvees.append(RetoucheHumalis(t: sorte, id: id, c: champs)) }
                else if let chemin, let lecture { trouvees.append(RetoucheHumalis(k: lecture.cle, n: chemin, c: champs)) }
            default: return
            }
        }
        comparer(forme, avant, apres, lecture?.chemin)
        return trouvees
    }

    /** La réponse « cle » avec les retouches, dans l'ordre. */
    static func poser(_ forme: FormeHumalis, _ valeur: ValeurHumalis, _ cle: String, _ retouches: [RetoucheHumalis]) -> ValeurHumalis {
        func passer(_ f: FormeHumalis, _ v: ValeurHumalis, _ r: RetoucheHumalis) -> ValeurHumalis {
            switch (f, v) {
            case (.liste(let sorte), .liste(let lues)):
                return .liste(lues.filter { !(r.r == true && sorte == r.t && identifiant($0) == r.id) }.map { passer(.fiche(sorte), $0, r) })
            case (.fiche(let sorte), .fiche(var neuve)):
                if let c = r.c, sorte == r.t, identifiant(v) == r.id { neuve.merge(c) { $1 } }
                for (nom, dedans) in FormeHumalis.champs[sorte] ?? [:] { if let lu = neuve[nom], lu != .rien { neuve[nom] = passer(dedans, lu, r) } }
                return .fiche(neuve)
            default: return v
            }
        }
        func auBout(_ v: ValeurHumalis, _ chemin: ArraySlice<String>, _ r: RetoucheHumalis) -> ValeurHumalis {
            if let nom = chemin.first {
                guard case .fiche(var neuve) = v, let lu = neuve[nom], lu != .rien else { return v }
                neuve[nom] = auBout(lu, chemin.dropFirst(), r)
                return .fiche(neuve)
            }
            if let c = r.c, case .fiche(let neuve) = v { return .fiche(neuve.merging(c) { $1 }) }
            if let e = r.e, case .liste = v { return e }
            guard let a = r.a, case .liste(let lues) = v, !lues.contains(where: { $0 == a || (identifiant(a) != nil && identifiant($0) == identifiant(a)) }) else { return v }
            return .liste(r.fin == true ? lues + [a] : [a] + lues)
        }
        return retouches.reduce(valeur) { lue, r in r.k == nil ? passer(forme, lue, r) : r.k == cle ? auBout(lue, (r.n ?? [])[...], r) : lue }
    }
}

struct EnvoiDeSource: Codable, Sendable {
    /** Le même à chaque essai (« Idempotency-Key ») : l'API qui le lit ne fait le travail qu'une fois. */
    let numero: String
    let source: String
    let methode: String
    let adresse: String
    let cible: String?
    let corps: [String: ValeurHumalis]?
    let retouches: [RetoucheHumalis]
    var cree: Date
    var essais = 0
    var pasAvant = Date.distantPast
}

/** Ce que l'appareil garde pour un compte : ce qui attend, et les retouches parties, pour les réponses lues avant elles. */
private struct Registre: Codable {
    struct Partie: Codable { let source: String; let quand: Date; let retouches: [RetoucheHumalis] }
    var file: [EnvoiDeSource] = []
    var parties: [Partie] = []
}

/** Un fichier par compte, chiffré et scellé avec son nom : ni lisible, ni retouchable, ni donné à un autre compte. */
private enum FichiersDesEnvois {
    private static let cleDuCoffre = "humalis.envois-sources"
    private static func url(_ compte: String) -> (URL, String)? {
        guard let dossier = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first?.appendingPathComponent(Bundle.main.bundleIdentifier ?? "humalis").appendingPathComponent("humalis-envois") else { return nil }
        let nom = SHA256.hash(data: Data(compte.utf8)).map { String(format: "%02x", $0) }.joined()
        return (dossier.appendingPathComponent(nom), nom)
    }
    static func lire(_ compte: String) -> Registre {
        guard let (url, nom) = url(compte), let donnees = try? Data(contentsOf: url), let cle = Coffre.lire(cleDuCoffre), let boite = try? AES.GCM.SealedBox(combined: donnees),
              let clair = try? AES.GCM.open(boite, using: SymmetricKey(data: cle), authenticating: Data(nom.utf8)) else { return Registre() }
        return (try? JSONDecoder().decode(Registre.self, from: clair)) ?? Registre()
    }
    static func ecrire(_ compte: String, _ registre: Registre) -> Bool {
        guard let (url, nom) = url(compte) else { return false }
        if registre.file.isEmpty, registre.parties.isEmpty { try? FileManager.default.removeItem(at: url); return true }
        var cle = Coffre.lire(cleDuCoffre)
        if cle == nil {
            Coffre.ecrire(cleDuCoffre, SymmetricKey(size: .bits256).withUnsafeBytes { Data($0) })
            cle = Coffre.lire(cleDuCoffre)
        }
        guard let cle, let json = try? JSONEncoder().encode(registre), let scelle = try? AES.GCM.seal(json, using: SymmetricKey(data: cle), authenticating: Data(nom.utf8)).combined else { return false }
        var dossier = url.deletingLastPathComponent()
        if !FileManager.default.fileExists(atPath: dossier.path) {
            try? FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true)
            var valeurs = URLResourceValues()
            valeurs.isExcludedFromBackup = true
            try? dossier.setResourceValues(valeurs)
        }
        #if os(iOS)
        return (try? scelle.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])) != nil
        #else
        return (try? scelle.write(to: url, options: .atomic)) != nil
        #endif
    }
}

@MainActor final class EnvoisDesSources {
    static let commun = EnvoisDesSources()
    enum Issue { case parti, coupure, attend(raison: String, compte: Bool), refus(ErreurHumalis) }
    private static let duree: TimeInterval = ${JOURS_ENVOIS_GARDES} * 24 * 3600
    private static var attendra: String { "Pas de réseau : ce sera envoyé dès que la connexion revient." }
    /** Le serveur ne répond déjà plus, d'après les lectures des pages (LecturesGardees). */
    var muet: @MainActor () -> Bool = { false }
    private static let essaisMax = 8, attentes: [TimeInterval] = [5, 15, 30, 60, 300]

    /** La réponse qui a rempli chaque variable : une fiche sans identifiant se retrouve par elle. */
    private var lectures: [String: (cle: String, chemin: [String])] = [:]
    private var connus: [String: Registre] = [:]
    private var depart: Task<(issues: [String: Issue], coupe: Bool), Never>?
    private var relance: Task<Void, Never>?
    private var echecs = 0
    private var suivi: NWPathMonitor?
    private var branche = false
    /** Une relecture après un refus : elle écrit même dans une variable qu'un événement a redemandée depuis. */
    private(set) var relecture = false
    private struct PageSuivie { weak var page: AnyObject?; let relire: @MainActor () async -> Void }
    private var pages: [PageSuivie] = []

    private var compte: String { Session.commun.compteGarde ?? "" }
    private func registre(_ compte: String) -> Registre {
        if let connu = connus[compte] { return connu }
        var lu = FichiersDesEnvois.lire(compte)
        // Écrit pendant que l'heure de l'appareil avançait : l'envoi date d'aujourd'hui, et n'attend pas plus que la plus longue pause.
        let maintenant = Date()
        for i in lu.file.indices {
            lu.file[i].cree = min(lu.file[i].cree, maintenant)
            if lu.file[i].pasAvant > maintenant.addingTimeInterval(EnvoisDesSources.attentes.last!) { lu.file[i].pasAvant = .distantPast }
        }
        lu.parties.removeAll { $0.quand > maintenant }
        connus[compte] = lu
        return lu
    }
    /** Les comptes supprimés d'ici : un envoi encore en route ne fait rien revenir sur l'appareil. */
    private var supprimes: Set<String> = []
    @discardableResult private func ranger(_ compte: String, _ registre: Registre) -> Bool {
        if supprimes.contains(compte) { return false }
        connus[compte] = registre
        return FichiersDesEnvois.ecrire(compte, registre)
    }

    /** Au lancement : le retour du réseau, une personne reconnue et l'application rouverte vident la file. */
    func demarrer() {
        guard !branche else { return }
        branche = true
        let avant = Session.commun.quandCompteConnu
        Session.commun.quandCompteConnu = { avant?(); Task { await EnvoisDesSources.commun.reessayer() } }
        // Le contenu d'un compte ne reste pas en mémoire après lui.
        Session.commun.quandSessionFermee.append { EnvoisDesSources.commun.oublierLecran() }
        // Le compte n'existe plus : ce qui attendait en son nom ne partira jamais.
        Session.commun.quandCompteSupprime.append { compte in
            EnvoisDesSources.commun.ranger(compte, Registre())
            EnvoisDesSources.commun.supprimes.insert(compte)
        }
        let moniteur = NWPathMonitor()
        moniteur.pathUpdateHandler = { chemin in
            guard chemin.status == .satisfied else { return }
            Task { @MainActor in await EnvoisDesSources.commun.reessayer() }
        }
        moniteur.start(queue: DispatchQueue(label: "humalis.envois"))
        suivi = moniteur
        Task { await reessayer() }
    }
    private func oublierLecran() { (lectures, connus) = ([:], [:]) }
    func reessayer() async { echecs = 0; _ = await vider() }

    private func permis(_ e: EnvoiDeSource) -> SourceHumalis? {
        guard e.adresse.prefix(while: { $0 != "?" }).range(of: FormeHumalis.interdit, options: .regularExpression) == nil else { return nil }
        return FormeHumalis.permis.first { p in
            p.source.nom == e.source && p.methode == e.methode && e.adresse.range(of: p.adresse, options: .regularExpression) != nil
        }?.source
    }

    private func plusTard() {
        guard relance == nil else { return }
        let attente = EnvoisDesSources.attentes[min(echecs, EnvoisDesSources.attentes.count - 1)]
        relance = Task { [weak self] in
            try? await Task.sleep(for: .seconds(attente))
            self?.relance = nil
            _ = await self?.vider()
        }
    }

    /** Dans l'ordre, pour la personne connectée. « neuf » : l'envoi que son événement attend ; un refus lui revient au lieu d'un message. */
    private func vider(_ neuf: String? = nil) async -> (issues: [String: Issue], coupe: Bool) {
        if let depart { return await depart.value }
        let tache = Task { @MainActor in await viderMaintenant(neuf) }
        depart = tache
        let rendu = await tache.value
        depart = nil
        return rendu
    }
    private func viderMaintenant(_ neuf: String?) async -> (issues: [String: Issue], coupe: Bool) {
        let ici = compte
        var issues: [String: Issue] = [:], coupe = false
        relance?.cancel(); relance = nil
        while compte == ici {
            var r = registre(ici)
            let total = r.file.count
            r.file.removeAll { -$0.cree.timeIntervalSinceNow >= EnvoisDesSources.duree }
            if r.file.count < total { Messages.commun.afficher("Des envois trop anciens ont été effacés.", .avertissement, persistant: true) }
            r.file.removeAll { permis($0) == nil }
            if r.file.count < total { ranger(ici, r) }
            guard let e = r.file.first, let source = permis(e) else { break }
            // Le serveur a répondu qu'il ne pouvait pas : on lui laisse le temps, et les lectures continuent.
            let pause = e.pasAvant.timeIntervalSinceNow
            if pause > 0, pause <= EnvoisDesSources.attentes.last! { plusTard(); break }
            // Une source à session n'envoie rien sans la personne qui a fait le geste.
            if source.session, ici.isEmpty { break }
            let issue = await Serveur.commun.tenterEnvoi(e, source)
            issues[e.numero] = issue
            r = registre(ici)
            guard let place = r.file.firstIndex(where: { $0.numero == e.numero }) else { continue }
            var refus: String?
            switch issue {
            case .parti:
                r.parties = (r.parties.filter { -$0.quand.timeIntervalSinceNow < EnvoisDesSources.duree } + [.init(source: e.source, quand: Date(), retouches: e.retouches)]).suffix(100)
            case .coupure:
                coupe = true; echecs += 1; plusTard()
                return (issues, coupe)
            case .attend(let raison, let compte):
                let essais = e.essais + (compte ? 1 : 0)
                if e.numero != neuf, essais < EnvoisDesSources.essaisMax {
                    r.file[place].essais = essais
                    r.file[place].pasAvant = Date().addingTimeInterval(EnvoisDesSources.attentes[min(essais, EnvoisDesSources.attentes.count - 1)])
                    ranger(ici, r); echecs += 1; plusTard()
                    return (issues, coupe)
                }
                refus = raison
            case .refus(let erreur): refus = raisonDe(erreur)
            }
            echecs = 0
            r.file.remove(at: place)
            ranger(ici, r)
            if let refus {
                if e.numero != neuf { Messages.commun.afficher("Un envoi gardé a été refusé : " + refus, .erreur) }
                relireLesPages()
            }
        }
        return (issues, coupe)
    }

    /** « … hors ligne » : l'envoi est d'abord gardé, puis tenté. Il lève sa raison si le serveur le refuse. */
    func envoyer(_ source: SourceHumalis, _ methode: String, _ adresse: String, envoi: [String: ValeurHumalis]? = nil, id: String? = nil, ecran: [(FormeHumalis, String, ValeurHumalis, ValeurHumalis)] = []) async throws {
        do {
            let sure = try adresseSure(adresse, id: id), ici = compte
            if source.session, ici.isEmpty { throw ErreurHumalis.refus("Connectez-vous pour continuer.") }
            let retouches = ecran.flatMap { RetoucheHumalis.differences($0.0, $0.2, $0.3, lectures[$0.1]) }
            let e = EnvoiDeSource(numero: UUID().uuidString, source: source.nom, methode: methode, adresse: String(sure.drop { $0 == "/" }), cible: nil, corps: envoi, retouches: retouches, cree: Date())
            var r = registre(ici)
            let attendaient = !r.file.isEmpty
            r.file.append(e)
            guard ranger(ici, r) else {
                connus[ici] = nil
                throw ErreurHumalis.refus("Cet envoi n'a pas pu être gardé sur cet appareil.")
            }
            // D'autres attendent déjà, ou le serveur se tait depuis un moment : la suite de l'événement n'attend pas.
            if attendaient || muet() {
                if !attendaient { Messages.commun.afficher(EnvoisDesSources.attendra, .info) }
                Task { _ = await vider() }
                return
            }
            // Au bout, même si l'écran qui l'a lancé s'en va.
            let rendu = await Task { @MainActor in
                while let enCours = depart { _ = await enCours.value; await Task.yield() }
                return await vider(e.numero)
            }.value
            switch rendu.issues[e.numero] {
            case .parti?, nil: return
            case .refus(let erreur)?: throw erreur
            case .attend(let raison, _)?: if !registre(ici).file.contains(where: { $0.numero == e.numero }) { throw ErreurHumalis.refus(raison) }
            case .coupure?: break
            }
            Messages.commun.afficher(EnvoisDesSources.attendra, .info)
        } catch {
            relireLesPages()
            throw error
        }
    }
    func envoyerReussi(_ source: SourceHumalis, _ methode: String, _ adresse: String, envoi: [String: ValeurHumalis]? = nil, id: String? = nil, ecran: [(FormeHumalis, String, ValeurHumalis, ValeurHumalis)] = []) async -> Bool {
        do { try await envoyer(source, methode, adresse, envoi: envoi, id: id, ecran: ecran); return true } catch {
            let raison = raisonDe(error)
            Messages.commun.afficher(raison == pasDeReponse ? "Le serveur n'a pas répondu. Réessayez dans un instant." : raison, .erreur)
            return false
        }
    }

    /** Avant une lecture d'une source : ce qui attend part d'abord, sinon l'ancienne valeur reviendrait un instant à l'écran. */
    func avantDeLire(_ source: SourceHumalis?) async throws {
        guard let source, registre(compte).file.contains(where: { $0.source == source.nom }) else { return }
        if await vider().coupe { throw ErreurHumalis.sansReseau }
    }

    /** La réponse telle que l'écran doit la montrer. « lueA » : quand elle a été demandée ; ce qui est parti après, elle ne le connaît pas. */
    func retoucher(_ valeur: ValeurHumalis, _ pose: PoseHumalis?, _ cle: String, _ source: SourceHumalis?, _ lueA: Date) -> ValeurHumalis {
        guard let pose, let source else { return valeur }
        for v in pose.variables { lectures[v.repere] = (cle, v.chemin) }
        let r = registre(compte)
        let retouches = r.parties.filter { $0.source == source.nom && $0.quand >= lueA && $0.quand <= Date() }.flatMap(\.retouches) + r.file.filter { $0.source == source.nom }.flatMap(\.retouches)
        return retouches.isEmpty ? valeur : RetoucheHumalis.poser(pose.forme, valeur, cle, retouches)
    }

    /** Une page ouverte : comment elle relit ce qu'elle montre, tant qu'elle est là. */
    func suivre(_ page: AnyObject, _ relire: @escaping @MainActor () async -> Void) {
        pages.removeAll { $0.page == nil || $0.page === page }
        pages.append(PageSuivie(page: page, relire: relire))
    }
    /** Un refus : l'écran montrait ce que le serveur n'a pas voulu. */
    private func relireLesPages() {
        Task { @MainActor in
            for suivie in pages where suivie.page != nil { relecture = true; await suivie.relire(); relecture = false }
        }
    }
}
`;

/** Une source se désigne par son nom Swift. */
export const avecNomsDesSources = (code: string, nomSwift: (nom: string) => string): string => code.replace(/Sources\.NOM_([^,]+), /g, (_, nom: string) => `Sources.${nomSwift(nom)}, `);

/** Dans un chargement : ses lectures, prêtes à se refaire. */
export const LECTURES_FAITES_SWIFT = `        /** Chaque lecture de ce chargement, à refaire quand un envoi « hors ligne » est refusé, ou au retour du serveur : ce qui était montré n'est pas la vérité. */
        private var faites: [@MainActor () async -> Void] = []
        private func relireApresRefus() async {
            let aRefaire = faites
            for une in aRefaire { await une() }
            await refaireLeChargement()
        }
        @inline(never) @_semantics("optimize.sil.specialize.generic.never")
        private func retenir<T: Decodable>(_ genre: String, _ cle: String, _ plusTard: (@MainActor (T) -> Void)?, _ refaire: @escaping @MainActor () async -> Retour) {
            faites.append { [weak self] in
                guard let self else { return }
                let partie = numero, retour = await refaire()
                guard partie == numero, let neuve = retour.valeur else { return }
                neuves.insert(cle)
                if genre == "rejouer" { change = true } else if let lue = Serveur.decoder(neuve, T.self) { plusTard?(lue) }
            }
        }
`;

const changer = (texte: string, avant: string, apres: string, ou: string): string => {
  if (!texte.includes(avant)) throw new Error(`${ou} a changé : « ${avant.trim().slice(0, 70)} » n'y est plus (envois gardés).`);
  return texte.replaceAll(avant, () => apres);
};

/** Serveur.swift : l'envoi gardé, classé sans rien demander à la personne ; et une lecture qui n'est pas gardée porte aussi ses retouches. */
export function serveurSwiftAvecEnvois(code: string): string {
  const c = (t: string, a: string, b: string) => changer(t, a, b, 'Serveur.swift');
  let t = c(code, 'func appel<T: Decodable>(_ adresse: String, comme type: T.Type, ', 'func appel<T: Decodable>(_ adresse: String, comme type: T.Type, pose: PoseHumalis? = nil, ');
  t = c(t, 'func lire<T: Decodable>(_ adresse: String, comme type: T.Type, ', 'func lire<T: Decodable>(_ adresse: String, comme type: T.Type, pose: PoseHumalis? = nil, ');
  t = c(t, 'return try await appel(adresse, comme: type, envoi: envoi,', 'return try await appel(adresse, comme: type, pose: pose, envoi: envoi,');
  t = c(t, "            // Une valeur hors de ses limites n'est pas envoyée", "            if verbe == \"GET\" { try await EnvoisDesSources.commun.avantDeLire(source) }\n            let demandeeA = Date()\n            // Une valeur hors de ses limites n'est pas envoyée");
  t = c(t, '            let valeur = source?.noms.recus(recue) ?? recue\n', '            let valeur = EnvoisDesSources.commun.retoucher(source?.noms.recus(recue) ?? recue, pose, (r.url?.absoluteString ?? "") + (dans ?? ""), source, demandeeA)\n');
  return c(t, '    private func suivre(_ depart: ValeurHumalis, _ chemin: String?) -> ValeurHumalis {', `    /** Un envoi de la file : parti, refusé, ou à refaire. */
    func tenterEnvoi(_ e: EnvoiDeSource, _ source: SourceHumalis) async -> EnvoisDesSources.Issue {
        do {
            var r = try requete(e.adresse, methode: e.methode, id: e.cible, envoi: e.corps, source: source, filtres: [])
            r.setValue(e.numero, forHTTPHeaderField: "Idempotency-Key")
            let (donnees, reponse) = try await envoyerRequete(r, source: source)
            let statut = reponse.statusCode
            if (200..<300).contains(statut) { return PageDePortail.est(donnees) ? .coupure : .parti }
            let dit = suivre((try? JSONDecoder().decode(ValeurHumalis.self, from: donnees)) ?? .rien, source.erreurDans).enTexte
            // Le relais répond à la place du serveur : il n'est pas là. Un 503 avec une phrase vient bien de lui.
            if statut == 502 || statut == 504 || (520...530).contains(statut) || (statut == 503 && dit.isEmpty) { return .coupure }
            let erreur = await refusDe(donnees, code: statut, source: source)
            switch statut {
            case 401, 429, 503: return .attend(raison: raisonDe(erreur), compte: false)
            case 409, 500...: return .attend(raison: raisonDe(erreur), compte: true)
            default: return .refus(erreur)
            }
        } catch ErreurHumalis.sansReseau { return .coupure }
        catch let erreur as ErreurHumalis {
            // La session est ouverte, et l'API refuse autre chose : c'est son dernier mot.
            if case .refusDuServeur = erreur { return .refus(erreur) }
            return raisonDe(erreur) == pasDeReponse ? .coupure : .refus(erreur)
        } catch { return .coupure }
    }

    private func suivre(_ depart: ValeurHumalis, _ chemin: String?) -> ValeurHumalis {`);
}

/** LecturesGardees.swift : la réponse gardée reste celle du serveur ; elle se montre avec les retouches, et l'envoi passe avant elle. */
export function lecturesSwiftAvecEnvois(code: string): string {
  const c = (t: string, a: string, b: string) => changer(t, a, b, 'LecturesGardees.swift');
  let t = c(code, 'comme type: T.Type, id: String? = nil', 'comme type: T.Type, pose: PoseHumalis? = nil, id: String? = nil');
  // Lire ce qui est gardé.
  t = c(t, '    private func garder(_ cle: String, _ valeur: ValeurHumalis, _ partie: Int) {', `    /** La même, telle que l'écran doit la montrer. */
    private func lue(_ cle: String, _ pose: PoseHumalis?, _ source: SourceHumalis?) async -> Lue? {
        await lue(cle).map { Lue(valeur: EnvoisDesSources.commun.retoucher($0.valeur, pose, cle, source, $0.lueA), lueA: $0.lueA) }
    }

    private func garder(_ cle: String, _ valeur: ValeurHumalis, _ partie: Int, _ lueA: Date) {`);
  t = c(t, '    private init() { Session.commun.quandSessionFermee.append { LecturesGardees.commun.toutOublier() } }', '    private init() {\n        Session.commun.quandSessionFermee.append { LecturesGardees.commun.toutOublier() }\n        EnvoisDesSources.commun.muet = { LecturesGardees.commun.attendu }\n    }');
  t = c(t, 'let lue = Lue(valeur: valeur, lueA: Date())', 'let lue = Lue(valeur: valeur, lueA: lueA)');
  t = c(t, 'garder(cle, lue, partie)', 'garder(cle, lue, partie, demandeeA)');
  t = c(t, '            let lue = try await Serveur.commun.appel(adresse, comme: ValeurHumalis.self, id: id, source: source, filtres: filtres, dans: dans, suivi: {', '            try await EnvoisDesSources.commun.avantDeLire(source)\n            demandeeA = Date()\n            let lue = try await Serveur.commun.appel(adresse, comme: ValeurHumalis.self, id: id, source: source, filtres: filtres, dans: dans, suivi: {');
  t = c(t, '_ suivi: Suivi?) async throws -> ValeurHumalis? {\n', '_ suivi: Suivi?, _ pose: PoseHumalis? = nil) async throws -> ValeurHumalis? {\n        var demandeeA = Date()\n');
  t = c(t, '            return lue\n        } catch {\n            if let cle, retiree(error)', '            return lue.map { EnvoisDesSources.commun.retoucher($0, pose, cle ?? "", source, demandeeA) }\n        } catch {\n            if let cle, retiree(error)');
  t = c(t, '        guard moment else { interrompu = true; return rendre(gardee?.valeur) }\n', '        guard moment else { interrompu = true; return rendre(gardee?.valeur) }\n        // Ce qui attend part d\'abord.\n        guard (try? await EnvoisDesSources.commun.avantDeLire(source)) != nil else { interrompu = true; return rendre(gardee?.valeur) }\n        let demandeeA = Date()\n');
  t = c(t, 'try await demander(cle, adresse, id, source, filtres, dans, suivi).flatMap', 'try await demander(cle, adresse, id, source, filtres, dans, suivi, pose).flatMap');
  t = c(t, 'let gardee = await lue(cle), let valeur', 'let gardee = await lue(cle, pose, source), let valeur');
  t = c(t, 'let gardee = await tout.lue(cle), let valeur', 'let gardee = await tout.lue(cle, pose, source), let valeur');
  t = c(t, 'try await appel(adresse, comme: type, id: id', 'try await appel(adresse, comme: type, pose: pose, id: id');
  t = c(t, 'try await tout.appel(adresse, comme: type, id: id', 'try await tout.appel(adresse, comme: type, pose: pose, id: id');
  t = c(t, 'try await lireOuEchouer(genre, adresse, comme: type, id: id', 'try await lireOuEchouer(genre, adresse, comme: type, pose: pose, id: id');
  t = c(t, 'private func redemander(_ cle: String,', 'private func redemander(_ pose: PoseHumalis?, _ cle: String,');
  t = c(t, 'await redemander(cle,', 'await redemander(pose, cle,');
  t = c(t, 'try await tout.demander(cle, adresse, id, source, filtres, dans) {', 'try await tout.demander(cle, adresse, id, source, filtres, dans, {');
  t = c(t, 'introuvable = $0.message } }\n                return Retour(valeur: lue', 'introuvable = $0.message } }, pose)\n                return Retour(valeur: lue');
  // Après un refus, les lectures du chargement se refont.
  t = c(t, '            neuves = []\n            perdues = []\n        }\n', `            neuves = []
            perdues = []
            faites = []
            EnvoisDesSources.commun.suivre(self) { [weak self] in await self?.relireApresRefus() }
        }

${LECTURES_FAITES_SWIFT}`);
  return c(t, '            let cle = tout.cle(adresse, id, source, filtres, dans)\n            guard let cle, let gardee', '            let cle = tout.cle(adresse, id, source, filtres, dans)\n            if let cle, !rejeu { retenir(genre, cle, plusTard) { [weak self] in await self?.redemander(pose, cle, adresse, id, source, filtres, dans) ?? Retour() } }\n            guard let cle, let gardee');
}
