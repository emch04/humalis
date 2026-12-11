import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { outilsJvm } from './aide-kotlin-jvm.js';
import { programme } from './analyse/aide.js';

const CAS = [
  [1e-13, '1e-13'],
  [2.5e-7, '2.5e-7'],
  [1e-6, '0.000001'],
  [1e20, '100000000000000000000'],
  [1e21, '1e+21'],
  [Number.MAX_VALUE, '1.7976931348623157e+308'],
  [Number.MIN_VALUE, '5e-324'],
  [123456789012345680000, '123456789012345680000'],
  [0.1, '0.1'],
  [-1e-9, '-1e-9'],
  [2 ** -1017, '7.120236347223045e-307'],
  [2 ** 89, '6.189700196426902e+26'],
  [2 ** -24, '5.960464477539063e-8'],
  [1125899906842624.25, '1125899906842624.2'],
  [1000000000000000128, '1000000000000000100'],
  [0, '0'],
  [-0, '0'],
  [NaN, 'NaN'],
  [Infinity, 'Infinity'],
  [-Infinity, '-Infinity'],
] as const;

const SOURCE = programme(
  'page "accueil" :',
  '>titre "Nombres"',
  '>variable valeur = lire json "1e-13"',
  '>bouton "Afficher"',
  `>quand l'utilisateur clique sur "Afficher" :`,
  '>>afficher valeur',
  '>>afficher "Valeur {valeur}"',
);

