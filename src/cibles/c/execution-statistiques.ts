/**
 * Statistiques avancées (Z2.7) pour la cible C natif (-std=c11 -Wall -Wextra -pedantic).
 * Mémoire temporaire allouée via h_bloc (zéro fuite avec H_COMPTER et ASan/UBSan).
 */
export const C_STATISTIQUES = String.raw`
/* ─── Statistiques avancées (Z2.7) ────────────────────────────────────── */

static double h_arrondir_stat(double x) {
  if (!isfinite(x) || x == 0.0) return 0.0;
  char buf[64];
  snprintf(buf, sizeof buf, "%.12g", x);
  double v = strtod(buf, NULL);
  return v == 0.0 ? 0.0 : v;
}

static double h_lgamma_stat(double z) {
  static const double p[9] = {
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7
  };
  const double pi = 3.14159265358979323846;
  if (z < 0.5) {
    return h_log_exact(pi / h_sinus_exact(pi * z)) - h_lgamma_stat(1.0 - z);
  }
  double zz = z - 1.0;
  double x = p[0];
  for (int i = 1; i < 9; i++) x += p[i] / (zz + (double)i);
  double t = zz + 7.5;
  return 0.5 * h_log_exact(2.0 * pi) + (zz + 0.5) * h_log_exact(t) - t + h_log_exact(x);
}

static double h_betacf_stat(double a, double b, double x) {
  const double fpmin = 1e-300;
  const double eps = 3e-15;
  double qab = a + b;
  double qap = a + 1.0;
  double qam = a - 1.0;
  double c = 1.0;
  double d = 1.0 - (qab * x) / qap;
  if (fabs(d) < fpmin) d = fpmin;
  d = 1.0 / d;
  double h = d;
  for (int m = 1; m <= 200; m++) {
    double dm = (double)m;
    double m2 = 2.0 * dm;
    double aa = (dm * (b - dm) * x) / ((qam + m2) * (a + m2));
    d = 1.0 + aa * d;
    if (fabs(d) < fpmin) d = fpmin;
    c = 1.0 + aa / c;
    if (fabs(c) < fpmin) c = fpmin;
    d = 1.0 / d;
    h *= d * c;
    aa = (-(a + dm) * (qab + dm) * x) / ((a + m2) * (qap + m2));
    d = 1.0 + aa * d;
    if (fabs(d) < fpmin) d = fpmin;
    c = 1.0 + aa / c;
    if (fabs(c) < fpmin) c = fpmin;
    d = 1.0 / d;
    double del = d * c;
    h *= del;
    if (fabs(del - 1.0) < eps) break;
  }
  return h;
}

static double h_betainc_stat(double a, double b, double x) {
  if (x <= 0.0) return 0.0;
  if (x >= 1.0) return 1.0;
  double bt = h_exp_exact(
    h_lgamma_stat(a + b) - h_lgamma_stat(a) - h_lgamma_stat(b) +
    a * h_log_exact(x) + b * h_log_exact(1.0 - x)
  );
  if (x < (a + 1.0) / (a + b + 2.0)) {
    return (bt * h_betacf_stat(a, b, x)) / a;
  }
  return 1.0 - (bt * h_betacf_stat(b, a, 1.0 - x)) / b;
}

static double *h_nombres_stat(const char *mot, HValeur liste, size_t *n) {
  HListe *l = h_liste_lue(liste, mot);
  double *x = h_bloc((l->nombre + 1) * sizeof *x);
  for (size_t i = 0; i < l->nombre; i++) x[i] = h_nombre_lu(mot, l->elements[i]);
  *n = l->nombre;
  return x;
}

HValeur h_variance(HValeur liste) {
  size_t n;
  double *x = h_nombres_lus("variance de", liste, &n);
  double somme = 0.0, ecarts = 0.0;
  for (size_t i = 0; i < n; i++) somme += x[i];
  double moy = somme / (double)n;
  for (size_t i = 0; i < n; i++) { double d = x[i] - moy; ecarts += d * d; }
  return h_nombre(h_arrondir_stat(ecarts / (double)n));
}

HValeur h_ecart_type_echantillon(HValeur liste) {
  size_t n;
  double *x = h_nombres_stat("ecart type echantillon de", liste, &n);
  if (n < 2) {
    h_erreur("« ecart type echantillon de » se calcule sur une liste qui a au moins deux nombres ; celle-ci en a %zu.", n);
  }
  double somme = 0.0, ecarts = 0.0;
  for (size_t i = 0; i < n; i++) somme += x[i];
  double moy = somme / (double)n;
  for (size_t i = 0; i < n; i++) { double d = x[i] - moy; ecarts += d * d; }
  return h_nombre(h_arrondir_stat(sqrt(ecarts / (double)(n - 1))));
}

HValeur h_quantile(HValeur q_brut, HValeur liste) {
  double q = h_nombre_lu("quantile … de", q_brut);
  if (!isfinite(q) || q < 0.0 || q > 1.0) {
    h_erreur("« quantile … de » attend une proportion entre 0 et 1.");
  }
  size_t n;
  double *x = h_nombres_lus("quantile … de", liste, &n);
  qsort(x, n, sizeof *x, h_ordre_double);
  double pos = (double)(n - 1) * q;
  size_t bas = (size_t)floor(pos);
  size_t haut = (size_t)ceil(pos);
  double frac = pos - (double)bas;
  double val = bas == haut ? x[bas] : x[bas] * (1.0 - frac) + x[haut] * frac;
  return h_nombre(h_arrondir_stat(val));
}

HValeur h_covariance(HValeur u, HValeur v) {
  size_t nx, ny;
  double *xs = h_nombres_stat("covariance de … et …", u, &nx);
  double *ys = h_nombres_stat("covariance de … et …", v, &ny);
  if (nx != ny) {
    h_erreur("« covariance de … et … » : les deux listes ont autant de nombres ; ici %zu et %zu.", nx, ny);
  }
  if (nx < 2) {
    h_erreur("« covariance de … et … » se calcule sur des listes d'au moins deux nombres ; ici %zu.", nx);
  }
  double sx = 0.0, sy = 0.0;
  for (size_t i = 0; i < nx; i++) { sx += xs[i]; sy += ys[i]; }
  double mx = sx / (double)nx, my = sy / (double)ny;
  double sxy = 0.0;
  for (size_t i = 0; i < nx; i++) sxy += (xs[i] - mx) * (ys[i] - my);
  return h_nombre(h_arrondir_stat(sxy / (double)(nx - 1)));
}

HValeur h_correlation(HValeur u, HValeur v) {
  size_t nx, ny;
  double *xs = h_nombres_stat("correlation de … et …", u, &nx);
  double *ys = h_nombres_stat("correlation de … et …", v, &ny);
  if (nx != ny) {
    h_erreur("« correlation de … et … » : les deux listes ont autant de nombres ; ici %zu et %zu.", nx, ny);
  }
  if (nx < 2) {
    h_erreur("« correlation de … et … » se calcule sur des listes d'au moins deux nombres ; ici %zu.", nx);
  }
  double sx = 0.0, sy = 0.0;
  for (size_t i = 0; i < nx; i++) { sx += xs[i]; sy += ys[i]; }
  double mx = sx / (double)nx, my = sy / (double)ny;
  double sxx = 0.0, syy = 0.0, sxy = 0.0;
  for (size_t i = 0; i < nx; i++) {
    double dx = xs[i] - mx, dy = ys[i] - my;
    sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
  }
  if (sxx == 0.0 || syy == 0.0) {
    h_erreur("« correlation de … et … » : une des listes est constante (sa variance est 0).");
  }
  double r = sxy / sqrt(sxx * syy);
  if (r > 1.0) r = 1.0;
  if (r < -1.0) r = -1.0;
  return h_nombre(h_arrondir_stat(r));
}

HValeur h_regression_lineaire(HValeur u, HValeur v) {
  size_t nx, ny;
  double *xs = h_nombres_stat("regression lineaire de … et …", u, &nx);
  double *ys = h_nombres_stat("regression lineaire de … et …", v, &ny);
  if (nx != ny) {
    h_erreur("« regression lineaire de … et … » : les deux listes ont autant de nombres ; ici %zu et %zu.", nx, ny);
  }
  if (nx < 2) {
    h_erreur("« regression lineaire de … et … » se calcule sur des listes d'au moins deux nombres ; ici %zu.", nx);
  }
  double sx = 0.0, sy = 0.0;
  for (size_t i = 0; i < nx; i++) { sx += xs[i]; sy += ys[i]; }
  double mx = sx / (double)nx, my = sy / (double)ny;
  double sxx = 0.0, syy = 0.0, sxy = 0.0;
  for (size_t i = 0; i < nx; i++) {
    double dx = xs[i] - mx, dy = ys[i] - my;
    sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
  }
  if (sxx == 0.0) {
    h_erreur("« regression lineaire de … et … » : tous les x sont identiques (impossible de tracer une droite).");
  }
  double pente = sxy / sxx;
  double ordonnee = my - pente * mx;
  double r2 = syy == 0.0 ? 1.0 : (sxy * sxy) / (sxx * syy);
  if (r2 > 1.0) r2 = 1.0;
  if (r2 < 0.0) r2 = 0.0;
  HChamp champs[3] = {
    { "ordonnee", h_nombre(h_arrondir_stat(ordonnee)) },
    { "pente", h_nombre(h_arrondir_stat(pente)) },
    { "r2", h_nombre(h_arrondir_stat(r2)) }
  };
  return h_fiche(3, champs);
}

HValeur h_test_student(HValeur u, HValeur v) {
  size_t na, nb;
  double *xs = h_nombres_stat("test de student de … et …", u, &na);
  double *ys = h_nombres_stat("test de student de … et …", v, &nb);
  if (na < 2 || nb < 2) {
    h_erreur("« test de student de … et … » se calcule sur deux listes d'au moins deux nombres ; ici %zu et %zu.", na, nb);
  }
  double sx = 0.0, sy = 0.0;
  for (size_t i = 0; i < na; i++) sx += xs[i];
  for (size_t i = 0; i < nb; i++) sy += ys[i];
  double mx = sx / (double)na, my = sy / (double)nb;
  double ssa = 0.0, ssb = 0.0;
  for (size_t i = 0; i < na; i++) { double d = xs[i] - mx; ssa += d * d; }
  for (size_t i = 0; i < nb; i++) { double d = ys[i] - my; ssb += d * d; }
  /* Une liste constante a une variance nulle, même si sa moyenne s'arrondit (0,1 + 0,1 + 0,1 divisé par 3). */
  bool constante = true;
  for (size_t i = 1; i < na; i++) if (xs[i] != xs[0]) constante = false;
  if (constante) ssa = 0.0;
  constante = true;
  for (size_t i = 1; i < nb; i++) if (ys[i] != ys[0]) constante = false;
  if (constante) ssb = 0.0;
  /* Test de Welch : chaque liste garde sa propre variance ; degrés de liberté de Welch-Satterthwaite. */
  double da = (double)(na - 1), db = (double)(nb - 1);
  double va = ssa / da / (double)na, vb = ssb / db / (double)nb;
  double s2 = va + vb;
  if (s2 == 0.0) {
    h_erreur("« test de student de … et … » : les deux listes sont constantes (variance nulle).");
  }
  double df = 1.0 / ((va / s2) * (va / s2) / da + (vb / s2) * (vb / s2) / db);
  double t = (mx - my) / sqrt(s2);
  double x = df / (df + t * t);
  double p = h_betainc_stat(df / 2.0, 0.5, x);
  if (p > 1.0) p = 1.0;
  if (p < 0.0) p = 0.0;
  HChamp champs[2] = {
    { "p", h_nombre(h_arrondir_stat(p)) },
    { "t", h_nombre(h_arrondir_stat(t)) }
  };
  return h_fiche(2, champs);
}
`;
