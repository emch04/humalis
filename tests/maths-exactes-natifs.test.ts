import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import * as M from '../src/cibles/commun/maths-exactes.js';
import { bits, corpus, corpusPuissance, piresCas } from './aide-maths-corpus.js';
import { programme } from './analyse/aide.js';

// Étape 3 — Fonctions mathématiques arrondies exactement sur Apple (Swift 6), Android (Kotlin) et Windows (C# .NET 10).
// Vérifie les 10 fonctions bit pour bit sur les 15 000 pires cas CORE-MATH, des tirages et le corpus puissance,
// ainsi que les 6 fonctions du langage et leur écriture JSON.

const swiftcPresent = spawnSync('swiftc', ['--version'], { encoding: 'utf8' }).status === 0;
const dotnetBin = process.env.HUMALIS_DOTNET || 'dotnet';
const dotnetPresent = spawnSync(dotnetBin, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)) ?? false;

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

const HEX_BUF = new ArrayBuffer(8);
const HEX_F64 = new Float64Array(HEX_BUF);
const HEX_U64 = new BigUint64Array(HEX_BUF);
const versDouble = (h: string): number => {
  HEX_U64[0] = BigInt('0x' + h);
  return HEX_F64[0]!;
};

const REF_10: Record<string, (x: number, y: number) => number> = {
  sin: (x) => M.sinus(x),
  cos: (x) => M.cosinus(x),
  tan: (x) => M.tangente(x),
  asin: (x) => M.arcSinus(x),
  acos: (x) => M.arcCosinus(x),
  atan: (x) => M.arcTangente(x),
  atan2: (y, x) => M.arcTangente2(y, x),
  exp: (x) => M.exponentielle(x),
  log: (x) => M.logarithme(x),
  pow: (x, y) => M.puissance(x, y),
};

function construireCorpus(): { entree: string; attendus: string[]; etiquettes: string[] } {
  const pc = piresCas();
  const xs = corpus(1_500, 2026);
  const ys = corpus(1_500, 12);
  const cas: [string, string, string][] = [];
  for (const c of pc) cas.push([c.f, bits(c.x), bits(c.y)]);
  for (const f of ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'exp', 'log'] as const) {
    for (const x of xs) cas.push([f, bits(x), '0000000000000000']);
  }
  for (let i = 0; i < xs.length; i++) cas.push(['atan2', bits(xs[i]!), bits(ys[i]!)]);
  for (const c of corpusPuissance(2_000, 99)) cas.push(['pow', bits(c.x), bits(c.y)]);
  const entree = cas.map(([f, hx, hy]) => `${f} ${hx} ${hy}`).join('\n') + '\n';
  const attendus = cas.map(([f, hx, hy]) => {
    const r = REF_10[f]!(versDouble(hx), versDouble(hy));
    return Number.isNaN(r) ? 'NaN' : bits(r);
  });
  const etiquettes = cas.map(([f, hx, hy]) => `${f}(${hx}, ${hy})`);
  return { entree, attendus, etiquettes };
}

const ATTENDU_LANGAGE = [
  `P1=${M.puissance(205, 7)}`,
  `P2=${M.puissance(3, 34)}`,
  `P3=${M.puissance(5, 23)}`,
  `S1=${M.sinus(1e20)}`,
  `C1=${M.cosinus(1e20)}`,
  `T1=${M.tangente(1.5707963267948966)}`,
  `E1=${M.exponentielle(0.7)}`,
  `L1=${M.logarithme(3)}`,
];

