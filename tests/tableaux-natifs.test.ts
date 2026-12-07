/**
 * Les exécuteurs de repli natifs des tableaux de données (Swift ; Kotlin et C# à venir) : ils rejouent chaque lecture
 * d'un tableau faite par les programmes de référence (tests/donnees/programmes) et par deux programmes aux valeurs
 * difficiles, et doivent rendre exactement ce que rend l'exécuteur de repli JavaScript.
 *
 * Le programme Node, compilé avec ses plans (option plansTableaux) et lancé avec HUMALIS_PLANS, écrit pour chaque
 * lecture une ligne JSON : l'action, le plan avec ses valeurs, et le résultat (ou l'erreur) du repli JavaScript. Le
 * `main` d'essai de chaque langue relit ces lignes, refait chaque lecture, et écrit son résultat ; on compare.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { closeSync, cpSync, existsSync, fstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { compiler } from '../src/compilateur.js';
import { compilerProjet } from '../src/fichiers.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { TABLEAUX_SWIFT } from '../src/cibles/apple/tableaux.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { TABLEAUX_KT } from '../src/cibles/android/tableaux.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { TABLEAUX_CS } from '../src/cibles/windows/tableaux.js';
import { dossierDEssai } from './aide-installation.js';

const DONNEES = resolve(import.meta.dirname, 'donnees');
const PROGRAMMES = readdirSync(join(DONNEES, 'programmes')).filter((f) => f.endsWith('.humalis')).map((f) => f.replace(/\.humalis$/, '')).sort();
const SWIFTC = spawnSync('swiftc', ['--version'], { encoding: 'utf8' }).status === 0;

/** Deux programmes de plus : des valeurs difficiles à écrire, et des décimaux (liste, valeurs du programme, fichier). */
const AUTRES: Record<string, { source: string; fichiers?: Record<string, string> }> = {
  fichiers_difficiles: {
    source: `type ligne :
    nom : texte
    n : nombre
    k : nombre entier
    ok : booleen
    jour : date
    prix : decimal

programme :
    variable l (liste de ligne) = [fiche avec nom "a;b \\"c\\"" et n 3 et k 12 et ok vrai et jour "2026-01-02" et prix (en decimal de "0,10"), fiche avec nom "é/\\\\ x" et n 0,1 et k -7 et ok faux et jour "2026-02-03" et prix (en decimal de "-0,05"), fiche avec nom "" et n 100000000000000000000000 et k 0 et ok vrai et jour "2026-03-04" et prix (en decimal de "12"), fiche avec nom " espace " et n -2,5 et k 5 et ok faux et jour "2026-04-05" et prix (en decimal de "1234,5")]
    variable t = en tableau de l
    ecrire t dans le fichier "t.csv"
    ecrire t dans le fichier "t.json"
    ecrire t dans le fichier "t.jsonl"
    afficher t
    variable vide = t dont k est superieur a 100
    ecrire vide dans le fichier "vide.json"
    ecrire vide dans le fichier "vide.csv"
    afficher vide
    variable c = tableau croise de t par ok et jour avec somme de n
    ecrire c dans le fichier "croise.json"
    ecrire c dans le fichier "croise.csv"
    afficher c
    afficher t avec colonne x = n / (k - k)
`,
  },
  decimaux_divers: {
    source: `type article :
    nom : texte
    prix : decimal

type montant :
    libelle : texte
    valeur : decimal

programme :
    variable l (liste de article) = [fiche avec nom "a" et prix (en decimal de "0,10"), fiche avec nom "b" et prix (en decimal de "0,20"), fiche avec nom "c" et prix (en decimal de "1234567890,123456789")]
    variable seuil (decimal) = 0,15
    variable t = en tableau de l
    afficher somme de t.prix
    afficher moyenne de t.prix
    afficher nombre de (t dont prix est superieur a seuil)
    afficher nombre de (t dont prix est egal a 0,1)
    afficher t avec colonne double = prix * 2 et colonne tiers = prix / 3
    ecrire t dans le fichier "t.csv"
    ecrire t dans le fichier "t.json"
    variable montants (tableau de montant) = lire tableau "montants.csv"
    afficher somme de montants.valeur
    afficher les 3 premiers de (trier montants par valeur decroissant)
`,
    fichiers: { 'montants.csv': 'libelle;valeur\na;1,5\nb;-0,25\nc;12\nd;0,001\n' },
  },
};

