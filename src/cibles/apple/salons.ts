/**
 * Le multijoueur sur iPhone, iPad et Mac : Humalis/Salons.swift. Le même comportement que le module
 * JavaScript du moteur (src/cibles/commun/salons-js.ts) : une connexion à la fois (URLSessionWebSocketTask), la
 * reprise après une coupure, la file des événements jusqu'à l'accusé du serveur, et le lissage des autres joueurs
 * (src/cibles/commun/salons-interpolation.ts, recopié ici).
 */
import type { TypeValeur } from '../../ri/types.js';

/** Une fiche de valeurs par défaut (0, "", faux, [], fiches) : un champ partagé pas encore reçu se lit quand même. */
export function defautsSwift(type: TypeValeur | undefined): string {
  if (!type || type.genre !== 'fiche') return '.fiche([:])';
  const champ = (t: TypeValeur): string => {
    switch (t.genre) {
      case 'nombre': return '.nombre(0)';
      case 'texte': return '.texte("")';
      case 'booleen': return '.booleen(false)';
      case 'liste': return '.liste([])';
      case 'fiche': return defautsSwift(t);
      default: return '.rien';
    }
  };
  return `.fiche([${type.champs.map((c) => `${JSON.stringify(c.nom)}: ${champ(c.type)}`).join(', ') || ':'}])`;
}

