/**
 * L'impression d'une page dessinée, sur Apple, Android et Windows. La page affichée prend un instant la largeur du papier et ses règles
 * « @media print », avec tout ce qu'elle montre à ce moment-là ; elle est découpée en feuilles, puis confiée au système.
 *
 * Le découpage est le même partout : une feuille s'arrête avant ce qu'elle couperait (une ligne de texte, une image, une rangée de
 * tableau, un bloc « break-inside: avoid ») ; « break-before » et « break-after » en commencent une neuve.
 */

const FEUILLES_SWIFT = String.raw`
/** Le découpage d'une page en feuilles, sans écran : « entiers », ce qui ne se coupe pas ; « sauts », où commence une feuille neuve. */
enum FeuillesHumalis {
    struct Bande: Equatable { let de: Double, a: Double }
    static func decouper(total: Double, feuille: Double, entiers: [Bande], sauts: [Double]) -> [Bande] {
        guard feuille > 1 else { return [] }
        // Ce qui dépasse une feuille se coupe quand même.
        let tenus = entiers.filter { $0.a - $0.de <= feuille && $0.a > $0.de }
        var feuilles: [Bande] = [], y = 0.0
        while y < total - 0.5 {
            var fin = min(total, y + feuille)
            if let saut = sauts.filter({ $0 > y + 0.5 && $0 <= fin }).min() { fin = saut }
            else if fin < total {
                while let coupe = tenus.filter({ $0.de < fin - 0.5 && $0.a > fin + 0.5 && $0.de > y + 0.5 }).map(\.de).min() { fin = coupe }
            }
            feuilles.append(Bande(de: y, a: fin))
            y = fin
        }
        return feuilles
    }
}
`;

const FEUILLES_KT = String.raw`
/** Le découpage d'une page en feuilles, sans écran : « entiers », ce qui ne se coupe pas ; « sauts », où commence une feuille neuve. */
data class BandeDeFeuille(val de: Double, val a: Double)
fun decouperEnFeuilles(total: Double, feuille: Double, entiers: List<BandeDeFeuille>, sauts: List<Double>): List<BandeDeFeuille> {
    if (feuille <= 1) return emptyList()
    // Ce qui dépasse une feuille se coupe quand même.
    val tenus = entiers.filter { it.a - it.de <= feuille && it.a > it.de }
    val feuilles = mutableListOf<BandeDeFeuille>()
    var y = 0.0
    while (y < total - 0.5) {
        var fin = minOf(total, y + feuille)
        val saut = sauts.filter { it > y + 0.5 && it <= fin }.minOrNull()
        if (saut != null) fin = saut
        else if (fin < total) while (true) fin = tenus.filter { it.de < fin - 0.5 && it.a > fin + 0.5 && it.de > y + 0.5 }.minOfOrNull { it.de } ?: break
        feuilles += BandeDeFeuille(y, fin)
        y = fin
    }
    return feuilles
}
`;

const FEUILLES_CS = String.raw`
/// <summary>Le découpage d'une page en feuilles, sans écran : « entiers », ce qui ne se coupe pas ; « sauts », où commence une feuille neuve.</summary>
public static class FeuillesHumalis
{
    public static List<(double De, double A)> Decouper(double total, double feuille, IEnumerable<(double De, double A)> entiers, IReadOnlyCollection<double> sauts)
    {
        var feuilles = new List<(double De, double A)>();
        if (feuille <= 1) return feuilles;
        // Ce qui dépasse une feuille se coupe quand même.
        var tenus = entiers.Where(e => e.A - e.De <= feuille && e.A > e.De).ToList();
        for (double y = 0; y < total - 0.5;)
        {
            var fin = Math.Min(total, y + feuille);
            var ici = sauts.Where(s => s > y + 0.5 && s <= fin).ToList();
            if (ici.Count > 0) fin = ici.Min();
            else if (fin < total)
                while (tenus.Where(e => e.De < fin - 0.5 && e.A > fin + 0.5 && e.De > y + 0.5).ToList() is { Count: > 0 } coupes) fin = coupes.Min(e => e.De);
            feuilles.Add((y, fin));
            y = fin;
        }
        return feuilles;
    }
}
`;

/** Pour l'essai : le découpage seul, à jouer sans écran. */
export const FEUILLES = { swift: FEUILLES_SWIFT, kotlin: FEUILLES_KT, csharp: FEUILLES_CS };

