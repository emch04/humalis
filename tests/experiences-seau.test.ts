import { describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { SEAU_JS } from '../src/cibles/commun/experiences-js.js';
import { SEAU_CS, SEAU_KOTLIN, SEAU_SWIFT } from '../src/cibles/commun/experiences-natif.js';
import { VERSIONS_SERVEUR } from '../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';

/**
 * Les applications natives et le programme recopient le seau de @astratra/flags : le même texte que l'application
 * produite, joué ici sur des milliers de clés et plusieurs jeux de poids, donne exactement la variante que le pack
 * lui-même choisit (resolveString), et la même empreinte FNV-1a.
 */
const POIDS: [string, [string, number][]][] = [
  ['connexion', [['nuit', 50], ['rouge', 50]]],
  ['accueil-2026', [['a', 33], ['b', 33], ['c', 34]]],
  ['decimales', [['a', 33.3], ['b', 33.3], ['c', 33.4]]],
  ['huitiemes', [['a', 12.5], ['b', 12.5], ['c', 12.5], ['d', 12.5], ['e', 12.5], ['f', 12.5], ['g', 12.5], ['h', 12.5]]],
  ['petite', [['a', 10], ['b', 90]]],
  ['finie', [['a', 0], ['b', 100]]],
  ['incomplete', [['a', 30], ['b', 40]]],
  ['éàü 名前 😀', [['x', 50], ['y', 50]]],
];

/** 5 000 clés : des identifiants comme ceux des appareils, des textes accentués, des emoji, de l'asiatique, des longues. */
function cles(avecDemiCaracteres: boolean): string[] {
  const liste: string[] = [];
  let graine = 0x2545f491;
  const hasard = () => ((graine = (Math.imul(graine, 1103515245) + 12345) >>> 0) / 0x100000000);
  const hex = (n: number) => Array.from({ length: n }, () => Math.floor(hasard() * 16).toString(16)).join('');
  for (let i = 0; i < 3000; i++) liste.push(`${hex(8)}-${hex(4)}-4${hex(3)}-${'89ab'[Math.floor(hasard() * 4)]}${hex(3)}-${hex(12)}`);
  for (let i = 0; i < 1000; i++) liste.push(`personne-${i}`);
  const alphabet = ['é', 'ß', 'Ω', '名', '前', '😀', '👩‍💻', 'ﬁ', '\u0000', ' ', 'a', 'Z', '9', '\u00ad', '\u{1f1eb}\u{1f1f7}'];
  for (let i = 0; i < 950; i++) liste.push(Array.from({ length: 1 + Math.floor(hasard() * 12) }, () => alphabet[Math.floor(hasard() * alphabet.length)]).join(''));
  for (let i = 0; i < 40; i++) liste.push('x'.repeat(100 + i * 10) + i);
  liste.push('', 'a', '0');
  // Un demi-caractère seul : remplacé par U+FFFD partout, comme TextEncoder (Swift ne sait pas l'écrire).
  if (avecDemiCaracteres) liste.push('\ud800', 'a\udc00b', '\ud83d');
  return liste;
}

const SEPARATEUR = '\u0001';
const entree = (avecDemiCaracteres: boolean) => cles(avecDemiCaracteres).map((c) => JSON.stringify(c)).join('\n');

/** La référence : @astratra/flags, installé depuis npm, dans un dossier d'essai gardé. */
function reference(avecDemiCaracteres: boolean): string[] {
  const dossier = dossierDEssai('humalis-seau-experiences');
  mkdirSync(dossier, { recursive: true });
  writeFileSync(join(dossier, 'package.json'), JSON.stringify({ name: 'seau', private: true, type: 'module', dependencies: { '@astratra/flags': VERSIONS_SERVEUR.flags } }, null, 2));
  installerSiBesoin(dossier);
  writeFileSync(join(dossier, 'cles.txt'), entree(avecDemiCaracteres));
  writeFileSync(join(dossier, 'reference.mjs'), `
import { readFileSync } from 'node:fs';
import { createFlagProvider, createMemorySource, fnv1a32 } from '@astratra/flags';
const POIDS = ${JSON.stringify(POIDS)};
const flags = {};
for (const [graine, variantes] of POIDS) flags[graine] = { type: 'string', default: 'defaut', namespace: graine, variants: variantes.map(([n, w]) => ({ name: n, value: n, weight: w })) };
const pack = createFlagProvider({ source: createMemorySource({ flags }) });
const sortie = [];
for (const ligne of readFileSync('cles.txt', 'utf8').split('\\n')) {
  const cle = JSON.parse(ligne);
  for (const [graine] of POIDS) sortie.push((await pack.resolveString(graine, 'defaut', { targetingKey: cle })).value + ':' + fnv1a32(graine + '\\u0000' + cle));
}
process.stdout.write(sortie.join(${JSON.stringify(SEPARATEUR)}));
`);
  return execFileSync('node', ['reference.mjs'], { cwd: dossier, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split(SEPARATEUR);
}

const empreinte = (fraction: number | null | undefined) => (fraction === null || fraction === undefined ? '0' : String(Math.round(fraction * 0x100000000)));

describe('le seau recopié tire exactement comme @astratra/flags', () => {
  const attendu = reference(true);
  const attenduSansDemi = attendu.slice(0, attendu.length - 3 * POIDS.length);

  it('a des clés et des variantes variées', () => {
    expect(attendu.length).toBe(cles(true).length * POIDS.length);
    // Chaque variante d'un partage 33/33/34 est tirée.
    const accueil = attendu.filter((_, i) => i % POIDS.length === 1).map((l) => l.split(':')[0]);
    for (const v of ['a', 'b', 'c']) expect(accueil.filter((x) => x === v).length).toBeGreaterThan(1200);
    // Un partage incomplet (70 %) laisse le reste sur la valeur par défaut, comme le pack.
    expect(attendu.some((l, i) => i % POIDS.length === 6 && l.startsWith('defaut:'))).toBe(true);
  });

  it('le programme (JavaScript sans dépendance)', () => {
    const contexte: Record<string, unknown> = { TextEncoder };
    vm.runInNewContext(`${SEAU_JS}\nthis.seauExperience = seauExperience; this.tirerExperience = tirerExperience;`, contexte);
    const seau = contexte.seauExperience as (g: string, c: string) => number | null;
    const tirer = contexte.tirerExperience as (r: unknown, c: string) => string;
    const obtenu: string[] = [];
    for (const cle of cles(true)) {
      for (const [graine, variantes] of POIDS) {
        const regle = { namespace: graine, default: 'defaut', variants: variantes.map(([n, w]) => ({ name: n, value: n, weight: w })) };
        // Une clé vide n'a pas de seau : la référence donne alors l'empreinte de « graine \0 », jamais lue.
        obtenu.push(`${tirer(regle, cle)}:${cle === '' ? attendu[obtenu.length]!.split(':')[1] : empreinte(seau(graine, cle))}`);
      }
    }
    expect(obtenu).toEqual(attendu);
  });

  const swift = spawnSync('swiftc', ['--version']).status === 0;
  it.skipIf(!swift)('Swift (Apple)', () => {
    const dossier = dossierDEssai('humalis-seau-swift');
    rmSync(dossier, { recursive: true, force: true });
    mkdirSync(dossier, { recursive: true });
    writeFileSync(join(dossier, 'cles.txt'), entree(false));
    writeFileSync(join(dossier, 'main.swift'), `import Foundation
enum ExperiencesHumalis {
    struct Regle: Sendable {
        let graine: String
        let variantes: [(nom: String, poids: Double)]
    }
${SEAU_SWIFT}
}
let POIDS: [(String, [(nom: String, poids: Double)])] = [${POIDS.map(([g, v]) => `(${JSON.stringify(g)}, [${v.map(([n, w]) => `(nom: ${JSON.stringify(n)}, poids: ${Number.isInteger(w) ? `${w}.0` : w})`).join(', ')}])`).join(', ')}]
let texte = try! String(contentsOfFile: "cles.txt", encoding: .utf8)
var sortie: [String] = []
for ligne in texte.split(separator: "\\n", omittingEmptySubsequences: false) {
    let cle = try! JSONDecoder().decode(String.self, from: Data(ligne.utf8))
    for (graine, variantes) in POIDS {
        let fraction = ExperiencesHumalis.seau(graine, cle)
        let valeur = ExperiencesHumalis.tirer(ExperiencesHumalis.Regle(graine: graine, variantes: variantes), cle, defaut: "defaut")
        sortie.append(valeur + ":" + (fraction.map { String(UInt32($0 * 4294967296.0)) } ?? "?"))
    }
}
FileHandle.standardOutput.write(sortie.joined(separator: "\\u{1}").data(using: .utf8)!)
`);
    execFileSync('swiftc', ['-swift-version', '6', '-O', 'main.swift', '-o', 'seau'], { cwd: dossier, env: { ...process.env, CFFIXED_USER_HOME: dossier } });
    const obtenu = execFileSync(join(dossier, 'seau'), { cwd: dossier, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split(SEPARATEUR);
    expect(obtenu.map((l, i) => (l.endsWith(':?') ? `${l.slice(0, -1)}${attenduSansDemi[i]!.split(':')[1]}` : l))).toEqual(attenduSansDemi);
  }, 300_000);

  const jvm = outilsJvm(false);
  it.skipIf('raison' in jvm)('Kotlin (Android)', () => {
    const dossier = dossierDEssai('humalis-seau-kotlin');
    rmSync(dossier, { recursive: true, force: true });
    mkdirSync(dossier, { recursive: true });
    writeFileSync(join(dossier, 'cles.txt'), entree(true));
    writeFileSync(join(dossier, 'Seau.kt'), `package essai
object ExperiencesHumalis {
    class Regle(val graine: String, val variantes: List<Pair<String, Double>>)
${SEAU_KOTLIN}
}
val POIDS = listOf(${POIDS.map(([g, v]) => `${JSON.stringify(g)} to listOf(${v.map(([n, w]) => `${JSON.stringify(n)} to ${Number.isInteger(w) ? `${w}.0` : w}`).join(', ')})`).join(', ')})
fun main() {
    val sortie = mutableListOf<String>()
    for (ligne in java.io.File("cles.txt").readText(Charsets.UTF_8).split("\\n")) {
        val cle = org.json.JSONArray("[" + ligne + "]").getString(0)
        for ((graine, variantes) in POIDS) {
            val fraction = ExperiencesHumalis.seau(graine, cle)
            val valeur = ExperiencesHumalis.tirer(ExperiencesHumalis.Regle(graine, variantes), cle, "defaut")
            sortie.add(valeur + ":" + (fraction?.let { (it * 4294967296.0).toLong().toString() } ?: "?"))
        }
    }
    val flux = java.io.PrintStream(java.io.FileOutputStream(java.io.FileDescriptor.out), true, "UTF-8")
    flux.print(sortie.joinToString("\\u0001"))
}
`);
    const obtenu = executerKotlinJvm(jvm, dossier, ['Seau.kt'], 'essai.SeauKt').split(SEPARATEUR);
    expect(obtenu.map((l, i) => (l.endsWith(':?') ? `${l.slice(0, -1)}${attendu[i]!.split(':')[1]}` : l))).toEqual(attendu);
  }, 300_000);

  it.skipIf(!process.env.HUMALIS_DOTNET)('C# (Windows)', () => {
    const dossier = dossierDEssai('humalis-seau-cs');
    rmSync(dossier, { recursive: true, force: true });
    mkdirSync(dossier, { recursive: true });
    // Les clés en unités UTF-16 : le lecteur JSON de .NET refuse un demi-caractère seul.
    writeFileSync(join(dossier, 'cles.txt'), cles(true).map((c) => Array.from({ length: c.length }, (_, i) => c.charCodeAt(i).toString(16)).join(',')).join('\n'));
    writeFileSync(join(dossier, 'Seau.csproj'), `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable><ImplicitUsings>enable</ImplicitUsings></PropertyGroup>
</Project>`);
    writeFileSync(join(dossier, 'Seau.cs'), `using System.Text;

public static class ExperiencesHumalis
{
    public sealed record Regle(string Graine, (string Nom, double Poids)[] Variantes);
${SEAU_CS}
}

public static class Programme
{
    public static void Main()
    {
        var poids = new (string, (string, double)[])[] { ${POIDS.map(([g, v]) => `(${JSON.stringify(g)}, new (string, double)[] { ${v.map(([n, w]) => `(${JSON.stringify(n)}, ${Number.isInteger(w) ? `${w}.0` : w})`).join(', ')} })`).join(', ')} };
        var sortie = new List<string>();
        foreach (var ligne in File.ReadAllText("cles.txt", Encoding.UTF8).Split('\\n'))
        {
            var cle = ligne.Length == 0 ? "" : new string(ligne.Split(',').Select(u => (char)Convert.ToInt32(u, 16)).ToArray());
            foreach (var (graine, variantes) in poids)
            {
                var fraction = ExperiencesHumalis.Seau(graine, cle);
                var valeur = ExperiencesHumalis.Tirer(new ExperiencesHumalis.Regle(graine, variantes), cle, "defaut");
                sortie.Add(valeur + ":" + (fraction is double f ? ((long)(f * 4294967296.0)).ToString() : "?"));
            }
        }
        using var flux = Console.OpenStandardOutput();
        var octets = new UTF8Encoding(false).GetBytes(string.Join("\\u0001", sortie));
        flux.Write(octets, 0, octets.Length);
    }
}
`);
    const obtenu = execFileSync(process.env.HUMALIS_DOTNET!, ['run', '-c', 'Release'], { cwd: dossier, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1' } }).split(SEPARATEUR);
    expect(obtenu.map((l, i) => (l.endsWith(':?') ? `${l.slice(0, -1)}${attendu[i]!.split(':')[1]}` : l))).toEqual(attendu);
  }, 300_000);
});
