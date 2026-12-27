/**
 * Lire la réponse d'une API existante. Quand une variable l'attend, une réponse qui n'est pas du JSON (une page HTML, un
 * son, une image) ou sans l'enveloppe annoncée est une erreur qu'on dit : avant, la variable gardait sa valeur, et une
 * liste restait vide sans raison visible. Sans variable, la réponse n'est pas lue.
 */
export const PAS_DU_JSON = "La réponse n'a pas pu être lue : elle n'est pas en JSON.";
export const ENVELOPPE_ABSENTE = "La réponse n'a pas pu être lue : il y manque";

export const REPONSES_JS = String.raw`
class ReponseIllisible extends Error {}
/** Une réponse réussie qui n'est pas du JSON : seule une variable qui l'attend en fait une erreur. */
const ILLISIBLE = Symbol('illisible');
/** Ce que l'enveloppe d'une source contient ; « attendue » : une variable reçoit la réponse. */
function lireReponse(brut, enveloppe, attendue) {
  if (brut === ILLISIBLE) {
    if (attendue) throw new ReponseIllisible("${PAS_DU_JSON}");
    return undefined;
  }
  const valeur = suivre(brut, enveloppe);
  if (valeur === undefined && attendue) throw new ReponseIllisible("${ENVELOPPE_ABSENTE}" + ' « ' + enveloppe + ' ».');
  return valeur;
}
`.trim();

export const REPONSES_SWIFT = String.raw`
/** La réponse d'une API, sans son enveloppe. Ce qui n'est pas du JSON, ou une enveloppe absente, se dit. */
func lireReponse(_ donnees: Data, enveloppe: String?) throws -> ValeurHumalis {
    guard var valeur = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees) else { throw ErreurHumalis.refus("${PAS_DU_JSON}") }
    for cle in (enveloppe ?? "").split(separator: ".") {
        guard case .fiche(let champs) = valeur, let dedans = champs[String(cle)] else { throw ErreurHumalis.refus("${ENVELOPPE_ABSENTE}" + " « \(enveloppe ?? "") ».") }
        valeur = dedans
    }
    return valeur
}
`.trim();

export const REPONSES_KT = String.raw`
/** La réponse d'une API, sans son enveloppe. Ce qui n'est pas du JSON, ou une enveloppe absente, se dit. */
fun lireReponse(corps: String, enveloppe: String?): Any? {
    var valeur: Any? = try {
        if (jsonTropProfond(corps)) throw org.json.JSONException("trop profond")
        val lecteur = org.json.JSONTokener(corps)
        val lue = lecteur.nextValue()
        // Le lecteur du système accepte un texte sans guillemets : une page HTML passerait pour une valeur.
        if (lecteur.nextClean().code != 0 || (lue is String && !corps.trimStart().startsWith("\""))) throw org.json.JSONException(corps.take(20))
        depuisJson(lue)
    } catch (e: org.json.JSONException) {
        throw ErreurHumalis("${PAS_DU_JSON}")
    }
    for (cle in (enveloppe ?: "").split('.').filter { it.isNotEmpty() }) {
        val champs = valeur as? Map<*, *>
        if (champs == null || !champs.containsKey(cle)) throw ErreurHumalis("${ENVELOPPE_ABSENTE}" + " « " + enveloppe + " ».")
        valeur = champs[cle]
    }
    return valeur
}
`.trim();

export const REPONSES_CS = String.raw`
/// <summary>La réponse d'une API, sans son enveloppe. Ce qui n'est pas du JSON, ou une enveloppe absente, se dit.</summary>
public static class ReponseHumalis
{
    public static object? Lire(string corps, string? enveloppe)
    {
        try { using var _ = System.Text.Json.JsonDocument.Parse(corps); }
        catch (System.Text.Json.JsonException) { throw new ErreurHumalis("${PAS_DU_JSON}"); }
        var valeur = V.LireJson(corps);
        foreach (var cle in (enveloppe ?? "").Split('.', StringSplitOptions.RemoveEmptyEntries))
        {
            if (valeur is not Fiche champs || !champs.ContainsKey(cle)) throw new ErreurHumalis("${ENVELOPPE_ABSENTE}" + " « " + enveloppe + " ».");
            valeur = champs[cle];
        }
        return valeur;
    }
}
`.trim();
