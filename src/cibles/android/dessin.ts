/**
 * « dessinee pour » sur Android : les éléments d'une page dessinée (Dessin.kt). Chaque boîte du CSS est un Layout de Compose ;
 * sa place vient de PlacerDessin.kt, ce qu'elle peint de PeindreDessin.kt.
 */
import type { IconeDessinee } from '../../icones-svg.js';
import { chaineKotlin } from './noms.js';

import { ANNEAU_KT, FOCUS_KT } from './focus.js';
import { HAUTEUR_KT, POIGNEE_KT, SELECTION_KT } from './saisie-css.js';
import { RADIOS_KT } from './radios.js';
import { PASSAGE_KT } from './transitions.js';
export const dessinKt = (css?: import('../commun/css-exact.js').CssExact) => String.raw`// Produit par Humalis : les pages « dessinee pour » en Compose, chaque élément dans la boîte que son CSS décrit.
package PAQUET

import android.graphics.Bitmap
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.hoverable
import androidx.compose.foundation.interaction.DragInteraction
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsHoveredAsState
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.WindowInsets
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import kotlinx.coroutines.delay
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.animation.core.Spring
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.draw.alpha
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.State
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.animateFloatAsState
import kotlin.coroutines.coroutineContext
import androidx.compose.ui.MotionDurationScale
import androidx.compose.runtime.withFrameNanos
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.BlurEffect
import androidx.compose.ui.draw.drawWithContent
import android.os.Build
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.snapshots.Snapshot
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.Animatable
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.composed
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.input.pointer.isSecondaryPressed
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.rememberScrollableState
import androidx.compose.foundation.gestures.scrollable
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.unit.Velocity
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.LocalTextSelectionColors
import androidx.compose.foundation.text.selection.TextSelectionColors
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.positionInParent
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
${css?.radios ? 'import androidx.compose.ui.input.key.onPreviewKeyEvent\nimport androidx.compose.foundation.selection.selectable\nimport androidx.compose.foundation.selection.selectableGroup\n' : ''}${css?.redimensionnable ? 'import androidx.compose.foundation.layout.size\nimport androidx.compose.foundation.gestures.draggable\n' : ''}import androidx.compose.ui.focus.onFocusChanged${css?.focusDistinct ? '\nimport androidx.compose.foundation.focusGroup' : ''}
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.vector.rememberVectorPainter
import androidx.compose.ui.layout.IntrinsicMeasurable
import androidx.compose.ui.layout.IntrinsicMeasureScope
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.layout.MeasurePolicy
import androidx.compose.ui.layout.MeasureResult
import androidx.compose.ui.layout.MeasureScope
import androidx.compose.ui.layout.ParentDataModifier
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFontFamilyResolver
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsPropertyReceiver
import androidx.compose.ui.semantics.collapse
import androidx.compose.ui.semantics.expand
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.onLongClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupPositionProvider
import androidx.compose.ui.window.PopupProperties
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

// ─── Mesurer ───

/** Un élément d'une page dessinée, tel que sa boîte le voit : son style, sa place, et les mesures déjà faites. */
internal abstract class NoeudDessin : ElementDessin {
    var allure: StyleDessine = StyleDessine.racine
    override val style: BoiteDuStyle? get() = allure
    var parent: NoeudDessin? = null
    /** Ce que Compose donne pour l'interroger, avant de le mesurer. */
    var relais: IntrinsicMeasurable? = null
    /** Sa place dans la boîte parente ; rien : Compose la donne. */
    var cadre: CadreDessin? = null
    /** Lu pendant la mise en page : il change quand l'élément est à mesurer de nouveau. */
    val tour = mutableIntStateOf(0)
    open fun oublier() {}
    /** Le haut et le bas de chaque ligne d'un texte, pour le papier ; rien : ce n'est pas un texte. */
    open fun lignesDuTexte(): List<Pair<Double, Double>>? = null
    override fun contenir(largeur: Double?) {}

    /** L'élément a changé : lui, et les boîtes qui le contiennent, se mesurent de nouveau. */
    fun changer() {
        var n: NoeudDessin? = this
        while (n != null) { n.oublier(); n.tour.intValue++; n = n.parent }
    }
}

private class LienDessin(val noeud: NoeudDessin) : ParentDataModifier {
    override fun Density.modifyParentData(parentData: Any?): Any = noeud
    override fun equals(other: Any?) = other is LienDessin && other.noeud === noeud
    override fun hashCode() = System.identityHashCode(noeud)
}

private val LocalNoeudDessin = staticCompositionLocalOf<NoeudDessin?> { null }
internal val LocalContexteDessin = compositionLocalOf { ContexteDessin(1.0, 360.0, 640.0) }
private val LocalEcritures = staticCompositionLocalOf<TextMeasurer?> { null }
/** La page dessinée autour, pour ce qui se pose sur l'écran entier (« position: fixed »). */
private val LocalPageDessinee = compositionLocalOf<PoseesDessin?> { null }

/** Relie un élément à sa boîte : arrivé, parti ou changé, elle se remesure. */
@Composable
private fun <T : NoeudDessin> suivre(noeud: T, vararg cles: Any?): T {
    val parent = LocalNoeudDessin.current
    noeud.parent = parent
    DisposableEffect(noeud, parent) { noeud.changer(); onDispose { parent?.changer() } }
    val avant = remember(noeud) { arrayOf<List<Any?>?>(null) }
    SideEffect { val lues = cles.asList(); if (avant[0] != lues) { avant[0] = lues; noeud.changer() } }
    return noeud
}

/** Un nœud pour un élément posé sans passer par le CSS : il se place comme un mot dans une ligne. */
private class NoeudLibre(private val e: IntrinsicMeasurable) : ElementDessin {
    override val style: BoiteDuStyle? = null
    override fun mesurer(l: Double?, h: Double?): TailleDessin { val large = l?.let { min(it, e.maxIntrinsicWidth(Constraints.Infinity).toDouble()) } ?: e.maxIntrinsicWidth(Constraints.Infinity).toDouble(); return TailleDessin(large, h ?: e.minIntrinsicHeight(ceil(large).toInt()).toDouble()) }
    override fun ligneDeBase(l: Double?, h: Double?) = mesurer(l, h).h
    override fun minimum(hauteur: Boolean, l: Double?) = if (hauteur) mesurer(l, null).h else e.minIntrinsicWidth(Constraints.Infinity).toDouble()
    override fun contenir(largeur: Double?) {}
}

private fun entier(v: Double) = if (v.isFinite()) v.roundToInt() else 0

/** Une boîte CSS : elle place ses enfants comme un navigateur. */
internal class NoeudBoite : NoeudDessin(), MeasurePolicy {
    var contexte = ContexteDessin(1.0, 360.0, 640.0)
    /** Le défilement de cette boîte, si le CSS le demande. */
    var defilement: ScrollState? = null
    /** Les éléments accrochés d'une rangée qui défile, à leur place dans son contenu (« scroll-snap-align »). */
    var accroches: List<PlaceAccrochee> = emptyList()
    private var enfants: List<ElementDessin>? = null
    private val tailles = HashMap<Pair<Double?, Double?>, TailleDessin>()
    private val minimums = HashMap<Pair<Boolean, Double?>, Double>()
    private var contenant: Double? = null
    /** L'image que la boîte montre, en pixels ; zéro tant qu'elle n'est pas arrivée. */
    var photo: TailleDessin? = null
    override val remplace get() = photo != null
    private var deroule: Pair<StyleDessine, StyleDessine>? = null
    private val defile get() = allure.defile || allure.defileCote

    override fun oublier() { enfants = null; tailles.clear(); minimums.clear() }

    /** Le contenu d'une zone qui défile : le même style, sans la hauteur (ou la largeur) qui le limite. */
    private fun interieur(): StyleDessine {
        if (!defile) return allure
        deroule?.let { if (it.first === allure) return it.second }
        val s = if (allure.defileCote) allure.avec("la" to null, "lm" to null, "lM" to null, "sx" to null, "sc" to null) else allure.avec("ha" to null, "hm" to null, "hM" to null, "sc" to null, "rt" to null)
        deroule = allure to s
        return s
    }

    private fun lire(lus: List<IntrinsicMeasurable>): List<ElementDessin> = lus.map { e -> (e.parentData as? NoeudDessin)?.also { it.relais = e } ?: NoeudLibre(e) }
    private fun lus(): List<ElementDessin> {
        // Compose ne montre les enfants d'une boîte qu'à elle : sa réponse à cette question les note.
        if (enfants == null) relais?.maxIntrinsicWidth(0)
        return enfants ?: emptyList()
    }
    private var colonnes: ColonnesDessin? = null
    override fun cellules() = lus()
    override fun poserColonnes(c: ColonnesDessin?) { if (colonnes != c) { colonnes = c; tailles.clear() } }
    private fun placer() = PlacerDessin(interieur(), contexte, lus(), contenant, photo, colonnes)

    override fun contenir(largeur: Double?) { if (contenant != largeur) { contenant = largeur; tailles.clear(); minimums.clear() } }

    override fun mesurer(l: Double?, h: Double?): TailleDessin = tailles.getOrPut(l to h) { calculer(l, h, false).taille }
    override fun minimum(hauteur: Boolean, l: Double?): Double = minimums.getOrPut(hauteur to l) { placer().minimum(hauteur, l) }
    override fun ligneDeBase(l: Double?, h: Double?): Double {
        val lues = calculer(l, if (defile) null else h, false).places
        val premier = lues.firstOrNull() ?: return mesurer(l, h).h
        return premier.cadre.y + lus()[premier.rang].ligneDeBase(premier.cadre.l, premier.cadre.h)
    }

    /** Une zone qui défile garde sa taille ; son contenu a toute la hauteur qu'il veut. */
    private fun calculer(l: Double?, h: Double?, libre: Boolean): PlacesDessin {
        if (!defile) return placer().calculer(l, h, libre)
        fun dans(v: Double?, mini: MesureDessin?, maxi: MesureDessin?): Double? {
            var n = v ?: return null
            maxi?.en(null, contexte)?.let { n = min(n, it) }
            mini?.en(null, contexte)?.let { n = max(n, it) }
            return n
        }
        var w = dans(l ?: allure.la?.en(null, contexte), allure.lm, allure.lM)
        var v = dans(h ?: allure.ha?.en(null, contexte), allure.hm, allure.hM)
        val dedans = if (allure.defileCote) placer().derouler(w, v) else placer().calculer(w, null)
        w = w ?: dans(dedans.taille.l, allure.lm, allure.lM)
        v = v ?: dans(dedans.taille.h, allure.hm, allure.hM)
        etendue = dedans.taille
        return PlacesDessin(TailleDessin(w!!, v!!), dedans.places)
    }
    private var etendue = TailleDessin(0.0, 0.0)

    /** Où commence le contenu de cette boîte dans l'écran : un élément fixe resté dans la page s'en sert pour ne pas avancer avec elle. */
    private fun aLEcran(): Offset {
        var x = 0.0
        var y = 0.0
        var n: NoeudBoite? = this
        while (n != null) {
            n.defilement?.let { if (n?.allure?.defileCote == true) x -= it.value else y -= it.value }
            x += n.cadre?.x ?: 0.0
            y += n.cadre?.y ?: 0.0
            n = n.parent as? NoeudBoite
        }
        return Offset(x.toFloat(), y.toFloat())
    }

    /** Le décalage d'un élément collé (« position: sticky ») : il s'arrête à cette distance du haut de la zone qui défile. */
    private fun colle(c: CadreDessin, haut: Double, hauteur: Double): Double {
        var y = c.y
        var n: NoeudBoite? = this
        while (n != null) {
            n.defilement?.let { return (it.value + haut - y).coerceIn(0.0, max(0.0, hauteur - c.y - c.h)) }
            y += n.cadre?.y ?: 0.0
            n = n.parent as? NoeudBoite
        }
        return 0.0
    }

    override fun MeasureScope.measure(measurables: List<Measurable>, constraints: Constraints): MeasureResult {
        tour.intValue
        val lus = lire(measurables)
        enfants = lus
        val c = cadre
        if (c?.colonnes != null) poserColonnes(c.colonnes)
        val voulue = c ?: CadreDessin(0.0, 0.0, if (constraints.hasBoundedWidth) constraints.maxWidth.toDouble() else 0.0, 0.0)
        val places = calculer(if (c != null || constraints.hasBoundedWidth) voulue.l else null, c?.h ?: if (constraints.hasFixedHeight) constraints.maxHeight.toDouble() else null, c?.libre ?: false)
        val mesures = places.places.map { p ->
            val k = p.cadre
            (lus[p.rang] as? NoeudDessin)?.cadre = k.copy(l = max(0.0, k.l), h = max(0.0, k.h))
            // Un trait plus fin qu'un pixel en garde un, comme dans un navigateur.
            fun cote(de: Double, long: Double) = if (long <= 0) 0 else max(1, entier(de + long) - entier(de))
            measurables[p.rang].measure(Constraints.fixed(cote(k.x, k.l), cote(k.y, k.h)))
        }
        if (allure.accroche) accroches = places.places.mapNotNull { p ->
            (lus[p.rang] as? NoeudDessin)?.allure?.accrochePar?.let { PlaceAccrochee(entier(p.cadre.x).toDouble(), (entier(p.cadre.x + p.cadre.l) - entier(p.cadre.x)).toDouble(), it) }
        }
        val placees = places.places.mapTo(HashSet()) { it.rang }
        for (i in measurables.indices) if (i !in placees) { (lus[i] as? NoeudDessin)?.cadre = CadreDessin(0.0, 0.0, 0.0, 0.0); measurables[i].measure(Constraints.fixed(0, 0)) }
        val total = if (defile) etendue else places.taille
        val large = if (constraints.hasFixedWidth) constraints.maxWidth else entier(if (allure.defileCote) total.l else places.taille.l)
        val haute = if (constraints.hasFixedHeight) constraints.maxHeight else entier(if (allure.defile) total.h else places.taille.h)
        return layout(max(large, constraints.minWidth), max(haute, constraints.minHeight)) {
            mesures.forEachIndexed { i, m ->
                val k = places.places[i].cadre
                val s = (lus[places.places[i].rang] as? NoeudDessin)?.allure
                val haut = s?.sk?.en(null, contexte)
                val ici = if (s?.fx == true && s.enPlace) aLEcran() else Offset.Zero
                val y = k.y - ici.y + if (haut != null) colle(k, haut, total.h) else 0.0
                // Un élément placé passe devant ses voisins, même sans « z-index ».
                m.place(entier(k.x - ici.x), entier(y), ((s?.plan ?: 0.0) * 2 + if (s?.ab == true || haut != null) 1 else 0).toFloat())
            }
        }
    }

    override fun IntrinsicMeasureScope.maxIntrinsicWidth(measurables: List<IntrinsicMeasurable>, height: Int): Int { enfants = lire(measurables); return 0 }
    override fun IntrinsicMeasureScope.minIntrinsicWidth(measurables: List<IntrinsicMeasurable>, height: Int): Int { enfants = lire(measurables); return ceil(minimum(false, null)).toInt() }
    override fun IntrinsicMeasureScope.minIntrinsicHeight(measurables: List<IntrinsicMeasurable>, width: Int): Int { enfants = lire(measurables); return ceil(mesurer(if (width == Constraints.Infinity) null else width.toDouble(), null).h).toInt() }
    override fun IntrinsicMeasureScope.maxIntrinsicHeight(measurables: List<IntrinsicMeasurable>, width: Int): Int = minIntrinsicHeight(measurables, width)
}

/** Un texte : ses lignes, coupées dans la largeur donnée. */
private class NoeudTexte : NoeudDessin(), MeasurePolicy {
    // Il se place comme un mot dans la ligne de sa boîte.
    override val style: BoiteDuStyle? = null
    var texte = AnnotatedString("")
    var echelle = 1.0
    var mesureur: TextMeasurer? = null
    private val coupes = HashMap<Int, TextLayoutResult>()
    private var plusLongMot = -1.0
    var pose: TextLayoutResult? by mutableStateOf(null)

    override fun oublier() { coupes.clear(); plusLongMot = -1.0 }
    override fun lignesDuTexte() = pose?.let { t -> (0 until t.lineCount).map { t.getLineTop(it).toDouble() to t.getLineBottom(it).toDouble() } }
    private fun couper(l: Double?): TextLayoutResult {
        // Comme dans un navigateur : un mot plus long que sa place reste entier et dépasse, sauf si le CSS le coupe (« overflow-wrap »).
        val large = if (l == null) Constraints.Infinity else ceil(max(l, if (allure.uneLigne || allure.j.has("cm")) 0.0 else motLePlusLong()) - 0.01).toInt().coerceIn(0, 200000)
        return coupes.getOrPut(large) {
            val limite = if (allure.uneLigne && allure.points) 1 else allure.lignes ?: Int.MAX_VALUE
            mesureur!!.measure(texte, allure.ecriture(echelle), if (allure.points || allure.lignes != null) TextOverflow.Ellipsis else TextOverflow.Visible, softWrap = !allure.uneLigne, maxLines = max(1, limite),
                constraints = Constraints(maxWidth = large), density = Density(1f, 1f), skipCache = true)
        }
    }
    private fun large(t: TextLayoutResult): Double = if (texte.isEmpty()) 0.0 else (0 until t.lineCount).maxOf { t.getLineRight(it) - t.getLineLeft(it) }.toDouble().let { ceil(it) }
    override fun mesurer(l: Double?, h: Double?): TailleDessin = if (allure.debout) couche(h).let { TailleDessin(it.h, it.l) } else couche(l)
    /** Un texte debout (« writing-mode: vertical-rl ») se mesure couché : sa longueur devient sa hauteur. */
    private fun couche(l: Double?): TailleDessin {
        val naturelle = ceil(couper(null).multiParagraph.maxIntrinsicWidth.toDouble())
        if (l == null || naturelle <= l + 0.05) return TailleDessin(naturelle, couper(naturelle).size.height.toDouble())
        val t = couper(equilibrer(l))
        // « text-align: justify » : ses lignes vont d'un bord à l'autre.
        return TailleDessin(if (allure.uneLigne || allure.ta == "j") l else min(l, large(t)), t.size.height.toDouble())
    }
    /** « text-wrap: balance » : la plus petite largeur qui garde le même nombre de lignes, jusqu'à six comme dans Chrome. */
    private fun equilibrer(l: Double): Double {
        if (!allure.equilibre || allure.uneLigne) return l
        val lignes = couper(l).lineCount
        if (lignes < 2 || lignes > 6) return l
        var (bas, haut) = max(motLePlusLong(), l / 2) to l
        while (haut - bas > 1) { val milieu = (bas + haut) / 2; if (couper(milieu).lineCount > lignes) bas = milieu else haut = milieu }
        return ceil(haut)
    }
    override fun ligneDeBase(l: Double?, h: Double?): Double { val t = couper(mesurer(l, null).l); return t.firstBaseline.toDouble() }
    override fun minimum(hauteur: Boolean, l: Double?): Double {
        if (hauteur) return mesurer(l, null).h
        if (allure.uneLigne || allure.debout) return mesurer(null, null).l
        return if (allure.j.opt("cm") == "a") 1.0 else motLePlusLong()
    }
    private fun motLePlusLong(): Double {
        if (plusLongMot < 0) plusLongMot = ceil(couper(null).multiParagraph.minIntrinsicWidth.toDouble())
        return plusLongMot
    }

    override fun MeasureScope.measure(measurables: List<Measurable>, constraints: Constraints): MeasureResult {
        tour.intValue
        val t = couper(if (allure.debout) cadre?.h else cadre?.l ?: constraints.maxWidth.toDouble())
        if (pose !== t) pose = t
        if (allure.debout) return layout(constraints.constrainWidth(t.size.height), constraints.constrainHeight(t.size.width)) {}
        return layout(constraints.constrainWidth(t.size.width), constraints.constrainHeight(t.size.height)) {}
    }
    private fun Constraints.constrainWidth(v: Int) = v.coerceIn(minWidth, maxWidth)
    private fun Constraints.constrainHeight(v: Int) = v.coerceIn(minHeight, maxHeight)
}

/** Un composant d'Android dans une page dessinée : il répond de sa taille ; elle peut changer sans que la page le sache. */
private class NoeudNatif(private val nature: Nature) : NoeudDessin(), MeasurePolicy {
    enum class Nature { MOT, PLEIN, LARGE }
    /** La hauteur que le CSS fixe (la ligne d'un champ) ; rien : celle de son contenu. */
    var hauteur: Double? = null
    var plafond = Double.POSITIVE_INFINITY
    private val reponses = HashMap<Int, Int>()
    private fun dedans(l: Int): Int = reponses.getOrPut(l) { relais?.maxIntrinsicHeight(l) ?: 0 }
    override fun oublier() { reponses.clear() }
    override fun mesurer(l: Double?, h: Double?): TailleDessin {
        val large = l ?: if (nature == Nature.LARGE) 0.0 else (relais?.maxIntrinsicWidth(Constraints.Infinity) ?: 0).toDouble()
        val haute = h ?: hauteur ?: min(plafond, dedans(ceil(large).toInt()).toDouble())
        return TailleDessin(large, haute)
    }
    override fun ligneDeBase(l: Double?, h: Double?) = mesurer(l, h).h
    override fun minimum(hauteur: Boolean, l: Double?) = if (hauteur) mesurer(l, null).h else if (nature == Nature.MOT) (relais?.minIntrinsicWidth(Constraints.Infinity) ?: 0).toDouble() else 0.0

    override fun MeasureScope.measure(measurables: List<Measurable>, constraints: Constraints): MeasureResult {
        tour.intValue
        // Son contenu a grandi ou rétréci seul : la page suit au tour d'après.
        if (hauteur == null) for ((l, avant) in reponses.toList()) if ((measurables.maxOfOrNull { it.maxIntrinsicHeight(l) } ?: 0) != avant) { changer(); break }
        val places = measurables.map { it.measure(if (constraints.hasFixedWidth && constraints.hasFixedHeight) constraints else constraints.copy(minWidth = 0, minHeight = 0)) }
        val l = if (constraints.hasFixedWidth) constraints.maxWidth else places.maxOfOrNull { it.width } ?: 0
        val h = if (constraints.hasFixedHeight) constraints.maxHeight else places.maxOfOrNull { it.height } ?: 0
        return layout(l, h) { places.forEach { it.place(0, 0) } }
    }
    override fun IntrinsicMeasureScope.maxIntrinsicWidth(measurables: List<IntrinsicMeasurable>, height: Int): Int = measurables.maxOfOrNull { it.maxIntrinsicWidth(height) } ?: 0
    override fun IntrinsicMeasureScope.minIntrinsicWidth(measurables: List<IntrinsicMeasurable>, height: Int): Int = measurables.maxOfOrNull { it.minIntrinsicWidth(height) } ?: 0
    override fun IntrinsicMeasureScope.maxIntrinsicHeight(measurables: List<IntrinsicMeasurable>, width: Int): Int = measurables.maxOfOrNull { it.maxIntrinsicHeight(width) } ?: 0
    override fun IntrinsicMeasureScope.minIntrinsicHeight(measurables: List<IntrinsicMeasurable>, width: Int): Int = measurables.maxOfOrNull { it.minIntrinsicHeight(width) } ?: 0
}

/** Une image : sa taille à elle, ou celle que le CSS donne, dans ses proportions. */
private class NoeudImage : NoeudDessin(), MeasurePolicy {
    var image: Size? = null
    var z = 1.0
    override fun mesurer(l: Double?, h: Double?): TailleDessin {
        val i = image ?: return TailleDessin(l ?: 0.0, h ?: 0.0)
        val rapport = i.width.toDouble() / i.height
        return if (l != null) TailleDessin(l, h ?: (l / rapport)) else if (h != null) TailleDessin(h * rapport, h) else TailleDessin(i.width * z, i.height * z)
    }
    override fun ligneDeBase(l: Double?, h: Double?) = mesurer(l, h).h
    override fun minimum(hauteur: Boolean, l: Double?) = if (hauteur) mesurer(l, null).h else 0.0
    override fun MeasureScope.measure(measurables: List<Measurable>, constraints: Constraints): MeasureResult { tour.intValue; return layout(constraints.minWidth, constraints.minHeight) {} }
}

/** Un dessin dont la hauteur suit la largeur. */
private class NoeudProportion : NoeudDessin(), MeasurePolicy {
    var hauteurPour: (Double) -> Double = { it }
    var z = 1.0
    // Sans largeur donnée, comme un <svg> du navigateur : 300 pixels.
    override fun mesurer(l: Double?, h: Double?): TailleDessin { val large = l ?: (300 * z); return TailleDessin(large, h ?: hauteurPour(large)) }
    override fun ligneDeBase(l: Double?, h: Double?) = mesurer(l, h).h
    override fun minimum(hauteur: Boolean, l: Double?) = if (hauteur) mesurer(l, null).h else 0.0
    override fun MeasureScope.measure(measurables: List<Measurable>, constraints: Constraints): MeasureResult { tour.intValue; return layout(constraints.minWidth, constraints.minHeight) {} }
}
private val pleineLargeur = StyleDessine.lire("{\"d\":\"block\"}")
/** Un dessin à la largeur de sa boîte (un graphique) ; « cles » : ce qui change sa hauteur. */
@Composable
internal fun ProportionDessinee(hauteurPour: (Double) -> Double, cles: List<Any?>, modifier: Modifier) {
    val noeud = remember { NoeudProportion() }
    noeud.allure = pleineLargeur
    noeud.hauteurPour = hauteurPour
    noeud.z = LocalContexteDessin.current.z
    suivre(noeud, cles, noeud.z)
    Layout({}, Modifier.then(LienDessin(noeud)).then(modifier), noeud)
}

// ─── Les variantes : la largeur (« @media ») et le mode sombre ───

object Dessin {
    private val variante = mutableIntStateOf(0)

    /** Le contraste accru demandé dans les réglages d'accessibilité d'Android (UiModeManager sur Android 14+, ou texte à contraste élevé). */
    @Composable
    private fun contrasteDuSysteme(): Boolean {
        if (!StylesDessines.contraste) return false
        val ctx = LocalView.current.context
        fun lire(): Boolean {
            val texteFort = try { android.provider.Settings.Secure.getInt(ctx.contentResolver, "high_text_contrast_enabled", 0) == 1 } catch (_: Exception) { false }
            if (texteFort) return true
            if (Build.VERSION.SDK_INT >= 34) {
                val ui = ctx.getSystemService(android.app.UiModeManager::class.java)
                if (ui != null && ui.contrast >= 0.5f) return true
            }
            return false
        }
        var actif by remember(ctx) { mutableStateOf(lire()) }
        DisposableEffect(ctx) {
            actif = lire()
            val ecoute = if (Build.VERSION.SDK_INT >= 34) {
                val ui = ctx.getSystemService(android.app.UiModeManager::class.java)
                val l = android.app.UiModeManager.ContrastChangeListener { actif = lire() }
                ui?.addContrastChangeListener(ctx.mainExecutor, l)
                ({ ui?.removeContrastChangeListener(l) })
            } else null
            onDispose { ecoute?.invoke() }
        }
        return actif
    }

    /** « Réduire les animations » dans les réglages d'accessibilité d'Android (ValueAnimator / ANIMATOR_DURATION_SCALE). */
    @Composable
    private fun mouvementReduitDuSysteme(): Boolean {
        if (!StylesDessines.mouvementReduit) return false
        val ctx = LocalView.current.context
        fun lire(): Boolean = !android.animation.ValueAnimator.areAnimatorsEnabled()
        var reduit by remember(ctx) { mutableStateOf(lire()) }
        DisposableEffect(ctx) {
            reduit = lire()
            val obs = object : android.database.ContentObserver(android.os.Handler(android.os.Looper.getMainLooper())) {
                override fun onChange(selfChange: Boolean) { reduit = lire() }
            }
            try { ctx.contentResolver.registerContentObserver(android.provider.Settings.Global.getUriFor(android.provider.Settings.Global.ANIMATOR_DURATION_SCALE), false, obs) } catch (_: Exception) { }
            onDispose { try { ctx.contentResolver.unregisterContentObserver(obs) } catch (_: Exception) { } }
        }
        return reduit
    }

    /** La place de la page, en points : sa largeur, sa hauteur, son sens et les préférences d'accessibilité choisissent les règles de « @media ». */
    @Composable
    internal fun Regler(largeur: Double, hauteur: Double, surPapier: Boolean = false) {
        val contraste = contrasteDuSysteme()
        val mouvementReduit = mouvementReduitDuSysteme()
        val debut = max(0, StylesDessines.plages.indexOfLast { it <= largeur })
        // « (orientation: portrait) » : au moins aussi haut que large.
        val plage = if (StylesDessines.orientation) debut * 2 + (if (hauteur >= largeur) 1 else 0) else debut
        val suite = if (StylesDessines.sombre) plage * 2 + (if (!surPapier && Apparence.sombre()) 1 else 0) else plage
        // « (max-height: 500px) » : les mêmes plages, une fois par hauteur, la plus haute d'abord.
        val rang = max(0, StylesDessines.hauteurs.indexOfFirst { it <= hauteur })
        val nBase = StylesDessines.plages.size * (if (StylesDessines.orientation) 2 else 1) * (if (StylesDessines.sombre) 2 else 1)
        var v = rang * nBase + suite
        var cap = StylesDessines.hauteurs.size * nBase
        if (StylesDessines.contraste) { if (contraste) v += cap; cap *= 2 }
        if (StylesDessines.couleursForcees) { cap *= 2 }
        if (StylesDessines.mouvementReduit) { if (mouvementReduit) v += cap; cap *= 2 }
        // Les règles de « @media print » viennent après toutes celles de l'écran ; le papier ne suit que sa taille.
        if (surPapier && StylesDessines.impression) v = cap + rang * nBase + suite
        if (variante.intValue != v) variante.intValue = v
    }
    /** Un widget se dessine hors de la page : la façon de la voir lui est rendue ensuite. */
    internal fun varianteLue(): Int = variante.intValue
    internal fun remettre(v: Int) { if (variante.intValue != v) variante.intValue = v }
    /** Vrai dans ces façons de voir la page (une règle de téléphone ne vaut pas sur une tablette). */
    fun parmi(vararg variantes: Int): Boolean = variante.intValue in variantes
    fun varianteHumalis(vararg styles: StyleDessine): StyleDessine = styles[min(styles.size - 1, variante.intValue)]
    /** Le style qui vaut pour la largeur et le mode en cours, parmi ceux d'un choix de StylesDessines. */
    internal fun choixHumalis(choix: ChoixDessin): StyleDessine {
        val i = variante.intValue
        return if (choix.themes.size == 1) choix.themes[0].pour(i) else choix.themes[i % 2].pour(i / 2)
    }
    /** « content: counter(rang) » : le rang de la ligne, compté depuis ce qui précède la liste. */
    fun numeroHumalis(s: StyleDessine, i: Int, n: Int): StyleDessine = s.motsDOrnement?.let { s.avec("ct" to it.replace("\uE000", ((s.j.nombre("nu") ?: 0.0).toInt() + i + 1).toString())) } ?: s
    /** Le même, quand une ligne sur deux a son style : la seule, la première, puis la dernière et les autres, impaires d'abord. */
    fun rangAlterneHumalis(i: Int, n: Int, seule: StyleDessine, premiere: StyleDessine, derniere: StyleDessine, milieu: StyleDessine, dernierePaire: StyleDessine, paire: StyleDessine): StyleDessine =
        if (i % 2 == 1) (if (i == n - 1) dernierePaire else paire) else rangHumalis(i, n, seule, premiere, derniere, milieu)
    /** Le style d'une ligne de boucle selon sa place : seule, première, dernière, ou entre les deux. */
    fun rangHumalis(i: Int, n: Int, seule: StyleDessine, premiere: StyleDessine, derniere: StyleDessine, milieu: StyleDessine): StyleDessine =
        if (i == 0) (if (i == n - 1) seule else premiere) else if (i == n - 1) derniere else milieu
}

/** « 0,3:s12,s7|0:v4 » : à partir de quelle plage de largeur chaque style vaut, en clair puis en sombre. */
internal class ChoixDessin(val themes: Array<Theme>) {
    /** Les numéros des styles ; un autre choix (« v4 ») s'écrit en négatif. */
    class Theme(private val debuts: IntArray, private val styles: IntArray) {
        fun pour(plage: Int): StyleDessine {
            val n = styles[max(0, debuts.indexOfLast { it <= plage })]
            return if (n >= 0) StylesDessines.s(n) else StylesDessines.v(-n - 1)
        }
    }
    companion object {
        fun lire(texte: String) = ChoixDessin(Array(texte.count { it == '|' } + 1) { n ->
            val (debuts, styles) = texte.split('|')[n].split(':')
            fun numero(nom: String) = when (nom[0]) { 's' -> nom.substring(1).toInt(); 'v' -> -nom.substring(1).toInt() - 1; else -> nom.toInt() }
            Theme(debuts.split(',').map { it.toInt() }.toIntArray(), styles.split(',').map(::numero).toIntArray())
        })
    }
}

/** Un élément dont le CSS suit le pointeur ou le focus (« :hover », « :focus »). */
class EtatDessin {${css?.appuis.size ? '\n    val appui @Composable get() = source.collectIsPressedAsState().value' : ''}
    internal val source = MutableInteractionSource()
    var survol by mutableStateOf(false)
        internal set
    ${css?.focusDistinct ? 'var focusVisible by mutableStateOf(false)\n    var focusDedans by mutableStateOf(false)\n    ' : ''}var focus by mutableStateOf(false)
        internal set
}
@Composable
fun AvecEtat(contenu: @Composable (EtatDessin) -> Unit) = contenu(remember { EtatDessin() })
@Composable
fun Modifier.suitEtat(etat: EtatDessin${css?.focusDistinct ? ', groupe: Boolean = false, saisie: Boolean = false' : ''}): Modifier {
    // Un doigt ne survole pas : seul un pointeur (souris, stylet) change l'allure.
    etat.survol = etat.source.collectIsHoveredAsState().value
    ${css?.focusDistinct ? FOCUS_KT : 'return hoverable(etat.source).onFocusChanged { etat.focus = it.hasFocus }'}
}

/** Un bloc dont la largeur change ce qu'il contient (« @container ») : celle de son contenu, en pixels du CSS. */
class LargeurDessin {
    internal var mesuree by mutableIntStateOf(-1)
    internal var ailleurs = 0.0
    internal var echelle = 1.0
    internal var autour = 0.0
    // Avant la première mesure, celle de la page : c'est le plus souvent la bonne réponse.
    private val l get() = ((if (mesuree < 0) ailleurs else mesuree.toDouble()) - autour) / echelle
    fun auPlus(v: Number) = l <= v.toDouble() + 0.01
    fun auMoins(v: Number) = l >= v.toDouble() - 0.01
    fun moinsDe(v: Number) = !auMoins(v)
    fun plusDe(v: Number) = !auPlus(v)
}
@Composable
fun AvecLargeur(style: StyleDessine, contenu: @Composable (LargeurDessin) -> Unit) {
    val x = LocalContexteDessin.current
    val largeur = remember { LargeurDessin() }
    val p = style.interieur(x.vueL, x)
    largeur.ailleurs = x.vueL
    largeur.echelle = x.z
    largeur.autour = p[1] + p[3] + (style.bords[1] + style.bords[3]) * x.z
    contenu(largeur)
}
fun Modifier.suitLargeur(largeur: LargeurDessin): Modifier = onSizeChanged { largeur.mesuree = it.width }

// ─── Les boîtes ───

/** Les photos que le CSS nomme en fond, lues dans l'application. */
@Composable
private fun photosDe(s: StyleDessine): Map<String, Bitmap?> {
    val noms = s.fonds.mapNotNull { it.image?.n }
    if (noms.isEmpty()) return emptyMap()
    return produceState(emptyMap<String, Bitmap?>(), noms, Session.personne, Session.fins) { value = noms.associateWith { chargerImage(it) } }.value
}

@Composable
private fun decor(ecrit: StyleDessine, derriere: DerriereDessin?): Modifier {
    val aArriere = ecrit.flou != null || !ecrit.filtresArriere.isNullOrEmpty()
    if (aArriere && derriere != null && (ecrit.flou == null || Build.VERSION.SDK_INT >= 31)) {
        return flouDerriere(ecrit, ecrit.flou ?: 0.0, derriere).then(peinture(ecrit))
    }
    return peinture(if (ecrit.flou != null) ecrit.sansFlou else ecrit)
}

/** Ce qui défile sous les éléments qui filtrent l'arrière-plan, gardé pour être flouté, et sa place dans la fenêtre. */
private class DerriereDessin(val image: androidx.compose.ui.graphics.layer.GraphicsLayer) {
    var place by mutableStateOf(Offset.Zero)
    /** Les verres écrits dans la page : elle se peint sans eux, puis chacun est posé dessus, à sa place. */
    val verres = mutableStateListOf<VerreDessin>()
    /** Les « z-index » de ce que la page montre : un verre ne se pose au-dessus d'elle que si rien ne doit passer devant lui. */
    val plans = mutableStateListOf<Double>()
}
private class VerreDessin(val calque: androidx.compose.ui.graphics.layer.GraphicsLayer) {
    var place by mutableStateOf(Offset.Zero)
    /** Ce que ses parents en laissent voir. */
    var vu by mutableStateOf(Rect.Zero)
}
private val LocalDerriere = compositionLocalOf<DerriereDessin?> { null }
/** Ce qui est « fixed » est déjà peint au-dessus de la page : un verre y reste à sa place. */
private val LocalAuDessusDeLaPage = compositionLocalOf { false }

/** Un verre de la page : il ne se peint pas dans l'image qu'il floute. */
@Composable
private fun Modifier.verreDeLaPage(derriere: DerriereDessin): Modifier {
    val calque = rememberGraphicsLayer()
    val verre = remember(calque) { VerreDessin(calque) }
    DisposableEffect(derriere, verre) { derriere.verres += verre; onDispose { derriere.verres -= verre } }
    return onGloballyPositioned { verre.place = it.positionInRoot(); verre.vu = it.boundsInRoot() }.drawWithContent { calque.record { this@drawWithContent.drawContent() } }
}

/** Le flou et les filtres de ce qui est derrière un élément, dans ses coins arrondis (Android 12 et plus pour le rayon de flou). */
@Composable
private fun flouDerriere(s: StyleDessine, rayon: Double, derriere: DerriereDessin): Modifier {
    val x = LocalContexteDessin.current
    val copie = rememberGraphicsLayer()
    var ici by remember { mutableStateOf(Offset.Zero) }
    val force = (rayon * x.z).toFloat()
    val filtreCouleur = remember(s.filtresArriere) { s.filtresArriere?.let(FiltresEtFusionDessin::matriceCouleur) }
    return Modifier.onGloballyPositioned { ici = it.positionInRoot() }.drawBehind {
        copie.renderEffect = if (force > 0f && Build.VERSION.SDK_INT >= 31) BlurEffect(force, force, TileMode.Clamp) else null
        copie.colorFilter = filtreCouleur
        copie.record { translate(derriere.place.x - ici.x, derriere.place.y - ici.y) { drawLayer(derriere.image) } }
        val forme = Path().apply { addRoundRect(PeintreDessin.forme(Rect(Offset.Zero, size), s.coins, x.z)) }
        // Avec « mask-image », le flou s'efface comme la couleur : sans cela, il s'arrêterait sur une ligne.
        val voile = s.voile?.let { PeintreDessin.degrade(it, Rect(Offset.Zero, size), x.z) }
        if (voile == null) clipPath(forme) { drawLayer(copie) }
        else drawIntoCanvas { toile ->
            toile.saveLayer(Rect(Offset.Zero, size), Paint())
            clipPath(forme) { drawLayer(copie) }
            drawRect(voile, blendMode = BlendMode.DstIn)
            toile.restore()
        }
    }
}

/** « filter » et « mix-blend-mode » d'une boîte entière. */
@Composable
private fun filtresEtFusion(s: StyleDessine, z: Double): Modifier {
    val etapes = s.filtres
    val mode = remember(s.fusion) { FiltresEtFusionDessin.modeFusion(s.fusion) }
    if (etapes.isNullOrEmpty() && mode == null) return Modifier
    val calque = rememberGraphicsLayer()
    val ombresData = remember(etapes) { etapes?.mapNotNull { it.ombre } ?: emptyList() }
    val calquesOmbres = List(ombresData.size) { rememberGraphicsLayer() }
    val matrice = remember(etapes) { etapes?.let(FiltresEtFusionDessin::matriceCouleur) }
    val rayonFlou = remember(etapes, z) { ((etapes?.mapNotNull { it.flou }?.fold(0.0) { a, b -> kotlin.math.hypot(a, b) } ?: 0.0) * z).toFloat() }
    val marge = remember(etapes, z) { ((etapes?.maxOfOrNull { max(it.flou ?: 0.0, (it.ombre?.f ?: 0.0) + abs(it.ombre?.x ?: 0.0) + abs(it.ombre?.y ?: 0.0)) } ?: 0.0) * z * 3.0 + 4.0).toFloat() }
    return Modifier.drawWithContent {
        calque.colorFilter = matrice
        calque.renderEffect = if (rayonFlou > 0f && Build.VERSION.SDK_INT >= 31) BlurEffect(rayonFlou, rayonFlou, TileMode.Decal) else null
        calque.record { this@drawWithContent.drawContent() }
        fun peindreCouches() {
            for (i in ombresData.indices) {
                val ds = ombresData[i]
                val co = calquesOmbres[i]
                co.colorFilter = ColorFilter.tint(ds.c, BlendMode.SrcIn)
                val fo = (ds.f * z / 2.0).toFloat()
                co.renderEffect = if (fo > 0f && Build.VERSION.SDK_INT >= 31) BlurEffect(fo, fo, TileMode.Decal) else null
                co.record { drawLayer(calque) }
                translate((ds.x * z).toFloat(), (ds.y * z).toFloat()) { drawLayer(co) }
            }
            drawLayer(calque)
        }
        if (mode == null) peindreCouches()
        else drawIntoCanvas { toile ->
            toile.saveLayer(Rect(-marge, -marge, size.width + marge, size.height + marge), Paint().apply { blendMode = mode })
            peindreCouches()
            toile.restore()
        }
    }
}

@Composable
private fun peinture(s: StyleDessine): Modifier {
    if (!s.seVoit) return Modifier
    val x = LocalContexteDessin.current
    val photos = photosDe(s)
    return Modifier.drawBehind { with(PeintreDessin) { peindre(s, Rect(Offset.Zero, size), x, photos) } }
}

/** Ce qui montre, cache, tourne ou coupe un élément, autour de son dessin. */
@Composable
private fun allure(s: StyleDessine, opacite: Float = 1f, coupeAussi: Boolean = false): Modifier {
    val x = LocalContexteDessin.current
    val visible = (if (s.cache) 0f else (s.opacite ?: 1.0).toFloat()) * opacite
    val derriere = LocalDerriere.current
    val dansLaPage = derriere != null && !LocalAuDessusDeLaPage.current && !s.fx
    val plan = s.plan ?: 0.0
    if (dansLaPage && plan > 0) DisposableEffect(derriere, plan) { derriere!!.plans += plan; onDispose { derriere.plans -= plan } }
    // Un ornement en « z-index: -1 » est derrière le texte de sa boîte ; un verre sous un voisin l'est aussi. Ils gardent leur place, sans le flou.
    val leve = dansLaPage && (s.flou != null || !s.filtresArriere.isNullOrEmpty()) && plan >= 0 && derriere!!.plans.none { it > plan }
    var m: Modifier = if (leve) Modifier.verreDeLaPage(derriere!!) else Modifier
    m = m.then(filtresEtFusion(s, x.z))
    if (visible < 1f || s.rotation != 0.0 || s.echelle != null) m = m.graphicsLayer {
        alpha = visible
        rotationZ = s.rotation.toFloat()
        s.echelle?.let { scaleX = it[0].toFloat(); scaleY = it[1].toFloat() }
        s.pointFixe?.let { transformOrigin = androidx.compose.ui.graphics.TransformOrigin((it[0] / 100).toFloat(), (it[1] / 100).toFloat()) }
    }
    // Une couche de Compose déplace, tourne et change la taille, sans incliner : la matrice s'applique à la toile, au plus près de l'élément.
    s.matrice?.let { a ->
        m = m.drawWithContent {
            val x0 = size.width * ((s.pointFixe?.get(0) ?: 50.0) / 100).toFloat(); val y0 = size.height * ((s.pointFixe?.get(1) ?: 50.0) / 100).toFloat()
            val f = androidx.compose.ui.graphics.Matrix()
            f[0, 0] = a[0].toFloat(); f[0, 1] = a[1].toFloat(); f[1, 0] = a[2].toFloat(); f[1, 1] = a[3].toFloat()
            f[3, 0] = x0 - a[0].toFloat() * x0 - a[2].toFloat() * y0; f[3, 1] = y0 - a[1].toFloat() * x0 - a[3].toFloat() * y0
            drawContext.canvas.save(); drawContext.canvas.concat(f); drawContent(); drawContext.canvas.restore()
        }
    }
    val vers = s.auDefilement
    val etat = LocalDefilementDessin.current
    // L'échelle, la place et l'opacité suivent le doigt sans refaire la mise en page.
    if (vers != null && etat != null && vers.peint) m = m.graphicsLayer {
        val part = vers.part(etat.value, x.z).toFloat()
        fun entre(p: DoubleArray) = (p[0] + (p[1] - p[0]) * part).toFloat()
        vers.echelle?.let { scaleX = entre(it); scaleY = scaleX }
        vers.opacite?.let { alpha = entre(it) }
        vers.descente?.let { d -> val haute = size.height.toDouble(); translationY = entre(doubleArrayOf(d[0].en(haute, x) ?: 0.0, d[1].en(haute, x) ?: 0.0)) }
        transformOrigin = androidx.compose.ui.graphics.TransformOrigin((vers.ox / 100).toFloat(), (vers.oy / 100).toFloat())
    }
    vers?.fond?.let { f ->
        m = m.drawBehind {
            val c = androidx.compose.ui.graphics.lerp(f[0], f[1], vers.part(etat?.value ?: 0, x.z).toFloat())
            val r = PeintreDessin.forme(Rect(Offset.Zero, size), s.coins, x.z)
            drawPath(androidx.compose.ui.graphics.Path().apply { addRoundRect(r) }, c)
        }
    }
    if (s.cache) m = m.semantics { hideFromAccessibility() }${css?.contours ? ANNEAU_KT : ''}
    val forme = if (s.contour != null || s.retient || coupeAussi && s.coins.any { it > 0 }) FormeDessin(s, x) else null
    if (forme != null && s.contour != null) m = m.graphicsLayer { shape = forme; clip = true }
    m = m.then(decor(s, if (dansLaPage && !leve) null else derriere))
    if (forme != null && s.contour == null) m = m.graphicsLayer { shape = forme; clip = true }
    return m
}

/** Une boîte du CSS et ce qu'elle contient. */
@Composable
fun BoiteDessinee(style: StyleDessine, modifier: Modifier = Modifier, opacite: Float = 1f, coupeSonContenu: Boolean = false, depuisLeBas: Boolean = false, suiviPar: FilHumalis? = null, photo: TailleDessin? = null, menu: String? = null, contenu: @Composable () -> Unit = {}) {
    if (style.absent) return
    // « display: contents » : la boîte s'efface, ses enfants se rangent dans celle d'au-dessus.
    if (style.d == "contents") { contenu(); return }
    val page = LocalPageDessinee.current
    if (style.fx && !style.enPlace && page != null) {
        // « position: fixed » : posé sur l'écran, devant ce qui défile et hors de ce qui coupe.
        val lue by rememberUpdatedState<@Composable () -> Unit> { BoiteNue(style, modifier, opacite, coupeSonContenu, depuisLeBas, suiviPar, photo, menu, contenu) }
        DisposableEffect(page) { val posee = PoseeDessin { lue() }; page.fixes += posee; onDispose { page.fixes -= posee } }
        return
    }
    BoiteNue(style, modifier, opacite, coupeSonContenu, depuisLeBas, suiviPar, photo, menu, contenu)
}

/** « anchor-name » : où se trouvent, dans l'écran, les éléments contre lesquels une fenêtre se pose. */
private object AncresDuCss { val places = mutableStateMapOf<String, Pair<Any, Rect>>() }

/** Où en est chaque menu qui défile : le même composant, sur une autre page, s'ouvre à cette place. */
private object PlacesDesMenus { val places = HashMap<String, Int>() }

/** Le défilement le plus proche : la page, ou la zone autour. */
private val LocalDefilementDessin = compositionLocalOf<ScrollState?> { null }

// ─── « scroll-snap-align » : une rangée qui défile s'ouvre sur l'élément accroché ───

/** La place d'un élément dans le contenu de sa rangée, sa largeur, et par où il s'accroche : « s », « c » ou « e ». */
internal data class PlaceAccrochee(val x: Double, val l: Double, val par: String)
/** Où la rangée se met pour montrer l'élément accroché ; de plusieurs, le plus proche de la place actuelle. */
internal fun placeAccrochee(elements: Collection<PlaceAccrochee>, vue: Double, tout: Double, ici: Double): Double? = elements.map { e ->
    (when (e.par) { "c" -> e.x + e.l / 2 - vue / 2; "e" -> e.x + e.l - vue; else -> e.x }).coerceIn(0.0, max(0.0, tout - vue))
}.minByOrNull { abs(it - ici) }

private class RangeeAccrochee {
    var contenu: LayoutCoordinates? = null
    val places = mutableStateMapOf<Any, PlaceAccrochee>()
    private var ouverte = false
    /** Avant le premier dessin, avec les places que la rangée vient de calculer : elle ne se montre jamais au début pour sauter ensuite. */
    fun ouvrir(etat: ScrollState, elements: List<PlaceAccrochee>) {
        if (ouverte || elements.isEmpty() || etat.viewportSize <= 0 || etat.maxValue == Int.MAX_VALUE) return
        ouverte = true
        val ou = placeAccrochee(elements, etat.viewportSize.toDouble(), (etat.maxValue + etat.viewportSize).toDouble(), etat.value.toDouble())?.toInt() ?: return
        etat.dispatchRawDelta((ou - etat.value).toFloat())
    }
    fun poser(cle: Any, element: LayoutCoordinates, par: String) {
        val dans = contenu?.takeIf { it.isAttached && element.isAttached } ?: return
        val lue = PlaceAccrochee(dans.localPositionOf(element, Offset.Zero).x.toDouble(), element.size.width.toDouble(), par)
        if (places[cle] != lue) places[cle] = lue
    }
}
private val LocalRangeeAccrochee = compositionLocalOf<RangeeAccrochee?> { null }

/** À l'ouverture, puis quand un autre élément est accroché ; entre les deux, la personne défile librement. */
@Composable
private fun SuivreLAccroche(rangee: RangeeAccrochee, etat: ScrollState) = LaunchedEffect(rangee, etat) {
    var choisis: Set<Any>? = null
    var touche = false
    launch { etat.interactionSource.interactions.collect { if (it is DragInteraction.Start) touche = true } }
    snapshotFlow { Triple(rangee.places.toMap(), etat.viewportSize, etat.maxValue) }.collectLatest { (places, vue, fin) ->
        if (places.isEmpty() || vue <= 0 || fin == Int.MAX_VALUE) return@collectLatest
        val autre = choisis != null && places.keys != choisis
        if (touche && !autre) return@collectLatest
        val ou = placeAccrochee(places.values, vue.toDouble(), (fin + vue).toDouble(), etat.value.toDouble())?.toInt() ?: return@collectLatest
        choisis = places.keys.toSet()
        touche = false
        if (autre) etat.animateScrollTo(ou) else etat.scrollTo(ou)
    }
}

/** « animation » : l'élément à cette image. Jouée une fois : revenir sur la page ne la rejoue pas ; sans animations dans le système, il est arrivé. */
@Composable
private fun enAnimation(cible: StyleDessine): StyleDessine {
    val a = cible.animation ?: return cible
    val cle = remember(cible) { cible.j.optString("ka").hashCode() }
    var jouee by rememberSaveable { mutableIntStateOf(0) }
    var temps by remember(cle) { mutableDoubleStateOf(if (jouee == cle && a.fois > 0) Double.MAX_VALUE / 4 else 0.0) }
    LaunchedEffect(cle) {
        if (a.finie(temps)) return@LaunchedEffect
        if (coroutineContext[MotionDurationScale]?.scaleFactor == 0f) { temps = Double.MAX_VALUE / 4; return@LaunchedEffect }
        val debut = withFrameNanos { it }
        while (!a.finie(temps)) temps = withFrameNanos { (it - debut) / 1e9 }
        jouee = cle
    }
    return if (temps > 1e9 && a.fois <= 0) cible else a.a(temps, cible)
}

/** Le sens du défilement de la page affichée. Il ne change qu'avec le sens : rien ne se refait à chaque image. */
object DefilementHumalis {
    internal var sens by mutableIntStateOf(0)
    val descend: Boolean get() = sens == 1
    val remonte: Boolean get() = sens == 2
}

/** La page dit dans quel sens elle vient de défiler, quand elle est affichée. */
@Composable
private fun SuivreLeSens(etat: ScrollState) {
    val z = LocalDensity.current.density.toDouble()
    LaunchedEffect(etat, z) {
        val suivi = SensDuDefilement()
        snapshotFlow { etat.value to etat.maxValue }.collect { (y, fin) -> DefilementHumalis.sens = suivi.lire(y / z, if (fin == Int.MAX_VALUE) 0.0 else fin / z) }
    }
}

/** Un changement de style dû au sens du défilement suit la « transition » de l'élément ; sans elle, il est immédiat. */
@Composable
private fun auSensDuDefilement(cible: StyleDessine): StyleDessine {
    val t = cible.transition ?: return cible
    val passage = remember { PassageDessin(cible, DefilementHumalis.sens) }
    val sens = DefilementHumalis.sens
    if (cible !== passage.vers) {
        if (sens != passage.sens) { passage.de = passage.ici(); passage.pret = false; passage.tour++ } else passage.de = cible
        passage.vers = cible
    }
    passage.sens = sens
    // La durée suit le réglage du système : sans animations, le changement est immédiat.
    LaunchedEffect(passage.tour) {
        if (passage.tour == 0) return@LaunchedEffect
        passage.part.snapTo(0f)
        passage.pret = true
        passage.part.animateTo(1f, tween((t.duree * 1000).roundToInt(), (t.attente * 1000).roundToInt(), CubicBezierEasing(t.courbe[0], t.courbe[1], t.courbe[2], t.courbe[3])))
    }
    return passage.ici()
}

${css?.passages.size ? PASSAGE_KT : ''}${css?.radios ? RADIOS_KT : ''}private class PassageDessin(var vers: StyleDessine, var sens: Int) {
    var de = vers
    var tour by mutableIntStateOf(0)
    /** L'arrivée est notée, mais le trajet n'est pas encore parti : l'élément reste où il était. */
    var pret by mutableStateOf(true)
    val part = Animatable(1f)
    fun ici(): StyleDessine = when { de === vers -> vers; !pret -> de; part.value >= 1f -> vers; else -> StyleDessine(entreStyles(de.j, vers.j, part.value.toDouble())) }
}

/** « animation-timeline: scroll() » : la taille de l'élément à cet endroit de la page ; refaite seulement quand elle change d'un point. */
@Composable
private fun auDefilement(style: StyleDessine): StyleDessine {
    val vers = style.auDefilement ?: return style
    val etat = LocalDefilementDessin.current ?: return style
    if (vers.la == null && vers.ha == null) return style
    val z = LocalContexteDessin.current.z
    val centieme by remember(style, etat, z) { derivedStateOf { (vers.part(etat.value, z) * 100).roundToInt() } }
    if (centieme == 0) return style
    return remember(style, centieme) {
        fun cote(depart: MesureDessin?, fin: Double?): Any? = if (fin == null || depart?.c != null || depart == null) null else org.json.JSONObject().put("p", depart.p + (fin - depart.p) * centieme / 100)
        val la = cote(style.la, vers.la)
        val ha = cote(style.ha, vers.ha)
        style.avec(*listOfNotNull(la?.let { "la" to it }, ha?.let { "ha" to it }).toTypedArray())
    }
}

/** Le trajet d'une ligne qui glisse : sa boîte entière le suit, fond compris, sans se remettre en page. */
private val LocalTrajetDessin = compositionLocalOf<State<Float>?> { null }
private val ligneGlissee = StyleDessine.lire("{\"d\":\"block\",\"as\":\"x\"}")
private val actionsGlissees = StyleDessine.lire("{\"d\":\"flex\",\"jc\":\"e\",\"ab\":true,\"oh\":true,\"z\":-1,\"to\":{\"p\":0},\"ri\":{\"p\":0},\"bo\":{\"p\":0},\"le\":{\"p\":0}}")
private fun enJson(c: Color) = org.json.JSONArray(listOf(c.red.toDouble(), c.green.toDouble(), c.blue.toDouble(), c.alpha.toDouble()))
private fun fondUni(c: Color) = org.json.JSONArray().put(org.json.JSONObject().put("c", enJson(c)))
private val actionGlissee = StyleDessine.lire("{\"d\":\"flex\",\"ai\":\"c\",\"jc\":\"c\",\"pa\":[0,22,0,22],\"c\":[1,1,1,1],\"t\":15,\"g\":600,\"li\":1.3,\"nw\":true}")
private val iconeGlissee = StyleDessine.lire("{\"d\":\"block\",\"la\":{\"p\":22},\"ha\":{\"p\":22},\"c\":[1,1,1,1]}")

/**
 * « action en glissant » dans une page dessinée : la ligne suit le doigt, son action apparaît dessous (vers la gauche, et « vers la
 * droite »). Passé le tiers de la largeur, l'appareil vibre et relâcher la joue ; relâcher avant remet la ligne en place. Plusieurs
 * actions du même côté restent ouvertes, au choix. TalkBack les propose. À gauche, le rouge du thème ; à droite, l'« accent-color » de
 * la ligne, sinon la couleur « marque ».
 */
@Composable
fun GlisserDessine(ligne: StyleDessine, gauche: List<ActionHumalis>, droite: List<ActionHumalis> = emptyList(), rouge: Pair<CouleurHumalis, CouleurHumalis>? = null, marque: Pair<CouleurHumalis, CouleurHumalis>? = null, contenu: @Composable () -> Unit) {
    var largeurGauche by remember { mutableFloatStateOf(0f) }
    var largeurDroite by remember { mutableFloatStateOf(0f) }
    var toute by remember { mutableFloatStateOf(0f) }
    var decalage by remember { mutableFloatStateOf(0f) }
    var tenue by remember { mutableStateOf(false) }
    var franchi by remember { mutableStateOf(false) }
    val portee = rememberCoroutineScope()
    val vibreur = LocalHapticFeedback.current
    val aGauche by rememberUpdatedState(gauche)
    val aDroite by rememberUpdatedState(droite)
    val trajet = animateFloatAsState(decalage, if (tenue) snap() else spring(stiffness = Spring.StiffnessMediumLow), label = "glisser")
    val geste = Modifier.onSizeChanged { toute = it.width.toFloat() }.semantics { customActions = (gauche + droite).map { a -> CustomAccessibilityAction(a.titre) { a.faire(); true } } }.pointerInput(Unit) {
        // Jusqu'où la ligne va de chaque côté : au bout pour une action, à la largeur de plusieurs.
        fun bout(siennes: List<ActionHumalis>, large: Float) = when (siennes.size) { 0 -> 0f; 1 -> toute; else -> large }
        detectHorizontalDragGestures(
            onDragStart = { tenue = true },
            onDragEnd = {
                tenue = false
                val versLaDroite = decalage > 0
                val siennes = if (versLaDroite) aDroite else aGauche
                if (siennes.size != 1) {
                    val b = bout(siennes, if (versLaDroite) largeurDroite else largeurGauche)
                    decalage = if (kotlin.math.abs(decalage) > b / 2) (if (versLaDroite) b else -b) else 0f
                } else if (!franchi) decalage = 0f
                else {
                    // Vers la gauche, la ligne s'en va ; vers la droite, elle reste et se referme. Celle que l'action n'a pas retirée revient.
                    decalage = if (versLaDroite) 0f else -toute
                    siennes[0].faire()
                    portee.launch { delay(450); franchi = false; if (!versLaDroite) decalage = 0f }
                }
            },
            onDragCancel = { tenue = false; franchi = false; decalage = 0f },
        ) { c, de ->
            c.consume()
            decalage = (decalage + de).coerceIn(-bout(aGauche, largeurGauche), bout(aDroite, largeurDroite))
            val passe = (if (decalage > 0) aDroite else aGauche).size == 1 && kotlin.math.abs(decalage) > toute / 3
            if (passe != franchi) { franchi = passe; if (passe) vibreur.performHapticFeedback(HapticFeedbackType.LongPress) }
        }
    }
    BoiteDessinee(ligneGlissee, geste) {
        val aLaGauche = rouge?.let { it.first.lue() to it.second.lue() } ?: (Color(0xFFD1292E) to Color.White)
        // Sur une couleur claire, l'icône est noire.
        val aLaDroite = ligne.accent?.let { it to if (it.luminance() > 0.35f) Color.Black else Color.White } ?: marque?.let { it.first.lue() to it.second.lue() } ?: (Color(0xFF0A6BE6) to Color.White)
        DessousDessine(ligne, gauche, false, aLaGauche, decalage < 0f || trajet.value < 0f, franchi, { decalage = 0f }) { largeurGauche = it }
        DessousDessine(ligne, droite, true, aLaDroite, decalage > 0f || trajet.value > 0f, franchi, { decalage = 0f }) { largeurDroite = it }
        CompositionLocalProvider(LocalTrajetDessin provides trajet) { contenu() }
    }
}

/** Les actions d'un côté, sous la ligne et dans ses coins. Au repos, rien ne se voit et rien ne se touche. */
@Composable
private fun DessousDessine(ligne: StyleDessine, actions: List<ActionHumalis>, aDroite: Boolean, teinte: Pair<Color, Color>, vu: Boolean, franchi: Boolean, fermer: () -> Unit, large: (Float) -> Unit) {
    if (actions.isEmpty()) return
    val couleur = remember(teinte) { fondUni(teinte.first) }
    val ecrite = remember(teinte) { actionGlissee.avec("c" to enJson(teinte.second)) }
    if (actions.size == 1) {
        if (!vu) return
        BoiteDessinee(remember(ligne, couleur) { actionsGlissees.avec("ar" to ligne.j.opt("ar"), "fo" to couleur, "jc" to if (aDroite) "s" else "e") }, Modifier.clearAndSetSemantics { }) {
            BoiteDessinee(actionGlissee) {
                val a = actions[0]
                if (a.icone != null) IconeDessinee(remember(teinte) { iconeGlissee.avec("c" to enJson(teinte.second)) }, "", a.icone, modifier = Modifier.graphicsLayer { val k = if (franchi) 1.2f else 1f; scaleX = k; scaleY = k }) else TexteDessine(ecrite, a.titre)
            }
        }
        return
    }
    // Mesurées dès le départ : la ligne s'arrête à leur largeur.
    BoiteDessinee(remember(ligne) { actionsGlissees.avec("ar" to ligne.j.opt("ar"), (if (aDroite) "ri" else "le") to null) }, Modifier.onSizeChanged { large(it.width.toFloat()) }.alpha(if (vu) 1f else 0f).clearAndSetSemantics { }) {
        for (a in actions) BoutonDessine(remember(ecrite) { ecrite.avec("fo" to couleur) }, if (vu) ({ fermer(); a.faire() }) else null) { TexteDessine(ecrite, a.titre) }
    }
}

/** Ce qui reste d'un défilement de haut en bas, une fois la zone au bout : elle le garde, et ce qui l'entoure ne bouge pas. */
private object GesteRetenu : NestedScrollConnection {
    override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset = Offset(0f, available.y)
    override suspend fun onPostFling(consumed: Velocity, available: Velocity): Velocity = Velocity(0f, available.y)
}

@Composable
private fun BoiteNue(ecrit: StyleDessine, modifier: Modifier, opacite: Float, coupeSonContenu: Boolean, depuisLeBas: Boolean, suiviPar: FilHumalis?, photo: TailleDessin?, menu: String?, contenu: @Composable () -> Unit) {
    val x = LocalContexteDessin.current
    val style = auDefilement(auSensDuDefilement(enAnimation(ecrit)))
    val noeud = remember { NoeudBoite() }
    noeud.allure = style
    noeud.contexte = x
    noeud.photo = photo
    val trajet = LocalTrajetDessin.current
    val deplacement = LocalDeplacementHumalis.current
    val autour = LocalRangeeAccrochee.current
    val par = style.accrochePar
    if (autour != null && par != null) DisposableEffect(autour, par) { onDispose { autour.places.remove(noeud) } }
    var m = (if (autour != null && par != null) Modifier.onGloballyPositioned { autour.poser(noeud, it, par) } else Modifier).then(LienDessin(noeud)).then(deplacement ?: Modifier).then(if (trajet != null) Modifier.graphicsLayer { translationX = trajet.value } else Modifier).then(allure(style, opacite, coupeSonContenu)).then(modifier)
    val nom = style.nomDAncre
    if (nom != null) {
        DisposableEffect(nom) { onDispose { if (AncresDuCss.places[nom]?.first === noeud) AncresDuCss.places.remove(nom) } }
        m = Modifier.onGloballyPositioned { val p = it.positionInWindow(); val ici = Rect(p, Size(it.size.width.toFloat(), it.size.height.toFloat())); if (AncresDuCss.places[nom]?.second != ici) AncresDuCss.places[nom] = noeud to ici }.then(m)
    }
    if (style.retientLeGeste) m = m.nestedScroll(GesteRetenu).then(if (style.defile) Modifier else Modifier.scrollable(rememberScrollableState { it }, Orientation.Vertical))
    val rangee = if (style.defileCote && style.accroche) remember { RangeeAccrochee() } else null
    if (style.defile || style.defileCote) {
        val etat = if (menu != null) remember(menu) { ScrollState(PlacesDesMenus.places[menu] ?: 0) } else rememberScrollState(if (depuisLeBas) Int.MAX_VALUE else 0)
        // Seul un geste déplace la place gardée : un menu encore vide, plus court que sa place, ne l'efface pas.
        if (menu != null) LaunchedEffect(etat) {
            var touche = false
            snapshotFlow { Triple(etat.value, etat.isScrollInProgress, etat.maxValue) }.collect { (y, geste, fin) ->
                val gardee = PlacesDesMenus.places[menu]
                if (geste) { touche = true; PlacesDesMenus.places[menu] = y }
                // Son contenu vient d'arriver : il reprend sa place.
                else if (!touche && gardee != null && fin != Int.MAX_VALUE && y < min(gardee, fin)) etat.scrollTo(min(gardee, fin))
            }
        }
        noeud.defilement = etat
        if (rangee != null) m = m.layout { rang, c ->
            val mesure = rang.measure(c)
            layout(mesure.width, mesure.height) { Snapshot.withoutReadObservation { rangee.ouvrir(etat, noeud.accroches) }; mesure.place(0, 0) }
        }
        if (!style.sansBarre) m = m.barreQuiDefile(etat, x.z, style, style.defileCote)
        m = if (style.defileCote) m.horizontalScroll(etat) else m.verticalScroll(etat)
        if (rangee != null) { m = m.onPlaced { rangee.contenu = it }; SuivreLAccroche(rangee, etat) }
        if (depuisLeBas) LaunchedEffect(etat, suiviPar) { suivreLaFin(etat, suiviPar) }
        if (suiviPar != null) DisposableEffect(suiviPar) { onDispose { suiviPar.remonte = false } }
    } else noeud.defilement = null
    suivre(noeud, style, x, photo?.l, photo?.h)
    val curseur = style.curseur
    if (curseur != null) m = Modifier.pointerHoverIcon(curseurDessin(curseur)).then(m)
    val zones = if (style.positionne) remember { ZonesDessin(noeud) } else null
    ${css?.ornementsControles ? `val ornementsDuControle = remember(style) { style.j.optJSONArray("ornementsDuControle")?.let { l -> List(2) { StyleDessine(l.getJSONObject(it)) } } }
    val orne: @Composable () -> Unit = if (ornementsDuControle == null) contenu else { {
        OrnementDessine(ornementsDuControle[0])
        contenu()
        OrnementDessine(ornementsDuControle[1])
    } }
    ` : ''}val dedans: @Composable () -> Unit = if (zones == null) ${css?.ornementsControles ? 'orne' : 'contenu'} else { { CompositionLocalProvider(LocalZonesDessin provides zones, content = ${css?.ornementsControles ? 'orne' : 'contenu'}); ZonesTouchees(zones) } }
    if (noeud.defilement != null) CompositionLocalProvider(LocalTrajetDessin provides null, LocalDeplacementHumalis provides null, LocalNoeudDessin provides noeud, LocalDefilementDessin provides noeud.defilement, LocalRangeeAccrochee provides rangee) { Layout(dedans, m, noeud) }
    else CompositionLocalProvider(LocalTrajetDessin provides null, LocalDeplacementHumalis provides null, LocalNoeudDessin provides noeud) { Layout(dedans, m, noeud) }
}

/** « cursor » : le curseur d'une souris branchée (Chromebook, tablette). */
private fun curseurDessin(nom: String): PointerIcon = when (nom) {
    "pointer" -> PointerIcon.Hand
    "text" -> PointerIcon.Text
    "crosshair" -> PointerIcon.Crosshair
    else -> PointerIcon(when (nom) {
        "not-allowed", "no-drop" -> android.view.PointerIcon.TYPE_NO_DROP
        "grab" -> android.view.PointerIcon.TYPE_GRAB
        "grabbing" -> android.view.PointerIcon.TYPE_GRABBING
        "move", "all-scroll" -> android.view.PointerIcon.TYPE_ALL_SCROLL
        "ew-resize", "col-resize", "e-resize", "w-resize" -> android.view.PointerIcon.TYPE_HORIZONTAL_DOUBLE_ARROW
        "ns-resize", "row-resize", "n-resize", "s-resize" -> android.view.PointerIcon.TYPE_VERTICAL_DOUBLE_ARROW
        "zoom-in" -> android.view.PointerIcon.TYPE_ZOOM_IN
        "zoom-out" -> android.view.PointerIcon.TYPE_ZOOM_OUT
        "help" -> android.view.PointerIcon.TYPE_HELP
        "wait", "progress" -> android.view.PointerIcon.TYPE_WAIT
        else -> android.view.PointerIcon.TYPE_ARROW
    })
}

/** « ::before », « ::after » : une boîte vide, que TalkBack ne lit pas. */
@Composable
fun OrnementDessine(style: StyleDessine) {
    val toucher = LocalToucherDessin.current
    val m = Modifier.clearAndSetSemantics { }
    val carte = LocalZonesDessin.current
    // « .carte button::after { position:absolute; inset:0 } » : rien à voir, mais toute la carte se touche, pas seulement le mot.
    if (style.ab && !style.fx && toucher?.faire != null && carte != null && carte.noeud !== LocalNoeudDessin.current && !style.seVoit && !style.traverse && style.d != "none") {
        val zone = remember { ZoneDessin() }
        SideEffect { zone.style = style; zone.toucher = toucher }
        DisposableEffect(carte) { carte.zones.add(zone); onDispose { carte.zones.remove(zone) } }
        return
    }
    BoiteDessinee(style, if (toucher?.faire == null) m else m.combinedClickable(toucher.source, null, enabled = toucher.actif, onLongClick = toucher.long) { toucher.faire.invoke() }) { style.motsDOrnement?.let { TexteDessine(style, it) } }
}

// ─── Les éléments ───

/** Le soulignement (ou la barre) que le CSS règle, sous chaque ligne : couleur, genre, épaisseur, distance. */
private fun androidx.compose.ui.graphics.drawscope.DrawScope.traitDuTexte(s: StyleDessine, pose: TextLayoutResult, z: Double) {
    val epais = ((s.traitEpais ?: max(1.0, s.taille / 16)) * z).toFloat()
    val teinte = s.traitTeinte ?: s.encre
    for (i in 0 until pose.lineCount) {
        val (de, a) = pose.getLineLeft(i) to pose.getLineRight(i)
        if (a <= de) continue
        val y = if (s.trait == "b") pose.getLineBaseline(i) - (s.taille * z * 0.3).toFloat() else pose.getLineBaseline(i) + ((s.traitDessous ?: s.taille * 0.12) * z).toFloat() + epais / 2
        fun ligne(ou: Float, effet: androidx.compose.ui.graphics.PathEffect? = null, bout: StrokeCap = StrokeCap.Butt) = drawLine(teinte, Offset(de, ou), Offset(a, ou), epais, bout, effet)
        when (s.traitGenre) {
            "d" -> ligne(y, androidx.compose.ui.graphics.PathEffect.dashPathEffect(floatArrayOf(epais * 3, epais * 2)))
            "p" -> ligne(y, androidx.compose.ui.graphics.PathEffect.dashPathEffect(floatArrayOf(0.01f, epais * 2)), StrokeCap.Round)
            "l" -> { ligne(y); ligne(y + epais * 2) }
            "w" -> {
                val pas = epais * 4
                val onde = Path().apply { moveTo(de, y); var x = de; var haut = true; while (x < a) { quadraticTo(x + pas / 2, y + (if (haut) -pas else pas) * 0.75f, x + pas, y); x += pas; haut = !haut } }
                clipRect(de, y - pas, a, y + pas) { drawPath(onde, teinte, style = androidx.compose.ui.graphics.drawscope.Stroke(epais)) }
            }
            else -> ligne(y)
        }
    }
}

/** « accent » et « code » : les mots entourés de leurs signes (U+E010, U+E011, U+E012) prennent le style de leur <span> ou de leur <code>. */
private fun motsMarques(texte: String, accent: StyleDessine?, code: StyleDessine?, lettres: Double): AnnotatedString {
    val sortie = AnnotatedString.Builder()
    var ouvert = false
    fun fermer() { if (ouvert) sortie.pop(); ouvert = false }
    fun ouvrir(s: StyleDessine?) { fermer(); if (s != null) { sortie.pushStyle(s.ecriture(lettres).toSpanStyle().copy(background = s.fonds.firstNotNullOfOrNull { it.c } ?: Color.Unspecified)); ouvert = true } }
    for (c in texte) when (c) { '\uE010' -> ouvrir(accent); '\uE011' -> ouvrir(code); '\uE012' -> fermer(); else -> sortie.append(c) }
    fermer()
    return sortie.toAnnotatedString()
}

/** Un texte, dans la police, la couleur et la hauteur de ligne du CSS. */
@Composable
fun TexteDessine(style: StyleDessine, texte: String, modifier: Modifier = Modifier, accent: StyleDessine? = null, code: StyleDessine? = null) {
    val s = if (style.animation != null) enAnimation(style) else style
    val noeud = remember { NoeudTexte() }
    val x = LocalContexteDessin.current
    val lettres = x.z * LocalDensity.current.fontScale
    val ecrit = remember(texte, s.casse, accent, code, lettres) { if (accent == null && code == null) AnnotatedString(s.selonLaCasse(texte)) else motsMarques(s.selonLaCasse(texte), accent, code, lettres) }
    val photos = if (s.decoupeTexte) photosDe(s) else emptyMap()
    noeud.allure = s
    noeud.texte = ecrit
    noeud.echelle = x.z * LocalDensity.current.fontScale
    noeud.mesureur = LocalEcritures.current ?: androidx.compose.ui.text.rememberTextMeasurer(0)
    suivre(noeud, s, ecrit, noeud.echelle)
    // Le dégradé d'un texte découpé couvre toute sa boîte, pas ses lettres seules.
    var boite by remember { mutableStateOf<Rect?>(null) }
    val suiviDeLaBoite = if (s.decoupeTexte) Modifier.onGloballyPositioned { val p = it.positionInParent(); boite = it.parentLayoutCoordinates?.size?.let { t -> Rect(-p.x, -p.y, t.width - p.x, t.height - p.y) } } else Modifier
    Layout({}, Modifier.then(LienDessin(noeud)).then(suiviDeLaBoite).then(modifier).then(if (s.copiable) Modifier.copiableDessin(noeud) else Modifier).semantics { text = if (accent == null && code == null) AnnotatedString(texte) else AnnotatedString(ecrit.text) }.drawBehind {
        val pose = noeud.pose ?: return@drawBehind
        if (s.decoupeTexte) with(DegradesEtendusDessin) { peindreTexteDecoupe(s, pose, x, photos, boite ?: Rect(Offset.Zero, size)) }
        else if (s.debout) withTransform({ translate(size.width, 0f); rotate(90f, Offset.Zero) }) { drawText(pose) }
        else drawText(pose)
        if (s.traitRegle) traitDuTexte(s, pose, x.z)
    }, noeud)
}

/** « user-select: text » : un appui long prend le mot, le doigt (ou la souris) agrandit la sélection, et le menu d'Android propose de la copier. */
@Composable
private fun Modifier.copiableDessin(noeud: NoeudTexte): Modifier {
    var choix by remember { mutableStateOf<androidx.compose.ui.text.TextRange?>(null) }
    var ici by remember { mutableStateOf<LayoutCoordinates?>(null) }
    val barre = androidx.compose.ui.platform.LocalTextToolbar.current
    val presse = androidx.compose.ui.platform.LocalClipboardManager.current
    val teinte = androidx.compose.foundation.text.selection.LocalTextSelectionColors.current.backgroundColor
    fun lettre(t: TextLayoutResult, p: Offset) = t.getOffsetForPosition(p)
    fun fermer() { choix = null; barre.hide() }
    fun proposer() {
        val t = noeud.pose ?: return
        val c = choix?.takeIf { !it.collapsed } ?: return fermer()
        val cadre = t.getPathForRange(c.min, c.max).getBounds().translate(ici?.takeIf { it.isAttached }?.positionInWindow() ?: Offset.Zero)
        barre.showMenu(cadre, onCopyRequested = { presse.setText(t.layoutInput.text.subSequence(c.min, c.max)); fermer() }, onSelectAllRequested = { choix = androidx.compose.ui.text.TextRange(0, t.layoutInput.text.length); proposer() })
    }
    androidx.compose.runtime.DisposableEffect(noeud.texte) { onDispose { if (choix != null) fermer() } }
    return onGloballyPositioned { ici = it }
        .drawBehind { val c = choix; val t = noeud.pose; if (c != null && t != null && c.max <= t.layoutInput.text.length) drawPath(t.getPathForRange(c.min, c.max), teinte) }
        .semantics { onLongClick("Copier") { noeud.pose?.let { presse.setText(it.layoutInput.text) }; true } }
        .pointerInput(noeud) {
            var depart = 0
            detectDragGesturesAfterLongPress(
                onDragStart = { p -> noeud.pose?.let { val mot = it.getWordBoundary(lettre(it, p)); depart = mot.start; choix = mot } },
                onDragEnd = { proposer() }, onDragCancel = { proposer() },
            ) { touche, _ -> touche.consume(); noeud.pose?.let { choix = androidx.compose.ui.text.TextRange(depart, lettre(it, touche.position)) } }
        }
        .pointerInput(noeud) {
            // Un toucher ailleurs dans le texte retire la sélection.
            awaitEachGesture {
                val bas = awaitPointerEvent().changes.first()
                if (bas.pressed && !bas.previousPressed && choix != null) fermer()
            }
        }
}

val NiveauTitreHumalis = androidx.compose.ui.semantics.SemanticsPropertyKey<Int>("HumalisHeadingLevel")
var androidx.compose.ui.semantics.SemanticsPropertyReceiver.niveauTitreHumalis by NiveauTitreHumalis

/** Un titre de niveau 1 à 6, pour TalkBack. */
fun Modifier.titreDessin(niveau: Int = 1): Modifier {
    val n = niveau.coerceIn(1, 6)
    return semantics(mergeDescendants = true) {
        heading()
        niveauTitreHumalis = n
        stateDescription = "Niveau" + " " + n
    }
}

/** Un repère de navigation (<nav>, <header>, <footer>, <section>) d'une page dessinée. */
fun Modifier.regionDessin(genre: String): Modifier = regionHumalis(genre)

/** Un contenu qui garde l'allure d'Android, dans la couleur, la police et la taille du CSS. */
@Composable
fun OrdinaireDessine(style: StyleDessine, modifier: Modifier = Modifier, contenu: @Composable () -> Unit) = BoiteDessinee(style, modifier) { RicheDessine(style, contenu) }

@Composable
fun RicheDessine(style: StyleDessine, contenu: @Composable () -> Unit) = NatifDessine(NoeudNatif.Nature.MOT, null, Double.POSITIVE_INFINITY) {
    val e = style.ecriture(LocalContexteDessin.current.z)
    val d = LocalDensity.current
    val lue = with(d) { e.copy(fontSize = (e.fontSize.value / density).sp(), letterSpacing = if (e.letterSpacing.isSp) (e.letterSpacing.value / density).sp() else e.letterSpacing, lineHeight = if (e.lineHeight.isSp) (e.lineHeight.value / density).sp() else e.lineHeight) }
    CompositionLocalProvider(LocalContentColor provides style.encre, LocalTextStyle provides lue, LocalNoeudDessin provides null) { contenu() }
}
private fun Float.sp() = androidx.compose.ui.unit.TextUnit(this, androidx.compose.ui.unit.TextUnitType.Sp)

/** Un composant d'Android à la place que ce style lui donne. */
@Composable
private fun NatifDessine(nature: NoeudNatif.Nature, hauteur: Double?, plafond: Double, style: StyleDessine = if (nature == NoeudNatif.Nature.MOT) StyleDessine.ligne else StyleDessine.plein, contenu: @Composable () -> Unit) {
    val noeud = remember(nature) { NoeudNatif(nature) }
    noeud.allure = style
    noeud.hauteur = hauteur
    noeud.plafond = plafond
    suivre(noeud, hauteur, plafond)
    Layout(contenu, Modifier.then(LienDessin(noeud)), noeud)
}

/** « Réduire les animations » : un dessin animé reste au repos. */
@Composable
private fun dessinsAuRepos(): Boolean = remember { !android.animation.ValueAnimator.areAnimatorsEnabled() }
/** Le temps écoulé depuis l'apparition d'un dessin animé, en secondes ; rien pour un dessin fixe. Il s'arrête quand tout est joué. */
@Composable
private fun instantDuDessin(d: IconeDessin?): androidx.compose.runtime.State<Double?> {
    val instant = remember(d) { mutableStateOf<Double?>(null) }
    val calme = dessinsAuRepos()
    if (d?.anime == true && !calme) LaunchedEffect(d) {
        val debut = androidx.compose.runtime.withFrameNanos { it }
        do androidx.compose.runtime.withFrameNanos { instant.value = (it - debut) / 1e9 } while (!d.finie(instant.value ?: 0.0))
    }
    return instant
}

/** L'icône d'un élément : un dessin du projet, sinon celui de Humalis, à la taille et à la couleur de sa boîte. */
@Composable
fun IconeDessinee(style: StyleDessine, nom: String, dessin: ImageVector?, description: String? = null, modifier: Modifier = Modifier) {
    val sienne = IconesDessinees.table[nom]
    val m = if (description != null) Modifier.semantics { contentDescription = description; role = Role.Image } else Modifier
    val instant = instantDuDessin(sienne)
    val calme = dessinsAuRepos()
    if (sienne != null) { BoiteDessinee(style, modifier.then(m).drawBehind { sienne.peindre(this, contenuDe(style, size), style.encre, instant.value, calme) }); return }
    val peintre = rememberVectorPainter(dessin ?: return)
    BoiteDessinee(style, modifier.then(m).drawBehind { val r = contenuDe(style, size); translate(r.left, r.top) { with(peintre) { draw(r.size, colorFilter = ColorFilter.tint(style.encre)) } } })
}

/** Le dedans d'une boîte : sans ses bords ni son espace intérieur. */
private fun androidx.compose.ui.graphics.drawscope.DrawScope.contenuDe(s: StyleDessine, t: Size): Rect {
    val x = ContexteDessin(density.toDouble(), t.width.toDouble(), t.height.toDouble())
    val p = s.interieur(t.width.toDouble(), x)
    fun b(i: Int) = (p[i] + s.bords[i] * x.z).toFloat()
    return Rect(b(3), b(0), max(b(3), t.width - b(1)), max(b(0), t.height - b(2)))
}

/** Sous la souris (Chromebook, tablette avec souris), le nom d'un bouton qui ne montre que son icône, comme l'infobulle d'un navigateur. */
@Composable
private fun BulleDuNom(nom: String, source: MutableInteractionSource) {
    val survole by source.collectIsHoveredAsState()
    var montree by remember { mutableStateOf(false) }
    LaunchedEffect(survole) { if (survole) { delay(500); montree = true } else montree = false }
    if (!montree) return
    val boite = StylesDessines.systeme("question")
    val fond = boite.fonds.firstNotNullOfOrNull { it.c } ?: MaterialTheme.colorScheme.surface
    NatifDessine(NoeudNatif.Nature.LARGE, 0.0, 0.0, sousElement) {
        CompositionLocalProvider(LocalNoeudDessin provides null) {
            Popup(remember { SousLeBouton() }, properties = PopupProperties(focusable = false, clippingEnabled = true)) {
                Text(nom, Modifier.clearAndSetSemantics { }.background(fond, androidx.compose.foundation.shape.RoundedCornerShape(6.dp)).border(1.dp, boite.encre.copy(alpha = 0.2f), androidx.compose.foundation.shape.RoundedCornerShape(6.dp)).padding(horizontal = 8.dp, vertical = 4.dp), color = boite.encre, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}
/** Sous l'élément, au milieu ; au-dessus s'il n'y a pas la place. */
private class SousLeBouton : PopupPositionProvider {
    override fun calculatePosition(anchorBounds: androidx.compose.ui.unit.IntRect, windowSize: IntSize, layoutDirection: androidx.compose.ui.unit.LayoutDirection, popupContentSize: IntSize): IntOffset {
        val y = anchorBounds.bottom + 8
        return IntOffset((anchorBounds.left + (anchorBounds.width - popupContentSize.width) / 2).coerceIn(0, (windowSize.width - popupContentSize.width).coerceAtLeast(0)), if (y + popupContentSize.height <= windowSize.height) y else anchorBounds.top - popupContentSize.height - 8)
    }
}

/** La barre d'une zone qui défile : elle paraît pendant le geste, puis s'efface, comme dans Chrome sur Android. « scrollbar-width: none » la retire. */
@Composable
private fun Modifier.barreQuiDefile(etat: ScrollState, z: Double, s: StyleDessine, deCote: Boolean = false): Modifier {
    val force = remember(etat) { androidx.compose.animation.core.Animatable(0f) }
    LaunchedEffect(etat) { snapshotFlow { etat.isScrollInProgress }.collectLatest { enCours -> if (enCours) force.snapTo(1f) else if (force.value > 0f) { delay(700); force.animateTo(0f) } } }
    return drawWithContent {
        drawContent()
        val reste = etat.maxValue
        if (force.value <= 0f || reste <= 0 || reste == Int.MAX_VALUE) return@drawWithContent
        val toute = if (deCote) size.width else size.height
        val trait = ((if (s.barreFine) 2.5 else 4.0) * z).toFloat()
        val longueur = (toute * toute / (toute + reste)).coerceIn(min(toute, trait * 8), toute)
        val debut = (toute - longueur) * etat.value / reste
        val (curseur, piste) = s.barreCouleurs ?: listOf(Color.Gray.copy(alpha = 0.6f), Color.Transparent)
        if (piste.alpha > 0f) drawRect(piste.copy(alpha = piste.alpha * force.value), if (deCote) Offset(0f, size.height - trait * 2) else Offset(size.width - trait * 2, 0f), if (deCote) Size(size.width, trait * 2) else Size(trait * 2, size.height))
        drawRoundRect(curseur.copy(alpha = curseur.alpha * force.value), if (deCote) Offset(debut, size.height - trait * 1.5f) else Offset(size.width - trait * 1.5f, debut), if (deCote) Size(longueur, trait) else Size(trait, longueur), androidx.compose.ui.geometry.CornerRadius(trait / 2))
    }
}

/** Un bouton ou un lien : tout son dessin vient du CSS ; TalkBack le lit comme un bouton d'Android. */
@Composable
fun BoutonDessine(style: StyleDessine, action: (() -> Unit)?, nom: String? = null, actif: Boolean = true, enfonce: Boolean? = null, ouvrant: String? = null, appuiLong: (() -> Unit)? = null, optionsMenu: List<ActionHumalis>? = null, modifier: Modifier = Modifier, ${css?.appuis.size ? 'appuiCss: EtatDessin? = null, ' : ''}contenu: @Composable () -> Unit) {
    val source = remember { MutableInteractionSource() }
    val appuye by ${css?.appuis.size ? '(appuiCss?.source ?: source)' : 'source'}.collectIsPressedAsState()
    val ouvrirDroit = appuiLong ?: if (optionsMenu != null) action else null
    var m = modifier.clicDroitDessin(if (actif) ouvrirDroit else null).combinedClickable(${css?.appuis.size ? 'appuiCss?.source ?: ' : ''}source, null, enabled = actif, role = if (ouvrant == "onglet") Role.Tab else Role.Button, onLongClick = appuiLong) { action?.invoke() }
    // TalkBack dit « développé » ou « réduit » pour un déroulant, et propose de l'ouvrir ou de le fermer ; « sélectionné » pour un onglet.
    fun SemanticsPropertyReceiver.etat() {
        if (enfonce == null) return
        if (ouvrant != "deroulant") selected = enfonce
        else if (enfonce) collapse { action?.invoke(); true } else expand { action?.invoke(); true }
    }
    if (enfonce != null) m = m.semantics { etat() }
    if (optionsMenu != null) m = m.semantics { customActions = optionsMenu.map { a -> CustomAccessibilityAction(a.titre) { a.faire(); true } } }
    if (nom != null) m = m.clearAndSetSemantics {
        contentDescription = nom
        etat()
        if (optionsMenu != null) customActions = optionsMenu.map { a -> CustomAccessibilityAction(a.titre) { a.faire(); true } }
    }
    CompositionLocalProvider(LocalToucherDessin provides ToucherDessin(${css?.appuis.size ? 'appuiCss?.source ?: ' : ''}source, actif, appuiLong, action)) { BoiteDessinee(style, m, opacite = if (appuye${css?.appuis.size ? ' && appuiCss == null' : ''}) 0.75f else 1f, contenu = if (nom == null) contenu else { { contenu(); BulleDuNom(nom, ${css?.appuis.size ? 'appuiCss?.source ?: ' : ''}source) } }) }
}

/** Le clic droit d'une souris ou d'un pavé tactile ouvre le menu d'options. */
fun Modifier.clicDroitDessin(ouvrir: (() -> Unit)?): Modifier = if (ouvrir == null) this else pointerInput(ouvrir) {
    awaitPointerEventScope {
        while (true) {
            val e = awaitPointerEvent(PointerEventPass.Initial)
            if (e.type == PointerEventType.Press && e.buttons.isSecondaryPressed) {
                e.changes.forEach { it.consume() }
                ouvrir()
            }
        }
    }
}

/** « menu d'options » sur un bloc, un texte ou une image : toucher prolongé, clic droit et actions de TalkBack. */
fun Modifier.menuOptionsDessin(options: List<ActionHumalis>, clic: (() -> Unit)? = null, ouvrir: () -> Unit): Modifier = composed {
    val vibreur = LocalHapticFeedback.current
    val declencher = { vibreur.performHapticFeedback(HapticFeedbackType.LongPress); ouvrir() }
    val geste = if (clic != null) Modifier.combinedClickable(role = Role.Button, onLongClick = declencher, onClick = clic)
    else Modifier.pointerInput(ouvrir) { detectTapGestures(onLongPress = { declencher() }) }
    this.clicDroitDessin(ouvrir).then(geste).semantics { customActions = options.map { a -> CustomAccessibilityAction(a.titre) { a.faire(); true } } }
}

/**
 * Le toucher du bouton qui entoure : un « ::before » qui dépasse de sa boîte y répond aussi, comme dans un navigateur. Compose, lui,
 * abandonne un toucher parti hors de la boîte du bouton.
 */
private class ToucherDessin(val source: MutableInteractionSource, val actif: Boolean, val long: (() -> Unit)?, val faire: (() -> Unit)?)
private val LocalToucherDessin = compositionLocalOf<ToucherDessin?> { null }

/** Une zone qui étend le toucher d'un bouton ou d'un lien à toute la boîte positionnée qui l'entoure. */
private class ZoneDessin { var style by mutableStateOf<StyleDessine?>(null); var toucher by mutableStateOf<ToucherDessin?>(null) }
/** Les zones posées sur cette boîte. Elles sont sous son contenu : un autre bouton de la carte garde son propre toucher. */
private class ZonesDessin(val noeud: NoeudDessin) { val zones = mutableStateListOf<ZoneDessin>() }
private val LocalZonesDessin = compositionLocalOf<ZonesDessin?> { null }

@Composable
private fun ZonesTouchees(sur: ZonesDessin) {
    for (z in sur.zones) androidx.compose.runtime.key(z) {
        val style = z.style
        val t = z.toucher
        if (style != null && t?.faire != null) CompositionLocalProvider(LocalToucherDessin provides null) {
            BoiteDessinee(remember(style) { style.avec("z" to -1) }, Modifier.clearAndSetSemantics { }.combinedClickable(t.source, null, enabled = t.actif, onLongClick = t.long) { t.faire.invoke() }) {}
        }
    }
}

/** Une image, à la taille et dans le cadrage que le CSS lui donne. */
@Composable
fun ImageDessinee(style: StyleDessine, source: String, description: String?, modifier: Modifier = Modifier, contenu: @Composable () -> Unit = {}) {
    val propre = source.removePrefix("./")
    val connue = IconesDessinees.table[source] ?: DessinsSvgProjet.table[source] ?: DessinsSvgProjet.table[propre]
    val dejaBmp = imagesLues[source]
    val dejaSvg = connue ?: dessinsSvgLus[source]
    val etat = if (connue != null) EtatImageHumalis(svg = connue, fini = true) else produceState(
        EtatImageHumalis(dejaBmp, dejaSvg, fini = source.isBlank() || dejaBmp != null || dejaSvg != null),
        source, Session.personne, Session.fins,
    ) {
        value = if (source.isBlank()) EtatImageHumalis(fini = true) else {
            val (bmp, svg) = chargerImageOuSvg(source)
            EtatImageHumalis(bmp, svg, fini = true)
        }
    }.value
    val sienne = etat.svg
    val instantSvg = instantDuDessin(sienne)
    val calmeSvg = dessinsAuRepos()
    val photo = etat.photo
    val enEchec = etat.fini && sienne == null && photo == null
    val taille = sienne?.let { Size(it.largeur, it.hauteur) }
        ?: photo?.let { Size(it.width.toFloat(), it.height.toFloat()) }
        ?: if (enEchec && style.la == null && style.ha == null) Size(48f, 48f) else null
    val z = LocalContexteDessin.current.z
    val semantique = if (!description.isNullOrEmpty()) Modifier.semantics { contentDescription = description; role = Role.Image } else Modifier
    BoiteDessinee(style, modifier.then(semantique), coupeSonContenu = true, photo = TailleDessin(taille?.width?.toDouble() ?: 0.0, taille?.height?.toDouble() ?: 0.0)) {
        val noeud = remember { NoeudImage() }
        noeud.allure = StyleDessine.plein
        noeud.image = taille
        noeud.z = z
        suivre(noeud, taille, z)
        Layout({}, Modifier.then(LienDessin(noeud)).drawBehind {
            if (enEchec) {
                val teinte = style.encre.copy(alpha = (style.encre.alpha * 0.55f).coerceAtLeast(0.35f))
                if (style.fonds.isEmpty()) drawRect(teinte.copy(alpha = 0.10f))
                val cote = min(size.width, size.height).let { min(it * 0.55f, (28.0 * z).toFloat()).coerceAtMost(it * 0.8f) }
                peindreImageEnEchecHumalis(this, teinte, cote)
                return@drawBehind
            }
            if (!etat.fini && sienne == null && photo == null) {
                if (style.fonds.isEmpty()) drawRect(style.encre.copy(alpha = 0.06f))
                return@drawBehind
            }
            val t = taille ?: return@drawBehind
            val etire = style.ajustement == null || style.ajustement == "fill"
            val k = if (style.ajustement == "cover") max(size.width / t.width, size.height / t.height) else min(size.width / t.width, size.height / t.height)
            val dedans = if (etire && style.la != null && style.ha != null) size else Size(t.width * k, t.height * k)
            val r = Rect(Offset((size.width - dedans.width) * (style.visee?.first ?: 0.5f), (size.height - dedans.height) * (style.visee?.second ?: 0.5f)), dedans)
            if (sienne != null) sienne.peindre(this, r, style.encre, instantSvg.value, calmeSvg) else if (photo != null) with(PeintreDessin) { image(photo, r) }
        }, noeud)
        contenu()
    }
}

/** « quand l'utilisateur clique sur » un texte ou une image. */
fun Modifier.auClicDessin(action: () -> Unit): Modifier = clickable(role = Role.Button) { action() }

/** « progress[value="3"] » : le style de cette valeur, sinon celui de la jauge. */
fun styleParValeur(style: StyleDessine, valeur: Double, vararg cas: Pair<Double, StyleDessine>): StyleDessine = cas.firstOrNull { it.first == valeur }?.second ?: style

/** Une jauge : la part faite, dans la couleur que le CSS lui donne, sur le fond que le CSS lui donne. */
@Composable
fun JaugeDessinee(style: StyleDessine, part: Double, nom: String?, modifier: Modifier = Modifier) {
    val faite = if (part.isFinite()) part.coerceIn(0.0, 1.0).toFloat() else 0f
    val couleur = style.valeur ?: style.accent ?: Couleurs.accent.lue()
    val x = LocalContexteDessin.current
    BoiteDessinee(style, modifier.semantics(mergeDescendants = true) { progressBarRangeInfo = ProgressBarRangeInfo(faite, 0f..1f); if (nom != null) contentDescription = nom }.drawBehind {
        if (faite <= 0f) return@drawBehind
        val forme = PeintreDessin.forme(Rect(0f, 0f, size.width * faite, size.height), style.coins, x.z)
        drawPath(androidx.compose.ui.graphics.Path().apply { addRoundRect(forme) }, couleur)
    })
}

/** « chargement » : l'anneau du site, qui tourne ; immobile quand la personne a coupé les animations. */
/** « couleur marque … » du thème ; sans elle, la couleur du texte à cet endroit. */
@Composable
private fun teinteDuProjet(style: StyleDessine): Color = if (Couleurs.MARQUE_CHOISIE) Couleurs.accent.lue() else style.encre

@Composable
fun ChargementDessine(style: StyleDessine, nom: String, ecrit: Boolean = false, modifier: Modifier = Modifier) {
    val x = LocalContexteDessin.current
    val animees = remember { android.provider.Settings.Global.getFloat(Appli.contexte.contentResolver, android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f }
    val tour = if (animees) rememberInfiniteTransition().animateFloat(0f, 360f, infiniteRepeatable(tween(800, easing = LinearEasing))) else null
    val accent = teinteDuProjet(style)
    val cote = 1.25 * style.taille
    BoiteDessinee(style, modifier.semantics(mergeDescendants = true) { contentDescription = nom; liveRegion = LiveRegionMode.Polite; progressBarRangeInfo = ProgressBarRangeInfo.Indeterminate }) {
        BoiteDessinee(remember(cote) { StyleDessine.lire("{\"d\":\"block\",\"ix\":true,\"la\":{\"p\":" + cote + "},\"ha\":{\"p\":" + cote + "}}") }, Modifier.drawBehind {
            val e = (0.2 * style.taille * x.z).toFloat()
            val t = min(size.width, size.height) - e
            if (t <= 0) return@drawBehind
            drawCircle(Color(0x598A8A90), t / 2, style = Stroke(e))
            drawArc(accent, (tour?.value ?: 0f) - 135f, 90f, false, Offset((size.width - t) / 2, (size.height - t) / 2), Size(t, t), style = Stroke(e))
        })
        if (ecrit) TexteDessine(style, nom, Modifier.clearAndSetSemantics { })
    }
}

// ─── Les champs ───

/** La saisie d'un champ, nue dans la boîte que le CSS lui donne : son texte, ou l'indice en gris. */
@Composable
fun SaisieDessinee(style: StyleDessine, valeur: String, changer: (String) -> Unit, nom: String, indice: String? = null, lignes: Int = 1, actif: Boolean = true, clavier: KeyboardOptions = KeyboardOptions.Default, oeil: MutableState<Boolean>? = null, styleOeil: StyleDessine? = null, choixDateHeure: String? = null, iconeChoix: ImageVector? = null, foyer: FocusRequester = remember { FocusRequester() }, envoyer: (() -> Unit)? = null, autour: @Composable (@Composable (Modifier) -> Unit) -> Unit = { it(Modifier) }, modifier: Modifier = Modifier) {
    val x = LocalContexteDessin.current
    val d = LocalDensity.current
    val e = x.z * d.fontScale
    val ecriture = style.ecriture(e)
    val mesureur = LocalEcritures.current
    val haute = remember(style, e) { (mesureur?.measure("Ag", ecriture, density = Density(1f, 1f))?.size?.height ?: (style.taille * e * 1.2).toInt()).toDouble() }
    val dedans = style.interieur(null, x)
    val plafond = style.hM?.en(null, x)?.let { max(haute, it - dedans[0] - dedans[2] - (style.bords[0] + style.bords[2]) * x.z) } ?: Double.POSITIVE_INFINITY${css?.redimensionnable ? HAUTEUR_KT : ''}
    // Le clavier s'ouvre : la page monte un peu plus que la ligne, pour montrer aussi le bord de ce qui l'entoure.
    val demande = remember { BringIntoViewRequester() }
    var ici by remember { mutableStateOf(false) }
    var choixOuvert by remember { mutableStateOf(false) }
    val clavierHaut = WindowInsets.ime.getBottom(d)
    LaunchedEffect(ici, clavierHaut) { if (ici && clavierHaut > 0) demande.bringIntoView(Rect(0f, -(16 * x.z).toFloat(), 1f, (haute + 28 * x.z).toFloat())) }
    // Comme dans un navigateur : toucher la boîte, même hors de la ligne de texte, y met le curseur.
    val source = remember { MutableInteractionSource() }
    val boutonADroite = oeil != null || (choixDateHeure != null && iconeChoix != null)
    BoiteDessinee(style, modifier.clickable(source, null, enabled = actif) { foyer.requestFocus() }) {
        // Une ligne garde sa hauteur, au milieu d'un champ plus haut ; une zone de texte remplit la sienne.
        NatifDessine(NoeudNatif.Nature.LARGE, if (lignes > 1 && style.auContenu) null else ${css?.redimensionnable ? 'hauteurZone' : 'haute * lignes'}, plafond, if (lignes > 1) StyleDessine.plein else StyleDessine.ligne) {
            Box {
                // Le repère du curseur et le fond d'un texte choisi : la couleur du projet, jamais celle d'Android.
                val repere = teinteDuProjet(style)
                CompositionLocalProvider(LocalDensity provides Density(1f, 1f), LocalTextSelectionColors provides TextSelectionColors(repere, ${css?.selection ? 'couleurDessin(style.j.opt("choisiFond")) ?: ' : ''}repere.copy(alpha = 0.3f))) {
                    autour { collage ->${css?.selection ? SELECTION_KT : ''}
                        BasicTextField(
                            ${css?.selection ? 'lu, { nouvelle -> edition = nouvelle; if (nouvelle.text != valeur) changer(nouvelle.text) },' : 'valeur, changer,'} collage.fillMaxSize().then(if (boutonADroite) Modifier.padding(end = (28 * x.z).toFloat().dp) else Modifier).bringIntoViewRequester(demande).focusRequester(foyer).onFocusChanged { ici = it.isFocused }.then(if (envoyer == null) Modifier else Modifier.entreeEnvoie(envoyer)).semantics { contentDescription = nom },
                            enabled = actif, textStyle = ecriture, singleLine = lignes == 1, visualTransformation = ${css?.selection ? 'transformation' : 'if (oeil == null || oeil.value) VisualTransformation.None else PasswordVisualTransformation()'}, cursorBrush = SolidColor(style.curseurDeSaisie ?: style.encre),
                            keyboardOptions = if (envoyer == null) clavier else clavier.copy(imeAction = ImeAction.Done),
                            // La touche ✓ envoie le formulaire, comme « Entrée » dans un navigateur, et ferme le clavier.
                            keyboardActions = if (envoyer == null) KeyboardActions.Default else KeyboardActions(onDone = { defaultKeyboardAction(ImeAction.Done); envoyer() }),
                            decorationBox = { champ ->
                                Box(contentAlignment = if (style.ta == "c") Alignment.TopCenter else Alignment.TopStart) {
                                    if (valeur.isEmpty() && indice != null) androidx.compose.foundation.text.BasicText(indice, Modifier.clearAndSetSemantics { }, ecriture.copy(color = style.indice ?: Color(0xFF757575)), overflow = TextOverflow.Ellipsis, softWrap = lignes > 1, maxLines = if (lignes == 1) 1 else Int.MAX_VALUE)
                                    champ()
                                }
                            },
                        )
                    }
                }
                if (oeil != null) {
                    val s = styleOeil ?: style
                    val dessin = rememberVectorPainter(if (oeil.value) Icones.oeilBarre else Icones.oeil)
                    val dit = if (oeil.value) "Masquer le mot de passe" else "Afficher le mot de passe"
                    Box(Modifier.align(Alignment.CenterEnd).then(TailleOeil(x.z)).clickable(role = Role.Button) { oeil.value = !oeil.value }.semantics { contentDescription = dit }.drawBehind {
                        val cote = (18 * x.z).toFloat()
                        translate((size.width - cote) / 2, (size.height - cote) / 2) { with(dessin) { draw(Size(cote, cote), alpha = (s.opacite ?: 0.7).toFloat(), colorFilter = ColorFilter.tint(s.encre)) } }
                    })
                }
                ${css?.redimensionnable ? POIGNEE_KT + '\n                ' : ''}if (choixDateHeure != null && iconeChoix != null) {
                    val dessin = rememberVectorPainter(iconeChoix)
                    val dit = "Choisissez…" + " : " + nom
                    Box(Modifier.align(Alignment.CenterEnd).then(TailleOeil(x.z)).clickable(enabled = actif, role = Role.Button) { choixOuvert = true }.semantics { contentDescription = dit }.drawBehind {
                        val cote = (18 * x.z).toFloat()
                        translate((size.width - cote) / 2, (size.height - cote) / 2) { with(dessin) { draw(Size(cote, cote), alpha = ((style.opacite ?: 0.7) * if (actif) 1.0 else 0.4).toFloat(), colorFilter = ColorFilter.tint(style.encre)) } }
                    })
                }
            }
        }
        if (choixOuvert && actif && choixDateHeure != null) CompositionLocalProvider(LocalNoeudDessin provides null) {
            if (choixDateHeure == "date") ChoixDateHumalis(valeur, changer) { choixOuvert = false }
            else ChoixHeureHumalis(nom, valeur, changer) { choixOuvert = false }
        }
    }
}
private fun TailleOeil(z: Double): Modifier = Modifier.then(object : androidx.compose.ui.layout.LayoutModifier {
    override fun MeasureScope.measure(measurable: Measurable, constraints: Constraints): MeasureResult {
        // Plus haut que la ligne de texte : le doigt l'atteint sans que le champ grandisse.
        val large = (32 * z).roundToInt()
        val p = measurable.measure(Constraints.fixed(large, (40 * z).roundToInt()))
        return layout(large, min(p.height, constraints.maxHeight)) { p.place(0, (min(p.height, constraints.maxHeight) - p.height) / 2) }
    }
})

/** Une case dessinée par son CSS : cochée, elle prend la couleur « accent-color ». */
@Composable
fun CaseDessinee(style: StyleDessine, cochee: Boolean, modifier: Modifier = Modifier) = BoiteDessinee(style, modifier.drawBehind {
    val cote = min(size.width, size.height)
    if (cote <= 2) return@drawBehind
    val d = Offset((size.width - cote) / 2, (size.height - cote) / 2)
    val rayon = CornerRadius(cote * 0.18f, cote * 0.18f)
    val accent = style.accent ?: Color(0xFF0075FF)
    if (!cochee) {
        val t = cote / 13
        drawRoundRect(Color.White, d, Size(cote, cote), rayon)
        drawRoundRect(Color(0xFF767676), d + Offset(t / 2, t / 2), Size(cote - t, cote - t), rayon, Stroke(t))
        return@drawBehind
    }
    drawRoundRect(accent, d, Size(cote, cote), rayon)
    val encre = if (accent.luminance() > 0.5f) Color.Black else Color.White
    fun p(a: Float, b: Float) = d + Offset(a * cote, b * cote)
    drawLine(encre, p(0.22f, 0.52f), p(0.42f, 0.72f), cote / 7, StrokeCap.Round)
    drawLine(encre, p(0.42f, 0.72f), p(0.78f, 0.30f), cote / 7, StrokeCap.Round)
})

/** « avec interrupteur » : la glissière d'Android, à la place que le CSS lui donne. */
@Composable
fun InterrupteurDessine(style: StyleDessine, allume: Boolean, actif: Boolean) = OrdinaireDessine(style) { androidx.compose.material3.Switch(allume, null, enabled = actif) }

/** « appearance: auto » sur un bouton « enfonce » : la glissière d'Android ; le programme décide de l'état. */
@Composable
fun InterrupteurBoutonDessine(style: StyleDessine, mis: Boolean, nom: String, actif: Boolean, modifier: Modifier = Modifier, action: () -> Unit) = OrdinaireDessine(style, modifier) {
    val couleur = style.accent
    androidx.compose.material3.Switch(mis, { action() }, Modifier.semantics { contentDescription = nom }, enabled = actif, colors = if (couleur != null) androidx.compose.material3.SwitchDefaults.colors(checkedTrackColor = couleur, checkedThumbColor = Color.White) else androidx.compose.material3.SwitchDefaults.colors())
}

/** Le <label> d'une case : toucher son texte la coche, comme toucher la case. */
@Composable
fun EtiquetteDessinee(style: StyleDessine, cochee: Boolean, changer: (Boolean) -> Unit, interrupteur: Boolean, actif: Boolean, modifier: Modifier = Modifier, contenu: @Composable () -> Unit) =
    BoiteDessinee(style, modifier.toggleable(cochee, remember { MutableInteractionSource() }, null, enabled = actif, role = if (interrupteur) Role.Switch else Role.Checkbox, onValueChange = changer), contenu = contenu)

/** Le style de « option », puis de « option:checked », que le CSS donne à cette liste. */
private fun StyleDessine.choixDeListe(): Pair<StyleDessine?, StyleDessine?> {
    fun lu(cle: String): StyleDessine? = j.optJSONObject(cle)?.let { StyleDessine.lire(it.toString()) }
    return Pair(lu("choixListe"), lu("choixCoche"))
}

/** Une liste déroulante, nue dans la boîte que le CSS lui donne : la valeur choisie (ou l'indice), puis la flèche. */
@Composable
fun ListeDessinee(style: StyleDessine, valeur: String, choix: List<Pair<String, String>>, changer: (String) -> Unit, nom: String, indice: String, actif: Boolean = true, modifier: Modifier = Modifier) {
    var ouverte by remember { mutableStateOf(false) }
    var ici by remember { mutableStateOf(androidx.compose.ui.geometry.Rect.Zero) }
    val montre = choix.firstOrNull { it.first == valeur }?.second ?: valeur.ifEmpty { indice }
    val nu = remember(style) { style.avec("nw" to true, "el" to true) }
    val x = LocalContexteDessin.current
    BoiteDessinee(style, modifier.onGloballyPositioned { ici = it.boundsInWindow() }.clickable(remember { MutableInteractionSource() }, null, enabled = actif, role = Role.DropdownList) { ouverte = true }.semantics(mergeDescendants = true) { contentDescription = nom }) {
        TexteDessine(nu, montre)
        if (!style.sansAllure) BoiteDessinee(remember { StyleDessine.lire("{\"d\":\"block\",\"ab\":true,\"ri\":{\"p\":10},\"to\":{\"p\":0},\"bo\":{\"p\":0},\"la\":{\"p\":10}}") }, Modifier.drawBehind {
            val (l, m) = size.width to size.height / 2
            drawLine(style.encre, Offset(0f, m - l / 4), Offset(l / 2, m + l / 4), (1.5 * x.z).toFloat(), StrokeCap.Round)
            drawLine(style.encre, Offset(l / 2, m + l / 4), Offset(l, m - l / 4), (1.5 * x.z).toFloat(), StrokeCap.Round)
        })
        // Le CSS de « option » et de « option:checked » ; sans lui, l'écriture de la liste sur le fond des questions.
        val (sien, coche) = remember(style) { style.choixDeListe() }
        fun fondDe(s: StyleDessine?) = s?.fonds?.firstNotNullOfOrNull { it.c }
        MenuDessine(ouverte, { ouverte = false }, ici, sien?.let { fondDe(it) ?: fondDe(style)?.takeIf { c -> c.alpha == 1f } }) { ecrire ->
            for ((v, t) in choix) {
                val choisi = v == valeur
                val s = (if (choisi) coche else null) ?: sien ?: style
                DropdownMenuItem({ ecrire(s, t) }, { ouverte = false; changer(v) }, Modifier.background((if (choisi || sien != null) fondDe(s) else null) ?: Color.Transparent).semantics { selected = choisi })
            }
        }
    }
}

/** « menu d'options » après un élément : ses choix, sous lui. */
@Composable
fun OptionsDessinees(ouvert: Boolean, fermer: () -> Unit, options: List<ActionHumalis>) = MenuDessine(ouvert, fermer) { ecrire -> for (o in options) DropdownMenuItem({ ecrire(null, o.titre) }, { fermer(); o.faire() }) }

/**
 * Un menu d'Android, accroché au bas de l'élément qui le contient ; fermé, il ne prend aucune place. Il a le fond et le trait des
 * questions du projet, au moins la largeur de son élément (« ici »), et ne dépasse jamais l'écran : une longue liste défile dedans.
 */
@Composable
private fun MenuDessine(ouvert: Boolean, fermer: () -> Unit, ici: androidx.compose.ui.geometry.Rect = androidx.compose.ui.geometry.Rect.Zero, fondDuCss: Color? = null, choix: @Composable (ecrire: @Composable (StyleDessine?, String) -> Unit) -> Unit) = NatifDessine(NoeudNatif.Nature.LARGE, 0.0, 0.0, sousElement) {
    val x = LocalContexteDessin.current
    val boite = StylesDessines.systeme("question")
    val fond = fondDuCss ?: boite.fonds.firstNotNullOfOrNull { it.c } ?: MaterialTheme.colorScheme.surface
    val trait = boite.bordsC.firstOrNull { it.alpha > 0f }
    val d = LocalDensity.current
    // La plus grande des deux places, sous l'élément ou au-dessus, sans les barres du système ni la marge que garde Android.
    val libre = with(d) { max(x.vueH - x.surBas - ici.bottom, ici.top - x.surHaut).toFloat().toDp() } - 56.dp
    CompositionLocalProvider(LocalNoeudDessin provides null) {
        DropdownMenu(ouvert, fermer, auToucherDesCouches().heightIn(max = libre.coerceIn(150.dp, 400.dp)).widthIn(min = with(d) { ici.width.toDp() }), shape = androidx.compose.foundation.shape.RoundedCornerShape(12.dp), containerColor = fond, tonalElevation = 0.dp, shadowElevation = 8.dp, border = trait?.let { androidx.compose.foundation.BorderStroke(1.dp, it) }) {
            choix { style, mot -> if (style == null) Text(mot, color = boite.encre) else RicheDessine(style) { Text(mot) } }
        }
    }
}
private val sousElement = StyleDessine.lire("{\"d\":\"block\",\"ab\":true,\"le\":{\"p\":0},\"bo\":{\"p\":0},\"la\":{\"p\":0},\"ha\":{\"p\":0}}")

/** « compteur places avec minimum 1 et maximum 10 » : moins, la valeur, plus. */
@Composable
fun CompteurDessine(style: StyleDessine, moins: StyleDessine, nombre: StyleDessine, plus: StyleDessine, valeur: Double, changer: (Double) -> Unit, minimum: Double, maximum: Double, nom: String, modifier: Modifier = Modifier) = BoiteDessinee(style, modifier) {
    BoutonDessine(moins, { changer(max(minimum, valeur - 1)) }, "Diminuer : " + nom, valeur > minimum) { TexteDessine(moins, "−") }
    BoiteDessinee(nombre, Modifier.semantics { liveRegion = LiveRegionMode.Polite }) { TexteDessine(nombre, formaterNombre(valeur)) }
    BoutonDessine(plus, { changer(min(maximum, valeur + 1)) }, "Augmenter : " + nom, valeur < maximum) { TexteDessine(plus, "+") }
}

// ─── La page ───

internal class PoseeDessin(val contenu: @Composable () -> Unit)
/** Ce qui est posé sur l'écran, par-dessus la page. */
internal class PoseesDessin { val fixes = mutableStateListOf<PoseeDessin>() }

/** L'écran entier, ou la place que l'application laisse à ses pages. */
internal val LocalPleinEcran = compositionLocalOf { false }

/** Ce que la barre d'onglets de l'application couvre en bas de la page, au-dessus des boutons du système. */
internal val LocalBarreOnglets = compositionLocalOf { 0.dp }

/** Ce que le système prend à gauche et à droite, en pixels. */
private val LocalCotesDeLEcran = compositionLocalOf { 0 to 0 }

/** Un téléphone tourné : ses trois boutons ou son encoche prennent un côté. La page tient entre eux ; son fond, lui, va jusqu'aux bords. */
@Composable
private fun cotesDeLEcran(plein: Boolean): Pair<Int, Int> {
    if (!plein) return 0 to 0
    val d = LocalDensity.current
    val sens = androidx.compose.ui.platform.LocalLayoutDirection.current
    val barres = WindowInsets.systemBars.union(WindowInsets.displayCutout)
    val (gauche, droite) = barres.getLeft(d, sens) to barres.getRight(d, sens)
    val ouverture = barresALOuverture(gauche > 0 || droite > 0 || barres.getTop(d) > 0 || barres.getBottom(d) > 0)
    return max(gauche, ouverture.left) to max(droite, ouverture.right)
}

/** Le voile d'une fenêtre couvre aussi les côtés que la page laisse au système. */
@Composable
private fun Modifier.jusquAuxCotes(): Modifier {
    val (gauche, droite) = LocalCotesDeLEcran.current
    if (gauche + droite == 0) return this
    return layout { m, c ->
        val p = m.measure(Constraints.fixed(c.maxWidth + gauche + droite, c.maxHeight))
        layout(c.maxWidth, c.maxHeight) { p.place(-gauche, 0) }
    }
}

/** L'échelle, la place visible, et ce que le système couvre. */
@Composable
private fun contexteDeLEcran(largeur: Int, hauteur: Int, plein: Boolean): ContexteDessin {
    val d = LocalDensity.current
    val barres = WindowInsets.statusBars.union(WindowInsets.displayCutout)
    val haut = barres.getTop(d)
    val bas = WindowInsets.navigationBars.getBottom(d)
    val ouverture = barresALOuverture(haut > 0 || bas > 0)
    return ContexteDessin(d.density.toDouble(), largeur.toDouble(), hauteur.toDouble(), if (plein) max(haut, ouverture.top).toDouble() else 0.0, if (plein) max(bas, ouverture.bottom).toDouble() + with(d) { LocalBarreOnglets.current.toPx() } else 0.0)
}

/**
 * Le système ne dit la place de ses barres qu'après le premier dessin : la page s'ouvrait sous l'heure, puis descendait d'un coup. À
 * l'ouverture, la fenêtre la donne tout de suite ; dès que le système a parlé, lui seul compte (une barre cachée ne prend plus de place).
 */
@Composable
private fun barresALOuverture(annoncees: Boolean): androidx.core.graphics.Insets {
    val vue = LocalView.current
    var ouverte by remember { mutableStateOf(false) }
    LaunchedEffect(annoncees) { if (annoncees) ouverte = true }
    val connues = remember(vue) {
        val fenetre = generateSequence(vue.context) { (it as? android.content.ContextWrapper)?.baseContext }.firstNotNullOfOrNull { it as? android.app.Activity }?.windowManager
        val donnees = if (android.os.Build.VERSION.SDK_INT >= 30) fenetre?.currentWindowMetrics?.windowInsets?.let { androidx.core.view.WindowInsetsCompat.toWindowInsetsCompat(it) } else androidx.core.view.ViewCompat.getRootWindowInsets(vue)
        donnees?.getInsets(androidx.core.view.WindowInsetsCompat.Type.systemBars() or androidx.core.view.WindowInsetsCompat.Type.displayCutout()) ?: androidx.core.graphics.Insets.NONE
    }
    return if (ouverte) androidx.core.graphics.Insets.NONE else connues
}

/**
 * La page entière : son fond, sa boîte, qui défile quand elle dépasse l'écran, et ce qui est posé dessus. « sousLaBarre » : le CSS lit
 * « env(safe-area-inset-top) », la page commence au bord de l'écran ; sinon elle commence sous la barre d'état, sur son propre fond.
 * « jusquEnBas » : la même chose en bas, pour la barre de gestes ou les trois boutons.
 */
@Composable
fun PageDessinee(fond: () -> StyleDessine, page: () -> StyleDessine, sousLaBarre: Boolean, jusquEnBas: Boolean, modifier: Modifier = Modifier, contenu: @Composable () -> Unit) {
    val plein = LocalPleinEcran.current
    BoxWithConstraints(modifier.fillMaxSize()) {
        val d = LocalDensity.current
        val (gauche, droite) = cotesDeLEcran(plein)
        val l = max(0, constraints.maxWidth - gauche - droite)
        val ecran = contexteDeLEcran(l, constraints.maxHeight, plein)
        // Dans la place que l'application laisse à ses pages, la barre de navigation est déjà dessous.
        val clavier = max(0, WindowInsets.ime.getBottom(d) - if (plein) 0 else WindowInsets.navigationBars.getBottom(d))
        val bords = bordsDePage(constraints.maxHeight.toDouble(), ecran.surHaut, ecran.surBas, clavier.toDouble(), sousLaBarre, jusquEnBas)
        val haut = entier(bords.depart)
        val h = entier(bords.hauteur)
        val papier = if (StylesDessines.imprimable) ImpressionHumalis.papier else null
        val x = if (papier != null) ecran.copy(vueL = papier.width * d.density.toDouble(), vueH = papier.height * d.density.toDouble(), surHaut = 0.0, surBas = 0.0) else ecran.copy(vueH = bords.hauteur, surHaut = bords.haut, surBas = bords.bas)
        if (papier != null) Dessin.Regler(papier.width.toDouble(), papier.height.toDouble(), true) else Dessin.Regler(l / d.density.toDouble(), constraints.maxHeight / d.density.toDouble())
        val posees = remember { PoseesDessin() }
        val ecritures = memoireDesEcritures()
        val defilement = rememberScrollState()
        val image = rememberGraphicsLayer()
        val derriere = remember(image) { if (StylesDessines.floute && (Build.VERSION.SDK_INT >= 31 || !StylesDessines.aDuFlou)) DerriereDessin(image) else null }
        if (StylesDessines.suitLeDefilement) SuivreLeSens(defilement)
        CompositionLocalProvider(LocalContexteDessin provides x, LocalEcritures provides ecritures, LocalNoeudDessin provides null, LocalDerriere provides derriere) {
            Box(Modifier.fillMaxSize().garderLImage(derriere)) {
                CompositionLocalProvider(LocalDerriere provides null) { RacineDessinee(fond(), Modifier.fillMaxSize()) {} }
                CompositionLocalProvider(LocalPageDessinee provides posees) {
                    Box(Modifier.placeDessin(gauche, haut, if (papier != null) entier(x.vueL) else l, h).quitterLaSaisie(h)) {
                        RacineDessinee(StyleDessine.racine, Modifier.fillMaxSize().then(if (page().sansBarre || fond().sansBarre) Modifier else Modifier.barreQuiDefile(defilement, x.z, fond())).verticalScroll(defilement).then(if (StylesDessines.imprimable) Modifier.surLePapier(papier != null) else Modifier), defilement, if (papier != null) 0.0 else x.vueH, imprimee = StylesDessines.imprimable) { BoiteDessinee(page(), contenu = contenu) }
                    }
                }
            }
            CompositionLocalProvider(LocalAuDessusDeLaPage provides true) { Box(Modifier.placeDessin(gauche, haut, l, h)) { RacineDessinee(StyleDessine.racine, Modifier.fillMaxSize()) { for (f in posees.fixes) key(f) { f.contenu() } } } }
        }
        if (papier != null) ImpressionHumalis.cliche?.let { androidx.compose.foundation.Image(it, null, Modifier.fillMaxSize(), contentScale = androidx.compose.ui.layout.ContentScale.FillBounds) }
    }
}

/** Garde ce que la page dessine, entière, le temps de l'impression. */
@Composable
private fun Modifier.surLePapier(actif: Boolean): Modifier {
    val calque = rememberGraphicsLayer()
    val vue = LocalView.current
    SideEffect { ImpressionHumalis.calque = calque; ImpressionHumalis.vue = java.lang.ref.WeakReference(vue) }
    return drawWithContent {
        if (actif) calque.record { this@drawWithContent.drawContent() }
        drawContent()
    }
}

/**
 * Toucher la page hors d'un bouton ou d'un champ quitte la saisie, comme dans un navigateur ; glisser le doigt jusque sur le clavier
 * aussi. Un bouton garde son toucher. « bas » : le bord de la page, où commence le clavier ouvert.
 */
@Composable
private fun Modifier.quitterLaSaisie(bas: Int): Modifier {
    val saisie = LocalFocusManager.current
    val ouvert by rememberUpdatedState(WindowInsets.ime.getBottom(LocalDensity.current) > 0)
    val fin by rememberUpdatedState(bas)
    return this
        .pointerInput(Unit) { detectTapGestures { saisie.clearFocus() } }
        .pointerInput(Unit) {
            awaitEachGesture {
                awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                while (ouvert) {
                    val e = awaitPointerEvent(PointerEventPass.Initial)
                    if (e.changes.any { it.position.y >= fin }) { saisie.clearFocus(); break }
                    if (e.changes.none { it.pressed }) break
                }
            }
        }
}

/** Garde l'image de la page qui défile, pour les éléments qui la floutent. */
private fun Modifier.garderLImage(derriere: DerriereDessin?): Modifier = if (derriere == null) this else onGloballyPositioned { derriere.place = it.positionInRoot() }.drawWithContent {
    derriere.image.record { this@drawWithContent.drawContent() }
    drawLayer(derriere.image)
    for (v in derriere.verres) {
        val ou = v.place - derriere.place
        val vu = v.vu.translate(-derriere.place)
        val entier = vu.width >= v.calque.size.width - 1 && vu.height >= v.calque.size.height - 1
        if (entier) translate(ou.x, ou.y) { drawLayer(v.calque) }
        else if (!vu.isEmpty) clipRect(vu.left, vu.top, vu.right, vu.bottom) { translate(ou.x, ou.y) { drawLayer(v.calque) } }
    }
}

@Composable
private fun memoireDesEcritures(): TextMeasurer {
    val polices = LocalFontFamilyResolver.current
    return remember(polices) { TextMeasurer(polices, Density(1f, 1f), LayoutDirection.Ltr, 0) }
}

/** La boîte la plus haute : Compose lui donne sa place. */
@Composable
private fun RacineDessinee(style: StyleDessine, modifier: Modifier, defilement: ScrollState? = null, haute: Double? = null, imprimee: Boolean = false, contenu: @Composable () -> Unit) {
    val x = LocalContexteDessin.current
    val noeud = remember { NoeudBoite() }
    if (imprimee) SideEffect { ImpressionHumalis.racine = noeud }
    noeud.allure = if (haute != null) remember(style, haute, x) { style.avec("hm" to org.json.JSONObject().put("p", haute / x.z)) } else style
    noeud.contexte = x
    noeud.defilement = defilement
    suivre(noeud, noeud.allure, x)
    CompositionLocalProvider(LocalNoeudDessin provides noeud, LocalDefilementDessin provides defilement) { Layout(contenu, modifier.then(decor(style, LocalDerriere.current)), noeud) }
}

private fun Modifier.placeDessin(x: Int, y: Int, l: Int, h: Int): Modifier = then(object : androidx.compose.ui.layout.LayoutModifier {
    override fun MeasureScope.measure(measurable: Measurable, constraints: Constraints): MeasureResult {
        val p = measurable.measure(Constraints.fixed(max(0, l), max(0, h)))
        return layout(constraints.maxWidth, constraints.maxHeight) { p.place(x, y) }
    }
})

// ─── Par-dessus la page : les fenêtres, la question oui ou non, les messages ───

/** Ce que l'application écoute sur chaque couche posée devant la page (« vibration legere au toucher ») ; rien d'ordinaire. */
internal var auToucherDesCouches: @Composable () -> Modifier = { Modifier }

/** Une couche sur tout l'écran, devant la page : ce qui est dessous ne reçoit plus le doigt. */
@Composable
private fun CoucheDessinee(fermer: () -> Unit, contenu: @Composable () -> Unit) {
    val plein = remember { object : PopupPositionProvider { override fun calculatePosition(anchorBounds: IntRect, windowSize: IntSize, layoutDirection: LayoutDirection, popupContentSize: IntSize) = IntOffset.Zero } }
    Popup(plein, fermer, PopupProperties(focusable = true, dismissOnBackPress = true, dismissOnClickOutside = false, clippingEnabled = false, usePlatformDefaultWidth = false)) {
        BoxWithConstraints(Modifier.fillMaxSize().then(auToucherDesCouches())) {
            val (gauche, droite) = cotesDeLEcran(true)
            val l = max(0, constraints.maxWidth - gauche - droite)
            val x = contexteDeLEcran(l, constraints.maxHeight, true)
            // Une fenêtre va d'un bord à l'autre de l'écran, ou jusqu'au clavier ouvert.
            val bords = bordsDePage(x.vueH, x.surHaut, x.surBas, WindowInsets.ime.getBottom(LocalDensity.current).toDouble(), true, true)
            CompositionLocalProvider(LocalContexteDessin provides x.copy(vueH = bords.hauteur, surBas = bords.bas), LocalEcritures provides memoireDesEcritures(), LocalNoeudDessin provides null, LocalPageDessinee provides null, LocalDerriere provides null, LocalCotesDeLEcran provides (gauche to droite)) {
                Box(Modifier.placeDessin(gauche, 0, l, entier(bords.hauteur)).quitterLaSaisie(entier(bords.hauteur))) { contenu() }
            }
        }
    }
}

/**
 * « fenetre "…" : » dans une page dessinée : le <dialog> du site. Sa boîte se pose au milieu, ou contre le bord que son CSS choisit ;
 * derrière elle, le voile (« ::backdrop »). Le retour et un toucher à côté la ferment, sauf si elle est obligatoire.
 */
@Composable
fun FenetreDessinee(fermer: () -> Unit, titre: String, description: String?, obligatoire: Boolean, boite: StyleDessine, partie: (String) -> StyleDessine, modifier: Modifier = Modifier, contenu: @Composable () -> Unit) = CoucheDessinee({ if (!obligatoire) fermer() }) {
    val x = LocalContexteDessin.current
    val dehors = remember { MutableInteractionSource() }
    // « position-anchor » : l'élément nommé, que la fenêtre suit.
    val contre = boite.ancre?.let { AncresDuCss.places[it]?.second }
    val cotes = cotesDeLEcran(true)
    // La taille du menu une fois posé : elle dit s'il tient de ce côté du bouton.
    var pose by remember { mutableStateOf(IntSize.Zero) }
    val voile = partie("voile")
    RacineDessinee(remember(voile) { voile.avec("d" to "block", "ma" to null, "pa" to null, "fo" to (voile.j.opt("fo") ?: org.json.JSONArray("[{\"c\":[0,0,0,0.45]}]"))) }, Modifier.jusquAuxCotes().fillMaxSize().clickable(dehors, null) { if (!obligatoire) fermer() }.clearAndSetSemantics { }) {}
    // Plus haute que l'écran (une tablette couchée, un grand texte, le clavier ouvert), elle défile, comme sur le site.
    val defilement = rememberScrollState()
    val partir by rememberUpdatedState(fermer)
    RacineDessinee(remember(boite, x, contre, cotes.first, pose) { coinDeFenetre(boite, x, contre?.translate(-cotes.first.toFloat(), 0f), pose) }, Modifier.fillMaxSize().verticalScroll(defilement).pointerInput(obligatoire) { detectTapGestures { if (!obligatoire) partir() } }, defilement, x.vueH) {
        BoiteDessinee(remember(boite, contre, x) { boite.avec("ab" to null, "fx" to null, "to" to null, "ri" to null, "bo" to null, "le" to null, "ma" to null).let { it.avec(*it.tailleesSur(contre?.let { c -> c.width / x.z }, contre?.let { c -> c.height / x.z })) } }, modifier.onSizeChanged { pose = it }.clickable(remember { MutableInteractionSource() }, null) { }.semantics { paneTitle = titre }) {
            BoiteDessinee(partie("contenu")) {
                BoiteDessinee(remember(partie("titre")) { partie("titre") }, Modifier.titreDessin()) { TexteDessine(partie("titre"), titre) }
                if (description != null) BoiteDessinee(partie("description")) { TexteDessine(partie("description"), description) }
                contenu()
                if (!obligatoire) BoutonDessine(partie("fermer"), fermer, "Fermer") { TexteDessine(partie("fermer"), "×") }
            }
        }
    }
}

/**
 * Le début d'un menu long de « taille » dans une place de « toute » points, à « marge » des bords au moins. « contre » : le bouton ; s'il n'y a
 * pas la place de ce côté-ci, le menu passe de l'autre, avec le même écart.
 */
internal fun placeDansLEcran(debut: Double, taille: Double, toute: Double, marge: Double, contre: Pair<Double, Double>?): Double {
    fun tient(d: Double) = d >= marge && d + taille <= toute - marge
    if (tient(debut)) return debut
    if (contre != null) {
        val autre = contre.first + contre.second - debut - taille
        if (tient(autre)) return autre
    }
    return max(marge, min(debut, toute - marge - taille))
}

/** Une marge « auto » laisse la place libre de son côté ; un bord seul tient la fenêtre contre lui. */
private fun coinDeFenetre(s: StyleDessine, x: ContexteDessin, contre: Rect?, pose: IntSize): StyleDessine {
    /** Où commence un bord mesuré sur l'élément nommé ; rien : il n'est pas à l'écran. */
    fun depart(i: Int): Double? {
        val part = s.partsDAncre?.get(i) ?: return 0.0
        if (contre == null) return null
        return when (i) { 0 -> contre.top + part * contre.height; 2 -> x.vueH - contre.top - part * contre.height; 1 -> x.vueL - contre.left - part * contre.width; else -> contre.left + part * contre.width }
    }
    fun au(bord: MesureDessin?, i: Int, taille: Double): Double? {
        if (s.ma != null && s.ma[i] == null) return null
        val d = depart(i) ?: return null
        return bord?.en(taille, x)?.let { d + it + (s.ma?.get(i)?.en(x.vueL, x) ?: 0.0) }
    }
    val gauche = au(s.le, 3, x.vueL)
    val droite = au(s.ri, 1, x.vueL)
    val haut = au(s.to, 0, x.vueH)
    val bas = au(s.bo, 2, x.vueH)
    // Contre un bouton, le menu reste dans l'écran : de l'autre côté du bouton s'il n'y tient pas, sinon contre le bord.
    if (s.partsDAncre != null && contre != null && pose != IntSize.Zero && (gauche != null || droite != null) && (haut != null || bas != null)) {
        val y = placeDansLEcran(haut ?: (x.vueH - bas!! - pose.height), pose.height.toDouble(), x.vueH, 8 * x.z, contre.top.toDouble() to contre.bottom.toDouble())
        val c = placeDansLEcran(gauche ?: (x.vueL - droite!! - pose.width), pose.width.toDouble(), x.vueL, 8 * x.z, null)
        return StyleDessine.lire("{\"d\":\"flex\",\"jc\":\"s\",\"ai\":\"s\",\"pa\":[" + (y / x.z) + ",0,0," + (c / x.z) + "]}")
    }
    fun ou(debut: Double?, fin: Double?) = if (debut != null && fin == null) "s" else if (fin != null && debut == null) "e" else "c"
    val h = ou(gauche, droite)
    val v = ou(haut, bas)
    // Au milieu, elle laisse les barres du système et une marge : ses bords restent visibles quand elle défile.
    val pa = listOf(if (v == "s") haut!! else if (v == "c") x.surHaut + 12 * x.z else 0.0, if (h == "e") droite!! else 0.0, if (v == "e") bas!! else if (v == "c") x.surBas + 12 * x.z else 0.0, if (h == "s") gauche!! else 0.0).joinToString(",") { (it / x.z).toString() }
    return StyleDessine.lire("{\"d\":\"flex\",\"jc\":\"" + h + "\",\"ai\":\"" + v + "\",\"pa\":[" + pa + "]}")
}

/** « confirmer "…" » : la question, dessinée comme sur le site. */
@Composable
fun ConfirmationDessinee() {
    val q = Confirmations.enCours ?: return
    val s = StylesDessines::systeme
    val poser: (String) -> StyleDessine = { partie -> when (partie) { "voile" -> StyleDessine.lire("{\"d\":\"block\"}"); else -> StyleDessine.racine } }
    CoucheDessinee({ q.reponse.complete(false) }) {
        RacineDessinee(${css?.voiles ? 's("question-voile")' : String.raw`remember { poser("voile").avec("fo" to org.json.JSONArray("[{\"c\":[0,0,0,0.45]}]")) }`}, Modifier.jusquAuxCotes().fillMaxSize().clickable(remember { MutableInteractionSource() }, null) { q.reponse.complete(false) }.clearAndSetSemantics { }) {}
        RacineDessinee(remember { StyleDessine.lire("{\"d\":\"flex\",\"ai\":\"c\",\"jc\":\"c\"}") }, Modifier.fillMaxSize()) {
            val question = s("question")
            BoiteDessinee(remember(question) { question.avec("ab" to null, "fx" to null, "to" to null, "ri" to null, "bo" to null, "le" to null, "tx" to null, "ty" to null, "ma" to null) }, Modifier.clickable(remember { MutableInteractionSource() }, null) { }.semantics { paneTitle = q.question }) {
                BoiteDessinee(s("question-texte")) { TexteDessine(s("question-texte"), q.question) }
                BoiteDessinee(s("question-boutons")) {
                    BoutonDessine(s("question-non"), { q.reponse.complete(false) }) { TexteDessine(s("question-non"), q.non) }
                    BoutonDessine(s("question-oui"), { q.reponse.complete(true) }) { TexteDessine(s("question-oui"), q.oui) }
                }
            }
        }
    }
}

/** Les messages, empilés et dessinés comme sur le site ; TalkBack les lit à leur arrivée. */
@Composable
fun MessagesDessines(lancer: (suspend () -> Unit) -> Unit) {
    if (Messages.enCours.isEmpty()) return
    val s = StylesDessines::systeme
    BoxWithConstraints(Modifier.fillMaxSize()) {
        // Sous la barre d'état, comme une page qui ne passe pas dessous.
        val (gauche, droite) = cotesDeLEcran(LocalPleinEcran.current)
        val l = max(0, constraints.maxWidth - gauche - droite)
        val ecran = contexteDeLEcran(l, constraints.maxHeight, LocalPleinEcran.current)
        val haut = entier(ecran.surHaut)
        val x = ecran.copy(vueH = ecran.vueH - haut, surHaut = 0.0)
        CompositionLocalProvider(LocalContexteDessin provides x, LocalEcritures provides memoireDesEcritures(), LocalNoeudDessin provides null, LocalPageDessinee provides null, LocalDerriere provides null) {
            RacineDessinee(StyleDessine.racine, Modifier.placeDessin(gauche, haut, l, constraints.maxHeight - haut)) {
                BoiteDessinee(s("messages")) {
                    for (m in Messages.enCours.toList()) key(m) {
                        if (!m.persistant) LaunchedEffect(m) { kotlinx.coroutines.delay(m.duree); Messages.enCours.remove(m) }
                        val nom = "message-" + m.genre
                        BoiteDessinee(s(nom), Modifier.semantics { liveRegion = if (m.genre == "erreur") LiveRegionMode.Assertive else LiveRegionMode.Polite }) {
                            OrnementDessine(s(nom + "-avant"))
                            BoiteDessinee(s(nom + "-texte")) { TexteDessine(s(nom + "-texte"), m.texte) }
                            m.action?.let { (libelle, actions) -> BoutonDessine(s(nom + "${css?.actionMessage ? '-action' : '-texte'}"), { Messages.enCours.remove(m); lancer(actions) }) { TexteDessine(s(nom + "${css?.actionMessage ? '-action' : '-texte'}"), libelle) } }
                            BoutonDessine(s(nom + "-fermer"), { Messages.enCours.remove(m) }, "Fermer le message") { TexteDessine(s(nom + "-fermer"), "×") }
                        }
                    }
                }
            }
        }
    }
}
`;
export const DESSIN_KT = dessinKt();

