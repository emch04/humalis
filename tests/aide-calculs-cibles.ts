/**
 * Exécuter sur cette machine le code que Humalis produit pour Windows (C#, par .NET), iPhone (Swift) et Android (Kotlin,
 * par Java) : les évènements d'une page et la bibliothèque tels quels, avec les vraies enveloppes C et les vrais moteurs
 * du cache. Le même programme, joué par la cible « programme » (Node), donne le texte attendu.
 *
 * Seuls la fenêtre et son état sont remplacés : `lignes` reçoit ce que `afficher` écrirait.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { utiliseOrTools } from '../src/ri/optim.js';
import { HUMALIS_OPTIM_C, HUMALIS_OPTIM_H, preparerHighsNpm, trouverLibHighsNative } from '../src/cibles/commun/optim-natif.js';
import { HUMALIS_ORTOOLS_CLI_CPP, HUMALIS_ORTOOLS_H, preparerEnveloppeOrTools, trouverOrToolsNatif } from '../src/cibles/commun/optim-ortools-natif.js';
import { HUMALIS_SYMBOLIQUE_H, preparerEnveloppeSymEngine, trouverLibSymEngineNative, trouverSymboliqueWasm } from '../src/cibles/commun/symbolique-natif.js';
import { HUMALIS_VISION_H } from '../src/cibles/commun/vision-natif.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';

/** Un programme Humalis : ce qui précède `programme :` (types, fonctions), et son corps. */
export interface Cas {
  nom: string;
  source: string;
}

/** Ce qui manque pour jouer ces essais ici, ou `null`. Sur un Mac prêt, rien n'est sauté en silence. */
export function manqueMoteurs(): string | null {
  if (process.platform !== 'darwin') return 'les moteurs du cache sont ceux du Mac';
  if (!trouverLibHighsNative()) return 'HiGHS natif absent du cache';
  if (!trouverOrToolsNatif()) return 'OR-Tools natif absent du cache';
  if (!trouverLibSymEngineNative()) return 'SymEngine natif absent du cache';
  return null;
}
export const manqueWindows = (): string | null => (process.env.HUMALIS_DOTNET ? manqueMoteurs() : "HUMALIS_DOTNET n'est pas réglé");
export const manqueApple = (): string | null => manqueMoteurs() ?? (spawnSync('swiftc', ['--version']).status === 0 ? null : 'swiftc absent');
export const manqueAndroid = (): string | null => {
  const outils = outilsJvm(true);
  return manqueMoteurs() ?? ('raison' in outils ? outils.raison : existsSync(join(jdk(), 'include', 'jni.h')) ? null : 'jni.h absent');
};
const jdk = (): string => process.env.JAVA_HOME ?? spawnSync('/usr/libexec/java_home', { encoding: 'utf8' }).stdout.trim();

/** Vrai si le programme a besoin d'OR-Tools, refusé à la compilation sur iPhone et Android. */
export const demandeOrTools = (cas: Cas): boolean => utiliseOrTools(application(cas.source));

const application = (source: string) => {
  const r = compiler(source);
  const erreurs = r.diagnostics.filter((d) => d.gravite === 'erreur');
  if (erreurs.length > 0) throw new Error(`${erreurs.map((e) => `L${e.ligne} : ${e.message}`).join('\n')}`);
  return r.application!;
};

const ecrire = (dossier: string, fichiers: Iterable<[string, string | Buffer]>) => {
  for (const [chemin, contenu] of fichiers) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
};

