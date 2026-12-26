/** « .humalis-widget », ajouté à Dessin.kt : le bloc d'un widget, à la taille que l'écran d'accueil lui donne. */
export const WIDGET_DESSINE_KT = String.raw`
/** Un widget dessiné : la couleur de son bloc le remplit jusqu'aux bords arrondis, son contenu garde seize points de marge. */
@Composable
fun WidgetDessine(page: () -> StyleDessine, contenu: @Composable () -> Unit) {
    val d = LocalDensity.current
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val marge = with(d) { 16.dp.roundToPx() }
        val (l, h) = max(0, constraints.maxWidth - 2 * marge) to max(0, constraints.maxHeight - 2 * marge)
        Dessin.Regler(l / d.density.toDouble(), h / d.density.toDouble())
        val style = page()
        val rayon = with(d) { rayonDesWidgets(LocalView.current.context, density).toDp() }
        CompositionLocalProvider(LocalContexteDessin provides ContexteDessin(d.density.toDouble(), l.toDouble(), h.toDouble()), LocalEcritures provides memoireDesEcritures(), LocalNoeudDessin provides null) {
            Box(Modifier.fillMaxSize().graphicsLayer { clip = true; shape = androidx.compose.foundation.shape.RoundedCornerShape(rayon) }.drawBehind { drawRect(style.fonds.firstNotNullOfOrNull { it.c } ?: Color.Transparent) }) {
                Box(Modifier.placeDessin(marge, marge, l, h)) { RacineDessinee(StyleDessine.racine, Modifier.fillMaxSize()) { BoiteDessinee(style, contenu = contenu) } }
            }
        }
    }
}

/** L'arrondi que le système donne à tous les widgets, en pixels ; seize points avant Android 12. */
private fun rayonDesWidgets(contexte: android.content.Context, densite: Float): Float =
    if (Build.VERSION.SDK_INT >= 31) contexte.resources.getDimension(android.R.dimen.system_app_widget_background_radius) else 16 * densite
`;

