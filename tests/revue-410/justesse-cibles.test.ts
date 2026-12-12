import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { genererProgrammeC } from '../../src/cibles/c/projet.js';
import { genererProgrammeGodot } from '../../src/cibles/godot/gdscript.js';
import { genererProgramme } from '../../src/cibles/programme/projet.js';
import { genererProgrammeCpp } from '../../src/cibles/unreal/cpp-logique.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { executerKotlinJvm, outilsJvm } from '../aide-kotlin-jvm.js';

/*
 * « arrondi de », le déterminant, l'inverse, « resoudre systeme » et Cholesky : les mêmes nombres, lancés pour de vrai
 * sur Node, en C (avec et sans Accelerate), en Swift, en Kotlin, en C#, dans Godot et en C++ (Unreal, sans matrices).
 * L'arrondi est jugé par un calcul entier à part, écrit ici, et non par le moteur JavaScript ; le test de Student (la
 * variante de Welch), par une intégrale calculée ici, sans fonction bêta.
 */

const present = (commande: string, args = ['--version']) => spawnSync(commande, args, { encoding: 'utf8' }).status === 0;
const surMac = process.platform === 'darwin';
const cc = process.env.CC || 'cc';
const cxx = process.env.CXX || 'c++';
const dotnet = process.env.HUMALIS_DOTNET || 'dotnet';
const godot = process.env.HUMALIS_GODOT;
const jvm = outilsJvm();

/** Une suite de nombres au hasard, toujours la même. */
function hasard(graine: number) {
  let e = graine >>> 0;
  return () => {
    e = (e + 0x6d2b79f5) >>> 0;
    let t = Math.imul(e ^ (e >>> 15), 1 | e);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** L'arrondi attendu : le nombre tel qu'il s'écrit, en entiers exacts, la moitié s'éloignant de zéro. */
function arrondiAttendu(x: number, chiffres: number): number {
  const [m, e] = Math.abs(x).toExponential().split('e');
  const [a, b = ''] = m!.split('.');
  const entier = BigInt(a + b);
  const puissance = Number(e) - b.length + chiffres; // |x| × 10^chiffres = entier × 10^puissance
  if (puissance >= 0) return x;
  const diviseur = 10n ** BigInt(-puissance);
  const r = Number(`${(2n * entier + diviseur) / (2n * diviseur)}e-${chiffres}`);
  return r === 0 ? 0 : Math.sign(x) * r;
}

const CHIFFRES = [0, 1, 2, 3, 5, 9, 14, 20, 24];
const ARRONDIS = (() => {
  const h = hasard(410);
  return CHIFFRES.map((c) => {
    const l = [1.005, -1.005, 1.0049999999999997, 2.675, 142.785, 8.345, 0.5, -0.5, 1.5, 2.5, -2.5, 0.49999999999999994, 1.725e308, 5e-324,
      -4.4e-9, 0.1 + 0.2, 1234567890.125, 9007199254740991.5, 4503599627370495.5, 1099511627776.005, 1e-7, 0.05, 0.005, 0.045, -0.001];
    // Des moitiés qui s'écrivent telles quelles : k,5 à la position demandée.
    for (let i = 0; i < 40; i++) l.push(Number(`${Math.floor(h() * 10 ** (1 + (i % 9)))}5e-${c + 1}`) * (i % 2 ? -1 : 1));
    // Et des nombres quelconques, de toutes les tailles.
    for (let i = 0; i < 40; i++) l.push((h() * 2 - 1) * 10 ** Math.floor(h() * 24 - 10));
    return { c, l };
  });
})();

const h2 = hasard(2026);
const entier = (n: number) => Math.floor((h2() * 2 - 1) * n);
const PETITES = [
  [[10001, 10000], [10000, 9999]], [[100000001, 100000000], [100000000, 99999999]], [[4, 7], [2, 6]], [[0, 1], [1, 0]],
  [[94906267, 94906266], [94906266, 94906265]], [[1, 2], [3, 4]], [[-3, 5], [2, 9]], [[1000000007, 998244353], [3, 2]],
  ...Array.from({ length: 20 }, () => { const n = 10 ** (1 + Math.floor(h2() * 8)); return [[entier(n), entier(n)], [entier(n), entier(n) || 1]]; }),
].filter(([a, b]) => BigInt(a![0]!) * BigInt(b![1]!) !== BigInt(a![1]!) * BigInt(b![0]!));

/** Des systèmes à virgule dont la solution est entière, avec des zéros : le calcul laisse du bruit (1e-16), jamais l'écran. */
const SYSTEMES = Array.from({ length: 30 }, (_, k) => {
  const n = 2 + (k % 5);
  const dixiemes = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => entier(90) + (i === j ? 100 * n : 0)));
  const x = Array.from({ length: n }, (_, i) => (i % 2 === k % 2 ? 0 : entier(9)));
  return { a: dixiemes.map((l) => l.map((v) => v / 10)), b: dixiemes.map((l) => l.reduce((s, v, j) => s + v * x[j]!, 0) / 10), x: x.map((v) => v + 0) };
});
/** Des systèmes où un petit coefficient est demandé par une équation, ou pèse peu seulement dans l'une d'elles. */
const EXACTS = [
  { a: [[1, 0], [0, 1]], b: [1, 1e-14], x: [1, 1e-14] },
  { a: [[1.5, 0, 0], [0, 1.5, 0], [0, 0, 1.5]], b: [3, 1.5e-15, 0], x: [2, 1e-15, 0] },
  { a: [[1e14, 1, 0], [0, 1, 0], [0, 0, 1]], b: [100000000000001, 1, 0], x: [1, 1, 0] },
  { a: [[0.1, 0.2, 0.7], [0.3, 0.4, 0.9], [1.1, 1.3, 0.5]], b: [0.2, 0.4, 1.3], x: [0, 1, 0] },
];
const CHOLESKYS = [
  { a: [[1e-8, 0], [0, 1e8]], l: [[1e-4, 0], [0, 1e4]] },
  { a: [[4, 2], [2, 10]], l: [[2, 0], [1, 3]] },
  { a: [[1e-12, 2e-6, 0], [2e-6, 13, 0], [0, 0, 1e12]], l: [[1e-6, 0, 0], [2, 3, 0], [0, 0, 1e6]] },
];

