import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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

// Zone 2 (Z2.5) — Transformée de Fourier (FFT) :
// transformee de fourier de, spectre de, transformee inverse de fourier de.
// Essais comparés à numpy.fft (fft, ifft, abs(fft)) sur puissances de 2 (8, 64, 4096)
// et tailles composites/premières (100, 997), Parseval, aller-retour, erreurs en français,
// et parité exacte sur les 6 cibles.

const pythonBin = process.env.HUMALIS_PYTHON || 'python3';
const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;
const swiftcPresent = spawnSync('swiftc', ['--version'], { encoding: 'utf8' }).status === 0;
const surMac = process.platform === 'darwin';
const dotnetBin = process.env.HUMALIS_DOTNET || 'dotnet';
const dotnetPresent = spawnSync(dotnetBin, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)) ?? false;
const godotBin = process.env.HUMALIS_GODOT;
const godotPresent = !!godotBin && existsSync(godotBin);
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

const asanDisponible = ccPresent && (() => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-z25-asan-'));
  try {
    writeFileSync(join(d, 't.c'), 'int main(void) { return 0; }\n');
    return spawnSync(compilateurC, ['-fsanitize=address,undefined', '-o', join(d, 't'), join(d, 't.c')], { encoding: 'utf8' }).status === 0;
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
})();

const SOURCE_PARITE = programme(
  'programme :',
  '>variable s8 = [0, 1, 0, -1, 0, 1, 0, -1]',
  '>variable f8 = transformee de fourier de s8',
  '>afficher "F8={en json de f8}"',
  '>afficher "SP8={en json de (spectre de s8)}"',
  '>afficher "INV8={en json de (transformee inverse de fourier de f8)}"',
  '>variable s5 = [1, 2, 3, 4, 5]',
  '>variable f5 = transformee de fourier de s5',
  '>afficher "F5={en json de f5}"',
  '>afficher "SP5={en json de (spectre de s5)}"',
  '>afficher "INV5={en json de (transformee inverse de fourier de f5)}"',
  '>variable s1 = [7,5]',
  '>variable f1 = transformee de fourier de s1',
  '>afficher "F1={en json de f1}"',
  '>afficher "INV1={en json de (transformee inverse de fourier de f1)}"',
  '>variable s6 = [1, -2, 3, -4, 5, -6]',
  '>variable f6 = transformee de fourier de s6',
  '>afficher "SP6={en json de (spectre de s6)}"',
  '>afficher "INV6={en json de (transformee inverse de fourier de f6)}"',
  // Erreurs en français
  '>essayer :',
  '>>afficher transformee de fourier de []',
  '>si erreur :',
  '>>afficher "ERR_FFT_VIDE={raison}"',
  '>essayer :',
  '>>afficher spectre de []',
  '>si erreur :',
  '>>afficher "ERR_SP_VIDE={raison}"',
  '>essayer :',
  '>>afficher transformee inverse de fourier de []',
  '>si erreur :',
  '>>afficher "ERR_IFFT_VIDE={raison}"',
);

