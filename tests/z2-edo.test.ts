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

// Zone 2 (Z2.6) — Équations différentielles ordinaires (EDO) :
// resoudre equation differentielle f depuis y0 de t0 a t1 avec pas h [methode raide]
// Essais comparés à scipy.integrate.solve_ivp (RK45 et BDF/Radau) :
// oscillateur harmonique, ressort amorti (§ 6.5), Lotka-Volterra, système raide de Robertson,
// équation raide linéaire, erreurs en français, et parité sur les 6 cibles.

const pythonBin = process.env.HUMALIS_PYTHON || 'python3';
const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;
const swiftcPresent = spawnSync('swiftc', ['--version'], { encoding: 'utf8' }).status === 0;
const surMac = process.platform === 'darwin';
const dotnetBin = process.env.HUMALIS_DOTNET || 'dotnet';
const dotnetPresent = spawnSync(dotnetBin, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)) ?? false;
const godotBin = process.env.HUMALIS_GODOT;
const godotPresent = !!godotBin && existsSync(godotBin);
const scipyPresent = spawnSync(pythonBin, ['-c', 'import numpy, scipy.integrate'], { encoding: 'utf8' }).status === 0;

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
  const d = mkdtempSync(join(tmpdir(), 'humalis-z26-asan-'));
  try {
    writeFileSync(join(d, 't.c'), 'int main(void) { return 0; }\n');
    return spawnSync(compilateurC, ['-fsanitize=address,undefined', '-o', join(d, 't'), join(d, 't.c')], { encoding: 'utf8' }).status === 0;
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
})();

// Le bloc raide 2 × 2 est couplé et la troisième équation est indépendante.
const SOURCE_PARITE = programme(
  'fonction ressort avec t (nombre) et y (liste de nombres) rend liste de nombres :',
  '>variable pos = element 1 de y',
  '>variable vit = element 2 de y',
  '>rendre [vit, -4 * pos - 0,2 * vit]',
  'fonction raide_lin avec t (nombre) et y (liste de nombres) rend liste de nombres :',
  '>variable u = element 1 de y',
  '>variable v = element 2 de y',
  '>variable w = element 3 de y',
  '>rendre [-1000 * (u - cosinus de t) + 5 * v, 4000 * u - 2000 * v, -2 * w]',
  'programme :',
  '>variable tr1 = resoudre equation differentielle ressort depuis [1, 0] de 0 a 2 avec pas 0,5',
  '>afficher "TR1={en json de tr1}"',
  '>variable tr2 = resoudre equation differentielle raide_lin depuis [0, 0, 1] de 0 a 1 avec pas 0,5 methode raide',
  '>afficher "TR2={en json de tr2}"',
  '>variable tr0 = resoudre equation differentielle ressort depuis [1, 0] de 0 a 0 avec pas 0,1',
  '>afficher "TR0={en json de tr0}"',
  '>essayer :',
  '>>afficher resoudre equation differentielle ressort depuis [] de 0 a 1 avec pas 0,1',
  '>si erreur :',
  '>>afficher "ERR_Y0={raison}"',
  '>essayer :',
  '>>afficher resoudre equation differentielle ressort depuis [1, 0] de 0 a 1 avec pas 0',
  '>si erreur :',
  '>>afficher "ERR_PAS={raison}"',
  '>essayer :',
  '>>afficher resoudre equation differentielle ressort depuis [1, 0] de 2 a 1 avec pas 0,1',
  '>si erreur :',
  '>>afficher "ERR_T={raison}"',
);

