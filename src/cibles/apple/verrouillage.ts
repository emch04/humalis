/**
 * Une clé d'accès, ou « verifier identite », sur un iPhone, un iPad ou un Mac sans code : le système refuse sans rien dire de clair.
 * L'application l'explique, et ouvre les réglages que le système laisse ouvrir.
 */
export const VERROUILLAGE_SWIFT = String.raw`// Produit par Humalis : l'appareil sans code.
import LocalAuthentication
import SwiftUI

@MainActor enum VerrouillageHumalis {
    static let pourCle = "Une clé d'accès a besoin d'un code sur votre appareil. Créez-le dans Réglages, « Face ID et code » ou « Touch ID et code », puis recommencez."
    static let pourIdentite = "Pour confirmer que c'est vous, cet appareil a besoin d'un code. Créez-le dans Réglages, « Face ID et code » ou « Touch ID et code », puis recommencez."

    /** Vrai si l'appareil a un code (un mot de passe, sur Mac) ; sinon l'application l'explique, et rend faux. */
    static func proposer(_ explication: String) async -> Bool {
        var refus: NSError?
        if LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: &refus) || refus?.code != LAError.passcodeNotSet.rawValue { return true }
        guard await confirmer(explication, oui: "Ouvrir les réglages", non: "Plus tard") else { return false }
        #if os(macOS)
        if let reglages = URL(string: "x-apple.systempreferences:com.apple.Touch-ID-Settings.extension") { NSWorkspace.shared.open(reglages) }
        #elseif os(iOS) && !HUMALIS_SANS_FENETRE
        if let reglages = URL(string: UIApplication.openSettingsURLString) { await UIApplication.shared.open(reglages) }
        #endif
        return false
    }
}
`;
