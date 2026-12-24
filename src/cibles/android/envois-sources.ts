/**
 * « … hors ligne » vers une source, sur Android : la file, chiffrée et rangée par compte, et ce que chaque envoi a changé à
 * l'écran (src/ri/envois-gardes.ts). Les retouches suivent src/cibles/commun/retouches-js.ts.
 */
import type { Application, FormeGardee } from '../../ri/types.js';
import { JOURS_ENVOIS_GARDES } from '../envois-gardes.js';
import { MORCEAU_INTERDIT, motifDAdresse } from '../commun/adresses.js';

const chaine = (t: string): string => JSON.stringify(t).replaceAll('$', '\\$');
export const formeKotlin = (f: FormeGardee): string => (Array.isArray(f) ? `FormeHumalis(${chaine(f[0])}, true)` : `FormeHumalis(${chaine(f)})`);

export const envoisSourcesKotlin = (application: Application, nomKotlin: (nom: string) => string): string => `// Produit par Humalis : les envois « hors ligne » vers une source, gardés avec ce qu'ils ont changé à l'écran.
package PAQUET

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.util.Base64
import java.io.File
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** La forme d'une réponse : une fiche d'une donnée, ou la liste de ces fiches. */
data class FormeHumalis(val sorte: String, val liste: Boolean = false)

/** Les champs de chaque donnée qui contiennent d'autres fiches. */
private val CHAMPS_GARDES: Map<String, Map<String, FormeHumalis>> = mapOf(${Object.entries(application.envoisGardes!.formes).filter(([, c]) => Object.keys(c).length).map(([nom, c]) => `\n    ${chaine(nom)} to mapOf(${Object.entries(c).map(([n, f]) => `${chaine(n)} to ${formeKotlin(f)}`).join(', ')}),`).join('')}
)
/** Les seules adresses qui partent de la file, « * » étant un morceau : une file retouchée ne peut rien envoyer d'autre. */
private class AdressePermise(val source: SourceHumalis, val methode: String, motif: String) { val motif = Regex(motif) }
private val INTERDIT = Regex(${chaine(MORCEAU_INTERDIT)})
private val PERMIS: List<AdressePermise> by lazy { listOf(${application.envoisGardes!.permis.map((p) => `\n    AdressePermise(Sources.${nomKotlin(p.source)}, ${chaine(p.methode)}, ${chaine(motifDAdresse(p.adresse))}),`).join('')}
) }
${ENVOIS_SOURCES}`;

