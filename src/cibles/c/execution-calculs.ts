/**
 * humalis.c, quatrième partie : les calculs, les comparaisons, les textes, les listes calculées, les ensembles et les
 * fonctions passées comme valeurs. Chaque outil suit l'outil JavaScript de la cible « programme » (même résultat, même
 * message d'erreur).
 */
import { C_STATISTIQUES } from './execution-statistiques.js';
import { C_FOURIER } from './execution-fourier.js';
import { C_EDO } from './execution-edo.js';
import { C_TRI_NUMERIQUE } from './execution-tri-numerique.js';

const C_TRI_GENERIQUE = 'HValeur h_trier_nombres(HValeur liste, bool decroissant) { return h_liste_triee(liste, "trier", h_comparer_nombres, &decroissant); }';

export const calculsC = (triNumerique: boolean) => String.raw`
/* ─── Number() de JavaScript ──────────────────────────────────────────── */

static bool h_espace_js(uint32_t c) {
  return c == 9 || c == 10 || c == 11 || c == 12 || c == 13 || c == 32 || c == 0xA0 || c == 0x1680 || (c >= 0x2000 && c <= 0x200A) || c == 0x2028 || c == 0x2029 || c == 0x202F || c == 0x205F || c == 0x3000 || c == 0xFEFF;
}

/** Les bornes d'un texte sans ses espaces du début et de la fin (comme trim()). */
static void h_bornes_sans_espaces(const char *s, size_t n, size_t *debut, size_t *fin) {
  const unsigned char *u = (const unsigned char *)s;
  size_t i = 0;
  while (i < n) {
    size_t j = i;
    if (!h_espace_js(h_utf8_lire(u, n, &j))) break;
    i = j;
  }
  size_t f = i;
  for (size_t k = i; k < n;) {
    uint32_t c = h_utf8_lire(u, n, &k);
    if (!h_espace_js(c)) f = k;
  }
  *debut = i;
  *fin = f;
}

static double h_texte_en_double(const char *s, size_t n) {
  size_t a, b;
  h_bornes_sans_espaces(s, n, &a, &b);
  if (a == b) return 0;
  char tampon[512];
  size_t m = b - a;
  if (m >= sizeof tampon) return NAN;
  memcpy(tampon, s + a, m);
  tampon[m] = '\0';
  if (strcmp(tampon, "Infinity") == 0 || strcmp(tampon, "+Infinity") == 0) return INFINITY;
  if (strcmp(tampon, "-Infinity") == 0) return -INFINITY;
  if (m > 2 && tampon[0] == '0' && strchr("xXoObB", tampon[1])) {
    int base = tampon[1] == 'x' || tampon[1] == 'X' ? 16 : tampon[1] == 'o' || tampon[1] == 'O' ? 8 : 2;
    double v = 0;
    for (size_t i = 2; i < m; i++) {
      int c = tampon[i];
      int d = c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : 99;
      if (d >= base) return NAN;
      v = v * base + d;
    }
    return v;
  }
  /* Un nombre décimal : [+-] chiffres [. chiffres] [e [+-] chiffres]. */
  size_t i = 0;
  bool chiffres = false;
  if (tampon[i] == '+' || tampon[i] == '-') i++;
  while (tampon[i] >= '0' && tampon[i] <= '9') { i++; chiffres = true; }
  if (tampon[i] == '.') { i++; while (tampon[i] >= '0' && tampon[i] <= '9') { i++; chiffres = true; } }
  if (!chiffres) return NAN;
  if (tampon[i] == 'e' || tampon[i] == 'E') {
    i++;
    if (tampon[i] == '+' || tampon[i] == '-') i++;
    if (!(tampon[i] >= '0' && tampon[i] <= '9')) return NAN;
    while (tampon[i] >= '0' && tampon[i] <= '9') i++;
  }
  if (i != m) return NAN;
  return strtod(tampon, NULL);
}

double h_en_double(HValeur v) {
  switch (v.genre) {
    case H_RIEN: return 0;
    case H_BOOLEEN: return v.v.b ? 1 : 0;
    case H_NOMBRE: return v.v.n;
    case H_ENTIER: return (double)v.v.e;
    case H_TEXTE: return h_texte_en_double(h_t(v)->car, h_t(v)->octets);
    case H_LISTE: {
      HValeur t = h_en_texte(v);
      return h_texte_en_double(h_t(t)->car, h_t(t)->octets);
    }
    default: return NAN;
  }
}

bool h_moins_que(double fois, HValeur limite) { return fois < h_en_double(limite); }
double h_plancher(HValeur v) { return floor(h_en_double(v)); }
double h_plancher_n(double x) { return floor(x); }
static double h_math_round(double x);

double h_entier_n_refuse(double x, const char *ou, int ligne) {
  h_ligne = ligne;
  return h_en_double(h_verifier_entier(h_nombre(x), ou));
}

double h_bornes_n(double x, double min, double max, const char *ou, const char *bornes, int ligne) {
  if (x >= min && x <= max) return x;
  h_ligne = ligne;
  return h_en_double(h_verifier_bornes(h_nombre(x), min, max, ou, bornes));
}

double h_racine_n(double x, int ligne) {
  if (x < 0) { h_ligne = ligne; (void)h_racine(h_nombre(x)); }
  return sqrt(x);
}

double h_reste_n(double a, double b, int ligne) {
  if (b == 0) { h_ligne = ligne; (void)h_reste(h_nombre(a), h_nombre(b)); }
  return fmod(a, b);
}

double h_quotient_n(double a, double b, int ligne) {
  if (b == 0) { h_ligne = ligne; (void)h_quotient(h_nombre(a), h_nombre(b)); }
  return trunc(a / b);
}

double h_arrondi_n(double n, int chiffres) {
  if (!isfinite(n) || n == trunc(n) || chiffres >= 324) return n;
  double absolu = fabs(n), signe = n < 0 ? -1 : 1;
  /* Loin d'une moitié, la multiplication suffit ; sinon, la moitié se juge sur l'écriture courte (1,005 donne 1,01). */
  if (chiffres <= 22) {
    double facteur = pow(10, chiffres), p = absolu * facteur;
    if (p < 1099511627776.0 && fabs(p - floor(p) - 0.5) > 1e-3) {
      double r = h_math_round(p) / facteur;
      return r == 0 ? 0 : signe * r;
    }
  }
  char suite[24], texte[48];
  int exposant;
  int taille = h_chiffres(absolu, suite, &exposant);
  int garde = exposant + chiffres;
  if (garde >= taille) return n;
  if (garde < 0) return 0;
  bool monter = suite[garde] >= '5';
  suite[garde] = 0;
  unsigned long long entier = strtoull(suite, NULL, 10) + (monter ? 1 : 0);
  if (entier == 0) return 0;
  snprintf(texte, sizeof texte, "%llue-%d", entier, chiffres);
  return signe * strtod(texte, NULL);
}

double h_math_n(const char *mot, HFonctionMath f, double x, int ligne) {
  if (!isfinite(x)) { h_ligne = ligne; (void)h_math(mot, f, h_nombre(x)); }
  switch (f) {
    case H_ABS: return fabs(x);
    case H_PLANCHER: return floor(x);
    case H_PLAFOND: return ceil(x);
    case H_SINUS: return h_sinus_exact(x);
    case H_COSINUS: return h_cosinus_exact(x);
    case H_TANGENTE: return h_tangente_exact(x);
    case H_EXP: return h_exp_exact(x);
  }
  return x;
}

double h_puissance_n(double a, double b, int ligne) {
  if (!isfinite(a) || !isfinite(b)) { h_ligne = ligne; return h_en_double(h_puissance(h_nombre(a), h_nombre(b))); }
  return h_puissance_exact(a, b);
}

double h_logarithme_n(double x, int ligne) {
  if (!isfinite(x) || x <= 0) { h_ligne = ligne; (void)h_logarithme(h_nombre(x)); }
  return h_log_exact(x);
}
HValeur h_non_nombre(void) { return h_nombre(NAN); }
HValeur h_infini(int signe) { return h_nombre(signe < 0 ? -INFINITY : INFINITY); }

/* ─── Les valeurs passées à une fonction C, et rendues par elle ───────── */

static const char *h_extrait(HValeur v);

double h_c_double(HValeur v, const char *ou) {
  if (!h_est_nombre(v)) h_erreur("%s attend un nombre ; %s n'en est pas un.", ou, h_extrait(v));
  return h_double(v);
}

int h_c_int(HValeur v, const char *ou) {
  v = h_verifier_entier(v, ou);
  if (v.genre != H_ENTIER || v.v.e < -2147483647 - 1 || v.v.e > 2147483647) h_erreur("%s attend un nombre entier entre -2147483648 et 2147483647 ; %s n'en est pas un.", ou, h_extrait(v));
  return (int)v.v.e;
}

const char *h_c_texte(HValeur v, const char *ou) {
  if (v.genre != H_TEXTE) h_erreur("%s attend un texte ; %s n'en est pas un.", ou, h_extrait(v));
  return h_t(v)->car;
}

bool h_c_booleen(HValeur v, const char *ou) {
  if (v.genre != H_BOOLEEN) h_erreur("%s attend vrai ou faux ; %s n'en est pas un.", ou, h_extrait(v));
  return v.v.b;
}

HValeur h_depuis_c_texte(const char *texte) { return texte ? h_texte_utf8(texte, strlen(texte)) : H_RIEN_V; }

/* ─── Les quatre opérations ───────────────────────────────────────────── */

static bool h_vers_texte(HValeur v) { return v.genre == H_TEXTE || v.genre == H_LISTE || v.genre == H_DICO || v.genre == H_FONCTION; }

HValeur h_plus(HValeur a, HValeur b) {
  if (h_vers_texte(a) || h_vers_texte(b)) {
    HValeur morceaux[2] = { h_en_texte(a), h_en_texte(b) };
    return h_assembler(2, morceaux);
  }
  int64_t r;
  if (a.genre == H_ENTIER && b.genre == H_ENTIER && !__builtin_add_overflow(a.v.e, b.v.e, &r)) return h_entier(r);
  return h_nombre(h_en_double(a) + h_en_double(b));
}

HValeur h_moins(HValeur a, HValeur b) {
  int64_t r;
  if (a.genre == H_ENTIER && b.genre == H_ENTIER && !__builtin_sub_overflow(a.v.e, b.v.e, &r)) return h_entier(r);
  return h_nombre(h_en_double(a) - h_en_double(b));
}

HValeur h_fois(HValeur a, HValeur b) {
  int64_t r;
  if (a.genre == H_ENTIER && b.genre == H_ENTIER && !__builtin_mul_overflow(a.v.e, b.v.e, &r) && !(r == 0 && (a.v.e < 0 || b.v.e < 0))) return h_entier(r);
  return h_nombre(h_en_double(a) * h_en_double(b));
}

HValeur h_divise(HValeur a, HValeur b) { return h_nombre(h_en_double(a) / h_en_double(b)); }

/* ─── Les comparaisons ────────────────────────────────────────────────── */

bool h_egal(HValeur a, HValeur b) {
  if (h_est_nombre(a) && h_est_nombre(b)) {
    if (a.genre == H_ENTIER && b.genre == H_ENTIER) return a.v.e == b.v.e;
    return h_double(a) == h_double(b);
  }
  if (a.genre != b.genre) return false;
  switch (a.genre) {
    case H_RIEN: return true;
    case H_BOOLEEN: return a.v.b == b.v.b;
    case H_TEXTE: return h_textes_egaux(h_t(a), h_t(b));
    case H_DECIMAL: return h_comparer_decimaux(a, b).v.e == 0;
    case H_OCTETS: return h_comparer_octets(a, b).v.e == 0;
    case H_LISTE: {
      if (a.v.o == b.v.o) return true;
      HListe *la = (HListe *)a.v.o, *lb = (HListe *)b.v.o;
      if (la->nombre != lb->nombre) return false;
      for (size_t i = 0; i < la->nombre; i++) {
        if (!h_egal(la->elements[i], lb->elements[i])) return false;
      }
      return true;
    }
    case H_DICO: {
      if (a.v.o == b.v.o) return true;
      HDico *da = (HDico *)a.v.o, *db = (HDico *)b.v.o;
      if (da->nombre != db->nombre) return false;
      for (size_t i = 0; i < da->nombre; i++) {
        long pos = h_dico_chercher(db, da->cles[i]->car, da->cles[i]->octets);
        if (pos < 0 || !h_egal(da->valeurs[i], db->valeurs[pos])) return false;
      }
      return true;
    }
    default: return a.v.o == b.v.o;
  }
}

/** includes() : comme « === », mais NaN se trouve lui-même. */
static bool h_meme_valeur(HValeur a, HValeur b) {
  if (h_est_nombre(a) && h_est_nombre(b) && isnan(h_double(a)) && isnan(h_double(b))) return true;
  return h_egal(a, b);
}

static int h_ordre(HValeur a, HValeur b, bool *defini) {
  *defini = true;
  if (a.genre == H_TEXTE && b.genre == H_TEXTE) return h_comparer_utf16(a, b);
  if (a.genre == H_DECIMAL && b.genre == H_DECIMAL) return (int)h_comparer_decimaux(a, b).v.e;
  double x = h_en_double(a), y = h_en_double(b);
  if (isnan(x) || isnan(y)) { *defini = false; return 0; }
  return x < y ? -1 : x > y ? 1 : 0;
}

bool h_inferieur(HValeur a, HValeur b) { bool d; int o = h_ordre(a, b, &d); return d && o < 0; }
bool h_superieur(HValeur a, HValeur b) { bool d; int o = h_ordre(a, b, &d); return d && o > 0; }
bool h_inferieur_ou_egal(HValeur a, HValeur b) { bool d; int o = h_ordre(a, b, &d); return d && o <= 0; }
bool h_superieur_ou_egal(HValeur a, HValeur b) { bool d; int o = h_ordre(a, b, &d); return d && o >= 0; }

bool h_est_vrai(HValeur v) { return v.genre == H_BOOLEEN && v.v.b; }
bool h_est_faux(HValeur v) { return v.genre == H_BOOLEEN && !v.v.b; }

bool h_verite(HValeur v) {
  switch (v.genre) {
    case H_RIEN: return false;
    case H_BOOLEEN: return v.v.b;
    case H_NOMBRE: return v.v.n != 0 && !isnan(v.v.n);
    case H_ENTIER: return v.v.e != 0;
    case H_TEXTE: return h_t(v)->octets > 0;
    default: return true;
  }
}
bool h_est_rien(HValeur v) { return v.genre == H_RIEN; }

bool h_est_vide(HValeur v) {
  if (v.genre == H_TEXTE) return h_t(v)->octets == 0;
  if (v.genre == H_LISTE) return h_l(v)->nombre == 0;
  return true;
}

static bool h_texte_contient(HValeur texte, HValeur cherche) {
  HValeur c = h_en_texte(cherche);
  HTexte *t = h_t(texte), *k = h_t(c);
  if (k->octets == 0) return true;
  if (k->octets > t->octets) return false;
  for (size_t i = 0; i + k->octets <= t->octets; i++) if (memcmp(t->car + i, k->car, k->octets) == 0) return true;
  return false;
}

bool h_contient(HValeur dans, HValeur cherche) {
  if (dans.genre == H_TEXTE) return h_texte_contient(dans, cherche);
  if (dans.genre == H_LISTE) {
    HListe *l = h_l(dans);
    for (size_t i = 0; i < l->nombre; i++) if (h_meme_valeur(l->elements[i], cherche)) return true;
  }
  return false;
}

bool h_dans(HValeur cherche, HValeur dans) { return h_contient(dans, cherche); }

bool h_commence_par(HValeur texte, HValeur debut) {
  if (texte.genre != H_TEXTE) return false;
  HValeur d = h_en_texte(debut);
  return h_t(d)->octets <= h_t(texte)->octets && memcmp(h_t(texte)->car, h_t(d)->car, h_t(d)->octets) == 0;
}

bool h_finit_par(HValeur texte, HValeur fin) {
  if (texte.genre != H_TEXTE) return false;
  HValeur f = h_en_texte(fin);
  size_t n = h_t(texte)->octets, m = h_t(f)->octets;
  return m <= n && memcmp(h_t(texte)->car + n - m, h_t(f)->car, m) == 0;
}

/* ─── Les textes ──────────────────────────────────────────────────────── */

static HValeur h_json(HValeur v, bool trier);

/** Une valeur dans un message d'erreur : un texte tel quel, sinon en JSON ; coupée au-delà de 40. */
static const char *h_extrait(HValeur v) {
  HValeur t = v.genre == H_TEXTE ? v : h_json(v, false);
  HTexte *x = h_t(t);
  if (x->unites <= 40) return x->car;
  const unsigned char *s = (const unsigned char *)x->car;
  size_t i = 0, u = 0;
  while (i < x->octets) {
    size_t j = i;
    uint32_t c = h_utf8_lire(s, x->octets, &j);
    size_t w = c >= 0x10000 ? 2 : 1;
    if (u + w > 39) break;
    u += w;
    i = j;
  }
  char *r = h_bloc(i + 4);
  memcpy(r, x->car, i);
  memcpy(r + i, "…", 4);
  return r;
}

/** Les caractères (points de code) d'un texte, avec leur place en octets. */
static size_t h_points(HValeur t, size_t **places) {
  const unsigned char *s = (const unsigned char *)h_t(t)->car;
  size_t n = h_t(t)->octets, k = 0;
  size_t *p = h_bloc((n + 1) * sizeof *p);
  for (size_t i = 0; i < n;) { p[k++] = i; h_utf8_lire(s, n, &i); }
  p[k] = n;
  *places = p;
  return k;
}

static HValeur h_ou_vide(HValeur v) { return v.genre == H_RIEN ? h_texte("") : h_en_texte(v); }

HValeur h_longueur(HValeur v) {
  size_t *p;
  return h_entier((int64_t)h_points(h_en_texte(v), &p));
}

HValeur h_nombre_de(HValeur v) {
  if (v.genre == H_LISTE) return h_entier((int64_t)h_l(v)->nombre);
  if (v.genre == H_TEXTE) return h_entier((int64_t)h_t(v)->unites);
  if (v.genre == H_OCTETS) return h_entier((int64_t)h_o(v)->nombre);
  if (v.genre == H_RIEN) h_erreur("« length » ne se lit pas sur rien : la valeur est vide. Vérifiez-la avant avec « si … est different de rien : ».");
  return H_RIEN_V;
}

HValeur h_initiales(HValeur v) {
  HValeur t = h_ou_vide(v);
  const unsigned char *s = (const unsigned char *)h_t(t)->car;
  size_t n = h_t(t)->octets;
  HEcrit e;
  h_ecrit_debut(&e, 16);
  int mots = 0;
  bool dans_mot = false;
  for (size_t i = 0; i < n && mots < 2;) {
    size_t avant = i;
    uint32_t c = h_utf8_lire(s, n, &i);
    if (h_espace_js(c)) { dans_mot = false; continue; }
    if (!dans_mot) {
      dans_mot = true;
      mots++;
      h_ecrit(&e, (const char *)s + avant, i - avant);
    }
  }
  return h_majuscules(h_ecrit_fin(&e));
}

HValeur h_avec_majuscule(HValeur v) {
  if (v.genre == H_RIEN || (v.genre == H_TEXTE && h_t(v)->octets == 0)) return h_texte("");
  HValeur t = h_en_texte(v);
  size_t i = 0;
  h_utf8_lire((const unsigned char *)h_t(t)->car, h_t(t)->octets, &i);
  HValeur morceaux[2] = { h_majuscules(h_texte_n(h_t(t)->car, i)), h_texte_n(h_t(t)->car + i, h_t(t)->octets - i) };
  return h_assembler(2, morceaux);
}

HValeur h_parcourir(HValeur v) {
  if (v.genre == H_LISTE) return v;
  if (v.genre == H_TEXTE) return h_decouper(v, h_texte(""));
  if (v.genre == H_RIEN) h_erreur("« pour chaque » ne parcourt pas rien : la valeur est vide. Vérifiez-la avant avec « si … est different de rien : ».");
  h_erreur("« pour chaque » parcourt une liste ; %s n'en est pas une.", h_extrait(v));
}

HValeur h_remplacer(HValeur cherche, HValeur par, HValeur dans) {
  if (dans.genre != H_TEXTE) h_erreur("« remplacer … dans » change un texte ; %s n'en est pas un.", h_extrait(dans));
  HValeur c = h_en_texte(cherche), p = h_en_texte(par);
  HTexte *t = h_t(dans), *k = h_t(c), *r = h_t(p);
  HEcrit e;
  h_ecrit_debut(&e, t->octets + 16);
  /* Le remplaçant, avec les motifs « $$ », « $& », « $ suivi de l’accent grave » et « $' » de replaceAll. */
  #define H_REMPLACANT(debut, fin) do { \
    for (size_t q = 0; q < r->octets; q++) { \
      if (r->car[q] == '$' && q + 1 < r->octets) { \
        char s2 = r->car[q + 1]; \
        if (s2 == '$') { h_ecrit_c(&e, "$"); q++; continue; } \
        if (s2 == '&') { h_ecrit(&e, t->car + (debut), (fin) - (debut)); q++; continue; } \
        if (s2 == '\x60') { h_ecrit(&e, t->car, (debut)); q++; continue; } \
        if (s2 == '\'') { h_ecrit(&e, t->car + (fin), t->octets - (fin)); q++; continue; } \
      } \
      h_ecrit(&e, &r->car[q], 1); \
    } \
  } while (0)
  if (k->octets == 0) {
    size_t *places;
    size_t m = h_points(dans, &places);
    for (size_t i = 0; i <= m; i++) {
      H_REMPLACANT(places[i], places[i]);
      if (i < m) h_ecrit(&e, t->car + places[i], places[i + 1] - places[i]);
    }
    return h_ecrit_fin(&e);
  }
  size_t i = 0;
  while (i < t->octets) {
    if (i + k->octets <= t->octets && memcmp(t->car + i, k->car, k->octets) == 0) {
      H_REMPLACANT(i, i + k->octets);
      i += k->octets;
    } else {
      h_ecrit(&e, t->car + i, 1);
      i++;
    }
  }
  #undef H_REMPLACANT
  return h_ecrit_fin(&e);
}

HValeur h_decouper(HValeur texte, HValeur separateur) {
  HValeur t = h_ou_vide(texte), s = h_ou_vide(separateur);
  HTexte *x = h_t(t), *k = h_t(s);
  HValeur l = h_liste_vide(8);
  if (k->octets == 0) {
    size_t *places;
    size_t m = h_points(t, &places);
    for (size_t i = 0; i < m; i++) h_liste_pousser(h_l(l), h_texte_n(x->car + places[i], places[i + 1] - places[i]));
    return l;
  }
  size_t debut = 0;
  for (size_t i = 0; i + k->octets <= x->octets;) {
    if (memcmp(x->car + i, k->car, k->octets) == 0) {
      h_liste_pousser(h_l(l), h_texte_n(x->car + debut, i - debut));
      i += k->octets;
      debut = i;
    } else i++;
  }
  h_liste_pousser(h_l(l), h_texte_n(x->car + debut, x->octets - debut));
  return l;
}

HValeur h_joindre(HValeur liste, HValeur separateur) {
  if (liste.genre != H_LISTE) h_erreur("« joindre … avec » joint une liste ; %s n'en est pas une.", h_extrait(liste));
  HValeur s = h_ou_vide(separateur);
  HListe *l = h_l(liste);
  HEcrit e;
  h_ecrit_debut(&e, 64);
  for (size_t i = 0; i < l->nombre; i++) {
    if (i) h_ecrit_texte(&e, s);
    HValeur v = l->elements[i];
    if (v.genre == H_RIEN) continue;
    if (v.genre == H_LISTE || v.genre == H_DICO) h_ecrit_texte(&e, h_json(v, false));
    else h_ecrit_js(&e, v, false);
  }
  return h_ecrit_fin(&e);
}

HValeur h_caracteres(HValeur texte, HValeur debut, HValeur fin, bool seul) {
  HValeur t = h_ou_vide(texte);
  size_t *places;
  size_t m = h_points(t, &places);
  HValeur bornes[2] = { debut, fin };
  char a[40], b[40];
  h_nombre_ecrit(h_est_nombre(debut) ? debut : h_nombre(NAN), a);
  if (!seul) h_nombre_ecrit(h_est_nombre(fin) ? fin : h_nombre(NAN), b);
  for (int k = 0; k < (seul ? 1 : 2); k++) {
    double p = h_est_nombre(bornes[k]) ? h_double(bornes[k]) : NAN;
    bool entier = isfinite(p) && p == trunc(p);
    if (!entier || p < 1 || p > (double)m) {
      char mot[100];
      if (seul) snprintf(mot, sizeof mot, "caractere %s", a);
      else snprintf(mot, sizeof mot, "caracteres %s a %s", a, b);
      if (!entier) h_erreur("« %s de … » : la position est un nombre entier.", mot);
      if (m == 0) h_erreur("« %s de … » : le texte est vide.", mot);
      h_erreur("« %s de … » : le texte a %zu caractère%s, de la position 1 à %zu.", mot, m, m > 1 ? "s" : "", m);
    }
  }
  size_t i = (size_t)h_double(debut) - 1;
  size_t j = seul ? i + 1 : (size_t)h_double(fin);
  if (j < i) j = i;
  return h_texte_n(h_t(t)->car + places[i], places[j] - places[i]);
}

HValeur h_place(HValeur cherche, HValeur texte) {
  HValeur t = h_ou_vide(texte), c = h_ou_vide(cherche);
  HTexte *x = h_t(t), *k = h_t(c);
  for (size_t i = 0; i + k->octets <= x->octets; i++) {
    if (memcmp(x->car + i, k->car, k->octets) == 0) {
      size_t points = 0;
      for (size_t j = 0; j < i; j++) if (((unsigned char)x->car[j] & 0xC0) != 0x80) points++;
      return h_entier((int64_t)points + 1);
    }
  }
  return h_entier(0);
}

HValeur h_sans_espaces(HValeur texte) {
  HValeur t = h_ou_vide(texte);
  size_t a, b;
  h_bornes_sans_espaces(h_t(t)->car, h_t(t)->octets, &a, &b);
  if (a == 0 && b == h_t(t)->octets) return t;
  return h_texte_n(h_t(t)->car + a, b - a);
}

HValeur h_en_nombre(HValeur texte) {
  if (h_est_nombre(texte)) return texte;
  if (texte.genre == H_DECIMAL) return h_nombre(h_decimal_en_double(texte));
  HValeur t = h_ou_vide(texte);
  HTexte *x = h_t(t);
  size_t a, b;
  h_bornes_sans_espaces(x->car, x->octets, &a, &b);
  HEcrit e;
  h_ecrit_debut(&e, x->octets + 1);
  bool virgule = false;
  const unsigned char *s = (const unsigned char *)x->car;
  for (size_t i = a; i < b;) {
    size_t avant = i;
    uint32_t c = h_utf8_lire(s, b, &i);
    if (h_espace_js(c)) continue;
    if (c == ',' && !virgule) { virgule = true; h_ecrit_c(&e, "."); continue; }
    h_ecrit(&e, x->car + avant, i - avant);
  }
  double n = e.n == 0 ? NAN : h_texte_en_double((char *)e.bloc->memoire, e.n);
  if (!isfinite(n)) h_erreur("« en nombre de » : « %s » n'est pas un nombre.", h_extrait(t));
  return h_nombre(n);
}

/* ─── Les nombres ─────────────────────────────────────────────────────── */

static double h_math_round(double x) {
  if (!isfinite(x) || x == trunc(x)) return x;
  double r = floor(x);
  return x - r >= 0.5 ? r + 1 : r;
}

HValeur h_arrondi(HValeur v, int chiffres) {
  return h_nombre(h_arrondi_n(h_en_double(v), chiffres));
}

static uint64_t h_graine_hasard = 0;

static double h_aleatoire(void) {
  if (h_graine_hasard == 0) {
    struct timespec ts;
    timespec_get(&ts, TIME_UTC);
    h_graine_hasard = (uint64_t)ts.tv_sec ^ ((uint64_t)ts.tv_nsec << 20) ^ (uint64_t)(uintptr_t)&h_graine_hasard;
    if (h_graine_hasard == 0) h_graine_hasard = 1;
  }
  /* xorshift64* : des tirages uniformes dans [0, 1). */
  h_graine_hasard ^= h_graine_hasard >> 12;
  h_graine_hasard ^= h_graine_hasard << 25;
  h_graine_hasard ^= h_graine_hasard >> 27;
  return (double)((h_graine_hasard * 2685821657736338717ULL) >> 11) / 9007199254740992.0;
}

HValeur h_hasard(HValeur minimum, HValeur maximum) {
  double a = h_en_double(minimum), b = h_en_double(maximum);
  return h_nombre(a + floor(h_aleatoire() * (b - a + 1)));
}

static double h_nombre_lu(const char *mot, HValeur v) {
  double n = h_est_nombre(v) ? h_double(v) : h_en_double(v);
  if (!isfinite(n)) h_erreur("« %s » calcule avec un nombre ; %s n'en est pas un.", mot, h_extrait(v));
  return n;
}

/** « hasard entre 1 et 6 avec la graine 42 » : mulberry32, la même suite sur chaque cible. */
typedef struct { uint32_t cle, etat; } HGraine;
static HGraine h_graines[64];
static size_t h_graines_nombre = 0;

HValeur h_hasard_graine(HValeur minimum, HValeur maximum, HValeur graine) {
  double bas = h_math_round(h_nombre_lu("hasard entre", minimum));
  double haut = h_math_round(h_nombre_lu("hasard entre … et", maximum));
  double g = trunc(h_nombre_lu("avec la graine", graine));
  uint32_t cle = (uint32_t)(int64_t)fmod(g, 4294967296.0);
  size_t i = 0;
  while (i < h_graines_nombre && h_graines[i].cle != cle) i++;
  if (i == h_graines_nombre) {
    if (h_graines_nombre == 64) i = 63;
    else h_graines_nombre++;
    h_graines[i].cle = cle;
    h_graines[i].etat = cle;
  }
  uint32_t etat = h_graines[i].etat + 0x6d2b79f5u;
  h_graines[i].etat = etat;
  uint32_t t = etat;
  t = (t ^ (t >> 15)) * (t | 1u);
  t ^= t + (t ^ (t >> 7)) * (t | 61u);
  double tirage = (double)(t ^ (t >> 14)) / 4294967296.0;
  return h_nombre(haut < bas ? bas : bas + floor(tirage * (haut - bas + 1)));
}

HValeur h_racine(HValeur v) {
  double n = h_en_double(v);
  if (n < 0) {
    char e[40];
    h_nombre_ecrit(h_est_nombre(v) ? v : h_nombre(n), e);
    h_erreur("« racine de %s » : un nombre négatif n'a pas de racine.", e);
  }
  return h_nombre(sqrt(n));
}

static bool h_zero(HValeur v) { return (v.genre == H_ENTIER && v.v.e == 0) || (v.genre == H_NOMBRE && v.v.n == 0); }

HValeur h_reste(HValeur a, HValeur b) {
  if (h_zero(b)) { char e[40]; h_nombre_ecrit(h_est_nombre(a) ? a : h_nombre(h_en_double(a)), e); h_erreur("« reste de %s par 0 » : on ne divise pas par zéro.", e); }
  if (a.genre == H_ENTIER && b.genre == H_ENTIER && !(b.v.e == -1)) {
    int64_t r = a.v.e % b.v.e;
    if (!(r == 0 && a.v.e < 0)) return h_entier(r);
  }
  return h_nombre(fmod(h_en_double(a), h_en_double(b)));
}

HValeur h_quotient(HValeur a, HValeur b) {
  if (h_zero(b)) { char e[40]; h_nombre_ecrit(h_est_nombre(a) ? a : h_nombre(h_en_double(a)), e); h_erreur("« quotient de %s par 0 » : on ne divise pas par zéro.", e); }
  if (a.genre == H_ENTIER && b.genre == H_ENTIER && !(b.v.e == -1 && a.v.e == INT64_MIN)) {
    int64_t q = a.v.e / b.v.e;
    if (!(q == 0 && ((a.v.e < 0) != (b.v.e < 0)) && a.v.e != 0)) return h_entier(q);
  }
  return h_nombre(trunc(h_en_double(a) / h_en_double(b)));
}

HValeur h_puissance(HValeur a, HValeur b) {
  double x = h_nombre_lu("puissance de", a), y = h_nombre_lu("puissance de … par", b);
  return h_nombre(h_puissance_exact(x, y));
}

HValeur h_math(const char *mot, HFonctionMath f, HValeur v) {
  double x = h_nombre_lu(mot, v);
  switch (f) {
    case H_ABS: return h_nombre(fabs(x));
    case H_PLANCHER: return h_nombre(floor(x));
    case H_PLAFOND: return h_nombre(ceil(x));
    case H_SINUS: return h_nombre(h_sinus_exact(x));
    case H_COSINUS: return h_nombre(h_cosinus_exact(x));
    case H_TANGENTE: return h_nombre(h_tangente_exact(x));
    case H_EXP: return h_nombre(h_exp_exact(x));
  }
  return h_nombre(x);
}

HValeur h_compteur(double n) { return fabs(n) < 9007199254740992.0 && n == trunc(n) ? h_entier((int64_t)n) : h_nombre(n); }

HValeur h_logarithme(HValeur v) {
  double x = h_nombre_lu("logarithme de", v);
  if (x <= 0) h_erreur("« logarithme de » se calcule sur un nombre plus grand que 0 ; %s ne l'est pas.", h_extrait(v));
  return h_nombre(h_log_exact(x));
}

HValeur h_pi(void) { return h_nombre(3.141592653589793); }

/* ─── Les nombres du matériel (niveau 2 de l'embarqué) : des entiers de 32 bits sans signe ── */

static uint32_t h_mot_binaire(const char *mot, HValeur v) {
  double x = h_est_nombre(v) ? h_double(v) : NAN;
  if (!(x >= 0 && x <= 4294967295.0 && x == floor(x))) h_erreur("« %s » calcule sur des nombres entiers de 0 à 4294967295 ; %s n'en est pas un.", mot, h_extrait(v));
  return (uint32_t)x;
}

static unsigned h_rang_binaire(HValeur v) {
  double x = h_est_nombre(v) ? h_double(v) : NAN;
  if (!(x >= 0 && x <= 31 && x == floor(x))) h_erreur("un décalage va de 0 à 31 bits ; %s n'y est pas.", h_extrait(v));
  return (unsigned)x;
}

HValeur h_et_binaire(HValeur a, HValeur b) { return h_entier((int64_t)(h_mot_binaire("et binaire", a) & h_mot_binaire("et binaire", b))); }
HValeur h_ou_binaire(HValeur a, HValeur b) { return h_entier((int64_t)(h_mot_binaire("ou binaire", a) | h_mot_binaire("ou binaire", b))); }
HValeur h_ou_exclusif(HValeur a, HValeur b) { return h_entier((int64_t)(h_mot_binaire("ou exclusif", a) ^ h_mot_binaire("ou exclusif", b))); }
HValeur h_non_binaire(HValeur a) { return h_entier((int64_t)(uint32_t)~h_mot_binaire("non binaire", a)); }
HValeur h_decalage_gauche(HValeur a, HValeur n) {
  uint32_t x = h_mot_binaire("decale de", a);
  return h_entier((int64_t)(uint32_t)(x << h_rang_binaire(n)));
}
HValeur h_decalage_droite(HValeur a, HValeur n) {
  uint32_t x = h_mot_binaire("decale de", a);
  return h_entier((int64_t)(x >> h_rang_binaire(n)));
}
HValeur h_bit(HValeur a, HValeur n) {
  uint32_t x = h_mot_binaire("bit … de", a);
  return h_booleen(((x >> h_rang_binaire(n)) & 1u) != 0);
}

/** « entier de brut 1 a 2, poids fort d'abord[, signe] » : de 1 à 6 octets assemblés en un entier. */
HValeur h_entier_de_octets(HValeur liste, HValeur debut, HValeur fin, HValeur fort, HValeur signe) {
  /* De vrais octets (octets de …, lire les octets du fichier) : lus directement, sans les recopier en liste (une
     recopie de tous les octets à chaque appel rendait la lecture d'un fichier quadratique). */
  bool brut = liste.genre == H_OCTETS;
  if (!brut && liste.genre != H_LISTE) h_erreur("« entier de » lit une liste d'octets ; %s n'en est pas une.", h_extrait(liste));
  size_t taille = brut ? h_o(liste)->nombre : h_l(liste)->nombre;
  double d = h_est_nombre(debut) ? h_double(debut) : NAN, f = h_est_nombre(fin) ? h_double(fin) : NAN;
  if (!(d == floor(d) && f == floor(f) && d >= 1 && f >= d && f <= (double)taille && f - d <= 5)) {
    char de[48], a[48];
    snprintf(de, sizeof de, "%s", h_extrait(debut));
    snprintf(a, sizeof a, "%s", h_extrait(fin));
    h_erreur("« entier de » prend de 1 à 6 octets de la liste (positions 1 à %zu) ; %s a %s n'y est pas.", taille, de, a);
  }
  size_t premier = (size_t)d - 1, nombre = (size_t)(f - d) + 1;
  bool poids_fort = h_verite(fort);
  double n = 0;
  if (brut) {
    const unsigned char *o = h_o(liste)->donnees;
    for (size_t k = 0; k < nombre; k++) n = n * 256 + o[poids_fort ? premier + k : premier + nombre - 1 - k];
    if (h_verite(signe) && n >= ldexp(1.0, (int)(8 * nombre - 1))) n -= ldexp(1.0, (int)(8 * nombre));
    return h_entier((int64_t)n);
  }
  HListe *l = h_l(liste);
  for (size_t k = 0; k < nombre; k++) {
    HValeur o = l->elements[poids_fort ? premier + k : premier + nombre - 1 - k];
    double x = h_est_nombre(o) ? h_double(o) : NAN;
    if (!(x >= 0 && x <= 255 && x == floor(x))) h_erreur("« entier de » assemble des octets (de 0 à 255) ; %s n'en est pas un.", h_extrait(o));
    n = n * 256 + x;
  }
  if (h_verite(signe) && n >= ldexp(1.0, (int)(8 * nombre - 1))) n -= ldexp(1.0, (int)(8 * nombre));
  return h_entier((int64_t)n);
}

/* ─── Les listes calculées ────────────────────────────────────────────── */

static HListe *h_liste_lue(HValeur v, const char *mot) {
  if (v.genre != H_LISTE) {
    if (v.genre == H_RIEN) h_erreur("« %s » ne se lit pas sur rien : la valeur est vide. Vérifiez-la avant avec « si … est different de rien : ».", mot);
    h_erreur("« %s » lit une liste ou un ensemble ; %s n'en est pas un.", mot, h_extrait(v));
  }
  return h_l(v);
}

HValeur h_intervalle(HValeur debut, HValeur fin) {
  double d = floor(h_en_double(debut)), f = floor(h_en_double(fin));
  double n = f - d + 1;
  if (!(n > 0)) n = 0;
  if (n > 10000) n = 10000;
  HValeur l = h_liste_vide((size_t)n);
  for (size_t i = 0; i < (size_t)n; i++) {
    double x = d + (double)i;
    h_liste_pousser(h_l(l), fabs(x) < 9007199254740992.0 ? h_entier((int64_t)x) : h_nombre(x));
  }
  return l;
}

HValeur h_liste_repetee(HValeur nombre, HValeur valeur) {
  double n = h_est_nombre(nombre) ? h_double(nombre) : NAN;
  if (!(isfinite(n) && n == trunc(n) && n >= 0)) {
    char e[64];
    if (h_est_nombre(nombre)) h_nombre_ecrit(nombre, e); else snprintf(e, sizeof e, "%s", h_t(h_en_texte(nombre))->car);
    h_erreur("« liste de %s fois … » : le nombre d'éléments est un entier, zéro ou plus.", e);
  }
  HValeur l = h_liste_vide((size_t)n);
  for (size_t i = 0; i < (size_t)n; i++) h_liste_pousser(h_l(l), valeur);
  return l;
}

HValeur h_premier(HValeur liste) {
  if (liste.genre == H_LISTE) return h_l(liste)->nombre ? h_prise(h_l(liste)->elements[0]) : H_RIEN_V;
  if (liste.genre == H_TEXTE) {
    size_t *p;
    size_t m = h_points(liste, &p);
    return m ? h_texte_n(h_t(liste)->car, p[1]) : H_RIEN_V;
  }
  return H_RIEN_V;
}

HValeur h_premiers(HValeur nombre, HValeur liste) {
  HListe *l = h_liste_lue(liste, "les … premiers de");
  double n = trunc(h_en_double(nombre));
  if (isnan(n)) n = 0;
  if (n < 0) n = (double)l->nombre + n;
  if (n < 0) n = 0;
  if (n > (double)l->nombre) n = (double)l->nombre;
  return h_liste((size_t)n, l->elements);
}

HValeur h_somme(HValeur liste) {
  HListe *l = h_liste_lue(liste, "somme de");
  HValeur s = h_entier(0);
  for (size_t i = 0; i < l->nombre; i++) s = h_plus(s, l->elements[i]);
  return s;
}

HValeur h_moyenne(HValeur liste) {
  HListe *l = h_liste_lue(liste, "moyenne de");
  if (l->nombre == 0) return h_entier(0);
  return h_divise(h_somme(liste), h_entier((int64_t)l->nombre));
}

static HValeur h_extreme(HValeur liste, const char *mot, int sens) {
  HListe *l = h_liste_lue(liste, mot);
  if (l->nombre == 0) return h_entier(0);
  double r = sens < 0 ? INFINITY : -INFINITY;
  for (size_t i = 0; i < l->nombre; i++) {
    double x = h_en_double(l->elements[i]);
    if (isnan(x)) return h_nombre(NAN);
    if (sens < 0 ? x < r : x > r) r = x;
  }
  return h_nombre(r);
}

HValeur h_minimum(HValeur liste) { return h_extreme(liste, "minimum de", -1); }
HValeur h_maximum(HValeur liste) { return h_extreme(liste, "maximum de", 1); }

HValeur h_plus_grande_de(HValeur liste) {
  if (liste.genre != H_LISTE) h_erreur("« la plus grande de » attend une liste.");
  HListe *l = h_l(liste);
  if (l->nombre == 0) h_erreur("« la plus grande de » : la liste est vide.");
  HValeur meilleure = l->elements[0];
  double max = -INFINITY;
  for (size_t i = 0; i < l->nombre; i++) {
    HValeur el = l->elements[i];
    double s = -INFINITY;
    if (h_est_nombre(el)) s = h_double(el);
    else if (el.genre == H_DICO) {
      HValeur surf = h_champ(el, "surface");
      if (h_est_nombre(surf)) s = h_double(surf);
    }
    if (i == 0 || s > max) { max = s; meilleure = el; }
  }
  h_garder(meilleure);
  return h_temporaire(meilleure);
}

HValeur h_agregat_decimal(HValeur liste, HValeur operation) {
  const char *nom = h_t(h_en_texte(operation))->car;
  HListe *l = h_liste_lue(liste, nom);
  if (l->nombre == 0) return h_decimal((HDecimal){0});
  bool min = strcmp(nom, "minimum") == 0;
  if (min || strcmp(nom, "maximum") == 0) {
    HValeur resultat = l->elements[0];
    for (size_t i = 1; i < l->nombre; i++) {
      int ordre = (int)h_comparer_decimaux(l->elements[i], resultat).v.e;
      if (min ? ordre < 0 : ordre > 0) resultat = l->elements[i];
    }
    return h_prise(resultat);
  }
  HDecimal somme = {0};
  for (size_t i = 0; i < l->nombre; i++) somme = h_decimal_somme(somme, h_decimal_lu(l->elements[i]));
  if (strcmp(nom, "moyenne") != 0) return h_decimal_arrondir(somme);
  HDecimal effectif = {0};
  for (size_t n = l->nombre; n > 0; n /= 10) effectif.chiffres[effectif.longueur++] = (unsigned char)(n % 10);
  return h_decimal_diviser(somme, effectif, H_ECHELLE_DIVISION);
}

/* ─── Trier (un tri stable, comme celui de JavaScript) ────────────────── */

typedef int (*HComparer)(HValeur a, HValeur b, const void *contexte);

static void h_trier_valeurs(HValeur *v, size_t n, HComparer comparer, const void *contexte) {
  if (n < 2) return;
  HValeur *aide = h_bloc(n * sizeof *aide);
  for (size_t largeur = 1; largeur < n; largeur *= 2) {
    for (size_t g = 0; g < n; g += 2 * largeur) {
      size_t m = g + largeur < n ? g + largeur : n, d = g + 2 * largeur < n ? g + 2 * largeur : n;
      size_t i = g, j = m, k = g;
      while (i < m && j < d) aide[k++] = comparer(v[j], v[i], contexte) < 0 ? v[j++] : v[i++];
      while (i < m) aide[k++] = v[i++];
      while (j < d) aide[k++] = v[j++];
    }
    memcpy(v, aide, n * sizeof *v);
  }
}

static int h_comparer_nombres(HValeur a, HValeur b, const void *c) {
  bool decroissant = *(const bool *)c;
  double x = h_en_double(a), y = h_en_double(b);
  if (isnan(x) || isnan(y)) return isnan(x) - isnan(y);
  int o = x < y ? -1 : x > y ? 1 : 0;
  return decroissant ? -o : o;
}

static int h_tri_decimaux(HValeur a, HValeur b, const void *c) {
  int ordre = (int)h_comparer_decimaux(a, b).v.e;
  return *(const bool *)c ? -ordre : ordre;
}

static int h_comparer_textes(HValeur a, HValeur b, const void *c) {
  bool decroissant = *(const bool *)c;
  int o = h_comparer_fr(h_en_texte(a), h_en_texte(b));
  return decroissant ? -o : o;
}

static HValeur h_liste_triee(HValeur liste, const char *mot, HComparer comparer, const void *contexte) {
  HListe *l = h_liste_lue(liste, mot);
  HValeur r = h_liste(l->nombre, l->elements);
  h_trier_valeurs(h_l(r)->elements, h_l(r)->nombre, comparer, contexte);
  return r;
}

${triNumerique ? C_TRI_NUMERIQUE : C_TRI_GENERIQUE}
HValeur h_trier_decimaux(HValeur liste, bool decroissant) { return h_liste_triee(liste, "trier", h_tri_decimaux, &decroissant); }
HValeur h_trier_textes(HValeur liste, bool decroissant) { return h_liste_triee(liste, "trier", h_comparer_textes, &decroissant); }

typedef struct { const char *champ; bool textes, decroissant; } HTriChamp;

static int h_comparer_champ(HValeur a, HValeur b, const void *c) {
  const HTriChamp *t = c;
  HValeur x = h_champ(a, t->champ), y = h_champ(b, t->champ);
  return t->textes ? h_comparer_textes(x, y, &t->decroissant) : h_comparer_nombres(x, y, &t->decroissant);
}

HValeur h_trier_par(HValeur liste, const char *champ, bool textes, bool decroissant) {
  HTriChamp t = { champ, textes, decroissant };
  return h_liste_triee(liste, "trier … par", h_comparer_champ, &t);
}

HValeur h_grouper(HValeur liste, const char *champ) {
  HListe *l = h_liste_lue(liste, "grouper … par");
  HValeur groupes = h_liste_vide(4);
  for (size_t i = 0; i < l->nombre; i++) {
    HValeur nom = h_champ(l->elements[i], champ);
    HListe *g = h_l(groupes);
    size_t k = 0;
    while (k < g->nombre && !h_egal(h_champ(g->elements[k], "nom"), nom)) k++;
    if (k == g->nombre) {
      HChamp champs[2] = { { "nom", nom }, { "elements", h_liste(1, &l->elements[i]) } };
      h_liste_pousser(g, h_fiche(2, champs));
    } else {
      HDico *d = h_d(g->elements[k]);
      long e = h_dico_chercher(d, "elements", 8);
      h_liste_pousser(h_l(d->valeurs[e]), l->elements[i]);
    }
  }
  return groupes;
}

HValeur h_filtrer_dont(HValeur liste, HDont test, const HValeur *captures) {
  HListe *l = h_liste_lue(liste, "dont");
  HValeur r = h_liste_vide(4);
  for (size_t i = 0; i < l->nombre; i++) {
    size_t m = h_zone();
    bool garde = test(l->elements[i], captures);
    h_zone_liberer(m);
    if (garde) h_liste_pousser(h_l(r), l->elements[i]);
  }
  return r;
}

HValeur h_premier_dont(HValeur liste, HDont test, const HValeur *captures) {
  HListe *l = h_liste_lue(liste, "premier de … dont");
  for (size_t i = 0; i < l->nombre; i++) {
    size_t m = h_zone();
    bool garde = test(l->elements[i], captures);
    h_zone_liberer(m);
    if (garde) return h_prise(l->elements[i]);
  }
  return H_RIEN_V;
}

/* ─── Les ensembles ───────────────────────────────────────────────────── */

/** Deux valeurs égales pour un ensemble : comparées en JSON (les fiches et les listes aussi). */
static HValeur h_cle_ensemble(HValeur v) {
  const char *genre = v.genre == H_TEXTE ? "string:" : h_est_nombre(v) ? "number:" : v.genre == H_BOOLEEN ? "boolean:" : v.genre == H_RIEN ? "object:" : "o:";
  HValeur morceaux[2] = { h_texte(genre), v.genre == H_LISTE || v.genre == H_DICO ? h_json(v, false) : h_en_texte(v) };
  return h_assembler(2, morceaux);
}

static HValeur h_sans_doublons(HListe *l) {
  HValeur vus = h_dico_vide(l->nombre);
  HValeur r = h_liste_vide(l->nombre);
  for (size_t i = 0; i < l->nombre; i++) {
    size_t m = h_zone();
    HValeur cle = h_cle_ensemble(l->elements[i]);
    if (h_dico_chercher(h_d(vus), h_t(cle)->car, h_t(cle)->octets) < 0) {
      h_dico_poser(h_d(vus), h_t(cle), H_RIEN_V);
      h_liste_pousser(h_l(r), l->elements[i]);
    }
    h_zone_liberer(m);
  }
  return r;
}

HValeur h_ensemble_de(HValeur liste, const char *mot) { return h_sans_doublons(h_liste_lue(liste, mot)); }

void h_ajouter_unique(HValeur *liste, HValeur valeur) {
  HListe *l = h_liste_lue(*liste, "ajouter … a …");
  HValeur cle = h_cle_ensemble(valeur);
  for (size_t i = 0; i < l->nombre; i++) if (h_textes_egaux(h_t(h_cle_ensemble(l->elements[i])), h_t(cle))) return;
  h_ajouter(liste, valeur);
}

HValeur h_union(HValeur a, HValeur b) {
  HListe *x = h_liste_lue(a, "union de"), *y = h_liste_lue(b, "union de … et");
  HValeur tout = h_liste(x->nombre, x->elements);
  for (size_t i = 0; i < y->nombre; i++) h_liste_pousser(h_l(tout), y->elements[i]);
  return h_sans_doublons(h_l(tout));
}

static HValeur h_filtrer_par_ensemble(const char *mot, const char *mot_et, HValeur a, HValeur b, bool garder) {
  HListe *y = h_liste_lue(b, mot_et);
  HValeur dans = h_dico_vide(y->nombre);
  for (size_t i = 0; i < y->nombre; i++) h_dico_poser(h_d(dans), h_t(h_cle_ensemble(y->elements[i])), H_RIEN_V);
  HListe *x = h_liste_lue(a, mot);
  HValeur r = h_liste_vide(x->nombre);
  for (size_t i = 0; i < x->nombre; i++) {
    HValeur cle = h_cle_ensemble(x->elements[i]);
    if ((h_dico_chercher(h_d(dans), h_t(cle)->car, h_t(cle)->octets) >= 0) == garder) h_liste_pousser(h_l(r), x->elements[i]);
  }
  return h_sans_doublons(h_l(r));
}

HValeur h_intersection(HValeur a, HValeur b) { return h_filtrer_par_ensemble("intersection de", "intersection de … et", a, b, true); }
HValeur h_difference(HValeur a, HValeur b) { return h_filtrer_par_ensemble("difference de", "difference de … et", a, b, false); }

HValeur h_inverse(HValeur v) {
  if (v.genre == H_TEXTE) {
    size_t *p;
    size_t m = h_points(v, &p);
    HEcrit e;
    h_ecrit_debut(&e, h_t(v)->octets + 1);
    for (size_t i = m; i > 0; i--) h_ecrit(&e, h_t(v)->car + p[i - 1], p[i] - p[i - 1]);
    return h_ecrit_fin(&e);
  }
  HListe *l = h_liste_lue(v, "inverse de");
  HValeur r = h_liste_vide(l->nombre);
  for (size_t i = l->nombre; i > 0; i--) h_liste_pousser(h_l(r), l->elements[i - 1]);
  return r;
}

HValeur h_tranche(HValeur liste, HValeur debut, HValeur fin) {
  HListe *l = h_liste_lue(liste, "elements … a … de");
  double d = h_nombre_lu("elements … a … de", debut), f = h_nombre_lu("elements … a … de", fin);
  if (d != trunc(d) || f != trunc(f) || d < 1 || f < d - 1 || f > (double)l->nombre) {
    char a[40], b[40];
    h_nombre_js(d, a);
    h_nombre_js(f, b);
    h_erreur("« elements %s a %s de … » : la liste a %zu élément%s, de la position 1 à %zu.", a, b, l->nombre, l->nombre > 1 ? "s" : "", l->nombre);
  }
  return h_liste((size_t)(f - d + 1), l->elements + (size_t)d - 1);
}

static double *h_nombres_lus(const char *mot, HValeur liste, size_t *n) {
  HListe *l = h_liste_lue(liste, mot);
  double *x = h_bloc((l->nombre + 1) * sizeof *x);
  for (size_t i = 0; i < l->nombre; i++) x[i] = h_nombre_lu(mot, l->elements[i]);
  if (l->nombre == 0) h_erreur("« %s » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.", mot);
  *n = l->nombre;
  return x;
}

static int h_ordre_double(const void *a, const void *b) {
  double x = *(const double *)a, y = *(const double *)b;
  return x < y ? -1 : x > y;
}

HValeur h_mediane(HValeur liste) {
  size_t n;
  double *x = h_nombres_lus("mediane de", liste, &n);
  qsort(x, n, sizeof *x, h_ordre_double);
  return h_nombre(n % 2 ? x[n / 2] : (x[n / 2 - 1] + x[n / 2]) / 2);
}

HValeur h_ecart_type(HValeur liste) {
  size_t n;
  double *x = h_nombres_lus("ecart type de", liste, &n);
  double somme = 0, ecarts = 0;
  for (size_t i = 0; i < n; i++) somme += x[i];
  double moyenne = somme / (double)n;
  for (size_t i = 0; i < n; i++) ecarts += (x[i] - moyenne) * (x[i] - moyenne);
  return h_nombre(sqrt(ecarts / (double)n));
}

/* ─── Les fonctions passées comme valeurs ─────────────────────────────── */

HValeur h_fonction(HCode code, const char *nom, size_t captures, const HValeur *valeurs) {
  HFonction *f = h_allouer(sizeof *f + captures * sizeof(HValeur));
  H_NAISSANCE();
  f->tete.references = 1;
  f->tete.genre = H_FONCTION;
  f->code = code;
  f->nom = nom;
  f->captures = captures;
  for (size_t i = 0; i < captures; i++) { h_garder(valeurs[i]); f->valeurs[i] = valeurs[i]; }
  return h_temporaire(h_objet(&f->tete));
}

HValeur h_appeler(const char *nom, HValeur fonction, int nombre, const HValeur *valeurs) {
  if (fonction.genre != H_FONCTION) h_erreur("« %s(…) » : « %s » n'est pas une fonction (%s).", nom, nom, h_extrait(fonction));
  HFonction *f = (HFonction *)fonction.v.o;
  return f->code(f->valeurs, nombre, valeurs);
}

static HListe *h_parcours(const char *mot, HValeur liste, HValeur fonction) {
  if (liste.genre != H_LISTE) h_erreur("« %s … avec » parcourt une liste ; %s n'en est pas une.", mot, h_extrait(liste));
  if (fonction.genre != H_FONCTION) h_erreur("« %s … avec » attend une fonction ; %s n'en est pas une.", mot, h_extrait(fonction));
  return h_l(liste);
}

static HValeur h_appel_seul(HValeur fonction, int nombre, const HValeur *valeurs) {
  HFonction *f = (HFonction *)fonction.v.o;
  return f->code(f->valeurs, nombre, valeurs);
}

HValeur h_transformer(HValeur liste, HValeur fonction) {
  HListe *l = h_parcours("transformer", liste, fonction);
  HValeur r = h_liste_vide(l->nombre);
  for (size_t i = 0; i < l->nombre; i++) {
    size_t m = h_zone();
    h_liste_pousser(h_l(r), h_appel_seul(fonction, 1, &l->elements[i]));
    h_zone_liberer(m);
  }
  return r;
}

HValeur h_filtrer(HValeur liste, HValeur fonction) {
  HListe *l = h_parcours("filtrer", liste, fonction);
  HValeur r = h_liste_vide(4);
  for (size_t i = 0; i < l->nombre; i++) {
    size_t m = h_zone();
    HValeur garde = h_appel_seul(fonction, 1, &l->elements[i]);
    if (garde.genre != H_BOOLEEN) h_erreur("« filtrer … avec » garde les éléments pour lesquels la fonction rend vrai ou faux ; elle a rendu %s.", h_extrait(garde));
    h_zone_liberer(m);
    if (garde.v.b) h_liste_pousser(h_l(r), l->elements[i]);
  }
  return r;
}

typedef struct { HValeur *cles; bool nombres, decroissant; } HTriCles;

static int h_comparer_rangs(HValeur a, HValeur b, const void *c) {
  const HTriCles *t = c;
  int64_t i = a.v.e, j = b.v.e;
  HValeur x = t->cles[i], y = t->cles[j];
  int o = t->nombres ? (h_double(x) < h_double(y) ? -1 : h_double(x) > h_double(y) ? 1 : 0) : h_comparer_fr(x, y);
  if (t->decroissant) o = -o;
  return o;
}

HValeur h_trier_avec(HValeur liste, HValeur fonction, bool decroissant) {
  HListe *l = h_parcours("trier", liste, fonction);
  HValeur cles = h_liste_vide(l->nombre);
  for (size_t i = 0; i < l->nombre; i++) {
    size_t m = h_zone();
    h_liste_pousser(h_l(cles), h_appel_seul(fonction, 1, &l->elements[i]));
    h_zone_liberer(m);
  }
  HListe *k = h_l(cles);
  bool nombres = true, textes = true;
  for (size_t i = 0; i < k->nombre; i++) {
    if (!h_est_nombre(k->elements[i])) nombres = false;
    if (k->elements[i].genre != H_TEXTE) textes = false;
  }
  if (!nombres && !textes) {
    for (size_t i = 0; i < k->nombre; i++) {
      if (!h_est_nombre(k->elements[i]) && k->elements[i].genre != H_TEXTE) h_erreur("« trier … avec » trie selon des nombres ou des textes, tous du même genre ; la fonction a rendu %s.", h_extrait(k->elements[i]));
    }
    h_erreur("« trier … avec » trie selon des nombres ou des textes, tous du même genre ; la fonction a rendu des nombres et des textes mêlés.");
  }
  HValeur *rangs = h_bloc((l->nombre + 1) * sizeof *rangs);
  for (size_t i = 0; i < l->nombre; i++) rangs[i] = h_entier((int64_t)i);
  HTriCles t = { k->elements, nombres, decroissant };
  h_trier_valeurs(rangs, l->nombre, h_comparer_rangs, &t);
  HValeur r = h_liste_vide(l->nombre);
  for (size_t i = 0; i < l->nombre; i++) h_liste_pousser(h_l(r), l->elements[rangs[i].v.e]);
  return r;
}

HValeur h_cumuler(HValeur liste, HValeur fonction, HValeur depart) {
  HListe *l = h_parcours("cumuler", liste, fonction);
  size_t marque = h_cases_nombre;
  HValeur *cumul = h_parametre(depart);
  for (size_t i = 0; i < l->nombre; i++) {
    size_t m = h_zone();
    HValeur valeurs[2] = { *cumul, l->elements[i] };
    h_changer(cumul, h_appel_seul(fonction, 2, valeurs));
    h_zone_liberer(m);
  }
  HValeur r = h_prise(*cumul);
  h_variables_liberer(marque);
  return r;
}
` + C_STATISTIQUES + C_FOURIER + C_EDO;
