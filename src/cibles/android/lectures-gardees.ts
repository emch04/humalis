/**
 * « pages gardees sur l'appareil », sur Android : ce que les pages ont lu reste sur l'appareil, chiffré, pour ce compte seulement.
 * Une page déjà lue, ou préparée d'avance, se montre dès sa première image ; le serveur répond derrière.
 */
import type { Action, Application } from '../../ri/types.js';
import { enCommentaire } from '../commun/commentaire.js';
import { EcrivainKotlin } from './ecrivain.js';
import { nomKotlin } from './noms.js';

export const LECTURES_GARDEES_KT = String.raw`// Produit par Humalis : « pages gardees sur l'appareil ».
package PAQUET

import android.app.ActivityManager
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.os.BatteryManager
import android.util.Base64
import androidx.compose.runtime.snapshotFlow
import java.io.File
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

/** Une réponse gardée, et l'heure de sa lecture. */
class LectureGardee(val valeur: Any?, val lueA: Long)

/** Ce que le serveur a répondu à une lecture faite derrière une page déjà montrée. */
private class RetourDuServeur(val valeur: Any?, val erreur: ErreurHumalis?, val introuvable: String?)

object LecturesGardees {
    private const val CLE = "humalis.lectures"
    private const val ENTREES = 400
    private const val OCTETS = 40_000_000L
    private const val UNE_ENTREE = 2_000_000
    private const val JOURS = 30L * 24 * 3_600_000
    private const val FRAICHE = 15L * 60_000

    private val memoire = object : LinkedHashMap<String, LectureGardee>(64, 0.75f, true) {
        override fun removeEldestEntry(ancienne: MutableMap.MutableEntry<String, LectureGardee>?) = size > 200
    }
    // Un seul fil pour les fichiers : un effacement passe toujours après les écritures déjà demandées.
    private val fichiers = Dispatchers.IO.limitedParallelism(1)
    private val portee = CoroutineScope(kotlinx.coroutines.SupervisorJob() + Dispatchers.Main)
    /** Change à chaque session fermée : une réponse demandée avant ne se garde plus. */
    @Volatile private var epoque = 0
    /** Le dernier envoi réussi : ce qui a été lu avant est à vérifier. */
    @Volatile var dernierEnvoi = 0L
        private set
    private var enCours = 0
    private var derniereDemande = 0L
    /** Le message « le serveur ne répond pas », tant qu'il est à l'écran, et s'il dit déjà une date. */
    private var avis: MessageHumalis? = null
    private var avisDate = false
    private var ditA = 0L

    init { Session.quandSessionFermee.add { toutOublier() } }

    /** Un envoi a réussi : ce qui est gardé a pu changer. */
    fun envoiReussi() { dernierEnvoi = System.currentTimeMillis() }

    /** « relire apres … » : le temps pendant lequel ce qui est gardé suffit, sans rien redemander. */
    var fraicheur = 2000L
    private var neufDepuis = 0L
    /** « relire la page » : ce qui a été lu avant ne suffit plus. */
    fun demanderDuNeuf() { neufDepuis = System.currentTimeMillis() }
    private fun fraiche(lueA: Long) = lueA > neufDepuis && System.currentTimeMillis() - lueA in 0..fraicheur

    private fun dossier() = File(Appli.contexte.noBackupFilesDir, "humalis-lectures")

    /** Le compte, l'adresse entière et ses filtres ; rien sans personne connectée. */
    fun cle(adresse: String, id: String?, source: SourceHumalis?, filtres: List<Pair<String, String>>, dans: String?): String? {
        val compte = identifiant(Session.personne?.get("id")).ifEmpty { return null }
        val tout = listOf(compte, source?.nom ?: "", Serveur.adresseDeLecture(adresse, id, source, filtres), dans ?: "", Configuration.LANGUE_ENVOYEE).joinToString("\n")
        return MessageDigest.getInstance("SHA-256").digest(tout.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
    }

    /** La clé des fichiers, elle-même au coffre de l'appareil : effacée, plus rien ne se relit. */
    private fun cleDesFichiers(creer: Boolean): SecretKeySpec? {
        val gardee = Coffre.lire(CLE)
        if (gardee != null) return SecretKeySpec(Base64.decode(gardee, Base64.NO_WRAP), "AES")
        if (!creer) return null
        val neuve = ByteArray(32).also { SecureRandom().nextBytes(it) }
        Coffre.ecrire(CLE, Base64.encodeToString(neuve, Base64.NO_WRAP))
        return SecretKeySpec(neuve, "AES")
    }

    /** La réponse gardée ; en mémoire, elle est là sans attendre. */
    suspend fun lue(cle: String): LectureGardee? {
        memoire[cle]?.let { return it }
        val partie = epoque
        val lue = withContext(fichiers) {
            try {
                val fichier = File(dossier(), cle)
                if (!fichier.exists()) return@withContext null
                val octets = fichier.readBytes()
                val chiffre = Cipher.getInstance("AES/GCM/NoPadding")
                chiffre.init(Cipher.DECRYPT_MODE, cleDesFichiers(false) ?: return@withContext null, GCMParameterSpec(128, octets, 0, 12))
                // Le nom du fichier est vérifié avec son contenu : une réponse ne se fait pas passer pour une autre.
                chiffre.updateAAD(cle.toByteArray(Charsets.UTF_8))
                val clair = String(chiffre.doFinal(octets, 12, octets.size - 12), Charsets.UTF_8)
                val lueA = clair.substringBefore('\n').toLong()
                if (System.currentTimeMillis() - lueA > JOURS) { fichier.delete(); return@withContext null }
                fichier.setLastModified(System.currentTimeMillis())
                LectureGardee(lireJson(clair.substringAfter('\n')), lueA)
            } catch (e: Exception) { null }
        }
        // La session s'est fermée pendant la lecture du fichier : ce qu'il disait n'est plus à personne ici.
        if (lue == null || partie != epoque) return null
        memoire[cle] = lue
        return lue
    }

    private fun garder(cle: String, valeur: Any?, partie: Int) {
        if (partie != epoque) return
        val maintenant = System.currentTimeMillis()
        memoire[cle] = LectureGardee(valeur, maintenant)
        portee.launch(fichiers) {
            try {
                val clair = "$maintenant\n" + versJson(valeur)
                if (partie != epoque) return@launch
                val fichier = File(dossier().apply { mkdirs() }, cle)
                if (clair.length > UNE_ENTREE) { fichier.delete(); return@launch }
                val chiffre = Cipher.getInstance("AES/GCM/NoPadding")
                chiffre.init(Cipher.ENCRYPT_MODE, cleDesFichiers(true)!!)
                chiffre.updateAAD(cle.toByteArray(Charsets.UTF_8))
                val neuf = File(fichier.parentFile, "$cle.neuf")
                neuf.writeBytes(chiffre.iv + chiffre.doFinal(clair.toByteArray(Charsets.UTF_8)))
                if (partie != epoque || !neuf.renameTo(fichier)) neuf.delete()
            } catch (e: Exception) { /* Un disque plein coûte la page gardée, jamais la page. */ }
        }
    }

    private fun oublier(cle: String) {
        memoire.remove(cle)
        portee.launch(fichiers) { File(dossier(), cle).delete() }
    }

    /** La session se ferme, ou le compte change : la clé d'abord, les fichiers ensuite. */
    private fun toutOublier() {
        epoque++
        memoire.clear()
        vaines.clear()
        coupes.clear()
        sonde = null
        dernierEnvoi = 0
        Coffre.effacer(CLE)
        portee.launch(fichiers) { Coffre.effacer(CLE); dossier().deleteRecursively() }
    }

    /** Les moins lues partent d'abord. */
    private suspend fun menage() = withContext(fichiers) {
        val tous = dossier().listFiles()?.sortedByDescending { it.lastModified() } ?: return@withContext
        var octets = 0L
        tous.forEachIndexed { i, f ->
            octets += f.length()
            if (i >= ENTREES || octets > OCTETS || f.name.endsWith(".neuf")) f.delete()
        }
    }

    /** Pas de réseau, ou un serveur en panne : ce qui est gardé vaut mieux que rien. */
    private fun coupure(e: ErreurHumalis) = e.sansReseau || (e.statut ?: 0) >= 500

    /**
     * Un seul message, qui dit de quand datent les données et reste jusqu'au retour du serveur. Sans date : rien n'était gardé.
     * Fermé par la personne, il ne revient pas avant une minute.
     */
    private fun direHorsLigne(lueA: Long?) {
        val ouvert = avis?.takeIf { it in Messages.enCours }
        val texte = "Le serveur ne répond pas." + if (lueA == null) "" else " Données du " + java.text.DateFormat.getDateTimeInstance(java.text.DateFormat.SHORT, java.text.DateFormat.SHORT).format(java.util.Date(lueA)) + "."
        if (ouvert != null && (ouvert.texte == texte || (lueA == null && avisDate))) return
        val maintenant = System.currentTimeMillis()
        if (ouvert == null && maintenant - ditA < 60_000) return
        ditA = maintenant
        ouvert?.let { Messages.enCours.remove(it) }
        avisDate = lueA != null
        Messages.afficher(texte, "info", persistant = true)
        avis = Messages.enCours.lastOrNull()
        veiller()
    }

    private var guet: kotlinx.coroutines.Job? = null
    private val attendu get() = avis != null || coupes.isNotEmpty()
    private fun veiller() { if (guet?.isActive != true) guet = portee.launch { guetter() } }
    /** La dernière lecture coupée : c'est elle qu'on refait pour savoir si le serveur répond. */
    private var sonde: (suspend () -> Unit)? = null
    private val coupes = LinkedHashSet<Chargement>()

    /**
     * Tant que le serveur ne répond pas, une lecture de temps en temps, sans attendre un geste : toutes les trois secondes la première
     * minute, puis dix, puis trente. Rien sans réseau, ni derrière une autre application.
     */
    private suspend fun guetter() {
        var n = 0
        while (attendu) {
            delay(if (n < 20) 3000L else if (n < 45) 10_000L else 30_000L)
            n++
            if (attendu && devant() && (Appli.contexte.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager).activeNetwork != null) sonde?.invoke()
        }
    }

    private fun devant() = ActivityManager.RunningAppProcessInfo().also { ActivityManager.getMyMemoryState(it) }.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE

    /** Une lecture sans rien de gardé a échoué sur une coupure : le même message, au lieu d'un deuxième. */
    fun coupureDite(e: ErreurHumalis): Boolean { if (!coupure(e)) return false; direHorsLigne(null); return true }

    /** Le serveur a répondu : le message s'en va. */
    fun serveurRevenu() {
        if (!attendu) return
        val ouvert = avis
        avis = null
        ditA = 0
        portee.launch {
            if (ouvert != null) Messages.enCours.remove(ouvert)
            sonde = null
            // La page ouverte se met à jour, sans geste.
            val attendent = coupes.toList()
            coupes.clear()
            attendent.forEach { it.reprendre() }
        }
    }

    /** Une lecture que le serveur fait vraiment ; sa réponse se garde, un droit retiré l'efface. */
    private suspend fun demander(cle: String?, adresse: String, id: String?, source: SourceHumalis?, filtres: List<Pair<String, String>>, dans: String?, suivi: ((EtatRequete) -> Unit)?): Any? {
        val partie = epoque
        var prive = false
        var etat = EtatRequete()
        enCours++
        try {
            val lue = Serveur.appel(adresse, id = id, source = source, filtres = filtres, dans = dans, suivi = { etat = it; suivi?.invoke(it) }, prive = { prive = it })
            // Une réponse vide n'est pas une valeur : la garder viderait la page à sa prochaine ouverture.
            if (cle != null) { if (prive || lue == null || etat.statut == "introuvable") oublier(cle) else garder(cle, lue, partie) }
            return lue
        } catch (e: ErreurHumalis) {
            if (cle != null && e.statut in listOf(401, 403, 404, 410)) oublier(cle)
            if (coupure(e)) sonde = { try { demander(cle, adresse, id, source, filtres, dans, null) } catch (encore: ErreurHumalis) { } }
            throw e
        } finally {
            enCours--
            derniereDemande = System.currentTimeMillis()
        }
    }

    /** Une lecture faite par un geste : le serveur d'abord ; ce qui est gardé seulement s'il ne répond pas. */
    suspend fun appel(adresse: String, id: String? = null, source: SourceHumalis? = null, filtres: List<Pair<String, String>> = emptyList(), dans: String? = null, suivi: ((EtatRequete) -> Unit)? = null): Any? {
        val cle = cle(adresse, id, source, filtres, dans)
        return try { demander(cle, adresse, id, source, filtres, dans, suivi) } catch (e: ErreurHumalis) {
            val gardee = if (cle != null && coupure(e)) lue(cle) else null
            if (gardee == null) throw e
            direHorsLigne(gardee.lueA)
            suivi?.invoke(EtatRequete())
            gardee.valeur
        }
    }

    suspend fun lire(adresse: String, id: String? = null, source: SourceHumalis? = null, filtres: List<Pair<String, String>> = emptyList(), dans: String? = null, suivi: ((EtatRequete) -> Unit)? = null, horsLigne: Boolean = false): Any? =
        try { appel(adresse, id, source, filtres, dans, suivi) } catch (e: ErreurHumalis) {
            if (suivi == null && !(horsLigne && e.sansReseau) && !coupureDite(e)) Messages.afficher(e.raison, "erreur")
            null
        }

    /** Les lectures d'un chargement de page. */
    class Chargement(private val portee: CoroutineScope) {
        private var numero = 0
        private var attendues = 0
        private var change = false
        private var rejeu = false
        private var rejouer: (suspend () -> Unit)? = null
        private val neuves = HashSet<String>()

        /** Le chargement part, ou repart avec les réponses neuves. */
        fun commencer(encore: suspend () -> Unit) {
            rejouer = encore
            if (rejeu) return
            numero++
            attendues = 0
            change = false
            neuves.clear()
            perdues.clear()
        }

        /** Les lectures que la coupure a manquées, à refaire au retour du serveur. */
        private val perdues = ArrayList<suspend () -> Unit>()

        private fun perdre(genre: String, cle: String, montree: Any?, suivi: ((EtatRequete) -> Unit)?, poser: (Any?) -> Unit, refaire: suspend () -> RetourDuServeur) {
            // La suite d'une lecture « peindre » envoie quelque chose : elle ne part pas toute seule.
            if (genre == "peindre") return
            coupes.add(this)
            veiller()
            perdues.add {
                val partie = numero
                val retour = refaire()
                if (partie == numero && retour.erreur == null && retour.introuvable == null) {
                    neuves.add(cle)
                    suivi?.invoke(EtatRequete())
                    if (retour.valeur != null && retour.valeur != montree) { if (genre == "rejouer") change = true else poser(retour.valeur) }
                }
            }
        }

        /** Le serveur est revenu : la page encore ouverte relit ce qui lui a manqué. Quittée, sa portée est fermée et rien ne part. */
        internal fun reprendre() {
            val aRefaire = perdues.toList()
            perdues.clear()
            portee.launch {
                aRefaire.map { launch { it() } }.forEach { it.join() }
                refaireLeChargement()
            }
        }

        private suspend fun refaireLeChargement() {
            if (attendues != 0 || !change) return
            change = false
            rejeu = true
            try { rejouer?.invoke() } finally { rejeu = false }
        }

        /**
         * Ce qui est gardé tout de suite, le serveur derrière. « montrer » : la variable change si la réponse a changé ; « rejouer » : la
         * suite s'en est servie, tout le chargement se refait avec les réponses neuves ; « peindre » : la suite attend le serveur.
         */
        suspend fun lire(genre: String, adresse: String, id: String? = null, source: SourceHumalis? = null, filtres: List<Pair<String, String>> = emptyList(), dans: String? = null, suivi: ((EtatRequete) -> Unit)? = null, horsLigne: Boolean = false, essai: Boolean = false, poser: (Any?) -> Unit) {
            val cle = cle(adresse, id, source, filtres, dans)
            val gardee = cle?.let { lue(it) }
            if (cle == null || gardee == null) {
                val lue = if (essai) appel(adresse, id, source, filtres, dans, suivi) else LecturesGardees.lire(adresse, id, source, filtres, dans, suivi, horsLigne)
                if (lue == null && !essai) {
                    if (cle != null && sonde != null) perdre(genre, cle, null, suivi, poser) { redemander(cle, adresse, id, source, filtres, dans) }
                    return
                }
                if (cle != null) neuves.add(cle)
                poser(lue)
                return
            }
            val aVerifier = gardee.lueA < dernierEnvoi
            // Deux composants qui lisent la même chose ensemble ne la demandent qu'une fois.
            if (cle in neuves || (!aVerifier && fraiche(gardee.lueA))) {
                neuves.add(cle)
                suivi?.invoke(EtatRequete())
                poser(gardee.valeur)
                return
            }
            if (genre == "peindre") {
                suivi?.invoke(EtatRequete())
                poser(gardee.valeur)
            }
            val demande = portee.async { redemander(cle, adresse, id, source, filtres, dans) }
            // Après un envoi, ou quand la suite envoie quelque chose, la réponse du serveur vaut mieux : elle a le temps d'arriver.
            val vite = if (genre == "peindre") demande.await() else if (aVerifier) withTimeoutOrNull(400) { demande.await() } else null
            if (vite != null) {
                neuves.add(cle)
                if (vite.erreur == null && vite.introuvable == null) {
                    suivi?.invoke(EtatRequete())
                    if (genre != "peindre" || vite.valeur != gardee.valeur) poser(vite.valeur)
                } else if (vite.erreur != null && coupure(vite.erreur)) {
                    direHorsLigne(gardee.lueA)
                    perdre(genre, cle, gardee.valeur, suivi, poser) { redemander(cle, adresse, id, source, filtres, dans) }
                    suivi?.invoke(EtatRequete())
                    poser(gardee.valeur)
                } else {
                    refuser(vite, gardee, suivi, poser)
                    if (essai && vite.erreur != null) throw vite.erreur
                }
                return
            }
            suivi?.invoke(EtatRequete())
            poser(gardee.valeur)
            val partie = numero
            attendues++
            portee.launch {
                val retour = demande.await()
                if (partie != numero) return@launch
                neuves.add(cle)
                attendues--
                when {
                    retour.erreur != null && coupure(retour.erreur) -> {
                        direHorsLigne(gardee.lueA)
                        perdre(genre, cle, gardee.valeur, null, poser) { redemander(cle, adresse, id, source, filtres, dans) }
                    }
                    retour.erreur != null || retour.introuvable != null -> refuser(retour, gardee, suivi, poser)
                    retour.valeur == gardee.valeur -> Unit
                    genre == "rejouer" -> change = true
                    else -> poser(retour.valeur)
                }
                refaireLeChargement()
            }
        }

        private suspend fun redemander(cle: String, adresse: String, id: String?, source: SourceHumalis?, filtres: List<Pair<String, String>>, dans: String?): RetourDuServeur {
            var introuvable: String? = null
            return try {
                val lue = demander(cle, adresse, id, source, filtres, dans) { if (it.statut == "introuvable") introuvable = it.message }
                RetourDuServeur(lue, null, introuvable)
            } catch (e: ErreurHumalis) { RetourDuServeur(null, e, null) }
        }

        /** Un droit retiré, une fiche supprimée : ce qui était montré s'en va, et la page dit pourquoi. */
        private fun refuser(retour: RetourDuServeur, gardee: LectureGardee, suivi: ((EtatRequete) -> Unit)?, poser: (Any?) -> Unit) {
            poser(if (gardee.valeur is List<*>) emptyList<Any?>() else null)
            val raison = retour.erreur?.raison ?: retour.introuvable ?: ""
            if (suivi != null) suivi(EtatRequete(if (retour.introuvable != null) "introuvable" else "erreur", raison))
            else if (raison.isNotEmpty()) Messages.afficher(raison, "erreur")
        }
    }

    // ─── Les pages préparées d'avance ───

    private val reseau = MutableStateFlow(0)
    private var interrompu = false

    /** Une page qui se charge passe devant : une préparation attend deux secondes de calme. */
    private suspend fun calme() {
        while (enCours > 0 || System.currentTimeMillis() - derniereDemande < 2000) delay(250)
    }

    /** Ni en économie de données, ni batterie presque vide, ni derrière une autre application. */
    private fun moment(): Boolean {
        val liaison = Appli.contexte.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val econome = liaison.isActiveNetworkMetered && liaison.restrictBackgroundStatus == ConnectivityManager.RESTRICT_BACKGROUND_STATUS_ENABLED
        val batterie = Appli.contexte.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        val niveau = batterie.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
        return devant() && liaison.activeNetwork != null && !econome && (batterie.isCharging || niveau !in 0..14)
    }

    private val vaines = java.util.concurrent.ConcurrentHashMap<String, Long>()

    /** Une lecture d'une page préparée : ce qui est encore frais ne se redemande pas. */
    suspend fun preparer(adresse: String, id: String? = null, source: SourceHumalis? = null, filtres: List<Pair<String, String>> = emptyList(), dans: String? = null): Any? {
        val cle = cle(adresse, id, source, filtres, dans) ?: return null
        val gardee = lue(cle)
        if (gardee != null && gardee.lueA >= dernierEnvoi && System.currentTimeMillis() - gardee.lueA < FRAICHE) return gardee.valeur
        // Une réponse que le serveur réserve (« no-store ») ou refuse ne se garde pas : la redemander à chaque page ne servirait à rien.
        val vaine = vaines[cle]
        if (vaine != null && vaine >= dernierEnvoi && System.currentTimeMillis() - vaine < FRAICHE) return gardee?.valeur
        if (interrompu) return gardee?.valeur
        calme()
        if (!moment()) { interrompu = true; return gardee?.valeur }
        val partie = epoque
        var prive = false
        return try {
            // Réservée (« no-store »), vide ou introuvable : rien ne se garde, et ce qui l'était d'avant s'en va.
            Serveur.appel(adresse, id = id, source = source, filtres = filtres, dans = dans, prive = { prive = it }).also { if (prive || it == null) { oublier(cle); vaines[cle] = System.currentTimeMillis() } else garder(cle, it, partie) }
        } catch (e: ErreurHumalis) {
            // Un droit retiré efface ; « trop de demandes » demande seulement d'attendre.
            if (coupure(e)) interrompu = true else { if (e.statut in listOf(401, 403, 404, 410)) oublier(cle); vaines[cle] = System.currentTimeMillis() }
            gardee?.valeur
        }
    }

    private var demarree = false

    /** Les pages de « preparer », dans l'ordre : à l'ouverture, au retour du réseau, quand une variable dont elles dépendent change, et tous les quarts d'heure. */
    fun demarrer(pages: List<suspend () -> Unit>, reperes: () -> List<Any?>) {
        if (demarree) return
        demarree = true
        val liaison = Appli.contexte.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        liaison.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) { reseau.value++ }
        })
        portee.launch {
            menage()
            val signaux = combine(snapshotFlow { reperes() }, snapshotFlow { identifiant(Session.personne?.get("id")) }, reseau) { a, b, c -> listOf(a, b, c) }
            while (true) {
                val vus = signaux.first()
                interrompu = false
                if (Session.personne != null) for (page in pages) {
                    if (interrompu) break
                    try { page() } catch (e: ErreurHumalis) { } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: RuntimeException) { /* Une page qui ne se prépare pas s'ouvrira comme d'habitude. */ }
                }
                delay(2000)
                withTimeoutOrNull(FRAICHE) { signaux.first { it != vus } }
            }
        }
    }
}
`;

