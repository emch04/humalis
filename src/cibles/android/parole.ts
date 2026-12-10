/**
 * La parole sur Android (IA7, P8 et P9) : le fichier `Parole.kt`.
 * - « transcrire note dans texte_dit » : Android 13+ et `SpeechRecognizer.isOnDeviceRecognitionAvailable` :
 *   `createOnDeviceSpeechRecognizer` reçoit le son décodé (PCM 16 bits mono 16 kHz, `EXTRA_AUDIO_SOURCE`) ; le modèle
 *   de la langue est installé par le système au besoin (`triggerModelDownload`). Jamais la reconnaissance par le
 *   réseau. (whisper.cpp n'est pas encore lié sur Android : un modèle déclaré n'y sert pas encore.)
 * - « lire a voix haute texte_dit » : `TextToSpeech`, avec une voix qui n'a pas besoin du réseau.
 */
import type { Application } from '../../ri/types.js';
import { DUREE_MAX_SECONDES, MESSAGES_PAROLE, TAUX_PAROLE, emploiDeLaParole, langueParole } from '../commun/parole.js';
import { chaineKotlin } from './noms.js';

export const utiliseParoleAndroid = (application: Application): boolean => {
  const emploi = emploiDeLaParole(application);
  return emploi.transcrire !== undefined || emploi.lire !== undefined;
};

const k = chaineKotlin;

export function paroleKotlin(application: Application): string {
  const emploi = emploiDeLaParole(application);
  const transcrire = emploi.transcrire !== undefined;
  return `// Produit par Humalis : la parole (« transcrire … dans … », « lire a voix haute … »), sur l'appareil.
package PAQUET

import android.speech.tts.TextToSpeech
import android.util.Log
import java.util.Locale
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.withTimeoutOrNull
${transcrire ? `import android.content.Intent
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.os.Build
import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.speech.ModelDownloadListener
import android.speech.RecognitionListener
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.annotation.RequiresApi
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.coroutines.resume
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
` : ''}
/** La langue de la parole : celle de l'application. */
object ParoleHumalis {
    const val LANGUE = ${k(langueParole(application))}
}

// ─── Lire à voix haute : les voix du système ─────────────────────────────

object LecteurVoixHumalis {
    private var moteur: TextToSpeech? = null
    private var pret: CompletableDeferred<Boolean>? = null

    private suspend fun moteurPret(): TextToSpeech? {
        val attente = pret ?: CompletableDeferred<Boolean>().also { promesse ->
            pret = promesse
            moteur = TextToSpeech(Appli.contexte) { statut -> promesse.complete(statut == TextToSpeech.SUCCESS) }
        }
        if (withTimeoutOrNull(5000) { attente.await() } == true) return moteur
        moteur?.shutdown()
        moteur = null
        pret = null
        return null
    }

    /** La lecture démarre, la suite continue ; une nouvelle lecture remplace la précédente. */
    suspend fun lire(texte: String) {
        val propre = texte.trim()
        if (propre.isEmpty()) return
        val tts = moteurPret() ?: return Messages.afficher(${k(MESSAGES_PAROLE.lectureEchec)}, "erreur")
        val langue = Locale.forLanguageTag(ParoleHumalis.LANGUE)
        val aucune = ${k(MESSAGES_PAROLE.aucuneVoix('LANGUE'))}.replace("LANGUE", ParoleHumalis.LANGUE)
        val etat = tts.setLanguage(langue)
        if (etat == TextToSpeech.LANG_MISSING_DATA || etat == TextToSpeech.LANG_NOT_SUPPORTED) return Messages.afficher(aucune, "erreur")
        // Une voix de la langue qui n'a pas besoin du réseau : le texte ne part pas vers un service.
        val voix = tts.voices.orEmpty().filter {
            it.locale.language == langue.language && !it.isNetworkConnectionRequired &&
                !it.features.orEmpty().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)
        }.maxByOrNull { it.quality }
        if (voix == null) return Messages.afficher(aucune, "erreur")
        tts.voice = voix
        val resultat = tts.speak(propre, TextToSpeech.QUEUE_FLUSH, null, "humalis-" + System.nanoTime())
        if (resultat != TextToSpeech.SUCCESS) return Messages.afficher(${k(MESSAGES_PAROLE.lectureEchec)}, "erreur")
        Log.i("Humalis", "lire a voix haute (#{voix.name}) : #{propre}")
    }
}

/** « lire a voix haute texte ». */
suspend fun lireAVoixHaute(texte: String) = LecteurVoixHumalis.lire(texte)
${transcrire ? transcriptionKotlin() : ''}`;
}

