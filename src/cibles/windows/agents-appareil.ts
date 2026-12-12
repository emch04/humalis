/**
 * Les agents de l'appareil pour Windows (Zone 4, étape IA6, P14) : la boucle de `src/cibles/moteur/agents-appareil.ts`,
 * portée en C# (.NET 10), avec les mêmes bornes, les mêmes refus et les mêmes messages qu'en JavaScript, Swift et Kotlin.
 * - `Humalis/AgentsAppareil.cs` : la boucle, les garde-fous, le journal local et la mémoire par compte sur le PC ;
 * - `conversationsIaCs()` ajouté à `IaAppareil` : une conversation par moteur (llama.cpp avec la grammaire GBNF
 *   de la décision, repli sûr sur le serveur).
 */
import type { AgentAppareilRI, Application } from '../../ri/types.js';
import { schemaEnGbnf } from '../commun/ia-appareil.js';
import { emploieModeleGguf } from '../commun/ia-natif.js';
import { BORNES_AGENT } from '../moteur/agents-appareil.js';
import { chaineCs } from './noms.js';

export function utiliseAgentsAppareilWindows(application: Application): boolean {
  return Boolean(application.agentsAppareil?.length);
}

type Schema = Record<string, unknown> & { properties?: Record<string, Schema>; anyOf?: Schema[]; enum?: string[]; type?: string };

function argumentsDe(agent: AgentAppareilRI, outil: string): Schema {
  return ((agent.decision as { anyOf: Schema[] }).anyOf.find((b) => b.properties?.outil?.enum?.[0] === outil)!.properties!.arguments) as Schema;
}

function reglageCs(agent: AgentAppareilRI): string {
  const outils = agent.outils
    .map((o) => `[${chaineCs(o.nom)}] = new ReglageOutilAgent(${o.rend ? 'true' : 'false'}, ${chaineCs(JSON.stringify(argumentsDe(agent, o.nom)))})`)
    .join(', ');
  return `        [${chaineCs(agent.nom)}] = new ReglageAgentAppareil(
            ${chaineCs(agent.ia)},
            ${chaineCs(agent.systeme)},
            ${chaineCs(JSON.stringify(agent.decision))},
            ${chaineCs(schemaEnGbnf(agent.decision))},
            new Dictionary<string, ReglageOutilAgent>(StringComparer.Ordinal) { ${outils} },
            ${agent.maxEtapes},
            ${agent.memoire ? 'true' : 'false'}
        ),`;
}