/** Ce que « pages gardees » change dans Serveur.kt : l'adresse d'une lecture, une réponse privée, et l'envoi qui rend les lectures à vérifier. */
export function serveurAvecLectures(code: string): string {
  const changer = (texte: string, avant: string | RegExp, apres: string): string => {
    const neuf = texte.replace(avant, () => apres);
    if (neuf === texte) throw new Error(`Serveur.kt a changé : « ${String(avant).slice(0, 60)} » n'y est plus (lectures gardées).`);
    return neuf;
  };
  let t = changer(code, /private class Reponse\(([^\n]*)\)\n/, `${/private class Reponse\(([^\n]*)\)\n/.exec(code)![0].trimEnd()} {\n    /** « Cache-Control: no-store » : rien de cette réponse ne reste sur l'appareil. */\n    var prive = false\n}\n`);
  t = changer(t, /Reponse\(code, texte, connexion\.headerFields\["Set-Cookie"\] \?: emptyList\(\)[^\n]*\)\n/, `${/Reponse\(code, texte, connexion\.headerFields\["Set-Cookie"\] \?: emptyList\(\)[^\n]*\)\n/.exec(t)![0].trimEnd()}.also { it.prive = (connexion.getHeaderField("Cache-Control") ?: "").contains("no-store", ignoreCase = true) }\n`);
  t = changer(t, '    private fun adresseComplete(', '    internal fun adresseDeLecture(adresse: String, id: String?, source: SourceHumalis?, filtres: List<Pair<String, String>>): String = adresseComplete(adresse, id, source, filtres)\n\n    private fun adresseComplete(');
  t = changer(t, '        cleEnvoi: String? = null,\n        sansReponse: Boolean = false,\n    ): Any? {', '        cleEnvoi: String? = null,\n        sansReponse: Boolean = false,\n        prive: ((Boolean) -> Unit)? = null,\n    ): Any? {');
  t = changer(t, '            suivi?.invoke(EtatRequete())\n            if (vide) return null\n', '            prive?.invoke(r.prive)\n            suivi?.invoke(EtatRequete())\n            if (vide) return null\n');
  t = changer(t, '        retenirCsrf(r)\n        return r\n    }', '        retenirCsrf(r)\n        if (methode != "GET" && r.code in 200..299) LecturesGardees.envoiReussi()\n        if (r.code < 500) LecturesGardees.serveurRevenu()\n        return r\n    }');
  t = changer(t, 'if (suivi == null && !(horsLigne && e.sansReseau)) Messages.afficher(e.raison, "erreur")', 'if (suivi == null && !(horsLigne && e.sansReseau) && !LecturesGardees.coupureDite(e)) Messages.afficher(e.raison, "erreur")');
  // Une personne déjà connue voit ses pages tout de suite ; la réponse du serveur compte dès qu'elle arrive.
  return changer(t, 'withTimeoutOrNull(3000L) { lecture.await() }', 'withTimeoutOrNull(1L) { lecture.await() }');
}