const ENVOIS_SOURCES = String.raw`
/** Une lecture : la forme de sa réponse, et les variables qu'elle remplit. */
class PoseHumalis(val forme: FormeHumalis, vararg val variables: Pair<String, List<String>>)

/** La réponse qui a rempli une variable, et le chemin dedans. */
class LectureDeVariable(val cle: String, val chemin: List<String>)

/** Une variable que l'événement a changée : sa forme, son nom dans l'application, avant et après. */
class ChangementHumalis(val forme: FormeHumalis, val repere: String, val avant: Any?, val apres: Any?)

/**
 * Ce qu'un envoi a changé à l'écran. « t », « id », « c » : une fiche connue ; « r » : retirée ; « k », « n », « c » : une fiche sans
 * identifiant dans la réponse « k » ; « a », « fin » : une fiche ajoutée ; « e » : une liste de fiches sans identifiant, entière.
 */
object RetouchesHumalis {
    private fun identifiantDe(v: Any?): String? = (v as? Map<*, *>)?.get("id")?.let { identifiant(it) }?.ifEmpty { null }

    /** Aucune de ces fiches n'a d'identifiant : rien ne dit laquelle a changé, la liste se garde entière. */
    private fun sansIdentifiants(v: Any?) = v is List<*> && v.isNotEmpty() && v.all { identifiantDe(it) == null }

    fun differences(forme: FormeHumalis, avant: Any?, apres: Any?, lecture: LectureDeVariable?): List<Map<String, Any?>> {
        val trouvees = ArrayList<Map<String, Any?>>()
        fun comparer(f: FormeHumalis, a: Any?, b: Any?, chemin: List<String>?) {
            if (f.liste) {
                if (a !is List<*> || b !is List<*>) return
                if (sansIdentifiants(a)) { if (chemin != null && lecture != null && a != b) trouvees.add(fiche("k" to lecture.cle, "n" to chemin, "e" to b)); return }
                val anciennes = LinkedHashMap<String, Any?>()
                for (x in a) identifiantDe(x)?.let { anciennes[it] = x }
                val presentes = b.mapNotNull { identifiantDe(it) }.toSet()
                var vue = false
                for (x in b) {
                    val id = identifiantDe(x)
                    if (id != null && id in anciennes) { vue = true; comparer(FormeHumalis(f.sorte), anciennes[id], x, null) }
                    else if (chemin != null && lecture != null && x is Map<*, *> && x !in a) trouvees.add(fiche("k" to lecture.cle, "n" to chemin, "a" to x, "fin" to (vue || a.isEmpty())))
                }
                for (id in anciennes.keys) if (id !in presentes) trouvees.add(fiche("t" to f.sorte, "id" to id, "r" to true))
                return
            }
            if (a !is Map<*, *> || b !is Map<*, *>) return
            val champs = LinkedHashMap<String, Any?>()
            for ((cle, valeur) in b) {
                val nom = cle.toString()
                val dedans = CHAMPS_GARDES[f.sorte]?.get(nom)
                if (dedans != null && a[nom] != null && valeur != null && !sansIdentifiants(a[nom])) comparer(dedans, a[nom], valeur, chemin?.plus(nom))
                else if (a[nom] != valeur) champs[nom] = valeur
            }
            if (champs.isEmpty()) return
            val id = identifiantDe(b)
            if (id != null) trouvees.add(fiche("t" to f.sorte, "id" to id, "c" to champs))
            else if (chemin != null && lecture != null) trouvees.add(fiche("k" to lecture.cle, "n" to chemin, "c" to champs))
        }
        comparer(forme, avant, apres, lecture?.chemin)
        return trouvees
    }

    private fun meler(v: Map<*, *>, c: Any?): LinkedHashMap<String, Any?> {
        val neuve = LinkedHashMap<String, Any?>()
        for ((nom, x) in v) neuve[nom.toString()] = x
        (c as? Map<*, *>)?.forEach { (nom, x) -> neuve[nom.toString()] = x }
        return neuve
    }

    /** La réponse « cle » avec les retouches, dans l'ordre. Elle-même ne change pas. */
    fun poser(forme: FormeHumalis, valeur: Any?, cle: String, retouches: List<Map<String, Any?>>): Any? {
        fun passer(f: FormeHumalis, v: Any?, r: Map<String, Any?>): Any? {
            if (f.liste) return if (v !is List<*>) v else v.filterNot { r["r"] == true && f.sorte == r["t"] && identifiantDe(it) == r["id"] }.map { passer(FormeHumalis(f.sorte), it, r) }
            if (v !is Map<*, *>) return v
            val neuve = meler(v, if (f.sorte == r["t"] && identifiantDe(v) == r["id"]) r["c"] else null)
            CHAMPS_GARDES[f.sorte]?.forEach { (nom, dedans) -> neuve[nom]?.let { neuve[nom] = passer(dedans, it, r) } }
            return neuve
        }
        fun auBout(v: Any?, chemin: List<*>, r: Map<String, Any?>): Any? {
            if (chemin.isNotEmpty()) {
                val nom = chemin[0].toString()
                if (v !is Map<*, *> || v[nom] == null) return v
                return meler(v, null).also { it[nom] = auBout(v[nom], chemin.drop(1), r) }
            }
            if (r["c"] != null) return if (v is Map<*, *>) meler(v, r["c"]) else v
            if (r["e"] != null) return if (v is List<*>) r["e"] else v
            val a = r["a"] ?: return v
            if (v !is List<*> || v.any { it == a || (identifiantDe(a) != null && identifiantDe(it) == identifiantDe(a)) }) return v
            return if (r["fin"] == true) v + a else listOf(a) + v
        }
        var lue = valeur
        for (r in retouches) lue = if (r["k"] == null) passer(forme, lue, r) else if (r["k"] == cle) auBout(lue, liste(r["n"]), r) else lue
        return lue
    }
}

/** Ce qui est arrivé à un envoi : parti, coupé, à refaire (le serveur a répondu qu'il ne pouvait pas), ou refusé. */
class IssueEnvoi(val quoi: String, val raison: String = "", val compte: Boolean = false, val erreur: ErreurHumalis? = null)

object EnvoisDesSources {
    private const val CLE = "humalis.envois-sources"
    private const val DUREE = ${JOURS_ENVOIS_GARDES}L * 24 * 3_600_000
    private const val ESSAIS = 8
    private val ATTENDRA: String get() = "Pas de réseau : ce sera envoyé dès que la connexion revient."
    /** Le serveur ne répond déjà plus, d'après les lectures des pages (LecturesGardees). */
    var muet: () -> Boolean = { false }
    private val ATTENTES = longArrayOf(5_000, 15_000, 30_000, 60_000, 300_000)
    private val portee = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    private val lectures = HashMap<String, LectureDeVariable>()
    /** Ce que l'appareil garde par compte : « file », ce qui attend ; « parties », les retouches envoyées, pour les réponses lues avant elles. */
    private val connus = HashMap<String, Map<String, Any?>>()
    private var depart: CompletableDeferred<Unit>? = null
    private var relance: Job? = null
    private var echecs = 0
    private var branche = false
    /** Une relecture après un refus : elle écrit même dans une variable qu'un événement a redemandée depuis. */
    var relecture = false
        private set
    private val pages = ArrayList<java.lang.ref.WeakReference<LecturesSuivies>>()

    private val compte get() = Session.compteGarde ?: ""

    // ─── Un fichier par compte, chiffré et scellé avec son nom : ni lisible, ni retouchable, ni donné à un autre compte ───

    private fun fichier(compte: String): File {
        val nom = MessageDigest.getInstance("SHA-256").digest(compte.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
        return File(File(Appli.contexte.noBackupFilesDir, "humalis-envois"), nom)
    }
    private fun cleDuFichier(creer: Boolean): SecretKeySpec? {
        Coffre.lire(CLE)?.let { return SecretKeySpec(Base64.decode(it, Base64.NO_WRAP), "AES") }
        if (!creer) return null
        val neuve = ByteArray(32).also { SecureRandom().nextBytes(it) }
        Coffre.ecrire(CLE, Base64.encodeToString(neuve, Base64.NO_WRAP))
        return SecretKeySpec(neuve, "AES")
    }
    private fun registre(compte: String): Map<String, Any?> = connus.getOrPut(compte) {
        val lu = lireRegistre(compte)
        // Écrit pendant que l'heure de l'appareil avançait : l'envoi date d'aujourd'hui, et n'attend pas plus que la plus longue pause.
        val maintenant = System.currentTimeMillis().toDouble()
        @Suppress("UNCHECKED_CAST")
        val file = liste(lu["file"]).filterIsInstance<Map<String, Any?>>().map {
            it + mapOf("cree" to minOf(nombre(it["cree"]), maintenant)) + if (nombre(it["pasAvant"]) > maintenant + ATTENTES.last()) mapOf("pasAvant" to 0.0) else emptyMap()
        }
        fiche("file" to file, "parties" to liste(lu["parties"]).filter { nombre(champ(it, "quand")) <= maintenant })
    }
    private fun lireRegistre(compte: String): Map<String, Any?> =
        try {
            val f = fichier(compte)
            val octets = f.readBytes()
            val chiffre = Cipher.getInstance("AES/GCM/NoPadding")
            chiffre.init(Cipher.DECRYPT_MODE, cleDuFichier(false)!!, GCMParameterSpec(128, octets, 0, 12))
            chiffre.updateAAD(f.name.toByteArray(Charsets.UTF_8))
            @Suppress("UNCHECKED_CAST")
            (lireJson(String(chiffre.doFinal(octets, 12, octets.size - 12), Charsets.UTF_8)) as? Map<String, Any?>) ?: emptyMap()
        } catch (e: Exception) { emptyMap() }
    /** Les comptes supprimés d'ici : un envoi encore en route ne fait rien revenir sur l'appareil. */
    private val supprimes = HashSet<String>()
    private fun ranger(compte: String, file: List<Map<String, Any?>>, parties: List<Any?>): Boolean {
        if (compte in supprimes) return false
        val registre = fiche("file" to file, "parties" to parties)
        connus[compte] = registre
        return try {
            val f = fichier(compte)
            if (file.isEmpty() && parties.isEmpty()) { f.delete(); return true }
            f.parentFile!!.mkdirs()
            val chiffre = Cipher.getInstance("AES/GCM/NoPadding")
            chiffre.init(Cipher.ENCRYPT_MODE, cleDuFichier(true)!!)
            chiffre.updateAAD(f.name.toByteArray(Charsets.UTF_8))
            val neuf = File(f.parentFile, f.name + ".neuf")
            neuf.writeBytes(chiffre.iv + chiffre.doFinal(versJson(registre).toByteArray(Charsets.UTF_8)))
            neuf.renameTo(f).also { if (!it) neuf.delete() }
        } catch (e: Exception) { false }
    }
    @Suppress("UNCHECKED_CAST")
    private fun file(compte: String): List<Map<String, Any?>> = liste(registre(compte)["file"]).filterIsInstance<Map<String, Any?>>()
    private fun parties(compte: String): List<Any?> = liste(registre(compte)["parties"])

    /** Au lancement : le retour du réseau et une personne reconnue vident la file. */
    fun demarrer() {
        if (!branche) {
            branche = true
            val avant = Session.quandCompteConnu
            Session.quandCompteConnu = { avant?.invoke(); portee.launch { reessayer() } }
            // Le contenu d'un compte ne reste pas en mémoire après lui.
            Session.quandSessionFermee.add { lectures.clear(); connus.clear() }
            // Le compte n'existe plus : ce qui attendait en son nom ne partira jamais.
            Session.quandCompteSupprime.add { compte -> ranger(compte, emptyList(), emptyList()); supprimes.add(compte) }
            val reseau = Appli.contexte.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            reseau.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) { portee.launch { reessayer() } }
            })
        }
        portee.launch { reessayer() }
    }
    suspend fun reessayer() { echecs = 0; vider() }

    private fun permis(e: Map<String, Any?>): SourceHumalis? {
        val adresse = texte(e["adresse"])
        if (INTERDIT.containsMatchIn(adresse.substringBefore('?'))) return null
        return PERMIS.firstOrNull { p -> p.source.nom == e["source"] && p.methode == e["methode"] && p.motif.matches(adresse) }?.source
    }

    private fun plusTard() {
        if (relance?.isActive == true) return
        relance = portee.launch { delay(ATTENTES[minOf(echecs, ATTENTES.size - 1)]); relance = null; vider() }
    }

    private class Vidage(val issues: Map<String, IssueEnvoi>, val coupe: Boolean)
    private var dernier = Vidage(emptyMap(), false)

    /** Dans l'ordre, pour la personne connectée. « neuf » : l'envoi que son événement attend ; un refus lui revient au lieu d'un message. */
    private suspend fun vider(neuf: String? = null): Vidage {
        depart?.let { it.await(); return dernier }
        val fini = CompletableDeferred<Unit>()
        depart = fini
        try { dernier = withContext(NonCancellable) { viderMaintenant(neuf) } } finally { depart = null; fini.complete(Unit) }
        return dernier
    }
    private suspend fun viderMaintenant(neuf: String?): Vidage {
        val ici = compte
        val issues = HashMap<String, IssueEnvoi>()
        while (compte == ici) {
            val total = file(ici)
            val frais = total.filter { System.currentTimeMillis() - nombre(it["cree"]).toLong() < DUREE }
            if (frais.size < total.size) Messages.afficher("Des envois trop anciens ont été effacés.", "avertissement", persistant = true)
            val bons = frais.filter { permis(it) != null }
            if (bons.size < total.size) ranger(ici, bons, parties(ici))
            val e = bons.firstOrNull() ?: break
            val source = permis(e)!!
            // Le serveur a répondu qu'il ne pouvait pas : on lui laisse le temps, et les lectures continuent.
            val pause = nombre(e["pasAvant"]) - System.currentTimeMillis()
            if (pause > 0 && pause <= ATTENTES.last()) { plusTard(); break }
            // Une source à session n'envoie rien sans la personne qui a fait le geste.
            if (source.session && ici.isEmpty()) break
            val numero = texte(e["numero"])
            val issue = Serveur.tenterEnvoi(e, source)
            issues[numero] = issue
            if (issue.quoi == "coupure") { echecs++; plusTard(); return Vidage(issues, true) }
            val restants = file(ici)
            if (restants.none { it["numero"] == numero }) continue
            if (issue.quoi == "attend") {
                val essais = nombre(e["essais"]).toInt() + if (issue.compte) 1 else 0
                if (numero != neuf && essais < ESSAIS) {
                    ranger(ici, restants.map { if (it["numero"] == numero) it + mapOf("essais" to essais.toDouble(), "pasAvant" to (System.currentTimeMillis() + ATTENTES[minOf(essais, ATTENTES.size - 1)]).toDouble()) else it }, parties(ici))
                    echecs++
                    plusTard()
                    return Vidage(issues, false)
                }
            }
            echecs = 0
            val gardees = if (issue.quoi != "parti") parties(ici) else (parties(ici).filter { System.currentTimeMillis() - nombre(champ(it, "quand")).toLong() < DUREE } + fiche("source" to source.nom, "quand" to System.currentTimeMillis().toDouble(), "retouches" to e["retouches"])).takeLast(100)
            ranger(ici, restants.filter { it["numero"] != numero }, gardees)
            if (issue.quoi != "parti") {
                if (numero != neuf) Messages.afficher("Un envoi gardé a été refusé : " + issue.raison, "erreur")
                relireLesPages()
            }
        }
        return Vidage(issues, false)
    }

    /** « … hors ligne » : l'envoi est d'abord gardé, puis tenté. Il lève sa raison si le serveur le refuse. */
    suspend fun envoyer(source: SourceHumalis, methode: String, adresse: String, envoi: Map<String, Any?>? = null, id: String? = null, ecran: List<ChangementHumalis> = emptyList()) {
        try {
            val sure = adresseSure(adresse, id).trimStart('/')
            val ici = compte
            if (source.session && ici.isEmpty()) throw ErreurHumalis("Connectez-vous pour continuer.")
            val retouches = ecran.flatMap { RetouchesHumalis.differences(it.forme, it.avant, it.apres, lectures[it.repere]) }
            val numero = UUID.randomUUID().toString()
            val attendaient = file(ici)
            val neuf = fiche("numero" to numero, "source" to source.nom, "methode" to methode, "adresse" to sure, "corps" to envoi, "retouches" to retouches, "cree" to System.currentTimeMillis().toDouble())
            if (!ranger(ici, attendaient + neuf, parties(ici))) {
                connus.remove(ici)
                throw ErreurHumalis("Cet envoi n'a pas pu être gardé sur cet appareil.")
            }
            // D'autres attendent déjà, ou le serveur se tait depuis un moment : la suite de l'événement n'attend pas.
            if (attendaient.isNotEmpty() || muet()) {
                if (attendaient.isEmpty()) Messages.afficher(ATTENDRA, "info")
                portee.launch { vider() }
                return
            }
            while (true) (depart ?: break).await()
            val issue = vider(numero).issues[numero]
            if (issue == null || issue.quoi == "parti") return
            if (issue.quoi == "refus") throw issue.erreur ?: ErreurHumalis(issue.raison)
            if (issue.quoi == "attend" && file(ici).none { it["numero"] == numero }) throw ErreurHumalis(issue.raison)
            Messages.afficher(ATTENDRA, "info")
        } catch (e: ErreurHumalis) {
            relireLesPages()
            throw e
        }
    }
    suspend fun envoyerReussi(source: SourceHumalis, methode: String, adresse: String, envoi: Map<String, Any?>? = null, id: String? = null, ecran: List<ChangementHumalis> = emptyList()): Boolean = try {
        envoyer(source, methode, adresse, envoi, id, ecran)
        true
    } catch (e: ErreurHumalis) {
        Messages.afficher(if (e.raison == PAS_DE_REPONSE) "Le serveur n'a pas répondu. Réessayez dans un instant." else e.raison, "erreur")
        false
    }

    /** Avant une lecture d'une source : ce qui attend part d'abord, sinon l'ancienne valeur reviendrait un instant à l'écran. */
    suspend fun avantDeLire(source: SourceHumalis?) {
        if (source == null || file(compte).none { it["source"] == source.nom }) return
        if (vider().coupe) throw ErreurHumalis(PAS_DE_REPONSE, sansReseau = true)
    }

    /** La réponse telle que l'écran doit la montrer. « lueA » : quand elle a été demandée ; ce qui est parti après, elle ne le connaît pas. */
    fun retoucher(valeur: Any?, pose: PoseHumalis?, cle: String, source: SourceHumalis?, lueA: Long): Any? {
        if (pose == null || source == null || valeur == null) return valeur
        for ((repere, chemin) in pose.variables) lectures[repere] = LectureDeVariable(cle, chemin)
        val ici = compte
        val partis = parties(ici).filter { champ(it, "source") == source.nom && nombre(champ(it, "quand")) >= lueA && nombre(champ(it, "quand")) <= System.currentTimeMillis() }.flatMap { liste(champ(it, "retouches")) }
        val attendent = file(ici).filter { it["source"] == source.nom }.flatMap { liste(it["retouches"]) }
        @Suppress("UNCHECKED_CAST")
        val retouches = (partis + attendent).filterIsInstance<Map<String, Any?>>()
        return if (retouches.isEmpty()) valeur else RetouchesHumalis.poser(pose.forme, valeur, cle, retouches)
    }

    /** Une page ouverte sait relire ce qu'elle montre. */
    fun suivre(page: LecturesSuivies) {
        pages.removeAll { it.get().let { p -> p == null || p === page } }
        pages.add(java.lang.ref.WeakReference(page))
    }
    /** Un refus : l'écran montrait ce que le serveur n'a pas voulu. */
    private fun relireLesPages() {
        portee.launch { for (page in pages.toList()) page.get()?.let { relecture = true; try { it.relireApresRefus() } finally { relecture = false } } }
    }
}

/** Les lectures d'une page, à refaire quand un envoi « hors ligne » est refusé. */
interface LecturesSuivies { suspend fun relireApresRefus() }
`;