export function agentsAppareilCs(application: Application, session = true): string {
  const B = BORNES_AGENT;
  const reglages = (application.agentsAppareil ?? []).map(reglageCs).join('\n');

  return `// Produit par Humalis : agents sur l'appareil (P14). La même boucle existe en JavaScript, Swift et Kotlin.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace Humalis;

public sealed record MessageAgent(string Role, string Contenu);

public interface IConversationAgentHumalis
{
    Task<string> Tour(string entree, Action<string> surBrut);
    void Fermer();
}

public interface IMoteurAgentHumalis
{
    Task<IConversationAgentHumalis> Ouvrir(string systeme, List<MessageAgent> historique, string decisionJson, string grammaire, string nomAgent);
}

public delegate Task<string?> OutilAgentHumalis(Dictionary<string, object?> arguments);

public sealed record ReglageOutilAgent(bool Rend, string ArgumentsJson);

public sealed record ReglageAgentAppareil(
    string Ia,
    string Systeme,
    string DecisionJson,
    string Grammaire,
    Dictionary<string, ReglageOutilAgent> Outils,
    int MaxEtapes,
    bool Memoire);

public sealed record ResultatAgent(bool Ok, string? Reponse, string? Erreur, int Etapes);

public enum GenreDecisionAgent { Reponse, Appel, Refus, Erreur }

public sealed record DecisionAgent(
    GenreDecisionAgent Genre,
    string? Reponse = null,
    string? Outil = null,
    Dictionary<string, object?>? Arguments = null,
    string? Raison = null);

public sealed class MoteurIaAgent : IMoteurAgentHumalis
{
    private readonly string ia;
    public MoteurIaAgent(string ia) { this.ia = ia; }
    public Task<IConversationAgentHumalis> Ouvrir(string systeme, List<MessageAgent> historique, string decisionJson, string grammaire, string nomAgent)
        => IaAppareil.OuvrirConversationAgent(ia, systeme, historique, decisionJson, grammaire, nomAgent);
}

public static class AgentsAppareil
{
    public const int DecisionMax = ${B.decision};
    public const int ReponseMax = ${B.reponse};
    public const int ResultatMax = ${B.resultat};
    public const int JournalMax = ${B.journal};
    public const int JournalChamp = ${B.journalChamp};
    public const int MemoireMessages = ${B.memoireMessages};
    public const int MemoireCaracteres = ${B.memoireCaracteres};
    public const int MemoireMessage = ${B.memoireMessage};

    private static readonly JsonSerializerOptions OptionsJson = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
    private static readonly Regex MotifBalise = new("<(/?)DONNEE_", RegexOptions.IgnoreCase | RegexOptions.Compiled);
    private static readonly Regex MotifDebutReponse = new("^\\\\s*(?:\`\`\`(?:json)?\\\\s*)?\\\\{\\\\s*\\"reponse\\"\\\\s*:\\\\s*\\"", RegexOptions.Compiled);
    private static readonly Regex MotifBloc = new("^\`\`\`(?:json)?\\\\s*([\\\\s\\\\S]*?)\\\\s*\`\`\`$", RegexOptions.Compiled | RegexOptions.IgnoreCase);

    public static readonly Dictionary<string, ReglageAgentAppareil> Agents = new(StringComparer.Ordinal)
    {
${reglages}
    };

    /// <summary>Pour les essais : un dossier à part (sinon %LOCALAPPDATA%\\&lt;Identifiant&gt;\\agents).</summary>
    public static string? DossierEssai { get; set; }

    private static string Dossier()
    {
        var d = DossierEssai ?? Path.Combine(Memoire.Dossier, "agents");
        Directory.CreateDirectory(d);
        return d;
    }

    private static string Fichier(string nom) => Path.Combine(Dossier(), nom);

    /// <summary>Le journal et la mémoire tiennent en quelques centaines de Ko : au-delà, le fichier n'est pas le nôtre.</summary>
    private const long FichierMax = 4L * 1024 * 1024;

    /// <summary>Le texte d'un fichier des agents ; rien s'il est absent ou démesuré (il est alors effacé, sans être lu).</summary>
    private static string? LireBorne(string chemin)
    {
        var info = new FileInfo(chemin);
        if (!info.Exists) return null;
        if (info.Length > FichierMax)
        {
            try { info.Delete(); } catch (Exception) { }
            return null;
        }
        return File.ReadAllText(chemin, Encoding.UTF8);
    }

    private static void EcrireAtomique(string chemin, string contenu)
    {
        var tmp = chemin + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            File.WriteAllText(tmp, contenu, Encoding.UTF8);
            File.Move(tmp, chemin, overwrite: true);
        }
        catch (Exception)
        {
            try { if (File.Exists(tmp)) File.Delete(tmp); } catch (Exception) { }
        }
    }

    /// <summary>Le journal local des étapes (outil, arguments, résultat ou refus), borné à 200.</summary>
    public static List<Dictionary<string, string>> Journal()
    {
        try
        {
            if (LireBorne(Fichier("journal.json")) is not { } texte) return new List<Dictionary<string, string>>();
            return JsonSerializer.Deserialize<List<Dictionary<string, string>>>(texte) ?? new List<Dictionary<string, string>>();
        }
        catch (Exception) { return new List<Dictionary<string, string>>(); }
    }

    private static void Noter(Dictionary<string, string> entree)
    {
        var j = Journal();
        var copie = new Dictionary<string, string>(entree) { ["date"] = DateTime.UtcNow.ToString("O") };
        j.Add(copie);
        if (j.Count > JournalMax) j.RemoveRange(0, j.Count - JournalMax);
        EcrireAtomique(Fichier("journal.json"), JsonSerializer.Serialize(j, OptionsJson));
    }

    private static string Court(string t) => t.Length > JournalChamp ? t[..JournalChamp] + "…" : t;

    /// <summary>Oublie la mémoire et le journal des agents (déconnexion, autre compte).</summary>
    public static void Oublier()
    {
        try
        {
            var d = Dossier();
            foreach (var f in Directory.GetFiles(d, "*.json"))
            {
                try { File.Delete(f); } catch (Exception) { }
            }
        }
        catch (Exception) { }
    }

${session ? `    private static bool suitLeCompte;
    private static Effet? effetCompte;

    /// <summary>
    /// La mémoire et le journal appartiennent au compte qui les a écrits : dès qu'un autre compte est là, ou plus personne,
    /// ils sont oubliés. L'empreinte de ce compte est gardée à côté d'eux : l'application relancée s'en souvient, même si
    /// aucun agent n'a parlé depuis. Appelé au lancement de l'application, et avant chaque échange.
    /// </summary>
    public static void SuivreLeCompte()
    {
        if (suitLeCompte) return;
        suitLeCompte = true;
        effetCompte = new Effet(() =>
        {
            // Tant que la session n'est pas lue, on ne sait pas qui est là : rien n'est oublié.
            if (!Session.Pret) return;
            VerifierLeProprietaire(Session.IdCompte ?? "");
        });
    }

    private static void VerifierLeProprietaire(string compte)
    {
        try
        {
            var marque = Fichier("compte");
            var garde = File.Exists(marque) && new FileInfo(marque).Length <= 256 ? File.ReadAllText(marque).Trim() : "";
            var actuel = compte.Length > 0 ? Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes("humalis-agents\\0" + compte))).ToLowerInvariant() : "";
            if (garde == actuel) return;
            if (garde.Length > 0) Oublier();
            if (actuel.Length > 0) File.WriteAllText(marque, actuel);
            else File.Delete(marque);
        }
        catch (Exception) { }
    }

    private static string CompteActuel => Session.IdCompte ?? "appareil";
