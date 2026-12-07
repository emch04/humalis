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

// Zone 2 (Z2.4) — Systèmes linéaires, valeurs et vecteurs propres, décompositions LU, QR, Cholesky et SVD.
// Essais comparés à NumPy et SciPy, et parité de texte et d'erreurs sur toutes les cibles :
// Node (--cible programme), C (Accelerate + repli -DH_SANS_BLAS), Apple (Swift 6 + Accelerate),
// Android (Kotlin), Windows (C#) et Godot (GDScript).

const pythonBin = process.env.HUMALIS_PYTHON || 'python3';
const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;
const swiftcPresent = spawnSync('swiftc', ['--version'], { encoding: 'utf8' }).status === 0;
const surMac = process.platform === 'darwin';
const dotnetBin = process.env.HUMALIS_DOTNET || 'dotnet';
const dotnetPresent = spawnSync(dotnetBin, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)) ?? false;
const godotBin = process.env.HUMALIS_GODOT;
const godotPresent = !!godotBin && existsSync(godotBin);
const numpyScipyPresent = spawnSync(pythonBin, ['-c', 'import numpy, scipy.linalg'], { encoding: 'utf8' }).status === 0;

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
  const d = mkdtempSync(join(tmpdir(), 'humalis-z24-asan-'));
  try {
    writeFileSync(join(d, 't.c'), 'int main(void) { return 0; }\n');
    return spawnSync(compilateurC, ['-fsanitize=address,undefined', '-o', join(d, 't'), join(d, 't.c')], { encoding: 'utf8' }).status === 0;
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
})();

/** Programme complet exerçant les 7 phrases Z2.4 et leurs erreurs. */
const SOURCE_PARITE = programme(
  'programme :',
  // 1. resoudre systeme a et b (vecteur et matrice)
  '>variable a1 = matrice [[3, 2], [1, 4]]',
  '>variable b1 = [7, 9]',
  '>afficher "SOL1={en json de (resoudre systeme a1 et b1)}"',
  '>variable b2 = matrice [[7, 1], [9, 2]]',
  '>afficher "SOL2={en json de (resoudre systeme a1 et b2)}"',
  '>variable a4 = matrice [[4, 1, 2, 0], [1, 5, 0, 2], [2, 0, 6, 1], [0, 2, 1, 7]]',
  '>variable b4 = [11, 19, 24, 35]',
  '>afficher "SOL4={en json de (resoudre systeme a4 et b4)}"',
  // 2. valeurs propres de m (symétrique, diagonale, rotation complexe, générale 3x3 avec conjuguées)
  '>variable ms = matrice [[4, 1], [1, 3]]',
  '>afficher "VPS={en json de (valeurs propres de ms)}"',
  '>variable mrot = matrice [[0, -1], [1, 0]]',
  '>afficher "VPROT={en json de (valeurs propres de mrot)}"',
  '>variable mgen = matrice [[1, -2, 0], [2, 1, 0], [0, 0, 5]]',
  '>afficher "VPGEN={en json de (valeurs propres de mgen)}"',
  // 3. vecteurs propres de m
  '>variable ds = vecteurs propres de ms',
  '>afficher "VECS_V={en json de ds.valeurs}"',
  '>afficher "VECS_M={en json de ds.vecteurs}"',
  '>variable dgen = vecteurs propres de mgen',
  '>afficher "VECG_V={en json de dgen.valeurs}"',
  '>afficher "VECG_M={en json de dgen.vecteurs}"',
  // 4. decomposition lu de m (carrée avec permutations + rectangulaires 4x3 et 3x4)
  '>variable mlu = matrice [[0, 2, 1], [1, 1, 0], [2, 1, 1]]',
  '>variable lu = decomposition lu de mlu',
  '>afficher "LU_P={en json de lu.p}"',
  '>afficher "LU_L={en json de lu.l}"',
  '>afficher "LU_U={en json de lu.u}"',
  '>afficher "LU_REC={en json de (lu.p fois lu.l fois lu.u)}"',
  '>variable mrect = matrice [[1, 2, 3], [4, 5, 6], [7, 8, 10], [2, 1, 3]]',
  '>variable lur = decomposition lu de mrect',
  '>afficher "LUR_REC={en json de (lur.p fois lur.l fois lur.u)}"',
  // 5. decomposition qr de m (carrée + rectangulaire 4x3 + 3x4)
  '>variable qr = decomposition qr de mlu',
  '>afficher "QR_Q={en json de qr.q}"',
  '>afficher "QR_R={en json de qr.r}"',
  '>variable qrr = decomposition qr de mrect',
  '>afficher "QRR_Q={en json de qrr.q}"',
  '>afficher "QRR_R={en json de qrr.r}"',
  '>afficher "QRR_REC={en json de (qrr.q fois qrr.r)}"',
  // 6. decomposition cholesky de m (2x2 et 4x4)
  '>variable mchol = matrice [[4, 2], [2, 3]]',
  '>variable chol = decomposition cholesky de mchol',
  '>afficher "CHOL2={en json de chol}"',
  '>afficher "CHOL2_REC={en json de (chol fois (transposee de chol))}"',
  '>variable chol4 = decomposition cholesky de a4',
  '>afficher "CHOL4={en json de chol4}"',
  '>afficher "CHOL4_REC={en json de (chol4 fois (transposee de chol4))}"',
  // 7. decomposition svd de m (carrée 3x3 + rectangulaire 4x2 + 2x4 + rang déficient)
  '>variable svd = decomposition svd de mlu',
  '>afficher "SVD_S={en json de svd.valeurs}"',
  '>afficher "SVD_U={en json de svd.u}"',
  '>afficher "SVD_VT={en json de svd.vt}"',
  '>variable m42 = matrice [[3, 1], [1, 3], [2, 0], [0, 2]]',
  '>variable svd42 = decomposition svd de m42',
  '>afficher "SVD42_S={en json de svd42.valeurs}"',
  '>afficher "SVD42_U={en json de svd42.u}"',
  '>afficher "SVD42_VT={en json de svd42.vt}"',
  '>variable m24 = transposee de m42',
  '>variable svd24 = decomposition svd de m24',
  '>afficher "SVD24_S={en json de svd24.valeurs}"',
  '>afficher "SVD24_U={en json de svd24.u}"',
  '>afficher "SVD24_VT={en json de svd24.vt}"',
  '>variable mrang = matrice [[1, 2, 3], [2, 4, 6], [1, 1, 1]]',
  '>variable svdr = decomposition svd de mrang',
  '>afficher "SVDR_S={en json de svdr.valeurs}"',
  // 8. Erreurs en français rattrapées par essayer
  '>essayer :',
  '>>afficher resoudre systeme (matrice [[1, 2], [2, 4]]) et [3, 6]',
  '>si erreur :',
  '>>afficher "ERR_SOL_SING={raison}"',
  '>essayer :',
  '>>afficher resoudre systeme (matrice [[1, 2, 3], [4, 5, 6]]) et [1, 2]',
  '>si erreur :',
  '>>afficher "ERR_SOL_CAR={raison}"',
  '>essayer :',
  '>>afficher resoudre systeme (matrice [[1, 2], [3, 4]]) et [1, 2, 3]',
  '>si erreur :',
  '>>afficher "ERR_SOL_DIM={raison}"',
  '>essayer :',
  '>>afficher valeurs propres de (matrice [[1, 2, 3], [4, 5, 6]])',
  '>si erreur :',
  '>>afficher "ERR_VP_CAR={raison}"',
  '>essayer :',
  '>>afficher vecteurs propres de (matrice [[1, 2, 3], [4, 5, 6]])',
  '>si erreur :',
  '>>afficher "ERR_VEC_CAR={raison}"',
  '>essayer :',
  '>>afficher decomposition cholesky de (matrice [[1, 2], [2, 1]])',
  '>si erreur :',
  '>>afficher "ERR_CHOL_DEF={raison}"',
  '>essayer :',
  '>>afficher decomposition cholesky de (matrice [[4, 1], [2, 3]])',
  '>si erreur :',
  '>>afficher "ERR_CHOL_SYM={raison}"',
  '>essayer :',
  '>>afficher decomposition cholesky de (matrice [[1, 2, 3], [4, 5, 6]])',
  '>si erreur :',
  '>>afficher "ERR_CHOL_CAR={raison}"',
);

