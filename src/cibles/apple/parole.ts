/**
 * La parole sur Apple (IA7, P8 et P9) : le fichier `Humalis/Parole.swift`.
 * - « transcrire note dans texte_dit » : iOS et macOS 26+, SpeechAnalyzer et SpeechTranscriber (modèle du système,
 *   installé par AssetInventory) ; avant, ou sans ce modèle, SFSpeechRecognizer avec `requiresOnDeviceRecognition`
 *   (seulement s'il sait reconnaître sans réseau). Jamais d'envoi aux
 *   serveurs d'Apple. Sinon whisper.cpp (XCFramework officiel lié par le paquet local WhisperHumalis) avec le modèle
 *   déclaré dans humalis.modeles.json, téléchargé au premier usage et vérifié par son empreinte.
 * - « lire a voix haute texte_dit » : AVSpeechSynthesizer, avec une voix du système de la langue de l'application.
 */
import type { Application } from '../../ri/types.js';
import { DUREE_MAX_SECONDES, MESSAGES_PAROLE, TAUX_PAROLE, emploiDeLaParole, langueParole } from '../commun/parole.js';
import { TAILLE_MAX_MO_DEFAUT, type ReglageModeleIa } from '../commun/ia-appareil.js';
import { chaineSwift } from './noms.js';

const s = chaineSwift;

export const utiliseParoleApple = (application: Application): boolean => {
  const emploi = emploiDeLaParole(application);
  return emploi.transcrire !== undefined || emploi.lire !== undefined;
};

/** La phrase de l'autorisation de reconnaissance, demandée seulement si l'application transcrit. */
export const USAGE_RECONNAISSANCE = "L'application transcrit vos enregistrements en texte, sur l'appareil.";

/** whisper.cpp sur Apple : le modèle déclaré, et vrai si son XCFramework est lié (paquet WhisperHumalis). */
export interface WhisperApple {
  modele: { chemin: string; reglage: ReglageModeleIa };
  autoriserLocal: boolean;
}

export function paroleSwift(application: Application, whisper?: WhisperApple): string {
  const emploi = emploiDeLaParole(application);
  const langue = langueParole(application);
  const transcrire = emploi.transcrire !== undefined;
  const avecWhisper = transcrire && whisper !== undefined;
  return `// Produit par Humalis : la parole (« transcrire … dans … », « lire a voix haute … »), sur l'appareil.
import Foundation
import AVFoundation
${transcrire ? '#if canImport(Speech)\nimport Speech\n#endif\n' : ''}${avecWhisper ? 'import CryptoKit\n#if canImport(whisper)\nimport whisper\n#endif\n' : ''}
/// La langue de la parole : celle de l'application.
enum ParoleHumalis {
    static let langue = ${s(langue)}
}

// MARK: - Lire à voix haute (les voix du système)

@MainActor final class LecteurVoixHumalis {
    static let commun = LecteurVoixHumalis()
    private let synthetiseur = AVSpeechSynthesizer()

    /// Une voix du système pour la langue : celle de la région de l'appareil d'abord, sinon la première de la langue.
    private func voix() -> AVSpeechSynthesisVoice? {
        let region = Locale.current.region?.identifier ?? ""
        if let exacte = AVSpeechSynthesisVoice(language: "\\(ParoleHumalis.langue)-\\(region)") { return exacte }
        return AVSpeechSynthesisVoice.speechVoices().first { $0.language.hasPrefix(ParoleHumalis.langue) }
    }

    /// La lecture démarre, la suite continue ; une nouvelle lecture remplace la précédente.
    func lire(_ texte: String) {
        let propre = texte.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !propre.isEmpty else { return }
        guard let voix = voix() else {
            Messages.commun.afficher(${s(MESSAGES_PAROLE.aucuneVoix('LANGUE'))}.replacingOccurrences(of: "LANGUE", with: ParoleHumalis.langue), .erreur)
            return
        }
        #if os(iOS) || os(visionOS)
        // Après un enregistrement, la session audio peut rester en écoute seule : la lecture la remet en lecture.
        do {
            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
            try AVAudioSession.sharedInstance().setActive(true)
        } catch {
            Messages.commun.afficher(${s(MESSAGES_PAROLE.lectureEchec)}, .erreur)
            return
        }
        #endif
        if synthetiseur.isSpeaking { synthetiseur.stopSpeaking(at: .immediate) }
        let phrase = AVSpeechUtterance(string: propre)
        phrase.voice = voix
        NSLog("%@", "[humalis] lire a voix haute (\\(voix.language), \\(voix.name))")
        synthetiseur.speak(phrase)
    }
}

/// « lire a voix haute texte ».
@MainActor func lireAVoixHaute(_ texte: String) {
    LecteurVoixHumalis.commun.lire(texte)
}
${transcrire ? transcriptionSwift(avecWhisper) : ''}${avecWhisper ? whisperSwift(whisper!) : ''}`;
}

