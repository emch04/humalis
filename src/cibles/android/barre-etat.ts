/**
 * L'heure et les icônes du système, posées sur une page dessinée : claires sur un haut sombre, sombres sur un haut clair. Une image
 * peut couvrir le haut d'une page en thème clair, et l'application peut choisir un autre thème que l'appareil : la couleur se lit
 * donc à l'écran, là où ces icônes se posent, après chaque changement.
 */
export const BARRE_ETAT_KT = String.raw`package PAQUET

import android.app.Activity
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Rect
import android.os.Handler
import android.os.Looper
import android.view.PixelCopy
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

internal object BarreDEtat {
    private const val ATTENTE = 120L

    /** Le haut de la page est-il clair ? La moyenne de ce qui s'y voit, comme l'œil la pèse. */
    fun estClair(couleurs: IntArray): Boolean = couleurs.isNotEmpty() && couleurs.sumOf { 0.299 * Color.red(it) + 0.587 * Color.green(it) + 0.114 * Color.blue(it) } / couleurs.size > 127.5

    /** Relit le haut de l'écran après un dessin, une fois au plus par dixième de seconde ; un écran immobile ne coûte rien. */
    fun suivre(activite: Activity) {
        val vue = activite.window.decorView
        val fil = Handler(Looper.getMainLooper())
        var prevue = false
        vue.viewTreeObserver.addOnDrawListener {
            if (!prevue) {
                prevue = true
                fil.postDelayed({ prevue = false; if (!activite.isDestroyed) lire(activite, fil) }, ATTENTE)
            }
        }
    }

    private fun lire(activite: Activity, fil: Handler) {
        val vue = activite.window.decorView
        val haut = ViewCompat.getRootWindowInsets(vue)?.getInsets(WindowInsetsCompat.Type.statusBars())?.top ?: 0
        if (haut <= 0 || vue.width <= 0) return
        val image = Bitmap.createBitmap(24, 2, Bitmap.Config.ARGB_8888)
        // Une fenêtre qui n'a pas encore, ou plus, de surface ne se lit pas : les icônes gardent leur couleur.
        runCatching {
            PixelCopy.request(activite.window, Rect(0, 0, vue.width, haut), image, { resultat ->
                if (resultat == PixelCopy.SUCCESS && !activite.isDestroyed) {
                    val couleurs = IntArray(image.width * image.height)
                    image.getPixels(couleurs, 0, image.width, 0, 0, image.width, image.height)
                    val clair = estClair(couleurs)
                    val reglage = WindowCompat.getInsetsController(activite.window, vue)
                    if (reglage.isAppearanceLightStatusBars != clair) reglage.isAppearanceLightStatusBars = clair
                }
                image.recycle()
            }, fil)
        }
    }
}
`;
