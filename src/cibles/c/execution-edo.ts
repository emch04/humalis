/**
 * Équations différentielles ordinaires (Z2.6) pour la cible C natif (-std=c11 -Wall -Wextra -pedantic).
 * Mode standard : Dormand-Prince RK45 adaptatif (ordre 5(4)).
 * Mode raide : SDIRK3(2) Alexander L-stable (ordre 3(2), Jacobienne + LU + Newton).
 * Chaque appel à la fonction dérivée Humalis libère sa zone temporaire (h_zone / h_zone_liberer) :
 * empreinte mémoire constante et zéro fuite sous H_COMPTER et ASan/UBSan.
 */
export const C_EDO = String.raw`
/* ─── Équations différentielles ordinaires (Z2.6) ─────────────────────── */

static bool h_edo_lu_fact(double *mat, size_t *piv, size_t n) {
  for (size_t i = 0; i < n; i++) piv[i] = i;
  for (size_t k = 0; k < n; k++) {
    size_t max_r = k;
    double max_v = fabs(mat[k * n + k]);
    for (size_t i = k + 1; i < n; i++) {
      double av = fabs(mat[i * n + k]);
      if (av > max_v) { max_v = av; max_r = i; }
    }
    if (max_v == 0.0 || !isfinite(max_v)) return false;
    if (max_r != k) {
      size_t tp = piv[k]; piv[k] = piv[max_r]; piv[max_r] = tp;
      for (size_t j = 0; j < n; j++) {
        double tmp = mat[k * n + j];
        mat[k * n + j] = mat[max_r * n + j];
        mat[max_r * n + j] = tmp;
      }
    }
    double diag = mat[k * n + k];
    /* Les zéros exacts de la ligne pivot ne contribuent pas à l'élimination. */
    size_t dernier = n - 1;
    while (dernier > k && mat[k * n + dernier] == 0.0) dernier--;
    for (size_t i = k + 1; i < n; i++) {
      double coef = mat[i * n + k];
      if (coef == 0.0) continue;
      double f = coef / diag;
      mat[i * n + k] = f;
      for (size_t j = k + 1; j <= dernier; j++) mat[i * n + j] -= f * mat[k * n + j];
    }
  }
  return true;
}

static void h_edo_lu_resoudre(const double *lu, const size_t *piv, const double *rhs, double *out, size_t n) {
  for (size_t i = 0; i < n; i++) out[i] = rhs[piv[i]];
  for (size_t i = 1; i < n; i++) {
    double s = out[i];
    for (size_t j = 0; j < i; j++) s -= lu[i * n + j] * out[j];
    out[i] = s;
  }
  for (size_t i = n; i-- > 0;) {
    double s = out[i];
    for (size_t j = i + 1; j < n; j++) s -= lu[i * n + j] * out[j];
    out[i] = s / lu[i * n + i];
  }
}

static void h_edo_evaluer(HValeur f, double t, const double *y, double *out, size_t n) {
  size_t m = h_zone();
  HValeur yl = h_liste_vide(n);
  for (size_t i = 0; i < n; i++) h_liste_pousser(h_l(yl), h_nombre(y[i]));
  HValeur args[2] = { h_nombre(t), yl };
  HValeur brut = h_appel_seul(f, 2, args);
  if (brut.genre != H_LISTE || h_l(brut)->nombre != n) {
    h_erreur("« resoudre equation differentielle » : la fonction dérivée doit rendre une liste de %zu nombres.", n);
  }
  HListe *bl = h_l(brut);
  for (size_t i = 0; i < n; i++) {
    double v = h_nombre_lu("resoudre equation differentielle", bl->elements[i]);
    if (!isfinite(v)) {
      h_erreur("« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).");
    }
    out[i] = v;
  }
  h_zone_liberer(m);
}

static void h_edo_rk45(HValeur f, double *y, double t_depart, double t_cible, size_t n, size_t *pas_total) {
  const double rtol = 1e-9, atol = 1e-11;
  double t = t_depart;
  double dt = t_cible - t;
  double h = dt * 0.05;
  if (h < 1e-6) h = 1e-6;
  if (h > dt) h = dt;
  size_t m = h_zone();
  double *buf = h_bloc(9 * n * sizeof *buf);
  double *k1 = buf, *k2 = buf + n, *k3 = buf + 2 * n, *k4 = buf + 3 * n;
  double *k5 = buf + 4 * n, *k6 = buf + 5 * n, *k7 = buf + 6 * n;
  double *yt = buf + 7 * n, *y_new = buf + 8 * n;
  h_edo_evaluer(f, t, y, k1, n);
  while (t < t_cible - 1e-15) {
    if (*pas_total >= 200000) {
      h_erreur("« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).");
    }
    if (t + h > t_cible) h = t_cible - t;
    for (size_t i = 0; i < n; i++) yt[i] = y[i] + h * (0.2 * k1[i]);
    h_edo_evaluer(f, t + 0.2 * h, yt, k2, n);
    for (size_t i = 0; i < n; i++) yt[i] = y[i] + h * ((3.0 / 40.0) * k1[i] + (9.0 / 40.0) * k2[i]);
    h_edo_evaluer(f, t + 0.3 * h, yt, k3, n);
    for (size_t i = 0; i < n; i++) yt[i] = y[i] + h * ((44.0 / 45.0) * k1[i] - (56.0 / 15.0) * k2[i] + (32.0 / 9.0) * k3[i]);
    h_edo_evaluer(f, t + 0.8 * h, yt, k4, n);
    for (size_t i = 0; i < n; i++) yt[i] = y[i] + h * ((19372.0 / 6561.0) * k1[i] - (25360.0 / 2187.0) * k2[i] + (64448.0 / 6561.0) * k3[i] - (212.0 / 729.0) * k4[i]);
    h_edo_evaluer(f, t + (8.0 / 9.0) * h, yt, k5, n);
    for (size_t i = 0; i < n; i++) yt[i] = y[i] + h * ((9017.0 / 3168.0) * k1[i] - (355.0 / 33.0) * k2[i] + (46732.0 / 5247.0) * k3[i] + (49.0 / 176.0) * k4[i] - (5103.0 / 18656.0) * k5[i]);
    h_edo_evaluer(f, t + h, yt, k6, n);
    for (size_t i = 0; i < n; i++) y_new[i] = y[i] + h * ((35.0 / 384.0) * k1[i] + (500.0 / 1113.0) * k3[i] + (125.0 / 192.0) * k4[i] - (2187.0 / 6784.0) * k5[i] + (11.0 / 84.0) * k6[i]);
    h_edo_evaluer(f, t + h, y_new, k7, n);
    double err_sq = 0.0;
    for (size_t i = 0; i < n; i++) {
      double ev = h * ((71.0 / 57600.0) * k1[i] - (71.0 / 16695.0) * k3[i] + (71.0 / 1920.0) * k4[i] - (17253.0 / 339200.0) * k5[i] + (22.0 / 525.0) * k6[i] - (1.0 / 40.0) * k7[i]);
      double a1 = fabs(y[i]), a2 = fabs(y_new[i]);
      double sc = atol + rtol * (a1 > a2 ? a1 : a2);
      double r = ev / sc;
      err_sq += r * r;
    }
    double err = sqrt(err_sq / (double)n);
    (*pas_total)++;
    if (err <= 1.0 || h <= 1e-14) {
      t += h;
      for (size_t i = 0; i < n; i++) { y[i] = y_new[i]; k1[i] = k7[i]; }
      double fac = 0.9 * h_puissance_exact(err + 1e-16, -0.2);
      if (fac < 0.2) fac = 0.2;
      if (fac > 5.0) fac = 5.0;
      h *= fac;
    } else {
      double fac = 0.9 * h_puissance_exact(err, -0.25);
      if (fac < 0.1) fac = 0.1;
      h *= fac;
    }
  }
  h_zone_liberer(m);
}

static void h_edo_sdirk3(HValeur f, double *y, double t_depart, double t_cible, size_t n, size_t *pas_total) {
  const double gamma = 0.43586652150845899941601945119356;
  const double c1 = gamma;
  const double c2 = (1.0 + gamma) * 0.5;
  const double b1 = -(6.0 * gamma * gamma - 16.0 * gamma + 1.0) * 0.25;
  const double b2 = (6.0 * gamma * gamma - 20.0 * gamma + 5.0) * 0.25;
  const double b3 = gamma;
  const double bhat2 = (0.5 - c1) / (c2 - c1);
  const double bhat1 = 1.0 - bhat2;
  const double rtol = 1e-7, atol = 1e-10;
  double t = t_depart;
  double dt = t_cible - t;
  double h = dt * 0.01;
  if (h > 1e-3) h = 1e-3;
  if (h <= 0.0 || h > dt) h = dt;
  size_t m = h_zone();
  double *buf = h_bloc((13 * n + 2 * n * n) * sizeof *buf);
  double *f0 = buf, *fp = buf + n, *yp = buf + 2 * n, *rhs = buf + 3 * n;
  double *res = buf + 4 * n, *dY = buf + 5 * n, *F = buf + 6 * n;
  double *Y1 = buf + 7 * n, *Y2 = buf + 8 * n, *Y3 = buf + 9 * n;
  double *k1 = buf + 10 * n, *k2 = buf + 11 * n, *k3 = buf + 12 * n;
  double *J = buf + 13 * n, *M = buf + 13 * n + n * n;
  size_t *piv = h_bloc(n * sizeof *piv);
  while (t < t_cible - 1e-15) {
    if (*pas_total >= 200000) {
      h_erreur("« resoudre equation differentielle » : la résolution n'a pas convergé (essayez avec « methode raide » ou un pas plus petit).");
    }
    if (t + h > t_cible) h = t_cible - t;
    h_edo_evaluer(f, t, y, f0, n);
    for (size_t j = 0; j < n; j++) {
      for (size_t i = 0; i < n; i++) yp[i] = y[i];
      double ay = fabs(y[j]);
      double eps = 1e-8 * (ay > 1.0 ? ay : 1.0);
      yp[j] += eps;
      h_edo_evaluer(f, t, yp, fp, n);
      for (size_t i = 0; i < n; i++) J[i * n + j] = (fp[i] - f0[i]) / eps;
    }
    for (size_t i = 0; i < n; i++) {
      for (size_t j = 0; j < n; j++) M[i * n + j] = (i == j ? 1.0 : 0.0) - gamma * h * J[i * n + j];
    }
    if (!h_edo_lu_fact(M, piv, n)) {
      h *= 0.25;
      (*pas_total)++;
      continue;
    }
    bool ok = true;
    for (int etape = 1; etape <= 3; etape++) {
      double tc = etape == 1 ? t + c1 * h : etape == 2 ? t + c2 * h : t + h;
      double *Y = etape == 1 ? Y1 : etape == 2 ? Y2 : Y3;
      double *k_out = etape == 1 ? k1 : etape == 2 ? k2 : k3;
      for (size_t i = 0; i < n; i++) {
        if (etape == 1) {
          rhs[i] = y[i];
          Y[i] = y[i] + c1 * h * f0[i];
        } else if (etape == 2) {
          rhs[i] = y[i] + (c2 - gamma) * h * k1[i];
          Y[i] = Y1[i];
        } else {
          rhs[i] = y[i] + h * (b1 * k1[i] + b2 * k2[i]);
          Y[i] = Y2[i];
        }
      }
      bool conv = false;
      for (int it = 0; it < 12; it++) {
        h_edo_evaluer(f, tc, Y, F, n);
        for (size_t i = 0; i < n; i++) res[i] = -(Y[i] - rhs[i] - gamma * h * F[i]);
        h_edo_lu_resoudre(M, piv, res, dY, n);
        double max_r = 0.0;
        for (size_t i = 0; i < n; i++) {
          Y[i] += dY[i];
          double r = fabs(dY[i]) / (atol + rtol * fabs(Y[i]));
          if (r > max_r) max_r = r;
        }
        if (max_r < 1e-2) { conv = true; break; }
      }
      if (!conv && h > 1e-13) { ok = false; break; }
      h_edo_evaluer(f, tc, Y, k_out, n);
    }
    (*pas_total)++;
    if (!ok) { h *= 0.25; continue; }
    double err_sq = 0.0;
    for (size_t i = 0; i < n; i++) {
      double ev = h * ((b1 - bhat1) * k1[i] + (b2 - bhat2) * k2[i] + b3 * k3[i]);
      double a1 = fabs(y[i]), a2 = fabs(Y3[i]);
      double sc = atol + rtol * (a1 > a2 ? a1 : a2);
      double r = ev / sc;
      err_sq += r * r;
    }
    double err = sqrt(err_sq / (double)n);
    if (err <= 1.0 || h <= 1e-14) {
      t += h;
      for (size_t i = 0; i < n; i++) y[i] = Y3[i];
      double fac = 0.9 * h_puissance_exact(err + 1e-16, -1.0 / 3.0);
      if (fac < 0.2) fac = 0.2;
      if (fac > 5.0) fac = 5.0;
      h *= fac;
    } else {
      double fac = 0.9 * h_puissance_exact(err, -1.0 / 3.0);
      if (fac < 0.1) fac = 0.1;
      h *= fac;
    }
  }
  h_zone_liberer(m);
}

static HValeur h_edo_point(double t, const double *y, size_t n) {
  HValeur yl = h_liste_vide(n);
  for (size_t i = 0; i < n; i++) h_liste_pousser(h_l(yl), h_nombre(h_arrondir_stat(y[i])));
  HChamp champs[2] = {
    { "t", h_nombre(h_arrondir_stat(t)) },
    { "y", yl }
  };
  return h_fiche(2, champs);
}

HValeur h_resoudre_edo(HValeur f, HValeur y0_brut, HValeur t0_brut, HValeur t1_brut, HValeur pas_brut, HValeur raide_brut) {
  if (f.genre != H_FONCTION) {
    h_erreur("« resoudre equation differentielle » attend une fonction dérivée f(t, y).");
  }
  size_t n;
  double *y0 = h_nombres_stat("resoudre equation differentielle", y0_brut, &n);
  if (n == 0) {
    h_erreur("« resoudre equation differentielle » attend un état initial non vide (liste de nombres).");
  }
  double t0 = h_nombre_lu("resoudre equation differentielle", t0_brut);
  double t1 = h_nombre_lu("resoudre equation differentielle", t1_brut);
  double pas = h_nombre_lu("resoudre equation differentielle", pas_brut);
  bool raide = raide_brut.genre == H_BOOLEEN ? raide_brut.v.b : false;
  if (!isfinite(pas) || pas <= 0.0) {
    h_erreur("« resoudre equation differentielle » attend un pas strictement positif.");
  }
  if (!isfinite(t0) || !isfinite(t1) || t1 < t0) {
    h_erreur("« resoudre equation differentielle » attend un temps de fin supérieur ou égal au temps de départ.");
  }
  double *y = h_bloc(n * sizeof *y);
  for (size_t i = 0; i < n; i++) y[i] = y0[i];
  size_t nb = (size_t)floor((t1 - t0) / pas + 1e-12);
  double *temps = h_bloc((nb + 2) * sizeof *temps);
  size_t nb_pts = 0;
  for (size_t k = 0; k <= nb; k++) {
    double raw = t0 + (double)k * pas;
    double tk = (k == nb && fabs(raw - t1) <= 1e-12 * pas) ? t1 : (raw < t1 ? raw : t1);
    temps[nb_pts++] = tk;
  }
  if (t1 - temps[nb_pts - 1] > 1e-12 * pas) temps[nb_pts++] = t1;
  HValeur trajectoire = h_liste_vide(nb_pts);
  h_liste_pousser(h_l(trajectoire), h_edo_point(temps[0], y, n));
  size_t pas_total = 0;
  for (size_t idx = 1; idx < nb_pts; idx++) {
    if (raide) h_edo_sdirk3(f, y, temps[idx - 1], temps[idx], n, &pas_total);
    else h_edo_rk45(f, y, temps[idx - 1], temps[idx], n, &pas_total);
    h_liste_pousser(h_l(trajectoire), h_edo_point(temps[idx], y, n));
  }
  return trajectoire;
}
`;
