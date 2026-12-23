/** Rapport différé après un arrêt fatal Android. */
import { CHEMIN_RELAIS_ERREURS, LIMITES_RAPPORT, MASQUES, ecrireValeur, envoisCible, type CaptureClient, type EcritureCapture } from '../capture-erreurs.js';
import { chaineKotlin } from './noms.js';

const ECRITURE: EcritureCapture = {
  erreur: (champ) => (champ === 'appels' ? '(rapport.optJSONArray("appels") ?: JSONArray())' : `rapport.optString(${chaineKotlin(champ)})`),
  // Un entier au-delà de 32 bits s'écrit avec « L » en Kotlin.
  fixe: (valeur) => (typeof valeur === 'string' ? chaineKotlin(valeur) : typeof valeur === 'number' && Number.isInteger(valeur) && Math.abs(valeur) > 2_147_483_647 && !String(valeur).includes('e') ? `${valeur}L` : String(valeur)),
  identifiant: 'UUID.randomUUID().toString()',
  maintenant: 'instant()',
  acces: (objet, champ) => `champ(${objet}, ${chaineKotlin(champ)})`,
  fiche: (champs) => (champs.length ? `fiche(${champs.map(([nom, valeur]) => `${chaineKotlin(nom)} to ${valeur}`).join(', ')})` : 'JSONObject()'),
  liste: (elements) => (elements.length ? `liste(${elements.join(', ')})` : 'JSONArray()'),
  transformer: (liste, element, corps) => `transformer(${liste}) { ${element} -> ${corps} }`,
  inverse: (liste) => `inverse(${liste})`,
};

/** Les fonctions de valeurs que ce code appelle, et seulement elles. */
function outils(code: string): string {
  return [
    ['fiche(', '    private fun fiche(vararg champs: Pair<String, Any?>) = JSONObject().apply { for ((nom, valeur) in champs) put(nom, valeur ?: JSONObject.NULL) }'],
    ['liste(', '    private fun liste(vararg elements: Any?) = JSONArray().apply { for (valeur in elements) put(valeur ?: JSONObject.NULL) }'],
    ['champ(', '    private fun champ(fiche: Any?, nom: String): Any? = (fiche as? JSONObject)?.opt(nom)'],
    ['transformer(', '    private fun transformer(liste: Any?, valeur: (Any?) -> Any?) = JSONArray().apply { val l = liste as? JSONArray ?: JSONArray(); for (i in 0 until l.length()) put(valeur(l.opt(i)) ?: JSONObject.NULL) }'],
    ['inverse(', '    private fun inverse(liste: Any?) = JSONArray().apply { val l = liste as? JSONArray ?: JSONArray(); for (i in l.length() - 1 downTo 0) put(l.opt(i)) }'],
    ['borner(', `    /** Le rapport au serveur tient dans ses 16 ko : les appels les plus anciens partent d'abord, puis la fin des textes. */
    private fun borner(rapport: JSONObject): JSONObject {
        val copie = JSONObject(rapport.toString())
        while (copie.toString().toByteArray(Charsets.UTF_8).size > ${LIMITES_RAPPORT.relais}) {
            val appels = copie.optJSONArray("appels")
            if (appels != null && appels.length() > 0) { appels.remove(appels.length() - 1); continue }
            val long = if (copie.optString("pile").length >= copie.optString("message").length) "pile" else "message"
            val texte = copie.optString(long)
            if (texte.length < 100) break
            copie.put(long, texte.take(texte.length / 2))
        }
        return copie
    }`],
  ].filter(([nom]) => new RegExp(`\\b${nom!.replace('(', '\\(')}`).test(code)).map(([, fonction]) => `${fonction}\n`).join('');
}

