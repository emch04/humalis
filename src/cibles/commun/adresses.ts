/**
 * Les adresses qui contiennent des valeurs (« organisations/{organisation}/problemes »), dans le code produit.
 *
 * Chaque valeur est UN morceau d'adresse : encodée, elle n'ajoute jamais de « / », de « ? » ni de « # ». Une valeur
 * absente ou vide, un « . » ou un « .. » (même entre deux barres), un caractère de contrôle, une liste ou une fiche
 * changeraient la route visée : rien n'est envoyé, et la raison s'affiche comme un refus.
 *
 * La fonction rend alors un texte qui commence par le caractère nul, impossible dans une adresse, suivi de la raison.
 * L'endroit unique où chaque cible prépare une requête le reconnaît et s'arrête là : l'erreur suit le même chemin que
 * toutes les autres (« essayer », « erreur de problemes », le message affiché).
 */
import type { MorceauAdresseRI, Valeur } from '../../ri/types.js';

/** Les textes autour des valeurs (toujours un de plus que les valeurs), puis les valeurs. */
export function decouperAdresse(morceaux: MorceauAdresseRI[]): { textes: string[]; valeurs: Valeur[] } {
  const textes = [''];
  const valeurs: Valeur[] = [];
  for (const m of morceaux) {
    if ('texte' in m) textes[textes.length - 1] += m.texte;
    else {
      valeurs.push(m.valeur);
      textes.push('');
    }
  }
  return { textes, valeurs };
}

/**
 * « organisations/*\/alertes/* » en motif : chaque étoile est un morceau encodé comme « adresseAvec » l'écrit, donc sans « / », « ? », « # »
 * ni caractère invisible. Le même motif se lit en JavaScript, en Swift, en Kotlin et en C#.
 */
export const motifDAdresse = (adresse: string): string => adresse.split('*').map((t) => t.replace(/[\\.*+?^${}()|[\]]/g, '\\$&')).join("(?:[A-Za-z0-9_.!~*'()-]|%[0-9A-F]{2})+");
/** Un morceau qui remonterait d'un dossier (« .. », même encodé), ou un caractère de contrôle : « adresseAvec » n'en écrit jamais dans un chemin. */
export const MORCEAU_INTERDIT = '%2E|%[01][0-9A-F]|%7F|(?:^|/|%2F|%5C)(?:%20|%C2%A0)*[.][.]?(?:%20|%C2%A0)*(?:$|/|%2F|%5C)';

/** « adresseAvec(['organisations/', '/problemes'], organisation.v) » en JavaScript ; une adresse sans valeur reste un texte. */
export function adresseJs(action: { adresse: string; morceaux?: MorceauAdresseRI[] }, x: (valeur: Valeur) => string, chaine: (texte: string) => string): string {
  if (!action.morceaux) return chaine(action.adresse);
  const { textes, valeurs } = decouperAdresse(action.morceaux);
  return `adresseAvec([${textes.map(chaine).join(', ')}], ${valeurs.map(x).join(', ')})`;
}

