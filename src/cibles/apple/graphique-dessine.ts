/**
 * Un graphique dans une page « dessinee pour » : la géométrie du site (la même fonction JavaScript, calculerGraphique),
 * exécutée sur l'appareil par JavaScriptCore, puis chaque forme dessinée avec le style que le CSS donne à sa partie
 * (« .courbe .humalis-graphique-courbe { stroke: … } »). Les mêmes données donnent le même dessin que sur le site. La lecture du site
 * (lireGraphique : les points qu'on touche, survole ou parcourt au clavier, et le dessin qui défile) tourne aussi telle quelle.
 */
import { GEOMETRIE_JS } from '../commun/graphique/geometrie.js';
import { LECTURE_JS } from '../web/graphique.js';

export const GRAPHIQUE_DESSINE_SWIFT = String.raw`// Produit par Humalis : les graphiques des pages dessinées, avec la géométrie du site.
import SwiftUI
import JavaScriptCore

struct FormeGrapheHumalis: Decodable, Hashable {
    var type: String
    var role: String
    var x1: Double?, y1: Double?, x2: Double?, y2: Double?
    var x: Double?, y: Double?, r: Double?, largeur: Double?, hauteur: Double?
    var texte: String?, ancre: String?, d: String?, couleur: String?, titre: String?
}

struct GrapheHumalis: Decodable, Hashable {
    struct Legende: Decodable, Hashable { var nom: String; var couleur: String; var repere: String }
    struct Table: Decodable, Hashable { var entetes: [String]; var lignes: [[String]] }
    var largeur: Double
    var hauteur: Double
    var taille: Double
    var vide: Bool
    var formes: [FormeGrapheHumalis]
    var legende: [Legende]
    var table: Table
}

/** Un point qu'on lit : sa ligne, sa place dans le dessin, son étiquette et ses valeurs déjà écrites, comme dans la bulle du site. */
struct PointLuHumalis: Decodable, Hashable {
    var index: Int
    var x: Double, y: Double
    var libelle: String
    var lignes: [String]
    /** Ce que dit un point, à voix haute : « 12 oct., Commandes : 4 », comme sur le site. */
    var phrase: String { ([libelle] + lignes).joined(separator: ", ") }
}

/** Le graphique prêt à lire (lireGraphique, la fonction du site) : sa géométrie, ses points, la ligne de chaque forme, et s'il défile. */
struct LectureGrapheHumalis: Decodable, Hashable {
    var graphe: GrapheHumalis
    var points: [PointLuHumalis]
    var lignesDesFormes: [Int]
    var gauche: Double, haut: Double, bas: Double
    var defilant: Bool

    /** La ligne sous le doigt ou le pointeur, en unités du dessin : la part touchée, sinon le point le plus proche en largeur. */
    func ligneSous(x: Double, y: Double, camembert: Bool) -> Int? {
        guard camembert else { return points.min { abs($0.x - x) < abs($1.x - x) }?.index }
        for (j, f) in graphe.formes.enumerated() where f.type == "chemin" && f.role == "part" && j < lignesDesFormes.count && lignesDesFormes[j] >= 0 {
            if cheminSvgHumalis(f.d ?? "", 1).contains(CGPoint(x: x, y: y)) { return lignesDesFormes[j] }
        }
        return nil
    }

    /** Les flèches, Début et Fin : la ligne suivante ; rien, la touche ne sert pas. Sans ligne lue, la droite va à la première, la gauche à la dernière. */
    func suivante(apres lu: Int?, _ touche: KeyEquivalent) -> Int? {
        guard !points.isEmpty else { return nil }
        let rang = points.firstIndex { $0.index == lu }
        switch touche {
        case .rightArrow: return points[rang.map { min(points.count - 1, $0 + 1) } ?? 0].index
        case .leftArrow: return points[rang.map { max(0, $0 - 1) } ?? points.count - 1].index
        case .home: return points[0].index
        case .end: return points[points.count - 1].index
        default: return nil
        }
    }
}

/** La géométrie du site, chargée une fois. */
@MainActor enum MoteurGraphiqueHumalis {
    private static var memoire: [String: LectureGrapheHumalis] = [:]
    private static let contexte: JSContext? = {
        guard let c = JSContext() else { return nil }
        c.evaluateScript(#"""
GEOMETRIE
LECTURE_DU_SITE
function lireGrapheHumalis(config, lignes, formater, largeur) {
  return lireGraphique(config, largeur, function (reglage, l) { return calculerGraphique(reglage, lignes, formater, l); });
}
"""#)
        return c
    }()

    static func lire(genre: GenreGraphique, etiquettes: [String], series: [SerieHumalis], couleurs: [String], proportions: [Double]?, devise: DeviseHumalis?, adoucie: Bool = false, largeur: Double, nomEtiquettes: String = "Libellé", nomPart: String = "Part") -> LectureGrapheHumalis? {
        let lignes: [[String: Any]] = etiquettes.indices.map { i in
            var l: [String: Any] = ["e": etiquettes[i]]
            for (k, s) in series.enumerated() where i < s.valeurs.count { l["s\(k)"] = s.valeurs[i] }
            return l
        }
        var config: [String: Any] = ["genre": "\(genre)", "etiquette": "e", "nomEtiquettes": nomEtiquettes, "series": series.enumerated().map { k, s in ["nom": s.nom, "valeur": "s\(k)"].merging(k < couleurs.count && !couleurs[k].isEmpty ? ["couleur": couleurs[k]] : [:]) { a, _ in a } }]
        if let proportions { config["proportions"] = proportions }
        if adoucie { config["douce"] = true; config["remplie"] = true }
        // Les valeurs s'écrivent comme sur le site : « 1 200 », « 12 $ ».
        let formater: @convention(block) (Double) -> String = { v in MainActor.assumeIsolated { devise.map { formaterArgent(v, $0) } ?? formaterNombre(v) } }
        let temoin = devise.map { formaterArgent(1.5, $0) } ?? formaterNombre(1.5)
        guard let cle = try? String(data: JSONSerialization.data(withJSONObject: [config, lignes, largeur, devise.map { "\($0)" } ?? "", nomPart, temoin], options: [.sortedKeys]), encoding: .utf8) else { return nil }
        if let lu = memoire[cle] { return lu }
        guard let c = contexte, let lire = c.objectForKeyedSubscript("lireGrapheHumalis") else { return nil }
        guard let resultat = lire.call(withArguments: [config, lignes, unsafeBitCast(formater, to: AnyObject.self), largeur]),
              let json = c.objectForKeyedSubscript("JSON")?.invokeMethod("stringify", withArguments: [resultat])?.toString(),
              var lecture = try? JSONDecoder().decode(LectureGrapheHumalis.self, from: Data(json.utf8)) else { return nil }
        if genre == .camembert, lecture.graphe.table.entetes.count == 3 { lecture.graphe.table.entetes[2] = nomPart }
        memoire[cle] = lecture
        return lecture
    }
}

/** Le dessin a la largeur de sa place ; sa hauteur suit ses proportions, qui changent quand le dessin étroit prend le relais. */
private struct CadreGrapheHumalis: Layout {
    let z: CGFloat
    let rapport: (CGFloat) -> CGFloat
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        // Sans largeur donnée, comme un <svg> du navigateur : 300 pixels.
        let w = proposal.width.flatMap { $0.isFinite ? $0 : nil } ?? 300 * z
        return CGSize(width: w, height: w / max(0.01, rapport(w)))
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for s in subviews { s.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size)) }
    }
}

/** Une largeur à la mesure du contenu, « maxi » au plus : au-delà, le texte passe à la ligne (« width: max-content; max-width »). */
private struct LargeurBorneeHumalis: Layout {
    let maxi: CGFloat
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        guard let vue = subviews.first else { return .zero }
        // Comme le navigateur : la boîte prend toute la largeur permise, même quand ses lignes repliées sont plus courtes.
        let large = min(vue.sizeThatFits(.unspecified).width, maxi)
        return CGSize(width: large, height: vue.sizeThatFits(ProposedViewSize(width: large, height: nil)).height)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size))
    }
}

/** La bulle du site (« .humalis-graphique-bulle ») : l'étiquette en demi-gras, puis chaque valeur, sur l'encre du graphique ; 14 rem au plus. */
struct BulleDuGraphiqueHumalis: View {
    let point: PointLuHumalis
    /** Le fond de la bulle (l'encre du graphique), et son texte. */
    let fond: Color, encre: Color
    let z: CGFloat
    var body: some View {
        LargeurBorneeHumalis(maxi: 224 * z) {
            VStack(alignment: .leading, spacing: 0) {
                ligne(Text(verbatim: point.libelle).fontWeight(.semibold))
                ForEach(Array(point.lignes.enumerated()), id: \.offset) { _, l in ligne(Text(verbatim: l).monospacedDigit()) }
            }
        }
        .font(.system(size: 14 * z))
        .foregroundStyle(encre)
        .padding(.vertical, 6.4 * z)
        .padding(.horizontal, 9.6 * z)
        .background(RoundedRectangle(cornerRadius: 8 * z).fill(fond).shadow(color: .black.opacity(0.2), radius: 7 * z, y: 4 * z))
    }
    /** Une ligne de 1,35 fois la taille du texte. */
    private func ligne(_ t: Text) -> some View { t.lineSpacing(2.2 * z).frame(minHeight: 18.9 * z, alignment: .leading) }
}

struct GraphiqueDessineHumalis: View {
    let genre: GenreGraphique
    let titre: String
    let description: String
    let etiquettes: [String]
    let series: [SerieHumalis]
    var couleurs: [String] = []
    var devise: DeviseHumalis? = nil
    var proportions: [Double]? = nil
    /** « courbe douce et remplie ». */
    var adoucie = false
    /** Le style de chaque partie : « large », « etroit », « large@etroit » (dans un conteneur étroit), « l:courbe:violet »… */
    let styles: [String: StyleHumalis]
    var nomEtiquettes: String? = nil
    @Environment(\.echelleHumalis) private var z
    @Environment(\.accessibilityReduceMotion) private var calme
    @State private var ouvert = false
    /** La ligne lue au doigt, au pointeur ou au clavier : sa bulle est ouverte. */
    @State private var lu: Int?
    @FocusState private var auClavier: Bool
    @State private var tailleBulle = CGSize.zero
    /** La largeur de la place du dessin. */
    @State private var largeur: CGFloat = 0
    /** Un dessin qui défile : où en est le défilement, ce qui s'en voit, et le point à y amener. */
    @State private var defile: CGFloat = 0
    @State private var vue: CGFloat = 0
    @State private var aAmener: Int?

    private var camembert: Bool { genre == .camembert }

    /** Sous 34rem, le site prend le dessin étroit, si le CSS le laisse voir. */
    private func dessin(_ largeur: CGFloat) -> (cle: String, unites: Double) {
        let etroit = largeur / max(z, 0.01) <= 544
        let large = styles[etroit ? "large@etroit" : "large"]?.d != "none"
        let petit = styles[etroit ? "etroit@etroit" : "etroit"]?.d != "none"
        return large || !petit ? ("l", 640) : ("e", 400)
    }

    private func lire(_ unites: Double, _ rapport: [Double]?) -> LectureGrapheHumalis? {
        MoteurGraphiqueHumalis.lire(genre: genre, etiquettes: etiquettes, series: series, couleurs: couleurs, proportions: rapport, devise: devise, adoucie: adoucie, largeur: unites, nomEtiquettes: nomEtiquettes ?? "Libellé", nomPart: "Part")
    }

    /**
     * Le dessin pour cette place. Le dessin étroit garde la taille de son texte et sa hauteur : plus de place l'élargit, comme sur le site.
     * Trop de valeurs pour la largeur : le dessin s'allonge et défile (« defilant »).
     */
    func lecture(_ largeur: CGFloat) -> LectureGrapheHumalis? {
        let d = dessin(largeur)
        let place = Double(largeur / max(z, 0.01))
        guard let base = lire(d.unites, proportions) else { return nil }
        guard d.cle == "e", place > d.unites, !base.defilant else { return base }
        return lire(place, [place, base.graphe.hauteur])
    }

    /**
     * La place de la bulle dans le dessin : à côté du point lu, du côté où il reste de la place dans ce qui se voit (« visible »), jamais
     * dehors. En haut pour une courbe ou des barres ; à la hauteur de la part pour un camembert. Comme le site.
     */
    static func placeDeLaBulle(x: CGFloat, y: CGFloat, bulle: CGSize, hauteur: CGFloat, visible: ClosedRange<CGFloat>, camembert: Bool, z: CGFloat) -> CGPoint {
        let aDroite = x - visible.lowerBound < (visible.upperBound - visible.lowerBound) / 2
        let gauche = aDroite ? x + 12 * z : x - 12 * z - bulle.width
        let haut = camembert ? min(0.85, max(0.15, y / max(1, hauteur))) * hauteur - bulle.height / 2 : 4 * z
        return CGPoint(x: min(max(visible.lowerBound, gauche), max(visible.lowerBound, visible.upperBound - bulle.width)), y: min(max(0, haut), max(0, hauteur - bulle.height)))
    }

    private func style(_ cle: String, _ f: FormeGrapheHumalis) -> StyleHumalis? {
        styles["\(cle):\(f.role):\(f.couleur ?? "")"] ?? styles["\(cle):\(f.role)"]
    }

    /** L'encre du graphique (celle de ses textes, « currentColor » sur le site), et la couleur qui se lit dessus, pour la bulle. */
    private func encres(_ cle: String) -> (encre: Color, dessus: Color) {
        let s = styles["\(cle):etiquette"] ?? styles["\(cle):graduation"]
        let c = s?.fl ?? s?.c ?? [0, 0, 0, 1]
        let clair = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 0.5
        return (c.couleurHumalis, clair ? .black : .white)
    }

    /** Le fond et le texte de la bulle : ceux de « .humalis-graphique-bulle », l'encre et le fond de la page sans autre règle. */
    func couleursDeLaBulle(_ cle: String) -> (fond: Color, encre: Color) {
        let (encre, dessus) = encres(cle)
        guard let b = styles["bulle"], let fond = b.fo?.compactMap(\.c).first, let texte = b.c else { return (encre, dessus) }
        return (fond.couleurHumalis, texte.couleurHumalis)
    }

    private var consigne: String {
        lecture(largeur)?.defilant == true
            ? "Flèches gauche et droite : lire les valeurs une à une. Le graphique défile ; il montre d’abord les dernières valeurs."
            : "Flèches gauche et droite : lire les valeurs une à une."
    }

    var body: some View {
        // Rien à montrer : le même message que sur le site, à la place du dessin.
        if lecture(640)?.graphe.vide == true {
            let vide = styles["vide"] ?? .racine
            BoiteHumalis(vide) { Text(verbatim: "Aucune donnée à afficher.").modifier(StyleTexteHumalis(vide)) }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(Text(verbatim: titre))
                .accessibilityValue(Text(verbatim: "Aucune donnée à afficher."))
        } else { ScrollViewReader { lecteur in trace(lecteur) } }
    }

    /** Va à la ligne voisine (flèches, Début, Fin, ou le geste de VoiceOver), et l'amène dans ce qui se voit. */
    private func aller(_ touche: KeyEquivalent) -> Bool {
        guard let i = lecture(largeur)?.suivante(apres: lu, touche) else { return false }
        lu = i
        aAmener = i
        return true
    }

    private func trace(_ lecteur: ScrollViewProxy) -> some View {
        let lue = lecture(largeur)
        return VStack(alignment: .leading, spacing: 0) {
            CadreGrapheHumalis(z: z, rapport: { w in lecture(w).map { $0.defilant ? w / max(1, CGFloat($0.graphe.hauteur) * z) : CGFloat($0.graphe.largeur / max(1, $0.graphe.hauteur)) } ?? 16 / 9 }) {
                GeometryReader { geo in
                    if let l = lecture(geo.size.width), !l.graphe.vide { zone(l, dessin(geo.size.width).cle, geo.size, lecteur) }
                }
            }
            .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { largeur = $0 }
            // Le clavier : flèches gauche et droite d'une valeur à l'autre, Début et Fin, Échap pour fermer la bulle.
            .focusable()
            .focused($auClavier)
            .onKeyPress(keys: [.leftArrow, .rightArrow, .home, .end, .escape]) { appui in
                if appui.key == .escape { guard lu != nil else { return .ignored }; lu = nil; return .handled }
                return aller(appui.key) ? .handled : .ignored
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(verbatim: titre))
            .accessibilityValue(Text(verbatim: lue?.points.first { $0.index == lu }?.phrase ?? description))
            .accessibilityHint(Text(verbatim: consigne))
            .accessibilityAdjustableAction { sens in
                switch sens {
                case .increment: _ = aller(.rightArrow)
                case .decrement: _ = aller(.leftArrow)
                @unknown default: break
                }
            }
            // « .humalis-graphique-navigation { display: none } » : ni boutons, ni place.
            if let l = lue, l.defilant, styles["navigation"]?.d != "none" { navigation(l, lecteur) }
            if let g = lecture(640)?.graphe, g.legende.count > 1, styles["legende"]?.d != "none" {
                LigneHumalis(espacement: 12, alignement: .center) {
                    ForEach(g.legende, id: \.nom) { l in
                        HStack(spacing: 6) {
                            Canvas { ctx, taille in
                                ctx.fill(cheminRepereLegendeHumalis(l.repere, min(taille.width, taille.height)), with: .color((styles["l:repere:\(l.couleur)"]?.fl ?? styles["legende"]?.c ?? [0, 0, 0, 1]).couleurHumalis))
                            }
                            .frame(width: 13.6 * z, height: 13.6 * z)
                            .accessibilityHidden(true)
                            Text(verbatim: l.nom).modifier(StyleTexteHumalis(styles["legende"] ?? .racine))
                        }
                    }
                }
                .padding(.top, 8 * z)
            }
            if let g = lecture(640)?.graphe, let resume = styles["resume"], styles["donnees"]?.d != "none" {
                Button { ouvert.toggle() } label: {
                    Text(verbatim: "Voir les données").modifier(StyleTexteHumalis(resume))
                }
                .buttonStyle(.plain)
                .padding(.top, ((styles["donnees"]?.ma?.first?.m?.en(nil, ContexteDessin(z: z, vue: .zero))) ?? 8 * z))
                .accessibilityAddTraits(ouvert ? .isSelected : [])
                if ouvert {
                    Grid(alignment: .leading, horizontalSpacing: 16 * z, verticalSpacing: 4 * z) {
                        GridRow { ForEach(g.table.entetes, id: \.self) { Text(verbatim: $0).bold() } }
                        ForEach(Array(g.table.lignes.enumerated()), id: \.offset) { _, ligne in
                            GridRow { ForEach(Array(ligne.enumerated()), id: \.offset) { i, c in Text(verbatim: c).gridColumnAlignment(i == 0 ? .leading : .trailing) } }
                        }
                    }
                    .modifier(StyleTexteHumalis(styles["table"] ?? resume))
                    .padding(.top, 8 * z)
                }
            }
        }
    }

    /** Le dessin, et ce qui le lit. Un dessin qui défile garde ses graduations à gauche, fixes, et s'ouvre sur ses dernières valeurs, comme sur le site. */
    @ViewBuilder private func zone(_ l: LectureGrapheHumalis, _ cle: String, _ taille: CGSize, _ lecteur: ScrollViewProxy) -> some View {
        if l.defilant {
            let decalage = CGFloat(l.gauche) * z, long = CGFloat(l.graphe.largeur) * z - decalage
            HStack(spacing: 0) {
                Canvas { ctx, _ in for f in l.graphe.formes where f.role == "graduation" { dessiner(f, l.graphe, cle, z, &ctx) } }
                    .frame(width: decalage, height: taille.height)
                ScrollView(.horizontal) {
                    dessinLu(l, cle, z, decalage, CGSize(width: long, height: taille.height), visible: defile...(defile + max(vue, 1)))
                        .overlay(alignment: .topLeading) { reperes(l, decalage, long) }
                        .onGeometryChange(for: CGFloat.self) { -$0.frame(in: .named("defileurHumalis")).minX } action: { defile = $0 }
                }
                .coordinateSpace(.named("defileurHumalis"))
                .defaultScrollAnchor(.trailing)
                .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { vue = $0 }
            }
            .onChange(of: aAmener) { _, i in
                guard let i, let p = l.points.first(where: { $0.index == i }) else { return }
                aAmener = nil
                // Comme le site : le dessin ne bouge que si le point est caché, ou presque.
                let x = CGFloat(p.x) * z - decalage
                if x < defile + 24 * z || x > defile + vue - 24 * z { withAnimation(calme ? nil : .default) { lecteur.scrollTo(i, anchor: .center) } }
            }
        } else {
            dessinLu(l, cle, taille.width / CGFloat(l.graphe.largeur), 0, taille, visible: 0...max(1, taille.width))
        }
    }

    /** Des repères sans taille, où défiler : le début, chaque point, la fin. */
    private func reperes(_ l: LectureGrapheHumalis, _ decalage: CGFloat, _ long: CGFloat) -> some View {
        ZStack(alignment: .topLeading) {
            Color.clear.frame(width: 1, height: 1).id("§debut")
            ForEach(l.points, id: \.index) { p in Color.clear.frame(width: 1, height: 1).id(p.index).padding(.leading, max(0, CGFloat(p.x) * z - decalage)) }
            Color.clear.frame(width: 1, height: 1).id("§fin").padding(.leading, max(0, long - 1))
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    /**
     * Le tracé à l'échelle k (décalé de ses graduations quand il défile), la valeur lue en évidence avec sa bulle, et ce qui le lit. Toucher
     * ou cliquer choisit une valeur ; glisser de côté fait suivre la bulle. Un dessin qui défile garde le glissement pour défiler : un appui
     * long, puis glisser, fait suivre la bulle. Le pointeur la fait suivre en survolant.
     */
    private func dessinLu(_ l: LectureGrapheHumalis, _ cle: String, _ k: CGFloat, _ decalage: CGFloat, _ taille: CGSize, visible: ClosedRange<CGFloat>) -> some View {
        let point = l.points.first { $0.index == lu }
        let (encre, dessus) = encres(cle)
        func ligne(_ p: CGPoint) -> Int? { l.ligneSous(x: Double((p.x + decalage) / k), y: Double(p.y / k), camembert: camembert) }
        return Canvas { ctx, _ in
            ctx.translateBy(x: -decalage, y: 0)
            // Le trait vertical sous la valeur lue, derrière les formes.
            if let point, !camembert {
                var guide = Path()
                guide.move(to: CGPoint(x: CGFloat(point.x) * k, y: CGFloat(l.haut) * k))
                guide.addLine(to: CGPoint(x: CGFloat(point.x) * k, y: CGFloat(l.bas) * k))
                ctx.stroke(guide, with: .color(encre.opacity(0.4)), style: StrokeStyle(lineWidth: k, dash: [3 * k, 3 * k]))
            }
            for (j, f) in l.graphe.formes.enumerated() where !(l.defilant && f.role == "graduation") {
                let rang = j < l.lignesDesFormes.count ? l.lignesDesFormes[j] : -1
                dessiner(f, l.graphe, cle, k, &ctx, lu: lu == nil || rang < 0 ? nil : rang == lu, dessus: dessus)
            }
        }
        .frame(width: taille.width, height: taille.height)
        .overlay(alignment: .topLeading) {
            if let point {
                let place = Self.placeDeLaBulle(x: CGFloat(point.x) * k - decalage, y: CGFloat(point.y) * k, bulle: tailleBulle, hauteur: taille.height, visible: visible, camembert: camembert, z: z)
                let bulle = couleursDeLaBulle(cle)
                BulleDuGraphiqueHumalis(point: point, fond: bulle.fond, encre: bulle.encre, z: z)
                    .onGeometryChange(for: CGSize.self) { $0.size } action: { tailleBulle = $0 }
                    .offset(x: place.x, y: place.y)
                    .allowsHitTesting(false)
            }
        }
        .contentShape(Rectangle())
        #if !os(watchOS)
        .onContinuousHover { phase in
            switch phase {
            case .active(let p): if let i = ligne(p) { lu = i } else if camembert { lu = nil }
            case .ended: if !auClavier { lu = nil }
            }
        }
        #endif
        .simultaneousGesture(DragGesture(minimumDistance: 0).onChanged { v in
            if v.translation == .zero { lu = ligne(v.location); return }
            // Un glissement surtout vertical fait défiler la page : la bulle reste où elle est.
            if abs(v.translation.width) >= abs(v.translation.height), let i = ligne(v.location) { lu = i }
        }, including: l.defilant ? .none : .all)
        .simultaneousGesture(SpatialTapGesture().onEnded { lu = ligne($0.location) }, including: l.defilant ? .all : .none)
        .simultaneousGesture(LongPressGesture(minimumDuration: 0.3).sequenced(before: DragGesture(minimumDistance: 0)).onChanged { etat in
            if case .second(true, let glisse?) = etat, let i = ligne(glisse.location) { lu = i }
        }, including: l.defilant ? .all : .none)
    }

    /** Un dessin qui défile : deux boutons pour aller à ses premières et à ses dernières valeurs, comme sur le site. */
    private func navigation(_ l: LectureGrapheHumalis, _ lecteur: ScrollViewProxy) -> some View {
        let long = CGFloat(l.graphe.largeur - l.gauche) * z
        return HStack(spacing: 8 * z) {
            boutonDeDefilement("« Début", nom: "Revenir aux premières valeurs", actif: defile > 1) { withAnimation(calme ? nil : .default) { lecteur.scrollTo("§debut", anchor: .leading) } }
            Spacer(minLength: 0)
            boutonDeDefilement("Fin »", nom: "Aller aux dernières valeurs", actif: defile + vue < long - 1) { withAnimation(calme ? nil : .default) { lecteur.scrollTo("§fin", anchor: .trailing) } }
        }
        .padding(.top, 4 * z)
    }

    private func boutonDeDefilement(_ mot: String, nom: String, actif: Bool, faire: @escaping () -> Void) -> some View {
        Button(action: faire) {
            Text(verbatim: mot).modifier(StyleTexteHumalis(styles["resume"] ?? .racine))
                .padding(.horizontal, 12 * z)
                .frame(minWidth: 44 * z, minHeight: 44 * z)
                .overlay(RoundedRectangle(cornerRadius: 8 * z).strokeBorder(Color(.sRGB, red: 138 / 255, green: 138 / 255, blue: 144 / 255, opacity: 0.45), lineWidth: z))
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(!actif)
        .opacity(actif ? 1 : 0.4)
        .accessibilityLabel(Text(verbatim: nom))
    }

    /** Une forme « lu » : vrai pour celle de la valeur lue, faux pour les autres valeurs, rien sans valeur lue ou pour une forme sans valeur. */
    private func dessiner(_ f: FormeGrapheHumalis, _ g: GrapheHumalis, _ cle: String, _ k: CGFloat, _ ctx: inout GraphicsContext, lu: Bool? = nil, dessus: Color = .white) {
        let s = style(cle, f)
        if s?.d == "none" { return }
        var c = ctx
        // Une valeur lue : les autres barres et parts pâlissent (« .humalis-graphique-lu »).
        c.opacity = (s?.op ?? 1) * (lu == false && (f.role == "barre" || f.role == "part") ? 0.45 : 1)
        let encre = (s?.c ?? [0, 0, 0, 1])
        let trait = (s?.st ?? encre).couleurHumalis
        let remplissage = s?.fl.map { $0.couleurHumalis }
        let epaisseur = CGFloat(s?.sw ?? 1) * (s?.ve == true ? z : k)
        func p(_ x: Double?, _ y: Double?) -> CGPoint { CGPoint(x: CGFloat(x ?? 0) * k, y: CGFloat(y ?? 0) * k) }
        // Le repère de la valeur lue grandit, cerné de la couleur de la page (« .humalis-graphique-actif »).
        if lu == true, f.role == "repere" {
            let r = CGFloat(f.r ?? 0) * k, o = p(f.x, f.y)
            let forme = f.type == "rect" ? Path(CGRect(origin: o, size: CGSize(width: CGFloat(f.largeur ?? 0) * k, height: CGFloat(f.hauteur ?? 0) * k)))
                : f.type == "cercle" ? Path(ellipseIn: CGRect(x: o.x - r, y: o.y - r, width: 2 * r, height: 2 * r)) : cheminSvgHumalis(f.d ?? "", k)
            let m = forme.boundingRect
            let grand = forme.applying(CGAffineTransform(translationX: m.midX, y: m.midY).scaledBy(x: 1.7, y: 1.7).translatedBy(x: -m.midX, y: -m.midY))
            c.fill(grand, with: .color(remplissage ?? trait))
            c.stroke(grand, with: .color(dessus), lineWidth: 1.5 * 1.7 * k)
            return
        }
        switch f.type {
        case "ligne":
            var chemin = Path(); chemin.move(to: p(f.x1, f.y1)); chemin.addLine(to: p(f.x2, f.y2))
            c.stroke(chemin, with: .color(trait), lineWidth: epaisseur)
        case "texte":
            let taille = CGFloat(s.map { $0.t ?? 16 } ?? g.taille) * k
            let police: Font = s?.f.map { .custom(PolicesHumalis.vrai($0, s?.g ?? 400), fixedSize: taille) } ?? .system(size: taille)
            let ecrit = c.resolve(Text(verbatim: f.texte ?? "").font(police).foregroundStyle((s?.fl ?? encre).couleurHumalis))
            let ax: CGFloat = f.ancre == "end" ? 1 : f.ancre == "middle" ? 0.5 : 0
            c.draw(ecrit, at: p(f.x, f.y), anchor: UnitPoint(x: ax, y: 0.8))
        case "rect":
            let r = CGRect(origin: p(f.x, f.y), size: CGSize(width: CGFloat(f.largeur ?? 0) * k, height: CGFloat(f.hauteur ?? 0) * k))
            c.fill(Path(r), with: .color(remplissage ?? trait))
        case "cercle":
            let r = CGFloat(f.r ?? 0) * k, o = p(f.x, f.y)
            c.fill(Path(ellipseIn: CGRect(x: o.x - r, y: o.y - r, width: 2 * r, height: 2 * r)), with: .color(remplissage ?? trait))
        default:
            let chemin = cheminSvgHumalis(f.d ?? "", k)
            if f.role == "aire" {
                // Le fond d'une courbe remplie : sa couleur, qui s'efface jusqu'à zéro ; un « fill » écrit dans le CSS passe avant.
                let place = chemin.boundingRect
                let couleur = (styles["\(cle):fondu:\(f.couleur ?? "")"]?.fl ?? styles["\(cle):courbe:\(f.couleur ?? "")"]?.st ?? encre).couleurHumalis
                if let remplissage { c.fill(chemin, with: .color(remplissage)) }
                else { c.fill(chemin, with: .linearGradient(Gradient(colors: [couleur.opacity(0.28), couleur.opacity(0)]), startPoint: CGPoint(x: place.midX, y: place.minY), endPoint: CGPoint(x: place.midX, y: place.maxY))) }
            } else if f.role == "courbe" {
                c.stroke(chemin, with: .color(trait), style: StrokeStyle(lineWidth: epaisseur, lineCap: .round, lineJoin: .round))
                if let remplissage { c.fill(chemin, with: .color(remplissage)) }
            } else {
                c.fill(chemin, with: .color(remplissage ?? trait))
                if let st = s?.st { c.stroke(chemin, with: .color(st.couleurHumalis), lineWidth: epaisseur) }
            }
        }
    }
}

/** Le repère d'une série dans la légende (rond, carré, triangle ou losange), centré dans un carré de « cote » points. */
func cheminRepereLegendeHumalis(_ forme: String, _ cote: CGFloat) -> Path {
    let k = cote / 12
    switch forme {
    case "rond": return Path(ellipseIn: CGRect(x: 1.5 * k, y: 1.5 * k, width: 9 * k, height: 9 * k))
    case "carre": return Path(CGRect(x: 2 * k, y: 2 * k, width: 8 * k, height: 8 * k))
    case "triangle":
        var p = Path(); p.move(to: CGPoint(x: 6 * k, y: 0.5 * k)); p.addLine(to: CGPoint(x: 11.5 * k, y: 10.5 * k)); p.addLine(to: CGPoint(x: 0.5 * k, y: 10.5 * k)); p.closeSubpath(); return p
    default:
        var p = Path(); p.move(to: CGPoint(x: 6 * k, y: 0.5 * k)); p.addLine(to: CGPoint(x: 11.5 * k, y: 6 * k)); p.addLine(to: CGPoint(x: 6 * k, y: 11.5 * k)); p.addLine(to: CGPoint(x: 0.5 * k, y: 6 * k)); p.closeSubpath(); return p
    }
}

/** Un chemin SVG de la géométrie : M, L, C (courbe), A (arc de cercle) et Z, à l'échelle k. */
func cheminSvgHumalis(_ d: String, _ k: CGFloat) -> Path {
    var chemin = Path()
    let mots = d.split(separator: " ").map(String.init)
    var i = 0, courant = CGPoint.zero
    func n() -> CGFloat { defer { i += 1 }; return i < mots.count ? CGFloat(Double(mots[i]) ?? 0) : 0 }
    while i < mots.count {
        let ordre = mots[i]; i += 1
        switch ordre {
        case "M": courant = CGPoint(x: n() * k, y: n() * k); chemin.move(to: courant)
        case "L": courant = CGPoint(x: n() * k, y: n() * k); chemin.addLine(to: courant)
        case "C":
            let a = CGPoint(x: n() * k, y: n() * k), b = CGPoint(x: n() * k, y: n() * k)
            courant = CGPoint(x: n() * k, y: n() * k); chemin.addCurve(to: courant, control1: a, control2: b)
        case "A":
            let r = n() * k; _ = n(); _ = n(); let grand = n() != 0; let sens = n() != 0
            let fin = CGPoint(x: n() * k, y: n() * k)
            // Le centre d'un arc de cercle entre deux points : sur la médiatrice, du côté que donnent les deux drapeaux.
            let mx = (courant.x + fin.x) / 2, my = (courant.y + fin.y) / 2
            let dx = fin.x - courant.x, dy = fin.y - courant.y, corde = max(0.0001, hypot(dx, dy))
            let h = sqrt(max(0, r * r - corde * corde / 4)) * (grand == sens ? -1 : 1)
            let centre = CGPoint(x: mx - dy / corde * h, y: my + dx / corde * h)
            let a0 = atan2(courant.y - centre.y, courant.x - centre.x), a1 = atan2(fin.y - centre.y, fin.x - centre.x)
            chemin.addArc(center: centre, radius: r, startAngle: .radians(a0), endAngle: .radians(a1), clockwise: !sens)
            courant = fin
        case "Z": chemin.closeSubpath()
        default: break
        }
    }
    return chemin
}
`.replace('GEOMETRIE', () => GEOMETRIE_JS).replace('LECTURE_DU_SITE', () => LECTURE_JS);
