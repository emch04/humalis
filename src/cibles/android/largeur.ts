/** « largeur reglable » sur Android (LargeurReglable.kt) : une ligne dont un bloc a un bord qui se glisse. */
export const LARGEUR_KT = String.raw`// Produit par Humalis : « bloc avec largeur reglable dans l », dans une ligne.
package PAQUET

import androidx.compose.foundation.background
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.layout.ParentDataModifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** Ce que la ligne dit au bord : le côté de son voisin (1 à droite, -1 à gauche, 0 : aucun, pas de bord), ses limites et sa largeur, en pixels. */
class ReglageHumalis {
    var cote by mutableIntStateOf(0)
    var minimum by mutableIntStateOf(0)
    var maximum by mutableIntStateOf(Int.MAX_VALUE)
    var vue by mutableIntStateOf(0)
}

private class MesuresReglables(val reglage: ReglageHumalis?, val largeur: Dp?, val naturelle: Dp?, val minimum: Dp, val maximum: Dp) : ParentDataModifier {
    override fun Density.modifyParentData(parentData: Any?): Any = this@MesuresReglables
}

/** « min-width » d'un bloc à côté d'un bloc réglable. */
fun Modifier.minimumHumalis(minimum: Dp): Modifier = this.then(MesuresReglables(null, null, null, minimum, Dp.Infinity))

/** Le bloc à la largeur choisie, et son bord. La ligne qui le contient (LigneRegleeHumalis) le place. */
@Composable
fun BlocReglableHumalis(largeur: Any?, changer: (Double?) -> Unit, depart: Double?, naturelle: Dp? = null, minimum: Dp = 120.dp, maximum: Dp = Dp.Infinity, nom: String, aide: String? = null, /** Le trait au repos, si le style le dit. */ repos: Float = 0.25f, contenu: @Composable BoxScope.() -> Unit) {
    val reglage = remember { ReglageHumalis() }
    // Pendant le geste, le bloc suit le doigt ; la variable reçoit la largeur quand on le lâche.
    var enCours by remember { mutableStateOf<Float?>(null) }
    val densite = LocalDensity.current
    val gardee = if (largeur == null) null else nombre(largeur).takeIf { it.isFinite() && it > 0 }?.dp
    val choisie = enCours?.let { with(densite) { it.toDp() } } ?: gardee
    Box(MesuresReglables(reglage, choisie, naturelle, minimum, maximum), propagateMinConstraints = true) {
        contenu()
        if (reglage.cote != 0) Box(Modifier.matchParentSize()) {
            BordHumalis(reglage, if (aide == null) nom else "$nom, $aide", Modifier.align(if (reglage.cote > 0) Alignment.CenterEnd else Alignment.CenterStart), { enCours = it }, changer, depart, repos)
        }
    }
}

/** Le bord se glisse au doigt ou à la souris ; les flèches font pareil (20 points, 80 avec Majuscule) ; un double toucher ou Début rend la largeur de départ. */
@Composable
private fun BordHumalis(reglage: ReglageHumalis, nom: String, modifier: Modifier, suivre: (Float?) -> Unit, changer: (Double?) -> Unit, depart: Double?, repos: Float) {
    val densite = LocalDensity.current
    val garder by rememberUpdatedState(changer)
    val retour by rememberUpdatedState(depart)
    var position by remember { mutableFloatStateOf(0f) }
    var glisse by remember { mutableStateOf(false) }
    var focus by remember { mutableStateOf(false) }
    fun tenir(v: Float) = max(reglage.minimum.toFloat(), min(reglage.maximum.toFloat(), v))
    fun points(v: Float) = with(densite) { tenir(v).toDp().value.roundToInt().toDouble() }
    fun pas(n: Int) { garder(points(reglage.vue + with(densite) { n.dp.toPx() })) }
    Box(
        modifier.fillMaxHeight().width(28.dp)
            .semantics {
                contentDescription = nom
                progressBarRangeInfo = with(densite) { ProgressBarRangeInfo(reglage.vue.toDp().value, reglage.minimum.toDp().value..max(reglage.minimum, reglage.maximum).toDp().value) }
                setProgress { voulue -> garder(points(with(densite) { voulue.dp.toPx() })); true }
            }
            .pointerInput(reglage) {
                detectHorizontalDragGestures(
                    onDragStart = { position = reglage.vue.toFloat(); glisse = true },
                    onDragEnd = { glisse = false; garder(points(position)); suivre(null) },
                    onDragCancel = { glisse = false; suivre(null) },
                ) { pointeur, ecart ->
                    pointeur.consume()
                    position += reglage.cote * ecart
                    suivre(tenir(position))
                }
            }
            .pointerInput(reglage) { detectTapGestures(onDoubleTap = { garder(retour) }) }
            .onFocusChanged { focus = it.isFocused }
            .onKeyEvent { touche ->
                val sens = when (touche.key) { Key.DirectionRight -> 1; Key.DirectionLeft -> -1; else -> 0 }
                if (touche.type != KeyEventType.KeyDown || (sens == 0 && touche.key != Key.MoveHome)) return@onKeyEvent false
                if (sens == 0) garder(retour) else pas(reglage.cote * sens * if (touche.isShiftPressed) 80 else 20)
                true
            }
            .focusable(),
        contentAlignment = if (reglage.cote > 0) Alignment.CenterEnd else Alignment.CenterStart,
    ) {
        // Au doigt, rien ne survole : un repère discret reste visible.
        Box(Modifier.size(4.dp, 36.dp).alpha(max(repos, if (focus) 0.8f else if (glisse) 0.6f else 0f)).background(LocalContentColor.current, CircleShape))
    }
}

/**
 * « ligne : » dont un bloc est réglable : chaque bloc réglable à la largeur choisie, et un voisin sur toute la place qui reste.
 * Sans la place pour le minimum de chacun (un téléphone), les éléments passent à la ligne, sans bord.
 */
@Composable
fun LigneRegleeHumalis(modifier: Modifier = Modifier, espacement: Dp = 12.dp, alignement: Alignment.Vertical = Alignment.CenterVertically, contenu: @Composable () -> Unit) {
    Layout(contenu, modifier) { enfants, contraintes ->
        val ecart = espacement.roundToPx()
        val largeurs = largeursReglees(enfants, contraintes, ecart)
        if (largeurs != null) {
            val places = enfants.mapIndexed { i, e -> e.measure(Constraints(minWidth = largeurs[i], maxWidth = largeurs[i], maxHeight = contraintes.maxHeight)) }
            val haut = places.maxOf { it.height }
            layout(contraintes.maxWidth, haut) {
                var x = 0
                places.forEach { p -> p.placeRelative(x, alignement.align(p.height, haut)); x += p.width + ecart }
            }
        } else {
            val places = enfants.map { it.measure(Constraints(maxWidth = contraintes.maxWidth)) }
            val rangees = mutableListOf(mutableListOf<Int>())
            var pris = 0
            places.forEachIndexed { i, p ->
                if (rangees.last().isNotEmpty() && pris + p.width > contraintes.maxWidth) { rangees.add(mutableListOf()); pris = 0 }
                rangees.last().add(i)
                pris += p.width + ecart
            }
            val hauts = rangees.map { r -> r.maxOfOrNull { places[it].height } ?: 0 }
            layout(if (contraintes.hasBoundedWidth) contraintes.maxWidth else places.sumOf { it.width + ecart }, hauts.sum() + ecart * (rangees.size - 1)) {
                var y = 0
                rangees.forEachIndexed { n, r ->
                    var x = 0
                    r.forEach { i -> places[i].placeRelative(x, y + alignement.align(places[i].height, hauts[n])); x += places[i].width + ecart }
                    y += hauts[n] + ecart
                }
            }
        }
    }
}

private fun Density.largeursReglees(enfants: List<Measurable>, contraintes: Constraints, ecart: Int): IntArray? {
    val mesures = enfants.map { it.parentData as? MesuresReglables }
    val blocs = mesures.indices.filter { mesures[it]?.reglage != null }
    val largeurs = IntArray(enfants.size) { (mesures[it]?.minimum ?: 120.dp).roundToPx() }
    val place = contraintes.maxWidth - ecart * (enfants.size - 1)
    if (blocs.isEmpty() || enfants.size < 2 || !contraintes.hasBoundedWidth || largeurs.sum() > place) {
        blocs.forEach { mesures[it]!!.reglage!!.cote = 0 }
        return null
    }
    // Le voisin qui s'étire : après le premier bloc réglable, ou avant lui.
    val premier = blocs.first()
    val voisin = ((premier + 1 until enfants.size) + (premier - 1 downTo 0)).firstOrNull { it !in blocs } ?: if (premier + 1 < enfants.size) premier + 1 else premier - 1
    enfants.forEachIndexed { i, e -> if (i !in blocs && i != voisin) largeurs[i] = e.maxIntrinsicWidth(Constraints.Infinity) }
    for (i in blocs) {
        val m = mesures[i]!!
        val minimum = m.minimum.roundToPx()
        // Ce que les autres prennent, ou leur minimum : le bord s'arrête là.
        val libre = place - (largeurs.sum() - largeurs[i])
        val maximum = max(minimum, if (m.maximum == Dp.Infinity) libre else min(m.maximum.roundToPx(), libre))
        if (i != voisin) largeurs[i] = ((m.largeur ?: m.naturelle)?.roundToPx() ?: enfants[i].maxIntrinsicWidth(Constraints.Infinity)).coerceIn(minimum, maximum)
        m.reglage!!.apply { cote = if (i == enfants.lastIndex) -1 else 1; this.minimum = minimum; this.maximum = maximum; vue = largeurs[i] }
    }
    largeurs[voisin] = max(largeurs[voisin], place - (largeurs.sum() - largeurs[voisin]))
    mesures[voisin]?.reglage?.vue = largeurs[voisin]
    return largeurs
}
`;