/** Le test de Welch : des listes de tailles et de dispersions différentes, là où la variance commune donnerait autre chose. */
const STUDENTS: [number[], number[]][] = [
  [[2, 2], [1, 4, 7]],
  [[12, 14, 15, 13], [10, 11, 9, 12]],
  [[10, 12, 11, 13, 14, 12, 15], [20, 22, 19, 21, 23, 18, 24, 25]],
  [[0.1, 0.1, 0.1], [0.5, 2.5, 1.5, 3.5]],
  [[100.5, 99.5, 100, 101, 98], [60, 140, 95, 120, 81, 133, 70]],
  [[1e-9, 3e-9, 2e-9], [4e-9, 9e-9, 5e-9, 8e-9]],
  [[5, 6, 7, 8], [5, 6, 7, 8]],
  [[3, 3.5, 2.5, 3.1, 2.9, 3.3], [3.2, 3.4]],
];
/** t et p de Welch. p est l'aire des deux queues : ∫cos^(ν-1) de θ à π/2, divisée par ∫ de 0 à π/2 (θ = atan(|t|/√ν)). */
function welch([xs, ys]: [number[], number[]]) {
  const m = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
  const v = (l: number[]) => (l.every((x) => x === l[0]) ? 0 : l.reduce((a, x) => a + (x - m(l)) ** 2, 0) / (l.length - 1) / l.length);
  const [a, b] = [v(xs), v(ys)];
  const nu = (a + b) ** 2 / (a ** 2 / (xs.length - 1) + b ** 2 / (ys.length - 1));
  const t = (m(xs) - m(ys)) / Math.sqrt(a + b);
  // Double exponentielle : exacte même quand la puissance n'est pas entière au bord. sin(φ) avec φ = π/2 - θ.
  const aire = (haut: number) => {
    let s = 0;
    const h = 1 / 128;
    for (let k = -6 / h; k <= 6 / h; k++) {
      const u = k * h;
      const g = (Math.PI / 2) * Math.sinh(u);
      const phi = haut / (1 + Math.exp(-2 * g));
      const poids = (haut / 2) * (Math.PI / 2) * Math.cosh(u) / Math.cosh(g) ** 2;
      if (poids > 0 && phi > 0) s += poids * Math.sin(phi) ** (nu - 1);
    }
    return s * h;
  };
  return { p: aire(Math.atan2(Math.sqrt(nu), Math.abs(t))) / aire(Math.PI / 2), t };
}

