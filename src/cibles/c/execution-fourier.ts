/**
 * Transformée de Fourier (Z2.5) pour la cible C natif (-std=c11 -Wall -Wextra -pedantic).
 * Cooley-Tukey radix-2 + Bluestein O(N log N) pour toutes tailles N >= 1.
 * Mémoire temporaire allouée via h_bloc (zéro fuite avec H_COMPTER et ASan/UBSan).
 */
export const C_FOURIER = String.raw`
/* ─── Transformée de Fourier (Z2.5) ───────────────────────────────────── */

static void h_fft_radix2(double *re, double *im, size_t n, bool inverse) {
  size_t j = 0;
  for (size_t i = 1; i < n; i++) {
    size_t bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      double tr = re[i]; re[i] = re[j]; re[j] = tr;
      double ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }
  const double pi = 3.14159265358979323846;
  double signe = inverse ? 1.0 : -1.0;
  for (size_t len = 2; len <= n; len <<= 1) {
    double ang = (signe * 2.0 * pi) / (double)len;
    double wlen_re = h_cosinus_exact(ang);
    double wlen_im = h_sinus_exact(ang);
    size_t demi = len >> 1;
    for (size_t i = 0; i < n; i += len) {
      double w_re = 1.0, w_im = 0.0;
      for (size_t k = 0; k < demi; k++) {
        size_t i1 = i + k, i2 = i1 + demi;
        double u_re = re[i1], u_im = im[i1];
        double v_re = re[i2] * w_re - im[i2] * w_im;
        double v_im = re[i2] * w_im + im[i2] * w_re;
        re[i1] = u_re + v_re;
        im[i1] = u_im + v_im;
        re[i2] = u_re - v_re;
        im[i2] = u_im - v_im;
        double nw_re = w_re * wlen_re - w_im * wlen_im;
        w_im = w_re * wlen_im + w_im * wlen_re;
        w_re = nw_re;
      }
    }
  }
}

static void h_fft_complexe(double *re, double *im, size_t n, bool inverse) {
  if (n <= 1) return;
  if ((n & (n - 1)) == 0) {
    h_fft_radix2(re, im, n, inverse);
    return;
  }
  size_t m = 1;
  while (m < 2 * n - 1) m <<= 1;
  const double pi = 3.14159265358979323846;
  double signe = inverse ? 1.0 : -1.0;
  double *cos_t = h_bloc(n * sizeof *cos_t);
  double *sin_t = h_bloc(n * sizeof *sin_t);
  uint64_t deux_n = (uint64_t)n * 2U;
  for (size_t k = 0; k < n; k++) {
    uint64_t k2 = ((uint64_t)k * (uint64_t)k) % deux_n;
    double ang = (signe * pi * (double)k2) / (double)n;
    cos_t[k] = h_cosinus_exact(ang);
    sin_t[k] = h_sinus_exact(ang);
  }
  double *a_re = h_bloc(m * sizeof *a_re);
  double *a_im = h_bloc(m * sizeof *a_im);
  double *b_re = h_bloc(m * sizeof *b_re);
  double *b_im = h_bloc(m * sizeof *b_im);
  memset(a_re, 0, m * sizeof *a_re);
  memset(a_im, 0, m * sizeof *a_im);
  memset(b_re, 0, m * sizeof *b_re);
  memset(b_im, 0, m * sizeof *b_im);
  for (size_t k = 0; k < n; k++) {
    a_re[k] = re[k] * cos_t[k] - im[k] * sin_t[k];
    a_im[k] = re[k] * sin_t[k] + im[k] * cos_t[k];
  }
  b_re[0] = cos_t[0];
  b_im[0] = -sin_t[0];
  for (size_t k = 1; k < n; k++) {
    b_re[k] = cos_t[k];
    b_im[k] = -sin_t[k];
    b_re[m - k] = cos_t[k];
    b_im[m - k] = -sin_t[k];
  }
  h_fft_radix2(a_re, a_im, m, false);
  h_fft_radix2(b_re, b_im, m, false);
  for (size_t k = 0; k < m; k++) {
    double nr = a_re[k] * b_re[k] - a_im[k] * b_im[k];
    double ni = a_re[k] * b_im[k] + a_im[k] * b_re[k];
    a_re[k] = nr;
    a_im[k] = ni;
  }
  h_fft_radix2(a_re, a_im, m, true);
  double inv_m = 1.0 / (double)m;
  for (size_t k = 0; k < n; k++) {
    double cr = a_re[k] * inv_m;
    double ci = a_im[k] * inv_m;
    re[k] = cr * cos_t[k] - ci * sin_t[k];
    im[k] = cr * sin_t[k] + ci * cos_t[k];
  }
}

HValeur h_transformee_fourier(HValeur liste) {
  size_t n;
  double *xs = h_nombres_lus("transformee de fourier de", liste, &n);
  double *re = h_bloc(n * sizeof *re);
  double *im = h_bloc(n * sizeof *im);
  for (size_t i = 0; i < n; i++) { re[i] = xs[i]; im[i] = 0.0; }
  h_fft_complexe(re, im, n, false);
  double max_amp = 0.0;
  for (size_t i = 0; i < n; i++) {
    double a = hypot(re[i], im[i]);
    if (a > max_amp) max_amp = a;
  }
  double seuil = max_amp * 1e-12;
  HValeur res = h_liste_vide(n);
  for (size_t i = 0; i < n; i++) {
    double r = fabs(re[i]) <= seuil ? 0.0 : re[i];
    double g = fabs(im[i]) <= seuil ? 0.0 : im[i];
    double amp = hypot(r, g);
    if (amp <= seuil) { r = 0.0; g = 0.0; amp = 0.0; }
    double ph = (r == 0.0 && g == 0.0) ? 0.0 : h_atan2_exact(g, r);
    HChamp champs[4] = {
      { "amplitude", h_nombre(h_arrondir_stat(amp)) },
      { "imaginaire", h_nombre(h_arrondir_stat(g)) },
      { "phase", h_nombre(h_arrondir_stat(ph)) },
      { "reelle", h_nombre(h_arrondir_stat(r)) }
    };
    h_liste_pousser(h_l(res), h_fiche(4, champs));
  }
  return res;
}

HValeur h_spectre(HValeur liste) {
  size_t n;
  double *xs = h_nombres_lus("spectre de", liste, &n);
  double *re = h_bloc(n * sizeof *re);
  double *im = h_bloc(n * sizeof *im);
  for (size_t i = 0; i < n; i++) { re[i] = xs[i]; im[i] = 0.0; }
  h_fft_complexe(re, im, n, false);
  double max_amp = 0.0;
  double *amps = h_bloc(n * sizeof *amps);
  for (size_t i = 0; i < n; i++) {
    amps[i] = hypot(re[i], im[i]);
    if (amps[i] > max_amp) max_amp = amps[i];
  }
  double seuil = max_amp * 1e-12;
  HValeur res = h_liste_vide(n);
  for (size_t i = 0; i < n; i++) {
    double v = amps[i] <= seuil ? 0.0 : h_arrondir_stat(amps[i]);
    h_liste_pousser(h_l(res), h_nombre(v));
  }
  return res;
}

HValeur h_transformee_inverse_fourier(HValeur liste) {
  HListe *l = h_liste_lue(liste, "transformee inverse de fourier de");
  size_t n = l->nombre;
  if (n == 0) {
    h_erreur("« transformee inverse de fourier de » attend une liste non vide de points (avec reelle et imaginaire) ; celle-ci est vide.");
  }
  double *re = h_bloc(n * sizeof *re);
  double *im = h_bloc(n * sizeof *im);
  for (size_t i = 0; i < n; i++) {
    HValeur pt = l->elements[i];
    if (pt.genre != H_DICO && pt.genre != H_FORME) {
      h_erreur("« transformee inverse de fourier de » attend une liste de points avec « reelle » et « imaginaire ».");
    }
    HValeur vr = h_champ(pt, "reelle");
    HValeur vi = h_champ(pt, "imaginaire");
    if (vr.genre == H_RIEN || vi.genre == H_RIEN) {
      h_erreur("« transformee inverse de fourier de » attend une liste de points avec « reelle » et « imaginaire ».");
    }
    re[i] = h_nombre_lu("transformee inverse de fourier de", vr);
    im[i] = h_nombre_lu("transformee inverse de fourier de", vi);
  }
  h_fft_complexe(re, im, n, true);
  double max_val = 0.0;
  for (size_t i = 0; i < n; i++) {
    re[i] /= (double)n;
    double a = fabs(re[i]);
    if (a > max_val) max_val = a;
  }
  double seuil = max_val * 1e-12;
  HValeur res = h_liste_vide(n);
  for (size_t i = 0; i < n; i++) {
    double v = fabs(re[i]) <= seuil ? 0.0 : h_arrondir_stat(re[i]);
    h_liste_pousser(h_l(res), h_nombre(v));
  }
  return res;
}
`;
