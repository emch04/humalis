/**
 * humalis.c : les matrices (niveau 5), une liste de lignes de nombres, toutes de même longueur. Les mêmes calculs et
 * les mêmes messages que l'outil JavaScript (src/cibles/web/generaliste.ts, « Les matrices ») : le déterminant par
 * Bareiss, l'inverse par Gauss-Jordan, les résultats à virgule arrondis à 15 chiffres sûrs.
 */
export const C_MATRICES = String.raw`
/* ─── Les matrices ────────────────────────────────────────────────────── */

typedef struct { size_t lignes, colonnes; double *v; } HMatrice;

#define H_M(m, i, j) ((m).v[(i) * (m).colonnes + (j)])

static HMatrice h_matrice_vide(size_t lignes, size_t colonnes) {
  HMatrice m = { lignes, colonnes, h_bloc((lignes * colonnes + 1) * sizeof(double)) };
  for (size_t i = 0; i < lignes * colonnes; i++) m.v[i] = 0;
  return m;
}

/** La matrice lue, vérifiée : au moins une ligne, au moins un nombre, des lignes de même longueur. */
static HMatrice h_matrice_lue(const char *mot, HValeur valeur) {
  if (valeur.genre != H_LISTE || h_l(valeur)->nombre == 0) h_erreur("« %s » lit une matrice : une liste de lignes de nombres (matrice [[1, 2], [3, 4]]) ; %s n'en est pas une.", mot, h_extrait(valeur));
  HListe *l = h_l(valeur);
  /* Ligne par ligne, comme JavaScript : une ligne vide, puis chacun de ses nombres. */
  for (size_t i = 0; i < l->nombre; i++) {
    HValeur ligne = l->elements[i];
    if (ligne.genre != H_LISTE || h_l(ligne)->nombre == 0) h_erreur("« %s » lit une matrice : chaque ligne est une liste d'au moins un nombre ; la ligne %zu est %s.", mot, i + 1, h_extrait(ligne));
    for (size_t j = 0; j < h_l(ligne)->nombre; j++) (void)h_nombre_lu(mot, h_l(ligne)->elements[j]);
  }
  size_t colonnes = h_l(l->elements[0])->nombre;
  HMatrice m = h_matrice_vide(l->nombre, colonnes);
  bool egales = true;
  for (size_t i = 0; i < l->nombre; i++) {
    HListe *ligne = h_l(l->elements[i]);
    for (size_t j = 0; j < ligne->nombre; j++) {
      double x = h_nombre_lu(mot, ligne->elements[j]);
      if (j < colonnes && ligne->nombre == colonnes) H_M(m, i, j) = x;
    }
    if (ligne->nombre != colonnes) egales = false;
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
  return m;
}

/** Un nombre de la matrice : entier tant qu'il l'est (il s'écrit pareil). */
static HValeur h_nombre_matrice(double x) { return x == 0 && signbit(x) ? h_nombre(x) : h_compteur(x); }

static HValeur h_depuis_matrice(HMatrice m) {
  HValeur r = h_liste_vide(m.lignes);
  for (size_t i = 0; i < m.lignes; i++) {
    HValeur ligne = h_liste_vide(m.colonnes);
    for (size_t j = 0; j < m.colonnes; j++) h_liste_pousser(h_l(ligne), h_nombre_matrice(H_M(m, i, j)));
    h_liste_pousser(h_l(r), ligne);
  }
  return r;
}

/** Number(x.toPrecision(15)) : les 15 chiffres sûrs, la moitié arrondie vers le plus grand (comme JavaScript). */
static double h_quinze_chiffres(double x) {
  if (!isfinite(x) || x == 0) return x;
  char t[64];
  snprintf(t, sizeof t, "%.30e", fabs(x));
  char chiffres[40];
  int k = 0;
  char *e = strchr(t, 'e');
  for (char *c = t; c < e; c++) if (*c >= '0' && *c <= '9') chiffres[k++] = *c;
  int exposant = atoi(e + 1);
  bool monter = chiffres[15] >= '5';
  k = 15;
  if (monter) {
    int i = 14;
    while (i >= 0 && chiffres[i] == '9') chiffres[i--] = '0';
    if (i >= 0) chiffres[i]++;
    else { memmove(chiffres + 1, chiffres, 15); chiffres[0] = '1'; exposant++; }
  }
  char s[64];
  snprintf(s, sizeof s, "%s%c.%.14se%d", x < 0 ? "-" : "", chiffres[0], chiffres + 1, exposant);
  return strtod(s, NULL);
}

static void h_arrondi_matrice(HMatrice m) {
  double plus_grand = 0;
  for (size_t i = 0; i < m.lignes * m.colonnes; i++) if (fabs(m.v[i]) > plus_grand) plus_grand = fabs(m.v[i]);
  for (size_t i = 0; i < m.lignes * m.colonnes; i++) m.v[i] = fabs(m.v[i]) <= plus_grand * 1e-13 ? 0 : h_quinze_chiffres(m.v[i]);
}

static const char *h_s(size_t n) { return n > 1 ? "s" : ""; }

HValeur h_matrice(HValeur valeur) { return h_depuis_matrice(h_matrice_lue("matrice", valeur)); }

HValeur h_produit_matrices(HValeur a, HValeur b) {
  HMatrice x = h_matrice_lue("fois", a), y = h_matrice_lue("fois", b);
  if (x.colonnes != y.lignes) h_erreur("« a fois b » : la première matrice a %zu colonne%s, la seconde %zu ligne%s ; il en faut autant.", x.colonnes, h_s(x.colonnes), y.lignes, h_s(y.lignes));
  HMatrice r = h_matrice_vide(x.lignes, y.colonnes);
  for (size_t i = 0; i < x.lignes; i++) {
    for (size_t j = 0; j < y.colonnes; j++) {
      double somme = 0;
      for (size_t k = 0; k < y.lignes; k++) somme += H_M(x, i, k) * H_M(y, k, j);
      H_M(r, i, j) = somme;
    }
  }
  return h_depuis_matrice(r);
}

static HValeur h_ajout_matrices(const char *mot, HValeur a, HValeur b, double signe) {
  HMatrice x = h_matrice_lue(mot, a), y = h_matrice_lue(mot, b);
  if (x.lignes != y.lignes || x.colonnes != y.colonnes) h_erreur("« %s » réunit deux matrices de même taille ; ici %zu × %zu et %zu × %zu.", mot, x.lignes, x.colonnes, y.lignes, y.colonnes);
  HMatrice r = h_matrice_vide(x.lignes, x.colonnes);
  for (size_t i = 0; i < x.lignes * x.colonnes; i++) r.v[i] = x.v[i] + signe * y.v[i];
  return h_depuis_matrice(r);
}

HValeur h_addition_matrices(HValeur a, HValeur b) { return h_ajout_matrices("+", a, b, 1); }
HValeur h_soustraction_matrices(HValeur a, HValeur b) { return h_ajout_matrices("-", a, b, -1); }

HValeur h_echelle_matrice(HValeur k, HValeur a) {
  double n = h_nombre_lu("*", k);
  HMatrice x = h_matrice_lue("*", a);
  HMatrice r = h_matrice_vide(x.lignes, x.colonnes);
  for (size_t i = 0; i < x.lignes * x.colonnes; i++) r.v[i] = n * x.v[i];
  return h_depuis_matrice(r);
}

HValeur h_transposee(HValeur a) {
  HMatrice x = h_matrice_lue("transposee de", a);
  HMatrice r = h_matrice_vide(x.colonnes, x.lignes);
  for (size_t i = 0; i < x.lignes; i++) for (size_t j = 0; j < x.colonnes; j++) H_M(r, j, i) = H_M(x, i, j);
  return h_depuis_matrice(r);
}

static HMatrice h_matrice_carree(const char *mot, HValeur a) {
  HMatrice x = h_matrice_lue(mot, a);
  if (x.lignes != x.colonnes) h_erreur("« %s » se calcule sur une matrice carrée ; celle-ci a %zu ligne%s et %zu colonne%s.", mot, x.lignes, h_s(x.lignes), x.colonnes, h_s(x.colonnes));
  return x;
}

/** Le déterminant par la méthode de Bareiss (la matrice est changée sur place). */
static double h_bareiss(HMatrice m) {
  size_t n = m.lignes;
  double signe = 1, precedent = 1;
  for (size_t k = 0; k + 1 < n; k++) {
    if (H_M(m, k, k) == 0) {
      size_t r = k + 1;
      while (r < n && H_M(m, r, k) == 0) r++;
      if (r == n) return 0;
      for (size_t j = 0; j < n; j++) { double t = H_M(m, k, j); H_M(m, k, j) = H_M(m, r, j); H_M(m, r, j) = t; }
      signe = -signe;
    }
    for (size_t i = k + 1; i < n; i++) {
      for (size_t j = k + 1; j < n; j++) H_M(m, i, j) = (H_M(m, i, j) * H_M(m, k, k) - H_M(m, i, k) * H_M(m, k, j)) / precedent;
    }
    precedent = H_M(m, k, k);
  }
  double d = signe * H_M(m, n - 1, n - 1);
  return d == 0 ? 0 : h_quinze_chiffres(d);
}

HValeur h_determinant(HValeur a) { return h_nombre_matrice(h_bareiss(h_matrice_carree("determinant de", a))); }

HValeur h_inverse_matrice(HValeur a) {
  HMatrice x = h_matrice_carree("matrice inverse de", a);
  size_t n = x.lignes;
  HMatrice copie = h_matrice_vide(n, n);
  memcpy(copie.v, x.v, n * n * sizeof(double));
  if (h_bareiss(copie) == 0) h_erreur("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
  HMatrice m = h_matrice_vide(n, 2 * n);
  for (size_t i = 0; i < n; i++) {
    for (size_t j = 0; j < n; j++) H_M(m, i, j) = H_M(x, i, j);
    H_M(m, i, n + i) = 1;
  }
  for (size_t k = 0; k < n; k++) {
    size_t pivot = k;
    for (size_t i = k + 1; i < n; i++) if (fabs(H_M(m, i, k)) > fabs(H_M(m, pivot, k))) pivot = i;
    for (size_t j = 0; j < 2 * n; j++) { double t = H_M(m, k, j); H_M(m, k, j) = H_M(m, pivot, j); H_M(m, pivot, j) = t; }
    double p = H_M(m, k, k);
    for (size_t j = 0; j < 2 * n; j++) H_M(m, k, j) /= p;
    for (size_t i = 0; i < n; i++) {
      if (i == k || H_M(m, i, k) == 0) continue;
      double f = H_M(m, i, k);
      for (size_t j = 0; j < 2 * n; j++) H_M(m, i, j) -= f * H_M(m, k, j);
    }
  }
  HMatrice r = h_matrice_vide(n, n);
  for (size_t i = 0; i < n; i++) for (size_t j = 0; j < n; j++) H_M(r, i, j) = H_M(m, i, n + j);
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
  double somme = 0;
  for (size_t i = 0; i < x->nombre; i++) somme += h_nombre_lu("produit scalaire de", x->elements[i]) * h_nombre_lu("produit scalaire de", y->elements[i]);
  return h_nombre_matrice(somme);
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
`;