const TOUS_SYSTEMES = [...SYSTEMES, ...EXACTS];
const texteJs = (v: unknown) => JSON.stringify(v);
const ARRONDIS_ATTENDUS = ARRONDIS.flatMap(({ c, l }) => l.map((x) => texteJs(arrondiAttendu(x, c))));
const douze = (n: bigint, d: bigint) => {
  // n / d à 12 chiffres significatifs, en entiers exacts.
  const signe = (n < 0n) !== (d < 0n) ? -1 : 1;
  const [p, q] = [n < 0n ? -n : n, d < 0n ? -d : d];
  if (p === 0n) return 0;
  const t = (p * 10n ** 60n) / q;
  const trop = t.toString().length - 12;
  const garde = (t + 5n * 10n ** BigInt(trop - 1)) / 10n ** BigInt(trop);
  return signe * Number(`${garde}e${trop - 60}`);
};
/** Un déterminant entier est exact jusqu'à 2⁵³ ; au-delà, il a 12 chiffres significatifs, comme tout résultat de matrice. */
const DETERMINANTS_ATTENDUS = PETITES.map(([a, b]) => {
  const d = BigInt(a![0]!) * BigInt(b![1]!) - BigInt(a![1]!) * BigInt(b![0]!);
  return texteJs((d < 0n ? -d : d) < 2n ** 53n ? Number(d) : douze(d, 1n));
});
const INVERSES_ATTENDUES = PETITES.map(([a, b]) => {
  const [p, q, r, s] = [BigInt(a![0]!), BigInt(a![1]!), BigInt(b![0]!), BigInt(b![1]!)];
  const d = p * s - q * r;
  return [[douze(s, d), douze(-q, d)], [douze(-r, d), douze(p, d)]];
});
const MATRICES_ATTENDUES = [
  ...INVERSES_ATTENDUES.map(texteJs), ...TOUS_SYSTEMES.map((s) => texteJs(s.x)), ...CHOLESKYS.map((c) => texteJs(c.l)),
];

/** Le programme Humalis : les nombres arrivent par « lire json », tels que JavaScript les écrit. */
const sourceArrondis = ARRONDIS.map(({ c, l }) =>
  `    pour chaque x dans lire json "${JSON.stringify(l)}" :\n        afficher en json de (arrondi de x a ${c} chiffres)\n`).join('');
const virgule = (v: number) => {
  // L'écriture décimale de Humalis (1e-14 s'écrit 0,00000000000001).
  const [m, e] = Math.abs(v).toExponential().split('e');
  const chiffres = m!.replace('.', '');
  const place = 1 + Number(e);
  const corps = place <= 0 ? `0,${'0'.repeat(-place)}${chiffres}` : chiffres.length <= place ? chiffres.padEnd(place, '0') : `${chiffres.slice(0, place)},${chiffres.slice(place)}`;
  return (v < 0 ? '-' : '') + corps;
};
const mat = (m: number[][]) => `matrice [${m.map((l) => `[${l.map(virgule).join(', ')}]`).join(', ')}]`;
const sourceStudents = STUDENTS.map(([x, y]) => `    afficher en json de (test de student de [${x.map(virgule).join(', ')}] et [${y.map(virgule).join(', ')}])\n`).join('');
const sourceMatrices = [
  ...PETITES.map((m) => `    afficher determinant de ${mat(m)}\n`),
  ...PETITES.map((m) => `    afficher en json de (matrice inverse de ${mat(m)})\n`),
  ...TOUS_SYSTEMES.map(({ a, b }) => `    afficher en json de (resoudre systeme ${mat(a)} et [${b.map(virgule).join(', ')}])\n`),
  ...CHOLESKYS.map(({ a }) => `    afficher en json de (decomposition cholesky de ${mat(a)})\n`),
].join('');
const SOURCE = `programme :\n${sourceArrondis}${sourceMatrices}${sourceStudents}`;

