/**
 * Le téléchargement borné des modèles sur Apple (`Humalis/TelechargementBorne.swift`), partagé par les modèles d'IA de
 * l'appareil (IA5, `IaAppareil.swift`) et le modèle de transcription (IA7, `Parole.swift`).
 *
 * `URLSession.download` écrit tout le fichier avant de rendre la main : un serveur qui n'annonce pas sa taille (ou qui
 * ment) remplirait le disque avant le contrôle. Ici chaque morceau est écrit et haché à son arrivée, et le transfert est
 * coupé dès que la taille maximale est dépassée (annoncée ou reçue), comme en Kotlin et en JavaScript.
 */

export const NOM_TELECHARGEMENT_SWIFT = 'Humalis/TelechargementBorne.swift';

export const TELECHARGEMENT_BORNE_SWIFT = String.raw`// Produit par Humalis : le téléchargement borné des modèles (IA5, IA7).
import Foundation
import CryptoKit

/// Ce qu'un téléchargement borné refuse.
enum RefusTelechargementHumalis: Error, Sendable, Equatable {
    case tropGrand
    case interrompu
    case redirection
    case statut(Int)
    case reseau
}

private actor FileTelechargementHumalis {
    static let commun = FileTelechargementHumalis()
    private var enCours: [String: Task<URL, Error>] = [:]

    func executer(_ cle: String, travail: @escaping @Sendable () async throws -> URL) async throws -> URL {
        if let t = enCours[cle] { return try await t.value }
        let t = Task { try await travail() }
        enCours[cle] = t
        defer { enCours.removeValue(forKey: cle) }
        return try await t.value
    }
}

/// Télécharge en flux vers un fichier : chaque morceau est écrit et haché à son arrivée ; au-delà de la taille maximale
/// (annoncée ou reçue), le transfert est coupé et le fichier effacé. Une redirection vers une adresse qui n'est pas sûre
/// ou une chaîne trop longue (> 5 redirections) est refusée. Rend l'empreinte SHA-256 (en hexadécimal) et le nombre d'octets reçus.
final class TelechargementBorneHumalis: NSObject, URLSessionDataDelegate, @unchecked Sendable {
    private let tailleMax: Int64
    private let estSure: @Sendable (URL) -> Bool
    private let fichier: FileHandle
    private var hachage = SHA256()
    private var recus: Int64 = 0
    private var attendus: Int64 = -1
    private var redirections = 0
    private var refus: RefusTelechargementHumalis?
    private var suite: CheckedContinuation<(empreinte: String, octets: Int64), Error>?

    private init(fichier: FileHandle, tailleMax: Int64, estSure: @escaping @Sendable (URL) -> Bool) {
        self.fichier = fichier
        self.tailleMax = tailleMax
        self.estSure = estSure
    }

    static func unParCle(_ cle: String, travail: @escaping @Sendable () async throws -> URL) async throws -> URL {
        try await FileTelechargementHumalis.commun.executer(cle, travail: travail)
    }

    static func telecharger(_ url: URL, vers destination: URL, tailleMax: Int64, estSure: @escaping @Sendable (URL) -> Bool) async throws -> (empreinte: String, octets: Int64) {
        guard tailleMax > 0 else { throw RefusTelechargementHumalis.tropGrand }
        guard estSure(url) else { throw RefusTelechargementHumalis.redirection }
        let fm = FileManager.default
        let temporaire = destination.deletingLastPathComponent().appendingPathComponent(".\\(destination.lastPathComponent).\\(UUID().uuidString)")
        try? fm.removeItem(at: temporaire)
        guard fm.createFile(atPath: temporaire.path, contents: nil) else { throw RefusTelechargementHumalis.reseau }
        let fichier = try FileHandle(forWritingTo: temporaire)
        let travail = TelechargementBorneHumalis(fichier: fichier, tailleMax: tailleMax, estSure: estSure)
        // Une seule file pour le délégué : les morceaux arrivent l'un après l'autre.
        let file = OperationQueue()
        file.maxConcurrentOperationCount = 1
        let session = URLSession(configuration: .ephemeral, delegate: travail, delegateQueue: file)
        defer { session.finishTasksAndInvalidate() }
        do {
            let resultat = try await withCheckedThrowingContinuation { (suite: CheckedContinuation<(empreinte: String, octets: Int64), Error>) in
                file.addOperation {
                    travail.suite = suite
                    session.dataTask(with: url).resume()
                }
            }
            try? fm.removeItem(at: destination)
            try fm.moveItem(at: temporaire, to: destination)
            return resultat
        } catch {
            try? fm.removeItem(at: temporaire)
            try? fm.removeItem(at: destination)
            throw error
        }
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse, completionHandler: @escaping @Sendable (URLSession.ResponseDisposition) -> Void) {
        guard let http = response as? HTTPURLResponse else { refus = .reseau; completionHandler(.cancel); return }
        if (300..<400).contains(http.statusCode) { refus = .redirection; completionHandler(.cancel); return }
        guard (200..<300).contains(http.statusCode) else { refus = .statut(http.statusCode); completionHandler(.cancel); return }
        attendus = http.expectedContentLength
        if attendus > tailleMax { refus = .tropGrand; completionHandler(.cancel); return }
        completionHandler(.allow)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        guard refus == nil else { return }
        recus += Int64(data.count)
        if recus > tailleMax { refus = .tropGrand; dataTask.cancel(); return }
        hachage.update(data: data)
        do { try fichier.write(contentsOf: data) } catch { refus = .reseau; dataTask.cancel() }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
        if let url = request.url, estSure(url), redirections < 5 {
            redirections += 1
            completionHandler(request)
        } else {
            refus = .redirection
            completionHandler(nil)
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        try? fichier.close()
        guard let suite else { return }
        self.suite = nil
        if let refus { suite.resume(throwing: refus); return }
        if error != nil { suite.resume(throwing: RefusTelechargementHumalis.reseau); return }
        if attendus > 0, recus != attendus { suite.resume(throwing: RefusTelechargementHumalis.interrompu); return }
        suite.resume(returning: (hachage.finalize().map { String(format: "%02x", $0) }.joined(), recus))
    }
}
`;