/** Web, bureau, site statique et programme. `export` est retiré là où le code n'est pas un module. */
export const ADRESSES_JS = String.raw`
const REFUS_ADRESSE = '\0';
class AdresseRefusee extends Error { code = 400; }
/** Pourquoi cette valeur ne peut pas être un morceau d'adresse ; rien si elle convient. */
function fauteDeMorceau(valeur, dansLeChemin) {
  if (valeur === null || valeur === undefined || (typeof valeur === 'string' && valeur.trim() === '')) return "Rien n'a été envoyé : il manque une valeur dans l'adresse";
  const texte = String(valeur);
  if (typeof valeur === 'object' || typeof valeur === 'function' || (typeof valeur === 'number' && !Number.isFinite(valeur))) return "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse";
  if (/[\0-\x1f\x7f]/.test(texte)) return "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse";
  try { encodeURIComponent(texte); } catch { return "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse"; }
  return dansLeChemin && texte.split(/[\\/]/).some((partie) => /^\s*\.\.?\s*$/.test(partie)) ? "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse" : '';
}
/** Une adresse et ses valeurs : chacune est encodée comme un seul morceau, sans « / », « ? » ni « # ». Si l'une manque, rien ne partira. */
export function adresseAvec(textes, ...valeurs) {
  let adresse = textes[0];
  for (const [i, valeur] of valeurs.entries()) {
    const faute = fauteDeMorceau(valeur, !adresse.includes('?'));
    if (faute) return REFUS_ADRESSE + faute + ' (' + textes.join('…') + ').';
    adresse += encodeURIComponent(valeur) + textes[i + 1];
  }
  return adresse;
}
/** « /api/notes » et l'identifiant d'une fiche : à la fin, ou à la place de « :id ». */
function avecId(adresse, id) {
  if (adresse.startsWith(REFUS_ADRESSE)) return adresse;
  const parties = adresse.split('/'), place = parties.indexOf(':id');
  if (place < 0) return adresseAvec([adresse + '/', ''], id);
  return adresseAvec([parties.slice(0, place).map((partie) => partie + '/').join(''), parties.slice(place + 1).map((partie) => '/' + partie).join('')], id);
}
/** L'adresse si elle peut partir ; sinon la raison, levée avant tout envoi. */
function adresseSure(adresse) {
  if (adresse.startsWith(REFUS_ADRESSE)) throw new AdresseRefusee(adresse.slice(1));
  return adresse;
}
`;

/** Apple : les mêmes règles. */
export const ADRESSES_SWIFT = String.raw`
/** Ce qui commence une adresse refusée : le caractère nul, impossible dans une adresse ; la raison suit. */
private let refusAdresse = "\u{0}"

/** Une valeur dans une adresse, écrite pour une machine (1000, jamais « 1 000 ») ; vide si elle manque, refusée si c'est une liste ou une fiche. */
func morceauDe(_ valeur: Any?) -> String {
    switch valeur {
    case nil: return ""
    case let lue as ValeurHumalis:
        switch lue {
        case .rien: return ""
        case .texte(let texte): return texte
        case .nombre(let nombre): return morceauDe(nombre)
        case .booleen(let vrai): return morceauDe(vrai)
        default: return refusAdresse
        }
    case let texte as String: return texte
    case let vrai as Bool: return vrai ? "true" : "false"
    case let entier as Int: return String(entier)
    case let nombre as Double: return nombre.isFinite ? texteNombreJsHumalis(nombre) : refusAdresse
    default: return refusAdresse
    }
}

/** Pourquoi cette valeur ne peut pas être un morceau d'adresse ; rien si elle convient. */
private func fauteDeMorceau(_ valeur: String, dansLeChemin: Bool) -> String? {
    if valeur.unicodeScalars.contains(where: { $0.value < 32 || $0.value == 127 }) { return "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse" }
    if valeur.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return "Rien n'a été envoyé : il manque une valeur dans l'adresse" }
    let parties = valeur.split(omittingEmptySubsequences: false) { $0 == "/" || $0 == "\\" }.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
    return dansLeChemin && parties.contains { $0 == "." || $0 == ".." } ? "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse" : nil
}

private let permisDansUnMorceau = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.!~*'()")

/** Une adresse et ses valeurs : chacune est encodée comme un seul morceau, sans « / », « ? » ni « # ». Si l'une manque, rien ne partira. */
func adresseAvec(_ textes: [String], _ valeurs: String...) -> String {
    var adresse = textes[0]
    for (i, valeur) in valeurs.enumerated() {
        if let faute = fauteDeMorceau(valeur, dansLeChemin: !adresse.contains("?")) {
            return refusAdresse + "\(faute) (\(textes.joined(separator: "…")))."
        }
        adresse += (valeur.addingPercentEncoding(withAllowedCharacters: permisDansUnMorceau) ?? "") + textes[i + 1]
    }
    return adresse
}

/** L'adresse et l'identifiant d'une fiche (à la fin, ou à la place de « :id ») ; une adresse refusée lève sa raison avant tout envoi. */
func adresseSure(_ adresse: String, id: String? = nil) throws -> String {
    var sure = adresse
    if let id, !adresse.hasPrefix(refusAdresse) {
        var parties = adresse.components(separatedBy: "/")
        if let place = parties.firstIndex(of: ":id") {
            let apres = parties[(place + 1)...].map { "/" + $0 }.joined()
            parties = Array(parties[..<place])
            sure = adresseAvec([parties.map { $0 + "/" }.joined(), apres], id)
        } else {
            sure = adresseAvec([adresse + "/", ""], id)
        }
    }
    if sure.hasPrefix(refusAdresse) { throw ErreurHumalis.refus(String(sure.dropFirst())) }
    return sure
}
`;

