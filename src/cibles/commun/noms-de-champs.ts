/**
 * Les noms de champs d'une API existante, gardés tels qu'elle les écrit. À l'intérieur d'une application, un champ porte
 * un nom simplifié (« creeLe » → creele, « product_id » → productId) : c'est celui des données déjà enregistrées. Le
 * transport d'une source traduit donc aux deux bouts : les noms reçus vers ceux de l'application, et l'inverse à l'envoi.
 */
import type { Application, SourceRI } from '../../ri/types.js';

/** Le nom d'un champ dans l'API, et celui qu'il porte dans l'application. */
export type NomDeChamp = [api: string, interne: string];

/** Tous les noms de champs écrits dans les pages, les blocs et les fonctions ; ceux du serveur du fichier sont à lui. */
function nomsEcrits(application: Application): Set<string> {
  const noms = new Set<string>();
  const { serveurs: _serveurs, sources: _sources, ...reste } = application;
  const visiter = (valeur: unknown): void => {
    if (valeur === null || typeof valeur !== 'object') return;
    if (Array.isArray(valeur)) return valeur.forEach(visiter);
    const noeud = valeur as { champ?: unknown; champs?: unknown };
    if (typeof noeud.champ === 'string') noms.add(noeud.champ);
    if (Array.isArray(noeud.champs)) {
      for (const c of noeud.champs) {
        if (typeof c === 'string') noms.add(c);
        else if (typeof (c as { nom?: unknown } | null)?.nom === 'string') noms.add((c as { nom: string }).nom);
      }
    }
    Object.values(valeur).forEach(visiter);
  };
  visiter(reste);
  return noms;
}

const ecrits = new WeakMap<Application, Set<string>>();

function tousLesNoms(application: Application): Set<string> {
  if (!ecrits.has(application)) ecrits.set(application, nomsEcrits(application));
  return ecrits.get(application)!;
}

const traduits = (noms: Iterable<string>, interne: (nom: string) => string): NomDeChamp[] =>
  [...new Set(noms)].map((nom): NomDeChamp => [nom, interne(nom)]).filter(([nom, dedans]) => nom !== dedans);

/**
 * Les noms qu'une source doit traduire, d'abord ceux qu'elle déclare : à l'envoi, le premier l'emporte. `interne` est la
 * façon dont la cible nomme un champ.
 */
export function nomsDeLaSource(application: Application, source: SourceRI, interne: (nom: string) => string): NomDeChamp[] {
  return traduits([...source.donnees.flatMap((d) => d.champs.map((c) => c.nom)), ...tousLesNoms(application)], interne);
}

/** Sans source (un programme en ligne de commande) : les noms écrits dans le programme. */
export const nomsEcritsTraduits = (application: Application, interne: (nom: string) => string): NomDeChamp[] => traduits(tousLesNoms(application), interne);

/** Une valeur reçue pendant la construction du site, avec les noms de l'application (comme « recus » ci-dessous). */
export function recevoirLesNoms(valeur: unknown, noms: NomDeChamp[]): unknown {
  const table = new Map(noms);
  const traduire = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(traduire);
    if (v === null || typeof v !== 'object') return v;
    const traduits = new Set(Object.keys(v).map((nom) => table.get(nom)));
    return Object.fromEntries(Object.entries(v).filter(([nom]) => table.has(nom) || !traduits.has(nom)).map(([nom, x]) => [table.get(nom) ?? nom, traduire(x)]));
  };
  return traduire(valeur);
}

export const NOMS_DE_CHAMPS_JS = String.raw`
/** Les noms de champs d'une API, gardés tels qu'elle les écrit : traduits à l'arrivée (recus) et au départ (envoyes). */
function nomsDeSource(noms) {
  const dedans = new Map(noms), dehors = new Map();
  for (const [api, interne] of noms) if (!dehors.has(interne)) dehors.set(interne, api);
  const traduire = (valeur, table) => {
    if (Array.isArray(valeur)) return valeur.map((v) => traduire(v, table));
    if (valeur === null || typeof valeur !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(valeur))) return valeur;
    // Un nom traduit l'emporte sur un champ qui porterait déjà ce nom.
    const traduits = new Set(Object.keys(valeur).map((nom) => table.get(nom)));
    return Object.fromEntries(Object.entries(valeur).filter(([nom]) => table.has(nom) || !traduits.has(nom)).map(([nom, v]) => [table.get(nom) ?? nom, traduire(v, table)]));
  };
  return {
    recus: (valeur) => (dedans.size === 0 ? valeur : traduire(valeur, dedans)),
    // Les champs écrits dans la requête ont déjà le nom de l'API : seul leur contenu est traduit.
    envoyes: (donnees) => (dehors.size === 0 ? donnees : Object.fromEntries(Object.entries(donnees).map(([nom, v]) => [nom, traduire(v, dehors)]))),
  };
}
`.trim();