/** Compare une sortie complète, en nommant le premier écart de chaque famille. */
function juger(sortie: string, avecMatrices = true) {
  const lignes = sortie.trim().split('\n').map((l) => l.trim());
  const n = ARRONDIS_ATTENDUS.length;
  const cas = ARRONDIS.flatMap(({ c, l }) => l.map((x) => `arrondi de ${x} a ${c} chiffres`));
  const ecarts = ARRONDIS_ATTENDUS.flatMap((a, i) => (lignes[i] === a ? [] : [`${cas[i]} : ${lignes[i]} au lieu de ${a}`]));
  expect(ecarts.slice(0, 8)).toEqual([]);
  if (!avecMatrices) return expect(lignes).toHaveLength(n);
  expect(lignes.slice(n, n + PETITES.length)).toEqual(DETERMINANTS_ATTENDUS);
  const fin = n + PETITES.length + MATRICES_ATTENDUES.length;
  expect(lignes.slice(n + PETITES.length, fin).map((l) => texteJs(JSON.parse(l)))).toEqual(MATRICES_ATTENDUES);
  expect(lignes.slice(fin)).toHaveLength(STUDENTS.length);
  for (const [i, cas] of STUDENTS.entries()) {
    const obtenu = JSON.parse(lignes[fin + i]!) as { p: number; t: number };
    const { p, t } = welch(cas);
    expect(Math.abs(obtenu.t - t), `t de ${texteJs(cas)} : ${obtenu.t} au lieu de ${t}`).toBeLessThanOrEqual(1e-11 * Math.max(1, Math.abs(t)));
    expect(Math.abs(obtenu.p - p), `p de ${texteJs(cas)} : ${obtenu.p} au lieu de ${p}`).toBeLessThanOrEqual(2e-11 * Math.max(1e-3, p));
  }
}

function dansUnDossier<T>(faire: (dossier: string) => T): T {
  const dossier = mkdtempSync(join(tmpdir(), 'justesse-cibles-'));
  try { return faire(dossier); } finally { rmSync(dossier, { recursive: true, force: true }); }
}
function ecrire(dossier: string, fichiers: Iterable<[string, string]>) {
  for (const [f, contenu] of fichiers) {
    mkdirSync(dirname(join(dossier, f)), { recursive: true });
    writeFileSync(join(dossier, f), contenu);
  }
}
function lancer(dossier: string, commande: string, args: string[], env: Record<string, string> = {}) {
  const r = spawnSync(commande, args, { cwd: dossier, encoding: 'utf8', timeout: 170_000, env: { ...process.env, ...env } });
  expect(r.status, `${commande} : ${r.stderr}\n${r.stdout.slice(0, 2000)}`).toBe(0);
  return r.stdout;
}
function application(source: string) {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
}
const PAGE = 'page "accueil" :\n    titre "J"\n    calcul m = matrice [[4, 2], [2, 3]]\n    calcul c = decomposition cholesky de m\n    calcul s = test de student de [1, 2] et [3, 5]\n    texte "{element 1, 1 de c}, {arrondi de 1,5}, {s.p}"\n';
const options = { nom: 'Justesse', source: 'justesse.humalis' };
const CORPUS = JSON.stringify({
  arrondis: ARRONDIS, petites: PETITES, systemes: TOUS_SYSTEMES.map(({ a, b }) => ({ a, b })), choleskys: CHOLESKYS.map((c) => c.a), students: STUDENTS,
});