function executerNode(source: string): string {
  const res = compiler(source);
  expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const fichiers = genererProgramme(res.application!, { nom: 'z26', source: 'z26.humalis' });
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-z26-node-'));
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

function comparerSortieEdo(obtenu: string, attendu: string): void {
  const l1 = obtenu.split('\n');
  const l2 = attendu.split('\n');
  expect(l1.length).toBe(l2.length);
  for (let i = 0; i < l1.length; i++) {
    const k1 = l1[i]!.indexOf('='), k2 = l2[i]!.indexOf('=');
    expect(l1[i]!.slice(0, k1)).toBe(l2[i]!.slice(0, k2));
    const cle = l1[i]!.slice(0, k1);
    const v1 = l1[i]!.slice(k1 + 1), v2 = l2[i]!.slice(k2 + 1);
    if (cle.startsWith('ERR_')) {
      expect(v1).toBe(v2);
    } else {
      const p1 = JSON.parse(v1) as { t: number; y: number[] }[];
      const p2 = JSON.parse(v2) as { t: number; y: number[] }[];
      expect(p1.length).toBe(p2.length);
      for (let j = 0; j < p1.length; j++) {
        expect(p1[j]!.t).toBe(p2[j]!.t);
        expect(p1[j]!.y.length).toBe(p2[j]!.y.length);
        for (let c = 0; c < p1[j]!.y.length; c++) {
          expect(Math.abs(p1[j]!.y[c]! - p2[j]!.y[c]!)).toBeLessThanOrEqual(1e-11);
        }
      }
    }
  }
}

function parserSortie(sortie: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const ligne of sortie.split('\n')) {
    const i = ligne.indexOf('=');
    if (i > 0) map[ligne.slice(0, i)] = ligne.slice(i + 1);
  }
  return map;
}

describe('Z2.6 — grammaire et typage', () => {
  it('compile avec et sans accents, fonction nommée et fonction anonyme, avec et sans « methode raide »', () => {
    const source = programme(
      'fonction exp_simple avec t (nombre) et y (liste de nombres) rend liste de nombres :',
      '>rendre [element 1 de y]',
      'programme :',
      '>variable a1 = résoudre équation différentielle exp_simple depuis [1] de 0 à 1 avec pas 0,5',
      '>variable a2 = resoudre equation differentielle (t et y donne [-100 * (element 1 de y)]) depuis [1] de 0 a 1 avec pas 0,5 méthode raide',
      '>variable fin1 = element 3 de a1',
      '>variable fin2 = element 3 de a2',
      '>afficher "E1={en json de fin1.y}"',
      '>afficher "E2={en json de fin2.y}"',
    );
    const val = parserSortie(executerNode(source));
    expect(Math.abs(JSON.parse(val.E1!)[0] - Math.E)).toBeLessThan(1e-7);
    expect(Math.abs(JSON.parse(val.E2!)[0])).toBeLessThan(1e-7);
  });

  it('refuse les mauvais types à la compilation avec la ligne', () => {
    const cas = [
      programme('programme :', '>afficher resoudre equation differentielle 42 depuis [1] de 0 a 1 avec pas 0,1'),
      programme('fonction f avec x (nombre) rend liste de nombres :', '>rendre [x]', 'programme :', '>afficher resoudre equation differentielle f depuis [1] de 0 a 1 avec pas 0,1'),
      programme('fonction f avec t (nombre) et y (liste de nombres) rend liste de nombres :', '>rendre y', 'programme :', '>afficher resoudre equation differentielle f depuis ["a"] de 0 a 1 avec pas 0,1'),
      programme('fonction f avec t (nombre) et y (liste de nombres) rend liste de nombres :', '>rendre y', 'programme :', '>afficher resoudre equation differentielle f depuis [1] de "0" a 1 avec pas 0,1'),
      programme('fonction f avec t (nombre) et y (liste de nombres) rend liste de nombres :', '>rendre y', 'programme :', '>afficher resoudre equation differentielle f depuis [1] de 0 a 1 avec pas "0,1"'),
    ];
    for (const src of cas) {
      const res = compiler(src);
      const erreurs = res.diagnostics.filter((d) => d.gravite === 'erreur');
      expect(erreurs.length, src).toBeGreaterThan(0);
      expect(erreurs[0]!.ligne).toBeGreaterThan(0);
    }
  });
});