/** Compile un programme comme la commande « humalis compile » (les fichiers de données sont lus à côté de lui), avec ses plans. */
function programmeAvecPlans(dossier: string, fichier: string): string {
  const principal = join(dossier, fichier);
  const r = compilerProjet(principal, (chemin) => (existsSync(chemin) && statSync(chemin).isFile() ? readFileSync(chemin, 'utf8') : undefined), readFileSync(principal, 'utf8'), {
    lireMorceau: (chemin, ou, taille) => {
      if (!existsSync(chemin)) return undefined;
      const descripteur = openSync(chemin, 'r');
      try {
        const total = fstatSync(descripteur).size;
        const n = Math.min(taille, total);
        const octets = new Uint8Array(n);
        readSync(descripteur, octets, 0, n, ou === 'debut' ? 0 : total - n);
        return { octets, complet: n === total };
      } finally {
        closeSync(descripteur);
      }
    },
  });
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProgramme(r.application!, { nom: 'essai', source: fichier, plansTableaux: true }).get('programme.mjs')!;
}

interface Releve { action: string; chemin?: string; nom?: string; operation?: string; resultat?: unknown; erreur?: string }

/** Les dossiers des programmes, chacun avec ses données et le relevé de ses lectures (plans.jsonl). */
const dossiers = new Map<string, string>();
let racine = '';

beforeAll(() => {
  const parent = dossierDEssai('tableaux-natifs');
  mkdirSync(parent, { recursive: true });
  racine = mkdtempSync(join(parent, 'plans-'));
  const tous = [...PROGRAMMES.map((nom) => ({ nom, source: readFileSync(join(DONNEES, 'programmes', `${nom}.humalis`), 'utf8'), fichiers: undefined as Record<string, string> | undefined })),
    ...Object.entries(AUTRES).map(([nom, a]) => ({ nom, ...a }))];
  for (const { nom, source, fichiers } of tous) {
    const dossier = join(racine, nom);
    mkdirSync(dossier);
    cpSync(join(DONNEES, 'jeu'), dossier, { recursive: true });
    for (const [f, contenu] of Object.entries(fichiers ?? {})) writeFileSync(join(dossier, f), contenu);
    writeFileSync(join(dossier, `${nom}.humalis`), source);
    writeFileSync(join(dossier, 'programme.mjs'), programmeAvecPlans(dossier, `${nom}.humalis`));
    // Le repli JavaScript fait référence ; ses fichiers écrits vont dans « node/ » pour ne pas gêner le rejeu.
    mkdirSync(join(dossier, 'node'));
    for (const f of readdirSync(dossier)) if (!['node', 'programme.mjs'].includes(f)) cpSync(join(dossier, f), join(dossier, 'node', f), { recursive: true });
    spawnSync(process.execPath, ['../programme.mjs'], { cwd: join(dossier, 'node'), encoding: 'utf8', env: { ...process.env, HUMALIS_DONNEES: 'repli', HUMALIS_PLANS: join(dossier, 'plans.jsonl') } });
    dossiers.set(nom, dossier);
  }
}, 300_000);

afterAll(() => {
  if (racine) rmSync(racine, { recursive: true, force: true });
});

const releves = (nom: string): Releve[] => {
  const fichier = join(dossiers.get(nom)!, 'plans.jsonl');
  return existsSync(fichier) ? readFileSync(fichier, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Releve) : [];
};

describe('le relevé des lectures du programme Node', () => {
  it('chaque programme de référence relève ses lectures, avec leur plan et leur résultat', () => {
    let total = 0;
    for (const nom of [...PROGRAMMES, ...Object.keys(AUTRES)]) {
      const r = releves(nom);
      expect(r.length, nom).toBeGreaterThan(0);
      total += r.length;
    }
    expect(total).toBeGreaterThan(60);
  });
});

