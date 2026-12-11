// Le nombre entier natif en Kotlin et en C#, comme en Swift : « (nombre entier) » et « rend nombre entier » deviennent
// des entiers de 64 bits (Long, long) dans le code produit ; « + », « - », « * », « quotient » et « reste » entre
// entiers restent des entiers exacts, un dépassement est une erreur en français ; celui qui appelle convertit (une
// virgule est une erreur qui nomme la fonction) ; l'affichage, l'égalité, la comparaison et le JSON lisent un Long.
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

const source = readFileSync(new URL('../exemples/entiers.humalis', import.meta.url), 'utf8');
const application = () => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};
const fichiers = (m: Map<string, string>, fin: string) => [...m].filter(([nom]) => nom.endsWith(fin)).map(([, texte]) => texte).join('\n');

describe('le nombre entier natif en Kotlin', () => {
  const projet = genererProjetAndroid(application(), { nom: 'e', source: 'e.humalis' });
  const fonctions = fichiers(projet.fichiers, 'Fonctions.kt');
  const page = fichiers(projet.fichiers, 'PageAccueil.kt');
  const bibliotheque = [...projet.fichiers.values()].join('\n');

  it('les paramètres et les retours « nombre entier » sont des Long', () => {
    expect(projet.diagnostics).toEqual([]);
    expect(fonctions).toContain('fun factorielle(n: Long): Long {');
    expect(fonctions).toContain('fun sommeDe(l: List<Long>): Long {');
    expect(fonctions).toContain('fun rangDe(l: Any?, position: Long): Any? {');
    expect(fonctions).toContain('fun moitie(n: Long): Any? {');
    // La vérification a lieu chez celui qui appelle : plus aucune à l'entrée.
    expect(fonctions).not.toMatch(/^\s+entierHumalis\(/m);
  });

  it('« + », « - », « * », quotient et reste entre entiers restent des Long ; « / » donne un nombre à virgule', () => {
    expect(fonctions).toContain('if ((n <= 1L)) {');
    expect(fonctions).toContain('return foisEntierHumalis(n, factorielle(moinsEntierHumalis(n, 1)))');
    expect(fonctions).toContain('return (n.toDouble() / 2.0)');
    expect(fonctions).toContain('return quotientEntierHumalis(n, taille)');
    expect(fonctions).toContain('return resteEntierHumalis(n, taille)');
    expect(fonctions).toContain('return entierHumalis(total, "la fonction « somme_jusqua » (rend nombre entier)")');
    expect(page).toContain('plusEntierHumalis(puissanceDeDeux(53), 1)');
    expect(page).toContain('foisEntierHumalis(puissanceDeDeux(62), 4)');
  });

  it('celui qui appelle convertit : un nombre écrit tel quel, sinon vérifié avec le nom de la fonction', () => {
    expect(page).toContain('factorielle(10)');
    expect(page).toContain('factorielle(entierHumalis(saisie, "la fonction « factorielle » (n)"))');
    expect(page).toContain('sommeDe(listOf<Long>(1, 2, 3))');
    expect(page).toContain('rangDe(jours(), 2)');
  });

  it('la bibliothèque calcule en Long, dit le dépassement en français et écrit un Long exactement', () => {
    expect(bibliotheque).toContain('fun entierHumalis(v: Any?, ou: String): Long {');
    expect(bibliotheque).toContain('fun foisEntierHumalis(a: Long, b: Long): Long');
    expect(bibliotheque).toContain('Math.multiplyExact(a, b)');
    expect(bibliotheque).toContain('le résultat dépasse le plus grand nombre entier (9 223 372 036 854 775 807)');
    expect(bibliotheque).toContain('fun formaterNombre(valeur: Long, langue: String = "fr"): String');
    expect(bibliotheque).toContain('a is Long && b is Long -> a == b');
  });
});

describe('le nombre entier natif en C#', () => {
  const projet = genererProjetWindows(application(), { nom: 'e', source: 'e.humalis' });
  const fonctions = fichiers(projet.fichiers, 'Fonctions.cs');
  const page = fichiers(projet.fichiers, 'PageAccueil.cs');
  const bibliotheque = fichiers(projet.fichiers, 'Valeurs.cs');

  it('les paramètres et les retours « nombre entier » sont des long', () => {
    expect(projet.diagnostics).toEqual([]);
    expect(fonctions).toContain('public static long Factorielle(long n)');
    expect(fonctions).toContain('public static object? RangDe(object? l, long position)');
    expect(fonctions).toContain('public static object? Moitie(long n)');
    expect(fonctions).not.toMatch(/^\s+V\.Entier\(/m);
  });

  it('« + », « - », « * », quotient et reste entre entiers restent des long', () => {
    expect(fonctions).toContain('if ((n <= 1))');
    expect(fonctions).toContain('return V.FoisEntier(n, Fonctions.Factorielle(V.MoinsEntier(n, 1)));');
    expect(fonctions).toContain('return V.QuotientEntier(n, taille);');
    expect(fonctions).toContain('return V.ResteEntier(n, taille);');
    expect(fonctions).toContain('return V.Entier(total, "la fonction « somme_jusqua » (rend nombre entier)");');
    expect(page).toContain('V.PlusEntier(Fonctions.PuissanceDeDeux(53), 1)');
  });

  it('celui qui appelle convertit', () => {
    expect(page).toContain('Fonctions.Factorielle(10)');
    expect(page).toContain('Fonctions.Factorielle(V.Entier(saisie.Lire(), "la fonction « factorielle » (n)"))');
    expect(page).toContain('Fonctions.SommeDe(V.ListeDe(1L, 2L, 3L))');
  });

  it('la bibliothèque calcule en long et dit le dépassement en français', () => {
    expect(bibliotheque).toContain('public static long Entier(object? v, string ou)');
    expect(bibliotheque).toContain('public static long FoisEntier(long a, long b)');
    expect(bibliotheque).toContain('le résultat dépasse le plus grand nombre entier (9 223 372 036 854 775 807)');
    expect(bibliotheque).toContain('if (a is long ea && b is long eb) return ea == eb;');
  });
});

describe('le nombre entier natif en Swift, aligné', () => {
  it('quotient et reste entre entiers restent des Int ; un calcul de page entier est un Int', () => {
    const projet = genererProjetApple(application(), { nom: 'e', source: 'e.humalis' });
    const tout = [...projet.fichiers.values()].join('\n');
    expect(tout).toContain('return (try quotientEntierHumalisEssai(n, taille))');
    expect(tout).toContain('private var auDela: Int { plusEntierHumalis(puissanceDeDeux(n: 53), 1) }');
    expect(tout).toContain('func formaterNombre(_ valeur: Int');
  });
});

// ─── Exécutés pour de vrai : dotnet, et le compilateur Kotlin du cache de Gradle sur la JVM ─────────────────────────

const essaisCommuns = (langage: 'cs' | 'kt') => {
  const fin = langage === 'cs' ? ';' : '';
  const L = 'L';
  const f = (nom: string) => (langage === 'cs' ? `Fonctions.${nom[0].toUpperCase()}${nom.slice(1)}` : nom);
  const v = (cs: string, kt: string) => (langage === 'cs' ? cs : kt);
  return [
    [`${f('factorielle')}(20) == 2432902008176640000${L}`, '20! exact'],
    [`Sans(${v('V.Nombre(V.PlusEntier(Fonctions.PuissanceDeDeux(53), 1))', 'formaterNombre(plusEntierHumalis(puissanceDeDeux(53), 1) as Any?)')}) == "9 007 199 254 740 993"`, 'au-delà de 2⁵³, chaque chiffre exact'],
    // Une valeur sans type connu s'écrit comme sur le web (String(x) : sans espaces) ; « {n} » d'un entier typé passe par formaterNombre (ci-dessus).
    [`${v('V.T(9007199254740993L)', 'texte(9007199254740993L)')} == "9007199254740993"`, 'le texte brut d’un entier, chaque chiffre exact'],
    [`Erreur(${v('() => Fonctions.Factorielle(21)', '{ factorielle(21) }')}) == "« * » : le résultat dépasse le plus grand nombre entier (9 223 372 036 854 775 807)."`, 'le dépassement dit en français'],
    [`Erreur(${v('() => V.Entier(2.5, "la fonction « factorielle » (n)")', '{ entierHumalis(2.5, "la fonction « factorielle » (n)") }')}) == "la fonction « factorielle » (n) attend un nombre entier ; 2.5 n\'en est pas un."`, 'une virgule refusée, la fonction nommée'],
    [`${f('paquetsDe')}(-7, 2) == -3${L} && ${f('restantsDe')}(-7, 2) == -1${L}`, 'quotient vers zéro, reste du signe de a'],
    [`Erreur(${v('() => Fonctions.PaquetsDe(1, 0)', '{ paquetsDe(1, 0) }')}).${v('Contains', 'contains')}("on ne divise pas par zéro")`, 'division par zéro'],
    [`${f('sommeDe')}(${v('V.ListeEntiers(V.ListeDe(1d, 2d, 3d), "l")', 'listeEntiersHumalis(listOf<Any?>(1.0, 2.0, 3.0), "l")')}) == 6${L}`, 'une liste d’entiers'],
    [`!${v('V.Egal', 'egal')}(9007199254740993L, 9007199254740992L) && ${v('V.Comparer', 'comparer')}(9007199254740993L, 9007199254740992L) > 0`, 'égalité et comparaison exactes'],
    [`${v('V.Egal(3L, 3d)', 'egal(3L, 3.0)')}`, 'un entier égale le même nombre à virgule'],
    [`${v('V.EcrireJson(V.ListeDe(9007199254740993L, 2.5))', 'enJsonHumalis(listOf<Any?>(9007199254740993L, 2.5))')} == "[9007199254740993,2.5]"`, 'le JSON écrit l’entier exact'],
    [`${v('!V.B(0L) && V.B(3L)', '!vrai(0L) && vrai(3L)')}`, 'vrai ou faux d’un entier'],
    [`Sans(${v('V.Nombre(Fonctions.Moitie(7))', 'formaterNombre(moitie(7))')}) == "3,5"`, '« / » donne un nombre à virgule'],
    [`${f('sommeJusqua')}(100) == 5050${L}`, 'somme jusqu’à 100'],
  ].map(([condition, objet]) => `Verifier(${condition}, ${JSON.stringify(objet)})${fin}`).join('\n');
};

const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
const dotnetDisponible = () => spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((ligne) => /^10\./.test(ligne)) ?? false;

it.skipIf(!dotnetDisponible())('C# exécute les entiers produits : exacts, dépassement, conversions, JSON', () => {
  const projet = genererProjetWindows(application(), { nom: 'e', source: 'e.humalis' });
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-entiers-cs-'));
  try {
    writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
    writeFileSync(join(dossier, 'Valeurs.cs'), fichiers(projet.fichiers, 'Humalis/Valeurs.cs'));
    writeFileSync(join(dossier, 'Fonctions.cs'), fichiers(projet.fichiers, 'Humalis/Fonctions.cs'));
    writeFileSync(join(dossier, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n');
    writeFileSync(join(dossier, 'Program.cs'), `using System;
using Humalis;
void Verifier(bool vrai, string objet) { if (!vrai) throw new Exception("Échec : " + objet); }
string Erreur(Action action) { try { action(); } catch (Exception e) { return e.Message; } return "aucune erreur"; }
string Sans(string s) => s.Replace('\\u202f', ' ').Replace('\\u00a0', ' ');
${essaisCommuns('cs')}
Console.WriteLine("entiers C# vérifiés");
`);
    const execution = spawnSync(DOTNET, ['run', '-v', 'q'], { cwd: dossier, encoding: 'utf8', timeout: 120_000, env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' } });
    expect(execution.status, execution.stdout + execution.stderr).toBe(0);
    expect(execution.stdout.trim().split('\n').at(-1)).toBe('entiers C# vérifiés');
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}, 150_000);

/** Le compilateur Kotlin que Gradle a déjà téléchargé (aucun téléchargement ici) : ses jars, et ceux de kotlin-stdlib et org.json. */
function kotlinDuCacheGradle(): { compilateur: string; stdlib: string; json: string } | undefined {
  const racine = join(process.env.GRADLE_USER_HOME ?? join(homedir(), '.gradle'), 'caches', 'modules-2', 'files-2.1');
  const trouver = (groupe: string, artefact: string, motif: RegExp): string | undefined => {
    const dossier = join(racine, groupe, artefact);
    if (!existsSync(dossier)) return undefined;
    const versions = readdirSync(dossier).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).reverse();
    for (const version of versions) {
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
    const dossier = join(racine, 'org.jetbrains.kotlin', artefact, version);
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

it.skipIf(!KOTLIN)('Kotlin exécute les entiers produits sur la JVM : exacts, dépassement, conversions, JSON', () => {
  const projet = genererProjetAndroid(application(), { nom: 'e', source: 'e.humalis' });
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-entiers-kt-'));
  try {
    for (const nom of ['Valeurs.kt', 'Formats.kt', 'Fonctions.kt']) writeFileSync(join(dossier, nom), fichiers(projet.fichiers, `/${nom}`));
    const paquet = fichiers(projet.fichiers, '/Fonctions.kt').match(/^package (.+)$/m)![1];
    writeFileSync(join(dossier, 'Essai.kt'), `package ${paquet}
fun Verifier(vrai: Boolean, objet: String) { if (!vrai) throw IllegalStateException("Échec : $objet") }
fun Erreur(action: () -> Unit): String = try { action(); "aucune erreur" } catch (e: Exception) { e.message ?: "" }
fun Sans(s: String) = s.replace('\\u202f', ' ').replace('\\u00a0', ' ')
fun main() {
${essaisCommuns('kt')}
    println("entiers Kotlin vérifiés")
}
`);
    const commun = { cwd: dossier, encoding: 'utf8' as const, timeout: 120_000, env: { ...process.env, TMPDIR: dossier } };
    const compilation = spawnSync('java', ['-cp', KOTLIN!.compilateur, 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-stdlib', '-no-reflect',
      '-cp', [KOTLIN!.stdlib, KOTLIN!.json].join(delimiter), '-d', 'essai.jar', 'Valeurs.kt', 'Formats.kt', 'Fonctions.kt', 'Essai.kt'], commun);
    expect(compilation.status, compilation.stderr).toBe(0);
    const execution = spawnSync('java', ['-cp', ['essai.jar', KOTLIN!.stdlib, KOTLIN!.json].join(delimiter), `${paquet}.EssaiKt`], commun);
    expect(execution.status, execution.stderr).toBe(0);
    expect(execution.stdout.trim()).toBe('entiers Kotlin vérifiés');
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}, 150_000);
