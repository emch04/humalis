/**
 * « @container scroll-state(scrolled: block-end) » : la page vient de descendre, ou de remonter. Un navigateur change d'avis au moindre
 * pixel ; un doigt tremble : ici, huit points de trajet dans l'autre sens. Dans les vingt-quatre premiers points, la page est en haut,
 * comme après une remontée. Le rebond des bords ne compte pas. La même règle en Swift et en Kotlin.
 */
export const SENS_DU_DEFILEMENT_SWIFT = String.raw`/** Le dernier sens du défilement d'une page : 0 rien encore, 1 elle descend, 2 elle remonte ou elle est en haut. */
struct SensDuDefilementHumalis: Equatable {
    private(set) var sens = 0
    private var repere: CGFloat = 0
    /** « y » : ce qui a défilé, rebond compris ; « fin » : le plus loin possible. */
    mutating func lire(_ y: CGFloat, fin: CGFloat) {
        guard fin > 0 else { sens = 0; repere = 0; return }
        let ici = min(max(0, y), fin)
        if ici <= 24 { if sens == 1 { sens = 2 }; repere = ici; return }
        if sens == 1 {
            repere = max(repere, ici)
            if repere - ici >= 8 { sens = 2; repere = ici }
        } else {
            repere = min(repere, ici)
            if ici - repere >= 8 { sens = 1; repere = ici }
        }
    }
}
`;

export const sensDuDefilementKt = (passages = false) => String.raw`
/** Le dernier sens du défilement d'une page : 0 rien encore, 1 elle descend, 2 elle remonte ou elle est en haut. */
class SensDuDefilement {
    var sens = 0
        private set
    private var repere = 0.0
    /** « y » : ce qui a défilé, en points ; « fin » : le plus loin possible. */
    fun lire(y: Double, fin: Double): Int {
        if (fin <= 0) { sens = 0; repere = 0.0; return sens }
        val ici = min(max(0.0, y), fin)
        if (ici <= 24) { if (sens == 1) sens = 2; repere = ici; return sens }
        if (sens == 1) {
            repere = max(repere, ici)
            if (repere - ici >= 8) { sens = 2; repere = ici }
        } else {
            repere = min(repere, ici)
            if (ici - repere >= 8) { sens = 1; repere = ici }
        }
        return sens
    }
}

/** Entre deux styles : chaque nombre à cette part du chemin ; ce qui n'a pas de milieu (un mot, une taille absente) prend l'arrivée. */
internal fun entreStyles(de: org.json.JSONObject, vers: org.json.JSONObject, ${passages ? 'progression: Double, chemin: ((String) -> Double)? = null' : 'part: Double'}): org.json.JSONObject {
    // Une longueur : des points « p » et une part « c », deux nombres. La couleur d'un fond s'écrit aussi « c », mais c'est une liste.
    ${passages ? 'var part = progression\n    ' : ''}fun longueur(o: org.json.JSONObject) = o.keys().asSequence().all { (it == "p" || it == "c") && o.opt(it) is Number }
    fun milieu(a: Any?, b: Any?): Any? = when {
        a is Number && b is Number -> a.toDouble() + (b.toDouble() - a.toDouble()) * part
        a is org.json.JSONArray && b is org.json.JSONArray && a.length() == b.length() -> org.json.JSONArray().also { l -> for (i in 0 until b.length()) l.put(milieu(a.opt(i), b.opt(i))) }
        // Une longueur et une part s'additionnent : une valeur absente y compte pour zéro.
        a is org.json.JSONObject && b is org.json.JSONObject && longueur(a) && longueur(b) -> org.json.JSONObject().also { o ->
            for (cle in listOf("p", "c")) if (a.has(cle) || b.has(cle)) o.put(cle, a.optDouble(cle, 0.0) + (b.optDouble(cle, 0.0) - a.optDouble(cle, 0.0)) * part)
        }
        // Une couche de fond ou une ombre, de la même forme des deux côtés : chacune de ses valeurs fait son chemin.
        a is org.json.JSONObject && b is org.json.JSONObject && a.keys().asSequence().toSet() == b.keys().asSequence().toSet() -> org.json.JSONObject().also { o -> for (cle in b.keys()) o.put(cle, milieu(a.opt(cle), b.opt(cle))) }
        else -> b
    }
    // Ce qu'un style n'écrit pas vaut ceci.
    val repos = mapOf(${passages ? '"fo" to org.json.JSONArray().put(org.json.JSONObject().put("c", org.json.JSONArray("[0,0,0,0]"))), ' : ''}"op" to 1.0, "ro2" to 0.0, "ec" to org.json.JSONArray("[1,1]"), "mt" to org.json.JSONArray("[1,0,0,1]"), "tx" to org.json.JSONObject("{\"p\":0}"), "ty" to org.json.JSONObject("{\"p\":0}"), "pa" to org.json.JSONArray("[0,0,0,0]"), "ar" to org.json.JSONArray("[0,0,0,0]"))
    val sortie = org.json.JSONObject(vers.toString())
    for (cle in (de.keys().asSequence() + vers.keys().asSequence()).toSet()) {
        ${passages ? 'part = chemin?.invoke(cle) ?: progression\n        if (chemin != null && part == 1.0) continue\n        ' : ''}if (!vers.has(cle) && cle !in repos) continue
        milieu(de.opt(cle) ?: repos[cle] ?: continue, vers.opt(cle) ?: repos[cle])?.let { sortie.put(cle, it) }
    }
    return sortie
}
`;
export const SENS_DU_DEFILEMENT_KT = sensDuDefilementKt();
