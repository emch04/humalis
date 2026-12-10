import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProgrammeGodot } from '../src/cibles/godot/gdscript.js';
import { programme } from './analyse/aide.js';

// Parité de l'écriture des nombres à exposant (écran et fichiers JSON) sur toutes les cibles :
// Node (--cible programme), C (--cible programme --natif), Apple (Swift), Android (Kotlin),
// Windows (C#) et Godot (GDScript).

const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;
const swiftcPresent = spawnSync('swiftc', ['--version'], { encoding: 'utf8' }).status === 0;
const dotnetBin = process.env.HUMALIS_DOTNET || 'dotnet';
const dotnetPresent = spawnSync(dotnetBin, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)) ?? false;
const godotBin = process.env.HUMALIS_GODOT;
const godotPresent = !!godotBin && existsSync(godotBin);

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
  const autres = [
    meme('kotlin-stdlib'), meme('kotlin-script-runtime'), meme('kotlin-reflect'), meme('kotlin-daemon-embeddable'),
    trouver('org.jetbrains.intellij.deps', 'trove4j', /\.jar$/),
    trouver('org.jetbrains.kotlinx', 'kotlinx-coroutines-core-jvm', /\.jar$/),
    trouver('org.jetbrains', 'annotations', /^annotations-13\.0\.jar$/),
  ];
  const json = trouver('org.json', 'json', /^json-.*\.jar$/);
  if (autres.some((jar) => !jar) || !json || spawnSync('java', ['-version']).status !== 0) return undefined;
  return { compilateur: [compilateur, ...autres].join(delimiter), stdlib: autres[0]!, json };
}
const kotlinCache = kotlinDuCacheGradle();

/** Petits et grands nombres à exposant, frontières ECMAScript (1e-6/1e-7, 1e20/1e21), zéros et sous-normaux. */
const NOMBRES_JSON = [
  '0', '-0', '3', '-42.5',
  '1e-13', '-1e-13', '1.23456789e-13', '-9.87654321e-13',
  '1e-7', '-2.5e-7', '9.999999e-7',
  '1e-6', '1e-5', '1e-4',
  '5.960464477539063e-8', '1.7881393432617188e-7', '2.9802322387695312e-8',
  '2.2250738585072014e-308', '5e-324',
  '1e15', '1e16', '1e20', '1e21', '-1e21', '1.25e25', '1.7976931348623157e+308',
];

/** Sous-ensemble lisible exactement par le parseur JSON de Godot (qui ne relit pas les sous-normaux via String.to_float). */
const NOMBRES_JSON_GODOT = [
  '0', '-0', '3', '-42.5',
  '1e-13', '-1e-13', '1.23456789e-13', '-9.87654321e-13',
  '1e-7', '-2.5e-7', '9.999999e-7',
  '1e-6', '1e-5', '1e-4',
  '1e-100', '1e100',
  '1e15', '1e16', '1e20', '1e21', '-1e21',
];

const SOURCE_PROGRAMME = (cheminFichier: string, nombres: string[] = NOMBRES_JSON, idxGrand = 23) => programme(
  'programme :',
  `>variable valeurs = lire json "[${nombres.join(',')}]"`,
  '>pour chaque n dans valeurs :',
  '>>afficher n',
  `>variable paquet = fiche avec petit (element 5 de valeurs) et grand (element ${idxGrand} de valeurs) et nombres valeurs`,
  '>variable sortie = en json de paquet',
  '>afficher sortie',
  `>ecrire sortie dans le fichier "${cheminFichier}"`,
);

