/**
 * Parler en direct avec une IA sur iPhone, iPad et Mac : Humalis/Voix.swift. Le même comportement que le module du web
 * (src/cibles/commun/voix-web.ts) : le protocole d'@astratra/live, une conversation à la fois, le micro demandé
 * d'abord. Le son passe par AVAudioEngine, avec l'annulation d'écho du système.
 * Humalis/Sons.swift suit les sons en cours (« un son joue », « arreter le son »).
 */
export const VOIX_SWIFT = String.raw`// Produit par Humalis : parler en direct avec une IA (protocole d'@astratra/live).
import AVFoundation
import Foundation
import Observation

/** Les calculs de la conversation, sans son ni réseau. */
enum CalculsVoixHumalis {
    static let microHz = 16_000.0
    static let voixHz = 24_000.0
    static let messageMax = 256 * 1024
    static let attenteMax = 300.0
    static let texteMax = 4000
    static let ecritMax = 2000
    static let ouvertureMax = 20.0
    static let seuilInterruption = 0.35

    static func niveau(_ sons: [Float]) -> Double {
        if sons.isEmpty { return 0 }
        let somme = sons.reduce(0.0) { $0 + Double($1) * Double($1) }
        return min(1, (somme / Double(sons.count)).squareRoot() * 5)
    }

    /**
     * Le micro entend la voix de l'IA. Pendant qu'elle parle, et un instant après, seul passe ce qui est nettement plus
     * fort (la personne qui lui coupe la parole) ; le reste part en silence. Sans annulation d'écho, tout part en silence.
     */
    static func filtrerEcho(_ sons: [Float], parle: Bool, depuisLaFin: Double, annulation: Bool) -> [Float] {
        if !parle && depuisLaFin >= (annulation ? 0.4 : 0.7) { return sons }
        return annulation && niveau(sons) >= seuilInterruption ? sons : [Float](repeating: 0, count: sons.count)
    }

    static func ramener(_ sons: [Float], de: Double, vers: Double) -> [Float] {
        if de == vers || sons.isEmpty { return sons }
        let n = Int((Double(sons.count) * vers / de).rounded())
        return (0..<n).map { i in
            let place = Double(i) * de / vers
            let gauche = min(Int(place), sons.count - 1)
            let part = Float(place - Double(gauche))
            return sons[gauche] * (1 - part) + sons[min(gauche + 1, sons.count - 1)] * part
        }
    }

    static func enTexte(_ sons: [Float]) -> String {
        var octets = Data(capacity: sons.count * 2)
        for son in sons {
            let v = max(-1, min(1, son.isFinite ? son : 0))
            let entier = UInt16(bitPattern: Int16((v * (v < 0 ? 32768 : 32767)).rounded()))
            octets.append(UInt8(entier & 255))
            octets.append(UInt8(entier >> 8))
        }
        return octets.base64EncodedString()
    }

    /** Un son reçu ; rien s'il est abîmé (il est alors sauté, sans arrêter la conversation). */
    static func enSons(_ texte: String) -> [Float]? {
        guard let octets = Data(base64Encoded: texte), !octets.isEmpty, octets.count % 2 == 0 else { return nil }
        let o = [UInt8](octets)
        return stride(from: 0, to: o.count, by: 2).map { Float(Int16(bitPattern: UInt16(o[$0]) | UInt16(o[$0 + 1]) << 8)) / 32768 }
    }

    /** La fin de ce qui est dit : au plus 320 caractères, coupés sur un mot. */
    static func finDuTexte(_ texte: String) -> String {
        let propre = texte.split(whereSeparator: \.isWhitespace).joined(separator: " ")
        if propre.count <= 320 { return propre }
        let fin = String(propre.suffix(320))
        if let espace = fin.firstIndex(of: " "), fin.distance(from: fin.startIndex, to: espace) < 37 { return "…" + fin[fin.index(after: espace)...] }
        return "…" + fin
    }

    /** Pourquoi la conversation finit : la raison du serveur d'abord, puis le code de fermeture. */
    static func fin(code: Int, raison: String, prete: Bool, horsLigne: Bool = false) -> String {
        switch raison {
        case "IDLE": return "silence"
        case "CALL_LIMIT": return "limite"
        case "QUOTA_EXHAUSTED", "DAILY_LIMIT", "GROUP_LIMIT": return "quota"
        case "": break
        default: return "indisponible"
        }
        if code == 1000 { return "raccroche" }
        if code == 1011 || (4000..<5000).contains(code) { return "indisponible" }
        return prete || horsLigne ? "reseau" : "indisponible"
    }
}

/** Le micro et la voix : le vrai moteur est plus bas ; un essai peut en donner un autre. */
@MainActor protocol MoteurVoixHumalis: AnyObject {
    /** Le système annule l'écho de la voix dans le micro. */
    var annulation: Bool { get }
    var parle: Bool { get }
    var niveauVoix: Double { get }
    /** Le micro ne revient plus (débranché, pris par une autre application). */
    var quandPerdu: (@MainActor () -> Void)? { get set }
    func demarrer(_ surMicro: @escaping @MainActor ([Float], Double) -> Void) async throws
    func jouer(_ sons: [Float], _ hz: Double)
    func vider()
    func arreter()
}

struct MicroRefuseHumalis: Error {}

/** « parler en direct avec … » : une seule conversation à la fois dans l'application. */
@MainActor @Observable final class ConversationHumalis {
    static let commune = ConversationHumalis()
    fileprivate(set) var microCoupe = false
    @ObservationIgnored private var enCours: EchangeHumalis?
    /** « partout » : couvrir ou quitter la page ne termine pas la conversation. */
    @ObservationIgnored private var suitLaPersonne = false
    var active: Bool { enCours.map { !$0.fini } ?? false }

    func parler(_ source: SourceHumalis, _ adresse: String, _ parametres: [(String, String)], partout: Bool = false, activite: (debut: @MainActor () -> Void, fin: @MainActor () -> Void)? = nil, moteur: MoteurVoixHumalis? = nil, surEtat: @escaping @MainActor (ValeurHumalis) -> Void) {
        if active { return }
        suitLaPersonne = partout
        microCoupe = false
        enCours = EchangeHumalis(source: source, adresse: adresse, parametres: parametres, moteur: moteur ?? SonDirectHumalis(), activite: activite, surEtat: surEtat)
    }
    func raccrocher() { enCours?.terminer("raccroche") }
    func raccrocherAvecLaPage() { if !suitLaPersonne { raccrocher() } }
    func ecrire(_ texte: String) { enCours?.ecrire(texte) }
    func couperMicro() { enCours?.micro(coupe: true) }
    func activerMicro() { enCours?.micro(coupe: false) }
    func couperParole() { enCours?.couperParole() }
}

@MainActor final class EchangeHumalis {
    private let source: SourceHumalis
    private let adresse: String
    private let parametres: [(String, String)]
    private let moteur: MoteurVoixHumalis
    private let surEtat: @MainActor (ValeurHumalis) -> Void
    /** L'activité en direct (écran verrouillé, îlot dynamique) commence quand l'appel est ouvert, et finit avec lui. */
    private var activite: (debut: @MainActor () -> Void, fin: @MainActor () -> Void)?
    private var etat = "connexion", entendu = "", dit = "", niveau = 0.0, duree = 0.0, fin = ""
    private var depuis: Double?
    private var publie: [String: ValeurHumalis] = [:]
    private var tache: URLSessionWebSocketTask?
    private var prete = false, muet = false, ignorer = false, renouvelee = false
    private var raison = ""
    private var finParole = -Double.infinity
    private var niveauMicro = 0.0
    private var texteEntendu = "", texteDit = ""
    private var nouvelEntendu = true, nouveauDit = true
    private var tic: Task<Void, Never>?
    var fini: Bool { fin != "" }

    init(source: SourceHumalis, adresse: String, parametres: [(String, String)], moteur: MoteurVoixHumalis, activite: (debut: @MainActor () -> Void, fin: @MainActor () -> Void)? = nil, surEtat: @escaping @MainActor (ValeurHumalis) -> Void) {
        self.source = source
        self.adresse = adresse
        self.parametres = parametres
        self.moteur = moteur
        self.activite = activite
        self.surEtat = surEtat
        moteur.quandPerdu = { [weak self] in self?.terminer("indisponible") }
        publier()
        tic = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .milliseconds(100))
                guard let self, !self.fini else { return }
                self.battre()
            }
        }
        Task { [weak self] in
            guard let self else { return }
            do {
                try await moteur.demarrer { [weak self] sons, hz in self?.surMicro(sons, hz) }
                if self.fini { moteur.arreter(); return }
                await self.ouvrir()
            } catch {
                self.terminer(error is MicroRefuseHumalis ? "micro refuse" : "indisponible")
            }
        }
    }

    private static func maintenant() -> Double { ProcessInfo.processInfo.systemUptime }

    private func publier() {
        let fiche: [String: ValeurHumalis] = ["etat": .texte(etat), "entendu": .texte(entendu), "dit": .texte(dit), "niveau": .nombre(niveau), "duree": .nombre(duree), "fin": .texte(fin)]
        if fiche == publie { return }
        publie = fiche
        surEtat(.fiche(fiche))
    }

    /** Les secondes entières depuis l'ouverture. */
    private func compter() { if let depuis { duree = (Self.maintenant() - depuis).rounded(.down) } }

    private func voix() -> String { moteur.parle ? "parle" : "ecoute" }

    private func battre() {
        if !prete {
            // L'attente compte à partir de la demande du micro acceptée : la question du système peut durer.
            if tache != nil, ouverteA.map({ Self.maintenant() - $0 > CalculsVoixHumalis.ouvertureMax }) ?? false { terminer("indisponible") }
            return
        }
        // La conversation est celle d'une personne : elle ne survit pas à sa connexion.
        if partie != nil, Session.commun.jeton == nil { return terminer("raccroche") }
        if etat == "ecoute" || etat == "parle" { etat = voix() }
        niveau = ((etat == "parle" ? moteur.niveauVoix : muet ? 0 : niveauMicro) * 100).rounded() / 100
        niveauMicro *= 0.6
        compter()
        publier()
    }
    private var ouverteA: Double?
    private var commencee = false

    /** L'hôte est toujours celui de la source ; un jeton ne va jamais dans l'adresse. */
    static func adresse(_ source: SourceHumalis, _ adresse: String, _ parametres: [(String, String)]) throws -> URL {
        let sure = try adresseSure(adresse, id: nil)
        let base = source.adresse.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        guard let depart = URLComponents(string: base), var c = URLComponents(string: base + "/" + sure.drop { $0 == "/" }),
              let schema = c.scheme?.lowercased(), ["http", "https"].contains(schema), c.host == depart.host, c.port == depart.port, c.user == nil else { throw ErreurHumalis.refus(pasDeReponse) }
        var filtres = c.queryItems ?? []
        for (cle, valeur) in parametres where !valeur.isEmpty { filtres.append(URLQueryItem(name: cle, value: valeur)) }
        if !filtres.contains(where: { $0.name == "lang" }) { filtres.append(URLQueryItem(name: "lang", value: Configuration.langueEnvoyee)) }
        c.queryItems = filtres
        // « + » voudrait dire une espace pour le serveur.
        c.percentEncodedQuery = c.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B")
        c.scheme = schema == "https" ? "wss" : "ws"
        guard let url = c.url else { throw ErreurHumalis.refus(pasDeReponse) }
        return url
    }

    /** Le compte qui a ouvert la conversation : elle ne se rouvre pas avec un autre. */
    private var partie: String?

    private func ouvrir() async {
        guard let url = try? Self.adresse(source, adresse, parametres) else { return terminer("indisponible") }
        var r = URLRequest(url: url)
        for (nom, valeur) in source.entetes { r.setValue(valeur, forHTTPHeaderField: nom) }
        if source.session {
            r.setValue("1", forHTTPHeaderField: "x-humalis-mobile")
            if let jeton = Session.commun.jeton { r.setValue("Bearer \(jeton)", forHTTPHeaderField: "Authorization") }
            partie = r.value(forHTTPHeaderField: "Authorization")
        } else if let jeton = source.jeton {
            if case .entete(let nom) = jeton.place { r.setValue(jeton.valeur, forHTTPHeaderField: nom) } else { r.setValue("Bearer \(jeton.valeur)", forHTTPHeaderField: "Authorization") }
        }
        let t = Serveur.commun.sessionReseau.webSocketTask(with: r)
        // Un peu plus que le plafond : c'est nous qui refusons un message trop gros, et qui le disons.
        t.maximumMessageSize = CalculsVoixHumalis.messageMax * 4
        tache = t
        ouverteA = Self.maintenant()
        t.resume()
        Task { await self.lire(t) }
    }

    private func lire(_ t: URLSessionWebSocketTask) async {
        while true {
            do {
                let message = try await t.receive()
                guard t === tache else { return }
                if case .string(let texte) = message { recevoir(texte) } else { terminer("indisponible") }
            } catch {
                guard t === tache, !fini else { return }
                var code = t.closeCode.rawValue
                if code <= 0, let http = t.response as? HTTPURLResponse, http.statusCode >= 400 { code = 4000 + http.statusCode }
                if code == 4401, source.session, !renouvelee, raison.isEmpty {
                    renouvelee = true
                    prete = false
                    if await Session.commun.jetonNeuf(partie) != nil, !fini { return await ouvrir() }
                    if fini { return }
                }
                let hors: [URLError.Code] = [.notConnectedToInternet, .dataNotAllowed, .internationalRoamingOff]
                let horsLigne = (error as? URLError).map { hors.contains($0.code) } ?? false
                terminer(CalculsVoixHumalis.fin(code: code, raison: raison, prete: prete, horsLigne: horsLigne))
                return
            }
        }
    }

    private func envoyer(_ message: [String: String]) {
        guard let tache, let donnees = try? JSONEncoder().encode(message) else { return }
        tache.send(.string(String(decoding: donnees, as: UTF8.self))) { _ in }
    }

    private func surMicro(_ sons: [Float], _ hz: Double) {
        niveauMicro = max(niveauMicro * 0.6, CalculsVoixHumalis.niveau(sons))
        guard prete, !muet, !fini else { return }
        let t = Self.maintenant(), parle = moteur.parle
        if parle { finParole = t }
        let filtres = CalculsVoixHumalis.filtrerEcho(sons, parle: parle, depuisLaFin: t - finParole, annulation: moteur.annulation)
        envoyer(["type": "audio", "data": CalculsVoixHumalis.enTexte(CalculsVoixHumalis.ramener(filtres, de: hz, vers: CalculsVoixHumalis.microHz))])
    }

    private func recevoir(_ brut: String) {
        if fini { return }
        // Un message démesuré n'est pas de ce protocole : on raccroche plutôt que de le lire.
        if brut.utf8.count > CalculsVoixHumalis.messageMax { return terminer("indisponible") }
        guard let m = try? JSONDecoder().decode(ValeurHumalis.self, from: Data(brut.utf8)), case .fiche(let champs) = m else { return }
        func texte(_ cle: String) -> String { if case .texte(let t)? = champs[cle] { return t } else { return "" } }
        switch texte("type") {
        case "ready":
            if !prete, !commencee { commencee = true; activite?.debut() }
            prete = true
            if depuis == nil { depuis = Self.maintenant() }
            if muet { envoyer(["type": "mute"]) }
            etat = voix()
        case "audio":
            guard !ignorer, prete, let sons = CalculsVoixHumalis.enSons(texte("data")) else { return }
            moteur.jouer(sons, CalculsVoixHumalis.voixHz)
            etat = "parle"
        case "interrupted":
            moteur.vider()
            ignorer = false
            nouveauDit = true
            etat = "ecoute"
        case "heard":
            ignorer = false
            texteEntendu = String(((nouvelEntendu ? "" : texteEntendu) + texte("text")).suffix(CalculsVoixHumalis.texteMax))
            nouvelEntendu = false
            nouveauDit = true
            entendu = CalculsVoixHumalis.finDuTexte(texteEntendu)
        case "said":
            if ignorer { return }
            texteDit = String(((nouveauDit ? "" : texteDit) + texte("text")).suffix(CalculsVoixHumalis.texteMax))
            nouveauDit = false
            nouvelEntendu = true
            dit = CalculsVoixHumalis.finDuTexte(texteDit)
        case "turn":
            ignorer = false
            nouvelEntendu = true
            nouveauDit = true
            if etat == "reflechit" { etat = voix() }
        case "tool": etat = "reflechit"
        case "tool_done": etat = voix()
        case "switching": etat = "connexion"
        case "end", "error": if !texte("reason").isEmpty { raison = texte("reason") }
        default: return
        }
        publier()
    }

    func micro(coupe: Bool) {
        if fini || coupe == muet { return }
        muet = coupe
        if prete { envoyer(["type": coupe ? "mute" : "unmute"]) }
        ConversationHumalis.commune.microCoupe = coupe
    }

    func couperParole() {
        if fini || !prete || !moteur.parle { return }
        moteur.vider()
        ignorer = true
        etat = "ecoute"
        publier()
    }

    /** « ecrire … pendant l'appel » : comme si c'était dit. Rien ne part avant l'ouverture, ni après la fin. */
    func ecrire(_ texte: String) {
        let mots = String(texte.trimmingCharacters(in: .whitespacesAndNewlines).prefix(CalculsVoixHumalis.ecritMax))
        if mots.isEmpty || !prete || fini { return }
        envoyer(["type": "text", "text": mots])
        ignorer = false
        nouvelEntendu = true
        nouveauDit = true
        entendu = CalculsVoixHumalis.finDuTexte(mots)
        dit = ""
        if etat == "ecoute" { etat = "reflechit" }
        publier()
    }

    func terminer(_ pourquoi: String) {
        if fini { return }
        fin = pourquoi
        etat = "fini"
        niveau = 0
        compter()
        tic?.cancel()
        moteur.arreter()
        if commencee { activite?.fin() }
        activite = nil
        if let t = tache {
            tache = nil
            t.send(.string("{\"type\":\"end\"}")) { _ in t.cancel(with: .normalClosure, reason: nil) }
            Task { try? await Task.sleep(for: .seconds(1)); t.cancel(with: .normalClosure, reason: nil) }
        }
        publier()
    }
}

/** Le micro et les haut-parleurs du système, avec son annulation d'écho. */
@MainActor final class SonDirectHumalis: MoteurVoixHumalis {
    private var moteur: AVAudioEngine?
    private var lecteur: AVAudioPlayerNode?
    private var surMicro: (@MainActor ([Float], Double) -> Void)?
    private var prevus: [(debut: Double, fin: Double, niveau: Double)] = []
    private var suivant = 0.0
    private var arrete = false
    private var relance: Task<Void, Never>?
    var quandPerdu: (@MainActor () -> Void)?
    private var ecoutes: [NSObjectProtocol] = []
    private(set) var annulation = false

    private static func maintenant() -> Double { ProcessInfo.processInfo.systemUptime }
    var parle: Bool { suivant > Self.maintenant() }
    var niveauVoix: Double {
        let t = Self.maintenant()
        prevus.removeAll { $0.fin <= t }
        return prevus.first { $0.debut <= t }?.niveau ?? 0
    }

    func demarrer(_ surMicro: @escaping @MainActor ([Float], Double) -> Void) async throws {
        guard await AVCaptureDevice.requestAccess(for: .audio) else { throw MicroRefuseHumalis() }
        if arrete { return }
        self.surMicro = surMicro
        #if os(iOS)
        try await Self.activer()
        if arrete { return }
        ecouter(AVAudioSession.interruptionNotification, nil) { [weak self] in self?.relancer() }
        #endif
        let m = AVAudioEngine()
        // Avant de lire le format du micro : l'annulation d'écho le change.
        annulation = (try? m.inputNode.setVoiceProcessingEnabled(true)) != nil
        let l = AVAudioPlayerNode()
        m.attach(l)
        moteur = m
        lecteur = l
        // Un casque branché ou retiré arrête le moteur : le même repart, avec les nouveaux appareils.
        ecouter(.AVAudioEngineConfigurationChange, m) { [weak self] in self?.relancer() }
        try lancer()
    }

    #if os(iOS)
    /** Hors du fil de l'écran : le système peut prendre un moment. */
    nonisolated private static func activer() async throws {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playAndRecord, mode: .voiceChat, options: [.defaultToSpeaker, .allowBluetoothHFP])
        try session.setActive(true)
    }
    #endif

    private func ecouter(_ nom: Notification.Name, _ objet: AnyObject?, _ faire: @escaping @MainActor @Sendable () -> Void) {
        ecoutes.append(NotificationCenter.default.addObserver(forName: nom, object: objet, queue: .main) { _ in MainActor.assumeIsolated { faire() } })
    }

    /** Le système prévient souvent plusieurs fois de suite : on attend qu'il ait fini, puis on repart une fois. */
    private func relancer() {
        if arrete || relance != nil { return }
        relance = Task { [weak self] in
            for attente in [200, 500, 1000, 2000] {
                try? await Task.sleep(for: .milliseconds(attente))
                guard let self, !self.arrete else { return }
                if self.moteur?.isRunning == true { self.relance = nil; return }
                #if os(iOS)
                try? await Self.activer()
                if self.arrete { return }
                #endif
                if (try? self.lancer()) != nil { self.relance = nil; return }
            }
            self?.relance = nil
            self?.quandPerdu?()
        }
    }

    private func lancer() throws {
        guard let m = moteur, let l = lecteur else { return }
        prevus = []
        suivant = 0
        m.inputNode.removeTap(onBus: 0)
        let format = m.inputNode.outputFormat(forBus: 0)
        guard format.sampleRate > 0, format.channelCount > 0, let sortie = AVAudioFormat(standardFormatWithSampleRate: CalculsVoixHumalis.voixHz, channels: 1) else { throw ErreurHumalis.refus("Aucun micro n'est disponible.") }
        m.connect(l, to: m.mainMixerNode, format: sortie)
        Self.capter(m.inputNode, format) { [weak self] sons, hz in Task { @MainActor in self?.surMicro?(sons, hz) } }
        m.prepare()
        try m.start()
        l.play()
    }

    /** Hors du fil de l'écran : le système appelle ce code depuis son fil audio. */
    nonisolated private static func capter(_ noeud: AVAudioInputNode, _ format: AVAudioFormat, _ rendre: @escaping @Sendable ([Float], Double) -> Void) {
        noeud.installTap(onBus: 0, bufferSize: 2048, format: format) { tampon, _ in
            guard let canal = tampon.floatChannelData?[0], tampon.frameLength > 0 else { return }
            rendre(Array(UnsafeBufferPointer(start: canal, count: Int(tampon.frameLength))), tampon.format.sampleRate)
        }
    }

    func jouer(_ sons: [Float], _ hz: Double) {
        let t = Self.maintenant()
        guard let lecteur, moteur?.isRunning == true, suivant - t < CalculsVoixHumalis.attenteMax,
              let format = AVAudioFormat(standardFormatWithSampleRate: hz, channels: 1),
              let tampon = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(sons.count)) else { return }
        tampon.frameLength = AVAudioFrameCount(sons.count)
        sons.withUnsafeBufferPointer { tampon.floatChannelData![0].update(from: $0.baseAddress!, count: sons.count) }
        lecteur.scheduleBuffer(tampon)
        let debut = max(suivant, t)
        suivant = debut + Double(sons.count) / hz
        prevus.append((debut, suivant, CalculsVoixHumalis.niveau(sons)))
    }

    func vider() {
        prevus = []
        suivant = 0
        lecteur?.stop()
        if moteur?.isRunning == true { lecteur?.play() }
    }

    func arreter() {
        arrete = true
        surMicro = nil
        for e in ecoutes { NotificationCenter.default.removeObserver(e) }
        ecoutes = []
        relance?.cancel()
        relance = nil
        quandPerdu = nil
        prevus = []
        suivant = 0
        moteur?.inputNode.removeTap(onBus: 0)
        lecteur?.stop()
        moteur?.stop()
        moteur = nil
        lecteur = nil
        #if os(iOS)
        Task.detached { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
        #endif
    }
}
`;

