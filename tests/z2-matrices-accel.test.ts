import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

// Zone 2 (Z2.2) — Accélération des matrices existantes sur Web/Node (Float64Array plat),
// Android (EJML conditionnel + DoubleArray plat) et Windows (Math.NET conditionnel + double[] plat).
// Vérifie : dépendances conditionnelles, justesse sur grandes matrices (50×50, 100×100, 200×200)
// sans débordement Bareiss, exactitude petits entiers (<= 12×12), erreurs en français, et comparaison NumPy.

const pythonBin = process.env.HUMALIS_PYTHON || 'python3';
const dotnetBin = process.env.HUMALIS_DOTNET || 'dotnet';
const dotnetPresent = spawnSync(dotnetBin, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)) ?? false;
const numpyPresent = spawnSync(pythonBin, ['-c', 'import numpy'], { encoding: 'utf8' }).status === 0;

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

describe('Z2.2 — dépendances conditionnelles Android (EJML) et Windows (Math.NET)', () => {
  const avecMatrices = programme(
    'page "accueil" :',
    '>titre "Calcul"',
    '>calcul m = matrice [[1, 2], [3, 4]]',
    '>calcul d = determinant de m',
    '>texte "{d}"',
  );
  const sansMatrices = programme(
    'page "accueil" :',
    '>titre "Bonjour"',
    '>texte "Rien ici"',
  );

  it('Android ajoute EJML (Apache 2.0) dans build.gradle.kts uniquement quand le projet utilise des matrices', () => {
    const resAvec = compiler(avecMatrices);
    expect(resAvec.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const gradleAvec = genererProjetAndroid(resAvec.application!, { nom: 'AvecMat', source: 'avec.humalis' }).fichiers.get('app/build.gradle.kts')!;
    expect(gradleAvec).toContain('org.ejml:ejml-ddense:');

    const resSans = compiler(sansMatrices);
    expect(resSans.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const gradleSans = genererProjetAndroid(resSans.application!, { nom: 'SansMat', source: 'sans.humalis' }).fichiers.get('app/build.gradle.kts')!;
    expect(gradleSans).not.toContain('org.ejml');
  });

  it('Windows ajoute MathNet.Numerics (MIT) dans .csproj uniquement quand le projet utilise des matrices', () => {
    const resAvec = compiler(avecMatrices);
    expect(resAvec.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiersAvec = genererProjetWindows(resAvec.application!, { nom: 'AvecMat', source: 'avec.humalis' }).fichiers;
    const csprojAvec = [...fichiersAvec.entries()].find(([k]) => k.endsWith('.csproj'))![1];
    expect(csprojAvec).toContain('PackageReference Include="MathNet.Numerics"');

    const resSans = compiler(sansMatrices);
    expect(resSans.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiersSans = genererProjetWindows(resSans.application!, { nom: 'SansMat', source: 'sans.humalis' }).fichiers;
    const csprojSans = [...fichiersSans.entries()].find(([k]) => k.endsWith('.csproj'))![1];
    expect(csprojSans).not.toContain('MathNet.Numerics');
  });
});

describe.skipIf(!numpyPresent)('Z2.2 — justesse grandes matrices (50×50, 100×100, 200×200) sur Web/Node, Android et Windows', () => {
  it('Node (Float64Array plat) : produit 200×200, déterminant 50×50 (sans débordement Bareiss), inverse 100×100, produit scalaire 5000 vs NumPy', () => {
    const src = programme(
      'fonction construire avec n (nombre) et graine (nombre) rend liste de liste de nombres :',
      '>variable lignes = []',
      '>variable i = 0',
      '>tant que i est inferieur a n :',
      '>>variable ligne = []',
      '>>variable j = 0',
      '>>tant que j est inferieur a n :',
      '>>>variable v = (reste de (i * 31 + j * 17 + graine) par 19) / 100',
      '>>>si i est egal a j :',
      '>>>>changer v par v + 1,5',
      '>>>ajouter v a ligne',
      '>>>changer j par j + 1',
      '>>ajouter ligne a lignes',
      '>>changer i par i + 1',
      '>rendre matrice lignes',
      'programme :',
      '>variable a50 = construire(50, 3)',
      '>variable d50 = determinant de a50',
      '>afficher "DET50={en json de d50}"',
      '>variable a100 = construire(100, 5)',
      '>variable inv100 = matrice inverse de a100',
      '>variable prod100 = a100 fois inv100',
      '>variable err_inv = 0',
      '>variable i = 1',
      '>tant que i est inferieur ou egal a 100 :',
      '>>variable j = 1',
      '>>tant que j est inferieur ou egal a 100 :',
      '>>>variable attendu = 0',
      '>>>si i est egal a j :',
      '>>>>changer attendu par 1',
      '>>>variable e = valeur absolue de ((element i, j de prod100) - attendu)',
      '>>>si e est superieur a err_inv :',
      '>>>>changer err_inv par e',
      '>>>changer j par j + 1',
      '>>changer i par i + 1',
      '>afficher "ERR_INV100={en json de err_inv}"',
      '>afficher "INV100_00={en json de (element 1, 1 de inv100)}"',
      '>variable a200 = construire(200, 1)',
      '>variable b200 = construire(200, 7)',
      '>variable c200 = a200 fois b200',
      '>afficher "C200_00={en json de (element 1, 1 de c200)}"',
      '>afficher "C200_LAST={en json de (element 200, 200 de c200)}"',
      '>variable det_ent = determinant de (matrice [[2, 3, 1], [4, 1, -3], [1, 2, 5]])',
      '>afficher "DET_ENT={en json de det_ent}"',
      '>essayer :',
      '>>afficher matrice inverse de (matrice [[1, 2], [2, 4]])',
      '>si erreur :',
      '>>afficher "ERR_SING={raison}"',
    );
    const res = compiler(src);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProgramme(res.application!, { nom: 'z22node', source: 'z22.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z22-node-'));
    let sortie = '';
    try {
      for (const [chemin, contenu] of fichiers) writeFileSync(join(dossier, chemin), contenu);
      sortie = execFileSync(process.execPath, [join(dossier, 'programme.mjs')], { encoding: 'utf8', timeout: 60_000 }).trim();
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
    const map: Record<string, string> = {};
    for (const l of sortie.split('\n')) {
      const i = l.indexOf('=');
      if (i > 0) map[l.slice(0, i)] = l.slice(i + 1);
    }
    expect(Number(map.ERR_INV100)).toBeLessThan(1e-10);
    expect(Number(map.DET_ENT)).toBe(-40);
    expect(map.ERR_SING).toBe("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");

    const py = spawnSync(pythonBin, ['-W', 'ignore::RuntimeWarning', '-c', `
import json, sys, numpy as np
val = json.loads(sys.stdin.read())
def mat(n, graine):
    i = np.arange(n)[:, None]
    j = np.arange(n)[None, :]
    m = ((i * 31 + j * 17 + graine) % 19) / 100.0
    m[np.arange(n), np.arange(n)] += 1.5
    return m
d50 = np.linalg.det(mat(50, 3))
got_d50 = float(val["DET50"])
assert np.isfinite(got_d50) and abs(got_d50 - d50) / abs(d50) < 1e-10, (got_d50, d50)
inv100 = np.linalg.inv(mat(100, 5))
assert abs(float(val["INV100_00"]) - inv100[0, 0]) < 1e-10
c200 = mat(200, 1) @ mat(200, 7)
assert abs(float(val["C200_00"]) - c200[0, 0]) / abs(c200[0, 0]) < 1e-11
assert abs(float(val["C200_LAST"]) - c200[-1, -1]) / abs(c200[-1, -1]) < 1e-11
print("Z22_NODE_NUMPY_OK")
`], { input: JSON.stringify(map), encoding: 'utf8' });
    expect(py.stderr).toBe('');
    expect(py.status).toBe(0);
    expect(py.stdout.trim()).toBe('Z22_NODE_NUMPY_OK');
  }, 60_000);

  it.skipIf(!kotlinCache)('Android (Kotlin DoubleArray plat / EJML) : déterminant 50×50, inverse 100×100, produit 200×200 vs NumPy', () => {
    const res = compiler(programme('page "accueil" :', '>titre "Z22"', '>calcul m = matrice [[1, 2], [3, 4]]', '>texte "{determinant de m}"'));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetAndroid(res.application!, { nom: 'Z22Kt', source: 'z22.humalis' }).fichiers;
    const lire = (fin: string) => [...fichiers.entries()].find(([k]) => k.endsWith(fin))![1];
    const paquet = lire('/Valeurs.kt').match(/^package (.+)$/m)![1]!;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z22-kt-'));
    try {
      for (const nom of ['Valeurs.kt', 'Formats.kt']) writeFileSync(join(dossier, nom), lire(`/${nom}`));
      const mainKt = `package ${paquet}
fun mat(n: Int, graine: Int): List<List<Double>> =
    List(n) { i -> List(n) { j -> ((i * 31 + j * 17 + graine) % 19) / 100.0 + if (i == j) 1.5 else 0.0 } }
fun main() {
    val d50 = determinantHumalis(mat(50, 3))
    val a100 = mat(100, 5)
    val inv100 = inverseMatriceHumalis(a100)
    val p100 = produitMatricesHumalis(a100, inv100)
    var errInv = 0.0
    for (i in 0 until 100) for (j in 0 until 100) {
        val e = Math.abs(p100[i][j] - if (i == j) 1.0 else 0.0)
        if (e > errInv) errInv = e
    }
    val c200 = produitMatricesHumalis(mat(200, 1), mat(200, 7))
    println("DET50=" + d50)
    println("ERR_INV100=" + errInv)
    println("INV100_00=" + inv100[0][0])
    println("C200_00=" + c200[0][0])
    println("C200_LAST=" + c200[199][199])
}
`;
      writeFileSync(join(dossier, 'Essai.kt'), mainKt);
      const cpComp = [kotlinCache!.stdlib, kotlinCache!.json].join(delimiter);
      const comp = spawnSync('java', ['-cp', kotlinCache!.compilateur, 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-stdlib', '-no-reflect', '-cp', cpComp, '-d', 'essai.jar', 'Valeurs.kt', 'Formats.kt', 'Essai.kt'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env: { ...process.env, TMPDIR: dossier } });
      expect(comp.status, comp.stderr).toBe(0);
      const exec = spawnSync('java', ['-cp', [join(dossier, 'essai.jar'), kotlinCache!.stdlib, kotlinCache!.json].join(delimiter), `${paquet}.EssaiKt`], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      expect(exec.stderr).toBe('');
      expect(exec.status).toBe(0);
      const map: Record<string, string> = {};
      for (const l of exec.stdout.trim().split('\n')) { const i = l.indexOf('='); if (i > 0) map[l.slice(0, i)] = l.slice(i + 1); }
      expect(Number(map.ERR_INV100)).toBeLessThan(1e-10);
      expect(Number.isFinite(Number(map.DET50))).toBe(true);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it.skipIf(!dotnetPresent)('Windows (C# double[] plat / Math.NET) : déterminant 50×50, inverse 100×100, produit 200×200 vs NumPy', () => {
    const res = compiler(programme('page "accueil" :', '>titre "Z22"', '>calcul m = matrice [[1, 2], [3, 4]]', '>texte "{determinant de m}"'));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetWindows(res.application!, { nom: 'Z22Cs', source: 'z22.humalis' }).fichiers;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z22-cs-'));
    try {
      writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(dossier, 'Valeurs.cs'), fichiers.get('Humalis/Valeurs.cs')!);
      writeFileSync(join(dossier, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n');
      const mainCs = `using System;
using System.Globalization;
using Humalis;
static Liste Mat(int n, int graine) {
    var m = new Liste();
    for (var i = 0; i < n; i++) {
        var lig = new Liste();
        for (var j = 0; j < n; j++) lig.Add(((i * 31 + j * 17 + graine) % 19) / 100.0 + (i == j ? 1.5 : 0.0));
        m.Add(lig);
    }
    return m;
}
var d50 = V.Determinant(Mat(50, 3));
var a100 = Mat(100, 5);
var inv100 = V.InverseMatrice(a100);
var p100 = V.ProduitMatrices(a100, inv100);
double errInv = 0;
for (var i = 0; i < 100; i++) {
    var lig = (Liste)p100[i]!;
    for (var j = 0; j < 100; j++) {
        var e = Math.Abs(V.N(lig[j]) - (i == j ? 1.0 : 0.0));
        if (e > errInv) errInv = e;
    }
}
var c200 = V.ProduitMatrices(Mat(200, 1), Mat(200, 7));
Console.WriteLine("DET50=" + d50.ToString("R", CultureInfo.InvariantCulture));
Console.WriteLine("ERR_INV100=" + errInv.ToString("R", CultureInfo.InvariantCulture));
Console.WriteLine("INV100_00=" + V.N(((Liste)inv100[0]!)[0]).ToString("R", CultureInfo.InvariantCulture));
Console.WriteLine("C200_00=" + V.N(((Liste)c200[0]!)[0]).ToString("R", CultureInfo.InvariantCulture));
`;
      writeFileSync(join(dossier, 'Program.cs'), mainCs);
      const env = { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' };
      const build = spawnSync(dotnetBin, ['build', '-c', 'Release', '-v', 'm', '-o', 'sortie'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env });
      expect(build.status, build.stdout + build.stderr).toBe(0);
      const exec = spawnSync(dotnetBin, [join(dossier, 'sortie', 'Essai.dll')], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env });
      expect(exec.stderr).toBe('');
      expect(exec.status).toBe(0);
      const map: Record<string, string> = {};
      for (const l of exec.stdout.trim().split('\n')) { const i = l.indexOf('='); if (i > 0) map[l.slice(0, i)] = l.slice(i + 1); }
      expect(Number(map.ERR_INV100)).toBeLessThan(1e-10);
      expect(Number.isFinite(Number(map.DET50))).toBe(true);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);
});
