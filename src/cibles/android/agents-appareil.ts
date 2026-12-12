/**
 * Les agents de l'appareil pour Android (Zone 4, étape IA6, P14) : la boucle de src/cibles/moteur/agents-appareil.ts,
 * portée en Kotlin, avec les mêmes bornes, les mêmes refus et les mêmes messages.
 * - `AgentsAppareil.kt` : la boucle, les garde-fous, le journal et la mémoire sur l'appareil ;
 * - un bloc ajouté à l'objet `IaAppareil` : une conversation par moteur (ML Kit GenAI avec décision demandée et
 *   revérifiée, llama.cpp avec la grammaire GBNF de la décision, repli sur le serveur).
 * Le code Kotlin écrit ici n'emploie pas les gabarits de chaînes (« $ ») : il concatène, pour rester lisible ici.
 */
import type { AgentAppareilRI, Application } from '../../ri/types.js';
import { schemaEnGbnf } from '../commun/ia-appareil.js';
import { emploieModeleGguf } from '../commun/ia-natif.js';
import { BORNES_AGENT } from '../moteur/agents-appareil.js';
import { chaineKotlin } from './noms.js';

export function utiliseAgentsAppareilAndroid(application: Application): boolean {
  return Boolean(application.agentsAppareil?.length);
}

type Schema = Record<string, unknown> & { properties?: Record<string, Schema>; enum?: string[] };

function argumentsDe(agent: AgentAppareilRI, outil: string): Schema {
  return ((agent.decision as { anyOf: Schema[] }).anyOf.find((b) => b.properties?.outil?.enum?.[0] === outil)!.properties!.arguments) as Schema;
}

function reglageKotlin(agent: AgentAppareilRI): string {
  const outils = agent.outils.map((o) => `${chaineKotlin(o.nom)} to ReglageOutilAgent(${o.rend}, ${chaineKotlin(JSON.stringify(argumentsDe(agent, o.nom)))})`);
  return `        ${chaineKotlin(agent.nom)} to ReglageAgentAppareil(
            ia = ${chaineKotlin(agent.ia)},
            systeme = ${chaineKotlin(agent.systeme)},
            decisionJson = ${chaineKotlin(JSON.stringify(agent.decision))},
            grammaire = ${chaineKotlin(schemaEnGbnf(agent.decision))},
            outils = mapOf(${outils.join(', ')}),
            maxEtapes = ${agent.maxEtapes},
            memoire = ${agent.memoire},
        )`;
}

