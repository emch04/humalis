import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC, verifierPourC } from '../src/cibles/c/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProgrammeGodot, verifierLogiqueGodot } from '../src/cibles/godot/gdscript.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

// Essais de « matrice inverse de » sur les matrices aux échelles mêlées, les matrices ordinaires
// (non-régression des sorties propres de main) et la parité exacte sur toutes les cibles :
// --cible programme (Node), C (Accelerate et -DH_SANS_BLAS), Apple (Swift 6), Godot (HUMALIS_GODOT),
// Android (Kotlin si kotlinc est présent) et Windows (C# si dotnet / HUMALIS_DOTNET est présent).

const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;
const swiftcPresent = spawnSync('swiftc', ['--version'], { encoding: 'utf8' }).status === 0;
const numpyPresent = spawnSync('python3', ['-c', 'import numpy'], { encoding: 'utf8' }).status === 0;
const surMac = process.platform === 'darwin';

const cheminGodot = process.env.HUMALIS_GODOT;
const godotPresent = Boolean(cheminGodot && existsSync(cheminGodot));

const cheminKotlinc = process.env.HUMALIS_KOTLINC || 'kotlinc';
const kotlincPresent = spawnSync(cheminKotlinc, ['-version'], { encoding: 'utf8' }).status === 0;

const cheminDotnet = process.env.HUMALIS_DOTNET || 'dotnet';
const dotnetPresent = spawnSync(cheminDotnet, ['--version'], { encoding: 'utf8' }).status === 0;

/** Programme Humalis commun à toutes les cibles : matrices ordinaires + échelles mêlées + bruit flottant. */
const SOURCE_PARITE = programme(
  'programme :',
  // Matrices ordinaires (sorties propres relevées sur main, qui ne doivent pas changer)
  '>afficher matrice inverse de (matrice [[4, 7], [2, 6]])',
  '>afficher matrice inverse de (matrice [[1, 2], [3, 4]])',
  '>afficher matrice inverse de (matrice [[2, 1, 0], [0, 2, 1], [0, 0, 2]])',
  '>afficher matrice inverse de (matrice [[3, 0, 2], [2, 0, -2], [0, 1, 1]])',
  '>afficher matrice inverse de (matrice [[0, 1], [1, 0]])',
  '>afficher en json de (matrice inverse de (matrice [[0,3, 0,6, 0,1], [0,2, 0,4, 0,5], [0,7, 0,1, 0,3]]))',
  // Cas de la consigne et matrices aux échelles mêlées (en texte direct et en JSON)
  '>afficher matrice inverse de (matrice [[1, 0], [0, 0,0000000000000001]])',
  '>afficher matrice inverse de (matrice [[puissance de 10 par -200, 0], [0, 1]])',
  '>afficher matrice inverse de (matrice [[1, 0], [0, puissance de 10 par -300]])',
  '>afficher matrice inverse de (matrice [[1, 1], [0, 0,0000000000000001]])',
  '>afficher matrice inverse de (matrice [[puissance de 10 par 10, 0, 1], [0, 1, 0], [0, 0, puissance de 10 par -10]])',
  '>afficher matrice inverse de (matrice [[1, 2, 0], [3, 4, 0], [0, 0, 0,0000000000000001]])',
  '>afficher en json de (matrice inverse de (matrice [[1, 0], [0, 0,0000000000000001]]))',
  '>afficher en json de (matrice inverse de (matrice [[puissance de 10 par -200, 0], [0, 1]]))',
  '>afficher en json de (matrice inverse de (matrice [[1, 0], [0, puissance de 10 par -300]]))',
  '>afficher en json de (matrice inverse de (matrice [[1, 1], [0, 0,0000000000000001]]))',
  '>afficher en json de (matrice inverse de (matrice [[puissance de 10 par 10, 0, 1], [0, 1, 0], [0, 0, puissance de 10 par -10]]))',
  '>afficher en json de (matrice inverse de (matrice [[1, 2, 0], [3, 4, 0], [0, 0, 0,0000000000000001]]))',
);

