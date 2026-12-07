/**
 * Les tableaux de données en Kotlin (Android) : l'exécuteur de repli, en mémoire. Il interprète le plan d'un tableau
 * (src/cibles/commun/tableaux-plan.ts) et rend exactement ce que rend l'exécuteur de repli JavaScript
 * (src/cibles/commun/tableaux-js.ts), comme son jumeau Swift (src/cibles/apple/tableaux.ts).
 *
 * Les valeurs : null, Boolean, Double (les nombres, entiers compris), String (les textes et les dates), BigDecimal (les
 * décimaux), List (une liste), Map (une fiche). Écrit avec String.raw : le Kotlin s'écrit tel quel.
 */

export const TABLEAUX_KT = String.raw`
import java.io.File
import java.math.BigDecimal
import java.math.MathContext
import java.math.RoundingMode
import java.text.Collator
import java.text.Normalizer
import java.time.LocalDate
import java.util.Locale
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener

// ─── Le plan, lu une fois ────────────────────────────────────────────────

/** Une expression lue sur chaque ligne (src/ri/tableaux.ts). */
sealed class ExpressionTableauHumalis {
    class Colonne(val nom: String) : ExpressionTableauHumalis()
    class Valeur(val rang: Int) : ExpressionTableauHumalis()
    class Calcul(val operateur: String, val gauche: ExpressionTableauHumalis, val droite: ExpressionTableauHumalis) : ExpressionTableauHumalis()
    class Fonction(val nom: String, val arguments: List<ExpressionTableauHumalis>, val chiffres: Int) : ExpressionTableauHumalis()
    class Test(val test: TestTableauHumalis) : ExpressionTableauHumalis()
    class Decalage(val date: ExpressionTableauHumalis, val nombre: ExpressionTableauHumalis, val unite: String, val signe: Int) : ExpressionTableauHumalis()
    class Agregat(val operation: String, val valeur: ExpressionTableauHumalis?, val lignes: Boolean, val decimal: Boolean) : ExpressionTableauHumalis()
    /** La k-ième fenêtre de la colonne calculée, calculée avant sur tout le tableau. */
    class Fenetre(val rang: Int) : ExpressionTableauHumalis()
}

sealed class TestTableauHumalis {
    class Et(val gauche: TestTableauHumalis, val droite: TestTableauHumalis) : TestTableauHumalis()
    class Ou(val gauche: TestTableauHumalis, val droite: TestTableauHumalis) : TestTableauHumalis()
    class Comparaison(val operateur: String, val gauche: ExpressionTableauHumalis, val droite: ExpressionTableauHumalis?, val negation: Boolean) : TestTableauHumalis()
}

/** « cumul de », « rang par »… : sa valeur pour chaque ligne vient de tout le tableau. */
class FenetreTableauHumalis(val operation: String, val valeur: ExpressionTableauHumalis, val type: String,
                            val partition: List<ExpressionTableauHumalis>, val decroissant: Boolean, val lignes: Int)

/** Une colonne calculée, une clé, un calcul de résumé : son nom, son expression et ses fenêtres. */
class CalculTableauHumalis(val nom: String, val valeur: ExpressionTableauHumalis, val fenetres: List<FenetreTableauHumalis>)

/** Lit les expressions d'un plan ; « fenetres » reçoit les fenêtres dans l'ordre où le calcul les nomme. */
private class LecteurPlanHumalis {
    val fenetres = mutableListOf<FenetreTableauHumalis>()

    fun expression(e: Any?): ExpressionTableauHumalis {
        val d = e as? JSONObject ?: JSONObject()
        return when (d.optString("genre")) {
            "colonne" -> ExpressionTableauHumalis.Colonne(d.optString("nom"))
            "valeur" -> ExpressionTableauHumalis.Valeur(d.optInt("rang"))
            "calcul" -> ExpressionTableauHumalis.Calcul(d.optString("operateur", "+"), expression(d.opt("gauche")), expression(d.opt("droite")))
            "fonction" -> ExpressionTableauHumalis.Fonction(d.optString("nom"), tableauJson(d.optJSONArray("arguments")).map { expression(it) }, d.optInt("chiffres"))
            "test" -> ExpressionTableauHumalis.Test(test(d.opt("test")))
            "decalage" -> ExpressionTableauHumalis.Decalage(expression(d.opt("date")), expression(d.opt("nombre")), d.optString("unite", "jours"), d.optInt("signe"))
            "agregat" -> ExpressionTableauHumalis.Agregat(d.optString("operation"), if (d.has("valeur")) expression(d.opt("valeur")) else null,
                d.optBoolean("lignes"), d.has("valeur") && typeLigneTableauHumalis(d.opt("valeur")) == "decimal")
            "fenetre" -> {
                // Les expressions d'une fenêtre ne lisent pas d'autre fenêtre : un lecteur à part.
                val interne = LecteurPlanHumalis()
                fenetres.add(FenetreTableauHumalis(d.optString("operation"), interne.expression(d.opt("valeur")), d.optString("type", "nombre"),
                    tableauJson(d.optJSONArray("partition")).map { interne.expression(it) }, d.optBoolean("decroissant"), d.optInt("lignes", 1)))
                ExpressionTableauHumalis.Fenetre(fenetres.size - 1)
            }
            else -> ExpressionTableauHumalis.Valeur(-1)
        }
    }

    fun test(t: Any?): TestTableauHumalis {
        val d = t as? JSONObject ?: JSONObject()
        return when (val operateur = d.optString("operateur")) {
            "et" -> TestTableauHumalis.Et(test(d.opt("gauche")), test(d.opt("droite")))
            "ou" -> TestTableauHumalis.Ou(test(d.opt("gauche")), test(d.opt("droite")))
            else -> TestTableauHumalis.Comparaison(operateur, expression(d.opt("gauche")), if (d.has("droite")) expression(d.opt("droite")) else null, d.optBoolean("negation"))
        }
    }
}

private fun tableauJson(a: JSONArray?): List<Any?> = if (a == null) emptyList() else (0 until a.length()).map { a.opt(it) }

/** Le type d'une expression de ligne, quand il se déduit de ses colonnes (comme typeLigne en TypeScript). */
fun typeLigneTableauHumalis(e: Any?): String? {
    val d = e as? JSONObject ?: return null
    return when (d.optString("genre")) {
        "colonne", "valeur" -> if (d.has("type")) d.optString("type") else null
        "calcul" -> {
            val a = typeLigneTableauHumalis(d.opt("gauche"))
            val b = typeLigneTableauHumalis(d.opt("droite"))
            if (a == "decimal" || b == "decimal") "decimal" else if (d.optString("operateur") != "/" && a == "entier" && b == "entier") "entier" else "nombre"
        }
        "fonction" -> when (d.optString("nom")) { "enDecimal" -> "decimal"; "enNombre" -> "nombre"; else -> null }
        "agregat" -> if (d.optString("operation") == "nombre") "entier" else if (typeLigneTableauHumalis(d.opt("valeur")) == "decimal") "decimal" else null
        "fenetre" -> if (d.optString("operation") == "rang") "entier" else d.optString("type")
        else -> null
    }
}

private fun calculsTableauHumalis(v: Any?): List<CalculTableauHumalis> {
    val liste = when (v) { is JSONArray -> tableauJson(v); is List<*> -> v; else -> emptyList() }
    return liste.map { brut ->
        val d = brut as? JSONObject ?: JSONObject()
        val lecteur = LecteurPlanHumalis()
        val valeur = lecteur.expression(d.opt("valeur"))
        CalculTableauHumalis(d.optString("nom"), valeur, lecteur.fenetres.toList())
    }
}

// ─── Le tableau ──────────────────────────────────────────────────────────

/** Une colonne : son nom, son type, son nom dans une fiche, son nom dans le fichier. */
class ColonneTableauHumalis(val nom: String, val type: String, val fiche: String, val source: String?)

/** Une valeur du programme dans un tableau : un nombre devient un Double (les entiers aussi), comme en JavaScript. */
fun valeurTableauHumalis(v: Any?): Any? = when (v) {
    null -> null
    is BigDecimal -> v
    is Number -> v.toDouble()
    is List<*> -> v.map { valeurTableauHumalis(it) }
    is Map<*, *> -> v.entries.associate { (k, x) -> k.toString() to valeurTableauHumalis(x) }
    else -> v
}

/**
 * Un tableau de données : son plan (un nœud), ses valeurs et ses entrées. Le calcul se fait à la première lecture,
 * puis reste en mémoire.
 */
class DonneesTableauHumalis(val plan: JSONObject, valeurs: List<Any?>, val source: DonneesTableauHumalis? = null, val autre: DonneesTableauHumalis? = null) {
    /** Le plan écrit en JSON par le compilateur. */
    constructor(json: String, valeurs: List<Any?>, source: DonneesTableauHumalis? = null, autre: DonneesTableauHumalis? = null) : this(JSONObject(json), valeurs, source, autre)

    val op: String = plan.optString("op")
    val ligne: Int = plan.optInt("ligne")
    val valeurs: List<Any?> = valeurs.map { valeurTableauHumalis(it) }
    var colonnes: List<ColonneTableauHumalis> = tableauJson(plan.optJSONArray("colonnes")).map { c ->
        val a = c as JSONArray
        val nom = a.getString(0)
        ColonneTableauHumalis(nom, a.optString(1, "texte"), if (a.length() > 2 && !a.isNull(2)) a.getString(2) else nom, if (a.length() > 3 && !a.isNull(3)) a.getString(3) else null)
    }
        private set
    private var calculees: List<Map<String, Any?>>? = null

    private fun erreur(message: String) = ErreurHumalis(message)

    /** Les lignes, dans leur ordre. */
    fun lignes(): List<Map<String, Any?>> = calculees ?: calculer().also { calculees = it }

    /** Une ligne en fiche : ses cases par nom de champ. */
    fun fiche(l: Map<String, Any?>): Map<String, Any?> = colonnes.associate { it.fiche to l[it.nom] }

    // ─── Les lectures ────────────────────────────────────────────────────

    fun enListe(): List<Map<String, Any?>> = lignes().map { fiche(it) }
    fun nombre(): Int = lignes().size
    fun colonne(nom: String): List<Any?> = lignes().map { it[nom] }
    fun manquants(nom: String): Int = lignes().count { it[nom] == null }
    /** La seule ligne d'un résumé sans « regroupe par ». */
    fun premiereFiche(): Map<String, Any?>? = lignes().firstOrNull()?.let { fiche(it) }

    /** « somme de t.prix »… : comme sur une liste, une colonne sans valeur donne 0 (sauf médiane et écart type). */
    fun agregat(operation: String, nom: String): Any? {
        val decimal = colonnes.firstOrNull { it.nom == nom }?.type == "decimal"
        val g = lignes()
        if (g.none { it[nom] != null }) {
            if (operation == "mediane" || operation == "ecartType") {
                throw erreur("« ${'$'}{if (operation == "mediane") "mediane de" else "ecart type de"} » se calcule sur une colonne qui a au moins un nombre ; « $nom » n’en a pas.")
            }
            return if (decimal) BigDecimal.ZERO else 0.0
        }
        return agregerTableauHumalis(operation, g.map { it[nom] }, decimal)
    }

    // ─── Le calcul ───────────────────────────────────────────────────────

    private fun entree(i: Int): Any? = valeurs.getOrNull(i)

    private fun projeter(l: Map<String, Any?>): Map<String, Any?> = colonnes.associate { it.nom to l[it.nom] }

    private fun calculer(): List<Map<String, Any?>> {
        val v = valeurs.drop(plan.optInt("entrees"))
        val s = { source!!.lignes() }
        return when (op) {
            "lire" -> {
                val chemin = entree(0) as? String ?: throw erreur("« lire tableau » attend le chemin du fichier (ligne $ligne).")
                val format = if (plan.has("format")) plan.getString("format") else formatDuCheminTableauHumalis(chemin)
                if (format == "parquet") throw erreur("lire un fichier Parquet demande DuckDB (ligne $ligne).")
                if (!File(chemin).exists()) throw erreur("le fichier « $chemin » n’existe pas (ligne $ligne).")
                if (format == "json") lireJson(chemin) else lireCsv(chemin)
            }
            "liste" -> {
                val fiches = entree(0) as? List<*> ?: throw erreur("« en tableau de » attend une liste de fiches (ligne $ligne).")
                fiches.map { f -> colonnes.associate { it.nom to (f as? Map<*, *>)?.get(it.fiche) } }
            }
            "filtre" -> {
                val test = LecteurPlanHumalis().test(plan.opt("test"))
                s().filter { evaluerTest(test, it, v, emptyList(), 0, null) }
            }
            "tri" -> {
                val cles = tableauJson(plan.optJSONArray("cles")).map { val c = it as JSONObject; Triple(c.optString("colonne"), c.optString("type"), c.optBoolean("decroissant")) }
                s().withIndex().sortedWith { a, b ->
                    var resultat = 0
                    for ((colonne, type, decroissant) in cles) {
                        val x = a.value[colonne]
                        val y = b.value[colonne]
                        var c = comparerValeursTableauHumalis(x, y, type)
                        if (decroissant && x != null && y != null) c = -c
                        if (c != 0) { resultat = c; break }
                    }
                    if (resultat != 0) resultat else a.index.compareTo(b.index)
                }.map { it.value }
            }
            "premiers" -> s().take(maxOf(0, entierLoinDeZeroTableauHumalis(nombreTableauHumalis(entree(0))).toInt()))
            "colonnes" -> s().map { projeter(it) }
            "renommer" -> {
                val ancien = plan.optString("ancien")
                val nouveau = plan.optString("nouveau")
                s().map { l -> colonnes.associate { it.nom to if (it.nom == nouveau) l[ancien] else l[it.nom] } }
            }
            "calculs" -> {
                // Une colonne après l'autre : la suivante lit la précédente, et les fenêtres voient tout le tableau.
                var courantes = s()
                for (calcul in calculsTableauHumalis(plan.optJSONArray("calculs"))) {
                    val fenetres = calcul.fenetres.map { fenetre(it, courantes, v) }
                    courantes = courantes.mapIndexed { i, l -> l + (calcul.nom to evaluer(calcul.valeur, l, v, emptyList(), i, fenetres)) }
                }
                courantes.map { projeter(it) }
            }
            "resume" -> resume(s(), v)
            "joindre" -> jointure(s(), autre!!.lignes())
            "sansManquants" -> {
                val noms = tableauJson(plan.optJSONArray("noms")).map { it as String }
                s().filter { l -> noms.all { l[it] != null } }
            }
            "remplir" -> {
                val nom = plan.optString("colonne")
                s().map { l -> if (l[nom] == null) l + (nom to v.firstOrNull()) else l }
            }
            "statistiques" -> statistiques(s())
            "croise" -> croise(s(), v)
            "sql" -> throw erreur("« requete sql » demande DuckDB (ligne $ligne).")
            else -> throw erreur("opération de tableau inconnue : $op")
        }
    }

    // ─── Les fichiers ────────────────────────────────────────────────────

    private fun lireCsv(chemin: String): List<Map<String, Any?>> {
        val texte = File(chemin).readText(Charsets.UTF_8)
        var premiere = texte.removePrefix("﻿")
        premiere.indexOfFirst { it == '\n' || it == '\r' }.let { if (it >= 0) premiere = premiere.substring(0, it) }
        val separateur = plan.optString("separateur").firstOrNull() ?: devinerSeparateurTableauHumalis(premiere)
        val virgule = plan.optBoolean("virguleDecimale") || separateur == ';'
        val sansEntete = plan.optBoolean("sansEntete")
        val fichier: List<Pair<String, String>> = if (sansEntete) {
            val n = decouperCsvTableauHumalis(premiere, separateur, 1).firstOrNull()?.size ?: 0
            (0 until n).map { "colonne_${'$'}{it + 1}" to "colonne_${'$'}{it + 1}" }
        } else {
            val pris = mutableSetOf<String>()
            (decouperCsvTableauHumalis(premiere, separateur, 1).firstOrNull() ?: emptyList()).mapIndexed { i, brut -> brut to nomDeColonneTableauHumalis(brut, i + 1, pris) }
        }
        val rangs = colonnes.map { c ->
            val i = fichier.indexOfFirst { if (c.source != null) it.first == c.source else it.second == c.nom }
            if (i < 0) throw erreur("le fichier « $chemin » n’a pas de colonne « ${'$'}{c.source ?: c.nom} » (ligne $ligne).")
            i
        }
        val toutes = decouperCsvTableauHumalis(texte, separateur, Int.MAX_VALUE)
        val donnees = if (sansEntete) toutes else toutes.drop(1)
        return donnees.mapIndexed { n, cases ->
            colonnes.withIndex().associate { (i, c) ->
                c.nom to valeurDeCaseTableauHumalis(cases.getOrElse(rangs[i]) { "" }, c.type, virgule,
                    "le fichier « $chemin », à sa ligne ${'$'}{n + if (sansEntete) 1 else 2}, colonne « ${'$'}{c.nom} »", ligne)
            }
        }
    }

    private fun lireJson(chemin: String): List<Map<String, Any?>> {
        val texte = File(chemin).readText(Charsets.UTF_8).removePrefix("﻿")
        val parLignes = chemin.lowercase().endsWith(".jsonl") || chemin.lowercase().endsWith(".ndjson")
        val objets: List<Any?> = if (parLignes) texte.split(Regex("\r?\n")).filter { it.isNotBlank() }.map { JSONTokener(it).nextValue() }
        else (JSONTokener(texte).nextValue() as? JSONArray)?.let { tableauJson(it) } ?: throw erreur("le fichier « $chemin » n’est pas une liste d’objets JSON (ligne $ligne).")
        return objets.mapIndexed { n, objet ->
            colonnes.associate { c ->
                val x = (objet as? JSONObject)?.opt(c.source ?: c.nom)
                val ou = "le fichier « $chemin », à son objet ${'$'}{n + 1}, colonne « ${'$'}{c.nom} »"
                c.nom to when {
                    x == null || x == JSONObject.NULL -> null
                    c.type == "texte" -> if (x is Number) texteNombreJsHumalis(x.toDouble()) else x.toString()
                    c.type == "entier" || c.type == "nombre" -> {
                        if (x !is Number || (c.type == "entier" && x.toDouble() != Math.rint(x.toDouble()))) {
                            throw erreur("$ou : ${'$'}{jsonDeTableauHumalis(x)} n’est pas ${'$'}{if (c.type == "entier") "un nombre entier" else "un nombre"}.")
                        }
                        x.toDouble()
                    }
                    c.type == "booleen" -> x as? Boolean ?: throw erreur("$ou : ${'$'}{jsonDeTableauHumalis(x)} n’est pas un booléen.")
                    c.type == "decimal" -> {
                        val texte = when (x) { is String -> x; is Boolean -> throw erreur("$ou : ${'$'}{jsonDeTableauHumalis(x)} n’est pas un nombre décimal."); is Number -> texteNombreJsHumalis(x.toDouble()); else -> throw erreur("$ou : ${'$'}{jsonDeTableauHumalis(x)} n’est pas un nombre décimal.") }
                        valeurDeCaseTableauHumalis(texte, "decimal", false, ou, ligne)
                    }
                    else -> valeurDeCaseTableauHumalis(x.toString(), "date", false, ou, ligne)
                }
            }
        }
    }

    // ─── Résumé, jointure, statistiques, tableau croisé ──────────────────

    private fun groupes(lignes: List<Map<String, Any?>>, cles: List<CalculTableauHumalis>, v: List<Any?>): List<Pair<List<Any?>, List<Map<String, Any?>>>> {
        if (cles.isEmpty()) return listOf(emptyList<Any?>() to lignes)
        val parCle = LinkedHashMap<String, Pair<List<Any?>, MutableList<Map<String, Any?>>>>()
        for (l in lignes) {
            val valeurs = cles.map { evaluer(it.valeur, l, v, emptyList(), 0, emptyList()) }
            parCle.getOrPut(valeurs.joinToString("\u001F") { cleDeValeurTableauHumalis(it) }) { valeurs to mutableListOf() }.second.add(l)
        }
        return parCle.values.toList()
    }

    private fun resume(lignes: List<Map<String, Any?>>, v: List<Any?>): List<Map<String, Any?>> {
        val cles = calculsTableauHumalis(plan.optJSONArray("cles"))
        val calculs = calculsTableauHumalis(plan.optJSONArray("calculs"))
        val sortie = groupes(lignes, cles, v).map { (valeurs, groupe) ->
            val l = LinkedHashMap<String, Any?>()
            cles.forEachIndexed { i, c -> l[c.nom] = valeurs[i] }
            for (c in calculs) l[c.nom] = evaluer(c.valeur, emptyMap(), v, groupe, 0, emptyList())
            l as Map<String, Any?>
        }
        if (plan.optBoolean("parFrequence") && calculs.isNotEmpty()) {
            // Du plus fréquent au moins fréquent, à égalité dans l'ordre d'apparition.
            val nom = calculs[0].nom
            return sortie.withIndex().sortedWith { a, b ->
                val x = nombreTableauHumalis(a.value[nom])
                val y = nombreTableauHumalis(b.value[nom])
                if (x != y) y.compareTo(x) else a.index.compareTo(b.index)
            }.map { it.value }
        }
        return sortie
    }

    private fun jointure(gauche: List<Map<String, Any?>>, droite: List<Map<String, Any?>>): List<Map<String, Any?>> {
        val paires = tableauJson(plan.optJSONArray("paires")).map { val p = it as JSONArray; p.getString(0) to p.getString(1) }
        val reliant = plan.optBoolean("reliant")
        val sorte = plan.optString("jointure", "interne")
        fun cle(l: Map<String, Any?>, aGauche: Boolean): String? {
            val valeurs = paires.map { l[if (aGauche) it.first else it.second] }
            return if (valeurs.any { it == null }) null else valeurs.joinToString("\u001F") { cleDeValeurTableauHumalis(it) }
        }
        val index = HashMap<String, MutableList<Int>>()
        droite.forEachIndexed { i, l -> cle(l, false)?.let { index.getOrPut(it) { mutableListOf() }.add(i) } }
        val partagees = if (reliant) emptySet() else paires.map { it.first }.toSet()
        val nomsGauche = source!!.colonnes.map { it.nom }.toSet()
        fun assembler(a: Map<String, Any?>?, b: Map<String, Any?>?): Map<String, Any?> = colonnes.associate { c ->
            val nom = c.nom
            if (nom in partagees) nom to (a?.get(nom) ?: b?.get(nom))
            else {
                val deGauche = if (a != null) a.containsKey(nom) else nom in nomsGauche || !(b != null && b.containsKey(nom))
                nom to (if (deGauche) a?.get(nom) else b?.get(nom))
            }
        }
        val sortie = mutableListOf<Map<String, Any?>>()
        val vues = HashSet<Int>()
        for (a in gauche) {
            val trouvees = cle(a, true)?.let { index[it] }
            if (trouvees != null) for (i in trouvees) { vues.add(i); sortie.add(assembler(a, droite[i])) }
            else if (sorte != "interne") sortie.add(assembler(a, null))
        }
        if (sorte == "complete") droite.forEachIndexed { i, b -> if (i !in vues) sortie.add(assembler(null, b)) }
        return sortie
    }

    private fun statistiques(lignes: List<Map<String, Any?>>): List<Map<String, Any?>> =
        tableauJson(plan.optJSONArray("mesurees")).map { brut ->
            val nom = brut as String
            val valeurs = lignes.mapNotNull { l -> l[nom]?.let { if (it is BigDecimal) it.toPlainString().toDouble() else it } }
            val nombres = valeurs.map { nombreTableauHumalis(it) }
            linkedMapOf(
                "colonne" to nom, "nombre" to valeurs.size.toDouble(), "manquants" to (lignes.size - valeurs.size).toDouble(),
                "minimum" to agregerTableauHumalis("minimum", valeurs, false), "maximum" to agregerTableauHumalis("maximum", valeurs, false),
                "moyenne" to agregerTableauHumalis("moyenne", valeurs, false), "ecart_type" to agregerTableauHumalis("ecartType", valeurs, false),
                "premier_quartile" to (if (nombres.isEmpty()) null else quantileTableauHumalis(nombres, 0.25)), "mediane" to agregerTableauHumalis("mediane", valeurs, false),
                "troisieme_quartile" to (if (nombres.isEmpty()) null else quantileTableauHumalis(nombres, 0.75)),
            )
        }

    /** Un tableau croisé : une colonne par valeur de la seconde clé (triées, l'ordre français pour des textes). */
    private fun croise(lignes: List<Map<String, Any?>>, v: List<Any?>): List<Map<String, Any?>> {
        val lignesCle = calculsTableauHumalis(listOf(plan.opt("lignes")))[0]
        val entetesCle = calculsTableauHumalis(listOf(plan.opt("entetes")))[0]
        val calcul = calculsTableauHumalis(listOf(plan.opt("calcul")))[0]
        val typeEntetes = plan.optJSONObject("entetes")?.optString("type", "texte") ?: "texte"
        val typeCalcul = plan.optJSONObject("calcul")?.optString("type", "nombre") ?: "nombre"
        val vus = HashSet<String>()
        val distinctes = mutableListOf<Any?>()
        for (l in lignes) {
            val x = evaluer(entetesCle.valeur, l, v, emptyList(), 0, emptyList())
            if (x != null && vus.add(cleDeValeurTableauHumalis(x))) distinctes.add(x)
        }
        val triees = distinctes.sortedWith { a, b -> comparerValeursTableauHumalis(a, b, typeEntetes) }
        colonnes = listOf(colonnes[0]) + triees.map { x -> val nom = nomDEnTeteTableauHumalis(x); ColonneTableauHumalis(nom, typeCalcul, nom, null) }
        return groupes(lignes, listOf(lignesCle), v).map { (valeurs, groupe) ->
            val l = LinkedHashMap<String, Any?>()
            l[lignesCle.nom] = valeurs[0]
            for (x in triees) {
                val dedans = groupe.filter { egalesTableauHumalis(evaluer(entetesCle.valeur, it, v, emptyList(), 0, emptyList()), x) }
                l[nomDEnTeteTableauHumalis(x)] = if (dedans.isEmpty()) null else evaluer(calcul.valeur, emptyMap(), v, dedans, 0, emptyList())
            }
            l as Map<String, Any?>
        }
    }

    /** Les colonnes d'un tableau croisé viennent des données : son calcul les donne. */
    fun colonnesFinales(): List<ColonneTableauHumalis> {
        if (op == "croise") lignes()
        return colonnes
    }

    // ─── Les expressions ─────────────────────────────────────────────────

    /** Une expression sur la ligne « l » (ou le groupe « g » d'un résumé) ; « f[k][i] » : la k-ième fenêtre de la ligne i. */
    private fun evaluer(e: ExpressionTableauHumalis, l: Map<String, Any?>, v: List<Any?>, g: List<Map<String, Any?>>, i: Int, f: List<List<Any?>>?): Any? = when (e) {
        is ExpressionTableauHumalis.Colonne -> l[e.nom]
        is ExpressionTableauHumalis.Valeur -> v.getOrNull(e.rang)
        is ExpressionTableauHumalis.Calcul -> calculLigneTableauHumalis(e.operateur, evaluer(e.gauche, l, v, g, i, f), evaluer(e.droite, l, v, g, i, f), ligne)
        is ExpressionTableauHumalis.Fonction -> fonctionLigneTableauHumalis(e.nom, e.arguments.map { evaluer(it, l, v, g, i, f) }, e.chiffres, ligne)
        is ExpressionTableauHumalis.Test -> evaluerTest(e.test, l, v, g, i, f)
        is ExpressionTableauHumalis.Decalage -> decalerLigneTableauHumalis(evaluer(e.date, l, v, g, i, f), evaluer(e.nombre, l, v, g, i, f), e.unite, e.signe)
        is ExpressionTableauHumalis.Agregat ->
            if (e.lignes) g.size.toDouble() else agregerTableauHumalis(e.operation, g.map { evaluer(e.valeur!!, it, v, emptyList(), 0, null) }, e.decimal)
        is ExpressionTableauHumalis.Fenetre -> f?.get(e.rang)?.get(i)
    }

    private fun evaluerTest(t: TestTableauHumalis, l: Map<String, Any?>, v: List<Any?>, g: List<Map<String, Any?>>, i: Int, f: List<List<Any?>>?): Boolean = when (t) {
        is TestTableauHumalis.Et -> evaluerTest(t.gauche, l, v, g, i, f) && evaluerTest(t.droite, l, v, g, i, f)
        is TestTableauHumalis.Ou -> evaluerTest(t.gauche, l, v, g, i, f) || evaluerTest(t.droite, l, v, g, i, f)
        is TestTableauHumalis.Comparaison -> {
            val resultat = compareLigneTableauHumalis(t.operateur, evaluer(t.gauche, l, v, g, i, f), t.droite?.let { evaluer(it, l, v, g, i, f) })
            if (t.negation) !resultat else resultat
        }
    }

    /** Une fenêtre : sa valeur pour chaque ligne, dans l'ordre du tableau, groupe par groupe. */
    private fun fenetre(w: FenetreTableauHumalis, lignes: List<Map<String, Any?>>, v: List<Any?>): List<Any?> {
        val sortie = MutableList<Any?>(lignes.size) { null }
        val groupes = LinkedHashMap<String, MutableList<Int>>()
        lignes.forEachIndexed { i, l ->
            groupes.getOrPut(w.partition.joinToString("\u001F") { cleDeValeurTableauHumalis(evaluer(it, l, v, emptyList(), 0, null)) }) { mutableListOf() }.add(i)
        }
        for (indices in groupes.values) {
            val valeurs = indices.map { evaluer(w.valeur, lignes[it], v, emptyList(), 0, null) }
            val n = valeurs.size
            when (w.operation) {
                "cumul" -> {
                    var somme: Any? = if (w.type == "decimal") BigDecimal.ZERO else 0.0
                    var vu = false
                    valeurs.forEachIndexed { k, x ->
                        if (x != null) { somme = calculLigneTableauHumalis("+", somme, x, ligne); vu = true }
                        sortie[indices[k]] = if (vu) somme else null
                    }
                }
                "precedent" -> for (k in 0 until n) sortie[indices[k]] = if (k > 0) valeurs[k - 1] else null
                "suivant" -> for (k in 0 until n) sortie[indices[k]] = if (k < n - 1) valeurs[k + 1] else null
                "moyenneGlissante" -> for (k in 0 until n) sortie[indices[k]] = agregerTableauHumalis("moyenne", valeurs.subList(maxOf(0, k - w.lignes + 1), k + 1), w.type == "decimal")
                "rang" -> {
                    // Le rang de compétition (1, 1, 3…) : les égaux ont le même, les manques viennent à la fin.
                    val ordre = (0 until n).sortedWith { a, b ->
                        var c = comparerValeursTableauHumalis(valeurs[a], valeurs[b], w.type)
                        if (w.decroissant && valeurs[a] != null && valeurs[b] != null) c = -c
                        if (c != 0) c else a.compareTo(b)
                    }
                    var rang = 0
                    ordre.forEachIndexed { position, k ->
                        if (position == 0 || comparerValeursTableauHumalis(valeurs[ordre[position - 1]], valeurs[k], w.type) != 0) rang = position + 1
                        sortie[indices[k]] = rang.toDouble()
                    }
                }
            }
        }
        return sortie
    }

    // ─── Afficher et écrire ──────────────────────────────────────────────

    /** « afficher t » : les 20 premières lignes en colonnes, et le nombre de lignes (comme le programme Node). */
    fun enTexte(): String {
        val toutes = lignes()
        val cols = colonnesFinales()
        val lignes = toutes.take(20)
        val noms = cols.map { it.nom }
        fun ecrire(x: Any?): String = when (x) {
            null -> ""
            is Boolean -> if (x) "vrai" else "faux"
            is Double -> texteNombreJsHumalis(x)
            is BigDecimal -> formaterDecimalHumalis(x)
            else -> x.toString()
        }
        val cases = listOf(noms) + lignes.map { l -> noms.map { ecrire(l[it]) } }
        val largeurs = noms.indices.map { i -> cases.maxOf { it[i].codePointCount(0, it[i].length) } }
        val nombres = cols.map { it.type == "nombre" || it.type == "entier" || it.type == "decimal" }
        fun rangee(r: List<String>): String = r.mapIndexed { i, x ->
            val marge = " ".repeat(largeurs[i] - x.codePointCount(0, x.length))
            if (nombres[i]) marge + x else x + marge
        }.joinToString("  ").trimEnd(' ')
        val sortie = mutableListOf(rangee(cases[0]), largeurs.joinToString("  ") { "─".repeat(it) })
        cases.drop(1).forEach { sortie.add(rangee(it)) }
        val total = toutes.size
        sortie.add(if (total > lignes.size) "… $total lignes en tout" else "$total" + if (total > 1) " lignes" else " ligne")
        return sortie.joinToString("\n")
    }

    /** « ecrire t dans le fichier "x.csv" » : CSV (« ; » et virgule décimale), JSON (une ligne par objet), JSON par lignes. */
    fun ecrire(chemin: String) {
        val bas = chemin.lowercase()
        val format = when {
            bas.endsWith(".parquet") -> "parquet"
            bas.endsWith(".jsonl") || bas.endsWith(".ndjson") -> "jsonl"
            bas.endsWith(".json") -> "json"
            bas.endsWith(".csv") || bas.endsWith(".txt") -> "csv"
            else -> throw erreur("« ecrire … dans le fichier » : un tableau s’écrit dans un fichier .csv, .json, .jsonl ou .parquet (« $chemin »).")
        }
        if (format == "parquet") throw erreur("« ecrire … dans le fichier » : écrire un fichier Parquet demande DuckDB.")
        val toutes = lignes()
        val noms = colonnesFinales().map { it.nom }
        val texte = StringBuilder()
        if (format == "csv") {
            texte.append(noms.joinToString(";") { caseCsvTableauHumalis(it) }).append('\n')
            for (l in toutes) texte.append(noms.joinToString(";") { caseCsvTableauHumalis(l[it]) }).append('\n')
        } else {
            toutes.forEachIndexed { i, l ->
                val objet = "{" + noms.joinToString(",") { jsonTexteTableauHumalis(it) + ":" + jsonValeurTableauHumalis(l[it]) } + "}"
                if (format == "jsonl") texte.append(objet).append('\n') else texte.append(if (i == 0) "[\n " else ",\n ").append(objet)
            }
            if (format == "json") texte.append(if (toutes.isEmpty()) "[]\n" else "\n]\n")
        }
        try { File(chemin).writeText(texte.toString(), Charsets.UTF_8) } catch (e: Exception) { throw erreur("« ecrire … dans le fichier » : impossible d'écrire « $chemin ».") }
    }
}

// ─── Les calculs sur une ligne (les mêmes règles que le programme Node) ──

private val joursTableauHumalis = listOf("dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi")

private fun dateTableauHumalis(d: String): LocalDate {
    val p = d.split("-").map { it.toIntOrNull() ?: 0 }
    return LocalDate.of(p.getOrElse(0) { 0 }, p.getOrElse(1) { 1 }, p.getOrElse(2) { 1 })
}

/** Un nombre d'une valeur : un Double, un décimal par son texte. */
fun nombreTableauHumalis(x: Any?): Double = when (x) {
    is BigDecimal -> x.toPlainString().toDouble()
    is Number -> x.toDouble()
    is Boolean -> if (x) 1.0 else 0.0
    is String -> x.toDoubleOrNull() ?: Double.NaN
    else -> 0.0
}

/** L'arrondi d'un nombre en entier, un demi loin de zéro. */
fun entierLoinDeZeroTableauHumalis(x: Double): Double = Math.signum(x) * arrondiPositifTableauHumalis(Math.abs(x))

/** Un demi s'éloigne de zéro, comme Math.round de JavaScript sur une valeur positive. */
private fun arrondiPositifTableauHumalis(y: Double): Double {
    val bas = Math.floor(y)
    return if (y - bas >= 0.5) bas + 1 else bas
}

fun calculLigneTableauHumalis(operateur: String, a: Any?, b: Any?, ligne: Int): Any? {
    if (a == null || b == null) return null
    if (a is BigDecimal || b is BigDecimal) {
        val x = enDecimalHumalis(a)
        val y = enDecimalHumalis(b)
        return when (operateur) {
            "+" -> additionDecimaleHumalis(x, y)
            "-" -> soustractionDecimaleHumalis(x, y)
            "*" -> produitDecimalHumalis(x, y)
            else -> {
                if (y.signum() == 0) throw ErreurHumalis("division par zéro (ligne $ligne).")
                divisionDecimaleHumalis(x, y)
            }
        }
    }
    val x = nombreTableauHumalis(a)
    val y = nombreTableauHumalis(b)
    return when (operateur) {
        "+" -> x + y
        "-" -> x - y
        "*" -> x * y
        else -> {
            if (y == 0.0) throw ErreurHumalis("division par zéro (ligne $ligne).")
            x / y
        }
    }
}

fun fonctionLigneTableauHumalis(nom: String, a: List<Any?>, chiffres: Int, ligne: Int): Any? {
    if (a.any { it == null }) return null
    val x = a[0]
    val texte = x as? String ?: texteJsTableauHumalis(x)
    return when (nom) {
        "annee" -> texte.take(4).toDouble()
        "mois" -> texte.substring(5, 7).toDouble()
        "jourDuMois" -> texte.substring(8, 10).toDouble()
        "jourDeLaSemaine" -> joursTableauHumalis[dateTableauHumalis(texte).dayOfWeek.value % 7]
        "debutSemaine" -> { val d = dateTableauHumalis(texte); d.minusDays(((d.dayOfWeek.value % 7 + 6) % 7).toLong()).toString() }
        "debutMois" -> texte.take(8) + "01"
        "debutAnnee" -> texte.take(5) + "01-01"
        "arrondi" -> {
            val facteur = Math.pow(10.0, chiffres.toDouble())
            val n = nombreTableauHumalis(x)
            Math.signum(n) * arrondiPositifTableauHumalis(Math.abs(n) * facteur) / facteur
        }
        "majuscules" -> texte.uppercase(Locale.FRENCH)
        "minuscules" -> texte.lowercase(Locale.FRENCH)
        "longueur" -> texte.codePointCount(0, texte.length).toDouble()
        "valeurAbsolue" -> Math.abs(nombreTableauHumalis(x))
        "arrondiInferieur" -> Math.floor(nombreTableauHumalis(x))
        "arrondiSuperieur" -> Math.ceil(nombreTableauHumalis(x))
        "puissance" -> Math.pow(nombreTableauHumalis(x), nombreTableauHumalis(a[1]))
        "racine" -> {
            if (nombreTableauHumalis(x) < 0) throw ErreurHumalis("la racine d'un nombre négatif n'existe pas (ligne $ligne).")
            Math.sqrt(nombreTableauHumalis(x))
        }
        "reste" -> {
            if (nombreTableauHumalis(a[1]) == 0.0) throw ErreurHumalis("division par zéro (ligne $ligne).")
            nombreTableauHumalis(x) % nombreTableauHumalis(a[1])
        }
        "quotient" -> {
            if (nombreTableauHumalis(a[1]) == 0.0) throw ErreurHumalis("division par zéro (ligne $ligne).")
            val q = nombreTableauHumalis(x) / nombreTableauHumalis(a[1])
            if (q < 0) Math.ceil(q) else Math.floor(q)
        }
        "enDecimal" -> enDecimalHumalis(x)
        "enNombre" -> if (x is BigDecimal) x.toPlainString().toDouble() else x
        else -> throw ErreurHumalis("fonction de ligne inconnue : $nom")
    }
}

fun decalerLigneTableauHumalis(d: Any?, n: Any?, unite: String, signe: Int): Any? {
    if (d !is String || n == null) return null
    val pas = entierArrondiTableauHumalis(nombreTableauHumalis(n)) * signe
    val date = dateTableauHumalis(d)
    // Le jour reste le même, ramené au dernier jour du mois s'il n'existe pas (31 janvier + 1 mois → 28 février).
    return when (unite) {
        "mois" -> date.plusMonths(pas).toString()
        "semaines" -> date.plusDays(pas * 7).toString()
        else -> date.plusDays(pas).toString()
    }
}

private fun entierArrondiTableauHumalis(x: Double): Long = entierLoinDeZeroTableauHumalis(x).toLong()

/** Deux valeurs égales au sens d'une ligne : la valeur exacte pour deux décimaux. */
fun egalesTableauHumalis(a: Any?, b: Any?): Boolean {
    if (a is BigDecimal && b is BigDecimal) return a.compareTo(b) == 0
    return a == b
}

/** « est » et « est different de » comparent aussi les manques ; une autre comparaison avec un manque est fausse. */
fun compareLigneTableauHumalis(operateur: String, a: Any?, b: Any?): Boolean {
    when (operateur) {
        "egal" -> return egalesTableauHumalis(a, b)
        "different" -> return !egalesTableauHumalis(a, b)
        "rien" -> return a == null
        "vide" -> return a == ""
        "vrai" -> return a == true
        "faux" -> return a == false
    }
    if (a == null || b == null) return false
    if (operateur == "contient" || operateur == "commencePar" || operateur == "finitPar") {
        val x = texteJsTableauHumalis(a)
        val y = texteJsTableauHumalis(b)
        return when (operateur) { "contient" -> x.contains(y); "commencePar" -> x.startsWith(y); else -> x.endsWith(y) }
    }
    val c = comparerValeursTableauHumalis(a, b, "")
    return when (operateur) {
        "inferieur" -> c < 0
        "superieur" -> c > 0
        "inferieurOuEgal" -> c <= 0
        "superieurOuEgal" -> c >= 0
        else -> false
    }
}

/**
 * Un calcul sur un groupe : les manques sont ignorés ; une somme sans valeur vaut 0, les autres calculs rien.
 * « decimal » : des décimaux, calculés exactement (la somme d'abord, puis la règle de Humalis).
 */
fun agregerTableauHumalis(operation: String, valeurs: List<Any?>, decimal: Boolean): Any? {
    val presentes = valeurs.filterNotNull()
    if (operation == "nombre") return presentes.size.toDouble()
    if (decimal) {
        val d = presentes.map { enDecimalHumalis(it) }
        if (operation == "somme") return agregatDecimalHumalis(d, "somme")
        return if (d.isEmpty()) null else agregatDecimalHumalis(d, operation)
    }
    if (operation == "somme") {
        var s = 0.0
        for (x in presentes) s += nombreTableauHumalis(x)
        return s
    }
    if (presentes.isEmpty()) return null
    return when (operation) {
        "moyenne" -> {
            var s = 0.0
            for (x in presentes) s += nombreTableauHumalis(x)
            s / presentes.size
        }
        "minimum", "maximum" -> {
            var extreme = presentes[0]
            for (x in presentes.drop(1)) {
                val c = comparerValeursTableauHumalis(x, extreme, "")
                if (if (operation == "minimum") c < 0 else c > 0) extreme = x
            }
            extreme
        }
        "mediane" -> quantileTableauHumalis(presentes.map { nombreTableauHumalis(it) }, 0.5)
        "ecartType" -> {
            // L'algorithme de Welford, comme stddev_pop de DuckDB et le programme Node.
            var n = 0.0
            var moyenne = 0.0
            var m2 = 0.0
            for (x in presentes.map { nombreTableauHumalis(it) }) {
                n += 1
                val ecart = x - moyenne
                moyenne += ecart / n
                m2 += ecart * (x - moyenne)
            }
            Math.sqrt(m2 / n)
        }
        else -> throw ErreurHumalis("calcul inconnu : $operation")
    }
}

/** Le quantile continu (interpolation linéaire), lo × (1 - d) + hi × d, comme quantile_cont et le programme Node. */
fun quantileTableauHumalis(valeurs: List<Double>, q: Double): Double {
    val tries = valeurs.sorted()
    val position = (tries.size - 1) * q
    val bas = Math.floor(position).toInt()
    val haut = Math.ceil(position).toInt()
    val d = position - bas
    return if (bas == haut) tries[bas] else tries[bas] * (1 - d) + tries[haut] * d
}

/**
 * L'ordre français de CLDR, celui d'ICU (JavaScript, Android), n'a aucune règle propre : c'est l'ordre racine, les
 * accents lus de gauche à droite (cote, coté, côte, côté). Le collateur français du JDK lit les accents à rebours
 * (l'ancien usage : côte avant coté) : on prend donc l'ordre racine, le même partout.
 */
private val ordreFrancaisTableauHumalis: Collator = Collator.getInstance(Locale.ROOT)

/** Un texte comme JavaScript l'écrit (String(x)) : un nombre par ses chiffres, un décimal comme il s'affiche. */
fun texteJsTableauHumalis(x: Any?): String = when (x) {
    null -> ""
    is Double -> texteNombreJsHumalis(x)
    is BigDecimal -> formaterDecimalHumalis(x)
    is Boolean -> if (x) "true" else "false"
    else -> x.toString()
}

/**
 * L'ordre d'un tri : les textes d'une colonne de textes dans l'ordre français ; les autres textes (des dates) dans
 * l'ordre de leurs unités UTF-16, comme « < » en JavaScript ; les manques à la fin dans les deux sens.
 */
fun comparerValeursTableauHumalis(a: Any?, b: Any?, type: String): Int {
    if (a == null || b == null) return if (a == null && b == null) 0 else if (a == null) 1 else -1
    if (a is String && b is String) return if (type == "texte") Integer.signum(ordreFrancaisTableauHumalis.compare(a, b)) else Integer.signum(a.compareTo(b))
    if (a is BigDecimal && b is BigDecimal) return a.compareTo(b)
    if (a is Boolean && b is Boolean) return a.compareTo(b)
    val x = nombreTableauHumalis(a)
    val y = nombreTableauHumalis(b)
    return if (x < y) -1 else if (x > y) 1 else 0
}

/** La clé d'une valeur dans un groupe ou une jointure : un décimal par sa valeur (0,10 = 0,1). */
fun cleDeValeurTableauHumalis(x: Any?): String = when (x) {
    null -> "r"
    is Boolean -> if (x) "v" else "f"
    is Double -> "n" + texteNombreJsHumalis(x)
    is BigDecimal -> "d" + x.stripTrailingZeros().toPlainString()
    is String -> "t$x"
    else -> "x$x"
}

/** Le nom d'une colonne d'un tableau croisé, tiré d'une valeur. */
fun nomDEnTeteTableauHumalis(x: Any?): String = when (x) {
    is Boolean -> if (x) "vrai" else "faux"
    else -> texteJsTableauHumalis(x)
}

// ─── Les fichiers : noms, séparateur, cases ──────────────────────────────

fun formatDuCheminTableauHumalis(chemin: String): String {
    val bas = chemin.lowercase()
    return when {
        bas.endsWith(".csv") || bas.endsWith(".tsv") || bas.endsWith(".txt") -> "csv"
        bas.endsWith(".parquet") -> "parquet"
        bas.endsWith(".json") || bas.endsWith(".jsonl") || bas.endsWith(".ndjson") -> "json"
        else -> ""
    }
}

/** Un nom de colonne en nom Humalis, comme le compilateur (« Prix TTC (€) » → prix_ttc). */
fun nomDeColonneTableauHumalis(brut: String, rang: Int, pris: MutableSet<String>): String {
    var nom = Normalizer.normalize(brut, Normalizer.Form.NFD).replace(Regex("[̀-ͯ]"), "").lowercase(Locale.ROOT)
        .replace("œ", "oe").replace("æ", "ae").replace(Regex("[^a-z0-9_]+"), "_").replace(Regex("_+"), "_").trim('_')
    if (nom.isEmpty()) nom = "colonne_$rang"
    if (nom[0].isDigit()) nom = "c_$nom"
    var unique = nom
    var n = 2
    while (unique in pris) unique = "${'$'}{nom}_${'$'}{n++}"
    pris.add(unique)
    return unique
}

/** Le séparateur d'un CSV : le plus fréquent de la première ligne, hors guillemets (« ; » d'abord à égalité). */
fun devinerSeparateurTableauHumalis(premiere: String): Char {
    val comptes = linkedMapOf(';' to 0, ',' to 0, '\t' to 0, '|' to 0)
    var dansGuillemets = false
    for (c in premiere) {
        if (c == '"') dansGuillemets = !dansGuillemets
        else if (!dansGuillemets && c in comptes) comptes[c] = comptes[c]!! + 1
    }
    var meilleur = ';'
    for ((c, n) in comptes) if (n > comptes[meilleur]!!) meilleur = c
    return if (comptes[meilleur]!! > 0) meilleur else ','
}

/** Les cases d'un CSV, ligne par ligne (guillemets doublés, retours à la ligne dans les guillemets). */
fun decouperCsvTableauHumalis(texte: String, separateur: Char, maximum: Int): List<List<String>> {
    val lignes = mutableListOf<List<String>>()
    var ligne = mutableListOf<String>()
    val caseLue = StringBuilder()
    var dansGuillemets = false
    var i = if (texte.isNotEmpty() && texte[0] == '﻿') 1 else 0
    while (i < texte.length && lignes.size < maximum) {
        val c = texte[i]
        if (dansGuillemets) {
            if (c == '"' && i + 1 < texte.length && texte[i + 1] == '"') { caseLue.append('"'); i++ }
            else if (c == '"') dansGuillemets = false
            else caseLue.append(c)
        } else if (c == '"' && caseLue.isEmpty()) dansGuillemets = true
        else if (c == separateur) { ligne.add(caseLue.toString()); caseLue.setLength(0) }
        else if (c == '\n' || c == '\r') {
            if (c == '\r' && i + 1 < texte.length && texte[i + 1] == '\n') i++
            ligne.add(caseLue.toString())
            caseLue.setLength(0)
            if (!(ligne.size == 1 && ligne[0].isEmpty())) lignes.add(ligne)
            ligne = mutableListOf()
        } else caseLue.append(c)
        i++
    }
    if (lignes.size < maximum && (caseLue.isNotEmpty() || ligne.isNotEmpty())) {
        ligne.add(caseLue.toString())
        lignes.add(ligne)
    }
    return lignes
}

private val motifEntierTableauHumalis = Regex("[+-]?[0-9]+")
private val motifNombreTableauHumalis = Regex("[+-]?([0-9]+(\\.[0-9]*)?|\\.[0-9]+)([eE][+-]?[0-9]+)?")
private val motifDecimalVirguleTableauHumalis = Regex("[+-]?([0-9]+(,[0-9]*)?|,[0-9]+)")
private val motifDecimalPointTableauHumalis = Regex("[+-]?([0-9]+(\\.[0-9]*)?|\\.[0-9]+)")
private val motifDateTableauHumalis = Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}")

/** Une case lue dans un fichier, dans le type de sa colonne ; une case vide est un manque (un texte vide pour un texte). */
fun valeurDeCaseTableauHumalis(brute: String, type: String, virgule: Boolean, ou: String, ligne: Int): Any? {
    if (type == "texte") return brute
    val c = brute.trim()
    if (c.isEmpty()) return null
    fun refus(quoi: String) = ErreurHumalis("$ou : « $brute » n’est pas $quoi (ligne $ligne).")
    return when (type) {
        "entier" -> {
            val n = if (motifEntierTableauHumalis.matches(c)) c.toDoubleOrNull() else null
            if (n == null || Math.abs(n) > 9007199254740991.0) throw refus("un nombre entier")
            n
        }
        "nombre" -> {
            val texte = if (virgule) c.replace(',', '.') else c
            if (!motifNombreTableauHumalis.matches(texte) || (virgule && c.contains('.'))) throw refus("un nombre")
            texte.toDouble()
        }
        "decimal" -> {
            if (!(if (virgule) motifDecimalVirguleTableauHumalis else motifDecimalPointTableauHumalis).matches(c)) throw refus("un nombre décimal")
            var texte = c.replace(',', '.')
            if (texte.endsWith(".")) texte = texte.dropLast(1)
            if (texte.startsWith(".") || texte.startsWith("-.") || texte.startsWith("+.")) texte = texte.replaceFirst(".", "0.")
            enDecimalHumalis(texte)
        }
        "date" -> {
            val valide = motifDateTableauHumalis.matches(c) && try { LocalDate.parse(c).toString() == c } catch (e: Exception) { false }
            if (!valide) throw refus("une date (AAAA-MM-JJ)")
            c
        }
        "booleen" -> when (c.lowercase()) { "true" -> true; "false" -> false; else -> throw refus("un booléen (true ou false)") }
        else -> brute
    }
}

// ─── Les nombres et les textes écrits comme en JavaScript ────────────────

/**
 * Un nombre écrit comme JavaScript l'écrit (String(x)) : les chiffres les plus courts qui redonnent le nombre (le
 * décimal exact arrondi à 1, 2… 17 chiffres), puis la forme de JavaScript (1e+21, 1e-7, 0.000001, 100).
 */
fun texteNombreJsHumalis(x: Double): String {
    if (x.isNaN()) return "NaN"
    if (x.isInfinite()) return if (x < 0) "-Infinity" else "Infinity"
    if (x == 0.0) return "0"
    val exact = BigDecimal(Math.abs(x))
    var court = exact
    for (precision in 1..17) {
        val candidat = exact.round(MathContext(precision, RoundingMode.HALF_EVEN))
        if (candidat.toDouble() == Math.abs(x)) { court = candidat; break }
    }
    court = court.stripTrailingZeros()
    val chiffres = court.unscaledValue().toString()
    val k = chiffres.length
    val n = k - court.scale()
    val texte = when {
        n in k..21 -> chiffres + "0".repeat(n - k)
        n in 1..21 -> chiffres.substring(0, n) + "." + chiffres.substring(n)
        n in -5..0 -> "0." + "0".repeat(-n) + chiffres
        else -> {
            val e = n - 1
            (if (k == 1) chiffres else chiffres[0] + "." + chiffres.substring(1)) + "e" + (if (e >= 0) "+" else "-") + Math.abs(e)
        }
    }
    return if (x < 0) "-$texte" else texte
}

/** Un texte en JSON, échappé comme JSON.stringify. */
fun jsonTexteTableauHumalis(t: String): String {
    val sortie = StringBuilder("\"")
    for (c in t) {
        when (c) {
            '"' -> sortie.append("\\\"")
            '\\' -> sortie.append("\\\\")
            '\n' -> sortie.append("\\n")
            '\r' -> sortie.append("\\r")
            '\t' -> sortie.append("\\t")
            '\b' -> sortie.append("\\b")
            '\u000C' -> sortie.append("\\f")
            else -> if (c.code < 0x20) sortie.append(String.format("\\u%04x", c.code)) else sortie.append(c)
        }
    }
    return sortie.append('"').toString()
}

/** Une case d'un JSON écrit : un décimal en texte canonique (« "12.5" »), comme partout dans Humalis. */
fun jsonValeurTableauHumalis(x: Any?): String = when (x) {
    null -> "null"
    is Boolean -> if (x) "true" else "false"
    is Double -> if (x.isFinite()) texteNombreJsHumalis(x) else "null"
    is BigDecimal -> jsonTexteTableauHumalis(x.stripTrailingZeros().toPlainString().let { if (it == "-0") "0" else it })
    is String -> jsonTexteTableauHumalis(x)
    else -> jsonTexteTableauHumalis(x.toString())
}

/** Une valeur JSON lue (un message d'erreur la montre telle quelle). */
fun jsonDeTableauHumalis(x: Any?): String = when (x) {
    is String -> jsonTexteTableauHumalis(x)
    is Number -> texteNombreJsHumalis(x.toDouble())
    is Boolean -> if (x) "true" else "false"
    null -> "null"
    else -> if (x == JSONObject.NULL) "null" else x.toString()
}

/** Une case d'un CSV écrit : « ; » entre les cases, virgule décimale, guillemets si besoin. */
fun caseCsvTableauHumalis(x: Any?): String = when (x) {
    null -> ""
    is Double -> texteNombreJsHumalis(x).replaceFirst('.', ',')
    is BigDecimal -> x.stripTrailingZeros().toPlainString().replaceFirst('.', ',')
    is Boolean -> if (x) "true" else "false"
    else -> {
        val texte = x.toString()
        if (texte.any { it == ';' || it == '"' || it == '\r' || it == '\n' }) "\"" + texte.replace("\"", "\"\"") + "\"" else texte
    }
}
`;

