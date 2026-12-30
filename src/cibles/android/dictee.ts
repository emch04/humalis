/**
 * « dicter dans champ "Message" » sur Android. Les règles : commun/dictee.ts.
 *
 * - Dictee.kt : le texte, les fins (silence, dix minutes, application derrière), l'état lu par les pages.
 * - MoteurDictee.kt : la reconnaissance du système. Sur l'appareil, Android 13 et plus, l'application lit elle-même le micro et
 *   donne le son en session découpée : aucun silence ne la coupe, aucun bip. Avant, et pour le service du téléphone (« sinon en
 *   ligne »), l'écoute s'arrête après chaque phrase : elle reprend aussitôt.
 */
import { chaineKotlin } from './noms.js';
import type { Application } from '../../ri/types.js';
import { DICTEE_MAX, dictees, MESSAGES_DICTEE as M, SILENCE_DE_DICTEE } from '../commun/dictee.js';

const k = chaineKotlin;

export function dicteeKotlin(application: Application): string {
  const premiere = dictees(application)[0];
  return String.raw`// Produit par Humalis : le texte dicté, écrit pendant que la personne parle.
package PAQUET

import android.Manifest
import android.content.pm.PackageManager
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.selects.select
import kotlinx.coroutines.withContext

private const val SILENCE = ${SILENCE_DE_DICTEE}L
private const val DUREE_MAX = ${DICTEE_MAX}L

/** Le texte d'une dictée, posé après ce qui est écrit : « texte » est ce qui est entendu de la phrase en cours. */
class TexteDicteHumalis(private val lire: () -> String, private val ecrire: (String) -> Unit) {
    private var base = ""
    private var dernier: String? = null
    private var vus = 0
    private var sautes = 0

    private fun joindre(avant: String, suite: String): String = when {
        suite.isEmpty() -> avant
        avant.isEmpty() -> suite.replaceFirstChar { it.uppercase() }
        else -> avant + (if (avant.last().isWhitespace() || suite.first() in ".,;:!?…)") "" else " ") + suite
    }

    fun poser(texte: String, sure: Boolean) {
        val actuel = lire()
        // La personne a écrit (ou vidé le champ) : ce qui était affiché est à elle, et ces mots ne reviennent pas.
        if (actuel != dernier) { base = actuel; sautes = vus }
        val entendus = texte.split(Regex("\\s+")).filter { it.isNotEmpty() }
        val complet = joindre(base, entendus.drop(sautes).joinToString(" "))
        dernier = complet
        if (complet != actuel) ecrire(complet)
        vus = entendus.size
        if (sure) { base = complet; vus = 0; sautes = 0 }
    }
}

/** Ce qui reconnaît la voix : il rend la phrase en cours, puis la dit sûre. « finir » attend ses derniers mots et rend le micro. */
interface MoteurDicteeHumalis {
    suspend fun commencer(surTexte: (String, Boolean) -> Unit, surEchec: (String) -> Unit)
    suspend fun finir()
}

object DicteeHumalis {
    var enCours by mutableStateOf(false)
        private set
    private var reponse by mutableStateOf(false)
    private var demandee = false
    private val portee = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var fin: CompletableDeferred<Unit>? = null
    private var rendu: CompletableDeferred<Unit>? = null

    /** « si la dictee est possible : » : demandé une fois, à la première lecture. */
    fun possible(langue: String = ${k(premiere?.langue ?? 'fr')}, enLigne: Boolean = ${premiere?.enLigne === true}): Boolean {
        if (!demandee) {
            demandee = true
            portee.launch { reponse = aUnMicro() && dicteeDisponible(langue, enLigne) }
        }
        return reponse
    }

    private fun aUnMicro() = Appli.contexte.packageManager.hasSystemFeature(PackageManager.FEATURE_MICROPHONE)

    /** « arreter la dictee », ou la page qui se ferme : ce qui est écrit reste. */
    fun arreter() { fin?.complete(Unit) }

    /** Avant un enregistrement ou une conversation : la dictée finit, et le micro est rendu. */
    suspend fun finir() { arreter(); rendu?.await() }

    /** Écoute jusqu'à « arreter la dictee », la page quittée, 30 secondes de silence ou dix minutes. Vrai si tout s'est bien passé. */
    suspend fun dicter(langue: String, enLigne: Boolean = false, occupe: Boolean = false, lire: () -> String, ecrire: (String) -> Unit): Boolean = try {
        dicterOuEchouer(langue, enLigne, occupe, lire, ecrire)
        true
    } catch (erreur: ErreurHumalis) {
        Messages.afficher(erreur.raison, "erreur")
        false
    }

    suspend fun dicterOuEchouer(langue: String, enLigne: Boolean = false, occupe: Boolean = false, lire: () -> String, ecrire: (String) -> Unit): Unit = withContext(Dispatchers.Main) {
        if (enCours) return@withContext
        if (occupe) throw ErreurHumalis(${k(M.occupe)})
        enCours = true
        val arret = CompletableDeferred<Unit>().also { fin = it }
        val micro = CompletableDeferred<Unit>().also { rendu = it }
        var echec: String? = null
        var moteur: MoteurDicteeHumalis? = null
        val minuteries = mutableListOf<Job>()
        fun apres(duree: Long) = portee.launch { delay(duree); arreter() }
        val derriere = LifecycleEventObserver { _, evenement -> if (evenement == Lifecycle.Event.ON_STOP) arreter() }
        val cycle = Activite.courante?.lifecycle
        try {
            if (!aUnMicro()) throw ErreurHumalis(${k(M.sansMicro)})
            if (!permission(Manifest.permission.RECORD_AUDIO)) throw ErreurHumalis(${k(M.micro)})
            if (arret.isCompleted) return@withContext
            val texte = TexteDicteHumalis(lire, ecrire)
            // Le système peut installer la langue : « arreter la dictee » n'attend pas la fin.
            val depart = portee.async {
                val trouve = moteurDeDictee(langue, enLigne).also { moteur = it }
                trouve.commencer({ entendu, sure ->
                    // Les derniers mots, rendus après l'arrêt, ne relancent rien.
                    if (entendu.isNotBlank() && minuteries.isNotEmpty() && !arret.isCompleted) { minuteries[0].cancel(); minuteries[0] = apres(SILENCE) }
                    texte.poser(entendu, sure)
                }, { raison -> echec = raison; arreter() })
            }
            try {
                select { depart.onAwait {}; arret.onAwait {} }
            } finally { if (!depart.isCompleted) depart.cancel() }
            minuteries += apres(SILENCE)
            minuteries += apres(DUREE_MAX)
            cycle?.addObserver(derriere)
            arret.await()
        } finally {
            withContext(NonCancellable) {
                minuteries.forEach { it.cancel() }
                cycle?.removeObserver(derriere)
                moteur?.finir()
                fin = null
                rendu = null
                enCours = false
                micro.complete(Unit)
            }
        }
        echec?.let { throw ErreurHumalis(it) }
        Unit
    }
}
`;
}