/** Sorties exactes relevées sur main avant modification du code pour les matrices ordinaires. */
const SORTIES_ORDINAIRES_MAIN = [
  '[ [ 0.6, -0.7 ], [ -0.2, 0.4 ] ]',
  '[ [ -2, 1 ], [ 1.5, -0.5 ] ]',
  '[ [ 0.5, -0.25, 0.125 ], [ 0, 0.5, -0.25 ], [ 0, 0, 0.5 ] ]',
  '[ [ 0.2, 0.2, 0 ], [ -0.2, 0.3, 1 ], [ 0.2, -0.3, 0 ] ]',
  '[ [ 0, 1 ], [ 1, 0 ] ]',
  '[[0.414201183432,-1.00591715976,1.53846153846],[1.71597633136,0.118343195266,-0.769230769231],[-1.53846153846,2.30769230769,0]]',
];

/** Sorties exactes attendues pour les 6 matrices aux échelles mêlées (texte direct puis JSON). */
const SORTIES_MIXTES_ATTENDUES = [
  '[ [ 1, 0 ], [ 0, 10000000000000000 ] ]',
  '[ [ 1e+200, 0 ], [ 0, 1 ] ]',
  '[ [ 1, 0 ], [ 0, 1e+300 ] ]',
  '[ [ 1, -10000000000000000 ], [ 0, 10000000000000000 ] ]',
  '[ [ 1e-10, 0, -1 ], [ 0, 1, 0 ], [ 0, 0, 10000000000 ] ]',
  '[ [ -2, 1, 0 ], [ 1.5, -0.5, 0 ], [ 0, 0, 10000000000000000 ] ]',
  '[[1,0],[0,10000000000000000]]',
  '[[1e+200,0],[0,1]]',
  '[[1,0],[0,1e+300]]',
  '[[1,-10000000000000000],[0,10000000000000000]]',
  '[[1e-10,0,-1],[0,1,0],[0,0,10000000000]]',
  '[[-2,1,0],[1.5,-0.5,0],[0,0,10000000000000000]]',
];

const LIGNES_PARITE_ATTENDUES = [...SORTIES_ORDINAIRES_MAIN, ...SORTIES_MIXTES_ATTENDUES];
const SORTIE_PARITE_ATTENDUE = LIGNES_PARITE_ATTENDUES.join('\n') + '\n';

/** Programme Humalis pour la matrice de Hilbert 6×6 (sortie JSON). */
const SOURCE_HILBERT6 = programme(
  'programme :',
  '>variable h = []',
  '>pour chaque i de 0 a 5 :',
  '>>variable ligne = []',
  '>>pour chaque j de 0 a 5 :',
  '>>>ajouter (1 / (i + j + 1)) a ligne',
  '>>ajouter ligne a h',
  '>afficher en json de (matrice inverse de (matrice h))',
);

interface ReferencesNumpyInverse {
  diag1e16: number[][];
  diag1e200: number[][];
  diag1e300: number[][];
  triMixte: number[][];
  malEq3x3: number[][];
  bloc3x3: number[][];
  hilbert6: number[][];
}

function calculerReferencesNumpy(): ReferencesNumpyInverse {
  const script = `
import json, numpy as np
cas = {
    "diag1e16": np.array([[1.0, 0.0], [0.0, 1e-16]]),
    "diag1e200": np.array([[1e-200, 0.0], [0.0, 1.0]]),
    "diag1e300": np.array([[1.0, 0.0], [0.0, 1e-300]]),
    "triMixte": np.array([[1.0, 1.0], [0.0, 1e-16]]),
    "malEq3x3": np.array([[1e10, 0.0, 1.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1e-10]]),
    "bloc3x3": np.array([[1.0, 2.0, 0.0], [3.0, 4.0, 0.0], [0.0, 0.0, 1e-16]]),
    "hilbert6": np.array([[1.0 / (i + j + 1.0) for j in range(6)] for i in range(6)]),
}
print(json.dumps({k: np.linalg.inv(v).tolist() for k, v in cas.items()}))
`;
  return JSON.parse(execFileSync('python3', ['-c', script], { encoding: 'utf8', timeout: 30_000 })) as ReferencesNumpyInverse;
}

