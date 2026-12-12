/**
 * humalis.c : les matrices (niveau 5), une liste de lignes de nombres, toutes de même longueur.
 * Les mêmes résultats et les mêmes messages d'erreur en français que l'outil JavaScript
 * (src/cibles/web/generaliste.ts, « Les matrices ») ; le produit matriciel, le produit scalaire,
 * le déterminant et l'inverse s'appuient sur BLAS et LAPACK (Accelerate sur macOS via
 * -DH_BLAS_ACCELERATE, OpenBLAS ailleurs via -DH_BLAS_OPENBLAS), avec une solution de repli
 * complète en C pur quand aucune bibliothèque n'est liée (-DH_SANS_BLAS, WebAssembly, carte).
 */
import { C_ALGEBRE } from './execution-algebre.js';

export const C_MATRICES = String.raw`
/* ─── Les matrices ────────────────────────────────────────────────────── */

#if !defined(H_SANS_BLAS) && !defined(H_CARTE) && !defined(__wasi__)
#if defined(H_BLAS_ACCELERATE)
#ifndef ACCELERATE_NEW_LAPACK
#define ACCELERATE_NEW_LAPACK
#endif
#include <Accelerate/Accelerate.h>
#define H_AVEC_BLAS 1
#define H_CBLAS_LIGNE CblasRowMajor
#define H_CBLAS_DIRECT CblasNoTrans
typedef __LAPACK_int HBlasInt;
#elif defined(H_BLAS_OPENBLAS)
#define H_AVEC_BLAS 1
#define H_CBLAS_LIGNE 101
#define H_CBLAS_DIRECT 111
typedef int HBlasInt;
extern void cblas_dgemm(int order, int transA, int transB, int m, int n, int k, double alpha, const double *a, int lda, const double *b, int ldb, double beta, double *c, int ldc);
extern double cblas_ddot(int n, const double *x, int incx, const double *y, int incy);
extern void dgetrf_(int *m, int *n, double *a, int *lda, int *ipiv, int *info);
extern void dgetri_(int *n, double *a, int *lda, int *ipiv, double *work, int *lwork, int *info);
extern void dgecon_(const char *norm, int *n, const double *a, int *lda, double *anorm, double *rcond, double *work, int *iwork, int *info);
extern void dgetrs_(const char *trans, int *n, int *nrhs, const double *a, int *lda, const int *ipiv, double *b, int *ldb, int *info);
extern void dsyev_(const char *jobz, const char *uplo, int *n, double *a, int *lda, double *w, double *work, int *lwork, int *info);
extern void dgeev_(const char *jobvl, const char *jobvr, int *n, double *a, int *lda, double *wr, double *wi, double *vl, int *ldvl, double *vr, int *ldvr, double *work, int *lwork, int *info);
extern void dgeqrf_(int *m, int *n, double *a, int *lda, double *tau, double *work, int *lwork, int *info);
extern void dorgqr_(int *m, int *n, int *k, double *a, int *lda, const double *tau, double *work, int *lwork, int *info);
extern void dpotrf_(const char *uplo, int *n, double *a, int *lda, int *info);
extern void dgesvd_(const char *jobu, const char *jobvt, int *m, int *n, double *a, int *lda, double *s, double *u, int *ldu, double *vt, int *ldvt, double *work, int *lwork, int *info);
#endif
#endif

typedef struct { size_t lignes, colonnes; double *v; } HMatrice;

#define H_M(m, i, j) ((m).v[(i) * (m).colonnes + (j)])

static HMatrice h_matrice_allouee(size_t lignes, size_t colonnes) {
  HMatrice m = { lignes, colonnes, h_bloc((lignes * colonnes + 1) * sizeof(double)) };
  return m;
}

static HMatrice h_matrice_vide(size_t lignes, size_t colonnes) {
  HMatrice m = h_matrice_allouee(lignes, colonnes);
  memset(m.v, 0, lignes * colonnes * sizeof(double));
  return m;
}

/** La matrice lue, vérifiée : au moins une ligne, au moins un nombre, des lignes de même longueur. */
static HMatrice h_matrice_lue(const char *mot, HValeur valeur) {
  if (valeur.genre != H_LISTE || h_l(valeur)->nombre == 0) h_erreur("« %s » lit une matrice : une liste de lignes de nombres (matrice [[1, 2], [3, 4]]) ; %s n'en est pas une.", mot, h_extrait(valeur));
  HListe *l = h_l(valeur);
  size_t colonnes = 0;
  bool egales = true;
  /* Vérification ligne par ligne dans le même ordre que JavaScript : ligne vide, puis nombres, puis longueurs. */
  for (size_t i = 0; i < l->nombre; i++) {
    HValeur ligne = l->elements[i];
    if (ligne.genre != H_LISTE || h_l(ligne)->nombre == 0) h_erreur("« %s » lit une matrice : chaque ligne est une liste d'au moins un nombre ; la ligne %zu est %s.", mot, i + 1, h_extrait(ligne));
    HListe *li = h_l(ligne);
    if (i == 0) colonnes = li->nombre;
    else if (li->nombre != colonnes) egales = false;
    for (size_t j = 0; j < li->nombre; j++) (void)h_nombre_lu(mot, li->elements[j]);
  }
  if (!egales) {
    HEcrit e;
    h_ecrit_debut(&e, 32);
    for (size_t i = 0; i < l->nombre; i++) {
      char n[32];
      snprintf(n, sizeof n, "%s%zu", i ? ", " : "", h_l(l->elements[i])->nombre);
      h_ecrit_c(&e, n);
    }
    h_ecrit(&e, "", 1);
    h_erreur("« %s » : chaque ligne d'une matrice a autant de nombres ; ici %s.", mot, (char *)e.bloc->memoire);
  }
  HMatrice m = h_matrice_allouee(l->nombre, colonnes);
  for (size_t i = 0; i < l->nombre; i++) {
    HListe *ligne = h_l(l->elements[i]);
    double *dest = m.v + i * colonnes;
    for (size_t j = 0; j < colonnes; j++) {
      HValeur el = ligne->elements[j];
      dest[j] = el.genre == H_NOMBRE ? el.v.n : el.genre == H_ENTIER ? (double)el.v.e : h_nombre_lu(mot, el);
    }
  }
  return m;
}

/** Un nombre de la matrice : entier tant qu'il l'est (il s'écrit pareil). */
static HValeur h_nombre_matrice(double x) { return x == 0 && signbit(x) ? h_nombre(x) : h_compteur(x); }

static HValeur h_depuis_matrice(HMatrice m) {
  HValeur r = h_liste_vide(m.lignes);
  for (size_t i = 0; i < m.lignes; i++) {
    HValeur ligne = h_liste_vide(m.colonnes);
    const double *src = m.v + i * m.colonnes;
    for (size_t j = 0; j < m.colonnes; j++) h_liste_pousser(h_l(ligne), h_nombre_matrice(src[j]));
    h_liste_pousser(h_l(r), ligne);
  }
  return r;
}

static const double H_PUISS10[23] = {
  1e0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11,
  1e12, 1e13, 1e14, 1e15, 1e16, 1e17, 1e18, 1e19, 1e20, 1e21, 1e22
};

/** Arrondi décimal à 12 chiffres significatifs (nettoyage à 14 chiffres puis moitié en s'éloignant de zéro, comme JavaScript). */
static double h_douze_chiffres(double x) {
  if (!isfinite(x) || x == 0.0) return x == 0.0 ? 0.0 : x;
  char t[64];
  snprintf(t, sizeof t, "%.30e", fabs(x));
  char chiffres[40];
  int k = 0;
  char *e = strchr(t, 'e');
  for (char *c = t; c < e; c++) if (*c >= '0' && *c <= '9') chiffres[k++] = *c;
  int exposant = atoi(e + 1);
  if (chiffres[14] >= '5') {
    int i = 13;
    while (i >= 0 && chiffres[i] == '9') chiffres[i--] = '0';
    if (i >= 0) chiffres[i]++;
    else { memmove(chiffres + 1, chiffres, 14); chiffres[0] = '1'; exposant++; }
  }
  if (chiffres[12] >= '5') {
    int i = 11;
    while (i >= 0 && chiffres[i] == '9') chiffres[i--] = '0';
    if (i >= 0) chiffres[i]++;
    else { memmove(chiffres + 1, chiffres, 12); chiffres[0] = '1'; exposant++; }
  }
  char s[64];
  snprintf(s, sizeof s, "%s%c.%.11se%d", x < 0 ? "-" : "", chiffres[0], chiffres + 1, exposant);
  double r = strtod(s, NULL);
  return r == 0.0 ? 0.0 : r;
}

/** Arrondi rapide à 12 chiffres significatifs (identique à h_douze_chiffres, avec repli exact près des moitiés). */
static double h_douze_chiffres_rapide(double x) {
  if (!isfinite(x) || x == 0.0) return x == 0.0 ? 0.0 : x;
  double ax = fabs(x);
  int exp10 = (int)floor(log10(ax));
  int k = 11 - exp10;
  if (k < -22 || k > 22) return h_douze_chiffres(x);
  double r;
  if (k >= 0) {
    double p = H_PUISS10[k];
    double y = ax * p;
    if (fabs(y - floor(y) - 0.5) < 6e-3 || y >= 1e12 - 1.0) return h_douze_chiffres(x);
    r = round(y) / p;
  } else {
    double p = H_PUISS10[-k];
    double y = ax / p;
    if (fabs(y - floor(y) - 0.5) < 6e-3 || y >= 1e12 - 1.0) return h_douze_chiffres(x);
    r = round(y) * p;
  }
  return r == 0.0 ? 0.0 : (x < 0.0 ? -r : r);
}

static bool h_tous_entiers(const double *v, size_t n) {
  for (size_t i = 0; i < n; i++) if (v[i] != trunc(v[i])) return false;
  return true;
}

/** Préserve un entier sûr exact (<= 2^53 - 1) sur entrées entières ; sinon arrondit à 12 chiffres significatifs. */
static double h_arrondi_resultat_matrice(double x, bool entiers, bool rapide) {
  if (!isfinite(x) || x == 0.0) return x == 0.0 ? 0.0 : x;
  if (entiers && x == trunc(x) && fabs(x) <= 9007199254740991.0) return x;
  return rapide ? h_douze_chiffres_rapide(x) : h_douze_chiffres(x);
}

/** Arrondit les résultats de l'inverse (même règle que JavaScript : 0 sous min(max_ligne, max_colonne) * 1e-13, puis 12 chiffres significatifs). */
static void h_arrondi_matrice(HMatrice m) {
  size_t total = m.lignes * m.colonnes;
  double *max_ligne = h_bloc(m.lignes * sizeof(double));
  double *max_colonne = h_bloc(m.colonnes * sizeof(double));
  memset(max_ligne, 0, m.lignes * sizeof(double));
  memset(max_colonne, 0, m.colonnes * sizeof(double));
  for (size_t i = 0; i < m.lignes; i++) {
    const double *li = m.v + i * m.colonnes;
    double ml = 0.0;
    for (size_t j = 0; j < m.colonnes; j++) {
      double ax = fabs(li[j]);
      if (ax > ml) ml = ax;
      if (ax > max_colonne[j]) max_colonne[j] = ax;
    }
    max_ligne[i] = ml;
  }
  if (total <= 256) {
    for (size_t i = 0; i < m.lignes; i++) {
      double *li = m.v + i * m.colonnes;
      double ml = max_ligne[i];
      for (size_t j = 0; j < m.colonnes; j++) {
        double v = li[j];
        double ref = ml < max_colonne[j] ? ml : max_colonne[j];
        li[j] = fabs(v) <= ref * 1e-13 ? 0.0 : h_douze_chiffres(v);
      }
    }
  } else {
    for (size_t i = 0; i < m.lignes; i++) {
      double *li = m.v + i * m.colonnes;
      double ml = max_ligne[i];
      for (size_t j = 0; j < m.colonnes; j++) {
        double v = li[j];
        double ref = ml < max_colonne[j] ? ml : max_colonne[j];
        li[j] = fabs(v) <= ref * 1e-13 ? 0.0 : h_douze_chiffres_rapide(v);
      }
    }
  }
}

static const char *h_s(size_t n) { return n > 1 ? "s" : ""; }

HValeur h_matrice(HValeur valeur) { return h_depuis_matrice(h_matrice_lue("matrice", valeur)); }

HValeur h_produit_matrices(HValeur a, HValeur b) {
  HMatrice x = h_matrice_lue("fois", a), y = h_matrice_lue("fois", b);
  if (x.colonnes != y.lignes) h_erreur("« a fois b » : la première matrice a %zu colonne%s, la seconde %zu ligne%s ; il en faut autant.", x.colonnes, h_s(x.colonnes), y.lignes, h_s(y.lignes));
  bool entiers = h_tous_entiers(x.v, x.lignes * x.colonnes) && h_tous_entiers(y.v, y.lignes * y.colonnes);
  HMatrice r;
#ifdef H_AVEC_BLAS
  if (x.lignes <= 2147483647u && y.colonnes <= 2147483647u && y.lignes <= 2147483647u) {
    r = h_matrice_allouee(x.lignes, y.colonnes);
    cblas_dgemm(H_CBLAS_LIGNE, H_CBLAS_DIRECT, H_CBLAS_DIRECT,
      (HBlasInt)x.lignes, (HBlasInt)y.colonnes, (HBlasInt)y.lignes,
      1.0, x.v, (HBlasInt)x.colonnes, y.v, (HBlasInt)y.colonnes,
      0.0, r.v, (HBlasInt)y.colonnes);
    size_t total = r.lignes * r.colonnes;
    bool rapide = total > 256;
    for (size_t i = 0; i < total; i++) r.v[i] = h_arrondi_resultat_matrice(r.v[i], entiers, rapide);
    return h_depuis_matrice(r);
  }
#endif
  /* Repli en C pur : boucle i, k, j favorable au cache. */
  r = h_matrice_vide(x.lignes, y.colonnes);
  for (size_t i = 0; i < x.lignes; i++) {
    double *ri = r.v + i * y.colonnes;
    const double *xi = x.v + i * x.colonnes;
    for (size_t k = 0; k < y.lignes; k++) {
      double aik = xi[k];
      if (aik == 0.0) continue;
      const double *yk = y.v + k * y.colonnes;
      for (size_t j = 0; j < y.colonnes; j++) ri[j] += aik * yk[j];
    }
  }
  size_t total = r.lignes * r.colonnes;
  bool rapide = total > 256;
  for (size_t i = 0; i < total; i++) r.v[i] = h_arrondi_resultat_matrice(r.v[i], entiers, rapide);
  return h_depuis_matrice(r);
}

static HValeur h_ajout_matrices(const char *mot, HValeur a, HValeur b, double signe) {
  HMatrice x = h_matrice_lue(mot, a), y = h_matrice_lue(mot, b);
  if (x.lignes != y.lignes || x.colonnes != y.colonnes) h_erreur("« %s » réunit deux matrices de même taille ; ici %zu × %zu et %zu × %zu.", mot, x.lignes, x.colonnes, y.lignes, y.colonnes);
  HMatrice r = h_matrice_allouee(x.lignes, x.colonnes);
  for (size_t i = 0; i < x.lignes * x.colonnes; i++) r.v[i] = x.v[i] + signe * y.v[i];
  return h_depuis_matrice(r);
}

HValeur h_addition_matrices(HValeur a, HValeur b) { return h_ajout_matrices("+", a, b, 1); }
HValeur h_soustraction_matrices(HValeur a, HValeur b) { return h_ajout_matrices("-", a, b, -1); }

HValeur h_echelle_matrice(HValeur k, HValeur a) {
  double n = h_nombre_lu("*", k);
  HMatrice x = h_matrice_lue("*", a);
  HMatrice r = h_matrice_allouee(x.lignes, x.colonnes);
  for (size_t i = 0; i < x.lignes * x.colonnes; i++) r.v[i] = n * x.v[i];
  return h_depuis_matrice(r);
}

HValeur h_transposee(HValeur a) {
  HMatrice x = h_matrice_lue("transposee de", a);
  HMatrice r = h_matrice_allouee(x.colonnes, x.lignes);
  for (size_t i = 0; i < x.lignes; i++) for (size_t j = 0; j < x.colonnes; j++) H_M(r, j, i) = H_M(x, i, j);
  return h_depuis_matrice(r);
}

static HMatrice h_matrice_carree(const char *mot, HValeur a) {
  HMatrice x = h_matrice_lue(mot, a);
  if (x.lignes != x.colonnes) h_erreur("« %s » se calcule sur une matrice carrée ; celle-ci a %zu ligne%s et %zu colonne%s.", mot, x.lignes, h_s(x.lignes), x.colonnes, h_s(x.colonnes));
  return x;
}

/** Norme infinie de A (= norme 1 de A^T, qui est le tampon ligne vu en ordre colonne par LAPACK). */
static double h_norme_inf_matrice(HMatrice m) {
  double max_ligne = 0.0;
  for (size_t i = 0; i < m.lignes; i++) {
    double s = 0.0;
    const double *li = m.v + i * m.colonnes;
    for (size_t j = 0; j < m.colonnes; j++) s += fabs(li[j]);
    if (s > max_ligne) max_ligne = s;
  }
  return max_ligne;
}

/** Produit des pivots diagonaux d'une factorisation LU sans débordement ni perte de précision intermédiaire. */
static double h_produit_diagonale_lu(const double *u, size_t n, double signe, bool entiers) {
  double mantisse = signe;
  int exposant = 0;
  for (size_t i = 0; i < n; i++) {
    double d = u[i * n + i];
    if (d == 0.0) return 0.0;
    if (!isfinite(d)) return d * mantisse;
    int e1 = 0, e2 = 0;
    mantisse *= frexp(d, &e1);
    mantisse = frexp(mantisse, &e2);
    exposant += e1 + e2;
  }
  double res = ldexp(mantisse, exposant);
  return h_arrondi_resultat_matrice(res, entiers, false);
}

/** Repli C pur : factorisation LU sur place avec pivotage partiel ; renvoie false si la matrice est singulière. */
static bool h_lu_repli(HMatrice m, size_t *perm, double *signe_out, double *min_pivot_out, double *max_pivot_out) {
  size_t n = m.lignes;
  double signe = 1.0, min_p = INFINITY, max_p = 0.0;
  for (size_t i = 0; i < n; i++) perm[i] = i;
  for (size_t k = 0; k < n; k++) {
    size_t pivot = k;
    double best = fabs(H_M(m, k, k));
    for (size_t i = k + 1; i < n; i++) {
      double v = fabs(H_M(m, i, k));
      if (v > best) { best = v; pivot = i; }
    }
    if (best == 0.0) {
      if (signe_out) *signe_out = 0.0;
      return false;
    }
    if (best < min_p) min_p = best;
    if (best > max_p) max_p = best;
    if (pivot != k) {
      double *lk = m.v + k * n, *lp = m.v + pivot * n;
      for (size_t j = 0; j < n; j++) { double t = lk[j]; lk[j] = lp[j]; lp[j] = t; }
      size_t tp = perm[k]; perm[k] = perm[pivot]; perm[pivot] = tp;
      signe = -signe;
    }
    double piv = H_M(m, k, k);
    const double *lk = m.v + k * n;
    for (size_t i = k + 1; i < n; i++) {
      double *li = m.v + i * n;
      double facteur = li[k] / piv;
      li[k] = facteur;
      if (facteur == 0.0) continue;
      for (size_t j = k + 1; j < n; j++) li[j] -= facteur * lk[j];
    }
  }
  if (signe_out) *signe_out = signe;
  if (min_pivot_out) *min_pivot_out = min_p;
  if (max_pivot_out) *max_pivot_out = max_p;
  return true;
}

/** Différence de produits compensée par les résidus exacts des multiplications. */
static double h_mineur_entier(double a, double b, double c, double d) {
  double bc = b * c;
  return fma(a, d, -bc) + fma(-b, c, bc);
}

/** Le déterminant par la méthode de Bareiss (exacte sur les petites matrices entières, identique à JavaScript). */
static double h_bareiss(HMatrice m, bool entiers) {
  size_t n = m.lignes;
  double signe = 1.0, precedent = 1.0;
  for (size_t k = 0; k + 1 < n; k++) {
    if (H_M(m, k, k) == 0.0) {
      size_t r = k + 1;
      while (r < n && H_M(m, r, k) == 0.0) r++;
      if (r == n) return 0.0;
      for (size_t j = 0; j < n; j++) { double t = H_M(m, k, j); H_M(m, k, j) = H_M(m, r, j); H_M(m, r, j) = t; }
      signe = -signe;
    }
    for (size_t i = k + 1; i < n; i++) {
      for (size_t j = k + 1; j < n; j++) H_M(m, i, j) = (H_M(m, i, j) * H_M(m, k, k) - H_M(m, i, k) * H_M(m, k, j)) / precedent;
    }
    precedent = H_M(m, k, k);
  }
  double d = signe * H_M(m, n - 1, n - 1);
  return h_arrondi_resultat_matrice(d, entiers, false);
}

/** Ancien chemin exact (Bareiss + Gauss-Jordan + arrondi) pour les cas rares mal équilibrés ou singuliers. */
static HValeur h_inverse_classique(HMatrice x, bool pivot_nul_lu) {
  size_t n = x.lignes;
  HMatrice copie = h_matrice_allouee(n, n);
  memcpy(copie.v, x.v, n * n * sizeof(double));
  double det = h_bareiss(copie, h_tous_entiers(x.v, n * n));
  if (det == 0.0 || (pivot_nul_lu && !isfinite(det))) {
    h_erreur("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
  }
  HMatrice m = h_matrice_vide(n, 2 * n);
  for (size_t i = 0; i < n; i++) {
    for (size_t j = 0; j < n; j++) H_M(m, i, j) = H_M(x, i, j);
    H_M(m, i, n + i) = 1.0;
  }
  for (size_t k = 0; k < n; k++) {
    size_t pivot = k;
    for (size_t i = k + 1; i < n; i++) if (fabs(H_M(m, i, k)) > fabs(H_M(m, pivot, k))) pivot = i;
    for (size_t j = 0; j < 2 * n; j++) { double t = H_M(m, k, j); H_M(m, k, j) = H_M(m, pivot, j); H_M(m, pivot, j) = t; }
    double p = H_M(m, k, k);
    if (p == 0.0) h_erreur("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
    for (size_t j = 0; j < 2 * n; j++) H_M(m, k, j) /= p;
    for (size_t i = 0; i < n; i++) {
      if (i == k || H_M(m, i, k) == 0.0) continue;
      double f = H_M(m, i, k);
      for (size_t j = 0; j < 2 * n; j++) H_M(m, i, j) -= f * H_M(m, k, j);
    }
  }
  HMatrice r = h_matrice_allouee(n, n);
  for (size_t i = 0; i < n; i++) for (size_t j = 0; j < n; j++) H_M(r, i, j) = H_M(m, i, n + j);
  h_arrondi_matrice(r);
  return h_depuis_matrice(r);
}

static double h_determinant_calcul(HMatrice m) {
  size_t n = m.lignes;
  bool entiers = h_tous_entiers(m.v, n * n);
  if (n == 1) return h_arrondi_resultat_matrice(m.v[0], entiers, false);
  if (n == 2 && entiers) {
    double det = h_mineur_entier(m.v[0], m.v[1], m.v[2], m.v[3]);
    if (isfinite(det)) return h_arrondi_resultat_matrice(det, true, false);
  }
  /* Petites matrices : Bareiss garde exactement les mêmes chiffres que Node (entiers et singulières flottantes). */
  if (n <= 12) {
    HMatrice copie = h_matrice_allouee(n, n);
    memcpy(copie.v, m.v, n * n * sizeof(double));
    double d = h_bareiss(copie, entiers);
    if (isfinite(d)) return d;
  }
#ifdef H_AVEC_BLAS
  if (n <= 2147483647u) {
    /* Le tampon en ordre ligne est A^T en ordre colonne ; det(A^T) = det(A), donc aucune transposition. */
    HBlasInt nn = (HBlasInt)n, info = 0;
    HBlasInt *ipiv = h_bloc(n * sizeof(HBlasInt));
    dgetrf_(&nn, &nn, m.v, &nn, ipiv, &info);
    if (info > 0) return 0.0;
    double signe = 1.0;
    for (size_t i = 0; i < n; i++) if (ipiv[i] != (HBlasInt)(i + 1)) signe = -signe;
    return h_produit_diagonale_lu(m.v, n, signe, entiers);
  }
#endif
  size_t *perm = h_bloc(n * sizeof(size_t));
  double signe = 1.0;
  if (!h_lu_repli(m, perm, &signe, NULL, NULL)) return 0.0;
  return h_produit_diagonale_lu(m.v, n, signe, entiers);
}

HValeur h_determinant(HValeur a) { return h_nombre_matrice(h_determinant_calcul(h_matrice_carree("determinant de", a))); }

HValeur h_inverse_matrice(HValeur a) {
  HMatrice x = h_matrice_carree("matrice inverse de", a);
  size_t n = x.lignes;
  if (n == 1) {
    if (x.v[0] == 0.0) h_erreur("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
    x.v[0] = h_douze_chiffres(1.0 / x.v[0]);
    return h_depuis_matrice(x);
  }
  if (n == 2 && h_tous_entiers(x.v, 4)) {
    double det = h_mineur_entier(x.v[0], x.v[1], x.v[2], x.v[3]);
    if (det == 0.0) h_erreur("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
    if (isfinite(det)) {
      HMatrice r = h_matrice_allouee(2, 2);
      r.v[0] = h_douze_chiffres(x.v[3] / det);
      r.v[1] = h_douze_chiffres(-x.v[1] / det);
      r.v[2] = h_douze_chiffres(-x.v[2] / det);
      r.v[3] = h_douze_chiffres(x.v[0] / det);
      return h_depuis_matrice(r);
    }
  }
  double anorm = h_norme_inf_matrice(x);
  if (anorm == 0.0) h_erreur("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
#ifdef H_AVEC_BLAS
  if (n <= 2147483647u) {
    /* (A^T)^(-1) = (A^(-1))^T : dgetrf_ puis dgetri_ sur une copie de travail en ordre ligne. */
    HMatrice travail = h_matrice_allouee(n, n);
    memcpy(travail.v, x.v, n * n * sizeof(double));
    HBlasInt nn = (HBlasInt)n, info = 0;
    HBlasInt *ipiv = h_bloc(n * sizeof(HBlasInt));
    dgetrf_(&nn, &nn, travail.v, &nn, ipiv, &info);
    if (info > 0) return h_inverse_classique(x, true);
    double rcond = 0.0;
    double *work_con = h_bloc(4 * n * sizeof(double));
    HBlasInt *iwork = h_bloc(n * sizeof(HBlasInt));
    char norme = '1';
    HBlasInt info_con = 0;
    dgecon_(&norme, &nn, travail.v, &nn, &anorm, &rcond, work_con, iwork, &info_con);
    if (info_con != 0 || !isfinite(rcond) || rcond < 1e-15) {
      /* Cas rare (singulière ou mal équilibrée) : on reprend l'ancien chemin exact (Bareiss + Gauss-Jordan). */
      return h_inverse_classique(x, false);
    }
    HBlasInt lwork = -1;
    double work_opt = 0.0;
    dgetri_(&nn, travail.v, &nn, ipiv, &work_opt, &lwork, &info);
    lwork = (info == 0 && work_opt >= (double)nn && work_opt < 2147483647.0) ? (HBlasInt)work_opt : nn;
    double *work = h_bloc((size_t)lwork * sizeof(double));
    dgetri_(&nn, travail.v, &nn, ipiv, work, &lwork, &info);
    if (info > 0) return h_inverse_classique(x, true);
    h_arrondi_matrice(travail);
    return h_depuis_matrice(travail);
  }
#endif
  /* Repli en C pur : chemin classique pour les petites matrices, LU au-delà avec repli classique sur cas rare. */
  if (n <= 16) return h_inverse_classique(x, false);
  HMatrice travail = h_matrice_allouee(n, n);
  memcpy(travail.v, x.v, n * n * sizeof(double));
  size_t *perm = h_bloc(n * sizeof(size_t));
  double min_p = 0.0, max_p = 0.0;
  bool lu_ok = h_lu_repli(travail, perm, NULL, &min_p, &max_p);
  if (!lu_ok || max_p == 0.0 || min_p / max_p < 1e-15) {
    return h_inverse_classique(x, !lu_ok);
  }
  HMatrice r = h_matrice_allouee(n, n);
  double *col = h_bloc(n * sizeof(double));
  for (size_t j = 0; j < n; j++) {
    for (size_t i = 0; i < n; i++) col[i] = (perm[i] == j) ? 1.0 : 0.0;
    for (size_t i = 0; i < n; i++) {
      double s = col[i];
      const double *li = travail.v + i * n;
      for (size_t k = 0; k < i; k++) s -= li[k] * col[k];
      col[i] = s;
    }
    for (size_t i = n; i-- > 0;) {
      double s = col[i];
      const double *li = travail.v + i * n;
      for (size_t k = i + 1; k < n; k++) s -= li[k] * col[k];
      col[i] = s / li[i];
      H_M(r, i, j) = col[i];
    }
  }
  h_arrondi_matrice(r);
  return h_depuis_matrice(r);
}

HValeur h_identite(HValeur taille) {
  double n = h_nombre_lu("identite de", taille);
  if (n != trunc(n) || n < 1) {
    char e[40];
    h_nombre_js(n, e);
    h_erreur("« identite de » : la taille est un nombre entier, au moins 1 ; %s n'en est pas un.", e);
  }
  HMatrice r = h_matrice_vide((size_t)n, (size_t)n);
  for (size_t i = 0; i < (size_t)n; i++) H_M(r, i, i) = 1;
  return h_depuis_matrice(r);
}

HValeur h_produit_scalaire(HValeur u, HValeur v) {
  HListe *x = h_liste_lue(u, "produit scalaire de"), *y = h_liste_lue(v, "produit scalaire de … et");
  if (x->nombre != y->nombre) h_erreur("« produit scalaire de … et … » : les deux listes ont autant de nombres ; ici %zu et %zu.", x->nombre, y->nombre);
  size_t n = x->nombre;
  if (n == 0) return h_compteur(0);
#ifdef H_AVEC_BLAS
  if (n <= 2147483647u) {
    double *xu = h_bloc(n * sizeof(double));
    double *xv = h_bloc(n * sizeof(double));
    bool entiers = true;
    for (size_t i = 0; i < n; i++) {
      xu[i] = h_nombre_lu("produit scalaire de", x->elements[i]);
      xv[i] = h_nombre_lu("produit scalaire de", y->elements[i]);
      if (entiers && (xu[i] != trunc(xu[i]) || xv[i] != trunc(xv[i]))) entiers = false;
    }
    return h_nombre_matrice(h_arrondi_resultat_matrice(cblas_ddot((HBlasInt)n, xu, 1, xv, 1), entiers, false));
  }
#endif
  bool entiers = true;
  double somme = 0;
  for (size_t i = 0; i < n; i++) {
    double xi = h_nombre_lu("produit scalaire de", x->elements[i]);
    double yi = h_nombre_lu("produit scalaire de", y->elements[i]);
    if (entiers && (xi != trunc(xi) || yi != trunc(yi))) entiers = false;
    somme += xi * yi;
  }
  return h_nombre_matrice(h_arrondi_resultat_matrice(somme, entiers, false));
}

HValeur h_element_matrice(HValeur a, HValeur ligne, HValeur colonne) {
  HMatrice x = h_matrice_lue("element … , … de", a);
  double i = h_nombre_lu("element … , … de", ligne), j = h_nombre_lu("element … , … de", colonne);
  if (i != trunc(i) || j != trunc(j) || i < 1 || j < 1 || i > (double)x.lignes || j > (double)x.colonnes) {
    char a1[40], a2[40];
    h_nombre_js(i, a1);
    h_nombre_js(j, a2);
    h_erreur("« element %s, %s de … » : la matrice a %zu ligne%s et %zu colonne%s, à partir de 1.", a1, a2, x.lignes, h_s(x.lignes), x.colonnes, h_s(x.colonnes));
  }
  return h_nombre_matrice(H_M(x, (size_t)i - 1, (size_t)j - 1));
}
` + C_ALGEBRE;