function executerNode(source: string): string {
  const res = compiler(source);
  expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const fichiers = genererProgramme(res.application!, { nom: 'z24', source: 'z24.humalis' });
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-z24-node-'));
  try {
    for (const [chemin, contenu] of fichiers) writeFileSync(join(dossier, chemin), contenu);
    return execFileSync(process.execPath, [join(dossier, 'programme.mjs')], { encoding: 'utf8', timeout: 30_000 }).trim();
  } finally {
    rmSync(dossier, { recursive: true, force: true });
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

describe('Z2.4 — grammaire, typage et liaison conditionnelle', () => {
  it('compile les 7 nouvelles phrases (avec et sans accents) et type correctement chaque fiche', () => {
    const source = programme(
      'programme :',
      '>variable mat = matrice [[4, 2], [2, 3]]',
      '>variable vec = [1, 2]',
      '>variable x = résoudre système mat et vec',
      '>variable xm = resoudre systeme mat et (identite de 2)',
      '>variable vp = valeurs propres de mat',
      '>pour chaque v dans vp :',
      '>>afficher "{v.reelle} + {v.imaginaire}i"',
      '>variable dec = vecteurs propres de mat',
      '>afficher dec.valeurs',
      '>afficher mat fois dec.vecteurs',
      '>variable lu = décomposition lu de mat',
      '>afficher lu.p fois lu.l fois lu.u',
      '>variable qr = decomposition qr de mat',
      '>afficher qr.q fois qr.r',
      '>variable chol = decomposition cholesky de mat',
      '>afficher chol fois (transposee de chol)',
      '>variable svd = decomposition svd de mat',
      '>afficher svd.valeurs',
      '>afficher svd.u',
      '>afficher svd.vt',
      '>afficher "{element 1 de x}, {element 1, 1 de xm}"',
    );
    const res = compiler(source);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });

  it('refuse les mauvais types à la compilation avec la ligne et un message clair en français', () => {
    const cas = [
      programme('programme :', '>afficher resoudre systeme "pas une matrice" et [1, 2]'),
      programme('programme :', '>afficher resoudre systeme (matrice [[1, 2], [3, 4]]) et "texte"'),
      programme('programme :', '>afficher valeurs propres de [1, 2]'),
      programme('programme :', '>afficher vecteurs propres de 42'),
      programme('programme :', '>afficher decomposition lu de "abc"'),
      programme('programme :', '>afficher decomposition qr de [1, 2, 3]'),
      programme('programme :', '>afficher decomposition cholesky de 7'),
      programme('programme :', '>afficher decomposition svd de vrai'),
    ];
    for (const src of cas) {
      const res = compiler(src);
      const erreurs = res.diagnostics.filter((d) => d.gravite === 'erreur');
      expect(erreurs.length, src).toBeGreaterThan(0);
      expect(erreurs[0]!.ligne).toBe(2);
      expect(erreurs[0]!.message, src).toContain('attend');
    }
  });

  it('déclenche la liaison BLAS/LAPACK en C et Accelerate sur Apple quand une phrase Z2.4 est utilisée', () => {
    const srcC = compiler(programme('programme :', '>afficher decomposition svd de (matrice [[1, 2], [3, 4]])'));
    expect(srcC.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiersC = genererProgrammeC(srcC.application!, { nom: 'z24c', source: 'z24c.humalis' });
    expect(fichiersC.get('Makefile')!).toContain('H_BLAS_ACCELERATE');
    expect(fichiersC.get('humalis.c')!).toContain('dgesvd_');

    const srcA = compiler(programme('page "accueil" :', '>titre "Z2"', '>calcul m = matrice [[4, 2], [2, 3]]', '>calcul c = decomposition cholesky de m', '>texte "{element 1, 1 de c}"'));
    expect(srcA.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiersA = genererProjetApple(srcA.application!, { nom: 'Z24A', source: 'z24a.humalis' }).fichiers;
    const matSwift = [...fichiersA.entries()].find(([k]) => k.endsWith('/Matrices.swift'))?.[1] ?? '';
    expect(matSwift).toContain('dpotrf_');
  });
});

describe.skipIf(!numpyScipyPresent)('Z2.4 — justesse mathématique comparée à NumPy et SciPy (Node)', () => {
  it('résidus et comparaison directe face à numpy.linalg et scipy.linalg.lu', () => {
    const sortie = executerNode(SOURCE_PARITE);
    const val = parserSortie(sortie);

    // Vérification complète côté Python (NumPy + SciPy) : résidus ‖Ax-b‖, ‖AV-VΛ‖, ‖PLU-A‖, ‖QR-A‖, ‖LLᵀ-A‖, ‖UΣVᵀ-A‖
    const scriptPy = `
import json, sys, numpy as np
from scipy.linalg import lu as scipy_lu

val = json.loads(sys.stdin.read())
def j(k): return json.loads(val[k])

# 1. resoudre systeme
a1 = np.array([[3., 2.], [1., 4.]])
b1 = np.array([7., 9.])
x1 = np.array(j("SOL1"))
assert np.linalg.norm(a1 @ x1 - b1) < 1e-11, (x1, np.linalg.solve(a1, b1))

b2 = np.array([[7., 1.], [9., 2.]])
x2 = np.array(j("SOL2"))
assert np.linalg.norm(a1 @ x2 - b2) < 1e-11

a4 = np.array([[4., 1., 2., 0.], [1., 5., 0., 2.], [2., 0., 6., 1.], [0., 2., 1., 7.]])
b4 = np.array([11., 19., 24., 35.])
x4 = np.array(j("SOL4"))
assert np.linalg.norm(a4 @ x4 - b4) < 1e-10
assert np.allclose(x4, np.linalg.solve(a4, b4), rtol=1e-10, atol=1e-11)

# 2. valeurs propres
def trier_vp(arr):
    return sorted([complex(z) for z in arr], key=lambda z: (round(z.real, 8), round(z.imag, 8)), reverse=True)

for cle, M in [("VPS", np.array([[4., 1.], [1., 3.]])), ("VPROT", np.array([[0., -1.], [1., 0.]])), ("VPGEN", np.array([[1., -2., 0.], [2., 1., 0.], [0., 0., 5.]]))]:
    got = [complex(d["reelle"], d["imaginaire"]) for d in j(cle)]
    ref = trier_vp(np.linalg.eigvals(M))
    assert len(got) == len(ref)
    for g, r in zip(got, ref):
        assert abs(g - r) < 1e-10, (cle, g, r)

# 3. vecteurs propres : ||A V - V B||
def verifier_vp_vec(M, vals, V):
    n = M.shape[0]
    B = np.zeros((n, n))
    i = 0
    while i < n:
        re, im = vals[i]["reelle"], vals[i]["imaginaire"]
        if abs(im) > 1e-12:
            B[i, i] = re
            B[i, i + 1] = im
            B[i + 1, i] = -im
            B[i + 1, i + 1] = re
            i += 2
        else:
            B[i, i] = re
            i += 1
    res = np.linalg.norm(M @ V - V @ B)
    assert res < 1e-10, (res, M @ V, V @ B)

verifier_vp_vec(np.array([[4., 1.], [1., 3.]]), j("VECS_V"), np.array(j("VECS_M")))
verifier_vp_vec(np.array([[1., -2., 0.], [2., 1., 0.], [0., 0., 5.]]), j("VECG_V"), np.array(j("VECG_M")))

# 4. LU comparée à scipy.linalg.lu
mlu = np.array([[0., 2., 1.], [1., 1., 0.], [2., 1., 1.]])
P, L, U = np.array(j("LU_P")), np.array(j("LU_L")), np.array(j("LU_U"))
refP, refL, refU = scipy_lu(mlu)
assert np.linalg.norm(P @ L @ U - mlu) < 1e-11
assert np.allclose(P, refP, atol=1e-12)
assert np.allclose(L, refL, atol=1e-10)
assert np.allclose(U, refU, atol=1e-10)
assert np.linalg.norm(np.array(j("LU_REC")) - mlu) < 1e-11

mrect = np.array([[1., 2., 3.], [4., 5., 6.], [7., 8., 10.], [2., 1., 3.]])
assert np.linalg.norm(np.array(j("LUR_REC")) - mrect) < 1e-10

# 5. QR comparée à numpy.linalg.qr
for cleQ, cleR, M in [("QR_Q", "QR_R", mlu), ("QRR_Q", "QRR_R", mrect)]:
    Q, R = np.array(j(cleQ)), np.array(j(cleR))
    k = min(M.shape)
    assert np.linalg.norm(Q @ R - M) < 1e-10
    assert np.linalg.norm(Q.T @ Q - np.eye(k)) < 1e-10
    assert np.all(np.diag(R) >= -1e-12)
    for row in range(k):
        for col in range(row):
            assert abs(R[row, col]) < 1e-12

# 6. Cholesky comparée à numpy.linalg.cholesky
for cle, M in [("CHOL2", np.array([[4., 2.], [2., 3.]])), ("CHOL4", a4)]:
    L = np.array(j(cle))
    ref = np.linalg.cholesky(M)
    assert np.allclose(L, ref, atol=1e-10)
    assert np.linalg.norm(L @ L.T - M) < 1e-10

# 7. SVD comparée à numpy.linalg.svd
for cleU, cleS, cleVt, M in [
    ("SVD_U", "SVD_S", "SVD_VT", mlu),
    ("SVD42_U", "SVD42_S", "SVD42_VT", np.array([[3., 1.], [1., 3.], [2., 0.], [0., 2.]])),
    ("SVD24_U", "SVD24_S", "SVD24_VT", np.array([[3., 1., 2., 0.], [1., 3., 0., 2.]])),
]:
    U, s, Vt = np.array(j(cleU)), np.array(j(cleS)), np.array(j(cleVt))
    refS = np.linalg.svd(M, compute_uv=False)
    assert np.allclose(s, refS, atol=1e-10)
    assert np.linalg.norm(U @ np.diag(s) @ Vt - M) < 1e-10
    k = min(M.shape)
    assert np.linalg.norm(U.T @ U - np.eye(k)) < 1e-10
    assert np.linalg.norm(Vt @ Vt.T - np.eye(k)) < 1e-10

sr = np.array(j("SVDR_S"))
refSr = np.linalg.svd(np.array([[1., 2., 3.], [2., 4., 6.], [1., 1., 1.]]), compute_uv=False)
assert np.allclose(sr, refSr, atol=1e-10)
assert sr[-1] == 0.0
print("SCIPY_OK")
`;
    const py = spawnSync(pythonBin, ['-c', scriptPy], { input: JSON.stringify(val), encoding: 'utf8' });
    expect(py.stderr).toBe('');
    expect(py.status).toBe(0);
    expect(py.stdout.trim()).toBe('SCIPY_OK');

    // Vérification exacte des messages d'erreur en français
    expect(val.ERR_SOL_SING).toBe("« resoudre systeme » : ce système n'a pas de solution unique (la matrice n'est pas inversible).");
    expect(val.ERR_SOL_CAR).toBe('« resoudre systeme » se calcule sur une matrice carrée ; celle-ci a 2 lignes et 3 colonnes.');
    expect(val.ERR_SOL_DIM).toBe('« resoudre systeme » : la matrice a 2 lignes, le second membre en a 3 ; il en faut autant.');
    expect(val.ERR_VP_CAR).toBe('« valeurs propres de » se calcule sur une matrice carrée ; celle-ci a 2 lignes et 3 colonnes.');
    expect(val.ERR_VEC_CAR).toBe('« vecteurs propres de » se calcule sur une matrice carrée ; celle-ci a 2 lignes et 3 colonnes.');
    expect(val.ERR_CHOL_DEF).toBe("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.");
    expect(val.ERR_CHOL_SYM).toBe("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.");
    expect(val.ERR_CHOL_CAR).toBe('« decomposition cholesky de » se calcule sur une matrice carrée ; celle-ci a 2 lignes et 3 colonnes.');
  });
});

describe('Z2.4 — parité exacte caractère pour caractère sur toutes les cibles', () => {
  it.skipIf(!ccPresent)('cible C (Accelerate + repli -DH_SANS_BLAS avec ASan/UBSan et H_COMPTER) : sortie identique à Node', () => {
    const ref = executerNode(SOURCE_PARITE);
    const res = compiler(SOURCE_PARITE);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProgrammeC(res.application!, { nom: 'z24c', source: 'z24c.humalis' });
    const modes: Array<'blas' | 'repli'> = surMac ? ['blas', 'repli'] : ['repli'];
    for (const mode of modes) {
      const dossier = mkdtempSync(join(tmpdir(), `humalis-z24-c-${mode}-`));
      try {
        for (const [chemin, contenu] of fichiers) writeFileSync(join(dossier, chemin), contenu);
        const flagsMode = mode === 'blas' && surMac
          ? ['-DH_BLAS_ACCELERATE', '-DACCELERATE_NEW_LAPACK', '-framework', 'Accelerate']
          : ['-DH_SANS_BLAS'];
        const sanitizers = mode === 'repli' && asanDisponible ? ['-fsanitize=address,undefined', '-fno-omit-frame-pointer'] : [];
        const args = [mode === 'blas' ? '-O2' : '-O1', '-std=c11', '-ffp-contract=off', '-Wall', '-Wextra', ...(mode === 'repli' ? ['-pedantic'] : []), '-DH_COMPTER', ...sanitizers, '-o', 'prog', 'programme.c', 'humalis.c', '-lm', ...flagsMode];
        const cc = spawnSync(compilateurC, args, { cwd: dossier, encoding: 'utf8' });
        expect(cc.stderr, `C mode=${mode}`).toBe('');
        expect(cc.status, `C mode=${mode}`).toBe(0);
        const exec = spawnSync(join(dossier, 'prog'), [], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0' } });
        expect(exec.status, exec.stderr).toBe(0);
        expect(exec.stderr).not.toContain('objets non libérés');
        expect(exec.stderr).not.toMatch(/AddressSanitizer|runtime error/);
        expect(exec.stdout.trim(), `parité C mode=${mode}`).toBe(ref);
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
    }
  }, 120_000);

  it.skipIf(!swiftcPresent || !surMac)('cible Apple (Swift 6 + Accelerate) : sortie identique à Node', () => {
    const ref = executerNode(SOURCE_PARITE);
    const res = compiler(programme(
      'page "accueil" :',
      '>titre "Z2"',
      '>calcul m = matrice [[4, 2], [2, 3]]',
      '>calcul c = decomposition cholesky de m',
      '>texte "{element 1, 1 de c}"',
    ));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetApple(res.application!, { nom: 'Z24Swift', source: 'z24.humalis' }).fichiers;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z24-swift-'));
    try {
      for (const [chemin, contenu] of fichiers) {
        if (/\/Humalis\/(Valeurs|Formats|Matrices)\.swift$/.test(chemin)) writeFileSync(join(dossier, chemin.split('/').pop()!), contenu);
      }
      const mainSwift = `import Foundation
func j(_ v: Any) -> String {
    if let d = v as? Double { return d == d.rounded() && abs(d) < 1e15 ? String(Int64(d)) : String(d) }
    if let a = v as? [Double] { return "[" + a.map { j($0) }.joined(separator: ",") + "]" }
    if let m = v as? [[Double]] { return "[" + m.map { j($0) }.joined(separator: ",") + "]" }
    if let vs = v as? [(reelle: Double, imaginaire: Double)] {
        return "[" + vs.map { "{\\"imaginaire\\":\\(j($0.imaginaire)),\\"reelle\\":\\(j($0.reelle))}" }.joined(separator: ",") + "]"
    }
    return "\\(v)"
}
let a1: [[Double]] = [[3, 2], [1, 4]]
let b1: [Double] = [7, 9]
print("SOL1=" + j(resoudreSystemeHumalis(a1, b1)))
let b2: [[Double]] = [[7, 1], [9, 2]]
print("SOL2=" + j(resoudreSystemeMatriceHumalis(a1, b2)))
let a4: [[Double]] = [[4, 1, 2, 0], [1, 5, 0, 2], [2, 0, 6, 1], [0, 2, 1, 7]]
let b4: [Double] = [11, 19, 24, 35]
print("SOL4=" + j(resoudreSystemeHumalis(a4, b4)))
let ms: [[Double]] = [[4, 1], [1, 3]]
print("VPS=" + j(valeursPropresHumalis(ms)))
let mrot: [[Double]] = [[0, -1], [1, 0]]
print("VPROT=" + j(valeursPropresHumalis(mrot)))
let mgen: [[Double]] = [[1, -2, 0], [2, 1, 0], [0, 0, 5]]
print("VPGEN=" + j(valeursPropresHumalis(mgen)))
let ds = vecteursPropresHumalis(ms)
print("VECS_V=" + j(ds.valeurs))
print("VECS_M=" + j(ds.vecteurs))
let dgen = vecteursPropresHumalis(mgen)
print("VECG_V=" + j(dgen.valeurs))
print("VECG_M=" + j(dgen.vecteurs))
let mlu: [[Double]] = [[0, 2, 1], [1, 1, 0], [2, 1, 1]]
let lu = decompositionLuHumalis(mlu)
print("LU_P=" + j(lu.p))
print("LU_L=" + j(lu.l))
print("LU_U=" + j(lu.u))
print("LU_REC=" + j(produitMatricesHumalis(produitMatricesHumalis(lu.p, lu.l), lu.u)))
let mrect: [[Double]] = [[1, 2, 3], [4, 5, 6], [7, 8, 10], [2, 1, 3]]
let lur = decompositionLuHumalis(mrect)
print("LUR_REC=" + j(produitMatricesHumalis(produitMatricesHumalis(lur.p, lur.l), lur.u)))
let qr = decompositionQrHumalis(mlu)
print("QR_Q=" + j(qr.q))
print("QR_R=" + j(qr.r))
let qrr = decompositionQrHumalis(mrect)
print("QRR_Q=" + j(qrr.q))
print("QRR_R=" + j(qrr.r))
print("QRR_REC=" + j(produitMatricesHumalis(qrr.q, qrr.r)))
let mchol: [[Double]] = [[4, 2], [2, 3]]
let chol = decompositionCholeskyHumalis(mchol)
print("CHOL2=" + j(chol))
print("CHOL2_REC=" + j(produitMatricesHumalis(chol, transposeeHumalis(chol))))
let chol4 = decompositionCholeskyHumalis(a4)
print("CHOL4=" + j(chol4))
print("CHOL4_REC=" + j(produitMatricesHumalis(chol4, transposeeHumalis(chol4))))
let svd = decompositionSvdHumalis(mlu)
print("SVD_S=" + j(svd.valeurs))
print("SVD_U=" + j(svd.u))
print("SVD_VT=" + j(svd.vt))
let m42: [[Double]] = [[3, 1], [1, 3], [2, 0], [0, 2]]
let svd42 = decompositionSvdHumalis(m42)
print("SVD42_S=" + j(svd42.valeurs))
print("SVD42_U=" + j(svd42.u))
print("SVD42_VT=" + j(svd42.vt))
let svd24 = decompositionSvdHumalis(transposeeHumalis(m42))
print("SVD24_S=" + j(svd24.valeurs))
print("SVD24_U=" + j(svd24.u))
print("SVD24_VT=" + j(svd24.vt))
let mrang: [[Double]] = [[1, 2, 3], [2, 4, 6], [1, 1, 1]]
print("SVDR_S=" + j(decompositionSvdHumalis(mrang).valeurs))
func err(_ cle: String, _ f: () throws -> Void) {
    do { try f(); print("\\(cle)=AUCUNE") } catch ErreurHumalis.refus(let m) { print("\\(cle)=\\(m)") } catch { print("\\(cle)=\\(error)") }
}
err("ERR_SOL_SING") { _ = try resoudreSystemeHumalisEssai([[1, 2], [2, 4]], [3, 6]) }
err("ERR_SOL_CAR") { _ = try resoudreSystemeHumalisEssai([[1, 2, 3], [4, 5, 6]], [1, 2]) }
err("ERR_SOL_DIM") { _ = try resoudreSystemeHumalisEssai([[1, 2], [3, 4]], [1, 2, 3]) }
err("ERR_VP_CAR") { _ = try valeursPropresHumalisEssai([[1, 2, 3], [4, 5, 6]]) }
err("ERR_VEC_CAR") { _ = try vecteursPropresHumalisEssai([[1, 2, 3], [4, 5, 6]]) }
err("ERR_CHOL_DEF") { _ = try decompositionCholeskyHumalisEssai([[1, 2], [2, 1]]) }
err("ERR_CHOL_SYM") { _ = try decompositionCholeskyHumalisEssai([[4, 1], [2, 3]]) }
err("ERR_CHOL_CAR") { _ = try decompositionCholeskyHumalisEssai([[1, 2, 3], [4, 5, 6]]) }
`;
      writeFileSync(join(dossier, 'main.swift'), mainSwift);
      const sw = spawnSync('swiftc', ['-swift-version', '6', '-O', '-Xcc', '-DACCELERATE_NEW_LAPACK', '-framework', 'Accelerate', 'Valeurs.swift', 'Formats.swift', 'Matrices.swift', 'main.swift', '-o', 'essai'], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
      expect(sw.stderr).toBe('');
      expect(sw.status).toBe(0);
      const exec = spawnSync(join(dossier, 'essai'), [], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      expect(exec.stderr).toBe('');
      expect(exec.status).toBe(0);
      // System.Text.Json écrit l'exposant scientifique en majuscule (« E-13 ») alors que JavaScript écrit « e-13 ».
      expect(exec.stdout.trim().replace(/(\d)E([+-]\d)/g, '$1e$2')).toBe(ref);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it.skipIf(!kotlinCache)('cible Android (Kotlin compilé et exécuté sur JVM) : sortie identique à Node', () => {
    const ref = executerNode(SOURCE_PARITE);
    const res = compiler(programme(
      'page "accueil" :',
      '>titre "Z2"',
      '>calcul m = matrice [[4, 2], [2, 3]]',
      '>calcul c = decomposition cholesky de m',
      '>texte "{element 1, 1 de c}"',
    ));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetAndroid(res.application!, { nom: 'Z24Kt', source: 'z24.humalis' }).fichiers;
    const lire = (fin: string) => [...fichiers.entries()].find(([k]) => k.endsWith(fin))![1];
    const paquet = lire('/Valeurs.kt').match(/^package (.+)$/m)![1]!;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z24-kt-'));
    try {
      for (const nom of ['Valeurs.kt', 'Formats.kt']) writeFileSync(join(dossier, nom), lire(`/${nom}`));
      const biblio = [...fichiers.entries()].find(([k]) => k.endsWith('/Bibliotheque.kt'))?.[1];
      if (biblio) writeFileSync(join(dossier, 'Bibliotheque.kt'), biblio);
      const mainKt = `package ${paquet}
fun main() {
    val a1 = matriceHumalis(listOf(listOf(3.0, 2.0), listOf(1.0, 4.0)))
    val b1 = listOf(7.0, 9.0)
    println("SOL1=" + enJsonHumalis(resoudreSystemeHumalis(a1, b1)))
    val b2 = matriceHumalis(listOf(listOf(7.0, 1.0), listOf(9.0, 2.0)))
    println("SOL2=" + enJsonHumalis(resoudreSystemeHumalis(a1, b2)))
    val a4 = matriceHumalis(listOf(listOf(4.0, 1.0, 2.0, 0.0), listOf(1.0, 5.0, 0.0, 2.0), listOf(2.0, 0.0, 6.0, 1.0), listOf(0.0, 2.0, 1.0, 7.0)))
    val b4 = listOf(11.0, 19.0, 24.0, 35.0)
    println("SOL4=" + enJsonHumalis(resoudreSystemeHumalis(a4, b4)))
    val ms = matriceHumalis(listOf(listOf(4.0, 1.0), listOf(1.0, 3.0)))
    println("VPS=" + enJsonHumalis(valeursPropresHumalis(ms)))
    val mrot = matriceHumalis(listOf(listOf(0.0, -1.0), listOf(1.0, 0.0)))
    println("VPROT=" + enJsonHumalis(valeursPropresHumalis(mrot)))
    val mgen = matriceHumalis(listOf(listOf(1.0, -2.0, 0.0), listOf(2.0, 1.0, 0.0), listOf(0.0, 0.0, 5.0)))
    println("VPGEN=" + enJsonHumalis(valeursPropresHumalis(mgen)))
    val ds = vecteursPropresHumalis(ms)
    println("VECS_V=" + enJsonHumalis(ds["valeurs"]))
    println("VECS_M=" + enJsonHumalis(ds["vecteurs"]))
    val dgen = vecteursPropresHumalis(mgen)
    println("VECG_V=" + enJsonHumalis(dgen["valeurs"]))
    println("VECG_M=" + enJsonHumalis(dgen["vecteurs"]))
    val mlu = matriceHumalis(listOf(listOf(0.0, 2.0, 1.0), listOf(1.0, 1.0, 0.0), listOf(2.0, 1.0, 1.0)))
    val lu = decompositionLuHumalis(mlu)
    println("LU_P=" + enJsonHumalis(lu["p"]))
    println("LU_L=" + enJsonHumalis(lu["l"]))
    println("LU_U=" + enJsonHumalis(lu["u"]))
    println("LU_REC=" + enJsonHumalis(produitMatricesHumalis(produitMatricesHumalis(lu["p"], lu["l"]), lu["u"])))
    val mrect = matriceHumalis(listOf(listOf(1.0, 2.0, 3.0), listOf(4.0, 5.0, 6.0), listOf(7.0, 8.0, 10.0), listOf(2.0, 1.0, 3.0)))
    val lur = decompositionLuHumalis(mrect)
    println("LUR_REC=" + enJsonHumalis(produitMatricesHumalis(produitMatricesHumalis(lur["p"], lur["l"]), lur["u"])))
    val qr = decompositionQrHumalis(mlu)
    println("QR_Q=" + enJsonHumalis(qr["q"]))
    println("QR_R=" + enJsonHumalis(qr["r"]))
    val qrr = decompositionQrHumalis(mrect)
    println("QRR_Q=" + enJsonHumalis(qrr["q"]))
    println("QRR_R=" + enJsonHumalis(qrr["r"]))
    println("QRR_REC=" + enJsonHumalis(produitMatricesHumalis(qrr["q"], qrr["r"])))
    val mchol = matriceHumalis(listOf(listOf(4.0, 2.0), listOf(2.0, 3.0)))
    val chol = decompositionCholeskyHumalis(mchol)
    println("CHOL2=" + enJsonHumalis(chol))
    println("CHOL2_REC=" + enJsonHumalis(produitMatricesHumalis(chol, transposeeHumalis(chol))))
    val chol4 = decompositionCholeskyHumalis(a4)
    println("CHOL4=" + enJsonHumalis(chol4))
    println("CHOL4_REC=" + enJsonHumalis(produitMatricesHumalis(chol4, transposeeHumalis(chol4))))
    val svd = decompositionSvdHumalis(mlu)
    println("SVD_S=" + enJsonHumalis(svd["valeurs"]))
    println("SVD_U=" + enJsonHumalis(svd["u"]))
    println("SVD_VT=" + enJsonHumalis(svd["vt"]))
    val m42 = matriceHumalis(listOf(listOf(3.0, 1.0), listOf(1.0, 3.0), listOf(2.0, 0.0), listOf(0.0, 2.0)))
    val svd42 = decompositionSvdHumalis(m42)
    println("SVD42_S=" + enJsonHumalis(svd42["valeurs"]))
    println("SVD42_U=" + enJsonHumalis(svd42["u"]))
    println("SVD42_VT=" + enJsonHumalis(svd42["vt"]))
    val svd24 = decompositionSvdHumalis(transposeeHumalis(m42))
    println("SVD24_S=" + enJsonHumalis(svd24["valeurs"]))
    println("SVD24_U=" + enJsonHumalis(svd24["u"]))
    println("SVD24_VT=" + enJsonHumalis(svd24["vt"]))
    val mrang = matriceHumalis(listOf(listOf(1.0, 2.0, 3.0), listOf(2.0, 4.0, 6.0), listOf(1.0, 1.0, 1.0)))
    println("SVDR_S=" + enJsonHumalis(decompositionSvdHumalis(mrang)["valeurs"]))
    fun err(cle: String, bloc: () -> Unit) {
        try { bloc(); println("\$cle=AUCUNE") } catch (e: Exception) { println("\$cle=" + (e.message ?: e.toString())) }
    }
    err("ERR_SOL_SING") { resoudreSystemeHumalis(listOf(listOf(1.0, 2.0), listOf(2.0, 4.0)), listOf(3.0, 6.0)) }
    err("ERR_SOL_CAR") { resoudreSystemeHumalis(listOf(listOf(1.0, 2.0, 3.0), listOf(4.0, 5.0, 6.0)), listOf(1.0, 2.0)) }
    err("ERR_SOL_DIM") { resoudreSystemeHumalis(listOf(listOf(1.0, 2.0), listOf(3.0, 4.0)), listOf(1.0, 2.0, 3.0)) }
    err("ERR_VP_CAR") { valeursPropresHumalis(listOf(listOf(1.0, 2.0, 3.0), listOf(4.0, 5.0, 6.0))) }
    err("ERR_VEC_CAR") { vecteursPropresHumalis(listOf(listOf(1.0, 2.0, 3.0), listOf(4.0, 5.0, 6.0))) }
    err("ERR_CHOL_DEF") { decompositionCholeskyHumalis(listOf(listOf(1.0, 2.0), listOf(2.0, 1.0))) }
    err("ERR_CHOL_SYM") { decompositionCholeskyHumalis(listOf(listOf(4.0, 1.0), listOf(2.0, 3.0))) }
    err("ERR_CHOL_CAR") { decompositionCholeskyHumalis(listOf(listOf(1.0, 2.0, 3.0), listOf(4.0, 5.0, 6.0))) }
}
`;
      writeFileSync(join(dossier, 'Essai.kt'), mainKt);
      const sources = ['Valeurs.kt', 'Formats.kt', ...(biblio ? ['Bibliotheque.kt'] : []), 'Essai.kt'];
      const cpComp = [kotlinCache!.stdlib, kotlinCache!.json].join(delimiter);
      const comp = spawnSync('java', ['-cp', kotlinCache!.compilateur, 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-stdlib', '-no-reflect', '-cp', cpComp, '-d', 'essai.jar', ...sources], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env: { ...process.env, TMPDIR: dossier } });
      expect(comp.status, comp.stderr).toBe(0);
      const exec = spawnSync('java', ['-cp', [join(dossier, 'essai.jar'), kotlinCache!.stdlib, kotlinCache!.json].join(delimiter), `${paquet}.EssaiKt`], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      expect(exec.stderr).toBe('');
      expect(exec.status).toBe(0);
      // org.json écrit l'exposant scientifique en majuscule (« E-13 ») alors que JavaScript écrit « e-13 ».
      expect(exec.stdout.trim().replace(/(\d)E([+-]\d)/g, '$1e$2')).toBe(ref);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it.skipIf(!dotnetPresent)('cible Windows (C# compilé et exécuté avec dotnet) : sortie identique à Node', () => {
    const ref = executerNode(SOURCE_PARITE);
    const res = compiler(programme(
      'page "accueil" :',
      '>titre "Z2"',
      '>calcul m = matrice [[4, 2], [2, 3]]',
      '>calcul c = decomposition cholesky de m',
      '>texte "{element 1, 1 de c}"',
    ));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetWindows(res.application!, { nom: 'Z24Cs', source: 'z24.humalis' }).fichiers;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z24-cs-'));
    try {
      writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(dossier, 'Valeurs.cs'), fichiers.get('Humalis/Valeurs.cs')!);
      writeFileSync(join(dossier, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n');
      const mainCs = `using System;
using Humalis;
static Liste L(params object?[] xs) => new(xs);
static Liste M(params double[][] lignes) { var r = new Liste(); foreach (var l in lignes) { var li = new Liste(); foreach (var x in l) li.Add(x); r.Add(li); } return r; }
var a1 = M(new[] { 3.0, 2.0 }, new[] { 1.0, 4.0 });
var b1 = L(7.0, 9.0);
Console.WriteLine("SOL1=" + V.EcrireJson(V.ResoudreSysteme(a1, b1)));
var b2 = M(new[] { 7.0, 1.0 }, new[] { 9.0, 2.0 });
Console.WriteLine("SOL2=" + V.EcrireJson(V.ResoudreSysteme(a1, b2)));
var a4 = M(new[] { 4.0, 1.0, 2.0, 0.0 }, new[] { 1.0, 5.0, 0.0, 2.0 }, new[] { 2.0, 0.0, 6.0, 1.0 }, new[] { 0.0, 2.0, 1.0, 7.0 });
var b4 = L(11.0, 19.0, 24.0, 35.0);
Console.WriteLine("SOL4=" + V.EcrireJson(V.ResoudreSysteme(a4, b4)));
var ms = M(new[] { 4.0, 1.0 }, new[] { 1.0, 3.0 });
Console.WriteLine("VPS=" + V.EcrireJson(V.ValeursPropres(ms)));
var mrot = M(new[] { 0.0, -1.0 }, new[] { 1.0, 0.0 });
Console.WriteLine("VPROT=" + V.EcrireJson(V.ValeursPropres(mrot)));
var mgen = M(new[] { 1.0, -2.0, 0.0 }, new[] { 2.0, 1.0, 0.0 }, new[] { 0.0, 0.0, 5.0 });
Console.WriteLine("VPGEN=" + V.EcrireJson(V.ValeursPropres(mgen)));
var ds = (Fiche)V.VecteursPropres(ms);
Console.WriteLine("VECS_V=" + V.EcrireJson(ds["valeurs"]));
Console.WriteLine("VECS_M=" + V.EcrireJson(ds["vecteurs"]));
var dgen = (Fiche)V.VecteursPropres(mgen);
Console.WriteLine("VECG_V=" + V.EcrireJson(dgen["valeurs"]));
Console.WriteLine("VECG_M=" + V.EcrireJson(dgen["vecteurs"]));
var mlu = M(new[] { 0.0, 2.0, 1.0 }, new[] { 1.0, 1.0, 0.0 }, new[] { 2.0, 1.0, 1.0 });
var lu = (Fiche)V.DecompositionLu(mlu);
Console.WriteLine("LU_P=" + V.EcrireJson(lu["p"]));
Console.WriteLine("LU_L=" + V.EcrireJson(lu["l"]));
Console.WriteLine("LU_U=" + V.EcrireJson(lu["u"]));
Console.WriteLine("LU_REC=" + V.EcrireJson(V.ProduitMatrices(V.ProduitMatrices(lu["p"], lu["l"]), lu["u"])));
var mrect = M(new[] { 1.0, 2.0, 3.0 }, new[] { 4.0, 5.0, 6.0 }, new[] { 7.0, 8.0, 10.0 }, new[] { 2.0, 1.0, 3.0 });
var lur = (Fiche)V.DecompositionLu(mrect);
Console.WriteLine("LUR_REC=" + V.EcrireJson(V.ProduitMatrices(V.ProduitMatrices(lur["p"], lur["l"]), lur["u"])));
var qr = (Fiche)V.DecompositionQr(mlu);
Console.WriteLine("QR_Q=" + V.EcrireJson(qr["q"]));
Console.WriteLine("QR_R=" + V.EcrireJson(qr["r"]));
var qrr = (Fiche)V.DecompositionQr(mrect);
Console.WriteLine("QRR_Q=" + V.EcrireJson(qrr["q"]));
Console.WriteLine("QRR_R=" + V.EcrireJson(qrr["r"]));
Console.WriteLine("QRR_REC=" + V.EcrireJson(V.ProduitMatrices(qrr["q"], qrr["r"])));
var mchol = M(new[] { 4.0, 2.0 }, new[] { 2.0, 3.0 });
var chol = V.DecompositionCholesky(mchol);
Console.WriteLine("CHOL2=" + V.EcrireJson(chol));
Console.WriteLine("CHOL2_REC=" + V.EcrireJson(V.ProduitMatrices(chol, V.Transposee(chol))));
var chol4 = V.DecompositionCholesky(a4);
Console.WriteLine("CHOL4=" + V.EcrireJson(chol4));
Console.WriteLine("CHOL4_REC=" + V.EcrireJson(V.ProduitMatrices(chol4, V.Transposee(chol4))));
var svd = (Fiche)V.DecompositionSvd(mlu);
Console.WriteLine("SVD_S=" + V.EcrireJson(svd["valeurs"]));
Console.WriteLine("SVD_U=" + V.EcrireJson(svd["u"]));
Console.WriteLine("SVD_VT=" + V.EcrireJson(svd["vt"]));
var m42 = M(new[] { 3.0, 1.0 }, new[] { 1.0, 3.0 }, new[] { 2.0, 0.0 }, new[] { 0.0, 2.0 });
var svd42 = (Fiche)V.DecompositionSvd(m42);
Console.WriteLine("SVD42_S=" + V.EcrireJson(svd42["valeurs"]));
Console.WriteLine("SVD42_U=" + V.EcrireJson(svd42["u"]));
Console.WriteLine("SVD42_VT=" + V.EcrireJson(svd42["vt"]));
var svd24 = (Fiche)V.DecompositionSvd(V.Transposee(m42));
Console.WriteLine("SVD24_S=" + V.EcrireJson(svd24["valeurs"]));
Console.WriteLine("SVD24_U=" + V.EcrireJson(svd24["u"]));
Console.WriteLine("SVD24_VT=" + V.EcrireJson(svd24["vt"]));
var mrang = M(new[] { 1.0, 2.0, 3.0 }, new[] { 2.0, 4.0, 6.0 }, new[] { 1.0, 1.0, 1.0 });
Console.WriteLine("SVDR_S=" + V.EcrireJson(((Fiche)V.DecompositionSvd(mrang))["valeurs"]));
static void Err(string cle, Action bloc) { try { bloc(); Console.WriteLine(cle + "=AUCUNE"); } catch (Exception e) { Console.WriteLine(cle + "=" + e.Message); } }
Err("ERR_SOL_SING", () => V.ResoudreSysteme(M(new[] { 1.0, 2.0 }, new[] { 2.0, 4.0 }), L(3.0, 6.0)));
Err("ERR_SOL_CAR", () => V.ResoudreSysteme(M(new[] { 1.0, 2.0, 3.0 }, new[] { 4.0, 5.0, 6.0 }), L(1.0, 2.0)));
Err("ERR_SOL_DIM", () => V.ResoudreSysteme(M(new[] { 1.0, 2.0 }, new[] { 3.0, 4.0 }), L(1.0, 2.0, 3.0)));
Err("ERR_VP_CAR", () => V.ValeursPropres(M(new[] { 1.0, 2.0, 3.0 }, new[] { 4.0, 5.0, 6.0 })));
Err("ERR_VEC_CAR", () => V.VecteursPropres(M(new[] { 1.0, 2.0, 3.0 }, new[] { 4.0, 5.0, 6.0 })));
Err("ERR_CHOL_DEF", () => V.DecompositionCholesky(M(new[] { 1.0, 2.0 }, new[] { 2.0, 1.0 })));
Err("ERR_CHOL_SYM", () => V.DecompositionCholesky(M(new[] { 4.0, 1.0 }, new[] { 2.0, 3.0 })));
Err("ERR_CHOL_CAR", () => V.DecompositionCholesky(M(new[] { 1.0, 2.0, 3.0 }, new[] { 4.0, 5.0, 6.0 })));
`;
      writeFileSync(join(dossier, 'Program.cs'), mainCs);
      const env = { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' };
      const build = spawnSync(dotnetBin, ['build', '-c', 'Release', '-v', 'm', '-o', 'sortie'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env });
      expect(build.status, build.stdout + build.stderr).toBe(0);
      const exec = spawnSync(dotnetBin, [join(dossier, 'sortie', 'Essai.dll')], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env });
      expect(exec.stderr).toBe('');
      expect(exec.status).toBe(0);
      // System.Text.Json écrit l'exposant scientifique en majuscule (« E-13 ») alors que JavaScript écrit « e-13 ».
      expect(exec.stdout.trim().replace(/(\d)E([+-]\d)/g, '$1e$2')).toBe(ref);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it.skipIf(!godotPresent)('cible Godot (GDScript sans écran) : sortie identique à Node', () => {
    const ref = executerNode(SOURCE_PARITE);
    const res = compiler(SOURCE_PARITE);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers, diagnostics } = genererProgrammeGodot(res.application!, { nom: 'z24gd', source: 'z24gd.humalis' });
    expect(diagnostics).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z24-godot-'));
    try {
      mkdirSync(join(dossier, 'projet'), { recursive: true });
      for (const [chemin, contenu] of fichiers) writeFileSync(join(dossier, 'projet', chemin), contenu);
      const exec = spawnSync(godotBin!, ['--headless', '--path', join(dossier, 'projet')], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env: { ...process.env, HUMALIS_DOSSIER: dossier } });
      expect(exec.status, exec.stderr).toBe(0);
      const sortie = exec.stdout.replace(/^Godot Engine v[^\n]*\n\n?/, '').trim();
      expect(sortie).toBe(ref);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);
});
