/**
 * « enregistrer audio dans note sans fenetre » sur iPhone, iPad et Mac (Humalis/Enregistrement.swift) : AVAudioRecorder,
 * en AAC (.m4a), sans écran. Les règles du web : un seul à la fois, dix minutes au plus, quitter la page jette tout.
 * L'application passe derrière, un appel arrive : le système coupe le micro, ce qui a été dit est rendu.
 */
export const ENREGISTREMENT_SWIFT = String.raw`// Produit par Humalis : la voix enregistrée sans fenêtre.
import Foundation
import Observation
#if (os(iOS) || os(macOS)) && !HUMALIS_SANS_FENETRE
@preconcurrency import AVFoundation
#if os(iOS)
import UIKit
#endif

@MainActor @Observable final class EnregistrementHumalis: NSObject, AVAudioRecorderDelegate {
    static let commun = EnregistrementHumalis()
    /** Un enregistrement oublié s'arrête seul, et son fichier est rendu. */
    private static var dureeMax: Duration { .seconds(600) }

    private(set) var enCours = false
    /** « Arrêter » peut arriver pendant que la personne répond à la demande du système. */
    @ObservationIgnored private var voulu = true
    @ObservationIgnored private var enregistreur: AVAudioRecorder?
    @ObservationIgnored private var suite: CheckedContinuation<FichierChoisi?, Never>?
    @ObservationIgnored private var minuterie: Task<Void, Never>?
    @ObservationIgnored private var ecoutes: [NSObjectProtocol] = []

    /** « onde du micro » : la force de la voix, de 0 à 1. */
    var niveau: Double {
        guard let enregistreur else { return 0 }
        enregistreur.updateMeters()
        return pow(10, Double(enregistreur.averagePower(forChannel: 0)) / 20)
    }

    /** « arreter l'enregistrement » : le fichier est rendu à la phrase qui l'a commencé. */
    func arreter() { finir(garder: true) }
    /** La page (ou le composant) qui enregistre se ferme : rien n'est gardé, le micro s'éteint. */
    func jeter() { finir(garder: false) }

    func enregistrer() async -> FichierChoisi? {
        if enCours { return nil }
        enCours = true
        voulu = true
        guard await AVCaptureDevice.requestAccess(for: .audio) else {
            return renoncer("L'accès au micro est refusé sur cet appareil.")
        }
        guard voulu else { return renoncer(nil) }
        guard Self.aUnMicro else { return renoncer("Cet appareil n'a pas de micro.") }
        #if os(iOS)
        let ouvert = (try? await Self.ouvrirSession()) != nil
        guard voulu else { Self.rendreSession(); return renoncer(nil) }
        guard ouvert else { return renoncer("Le micro n'a pas pu être ouvert.") }
        #endif
        let url = DossierDePassage.ouvert.appendingPathComponent("audio-\(UUID().uuidString).m4a")
        let reglages: [String: Any] = [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44_100, AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 64_000]
        guard let nouveau = try? AVAudioRecorder(url: url, settings: reglages) else {
            #if os(iOS)
            Self.rendreSession()
            #endif
            return renoncer("Le micro n'a pas pu être ouvert.")
        }
        nouveau.delegate = self
        nouveau.isMeteringEnabled = true
        guard nouveau.record() else {
            #if os(iOS)
            Self.rendreSession()
            #endif
            try? FileManager.default.removeItem(at: url)
            return renoncer("Le micro n'a pas pu être ouvert.")
        }
        enregistreur = nouveau
        surveiller()
        return await withCheckedContinuation { suite = $0 }
    }

    /** Rien n'a commencé : la personne lit pourquoi, sauf si elle a arrêté elle-même. */
    private func renoncer(_ message: String?) -> FichierChoisi? {
        if voulu, let message { Messages.commun.afficher(message, .erreur) }
        enCours = false
        return nil
    }

    private static var aUnMicro: Bool {
        #if os(iOS)
        return AVAudioSession.sharedInstance().isInputAvailable
        #else
        return AVCaptureDevice.default(for: .audio) != nil
        #endif
    }

    #if os(iOS)
    /** Hors du fil de l'écran : le système peut prendre un moment. Une conversation en direct garde ses réglages. */
    private static func ouvrirSession() async throws {
        // La session rendue par l'enregistrement d'avant finit de se fermer d'abord : sinon elle couperait celui-ci.
        await fermeture?.value
        try await Task.detached {
            let session = AVAudioSession.sharedInstance()
            if session.mode != .voiceChat { try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothHFP]) }
            try session.setActive(true)
        }.value
    }

    static private(set) var fermeture: Task<Void, Never>?
    private static func rendreSession() {
        if AVAudioSession.sharedInstance().mode == .voiceChat { return }
        fermeture = Task.detached { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
    }

    private func ecouter(_ nom: Notification.Name) {
        ecoutes.append(NotificationCenter.default.addObserver(forName: nom, object: nil, queue: .main) { [weak self] avis in
            // La fin d'une interruption prévient aussi : seul son début arrête.
            if let genre = avis.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, genre != AVAudioSession.InterruptionType.began.rawValue { return }
            MainActor.assumeIsolated { self?.arreter() }
        })
    }
    #endif

    private func surveiller() {
        #if os(iOS)
        ecouter(AVAudioSession.interruptionNotification)
        ecouter(UIApplication.didEnterBackgroundNotification)
        #endif
        minuterie = Task { [weak self] in
            try? await Task.sleep(for: Self.dureeMax)
            if !Task.isCancelled { self?.arreter() }
        }
    }

    private func finir(garder: Bool) {
        voulu = false
        guard let enregistreur, let suite else { return }
        self.enregistreur = nil
        self.suite = nil
        minuterie?.cancel()
        minuterie = nil
        for e in ecoutes { NotificationCenter.default.removeObserver(e) }
        ecoutes = []
        enregistreur.delegate = nil
        enregistreur.stop()
        #if os(iOS)
        Self.rendreSession()
        #endif
        enCours = false
        let url = enregistreur.url
        let taille = Double((try? FileManager.default.attributesOfItem(atPath: url.path)[.size] as? NSNumber)?.int64Value ?? 0)
        guard garder, taille > 0 else {
            try? FileManager.default.removeItem(at: url)
            suite.resume(returning: nil)
            return
        }
        suite.resume(returning: FichierChoisi(nom: url.lastPathComponent, taille: taille, type: "audio", apercu: url.absoluteString, mime: "audio/mp4", url: url))
    }

    /** Le système a fini de lui-même : ce qui est écrit est gardé s'il le dit complet. */
    private func finiSeul(_ lequel: ObjectIdentifier, reussi: Bool) {
        guard let enregistreur, ObjectIdentifier(enregistreur) == lequel else { return }
        if !reussi { Messages.commun.afficher("L'enregistrement a échoué.", .erreur) }
        finir(garder: reussi)
    }

    nonisolated func audioRecorderDidFinishRecording(_ recorder: AVAudioRecorder, successfully flag: Bool) {
        let lequel = ObjectIdentifier(recorder)
        Task { @MainActor in self.finiSeul(lequel, reussi: flag) }
    }

    nonisolated func audioRecorderEncodeErrorDidOccur(_ recorder: AVAudioRecorder, error: Error?) {
        let lequel = ObjectIdentifier(recorder)
        Task { @MainActor in self.finiSeul(lequel, reussi: false) }
    }
}
#else
// Une extension, la montre ou la télévision n'enregistrent pas ainsi : l'action ne change rien.
@MainActor @Observable final class EnregistrementHumalis {
    static let commun = EnregistrementHumalis()
    let enCours = false
    func arreter() {}
    func jeter() {}
    func enregistrer() async -> FichierChoisi? { nil }
}
#endif
`;
