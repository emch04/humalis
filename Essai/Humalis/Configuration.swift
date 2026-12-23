// Produit par Humalis : ce que la compilation a décidé.
import Foundation

enum Configuration {
    /** L'adresse du serveur que l'application appelle (--serveur). */
    static let serveur = "http://localhost:3000"
    static let themeDeDepart: Apparence.Mode = .automatique
    static let adresseDuSite = ""
    /** La langue de l'application, envoyée au serveur (Accept-Language) : ses messages arrivent dans la langue affichée, pas dans celle de l'appareil. */
    static let langueEnvoyee = "fr"
}