export const SALONS_SWIFT = String.raw`// Produit par Humalis : les salons du multijoueur, servis par le serveur Humalis (/humalis/salons/<nom>).
import Foundation
import Observation

/** Un événement reçu du salon : son nom, sa fiche, son expéditeur (« serveur » quand c'est le serveur). */
struct EvenementSalonHumalis: Sendable {
    let nom: String
    let donnees: ValeurHumalis
    let expediteur: String
}

@MainActor @Observable final class SalonHumalis {
    static let partage = SalonHumalis()

    /** Faux avant l'entrée, pendant une reconnexion, après « quitter le salon ». */
    private(set) var connecte = false
    /** Change à chaque état reçu : une vue qui lit les joueurs se redessine. */
    private(set) var tic = 0
    /** Le code du salon où l'on est (6 caractères). */
    private(set) var code = ""
    /** Dans « quand un evenement … arrive » : la fiche reçue et son expéditeur. */
    @ObservationIgnored private(set) var evenement: ValeurHumalis = .fiche([:])
    @ObservationIgnored private(set) var expediteur = ""

    private static let retard = 100.0
    private static let remontee = 0.5
    private static let tailleEtat = 4 * 1024
    private static let tailleEvenement = 16 * 1024
    private static let relances: [Double] = [0.5, 1, 2]
    private static let definitifs: Set<Int> = [1008, 1009, 4001, 4002, 4003, 4004, 4005]

    @ObservationIgnored private let session = URLSession(configuration: .default)
    @ObservationIgnored private var tache: URLSessionWebSocketTask?
    @ObservationIgnored private var nom: String?
    @ObservationIgnored private var jeton: String?
    @ObservationIgnored private var cadence = 20
    @ObservationIgnored private var refus: String?
    @ObservationIgnored private var attente: CheckedContinuation<Void, Error>?
    @ObservationIgnored private var fini = true
    @ObservationIgnored private var recu = 0
    @ObservationIgnored private var numero = 0
    @ObservationIgnored private var file: [(s: Int, texte: String)] = []
    @ObservationIgnored private var etatPartage: String?
    @ObservationIgnored private var dernierPartage = ""
    @ObservationIgnored private var dernierEnvoi = 0.0
    @ObservationIgnored private var essais = 0
    @ObservationIgnored private var decalage = Double.infinity
    @ObservationIgnored private var affiche = -Double.infinity
    @ObservationIgnored private var tampons: [String: [(h: Double, d: [String: ValeurHumalis])]] = [:]
    @ObservationIgnored private var infos: [String: [String: ValeurHumalis]] = [:]
    @ObservationIgnored private var ordre: [String] = []
    @ObservationIgnored private var envoi: Task<Void, Never>?
    @ObservationIgnored private var relance: Task<Void, Never>?
    @ObservationIgnored private var abonnes: [UUID: AsyncStream<EvenementSalonHumalis>.Continuation] = [:]
    @ObservationIgnored private var brancheSession = false

    private static func maintenant() -> Double { Date().timeIntervalSince1970 * 1000 }

    /** Entre deux états : x, y, z au prorata du temps, rotation par le plus court chemin ; le reste, l'état d'avant. */
    static func interpoler(_ e: [(h: Double, d: [String: ValeurHumalis])], _ t: Double) -> [String: ValeurHumalis] {
        if e.isEmpty { return [:] }
        var i = e.count - 1
        while i >= 0 && e[i].h > t { i -= 1 }
        if i < 0 { return e[0].d }
        let a = e[i]
        guard i + 1 < e.count, e[i + 1].h > a.h else { return a.d }
        let b = e[i + 1]
        let f = (t - a.h) / (b.h - a.h)
        var r = a.d
        for cle in ["x", "y", "z"] {
            if case .nombre(let va)? = a.d[cle], case .nombre(let vb)? = b.d[cle] { r[cle] = .nombre(va + (vb - va) * f) }
        }
        if case .nombre(let ra)? = a.d["rotation"], case .nombre(let rb)? = b.d["rotation"] {
            let ecart = ((rb - ra).truncatingRemainder(dividingBy: 360) + 540).truncatingRemainder(dividingBy: 360) - 180
            r["rotation"] = .nombre(ra + ecart * f)
        }
        return r
    }

    private func adresse(_ nom: String) -> URL? {
        guard !nom.isEmpty, !nom.contains("\0"), !nom.contains("/"), !nom.contains("\\"), nom != ".", nom != ".." else { return nil }
        var base = Serveur.base
        if base.hasPrefix("https://") { base = "wss://" + base.dropFirst(8) } else if base.hasPrefix("http://") { base = "ws://" + base.dropFirst(7) }
        let permis = CharacterSet.urlPathAllowed.subtracting(CharacterSet(charactersIn: "/\\"))
        guard let segment = nom.addingPercentEncoding(withAllowedCharacters: permis), segment != ".", segment != ".." else { return nil }
        return URL(string: base + "/humalis/salons/" + segment)
    }

    private func texte(_ valeur: ValeurHumalis) -> String {
        (try? JSONEncoder().encode(valeur)).map { String(decoding: $0, as: UTF8.self) } ?? "{}"
    }

    private func envoyerTexte(_ texte: String) {
        guard let tache, jeton != nil else { return }
        tache.send(.string(texte)) { _ in }
    }

    private func remettre() {
        envoi?.cancel()
        relance?.cancel()
        envoi = nil
        relance = nil
        tache = nil
        jeton = nil
        code = ""
        refus = nil
        recu = 0
        numero = 0
        file = []
        etatPartage = nil
        dernierPartage = ""
        essais = 0
        decalage = .infinity
        affiche = -.infinity
        tampons = [:]
        infos = [:]
        ordre = []
        connecte = false
        tic += 1
    }

    private func ouvrir(_ demande: [String: ValeurHumalis]) {
        guard let nom, let url = adresse(nom) else { return }
        var requete = URLRequest(url: url)
        requete.setValue("1", forHTTPHeaderField: "x-humalis-mobile")
        if let jeton = Session.commun.jeton { requete.setValue("Bearer \(jeton)", forHTTPHeaderField: "Authorization") }
        let t = session.webSocketTask(with: requete)
        tache = t
        t.resume()
        var entree = demande
        entree["t"] = .texte("entrer")
        t.send(.string(texte(.fiche(entree)))) { _ in }
        Task { await self.lire(t) }
    }

    private func lire(_ t: URLSessionWebSocketTask) async {
        while true {
            do {
                let message = try await t.receive()
                guard t === tache else { return }
                if case .string(let s) = message, let donnees = s.data(using: .utf8), let m = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees) { recevoir(m) }
            } catch {
                guard t === tache else { return }
                fermeture(t, code: t.closeCode.rawValue, raison: t.closeReason.map { String(decoding: $0, as: UTF8.self) } ?? "")
                return
            }
        }
    }

    private func accuser(_ a: ValeurHumalis) {
        if case .nombre(let n) = a { file.removeAll { Double($0.s) <= n } }
    }

    private func recevoir(_ m: ValeurHumalis) {
        switch m["t"].enTexte {
        case "entre":
            jeton = m["jeton"].enTexte
            code = m["code"].enTexte
            cadence = max(1, Int(m["cadence"].enNombre))
            essais = 0
            if recu == 0 { recu = Int(m["s"].enNombre) }
            accuser(m["a"])
            for ev in file { tache?.send(.string(ev.texte)) { _ in } }
            connecte = true
            envoi?.cancel()
            let pas = UInt64(1_000_000_000 / cadence)
            envoi = Task { [weak self] in
                while !Task.isCancelled {
                    try? await Task.sleep(nanoseconds: pas)
                    self?.envoyerEtat()
                }
            }
            if let attente { self.attente = nil; attente.resume() }
        case "etats":
            let h = m["h"].enNombre
            let ecart = SalonHumalis.maintenant() - h
            decalage = ecart < decalage ? ecart : min(ecart, decalage + SalonHumalis.remontee)
            var presents: [String] = []
            if case .liste(let joueurs) = m["j"] {
                for j in joueurs {
                    let id = j["id"].enTexte
                    presents.append(id)
                    var tampon = tampons[id] ?? []
                    if case .fiche(let d) = j["d"] { tampon.append((h: h, d: d)) } else { tampon.append((h: h, d: [:])) }
                    if tampon.count > 64 { tampon.removeFirst(tampon.count - 64) }
                    tampons[id] = tampon
                    infos[id] = ["id": .texte(id), "nom": j["nom"], "latence": j["latence"], "connecte": j["connecte"]]
                }
            }
            for id in infos.keys where !presents.contains(id) { infos[id] = nil; tampons[id] = nil }
            ordre = presents
            accuser(m["a"])
            tic += 1
        case "ev":
            let s = Int(m["s"].enNombre)
            guard s > recu else { return }
            recu = s
            let ev = EvenementSalonHumalis(nom: m["n"].enTexte, donnees: m["d"], expediteur: m["de"].enTexte)
            for abonne in abonnes.values { abonne.yield(ev) }
        case "ping":
            envoyerTexte(texte(.fiche(["t": .texte("pong"), "h": m["h"]])))
        case "refus":
            refus = m["raison"].enTexte
        default:
            break
        }
    }

    private func fermeture(_ t: URLSessionWebSocketTask, code: Int, raison: String) {
        guard t === tache else { return }
        tache = nil
        connecte = false
        let definitif = fini || refus != nil || SalonHumalis.definitifs.contains(code) || jeton == nil
        if definitif {
            let message = refus ?? (jeton != nil ? (raison.isEmpty ? "le salon a fermé la connexion" : raison) : "le serveur des salons ne répond pas")
            let attente = self.attente
            self.attente = nil
            remettre()
            nom = nil
            fini = true
            attente?.resume(throwing: ErreurHumalis.refus(message))
            return
        }
        // Une coupure : on revient avec le jeton, 0,5 s puis 1 s, 2 s, puis toutes les 5 s (le serveur garde la place 15 s).
        let delai = essais < SalonHumalis.relances.count ? SalonHumalis.relances[essais] : 5
        essais += 1
        relance = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(delai * 1_000_000_000))
            guard let self, !Task.isCancelled, let jeton = self.jeton else { return }
            self.ouvrir(["reprise": .fiche(["jeton": .texte(jeton), "recu": .nombre(Double(self.recu))])])
        }
    }

    private func envoyerEtat() {
        guard let etat = etatPartage else { return }
        let t = SalonHumalis.maintenant()
        if etat == dernierPartage && t - dernierEnvoi < 1000 { return }
        dernierPartage = etat
        dernierEnvoi = t
        envoyerTexte("{\"t\":\"etat\",\"d\":" + etat + "}")
    }

    private func entrer(_ nom: String, _ demande: [String: ValeurHumalis]) async throws {
        if !brancheSession {
            brancheSession = true
            Session.commun.quandSessionFermee.append { SalonHumalis.partage.quitter() }
        }
        if self.nom != nil { quitter() }
        self.nom = nom
        fini = false
        try await withCheckedThrowingContinuation { (suite: CheckedContinuation<Void, Error>) in
            attente = suite
            ouvrir(demande)
        }
    }

    /** « rejoindre le salon "circuit" » (le premier salon ouvert qui a de la place), « … avec code c ». */
    func rejoindre(_ nom: String, code: String? = nil) async throws {
        try await entrer(nom, code.map { ["mode": .texte("code"), "code": .texte($0)] } ?? ["mode": .texte("ouvert")])
    }

    /** « creer un salon "circuit" dans c » : un salon privé ; son code se lit ensuite dans « code ». */
    func creer(_ nom: String) async throws {
        try await entrer(nom, ["mode": .texte("creer")])
    }

    /** Hors d'un « essayer » : un échec se montre en message plutôt que d'arrêter l'application. */
    func rejoindreOuDire(_ nom: String, code: String? = nil) async {
        do { try await rejoindre(nom, code: code) } catch { Messages.commun.afficher(raisonDe(error), .erreur) }
    }

    func creerOuDire(_ nom: String) async {
        do { try await creer(nom) } catch { Messages.commun.afficher(raisonDe(error), .erreur) }
    }

    func quitter() {
        guard nom != nil else { return }
        fini = true
        let t = tache
        if let t, jeton != nil { t.send(.string("{\"t\":\"quitter\"}")) { _ in t.cancel(with: .normalClosure, reason: nil) } } else { t?.cancel(with: .normalClosure, reason: nil) }
        remettre()
        nom = nil
    }

    /** « partager v avec le salon » : la dernière fiche part à la cadence du salon. */
    func partager<T: Encodable>(_ valeur: T) throws {
        guard nom != nil else { throw ErreurHumalis.refus("« partager … avec le salon » : rejoignez un salon d'abord.") }
        let v = ValeurHumalis(valeur)
        guard case .fiche = v else { throw ErreurHumalis.refus("« partager … avec le salon » attend une fiche.") }
        let t = texte(v)
        guard t.utf8.count <= SalonHumalis.tailleEtat else { throw ErreurHumalis.refus("la fiche partagée dépasse 4 Kio : partagez seulement ce que les autres doivent voir.") }
        etatPartage = t
    }

    /** « envoyer evenement "x" avec v au salon » : fiable et dans l'ordre (gardé jusqu'à l'accusé du serveur). */
    func envoyer(_ nomEvenement: String, _ valeur: ValeurHumalis = .fiche([:])) throws {
        guard nom != nil else { throw ErreurHumalis.refus("« envoyer evenement … au salon » : rejoignez un salon d'abord.") }
        numero += 1
        let t = texte(.fiche(["t": .texte("ev"), "n": .texte(nomEvenement), "d": valeur, "s": .nombre(Double(numero))]))
        guard t.utf8.count <= SalonHumalis.tailleEvenement else { throw ErreurHumalis.refus("l'événement « \(nomEvenement) » dépasse 16 Kio.") }
        file.append((s: numero, texte: t))
        envoyerTexte(t)
    }

    /** Les autres joueurs, lissés à l'instant affiché ; chaque fiche complétée par ses valeurs par défaut. */
    func joueurs<T: Decodable>(_ type: T.Type, defauts: ValeurHumalis = .fiche([:])) -> [T] {
        _ = tic
        guard decalage.isFinite else { return [] }
        affiche = max(affiche, SalonHumalis.maintenant() - decalage - SalonHumalis.retard)
        let t = affiche
        var base: [String: ValeurHumalis] = [:]
        if case .fiche(let d) = defauts { base = d }
        let liste: [ValeurHumalis] = ordre.compactMap { id in
            guard let info = infos[id] else { return nil }
            var tampon = tampons[id] ?? []
            while tampon.count > 2 && tampon[1].h <= t - 1000 { tampon.removeFirst() }
            tampons[id] = tampon
            return .fiche(base.merging(SalonHumalis.interpoler(tampon, t)) { _, nouveau in nouveau }.merging(info) { _, nouveau in nouveau })
        }
        if T.self == ValeurHumalis.self { return liste as! [T] }
        return (try? JSONDecoder().decode([T].self, from: JSONEncoder().encode(liste))) ?? []
    }

    /** Les événements reçus, tant que la page qui les écoute est ouverte. */
    func evenements() -> AsyncStream<EvenementSalonHumalis> {
        let id = UUID()
        let (flux, suite) = AsyncStream.makeStream(of: EvenementSalonHumalis.self)
        abonnes[id] = suite
        suite.onTermination = { _ in Task { @MainActor in SalonHumalis.partage.abonnes[id] = nil } }
        return flux
    }

    /** Avant chaque gestionnaire : la fiche et l'expéditeur qu'il lit. */
    func recevant(_ ev: EvenementSalonHumalis) {
        evenement = ev.donnees
        expediteur = ev.expediteur
    }
}
`;