/** Compare les résultats d'un exécuteur natif à ceux du repli JavaScript, programme par programme. */
function comparer(nom: string, sorties: string[]): void {
  const attendus = releves(nom);
  expect(sorties.length, `${nom} : nombre de lectures`).toBe(attendus.length);
  attendus.forEach((a, i) => {
    const obtenu = JSON.parse(sorties[i]!) as { resultat?: unknown; erreur?: string };
    const quoi = `${nom}, lecture ${i + 1} (${a.action}${a.chemin ? ' ' + a.chemin : ''}${a.nom ? ' ' + a.nom : ''})`;
    // Le conseil d'installer DuckDB par npm est propre au programme Node.
    if (a.erreur !== undefined) expect({ quoi, erreur: obtenu.erreur }).toEqual({ quoi, erreur: a.erreur.replace(/ Installez-le à côté du programme : npm install @duckdb\/node-api$/, '') });
    else expect({ quoi, resultat: obtenu.resultat, erreur: obtenu.erreur }).toEqual({ quoi, resultat: a.resultat, erreur: undefined });
  });
}

/** Le main d'essai Swift : il rejoue chaque lecture de plans.jsonl (dans le dossier courant) et écrit son résultat. */
const MAIN_SWIFT = String.raw`import Foundation

func valeurDe(_ x: Any) -> ValeurHumalis {
    if x is NSNull { return .rien }
    if let n = x as? NSNumber {
        if CFGetTypeID(n) == CFBooleanGetTypeID() { return .booleen(n.boolValue) }
        return .nombre(n.doubleValue)
    }
    if let t = x as? String { return .texte(t) }
    if let l = x as? [Any] { return .liste(l.map(valeurDe)) }
    if let d = x as? [String: Any] {
        if let t = d["$decimal"] as? String { return .decimal(enDecimalHumalis(.texte(t))) }
        if let t = d["$nombre"] as? String { return .nombre(Double(t) ?? .nan) }
        return .fiche(d.mapValues(valeurDe))
    }
    return .rien
}

func tableauDe(_ plan: [String: Any]) -> DonneesTableauHumalis {
    DonneesTableauHumalis(plan: plan, valeurs: (plan["valeurs"] as? [Any] ?? []).map(valeurDe),
                   source: (plan["source"] as? [String: Any]).map(tableauDe), autre: (plan["autre"] as? [String: Any]).map(tableauDe))
}

func jsonDe(_ v: ValeurHumalis) -> String {
    switch v {
    case .rien: return "null"
    case .booleen(let b): return b ? "true" : "false"
    case .nombre(let n): return n.isFinite ? texteNombreJsHumalis(n) : "{\"$nombre\":\"\(texteNombreJsHumalis(n))\"}"
    case .texte(let t): return jsonTexteHumalis(t)
    case .decimal(let d): return "{\"$decimal\":\(jsonTexteHumalis(d.canonique))}"
    case .liste(let l): return "[" + l.map(jsonDe).joined(separator: ",") + "]"
    case .fiche(let f): return "{" + f.keys.sorted().map { jsonTexteHumalis($0) + ":" + jsonDe(f[$0]!) }.joined(separator: ",") + "}"
    default: return "null"
    }
}

let lignes = (try? String(contentsOfFile: CommandLine.arguments[1], encoding: .utf8))?.split(separator: "\n") ?? []
for ligne in lignes {
    let releve = try! JSONSerialization.jsonObject(with: Data(ligne.utf8)) as! [String: Any]
    let t = tableauDe(releve["plan"] as! [String: Any])
    let nom = releve["nom"] as? String ?? ""
    do {
        let resultat: String
        switch releve["action"] as! String {
        case "liste": resultat = jsonDe(.liste(try t.enListe()))
        case "nombre": resultat = texteNombreJsHumalis(Double(try t.nombre()))
        case "colonne": resultat = jsonDe(.liste(try t.colonne(nom)))
        case "manquants": resultat = texteNombreJsHumalis(Double(try t.manquants(nom)))
        case "agregat": resultat = jsonDe(try t.agregat(releve["operation"] as! String, nom))
        case "fiche": resultat = jsonDe(try t.premiereFiche())
        case "texte": resultat = jsonTexteHumalis(try t.enTexte())
        case "ecrire":
            let chemin = releve["chemin"] as! String
            try t.ecrire(chemin)
            resultat = chemin.lowercased().hasSuffix(".parquet") ? "null" : jsonTexteHumalis(try String(contentsOfFile: chemin, encoding: .utf8))
        default: resultat = "null"
        }
        print("{\"resultat\":\(resultat)}")
    } catch {
        print("{\"erreur\":\(jsonTexteHumalis((error as? ErreurHumalis)?.errorDescription ?? "\(error)"))}")
    }
}
`;

