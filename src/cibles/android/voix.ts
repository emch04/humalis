/**
 * Parler en direct avec une IA sur Android : Voix.kt. Le même comportement que le module du web
 * (src/cibles/commun/voix-web.ts) : le protocole d'@astratra/live, une conversation à la fois, le micro demandé
 * d'abord. La connexion passe par OkHttp, le son par AudioRecord et AudioTrack, avec l'annulation d'écho du système.
 * Sons.kt suit les sons en cours (« un son joue », « arreter le son »).
 */
export const VOIX_KT = String.raw`// Produit par Humalis : parler en direct avec une IA (protocole d'@astratra/live).
package PAQUET

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.os.Build
import android.os.SystemClock
import android.system.ErrnoException
import android.system.OsConstants
import android.util.Base64
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString

/** Les calculs de la conversation, sans son ni réseau. */
object CalculsVoixHumalis {
    const val MICRO_HZ = 16000
    const val VOIX_HZ = 24000
    const val MESSAGE_MAX = 256 * 1024
    const val ATTENTE_MAX = 300.0
    const val TEXTE_MAX = 4000
    const val ECRIT_MAX = 2000
    const val OUVERTURE_MAX = 20000L
    const val SEUIL_INTERRUPTION = 0.35

    fun niveau(sons: ShortArray): Double {
        if (sons.isEmpty()) return 0.0
        var somme = 0.0
        for (s in sons) somme += (s / 32768.0) * (s / 32768.0)
        return min(1.0, sqrt(somme / sons.size) * 5)
    }

    /**
     * Le micro entend la voix de l'IA. Pendant qu'elle parle, et un instant après, seul passe ce qui est nettement plus
     * fort (la personne qui lui coupe la parole) ; le reste part en silence. Sans annulation d'écho, tout part en silence.
     */
    fun filtrerEcho(sons: ShortArray, parle: Boolean, depuisLaFin: Long, annulation: Boolean): ShortArray =
        if (!parle && depuisLaFin >= (if (annulation) 400 else 700)) sons
        else if (annulation && niveau(sons) >= SEUIL_INTERRUPTION) sons
        else ShortArray(sons.size)

    fun enOctets(sons: ShortArray): ByteArray = ByteArray(sons.size * 2) { i -> (sons[i / 2].toInt() shr (if (i % 2 == 0) 0 else 8)).toByte() }

    /** Un son reçu ; rien s'il est abîmé (il est alors sauté, sans arrêter la conversation). */
    fun enSons(octets: ByteArray): ShortArray? =
        if (octets.isEmpty() || octets.size % 2 != 0) null
        else ShortArray(octets.size / 2) { ((octets[it * 2].toInt() and 255) or (octets[it * 2 + 1].toInt() shl 8)).toShort() }

    /** La fin de ce qui est dit : au plus 320 caractères, coupés sur un mot. */
    fun finDuTexte(texte: String): String {
        val propre = texte.replace(Regex("\\s+"), " ").trim()
        if (propre.length <= 320) return propre
        val fin = propre.takeLast(320)
        val espace = fin.indexOf(' ')
        return "…" + if (espace in 0..36) fin.substring(espace + 1) else fin
    }

    /** L'appareil n'a pas de réseau : aucun chemin vers le serveur, ou son nom introuvable. */
    fun sansReseau(erreur: Throwable): Boolean = generateSequence(erreur) { it.cause }.take(8).any {
        it is java.net.UnknownHostException || it is java.net.NoRouteToHostException || (it as? ErrnoException)?.errno in setOf(OsConstants.ENETUNREACH, OsConstants.ENETDOWN)
    }

    /** Pourquoi la conversation finit : la raison du serveur d'abord, puis le code de fermeture. */
    fun fin(code: Int, raison: String, prete: Boolean, horsLigne: Boolean = false): String = when {
        raison == "IDLE" -> "silence"
        raison == "CALL_LIMIT" -> "limite"
        raison in setOf("QUOTA_EXHAUSTED", "DAILY_LIMIT", "GROUP_LIMIT") -> "quota"
        raison.isNotEmpty() -> "indisponible"
        code == 1000 -> "raccroche"
        code == 1011 || code in 4000..4999 -> "indisponible"
        else -> if (prete || horsLigne) "reseau" else "indisponible"
    }
}

/** « parler en direct avec … » : une seule conversation à la fois dans l'application. */
object ConversationHumalis {
    var microCoupe by mutableStateOf(false)
        internal set
    private var enCours: EchangeHumalis? = null
    /** « partout » : quitter la page ne termine pas la conversation. */
    private var suitLaPersonne = false
    val active: Boolean get() = enCours?.fini == false

    /** « partout » : ce qui garde le micro quand l'application n'est plus à l'écran (AppelPartout.kt). */
    fun parler(source: SourceHumalis, adresse: String, parametres: List<Pair<String, String>>, partout: ServiceAppelHumalis? = null, surEtat: (Any?) -> Unit) {
        if (active) return
        suitLaPersonne = partout != null
        microCoupe = false
        enCours = EchangeHumalis(source, adresse, parametres, surEtat, partout).also { it.demarrer() }
    }
    fun raccrocher() { enCours?.terminer("raccroche") }
    fun raccrocherAvecLaPage() { if (!suitLaPersonne) raccrocher() }
    fun ecrire(texte: String) { enCours?.ecrire(texte) }
    fun couperMicro() { enCours?.micro(true) }
    fun activerMicro() { enCours?.micro(false) }
    fun couperParole() { enCours?.couperParole() }

    /** L'hôte est toujours celui de la source ; un jeton ne va jamais dans l'adresse. */
    fun adresse(source: SourceHumalis, adresse: String, parametres: List<Pair<String, String>>): String? {
        val base = source.adresse.trimEnd('/')
        val depart = base.toHttpUrlOrNull() ?: return null
        val sure = try { adresseSure(adresse, null) } catch (e: ErreurHumalis) { return null }
        val url = (base + "/" + sure.trimStart('/')).toHttpUrlOrNull() ?: return null
        if (url.host != depart.host || url.port != depart.port || url.scheme != depart.scheme || url.username.isNotEmpty()) return null
        val complete = url.newBuilder()
        for ((cle, valeur) in parametres) if (valeur.isNotEmpty()) complete.addQueryParameter(cle, valeur)
        if (url.queryParameter("lang") == null && parametres.none { it.first == "lang" && it.second.isNotEmpty() }) complete.addQueryParameter("lang", Configuration.LANGUE_ENVOYEE)
        return complete.build().toString()
    }
}

/** Ce qui garde un appel hors de l'écran. */
interface ServiceAppelHumalis {
    suspend fun commencer()
    fun finir()
}

private class EchangeHumalis(private val source: SourceHumalis, private val adresse: String, private val parametres: List<Pair<String, String>>, private val surEtat: (Any?) -> Unit, private val service: ServiceAppelHumalis?) {
    private companion object {
        // Une redirection n'est jamais suivie : elle porterait la session ailleurs.
        val client: OkHttpClient by lazy { OkHttpClient.Builder().followRedirects(false).followSslRedirects(false).pingInterval(20, TimeUnit.SECONDS).build() }
    }
    private val principal = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val son = SonDirectHumalis()
    private var etat = "connexion"
    private var entendu = ""
    private var dit = ""
    private var niveau = 0.0
    private var duree = 0.0
    private var depuis = 0L
    private var fin = ""
    private var publiee: Map<String, Any?>? = null
    private var socket: WebSocket? = null
    private var ouverteA = 0L
    private var prete = false
    private var muet = false
    private var ignorer = false
    private var renouvelee = false
    private var raison = ""
    private var finParole = -10000L
    private var niveauMicro = 0.0
    private var texteEntendu = ""
    private var texteDit = ""
    private var nouvelEntendu = true
    private var nouveauDit = true
    private var tic: Job? = null
    val fini: Boolean get() = fin != ""

    private fun maintenant() = SystemClock.elapsedRealtime()

    private fun publier() {
        val fiche = mapOf<String, Any?>("etat" to etat, "entendu" to entendu, "dit" to dit, "niveau" to niveau, "duree" to duree, "fin" to fin)
        if (fiche == publiee) return
        publiee = fiche
        surEtat(fiche)
    }

    fun demarrer() {
        publier()
        principal.launch {
            if (!permission(Manifest.permission.RECORD_AUDIO)) return@launch terminer("micro refuse")
            if (fini) return@launch
            service?.commencer()
            if (fini) return@launch service?.finir() ?: Unit
            if (!son.demarrer { sons -> principal.launch { surMicro(sons) } }) return@launch terminer("indisponible")
            ouvrir()
        }
        tic = principal.launch {
            while (isActive) {
                delay(100)
                battre()
            }
        }
    }

    /** Les secondes entières depuis l'ouverture. */
    private fun compter() { if (depuis != 0L) duree = ((maintenant() - depuis) / 1000).toDouble() }

    private fun voix() = if (son.parle) "parle" else "ecoute"

    private fun battre() {
        if (fini) return
        if (!prete) {
            if (socket != null && maintenant() - ouverteA > CalculsVoixHumalis.OUVERTURE_MAX) terminer("indisponible")
            return
        }
        if (son.perdu) return terminer("indisponible")
        // La conversation est celle d'une personne : elle ne survit pas à sa connexion.
        if (partie != null && Session.jeton == null) return terminer("raccroche")
        if (etat == "ecoute" || etat == "parle") etat = voix()
        niveau = ((if (etat == "parle") son.niveauVoix() else if (muet) 0.0 else niveauMicro) * 100).roundToInt() / 100.0
        niveauMicro *= 0.6
        compter()
        publier()
    }

    /** Le compte qui a ouvert la conversation : elle ne se rouvre pas avec un autre. */
    private var partie: String? = null

    private fun ouvrir() {
        val url = ConversationHumalis.adresse(source, adresse, parametres) ?: return terminer("indisponible")
        val demande = Request.Builder().url(url)
        try {
            demande.header("Accept-Language", Configuration.LANGUE_ENVOYEE)
            source.entetes.forEach { (nom, valeur) -> demande.header(nom, valeur) }
            if (source.session) {
                demande.header("x-humalis-mobile", "1")
                partie = Session.jeton?.let { "Bearer " + it }
                partie?.let { demande.header("Authorization", it) }
            } else if (source.jeton != null) {
                if (source.placeJeton == "entete") demande.header(source.nomJeton, source.jeton) else demande.header("Authorization", "Bearer " + source.jeton)
            }
        } catch (e: IllegalArgumentException) {
            return terminer("indisponible")
        }
        ouverteA = maintenant()
        socket = client.newWebSocket(demande.build(), object : WebSocketListener() {
            override fun onMessage(webSocket: WebSocket, text: String) {
                // Mesuré ici, sur le fil du réseau : un message démesuré n'atteint pas l'écran.
                val lu = if (text.length > CalculsVoixHumalis.MESSAGE_MAX) null else text
                principal.launch { if (webSocket === socket) { if (lu == null) terminer("indisponible") else recevoir(lu) } }
            }
            override fun onMessage(webSocket: WebSocket, bytes: ByteString) { principal.launch { if (webSocket === socket) terminer("indisponible") } }
            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(1000, null); principal.launch { fermee(webSocket, code) } }
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                val code = response?.code?.takeIf { it >= 400 }?.let { 4000 + it } ?: 0
                principal.launch { fermee(webSocket, code, CalculsVoixHumalis.sansReseau(t)) }
            }
        })
    }

    private suspend fun fermee(de: WebSocket, code: Int, horsLigne: Boolean = false) {
        if (de !== socket || fini) return
        if (code == 4401 && source.session && !renouvelee && raison.isEmpty()) {
            renouvelee = true
            prete = false
            socket = null
            if (Session.jetonNeuf(partie) != null && !fini) return ouvrir()
            if (fini) return
        }
        terminer(CalculsVoixHumalis.fin(code, raison, prete, horsLigne))
    }

    private fun envoyer(vararg champs: Pair<String, String>) { socket?.send(versJson(mapOf(*champs))) }

    private fun surMicro(sons: ShortArray) {
        niveauMicro = max(niveauMicro * 0.6, CalculsVoixHumalis.niveau(sons))
        if (!prete || muet || fini) return
        val t = maintenant()
        val parle = son.parle
        if (parle) finParole = t
        val filtres = CalculsVoixHumalis.filtrerEcho(sons, parle, t - finParole, son.annulation)
        envoyer("type" to "audio", "data" to Base64.encodeToString(CalculsVoixHumalis.enOctets(filtres), Base64.NO_WRAP))
    }

    private fun recevoir(brut: String) {
        if (fini) return
        val m = lireJson(brut) as? Map<*, *> ?: return
        fun lu(cle: String) = m[cle] as? String ?: ""
        when (lu("type")) {
            "ready" -> {
                prete = true
                if (depuis == 0L) depuis = maintenant()
                if (muet) envoyer("type" to "mute")
                etat = voix()
            }
            "audio" -> {
                if (ignorer || !prete) return
                val octets = try { Base64.decode(lu("data"), Base64.DEFAULT) } catch (e: IllegalArgumentException) { return }
                son.jouer(CalculsVoixHumalis.enSons(octets) ?: return)
                etat = "parle"
            }
            "interrupted" -> {
                son.vider()
                ignorer = false
                nouveauDit = true
                etat = "ecoute"
            }
            "heard" -> {
                ignorer = false
                texteEntendu = ((if (nouvelEntendu) "" else texteEntendu) + lu("text")).takeLast(CalculsVoixHumalis.TEXTE_MAX)
                nouvelEntendu = false
                nouveauDit = true
                entendu = CalculsVoixHumalis.finDuTexte(texteEntendu)
            }
            "said" -> {
                if (ignorer) return
                texteDit = ((if (nouveauDit) "" else texteDit) + lu("text")).takeLast(CalculsVoixHumalis.TEXTE_MAX)
                nouveauDit = false
                nouvelEntendu = true
                dit = CalculsVoixHumalis.finDuTexte(texteDit)
            }
            "turn" -> {
                ignorer = false
                nouvelEntendu = true
                nouveauDit = true
                if (etat == "reflechit") etat = voix()
            }
            "tool" -> etat = "reflechit"
            "tool_done" -> etat = voix()
            "switching" -> etat = "connexion"
            "end", "error" -> if (lu("reason").isNotEmpty()) raison = lu("reason")
            else -> return
        }
        publier()
    }

    fun micro(coupe: Boolean) {
        if (fini || coupe == muet) return
        muet = coupe
        if (prete) envoyer("type" to if (coupe) "mute" else "unmute")
        ConversationHumalis.microCoupe = coupe
    }

    fun couperParole() {
        if (fini || !prete || !son.parle) return
        son.vider()
        ignorer = true
        etat = "ecoute"
        publier()
    }

    /** « ecrire … pendant l'appel » : comme si c'était dit. Rien ne part avant l'ouverture, ni après la fin. */
    fun ecrire(texte: String) {
        val mots = texte.trim().take(CalculsVoixHumalis.ECRIT_MAX)
        if (mots.isEmpty() || !prete || fini) return
        envoyer("type" to "text", "text" to mots)
        ignorer = false
        nouvelEntendu = true
        nouveauDit = true
        entendu = CalculsVoixHumalis.finDuTexte(mots)
        dit = ""
        if (etat == "ecoute") etat = "reflechit"
        publier()
    }

    fun terminer(pourquoi: String) {
        if (fini) return
        fin = pourquoi
        etat = "fini"
        niveau = 0.0
        compter()
        tic?.cancel()
        son.arreter()
        service?.finir()
        socket?.let {
            it.send("{\"type\":\"end\"}")
            it.close(1000, null)
        }
        socket = null
        publier()
    }
}

/** Le micro et le haut-parleur, avec l'annulation d'écho du système. */
private class SonDirectHumalis {
    private var micro: AudioRecord? = null
    private var annuleur: AcousticEchoCanceler? = null
    private val voix = LinkedBlockingQueue<ShortArray>()
    private var lecteur: AudioTrack? = null
    @Volatile private var arrete = false
    @Volatile var perdu = false
        private set
    /** Change à chaque « vider » : un son déjà pris dans la file n'est plus joué. */
    @Volatile private var tour = 0
    private var suivant = 0.0
    private val prevus = ArrayDeque<Triple<Double, Double, Double>>()
    private var modeAvant = AudioManager.MODE_NORMAL
    var annulation = false
        private set

    private val audio get() = Appli.contexte.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private fun maintenant() = SystemClock.elapsedRealtime() / 1000.0
    val parle: Boolean get() = suivant > maintenant()

    fun niveauVoix(): Double {
        val t = maintenant()
        while (prevus.isNotEmpty() && prevus.first().second <= t) prevus.removeFirst()
        return prevus.firstOrNull()?.takeIf { it.first <= t }?.third ?: 0.0
    }

    /** Faux si aucun micro ne s'ouvre. La permission est déjà donnée. */
    @SuppressLint("MissingPermission")
    fun demarrer(surMicro: (ShortArray) -> Unit): Boolean {
        try {
            modeAvant = audio.mode
            audio.mode = AudioManager.MODE_IN_COMMUNICATION
            hautParleur(true)
            val mono = AudioFormat.CHANNEL_IN_MONO
            val pcm = AudioFormat.ENCODING_PCM_16BIT
            val place = max(AudioRecord.getMinBufferSize(CalculsVoixHumalis.MICRO_HZ, mono, pcm), 6400)
            val m = AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, CalculsVoixHumalis.MICRO_HZ, mono, pcm, place)
            micro = m
            if (m.state != AudioRecord.STATE_INITIALIZED) { arreter(); return false }
            annuleur = if (AcousticEchoCanceler.isAvailable()) AcousticEchoCanceler.create(m.audioSessionId) else null
            annuleur?.enabled = true
            annulation = annuleur?.enabled == true
            m.startRecording()
            if (m.recordingState != AudioRecord.RECORDSTATE_RECORDING) { arreter(); return false }
            val sortie = AudioTrack.Builder()
                .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                .setAudioFormat(AudioFormat.Builder().setEncoding(pcm).setSampleRate(CalculsVoixHumalis.VOIX_HZ).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setBufferSizeInBytes(max(AudioTrack.getMinBufferSize(CalculsVoixHumalis.VOIX_HZ, AudioFormat.CHANNEL_OUT_MONO, pcm), 9600))
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build()
            lecteur = sortie
            sortie.play()
            thread(name = "humalis-micro") { ecouter(m, surMicro) }
            thread(name = "humalis-voix") { lire(sortie) }
            return true
        } catch (e: RuntimeException) {
            arreter()
            return false
        }
    }

    /** Le fil qui ouvre un appareil le rend : le fermer d'un autre fil pendant une lecture arrêterait l'application. */
    private fun ecouter(m: AudioRecord, surMicro: (ShortArray) -> Unit) {
        try {
            while (!arrete) {
                val tampon = ShortArray(1600)
                val lus = m.read(tampon, 0, tampon.size)
                if (lus < 0) { perdu = !arrete; break }
                if (lus > 0 && !arrete) surMicro(tampon.copyOf(lus))
            }
        } finally {
            annuleur?.release()
            try { m.stop() } catch (_: IllegalStateException) { }
            m.release()
        }
    }

    private fun lire(sortie: AudioTrack) {
        try {
            while (!arrete) {
                val depuis = tour
                val sons = voix.poll(100, TimeUnit.MILLISECONDS) ?: continue
                var place = 0
                // Par petits morceaux : « couper la parole » se fait entendre tout de suite.
                while (place < sons.size && !arrete && depuis == tour) {
                    val ecrits = sortie.write(sons, place, min(1200, sons.size - place))
                    if (ecrits <= 0) break
                    place += ecrits
                }
            }
        } finally {
            try { sortie.pause(); sortie.flush() } catch (_: IllegalStateException) { }
            sortie.release()
        }
    }

    fun jouer(sons: ShortArray) {
        val t = maintenant()
        if (arrete || suivant - t > CalculsVoixHumalis.ATTENTE_MAX) return
        voix.add(sons)
        val debut = max(suivant, t)
        suivant = debut + sons.size / CalculsVoixHumalis.VOIX_HZ.toDouble()
        prevus.addLast(Triple(debut, suivant, CalculsVoixHumalis.niveau(sons)))
    }

    fun vider() {
        tour++
        voix.clear()
        prevus.clear()
        suivant = 0.0
        lecteur?.let { try { it.pause(); it.flush(); it.play() } catch (_: IllegalStateException) { } }
    }

    private fun hautParleur(oui: Boolean) {
        if (Build.VERSION.SDK_INT >= 31) {
            // Un casque ou des écouteurs déjà choisis restent la sortie.
            val branche = audio.availableCommunicationDevices.any { it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET || it.type == AudioDeviceInfo.TYPE_USB_HEADSET || it.type == AudioDeviceInfo.TYPE_BLE_HEADSET }
            if (!oui) audio.clearCommunicationDevice()
            else if (!branche) audio.availableCommunicationDevices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }?.let { audio.setCommunicationDevice(it) }
        } else {
            @Suppress("DEPRECATION")
            audio.isSpeakerphoneOn = oui && !audio.isWiredHeadsetOn
        }
    }

    fun arreter() {
        if (arrete) return
        val enRoute = lecteur != null
        arrete = true
        prevus.clear()
        voix.clear()
        suivant = 0.0
        // Les deux fils voient « arrete » et rendent leurs appareils ; sans eux, le micro se rend ici.
        if (!enRoute) {
            annuleur?.release()
            micro?.release()
        }
        micro = null
        lecteur = null
        hautParleur(false)
        audio.mode = modeAvant
    }
}
`;