function executerNode(source: string): string {
  const res = compiler(source);
  expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const fichiers = genererProgramme(res.application!, { nom: 'z25', source: 'z25.humalis' });
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-z25-node-'));
  try {
    for (const [chemin, contenu] of fichiers) writeFileSync(join(dossier, chemin), contenu);
    return execFileSync(process.execPath, [join(dossier, 'programme.mjs')], { encoding: 'utf8', timeout: 60_000 }).trim();
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

function normaliserSortie(sortie: string): string {
  return sortie.split('\n').map((ligne) => {
    const i = ligne.indexOf('=');
    if (i < 0) return ligne;
    const cle = ligne.slice(0, i);
    const val = ligne.slice(i + 1);
    if (cle.startsWith('ERR_')) return ligne;
    try {
      return `${cle}=${JSON.stringify(JSON.parse(val))}`;
    } catch {
      return ligne;
    }
  }).join('\n');
}

function parserSortie(sortie: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const ligne of sortie.split('\n')) {
    const i = ligne.indexOf('=');
    if (i > 0) map[ligne.slice(0, i)] = ligne.slice(i + 1);
  }
  return map;
}

describe('Z2.5 — grammaire, typage et unités de mesure', () => {
  it('compile les 3 phrases (avec et sans accents), autorise une variable « spectre » et suit les unités', () => {
    const source = programme(
      'programme :',
      '>variable signal = [0 metres, 1 metres, 0 metres, -1 metres]',
      '>variable spectre = transformée de fourier de signal',
      '>variable amplitudes = spectre de signal',
      '>variable reconstruit = transformée inverse de fourier de spectre',
      '>variable p2 = element 2 de spectre',
      '>variable a2 = element 2 de amplitudes',
      '>variable r2 = element 2 de reconstruit',
      '>afficher "{p2.amplitude} | {p2.phase} | {a2} | {r2}"',
    );
    const sortie = executerNode(source);
    expect(sortie).toMatch(/2\s+m/);
    expect(sortie).toMatch(/1\s+m/);
  });

  it('refuse les mauvais types à la compilation avec la ligne', () => {
    const cas = [
      programme('programme :', '>afficher transformee de fourier de ["a", "b"]'),
      programme('programme :', '>afficher spectre de ["a", "b"]'),
      programme('programme :', '>afficher transformee inverse de fourier de 42'),
      programme('programme :', '>afficher transformee inverse de fourier de ["a"]'),
    ];
    for (const src of cas) {
      const res = compiler(src);
      const erreurs = res.diagnostics.filter((d) => d.gravite === 'erreur');
      expect(erreurs.length, src).toBeGreaterThan(0);
      expect(erreurs[0]!.ligne).toBe(2);
    }
  });
});

describe.skipIf(!numpyPresent)('Z2.5 — justesse comparée à numpy.fft (puissances de 2, composites, premiers, Parseval)', () => {
  it('résultats identiques à numpy.fft sur tailles 8, 64, 100, 997 et 4096 + théorème de Parseval', () => {
    const source = programme(
      'programme :',
      '>variable tailles = [8, 64, 100, 997, 4096]',
      '>pour chaque taille dans tailles :',
      '>>variable sig = []',
      '>>variable k = 0',
      '>>tant que k est inferieur a taille :',
      '>>>ajouter (sinus de (2 * pi * 3 * k / taille) + 0,5 * cosinus de (2 * pi * 7 * k / taille) + 0,25) a sig',
      '>>>changer k par k + 1',
      '>>variable tf = transformee de fourier de sig',
      '>>variable sp = spectre de sig',
      '>>variable inv = transformee inverse de fourier de tf',
      '>>variable e_temps = 0',
      '>>variable e_freq = 0',
      '>>variable err_max = 0',
      '>>variable i = 1',
      '>>tant que i est inferieur ou egal a taille :',
      '>>>variable xv = element i de sig',
      '>>>variable rv = element i de inv',
      '>>>variable av = element i de sp',
      '>>>changer e_temps par e_temps + xv * xv',
      '>>>changer e_freq par e_freq + av * av',
      '>>>variable diff = valeur absolue de (xv - rv)',
      '>>>si diff est superieur a err_max :',
      '>>>>changer err_max par diff',
      '>>>changer i par i + 1',
      '>>afficher "N{en json de taille}_ERR={en json de err_max}"',
      '>>afficher "N{en json de taille}_PARS={en json de (valeur absolue de (e_temps - e_freq / taille))}"',
      '>>afficher "N{en json de taille}_B0={en json de (element 1 de tf)}"',
      '>>afficher "N{en json de taille}_B3={en json de (element 4 de tf)}"',
      '>>afficher "N{en json de taille}_B7={en json de (element 8 de tf)}"',
      '>>afficher "N{en json de taille}_SP3={en json de (element 4 de sp)}"',
    );
    const val = parserSortie(executerNode(source));
    const scriptPy = `
import json, math, sys, numpy as np

val = json.loads(sys.stdin.read())
def j(k): return json.loads(val[k])

for n in [8, 64, 100, 997, 4096]:
    k = np.arange(n, dtype=float)
    sig = np.sin(2 * np.pi * 3 * k / n) + 0.5 * np.cos(2 * np.pi * 7 * k / n) + 0.25
    ft = np.fft.fft(sig)
    assert j(f"N{n}_ERR") < 1e-10, (n, j(f"N{n}_ERR"))
    assert j(f"N{n}_PARS") < 1e-8, (n, j(f"N{n}_PARS"))
    for b in [0, 3, 7]:
        got = j(f"N{n}_B{b}")
        ref = ft[b]
        assert abs(got["reelle"] - ref.real) < 1e-9, (n, b, got, ref)
        assert abs(got["imaginaire"] - ref.imag) < 1e-9, (n, b, got, ref)
        assert abs(got["amplitude"] - abs(ref)) < 1e-9, (n, b, got, ref)
        if abs(ref) > 1e-8:
            assert abs(got["phase"] - math.atan2(ref.imag, ref.real)) < 1e-9, (n, b, got, ref)
    assert abs(j(f"N{n}_SP3") - abs(ft[3])) < 1e-9

print("FFT_NUMPY_OK")
`;
    const py = spawnSync(pythonBin, ['-c', scriptPy], { input: JSON.stringify(val), encoding: 'utf8' });
    expect(py.stderr).toBe('');
    expect(py.status).toBe(0);
    expect(py.stdout.trim()).toBe('FFT_NUMPY_OK');
  }, 60_000);

  it('vérifie la sortie détaillée et les erreurs en français', () => {
    const val = parserSortie(executerNode(SOURCE_PARITE));
    const f8 = JSON.parse(val.F8!);
    expect(f8).toHaveLength(8);
    expect(f8[2].amplitude).toBe(4);
    expect(f8[2].reelle).toBe(0);
    expect(f8[2].imaginaire).toBe(-4);
    expect(f8[0].amplitude).toBe(0);
    expect(f8[0].phase).toBe(0);
    expect(JSON.parse(val.INV8!)).toEqual([0, 1, 0, -1, 0, 1, 0, -1]);
    expect(JSON.parse(val.INV5!)).toEqual([1, 2, 3, 4, 5]);
    expect(val.ERR_FFT_VIDE).toBe('« transformee de fourier de » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.');
    expect(val.ERR_SP_VIDE).toBe('« spectre de » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.');
    expect(val.ERR_IFFT_VIDE).toBe('« transformee inverse de fourier de » attend une liste non vide de points (avec reelle et imaginaire) ; celle-ci est vide.');
  });
});

describe('Z2.5 — parité exacte sur toutes les cibles', () => {
  it.skipIf(!ccPresent)('cible C (-std=c11 -Wall -Wextra -pedantic, ASan/UBSan, H_COMPTER) : sortie identique à Node', () => {
    const ref = normaliserSortie(executerNode(SOURCE_PARITE));
    const res = compiler(SOURCE_PARITE);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProgrammeC(res.application!, { nom: 'z25c', source: 'z25c.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z25-c-'));
    try {
      for (const [chemin, contenu] of fichiers) {
        const cible = join(dossier, chemin);
        mkdirSync(join(cible, '..'), { recursive: true });
        writeFileSync(cible, contenu);
      }
      const srcsMaths = [...fichiers.keys()].filter((f) => f.startsWith('maths/') && f.endsWith('.c')).sort();
      const sanitizers = asanDisponible ? ['-fsanitize=address,undefined', '-fno-omit-frame-pointer'] : [];
      const args = ['-O1', '-std=c11', '-ffp-contract=off', '-Wall', '-Wextra', '-pedantic', '-DH_COMPTER', ...sanitizers, '-o', 'prog', 'programme.c', 'humalis.c', ...srcsMaths, '-lm'];
      const cc = spawnSync(compilateurC, args, { cwd: dossier, encoding: 'utf8' });
      expect(cc.stderr).toBe('');
      expect(cc.status).toBe(0);
      const exec = spawnSync(join(dossier, 'prog'), [], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0' } });
      expect(exec.status, exec.stderr).toBe(0);
      expect(exec.stderr).not.toContain('objets non libérés');
      expect(exec.stderr).not.toMatch(/AddressSanitizer|runtime error/);
      expect(normaliserSortie(exec.stdout.trim())).toBe(ref);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it.skipIf(!swiftcPresent || !surMac)('cible Apple (Swift 6 + Accelerate vDSP) : sortie identique à Node', () => {
    const ref = normaliserSortie(executerNode(SOURCE_PARITE));
    const res = compiler(programme('page "accueil" :', '>titre "Z25"', '>calcul sp = spectre de [0, 1, 0, -1]', '>texte "{sp}"'));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetApple(res.application!, { nom: 'Z25Swift', source: 'z25.humalis' }).fichiers;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z25-swift-'));
    try {
      for (const [chemin, contenu] of fichiers) {
        if (/\/Humalis\/(Valeurs|Formats|Fourier)\.swift$/.test(chemin)) writeFileSync(join(dossier, chemin.split('/').pop()!), contenu);
      }
      const mainSwift = `import Foundation
func j(_ d: Double) -> String { d == d.rounded() && abs(d) < 1e15 ? String(Int64(d)) : String(d) }
func jListe(_ xs: [Double]) -> String { "[" + xs.map(j).joined(separator: ",") + "]" }
func jFft(_ pts: [(amplitude: Double, imaginaire: Double, phase: Double, reelle: Double)]) -> String {
    "[" + pts.map { "{\\"amplitude\\":\\(j($0.amplitude)),\\"imaginaire\\":\\(j($0.imaginaire)),\\"phase\\":\\(j($0.phase)),\\"reelle\\":\\(j($0.reelle))}" }.joined(separator: ",") + "]"
}
let s8: [Double] = [0, 1, 0, -1, 0, 1, 0, -1]
let f8 = transformeeFourierHumalis(s8)
print("F8=" + jFft(f8))
print("SP8=" + jListe(spectreHumalis(s8)))
print("INV8=" + jListe(transformeeInverseFourierHumalis(f8.map { (reelle: $0.reelle, imaginaire: $0.imaginaire) })))
let s5: [Double] = [1, 2, 3, 4, 5]
let f5 = transformeeFourierHumalis(s5)
print("F5=" + jFft(f5))
print("SP5=" + jListe(spectreHumalis(s5)))
print("INV5=" + jListe(transformeeInverseFourierHumalis(f5.map { (reelle: $0.reelle, imaginaire: $0.imaginaire) })))
let s1: [Double] = [7.5]
let f1 = transformeeFourierHumalis(s1)
print("F1=" + jFft(f1))
print("INV1=" + jListe(transformeeInverseFourierHumalis(f1.map { (reelle: $0.reelle, imaginaire: $0.imaginaire) })))
let s6: [Double] = [1, -2, 3, -4, 5, -6]
let f6 = transformeeFourierHumalis(s6)
print("SP6=" + jListe(spectreHumalis(s6)))
print("INV6=" + jListe(transformeeInverseFourierHumalis(f6.map { (reelle: $0.reelle, imaginaire: $0.imaginaire) })))
func err(_ cle: String, _ f: () throws -> Void) {
    do { try f(); print("\\(cle)=AUCUNE") } catch ErreurHumalis.refus(let m) { print("\\(cle)=\\(m)") } catch { print("\\(cle)=\\(error)") }
}
err("ERR_FFT_VIDE") { _ = try transformeeFourierHumalisEssai([]) }
err("ERR_SP_VIDE") { _ = try spectreHumalisEssai([]) }
err("ERR_IFFT_VIDE") { _ = try transformeeInverseFourierHumalisEssai([]) }
`;
      writeFileSync(join(dossier, 'main.swift'), mainSwift);
      const sw = spawnSync('swiftc', ['-swift-version', '6', '-O', '-framework', 'Accelerate', 'Valeurs.swift', 'Formats.swift', 'Fourier.swift', 'main.swift', '-o', 'essai'], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
      expect(sw.stderr).toBe('');
      expect(sw.status).toBe(0);
      const exec = spawnSync(join(dossier, 'essai'), [], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      expect(exec.stderr).toBe('');
      expect(exec.status).toBe(0);
      expect(normaliserSortie(exec.stdout.trim())).toBe(ref);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it.skipIf(!kotlinCache)('cible Android (Kotlin compilé et exécuté sur JVM) : sortie identique à Node', () => {
    const ref = normaliserSortie(executerNode(SOURCE_PARITE));
    const res = compiler(programme('page "accueil" :', '>titre "Z25"', '>calcul sp = spectre de [0, 1, 0, -1]', '>texte "{sp}"'));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetAndroid(res.application!, { nom: 'Z25Kt', source: 'z25.humalis' }).fichiers;
    const lire = (fin: string) => [...fichiers.entries()].find(([k]) => k.endsWith(fin))![1];
    const paquet = lire('/Valeurs.kt').match(/^package (.+)$/m)![1]!;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z25-kt-'));
    try {
      for (const nom of ['Valeurs.kt', 'Formats.kt']) writeFileSync(join(dossier, nom), lire(`/${nom}`));
      const mainKt = `package ${paquet}
fun main() {
    val s8 = listOf(0.0, 1.0, 0.0, -1.0, 0.0, 1.0, 0.0, -1.0)
    val f8 = transformeeFourierHumalis(s8)
    println("F8=" + enJsonHumalis(f8))
    println("SP8=" + enJsonHumalis(spectreHumalis(s8)))
    println("INV8=" + enJsonHumalis(transformeeInverseFourierHumalis(f8)))
    val s5 = listOf(1.0, 2.0, 3.0, 4.0, 5.0)
    val f5 = transformeeFourierHumalis(s5)
    println("F5=" + enJsonHumalis(f5))
    println("SP5=" + enJsonHumalis(spectreHumalis(s5)))
    println("INV5=" + enJsonHumalis(transformeeInverseFourierHumalis(f5)))
    val s1 = listOf(7.5)
    val f1 = transformeeFourierHumalis(s1)
    println("F1=" + enJsonHumalis(f1))
    println("INV1=" + enJsonHumalis(transformeeInverseFourierHumalis(f1)))
    val s6 = listOf(1.0, -2.0, 3.0, -4.0, 5.0, -6.0)
    val f6 = transformeeFourierHumalis(s6)
    println("SP6=" + enJsonHumalis(spectreHumalis(s6)))
    println("INV6=" + enJsonHumalis(transformeeInverseFourierHumalis(f6)))
    fun err(cle: String, bloc: () -> Unit) {
        try { bloc(); println("\$cle=AUCUNE") } catch (e: Exception) { println("\$cle=" + (e.message ?: e.toString())) }
    }
    err("ERR_FFT_VIDE") { transformeeFourierHumalis(emptyList<Double>()) }
    err("ERR_SP_VIDE") { spectreHumalis(emptyList<Double>()) }
    err("ERR_IFFT_VIDE") { transformeeInverseFourierHumalis(emptyList<Any?>()) }
}
`;
      writeFileSync(join(dossier, 'Essai.kt'), mainKt);
      const cpComp = [kotlinCache!.stdlib, kotlinCache!.json].join(delimiter);
      const comp = spawnSync('java', ['-cp', kotlinCache!.compilateur, 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-stdlib', '-no-reflect', '-cp', cpComp, '-d', 'essai.jar', 'Valeurs.kt', 'Formats.kt', 'Essai.kt'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env: { ...process.env, TMPDIR: dossier } });
      expect(comp.status, comp.stderr).toBe(0);
      const exec = spawnSync('java', ['-cp', [join(dossier, 'essai.jar'), kotlinCache!.stdlib, kotlinCache!.json].join(delimiter), `${paquet}.EssaiKt`], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      expect(exec.stderr).toBe('');
      expect(exec.status).toBe(0);
      expect(normaliserSortie(exec.stdout.trim())).toBe(ref);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it.skipIf(!dotnetPresent)('cible Windows (C# compilé et exécuté avec dotnet) : sortie identique à Node', () => {
    const ref = normaliserSortie(executerNode(SOURCE_PARITE));
    const res = compiler(programme('page "accueil" :', '>titre "Z25"', '>calcul sp = spectre de [0, 1, 0, -1]', '>texte "{sp}"'));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetWindows(res.application!, { nom: 'Z25Cs', source: 'z25.humalis' }).fichiers;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z25-cs-'));
    try {
      writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(dossier, 'Valeurs.cs'), fichiers.get('Humalis/Valeurs.cs')!);
      writeFileSync(join(dossier, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n');
      const mainCs = `using System;
using Humalis;
static Liste L(params object?[] xs) => new(xs);
var s8 = L(0.0, 1.0, 0.0, -1.0, 0.0, 1.0, 0.0, -1.0);
var f8 = V.TransformeeFourier(s8);
Console.WriteLine("F8=" + V.EcrireJson(f8));
Console.WriteLine("SP8=" + V.EcrireJson(V.Spectre(s8)));
Console.WriteLine("INV8=" + V.EcrireJson(V.TransformeeInverseFourier(f8)));
var s5 = L(1.0, 2.0, 3.0, 4.0, 5.0);
var f5 = V.TransformeeFourier(s5);
Console.WriteLine("F5=" + V.EcrireJson(f5));
Console.WriteLine("SP5=" + V.EcrireJson(V.Spectre(s5)));
Console.WriteLine("INV5=" + V.EcrireJson(V.TransformeeInverseFourier(f5)));
var s1 = L(7.5);
var f1 = V.TransformeeFourier(s1);
Console.WriteLine("F1=" + V.EcrireJson(f1));
Console.WriteLine("INV1=" + V.EcrireJson(V.TransformeeInverseFourier(f1)));
var s6 = L(1.0, -2.0, 3.0, -4.0, 5.0, -6.0);
var f6 = V.TransformeeFourier(s6);
Console.WriteLine("SP6=" + V.EcrireJson(V.Spectre(s6)));
Console.WriteLine("INV6=" + V.EcrireJson(V.TransformeeInverseFourier(f6)));
static void Err(string cle, Action bloc) { try { bloc(); Console.WriteLine(cle + "=AUCUNE"); } catch (Exception e) { Console.WriteLine(cle + "=" + e.Message); } }
Err("ERR_FFT_VIDE", () => V.TransformeeFourier(L()));
Err("ERR_SP_VIDE", () => V.Spectre(L()));
Err("ERR_IFFT_VIDE", () => V.TransformeeInverseFourier(L()));
`;
      writeFileSync(join(dossier, 'Program.cs'), mainCs);
      const env = { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' };
      const build = spawnSync(dotnetBin, ['build', '-c', 'Release', '-v', 'm', '-o', 'sortie'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env });
      expect(build.status, build.stdout + build.stderr).toBe(0);
      const exec = spawnSync(dotnetBin, [join(dossier, 'sortie', 'Essai.dll')], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env });
      expect(exec.stderr).toBe('');
      expect(exec.status).toBe(0);
      expect(normaliserSortie(exec.stdout.trim())).toBe(ref);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it.skipIf(!godotPresent)('cible Godot (GDScript sans écran) : sortie identique à Node', () => {
    const ref = normaliserSortie(executerNode(SOURCE_PARITE));
    const res = compiler(SOURCE_PARITE);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers, diagnostics } = genererProgrammeGodot(res.application!, { nom: 'z25gd', source: 'z25gd.humalis' });
    expect(diagnostics).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z25-godot-'));
    try {
      mkdirSync(join(dossier, 'projet'), { recursive: true });
      for (const [chemin, contenu] of fichiers) writeFileSync(join(dossier, 'projet', chemin), contenu);
      const exec = spawnSync(godotBin!, ['--headless', '--path', join(dossier, 'projet')], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env: { ...process.env, HUMALIS_DOSSIER: dossier } });
      expect(exec.status, exec.stderr).toBe(0);
      const sortie = exec.stdout.replace(/^Godot Engine v[^\n]*\n\n?/, '').trim();
      expect(normaliserSortie(sortie)).toBe(ref);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);
});