/** Android : les mêmes règles. */
export const ADRESSES_KT = String.raw`
/** Ce qui commence une adresse refusée : le caractère nul, impossible dans une adresse ; la raison suit. */
private const val REFUS_ADRESSE = '\u0000'

/** Pourquoi cette valeur ne peut pas être un morceau d'adresse ; rien si elle convient. */
private fun fauteDeMorceau(valeur: Any?, texte: String, dansLeChemin: Boolean): String? {
    if (valeur !is String && valeur !is Number && valeur !is Boolean && valeur != null) return "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse"
    if (valeur is Number && (valeur.toDouble().isNaN() || valeur.toDouble().isInfinite())) return "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse"
    val surrogatSeul = texte.indices.any { i ->
        (texte[i].isHighSurrogate() && (i + 1 >= texte.length || !texte[i + 1].isLowSurrogate())) || (texte[i].isLowSurrogate() && (i == 0 || !texte[i - 1].isHighSurrogate()))
    }
    if (surrogatSeul || texte.any { it.code < 32 || it.code == 127 }) return "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse"
    if (texte.isBlank()) return "Rien n'a été envoyé : il manque une valeur dans l'adresse"
    return if (dansLeChemin && texte.split('/', '\\').any { it.trim() == "." || it.trim() == ".." }) "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse" else null
}

/** Une valeur écrite pour une machine (1000, jamais « 1 000 »), encodée comme un seul morceau d'adresse. */
private fun encoderMorceau(texte: String): String = java.net.URLEncoder.encode(texte, "UTF-8").replace("+", "%20").replace("%7E", "~")

/** Une adresse et ses valeurs : chacune est encodée comme un seul morceau, sans « / », « ? » ni « # ». Si l'une manque, rien ne partira. */
fun adresseAvec(textes: List<String>, vararg valeurs: Any?): String {
    var adresse = textes[0]
    valeurs.forEachIndexed { i, valeur ->
        val ecrite = when (valeur) {
            null -> ""
            is String -> valeur
            is Long, is Int, is Boolean -> valeur.toString()
            is Number -> texteNombreJsHumalis(valeur.toDouble())
            else -> ""
        }
        val faute = fauteDeMorceau(valeur, ecrite, !adresse.contains('?'))
        if (faute != null) return REFUS_ADRESSE + faute + " (" + textes.joinToString("…") + ")."
        adresse += encoderMorceau(ecrite) + textes[i + 1]
    }
    return adresse
}

/** L'adresse et l'identifiant d'une fiche (à la fin, ou à la place de « :id ») ; une adresse refusée lève sa raison avant tout envoi. */
fun adresseSure(adresse: String, id: String? = null): String {
    var sure = adresse
    if (id != null && !adresse.startsWith(REFUS_ADRESSE)) {
        val parties = adresse.split("/")
        val place = parties.indexOf(":id")
        sure = if (place >= 0) adresseAvec(listOf(parties.take(place).joinToString("") { it + "/" }, parties.drop(place + 1).joinToString("") { "/" + it }), id)
        else adresseAvec(listOf(adresse + "/", ""), id)
    }
    if (sure.startsWith(REFUS_ADRESSE)) throw ErreurHumalis(sure.substring(1))
    return sure
}
`;

