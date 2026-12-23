import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC, verifierPourC } from '../src/cibles/c/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { programme } from './analyse/aide.js';

// Calcul scientifique : les matrices existantes accélérées par BLAS/LAPACK (cible C) et Accelerate (Apple),
// comparées à NumPy de 2×2 à 1 000×1 000, cas limites compris, avec repli C pur sans BLAS.

const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;
const swiftcPresent = spawnSync('swiftc', ['--version'], { encoding: 'utf8' }).status === 0;
const numpyPresent = spawnSync('python3', ['-c', 'import numpy'], { encoding: 'utf8' }).status === 0;
const surMac = process.platform === 'darwin';

const asanDisponible = ccPresent && (() => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-z2-asan-'));
  try {
    writeFileSync(join(d, 't.c'), 'int main(void) { return 0; }\n');
    return spawnSync(compilateurC, ['-fsanitize=address,undefined', '-o', join(d, 't'), join(d, 't.c')], { encoding: 'utf8' }).status === 0;
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
})();

interface ReferenceNumpy {
  petites: {
    prod2: number[][];
    inv2: number[][];
    det2: number;
    prodRect: number[][];
    det3: number;
    inv3: number[][];
    det100Diagonale: number;
    invPresqueSingDiag: number[][];
    invPresqueSingPerturb: number[][];
    detHilbert5: number;
    invHilbert5: number[][];
    dot100k: number;
  };
  grandes: Record<string, {
    c00: number;
    cMilieu: number;
    cFin: number;
    cSomme: number;
    inv00: number;
    invMilieu: number;
    invFin: number;
    invSomme: number;
    det: number;
  }>;
}

/** Calcule toutes les valeurs de référence avec NumPy (une seule invocation de Python). */
function referencesNumpy(): ReferenceNumpy {
  const script = `
import json, numpy as np

def matrice_test(n, c1, c2, c3, mod, dec, dmod):
    idx = np.arange(n, dtype=np.float64)
    M = (((idx[:, None] * c1 + idx[None, :] * c2 + c3) % mod) - dec) / (100.0 * n)
    np.fill_diagonal(M, 1.0 + 0.001 * (idx % dmod))
    return M

a2 = np.array([[1.0, 2.0], [3.0, 4.0]])
b2 = np.array([[5.0, 6.0], [7.0, 8.0]])
a3 = np.array([[1.0, 2.0, 3.0], [0.0, 1.0, 4.0], [5.0, 6.0, 0.0]])
ar = np.array([[((i * 7 + j * 3 + 1) % 11) - 5.0 for j in range(13)] for i in range(7)])
br = np.array([[((i * 5 + j * 11 + 2) % 9) - 4.0 for j in range(5)] for i in range(13)])

# Matrice 100x100 avec diagonale 1.5 (Bareiss naïf déborde en NaN/Inf alors que det ≈ 1.5^100 ≈ 4.06e17)
m100 = np.diag(np.full(100, 1.5)) + np.diag(np.full(99, 0.1), 1)

ps_diag = np.array([[1.0, 0.0], [0.0, 1e-10]])
ps_pert = np.array([[1.0, 1.0], [1.0, 1.0 + 1e-10]])
hilb5 = np.array([[1.0 / (i + j + 1.0) for j in range(5)] for i in range(5)])

u = np.array([((i * 13 + 7) % 19 - 9) / 10.0 for i in range(100000)])
v = np.array([((i * 29 + 3) % 23 - 11) / 10.0 for i in range(100000)])

grandes = {}
for n in [10, 50, 100, 500, 1000]:
    A = matrice_test(n, 17, 31, 3, 97, 48, 7)
    B = matrice_test(n, 23, 13, 7, 89, 44, 5)
    C = A @ B
    invA = np.linalg.inv(A)
    detA = float(np.linalg.det(A))
    m = n // 2
    grandes[str(n)] = {
        "c00": float(C[0, 0]),
        "cMilieu": float(C[m, m]),
        "cFin": float(C[n - 1, n - 1]),
        "cSomme": float(np.sum(C)),
        "inv00": float(invA[0, 0]),
        "invMilieu": float(invA[m, m]),
        "invFin": float(invA[n - 1, n - 1]),
        "invSomme": float(np.sum(invA)),
        "det": detA,
    }

print(json.dumps({
    "petites": {
        "prod2": (a2 @ b2).tolist(),
        "inv2": np.linalg.inv(a2).tolist(),
        "det2": float(np.linalg.det(a2)),
        "prodRect": (ar @ br).tolist(),
        "det3": float(np.linalg.det(a3)),
        "inv3": np.linalg.inv(a3).tolist(),
        "det100Diagonale": float(np.linalg.det(m100)),
        "invPresqueSingDiag": np.linalg.inv(ps_diag).tolist(),
        "invPresqueSingPerturb": np.linalg.inv(ps_pert).tolist(),
        "detHilbert5": float(np.linalg.det(hilb5)),
        "invHilbert5": np.linalg.inv(hilb5).tolist(),
        "dot100k": float(np.dot(u, v)),
    },
    "grandes": grandes,
}))
`;
  return JSON.parse(execFileSync('python3', ['-c', script], { encoding: 'utf8', timeout: 60_000 })) as ReferenceNumpy;
}

function procheRelatif(obtenu: number, attendu: number, tolRel: number, tolAbs = 1e-12): void {
  const ecart = Math.abs(obtenu - attendu);
  const limite = Math.max(tolAbs, tolRel * Math.max(Math.abs(obtenu), Math.abs(attendu)));
  expect(ecart, `obtenu=${obtenu}, attendu=${attendu}, ecart=${ecart}, limite=${limite}`).toBeLessThanOrEqual(limite);
}

