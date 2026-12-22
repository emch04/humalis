/** Une réponse reçue peu à peu sur Android : ajouté à Serveur.kt quand une page s'en sert (règles : commun/suites-recues.ts). */
import { PAS_DU_JSON } from '../commun/reponses-source.js';
import { SILENCE_DE_SUITE, SUITE_INTERROMPUE, SUITE_TROP_LONGUE } from '../commun/suites-recues.js';

/** À la fin du fichier. */
export const SUITES_KT = String.raw`
/** Une réponse reçue peu à peu, et de quoi la couper, même avant sa première ligne. */
class ReponseOuverteHumalis {
    @Volatile var arretee = false
        private set
    private var connexion: HttpURLConnection? = null

    @Synchronized fun suivre(nouvelle: HttpURLConnection) {
        // Une reprise (jeton neuf, preuve récente) : la connexion refusée se ferme.
        connexion?.disconnect()
        connexion = nouvelle
        if (arretee) nouvelle.disconnect()
    }

    /** Fermer une connexion parle au réseau : jamais sur le fil de l'écran. */
    @Synchronized fun arreter() {
        arretee = true
        val enCours = connexion ?: return
        connexion = null
        fermetures.launch { enCours.disconnect() }
    }

    private companion object { val fermetures = CoroutineScope(SupervisorJob() + Dispatchers.IO) }
}

/** Les réponses qu'une page (ou un composant) reçoit encore : elles se ferment avec elle. */
class ReponsesOuvertesHumalis {
    /** Page couverte : ce qui arrive attend son retour, dans l'ordre. */
    var devant: (suspend () -> Unit)? = null
    private val ouvertes = java.util.concurrent.CopyOnWriteArrayList<ReponseOuverteHumalis>()

    fun ouvrir(deLaSession: Boolean): ReponseOuverteHumalis = ReponseOuverteHumalis().also {
        ouvertes.add(it)
        toutes.add(it)
        // La session finie, ou celle d'un autre compte : ces réponses se ferment sans attendre leur prochaine ligne.
        if (deLaSession) {
            avecSession.add(it)
            Session.fermerLesReponses = { avecSession.toList().forEach { suite -> suite.arreter() } }
        }
    }

    fun fermer(suite: ReponseOuverteHumalis) {
        suite.arreter()
        ouvertes.remove(suite)
        toutes.remove(suite)
        avecSession.remove(suite)
    }

    fun arreter() = ouvertes.toList().forEach { it.arreter() }

    companion object {
        // Une page peut se fermer, ou la session finir, pendant qu'une réponse s'ouvre sur un autre fil.
        private val toutes = java.util.concurrent.CopyOnWriteArrayList<ReponseOuverteHumalis>()
        private val avecSession = java.util.concurrent.CopyOnWriteArrayList<ReponseOuverteHumalis>()

        /** « arreter la reponse ». */
        fun arreterTout() = toutes.toList().forEach { it.arreter() }
    }
}

/** Une ligne reçue, et la fiche qu'elle finit ; une ligne illisible est sautée. */
private class LecteurDeSuiteHumalis(private val enEvenements: Boolean) {
    private var garde = ""

    private fun fiche(texte: String): Map<*, *>? = if (texte.trimStart().startsWith("{")) try { lireJson(texte) as? Map<*, *> } catch (_: Exception) { null } else null

    fun lire(ligne: String): Map<*, *>? {
        if (!enEvenements) return fiche(ligne)
        if (!ligne.startsWith("data:")) {
            garde = ""
            return null
        }
        val texte = ligne.substring(5).trimStart()
        // Une fiche écrite sur plusieurs lignes ; ce qui n'en commence pas une (« ping », « [DONE] ») n'attend pas de suite.
        garde = if (garde.isEmpty()) texte else garde + "\n" + texte
        val lue = fiche(garde)
        if (lue != null || !garde.startsWith("{")) garde = ""
        return lue
    }
}
`;

