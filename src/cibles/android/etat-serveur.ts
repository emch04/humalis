/**
 * « pages gardees sur l'appareil », sur Android : quand le serveur n'est plus atteint, l'application passe seule hors ligne, et relit
 * seule la page ouverte à son retour. La règle est celle de src/cibles/commun/etat-serveur-js.ts.
 */
import { parleHorsLigne, type PhrasesHorsLigne } from '../../ri/hors-ligne.js';

const ETAT_SERVEUR_KT = String.raw`// Produit par Humalis : le serveur est-il joignable ?
package PAQUET

import android.app.Activity
import android.app.ActivityManager
import android.app.Application
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.os.Bundle
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Quand l'application est hors ligne, et quand la question se repose. Les heures sont en millisecondes. */
class RegleHorsLigne {
    private companion object {
        const val GROUPE = 800L
        const val FENETRE = 30_000L
        const val SUITE = 3
        const val TENUE = 5000L
        val POSES = listOf(1000L, 3000L)
        val RELANCES = listOf(5000L, 15_000L, 30_000L)
    }
    var horsLigne = false
        private set
    /** Ce que l'écran en dit : il tient au moins cinq secondes. */
    var affiche = false
        private set
    /** L'heure de la prochaine question ; rien quand tout va bien, ou pendant une question. */
    var prochaine: Long? = null
        private set
    var echecs = emptyList<Long>()
        private set
    var enQuestion = false
        private set
    private var posees = 0
    private var change: Long? = null

    fun poser() { enQuestion = true; prochaine = null }
    /** Un appel, ou la question, est resté sans réponse du serveur. */
    fun echec(t: Long, question: Boolean = false) {
        if (question) enQuestion = false
        if (horsLigne) {
            if (question) prochaine = t + RELANCES[minOf(posees++, RELANCES.size - 1)]
        } else {
            val dernier = echecs.lastOrNull()
            echecs = echecs.filter { t - it <= FENETRE }
            if (dernier == null || t - dernier >= GROUPE) echecs = echecs + t
            if (echecs.size >= SUITE) couper(t)
            else if (question || (prochaine == null && !enQuestion)) prochaine = t + POSES[minOf(posees++, POSES.size - 1)]
        }
        montrer(t)
    }
    private fun couper(t: Long) {
        horsLigne = true
        echecs = emptyList()
        posees = 1
        if (!enQuestion) prochaine = t + RELANCES[0]
    }
    /** Le serveur a répondu, même par un refus. Vrai si quelque chose avait manqué. */
    fun reussite(t: Long): Boolean {
        val revenu = horsLigne || echecs.isNotEmpty()
        horsLigne = false
        echecs = emptyList()
        posees = 0
        prochaine = null
        enQuestion = false
        montrer(t)
        return revenu
    }
    /** Ce que dit le système : son « il y a du réseau » n'est pas une preuve, la question part. */
    fun reseau(present: Boolean, t: Long) {
        if (present) return demander(t)
        if (!horsLigne) couper(t)
        montrer(t)
    }
    fun demander(t: Long) {
        if ((horsLigne || echecs.isNotEmpty()) && !enQuestion) prochaine = t
        montrer(t)
    }
    fun montrer(t: Long) { val c = change; if (affiche != horsLigne && (c == null || t - c >= TENUE)) { affiche = horsLigne; change = t } }
    /** Dans combien de temps l'affichage pourra suivre ; rien s'il est juste. */
    fun retard(t: Long): Long? = if (affiche == horsLigne) null else maxOf(0, (change ?: t) + TENUE - t)
}

/** Un serveur suivi : celui de l'application, ou une API avec la session du compte. */
class EtatDuServeur private constructor(private val source: SourceHumalis?) {
    companion object {
        private val suivis = java.util.concurrent.ConcurrentHashMap<String, EtatDuServeur>()
        private var ecoute = false
        /** Le système dit qu'il n'y a aucune interface réseau. */
        private var sansReseau = false
        val horsLigne get() = suivis.values.any { it.regle.horsLigne }
        val affiche get() = suivis.values.any { it.regle.affiche }

        fun de(source: SourceHumalis?): EtatDuServeur? {
            if (source != null && !source.compte) return null
            ecouter()
            return suivis.getOrPut(source?.nom ?: "") { EtatDuServeur(source).also { if (sansReseau) { it.regle.reseau(false, maintenant); it.planifier() } } }
        }
        private val maintenant get() = System.nanoTime() / 1_000_000

        /** Le réseau part ou revient, la personne revient sur l'application : pour tous les serveurs. */
        private fun ecouter() {
            if (ecoute) return
            ecoute = true
            val liaison = Appli.contexte.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            sansReseau = liaison.activeNetwork == null
            liaison.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) { CoroutineScope(Dispatchers.Main).launch { reseau(true) } }
                override fun onLost(network: Network) { CoroutineScope(Dispatchers.Main).launch { if (liaison.activeNetwork == null) reseau(false) } }
            })
            (Appli.contexte.applicationContext as? Application)?.registerActivityLifecycleCallbacks(Retour)
        }
        fun reseau(present: Boolean) {
            sansReseau = !present
            for (s in suivis.values) {
                val etait = s.regle.horsLigne
                s.regle.reseau(present, maintenant)
                if (!etait && s.regle.horsLigne) s.couper()
                s.planifier()
            }
        }
        fun revenueDevant() { for (s in suivis.values) { s.regle.demander(maintenant); s.planifier() } }
        suspend fun interrogerLesCoupes() { for (s in suivis.values) if (s.regle.horsLigne) s.interroger() }
        private fun devant() = ActivityManager.RunningAppProcessInfo().also { ActivityManager.getMyMemoryState(it) }.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE
        private fun coupure() = ErreurHumalis(PAS_DE_REPONSE, sansReseau = true)
    }

    private object Retour : Application.ActivityLifecycleCallbacks {
        override fun onActivityResumed(activity: Activity) { revenueDevant() }
        override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {}
        override fun onActivityStarted(activity: Activity) {}
        override fun onActivityPaused(activity: Activity) {}
        override fun onActivityStopped(activity: Activity) {}
        override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
        override fun onActivityDestroyed(activity: Activity) {}
    }

    private val portee = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val regle = RegleHorsLigne()
    private var minuteur: Job? = null
    private var question: Deferred<Boolean>? = null
    /** Les lectures en route (à abandonner si le serveur est hors ligne), et celles qui attendent de savoir. */
    private val enRoute = java.util.concurrent.ConcurrentHashMap<Any, () -> Unit>()
    private val attentes = java.util.concurrent.ConcurrentHashMap<Any, CompletableDeferred<Boolean>>()

    val coupe get() = regle.horsLigne

    /** Chaque appel dit s'il a eu une réponse. Une lecture attend le verdict au lieu d'insister : un petit trou ne se voit pas. */
    suspend fun <T> suivre(lecture: Boolean, muet: (T) -> Boolean, faire: suspend () -> T): T {
        suspend fun noter(): Pair<T, Boolean> {
            val recu = try { faire() } catch (e: ErreurHumalis) { if (e.sansReseau) echec(); throw e }
            val manque = muet(recu)
            if (manque) echec() else reussite()
            return recu to manque
        }
        if (!lecture) return noter().first
        var refaite = false
        while (true) {
            if (regle.horsLigne) throw coupure()
            try {
                val (recu, manque) = ouAbandon { noter() }
                if (!manque) return recu
                verdict()
                if (refaite) return recu
            } catch (e: ErreurHumalis) {
                if (!e.sansReseau) throw e
                verdict()
                if (refaite) throw e
            }
            refaite = true
        }
    }

    private suspend fun <T> ouAbandon(faire: suspend () -> T): T {
        val rendu = CompletableDeferred<T>()
        val travail = portee.launch { try { rendu.complete(faire()) } catch (e: Throwable) { rendu.completeExceptionally(e) } }
        enRoute[rendu] = { rendu.completeExceptionally(coupure()) }
        // Muette depuis deux secondes et demie : la question dit si le serveur est lent, ou absent.
        val silence = portee.launch { delay(2500); interroger() }
        try { return rendu.await() } finally { enRoute.remove(rendu); silence.cancel(); travail.cancel() }
    }

    /** Attend de savoir : rend la main si le serveur répond, lève « sans réseau » s'il est hors ligne. */
    suspend fun verdict() {
        if (regle.horsLigne) throw coupure()
        if (regle.echecs.isEmpty()) return
        val attente = CompletableDeferred<Boolean>()
        attentes[attente] = attente
        try { if (!attente.await()) throw coupure() } finally { attentes.remove(attente) }
    }

    @Synchronized private fun echec(question: Boolean = false) {
        val etait = regle.horsLigne
        regle.echec(maintenant, question)
        if (!etait && regle.horsLigne) couper()
        planifier()
    }
    private fun couper() {
        enRoute.values.toList().forEach { it() }
        attentes.values.toList().forEach { it.complete(false) }
    }
    @Synchronized private fun reussite() {
        val etait = regle.horsLigne
        if (regle.reussite(maintenant)) {
            // Les pages à relire se choisissent maintenant : une page ouverte après lit déjà le serveur.
            val relire = if (etait) LecturesGardees.pagesARelire() else emptyList()
            portee.launch {
                // Ce qui attend part d'abord, puis la page ouverte se relit, une fois.
                VIDER
                if (regle.horsLigne) return@launch
                attentes.values.toList().forEach { it.complete(true) }
                relire.forEach { it() }
            }
        }
        planifier()
    }

    /** Une petite question au serveur. N'importe quelle réponse de sa part suffit, même « connecte-toi ». */
    suspend fun interroger(): Boolean {
        val enCours = question
        if (regle.enQuestion && enCours != null) return enCours.await()
        regle.poser()
        val neuve = portee.async {
            val repond = Serveur.repond(source, portee)
            if (repond) reussite() else if (regle.enQuestion) echec(question = true)
            repond
        }
        question = neuve
        return neuve.await()
    }

    /** La prochaine question, et l'affichage qui suit quand il a assez duré. Rien derrière une autre application. */
    private fun planifier() {
        minuteur?.cancel()
        minuteur = null
        LecturesGardees.etatChange()
        val t = maintenant
        val attente = listOfNotNull(regle.prochaine?.let { maxOf(0, it - t) }, regle.retard(t)).minOrNull() ?: return
        minuteur = portee.launch {
            delay(attente)
            val ici = maintenant
            regle.montrer(ici)
            val prochaine = regle.prochaine
            if (prochaine == null || prochaine > ici) planifier()
            else if (devant()) portee.launch { interroger() }
            else { minuteur = null; LecturesGardees.etatChange() }
        }
    }
}
`;