` : `    public static void SuivreLeCompte() { }
    private static string CompteActuel => "appareil";
`}
    private static string FichierMemoire(string agent, string compte)
    {
        var cle = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{agent}\\0{compte}"))).ToLowerInvariant();
        return Fichier($"memoire-{cle[..24]}.json");
    }

    private static List<MessageAgent> LireMemoire(string agent, string compte)
    {
        try
        {
            if (LireBorne(FichierMemoire(agent, compte)) is not { } texte) return new List<MessageAgent>();
            var lu = JsonSerializer.Deserialize<List<MessageAgent>>(texte);
            return lu?.Where(m => m.Role is "user" or "assistant").ToList() ?? new List<MessageAgent>();
        }
        catch (Exception) { return new List<MessageAgent>(); }
    }

    private static void Memoriser(string agent, string compte, string question, string reponse)
    {
        var m = LireMemoire(agent, compte);
        m.Add(new MessageAgent("user", question.Length > MemoireMessage ? question[..MemoireMessage] : question));
        var rep = reponse.Length > MemoireMessage ? reponse[..MemoireMessage] : reponse;
        m.Add(new MessageAgent("assistant", Json(new Dictionary<string, object?> { ["reponse"] = rep })));
        while (m.Count > MemoireMessages || (m.Count > 2 && m.Sum(x => x.Contenu.Length) > MemoireCaracteres))
            m.RemoveRange(0, Math.Min(2, m.Count));
        EcrireAtomique(FichierMemoire(agent, compte), JsonSerializer.Serialize(m, OptionsJson));
    }

    // ─── Garde-fous ──────────────────────────────────────────────────────────

    public static string Nonce() => Convert.ToHexString(RandomNumberGenerator.GetBytes(6)).ToLowerInvariant();

    public static string Neutraliser(string texte) => MotifBalise.Replace(texte, "‹$1DONNEE_");

    public static string Encadrer(string texte, string nonce)
    {
        var t = texte.Length > ResultatMax ? texte[..ResultatMax] + " [résultat coupé]" : texte;
        return $"<DONNEE_{nonce}>{Neutraliser(t)}</DONNEE_{nonce}>";
    }

    public static string CouperReponse(string texte) => texte.Length > ReponseMax ? texte[..ReponseMax] + " [réponse coupée]" : texte;

    /// <summary>Une valeur Humalis en JSON, pour le modèle.</summary>
    public static string Json(object? valeur)
    {
        try { return JsonSerializer.Serialize(NormaliserPourJson(valeur), OptionsJson); }
        catch (Exception) { return "null"; }
    }

    private static object? NormaliserPourJson(object? v) => v switch
    {
        null => null,
        bool or string or int or long or double or float or decimal => v,
        Fiche f => f.ToDictionary(kv => kv.Key, kv => NormaliserPourJson(kv.Value)),
        IDictionary<string, object?> d => d.ToDictionary(kv => kv.Key, kv => NormaliserPourJson(kv.Value)),
        System.Collections.IEnumerable e => e.Cast<object?>().Select(NormaliserPourJson).ToList(),
        _ => v.ToString(),
    };

    public static string Texte(object? v) => v is string s ? s : "";
    public static double Nombre(object? v) => v is double d ? d : v is long l ? l : v is int i ? i : 0d;
    public static bool Booleen(object? v) => v is bool b && b;

    private static string NombreEcrit(double n) => Math.Abs(n - Math.Round(n)) < 1e-12 && Math.Abs(n) < 1e15
        ? ((long)Math.Round(n)).ToString(CultureInfo.InvariantCulture)
        : n.ToString(CultureInfo.InvariantCulture);

    public static string? EcartAuSchemaAgent(JsonElement valeur, JsonElement schema, string chemin = "")
    {
        var nom = chemin.Length == 0 ? "la réponse" : $"le champ « {chemin} »";
        if (schema.TryGetProperty("anyOf", out var branches) && branches.ValueKind == JsonValueKind.Array)
        {
            foreach (var b in branches.EnumerateArray())
                if (EcartAuSchemaAgent(valeur, b, chemin) is null) return null;
            return $"{nom} n'a pas le type attendu";
        }
        var type = schema.TryGetProperty("type", out var tEl) ? tEl.GetString() : null;
        switch (type)
        {
            case "null":
                return valeur.ValueKind == JsonValueKind.Null ? null : $"{nom} devait être vide";
            case "boolean":
                return valeur.ValueKind is JsonValueKind.True or JsonValueKind.False ? null : $"{nom} devait être un booléen";
            case "number":
            case "integer":
                if (valeur.ValueKind != JsonValueKind.Number || !valeur.TryGetDouble(out var d) || !double.IsFinite(d))
                    return $"{nom} devait être un nombre";
                // Un entier sûr, comme en JavaScript : au-delà, le nombre lu n'est plus celui que le modèle a écrit.
                if (type == "integer" && (Math.Floor(d) != d || Math.Abs(d) > 9_007_199_254_740_991d)) return $"{nom} devait être un entier";
                if (schema.TryGetProperty("minimum", out var minEl) && minEl.TryGetDouble(out var min) && d < min)
                    return $"{nom} est inférieur à {NombreEcrit(min)}";
                if (schema.TryGetProperty("maximum", out var maxEl) && maxEl.TryGetDouble(out var max) && d > max)
                    return $"{nom} dépasse {NombreEcrit(max)}";
                return null;
            case "string":
                if (valeur.ValueKind != JsonValueKind.String) return $"{nom} devait être un texte";
                var s = valeur.GetString() ?? "";
                if (schema.TryGetProperty("enum", out var enumEl) && enumEl.ValueKind == JsonValueKind.Array)
                {
                    var ok = false;
                    foreach (var item in enumEl.EnumerateArray()) if (item.GetString() == s) { ok = true; break; }
                    if (!ok) return $"{nom} n'est pas parmi les valeurs attendues";
                }
                if (schema.TryGetProperty("minLength", out var minL) && minL.TryGetInt32(out var mi) && s.Length < mi)
                    return $"{nom} est trop court (minimum {mi} caractères)";
                if (schema.TryGetProperty("maxLength", out var maxL) && maxL.TryGetInt32(out var ma) && s.Length > ma)
                    return $"{nom} dépasse {ma} caractères";
                return null;
            case "array":
                if (valeur.ValueKind != JsonValueKind.Array) return $"{nom} devait être une liste";
                var len = valeur.GetArrayLength();
                if (schema.TryGetProperty("minItems", out var minI) && minI.TryGetInt32(out var minIt) && len < minIt)
                    return $"{nom} doit contenir au moins {minIt} élément(s)";
                if (schema.TryGetProperty("maxItems", out var maxI) && maxI.TryGetInt32(out var maxIt) && len > maxIt)
                    return $"{nom} dépasse {maxIt} éléments";
                if (schema.TryGetProperty("items", out var itemSchema) && itemSchema.ValueKind == JsonValueKind.Object)
                {
                    var idx = 0;
                    foreach (var el in valeur.EnumerateArray())
                    {
                        var err = EcartAuSchemaAgent(el, itemSchema, $"{chemin}[{idx}]");
                        if (err is not null) return err;
                        idx++;
                    }
                }
                return null;
            case "object":
                if (valeur.ValueKind != JsonValueKind.Object) return $"{nom} devait être une fiche (objet JSON)";
                var permises = new Dictionary<string, JsonElement>(StringComparer.Ordinal);
                if (schema.TryGetProperty("properties", out var propsEl) && propsEl.ValueKind == JsonValueKind.Object)
                {
                    foreach (var p in propsEl.EnumerateObject()) permises[p.Name] = p.Value;
                }
                var presents = new Dictionary<string, JsonElement>(StringComparer.Ordinal);
                foreach (var p in valeur.EnumerateObject())
                {
                    if (!permises.ContainsKey(p.Name)) return $"le champ « {p.Name} » est en trop";
                    presents[p.Name] = p.Value;
                }
                if (schema.TryGetProperty("required", out var reqEl) && reqEl.ValueKind == JsonValueKind.Array)
                {
                    foreach (var req in reqEl.EnumerateArray())
                    {
                        var cle = req.GetString() ?? "";
                        if (!presents.ContainsKey(cle)) return $"le champ « {cle} » manque";
                    }
                }
                foreach (var cle in permises.Keys.OrderBy(k => k, StringComparer.Ordinal))
                {
                    if (presents.TryGetValue(cle, out var val))
                    {
                        var err = EcartAuSchemaAgent(val, permises[cle], chemin.Length == 0 ? cle : $"{chemin}.{cle}");
                        if (err is not null) return err;
                    }
                }
                return null;
            default:
                return "type de schéma inconnu";
        }
    }

    private static object? ConvertirJson(JsonElement el) => el.ValueKind switch
    {
        JsonValueKind.String => el.GetString(),
        JsonValueKind.Number => el.GetDouble(),
        JsonValueKind.True => true,
        JsonValueKind.False => false,
        JsonValueKind.Null or JsonValueKind.Undefined => null,
        JsonValueKind.Array => new Liste(el.EnumerateArray().Select(ConvertirJson)),
        JsonValueKind.Object => ConvertirObjet(el),
        _ => null,
    };

    private static Dictionary<string, object?> ConvertirObjet(JsonElement el)
    {
        var d = new Dictionary<string, object?>(StringComparer.Ordinal);
        foreach (var p in el.EnumerateObject()) d[p.Name] = ConvertirJson(p.Value);
        return d;
    }

    /// <summary>La réponse lue dans une décision encore incomplète : {"reponse":"Bon… → « Bon ».</summary>
    public static string? ReponsePartielle(string brut)
    {
        var m = MotifDebutReponse.Match(brut ?? "");
        if (!m.Success) return null;
        var i = m.Index + m.Length;
        var sortie = new StringBuilder();
        while (i < brut!.Length)
        {
            var c = brut[i];
            if (c == '"') break;
            if (c != '\\\\') { sortie.Append(c); i++; continue; }
            if (i + 1 >= brut.Length) break;
            var e = brut[i + 1];
            switch (e)
            {
                case '"': sortie.Append('"'); i += 2; continue;
                case '\\\\': sortie.Append('\\\\'); i += 2; continue;
                case '/': sortie.Append('/'); i += 2; continue;
                case 'b': sortie.Append('\\b'); i += 2; continue;
                case 'f': sortie.Append('\\f'); i += 2; continue;
                case 'n': sortie.Append('\\n'); i += 2; continue;
                case 'r': sortie.Append('\\r'); i += 2; continue;
                case 't': sortie.Append('\\t'); i += 2; continue;
                case 'u':
                    if (i + 6 <= brut.Length && ushort.TryParse(brut.AsSpan(i + 2, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out var h))
                    {
                        sortie.Append((char)h);
                        i += 6;
                        continue;
                    }
                    return sortie.ToString();
                default:
                    return sortie.ToString();
            }
        }
        return sortie.ToString();
    }

    /// <summary>Ce que veut dire une décision brute (même règle qu'en JavaScript, Swift et Kotlin).</summary>
    public static DecisionAgent DecisionDe(string brut, ReglageAgentAppareil def)
    {
        const string illisible = "L'agent a rendu une décision illisible : rien n'a été fait.";
        // Un texte JSON que .NET ne sait pas lire (une demi-paire seule) : une décision illisible, jamais une exception.
        try { return LireDecision(brut, def); }
        catch (InvalidOperationException) { return new DecisionAgent(GenreDecisionAgent.Erreur, Raison: illisible); }
    }

    /// <summary>Les blancs que retire « trim » en JavaScript : ceux d'Unicode et la marque d'ordre des octets, sans U+0085.</summary>
    private static string Rogner(string texte)
    {
        static bool Blanc(char c) => c == '\\uFEFF' || (char.IsWhiteSpace(c) && c != '\\u0085');
        var debut = 0;
        var fin = texte.Length;
        while (debut < fin && Blanc(texte[debut])) debut++;
        while (fin > debut && Blanc(texte[fin - 1])) fin--;
        return texte[debut..fin];
    }

    private static DecisionAgent LireDecision(string brut, ReglageAgentAppareil def)
    {
        var propre = Rogner(brut ?? "");
        var m = MotifBloc.Match(propre);
        if (m.Success) propre = Rogner(m.Groups[1].Value);
        // Un texte qui n'est pas une décision est une réponse, jamais un appel.
        if (!propre.StartsWith('{')) return new DecisionAgent(GenreDecisionAgent.Reponse, Reponse: brut ?? "");

        const string tropLongue = "La décision de l'agent est trop longue : rien n'a été fait.";
        const string illisible = "L'agent a rendu une décision illisible : rien n'a été fait.";
        JsonDocument doc;
        try { doc = JsonDocument.Parse(propre); }
        catch (Exception) { return new DecisionAgent(GenreDecisionAgent.Erreur, Raison: (brut?.Length ?? 0) > DecisionMax ? tropLongue : illisible); }

        using (doc)
        {
            var racine = doc.RootElement;
            if (racine.ValueKind != JsonValueKind.Object) return new DecisionAgent(GenreDecisionAgent.Erreur, Raison: illisible);

            var props = racine.EnumerateObject().ToList();
            // Un champ écrit deux fois compte une fois, et sa dernière valeur l'emporte (comme en JavaScript).
            if (props.All(p => p.Name == "reponse") && props.Count > 0 && props[^1].Value.ValueKind == JsonValueKind.String)
                return new DecisionAgent(GenreDecisionAgent.Reponse, Reponse: props[^1].Value.GetString() ?? "");

            if ((brut?.Length ?? 0) > DecisionMax) return new DecisionAgent(GenreDecisionAgent.Erreur, Raison: tropLongue);
            if (!racine.TryGetProperty("outil", out var outilEl))
                return new DecisionAgent(GenreDecisionAgent.Refus, Raison: "une décision est {\\"outil\\": \\"<nom>\\", \\"arguments\\": {…}} ou {\\"reponse\\": \\"<texte>\\"}.");

            var outil = outilEl.ValueKind == JsonValueKind.String ? (outilEl.GetString() ?? "") : "";
            var nomLu = outil.Length > 64 ? outil[..64] : outil;
            foreach (var p in props.OrderBy(x => x.Name, StringComparer.Ordinal))
            {
                if (p.Name != "outil" && p.Name != "arguments")
                {
                    var cleCourte = p.Name.Length > 64 ? p.Name[..64] : p.Name;
                    return new DecisionAgent(GenreDecisionAgent.Refus, Outil: nomLu, Raison: $"le champ « {cleCourte} » est en trop dans la décision.");
                }
            }
            if (outil.Length == 0 || !def.Outils.TryGetValue(outil, out var reglage))
            {
                var connus = string.Join(", ", def.Outils.Keys.OrderBy(k => k, StringComparer.Ordinal));
                return new DecisionAgent(GenreDecisionAgent.Refus, Outil: nomLu, Raison: $"l'outil « {nomLu} » n'existe pas. Outils : {(connus.Length == 0 ? "aucun" : connus)}.");
            }
            if (!racine.TryGetProperty("arguments", out var argsEl) || argsEl.ValueKind != JsonValueKind.Object)
                return new DecisionAgent(GenreDecisionAgent.Refus, Outil: outil, Raison: $"les arguments de l'outil « {outil} » doivent être une fiche (un objet JSON).");

            using var schemaDoc = JsonDocument.Parse(reglage.ArgumentsJson);
            var ecart = EcartAuSchemaAgent(argsEl, schemaDoc.RootElement);
            if (ecart is not null)
                return new DecisionAgent(GenreDecisionAgent.Refus, Outil: outil, Raison: $"arguments refusés pour l'outil « {outil} » : {ecart}.");

            // Un argument qui recopie une balise de donnée (la consigne système l'annonce) n'est jamais le vrai contenu.
            foreach (var prop in argsEl.EnumerateObject().OrderBy(p => p.Name, StringComparer.Ordinal))
            {
                if (prop.Value.ValueKind != JsonValueKind.String) continue;
                var texte = prop.Value.GetString() ?? "";
                if (texte.Contains("<DONNEE_", StringComparison.OrdinalIgnoreCase) || texte.Contains("</DONNEE_", StringComparison.OrdinalIgnoreCase))
                {
                    var cle = prop.Name.Length > 64 ? prop.Name[..64] : prop.Name;
                    return new DecisionAgent(GenreDecisionAgent.Refus, Outil: outil, Raison: $"l'argument « {cle} » contient une balise de donnée (<DONNEE_…>) : écris le vrai contenu.");
                }
            }

            return new DecisionAgent(GenreDecisionAgent.Appel, Outil: outil, Arguments: ConvertirObjet(argsEl));
        }
    }

    /// <summary>La boucle d'agent : même déroulé qu'en JavaScript, Swift et Kotlin.</summary>
    public static async Task<ResultatAgent> ExecuterBoucle(
        string nom,
        string message,
        IMoteurAgentHumalis moteur,
        Dictionary<string, OutilAgentHumalis> outils,
        Action<string> surTexte,
        string compte = "appareil")
    {
        if (!Agents.TryGetValue(nom, out var def))
            return new ResultatAgent(false, null, $"L'agent « {nom} » n'est pas déclaré.", 0);

        var nonce = Nonce();
        var systeme = def.Systeme.Replace("§NONCE§", nonce);
        var historique = def.Memoire ? LireMemoire(nom, compte) : new List<MessageAgent>();
        var conversation = await moteur.Ouvrir(systeme, historique, def.DecisionJson, def.Grammaire, nom);
        try
        {
            var entree = message;
            var etapes = 0;
            while (true)
            {
                string? affiche = null;
                var tourFini = false;
                var brut = await conversation.Tour(entree, partiel =>
                {
                    // Un morceau arrivé après la fin du tour ne remplace jamais la réponse complète.
                    if (tourFini) return;
                    var r = ReponsePartielle(partiel);
                    if (r is null) return;
                    var t = CouperReponse(r);
                    if (t != affiche) { affiche = t; surTexte(t); }
                });
                tourFini = true;

                var decision = DecisionDe(brut, def);
                switch (decision.Genre)
                {
                    case GenreDecisionAgent.Erreur:
                        Noter(new Dictionary<string, string> { ["agent"] = nom, ["etape"] = etapes.ToString(CultureInfo.InvariantCulture), ["statut"] = "erreur", ["detail"] = Court(decision.Raison ?? "") });
                        return new ResultatAgent(false, null, decision.Raison, etapes);
                    case GenreDecisionAgent.Reponse:
                    {
                        var t = CouperReponse(decision.Reponse ?? "");
                        if (t != affiche) surTexte(t);
                        if (def.Memoire) Memoriser(nom, compte, message, t);
                        return new ResultatAgent(true, t, null, etapes);
                    }
                    case GenreDecisionAgent.Refus:
                        if (etapes >= def.MaxEtapes) return Limite(nom, def, etapes, decision.Outil);
                        etapes++;
                        Noter(new Dictionary<string, string> { ["agent"] = nom, ["etape"] = etapes.ToString(CultureInfo.InvariantCulture), ["outil"] = decision.Outil ?? "", ["statut"] = "refus", ["detail"] = Court(decision.Raison ?? "") });
                        entree = "Refusé : " + decision.Raison;
                        break;
                    case GenreDecisionAgent.Appel:
                    {
                        var outil = decision.Outil!;
                        if (etapes >= def.MaxEtapes) return Limite(nom, def, etapes, outil);
                        etapes++;
                        if (!outils.TryGetValue(outil, out var fonction))
                        {
                            Noter(new Dictionary<string, string> { ["agent"] = nom, ["etape"] = etapes.ToString(CultureInfo.InvariantCulture), ["outil"] = outil, ["statut"] = "refus", ["detail"] = "absent de la page" });
                            entree = $"Refusé : l'outil « {outil} » n'est pas disponible ici.";
                            continue;
                        }
                        var chrono = Stopwatch.StartNew();
                        var argsJson = Court(Json(decision.Arguments));
                        try
                        {
                            var valeur = await fonction(decision.Arguments!);
                            var texte = def.Outils[outil].Rend ? (valeur ?? "null") : "fait";
                            Noter(new Dictionary<string, string>
                            {
                                ["agent"] = nom, ["etape"] = etapes.ToString(CultureInfo.InvariantCulture), ["outil"] = outil, ["arguments"] = argsJson,
                                ["statut"] = "ok", ["detail"] = Court(texte), ["duree"] = chrono.ElapsedMilliseconds.ToString(CultureInfo.InvariantCulture),
                            });
                            entree = $"Résultat de l'outil « {outil} » : " + Encadrer(texte, nonce);
                        }
                        catch (Exception ex)
                        {
                            var raison = ex is ErreurHumalis eh ? eh.Message : ex.Message;
                            Noter(new Dictionary<string, string>
                            {
                                ["agent"] = nom, ["etape"] = etapes.ToString(CultureInfo.InvariantCulture), ["outil"] = outil, ["arguments"] = argsJson,
                                ["statut"] = "erreur", ["detail"] = Court(raison), ["duree"] = chrono.ElapsedMilliseconds.ToString(CultureInfo.InvariantCulture),
                            });
                            entree = $"Erreur de l'outil « {outil} » : " + Encadrer(raison, nonce);
                        }
                        break;
                    }
                }
            }
        }
        finally
        {
            conversation.Fermer();
        }
    }

    private static ResultatAgent Limite(string nom, ReglageAgentAppareil def, int etapes, string? outil)
    {
        Noter(new Dictionary<string, string> { ["agent"] = nom, ["etape"] = etapes.ToString(CultureInfo.InvariantCulture), ["outil"] = outil ?? "", ["statut"] = "erreur", ["detail"] = "limite" });
        return new ResultatAgent(false, null, $"L'agent « {nom} » a atteint sa limite de {def.MaxEtapes} étapes : rien de plus n'a été fait.", etapes);
    }

    /// <summary>« parler a agent "coach" … dans reponse » : dans « essayer », une erreur passe à « si erreur ».</summary>
    public static async Task ParlerOuEchouer(string nom, string message, Dictionary<string, OutilAgentHumalis> outils, Action<string> recevoir)
    {
        if (!Agents.TryGetValue(nom, out var def)) throw new ErreurHumalis($"L'agent « {nom} » n'est pas déclaré.");
        var texte = (message ?? "").Trim();
        if (texte.Length == 0) throw new ErreurHumalis("Écrivez un message à l'agent.");
        SuivreLeCompte();
        var r = await ExecuterBoucle(nom, texte, new MoteurIaAgent(def.Ia), outils, recevoir, CompteActuel);
        if (!r.Ok) throw new ErreurHumalis(r.Erreur ?? "L'agent n'a pas répondu.");
    }

    public static async Task Parler(string nom, string message, Dictionary<string, OutilAgentHumalis> outils, Action<string> recevoir)
    {
        try { await ParlerOuEchouer(nom, message, outils, recevoir); }
        catch (ErreurHumalis e) { Messages.Afficher(e.Message, "erreur"); }
    }
}
`;
}

