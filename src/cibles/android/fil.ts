/** « defilement interne » et « defilement interne depuis le bas » en Compose (Fil.kt, écrit seulement si une page s'en sert). */
export const FIL_KT = String.raw`// Produit par Humalis : les blocs qui défilent seuls, et le fil qui suit sa fin.
package PAQUET

import android.content.res.Resources
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.ParentDataModifier
import androidx.compose.ui.layout.Placeable
import androidx.compose.ui.layout.layout
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.Velocity
import androidx.compose.ui.unit.constrainHeight
import androidx.compose.ui.unit.constrainWidth
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive

/** La hauteur que la page montre vraiment : sous les barres, au-dessus du clavier. */
private object HauteurVisible {
    var pixels by mutableIntStateOf(0)

    fun lue(): Int = if (pixels > 0) pixels else Resources.getSystem().displayMetrics.heightPixels
}

/** Posé sur la page, avant son propre défilement : sa hauteur visible, pour les blocs qui la prennent. */
fun Modifier.mesureVisibleHumalis(): Modifier = layout { contenu, contraintes ->
    if (contraintes.hasBoundedHeight && HauteurVisible.pixels != contraintes.maxHeight) HauteurVisible.pixels = contraintes.maxHeight
    val place = contenu.measure(contraintes)
    layout(place.width, place.height) { place.placeRelative(0, 0) }
}

/** « hauteur ecran » autour d'une zone qui défile : exactement la hauteur visible. */
fun Modifier.hauteurVisibleHumalis(): Modifier = layout { contenu, contraintes ->
    val hauteur = HauteurVisible.lue()
    val place = contenu.measure(contraintes.copy(minHeight = hauteur, maxHeight = hauteur))
    layout(place.width, place.height) { place.placeRelative(0, 0) }
}

/** Dans une page qui défile, la place en hauteur est sans fin : une zone s'y arrête à la hauteur visible. */
private fun Modifier.hauteurBornee(): Modifier = layout { contenu, contraintes ->
    val hauteur = if (contraintes.hasBoundedHeight) contraintes.maxHeight else HauteurVisible.lue()
    val place = contenu.measure(contraintes.copy(minHeight = minOf(contraintes.minHeight, hauteur), maxHeight = hauteur))
    layout(place.width, place.height) { place.placeRelative(0, 0) }
}

private object MarqueBornee

private object Bornee : ParentDataModifier {
    override fun Density.modifyParentData(parentData: Any?): Any = MarqueBornee
}

/** Une zone « defilement interne », ou un bloc qui en tient une : il prend la place qui reste au lieu de s'étaler. */
fun Modifier.borneeHumalis(): Modifier = then(Bornee)

/** Une colonne qui tient une zone : les autres éléments gardent leur hauteur, la zone prend ce qui reste. */
@Composable
fun ColonneBorneeHumalis(modifier: Modifier = Modifier, espacement: Dp = 12.dp, alignement: Alignment.Horizontal = Alignment.Start, contenu: @Composable () -> Unit) {
    Layout(contenu, modifier) { enfants, contraintes ->
        val ecart = espacement.roundToPx()
        val libres = contraintes.copy(minWidth = 0, minHeight = 0, maxHeight = Constraints.Infinity)
        val places = arrayOfNulls<Placeable>(enfants.size)
        enfants.forEachIndexed { i, e -> if (e.parentData !== MarqueBornee) places[i] = e.measure(libres) }
        val ecarts = ecart * (enfants.size - 1).coerceAtLeast(0)
        var reste = (contraintes.maxHeight - ecarts - places.sumOf { it?.height ?: 0 }).coerceAtLeast(0)
        var nombre = places.count { it == null }
        enfants.forEachIndexed { i, e ->
            if (places[i] == null) {
                val place = e.measure(if (contraintes.hasBoundedHeight) libres.copy(maxHeight = reste / nombre) else libres)
                reste -= place.height
                nombre--
                places[i] = place
            }
        }
        val largeur = contraintes.constrainWidth(places.maxOfOrNull { it?.width ?: 0 } ?: 0)
        val hauteur = contraintes.constrainHeight(places.sumOf { it?.height ?: 0 } + ecarts)
        layout(largeur, hauteur) {
            var y = 0
            for (place in places) {
                if (place == null) continue
                place.place(alignement.align(place.width, largeur, layoutDirection), y)
                y += place.height + ecart
            }
        }
    }
}

/** Un fil nommé : la personne est-elle remontée (« "fil" est remonte ») ; « aller en bas de "fil" » l'y ramène. */
class FilHumalis {
    var remonte by mutableStateOf(false)
        internal set
    var demandes by mutableIntStateOf(0)
        private set
    fun allerEnBas() { demandes++ }
}

object FilsHumalis {
    private val fils = HashMap<String, FilHumalis>()
    fun fil(nom: String): FilHumalis = fils.getOrPut(nom) { FilHumalis() }
}

/**
 * « defilement interne » : le bloc défile seul, au doigt. « depuis le bas » : il s'ouvre sur sa fin et suit ce qui s'ajoute,
 * un dernier message qui grandit compris, tant que la personne n'est pas remontée.
 */
@Composable
fun ZoneDefilanteHumalis(modifier: Modifier = Modifier, depuisLeBas: Boolean = false, suiviPar: FilHumalis? = null, contenu: @Composable () -> Unit) {
    val etat = rememberScrollState(if (depuisLeBas) Int.MAX_VALUE else 0)
    if (depuisLeBas) LaunchedEffect(etat, suiviPar) { suivreLaFin(etat, suiviPar) }
    if (suiviPar != null) DisposableEffect(suiviPar) { onDispose { suiviPar.remonte = false } }
    Box(modifier.hauteurBornee().nestedScroll(remember(etat) { SansEntrainer(etat) }).verticalScroll(etat)) { contenu() }
}

/** Arrivée à un bout, la zone garde le geste pour elle : la page, derrière, ne bouge pas. */
private class SansEntrainer(private val etat: ScrollState) : NestedScrollConnection {
    private val defile get() = etat.maxValue in 1 until Int.MAX_VALUE

    override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset = if (defile) Offset(0f, available.y) else Offset.Zero

    override suspend fun onPostFling(consumed: Velocity, available: Velocity): Velocity = if (defile) Velocity(0f, available.y) else Velocity.Zero
}

internal suspend fun suivreLaFin(etat: ScrollState, suiviPar: FilHumalis?) {
    var enBas = true
    var dernier = etat.value
    var demandes = suiviPar?.demandes ?: 0
    snapshotFlow { Triple(etat.value, etat.maxValue, suiviPar?.demandes ?: 0) }.collect { (haut, fin, demande) ->
        // Avant la première mesure, la fin n'est pas connue.
        if (fin == Int.MAX_VALUE) return@collect
        // Vers le haut : la personne relit. Vers le bas, jusqu'à la fin : elle revient, et le fil repart.
        if (haut < dernier) enBas = fin - haut <= 1
        else if (fin - haut <= 48) enBas = true
        // « aller en bas de "fil" » : le fil suit sa fin de nouveau.
        if (demande != demandes) { demandes = demande; enBas = true }
        dernier = haut
        if (suiviPar != null && suiviPar.remonte == enBas) suiviPar.remonte = !enBas
        if (!enBas || haut >= fin) return@collect
        try {
            etat.scrollTo(fin)
            dernier = etat.value
        } catch (e: CancellationException) {
            // Le doigt posé sur la zone passe avant ; la page fermée, elle, arrête tout.
            currentCoroutineContext().ensureActive()
        }
    }
}
`;