const changer = (texte: string, avant: string, apres: string, ou: string): string => {
  if (!texte.includes(avant)) throw new Error(`${ou} a changé : « ${avant.trim().slice(0, 70)} » n'y est plus (état du serveur).`);
  return texte.replace(avant, () => apres);
};

const HORS_LIGNE_KT = `
/** « hors ligne » et « derniere lecture », tels que l'écran les montre. */
object HorsLigneHumalis {
    private const val CLE = "humalis.derniere-lecture"
    var oui by mutableStateOf(false)
        private set
    /** À la minute, la même sur toutes les pages, et encore connue à la prochaine ouverture ; effacée avec la session. */
    var derniereLecture by mutableStateOf(Memoire.lire(CLE, null) as? String)
        private set

    fun suivre() { if (oui != EtatDuServeur.affiche) oui = EtatDuServeur.affiche }
    /** Une lecture partie avant la sortie peut répondre après elle : elle est à la personne d'avant, et ne se note plus. */
    @Volatile var session = 0
        private set
    fun lue(partie: Int) {
        if (partie != session) return
        val instant = maintenant()
        if (derniereLecture?.take(16) == instant.take(16)) return
        derniereLecture = instant
        Memoire.ecrire(CLE, instant)
    }
    fun oublier() {
        session++
        derniereLecture = null
        Memoire.ecrire(CLE, null)
    }
}
`;
const ETAT_COMPOSE = ['getValue', 'mutableStateOf', 'setValue'].map((n) => `import androidx.compose.runtime.${n}\n`).join('');