/** Bloc inséré dans `IaAppareil` (même classe : il lit `Definitions` et `Modeles`) pour les conversations d'agents. */
export function conversationsIaCs(application: Application): string {
  if (!utiliseAgentsAppareilWindows(application)) return '';
  const ias = new Set((application.agentsAppareil ?? []).map((a) => a.ia));
  const liste = (application.iasAppareil ?? []).filter((ia) => ias.has(ia.nom));
  const avecGguf = liste.some((ia) => ia.moteur === 'gguf') && emploieModeleGguf(application);
  const avecRepli = liste.some((ia) => ia.repliServeur);

  const classeLlama = avecGguf
    ? `
    private sealed class ConversationLlamaAgent : IConversationAgentHumalis
    {
        private readonly string chemin;
        private readonly string grammaire;
        private readonly List<MessageAgent> messages;

        public ConversationLlamaAgent(string chemin, string systeme, List<MessageAgent> historique, string grammaire)
        {
            this.chemin = chemin;
            this.grammaire = grammaire;
            messages = new List<MessageAgent> { new("system", systeme) };
            messages.AddRange(historique);
        }

        public async Task<string> Tour(string entree, Action<string> surBrut)
        {
            TexteNulHumalis.Refuser([.. messages.Select(m => m.Contenu), entree]);
            messages.Add(new MessageAgent("user", entree));
            var snapshot = messages.ToList();
            var brut = await Task.Run(() =>
            {
                try { LlamaNatifHumalis.humalis_llama_init(IntPtr.Zero); }
                catch (DllNotFoundException)
                {
                    throw new ErreurHumalis("La bibliothèque native llama_humalis.dll n'est pas à côté de l'application : construisez natif/llama (voir LISEZMOI.md).");
                }
                var pRoles = new IntPtr[snapshot.Count];
                var pContenus = new IntPtr[snapshot.Count];
                try
                {
                    for (var i = 0; i < snapshot.Count; i++)
                    {
                        pRoles[i] = Marshal.StringToCoTaskMemUTF8(snapshot[i].Role);
                        pContenus[i] = Marshal.StringToCoTaskMemUTF8(snapshot[i].Contenu);
                    }
                    var texte = new StringBuilder();
                    LlamaNatifHumalis.MorceauCallback cb = (ptr, _) =>
                    {
                        if (ptr == IntPtr.Zero) return;
                        var m = Marshal.PtrToStringUTF8(ptr) ?? "";
                        if (m.Length == 0 || texte.Length >= 400_000) return;
                        texte.Append(m);
                        var courant = texte.ToString();
                        SurInterface(() => surBrut(courant));
                    };
                    var erreur = new byte[512];
                    int rc;
                    try
                    {
                        rc = LlamaNatifHumalis.humalis_llama_generer_tours(chemin, pRoles, pContenus, snapshot.Count, grammaire, 512, cb, IntPtr.Zero, erreur, erreur.Length);
                    }
                    finally { GC.KeepAlive(cb); }
                    if (rc != 0) throw new ErreurHumalis(LlamaNatifHumalis.LireErreur(erreur, "Le modèle GGUF n'a pas pu répondre."));
                    return texte.ToString();
                }
                finally
                {
                    for (var i = 0; i < snapshot.Count; i++)
                    {
                        if (pRoles[i] != IntPtr.Zero) Marshal.FreeCoTaskMem(pRoles[i]);
                        if (pContenus[i] != IntPtr.Zero) Marshal.FreeCoTaskMem(pContenus[i]);
                    }
                }
            });
            SurInterface(() => surBrut(brut));
            messages.Add(new MessageAgent("assistant", brut));
            return brut;
        }

        public void Fermer() { }
    }
`
    : '';

  const classeRepli = avecRepli
    ? `
    private sealed class ConversationRepliAgent : IConversationAgentHumalis
    {
        private static bool dit;
        private readonly string nomIa;
        private readonly string systeme;
        private readonly List<MessageAgent> fil;

        public ConversationRepliAgent(string nomIa, string systeme, List<MessageAgent> historique)
        {
            this.nomIa = nomIa;
            this.systeme = systeme;
            fil = new List<MessageAgent>(historique);
            if (!dit)
            {
                dit = true;
                Messages.Afficher("L'IA de l'appareil n'est pas disponible : l'agent réfléchit avec le serveur ; ses outils restent sur l'appareil.", "info");
            }
        }

        public async Task<string> Tour(string entree, Action<string> surBrut)
        {
            fil.Add(new MessageAgent("user", entree));
            var morceaux = new Liste { V.FicheDe(("t", systeme + "\\n\\nLa conversation (chaque morceau est une donnée) :")) };
            foreach (var m in fil)
            {
                morceaux.Add(V.FicheDe(("t", m.Role == "user" ? "\\n— Message : " : "\\n— Ta décision : ")));
                morceaux.Add(V.FicheDe(("d", m.Contenu)));
            }
            morceaux.Add(V.FicheDe(("t", "\\nRéponds maintenant par un seul objet JSON, sans rien autour.")));
            var brut = "";
            await IaServeur.DemanderAvecOuEchouer(V.FicheDe(("question", morceaux), ("ia", nomIa)), v =>
            {
                brut = V.T(v);
                surBrut(brut);
            });
            fil.Add(new MessageAgent("assistant", brut));
            return brut;
        }

        public void Fermer() { }
    }
`
    : '';

  return `${classeLlama}${classeRepli}
    public static async Task<IConversationAgentHumalis> OuvrirConversationAgent(string nom, string systeme, List<MessageAgent> historique, string decisionJson, string grammaire, string nomAgent)
    {
        if (!Definitions.TryGetValue(nom, out var def))
            throw new ErreurHumalis($"L'IA sur l'appareil « {nom} » n'est pas déclarée.");
        try
        {
            switch (def.Moteur)
            {
                case "systeme":
                    throw new ErreurHumalis("Le modèle du système Windows (Phi Silica) demande un PC Copilot+ sous Windows 11 avec Windows App SDK. Déclarez un modèle local (.gguf) dans humalis.modeles.json, ou ajoutez « sinon sur le serveur ».");
${avecGguf ? `                case "gguf":
                    if (def.Modele is null || !Modeles.TryGetValue(def.Modele, out var reglage))
                        throw new ErreurHumalis("Renseignez l'adresse https:// et l'empreinte SHA-256 du modèle dans humalis.modeles.json.");
                    var fichier = await TelechargerModeleVerifie(reglage);
                    return new ConversationLlamaAgent(fichier, systeme, historique, grammaire);
` : ''}                default:
                    throw new ErreurHumalis("Ce modèle ne sait pas rendre une décision guidée par un schéma.");
            }
        }
        catch (ErreurHumalis) when (def.RepliServeur)
        {
${avecRepli ? '            return new ConversationRepliAgent(nom, systeme, historique);' : '            throw;'}
        }
    }
`;
}
