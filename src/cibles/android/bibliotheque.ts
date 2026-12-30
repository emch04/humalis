/**
 * La petite bibliothèque recopiée dans chaque projet Android : ce que Kotlin
 * et Compose ne donnent pas tout fait (une valeur souple, le format français,
 * les messages, la session). Ce n'est pas un framework : du Kotlin lisible,
 * que l'on peut lire et changer.
 *
 * Les gabarits Kotlin s'écrivent `#{…}` ici (un `${…}` serait lu par
 * TypeScript) : `kotlin()` les remet en `${…}`.
 */

import { DATES_KOTLIN } from '../commun/dates.js';
import { ADRESSES_KT } from '../commun/adresses.js';
import { NOMS_DE_CHAMPS_KT } from '../commun/noms-de-champs.js';
import { REPONSES_KT } from '../commun/reponses-source.js';
import { DECIMAUX_OCTETS_KT } from './decimaux-octets.js';
import { MATHS_EXACTES_KT } from './maths-exactes.js';
import { ALGEBRE_KT } from './algebre.js';
import { STATISTIQUES_KT } from './statistiques.js';
import { FOURIER_KT } from './fourier.js';
import { EDO_KT } from './edo.js';
import { ICONE_DESSIN_KT } from './peindre-dessin.js';

