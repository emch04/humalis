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

// Essais de l'arrondi à 12 chiffres significatifs des résultats à virgule des matrices
// (`matrice inverse de`, `determinant de`, `a fois b`, `produit scalaire de`) :
// - même texte sur toutes les cibles (Node, C Accelerate et -DH_SANS_BLAS, Swift 6, Godot, C#, Kotlin) ;
// - préservation exacte des entiers issus d'entrées entières, même au-delà de 10^12 ;
// - résultats à 1e-10 près de NumPy sur des matrices aléatoires à virgule de 2×2 à 50×50 ;
// - cas limites : 0.999999999999999 -> 1, 4.000000000000001 -> 4, valeurs proches de 10^12 et 0.5, -0, extrêmes.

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

/** Générateur déterministe (graine fixe) de matrices flottantes bien conditionnées de 2×2 à 50×50. */
function matriceAleatoire(n: number, graine: number): number[][] {
  let etat = graine >>> 0;
  const suivant = () => {
    etat = (Math.imul(etat, 1664525) + 1013904223) >>> 0;
    // Décimales simples à 4 chiffres pour que toutes les cibles lisent exactement le même flottant
    return Math.round(((etat / 4294967296) * 2 - 1) * 10000) / 10000;
  };
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      const v = suivant();
      if (i === j) return Math.round((1 + Math.abs(v) * 0.5) * 10000) / 10000;
      return Math.round((v / (2 * n)) * 1000000) / 1000000;
    }),
  );
}

function vecteurAleatoire(n: number, graine: number): number[] {
  let etat = graine >>> 0;
  return Array.from({ length: n }, () => {
    etat = (Math.imul(etat, 1664525) + 1013904223) >>> 0;
    return Math.round(((etat / 4294967296) * 20 - 10) * 10000) / 10000;
  });
}

const TAILLES_ALEATOIRES = [2, 5, 10, 20, 50] as const;

const CORPUS_ALEATOIRE = TAILLES_ALEATOIRES.map((n) => ({
  n,
  a: matriceAleatoire(n, 1000 + n * 17),
  b: matriceAleatoire(n, 2000 + n * 31),
  u: vecteurAleatoire(n * 4, 3000 + n * 13),
  v: vecteurAleatoire(n * 4, 4000 + n * 29),
}));

const ecrireNombreHumalis = (x: number) => {
  if (Number.isInteger(x)) return String(x);
  return x.toFixed(6).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');
};
const ecrireMatHumalis = (m: number[][]) =>
  `matrice [${m.map((l) => `[${l.map(ecrireNombreHumalis).join(', ')}]`).join(', ')}]`;
const ecrireListeHumalis = (v: number[]) => `[${v.map(ecrireNombreHumalis).join(', ')}]`;

/** Programme Humalis couvrant le cas emblématique, les entiers > 10^12, les cas limites et les matrices 2×2 à 50×50. */
const SOURCE_12_CHIFFRES = programme(
  'programme :',
  // 1. Cas emblématique : [[1, 2, 3], [0, 1, 4], [5, 6, 0]] -> 5 et 1 partout
  '>afficher matrice inverse de (matrice [[1, 2, 3], [0, 1, 4], [5, 6, 0]])',
  // 2. Sortie propre d'avant inchangée
  '>afficher matrice inverse de (matrice [[4, 7], [2, 6]])',
  // 3. Entiers exacts au-delà de 10^12 (produit, déterminant, produit scalaire)
  '>variable pe1 = matrice [[123456789, 1], [0, 1]]',
  '>variable pe2 = matrice [[1000000, 0], [12345, 1]]',
  '>afficher pe1 fois pe2',
  '>afficher determinant de (matrice [[123456789012345, 7], [0, 1]])',
  '>afficher determinant de (matrice [[1000003, 1, 2], [0, 1000033, 3], [0, 0, 123]])',
  '>afficher produit scalaire de [123456789, 12345] et [1000000, 1]',
  // 4. Cas limites : bruit près d'entiers, 0.5 à la limite de 10^12, -0, très grands/petits
  '>afficher produit scalaire de [0,999999999999999] et [1]',
  '>afficher produit scalaire de [4,000000000000001] et [1]',
  '>afficher produit scalaire de [123456789012,5] et [1]',
  '>afficher produit scalaire de [-123456789012,5] et [1]',
  '>afficher produit scalaire de [123456789011,5] et [1]',
  '>afficher produit scalaire de [-0,5, 0,5] et [0, 0]',
  '>afficher matrice inverse de (matrice [[1, 0], [0, puissance de 10 par -300]])',
  '>afficher matrice inverse de (matrice [[puissance de 10 par -200, 0], [0, 1]])',
  // 5. Matrices aléatoires à virgule de 2×2 à 50×50 (produit, inverse, déterminant, produit scalaire)
  ...CORPUS_ALEATOIRE.flatMap(({ n, a, b, u, v }) => [
    `>variable a${n} = ${ecrireMatHumalis(a)}`,
    `>variable b${n} = ${ecrireMatHumalis(b)}`,
    `>afficher en json de (a${n} fois b${n})`,
    `>afficher en json de (matrice inverse de a${n})`,
    `>afficher en json de (determinant de a${n})`,
    `>afficher en json de (produit scalaire de ${ecrireListeHumalis(u)} et ${ecrireListeHumalis(v)})`,
  ]),
);