export const etatServeurKotlin = (envois: boolean, phrases: PhrasesHorsLigne): string => (parleHorsLigne(phrases) ? ETAT_SERVEUR_KT.replace('import android.os.Bundle\n', `import android.os.Bundle\n${ETAT_COMPOSE}`) + HORS_LIGNE_KT : ETAT_SERVEUR_KT).replace('                VIDER\n', () => (envois ? '                EnvoisDesSources.reessayer()\n' : ''));

/** Serveur.kt : chaque appel d'un serveur suivi passe par son état ; la question est la plus petite lecture qui existe. */
export function serveurKotlinAvecEtat(code: string, phrases: PhrasesHorsLigne): string {
  const c = (t: string, a: string, b: string) => changer(t, a, b, 'Serveur.kt');
  let t = c(code, '    private suspend fun essayer(adresse: String, methode: String, corps: String?, entetes: Map<String, String>, source: SourceHumalis?): Reponse {\n', `    private suspend fun essayer(adresse: String, methode: String, corps: String?, entetes: Map<String, String>, source: SourceHumalis?): Reponse {
        val etat = EtatDuServeur.de(source) ?: return essayerSeul(adresse, methode, corps, entetes, source, false)
${parleHorsLigne(phrases) ? '        val partie = HorsLigneHumalis.session\n' : ''}        return etat.suivre(methode == "GET", { relaisMuet(it, source) }) { essayerSeul(adresse, methode, corps, entetes, source, true) }${parleHorsLigne(phrases) ? '.also { if (methode == "GET" && it.code in 200..299 && !adresse.endsWith("/auth/me")) HorsLigneHumalis.lue(partie) }' : ''}
    }

    /** Un relais répond à la place du serveur : il n'est pas là. Un 503 avec une phrase vient bien de lui. */
    private fun relaisMuet(r: Reponse, source: SourceHumalis?): Boolean =
        r.code == 502 || r.code == 504 || r.code in 520..530 || (r.code == 503 && texte(suivre(try { lireJson(r.corps) } catch (e: Exception) { null }, source?.erreurDans ?: "erreur")).isEmpty())

    /** « Es-tu là ? » : trois secondes, sans jeton ni rien garder. */
    suspend fun repond(source: SourceHumalis?, portee: kotlinx.coroutines.CoroutineScope): Boolean {
        val demande = kotlinx.coroutines.CompletableDeferred<Boolean>()
        portee.launch { demande.complete(try { lancer(adresseComplete("/auth/me", null, source, emptyList()), "GET", null, emptyMap(), 3000).let { !relaisMuet(it, source) && !(it.code in 200..299 && estUnePage(it.corps)) } } catch (e: IOException) { false } catch (e: ErreurHumalis) { false }) }
        return kotlinx.coroutines.withTimeoutOrNull(3000) { demande.await() } ?: false
    }

    private suspend fun essayerSeul(adresse: String, methode: String, corps: String?, entetes: Map<String, String>, source: SourceHumalis?, suivi: Boolean): Reponse {
`);
  t = c(t, 'if (tentative < essais && r.code in listOf(429, 502, 503, 504)) {', 'if (tentative < essais && r.code in listOf(429, 502, 503, 504) && !(suivi && relaisMuet(r, source))) {');
  t = c(t, '            } catch (e: IOException) {\n                if (tentative < essais) {', '            } catch (e: IOException) {\n                if (tentative < essais && !suivi) {');
  return /^import kotlinx\.coroutines\.launch$/m.test(t) ? t : t.replace(/^import java\.io\.IOException$/m, 'import java.io.IOException\nimport kotlinx.coroutines.launch');
}