function transcriptionKotlin(): string {
  return `
// ─── Transcrire : sur l'appareil seulement ───────────────────────────────

class ErreurParoleHumalis(message: String) : Exception(message)

object TranscriptionHumalis {
    private const val DUREE_MAX_US = ${DUREE_MAX_SECONDES}_000_000L
    private const val TAUX = ${TAUX_PAROLE}
    private val vide = ErreurParoleHumalis(${k(MESSAGES_PAROLE.vide)})
    private val pasUnSon = ErreurParoleHumalis(${k(MESSAGES_PAROLE.pasUnSon)})
    private val tropLong = ErreurParoleHumalis(${k(MESSAGES_PAROLE.tropLong)})
    private val rienEntendu = ErreurParoleHumalis(${k(MESSAGES_PAROLE.rienEntendu)})
    private val indisponible = ErreurParoleHumalis(${k(MESSAGES_PAROLE.indisponible)})
    private val installation = ErreurParoleHumalis(${k(MESSAGES_PAROLE.installation)})

    /** Le texte reconnu dans le son, ou une erreur lisible par la personne. */
    suspend fun transcrire(valeur: Any?): String {
        val chemin = champ(valeur, "chemin") as? String ?: throw pasUnSon
        val mime = texte(champ(valeur, "mime"))
        if (!mime.startsWith("audio/") && !mime.startsWith("video/")) throw pasUnSon
        val fichier = File(chemin)
        if (!fichier.exists() || fichier.length() == 0L) throw vide
        val pcm = withContext(Dispatchers.IO) { pcm16k(fichier) }
        if (Build.VERSION.SDK_INT < 33) Log.i("Humalis", "transcrire : la reconnaissance sur l'appareil à partir d'un son demande Android 13")
        else if (!SpeechRecognizer.isOnDeviceRecognitionAvailable(Appli.contexte)) Log.i("Humalis", "transcrire : aucune reconnaissance sur l'appareil ici")
        else avecReconnaissanceAndroid(pcm)?.let { return it }
        throw indisponible
    }

    /** Le son décodé (MediaExtractor, MediaCodec), ramené en PCM 16 bits mono 16 kHz. */
    private fun pcm16k(fichier: File): ShortArray {
        val extracteur = MediaExtractor()
        try {
            try { extracteur.setDataSource(fichier.absolutePath) } catch (e: Exception) { throw pasUnSon }
            val piste = (0 until extracteur.trackCount).firstOrNull {
                extracteur.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
            } ?: throw pasUnSon
            val format = extracteur.getTrackFormat(piste)
            if (format.containsKey(MediaFormat.KEY_DURATION) && format.getLong(MediaFormat.KEY_DURATION) > DUREE_MAX_US) throw tropLong
            extracteur.selectTrack(piste)
            val decodeur = try { MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME)!!) } catch (e: Exception) { throw pasUnSon }
            decodeur.configure(format, null, null, 0)
            decodeur.start()
            var taux = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
            var canaux = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
            val brut = ByteArrayOutputStream()
            val info = MediaCodec.BufferInfo()
            var finEntree = false
            var finSortie = false
            try {
                while (!finSortie) {
                    if (!finEntree) {
                        val i = decodeur.dequeueInputBuffer(10_000)
                        if (i >= 0) {
                            val n = extracteur.readSampleData(decodeur.getInputBuffer(i)!!, 0)
                            if (n < 0) {
                                decodeur.queueInputBuffer(i, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                                finEntree = true
                            } else {
                                decodeur.queueInputBuffer(i, 0, n, extracteur.sampleTime, 0)
                                extracteur.advance()
                            }
                        }
                    }
                    val o = decodeur.dequeueOutputBuffer(info, 10_000)
                    if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        taux = decodeur.outputFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                        canaux = decodeur.outputFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                    } else if (o >= 0) {
                        val sortie = decodeur.getOutputBuffer(o)!!
                        val octets = ByteArray(info.size)
                        sortie.position(info.offset)
                        sortie.get(octets)
                        brut.write(octets)
                        decodeur.releaseOutputBuffer(o, false)
                        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) finSortie = true
                        if (brut.size().toLong() / 2 / canaux > taux.toLong() * ${DUREE_MAX_SECONDES}) throw tropLong
                    }
                }
            } finally {
                decodeur.stop()
                decodeur.release()
            }
            val echantillons = ByteBuffer.wrap(brut.toByteArray()).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
            val images = echantillons.remaining() / canaux
            if (images == 0) throw vide
            // Mono, puis 16 kHz (interpolation linéaire).
            val mono = FloatArray(images) { i -> var somme = 0f; for (c in 0 until canaux) somme += echantillons.get(i * canaux + c); somme / canaux }
            val n = (images.toLong() * TAUX / taux).toInt().coerceAtLeast(1)
            var crete = 0
            val resultat = ShortArray(n) { i ->
                val position = i.toDouble() * taux / TAUX
                val a = position.toInt().coerceAtMost(images - 1)
                val b = (a + 1).coerceAtMost(images - 1)
                val v = (mono[a] + (mono[b] - mono[a]) * (position - a)).toInt().coerceIn(-32768, 32767)
                if (kotlin.math.abs(v) > crete) crete = kotlin.math.abs(v)
                v.toShort()
            }
            if (crete < 4) throw vide
            return resultat
        } finally {
            extracteur.release()
        }
    }

    private fun intention(langue: String, source: ParcelFileDescriptor? = null) = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, langue)
        putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
        if (source != null) {
            putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, source)
            putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
            putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
            putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, TAUX)
            putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, RecognizerIntent.EXTRA_AUDIO_SOURCE)
        }
    }

    /**
     * La langue telle que le service la nomme (« fr-FR »), une fois son modèle sur l'appareil ; le système l'installe
     * au besoin (Android 14+). Rien si ce n'est pas possible.
     */
    @RequiresApi(33)
    private suspend fun modelePret(reconnaisseur: SpeechRecognizer): String? {
        val soutien = withTimeoutOrNull(10_000) {
            suspendCancellableCoroutine<RecognitionSupport?> { suite ->
                reconnaisseur.checkRecognitionSupport(intention(ParoleHumalis.LANGUE), Appli.contexte.mainExecutor, object : RecognitionSupportCallback {
                    override fun onSupportResult(soutien: RecognitionSupport) { if (suite.isActive) suite.resume(soutien) }
                    override fun onError(erreur: Int) { if (suite.isActive) suite.resume(null) }
                })
            }
        } ?: return ParoleHumalis.LANGUE // Le service ne répond pas à la question : on essaie quand même.
        val langue = ParoleHumalis.LANGUE
        // La langue de l'application (« fr ») ou l'une de ses régions (« fr-FR »), celle de l'appareil d'abord.
        val region = Locale.getDefault().country
        val trouver = { liste: List<String> ->
            liste.filter { it.equals(langue, true) || it.lowercase().startsWith("$langue-") }
                .sortedByDescending { it.endsWith("-$region", true) }.firstOrNull()
        }
        trouver(soutien.installedOnDeviceLanguages)?.let { return it }
        val aInstaller = trouver(soutien.pendingOnDeviceLanguages) ?: trouver(soutien.supportedOnDeviceLanguages)
        if (aInstaller == null) {
            Log.i("Humalis", "transcrire : la reconnaissance sur l'appareil ne connaît pas la langue $langue")
            return null
        }
        Log.i("Humalis", "transcrire : le système installe le modèle de la langue $aInstaller")
        // Le système peut demander son accord à la personne (taille du modèle) : on l'attend trois minutes au plus.
        if (Build.VERSION.SDK_INT < 34) {
            reconnaisseur.triggerModelDownload(intention(aInstaller))
            throw installation
        }
        val etat = withTimeoutOrNull(180_000) {
            suspendCancellableCoroutine<String> { suite ->
                reconnaisseur.triggerModelDownload(intention(aInstaller), Appli.contexte.mainExecutor, object : ModelDownloadListener {
                    override fun onProgress(avancement: Int) {}
                    override fun onSuccess() { if (suite.isActive) suite.resume("installe") }
                    override fun onScheduled() { if (suite.isActive) suite.resume("prevu") }
                    override fun onError(erreur: Int) { Log.i("Humalis", "transcrire : installation du modèle refusée (#{erreur})"); if (suite.isActive) suite.resume("refuse") }
                })
            }
        } ?: "prevu"
        return when (etat) {
            "installe" -> aInstaller
            "prevu" -> throw installation
            else -> null
        }
    }

    /** La reconnaissance d'Android sur l'appareil : le son passe par un tube, rien ne part sur le réseau. */
    @RequiresApi(33)
    private suspend fun avecReconnaissanceAndroid(pcm: ShortArray): String? = withContext(Dispatchers.Main) {
        val reconnaisseur = SpeechRecognizer.createOnDeviceSpeechRecognizer(Appli.contexte)
        try {
            val langue = modelePret(reconnaisseur) ?: return@withContext null
            val (lecture, ecriture) = ParcelFileDescriptor.createPipe()
            val morceaux = mutableListOf<String>()
            val texte = suspendCancellableCoroutine<String?> { suite ->
                val finir = { resultat: String? -> if (suite.isActive) suite.resume(resultat) }
                reconnaisseur.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(p: Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(v: Float) {}
                    override fun onBufferReceived(b: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onPartialResults(p: Bundle?) {}
                    override fun onEvent(t: Int, p: Bundle?) {}
                    override fun onSegmentResults(segment: Bundle) {
                        segment.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.let { morceaux += it }
                    }
                    override fun onEndOfSegmentedSession() { finir(morceaux.joinToString(" ")) }
                    override fun onResults(resultats: Bundle?) {
                        resultats?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.let { morceaux += it }
                        finir(morceaux.joinToString(" "))
                    }
                    override fun onError(erreur: Int) {
                        when (erreur) {
                            SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> finir(morceaux.joinToString(" "))
                            else -> { Log.w("Humalis", "reconnaissance sur l'appareil : erreur #{erreur}"); finir(null) }
                        }
                    }
                })
                reconnaisseur.startListening(intention(langue, lecture))
                // Le son part dans le tube à côté ; le fermer termine la session.
                Thread {
                    try {
                        FileOutputStream(ecriture.fileDescriptor).use { sortie ->
                            val octets = ByteBuffer.allocate(pcm.size * 2).order(ByteOrder.LITTLE_ENDIAN)
                            octets.asShortBuffer().put(pcm)
                            sortie.write(octets.array())
                        }
                    } catch (_: Exception) {
                    } finally {
                        try { ecriture.close() } catch (_: Exception) {}
                    }
                }.start()
                suite.invokeOnCancellation { reconnaisseur.cancel() }
            }
            try { lecture.close() } catch (_: Exception) {}
            when {
                texte == null -> null
                texte.isBlank() -> throw rienEntendu
                else -> texte.trim()
            }
        } finally {
            reconnaisseur.destroy()
        }
    }
}

/** « transcrire note dans texte_dit » : le texte reconnu, ou rien (la personne lit pourquoi). */
suspend fun transcrireAudio(valeur: Any?): String? = try {
    TranscriptionHumalis.transcrire(valeur).also { Log.i("Humalis", "transcrire : #{it}") }
} catch (e: ErreurParoleHumalis) {
    Messages.afficher(e.message ?: ${k(MESSAGES_PAROLE.echec)}, "erreur")
    null
} catch (e: Exception) {
    Log.w("Humalis", "transcrire", e)
    Messages.afficher(${k(MESSAGES_PAROLE.echec)}, "erreur")
    null
}
`;
}
