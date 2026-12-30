/**
 * « dicter dans champ "Message" » sur iPhone, iPad et Mac (Humalis/Dictee.swift). Les règles : commun/dictee.ts.
 *
 * - Version 26 et plus : DictationTranscriber, sur l'appareil. (SpeechTranscriber, celui de « transcrire », rend le texte par
 *   paquets de plusieurs secondes.) « frequentFinalization » rend chaque phrase sûre peu après sa fin.
 * - Avant, ou pour une langue qu'il ne connaît pas : SFSpeechRecognizer, sur l'appareil seulement, sauf « sinon en ligne ». Il
 *   écoute une minute au plus : l'écoute reprend avant, et le son dit pendant ce passage est gardé pour la suivante.
 */
import { chaineSwift as s } from './noms.js';
import type { Application } from '../../ri/types.js';
import { DICTEE_MAX, dictees, MESSAGES_DICTEE as M, SILENCE_DE_DICTEE } from '../commun/dictee.js';

/** La phrase de l'autorisation de reconnaissance (les versions d'avant 26). */
export const usageDeLaDictee = (application: Application): string =>
  dictees(application).some((d) => d.enLigne)
    ? "L'application écrit ce que vous dictez. La voix peut passer par le service d'Apple."
    : "L'application écrit ce que vous dictez, sur l'appareil.";