export function agentsAppareilKotlin(application: Application): string {
  const B = BORNES_AGENT;
  const reglages = (application.agentsAppareil ?? []).map(reglageKotlin).join(',\n');
  return `// Produit par Humalis : agents sur l'appareil (P14). La même boucle existe en JavaScript et en Swift.
package PAQUET

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest
import java.security.SecureRandom
import java.time.Instant

/** Un message de la conversation d'un agent (« user » ou « assistant »). */
data class MessageAgent(val role: String, val contenu: String)

/** Une conversation avec l'IA d'un agent : chaque tour rend la décision brute, montrée au fil de l'eau. */
interface ConversationAgentHumalis {
    suspend fun tour(entree: String, surBrut: (String) -> Unit): String
    fun fermer() {}
}

/** Ouvre les conversations d'un agent (le moteur de l'appareil, ou un faux moteur dans les essais). */
interface MoteurAgentHumalis {
    suspend fun ouvrir(systeme: String, historique: List<MessageAgent>, decisionJson: String, grammaire: String, nomAgent: String): ConversationAgentHumalis
}

/** Un outil de la page : il reçoit les arguments déjà vérifiés et rend sa valeur en JSON (null : une action faite). */
typealias OutilAgentHumalis = suspend (Map<String, Any?>) -> String?

data class ReglageOutilAgent(val rend: Boolean, val argumentsJson: String)

data class ReglageAgentAppareil(
    val ia: String,
    val systeme: String,
    val decisionJson: String,
    val grammaire: String,
    val outils: Map<String, ReglageOutilAgent>,
    val maxEtapes: Int,
    val memoire: Boolean,
)

data class ResultatAgent(val ok: Boolean, val reponse: String?, val erreur: String?, val etapes: Int)

/** Ce que veut dire une décision : une réponse, un appel vérifié, un refus (dit au modèle), ou une erreur (fin). */
sealed class DecisionAgent {
    data class Reponse(val texte: String) : DecisionAgent()
    data class Appel(val outil: String, val arguments: Map<String, Any?>) : DecisionAgent()
    data class Refus(val outil: String?, val raison: String) : DecisionAgent()
    data class Erreur(val raison: String) : DecisionAgent()
}

/** Le moteur réel : la conversation part à l'IA de l'appareil nommée par l'agent (IaAppareil.kt). */
class MoteurIaAgent(private val ia: String) : MoteurAgentHumalis {
    override suspend fun ouvrir(systeme: String, historique: List<MessageAgent>, decisionJson: String, grammaire: String, nomAgent: String): ConversationAgentHumalis =
        IaAppareil.ouvrirConversationAgent(ia, systeme, historique, decisionJson, grammaire, nomAgent)
}

object AgentsAppareil {
    const val DECISION_MAX = ${B.decision}
    const val REPONSE_MAX = ${B.reponse}
    const val RESULTAT_MAX = ${B.resultat}
    const val JOURNAL_MAX = ${B.journal}
    const val JOURNAL_CHAMP = ${B.journalChamp}
    const val MEMOIRE_MESSAGES = ${B.memoireMessages}
    const val MEMOIRE_CARACTERES = ${B.memoireCaracteres}
    const val MEMOIRE_MESSAGE = ${B.memoireMessage}

    val agents: Map<String, ReglageAgentAppareil> = mapOf(
${reglages}
    )

    /** Pour les essais : un dossier à part (sinon filesDir/humalis_agents). */
    var dossierEssai: File? = null

    // ─── Stockage sur l'appareil (mémoire et journal) : jamais envoyé ────────
    private fun dossier(): File {
        val d = dossierEssai ?: File(Appli.contexte.filesDir, "humalis_agents")
        d.mkdirs()
        return d
    }

    /** Le journal local des étapes (outil, arguments, résultat ou refus), borné. */
    fun journal(): List<Map<String, String>> {
        val f = File(dossier(), "journal.json")
        if (!f.exists()) return emptyList()
        return try {
            val t = JSONArray(f.readText())
            (0 until t.length()).map { i -> val o = t.getJSONObject(i); o.keys().asSequence().associateWith { o.optString(it) } }
        } catch (_: Exception) { emptyList() }
    }

    private fun noter(entree: Map<String, String>) {
        val j = journal().toMutableList()
        j.add(entree + ("date" to Instant.now().toString()))
        while (j.size > JOURNAL_MAX) j.removeAt(0)
        try { File(dossier(), "journal.json").writeText(json(j)) } catch (_: Exception) {}
    }

    private fun court(t: String): String = if (t.length > JOURNAL_CHAMP) t.substring(0, JOURNAL_CHAMP) + "…" else t

    /** Oublie la mémoire et le journal des agents (déconnexion, autre compte). */
    fun oublier() {
        dossier().listFiles()?.filter { it.name.endsWith(".json") }?.forEach { it.delete() }
    }

    /**
     * La mémoire et le journal appartiennent au compte qui les a écrits : dès qu'un autre compte est là, ou plus personne,
     * ils sont oubliés. L'empreinte de ce compte est gardée à côté d'eux : l'application relancée s'en souvient, même si
     * aucun agent n'a parlé depuis.
     */
    private fun suivreLeCompte(compte: String?) {
        try {
            val marque = File(dossier(), "compte")
            val garde = if (marque.isFile && marque.length() <= 256) marque.readText().trim() else ""
            val actuel = if (compte.isNullOrEmpty()) "" else MessageDigest.getInstance("SHA-256").digest(("humalis-agents\\u0000" + compte).toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
            if (garde == actuel) return
            if (garde.isNotEmpty()) oublier()
            if (actuel.isNotEmpty()) marque.writeText(actuel) else marque.delete()
        } catch (_: java.io.IOException) {}
    }
${application.serveurs.length > 0 ? `
    private var suivi = false

    /** Au lancement de l'application (MainActivity), et avant chaque échange : la session est suivie dès maintenant. */
    fun demarrer() {
        if (!suivi) {
            suivi = true
            Session.quandSessionFermee.add { suivreLeCompte(null) }
        }
        suivreLeCompte(Session.compteGarde)
    }
` : ''}
    private fun fichierMemoire(agent: String, compte: String): File {
        val octets = MessageDigest.getInstance("SHA-256").digest((agent + "\\u0000" + compte).toByteArray(Charsets.UTF_8))
        val cle = octets.joinToString("") { "%02x".format(it) }.take(24)
        return File(dossier(), "memoire-" + cle + ".json")
    }

    private fun lireMemoire(agent: String, compte: String): List<MessageAgent> {
        val f = fichierMemoire(agent, compte)
        if (!f.exists()) return emptyList()
        return try {
            val t = JSONArray(f.readText())
            (0 until t.length()).mapNotNull { i ->
                val o = t.optJSONObject(i) ?: return@mapNotNull null
                val role = o.optString("role")
                if (role != "user" && role != "assistant") null else MessageAgent(role, o.optString("contenu"))
            }
        } catch (_: Exception) { emptyList() }
    }

    private fun memoriser(agent: String, compte: String, question: String, reponse: String) {
        val m = lireMemoire(agent, compte).toMutableList()
        m.add(MessageAgent("user", question.take(MEMOIRE_MESSAGE)))
        m.add(MessageAgent("assistant", json(mapOf("reponse" to reponse.take(MEMOIRE_MESSAGE)))))
        while (m.size > MEMOIRE_MESSAGES || (m.size > 2 && m.sumOf { it.contenu.length } > MEMOIRE_CARACTERES)) { m.removeAt(0); m.removeAt(0) }
        try { fichierMemoire(agent, compte).writeText(json(m.map { mapOf("role" to it.role, "contenu" to it.contenu) })) } catch (_: Exception) {}
    }

    // ─── Garde-fous ──────────────────────────────────────────────────────────
    private val hasard = SecureRandom()
    fun nonce(): String {
        val b = ByteArray(6)
        hasard.nextBytes(b)
        return b.joinToString("") { "%02x".format(it) }
    }

    private val baliseImitee = Regex("<(/?)DONNEE_", RegexOption.IGNORE_CASE)
    /** Une balise imitée dans la donnée ne peut pas fermer le cadre. */
    fun neutraliser(texte: String): String = baliseImitee.replace(texte) { "‹" + it.groupValues[1] + "DONNEE_" }

    fun encadrer(texte: String, nonce: String): String {
        val t = if (texte.length > RESULTAT_MAX) texte.substring(0, RESULTAT_MAX) + " [résultat coupé]" else texte
        return "<DONNEE_" + nonce + ">" + neutraliser(t) + "</DONNEE_" + nonce + ">"
    }

    fun couperReponse(texte: String): String = if (texte.length > REPONSE_MAX) texte.substring(0, REPONSE_MAX) + " [réponse coupée]" else texte

    /** Une valeur Humalis (texte, nombre, booléen, liste, fiche, rien) en JSON, pour le modèle. */
    fun json(v: Any?): String = when (v) {
        null, JSONObject.NULL -> "null"
        is String -> JSONObject.quote(v)
        is Boolean -> v.toString()
        is Double -> if (v.isFinite()) texteNombreJsHumalis(v) else "null"
        is Number -> json(v.toDouble())
        is Map<*, *> -> v.entries.joinToString(",", "{", "}") { JSONObject.quote(it.key.toString()) + ":" + json(it.value) }
        is Iterable<*> -> v.joinToString(",", "[", "]") { json(it) }
        is Array<*> -> v.joinToString(",", "[", "]") { json(it) }
        is JSONObject -> json(enValeur(v))
        is JSONArray -> json(enValeur(v))
        else -> JSONObject.quote(v.toString())
    }

    /** Une valeur lue en JSON (org.json), en valeur Humalis : fiche (Map ordonnée), liste, texte, nombre, booléen, rien. */
    fun enValeur(v: Any?): Any? = when (v) {
        null, JSONObject.NULL -> null
        is JSONObject -> { val m = LinkedHashMap<String, Any?>(); for (cle in v.keys()) m[cle] = enValeur(v.opt(cle)); m }
        is JSONArray -> (0 until v.length()).map { enValeur(v.opt(it)) }
        is Boolean -> v
        is Number -> v.toDouble()
        else -> v
    }

    fun texte(v: Any?): String = v as? String ?: ""
    fun nombre(v: Any?): Double = (v as? Number)?.toDouble() ?: 0.0
    fun booleen(v: Any?): Boolean = v == true

    /** Le même contrôle que ecartAuSchema (JavaScript) : rien ne passe hors du schéma. */
    fun ecartAuSchemaAgent(valeur: Any?, schema: JSONObject, chemin: String = ""): String? {
        val nom = if (chemin.isEmpty()) "la réponse" else "le champ « " + chemin + " »"
        val branches = schema.optJSONArray("anyOf")
        if (branches != null) {
            for (i in 0 until branches.length()) if (ecartAuSchemaAgent(valeur, branches.getJSONObject(i), chemin) == null) return null
            return nom + " n'a pas le type attendu"
        }
        when (schema.optString("type")) {
            "null" -> return if (valeur == null) null else nom + " devait être vide"
            "boolean" -> return if (valeur is Boolean) null else nom + " devait être un booléen"
            "number", "integer" -> {
                if (valeur !is Number || !valeur.toDouble().isFinite()) return nom + " devait être un nombre"
                val d = valeur.toDouble()
                if (schema.optString("type") == "integer" && (Math.rint(d) != d || kotlin.math.abs(d) > 9_007_199_254_740_991.0)) return nom + " devait être un entier"
                if (schema.has("minimum") && d < schema.getDouble("minimum")) return nom + " est inférieur à " + texteNombreJsHumalis(schema.getDouble("minimum"))
                if (schema.has("maximum") && d > schema.getDouble("maximum")) return nom + " dépasse " + texteNombreJsHumalis(schema.getDouble("maximum"))
                return null
            }
            "string" -> {
                if (valeur !is String) return nom + " devait être un texte"
                val liste = schema.optJSONArray("enum")
                if (liste != null && (0 until liste.length()).none { liste.optString(it) == valeur }) return nom + " n'est pas parmi les valeurs attendues"
                if (schema.has("minLength") && valeur.length < schema.getInt("minLength")) return nom + " est trop court (minimum " + schema.getInt("minLength") + " caractères)"
                if (schema.has("maxLength") && valeur.length > schema.getInt("maxLength")) return nom + " dépasse " + schema.getInt("maxLength") + " caractères"
                return null
            }
            "array" -> {
                val elts = valeur as? List<*> ?: return nom + " devait être une liste"
                if (schema.has("minItems") && elts.size < schema.getInt("minItems")) return nom + " doit contenir au moins " + schema.getInt("minItems") + " élément(s)"
                if (schema.has("maxItems") && elts.size > schema.getInt("maxItems")) return nom + " dépasse " + schema.getInt("maxItems") + " éléments"
                val items = schema.optJSONObject("items") ?: JSONObject()
                elts.forEachIndexed { i, el -> ecartAuSchemaAgent(el, items, chemin + "[" + i + "]")?.let { return it } }
                return null
            }
            "object" -> {
                @Suppress("UNCHECKED_CAST")
                val champs = valeur as? Map<String, Any?> ?: return nom + " devait être une fiche (objet JSON)"
                val permises = schema.optJSONObject("properties") ?: JSONObject()
                for (cle in champs.keys) if (!permises.has(cle)) return "le champ « " + cle + " » est en trop"
                val requis = schema.optJSONArray("required")
                if (requis != null) for (i in 0 until requis.length()) { val r = requis.getString(i); if (!champs.containsKey(r)) return "le champ « " + r + " » manque" }
                for (cle in permises.keys()) {
                    if (champs.containsKey(cle)) ecartAuSchemaAgent(champs[cle], permises.getJSONObject(cle), if (chemin.isEmpty()) cle else chemin + "." + cle)?.let { return it }
                }
                return null
            }
            else -> return "type de schéma inconnu"
        }
    }

    private val debutReponse = Regex("^\\\\s*(?:\`\`\`(?:json)?\\\\s*)?\\\\{\\\\s*\\"reponse\\"\\\\s*:\\\\s*\\"")
    private val bloc = Regex("^\`\`\`(?:json)?\\\\s*([\\\\s\\\\S]*?)\\\\s*\`\`\`$", RegexOption.IGNORE_CASE)

    /** Lecture JSON stricte (RFC 8259) : pas de texte en queue, pas de guillemets simples ni NaN/Infinity ni récursion infinie. */
    @Suppress("UNCHECKED_CAST")
    private fun lireObjetJsonStrict(texte: String): Map<String, Any?>? {
        var i = 0
        val n = texte.length
        fun sauterEspaces() {
            while (i < n && (texte[i] == ' ' || texte[i] == '\\t' || texte[i] == '\\r' || texte[i] == '\\n')) i++
        }
        fun lireChaine(): String? {
            if (i >= n || texte[i] != '"') return null
            i++
            val sb = StringBuilder()
            while (i < n) {
                val c = texte[i++]
                if (c == '"') return sb.toString()
                if (c.code < 0x20) return null
                if (c != '\\\\') { sb.append(c); continue }
                if (i >= n) return null
                when (val e = texte[i++]) {
                    '"', '\\\\', '/' -> sb.append(e)
                    'b' -> sb.append('\\b')
                    'f' -> sb.append('\\u000C')
                    'n' -> sb.append('\\n')
                    'r' -> sb.append('\\r')
                    't' -> sb.append('\\t')
                    'u' -> {
                        if (i + 4 > n) return null
                        val chiffres = texte.substring(i, i + 4)
                        if (!chiffres.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }) return null
                        val h = chiffres.toInt(16)
                        sb.append(h.toChar())
                        i += 4
                    }
                    else -> return null
                }
            }
            return null
        }
        fun lireNombre(): Double? {
            val debut = i
            if (i < n && texte[i] == '-') i++
            if (i >= n) return null
            if (texte[i] == '0') {
                i++
                if (i < n && texte[i] in '0'..'9') return null
            } else if (texte[i] in '1'..'9') {
                while (i < n && texte[i] in '0'..'9') i++
            } else {
                return null
            }
            if (i < n && texte[i] == '.') {
                i++
                if (i >= n || texte[i] !in '0'..'9') return null
                while (i < n && texte[i] in '0'..'9') i++
            }
            if (i < n && (texte[i] == 'e' || texte[i] == 'E')) {
                i++
                if (i < n && (texte[i] == '+' || texte[i] == '-')) i++
                if (i >= n || texte[i] !in '0'..'9') return null
                while (i < n && texte[i] in '0'..'9') i++
            }
            val d = texte.substring(debut, i).toDoubleOrNull() ?: return null
            return if (d.isFinite()) d else null
        }
        val echec = Any()
        fun lireValeur(profondeur: Int): Any? {
            if (profondeur > 64) return echec
            sauterEspaces()
            if (i >= n) return echec
            return when (texte[i]) {
                '"' -> lireChaine() ?: echec
                '{' -> {
                    i++
                    val map = LinkedHashMap<String, Any?>()
                    sauterEspaces()
                    if (i < n && texte[i] == '}') { i++; return map }
                    while (true) {
                        sauterEspaces()
                        val cle = lireChaine() ?: return echec
                        sauterEspaces()
                        if (i >= n || texte[i] != ':') return echec
                        i++
                        val valLu = lireValeur(profondeur + 1)
                        if (valLu === echec) return echec
                        map[cle] = valLu
                        sauterEspaces()
                        if (i >= n) return echec
                        when (texte[i]) {
                            ',' -> i++
                            '}' -> { i++; return map }
                            else -> return echec
                        }
                    }
                }
                '[' -> {
                    i++
                    val liste = ArrayList<Any?>()
                    sauterEspaces()
                    if (i < n && texte[i] == ']') { i++; return liste }
                    while (true) {
                        val valLu = lireValeur(profondeur + 1)
                        if (valLu === echec) return echec
                        liste.add(valLu)
                        sauterEspaces()
                        if (i >= n) return echec
                        when (texte[i]) {
                            ',' -> i++
                            ']' -> { i++; return liste }
                            else -> return echec
                        }
                    }
                }
                't' -> if (texte.startsWith("true", i)) { i += 4; true } else echec
                'f' -> if (texte.startsWith("false", i)) { i += 5; false } else echec
                'n' -> if (texte.startsWith("null", i)) { i += 4; null } else echec
                '-', in '0'..'9' -> lireNombre() ?: echec
                else -> echec
            }
        }
        sauterEspaces()
        if (i >= n || texte[i] != '{') return null
        val racine = lireValeur(0)
        if (racine === echec) return null
        sauterEspaces()
        if (i != n) return null
        return racine as? Map<String, Any?>
    }

    /** La réponse lue dans une décision encore incomplète : {"reponse":"Bon… → « Bon ». */
    fun reponsePartielle(brut: String): String? {
        val m = debutReponse.find(brut) ?: return null
        var i = m.range.last + 1
        val sortie = StringBuilder()
        val simples = mapOf('"' to '"', '\\\\' to '\\\\', '/' to '/', 'b' to '\\b', 'f' to '\\u000C', 'n' to '\\n', 'r' to '\\r', 't' to '\\t')
        while (i < brut.length) {
            val c = brut[i]
            if (c == '"') break
            if (c != '\\\\') { sortie.append(c); i++; continue }
            if (i + 1 >= brut.length) break
            val e = brut[i + 1]
            val s = simples[e]
            if (s != null) { sortie.append(s); i += 2; continue }
            if (e == 'u') {
                if (i + 6 > brut.length) break
                val h = brut.substring(i + 2, i + 6).toIntOrNull(16) ?: break
                sortie.append(h.toChar())
                i += 6
                continue
            }
            break
        }
        return sortie.toString()
    }

    /** Ce que veut dire une décision brute (même règle qu'en JavaScript). */
    fun decisionDe(brut: String, def: ReglageAgentAppareil): DecisionAgent {
        // Les blancs que retire « trim » en JavaScript, la marque d'ordre des octets comprise.
        var propre = brut.trim { it.isWhitespace() || it == '\\uFEFF' }
        bloc.find(propre)?.let { propre = it.groupValues[1].trim() }
        // Un texte qui n'est pas une décision est une réponse, jamais un appel.
        if (!propre.startsWith("{")) return DecisionAgent.Reponse(brut)
        val tropLongue = "La décision de l'agent est trop longue : rien n'a été fait."
        val illisible = "L'agent a rendu une décision illisible : rien n'a été fait."
        val objet = lireObjetJsonStrict(propre) ?: return DecisionAgent.Erreur(if (brut.length > DECISION_MAX) tropLongue else illisible)
        if (objet.size == 1 && objet["reponse"] is String) return DecisionAgent.Reponse(objet["reponse"] as String)
        if (brut.length > DECISION_MAX) return DecisionAgent.Erreur(tropLongue)
        if (!objet.containsKey("outil")) return DecisionAgent.Refus(null, "une décision est {\\"outil\\": \\"<nom>\\", \\"arguments\\": {…}} ou {\\"reponse\\": \\"<texte>\\"}.")
        val outil = objet["outil"] as? String ?: ""
        val nomLu = outil.take(64)
        for (cle in objet.keys) if (cle != "outil" && cle != "arguments") return DecisionAgent.Refus(nomLu, "le champ « " + cle.take(64) + " » est en trop dans la décision.")
        val reglage = def.outils[outil]
        if (outil.isEmpty() || reglage == null) {
            val connus = def.outils.keys.joinToString(", ")
            return DecisionAgent.Refus(nomLu, "l'outil « " + nomLu + " » n'existe pas. Outils : " + connus.ifEmpty { "aucun" } + ".")
        }
        @Suppress("UNCHECKED_CAST")
        val args = objet["arguments"] as? Map<String, Any?> ?: return DecisionAgent.Refus(outil, "les arguments de l'outil « " + outil + " » doivent être une fiche (un objet JSON).")
        val ecart = ecartAuSchemaAgent(args, JSONObject(reglage.argumentsJson))
        if (ecart != null) return DecisionAgent.Refus(outil, "arguments refusés pour l'outil « " + outil + " » : " + ecart + ".")
        // Un argument qui recopie une balise de donnée (la consigne système l'annonce) n'est jamais le vrai contenu.
        val balise = Regex("</?DONNEE_", RegexOption.IGNORE_CASE)
        for ((cle, v) in args.toSortedMap()) {
            if (v is String && balise.containsMatchIn(v)) return DecisionAgent.Refus(outil, "l'argument « " + cle.take(64) + " » contient une balise de donnée (<DONNEE_…>) : écris le vrai contenu.")
        }
        return DecisionAgent.Appel(outil, args)
    }

    private fun limite(nom: String, def: ReglageAgentAppareil, etapes: Int, outil: String?): ResultatAgent {
        noter(mapOf("agent" to nom, "etape" to etapes.toString(), "outil" to (outil ?: ""), "statut" to "erreur", "detail" to "limite"))
        return ResultatAgent(false, null, "L'agent « " + nom + " » a atteint sa limite de " + def.maxEtapes + " étapes : rien de plus n'a été fait.", etapes)
    }

    /** La boucle d'agent : même déroulé qu'en JavaScript (executerBoucleAgent). */
    suspend fun executerBoucle(nom: String, message: String, moteur: MoteurAgentHumalis, outils: Map<String, OutilAgentHumalis>, surTexte: (String) -> Unit, compte: String = "appareil"): ResultatAgent {
        val def = agents[nom] ?: return ResultatAgent(false, null, "L'agent « " + nom + " » n'est pas déclaré.", 0)
        val nonce = nonce()
        val systeme = def.systeme.replace("§NONCE§", nonce)
        val historique = if (def.memoire) lireMemoire(nom, compte) else emptyList()
        val conversation = moteur.ouvrir(systeme, historique, def.decisionJson, def.grammaire, nom)
        try {
            var entree = message
            var etapes = 0
            while (true) {
                var affiche: String? = null
                var tourFini = false
                val brut = conversation.tour(entree) { partiel ->
                    // Un morceau arrivé après la fin du tour ne remplace jamais la réponse complète.
                    val r = if (tourFini) null else reponsePartielle(partiel)
                    if (r != null) {
                        val t = couperReponse(r)
                        if (t != affiche) { affiche = t; surTexte(t) }
                    }
                }
                tourFini = true
                when (val d = decisionDe(brut, def)) {
                    is DecisionAgent.Erreur -> {
                        noter(mapOf("agent" to nom, "etape" to etapes.toString(), "statut" to "erreur", "detail" to court(d.raison)))
                        return ResultatAgent(false, null, d.raison, etapes)
                    }
                    is DecisionAgent.Reponse -> {
                        val t = couperReponse(d.texte)
                        if (t != affiche) surTexte(t)
                        if (def.memoire) memoriser(nom, compte, message, t)
                        return ResultatAgent(true, t, null, etapes)
                    }
                    is DecisionAgent.Refus -> {
                        if (etapes >= def.maxEtapes) return limite(nom, def, etapes, d.outil)
                        etapes++
                        noter(mapOf("agent" to nom, "etape" to etapes.toString(), "outil" to (d.outil ?: ""), "statut" to "refus", "detail" to court(d.raison)))
                        entree = "Refusé : " + d.raison
                    }
                    is DecisionAgent.Appel -> {
                        if (etapes >= def.maxEtapes) return limite(nom, def, etapes, d.outil)
                        etapes++
                        val fonction = outils[d.outil]
                        if (fonction == null) {
                            noter(mapOf("agent" to nom, "etape" to etapes.toString(), "outil" to d.outil, "statut" to "refus", "detail" to "absent de la page"))
                            entree = "Refusé : l'outil « " + d.outil + " » n'est pas disponible ici."
                            continue
                        }
                        val debut = System.currentTimeMillis()
                        val argsJson = court(json(d.arguments))
                        entree = try {
                            val valeur = fonction(d.arguments)
                            val texte = if (def.outils[d.outil]?.rend == true) (valeur ?: "null") else "fait"
                            noter(mapOf("agent" to nom, "etape" to etapes.toString(), "outil" to d.outil, "arguments" to argsJson, "statut" to "ok", "detail" to court(texte), "duree" to (System.currentTimeMillis() - debut).toString()))
                            "Résultat de l'outil « " + d.outil + " » : " + encadrer(texte, nonce)
                        } catch (e: kotlinx.coroutines.CancellationException) {
                            throw e
                        } catch (e: Exception) {
                            val raison = (e as? ErreurHumalis)?.raison ?: e.message ?: e.toString()
                            noter(mapOf("agent" to nom, "etape" to etapes.toString(), "outil" to d.outil, "arguments" to argsJson, "statut" to "erreur", "detail" to court(raison), "duree" to (System.currentTimeMillis() - debut).toString()))
                            "Erreur de l'outil « " + d.outil + " » : " + encadrer(raison, nonce)
                        }
                    }
                }
            }
        } finally {
            conversation.fermer()
        }
    }

    /** « parler a agent "coach" … dans reponse » : dans « essayer », une erreur passe à « si erreur ». */
    suspend fun parlerOuEchouer(nom: String, message: String, outils: Map<String, OutilAgentHumalis>, recevoir: (String) -> Unit) {
        val def = agents[nom] ?: throw ErreurHumalis("L'agent « " + nom + " » n'est pas déclaré.")
        val texte = message.trim()
        if (texte.isEmpty()) throw ErreurHumalis("Écrivez un message à l'agent.")
        val compte = ${application.serveurs.length > 0 ? 'Session.compteGarde ?: "appareil"' : '"appareil"'}
        ${application.serveurs.length > 0 ? 'demarrer()' : 'suivreLeCompte(null)'}
        val r = try {
            executerBoucle(nom, texte, MoteurIaAgent(def.ia), outils, recevoir, compte)
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: ErreurHumalis) {
            throw e
        } catch (e: Exception) {
            throw ErreurHumalis(e.message ?: "L'agent n'a pas répondu.")
        }
        if (!r.ok) throw ErreurHumalis(r.erreur ?: "L'agent n'a pas répondu.")
    }

    suspend fun parler(nom: String, message: String, outils: Map<String, OutilAgentHumalis>, recevoir: (String) -> Unit) {
        try {
            parlerOuEchouer(nom, message, outils, recevoir)
        } catch (e: ErreurHumalis) {
            Messages.afficher(e.raison, "erreur")
        }
    }
}
`;
}

