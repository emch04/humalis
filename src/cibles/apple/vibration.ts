/** « vibration legere au toucher », sur iPhone : le même retour que les réglages du système ; rien sur iPad et Mac, qui n'ont pas de moteur. */
export const VIBRATION_SWIFT = String.raw`// Produit par Humalis : « vibration legere au toucher ».
import SwiftUI

@MainActor enum VibrationHumalis {
    #if os(iOS)
    private static let moteur = UIImpactFeedbackGenerator(style: .light)
    /** Chaque bouton, lien ou carte touché. « Retour système » éteint dans Réglages : iOS ne joue rien. */
    static func toucher() {
        moteur.impactOccurred(intensity: 0.7)
        moteur.prepare()
    }
    #else
    static func toucher() {}
    #endif
}
`;