/** Au-delà, un morceau de page préparée devient une fonction à part : Java refuse une fonction de plus de 64 Ko. */
const MORCEAU = 9000;

/**
 * Les copies des variables deviennent des champs, pour que chaque morceau de la page les voie. Leurs noms sont uniques
 * (src/ri/lectures-gardees.ts) ; une variable de boucle est recopiée dans le sien à chaque tour.
 */
function avecDesChamps(actions: Action[], champs: string[]): Action[] {
  return actions.map((a): Action => {
    switch (a.type) {
      case 'locale': {
        champs.push(a.nom);
        return { type: 'affectation', nom: a.nom, valeur: a.valeur };
      }
      case 'si': return { ...a, alors: avecDesChamps(a.alors, champs), sinon: avecDesChamps(a.sinon, champs) };
      case 'selon': return { ...a, cas: a.cas.map((c) => ({ ...c, corps: avecDesChamps(c.corps, champs) })), sinon: avecDesChamps(a.sinon, champs) };
      case 'repetition': {
        champs.push(a.variable);
        const tour = `${a.variable}_tour`;
        return { ...a, variable: tour, corps: [{ type: 'affectation', nom: a.variable, valeur: { type: 'variable', nom: tour } }, ...avecDesChamps(a.corps, champs)] };
      }
      default: return a;
    }
  });
}