describe('Liaison conditionnelle des bibliothèques de calcul', () => {
  it('cible C : ne lie BLAS/LAPACK que lorsque le programme utilise des matrices ou le produit scalaire', () => {
    const sans = compiler(programme('programme :', '>afficher "bonjour"'));
    const makefileSans = genererProgrammeC(sans.application!, { nom: 'sans', source: 'sans.humalis' }).get('Makefile')!;
    expect(makefileSans).not.toMatch(/Accelerate|openblas|H_BLAS_/);

    const avec = compiler(programme('programme :', '>variable m = matrice [[1, 2], [3, 4]]', '>afficher determinant de m'));
    const fichiersAvec = genererProgrammeC(avec.application!, { nom: 'avec', source: 'avec.humalis' });
    const makefileAvec = fichiersAvec.get('Makefile')!;
    const humalisC = fichiersAvec.get('humalis.c')!;
    expect(makefileAvec).toContain('Accelerate');
    expect(makefileAvec).toContain('openblas');
    expect(makefileAvec).toContain('H_BLAS_ACCELERATE');
    expect(humalisC).toContain('cblas_dgemm');
    expect(humalisC).toContain('cblas_ddot');
    expect(humalisC).toContain('dgetrf_');
    expect(humalisC).toContain('dgetri_');
    expect(humalisC).toContain('H_SANS_BLAS');

    const avecDot = compiler(programme('programme :', '>afficher produit scalaire de [1, 2] et [3, 4]'));
    expect(genererProgrammeC(avecDot.application!, { nom: 'dot', source: 'dot.humalis' }).get('Makefile')!).toContain('H_BLAS_ACCELERATE');
  });

  it('cible Apple : n’importe Accelerate et Matrices.swift que lorsque le programme utilise des matrices', () => {
    const sans = compiler(programme('page "accueil" :', '>titre "Bonjour"'));
    const projetSans = genererProjetApple(sans.application!, { nom: 'Sans', source: 'sans.humalis' }).fichiers;
    expect([...projetSans.keys()].some((k) => k.endsWith('/Matrices.swift'))).toBe(false);
    expect([...projetSans.values()].join('\n')).not.toContain('import Accelerate');

    const avec = compiler(programme('page "accueil" :', '>titre "Calcul"', '>calcul m = matrice [[1, 2], [3, 4]]', '>texte "{determinant de m}"'));
    const projetAvec = genererProjetApple(avec.application!, { nom: 'Avec', source: 'avec.humalis' }).fichiers;
    const matricesSwift = [...projetAvec.entries()].find(([k]) => k.endsWith('/Matrices.swift'))?.[1];
    const pbxproj = [...projetAvec.entries()].find(([k]) => k.endsWith('/project.pbxproj'))?.[1] ?? '';
    expect(matricesSwift).toBeDefined();
    expect(matricesSwift).toContain('import Accelerate');
    expect(matricesSwift).toContain('cblas_dgemm');
    expect(matricesSwift).toContain('vDSP_dotprD');
    expect(matricesSwift).toContain('dgetrf_');
    expect(matricesSwift).toContain('dgetri_');
    expect(pbxproj).toContain('ACCELERATE_NEW_LAPACK=1');
  });
});

