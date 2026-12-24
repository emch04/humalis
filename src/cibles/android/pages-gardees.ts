/**
 * Une page de l'historique, sur Android : le système la démonte dès qu'une autre la couvre. Son état et sa vie sont gardés à côté,
 * attachés à son entrée d'historique : « revenir » la retrouve telle qu'elle était. Quittée, tout s'arrête.
 */
export const PAGES_GARDEES_KT = String.raw`// Produit par Humalis : les pages gardées dans l'historique.
package PAQUET

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.AndroidUiDispatcher
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.navigation.NavBackStackEntry
import androidx.navigation.NavHostController
import androidx.navigation.NavController
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.platform.LocalFocusManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancelChildren
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import java.lang.ref.WeakReference

/** Ce qu'une page garde tant qu'elle est dans l'historique. En mémoire seulement : l'application relancée repart de zéro. */
class EntreeHumalis : ViewModel() {
    private val objets = HashMap<Int, Any>()
    private val numeros = java.util.IdentityHashMap<Any, Int>()
    private var suivant = kotlin.random.Random.nextInt()
    private val vies = LinkedHashSet<VieHumalis>()
    private var ecran: WeakReference<Activity>? = null
    /** Les adresses d'avant de cette page, avec leurs filtres. */
    val filtres = ArrayDeque<String>()
    /** Son adresse du moment, quand un lien vers elle-même l'a changée ; rien : celle qui l'a ouverte. */
    val adresse = mutableStateOf<String?>(null)
    /** Combien de fois un lien l'a montrée de nouveau : son chargement se refait. */
    val tours = mutableIntStateOf(0)
    fun montrer(route: String) { adresse.value = route; tours.intValue++ }
    /** Vrai quand la page est devant ; faux dès qu'une autre la couvre. */
    val devant = MutableStateFlow(true)

    fun numero(objet: Any): Int = numeros.getOrPut(objet) { (suivant++).also { objets[it] = objet } }
    fun objet(numero: Int): Any? = objets[numero]
    fun suivre(vie: VieHumalis) { vies.add(vie) }
    fun oublier(vie: VieHumalis) { vies.remove(vie) }

    /** L'écran a tourné, ou changé de thème : Android a refait l'application, ce qui tenait à l'ancienne s'arrête. */
    fun attacher(activite: Activity?) {
        if (ecran?.get() === activite) return
        if (ecran != null) finir()
        ecran = activite?.let { WeakReference(it) }
    }

    private fun finir() {
        for (vie in vies.toList()) vie.arreter()
        vies.clear()
        objets.clear()
        numeros.clear()
    }

    /** La page a quitté l'historique. */
    var quittee = false
        private set

    override fun onCleared() { quittee = true; finir() }

    init { vivantes.add(this) }

    /** La session s'est fermée : revenue à l'écran, cette page repart de zéro. */
    private fun vider() { finir(); filtres.clear() }

    companion object {
        private val vivantes = java.util.Collections.newSetFromMap(java.util.WeakHashMap<EntreeHumalis, Boolean>())

        /** Toutes les pages, sauf celle à l'écran : sa garde décide, et rien ne se vide sous le doigt. */
        internal fun viderLesCouvertes() { for (page in vivantes.toList()) if (!page.devant.value) page.vider() }
    }
}

/**
 * Les pages d'un compte ne reviennent pas devant une autre personne : ni celles de l'historique, ni la pile de chaque onglet
 * mise de côté, que la navigation rendrait telle quelle.
 */
fun oublierLesPages(nav: NavHostController, onglets: List<String>) {
    onglets.forEach { nav.clearBackStack(it) }
    EntreeHumalis.viderLesCouvertes()
}

val LocalEntreeHumalis = staticCompositionLocalOf<EntreeHumalis?> { null }

private tailrec fun activiteDe(contexte: Context): Activity? = when (contexte) {
    is Activity -> contexte
    is ContextWrapper -> activiteDe(contexte.baseContext)
    else -> null
}

/** Change quand un lien montre de nouveau la page ouverte : son chargement se refait, sans qu'elle se redessine en entier. */
@Composable
fun toursDePageHumalis(): Int = LocalEntreeHumalis.current?.tours?.intValue ?: 0

/** Une page posée dans la navigation. */
@Composable
fun PageGardeeHumalis(nav: NavHostController, entree: NavBackStackEntry, contenu: @Composable () -> Unit) {
    val activite = activiteDe(LocalContext.current)
    val garde = remember(entree, activite) { ViewModelProvider(entree)[EntreeHumalis::class.java].also { it.attacher(activite) } }
    LaunchedEffect(nav, garde) { nav.currentBackStackEntryFlow.collect { garde.devant.value = it.id == entree.id } }
    DisposableEffect(nav, garde) { onDispose { garde.devant.value = nav.currentBackStackEntry?.id == entree.id } }
    // Quitter la page ferme le clavier, comme dans un navigateur : sinon il couvre la suivante. La première annonce est la page elle-même.
    val saisie = LocalFocusManager.current
    val clavier = LocalSoftwareKeyboardController.current
    DisposableEffect(nav, entree) {
        val ecoute = NavController.OnDestinationChangedListener { c, _, _ -> if (c.currentBackStackEntry?.id != entree.id) { saisie.clearFocus(); clavier?.hide() } }
        nav.addOnDestinationChangedListener(ecoute)
        onDispose { nav.removeOnDestinationChangedListener(ecoute) }
    }
    CompositionLocalProvider(LocalEntreeHumalis provides garde, content = contenu)
}

/** Un état de la page : retrouvé au retour. Avec « cle », refait quand elle change (le filtre d'un lien). */
@Composable
fun <T : Any> garder(cle: Any? = null, creer: () -> T): T {
    val entree = LocalEntreeHumalis.current ?: return remember(cle) { creer() }
    @Suppress("UNCHECKED_CAST")
    val saver = remember(entree) { Saver<EtatGarde<T>, Int>(save = { entree.numero(it) }, restore = { entree.objet(it) as EtatGarde<T>? }) }
    // Compose ne refait pas un état sauvegardé quand sa clé change : c'est fait ici.
    val garde = rememberSaveable(saver = saver) { EtatGarde(cle, creer()) }
    if (garde.cle != cle) { garde.cle = cle; garde.valeur = creer() }
    return garde.valeur
}

private class EtatGarde<T : Any>(var cle: Any?, var valeur: T)

/** Les gestes de la personne (envoyer, payer, se déconnecter…) : commencés, ils vont au bout, même si leur bouton ou leur page s'en va. */
val gestesHumalis = CoroutineScope(SupervisorJob() + AndroidUiDispatcher.Main)

/** Ce que fait une page, ou un composant. Ce qui n'est qu'un affichage (minuteries, écoutes, relectures) s'arrête avec elle ; ses gestes, non. */
class VieHumalis(private val entree: EntreeHumalis?) {
    private val taches = SupervisorJob()
    val portee get() = gestesHumalis
    private var arretee = false
    /** Retirée de l'écran, elle ne lance plus d'affichage : un geste qui finit après elle ne rouvre pas une minuterie. */
    val affichage: CoroutineScope get() = if (arretee) fermee else ouverte
    private val ouverte = CoroutineScope(taches + AndroidUiDispatcher.Main)
    private val fermee = CoroutineScope(SupervisorJob().apply { cancel() } + AndroidUiDispatcher.Main)
    val relances = HashMap<String, suspend () -> Unit>()
    val jetons = JetonsRequetes()
    private val faites = HashSet<String>()
    private val enRetard = HashSet<String>()
    /** L'heure de la dernière annonce relevée, et celle où la dernière lecture a commencé. */
    private val annoncees = HashMap<String, Long>()
    private val lues = HashMap<String, Long>()
    private val fins = LinkedHashSet<() -> Unit>()
    private var depart: Job? = null

    /** Page couverte : attend son retour. */
    suspend fun devant() { entree?.devant?.first { it } }

    /** Une annonce du serveur : relue tout de suite devant ; couverte, une seule fois au retour. */
    suspend fun relireDevant(cle: String, annoncee: Long, relire: suspend () -> Unit) {
        annoncees[cle] = annoncee
        if (entree == null || entree.devant.value) return relireSiBesoin(cle, relire)
        if (enRetard.add(cle)) affichage.launch { devant(); enRetard.remove(cle); relireSiBesoin(cle, relire) }
    }

    /** Une lecture commencée après la dernière annonce la montre déjà. */
    private suspend fun relireSiBesoin(cle: String, relire: suspend () -> Unit) {
        val lue = lues[cle]
        if (lue != null && lue - annoncees.getValue(cle) > 0) return
        lues[cle] = System.nanoTime()
        relire()
    }

    /** Vrai la première fois : une minuterie de la page ne repart pas à chaque retour. */
    fun premiere(nom: String): Boolean = faites.add(nom)

    /** Les minuteries posées par le chargement : celles d'avant s'arrêtent quand il repart. */
    fun departs(): CoroutineScope {
        depart?.cancel()
        if (arretee) return affichage
        return SupervisorJob(taches).let { depart = it; CoroutineScope(it + AndroidUiDispatcher.Main) }
    }

    fun aLaFin(fin: () -> Unit) { fins.add(fin) }

    fun arreter() {
        arretee = true
        taches.cancelChildren()
        fins.toList().forEach { it() }
        relances.clear()
        annoncees.clear()
        lues.clear()
        faites.clear()
        enRetard.clear()
        entree?.oublier(this)
    }

    fun reprendre() { arretee = false }
    fun suivre() { reprendre(); entree?.suivre(this) }
    /** La page n'est plus dans l'historique : un geste qui finit n'a plus à en revenir. */
    val quittee get() = entree?.quittee == true
    /** Retirée de la page (une condition, une ligne enlevée) alors que la page est devant. */
    fun retirer() { if (entree == null || entree.devant.value) arreter() }
}

@Composable
fun vieDePageHumalis(): VieHumalis {
    val entree = LocalEntreeHumalis.current
    val gardee = garder { VieHumalis(entree) }
    // Revenue à l'écran (une ligne d'une longue liste), elle montre de nouveau, dès ce dessin.
    val vie = remember(gardee) { gardee.apply { reprendre() } }
    DisposableEffect(vie) {
        vie.suivre()
        onDispose { vie.retirer() }
    }
    return vie
}
`;
