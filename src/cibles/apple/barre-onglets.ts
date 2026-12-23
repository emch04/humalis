import { chaineSwift } from './noms.js';

/** Un onglet de l'iPhone : son nom écrit (celui de la langue vient de OngletsLus), son icône du système ou celle du projet, sa page. */
export interface OngletApple { titre: string; icone: string; dessinee?: { nom: string; pleine?: string }; route: string }

/**
 * La vraie barre d'onglets d'Apple : le verre, la pastille qui glisse sous le doigt et ses animations viennent du système.
 * « lus » : le nom et le badge de chaque onglet se relisent quand la langue ou une donnée change.
 */
export function ongletsCompactsSwift(onglets: OngletApple[], o: { lus: boolean; dessin: boolean; seulement: boolean; insets: string }): string {
  const barre = `TabView(selection: Binding(get: { routeur.onglet }, set: { routeur.choisirOnglet($0) })) {${onglets.map((x, i) => {
    const nom = o.lus ? `lus[${i}].titre` : chaineSwift(x.titre);
    const etiquette = x.dessinee
      ? `Label { Text(verbatim: ${nom}) } icon: { IconeOngletHumalis.image(routeur.onglet == ${i} ? ${chaineSwift(x.dessinee.pleine ?? x.dessinee.nom)} : ${chaineSwift(x.dessinee.nom)}) }`
      : `Label(${nom}, systemImage: ${chaineSwift(x.icone)})`;
    return `
            NavigationStack(path: routeur.onglet == ${i} ? $routeur.chemin : .constant([])) {
                EtageHumalis(cachee: { Routeur.commun.onglet != ${i} || !Routeur.commun.chemin.isEmpty }) { ${x.route}.vue }
                    .id(routeur.vies[${i}])
                    .navigationDestination(for: Route.self) { route in route.etage.navigationBarBackButtonHidden(routeur.apresConnexion != nil || route.sansRetour)${o.seulement ? '.sansBarreOngletsHumalis()' : ''} }
            }
            .tabItem { ${etiquette} }${o.lus ? `
            .badge(lus[${i}].badge)` : ''}
            .tag(${i})`;
  }).join('')}
        }${o.dessin ? `
        // La page ouverte est à la couleur du texte ; le CSS du projet donne les siennes au reste.
        .tint(Color.primary)` : ''}${o.insets}`;
  return `    /** Sur iPhone, la vraie barre d'onglets ; chaque onglet garde sa page de départ. Sans barre latérale, une page du menu ouverte par-dessus garde son bouton retour. */
    private var ongletsCompacts: some View {
        @Bindable var routeur = Routeur.commun
        return ${o.lus ? `OngletsLus { lus in AnyView(${barre}) }` : barre}
        .onAppear { routeur.entrerDansLesOnglets() }
        .onDisappear { routeur.quitterLesOnglets() }
    }

`;
}

/** Ce qu'un badge montre : rien pour « rien », 0 et un texte vide ; « 99+ » au-delà de 99. */
export const BARRE_ONGLETS_SWIFT = String.raw`// Produit par Humalis : ce que la barre d'onglets lit, et les icônes du projet qu'elle montre.
import SwiftUI

struct OngletLu {
    let titre: String
    let badge: String?
    init(_ titre: String, _ badge: String) {
        self.titre = titre
        let nombre = Double(badge)
        self.badge = badge.isEmpty || nombre == 0 ? nil : (nombre ?? 0) > 99 ? "99+" : badge
    }
}
`;

/** Un dessin du projet dans la barre : le système en veut une image, qu'il colore lui-même. */
export const ICONES_ONGLETS_SWIFT = String.raw`
#if os(iOS)
@MainActor enum IconeOngletHumalis {
    private static var faites: [String: UIImage] = [:]
    static func image(_ nom: String) -> Image {
        if let faite = faites[nom] { return Image(uiImage: faite) }
        let rendu = ImageRenderer(content: IconeDessineeHumalis(nom: nom).foregroundStyle(.black).frame(width: 27, height: 27))
        rendu.scale = UIScreen.main.scale
        guard let image = rendu.uiImage?.withRenderingMode(.alwaysTemplate) else { return Image(systemName: "circle") }
        faites[nom] = image
        return Image(uiImage: image)
    }
}
#else
@MainActor enum IconeOngletHumalis {
    static func image(_ nom: String) -> Image { Image(systemName: "circle") }
}
#endif
`;
