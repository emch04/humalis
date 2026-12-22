/**
 * Les noms de champs d'une API existante, gardés tels qu'elle les écrit. À l'intérieur d'une application, un champ porte
 * un nom simplifié (« creeLe » → creele, « product_id » → productId) : c'est celui des données déjà enregistrées. Le
 * transport d'une source traduit donc aux deux bouts : les noms reçus vers ceux de l'application, et l'inverse à l'envoi.
 */
import type { Application, SourceRI, TypeChamp } from '../../ri/types.js';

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
  const champs = source.donnees.flatMap((d) => d.champs);
  // « horodatage : texte depuis "le" » : ce nom-là vient de « le », et de rien d'autre.
  const renommes = new Map(champs.flatMap((c) => (c.depuis !== undefined ? [[c.depuis, interne(c.nom)] as const] : [])));
  const pris = new Set(renommes.values());
  return [...renommes, ...traduits([...champs.filter((c) => c.depuis === undefined).map((c) => c.nom), ...tousLesNoms(application)], interne).filter(([nom, dedans]) => !renommes.has(nom) && !pris.has(dedans))];
}

/**
 * Les champs « dictionnaire » : leurs clés viennent de l'API (des étiquettes, des traductions) et ne se traduisent pas. Un
 * nom qui est aussi un champ ordinaire ailleurs dans la source se traduit, lui.
 */
export function champsLibres(source: SourceRI): string[] {
  const libre = (type: TypeChamp): boolean => (type.genre === 'liste' ? libre(type.de) : type.genre === 'dictionnaire');
  const champs = source.donnees.flatMap((d) => d.champs);
  const dansLApi = (c: (typeof champs)[number]) => c.depuis ?? c.nom;
  return [...new Set(champs.filter((c) => libre(c.type)).map(dansLApi))].filter((nom) => champs.every((c) => dansLApi(c) !== nom || libre(c.type)));
}

/** Sans source (un programme en ligne de commande) : les noms écrits dans le programme. */
export const nomsEcritsTraduits = (application: Application, interne: (nom: string) => string): NomDeChamp[] => traduits(tousLesNoms(application), interne);

/** Une valeur reçue pendant la construction du site, avec les noms de l'application (comme « recus » ci-dessous). */
export function recevoirLesNoms(valeur: unknown, noms: NomDeChamp[], libres: string[] = []): unknown {
  const table = new Map(noms);
  const traduire = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(traduire);
    if (v === null || typeof v !== 'object') return v;
    const traduits = new Set(Object.keys(v).map((nom) => table.get(nom)));
    return Object.fromEntries(Object.entries(v).filter(([nom]) => table.has(nom) || !traduits.has(nom)).map(([nom, x]) => [table.get(nom) ?? nom, libres.includes(nom) ? x : traduire(x)]));
  };
  return traduire(valeur);
}

export const NOMS_DE_CHAMPS_JS = String.raw`
/**
 * Les noms de champs d'une API, gardés tels qu'elle les écrit : traduits à l'arrivée (recus) et au départ (envoyes). Le
 * contenu d'un champ « dictionnaire » (libres) ne change pas.
 */
function nomsDeSource(noms, libres = []) {
  const dedans = new Map(noms), dehors = new Map(), gardes = new Set(libres.flatMap((nom) => [nom, dedans.get(nom)]));
  for (const [api, interne] of noms) if (!dehors.has(interne)) dehors.set(interne, api);
  const traduire = (valeur, table) => {
    if (Array.isArray(valeur)) return valeur.map((v) => traduire(v, table));
    if (valeur === null || typeof valeur !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(valeur))) return valeur;
    // Un nom traduit l'emporte sur un champ qui porterait déjà ce nom.
    const traduits = new Set(Object.keys(valeur).map((nom) => table.get(nom)));
    return Object.fromEntries(Object.entries(valeur).filter(([nom]) => table.has(nom) || !traduits.has(nom)).map(([nom, v]) => [table.get(nom) ?? nom, gardes.has(nom) ? v : traduire(v, table)]));
  };
  return {
    recus: (valeur) => (dedans.size === 0 ? valeur : traduire(valeur, dedans)),
    // Les champs écrits dans la requête ont déjà le nom de l'API : seul leur contenu est traduit.
    envoyes: (donnees) => (dehors.size === 0 ? donnees : Object.fromEntries(Object.entries(donnees).map(([nom, v]) => [nom, gardes.has(nom) ? v : traduire(v, dehors)]))),
  };
}
`.trim();

