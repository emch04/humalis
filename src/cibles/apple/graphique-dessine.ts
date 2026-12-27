/**
 * Un graphique dans une page « dessinee pour » : la géométrie du site (la même fonction JavaScript, calculerGraphique),
 * exécutée sur l'appareil par JavaScriptCore, puis chaque forme dessinée avec le style que le CSS donne à sa partie
 * (« .courbe .humalis-graphique-courbe { stroke: … } »). Les mêmes données donnent le même dessin que sur le site.
 */
import { GEOMETRIE_JS } from '../commun/graphique/geometrie.js';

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

/** La géométrie du site, chargée une fois. */
@MainActor enum MoteurGraphiqueHumalis {
    private static var memoire: [String: GrapheHumalis] = [:]
    private static let contexte: JSContext? = {
        guard let c = JSContext() else { return nil }
        c.evaluateScript(#"""
GEOMETRIE
"""#)
        return c
    }()

    static func calculer(genre: GenreGraphique, etiquettes: [String], series: [SerieHumalis], couleurs: [String], proportions: [Double]?, devise: DeviseHumalis?, adoucie: Bool = false, largeur: Double) -> GrapheHumalis? {
        let lignes: [[String: Any]] = etiquettes.indices.map { i in
            var l: [String: Any] = ["e": etiquettes[i]]
            for (k, s) in series.enumerated() where i < s.valeurs.count { l["s\(k)"] = s.valeurs[i] }
            return l
        }
        var config: [String: Any] = ["genre": "\(genre)", "etiquette": "e", "series": series.enumerated().map { k, s in ["nom": s.nom, "valeur": "s\(k)"].merging(k < couleurs.count && !couleurs[k].isEmpty ? ["couleur": couleurs[k]] : [:]) { a, _ in a } }]
        if let proportions { config["proportions"] = proportions }
        if adoucie { config["douce"] = true; config["remplie"] = true }
        guard let cle = try? String(data: JSONSerialization.data(withJSONObject: [config, lignes, largeur, devise.map { "\($0)" } ?? ""], options: [.sortedKeys]), encoding: .utf8) else { return nil }
        if let lu = memoire[cle] { return lu }
        guard let c = contexte, let calculer = c.objectForKeyedSubscript("calculerGraphique") else { return nil }
        // Les valeurs s'écrivent comme sur le site : « 1 200 », « 12 $ ».
        let formater: @convention(block) (Double) -> String = { v in MainActor.assumeIsolated { devise.map { formaterArgent(v, $0) } ?? formaterNombre(v) } }
        guard let resultat = calculer.call(withArguments: [config, lignes, unsafeBitCast(formater, to: AnyObject.self), largeur]),
              let json = c.objectForKeyedSubscript("JSON")?.invokeMethod("stringify", withArguments: [resultat])?.toString(),
              let graphe = try? JSONDecoder().decode(GrapheHumalis.self, from: Data(json.utf8)) else { return nil }
        memoire[cle] = graphe
        return graphe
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
    @Environment(\.echelleHumalis) private var z
    @State private var ouvert = false

    /** Sous 34rem, le site prend le dessin étroit, si le CSS le laisse voir. */
    private func dessin(_ largeur: CGFloat) -> (cle: String, unites: Double) {
        let etroit = largeur / max(z, 0.01) <= 544
        let large = styles[etroit ? "large@etroit" : "large"]?.d != "none"
        let petit = styles[etroit ? "etroit@etroit" : "etroit"]?.d != "none"
        return large || !petit ? ("l", 640) : ("e", 400)
    }

    private func calculer(_ unites: Double, _ rapport: [Double]?) -> GrapheHumalis? {
        MoteurGraphiqueHumalis.calculer(genre: genre, etiquettes: etiquettes, series: series, couleurs: couleurs, proportions: rapport, devise: devise, adoucie: adoucie, largeur: unites)
    }

    /** Le dessin étroit garde la taille de son texte et sa hauteur : plus de place l'élargit, comme sur le site. */
    private func graphe(_ largeur: CGFloat) -> GrapheHumalis? {
        let d = dessin(largeur)
        let place = Double(largeur / max(z, 0.01))
        guard d.cle == "e", place > d.unites, let base = calculer(d.unites, proportions) else { return calculer(d.unites, proportions) }
        return calculer(place, [place, base.hauteur])
    }

    private func style(_ cle: String, _ f: FormeGrapheHumalis) -> StyleHumalis? {
        styles["\(cle):\(f.role):\(f.couleur ?? "")"] ?? styles["\(cle):\(f.role)"]
    }

    var body: some View {
        // Rien à montrer : le même message que sur le site, à la place du dessin.
        if graphe(640)?.vide == true {
            let vide = styles["vide"] ?? .racine
            BoiteHumalis(vide) { Text(verbatim: "Aucune donnée à afficher.").modifier(StyleTexteHumalis(vide)) }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(Text(verbatim: titre))
                .accessibilityValue(Text(verbatim: "Aucune donnée à afficher."))
        } else { trace }
    }

    private var trace: some View {
        VStack(alignment: .leading, spacing: 0) {
            CadreGrapheHumalis(z: z, rapport: { w in graphe(w).map { CGFloat($0.largeur / max(1, $0.hauteur)) } ?? 16 / 9 }) {
                Canvas { ctx, taille in
                    guard let g = graphe(taille.width), !g.vide else { return }
                    let cle = dessin(taille.width).cle
                    let k = taille.width / g.largeur
                    for f in g.formes { dessiner(f, g, cle, k, &ctx) }
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(verbatim: titre))
            .accessibilityValue(Text(verbatim: description))
            if let g = graphe(640), g.legende.count > 1, styles["legende"]?.d != "none" {
                LigneHumalis(espacement: 12, alignement: .center) {
                    ForEach(g.legende, id: \.nom) { l in
                        HStack(spacing: 6) {
                            Circle().fill((styles["l:repere:\(l.couleur)"]?.fl ?? styles["legende"]?.c ?? [0, 0, 0, 1]).couleurHumalis).frame(width: 10 * z, height: 10 * z)
                            Text(verbatim: l.nom).modifier(StyleTexteHumalis(styles["legende"] ?? .racine))
                        }
                    }
                }
                .padding(.top, 8 * z)
            }
            if let g = graphe(640), let resume = styles["resume"], styles["donnees"]?.d != "none" {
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

    private func dessiner(_ f: FormeGrapheHumalis, _ g: GrapheHumalis, _ cle: String, _ k: CGFloat, _ ctx: inout GraphicsContext) {
        let s = style(cle, f)
        if s?.d == "none" { return }
        var c = ctx
        c.opacity = s?.op ?? 1
        let encre = (s?.c ?? [0, 0, 0, 1])
        let trait = (s?.st ?? encre).couleurHumalis
        let remplissage = s?.fl.map { $0.couleurHumalis }
        let epaisseur = CGFloat(s?.sw ?? 1) * (s?.ve == true ? z : k)
        func p(_ x: Double?, _ y: Double?) -> CGPoint { CGPoint(x: CGFloat(x ?? 0) * k, y: CGFloat(y ?? 0) * k) }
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
`.replace('GEOMETRIE', () => GEOMETRIE_JS);