/**
 * Les tableaux de données dans une page Android (D10) : le calcul hors du fil principal, les fichiers lus (joints à
 * l'application dans assets/, ou le fichier choisi), les lectures sûres de la page, et l'élément « tableau t par 50 ».
 * L'état d'un calcul est un EtatRequete, comme celui d'une requête (« bilan est en chargement », « erreur de bilan »).
 */
export const TABLEAUX_PAGE_KT = String.raw`
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Rien à montrer encore : un tableau d'entrée pas encore calculé, ou « lire tableau choisi » sans fichier choisi. */
class RienAMontrerHumalis : Exception("Rien à montrer.")

/** L'état de ce qui dépend de plusieurs calculs : une erreur d'abord, puis un chargement. */
fun reunirEtatsHumalis(etats: List<EtatRequete>): EtatRequete =
    etats.firstOrNull { it.statut == "erreur" } ?: etats.firstOrNull { it.statut == "chargement" } ?: EtatRequete()

/** Le tableau d'un calcul de la page, s'il est calculé. */
fun tableauPresentHumalis(t: Any?): DonneesTableauHumalis = t as? DonneesTableauHumalis ?: throw RienAMontrerHumalis()

/**
 * Le fichier que lit « lire tableau » dans une page : un fichier joint à l'application (assets/, sous le même nom, les
 * caractères autres que lettres, chiffres, « . », « _ » et « - » remplacés par « _ »), recopié une fois dans le cache
 * pour être lu comme un fichier ; ou le fichier choisi (sa copie locale).
 */
fun cheminTableauHumalis(v: Any?): Any? = when (v) {
    null -> throw RienAMontrerHumalis()
    is String -> {
        val nom = v.removePrefix("./").replace(Regex("[^A-Za-z0-9._-]"), "_")
        val copie = File(File(Appli.contexte.cacheDir, "humalis-donnees"), nom)
        try {
            if (!copie.exists()) {
                copie.parentFile?.mkdirs()
                Appli.contexte.assets.open(nom).use { entree -> copie.outputStream().use { entree.copyTo(it) } }
            }
            copie.absolutePath
        } catch (e: java.io.IOException) {
            v
        }
    }
    is Map<*, *> -> (v["chemin"] as? String) ?: throw RienAMontrerHumalis()
    else -> v
}

/** Calcule un tableau hors du fil principal : l'écran ne se fige pas ; ses lignes restent en mémoire. */
suspend fun calculerTableauHumalis(t: DonneesTableauHumalis): DonneesTableauHumalis = withContext(Dispatchers.Default) {
    t.lignes()
    t
}

/** Une lecture : « nombre de t », « t.prix », « somme de t.prix », « nombre de manquants de t.c », la fiche, la liste. */
fun DonneesTableauHumalis.lu(genre: String, colonne: String = "", operation: String = ""): Any? = when (genre) {
    "nombre" -> nombre().toDouble()
    "colonne" -> colonne(colonne)
    "agregat" -> agregat(operation, colonne)
    "manquants" -> manquants(colonne).toDouble()
    "fiche" -> premiereFiche()
    else -> enListe()
}

/** Une lecture dans la page : rien tant que le tableau se calcule (son erreur se lit par « erreur de »). */
fun lectureTableauHumalis(lire: () -> Any?): Any? = try { lire() } catch (e: Exception) { null }

/** Un tableau écrit dans la page (« tableau trier t par prix par 50 ») : null tant qu'il n'est pas prêt. */
fun tableauSurHumalis(construire: () -> DonneesTableauHumalis): DonneesTableauHumalis? = try { construire() } catch (e: Exception) { null }

/**
 * « tableau t par 50 » : une ligne d'en-têtes nommés par les colonnes, les nombres à droite, parPage lignes puis
 * « Voir plus » ; « Chargement… » le temps du calcul, et son erreur s'il en a une.
 */
@Composable
fun TableauDonneesHumalis(tableau: DonneesTableauHumalis?, etat: EtatRequete = EtatRequete(), parPage: Int) {
    var pages by remember(tableau) { mutableIntStateOf(1) }
    val estNombre = { c: ColonneTableauHumalis -> c.type in listOf("nombre", "entier", "decimal") }
    Column(Modifier.padding(vertical = 4.dp)) {
        val lignes = tableau?.let { t -> try { t.lignes() } catch (e: Exception) { null } }
        when {
            etat.statut == "erreur" -> Text(etat.message, color = MaterialTheme.colorScheme.error)
            tableau != null && lignes != null -> {
                val montrees = lignes.take(maxOf(1, pages) * parPage)
                // Chaque colonne à la largeur de son plus long texte (entre 64 et 260 dp) : toutes les lignes s'alignent.
                val largeurs = tableau.colonnes.map { c ->
                    val plusLong = maxOf(c.nom.length, montrees.maxOfOrNull { texte(it[c.nom]).length } ?: 0)
                    (plusLong * 9 + 16).coerceIn(64, 260).dp
                }
                Column(Modifier.horizontalScroll(rememberScrollState())) {
                    Row(Modifier.semantics { heading() }) {
                        tableau.colonnes.forEachIndexed { i, c -> Text(c.nom, Modifier.width(largeurs[i]).padding(4.dp), fontWeight = FontWeight.SemiBold, textAlign = if (estNombre(c)) TextAlign.End else TextAlign.Start) }
                    }
                    HorizontalDivider(Modifier.width(largeurs.fold(0.dp) { a, b -> a + b }))
                    for (ligne in montrees) {
                        Row {
                            tableau.colonnes.forEachIndexed { i, c -> Text(texte(ligne[c.nom]), Modifier.width(largeurs[i]).padding(4.dp), textAlign = if (estNombre(c)) TextAlign.End else TextAlign.Start) }
                        }
                    }
                }
                if (lignes.size > montrees.size) {
                    Text("${'$'}{texte(montrees.size.toDouble())} lignes sur ${'$'}{texte(lignes.size.toDouble())}", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    TextButton(onClick = { pages += 1 }) { Text("Voir plus") }
                }
            }
            etat.statut == "chargement" -> Row { CircularProgressIndicator(Modifier.width(20.dp)); Text("  Chargement…") }
        }
    }
}
`;