function transcriptionSwift(avecWhisper: boolean): string {
  return `
// MARK: - Transcrire (sur l'appareil seulement)

#if canImport(Speech) && !os(tvOS) && !os(watchOS)
struct ErreurParoleHumalis: Error {
    let message: String
    static let vide = ErreurParoleHumalis(message: ${s(MESSAGES_PAROLE.vide)})
    static let pasUnSon = ErreurParoleHumalis(message: ${s(MESSAGES_PAROLE.pasUnSon)})
    static let tropLong = ErreurParoleHumalis(message: ${s(MESSAGES_PAROLE.tropLong)})
    static let rienEntendu = ErreurParoleHumalis(message: ${s(MESSAGES_PAROLE.rienEntendu)})
    static let indisponible = ErreurParoleHumalis(message: ${s(MESSAGES_PAROLE.indisponible)})
    static let refusee = ErreurParoleHumalis(message: ${s(MESSAGES_PAROLE.refusee)})
}

/// Une seule réponse, même si le système rappelle plusieurs fois.
private final class ReponseUniqueHumalis: @unchecked Sendable {
    private let verrou = NSLock()
    private var donnee = false
    func prendre() -> Bool {
        verrou.lock()
        defer { verrou.unlock() }
        if donnee { return false }
        donnee = true
        return true
    }
}

enum TranscriptionHumalis {
    static let dureeMax: Double = ${DUREE_MAX_SECONDES}
    static let taux: Double = ${TAUX_PAROLE}

    /// Le texte reconnu dans le son, ou une erreur lisible par la personne.
    static func transcrire(_ fichier: FichierChoisi?) async throws -> String {
        guard let fichier else { throw ErreurParoleHumalis.pasUnSon }
        guard fichier.mime.hasPrefix("audio/") || fichier.mime.hasPrefix("video/") else { throw ErreurParoleHumalis.pasUnSon }
        if fichier.taille == 0 { throw ErreurParoleHumalis.vide }
        let audio: AVAudioFile
        do { audio = try AVAudioFile(forReading: fichier.url) } catch { throw ErreurParoleHumalis.pasUnSon }
        guard audio.length > 0 else { throw ErreurParoleHumalis.vide }
        guard audio.processingFormat.sampleRate > 0 else { throw ErreurParoleHumalis.pasUnSon }
        guard Double(audio.length) / audio.processingFormat.sampleRate <= dureeMax else { throw ErreurParoleHumalis.tropLong }
        let locale = Locale(identifier: ParoleHumalis.langue)
        if #available(iOS 26.0, macOS 26.0, visionOS 26.0, *) {
            if let texte = try await avecSpeechAnalyzer(audio, locale: locale) { return texte }
        }
        if let texte = try await avecSFSpeechRecognizer(fichier.url, locale: locale) { return texte }${avecWhisper ? `
        // Sans reconnaissance du système sur l'appareil : whisper.cpp et le modèle de humalis.modeles.json.
        if let texte = try await TranscriptionWhisperHumalis.transcrire(fichier.url) { return texte }` : ''}
        throw ErreurParoleHumalis.indisponible
    }

    /// iOS et macOS 26 : le modèle du système, installé au premier usage (AssetInventory), sur l'appareil.
    @available(iOS 26.0, macOS 26.0, visionOS 26.0, *)
    static func avecSpeechAnalyzer(_ audio: AVAudioFile, locale: Locale) async throws -> String? {
        guard SpeechTranscriber.isAvailable else {
            NSLog("%@", "[humalis] transcrire : SpeechTranscriber n'est pas disponible sur cet appareil")
            return nil
        }
        guard let supportee = await SpeechTranscriber.supportedLocale(equivalentTo: locale) else {
            NSLog("%@", "[humalis] transcrire : SpeechTranscriber ne connaît pas la langue \\(locale.identifier)")
            return nil
        }
        let transcripteur = SpeechTranscriber(locale: supportee, preset: .transcription)
        do {
            if let installation = try await AssetInventory.assetInstallationRequest(supporting: [transcripteur]) {
                try await installation.downloadAndInstall()
            }
        } catch {
            // Le modèle ne peut pas être installé ici (aucun réseau la première fois, place) : on essaie la suite.
            NSLog("%@", "[humalis] transcrire : le modèle de SpeechTranscriber ne s'installe pas (\\(error))")
            return nil
        }
        let analyseur = SpeechAnalyzer(modules: [transcripteur])
        let resultats = Task { () throws -> [String] in
            var morceaux: [String] = []
            for try await resultat in transcripteur.results where resultat.isFinal {
                morceaux.append(String(resultat.text.characters))
            }
            return morceaux
        }
        do {
            if let fin = try await analyseur.analyzeSequence(from: audio) {
                try await analyseur.finalizeAndFinish(through: fin)
            } else {
                await analyseur.cancelAndFinishNow()
                resultats.cancel()
                throw ErreurParoleHumalis.vide
            }
        } catch let erreur as ErreurParoleHumalis {
            throw erreur
        } catch {
            resultats.cancel()
            return nil
        }
        let texte = try await resultats.value.joined(separator: " ").trimmingCharacters(in: .whitespacesAndNewlines)
        if texte.isEmpty { throw ErreurParoleHumalis.rienEntendu }
        return texte
    }

    /// Avant iOS 26 (ou sans le modèle de SpeechAnalyzer) : seulement si la reconnaissance sait se passer du réseau.
    static func avecSFSpeechRecognizer(_ url: URL, locale: Locale) async throws -> String? {
        guard let reconnaisseur = SFSpeechRecognizer(locale: locale), reconnaisseur.supportsOnDeviceRecognition else {
            NSLog("%@", "[humalis] transcrire : SFSpeechRecognizer ne sait pas reconnaître \\(locale.identifier) sans réseau ici")
            return nil
        }
        let statut = await withCheckedContinuation { (suite: CheckedContinuation<SFSpeechRecognizerAuthorizationStatus, Never>) in
            SFSpeechRecognizer.requestAuthorization { suite.resume(returning: $0) }
        }
        guard statut == .authorized else { throw ErreurParoleHumalis.refusee }
        guard reconnaisseur.isAvailable else { return nil }
        let demande = SFSpeechURLRecognitionRequest(url: url)
        demande.requiresOnDeviceRecognition = true
        demande.shouldReportPartialResults = false
        demande.addsPunctuation = true
        let unique = ReponseUniqueHumalis()
        let texte: String = try await withCheckedThrowingContinuation { suite in
            reconnaisseur.recognitionTask(with: demande) { resultat, erreur in
                if let resultat, resultat.isFinal {
                    if unique.prendre() { suite.resume(returning: resultat.bestTranscription.formattedString) }
                } else if erreur != nil {
                    // « Aucune parole » (kAFAssistantErrorDomain 1110) comme les autres : rien n'a été reconnu.
                    if unique.prendre() { suite.resume(throwing: ErreurParoleHumalis.rienEntendu) }
                }
            }
        }
        let propre = texte.trimmingCharacters(in: .whitespacesAndNewlines)
        if propre.isEmpty { throw ErreurParoleHumalis.rienEntendu }
        return propre
    }
}

/// « transcrire note dans texte_dit » : le texte reconnu, ou rien (la personne lit pourquoi).
@MainActor func transcrireAudio(_ fichier: FichierChoisi?) async -> String? {
    do {
        return try await TranscriptionHumalis.transcrire(fichier)
    } catch let erreur as ErreurParoleHumalis {
        Messages.commun.afficher(erreur.message, .erreur)
    } catch {
        Messages.commun.afficher(${s(MESSAGES_PAROLE.echec)}, .erreur)
    }
    return nil
}
#else
/// La télévision et la montre n'ont pas de reconnaissance sur l'appareil.
@MainActor func transcrireAudio(_ fichier: FichierChoisi?) async -> String? {
    Messages.commun.afficher(${s(MESSAGES_PAROLE.indisponible)}, .erreur)
    return nil
}
#endif
`;
}