export const MOTEUR_DICTEE_KT = String.raw`// Produit par Humalis : la reconnaissance de la parole du système, pour la dictée.
package PAQUET

import android.annotation.SuppressLint
import android.content.Intent
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Build
import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.speech.ModelDownloadListener
import android.speech.RecognitionListener
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.util.Log
import androidx.annotation.RequiresApi
import java.io.IOException
import java.util.Locale
import kotlin.concurrent.thread
import kotlin.coroutines.resume
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull

private const val TAUX = 16_000
private val REGIONS = mapOf("fr" to "fr-FR", "en" to "en-US", "es" to "es-ES", "pt" to "pt-PT", "sw" to "sw-KE", "ln" to "ln-CD")
private fun regionDe(langue: String) = REGIONS[langue.take(2)] ?: langue

private fun intentionDeDictee(langue: String, source: ParcelFileDescriptor? = null) = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
    putExtra(RecognizerIntent.EXTRA_LANGUAGE, langue)
    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
    putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
    if (Build.VERSION.SDK_INT >= 33) putExtra(RecognizerIntent.EXTRA_ENABLE_FORMATTING, RecognizerIntent.FORMATTING_OPTIMIZE_LATENCY)
    if (source != null && Build.VERSION.SDK_INT >= 33) {
        putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, source)
        putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
        putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
        putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, TAUX)
        putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, RecognizerIntent.EXTRA_AUDIO_SOURCE)
    }
}

@RequiresApi(33)
private suspend fun soutienDe(reconnaisseur: SpeechRecognizer, langue: String): RecognitionSupport? = withTimeoutOrNull(10_000) {
    suspendCancellableCoroutine { suite ->
        reconnaisseur.checkRecognitionSupport(intentionDeDictee(regionDe(langue)), Appli.contexte.mainExecutor, object : RecognitionSupportCallback {
            override fun onSupportResult(soutien: RecognitionSupport) { if (suite.isActive) suite.resume(soutien) }
            override fun onError(erreur: Int) { if (suite.isActive) suite.resume(null) }
        })
    }
}

/** La langue (« fr ») ou l'une de ses régions, celle de l'appareil d'abord. */
private fun langueParmi(liste: List<String>, langue: String): String? {
    val region = Locale.getDefault().country
    return liste.filter { it.equals(langue, true) || it.startsWith("$langue-", true) }.sortedByDescending { it.endsWith("-$region", true) }.firstOrNull()
}

private fun surLAppareil() = Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(Appli.contexte)

/** « si la dictee est possible : » */
suspend fun dicteeDisponible(langue: String, enLigne: Boolean): Boolean {
    if (enLigne && SpeechRecognizer.isRecognitionAvailable(Appli.contexte)) return true
    if (Build.VERSION.SDK_INT < 31 || !surLAppareil()) return false
    if (Build.VERSION.SDK_INT < 33) return true
    val reconnaisseur = SpeechRecognizer.createOnDeviceSpeechRecognizer(Appli.contexte)
    return try {
        val soutien = soutienDe(reconnaisseur, langue)
        soutien != null && langueParmi(soutien.installedOnDeviceLanguages + soutien.pendingOnDeviceLanguages + soutien.supportedOnDeviceLanguages, langue) != null
    } finally { reconnaisseur.destroy() }
}

/** Celui qui reconnaît cette langue. Sans « sinon en ligne », il est sur l'appareil, ou la dictée est refusée. */
suspend fun moteurDeDictee(langue: String, enLigne: Boolean): MoteurDicteeHumalis {
    if (Build.VERSION.SDK_INT >= 31 && surLAppareil()) {
        val reconnaisseur = SpeechRecognizer.createOnDeviceSpeechRecognizer(Appli.contexte)
        var garde = false
        try {
            if (Build.VERSION.SDK_INT < 33) {
                garde = true
                return MoteurDuSystemeHumalis(reconnaisseur, regionDe(langue), decoupe = false)
            }
            langueInstallee(reconnaisseur, langue, installer = !enLigne)?.let {
                garde = true
                return MoteurDuSystemeHumalis(reconnaisseur, it, decoupe = true)
            }
        } finally { if (!garde) reconnaisseur.destroy() }
        if (!enLigne) throw ErreurHumalis(${k(M.langue)})
    }
    if (!enLigne || !SpeechRecognizer.isRecognitionAvailable(Appli.contexte)) throw ErreurHumalis(${k(M.indisponible)})
    return MoteurDuSystemeHumalis(SpeechRecognizer.createSpeechRecognizer(Appli.contexte), regionDe(langue), decoupe = false)
}

@RequiresApi(33)
private suspend fun langueInstallee(reconnaisseur: SpeechRecognizer, langue: String, installer: Boolean): String? {
    val soutien = soutienDe(reconnaisseur, langue) ?: return null
    langueParmi(soutien.installedOnDeviceLanguages, langue)?.let { return it }
    val voulue = langueParmi(soutien.pendingOnDeviceLanguages + soutien.supportedOnDeviceLanguages, langue)
    if (voulue == null || !installer) return null
    // Le système peut demander son accord à la personne (taille du modèle) : on l'attend trois minutes au plus.
    if (Build.VERSION.SDK_INT < 34) reconnaisseur.triggerModelDownload(intentionDeDictee(voulue))
    else if (withTimeoutOrNull(180_000) {
        suspendCancellableCoroutine<Boolean> { suite ->
            reconnaisseur.triggerModelDownload(intentionDeDictee(voulue), Appli.contexte.mainExecutor, object : ModelDownloadListener {
                override fun onProgress(avancement: Int) {}
                override fun onSuccess() { if (suite.isActive) suite.resume(true) }
                override fun onScheduled() { if (suite.isActive) suite.resume(false) }
                override fun onError(erreur: Int) { if (suite.isActive) suite.resume(false) }
            })
        }
    } == true) return voulue
    throw ErreurHumalis(${k(M.installation)})
}

/** « decoupe » : l'application lit le micro et donne le son, en une seule session. Sinon le système écoute, phrase après phrase. */
/** « onde du micro » : la force de la voix dictée, de 0 à 1. */
object NiveauDeDictee { @Volatile var niveau = 0.0 }

private class MoteurDuSystemeHumalis(private val reconnaisseur: SpeechRecognizer, private val langue: String, private val decoupe: Boolean) : MoteurDicteeHumalis {
    private val portee = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var surTexte: (String, Boolean) -> Unit = { _, _ -> }
    private var surEchec: (String) -> Unit = {}
    private var entendu = ""
    private var pannes = 0
    private val ferme = CompletableDeferred<Unit>()
    private var finie = false
    @Volatile private var micro: AudioRecord? = null
    @Volatile private var tube: ParcelFileDescriptor.AutoCloseOutputStream? = null

    override suspend fun commencer(surTexte: (String, Boolean) -> Unit, surEchec: (String) -> Unit) {
        this.surTexte = surTexte
        this.surEchec = surEchec
        if (decoupe) ouvrirLeMicro()
        reconnaisseur.setRecognitionListener(ecoute)
        ecouter()
    }

    @SuppressLint("MissingPermission") // Demandée avant, dans DicteeHumalis.
    private fun ouvrirLeMicro() {
        val taille = maxOf(AudioRecord.getMinBufferSize(TAUX, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT), TAUX)
        val nouveau = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, TAUX, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, taille)
        if (nouveau.state != AudioRecord.STATE_INITIALIZED) {
            nouveau.release()
            throw ErreurHumalis(${k(M.sansMicro)})
        }
        nouveau.startRecording()
        micro = nouveau
        thread(name = "dictee") {
            val morceau = ByteArray(TAUX / 5)
            while (micro === nouveau) {
                val lus = nouveau.read(morceau, 0, morceau.size)
                if (lus < 0) break
                // Le service a fermé son côté : l'écoute suivante ouvre un autre tube.
                try { tube?.write(morceau, 0, lus) } catch (_: IOException) { tube = null }
            }
            nouveau.release()
        }
    }

    private fun ecouter() {
        entendu = ""
        if (!decoupe) return reconnaisseur.startListening(intentionDeDictee(langue))
        val (lecture, ecriture) = ParcelFileDescriptor.createPipe()
        reconnaisseur.startListening(intentionDeDictee(langue, lecture))
        // Le service a sa propre copie : la nôtre se ferme, pour que la fin de l'un se voie chez l'autre.
        portee.launch { delay(2_000); try { lecture.close() } catch (_: IOException) { } }
        tube = ParcelFileDescriptor.AutoCloseOutputStream(ecriture)
    }

    private fun fermerLeTube() {
        val ancien = tube
        tube = null
        thread { try { ancien?.close() } catch (_: IOException) { } }
    }

    /** L'écoute s'est arrêtée : les mots affichés restent, et une autre commence si la dictée continue. */
    private fun reprendre(attente: Long) {
        if (entendu.isNotEmpty()) surTexte(entendu, true)
        entendu = ""
        if (decoupe) fermerLeTube()
        if (finie) { ferme.complete(Unit); return }
        portee.launch { delay(attente); if (!finie) ecouter() else ferme.complete(Unit) }
    }

    private fun textes(b: Bundle?) = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
    private fun sure(b: Bundle?) {
        val texte = textes(b)
        if (texte.isNotBlank()) { pannes = 0; surTexte(texte, true); entendu = "" }
    }

    private val ecoute = object : RecognitionListener {
        override fun onReadyForSpeech(p: Bundle?) {}
        override fun onBeginningOfSpeech() {}
        // En décibels, de -2 (silence) à 10 (voix forte).
        override fun onRmsChanged(v: Float) { NiveauDeDictee.niveau = ((v + 2) / 12.0).coerceIn(0.0, 1.0).let { it * it * 0.3 } }
        override fun onBufferReceived(b: ByteArray?) {}
        override fun onEndOfSpeech() {}
        override fun onEvent(t: Int, p: Bundle?) {}
        override fun onPartialResults(p: Bundle?) {
            val texte = textes(p)
            if (texte.isNotBlank() && texte != entendu) { pannes = 0; entendu = texte; surTexte(texte, false) }
        }
        override fun onSegmentResults(segment: Bundle) = sure(segment)
        override fun onEndOfSegmentedSession() = reprendre(100)
        override fun onResults(resultats: Bundle?) { sure(resultats); reprendre(50) }
        override fun onError(erreur: Int) {
            val raison = when (erreur) {
                SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> null
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> ${k(M.micro)}
                SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT, SpeechRecognizer.ERROR_SERVER -> ${k(M.reseau)}
                12, 13 -> ${k(M.langue)} // Langue inconnue, ou pas encore installée (Android 12).
                else -> ${k(M.echec)}
            }
            if (raison != null) {
                Log.i("Humalis", "dicter : la reconnaissance s'arrête (erreur $erreur)")
                pannes++
                // Un service occupé se libère, un réseau revient : trois essais avant de le dire.
                if (!finie && (pannes > 3 || erreur in listOf(SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS, 12, 13))) { surEchec(raison); return }
            }
            reprendre(if (raison == null) 50 else 500L * pannes)
        }
    }

    override suspend fun finir() {
        finie = true
        micro?.let { it.stop() }
        micro = null
        if (decoupe) fermerLeTube() else reconnaisseur.stopListening()
        // Les derniers mots arrivent juste après.
        withTimeoutOrNull(2_500) { ferme.await() }
        if (entendu.isNotEmpty()) surTexte(entendu, true)
        portee.cancel()
        reconnaisseur.destroy()
    }
}
`;
