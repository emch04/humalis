export const PERSISTANCE_KT = String.raw`// Produit par Humalis : les parties et les succès locaux.
package PAQUET

import android.system.Os
import java.io.File
import java.io.FileNotFoundException
import java.io.FileOutputStream
import java.time.Instant
import java.time.format.DateTimeFormatterBuilder
import java.util.concurrent.ConcurrentHashMap

object PartiesHumalis {
    private val dossier get() = File(Appli.contexte.filesDir, "sauvegardes")
    private val titres = ConcurrentHashMap<String, Map<String, Any?>>()
    private val format = DateTimeFormatterBuilder().appendInstant(3).toFormatter()

    private fun cle(genre: String, nom: String) = genre + "-" + empreinteHumalis(nom) + ".json"

    private fun serialisable(valeur: Any?): Boolean = when (valeur) {
        is String, is Boolean -> true
        is Number -> valeur.toDouble().isFinite()
        is List<*> -> valeur.all(::serialisable)
        is Map<*, *> -> valeur.all { it.key is String && serialisable(it.value) }
        else -> false
    }

    private fun versionValide(valeur: Any?): Boolean {
        val version = (valeur as? Number)?.toDouble() ?: return false
        return version in 1.0..9_007_199_254_740_991.0 && version == kotlin.math.floor(version)
    }

    private fun ecrire(cle: String, valeur: Map<String, Any?>) {
        try {
            val repertoire = dossier
            repertoire.mkdirs()
            val temporaire = File.createTempFile(".partie-", ".tmp", repertoire)
            try {
                val charge = enJsonHumalis(valeur)
                FileOutputStream(temporaire).use { flux ->
                    flux.write((empreinteHumalis(charge) + "\n" + charge).toByteArray(Charsets.UTF_8))
                    flux.fd.sync()
                }
                Os.rename(temporaire.path, File(repertoire, cle).path)
            } finally { temporaire.delete() }
        } catch (erreur: Exception) {
            throw IllegalStateException("Impossible d’écrire dans le stockage local.", erreur)
        }
    }

    private fun lire(cle: String, obligatoire: Boolean = false): Map<*, *>? {
        val fichier = File(dossier, cle)
        try {
            val source = fichier.readText(Charsets.UTF_8)
            if (source.length >= 65 && source[64] == '\n') {
                val charge = source.substring(65)
                if (empreinteHumalis(charge) == source.substring(0, 64)) {
                    val fiche = lireJsonHumalis(charge) as? Map<*, *>
                    val nom = fiche?.get("nom") as? String
                    if (fiche != null && nom != null) {
                        val valide = if (cle.startsWith("partie-")) {
                            cle == cle("partie", nom) && fiche["date"] is String && versionValide(fiche["version"]) &&
                                fiche["etat"] is Map<*, *> && serialisable(fiche["etat"])
                        } else cle == cle("succes", nom) && fiche["titre"] is String && fiche["description"] is String
                        if (valide) return fiche
                    }
                }
            }
        } catch (erreur: FileNotFoundException) {
            if (obligatoire && !fichier.exists()) throw IllegalStateException("La partie est absente.", erreur)
        } catch (_: Exception) {}
        if (obligatoire) throw IllegalStateException("La partie est illisible.")
        return null
    }

    fun enregistrerPartie(etat: Any?, nom: Any?, version: Any?) {
        if (etat !is Map<*, *> || !serialisable(etat)) throw IllegalArgumentException("La partie doit contenir une fiche sérialisable.")
        if (!versionValide(version)) throw IllegalArgumentException("La version de la partie doit être un entier positif.")
        val nomme = nom as String
        ecrire(cle("partie", nomme), mapOf("nom" to nomme, "date" to format.format(Instant.now()), "version" to version, "etat" to etat))
    }

    fun lirePartie(nom: Any?): Any? = lire(cle("partie", nom as String), true)!!["etat"]
    fun versionPartie(nom: Any?): Any? = lire(cle("partie", nom as String), true)!!["version"]
    fun partieExiste(nom: Any?): Boolean = lire(cle("partie", nom as String)) != null

    fun supprimerPartie(nom: Any?) {
        val fichier = File(dossier, cle("partie", nom as String))
        if (!fichier.delete() && fichier.exists()) throw IllegalStateException("Impossible de supprimer la partie.")
    }

    private fun enumerer(genre: String): List<Map<*, *>> =
        (dossier.list() ?: emptyArray()).filter { it.startsWith(genre + "-") && it.endsWith(".json") }
            .mapNotNull { lire(it) }.sortedBy { it["nom"] as String }

    fun partiesSauvegardees(): List<Map<String, Any?>> =
        enumerer("partie").map { mapOf("nom" to it["nom"], "date" to it["date"], "version" to it["version"]) }

    fun declarerSucces(nom: Any?, titre: Any?, description: Any?) {
        titres[nom as String] = mapOf("nom" to nom, "titre" to titre, "description" to description)
    }

    fun debloquerSucces(nom: Any?) {
        val nomme = nom as String
        if (succesEstDebloque(nomme)) return
        ecrire(cle("succes", nomme), titres[nomme] ?: mapOf("nom" to nomme, "titre" to nomme, "description" to ""))
    }

    fun succesEstDebloque(nom: Any?): Boolean = lire(cle("succes", nom as String)) != null
    fun succesDebloques(): List<Map<*, *>> = enumerer("succes").map { titres[it["nom"] as String] ?: it }
}
`;
