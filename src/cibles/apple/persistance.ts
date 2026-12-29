export const PERSISTANCE_SWIFT = String.raw`// Produit par Humalis : les parties et les succès locaux.
import Darwin
import Foundation

enum PartiesHumalis {
    private struct Partie: Codable {
        let nom: String
        let date: String
        let version: Double
        let etat: ValeurHumalis
    }

    private struct Emplacement: Codable {
        let nom: String
        let date: String
        let version: Double
    }

    private struct Succes: Codable {
        let nom: String
        let titre: String
        let description: String
    }

    private static let verrou = NSLock()
    nonisolated(unsafe) private static var titres: [String: Succes] = [:]

    private static func dossier() throws -> URL {
        let racine = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: false)
        return racine.appendingPathComponent(Bundle.main.bundleIdentifier ?? "humalis", isDirectory: true)
            .appendingPathComponent("sauvegardes", isDirectory: true)
    }

    private static func cle(_ genre: String, _ nom: String) -> String {
        genre + "-" + empreinteHumalis(nom) + ".json"
    }

    private static func ecrire<T: Encodable>(_ valeur: T, _ cle: String) throws {
        do {
            let dossier = try dossier()
            try FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true)
            let charge = try JSONEncoder().encode(valeur)
            let entete = empreinteHumalis(String(decoding: charge, as: UTF8.self)) + "\n"
            var donnees = Data(entete.utf8)
            donnees.append(charge)
            let temporaire = dossier.appendingPathComponent("." + UUID().uuidString + ".tmp")
            defer { try? FileManager.default.removeItem(at: temporaire) }
            try donnees.write(to: temporaire, options: .withoutOverwriting)
            let fichier = try FileHandle(forWritingTo: temporaire)
            defer { try? fichier.close() }
            try fichier.synchronize()
            let destination = dossier.appendingPathComponent(cle)
            guard rename(temporaire.path, destination.path) == 0 else {
                throw ErreurHumalis.refus("Impossible d’écrire dans le stockage local.")
            }
            let repertoire = open(dossier.path, O_RDONLY)
            if repertoire >= 0 {
                _ = fsync(repertoire)
                close(repertoire)
            }
        } catch {
            throw ErreurHumalis.refus("Impossible d’écrire dans le stockage local.")
        }
    }

    @inline(never) @_semantics("optimize.sil.specialize.generic.never")
    private static func lire<T: Decodable>(_ type: T.Type, _ cle: String) throws -> T {
        do {
            let donnees = try Data(contentsOf: dossier().appendingPathComponent(cle))
            let charge = Data(donnees.dropFirst(65))
            guard donnees.count >= 65, donnees[64] == 10,
                  empreinteHumalis(String(decoding: charge, as: UTF8.self)) == String(decoding: donnees.prefix(64), as: UTF8.self)
            else { throw ErreurHumalis.refus("La partie est illisible.") }
            return try JSONDecoder().decode(type, from: charge)
        } catch let erreur as CocoaError where erreur.code == .fileReadNoSuchFile || erreur.code == .fileNoSuchFile {
            throw ErreurHumalis.refus("La partie est absente.")
        } catch {
            throw ErreurHumalis.refus("La partie est illisible.")
        }
    }

    private static func serialisable(_ valeur: ValeurHumalis) -> Bool {
        switch valeur {
        case .nombre(let nombre): return nombre.isFinite
        case .fiche(let champs): return champs.values.allSatisfy(serialisable)
        case .liste(let elements): return elements.allSatisfy(serialisable)
        case .rien: return false
        default: return true
        }
    }

    private static func versionValide(_ version: Double) -> Bool {
        version >= 1 && version <= 9_007_199_254_740_991 && version.rounded(.towardZero) == version
    }

    static func enregistrerPartie(_ etat: ValeurHumalis, _ nom: String, _ version: Double) throws {
        guard case .fiche = etat, serialisable(etat) else { throw ErreurHumalis.refus("La partie doit contenir une fiche sérialisable.") }
        guard versionValide(version) else { throw ErreurHumalis.refus("La version de la partie doit être un entier positif.") }
        let format = ISO8601DateFormatter()
        format.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        try ecrire(Partie(nom: nom, date: format.string(from: Date()), version: version, etat: etat), cle("partie", nom))
    }

    private static func partie(_ cleFichier: String) throws -> Partie {
        let resultat = try lire(Partie.self, cleFichier)
        guard cle("partie", resultat.nom) == cleFichier, versionValide(resultat.version),
              case .fiche = resultat.etat, serialisable(resultat.etat)
        else { throw ErreurHumalis.refus("La partie est illisible.") }
        return resultat
    }

    static func lirePartie<T: Decodable>(_ nom: String, _ type: T.Type) throws -> T {
        let fiche = try partie(cle("partie", nom)).etat
        do {
            return try JSONDecoder().decode(type, from: JSONEncoder().encode(fiche))
        } catch {
            throw ErreurHumalis.refus("La partie est incompatible avec la fiche de destination.")
        }
    }

    static func versionPartie(_ nom: String) throws -> Double { try partie(cle("partie", nom)).version }
    static func partieExiste(_ nom: String) -> Bool { (try? partie(cle("partie", nom))) != nil }

    static func supprimerPartie(_ nom: String) throws {
        do {
            try FileManager.default.removeItem(at: dossier().appendingPathComponent(cle("partie", nom)))
        } catch let erreur as CocoaError where erreur.code == .fileNoSuchFile || erreur.code == .fileReadNoSuchFile {
            return
        } catch {
            throw ErreurHumalis.refus("Impossible de supprimer la partie.")
        }
    }

    private static func fichiers(_ genre: String) -> [String] {
        let noms = (try? FileManager.default.contentsOfDirectory(atPath: dossier().path)) ?? []
        return noms.filter { $0.hasPrefix(genre + "-") && $0.hasSuffix(".json") }
    }

    private static func convertir<T: Decodable, S: Encodable>(_ valeurs: [S], _ type: T.Type) -> [T] {
        (try? JSONDecoder().decode([T].self, from: JSONEncoder().encode(valeurs))) ?? []
    }

    static func partiesSauvegardees<T: Decodable>(_ type: T.Type) -> [T] {
        let parties = fichiers("partie").compactMap { try? partie($0) }.sorted { $0.nom.utf8.lexicographicallyPrecedes($1.nom.utf8) }
        return convertir(parties.map { Emplacement(nom: $0.nom, date: $0.date, version: $0.version) }, type)
    }

    static func declarerSucces(_ nom: String, _ titre: String, _ description: String) {
        verrou.lock()
        defer { verrou.unlock() }
        titres[nom] = Succes(nom: nom, titre: titre, description: description)
    }

    private static func titre(_ nom: String) -> Succes? {
        verrou.lock()
        defer { verrou.unlock() }
        return titres[nom]
    }

    private static func succes(_ cleFichier: String) -> Succes? {
        guard let valeur = try? lire(Succes.self, cleFichier), cle("succes", valeur.nom) == cleFichier else { return nil }
        return valeur
    }

    static func debloquerSucces(_ nom: String) throws {
        if succesEstDebloque(nom) { return }
        try ecrire(titre(nom) ?? Succes(nom: nom, titre: nom, description: ""), cle("succes", nom))
    }

    static func succesEstDebloque(_ nom: String) -> Bool { succes(cle("succes", nom)) != nil }

    static func succesDebloques<T: Decodable>(_ type: T.Type) -> [T] {
        let obtenus = fichiers("succes").compactMap { succes($0) }.sorted { $0.nom.utf8.lexicographicallyPrecedes($1.nom.utf8) }
        return convertir(obtenus.map { titre($0.nom) ?? $0 }, type)
    }
}
`;