describe('Étape 3 — fonctions mathématiques exactes sur Apple (Swift), Android (Kotlin) et Windows (C#)', () => {
  const { entree, attendus, etiquettes } = construireCorpus();

  it.skipIf(!swiftcPresent)('Apple (Swift 6 -O) : 10 fonctions bit pour bit sur les 15 000 pires cas et tirages + fonctions du langage', () => {
    const res = compiler(programme('page "accueil" :', '>titre "Maths"'));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetApple(res.application!, { nom: 'MathsSw', source: 'maths.humalis' }).fichiers;
    const lire = (fin: string) => [...fichiers.entries()].find(([k]) => k.endsWith(fin))![1];
    expect(lire('/Valeurs.swift')).toContain('Permission is hereby granted, free of charge');

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-maths-sw-'));
    try {
      for (const nom of ['Valeurs.swift', 'Formats.swift']) writeFileSync(join(dossier, nom), lire(`/${nom}`));
      writeFileSync(join(dossier, 'entrees.txt'), entree);
      writeFileSync(join(dossier, 'main.swift'), `import Foundation
let checks = [
    "P1=" + enJsonHumalis(ValeurHumalis.nombre(puissanceHumalis(205, 7))),
    "P2=" + enJsonHumalis(ValeurHumalis.nombre(puissanceHumalis(3, 34))),
    "P3=" + enJsonHumalis(ValeurHumalis.nombre(puissanceHumalis(5, 23))),
    "S1=" + enJsonHumalis(ValeurHumalis.nombre(sinusHumalis(1e20))),
    "C1=" + enJsonHumalis(ValeurHumalis.nombre(cosinusHumalis(1e20))),
    "T1=" + enJsonHumalis(ValeurHumalis.nombre(tangenteHumalis(1.5707963267948966))),
    "E1=" + enJsonHumalis(ValeurHumalis.nombre(exponentielleHumalis(0.7))),
    "L1=" + enJsonHumalis(ValeurHumalis.nombre(logarithmeHumalis(3))),
]
for l in checks { print(l) }
let contenu = try String(contentsOfFile: "entrees.txt", encoding: .utf8)
var lignesOut: [String] = []
lignesOut.reserveCapacity(35000)
for ligne in contenu.split(separator: "\\n") {
    let p = ligne.split(separator: " ")
    let fn = p[0]
    let x = Double(bitPattern: UInt64(p[1], radix: 16)!)
    let y = Double(bitPattern: UInt64(p[2], radix: 16)!)
    let r: Double
    switch fn {
    case "sin": r = sinusExactHumalis(x)
    case "cos": r = cosinusExactHumalis(x)
    case "tan": r = tangenteExactHumalis(x)
    case "asin": r = arcSinusExactHumalis(x)
    case "acos": r = arcCosinusExactHumalis(x)
    case "atan": r = arcTangenteExactHumalis(x)
    case "atan2": r = atan2ExactHumalis(x, y)
    case "exp": r = exponentielleExacteHumalis(x)
    case "log": r = logarithmeExactHumalis(x)
    default: r = puissanceExacteHumalis(x, y)
    }
    if r.isNaN {
        lignesOut.append("NaN")
    } else {
        let hex = String(r.bitPattern, radix: 16)
        lignesOut.append(String(repeating: "0", count: max(0, 16 - hex.count)) + hex)
    }
}
print(lignesOut.joined(separator: "\\n"))
`);
      const sw = spawnSync('swiftc', ['-swift-version', '6', '-O', 'Valeurs.swift', 'Formats.swift', 'main.swift', '-o', 'essai'], { cwd: dossier, encoding: 'utf8', timeout: 180_000 });
      expect(sw.status, sw.stderr).toBe(0);
      const exec = spawnSync(join(dossier, 'essai'), [], { cwd: dossier, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120_000 });
      expect(exec.status, exec.stderr).toBe(0);
      const lignes = exec.stdout.trim().split('\n');
      expect(lignes.slice(0, ATTENDU_LANGAGE.length)).toEqual(ATTENDU_LANGAGE);
      const resultats = lignes.slice(ATTENDU_LANGAGE.length);
      expect(resultats.length).toBe(attendus.length);
      const ecarts: string[] = [];
      for (let i = 0; i < attendus.length; i++) {
        if (resultats[i] !== attendus[i] && ecarts.length < 10) {
          ecarts.push(`[swift] ${etiquettes[i]} : obtenu ${resultats[i]}, attendu ${attendus[i]}`);
        }
      }
      expect(ecarts).toEqual([]);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 240_000);

  it.skipIf(!kotlinCache)('Android (Kotlin JVM) : 10 fonctions bit pour bit sur les 15 000 pires cas et tirages + fonctions du langage', () => {
    const res = compiler(programme('page "accueil" :', '>titre "Maths"'));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetAndroid(res.application!, { nom: 'MathsKt', source: 'maths.humalis' }).fichiers;
    const lire = (fin: string) => [...fichiers.entries()].find(([k]) => k.endsWith(fin))![1];
    expect(lire('/Valeurs.kt')).toContain('Permission is hereby granted, free of charge');
    const paquet = lire('/Valeurs.kt').match(/^package (.+)$/m)![1]!;

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-maths-kt-'));
    try {
      for (const nom of ['Valeurs.kt', 'Formats.kt']) writeFileSync(join(dossier, nom), lire(`/${nom}`));
      writeFileSync(join(dossier, 'entrees.txt'), entree);
      writeFileSync(join(dossier, 'Essai.kt'), `package ${paquet}
import java.io.File
import java.lang.Double as JDouble
import java.lang.Long as JLong

fun main() {
    val sb = StringBuilder(600000)
    sb.append("P1=").append(enJsonHumalis(puissanceHumalis(205.0, 7.0))).append('\\n')
    sb.append("P2=").append(enJsonHumalis(puissanceHumalis(3.0, 34.0))).append('\\n')
    sb.append("P3=").append(enJsonHumalis(puissanceHumalis(5.0, 23.0))).append('\\n')
    sb.append("S1=").append(enJsonHumalis(sinusHumalis(1e20))).append('\\n')
    sb.append("C1=").append(enJsonHumalis(cosinusHumalis(1e20))).append('\\n')
    sb.append("T1=").append(enJsonHumalis(tangenteHumalis(1.5707963267948966))).append('\\n')
    sb.append("E1=").append(enJsonHumalis(exponentielleHumalis(0.7))).append('\\n')
    sb.append("L1=").append(enJsonHumalis(logarithmeHumalis(3.0))).append('\\n')
    for (ligne in File("entrees.txt").readLines()) {
        if (ligne.isEmpty()) continue
        val p = ligne.split(' ')
        val x = JDouble.longBitsToDouble(JLong.parseUnsignedLong(p[1], 16))
        val y = JDouble.longBitsToDouble(JLong.parseUnsignedLong(p[2], 16))
        val r = when (p[0]) {
            "sin" -> sinusExactHumalis(x)
            "cos" -> cosinusExactHumalis(x)
            "tan" -> tangenteExactHumalis(x)
            "asin" -> arcSinusExactHumalis(x)
            "acos" -> arcCosinusExactHumalis(x)
            "atan" -> arcTangenteExactHumalis(x)
            "atan2" -> atan2ExactHumalis(x, y)
            "exp" -> exponentielleExacteHumalis(x)
            "log" -> logarithmeExactHumalis(x)
            else -> puissanceExacteHumalis(x, y)
        }
        if (r.isNaN()) sb.append("NaN\\n")
        else sb.append(String.format("%016x\\n", JDouble.doubleToRawLongBits(r)))
    }
    print(sb.toString())
}
`);
      const cpComp = [kotlinCache!.stdlib, kotlinCache!.json].join(delimiter);
      const comp = spawnSync('java', ['-cp', kotlinCache!.compilateur, 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-stdlib', '-no-reflect', '-cp', cpComp, '-d', 'essai.jar', 'Valeurs.kt', 'Formats.kt', 'Essai.kt'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env: { ...process.env, TMPDIR: dossier } });
      expect(comp.status, comp.stderr).toBe(0);
      const exec = spawnSync('java', ['-cp', [join(dossier, 'essai.jar'), kotlinCache!.stdlib, kotlinCache!.json].join(delimiter), `${paquet}.EssaiKt`], { cwd: dossier, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120_000 });
      expect(exec.status, exec.stderr).toBe(0);
      const lignes = exec.stdout.trim().split('\n');
      expect(lignes.slice(0, ATTENDU_LANGAGE.length)).toEqual(ATTENDU_LANGAGE);
      const resultats = lignes.slice(ATTENDU_LANGAGE.length);
      expect(resultats.length).toBe(attendus.length);
      const ecarts: string[] = [];
      for (let i = 0; i < attendus.length; i++) {
        if (resultats[i] !== attendus[i] && ecarts.length < 10) {
          ecarts.push(`[kotlin] ${etiquettes[i]} : obtenu ${resultats[i]}, attendu ${attendus[i]}`);
        }
      }
      expect(ecarts).toEqual([]);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 240_000);

  it.skipIf(!dotnetPresent)('Windows (C# .NET 10 Release) : 10 fonctions bit pour bit sur les 15 000 pires cas et tirages + fonctions du langage', () => {
    const res = compiler(programme('page "accueil" :', '>titre "Maths"'));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetWindows(res.application!, { nom: 'MathsCs', source: 'maths.humalis' }).fichiers;
    const valeursCs = fichiers.get('Humalis/Valeurs.cs')!;
    expect(valeursCs).toContain('Permission is hereby granted, free of charge');

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-maths-cs-'));
    try {
      writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(dossier, 'Valeurs.cs'), valeursCs);
      writeFileSync(join(dossier, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n');
      writeFileSync(join(dossier, 'entrees.txt'), entree);
      writeFileSync(join(dossier, 'Program.cs'), `using System;
using System.Globalization;
using System.IO;
using System.Text;
using Humalis;

var sb = new StringBuilder(600000);
sb.Append("P1=").Append(V.EcrireJson(V.Puissance(205.0, 7.0))).Append('\\n');
sb.Append("P2=").Append(V.EcrireJson(V.Puissance(3.0, 34.0))).Append('\\n');
sb.Append("P3=").Append(V.EcrireJson(V.Puissance(5.0, 23.0))).Append('\\n');
sb.Append("S1=").Append(V.EcrireJson(V.Sinus(1e20))).Append('\\n');
sb.Append("C1=").Append(V.EcrireJson(V.Cosinus(1e20))).Append('\\n');
sb.Append("T1=").Append(V.EcrireJson(V.Tangente(1.5707963267948966))).Append('\\n');
sb.Append("E1=").Append(V.EcrireJson(V.Exponentielle(0.7))).Append('\\n');
sb.Append("L1=").Append(V.EcrireJson(V.Logarithme(3.0))).Append('\\n');
foreach (var ligne in File.ReadLines("entrees.txt"))
{
    if (ligne.Length == 0) continue;
    var p = ligne.Split(' ');
    var x = BitConverter.UInt64BitsToDouble(ulong.Parse(p[1], NumberStyles.HexNumber, CultureInfo.InvariantCulture));
    var y = BitConverter.UInt64BitsToDouble(ulong.Parse(p[2], NumberStyles.HexNumber, CultureInfo.InvariantCulture));
    double r = p[0] switch
    {
        "sin" => MathsExactes.Sinus(x),
        "cos" => MathsExactes.Cosinus(x),
        "tan" => MathsExactes.Tangente(x),
        "asin" => MathsExactes.ArcSinus(x),
        "acos" => MathsExactes.ArcCosinus(x),
        "atan" => MathsExactes.ArcTangente(x),
        "atan2" => MathsExactes.ArcTangente2(x, y),
        "exp" => MathsExactes.Exponentielle(x),
        "log" => MathsExactes.Logarithme(x),
        _ => MathsExactes.Puissance(x, y),
    };
    if (double.IsNaN(r)) sb.Append("NaN\\n");
    else sb.Append(BitConverter.DoubleToUInt64Bits(r).ToString("x16", CultureInfo.InvariantCulture)).Append('\\n');
}
Console.Write(sb.ToString());
`);
      const env = { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' };
      const build = spawnSync(dotnetBin, ['build', '-c', 'Release', '-v', 'm', '-o', 'sortie'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env });
      expect(build.status, build.stdout + build.stderr).toBe(0);
      const exec = spawnSync(dotnetBin, [join(dossier, 'sortie', 'Essai.dll')], { cwd: dossier, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120_000, env });
      expect(exec.status, exec.stderr).toBe(0);
      const lignes = exec.stdout.trim().split('\n');
      expect(lignes.slice(0, ATTENDU_LANGAGE.length)).toEqual(ATTENDU_LANGAGE);
      const resultats = lignes.slice(ATTENDU_LANGAGE.length);
      expect(resultats.length).toBe(attendus.length);
      const ecarts: string[] = [];
      for (let i = 0; i < attendus.length; i++) {
        if (resultats[i] !== attendus[i] && ecarts.length < 10) {
          ecarts.push(`[csharp] ${etiquettes[i]} : obtenu ${resultats[i]}, attendu ${attendus[i]}`);
        }
      }
      expect(ecarts).toEqual([]);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 240_000);
});
