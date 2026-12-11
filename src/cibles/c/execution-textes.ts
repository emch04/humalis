/**
 * humalis.c, deuxième partie : l'UTF-8, l'écriture des nombres (comme JavaScript, et au format français), String(),
 * l'ordre des textes, les majuscules et les minuscules.
 */
export const C_TEXTES = String.raw`
/* ─── L'UTF-8 ─────────────────────────────────────────────────────────── */

/** Le caractère qui commence en s[*i] (et avance *i) ; une suite invalide donne U+FFFD. */
static uint32_t h_utf8_lire(const unsigned char *s, size_t n, size_t *i) {
  unsigned char c = s[*i];
  if (c < 0x80) { (*i)++; return c; }
  int suite = c >= 0xF0 && c <= 0xF4 ? 3 : c >= 0xE0 && c <= 0xEF ? 2 : c >= 0xC2 && c < 0xE0 ? 1 : -1;
  if (suite < 0) { (*i)++; return 0xFFFD; }
  uint32_t cp = c & (0x3F >> suite);
  size_t j = *i + 1;
  for (int k = 0; k < suite; k++, j++) {
    if (j >= n || (s[j] & 0xC0) != 0x80) { *i = j; return 0xFFFD; }
    unsigned char d = s[j];
    if (k == 0 && ((c == 0xE0 && d < 0xA0) || (c == 0xED && d > 0x9F) || (c == 0xF0 && d < 0x90) || (c == 0xF4 && d > 0x8F))) { *i = j; return 0xFFFD; }
    cp = (cp << 6) | (d & 0x3F);
  }
  *i = j;
  return cp;
}

static size_t h_utf8_ecrire(uint32_t cp, char *sortie) {
  if (cp < 0x80) { sortie[0] = (char)cp; return 1; }
  if (cp < 0x800) { sortie[0] = (char)(0xC0 | (cp >> 6)); sortie[1] = (char)(0x80 | (cp & 0x3F)); return 2; }
  if (cp < 0x10000) { sortie[0] = (char)(0xE0 | (cp >> 12)); sortie[1] = (char)(0x80 | ((cp >> 6) & 0x3F)); sortie[2] = (char)(0x80 | (cp & 0x3F)); return 3; }
  sortie[0] = (char)(0xF0 | (cp >> 18)); sortie[1] = (char)(0x80 | ((cp >> 12) & 0x3F)); sortie[2] = (char)(0x80 | ((cp >> 6) & 0x3F)); sortie[3] = (char)(0x80 | (cp & 0x3F));
  return 4;
}

/** La longueur en unités UTF-16, comme « length » en JavaScript. */
static size_t h_unites_utf16(const char *s, size_t n) {
  size_t u = 0;
  for (size_t i = 0; i < n; i++) {
    unsigned char c = (unsigned char)s[i];
    if ((c & 0xC0) != 0x80) u += c >= 0xF0 ? 2 : 1;
  }
  return u;
}

/* ─── Écrire un texte morceau par morceau ─────────────────────────────── */

typedef struct { HBloc *bloc; size_t n, capacite; } HEcrit;

static void h_ecrit_debut(HEcrit *e, size_t capacite) {
  e->capacite = capacite < 32 ? 32 : capacite;
  e->n = 0;
  (void)h_bloc(e->capacite);
  e->bloc = (HBloc *)h_zone_objets[h_zone_nombre - 1];
}

static void h_ecrit(HEcrit *e, const char *octets, size_t n) {
  if (e->n + n + 1 > e->capacite) {
    while (e->n + n + 1 > e->capacite) e->capacite *= 2;
    e->bloc->memoire = h_agrandir(e->bloc->memoire, e->capacite);
  }
  memcpy((char *)e->bloc->memoire + e->n, octets, n);
  e->n += n;
}

static void h_ecrit_c(HEcrit *e, const char *s) { h_ecrit(e, s, strlen(s)); }
static void h_ecrit_car(HEcrit *e, uint32_t cp) {
  char b[4];
  h_ecrit(e, b, h_utf8_ecrire(cp, b));
}
static void h_ecrit_texte(HEcrit *e, HValeur t) { h_ecrit(e, h_t(t)->car, h_t(t)->octets); }
static HValeur h_ecrit_fin(HEcrit *e) { return h_texte_n((char *)e->bloc->memoire, e->n); }

static bool h_utf8_valide(const unsigned char *s, size_t n) {
  for (size_t i = 0; i < n;) {
    size_t avant = i;
    uint32_t cp = h_utf8_lire(s, n, &i);
    if (cp == 0xFFFD && !(i - avant == 3 && s[avant] == 0xEF && s[avant + 1] == 0xBF && s[avant + 2] == 0xBD)) return false;
  }
  return true;
}

/** Un texte venu de l'extérieur (arguments, fichiers) : une suite d'octets invalide devient U+FFFD. */
static HValeur h_texte_utf8(const char *octets, size_t n) {
  const unsigned char *s = (const unsigned char *)octets;
  if (h_utf8_valide(s, n)) return h_texte_n(octets, n);
  HEcrit e;
  h_ecrit_debut(&e, n + 16);
  for (size_t i = 0; i < n;) h_ecrit_car(&e, h_utf8_lire(s, n, &i));
  return h_ecrit_fin(&e);
}

/* ─── Les nombres, écrits comme JavaScript ────────────────────────────── */

/** Les chiffres les plus courts qui redonnent x (x > 0, fini) : x = 0,chiffres × 10^exposant. */
static int h_chiffres(double x, char *chiffres, int *exposant) {
  char tampon[40];
  for (int p = 1; p <= 17; p++) {
    snprintf(tampon, sizeof tampon, "%.*e", p - 1, x);
    double relu = strtod(tampon, NULL);
    if (relu == x) break;
    /* Au bas d'une puissance de 2 (ex. 2^-24), l'arrondi au pair tombe sous x alors que le chiffre suivant relit x. */
    char *ep = strchr(tampon, 'e');
    if (relu < x && ep && ep > tampon && ep[-1] >= '0' && ep[-1] < '9') {
      ep[-1]++;
      if (strtod(tampon, NULL) == x) break;
      ep[-1]--;
    }
  }
  int k = 0;
  char *e = strchr(tampon, 'e');
  for (char *c = tampon; c < e; c++) if (*c >= '0' && *c <= '9') chiffres[k++] = *c;
  while (k > 1 && chiffres[k - 1] == '0') k--;
  chiffres[k] = '\0';
  *exposant = atoi(e + 1) + 1;
  return k;
}

/** Number.prototype.toString de JavaScript. */
static void h_nombre_js(double x, char *sortie) {
  if (isnan(x)) { strcpy(sortie, "NaN"); return; }
  if (x == 0) { strcpy(sortie, "0"); return; }
  if (isinf(x)) { strcpy(sortie, x < 0 ? "-Infinity" : "Infinity"); return; }
  char *o = sortie;
  if (x < 0) { *o++ = '-'; x = -x; }
  char d[24];
  int n;
  int k = h_chiffres(x, d, &n);
  if (k <= n && n <= 21) {
    memcpy(o, d, (size_t)k); o += k;
    for (int i = k; i < n; i++) *o++ = '0';
  } else if (0 < n && n <= 21) {
    memcpy(o, d, (size_t)n); o += n;
    *o++ = '.';
    memcpy(o, d + n, (size_t)(k - n)); o += k - n;
  } else if (-6 < n && n <= 0) {
    *o++ = '0'; *o++ = '.';
    for (int i = 0; i < -n; i++) *o++ = '0';
    memcpy(o, d, (size_t)k); o += k;
  } else {
    *o++ = d[0];
    if (k > 1) { *o++ = '.'; memcpy(o, d + 1, (size_t)(k - 1)); o += k - 1; }
    o += sprintf(o, "e%c%d", n - 1 < 0 ? '-' : '+', abs(n - 1));
  }
  *o = '\0';
}

static void h_entier_js(int64_t e, char *sortie) {
  if (e > 9007199254740992LL || e < -9007199254740992LL) h_nombre_js((double)e, sortie);
  else sprintf(sortie, "%lld", (long long)e);
}

/** Le texte d'un nombre (entier ou non), comme JavaScript. */
static void h_nombre_ecrit(HValeur v, char *sortie) {
  if (v.genre == H_ENTIER) h_entier_js(v.v.e, sortie);
  else h_nombre_js(v.v.n, sortie);
}

/** toLocaleString('fr-FR') : groupes de trois chiffres (espace fine insécable), virgule, arrondi au plus proche. */
static void h_nombre_fr(double x, int min_decimales, int max_decimales, const char *groupe, HEcrit *e) {
  if (isnan(x)) { h_ecrit_c(e, "NaN"); return; }
  /* Un nombre qui s'affiche zéro à cette précision s'écrit « 0 », jamais « -0 ». */
  if (isfinite(x) && fabs(x) < 0.5 * pow(10, -max_decimales)) x = 0;
  if (signbit(x)) h_ecrit_c(e, "-");
  if (isinf(x)) { h_ecrit_c(e, "∞"); return; }
  x = fabs(x);
  /* Les chiffres exacts (les plus courts), puis l'arrondi décimal : la moitié s'éloigne de zéro. */
  char d[24];
  int n = 0, k = 0;
  if (x == 0) { strcpy(d, "0"); k = 1; n = 1; }
  else k = h_chiffres(x, d, &n);
  /* entier[], fraction[] : la partie entière et toute la partie décimale. */
  char chiffres[400];
  int debut = n > 0 ? 0 : 1 - n;  /* des zéros devant quand x < 1 */
  int total = 0;
  if (n <= 0) { chiffres[total++] = '0'; for (int i = 0; i < -n; i++) chiffres[total++] = '0'; }
  for (int i = 0; i < k; i++) chiffres[total++] = d[i];
  for (int i = k; i < n; i++) chiffres[total++] = '0';
  int entiers = n > 0 ? n : 1;
  (void)debut;
  int garde = entiers + max_decimales;
  if (total > garde) {
    bool monter = chiffres[garde] >= '5';
    total = garde;
    if (monter) {
      int i = total - 1;
      while (i >= 0 && chiffres[i] == '9') chiffres[i--] = '0';
      if (i >= 0) chiffres[i]++;
      else {
        memmove(chiffres + 1, chiffres, (size_t)total);
        chiffres[0] = '1';
        total++;
        entiers++;
      }
    }
  }
  while (total < entiers + min_decimales) chiffres[total++] = '0';
  int decimales = total - entiers;
  while (decimales > min_decimales && chiffres[entiers + decimales - 1] == '0') decimales--;
  for (int i = 0; i < entiers; i++) {
    if (i > 0 && (entiers - i) % 3 == 0) h_ecrit_c(e, groupe);
    h_ecrit(e, &chiffres[i], 1);
  }
  if (decimales > 0) {
    h_ecrit_c(e, ",");
    h_ecrit(e, &chiffres[entiers], (size_t)decimales);
  }
}

#define H_ESPACE_FINE "\xE2\x80\xAF"
#define H_ESPACE_INSECABLE "\xC2\xA0"

/* ─── String() de JavaScript ──────────────────────────────────────────── */

static void h_ecrit_octets_texte(HEcrit *e, HValeur v, const char *separateur);

static void h_ecrit_js(HEcrit *e, HValeur v, bool dans_liste) {
  char nombre[40];
  switch (v.genre) {
    case H_RIEN: if (!dans_liste) h_ecrit_c(e, "null"); break;
    case H_BOOLEEN: h_ecrit_c(e, v.v.b ? "true" : "false"); break;
    case H_NOMBRE: case H_ENTIER: h_nombre_ecrit(v, nombre); h_ecrit_c(e, nombre); break;
    case H_TEXTE: h_ecrit_texte(e, v); break;
    case H_DECIMAL: h_ecrit_texte(e, h_formater_decimal(v, H_RIEN_V)); break;
    case H_OCTETS: h_ecrit_octets_texte(e, v, ","); break;
    case H_LISTE: {
      HListe *l = h_l(v);
      for (size_t i = 0; i < l->nombre; i++) {
        if (i) h_ecrit_c(e, ",");
        h_ecrit_js(e, l->elements[i], true);
      }
      break;
    }
    /* H_FORME : une fiche à forme fixe est convertie en fiche avant d'arriver ici (programme.c). */
    case H_DICO: case H_XML: case H_CANAL: case H_TACHE: case H_FORME: h_ecrit_c(e, "[object Object]"); break;
    case H_EXTERNE: {
      HObjetExterne *ext = (HObjetExterne *)v.v.o;
      if (ext && ext->sorte == H_EXTERNE_FORMULE && ext->en_texte) h_ecrit_texte(e, ext->en_texte(v.v.o));
      else h_ecrit_c(e, "[object Object]");
      break;
    }
    case H_SUITE: h_ecrit_c(e, "[object Generator]"); break;
    case H_FONCTION: h_ecrit_c(e, "function () { [native code] }"); break;
  }
}

HValeur h_en_texte(HValeur v) {
  if (v.genre == H_TEXTE) return v;
  HEcrit e;
  h_ecrit_debut(&e, 32);
  if (v.genre == H_OCTETS) h_ecrit_octets_texte(&e, v, ", ");
  else h_ecrit_js(&e, v, false);
  return h_ecrit_fin(&e);
}

HValeur h_texte_calcul(HValeur v) { return v.genre == H_RIEN ? h_texte("") : h_en_texte(v); }

HValeur h_texte_booleen(HValeur v) { return v.genre == H_BOOLEEN ? h_texte(v.v.b ? "vrai" : "faux") : h_en_texte(v); }

HValeur h_texte_liste(HValeur v) {
  if (v.genre != H_LISTE) return h_en_texte(v);
  HEcrit e;
  h_ecrit_debut(&e, 64);
  HListe *l = h_l(v);
  for (size_t i = 0; i < l->nombre; i++) {
    if (i) h_ecrit_c(&e, ", ");
    h_ecrit_js(&e, l->elements[i], true);
  }
  return h_ecrit_fin(&e);
}

HValeur h_assembler(size_t nombre, const HValeur *morceaux) {
  size_t octets = 0;
  for (size_t i = 0; i < nombre; i++) octets += h_t(morceaux[i])->octets;
  HEcrit e;
  h_ecrit_debut(&e, octets + 1);
  for (size_t i = 0; i < nombre; i++) h_ecrit_texte(&e, morceaux[i]);
  return h_ecrit_fin(&e);
}

/* ─── Le format français ──────────────────────────────────────────────── */

HValeur h_formater_nombre(HValeur v) {
  if (!h_est_nombre(v)) return h_texte("");
  HEcrit e;
  h_ecrit_debut(&e, 32);
  h_nombre_fr(h_double(v), 0, 3, H_ESPACE_FINE, &e);
  return h_ecrit_fin(&e);
}

HValeur h_formater_argent(HValeur v, const char *devise) {
  if (!h_est_nombre(v)) return h_texte("");
  double x = h_double(v);
  HEcrit e;
  h_ecrit_debut(&e, 32);
  if (strcmp(devise, "EUR") == 0) {
    h_nombre_fr(x, 2, 2, H_ESPACE_FINE, &e);
    h_ecrit_c(&e, H_ESPACE_INSECABLE "€");
  } else if (strcmp(devise, "USD") == 0) {
    int d = isfinite(x) && x == trunc(x) ? 0 : 2;
    h_nombre_fr(x, d, 2, H_ESPACE_INSECABLE, &e);
    h_ecrit_c(&e, " $");
  } else {
    h_nombre_fr(x, 0, 3, H_ESPACE_FINE, &e);
    h_ecrit_c(&e, " FC");
  }
  return h_ecrit_fin(&e);
}

HValeur h_formater_taille(HValeur v, const char *unite) {
  if (!h_est_nombre(v)) return h_texte("");
  double x = h_double(v) / (strcmp(unite, "Mo") == 0 ? 1048576.0 : 1024.0);
  HEcrit e;
  h_ecrit_debut(&e, 32);
  h_nombre_fr(x, 0, 1, H_ESPACE_FINE, &e);
  h_ecrit_c(&e, " ");
  h_ecrit_c(&e, unite);
  return h_ecrit_fin(&e);
}

static bool h_finit(const char *mot, const char *fin) {
  size_t a = strlen(mot), b = strlen(fin);
  return a >= b && memcmp(mot + a - b, fin, b) == 0;
}

HValeur h_accorder(HValeur v, const char *mot) {
  if (!h_est_nombre(v)) return h_texte("");
  double x = h_double(v);
  HEcrit e;
  h_ecrit_debut(&e, 32);
  h_nombre_fr(x, 0, 3, H_ESPACE_FINE, &e);
  h_ecrit_c(&e, " ");
  if (fabs(x) < 2 || h_finit(mot, "s") || h_finit(mot, "x") || h_finit(mot, "z")) h_ecrit_c(&e, mot);
  else if (h_finit(mot, "al")) { h_ecrit(&e, mot, strlen(mot) - 2); h_ecrit_c(&e, "aux"); }
  else if (h_finit(mot, "eau") || h_finit(mot, "au") || h_finit(mot, "eu")) { h_ecrit_c(&e, mot); h_ecrit_c(&e, "x"); }
  else { h_ecrit_c(&e, mot); h_ecrit_c(&e, "s"); }
  return h_ecrit_fin(&e);
}

/* ─── L'ordre des textes ──────────────────────────────────────────────── */

/** L'ordre de JavaScript (« < » sur deux textes) : par unités UTF-16. */
static int h_comparer_utf16(HValeur a, HValeur b) {
  const unsigned char *x = (const unsigned char *)h_t(a)->car, *y = (const unsigned char *)h_t(b)->car;
  size_t n = h_t(a)->octets, m = h_t(b)->octets, i = 0, j = 0;
  while (i < n && j < m) {
    uint32_t p = h_utf8_lire(x, n, &i), q = h_utf8_lire(y, m, &j);
    if (p == q) continue;
    /* Au-delà de U+FFFF, JavaScript compare la première moitié (D800 à DBFF). */
    uint32_t pp = p >= 0x10000 ? 0xD800 + ((p - 0x10000) >> 10) : p;
    uint32_t qq = q >= 0x10000 ? 0xD800 + ((q - 0x10000) >> 10) : q;
    if (pp != qq) return pp < qq ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return (i < n) - (j < m);
}

/** La lettre de base, l'accent et la casse d'un caractère latin (pour l'ordre du français). */
static void h_decomposer(uint32_t cp, uint32_t *base, uint32_t *accent, int *casse) {
  static const char latin1[] = "AAAAAAACEEEEIIIIDNOOOOO*OUUUUYTsaaaaaaaceeeeiiiidnooooo/ouuuuyty";
  *accent = 0;
  *casse = 0;
  *base = cp;
  if (cp >= 'A' && cp <= 'Z') { *base = cp + 32; *casse = 1; return; }
  if (cp >= 0xC0 && cp <= 0xFF && cp != 0xD7 && cp != 0xF7) {
    char b = latin1[cp - 0xC0];
    *casse = b >= 'A' && b <= 'Z';
    *base = (uint32_t)(*casse ? b + 32 : b);
    *accent = cp;
    if (cp == 0xC6 || cp == 0xE6) { *base = 'a'; *accent = 0xE6; }
    if (cp == 0xDF) { *base = 's'; *accent = 0xDF; *casse = 0; }
    return;
  }
  if (cp >= 0x100 && cp <= 0x17F) {
    static const char latin_a[] = "AaAaAaCcCcCcCcDdDdEeEeEeEeEeGgGgGgGgHhHhIiIiIiIiIiJjJjKkkLlLlLlLlLlNnNnNnnNnOoOoOoOoRrRrRrSsSsSsSsTtTtTtUuUuUuUuUuUuWwYyYZzZzZzs";
    char b = latin_a[cp - 0x100];
    *casse = b >= 'A' && b <= 'Z';
    *base = (uint32_t)(*casse ? b + 32 : b);
    *accent = cp;
  }
}

/** localeCompare(…, 'fr') : d'abord les lettres sans accent ni casse, puis les accents, puis les minuscules avant. */
static int h_comparer_fr(HValeur a, HValeur b) {
  const unsigned char *x = (const unsigned char *)h_t(a)->car, *y = (const unsigned char *)h_t(b)->car;
  size_t n = h_t(a)->octets, m = h_t(b)->octets;
  for (int niveau = 0; niveau < 3; niveau++) {
    size_t i = 0, j = 0;
    while (i < n && j < m) {
      uint32_t p = h_utf8_lire(x, n, &i), q = h_utf8_lire(y, m, &j);
      uint32_t bp, bq, ap, aq;
      int cp_, cq;
      h_decomposer(p, &bp, &ap, &cp_);
      h_decomposer(q, &bq, &aq, &cq);
      uint32_t vp, vq;
      if (niveau == 0) {
        /* Les espaces et la ponctuation, puis les chiffres, puis les lettres. */
        vp = bp < 0x80 && !((bp >= '0' && bp <= '9') || (bp >= 'a' && bp <= 'z')) ? bp : bp <= '9' && bp >= '0' ? 0x1000 + bp : bp <= 'z' && bp >= 'a' ? 0x2000 + bp : 0x3000 + bp;
        vq = bq < 0x80 && !((bq >= '0' && bq <= '9') || (bq >= 'a' && bq <= 'z')) ? bq : bq <= '9' && bq >= '0' ? 0x1000 + bq : bq <= 'z' && bq >= 'a' ? 0x2000 + bq : 0x3000 + bq;
      } else if (niveau == 1) { vp = ap; vq = aq; }
      else { vp = (uint32_t)cp_; vq = (uint32_t)cq; }
      if (vp != vq) return vp < vq ? -1 : 1;
    }
    if (niveau == 0 && ((i < n) || (j < m))) return (i < n) - (j < m);
  }
  return 0;
}

/* ─── Majuscules et minuscules ────────────────────────────────────────── */

static uint32_t h_en_minuscule(uint32_t c) {
  if (c >= 'A' && c <= 'Z') return c + 32;
  if (c < 0x80) return c;
  if ((c >= 0xC0 && c <= 0xDE && c != 0xD7)) return c + 32;
  if (c == 0x178) return 0xFF;
  if (c >= 0x100 && c <= 0x137) return c | 1;
  if (c >= 0x139 && c <= 0x148) return (c & 1) ? c + 1 : c;
  if (c >= 0x14A && c <= 0x177) return c | 1;
  if (c >= 0x179 && c <= 0x17E) return (c & 1) ? c + 1 : c;
  if (c >= 0x391 && c <= 0x3AB && c != 0x3A2) return c + 32;
  if (c >= 0x410 && c <= 0x42F) return c + 32;
  if (c >= 0x400 && c <= 0x40F) return c + 80;
  return c;
}

static uint32_t h_en_majuscule(uint32_t c) {
  if (c >= 'a' && c <= 'z') return c - 32;
  if (c < 0x80) return c;
  if (c == 0xB5) return 0x39C;
  if (c >= 0xE0 && c <= 0xFE && c != 0xF7) return c - 32;
  if (c == 0xFF) return 0x178;
  if (c >= 0x100 && c <= 0x137 && c != 0x131) return c & ~1u;
  if (c == 0x131) return 'I';
  if (c >= 0x139 && c <= 0x148) return (c & 1) ? c : c - 1;
  if (c >= 0x14A && c <= 0x177) return c & ~1u;
  if (c >= 0x179 && c <= 0x17E) return (c & 1) ? c : c - 1;
  if (c == 0x17F) return 'S';
  if (c == 0x3C2) return 0x3A3;
  if (c >= 0x3B1 && c <= 0x3CB) return c - 32;
  if (c >= 0x430 && c <= 0x44F) return c - 32;
  if (c >= 0x450 && c <= 0x45F) return c - 80;
  return c;
}

static HValeur h_changer_casse(HValeur v, bool majuscules) {
  HValeur t = h_en_texte(v);
  const unsigned char *s = (const unsigned char *)h_t(t)->car;
  size_t n = h_t(t)->octets;
  HEcrit e;
  h_ecrit_debut(&e, n + 8);
  for (size_t i = 0; i < n;) {
    size_t avant = i;
    uint32_t c = h_utf8_lire(s, n, &i);
    if (majuscules) {
      if (c == 0xDF) { h_ecrit_c(&e, "SS"); continue; }
      h_ecrit_car(&e, h_en_majuscule(c));
    } else {
      if (c == 0x130) { h_ecrit_c(&e, "i\xCC\x87"); continue; }
      if (c == 0x3A3) {
        /* Le sigma final : après une lettre, et sans lettre après. */
        bool avant_lettre = avant > 0, apres_lettre = false;
        if (i < n) {
          size_t k = i;
          uint32_t d = h_utf8_lire(s, n, &k);
          apres_lettre = h_en_minuscule(d) != d || h_en_majuscule(d) != d;
        }
        h_ecrit_car(&e, avant_lettre && !apres_lettre ? 0x3C2 : 0x3C3);
        continue;
      }
      h_ecrit_car(&e, h_en_minuscule(c));
    }
  }
  return h_ecrit_fin(&e);
}

HValeur h_majuscules(HValeur v) { return h_changer_casse(v, true); }
HValeur h_minuscules(HValeur v) { return h_changer_casse(v, false); }
`;
