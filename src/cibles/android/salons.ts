/**
 * Le multijoueur sur Android : Salons.kt. Le même comportement que le module JavaScript du moteur
 * (src/cibles/commun/salons-js.ts) : une connexion à la fois (OkHttp, licence Apache-2.0), la reprise après une
 * coupure, la file des événements jusqu'à l'accusé du serveur, et le lissage des autres joueurs
 * (src/cibles/commun/salons-interpolation.ts, recopié ici).
 */

export const VERSION_OKHTTP = '4.12.0';
export const DEPENDANCE_SALONS = `implementation("com.squareup.okhttp3:okhttp:${VERSION_OKHTTP}")`;

export const SALONS_KT = String.raw`// Produit par Humalis : les salons du multijoueur, servis par le serveur Humalis (/humalis/salons/<nom>).
package PAQUET

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.CancellableContinuation
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener

/** Un événement reçu du salon : son nom, sa fiche, son expéditeur (« serveur » quand c'est le serveur). */
class EvenementSalonHumalis(val nom: String, val donnees: Any?, val expediteur: String)

object SalonHumalis {
    /** Faux avant l'entrée, pendant une reconnexion, après « quitter le salon ». */
    var connecte by mutableStateOf(false)
        private set
    /** Change à chaque état reçu : une vue qui lit les joueurs se redessine. */
    var tic by mutableIntStateOf(0)
        private set
    /** Le code du salon où l'on est (6 caractères). */
    var code by mutableStateOf("")
        private set
    /** Dans « quand un evenement … arrive » : la fiche reçue et son expéditeur. */
    var evenement: Any? = emptyMap<String, Any?>()
        private set
    var expediteur: String = ""
        private set

    private const val RETARD = 100.0
    private const val REMONTEE = 0.5
    private const val TAILLE_ETAT = 4 * 1024
    private const val TAILLE_EVENEMENT = 16 * 1024
    private val RELANCES = listOf(500L, 1000L, 2000L)
    private val DEFINITIFS = setOf(1008, 1009, 4001, 4002, 4003, 4004, 4005)

    private val client = OkHttpClient()
    private val principal = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val flux = MutableSharedFlow<EvenementSalonHumalis>(extraBufferCapacity = 256)
    /** Les événements reçus : chaque page ouverte les lit dans l'ordre. */
    val evenements: SharedFlow<EvenementSalonHumalis> = flux

    private var socket: WebSocket? = null
    private var nom: String? = null
    private var jeton: String? = null
    private var cadence = 20
    private var refus: String? = null
    private var attente: CancellableContinuation<Unit>? = null
    private var fini = true
    private var recu = 0L
    private var numero = 0L
    private val file = mutableListOf<Pair<Long, String>>()
    private var etatPartage: String? = null
    private var dernierPartage = ""
    private var dernierEnvoi = 0.0
    private var essais = 0
    private var decalage = Double.POSITIVE_INFINITY
    private var affiche = Double.NEGATIVE_INFINITY
    private val tampons = HashMap<String, MutableList<Pair<Double, Map<String, Any?>>>>()
    private val infos = LinkedHashMap<String, Map<String, Any?>>()
    private var envoi: Job? = null
    private var relance: Job? = null
    private var brancheSession = false

    private fun maintenant(): Double = System.currentTimeMillis().toDouble()

    /** Entre deux états : x, y, z au prorata du temps, rotation par le plus court chemin ; le reste, l'état d'avant. */
    fun interpoler(e: List<Pair<Double, Map<String, Any?>>>, t: Double): Map<String, Any?> {
        if (e.isEmpty()) return emptyMap()
        var i = e.size - 1
        while (i >= 0 && e[i].first > t) i--
        if (i < 0) return e[0].second
        val a = e[i]
        if (i + 1 >= e.size || e[i + 1].first <= a.first) return a.second
        val b = e[i + 1]
        val f = (t - a.first) / (b.first - a.first)
        val r = LinkedHashMap(a.second)
        for (cle in listOf("x", "y", "z")) {
            val va = a.second[cle]
            val vb = b.second[cle]
            if (va is Number && vb is Number) r[cle] = va.toDouble() + (vb.toDouble() - va.toDouble()) * f
        }
        val ra = a.second["rotation"]
        val rb = b.second["rotation"]
        if (ra is Number && rb is Number) {
            val ecart = (((rb.toDouble() - ra.toDouble()) % 360.0) + 540.0) % 360.0 - 180.0
            r["rotation"] = ra.toDouble() + ecart * f
        }
        return r
    }

    private fun adresse(nom: String): String {
        if (nom.isEmpty() || nom.contains('\u0000') || nom.contains('/') || nom.contains('\\') || nom == "." || nom == "..") throw IllegalArgumentException("Nom de salon invalide.")
        val base = Configuration.SERVEUR.trimEnd('/').replaceFirst(Regex("^http"), "ws")
        return base + "/humalis/salons/" + java.net.URLEncoder.encode(nom, "UTF-8").replace("+", "%20")
    }

    private fun envoyerTexte(texte: String) {
        if (jeton != null) socket?.send(texte)
    }

    private fun remettre() {
        envoi?.cancel()
        relance?.cancel()
        envoi = null
        relance = null
        socket = null
        jeton = null
        code = ""
        refus = null
        recu = 0
        numero = 0
        file.clear()
        etatPartage = null
        dernierPartage = ""
        essais = 0
        decalage = Double.POSITIVE_INFINITY
        affiche = Double.NEGATIVE_INFINITY
        tampons.clear()
        infos.clear()
        connecte = false
        tic++
    }

    private fun ouvrir(demande: Map<String, Any?>) {
        val nom = nom ?: return
        val requete = Request.Builder().url(adresse(nom)).header("x-humalis-mobile", "1").apply {
            Session.jeton?.let { header("Authorization", "Bearer " + it) }
        }.build()
        var ws: WebSocket? = null
        ws = client.newWebSocket(requete, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                webSocket.send(enJsonHumalis(demande + ("t" to "entrer")))
            }
            override fun onMessage(webSocket: WebSocket, text: String) {
                principal.launch { if (webSocket === socket) recevoir(lireJson(text)) }
            }
            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                webSocket.close(1000, null)
                principal.launch { fermeture(webSocket, code, reason) }
            }
            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                principal.launch { fermeture(webSocket, code, reason) }
            }
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                principal.launch { fermeture(webSocket, 1006, "") }
            }
        })
        socket = ws
    }

    private fun accuser(a: Any?) {
        if (a is Number) file.removeAll { it.first <= a.toLong() }
    }

    @Suppress("UNCHECKED_CAST")
    private fun recevoir(m: Any?) {
        val message = m as? Map<String, Any?> ?: return
        when (message["t"]) {
            "entre" -> {
                jeton = message["jeton"] as? String
                code = message["code"] as? String ?: ""
                cadence = (message["cadence"] as? Number)?.toInt()?.coerceAtLeast(1) ?: 20
                essais = 0
                if (recu == 0L) recu = (message["s"] as? Number)?.toLong() ?: 0L
                accuser(message["a"])
                for ((_, texte) in file) socket?.send(texte)
                connecte = true
                envoi?.cancel()
                val pas = 1000L / cadence
                envoi = principal.launch {
                    while (isActive) {
                        delay(pas)
                        envoyerEtat()
                    }
                }
                attente?.let { attente = null; it.resume(Unit) }
            }
            "etats" -> {
                val h = (message["h"] as? Number)?.toDouble() ?: return
                val ecart = maintenant() - h
                decalage = if (ecart < decalage) ecart else minOf(ecart, decalage + REMONTEE)
                val presents = LinkedHashSet<String>()
                for (j in (message["j"] as? List<Any?>).orEmpty()) {
                    val joueur = j as? Map<String, Any?> ?: continue
                    val id = joueur["id"] as? String ?: continue
                    presents.add(id)
                    val tampon = tampons.getOrPut(id) { mutableListOf() }
                    tampon.add(h to ((joueur["d"] as? Map<String, Any?>) ?: emptyMap()))
                    while (tampon.size > 64) tampon.removeAt(0)
                    infos[id] = mapOf("id" to id, "nom" to joueur["nom"], "latence" to joueur["latence"], "connecte" to joueur["connecte"])
                }
                infos.keys.retainAll(presents)
                tampons.keys.retainAll(presents)
                accuser(message["a"])
                tic++
            }
            "ev" -> {
                val s = (message["s"] as? Number)?.toLong() ?: return
                if (s <= recu) return
                recu = s
                flux.tryEmit(EvenementSalonHumalis(message["n"] as? String ?: "", message["d"] ?: emptyMap<String, Any?>(), message["de"] as? String ?: ""))
            }
            "ping" -> envoyerTexte(enJsonHumalis(mapOf("t" to "pong", "h" to message["h"])))
            "refus" -> refus = message["raison"] as? String
        }
    }

    private fun fermeture(ws: WebSocket, code: Int, raison: String) {
        if (ws !== socket) return
        socket = null
        connecte = false
        val definitif = fini || refus != null || code in DEFINITIFS || jeton == null
        if (definitif) {
            val message = refus ?: if (jeton != null) raison.ifEmpty { "le salon a fermé la connexion" } else "le serveur des salons ne répond pas"
            val enAttente = attente
            attente = null
            remettre()
            nom = null
            fini = true
            enAttente?.resumeWithException(IllegalStateException(message))
            return
        }
        // Une coupure : on revient avec le jeton, 0,5 s puis 1 s, 2 s, puis toutes les 5 s (le serveur garde la place 15 s).
        val delai = RELANCES.getOrElse(essais) { 5000L }
        essais++
        relance = principal.launch {
            delay(delai)
            val j = jeton ?: return@launch
            ouvrir(mapOf("reprise" to mapOf("jeton" to j, "recu" to recu)))
        }
    }

    private fun envoyerEtat() {
        val etat = etatPartage ?: return
        val t = maintenant()
        if (etat == dernierPartage && t - dernierEnvoi < 1000) return
        dernierPartage = etat
        dernierEnvoi = t
        envoyerTexte("{\"t\":\"etat\",\"d\":$etat}")
    }

    private suspend fun entrer(nom: String, demande: Map<String, Any?>) {
        if (!brancheSession) {
            brancheSession = true
            Session.quandSessionFermee.add { quitter() }
        }
        if (this.nom != null) quitter()
        this.nom = nom
        fini = false
        suspendCancellableCoroutine { suite ->
            attente = suite
            ouvrir(demande)
        }
    }

    /** « rejoindre le salon "circuit" » (le premier salon ouvert qui a de la place), « … avec code c ». */
    suspend fun rejoindre(nom: String, code: Any? = null) {
        entrer(nom, if (code == null) mapOf("mode" to "ouvert") else mapOf("mode" to "code", "code" to texte(code)))
    }

    /** « creer un salon "circuit" dans c » : un salon privé ; son code se lit ensuite dans « code ». */
    suspend fun creer(nom: String) {
        entrer(nom, mapOf("mode" to "creer"))
    }

    /** Hors d'un « essayer » : un échec se montre en message plutôt que d'arrêter l'application. */
    suspend fun rejoindreOuDire(nom: String, code: Any? = null) {
        try { rejoindre(nom, code) } catch (e: Exception) {
            if (e is java.util.concurrent.CancellationException) throw e
            Messages.afficher(raisonDe(e), "erreur")
        }
    }

    suspend fun creerOuDire(nom: String) {
        try { creer(nom) } catch (e: Exception) {
            if (e is java.util.concurrent.CancellationException) throw e
            Messages.afficher(raisonDe(e), "erreur")
        }
    }

    fun quitter() {
        if (nom == null) return
        fini = true
        val ws = socket
        if (ws != null && jeton != null) ws.send("{\"t\":\"quitter\"}")
        ws?.close(1000, null)
        remettre()
        nom = null
    }

    /** « partager v avec le salon » : la dernière fiche part à la cadence du salon. */
    fun partager(valeur: Any?) {
        if (nom == null) throw IllegalStateException("« partager … avec le salon » : rejoignez un salon d'abord.")
        if (valeur !is Map<*, *>) throw IllegalStateException("« partager … avec le salon » attend une fiche.")
        val texte = enJsonHumalis(valeur)
        if (texte.toByteArray(Charsets.UTF_8).size > TAILLE_ETAT) throw IllegalStateException("la fiche partagée dépasse 4 Kio : partagez seulement ce que les autres doivent voir.")
        etatPartage = texte
    }

    /** « envoyer evenement "x" avec v au salon » : fiable et dans l'ordre (gardé jusqu'à l'accusé du serveur). */
    fun envoyer(nomEvenement: String, valeur: Any? = emptyMap<String, Any?>()) {
        if (nom == null) throw IllegalStateException("« envoyer evenement … au salon » : rejoignez un salon d'abord.")
        numero++
        val texte = enJsonHumalis(mapOf("t" to "ev", "n" to nomEvenement, "d" to valeur, "s" to numero))
        if (texte.toByteArray(Charsets.UTF_8).size > TAILLE_EVENEMENT) throw IllegalStateException("l'événement « $nomEvenement » dépasse 16 Kio.")
        file.add(numero to texte)
        envoyerTexte(texte)
    }

    /** Les autres joueurs, lissés à l'instant affiché ; chaque fiche complétée par ses valeurs par défaut. */
    fun joueurs(defauts: Map<String, Any?> = emptyMap()): List<Any?> {
        tic
        if (!decalage.isFinite()) return emptyList()
        affiche = maxOf(affiche, maintenant() - decalage - RETARD)
        val t = affiche
        return infos.map { (id, info) ->
            val tampon = tampons[id] ?: mutableListOf()
            while (tampon.size > 2 && tampon[1].first <= t - 1000) tampon.removeAt(0)
            LinkedHashMap<String, Any?>(defauts).apply { putAll(interpoler(tampon, t)); putAll(info) }
        }
    }

    /** Avant chaque gestionnaire : la fiche et l'expéditeur qu'il lit. */
    fun recevant(ev: EvenementSalonHumalis) {
        evenement = ev.donnees
        expediteur = ev.expediteur
    }
}
`;

/** Une fiche de valeurs par défaut en Kotlin (0, "", faux, [], fiches). */
export function defautsKotlin(type: import('../../ri/types.js').TypeValeur | undefined): string {
  if (!type || type.genre !== 'fiche') return 'emptyMap<String, Any?>()';
  const champ = (t: import('../../ri/types.js').TypeValeur): string => {
    switch (t.genre) {
      case 'nombre': return '0.0';
      case 'texte': return '""';
      case 'booleen': return 'false';
      case 'liste': return 'emptyList<Any?>()';
      case 'fiche': return defautsKotlin(t);
      default: return 'null';
    }
  };
  return type.champs.length ? `mapOf<String, Any?>(${type.champs.map((c) => `${JSON.stringify(c.nom)} to ${champ(c.type)}`).join(', ')})` : 'emptyMap<String, Any?>()';
}