/** La table des dessins du projet : les icônes nommées, puis celles que le CSS donne en fond ou en masque. */
export function tableDesIconesKt(icones: IconeDessinee[], masques: IconeDessinee[]): string {
  const json = (i: IconeDessinee) => chaineKotlin(JSON.stringify({ largeur: i.largeur, hauteur: i.hauteur, traces: i.traces, ...(i.reduit ? { reduit: i.reduit } : {}), ...(i.cadrage ? { cadrage: i.cadrage } : {}), ...(i.alignement ? { alignement: i.alignement } : {}) }));
  // Une fonction par dessin : la machine d'Android refuse une classe dont le démarrage est trop long.
  return `
/** Les dessins du projet : « utiliser icones », et ceux que nomme le CSS. */
object IconesDessinees {
${icones.map((i, n) => `    private fun icone${n}() = IconeDessin(${json(i)})`).join('\n')}
    val table: Map<String, IconeDessin> by lazy { mapOf(${icones.map((i, n) => `${chaineKotlin(i.nom)} to icone${n}()`).join(', ')}) }
${masques.map((i, n) => `    private fun masque${n}() = IconeDessin(${json(i)})`).join('\n')}
    val masques: List<IconeDessin> by lazy { listOf(${masques.map((_, n) => `masque${n}()`).join(', ')}) }
}
`;
}