/** `avecEnregistrement` : l'application enregistre aussi sans fenêtre, et rend la session du son de son côté. */
export function dicteeSwift(application: Application, avecEnregistrement: boolean): string {
  const premiere = dictees(application)[0];
  return String.raw`// Produit par Humalis : le texte dicté, écrit pendant que la personne parle.
import Foundation
import Observation
#if (os(iOS) || os(macOS)) && !HUMALIS_SANS_FENETRE
@preconcurrency import AVFoundation
@preconcurrency import Speech
#if os(iOS)
import UIKit
#endif

/** « onde du micro » : la force de la voix dictée. Le son arrive sur un autre fil que l'écran. */
enum NiveauDeDicteeHumalis {
    private static let verrou = NSLock()
    nonisolated(unsafe) private static var dernier = 0.0
    static func lire() -> Double { verrou.withLock { dernier } }
    static func entendre(_ son: AVAudioPCMBuffer) {
        guard let sons = son.floatChannelData?[0], son.frameLength > 0 else { return }
        var somme: Float = 0
        for i in 0..<Int(son.frameLength) { somme += sons[i] * sons[i] }
        let force = Double((somme / Float(son.frameLength)).squareRoot())
        verrou.withLock { dernier = force }
    }
}

/** Le texte d'une dictée, posé après ce qui est écrit : « texte » est ce qui est entendu de la phrase en cours. */
@MainActor struct TexteDicteHumalis {
    let lire: () -> String
    let ecrire: (String) -> Void
    private var base = "", dernier: String?, vus = 0, sautes = 0

    init(lire: @escaping () -> String, ecrire: @escaping (String) -> Void) {
        self.lire = lire
        self.ecrire = ecrire
    }

    private func joindre(_ avant: String, _ suite: String) -> String {
        guard let premier = suite.first else { return avant }
        guard let fin = avant.last else { return premier.uppercased() + suite.dropFirst() }
        return avant + (fin.isWhitespace || ".,;:!?…)".contains(premier) ? "" : " ") + suite
    }

    mutating func poser(_ texte: String, sure: Bool) {
        let actuel = lire()
        // La personne a écrit (ou vidé le champ) : ce qui était affiché est à elle, et ces mots ne reviennent pas.
        if actuel != dernier { base = actuel; sautes = vus }
        let entendus = texte.split(whereSeparator: \.isWhitespace)
        let complet = joindre(base, entendus.dropFirst(sautes).joined(separator: " "))
        if complet != actuel { ecrire(complet) }
        dernier = complet
        vus = entendus.count
        if sure { base = complet; vus = 0; sautes = 0 }
    }
}

/** Le micro, en morceaux de son au format demandé. */
nonisolated final class MicroDicteeHumalis: @unchecked Sendable {
    private let moteur = AVAudioEngine()
    private var avis: NSObjectProtocol?

    static var present: Bool {
        #if os(iOS)
        return AVAudioSession.sharedInstance().isInputAvailable
        #else
        return AVCaptureDevice.default(for: .audio) != nil
        #endif
    }

    func demarrer(format: AVAudioFormat?, recevoir: @escaping @Sendable (AVAudioPCMBuffer) -> Void) throws {
        try brancher(format, recevoir)
        // Un casque branché ou retiré change le format du micro : on le rebranche.
        avis = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: moteur, queue: .main) { [weak self] _ in
            self?.moteur.inputNode.removeTap(onBus: 0)
            try? self?.brancher(format, recevoir)
        }
    }

    private func brancher(_ format: AVAudioFormat?, _ recevoir: @escaping @Sendable (AVAudioPCMBuffer) -> Void) throws {
        let entree = moteur.inputNode.outputFormat(forBus: 0)
        guard entree.sampleRate > 0, entree.channelCount > 0 else { throw ErreurHumalis.refus(${s(M.sansMicro)}) }
        let convertisseur = format.flatMap { $0 == entree ? nil : AVAudioConverter(from: entree, to: $0) }
        moteur.inputNode.installTap(onBus: 0, bufferSize: 4096, format: entree) { morceau, _ in
            NiveauDeDicteeHumalis.entendre(morceau)
            guard let format, let convertisseur else { return recevoir(morceau) }
            let place = AVAudioFrameCount((Double(morceau.frameLength) * format.sampleRate / entree.sampleRate).rounded(.up)) + 32
            guard let sortie = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: place) else { return }
            nonisolated(unsafe) var donne = false
            convertisseur.convert(to: sortie, error: nil) { _, etat in
                if donne { etat.pointee = .noDataNow; return nil }
                donne = true
                etat.pointee = .haveData
                return morceau
            }
            if sortie.frameLength > 0 { recevoir(sortie) }
        }
        moteur.prepare()
        try moteur.start()
    }

    func arreter() {
        if let avis { NotificationCenter.default.removeObserver(avis) }
        avis = nil
        moteur.inputNode.removeTap(onBus: 0)
        moteur.stop()
    }
}

/** Ce qui reconnaît la voix : il rend la phrase en cours, puis la dit sûre. « finir » attend ses derniers mots. */
@MainActor protocol MoteurDicteeHumalis: AnyObject {
    func commencer(_ surTexte: @escaping @MainActor (String, Bool) -> Void, _ surEchec: @escaping @MainActor (Error) -> Void) async throws
    func finir() async
}

@available(iOS 26.0, macOS 26.0, *)
@MainActor final class MoteurRecentHumalis: MoteurDicteeHumalis {
    private let locale: Locale
    private let micro = MicroDicteeHumalis()
    private var entree: AsyncStream<AnalyzerInput>.Continuation?
    private var analyseur: SpeechAnalyzer?
    private var lecture: Task<Void, Never>?
    private var finie = false

    init(_ locale: Locale) { self.locale = locale }

    func commencer(_ surTexte: @escaping @MainActor (String, Bool) -> Void, _ surEchec: @escaping @MainActor (Error) -> Void) async throws {
        let transcripteur = DictationTranscriber(locale: locale, contentHints: [], transcriptionOptions: [.punctuation], reportingOptions: [.volatileResults, .frequentFinalization], attributeOptions: [])
        do {
            if let installation = try await AssetInventory.assetInstallationRequest(supporting: [transcripteur]) { try await installation.downloadAndInstall() }
        } catch {
            throw ErreurHumalis.refus(${s(M.installation)})
        }
        // Arrêtée pendant l'installation : le micro ne s'ouvre pas.
        guard !finie else { return }
        guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcripteur]) else { throw ErreurHumalis.refus(${s(M.indisponible)}) }
        let (sons, entree) = AsyncStream.makeStream(of: AnalyzerInput.self)
        let analyseur = SpeechAnalyzer(modules: [transcripteur])
        self.entree = entree
        self.analyseur = analyseur
        lecture = Task { @MainActor in
            do {
                var point = ""
                for try await resultat in transcripteur.results {
                    var texte = String(resultat.text.characters).trimmingCharacters(in: .whitespaces)
                    // Le point d'une phrase arrive en tête de la suivante, puis le moteur l'oublie en la disant sûre.
                    if let signe = texte.first, ".?!".contains(signe) { point = String(signe) } else if texte.first?.isUppercase == true { texte = point + (point.isEmpty ? "" : " ") + texte }
                    surTexte(texte, resultat.isFinal)
                    if resultat.isFinal { point = "" }
                }
            } catch { surEchec(ErreurHumalis.refus(${s(M.echec)})) }
        }
        try await analyseur.start(inputSequence: sons)
        guard !finie else { return }
        try micro.demarrer(format: format) { entree.yield(AnalyzerInput(buffer: $0)) }
    }

    func finir() async {
        finie = true
        micro.arreter()
        entree?.finish()
        guard analyseur != nil else { return }
        do { try await analyseur?.finalizeAndFinishThroughEndOfInput() } catch { await analyseur?.cancelAndFinishNow() }
        await lecture?.value
    }
}

@MainActor final class MoteurAncienHumalis: MoteurDicteeHumalis {
    /** Le système coupe une écoute au bout d'une minute. */
    static let relance: Duration = .seconds(50)
    private let reconnaisseur: SFSpeechRecognizer
    private let micro = MicroDicteeHumalis()
    private var demande: SFSpeechAudioBufferRecognitionRequest?
    private var tache: SFSpeechRecognitionTask?
    private var gardes: [AVAudioPCMBuffer] = []
    private var tour = 0, finie = false, entendu = "", echecs = 0
    private var minuterie: Task<Void, Never>?
    private var surTexte: @MainActor (String, Bool) -> Void = { _, _ in }
    private var surEchec: @MainActor (Error) -> Void = { _ in }
    private var attente: CheckedContinuation<Void, Never>?

    init(_ reconnaisseur: SFSpeechRecognizer) { self.reconnaisseur = reconnaisseur }

    func commencer(_ surTexte: @escaping @MainActor (String, Bool) -> Void, _ surEchec: @escaping @MainActor (Error) -> Void) async throws {
        self.surTexte = surTexte
        self.surEchec = surEchec
        ecouter()
        try micro.demarrer(format: nil) { morceau in Task { @MainActor [weak self] in self?.recevoir(morceau) } }
    }

    /** Entre deux écoutes, le son attend la suivante : aucun mot ne se perd. */
    private func recevoir(_ morceau: AVAudioPCMBuffer) {
        if let demande { demande.append(morceau) } else if !finie { gardes.append(morceau) }
    }

    private func ecouter() {
        tour += 1
        let ce = tour
        entendu = ""
        let demande = SFSpeechAudioBufferRecognitionRequest()
        demande.shouldReportPartialResults = true
        demande.addsPunctuation = true
        demande.requiresOnDeviceRecognition = reconnaisseur.supportsOnDeviceRecognition
        self.demande = demande
        for morceau in gardes { demande.append(morceau) }
        gardes = []
        tache = reconnaisseur.recognitionTask(with: demande) { resultat, erreur in
            let texte = resultat?.bestTranscription.formattedString, sure = resultat?.isFinal == true, rate = erreur != nil
            Task { @MainActor [weak self] in self?.entendre(ce, texte, sure, rate) }
        }
        minuterie = Task { [weak self] in
            try? await Task.sleep(for: Self.relance)
            if !Task.isCancelled { self?.clore() }
        }
    }

    /** L'écoute rend ses derniers mots ; la suivante commence dès qu'ils sont là. */
    private func clore() {
        minuterie?.cancel()
        demande?.endAudio()
        demande = nil
        let ce = tour
        Task { @MainActor [weak self] in
            try? await Task.sleep(for: .seconds(3))
            self?.entendre(ce, nil, false, true)
        }
    }

    private func entendre(_ ce: Int, _ texte: String?, _ sure: Bool, _ rate: Bool) {
        guard ce == tour else { return }
        if let texte, !texte.isEmpty { entendu = texte; echecs = 0; surTexte(texte, sure) }
        guard sure || rate else { return }
        // Interrompue sans mot sûr : ce qui est affiché reste.
        if !sure, !entendu.isEmpty { surTexte(entendu, true) }
        if rate, entendu.isEmpty { echecs += 1 }
        tour += 1
        minuterie?.cancel()
        tache?.cancel()
        demande = nil
        if finie {
            attente?.resume()
            attente = nil
        } else if echecs > 5, !reconnaisseur.isAvailable {
            surEchec(ErreurHumalis.refus(${s(M.reseau)}))
        } else if echecs > 20 {
            surEchec(ErreurHumalis.refus(${s(M.echec)}))
        } else { ecouter() }
    }

    func finir() async {
        micro.arreter()
        finie = true
        gardes = []
        guard demande != nil || tache != nil, attente == nil else { return }
        await withCheckedContinuation { attente = $0; clore() }
    }
}

@MainActor @Observable final class DicteeHumalis {
    static let commune = DicteeHumalis()
    private static let silence: Duration = .milliseconds(${SILENCE_DE_DICTEE}), dureeMax: Duration = .milliseconds(${DICTEE_MAX})

    private(set) var enCours = false
    private var reponse: Bool?
    @ObservationIgnored private var voulu = true
    @ObservationIgnored private var suite: CheckedContinuation<Void, Never>?
    @ObservationIgnored private var apresLaFin: [CheckedContinuation<Void, Never>] = []
    @ObservationIgnored private var echec: Error?
    @ObservationIgnored private var numero = 0
    @ObservationIgnored private var minuteries: [Task<Void, Never>] = []
    @ObservationIgnored private var ecoutes: [NSObjectProtocol] = []

    /** « fr » devient « fr-FR ». */
    static func region(_ langue: String) -> String { ["fr": "fr-FR", "en": "en-US", "es": "es-ES", "pt": "pt-PT", "sw": "sw-KE", "ln": "ln-CD"][String(langue.prefix(2))] ?? langue }

    /** « si la dictee est possible : » : demandé une fois, à la première lecture. */
    func possible(langue: String, enLigne: Bool) -> Bool {
        if reponse == nil {
            Task { @MainActor in
                let moteur = await Self.moteur(langue: langue, enLigne: enLigne)
                reponse = MicroDicteeHumalis.present && moteur != nil
            }
        }
        return reponse ?? false
    }

    /** Celui qui reconnaît cette langue ; rien quand il faudrait un service que le programme n'a pas permis. */
    private static func moteur(langue: String, enLigne: Bool) async -> (any MoteurDicteeHumalis)? {
        let locale = Locale(identifier: region(langue))
        if #available(iOS 26.0, macOS 26.0, *), let connue = await DictationTranscriber.supportedLocale(equivalentTo: locale) { return MoteurRecentHumalis(connue) }
        guard let ancien = SFSpeechRecognizer(locale: locale), ancien.supportsOnDeviceRecognition || enLigne else { return nil }
        return MoteurAncienHumalis(ancien)
    }

    /** Avant un enregistrement ou une conversation : la dictée finit, et le micro est rendu. */
    func finir() async {
        arreter()
        await withCheckedContinuation { suite in if enCours { apresLaFin.append(suite) } else { suite.resume() } }
        #if os(iOS)
        await Self.fermeture?.value
        #endif
    }

    /** « arreter la dictee » : ce qui est écrit reste. */
    func arreter() {
        voulu = false
        suite?.resume()
        suite = nil
    }

    /** Écoute jusqu'à « arreter la dictee », la page quittée, 30 secondes de silence ou dix minutes. Vrai si tout s'est bien passé. */
    func dicter(langue: String, enLigne: Bool = false, occupe: Bool = false, lire: @escaping () -> String, ecrire: @escaping (String) -> Void) async -> Bool {
        do {
            try await dicterOuEchouer(langue: langue, enLigne: enLigne, occupe: occupe, lire: lire, ecrire: ecrire)
            return true
        } catch {
            Messages.commun.afficher(raisonDe(error), .erreur)
            return false
        }
    }

    func dicterOuEchouer(langue: String, enLigne: Bool = false, occupe: Bool = false, lire: @escaping () -> String, ecrire: @escaping (String) -> Void) async throws {
        if enCours { return }
        if occupe { throw ErreurHumalis.refus(${s(M.occupe)}) }
        enCours = true
        voulu = true
        echec = nil
        numero += 1
        let ici = numero
        defer {
            enCours = false
            for suite in apresLaFin { suite.resume() }
            apresLaFin = []
        }
        guard await AVCaptureDevice.requestAccess(for: .audio) else { throw ErreurHumalis.refus(${s(M.micro)}) }
        guard voulu else { return }
        guard MicroDicteeHumalis.present else { throw ErreurHumalis.refus(${s(M.sansMicro)}) }
        guard let moteur = await Self.moteur(langue: langue, enLigne: enLigne) else { throw ErreurHumalis.refus(${s(M.langue)}) }
        if moteur is MoteurAncienHumalis {
            let statut = await withCheckedContinuation { (suite: CheckedContinuation<SFSpeechRecognizerAuthorizationStatus, Never>) in
                SFSpeechRecognizer.requestAuthorization { @Sendable in suite.resume(returning: $0) }
            }
            guard statut == .authorized else { throw ErreurHumalis.refus(${s(M.refusee)}) }
        }
        guard voulu else { return }
        #if os(iOS)
        do { try await Self.ouvrirSession() } catch { throw ErreurHumalis.refus(${s(M.echec)}) }
        #endif
        var texte = TexteDicteHumalis(lire: lire, ecrire: ecrire)
        // Le système peut installer la langue : « arreter la dictee » n'attend pas la fin.
        Task { @MainActor in
            do {
                try await moteur.commencer({ [weak self] entendu, sure in
                    if !entendu.allSatisfy(\.isWhitespace) { self?.veiller() }
                    texte.poser(entendu, sure: sure)
                }, { [weak self] erreur in
                    self?.echec = erreur
                    self?.arreter()
                })
                if voulu, ici == numero { surveiller() }
            } catch {
                // Une installation abandonnée peut finir pendant la dictée suivante : elle ne la touche pas.
                guard voulu, ici == numero else { return }
                echec = error
                arreter()
            }
        }
        await withCheckedContinuation { suite = $0 }
        for m in minuteries { m.cancel() }
        minuteries = []
        for e in ecoutes { NotificationCenter.default.removeObserver(e) }
        ecoutes = []
        await moteur.finir()
        #if os(iOS)
        Self.rendreSession()
        #endif
        if let echec { throw echec }
    }

    /** Une minuterie pour le silence, reprise à chaque mot ; une autre pour la durée. */
    private func veiller() {
        guard !minuteries.isEmpty else { return }
        minuteries[0].cancel()
        minuteries[0] = apres(Self.silence)
    }
    private func apres(_ duree: Duration) -> Task<Void, Never> {
        Task { [weak self] in
            try? await Task.sleep(for: duree)
            if !Task.isCancelled { self?.arreter() }
        }
    }
    private func surveiller() {
        minuteries = [apres(Self.silence), apres(Self.dureeMax)]
        #if os(iOS)
        for nom in [AVAudioSession.interruptionNotification, UIApplication.didEnterBackgroundNotification] {
            ecoutes.append(NotificationCenter.default.addObserver(forName: nom, object: nil, queue: .main) { [weak self] avis in
                // La fin d'une interruption prévient aussi : seul son début arrête.
                if let genre = avis.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, genre != AVAudioSession.InterruptionType.began.rawValue { return }
                MainActor.assumeIsolated { self?.arreter() }
            })
        }
        #endif
    }

    #if os(iOS)
    private static var fermeture: Task<Void, Never>?
    private static func ouvrirSession() async throws {
        // La session rendue par la dictée d'avant finit de se fermer d'abord : sinon elle couperait celle-ci.
        await fermeture?.value${avecEnregistrement ? '\n        await EnregistrementHumalis.fermeture?.value' : ''}
        try await Task.detached {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothHFP])
            try session.setActive(true)
        }.value
    }
    private static func rendreSession() {
        fermeture = Task.detached { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
    }
    #endif
}
#else
// Une extension, la montre ou la télévision ne dictent pas ainsi.
@MainActor @Observable final class DicteeHumalis {
    static let commune = DicteeHumalis()
    let enCours = false
    static func region(_ langue: String) -> String { langue }
    func possible(langue: String, enLigne: Bool) -> Bool { false }
    func arreter() {}
    func finir() async {}
    func dicter(langue: String, enLigne: Bool = false, occupe: Bool = false, lire: @escaping () -> String, ecrire: @escaping (String) -> Void) async -> Bool { false }
    func dicterOuEchouer(langue: String, enLigne: Bool = false, occupe: Bool = false, lire: @escaping () -> String, ecrire: @escaping (String) -> Void) async throws { throw ErreurHumalis.refus(${s(M.indisponible)}) }
}
#endif

/** « si la dictee est possible : » : pour la première dictée du programme. */
@MainActor func dicteePossibleHumalis() -> Bool { DicteeHumalis.commune.possible(langue: ${s(premiere?.langue ?? 'fr')}, enLigne: ${premiere?.enLigne === true}) }
`;
}