function executerNode(nombres: string[] = NOMBRES_JSON, idxGrand = 23): { ecran: string; fichier: string } {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-exp-node-'));
  try {
    const cheminJson = join(dossier, 'sortie.json');
    const res = compiler(SOURCE_PROGRAMME(cheminJson, nombres, idxGrand));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProgramme(res.application!, { nom: 'exp', source: 'exp.humalis' });
    for (const [chemin, contenu] of fichiers) writeFileSync(join(dossier, chemin), contenu);
    const ecran = execFileSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', timeout: 30_000 }).trim();
    const fichier = readFileSync(cheminJson, 'utf8');
    return { ecran, fichier };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe('parité de l’écriture des nombres à exposant (écran et fichiers JSON)', () => {
  it('Node écrit l’exposant en minuscule (1e-13, 1e+21) à l’écran et dans le fichier JSON', () => {
    const ref = executerNode();
    const lignes = ref.ecran.split('\n');
    expect(lignes[4]).toBe('1e-13');
    expect(lignes[5]).toBe('-1e-13');
    expect(lignes[11]).toBe('0.000001');
    expect(lignes[21]).toBe('100000000000000000000');
    expect(lignes[22]).toBe('1e+21');
    expect(ref.fichier).toContain('"petit":1e-13');
    expect(ref.fichier).toContain('"grand":1e+21');
    expect(ref.fichier).not.toMatch(/\dE[+-]?\d/);
  });

  it.skipIf(!ccPresent)('cible C (--cible programme --natif) : écran et fichier identiques à Node', () => {
    const ref = executerNode();
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-exp-c-'));
    try {
      const cheminJson = join(dossier, 'sortie.json');
      const res = compiler(SOURCE_PROGRAMME(cheminJson));
      expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const fichiers = genererProgrammeC(res.application!, { nom: 'exp', source: 'exp.humalis' });
      for (const [chemin, contenu] of fichiers) writeFileSync(join(dossier, chemin), contenu);
      const comp = spawnSync(compilateurC, ['-std=c11', '-O2', 'programme.c', 'humalis.c', '-lm', '-o', 'exp'], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      expect(comp.status, comp.stderr).toBe(0);
      const exec = spawnSync(join(dossier, 'exp'), [], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
      expect(exec.status, exec.stderr).toBe(0);
      expect(exec.stdout.trim()).toBe(ref.ecran);
      expect(readFileSync(cheminJson, 'utf8')).toBe(ref.fichier);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it.skipIf(!godotPresent)('cible Godot (GDScript sans écran) : écran et fichier identiques à Node', () => {
    const ref = executerNode(NOMBRES_JSON_GODOT, 20);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-exp-godot-'));
    try {
      const cheminJson = join(dossier, 'sortie.json');
      const res = compiler(SOURCE_PROGRAMME(cheminJson, NOMBRES_JSON_GODOT, 20));
      expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const { fichiers, diagnostics } = genererProgrammeGodot(res.application!, { nom: 'expgd', source: 'expgd.humalis' });
      expect(diagnostics).toEqual([]);
      mkdirSync(join(dossier, 'projet'), { recursive: true });
      for (const [chemin, contenu] of fichiers) writeFileSync(join(dossier, 'projet', chemin), contenu);
      const exec = spawnSync(godotBin!, ['--headless', '--path', join(dossier, 'projet')], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env: { ...process.env, HUMALIS_DOSSIER: dossier } });
      expect(exec.status, exec.stderr).toBe(0);
      const sortie = exec.stdout.replace(/^Godot Engine v[^\n]*\n\n?/, '').trim();
      expect(sortie).toBe(ref.ecran);
      expect(readFileSync(cheminJson, 'utf8')).toBe(ref.fichier);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it.skipIf(!swiftcPresent)('cible Apple (Swift) : brut, JSON et fichier identiques à Node', () => {
    const ref = executerNode();
    const res = compiler(programme('page "accueil" :', '>titre "Exposants"'));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetApple(res.application!, { nom: 'ExpSw', source: 'exp.humalis' }).fichiers;
    const lire = (fin: string) => [...fichiers.entries()].find(([k]) => k.endsWith(fin))![1];
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-exp-sw-'));
    try {
      const cheminJson = join(dossier, 'sortie.json');
      for (const nom of ['Valeurs.swift', 'Formats.swift']) writeFileSync(join(dossier, nom), lire(`/${nom}`));
      const mainSwift = `import Foundation
let valeurs: [Double] = [${NOMBRES_JSON.join(', ')}]
for n in valeurs {
    print(ValeurHumalis.nombre(n).brutHumalis)
}
let fiche = ValeurHumalis.fiche([
    "petit": .nombre(valeurs[4]),
    "grand": .nombre(valeurs[22]),
    "nombres": .liste(valeurs.map { .nombre($0) }),
])
let sortie = enJsonHumalis(fiche)
print(sortie)
// La comparaison porte sur les octets, dans le dossier temporaire de l'essai.
try sortie.write(toFile: ${JSON.stringify(cheminJson)}, atomically: false, encoding: .utf8)
`;
      writeFileSync(join(dossier, 'main.swift'), mainSwift);
      const sw = spawnSync('swiftc', ['-swift-version', '6', '-O', 'Valeurs.swift', 'Formats.swift', 'main.swift', '-o', 'essai'], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
      expect(sw.status, sw.stderr).toBe(0);
      const exec = spawnSync(join(dossier, 'essai'), [], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
      expect(exec.status, exec.stderr).toBe(0);
      expect(exec.stdout.trim()).toBe(ref.ecran);
      expect(readFileSync(cheminJson, 'utf8')).toBe(ref.fichier);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it.skipIf(!kotlinCache)('cible Android (Kotlin) : brut, enJsonHumalis, versJson et fichier identiques à Node', () => {
    const ref = executerNode();
    const res = compiler(programme('page "accueil" :', '>titre "Exposants"'));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetAndroid(res.application!, { nom: 'ExpKt', source: 'exp.humalis' }).fichiers;
    const lire = (fin: string) => [...fichiers.entries()].find(([k]) => k.endsWith(fin))![1];
    const paquet = lire('/Valeurs.kt').match(/^package (.+)$/m)![1]!;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-exp-kt-'));
    try {
      const cheminJson = join(dossier, 'sortie.json');
      const cheminVers = join(dossier, 'sortie-vers.json');
      for (const nom of ['Valeurs.kt', 'Formats.kt']) writeFileSync(join(dossier, nom), lire(`/${nom}`));
      const mainKt = `package ${paquet}
import java.io.File
fun main() {
    val valeurs = listOf<Double>(${NOMBRES_JSON.map((n) => (n.includes('.') || n.includes('e') ? n : `${n}.0`)).join(', ')})
    for (n in valeurs) {
        println(brutHumalis(n))
    }
    val fiche = fiche("petit" to valeurs[4], "grand" to valeurs[22], "nombres" to valeurs)
    val sortie = enJsonHumalis(fiche)
    println(sortie)
    File(${JSON.stringify(cheminJson)}).writeText(sortie)
    File(${JSON.stringify(cheminVers)}).writeText(versJson(fiche))
}
`;
      writeFileSync(join(dossier, 'Essai.kt'), mainKt);
      const cpComp = [kotlinCache!.stdlib, kotlinCache!.json].join(delimiter);
      const comp = spawnSync('java', ['-cp', kotlinCache!.compilateur, 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-stdlib', '-no-reflect', '-cp', cpComp, '-d', 'essai.jar', 'Valeurs.kt', 'Formats.kt', 'Essai.kt'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env: { ...process.env, TMPDIR: dossier } });
      expect(comp.status, comp.stderr).toBe(0);
      const exec = spawnSync('java', ['-cp', [join(dossier, 'essai.jar'), kotlinCache!.stdlib, kotlinCache!.json].join(delimiter), `${paquet}.EssaiKt`], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
      expect(exec.status, exec.stderr).toBe(0);
      expect(exec.stdout.trim()).toBe(ref.ecran);
      expect(readFileSync(cheminJson, 'utf8')).toBe(ref.fichier);
      expect(readFileSync(cheminVers, 'utf8')).toBe(ref.fichier);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it.skipIf(!dotnetPresent)('cible Windows (C#) : Brut, EcrireJson, EnJson et fichier identiques à Node', () => {
    const ref = executerNode();
    const res = compiler(programme('page "accueil" :', '>titre "Exposants"'));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetWindows(res.application!, { nom: 'ExpCs', source: 'exp.humalis' }).fichiers;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-exp-cs-'));
    try {
      const cheminJson = join(dossier, 'sortie.json');
      const cheminEn = join(dossier, 'sortie-en.json');
      writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(dossier, 'Valeurs.cs'), fichiers.get('Humalis/Valeurs.cs')!);
      writeFileSync(join(dossier, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n');
      const mainCs = `using System;
using System.IO;
using System.Linq;
using Humalis;
var valeurs = new double[] { ${NOMBRES_JSON.map((n) => (n === '-0' ? '-0.0' : n.includes('.') || n.includes('e') ? n : `${n}.0`)).join(', ')} };
foreach (var n in valeurs) Console.WriteLine(V.Brut(n));
var liste = new Liste();
foreach (var n in valeurs) liste.Add(n);
var fiche = new Fiche { ["grand"] = valeurs[22], ["nombres"] = liste, ["petit"] = valeurs[4] };
var sortie = V.EcrireJson(fiche);
Console.WriteLine(sortie);
File.WriteAllText(${JSON.stringify(cheminJson)}, sortie);
File.WriteAllText(${JSON.stringify(cheminEn)}, V.EnJson(fiche));
File.WriteAllLines("puissances.txt", Enumerable.Range(-1074, 2098).Select(e => V.Brut(Math.ScaleB(1.0, e))));
`;
      writeFileSync(join(dossier, 'Program.cs'), mainCs);
      const env = { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' };
      const build = spawnSync(dotnetBin, ['build', '-c', 'Release', '-v', 'm', '-o', 'sortie'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env });
      expect(build.status, build.stdout + build.stderr).toBe(0);
      const exec = spawnSync(dotnetBin, [join(dossier, 'sortie', 'Essai.dll')], { cwd: dossier, encoding: 'utf8', timeout: 30_000, env });
      expect(exec.status, exec.stderr).toBe(0);
      expect(exec.stdout.trim()).toBe(ref.ecran);
      expect(readFileSync(cheminJson, 'utf8')).toBe(ref.fichier);
      expect(readFileSync(cheminEn, 'utf8')).toBe(ref.fichier);
      const puissances = Array.from({ length: 2098 }, (_, i) => String(2 ** (i - 1074)));
      expect(readFileSync(join(dossier, 'puissances.txt'), 'utf8').trimEnd().split(/\r?\n/)).toEqual(puissances);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);
});