describe.skipIf(!ccPresent || !numpyPresent)('Z2 — cible C : justesse comparée à NumPy (2×2 à 1 000×1 000), cas limites et repli sans BLAS', () => {
  const ref = numpyPresent ? referencesNumpy() : ({} as ReferenceNumpy);

  /** Harnais C qui exerce directement humalis.c généré par le compilateur. */
  function compilerEtLancerHarnaisC(mode: 'blas' | 'repli', taillesGrandes: number[]) {
    const r = compiler(programme('programme :', '>variable m = matrice [[1, 2], [3, 4]]', '>afficher determinant de m'));
    expect(verifierPourC(r.application!, 'mat.humalis')).toEqual([]);
    const fichiers = genererProgrammeC(r.application!, { nom: 'mat', source: 'mat.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), `humalis-z2-c-${mode}-`));
    try {
      writeFileSync(join(dossier, 'humalis.h'), fichiers.get('humalis.h')!);
      writeFileSync(join(dossier, 'humalis.c'), fichiers.get('humalis.c')!);
      const harnais = `
#define _POSIX_C_SOURCE 200809L
#include "humalis.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

static double chrono_ms(struct timespec a, struct timespec b) {
  return (b.tv_sec - a.tv_sec) * 1000.0 + (b.tv_nsec - a.tv_nsec) / 1e6;
}
static HValeur creer_depuis_tableau(size_t lig, size_t col, const double *vals) {
  HValeur *lignes = malloc(lig * sizeof(HValeur));
  HValeur *buf = malloc(col * sizeof(HValeur));
  for (size_t i = 0; i < lig; i++) {
    for (size_t j = 0; j < col; j++) buf[j] = h_nombre(vals[i * col + j]);
    lignes[i] = h_liste(col, buf);
  }
  HValeur r = h_liste(lig, lignes);
  free(buf);
  free(lignes);
  return r;
}
static HValeur creer_matrice_test(size_t n, int c1, int c2, int c3, int mod, int dec, int dmod) {
  double *v = malloc(n * n * sizeof(double));
  for (size_t i = 0; i < n; i++) {
    for (size_t j = 0; j < n; j++) {
      int reste = (int)((i * (size_t)c1 + j * (size_t)c2 + (size_t)c3) % (size_t)mod);
      v[i * n + j] = (i == j) ? (1.0 + 0.001 * (double)(i % (size_t)dmod)) : ((double)(reste - dec)) / (100.0 * (double)n);
    }
  }
  HValeur m = creer_depuis_tableau(n, n, v);
  free(v);
  return m;
}
static double somme_matrice(HValeur m, size_t n) {
  double s = 0;
  for (size_t i = 1; i <= n; i++) {
    HValeur lig = h_element(h_entier((int64_t)i), m);
    for (size_t j = 1; j <= n; j++) s += h_en_double(h_element(h_entier((int64_t)j), lig));
  }
  return s;
}
static void imprimer_matrice(HValeur m, size_t lig, size_t col) {
  putchar('[');
  for (size_t i = 1; i <= lig; i++) {
    if (i > 1) putchar(',');
    putchar('[');
    for (size_t j = 1; j <= col; j++) {
      if (j > 1) putchar(',');
      printf("%.17g", h_en_double(h_element_matrice(m, h_entier((int64_t)i), h_entier((int64_t)j))));
    }
    putchar(']');
  }
  putchar(']');
}
static void verifier_erreur(const char *nom, void (*fn)(void)) {
  HEssai essai;
  size_t z = h_zone();
  H_ESSAYER(essai) {
    fn();
    h_essai_sortir(&essai);
    printf("ERR %s: AUCUNE\\n", nom);
  } else {
    printf("ERR %s: %s\\n", nom, essai.raison.genre == H_TEXTE ? ((HTexte *)essai.raison.v.o)->car : "(non texte)");
  }
  h_zone_liberer(z);
}
static void err_sing2(void) { double v[4] = {1, 2, 2, 4}; (void)h_inverse_matrice(creer_depuis_tableau(2, 2, v)); }
static void err_sing3(void) { double v[9] = {1, 2, 3, 4, 5, 6, 7, 8, 9}; (void)h_inverse_matrice(creer_depuis_tableau(3, 3, v)); }
static void err_nulle(void) { double v[4] = {0, 0, 0, 0}; (void)h_inverse_matrice(creer_depuis_tableau(2, 2, v)); }
static void err_non_carree_det(void) { double v[6] = {1, 2, 3, 4, 5, 6}; (void)h_determinant(creer_depuis_tableau(2, 3, v)); }
static void err_non_carree_inv(void) { double v[6] = {1, 2, 3, 4, 5, 6}; (void)h_inverse_matrice(creer_depuis_tableau(2, 3, v)); }
static void err_vide(void) { (void)h_determinant(h_liste(0, NULL)); }
static void err_ligne_vide(void) { HValeur vide = h_liste(0, NULL); (void)h_matrice(h_liste(1, &vide)); }
static void err_infini(void) { double v[4] = {INFINITY, 0, 0, 1}; (void)h_inverse_matrice(creer_depuis_tableau(2, 2, v)); }
static void err_nan(void) { double v[4] = {NAN, 0, 0, 1}; (void)h_determinant(creer_depuis_tableau(2, 2, v)); }
static void err_sing1(void) { double v[1] = {0}; (void)h_inverse_matrice(creer_depuis_tableau(1, 1, v)); }
static void err_dim_prod(void) { double a[2] = {1, 2}, b[2] = {3, 4}; (void)h_produit_matrices(creer_depuis_tableau(1, 2, a), creer_depuis_tableau(1, 2, b)); }
static void err_dim_dot(void) { HValeur a[2] = {h_entier(1), h_entier(2)}, b[1] = {h_entier(3)}; (void)h_produit_scalaire(h_liste(2, a), h_liste(1, b)); }

static void prog(HValeur args) {
  (void)args;
  size_t z0 = h_zone();
  double a1v[1] = {5};
  HValeur a1 = creer_depuis_tableau(1, 1, a1v);
  printf("DET1=%.17g\\n", h_en_double(h_determinant(a1)));
  printf("INV1="); imprimer_matrice(h_inverse_matrice(a1), 1, 1); putchar('\\n');

  double a2v[4] = {1, 2, 3, 4}, b2v[4] = {5, 6, 7, 8};
  HValeur a2 = creer_depuis_tableau(2, 2, a2v), b2 = creer_depuis_tableau(2, 2, b2v);
  printf("PROD2="); imprimer_matrice(h_produit_matrices(a2, b2), 2, 2); putchar('\\n');
  printf("INV2="); imprimer_matrice(h_inverse_matrice(a2), 2, 2); putchar('\\n');
  printf("DET2=%.17g\\n", h_en_double(h_determinant(a2)));

  double a3v[9] = {1, 2, 3, 0, 1, 4, 5, 6, 0};
  HValeur a3 = creer_depuis_tableau(3, 3, a3v);
  printf("DET3=%.17g\\n", h_en_double(h_determinant(a3)));
  printf("INV3="); imprimer_matrice(h_inverse_matrice(a3), 3, 3); putchar('\\n');

  double arv[7 * 13], brv[13 * 5];
  for (size_t i = 0; i < 7; i++) for (size_t j = 0; j < 13; j++) arv[i * 13 + j] = (double)((int)((i * 7 + j * 3 + 1) % 11) - 5);
  for (size_t i = 0; i < 13; i++) for (size_t j = 0; j < 5; j++) brv[i * 5 + j] = (double)((int)((i * 5 + j * 11 + 2) % 9) - 4);
  printf("PRODRECT="); imprimer_matrice(h_produit_matrices(creer_depuis_tableau(7, 13, arv), creer_depuis_tableau(13, 5, brv)), 7, 5); putchar('\\n');

  /* Matrice 100x100 diagonale 1.5 + sur-diagonale 0.1 (Bareiss déborde ici). */
  double *m100v = calloc(100 * 100, sizeof(double));
  for (size_t i = 0; i < 100; i++) { m100v[i * 100 + i] = 1.5; if (i + 1 < 100) m100v[i * 100 + i + 1] = 0.1; }
  printf("DET100=%.17g\\n", h_en_double(h_determinant(creer_depuis_tableau(100, 100, m100v))));
  free(m100v);

  /* Presque singulières + Hilbert 5 */
  double psd[4] = {1.0, 0.0, 0.0, 1e-10};
  printf("INV_PS_DIAG="); imprimer_matrice(h_inverse_matrice(creer_depuis_tableau(2, 2, psd)), 2, 2); putchar('\\n');
  double psp[4] = {1.0, 1.0, 1.0, 1.0 + 1e-10};
  printf("INV_PS_PERT="); imprimer_matrice(h_inverse_matrice(creer_depuis_tableau(2, 2, psp)), 2, 2); putchar('\\n');
  double h5[25];
  for (size_t i = 0; i < 5; i++) for (size_t j = 0; j < 5; j++) h5[i * 5 + j] = 1.0 / (double)(i + j + 1);
  HValeur hm5 = creer_depuis_tableau(5, 5, h5);
  printf("DET_H5=%.17g\\n", h_en_double(h_determinant(hm5)));
  printf("INV_H5="); imprimer_matrice(h_inverse_matrice(hm5), 5, 5); putchar('\\n');

  /* Produit scalaire vide et 100 000 éléments */
  printf("DOT0=%.17g\\n", h_en_double(h_produit_scalaire(h_liste(0, NULL), h_liste(0, NULL))));
  size_t nd = 100000;
  HValeur *uv = malloc(nd * sizeof(HValeur)), *vv = malloc(nd * sizeof(HValeur));
  for (size_t i = 0; i < nd; i++) {
    uv[i] = h_nombre((double)((int)((i * 13 + 7) % 19) - 9) / 10.0);
    vv[i] = h_nombre((double)((int)((i * 29 + 3) % 23) - 11) / 10.0);
  }
  printf("DOT100K=%.17g\\n", h_en_double(h_produit_scalaire(h_liste(nd, uv), h_liste(nd, vv))));
  free(uv); free(vv);

  /* Déterminant exact 0 pour singulières */
  double s3[9] = {1, 2, 3, 4, 5, 6, 7, 8, 9};
  printf("DET_SING3=%.17g\\n", h_en_double(h_determinant(creer_depuis_tableau(3, 3, s3))));
  h_zone_liberer(z0);

  /* Erreurs rattrapées par essayer (doit être sans fuite mémoire) */
  verifier_erreur("sing2", err_sing2);
  verifier_erreur("sing3", err_sing3);
  verifier_erreur("nulle", err_nulle);
  verifier_erreur("non_carree_det", err_non_carree_det);
  verifier_erreur("non_carree_inv", err_non_carree_inv);
  verifier_erreur("vide", err_vide);
  verifier_erreur("ligne_vide", err_ligne_vide);
  verifier_erreur("infini", err_infini);
  verifier_erreur("nan", err_nan);
  verifier_erreur("sing1", err_sing1);
  verifier_erreur("dim_prod", err_dim_prod);
  verifier_erreur("dim_dot", err_dim_dot);

  /* Grandes matrices */
  size_t tailles[] = { ${taillesGrandes.join(', ')} };
  for (size_t ti = 0; ti < sizeof(tailles) / sizeof(tailles[0]); ti++) {
    size_t n = tailles[ti];
    size_t z = h_zone();
    HValeur A = creer_matrice_test(n, 17, 31, 3, 97, 48, 7);
    HValeur B = creer_matrice_test(n, 23, 13, 7, 89, 44, 5);
    struct timespec t0, t1, t2;
    clock_gettime(CLOCK_MONOTONIC, &t0);
    HValeur C = h_produit_matrices(A, B);
    clock_gettime(CLOCK_MONOTONIC, &t1);
    HValeur inv = h_inverse_matrice(A);
    clock_gettime(CLOCK_MONOTONIC, &t2);
    double det = h_en_double(h_determinant(A));
    size_t m = n / 2 + 1;
    printf("GRANDE %zu %.17g %.17g %.17g %.17g %.17g %.17g %.17g %.17g %.17g %.3f %.3f\\n",
      n,
      h_en_double(h_element_matrice(C, h_entier(1), h_entier(1))),
      h_en_double(h_element_matrice(C, h_entier((int64_t)m), h_entier((int64_t)m))),
      h_en_double(h_element_matrice(C, h_entier((int64_t)n), h_entier((int64_t)n))),
      somme_matrice(C, n),
      h_en_double(h_element_matrice(inv, h_entier(1), h_entier(1))),
      h_en_double(h_element_matrice(inv, h_entier((int64_t)m), h_entier((int64_t)m))),
      h_en_double(h_element_matrice(inv, h_entier((int64_t)n), h_entier((int64_t)n))),
      somme_matrice(inv, n),
      det,
      chrono_ms(t0, t1),
      chrono_ms(t1, t2));
    h_zone_liberer(z);
  }
}
int main(int argc, char **argv) { return h_lancer(argc, argv, prog); }
`;
      writeFileSync(join(dossier, 'harnais.c'), harnais);
      const flagsMode = mode === 'blas' && surMac
        ? ['-DH_BLAS_ACCELERATE', '-DACCELERATE_NEW_LAPACK', '-framework', 'Accelerate']
        : ['-DH_SANS_BLAS'];
      const sanitizers = mode === 'repli' && asanDisponible ? ['-fsanitize=address,undefined', '-fno-omit-frame-pointer'] : [];
      const opt = mode === 'blas' ? '-O2' : '-O1';
      const argsCompil = [opt, '-std=c11', '-ffp-contract=off', '-Wall', '-Wextra', ...(mode === 'repli' ? ['-pedantic'] : []), '-DH_COMPTER', ...sanitizers, '-o', 'harnais', 'harnais.c', 'humalis.c', '-lm', ...flagsMode];
      const cc = spawnSync(compilateurC, argsCompil, { cwd: dossier, encoding: 'utf8' });
      expect(cc.stderr, `mode=${mode}`).toBe('');
      expect(cc.status, `mode=${mode}`).toBe(0);
      const exec = spawnSync(join(dossier, 'harnais'), [], { cwd: dossier, encoding: 'utf8', timeout: 120_000, env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0' } });
      expect(exec.status, exec.stderr).toBe(0);
      expect(exec.stderr).not.toContain('objets non libérés');
      expect(exec.stderr).not.toMatch(/AddressSanitizer|runtime error/);
      return exec.stdout;
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }

  function verifierSortie(sortie: string, taillesGrandes: number[], verifierVitesse500: boolean) {
    const lignes = sortie.trim().split('\n');
    const valeur = (cle: string) => lignes.find((l) => l.startsWith(`${cle}=`))!.slice(cle.length + 1);
    const erreur = (nom: string) => lignes.find((l) => l.startsWith(`ERR ${nom}: `))!.slice(`ERR ${nom}: `.length);

    const comparerMat = (obtenu: number[][], attendu: number[][], tolRel: number, tolAbs = 1e-11) => {
      expect(obtenu.length).toBe(attendu.length);
      for (let i = 0; i < attendu.length; i++) {
        expect(obtenu[i]!.length).toBe(attendu[i]!.length);
        for (let j = 0; j < attendu[i]!.length; j++) procheRelatif(obtenu[i]![j]!, attendu[i]![j]!, tolRel, tolAbs);
      }
    };

    procheRelatif(Number(valeur('DET1')), 5, 1e-12);
    comparerMat(JSON.parse(valeur('INV1')), [[0.2]], 1e-12);
    comparerMat(JSON.parse(valeur('PROD2')), ref.petites.prod2, 1e-12);
    comparerMat(JSON.parse(valeur('INV2')), ref.petites.inv2, 1e-12);
    procheRelatif(Number(valeur('DET2')), ref.petites.det2, 1e-12);
    procheRelatif(Number(valeur('DET3')), ref.petites.det3, 1e-12);
    comparerMat(JSON.parse(valeur('INV3')), ref.petites.inv3, 1e-12);
    comparerMat(JSON.parse(valeur('PRODRECT')), ref.petites.prodRect, 1e-12);
    procheRelatif(Number(valeur('DET100')), ref.petites.det100Diagonale, 1e-11);
    comparerMat(JSON.parse(valeur('INV_PS_DIAG')), ref.petites.invPresqueSingDiag, 1e-12);
    comparerMat(JSON.parse(valeur('INV_PS_PERT')), ref.petites.invPresqueSingPerturb, 1e-4, 1e-4);
    procheRelatif(Number(valeur('DET_H5')), ref.petites.detHilbert5, 1e-8, 1e-18);
    comparerMat(JSON.parse(valeur('INV_H5')), ref.petites.invHilbert5, 1e-7, 1e-5);
    expect(Number(valeur('DOT0'))).toBe(0);
    procheRelatif(Number(valeur('DOT100K')), ref.petites.dot100k, 1e-12);
    expect(Math.abs(Number(valeur('DET_SING3')))).toBeLessThan(1e-12);

    // Mêmes erreurs en français
    expect(erreur('sing2')).toBe("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
    expect(erreur('sing3')).toBe("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
    expect(erreur('nulle')).toBe("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
    expect(erreur('non_carree_det')).toBe('« determinant de » se calcule sur une matrice carrée ; celle-ci a 2 lignes et 3 colonnes.');
    expect(erreur('non_carree_inv')).toBe('« matrice inverse de » se calcule sur une matrice carrée ; celle-ci a 2 lignes et 3 colonnes.');
    expect(erreur('vide')).toContain('lit une matrice');
    expect(erreur('ligne_vide')).toContain('lit une matrice');
    expect(erreur('infini')).toContain('calcule avec un nombre');
    expect(erreur('nan')).toContain('calcule avec un nombre');
    expect(erreur('sing1')).toBe("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
    expect(erreur('dim_prod')).toBe('« a fois b » : la première matrice a 2 colonnes, la seconde 1 ligne ; il en faut autant.');
    expect(erreur('dim_dot')).toBe('« produit scalaire de … et … » : les deux listes ont autant de nombres ; ici 2 et 1.');

    for (const n of taillesGrandes) {
      const l = lignes.find((x) => x.startsWith(`GRANDE ${n} `))!;
      const p = l.split(' ').slice(2).map(Number);
      const attendu = ref.grandes[String(n)]!;
      procheRelatif(p[0]!, attendu.c00, 1e-11);
      procheRelatif(p[1]!, attendu.cMilieu, 1e-11);
      procheRelatif(p[2]!, attendu.cFin, 1e-11);
      procheRelatif(p[3]!, attendu.cSomme, 1e-11);
      procheRelatif(p[4]!, attendu.inv00, 1e-10);
      procheRelatif(p[5]!, attendu.invMilieu, 1e-10);
      procheRelatif(p[6]!, attendu.invFin, 1e-10);
      procheRelatif(p[7]!, attendu.invSomme, 1e-10);
      procheRelatif(p[8]!, attendu.det, 1e-10);
      if (verifierVitesse500 && n === 500) {
        // Avant optimisation : ~300 ms pour produit + inverse 500x500 ; avec Accelerate : ~10-20 ms.
        expect(p[9]! + p[10]!, `500x500 trop lent (${p[9]} ms + ${p[10]} ms)`).toBeLessThan(150);
      }
    }
  }

  it.skipIf(!surMac)('avec Accelerate : de 2×2 à 1 000×1 000, cas limites, sans fuite, et rapide', () => {
    const sortie = compilerEtLancerHarnaisC('blas', [10, 50, 100, 500, 1000]);
    verifierSortie(sortie, [10, 50, 100, 500, 1000], true);
  }, 120_000);

  it('mode repli sans BLAS (-DH_SANS_BLAS) : compile en -pedantic, ASan/UBSan propres, mêmes résultats face à NumPy', () => {
    const sortie = compilerEtLancerHarnaisC('repli', [10, 50, 100]);
    verifierSortie(sortie, [10, 50, 100], false);
  }, 120_000);

  it('Makefile (make et make BLAS=0) et commande « humalis compile --cible c » construisent et exécutent un programme matriciel', () => {
    const source = programme(
      'programme :',
      '>variable ma = matrice [[4, 7], [2, 6]]',
      '>variable mb = matrice [[1, 0], [0, 1]]',
      '>afficher ma fois mb',
      '>afficher determinant de ma',
      '>afficher matrice inverse de ma',
      '>afficher produit scalaire de [1, 2, 3] et [4, 5, 6]',
    );
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z2-make-'));
    try {
      for (const [chemin, contenu] of genererProgrammeC(r.application!, { nom: 'essai', source: 'essai.humalis' })) {
        writeFileSync(join(dossier, chemin), contenu);
      }
      const mk1 = spawnSync('make', [], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      expect(mk1.status, mk1.stderr).toBe(0);
      const ex1 = spawnSync(join(dossier, 'programme'), [], { cwd: dossier, encoding: 'utf8' });
      expect(ex1.status, ex1.stderr).toBe(0);
      expect(ex1.stdout).toBe('[ [ 4, 7 ], [ 2, 6 ] ]\n10\n[ [ 0.6, -0.7 ], [ -0.2, 0.4 ] ]\n32\n');

      const mk0 = spawnSync('make', ['-B', 'BLAS=0'], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      expect(mk0.status, mk0.stderr).toBe(0);
      const ex0 = spawnSync(join(dossier, 'programme'), [], { cwd: dossier, encoding: 'utf8' });
      expect(ex0.status, ex0.stderr).toBe(0);
      expect(ex0.stdout).toBe(ex1.stdout);

      // Compilation réelle via la commande humalis compile --cible c
      const fichierSource = join(dossier, 'essai.humalis');
      const sortieCli = join(dossier, 'cli-c');
      writeFileSync(fichierSource, source);
      const cli = spawnSync(process.execPath, [new URL('../dist/cli.js', import.meta.url).pathname, 'compile', fichierSource, '--cible', 'c', '--sortie', sortieCli], { encoding: 'utf8', timeout: 60_000 });
      expect(cli.status, cli.stderr).toBe(0);
      const exCli = spawnSync(join(sortieCli, 'programme'), [], { encoding: 'utf8' });
      expect(exCli.status, exCli.stderr).toBe(0);
      expect(exCli.stdout).toBe(ex1.stdout);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);
});

describe.skipIf(!swiftcPresent || !numpyPresent)('Z2 — cible Apple (Swift 6 + Accelerate) : justesse comparée à NumPy (2×2 à 1 000×1 000) et cas limites', () => {
  const ref = numpyPresent ? referencesNumpy() : ({} as ReferenceNumpy);

  it('compile sans avertissement en Swift 6 avec Accelerate, rend les mêmes résultats que NumPy et lève les mêmes erreurs', () => {
    const r = compiler(programme('page "accueil" :', '>titre "Calcul"', '>calcul m = matrice [[1, 2], [3, 4]]', '>texte "{determinant de m}"'));
    const projet = genererProjetApple(r.application!, { nom: 'Calcul', source: 'calcul.humalis' }).fichiers;
    const matricesSwift = [...projet.entries()].find(([k]) => k.endsWith('/Matrices.swift'))?.[1];
    expect(matricesSwift, 'Matrices.swift doit être produit quand le programme utilise des matrices').toBeDefined();

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z2-swift-'));
    try {
      const mainSwift = `import Foundation
func formaterNombre(_ v: Double) -> String { String(v) }
enum ErreurHumalis: Error { case refus(String) }
func videDeHumalis<T>() -> T { fatalError("aucune valeur vide ici") }
func sansArretHumalis<T>(_ vide: @autoclosure () -> T, _ lire: () throws -> T) -> T { do { return try lire() } catch { return vide() } }

func creerMatriceTest(_ n: Int, _ c1: Int, _ c2: Int, _ c3: Int, _ mod: Int, _ dec: Int, _ dmod: Int) -> [[Double]] {
    (0..<n).map { i in (0..<n).map { j in
        i == j ? (1.0 + 0.001 * Double(i % dmod)) : Double(((i * c1 + j * c2 + c3) % mod) - dec) / (100.0 * Double(n))
    }}
}
func jsonMat(_ m: [[Double]]) -> String {
    "[" + m.map { l in "[" + l.map { String(format: "%.17g", $0) }.joined(separator: ",") + "]" }.joined(separator: ",") + "]"
}
func verifierErreur(_ nom: String, _ bloc: () throws -> Void) {
    do {
        try bloc()
        print("ERR \\(nom): AUCUNE")
    } catch ErreurHumalis.refus(let msg) {
        print("ERR \\(nom): \\(msg)")
    } catch {
        print("ERR \\(nom): \\(error)")
    }
}

let a1: [[Double]] = [[5]]
print(String(format: "DET1=%.17g", determinantHumalis(a1)))
print("INV1=" + jsonMat(inverseMatriceHumalis(a1)))

let a2: [[Double]] = [[1, 2], [3, 4]]
let b2: [[Double]] = [[5, 6], [7, 8]]
print("PROD2=" + jsonMat(produitMatricesHumalis(a2, b2)))
print("INV2=" + jsonMat(inverseMatriceHumalis(a2)))
print(String(format: "DET2=%.17g", determinantHumalis(a2)))

let a3: [[Double]] = [[1, 2, 3], [0, 1, 4], [5, 6, 0]]
print(String(format: "DET3=%.17g", determinantHumalis(a3)))
print("INV3=" + jsonMat(inverseMatriceHumalis(a3)))

var ar: [[Double]] = []
for i in 0..<7 {
    var lig: [Double] = []
    for j in 0..<13 { lig.append(Double(((i * 7 + j * 3 + 1) % 11) - 5)) }
    ar.append(lig)
}
var br: [[Double]] = []
for i in 0..<13 {
    var lig: [Double] = []
    for j in 0..<5 { lig.append(Double(((i * 5 + j * 11 + 2) % 9) - 4)) }
    br.append(lig)
}
print("PRODRECT=" + jsonMat(produitMatricesHumalis(ar, br)))

var m100 = Array(repeating: Array(repeating: 0.0, count: 100), count: 100)
for i in 0..<100 { m100[i][i] = 1.5; if i + 1 < 100 { m100[i][i + 1] = 0.1 } }
print(String(format: "DET100=%.17g", determinantHumalis(m100)))

print("INV_PS_DIAG=" + jsonMat(inverseMatriceHumalis([[1.0, 0.0], [0.0, 1e-10]])))
print("INV_PS_PERT=" + jsonMat(inverseMatriceHumalis([[1.0, 1.0], [1.0, 1.0 + 1e-10]])))
let h5 = (0..<5).map { i in (0..<5).map { j in 1.0 / Double(i + j + 1) } }
print(String(format: "DET_H5=%.17g", determinantHumalis(h5)))
print("INV_H5=" + jsonMat(inverseMatriceHumalis(h5)))

print(String(format: "DOT0=%.17g", produitScalaireHumalis([], [])))
let u = (0..<100000).map { i in Double(((i * 13 + 7) % 19) - 9) / 10.0 }
let v = (0..<100000).map { i in Double(((i * 29 + 3) % 23) - 11) / 10.0 }
print(String(format: "DOT100K=%.17g", produitScalaireHumalis(u, v)))
print(String(format: "DET_SING3=%.17g", determinantHumalis([[1, 2, 3], [4, 5, 6], [7, 8, 9]])))

verifierErreur("sing2") { _ = try inverseMatriceHumalisEssai([[1, 2], [2, 4]]) }
verifierErreur("sing3") { _ = try inverseMatriceHumalisEssai([[1, 2, 3], [4, 5, 6], [7, 8, 9]]) }
verifierErreur("nulle") { _ = try inverseMatriceHumalisEssai([[0, 0], [0, 0]]) }
verifierErreur("non_carree_det") { _ = try determinantHumalisEssai([[1, 2, 3], [4, 5, 6]]) }
verifierErreur("non_carree_inv") { _ = try inverseMatriceHumalisEssai([[1, 2, 3], [4, 5, 6]]) }
verifierErreur("vide") { _ = try determinantHumalisEssai([]) }
verifierErreur("ligne_vide") { _ = try matriceHumalisEssai([[]]) }
verifierErreur("infini") { _ = try inverseMatriceHumalisEssai([[Double.infinity, 0], [0, 1]]) }
verifierErreur("nan") { _ = try determinantHumalisEssai([[Double.nan, 0], [0, 1]]) }
verifierErreur("sing1") { _ = try inverseMatriceHumalisEssai([[0]]) }
verifierErreur("dim_prod") { _ = try produitMatricesHumalisEssai([[1, 2]], [[3, 4]]) }
verifierErreur("dim_dot") { _ = try produitScalaireHumalisEssai([1, 2], [3]) }

for n in [10, 50, 100, 500, 1000] {
    let A = creerMatriceTest(n, 17, 31, 3, 97, 48, 7)
    let B = creerMatriceTest(n, 23, 13, 7, 89, 44, 5)
    let t0 = CFAbsoluteTimeGetCurrent()
    let C = produitMatricesHumalis(A, B)
    let t1 = CFAbsoluteTimeGetCurrent()
    let inv = inverseMatriceHumalis(A)
    let t2 = CFAbsoluteTimeGetCurrent()
    let det = determinantHumalis(A)
    let m = n / 2
    let cSomme = C.reduce(0.0) { $0 + $1.reduce(0.0, +) }
    let invSomme = inv.reduce(0.0) { $0 + $1.reduce(0.0, +) }
    print(String(format: "GRANDE %d %.17g %.17g %.17g %.17g %.17g %.17g %.17g %.17g %.17g %.3f %.3f",
        n, C[0][0], C[m][m], C[n - 1][n - 1], cSomme,
        inv[0][0], inv[m][m], inv[n - 1][n - 1], invSomme, det,
        (t1 - t0) * 1000.0, (t2 - t1) * 1000.0))
}
`;
      writeFileSync(join(dossier, 'Matrices.swift'), matricesSwift!);
      writeFileSync(join(dossier, 'main.swift'), mainSwift);
      const comp = spawnSync('swiftc', ['-swift-version', '6', '-O', '-Xcc', '-DACCELERATE_NEW_LAPACK', 'Matrices.swift', 'main.swift', '-o', 'essai'], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
      expect(comp.stderr).toBe('');
      expect(comp.status).toBe(0);
      const exec = spawnSync(join(dossier, 'essai'), [], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
      expect(exec.status, exec.stderr).toBe(0);

      const lignes = exec.stdout.trim().split('\n');
      const valeur = (cle: string) => lignes.find((l) => l.startsWith(`${cle}=`))!.slice(cle.length + 1);
      const erreur = (nom: string) => lignes.find((l) => l.startsWith(`ERR ${nom}: `))!.slice(`ERR ${nom}: `.length);
      const comparerMat = (obtenu: number[][], attendu: number[][], tolRel: number, tolAbs = 1e-11) => {
        expect(obtenu.length).toBe(attendu.length);
        for (let i = 0; i < attendu.length; i++) {
          for (let j = 0; j < attendu[i]!.length; j++) procheRelatif(obtenu[i]![j]!, attendu[i]![j]!, tolRel, tolAbs);
        }
      };

      comparerMat(JSON.parse(valeur('PROD2')), ref.petites.prod2, 1e-12);
      comparerMat(JSON.parse(valeur('INV2')), ref.petites.inv2, 1e-12);
      procheRelatif(Number(valeur('DET2')), ref.petites.det2, 1e-12);
      procheRelatif(Number(valeur('DET3')), ref.petites.det3, 1e-12);
      comparerMat(JSON.parse(valeur('INV3')), ref.petites.inv3, 1e-12);
      comparerMat(JSON.parse(valeur('PRODRECT')), ref.petites.prodRect, 1e-12);
      procheRelatif(Number(valeur('DET100')), ref.petites.det100Diagonale, 1e-11);
      comparerMat(JSON.parse(valeur('INV_PS_DIAG')), ref.petites.invPresqueSingDiag, 1e-12);
      comparerMat(JSON.parse(valeur('INV_PS_PERT')), ref.petites.invPresqueSingPerturb, 1e-4, 1e-4);
      procheRelatif(Number(valeur('DET_H5')), ref.petites.detHilbert5, 1e-8, 1e-18);
      comparerMat(JSON.parse(valeur('INV_H5')), ref.petites.invHilbert5, 1e-7, 1e-5);
      expect(Number(valeur('DOT0'))).toBe(0);
      procheRelatif(Number(valeur('DOT100K')), ref.petites.dot100k, 1e-12);
      expect(Math.abs(Number(valeur('DET_SING3')))).toBeLessThan(1e-12);

      expect(erreur('sing2')).toBe("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
      expect(erreur('sing3')).toBe("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
      expect(erreur('nulle')).toBe("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
      expect(erreur('non_carree_det')).toBe('« determinant de » se calcule sur une matrice carrée ; celle-ci a 2 lignes et 3 colonnes.');
      expect(erreur('non_carree_inv')).toBe('« matrice inverse de » se calcule sur une matrice carrée ; celle-ci a 2 lignes et 3 colonnes.');
      expect(erreur('vide')).toContain('lit une matrice');
      expect(erreur('ligne_vide')).toContain('lit une matrice');
      expect(erreur('infini')).toContain('calcule avec un nombre');
      expect(erreur('dim_prod')).toBe('« a fois b » : la première matrice a 2 colonnes, la seconde 1 ligne ; il en faut autant.');
      expect(erreur('dim_dot')).toBe('« produit scalaire de … et … » : les deux listes ont autant de nombres ; ici 2 et 1.');

      for (const n of [10, 50, 100, 500, 1000]) {
        const l = lignes.find((x) => x.startsWith(`GRANDE ${n} `))!;
        const p = l.split(' ').slice(2).map(Number);
        const attendu = ref.grandes[String(n)]!;
        procheRelatif(p[0]!, attendu.c00, 1e-11);
        procheRelatif(p[1]!, attendu.cMilieu, 1e-11);
        procheRelatif(p[2]!, attendu.cFin, 1e-11);
        procheRelatif(p[3]!, attendu.cSomme, 1e-11);
        procheRelatif(p[4]!, attendu.inv00, 1e-10);
        procheRelatif(p[5]!, attendu.invMilieu, 1e-10);
        procheRelatif(p[6]!, attendu.invFin, 1e-10);
        procheRelatif(p[7]!, attendu.invSomme, 1e-10);
        procheRelatif(p[8]!, attendu.det, 1e-10);
        if (n === 500) {
          // Avant optimisation : ~1 560 ms pour produit + inverse 500x500 ; avec Accelerate : ~15-40 ms.
          expect(p[9]! + p[10]!, `Apple 500x500 trop lent (${p[9]} ms + ${p[10]} ms)`).toBeLessThan(250);
        }
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);
});

describe.skipIf(!ccPresent)('Z2 — parité exacte avec --cible programme (Node) : matrices mal équilibrées, singulières et entières 2×2 à 8×8', () => {
  /** Matrices d'entiers déterministes de 2×2 à 8×8 (valeurs jusqu'à 1 000) pour vérifier determinant de. */
  const entieres: { nom: string; vals: number[][] }[] = [2, 3, 4, 5, 6, 7, 8].map((n) => ({
    nom: `ent${n}`,
    vals: Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => {
        // Entiers dans [-999, 999], diagonale non nulle, déterminant non trivial
        const base = ((i * 173 + j * 257 + n * 41 + 19) % 1999) - 999;
        return i === j ? (base === 0 ? 17 : base) : base;
      }),
    ),
  }));

  const ecrireMatHumalis = (m: number[][]) =>
    `matrice [${m.map((l) => `[${l.map((v) => String(v).replace('.', ',')).join(', ')}]`).join(', ')}]`;

  const sourceParite = programme(
    'programme :',
    '>variable m1 = matrice [[1, 0], [0, 0,0000000000000001]]',
    '>variable m2 = matrice [[puissance de 10 par -200, 0], [0, 1]]',
    '>variable m3 = matrice [[1, 0], [0, puissance de 10 par -300]]',
    '>variable s1 = matrice [[1, 2], [2, 4]]',
    '>variable s2 = matrice [[0,1, 0,2], [0,3, 0,6]]',
    '>variable s3 = matrice [[1, 2, 3], [4, 5, 6], [7, 8, 9]]',
    '>afficher determinant de m1',
    '>afficher determinant de m2',
    '>afficher determinant de m3',
    '>afficher determinant de s1',
    '>afficher determinant de s2',
    '>afficher determinant de s3',
    '>afficher matrice inverse de m1',
    '>afficher matrice inverse de m2',
    '>afficher matrice inverse de m3',
    '>essayer :',
    '>>afficher matrice inverse de s1',
    '>si erreur :',
    '>>afficher raison',
    '>essayer :',
    '>>afficher matrice inverse de s2',
    '>si erreur :',
    '>>afficher raison',
    '>essayer :',
    '>>afficher matrice inverse de s3',
    '>si erreur :',
    '>>afficher raison',
    ...entieres.flatMap((e) => [
      `>variable ${e.nom} = ${ecrireMatHumalis(e.vals)}`,
      `>afficher determinant de ${e.nom}`,
    ]),
  );

  it('C (Accelerate et -DH_SANS_BLAS) rend exactement le même texte et les mêmes erreurs que --cible programme (Node)', () => {
    const r = compiler(sourceParite);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z2-parite-'));
    try {
      // Référence : --cible programme (Node)
      const js = genererProgramme(r.application!, { nom: 'parite', source: 'parite.humalis' }).get('programme.mjs')!;
      writeFileSync(join(dossier, 'programme.mjs'), js);
      const refNode = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
      expect(refNode.status, refNode.stderr).toBe(0);

      // Cible C : Accelerate (macOS) et mode repli (-DH_SANS_BLAS)
      const fichiersC = genererProgrammeC(r.application!, { nom: 'parite', source: 'parite.humalis' });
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
        const bin = join(dossier, `parite_${nom}`);
        const cc = spawnSync(compilateurC, ['-O2', '-std=c11', '-ffp-contract=off', '-Wall', '-Wextra', '-DH_COMPTER', '-o', bin, 'programme.c', 'humalis.c', ...srcsMaths, '-lm', ...flags], { cwd: dossier, encoding: 'utf8' });
        expect(cc.stderr, `compil ${nom}`).toBe('');
        expect(cc.status, `compil ${nom}`).toBe(0);
        const exec = spawnSync(bin, [], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
        expect(exec.status, `exec ${nom}: ${exec.stderr}`).toBe(0);
        expect(exec.stderr, `fuites ${nom}`).not.toContain('objets non libérés');
        expect(exec.stdout, `sortie ${nom} vs Node`).toBe(refNode.stdout);
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it.skipIf(!swiftcPresent)('Apple Swift 6 (Accelerate) rend exactement les mêmes valeurs et erreurs que --cible programme (Node)', () => {
    const r = compiler(sourceParite);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z2-parite-swift-'));
    try {
      // Référence Node : extraire les lignes affichées
      const js = genererProgramme(r.application!, { nom: 'parite', source: 'parite.humalis' }).get('programme.mjs')!;
      writeFileSync(join(dossier, 'programme.mjs'), js);
      const refNode = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
      expect(refNode.status, refNode.stderr).toBe(0);
      const lignesNode = refNode.stdout.trim().split('\n');

      const ra = compiler(programme('page "accueil" :', '>titre "P"', '>calcul m = matrice [[1, 2], [3, 4]]', '>texte "{determinant de m}"'));
      const projet = genererProjetApple(ra.application!, { nom: 'Parite', source: 'parite.humalis' }).fichiers;
      const matricesSwift = [...projet.entries()].find(([k]) => k.endsWith('/Matrices.swift'))![1];

      const ecrireMatSwift = (m: number[][]) => `[${m.map((l) => `[${l.map((v) => `${v}.0`).join(', ')}]`).join(', ')}]`;
      const mainSwift = `import Foundation
func formaterNombre(_ v: Double) -> String { String(v) }
enum ErreurHumalis: Error { case refus(String) }
func videDeHumalis<T>() -> T { fatalError("aucune valeur vide ici") }
func sansArretHumalis<T>(_ vide: @autoclosure () -> T, _ lire: () throws -> T) -> T { do { return try lire() } catch { return vide() } }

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
func afficherErreur(_ bloc: () throws -> [[Double]]) {
    do {
        print(formaterMatJs(try bloc()))
    } catch ErreurHumalis.refus(let msg) {
        print(msg)
    } catch {
        print("\\(error)")
    }
}

let m1: [[Double]] = [[1, 0], [0, 1e-16]]
let m2: [[Double]] = [[1e-200, 0], [0, 1]]
let m3: [[Double]] = [[1, 0], [0, 1e-300]]
let s1: [[Double]] = [[1, 2], [2, 4]]
let s2: [[Double]] = [[0.1, 0.2], [0.3, 0.6]]
let s3: [[Double]] = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]

print(formaterNombreJs(determinantHumalis(m1)))
print(formaterNombreJs(determinantHumalis(m2)))
print(formaterNombreJs(determinantHumalis(m3)))
print(formaterNombreJs(determinantHumalis(s1)))
print(formaterNombreJs(determinantHumalis(s2)))
print(formaterNombreJs(determinantHumalis(s3)))
print(formaterMatJs(inverseMatriceHumalis(m1)))
print(formaterMatJs(inverseMatriceHumalis(m2)))
print(formaterMatJs(inverseMatriceHumalis(m3)))
afficherErreur { try inverseMatriceHumalisEssai(s1) }
afficherErreur { try inverseMatriceHumalisEssai(s2) }
afficherErreur { try inverseMatriceHumalisEssai(s3) }
${entieres.map((e) => `print(formaterNombreJs(determinantHumalis(${ecrireMatSwift(e.vals)})))`).join('\n')}
`;
      writeFileSync(join(dossier, 'Matrices.swift'), matricesSwift);
      writeFileSync(join(dossier, 'main.swift'), mainSwift);
      const comp = spawnSync('swiftc', ['-swift-version', '6', '-O', '-Xcc', '-DACCELERATE_NEW_LAPACK', 'Matrices.swift', 'main.swift', '-o', 'essai'], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
      expect(comp.stderr).toBe('');
      expect(comp.status).toBe(0);
      const exec = spawnSync(join(dossier, 'essai'), [], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
      expect(exec.status, exec.stderr).toBe(0);
      expect(exec.stdout.trim().split('\n')).toEqual(lignesNode);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);
});