/** Dans l'objet Serveur : il connaît les en-têtes, la session et les refus. */
export const SUITES_SERVEUR_KT = String.raw`
    /** Envoie, et rend la connexion dès ses en-têtes ; un refus vient avec son corps. */
    private fun ouvrirSuite(url: String, entetes: Map<String, String>, corps: String, delai: Int, suite: ReponseOuverteHumalis): Pair<Reponse, HttpURLConnection> {
        val connexion = URL(url).openConnection() as HttpURLConnection
        connexion.requestMethod = "POST"
        connexion.useCaches = false
        connexion.instanceFollowRedirects = false
        connexion.connectTimeout = 15000
        connexion.readTimeout = delai
        connexion.doOutput = true
        for ((nom, valeur) in entetes) connexion.setRequestProperty(nom, valeur)
        connexion.setRequestProperty("Content-Type", "application/json")
        suite.suivre(connexion)
        connexion.outputStream.use { it.write(corps.toByteArray(Charsets.UTF_8)) }
        val code = connexion.responseCode
        return Reponse(code, if (code in 200..299) "" else lireTexteBorne(connexion.errorStream), emptyList()) to connexion
    }

    /**
     * « … et recevoir chaque evenement : » : le bloc se joue à chaque fiche, dans l'ordre. « arreter la reponse », la page
     * quittée ou un autre compte ferment la connexion sans erreur. Rien n'est jamais renvoyé tout seul.
     */
    suspend fun recevoirOuEchouer(adresse: String, envoi: Map<String, Any?>, source: SourceHumalis, filtres: List<Pair<String, String>> = emptyList(), page: ReponsesOuvertesHumalis, tantQue: () -> Boolean = { true }, surFiche: suspend (Any?) -> Unit) {
        val url = adresseComplete(adresse, null, source, filtres)
        val corps = versJson(source.noms.envoyes(envoi))
        val entetes = entetesDe(url, "POST", source)
        if (source.entetes.none { it.first.equals("accept", ignoreCase = true) }) entetes["Accept"] = "application/x-ndjson, text/event-stream, application/json"
        val delai = maxOf(${SILENCE_DE_SUITE}, source.delai)
        val suite = page.ouvrir(source.session && entetes["Authorization"] != null)
        val compte = if (source.session) Session.compteGarde else null
        fun finie() = suite.arretee || (compte != null && Session.compteGarde != compte)
        val depuis = PreuveRecente.combien
        var renouvelee = false
        var prouvee = false
        try {
            while (true) {
                val (r, connexion) = try {
                    withContext(Dispatchers.IO) { ouvrirSuite(url, entetes, corps, delai, suite) }
                } catch (e: IOException) {
                    if (finie()) return
                    throw ErreurHumalis(PAS_DE_REPONSE, sansReseau = true)
                }
                if (finie()) return
                if (r.code in 200..299) return lireSuite(connexion, source, ::finie, tantQue, surFiche)
                val neuf = if (r.code == 401 && source.session && !renouvelee) jetonNeuf(entetes, r, source) else null
                if (neuf != null) {
                    renouvelee = true
                    entetes["Authorization"] = "Bearer " + neuf
                } else if (!prouvee && PreuveRecente.demandee(r.code, r.corps, source)) {
                    prouvee = true
                    PreuveRecente.assurer(depuis)
                } else throw refusDe(r, source)
            }
        } finally {
            page.fermer(suite)
        }
    }

    private suspend fun lireSuite(connexion: HttpURLConnection, source: SourceHumalis, finie: () -> Boolean, tantQue: () -> Boolean, surFiche: suspend (Any?) -> Unit) = withContext(Dispatchers.IO) {
        val lecteur = LecteurDeSuiteHumalis((connexion.contentType ?: "").contains("text/event-stream", ignoreCase = true))
        var lues = 0
        var illisibles = 0
        val lignes = try { LignesBornees(connexion.inputStream) } catch (e: IOException) { if (finie()) return@withContext else throw ErreurHumalis("${SUITE_INTERROMPUE}") }
        while (true) {
            val ligne = try { lignes.suivante() } catch (e: IOException) { if (finie()) return@withContext else throw ErreurHumalis("${SUITE_INTERROMPUE}") }
            if (finie()) return@withContext
            if (ligne == null) break
            val fiche = lecteur.lire(ligne)
            if (fiche == null) {
                if (ligne.isNotBlank()) illisibles++
                continue
            }
            lues++
            // Un envoi du bloc est refusé : l'événement s'arrête, la réponse aussi.
            val suit = withContext(Dispatchers.Main) recue@{ page.devant?.invoke(); if (finie()) return@recue false; surFiche(source.noms.recus(fiche)); tantQue() }
            if (finie() || !suit) return@withContext
        }
        if (lignes.tropLong) throw ErreurHumalis("${SUITE_TROP_LONGUE}")
        if (lues == 0 && illisibles > 0) throw ErreurHumalis("${PAS_DU_JSON}")
    }

    /** La même, hors de « essayer » : vrai si la suite de l'événement continue ; sinon un message s'affiche. */
    suspend fun recevoir(adresse: String, envoi: Map<String, Any?>, source: SourceHumalis, filtres: List<Pair<String, String>> = emptyList(), page: ReponsesOuvertesHumalis, tantQue: () -> Boolean = { true }, surFiche: suspend (Any?) -> Unit): Boolean =
        tenter { recevoirOuEchouer(adresse, envoi, source, filtres, page, tantQue, surFiche) } != null
`;