const ENTETE_ATTENDU = [
  '[ [ -24, 18, 5 ], [ 20, -15, -4 ], [ -5, 4, 1 ] ]',
  '[ [ 0.6, -0.7 ], [ -0.2, 0.4 ] ]',
  '[ [ 123456789012345, 1 ], [ 12345, 1 ] ]',
  '123456789012345',
  '123004428012177',
  '123456789012345',
  '1',
  '4',
  '123456789013',
  '-123456789013',
  '123456789012',
  '0',
  '[ [ 1, 0 ], [ 0, 1e+300 ] ]',
  '[ [ 1e+200, 0 ], [ 0, 1 ] ]',
];

function executerNode(source: string): string {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const js = genererProgramme(r.application!, { nom: 'douze', source: 'douze.humalis' }).get('programme.mjs')!;
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-12-node-'));
  try {
    writeFileSync(join(dossier, 'programme.mjs'), js);
    const exec = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
    expect(exec.status, exec.stderr).toBe(0);
    return exec.stdout;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

interface RefNumpyAleatoire {
  prod: number[][];
  inv: number[][];
  det: number;
  dot: number;
}

function referencesNumpyAleatoires(): Record<string, RefNumpyAleatoire> {
  const donnees = Object.fromEntries(CORPUS_ALEATOIRE.map((c) => [String(c.n), { a: c.a, b: c.b, u: c.u, v: c.v }]));
  const script = `
import json, sys, numpy as np
data = json.loads(sys.stdin.read())
out = {}
for k, v in data.items():
    A = np.array(v["a"], dtype=np.float64)
    B = np.array(v["b"], dtype=np.float64)
    u = np.array(v["u"], dtype=np.float64)
    w = np.array(v["v"], dtype=np.float64)
    out[k] = {
        "prod": (A @ B).tolist(),
        "inv": np.linalg.inv(A).tolist(),
        "det": float(np.linalg.det(A)),
        "dot": float(np.dot(u, w)),
    }
print(json.dumps(out))
`;
  const res = execFileSync('python3', ['-c', script], { input: JSON.stringify(donnees), encoding: 'utf8', timeout: 30_000 });
  return JSON.parse(res) as Record<string, RefNumpyAleatoire>;
}

function verifierProche(obtenu: number, attendu: number, tolRel = 1e-10, tolAbs = 1e-12): void {
  const ecart = Math.abs(obtenu - attendu);
  const limite = Math.max(tolAbs, tolRel * Math.max(Math.abs(obtenu), Math.abs(attendu)));
  expect(ecart, `obtenu=${obtenu}, attendu=${attendu}`).toBeLessThanOrEqual(limite);
}

function verifierMatriceProche(obtenu: number[][], attendu: number[][], tolRel = 1e-10): void {
  expect(obtenu.length).toBe(attendu.length);
  for (let i = 0; i < attendu.length; i++) {
    expect(obtenu[i]!.length).toBe(attendu[i]!.length);
    for (let j = 0; j < attendu[i]!.length; j++) verifierProche(obtenu[i]![j]!, attendu[i]![j]!, tolRel);
  }
}

describe('arrondi à 12 chiffres : --cible programme (Node) et comparaison à NumPy', () => {
  it('produit les sorties exactes attendues (cas 3×3, entiers > 10^12, cas limites 0.5 et -0)', () => {
    const lignes = executerNode(SOURCE_12_CHIFFRES).trim().split('\n');
    expect(lignes.slice(0, ENTETE_ATTENDU.length)).toEqual(ENTETE_ATTENDU);
  });

  it.skipIf(!numpyPresent)('reste à 1e-10 près de NumPy sur les matrices aléatoires de 2×2 à 50×50', () => {
    const ref = referencesNumpyAleatoires();
    const lignes = executerNode(SOURCE_12_CHIFFRES).trim().split('\n');
    let idx = ENTETE_ATTENDU.length;
    for (const n of TAILLES_ALEATOIRES) {
      const attendu = ref[String(n)]!;
      const prod = JSON.parse(lignes[idx++]!) as number[][];
      const inv = JSON.parse(lignes[idx++]!) as number[][];
      const det = JSON.parse(lignes[idx++]!) as number;
      const dot = JSON.parse(lignes[idx++]!) as number;
      verifierMatriceProche(prod, attendu.prod, 1e-10);
      verifierMatriceProche(inv, attendu.inv, 1e-10);
      verifierProche(det, attendu.det, 1e-10);
      verifierProche(dot, attendu.dot, 1e-10);
    }
  });
});

describe('arrondi à 12 chiffres : exactement le même texte sur toutes les cibles (2×2 à 50×50)', () => {
  it.skipIf(!ccPresent)('cible C (Accelerate et -DH_SANS_BLAS) : même texte caractère pour caractère que Node', () => {
    const sortieNode = executerNode(SOURCE_12_CHIFFRES);
    const r = compiler(SOURCE_12_CHIFFRES);
    expect(verifierPourC(r.application!, 'douze.humalis')).toEqual([]);

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-12-c-'));
    try {
      const fichiersC = genererProgrammeC(r.application!, { nom: 'douze', source: 'douze.humalis' });
      for (const [chemin, contenu] of fichiersC) {
        const cible = join(dossier, chemin);
        mkdirSync(join(cible, '..'), { recursive: true });
        writeFileSync(cible, contenu);
      }
      const srcsMaths = [...fichiersC.keys()].filter((f) => f.startsWith('maths/') && f.endsWith('.c')).sort();
      const modes: [string, string[]][] = [
        ...(surMac ? [['accelerate', ['-DH_BLAS_ACCELERATE', '-DACCELERATE_NEW_LAPACK', '-framework', 'Accelerate']] as [string, string[]]] : []),
        ['repli', ['-DH_SANS_BLAS']],
      ];
      for (const [nom, flags] of modes) {
        const bin = join(dossier, `douze_${nom}`);
        const cc = spawnSync(compilateurC, ['-O2', '-std=c11', '-ffp-contract=off', '-Wall', '-Wextra', '-DH_COMPTER', '-o', bin, 'programme.c', 'humalis.c', ...srcsMaths, '-lm', ...flags], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
        expect(cc.stderr, `compil C ${nom}`).toBe('');
        expect(cc.status, `compil C ${nom}`).toBe(0);
        const exec = spawnSync(bin, [], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
        expect(exec.status, `exec C ${nom}: ${exec.stderr}`).toBe(0);
        expect(exec.stderr, `fuites C ${nom}`).not.toContain('objets non libérés');
        expect(exec.stdout.trim().split('\n').slice(0, ENTETE_ATTENDU.length), `entête C ${nom}`).toEqual(ENTETE_ATTENDU);
        expect(exec.stdout, `sortie C ${nom} vs Node`).toBe(sortieNode);
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it.skipIf(!swiftcPresent)('cible Apple (Swift 6 + Accelerate) : même texte caractère pour caractère que Node', () => {
    const lignesNode = executerNode(SOURCE_12_CHIFFRES).trim().split('\n');
    const ra = compiler(programme('page "accueil" :', '>titre "M"', '>calcul m = matrice [[1, 2], [3, 4]]', '>texte "{determinant de m}"'));
    const projet = genererProjetApple(ra.application!, { nom: 'Douze', source: 'douze.humalis' }).fichiers;
    const matricesSwift = [...projet.entries()].find(([k]) => k.endsWith('/Matrices.swift'))![1];

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-12-swift-'));
    try {
      const donneesJson = JSON.stringify(CORPUS_ALEATOIRE);
      writeFileSync(join(dossier, 'corpus.json'), donneesJson);
      const mainSwift = `import Foundation
func formaterNombre(_ v: Double) -> String { String(v) }
enum ErreurHumalis: Error { case refus(String) }

func formaterNombreJs(_ x: Double) -> String {
    if x == 0 { return "0" }
    let ax = abs(x)
    if x == x.rounded() && ax < 1e21 { return String(format: "%.0f", x) }
    var s = String(format: "%.15g", x)
    if ax >= 1e-6 && ax < 1e-4, let idxE = s.firstIndex(of: "e") {
        let neg = s.hasPrefix("-")
        let corps = neg ? String(s.dropFirst()[..<idxE]) : String(s[..<idxE])
        let exp = Int(s[s.index(after: idxE)...]) ?? 0
        let chiffres = corps.replacingOccurrences(of: ".", with: "")
        let zeros = max(0, -exp - 1)
        return (neg ? "-" : "") + "0." + String(repeating: "0", count: zeros) + chiffres
    }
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

print(formaterMatJs(inverseMatriceHumalis([[1, 2, 3], [0, 1, 4], [5, 6, 0]])))
print(formaterMatJs(inverseMatriceHumalis([[4, 7], [2, 6]])))
print(formaterMatJs(produitMatricesHumalis([[123456789, 1], [0, 1]], [[1000000, 0], [12345, 1]])))
print(formaterNombreJs(determinantHumalis([[123456789012345, 7], [0, 1]])))
print(formaterNombreJs(determinantHumalis([[1000003, 1, 2], [0, 1000033, 3], [0, 0, 123]])))
print(formaterNombreJs(produitScalaireHumalis([123456789, 12345], [1000000, 1])))
print(formaterNombreJs(produitScalaireHumalis([0.999999999999999], [1])))
print(formaterNombreJs(produitScalaireHumalis([4.000000000000001], [1])))
print(formaterNombreJs(produitScalaireHumalis([123456789012.5], [1])))
print(formaterNombreJs(produitScalaireHumalis([-123456789012.5], [1])))
print(formaterNombreJs(produitScalaireHumalis([123456789011.5], [1])))
print(formaterNombreJs(produitScalaireHumalis([-0.5, 0.5], [0, 0])))
print(formaterMatJs(inverseMatriceHumalis([[1, 0], [0, 1e-300]])))
print(formaterMatJs(inverseMatriceHumalis([[1e-200, 0], [0, 1]])))

struct Cas: Decodable { let n: Int; let a: [[Double]]; let b: [[Double]]; let u: [Double]; let v: [Double] }
let data = try Data(contentsOf: URL(fileURLWithPath: "corpus.json"))
let corpus = try JSONDecoder().decode([Cas].self, from: data)
for c in corpus {
    print(jsonMatJs(produitMatricesHumalis(c.a, c.b)))
    print(jsonMatJs(inverseMatriceHumalis(c.a)))
    print(formaterNombreJs(determinantHumalis(c.a)))
    print(formaterNombreJs(produitScalaireHumalis(c.u, c.v)))
}
`;
      writeFileSync(join(dossier, 'Matrices.swift'), matricesSwift);
      writeFileSync(join(dossier, 'main.swift'), mainSwift);
      const comp = spawnSync('swiftc', ['-swift-version', '6', '-O', '-Xcc', '-DACCELERATE_NEW_LAPACK', 'Matrices.swift', 'main.swift', '-o', 'essai'], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
      expect(comp.stderr).toBe('');
      expect(comp.status).toBe(0);
      const exec = spawnSync(join(dossier, 'essai'), [], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      expect(exec.status, exec.stderr).toBe(0);
      const lignesSwift = exec.stdout.trim().split('\n');
      expect(lignesSwift.slice(0, ENTETE_ATTENDU.length)).toEqual(ENTETE_ATTENDU);
      expect(lignesSwift).toEqual(lignesNode);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it.skipIf(!godotPresent)('cible Godot (GDScript sans écran) : même texte caractère pour caractère que Node', () => {
    const sortieNode = executerNode(SOURCE_12_CHIFFRES);
    const r = compiler(SOURCE_12_CHIFFRES);
    expect(verifierLogiqueGodot(r.application!, 'douze.humalis')).toEqual([]);
    const { fichiers, diagnostics } = genererProgrammeGodot(r.application!, { nom: 'douze', source: 'douze.humalis' });
    expect(diagnostics).toEqual([]);

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-12-godot-'));
    try {
      const projet = join(dossier, 'douze');
      mkdirSync(projet);
      for (const [chemin, contenu] of fichiers) writeFileSync(join(projet, chemin), contenu);
      const exec = spawnSync(cheminGodot!, ['--headless', '--path', projet], { cwd: dossier, encoding: 'utf8', timeout: 120_000, env: { ...process.env, HUMALIS_DOSSIER: dossier } });
      expect(exec.status, exec.stderr).toBe(0);
      const sortieGodot = exec.stdout.replace(/^Godot Engine v[^\n]*\n\n?/, '');
      expect(sortieGodot.trim().split('\n').slice(0, ENTETE_ATTENDU.length)).toEqual(ENTETE_ATTENDU);
      expect(sortieGodot).toBe(sortieNode);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it('cible Android (Kotlin) : arrondit à 12 chiffres significatifs tout en gardant les entiers exacts', () => {
    const r = compiler(programme('page "accueil" :', '>titre "M"', '>calcul m = matrice [[1, 2], [3, 4]]', '>texte "{determinant de m}"'));
    const projet = genererProjetAndroid(r.application!, { nom: 'Douze', source: 'douze.humalis' }).fichiers;
    const valeursKt = [...projet.entries()].find(([k]) => k.endsWith('/Valeurs.kt'))![1];
    expect(valeursKt).toContain('MathContext(12, java.math.RoundingMode.HALF_UP)');
    expect(valeursKt).toContain('douzeChiffresHumalis');
  });

  it.skipIf(!kotlincPresent)('cible Android (Kotlin via kotlinc) : même texte caractère pour caractère que Node', () => {
    const lignesNode = executerNode(SOURCE_12_CHIFFRES).trim().split('\n');
    const r = compiler(programme('page "accueil" :', '>titre "M"', '>calcul m = matrice [[1, 2], [3, 4]]', '>texte "{determinant de m}"'));
    const projet = genererProjetAndroid(r.application!, { nom: 'Douze', source: 'douze.humalis' }).fichiers;
    const valeursKt = [...projet.entries()].find(([k]) => k.endsWith('/Valeurs.kt'))![1];
    const debut = valeursKt.indexOf('// ─── Les matrices (niveau 5)');
    const fin = valeursKt.indexOf('\nfun anneeHumalis(', debut);
    const extraitMatrices = valeursKt.slice(debut, fin);

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-12-kt-'));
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
    println(formaterMat(inverseMatriceHumalis(listOf(listOf(1.0, 2.0, 3.0), listOf(0.0, 1.0, 4.0), listOf(5.0, 6.0, 0.0)))))
    println(formaterMat(inverseMatriceHumalis(listOf(listOf(4.0, 7.0), listOf(2.0, 6.0)))))
    println(formaterMat(produitMatricesHumalis(listOf(listOf(123456789.0, 1.0), listOf(0.0, 1.0)), listOf(listOf(1000000.0, 0.0), listOf(12345.0, 1.0)))))
    println(formaterJs(determinantHumalis(listOf(listOf(123456789012345.0, 7.0), listOf(0.0, 1.0)))))
    println(formaterJs(determinantHumalis(listOf(listOf(1000003.0, 1.0, 2.0), listOf(0.0, 1000033.0, 3.0), listOf(0.0, 0.0, 123.0)))))
    println(formaterJs(produitScalaireHumalis(listOf(123456789.0, 12345.0), listOf(1000000.0, 1.0))))
    println(formaterJs(produitScalaireHumalis(listOf(0.999999999999999), listOf(1.0))))
    println(formaterJs(produitScalaireHumalis(listOf(4.000000000000001), listOf(1.0))))
    println(formaterJs(produitScalaireHumalis(listOf(123456789012.5), listOf(1.0))))
    println(formaterJs(produitScalaireHumalis(listOf(-123456789012.5), listOf(1.0))))
    println(formaterJs(produitScalaireHumalis(listOf(123456789011.5), listOf(1.0))))
    println(formaterJs(produitScalaireHumalis(listOf(-0.5, 0.5), listOf(0.0, 0.0))))
    println(formaterMat(inverseMatriceHumalis(listOf(listOf(1.0, 0.0), listOf(0.0, 1e-300)))))
    println(formaterMat(inverseMatriceHumalis(listOf(listOf(1e-200, 0.0), listOf(0.0, 1.0)))))
}
`;
      writeFileSync(join(dossier, 'Essai.kt'), codeKt);
      const jar = join(dossier, 'essai.jar');
      const comp = spawnSync(cheminKotlinc, ['Essai.kt', '-include-runtime', '-d', jar], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
      expect(comp.status, comp.stderr).toBe(0);
      const exec = spawnSync('java', ['-jar', jar], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
      expect(exec.status, exec.stderr).toBe(0);
      expect(exec.stdout.trim().split('\n')).toEqual(lignesNode.slice(0, ENTETE_ATTENDU.length));
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it('cible Windows (C#) : arrondit à 12 chiffres significatifs tout en gardant les entiers exacts', () => {
    const r = compiler(programme('page "accueil" :', '>titre "M"', '>calcul m = matrice [[1, 2], [3, 4]]', '>texte "{determinant de m}"'));
    const projet = genererProjetWindows(r.application!, { nom: 'Douze', source: 'douze.humalis' }).fichiers;
    const valeursCs = [...projet.entries()].find(([k]) => k.endsWith('/Valeurs.cs'))![1];
    expect(valeursCs).toContain('DouzeChiffres');
    expect(valeursCs).not.toContain('QuinzeChiffres');
  });

  it.skipIf(!dotnetPresent)('cible Windows (C# via dotnet) : même texte caractère pour caractère que Node (2×2 à 50×50)', () => {
    const lignesNode = executerNode(SOURCE_12_CHIFFRES).trim().split('\n');
    const r = compiler(programme('page "accueil" :', '>titre "M"', '>calcul m = matrice [[1, 2], [3, 4]]', '>texte "{determinant de m}"'));
    const projet = genererProjetWindows(r.application!, { nom: 'Douze', source: 'douze.humalis' }).fichiers;
    const valeursCs = [...projet.entries()].find(([k]) => k.endsWith('/Valeurs.cs'))![1];

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-12-cs-'));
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
      writeFileSync(join(dossier, 'corpus.json'), JSON.stringify(CORPUS_ALEATOIRE));
      const programCs = `using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text.Json;
using Humalis;

static string FormaterNombreJs(double x)
{
    if (x == 0) return "0";
    var ax = Math.Abs(x);
    if (x == Math.Truncate(x) && ax < 1e21) return x.ToString("0", CultureInfo.InvariantCulture);
    var s = x.ToString("G15", CultureInfo.InvariantCulture).Replace("E", "e");
    var idx = s.IndexOf('e');
    if (ax >= 1e-6 && ax < 1e-4 && idx >= 0)
    {
        var neg = s.StartsWith('-');
        var corps = neg ? s[1..idx] : s[..idx];
        var exp = int.Parse(s[(idx + 1)..], CultureInfo.InvariantCulture);
        var chiffres = corps.Replace(".", "");
        return (neg ? "-" : "") + "0." + new string('0', Math.Max(0, -exp - 1)) + chiffres;
    }
    if (idx >= 0)
    {
        var signe = s[idx + 1];
        var exp = int.Parse(s[(idx + 2)..], CultureInfo.InvariantCulture);
        s = s[..idx] + "e" + signe + exp.ToString(CultureInfo.InvariantCulture);
    }
    return s;
}

static Liste Vec(double[] v)
{
    var r = new Liste();
    foreach (var x in v) r.Add(x);
    return r;
}

static Liste Mat(double[][] m)
{
    var r = new Liste();
    foreach (var l in m) r.Add(Vec(l));
    return r;
}

static string FormaterMatJs(Liste m)
{
    var lignes = new List<string>();
    foreach (var elem in m)
    {
        var l = (Liste)elem!;
        var vals = new List<string>();
        foreach (var x in l) vals.Add(FormaterNombreJs(V.N(x)));
        lignes.Add("[ " + string.Join(", ", vals) + " ]");
    }
    return "[ " + string.Join(", ", lignes) + " ]";
}

static string JsonMatJs(Liste m)
{
    var lignes = new List<string>();
    foreach (var elem in m)
    {
        var l = (Liste)elem!;
        var vals = new List<string>();
        foreach (var x in l) vals.Add(FormaterNombreJs(V.N(x)));
        lignes.Add("[" + string.Join(",", vals) + "]");
    }
    return "[" + string.Join(",", lignes) + "]";
}

Console.WriteLine(FormaterMatJs(V.InverseMatrice(Mat([[1, 2, 3], [0, 1, 4], [5, 6, 0]]))));
Console.WriteLine(FormaterMatJs(V.InverseMatrice(Mat([[4, 7], [2, 6]]))));
Console.WriteLine(FormaterMatJs(V.ProduitMatrices(Mat([[123456789, 1], [0, 1]]), Mat([[1000000, 0], [12345, 1]]))));
Console.WriteLine(FormaterNombreJs(V.Determinant(Mat([[123456789012345, 7], [0, 1]]))));
Console.WriteLine(FormaterNombreJs(V.Determinant(Mat([[1000003, 1, 2], [0, 1000033, 3], [0, 0, 123]]))));
Console.WriteLine(FormaterNombreJs(V.ProduitScalaire(Vec([123456789, 12345]), Vec([1000000, 1]))));
Console.WriteLine(FormaterNombreJs(V.ProduitScalaire(Vec([0.999999999999999]), Vec([1]))));
Console.WriteLine(FormaterNombreJs(V.ProduitScalaire(Vec([4.000000000000001]), Vec([1]))));
Console.WriteLine(FormaterNombreJs(V.ProduitScalaire(Vec([123456789012.5]), Vec([1]))));
Console.WriteLine(FormaterNombreJs(V.ProduitScalaire(Vec([-123456789012.5]), Vec([1]))));
Console.WriteLine(FormaterNombreJs(V.ProduitScalaire(Vec([123456789011.5]), Vec([1]))));
Console.WriteLine(FormaterNombreJs(V.ProduitScalaire(Vec([-0.5, 0.5]), Vec([0, 0]))));
Console.WriteLine(FormaterMatJs(V.InverseMatrice(Mat([[1, 0], [0, 1e-300]]))));
Console.WriteLine(FormaterMatJs(V.InverseMatrice(Mat([[1e-200, 0], [0, 1]]))));

using var doc = JsonDocument.Parse(File.ReadAllText("corpus.json"));
static double[] LireVec(JsonElement e)
{
    var r = new List<double>();
    foreach (var x in e.EnumerateArray()) r.Add(x.GetDouble());
    return r.ToArray();
}
static double[][] LireMat(JsonElement e)
{
    var r = new List<double[]>();
    foreach (var l in e.EnumerateArray()) r.Add(LireVec(l));
    return r.ToArray();
}
foreach (var cas in doc.RootElement.EnumerateArray())
{
    var a = Mat(LireMat(cas.GetProperty("a")));
    var b = Mat(LireMat(cas.GetProperty("b")));
    var u = Vec(LireVec(cas.GetProperty("u")));
    var v = Vec(LireVec(cas.GetProperty("v")));
    Console.WriteLine(JsonMatJs(V.ProduitMatrices(a, b)));
    Console.WriteLine(JsonMatJs(V.InverseMatrice(a)));
    Console.WriteLine(FormaterNombreJs(V.Determinant(a)));
    Console.WriteLine(FormaterNombreJs(V.ProduitScalaire(u, v)));
}
`;
      writeFileSync(join(dossier, 'Program.cs'), programCs);
      const exec = spawnSync(cheminDotnet, ['run', '--nologo'], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
      expect(exec.status, exec.stderr + '\n' + exec.stdout).toBe(0);
      const lignesCs = exec.stdout.trim().split('\n');
      expect(lignesCs.slice(0, ENTETE_ATTENDU.length)).toEqual(ENTETE_ATTENDU);
      expect(lignesCs).toEqual(lignesNode);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);
});