const changer = (texte: string, avant: string | RegExp, apres: string, ou: string): string => {
  const neuf = typeof avant === 'string' ? texte.replaceAll(avant, () => apres) : texte.replace(avant, () => apres);
  if (neuf === texte) throw new Error(`${ou} a changé : « ${String(avant).trim().slice(0, 70)} » n'y est plus (envois gardés).`);
  return neuf;
};

/** Serveur.kt : l'envoi gardé, classé sans rien demander à la personne ; une lecture passe après ce qui attend, et porte ses retouches. */
export function serveurKotlinAvecEnvois(code: string): string {
  const c = (t: string, a: string | RegExp, b: string) => changer(t, a, b, 'Serveur.kt');
  let t = c(code, '        cleEnvoi: String? = null,\n        sansReponse: Boolean = false,\n', '        cleEnvoi: String? = null,\n        sansReponse: Boolean = false,\n        pose: PoseHumalis? = null,\n');
  t = c(t, "            // Une valeur hors de ses limites n'est pas envoyée", "            if (verbe == \"GET\") EnvoisDesSources.avantDeLire(source)\n            val demandeeA = System.currentTimeMillis()\n            // Une valeur hors de ses limites n'est pas envoyée");
  t = c(t, 'return if (source == null) recue else source.noms.recus(recue)', 'return if (source == null) recue else EnvoisDesSources.retoucher(source.noms.recus(recue), pose, adresseComplete(adresse, id, source, filtres) + (dans ?: ""), source, demandeeA)');
  // Avec « et rend un son », la même lecture porte un paramètre de plus.
  const lire = /        horsLigne: Boolean = false,\n    \): Any\? = try \{\n        appel\((adresse, methode, envoi, id, source, filtres, dans, (?:rend, )?suivi)\)/.exec(t);
  t = c(t, lire?.[0] ?? 'la lecture', `        horsLigne: Boolean = false,\n        pose: PoseHumalis? = null,\n    ): Any? = try {\n        appel(${lire?.[1]}, pose = pose)`);
  t = c(t, '        if (cleEnvoi != null) entetes["X-Humalis-Envoi"] = cleEnvoi\n', '        if (cleEnvoi != null) entetes[if (source == null) "X-Humalis-Envoi" else "Idempotency-Key"] = cleEnvoi\n');
  return c(t, '    /** Une coupure ne prouve pas que la session est ouverte. */\n', String.raw`    /** Un envoi de la file : parti, refusé, ou à refaire. */
    suspend fun tenterEnvoi(e: Map<String, Any?>, source: SourceHumalis): IssueEnvoi {
        try {
            @Suppress("UNCHECKED_CAST")
            val corps = (e["corps"] as? Map<String, Any?>)?.let { versJson(source.noms.envoyes(it)) }
            val r = envoyerRequete(adresseComplete(texte(e["adresse"]), null, source, emptyList()), texte(e["methode"]), corps, source, texte(e["numero"]))
            if (r.code in 200..299) return IssueEnvoi(if (estUnePage(r.corps)) "coupure" else "parti")
            val dit = texte(suivre(lireJson(r.corps), source.erreurDans))
            // Le relais répond à la place du serveur : il n'est pas là. Un 503 avec une phrase vient bien de lui.
            if (r.code == 502 || r.code == 504 || r.code in 520..530 || (r.code == 503 && dit.isEmpty())) return IssueEnvoi("coupure")
            val erreur = refusDe(r, source)
            return when {
                r.code == 401 || r.code == 429 || r.code == 503 -> IssueEnvoi("attend", erreur.raison)
                r.code == 409 || r.code >= 500 -> IssueEnvoi("attend", erreur.raison, compte = true)
                else -> IssueEnvoi("refus", erreur.raison, erreur = erreur)
            }
        } catch (x: ErreurHumalis) {
            // La session est ouverte, et l'API refuse autre chose : c'est son dernier mot.
            return if (x.sansReseau || (x.statut == null && x.raison == PAS_DE_REPONSE)) IssueEnvoi("coupure") else IssueEnvoi("refus", x.raison, erreur = x)
        }
    }

    /** Une coupure ne prouve pas que la session est ouverte. */
`);
}