describe.skipIf(!scipyPresent)('Z2.6 — justesse comparée à scipy.integrate.solve_ivp (RK45 et BDF/Radau)', () => {
  it('résout l’oscillateur harmonique, le ressort amorti (§ 6.5), Lotka-Volterra et le système raide de Robertson', () => {
    const source = programme(
      'fonction harmonique avec t (nombre) et y (liste de nombres) rend liste de nombres :',
      '>rendre [element 2 de y, -(element 1 de y)]',
      'fonction ressort avec t (nombre) et y (liste de nombres) rend liste de nombres :',
      '>variable pos = element 1 de y',
      '>variable vit = element 2 de y',
      '>rendre [vit, -4 * pos - 0,2 * vit]',
      'fonction lotka avec t (nombre) et y (liste de nombres) rend liste de nombres :',
      '>variable proies = element 1 de y',
      '>variable pred = element 2 de y',
      '>rendre [1,5 * proies - 1 * proies * pred, -3 * pred + 1 * proies * pred]',
      'fonction robertson avec t (nombre) et y (liste de nombres) rend liste de nombres :',
      '>variable y1 = element 1 de y',
      '>variable y2 = element 2 de y',
      '>variable y3 = element 3 de y',
      '>rendre [-0,04 * y1 + 10000 * y2 * y3, 0,04 * y1 - 10000 * y2 * y3 - 30000000 * y2 * y2, 30000000 * y2 * y2]',
      'programme :',
      '>variable tr_h = resoudre equation differentielle harmonique depuis [1, 0] de 0 a 6 avec pas 1',
      '>afficher "HARM={en json de tr_h}"',
      '>variable tr_r = resoudre equation differentielle ressort depuis [1, 0] de 0 a 10 avec pas 2',
      '>afficher "RESS={en json de tr_r}"',
      '>variable tr_lv = resoudre equation differentielle lotka depuis [10, 5] de 0 a 5 avec pas 1',
      '>afficher "LOTKA={en json de tr_lv}"',
      '>variable tr_rob = resoudre equation differentielle robertson depuis [1, 0, 0] de 0 a 40 avec pas 10 methode raide',
      '>afficher "ROB={en json de tr_rob}"',
    );
    const val = parserSortie(executerNode(source));
    const scriptPy = `
import json, math, sys, numpy as np
from scipy.integrate import solve_ivp

val = json.loads(sys.stdin.read())
def j(k): return json.loads(val[k])

# 1. Oscillateur harmonique : solution analytique (cos t, -sin t)
harm = j("HARM")
assert len(harm) == 7
for pt in harm:
    t = pt["t"]
    assert abs(pt["y"][0] - math.cos(t)) < 1e-7, (t, pt["y"])
    assert abs(pt["y"][1] - (-math.sin(t))) < 1e-7, (t, pt["y"])

# 2. Ressort amorti (§ 6.5) vs solve_ivp RK45 haute précision
res_r = solve_ivp(lambda t, y: [y[1], -4*y[0] - 0.2*y[1]], [0, 10], [1.0, 0.0], t_eval=[0, 2, 4, 6, 8, 10], method="RK45", rtol=1e-11, atol=1e-13)
ress = j("RESS")
assert len(ress) == 6
for idx, pt in enumerate(ress):
    for c in range(2):
        assert abs(pt["y"][c] - res_r.y[c, idx]) < 1e-7, (idx, c, pt["y"][c], res_r.y[c, idx])

# 3. Lotka-Volterra vs solve_ivp RK45
res_lv = solve_ivp(lambda t, y: [1.5*y[0] - y[0]*y[1], -3*y[1] + y[0]*y[1]], [0, 5], [10.0, 5.0], t_eval=[0, 1, 2, 3, 4, 5], method="RK45", rtol=1e-11, atol=1e-13)
lotka = j("LOTKA")
assert len(lotka) == 6
for idx, pt in enumerate(lotka):
    for c in range(2):
        assert abs(pt["y"][c] - res_lv.y[c, idx]) < 1e-6, (idx, c, pt["y"][c], res_lv.y[c, idx])

# 4. Robertson (raide, raideur 1e7) vs solve_ivp Radau
def robertson(t, y):
    return [-0.04*y[0] + 1e4*y[1]*y[2], 0.04*y[0] - 1e4*y[1]*y[2] - 3e7*y[1]*y[1], 3e7*y[1]*y[1]]
res_rob = solve_ivp(robertson, [0, 40], [1.0, 0.0, 0.0], t_eval=[0, 10, 20, 30, 40], method="Radau", rtol=1e-10, atol=1e-13)
rob = j("ROB")
assert len(rob) == 5
for idx, pt in enumerate(rob):
    for c in range(3):
        ref = res_rob.y[c, idx]
        tol = max(1e-5 * abs(ref), 1e-9)
        assert abs(pt["y"][c] - ref) < tol, (idx, c, pt["y"][c], ref)

print("EDO_SCIPY_OK")
`;
    const py = spawnSync(pythonBin, ['-c', scriptPy], { input: JSON.stringify(val), encoding: 'utf8' });
    expect(py.stderr).toBe('');
    expect(py.status).toBe(0);
    expect(py.stdout.trim()).toBe('EDO_SCIPY_OK');
  }, 60_000);

  it('vérifie les erreurs en français', () => {
    const val = parserSortie(executerNode(SOURCE_PARITE));
    expect(val.ERR_Y0).toBe('« resoudre equation differentielle » attend un état initial non vide (liste de nombres).');
    expect(val.ERR_PAS).toBe('« resoudre equation differentielle » attend un pas strictement positif.');
    expect(val.ERR_T).toBe('« resoudre equation differentielle » attend un temps de fin supérieur ou égal au temps de départ.');
  });
});