export const SONS_SWIFT = String.raw`// Produit par Humalis : les sons en cours (« un son joue », « arreter le son »).
import Foundation
import Observation

@MainActor @Observable final class SonsHumalis {
    static let communs = SonsHumalis()
    private(set) var joue = false
    @ObservationIgnored private var enCours: [(joue: @MainActor () -> Bool, arreter: @MainActor () -> Void)] = []
    @ObservationIgnored private var veille: Task<Void, Never>?

    func suivre(_ joue: @escaping @MainActor () -> Bool, arreter: @escaping @MainActor () -> Void) {
        enCours.append((joue, arreter))
        self.joue = true
        if veille != nil { return }
        veille = Task {
            while !Task.isCancelled {
                try? await Task.sleep(for: .milliseconds(100))
                if Task.isCancelled { return }
                enCours.removeAll { !$0.joue() }
                if enCours.isEmpty { self.joue = false; veille = nil; return }
            }
        }
    }

    func arreter() {
        let tous = enCours
        enCours = []
        veille?.cancel()
        veille = nil
        joue = false
        for son in tous { son.arreter() }
    }
}
`;

/** « un son joue », « arreter le son » : chaque son des lecteurs de l'application est suivi (Humalis/Sons.swift). */
export function avecSonsSuivisSwift(code: string, suivis: boolean): string {
  if (!suivis) return code;
  const suivre = 'SonsHumalis.communs.suivre({ JOUEUR.isPlaying }, arreter: { JOUEUR.stop() })';
  return code
    // Le son 3d ne sait pas s'arrêter : un son « depuis » une fiche garde ici sa balance et sa distance.
    .replace('        if let depuis, let sonSpatial, sonSpatial(source, volume, depuis) { return }\n', '')
    .replace('            joueur.play()\n', `            joueur.play()\n            ${suivre.replaceAll('JOUEUR', 'joueur')}\n`)
    .replace('            p.play()\n            lecteur = p\n', `            p.play()\n            lecteur = p\n            ${suivre.replaceAll('JOUEUR', 'p')}\n`);
}

/** Pendant une conversation, un son du jeu ne reprend pas la session audio au micro. */
export const sansReprendreLeMicro = (code: string): string =>
  code.replace('    static func preparerSon() {\n', '    static func preparerSon() {\n        if ConversationHumalis.commune.active { return }\n');