describe.skipIf(!SWIFTC)('l’exécuteur de repli en Swift', () => {
  let executable = '';
  beforeAll(() => {
    const dossier = join(racine, 'swift');
    mkdirSync(dossier);
    const projet = genererProjetApple(compiler('page "accueil" :\n    titre "A"\n').application!, { nom: 'Essai', source: 'e.humalis' }).fichiers;
    for (const [chemin, contenu] of projet) if (/\/Humalis\/(Valeurs|Formats)\.swift$/.test(chemin)) writeFileSync(join(dossier, chemin.split('/').pop()!), contenu);
    writeFileSync(join(dossier, 'Tableaux.swift'), TABLEAUX_SWIFT);
    writeFileSync(join(dossier, 'main.swift'), MAIN_SWIFT);
    const construit = spawnSync('swiftc', ['-swift-version', '6', '-O', 'Valeurs.swift', 'Formats.swift', 'Tableaux.swift', 'main.swift', '-o', 'rejouer'], { cwd: dossier, encoding: 'utf8', timeout: 600_000 });
    expect(construit.stderr).toBe('');
    expect(construit.status).toBe(0);
    executable = join(dossier, 'rejouer');
  }, 600_000);

  it.each([...PROGRAMMES, ...Object.keys(AUTRES)])('%s : les mêmes résultats que le repli JavaScript', (nom) => {
    const dossier = dossiers.get(nom)!;
    const lance = spawnSync(executable, [join(dossier, 'plans.jsonl')], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
    expect(lance.stderr).toBe('');
    expect(lance.status).toBe(0);
    comparer(nom, lance.stdout.trim().split('\n').filter(Boolean));
  }, 120_000);
});

/** Le compilateur Kotlin que Gradle a déjà téléchargé (aucun téléchargement ici), et les jars de kotlin-stdlib et org.json. */
function kotlinDuCacheGradle(): { compilateur: string; stdlib: string; json: string } | undefined {
  const racineGradle = join(process.env.GRADLE_USER_HOME ?? join(homedir(), '.gradle'), 'caches', 'modules-2', 'files-2.1');
  const trouver = (groupe: string, artefact: string, motif: RegExp): string | undefined => {
    const dossier = join(racineGradle, groupe, artefact);
    if (!existsSync(dossier)) return undefined;
    for (const version of readdirSync(dossier).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).reverse()) {
      for (const empreinte of readdirSync(join(dossier, version))) {
        const jar = readdirSync(join(dossier, version, empreinte)).find((nom) => motif.test(nom));
        if (jar) return join(dossier, version, empreinte, jar);
      }
    }
    return undefined;
  };
  const compilateur = trouver('org.jetbrains.kotlin', 'kotlin-compiler-embeddable', /^kotlin-compiler-embeddable-[\d.]+\.jar$/);
  const version = compilateur?.match(/kotlin-compiler-embeddable-([\d.]+)\.jar$/)?.[1];
  if (!compilateur || !version) return undefined;
  const meme = (artefact: string) => {
    const dossier = join(racineGradle, 'org.jetbrains.kotlin', artefact, version);
    if (!existsSync(dossier)) return undefined;
    for (const empreinte of readdirSync(dossier)) {
      const jar = join(dossier, empreinte, `${artefact}-${version}.jar`);
      if (existsSync(jar)) return jar;
    }
    return undefined;
  };
  const autres = [meme('kotlin-stdlib'), meme('kotlin-script-runtime'), meme('kotlin-reflect'), meme('kotlin-daemon-embeddable'),
    trouver('org.jetbrains.intellij.deps', 'trove4j', /\.jar$/), trouver('org.jetbrains.kotlinx', 'kotlinx-coroutines-core-jvm', /\.jar$/), trouver('org.jetbrains', 'annotations', /^annotations-13\.0\.jar$/)];
  const json = trouver('org.json', 'json', /^json-.*\.jar$/);
  if (autres.some((jar) => !jar) || !json || spawnSync('java', ['-version']).status !== 0) return undefined;
  return { compilateur: [compilateur, ...autres].join(delimiter), stdlib: autres[0]!, json };
}
const KOTLIN = kotlinDuCacheGradle();

