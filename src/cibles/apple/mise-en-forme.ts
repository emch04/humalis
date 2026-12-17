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
        default: enLigne
        }
    }

    private var enLigne: some View {
        var tout = AttributedString()
        for m in bloc.morceaux {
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
        return Text(tout).fixedSize(horizontal: false, vertical: true)
    }
}

${MISE_EN_FORME_SWIFT}`;