const separer = (source: string): [string, string] => {
  const [avant, apres] = source.split(/^programme :\n/m) as [string, string];
  return [avant.replace(/^#.*\n/gm, '').trim(), apres.trimEnd()];
};

/** Les programmes réunis en une page : un bouton par programme. */
function page(cas: Cas[]): string {
  const avant = [...new Set(cas.map((c) => separer(c.source)[0]).filter(Boolean))];
  const evenements = cas.map((c, i) => `    bouton "Cas ${i}"\n    quand l'utilisateur clique sur "Cas ${i}" :\n${
    separer(c.source)[1].split('\n').map((l) => `    ${l.replace(/^(\s*)afficher (?!")(.*)$/, '$1ajouter "{$2}" a lignes').replace(/^(\s*)afficher (.*)$/, '$1ajouter $2 a lignes')}`).join('\n')}`);
  return `${avant.join('\n\n')}\n\npage "essai" :\n    variable lignes = []\n${evenements.join('\n')}\n`;
}

/** Les enveloppes C compilées pour cette machine : ce qu'il faut lier pour chacune. */
function bibliotheques(dossier: string): { optim: string[]; ortools: string[]; symbolique: string[] } {
  const highs = trouverLibHighsNative()!;
  const ortools = preparerEnveloppeOrTools();
  const symbolique = preparerEnveloppeSymEngine({ horsLigne: true });
  ecrire(dossier, [['c/humalis-optim.h', HUMALIS_OPTIM_H], ['c/humalis-optim.c', HUMALIS_OPTIM_C], ['c/humalis-symbolique.h', HUMALIS_SYMBOLIQUE_H], ['c/humalis-ortools.h', HUMALIS_ORTOOLS_H], ['c/humalis-ortools-json.cpp', HUMALIS_ORTOOLS_CLI_CPP]]);
  const objet = (source: string, compilateur: string, ...options: string[]) => {
    const o = join(dossier, 'c', `${source}.o`);
    execFileSync(compilateur, ['-O2', ...options, `-I${join(dossier, 'c')}`, '-c', join(dossier, 'c', source), '-o', o], { stdio: 'pipe' });
    return o;
  };
  return {
    optim: [objet('humalis-optim.c', 'cc', '-std=c11', `-I${highs.dossierInclude}`), highs.bibliotheque, '-lc++'],
    ortools: [ortools.objetWrapper, objet('humalis-ortools-json.cpp', 'c++', '-std=c++17', '-DHUMALIS_ORTOOLS_SANS_MAIN'), ...ortools.drapeauxLien],
    symbolique: [symbolique.objetWrapper, ...symbolique.drapeauxLien],
  };
}

/** Un dossier d'essai, effacé ensuite. */
function dansUnDossier<T>(nom: string, faire: (dossier: string) => T): T {
  const dossier = mkdtempSync(join(tmpdir(), `humalis-${nom}-`));
  try { return faire(dossier); } finally { if (!process.env.HUMALIS_GARDER_ESSAI) rmSync(dossier, { recursive: true, force: true }); }
}

/** Les évènements produits dans une page, un par programme : [nom, code]. */
function evenements(code: string, motif: RegExp, cas: Cas[]): [string, string][] {
  const trouves = [...code.matchAll(motif)].map((m): [string, string] => [m[1]!, m[0]]);
  if (trouves.length !== cas.length) throw new Error(`${trouves.length} évènements produits pour ${cas.length} programmes`);
  return trouves;
}

const FIN = '\u0001';
const sorties = (texte: string): string[] => texte.split(FIN).slice(0, -1).map((s) => s.trimEnd());
const reussir = (commande: string, args: string[], dossier: string, env: NodeJS.ProcessEnv = {}): string => {
  const r = spawnSync(commande, args, { cwd: dossier, encoding: 'utf8', timeout: 300_000, env: { ...process.env, ...env } });
  if (r.status !== 0) {
    const lignes = (r.stdout + r.stderr).split('\n');
    const erreurs = lignes.filter((l) => /\berror\b/i.test(l));
    throw new Error(`${commande} : ${r.status ?? r.signal}\n${(erreurs.length > 0 ? erreurs : lignes).join('\n').slice(0, 6000)}`);
  }
  return r.stdout;
};

/** iPhone : la page en Swift, les fichiers de la bibliothèque qui n'ont pas besoin de SwiftUI, et les paquets natifs. */
export function executerApple(cas: Cas[], fichiers: [string, string][] = []): string[] {
  const projet = genererProjetApple(application(page(cas)), { nom: 'essai', source: 'essai.humalis' }).fichiers;
  const code = [...projet].find(([c]) => c.endsWith('/Pages/PageEssai.swift'))![1] as string;
  const methodes = evenements(code, /^  private func (quandClique\w+)\(\)(?: async)? \{\n[\s\S]*?\n  \}\n/gm, cas);
  return dansUnDossier('apple', (dossier) => {
    const { optim, symbolique } = bibliotheques(dossier);
    // Les fonctions du programme demandent SwiftUI par habitude, sans s'en servir.
    const sources = [...projet].map(([c, t]): [string, string] => [c, c.endsWith('/Fonctions.swift') ? String(t).replace('import SwiftUI', 'import Foundation') : String(t)])
      .filter(([c, t]) => /\/Humalis\/\w+\.swift$/.test(c) && !/^import (SwiftUI|UIKit)/m.test(t) && !c.endsWith('/Configuration.swift'));
    ecrire(dossier, [...fichiers, ...sources.map(([c, t]): [string, string] => [c.split('/').pop()!, t]),
      ['modules/COptimHumalis/module.modulemap', 'module COptimHumalis { header "humalis-optim.h" export * }'], ['modules/COptimHumalis/humalis-optim.h', HUMALIS_OPTIM_H],
      ['modules/HumalisSymbolique/module.modulemap', 'module HumalisSymbolique { header "humalis-symbolique.h" export * }'], ['modules/HumalisSymbolique/humalis-symbolique.h', HUMALIS_SYMBOLIQUE_H],
      // Un refus que rien ne rattrape s'affiche : ici, il arrête le programme avec son message.
      ['main.swift', `import Foundation
@MainActor final class Messages {
  enum Genre { case info, erreur }
  static let commun = Messages()
  func afficher(_ texte: String, _ genre: Genre = .info) { fatalError(texte) }
}
@MainActor final class Essai {
  var lignes: [String] = []
${methodes.map(([, m]) => m.replace('private func', 'func')).join('\n')}
}
let essai = Essai()
switch CommandLine.arguments[1] {
${methodes.map(([nom], i) => `case "${i}": await essai.${nom}()`).join('\n')}
default: break
}
print(essai.lignes.joined(separator: "\\n"))
`]]);
    reussir('swiftc', ['-swift-version', '6', '-Onone', '-Xcc', '-DACCELERATE_NEW_LAPACK', '-I', 'modules/COptimHumalis', '-I', 'modules/HumalisSymbolique', ...sources.map(([c]) => c.split('/').pop()!), 'main.swift',
      ...optim, ...symbolique, '-o', 'essai'], dossier);
    // Un processus par programme : une erreur que le programme ne rattrape pas arrête l'application.
    return cas.map((_, i) => {
      const r = spawnSync(join(dossier, 'essai'), [String(i)], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      return r.status === 0 ? r.stdout.trimEnd() : `ARRÊT : ${r.stderr.trim().split('\n')[0]}`;
    });
  });
}

/** Android : la page en Kotlin, les fichiers de la bibliothèque sans Android ni Compose, et les ponts JNI produits. */
export function executerAndroid(cas: Cas[], fichiers: [string, string][] = []): string[] {
  const projet = genererProjetAndroid(application(page(cas)), { nom: 'essai', source: 'essai.humalis' }).fichiers;
  const code = [...projet].find(([c]) => c.endsWith('/PageEssai.kt'))![1] as string;
  const paquet = /^package (\S+)/m.exec(code)![1]!;
  const methodes = evenements(code, /^    suspend fun (quandClique\w+)\(\) \{\n[\s\S]*?\n    \}\n/gm, cas);
  return dansUnDossier('android', (dossier) => {
    const { optim, symbolique } = bibliotheques(dossier);
    const inclusions = [`-I${jdk()}/include`, `-I${jdk()}/include/darwin`, `-I${dossier}/c`];
    for (const [nom, liens] of [['optim', optim], ['symbolique', symbolique]] as const) {
      const pont = [...projet].find(([c]) => c.endsWith(`/cpp/${nom}/pont_jni.cpp`));
      if (!pont) continue;
      ecrire(dossier, [[`c/pont-${nom}.cpp`, pont[1] as string]]);
      reussir('c++', ['-std=c++17', '-O1', '-dynamiclib', ...inclusions, `c/pont-${nom}.cpp`, ...liens, '-o', `lib${nom}_humalis.dylib`], dossier);
    }
    const sources = [...projet].filter(([c, t]) => /\/java\/.*\.kt$/.test(c) && !/(PageEssai|Lectures|EtatsPrets)\.kt$/.test(c) && !/^import androidx?\./m.test(t as string));
    ecrire(dossier, [...fichiers, ...sources.map(([c, t]): [string, string] => [c.split('/').pop()!, t as string]), ['Essai.kt', `package ${paquet}
object Messages { fun afficher(texte: String, genre: String = "info") { throw Exception(texte) } }
// Une valeur illisible arrête l'action : ici, elle arrête l'essai.
inline fun actionHumalis(faire: () -> Unit) = faire()
class Essai {
    var lignes: Any? = listOf<Any?>()
${methodes.map(([, m]) => m).join('\n')}
}
fun main() = kotlinx.coroutines.runBlocking {
    System.setOut(java.io.PrintStream(java.io.FileOutputStream(java.io.FileDescriptor.out), true, "UTF-8"))
    for (jouer in listOf<suspend (Essai) -> Unit>(${methodes.map(([nom]) => `{ it.${nom}() }`).join(', ')})) {
        val e = Essai()
        try { jouer(e) } catch (x: Exception) { e.lignes = liste(e.lignes) + listOf("ERREUR : " + x.message) }
        print(liste(e.lignes).joinToString("\\n") { texte(it) } + "\\u0001")
    }
}
`]]);
    const avant = process.env.JAVA_TOOL_OPTIONS;
    process.env.JAVA_TOOL_OPTIONS = `-Djava.library.path=${dossier}`;
    try {
      return sorties(executerKotlinJvm(outilsJvm(true), dossier, [...sources.map(([c]) => c.split('/').pop()!), 'Essai.kt'], `${paquet}.EssaiKt`));
    } finally {
      if (avant === undefined) delete process.env.JAVA_TOOL_OPTIONS; else process.env.JAVA_TOOL_OPTIONS = avant;
    }
  });
}

/** La sortie de chaque programme sur Windows (le C# produit) : ses lignes, ou « ERREUR : … ». `fichiers` : posés dans le dossier courant. */
export function executerWindows(cas: Cas[], fichiers: [string, string][] = []): string[] {
  const projet = genererProjetWindows(application(page(cas)), { nom: 'essai', source: 'essai.humalis' }).fichiers;
  const code = projet.get('Pages/PageEssai.cs') as string;
  const methodes = evenements(code, /^    private async Task (QuandClique\w+)\(\)\n    \{\n[\s\S]*?\n    \}\n/gm, cas);
  return dansUnDossier('windows', (dossier) => {
    // Sous le nom que cherche chaque [DllImport].
    for (const [nom, liens] of Object.entries(bibliotheques(dossier))) reussir('c++', ['-dynamiclib', '-o', `humalis-${nom}.dylib`, ...liens], dossier);
    for (const nom of ['Valeurs', 'Optim', 'Symbolique', 'Fonctions', 'Taches']) {
      const cs = projet.get(`Humalis/${nom}.cs`);
      if (cs) writeFileSync(join(dossier, `${nom}.cs`), cs as string);
    }
    ecrire(dossier, [...fichiers, ['Essai.csproj', `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable><AllowUnsafeBlocks>true</AllowUnsafeBlocks><EnableDefaultCompileItems>false</EnableDefaultCompileItems></PropertyGroup>
  <ItemGroup><Compile Include="*.cs" /><None Include="*.dylib" CopyToOutputDirectory="PreserveNewest" /></ItemGroup>
</Project>`], ['Langues.cs', 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n'], ['Essai.cs', `using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Humalis;

public static class Messages { public static void Afficher(string texte, string genre = "info") => throw new Exception(texte); }
public sealed class Signal { public object? Valeur = new Liste(); public void Ecrire(object? v) => Valeur = v; }
public sealed class Essai
{
    private readonly Signal lignes = new();
${methodes.map(([, m]) => m.replace(/^#line.*\n/gm, '')).join('\n')}
    public static async Task Main()
    {
        Console.OutputEncoding = new System.Text.UTF8Encoding(false);
        foreach (var jouer in new Func<Essai, Task>[] { ${methodes.map(([nom]) => `e => e.${nom}()`).join(', ')} })
        {
            var e = new Essai();
            try { await jouer(e); } catch (Exception x) { e.lignes.Ecrire(V.Ajouter(e.lignes.Valeur, "ERREUR : " + x.Message)); }
            Console.Write(string.Join("\\n", V.L(e.lignes.Valeur).Select(V.T)) + "\\u0001");
        }
    }
}
`]]);
    return sorties(reussir(process.env.HUMALIS_DOTNET!, ['run', '--project', dossier], dossier, { DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1' }));
  });
}

/** La sortie du même programme sur la cible de référence : Node. */
export function executerReference(cas: Cas, fichiers: [string, string][] = []): string {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-reference-'));
  try {
    ecrire(dossier, genererProgramme(application(cas.source), { nom: 'essai', source: 'essai.humalis' }) as Map<string, string>);
    ecrire(dossier, fichiers);
    const highs = preparerHighsNpm({ horsLigne: true });
    const symbolique = trouverSymboliqueWasm();
    ecrire(dossier, [['highs/highs.mjs', readFileSync(highs.mjs)], ['highs/highs.wasm', readFileSync(highs.wasm)]]);
    if (symbolique) ecrire(dossier, [['symbolique/humalis-symbolique.mjs', readFileSync(symbolique.mjs)], ['symbolique/humalis-symbolique.wasm', readFileSync(symbolique.wasm)]]);
    const r = spawnSync(process.execPath, [join(dossier, 'programme.mjs')], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env: { ...process.env, HUMALIS_ORTOOLS_CLI: preparerEnveloppeOrTools().binaireCli } });
    if (r.status !== 0) throw new Error(r.stdout + r.stderr);
    return r.stdout.trimEnd();
  } finally {
    if (existsSync(dossier)) rmSync(dossier, { recursive: true, force: true });
  }
}

/** Compile en entier, SwiftUI compris, l'application iPhone d'une page de vision ; rend les erreurs du compilateur. */
export function compilerApple(source: string): string[] {
  const projet = genererProjetApple(application(source), { nom: 'essai', source: 'essai.humalis' }).fichiers;
  return dansUnDossier('apple-entier', (dossier) => {
    const sources = [...projet].filter(([c]) => c.endsWith('.swift') && !c.startsWith('VisionHumalis/') && !c.endsWith('Package.swift'));
    ecrire(dossier, [...sources.map(([c, t]): [string, string] => [c, String(t)]), ['vision/humalis-vision.h', HUMALIS_VISION_H], ['vision/module.modulemap', 'module CVisionHumalis { header "humalis-vision.h" export * }']]);
    const r = spawnSync('swiftc', ['-typecheck', '-swift-version', '6', '-parse-as-library', '-Xcc', '-DACCELERATE_NEW_LAPACK', '-I', 'vision', ...sources.map(([c]) => c)], { cwd: dossier, encoding: 'utf8', timeout: 300_000 });
    return r.status === 0 ? [] : r.stderr.split('\n').filter((l) => /\berror:/.test(l)).slice(0, 20);
  });
}

/** Compile les évènements d'une page Android et la bibliothèque sans Compose ; les quelques types d'Android employés sont remplacés. */
export function compilerAndroid(source: string): string[] {
  const projet = genererProjetAndroid(application(source), { nom: 'essai', source: 'essai.humalis' }).fichiers;
  const code = [...projet].find(([c]) => c.endsWith('/PageEssai.kt'))![1] as string;
  const paquet = /^package (\S+)/m.exec(code)![1]!;
  const etats = [...code.matchAll(/^    var (\w+) by (?:remember|garder) \{ mutableStateOf<Any\?>\(.*\) \}$/gm)].map((m) => `    var ${m[1]}: Any? = null`);
  const methodes = [...code.matchAll(/^    suspend fun quandClique\w+\(\) \{\n[\s\S]*?\n    \}\n/gm)].map((m) => m[0]);
  if (methodes.length === 0) throw new Error('aucun évènement produit');
  return dansUnDossier('android-entier', (dossier) => {
    const sources = [...projet].filter(([c, t]) => /\/java\/.*\.kt$/.test(c) && !/(PageEssai|EtatsPrets)\.kt$/.test(c) && !/^import androidx?\.(?!net\.Uri)/m.test(String(t)));
    ecrire(dossier, [...sources.map(([c, t]): [string, string] => [c.split('/').pop()!, String(t)]), ['Uri.kt', 'package android.net\nclass Uri { companion object { fun parse(t: String) = Uri() } }\n'],
      ['Contexte.kt', `package ${paquet}
class Contexte {
    val cacheDir = java.io.File(".")
    val filesDir = java.io.File(".")
    val assets = Biens()
    val contentResolver = Fournisseur()
}
class Biens { fun open(nom: String): java.io.InputStream = java.io.File(nom).inputStream() }
class Fournisseur { fun openInputStream(u: android.net.Uri): java.io.InputStream? = null }
object Appli { lateinit var contexte: Contexte }
object Messages { fun afficher(texte: String, genre: String = "info") = println("$genre : $texte") }
inline fun actionHumalis(faire: () -> Unit) = faire()
`],
      ['Essai.kt', `package ${paquet}\nclass Essai {\n${etats.join('\n')}\n${methodes.join('\n')}\n}\nfun main() { println("compilé") }\n`]]);
    try {
      return executerKotlinJvm(outilsJvm(true), dossier, [...sources.map(([c]) => c.split('/').pop()!), 'Uri.kt', 'Contexte.kt', 'Essai.kt'], `${paquet}.EssaiKt`).trim() === 'compilé' ? [] : ['rien'];
    } catch (e) {
      return String(e).split('\n').filter((l) => /error:/.test(l)).slice(0, 20).concat(String(e).slice(0, 300));
    }
  });
}
