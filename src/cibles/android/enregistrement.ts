/**
 * « enregistrer audio dans note sans fenetre » sur Android (Enregistrement.kt) : MediaRecorder, en AAC (.m4a), sans écran.
 * Les règles du web : un seul à la fois, dix minutes au plus, quitter la page jette tout. L'application passe derrière :
 * Android coupe le micro, ce qui a été dit est rendu.
 */
export const ENREGISTREMENT_KT = String.raw`// Produit par Humalis : la voix enregistrée sans fenêtre.
package PAQUET

import android.Manifest
import android.content.pm.PackageManager
import android.media.MediaRecorder
import android.os.Build
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import java.io.File
import java.util.UUID
import kotlin.coroutines.resume
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine

/** Un enregistrement oublié s'arrête seul, et son fichier est rendu. */
private const val DUREE_MAX = 10 * 60 * 1000L

object EnregistrementHumalis {
    var enCours by mutableStateOf(false)
        private set
    private val portee = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var finir: ((Boolean) -> Unit)? = null
    private var ouvert: MediaRecorder? = null

    /** « onde du micro » : la force de la voix, de 0 à 1 ; la crête d'Android, ramenée à une moyenne. */
    fun niveau(): Double = try { (ouvert?.maxAmplitude ?: 0) / 32_767.0 * 0.4 } catch (_: IllegalStateException) { 0.0 }

    /** « arreter l'enregistrement » : le fichier est rendu à la phrase qui l'a commencé. */
    fun arreter() { finir?.invoke(true) }
    /** La page (ou le composant) qui enregistre se ferme : rien n'est gardé, le micro s'éteint. */
    fun jeter() { finir?.invoke(false) }

    suspend fun enregistrer(): Map<String, Any?>? {
        if (enCours) return null
        enCours = true
        // « Arrêter » peut arriver pendant que la personne répond à la demande du système.
        var voulu = true
        finir = { voulu = false }
        try {
            if (!Appli.contexte.packageManager.hasSystemFeature(PackageManager.FEATURE_MICROPHONE)) return renoncer("Cet appareil n'a pas de micro.")
            val permis = permission(Manifest.permission.RECORD_AUDIO)
            if (!voulu) return null
            if (!permis) return renoncer("L'accès au micro est refusé sur cet appareil.")
            val fichier = File(File(Appli.contexte.cacheDir, "humalis").apply { mkdirs() }, "audio-" + UUID.randomUUID() + ".m4a")
            val micro = ouvrir(fichier) ?: return renoncer("Le micro n'a pas pu être ouvert.")
            ouvert = micro
            return attendre(micro, fichier)
        } finally {
            finir = null
            enCours = false
        }
    }

    private fun renoncer(message: String): Map<String, Any?>? {
        Messages.afficher(message, "erreur")
        return null
    }

    private fun ouvrir(fichier: File): MediaRecorder? {
        @Suppress("DEPRECATION")
        val micro = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(Appli.contexte) else MediaRecorder()
        return try {
            micro.setAudioSource(MediaRecorder.AudioSource.MIC)
            micro.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            micro.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            micro.setAudioChannels(1)
            micro.setAudioEncodingBitRate(64_000)
            micro.setAudioSamplingRate(44_100)
            micro.setOutputFile(fichier.absolutePath)
            micro.prepare()
            micro.start()
            micro
        } catch (_: Exception) {
            micro.release()
            fichier.delete()
            null
        }
    }

    private suspend fun attendre(micro: MediaRecorder, fichier: File): Map<String, Any?>? = suspendCancellableCoroutine { suite ->
        val cycle = Activite.courante?.lifecycle
        val derriere = LifecycleEventObserver { _, evenement -> if (evenement == Lifecycle.Event.ON_STOP) arreter() }
        val minuterie = portee.launch {
            delay(DUREE_MAX)
            arreter()
        }
        var fini = false
        // Le système annonce une panne sur un de ses fils, et la page peut s'en aller sur un autre : tout finit sur celui de
        // l'écran, une seule fois.
        fun terminer(garder: Boolean, panne: Boolean = false) = portee.launch(Dispatchers.Main.immediate) {
            if (fini) return@launch
            fini = true
            ouvert = null
            if (panne) Messages.afficher("L'enregistrement a échoué.", "erreur")
            cycle?.removeObserver(derriere)
            // Arrêté tout de suite après le départ, le système n'a rien écrit et le dit par une erreur.
            val ecrit = try { micro.stop(); true } catch (_: RuntimeException) { false }
            micro.release()
            val garde = garder && ecrit && fichier.length() > 0L
            if (!garde) fichier.delete()
            if (suite.isActive) {
                suite.resume(if (garde) fiche("nom" to fichier.name, "taille" to fichier.length().toDouble(), "type" to "audio", "apercu" to "file://" + fichier.absolutePath, "mime" to "audio/mp4", "chemin" to fichier.absolutePath) else null)
            }
            minuterie.cancel()
        }
        finir = { terminer(it) }
        micro.setOnErrorListener { _, _, _ ->
            terminer(false, panne = true)
        }
        cycle?.addObserver(derriere)
        suite.invokeOnCancellation { terminer(false) }
    }
}
`;