export const SONS_KT = String.raw`// Produit par Humalis : les sons en cours (« un son joue », « arreter le son »).
package PAQUET

import android.media.MediaPlayer
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

object SonsHumalis {
    var joue by mutableStateOf(false)
        private set
    private val enCours = LinkedHashSet<MediaPlayer>()

    fun suivre(lecteur: MediaPlayer) {
        enCours.add(lecteur)
        joue = true
        lecteur.setOnCompletionListener { finir(it) }
        lecteur.setOnErrorListener { l, _, _ -> finir(l); true }
    }

    /** Un autre son prend la place de celui-ci. */
    fun oublier(lecteur: MediaPlayer?) {
        if (lecteur != null && enCours.remove(lecteur)) joue = enCours.isNotEmpty()
    }

    private fun finir(lecteur: MediaPlayer) {
        oublier(lecteur)
        lecteur.release()
    }

    fun arreter() {
        val tous = enCours.toList()
        enCours.clear()
        joue = false
        for (l in tous) l.release()
    }

    /** Un son de l'application ou d'une adresse, dont on connaît la fin. */
    fun jouer(source: String, adresse: Boolean, gauche: Float, droite: Float) {
        val lecteur = MediaPlayer()
        try {
            if (adresse) lecteur.setDataSource(source)
            else Appli.contexte.assets.openFd(source).use { lecteur.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
            lecteur.setVolume(gauche, droite)
            suivre(lecteur)
            lecteur.setOnPreparedListener { it.start() }
            lecteur.prepareAsync()
        } catch (e: Exception) {
            finir(lecteur)
            android.util.Log.w("Humalis", "le son « " + source + " » est introuvable dans l'application.")
        }
    }
}
`;