/** ImagesDeWidgets.kt : un widget n'affiche que des vues simples ; celui d'une application dessinée est donc son image, en clair et en sombre. */
export const IMAGES_DE_WIDGETS_KT = String.raw`package PAQUET

import android.app.Presentation
import android.content.Context
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.SurfaceTexture
import android.graphics.drawable.Icon
import android.hardware.display.DisplayManager
import android.os.Build
import android.view.Surface
import android.view.ViewGroup
import android.widget.RemoteViews
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.layer.GraphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.node.RootForTest
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.unit.DpSize
import androidx.glance.GlanceModifier
import androidx.glance.LocalSize
import androidx.glance.action.clickable
import androidx.glance.appwidget.AndroidRemoteViews
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.layout.fillMaxSize
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleRegistry
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.navigation.NavHostController
import androidx.savedstate.SavedStateRegistryController
import androidx.savedstate.SavedStateRegistryOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import kotlin.math.roundToInt
import kotlin.math.sqrt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/** Un widget dessiné, en clair et en sombre, et ce qu'un lecteur d'écran en dit. */
class ImageDeWidget(val clair: Bitmap, val sombre: Bitmap, val texte: String)

/** Le contenu Glance d'un widget dessiné : son image, qui ouvre l'application. */
@Composable
fun WidgetEnImage(contexte: Context, ouvrir: android.content.Intent, vue: @Composable (NavHostController) -> Unit) {
    val taille = LocalSize.current
    var image by remember { mutableStateOf<ImageDeWidget?>(null) }
    LaunchedEffect(taille, ImagesDeWidgets.tour) { image = ImagesDeWidgets.dessiner(contexte.applicationContext, taille, vue) }
    val lue = image
    val vues = RemoteViews(contexte.packageName, R.layout.widget_dessine)
    if (lue != null) {
        vues.setContentDescription(R.id.widget_dessine, lue.texte)
        if (Build.VERSION.SDK_INT >= 31) vues.setIcon(R.id.widget_dessine, "setImageIcon", Icon.createWithBitmap(lue.clair), Icon.createWithBitmap(lue.sombre))
        else vues.setImageViewBitmap(R.id.widget_dessine, if (contexte.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES) lue.sombre else lue.clair)
    }
    AndroidRemoteViews(vues, GlanceModifier.fillMaxSize().clickable(actionStartActivity(ouvrir)))
}

object ImagesDeWidgets {
    private val seul = Mutex()
    /** Change quand les valeurs ont changé : un widget déjà affiché refait son image. */
    var tour by mutableIntStateOf(0)
        private set
    fun refaire() { tour++ }

    /** Rend à l'application ce que le dessin en cours lui empruntait : son thème, et la largeur qui choisit ses styles. */
    private var rendre: (() -> Unit)? = null
    private fun devant() = Activite.courante?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.STARTED) == true

    /** L'application revient à l'écran : le dessin commencé s'arrête là, et se refera quand elle le quittera. */
    fun ceder() { rendre?.invoke() }

    /**
     * Le contenu se dessine dans un écran invisible, avec les mêmes éléments que les pages : une fois en clair, une fois en sombre. L'image
     * reste sous la mémoire qu'Android accorde à un widget. Le thème et la largeur sont ceux de toute l'application : jamais pendant qu'elle
     * est à l'écran, où ses pages passeraient au clair puis au sombre.
     */
    suspend fun dessiner(contexte: Context, taille: DpSize, vue: @Composable (NavHostController) -> Unit): ImageDeWidget = seul.withLock {
        withContext(Dispatchers.Main) {
            var image: ImageDeWidget? = null
            while (image == null) {
                while (devant()) delay(500)
                image = essayer(contexte, taille, vue)
            }
            image
        }
    }

    /** Une image, ou rien si l'application est revenue à l'écran entre-temps. */
    private suspend fun essayer(contexte: Context, taille: DpSize, vue: @Composable (NavHostController) -> Unit): ImageDeWidget? {
        val ecran = contexte.resources.displayMetrics
        val (l, h) = taille.width.value to taille.height.value
        val pixels = l * h * ecran.density * ecran.density
        val permis = ecran.widthPixels.toFloat() * ecran.heightPixels * 0.35f
        val densite = ecran.density * if (pixels > permis) sqrt(permis / pixels) else 1f
        val (large, haut) = (l * densite).roundToInt().coerceAtLeast(1) to (h * densite).roundToInt().coerceAtLeast(1)
        val texture = SurfaceTexture(false).apply { setDefaultBufferSize(large, haut) }
        val surface = Surface(texture)
        val affichage = (contexte.getSystemService(Context.DISPLAY_SERVICE) as DisplayManager)
            .createVirtualDisplay("widget", large, haut, (densite * 160).roundToInt(), surface, DisplayManager.VIRTUAL_DISPLAY_FLAG_OWN_CONTENT_ONLY)
        val hote = HoteDeWidget()
        val presentation = Presentation(contexte, affichage.display)
        val avant = Dessin.varianteLue()
        var vueCompose: ComposeView? = null
        var fini = false
        val finir = {
            if (!fini) {
                fini = true
                vueCompose?.disposeComposition()
                Apparence.imposer(null)
                Dessin.remettre(avant)
                hote.finir()
                presentation.dismiss()
                affichage.release()
                surface.release()
                texture.release()
            }
        }
        rendre = finir
        try {
            lateinit var couche: GraphicsLayer
            val dessinee = ComposeView(presentation.context).apply {
                setViewTreeLifecycleOwner(hote)
                setViewTreeSavedStateRegistryOwner(hote)
                setContent {
                    couche = rememberGraphicsLayer()
                    val nav = remember { NavHostController(contexte) }
                    Box(Modifier.requiredSize(taille).drawWithContent { couche.record { this@drawWithContent.drawContent() }; drawLayer(couche) }) { vue(nav) }
                }
            }
            vueCompose = dessinee
            presentation.window?.decorView?.let { it.setViewTreeLifecycleOwner(hote); it.setViewTreeSavedStateRegistryOwner(hote) }
            presentation.window?.setBackgroundDrawable(null)
            presentation.setContentView(dessinee, ViewGroup.LayoutParams(large, haut))
            presentation.show()
            suspend fun prise(sombre: Boolean): Bitmap? {
                if (fini) return null
                Apparence.imposer(sombre)
                // Les images du style se lisent à côté : la vue se redessine quand elles arrivent.
                delay(if (sombre) 150 else 350)
                if (fini) return null
                return couche.toImageBitmap().asAndroidBitmap().let { if (it.config == Bitmap.Config.HARDWARE) it.copy(Bitmap.Config.ARGB_8888, false) else it }
            }
            val clair = prise(false) ?: return null
            val sombre = prise(true) ?: return null
            return ImageDeWidget(clair, sombre, dessinee.getChildAt(0).let { it as? RootForTest }?.semanticsOwner?.unmergedRootSemanticsNode?.let(::textes).orEmpty().let { l -> l.filterIndexed { i, t -> i == 0 || t != l[i - 1] } }.joinToString(", "))
        } catch (e: RuntimeException) {
            // L'écran invisible s'est fermé pendant la photo : ce n'est pas une panne.
            if (fini && e !is kotlinx.coroutines.CancellationException) return null
            throw e
        } finally {
            finir()
            rendre = null
        }
    }

    private fun textes(n: SemanticsNode): List<String> =
        (n.config.getOrNull(SemanticsProperties.ContentDescription) ?: n.config.getOrNull(SemanticsProperties.Text)?.map { it.text }).orEmpty().filter { it.isNotBlank() } + n.children.flatMap(::textes)
}

/** Ce qu'une vue Compose attend de son écran : une vie, et un état gardé (vide). */
private class HoteDeWidget : SavedStateRegistryOwner {
    private val vie = LifecycleRegistry(this)
    private val garde = SavedStateRegistryController.create(this)
    init { garde.performRestore(null); vie.currentState = Lifecycle.State.RESUMED }
    override val lifecycle: Lifecycle get() = vie
    override val savedStateRegistry get() = garde.savedStateRegistry
    fun finir() { vie.currentState = Lifecycle.State.DESTROYED }
}
`;

/** La seule vue d'un widget dessiné. */
export const WIDGET_DESSINE_XML = `<?xml version="1.0" encoding="utf-8"?>
<!-- Produit par Humalis : l'image d'un widget dessiné. -->
<ImageView xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_dessine"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:scaleType="fitXY" />
`;

/** Le dedans d'un widget, sans ses marges : le CSS y est résolu une première fois ; il se place ensuite à la vraie taille. */
export const TAILLES_WIDGET_ANDROID: Record<string, { largeur: number; hauteur: number }> = { petite: { largeur: 126, hauteur: 126 }, moyenne: { largeur: 306, hauteur: 126 }, grande: { largeur: 306, hauteur: 322 } };
