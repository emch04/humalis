/**
 * Les tableaux de données dans un programme C (« --cible programme --natif ») : humalis-tableaux.h et
 * humalis-tableaux.c, écrits seulement quand le programme s'en sert, et liés à la bibliothèque C de DuckDB.
 *
 * Le plan est le même que dans le programme Node (src/cibles/commun/tableaux-js.ts) : chaque nœud a un descripteur
 * (écrit par le compilateur dans programme.c) et son fragment SQL (src/cibles/commun/tableaux-sql.ts). Ici, le moteur
 * assemble les fragments en une requête, lie les valeurs du programme en paramètres, et lit le résultat par blocs
 * (duckdb_fetch_chunk). Il n'y a pas d'exécuteur de repli en C : un programme natif qui lit des tableaux est lié à
 * DuckDB.
 *
 * Écrit avec String.raw : le C s'écrit tel quel.
 */

export const C_TABLEAUX_H = String.raw`/*
 * humalis-tableaux.h : les tableaux de données (DuckDB), pour programme.c.
 */
#ifndef HUMALIS_TABLEAUX_H
#define HUMALIS_TABLEAUX_H

#include "humalis.h"

/** Une colonne : son nom Humalis, son type (texte, nombre, entier, booleen, date), son nom de fiche, son nom dans le fichier. */
typedef struct { const char *nom, *type, *js, *source; } HColT;

/** Le descripteur d'un nœud du plan, écrit par le compilateur (les champs inutiles d'un nœud restent à zéro). */
typedef struct {
  const char *op;
  int ligne;
  size_t ncol;
  const HColT *col;
  const char *sql;
  const char *format, *separateur;
  int virgule, sans_entete;
  /* Un tableau croisé : le nom et le SQL de la clé des lignes, le type et le SQL de celle des colonnes, du calcul. */
  const char *lignes_nom, *lignes_sql, *entetes_type, *entetes_sql, *calcul_type, *calcul_sql;
  /* « requete sql : » : la requête et le nom de chaque tableau qu'elle lit. */
  const char *requete;
  size_t ntables;
  const char *const *tables;
} HNoeudT;

/** Un nœud : son descripteur, ses entrées (des tableaux) et les valeurs du programme qu'il lie. */
HValeur ht_tableau(const HNoeudT *n, HValeur source, HValeur autre, size_t nval, const HValeur *val, size_t ntab, const HValeur *tab);
HValeur ht_nombre(HValeur t);
HValeur ht_colonne(HValeur t, const char *nom);
HValeur ht_agregat(HValeur t, const char *operation, const char *nom);
HValeur ht_manquants(HValeur t, const char *nom);
HValeur ht_fiche(HValeur t);
HValeur ht_liste(HValeur t);

#endif
`;