describe('la justesse des calculs, la même sur toutes les cibles', () => {
  it('le corpus vise bien des moitiés et des zéros', () => {
    expect(arrondiAttendu(1.005, 2)).toBe(1.01);
    expect(arrondiAttendu(1.0049999999999997, 2)).toBe(1);
    expect(arrondiAttendu(-0.5, 0)).toBe(-1);
    expect(ARRONDIS_ATTENDUS.length).toBeGreaterThan(900);
    expect(SYSTEMES.every((s) => s.x.includes(0))).toBe(true);
    expect(DETERMINANTS_ATTENDUS.slice(0, 2)).toEqual(['-1', '-1']);
    // Welch : t = -2/√3 et p = 1 - 2/√10. Avec la variance commune, ce serait t = -2/√5 et p = 0,437.
    expect(welch(STUDENTS[0]!).t).toBeCloseTo(-2 / Math.sqrt(3), 14);
    expect(welch(STUDENTS[0]!).p).toBeCloseTo(1 - 2 / Math.sqrt(10), 13);
    expect(welch(STUDENTS[6]!).p).toBeCloseTo(1, 13);
  });

  it('Node', () => dansUnDossier((d) => {
    ecrire(d, genererProgramme(application(SOURCE), options));
    juger(lancer(d, process.execPath, ['programme.mjs']));
  }), 60_000);

  it.skipIf(!present(cc)).each([...(surMac ? ['Accelerate'] : []), 'sans BLAS'])('C (%s)', (mode) => dansUnDossier((d) => {
    const fichiers = genererProgrammeC(application(SOURCE), options);
    ecrire(d, fichiers);
    const maths = [...fichiers.keys()].filter((f) => f.startsWith('maths/') && f.endsWith('.c'));
    const drapeaux = mode === 'sans BLAS' ? ['-DH_SANS_BLAS'] : ['-DH_BLAS_ACCELERATE', '-DACCELERATE_NEW_LAPACK', '-framework', 'Accelerate'];
    lancer(d, cc, ['-O2', '-std=c11', '-ffp-contract=off', '-Wall', '-Wextra', '-Werror', '-o', 'prog', 'programme.c', 'humalis.c', ...maths, '-lm', ...drapeaux]);
    juger(lancer(d, './prog', []));
  }), 180_000);

  it.skipIf(!present(cxx) || !present(cc))('C++ (la logique d’un jeu Unreal) : les arrondis', () => dansUnDossier((d) => {
    const { fichiers } = genererProgrammeCpp(application(`programme :\n${sourceArrondis}`), { nom: 'justesse', source: 'justesse.humalis' });
    ecrire(d, fichiers);
    const objets = [...fichiers.keys()].filter((f) => f.startsWith('maths/') && f.endsWith('.c')).map((f) => {
      lancer(d, cc, ['-std=c11', '-O1', '-ffp-contract=off', '-c', f, '-o', `${f}.o`]);
      return `${f}.o`;
    });
    lancer(d, cxx, ['-std=c++20', '-O1', '-ffp-contract=off', '-o', 'prog', 'Programme.cpp', 'HumalisExecution.cpp', ...objets]);
    juger(lancer(d, './prog', []), false);
  }), 180_000);

  it.skipIf(!godot || !existsSync(godot))('Godot', () => dansUnDossier((d) => {
    const { fichiers, diagnostics } = genererProgrammeGodot(application(SOURCE), options);
    expect(diagnostics).toEqual([]);
    ecrire(join(d, 'jeu'), fichiers);
    const sortie = lancer(d, godot!, ['--headless', '--path', join(d, 'jeu')], { HUMALIS_DOSSIER: d });
    juger(sortie.replace(/^Godot Engine v[^\n]*\n\n?/, ''));
  }), 180_000);

  it.skipIf(!surMac || !present('swiftc'))('Swift (Accelerate)', () => dansUnDossier((d) => {
    const { fichiers } = genererProjetApple(application(PAGE), options);
    for (const [f, contenu] of fichiers) if (/\/Humalis\/(Valeurs|Formats|Matrices)\.swift$/.test(f)) writeFileSync(join(d, f.split('/').pop()!), contenu);
    writeFileSync(join(d, 'corpus.json'), CORPUS);
    writeFileSync(join(d, 'main.swift'), `import Foundation
struct Arrondis: Decodable { let c: Int; let l: [Double] }
struct Systeme: Decodable { let a: [[Double]]; let b: [Double] }
struct Corpus: Decodable { let arrondis: [Arrondis]; let petites: [[[Double]]]; let systemes: [Systeme]; let choleskys: [[[Double]]]; let students: [[[Double]]] }
func j(_ l: [Double]) -> String { "[" + l.map(texteNombreJsHumalis).joined(separator: ",") + "]" }
func j(_ m: [[Double]]) -> String { "[" + m.map { j($0) }.joined(separator: ",") + "]" }
let corpus = try JSONDecoder().decode(Corpus.self, from: Data(contentsOf: URL(fileURLWithPath: "corpus.json")))
// Les nombres tels que le texte les donne : le lecteur JSON de Foundation passe par une autre route.
for a in corpus.arrondis { for x in a.l { print(texteNombreJsHumalis(arrondi(x, chiffres: a.c))) } }
for m in corpus.petites { print(texteNombreJsHumalis(determinantHumalis(m))) }
for m in corpus.petites { print(j(inverseMatriceHumalis(m))) }
for s in corpus.systemes { print(j(resoudreSystemeHumalis(s.a, s.b))) }
for m in corpus.choleskys { print(j(decompositionCholeskyHumalis(m))) }
for s in corpus.students { let r = testStudentHumalis(s[0], s[1]); print("{\\"p\\":" + texteNombreJsHumalis(r.p) + ",\\"t\\":" + texteNombreJsHumalis(r.t) + "}") }
`);
    lancer(d, 'swiftc', ['-swift-version', '6', '-O', '-Xcc', '-DACCELERATE_NEW_LAPACK', 'Valeurs.swift', 'Formats.swift', 'Matrices.swift', 'main.swift', '-o', 'essai']);
    juger(lancer(d, './essai', []));
  }), 240_000);

  it.skipIf('raison' in jvm)('Kotlin (sur la JVM)', () => dansUnDossier((d) => {
    const { fichiers } = genererProjetAndroid(application(PAGE), options);
    const lire = (fin: string) => [...fichiers.entries()].find(([k]) => k.endsWith(fin))![1];
    const paquet = /^package (.+)$/m.exec(lire('/Valeurs.kt'))![1]!;
    for (const f of ['Valeurs.kt', 'Formats.kt']) writeFileSync(join(d, f), lire(`/${f}`));
    writeFileSync(join(d, 'corpus.json'), CORPUS);
    writeFileSync(join(d, 'Essai.kt'), `package ${paquet}
import java.io.File
fun main() {
    val c = lireJsonHumalis(File("corpus.json").readText()) as Map<*, *>
    for (a in c["arrondis"] as List<*>) { a as Map<*, *>; for (x in a["l"] as List<*>) println(texteNombreJsHumalis(arrondi(x, nombre(a["c"]).toInt()))) }
    for (m in c["petites"] as List<*>) println(texteNombreJsHumalis(determinantHumalis(m)))
    for (m in c["petites"] as List<*>) println(enJsonHumalis(inverseMatriceHumalis(m)))
    for (s in c["systemes"] as List<*>) { s as Map<*, *>; println(enJsonHumalis(resoudreSystemeHumalis(s["a"], s["b"]))) }
    for (m in c["choleskys"] as List<*>) println(enJsonHumalis(decompositionCholeskyHumalis(m)))
    for (s in c["students"] as List<*>) { s as List<*>; println(enJsonHumalis(testStudentHumalis(s[0], s[1]))) }
}
`);
    juger(executerKotlinJvm(jvm, d, ['Valeurs.kt', 'Formats.kt', 'Essai.kt'], `${paquet}.EssaiKt`));
  }), 240_000);

  it.skipIf(!present(dotnet))('C# (.NET)', () => dansUnDossier((d) => {
    const { fichiers } = genererProjetWindows(application(PAGE), options);
    writeFileSync(join(d, 'Valeurs.cs'), [...fichiers.entries()].find(([k]) => k.endsWith('/Valeurs.cs'))![1]);
    writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable></PropertyGroup></Project>\n');
    writeFileSync(join(d, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues\n{\n    public static string Actuelle => "fr";\n    public static System.Globalization.CultureInfo Culture => V.Fr;\n    public static string T(params (string code, string texte)[] versions) => versions.Length > 0 ? versions[0].texte : "";\n}\n');
    writeFileSync(join(d, 'corpus.json'), CORPUS);
    writeFileSync(join(d, 'Program.cs'), `using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using Humalis;
// La culture française écrit la virgule : le calcul ne doit pas en dépendre.
System.Globalization.CultureInfo.CurrentCulture = new System.Globalization.CultureInfo("fr-FR");
static Liste Vec(JsonElement e) { var r = new Liste(); foreach (var x in e.EnumerateArray()) r.Add(x.GetDouble()); return r; }
static Liste Mat(JsonElement e) { var r = new Liste(); foreach (var l in e.EnumerateArray()) r.Add(Vec(l)); return r; }
static string J(object? v) => v is Liste l ? "[" + string.Join(",", l.Select(J)) + "]" : V.TexteNombreJs(V.N(v));
var c = JsonDocument.Parse(File.ReadAllText("corpus.json")).RootElement;
foreach (var a in c.GetProperty("arrondis").EnumerateArray()) foreach (var x in a.GetProperty("l").EnumerateArray()) Console.WriteLine(V.TexteNombreJs(V.Arrondi(x.GetDouble(), a.GetProperty("c").GetInt32())));
foreach (var m in c.GetProperty("petites").EnumerateArray()) Console.WriteLine(J(V.Determinant(Mat(m))));
foreach (var m in c.GetProperty("petites").EnumerateArray()) Console.WriteLine(J(V.InverseMatrice(Mat(m))));
foreach (var s in c.GetProperty("systemes").EnumerateArray()) Console.WriteLine(J(V.ResoudreSysteme(Mat(s.GetProperty("a")), Vec(s.GetProperty("b")))));
foreach (var m in c.GetProperty("choleskys").EnumerateArray()) Console.WriteLine(J(V.DecompositionCholesky(Mat(m))));
foreach (var s in c.GetProperty("students").EnumerateArray()) Console.WriteLine(V.EcrireJson(V.TestStudent(Vec(s[0]), Vec(s[1]))));
`);
    juger(lancer(d, dotnet, ['run', '--nologo']));
  }), 240_000);
});