const FAITES = `
        /** Chaque lecture de ce chargement, à refaire quand un envoi « hors ligne » est refusé, ou au retour du serveur. */
        private val faites = ArrayList<suspend () -> Unit>()
        suspend fun relireApresRefus() {`;

/** LecturesGardees.kt : hors ligne, ce qui est gardé tout de suite ; le message suit l'état ; la page ouverte se relit au retour. */
export function lecturesKotlinAvecEtat(code: string, envois: boolean, phrases: PhrasesHorsLigne): string {
  const c = (t: string, a: string, b: string) => changer(t, a, b, 'LecturesGardees.kt');
  let t = envois ? code : avecLecturesFaites(code);
  t = c(t, "        val ouvert = avis?.takeIf { it in Messages.enCours }\n        val texte", "        // Pas encore affiché : ce qui est gardé se montre, sans message.\n        if (EtatDuServeur.horsLigne && !EtatDuServeur.affiche) { aDire = lueA ?: aDire ?: 0L; return }\n        val ouvert = avis?.takeIf { it in Messages.enCours }\n        val texte");
  t = c(t, '        avis = Messages.enCours.lastOrNull()\n', '        avis = Messages.enCours.lastOrNull()\n        avisDeCoupure = EtatDuServeur.horsLigne\n');
  t = c(t, '    private var guet: kotlinx.coroutines.Job? = null\n', `    /** Une lecture a manqué pendant que l'affichage tenait encore : elle se dira quand il changera. Zéro : sans date. */
    private var aDire: Long? = null
    private var avisDeCoupure = false
    fun etatChange() {
${parleHorsLigne(phrases) ? '        HorsLigneHumalis.suivre()\n' : ''}        if (EtatDuServeur.affiche) { val date = aDire ?: return; aDire = null; direHorsLigne(if (date == 0L) null else date) }
        else if (!EtatDuServeur.horsLigne) { aDire = null; if (avisDeCoupure) effacerAvis() }
    }
    private fun effacerAvis() {
        val ouvert = avis
        avis = null
        ditA = 0
        avisDeCoupure = false
        if (ouvert != null) Messages.enCours.remove(ouvert)
    }

    /** Les pages ouvertes, et ce qu'il faut relire au retour du serveur : ce qui a manqué, sinon tout le chargement. */
    private val ouvertes = ArrayList<java.lang.ref.WeakReference<Chargement>>()
    private fun ouvrir(page: Chargement) = synchronized(ouvertes) {
        ouvertes.removeAll { it.get().let { p -> p == null || p === page } }
        ouvertes.add(java.lang.ref.WeakReference(page))
    }
    fun pagesARelire(): List<() -> Unit> = synchronized(ouvertes) {
        coupes.clear()
        sonde = null
        ouvertes.mapNotNull { it.get() }.map { page -> { page.auRetour() } }
    }

    private var guet: kotlinx.coroutines.Job? = null
`);
  // La question remplace la lecture refaite : elle ne sert plus qu'à un serveur qui répond par une erreur.
  t = c(t, 'if (attendu && devant() &&', 'if (attendu && !EtatDuServeur.horsLigne && devant() &&');
  t = c(t, '        if (!attendu) return\n        val ouvert = avis\n        avis = null\n        ditA = 0\n        portee.launch {\n            if (ouvert != null) Messages.enCours.remove(ouvert)\n', '        if (!attendu || EtatDuServeur.horsLigne) return\n        portee.launch {\n            if (!EtatDuServeur.affiche) effacerAvis()\n');
  // Un geste sans rien de gardé : la personne insiste, la question part tout de suite.
  t = c(t, '        val cle = cle(adresse, id, source, filtres, dans)\n        return try { demander(', '        val cle = cle(adresse, id, source, filtres, dans)\n        val etat = EtatDuServeur.de(source)\n        if (etat != null && etat.coupe && cle?.let { lue(it) } == null) etat.interroger()\n        return try { demander(');
  t = c(t, '            numero++\n            attendues = 0\n', '            numero++\n            ouvrir(this)\n            attendues = 0\n');
  if (phrases.condition) t = c(t, '        // Pas encore affiché : ce qui est gardé se montre, sans message.\n', '        // Dit par le programme : « si hors ligne ».\n        if (EtatDuServeur.horsLigne) return\n        // Pas encore affiché : ce qui est gardé se montre, sans message.\n');
  if (parleHorsLigne(phrases)) t = c(t, '        epoque++\n', '        epoque++\n        HorsLigneHumalis.oublier()\n');
  return c(t, '        private suspend fun refaireLeChargement() {', `        internal fun auRetour() {
            if (perdues.isNotEmpty()) return reprendre()
            portee.launch { relireApresRefus() }
        }

        private suspend fun refaireLeChargement() {`);
}