describe('Z2.6 — parité sur toutes les cibles', () => {
  it.skipIf(!ccPresent)('cible C (-std=c11 -Wall -Wextra -pedantic, ASan/UBSan, H_COMPTER) : sortie identique à Node', () => {
    const ref = normaliserSortie(executerNode(SOURCE_PARITE));
    const res = compiler(SOURCE_PARITE);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProgrammeC(res.application!, { nom: 'z26c', source: 'z26c.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z26-c-'));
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

  it.skipIf(!swiftcPresent || !surMac)('cible Apple (Swift 6) : sortie identique à Node', () => {
    const ref = normaliserSortie(executerNode(SOURCE_PARITE));
    const res = compiler(programme(
      'fonction ressort avec t (nombre) et y (liste de nombres) rend liste de nombres :',
      '>rendre [element 2 de y, -4 * (element 1 de y) - 0,2 * (element 2 de y)]',
      'page "accueil" :',
      '>titre "Z26"',
      '>calcul tr = resoudre equation differentielle ressort depuis [1, 0] de 0 a 1 avec pas 0,5',
      '>texte "{nombre de tr}"',
    ));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetApple(res.application!, { nom: 'Z26Swift', source: 'z26.humalis' }).fichiers;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z26-swift-'));
    try {
      for (const [chemin, contenu] of fichiers) {
        if (/\/Humalis\/(Valeurs|Formats)\.swift$/.test(chemin)) writeFileSync(join(dossier, chemin.split('/').pop()!), contenu);
      }
      const mainSwift = `import Foundation
func j(_ d: Double) -> String { d == d.rounded() && abs(d) < 1e15 ? String(Int64(d)) : String(d) }
func jListe(_ xs: [Double]) -> String { "[" + xs.map(j).joined(separator: ",") + "]" }
func jTr(_ pts: [(t: Double, y: [Double])]) -> String {
    "[" + pts.map { "{\\"t\\":\\(j($0.t)),\\"y\\":\\(jListe($0.y))}" }.joined(separator: ",") + "]"
}
let ressort: (Double, [Double]) -> [Double] = { _, y in [y[1], -4 * y[0] - 0.2 * y[1]] }
let raideLin: (Double, [Double]) -> [Double] = { t, y in
    let u = y[0], v = y[1], w = y[2]
    return [-1000 * (u - Foundation.cos(t)) + 5 * v, 4000 * u - 2000 * v, -2 * w]
}
print("TR1=" + jTr(resoudreEdoHumalis(ressort, [1, 0], 0, 2, 0.5, false)))
print("TR2=" + jTr(resoudreEdoHumalis(raideLin, [0, 0, 1], 0, 1, 0.5, true)))
print("TR0=" + jTr(resoudreEdoHumalis(ressort, [1, 0], 0, 0, 0.1, false)))
func err(_ cle: String, _ f: () throws -> Void) {
    do { try f(); print("\\(cle)=AUCUNE") } catch ErreurHumalis.refus(let m) { print("\\(cle)=\\(m)") } catch { print("\\(cle)=\\(error)") }
}
err("ERR_Y0") { _ = try resoudreEdoHumalisEssai(ressort, [], 0, 1, 0.1, false) }
err("ERR_PAS") { _ = try resoudreEdoHumalisEssai(ressort, [1, 0], 0, 1, 0, false) }
err("ERR_T") { _ = try resoudreEdoHumalisEssai(ressort, [1, 0], 2, 1, 0.1, false) }
`;
      writeFileSync(join(dossier, 'main.swift'), mainSwift);
      const sw = spawnSync('swiftc', ['-swift-version', '6', '-O', '-framework', 'Accelerate', 'Valeurs.swift', 'Formats.swift', 'main.swift', '-o', 'essai'], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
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
    const res = compiler(programme(
      'fonction ressort avec t (nombre) et y (liste de nombres) rend liste de nombres :',
      '>rendre [element 2 de y, -4 * (element 1 de y) - 0,2 * (element 2 de y)]',
      'page "accueil" :',
      '>titre "Z26"',
      '>calcul tr = resoudre equation differentielle ressort depuis [1, 0] de 0 a 1 avec pas 0,5',
      '>texte "{nombre de tr}"',
    ));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetAndroid(res.application!, { nom: 'Z26Kt', source: 'z26.humalis' }).fichiers;
    const lire = (fin: string) => [...fichiers.entries()].find(([k]) => k.endsWith(fin))![1];
    const paquet = lire('/Valeurs.kt').match(/^package (.+)$/m)![1]!;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z26-kt-'));
    try {
      for (const nom of ['Valeurs.kt', 'Formats.kt']) writeFileSync(join(dossier, nom), lire(`/${nom}`));
      const mainKt = `package ${paquet}
fun main() {
    val ressort = FonctionHumalis(2) { args ->
        val y = args[1] as List<*>
        val pos = nombre(y[0]); val vit = nombre(y[1])
        listOf(vit, -4.0 * pos - 0.2 * vit)
    }
    val raideLin = FonctionHumalis(2) { args ->
        val t = nombre(args[0])
        val y = args[1] as List<*>
        val u = nombre(y[0]); val v = nombre(y[1]); val w = nombre(y[2])
        listOf(-1000.0 * (u - Math.cos(t)) + 5 * v, 4000 * u - 2000 * v, -2 * w)
    }
    println("TR1=" + enJsonHumalis(resoudreEdoHumalis(ressort, listOf(1.0, 0.0), 0.0, 2.0, 0.5, false)))
    println("TR2=" + enJsonHumalis(resoudreEdoHumalis(raideLin, listOf(0.0, 0.0, 1.0), 0.0, 1.0, 0.5, true)))
    println("TR0=" + enJsonHumalis(resoudreEdoHumalis(ressort, listOf(1.0, 0.0), 0.0, 0.0, 0.1, false)))
    fun err(cle: String, bloc: () -> Unit) {
        try { bloc(); println("\$cle=AUCUNE") } catch (e: Exception) { println("\$cle=" + (e.message ?: e.toString())) }
    }
    err("ERR_Y0") { resoudreEdoHumalis(ressort, emptyList<Double>(), 0.0, 1.0, 0.1, false) }
    err("ERR_PAS") { resoudreEdoHumalis(ressort, listOf(1.0, 0.0), 0.0, 1.0, 0.0, false) }
    err("ERR_T") { resoudreEdoHumalis(ressort, listOf(1.0, 0.0), 2.0, 1.0, 0.1, false) }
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
    const res = compiler(programme(
      'fonction ressort avec t (nombre) et y (liste de nombres) rend liste de nombres :',
      '>rendre [element 2 de y, -4 * (element 1 de y) - 0,2 * (element 2 de y)]',
      'page "accueil" :',
      '>titre "Z26"',
      '>calcul tr = resoudre equation differentielle ressort depuis [1, 0] de 0 a 1 avec pas 0,5',
      '>texte "{nombre de tr}"',
    ));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetWindows(res.application!, { nom: 'Z26Cs', source: 'z26.humalis' }).fichiers;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z26-cs-'));
    try {
      writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(dossier, 'Valeurs.cs'), fichiers.get('Humalis/Valeurs.cs')!);
      writeFileSync(join(dossier, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n');
      const mainCs = `using System;
using Humalis;
static Liste L(params object?[] xs) => new(xs);
var ressort = new FonctionHumalis(2, args => {
    var y = (Liste)args[1]!;
    double pos = V.N(y[0]), vit = V.N(y[1]);
    return L(vit, -4.0 * pos - 0.2 * vit);
});
var raideLin = new FonctionHumalis(2, args => {
    double t = V.N(args[0]);
    var y = (Liste)args[1]!;
    double u = V.N(y[0]), v = V.N(y[1]), w = V.N(y[2]);
    return L(-1000.0 * (u - Math.Cos(t)) + 5 * v, 4000 * u - 2000 * v, -2 * w);
});
Console.WriteLine("TR1=" + V.EcrireJson(V.ResoudreEdo(ressort, L(1.0, 0.0), 0.0, 2.0, 0.5, false)));
Console.WriteLine("TR2=" + V.EcrireJson(V.ResoudreEdo(raideLin, L(0.0, 0.0, 1.0), 0.0, 1.0, 0.5, true)));
Console.WriteLine("TR0=" + V.EcrireJson(V.ResoudreEdo(ressort, L(1.0, 0.0), 0.0, 0.0, 0.1, false)));
static void Err(string cle, Action bloc) { try { bloc(); Console.WriteLine(cle + "=AUCUNE"); } catch (Exception e) { Console.WriteLine(cle + "=" + e.Message); } }
Err("ERR_Y0", () => V.ResoudreEdo(ressort, L(), 0.0, 1.0, 0.1, false));
Err("ERR_PAS", () => V.ResoudreEdo(ressort, L(1.0, 0.0), 0.0, 1.0, 0.0, false));
Err("ERR_T", () => V.ResoudreEdo(ressort, L(1.0, 0.0), 2.0, 1.0, 0.1, false));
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
    const { fichiers, diagnostics } = genererProgrammeGodot(res.application!, { nom: 'z26gd', source: 'z26gd.humalis' });
    expect(diagnostics).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z26-godot-'));
    try {
      mkdirSync(join(dossier, 'projet'), { recursive: true });
      for (const [chemin, contenu] of fichiers) writeFileSync(join(dossier, 'projet', chemin), contenu);
      const exec = spawnSync(godotBin!, ['--headless', '--path', join(dossier, 'projet')], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env: { ...process.env, HUMALIS_DOSSIER: dossier } });
      expect(exec.status, exec.stderr).toBe(0);
      const sortie = exec.stdout.replace(/^Godot Engine v[^\n]*\n\n?/, '').trim();
      comparerSortieEdo(normaliserSortie(sortie), ref);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);
});