export const IMPRESSION_SWIFT = String.raw`// Produit par Humalis : l'impression d'une page dessinée.
import SwiftUI
import PDFKit
#if os(iOS)
import UIKit
#else
import AppKit
#endif
${FEUILLES_SWIFT}
@MainActor @Observable final class ImpressionHumalis {
    static let commune = ImpressionHumalis()
    /** La place du papier, en pixels du CSS, le temps de tirer la page ; nil : la page est à l'écran. */
    private(set) var papier: CGSize?
    /** Ce que la personne continue de voir pendant ce temps. */
    private(set) var cliche: Image?
    @ObservationIgnored private var cadres: [UUID: (CGRect, StyleHumalis)] = [:]
    @ObservationIgnored fileprivate var reperes = NSHashTable<VueDeRepereHumalis>.weakObjects()
    @ObservationIgnored private var enCours = false
    fileprivate func noter(_ id: UUID, _ cadre: CGRect, _ s: StyleHumalis) { cadres[id] = (cadre, s) }

    /** La marge d'un navigateur : un peu plus d'un centimètre, en points d'imprimeur. */
    private let marge: CGFloat = 30

    /** Ce qui ne se coupe pas, et où commence une feuille neuve. */
    private func reperer() -> (entiers: [FeuillesHumalis.Bande], sauts: [Double]) {
        var entiers: [FeuillesHumalis.Bande] = [], sauts: [Double] = []
        let tous = cadres.values.filter { $0.0.height > 0.5 && $0.0.width > 0.5 }
        for (r, s) in tous {
            let pj = s.pj ?? 0
            if pj & 1 != 0 { sauts.append(r.minY) }
            if pj & 2 != 0 { sauts.append(r.maxY) }
            if pj & 4 != 0 || s.d == "rangee" { entiers.append(.init(de: r.minY, a: r.maxY)); continue }
            // Une boîte qui n'en contient aucune autre : un texte, une image. Un long texte se coupe entre deux lignes.
            if tous.contains(where: { $0.0 != r && r.insetBy(dx: -0.5, dy: -0.5).contains($0.0) }) { continue }
            let ligne = s.lp ?? (s.li ?? 1.3) * (s.t ?? 16), haut = r.minY + (s.pa?[0] ?? 0) + s.bordsEp[0]
            let lignes = Int((r.height / max(1, ligne)).rounded(.down))
            if lignes < 6 { entiers.append(.init(de: r.minY, a: r.maxY)); continue }
            for k in 0..<lignes { entiers.append(.init(de: haut + CGFloat(k) * ligne, a: min(r.maxY, haut + CGFloat(k + 1) * ligne))) }
        }
        return (entiers, sauts)
    }

    /** La page affichée, en PDF, sur des feuilles de cette taille (en points d'imprimeur). */
    func pdf(feuille: CGSize) async -> Data? {
        guard !enCours, let repere = reperes.allObjects.first(where: \.visible) else { return nil }
        enCours = true
        defer { enCours = false }
        let zone = CGSize(width: feuille.width - 2 * marge, height: feuille.height - 2 * marge)
        // Un pixel du CSS vaut trois quarts de point, comme dans un navigateur.
        let place = CGSize(width: zone.width / 0.75, height: zone.height / 0.75)
        cliche = repere.photo()
        cadres = [:]
        VarianteDessinHumalis.papier = place
        papier = place
        defer { VarianteDessinHumalis.papier = nil; papier = nil; cliche = nil; cadres = [:] }
        // La page se place, puis ses images et ses textes se dessinent.
        try? await Task.sleep(for: .milliseconds(350))
        guard let couche = repere.couche else { return nil }
        let (entiers, sauts) = reperer()
        // Le bas de la page : celui de son dernier élément.
        let total = min(couche.bounds.height, cadres.values.map(\.0.maxY).max() ?? couche.bounds.height)
        let bandes = FeuillesHumalis.decouper(total: total, feuille: place.height, entiers: entiers, sauts: sauts)
        let donnees = NSMutableData()
        var cadre = CGRect(origin: .zero, size: feuille)
        guard let sortie = CGDataConsumer(data: donnees), let c = CGContext(consumer: sortie, mediaBox: &cadre, nil) else { return nil }
        for b in bandes {
            c.beginPDFPage(nil)
            c.translateBy(x: marge, y: feuille.height - marge)
            c.scaleBy(x: 0.75, y: -0.75)
            c.clip(to: CGRect(x: 0, y: 0, width: place.width, height: b.a - b.de))
            c.translateBy(x: 0, y: -b.de)
            couche.render(in: c)
            c.endPDFPage()
        }
        c.closePDF()
        return donnees as Data
    }

    func imprimer(_ titre: String) async {
        #if os(macOS)
        let reglages = NSPrintInfo.shared
        guard let pdf = await pdf(feuille: reglages.paperSize), let document = PDFDocument(data: pdf) else { return }
        reglages.topMargin = 0; reglages.bottomMargin = 0; reglages.leftMargin = 0; reglages.rightMargin = 0
        guard let operation = document.printOperation(for: reglages, scalingMode: .pageScaleToFit, autoRotate: true) else { return }
        operation.jobTitle = titre
        if let fenetre = NSApplication.shared.keyWindow { operation.runModal(for: fenetre, delegate: nil, didRun: nil, contextInfo: nil) } else { operation.run() }
        #else
        // Le papier du pays : « Letter » là où l'on mesure en pouces, A4 ailleurs.
        let feuille = Locale.current.measurementSystem == .us ? CGSize(width: 612, height: 792) : CGSize(width: 595, height: 842)
        guard UIPrintInteractionController.isPrintingAvailable, let pdf = await pdf(feuille: feuille) else { return }
        let controle = UIPrintInteractionController.shared
        let info = UIPrintInfo(dictionary: nil)
        info.jobName = titre
        info.outputType = .general
        controle.printInfo = info
        controle.printingItem = pdf
        controle.present(animated: true)
        #endif
    }
}

/** Dit où est une boîte sur le papier. */
struct RepereDuPapierHumalis: View {
    let s: StyleHumalis
    @State private var id = UUID()
    var body: some View {
        if ImpressionHumalis.commune.papier != nil {
            GeometryReader { g in Color.clear.onChange(of: g.frame(in: .named("papierHumalis")), initial: true) { ImpressionHumalis.commune.noter(id, $1, s) } }
        }
    }
}

extension View {
    /** Le contenu d'une page : sur le papier, à sa largeur, en clair, avec quatre points par pixel pour que le texte reste net. */
    func surLePapierHumalis(_ papier: CGSize?) -> some View { modifier(SurLePapierHumalis(papier: papier)) }
}
private struct SurLePapierHumalis: ViewModifier {
    let papier: CGSize?
    @Environment(\.colorScheme) private var theme
    @Environment(\.displayScale) private var finesse
    func body(content: Content) -> some View {
        content.coordinateSpace(.named("papierHumalis"))
            .background(RepereDeLaPageHumalis().accessibilityHidden(true))
            .environment(\.colorScheme, papier == nil ? theme : .light)
            .environment(\.displayScale, papier == nil ? finesse : 4)
    }
}

#if os(macOS)
/** Une vue vide derrière la page : elle retrouve la couche où SwiftUI l'a dessinée. */
@MainActor final class VueDeRepereHumalis: NSView {
    var visible: Bool { window?.isVisible == true && !isHiddenOrHasHiddenAncestor && enclosingScrollView.map { !$0.visibleRect.isEmpty } ?? false }
    var couche: CALayer? { enclosingScrollView?.documentView?.layer }
    func photo() -> Image? {
        guard let vue = enclosingScrollView, let image = vue.bitmapImageRepForCachingDisplay(in: vue.bounds) else { return nil }
        vue.cacheDisplay(in: vue.bounds, to: image)
        let lue = NSImage(size: vue.bounds.size)
        lue.addRepresentation(image)
        return Image(nsImage: lue)
    }
}
private struct RepereDeLaPageHumalis: NSViewRepresentable {
    func makeNSView(context: Context) -> VueDeRepereHumalis { let v = VueDeRepereHumalis(); ImpressionHumalis.commune.reperes.add(v); return v }
    func updateNSView(_ v: VueDeRepereHumalis, context: Context) {}
}
#else
@MainActor final class VueDeRepereHumalis: UIView {
    private var defilement: UIScrollView? { var v = superview; while let ici = v { if let s = ici as? UIScrollView { return s }; v = ici.superview }; return nil }
    var visible: Bool { window != nil && defilement?.isHidden == false }
    /** La couche posée sur la page entière, dans la zone qui défile. */
    var couche: CALayer? {
        var v: UIView? = self
        while let ici = v, let parent = ici.superview { if parent is UIScrollView { return ici.layer }; v = parent }
        return nil
    }
    func photo() -> Image? {
        guard let vue = defilement else { return nil }
        return Image(uiImage: UIGraphicsImageRenderer(bounds: vue.bounds).image { _ in vue.drawHierarchy(in: vue.bounds, afterScreenUpdates: false) })
    }
}
private struct RepereDeLaPageHumalis: UIViewRepresentable {
    func makeUIView(context: Context) -> VueDeRepereHumalis { let v = VueDeRepereHumalis(); v.isUserInteractionEnabled = false; ImpressionHumalis.commune.reperes.add(v); return v }
    func updateUIView(_ v: VueDeRepereHumalis, context: Context) {}
}
#endif
`;
