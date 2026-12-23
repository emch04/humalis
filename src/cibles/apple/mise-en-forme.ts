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
    @Environment(\.allureDuCodeHumalis) private var allure

    var body: some View {
        switch bloc.genre {
        case "titre":
            enLigne.font(bloc.nombre == 1 ? .title2.bold() : bloc.nombre == 2 ? .title3.bold() : .headline).accessibilityAddTraits(.isHeader)
        case "point":
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                if bloc.numerote { Text(verbatim: "\(bloc.nombre).").monospacedDigit() } else { Text(verbatim: "•").accessibilityHidden(true) }
                enLigne
            }
        case "code": BlocDeCodeHumalis(code: bloc.code)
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
            if m.code, let allure { partie.font = allure.police; partie.foregroundColor = allure.mot.encre; partie.backgroundColor = allure.mot.fond }
            if !m.lien.isEmpty, let adresse = URL(string: m.lien) {
                partie.link = adresse
                partie.underlineStyle = .single
            }
            tout += partie
        }
        return Text(tout)
    }
}

/** L'allure du code dans une page dessinée : son bloc, son texte, une ligne ajoutée, une ligne retirée, un mot. Sans elle, celle du système. */
struct AllureDuCodeHumalis {
    struct Teinte { var encre: Color?; var fond: Color? }
    var fond: Color?
    var rayon: CGFloat = 8
    var marges = EdgeInsets(top: 12, leading: 12, bottom: 12, trailing: 12)
    var police: Font = .system(.callout, design: .monospaced)
    var encre: Color?
    var ajoute = Teinte(encre: nil, fond: Color(.sRGB, red: 0.18, green: 0.627, blue: 0.263, opacity: 0.16))
    var retire = Teinte(encre: nil, fond: Color(.sRGB, red: 0.855, green: 0.212, blue: 0.2, opacity: 0.16))
    var mot = Teinte()
}
private struct CleAllureDuCode: EnvironmentKey { static let defaultValue: AllureDuCodeHumalis? = nil }
extension EnvironmentValues { var allureDuCodeHumalis: AllureDuCodeHumalis? { get { self[CleAllureDuCode.self] } set { self[CleAllureDuCode.self] = newValue } } }

/** Un bloc de code, qui défile de côté ; dans une différence, ce qui part et ce qui arrive ont leur couleur. */
private struct BlocDeCodeHumalis: View {
    let code: String
    @Environment(\.allureDuCodeHumalis) private var allure
    private var texte: AttributedString {
        let a = allure ?? AllureDuCodeHumalis()
        return MiseEnFormeHumalis.lignesDuCode(code).enumerated().reduce(into: AttributedString()) { tout, l in
            var ligne = AttributedString((l.offset > 0 ? "\n" : "") + l.element.texte)
            if let encre = a.encre { ligne.foregroundColor = encre }
            if let teinte = l.element.sorte == "ajoute" ? a.ajoute : l.element.sorte == "retire" ? a.retire : nil {
                ligne.backgroundColor = teinte.fond
                if let encre = teinte.encre { ligne.foregroundColor = encre }
            }
            tout += ligne
        }
    }
    var body: some View {
        let a = allure ?? AllureDuCodeHumalis()
        ScrollView(.horizontal) {
            Text(texte).font(a.police)
                #if !os(watchOS) && !os(tvOS)
                .textSelection(.enabled)
                #endif
                .padding(a.marges)
        }
        .background { if let fond = a.fond { RoundedRectangle(cornerRadius: a.rayon).fill(fond) } else if allure == nil { RoundedRectangle(cornerRadius: a.rayon).fill(.secondary.opacity(0.12)) } }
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

extension MiseEnFormeHumalis {
    /** Les lignes d'un bloc de code ; dans une différence (une ligne au moins est ajoutée), « ajoute » et « retire ». La même règle que le site. */
    static func lignesDuCode(_ code: String) -> [(texte: String, sorte: String)] {
        let lignes = code.components(separatedBy: "\n")
        guard lignes.contains(where: { $0.hasPrefix("+") }), lignes.allSatisfy({ $0.isEmpty || "+-@ ".contains($0.first!) }) else { return lignes.map { ($0, "") } }
        return lignes.map { ($0, $0.hasPrefix("+") ? "ajoute" : $0.hasPrefix("-") ? "retire" : "") }
    }
}

${MISE_EN_FORME_SWIFT}`;

/** Le même texte dans une page dessinée : le CSS donne l'allure du code (Humalis/CodeDessine.swift). */
export const CODE_DESSINE_APPLE = String.raw`// Produit par Humalis : le code d'un texte mis en forme, dans une page dessinée.
import SwiftUI

struct TexteMisEnFormeDessineHumalis: View {
    let texte: String
    let pre: StyleHumalis, code: StyleHumalis, ajoute: StyleHumalis, retire: StyleHumalis, mot: StyleHumalis
    @Environment(\.echelleHumalis) private var echelle
    @Environment(\.dynamicTypeSize) private var reglage

    private func teinte(_ s: StyleHumalis) -> AllureDuCodeHumalis.Teinte { .init(encre: s.c?.couleurHumalis, fond: s.fo?.first?.c?.couleurHumalis) }
    private var allure: AllureDuCodeHumalis {
        let z = echelle * reglage.lettresHumalis, t = (code.t ?? 16) * z, p = pre.pa ?? [0, 0, 0, 0]
        return AllureDuCodeHumalis(
            fond: pre.fo?.first?.c?.couleurHumalis, rayon: (pre.ar?.first ?? 0) * echelle,
            marges: EdgeInsets(top: p[0] * echelle, leading: p[3] * echelle, bottom: p[2] * echelle, trailing: p[1] * echelle),
            police: policeHumalis(code, t), encre: code.c?.couleurHumalis, ajoute: teinte(ajoute), retire: teinte(retire), mot: teinte(mot))
    }
    var body: some View { TexteMisEnFormeHumalis(texte: texte).environment(\.allureDuCodeHumalis, allure) }
}
`;