function application() {
  const r = compiler(SOURCE);
  expect(r.diagnostics.filter(d => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
}

function fichier(fichiers: Map<string, string>, nom: string): string {
  const contenu = [...fichiers].find(([chemin]) => chemin.endsWith('/' + nom))?.[1];
  expect(contenu, nom).toBeDefined();
  return contenu!;
}

const outils = outilsJvm();
const raison = 'raison' in outils ? outils.raison : undefined;

describe('écriture des nombres binaires comme sur le web', () => {
  it('fixe le texte et le JSON de référence', () => {
    for (const [valeur, texte] of CAS) {
      expect(String(valeur)).toBe(texte);
      expect(JSON.stringify(valeur)).toBe(Number.isFinite(valeur) ? texte : 'null');
    }
  });

  it.skipIf(raison !== undefined)(`Android JVM : texte brut, message, JSON et fichier${raison ? ' (sauté : ' + raison + ')' : ''}`, () => {
    if ('raison' in outils) return;
    const projet = genererProjetAndroid(application(), { nom: 'Exposants', source: 'nombres.humalis' });
    expect(projet.diagnostics).toEqual([]);
    const valeurs = fichier(projet.fichiers, 'Valeurs.kt');
    const page = fichier(projet.fichiers, 'PageAccueil.kt');
    // Exécute la conversion du message réellement émise par le générateur, sans Compose.
    const conversions = [...page.matchAll(/Messages\.afficher\((.*), "info"\)/g)].map(m => m[1]);
    expect(conversions).toHaveLength(2);
    const paquet = valeurs.match(/^package (.+)$/m)![1]!;
    const bits = new DataView(new ArrayBuffer(8));
    const kotlin = CAS.map(([valeur]) => {
      bits.setFloat64(0, valeur);
      return `Double.fromBits(${bits.getBigInt64(0)}L)`.replace('-9223372036854775808L', 'Long.MIN_VALUE');
    });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-nombres-jvm-'));
    try {
      writeFileSync(join(dossier, 'Valeurs.kt'), valeurs);
      writeFileSync(join(dossier, 'Formats.kt'), fichier(projet.fichiers, 'Formats.kt'));
      writeFileSync(join(dossier, 'Essai.kt'), `package ${paquet}
import java.io.File
import java.util.Locale
fun main() {
    Locale.setDefault(Locale.FRANCE)
    val valeurs = listOf(${kotlin.join(', ')})
    for (valeur in valeurs) {
        println(brutHumalis(valeur))
        println(${conversions[0]})
        println(${conversions[1]})
        println(enJsonHumalis(valeur))
    }
    val fiche = fiche("nombres" to valeurs, "petit" to valeurs.first())
    println(enJsonHumalis(fiche))
    println(enJsonHumalis(enDecimalHumalis(Math.scalb(1.0, 89))))
    val puissances = (-1074..1023).map { Math.scalb(1.0, it) }
    println(enJsonHumalis(puissances))
    File("sortie.json").writeText(versJson(fiche))
}
`);
      const commun = { cwd: dossier, encoding: 'utf8' as const };
      const compilation = spawnSync(outils.commande, [
        ...outils.options, '-cp', outils.dependances.join(delimiter), '-d', 'essai.jar', 'Valeurs.kt', 'Formats.kt', 'Essai.kt',
      ], { ...commun, timeout: 180_000 });
      expect(compilation.status, compilation.error?.message ?? compilation.stderr).toBe(0);
      const execution = spawnSync(outils.java, [
        '-cp', ['essai.jar', ...outils.dependances].join(delimiter), `${paquet}.EssaiKt`,
      ], { ...commun, timeout: 30_000 });
      expect(execution.status, execution.error?.message ?? execution.stderr).toBe(0);
      const fiche = JSON.stringify({ nombres: CAS.map(([valeur]) => valeur), petit: CAS[0][0] });
      const lignes = execution.stdout.trimEnd().split('\n');
      for (const [i, [valeur, texte]] of CAS.entries()) {
        expect.soft(lignes[i * 4], `texte brut de ${texte}`).toBe(texte);
        expect.soft(lignes[i * 4 + 1], `message de ${texte}`).toBe(texte);
        expect.soft(lignes[i * 4 + 2], `interpolation de ${texte}`).toBe(`Valeur ${texte}`);
        expect.soft(lignes[i * 4 + 3], `JSON de ${texte}`).toBe(JSON.stringify(valeur));
      }
      expect.soft(lignes[CAS.length * 4]).toBe(fiche);
      expect.soft(lignes[CAS.length * 4 + 1]).toBe('"618970019642690200000000000"');
      const puissances = Array.from({ length: 2098 }, (_, i) => 2 ** (i - 1074));
      const ecrits = lignes[CAS.length * 4 + 2]!.slice(1, -1).split(',');
      const ecarts = puissances.flatMap((x, i) => ecrits[i] === String(x) ? [] : [{ attendu: String(x), obtenu: ecrits[i] }]);
      expect.soft(ecrits).toHaveLength(puissances.length);
      expect.soft(ecarts.slice(0, 3), `${ecarts.length} puissances de deux écrites différemment`).toEqual([]);
      expect(readFileSync(join(dossier, 'sortie.json'), 'utf8')).toBe(fiche);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 240_000);

  it('Windows : le code C# produit utilise le même formateur pour le texte, le message et le JSON', () => {
    const projet = genererProjetWindows(application(), { nom: 'Exposants', source: 'nombres.humalis' });
    expect(projet.diagnostics).toEqual([]);
    const valeurs = fichier(projet.fichiers, 'Valeurs.cs');
    const page = fichier(projet.fichiers, 'PageAccueil.cs');
    expect(page).toContain('Messages.Afficher(V.T(valeur.Lire()), "info")');
    expect(page).toMatch(/Messages\.Afficher\(.*"Valeur ".*V\.T\(valeur\.Lire\(\)\)/);
    const texte = valeurs.match(/public static string T\(object\? v\) => v switch\s*\{([\s\S]*?)\n    \};/)?.[1];
    expect(texte).toContain('double d => TexteNombreJs(d),');
    expect(valeurs).toContain('double d => TexteNombreJs(d),');
    expect(valeurs).toMatch(/double d => .* \? "null" : Brut\(d\),/);
    expect(valeurs).toContain('if (double.IsFinite(d)) w.WriteRawValue(TexteNombreJs(d)); else w.WriteNullValue();');
    expect(valeurs).toContain('absolu.ToString("g", CultureInfo.InvariantCulture)');
    expect(valeurs).toContain('EcritPuissanceDeDeux(absolu)');
    expect(valeurs).toContain('var bas = BigInteger.DivRem(coefficient, diviseur, out var reste);');
    expect(valeurs).toContain('double n when double.IsFinite(n) => TexteNombreJs(n),');
    expect(valeurs).toContain('+ "e" + (exp >= 0 ? "+" : "-") +');
  });

  // Finitions du 11 déc. : le C# produit exécuté pour de vrai par .NET 10 (avant : vérifié sur son code seulement), sous la
  // culture française d'un Windows réglé en français et sous la culture invariante : le texte ne dépend jamais de la
  // langue du système (virgule décimale, signe moins).
  const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
  const dotnet = spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)) ?? false;
  it.skipIf(!dotnet)('Windows : TexteNombreJs exécuté par .NET 10, en culture française et invariante', () => {
    const projet = genererProjetWindows(application(), { nom: 'Exposants', source: 'nombres.humalis' });
    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-exposants-cs-'));
    try {
      writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable><InvariantGlobalization>false</InvariantGlobalization></PropertyGroup></Project>');
      writeFileSync(join(dossier, 'Valeurs.cs'), fichier(projet.fichiers, 'Valeurs.cs'));
      writeFileSync(join(dossier, 'Fonctions.cs'), fichier(projet.fichiers, 'Fonctions.cs'));
      writeFileSync(join(dossier, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n');
      const valeurs = CAS.map(([n]) => (Number.isNaN(n) ? 'double.NaN' : n === Infinity ? 'double.PositiveInfinity' : n === -Infinity ? 'double.NegativeInfinity' : Object.is(n, -0) ? '-0.0' : `BitConverter.Int64BitsToDouble(${new DataView(Float64Array.of(n).buffer).getBigInt64(0, true)}L)`));
      writeFileSync(join(dossier, 'Program.cs'), `using System;
using System.Globalization;
using Humalis;
double[] valeurs = { ${valeurs.join(', ')} };
foreach (var culture in new[] { "fr-FR", "" }) {
    CultureInfo.CurrentCulture = CultureInfo.CurrentUICulture = new CultureInfo(culture);
    foreach (var v in valeurs) Console.WriteLine(V.T(v));
}
`);
      const execution = spawnSync(DOTNET, ['run', '-v', 'q'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' } });
      expect(execution.status, execution.stdout + execution.stderr).toBe(0);
      const attendu = CAS.map(([, t]) => t);
      expect(execution.stdout.trimEnd().split('\n')).toEqual([...attendu, ...attendu]);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 200_000);
});
