/**
 * humalis.c : algèbre linéaire avancée (Z2.4) — systèmes linéaires, valeurs et vecteurs propres,
 * décompositions LU, QR, Cholesky et SVD.
 * S'appuie sur LAPACK (Accelerate sur macOS, OpenBLAS ailleurs) quand H_AVEC_BLAS est défini,
 * avec une solution de repli complète en C11 pur (-DH_SANS_BLAS, --wasm, H_CARTE).
 * Toutes les allocations passent par la zone mémoire Humalis (h_bloc) : zéro fuite même sur erreur.
 */
export const C_ALGEBRE = String.raw`
/* ─── Algèbre linéaire avancée (Z2.4) ─────────────────────────────────── */

static double h_norme_inf_mat(HMatrice m) {
  double max_l = 0.0;
  for (size_t i = 0; i < m.lignes; i++) {
    double s = 0.0;
    const double *li = m.v + i * m.colonnes;
    for (size_t j = 0; j < m.colonnes; j++) s += fabs(li[j]);
    if (s > max_l) max_l = s;
  }
  return max_l;
}

/* Met à 0 le bruit du calcul dans une solution : un coefficient tout petit à l'échelle du système et qui ne pèse rien
   (1e-13) dans aucune équation. Même règle que dans le moteur JavaScript. */
static void h_effacer_negligeables(HMatrice x, const double *rhs, double *sol, size_t nrhs) {
  size_t n = x.lignes;
  double *echelle = h_bloc((n + 1) * sizeof(double));
  double max_a = 0.0;
  for (size_t i = 0; i < n * n; i++) if (fabs(x.v[i]) > max_a) max_a = fabs(x.v[i]);
  for (size_t c = 0; c < nrhs; c++) {
    bool fini = true;
    double max_b = 0.0;
    for (size_t r = 0; r < n; r++) {
      double s = fabs(rhs[r * nrhs + c]);
      if (s > max_b) max_b = s;
      for (size_t j = 0; j < n; j++) s += fabs(H_M(x, r, j) * sol[j * nrhs + c]);
      echelle[r] = s * 1e-13;
      if (!isfinite(echelle[r])) fini = false;
    }
    if (!fini) continue;
    double seuil = 1e-13 * (max_b / max_a);
    for (size_t i = 0; i < n; i++) {
      double v = sol[i * nrhs + c];
      if (!(fabs(v) <= seuil)) continue;
      size_t r = 0;
      while (r < n && fabs(H_M(x, r, i) * v) <= echelle[r]) r++;
      if (r == n) sol[i * nrhs + c] = 0.0;
    }
  }
}

static void h_arrondi_unitaire(HMatrice m) {
  size_t total = m.lignes * m.colonnes;
  if (total <= 256) {
    for (size_t i = 0; i < total; i++) {
      double v = m.v[i];
      m.v[i] = fabs(v) <= 1e-12 ? 0.0 : h_douze_chiffres(v);
    }
  } else {
    for (size_t i = 0; i < total; i++) {
      double v = m.v[i];
      m.v[i] = fabs(v) <= 1e-12 ? 0.0 : h_douze_chiffres_rapide(v);
    }
  }
}

static bool h_resoudre_lu_repli(HMatrice x, const double *rhs, size_t nrhs, double *sol_out) {
  size_t n = x.lignes;
  double *lu = h_bloc(n * n * sizeof(double));
  memcpy(lu, x.v, n * n * sizeof(double));
  memcpy(sol_out, rhs, n * nrhs * sizeof(double));
  double max_p = 0.0, min_p = INFINITY;
  for (size_t k = 0; k < n; k++) {
    size_t piv = k;
    double val_max = fabs(lu[k * n + k]);
    for (size_t i = k + 1; i < n; i++) {
      double av = fabs(lu[i * n + k]);
      if (av > val_max) { val_max = av; piv = i; }
    }
    if (val_max == 0.0) return false;
    if (piv != k) {
      for (size_t j = k; j < n; j++) {
        double t = lu[k * n + j]; lu[k * n + j] = lu[piv * n + j]; lu[piv * n + j] = t;
      }
      for (size_t c = 0; c < nrhs; c++) {
        double t = sol_out[k * nrhs + c]; sol_out[k * nrhs + c] = sol_out[piv * nrhs + c]; sol_out[piv * nrhs + c] = t;
      }
    }
    double p = lu[k * n + k];
    double ap = fabs(p);
    if (ap > max_p) max_p = ap;
    if (ap < min_p) min_p = ap;
    for (size_t i = k + 1; i < n; i++) {
      double f = lu[i * n + k] / p;
      if (f == 0.0) continue;
      for (size_t j = k + 1; j < n; j++) lu[i * n + j] -= f * lu[k * n + j];
      for (size_t c = 0; c < nrhs; c++) sol_out[i * nrhs + c] -= f * sol_out[k * nrhs + c];
    }
  }
  if (!(max_p > 0.0) || (min_p / max_p < 1e-15 && h_determinant_calcul(x) == 0.0)) return false;
  for (size_t ii = n; ii-- > 0;) {
    double diag = lu[ii * n + ii];
    for (size_t c = 0; c < nrhs; c++) {
      double s = sol_out[ii * nrhs + c];
      for (size_t j = ii + 1; j < n; j++) s -= lu[ii * n + j] * sol_out[j * nrhs + c];
      sol_out[ii * nrhs + c] = s / diag;
    }
  }
  return true;
}

HValeur h_resoudre_systeme(HValeur a, HValeur b) {
  HMatrice x = h_matrice_carree("resoudre systeme", a);
  size_t n = x.lignes;
  bool est_mat_b = b.genre == H_LISTE && h_l(b)->nombre > 0 && h_l(b)->elements[0].genre == H_LISTE;
  size_t nrhs = 1;
  double *rhs = NULL;
  if (est_mat_b) {
    HMatrice mb = h_matrice_lue("resoudre systeme", b);
    if (mb.lignes != n) {
      h_erreur("« resoudre systeme » : la matrice a %zu ligne%s, le second membre en a %zu ; il en faut autant.", n, h_s(n), mb.lignes);
    }
    nrhs = mb.colonnes;
    rhs = mb.v;
  } else {
    HListe *vb = h_liste_lue(b, "resoudre systeme");
    if (vb->nombre != n) {
      h_erreur("« resoudre systeme » : la matrice a %zu ligne%s, le second membre en a %zu ; il en faut autant.", n, h_s(n), vb->nombre);
    }
    rhs = h_bloc((n + 1) * sizeof(double));
    for (size_t i = 0; i < n; i++) rhs[i] = h_nombre_lu("resoudre systeme", vb->elements[i]);
  }
  double *sol = h_bloc((n * nrhs + 1) * sizeof(double));
  bool resolu = false, exact = false;
  if (n == 2 && h_tous_entiers(x.v, 4) && h_tous_entiers(rhs, 2 * nrhs)) {
    double det = h_mineur_entier(x.v[0], x.v[1], x.v[2], x.v[3]);
    if (det == 0.0) h_erreur("« resoudre systeme » : ce système n'a pas de solution unique (la matrice n'est pas inversible).");
    if (isfinite(det)) {
      resolu = true;
      for (size_t j = 0; j < nrhs; j++) {
        sol[j] = h_mineur_entier(rhs[j], x.v[1], rhs[nrhs + j], x.v[3]) / det;
        sol[nrhs + j] = h_mineur_entier(x.v[0], rhs[j], x.v[2], rhs[nrhs + j]) / det;
        if (!isfinite(sol[j]) || !isfinite(sol[nrhs + j])) { resolu = false; break; }
      }
      exact = resolu;
    }
  }
#ifdef H_AVEC_BLAS
  if (!resolu && n <= 2147483647u && nrhs <= 2147483647u) {
    HBlasInt ni = (HBlasInt)n, nr = (HBlasInt)nrhs, info = 0, info_con = 0;
    double *ac = h_bloc(n * n * sizeof(double));
    double *bc = h_bloc(n * nrhs * sizeof(double));
    HBlasInt *ipiv = h_bloc(n * sizeof(HBlasInt));
    double anorm = 0.0;
    for (size_t j = 0; j < n; j++) {
      double scol = 0.0;
      for (size_t i = 0; i < n; i++) {
        double v = H_M(x, i, j);
        ac[j * n + i] = v;
        scol += fabs(v);
      }
      if (scol > anorm) anorm = scol;
    }
    for (size_t c = 0; c < nrhs; c++) {
      for (size_t i = 0; i < n; i++) bc[c * n + i] = rhs[i * nrhs + c];
    }
    dgetrf_(&ni, &ni, ac, &ni, ipiv, &info);
    if (info == 0 && anorm > 0.0) {
      double rcond = 0.0;
      double *work = h_bloc((4 * n + 1) * sizeof(double));
      HBlasInt *iwork = h_bloc((n + 1) * sizeof(HBlasInt));
      char norm_c = '1';
      dgecon_(&norm_c, &ni, ac, &ni, &anorm, &rcond, work, iwork, &info_con);
      if (info_con == 0 && isfinite(rcond) && rcond >= 1e-15) {
        char trans = 'N';
        dgetrs_(&trans, &ni, &nr, ac, &ni, ipiv, bc, &ni, &info);
        if (info == 0) {
          for (size_t i = 0; i < n; i++) {
            for (size_t c = 0; c < nrhs; c++) sol[i * nrhs + c] = bc[c * n + i];
          }
          resolu = true;
        }
      }
    }
  }
#endif
  if (!resolu) {
    if (!h_resoudre_lu_repli(x, rhs, nrhs, sol)) {
      h_erreur("« resoudre systeme » : ce système n'a pas de solution unique (la matrice n'est pas inversible).");
    }
  }
  if (!exact) h_effacer_negligeables(x, rhs, sol, nrhs);
  if (!est_mat_b) {
    HValeur r = h_liste_vide(n);
    for (size_t i = 0; i < n; i++) {
      double v = sol[i];
      double fin = n <= 256 ? h_douze_chiffres(v) : h_douze_chiffres_rapide(v);
      h_liste_pousser(h_l(r), h_nombre_matrice(fin));
    }
    return r;
  }
  HMatrice out = h_matrice_allouee(n, nrhs);
  bool grand = n * nrhs > 256;
  for (size_t c = 0; c < nrhs; c++) {
    for (size_t i = 0; i < n; i++) {
      double v = sol[i * nrhs + c];
      H_M(out, i, c) = grand ? h_douze_chiffres_rapide(v) : h_douze_chiffres(v);
    }
  }
  return h_depuis_matrice(out);
}

HValeur h_decomposition_lu(HValeur a) {
  HMatrice x = h_matrice_lue("decomposition lu de", a);
  size_t m = x.lignes, n = x.colonnes, k = m < n ? m : n;
  size_t *perm = h_bloc(m * sizeof(size_t));
  for (size_t i = 0; i < m; i++) perm[i] = i;
  HMatrice l_mat = h_matrice_vide(m, k);
  HMatrice u_mat = h_matrice_vide(k, n);
  bool fait_blas = false;
#ifdef H_AVEC_BLAS
  if (m <= 2147483647u && n <= 2147483647u) {
    HBlasInt mi = (HBlasInt)m, ni = (HBlasInt)n, info = 0;
    double *ac = h_bloc(m * n * sizeof(double));
    HBlasInt *ipiv = h_bloc((k + 1) * sizeof(HBlasInt));
    for (size_t j = 0; j < n; j++) {
      for (size_t i = 0; i < m; i++) ac[j * m + i] = H_M(x, i, j);
    }
    dgetrf_(&mi, &ni, ac, &mi, ipiv, &info);
    if (info >= 0) {
      for (size_t j = 0; j < k; j++) {
        size_t p = (size_t)(ipiv[j] - 1);
        if (p != j && p < m) { size_t t = perm[j]; perm[j] = perm[p]; perm[p] = t; }
      }
      for (size_t i = 0; i < m; i++) {
        for (size_t j = 0; j < k; j++) {
          H_M(l_mat, i, j) = i == j ? 1.0 : (i > j ? ac[j * m + i] : 0.0);
        }
      }
      for (size_t i = 0; i < k; i++) {
        for (size_t j = i; j < n; j++) H_M(u_mat, i, j) = ac[j * m + i];
      }
      fait_blas = true;
    }
  }
#endif
  if (!fait_blas) {
    double *w = h_bloc(m * n * sizeof(double));
    memcpy(w, x.v, m * n * sizeof(double));
    for (size_t j = 0; j < k; j++) {
      size_t piv = j;
      double val_max = fabs(w[j * n + j]);
      for (size_t i = j + 1; i < m; i++) {
        double av = fabs(w[i * n + j]);
        if (av > val_max) { val_max = av; piv = i; }
      }
      if (piv != j) {
        for (size_t c = 0; c < n; c++) {
          double t = w[j * n + c]; w[j * n + c] = w[piv * n + c]; w[piv * n + c] = t;
        }
        size_t tp = perm[j]; perm[j] = perm[piv]; perm[piv] = tp;
      }
      double diag = w[j * n + j];
      if (diag != 0.0) {
        for (size_t i = j + 1; i < m; i++) {
          double f = w[i * n + j] / diag;
          w[i * n + j] = f;
          for (size_t c = j + 1; c < n; c++) w[i * n + c] -= f * w[j * n + c];
        }
      }
    }
    for (size_t i = 0; i < m; i++) {
      for (size_t j = 0; j < k; j++) H_M(l_mat, i, j) = i == j ? 1.0 : (i > j ? w[i * n + j] : 0.0);
    }
    for (size_t i = 0; i < k; i++) {
      for (size_t j = i; j < n; j++) H_M(u_mat, i, j) = w[i * n + j];
    }
  }
  HMatrice p_mat = h_matrice_vide(m, m);
  for (size_t i = 0; i < m; i++) H_M(p_mat, perm[i], i) = 1.0;
  h_arrondi_matrice(l_mat);
  h_arrondi_matrice(u_mat);
  HChamp champs[3] = {
    { "l", h_depuis_matrice(l_mat) },
    { "u", h_depuis_matrice(u_mat) },
    { "p", h_depuis_matrice(p_mat) }
  };
  return h_fiche(3, champs);
}

HValeur h_decomposition_qr(HValeur a) {
  HMatrice x = h_matrice_lue("decomposition qr de", a);
  size_t m = x.lignes, n = x.colonnes, k = m < n ? m : n;
  HMatrice q_mat = h_matrice_vide(m, k);
  HMatrice r_mat = h_matrice_vide(k, n);
  bool fait_blas = false;
#ifdef H_AVEC_BLAS
  if (m <= 2147483647u && n <= 2147483647u) {
    HBlasInt mi = (HBlasInt)m, ni = (HBlasInt)n, ki = (HBlasInt)k, info = 0, lwork = -1;
    double *ac = h_bloc(m * n * sizeof(double));
    double *tau = h_bloc((k + 1) * sizeof(double));
    for (size_t j = 0; j < n; j++) {
      for (size_t i = 0; i < m; i++) ac[j * m + i] = H_M(x, i, j);
    }
    double wopt = 0.0;
    dgeqrf_(&mi, &ni, ac, &mi, tau, &wopt, &lwork, &info);
    if (info == 0) {
      lwork = (HBlasInt)wopt;
      if (lwork < 1) lwork = 1;
      double *work = h_bloc((size_t)lwork * sizeof(double));
      dgeqrf_(&mi, &ni, ac, &mi, tau, work, &lwork, &info);
    }
    if (info == 0) {
      for (size_t i = 0; i < k; i++) {
        for (size_t j = i; j < n; j++) H_M(r_mat, i, j) = ac[j * m + i];
      }
      lwork = -1;
      wopt = 0.0;
      dorgqr_(&mi, &ki, &ki, ac, &mi, tau, &wopt, &lwork, &info);
      if (info == 0) {
        lwork = (HBlasInt)wopt;
        if (lwork < 1) lwork = 1;
        double *work = h_bloc((size_t)lwork * sizeof(double));
        dorgqr_(&mi, &ki, &ki, ac, &mi, tau, work, &lwork, &info);
      }
      if (info == 0) {
        for (size_t i = 0; i < m; i++) {
          for (size_t j = 0; j < k; j++) H_M(q_mat, i, j) = ac[j * m + i];
        }
        fait_blas = true;
      }
    }
  }
#endif
  if (!fait_blas) {
    double *r = h_bloc(m * n * sizeof(double));
    memcpy(r, x.v, m * n * sizeof(double));
    double *taus = h_bloc((k + 1) * sizeof(double));
    for (size_t j = 0; j < k; j++) {
      double norm2 = 0.0;
      for (size_t i = j; i < m; i++) norm2 += r[i * n + j] * r[i * n + j];
      double norm = sqrt(norm2);
      if (norm == 0.0) { taus[j] = 0.0; continue; }
      double rjj = r[j * n + j];
      double alpha = rjj >= 0.0 ? -norm : norm;
      double v0 = rjj - alpha;
      double tau = -v0 / alpha;
      taus[j] = tau;
      r[j * n + j] = alpha;
      for (size_t i = j + 1; i < m; i++) r[i * n + j] /= v0;
      for (size_t c = j + 1; c < n; c++) {
        double dot = r[j * n + c];
        for (size_t i = j + 1; i < m; i++) dot += r[i * n + j] * r[i * n + c];
        dot *= tau;
        r[j * n + c] -= dot;
        for (size_t i = j + 1; i < m; i++) r[i * n + c] -= dot * r[i * n + j];
      }
    }
    for (size_t i = 0; i < k; i++) H_M(q_mat, i, i) = 1.0;
    for (size_t jj = k; jj-- > 0;) {
      double tau = taus[jj];
      if (tau == 0.0) continue;
      for (size_t c = jj; c < k; c++) {
        double dot = H_M(q_mat, jj, c);
        for (size_t i = jj + 1; i < m; i++) dot += r[i * n + jj] * H_M(q_mat, i, c);
        dot *= tau;
        H_M(q_mat, jj, c) -= dot;
        for (size_t i = jj + 1; i < m; i++) H_M(q_mat, i, c) -= dot * r[i * n + jj];
      }
    }
    for (size_t i = 0; i < k; i++) {
      for (size_t j = i; j < n; j++) H_M(r_mat, i, j) = r[i * n + j];
    }
  }
  for (size_t j = 0; j < k; j++) {
    if (H_M(r_mat, j, j) < 0.0) {
      for (size_t i = 0; i < m; i++) H_M(q_mat, i, j) = -H_M(q_mat, i, j);
      for (size_t c = j; c < n; c++) H_M(r_mat, j, c) = -H_M(r_mat, j, c);
    }
  }
  h_arrondi_matrice(r_mat);
  for (size_t i = 0; i < k; i++) for (size_t j = 0; j < i; j++) H_M(r_mat, i, j) = 0.0;
  h_arrondi_unitaire(q_mat);
  HChamp champs[2] = { { "q", h_depuis_matrice(q_mat) }, { "r", h_depuis_matrice(r_mat) } };
  return h_fiche(2, champs);
}

HValeur h_decomposition_cholesky(HValeur a) {
  HMatrice x = h_matrice_carree("decomposition cholesky de", a);
  size_t n = x.lignes;
  for (size_t i = 0; i < n; i++) {
    for (size_t j = i + 1; j < n; j++) {
      double xij = H_M(x, i, j), xji = H_M(x, j, i);
      double ref = 1.0;
      if (fabs(xij) > ref) ref = fabs(xij);
      if (fabs(xji) > ref) ref = fabs(xji);
      if (fabs(xij - xji) > 1e-10 * ref) {
        h_erreur("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.");
      }
    }
  }
  HMatrice l_mat = h_matrice_vide(n, n);
  bool fait_blas = false;
#ifdef H_AVEC_BLAS
  if (n <= 2147483647u) {
    HBlasInt ni = (HBlasInt)n, info = 0;
    double *ac = h_bloc(n * n * sizeof(double));
    for (size_t j = 0; j < n; j++) {
      for (size_t i = 0; i < n; i++) ac[j * n + i] = H_M(x, i, j);
    }
    char uplo = 'L';
    dpotrf_(&uplo, &ni, ac, &ni, &info);
    if (info != 0) {
      h_erreur("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.");
    }
    for (size_t i = 0; i < n; i++) {
      double d = ac[i * n + i];
      if (!(d > 0.0) || d * d <= 1e-15 * H_M(x, i, i)) {
        h_erreur("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.");
      }
      for (size_t j = 0; j <= i; j++) H_M(l_mat, i, j) = ac[j * n + i];
    }
    fait_blas = true;
  }
#endif
  if (!fait_blas) {
    for (size_t i = 0; i < n; i++) {
      for (size_t j = 0; j < i; j++) {
        double s = H_M(x, i, j);
        for (size_t k = 0; k < j; k++) s -= H_M(l_mat, i, k) * H_M(l_mat, j, k);
        H_M(l_mat, i, j) = s / H_M(l_mat, j, j);
      }
      double d = H_M(x, i, i);
      for (size_t k = 0; k < i; k++) d -= H_M(l_mat, i, k) * H_M(l_mat, i, k);
      if (!(d > 0.0) || d <= 1e-15 * H_M(x, i, i)) {
        h_erreur("« decomposition cholesky de » : cette matrice n'est pas symétrique définie positive.");
      }
      H_M(l_mat, i, i) = sqrt(d);
    }
  }
  h_arrondi_matrice(l_mat);
  for (size_t i = 0; i < n; i++) for (size_t j = i + 1; j < n; j++) H_M(l_mat, i, j) = 0.0;
  return h_depuis_matrice(l_mat);
}

#ifndef H_AVEC_BLAS
static void h_cdiv(double xr, double xi, double yr, double yi, double *cr, double *ci) {
  if (fabs(yr) > fabs(yi)) {
    double r = yi / yr, d = yr + r * yi;
    *cr = (xr + r * xi) / d;
    *ci = (xi - r * xr) / d;
  } else {
    double r = yr / yi, d = yi + r * yr;
    *cr = (r * xr + xi) / d;
    *ci = (r * xi - xr) / d;
  }
}

static void h_eigen_sym_repli(HMatrice x, double *d, double *e_out, double *v) {
  size_t n = x.lignes;
  memcpy(v, x.v, n * n * sizeof(double));
  double *e = h_bloc((n + 1) * sizeof(double));
  memset(e, 0, n * sizeof(double));
  memset(e_out, 0, n * sizeof(double));
  for (size_t j = 0; j < n; j++) d[j] = v[(n - 1) * n + j];
  for (size_t i = n - 1; i > 0; i--) {
    double scale = 0.0, h = 0.0;
    for (size_t k = 0; k < i; k++) scale += fabs(d[k]);
    if (scale == 0.0) {
      e[i] = d[i - 1];
      for (size_t j = 0; j < i; j++) {
        d[j] = v[(i - 1) * n + j];
        v[i * n + j] = 0.0;
        v[j * n + i] = 0.0;
      }
    } else {
      for (size_t k = 0; k < i; k++) { d[k] /= scale; h += d[k] * d[k]; }
      double f = d[i - 1], g = sqrt(h);
      if (f > 0.0) g = -g;
      e[i] = scale * g;
      h -= f * g;
      d[i - 1] = f - g;
      for (size_t j = 0; j < i; j++) e[j] = 0.0;
      for (size_t j = 0; j < i; j++) {
        f = d[j];
        v[j * n + i] = f;
        g = e[j] + v[j * n + j] * f;
        for (size_t k = j + 1; k < i; k++) {
          g += v[k * n + j] * d[k];
          e[k] += v[k * n + j] * f;
        }
        e[j] = g;
      }
      f = 0.0;
      for (size_t j = 0; j < i; j++) { e[j] /= h; f += e[j] * d[j]; }
      double hh = f / (h + h);
      for (size_t j = 0; j < i; j++) e[j] -= hh * d[j];
      for (size_t j = 0; j < i; j++) {
        f = d[j]; g = e[j];
        for (size_t k = j; k < i; k++) v[k * n + j] -= f * e[k] + g * d[k];
        d[j] = v[(i - 1) * n + j];
        v[i * n + j] = 0.0;
      }
    }
    d[i] = h;
  }
  for (size_t i = 0; i + 1 < n; i++) {
    v[(n - 1) * n + i] = v[i * n + i];
    v[i * n + i] = 1.0;
    double h = d[i + 1];
    if (h != 0.0) {
      for (size_t k = 0; k <= i; k++) d[k] = v[k * n + (i + 1)] / h;
      for (size_t j = 0; j <= i; j++) {
        double g = 0.0;
        for (size_t k = 0; k <= i; k++) g += v[k * n + (i + 1)] * v[k * n + j];
        for (size_t k = 0; k <= i; k++) v[k * n + j] -= g * d[k];
      }
    }
    for (size_t k = 0; k <= i; k++) v[k * n + (i + 1)] = 0.0;
  }
  for (size_t j = 0; j < n; j++) { d[j] = v[(n - 1) * n + j]; v[(n - 1) * n + j] = 0.0; }
  v[(n - 1) * n + (n - 1)] = 1.0;
  e[0] = 0.0;
  for (size_t i = 1; i < n; i++) e[i - 1] = e[i];
  e[n - 1] = 0.0;
  double f = 0.0, tst1 = 0.0;
  const double eps = 2.220446049250313e-16;
  for (size_t l = 0; l < n; l++) {
    double t = fabs(d[l]) + fabs(e[l]);
    if (t > tst1) tst1 = t;
    size_t m = l;
    while (m < n) {
      if (fabs(e[m]) <= eps * tst1) break;
      m++;
    }
    if (m > l) {
      int iter = 0;
      do {
        iter++;
        double g = d[l];
        double p = (d[l + 1] - g) / (2.0 * e[l]);
        double r = hypot(p, 1.0);
        if (p < 0.0) r = -r;
        d[l] = e[l] / (p + r);
        d[l + 1] = e[l] * (p + r);
        double dl1 = d[l + 1];
        double h = g - d[l];
        for (size_t i = l + 2; i < n; i++) d[i] -= h;
        f += h;
        p = d[m];
        double c = 1.0, c2 = 1.0, c3 = 1.0;
        double el1 = e[l + 1];
        double s = 0.0, s2 = 0.0;
        for (size_t ii = m; ii-- > l;) {
          c3 = c2; c2 = c; s2 = s;
          g = c * e[ii];
          h = c * p;
          r = hypot(p, e[ii]);
          e[ii + 1] = s * r;
          s = e[ii] / r;
          c = p / r;
          p = c * d[ii] - s * g;
          d[ii + 1] = h + s * (c * g + s * d[ii]);
          for (size_t k = 0; k < n; k++) {
            h = v[k * n + (ii + 1)];
            v[k * n + (ii + 1)] = s * v[k * n + ii] + c * h;
            v[k * n + ii] = c * v[k * n + ii] - s * h;
          }
        }
        p = -s * s2 * c3 * el1 * e[l] / dl1;
        e[l] = s * p;
        d[l] = c * p;
      } while (fabs(e[l]) > eps * tst1 && iter < 200);
    }
    d[l] += f;
    e[l] = 0.0;
  }
}

static void h_eigen_gen_repli(HMatrice x, double *d, double *e, double *V) {
  size_t n = x.lignes;
  double *H = h_bloc(n * n * sizeof(double));
  memcpy(H, x.v, n * n * sizeof(double));
  memset(V, 0, n * n * sizeof(double));
  for (size_t i = 0; i < n; i++) V[i * n + i] = 1.0;
  double *ort = h_bloc((n + 1) * sizeof(double));
  memset(ort, 0, n * sizeof(double));
  ptrdiff_t low = 0, high = (ptrdiff_t)n - 1;
  for (ptrdiff_t m = low + 1; m <= high - 1; m++) {
    double scale = 0.0;
    for (ptrdiff_t i = m; i <= high; i++) scale += fabs(H[(size_t)i * n + (size_t)(m - 1)]);
    if (scale != 0.0) {
      double h = 0.0;
      for (ptrdiff_t i = high; i >= m; i--) {
        ort[i] = H[(size_t)i * n + (size_t)(m - 1)] / scale;
        h += ort[i] * ort[i];
      }
      double g = sqrt(h);
      if (ort[m] > 0.0) g = -g;
      h -= ort[m] * g;
      ort[m] -= g;
      for (ptrdiff_t j = m; j < (ptrdiff_t)n; j++) {
        double f = 0.0;
        for (ptrdiff_t i = high; i >= m; i--) f += ort[i] * H[(size_t)i * n + (size_t)j];
        f /= h;
        for (ptrdiff_t i = m; i <= high; i++) H[(size_t)i * n + (size_t)j] -= f * ort[i];
      }
      for (ptrdiff_t i = 0; i <= high; i++) {
        double f = 0.0;
        for (ptrdiff_t j = high; j >= m; j--) f += ort[j] * H[(size_t)i * n + (size_t)j];
        f /= h;
        for (ptrdiff_t j = m; j <= high; j++) H[(size_t)i * n + (size_t)j] -= f * ort[j];
      }
      ort[m] *= scale;
      H[(size_t)m * n + (size_t)(m - 1)] = scale * g;
    }
  }
  for (ptrdiff_t m = high - 1; m >= low + 1; m--) {
    if (H[(size_t)m * n + (size_t)(m - 1)] != 0.0) {
      for (ptrdiff_t i = m + 1; i <= high; i++) ort[i] = H[(size_t)i * n + (size_t)(m - 1)];
      for (ptrdiff_t j = m; j <= high; j++) {
        double g = 0.0;
        for (ptrdiff_t i = m; i <= high; i++) g += ort[i] * V[(size_t)i * n + (size_t)j];
        g = (g / ort[m]) / H[(size_t)m * n + (size_t)(m - 1)];
        for (ptrdiff_t i = m; i <= high; i++) V[(size_t)i * n + (size_t)j] += g * ort[i];
      }
    }
  }
  const double eps = 2.220446049250313e-16;
  double norm = 0.0;
  for (size_t i = 0; i < n; i++) {
    size_t j0 = i > 0 ? i - 1 : 0;
    for (size_t j = j0; j < n; j++) norm += fabs(H[i * n + j]);
  }
  ptrdiff_t nn = (ptrdiff_t)n - 1;
  double exshift = 0.0, p = 0.0, q = 0.0, r = 0.0, s = 0.0, z = 0.0;
  int iter = 0;
  while (nn >= 0) {
    ptrdiff_t l = nn;
    while (l > 0) {
      s = fabs(H[(size_t)(l - 1) * n + (size_t)(l - 1)]) + fabs(H[(size_t)l * n + (size_t)l]);
      if (s == 0.0) s = norm;
      if (fabs(H[(size_t)l * n + (size_t)(l - 1)]) < eps * s) { H[(size_t)l * n + (size_t)(l - 1)] = 0.0; break; }
      l--;
    }
    if (l == nn) {
      H[(size_t)nn * n + (size_t)nn] += exshift;
      d[nn] = H[(size_t)nn * n + (size_t)nn];
      e[nn] = 0.0;
      nn--;
      iter = 0;
    } else if (l == nn - 1) {
      double w = H[(size_t)nn * n + (size_t)(nn - 1)] * H[(size_t)(nn - 1) * n + (size_t)nn];
      p = (H[(size_t)(nn - 1) * n + (size_t)(nn - 1)] - H[(size_t)nn * n + (size_t)nn]) / 2.0;
      q = p * p + w;
      z = sqrt(fabs(q));
      H[(size_t)nn * n + (size_t)nn] += exshift;
      H[(size_t)(nn - 1) * n + (size_t)(nn - 1)] += exshift;
      double xv = H[(size_t)nn * n + (size_t)nn];
      if (q >= 0.0) {
        z = p >= 0.0 ? p + z : p - z;
        d[nn - 1] = xv + z;
        d[nn] = z != 0.0 ? xv - w / z : d[nn - 1];
        e[nn - 1] = 0.0;
        e[nn] = 0.0;
        double x2 = H[(size_t)nn * n + (size_t)(nn - 1)];
        s = fabs(x2) + fabs(z);
        p = x2 / s; q = z / s;
        r = hypot(p, q);
        p /= r; q /= r;
        for (size_t j = (size_t)(nn - 1); j < n; j++) {
          z = H[(size_t)(nn - 1) * n + j];
          H[(size_t)(nn - 1) * n + j] = q * z + p * H[(size_t)nn * n + j];
          H[(size_t)nn * n + j] = q * H[(size_t)nn * n + j] - p * z;
        }
        for (ptrdiff_t i = 0; i <= nn; i++) {
          z = H[(size_t)i * n + (size_t)(nn - 1)];
          H[(size_t)i * n + (size_t)(nn - 1)] = q * z + p * H[(size_t)i * n + (size_t)nn];
          H[(size_t)i * n + (size_t)nn] = q * H[(size_t)i * n + (size_t)nn] - p * z;
        }
        for (size_t i = 0; i < n; i++) {
          z = V[i * n + (size_t)(nn - 1)];
          V[i * n + (size_t)(nn - 1)] = q * z + p * V[i * n + (size_t)nn];
          V[i * n + (size_t)nn] = q * V[i * n + (size_t)nn] - p * z;
        }
      } else {
        d[nn - 1] = xv + p;
        d[nn] = xv + p;
        e[nn - 1] = z;
        e[nn] = -z;
      }
      nn -= 2;
      iter = 0;
    } else {
      double xv = H[(size_t)nn * n + (size_t)nn], yv = 0.0, w = 0.0;
      if (l < nn) {
        yv = H[(size_t)(nn - 1) * n + (size_t)(nn - 1)];
        w = H[(size_t)nn * n + (size_t)(nn - 1)] * H[(size_t)(nn - 1) * n + (size_t)nn];
      }
      if (iter == 10) {
        exshift += xv;
        for (ptrdiff_t i = 0; i <= nn; i++) H[(size_t)i * n + (size_t)i] -= xv;
        s = fabs(H[(size_t)nn * n + (size_t)(nn - 1)]) + fabs(H[(size_t)(nn - 1) * n + (size_t)(nn - 2)]);
        xv = yv = 0.75 * s;
        w = -0.4375 * s * s;
      }
      if (iter == 30) {
        s = (yv - xv) / 2.0;
        s = s * s + w;
        if (s > 0.0) {
          s = sqrt(s);
          if (yv < xv) s = -s;
          s = xv - w / ((yv - xv) / 2.0 + s);
          for (ptrdiff_t i = 0; i <= nn; i++) H[(size_t)i * n + (size_t)i] -= s;
          exshift += s;
          xv = yv = w = 0.964;
        }
      }
      iter++;
      if (iter > 300) break;
      ptrdiff_t m = nn - 2;
      while (m >= l) {
        z = H[(size_t)m * n + (size_t)m];
        r = xv - z; s = yv - z;
        p = (r * s - w) / H[(size_t)(m + 1) * n + (size_t)m] + H[(size_t)m * n + (size_t)(m + 1)];
        q = H[(size_t)(m + 1) * n + (size_t)(m + 1)] - z - r - s;
        r = H[(size_t)(m + 2) * n + (size_t)(m + 1)];
        s = fabs(p) + fabs(q) + fabs(r);
        p /= s; q /= s; r /= s;
        if (m == l) break;
        if (fabs(H[(size_t)m * n + (size_t)(m - 1)]) * (fabs(q) + fabs(r)) <
            eps * (fabs(p) * (fabs(H[(size_t)(m - 1) * n + (size_t)(m - 1)]) + fabs(z) + fabs(H[(size_t)(m + 1) * n + (size_t)(m + 1)])))) {
          break;
        }
        m--;
      }
      for (ptrdiff_t i = m + 2; i <= nn; i++) {
        H[(size_t)i * n + (size_t)(i - 2)] = 0.0;
        if (i > m + 2) H[(size_t)i * n + (size_t)(i - 3)] = 0.0;
      }
      for (ptrdiff_t k = m; k <= nn - 1; k++) {
        bool notlast = k != nn - 1;
        if (k != m) {
          p = H[(size_t)k * n + (size_t)(k - 1)];
          q = H[(size_t)(k + 1) * n + (size_t)(k - 1)];
          r = notlast ? H[(size_t)(k + 2) * n + (size_t)(k - 1)] : 0.0;
          xv = fabs(p) + fabs(q) + fabs(r);
          if (xv == 0.0) continue;
          p /= xv; q /= xv; r /= xv;
        }
        s = sqrt(p * p + q * q + r * r);
        if (p < 0.0) s = -s;
        if (s != 0.0) {
          if (k != m) H[(size_t)k * n + (size_t)(k - 1)] = -s * xv;
          else if (l != m) H[(size_t)k * n + (size_t)(k - 1)] = -H[(size_t)k * n + (size_t)(k - 1)];
          p += s;
          xv = p / s; yv = q / s; z = r / s;
          q /= p; r /= p;
          for (size_t j = (size_t)k; j < n; j++) {
            p = H[(size_t)k * n + j] + q * H[(size_t)(k + 1) * n + j];
            if (notlast) { p += r * H[(size_t)(k + 2) * n + j]; H[(size_t)(k + 2) * n + j] -= p * z; }
            H[(size_t)k * n + j] -= p * xv;
            H[(size_t)(k + 1) * n + j] -= p * yv;
          }
          ptrdiff_t imax = nn < k + 3 ? nn : k + 3;
          for (ptrdiff_t i = 0; i <= imax; i++) {
            p = xv * H[(size_t)i * n + (size_t)k] + yv * H[(size_t)i * n + (size_t)(k + 1)];
            if (notlast) { p += z * H[(size_t)i * n + (size_t)(k + 2)]; H[(size_t)i * n + (size_t)(k + 2)] -= p * r; }
            H[(size_t)i * n + (size_t)k] -= p;
            H[(size_t)i * n + (size_t)(k + 1)] -= p * q;
          }
          for (size_t i = 0; i < n; i++) {
            p = xv * V[i * n + (size_t)k] + yv * V[i * n + (size_t)(k + 1)];
            if (notlast) { p += z * V[i * n + (size_t)(k + 2)]; V[i * n + (size_t)(k + 2)] -= p * r; }
            V[i * n + (size_t)k] -= p;
            V[i * n + (size_t)(k + 1)] -= p * q;
          }
        }
      }
    }
  }
  if (norm != 0.0) {
    for (ptrdiff_t k = (ptrdiff_t)n - 1; k >= 0; k--) {
      p = d[k]; q = e[k];
      if (q == 0.0) {
        ptrdiff_t l = k;
        H[(size_t)k * n + (size_t)k] = 1.0;
        for (ptrdiff_t i = k - 1; i >= 0; i--) {
          double w = H[(size_t)i * n + (size_t)i] - p;
          r = 0.0;
          for (ptrdiff_t j = l; j <= k; j++) r += H[(size_t)i * n + (size_t)j] * H[(size_t)j * n + (size_t)k];
          if (e[i] < 0.0) { z = w; s = r; }
          else {
            l = i;
            if (e[i] == 0.0) {
              H[(size_t)i * n + (size_t)k] = w != 0.0 ? -r / w : -r / (eps * norm);
            } else {
              double x1 = H[(size_t)i * n + (size_t)(i + 1)];
              double y1 = H[(size_t)(i + 1) * n + (size_t)i];
              double q1 = (d[i] - p) * (d[i] - p) + e[i] * e[i];
              double t1 = (x1 * s - z * r) / q1;
              H[(size_t)i * n + (size_t)k] = t1;
              H[(size_t)(i + 1) * n + (size_t)k] = fabs(x1) > fabs(z) ? (-r - w * t1) / x1 : (-s - y1 * t1) / z;
            }
            double tmax = fabs(H[(size_t)i * n + (size_t)k]);
            if ((eps * tmax) * tmax > 1.0) {
              for (ptrdiff_t j = i; j <= k; j++) H[(size_t)j * n + (size_t)k] /= tmax;
            }
          }
        }
      } else if (q < 0.0) {
        ptrdiff_t l = k - 1;
        if (fabs(H[(size_t)k * n + (size_t)(k - 1)]) > fabs(H[(size_t)(k - 1) * n + (size_t)k])) {
          H[(size_t)(k - 1) * n + (size_t)(k - 1)] = q / H[(size_t)k * n + (size_t)(k - 1)];
          H[(size_t)(k - 1) * n + (size_t)k] = -(H[(size_t)k * n + (size_t)k] - p) / H[(size_t)k * n + (size_t)(k - 1)];
        } else {
          h_cdiv(0.0, -H[(size_t)(k - 1) * n + (size_t)k], H[(size_t)(k - 1) * n + (size_t)(k - 1)] - p, q,
                 &H[(size_t)(k - 1) * n + (size_t)(k - 1)], &H[(size_t)(k - 1) * n + (size_t)k]);
        }
        H[(size_t)k * n + (size_t)(k - 1)] = 0.0;
        H[(size_t)k * n + (size_t)k] = 1.0;
        for (ptrdiff_t i = k - 2; i >= 0; i--) {
          double ra = 0.0, sa = 0.0;
          for (ptrdiff_t j = l; j <= k; j++) {
            ra += H[(size_t)i * n + (size_t)j] * H[(size_t)j * n + (size_t)(k - 1)];
            sa += H[(size_t)i * n + (size_t)j] * H[(size_t)j * n + (size_t)k];
          }
          double w = H[(size_t)i * n + (size_t)i] - p;
          if (e[i] < 0.0) { z = w; r = ra; s = sa; }
          else {
            l = i;
            if (e[i] == 0.0) {
              h_cdiv(-ra, -sa, w, q, &H[(size_t)i * n + (size_t)(k - 1)], &H[(size_t)i * n + (size_t)k]);
            } else {
              double x1 = H[(size_t)i * n + (size_t)(i + 1)];
              double y1 = H[(size_t)(i + 1) * n + (size_t)i];
              double vr = (d[i] - p) * (d[i] - p) + e[i] * e[i] - q * q;
              double vi = (d[i] - p) * 2.0 * q;
              if (vr == 0.0 && vi == 0.0) {
                vr = eps * norm * (fabs(w) + fabs(q) + fabs(x1) + fabs(y1) + fabs(z));
              }
              h_cdiv(x1 * r - z * ra + q * sa, x1 * s - z * sa - q * ra, vr, vi,
                     &H[(size_t)i * n + (size_t)(k - 1)], &H[(size_t)i * n + (size_t)k]);
              if (fabs(x1) > fabs(z) + fabs(q)) {
                H[(size_t)(i + 1) * n + (size_t)(k - 1)] = (-ra - w * H[(size_t)i * n + (size_t)(k - 1)] + q * H[(size_t)i * n + (size_t)k]) / x1;
                H[(size_t)(i + 1) * n + (size_t)k] = (-sa - w * H[(size_t)i * n + (size_t)k] - q * H[(size_t)i * n + (size_t)(k - 1)]) / x1;
              } else {
                h_cdiv(-r - y1 * H[(size_t)i * n + (size_t)(k - 1)], -s - y1 * H[(size_t)i * n + (size_t)k], z, q,
                       &H[(size_t)(i + 1) * n + (size_t)(k - 1)], &H[(size_t)(i + 1) * n + (size_t)k]);
              }
            }
            double t1 = fabs(H[(size_t)i * n + (size_t)(k - 1)]), t2 = fabs(H[(size_t)i * n + (size_t)k]);
            double tmax = t1 > t2 ? t1 : t2;
            if ((eps * tmax) * tmax > 1.0) {
              for (ptrdiff_t j = i; j <= k; j++) {
                H[(size_t)j * n + (size_t)(k - 1)] /= tmax;
                H[(size_t)j * n + (size_t)k] /= tmax;
              }
            }
          }
        }
      }
    }
    for (ptrdiff_t j = (ptrdiff_t)n - 1; j >= 0; j--) {
      for (size_t i = 0; i < n; i++) {
        double sum = 0.0;
        for (ptrdiff_t k = 0; k <= j; k++) sum += V[i * n + (size_t)k] * H[(size_t)k * n + (size_t)j];
        V[i * n + (size_t)j] = sum;
      }
    }
  }
}
#endif

typedef struct { double re, im; bool paire; double *u, *w; } HEigenBloc;

static HValeur h_calculer_eigen(const char *mot, HValeur a, bool avec_vecteurs) {
  HMatrice x = h_matrice_carree(mot, a);
  size_t n = x.lignes;
  double max_a = 0.0;
  for (size_t i = 0; i < n * n; i++) {
    double av = fabs(x.v[i]);
    if (av > max_a) max_a = av;
  }
  bool sym = true;
  for (size_t i = 0; i < n && sym; i++) {
    for (size_t j = i + 1; j < n; j++) {
      if (fabs(H_M(x, i, j) - H_M(x, j, i)) > 1e-14 * (max_a > 0.0 ? max_a : 1.0)) { sym = false; break; }
    }
  }
  double *wr = h_bloc((n + 1) * sizeof(double));
  double *wi = h_bloc((n + 1) * sizeof(double));
  double *v_plat = avec_vecteurs ? h_bloc((n * n + 1) * sizeof(double)) : NULL;
  memset(wi, 0, n * sizeof(double));
#ifdef H_AVEC_BLAS
  HBlasInt ni = (HBlasInt)n, info = 0, lwork = -1;
  double *ac = h_bloc((n * n + 1) * sizeof(double));
  for (size_t j = 0; j < n; j++) {
    for (size_t i = 0; i < n; i++) ac[j * n + i] = H_M(x, i, j);
  }
  double wopt = 0.0;
  if (sym) {
    char jobz = avec_vecteurs ? 'V' : 'N', uplo = 'L';
    dsyev_(&jobz, &uplo, &ni, ac, &ni, wr, &wopt, &lwork, &info);
    lwork = (HBlasInt)wopt; if (lwork < 1) lwork = 1;
    double *work = h_bloc((size_t)lwork * sizeof(double));
    dsyev_(&jobz, &uplo, &ni, ac, &ni, wr, work, &lwork, &info);
    if (avec_vecteurs) {
      for (size_t i = 0; i < n; i++) for (size_t k = 0; k < n; k++) v_plat[i * n + k] = ac[k * n + i];
    }
  } else {
    char jobvl = 'N', jobvr = avec_vecteurs ? 'V' : 'N';
    HBlasInt ldvl = 1, ldvr = avec_vecteurs ? ni : 1;
    double *vr = avec_vecteurs ? h_bloc((n * n + 1) * sizeof(double)) : NULL;
    double vl_dummy = 0.0;
    dgeev_(&jobvl, &jobvr, &ni, ac, &ni, wr, wi, &vl_dummy, &ldvl, vr ? vr : &vl_dummy, &ldvr, &wopt, &lwork, &info);
    lwork = (HBlasInt)wopt; if (lwork < 1) lwork = 1;
    double *work = h_bloc((size_t)lwork * sizeof(double));
    dgeev_(&jobvl, &jobvr, &ni, ac, &ni, wr, wi, &vl_dummy, &ldvl, vr ? vr : &vl_dummy, &ldvr, work, &lwork, &info);
    if (avec_vecteurs) {
      for (size_t i = 0; i < n; i++) for (size_t k = 0; k < n; k++) v_plat[i * n + k] = vr[k * n + i];
    }
  }
#else
  double *v_tmp = h_bloc((n * n + 1) * sizeof(double));
  if (sym) h_eigen_sym_repli(x, wr, wi, v_tmp);
  else h_eigen_gen_repli(x, wr, wi, v_tmp);
  if (avec_vecteurs) memcpy(v_plat, v_tmp, n * n * sizeof(double));
#endif
  double echelle = h_norme_inf_mat(x);
  for (size_t k = 0; k < n; k++) {
    double md = hypot(wr[k], wi[k]);
    if (md > echelle) echelle = md;
  }
  double seuil = echelle * 1e-12;
  HEigenBloc *blocs = h_bloc((n + 1) * sizeof(HEigenBloc));
  size_t nb = 0, k = 0;
  while (k < n) {
    double re = fabs(wr[k]) <= seuil ? 0.0 : h_douze_chiffres(wr[k]);
    double im = fabs(wi[k]) <= seuil ? 0.0 : h_douze_chiffres(wi[k]);
    if (im != 0.0 && k + 1 < n) {
      double im_pos = fabs(im);
      double re2 = fabs(wr[k + 1]) <= seuil ? 0.0 : h_douze_chiffres(wr[k + 1]);
      double re_moy = h_douze_chiffres((re + re2) / 2.0);
      double re_fin = fabs(re_moy) <= seuil ? 0.0 : re_moy;
      double *u = NULL, *w = NULL;
      if (avec_vecteurs) {
        double signe_im = wi[k] < 0.0 ? -1.0 : 1.0;
        u = h_bloc(n * sizeof(double));
        w = h_bloc(n * sizeof(double));
        double n2 = 0.0;
        for (size_t i = 0; i < n; i++) {
          u[i] = v_plat[i * n + k];
          w[i] = signe_im * v_plat[i * n + (k + 1)];
          n2 += u[i] * u[i] + w[i] * w[i];
        }
        double nr = sqrt(n2);
        if (nr > 0.0) for (size_t i = 0; i < n; i++) { u[i] /= nr; w[i] /= nr; }
        double max_mod = 0.0;
        for (size_t i = 0; i < n; i++) { double md = hypot(u[i], w[i]); if (md > max_mod) max_mod = md; }
        if (max_mod > 0.0) {
          size_t idx = 0;
          for (size_t i = 0; i < n; i++) {
            if (hypot(u[i], w[i]) >= max_mod * (1.0 - 1e-9)) { idx = i; break; }
          }
          double md = hypot(u[idx], w[idx]);
          double c = u[idx] / md, s = w[idx] / md;
          for (size_t i = 0; i < n; i++) {
            double ui = u[i], wi_ = w[i];
            u[i] = c * ui + s * wi_;
            w[i] = -s * ui + c * wi_;
          }
        }
      }
      blocs[nb++] = (HEigenBloc){ re_fin, im_pos, true, u, w };
      k += 2;
    } else {
      double *u = NULL;
      if (avec_vecteurs) {
        u = h_bloc(n * sizeof(double));
        double n2 = 0.0;
        for (size_t i = 0; i < n; i++) { u[i] = v_plat[i * n + k]; n2 += u[i] * u[i]; }
        double nr = sqrt(n2);
        if (nr > 0.0) for (size_t i = 0; i < n; i++) u[i] /= nr;
        double max_abs = 0.0;
        for (size_t i = 0; i < n; i++) if (fabs(u[i]) > max_abs) max_abs = fabs(u[i]);
        if (max_abs > 0.0) {
          size_t idx = 0;
          for (size_t i = 0; i < n; i++) {
            if (fabs(u[i]) >= max_abs * (1.0 - 1e-9)) { idx = i; break; }
          }
          if (u[idx] < 0.0) for (size_t i = 0; i < n; i++) u[i] = -u[i];
        }
      }
      blocs[nb++] = (HEigenBloc){ re, 0.0, false, u, NULL };
      k += 1;
    }
  }
  for (size_t i = 1; i < nb; i++) {
    HEigenBloc cle = blocs[i];
    size_t j = i;
    while (j > 0 && (blocs[j - 1].re < cle.re || (blocs[j - 1].re == cle.re && blocs[j - 1].im < cle.im))) {
      blocs[j] = blocs[j - 1];
      j--;
    }
    blocs[j] = cle;
  }
  HValeur vals = h_liste_vide(n);
  HMatrice vecs = avec_vecteurs ? h_matrice_vide(n, n) : (HMatrice){ 0, 0, NULL };
  size_t col = 0;
  for (size_t b = 0; b < nb; b++) {
    HEigenBloc bl = blocs[b];
    if (bl.paire) {
      HChamp c1[2] = { { "reelle", h_nombre_matrice(bl.re) }, { "imaginaire", h_nombre_matrice(bl.im) } };
      HChamp c2[2] = { { "reelle", h_nombre_matrice(bl.re) }, { "imaginaire", h_nombre_matrice(-bl.im) } };
      h_liste_pousser(h_l(vals), h_fiche(2, c1));
      h_liste_pousser(h_l(vals), h_fiche(2, c2));
      if (avec_vecteurs) {
        for (size_t i = 0; i < n; i++) {
          H_M(vecs, i, col) = bl.u[i];
          H_M(vecs, i, col + 1) = bl.w[i];
        }
      }
      col += 2;
    } else {
      HChamp c1[2] = { { "reelle", h_nombre_matrice(bl.re) }, { "imaginaire", h_nombre_matrice(0.0) } };
      h_liste_pousser(h_l(vals), h_fiche(2, c1));
      if (avec_vecteurs) {
        for (size_t i = 0; i < n; i++) H_M(vecs, i, col) = bl.u[i];
      }
      col += 1;
    }
  }
  if (!avec_vecteurs) return vals;
  h_arrondi_unitaire(vecs);
  HChamp champs[2] = { { "valeurs", vals }, { "vecteurs", h_depuis_matrice(vecs) } };
  return h_fiche(2, champs);
}

HValeur h_valeurs_propres(HValeur a) { return h_calculer_eigen("valeurs propres de", a, false); }
HValeur h_vecteurs_propres(HValeur a) { return h_calculer_eigen("vecteurs propres de", a, true); }

#ifndef H_AVEC_BLAS
static void h_svd_grand_repli(const double *a_in, size_t m, size_t n, double *U, double *s, double *V) {
  double *A = h_bloc(m * n * sizeof(double));
  memcpy(A, a_in, m * n * sizeof(double));
  size_t nu = n;
  memset(s, 0, n * sizeof(double));
  memset(U, 0, m * nu * sizeof(double));
  memset(V, 0, n * n * sizeof(double));
  double *e = h_bloc((n + 1) * sizeof(double));
  double *work = h_bloc((m + 1) * sizeof(double));
  memset(e, 0, n * sizeof(double));
  memset(work, 0, m * sizeof(double));
  size_t nct = m - 1 < n ? m - 1 : n;
  size_t nrt = n > 2 ? n - 2 : 0;
  size_t kmax = nct > nrt ? nct : nrt;
  for (size_t k = 0; k < kmax; k++) {
    if (k < nct) {
      s[k] = 0.0;
      for (size_t i = k; i < m; i++) s[k] = hypot(s[k], A[i * n + k]);
      if (s[k] != 0.0) {
        if (A[k * n + k] < 0.0) s[k] = -s[k];
        for (size_t i = k; i < m; i++) A[i * n + k] /= s[k];
        A[k * n + k] += 1.0;
      }
      s[k] = -s[k];
    }
    for (size_t j = k + 1; j < n; j++) {
      if (k < nct && s[k] != 0.0) {
        double t = 0.0;
        for (size_t i = k; i < m; i++) t += A[i * n + k] * A[i * n + j];
        t = -t / A[k * n + k];
        for (size_t i = k; i < m; i++) A[i * n + j] += t * A[i * n + k];
      }
      e[j] = A[k * n + j];
    }
    if (k < nct) for (size_t i = k; i < m; i++) U[i * nu + k] = A[i * n + k];
    if (k < nrt) {
      e[k] = 0.0;
      for (size_t i = k + 1; i < n; i++) e[k] = hypot(e[k], e[i]);
      if (e[k] != 0.0) {
        if (e[k + 1] < 0.0) e[k] = -e[k];
        for (size_t i = k + 1; i < n; i++) e[i] /= e[k];
        e[k + 1] += 1.0;
      }
      e[k] = -e[k];
      if (k + 1 < m && e[k] != 0.0) {
        for (size_t i = k + 1; i < m; i++) work[i] = 0.0;
        for (size_t j = k + 1; j < n; j++) for (size_t i = k + 1; i < m; i++) work[i] += e[j] * A[i * n + j];
        for (size_t j = k + 1; j < n; j++) {
          double t = -e[j] / e[k + 1];
          for (size_t i = k + 1; i < m; i++) A[i * n + j] += t * work[i];
        }
      }
      for (size_t i = k + 1; i < n; i++) V[i * n + k] = e[i];
    }
  }
  size_t p = n;
  if (nct < n) s[nct] = A[nct * n + nct];
  if (nrt + 1 < p) e[nrt] = A[nrt * n + (p - 1)];
  e[p - 1] = 0.0;
  for (size_t j = nct; j < nu; j++) {
    for (size_t i = 0; i < m; i++) U[i * nu + j] = 0.0;
    U[j * nu + j] = 1.0;
  }
  for (size_t kk = nct; kk-- > 0;) {
    if (s[kk] != 0.0) {
      for (size_t j = kk + 1; j < nu; j++) {
        double t = 0.0;
        for (size_t i = kk; i < m; i++) t += U[i * nu + kk] * U[i * nu + j];
        t = -t / U[kk * nu + kk];
        for (size_t i = kk; i < m; i++) U[i * nu + j] += t * U[i * nu + kk];
      }
      for (size_t i = kk; i < m; i++) U[i * nu + kk] = -U[i * nu + kk];
      U[kk * nu + kk] += 1.0;
      for (size_t i = 0; i < kk; i++) U[i * nu + kk] = 0.0;
    } else {
      for (size_t i = 0; i < m; i++) U[i * nu + kk] = 0.0;
      U[kk * nu + kk] = 1.0;
    }
  }
  for (size_t kk = n; kk-- > 0;) {
    if (kk < nrt && e[kk] != 0.0) {
      for (size_t j = kk + 1; j < nu; j++) {
        double t = 0.0;
        for (size_t i = kk + 1; i < n; i++) t += V[i * n + kk] * V[i * n + j];
        t = -t / V[(kk + 1) * n + kk];
        for (size_t i = kk + 1; i < n; i++) V[i * n + j] += t * V[i * n + kk];
      }
    }
    for (size_t i = 0; i < n; i++) V[i * n + kk] = 0.0;
    V[kk * n + kk] = 1.0;
  }
  size_t pp = p - 1;
  const double eps = 2.220446049250313e-16, tiny = 1e-290;
  int iter = 0;
  while (p > 0 && iter < 500) {
    ptrdiff_t k = (ptrdiff_t)p - 2;
    int kase = 0;
    for (; k >= -1; k--) {
      if (k == -1) break;
      if (fabs(e[k]) <= tiny + eps * (fabs(s[k]) + fabs(s[k + 1]))) { e[k] = 0.0; break; }
    }
    if (k == (ptrdiff_t)p - 2) {
      kase = 4;
    } else {
      ptrdiff_t ks = (ptrdiff_t)p - 1;
      for (; ks >= k; ks--) {
        if (ks == k) break;
        double t = (ks != (ptrdiff_t)p ? fabs(e[ks]) : 0.0) + (ks != k + 1 ? fabs(e[ks - 1]) : 0.0);
        if (fabs(s[ks]) <= tiny + eps * t) { s[ks] = 0.0; break; }
      }
      if (ks == k) kase = 3;
      else if (ks == (ptrdiff_t)p - 1) kase = 1;
      else { kase = 2; k = ks; }
    }
    k++;
    if (kase == 1) {
      double f = e[p - 2];
      e[p - 2] = 0.0;
      for (ptrdiff_t j = (ptrdiff_t)p - 2; j >= k; j--) {
        double t = hypot(s[j], f), cs = s[j] / t, sn = f / t;
        s[j] = t;
        if (j != k) { f = -sn * e[j - 1]; e[j - 1] = cs * e[j - 1]; }
        for (size_t i = 0; i < n; i++) {
          double tv = cs * V[i * n + (size_t)j] + sn * V[i * n + (p - 1)];
          V[i * n + (p - 1)] = -sn * V[i * n + (size_t)j] + cs * V[i * n + (p - 1)];
          V[i * n + (size_t)j] = tv;
        }
      }
    } else if (kase == 2) {
      double f = e[k - 1];
      e[k - 1] = 0.0;
      for (size_t j = (size_t)k; j < p; j++) {
        double t = hypot(s[j], f), cs = s[j] / t, sn = f / t;
        s[j] = t;
        f = -sn * e[j];
        e[j] = cs * e[j];
        for (size_t i = 0; i < m; i++) {
          double tu = cs * U[i * nu + j] + sn * U[i * nu + (size_t)(k - 1)];
          U[i * nu + (size_t)(k - 1)] = -sn * U[i * nu + j] + cs * U[i * nu + (size_t)(k - 1)];
          U[i * nu + j] = tu;
        }
      }
    } else if (kase == 3) {
      double scale = fabs(s[p - 1]);
      if (fabs(s[p - 2]) > scale) scale = fabs(s[p - 2]);
      if (fabs(e[p - 2]) > scale) scale = fabs(e[p - 2]);
      if (fabs(s[k]) > scale) scale = fabs(s[k]);
      if (fabs(e[k]) > scale) scale = fabs(e[k]);
      double sp = s[p - 1] / scale, spm1 = s[p - 2] / scale, epm1 = e[p - 2] / scale;
      double sk = s[k] / scale, ek = e[k] / scale;
      double b = ((spm1 + sp) * (spm1 - sp) + epm1 * epm1) / 2.0;
      double c = (sp * epm1) * (sp * epm1);
      double shift = 0.0;
      if (b != 0.0 || c != 0.0) {
        shift = sqrt(b * b + c);
        if (b < 0.0) shift = -shift;
        shift = c / (b + shift);
      }
      double f = (sk + sp) * (sk - sp) + shift, g = sk * ek;
      for (size_t j = (size_t)k; j + 1 < p; j++) {
        double t = hypot(f, g), cs = f / t, sn = g / t;
        if (j != (size_t)k) e[j - 1] = t;
        f = cs * s[j] + sn * e[j];
        e[j] = cs * e[j] - sn * s[j];
        g = sn * s[j + 1];
        s[j + 1] = cs * s[j + 1];
        for (size_t i = 0; i < n; i++) {
          double tv = cs * V[i * n + j] + sn * V[i * n + (j + 1)];
          V[i * n + (j + 1)] = -sn * V[i * n + j] + cs * V[i * n + (j + 1)];
          V[i * n + j] = tv;
        }
        t = hypot(f, g); cs = f / t; sn = g / t;
        s[j] = t;
        f = cs * e[j] + sn * s[j + 1];
        s[j + 1] = -sn * e[j] + cs * s[j + 1];
        g = sn * e[j + 1];
        e[j + 1] = cs * e[j + 1];
        for (size_t i = 0; i < m; i++) {
          double tu = cs * U[i * nu + j] + sn * U[i * nu + (j + 1)];
          U[i * nu + (j + 1)] = -sn * U[i * nu + j] + cs * U[i * nu + (j + 1)];
          U[i * nu + j] = tu;
        }
      }
      e[p - 2] = f;
      iter++;
    } else {
      size_t ku = (size_t)k;
      if (s[ku] <= 0.0) {
        s[ku] = s[ku] < 0.0 ? -s[ku] : 0.0;
        for (size_t i = 0; i <= pp; i++) V[i * n + ku] = -V[i * n + ku];
      }
      while (ku < pp) {
        if (s[ku] >= s[ku + 1]) break;
        double t = s[ku]; s[ku] = s[ku + 1]; s[ku + 1] = t;
        for (size_t i = 0; i < n; i++) { t = V[i * n + (ku + 1)]; V[i * n + (ku + 1)] = V[i * n + ku]; V[i * n + ku] = t; }
        for (size_t i = 0; i < m; i++) { t = U[i * nu + (ku + 1)]; U[i * nu + (ku + 1)] = U[i * nu + ku]; U[i * nu + ku] = t; }
        ku++;
      }
      iter = 0;
      p--;
    }
  }
}
#endif

HValeur h_decomposition_svd(HValeur a) {
  HMatrice x = h_matrice_lue("decomposition svd de", a);
  size_t m = x.lignes, n = x.colonnes, k = m < n ? m : n;
  HMatrice u_mat = h_matrice_vide(m, k);
  HMatrice vt_mat = h_matrice_vide(k, n);
  double *s = h_bloc((k + 1) * sizeof(double));
#ifdef H_AVEC_BLAS
  HBlasInt mi = (HBlasInt)m, ni = (HBlasInt)n, ki = (HBlasInt)k, info = 0, lwork = -1;
  double *ac = h_bloc(m * n * sizeof(double));
  double *uc = h_bloc(m * k * sizeof(double));
  double *vtc = h_bloc(k * n * sizeof(double));
  for (size_t j = 0; j < n; j++) {
    for (size_t i = 0; i < m; i++) ac[j * m + i] = H_M(x, i, j);
  }
  char jobu = 'S', jobvt = 'S';
  double wopt = 0.0;
  dgesvd_(&jobu, &jobvt, &mi, &ni, ac, &mi, s, uc, &mi, vtc, &ki, &wopt, &lwork, &info);
  lwork = (HBlasInt)wopt; if (lwork < 1) lwork = 1;
  double *work = h_bloc((size_t)lwork * sizeof(double));
  dgesvd_(&jobu, &jobvt, &mi, &ni, ac, &mi, s, uc, &mi, vtc, &ki, work, &lwork, &info);
  for (size_t i = 0; i < m; i++) for (size_t j = 0; j < k; j++) H_M(u_mat, i, j) = uc[j * m + i];
  for (size_t i = 0; i < k; i++) for (size_t j = 0; j < n; j++) H_M(vt_mat, i, j) = vtc[j * k + i];
#else
  if (m >= n) {
    double *u_tmp = h_bloc(m * k * sizeof(double));
    double *v_tmp = h_bloc(n * n * sizeof(double));
    h_svd_grand_repli(x.v, m, n, u_tmp, s, v_tmp);
    memcpy(u_mat.v, u_tmp, m * k * sizeof(double));
    for (size_t j = 0; j < k; j++) for (size_t i = 0; i < n; i++) H_M(vt_mat, j, i) = v_tmp[i * n + j];
  } else {
    double *xt = h_bloc(n * m * sizeof(double));
    for (size_t i = 0; i < m; i++) for (size_t j = 0; j < n; j++) xt[j * m + i] = H_M(x, i, j);
    double *u_tmp = h_bloc(n * k * sizeof(double));
    double *v_tmp = h_bloc(m * m * sizeof(double));
    h_svd_grand_repli(xt, n, m, u_tmp, s, v_tmp);
    memcpy(u_mat.v, v_tmp, m * k * sizeof(double));
    for (size_t j = 0; j < k; j++) for (size_t i = 0; i < n; i++) H_M(vt_mat, j, i) = u_tmp[i * k + j];
  }
#endif
  for (size_t j = 0; j < k; j++) {
    double max_abs = 0.0;
    for (size_t i = 0; i < m; i++) if (fabs(H_M(u_mat, i, j)) > max_abs) max_abs = fabs(H_M(u_mat, i, j));
    if (max_abs > 0.0) {
      size_t idx = 0;
      for (size_t i = 0; i < m; i++) {
        if (fabs(H_M(u_mat, i, j)) >= max_abs * (1.0 - 1e-9)) { idx = i; break; }
      }
      if (H_M(u_mat, idx, j) < 0.0) {
        for (size_t i = 0; i < m; i++) H_M(u_mat, i, j) = -H_M(u_mat, i, j);
        for (size_t c = 0; c < n; c++) H_M(vt_mat, j, c) = -H_M(vt_mat, j, c);
      }
    }
  }
  double s_max = k > 0 ? s[0] : 0.0;
  HValeur vals = h_liste_vide(k);
  for (size_t j = 0; j < k; j++) {
    double sv = fabs(s[j]) <= s_max * 1e-13 ? 0.0 : h_douze_chiffres(s[j]);
    h_liste_pousser(h_l(vals), h_nombre_matrice(sv));
  }
  h_arrondi_unitaire(u_mat);
  h_arrondi_unitaire(vt_mat);
  HChamp champs[3] = {
    { "u", h_depuis_matrice(u_mat) },
    { "valeurs", vals },
    { "vt", h_depuis_matrice(vt_mat) }
  };
  return h_fiche(3, champs);
}
`;
