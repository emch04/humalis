/**
 * La parole sur Android : le fichier `Parole.kt`.
 * - « transcrire note dans texte_dit » : Android 13+ et `SpeechRecognizer.isOnDeviceRecognitionAvailable` :
 *   `createOnDeviceSpeechRecognizer` reçoit le son décodé (PCM 16 bits mono 16 kHz, `EXTRA_AUDIO_SOURCE`) ; le modèle
 *   de la langue est installé par le système au besoin (`triggerModelDownload`). Jamais la reconnaissance par le
 *   réseau. Sinon whisper.cpp (sources officielles compilées par le NDK, pont JNI) avec le modèle déclaré dans
 *   humalis.modeles.json, téléchargé au premier usage et vérifié par son empreinte.
 * - « lire a voix haute texte_dit » : `TextToSpeech`, avec une voix qui n'a pas besoin du réseau.
 */
import type { Application } from '../../ri/types.js';
import { DUREE_MAX_SECONDES, MESSAGES_PAROLE, TAUX_PAROLE, emploiDeLaParole, langueParole } from '../commun/parole.js';
import { TAILLE_MAX_MO_DEFAUT, type ReglageModeleIa } from '../commun/ia-appareil.js';
import { adresseServeur } from './projet.js';
import { VERSION_WHISPER } from '../commun/whisper-natif.js';
import { TEXTE_JNI_CPP } from '../commun/jni-texte.js';
import { chaineKotlin } from './noms.js';

export const utiliseParoleAndroid = (application: Application): boolean => {
  const emploi = emploiDeLaParole(application);
  return emploi.transcrire !== undefined || emploi.lire !== undefined;
};

const k = (texte: string): string => chaineKotlin(texte).replace(/#\{/g, '\\u0023{');

/** whisper.cpp sur Android : le modèle déclaré (ses sources sont compilées par le NDK dans le projet). */
export interface WhisperAndroid {
  modele: { chemin: string; reglage: ReglageModeleIa };
  autoriserLocal?: boolean;
}

export function paroleKotlin(application: Application, whisper?: WhisperAndroid): string {
  const emploi = emploiDeLaParole(application);
  const transcrire = emploi.transcrire !== undefined;
  const avecWhisper = transcrire && whisper !== undefined;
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
        Log.i("Humalis", "lire a voix haute (#{voix.name})")
    }
}

/** « lire a voix haute texte ». */
suspend fun lireAVoixHaute(texte: String) = LecteurVoixHumalis.lire(texte)
${transcrire ? transcriptionKotlin(avecWhisper) : ''}${avecWhisper ? whisperKotlin(whisper!) : ''}`;
}

function transcriptionKotlin(avecWhisper: boolean): string {
  return `
// ─── Transcrire : sur l'appareil seulement ───────────────────────────────

class ErreurParoleHumalis(message: String) : Exception(message)

