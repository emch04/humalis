/** Les erreurs d'une application Android : gardées sur l'appareil, puis envoyées. */
import { CHEMIN_RELAIS_ERREURS, LIMITES_RAPPORT, MASQUES, ecrireValeur, envoisCible, type CaptureClient, type EcritureCapture } from '../capture-erreurs.js';
import { chaineKotlin } from './noms.js';

/** Au-delà, la plus ancienne part : un service en panne pendant des jours ne remplit pas l'appareil. */
const FILE_ENVOIS_MAX = 20;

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
  const calculs = capture.calculs.map((c) => `        val ${c.code}: Any? = ${ecrireValeur(c.valeur, ECRITURE)}\n`).join('');
  const envois = envoisCible(capture, chaineKotlin, `Configuration.SERVEUR + ${chaineKotlin(CHEMIN_RELAIS_ERREURS)}`).map((r, rang) => {
    const corps = ecrireValeur(r.corps, ECRITURE);
    return `        if (rapport.optInt("faits") <= ${rang}) {
            val corps = ${r.auRelais ? `borner(${corps})` : corps}.toString()
            val connexion = URL(${r.adresse}).openConnection() as HttpURLConnection
            val reponse = try {
                connexion.requestMethod = "POST"
                connexion.connectTimeout = 3000
                connexion.readTimeout = 3000
                // La page d'accueil d'un wifi répond par un renvoi : ce n'est pas le service, le rapport attend.
                connexion.instanceFollowRedirects = false
                connexion.doOutput = true
                connexion.setRequestProperty("Content-Type", "application/json")
${r.entetes.map(([n, v]) => `                connexion.setRequestProperty(${chaineKotlin(n)}, ${chaineKotlin(v)})\n`).join('')}                connexion.outputStream.use { it.write(corps.toByteArray(Charsets.UTF_8)) }
                connexion.responseCode
            } catch (_: java.io.IOException) { return false } finally { connexion.disconnect() }
            if (reponse < 400 && reponse !in 200..299 || reponse == 408 || reponse == 429 || reponse >= 500) return false
            // Refusé pour de bon (une clé fausse, un corps trop long) : le renvoyer ne servirait à rien.
            if (reponse >= 400) android.util.Log.w("Humalis", "Un rapport d'erreur est refusé par le service de suivi : " + reponse)
            rapport.put("faits", ${rang + 1})
            remplacer(rapport)
        }`;
  }).join('\n');
  return `// Produit par Humalis : une erreur se garde d'abord sur l'appareil, part tout de suite si elle le peut, sinon à la prochaine ouverture.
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
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
${(calculs + envois).includes('UUID.') ? 'import java.util.UUID\n' : ''}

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
    /** Les rapports qui attendent de partir, le plus ancien d'abord ; ils survivent à l'application. */
    private lateinit var preferences: android.content.SharedPreferences
    private lateinit var application: Context
    private val envoi = Executors.newSingleThreadExecutor { Thread(it, "humalis-capture-erreurs").apply { isDaemon = true } }

    private fun lire(): List<JSONObject> = try {
        val liste = JSONArray(preferences.getString("attente", null) ?: "[]")
        (0 until liste.length()).mapNotNull { liste.optJSONObject(it) }
    } catch (_: Exception) { emptyList() }

    private fun ecrire(rapports: List<JSONObject>) { preferences.edit().putString("attente", JSONArray(rapports).toString()).commit() }
    private fun remplacer(rapport: JSONObject) = synchronized(this) { ecrire(lire().map { if (it.optString("numero") == rapport.optString("numero")) rapport else it }) }
    private fun retirer(rapport: JSONObject) = synchronized(this) { ecrire(lire().filter { it.optString("numero") != rapport.optString("numero") }) }

    /** La même erreur, trois fois par minute au plus : une minuterie qui échoue ne remplit pas la file. */
    private fun tropSouvent(rapport: JSONObject): Boolean {
        val cle = rapport.optString("message") + "|" + rapport.optString("pile").lineSequence().firstOrNull()
        val maintenant = System.currentTimeMillis()
        val debut = preferences.getLong("minute", 0)
        val compte = if (preferences.getString("cle", null) == cle && maintenant - debut in 0..59_999) preferences.getInt("compte", 0) else 0
        if (compte >= 3) return true
        preferences.edit().putString("cle", cle).putLong("minute", if (compte == 0) maintenant else debut).putInt("compte", compte + 1).commit()
        return false
    }

    /** Le rapport sur l'appareil d'abord : ce qui suit peut ne jamais arriver. */
    private fun garder(exception: Throwable) {
        try {
            val rapport = JSONObject().apply {
                put("numero", java.util.UUID.randomUUID().toString())
                put("date", instant())
                put("message", nettoyer(exception.message))
                put("type", nettoyer(exception.javaClass.simpleName.ifEmpty { exception.javaClass.name }, ${LIMITES_RAPPORT.type}))
                put("pile", nettoyer(HumalisLignes.pile(exception)))
                put("appels", appelsDe(exception))
                put("ligne", HumalisLignes.ligne(exception))
                put("page", nettoyer(page))
                put("version", try { application.packageManager.getPackageInfo(application.packageName, 0).versionName ?: "" } catch (_: Exception) { "" })
                put("plateforme", "android")
            }
            synchronized(this) { if (!tropSouvent(rapport)) ecrire((lire() + rapport).takeLast(${FILE_ENVOIS_MAX})) }
        } catch (_: Throwable) { /* La capture ne doit rien ajouter à l'erreur. */ }
    }

    /** Vrai : le rapport est parti, ou refusé pour de bon. Faux : il attend la prochaine fois. */
    private fun envoyer(rapport: JSONObject): Boolean {
${calculs}${envois}
        return true
    }

    /** Un rapport ne quitte l'appareil qu'une fois reçu ; sans réseau, les suivants attendent avec lui. */
    private fun toutEnvoyer() {
        try {
            while (true) {
                val rapport = synchronized(this) { lire().firstOrNull() } ?: return
                if (!envoyer(rapport)) return
                retirer(rapport)
            }
        } catch (_: Throwable) { /* La capture ne doit pas faire tomber l'application. */ }
    }

    fun installer(contexte: Context) {
        synchronized(this) {
            if (installe) return
            installe = true
            application = contexte.applicationContext ?: contexte
            preferences = application.getSharedPreferences(fichier, Context.MODE_PRIVATE)
            // La version d'avant ne gardait qu'un rapport, sous un autre nom.
            preferences.getString("en_attente", null)?.let { lu ->
                if (lu.length <= 262_144) try {
                    val ancien = JSONObject(lu).put("numero", java.util.UUID.randomUUID().toString()).put("plateforme", "android")
                    for (champ in listOf("message", "pile", "ligne", "page", "version")) ancien.put(champ, nettoyer(ancien.optString(champ)))
                    ancien.put("type", nettoyer(ancien.optString("type").ifEmpty { "Erreur" }, ${LIMITES_RAPPORT.type}))
                    if (ancien.optString("date").isEmpty()) ancien.put("date", instant())
                    ecrire(lire() + ancien)
                } catch (_: Exception) { }
                preferences.edit().remove("en_attente").commit()
            }
        }
        // Une action qui échoue sans fermer l'application : signalée aussi.
        ErreursRattrapees.signaler = { garder(it); envoi.execute { toutEnvoyer() } }
        val ancien = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { fil, exception ->
            garder(exception)
            // Deux secondes pour partir : une application qui se ferme dès l'ouverture n'aurait jamais d'autre occasion.
            try { envoi.submit { toutEnvoyer() }.get(2, TimeUnit.SECONDS) } catch (_: Throwable) { }
            ancien?.uncaughtException(fil, exception)
        }
        envoi.execute { toutEnvoyer() }
        // De retour devant la personne : ce qui attendait le réseau repart.
        (application as? android.app.Application)?.registerActivityLifecycleCallbacks(object : android.app.Application.ActivityLifecycleCallbacks {
            override fun onActivityStarted(activite: android.app.Activity) { envoi.execute { toutEnvoyer() } }
            override fun onActivityCreated(activite: android.app.Activity, etat: android.os.Bundle?) {}
            override fun onActivityResumed(activite: android.app.Activity) {}
            override fun onActivityPaused(activite: android.app.Activity) {}
            override fun onActivityStopped(activite: android.app.Activity) {}
            override fun onActivitySaveInstanceState(activite: android.app.Activity, etat: android.os.Bundle) {}
            override fun onActivityDestroyed(activite: android.app.Activity) {}
        })
    }
}
`;
}
