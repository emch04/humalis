/**
 * La parole sur Apple (IA7, P8 et P9) : le fichier `Humalis/Parole.swift`.
 * - « transcrire note dans texte_dit » : iOS et macOS 26+, SpeechAnalyzer et SpeechTranscriber (modèle du système,
 *   installé par AssetInventory) ; avant, ou sans ce modèle, SFSpeechRecognizer avec `requiresOnDeviceRecognition`
 *   (seulement s'il sait reconnaître sans réseau). Jamais d'envoi aux
 *   serveurs d'Apple. (whisper.cpp n'est pas encore lié sur Apple : un modèle déclaré n'y sert pas encore.)
 * - « lire a voix haute texte_dit » : AVSpeechSynthesizer, avec une voix du système de la langue de l'application.
 */
import type { Application } from '../../ri/types.js';
import { DUREE_MAX_SECONDES, MESSAGES_PAROLE, TAUX_PAROLE, emploiDeLaParole, langueParole } from '../commun/parole.js';

const s = (texte: string): string => JSON.stringify(texte);

export const utiliseParoleApple = (application: Application): boolean => {
  const emploi = emploiDeLaParole(application);
  return emploi.transcrire !== undefined || emploi.lire !== undefined;
};

/** La phrase de l'autorisation de reconnaissance, demandée seulement si l'application transcrit. */
export const USAGE_RECONNAISSANCE = "L'application transcrit vos enregistrements en texte, sur l'appareil.";

export function paroleSwift(application: Application): string {
  const emploi = emploiDeLaParole(application);
  const langue = langueParole(application);
  const transcrire = emploi.transcrire !== undefined;
  return `// Produit par Humalis : la parole (« transcrire … dans … », « lire a voix haute … »), sur l'appareil.
import Foundation
import AVFoundation
${transcrire ? '#if canImport(Speech)\nimport Speech\n#endif\n' : ''}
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
        NSLog("%@", "[humalis] lire a voix haute (\\(voix.language), \\(voix.name)) : \\(propre)")
        synthetiseur.speak(phrase)
    }
}

/// « lire a voix haute texte ».
@MainActor func lireAVoixHaute(_ texte: String) {
    LecteurVoixHumalis.commun.lire(texte)
}
${transcrire ? transcriptionSwift() : ''}`;
}

function transcriptionSwift(): string {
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
        guard Double(audio.length) / audio.processingFormat.sampleRate <= dureeMax else { throw ErreurParoleHumalis.tropLong }
        let locale = Locale(identifier: ParoleHumalis.langue)
        if #available(iOS 26.0, macOS 26.0, visionOS 26.0, *) {
            if let texte = try await avecSpeechAnalyzer(audio, locale: locale) { return texte }
        }
        if let texte = try await avecSFSpeechRecognizer(fichier.url, locale: locale) { return texte }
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
        let texte = try await TranscriptionHumalis.transcrire(fichier)
        NSLog("%@", "[humalis] transcrire : \\(texte)")
        return texte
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