/** Un rapport qui porte un secret part vers le serveur Humalis (Configuration.SERVEUR), qui ajoute la clé. */
export function captureErreursKotlin(capture: CaptureClient): string {
  const calculs = capture.calculs.map((c) => `                val ${c.code}: Any? = ${ecrireValeur(c.valeur, ECRITURE)}\n`).join('');
  const envois = envoisCible(capture, chaineKotlin, `Configuration.SERVEUR + ${chaineKotlin(CHEMIN_RELAIS_ERREURS)}`).map((r) => {
    const corps = ecrireValeur(r.corps, ECRITURE);
    return `                try {
                    val corps = ${r.auRelais ? `borner(${corps})` : corps}.toString()
                    val connexion = URL(${r.adresse}).openConnection() as HttpURLConnection
                    connexion.requestMethod = "POST"
                    connexion.connectTimeout = 3000
                    connexion.readTimeout = 3000
                    connexion.doOutput = true
                    connexion.setRequestProperty("Content-Type", "application/json")
${r.entetes.map(([n, v]) => `                    connexion.setRequestProperty(${chaineKotlin(n)}, ${chaineKotlin(v)})\n`).join('')}                    connexion.outputStream.use { it.write(corps.toByteArray(Charsets.UTF_8)) }
                    val reponse = connexion.responseCode
                    connexion.disconnect()
                    if (reponse !in 200..299) return@thread
                } catch (_: Exception) { return@thread }`;
  }).join('\n');
  return `// Produit par Humalis : les erreurs fatales sont envoyées au lancement suivant.
package PAQUET

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
${(calculs + envois).includes('UUID.') ? 'import java.util.UUID\n' : ''}import kotlin.concurrent.thread

object CaptureErreurs {
    private const val fichier = "humalis_capture_erreurs"
    @Volatile private var installe = false
    /** La page affichée, tenue à jour par la navigation. */
    @Volatile var page: String = ""

    private fun couper(texte: String, max: Int): String {
        if (texte.length <= max) return texte
        val fin = if (max > 0 && Character.isHighSurrogate(texte[max - 1])) max - 1 else max
        return texte.substring(0, fin)
    }

    /** Masque les secrets, les paramètres d'adresse et le nom du dossier personnel. */
    private fun nettoyer(texte: String?, longueur: Int = ${LIMITES_RAPPORT.texte}): String = couper((texte ?: "").replace(Regex("[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f\\u202a-\\u202e\\u2066-\\u2069]"), ""), ${LIMITES_RAPPORT.texte})
${MASQUES.map(([motif, remplacement, casse]) => `        .replace(Regex(${chaineKotlin(motif)}${casse ? ', RegexOption.IGNORE_CASE' : ''}), ${chaineKotlin(remplacement)})\n`).join('')}        .let { couper(it, longueur) }

    /** « 2026-01-31T08:15:00.000Z ». */
    private fun instant(): String = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.format(Date())

    /** La pile en liste, le plus récent d'abord : celle de la cause quand c'est elle qui vient d'une ligne Humalis. */
    private fun appelsDe(exception: Throwable): JSONArray {
        val source = generateSequence(exception) { it.cause }.take(10).firstOrNull { e -> e.stackTrace.any { HumalisLignes.situer(it.fileName, it.lineNumber) != null } } ?: exception
        return JSONArray().apply {
            for (cadre in source.stackTrace.take(${LIMITES_RAPPORT.appels})) {
                val situe = HumalisLignes.situer(cadre.fileName, cadre.lineNumber)
                put(JSONObject().apply {
                    put("fichier", nettoyer(situe?.first ?: cadre.fileName ?: cadre.className, ${LIMITES_RAPPORT.fichier}))
                    put("fonction", nettoyer(cadre.className.substringAfterLast('.') + "." + cadre.methodName, ${LIMITES_RAPPORT.fonction}))
                    put("ligne", situe?.second ?: maxOf(0, cadre.lineNumber))
                    put("du_projet", situe != null)
                })
            }
        }
    }

${outils(calculs + envois)}
    fun installer(contexte: Context) {
        synchronized(this) {
            if (installe) return
            installe = true
        }
        val preferences = contexte.getSharedPreferences(fichier, Context.MODE_PRIVATE)
        fun garder(exception: Throwable) {
            try {
                val rapport = JSONObject().apply {
                    put("date", instant())
                    put("message", nettoyer(exception.message))
                    put("type", nettoyer(exception.javaClass.simpleName.ifEmpty { exception.javaClass.name }, ${LIMITES_RAPPORT.type}))
                    put("pile", nettoyer(HumalisLignes.pile(exception)))
                    put("appels", appelsDe(exception))
                    put("ligne", HumalisLignes.ligne(exception))
                    put("page", nettoyer(page))
                    put("version", try { contexte.packageManager.getPackageInfo(contexte.packageName, 0).versionName ?: "" } catch (_: Exception) { "" })
                }
                preferences.edit().putString("en_attente", rapport.toString()).commit()
            } catch (_: Exception) { }
        }
        // Une action qui échoue sans fermer l'application : signalée aussi.
        ErreursRattrapees.signaler = { garder(it) }
        val ancien = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { fil, exception ->
            garder(exception)
            ancien?.uncaughtException(fil, exception)
        }
        thread(name = "humalis-capture-erreurs") {
            val brut = synchronized(this) {
                val lu = preferences.getString("en_attente", null)
                if (lu != null) preferences.edit().remove("en_attente").apply()
                lu
            } ?: return@thread
            if (brut.length > 262_144) return@thread
            try {
                val rapport = JSONObject(brut)
                for (champ in listOf("message", "pile", "ligne", "page", "version")) {
                    if (rapport.has(champ)) rapport.put(champ, nettoyer(rapport.optString(champ)))
                }
                if (rapport.has("type")) rapport.put("type", nettoyer(rapport.optString("type"), ${LIMITES_RAPPORT.type}))
                // Un rapport gardé par une version d'avant n'a ni type ni date.
                if (rapport.optString("type").isEmpty()) rapport.put("type", "Erreur")
                if (rapport.optString("date").isEmpty()) rapport.put("date", instant())
                rapport.put("plateforme", "android")
                val cle = rapport.optString("message") + "|" + rapport.optString("pile").lineSequence().firstOrNull()
                val maintenant = System.currentTimeMillis()
                val precedent = preferences.getString("cle", null)
                val debut = preferences.getLong("minute", 0)
                val compte = if (precedent == cle && maintenant - debut < 60_000) preferences.getInt("compte", 0) else 0
                if (compte >= 3) return@thread
${calculs}${envois}
                preferences.edit().putString("cle", cle).putLong("minute", if (compte == 0) maintenant else debut).putInt("compte", compte + 1).apply()
            } catch (_: Exception) { /* La capture ne doit pas faire tomber l'application. */ }
        }
    }
}
`;
}