object TranscriptionHumalis {
    private const val WHISPER_DANS_L_APPLICATION = ${avecWhisper ? 'true' : 'false'}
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
        val fichier = FichiersGardes.ouvrir(chemin) ?: throw pasUnSon
        if (fichier.length() == 0L) throw vide
        val pcm = withContext(Dispatchers.IO) { pcm16k(fichier) }
        var enInstallation = false
        if (Build.VERSION.SDK_INT < 33) Log.i("Humalis", "transcrire : la reconnaissance sur l'appareil à partir d'un son demande Android 13")
        else if (!SpeechRecognizer.isOnDeviceRecognitionAvailable(Appli.contexte)) Log.i("Humalis", "transcrire : aucune reconnaissance sur l'appareil ici")
        else try {
            avecReconnaissanceAndroid(pcm)?.let { return it }
        } catch (e: ErreurParoleHumalis) {
            if (e !== installation) throw e
            enInstallation = true
        }${avecWhisper ? `
        // Sans reconnaissance du système prête : whisper.cpp et le modèle de humalis.modeles.json.
        return TranscriptionWhisperHumalis.transcrire(pcm)` : `
        if (enInstallation) throw installation
        throw indisponible`}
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
            val mime = format.getString(MediaFormat.KEY_MIME) ?: throw pasUnSon
            if (!format.containsKey(MediaFormat.KEY_SAMPLE_RATE) || !format.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) throw pasUnSon
            var taux = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
            var canaux = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
            if (taux <= 0 || canaux <= 0 || canaux > 32) throw pasUnSon
            extracteur.selectTrack(piste)
            val decodeur = try { MediaCodec.createDecoderByType(mime) } catch (e: Exception) { throw pasUnSon }
            val brut = ByteArrayOutputStream()
            val info = MediaCodec.BufferInfo()
            var finEntree = false
            var finSortie = false
            var tours = 0
            var sansProgres = 0
            try {
                try {
                    decodeur.configure(format, null, null, 0)
                    decodeur.start()
                } catch (e: Exception) {
                    throw pasUnSon
                }
                while (!finSortie) {
                    if (++tours > 2_000_000 || sansProgres > 6_000) throw pasUnSon
                    var progres = false
                    if (!finEntree) {
                        val i = decodeur.dequeueInputBuffer(10_000)
                        if (i >= 0) {
                            val entree = decodeur.getInputBuffer(i) ?: throw pasUnSon
                            val n = extracteur.readSampleData(entree, 0)
                            if (n < 0) {
                                decodeur.queueInputBuffer(i, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                                finEntree = true
                                progres = true
                            } else {
                                decodeur.queueInputBuffer(i, 0, n, extracteur.sampleTime, 0)
                                extracteur.advance()
                                progres = true
                            }
                        }
                    }
                    val o = decodeur.dequeueOutputBuffer(info, 10_000)
                    if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        val fmt = decodeur.outputFormat
                        if (!fmt.containsKey(MediaFormat.KEY_SAMPLE_RATE) || !fmt.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) throw pasUnSon
                        taux = fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                        canaux = fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                        if (taux <= 0 || canaux <= 0 || canaux > 32) throw pasUnSon
                        progres = true
                    } else if (o >= 0) {
                        progres = true
                        if (info.size > 0) {
                            val sortie = decodeur.getOutputBuffer(o) ?: throw pasUnSon
                            val octets = ByteArray(info.size)
                            sortie.position(info.offset)
                            sortie.get(octets)
                            brut.write(octets)
                        }
                        decodeur.releaseOutputBuffer(o, false)
                        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) finSortie = true
                        if (brut.size().toLong() / 2 / canaux > taux.toLong() * ${DUREE_MAX_SECONDES}) throw tropLong
                    }
                    sansProgres = if (progres) 0 else sansProgres + 1
                }
            } finally {
                try { decodeur.stop() } catch (_: Exception) {}
                decodeur.release()
            }
            val echantillons = ByteBuffer.wrap(brut.toByteArray()).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
            val images = echantillons.remaining() / canaux
            if (images <= 0) throw vide
            // Mono, puis 16 kHz (interpolation linéaire).
            val mono = FloatArray(images) { i -> var somme = 0f; for (c in 0 until canaux) somme += echantillons.get(i * canaux + c); somme / canaux }
            val nbSortie = images.toLong() * TAUX / taux
            if (nbSortie > TAUX.toLong() * (${DUREE_MAX_SECONDES}L + 1L)) throw tropLong
            val n = nbSortie.toInt().coerceAtLeast(1)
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
        // Avec whisper.cpp dans l'application, rien à installer : il prend le relais sans demander de téléchargement.
        if (WHISPER_DANS_L_APPLICATION) {
            Log.i("Humalis", "transcrire : le modèle de la langue $langue n'est pas installé sur l'appareil ; whisper.cpp prend le relais")
            return null
        }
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
    TranscriptionHumalis.transcrire(valeur)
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