/** Le paquet Swift local qui lie le XCFramework officiel de whisper.cpp (recopié par la commande, empreinte vérifiée). */
export const PAQUET_WHISPER_APPLE = 'WhisperHumalis';

export function paquetWhisperApple(publication: string, empreinte: string): Map<string, string> {
  return new Map([[`${PAQUET_WHISPER_APPLE}/Package.swift`, `// swift-tools-version:5.9
// Produit par Humalis : whisper.cpp ${publication} (XCFramework officiel ggml-org, licence MIT).
// SHA-256 de l'archive : ${empreinte}
import PackageDescription

let package = Package(
    name: "${PAQUET_WHISPER_APPLE}",
    products: [.library(name: "${PAQUET_WHISPER_APPLE}", targets: ["whisper"])],
    targets: [
        .binaryTarget(name: "whisper", path: "whisper.xcframework"),
    ]
)
`]]);
}

/** whisper.cpp sur Apple : le modèle vérifié, le son à 16 kHz mono, puis l'API C de whisper.cpp. */
function whisperSwift(w: WhisperApple): string {
  const r = w.modele.reglage;
  const tailleMax = (r.tailleMaxMo ?? TAILLE_MAX_MO_DEFAUT) * 1024 * 1024;
  return `
// MARK: - whisper.cpp (sur l'appareil, avec le modèle de humalis.modeles.json)

#if canImport(Speech) && !os(tvOS) && !os(watchOS)
/// Le modèle de transcription : téléchargé au premier usage, vérifié par son empreinte ; faux, coupé ou trop gros, il est effacé.
enum ModeleTranscriptionHumalis {
    static let chemin = ${s(w.modele.chemin)}
    static let adresse = ${s(r.adresse)}
    static let sha256 = ${s(r.sha256)}
    static let tailleMax: Int64 = ${tailleMax}
    static let autoriserLocal = ${w.autoriserLocal ? 'true' : 'false'}

    static func estSha256Valide(_ valeur: String) -> Bool {
        let propre = valeur.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard propre.count == 64 else { return false }
        return propre.unicodeScalars.allSatisfy { ($0.value >= 48 && $0.value <= 57) || ($0.value >= 97 && $0.value <= 102) }
    }

    static func estUrlSure(_ url: URL) -> Bool {
        guard url.user == nil, url.password == nil else { return false }
        let schema = (url.scheme ?? "").lowercased()
        if schema == "https" { return url.host?.isEmpty == false }
        if autoriserLocal, schema == "http", let hote = url.host?.lowercased() {
            return hote == "localhost" || hote == "127.0.0.1" || hote == "::1"
        }
        return false
    }

    private static func empreinte(_ url: URL) throws -> String {
        let fichier = try FileHandle(forReadingFrom: url)
        defer { try? fichier.close() }
        var hachage = SHA256()
        while let bloc = try fichier.read(upToCount: 1 << 20), !bloc.isEmpty { hachage.update(data: bloc) }
        return hachage.finalize().map { String(format: "%02x", $0) }.joined()
    }

    private static func taille(_ url: URL) -> Int64 {
        (try? FileManager.default.attributesOfItem(atPath: url.path)[.size] as? Int64) ?? Int64.max
    }

    static func cheminVerifie() async throws -> URL {
        let shaAttendu = sha256.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard estSha256Valide(shaAttendu) else {
            throw ErreurParoleHumalis(message: "Le modèle « \\(chemin) » n'a pas d'empreinte SHA-256 valide dans humalis.modeles.json.")
        }
        guard tailleMax > 0 else {
            throw ErreurParoleHumalis(message: "Le modèle de transcription dépasse la taille maximale autorisée.")
        }
        guard let url = URL(string: adresse), estUrlSure(url) else {
            throw ErreurParoleHumalis(message: "L'adresse du modèle « \\(chemin) » doit utiliser https://.")
        }
        let fm = FileManager.default
        var dossierMutable = try fm.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            .appendingPathComponent("HumalisModeles", isDirectory: true)
        try fm.createDirectory(at: dossierMutable, withIntermediateDirectories: true)
        var valeurs = URLResourceValues()
        valeurs.isExcludedFromBackup = true
        try? dossierMutable.setResourceValues(valeurs)
        let dossier = dossierMutable
        let final = dossier.appendingPathComponent("\\(shaAttendu).bin")
        return try await TelechargementBorneHumalis.unParCle("parole:\\(shaAttendu)") {
            let fm = FileManager.default
            let partiel = dossier.appendingPathComponent("\\(shaAttendu).bin.\\(UUID().uuidString).part")
            // Un fichier déjà rangé est revérifié : altéré, il est effacé et téléchargé de nouveau.
            if fm.fileExists(atPath: final.path) {
                if taille(final) <= tailleMax, (try? empreinte(final)) == shaAttendu { return final }
                try? fm.removeItem(at: final)
            }
            do {
                // En flux, borné : chaque morceau est haché et écrit à son arrivée, coupé au-delà de la taille maximale.
                let recu: (empreinte: String, octets: Int64)
                do {
                    recu = try await TelechargementBorneHumalis.telecharger(url, vers: partiel, tailleMax: tailleMax, estSure: { ModeleTranscriptionHumalis.estUrlSure($0) })
                } catch let refus as RefusTelechargementHumalis {
                    switch refus {
                    case .tropGrand: throw ErreurParoleHumalis(message: "Le modèle de transcription dépasse la taille maximale autorisée.")
                    case .interrompu: throw ErreurParoleHumalis(message: "Le téléchargement du modèle de transcription a été interrompu.")
                    default: throw ErreurParoleHumalis(message: "Le téléchargement du modèle de transcription a échoué.")
                    }
                }
                guard recu.empreinte == shaAttendu else {
                    throw ErreurParoleHumalis(message: "L'empreinte SHA-256 du modèle « \\(chemin) » ne correspond pas : fichier refusé et effacé.")
                }
                try? fm.removeItem(at: final)
                try fm.moveItem(at: partiel, to: final)
                return final
            } catch {
                try? fm.removeItem(at: partiel)
                try? fm.removeItem(at: final)
                throw error
            }
        }
    }
}

enum TranscriptionWhisperHumalis {
    /// Le texte reconnu par whisper.cpp, ou rien si son XCFramework n'est pas lié à cette application.
    static func transcrire(_ url: URL) async throws -> String? {
        #if canImport(whisper)
        let echantillons = try echantillons16k(url)
        let modele = try await ModeleTranscriptionHumalis.cheminVerifie()
        let langue = ParoleHumalis.langue
        return try await Task.detached(priority: .userInitiated) { () throws -> String in
            var reglages = whisper_context_default_params()
            // Metal sur un vrai appareil ; le simulateur n'a pas le Metal qu'il faut (whisper.cpp y calcule sur le processeur).
            #if targetEnvironment(simulator)
            reglages.use_gpu = false
            #else
            reglages.use_gpu = true
            #endif
            guard let contexte = whisper_init_from_file_with_params(modele.path, reglages) else {
                throw ErreurParoleHumalis(message: "Le modèle de transcription ne peut pas être chargé.")
            }
            defer { whisper_free(contexte) }
            var parametres = whisper_full_default_params(WHISPER_SAMPLING_GREEDY)
            parametres.print_progress = false
            parametres.print_realtime = false
            parametres.print_timestamps = false
            parametres.print_special = false
            parametres.translate = false
            parametres.no_context = true
            parametres.n_threads = Int32(max(1, min(8, ProcessInfo.processInfo.activeProcessorCount - 1)))
            let code = langue.withCString { nom -> Int32 in
                parametres.language = nom
                return echantillons.withUnsafeBufferPointer { whisper_full(contexte, parametres, $0.baseAddress, Int32($0.count)) }
            }
            guard code == 0 else { throw ErreurParoleHumalis(message: ${s(MESSAGES_PAROLE.echec)}) }
            var texte = ""
            for i in 0..<whisper_full_n_segments(contexte) {
                if let morceau = whisper_full_get_segment_text(contexte, i) { texte += String(cString: morceau) }
            }
            // Les marques de whisper.cpp pour un passage sans parole ([BLANK_AUDIO], (musique)…) ne sont pas du texte dit.
            let propre = texte.replacingOccurrences(of: "\\\\[[^\\\\]]*\\\\]|\\\\([^)]*\\\\)", with: " ", options: .regularExpression)
                .split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
            if propre.isEmpty { throw ErreurParoleHumalis.rienEntendu }
            return propre
        }.value
        #else
        NSLog("%@", "[humalis] transcrire : whisper.cpp n'est pas lié à cette application")
        return nil
        #endif
    }

    /// Le son en 16 kHz mono (Float), ce que whisper.cpp attend.
    static func echantillons16k(_ url: URL) throws -> [Float] {
        let source: AVAudioFile
        do { source = try AVAudioFile(forReading: url) } catch { throw ErreurParoleHumalis.pasUnSon }
        let tauxSource = source.processingFormat.sampleRate
        guard tauxSource > 0 else { throw ErreurParoleHumalis.pasUnSon }
        guard source.length > 0 else { throw ErreurParoleHumalis.vide }
        guard Double(source.length) / tauxSource <= TranscriptionHumalis.dureeMax else { throw ErreurParoleHumalis.tropLong }
        let ratio = TranscriptionHumalis.taux / tauxSource
        let sortieEstimee = Double(source.length) * ratio + 4096
        guard source.length <= Int64(UInt32.max),
              sortieEstimee.isFinite, sortieEstimee > 0, sortieEstimee <= Double(UInt32.max),
              let cible = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: TranscriptionHumalis.taux, channels: 1, interleaved: false),
              let convertisseur = AVAudioConverter(from: source.processingFormat, to: cible),
              let entree = AVAudioPCMBuffer(pcmFormat: source.processingFormat, frameCapacity: AVAudioFrameCount(source.length)) else { throw ErreurParoleHumalis.pasUnSon }
        do { try source.read(into: entree) } catch { throw ErreurParoleHumalis.pasUnSon }
        let capacite = AVAudioFrameCount(sortieEstimee)
        guard let sortie = AVAudioPCMBuffer(pcmFormat: cible, frameCapacity: capacite) else { throw ErreurParoleHumalis.pasUnSon }
        let fourni = ReponseUniqueHumalis()
        var erreur: NSError?
        convertisseur.convert(to: sortie, error: &erreur) { _, etat in
            guard fourni.prendre() else {
                etat.pointee = .endOfStream
                return nil
            }
            etat.pointee = .haveData
            return entree
        }
        if erreur != nil { throw ErreurParoleHumalis.pasUnSon }
        guard let canal = sortie.floatChannelData?[0], sortie.frameLength > 0 else { throw ErreurParoleHumalis.vide }
        return Array(UnsafeBufferPointer(start: canal, count: Int(sortie.frameLength)))
    }
}
#endif
`;
}