function executerNode(source: string): string {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const js = genererProgramme(r.application!, { nom: 'essai', source: 'essai.humalis' }).get('programme.mjs')!;
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-inv-node-'));
  try {
    writeFileSync(join(dossier, 'programme.mjs'), js);
    const exec = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
    expect(exec.status, exec.stderr).toBe(0);
    return exec.stdout;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

function comparerMatricesNumpy(obtenu: number[][], attendu: number[][], tolRel: number, tolAbs = 1e-12): void {
  expect(obtenu.length).toBe(attendu.length);
  for (let i = 0; i < attendu.length; i++) {
    expect(obtenu[i]!.length).toBe(attendu[i]!.length);
    for (let j = 0; j < attendu[i]!.length; j++) {
      const a = obtenu[i]![j]!;
      const b = attendu[i]![j]!;
      if (b === 0) {
        expect(Math.abs(a), `pos (${i},${j}) obtenu=${a}, attendu=0`).toBeLessThanOrEqual(tolAbs);
      } else {
        const ecart = Math.abs(a - b);
        const limite = Math.max(tolAbs, tolRel * Math.abs(b));
        expect(ecart, `pos (${i},${j}) obtenu=${a}, attendu=${b}`).toBeLessThanOrEqual(limite);
      }
    }
  }
}

describe('matrice inverse de : matrices ordinaires et échelles mêlées (--cible programme / Node)', () => {
  it('conserve exactement les sorties de main sur les matrices ordinaires et efface le bruit flottant', () => {
    const lignes = executerNode(SOURCE_PARITE).trim().split('\n');
    expect(lignes.slice(0, 6)).toEqual(SORTIES_ORDINAIRES_MAIN);
    // Le coefficient (3, 3) de l'inverse de [[0.3, 0.6, 0.1], [0.2, 0.4, 0.5], [0.7, 0.1, 0.3]] est exactement 0.
    const matBruit = JSON.parse(lignes[5]!) as number[][];
    expect(matBruit[2]![2]).toBe(0);

    // Vérifie aussi l'inverse entière 3×3 du corpus (tests/cible-c/matrices.humalis) sur Node
    const sortieEnt3 = executerNode(programme('programme :', '>afficher matrice inverse de (matrice [[1, 2, 3], [0, 1, 4], [5, 6, 0]])'));
    expect(sortieEnt3).toBe('[ [ -24, 18, 5 ], [ 20, -15, -4 ], [ -5, 4, 1 ] ]\n');
  });

  it('préserve toutes les valeurs vraies des matrices aux échelles mêlées (cas de la consigne inclus)', () => {
    expect(executerNode(SOURCE_PARITE)).toBe(SORTIE_PARITE_ATTENDUE);
  });

  it.skipIf(!numpyPresent)('correspond à NumPy sur toutes les matrices aux échelles mêlées et sur Hilbert 6×6', () => {
    const ref = calculerReferencesNumpy();
    const lignes = executerNode(SOURCE_PARITE).trim().split('\n');
    const [m1, m2, m3, m4, m5, m6] = lignes.slice(12, 18).map((l) => JSON.parse(l) as number[][]);
    comparerMatricesNumpy(m1!, ref.diag1e16, 1e-12);
    comparerMatricesNumpy(m2!, ref.diag1e200, 1e-12);
    comparerMatricesNumpy(m3!, ref.diag1e300, 1e-12);
    comparerMatricesNumpy(m4!, ref.triMixte, 1e-12);
    comparerMatricesNumpy(m5!, ref.malEq3x3, 1e-12);
    comparerMatricesNumpy(m6!, ref.bloc3x3, 1e-12);

    const h6 = JSON.parse(executerNode(SOURCE_HILBERT6).trim()) as number[][];
    comparerMatricesNumpy(h6, ref.hilbert6, 1e-6, 1e-4);
  });
});

describe('matrice inverse de : parité multi-cibles', () => {
  it.skipIf(!ccPresent)('cible C (Accelerate et -DH_SANS_BLAS) : exactement le même texte que Node + Hilbert 6×6 conforme à NumPy', () => {
    const sortieNode = executerNode(SOURCE_PARITE);
    const r = compiler(SOURCE_PARITE);
    expect(verifierPourC(r.application!, 'parite.humalis')).toEqual([]);
    const rh = compiler(SOURCE_HILBERT6);
    expect(verifierPourC(rh.application!, 'hilbert6.humalis')).toEqual([]);

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-inv-c-'));
    try {
      const modes: [string, string[]][] = [
        ...(surMac ? [['accelerate', ['-DH_BLAS_ACCELERATE', '-DACCELERATE_NEW_LAPACK', '-framework', 'Accelerate']] as [string, string[]]] : []),
        ['repli', ['-DH_SANS_BLAS']],
      ];
      const fichiersC = genererProgrammeC(r.application!, { nom: 'parite', source: 'parite.humalis' });
      for (const [chemin, contenu] of fichiersC) {
        const cible = join(dossier, chemin);
        mkdirSync(join(cible, '..'), { recursive: true });
        writeFileSync(cible, contenu);
      }
      const srcsMaths = [...fichiersC.keys()].filter((f) => f.startsWith('maths/') && f.endsWith('.c')).sort();
      for (const [nom, flags] of modes) {
        const bin = join(dossier, `parite_${nom}`);
        const cc = spawnSync(compilateurC, ['-O2', '-std=c11', '-ffp-contract=off', '-Wall', '-Wextra', '-DH_COMPTER', '-o', bin, 'programme.c', 'humalis.c', ...srcsMaths, '-lm', ...flags], { cwd: dossier, encoding: 'utf8' });
        expect(cc.stderr, `compil C ${nom}`).toBe('');
        expect(cc.status, `compil C ${nom}`).toBe(0);
        const exec = spawnSync(bin, [], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
        expect(exec.status, `exec C ${nom}: ${exec.stderr}`).toBe(0);
        expect(exec.stderr, `fuites C ${nom}`).not.toContain('objets non libérés');
        expect(exec.stdout, `sortie C ${nom} attendue`).toBe(SORTIE_PARITE_ATTENDUE);
        expect(exec.stdout, `sortie C ${nom} vs Node`).toBe(sortieNode);
      }

      if (numpyPresent) {
        const ref = calculerReferencesNumpy();
        const sousH = join(dossier, 'h6');
        mkdirSync(sousH);
        const fichiersH = genererProgrammeC(rh.application!, { nom: 'hilbert6', source: 'hilbert6.humalis' });
        for (const [chemin, contenu] of fichiersH) {
          const cible = join(sousH, chemin);
          mkdirSync(join(cible, '..'), { recursive: true });
          writeFileSync(cible, contenu);
        }
        const srcsMathsH = [...fichiersH.keys()].filter((f) => f.startsWith('maths/') && f.endsWith('.c')).sort();
        for (const [nom, flags] of modes) {
          const bin = join(sousH, `h6_${nom}`);
          const cc = spawnSync(compilateurC, ['-O2', '-std=c11', '-ffp-contract=off', '-Wall', '-Wextra', '-DH_COMPTER', '-o', bin, 'programme.c', 'humalis.c', ...srcsMathsH, '-lm', ...flags], { cwd: sousH, encoding: 'utf8' });
          expect(cc.status, `compil H6 C ${nom}: ${cc.stderr}`).toBe(0);
          const exec = spawnSync(bin, [], { cwd: sousH, encoding: 'utf8', timeout: 30_000 });
          expect(exec.status, `exec H6 C ${nom}: ${exec.stderr}`).toBe(0);
          expect(exec.stderr).not.toContain('objets non libérés');
          comparerMatricesNumpy(JSON.parse(exec.stdout.trim()) as number[][], ref.hilbert6, 1e-6, 1e-4);
        }
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it.skipIf(!swiftcPresent)('cible Apple (Swift 6 + Accelerate) : exactement les mêmes sorties que Node + Hilbert 6×6 conforme à NumPy', () => {
    const lignesNode = executerNode(SOURCE_PARITE).trim().split('\n');
    const ra = compiler(programme('page "accueil" :', '>titre "M"', '>calcul m = matrice [[1, 2], [3, 4]]', '>texte "{determinant de m}"'));
    const projet = genererProjetApple(ra.application!, { nom: 'Parite', source: 'parite.humalis' }).fichiers;
    const matricesSwift = [...projet.entries()].find(([k]) => k.endsWith('/Matrices.swift'))![1];

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-inv-swift-'));
    try {
      const mainSwift = `import Foundation
func formaterNombre(_ v: Double) -> String { String(v) }
enum ErreurHumalis: Error { case refus(String) }

func formaterNombreJs(_ x: Double) -> String {
    if x == 0 { return "0" }
    if x == x.rounded() && abs(x) < 1e21 { return String(format: "%.0f", x) }
    var s = String(format: "%.15g", x)
    if let range = s.range(of: "e+") ?? s.range(of: "e-") {
        let debut = s[..<range.upperBound]
        let expStr = String(s[range.upperBound...])
        if let e = Int(expStr) { s = debut + String(e) }
    }
    return s
}
func formaterMatJs(_ m: [[Double]]) -> String {
    "[ " + m.map { l in "[ " + l.map(formaterNombreJs).joined(separator: ", ") + " ]" }.joined(separator: ", ") + " ]"
}
func jsonMatJs(_ m: [[Double]]) -> String {
    "[" + m.map { l in "[" + l.map(formaterNombreJs).joined(separator: ",") + "]" }.joined(separator: ",") + "]"
}

let ordinaires: [[[Double]]] = [
    [[4, 7], [2, 6]],
    [[1, 2], [3, 4]],
    [[2, 1, 0], [0, 2, 1], [0, 0, 2]],
    [[3, 0, 2], [2, 0, -2], [0, 1, 1]],
    [[0, 1], [1, 0]],
]
for m in ordinaires { print(formaterMatJs(inverseMatriceHumalis(m))) }
print(jsonMatJs(inverseMatriceHumalis([[0.3, 0.6, 0.1], [0.2, 0.4, 0.5], [0.7, 0.1, 0.3]])))

let mixtes: [[[Double]]] = [
    [[1, 0], [0, 1e-16]],
    [[1e-200, 0], [0, 1]],
    [[1, 0], [0, 1e-300]],
    [[1, 1], [0, 1e-16]],
    [[1e10, 0, 1], [0, 1, 0], [0, 0, 1e-10]],
    [[1, 2, 0], [3, 4, 0], [0, 0, 1e-16]],
]
for m in mixtes { print(formaterMatJs(inverseMatriceHumalis(m))) }
for m in mixtes { print(jsonMatJs(inverseMatriceHumalis(m))) }

let h6 = (0..<6).map { i in (0..<6).map { j in 1.0 / Double(i + j + 1) } }
print("H6=" + jsonMatJs(inverseMatriceHumalis(h6)))
`;
      writeFileSync(join(dossier, 'Matrices.swift'), matricesSwift);
      writeFileSync(join(dossier, 'main.swift'), mainSwift);
      const comp = spawnSync('swiftc', ['-swift-version', '6', '-O', '-Xcc', '-DACCELERATE_NEW_LAPACK', 'Matrices.swift', 'main.swift', '-o', 'essai'], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
      expect(comp.stderr).toBe('');
      expect(comp.status).toBe(0);
      const exec = spawnSync(join(dossier, 'essai'), [], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
      expect(exec.status, exec.stderr).toBe(0);
      const lignesSwift = exec.stdout.trim().split('\n');
      expect(lignesSwift.slice(0, LIGNES_PARITE_ATTENDUES.length)).toEqual(LIGNES_PARITE_ATTENDUES);
      expect(lignesSwift.slice(0, lignesNode.length)).toEqual(lignesNode);

      if (numpyPresent) {
        const ref = calculerReferencesNumpy();
        const ligneH6 = lignesSwift.find((l) => l.startsWith('H6='))!.slice(3);
        comparerMatricesNumpy(JSON.parse(ligneH6) as number[][], ref.hilbert6, 1e-6, 1e-4);
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it.skipIf(!godotPresent)('cible Godot (GDScript sans écran) : exactement le même texte que Node + Hilbert 6×6 conforme à NumPy', () => {
    const sortieNode = executerNode(SOURCE_PARITE);
    const r = compiler(SOURCE_PARITE);
    expect(verifierLogiqueGodot(r.application!, 'parite.humalis')).toEqual([]);
    const { fichiers, diagnostics } = genererProgrammeGodot(r.application!, { nom: 'parite', source: 'parite.humalis' });
    expect(diagnostics).toEqual([]);

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-inv-godot-'));
    try {
      const projet = join(dossier, 'parite');
      mkdirSync(projet);
      for (const [chemin, contenu] of fichiers) writeFileSync(join(projet, chemin), contenu);
      const exec = spawnSync(cheminGodot!, ['--headless', '--path', projet], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env: { ...process.env, HUMALIS_DOSSIER: dossier } });
      expect(exec.status, exec.stderr).toBe(0);
      const sortieGodot = exec.stdout.replace(/^Godot Engine v[^\n]*\n\n?/, '');
      expect(sortieGodot).toBe(SORTIE_PARITE_ATTENDUE);
      expect(sortieGodot).toBe(sortieNode);

      if (numpyPresent) {
        const ref = calculerReferencesNumpy();
        const rh = compiler(SOURCE_HILBERT6);
        const gh = genererProgrammeGodot(rh.application!, { nom: 'hilbert6', source: 'hilbert6.humalis' });
        expect(gh.diagnostics).toEqual([]);
        const projetH = join(dossier, 'hilbert6');
        mkdirSync(projetH);
        for (const [chemin, contenu] of gh.fichiers) writeFileSync(join(projetH, chemin), contenu);
        const execH = spawnSync(cheminGodot!, ['--headless', '--path', projetH], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env: { ...process.env, HUMALIS_DOSSIER: dossier } });
        expect(execH.status, execH.stderr).toBe(0);
        const sortieH = execH.stdout.replace(/^Godot Engine v[^\n]*\n\n?/, '').trim();
        comparerMatricesNumpy(JSON.parse(sortieH) as number[][], ref.hilbert6, 1e-6, 1e-4);
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it('cible Android (Kotlin) : utilise la règle par ligne et colonne', () => {
    const r = compiler(programme('page "accueil" :', '>titre "M"', '>calcul m = matrice [[1, 0], [0, 0,0000000000000001]]', '>texte "{matrice inverse de m}"'));
    const projet = genererProjetAndroid(r.application!, { nom: 'Parite', source: 'parite.humalis' }).fichiers;
    const valeursKt = [...projet.entries()].find(([k]) => k.endsWith('/Valeurs.kt'))![1];
    expect(valeursKt).not.toContain('plusGrand * 1e-13');
    expect(valeursKt).toContain('minOf(maxLigne[i], maxColonne[j]) * 1e-13');
  });

  it.skipIf(!kotlincPresent)('cible Android (Kotlin via kotlinc) : exactement les mêmes sorties que Node + Hilbert 6×6 conforme à NumPy', () => {
    const lignesNode = executerNode(SOURCE_PARITE).trim().split('\n');
    const r = compiler(programme('page "accueil" :', '>titre "M"', '>calcul m = matrice [[1, 0], [0, 0,0000000000000001]]', '>texte "{matrice inverse de m}"'));
    const projet = genererProjetAndroid(r.application!, { nom: 'Parite', source: 'parite.humalis' }).fichiers;
    const valeursKt = [...projet.entries()].find(([k]) => k.endsWith('/Valeurs.kt'))![1];
    const debut = valeursKt.indexOf('// ─── Les matrices (niveau 5)');
    const fin = valeursKt.indexOf('\nfun anneeHumalis(', debut);
    const extraitMatrices = valeursKt.slice(debut, fin);

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-inv-kt-'));
    try {
      const codeKt = `
fun nombre(v: Any?): Double = when (v) { is Number -> v.toDouble(); else -> 0.0 }
fun formaterNombre(x: Double): String = x.toString()
private fun extraitHumalis(v: Any?): String = v.toString()
private fun collectionLueHumalis(mot: String, v: Any?): List<Any?> = v as List<Any?>
${extraitMatrices}

fun formaterJs(x: Double): String {
    if (x == 0.0) return "0"
    if (x == Math.floor(x) && Math.abs(x) < 1e21) return java.math.BigDecimal.valueOf(x).toBigInteger().toString()
    var s = String.format(java.util.Locale.ROOT, "%.15g", x)
    val idx = s.indexOf('e')
    if (idx >= 0) {
        val mant = s.substring(0, idx).trimEnd('0').trimEnd('.')
        val signe = s[idx + 1]
        val exp = s.substring(idx + 2).toInt()
        s = "\${mant}e\${signe}\${exp}"
    } else if (s.contains('.')) {
        s = s.trimEnd('0').trimEnd('.')
    }
    return s
}
fun formaterMat(m: List<List<Double>>): String = m.joinToString(", ", "[ ", " ]") { l -> l.joinToString(", ", "[ ", " ]") { formaterJs(it) } }
fun jsonMat(m: List<List<Double>>): String = m.joinToString(",", "[", "]") { l -> l.joinToString(",", "[", "]") { formaterJs(it) } }
fun main() {
    val ordinaires = listOf(
        listOf(listOf(4.0, 7.0), listOf(2.0, 6.0)),
        listOf(listOf(1.0, 2.0), listOf(3.0, 4.0)),
        listOf(listOf(2.0, 1.0, 0.0), listOf(0.0, 2.0, 1.0), listOf(0.0, 0.0, 2.0)),
        listOf(listOf(3.0, 0.0, 2.0), listOf(2.0, 0.0, -2.0), listOf(0.0, 1.0, 1.0)),
        listOf(listOf(0.0, 1.0), listOf(1.0, 0.0)),
    )
    for (m in ordinaires) println(formaterMat(inverseMatriceHumalis(m)))
    println(jsonMat(inverseMatriceHumalis(listOf(listOf(0.3, 0.6, 0.1), listOf(0.2, 0.4, 0.5), listOf(0.7, 0.1, 0.3)))))
    val mixtes = listOf(
        listOf(listOf(1.0, 0.0), listOf(0.0, 1e-16)),
        listOf(listOf(1e-200, 0.0), listOf(0.0, 1.0)),
        listOf(listOf(1.0, 0.0), listOf(0.0, 1e-300)),
        listOf(listOf(1.0, 1.0), listOf(0.0, 1e-16)),
        listOf(listOf(1e10, 0.0, 1.0), listOf(0.0, 1.0, 0.0), listOf(0.0, 0.0, 1e-10)),
        listOf(listOf(1.0, 2.0, 0.0), listOf(3.0, 4.0, 0.0), listOf(0.0, 0.0, 1e-16)),
    )
    for (m in mixtes) println(formaterMat(inverseMatriceHumalis(m)))
    for (m in mixtes) println(jsonMat(inverseMatriceHumalis(m)))
    val h6 = List(6) { i -> List(6) { j -> 1.0 / (i + j + 1) } }
    println("H6=" + jsonMat(inverseMatriceHumalis(h6)))
}
`;
      writeFileSync(join(dossier, 'Essai.kt'), codeKt);
      const jar = join(dossier, 'essai.jar');
      const comp = spawnSync(cheminKotlinc, ['Essai.kt', '-include-runtime', '-d', jar], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
      expect(comp.status, comp.stderr).toBe(0);
      const exec = spawnSync('java', ['-jar', jar], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
      expect(exec.status, exec.stderr).toBe(0);
      const lignesKt = exec.stdout.trim().split('\n');
      expect(lignesKt.slice(0, LIGNES_PARITE_ATTENDUES.length)).toEqual(LIGNES_PARITE_ATTENDUES);
      expect(lignesKt.slice(0, lignesNode.length)).toEqual(lignesNode);

      if (numpyPresent) {
        const ref = calculerReferencesNumpy();
        const ligneH6 = lignesKt.find((l) => l.startsWith('H6='))!.slice(3);
        comparerMatricesNumpy(JSON.parse(ligneH6) as number[][], ref.hilbert6, 1e-6, 1e-4);
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it('cible Windows (C#) : utilise la règle par ligne et colonne', () => {
    const r = compiler(programme('page "accueil" :', '>titre "M"', '>calcul m = matrice [[1, 0], [0, 0,0000000000000001]]', '>texte "{matrice inverse de m}"'));
    const projet = genererProjetWindows(r.application!, { nom: 'Parite', source: 'parite.humalis' }).fichiers;
    const valeursCs = [...projet.entries()].find(([k]) => k.endsWith('/Valeurs.cs'))![1];
    expect(valeursCs).not.toContain('plusGrand * 1e-13');
    expect(valeursCs).toContain('Math.Min(maxLigne[i], maxColonne[j]) * 1e-13');
  });

  it.skipIf(!dotnetPresent)('cible Windows (C# via dotnet) : exactement les mêmes sorties que Node + Hilbert 6×6 conforme à NumPy', () => {
    const lignesNode = executerNode(SOURCE_PARITE).trim().split('\n');
    const r = compiler(programme('page "accueil" :', '>titre "M"', '>calcul m = matrice [[1, 0], [0, 0,0000000000000001]]', '>texte "{matrice inverse de m}"'));
    const projet = genererProjetWindows(r.application!, { nom: 'Parite', source: 'parite.humalis' }).fichiers;
    const valeursCs = [...projet.entries()].find(([k]) => k.endsWith('/Valeurs.cs'))![1];

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-inv-cs-'));
    try {
      const tfm = process.env.HUMALIS_DOTNET_TFM || 'net10.0';
      writeFileSync(
        join(dossier, 'Essai.csproj'),
        `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>${tfm}</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>disable</ImplicitUsings>
  </PropertyGroup>
</Project>
`,
      );
      writeFileSync(join(dossier, 'Valeurs.cs'), valeursCs);
      writeFileSync(
        join(dossier, 'Langues.cs'),
        `namespace Humalis;
public static class Langues
{
    public static string Actuelle => "fr";
    public static System.Globalization.CultureInfo Culture => V.Fr;
    public static string T(params (string code, string texte)[] versions) => versions.Length > 0 ? versions[0].texte : "";
}
`,
      );
      const programCs = `using System;
using System.Globalization;
using Humalis;

static string FormaterNombreJs(double x)
{
    if (x == 0) return "0";
    if (x == Math.Truncate(x) && Math.Abs(x) < 1e21) return x.ToString("0", CultureInfo.InvariantCulture);
    var s = x.ToString("G15", CultureInfo.InvariantCulture).Replace("E", "e");
    var idx = s.IndexOf('e');
    if (idx >= 0)
    {
        var signe = s[idx + 1];
        var exp = int.Parse(s[(idx + 2)..], CultureInfo.InvariantCulture);
        s = s[..idx] + "e" + signe + exp.ToString(CultureInfo.InvariantCulture);
    }
    return s;
}

static Liste Mat(double[][] m)
{
    var r = new Liste();
    foreach (var l in m)
    {
        var ligne = new Liste();
        foreach (var x in l) ligne.Add(x);
        r.Add(ligne);
    }
    return r;
}

static string FormaterMatJs(Liste m)
{
    var lignes = new System.Collections.Generic.List<string>();
    foreach (var elem in m)
    {
        var l = (Liste)elem!;
        var vals = new System.Collections.Generic.List<string>();
        foreach (var x in l) vals.Add(FormaterNombreJs(V.N(x)));
        lignes.Add("[ " + string.Join(", ", vals) + " ]");
    }
    return "[ " + string.Join(", ", lignes) + " ]";
}

static string JsonMatJs(Liste m)
{
    var lignes = new System.Collections.Generic.List<string>();
    foreach (var elem in m)
    {
        var l = (Liste)elem!;
        var vals = new System.Collections.Generic.List<string>();
        foreach (var x in l) vals.Add(FormaterNombreJs(V.N(x)));
        lignes.Add("[" + string.Join(",", vals) + "]");
    }
    return "[" + string.Join(",", lignes) + "]";
}

double[][][] ordinaires = [
    [[4, 7], [2, 6]],
    [[1, 2], [3, 4]],
    [[2, 1, 0], [0, 2, 1], [0, 0, 2]],
    [[3, 0, 2], [2, 0, -2], [0, 1, 1]],
    [[0, 1], [1, 0]],
];
foreach (var m in ordinaires) Console.WriteLine(FormaterMatJs(V.InverseMatrice(Mat(m))));
Console.WriteLine(JsonMatJs(V.InverseMatrice(Mat([[0.3, 0.6, 0.1], [0.2, 0.4, 0.5], [0.7, 0.1, 0.3]]))));

double[][][] mixtes = [
    [[1, 0], [0, 1e-16]],
    [[1e-200, 0], [0, 1]],
    [[1, 0], [0, 1e-300]],
    [[1, 1], [0, 1e-16]],
    [[1e10, 0, 1], [0, 1, 0], [0, 0, 1e-10]],
    [[1, 2, 0], [3, 4, 0], [0, 0, 1e-16]],
];
foreach (var m in mixtes) Console.WriteLine(FormaterMatJs(V.InverseMatrice(Mat(m))));
foreach (var m in mixtes) Console.WriteLine(JsonMatJs(V.InverseMatrice(Mat(m))));

var h6 = new double[6][];
for (int i = 0; i < 6; i++)
{
    h6[i] = new double[6];
    for (int j = 0; j < 6; j++) h6[i][j] = 1.0 / (i + j + 1);
}
Console.WriteLine("H6=" + JsonMatJs(V.InverseMatrice(Mat(h6))));
`;
      writeFileSync(join(dossier, 'Program.cs'), programCs);
      const exec = spawnSync(cheminDotnet, ['run', '--nologo'], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
      expect(exec.status, exec.stderr + '\n' + exec.stdout).toBe(0);
      const lignesCs = exec.stdout.trim().split('\n');
      expect(lignesCs.slice(0, LIGNES_PARITE_ATTENDUES.length)).toEqual(LIGNES_PARITE_ATTENDUES);
      expect(lignesCs.slice(0, lignesNode.length)).toEqual(lignesNode);

      if (numpyPresent) {
        const ref = calculerReferencesNumpy();
        const ligneH6 = lignesCs.find((l) => l.startsWith('H6='))!.slice(3);
        comparerMatricesNumpy(JSON.parse(ligneH6) as number[][], ref.hilbert6, 1e-6, 1e-4);
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);
});
