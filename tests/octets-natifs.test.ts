// « entier de » sur de vrais octets, dans les cibles Apple, Android et Windows : seulement les 1 à 6 octets demandés sont
// lus. Avant, chaque appel recopiait tous les octets en liste : lire un fichier binaire entier était quadratique (même
// défaut corrigé en C et en web, essai dans cible-c.test.ts). Chaque cible est compilée et lancée pour de vrai quand son
// outil est là : le compilateur Kotlin du cache de Gradle, swiftc, dotnet.
import { it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

const SOURCE = [
  'fonction lire avec brut (octets) :',
  "    rendre entier de brut 1 a 4, poids faible d'abord",
  '',
  'page "accueil" :',
  '    titre "Octets"',
  '',
].join('\n');
const application = () => {
  const r = compiler(SOURCE);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};
const fichier = (fichiers: Map<string, string>, fin: string) => [...fichiers].find(([chemin]) => chemin.endsWith(fin))![1];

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

it.skipIf(!KOTLIN)('Kotlin : « entier de » lit des octets sur place (justesse, erreur, un million de lectures dans 4 Mo)', () => {
  const projet = genererProjetAndroid(application(), { nom: 'o', source: 'o.humalis' });
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-octets-kt-'));
  try {
    for (const nom of ['Valeurs.kt', 'Formats.kt', 'Fonctions.kt']) writeFileSync(join(dossier, nom), fichier(projet.fichiers, `/${nom}`));
    const paquet = fichier(projet.fichiers, '/Fonctions.kt').match(/^package (.+)$/m)![1];
    writeFileSync(join(dossier, 'Essai.kt'), `package ${paquet}
fun main() {
    check(entierDeOctetsHumalis(byteArrayOf(0x61, 0x62, 0x63, 0x64), 1.0, 4.0, false, false) == 1684234849.0) { "poids faible" }
    check(entierDeOctetsHumalis(byteArrayOf(0x61, 0x62, 0x63, 0x64), 1.0, 2.0, true, false) == 24930.0) { "poids fort" }
    check(entierDeOctetsHumalis(byteArrayOf(0xFF.toByte(), 0xFE.toByte()), 1.0, 2.0, true, true) == -2.0) { "signe" }
    check(entierDeOctetsHumalis(listOf<Any?>(1.0, 2.0), 1.0, 2.0, true, false) == 258.0) { "liste de nombres" }
    val erreur = try { entierDeOctetsHumalis(byteArrayOf(1, 2), 2.0, 3.0, true, false); "aucune" } catch (e: Exception) { e.message ?: "" }
    check(erreur.contains("positions 1 à 2")) { erreur }
    val brut = ByteArray(4_000_000) { (it * 7).toByte() }
    val debut = System.nanoTime()
    var somme = 0.0
    for (i in 0 until 1_000_000) somme += entierDeOctetsHumalis(brut, (4 * i + 1).toDouble(), (4 * i + 4).toDouble(), false, false)
    val ms = (System.nanoTime() - debut) / 1e6
    check(somme > 0 && ms < 5000) { "un million de lectures : \${ms} ms" }
    println("octets Kotlin vérifiés")
}
`);
    const commun = { cwd: dossier, encoding: 'utf8' as const, timeout: 120_000, env: { ...process.env, TMPDIR: dossier } };
    const compilation = spawnSync('java', ['-cp', KOTLIN!.compilateur, 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-stdlib', '-no-reflect',
      '-cp', [KOTLIN!.stdlib, KOTLIN!.json].join(delimiter), '-d', 'essai.jar', 'Valeurs.kt', 'Formats.kt', 'Fonctions.kt', 'Essai.kt'], commun);
    expect(compilation.status, compilation.stderr).toBe(0);
    const execution = spawnSync('java', ['-cp', ['essai.jar', KOTLIN!.stdlib, KOTLIN!.json].join(delimiter), `${paquet}.EssaiKt`], commun);
    expect(execution.status, execution.stderr).toBe(0);
    expect(execution.stdout.trim()).toBe('octets Kotlin vérifiés');
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}, 150_000);

const SWIFT = spawnSync('swiftc', ['--version'], { encoding: 'utf8' }).status === 0;

it.skipIf(!SWIFT)('Swift : le code produit appelle « entier de » sur les octets eux-mêmes, et la fonction lit sur place', () => {
  const projet = genererProjetApple(application(), { nom: 'o', source: 'o.humalis' });
  expect(fichier(projet.fichiers, '/Fonctions.swift')).toMatch(/entierDeOctetsHumalis\(octets: brut\.donnees,/);
  // Les deux formes de la fonction, telles que la bibliothèque produite les écrit, compilées seules avec ce qu'elles emploient.
  const valeurs = fichier(projet.fichiers, '/Valeurs.swift');
  const formes = [...valeurs.matchAll(/^func entierDeOctetsHumalis\([\s\S]*?^}$/gm)].map((m) => m[0]);
  expect(formes).toHaveLength(2);
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-octets-swift-'));
  try {
    writeFileSync(join(dossier, 'main.swift'), `import Foundation
func formaterNombre(_ n: Double) -> String { String(Int(n)) }
${formes.join('\n')}
precondition(entierDeOctetsHumalis(octets: Data([0x61, 0x62, 0x63, 0x64]), 1, 4, false, false) == 1684234849, "poids faible")
precondition(entierDeOctetsHumalis(octets: Data([0x61, 0x62, 0x63, 0x64]).dropFirst(), 1, 2, true, false) == 25187, "tranche de Data")
precondition(entierDeOctetsHumalis(octets: Data([0xFF, 0xFE]), 1, 2, true, true) == -2, "signe")
precondition(entierDeOctetsHumalis([1, 2], 1, 2, true, false) == 258, "liste de nombres")
let brut = Data((0..<4_000_000).map { UInt8(truncatingIfNeeded: $0 * 7) })
let debut = Date()
var somme = 0.0
for i in 0..<1_000_000 { somme += entierDeOctetsHumalis(octets: brut, Double(4 * i + 1), Double(4 * i + 4), false, false) }
precondition(somme > 0 && Date().timeIntervalSince(debut) < 5, "un million de lectures")
print("octets Swift vérifiés")
`);
    const compilation = spawnSync('swiftc', ['-O', '-o', 'essai', 'main.swift'], { cwd: dossier, encoding: 'utf8', timeout: 180_000 });
    expect(compilation.status, compilation.stderr).toBe(0);
    const execution = spawnSync(join(dossier, 'essai'), [], { encoding: 'utf8', timeout: 60_000 });
    expect(execution.status, execution.stderr).toBe(0);
    expect(execution.stdout.trim()).toBe('octets Swift vérifiés');
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}, 240_000);

const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
const dotnetDisponible = () => spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((ligne) => /^10\./.test(ligne)) ?? false;

it.skipIf(!dotnetDisponible())('C# : « entier de » lit des octets sur place (justesse, erreur, un million de lectures dans 4 Mo)', () => {
  const projet = genererProjetWindows(application(), { nom: 'o', source: 'o.humalis' });
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-octets-cs-'));
  try {
    writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
    writeFileSync(join(dossier, 'Valeurs.cs'), fichier(projet.fichiers, 'Humalis/Valeurs.cs'));
    writeFileSync(join(dossier, 'Fonctions.cs'), fichier(projet.fichiers, 'Humalis/Fonctions.cs'));
    writeFileSync(join(dossier, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n');
    writeFileSync(join(dossier, 'Program.cs'), `using System;
using Humalis;
void Verifier(bool vrai, string objet) { if (!vrai) throw new Exception("Échec : " + objet); }
Verifier(V.EntierDeOctets(new byte[] { 0x61, 0x62, 0x63, 0x64 }, 1d, 4d, false, false) == 1684234849, "poids faible");
Verifier(V.EntierDeOctets(new byte[] { 0xFF, 0xFE }, 1d, 2d, true, true) == -2, "signe");
string erreur; try { V.EntierDeOctets(new byte[] { 1, 2 }, 2d, 3d, true, false); erreur = "aucune"; } catch (Exception e) { erreur = e.Message; }
Verifier(erreur.Contains("positions 1 à 2"), erreur);
var brut = new byte[4_000_000]; for (var i = 0; i < brut.Length; i++) brut[i] = (byte)(i * 7);
var chrono = System.Diagnostics.Stopwatch.StartNew(); double somme = 0;
for (var i = 0; i < 1_000_000; i++) somme += V.EntierDeOctets(brut, (double)(4 * i + 1), (double)(4 * i + 4), false, false);
Verifier(somme > 0 && chrono.ElapsedMilliseconds < 5000, "un million de lectures");
Console.WriteLine("octets C# vérifiés");
`);
    const execution = spawnSync(DOTNET, ['run', '-v', 'q'], { cwd: dossier, encoding: 'utf8', timeout: 120_000, env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' } });
    expect(execution.status, execution.stdout + execution.stderr).toBe(0);
    expect(execution.stdout.trim().split('\n').at(-1)).toBe('octets C# vérifiés');
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}, 150_000);
