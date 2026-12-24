/** La page de l'essai : les lectures et les envois tels que le compilateur les écrit. */
export const PAGE_KOTLIN = String.raw`
    fun ecrit(t: String) = println("§" + t)
    suspend fun attendre(ms: Long) = kotlinx.coroutines.delay(ms)
    suspend fun demander(quoi: String) { println("§§" + quoi); System.out.flush(); kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { readLine() } }
    suspend fun ouvrirCompte(x: String) { Session.ouvrir(fiche("token" to "jeton-" + x, "refreshToken" to "suite-" + x)) }
    val vie = kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.SupervisorJob() + kotlinx.coroutines.Dispatchers.Unconfined)
    class Page {
        var compte: Any? = null; var compteur: Any? = null; var lignes: Any? = emptyList<Any?>(); val vues = ArrayList<String>()
        val c = LecturesGardees.Chargement(vie)
        suspend fun charger() {
            c.commencer { charger() }
            c.lire("montrer", "/profil", source = Sources.atelier, pose = PoseHumalis(FormeHumalis("dossier"), "compte" to listOf())) { compte = it; vues.add(texte(champ(champ(it, "profil"), "nom"))) }
            c.lire("montrer", "/non-lues", source = Sources.atelier, pose = PoseHumalis(FormeHumalis("compteur"), "compteur" to listOf())) { compteur = it }
            c.lire("rejouer", "/avis", source = Sources.atelier, pose = PoseHumalis(FormeHumalis("lot"), "accueil.lot" to listOf(), "lignes" to listOf("avis"))) { lignes = champ(it, "avis") }
        }
        suspend fun changer(nom: String): String {
            val ecran1 = HashMap<String, Any?>(); ecran1["compte"] = compte
            compte = avecChamp(compte, listOf("profil", "nom"), nom)
            return try { EnvoisDesSources.envoyer(Sources.atelier, "PATCH", "profil", envoi = fiche("nom" to nom), ecran = listOf(ChangementHumalis(FormeHumalis("dossier"), "compte", ecran1["compte"], compte))); "fait" } catch (e: ErreurHumalis) { "refus : " + e.raison }
        }
        suspend fun lireAvis(id: String) {
            val ecran2 = HashMap<String, Any?>(); ecran2["lignes"] = lignes; ecran2["compteur"] = compteur
            lignes = liste(lignes).map { if (champ(it, "id") == id) avecChamp(it, listOf("lue"), true) else it }
            compteur = avecChamp(compteur, listOf("nonlues"), nombre(champ(compteur, "nonlues")) - 1)
            EnvoisDesSources.envoyerReussi(Sources.atelier, "POST", adresseAvec(listOf("avis/", "/lue"), id), envoi = fiche(), ecran = listOf(ChangementHumalis(FormeHumalis("avis", true), "lignes", ecran2["lignes"], lignes), ChangementHumalis(FormeHumalis("compteur"), "compteur", ecran2["compteur"], compteur)))
        }
        suspend fun retirer(id: String) {
            val ecran3 = HashMap<String, Any?>(); ecran3["lignes"] = lignes
            lignes = liste(lignes).filter { champ(it, "id") != id }
            EnvoisDesSources.envoyerReussi(Sources.atelier, "DELETE", "avis/:id", id = id, ecran = listOf(ChangementHumalis(FormeHumalis("avis", true), "lignes", ecran3["lignes"], lignes)))
        }
        val vue get() = texte(champ(champ(compte, "profil"), "nom")) + ", " + nombre(champ(compteur, "nonlues")).toInt() + " non lues, " + liste(lignes).joinToString(" ") { texte(champ(it, "id")) + if (champ(it, "lue") == true) " lue" else "" }
    }
    EnvoisDesSources.demarrer()
`;