/**
 * « parler en direct partout » : Android ne laisse le micro ouvert hors de l'écran qu'à un service au premier plan, avec sa
 * notification. Elle rouvre l'application, et son bouton raccroche. Fermer l'application de la liste termine l'appel.
 */
export const APPEL_PARTOUT_KT = String.raw`// Produit par Humalis : un appel qui continue quand l'application n'est plus à l'écran (« parler en direct partout »).
package PAQUET

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

object AppelPartoutHumalis : ServiceAppelHumalis {
    /** Le service en marche ; il n'est arrêté qu'une fois sa notification posée, comme Android l'exige. */
    internal var enMarche: AppelEnCoursHumalis? = null

    override suspend fun commencer() {
        // Sans la permission, l'appel continue quand même : la notification ne se voit simplement pas.
        if (Build.VERSION.SDK_INT >= 33) permission(Manifest.permission.POST_NOTIFICATIONS)
        // L'application vient de passer derrière : Android refuse, et l'appel vaut tant que l'écran est là.
        try { ContextCompat.startForegroundService(Appli.contexte, Intent(Appli.contexte, AppelEnCoursHumalis::class.java)) } catch (_: IllegalStateException) { }
    }

    override fun finir() { enMarche?.stopSelf() }
}

class AppelEnCoursHumalis : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        try {
            if (Build.VERSION.SDK_INT >= 30) startForeground(NUMERO, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE) else startForeground(NUMERO, notification())
        } catch (_: RuntimeException) {
            stopSelf()
            return START_NOT_STICKY
        }
        AppelPartoutHumalis.enMarche = this
        if (intent?.action == RACCROCHER) ConversationHumalis.raccrocher()
        if (!ConversationHumalis.active) stopSelf()
        return START_NOT_STICKY
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        ConversationHumalis.raccrocher()
        stopSelf()
    }

    override fun onDestroy() {
        if (AppelPartoutHumalis.enMarche === this) AppelPartoutHumalis.enMarche = null
        super.onDestroy()
    }

    private fun notification(): Notification {
        val francais = Configuration.LANGUE_ENVOYEE.startsWith("fr")
        if (Build.VERSION.SDK_INT >= 26) {
            (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager)
                .createNotificationChannel(NotificationChannel(CANAL, if (francais) "Appel en cours" else "Ongoing call", NotificationManager.IMPORTANCE_LOW))
        }
        val ouvrir = PendingIntent.getActivity(this, NUMERO, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val finir = PendingIntent.getService(this, NUMERO, Intent(this, AppelEnCoursHumalis::class.java).setAction(RACCROCHER), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        return NotificationCompat.Builder(this, CANAL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(getString(R.string.app_name))
            .setContentText(if (francais) "Appel en cours" else "Ongoing call")
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setOngoing(true)
            .setUsesChronometer(true)
            .setContentIntent(ouvrir)
            .addAction(0, if (francais) "Raccrocher" else "Hang up", finir)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build()
    }

    private companion object {
        const val CANAL = "humalis_appel"
        const val NUMERO = 7431
        const val RACCROCHER = "humalis.RACCROCHER"
    }
}
`;

/** « un son joue », « arreter le son » : chaque son des lecteurs de l'application est suivi (Sons.kt). */
export function avecSonsSuivisKotlin(code: string, suivis: boolean): string {
  if (!suivis) return code;
  return code
    // Le son 3d et la réserve de sons courts ne disent pas quand un son finit : un lecteur qui le dit les remplace.
    .replace('        if (depuis != null && sonSpatial?.invoke(source, volume, depuis) == true) return\n', '')
    .replace('        val p = pouleDeSons()\n        val id = charges[source]\n', '        if (SONS_SUIVIS) return SonsHumalis.jouer(source, estAdresse(source), gauche, droite)\n        val p = pouleDeSons()\n        val id = charges[source]\n')
    .replace('    private fun pouleDeSons()', '    private val SONS_SUIVIS = true\n    private fun pouleDeSons()')
    .replace(/^( *)(lecteur(?:MediaSource)?)\?\.release\(\)$/m, '$1SonsHumalis.oublier($2)\n$1$2?.release()')
    .replace(/^( *)start\(\)$/m, '$1start()\n$1SonsHumalis.suivre(this)');
}