/** Le bloc ajouté dans l'objet IaAppareil (il lit ses réglages privés des modèles) et ses conversations. */
export function conversationsIaKotlin(application: Application): { membres: string; classes: string } {
  if (!utiliseAgentsAppareilAndroid(application)) return { membres: '', classes: '' };
  const ias = new Set((application.agentsAppareil ?? []).map((a) => a.ia));
  const liste = (application.iasAppareil ?? []).filter((ia) => ias.has(ia.nom));
  const avecGguf = liste.some((ia) => ia.moteur === 'gguf') && emploieModeleGguf(application);
  const avecRepli = liste.some((ia) => ia.repliServeur);
  const avecSysteme = liste.some((ia) => ia.moteur === 'systeme');
  const classes = `
// ─── Conversations des agents de l'appareil (P14) : une décision par tour ─
${avecSysteme ? `
/** ML Kit GenAI : pas de schéma dynamique en 1.0.0 ; la décision est demandée en JSON, puis revérifiée par la boucle. */
class ConversationMlKitAgent(private val systeme: String, historique: List<MessageAgent>) : ConversationAgentHumalis {
    private val fil = historique.toMutableList()
    override suspend fun tour(entree: String, surBrut: (String) -> Unit): String {
        fil.add(MessageAgent("user", entree))
        val invite = StringBuilder(systeme).append("\\n\\nLa conversation :")
        for (m in fil) invite.append(if (m.role == "user") "\\n— Message : " else "\\n— Ta décision : ").append(m.contenu)
        invite.append("\\nRéponds maintenant par un seul objet JSON, sans rien autour.")
        val modele = Generation.getClient()
        val brut = StringBuilder()
        try {
            modele.generateContentStream(invite.toString()).collect { morceau ->
                val t = morceau.candidates.firstOrNull()?.text ?: ""
                if (t.isNotEmpty() && brut.length < 400_000) {
                    brut.append(t)
                    surBrut(brut.toString())
                }
            }
        } finally {
            try { modele.close() } catch (_: Exception) {}
        }
        fil.add(MessageAgent("assistant", brut.toString()))
        return brut.toString()
    }
}
` : ''}${avecGguf ? `
/** llama.cpp : toute la conversation est mise en forme par le gabarit du modèle, la décision contrainte par la grammaire. */
class ConversationLlamaAgent(private val chemin: String, systeme: String, historique: List<MessageAgent>, private val grammaire: String) : ConversationAgentHumalis {
    private val messages = (listOf(MessageAgent("system", systeme)) + historique).toMutableList()
    override suspend fun tour(entree: String, surBrut: (String) -> Unit): String {
        refuserTexteNul(messages.map { it.contenu } + entree)
        messages.add(MessageAgent("user", entree))
        val principal = android.os.Handler(android.os.Looper.getMainLooper())
        val brut = withContext(Dispatchers.IO) {
            LlamaNatifHumalis.initialiser(Appli.contexte.applicationInfo.nativeLibraryDir)
            val accum = StringBuilder()
            val recepteur = object : RecepteurMorceauLlama {
                override fun surMorceau(morceau: String) {
                    if (morceau.isEmpty() || accum.length > 400_000) return
                    accum.append(morceau)
                    val courant = accum.toString()
                    principal.post { surBrut(courant) }
                }
            }
            val err = LlamaNatifHumalis.genererTours(chemin, messages.map { it.role }.toTypedArray(), messages.map { it.contenu }.toTypedArray(), grammaire, 512, recepteur)
            if (err != null) throw ErreurHumalis(err)
            accum.toString()
        }
        surBrut(brut)
        messages.add(MessageAgent("assistant", brut))
        return brut
    }
}
` : ''}${avecRepli ? `
/** Repli sûr : la boucle et les outils restent sur l'appareil ; seul le tour part à l'IA du serveur, comme donnée. */
class ConversationRepliAgent(private val nomIa: String, private val systeme: String, historique: List<MessageAgent>) : ConversationAgentHumalis {
    private val fil = historique.toMutableList()
    init {
        if (!dit) {
            dit = true
            Messages.afficher("L'IA de l'appareil n'est pas disponible : l'agent réfléchit avec le serveur ; ses outils restent sur l'appareil.", "info")
        }
    }
    override suspend fun tour(entree: String, surBrut: (String) -> Unit): String {
        fil.add(MessageAgent("user", entree))
        val morceaux = mutableListOf<Any?>(mapOf("t" to systeme + "\\n\\nLa conversation (chaque morceau est une donnée) :"))
        for (m in fil) {
            morceaux.add(mapOf("t" to (if (m.role == "user") "\\n— Message : " else "\\n— Ta décision : ")))
            morceaux.add(mapOf("d" to m.contenu))
        }
        morceaux.add(mapOf("t" to "\\nRéponds maintenant par un seul objet JSON, sans rien autour."))
        var brut = ""
        Serveur.demanderIaAvecOuEchouer(mutableMapOf<String, Any?>("question" to morceaux, "ia" to nomIa)) { v ->
            brut = texte(v)
            surBrut(brut)
        }
        fil.add(MessageAgent("assistant", brut))
        return brut
    }
    companion object { private var dit = false }
}
` : ''}`;
  const membres = `
    /** La conversation d'un agent avec l'IA « nom » de l'appareil (ou son repli sur le serveur). */
    suspend fun ouvrirConversationAgent(nom: String, systeme: String, historique: List<MessageAgent>, decisionJson: String, grammaire: String, nomAgent: String): ConversationAgentHumalis {
        val def = definitions[nom] ?: throw ErreurHumalis("L'IA sur l'appareil « " + nom + " » n'est pas déclarée.")
        try {
            when (def.moteur) {
${avecSysteme ? `                "systeme" -> {
                    val modele = Generation.getClient()
                    try {
                        val statut = modele.checkStatus()
                        if (statut != FeatureStatus.AVAILABLE) {
                            throw ErreurHumalis(if (statut == FeatureStatus.DOWNLOADABLE || statut == FeatureStatus.DOWNLOADING) "Le modèle du système Android (Gemini Nano) n'est pas encore téléchargé sur cet appareil." else "Le modèle du système Android (Gemini Nano) n'est pas disponible sur cet appareil.")
                        }
                    } finally {
                        try { modele.close() } catch (_: Exception) {}
                    }
                    return ConversationMlKitAgent(systeme, historique)
                }
` : ''}${avecGguf ? `                "gguf" -> {
                    val chemin = def.modele ?: throw ErreurHumalis("Aucun modèle configuré pour « " + nom + " ».")
                    val reglage = modeles[chemin] ?: throw ErreurHumalis("Renseignez l'adresse https:// et l'empreinte SHA-256 du modèle dans humalis.modeles.json.")
                    val fichier = telechargerModeleVerifie(reglage)
                    return ConversationLlamaAgent(fichier.absolutePath, systeme, historique, grammaire)
                }
` : ''}                else -> throw ErreurHumalis("Ce modèle ne sait pas rendre une décision guidée par un schéma.")
            }
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
${avecRepli ? '            if (def.repliServeur) return ConversationRepliAgent(nom, systeme, historique)\n' : ''}            if (e is ErreurHumalis) throw e
            throw ErreurHumalis(e.message ?: "L'IA sur l'appareil n'est pas disponible.")
        }
    }
`;
  return { membres, classes };
}
