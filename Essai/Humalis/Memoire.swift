// Produit par Humalis : ce qui reste sur l'appareil (« memorisee », « memorisee en secret »).
import Foundation
import Security
import SwiftUI

/** Les préférences de l'application, et le Keychain pour les secrets. */
enum Memoire {
    /** Un fichier de l'application : les réponses du serveur gardées « hors ligne » peuvent être longues. */
    private static func chemin(_ cle: String) -> URL? {
        guard let dossier = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { return nil }
        let humalis = dossier.appendingPathComponent("humalis", isDirectory: true)
        try? FileManager.default.createDirectory(at: humalis, withIntermediateDirectories: true)
        return humalis.appendingPathComponent(cle.replacingOccurrences(of: "[^A-Za-z0-9_-]", with: "_", options: .regularExpression) + ".json")
    }

    static func lire<T: Decodable>(_ cle: String, secret: Bool = false, fichier: Bool = false) -> T? {
        let donnees = fichier ? chemin(cle).flatMap { try? Data(contentsOf: $0) } : secret ? Coffre.lire(cle) : UserDefaults.standard.data(forKey: cle)
        guard let donnees else { return nil }
        return try? JSONDecoder().decode(T.self, from: donnees)
    }

    static func ecrire<T: Encodable>(_ cle: String, _ valeur: T, secret: Bool = false, fichier: Bool = false) {
        guard let donnees = try? JSONEncoder().encode(valeur) else { return }
        if fichier {
            if let url = chemin(cle) { try? donnees.write(to: url, options: .atomic) }
        } else if secret { Coffre.ecrire(cle, donnees) } else { UserDefaults.standard.set(donnees, forKey: cle) }
    }
}

/** Le Keychain : le coffre du système, chiffré et propre à l'application. */
enum Coffre {
    private static func requete(_ cle: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: Bundle.main.bundleIdentifier ?? "humalis", kSecAttrAccount as String: cle]
    }

    static func lire(_ cle: String) -> Data? {
        var q = requete(cle)
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var resultat: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &resultat) == errSecSuccess, let donnees = resultat as? Data, donnees != effacee else { return nil }
        return donnees
    }

    static func ecrire(_ cle: String, _ donnees: Data) {
        let q = requete(cle)
        // « ThisDeviceOnly » : la session et les secrets ne partent ni dans une sauvegarde ni vers un autre appareil.
        if SecItemUpdate(q as CFDictionary, [kSecValueData as String: donnees, kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly] as CFDictionary) == errSecItemNotFound {
            var ajout = q
            ajout[kSecValueData as String] = donnees
            ajout[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            SecItemAdd(ajout as CFDictionary, nil)
        }
    }

    /** Ce qui remplace une valeur que le système refuse de supprimer : elle ne se lit plus, nulle part. */
    private static let effacee = Data([0])

    /** macOS peut refuser de supprimer une entrée qu'une construction signée autrement a créée, et la laisser réécrire : la valeur est alors écrasée. */
    static func effacer(_ cle: String) {
        let q = requete(cle) as CFDictionary
        let statut = SecItemDelete(q)
        guard statut != errSecSuccess, statut != errSecItemNotFound else { return }
        SecItemUpdate(q, [kSecValueData as String: effacee] as CFDictionary)
    }
}

/** Une variable gardée : sa valeur revient au prochain lancement. */
@MainActor @propertyWrapper struct Memorisee<Valeur: Codable>: DynamicProperty {
    @State private var valeur: Valeur
    private let cle: String
    private let secret: Bool
    private let fichier: Bool

    init(wrappedValue: Valeur, _ cle: String, secret: Bool = false, fichier: Bool = false) {
        self.cle = cle
        self.secret = secret
        self.fichier = fichier
        _valeur = State(initialValue: Memoire.lire(cle, secret: secret, fichier: fichier) ?? wrappedValue)
    }

    var wrappedValue: Valeur {
        get { valeur }
        nonmutating set {
            valeur = newValue
            Memoire.ecrire(cle, newValue, secret: secret, fichier: fichier)
        }
    }

    var projectedValue: Binding<Valeur> {
        Binding(get: { wrappedValue }, set: { wrappedValue = $0 })
    }
}