/** Le main d'essai Kotlin : il rejoue chaque lecture de plans.jsonl (dans le dossier courant) et écrit son résultat. */
const MAIN_KT = String.raw`
import java.io.File
import java.math.BigDecimal
import org.json.JSONArray
import org.json.JSONObject

fun valeurDeReleve(x: Any?): Any? = when (x) {
    null, JSONObject.NULL -> null
    is Boolean -> x
    is Number -> x.toDouble()
    is String -> x
    is JSONArray -> (0 until x.length()).map { valeurDeReleve(x.opt(it)) }
    is JSONObject -> when {
        x.has("\$decimal") -> enDecimalHumalis(x.getString("\$decimal"))
        x.has("\$nombre") -> x.getString("\$nombre").toDoubleOrNull() ?: Double.NaN
        else -> x.keys().asSequence().associateWith { valeurDeReleve(x.opt(it)) }
    }
    else -> x
}

fun tableauDeReleve(plan: JSONObject): DonneesTableauHumalis {
    val valeurs = plan.optJSONArray("valeurs")?.let { a -> (0 until a.length()).map { valeurDeReleve(a.opt(it)) } } ?: emptyList()
    return DonneesTableauHumalis(plan, valeurs, plan.optJSONObject("source")?.let { tableauDeReleve(it) }, plan.optJSONObject("autre")?.let { tableauDeReleve(it) })
}

fun jsonDeReleve(v: Any?): String = when (v) {
    null -> "null"
    is Boolean -> if (v) "true" else "false"
    is Double -> if (v.isFinite()) texteNombreJsHumalis(v) else "{\"\$nombre\":\"" + texteNombreJsHumalis(v) + "\"}"
    is BigDecimal -> "{\"\$decimal\":" + jsonValeurTableauHumalis(v) + "}"
    is Number -> texteNombreJsHumalis(v.toDouble())
    is String -> jsonTexteTableauHumalis(v)
    is List<*> -> "[" + v.joinToString(",") { jsonDeReleve(it) } + "]"
    is Map<*, *> -> "{" + v.keys.map { it.toString() }.sorted().joinToString(",") { jsonTexteTableauHumalis(it) + ":" + jsonDeReleve(v[it]) } + "}"
    else -> jsonTexteTableauHumalis(v.toString())
}

fun main(arguments: Array<String>) {
    for (ligne in File(arguments[0]).readLines().filter { it.isNotBlank() }) {
        val releve = JSONObject(ligne)
        val t = tableauDeReleve(releve.getJSONObject("plan"))
        val nom = releve.optString("nom")
        try {
            val resultat = when (releve.getString("action")) {
                "liste" -> jsonDeReleve(t.enListe())
                "nombre" -> texteNombreJsHumalis(t.nombre().toDouble())
                "colonne" -> jsonDeReleve(t.colonne(nom))
                "manquants" -> texteNombreJsHumalis(t.manquants(nom).toDouble())
                "agregat" -> jsonDeReleve(t.agregat(releve.getString("operation"), nom))
                "fiche" -> jsonDeReleve(t.premiereFiche())
                "texte" -> jsonTexteTableauHumalis(t.enTexte())
                "ecrire" -> {
                    val chemin = releve.getString("chemin")
                    t.ecrire(chemin)
                    if (chemin.lowercase().endsWith(".parquet")) "null" else jsonTexteTableauHumalis(File(chemin).readText())
                }
                else -> "null"
            }
            println("{\"resultat\":$resultat}")
        } catch (e: ErreurHumalis) {
            println("{\"erreur\":" + jsonTexteTableauHumalis(e.raison) + "}")
        }
    }
}
`;

