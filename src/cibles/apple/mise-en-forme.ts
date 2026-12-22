import { MISE_EN_FORME_SWIFT } from '../commun/mise-en-forme-swift.js';

/** « texte m.contenu avec mise en forme » en SwiftUI (Humalis/MiseEnForme.swift, écrit seulement si une page s'en sert). */
export const MISE_EN_FORME_APPLE = String.raw`// Produit par Humalis : un texte venu d'une IA ou d'un serveur, mis en forme.
import SwiftUI

/** Chaque paragraphe est un seul Text, qui se replie ; les listes, les titres et les blocs de code sont de vrais éléments. */
struct TexteMisEnFormeHumalis: View {
    let texte: String

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(Array(MiseEnFormeHumalis.analyser(texte).enumerated()), id: \.offset) { _, bloc in
                VueBlocMisEnForme(bloc: bloc).padding(.leading, CGFloat(bloc.retrait) * 22)
            }
        }
        // Les adresses ont été vérifiées : https, mailto ou tel, rien d'autre ne s'ouvre.
        .environment(\.openURL, OpenURLAction { adresse in
            MiseEnFormeHumalis.adresseDeLien(Array(adresse.absoluteString.utf16)).isEmpty ? .discarded : .systemAction
        })
    }
}

private struct VueBlocMisEnForme: View {
    let bloc: BlocMisEnForme

    var body: some View {
        switch bloc.genre {
        case "titre":
            enLigne.font(bloc.nombre == 1 ? .title2.bold() : bloc.nombre == 2 ? .title3.bold() : .headline).accessibilityAddTraits(.isHeader)
        case "point":
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                if bloc.numerote { Text(verbatim: "\(bloc.nombre).").monospacedDigit() } else { Text(verbatim: "•").accessibilityHidden(true) }
                enLigne
            }
        case "code": CodeHumalis(code: bloc.code)
        case "trait": Divider()
        case "tableau": tableau
        default: enLigne
        }
    }

    /** Ses colonnes prennent la largeur de leur contenu ; trop large pour la place, il défile de côté. */
    private var tableau: some View {
        ViewThatFits(in: .horizontal) {
            grille
            ScrollView(.horizontal) { grille }
        }
    }

    private var grille: some View {
        Grid(alignment: .topLeading, horizontalSpacing: 0, verticalSpacing: 0) {
            ForEach(Array(bloc.rangees.enumerated()), id: \.offset) { rang, rangee in
                GridRow {
                    ForEach(Array(bloc.colonnes.enumerated()), id: \.offset) { x, cote in
                        let alignement: Alignment = cote == "droite" ? .topTrailing : cote == "centre" ? .top : .topLeading
                        CelluleBorneeHumalis { texte(x < rangee.count ? rangee[x] : []) }
                            .fontWeight(rang == 0 ? .semibold : nil)
                            .multilineTextAlignment(cote == "droite" ? .trailing : cote == "centre" ? .center : .leading)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: alignement)
                            .background(rang == 0 ? Color.primary.opacity(0.06) : .clear)
                            .border(Color.primary.opacity(0.18), width: 0.5)
                            .accessibilityAddTraits(rang == 0 ? .isHeader : [])
                    }
                }
            }
        }
        .fixedSize(horizontal: true, vertical: true)
    }

    private var enLigne: some View { texte(bloc.morceaux).fixedSize(horizontal: false, vertical: true) }

    private func texte(_ morceaux: [MorceauMisEnForme]) -> Text {
        var tout = AttributedString()
        for m in morceaux {
            var partie = AttributedString(m.texte)
            var sens: InlinePresentationIntent = []
            if m.gras { sens.insert(.stronglyEmphasized) }
            if m.italique { sens.insert(.emphasized) }
            if m.code { sens.insert(.code) }
            if !sens.isEmpty { partie.inlinePresentationIntent = sens }
            if !m.lien.isEmpty, let adresse = URL(string: m.lien) {
                partie.link = adresse
                partie.underlineStyle = .single
            }
            tout += partie
        }
        return Text(tout)
    }
}

/** Une cellule de tableau : la largeur de son texte, 320 points au plus ; au-delà, il passe à la ligne. */
private struct CelluleBorneeHumalis: Layout {
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        guard let vue = subviews.first else { return .zero }
        let large = vue.sizeThatFits(.unspecified).width
        return vue.sizeThatFits(ProposedViewSize(width: Swift.min(large, 320), height: nil))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size))
    }
}

${MISE_EN_FORME_SWIFT}`;