/** whisper.cpp sur Android : le modèle vérifié (comme ceux de l'IA de l'appareil), puis le pont JNI. */
function whisperKotlin(w: WhisperAndroid): string {
  const r = w.modele.reglage;
  return `
// ─── whisper.cpp (sur l'appareil, avec le modèle de humalis.modeles.json) ─

object WhisperNatifHumalis {
    init { System.loadLibrary("whisper_humalis") }

    /** Le texte reconnu, ou null si whisper.cpp échoue (modèle illisible). */
    @JvmStatic external fun transcrire(chemin: String, audio: FloatArray, langue: String, fils: Int): String?
}

/** Le modèle de transcription : téléchargé au premier usage, vérifié par son empreinte ; faux, coupé ou trop gros, il est effacé. */
object ModeleTranscriptionHumalis {
    const val CHEMIN = ${k(w.modele.chemin)}
    private const val ADRESSE = ${k(adresseServeur(r.adresse))}
    private const val SHA256 = ${k(r.sha256)}
    private const val TAILLE_MAX = ${(r.tailleMaxMo ?? TAILLE_MAX_MO_DEFAUT) * 1024 * 1024}L
    private const val AUTORISER_LOCAL = ${w.autoriserLocal ? 'true' : 'false'}
    private val verrou = java.util.concurrent.locks.ReentrantLock()

    private fun estSha256Valide(valeur: String): Boolean {
        val propre = valeur.trim().lowercase()
        return propre.length == 64 && propre.all { it in '0'..'9' || it in 'a'..'f' }
    }

    private fun estSure(url: java.net.URL): Boolean {
        if (!url.userInfo.isNullOrEmpty()) return false
        val hote = url.host?.lowercase() ?: return false
        if (hote.isBlank()) return false
        if (url.protocol == "https") return true
        // Un essai sur l'ordinateur : l'émulateur l'appelle 10.0.2.2 (seulement si autorisé).
        return AUTORISER_LOCAL && url.protocol == "http" && hote in setOf("10.0.2.2", "localhost", "127.0.0.1", "::1")
    }

    private fun empreinte(fichier: File): String {
        val hachage = java.security.MessageDigest.getInstance("SHA-256")
        fichier.inputStream().use { entree ->
            val tampon = ByteArray(1 shl 16)
            while (true) {
                val n = entree.read(tampon)
                if (n < 0) break
                hachage.update(tampon, 0, n)
            }
        }
        return hachage.digest().joinToString("") { "%02x".format(it) }
    }

    fun cheminVerifie(): File {
        val shaAttendu = SHA256.trim().lowercase()
        if (!estSha256Valide(shaAttendu)) {
            throw ErreurParoleHumalis("Le modèle « #{CHEMIN} » n'a pas d'empreinte SHA-256 valide dans humalis.modeles.json.")
        }
        if (TAILLE_MAX <= 0L) {
            throw ErreurParoleHumalis("Le modèle de transcription dépasse la taille maximale autorisée.")
        }
        val urlInitiale = try { java.net.URL(ADRESSE) } catch (_: Exception) { throw ErreurParoleHumalis("L'adresse du modèle « #{CHEMIN} » doit utiliser https://.") }
        if (!estSure(urlInitiale)) throw ErreurParoleHumalis("L'adresse du modèle « #{CHEMIN} » doit utiliser https://.")
        verrou.lock()
        try {
            val dossier = File(Appli.contexte.filesDir, "humalis_modeles").apply { mkdirs() }
            val final = File(dossier, "#{shaAttendu}.bin")
            // Un fichier déjà rangé est revérifié : altéré, il est effacé et téléchargé de nouveau.
            if (final.exists()) {
                if (final.length() <= TAILLE_MAX && empreinte(final) == shaAttendu) return final
                final.delete()
            }
            // Sous le verrou, un nom fixe suffit : une application fermée en route ne laisse qu'un partiel, écrasé la fois suivante.
            val partiel = File(dossier, "#{shaAttendu}.bin.part")
            var url = urlInitiale
            var connexion: java.net.HttpURLConnection? = null
            try {
                var sauts = 0
                while (true) {
                    val c = url.openConnection() as java.net.HttpURLConnection
                    connexion = c
                    c.instanceFollowRedirects = false
                    c.connectTimeout = 15_000
                    c.readTimeout = 60_000
                    val statut = c.responseCode
                    if (statut in 300..399) {
                        val suivant = c.getHeaderField("Location")
                        c.disconnect()
                        val suivante = suivant?.let { java.net.URL(url, it) }
                        if (suivante == null || !estSure(suivante) || ++sauts > 5) throw ErreurParoleHumalis("Redirection refusée : le modèle doit rester en https://.")
                        url = suivante
                        continue
                    }
                    if (statut !in 200..299) throw ErreurParoleHumalis("Le téléchargement du modèle de transcription a échoué (statut #{statut}).")
                    break
                }
                val c = connexion ?: throw ErreurParoleHumalis("Le téléchargement du modèle de transcription a échoué.")
                val attendu = c.contentLengthLong
                if (attendu > TAILLE_MAX) throw ErreurParoleHumalis("Le modèle de transcription dépasse la taille maximale autorisée.")
                val hachage = java.security.MessageDigest.getInstance("SHA-256")
                var lus = 0L
                c.inputStream.use { entree ->
                    partiel.outputStream().use { sortie ->
                        val tampon = ByteArray(1 shl 16)
                        while (true) {
                            val n = entree.read(tampon)
                            if (n < 0) break
                            lus += n
                            if (lus > TAILLE_MAX) throw ErreurParoleHumalis("Le modèle de transcription dépasse la taille maximale autorisée.")
                            hachage.update(tampon, 0, n)
                            sortie.write(tampon, 0, n)
                        }
                    }
                }
                if (attendu > 0 && lus != attendu) throw ErreurParoleHumalis("Le téléchargement du modèle de transcription a été interrompu.")
                val calcule = hachage.digest().joinToString("") { "%02x".format(it) }
                if (calcule != shaAttendu) throw ErreurParoleHumalis("L'empreinte SHA-256 du modèle « #{CHEMIN} » ne correspond pas : fichier refusé et effacé.")
                if (final.exists()) final.delete()
                if (!partiel.renameTo(final)) throw ErreurParoleHumalis("Le modèle de transcription ne peut pas être rangé sur l'appareil.")
                return final
            } catch (e: Exception) {
                partiel.delete()
                final.delete()
                if (e is ErreurParoleHumalis) throw e
                throw ErreurParoleHumalis("Le téléchargement du modèle de transcription a échoué.")
            } finally {
                connexion?.disconnect()
            }
        } finally {
            verrou.unlock()
        }
    }
}

object TranscriptionWhisperHumalis {
    suspend fun transcrire(pcm: ShortArray): String = withContext(Dispatchers.Default) {
        val modele = withContext(Dispatchers.IO) { ModeleTranscriptionHumalis.cheminVerifie() }
        val audio = FloatArray(pcm.size) { pcm[it] / 32768f }
        val fils = (Runtime.getRuntime().availableProcessors() - 1).coerceIn(1, 8)
        val brut = WhisperNatifHumalis.transcrire(modele.absolutePath, audio, ParoleHumalis.LANGUE, fils)
            ?: throw ErreurParoleHumalis(${k(MESSAGES_PAROLE.echec)})
        // Les marques de whisper.cpp pour un passage sans parole ([BLANK_AUDIO], (musique)…) ne sont pas du texte dit.
        val propre = brut.replace(Regex("\\\\[[^\\\\]]*\\\\]|\\\\([^)]*\\\\)"), " ").trim().split(Regex("\\\\s+")).filter { it.isNotEmpty() }.joinToString(" ")
        if (propre.isEmpty()) throw ErreurParoleHumalis(${k(MESSAGES_PAROLE.rienEntendu)})
        propre
    }
}
`;
}

