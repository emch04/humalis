import { MISE_EN_FORME_SWIFT } from '../commun/mise-en-forme-swift.js';

/** « texte m.contenu avec mise en forme » en SwiftUI (Humalis/MiseEnForme.swift, écrit seulement si une page s'en sert). */
export const MISE_EN_FORME_APPLE = String.raw`// Produit par Humalis : un texte venu d'une IA ou d'un serveur, mis en forme.
import SwiftUI

/** Chaque paragraphe est un seul Text, qui se replie ; les listes, les titres et les blocs de code sont de vrais éléments. */
struct TexteMisEnFormeHumalis: View {
    let texte: String
    @Environment(\.allureDuTexteHumalis) private var ecriture

    var body: some View {
        // Dans une page dessinée, les écarts du site : 0,6 em entre deux blocs, 1,5 em de retrait par liste.
        VStack(alignment: .leading, spacing: ecriture.map { $0.taille * 0.6 } ?? 8) {
            ForEach(Array(MiseEnFormeHumalis.analyser(texte).enumerated()), id: \.offset) { _, bloc in
                VueBlocMisEnForme(bloc: bloc).padding(.leading, CGFloat(bloc.retrait) * (ecriture.map { $0.taille * 1.5 } ?? 22))
            }
        }
        .modifier(EncreHumalis(encre: ecriture?.encre))
        // Les adresses ont été vérifiées : https, mailto ou tel, rien d'autre ne s'ouvre.
        .environment(\.openURL, OpenURLAction { adresse in
            MiseEnFormeHumalis.adresseDeLien(Array(adresse.absoluteString.utf16)).isEmpty ? .discarded : .systemAction
        })
    }
}

/** La couleur du texte que donne la page ; sans elle, celle de la vue. */
private struct EncreHumalis: ViewModifier {
    let encre: Color?
    func body(content: Content) -> some View { if let encre { content.foregroundStyle(encre) } else { content } }
}

private struct VueBlocMisEnForme: View {
    let bloc: BlocMisEnForme
    @Environment(\.allureDuCodeHumalis) private var allure
    @Environment(\.allureDuTexteHumalis) private var ecriture
    /** Le gris des traits du site (« rgb(127 127 127) »), qui se voit sur un fond clair comme sur un fond sombre. */
    private static let gris = Color(.sRGB, red: 127 / 255, green: 127 / 255, blue: 127 / 255)

    var body: some View {
        switch bloc.genre {
        case "titre": titre.accessibilityAddTraits(.isHeader)
        case "point":
            ecrit(HStack(alignment: .firstTextBaseline, spacing: 6) {
                if bloc.numerote { Text(verbatim: "\(bloc.nombre).").monospacedDigit() } else { Text(verbatim: "•").accessibilityHidden(true) }
                enLigne
            }, ecriture?.corps)
        case "code": BlocDeCodeHumalis(code: bloc.code)
        case "trait":
            if let ecriture { Rectangle().fill(Self.gris.opacity(0.35)).frame(height: ecriture.point).accessibilityHidden(true) } else { Divider() }
        case "tableau": ecrit(tableau, ecriture?.corps, autour: false)
        default: ecrit(enLigne, ecriture?.corps)
        }
    }

    /** Dans une page dessinée, le titre du site ; ailleurs, celui du système. */
    @ViewBuilder private var titre: some View {
        if let ecriture { ecrit(enLigne, ecriture.titres[min(max(bloc.nombre, 1), 3) - 1]) }
        else { enLigne.font(bloc.nombre == 1 ? .title2.bold() : bloc.nombre == 2 ? .title3.bold() : .headline) }
    }

    /**
     * La police et la hauteur de ligne du CSS ; sans page dessinée, celles de la vue. Comme le navigateur, la moitié de l'écart
     * se met au-dessus de la première ligne et l'autre sous la dernière (« autour ») ; un tableau le garde dans ses cases.
     */
    @ViewBuilder private func ecrit<V: View>(_ vue: V, _ e: AllureDuTexteHumalis.Ecriture?, autour: Bool = true) -> some View {
        if let e { vue.font(e.police).lineSpacing(e.ecart).padding(.vertical, autour ? e.ecart / 2 : 0) } else { vue }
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
                        // Dans une page dessinée, la case du site : 0,35 em et 0,75 em autour du texte, un trait gris d'un pixel.
                        CelluleBorneeHumalis { texte(x < rangee.count ? rangee[x] : []) }
                            .fontWeight(rang == 0 ? .semibold : nil)
                            .multilineTextAlignment(cote == "droite" ? .trailing : cote == "centre" ? .center : .leading)
                            .padding(.horizontal, ecriture.map { $0.taille * 0.75 } ?? 10)
                            .padding(.vertical, ecriture.map { $0.taille * 0.35 } ?? 6)
                            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: alignement)
                            .background(rang == 0 ? (ecriture == nil ? Color.primary.opacity(0.06) : Self.gris.opacity(0.1)) : .clear)
                            .border(ecriture == nil ? Color.primary.opacity(0.18) : Self.gris.opacity(0.35), width: ecriture?.point ?? 0.5)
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

/**
 * L'allure du texte dans une page dessinée : celle que le CSS donne aux paragraphes ; les titres, les listes et les tableaux
 * en dérivent comme sur le site. Sans elle, celle de la vue.
 */
struct AllureDuTexteHumalis {
    /** Une police, et l'espace ajouté entre ses lignes pour la hauteur de ligne du CSS. */
    struct Ecriture { var police: Font; var ecart: CGFloat = 0 }
    /** La taille des lettres des paragraphes, en points : les écarts du site se comptent en « em ». */
    var taille: CGFloat
    /** Un pixel du CSS, en points : l'épaisseur des traits. */
    var point: CGFloat = 1
    var corps: Ecriture
    /** Les titres de niveau 1, 2 et 3. */
    var titres: [Ecriture]
    /** La couleur du texte, quand la page la donne ; sinon celle de la vue. */
    var encre: Color?
}
private struct CleAllureDuTexte: EnvironmentKey { static let defaultValue: AllureDuTexteHumalis? = nil }
extension EnvironmentValues { var allureDuTexteHumalis: AllureDuTexteHumalis? { get { self[CleAllureDuTexte.self] } set { self[CleAllureDuTexte.self] = newValue } } }

/** L'allure du code dans une page dessinée : son bloc, son texte, une ligne ajoutée, une ligne retirée, un mot. Sans elle, celle du système. */
struct AllureDuCodeHumalis {
    struct Teinte { var encre: Color?; var fond: Color? }
    /** Un côté du bord du bloc : son épaisseur en points, sa couleur. */
    struct Trait: Equatable { var epaisseur: CGFloat; var couleur: Color }
    var fond: Color?
    var rayon: CGFloat = 8
    var marges = EdgeInsets(top: 12, leading: 12, bottom: 12, trailing: 12)
    /** Le bord du bloc (« border »), en haut, à droite, en bas, à gauche. */
    var bords: [Trait?] = [nil, nil, nil, nil]
    var police: Font = .system(.callout, design: .monospaced)
    /** L'espace ajouté entre deux lignes de code pour la hauteur de ligne du CSS. */
    var interligne: CGFloat = 0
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
        let e = a.bords.map { $0?.epaisseur ?? 0 }
        ScrollView(.horizontal) {
            Text(texte).font(a.police).lineSpacing(a.interligne).padding(.vertical, a.interligne / 2)
                #if !os(watchOS) && !os(tvOS)
                .textSelection(.enabled)
                #endif
                .padding(a.marges)
        }
        // Le bord prend sa place autour du texte, comme dans le navigateur.
        .padding(EdgeInsets(top: e[0], leading: e[3], bottom: e[2], trailing: e[1]))
        .background { if let fond = a.fond { RoundedRectangle(cornerRadius: a.rayon).fill(fond) } else if allure == nil { RoundedRectangle(cornerRadius: a.rayon).fill(.secondary.opacity(0.12)) } }
        .overlay { BordsDuCodeHumalis(bords: a.bords, rayon: a.rayon).accessibilityHidden(true) }
    }
}

/** Le bord d'un bloc de code : un seul trait arrondi quand les quatre côtés sont pareils, sinon chaque côté à sa place. */
private struct BordsDuCodeHumalis: View {
    let bords: [AllureDuCodeHumalis.Trait?]
    let rayon: CGFloat
    var body: some View {
        if let premier = bords[0], bords.allSatisfy({ $0 == premier }) {
            RoundedRectangle(cornerRadius: rayon).strokeBorder(premier.couleur, lineWidth: premier.epaisseur)
        } else {
            ZStack {
                if let t = bords[0] { Rectangle().fill(t.couleur).frame(height: t.epaisseur).frame(maxHeight: .infinity, alignment: .top) }
                if let t = bords[1] { Rectangle().fill(t.couleur).frame(width: t.epaisseur).frame(maxWidth: .infinity, alignment: .trailing) }
                if let t = bords[2] { Rectangle().fill(t.couleur).frame(height: t.epaisseur).frame(maxHeight: .infinity, alignment: .bottom) }
                if let t = bords[3] { Rectangle().fill(t.couleur).frame(width: t.epaisseur).frame(maxWidth: .infinity, alignment: .leading) }
            }
        }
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
    /** Le style d'un paragraphe (« mef-p »), quand la page le donne ; sans lui, celui du bloc de code, qui hérite du texte sa police, sa taille et son interligne. */
    let p: StyleHumalis?
    @Environment(\.echelleHumalis) private var echelle
    @Environment(\.dynamicTypeSize) private var reglage

    init(texte: String, pre: StyleHumalis, code: StyleHumalis, ajoute: StyleHumalis, retire: StyleHumalis, mot: StyleHumalis, p: StyleHumalis? = nil) {
        self.texte = texte; self.pre = pre; self.code = code; self.ajoute = ajoute; self.retire = retire; self.mot = mot; self.p = p
    }

    private func teinte(_ s: StyleHumalis) -> AllureDuCodeHumalis.Teinte { .init(encre: s.c?.couleurHumalis, fond: s.fo?.first?.c?.couleurHumalis) }
    /** L'espace à ajouter entre deux lignes pour la hauteur de ligne du CSS ; rien sans elle (« normal ») ou plus serrée que la police. */
    private func ecart(_ s: StyleHumalis, _ z: CGFloat) -> CGFloat {
        let t = (s.t ?? 16) * z
        guard let voulue = s.lp.map({ $0 * z }) ?? s.li.map({ $0 * t }) else { return 0 }
        return max(0, voulue - hauteurNaturelleHumalis(s, z))
    }
    var allure: AllureDuCodeHumalis {
        let z = echelle * reglage.lettresHumalis, t = (code.t ?? 16) * z, p = pre.pa ?? [0, 0, 0, 0], bd = pre.bd ?? []
        return AllureDuCodeHumalis(
            fond: pre.fo?.first?.c?.couleurHumalis, rayon: (pre.ar?.first ?? 0) * echelle,
            marges: EdgeInsets(top: p[0] * echelle, leading: p[3] * echelle, bottom: p[2] * echelle, trailing: p[1] * echelle),
            bords: (0..<4).map { i in (i < bd.count ? bd[i] : nil).map { AllureDuCodeHumalis.Trait(epaisseur: $0.e * echelle, couleur: $0.c.couleurHumalis) } },
            police: policeHumalis(code, t), interligne: ecart(code, z), encre: code.c?.couleurHumalis, ajoute: teinte(ajoute), retire: teinte(retire), mot: teinte(mot))
    }
    var allureDuTexte: AllureDuTexteHumalis {
        let z = echelle * reglage.lettresHumalis
        var s = p ?? pre
        // La chasse fixe que le CSS donnerait au bloc de code ne vaut pas pour les paragraphes.
        if p == nil, s.f == "monospace" { s.f = nil }
        func ecriture(_ s: StyleHumalis) -> AllureDuTexteHumalis.Ecriture {
            let police = policeHumalis(s, (s.t ?? 16) * z)
            return .init(police: s.it == true ? police.italic() : police, ecart: ecart(s, z))
        }
        // Les titres du site : 1,35, 1,2 et 1,1 fois la taille du texte, en demi-gras, sur des lignes de 1,3 fois leur taille.
        let titres = [1.35, 1.2, 1.1].map { k -> AllureDuTexteHumalis.Ecriture in
            var titre = s
            titre.t = (s.t ?? 16) * k; titre.g = 600; titre.li = 1.3; titre.lp = nil
            return ecriture(titre)
        }
        return AllureDuTexteHumalis(taille: (s.t ?? 16) * z, point: echelle, corps: ecriture(s), titres: titres, encre: p?.c?.couleurHumalis)
    }
    var body: some View { TexteMisEnFormeHumalis(texte: texte).environment(\.allureDuCodeHumalis, allure).environment(\.allureDuTexteHumalis, allureDuTexte) }
}
`;