/** Preparations.kt : les pages de « preparer », et les variables partagées dont leurs adresses dépendent. */
export function preparationsKotlin(application: Application, paquet: string, partages: ReadonlyMap<string, string>, ecrire: (actions: Action[], page: string, champs: ReadonlyMap<string, string>) => string): string {
  const e = new EcrivainKotlin();
  const pages = application.preparations ?? [];
  e.ligne('// Produit par Humalis : les pages préparées d’avance, sans écran (« preparer »).');
  e.ligne(`package ${paquet}`);
  e.ligne();
  e.bloc('object Preparations {', () => {
    // Les textes, nombres et oui ou non partagés que les pages lisent au départ (l'espace choisi, un filtre) : changés, elles se préparent de nouveau.
    const reperes = new Set(pages.flatMap((p) => p.actions.flatMap((a) => (a.type === 'locale' && a.valeur.type === 'variable' && ['texte', 'nombre', 'booleen'].includes(a.typeValeur.genre) ? [a.valeur.nom] : []))).filter((nom) => partages.has(nom)));
    e.ligne(`fun reperes(): List<Any?> = listOf(${[...reperes].map((nom) => partages.get(nom)).join(', ')})`);
    e.ligne(`val pages: List<suspend () -> Unit> = listOf(${pages.map((_, i) => `{ PagePreparee${i + 1}().preparer() }`).join(', ')})`);
  });
  pages.forEach((p, i) => {
    const noms: string[] = [];
    const actions = avecDesChamps(p.actions, noms);
    const champs = new Map(noms.map((nom) => [nom, nomKotlin(nom)]));
    const morceaux: string[] = [];
    /** Le code de ces actions, en appels de fonctions quand il est trop long. */
    const decouper = (corps: Action[]): string => {
      const entier = ecrire(corps, p.page, champs);
      if (entier.length <= MORCEAU) return entier;
      const lignes: string[] = [];
      let suite: Action[] = [];
      const poser = (): void => {
        if (!suite.length) return;
        lignes.push(`partie${morceaux.push(ecrire(suite, p.page, champs))}()\n`);
        suite = [];
      };
      for (const a of corps) {
        const seule = ecrire([a], p.page, champs).length;
        if (seule > MORCEAU && (a.type === 'si' || a.type === 'selon' || a.type === 'repetition')) {
          poser();
          // Ses branches d'abord, chacune dans sa fonction ; la condition ou la boucle ne garde que des appels.
          lignes.push(ecrire([avecDesAppels(a, (c) => `partie${morceaux.push(decouper(c))}`)], p.page, champs));
        } else {
          if (suite.length && ecrire([...suite, a], p.page, champs).length > MORCEAU) poser();
          suite.push(a);
        }
      }
      if (lignes.length) poser();
      return lignes.length ? lignes.join('') : ecrire(suite, p.page, champs);
    };
    const code = decouper(actions);
    e.ligne();
    e.ligne(`/** « ${enCommentaire(p.page)} » */`);
    e.bloc(`private class PagePreparee${i + 1} {`, () => {
      for (const champ of champs.values()) e.ligne(`private var ${champ}: Any? = null`);
      const fonction = (entete: string, texte: string): void => { e.bloc(`${entete} {`, () => { for (const l of texte.trimEnd().split('\n')) if (l) e.ligne(l); }); };
      fonction('suspend fun preparer()', code);
      morceaux.forEach((texte, n) => fonction(`private suspend fun partie${n + 1}()`, texte));
    });
  });
  return e.texte();
}

/** La même condition, ou la même boucle, dont chaque branche n'est plus qu'un appel. */
function avecDesAppels(a: Extract<Action, { type: 'si' | 'selon' | 'repetition' }>, appeler: (corps: Action[]) => string): Action {
  const appel = (corps: Action[]): Action[] => (corps.length ? [{ type: 'appelDePreparation', nom: appeler(corps) }] : []);
  switch (a.type) {
    case 'si': return { ...a, alors: appel(a.alors), sinon: appel(a.sinon) };
    case 'selon': return { ...a, cas: a.cas.map((c) => ({ ...c, corps: appel(c.corps) })), sinon: appel(a.sinon) };
    // Le tour se recopie dans son champ avant l'appel.
    case 'repetition': return { ...a, corps: [a.corps[0]!, ...appel(a.corps.slice(1))] };
  }
}
