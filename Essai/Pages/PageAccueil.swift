// Produit par Humalis.
import SwiftUI

struct PageAccueil: View {

  var body: some View {
    Group {
    #if os(macOS)
    PageDessineeHumalis(largeur: 1000, hauteur: 700, titre: "Bonjour") {
      BoitePageHumalis(varianteHumalis(StylesDessines.s1, StylesDessines.s7)) {
          BoiteHumalis(varianteHumalis(StylesDessines.s2, StylesDessines.s8)) {
            Text(verbatim: "Bonjour")
              .modifier(StyleTexteHumalis(varianteHumalis(StylesDessines.s2, StylesDessines.s8)))
          }
            .itemHumalis(varianteHumalis(StylesDessines.s2, StylesDessines.s8))
            .accessibilityAddTraits(.isHeader)
            .accessibilityIdentifier("titre_bonjour")
          Button {  } label: {
            BoiteHumalis(StylesDessines.s4) {
              Text(verbatim: "Valider")
                .modifier(StyleTexteHumalis(StylesDessines.s4))
            }
              .modifier(CibleTactileHumalis())
          }
            .buttonStyle(BoutonDessineHumalis())
            .itemHumalis(StylesDessines.s4)
            .accessibilityIdentifier("bouton_valider")
          Button {  } label: {
            BoiteHumalis(StylesDessines.s4) {
              Text(verbatim: "Enregistrer la fiche")
                .modifier(StyleTexteHumalis(StylesDessines.s4))
            }
              .modifier(CibleTactileHumalis())
          }
            .buttonStyle(BoutonDessineHumalis())
            .itemHumalis(StylesDessines.s4)
            .accessibilityIdentifier("bouton_enregistrer_la_fiche")
          BoiteHumalis(StylesDessines.s5) {
            Text(verbatim: "Un mot")
              .modifier(StyleTexteHumalis(StylesDessines.s5))
          }
            .itemHumalis(StylesDessines.s5)
            .accessibilityIdentifier("texte_un_mot")
      }
    }
    #else
    PageDessineeHumalis(largeur: 1000, hauteur: 700, fond: varianteHumalis(StylesDessines.s0, StylesDessines.s6)) {
      BoitePageHumalis(varianteHumalis(StylesDessines.s1, StylesDessines.s7)) {
          BoiteHumalis(varianteHumalis(StylesDessines.s2, StylesDessines.s8)) {
            Text(verbatim: "Bonjour")
              .modifier(StyleTexteHumalis(varianteHumalis(StylesDessines.s2, StylesDessines.s8)))
          }
            .itemHumalis(varianteHumalis(StylesDessines.s2, StylesDessines.s8))
            .accessibilityAddTraits(.isHeader)
            .accessibilityIdentifier("titre_bonjour")
          Button {  } label: {
            BoiteHumalis(StylesDessines.s4) {
              Text(verbatim: "Valider")
                .modifier(StyleTexteHumalis(StylesDessines.s4))
            }
              .modifier(CibleTactileHumalis())
          }
            .buttonStyle(.plain)
            .itemHumalis(StylesDessines.s4)
            .accessibilityIdentifier("bouton_valider")
          Button {  } label: {
            BoiteHumalis(StylesDessines.s4) {
              Text(verbatim: "Enregistrer la fiche")
                .modifier(StyleTexteHumalis(StylesDessines.s4))
            }
              .modifier(CibleTactileHumalis())
          }
            .buttonStyle(.plain)
            .itemHumalis(StylesDessines.s4)
            .accessibilityIdentifier("bouton_enregistrer_la_fiche")
          BoiteHumalis(StylesDessines.s5) {
            Text(verbatim: "Un mot")
              .modifier(StyleTexteHumalis(StylesDessines.s5))
          }
            .itemHumalis(StylesDessines.s5)
            .accessibilityIdentifier("texte_un_mot")
      }
    }
    #endif
    }
  }
}