/** Le pont JNI entre Kotlin et whisper.cpp (enregistré par RegisterNatives : le nom du paquet n'importe pas). */
export const WHISPER_HUMALIS_JNI_CPP = String.raw`// Produit par Humalis : whisper.cpp (licence MIT) pour « transcrire », par JNI.
#include <jni.h>
#include <exception>
#include <memory>
#include <string>
#include <vector>

#include "whisper.h"

${TEXTE_JNI_CPP}
// whisper.cpp et ggml écrivent leur journal : rien dans le journal de l'application.
static void silence(enum ggml_log_level, const char *, void *) {}

struct HumalisLibereWhisper {
    void operator()(whisper_context * c) const { whisper_free(c); }
};

static jstring transcrire_sans_garde(JNIEnv * env, jstring chemin, jfloatArray audio, jstring langue, jint fils) {
    whisper_log_set(silence, nullptr);
    const HumalisTexteJava cheminC = humalis_texte_java(env, chemin);
    whisper_context_params reglages = whisper_context_default_params();
    reglages.use_gpu = false;
    std::unique_ptr<whisper_context, HumalisLibereWhisper> tenu(whisper_init_from_file_with_params(cheminC.texte.c_str(), reglages));
    whisper_context * contexte = tenu.get();
    if (contexte == nullptr) return nullptr;

    const jsize n = env->GetArrayLength(audio);
    std::vector<float> echantillons(static_cast<size_t>(n));
    env->GetFloatArrayRegion(audio, 0, n, echantillons.data());
    const std::string nomLangue = humalis_texte_java(env, langue).texte;

    whisper_full_params parametres = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    parametres.print_realtime = false;
    parametres.print_progress = false;
    parametres.print_timestamps = false;
    parametres.print_special = false;
    parametres.translate = false;
    parametres.no_context = true;
    parametres.language = nomLangue.c_str();
    parametres.n_threads = fils > 0 ? fils : 1;
    std::string texte;
    const bool reussi = whisper_full(contexte, parametres, echantillons.data(), static_cast<int>(echantillons.size())) == 0;
    if (reussi) {
        const int segments = whisper_full_n_segments(contexte);
        for (int i = 0; i < segments; ++i) texte += whisper_full_get_segment_text(contexte, i);
    }
    tenu.reset();
    // Le texte de whisper.cpp est fait d'octets de jetons : passé en UTF-16, jamais par NewStringUTF (voir jni-texte.ts).
    return reussi ? humalis_chaine_java(env, texte.c_str()) : nullptr;
}

// Aucune exception C++ ne traverse JNI : whisper.cpp en lève (modèle tronqué ou abîmé, mémoire épuisée). Elle
// devient null, l'échec ordinaire que Kotlin traduit en message ; le contexte est libéré pendant le déroulement.
static jstring transcrire(JNIEnv * env, jclass, jstring chemin, jfloatArray audio, jstring langue, jint fils) {
    try {
        return transcrire_sans_garde(env, chemin, audio, langue, fils);
    } catch (...) {
        return nullptr;
    }
}

JNIEXPORT jint JNI_OnLoad(JavaVM * vm, void *) {
    JNIEnv * env = nullptr;
    if (vm->GetEnv(reinterpret_cast<void **>(&env), JNI_VERSION_1_6) != JNI_OK) return JNI_ERR;
    jclass classe = env->FindClass("CLASSE_WHISPER_HUMALIS");
    if (classe == nullptr) return JNI_ERR;
    static const JNINativeMethod methodes[] = {
        {"transcrire", "(Ljava/lang/String;[FLjava/lang/String;I)Ljava/lang/String;", reinterpret_cast<void *>(transcrire)},
    };
    if (env->RegisterNatives(classe, methodes, 1) != JNI_OK) return JNI_ERR;
    return JNI_VERSION_1_6;
}
`;