/** Sans envoi « hors ligne » dans l'application, rien d'autre ne retient les lectures d'un chargement. */
function avecLecturesFaites(code: string): string {
  const c = (t: string, a: string, b: string) => changer(t, a, b, 'LecturesGardees.kt');
  const t = c(code, '            neuves.clear()\n            perdues.clear()\n        }\n', `            neuves.clear()\n            perdues.clear()\n            faites.clear()\n        }\n${FAITES}\n            for (une in faites.toList()) une()\n            refaireLeChargement()\n        }\n`);
  return c(t, '            val cle = cle(adresse, id, source, filtres, dans)\n            val gardee = cle?.let', `            val cle = cle(adresse, id, source, filtres, dans)
            if (cle != null && !rejeu) faites.add {
                val partie = numero
                val retour = redemander(cle, adresse, id, source, filtres, dans)
                if (partie == numero && retour.valeur != null) {
                    neuves.add(cle)
                    if (genre == "rejouer") change = true else poser(retour.valeur)
                }
            }
            val gardee = cle?.let`);
}

/** EnvoisSources.kt : hors ligne, la file attend le retour ; et une lecture attend le verdict avec elle. */
export function envoisKotlinAvecEtat(code: string): string {
  const c = (t: string, a: string, b: string) => changer(t, a, b, 'EnvoisSources.kt');
  let t = c(code, 'suspend fun reessayer() { echecs = 0; vider() }', 'suspend fun reessayer() { echecs = 0; EtatDuServeur.interrogerLesCoupes(); vider() }');
  t = c(t, 'Serveur.tenterEnvoi(e, source)', 'if (EtatDuServeur.de(source)?.coupe == true) return Vidage(issues, true) else Serveur.tenterEnvoi(e, source)');
  return c(t, 'if (vider().coupe) throw ErreurHumalis(PAS_DE_REPONSE, sansReseau = true)', 'if (vider().coupe) EtatDuServeur.de(source).let { if (it == null) throw ErreurHumalis(PAS_DE_REPONSE, sansReseau = true) else it.verdict() }');
}
