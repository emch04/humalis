/**
 * Une application où l'on se connecte se couvre dès qu'elle n'est plus devant : iOS garde une image de son écran pour montrer les
 * applications ouvertes, et l'écrit sur l'appareil. Rien à écrire dans le programme. Sur Mac, une fenêtre reste à côté des autres : pas de voile.
 */
export const VOILE_SWIFT = String.raw`// Produit par Humalis : l'écran couvert quand l'application n'est plus devant.
import SwiftUI

@MainActor enum VoileSessionHumalis {
    #if os(iOS)
    private static var voiles: [ObjectIdentifier: UIWindow] = [:]
    private static var installe = false

    /** Une fenêtre à part, au-dessus de tout : les fiches et les questions ouvertes sont couvertes aussi. */
    static func installer() {
        guard !installe else { return }
        installe = true
        let annonces = NotificationCenter.default
        for nom in [UIScene.willDeactivateNotification, UIScene.didEnterBackgroundNotification] {
            annonces.addObserver(forName: nom, object: nil, queue: .main) { annonce in
                let scene = annonce.object as? UIWindowScene
                MainActor.assumeIsolated { if let scene { couvrir(scene) } }
            }
        }
        for nom in [UIScene.didActivateNotification, UIScene.didDisconnectNotification] {
            annonces.addObserver(forName: nom, object: nil, queue: .main) { annonce in
                let scene = annonce.object as? UIWindowScene
                MainActor.assumeIsolated { if let scene { decouvrir(scene) } }
            }
        }
    }

    private static func couvrir(_ scene: UIWindowScene) {
        guard voiles[ObjectIdentifier(scene)] == nil else { return }
        let voile = UIWindow(windowScene: scene)
        voile.windowLevel = .alert + 1
        voile.isUserInteractionEnabled = false
        let fond = UIViewController()
        fond.view.backgroundColor = .systemBackground
        voile.rootViewController = fond
        // Montrée sans prendre le clavier : la saisie en cours est encore là au retour.
        voile.isHidden = false
        voiles[ObjectIdentifier(scene)] = voile
    }

    private static func decouvrir(_ scene: UIWindowScene) {
        voiles.removeValue(forKey: ObjectIdentifier(scene))?.isHidden = true
    }
    #else
    static func installer() {}
    #endif
}
`;