/** Windows : les mêmes règles. */
export const ADRESSES_AVEC_VALEURS_CS = String.raw`
/// <summary>Les adresses qui contiennent des valeurs : chacune est encodée comme un seul morceau, sans « / », « ? » ni « # ».</summary>
public static class AdresseHumalis
{
    /// <summary>Ce qui commence une adresse refusée : le caractère nul, impossible dans une adresse ; la raison suit.</summary>
    private const char RefusAdresse = '\0';

    /// <summary>Pourquoi cette valeur ne peut pas être un morceau d'adresse ; null si elle convient.</summary>
    private static string? Faute(object? valeur, string texte, bool dansLeChemin)
    {
        if (valeur is not (null or string or bool or double or float or int or long or decimal)) return "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse";
        if (valeur is double n && !double.IsFinite(n)) return "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse";
        for (var i = 0; i < texte.Length; i++)
        {
            if (texte[i] < 32 || texte[i] == 127) return "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse";
            if (char.IsHighSurrogate(texte[i]) && (i + 1 >= texte.Length || !char.IsLowSurrogate(texte[i + 1]))) return "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse";
            if (char.IsLowSurrogate(texte[i]) && (i == 0 || !char.IsHighSurrogate(texte[i - 1]))) return "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse";
        }
        if (string.IsNullOrWhiteSpace(texte)) return "Rien n'a été envoyé : il manque une valeur dans l'adresse";
        return dansLeChemin && texte.Split('/', '\\').Any(p => p.Trim() is "." or "..") ? "Rien n'a été envoyé : une valeur ne convient pas dans l'adresse" : null;
    }

    /// <summary>Une adresse et ses valeurs ; si l'une manque, rien ne partira.</summary>
    public static string Avec(string[] textes, params object?[] valeurs)
    {
        var adresse = textes[0];
        for (var i = 0; i < valeurs.Length; i++)
        {
            // Un nombre s'écrit pour une machine, sans espace ni virgule : 1000 et 3.5, jamais « 1 000 » ni « 3,5 ».
            var ecrite = valeurs[i] switch
            {
                string t => t,
                bool b => b ? "true" : "false",
                double or float or int or long or decimal => Convert.ToDouble(valeurs[i], System.Globalization.CultureInfo.InvariantCulture) is var nombre && double.IsFinite(nombre) ? V.TexteNombreJs(nombre) : "",
                _ => "",
            };
            if (Faute(valeurs[i], ecrite, !adresse.Contains('?')) is string faute)
                return RefusAdresse + faute + " (" + string.Join("…", textes) + ").";
            adresse += Uri.EscapeDataString(ecrite) + textes[i + 1];
        }
        return adresse;
    }

    /// <summary>L'adresse et l'identifiant d'une fiche (à la fin, ou à la place de « :id ») ; une adresse refusée lève sa raison avant tout envoi.</summary>
    public static string Sure(string adresse, string? id = null)
    {
        var sure = adresse;
        if (id is not null && !adresse.StartsWith(RefusAdresse))
        {
            var parties = adresse.Split('/');
            var place = Array.IndexOf(parties, ":id");
            sure = place >= 0
                ? Avec(new[] { string.Concat(parties.Take(place).Select(p => p + "/")), string.Concat(parties.Skip(place + 1).Select(p => "/" + p)) }, id)
                : Avec(new[] { adresse + "/", "" }, id);
        }
        return sure.StartsWith(RefusAdresse) ? throw new ErreurHumalis(sure[1..]) : sure;
    }
}
`;
