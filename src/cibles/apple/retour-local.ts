import { BALISE_GENERATEUR } from '../commun/signature.js';

/**
 * « se connecter avec google » sur Mac : la connexion d'une application installée (RFC 8252). Le navigateur du système s'ouvre
 * sur la page de Google ; Google rend un code sur une écoute locale (127.0.0.1, un port libre choisi par le système), avec un
 * défi PKCE et un « state » tirés au hasard. Le code part au serveur, qui l'échange et vérifie le jeton. Rien n'est journalisé.
 */
export const RETOUR_LOCAL_SWIFT = String.raw`/** La page de Google dans le navigateur du système, et le code qu'elle rend à l'application sur 127.0.0.1. */
final class RetourLocalHumalis: @unchecked Sendable {
    struct Rendu: Sendable { let code: String, preuve: String, retour: String, nonce: String }

    /** Le navigateur du système (les essais en passent un faux). */
    nonisolated(unsafe) static var ouvrir: @Sendable (URL) async -> Bool = { adresse in await MainActor.run { NSWorkspace.shared.open(adresse) } }
    /** Au-delà, rien ne part : la personne a fermé la page, ou ne l'a pas terminée. */
    nonisolated(unsafe) static var delai: Double = 300
    @MainActor private static var enCours: RetourLocalHumalis?

    private let file = DispatchQueue(label: "humalis.retour-local")
    private let preuve = RetourLocalHumalis.aleatoire(32), etat = RetourLocalHumalis.aleatoire(32), nonce = RetourLocalHumalis.aleatoire(32)
    // Lus et changés sur « file » seulement.
    private var ecoute: NWListener?
    private var retour = ""
    private var suite: CheckedContinuation<Rendu, any Error>?

    /** Une seule connexion à la fois : la relancer abandonne la précédente. */
    @MainActor static func code(identifiant: String, avecNonce: Bool = true) async throws -> Rendu {
        enCours?.terminer(.failure(ErreurHumalis.refus("La connexion avec Google a été annulée.")))
        let connexion = RetourLocalHumalis()
        enCours = connexion
        defer { if enCours === connexion { enCours = nil } }
        return try await withTaskCancellationHandler {
            try await connexion.attendre(identifiant, avecNonce)
        } onCancel: { connexion.terminer(.failure(CancellationError())) }
    }

    private static func aleatoire(_ combien: Int) -> String {
        var hasard = SystemRandomNumberGenerator()
        return base64url(Data((0..<combien).map { _ in UInt8.random(in: .min ... .max, using: &hasard) }))
    }

    private static func base64url(_ octets: Data) -> String {
        octets.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }

    private func attendre(_ identifiant: String, _ avecNonce: Bool) async throws -> Rendu {
        try await withCheckedThrowingContinuation { suite in
            file.async { [self] in
                self.suite = suite
                let ferme = ErreurHumalis.refus("Le navigateur n'a pas pu s'ouvrir pour la connexion avec Google.")
                let reglages = NWParameters.tcp
                reglages.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .any)
                guard let ecoute = try? NWListener(using: reglages) else { return self.finir(.failure(ferme)) }
                self.ecoute = ecoute
                ecoute.newConnectionHandler = { [weak self] in self?.recevoir($0) }
                ecoute.stateUpdateHandler = { [weak self] suivi in
                    guard let self else { return }
                    switch suivi {
                    case .ready:
                        guard let port = self.ecoute?.port, port.rawValue != 0, self.retour.isEmpty else { return }
                        self.retour = "http://127.0.0.1:\(port.rawValue)"
                        guard let page = self.page(identifiant, avecNonce) else { return self.finir(.failure(ferme)) }
                        Task { if await !RetourLocalHumalis.ouvrir(page) { self.terminer(.failure(ferme)) } }
                    case .failed: self.finir(.failure(ferme))
                    default: break
                    }
                }
                ecoute.start(queue: self.file)
                self.file.asyncAfter(deadline: .now() + RetourLocalHumalis.delai) { [weak self] in
                    self?.finir(.failure(ErreurHumalis.refus("La connexion avec Google n'a pas abouti à temps (la fenêtre a peut-être été fermée) : rien n'est parti.")))
                }
            }
        }
    }

    private func page(_ identifiant: String, _ avecNonce: Bool) -> URL? {
        let defi = RetourLocalHumalis.base64url(Data(SHA256.hash(data: Data(preuve.utf8))))
        var adresse = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")
        adresse?.queryItems = [("client_id", identifiant), ("redirect_uri", retour), ("response_type", "code"), ("scope", "openid email profile"), ("code_challenge", defi), ("code_challenge_method", "S256"), ("state", etat), ("prompt", "select_account")].map { URLQueryItem(name: $0.0, value: $0.1) }
        if avecNonce { adresse?.queryItems?.append(URLQueryItem(name: "nonce", value: nonce)) }
        return adresse?.url
    }

    private func terminer(_ fin: Result<Rendu, any Error>) { file.async { [self] in finir(fin) } }

    private func finir(_ fin: Result<Rendu, any Error>) {
        suite?.resume(with: fin)
        suite = nil
        // Plus personne n'écoute ; la page de retour, elle, finit de partir.
        ecoute?.newConnectionHandler = nil
        ecoute?.cancel()
        ecoute = nil
    }

    /** Le premier retour qui porte notre « state ». Un autre programme, une page d'avant ou l'icône du site ne changent rien. */
    private func recevoir(_ connexion: NWConnection) {
        connexion.start(queue: file)
        file.asyncAfter(deadline: .now() + 10) { connexion.cancel() }
        lire(connexion, Data())
    }

    private func lire(_ connexion: NWConnection, _ deja: Data) {
        connexion.receive(minimumIncompleteLength: 1, maximumLength: 16_384) { octets, _, fini, erreur in
            let lus = deja + (octets ?? Data())
            guard lus.range(of: Data("\r\n\r\n".utf8)) != nil else {
                if erreur != nil || fini || lus.count > 16_384 { connexion.cancel() } else { self.lire(connexion, lus) }
                return
            }
            let mots = String(decoding: lus, as: UTF8.self).split(separator: "\r\n", maxSplits: 1)[0].split(separator: " ")
            guard mots.count >= 2, mots[0] == "GET", let demandee = URLComponents(string: "http://127.0.0.1" + mots[1]), demandee.path == "/" else { return self.repondre(connexion, "404 Not Found", nil) }
            let valeur = { (nom: String) in demandee.queryItems?.first { $0.name == nom }?.value?.replacingOccurrences(of: "+", with: " ") ?? "" }
            guard self.suite != nil, self.memes(valeur("state"), self.etat) else { return self.repondre(connexion, "400 Bad Request", "Cette page ne correspond à aucune connexion en cours. Revenez à l'application, puis recommencez.") }
            self.repondre(connexion, "200 OK", "Vous pouvez fermer cet onglet et revenir à l'application.")
            let erreur = valeur("error"), code = valeur("code")
            if !erreur.isEmpty { return self.finir(.failure(ErreurHumalis.refus(erreur == "access_denied" ? "La connexion avec Google a été annulée." : "Google a refusé la connexion."))) }
            guard !code.isEmpty else { return self.finir(.failure(ErreurHumalis.refus("Google a refusé la connexion."))) }
            self.finir(.success(Rendu(code: code, preuve: self.preuve, retour: self.retour, nonce: self.nonce)))
        }
    }

    /** Sans dire, par le temps de la réponse, où les deux textes diffèrent. */
    private func memes(_ recu: String, _ attendu: String) -> Bool {
        let a = Array(recu.utf8), b = Array(attendu.utf8)
        return a.count == b.count && zip(a, b).reduce(UInt8(0)) { $0 | ($1.0 ^ $1.1) } == 0
    }

    private func repondre(_ connexion: NWConnection, _ statut: String, _ message: String?) {
        let page = message.map { "<!doctype html><html lang=\"fr\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width\">${BALISE_GENERATEUR.replaceAll('"', '\\"')}<title>Connexion</title></head><body style=\"font-family:system-ui;margin:3em;color-scheme:light dark\"><p>\($0)</p></body></html>" } ?? ""
        let corps = Data(page.utf8)
        let tete = "HTTP/1.1 \(statut)\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: \(corps.count)\r\nCache-Control: no-store\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n"
        connexion.send(content: Data(tete.utf8) + corps, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in connexion.cancel() })
    }
}
`.trim();