export const NOMS_DE_CHAMPS_SWIFT = String.raw`
/** Les noms de champs d'une API, gardés tels qu'elle les écrit : traduits à l'arrivée (recus) et au départ (envoyes). */
struct NomsDeSource: Sendable {
    private let dedans: [String: String]
    private let dehors: [String: String]
    /** Les champs « dictionnaire » : leurs clés ne se traduisent pas. */
    private let gardes: Set<String>

    init(_ noms: [(String, String)] = [], libres: [String] = []) {
        dedans = Dictionary(noms, uniquingKeysWith: { premier, _ in premier })
        dehors = Dictionary(noms.map { ($0.1, $0.0) }, uniquingKeysWith: { premier, _ in premier })
        let traduits = Dictionary(noms, uniquingKeysWith: { premier, _ in premier })
        gardes = Set(libres + libres.compactMap { traduits[$0] })
    }

    private func traduire(_ valeur: ValeurHumalis, _ table: [String: String]) -> ValeurHumalis {
        switch valeur {
        case .liste(let v): return .liste(v.map { traduire($0, table) })
        case .fiche(let champs):
            var lue: [String: ValeurHumalis] = [:]
            // Un nom traduit l'emporte sur un champ qui porterait déjà ce nom.
            for (nom, v) in champs where table[nom] == nil { lue[nom] = gardes.contains(nom) ? v : traduire(v, table) }
            for (nom, v) in champs { if let traduit = table[nom] { lue[traduit] = gardes.contains(nom) ? v : traduire(v, table) } }
            return .fiche(lue)
        default: return valeur
        }
    }

    func recus(_ valeur: ValeurHumalis) -> ValeurHumalis { dedans.isEmpty ? valeur : traduire(valeur, dedans) }

    /** « en json de reponse » : une valeur entière, avec les noms de l'API. */
    func deLApi(_ valeur: ValeurHumalis) -> ValeurHumalis { dehors.isEmpty ? valeur : traduire(valeur, dehors) }

    /** Les champs écrits dans la requête ont déjà le nom de l'API : seul leur contenu est traduit. */
    func envoyes(_ champs: [String: ValeurHumalis]) -> [String: ValeurHumalis] {
        if dehors.isEmpty { return champs }
        return Dictionary(uniqueKeysWithValues: champs.map { ($0.key, gardes.contains($0.key) ? $0.value : traduire($0.value, dehors)) })
    }
}
`.trim();

export const NOMS_DE_CHAMPS_KT = String.raw`
/** Les noms de champs d'une API, gardés tels qu'elle les écrit : traduits à l'arrivée (recus) et au départ (envoyes). */
class NomsDeSource(noms: List<Pair<String, String>> = emptyList(), libres: Set<String> = emptySet()) {
    private val dedans = noms.toMap()
    private val dehors = noms.asReversed().associate { it.second to it.first }
    /** Les champs « dictionnaire » : leurs clés ne se traduisent pas. */
    private val gardes = libres + libres.mapNotNull { dedans[it] }

    private fun traduire(valeur: Any?, table: Map<String, String>): Any? = when (valeur) {
        is List<*> -> valeur.map { traduire(it, table) }
        is Map<*, *> -> {
            val lue = LinkedHashMap<Any?, Any?>()
            // Un nom traduit l'emporte sur un champ qui porterait déjà ce nom.
            val traduits = valeur.keys.mapNotNull { table[it] }.toSet()
            for ((nom, v) in valeur) if (nom in table || nom !in traduits) lue[table[nom] ?: nom] = if (nom in gardes) v else traduire(v, table)
            lue
        }
        else -> valeur
    }

    fun recus(valeur: Any?): Any? = if (dedans.isEmpty()) valeur else traduire(valeur, dedans)

    /** « en json de reponse » : une valeur entière, avec les noms de l'API. */
    fun deLApi(valeur: Any?): Any? = if (dehors.isEmpty()) valeur else traduire(valeur, dehors)

    /** Les champs écrits dans la requête ont déjà le nom de l'API : seul leur contenu est traduit. */
    fun envoyes(champs: Map<String, Any?>): Map<String, Any?> = if (dehors.isEmpty()) champs else champs.mapValues { if (it.key in gardes) it.value else traduire(it.value, dehors) }
}
`.trim();

export const NOMS_DE_CHAMPS_CS = String.raw`
/// <summary>Les noms de champs d'une API, gardés tels qu'elle les écrit : traduits à l'arrivée (Recus) et au départ (Envoyes).</summary>
public sealed class NomsDeSource
{
    private readonly Dictionary<string, string> dedans = new();
    private readonly Dictionary<string, string> dehors = new();
    /// <summary>Les champs « dictionnaire » : leurs clés ne se traduisent pas.</summary>
    private readonly HashSet<string> gardes = new();

    public NomsDeSource(params (string api, string interne)[] noms)
    {
        foreach (var (api, interne) in noms) { dedans.TryAdd(api, interne); dehors.TryAdd(interne, api); }
    }

    public NomsDeSource Libres(params string[] noms)
    {
        foreach (var nom in noms) { gardes.Add(nom); if (dedans.TryGetValue(nom, out var interne)) gardes.Add(interne); }
        return this;
    }

    private object? Traduire(object? valeur, Dictionary<string, string> table)
    {
        if (valeur is Fiche fiche)
        {
            var lue = new Fiche();
            // Un nom traduit l'emporte sur un champ qui porterait déjà ce nom.
            var traduits = fiche.Keys.Where(table.ContainsKey).Select(nom => table[nom]).ToHashSet();
            foreach (var (nom, v) in fiche) if (table.ContainsKey(nom) || !traduits.Contains(nom)) lue[table.GetValueOrDefault(nom, nom)] = gardes.Contains(nom) ? v : Traduire(v, table);
            return lue;
        }
        // Une « Liste », comme toute valeur lue : « filtrer … avec », « contient » et l'égalité n'en reconnaissent pas d'autre.
        if (valeur is List<object?> liste) return new Liste(liste.Select(v => Traduire(v, table)));
        return valeur;
    }

    public object? Recus(object? valeur) => dedans.Count == 0 ? valeur : Traduire(valeur, dedans);

    /// <summary>« en json de reponse » : une valeur entière, avec les noms de l'API.</summary>
    public object? DeLApi(object? valeur) => dehors.Count == 0 ? valeur : Traduire(valeur, dehors);

    /// <summary>Les champs écrits dans la requête ont déjà le nom de l'API : seul leur contenu est traduit.</summary>
    public Fiche Envoyes(Fiche champs)
    {
        if (dehors.Count == 0) return champs;
        var lue = new Fiche();
        foreach (var (nom, v) in champs) lue[nom] = gardes.Contains(nom) ? v : Traduire(v, dehors);
        return lue;
    }
}
`.trim();
