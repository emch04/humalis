import type { Diagnostic } from '../../analyse/erreurs.js';
import type { Application } from '../../ri/types.js';

const IMPRIME = /"type":"impression"/;
/** Le programme écrit « imprimer la page ». */
export const imprimeUnePage = (application: Application): boolean => IMPRIME.test(JSON.stringify([application.ecrans, application.composants, application.disposition]));

/** « imprimer la page » dans une page que le CSS ne dessine pas : l'application n'en connaît pas la mise en page sur le papier. */
export function refusDImprimer(application: Application, cible: string): Diagnostic[] {
  const ligneDe = (v: unknown): number => Number(/"type":"impression","ligne":(\d+)/.exec(JSON.stringify(v))?.[1] ?? 1);
  const lieux = [...application.ecrans.filter((e) => !e.dessin), ...(application.ecrans.some((e) => e.dessin) ? [] : application.composants)];
  return lieux.filter((e) => IMPRIME.test(JSON.stringify(e))).map((e) => ({ gravite: 'erreur' as const, ligne: ligneDe(e), message: `« imprimer la page » sur ${cible} demande une page dessinée par son style : écrivez « page "${e.nom}" dessinee pour 1000 par 700 : ». Sur le web, toute page s'imprime.` }));
}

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
    /** La page qui part sur le papier : une autre fenêtre de l'application reste comme elle est. */
    private var choisie: ObjectIdentifier?
    func papier(_ page: PageAImprimerHumalis) -> CGSize? { choisie == ObjectIdentifier(page) ? papier : nil }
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

    /** La page de la fenêtre de devant, celle où la personne travaille ; une feuille ou une fenêtre de dialogue compte pour la sienne. */
    private func devant() -> VueDeRepereHumalis? {
        let visibles = reperes.allObjects.filter(\.visible)
        #if os(macOS)
        let cle = NSApplication.shared.keyWindow
        for fenetre in [cle, cle?.sheetParent, NSApplication.shared.mainWindow] { if let fenetre, let vue = visibles.first(where: { $0.window === fenetre }) { return vue } }
        #else
        if let vue = visibles.first(where: { $0.window?.isKeyWindow == true && $0.window?.windowScene?.activationState == .foregroundActive }) { return vue }
        #endif
        return visibles.first
    }

    /** La page affichée, en PDF, sur des feuilles de cette taille (en points d'imprimeur). */
    func pdf(feuille: CGSize) async -> Data? {
        guard !enCours, let repere = devant() else { return nil }
        enCours = true
        defer { enCours = false }
        let zone = CGSize(width: feuille.width - 2 * marge, height: feuille.height - 2 * marge)
        // Un pixel du CSS vaut trois quarts de point, comme dans un navigateur.
        let place = CGSize(width: zone.width / 0.75, height: zone.height / 0.75)
        cliche = repere.photo()
        cadres = [:]
        choisie = repere.page.map(ObjectIdentifier.init)
        VarianteDessinHumalis.papier = place
        papier = place
        defer { VarianteDessinHumalis.papier = nil; papier = nil; choisie = nil; cliche = nil; cadres = [:] }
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

    func imprimer(_ titre: String = Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String ?? Bundle.main.object(forInfoDictionaryKey: "CFBundleName") as? String ?? "") async {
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

/** Une page affichée, dans sa fenêtre. */
@MainActor final class PageAImprimerHumalis { nonisolated init() {} }

extension EnvironmentValues { @Entry var surLePapierHumalis = false }

/** Dit où est une boîte sur le papier. */
struct RepereDuPapierHumalis: View {
    let s: StyleHumalis
    @State private var id = UUID()
    @Environment(\.surLePapierHumalis) private var imprimee
    var body: some View {
        if imprimee {
            GeometryReader { g in Color.clear.onChange(of: g.frame(in: .named("papierHumalis")), initial: true) { ImpressionHumalis.commune.noter(id, $1, s) } }
        }
    }
}

extension View {
    /** Le contenu d'une page : sur le papier, à sa largeur, en clair, avec quatre points par pixel pour que le texte reste net. */
    func surLePapierHumalis(_ papier: CGSize?, _ page: PageAImprimerHumalis) -> some View { modifier(SurLePapierHumalis(papier: papier, page: page)) }
}
private struct SurLePapierHumalis: ViewModifier {
    let papier: CGSize?
    let page: PageAImprimerHumalis
    @Environment(\.colorScheme) private var theme
    @Environment(\.displayScale) private var finesse
    func body(content: Content) -> some View {
        content.coordinateSpace(.named("papierHumalis"))
            .background(RepereDeLaPageHumalis(page: page).accessibilityHidden(true))
            .environment(\.surLePapierHumalis, papier != nil)
            .environment(\.colorScheme, papier == nil ? theme : .light)
            .environment(\.displayScale, papier == nil ? finesse : 4)
    }
}

#if os(macOS)
/** « Fichier », « Imprimer… » (⌘P) : la page affichée. */
struct CommandeImprimerHumalis: Commands {
    var body: some Commands {
        CommandGroup(replacing: .printItem) {
            Button("Imprimer…") { Task { await ImpressionHumalis.commune.imprimer() } }.keyboardShortcut("p", modifiers: .command)
        }
    }
}
/** Une vue vide derrière la page : elle retrouve la couche où SwiftUI l'a dessinée. */
@MainActor final class VueDeRepereHumalis: NSView {
    var page: PageAImprimerHumalis?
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
    let page: PageAImprimerHumalis
    func makeNSView(context: Context) -> VueDeRepereHumalis { let v = VueDeRepereHumalis(); v.page = page; ImpressionHumalis.commune.reperes.add(v); return v }
    func updateNSView(_ v: VueDeRepereHumalis, context: Context) {}
}
#else
@MainActor final class VueDeRepereHumalis: UIView {
    var page: PageAImprimerHumalis?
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
    let page: PageAImprimerHumalis
    func makeUIView(context: Context) -> VueDeRepereHumalis { let v = VueDeRepereHumalis(); v.page = page; v.isUserInteractionEnabled = false; ImpressionHumalis.commune.reperes.add(v); return v }
    func updateUIView(_ v: VueDeRepereHumalis, context: Context) {}
}
#endif
`;

export const IMPRESSION_KT = String.raw`
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.graphics.Bitmap
import android.graphics.pdf.PdfDocument
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import android.view.PixelCopy
import android.view.View
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.CanvasDrawScope
import androidx.compose.ui.graphics.layer.GraphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import java.io.FileOutputStream
import java.lang.ref.WeakReference
import kotlin.coroutines.resume
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
${FEUILLES_KT}
/** L'impression de la page affichée. Elle prend un instant la largeur du papier, puis revient ; la personne garde son image sous les yeux. */
internal object ImpressionHumalis {
    /** La place du papier, en pixels du CSS, le temps de tirer la page ; rien : la page est à l'écran. */
    var papier by mutableStateOf<Size?>(null)
        private set
    var cliche by mutableStateOf<ImageBitmap?>(null)
        private set
    /** La page affichée : sa boîte, ce qu'elle dessine, et sa vue. */
    var racine: NoeudBoite? = null
    var calque: GraphicsLayer? = null
    var vue: WeakReference<View>? = null
    private var enCours = false

    /** Ce qui ne se coupe pas, et où commence une feuille neuve ; en pixels de l'écran. */
    private class Reperes { val entiers = mutableListOf<BandeDeFeuille>(); val sauts = mutableListOf<Double>(); var bas = 0.0 }
    private fun reperer(n: ElementDessin, y: Double, r: Reperes) {
        val c = (n as? NoeudDessin)?.cadre ?: return
        val haut = y + c.y
        val bas = haut + c.h
        if (c.h <= 0.5 || c.l <= 0.5) return
        val saut = n.style?.papier ?: 0
        if (saut and 1 != 0) r.sauts += haut
        if (saut and 2 != 0) r.sauts += bas
        val entier = saut and 4 != 0 || n.style?.d == "rangee"
        if (entier) r.entiers += BandeDeFeuille(haut, bas)
        r.bas = maxOf(r.bas, bas)
        val dedans = n.cellules()
        val lignes = n.lignesDuTexte()
        if (lignes != null) for ((de, a) in lignes) r.entiers += BandeDeFeuille(haut + de, haut + a)
        else if (dedans.isEmpty() && !entier) r.entiers += BandeDeFeuille(haut, bas)
        for (e in dedans) reperer(e, haut, r)
    }

    private suspend fun photo(vue: View): ImageBitmap? {
        val fenetre = activite(vue.context)?.window ?: return null
        val image = Bitmap.createBitmap(maxOf(1, vue.width), maxOf(1, vue.height), Bitmap.Config.ARGB_8888)
        val ou = IntArray(2).also { vue.getLocationInWindow(it) }
        val faite = suspendCancellableCoroutine { suite ->
            try { PixelCopy.request(fenetre, android.graphics.Rect(ou[0], ou[1], ou[0] + vue.width, ou[1] + vue.height), image, { suite.resume(it == PixelCopy.SUCCESS) }, Handler(Looper.getMainLooper())) }
            catch (e: IllegalArgumentException) { suite.resume(false) }
        }
        return if (faite) image.asImageBitmap() else null
    }

    fun activite(c: Context?): Activity? = when (c) { is Activity -> c; is ContextWrapper -> activite(c.baseContext); else -> null }

    /** La page affichée en PDF, sur des feuilles de cette taille, en points d'imprimeur. Rien : aucune page à imprimer. */
    suspend fun pdf(large: Int, haute: Int): PdfDocument? {
        val vue = vue?.get() ?: return null
        if (enCours || racine == null) return null
        enCours = true
        // La marge d'un navigateur, un peu plus d'un centimètre ; un pixel du CSS vaut trois quarts de point.
        val marge = 30f
        val place = Size((large - 2 * marge) / 0.75f, (haute - 2 * marge) / 0.75f)
        try {
            cliche = photo(vue)
            papier = place
            // La page se place, puis ses images et ses textes se dessinent.
            delay(400)
            val r = Reperes()
            val densite = vue.resources.displayMetrics.density
            for (e in racine?.cellules().orEmpty()) reperer(e, 0.0, r)
            val dessin = calque ?: return null
            val document = PdfDocument()
            decouperEnFeuilles(r.bas, place.height * densite.toDouble(), r.entiers, r.sauts).forEachIndexed { i, b ->
                val feuille = document.startPage(PdfDocument.PageInfo.Builder(large, haute, i + 1).create())
                val c = feuille.canvas
                c.translate(marge, marge)
                c.scale(0.75f / densite, 0.75f / densite)
                c.clipRect(0f, 0f, place.width * densite, (b.a - b.de).toFloat())
                c.translate(0f, -b.de.toFloat())
                CanvasDrawScope().draw(Density(densite), LayoutDirection.Ltr, Canvas(c), Size(place.width * densite, r.bas.toFloat())) { drawLayer(dessin) }
                document.finishPage(feuille)
            }
            return document
        } finally {
            papier = null
            cliche = null
            enCours = false
        }
    }

    fun imprimer() {
        val activite = activite(vue?.get()?.context) ?: return
        val titre = activite.applicationInfo.loadLabel(activite.packageManager).toString()
        val service = activite.getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return
        service.print(titre, Feuilles(titre), PrintAttributes.Builder().setMinMargins(PrintAttributes.Margins.NO_MARGINS).build())
    }

    /** Android demande la page à chaque papier que la personne choisit. */
    private class Feuilles(private val titre: String) : PrintDocumentAdapter() {
        private val portee = CoroutineScope(Dispatchers.Main)
        private var travail: Job? = null
        private var document: PdfDocument? = null

        override fun onLayout(avant: PrintAttributes?, voulus: PrintAttributes, annulation: CancellationSignal, reponse: LayoutResultCallback, options: Bundle?) {
            travail?.cancel()
            travail = portee.launch {
                val papier = voulus.mediaSize ?: PrintAttributes.MediaSize.ISO_A4
                val neuf = pdf(papier.widthMils * 72 / 1000, papier.heightMils * 72 / 1000)
                if (annulation.isCanceled) { neuf?.close(); reponse.onLayoutCancelled(); return@launch }
                if (neuf == null) { reponse.onLayoutFailed(null); return@launch }
                document?.close()
                document = neuf
                reponse.onLayoutFinished(PrintDocumentInfo.Builder(titre.replace(Regex("[^\\p{L}\\p{N} ._-]"), "_") + ".pdf").setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).setPageCount(neuf.pages.size).build(), avant != voulus)
            }
        }

        override fun onWrite(pages: Array<out PageRange>, sortie: ParcelFileDescriptor, annulation: CancellationSignal, reponse: WriteResultCallback) {
            try {
                FileOutputStream(sortie.fileDescriptor).use { document?.writeTo(it) }
                reponse.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
            } catch (e: java.io.IOException) { reponse.onWriteFailed(e.message) }
        }

        override fun onFinish() { travail?.cancel(); document?.close(); document = null }
    }
}
`;

export const IMPRESSION_CS = String.raw`// Produit par Humalis : l'impression d'une page dessinée.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Media;

namespace Humalis;
${FEUILLES_CS}
/// <summary>L'impression de la page affichée. Elle prend un instant la largeur du papier, puis revient ; tout se passe avant l'image suivante.</summary>
public static class ImpressionHumalis
{
    /// <summary>La marge d'un navigateur : un centimètre.</summary>
    private const double Marge = 38;

    public static void Imprimer()
    {
        if (FenetrePrincipale.Courante is not { } fenetre || Page(fenetre) is not { } page) return;
        var titre = fenetre.Title;
        var choix = new PrintDialog();
        if (choix.ShowDialog() != true) return;
        var feuille = new Size(choix.PrintableAreaWidth, choix.PrintableAreaHeight);
        page.SurPapier(new Size(Math.Max(100, feuille.Width - 2 * Marge), Math.Max(100, feuille.Height - 2 * Marge)), racine => choix.PrintDocument(new Feuilles(racine, feuille), titre));
    }

    /// <summary>La page dessinée visible, s'il y en a une.</summary>
    private static PageDessinee? Page(DependencyObject d)
    {
        for (var i = 0; i < VisualTreeHelper.GetChildrenCount(d); i++)
        {
            var e = VisualTreeHelper.GetChild(d, i);
            if (e is PageDessinee { IsVisible: true } p) return p;
            if (Page(e) is { } dedans) return dedans;
        }
        return null;
    }

    /// <summary>Les feuilles d'une page : chacune en montre une bande, en traits et en lettres, pas en image.</summary>
    internal sealed class Feuilles : DocumentPaginator
    {
        private readonly FrameworkElement racine;
        private readonly List<(double De, double A)> bandes;
        public Feuilles(FrameworkElement racine, Size feuille)
        {
            this.racine = racine;
            PageSize = feuille;
            var entiers = new List<(double, double)>();
            var sauts = new List<double>();
            double bas = 0;
            Reperer(racine, entiers, sauts, ref bas);
            bandes = FeuillesHumalis.Decouper(bas, feuille.Height - 2 * Marge, entiers, sauts);
        }

        /// <summary>Ce qui ne se coupe pas (une rangée, une ligne de texte, une image), et où commence une feuille neuve.</summary>
        private void Reperer(DependencyObject d, List<(double, double)> entiers, List<double> sauts, ref double bas)
        {
            for (var i = 0; i < VisualTreeHelper.GetChildrenCount(d); i++)
            {
                if (VisualTreeHelper.GetChild(d, i) is not UIElement { IsVisible: true } e || e.RenderSize is not { Width: > 0.5, Height: > 0.5 } taille) continue;
                var haut = e.TransformToAncestor(racine).Transform(default).Y;
                var fin = haut + taille.Height;
                var s = Dessin.StyleDe(e);
                if (e == racine || VisualTreeHelper.GetParent(e) == racine) { Reperer(e, entiers, sauts, ref bas); continue; }
                bas = Math.Max(bas, fin);
                if ((s?.Papier & 1) == 1) sauts.Add(haut);
                if ((s?.Papier & 2) == 2) sauts.Add(fin);
                if ((s?.Papier & 4) == 4 || s?.D == "rangee") { entiers.Add((haut, fin)); continue; }
                if (e is TexteDessine t)
                {
                    var ligne = TexteDessine.HauteurDeLigne(t.Allure, Dessin.Contexte.Z);
                    var lignes = Math.Max(1, (int)Math.Round(taille.Height / Math.Max(1, ligne)));
                    for (var k = 0; k < lignes; k++) entiers.Add((haut + k * taille.Height / lignes, haut + (k + 1) * taille.Height / lignes));
                }
                else if (VisualTreeHelper.GetChildrenCount(e) == 0) entiers.Add((haut, fin));
                else Reperer(e, entiers, sauts, ref bas);
            }
        }

        public override DocumentPage GetPage(int numero)
        {
            var (de, a) = bandes[numero];
            var dessin = new DrawingVisual();
            using (var dc = dessin.RenderOpen())
            {
                var large = racine.RenderSize.Width;
                var place = new Rect(Marge, Marge, large, a - de);
                dc.PushClip(new RectangleGeometry(place));
                dc.DrawRectangle(new VisualBrush(racine) { Viewbox = new Rect(0, de, large, a - de), ViewboxUnits = BrushMappingMode.Absolute, Stretch = Stretch.None, AlignmentX = AlignmentX.Left, AlignmentY = AlignmentY.Top }, null, place);
                dc.Pop();
            }
            return new DocumentPage(dessin, PageSize, new Rect(PageSize), new Rect(PageSize));
        }
        public override bool IsPageCountValid => true;
        public override int PageCount => bandes.Count;
        public override Size PageSize { get; set; }
        public override IDocumentPaginatorSource? Source => null;
    }
}
`;