export const NOMS_DE_CHAMPS_SWIFT = String.raw`
/** Les noms de champs d'une API, gardés tels qu'elle les écrit : traduits à l'arrivée (recus) et au départ (envoyes). */
struct NomsDeSource: Sendable {
    private let dedans: [String: String]
    private let dehors: [String: String]

    init(_ noms: [(String, String)] = []) {
        dedans = Dictionary(noms, uniquingKeysWith: { premier, _ in premier })
        dehors = Dictionary(noms.map { ($0.1, $0.0) }, uniquingKeysWith: { premier, _ in premier })
    }

    private func traduire(_ valeur: ValeurHumalis, _ table: [String: String]) -> ValeurHumalis {
        switch valeur {
        case .liste(let v): return .liste(v.map { traduire($0, table) })
        case .fiche(let champs):
            var lue: [String: ValeurHumalis] = [:]
            // Un nom traduit l'emporte sur un champ qui porterait déjà ce nom.
            for (nom, v) in champs where table[nom] == nil { lue[nom] = traduire(v, table) }
            for (nom, v) in champs { if let traduit = table[nom] { lue[traduit] = traduire(v, table) } }
            return .fiche(lue)
        default: return valeur
        }
    }

    func recus(_ valeur: ValeurHumalis) -> ValeurHumalis { dedans.isEmpty ? valeur : traduire(valeur, dedans) }

    /** Les champs écrits dans la requête ont déjà le nom de l'API : seul leur contenu est traduit. */
    func envoyes(_ champs: [String: ValeurHumalis]) -> [String: ValeurHumalis] { dehors.isEmpty ? champs : champs.mapValues { traduire($0, dehors) } }
}
`.trim();

export const NOMS_DE_CHAMPS_KT = String.raw`
/** Les noms de champs d'une API, gardés tels qu'elle les écrit : traduits à l'arrivée (recus) et au départ (envoyes). */
class NomsDeSource(noms: List<Pair<String, String>> = emptyList()) {
    private val dedans = noms.toMap()
    private val dehors = noms.asReversed().associate { it.second to it.first }

    private fun traduire(valeur: Any?, table: Map<String, String>): Any? = when (valeur) {
        is List<*> -> valeur.map { traduire(it, table) }
        is Map<*, *> -> {
            val lue = LinkedHashMap<Any?, Any?>()
            // Un nom traduit l'emporte sur un champ qui porterait déjà ce nom.
            val traduits = valeur.keys.mapNotNull { table[it] }.toSet()
            for ((nom, v) in valeur) if (nom in table || nom !in traduits) lue[table[nom] ?: nom] = traduire(v, table)
            lue
        }
        else -> valeur
    }

    fun recus(valeur: Any?): Any? = if (dedans.isEmpty()) valeur else traduire(valeur, dedans)

    /** Les champs écrits dans la requête ont déjà le nom de l'API : seul leur contenu est traduit. */
    fun envoyes(champs: Map<String, Any?>): Map<String, Any?> = if (dehors.isEmpty()) champs else champs.mapValues { traduire(it.value, dehors) }
}
`.trim();

export const NOMS_DE_CHAMPS_CS = String.raw`
/// <summary>Les noms de champs d'une API, gardés tels qu'elle les écrit : traduits à l'arrivée (Recus) et au départ (Envoyes).</summary>
public sealed class NomsDeSource
{
    private readonly Dictionary<string, string> dedans = new();
    private readonly Dictionary<string, string> dehors = new();

    public NomsDeSource(params (string api, string interne)[] noms)
    {
        foreach (var (api, interne) in noms) { dedans.TryAdd(api, interne); dehors.TryAdd(interne, api); }
    }

    private static object? Traduire(object? valeur, Dictionary<string, string> table)
    {
        if (valeur is Fiche fiche)
        {
            var lue = new Fiche();
            // Un nom traduit l'emporte sur un champ qui porterait déjà ce nom.
            var traduits = fiche.Keys.Where(table.ContainsKey).Select(nom => table[nom]).ToHashSet();
            foreach (var (nom, v) in fiche) if (table.ContainsKey(nom) || !traduits.Contains(nom)) lue[table.GetValueOrDefault(nom, nom)] = Traduire(v, table);
            return lue;
        }
        if (valeur is List<object?> liste) return liste.Select(v => Traduire(v, table)).ToList();
        return valeur;
    }

    public object? Recus(object? valeur) => dedans.Count == 0 ? valeur : Traduire(valeur, dedans);

    /// <summary>Les champs écrits dans la requête ont déjà le nom de l'API : seul leur contenu est traduit.</summary>
    public Fiche Envoyes(Fiche champs)
    {
        if (dehors.Count == 0) return champs;
        var lue = new Fiche();
        foreach (var (nom, v) in champs) lue[nom] = Traduire(v, dehors);
        return lue;
    }
}
`.trim();