/** Le CMake du pont : whisper.cpp (sources recopiées par la commande) compilé optimisé, même en Debug. */
export const CMAKE_WHISPER_ANDROID = `# Produit par Humalis : whisper.cpp ${VERSION_WHISPER} (sources officielles, licence MIT) et son pont JNI.
cmake_minimum_required(VERSION 3.22.1)
project(whisper_humalis C CXX)

set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_SERVER OFF CACHE BOOL "" FORCE)
set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
set(GGML_OPENMP OFF CACHE BOOL "" FORCE)
# La reconnaissance est lente sans optimisation : -O3 l'emporte sur le -O0 d'une construction Debug.
add_compile_options(-O3)
add_subdirectory(whisper.cpp)

add_library(whisper_humalis SHARED whisper_humalis_jni.cpp)
target_link_libraries(whisper_humalis PRIVATE whisper log)
`;

/** Les fichiers C++ du pont (les sources de whisper.cpp sont recopiées par la commande dans whisper.cpp/). */
export function fichiersWhisperAndroid(paquet: string, dossier: string): Map<string, string> {
  return new Map([
    [`${dossier}/CMakeLists.txt`, CMAKE_WHISPER_ANDROID],
    [`${dossier}/whisper_humalis_jni.cpp`, WHISPER_HUMALIS_JNI_CPP.replace('CLASSE_WHISPER_HUMALIS', `${paquet.replace(/\./g, '/')}/WhisperNatifHumalis`)],
  ]);
}