/** LecturesGardees.kt : la réponse gardée reste celle du serveur ; elle se montre avec les retouches, et l'envoi passe avant elle. */
export function lecturesKotlinAvecEnvois(code: string): string {
  const c = (t: string, a: string | RegExp, b: string) => changer(t, a, b, 'LecturesGardees.kt');
  let t = c(code, '    private fun garder(cle: String, valeur: Any?, partie: Int) {\n', `    /** La même, telle que l'écran doit la montrer. */
    private suspend fun lue(cle: String, pose: PoseHumalis?, source: SourceHumalis?): LectureGardee? =
        lue(cle)?.let { LectureGardee(EnvoisDesSources.retoucher(it.valeur, pose, cle, source, it.lueA), it.lueA) }

    private fun garder(cle: String, valeur: Any?, partie: Int, demandeeA: Long) {
`);
  t = c(t, '    init { Session.quandSessionFermee.add { toutOublier() } }', '    init {\n        Session.quandSessionFermee.add { toutOublier() }\n        EnvoisDesSources.muet = { attendu }\n    }');
  t = c(t, '        val maintenant = System.currentTimeMillis()\n        memoire[cle] = LectureGardee(valeur, maintenant)', '        val maintenant = demandeeA\n        memoire[cle] = LectureGardee(valeur, maintenant)');
  t = c(t, 'dans: String?, suivi: ((EtatRequete) -> Unit)?): Any? {\n        val partie = epoque\n', 'dans: String?, pose: PoseHumalis? = null, suivi: ((EtatRequete) -> Unit)?): Any? {\n        val partie = epoque\n        var demandeeA: Long\n');
  t = c(t, '            val lue = Serveur.appel(adresse, id = id,', '            EnvoisDesSources.avantDeLire(source)\n            demandeeA = System.currentTimeMillis()\n            val lue = Serveur.appel(adresse, id = id,');
  t = c(t, 'garder(cle, lue, partie) }\n            return lue\n', 'garder(cle, lue, partie, demandeeA) }\n            return EnvoisDesSources.retoucher(lue, pose, cle ?: "", source, demandeeA)\n');
  t = c(t, 'demander(cle, adresse, id, source, filtres, dans, null)', 'demander(cle, adresse, id, source, filtres, dans, suivi = null)');
  t = c(t, 'dans: String? = null, suivi: ((EtatRequete) -> Unit)? = null', 'dans: String? = null, pose: PoseHumalis? = null, suivi: ((EtatRequete) -> Unit)? = null');
  t = c(t, 'demander(cle, adresse, id, source, filtres, dans, suivi) }', 'demander(cle, adresse, id, source, filtres, dans, pose, suivi) }');
  t = c(t, 'if (cle != null && coupure(e)) lue(cle) else null', 'if (cle != null && coupure(e)) lue(cle, pose, source) else null');
  t = c(t, 'try { appel(adresse, id, source, filtres, dans, suivi) }', 'try { appel(adresse, id, source, filtres, dans, pose, suivi) }');
  t = c(t, 'cle?.let { lue(it) }', 'cle?.let { lue(it, pose, source) }');
  t = c(t, 'if (essai) appel(adresse, id, source, filtres, dans, suivi) else LecturesGardees.lire(adresse, id, source, filtres, dans, suivi, horsLigne)', 'if (essai) appel(adresse, id, source, filtres, dans, pose, suivi) else LecturesGardees.lire(adresse, id, source, filtres, dans, pose, suivi, horsLigne)');
  t = c(t, 'redemander(cle, adresse, id, source, filtres, dans)', 'redemander(pose, cle, adresse, id, source, filtres, dans)');
  t = c(t, 'private suspend fun redemander(cle: String,', 'private suspend fun redemander(pose: PoseHumalis?, cle: String,');
  t = c(t, 'val lue = demander(cle, adresse, id, source, filtres, dans) {', 'val lue = demander(cle, adresse, id, source, filtres, dans, pose) {');
  t = c(t, '        calme()\n        if (!moment())', '        calme()\n        // Ce qui attend part d\'abord.\n        try { EnvoisDesSources.avantDeLire(source) } catch (e: ErreurHumalis) { interrompu = true; return gardee?.valeur }\n        val demandeeA = System.currentTimeMillis()\n        if (!moment())');
  t = c(t, 'else garder(cle, it, partie) }', 'else garder(cle, it, partie, demandeeA) }');
  // Après un refus, les lectures du chargement se refont.
  t = c(t, 'class Chargement(private val portee: CoroutineScope) {', 'class Chargement(private val portee: CoroutineScope) : LecturesSuivies {');
  t = c(t, '            neuves.clear()\n            perdues.clear()\n        }\n', `            neuves.clear()
            perdues.clear()
            faites.clear()
            EnvoisDesSources.suivre(this)
        }

        /** Chaque lecture de ce chargement, à refaire quand un envoi « hors ligne » est refusé : ce qui était montré n'est pas la vérité. */
        private val faites = ArrayList<suspend () -> Unit>()
        override suspend fun relireApresRefus() {
            for (une in faites.toList()) une()
            refaireLeChargement()
        }
`);
  return c(t, '            val cle = cle(adresse, id, source, filtres, dans)\n            val gardee = cle?.let', `            val cle = cle(adresse, id, source, filtres, dans)
            if (cle != null && !rejeu) faites.add {
                val partie = numero
                val retour = redemander(pose, cle, adresse, id, source, filtres, dans)
                if (partie == numero && retour.valeur != null) {
                    neuves.add(cle)
                    if (genre == "rejouer") change = true else poser(retour.valeur)
                }
            }
            val gardee = cle?.let`);
}
