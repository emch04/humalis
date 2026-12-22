/** Une réponse reçue peu à peu sur iPhone, iPad et Mac : ajouté à Serveur.swift quand une page s'en sert (règles : commun/suites-recues.ts). */
import { PAS_DU_JSON } from '../commun/reponses-source.js';
import { SILENCE_DE_SUITE, SUITE_INTERROMPUE, SUITE_TROP_LONGUE } from '../commun/suites-recues.js';

export const SUITES_SWIFT = String.raw`
/** Une réponse reçue peu à peu, et de quoi la couper, même avant sa première ligne. */
private final class ReponseOuverteHumalis: RedirectionsSuresHumalis, @unchecked Sendable {
    private let verrou = NSLock()
    private var tache: URLSessionTask?
    private var coupee = false

    var arretee: Bool { verrou.withLock { coupee } }

    func arreter() {
        let enCours = verrou.withLock { () -> URLSessionTask? in
            coupee = true
            return tache
        }
        enCours?.cancel()
    }

    func urlSession(_ session: URLSession, didCreateTask task: URLSessionTask) {
        let dejaCoupee = verrou.withLock { () -> Bool in
            tache = task
            return coupee
        }
        if dejaCoupee { task.cancel() }
    }
}

/** Les réponses qu'une page (ou un composant) reçoit encore : elles se ferment avec elle. */
@MainActor final class ReponsesOuvertesHumalis {
    private static var toutes: [ReponseOuverteHumalis] = []
    private static var avecSession: [ReponseOuverteHumalis] = []
    private var ouvertes: [ReponseOuverteHumalis] = []
    fileprivate var place: PlaceDePageHumalis?

    /** Page couverte : ce qui arrive attend son retour, dans l'ordre. */
    func a(_ place: PlaceDePageHumalis?) -> ReponsesOuvertesHumalis {
        self.place = place
        return self
    }

    /** « arreter la reponse ». */
    static func arreterTout() { for suite in toutes { suite.arreter() } }
    func arreter() { for suite in ouvertes { suite.arreter() } }

    fileprivate func ouvrir(deLaSession: Bool) -> ReponseOuverteHumalis {
        let suite = ReponseOuverteHumalis()
        if deLaSession {
            Self.avecSession.append(suite)
            // La session finie, ou celle d'un autre compte : ces réponses se ferment sans attendre leur prochaine ligne.
            Session.commun.fermerLesReponses = { for suite in Self.avecSession { suite.arreter() } }
        }
        ouvertes.append(suite)
        Self.toutes.append(suite)
        return suite
    }

    fileprivate func fermer(_ suite: ReponseOuverteHumalis) {
        suite.arreter()
        ouvertes.removeAll { $0 === suite }
        Self.toutes.removeAll { $0 === suite }
        Self.avecSession.removeAll { $0 === suite }
    }
}

/** Une ligne reçue, et la fiche qu'elle finit ; une ligne illisible est sautée. */
private struct LecteurDeSuiteHumalis {
    let enEvenements: Bool
    private var garde = ""
    init(enEvenements: Bool) { self.enEvenements = enEvenements }

    private func fiche(_ texte: String) -> ValeurHumalis? {
        guard let lue = try? JSONDecoder().decode(ValeurHumalis.self, from: Data(texte.utf8)), case .fiche = lue else { return nil }
        return lue
    }

    mutating func lire(_ ligne: String) -> ValeurHumalis? {
        guard enEvenements else { return fiche(ligne) }
        guard ligne.hasPrefix("data:") else {
            garde = ""
            return nil
        }
        let texte = String(ligne.dropFirst(5).drop { $0 == " " })
        // Une fiche écrite sur plusieurs lignes ; ce qui n'en commence pas une (« ping », « [DONE] ») n'attend pas de suite.
        garde = garde.isEmpty ? texte : garde + "\n" + texte
        let lue = fiche(garde)
        if lue != nil || !garde.hasPrefix("{") { garde = "" }
        return lue
    }
}

extension Serveur {
    /** Ouvre la réponse : ses en-têtes sont arrivés, ses lignes restent à lire. */
    private func ouvrirSuite(_ requete: URLRequest, _ suite: ReponseOuverteHumalis) async throws -> (URLSession.AsyncBytes, HTTPURLResponse) {
        do {
            let (flux, reponse) = try await sessionReseau.bytes(for: requete, delegate: suite)
            guard let http = reponse as? HTTPURLResponse else { throw ErreurHumalis.refus(pasDeReponse) }
            return (flux, http)
        } catch let erreur as ErreurHumalis {
            throw erreur
        } catch {
            if suite.arretee || Task.isCancelled { throw CancellationError() }
            let coupures: [URLError.Code] = [.notConnectedToInternet, .cannotConnectToHost, .cannotFindHost, .dnsLookupFailed, .dataNotAllowed, .internationalRoamingOff, .timedOut, .networkConnectionLost]
            if let coupure = error as? URLError, coupures.contains(coupure.code) { throw ErreurHumalis.sansReseau }
            throw ErreurHumalis.refus(pasDeReponse)
        }
    }

    /**
     * « … et recevoir chaque evenement : » : le bloc se joue à chaque fiche, dans l'ordre. « arreter la reponse », la page
     * quittée ou un autre compte ferment la connexion sans erreur. Rien n'est jamais renvoyé tout seul.
     */
    func recevoirOuEchouer<T: Decodable>(_ adresse: String, comme type: T.Type, envoi: [String: ValeurHumalis], source: SourceHumalis, filtres: [(String, String)] = [], page: ReponsesOuvertesHumalis, tantQue: @MainActor () -> Bool = { true }, _ surFiche: @MainActor (T) async throws -> Void) async throws {
        var r = try requete(adresse, methode: "POST", id: nil, envoi: envoi, source: source, filtres: filtres)
        r.timeoutInterval = Swift.max(${SILENCE_DE_SUITE / 1000}, source.delai / 1000)
        if !source.entetes.contains(where: { $0.0.lowercased() == "accept" }) { r.setValue("application/x-ndjson, text/event-stream, application/json", forHTTPHeaderField: "Accept") }
        if source.session { r = await identifiee(r) }
        let suite = page.ouvrir(deLaSession: source.session && Session.commun.jeton != nil)
        defer { page.fermer(suite) }
        let compte = source.session ? Session.commun.compteGarde : nil
        func finie() -> Bool { suite.arretee || Task.isCancelled || (compte != nil && Session.commun.compteGarde != compte) }
        let depuis = PreuveRecenteHumalis.commun.combien
        let flux: URLSession.AsyncBytes, http: HTTPURLResponse
        do {
            var lue = try await ouvrirSuite(r, suite)
            var refusee = Data()
            if lue.1.statusCode == 401, source.session {
                refusee = try await debutDuFluxHumalis(lue.0)
                if let jeton = try await jetonNeuf(r, refusee, source: source) {
                    r.setValue("Bearer \(jeton)", forHTTPHeaderField: "Authorization")
                    lue = try await ouvrirSuite(r, suite)
                    refusee = Data()
                }
            }
            if !(200..<300).contains(lue.1.statusCode) {
                var corps = refusee.isEmpty ? try await debutDuFluxHumalis(lue.0) : refusee
                guard PreuveRecenteHumalis.commun.demandee(corps, lue.1, source: source) else { throw await refusDe(corps, code: lue.1.statusCode, source: source) }
                try await PreuveRecenteHumalis.commun.assurer(depuis: depuis)
                lue = try await ouvrirSuite(r, suite)
                if !(200..<300).contains(lue.1.statusCode) {
                    corps = try await debutDuFluxHumalis(lue.0)
                    throw await refusDe(corps, code: lue.1.statusCode, source: source)
                }
            }
            (flux, http) = lue
        } catch let erreur as ErreurHumalis {
            if finie() { return }
            throw erreur
        } catch {
            if finie() { return }
            throw ErreurHumalis.refus(pasDeReponse)
        }
        var lecteur = LecteurDeSuiteHumalis(enEvenements: (http.value(forHTTPHeaderField: "Content-Type") ?? "").lowercased().contains("text/event-stream"))
        var lues = 0, illisibles = 0, duBloc = false
        do {
            for try await ligne in LignesBorneesHumalis(flux: flux, tropLong: "${SUITE_TROP_LONGUE}") {
                if finie() { return }
                guard let fiche = lecteur.lire(ligne) else {
                    if !ligne.allSatisfy(\.isWhitespace) { illisibles += 1 }
                    continue
                }
                lues += 1
                guard let recue = Serveur.decoder(source.noms.recus(fiche), T.self) else { continue }
                await page.place?.devant()
                if finie() { return }
                duBloc = true
                try await surFiche(recue)
                duBloc = false
                // Un envoi du bloc est refusé : l'événement s'arrête, la réponse aussi.
                if finie() || !tantQue() { return }
            }
        } catch {
            // « refuser … » dans le bloc : l'erreur est celle de la page.
            if duBloc || error is ErreurHumalis { throw error }
            if finie() { return }
            throw ErreurHumalis.refus("${SUITE_INTERROMPUE}")
        }
        if lues == 0 && illisibles > 0 { throw ErreurHumalis.refus("${PAS_DU_JSON}") }
    }

    /** La même, hors de « essayer » : vrai si la suite de l'événement continue ; sinon un message s'affiche. */
    func recevoir<T: Decodable>(_ adresse: String, comme type: T.Type, envoi: [String: ValeurHumalis], source: SourceHumalis, filtres: [(String, String)] = [], page: ReponsesOuvertesHumalis, tantQue: @MainActor () -> Bool = { true }, _ surFiche: @MainActor (T) async throws -> Void) async -> Bool {
        await tenter { try await recevoirOuEchouer(adresse, comme: type, envoi: envoi, source: source, filtres: filtres, page: page, tantQue: tantQue, surFiche) } != nil
    }
}
`;