export const C_TABLEAUX = String.raw`/*
 * humalis-tableaux.c : les tableaux de données d'un programme Humalis, calculés par DuckDB.
 */
#include "humalis-tableaux.h"
#include "duckdb.h"
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* ─── Un texte qui grandit ────────────────────────────────────────────── */

typedef struct { char *c; size_t n, cap; } HtTexte;

static void ht_ajouter(HtTexte *t, const char *s, size_t n) {
  if (t->n + n + 1 > t->cap) {
    t->cap = (t->n + n + 1) * 2;
    t->c = h_memoire_agrandir(t->c, t->cap);
  }
  memcpy(t->c + t->n, s, n);
  t->n += n;
  t->c[t->n] = '\0';
}

static void ht_ajouter_c(HtTexte *t, const char *s) { ht_ajouter(t, s, strlen(s)); }

static void ht_ajouter_f(HtTexte *t, const char *format, ...) {
  char tampon[256];
  va_list a;
  va_start(a, format);
  int n = vsnprintf(tampon, sizeof tampon, format, a);
  va_end(a);
  ht_ajouter(t, tampon, (size_t)(n < 0 ? 0 : n));
}

static void ht_nom_sql(HtTexte *t, const char *nom) {
  ht_ajouter_c(t, "\"");
  for (const char *p = nom; *p; p++) {
    if (*p == '"') ht_ajouter_c(t, "\"\"");
    else ht_ajouter(t, p, 1);
  }
  ht_ajouter_c(t, "\"");
}

static void ht_texte_sql(HtTexte *t, const char *texte) {
  ht_ajouter_c(t, "'");
  for (const char *p = texte; *p; p++) {
    if (*p == '\'') ht_ajouter_c(t, "''");
    else ht_ajouter(t, p, 1);
  }
  ht_ajouter_c(t, "'");
}

static const char *ht_type_sql(const char *type) {
  if (strcmp(type, "nombre") == 0) return "DOUBLE";
  if (strcmp(type, "entier") == 0) return "BIGINT";
  if (strcmp(type, "booleen") == 0) return "BOOLEAN";
  if (strcmp(type, "date") == 0) return "DATE";
  return "VARCHAR";
}

static const char *ht_car(HValeur v) { return ((HTexte *)v.v.o)->car; }

/* ─── L'objet tableau ─────────────────────────────────────────────────── */

typedef struct HTab {
  HObjetExterne base;
  const HNoeudT *n;
  size_t nval;
  HValeur *val;
  HValeur source, autre;
  size_t ntab;
  HValeur *tab;
  /* Un tableau croisé, une fois préparé : les valeurs des en-têtes et toutes ses colonnes. */
  bool prepare;
  size_t nent;
  HValeur *ent;
  size_t ncols;
  HColT *cols;
  char **noms_cols;
} HTab;

static HTab *ht_de(HValeur v, int ligne) {
  if (v.genre != H_EXTERNE || ((HObjetExterne *)v.v.o)->sorte != H_EXTERNE_TABLEAU) h_erreur("cette valeur n’est pas un tableau de données (ligne %d).", ligne);
  return (HTab *)v.v.o;
}

static void ht_liberer(HObjet *o) {
  HTab *t = (HTab *)o;
  for (size_t i = 0; i < t->nval; i++) h_lacher(t->val[i]);
  for (size_t i = 0; i < t->ntab; i++) h_lacher(t->tab[i]);
  for (size_t i = 0; i < t->nent; i++) h_lacher(t->ent[i]);
  for (size_t i = 0; i < t->ncols; i++) free(t->noms_cols[i]);
  h_lacher(t->source);
  h_lacher(t->autre);
  free(t->val);
  free(t->tab);
  free(t->ent);
  free(t->cols);
  free(t->noms_cols);
}

static HValeur ht_en_texte(HObjet *o);
static void ht_ecrire(HObjet *o, HValeur chemin);

HValeur ht_tableau(const HNoeudT *n, HValeur source, HValeur autre, size_t nval, const HValeur *val, size_t ntab, const HValeur *tab) {
  if (strcmp(n->op, "source") == 0) {
    ht_de(val[0], n->ligne);
    return val[0];
  }
  if (source.genre != H_RIEN) ht_de(source, n->ligne);
  if (autre.genre != H_RIEN) ht_de(autre, n->ligne);
  HTab *t = calloc(1, sizeof *t);
  if (!t) h_erreur("la mémoire est pleine.");
  t->base.tete = (HObjet){1, H_EXTERNE};
  t->base.sorte = H_EXTERNE_TABLEAU;
  t->base.liberer = ht_liberer;
  t->base.en_texte = ht_en_texte;
  t->base.ecrire = ht_ecrire;
  t->n = n;
  t->nval = nval;
  if (nval) {
    t->val = malloc(nval * sizeof *t->val);
    for (size_t i = 0; i < nval; i++) { t->val[i] = val[i]; h_garder(val[i]); }
  }
  t->ntab = ntab;
  if (ntab) {
    t->tab = malloc(ntab * sizeof *t->tab);
    for (size_t i = 0; i < ntab; i++) { t->tab[i] = tab[i]; h_garder(tab[i]); }
  }
  t->source = source;
  t->autre = autre;
  h_garder(source);
  h_garder(autre);
  HValeur v = { .genre = H_EXTERNE, .v.o = &t->base.tete };
  return h_temporaire(v);
}

/* Les colonnes d'un tableau : celles du descripteur, ou celles d'un tableau croisé préparé. */
static size_t ht_ncol(HTab *t) { return t->prepare ? t->ncols : t->n->ncol; }
static const HColT *ht_col(HTab *t) { return t->prepare ? t->cols : t->n->col; }

/* ─── DuckDB ──────────────────────────────────────────────────────────── */

static duckdb_database ht_base;
static duckdb_connection ht_cnx;
static bool ht_ouverte;

static void ht_fermer(void) {
  if (!ht_ouverte) return;
  duckdb_disconnect(&ht_cnx);
  duckdb_close(&ht_base);
  ht_ouverte = false;
}

/* La connexion refuse toute extension à installer ou à charger d'elle-même, puis verrouille ses réglages. */
static void ht_ouvrir(void) {
  if (ht_ouverte) return;
  duckdb_config reglages;
  if (duckdb_create_config(&reglages) == DuckDBError) h_erreur("DuckDB n’a pas pu démarrer.");
  duckdb_set_config(reglages, "autoinstall_known_extensions", "false");
  duckdb_set_config(reglages, "autoload_known_extensions", "false");
  char *probleme = NULL;
  if (duckdb_open_ext(NULL, &ht_base, reglages, &probleme) == DuckDBError) {
    duckdb_destroy_config(&reglages);
    h_erreur("DuckDB n’a pas pu démarrer : %s", probleme ? probleme : "");
  }
  duckdb_destroy_config(&reglages);
  if (duckdb_connect(ht_base, &ht_cnx) == DuckDBError) h_erreur("DuckDB n’a pas pu démarrer.");
  duckdb_result r;
  duckdb_query(ht_cnx, "SET lock_configuration = true", &r);
  duckdb_destroy_result(&r);
  ht_ouverte = true;
  atexit(ht_fermer);
}

/* Un message de DuckDB : celui de Humalis s'il en vient (« division par zéro (ligne 12). »), sinon dit tel quel. */
H_SANS_RETOUR static void ht_echec(const char *message) {
  const char *notre = strstr(message, "(ligne ");
  if (notre) {
    const char *debut = notre;
    while (debut > message && !(debut[-1] == ' ' && debut - 1 > message && debut[-2] == ':')) debut--;
    h_erreur("%s", debut);
  }
  const char *csv = strstr(message, "CSV Error on Line: ");
  const char *conv = strstr(message, "Error when converting column \"");
  const char *chaine = strstr(message, "Could not convert string \"");
  const char *fichier = strstr(message, "file = ");
  if (csv && conv && chaine && fichier) {
    long ligne = strtol(csv + 19, NULL, 10);
    const char *c = conv + 30, *cf = strchr(c, '"');
    const char *v = chaine + 26, *vf = strstr(v, "\" to '");
    const char *f = fichier + 7, *ff = strchr(f, '\n');
    if (cf && vf && vf[6]) {
      const char *type = vf + 6;
      const char *quoi = strncmp(type, "BIGINT", 6) == 0 ? "un nombre entier" : strncmp(type, "DOUBLE", 6) == 0 ? "un nombre" : strncmp(type, "DATE", 4) == 0 ? "une date (AAAA-MM-JJ)" : strncmp(type, "BOOLEAN", 7) == 0 ? "un booléen (true ou false)" : "du type de sa colonne";
      h_erreur("le fichier « %.*s », à sa ligne %ld, colonne « %.*s » : « %.*s » n’est pas %s.", (int)(ff ? ff - f : (long)strlen(f)), f, ligne, (int)(cf - c), c, (int)(vf - v), v, quoi);
    }
  }
  const char *sans = strstr(message, "Error: ");
  h_erreur("le moteur de données (DuckDB) a refusé : %s", sans ? sans + 7 : message);
}

/* Une ligne d'un résultat : ses cases, dans l'ordre des colonnes. */
typedef struct { size_t ncol, nlig, cap; char **noms; HValeur *cases; } HtResultat;

static void ht_resultat_liberer(HtResultat *r) {
  for (size_t i = 0; i < r->nlig * r->ncol; i++) h_lacher(r->cases[i]);
  for (size_t i = 0; i < r->ncol; i++) free(r->noms[i]);
  free(r->noms);
  free(r->cases);
}

static HValeur ht_case(duckdb_type type, void *donnees, idx_t i) {
  switch (type) {
    case DUCKDB_TYPE_BOOLEAN: return h_booleen(((bool *)donnees)[i]);
    case DUCKDB_TYPE_TINYINT: return h_nombre(((int8_t *)donnees)[i]);
    case DUCKDB_TYPE_SMALLINT: return h_nombre(((int16_t *)donnees)[i]);
    case DUCKDB_TYPE_INTEGER: return h_nombre(((int32_t *)donnees)[i]);
    case DUCKDB_TYPE_UTINYINT: return h_nombre(((uint8_t *)donnees)[i]);
    case DUCKDB_TYPE_USMALLINT: return h_nombre(((uint16_t *)donnees)[i]);
    case DUCKDB_TYPE_UINTEGER: return h_nombre(((uint32_t *)donnees)[i]);
    case DUCKDB_TYPE_BIGINT: {
      int64_t e = ((int64_t *)donnees)[i];
      if (e > 9007199254740991LL || e < -9007199254740991LL) h_erreur("un nombre entier dépasse 9 007 199 254 740 991 : il ne tient pas dans un nombre Humalis.");
      return h_nombre((double)e);
    }
    case DUCKDB_TYPE_UBIGINT: {
      uint64_t e = ((uint64_t *)donnees)[i];
      if (e > 9007199254740991ULL) h_erreur("un nombre entier dépasse 9 007 199 254 740 991 : il ne tient pas dans un nombre Humalis.");
      return h_nombre((double)e);
    }
    case DUCKDB_TYPE_HUGEINT: {
      duckdb_hugeint h = ((duckdb_hugeint *)donnees)[i];
      bool petit = (h.upper == 0 && h.lower <= 9007199254740991ULL) || (h.upper == -1 && h.lower >= (uint64_t)-9007199254740991LL);
      if (!petit) h_erreur("un nombre entier dépasse 9 007 199 254 740 991 : il ne tient pas dans un nombre Humalis.");
      return h_nombre(h.upper == 0 ? (double)h.lower : -(double)(~h.lower + 1));
    }
    case DUCKDB_TYPE_FLOAT: return h_nombre(((float *)donnees)[i]);
    case DUCKDB_TYPE_DOUBLE: return h_nombre(((double *)donnees)[i]);
    case DUCKDB_TYPE_VARCHAR: {
      duckdb_string_t *s = &((duckdb_string_t *)donnees)[i];
      return h_texte_n(duckdb_string_t_data(s), duckdb_string_t_length(*s));
    }
    case DUCKDB_TYPE_DATE: {
      duckdb_date_struct d = duckdb_from_date(((duckdb_date *)donnees)[i]);
      char tampon[16];
      int n = snprintf(tampon, sizeof tampon, "%04d-%02d-%02d", (int)d.year, (int)d.month, (int)d.day);
      return h_texte_n(tampon, (size_t)n);
    }
    default:
      h_erreur("le moteur de données a rendu une valeur d’un type que Humalis ne lit pas encore (type DuckDB %d).", (int)type);
  }
}

/* Une requête, ses paramètres liés un par un, et son résultat, lu par blocs. */
static HtResultat ht_executer(const char *sql, size_t nval, const HValeur *val) {
  ht_ouvrir();
  if (getenv("HUMALIS_DONNEES_TRACE")) fprintf(stderr, "[DuckDB] %.300s\n", sql);
  duckdb_prepared_statement requete;
  if (duckdb_prepare(ht_cnx, sql, &requete) == DuckDBError) {
    char *message = strdup(duckdb_prepare_error(requete));
    duckdb_destroy_prepare(&requete);
    ht_echec(message);
  }
  for (size_t i = 0; i < nval; i++) {
    HValeur v = val[i];
    idx_t k = (idx_t)(i + 1);
    switch (v.genre) {
      case H_RIEN: duckdb_bind_null(requete, k); break;
      case H_BOOLEEN: duckdb_bind_boolean(requete, k, v.v.b); break;
      case H_NOMBRE: duckdb_bind_double(requete, k, v.v.n); break;
      case H_ENTIER: duckdb_bind_int64(requete, k, v.v.e); break;
      case H_TEXTE: duckdb_bind_varchar(requete, k, ht_car(v)); break;
      default:
        duckdb_destroy_prepare(&requete);
        h_erreur("une valeur passée au moteur de données est un texte, un nombre, un booléen ou rien.");
    }
  }
  duckdb_result res;
  if (duckdb_execute_prepared(requete, &res) == DuckDBError) {
    char *message = strdup(duckdb_result_error(&res));
    duckdb_destroy_result(&res);
    duckdb_destroy_prepare(&requete);
    ht_echec(message);
  }
  duckdb_destroy_prepare(&requete);
  HtResultat r = { 0 };
  r.ncol = (size_t)duckdb_column_count(&res);
  r.noms = malloc((r.ncol ? r.ncol : 1) * sizeof *r.noms);
  duckdb_type *types = malloc((r.ncol ? r.ncol : 1) * sizeof *types);
  for (size_t c = 0; c < r.ncol; c++) {
    r.noms[c] = strdup(duckdb_column_name(&res, (idx_t)c));
    types[c] = duckdb_column_type(&res, (idx_t)c);
  }
  for (duckdb_data_chunk bloc = duckdb_fetch_chunk(res); bloc; bloc = duckdb_fetch_chunk(res)) {
    idx_t taille = duckdb_data_chunk_get_size(bloc);
    if ((r.nlig + taille) * r.ncol > r.cap) {
      r.cap = ((r.nlig + taille) * r.ncol) * 2 + 16;
      r.cases = h_memoire_agrandir(r.cases, r.cap * sizeof *r.cases);
    }
    for (size_t c = 0; c < r.ncol; c++) {
      duckdb_vector vecteur = duckdb_data_chunk_get_vector(bloc, (idx_t)c);
      void *donnees = duckdb_vector_get_data(vecteur);
      uint64_t *valides = duckdb_vector_get_validity(vecteur);
      for (idx_t i = 0; i < taille; i++) {
        HValeur v = (!valides || duckdb_validity_row_is_valid(valides, i)) ? ht_case(types[c], donnees, i) : H_RIEN_V;
        h_garder(v);
        r.cases[(r.nlig + i) * r.ncol + c] = v;
      }
    }
    r.nlig += taille;
    duckdb_destroy_data_chunk(&bloc);
  }
  free(types);
  duckdb_destroy_result(&res);
  return r;
}

/* ─── Les fichiers : la première ligne, le séparateur, les noms ───────── */

static char *ht_premiere_ligne(const char *chemin, int ligne) {
  FILE *f = fopen(chemin, "rb");
  if (!f) h_erreur("le fichier « %s » n’existe pas (ligne %d).", chemin, ligne);
  char *tampon = malloc(65537);
  size_t n = fread(tampon, 1, 65536, f);
  fclose(f);
  tampon[n] = '\0';
  char *debut = tampon;
  if ((unsigned char)debut[0] == 0xEF && (unsigned char)debut[1] == 0xBB && (unsigned char)debut[2] == 0xBF) debut += 3;
  char *fin = debut + strcspn(debut, "\r\n");
  *fin = '\0';
  char *ligne1 = strdup(debut);
  free(tampon);
  return ligne1;
}

static char ht_deviner_separateur(const char *ligne) {
  const char candidats[4] = { ';', ',', '\t', '|' };
  size_t comptes[4] = { 0 };
  bool guillemets = false;
  for (const char *p = ligne; *p; p++) {
    if (*p == '"') guillemets = !guillemets;
    else if (!guillemets) for (int k = 0; k < 4; k++) if (*p == candidats[k]) comptes[k]++;
  }
  int meilleur = 0;
  for (int k = 1; k < 4; k++) if (comptes[k] > comptes[meilleur]) meilleur = k;
  return comptes[meilleur] ? candidats[meilleur] : ',';
}

/* Les cases d'une ligne de CSV (guillemets doublés compris). */
static size_t ht_decouper(const char *ligne, char separateur, char ***sortie) {
  size_t n = 0, cap = 8;
  char **cases = malloc(cap * sizeof *cases);
  HtTexte c = { 0 };
  ht_ajouter(&c, "", 0);
  bool guillemets = false;
  for (const char *p = ligne;; p++) {
    if (guillemets) {
      if (*p == '"' && p[1] == '"') { ht_ajouter(&c, "\"", 1); p++; }
      else if (*p == '"') guillemets = false;
      else if (*p) ht_ajouter(&c, p, 1);
      else break;
      continue;
    }
    if (*p == '"' && c.n == 0) { guillemets = true; continue; }
    if (*p == separateur || *p == '\0') {
      if (n == cap) cases = realloc(cases, (cap *= 2) * sizeof *cases);
      cases[n++] = strdup(c.c);
      c.n = 0;
      c.c[0] = '\0';
      if (*p == '\0') break;
      continue;
    }
    ht_ajouter(&c, p, 1);
  }
  free(c.c);
  *sortie = cases;
  return n;
}

/* Une lettre accentuée latine en lettres sans accent (comme la normalisation NFD du compilateur), ou NULL. */
static const char *ht_sans_accent(uint32_t c) {
  static const char *latin[64] = {
    "a", "a", "a", "a", "a", "a", "ae", "c", "e", "e", "e", "e", "i", "i", "i", "i",
    NULL, "n", "o", "o", "o", "o", "o", NULL, NULL, "u", "u", "u", "u", "y", NULL, NULL,
    "a", "a", "a", "a", "a", "a", "ae", "c", "e", "e", "e", "e", "i", "i", "i", "i",
    NULL, "n", "o", "o", "o", "o", "o", NULL, NULL, "u", "u", "u", "u", "y", NULL, "y",
  };
  if (c >= 0xC0 && c <= 0xFF) return latin[c - 0xC0];
  if (c == 0x152 || c == 0x153) return "oe";
  if (c == 0x178) return "y";
  return NULL;
}

/* Un nom de colonne en nom Humalis, comme le compilateur (src/donnees/schema.ts). */
static char *ht_nom_de_colonne(const char *brut, size_t rang, char **pris, size_t npris) {
  HtTexte t = { 0 };
  ht_ajouter(&t, "", 0);
  const unsigned char *p = (const unsigned char *)brut;
  bool souligne = false;
  while (*p) {
    uint32_t c = *p;
    size_t l = 1;
    if (c >= 0xC0 && c < 0xE0 && p[1]) { c = ((c & 0x1F) << 6) | (p[1] & 0x3F); l = 2; }
    else if (c >= 0xE0 && c < 0xF0 && p[1] && p[2]) { c = ((c & 0x0F) << 12) | ((p[1] & 0x3F) << 6) | (p[2] & 0x3F); l = 3; }
    else if (c >= 0xF0 && p[1] && p[2] && p[3]) { c = 0; l = 4; }
    p += l;
    const char *lettres = ht_sans_accent(c);
    char ascii[2] = { 0, 0 };
    if (!lettres && c < 0x80) {
      char a = (char)c;
      if (a >= 'A' && a <= 'Z') a = (char)(a - 'A' + 'a');
      if ((a >= 'a' && a <= 'z') || (a >= '0' && a <= '9') || a == '_') { ascii[0] = a; lettres = ascii; }
    }
    if (lettres && !(lettres[0] == '_' && souligne)) {
      ht_ajouter_c(&t, lettres);
      souligne = lettres[0] == '_';
    } else if (!lettres && !souligne) {
      ht_ajouter_c(&t, "_");
      souligne = true;
    }
  }
  /* Ni « _ » au début ni à la fin. */
  size_t debut = 0, fin = t.n;
  while (debut < fin && t.c[debut] == '_') debut++;
  while (fin > debut && t.c[fin - 1] == '_') fin--;
  HtTexte nom = { 0 };
  ht_ajouter(&nom, "", 0);
  if (fin == debut) ht_ajouter_f(&nom, "colonne_%zu", rang);
  else {
    if (t.c[debut] >= '0' && t.c[debut] <= '9') ht_ajouter_c(&nom, "c_");
    ht_ajouter(&nom, t.c + debut, fin - debut);
  }
  free(t.c);
  char *unique = strdup(nom.c);
  for (size_t k = 2;; k++) {
    bool deja = false;
    for (size_t i = 0; i < npris; i++) if (pris[i] && strcmp(pris[i], unique) == 0) deja = true;
    if (!deja) break;
    free(unique);
    HtTexte autre = { 0 };
    ht_ajouter_f(&autre, "%s_%zu", nom.c, k);
    unique = autre.c;
  }
  free(nom.c);
  return unique;
}

static const char *ht_format(const HNoeudT *n, const char *chemin) {
  if (n->format) return n->format;
  size_t l = strlen(chemin);
  const char *fin = l >= 8 ? chemin + l - 8 : chemin;
  if (strstr(fin, ".parquet")) return "parquet";
  if (strstr(chemin + (l >= 6 ? l - 6 : 0), ".jsonl") || strstr(chemin + (l >= 7 ? l - 7 : 0), ".ndjson") || strstr(chemin + (l >= 5 ? l - 5 : 0), ".json")) return "json";
  if (strstr(chemin + (l >= 4 ? l - 4 : 0), ".csv") || strstr(chemin + (l >= 4 ? l - 4 : 0), ".tsv") || strstr(chemin + (l >= 4 ? l - 4 : 0), ".txt")) return "csv";
  return NULL;
}

/* La lecture d'un fichier en SQL : les colonnes voulues, renommées et typées, et leur ordre dans le fichier (__rang). */
static void ht_lecture_sql(HtTexte *sql, const HNoeudT *n, const char *chemin) {
  const char *format = ht_format(n, chemin);
  FILE *existe = fopen(chemin, "rb");
  if (!existe) h_erreur("le fichier « %s » n’existe pas (ligne %d).", chemin, n->ligne);
  fclose(existe);
  if (!format) h_erreur("« %s » : un tableau se lit dans un fichier .csv, .tsv, .json, .jsonl ou .parquet (ligne %d).", chemin, n->ligne);
  ht_ajouter_c(sql, "SELECT ");
  if (strcmp(format, "csv") == 0) {
    char *premiere = ht_premiere_ligne(chemin, n->ligne);
    char separateur = n->separateur ? n->separateur[0] : ht_deviner_separateur(premiere);
    bool virgule = n->virgule || separateur == ';';
    char **cases;
    size_t ncases = ht_decouper(premiere, separateur, &cases);
    free(premiere);
    char **noms = calloc(ncases ? ncases : 1, sizeof *noms);
    for (size_t i = 0; i < ncases; i++) {
      if (n->sans_entete) {
        HtTexte nom = { 0 };
        ht_ajouter_f(&nom, "colonne_%zu", i + 1);
        free(cases[i]);
        cases[i] = strdup(nom.c);
        noms[i] = nom.c;
      } else noms[i] = ht_nom_de_colonne(cases[i], i + 1, noms, i);
    }
    /* Pour chaque colonne du fichier : la colonne voulue qu'elle porte, ou aucune. */
    const HColT **voulue = calloc(ncases ? ncases : 1, sizeof *voulue);
    for (size_t c = 0; c < n->ncol; c++) {
      const HColT *col = &n->col[c];
      size_t trouve = ncases;
      for (size_t i = 0; i < ncases && trouve == ncases; i++) {
        if (col->source ? strcmp(cases[i], col->source) == 0 : strcmp(noms[i], col->nom) == 0) trouve = i;
      }
      if (trouve == ncases) h_erreur("le fichier « %s » n’a pas de colonne « %s » (ligne %d).", chemin, col->source ? col->source : col->nom, n->ligne);
      voulue[trouve] = col;
      if (c) ht_ajouter_c(sql, ", ");
      /* Une case vide d'une colonne de textes est un texte vide, comme dans le programme Node. */
      if (strcmp(col->type, "texte") == 0) { ht_ajouter_c(sql, "coalesce("); ht_nom_sql(sql, cases[trouve]); ht_ajouter_c(sql, ", '')"); }
      else ht_nom_sql(sql, cases[trouve]);
      ht_ajouter_c(sql, " AS ");
      ht_nom_sql(sql, col->nom);
    }
    ht_ajouter_c(sql, ", ordinality AS __rang FROM read_csv(?{0}, delim=");
    char sep[2] = { separateur, 0 };
    ht_texte_sql(sql, sep);
    ht_ajouter_c(sql, n->sans_entete ? ", header=false" : ", header=true");
    if (virgule) ht_ajouter_c(sql, ", decimal_separator=','");
    ht_ajouter_c(sql, ", quote='\"', escape='\"', columns={");
    for (size_t i = 0; i < ncases; i++) {
      if (i) ht_ajouter_c(sql, ", ");
      ht_texte_sql(sql, cases[i]);
      ht_ajouter_c(sql, ": ");
      ht_texte_sql(sql, voulue[i] ? ht_type_sql(voulue[i]->type) : "VARCHAR");
    }
    ht_ajouter_c(sql, "}) WITH ORDINALITY");
    for (size_t i = 0; i < ncases; i++) { free(cases[i]); free(noms[i]); }
    free(cases);
    free(noms);
    free(voulue);
    return;
  }
  for (size_t c = 0; c < n->ncol; c++) {
    const HColT *col = &n->col[c];
    if (c) ht_ajouter_c(sql, ", ");
    if (strcmp(format, "parquet") == 0) {
      ht_ajouter_c(sql, "CAST(");
      ht_nom_sql(sql, col->source ? col->source : col->nom);
      ht_ajouter_f(sql, " AS %s)", ht_type_sql(col->type));
    } else ht_nom_sql(sql, col->source ? col->source : col->nom);
    ht_ajouter_c(sql, " AS ");
    ht_nom_sql(sql, col->nom);
  }
  if (strcmp(format, "parquet") == 0) {
    /* Un seul fichier : son numéro de ligne, lu en parallèle. Avec « * », l'ordre de lecture. */
    if (!strpbrk(chemin, "*?[")) { ht_ajouter_c(sql, ", file_row_number + 1 AS __rang FROM read_parquet(?{0}, file_row_number=true)"); return; }
    ht_ajouter_c(sql, ", ordinality AS __rang FROM read_parquet(?{0}) WITH ORDINALITY");
    return;
  }
  size_t l = strlen(chemin);
  bool lignes = (l >= 6 && strcmp(chemin + l - 6, ".jsonl") == 0) || (l >= 7 && strcmp(chemin + l - 7, ".ndjson") == 0);
  ht_ajouter_f(sql, ", ordinality AS __rang FROM read_json(?{0}, format='%s', columns={", lignes ? "newline_delimited" : "array");
  for (size_t c = 0; c < n->ncol; c++) {
    if (c) ht_ajouter_c(sql, ", ");
    ht_texte_sql(sql, n->col[c].source ? n->col[c].source : n->col[c].nom);
    ht_ajouter_c(sql, ": ");
    ht_texte_sql(sql, ht_type_sql(n->col[c].type));
  }
  ht_ajouter_c(sql, "}) WITH ORDINALITY");
}

/* ─── La requête d'un tableau ─────────────────────────────────────────── */

typedef struct { HtTexte ctes; size_t nval, cap; HValeur *val; size_t nnoms; HTab **cles; char **noms; } HtRequete;

static void ht_parametre(HtRequete *q, HValeur v) {
  if (q->nval == q->cap) q->val = h_memoire_agrandir(q->val, (q->cap = q->cap * 2 + 8) * sizeof *q->val);
  q->val[q->nval++] = v;
}

/* Un fragment : ses « ?{n} » deviennent « $k » (k à partir de « decalage »), ses « {0} » et « {1} » le nom des entrées. */
static void ht_remplacer(HtTexte *sortie, const char *fragment, size_t decalage, const char *e0, const char *e1) {
  for (const char *p = fragment; *p; p++) {
    if (p[0] == '?' && p[1] == '{') {
      char *fin;
      long r = strtol(p + 2, &fin, 10);
      if (*fin == '}') { ht_ajouter_f(sortie, "$%zu", decalage + (size_t)r + 1); p = fin; continue; }
    }
    if (p[0] == '{' && (p[1] == '0' || p[1] == '1') && p[2] == '}') {
      ht_ajouter_c(sortie, p[1] == '0' ? e0 : e1);
      p += 2;
      continue;
    }
    ht_ajouter(sortie, p, 1);
  }
}

static void ht_preparer_croise(HTab *t);
static const char *ht_nommer(HtRequete *q, HTab *t);

static const char *ht_nommer(HtRequete *q, HTab *t) {
  for (size_t i = 0; i < q->nnoms; i++) if (q->cles[i] == t) return q->noms[i];
  const HNoeudT *n = t->n;
  const char *e0 = t->source.genre == H_EXTERNE ? ht_nommer(q, (HTab *)t->source.v.o) : "";
  const char *e1 = t->autre.genre == H_EXTERNE ? ht_nommer(q, (HTab *)t->autre.v.o) : "";
  HtTexte sql = { 0 };
  ht_ajouter(&sql, "", 0);
  size_t decalage = q->nval;
  if (strcmp(n->op, "lire") == 0) {
    if (t->val[0].genre != H_TEXTE) h_erreur("« lire tableau » attend le chemin du fichier (ligne %d).", n->ligne);
    HtTexte lecture = { 0 };
    ht_ajouter(&lecture, "", 0);
    ht_lecture_sql(&lecture, n, ht_car(t->val[0]));
    ht_remplacer(&sql, lecture.c, decalage, e0, e1);
    free(lecture.c);
    ht_parametre(q, t->val[0]);
  } else if (strcmp(n->op, "liste") == 0) {
    HValeur liste = t->val[0];
    if (liste.genre != H_LISTE) h_erreur("« en tableau de » attend une liste de fiches (ligne %d).", n->ligne);
    HListe *l = (HListe *)liste.v.o;
    ht_ajouter_c(&sql, "SELECT ");
    for (size_t c = 0; c < n->ncol; c++) {
      if (c) ht_ajouter_c(&sql, ", ");
      if (l->nombre) ht_ajouter_f(&sql, "CAST(c%zu AS %s) AS ", c, ht_type_sql(n->col[c].type));
      else ht_ajouter_f(&sql, "CAST(NULL AS %s) AS ", ht_type_sql(n->col[c].type));
      ht_nom_sql(&sql, n->col[c].nom);
    }
    if (!l->nombre) ht_ajouter_c(&sql, ", 0 AS __rang WHERE false");
    else {
      ht_ajouter_c(&sql, ", __rang FROM (VALUES ");
      for (size_t i = 0; i < l->nombre; i++) {
        ht_ajouter_c(&sql, i ? ", (" : "(");
        for (size_t c = 0; c < n->ncol; c++) {
          ht_parametre(q, h_champ_facultatif(l->elements[i], n->col[c].js ? n->col[c].js : n->col[c].nom));
          ht_ajouter_f(&sql, "$%zu, ", q->nval);
        }
        ht_ajouter_f(&sql, "%zu)", i + 1);
      }
      ht_ajouter_c(&sql, ") AS v(");
      for (size_t c = 0; c < n->ncol; c++) ht_ajouter_f(&sql, "c%zu, ", c);
      ht_ajouter_c(&sql, "__rang)");
    }
  } else if (strcmp(n->op, "croise") == 0) {
    ht_preparer_croise(t);
    HtTexte f = { 0 };
    ht_ajouter_c(&f, "SELECT ");
    ht_ajouter_c(&f, n->lignes_sql);
    ht_ajouter_c(&f, " AS ");
    ht_nom_sql(&f, n->lignes_nom);
    for (size_t i = 0; i < t->nent; i++) {
      HtTexte filtre = { 0 };
      ht_ajouter_c(&filtre, n->entetes_sql);
      ht_ajouter_f(&filtre, " IS NOT DISTINCT FROM ?{%zu}", t->nval + i);
      ht_ajouter_c(&f, ", CASE WHEN count(*) FILTER (WHERE ");
      ht_ajouter_c(&f, filtre.c);
      ht_ajouter_c(&f, ") = 0 THEN NULL ELSE ");
      for (const char *p = n->calcul_sql; *p; p++) {
        if (strncmp(p, "{filtre}", 8) == 0) { ht_ajouter_c(&f, filtre.c); p += 7; }
        else ht_ajouter(&f, p, 1);
      }
      ht_ajouter_f(&f, " END AS \"__case%zu\"", i + 1);
      free(filtre.c);
    }
    ht_ajouter_c(&f, ", min(__rang) AS __rang FROM {0} GROUP BY ");
    ht_ajouter_c(&f, n->lignes_sql);
    ht_remplacer(&sql, f.c, decalage, e0, e1);
    free(f.c);
    for (size_t i = 0; i < t->nval; i++) ht_parametre(q, t->val[i]);
    for (size_t i = 0; i < t->nent; i++) ht_parametre(q, t->ent[i]);
  } else if (strcmp(n->op, "sql") == 0) {
    /* Chaque tableau nommé dans le SQL devient une table de ce nom, dans son ordre et sans sa colonne cachée. */
    for (size_t i = 0; i < t->ntab; i++) {
      const char *nom = ht_nommer(q, ht_de(t->tab[i], n->ligne));
      ht_ajouter_c(&q->ctes, q->ctes.n ? ",\n" : "");
      ht_nom_sql(&q->ctes, n->tables[i]);
      ht_ajouter_f(&q->ctes, " AS (SELECT * EXCLUDE (__rang) FROM %s ORDER BY __rang)", nom);
    }
    decalage = q->nval;
    HtTexte f = { 0 };
    ht_ajouter_c(&f, "SELECT ");
    for (size_t c = 0; c < n->ncol; c++) {
      if (c) ht_ajouter_c(&f, ", ");
      ht_ajouter_c(&f, "CAST(");
      ht_nom_sql(&f, n->col[c].nom);
      ht_ajouter_f(&f, " AS %s) AS ", ht_type_sql(n->col[c].type));
      ht_nom_sql(&f, n->col[c].nom);
    }
    ht_ajouter_c(&f, ", __rang FROM (SELECT *, row_number() OVER () AS __rang FROM (");
    ht_ajouter_c(&f, n->requete);
    ht_ajouter_c(&f, "))");
    ht_remplacer(&sql, f.c, decalage, e0, e1);
    free(f.c);
    for (size_t i = 0; i < t->nval; i++) ht_parametre(q, t->val[i]);
  } else {
    ht_remplacer(&sql, n->sql, decalage, e0, e1);
    for (size_t i = 0; i < t->nval; i++) ht_parametre(q, t->val[i]);
  }
  char nom[32];
  snprintf(nom, sizeof nom, "__t%zu", q->nnoms + 1);
  ht_ajouter_c(&q->ctes, q->ctes.n ? ",\n" : "");
  ht_ajouter_c(&q->ctes, nom);
  ht_ajouter_c(&q->ctes, " AS (");
  ht_ajouter_c(&q->ctes, sql.c);
  ht_ajouter_c(&q->ctes, ")");
  free(sql.c);
  q->cles = realloc(q->cles, (q->nnoms + 1) * sizeof *q->cles);
  q->noms = realloc(q->noms, (q->nnoms + 1) * sizeof *q->noms);
  q->cles[q->nnoms] = t;
  q->noms[q->nnoms] = strdup(nom);
  return q->noms[q->nnoms++];
}

/* La requête d'un tableau : « WITH … » puis « fin » (où « %s » est le nom du dernier) ; « envelopper » : COPY (…) TO …. */
static HtResultat ht_requete(HTab *t, const char *fin, size_t nfin, const HValeur *valfin, const char *avant, const char *apres) {
  HtRequete q = { 0 };
  ht_ajouter(&q.ctes, "", 0);
  const char *dernier = ht_nommer(&q, t);
  size_t decalage = q.nval;
  HtTexte suite = { 0 };
  ht_ajouter(&suite, "", 0);
  HtTexte modele = { 0 };
  for (const char *p = fin; *p; p++) {
    if (p[0] == '%' && p[1] == 's') { ht_ajouter_c(&modele, dernier); p++; }
    else ht_ajouter(&modele, p, 1);
  }
  ht_remplacer(&suite, modele.c ? modele.c : "", decalage, "", "");
  free(modele.c);
  for (size_t i = 0; i < nfin; i++) ht_parametre(&q, valfin[i]);
  HtTexte tout = { 0 };
  ht_ajouter_c(&tout, avant ? avant : "");
  ht_ajouter_c(&tout, "WITH ");
  ht_ajouter_c(&tout, q.ctes.c);
  ht_ajouter_c(&tout, "\n");
  ht_ajouter_c(&tout, suite.c);
  ht_ajouter_c(&tout, apres ? apres : "");
  HtResultat r = ht_executer(tout.c, q.nval, q.val);
  free(tout.c);
  free(suite.c);
  free(q.ctes.c);
  free(q.val);
  for (size_t i = 0; i < q.nnoms; i++) free(q.noms[i]);
  free(q.noms);
  free(q.cles);
  return r;
}

/* Le texte d'une valeur dans un nom de colonne (« 2026-01-01 », « 12 », « vrai »). */
static char *ht_nom_d_en_tete(HValeur v) {
  if (v.genre == H_BOOLEEN) return strdup(v.v.b ? "vrai" : "faux");
  HValeur t = h_en_texte(v);
  return strdup(ht_car(t));
}

/* Un tableau croisé : les valeurs distinctes de la seconde clé (ordre français pour des textes), et ses colonnes. */
static void ht_preparer_croise(HTab *t) {
  if (t->prepare) return;
  const HNoeudT *n = t->n;
  /* Le SQL des clés vient du compilateur ; il peut contenir « % » (un reste) : jamais en format de printf. */
  HtTexte fin = { 0 };
  ht_ajouter_c(&fin, "SELECT e FROM (SELECT DISTINCT ");
  ht_ajouter_c(&fin, n->entetes_sql);
  ht_ajouter_c(&fin, " AS e FROM %s) WHERE e IS NOT NULL ORDER BY e");
  if (strcmp(n->entetes_type, "texte") == 0) ht_ajouter_c(&fin, " COLLATE fr");
  HtResultat r = ht_requete(ht_de(t->source, n->ligne), fin.c, t->nval, t->val, NULL, NULL);
  free(fin.c);
  t->nent = r.nlig;
  t->ent = malloc((r.nlig ? r.nlig : 1) * sizeof *t->ent);
  t->ncols = r.nlig + 1;
  t->cols = calloc(t->ncols, sizeof *t->cols);
  t->noms_cols = calloc(t->ncols, sizeof *t->noms_cols);
  t->cols[0] = n->col[0];
  for (size_t i = 0; i < r.nlig; i++) {
    t->ent[i] = r.cases[i];
    h_garder(t->ent[i]);
    t->noms_cols[i + 1] = ht_nom_d_en_tete(r.cases[i]);
    t->cols[i + 1] = (HColT){ t->noms_cols[i + 1], n->calcul_type, t->noms_cols[i + 1], NULL };
  }
  ht_resultat_liberer(&r);
  t->prepare = true;
}

/* Les lignes d'un tableau (« limite » : au plus tant de lignes, 0 pour toutes), dans son ordre. */
static HtResultat ht_lignes(HTab *t, size_t limite) {
  if (strcmp(t->n->op, "croise") == 0) ht_preparer_croise(t);
  HtTexte fin = { 0 };
  ht_ajouter_c(&fin, "SELECT ");
  size_t ncol = ht_ncol(t);
  const HColT *col = ht_col(t);
  bool croise = strcmp(t->n->op, "croise") == 0;
  for (size_t c = 0; c < ncol; c++) {
    if (c) ht_ajouter_c(&fin, ", ");
    if (croise && c) ht_ajouter_f(&fin, "\"__case%zu\"", c);
    else ht_nom_sql(&fin, col[c].nom);
  }
  ht_ajouter_c(&fin, " FROM %s ORDER BY __rang");
  if (limite) ht_ajouter_f(&fin, " LIMIT %zu", limite);
  HtResultat r = ht_requete(t, fin.c, 0, NULL, NULL, NULL);
  free(fin.c);
  return r;
}

static HValeur ht_fiche_de(HTab *t, HtResultat *r, size_t i) {
  size_t ncol = ht_ncol(t);
  const HColT *col = ht_col(t);
  HChamp *champs = malloc((ncol ? ncol : 1) * sizeof *champs);
  for (size_t c = 0; c < ncol; c++) champs[c] = (HChamp){ col[c].js ? col[c].js : col[c].nom, r->cases[i * r->ncol + c] };
  HValeur f = h_fiche(ncol, champs);
  free(champs);
  return f;
}

/* ─── Les lectures ────────────────────────────────────────────────────── */

HValeur ht_liste(HValeur v) {
  HTab *t = ht_de(v, h_ligne);
  HtResultat r = ht_lignes(t, 0);
  HValeur *fiches = malloc((r.nlig ? r.nlig : 1) * sizeof *fiches);
  for (size_t i = 0; i < r.nlig; i++) fiches[i] = ht_fiche_de(t, &r, i);
  HValeur liste = h_liste(r.nlig, fiches);
  free(fiches);
  ht_resultat_liberer(&r);
  return liste;
}

HValeur ht_fiche(HValeur v) {
  HTab *t = ht_de(v, h_ligne);
  HtResultat r = ht_lignes(t, 1);
  HValeur f = r.nlig ? ht_fiche_de(t, &r, 0) : H_RIEN_V;
  ht_resultat_liberer(&r);
  return f;
}

static double ht_scalaire(HTab *t, const char *fin) {
  HtResultat r = ht_requete(t, fin, 0, NULL, NULL, NULL);
  double n = r.nlig && r.cases[0].genre == H_NOMBRE ? r.cases[0].v.n : 0;
  ht_resultat_liberer(&r);
  return n;
}

HValeur ht_nombre(HValeur v) { return h_nombre(ht_scalaire(ht_de(v, h_ligne), "SELECT count(*) AS n FROM %s")); }

HValeur ht_manquants(HValeur v, const char *nom) {
  HtTexte fin = { 0 };
  ht_ajouter_c(&fin, "SELECT count(*) - count(");
  ht_nom_sql(&fin, nom);
  ht_ajouter_c(&fin, ") AS n FROM %s");
  double n = ht_scalaire(ht_de(v, h_ligne), fin.c);
  free(fin.c);
  return h_nombre(n);
}

HValeur ht_colonne(HValeur v, const char *nom) {
  HTab *t = ht_de(v, h_ligne);
  HtTexte fin = { 0 };
  ht_ajouter_c(&fin, "SELECT ");
  ht_nom_sql(&fin, nom);
  ht_ajouter_c(&fin, " AS c FROM %s ORDER BY __rang");
  HtResultat r = ht_requete(t, fin.c, 0, NULL, NULL, NULL);
  free(fin.c);
  HValeur *valeurs = malloc((r.nlig ? r.nlig : 1) * sizeof *valeurs);
  for (size_t i = 0; i < r.nlig; i++) valeurs[i] = r.cases[i];
  HValeur liste = h_liste(r.nlig, valeurs);
  free(valeurs);
  ht_resultat_liberer(&r);
  return liste;
}

HValeur ht_agregat(HValeur v, const char *operation, const char *nom) {
  HTab *t = ht_de(v, h_ligne);
  const char *calcul = strcmp(operation, "somme") == 0 ? "coalesce(sum(c), 0)" : strcmp(operation, "moyenne") == 0 ? "avg(c)" : strcmp(operation, "minimum") == 0 ? "min(c)"
    : strcmp(operation, "maximum") == 0 ? "max(c)" : strcmp(operation, "mediane") == 0 ? "median(c)" : strcmp(operation, "ecartType") == 0 ? "stddev_pop(c)" : "count(c)";
  HtTexte fin = { 0 };
  ht_ajouter_f(&fin, "SELECT count(c) AS n, %s AS v FROM (SELECT ", calcul);
  ht_nom_sql(&fin, nom);
  ht_ajouter_c(&fin, " AS c FROM %s)");
  HtResultat r = ht_requete(t, fin.c, 0, NULL, NULL, NULL);
  free(fin.c);
  double n = r.cases[0].v.n;
  HValeur resultat = r.cases[1];
  h_garder(resultat);
  ht_resultat_liberer(&r);
  /* Comme sur une liste : une colonne sans valeur donne 0, sauf la médiane et l'écart type, qui en demandent une. */
  if (n == 0) {
    h_lacher(resultat);
    bool med = strcmp(operation, "mediane") == 0;
    if (med || strcmp(operation, "ecartType") == 0) h_erreur("« %s » se calcule sur une colonne qui a au moins un nombre ; « %s » n’en a pas.", med ? "mediane de" : "ecart type de", nom);
    return h_nombre(0);
  }
  return h_temporaire(resultat);
}

/* ─── Afficher et écrire ──────────────────────────────────────────────── */

static size_t ht_points(const char *s) {
  size_t n = 0;
  for (const unsigned char *p = (const unsigned char *)s; *p; p++) if ((*p & 0xC0) != 0x80) n++;
  return n;
}

static char *ht_case_texte(HValeur v) {
  if (v.genre == H_RIEN) return strdup("");
  if (v.genre == H_BOOLEEN) return strdup(v.v.b ? "vrai" : "faux");
  return strdup(ht_car(h_en_texte(v)));
}

/* « afficher t » : les 20 premières lignes en colonnes, et le nombre de lignes (comme le programme Node). */
static HValeur ht_en_texte(HObjet *o) {
  HTab *t = (HTab *)o;
  HValeur tv = { .genre = H_EXTERNE, .v.o = o };
  double total = ht_nombre(tv).v.n;
  HtResultat r = ht_lignes(t, 20);
  size_t ncol = ht_ncol(t);
  const HColT *col = ht_col(t);
  char **cases = calloc((r.nlig + 1) * (ncol ? ncol : 1), sizeof *cases);
  size_t *largeurs = calloc(ncol ? ncol : 1, sizeof *largeurs);
  for (size_t c = 0; c < ncol; c++) {
    cases[c] = strdup(col[c].nom);
    largeurs[c] = ht_points(cases[c]);
  }
  for (size_t i = 0; i < r.nlig; i++) for (size_t c = 0; c < ncol; c++) {
    char *s = ht_case_texte(r.cases[i * r.ncol + c]);
    cases[(i + 1) * ncol + c] = s;
    if (ht_points(s) > largeurs[c]) largeurs[c] = ht_points(s);
  }
  HtTexte sortie = { 0 };
  ht_ajouter(&sortie, "", 0);
  for (size_t i = 0; i <= r.nlig + 1; i++) {
    HtTexte rangee = { 0 };
    ht_ajouter(&rangee, "", 0);
    for (size_t c = 0; c < ncol; c++) {
      if (c) ht_ajouter_c(&rangee, "  ");
      if (i == 1) { for (size_t k = 0; k < largeurs[c]; k++) ht_ajouter_c(&rangee, "─"); continue; }
      const char *s = cases[(i ? i - 1 : 0) * ncol + c];
      size_t marge = largeurs[c] - ht_points(s);
      bool nombre = strcmp(col[c].type, "nombre") == 0 || strcmp(col[c].type, "entier") == 0;
      if (nombre) for (size_t k = 0; k < marge; k++) ht_ajouter_c(&rangee, " ");
      ht_ajouter_c(&rangee, s);
      if (!nombre) for (size_t k = 0; k < marge; k++) ht_ajouter_c(&rangee, " ");
    }
    while (rangee.n && rangee.c[rangee.n - 1] == ' ') rangee.c[--rangee.n] = '\0';
    ht_ajouter_c(&sortie, rangee.c);
    ht_ajouter_c(&sortie, "\n");
    free(rangee.c);
  }
  char *nombre_total = strdup(ht_car(h_en_texte(h_nombre(total))));
  if (total > (double)r.nlig) ht_ajouter_f(&sortie, "… %s lignes en tout", nombre_total);
  else ht_ajouter_f(&sortie, "%s %s", nombre_total, total > 1 ? "lignes" : "ligne");
  free(nombre_total);
  for (size_t i = 0; i < (r.nlig + 1) * ncol; i++) free(cases[i]);
  free(cases);
  free(largeurs);
  ht_resultat_liberer(&r);
  HValeur texte = h_texte_n(sortie.c, sortie.n);
  free(sortie.c);
  return texte;
}

/* Une case d'un CSV écrit : « ; » entre les cases, virgule décimale, guillemets si besoin. */
static void ht_case_csv(HtTexte *e, HValeur v) {
  if (v.genre == H_RIEN) return;
  if (v.genre == H_BOOLEEN) { ht_ajouter_c(e, v.v.b ? "true" : "false"); return; }
  if (v.genre == H_NOMBRE || v.genre == H_ENTIER) {
    char *s = strdup(ht_car(h_en_texte(v)));
    char *point = strchr(s, '.');
    if (point) *point = ',';
    ht_ajouter_c(e, s);
    free(s);
    return;
  }
  const char *s = ht_car(v);
  if (!strpbrk(s, ";\"\r\n")) { ht_ajouter_c(e, s); return; }
  ht_ajouter_c(e, "\"");
  for (const char *p = s; *p; p++) {
    if (*p == '"') ht_ajouter_c(e, "\"\"");
    else ht_ajouter(e, p, 1);
  }
  ht_ajouter_c(e, "\"");
}

static void ht_json_valeur(HtTexte *e, HValeur v) {
  if (v.genre == H_RIEN) { ht_ajouter_c(e, "null"); return; }
  if (v.genre == H_BOOLEEN) { ht_ajouter_c(e, v.v.b ? "true" : "false"); return; }
  if (v.genre == H_NOMBRE || v.genre == H_ENTIER) { ht_ajouter_c(e, ht_car(h_en_texte(v))); return; }
  ht_ajouter_c(e, "\"");
  for (const unsigned char *p = (const unsigned char *)ht_car(v); *p; p++) {
    if (*p == '"') ht_ajouter_c(e, "\\\"");
    else if (*p == '\\') ht_ajouter_c(e, "\\\\");
    else if (*p == '\n') ht_ajouter_c(e, "\\n");
    else if (*p == '\r') ht_ajouter_c(e, "\\r");
    else if (*p == '\t') ht_ajouter_c(e, "\\t");
    else if (*p < 0x20) ht_ajouter_f(e, "\\u%04x", *p);
    else ht_ajouter(e, (const char *)p, 1);
  }
  ht_ajouter_c(e, "\"");
}

/* « ecrire t dans le fichier "x.csv" » : CSV (« ; » et virgule décimale), JSON, JSON par lignes ou Parquet. */
static void ht_ecrire(HObjet *o, HValeur chemin_v) {
  HTab *t = (HTab *)o;
  const char *chemin = ht_car(h_en_texte(chemin_v));
  size_t l = strlen(chemin);
  const char *format = (l >= 8 && strcmp(chemin + l - 8, ".parquet") == 0) ? "parquet" : (l >= 6 && strcmp(chemin + l - 6, ".jsonl") == 0) || (l >= 7 && strcmp(chemin + l - 7, ".ndjson") == 0) ? "jsonl"
    : (l >= 5 && strcmp(chemin + l - 5, ".json") == 0) ? "json" : (l >= 4 && (strcmp(chemin + l - 4, ".csv") == 0 || strcmp(chemin + l - 4, ".txt") == 0)) ? "csv" : NULL;
  if (!format) h_erreur("« ecrire … dans le fichier » : un tableau s’écrit dans un fichier .csv, .json, .jsonl ou .parquet (« %s »).", chemin);
  bool croise = strcmp(t->n->op, "croise") == 0;
  if (croise) ht_preparer_croise(t);
  size_t ncol = ht_ncol(t);
  const HColT *col = ht_col(t);
  /* Un tableau croisé est petit, et ses noms de colonnes viennent des données : il s'écrit ici, ligne par ligne. */
  if (!croise || strcmp(format, "parquet") == 0) {
    HtTexte fin = { 0 };
    ht_ajouter_c(&fin, "SELECT ");
    for (size_t c = 0; c < ncol; c++) {
      if (c) ht_ajouter_c(&fin, ", ");
      /* DuckDB n'écrit pas la virgule décimale : les nombres d'un CSV deviennent du texte « 12,5 ». */
      if (strcmp(format, "csv") == 0 && strcmp(col[c].type, "nombre") == 0) {
        ht_ajouter_c(&fin, "replace(CAST(");
        ht_nom_sql(&fin, col[c].nom);
        ht_ajouter_c(&fin, " AS VARCHAR), '.', ',') AS ");
      } else if (croise && c) ht_ajouter_f(&fin, "\"__case%zu\" AS ", c);
      ht_nom_sql(&fin, col[c].nom);
    }
    ht_ajouter_c(&fin, " FROM %s ORDER BY __rang");
    HtTexte apres = { 0 };
    ht_ajouter_c(&apres, ") TO ");
    ht_texte_sql(&apres, chemin);
    ht_ajouter_c(&apres, strcmp(format, "csv") == 0 ? " (HEADER, DELIMITER ';')" : strcmp(format, "parquet") == 0 ? " (FORMAT parquet)" : strcmp(format, "json") == 0 ? " (FORMAT json, ARRAY true)" : " (FORMAT json)");
    HtResultat r = ht_requete(t, fin.c, 0, NULL, "COPY (", apres.c);
    ht_resultat_liberer(&r);
    free(fin.c);
    free(apres.c);
    return;
  }
  HtResultat r = ht_lignes(t, 0);
  HtTexte e = { 0 };
  ht_ajouter(&e, "", 0);
  if (strcmp(format, "csv") == 0) {
    for (size_t c = 0; c < ncol; c++) { if (c) ht_ajouter_c(&e, ";"); ht_case_csv(&e, h_texte(col[c].nom)); }
    ht_ajouter_c(&e, "\n");
    for (size_t i = 0; i < r.nlig; i++) {
      for (size_t c = 0; c < ncol; c++) { if (c) ht_ajouter_c(&e, ";"); ht_case_csv(&e, r.cases[i * r.ncol + c]); }
      ht_ajouter_c(&e, "\n");
    }
  } else {
    bool lignes = strcmp(format, "jsonl") == 0;
    if (!lignes) ht_ajouter_c(&e, "[\n");
    for (size_t i = 0; i < r.nlig; i++) {
      ht_ajouter_c(&e, lignes ? "{" : (i ? ",\n {" : " {"));
      for (size_t c = 0; c < ncol; c++) {
        if (c) ht_ajouter_c(&e, ",");
        ht_json_valeur(&e, h_texte(col[c].nom));
        ht_ajouter_c(&e, ":");
        ht_json_valeur(&e, r.cases[i * r.ncol + c]);
      }
      ht_ajouter_c(&e, lignes ? "}\n" : "}");
    }
    if (!lignes) ht_ajouter_c(&e, r.nlig ? "\n]\n" : "]\n");
  }
  ht_resultat_liberer(&r);
  FILE *f = fopen(chemin, "wb");
  if (!f) h_erreur("« ecrire … dans le fichier » : impossible d'écrire « %s ».", chemin);
  fwrite(e.c, 1, e.n, f);
  fclose(f);
  free(e.c);
}
`;