describe.skipIf(!KOTLIN)('l’exécuteur de repli en Kotlin (sur la JVM)', () => {
  let classes = '';
  beforeAll(() => {
    const dossier = join(racine, 'kotlin');
    mkdirSync(dossier);
    const projet = genererProjetAndroid(compiler('page "accueil" :\n    titre "A"\n').application!, { nom: 'Essai', source: 'e.humalis' }).fichiers;
    const lire = (fin: string) => [...projet.entries()].find(([k]) => k.endsWith(fin))![1];
    const paquet = lire('/Valeurs.kt').match(/^package (.+)$/m)![1]!;
    for (const nom of ['Valeurs.kt', 'Formats.kt']) writeFileSync(join(dossier, nom), lire(`/${nom}`));
    writeFileSync(join(dossier, 'Tableaux.kt'), `package ${paquet}\n${TABLEAUX_KT}`);
    writeFileSync(join(dossier, 'Rejouer.kt'), `package ${paquet}\n${MAIN_KT}`);
    const commun = { cwd: dossier, encoding: 'utf8' as const, timeout: 600_000, env: { ...process.env, TMPDIR: dossier } };
    const compilation = spawnSync('java', ['-cp', KOTLIN!.compilateur, 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-stdlib', '-no-reflect',
      '-cp', [KOTLIN!.stdlib, KOTLIN!.json].join(delimiter), '-d', 'rejouer.jar', 'Valeurs.kt', 'Formats.kt', 'Tableaux.kt', 'Rejouer.kt'], commun);
    expect(compilation.stderr).not.toMatch(/(error|warning):.*Tableaux\.kt/);
    expect(compilation.status, compilation.stderr).toBe(0);
    classes = [join(dossier, 'rejouer.jar'), KOTLIN!.stdlib, KOTLIN!.json].join(delimiter);
    (globalThis as Record<string, unknown>).paquetKotlinTableaux = paquet;
  }, 600_000);

  it.each([...PROGRAMMES, ...Object.keys(AUTRES)])('%s : les mêmes résultats que le repli JavaScript', (nom) => {
    const dossier = dossiers.get(nom)!;
    const paquet = (globalThis as Record<string, unknown>).paquetKotlinTableaux as string;
    const lance = spawnSync('java', ['-cp', classes, `${paquet}.RejouerKt`, join(dossier, 'plans.jsonl')], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
    expect(lance.stderr).toBe('');
    expect(lance.status).toBe(0);
    comparer(nom, lance.stdout.trim().split('\n').filter(Boolean));
  }, 120_000);
});

const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
const DOTNET_PRESENT = spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((ligne) => /^10\./.test(ligne)) ?? false;

/** Le Program.cs d'essai : il rejoue chaque lecture de plans.jsonl (dans le dossier courant) et écrit son résultat. */
const MAIN_CS = String.raw`using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using Humalis;

static object? ValeurDe(JsonElement x) => x.ValueKind switch
{
    JsonValueKind.Null => null,
    JsonValueKind.True => true,
    JsonValueKind.False => false,
    JsonValueKind.Number => x.GetDouble(),
    JsonValueKind.String => x.GetString(),
    JsonValueKind.Array => new Liste(x.EnumerateArray().Select(ValeurDe)),
    JsonValueKind.Object when x.TryGetProperty("$decimal", out var d) => V.EnDecimal(d.GetString()),
    JsonValueKind.Object when x.TryGetProperty("$nombre", out var n) => double.TryParse(n.GetString(), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var v) ? v : double.NaN,
    JsonValueKind.Object => new Fiche(x.EnumerateObject().ToDictionary(p => p.Name, p => ValeurDe(p.Value))),
    _ => null,
};

static TableauHumalis TableauDe(JsonElement plan) => new(plan,
    plan.TryGetProperty("valeurs", out var v) ? v.EnumerateArray().Select(ValeurDe).ToList() : new List<object?>(),
    plan.TryGetProperty("source", out var s) ? TableauDe(s) : null, plan.TryGetProperty("autre", out var a) ? TableauDe(a) : null);

static string JsonDe(object? v) => v switch
{
    null => "null",
    bool b => b ? "true" : "false",
    double d => double.IsFinite(d) ? CalculsTableau.TexteNombreJs(d) : "{\"$nombre\":\"" + CalculsTableau.TexteNombreJs(d) + "\"}",
    decimal m => "{\"$decimal\":" + FichiersTableau.JsonValeur(m) + "}",
    string t => FichiersTableau.JsonTexte(t),
    IDictionary<string, object?> f => "{" + string.Join(",", f.Keys.OrderBy(k => k, StringComparer.Ordinal).Select(k => FichiersTableau.JsonTexte(k) + ":" + JsonDe(f[k]))) + "}",
    System.Collections.IEnumerable l => "[" + string.Join(",", l.Cast<object?>().Select(JsonDe)) + "]",
    _ => FichiersTableau.JsonTexte(v.ToString() ?? ""),
};

foreach (var ligne in File.ReadAllLines(args[0]).Where(l => l.Trim().Length > 0))
{
    var releve = JsonDocument.Parse(ligne).RootElement;
    var t = TableauDe(releve.GetProperty("plan"));
    var nom = releve.TryGetProperty("nom", out var n) ? n.GetString()! : "";
    try
    {
        var resultat = releve.GetProperty("action").GetString() switch
        {
            "liste" => JsonDe(t.EnListe()),
            "nombre" => CalculsTableau.TexteNombreJs(t.Nombre()),
            "colonne" => JsonDe(t.Colonne(nom)),
            "manquants" => CalculsTableau.TexteNombreJs(t.Manquants(nom)),
            "agregat" => JsonDe(t.Agregat(releve.GetProperty("operation").GetString()!, nom)),
            "fiche" => JsonDe(t.PremiereFiche()),
            "texte" => FichiersTableau.JsonTexte(t.EnTexte()),
            "ecrire" => Ecrire(t, releve.GetProperty("chemin").GetString()!),
            _ => "null",
        };
        Console.WriteLine("{\"resultat\":" + resultat + "}");
    }
    catch (ErreurHumalis e)
    {
        Console.WriteLine("{\"erreur\":" + FichiersTableau.JsonTexte(e.Message) + "}");
    }
}

static string Ecrire(TableauHumalis t, string chemin)
{
    t.Ecrire(chemin);
    return chemin.ToLowerInvariant().EndsWith(".parquet") ? "null" : FichiersTableau.JsonTexte(File.ReadAllText(chemin));
}
`;

describe.skipIf(!DOTNET_PRESENT)('l’exécuteur de repli en C#', () => {
  let executable = '';
  beforeAll(() => {
    const dossier = join(racine, 'csharp');
    mkdirSync(dossier);
    const projet = genererProjetWindows(compiler('page "accueil" :\n    titre "A"\n').application!, { nom: 'Essai', source: 'e.humalis' }).fichiers;
    writeFileSync(join(dossier, 'Rejouer.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable><TreatWarningsAsErrors>false</TreatWarningsAsErrors></PropertyGroup></Project>');
    writeFileSync(join(dossier, 'Valeurs.cs'), projet.get('Humalis/Valeurs.cs')!);
    writeFileSync(join(dossier, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n');
    writeFileSync(join(dossier, 'Tableaux.cs'), TABLEAUX_CS);
    writeFileSync(join(dossier, 'Program.cs'), MAIN_CS);
    const env = { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' };
    const construit = spawnSync(DOTNET, ['build', '-c', 'Release', '-v', 'm', '-o', 'sortie'], { cwd: dossier, encoding: 'utf8', timeout: 600_000, env });
    expect(construit.status, construit.stdout + construit.stderr).toBe(0);
    // Aucun avertissement dans le C# des tableaux.
    expect(construit.stdout).not.toMatch(/Tableaux\.cs\(\d+,\d+\): warning/);
    executable = join(dossier, 'sortie', 'Rejouer.dll');
  }, 600_000);

  it.each([...PROGRAMMES, ...Object.keys(AUTRES)])('%s : les mêmes résultats que le repli JavaScript', (nom) => {
    const dossier = dossiers.get(nom)!;
    const lance = spawnSync(DOTNET, [executable, join(dossier, 'plans.jsonl')], { cwd: dossier, encoding: 'utf8', timeout: 120_000, env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1' } });
    expect(lance.stderr).toBe('');
    expect(lance.status).toBe(0);
    comparer(nom, lance.stdout.trim().split('\n').filter(Boolean));
  }, 120_000);
});
