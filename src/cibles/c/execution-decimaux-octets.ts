/** Les décimaux exacts et les suites d'octets de l'exécution C. */
export const C_DECIMAUX_OCTETS = String.raw`
/* ─── Les décimaux ────────────────────────────────────────────────────── */

enum { H_PRECISION_DECIMALE = 28, H_ECHELLE_DIVISION = 20 };
/* Le dividende décalé et une somme de size_t valeurs (jusqu'à 20 chiffres de cardinalité) tiennent avant l'arrondi. */
typedef struct {
  int longueur, echelle;
  bool negatif;
  unsigned char chiffres[2 * H_PRECISION_DECIMALE + H_ECHELLE_DIVISION + 1];
} HDecimal;
typedef struct { HObjet tete; HDecimal valeur; } HObjetDecimal;

static const char h_precision_decimale[] = "un décimal exact est limité à 28 chiffres et à 28 décimales.";
static const char h_decimal_invalide[] = "« en decimal de » attend un nombre ou un texte décimal valide.";

static HDecimal h_decimal_lu(HValeur v) {
  if (v.genre != H_DECIMAL) h_erreur("%s", h_decimal_invalide);
  return ((HObjetDecimal *)v.v.o)->valeur;
}

static void h_decimal_reduire(HDecimal *d) {
  while (d->longueur > 0 && d->chiffres[d->longueur - 1] == 0) d->longueur--;
  if (d->longueur == 0) d->negatif = false;
}

static void h_decimal_normaliser(HDecimal *d) {
  h_decimal_reduire(d);
  if (d->longueur == 0) d->echelle = 0;
  int zeros = 0;
  while (zeros < d->echelle && d->chiffres[zeros] == 0) zeros++;
  if (zeros > 0) {
    memmove(d->chiffres, d->chiffres + zeros, (size_t)(d->longueur - zeros));
    d->longueur -= zeros;
    d->echelle -= zeros;
  }
}

static HValeur h_decimal(HDecimal d) {
  h_decimal_normaliser(&d);
  if (d.echelle > H_PRECISION_DECIMALE || d.longueur > H_PRECISION_DECIMALE) h_erreur("%s", h_precision_decimale);
  HObjetDecimal *objet = h_allouer(sizeof *objet);
  H_NAISSANCE();
  objet->tete = (HObjet){1, H_DECIMAL};
  objet->valeur = d;
  return h_temporaire(h_objet(&objet->tete));
}

static bool h_chiffre_decimal(char c) { return c >= '0' && c <= '9'; }
static bool h_espace_js(uint32_t c);

HValeur h_en_decimal(HValeur v) {
  if (v.genre == H_DECIMAL) return v;
  if (h_est_nombre(v)) {
    char nombre[40];
    h_nombre_ecrit(v, nombre);
    v = h_texte_n(nombre, strlen(nombre));
  }
  if (v.genre != H_TEXTE) h_erreur("%s", h_decimal_invalide);
  HTexte *t = h_t(v);
  char *texte = h_bloc(t->octets + 1);
  size_t n = 0;
  for (size_t i = 0; i < t->octets;) {
    uint32_t c = h_utf8_lire((const unsigned char *)t->car, t->octets, &i);
    if (h_espace_js(c)) continue;
    if (c == 0 || c > 127) h_erreur("%s", h_decimal_invalide);
    texte[n++] = c == ',' ? '.' : (char)c;
  }
  texte[n] = '\0';
  size_t i = texte[0] == '-' || texte[0] == '+' ? 1 : 0;
  HDecimal d = { .negatif = texte[0] == '-' };
  if (!h_chiffre_decimal(texte[i])) h_erreur("%s", h_decimal_invalide);
  size_t entier = i;
  while (h_chiffre_decimal(texte[i])) i++;
  size_t fin_entier = i, debut_fraction = i, fraction = 0;
  if (texte[i] == '.') {
    debut_fraction = ++i;
    if (!h_chiffre_decimal(texte[i])) h_erreur("%s", h_decimal_invalide);
    while (h_chiffre_decimal(texte[i])) i++;
    fraction = i - debut_fraction;
  }
  size_t exposant = 0, limite = n + H_PRECISION_DECIMALE + 1;
  bool exposant_negatif = false;
  if (texte[i] == 'e' || texte[i] == 'E') {
    i++;
    exposant_negatif = texte[i] == '-';
    if (texte[i] == '+' || texte[i] == '-') i++;
    if (!h_chiffre_decimal(texte[i])) h_erreur("%s", h_decimal_invalide);
    while (h_chiffre_decimal(texte[i])) {
      size_t chiffre = (size_t)(texte[i++] - '0');
      exposant = exposant > (limite - chiffre) / 10 ? limite : exposant * 10 + chiffre;
    }
  }
  if (i != n) h_erreur("%s", h_decimal_invalide);

  memmove(texte + fin_entier, texte + debut_fraction, fraction);
  size_t fin = fin_entier + fraction;
  while (entier < fin && texte[entier] == '0') entier++;
  if (entier == fin) return h_decimal((HDecimal){0});
  size_t echelle = 0, zeros_ajoutes = 0;
  if (exposant_negatif) echelle = fraction + exposant;
  else if (exposant <= fraction) echelle = fraction - exposant;
  else zeros_ajoutes = exposant - fraction;
  while (echelle > 0 && texte[fin - 1] == '0') { fin--; echelle--; }
  size_t longueur = fin - entier;
  if (echelle > H_PRECISION_DECIMALE || longueur + zeros_ajoutes > H_PRECISION_DECIMALE) h_erreur("%s", h_precision_decimale);
  d.echelle = (int)echelle;
  d.longueur = (int)(longueur + zeros_ajoutes);
  for (size_t j = 0; j < longueur; j++) d.chiffres[zeros_ajoutes + j] = (unsigned char)(texte[fin - j - 1] - '0');
  return h_decimal(d);
}

static void h_decimal_decaler(HDecimal *d, int decalage) {
  if (decalage <= 0 || d->longueur == 0) return;
  memmove(d->chiffres + decalage, d->chiffres, (size_t)d->longueur);
  memset(d->chiffres, 0, (size_t)decalage);
  d->longueur += decalage;
}

static int h_decimal_magnitude(const HDecimal *a, const HDecimal *b) {
  if (a->longueur != b->longueur) return a->longueur < b->longueur ? -1 : 1;
  for (int i = a->longueur - 1; i >= 0; i--) {
    if (a->chiffres[i] != b->chiffres[i]) return a->chiffres[i] < b->chiffres[i] ? -1 : 1;
  }
  return 0;
}

static void h_decimal_enlever(HDecimal *a, const HDecimal *b) {
  int emprunt = 0;
  for (int i = 0; i < a->longueur; i++) {
    int chiffre = a->chiffres[i] - (i < b->longueur ? b->chiffres[i] : 0) - emprunt;
    emprunt = chiffre < 0;
    a->chiffres[i] = (unsigned char)(chiffre + 10 * emprunt);
  }
  h_decimal_reduire(a);
}

static int h_decimal_aligner(HDecimal *a, HDecimal *b) {
  int echelle = a->echelle > b->echelle ? a->echelle : b->echelle;
  h_decimal_decaler(a, echelle - a->echelle);
  h_decimal_decaler(b, echelle - b->echelle);
  a->echelle = b->echelle = echelle;
  return echelle;
}

static HDecimal h_decimal_somme(HDecimal a, HDecimal b) {
  int echelle = h_decimal_aligner(&a, &b);
  if (a.negatif != b.negatif) {
    if (h_decimal_magnitude(&a, &b) < 0) { HDecimal tmp = a; a = b; b = tmp; }
    h_decimal_enlever(&a, &b);
    return a;
  }
  HDecimal r = { .echelle = echelle, .negatif = a.negatif };
  int longueur = a.longueur > b.longueur ? a.longueur : b.longueur;
  int retenue = 0;
  for (int i = 0; i < longueur || retenue; i++) {
    int chiffre = (i < a.longueur ? a.chiffres[i] : 0) + (i < b.longueur ? b.chiffres[i] : 0) + retenue;
    r.chiffres[r.longueur++] = (unsigned char)(chiffre % 10);
    retenue = chiffre / 10;
  }
  return r;
}

static HValeur h_decimal_arrondir(HDecimal d);
static void h_ecrit_decimal(HEcrit *e, HDecimal d, bool francais);

HValeur h_addition_decimale(HValeur a, HValeur b) {
  return h_decimal_arrondir(h_decimal_somme(h_decimal_lu(a), h_decimal_lu(b)));
}

HValeur h_soustraction_decimale(HValeur a, HValeur b) {
  HDecimal droite = h_decimal_lu(b);
  if (droite.longueur > 0) droite.negatif = !droite.negatif;
  return h_decimal_arrondir(h_decimal_somme(h_decimal_lu(a), droite));
}

HValeur h_produit_decimal(HValeur gauche, HValeur droite) {
  HDecimal a = h_decimal_lu(gauche), b = h_decimal_lu(droite);
  HDecimal r = { .longueur = a.longueur + b.longueur, .echelle = a.echelle + b.echelle, .negatif = a.negatif != b.negatif };
  for (int i = 0; i < a.longueur; i++) {
    int retenue = 0;
    for (int j = 0; j < b.longueur || retenue; j++) {
      int chiffre = r.chiffres[i + j] + a.chiffres[i] * (j < b.longueur ? b.chiffres[j] : 0) + retenue;
      r.chiffres[i + j] = (unsigned char)(chiffre % 10);
      retenue = chiffre / 10;
    }
  }
  return h_decimal_arrondir(r);
}

static void h_decimal_incrementer(HDecimal *d) {
  int i = 0;
  while (i < d->longueur && d->chiffres[i] == 9) d->chiffres[i++] = 0;
  if (i == d->longueur) {
    d->chiffres[i] = 1;
    d->longueur++;
  } else d->chiffres[i]++;
}

static HDecimal h_decimal_quotient(HDecimal a, HDecimal b) {
  if (b.longueur == 0) h_erreur("division par zéro : le diviseur décimal est nul.");
  HDecimal q = { .longueur = a.longueur }, reste = {0};
  for (int i = a.longueur - 1; i >= 0; i--) {
    h_decimal_decaler(&reste, 1);
    reste.chiffres[0] = a.chiffres[i];
    if (reste.longueur == 0 && reste.chiffres[0] > 0) reste.longueur = 1;
    while (h_decimal_magnitude(&reste, &b) >= 0) {
      h_decimal_enlever(&reste, &b);
      q.chiffres[i]++;
    }
  }
  h_decimal_reduire(&q);
  /* Reste >= diviseur - reste équivaut à 2 * reste >= diviseur. */
  HDecimal complement = b;
  h_decimal_enlever(&complement, &reste);
  if (h_decimal_magnitude(&reste, &complement) >= 0) h_decimal_incrementer(&q);
  q.negatif = q.longueur > 0 && (a.negatif != b.negatif);
  return q;
}

/* Chaque essai part du quotient exact : un arrondi intermédiaire pourrait changer le dernier chiffre. */
static HValeur h_decimal_diviser(HDecimal a, HDecimal b, int echelle_max) {
  for (int echelle = echelle_max; echelle >= 0; echelle--) {
    HDecimal numerateur = a, denominateur = b;
    int decalage = echelle + b.echelle - a.echelle;
    h_decimal_decaler(&numerateur, decalage);
    h_decimal_decaler(&denominateur, -decalage);
    HDecimal q = h_decimal_quotient(numerateur, denominateur);
    q.echelle = echelle;
    h_decimal_normaliser(&q);
    if (q.longueur <= H_PRECISION_DECIMALE) return h_decimal(q);
  }
  h_erreur("%s", h_precision_decimale);
}

static HValeur h_decimal_arrondir(HDecimal d) {
  h_decimal_normaliser(&d);
  if (d.echelle <= H_PRECISION_DECIMALE && d.longueur <= H_PRECISION_DECIMALE) return h_decimal(d);
  int echelle_max = d.echelle < H_PRECISION_DECIMALE ? d.echelle : H_PRECISION_DECIMALE;
  return h_decimal_diviser(d, (HDecimal){ .longueur = 1, .chiffres = {1} }, echelle_max);
}

/* Un décimal écrit par le moteur de données (« -12.50 », jusqu'à 38 chiffres) : ramené aux limites de Humalis par sa règle. */
HValeur h_decimal_de_texte(const char *texte) {
  HDecimal d = { 0 };
  const char *p = texte;
  if (*p == '-') { d.negatif = true; p++; }
  const char *point = strchr(p, '.');
  size_t n = strlen(p);
  for (const char *q = p + n; q > p;) {
    q--;
    if (*q == '.') continue;
    if (!h_chiffre_decimal(*q) || d.longueur >= (int)sizeof d.chiffres) h_erreur("%s", h_decimal_invalide);
    d.chiffres[d.longueur++] = (unsigned char)(*q - '0');
  }
  d.echelle = point ? (int)(p + n - point - 1) : 0;
  return h_decimal_arrondir(d);
}

/* Le texte canonique d'un décimal (« 12.5 », celui du JSON) ; ses chiffres et ses décimales, si on les demande. */
HValeur h_decimal_canonique(HValeur v, int *chiffres, int *echelle) {
  HDecimal d = h_decimal_lu(v);
  if (chiffres) *chiffres = d.longueur;
  if (echelle) *echelle = d.echelle;
  HEcrit e;
  h_ecrit_debut(&e, 48);
  h_ecrit_decimal(&e, d, false);
  return h_ecrit_fin(&e);
}

HValeur h_division_decimale(HValeur gauche, HValeur droite) {
  return h_decimal_diviser(h_decimal_lu(gauche), h_decimal_lu(droite), H_ECHELLE_DIVISION);
}

HValeur h_decimal_du_serveur(HValeur v, bool strict) {
  return v.genre == H_RIEN && !strict ? v : h_en_decimal(v);
}

HValeur h_comparer_decimaux(HValeur gauche, HValeur droite) {
  HDecimal a = h_decimal_lu(gauche), b = h_decimal_lu(droite);
  if (a.negatif != b.negatif) return h_entier(a.negatif ? -1 : 1);
  h_decimal_aligner(&a, &b);
  int ordre = h_decimal_magnitude(&a, &b);
  return h_entier(a.negatif ? -ordre : ordre);
}

static void h_ecrit_decimal(HEcrit *e, HDecimal d, bool francais) {
  if (d.negatif) h_ecrit_c(e, "-");
  int dernier = d.longueur > d.echelle ? d.longueur - 1 : d.echelle;
  for (int i = dernier; i >= 0; i--) {
    char chiffre = (char)('0' + (i < d.longueur ? d.chiffres[i] : 0));
    h_ecrit(e, &chiffre, 1);
    if (i == d.echelle && i > 0) h_ecrit_c(e, francais ? "," : ".");
    if (francais && i > d.echelle && (i - d.echelle) % 3 == 0) h_ecrit_c(e, "\xe2\x80\xaf");
  }
}

HValeur h_formater_decimal(HValeur valeur, HValeur devise) {
  if (valeur.genre == H_RIEN) return h_texte("");
  HDecimal d = h_decimal_lu(valeur);
  const char *nom = devise.genre == H_RIEN ? "" : h_t(h_en_texte(devise))->car;
  if (*nom) {
    int echelle = strcmp(nom, "FC") == 0 ? 0 : 2;
    int decalage = d.echelle - echelle;
    if (decalage > 0) {
      HDecimal dix = { .longueur = decalage + 1 };
      dix.chiffres[decalage] = 1;
      d = h_decimal_quotient(d, dix);
    } else h_decimal_decaler(&d, -decalage);
    d.echelle = echelle;
  }
  HEcrit e;
  h_ecrit_debut(&e, 64);
  h_ecrit_decimal(&e, d, true);
  if (*nom) {
    h_ecrit_c(&e, "\xc2\xa0");
    h_ecrit_c(&e, strcmp(nom, "EUR") == 0 ? "€" : strcmp(nom, "USD") == 0 ? "$" : nom);
  }
  return h_ecrit_fin(&e);
}

static double h_decimal_en_double(HValeur v) {
  HEcrit e;
  h_ecrit_debut(&e, 40);
  h_ecrit_decimal(&e, h_decimal_lu(v), false);
  ((char *)e.bloc->memoire)[e.n] = '\0';
  return strtod(e.bloc->memoire, NULL);
}

/* ─── Les octets ──────────────────────────────────────────────────────── */

typedef struct { HObjet tete; size_t nombre; unsigned char donnees[]; } HOctets;
static HOctets *h_o(HValeur v) { return (HOctets *)v.v.o; }

static HValeur h_octets_neufs(size_t n) {
  HOctets *o = h_allouer(sizeof *o + n);
  H_NAISSANCE();
  o->tete = (HObjet){1, H_OCTETS};
  o->nombre = n;
  return h_temporaire(h_objet(&o->tete));
}

/*
 * La vue en doubles d'une liste lue dans une boucle qui ne la change pas : un objet octets (rendu avec le cadre de la
 * fonction, même par une erreur ou un « rendre »). Chaque élément y est converti comme une lecture le ferait
 * (h_en_double, qui ne lève jamais d'erreur) : toute lecture hors de la vue est donc une erreur. Une valeur qui n'est
 * pas une liste n'a pas de vue (aucune lecture n'y réussit).
 */
HValeur h_vue_n(HValeur liste, double **valeurs, int64_t *nombre) {
  *valeurs = NULL;
  *nombre = 0;
  if (liste.genre != H_LISTE) return H_RIEN_V;
  HListe *l = (HListe *)liste.v.o;
  HValeur o = h_octets_neufs(l->nombre * sizeof(double));
  double *d = (double *)(void *)h_o(o)->donnees;
  for (size_t k = 0; k < l->nombre; k++) d[k] = h_en_double(l->elements[k]);
  *valeurs = d;
  *nombre = (int64_t)l->nombre;
  return o;
}

static HValeur h_octets_n(const char *s, size_t n) {
  HValeur v = h_octets_neufs(n);
  memcpy(h_o(v)->donnees, s, n);
  return v;
}

HValeur h_octets_du_serveur(HValeur valeur, bool strict) {
  if (valeur.genre == H_OCTETS || (valeur.genre == H_RIEN && !strict)) return valeur;
  const char *erreur = "une suite d’octets en JSON contient des entiers de 0 à 255.";
  if (valeur.genre != H_LISTE) h_erreur("%s", erreur);
  HListe *liste = h_l(valeur);
  HValeur r = h_octets_neufs(liste->nombre);
  for (size_t i = 0; i < liste->nombre; i++) {
    HValeur v = liste->elements[i];
    double n = h_est_nombre(v) ? h_double(v) : NAN;
    if (!isfinite(n) || n < 0 || n > 255 || n != trunc(n)) h_erreur("%s", erreur);
    h_o(r)->donnees[i] = (unsigned char)n;
  }
  return r;
}

HValeur h_comparer_octets(HValeur gauche, HValeur droite) {
  if (gauche.genre != H_OCTETS || droite.genre != H_OCTETS) return h_entier(1);
  HOctets *a = h_o(gauche), *b = h_o(droite);
  return h_entier(a->nombre != b->nombre || memcmp(a->donnees, b->donnees, a->nombre) != 0);
}

HValeur h_octets_de(HValeur texte) {
  HTexte *t = h_t(h_en_texte(texte));
  return h_octets_n(t->car, t->octets);
}

HValeur h_texte_des_octets(HValeur octets) {
  if (octets.genre != H_OCTETS || !h_utf8_valide(h_o(octets)->donnees, h_o(octets)->nombre)) {
    h_erreur("« texte de » : les octets ne forment pas un texte UTF-8 valide.");
  }
  return h_texte_n((const char *)h_o(octets)->donnees, h_o(octets)->nombre);
}

HValeur h_compter_octets(HValeur octets) {
  if (octets.genre != H_OCTETS) h_erreur("« nombre de » attend des octets.");
  return h_entier((int64_t)h_o(octets)->nombre);
}

HValeur h_element_octets(HValeur rang, HValeur octets) {
  double position = h_est_nombre(rang) ? h_double(rang) : NAN;
  if (octets.genre != H_OCTETS || !isfinite(position) || trunc(position) != position || position < 1 || position > (double)h_o(octets)->nombre) {
    h_erreur("« element … de » : la position dans les octets est hors des bornes.");
  }
  return h_entier(h_o(octets)->donnees[(size_t)position - 1]);
}

static void h_ecrit_octets_texte(HEcrit *e, HValeur v, const char *separateur) {
  HOctets *o = h_o(v);
  for (size_t i = 0; i < o->nombre; i++) {
    char chiffre[4];
    int n = snprintf(chiffre, sizeof chiffre, "%u", (unsigned)o->donnees[i]);
    if (i > 0) h_ecrit_c(e, separateur);
    h_ecrit(e, chiffre, (size_t)n);
  }
}

const unsigned char *h_octets_donnees(HValeur v, size_t *nombre) {
  if (v.genre != H_OCTETS) {
    if (nombre) *nombre = 0;
    return NULL;
  }
  if (nombre) *nombre = h_o(v)->nombre;
  return h_o(v)->donnees;
}

static const unsigned char *h_donnees_ou_texte(HValeur v, size_t *n) {
  if (v.genre == H_OCTETS) {
    *n = h_o(v)->nombre;
    return h_o(v)->donnees;
  }
  HTexte *t = h_t(v.genre == H_RIEN ? h_texte("") : h_en_texte(v));
  *n = t->octets;
  return (const unsigned char *)t->car;
}
`;