/** Le paquet en tête du fichier, et les gabarits remis en Kotlin. */
export const kotlin = (paquet: string, code: string): string => code.replace(/#\{/g, '${').replace('package PAQUET', `package ${paquet}`);

export const VALEURS_KT = String.raw`// Produit par Humalis : les valeurs dont le type n'est connu qu'à l'exécution.
package PAQUET

import java.math.BigDecimal
import java.math.BigInteger
import java.math.MathContext
import java.math.RoundingMode
import java.nio.ByteBuffer
import java.nio.CharBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.CodingErrorAction
import java.text.Collator
import java.time.DateTimeException
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.ResolverStyle
import java.util.Locale
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener

/**
 * Une valeur Humalis est un texte (String), un nombre (Double, ou Long pour un
 * « nombre entier »), un décimal exact
 * (BigDecimal), des octets (ByteArray), vrai ou faux
 * (Boolean), une liste (List), une fiche ou une donnée du serveur (Map), ou
 * rien (null). Les listes et les fiches ne changent jamais sur place : on en
 * fait une nouvelle, et Compose voit le changement.
 */

/** Une erreur dite à la personne : le serveur a refusé, ou n'a pas répondu. */
class ErreurHumalis(val raison: String, val sansReseau: Boolean = false, /** Le statut d'une réponse refusée (« erreur.statut » : 401, 429…). */ val statut: Int? = null) : Exception(raison)

/** « erreur.statut » : le statut de la réponse refusée ; rien sans réponse, ou pour une autre erreur. */
fun statutDe(erreur: Throwable): Any? = (erreur as? ErreurHumalis)?.statut?.toDouble()

/** Le message d'une erreur rattrapée par « essayer » : celui d'un refus, sinon celui de l'outil qui a échoué. */
fun raisonDe(erreur: Exception): String = (erreur as? ErreurHumalis)?.raison ?: erreur.message ?: "Une erreur est survenue."

/** Un nombre écrit à la française (« 4,5 ») ou à l'anglaise ; 0 pour ce qui n'en est pas un. */
fun nombre(v: Any?): Double = when (v) {
    is Double -> v
    is Number -> v.toDouble()
    is String -> v.trim().replace(',', '.').toDoubleOrNull() ?: 0.0
    is Boolean -> if (v) 1.0 else 0.0
    else -> 0.0
}

/** Ce qui s'écrit dans un texte : « {x} ». */
fun texte(v: Any?): String = when (v) {
    null -> ""
    is String -> v
    is BigDecimal -> formaterDecimalHumalis(v)
    is ByteArray -> v.joinToString(", ") { octetNonSigne(it).toString() }
    is Long -> v.toString()
    is Number -> texteNombreJsHumalis(v.toDouble())
    is Boolean -> if (v) "vrai" else "faux"
    is List<*> -> v.joinToString(", ") { texte(it) }
    is EcritureHumalis -> v.enTexte()
    else -> ""
}

/** Une valeur qui sait s'écrire dans un texte (une formule du calcul symbolique, par exemple). */
interface EcritureHumalis {
    fun enTexte(): String
}

fun vrai(v: Any?): Boolean = when (v) {
    null -> false
    is Boolean -> v
    is Number -> v.toDouble() != 0.0
    is String -> v.isNotEmpty()
    else -> true
}

@Suppress("UNCHECKED_CAST")
fun liste(v: Any?): List<Any?> = (v as? List<Any?>) ?: emptyList()
/** « "Haute" valeur "haute" » : chaque valeur d'un choix, et ce que la personne lit. */
fun choixAvecEtiquettes(valeurs: Any?, etiquettes: Any?): List<Pair<String, String>> =
    liste(valeurs).mapIndexed { i, v -> texte(v) to texte(liste(etiquettes).getOrElse(i) { v }) }

/** Une suite paresseuse (« rend suite de … », « produire n ») : parcourue à la demande sans la matérialiser. */
fun suite(v: Any?): Sequence<Any?> = when (v) {
    is Sequence<*> -> v
    is Iterable<*> -> v.asSequence()
    else -> emptySequence()
}

/** « p.prix » : le champ d'une fiche ou d'une donnée ; rien si la valeur n'en a pas. */
fun champ(v: Any?, nom: String): Any? = (v as? Map<*, *>)?.get(nom)

fun fiche(vararg paires: Pair<String, Any?>): Map<String, Any?> = linkedMapOf(*paires)

/** « changer client.adresse.rue par … » : une nouvelle fiche, le reste gardé. */
fun avecChamp(v: Any?, chemin: List<String>, valeur: Any?): Any? {
    if (chemin.isEmpty()) return valeur
    val copie = LinkedHashMap<String, Any?>()
    (v as? Map<*, *>)?.forEach { (cle, x) -> copie[cle.toString()] = x }
    copie[chemin[0]] = avecChamp(copie[chemin[0]], chemin.drop(1), valeur)
    return copie
}

/** L'identifiant d'une donnée, dans une adresse : 12 et non « 12,0 ». */
fun identifiant(v: Any?): String = when (v) {
    is Long -> v.toString()
    is Number -> texteNombreJsHumalis(v.toDouble())
    is Map<*, *> -> identifiant(v["id"])
    else -> texte(v)
}

/** « + » : deux nombres s'additionnent, un texte se met bout à bout. */
fun plus(a: Any?, b: Any?): Any? = if (a is String || b is String) texte(a) + texte(b) else nombre(a) + nombre(b)

fun egal(a: Any?, b: Any?): Boolean = when {
    a === b -> true
    a is Long && b is Long -> a == b
    a is Number && b is Number -> a.toDouble() == b.toDouble()
    (a is Number && b is String) || (a is String && b is Number) -> identifiant(a) == identifiant(b)
    a is List<*> && b is List<*> -> a.size == b.size && a.indices.all { i -> egal(a[i], b[i]) }
    a is Map<*, *> && b is Map<*, *> -> a.size == b.size && a.entries.all { (k, v) -> b.containsKey(k) && egal(v, b[k]) }
    else -> a == b
}

private val ordreFrancais: Collator = Collator.getInstance(Locale.FRENCH)

/** Deux textes dans l'ordre du dictionnaire ; sinon, deux nombres. */
fun comparer(a: Any?, b: Any?): Int = when {
    a is String && b is String -> ordreFrancais.compare(a, b)
    // Deux nombres entiers : comparés exactement, même au-delà de 2⁵³.
    a is Long && b is Long -> a.compareTo(b)
    else -> nombre(a).compareTo(nombre(b))
}

/** « Pas un nombre » (0 / 0) n'est ni plus petit ni plus grand que rien, comme sur toutes les cibles ; Kotlin, lui, le range après l'infini. */
private fun comparables(a: Any?, b: Any?): Boolean = (a is String && b is String) || !(nombre(a).isNaN() || nombre(b).isNaN())
fun plusPetitHumalis(a: Any?, b: Any?): Boolean = comparables(a, b) && comparer(a, b) < 0
fun plusGrandHumalis(a: Any?, b: Any?): Boolean = comparables(a, b) && comparer(a, b) > 0
fun auPlusHumalis(a: Any?, b: Any?): Boolean = comparables(a, b) && comparer(a, b) <= 0
fun auMoinsHumalis(a: Any?, b: Any?): Boolean = comparables(a, b) && comparer(a, b) >= 0

fun estVide(v: Any?): Boolean = when (v) {
    null -> true
    is String -> v.isEmpty()
    is List<*> -> v.isEmpty()
    is Map<*, *> -> v.isEmpty()
    else -> false
}

fun longueur(v: Any?): Double = when (v) {
    is List<*> -> v.size.toDouble()
    // En caractères Unicode, comme les autres cibles : « 😀 » vaut 1 (et non 2 unités UTF-16).
    is String -> v.codePointCount(0, v.length).toDouble()
    else -> 0.0
}

/** Une liste qui contient la valeur, ou un texte qui contient l'autre ; une recherche vide trouve tout. */
fun contient(dans: Any?, cherche: Any?): Boolean =
    if (dans is List<*>) dans.any { egal(it, cherche) } else texte(cherche).isEmpty() || texte(dans).contains(texte(cherche))

fun somme(l: Any?): Double = liste(l).sumOf { nombre(it) }
fun moyenne(l: Any?): Double = liste(l).let { if (it.isEmpty()) 0.0 else somme(it) / it.size }
fun minimum(l: Any?): Double = liste(l).minOfOrNull { nombre(it) } ?: 0.0
fun maximum(l: Any?): Double = liste(l).maxOfOrNull { nombre(it) } ?: 0.0

/**
 * « arrondi de x a 2 chiffres » : la moitié s'éloigne de zéro, sur le nombre tel qu'il s'écrit (1,005 donne 1,01, alors
 * que 1,005 × 100 vaut 100,49999999999999 en machine). Loin d'une moitié, la multiplication suffit et va plus vite.
 */
fun arrondi(v: Any?, chiffres: Int = 0): Double {
    val n = nombre(v)
    if (!n.isFinite() || n == Math.rint(n)) return n
    val absolu = Math.abs(n)
    val signe = if (n < 0) -1.0 else 1.0
    if (chiffres <= 22) {
        val facteur = Math.pow(10.0, chiffres.toDouble())
        val p = absolu * facteur
        if (p < 1099511627776.0 && Math.abs(p - Math.floor(p) - 0.5) > 1e-3) {
            val r = Math.round(p) / facteur
            return if (r == 0.0) 0.0 else signe * r
        }
    }
    val r = BigDecimal(texteNombreJsHumalis(absolu)).setScale(chiffres, RoundingMode.HALF_UP).toDouble()
    return if (r == 0.0) 0.0 else signe * r
}

/** « de 1 a 3 » : les entiers du début à la fin (rien si la fin est plus petite), 10 000 au plus. */
fun intervalle(debut: Any?, fin: Any?): List<Any?> {
    val a = nombre(debut)
    val b = nombre(fin)
    if (a.isNaN() || b.isNaN() || a.isInfinite() || b.isInfinite()) return emptyList()
    val bas = Math.floor(a).toInt()
    val haut = minOf(Math.floor(b).toInt(), bas + 9_999)
    return if (bas <= haut) (bas..haut).map { it.toDouble() } else emptyList()
}

/**
 * Un nombre écrit comme JavaScript l'écrit (String(x)) : les chiffres les plus courts qui redonnent le nombre,
 * puis la forme de JavaScript (1e+21, 1e-7, 0.000001, 100), toujours avec un « e » minuscule.
 */
fun texteNombreJsHumalis(x: Double): String {
    if (x.isNaN()) return "NaN"
    if (x.isInfinite()) return if (x < 0) "-Infinity" else "Infinity"
    if (x == 0.0) return "0"
    val absolu = Math.abs(x)
    val exact = BigDecimal(absolu)
    var court = exact
    for (precision in 1..17) {
        val proche = exact.round(MathContext(precision, RoundingMode.HALF_EVEN))
        if (proche.toDouble() == absolu) {
            court = proche
            break
        }
        // Aux puissances de deux, les voisins binaires peuvent être à des distances différentes.
        // L'autre décimal à cette précision peut alors se relire exactement.
        val sens = if (proche < exact) RoundingMode.UP else RoundingMode.DOWN
        val voisin = exact.round(MathContext(precision, sens))
        if (voisin.toDouble() == absolu) {
            court = voisin
            break
        }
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

/** Comme JavaScript l'écrit : 3 (pas 3.0), un texte tel quel, une liste ou une fiche en JSON. */
fun brutHumalis(v: Any?): String = when (v) {
    null -> ""
    is BigDecimal -> formaterDecimalHumalis(v)
    is Double -> texteNombreJsHumalis(v)
    is Long -> v.toString()
    is Number -> brutHumalis(v.toDouble())
    is Boolean -> v.toString()
    is String -> v
    is List<*>, is Map<*, *>, is ByteArray -> enJsonHumalis(v)
    else -> v.toString()
}

fun extraitHumalis(v: Any?): String = brutHumalis(v).let { if (it.codePointCount(0, it.length) > 40) it.substring(0, it.offsetByCodePoints(0, 39)) + "…" else it }

/** « decouper t par "," » : les morceaux du texte ; par "" : chaque caractère. */
fun decouperHumalis(texte: Any?, separateur: Any?): Any? {
    val t = brutHumalis(texte)
    val s = brutHumalis(separateur)
    if (s.isEmpty()) return ArrayList<Any?>(t.codePoints().toArray().map { String(Character.toChars(it)) })
    return ArrayList<Any?>(t.split(s))
}

/** « joindre l avec ", " » : les éléments, mis bout à bout. */
fun joindreHumalis(l: Any?, separateur: Any?): String {
    if (l !is List<*>) throw IllegalArgumentException("« joindre … avec » joint une liste ; #{extraitHumalis(l)} n'en est pas une.")
    return l.joinToString(brutHumalis(separateur)) { brutHumalis(it) }
}

/** « caractere 3 de t », « caracteres 2 a 5 de t » : les positions vont de 1 à la longueur du texte. */
fun caracteresHumalis(texte: Any?, debut: Any?, fin: Any? = null): String {
    val lettres = brutHumalis(texte).codePoints().toArray()
    val a = nombre(debut)
    val b = if (fin == null) null else nombre(fin)
    val mot = if (b == null) "caractere #{brutHumalis(a)}" else "caracteres #{brutHumalis(a)} a #{brutHumalis(b)}"
    for (p in listOfNotNull(a, b)) {
        if (!p.isFinite() || p != Math.floor(p) || p < 1 || p > lettres.size) {
            val taille = if (lettres.isEmpty()) "le texte est vide" else "le texte a #{lettres.size} caractère#{if (lettres.size > 1) "s" else ""}, de la position 1 à #{lettres.size}"
            throw IndexOutOfBoundsException("« $mot de … » : #{if (p == Math.floor(p)) taille else "la position est un nombre entier"}.")
        }
    }
    val de = a.toInt() - 1
    val jusqua = b?.toInt() ?: a.toInt()
    return if (jusqua <= de) "" else String(lettres, de, jusqua - de)
}

/** « place de "x" dans t » : la position du premier « x », à partir de 1 ; 0 s'il n'y est pas. */
fun placeHumalis(cherche: Any?, texte: Any?): Double {
    val t = brutHumalis(texte)
    val ici = t.indexOf(brutHumalis(cherche))
    return if (ici < 0) 0.0 else (t.codePointCount(0, ici) + 1).toDouble()
}

/** « sans espaces de t ». */
fun sansEspacesHumalis(texte: Any?): String = brutHumalis(texte).trim()

/** « en nombre de "4,5" » : la virgule ou le point, et les espaces des milliers, sont acceptés. */
fun enNombreHumalis(texte: Any?): Double {
    if (texte is Number) return texte.toDouble()
    val ecrit = brutHumalis(texte).trim().replace(Regex("[\\s\\u00a0\\u202f]"), "").replaceFirst(",", ".")
    val n = ecrit.toDoubleOrNull()
    if (ecrit.isEmpty() || n == null || !n.isFinite()) throw NumberFormatException("« en nombre de » : « #{extraitHumalis(texte)} » n'est pas un nombre.")
    return n
}

private fun depuisJsonHumalis(v: Any?): Any? = when (v) {
    org.json.JSONObject.NULL, null -> null
    is org.json.JSONObject -> LinkedHashMap<String, Any?>().also { m -> v.keys().forEach { k -> m[k] = depuisJsonHumalis(v.get(k)) } }
    is org.json.JSONArray -> ArrayList<Any?>((0 until v.length()).map { depuisJsonHumalis(v.get(it)) })
    is Number -> v.toDouble()
    else -> v
}

/** « lire json t » : la valeur écrite en JSON. */
fun lireJsonHumalis(texte: Any?): Any? {
    if (jsonTropProfond(brutHumalis(texte))) throw IllegalArgumentException("« lire json » : ce texte a trop de niveaux les uns dans les autres.")
    try {
        val lecteur = org.json.JSONTokener(brutHumalis(texte))
        val valeur = lecteur.nextValue()
        if (lecteur.nextClean().code != 0) throw org.json.JSONException("du texte après la valeur")
        return depuisJsonHumalis(valeur)
    } catch (erreur: org.json.JSONException) {
        throw IllegalArgumentException("« lire json » : ce texte n'est pas du JSON valide (#{erreur.message}).")
    }
}

private fun texteJsonHumalis(t: String): String {
    val b = StringBuilder("\"")
    for (c in t) when {
        c == '"' -> b.append("\\\"")
        c == '\\' -> b.append("\\\\")
        c == '\n' -> b.append("\\n")
        c == '\r' -> b.append("\\r")
        c == '\t' -> b.append("\\t")
        c == '\b' -> b.append("\\b")
        c == '\u000C' -> b.append("\\f")
        c.code < 0x20 -> b.append(String.format("\\u%04x", c.code))
        else -> b.append(c)
    }
    return b.append('"').toString()
}

/** « en json de v » : la valeur écrite en JSON, comme JavaScript, les clés dans l'ordre alphabétique. */
fun enJsonHumalis(v: Any?): String = when (v) {
    null -> "null"
    is Boolean -> v.toString()
    is BigDecimal -> texteJsonHumalis(v.toPlainString())
    is ByteArray -> v.joinToString(",", "[", "]") { octetNonSigne(it).toString() }
    is Number -> if (v.toDouble().isFinite()) brutHumalis(v) else "null"
    is String -> texteJsonHumalis(v)
    is List<*> -> v.joinToString(",", "[", "]") { enJsonHumalis(it) }
    is Map<*, *> -> v.entries.sortedBy { it.key.toString() }.joinToString(",", "{", "}") { texteJsonHumalis(it.key.toString()) + ":" + enJsonHumalis(it.value) }
    else -> texteJsonHumalis(v.toString())
}

/** « dictionnaire vide ». */
fun dictionnaireHumalis(): Any? = LinkedHashMap<String, Any?>()

@Suppress("UNCHECKED_CAST")
private fun dictionnaireLuHumalis(d: Any?, mot: String): Map<String, Any?> =
    (d as? Map<String, Any?>) ?: throw IllegalArgumentException("« $mot » lit un dictionnaire ; #{extraitHumalis(d)} n'en est pas un (variable compte = dictionnaire vide).")

/** « valeur de cle dans d » : rien si la clé n'y est pas. */
fun valeurDansHumalis(cle: Any?, d: Any?): Any? = dictionnaireLuHumalis(d, "valeur de … dans")[brutHumalis(cle)]

/** « cles de d » : dans l'ordre alphabétique (le même sur toutes les cibles). */
fun clesHumalis(d: Any?): Any? = ArrayList<Any?>(dictionnaireLuHumalis(d, "cles de").keys.sorted())

/** « d a la cle k ». */
fun aLaCleHumalis(cle: Any?, d: Any?): Boolean = dictionnaireLuHumalis(d, "a la cle").containsKey(brutHumalis(cle))

/** « changer valeur de cle dans d par v » dans une page : un nouveau dictionnaire, pour que la page voie le changement. */
/** « retirer la cle k de d » : un nouveau dictionnaire, sans cette clé. */
fun sansCleHumalis(d: Any?, cle: Any?): Any? = LinkedHashMap(dictionnaireLuHumalis(d, "retirer la cle … de")).also { it.remove(brutHumalis(cle)) }

fun avecValeurHumalis(d: Any?, cle: Any?, valeur: Any?): Any? = LinkedHashMap(dictionnaireLuHumalis(d, "changer valeur de … dans")).also { it[brutHumalis(cle)] = valeur }

/** « changer valeur de cle dans d par v » dans une fonction : son propre dictionnaire change sur place. */
@Suppress("UNCHECKED_CAST")
fun changerValeurSurPlace(d: Any?, cle: Any?, valeur: Any?): Any? {
    val modifiable = (d as? LinkedHashMap<String, Any?>) ?: LinkedHashMap(dictionnaireLuHumalis(d, "changer valeur de … dans"))
    modifiable[brutHumalis(cle)] = valeur
    return modifiable
}

/** « pour chaque n de 1 a fin » dans une fonction : tous les entiers du début à la fin, sans plafond. */
fun tousLesEntiers(debut: Any?, fin: Any?): Sequence<Any?> {
    val a = nombre(debut)
    val b = nombre(fin)
    if (!a.isFinite() || !b.isFinite()) return emptySequence()
    return (Math.floor(a).toLong()..Math.floor(b).toLong()).asSequence().map { it.toDouble() }
}

private fun positionValide(position: Double, taille: Int): Boolean =
    position.isFinite() && position == Math.floor(position) && position >= 1 && position <= taille

/** Pourquoi une position ne convient pas à une liste : elle est vide, ou va de 1 à sa taille. */
fun positionRefusee(position: Double, taille: Int): String {
    if (!position.isFinite() || position != Math.floor(position)) return "« element $position de … » : la position est un nombre entier."
    val lue = position.toLong()
    return if (taille == 0) "« element $lue de … » : la liste est vide." else "« element $lue de … » : la liste a $taille élément#{if (taille > 1) "s" else ""}, de la position 1 à $taille."
}

/** « element 3 de nombres » : l'élément à cette position (la première est 1) ; hors de la liste, une erreur qui le dit. */
fun elementHumalis(position: Any?, l: Any?): Any? {
    val elements = liste(l)
    val p = nombre(position)
    if (!positionValide(p, elements.size)) throw IndexOutOfBoundsException(positionRefusee(p, elements.size))
    return elements[p.toInt() - 1]
}

/** « changer element 3 de nombres par v » dans une page : une nouvelle liste, pour que la page voie le changement. */
fun avecElement(l: Any?, position: Any?, valeur: Any?): Any? {
    val copie = ArrayList(liste(l))
    val p = nombre(position)
    if (!positionValide(p, copie.size)) throw IndexOutOfBoundsException(positionRefusee(p, copie.size))
    copie[p.toInt() - 1] = valeur
    return copie
}

/** « changer element 3 de nombres par v » dans une fonction : sa propre liste change sur place. */
@Suppress("UNCHECKED_CAST")
fun changerElementSurPlace(l: Any?, position: Any?, valeur: Any?): Any? {
    val modifiable = (l as? ArrayList<Any?>) ?: ArrayList(liste(l))
    val p = nombre(position)
    if (!positionValide(p, modifiable.size)) throw IndexOutOfBoundsException(positionRefusee(p, modifiable.size))
    modifiable[p.toInt() - 1] = valeur
    return modifiable
}

/** « ajouter … à l » dans une fonction : sa propre liste grandit sur place. */
@Suppress("UNCHECKED_CAST")
/** « ajouter x a vus » quand vus est un ensemble : x seulement s'il n'y est pas. */
fun ajouterUniqueHumalis(l: Any?, valeur: Any?): Any? = if (contient(l, valeur)) l else liste(l) + listOf(valeur)

fun ajouterSurPlace(l: Any?, valeur: Any?): Any? {
    val modifiable = (l as? ArrayList<Any?>) ?: ArrayList(liste(l))
    modifiable.add(valeur)
    return modifiable
}

/** Une liste recopiée : celle que la fonction change sur place n'est vue de personne d'autre. */
fun copieListe(v: Any?): Any? = when (v) {
    is List<*> -> ArrayList<Any?>(v)
    is Map<*, *> -> LinkedHashMap(v)
    else -> v
}

/** « liste de 10 fois 0 » : n fois la même valeur. */
fun listeHumalis(nombre: Any?, valeur: Any?): Any? {
    val n = nombre(nombre)
    if (!n.isFinite() || n != Math.floor(n) || n < 0) throw IllegalArgumentException("« liste de $n fois … » : le nombre d'éléments est un entier, zéro ou plus.")
    val elements = ArrayList<Any?>(n.toInt())
    repeat(n.toInt()) { elements.add(valeur) }
    return elements
}

/** « racine de x » : un nombre négatif n'a pas de racine. */
fun racineHumalis(v: Any?): Double {
    val n = nombre(v)
    if (n < 0) throw IllegalArgumentException("« racine de $n » : un nombre négatif n'a pas de racine.")
    return Math.sqrt(n)
}

/** « reste de a par b » : le signe suit celui de a. */
fun resteHumalis(a: Any?, b: Any?): Double {
    val x = nombre(a)
    val y = nombre(b)
    if (y == 0.0) throw ArithmeticException("« reste de $x par 0 » : on ne divise pas par zéro.")
    return x % y
}

/** « quotient de a par b » : la division entière, arrondie vers zéro. */
fun quotientHumalis(a: Any?, b: Any?): Double {
    val x = nombre(a)
    val y = nombre(b)
    if (y == 0.0) throw ArithmeticException("« quotient de $x par 0 » : on ne divise pas par zéro.")
    val q = x / y
    return if (q < 0) Math.ceil(q) else Math.floor(q)
}

/** « hasard entre 1 et 6 » : un entier, bornes comprises. */
fun hasard(min: Any?, max: Any?): Double {
    val bas = Math.round(nombre(min)).toInt()
    val haut = Math.round(nombre(max)).toInt()
    return if (bas <= haut) (bas..haut).random().toDouble() else nombre(min)
}

fun trier(l: Any?, champ: String?, decroissant: Boolean, parNombre: Boolean): List<Any?> {
    val cle: (Any?) -> Any? = { if (champ == null) it else champ(it, champ) }
    val ordre = Comparator<Any?> { a, b -> if (parNombre) nombre(cle(a)).compareTo(nombre(cle(b))) else ordreFrancais.compare(texte(cle(a)), texte(cle(b))) }
    return liste(l).sortedWith(if (decroissant) ordre.reversed() else ordre)
}

// ─── Les nombres, les dates et les motifs ────────────────────────────────

fun puissanceHumalis(base: Any?, exposant: Any?): Double = puissanceExacteHumalis(nombre(base), nombre(exposant))
fun valeurAbsolueHumalis(n: Any?): Double = Math.abs(nombre(n))

// Les nombres du matériel : des entiers de 32 bits sans signe.
fun motBinaireHumalis(mot: String, v: Any?): Long {
    val n = nombre(v)
    if (n < 0 || n > 4294967295.0 || n != Math.floor(n)) throw IllegalArgumentException("« #{mot} » calcule sur des nombres entiers de 0 à 4294967295 ; #{extraitHumalis(v)} n'en est pas un.")
    return n.toLong()
}
fun rangBinaireHumalis(v: Any?): Int {
    val n = nombre(v)
    if (n < 0 || n > 31 || n != Math.floor(n)) throw IllegalArgumentException("un décalage va de 0 à 31 bits ; #{extraitHumalis(v)} n'y est pas.")
    return n.toInt()
}
fun etBinaireHumalis(a: Any?, b: Any?): Double = (motBinaireHumalis("et binaire", a) and motBinaireHumalis("et binaire", b)).toDouble()
fun ouBinaireHumalis(a: Any?, b: Any?): Double = (motBinaireHumalis("ou binaire", a) or motBinaireHumalis("ou binaire", b)).toDouble()
fun ouExclusifHumalis(a: Any?, b: Any?): Double = (motBinaireHumalis("ou exclusif", a) xor motBinaireHumalis("ou exclusif", b)).toDouble()
fun nonBinaireHumalis(a: Any?): Double = (motBinaireHumalis("non binaire", a).inv() and 0xFFFFFFFFL).toDouble()
fun decalageGaucheHumalis(a: Any?, n: Any?): Double = ((motBinaireHumalis("decale de", a) shl rangBinaireHumalis(n)) and 0xFFFFFFFFL).toDouble()
fun decalageDroiteHumalis(a: Any?, n: Any?): Double = (motBinaireHumalis("decale de", a) ushr rangBinaireHumalis(n)).toDouble()
fun bitHumalis(a: Any?, n: Any?): Boolean = ((motBinaireHumalis("bit … de", a) ushr rangBinaireHumalis(n)) and 1L) == 1L
fun entierDeOctetsHumalis(l: Any?, debut: Any?, fin: Any?, fort: Any?, signe: Any?): Double {
    // De vrais octets : seulement les 1 à 6 octets demandés sont lus, sans recopier tout le tableau à chaque appel.
    val brut = l as? ByteArray
    val liste = if (brut != null) null else l as? List<*> ?: throw IllegalArgumentException("« entier de » lit une liste d'octets ; #{extraitHumalis(l)} n'en est pas une.")
    val taille = brut?.size ?: liste!!.size
    val d = nombre(debut)
    val f = nombre(fin)
    if (d != Math.floor(d) || f != Math.floor(f) || d < 1 || f < d || f > taille || f - d > 5) {
        throw IllegalArgumentException("« entier de » prend de 1 à 6 octets de la liste (positions 1 à #{taille}) ; #{extraitHumalis(debut)} a #{extraitHumalis(fin)} n'y est pas.")
    }
    val tranche: List<Any?> = if (brut != null) (d.toInt() - 1 until f.toInt()).map { (brut[it].toInt() and 0xFF).toDouble() } else liste!!.subList(d.toInt() - 1, f.toInt())
    val octets = if (fort == true) tranche else tranche.reversed()
    var n = 0.0
    for (o in octets) {
        val x = nombre(o)
        if (x < 0 || x > 255 || x != Math.floor(x)) throw IllegalArgumentException("« entier de » assemble des octets (de 0 à 255) ; #{extraitHumalis(o)} n'en est pas un.")
        n = n * 256 + x
    }
    if (signe == true && n >= Math.pow(2.0, (8 * octets.size - 1).toDouble())) n -= Math.pow(2.0, (8 * octets.size).toDouble())
    return n
}
fun arrondiInferieurHumalis(n: Any?): Double = Math.floor(nombre(n))
fun arrondiSuperieurHumalis(n: Any?): Double = Math.ceil(nombre(n))
fun sinusHumalis(n: Any?): Double = sinusExactHumalis(nombre(n))
fun cosinusHumalis(n: Any?): Double = cosinusExactHumalis(nombre(n))
fun piHumalis(): Double = Math.PI

/** L'état de chaque graine : « hasard entre 1 et 6 avec la graine 42 » donne la même suite à chaque lancement. */
private val grainesHumalis = HashMap<Int, Int>()

/** Le tirage suivant de la graine (mulberry32, le même calcul en 32 bits que sur les autres cibles), bornes comprises. */
fun hasardGraineHumalis(minimum: Any?, maximum: Any?, graine: Any?): Double {
    val bas = Math.floor(nombre(minimum) + 0.5)
    val haut = Math.floor(nombre(maximum) + 0.5)
    val g = nombre(graine)
    val cle = if (g.isFinite()) g.toLong().toInt() else 0
    var etat = grainesHumalis[cle] ?: cle
    etat += 0x6D2B79F5
    grainesHumalis[cle] = etat
    var t = etat
    t = (t xor (t ushr 15)) * (t or 1)
    t = t xor (t + ((t xor (t ushr 7)) * (t or 61)))
    val tirage = ((t xor (t ushr 14)).toLong() and 0xFFFFFFFFL).toDouble() / 4294967296.0
    return if (haut < bas) bas else bas + Math.floor(tirage * (haut - bas + 1))
}

/** L'année, le mois et le jour d'une date (AAAA-MM-JJ, une heure peut suivre). */
private fun dateLueHumalis(mot: String, date: Any?): IntArray {
    val m = Regex("^(\\d{4})-(\\d{2})-(\\d{2})").find(jourLocalHumalis(date))
        ?: throw IllegalArgumentException("« $mot » lit une date (AAAA-MM-JJ) ; #{extraitHumalis(date)} n'en est pas une.")
    return intArrayOf(m.groupValues[1].toInt(), m.groupValues[2].toInt(), m.groupValues[3].toInt())
}

// ─── Les ensembles, les nombres, les listes, les dates, l'empreinte, base64 et CSV ─────

private fun collectionLueHumalis(mot: String, v: Any?): List<Any?> = (v as? List<Any?>) ?: throw IllegalArgumentException("« $mot » lit une liste ou un ensemble ; #{extraitHumalis(v)} n'en est pas un.")

/** « (nombre entre -90 et 90) » : vérifié à l'entrée d'une fonction. */
fun bornesHumalis(v: Any?, min: Double, max: Double, ou: String) {
    val n = nombre(v)
    if (n < min || n > max) throw IllegalArgumentException("$ou un nombre entre #{formaterNombre(min)} et #{formaterNombre(max)} ; #{extraitHumalis(v)} n'y est pas.")
}

/** Une valeur passée à un « (nombre entier) » ou rendue par « rend nombre entier » : un Long ; une virgule est une erreur qui dit où. */
fun entierHumalis(v: Any?, ou: String): Long {
    if (v is Long) return v
    if (v is Int) return v.toLong()
    val n = nombre(v)
    if (n != Math.floor(n) || n.isInfinite() || Math.abs(n) >= 9.2e18) throw IllegalArgumentException("$ou attend un nombre entier ; #{extraitHumalis(v)} n'en est pas un.")
    return n.toLong()
}

/** « (nombre entier ou rien) » : rien reste rien. */
fun entierOuRienHumalis(v: Any?, ou: String): Long? = if (v == null) null else entierHumalis(v, ou)

/** « (liste de nombres entiers) » : chaque élément devient un Long. */
fun listeEntiersHumalis(v: Any?, ou: String): List<Long> = liste(v).map { entierHumalis(it, ou) }

/** « + », « - », « * » entre nombres entiers (Long) : exacts, et une erreur qui le dit au-delà du plus grand Long. */
fun plusEntierHumalis(a: Long, b: Long): Long = try { Math.addExact(a, b) } catch (e: ArithmeticException) { throw depassementHumalis("+") }
fun moinsEntierHumalis(a: Long, b: Long): Long = try { Math.subtractExact(a, b) } catch (e: ArithmeticException) { throw depassementHumalis("-") }
fun foisEntierHumalis(a: Long, b: Long): Long = try { Math.multiplyExact(a, b) } catch (e: ArithmeticException) { throw depassementHumalis("*") }
private fun depassementHumalis(operation: String) = ArithmeticException("« $operation » : le résultat dépasse le plus grand nombre entier (9 223 372 036 854 775 807).")

/** « quotient de a par b » entre nombres entiers : la division entière, arrondie vers zéro, exacte. */
fun quotientEntierHumalis(a: Long, b: Long): Long {
    if (b == 0L) throw ArithmeticException("« quotient de $a par 0 » : on ne divise pas par zéro.")
    if (a == Long.MIN_VALUE && b == -1L) throw depassementHumalis("quotient")
    return a / b
}

/** « reste de a par b » entre nombres entiers : le signe suit celui de a. */
fun resteEntierHumalis(a: Long, b: Long): Long {
    if (b == 0L) throw ArithmeticException("« reste de $a par 0 » : on ne divise pas par zéro.")
    return a % b
}

/** « ensemble de l » : chaque valeur une fois, dans l'ordre où elle apparaît. */
fun ensembleDeHumalis(l: Any?): List<Any?> {
    val resultat = ArrayList<Any?>()
    for (v in collectionLueHumalis("ensemble de", l)) if (!contient(resultat, v)) resultat.add(v)
    return resultat
}
fun ensembleVideHumalis(): List<Any?> = ArrayList()
fun sansDoublonsHumalis(l: Any?): List<Any?> = ensembleDeHumalis(collectionLueHumalis("sans doublons de", l))
fun unionHumalis(a: Any?, b: Any?): List<Any?> = ensembleDeHumalis(collectionLueHumalis("union de", a) + collectionLueHumalis("union de … et", b))
fun intersectionHumalis(a: Any?, b: Any?): List<Any?> = collectionLueHumalis("intersection de … et", b).let { dans -> ensembleDeHumalis(collectionLueHumalis("intersection de", a).filter { contient(dans, it) }) }
fun differenceHumalis(a: Any?, b: Any?): List<Any?> = collectionLueHumalis("difference de … et", b).let { hors -> ensembleDeHumalis(collectionLueHumalis("difference de", a).filter { !contient(hors, it) }) }

fun logarithmeHumalis(n: Any?): Double {
    val x = nombre(n)
    if (x <= 0) throw IllegalArgumentException("« logarithme de » se calcule sur un nombre plus grand que 0 ; #{extraitHumalis(n)} ne l'est pas.")
    return logarithmeExactHumalis(x)
}
fun exponentielleHumalis(n: Any?): Double = exponentielleExacteHumalis(nombre(n))
fun tangenteHumalis(n: Any?): Double = tangenteExactHumalis(nombre(n))

private fun nombresLusHumalis(mot: String, l: Any?): List<Double> {
    val n = collectionLueHumalis(mot, l).map { nombre(it) }
    if (n.isEmpty()) throw IllegalArgumentException("« $mot » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.")
    return n
}
fun medianeHumalis(l: Any?): Double {
    val n = nombresLusHumalis("mediane de", l).sorted()
    val milieu = n.size / 2
    return if (n.size % 2 == 1) n[milieu] else (n[milieu - 1] + n[milieu]) / 2
}
/** L'écart type de toute la population (comme en statistique scolaire). */
fun ecartTypeHumalis(l: Any?): Double {
    val n = nombresLusHumalis("ecart type de", l)
    val moyenne = n.sum() / n.size
    return Math.sqrt(n.sumOf { (it - moyenne) * (it - moyenne) } / n.size)
}

/** « inverse de l » : la liste à l'envers (ou le texte). */
fun inverseHumalis(v: Any?): Any? = if (v is String) v.reversed() else collectionLueHumalis("inverse de", v).reversed()

/** « elements 2 a 4 de l » : de la position 2 à la 4, comprises. */
fun trancheHumalis(l: Any?, debut: Any?, fin: Any?): List<Any?> {
    val liste = collectionLueHumalis("elements … a … de", l)
    val d = nombre(debut)
    val f = nombre(fin)
    if (d != Math.floor(d) || f != Math.floor(f) || d < 1 || f < d - 1 || f > liste.size) {
        throw IndexOutOfBoundsException("« elements #{formaterNombre(d)} a #{formaterNombre(f)} de … » : la liste a #{liste.size} élément#{if (liste.size > 1) "s" else ""}, de la position 1 à #{liste.size}.")
    }
    return liste.subList(d.toInt() - 1, f.toInt())
}

/** « empreinte de t » : SHA-256 du texte (UTF-8), en hexadécimal. */
fun empreinteHumalis(t: Any?): String = java.security.MessageDigest.getInstance("SHA-256").digest(donneesOctetsHumalis(t)).joinToString("") { "%02x".format(it) }

/** « identifiant unique » : un UUID v4. */
fun identifiantUniqueHumalis(): String = java.util.UUID.randomUUID().toString()

/** « en base64 de t », « depuis base64 de t » : le texte en UTF-8. */
fun enBase64Humalis(t: Any?): String = java.util.Base64.getEncoder().encodeToString(donneesOctetsHumalis(t))
fun enHexadecimalHumalis(t: Any?): String = donneesOctetsHumalis(t).joinToString("") { "%02x".format(it) }
fun depuisBase64Humalis(t: Any?): String = try {
    String(java.util.Base64.getDecoder().decode(texte(t).trim()), Charsets.UTF_8)
} catch (_: IllegalArgumentException) {
    throw IllegalArgumentException("« depuis base64 de » lit un texte en base64 ; #{extraitHumalis(t)} n'en est pas un.")
}

/** « lire csv t » : la première ligne nomme les champs ; chaque ligne suivante est une fiche de textes. « ; » ou « , » se reconnaît. */
fun lireCsvHumalis(t: Any?): List<Any?> {
    val source = texte(t).removePrefix("﻿")
    val premiere = source.substringBefore('\n')
    val separateur = if (premiere.count { it == ';' } >= premiere.count { it == ',' }) ';' else ','
    val lignes = ArrayList<List<String>>()
    var ligne = ArrayList<String>()
    val cellule = StringBuilder()
    var guillemets = false
    var i = 0
    while (i < source.length) {
        val c = source[i]
        if (guillemets) {
            if (c == '"' && i + 1 < source.length && source[i + 1] == '"') { cellule.append('"'); i++ }
            else if (c == '"') guillemets = false
            else cellule.append(c)
        } else if (c == '"') guillemets = true
        else if (c == separateur) { ligne.add(cellule.toString()); cellule.clear() }
        else if (c == '\n' || c == '\r') {
            if (c == '\r' && i + 1 < source.length && source[i + 1] == '\n') i++
            ligne.add(cellule.toString()); cellule.clear()
            if (ligne.size > 1 || ligne[0] != "") lignes.add(ligne)
            ligne = ArrayList()
        } else cellule.append(c)
        i++
    }
    if (cellule.isNotEmpty() || ligne.isNotEmpty()) { ligne.add(cellule.toString()); lignes.add(ligne) }
    val entete = lignes.firstOrNull() ?: return emptyList()
    val champs = entete.map { it.trim() }
    return lignes.drop(1).map { l -> LinkedHashMap<String, Any?>().also { fiche -> champs.forEachIndexed { rang, champ -> fiche[champ] = l.getOrElse(rang) { "" } } } }
}

/** « en csv de l » : une ligne d'en-tête, puis une ligne par élément, « ; » comme séparateur. */
fun enCsvHumalis(l: Any?): String {
    val lignes = collectionLueHumalis("en csv de", l).map { e -> (e as? Map<*, *>)?.entries?.associate { brutHumalis(it.key) to it.value } ?: mapOf("valeur" to e) }
    val champs = LinkedHashSet<String>().also { s -> lignes.forEach { s.addAll(it.keys) } }.toList()
    fun cellule(v: Any?): String {
        val lu = if (v == null) "" else brutHumalis(v)
        val sur = if (v is String && lu.isNotEmpty() && lu[0] in "=+-@\t\r" && !Regex("^[+-]?[0-9 \t\n\r   ().,-]+$").matches(lu)) "'$lu" else lu
        return if (sur.any { it in ";\"\n\r" }) "\"" + sur.replace("\"", "\"\"") + "\"" else sur
    }
    return (listOf(champs.map { cellule(it) }) + lignes.map { m -> champs.map { cellule(m[it]) } }).joinToString("\r\n") { it.joinToString(";") }
}

// ─── Les matrices : une liste de lignes de nombres, toutes de même longueur ───
private fun plurielHumalis(n: Int, mot: String): String = "$n $mot#{if (n > 1) "s" else ""}"
private fun tailleMatriceHumalis(m: List<List<Double>>): String = "#{m.size} × #{m[0].size}"
/** La matrice lue, vérifiée : au moins une ligne, au moins un nombre, des lignes de même longueur. */
private fun matriceLueHumalis(mot: String, v: Any?): List<List<Double>> {
    val lignes = (v as? List<*>) ?: throw IllegalArgumentException("« $mot » lit une matrice : une liste de lignes de nombres (matrice [[1, 2], [3, 4]]) ; #{extraitHumalis(v)} n'en est pas une.")
    if (lignes.isEmpty()) throw IllegalArgumentException("« $mot » lit une matrice d'au moins une ligne d'au moins un nombre (matrice [[1, 2], [3, 4]]).")
    val m = lignes.mapIndexed { i, l ->
        val ligne = (l as? List<*>) ?: throw IllegalArgumentException("« $mot » lit une matrice : chaque ligne est une liste d'au moins un nombre ; la ligne #{i + 1} est #{extraitHumalis(l)}.")
        if (ligne.isEmpty()) throw IllegalArgumentException("« $mot » lit une matrice : chaque ligne est une liste d'au moins un nombre ; la ligne #{i + 1} est vide.")
        ligne.map { nombre(it) }
    }
    if (m.any { it.size != m[0].size }) throw IllegalArgumentException("« $mot » : chaque ligne d'une matrice a autant de nombres ; ici #{m.joinToString(", ") { it.size.toString() }}.")
    return m
}
/** Un résultat calculé à virgule : 12 chiffres significatifs (nettoyage décimal à 14 chiffres puis moitié en s'éloignant de zéro) ; -0 devient 0. */
private fun douzeChiffresHumalis(x: Double): Double {
    if (!x.isFinite() || x == 0.0) return if (x == 0.0) 0.0 else x
    val r = java.math.BigDecimal(x)
        .round(java.math.MathContext(14, java.math.RoundingMode.HALF_UP))
        .round(java.math.MathContext(12, java.math.RoundingMode.HALF_UP))
        .toDouble()
    return if (r == 0.0) 0.0 else r
}
private fun matriceEntiereHumalis(m: List<List<Double>>): Boolean = m.all { ligne -> ligne.all { it.isFinite() && it == Math.floor(it) } }
private fun arrondiResultatMatriceHumalis(x: Double, entiers: Boolean): Double {
    if (!x.isFinite() || x == 0.0) return if (x == 0.0) 0.0 else x
    if (entiers && x == Math.floor(x) && Math.abs(x) <= 9007199254740991.0) return x
    return douzeChiffresHumalis(x)
}
/** Un résultat calculé à virgule : 12 chiffres significatifs, et 0 pour ce qui n'est qu'une erreur d'arrondi (seuil local par ligne et colonne). */
private fun arrondiMatriceHumalis(m: List<List<Double>>): List<List<Double>> {
    val nbLignes = m.size
    val nbColonnes = m[0].size
    val maxLigne = DoubleArray(nbLignes)
    val maxColonne = DoubleArray(nbColonnes)
    for (i in 0 until nbLignes) {
        val ligne = m[i]
        for (j in 0 until nbColonnes) {
            val ax = Math.abs(ligne[j])
            if (ax > maxLigne[i]) maxLigne[i] = ax
            if (ax > maxColonne[j]) maxColonne[j] = ax
        }
    }
    return m.mapIndexed { i, ligne ->
        ligne.mapIndexed { j, x ->
            if (Math.abs(x) <= minOf(maxLigne[i], maxColonne[j]) * 1e-13) 0.0
            else douzeChiffresHumalis(x)
        }
    }
}
/** « matrice [[1, 2], [3, 4]] ». */
fun matriceHumalis(v: Any?): List<List<Double>> = matriceLueHumalis("matrice", v)
/** Passerelle légère vers EJML (Apache 2.0) si la dépendance est présente sur le classpath Android. */
private object EjmlHumalis {
    private val pret: Boolean
    private var ctor: java.lang.reflect.Constructor<*>? = null
    private var champData: java.lang.reflect.Field? = null
    private var mMult: java.lang.reflect.Method? = null
    private var mDet: java.lang.reflect.Method? = null
    private var mInvert: java.lang.reflect.Method? = null

    init {
        var ok = false
        try {
            val dmat = Class.forName("org.ejml.data.DMatrixRMaj")
            val d1 = Class.forName("org.ejml.data.DMatrix1Row")
            val ops = Class.forName("org.ejml.dense.row.CommonOps_DDRM")
            ctor = dmat.getConstructor(Int::class.javaPrimitiveType, Int::class.javaPrimitiveType, Boolean::class.javaPrimitiveType, DoubleArray::class.java)
            champData = dmat.getField("data")
            mMult = ops.getMethod("mult", d1, d1, d1)
            mDet = ops.getMethod("det", dmat)
            mInvert = ops.getMethod("invert", dmat, dmat)
            ok = true
        } catch (_: Throwable) {
            ok = false
        }
        pret = ok
    }

    fun mult(fa: DoubleArray, fb: DoubleArray, m: Int, k: Int, p: Int): DoubleArray? {
        if (!pret) return null
        return try {
            val ma = ctor!!.newInstance(m, k, true, fa)
            val mb = ctor!!.newInstance(k, p, true, fb)
            val mc = ctor!!.newInstance(m, p, true, DoubleArray(m * p))
            mMult!!.invoke(null, ma, mb, mc)
            champData!!.get(mc) as DoubleArray
        } catch (_: Throwable) { null }
    }

    fun det(fa: DoubleArray, n: Int): Double? {
        if (!pret) return null
        return try {
            val ma = ctor!!.newInstance(n, n, true, fa.copyOf())
            (mDet!!.invoke(null, ma) as Number).toDouble()
        } catch (_: Throwable) { null }
    }

    fun invert(fa: DoubleArray, n: Int): DoubleArray? {
        if (!pret) return null
        return try {
            val ma = ctor!!.newInstance(n, n, true, fa.copyOf())
            val mi = ctor!!.newInstance(n, n, true, DoubleArray(n * n))
            val ok = mInvert!!.invoke(null, ma, mi) as Boolean
            if (!ok) null else champData!!.get(mi) as DoubleArray
        } catch (_: Throwable) { null }
    }
}
/** « a fois b » : EJML si présent, sinon DoubleArray plat bloqué i-k-j (zéro boxing). */
fun produitMatricesHumalis(a: Any?, b: Any?): List<List<Double>> {
    val x = matriceLueHumalis("fois", a)
    val y = matriceLueHumalis("fois", b)
    val m = x.size; val k = x[0].size
    if (k != y.size) throw IllegalArgumentException("« a fois b » : la première matrice a #{plurielHumalis(k, "colonne")}, la seconde #{plurielHumalis(y.size, "ligne")} ; il en faut autant.")
    val p = y[0].size
    var entiers = true
    val fa = DoubleArray(m * k)
    for (i in 0 until m) {
        val lig = x[i]; val off = i * k
        for (t in 0 until k) {
            val v = lig[t]
            if (entiers && (!v.isFinite() || v != Math.floor(v))) entiers = false
            fa[off + t] = v
        }
    }
    val fb = DoubleArray(k * p)
    for (t in 0 until k) {
        val lig = y[t]; val off = t * p
        for (j in 0 until p) {
            val v = lig[j]
            if (entiers && (!v.isFinite() || v != Math.floor(v))) entiers = false
            fb[off + j] = v
        }
    }
    val fc = EjmlHumalis.mult(fa, fb, m, k, p) ?: DoubleArray(m * p).also { out ->
        if (m >= 64 && k >= 64 && p >= 64) {
            val bloc = 64
            var ii = 0
            while (ii < m) {
                val iMax = minOf(ii + bloc, m)
                var kk = 0
                while (kk < k) {
                    val kMax = minOf(kk + bloc, k)
                    var jj = 0
                    while (jj < p) {
                        val jMax = minOf(jj + bloc, p)
                        for (i in ii until iMax) {
                            val offA = i * k; val offC = i * p
                            for (t in kk until kMax) {
                                val aik = fa[offA + t]
                                if (aik == 0.0) continue
                                val offB = t * p
                                for (j in jj until jMax) out[offC + j] += aik * fb[offB + j]
                            }
                        }
                        jj += bloc
                    }
                    kk += bloc
                }
                ii += bloc
            }
        } else {
            for (i in 0 until m) {
                val offA = i * k; val offC = i * p
                for (t in 0 until k) {
                    val aik = fa[offA + t]
                    if (aik == 0.0) continue
                    val offB = t * p
                    for (j in 0 until p) out[offC + j] += aik * fb[offB + j]
                }
            }
        }
    }
    return List(m) { i -> val off = i * p; List(p) { j -> arrondiResultatMatriceHumalis(fc[off + j], entiers) } }
}
private fun ajoutMatricesHumalis(mot: String, a: Any?, b: Any?, signe: Double): List<List<Double>> {
    val x = matriceLueHumalis(mot, a)
    val y = matriceLueHumalis(mot, b)
    if (x.size != y.size || x[0].size != y[0].size) throw IllegalArgumentException("« $mot » réunit deux matrices de même taille ; ici #{tailleMatriceHumalis(x)} et #{tailleMatriceHumalis(y)}.")
    return x.indices.map { i -> x[0].indices.map { j -> x[i][j] + signe * y[i][j] } }
}
/** « a + b ». */
fun additionMatricesHumalis(a: Any?, b: Any?): List<List<Double>> = ajoutMatricesHumalis("+", a, b, 1.0)
/** « a - b ». */
fun soustractionMatricesHumalis(a: Any?, b: Any?): List<List<Double>> = ajoutMatricesHumalis("-", a, b, -1.0)
/** « 2 * a ». */
fun echelleMatriceHumalis(k: Any?, a: Any?): List<List<Double>> {
    val n = nombre(k)
    return matriceLueHumalis("*", a).map { ligne -> ligne.map { n * it } }
}
/** « transposee de a » : les lignes deviennent les colonnes. */
fun transposeeHumalis(a: Any?): List<List<Double>> {
    val x = matriceLueHumalis("transposee de", a)
    return x[0].indices.map { j -> x.map { it[j] } }
}
private fun matriceCarreeHumalis(mot: String, a: Any?): List<List<Double>> {
    val x = matriceLueHumalis(mot, a)
    if (x.size != x[0].size) throw IllegalArgumentException("« $mot » se calcule sur une matrice carrée ; celle-ci a #{plurielHumalis(x.size, "ligne")} et #{plurielHumalis(x[0].size, "colonne")}.")
    return x
}
/** a·d − b·c pour des entiers, sans perdre la différence de deux grands produits. */
private fun mineurEntierHumalis(a: Double, b: Double, c: Double, d: Double): Double =
    (BigDecimal(a).multiply(BigDecimal(d)) - BigDecimal(b).multiply(BigDecimal(c))).toDouble()
/** « determinant de a » : Bareiss sur petits entiers (<= 12), EJML ou LU sur DoubleArray plat sinon. */
fun determinantHumalis(a: Any?): Double {
    val x = matriceCarreeHumalis("determinant de", a)
    val entiers = matriceEntiereHumalis(x)
    val n = x.size
    if (entiers && n == 2) {
        val d = mineurEntierHumalis(x[0][0], x[0][1], x[1][0], x[1][1])
        if (d.isFinite()) return arrondiResultatMatriceHumalis(d, true)
    }
    if (entiers && n <= 12) {
        val m = x.map { it.toMutableList() }.toMutableList()
        var signe = 1.0
        var precedent = 1.0
        for (k in 0 until n - 1) {
            if (m[k][k] == 0.0) {
                val r = (k + 1 until n).firstOrNull { m[it][k] != 0.0 } ?: return 0.0
                val echange = m[k]; m[k] = m[r]; m[r] = echange
                signe = -signe
            }
            for (i in k + 1 until n) for (j in k + 1 until n) m[i][j] = (m[i][j] * m[k][k] - m[i][k] * m[k][j]) / precedent
            precedent = m[k][k]
        }
        return arrondiResultatMatriceHumalis(signe * m[n - 1][n - 1], true)
    }
    val lu = DoubleArray(n * n)
    for (i in 0 until n) { val lig = x[i]; val off = i * n; for (j in 0 until n) lu[off + j] = lig[j] }
    EjmlHumalis.det(lu, n)?.let { return arrondiResultatMatriceHumalis(it, entiers) }
    var signe = 1.0
    for (k in 0 until n) {
        var piv = k; var maxV = Math.abs(lu[k * n + k])
        for (i in k + 1 until n) { val av = Math.abs(lu[i * n + k]); if (av > maxV) { maxV = av; piv = i } }
        if (maxV == 0.0) return 0.0
        if (piv != k) {
            val offK = k * n; val offP = piv * n
            for (j in k until n) { val tmp = lu[offK + j]; lu[offK + j] = lu[offP + j]; lu[offP + j] = tmp }
            signe = -signe
        }
        val offK = k * n; val diag = lu[offK + k]
        for (i in k + 1 until n) {
            val offI = i * n; val fac = lu[offI + k] / diag
            if (fac == 0.0) continue
            for (j in k + 1 until n) lu[offI + j] -= fac * lu[offK + j]
        }
    }
    var det = signe
    for (i in 0 until n) det *= lu[i * n + i]
    return arrondiResultatMatriceHumalis(det, entiers)
}
/** « matrice inverse de a » : EJML ou factorisation LU avec pivotage partiel sur DoubleArray plat. */
fun inverseMatriceHumalis(a: Any?): List<List<Double>> {
    val x = matriceCarreeHumalis("matrice inverse de", a)
    val n = x.size
    if (n == 2 && matriceEntiereHumalis(x)) {
        val det = mineurEntierHumalis(x[0][0], x[0][1], x[1][0], x[1][1])
        if (det == 0.0) throw IllegalArgumentException("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).")
        if (det.isFinite()) {
            return listOf(
                listOf(douzeChiffresHumalis(x[1][1] / det), douzeChiffresHumalis(-x[0][1] / det)),
                listOf(douzeChiffresHumalis(-x[1][0] / det), douzeChiffresHumalis(x[0][0] / det)),
            )
        }
    }
    val lu = DoubleArray(n * n)
    val echelleLigne = DoubleArray(n)
    var normeA = 0.0
    for (i in 0 until n) {
        val lig = x[i]; val off = i * n; var maxLig = 0.0
        for (j in 0 until n) { val v = lig[j]; lu[off + j] = v; val av = Math.abs(v); if (av > maxLig) maxLig = av }
        echelleLigne[i] = maxLig
        if (maxLig > normeA) normeA = maxLig
    }
    if (normeA == 0.0) throw IllegalArgumentException("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).")
    val invEjml = EjmlHumalis.invert(lu, n)
    if (invEjml != null && invEjml.all { it.isFinite() }) {
        val res = List(n) { i -> val off = i * n; List(n) { j -> invEjml[off + j] } }
        return arrondiMatriceHumalis(res)
    }
    val piv = IntArray(n) { it }
    for (k in 0 until n) {
        var maxR = k; var maxV = Math.abs(lu[k * n + k])
        for (i in k + 1 until n) { val av = Math.abs(lu[i * n + k]); if (av > maxV) { maxV = av; maxR = i } }
        if (maxV == 0.0 || !maxV.isFinite() || maxV <= echelleLigne[maxR] * 1e-15) throw IllegalArgumentException("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).")
        if (maxR != k) {
            val tp = piv[k]; piv[k] = piv[maxR]; piv[maxR] = tp
            val te = echelleLigne[k]; echelleLigne[k] = echelleLigne[maxR]; echelleLigne[maxR] = te
            val offK = k * n; val offP = maxR * n
            for (j in 0 until n) { val tmp = lu[offK + j]; lu[offK + j] = lu[offP + j]; lu[offP + j] = tmp }
        }
        val offK = k * n; val diag = lu[offK + k]
        for (i in k + 1 until n) {
            val offI = i * n; val fac = lu[offI + k] / diag
            lu[offI + k] = fac
            if (fac == 0.0) continue
            for (j in k + 1 until n) lu[offI + j] -= fac * lu[offK + j]
        }
    }
    val inv = DoubleArray(n * n)
    for (i in 0 until n) inv[i * n + piv[i]] = 1.0
    for (i in 1 until n) {
        val offI = i * n
        for (k in 0 until i) {
            val lik = lu[offI + k]
            if (lik == 0.0) continue
            val offK = k * n
            for (j in 0 until n) inv[offI + j] -= lik * inv[offK + j]
        }
    }
    for (i in n - 1 downTo 0) {
        val offI = i * n; val diag = lu[offI + i]
        for (k in i + 1 until n) {
            val uik = lu[offI + k]
            if (uik == 0.0) continue
            val offK = k * n
            for (j in 0 until n) inv[offI + j] -= uik * inv[offK + j]
        }
        val invDiag = 1.0 / diag
        for (j in 0 until n) inv[offI + j] *= invDiag
    }
    return arrondiMatriceHumalis(List(n) { i -> val off = i * n; List(n) { j -> inv[off + j] } })
}
/** « identite de 3 » : des 1 sur la diagonale, des 0 ailleurs. */
fun identiteHumalis(taille: Any?): List<List<Double>> {
    val t = nombre(taille)
    if (t != Math.floor(t) || t < 1 || t.isInfinite()) throw IllegalArgumentException("« identite de » : la taille est un nombre entier, au moins 1 ; #{formaterNombre(t)} n'en est pas un.")
    val n = t.toInt()
    return List(n) { i -> List(n) { j -> if (i == j) 1.0 else 0.0 } }
}
/** « produit scalaire de u et v ». */
fun produitScalaireHumalis(u: Any?, v: Any?): Double {
    val x = collectionLueHumalis("produit scalaire de", u).map { nombre(it) }
    val y = collectionLueHumalis("produit scalaire de … et", v).map { nombre(it) }
    if (x.size != y.size) throw IllegalArgumentException("« produit scalaire de … et … » : les deux listes ont autant de nombres ; ici #{x.size} et #{y.size}.")
    val entiers = x.all { it.isFinite() && it == Math.floor(it) } && y.all { it.isFinite() && it == Math.floor(it) }
    return arrondiResultatMatriceHumalis(x.indices.sumOf { x[it] * y[it] }, entiers)
}
/** « element 1, 2 de a » : la ligne 1, la colonne 2. */
fun elementMatriceHumalis(a: Any?, ligne: Any?, colonne: Any?): Double {
    val x = matriceLueHumalis("element … , … de", a)
    val i = nombre(ligne)
    val j = nombre(colonne)
    if (i != Math.floor(i) || j != Math.floor(j) || i < 1 || j < 1 || i > x.size || j > x[0].size) {
        throw IndexOutOfBoundsException("« element #{formaterNombre(i)}, #{formaterNombre(j)} de … » : la matrice a #{plurielHumalis(x.size, "ligne")} et #{plurielHumalis(x[0].size, "colonne")}, à partir de 1.")
    }
    return x[i.toInt() - 1][j.toInt() - 1]
}

fun anneeHumalis(date: Any?): Double = dateLueHumalis("annee de", date)[0].toDouble()
fun moisHumalis(date: Any?): Double = dateLueHumalis("mois de", date)[1].toDouble()
fun jourDuMoisHumalis(date: Any?): Double = dateLueHumalis("jour du mois de", date)[2].toDouble()

fun fuseauHoraireHumalis(): String = ZoneId.systemDefault().id

private fun fuseauLuHumalis(nom: Any?): ZoneId {
    if (nom is String && Regex("^[A-Za-z][A-Za-z0-9_+/-]*$").matches(nom)) {
        try {
            return ZoneId.of(nom)
        } catch (_: DateTimeException) {
            // Le nom n'existe pas dans la base de fuseaux de cet appareil.
        }
    }
    throw ErreurHumalis("le fuseau « $nom » est inconnu.")
}

private fun heureLueHumalis(instant: Any?, fuseau: ZoneId): String {
    val texte = instant.toString().replace(Regex("([+-][0-9]{2})([0-9]{2})$")) {
        it.groupValues[1] + ":" + it.groupValues[2]
    }
    val date = try {
        OffsetDateTime.parse(texte)
    } catch (_: DateTimeException) {
        throw ErreurHumalis("« heure de » attend un instant ; « $instant » n’en est pas un.")
    }
    return date.atZoneSameInstant(fuseau).format(DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT))
}

${DATES_KOTLIN.trim()}

fun heureLocaleHumalis(instant: Any?): String = heureLueHumalis(instant, ZoneId.systemDefault())

fun heureDansFuseauHumalis(instant: Any?, nom: Any?): String = heureLueHumalis(instant, fuseauLuHumalis(nom))

fun dateEtHeureHumalis(texte: Any?, nom: Any?): String {
    val fuseau = fuseauLuHumalis(nom)
    val format = DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm", Locale.ROOT).withResolverStyle(ResolverStyle.STRICT)
    val murale = try {
        val date = LocalDateTime.parse(texte.toString(), format)
        if (date.year !in 1..9999 || date.format(format) != texte) throw DateTimeException("")
        date
    } catch (_: DateTimeException) {
        throw ErreurHumalis("« date et heure » attend une date au format AAAA-MM-JJ HH:MM ; « $texte » n’en est pas une.")
    }
    val decalage = fuseau.rules.getValidOffsets(murale).maxByOrNull { it.totalSeconds }
        ?: throw ErreurHumalis("la date et heure « $texte » n’existe pas dans le fuseau « $nom ».")
    return murale.toInstant(decalage).toString()
}

/** « jour de la semaine de d » : « lundi »… « dimanche ». */
fun jourDeLaSemaineHumalis(date: Any?): String {
    val (a, m, j) = dateLueHumalis("jour de la semaine de", date).let { Triple(it[0], it[1], it[2]) }
    val calendrier = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC")).apply { clear(); set(a, m - 1, j) }
    return listOf("dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi")[calendrier.get(java.util.Calendar.DAY_OF_WEEK) - 1]
}

/** Un motif (expression régulière) ; les motifs de JavaScript courants s'écrivent de la même façon ici. */
private fun motifLuHumalis(mot: String, motif: Any?): Regex =
    try { Regex(texte(motif)) } catch (erreur: Exception) { throw IllegalArgumentException("« $mot » : le motif « #{extraitHumalis(motif)} » n'est pas valide.") }

fun correspondHumalis(t: Any?, motif: Any?): Boolean = motifLuHumalis("correspond au motif", motif).containsMatchIn(texte(t))
fun trouverMotifHumalis(motif: Any?, t: Any?): List<Any?> = motifLuHumalis("trouver le motif", motif).findAll(texte(t)).map { it.value }.toList()
fun remplacerMotifHumalis(motif: Any?, par: Any?, t: Any?): String = motifLuHumalis("remplacer le motif", motif).replace(texte(t), texte(par))

/** Une fonction passée comme valeur (« double », « (n donne n * 2) ») : combien de valeurs elle reçoit, et son calcul. */
class FonctionHumalis(val nombre: Int, val corps: (List<Any?>) -> Any?) {
    override fun toString(): String = "une fonction"
}

/** « f(x) », f étant une valeur reçue : elle doit être une fonction, qui reçoit autant de valeurs qu'on lui en donne. */
fun appelerHumalis(nom: String, f: Any?, vararg valeurs: Any?): Any? {
    if (f !is FonctionHumalis) throw IllegalArgumentException("« $nom(…) » : « $nom » n'est pas une fonction (#{extraitHumalis(f)}).")
    if (f.nombre != valeurs.size) throw IllegalArgumentException("« $nom » reçoit #{f.nombre} valeur#{if (f.nombre > 1) "s" else ""}, mais on lui en donne #{valeurs.size}.")
    return f.corps(valeurs.toList())
}

/** La liste et la fonction de « transformer », « filtrer », « trier … avec », « cumuler ». */
private fun parcoursHumalis(mot: String, l: Any?, f: Any?, nombre: Int): Pair<List<Any?>, FonctionHumalis> {
    if (l !is List<*>) throw IllegalArgumentException("« $mot … avec » parcourt une liste ; #{extraitHumalis(l)} n'en est pas une.")
    if (f !is FonctionHumalis) throw IllegalArgumentException("« $mot … avec » attend une fonction ; #{extraitHumalis(f)} n'en est pas une.")
    if (f.nombre != nombre) throw IllegalArgumentException("« $mot … avec » donne #{nombre} valeur#{if (nombre > 1) "s" else ""} à la fonction ; elle en reçoit #{f.nombre}.")
    return Pair(l, f)
}

/** « transformer l avec f » : la valeur que f rend pour chaque élément, dans l'ordre. */
fun transformerHumalis(l: Any?, f: Any?): List<Any?> {
    val (elements, fonction) = parcoursHumalis("transformer", l, f, 1)
    return elements.map { fonction.corps(listOf(it)) }
}

/** « filtrer l avec f » : les éléments pour lesquels f rend vrai, dans l'ordre. */
fun filtrerHumalis(l: Any?, f: Any?): List<Any?> {
    val (elements, fonction) = parcoursHumalis("filtrer", l, f, 1)
    return elements.filter {
        val garde = fonction.corps(listOf(it))
        garde as? Boolean ?: throw IllegalArgumentException("« filtrer … avec » garde les éléments pour lesquels la fonction rend vrai ou faux ; elle a rendu #{extraitHumalis(garde)}.")
    }
}

/** « transformer l avec f en parallele » : réparti sur les cœurs via parallelStream(), ordre gardé. */
fun transformerEnParalleleHumalis(l: Any?, f: Any?): List<Any?> {
    val (elements, fonction) = parcoursHumalis("transformer", l, f, 1)
    if (elements.size < 64) return elements.map { fonction.corps(listOf(it)) }
    return elements.parallelStream().map { fonction.corps(listOf(it)) }.collect(java.util.stream.Collectors.toList())
}

/** « filtrer l avec f en parallele » : réparti sur les cœurs via parallelStream(), ordre gardé. */
fun filtrerEnParalleleHumalis(l: Any?, f: Any?): List<Any?> {
    val (elements, fonction) = parcoursHumalis("filtrer", l, f, 1)
    if (elements.size < 64) return filtrerHumalis(l, f)
    return elements.parallelStream().filter {
        val garde = fonction.corps(listOf(it))
        garde as? Boolean ?: throw IllegalArgumentException("« filtrer … avec » garde les éléments pour lesquels la fonction rend vrai ou faux ; elle a rendu #{extraitHumalis(garde)}.")
    }.collect(java.util.stream.Collectors.toList())
}

/** « trier l avec f » : selon la valeur que f rend (calculée une fois), des nombres ou des textes ; deux éléments égaux gardent leur ordre. */
fun trierAvecHumalis(l: Any?, f: Any?, decroissant: Boolean = false): List<Any?> {
    val (elements, fonction) = parcoursHumalis("trier", l, f, 1)
    val cles = elements.map { fonction.corps(listOf(it)) }
    val nombres = cles.all { it is Double }
    if (!nombres && !cles.all { it is String }) {
        val autre = cles.firstOrNull { it !is Double && it !is String }
        throw IllegalArgumentException("« trier … avec » trie selon des nombres ou des textes, tous du même genre ; la fonction a rendu #{if (autre == null) "des nombres et des textes mêlés" else extraitHumalis(autre)}.")
    }
    val ordre = Comparator<Int> { a, b -> if (nombres) (cles[a] as Double).compareTo(cles[b] as Double) else ordreFrancais.compare(cles[a] as String, cles[b] as String) }
    return elements.indices.sortedWith(if (decroissant) ordre.reversed() else ordre).map { elements[it] }
}

/** « cumuler l avec f depuis v » : f reçoit le cumul et l'élément, et rend le nouveau cumul. */
fun cumulerHumalis(l: Any?, f: Any?, depart: Any?): Any? {
    val (elements, fonction) = parcoursHumalis("cumuler", l, f, 2)
    var cumul = depart
    for (element in elements) cumul = fonction.corps(listOf(cumul, element))
    return cumul
}

/** Les groupes { nom, elements }, dans l'ordre d'apparition. */
fun grouper(l: Any?, champ: String): List<Any?> {
    val groupes = LinkedHashMap<String, MutableList<Any?>>()
    for (element in liste(l)) groupes.getOrPut(texte(champ(element, champ))) { mutableListOf() }.add(element)
    return groupes.map { (nom, elements) -> fiche("nom" to nom, "elements" to elements.toList()) }
}

fun premier(l: Any?): Any? = liste(l).firstOrNull()
fun premiers(n: Any?, l: Any?): List<Any?> = liste(l).take(nombre(n).toInt().coerceAtLeast(0))
fun champs(l: Any?, nom: String): List<Any?> = liste(l).map { champ(it, nom) }

/** Retire la première valeur égale ; la liste reste la même si elle ne la contient pas. */
fun sansPremier(l: Any?, valeur: Any?): List<Any?> {
    val copie = liste(l).toMutableList()
    val i = copie.indexOfFirst { egal(it, valeur) }
    if (i >= 0) copie.removeAt(i)
    return copie
}

fun majuscules(v: Any?): String = texte(v).uppercase(Locale.FRENCH)
fun minuscules(v: Any?): String = texte(v).lowercase(Locale.FRENCH)
fun remplacer(cherche: Any?, remplace: Any?, dans: Any?): String =
    texte(cherche).let { if (it.isEmpty()) texte(dans) else texte(dans).replace(it, texte(remplace)) }

// ─── JSON ──────────────────────────────────────────────────────────────────

/** Plus de 500 niveaux les uns dans les autres : lu niveau par niveau, un tel texte fermerait l'application. Aucune vraie réponse n'en a autant. */
fun jsonTropProfond(texte: String): Boolean {
    var niveau = 0
    var dansUnTexte = false
    var i = 0
    while (i < texte.length) {
        when (texte[i]) {
            '\\' -> if (dansUnTexte) i++
            '"' -> dansUnTexte = !dansUnTexte
            '[', '{' -> if (!dansUnTexte && ++niveau > 500) return true
            ']', '}' -> if (!dansUnTexte) niveau--
        }
        i++
    }
    return false
}

/** Un texte JSON en valeur Humalis ; rien s'il n'en est pas un. */
fun lireJson(texte: String): Any? = if (jsonTropProfond(texte)) null else try {
    depuisJson(JSONTokener(texte).nextValue())
} catch (e: Exception) {
    null
}

fun depuisJson(v: Any?): Any? = when (v) {
    null, JSONObject.NULL -> null
    is JSONObject -> v.keys().asSequence().associateWith { depuisJson(v.opt(it)) }
    is JSONArray -> (0 until v.length()).map { depuisJson(v.opt(it)) }
    is Number -> v.toDouble()
    else -> v
}

fun versJson(v: Any?): String = enJsonHumalis(v)
${MATHS_EXACTES_KT}
${DECIMAUX_OCTETS_KT}
${ALGEBRE_KT}
${STATISTIQUES_KT}
${FOURIER_KT}
${EDO_KT}
`;

export const INTERFACE_KT = String.raw`// Produit par Humalis : les messages, la confirmation, la ligne, la grille et les images.
package PAQUET

import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.input.key.isAltPressed
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.isMetaPressed
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.semantics.SemanticsPropertyReceiver
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext

/** Le contexte de l'application, posé au démarrage : pour le presse-papiers, le partage et la mémoire. */
@SuppressLint("StaticFieldLeak")
object Appli {
    lateinit var contexte: Context
}

// ─── Les messages ──────────────────────────────────────────────────────────

class MessageHumalis(val texte: String, val genre: String, val duree: Long, val persistant: Boolean, val action: Pair<String, suspend () -> Unit>?)

object Messages {
    val enCours = mutableStateListOf<MessageHumalis>()

    fun afficher(texte: String, genre: String = "info", duree: Long = 4000, persistant: Boolean = false, action: Pair<String, suspend () -> Unit>? = null) {
        enCours.add(MessageHumalis(texte, genre, duree, persistant, action))
    }
}

// ─── Une valeur qui se refuse ne ferme pas l'application ────────────────────

/** Les erreurs rattrapées par l'application : le journal de l'appareil, et la capture des erreurs si le projet en a une. */
object ErreursRattrapees {
    private val dites = HashSet<String>()
    var signaler: ((Throwable) -> Unit)? = null

    /** La raison, et la ligne Humalis qui l'a demandée ; la même ne s'écrit qu'une fois. */
    fun noter(erreur: Throwable) {
        val ligne = HumalisLignes.ligne(erreur)
        val raison = (erreur.message ?: erreur.javaClass.simpleName) + if (ligne.isEmpty()) "" else " (" + ligne + ")"
        if (synchronized(dites) { dites.size < 200 && dites.add(raison) }) android.util.Log.w("Humalis", raison)
    }
}

/**
 * Une valeur lue pendant l'affichage : une date illisible, une position hors de la liste, un texte qui n'est pas un nombre donnent
 * une valeur vide, et le journal dit pourquoi. Dans une action, la même erreur arrive à « essayer », ou s'affiche.
 */
inline fun <T> valeurOuVide(vide: T, lire: () -> T): T = try { lire() } catch (erreur: Exception) {
    if (erreur is java.util.concurrent.CancellationException) throw erreur
    ErreursRattrapees.noter(erreur)
    vide
}

/** Une action dont une valeur se refuse, hors d'« essayer » : elle s'arrête là et le dit, sans fermer l'application. */
inline fun actionHumalis(faire: () -> Unit) {
    try { faire() } catch (erreur: Exception) {
        if (erreur is java.util.concurrent.CancellationException) throw erreur
        ErreursRattrapees.noter(erreur)
        if (erreur !is ErreurHumalis) ErreursRattrapees.signaler?.invoke(erreur)
        // Une action rejouée sans arrêt (une minuterie, un jeu) ne le dit qu'une fois tant que le message est à l'écran.
        val raison = (erreur as? ErreurHumalis)?.raison ?: ("Une erreur est survenue : " + (erreur.message ?: ""))
        if (Messages.enCours.none { it.texte == raison }) Messages.afficher(raison, "erreur")
    }
}

/** Un mot de passe montré se cache de nouveau dès qu'un événement le lit (l'envoi du formulaire, la connexion). */
object SecretsHumalis {
    var tour by mutableIntStateOf(0)
        private set
    fun cacher() { tour += 1 }
}

/** « Entrée » d'un clavier branché, dans un champ d'une ligne : ferme le clavier et envoie le formulaire, comme la touche ✓ de l'écran. Tenue, une seule fois. */
@Composable
fun Modifier.entreeEnvoie(envoyer: () -> Unit): Modifier {
    val clavier = androidx.compose.ui.platform.LocalSoftwareKeyboardController.current
    return onPreviewKeyEvent { touche ->
        val code = touche.nativeKeyEvent.keyCode
        if (code != android.view.KeyEvent.KEYCODE_ENTER && code != android.view.KeyEvent.KEYCODE_NUMPAD_ENTER) return@onPreviewKeyEvent false
        if (touche.type == androidx.compose.ui.input.key.KeyEventType.KeyDown && touche.nativeKeyEvent.repeatCount == 0) { clavier?.hide(); envoyer() }
        true
    }
}

/** L'œil d'un mot de passe : montrer ce qu'on a tapé, puis le cacher. */
@Composable
fun OeilHumalis(visible: MutableState<Boolean>, dessin: androidx.compose.ui.graphics.vector.ImageVector) {
    IconButton(onClick = { visible.value = !visible.value }) { Icon(dessin, if (visible.value) "Masquer le mot de passe" else "Afficher le mot de passe") }
}

/** Le calendrier de Material 3 : il s'ouvre sur la date AAAA-MM-JJ déjà écrite, et rend la date choisie sous cette même forme. */
@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun ChoixDateHumalis(valeur: String, changer: (String) -> Unit, fermer: () -> Unit) {
    val depart = remember(valeur) {
        runCatching { java.time.LocalDate.parse(valeur.trim()).atStartOfDay(java.time.ZoneOffset.UTC).toInstant().toEpochMilli() }.getOrNull()
    }
    val etat = androidx.compose.material3.rememberDatePickerState(initialSelectedDateMillis = depart)
    androidx.compose.material3.DatePickerDialog(
        onDismissRequest = fermer,
        confirmButton = {
            TextButton(
                onClick = {
                    etat.selectedDateMillis?.let { ms ->
                        val d = java.time.Instant.ofEpochMilli(ms).atZone(java.time.ZoneOffset.UTC).toLocalDate()
                        changer(String.format(java.util.Locale.ROOT, "%04d-%02d-%02d", d.year, d.monthValue, d.dayOfMonth))
                    }
                    fermer()
                },
                enabled = etat.selectedDateMillis != null,
            ) { Text("Confirmer") }
        },
        dismissButton = { TextButton(onClick = fermer) { Text("Annuler") } },
    ) { androidx.compose.material3.DatePicker(etat) }
}

/** L'horloge de Material 3 : elle s'ouvre sur l'heure HH:MM déjà écrite, et rend l'heure choisie sous cette même forme. */
@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun ChoixHeureHumalis(nom: String, valeur: String, changer: (String) -> Unit, fermer: () -> Unit) {
    val (h, m) = remember(valeur) {
        val lu = Regex("^(\\d{1,2}):(\\d{2})$").matchEntire(valeur.trim())
        val heure = lu?.groupValues?.get(1)?.toIntOrNull()
        val minute = lu?.groupValues?.get(2)?.toIntOrNull()
        if (heure != null && minute != null && heure in 0..23 && minute in 0..59) heure to minute
        else java.time.LocalTime.now().let { it.hour to it.minute }
    }
    val etat = androidx.compose.material3.rememberTimePickerState(initialHour = h, initialMinute = m, is24Hour = true)
    AlertDialog(
        onDismissRequest = fermer,
        title = { Text(nom) },
        text = { androidx.compose.material3.TimePicker(etat) },
        confirmButton = {
            TextButton(onClick = {
                changer(String.format(java.util.Locale.ROOT, "%02d:%02d", etat.hour, etat.minute))
                fermer()
            }) { Text("Confirmer") }
        },
        dismissButton = { TextButton(onClick = fermer) { Text("Annuler") } },
    )
}

/** Le bouton d'ouverture du calendrier ou de l'horloge dans un champ Material. */
@Composable
fun BoutonDateHeureHumalis(genre: String, nom: String, valeur: String, actif: Boolean, dessin: androidx.compose.ui.graphics.vector.ImageVector, changer: (String) -> Unit) {
    var ouvert by remember { mutableStateOf(false) }
    IconButton(onClick = { ouvert = true }, enabled = actif) { Icon(dessin, "Choisissez…" + " : " + nom) }
    if (ouvert && actif) {
        if (genre == "date") ChoixDateHumalis(valeur, changer) { ouvert = false }
        else ChoixHeureHumalis(nom, valeur, changer) { ouvert = false }
    }
}

/** Le dernier message, en bas de l'écran, lu par TalkBack ; il disparaît seul, sauf « sans disparaitre ». */
@Composable
fun MessagesHumalis(lancer: (suspend () -> Unit) -> Unit) {
    val message = Messages.enCours.lastOrNull() ?: return
    LaunchedEffect(message) {
        if (!message.persistant) {
            delay(message.duree)
            Messages.enCours.remove(message)
        }
    }
    val (fond, encre) = when (message.genre) {
        "erreur" -> Color(0xFFB3261E) to Color.White
        "reussite" -> Color(0xFF1B6E3A) to Color.White
        "avertissement" -> Color(0xFF8A5A00) to Color.White
        else -> Color(0xFF313033) to Color.White
    }
    Box(Modifier.fillMaxSize().padding(16.dp), contentAlignment = Alignment.BottomCenter) {
        androidx.compose.foundation.layout.Row(
            Modifier.fillMaxWidth().background(fond, RoundedCornerShape(12.dp)).padding(horizontal = 16.dp, vertical = 12.dp).semantics { liveRegion = LiveRegionMode.Polite },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(message.texte, color = encre, modifier = Modifier.weight(1f))
            message.action?.let { (libelle, actions) ->
                TextButton(onClick = { Messages.enCours.remove(message); lancer(actions) }) { Text(libelle, color = encre) }
            }
            if (message.persistant) TextButton(onClick = { Messages.enCours.remove(message) }) { Text("Fermer", color = encre) }
        }
    }
}

// ─── La confirmation ───────────────────────────────────────────────────────

class QuestionHumalis(val question: String, val oui: String, val non: String, val reponse: CompletableDeferred<Boolean>)

object Confirmations {
    var enCours by mutableStateOf<QuestionHumalis?>(null)
}

/** « confirmer "…" : » : la question attend la réponse de la personne. */
suspend fun confirmer(question: String, oui: String, non: String): Boolean {
    val q = QuestionHumalis(question, oui, non, CompletableDeferred())
    Confirmations.enCours = q
    return try { q.reponse.await() } finally { if (Confirmations.enCours === q) Confirmations.enCours = null }
}

@Composable
fun ConfirmationHumalis() {
    val q = Confirmations.enCours ?: return
    AlertDialog(
        onDismissRequest = { q.reponse.complete(false) },
        text = { Text(q.question) },
        confirmButton = { TextButton(onClick = { q.reponse.complete(true) }) { Text(q.oui) } },
        dismissButton = { TextButton(onClick = { q.reponse.complete(false) }) { Text(q.non) } },
    )
}

// ─── Le système ────────────────────────────────────────────────────────────

/** Ce qu'un badge montre : rien pour un texte vide ou 0 ; « 99+ » au-delà de 99. */
fun badgeHumalis(t: String): String? { val n = t.trim().toBigDecimalOrNull()?.toDouble(); return if (t.isBlank() || n == 0.0) null else if ((n ?: 0.0) > 99) "99+" else t }

/** « secret » : la bulle d'Android ne montre pas ce qui vient d'être copié ; une valeur réservée par le serveur se reconnaît seule. */
fun copier(texte: String, message: String?, secret: Boolean = false) {
    val presse = Appli.contexte.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    val copie = ClipData.newPlainText("texte", texte)
    if (secret || ValeursReservees.contient(texte)) copie.description.extras = android.os.PersistableBundle().apply { putBoolean("android.content.extra.IS_SENSITIVE", true) }
    presse.setPrimaryClip(copie)
    if (message != null) Messages.afficher(message, "reussite")
}

fun partager(texte: String, titre: String?) {
    val envoi = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_TEXT, texte)
        if (titre != null) putExtra(Intent.EXTRA_SUBJECT, titre)
    }
    Appli.contexte.startActivity(Intent.createChooser(envoi, titre).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}

/** Vérifie une adresse ouverte hors de l'application (navigateur, courriel sans pièce jointe, téléphone), comme sur Windows. */
internal fun adresseExterneSureHumalis(propre: String): String? {
    if (propre.isEmpty() || propre.length > 4096) return null
    for (c in propre) {
        val v = c.code
        if (v <= 0x20 || v == 0x22 || v == 0x7F || v == 0x200B || v == 0x200E || v == 0x200F || v == 0x2028 || v == 0x2029 || v == 0xFEFF || (v in 0x202A..0x202E) || (v in 0x2066..0x2069)) {
            return null
        }
    }
    // Lue à la main : java.net.URI refuse des adresses courantes (« mon_site.exemple.fr », « été.fr », « ?q=a|b »).
    val schema = propre.substringBefore(':', "").lowercase(java.util.Locale.ROOT)
    return when (schema) {
        "https", "http" -> {
            val suite = propre.substring(schema.length + 1)
            val autorite = suite.removePrefix("//").takeWhile { it != '/' && it != '?' && it != '#' }
            // « \\ » vaut « / » pour un navigateur : l'hôte affiché ne serait pas l'hôte ouvert.
            if (!suite.startsWith("//") || propre.contains('\\') || autorite.contains('@') || autorite.substringBeforeLast(':').isEmpty() || autorite.startsWith(":")) null else propre
        }
        "mailto" -> {
            val specifique = propre.substring(schema.length + 1)
            val q = specifique.indexOf('?')
            if (q >= 0) {
                val permis = setOf("to", "cc", "bcc", "subject", "body")
                val requete = specifique.substring(q + 1).substringBefore('#')
                for (morceau in requete.split('&', ';')) {
                    if (morceau.isEmpty()) continue
                    val brut = morceau.substringBefore('=')
                    val champ = try { java.net.URLDecoder.decode(brut.replace("+", "%2B"), "UTF-8") } catch (_: Exception) { return null }
                    if (champ.trim().lowercase(java.util.Locale.ROOT) !in permis) return null
                }
            }
            propre
        }
        "tel" -> {
            val specifique = propre.substring(schema.length + 1)
            if (specifique.contains('?') || specifique.contains('#')) return null
            val numero = try { java.net.URLDecoder.decode(specifique.replace("+", "%2B"), "UTF-8").replace(" ", "") } catch (_: Exception) { return null }
            if (!Regex("^\\+?[0-9][0-9\\-.()]{0,31}$").matches(numero)) null else "tel:" + numero
        }
        else -> null
    }
}
// FIN_ADRESSE_EXTERNE_SURE

/** Une adresse externe (https, mailto, tel) s'ouvre dans l'application du système ; les autres sont écartées. */
fun ouvrirExterne(adresse: String) {
    // « /images/logo.svg » : un fichier du site, qui n'est pas dans l'application ; il s'ouvre sur le site en ligne
    // (bloc « site : », ligne « adresse »), sinon sur le serveur.
    val lue = adresse.trim()
    val site = Configuration.ADRESSE_DU_SITE.ifEmpty { Configuration.SERVEUR.trimEnd('/') }
    val propre = if (lue.startsWith("/") && !lue.startsWith("//")) site + lue else lue
    val sure = adresseExterneSureHumalis(propre) ?: run { Messages.afficher("Ce lien ne peut pas s'ouvrir.", "erreur"); return }
    try {
        Appli.contexte.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(sure)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (e: Exception) {
        Messages.afficher("Aucune application ne sait ouvrir cette adresse.", "erreur")
    }
}

// ─── La mise en page ───────────────────────────────────────────────────────

/** « ligne : » : les éléments côte à côte, qui passent à la ligne quand la place manque. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LigneHumalis(modifier: Modifier = Modifier, espacement: Dp = 12.dp, repartition: String = "debut", alignement: Alignment.Vertical = Alignment.CenterVertically, contenu: @Composable () -> Unit) {
    val horizontal = when (repartition) {
        "centree" -> Arrangement.spacedBy(espacement, Alignment.CenterHorizontally)
        "fin" -> Arrangement.spacedBy(espacement, Alignment.End)
        "entre", "espacee" -> Arrangement.SpaceBetween
        else -> Arrangement.spacedBy(espacement)
    }
    FlowRow(modifier, horizontalArrangement = horizontal, verticalArrangement = Arrangement.spacedBy(espacement), itemVerticalAlignment = alignement) { contenu() }
}

/** « quand l'utilisateur survole … » : la souris, le pavé tactile ou le stylet entre sur l'élément. */
fun Modifier.survolHumalis(action: () -> Unit): Modifier = this.pointerInput(Unit) {
    awaitPointerEventScope {
        while (true) {
            if (awaitPointerEvent().type == PointerEventType.Enter) action()
        }
    }
}

/**
 * « sur telephone : » : le bloc n'est montré que sur ces appareils. Un ordinateur (ChromeOS, Android sur PC) ;
 * une tablette dès 600 dp sur le plus petit côté ; sinon un téléphone.
 */
@Composable
fun SurAppareilHumalis(appareils: List<String>, contenu: @Composable () -> Unit) {
    val contexte = androidx.compose.ui.platform.LocalContext.current
    val configuration = androidx.compose.ui.platform.LocalConfiguration.current
    val actuel = when {
        contexte.packageManager.hasSystemFeature("android.hardware.type.pc") -> "ordinateur"
        configuration.smallestScreenWidthDp >= 600 -> "tablette"
        else -> "telephone"
    }
    if (actuel in appareils) contenu()
}

/** « grille : » : des colonnes de même largeur. */
@Composable
fun GrilleHumalis(colonnes: Int, modifier: Modifier = Modifier, espacement: Dp = 16.dp, contenu: @Composable () -> Unit) {
    Layout(contenu, modifier.fillMaxWidth()) { enfants, contraintes ->
        val n = colonnes.coerceAtLeast(1)
        val ecart = espacement.roundToPx()
        val largeur = ((contraintes.maxWidth - ecart * (n - 1)) / n).coerceAtLeast(0)
        val places = enfants.map { it.measure(Constraints(minWidth = largeur, maxWidth = largeur)) }
        val rangees = places.chunked(n)
        val hauteurs = rangees.map { r -> r.maxOf { it.height } }
        val total = hauteurs.sum() + ecart * (rangees.size - 1).coerceAtLeast(0)
        layout(contraintes.maxWidth, total) {
            var y = 0
            rangees.forEachIndexed { i, r ->
                r.forEachIndexed { j, p -> p.placeRelative(j * (largeur + ecart), y) }
                y += hauteurs[i] + ecart
            }
        }
    }
}

// ─── Les images ────────────────────────────────────────────────────────────

internal val imagesLues = java.util.concurrent.ConcurrentHashMap<String, Bitmap>()
internal val dessinsSvgLus = java.util.concurrent.ConcurrentHashMap<String, IconeDessin>()
@Volatile private var finsImagesLues = -1
/** Les images d'une personne partent avec elle, tout de suite. */
private val oublierSesImages by lazy { Session.quandPersonnePartie.add { imagesLues.clear(); dessinsSvgLus.clear() } }

/** Vrai uniquement pour l'adresse exacte du serveur du projet (même schéma https ou local, même hôte, même port, sans identifiants). */
internal fun memeServeurPourJetonHumalis(cible: String, serveur: String): Boolean {
    val u = try { java.net.URI(cible) } catch (_: Exception) { return false }
    val s = try { java.net.URI(serveur.trim()) } catch (_: Exception) { return false }
    if (u.rawUserInfo != null || s.rawUserInfo != null) return false
    val schema = u.scheme?.lowercase(java.util.Locale.ROOT) ?: return false
    val schemaServeur = s.scheme?.lowercase(java.util.Locale.ROOT) ?: return false
    if (schema != schemaServeur) return false
    val hote = u.host?.lowercase(java.util.Locale.ROOT) ?: return false
    val hoteServeur = s.host?.lowercase(java.util.Locale.ROOT) ?: return false
    if (hote != hoteServeur) return false
    val local = hote in setOf("10.0.2.2", "localhost", "127.0.0.1", "::1", "[::1]")
    if (schema != "https" && !(schema == "http" && local)) return false
    fun portDe(uri: java.net.URI, sch: String) = if (uri.port != -1) uri.port else if (sch == "https") 443 else if (sch == "http") 80 else -1
    val port = portDe(u, schema)
    if (port <= 0 || port != portDe(s, schemaServeur)) return false
    val base = s.rawPath?.trimEnd('/') ?: ""
    if (base.isNotEmpty()) {
        val chemin = u.rawPath ?: ""
        if (chemin != base && !chemin.startsWith(base + "/")) return false
    }
    return true
}

/** Lit une image HTTP(S) sans jamais laisser une redirection emporter le jeton de session vers un autre hôte. */
internal fun lireImageDistanteHumalis(
    depart: String,
    serveur: String,
    jeton: String?,
    lireOctets: (java.io.InputStream) -> ByteArray,
): Pair<Int, ByteArray?> {
    var courante = depart
    for (saut in 0..5) {
        val u = try { java.net.URI(courante) } catch (_: Exception) { return 0 to null }
        val schema = u.scheme?.lowercase(java.util.Locale.ROOT)
        if (schema != "http" && schema != "https") return 0 to null
        val connexion = (URL(courante).openConnection() as HttpURLConnection).apply {
            instanceFollowRedirects = false
            useCaches = false
            connectTimeout = 10000
            readTimeout = 15000
            if (!jeton.isNullOrEmpty() && memeServeurPourJetonHumalis(courante, serveur)) {
                setRequestProperty("Authorization", "Bearer " + jeton)
                setRequestProperty("x-humalis-mobile", "1")
            }
        }
        try {
            val code = connexion.responseCode
            if (code in listOf(301, 302, 303, 307, 308)) {
                val cible = connexion.getHeaderField("Location")?.trim()?.takeIf { it.isNotEmpty() } ?: return 0 to null
                courante = URL(URL(courante), cible).toString()
                continue
            }
            if (code !in 200..299) return code to null
            return code to connexion.inputStream.use(lireOctets)
        } finally {
            connexion.disconnect()
        }
    }
    return 0 to null
}

/** Décode une adresse « data: » (en base64, en texte brut ou encodée en pourcentages, comme les SVG en ligne). */
internal fun lireDataUriHumalis(source: String): ByteArray? {
    val virgule = source.indexOf(',')
    if (virgule < 5) return null
    val entete = source.substring(5, virgule)
    val corps = source.substring(virgule + 1)
    if (entete.split(';').any { it.trim().equals("base64", ignoreCase = true) }) {
        return try { java.util.Base64.getMimeDecoder().decode(corps) } catch (_: Exception) { null }
    }
    val texte = if (Regex("%[0-9A-Fa-f]{2}").containsMatchIn(corps)) {
        try { java.net.URLDecoder.decode(corps.replace("+", "%2B"), "UTF-8") } catch (_: Exception) { corps }
    } else corps
    return texte.toByteArray(Charsets.UTF_8)
}

/** Vrai si les octets lus sont ceux d'un dessin vectoriel SVG. */
internal fun estSvgHumalis(octets: ByteArray): Boolean {
    if (octets.isEmpty()) return false
    val apercu = try { String(octets, 0, minOf(octets.size, 4096), Charsets.UTF_8) } catch (_: Exception) { return false }
    val debut = apercu.removePrefix("\uFEFF")
        .replace(Regex("<!--[\\s\\S]*?-->"), "")
        .replace(Regex("<\\?[\\s\\S]*?\\?>"), "")
        .replace(Regex("<!DOCTYPE[^>]*>", RegexOption.IGNORE_CASE), "")
        .trimStart()
    return debut.startsWith("<svg", ignoreCase = true)
}

internal suspend fun chargerImageOuSvg(source: String): Pair<Bitmap?, IconeDessin?> = withContext(Dispatchers.IO) {
    oublierSesImages
    val fins = Session.fins
    if (finsImagesLues != fins) {
        imagesLues.clear()
        dessinsSvgLus.clear()
        finsImagesLues = fins
    }
    if (source.isBlank()) return@withContext null to null
    val propre = source.removePrefix("./")
    DessinsSvgProjet.table[source]?.let { return@withContext null to it }
    DessinsSvgProjet.table[propre]?.let { return@withContext null to it }
    dessinsSvgLus[source]?.let { return@withContext null to it }
    imagesLues[source]?.let { return@withContext it to null }
    suspend fun distante(url: String): ByteArray? {
        val jeton = Session.jeton
        var rep = lireImageDistanteHumalis(url, Configuration.SERVEUR, jeton) { octetsBornes(it) }
        if (rep.first == 401 && jeton != null && memeServeurPourJetonHumalis(url, Configuration.SERVEUR)) {
            val neuf = Session.jetonNeuf("Bearer " + jeton)
            if (neuf != null) rep = lireImageDistanteHumalis(url, Configuration.SERVEUR, neuf) { octetsBornes(it) }
        }
        return rep.second
    }
    try {
        val octets: ByteArray = when {
            source.startsWith("http://") || source.startsWith("https://") -> distante(source) ?: return@withContext null to null
            source.startsWith("//") -> distante("https:" + source) ?: return@withContext null to null
            source.startsWith("/") -> {
                val local = runCatching { Appli.contexte.assets.open(source.removePrefix("/")).use { it.readBytes() } }.getOrNull()
                if (local != null) local
                else {
                    val baseServeur = Configuration.SERVEUR.trimEnd('/')
                    val baseSite = Configuration.ADRESSE_DU_SITE.trimEnd('/')
                    distante(baseServeur + source)
                        ?: (if (baseSite.isNotEmpty() && baseSite != baseServeur) distante(baseSite + source) else null)
                        ?: return@withContext null to null
                }
            }
            // Une photo prise ou un fichier choisi, gardé par l'application.
            source.startsWith("file://") -> java.io.File(source.removePrefix("file://")).inputStream().use { octetsBornes(it) }
            source.startsWith("content://") -> Appli.contexte.contentResolver.openInputStream(Uri.parse(source))!!.use { octetsBornes(it) }
            // Une image écrite en texte : la signature, un SVG ou une image envoyée par le serveur.
            source.startsWith("data:") -> lireDataUriHumalis(source) ?: return@withContext null to null
            else -> Appli.contexte.assets.open(propre).use { it.readBytes() }
        }
        if (estSvgHumalis(octets)) {
            val dessin = IconeDessin.depuisSvg(String(octets, Charsets.UTF_8)) ?: return@withContext null to null
            if (Session.fins == fins) dessinsSvgLus[source] = dessin
            return@withContext null to dessin
        }
        // Une grande photo est réduite à la taille de l'écran : elle ne remplit pas la mémoire.
        val bornes = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(octets, 0, octets.size, bornes)
        var reduction = 1
        while (bornes.outWidth / (reduction * 2) >= 1600 || bornes.outHeight / (reduction * 2) >= 1600) reduction *= 2
        val image = BitmapFactory.decodeByteArray(octets, 0, octets.size, BitmapFactory.Options().apply { inSampleSize = reduction })
        image?.also { if (Session.fins == fins) imagesLues[source] = it } to null
    } catch (e: Exception) {
        null to null
    } catch (e: StackOverflowError) {
        // Une image abîmée ou piégée laisse sa description : elle ne ferme pas l'application.
        null to null
    } catch (e: OutOfMemoryError) {
        null to null
    }
}

internal suspend fun chargerImage(source: String): Bitmap? = withContext(Dispatchers.IO) {
    imagesLues[source]?.let { return@withContext it }
    val (bmp, svg) = chargerImageOuSvg(source)
    if (bmp != null) return@withContext bmp
    val fins = Session.fins
    svg?.enBitmap()?.also { if (Session.fins == fins) imagesLues[source] = it }
}

/** L'état de lecture d'une image : en cours (« fini = false »), chargée, ou introuvable (« fini = true » sans image). */
internal class EtatImageHumalis(val photo: Bitmap? = null, val svg: IconeDessin? = null, val fini: Boolean = false)

/** L'icône vectorielle d'une image absente ou illisible : cadre photo avec montagnes, soleil et barre d'échec. */
internal fun peindreImageEnEchecHumalis(d: DrawScope, teinte: Color, cote: Float) {
    if (cote <= 4f) return
    with(d) {
        val trait = (cote * 0.085f).coerceIn(1.25f, 3f)
        val x0 = (size.width - cote) / 2f
        val y0 = (size.height - cote) / 2f
        val coin = cote * 0.16f
        drawRoundRect(teinte, Offset(x0, y0), Size(cote, cote), CornerRadius(coin, coin), Stroke(width = trait))
        drawCircle(teinte, radius = cote * 0.09f, center = Offset(x0 + cote * 0.68f, y0 + cote * 0.32f))
        val montagne = Path().apply {
            moveTo(x0 + cote * 0.14f, y0 + cote * 0.78f)
            lineTo(x0 + cote * 0.40f, y0 + cote * 0.48f)
            lineTo(x0 + cote * 0.58f, y0 + cote * 0.66f)
            lineTo(x0 + cote * 0.72f, y0 + cote * 0.54f)
            lineTo(x0 + cote * 0.86f, y0 + cote * 0.78f)
        }
        drawPath(montagne, teinte, style = Stroke(width = trait, cap = StrokeCap.Round, join = StrokeJoin.Round))
        drawLine(teinte, Offset(x0 + cote * 0.14f, y0 + cote * 0.14f), Offset(x0 + cote * 0.86f, y0 + cote * 0.86f), strokeWidth = trait, cap = StrokeCap.Round)
    }
}

/** Une image d'un fichier de l'application ou d'une adresse ; sans description, TalkBack l'ignore. */
@Composable
fun ImageHumalis(source: String, description: String?, modifier: Modifier = Modifier, remplir: Boolean = false) {
    val propre = source.removePrefix("./")
    val precompile = DessinsSvgProjet.table[source] ?: DessinsSvgProjet.table[propre]
    val dejaBmp = imagesLues[source]
    val dejaSvg = precompile ?: dessinsSvgLus[source]
    val etat by produceState(
        EtatImageHumalis(dejaBmp, dejaSvg, fini = source.isBlank() || dejaBmp != null || dejaSvg != null),
        source, Session.personne, Session.fins,
    ) {
        value = when {
            source.isBlank() -> EtatImageHumalis(fini = true)
            precompile != null -> EtatImageHumalis(svg = precompile, fini = true)
            else -> {
                val (bmp, svg) = chargerImageOuSvg(source)
                EtatImageHumalis(bmp, svg, fini = true)
            }
        }
    }
    val lue = etat.photo
    val svg = etat.svg
    if (svg != null) {
        val encre = androidx.compose.material3.LocalContentColor.current
        val peintre = remember(svg, encre) { svg.enPeintre(encre) }
        Image(peintre, description, modifier, contentScale = if (remplir) ContentScale.Crop else ContentScale.Fit)
        return
    }
    if (lue != null) {
        Image(lue.asImageBitmap(), description, modifier, contentScale = if (remplir) ContentScale.Crop else ContentScale.Fit)
        return
    }
    val semantique = if (!description.isNullOrEmpty()) {
        Modifier.semantics(mergeDescendants = true) {
            contentDescription = description
            role = Role.Image
        }
    } else Modifier
    val teinte = MaterialTheme.colorScheme.onSurfaceVariant
    if (!etat.fini) {
        Box(
            modifier.defaultMinSize(minWidth = 48.dp, minHeight = 48.dp).background(MaterialTheme.colorScheme.surfaceVariant).then(semantique),
            contentAlignment = Alignment.Center,
        ) {
            CircularProgressIndicator(Modifier.size(20.dp).clearAndSetSemantics { }, color = teinte, strokeWidth = 2.dp)
        }
        return
    }
    Box(
        modifier.defaultMinSize(minWidth = 48.dp, minHeight = 48.dp).background(MaterialTheme.colorScheme.surfaceVariant).padding(6.dp).then(semantique),
        contentAlignment = Alignment.Center,
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Canvas(Modifier.size(22.dp).clearAndSetSemantics { }) {
                peindreImageEnEchecHumalis(this, teinte, size.minDimension)
            }
            if (!description.isNullOrEmpty()) {
                Text(
                    description,
                    Modifier.clearAndSetSemantics { },
                    color = teinte,
                    style = MaterialTheme.typography.bodySmall,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

${ICONE_DESSIN_KT}

// ─── Le clavier ────────────────────────────────────────────────────────────

/** « controle+maj+k » : vrai si la touche pressée est celle-là, avec ces modificateurs. Sur Android, « controle » est Ctrl (ou Meta). */
fun correspond(evenement: androidx.compose.ui.input.key.KeyEvent, touches: String): Boolean {
    if (evenement.type != androidx.compose.ui.input.key.KeyEventType.KeyDown) return false
    val morceaux = touches.lowercase().split("+")
    val touche = morceaux.last()
    val mods = morceaux.dropLast(1)
    val controle = mods.any { it in listOf("controle", "ctrl", "commande", "cmd") }
    val maj = mods.any { it in listOf("maj", "majuscule", "shift") }
    val alt = mods.any { it in listOf("alt", "option") }
    if ((evenement.isCtrlPressed || evenement.isMetaPressed) != controle || evenement.isAltPressed != alt) return false
    val natif = evenement.nativeKeyEvent
    // Un signe dépend du clavier : la touche qui l'écrit, avec ou sans Maj.
    val signe = when (touche) { "plus" -> "+"; "moins" -> "-"; "/", "?", "\\" -> touche; else -> null }
    if (signe != null) {
        val ecrit = natif.getUnicodeChar(if (evenement.isShiftPressed) android.view.KeyEvent.META_SHIFT_ON else 0)
        return ecrit == signe[0].code || (signe == "\\" && natif.keyCode == android.view.KeyEvent.KEYCODE_BACKSLASH)
    }
    if (evenement.isShiftPressed != maj) return false
    val code = when (touche) {
        "entree" -> android.view.KeyEvent.KEYCODE_ENTER
        "echap" -> android.view.KeyEvent.KEYCODE_ESCAPE
        "espace" -> android.view.KeyEvent.KEYCODE_SPACE
        "tab", "tabulation" -> android.view.KeyEvent.KEYCODE_TAB
        "haut" -> android.view.KeyEvent.KEYCODE_DPAD_UP
        "bas" -> android.view.KeyEvent.KEYCODE_DPAD_DOWN
        "gauche" -> android.view.KeyEvent.KEYCODE_DPAD_LEFT
        "droite" -> android.view.KeyEvent.KEYCODE_DPAD_RIGHT
        "retour" -> android.view.KeyEvent.KEYCODE_DEL
        "suppr" -> android.view.KeyEvent.KEYCODE_FORWARD_DEL
        "debut" -> android.view.KeyEvent.KEYCODE_MOVE_HOME
        "fin" -> android.view.KeyEvent.KEYCODE_MOVE_END
        else -> if (touche.length > 1 && touche[0] == 'f') touche.drop(1).toIntOrNull()?.let { android.view.KeyEvent.KEYCODE_F1 + it - 1 } else null
    }
    if (code != null) return natif.keyCode == code
    // Une lettre ou un chiffre : le caractère que la touche écrit, sans les modificateurs.
    val ecrit = natif.getUnicodeChar(0)
    return ecrit != 0 && ecrit.toChar().lowercaseChar() == touche.firstOrNull()
}

// ─── L'état d'une requête ──────────────────────────────────────────────────

/** « produits est en chargement », « erreur de produits ». */
data class EtatRequete(val statut: String = "repos", val message: String = "")

/** Les valeurs d'un champ écrit dans un « pour chaque » : une par ligne, celle de départ tant que la personne n'y a rien mis. */
class ChampsDeLignes<T : Any>(private val depart: T) {
    private val valeurs = androidx.compose.runtime.mutableStateMapOf<Any?, T>()
    operator fun get(ligne: Any?): T = valeurs[ligne] ?: depart
    operator fun set(ligne: Any?, valeur: T) { valeurs[ligne] = valeur }
}

/**
 * L'identité des lignes d'une boucle qui contient des champs. Une ligne garde la sienne quand la liste change autour d'elle,
 * et quand un événement modifie sa fiche : par son identifiant, sinon par son contenu, sinon par sa place. Un autre texte ou un
 * autre nombre est une autre ligne. Ce que la personne a écrit dans une ligne la suit donc, et une ligne ajoutée part vide.
 */
class LignesHumalis {
    private val gardees = HashMap<String, List<Pair<Any?, String>>>()
    private var dernier = 0

    fun cles(liste: List<Any?>, dans: String): List<String> {
        // Une fiche avec un identifiant est cette ligne, quel que soit son contenu ; les autres se reconnaissent à leur contenu.
        val contenus = liste.map { v -> (v as? Map<*, *>)?.let { identifiant(it) }?.ifEmpty { null }?.let { IdentifiantDeLigne(it) } ?: v }
        val avant = gardees[dans] ?: emptyList()
        if (avant.size == contenus.size && avant.indices.all { avant[it].first == contenus[it] }) return avant.map { it.second }
        val prises = arrayOfNulls<String>(contenus.size)
        val libres = BooleanArray(avant.size) { true }
        val parContenu = HashMap<Any?, ArrayDeque<Int>>()
        avant.forEachIndexed { i, ligne -> parContenu.getOrPut(ligne.first) { ArrayDeque() }.addLast(i) }
        contenus.forEachIndexed { i, contenu ->
            val place = parContenu[contenu]?.removeFirstOrNull() ?: return@forEachIndexed
            prises[i] = avant[place].second
            libres[place] = false
        }
        // Une fiche modifiée sur place. Un autre identifiant, un autre texte ou un autre nombre est une autre ligne.
        if (avant.size == contenus.size) for (i in contenus.indices) if (prises[i] == null && libres[i] && contenus[i] is Map<*, *>) prises[i] = avant[i].second
        val cles = prises.map { it ?: "$dans#{++dernier}/" }
        gardees[dans] = contenus.mapIndexed { i, contenu -> contenu to cles[i] }
        return cles
    }

    private data class IdentifiantDeLigne(val id: String)
}

/** « La dernière requête gagne » : chaque demande reçoit un numéro ; seule la dernière partie écrit la valeur et son état. */
class JetonsRequetes {
    /** « fins » : combien de sessions s'étaient finies à son départ ; après la sortie d'une personne, sa réponse n'écrit plus rien. */
    private class Demande(val jeton: Int, val fins: Int, val envois: Int, val question: List<String>)
    private val demandes = HashMap<String, ArrayList<Demande>>()
    private val ecrites = HashMap<String, Int>()

    /** « question » : ce qui est demandé (source, adresse, filtres). Rien pour un envoi. */
    fun nouveau(variable: String, vararg question: Any?): Int {
        val toutes = demandes.getOrPut(variable) { ArrayList() }
        val n = (toutes.lastOrNull()?.jeton ?: 0) + 1
        toutes.add(Demande(n, Session.fins, envois.get(), question.map { it.toString() }))
        if (toutes.size > 8) toutes.removeAt(0)
        return n
    }

    /**
     * La dernière demande ; ou une autre qui pose la même question au même moment, tant qu'aucune plus récente n'a été écrite : la
     * vue de la dernière peut disparaître, et sa demande avec elle. Sa réponse à elle vaut autant.
     */
    fun estDernier(variable: String, jeton: Int): Boolean {
        val toutes = demandes[variable] ?: return false
        val une = toutes.lastOrNull { it.jeton == jeton } ?: return false
        if (une.fins != Session.fins || jeton < (ecrites[variable] ?: 0)) return false
        val derniere = toutes.last()
        return une === derniere || (une.question.isNotEmpty() && une.question == derniere.question && une.envois == derniere.envois)
    }

    /** La réponse va s'écrire : une demande plus ancienne ne la remplace plus. */
    fun prendre(variable: String, jeton: Int): Boolean = estDernier(variable, jeton).also { if (it) ecrites[variable] = jeton }

    companion object {
        /** Combien d'envois sont partis : une lecture d'avant un envoi ne vaut plus celle d'après. */
        private val envois = java.util.concurrent.atomic.AtomicInteger()
        fun unEnvoi() { envois.incrementAndGet() }
        /** Celui des variables partagées : une demande d'un composant rend dépassée celle d'un autre. */
        val partages = JetonsRequetes()
    }
}

/** Une variable « avec memorisee » : gardée sur l'appareil, relue au prochain lancement. */
class EtatMemorise(private val cle: String, depart: Any?, private val secret: Boolean = false) : MutableState<Any?> {
    private val etat = mutableStateOf(Memoire.lire(cle, depart, secret))
    override var value: Any?
        get() = etat.value
        set(v) {
            etat.value = v
            Memoire.ecrire(cle, v, secret)
        }
    override fun component1(): Any? = value
    override fun component2(): (Any?) -> Unit = { value = it }
}

/** Le clair et le sombre d'une couleur du thème. */
data class CouleurHumalis(val clair: Long, val sombre: Long) {
    @Composable
    fun lue(): Color = Color(if (Apparence.sombre()) sombre else clair)
}

/** Une liste de colonnes simple, pour le corps d'une page qui défile. */
@Composable
fun ColonneHumalis(modifier: Modifier = Modifier, espacement: Dp = 12.dp, alignement: Alignment.Horizontal = Alignment.Start, contenu: @Composable ColumnScope.() -> Unit) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(espacement), horizontalAlignment = alignement, content = contenu)
}

val RegionNavigationHumalis = SemanticsPropertyKey<String>("HumalisLandmark")
var SemanticsPropertyReceiver.regionNavigationHumalis by RegionNavigationHumalis

/** Un repère de navigation (<nav>, <header>, <footer>, <section>) distinct pour TalkBack. */
fun Modifier.regionHumalis(genre: String): Modifier = semantics {
    isTraversalGroup = true
    regionNavigationHumalis = genre
    stateDescription = when (genre) {
        "menu" -> "Navigation"
        "entete" -> "En-tête"
        "pied" -> "Pied de page"
        else -> "Section"
    }
}
`;

export const MEMOIRE_KT = String.raw`// Produit par Humalis : ce que l'application garde sur l'appareil.
package PAQUET

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Les valeurs « avec memorisee », en JSON ; celles « en secret » passent par le coffre. */
object Memoire {
    private val preferences by lazy { Appli.contexte.getSharedPreferences("humalis.memoire", Context.MODE_PRIVATE) }

    fun lire(cle: String, depart: Any?, secret: Boolean = false): Any? {
        val texte = (if (secret) Coffre.lire(cle) else preferences.getString(cle, null)) ?: return depart
        return lireJson(texte) ?: depart
    }

    fun ecrire(cle: String, valeur: Any?, secret: Boolean = false) {
        if (secret) Coffre.ecrire(cle, versJson(valeur)) else preferences.edit().putString(cle, versJson(valeur)).apply()
    }
}

/** Un coffre : chaque valeur est chiffrée par une clé que le Keystore d'Android garde hors de l'application. */
object Coffre {
    private const val ALIAS = "humalis.coffre"
    private val preferences by lazy { Appli.contexte.getSharedPreferences("humalis.coffre", Context.MODE_PRIVATE) }

    /** Un fil à la fois : deux premières ouvertures ensemble créeraient deux clés, et ce que la première a chiffré ne se relirait plus. */
    @Synchronized
    private fun cle(): SecretKey {
        val magasin = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (magasin.getEntry(ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        val generateur = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generateur.init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build(),
        )
        return generateur.generateKey()
    }

    /** La version du contenu : en tête, et dans les données associées avec le nom (une valeur ne change pas de nom). */
    private const val VERSION_COFFRE: Byte = 1

    private fun associees(nom: String) = byteArrayOf(VERSION_COFFRE) + "humalis.coffre".toByteArray(Charsets.UTF_8) + byteArrayOf(0) + nom.toByteArray(Charsets.UTF_8)

    fun ecrire(nom: String, valeur: String) {
        val chiffre = Cipher.getInstance("AES/GCM/NoPadding")
        chiffre.init(Cipher.ENCRYPT_MODE, cle())
        chiffre.updateAAD(associees(nom))
        val donnees = byteArrayOf(VERSION_COFFRE) + chiffre.iv + chiffre.doFinal(valeur.toByteArray(Charsets.UTF_8))
        preferences.edit().putString(nom, Base64.encodeToString(donnees, Base64.NO_WRAP)).apply()
    }

    fun lire(nom: String): String? = try {
        val donnees = Base64.decode(preferences.getString(nom, null) ?: return null, Base64.NO_WRAP)
        val versionnee = if (donnees.size > 1 + 12 + 16 && donnees[0] == VERSION_COFFRE) runCatching {
            val chiffre = Cipher.getInstance("AES/GCM/NoPadding")
            chiffre.init(Cipher.DECRYPT_MODE, cle(), GCMParameterSpec(128, donnees, 1, 12))
            chiffre.updateAAD(associees(nom))
            String(chiffre.doFinal(donnees, 13, donnees.size - 13), Charsets.UTF_8)
        }.getOrNull() else null
        // L'ancien contenu (l'iv d'abord, sans version ni données associées) reste lu.
        versionnee ?: lireAncien(donnees)
    } catch (e: Exception) {
        null
    }

    private fun lireAncien(donnees: ByteArray): String {
        val chiffre = Cipher.getInstance("AES/GCM/NoPadding")
        chiffre.init(Cipher.DECRYPT_MODE, cle(), GCMParameterSpec(128, donnees, 0, 12))
        return String(chiffre.doFinal(donnees, 12, donnees.size - 12), Charsets.UTF_8)
    }

    fun effacer(nom: String) {
        preferences.edit().remove(nom).apply()
    }
}
`;

export const SERVEUR_KT = String.raw`// Produit par Humalis : les requêtes vers le serveur et les API, et la session.
package PAQUET

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

const val PAS_DE_REPONSE = "Le serveur n'a pas répondu."

/** La raison d'un échec : une phrase écrite pour la personne, jamais le texte anglais du système. */
fun raisonDe(erreur: Throwable): String = (erreur as? ErreurHumalis)?.raison ?: PAS_DE_REPONSE

/** Une API existante (« source "…" : »). Un jeton secret n'est jamais dans l'application. */
data class SourceHumalis(
    val nom: String,
    val adresse: String,
    val entetes: List<Pair<String, String>> = emptyList(),
    /** Un jeton public : « autorisation », ou le nom d'un en-tête ou d'un paramètre. */
    val jeton: String? = null,
    val placeJeton: String = "autorisation",
    val nomJeton: String = "",
    val enveloppe: String? = null,
    val erreurDans: String? = null,
    val session: Boolean = false,
    /** « session astratra » : l'API donne elle-même la session. Une passerelle du serveur emploie seulement la sienne. */
    val compte: Boolean = session,
    val essais: Int = 2,
    val delai: Int = 10000,
    val noms: NomsDeSource = NomsDeSource(),
)

${NOMS_DE_CHAMPS_KT}

${REPONSES_KT}

private class Reponse(val code: Int, val corps: String, val cookies: List<String>, val reservee: Boolean = false)

/** Les textes venus d'une réponse que le serveur réserve (« Cache-Control: no-store ») : une clé, un code. En mémoire seulement, et pour cette session. */
object ValeursReservees {
    private val textes = LinkedHashSet<String>()
    @Synchronized fun noter(v: Any?) {
        when (v) {
            is String -> if (v.length >= 8) { textes.add(v); if (textes.size > 300) textes.remove(textes.first()) }
            is Map<*, *> -> v.values.forEach { noter(it) }
            is Iterable<*> -> v.forEach { noter(it) }
        }
    }
    @Synchronized fun contient(texte: String): Boolean = textes.any { it in texte }
    @Synchronized fun oublier() = textes.clear()
}

${ADRESSES_KT.trim()}

/** Vrai seulement pour une adresse de paiement https (ou http local de développement), sans userinfo ni hôte contourné. */
internal fun adressePaiementSureHumalis(url: String): Boolean {
    val propre = url.trim()
    if (propre.isEmpty() || propre.length > 4096) return false
    for (c in propre) {
        val v = c.code
        if (v <= 0x20 || v == 0x22 || v == 0x7F || v == 0x200B || v == 0x200E || v == 0x200F || v == 0x2028 || v == 0x2029 || v == 0xFEFF || (v in 0x202A..0x202E) || (v in 0x2066..0x2069)) {
            return false
        }
    }
    val schema = propre.substringBefore("://", "").lowercase(java.util.Locale.ROOT)
    val autorite = propre.substringAfter("://", "").takeWhile { it != '/' && it != '?' && it != '#' }
    if (propre.contains('\\') || autorite.contains('@')) return false
    val hote = (if (autorite.startsWith("[")) autorite.substringBefore(']') + "]" else autorite.substringBefore(':')).lowercase(java.util.Locale.ROOT)
    if (hote.isEmpty()) return false
    if (schema == "https") return true
    return schema == "http" && hote in setOf("10.0.2.2", "localhost", "127.0.0.1", "::1", "[::1]")
}
// FIN_ADRESSE_PAIEMENT_SURE

/** La réponse d'un envoi accepté ; elle peut être vide. */
class EnvoiReussi(val valeur: Any?)

/**
 * La preuve récente : avant une action sensible, une API existante répond 403 { code: "preuve_recente_requise" }. La
 * personne confirme avec sa clé d'accès, une seule fois pour toutes les requêtes refusées ensemble, puis chacune repart
 * une fois. Le serveur reste seul juge de la durée : rien n'est gardé ici.
 */
object PreuveRecente {
    /** La fenêtre de la clé d'accès (ClesAcces.kt), branchée au lancement ; sans elle, le refus de l'API s'affiche tel quel. */
    var demander: (suspend () -> Unit)? = null
    /** Le nombre de preuves déjà données : une requête le note avant de partir. */
    @Volatile
    var combien = 0
        private set
    private val portee = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var enCours: Deferred<String?>? = null

    fun demandee(code: Int, corps: String, source: SourceHumalis?): Boolean =
        demander != null && source?.compte == true && code == 403 && texte(champ(lireJson(corps), "code")) == "preuve_recente_requise"

    /** Attend une preuve donnée après « depuis » ; lève la raison si la personne renonce. */
    suspend fun assurer(depuis: Int) {
        // Des requêtes lancées ensemble peuvent revenir sur plusieurs fils : une seule ouvre la fenêtre. La demande en cours
        // se regarde d'abord : finie, elle a déjà augmenté le compte.
        val demande = synchronized(this) {
            enCours?.takeIf { it.isActive } ?: if (combien > depuis) return else portee.async {
                try {
                    demander?.invoke()
                    combien++
                    null
                } catch (e: ErreurHumalis) {
                    e.raison
                }
            }.also { enCours = it }
        }
        demande.await()?.let { throw ErreurHumalis(it) }
    }
}

object Serveur {
    /** Le jeton CSRF posé par le serveur : un visiteur sans connexion le renvoie avec ses envois. */
    private var jetonCsrf: String? = null

    private fun retenirCsrf(r: Reponse) {
        for (c in r.cookies) {
            val debut = c.indexOf("astratra_csrf=")
            if (debut >= 0) c.substring(debut + 14).takeWhile { it != ';' && it != ',' }.takeIf { it.isNotEmpty() }?.let { jetonCsrf = it }
        }
    }

    private fun encoder(t: String) = URLEncoder.encode(t, "UTF-8").replace("+", "%20")

    private fun adresseComplete(adresse: String, id: String?, source: SourceHumalis?, filtres: List<Pair<String, String>>): String {
        val base = (source?.adresse ?: Configuration.SERVEUR).trimEnd('/')
        val sure = adresseSure(adresse, id)
        val chemin = if (sure.startsWith("/")) sure else "/" + sure
        val parametres = filtres.filter { it.second.isNotEmpty() }.toMutableList()
        if (source?.jeton != null && source.placeJeton == "parametre") parametres.add(source.nomJeton to source.jeton)
        val requete = parametres.joinToString("&") { encoder(it.first) + "=" + encoder(it.second) }
        return base + chemin + if (requete.isEmpty()) "" else (if (chemin.contains("?")) "&" else "?") + requete
    }

    /** Un appel brut, sans cache, hors du fil de l'écran. */
    private suspend fun lancer(adresse: String, methode: String, corps: String?, entetes: Map<String, String>, delai: Int): Reponse = withContext(Dispatchers.IO) {
        if (methode != "GET") JetonsRequetes.unEnvoi()
        val connexion = URL(adresse).openConnection() as HttpURLConnection
        try {
            connexion.requestMethod = methode
            connexion.useCaches = false
            connexion.connectTimeout = delai
            connexion.readTimeout = delai
            connexion.instanceFollowRedirects = false
            entetes.forEach { (nom, valeur) -> connexion.setRequestProperty(nom, valeur) }
            if (corps != null) {
                connexion.doOutput = true
                connexion.setRequestProperty("Content-Type", "application/json")
                connexion.outputStream.use { it.write(corps.toByteArray(Charsets.UTF_8)) }
            }
            val code = connexion.responseCode
            val flux = if (code >= 400) connexion.errorStream else connexion.inputStream
            val texte = flux?.use { String(octetsBornes(it), Charsets.UTF_8) } ?: ""
            Reponse(code, texte, connexion.headerFields["Set-Cookie"] ?: emptyList(), (connexion.getHeaderField("Cache-Control") ?: "").contains("no-store", ignoreCase = true))
        } finally {
            connexion.disconnect()
        }
    }

    /** Les lectures sont rejouées après une coupure ; un envoi rejoué pourrait commander deux fois. */
    private suspend fun essayer(adresse: String, methode: String, corps: String?, entetes: Map<String, String>, source: SourceHumalis?): Reponse {
        val essais = if (methode == "GET") source?.essais ?: 0 else 0
        var tentative = 0
        while (true) {
            try {
                val r = lancer(adresse, methode, corps, entetes, source?.delai ?: 15000)
                if (tentative < essais && r.code in listOf(429, 502, 503, 504)) {
                    delay(if (tentative == 0) 500 else 1500)
                    tentative++
                    continue
                }
                return r
            } catch (e: IOException) {
                if (tentative < essais) {
                    delay(if (tentative == 0) 500 else 1500)
                    tentative++
                    continue
                }
                throw ErreurHumalis(PAS_DE_REPONSE, sansReseau = true)
            }
        }
    }

    /** Un envoi commencé va au bout, même si la page qui l'a fait est quittée pendant que le serveur répond ; une lecture s'arrête avec elle. */
    private suspend fun envoyerRequete(adresse: String, methode: String, corps: String?, source: SourceHumalis?, cleEnvoi: String? = null): Reponse =
        if (methode == "GET") envoyerMaintenant(adresse, methode, corps, source, cleEnvoi) else withContext(NonCancellable) { envoyerMaintenant(adresse, methode, corps, source, cleEnvoi) }

    private suspend fun envoyerMaintenant(adresse: String, methode: String, corps: String?, source: SourceHumalis?, cleEnvoi: String?): Reponse {
        val entetes = entetesDe(adresse, methode, source)
        // Le même numéro à chaque essai : le serveur ne fait le travail qu'une fois.
        if (cleEnvoi != null) entetes["X-Humalis-Envoi"] = cleEnvoi
        var r = essayer(adresse, methode, corps, entetes, source)
        val neuf = if (r.code == 401 && (source == null || source.session)) jetonNeuf(entetes, r, source) else null
        if (neuf != null) {
            entetes["Authorization"] = "Bearer " + neuf
            r = essayer(adresse, methode, corps, entetes, source)
        }
        retenirCsrf(r)
        return r
    }

    /**
     * Après un 401 : le jeton neuf avec lequel la requête peut repartir. Quand la session de l'API est toujours ouverte, le 401
     * est sa réponse (un mot de passe actuel faux) : elle est levée tout de suite, et un envoi ne part jamais deux fois.
     * Une requête garde le compte qui l'a envoyée : sans jeton au départ, ou quand le compte a changé, elle ne repart pas.
     */
    private suspend fun jetonNeuf(entetes: Map<String, String>, r: Reponse, source: SourceHumalis?): String? {
        val parti = entetes["Authorization"]
        if (source != null && source.compte && parti != null && parti == Session.jeton?.let { "Bearer " + it } && sessionOuverte(source)) throw refusSessionOuverte(r, source) ?: refus(r, source)
        return Session.jetonNeuf(parti)
    }

    /** Les en-têtes d'un appel : la session (ou le jeton CSRF d'un visiteur), et ceux de la source. */
    private suspend fun entetesDe(adresse: String, methode: String, source: SourceHumalis?): LinkedHashMap<String, String> {
        val entetes = linkedMapOf("Accept" to "application/json", "Accept-Language" to Configuration.LANGUE_ENVOYEE)
        val avecSession = source == null || source.session
        if (avecSession) entetes["x-humalis-mobile"] = "1"
        source?.entetes?.forEach { (nom, valeur) -> entetes[nom] = valeur }
        if (source?.jeton != null && source.placeJeton == "autorisation") entetes["Authorization"] = "Bearer " + source.jeton
        if (source?.jeton != null && source.placeJeton == "entete") entetes[source.nomJeton] = source.jeton
        val jeton = if (avecSession) Session.jeton else null
        if (jeton != null) entetes["Authorization"] = "Bearer " + jeton
        else if (avecSession && methode != "GET") {
            // Un visiteur : le serveur demande le jeton CSRF qu'il a posé à la première lecture.
            if (jetonCsrf == null) try { retenirCsrf(lancer(adresse, "GET", null, entetes, 10000)) } catch (e: IOException) { }
            jetonCsrf?.let {
                entetes["Cookie"] = "astratra_csrf=" + it
                entetes["x-csrf-token"] = it
            }
        }
        return entetes
    }

    /** « envoyer fichier … » : le fichier seul, ou un formulaire ; la progression va de 0 à 100. */
    suspend fun televerserOuEchouer(fichier: Any?, adresse: String, source: SourceHumalis? = null, corpsBrut: Boolean = false, champ: String = "fichier", attendue: Boolean = false, methode: String = "POST", progression: ((Double) -> Unit)? = null): Any? {
        val chemin = texte(champ(fichier, "chemin"))
        if (chemin.isEmpty()) throw ErreurHumalis("Choisissez d'abord un fichier.")
        // Un fichier choisi ou gardé par l'application, jamais celui qu'une fiche venue d'ailleurs désignerait.
        val contenu = FichiersGardes.ouvrir(chemin) ?: throw ErreurHumalis("Le fichier n'a pas pu être lu.")
        val mime = enTeteSur(texte(champ(fichier, "mime"))).ifEmpty { "application/octet-stream" }
        val url = adresseComplete(adresse, null, source, emptyList())
        // La méthode de la route : POST pour « creer », PATCH ou PUT pour « modifier ».
        val entetes = entetesDe(url, methode, source)
        val limite = "humalis-" + java.util.UUID.randomUUID()
        val debut = ("--#{limite}\r\nContent-Disposition: form-data; name=\"#{champ}\"; filename=\"" + enTeteSur(texte(champ(fichier, "nom"))) + "\"\r\nContent-Type: #{mime}\r\n\r\n").toByteArray()
        val fin = "\r\n--#{limite}--\r\n".toByteArray()
        progression?.invoke(0.0)
        val session = Session.fins
        val avancer: ((Double) -> Unit)? = progression?.let { dire -> { part: Double -> if (session == Session.fins) dire(part) } }
        val depuis = PreuveRecente.combien
        var r = withContext(Dispatchers.IO) { envoyerOctets(url, entetes, contenu, mime, corpsBrut, limite, debut, fin, avancer, methode) }
        Session.verifierEncoreLa(session)
        if (PreuveRecente.demandee(r.code, r.corps, source)) {
            PreuveRecente.assurer(depuis)
            avancer?.invoke(0.0)
            r = withContext(Dispatchers.IO) { envoyerOctets(url, entetes, contenu, mime, corpsBrut, limite, debut, fin, avancer, methode) }
            Session.verifierEncoreLa(session)
        }
        if (r.code !in 200..299) throw refusDe(r, source)
        progression?.invoke(100.0)
        if (source == null) return lireJson(r.corps)
        return if (!attendue || r.corps.isBlank()) null else source.noms.recus(lireReponse(r.corps, source.enveloppe))
    }

    /** Un nom de fichier dans un en-tête de formulaire : ses guillemets et ses fins de ligne n'y ajoutent rien (la règle du web). */
    private fun enTeteSur(t: String) = t.replace("\r", "%0D").replace("\n", "%0A").replace("\"", "%22")

    /** L'envoi lui-même, hors du fil de l'écran ; la progression est donnée à l'écran au fil de l'envoi. */
    private fun envoyerOctets(url: String, entetes: Map<String, String>, contenu: java.io.File, mime: String, corpsBrut: Boolean, limite: String, debut: ByteArray, fin: ByteArray, progression: ((Double) -> Unit)?, methode: String): Reponse {
        val ecran = android.os.Handler(android.os.Looper.getMainLooper())
        val connexion: HttpURLConnection
        try {
            connexion = URL(url).openConnection() as HttpURLConnection
            connexion.requestMethod = methode
            connexion.doOutput = true
            connexion.connectTimeout = 15000
            connexion.readTimeout = 60000
            for ((nom, valeur) in entetes) connexion.setRequestProperty(nom, valeur)
            connexion.setRequestProperty("Content-Type", if (corpsBrut) mime else "multipart/form-data; boundary=#{limite}")
            val total = contenu.length() + if (corpsBrut) 0 else debut.size + fin.size
            connexion.setFixedLengthStreamingMode(total)
            val sortie = connexion.outputStream
            var envoye = 0L
            if (!corpsBrut) { sortie.write(debut); envoye += debut.size }
            val entree = contenu.inputStream()
            val tampon = ByteArray(64 * 1024)
            var lus = entree.read(tampon)
            while (lus >= 0) {
                sortie.write(tampon, 0, lus)
                envoye += lus
                val part = Math.floor(Math.min(99.0, envoye * 100.0 / total))
                if (progression != null) ecran.post { progression(part) }
                lus = entree.read(tampon)
            }
            entree.close()
            if (!corpsBrut) sortie.write(fin)
            sortie.close()
            val code = connexion.responseCode
            val flux = if (code >= 400) connexion.errorStream else connexion.inputStream
            val texteRecu = flux?.use { String(octetsBornes(it, 8_388_608), Charsets.UTF_8) } ?: ""
            connexion.disconnect()
            return Reponse(code, texteRecu, emptyList())
        } catch (e: IOException) {
            throw ErreurHumalis(PAS_DE_REPONSE)
        }
    }

    /** « payer total pour commande » : le serveur prépare le paiement, qui s'ouvre dans le navigateur. */
    suspend fun payerOuEchouer(adresse: String, id: String) {
        val reponse = appel(adresse, "POST", fiche("retour" to "/"), id)
        val url = texte(champ(reponse, "url"))
        if (!adressePaiementSureHumalis(url)) throw ErreurHumalis("Le paiement n'a pas pu s'ouvrir.")
        ouvrirExterne(url)
    }

    suspend fun payer(adresse: String, id: String): Boolean = tenter { payerOuEchouer(adresse, id) } != null

    /** « demander a ia » : la réponse arrive morceau par morceau, et s'écrit au fur et à mesure ; « ia », une IA nommée du serveur. */
    suspend fun demanderIaOuEchouer(question: String, ia: String? = null, recevoir: (String) -> Unit) {
        val url = adresseComplete("/auth/ia", null, null, emptyList())
        val entetes = entetesDe(url, "POST", null)
        entetes["Accept"] = "text/event-stream"
        val ecran = android.os.Handler(android.os.Looper.getMainLooper())
        val erreur = withContext(Dispatchers.IO) { lireFlux(url, entetes, versJson(if (ia != null) fiche("question" to question, "ia" to ia) else fiche("question" to question))) { lue -> val morceau = texte(champ(lue, "t")); ecran.post { recevoir(morceau) } } }
        if (erreur != null) throw erreur
    }

    /**
     * Les outils IA (« comme demande », « avec l'image photo », « classer … parmi […] ») : une fiche ou une étiquette,
     * vérifiée par le serveur, arrive d'un coup ({ v }) ; un texte arrive au fil de l'eau, rassemblé.
     */
    suspend fun demanderIaAvecOuEchouer(envoi: Map<String, Any?>, recevoir: (Any?) -> Unit) {
        val url = adresseComplete("/auth/ia", null, null, emptyList())
        val entetes = entetesDe(url, "POST", null)
        entetes["Accept"] = "text/event-stream"
        val ecran = android.os.Handler(android.os.Looper.getMainLooper())
        val rassemble = StringBuilder()
        val erreur = withContext(Dispatchers.IO) {
            lireFlux(url, entetes, versJson(envoi)) { lue ->
                val m = lue as? Map<*, *>
                if (m != null && m.containsKey("v")) { val v = m["v"]; ecran.post { recevoir(v) } }
                else { rassemble.append(texte(champ(lue, "t"))); val t = rassemble.toString(); ecran.post { recevoir(t) } }
            }
        }
        if (erreur != null) throw erreur
    }

    suspend fun demanderIaAvec(envoi: Map<String, Any?>, recevoir: (Any?) -> Unit) {
        try { demanderIaAvecOuEchouer(envoi, recevoir) } catch (e: ErreurHumalis) { Messages.afficher(e.raison, "erreur") }
    }

    /** « classer … parmi […] dans humeur » : toujours l'une des étiquettes de la liste du serveur. */
    suspend fun classerIa(texteAClasser: String, parmi: Int, recevoir: (Any?) -> Unit) = demanderIaAvec(fiche("classer" to texteAClasser, "parmi" to parmi), recevoir)
    suspend fun classerIaOuEchouer(texteAClasser: String, parmi: Int, recevoir: (Any?) -> Unit) = demanderIaAvecOuEchouer(fiche("classer" to texteAClasser, "parmi" to parmi), recevoir)

    /**
     * Une image jointe (« avec l'image photo ») : une photo prise ou un fichier choisi, son aperçu, ou une adresse data: ;
     * 5 Mo au plus, JPEG, PNG, WebP ou GIF. Le serveur revérifie ses octets. Elle part au serveur : le fichier d'une fiche
     * venue d'ailleurs, ou une adresse « content:// » d'une autre application, ne s'ouvre pas.
     */
    fun imageIa(valeur: Any?): Map<String, Any?> {
        val types = listOf("image/jpeg", "image/png", "image/webp", "image/gif")
        val texteLu = valeur as? String
        if (texteLu != null && texteLu.startsWith("data:") && texteLu.contains(";base64,")) {
            val type = texteLu.substring(5, texteLu.indexOf(";base64,"))
            val donnees = texteLu.substring(texteLu.indexOf(";base64,") + 8)
            if (type !in types) throw ErreurHumalis("L'image doit être une image JPEG, PNG, WebP ou GIF.")
            if (donnees.length > 5 * 1024 * 1024 / 3 * 4 + 4) throw ErreurHumalis("L'image dépasse 5 Mo.")
            return fiche("type" to type, "donnees" to donnees)
        }
        if (valeur == null) throw ErreurHumalis("Aucune image à joindre.")
        val fichier = FichiersGardes.ouvrir(texteLu ?: texte(champ(valeur, "chemin"))) ?: throw ErreurHumalis("Aucune image à joindre.")
        if (fichier.length() > 5L * 1024 * 1024) throw ErreurHumalis("L'image dépasse 5 Mo.")
        val type = texte(champ(valeur, "mime")).ifEmpty {
            when (fichier.extension.lowercase()) { "png" -> "image/png"; "webp" -> "image/webp"; "gif" -> "image/gif"; "jpg", "jpeg" -> "image/jpeg"; else -> "" }
        }
        val octets = fichier.readBytes()
        if (type !in types) throw ErreurHumalis("L'image doit être une image JPEG, PNG, WebP ou GIF.")
        return fiche("type" to type, "donnees" to android.util.Base64.encodeToString(octets, android.util.Base64.NO_WRAP))
    }

    /** « calcul proches = les 5 plus proches de … parmi article » : les fiches les plus proches, lues sur le serveur. */
    suspend fun proches(adresse: String, texteCherche: String, nombre: Int): Any? {
        val cherche = texteCherche.trim()
        if (cherche.isEmpty()) return emptyList<Any?>()
        return lire(adresse + "/proches", filtres = listOf("texte" to cherche, "nombre" to nombre.toString())) ?: emptyList<Any?>()
    }

    /**
     * Les lignes d'un flux d'événements, sans jamais garder plus que ce plafond en mémoire : « readLine » attendrait la fin
     * d'une ligne qui ne finit pas. Au-delà, la lecture s'arrête et tropLong le dit.
     */
    private class LignesBornees(entree: java.io.InputStream, private var reste: Int = 8_388_608) : java.io.Closeable {
        private val flux = java.io.BufferedInputStream(entree, 8192)
        var tropLong = false
            private set

        fun suivante(): String? {
            val ligne = java.io.ByteArrayOutputStream()
            while (true) {
                val octet = flux.read()
                if (octet < 0) return if (ligne.size() == 0) null else ligne.toString("UTF-8")
                if (--reste < 0) {
                    tropLong = true
                    return null
                }
                if (octet == 10) return ligne.toString("UTF-8").removeSuffix("\r")
                ligne.write(octet)
            }
        }

        override fun close() = flux.close()
    }

    /** Un identifiant dans un nom de fichier : des lettres, des chiffres, « - » et « _ », jamais un autre dossier. */
    fun nomDeFichier(id: String): String = id.take(80).map { if (it.isLetterOrDigit() || it == '-' || it == '_') it else '_' }.joinToString("")

    private fun lireTexteBorne(flux: java.io.InputStream?, maxOctets: Int = 1_048_576): String {
        if (flux == null) return ""
        return flux.use { entree ->
            val out = java.io.ByteArrayOutputStream()
            val tampon = ByteArray(8192)
            var restant = maxOctets
            while (restant > 0) {
                val n = entree.read(tampon, 0, minOf(tampon.size, restant))
                if (n <= 0) break
                out.write(tampon, 0, n)
                restant -= n
            }
            out.toString(Charsets.UTF_8.name())
        }
    }

    /** Lit un flux d'événements (« data: {…} ») ; rend l'erreur à dire, ou rien. */
    private fun lireFlux(url: String, entetes: Map<String, String>, corps: String, message: (Any?) -> Unit): ErreurHumalis? {
        var connexion: HttpURLConnection? = null
        try {
            connexion = (URL(url).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                requestMethod = "POST"
                doOutput = true
                connectTimeout = 15000
                readTimeout = 300000
                for ((nom, valeur) in entetes) setRequestProperty(nom, valeur)
                setRequestProperty("Content-Type", "application/json")
            }
            connexion.outputStream.use { it.write(corps.toByteArray(Charsets.UTF_8)) }
            val code = connexion.responseCode
            if (code !in 200..299) {
                val texteRecu = lireTexteBorne(connexion.errorStream)
                return refus(Reponse(code, texteRecu, emptyList()), null)
            }
            LignesBornees(connexion.inputStream).use { lecteur ->
                var ligne = lecteur.suivante()
                while (ligne != null) {
                    if (ligne.startsWith("data: ")) {
                        val lue = lireJson(ligne.substring(6))
                        val raison = texte(champ(lue, "erreur"))
                        if (raison.isNotEmpty()) return ErreurHumalis(raison)
                        message(lue)
                    }
                    ligne = lecteur.suivante()
                }
                if (lecteur.tropLong) return ErreurHumalis("La réponse était trop longue : elle a été coupée.")
            }
            return null
        } catch (e: IOException) {
            return ErreurHumalis(PAS_DE_REPONSE)
        } finally {
            connexion?.disconnect()
        }
    }

    suspend fun demanderIa(question: String, ia: String? = null, recevoir: (String) -> Unit) {
        try { demanderIaOuEchouer(question, ia, recevoir) } catch (e: ErreurHumalis) { Messages.afficher(e.raison, "erreur") }
    }

    /** « telecharger bon de commande de c » : le PDF arrive avec la session, puis s'ouvre. */
    suspend fun telechargerBonOuEchouer(adresse: String, id: String) {
        val url = adresseComplete(adresse.trimEnd('/') + "/" + id + "/bon", null, null, emptyList())
        val session = Session.fins
        val entetes = entetesDe(url, "GET", null)
        val fichier = withContext(Dispatchers.IO) {
            try {
                val connexion = URL(url).openConnection() as HttpURLConnection
                // La session ne part jamais vers une autre adresse.
                connexion.instanceFollowRedirects = false
                entetes.forEach { (nom, valeur) -> connexion.setRequestProperty(nom, valeur) }
                val code = connexion.responseCode
                if (code !in 200..299) {
                    val corps = lireTexteBorne(connexion.errorStream)
                    connexion.disconnect()
                    throw refus(Reponse(code, corps, emptyList()), null)
                }
                val sortie = java.io.File(java.io.File(Appli.contexte.cacheDir, "humalis").apply { mkdirs() }, "bon-#{nomDeFichier(id)}.pdf")
                connexion.inputStream.use { entree -> sortie.outputStream().use { entree.copyTo(it) } }
                connexion.disconnect()
                sortie
            } catch (e: IOException) {
                throw ErreurHumalis(PAS_DE_REPONSE)
            }
        }
        if (session != Session.fins) fichier.delete()
        Session.verifierEncoreLa(session)
        montrerFichier(fichier, "application/pdf")
    }

    suspend fun telechargerBon(adresse: String, id: String): Boolean = tenter { telechargerBonOuEchouer(adresse, id) } != null

    /** Un nom de fichier sûr : ni dossier, ni caractère qu'un système refuse, ni nom vide (comme sur le web). */
    fun nomDeFichierSur(nom: String): String {
        val propre = java.text.Normalizer.normalize(nom, java.text.Normalizer.Form.NFC).filter { it.code >= 0x20 && it.code != 0x7f }
            .replace(Regex("[\\\\/:*?\"<>|]+"), "-").replace(Regex("-{2,}"), "-").replace(Regex("^[\\s.-]+|[\\s.-]+$"), "").take(150)
        return propre.ifEmpty { "telechargement" }
    }

    /**
     * « telecharger "…" de la source "…" dans le fichier "…" » : la réponse est recopiée par morceaux dans un fichier (jamais en
     * mémoire), puis le système propose de l'ouvrir ou de l'enregistrer. Une preuve récente demandée fait confirmer la personne,
     * puis repartir une seule fois ; un refus ou une coupure ne laisse aucun fichier.
     */
    suspend fun telechargerDeLaSourceOuEchouer(adresse: String, source: SourceHumalis, nom: String) {
        val session = Session.fins
        val url = adresseComplete(adresse, null, source, emptyList())
        val depuis = PreuveRecente.combien
        var lu = withContext(Dispatchers.IO) { telechargerVers(url, entetesDe(url, "GET", source), nomDeFichierSur(nom)) }
        if (lu.second == null && PreuveRecente.demandee(lu.first.code, lu.first.corps, source)) {
            PreuveRecente.assurer(depuis)
            lu = withContext(Dispatchers.IO) { telechargerVers(url, entetesDe(url, "GET", source), nomDeFichierSur(nom)) }
        }
        if (session != Session.fins) lu.second?.parentFile?.deleteRecursively()
        Session.verifierEncoreLa(session)
        val fichier = lu.second ?: throw refusDe(lu.first, source)
        montrerFichier(fichier, lu.third)
    }

    suspend fun telechargerDeLaSource(adresse: String, source: SourceHumalis, nom: String): Boolean = tenter { telechargerDeLaSourceOuEchouer(adresse, source, nom) } != null

    /** La réponse et, si elle est acceptée, le fichier écrit et son type ; une coupure en route efface le fichier commencé. */
    private fun telechargerVers(url: String, entetes: Map<String, String>, nom: String): Triple<Reponse, java.io.File?, String> {
        val connexion = try { URL(url).openConnection() as HttpURLConnection } catch (e: IOException) { throw ErreurHumalis(PAS_DE_REPONSE) }
        try {
            // La session ne part jamais vers une autre adresse.
            connexion.instanceFollowRedirects = false
            connexion.connectTimeout = 15000
            connexion.readTimeout = 60000
            entetes.forEach { (cle, valeur) -> connexion.setRequestProperty(cle, valeur) }
            val code = connexion.responseCode
            if (code !in 200..299) return Triple(Reponse(code, lireTexteBorne(connexion.errorStream), emptyList()), null, "")
            val dossier = java.io.File(java.io.File(Appli.contexte.cacheDir, "humalis"), "telechargement-" + java.util.UUID.randomUUID()).apply { mkdirs() }
            val sortie = java.io.File(dossier, nom)
            try {
                connexion.inputStream.use { entree -> sortie.outputStream().use { entree.copyTo(it) } }
            } catch (e: IOException) {
                dossier.deleteRecursively()
                throw ErreurHumalis(PAS_DE_REPONSE)
            }
            return Triple(Reponse(code, "", emptyList()), sortie, connexion.contentType?.substringBefore(';')?.trim()?.ifEmpty { null } ?: "application/octet-stream")
        } catch (e: IOException) {
            throw ErreurHumalis(PAS_DE_REPONSE)
        } finally {
            connexion.disconnect()
        }
    }

    private fun suivre(depart: Any?, chemin: String?): Any? =
        (chemin ?: "").split('.').filter { it.isNotEmpty() }.fold(depart) { v, cle -> champ(v, cle) }

    private fun refus(r: Reponse, source: SourceHumalis?): ErreurHumalis = ErreurHumalis(raisonDuRefus(r, source), statut = r.code)

    private fun raisonDuRefus(r: Reponse, source: SourceHumalis?): String {
        if (source != null && r.code == 429) return "Trop de demandes en peu de temps. Patientez un moment, puis réessayez."
        if (source != null && r.code == 401) return "Connectez-vous pour continuer."
        var t = texte(suivre(lireJson(r.corps), source?.erreurDans ?: "erreur"))
        if (source != null && r.code == 404 && t.isEmpty()) return "Ce que vous cherchez n'existe pas."
        // Un 503 porte une phrase écrite pour la personne (une pause, un plafond) ; le texte des autres 5xx est un détail interne.
        if (t.isEmpty() || (source != null && r.code >= 500 && r.code != 503)) return PAS_DE_REPONSE
        t = t.substring(0, 1).uppercase() + t.substring(1)
        return if (t.endsWith(".")) t else "#{t}."
    }

    /**
     * Le refus d'une source. Un 401 ne dit pas toujours que la session est finie : elle se relit une fois, et si elle est
     * toujours ouverte, l'API refuse autre chose (un mot de passe actuel faux) et sa phrase le dit.
     */
    private suspend fun refusDe(r: Reponse, source: SourceHumalis?): ErreurHumalis {
        if (source != null && r.code == 401 && source.compte) refusSessionOuverte(r, source)?.let { if (sessionOuverte(source)) return it }
        return refus(r, source)
    }

    /** Ce que l'API dit d'un 401 quand la session est ouverte ; rien sans phrase d'elle. */
    private fun refusSessionOuverte(r: Reponse, source: SourceHumalis): ErreurHumalis? {
        if (source.erreurDans == null) return null
        val t = texte(suivre(lireJson(r.corps), source.erreurDans))
        return if (t.isEmpty()) null else ErreurHumalis(t.substring(0, 1).uppercase() + t.substring(1) + (if (t.endsWith(".")) "" else "."), statut = r.code)
    }

    private val relectures = HashMap<String, Deferred<Boolean>>()
    private val porteeDesRelectures = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    /** La session de cette API est-elle toujours ouverte ? Des refus arrivés ensemble partagent une seule relecture. */
    private suspend fun sessionOuverte(source: SourceHumalis): Boolean {
        val relecture = synchronized(relectures) {
            relectures[source.adresse]?.takeIf { it.isActive } ?: porteeDesRelectures.async { relireLaSession(source) }.also { relectures[source.adresse] = it }
        }
        return relecture.await()
    }

    /** Une coupure ne prouve pas que la session est ouverte. */
    private suspend fun relireLaSession(source: SourceHumalis): Boolean {
        if (Session.jeton == null) return false
        val adresse = adresseComplete("/auth/me", null, source, emptyList())
        val lue = try { lancer(adresse, "GET", null, entetesDe(adresse, "GET", source), source.delai) } catch (e: IOException) { return false }
        return lue.code in 200..299 && texte(champ(champ(lireJson(lue.corps), "data"), "id")).isNotEmpty()
    }

    /** Un appel qui lève son erreur ; rien pour une réponse vide ou un élément qui n'existe plus. */
    suspend fun appel(
        adresse: String,
        methode: String? = null,
        envoi: Map<String, Any?>? = null,
        id: String? = null,
        source: SourceHumalis? = null,
        filtres: List<Pair<String, String>> = emptyList(),
        dans: String? = null,
        suivi: ((EtatRequete) -> Unit)? = null,
        cleEnvoi: String? = null,
        sansReponse: Boolean = false,
    ): Any? {
        suivi?.invoke(EtatRequete("chargement"))
        try {
            val verbe = methode ?: if (envoi != null) "POST" else "GET"
            // Sans identifiant (une page pas encore remplie), il n'y a rien à lire : la valeur actuelle reste.
            if (source == null && verbe == "GET" && id != null && id.isEmpty()) {
                suivi?.invoke(EtatRequete("introuvable"))
                return null
            }
            // Une valeur hors de ses limites n'est pas envoyée : la raison s'affiche comme un refus du serveur.
            if (source == null && envoi != null) Limites.faute(adresse, verbe, id, envoi)?.let { throw ErreurHumalis(it) }
            val depuis = PreuveRecente.combien
            val corps = envoi?.let { versJson(source?.noms?.envoyes(it) ?: it) }
            var r = envoyerRequete(adresseComplete(adresse, id, source, filtres), verbe, corps, source, cleEnvoi)
            if (PreuveRecente.demandee(r.code, r.corps, source)) {
                PreuveRecente.assurer(depuis)
                r = envoyerRequete(adresseComplete(adresse, id, source, filtres), verbe, corps, source, cleEnvoi)
            }
            // Le premier essai de cet envoi tourne encore sur le serveur : on réessaiera.
            if (r.code == 409 && cleEnvoi != null) throw ErreurHumalis(PAS_DE_REPONSE, sansReseau = true)
            if (r.code == 404 && verbe == "GET" && source == null) {
                suivi?.invoke(EtatRequete("introuvable"))
                return null
            }
            if (r.code == 401 && source == null) throw ErreurHumalis("Connectez-vous pour continuer.", statut = 401)
            if (r.code !in 200..299) {
                val erreur = refusDe(r, source)
                if (r.code == 404 && suivi != null) {
                    suivi(EtatRequete("introuvable", erreur.raison))
                    return null
                }
                throw erreur
            }
            // Une réponse qu'aucune variable n'attend n'est pas lue ; celle d'une API qui ne se lit pas est une erreur.
            val vide = r.corps.isBlank() || sansReponse
            val lue = if (vide) null else if (source == null) lireJson(r.corps) else lireReponse(r.corps, source.enveloppe)
            if (r.reservee) ValeursReservees.noter(lue)
            suivi?.invoke(EtatRequete())
            if (vide) return null
            val recue = suivre(lue, dans)
            return if (source == null) recue else source.noms.recus(recue)
        } catch (e: ErreurHumalis) {
            suivi?.invoke(EtatRequete("erreur", e.raison))
            throw e
        }
    }

    /** Une lecture ou un envoi : en cas d'échec, un message s'affiche et rien ne change. */
    suspend fun lire(
        adresse: String,
        methode: String? = null,
        envoi: Map<String, Any?>? = null,
        id: String? = null,
        source: SourceHumalis? = null,
        filtres: List<Pair<String, String>> = emptyList(),
        dans: String? = null,
        suivi: ((EtatRequete) -> Unit)? = null,
        horsLigne: Boolean = false,
    ): Any? = try {
        appel(adresse, methode, envoi, id, source, filtres, dans, suivi)
    } catch (e: ErreurHumalis) {
        // Sans réseau, une variable « hors ligne » montre simplement ce qu'elle a gardé.
        // La page parle de l'état de la variable : elle montre l'erreur elle-même.
        if (suivi == null && !(horsLigne && e.sansReseau)) Messages.afficher(e.raison, "erreur")
        null
    }

    /** Le code de la réponse d'un envoi, sans lire son corps ; une coupure lève l'erreur habituelle. */
    suspend fun statut(adresse: String, methode: String, envoi: Map<String, Any?>): Int =
        envoyerRequete(adresseComplete(adresse, null, null, emptyList()), methode, versJson(envoi), null).code

    /** Le code et le corps d'une réponse, sans qu'un refus devienne une erreur ; la session se renouvelle comme partout. Une coupure lève l'erreur habituelle. */
    suspend fun echange(adresse: String, methode: String, envoi: Map<String, Any?>? = null, entetes: List<Pair<String, String>> = emptyList()): Pair<Int, Any?> {
        val source = if (entetes.isEmpty()) null else SourceHumalis("", Configuration.SERVEUR, entetes, session = true, essais = 0, delai = 15000)
        val r = envoyerRequete(adresseComplete(adresse, null, source, emptyList()), methode, envoi?.let { versJson(it) }, source)
        return r.code to lireJson(r.corps)
    }

    /** Un envoi dont dépend la suite d'un événement : ce qu'il rend (rien pour une réponse vide), ou null après avoir dit le refus. */
    suspend fun tenter(muet: Boolean = false, envoi: suspend () -> Any?): EnvoiReussi? = try {
        EnvoiReussi(envoi())
    } catch (e: ErreurHumalis) {
        // L'état « en erreur » de la variable montre déjà le message.
        if (!muet) Messages.afficher(e.raison, "erreur")
        null
    }

    /** Vrai si l'appel a réussi ; sinon, le message est affiché. */
    suspend fun appelReussi(
        adresse: String,
        methode: String? = null,
        envoi: Map<String, Any?>? = null,
        id: String? = null,
        source: SourceHumalis? = null,
        filtres: List<Pair<String, String>> = emptyList(),
        dans: String? = null,
        suivi: ((EtatRequete) -> Unit)? = null,
    ): Boolean = try {
        appel(adresse, methode, envoi, id, source, filtres, dans, suivi, sansReponse = true)
        true
    } catch (e: ErreurHumalis) {
        Messages.afficher(e.raison, "erreur")
        false
    }
}

/** La personne connectée, lue sur /auth/me ; le jeton d'accès et son renouvellement sont gardés au coffre. */
object Session {
    private const val CLE_JETON = "humalis.jeton"
    private const val CLE_RENOUVELLEMENT = "humalis.renouvellement"
    private const val CLE_COMPTE = "humalis.compte"
    // « appareils de confiance » : le secret de cet appareil, et le compte à qui il sert. Il reste après une déconnexion.
    private const val CLE_APPAREIL = "humalis.appareil"
    private const val CLE_COMPTE_APPAREIL = "humalis.appareil.compte"
    private const val CLE_PERSONNE = "humalis.personne"
    private val portee = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    var personne by mutableStateOf<Map<*, *>?>(null)
        private set
    /** Vrai dès que /auth/me a répondu, ou qu'il tarde trop : avant, la page ne sait pas encore qui est là. */
    var pret by mutableStateOf(false)
        private set
    private var demande: Deferred<Unit>? = null
    private var renouvellement: Deferred<Boolean>? = null
    /** Vrai tant que le serveur n'a pas pu dire si la session est toujours ouverte. */
    private var coupee = false
    private var reessai: Job? = null
    /** Change à chaque session ouverte ou fermée : une réponse demandée avant ne parle plus de celle-ci. */
    private var ouverture = 0

    val connecte: Boolean get() { demander(); return personne != null }
    val admin: Boolean get() { demander(); return texte(personne?.get("role")) == "admin" }

    /** « si utilisateur est gerant » : un admin passe toujours. */
    fun aRole(vararg roles: String): Boolean {
        demander()
        val role = texte(personne?.get("role"))
        return personne != null && (role == "admin" || role in roles)
    }

    val jeton: String? get() = Coffre.lire(CLE_JETON)

    /** Les jetons courts que cette session a eus avant le sien : une requête partie avec l'un d'eux lui appartient encore. */
    private val anciensJetons = java.util.concurrent.CopyOnWriteArrayList<String>()

    /** Vrai si cette session (et pas celle d'un autre compte, ouverte depuis) a envoyé la requête. */
    fun aEnvoye(autorisation: String?): Boolean {
        val actuel = jeton
        return autorisation != null && actuel != null && (autorisation == "Bearer " + actuel || anciensJetons.any { autorisation == "Bearer " + it })
    }

    /** Après un 401 : le jeton avec lequel la requête partie avec « autorisation » peut repartir, renouvelé s'il le faut ; rien si le compte a changé. */
    suspend fun jetonNeuf(autorisation: String?): String? {
        if (!aEnvoye(autorisation)) return null
        // Une autre requête vient de renouveler la session.
        if (autorisation != "Bearer " + jeton) return jeton
        return if (renouveler() && aEnvoye(autorisation)) jeton else null
    }

    /** Les réponses reçues peu à peu avec cette session : elles se ferment avec elle. */
    var fermerLesReponses: (() -> Unit)? = null

    private fun garder(corps: Any?) {
        (champ(corps, "token") as? String)?.let { neuf ->
            jeton?.let { if (it != neuf) anciensJetons.add(it) }
            while (anciensJetons.size > 20) anciensJetons.removeAt(0)
            Coffre.ecrire(CLE_JETON, neuf)
        }
        (champ(corps, "refreshToken") as? String)?.let { Coffre.ecrire(CLE_RENOUVELLEMENT, it) }
        // Le secret change à chaque usage : l'ancien ne vaut plus rien.
        (champ(corps, "appareil") as? String)?.let { Coffre.ecrire(CLE_APPAREIL, it) }
    }

    /** L'empreinte, le visage ou le code de l'appareil, avant de rouvrir une session expirée ; vrai si c'est bien la personne. */
    var confirmerLaPersonne: (suspend () -> Boolean)? = null

    /** La session a expiré, mais cet appareil est de confiance pour ce même compte : la personne se confirme, et elle continue. */
    private suspend fun reprendreParAppareil(): Boolean {
        val confirmer = confirmerLaPersonne ?: return false
        val appareil = Coffre.lire(CLE_APPAREIL) ?: return false
        val compte = compteGarde ?: return false
        if (Coffre.lire(CLE_COMPTE_APPAREIL) != compte) return false
        val numero = ouverture
        if (!confirmer() || numero != ouverture) return false
        val r = brut("/auth/appareil/connexion", "POST", fiche("appareil" to appareil)) ?: return false
        if (numero != ouverture) return false
        if (r.first !in 200..299) {
            // Retiré, trop ancien ou copié : le garder ne servirait plus.
            if (r.first == 401) Coffre.effacer(CLE_APPAREIL)
            return false
        }
        garder(champ(r.second, "data"))
        return true
    }

    /** Ce que la déconnexion ou la fermeture de session efface aussitôt sur l'appareil. */
    val quandSessionFermee = mutableListOf<() -> Unit>()

    /** Combien de fois quelqu'un est parti d'ici : une réponse demandée avant ne s'écrit plus après. */
    @Volatile var fins = 0
        private set
    /** Quelqu'un était là et n'y est plus (une sortie, une session finie, un autre compte) ; jamais pour un visiteur qui se connecte. */
    val quandPersonnePartie = mutableListOf<() -> Unit>()
    private fun personnePartie() {
        fins++
        ValeursReservees.oublier()
        // Ses photos, ses enregistrements et ses téléchargements de passage.
        for (nom in listOf("humalis", "humalis-recus")) java.io.File(Appli.contexte.cacheDir, nom).deleteRecursively()
        quandPersonnePartie.forEach { it() }
    }
    /** Un fichier reçu ou envoyé pour une session finie entre-temps : le geste s'arrête, sans rien montrer. */
    fun verifierEncoreLa(depart: Int) { if (depart != fins) throw java.util.concurrent.CancellationException("La session est finie.") }

    private fun oublier() {
        val quelquUn = personne != null || compteGarde != null
        ouverture++
        coupee = false
        fermerLesReponses?.invoke()
        anciensJetons.clear()
        personne = null
        compteDeLAppareil = null
        Coffre.effacer(CLE_COMPTE)
        Coffre.effacer(CLE_PERSONNE)
        Coffre.effacer(CLE_JETON)
        Coffre.effacer(CLE_RENOUVELLEMENT)
        quandSessionFermee.forEach { it() }
        if (quelquUn) personnePartie()
    }

    private fun demander() {
        if (demande != null) return
        if (Coffre.lire(CLE_ADIEUX) != null) finirLesAdieux(tout = true)
        demande = portee.async {
            val lecture = portee.async { relire() }
            // Quelqu'un est connu : un serveur muet ne retient pas la page plus de trois secondes. Sa réponse compte dès qu'elle arrive.
            if (personneGardee() != null) {
                withTimeoutOrNull(3000L) { lecture.await() }
                val gardee = personneGardee()
                if (!pret && gardee != null) {
                    personne = gardee
                    compteDeLAppareil = compteGarde
                    pret = true
                }
            }
            if (!pret) lecture.await()
        }
    }

    suspend fun attendre() {
        demander()
        demande?.await()
    }

    suspend fun brut(chemin: String, methode: String, corps: Map<String, Any?>? = null, entetes: Map<String, String> = emptyMap()): Pair<Int, Any?>? = withContext(Dispatchers.IO) {
        try {
            val connexion = URL(Configuration.SERVEUR.trimEnd('/') + chemin).openConnection() as HttpURLConnection
            connexion.instanceFollowRedirects = false
            connexion.requestMethod = methode
            connexion.useCaches = false
            connexion.connectTimeout = 10000
            connexion.readTimeout = 15000
            connexion.setRequestProperty("Accept", "application/json")
            connexion.setRequestProperty("Accept-Language", Configuration.LANGUE_ENVOYEE)
            connexion.setRequestProperty("x-humalis-mobile", "1")
            jeton?.let { connexion.setRequestProperty("Authorization", "Bearer " + it) }
            entetes.forEach { (nom, valeur) -> connexion.setRequestProperty(nom, valeur) }
            if (corps != null) {
                connexion.doOutput = true
                connexion.setRequestProperty("Content-Type", "application/json")
                connexion.outputStream.use { it.write(versJson(corps).toByteArray(Charsets.UTF_8)) }
            }
            val code = connexion.responseCode
            val flux = if (code >= 400) connexion.errorStream else connexion.inputStream
            val texte = flux?.use { String(octetsBornes(it, 8_388_608), Charsets.UTF_8) } ?: ""
            connexion.disconnect()
            code to lireJson(texte)
        } catch (e: IOException) {
            null
        }
    }

    private fun sessionGardee() = jeton != null || Coffre.lire(CLE_RENOUVELLEMENT) != null

    /** La personne reconnue la dernière fois, tant que sa session est au coffre : le serveur ne l'a pas refusée. */
    private fun personneGardee(): Map<*, *>? {
        val compte = compteGarde ?: return null
        if (!sessionGardee()) return null
        val lue = Coffre.lire(CLE_PERSONNE)?.let { lireJson(it) } as? Map<*, *>
        // Reconnue avant que l'application garde son rôle : son compte seul.
        return if (lue != null && identifiant(lue["id"]) == compte) lue else mapOf("id" to compte)
    }

    /** Ce que le serveur dit de la session. COUPURE : pas de réseau, un serveur en panne, la page d'accueil d'un wifi ; rien n'en est dit. */
    private enum class Lecture { CONNUE, VISITEUR, REFUS, COUPURE }

    private suspend fun lireSession(renouvelee: Boolean = false): Pair<Lecture, Map<*, *>?> {
        val numero = ouverture
        val r = brut("/auth/me", "GET") ?: return Lecture.COUPURE to null
        // Un autre compte s'est ouvert pendant la lecture : cette réponse ne renouvelle pas sa session.
        if (numero != ouverture) return Lecture.COUPURE to null
        if (r.first == 401) {
            if (renouvelee) return Lecture.REFUS to null
            if (renouveler()) return lireSession(true)
            // Un renouvellement refusé efface son jeton ; s'il est encore là, c'est le réseau qui a manqué.
            return (if (Coffre.lire(CLE_RENOUVELLEMENT) == null) Lecture.REFUS else Lecture.COUPURE) to null
        }
        val corps = r.second as? Map<*, *> ?: return Lecture.COUPURE to null
        if (r.first == 403) return Lecture.REFUS to null
        if (r.first !in 200..299) return Lecture.COUPURE to null
        val lue = champ(corps, "data") as? Map<*, *>
        return if (lue?.get("id") != null) Lecture.CONNUE to lue else Lecture.VISITEUR to null
    }

    /** « voulue » : la personne vient de se déconnecter elle-même ; le refus attendu du serveur ne se dit pas. */
    private suspend fun relire(voulue: Boolean = false) {
        val numero = ouverture
        val (lecture, lue) = lireSession()
        // Une session s'est ouverte ou fermée pendant la demande : cette réponse est celle d'avant.
        if (numero != ouverture) {
            pret = true
            return
        }
        coupee = false
        when (lecture) {
            // Le compte reconnu reste connu de l'appareil, même sans réseau : ses envois gardés lui appartiennent.
            Lecture.CONNUE -> {
                personne = lue
                Coffre.ecrire(CLE_COMPTE, identifiant(lue?.get("id")))
                Coffre.ecrire(CLE_PERSONNE, versJson(lue))
            }
            Lecture.VISITEUR -> {
                val quelquUn = personne != null || compteGarde != null
                personne = null
                Coffre.effacer(CLE_COMPTE)
                Coffre.effacer(CLE_PERSONNE)
                // Quelqu'un était connu, le serveur dit qu'il n'y a plus personne : ce qui était à lui s'en va. Seul un refus efface le jeton.
                if (quelquUn) { quandSessionFermee.forEach { it() }; personnePartie() }
            }
            Lecture.REFUS -> {
                val etaitConnecte = personne != null
                if (sessionGardee() || compteGarde != null) oublier()
                personne = null
                if (etaitConnecte && !voulue) Messages.afficher("Votre session a expiré. Connectez-vous de nouveau.", "avertissement")
            }
            Lecture.COUPURE -> {
                coupee = true
                val gardee = personneGardee()
                if (identifiant(personne?.get("id")) != identifiant(gardee?.get("id"))) personne = gardee
                reessayer()
            }
        }
        compteDeLAppareil = compteGarde
        pret = true
        if (lecture == Lecture.CONNUE) quandCompteConnu?.invoke()
    }

    /** Le serveur est redemandé, de moins en moins souvent, tant qu'il n'a pas dit si la session est toujours ouverte. */
    private fun reessayer() {
        if (reessai != null || !sessionGardee()) return
        // L'attente n'a pas besoin du fil de l'écran ; seule la lecture y passe, parce qu'elle change ce que la page montre.
        reessai = portee.launch(Dispatchers.Default) {
            var delai = 3000L
            do {
                delay(delai)
                delai = minOf(delai * 2, 30_000L)
                val encore = withContext(Dispatchers.Main) {
                    if (coupee) relire() else reessai = null
                    reessai != null
                }
            } while (encore)
        }
    }

    /** L'identifiant du compte de la personne, gardé sur l'appareil ; rien pour un visiteur. */
    val compteGarde: String? get() = Coffre.lire(CLE_COMPTE)

    /** Le compte à qui sont les données de l'appareil : la personne reconnue, ou, sans réseau, la dernière. */
    var compteDeLAppareil by mutableStateOf<String?>(null)
        private set

    /** Le serveur n'avait pas pu répondre : le retour du réseau relit la session. */
    suspend fun relireSiHorsLigne() {
        if (pret && coupee) relire()
    }

    /** Appelée quand une personne est reconnue : ce qui attendait pour elle peut partir. */
    var quandCompteConnu: (() -> Unit)? = null

    /** Le jeton d'accès dure peu ; celui de renouvellement en donne un autre. Plusieurs refus, un seul renouvellement. */
    suspend fun renouveler(): Boolean = withContext(Dispatchers.Main.immediate) { renouvelerSurLEcran() }

    /** Toujours sur le fil de l'écran : un second renouvellement en même temps rejouerait le jeton, et le serveur fermerait la session. */
    private suspend fun renouvelerSurLEcran(): Boolean {
        renouvellement?.let { return it.await() }
        val tache = portee.async {
            try {
                val jetonRenouvellement = Coffre.lire(CLE_RENOUVELLEMENT) ?: return@async false
                val r = brut("/auth/refresh", "POST", fiche("refreshToken" to jetonRenouvellement)) ?: return@async false
                // Une autre session s'est ouverte pendant la demande : cette réponse est celle du compte d'avant.
                if (Coffre.lire(CLE_RENOUVELLEMENT) != jetonRenouvellement) return@async false
                if (r.first !in 200..299) {
                    // Une coupure ou une limite ne ferme pas la session ; un refus, si.
                    if (r.first in listOf(400, 401, 403)) {
                        if (reprendreParAppareil()) return@async true
                        val etaitConnecte = personne != null
                        oublier()
                        personne = null
                        if (etaitConnecte) Messages.afficher("Votre session a expiré. Connectez-vous de nouveau.", "avertissement")
                    }
                    return@async false
                }
                garder(champ(r.second, "data"))
                true
            } finally {
                renouvellement = null
            }
        }
        renouvellement = tache
        return tache.await()
    }

    suspend fun seConnecter(email: String, motDePasse: String) {
        val r = brut("/auth/login", "POST", fiche("email" to email, "password" to motDePasse) + appareilDeConfiance()) ?: throw ErreurHumalis(PAS_DE_REPONSE)
        if (r.first == 429) throw ErreurHumalis("Trop de tentatives de connexion. Réessayez dans quelques minutes.", statut = 429)
        // Jamais lequel des deux est faux : on ne dit pas si un compte existe.
        if (r.first !in 200..299) throw ErreurHumalis("Email ou mot de passe incorrect.", statut = r.first)
        entrer(champ(r.second, "data"))
    }

    private fun appareilDeConfiance(): Map<String, Any?> = Coffre.lire(CLE_APPAREIL)?.let { mapOf("appareil" to it) } ?: emptyMap()

    /** Un envoi de Google ou d'Apple : l'application y dit qu'elle sait montrer l'étape du code, et donne l'appareil de confiance qui la remplace. */
    fun avecEtape(envoi: Map<String, Any?>): Map<String, Any?> = if (demanderCode == null) envoi else envoi + mapOf("etapeCode" to true) + appareilDeConfiance()

    /** La première preuve est faite (mot de passe, Google, Apple) : la session, ou l'étape du code d'abord. */
    suspend fun entrer(donnees: Any?) {
        // Le compte a le code à six chiffres : pas encore de session, l'écran du code l'ouvrira.
        if (texte(champ(donnees, "etape")) == "code") {
            val demander = demanderCode ?: throw ErreurHumalis("Ce compte demande un code à six chiffres, que cette application ne sait pas saisir.")
            if (!demander(donnees)) throw ErreurHumalis("La connexion a été annulée.")
            return
        }
        ouvrir(donnees)
    }

    /** L'écran du code à six chiffres, quand l'application l'a. */
    var demanderCode: (suspend (Any?) -> Boolean)? = null

    /** L'écran du code envoyé avant de changer le mot de passe ; rien si la personne renonce. */
    var demanderCodeMotDePasse: (suspend (String, suspend (String) -> Pair<Int, Any?>) -> Any?)? = null

    /** La réponse d'une connexion (mot de passe, code, clé d'accès) : la session s'ouvre. */
    suspend fun ouvrir(donnees: Any?): Unit = withContext(NonCancellable) {
        // Au bout, même si l'écran qui l'a lancé s'en va pendant que le serveur répond.
        ouverture++
        // Rien du compte d'avant ne reste pendant l'ouverture : ni sa personne, ni son compte sur l'appareil, ni ses réponses en cours.
        val avant = compteGarde
        fermerLesReponses?.invoke()
        personne = null
        compteDeLAppareil = null
        Coffre.effacer(CLE_COMPTE)
        Coffre.effacer(CLE_PERSONNE)
        anciensJetons.clear()
        // Ses jetons aussi : une session sans renouvellement garderait le sien, et il reviendrait.
        Coffre.effacer(CLE_JETON)
        Coffre.effacer(CLE_RENOUVELLEMENT)
        garder(donnees)
        relire()
        if (champ(donnees, "appareil") is String) compteGarde?.let { Coffre.ecrire(CLE_COMPTE_APPAREIL, it) }
        // Un autre compte que celui d'avant : ce qui était lu pour lui s'efface.
        if (avant != null && compteGarde != avant) { quandSessionFermee.forEach { it() }; personnePartie() }
        if (compteGarde != null) quandOuverte?.let { portee.launch { it() } }
    }

    /** Quelqu'un vient d'ouvrir sa session : cet appareil reprend ses notifications, s'il les avait. */
    var quandOuverte: (suspend () -> Unit)? = null

    /** Une réponse de forme inconnue, sans les jetons de la session. */
    fun sansJetons(reponse: Any?): Any? = if (reponse is Map<*, *>) reponse.filterKeys { it.toString().lowercase() !in listOf("token", "refreshtoken") } else reponse

    /** « ouvrir la session avec reponse » : la session qu'une API rend dans une réponse ordinaire. Sans jeton, rien ne change. */
    suspend fun ouvrirAvecReponse(reponse: Any?): Unit = withContext(NonCancellable) {
        // Au bout, même si l'écran qui l'a lancé s'en va pendant que le serveur répond.
        if (texte(champ(reponse, "token")).isEmpty()) throw ErreurHumalis("La session n'a pas pu s'ouvrir.")
        // Un champ d'une source se lit en minuscules dans l'application : « refreshToken » y est « refreshtoken ».
        val suite = texte(champ(reponse, "refreshToken")).ifEmpty { texte(champ(reponse, "refreshtoken")) }
        ouvrir(if (suite.isEmpty()) fiche("token" to texte(champ(reponse, "token"))) else fiche("token" to texte(champ(reponse, "token")), "refreshToken" to suite))
        if (personne == null) {
            // Une session que l'API n'a pas reconnue ne reste pas dans le coffre.
            if (aEnvoye("Bearer " + texte(champ(reponse, "token")))) oublier()
            throw ErreurHumalis("La session n'a pas pu s'ouvrir.")
        }
    }

    suspend fun changerMotDePasse(actuel: String, nouveau: String) {
        val envoi = fiche("actuel" to actuel, "nouveau" to nouveau)
        val r = brut("/auth/mot-de-passe", "POST", envoi) ?: throw ErreurHumalis(PAS_DE_REPONSE)
        if (r.first == 429) throw ErreurHumalis("Trop de tentatives. Réessayez dans quelques minutes.", statut = 429)
        val demander = demanderCodeMotDePasse
        if (r.first == 403 && champ(r.second, "codeRequis") == true && demander != null) {
            demander(texte(champ(r.second, "indice"))) { code -> brut("/auth/mot-de-passe", "POST", envoi + ("code" to code)) ?: throw ErreurHumalis(PAS_DE_REPONSE) }
                ?: throw ErreurHumalis("Le mot de passe n'a pas été changé.")
            return
        }
        if (r.first !in 200..299) {
            val raison = texte(champ(r.second, "erreur")).ifEmpty { "le mot de passe n'a pas été changé" }
            throw ErreurHumalis(raison.substring(0, 1).uppercase() + raison.substring(1).removeSuffix(".") + ".")
        }
    }

    suspend fun demanderLienMotDePasse(email: String) {
        Serveur.appel("/auth/forgot-password", "POST", fiche("email" to email))
    }

    /** Le jeton d'un lien reçu par e-mail (« #jeton=… »), pour choisir son mot de passe. */
    var jetonDeLien: String? = null

    suspend fun choisirMotDePasse(nouveau: String) {
        val lien = jetonDeLien ?: throw ErreurHumalis("Ouvrez le lien reçu par e-mail pour choisir votre mot de passe.")
        val code = Serveur.statut("/auth/reset-password", "POST", fiche("token" to lien, "password" to nouveau))
        if (code == 429) throw ErreurHumalis("Trop de tentatives. Réessayez dans quelques minutes.", statut = 429)
        if (code !in 200..299) throw ErreurHumalis("Ce lien n'est plus valable. Demandez-en un nouveau.")
        jetonDeLien = null
    }

    /** « creer mon compte » : un lien de confirmation part par e-mail ; la réponse est la même que l'adresse ait un compte ou non. */
    suspend fun creerMonCompte(email: String, motDePasse: String, champs: Map<String, Any?> = emptyMap()) {
        val envoi = linkedMapOf<String, Any?>("email" to email, "motDePasse" to motDePasse)
        if (champs.isNotEmpty()) envoi["champs"] = champs
        Serveur.appel("/auth/inscription", "POST", envoi)
    }

    /** « confirmer mon adresse » : le jeton du lien de confirmation ouvert dans l'application (« #jeton=… »). */
    suspend fun confirmerMonAdresse() {
        val lien = jetonDeLien ?: throw ErreurHumalis("Ouvrez le lien reçu par e-mail pour confirmer votre adresse.")
        Serveur.appel("/auth/confirmation", "POST", fiche("jeton" to lien))
        jetonDeLien = null
    }

    /** « inviter … comme … » : un lien part par e-mail ; le compte attend que la personne choisisse son mot de passe. */
    suspend fun inviter(email: String, role: String, groupes: Map<String, Any?> = emptyMap(), champs: Map<String, Any?> = emptyMap()) {
        val envoi = linkedMapOf<String, Any?>("email" to email, "role" to role)
        if (groupes.isNotEmpty()) envoi["groupes"] = groupes
        if (champs.isNotEmpty()) envoi["champs"] = champs
        Serveur.appel("/auth/invitations", "POST", envoi)
    }

    /** Un jeton d'identité (Google, Apple) : le serveur le vérifie et ouvre la session d'un compte déjà connu. */
    suspend fun ouvrirAvecJeton(chemin: String, jeton: String, nonce: String) {
        val corps = Serveur.appel(chemin, "POST", avecEtape(fiche("idToken" to jeton, "nonce" to nonce)))
        entrer(if (texte(champ(corps, "token")).isEmpty()) champ(corps, "data") else corps)
    }

    /** « supprimer mon compte » : le mot de passe s'il y en a un ; réussie, la session se ferme comme avec « se deconnecter ». */
    suspend fun supprimerMonCompte(motDePasse: String?): Unit = withContext(NonCancellable) {
        // Au bout, même si l'écran qui l'a lancé s'en va pendant que le serveur répond.
        val compte = compteGarde
        val r = brut("/auth/suppression-compte", "POST", if (motDePasse == null) fiche() else fiche("motDePasse" to motDePasse)) ?: throw ErreurHumalis(PAS_DE_REPONSE)
        if (r.first == 429) throw ErreurHumalis("Trop de tentatives. Réessayez dans quelques minutes.", statut = 429)
        if (r.first !in 200..299) {
            val raison = texte(champ(r.second, "erreur")).ifEmpty { "le compte n'a pas été supprimé" }
            throw ErreurHumalis(raison.substring(0, 1).uppercase() + raison.substring(1).removeSuffix(".") + ".")
        }
        oublier()
        Coffre.effacer(CLE_COMPTE)
        // Ce que l'appareil gardait pour ce compte (ses données locales) s'en va aussi.
        compte?.let { for (oublierAussi in quandCompteSupprime) oublierAussi(it) }
        relire(voulue = true)
    }

    /** Ce que « supprimer mon compte » efface en plus sur l'appareil : les données locales de ce compte. */
    val quandCompteSupprime = mutableListOf<suspend (String) -> Unit>()

    suspend fun seDeconnecter(): Unit = withContext(NonCancellable) {
        // Au bout, même si l'écran qui l'a lancé s'en va pendant que le serveur répond.
        // L'appareil d'abord : sans réseau, ou coupée en route, rien de ce compte ne s'y lit plus.
        val fini = listOf(jeton ?: "", Coffre.lire(CLE_RENOUVELLEMENT) ?: "")
        oublier()
        if (fini.any { it.isNotEmpty() }) direAdieu(fini)?.let { garderAdieu(it) }
        relire(voulue = true)
    }

    // ─── Une sortie que le serveur n'a pas entendue ───

    /** Ferme cette session sur le serveur. Rien : c'est fait, ou elle n'existe plus ; sinon, les jetons avec lesquels réessayer. */
    private suspend fun direAdieu(jetons: List<String>): List<String>? {
        val (court, suite) = jetons
        fun muet(r: Pair<Int, Any?>?) = r == null || r.first >= 500 || r.first == 408 || r.first == 429
        fun avec(j: String) = mapOf("Authorization" to if (j.isEmpty()) "" else "Bearer " + j)
        val r = brut("/auth/logout", "POST", fiche(), avec(court))
        if (muet(r)) return jetons
        if (r?.first != 401 || suite.isEmpty()) return null
        // Le jeton court avait expiré : un dernier renouvellement, jamais donné à l'application, pour fermer aussi la session du serveur.
        val n = brut("/auth/refresh", "POST", fiche("refreshToken" to suite), avec(""))
        if (muet(n)) return jetons
        val neufs = champ(n?.second, "data")
        val dernier = listOf(texte(champ(neufs, "token")), texte(champ(neufs, "refreshToken")).ifEmpty { suite })
        if (n?.first !in 200..299 || dernier[0].isEmpty()) return null
        return if (muet(brut("/auth/logout", "POST", fiche(), avec(dernier[0])))) dernier else null
    }

    /** Au coffre, seulement de quoi finir cette sortie : jamais relu pour ouvrir une session. */
    private const val CLE_ADIEUX = "humalis.adieux"
    private fun adieux(): List<List<String>> = (Coffre.lire(CLE_ADIEUX)?.let { lireJson(it) } as? List<*>)?.map { a -> (a as? List<*>)?.map { texte(it) } ?: emptyList() }?.filter { it.size == 2 } ?: emptyList()
    private fun ecrireAdieux(l: List<List<String>>) { if (l.isEmpty()) Coffre.effacer(CLE_ADIEUX) else Coffre.ecrire(CLE_ADIEUX, versJson(l)) }
    private fun garderAdieu(jetons: List<String>) { ecrireAdieux((adieux() + listOf(jetons)).takeLast(5)); finirLesAdieux() }

    private var adieuxEnCours: Job? = null
    /** Le serveur est redemandé, de moins en moins souvent, et au prochain lancement. */
    private fun finirLesAdieux(tout: Boolean = false) {
        if (adieuxEnCours?.isActive == true) return
        adieuxEnCours = portee.launch {
            var delai = if (tout) 0L else 3000L
            while (adieux().isNotEmpty()) {
                delay(delai)
                delai = minOf(maxOf(delai, 1500L) * 2, 60_000L)
                for (a in adieux()) {
                    val reste = direAdieu(a)
                    ecrireAdieux(adieux().mapNotNull { if (it == a) reste else it })
                }
            }
        }
    }

    /** Une action sur le compte : refusée, le message s'affiche ; vrai si elle a réussi. */
    suspend fun afficherSiRefus(action: suspend () -> Unit): Boolean = try {
        action()
        true
    } catch (e: ErreurHumalis) {
        Messages.afficher(if (e.raison == PAS_DE_REPONSE) "Le serveur n'a pas répondu. Réessayez dans un instant." else e.raison, "erreur")
        false
    }

    fun lancer(action: suspend () -> Unit) {
        portee.launch { action() }
    }
}
`;

export const LANGUES_KT = String.raw`// Produit par Humalis : la langue choisie par la personne, gardée par son appareil.
package PAQUET

import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import java.util.Locale

object Langues {
    /** Les langues du site, la langue de base en premier : son code et son nom écrit dans cette langue. */
    val disponibles: List<Pair<String, String>> = LANGUES_DU_SITE

    private var gardee by EtatMemorise("humalis.langue", null)

    /** Celle choisie, sinon celle de l'appareil si le site l'a, sinon la langue de base. */
    val code: String
        get() {
            val choisie = gardee as? String
            if (choisie != null && disponibles.any { it.first == choisie }) return choisie
            val appareil = Locale.getDefault().language
            return if (disponibles.any { it.first == appareil }) appareil else disponibles[0].first
        }

    /** La personne n'a pas choisi : la langue suit celle de l'appareil. */
    val automatique: Boolean get() = disponibles.none { it.first == gardee }

    fun changer(nouvelle: String) {
        gardee = nouvelle
    }

    /** « changer langue par automatique » : le choix gardé s'efface. */
    fun suivreAppareil() {
        gardee = null
    }
}

/** Le texte dans la langue choisie, sinon dans la langue de base du site. */
fun t(versions: Map<String, String>): String =
    versions[Langues.code] ?: versions[Langues.disponibles[0].first] ?: versions.values.firstOrNull() ?: ""

/** « selecteur de langue » : un bouton par langue, celle choisie est cochée. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SelecteurLangueHumalis(modifier: Modifier = Modifier) {
    SingleChoiceSegmentedButtonRow(modifier) {
        Langues.disponibles.forEachIndexed { i, (code, nom) ->
            SegmentedButton(
                selected = Langues.code == code,
                onClick = { Langues.changer(code) },
                shape = SegmentedButtonDefaults.itemShape(i, Langues.disponibles.size),
                label = { Text(nom) },
            )
        }
    }
}
`;

/**
 * Avec des langues : les messages de Humalis écrits dans la bibliothèque
 * (« Le serveur n'a pas répondu. ») passent par t(), dans chaque langue du site.
 */
export function traduireMessagesKotlin(code: string, codes: string[], messages: { fr: string; versions: Record<string, string> }[]): string {
  let resultat = code;
  const echapperKt = (t: string) => t.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$');
  const unique = codes.length === 1 ? codes[0] : undefined;
  for (const m of messages) {
    if (m.fr.includes('${')) continue;
    const litteral = `"${echapperKt(m.fr)}"`;
    if (!resultat.includes(litteral)) continue;
    const traduit = unique ? `"${echapperKt(m.versions[unique] ?? m.fr)}"` : `t(mapOf(${codes.map((c) => `"${c}" to "${echapperKt(m.versions[c] ?? m.fr)}"`).join(', ')}))`;
    // Une constante (« const val ») ne peut pas appeler t() : elle devient une propriété relue à chaque fois.
    if (!unique) resultat = resultat.split('\n').map((l) => (l.endsWith(` = ${litteral}`) ? l.replace(/^(\s*(?:private |internal )?)const val (\w+) = .*$/, (_, avant: string, nom: string) => `${avant}val ${nom}: String get() = ${litteral}`) : l)).join('\n');
    resultat = resultat.split(litteral).join(traduit);
  }
  return resultat;
}

/** Les gestes : glisser sur un bloc, zoomer sur une image (« glisse vers la gauche sur "x" », « image … et zoom »). */
export const GESTES_KT = String.raw`// Produit par Humalis : glisser sur un bloc, zoomer sur une image.
package PAQUET

import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.ui.input.pointer.positionChange
import androidx.compose.foundation.gestures.drag
import androidx.compose.foundation.gestures.awaitTouchSlopOrCancellation
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.unit.dp
import kotlin.math.abs

/** Les images agrandies en ce moment : tant qu'il y en a une, glisser la déplace au lieu de tourner la page. */
object EtatZoomHumalis {
    var agrandies = 0
}

/** « glisse vers la gauche sur "x" » : un geste d'au moins 50 dp, plus long dans son sens que dans l'autre. */
fun Modifier.gesteHumalis(gauche: (() -> Unit)? = null, droite: (() -> Unit)? = null, haut: (() -> Unit)? = null, bas: (() -> Unit)? = null): Modifier = composed {
    val g by rememberUpdatedState(gauche)
    val d by rememberUpdatedState(droite)
    val h by rememberUpdatedState(haut)
    val b by rememberUpdatedState(bas)
    this.pointerInput(Unit) {
        /** Le geste qui répond à ce trajet ; rien : il n'est pas pour nous, la page défile ou la ligne glisse. */
        fun attendu(v: Offset): (() -> Unit)? = if (abs(v.x) > abs(v.y)) (if (v.x < 0) g else d) else (if (v.y < 0) h else b)
        awaitEachGesture {
            val appui = awaitFirstDown(requireUnconsumed = false)
            var total = Offset.Zero
            val parti = awaitTouchSlopOrCancellation(appui.id) { c, _ ->
                val trajet = c.position - appui.position
                if (attendu(trajet) != null) { c.consume(); total = trajet }
            } ?: return@awaitEachGesture
            val fini = drag(parti.id) { total += it.positionChange(); it.consume() }
            if (fini && EtatZoomHumalis.agrandies == 0 && maxOf(abs(total.x), abs(total.y)) >= 50.dp.toPx()) attendu(total)?.invoke()
        }
    }
}

/** « zoom » : pincer, ou toucher deux fois ; de 1 à 4 fois. Agrandie, l'image se déplace au doigt ; elle revient quand sa source change. */
fun Modifier.zoomHumalis(source: String): Modifier = composed {
    var echelle by remember(source) { mutableStateOf(1f) }
    var decalage by remember(source) { mutableStateOf(Offset.Zero) }
    fun regler(niveau: Float) {
        val avant = echelle > 1f
        echelle = niveau.coerceIn(1f, 4f)
        if (echelle == 1f) decalage = Offset.Zero
        val apres = echelle > 1f
        if (avant != apres) EtatZoomHumalis.agrandies += if (apres) 1 else -1
    }
    DisposableEffect(source) { onDispose { if (echelle > 1f) EtatZoomHumalis.agrandies -= 1 } }
    this.clipToBounds()
        .pointerInput(source) { detectTapGestures(onDoubleTap = { regler(if (echelle > 1f) 1f else 2f) }) }
        .pointerInput(source) {
            // Deux doigts, ou une image déjà agrandie : le geste est pour l'image ; sinon il reste au bloc (tourner la page).
            awaitEachGesture {
                awaitFirstDown(requireUnconsumed = false)
                do {
                    val evenement = awaitPointerEvent()
                    val plusieurs = evenement.changes.count { it.pressed } > 1
                    if (plusieurs || echelle > 1f) {
                        regler(echelle * evenement.calculateZoom())
                        if (echelle > 1f) decalage += evenement.calculatePan()
                        evenement.changes.forEach { if (it.positionChanged()) it.consume() }
                    }
                } while (evenement.changes.any { it.pressed })
            }
        }
        .graphicsLayer {
            scaleX = echelle
            scaleY = echelle
            translationX = decalage.x
            translationY = decalage.y
        }
}
`;

/** « parler a agent » : méthodes ajoutées dans Serveur.kt seulement si l'application parle à un agent. */
export const AGENTS_SERVEUR_KT = String.raw`
    /** « parler a agent » : flux SSE de l'agent, continuité de conversation et demandes d'accord. */
    suspend fun parlerAgentOuEchouer(route: String, agent: String, message: String, recevoir: (String) -> Unit) {
        // La conversation est celle de ce compte : après une déconnexion ou un autre compte, elle repart de zéro.
        val compte = texte(Session.personne?.get("id"))
        val cle = "$route|$agent|$compte"
        AccordsAgent.rappels[cle] = recevoir
        val url = adresseComplete(route, null, null, emptyList())
        val entetes = entetesDe(url, "POST", null)
        entetes["Accept"] = "text/event-stream"
        val conv = AccordsAgent.conversations[cle]
        val envoi = if (!conv.isNullOrEmpty()) fiche("message" to message, "conversationId" to conv) else fiche("message" to message)
        android.os.Handler(android.os.Looper.getMainLooper()).post { recevoir("") }
        val lecture = LectureFluxAgent(route, agent, compte, recevoir, null)
        // Un compte qui n'est plus connecté coupe la lecture (l'exception ferme la connexion de lireFlux).
        val erreur = withContext(Dispatchers.IO) { lireFlux(url, entetes, versJson(envoi)) { lue -> if (!lecture.traiter(lue)) throw java.io.InterruptedIOException("déconnexion") } }
        // Déconnexion pendant la réponse : rien n'est écrit, rien n'est dit.
        if (lecture.interrompu) return
        if (lecture.tropLong) throw ErreurHumalis("La réponse de l'agent était trop longue : elle a été coupée.")
        if (erreur != null) throw erreur
        lecture.verifierFin()
    }

    suspend fun parlerAgent(route: String, agent: String, message: String, recevoir: (String) -> Unit) {
        try { parlerAgentOuEchouer(route, agent, message, recevoir) } catch (e: ErreurHumalis) { Messages.afficher(e.raison, "erreur") }
    }

    /**
     * Envoie la décision de la personne (approuver / refuser) sur POST /api/<route>/accords/:id, en flux : la décision
     * arrive d'abord (surDecision), puis l'agent conclut dans la même conversation (dans la variable de la page quand
     * elle est connue, sinon dans un message). Rend le statut et, s'il y en a une, l'erreur à dire.
     */
    suspend fun trancherAccordAgent(accord: AccordAgentHumalis, decision: String, surDecision: () -> Unit): Pair<Int, String?> {
        if (accord.id.isEmpty() || accord.id == "." || accord.id == ".." || '/' in accord.id || '\\' in accord.id) {
            return 400 to "Impossible d'enregistrer votre décision."
        }
        val echappe = java.net.URLEncoder.encode(accord.id, "UTF-8").replace("+", "%20")
        val url = adresseComplete(accord.route.trimEnd('/') + "/accords/" + echappe, null, null, emptyList())
        val entetes = entetesDe(url, "POST", null)
        val rappel = AccordsAgent.rappels[accord.route + "|" + accord.agent + "|" + accord.compte]
        val lecture = LectureFluxAgent(accord.route, accord.agent, accord.compte, rappel, surDecision)
        val ecran = android.os.Handler(android.os.Looper.getMainLooper())
        return withContext(Dispatchers.IO) {
            var connexion: HttpURLConnection? = null
            try {
                connexion = (URL(url).openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = false
                    requestMethod = "POST"
                    doOutput = true
                    connectTimeout = 15000
                    readTimeout = 300000
                    for ((nom, valeur) in entetes) setRequestProperty(nom, valeur)
                    setRequestProperty("Content-Type", "application/json")
                    setRequestProperty("Accept", "text/event-stream")
                }
                connexion.outputStream.use { it.write(versJson(fiche("decision" to decision)).toByteArray(Charsets.UTF_8)) }
                val code = connexion.responseCode
                if (code in 200..299) {
                    if ((connexion.contentType ?: "").contains("text/event-stream")) {
                        var erreurFlux: String? = null
                        val lecteur = LignesBornees(connexion.inputStream)
                        var ligne = lecteur.suivante()
                        while (ligne != null && erreurFlux == null && !lecture.interrompu && !lecture.tropLong) {
                            if (ligne.startsWith("data: ")) {
                                val lue = try { lireJson(ligne.substring(6)) } catch (_: Throwable) { null }
                                val raison = texte(champ(lue, "erreur"))
                                if (raison.isNotEmpty()) erreurFlux = raison else if (!lecture.traiter(lue) && lecture.tropLong) {
                                    erreurFlux = "La réponse de l'agent était trop longue : elle a été coupée."
                                }
                            }
                            if (erreurFlux == null && !lecture.interrompu && !lecture.tropLong) ligne = lecteur.suivante()
                        }
                        if (lecteur.tropLong) erreurFlux = "La réponse de l'agent était trop longue : elle a été coupée."
                        lecteur.close()
                        // Déconnexion pendant la suite : la décision est faite, rien d'autre n'est écrit ni dit.
                        if (lecture.interrompu) return@withContext code to null
                        // La décision est faite même si la suite de l'agent manque : la carte s'en va dans tous les cas.
                        ecran.post(surDecision)
                        if (erreurFlux == null && !lecture.recuFin) erreurFlux = "La réponse de l'agent a été interrompue avant la fin."
                        val conclusion = lecture.recu
                        if (erreurFlux == null && rappel == null && conclusion.isNotEmpty()) ecran.post { Messages.afficher(conclusion, "info") }
                        return@withContext code to erreurFlux
                    }
                    connexion.inputStream.close()
                    ecran.post(surDecision)
                    return@withContext code to null
                }
                val texteRecu = lireTexteBorne(connexion.errorStream)
                val lue = try { lireJson(texteRecu) } catch (_: Throwable) { null }
                val msg = texte(champ(lue, "erreur"))
                val repli = when (code) {
                    410 -> "Cet accord a expiré."
                    409 -> "Cet accord a déjà été traité."
                    403 -> "Vous n'avez pas le droit de décider cet accord."
                    401 -> "Connectez-vous pour décider cet accord."
                    else -> "Impossible d'enregistrer votre décision."
                }
                code to msg.ifEmpty { repli }
            } catch (_: IOException) {
                0 to PAS_DE_REPONSE
            } finally {
                connexion?.disconnect()
            }
        }
    }
`;

/** Agents.kt : affichage automatique des demandes d'accord d'agent. */
export const AGENTS_KT = String.raw`// Produit par Humalis : les demandes d'accord des agents IA (« parler a agent »).
package PAQUET

import android.os.Handler
import android.os.Looper
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

data class AccordAgentHumalis(
    val id: String,
    /** Le compte pour qui la demande a été faite : seule cette personne la voit. */
    val compte: String,
    val route: String,
    val agent: String,
    val action: String,
    val donnee: String,
    val cible: String,
    /** Un champ lisible de la fiche, lu par le serveur avec les droits de la personne ; vide s'il n'y en a pas. */
    val libelle: String,
    val parametres: String,
    val roleRequis: String?,
    val enCours: Boolean = false,
)

/**
 * Lit le flux d'un agent (une question, ou la suite après un accord) : le texte au fil de l'eau, les demandes d'accord,
 * l'identifiant de la conversation. Appelée hors de l'écran ; ce qui touche l'écran y repasse.
 */
class LectureFluxAgent(
    private val route: String,
    private val agent: String,
    private val compte: String,
    private val recevoir: ((String) -> Unit)?,
    private val surDecision: (() -> Unit)?,
) {
    private val ecran = Handler(Looper.getMainLooper())
    private val rassemble = StringBuilder()
    var recuFin = false
        private set
    var tropLong = false
        private set
    /** Vrai quand le compte n'est plus connecté : la lecture s'arrête, plus rien n'est écrit. */
    var interrompu = false
        private set
    val recu: String get() = rassemble.toString()

    /** Rend faux quand la lecture doit s'arrêter (déconnexion, autre compte ou réponse trop longue). */
    fun traiter(lue: Any?): Boolean {
        if (interrompu || texte(Session.personne?.get("id")) != compte) {
            interrompu = true
            return false
        }
        val cle = "$route|$agent|$compte"
        if (champ(lue, "decision") is Map<*, *>) surDecision?.let { ecran.post(it) }
        val conv = texte(champ(lue, "conversation"))
        if (conv.isNotEmpty()) AccordsAgent.conversations[cle] = conv
        (champ(lue, "accord") as? Map<*, *>)?.let { m -> AccordsAgent.accord(m, route, agent, compte)?.let { a -> ecran.post { AccordsAgent.ajouter(a) } } }
        val morceau = texte(champ(lue, "t"))
        if (morceau.isNotEmpty() && !tropLong) {
            if (rassemble.length + morceau.length > 250_000) {
                rassemble.append(morceau.take((250_000 - rassemble.length).coerceAtLeast(0)))
                tropLong = true
                val t = rassemble.toString()
                recevoir?.let { r -> ecran.post { r(t) } }
                return false
            } else {
                rassemble.append(morceau)
            }
            val t = rassemble.toString()
            recevoir?.let { r -> ecran.post { r(t) } }
        }
        val fin = champ(lue, "fin") as? Map<*, *>
        if (fin != null) {
            recuFin = true
            val idFin = texte(fin["conversation"])
            if (idFin.isNotEmpty()) AccordsAgent.conversations[cle] = idFin
            if (texte(fin["raisonArret"]) == "trop-long") ecran.post { Messages.afficher("La réponse de l'agent était trop longue : elle a été coupée.", "avertissement") }
        }
        return true
    }

    fun verifierFin() {
        if (tropLong) throw ErreurHumalis("La réponse de l'agent était trop longue : elle a été coupée.")
        if (!recuFin) throw ErreurHumalis("La réponse de l'agent a été interrompue avant la fin.")
    }
}

object AccordsAgent {
    init {
        Session.quandSessionFermee.add { garderSeulement("") }
    }
    /** Les routes d'agents que les pages appellent : leurs demandes encore en attente reviennent à l'ouverture. */
    val routes: List<Pair<String, String>> = ROUTES_AGENTS
    val liste = mutableStateListOf<AccordAgentHumalis>()
    val conversations = java.util.concurrent.ConcurrentHashMap<String, String>()
    /** La variable de chaque agent (« dans reponse ») : la conclusion après un accord y arrive aussi. */
    val rappels = java.util.concurrent.ConcurrentHashMap<String, (String) -> Unit>()

    private fun estIgnorableOuControle(v: Int): Boolean =
        v < 0x20 || v in 0x7F..0x9F || v == 0x00AD || v == 0x034F || v == 0x061C || v == 0x180E
            || v == 0x115F || v == 0x1160 || v == 0x3164 || v == 0xFFA0 || v in 0x200B..0x200F || v in 0x202A..0x202E || v in 0x2060..0x206F
            || v == 0xFEFF || v in 0xFFF9..0xFFFB || v in 0xE0000..0xE007F

    private fun estPorteurJoint(v: Int): Boolean =
        v > 0x7F && !estIgnorableOuControle(v) && !Character.isWhitespace(v)

    /** Retire les caractères de contrôle, invisibles et d'inversion de sens d'écriture (garde ZWJ/ZWNJ entre glyphes qui s'en servent). */
    private fun sain(texte: String): String {
        val points = texte.codePoints().toArray()
        val out = StringBuilder(texte.length)
        for (i in points.indices) {
            val v = points[i]
            if (v == 0x09 || v == 0x0A || v == 0x0D || v == 0x2028 || v == 0x2029) {
                out.append(' ')
                continue
            }
            if ((v == 0x200C || v == 0x200D) && i > 0 && i + 1 < points.size
                && estPorteurJoint(points[i - 1]) && estPorteurJoint(points[i + 1])) {
                out.appendCodePoint(v)
                continue
            }
            if (estIgnorableOuControle(v)) continue
            out.appendCodePoint(v)
        }
        return out.toString().trim()
    }

    /** Une demande d'accord lue dans le flux ou dans la liste du serveur. */
    fun accord(champs: Map<*, *>, route: String, agent: String, compte: String): AccordAgentHumalis? {
        val id = texte(champs["id"])
        if (id.isEmpty()) return null
        fun sansGuillemets(t: String) = sain(t).replace('«', '‹').replace('»', '›')
        val paramsMap = champs["parametres"] as? Map<*, *>
        // Un argument par ligne, et un texte entre guillemets (ceux qu'il contient deviennent ‹ ›) : une valeur n'imite un
        // argument de plus ni par une virgule, ni par un saut de ligne (il y devient une espace), ni en refermant ses guillemets.
        val paramsTexte = paramsMap?.entries?.sortedBy { it.key.toString() }?.joinToString("\n") { (k, v) ->
            val valTexte = when (v) {
                is Map<*, *>, is List<*> -> sain(versJson(v))
                is String -> "« " + sansGuillemets(v) + " »"
                else -> sain(texte(v))
            }
            sansGuillemets(k.toString()) + " : " + valTexte
        } ?: ""
        return AccordAgentHumalis(
            id = id,
            compte = compte,
            route = route,
            agent = sain(texte(champs["agent"])).ifEmpty { sain(agent) },
            action = sain(texte(champs["action"])).ifEmpty { "action" },
            donnee = sain(texte(champs["donnee"])),
            cible = sain(texte(champs["cible"])),
            libelle = sain(texte(champs["libelle"])),
            parametres = paramsTexte,
            roleRequis = sain(texte(champs["roleRequis"])).ifEmpty { null },
        )
    }

    fun ajouter(accord: AccordAgentHumalis) {
        if (accord.compte == texte(Session.personne?.get("id")) && liste.none { it.id == accord.id }) liste.add(accord)
    }

    /** Un autre compte (ou personne) : les conversations, variables et demandes des autres comptes sont oubliées. */
    fun garderSeulement(compte: String) {
        val fin = "|$compte"
        conversations.keys.removeAll { compte.isEmpty() || !it.endsWith(fin) }
        rappels.keys.removeAll { compte.isEmpty() || !it.endsWith(fin) }
        liste.removeAll { compte.isEmpty() || it.compte != compte }
    }

    /** La personne connue : les demandes encore en attente de SON compte reviennent (jamais celles d'un autre). */
    suspend fun relire() {
        val compte = texte(Session.personne?.get("id"))
        if (compte.isEmpty()) return
        for ((route, agent) in routes) {
            val reponse = Session.brut("$route/accords?pour=moi", "GET") ?: continue
            if (reponse.first !in 200..299) continue
            (reponse.second as? List<*>)?.forEach { v ->
                val m = v as? Map<*, *> ?: return@forEach
                if (texte(m["agent"]) == agent) accord(m, route, agent, compte)?.let { ajouter(it) }
            }
        }
    }

    /** La décision est faite : la carte s'en va, une fois, et la personne le lit. */
    fun decide(accord: AccordAgentHumalis, approuver: Boolean) {
        if (liste.none { it.id == accord.id }) return
        liste.removeAll { it.id == accord.id }
        Messages.afficher(
            if (approuver) "Accord donné : action « " + accord.action + " » effectuée." else "Action « " + accord.action + " » refusée.",
            if (approuver) "reussite" else "info",
        )
    }

    suspend fun trancher(accord: AccordAgentHumalis, approuver: Boolean) {
        val idx = liste.indexOfFirst { it.id == accord.id }
        if (idx < 0 || liste[idx].enCours) return
        liste[idx] = liste[idx].copy(enCours = true)
        val (statut, erreur) = Serveur.trancherAccordAgent(accord, if (approuver) "approuver" else "refuser") { decide(accord, approuver) }
        if (statut in 200..299) {
            decide(accord, approuver)
            if (erreur != null) Messages.afficher(erreur, "erreur")
        } else {
            Messages.afficher(erreur ?: "Impossible d'enregistrer votre décision.", "erreur")
            if (statut == 404 || statut == 409 || statut == 410) {
                liste.removeAll { it.id == accord.id }
            } else {
                val i = liste.indexOfFirst { it.id == accord.id }
                if (i >= 0) liste[i] = liste[i].copy(enCours = false)
            }
        }
    }
}

@Composable
fun AccordsAgentHumalis(lancer: (suspend () -> Unit) -> Unit) {
    // Seules les demandes du compte connecté s'affichent : après une déconnexion, elles disparaissent.
    val compte = texte(Session.personne?.get("id"))
    // À l'ouverture de l'application et à chaque compte connecté : les demandes encore en attente reviennent.
    LaunchedEffect(compte) {
        AccordsAgent.garderSeulement(compte)
        AccordsAgent.relire()
    }
    val visibles = AccordsAgent.liste.filter { it.compte == compte }
    if (visibles.isEmpty()) return
    Box(Modifier.fillMaxSize().padding(16.dp), contentAlignment = Alignment.BottomCenter) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            visibles.forEach { accord ->
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surface,
                    tonalElevation = 4.dp,
                    shadowElevation = 6.dp,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(Modifier.padding(14.dp)) {
                        val role = if (accord.roleRequis != null) " (rôle " + accord.roleRequis + ")" else ""
                        Text("Accord demandé par l’agent « " + accord.agent + " »" + role, fontWeight = FontWeight.SemiBold)
                        Spacer(Modifier.height(4.dp))
                        val sur = if (accord.donnee.isNotEmpty()) " sur " + accord.donnee else ""
                        // La fiche visée : son champ lisible ; l'identifiant s'il n'y en a pas.
                        val fiche = if (accord.libelle.isNotEmpty()) " « " + accord.libelle + " »" else if (accord.cible.isNotEmpty()) " (" + accord.cible + ")" else ""
                        Text("Action « " + accord.action + " »" + sur + fiche)
                        if (accord.parametres.isNotEmpty()) {
                            Spacer(Modifier.height(4.dp))
                            Text(accord.parametres, style = MaterialTheme.typography.bodySmall)
                        }
                        Spacer(Modifier.height(10.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)) {
                            OutlinedButton(enabled = !accord.enCours, onClick = { lancer { AccordsAgent.trancher(accord, false) } }) {
                                Text("Refuser")
                            }
                            Button(enabled = !accord.enCours, onClick = { lancer { AccordsAgent.trancher(accord, true) } }) {
                                Text("Accepter")
                            }
                        }
                    }
                }
            }
        }
    }
}
`;

/** Un modèle de code que l'on adapte morceau par morceau : un morceau qui n'y est plus arrête la compilation, au lieu de produire un code faux. */
class Modele {
  constructor(readonly texte: string, private readonly fichier: string) {}
  replace(de: string, par: string | (() => string)): Modele {
    if (!this.texte.includes(de)) throw new Error(`${this.fichier} : ce morceau du modèle a changé, sa variante ne peut plus s'écrire : ${de.trim().slice(0, 80)}`);
    return new Modele(this.texte.replace(de, typeof par === 'string' ? () => par : par), this.fichier);
  }
}

export function serveurKotlin(avecRend: boolean): string {
  if (!avecRend) return SERVEUR_KT;
  const blocMedias = String.raw`private class Reponse(val code: Int, val corps: String, val cookies: List<String>, val reservee: Boolean = false, val octets: ByteArray? = null, val typeContenu: String = "")

/** Les réponses binaires d'une source (« et rend un son / une image / un fichier ») : vérifiées et gardées avec leur type, hors de l'interface. */
object MediasSources {
    private val donneesParAdresse = java.util.concurrent.ConcurrentHashMap<String, Pair<ByteArray, String>>()
    private val ordre = java.util.concurrent.ConcurrentLinkedQueue<String>()
    private const val LIMITE = 32
    @Volatile private var branche = false

    fun toutLiberer() {
        val toutes = LinkedHashSet<String>().apply {
            addAll(donneesParAdresse.keys)
            while (true) { add(ordre.poll() ?: break) }
        }
        donneesParAdresse.clear()
        for (a in toutes) liberer(a)
    }

    fun estBinaire(type: String): Boolean =
        type.startsWith("audio/") || type.startsWith("image/") || type.startsWith("video/")
            || type == "application/octet-stream" || type == "application/pdf"

    fun typeImage(octets: ByteArray): String? {
        if (octets.size < 12) return null
        val b = { i: Int -> octets[i].toInt() and 0xFF }
        if (b(0) == 0x89 && b(1) == 0x50 && b(2) == 0x4E && b(3) == 0x47) return "image/png"
        if (b(0) == 0xFF && b(1) == 0xD8 && b(2) == 0xFF) return "image/jpeg"
        if (b(0) == 0x47 && b(1) == 0x49 && b(2) == 0x46) return "image/gif"
        if (b(0) == 0x52 && b(1) == 0x49 && b(2) == 0x46 && b(3) == 0x46
            && b(8) == 0x57 && b(9) == 0x45 && b(10) == 0x42 && b(11) == 0x50) return "image/webp"
        return null
    }

    private fun extensionPour(type: String, rend: String): String = when (type) {
        "image/png" -> "png"
        "image/jpeg" -> "jpg"
        "image/gif" -> "gif"
        "image/webp" -> "webp"
        "audio/wav", "audio/x-wav", "audio/wave" -> "wav"
        "audio/mpeg", "audio/mp3" -> "mp3"
        "audio/mp4", "audio/m4a", "audio/aac" -> "m4a"
        "audio/ogg" -> "ogg"
        "application/pdf" -> "pdf"
        else -> if (rend == "son") "wav" else "bin"
    }

    fun liberer(adresse: String) {
        donneesParAdresse.remove(adresse)
        if (adresse.startsWith("file://")) {
            try { java.io.File(adresse.removePrefix("file://")).delete() } catch (_: Exception) { }
        }
    }

    fun enregistrer(octets: ByteArray, typeContenu: String, rend: String): String {
        if (!branche) {
            branche = true
            Session.quandPersonnePartie.add { toutLiberer() }
        }
        val image = typeImage(octets)
        if (rend == "image" && image == null) {
            throw ErreurHumalis("La réponse n'est pas une image (JPEG, PNG, WebP ou GIF attendu).")
        }
        val type = image ?: typeContenu.ifBlank { if (rend == "son") "audio/wav" else "application/octet-stream" }
        val ext = extensionPour(type, rend)
        val dossier = java.io.File(Appli.contexte.cacheDir, "humalis").apply { mkdirs() }
        val fichier = java.io.File.createTempFile("humalis-media-", ".#{ext}", dossier)
        fichier.writeBytes(octets)
        val uri = "file://" + fichier.absolutePath
        donneesParAdresse[uri] = octets to type
        ordre.add(uri)
        while (ordre.size > LIMITE) {
            val ancienne = ordre.poll() ?: break
            liberer(ancienne)
        }
        return uri
    }
}`;

  return new Modele(SERVEUR_KT, 'Serveur.kt')
    .replace('private class Reponse(val code: Int, val corps: String, val cookies: List<String>, val reservee: Boolean = false)', () => blocMedias)
    .replace(
      '            val code = connexion.responseCode\n            val flux = if (code >= 400) connexion.errorStream else connexion.inputStream\n            val texte = flux?.use { String(octetsBornes(it), Charsets.UTF_8) } ?: ""\n            Reponse(code, texte, connexion.headerFields["Set-Cookie"] ?: emptyList(), (connexion.getHeaderField("Cache-Control") ?: "").contains("no-store", ignoreCase = true))',
      '            val code = connexion.responseCode\n            val flux = if (code >= 400) connexion.errorStream else connexion.inputStream\n            val raw = flux?.use { octetsBornes(it) } ?: ByteArray(0)\n            val texte = String(raw, Charsets.UTF_8)\n            val typeContenu = (connexion.contentType ?: "").substringBefore(\';\').trim().lowercase()\n            Reponse(code, texte, connexion.headerFields["Set-Cookie"] ?: emptyList(), (connexion.getHeaderField("Cache-Control") ?: "").contains("no-store", ignoreCase = true), raw, typeContenu)',
    )
    .replace(
      '        source: SourceHumalis? = null,\n        filtres: List<Pair<String, String>> = emptyList(),\n        dans: String? = null,\n        suivi: ((EtatRequete) -> Unit)? = null,\n        cleEnvoi: String? = null,\n        sansReponse: Boolean = false,\n    ): Any? {',
      '        source: SourceHumalis? = null,\n        filtres: List<Pair<String, String>> = emptyList(),\n        dans: String? = null,\n        rend: String? = null,\n        suivi: ((EtatRequete) -> Unit)? = null,\n        cleEnvoi: String? = null,\n        sansReponse: Boolean = false,\n    ): Any? {',
    )
    .replace(
      '            // Une réponse qu\'aucune variable n\'attend n\'est pas lue ; celle d\'une API qui ne se lit pas est une erreur.\n            val vide = r.corps.isBlank() || sansReponse',
      String.raw`            // Une réponse qu'aucune variable n'attend n'est pas lue ; celle d'une API qui ne se lit pas est une erreur.
            if (rend != null && !sansReponse) {
                val urlMedia = MediasSources.enregistrer(r.octets ?: ByteArray(0), r.typeContenu, rend)
                suivi?.invoke(EtatRequete())
                return urlMedia
            }
            if (source != null && !sansReponse && dans == null && MediasSources.estBinaire(r.typeContenu)) {
                throw ErreurHumalis("La route a renvoyé un contenu binaire (" + r.typeContenu + ") mais n’annonce pas ce qu’elle rend. Ajoutez « et rend un son », « et rend une image » ou « et rend un fichier » sur la route.")
            }
            val vide = r.corps.isBlank() || sansReponse`,
    )
    .replace(
      '    suspend fun lire(\n        adresse: String,\n        methode: String? = null,\n        envoi: Map<String, Any?>? = null,\n        id: String? = null,\n        source: SourceHumalis? = null,\n        filtres: List<Pair<String, String>> = emptyList(),\n        dans: String? = null,\n        suivi: ((EtatRequete) -> Unit)? = null,\n        horsLigne: Boolean = false,\n    ): Any? = try {\n        appel(adresse, methode, envoi, id, source, filtres, dans, suivi)',
      '    suspend fun lire(\n        adresse: String,\n        methode: String? = null,\n        envoi: Map<String, Any?>? = null,\n        id: String? = null,\n        source: SourceHumalis? = null,\n        filtres: List<Pair<String, String>> = emptyList(),\n        dans: String? = null,\n        rend: String? = null,\n        suivi: ((EtatRequete) -> Unit)? = null,\n        horsLigne: Boolean = false,\n    ): Any? = try {\n        appel(adresse, methode, envoi, id, source, filtres, dans, rend, suivi)',
    )
    .replace(
      '    suspend fun appelReussi(\n        adresse: String,\n        methode: String? = null,\n        envoi: Map<String, Any?>? = null,\n        id: String? = null,\n        source: SourceHumalis? = null,\n        filtres: List<Pair<String, String>> = emptyList(),\n        dans: String? = null,\n        suivi: ((EtatRequete) -> Unit)? = null,\n    ): Boolean = try {\n        appel(adresse, methode, envoi, id, source, filtres, dans, suivi, sansReponse = true)',
      '    suspend fun appelReussi(\n        adresse: String,\n        methode: String? = null,\n        envoi: Map<String, Any?>? = null,\n        id: String? = null,\n        source: SourceHumalis? = null,\n        filtres: List<Pair<String, String>> = emptyList(),\n        dans: String? = null,\n        rend: String? = null,\n        suivi: ((EtatRequete) -> Unit)? = null,\n    ): Boolean = try {\n        appel(adresse, methode, envoi, id, source, filtres, dans, rend, suivi, sansReponse = true)',
    )
    .texte;
}

export function lecteurMediaSourceKotlin(avecRend: boolean): string {
  if (avecRend) {
    return String.raw`// Produit par Humalis : lecture d'un son reçu en mémoire ou par adresse (« jouer le son … »).
package PAQUET

private var lecteurMediaSource: android.media.MediaPlayer? = null

fun MediasSources.jouer(adresse: String, volume: Double? = null) {
    if (adresse.isBlank()) return
    try {
        lecteurMediaSource?.release()
        val source = if (adresse.startsWith("file://")) adresse.removePrefix("file://") else adresse
        lecteurMediaSource = android.media.MediaPlayer().apply {
            setDataSource(source)
            val v = (volume ?: 1.0).coerceIn(0.0, 1.0).toFloat()
            setVolume(v, v)
            prepare()
            start()
        }
    } catch (_: Exception) {
    }
}
`;
  }
  return String.raw`// Produit par Humalis : lecture d'un son reçu en mémoire ou par adresse (« jouer le son … »).
package PAQUET

object MediasSources {
    private var lecteur: android.media.MediaPlayer? = null

    fun jouer(adresse: String, volume: Double? = null) {
        if (adresse.isBlank()) return
        try {
            lecteur?.release()
            val source = if (adresse.startsWith("file://")) adresse.removePrefix("file://") else adresse
            lecteur = android.media.MediaPlayer().apply {
                setDataSource(source)
                val v = (volume ?: 1.0).coerceIn(0.0, 1.0).toFloat()
                setVolume(v, v)
                prepare()
                start()
            }
        } catch (_: Exception) {
        }
    }
}
`;
}
