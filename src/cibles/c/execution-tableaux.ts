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
import { MACROS_SQL } from '../commun/tableaux-sql.js';

/** Un texte en chaîne C (« "…" »). */
const chaineC = (texte: string) => `"${texte.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

export const C_TABLEAUX_H = String.raw`/*
 * humalis-tableaux.h : les tableaux de données (DuckDB), pour programme.c.
 */
#ifndef HUMALIS_TABLEAUX_H
#define HUMALIS_TABLEAUX_H

#include "humalis.h"

/** Une colonne : son nom Humalis, son type (texte, nombre, entier, decimal, booleen, date), son nom de fiche, son nom dans le fichier. */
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
#include <math.h>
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

/* Un morceau mis en forme, de toute longueur (un nom de colonne ou un chemin peut être long). */
static void ht_ajouter_f(HtTexte *t, const char *format, ...) {
  char tampon[256];
  va_list a, b;
  va_start(a, format);
  va_copy(b, a);
  int n = vsnprintf(tampon, sizeof tampon, format, a);
  va_end(a);
  if (n >= (int)sizeof tampon) {
    char *long_ = malloc((size_t)n + 1);
    if (!long_) h_erreur("la mémoire est pleine.");
    vsnprintf(long_, (size_t)n + 1, format, b);
    ht_ajouter(t, long_, (size_t)n);
    free(long_);
  } else ht_ajouter(t, tampon, (size_t)(n < 0 ? 0 : n));
  va_end(b);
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

/* Les macros que la connexion crée en s'ouvrant (src/cibles/commun/tableaux-sql.ts). */
static const char *const ht_macros[] = {
${MACROS_SQL.map((m) => '  ' + chaineC(m)).join(',\n')},
};

/* La connexion refuse toute extension à installer ou à charger d'elle-même, puis verrouille ses réglages. */
static void ht_ouvrir(void) {
  if (ht_ouverte) return;
  duckdb_config reglages;
  if (duckdb_create_config(&reglages) == DuckDBError) h_erreur("DuckDB n’a pas pu démarrer.");
  duckdb_set_config(reglages, "autoinstall_known_extensions", "false");
  duckdb_set_config(reglages, "autoload_known_extensions", "false");
  duckdb_set_config(reglages, "allow_unsigned_extensions", "false");
  duckdb_set_config(reglages, "allow_community_extensions", "false");
  duckdb_set_config(reglages, "allow_persistent_secrets", "false");
  duckdb_set_config(reglages, "disabled_filesystems", "HTTPFileSystem,S3FileSystem,HuggingFaceFileSystem");
  char *probleme = NULL;
  if (duckdb_open_ext(NULL, &ht_base, reglages, &probleme) == DuckDBError) {
    duckdb_destroy_config(&reglages);
    h_erreur("DuckDB n’a pas pu démarrer : %s", probleme ? probleme : "");
  }
  duckdb_destroy_config(&reglages);
  if (duckdb_connect(ht_base, &ht_cnx) == DuckDBError) h_erreur("DuckDB n’a pas pu démarrer.");
  duckdb_result r;
  /* Les macros de Humalis (la division exacte des décimaux…), puis les réglages verrouillés. */
  for (size_t i = 0; i < sizeof ht_macros / sizeof *ht_macros; i++) {
    if (duckdb_query(ht_cnx, ht_macros[i], &r) == DuckDBError) h_erreur("DuckDB n’a pas pu démarrer : %s", duckdb_result_error(&r));
    duckdb_destroy_result(&r);
  }
  duckdb_query(ht_cnx, "SET lock_configuration = true", &r);
  duckdb_destroy_result(&r);
  ht_ouverte = true;
  atexit(ht_fermer);
}

/* Un message de DuckDB : celui de Humalis s'il en vient (« division par zéro (ligne 12). »), sinon dit tel quel. */
H_SANS_RETOUR static void ht_echec(const char *message) {
  /* Une erreur levée par le SQL de Humalis (error('… (ligne 12).')) : son texte entier, sans l'en-tête de DuckDB. */
  size_t longueur = strlen(message);
  while (longueur && (message[longueur - 1] == '\n' || message[longueur - 1] == ' ')) longueur--;
  const char *notre = strstr(message, "(ligne ");
  if (notre && longueur >= 2 && message[longueur - 1] == '.' && message[longueur - 2] == ')') {
    const char *entete = strstr(message, "Error: ");
    const char *debut = entete && entete < notre ? entete + 7 : message;
    h_erreur("%.*s", (int)(message + longueur - debut), debut);
  }
  if (strstr(message, "Needed scale") && strstr(message, "multiplication")) h_erreur("un produit de décimaux demande plus de 38 décimales : convertissez un des facteurs (en nombre de …).");
  if (strstr(message, "Overflow in")) h_erreur("un calcul de décimaux dépasse 38 chiffres.");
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

/* Le type d'une colonne d'un résultat ; pour un DECIMAL, ses décimales et le type entier qui le range. */
typedef struct { duckdb_type type, interne; uint8_t echelle; } HtType;

/* Un entier de 128 bits (sans signe) en chiffres décimaux, par divisions successives sur quatre mots de 32 bits. */
static void ht_u128_texte(uint64_t haut, uint64_t bas, char *sortie) {
  uint32_t m[4] = { (uint32_t)(haut >> 32), (uint32_t)haut, (uint32_t)(bas >> 32), (uint32_t)bas };
  char chiffres[48];
  int n = 0;
  do {
    uint64_t reste = 0;
    for (int i = 0; i < 4; i++) {
      uint64_t x = (reste << 32) | m[i];
      m[i] = (uint32_t)(x / 10);
      reste = x % 10;
    }
    chiffres[n++] = (char)('0' + reste);
  } while (m[0] | m[1] | m[2] | m[3]);
  for (int i = 0; i < n; i++) sortie[i] = chiffres[n - 1 - i];
  sortie[n] = '\0';
}

/* Un DECIMAL de DuckDB en décimal de Humalis : son entier, écrit en chiffres, la virgule placée à ses décimales. */
static HValeur ht_decimal(const HtType *t, void *donnees, idx_t i) {
  bool negatif = false;
  uint64_t haut = 0, bas = 0;
  int64_t petit = 0;
  switch (t->interne) {
    case DUCKDB_TYPE_SMALLINT: petit = ((int16_t *)donnees)[i]; break;
    case DUCKDB_TYPE_INTEGER: petit = ((int32_t *)donnees)[i]; break;
    case DUCKDB_TYPE_BIGINT: petit = ((int64_t *)donnees)[i]; break;
    default: {
      duckdb_hugeint h = ((duckdb_hugeint *)donnees)[i];
      haut = (uint64_t)h.upper;
      bas = h.lower;
      if (h.upper < 0) {
        negatif = true;
        haut = ~haut;
        bas = ~bas + 1;
        if (bas == 0) haut++;
      }
    }
  }
  if (t->interne != DUCKDB_TYPE_HUGEINT) {
    negatif = petit < 0;
    bas = negatif ? (uint64_t)0 - (uint64_t)petit : (uint64_t)petit;
  }
  char chiffres[48], texte[64];
  ht_u128_texte(haut, bas, chiffres);
  size_t n = strlen(chiffres), e = t->echelle, k = 0;
  if (negatif) texte[k++] = '-';
  if (e == 0) {
    memcpy(texte + k, chiffres, n + 1);
  } else if (n > e) {
    memcpy(texte + k, chiffres, n - e);
    k += n - e;
    texte[k++] = '.';
    memcpy(texte + k, chiffres + n - e, e + 1);
  } else {
    /* Moins de chiffres que de décimales : « 0. », les zéros qui manquent, puis les chiffres (0.05). */
    texte[k++] = '0';
    texte[k++] = '.';
    for (size_t z = n; z < e; z++) texte[k++] = '0';
    memcpy(texte + k, chiffres, n + 1);
  }
  return h_decimal_de_texte(texte);
}

static HValeur ht_case(const HtType *t, void *donnees, idx_t i) {
  switch (t->type) {
    case DUCKDB_TYPE_DECIMAL: return ht_decimal(t, donnees, i);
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
      h_erreur("le moteur de données a rendu une valeur d’un type que Humalis ne lit pas encore (type DuckDB %d).", (int)t->type);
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
      /* Un décimal passe en texte (« 12.5 ») : le SQL le reçoit dans un CAST(… AS DECIMAL(p, e)) à sa mesure. */
      case H_DECIMAL: duckdb_bind_varchar(requete, k, ht_car(h_decimal_canonique(v, NULL, NULL))); break;
      default:
        duckdb_destroy_prepare(&requete);
        h_erreur("une valeur passée au moteur de données est un texte, un nombre, un décimal, un booléen ou rien.");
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
  HtType *types = calloc(r.ncol ? r.ncol : 1, sizeof *types);
  for (size_t c = 0; c < r.ncol; c++) {
    r.noms[c] = strdup(duckdb_column_name(&res, (idx_t)c));
    types[c].type = duckdb_column_type(&res, (idx_t)c);
    if (types[c].type == DUCKDB_TYPE_DECIMAL) {
      duckdb_logical_type logique = duckdb_column_logical_type(&res, (idx_t)c);
      types[c].echelle = duckdb_decimal_scale(logique);
      types[c].interne = duckdb_decimal_internal_type(logique);
      duckdb_destroy_logical_type(&logique);
    }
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
        HValeur v = (!valides || duckdb_validity_row_is_valid(valides, i)) ? ht_case(&types[c], donnees, i) : H_RIEN_V;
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

/* Le motif d'un décimal écrit dans un fichier (le même que dans le programme Node). */
static const char *ht_motif_decimal(bool virgule) {
  return virgule ? "^[+-]?([0-9]+(,[0-9]*)?|,[0-9]+)$" : "^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)$";
}

/*
 * Le plus grand nombre de décimales de chaque colonne décimale d'un fichier, mesuré par une première lecture en texte :
 * la colonne devient un DECIMAL(38, n) qui garde chaque chiffre.
 */
static void ht_echelles(const char *lecture, const char *chemin, size_t n, char **bruts, bool virgule, int *echelles) {
  if (!n) return;
  HtTexte sql = { 0 };
  ht_ajouter_c(&sql, "SELECT ");
  for (size_t i = 0; i < n; i++) {
    HtTexte v = { 0 };
    ht_ajouter_c(&v, "trim(");
    ht_nom_sql(&v, bruts[i]);
    ht_ajouter_c(&v, ")");
    ht_ajouter_f(&sql, "%scoalesce(max(CASE WHEN strpos(%s, '%c') > 0 THEN length(%s) - strpos(%s, '%c') ELSE 0 END), 0)", i ? ", " : "", v.c, virgule ? ',' : '.', v.c, v.c, virgule ? ',' : '.');
    free(v.c);
  }
  ht_ajouter_c(&sql, " FROM ");
  for (const char *p = lecture; *p; p++) {
    if (strncmp(p, "?{0}", 4) == 0) { ht_ajouter_c(&sql, "$1"); p += 3; }
    else ht_ajouter(&sql, p, 1);
  }
  HValeur chemin_v = h_texte(chemin);
  HtResultat r = ht_executer(sql.c, 1, &chemin_v);
  free(sql.c);
  for (size_t i = 0; i < n; i++) {
    double e = r.nlig && r.cases[i].genre == H_NOMBRE ? r.cases[i].v.n : 0;
    echelles[i] = e > 28 ? 28 : (int)e;
  }
  ht_resultat_liberer(&r);
}

/* Une case d'une colonne décimale : vérifiée par le motif, puis convertie sans arrondi (sinon, une erreur qui dit où). */
static void ht_case_decimale(HtTexte *sql, const char *brut, const char *nom, const char *chemin, bool virgule, int echelle, int ligne, int decalage) {
  HtTexte v = { 0 };
  ht_ajouter_c(&v, "trim(");
  ht_nom_sql(&v, brut);
  ht_ajouter_c(&v, ")");
  ht_ajouter_f(sql, "CASE WHEN %s IS NULL OR %s = '' THEN NULL WHEN regexp_full_match(%s, ", v.c, v.c, v.c);
  ht_texte_sql(sql, ht_motif_decimal(virgule));
  ht_ajouter_c(sql, ") THEN CAST(");
  if (virgule) ht_ajouter_f(sql, "replace(%s, ',', '.')", v.c);
  else ht_ajouter_c(sql, v.c);
  ht_ajouter_f(sql, " AS DECIMAL(38, %d)) ELSE error(", echelle);
  HtTexte morceau = { 0 };
  ht_ajouter_f(&morceau, "le fichier « %s », à sa ligne ", chemin);
  ht_texte_sql(sql, morceau.c);
  free(morceau.c);
  ht_ajouter_f(sql, " || CAST(ordinality + %d AS VARCHAR) || ", decalage);
  morceau = (HtTexte){ 0 };
  ht_ajouter_f(&morceau, ", colonne « %s » : « ", nom);
  ht_texte_sql(sql, morceau.c);
  free(morceau.c);
  ht_ajouter_f(sql, " || %s || ", v.c);
  morceau = (HtTexte){ 0 };
  ht_ajouter_f(&morceau, " » n’est pas un nombre décimal (ligne %d).", ligne);
  ht_texte_sql(sql, morceau.c);
  free(morceau.c);
  ht_ajouter_c(sql, ") END");
  free(v.c);
}

static bool ht_est(const HColT *col, const char *type) { return strcmp(col->type, type) == 0; }

/* Le nom exact d'un fichier pour DuckDB : « ventes [2026].csv » n'est pas un motif (il lirait « ventes 2.csv »). */
static HValeur ht_chemin_exact(HValeur v) {
  const char *chemin = h_chemin(v);
  if (!strpbrk(chemin, "*?[")) return v;
  HtTexte exact = { 0 };
  for (const char *p = chemin; *p; p++) {
    if (*p == '*' || *p == '?' || *p == '[') { ht_ajouter_c(&exact, "["); ht_ajouter(&exact, p, 1); ht_ajouter_c(&exact, "]"); }
    else ht_ajouter(&exact, p, 1);
  }
  HValeur r = h_texte_n(exact.c, strlen(exact.c));
  free(exact.c);
  return r;
}

/* La lecture d'un fichier en SQL : les colonnes voulues, renommées et typées, et leur ordre dans le fichier (__rang). */
static void ht_lecture_sql(HtTexte *sql, const HNoeudT *n, const char *chemin) {
  /* Une adresse n'est pas un fichier : DuckDB ne doit jamais la recevoir. */
  const char *apres = strstr(chemin, "://");
  if (apres && apres > chemin + 1 && strspn(chemin, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+.-") == (size_t)(apres - chemin)) {
    h_erreur("« %s » est une adresse : un tableau se lit dans un fichier (ligne %d).", chemin, n->ligne);
  }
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
    /* Pour chaque colonne voulue : sa place dans le fichier ; pour chaque colonne du fichier : la colonne voulue, ou aucune. */
    const HColT **voulue = calloc(ncases ? ncases : 1, sizeof *voulue);
    size_t *place = calloc(n->ncol ? n->ncol : 1, sizeof *place);
    for (size_t c = 0; c < n->ncol; c++) {
      const HColT *col = &n->col[c];
      size_t trouve = ncases;
      for (size_t i = 0; i < ncases && trouve == ncases; i++) {
        if (col->source ? strcmp(cases[i], col->source) == 0 : strcmp(noms[i], col->nom) == 0) trouve = i;
      }
      if (trouve == ncases) h_erreur("le fichier « %s » n’a pas de colonne « %s » (ligne %d).", chemin, col->source ? col->source : col->nom, n->ligne);
      voulue[trouve] = col;
      place[c] = trouve;
    }
    HtTexte lecture = { 0 };
    ht_ajouter_c(&lecture, "read_csv(?{0}, delim=");
    char sep[2] = { separateur, 0 };
    ht_texte_sql(&lecture, sep);
    ht_ajouter_c(&lecture, n->sans_entete ? ", header=false" : ", header=true");
    if (virgule) ht_ajouter_c(&lecture, ", decimal_separator=','");
    ht_ajouter_c(&lecture, ", quote='\"', escape='\"', columns={");
    for (size_t i = 0; i < ncases; i++) {
      if (i) ht_ajouter_c(&lecture, ", ");
      ht_texte_sql(&lecture, cases[i]);
      ht_ajouter_c(&lecture, ": ");
      ht_texte_sql(&lecture, voulue[i] ? ht_type_sql(voulue[i]->type) : "VARCHAR");
    }
    ht_ajouter_c(&lecture, "})");
    /* Les colonnes décimales : leurs décimales, mesurées une fois. */
    char **bruts = calloc(n->ncol ? n->ncol : 1, sizeof *bruts);
    int *echelles = calloc(n->ncol ? n->ncol : 1, sizeof *echelles);
    size_t ndec = 0;
    for (size_t c = 0; c < n->ncol; c++) if (ht_est(&n->col[c], "decimal")) bruts[ndec++] = cases[place[c]];
    ht_echelles(lecture.c, chemin, ndec, bruts, virgule, echelles);
    for (size_t c = 0, d = 0; c < n->ncol; c++) {
      const HColT *col = &n->col[c];
      if (c) ht_ajouter_c(sql, ", ");
      /* Une case vide d'une colonne de textes est un texte vide, comme dans le programme Node. */
      if (ht_est(col, "decimal")) ht_case_decimale(sql, cases[place[c]], col->nom, chemin, virgule, echelles[d++], n->ligne, n->sans_entete ? 0 : 1);
      else if (ht_est(col, "texte")) { ht_ajouter_c(sql, "coalesce("); ht_nom_sql(sql, cases[place[c]]); ht_ajouter_c(sql, ", '')"); }
      else ht_nom_sql(sql, cases[place[c]]);
      ht_ajouter_c(sql, " AS ");
      ht_nom_sql(sql, col->nom);
    }
    ht_ajouter_c(sql, ", ordinality AS __rang FROM ");
    ht_ajouter_c(sql, lecture.c);
    ht_ajouter_c(sql, " WITH ORDINALITY");
    for (size_t i = 0; i < ncases; i++) { free(cases[i]); free(noms[i]); }
    free(cases);
    free(noms);
    free(voulue);
    free(place);
    free(bruts);
    free(echelles);
    free(lecture.c);
    return;
  }
  if (strcmp(format, "parquet") == 0) {
    for (size_t c = 0; c < n->ncol; c++) {
      const HColT *col = &n->col[c];
      if (c) ht_ajouter_c(sql, ", ");
      /* Une colonne décimale garde le DECIMAL du fichier ; les autres prennent le type de leur colonne. */
      if (ht_est(col, "decimal")) ht_nom_sql(sql, col->source ? col->source : col->nom);
      else {
        ht_ajouter_c(sql, "CAST(");
        ht_nom_sql(sql, col->source ? col->source : col->nom);
        ht_ajouter_f(sql, " AS %s)", ht_type_sql(col->type));
      }
      ht_ajouter_c(sql, " AS ");
      ht_nom_sql(sql, col->nom);
    }
    ht_ajouter_c(sql, ", file_row_number + 1 AS __rang FROM read_parquet(?{0}, file_row_number=true)");
    return;
  }
  size_t l = strlen(chemin);
  bool lignes = (l >= 6 && strcmp(chemin + l - 6, ".jsonl") == 0) || (l >= 7 && strcmp(chemin + l - 7, ".ndjson") == 0);
  HtTexte lecture = { 0 };
  ht_ajouter_f(&lecture, "read_json(?{0}, format='%s', columns={", lignes ? "newline_delimited" : "array");
  for (size_t c = 0; c < n->ncol; c++) {
    if (c) ht_ajouter_c(&lecture, ", ");
    ht_texte_sql(&lecture, n->col[c].source ? n->col[c].source : n->col[c].nom);
    ht_ajouter_c(&lecture, ": ");
    ht_texte_sql(&lecture, ht_type_sql(n->col[c].type));
  }
  ht_ajouter_c(&lecture, "})");
  char **bruts = calloc(n->ncol ? n->ncol : 1, sizeof *bruts);
  int *echelles = calloc(n->ncol ? n->ncol : 1, sizeof *echelles);
  size_t ndec = 0;
  for (size_t c = 0; c < n->ncol; c++) if (ht_est(&n->col[c], "decimal")) bruts[ndec++] = (char *)(n->col[c].source ? n->col[c].source : n->col[c].nom);
  ht_echelles(lecture.c, chemin, ndec, bruts, false, echelles);
  for (size_t c = 0, d = 0; c < n->ncol; c++) {
    const HColT *col = &n->col[c];
    const char *brut = col->source ? col->source : col->nom;
    if (c) ht_ajouter_c(sql, ", ");
    if (ht_est(col, "decimal")) ht_case_decimale(sql, brut, col->nom, chemin, false, echelles[d++], n->ligne, 0);
    else ht_nom_sql(sql, brut);
    ht_ajouter_c(sql, " AS ");
    ht_nom_sql(sql, col->nom);
  }
  ht_ajouter_c(sql, ", ordinality AS __rang FROM ");
  ht_ajouter_c(sql, lecture.c);
  ht_ajouter_c(sql, " WITH ORDINALITY");
  free(bruts);
  free(echelles);
  free(lecture.c);
}

/* ─── La requête d'un tableau ─────────────────────────────────────────── */

typedef struct { HtTexte ctes; size_t nval, cap; HValeur *val; size_t nnoms; HTab **cles; char **noms; } HtRequete;

static void ht_parametre(HtRequete *q, HValeur v) {
  if (q->nval == q->cap) q->val = h_memoire_agrandir(q->val, (q->cap = q->cap * 2 + 8) * sizeof *q->val);
  q->val[q->nval++] = v;
}

/*
 * Un fragment : ses « ?{n} » deviennent « $k » (k à partir de « decalage »), ses « {0} » et « {1} » le nom des entrées.
 * Un décimal (« val », la n-ième valeur) devient « CAST($k AS DECIMAL(p, e)) », à sa mesure : rien n'est arrondi, et
 * un DECIMAL(38, 0) ne ferait pas perdre leurs décimales aux colonnes qu'on lui unit.
 */
static void ht_remplacer(HtTexte *sortie, const char *fragment, size_t decalage, const char *e0, const char *e1, size_t nval, const HValeur *val) {
  for (const char *p = fragment; *p; p++) {
    if (p[0] == '?' && p[1] == '{') {
      char *fin;
      long r = strtol(p + 2, &fin, 10);
      if (*fin == '}') {
        size_t k = decalage + (size_t)r + 1;
        if ((size_t)r < nval && val[r].genre == H_DECIMAL) {
          int chiffres = 0, echelle = 0;
          h_decimal_canonique(val[r], &chiffres, &echelle);
          int largeur = chiffres > echelle ? chiffres : echelle;
          ht_ajouter_f(sortie, "CAST($%zu AS DECIMAL(%d, %d))", k, largeur < 1 ? 1 : largeur, echelle);
        } else ht_ajouter_f(sortie, "$%zu", k);
        p = fin;
        continue;
      }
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
    ht_lecture_sql(&lecture, n, h_chemin(t->val[0]));
    ht_remplacer(&sql, lecture.c, decalage, e0, e1, 0, NULL);
    free(lecture.c);
    ht_parametre(q, ht_chemin_exact(t->val[0]));
  } else if (strcmp(n->op, "liste") == 0) {
    HValeur liste = t->val[0];
    if (liste.genre != H_LISTE) h_erreur("« en tableau de » attend une liste de fiches (ligne %d).", n->ligne);
    HListe *l = (HListe *)liste.v.o;
    ht_ajouter_c(&sql, "SELECT ");
    for (size_t c = 0; c < n->ncol; c++) {
      if (c) ht_ajouter_c(&sql, ", ");
      /* Une colonne décimale : DECIMAL(38, n), n étant le plus de décimales de ses valeurs (passées en texte). */
      char type[32];
      if (ht_est(&n->col[c], "decimal")) {
        int plus = 0;
        for (size_t i = 0; i < l->nombre; i++) {
          HValeur x = h_champ_facultatif(l->elements[i], n->col[c].js ? n->col[c].js : n->col[c].nom);
          int echelle = 0;
          if (x.genre != H_RIEN) h_decimal_canonique(h_en_decimal(x), NULL, &echelle);
          if (echelle > plus) plus = echelle;
        }
        snprintf(type, sizeof type, "DECIMAL(38, %d)", plus);
      } else snprintf(type, sizeof type, "%s", ht_type_sql(n->col[c].type));
      if (l->nombre) ht_ajouter_f(&sql, "CAST(c%zu AS %s) AS ", c, type);
      else ht_ajouter_f(&sql, "CAST(NULL AS %s) AS ", type);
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
    HValeur *toutes = malloc((t->nval + t->nent + 1) * sizeof *toutes);
    for (size_t i = 0; i < t->nval; i++) toutes[i] = t->val[i];
    for (size_t i = 0; i < t->nent; i++) toutes[t->nval + i] = t->ent[i];
    ht_remplacer(&sql, f.c, decalage, e0, e1, t->nval + t->nent, toutes);
    free(toutes);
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
      /* Une colonne décimale n'est pas convertie : elle est vérifiée à la lecture (un entier y devient un décimal). */
      if (ht_est(&n->col[c], "decimal")) ht_nom_sql(&f, n->col[c].nom);
      else {
        ht_ajouter_c(&f, "CAST(");
        ht_nom_sql(&f, n->col[c].nom);
        ht_ajouter_f(&f, " AS %s)", ht_type_sql(n->col[c].type));
      }
      ht_ajouter_c(&f, " AS ");
      ht_nom_sql(&f, n->col[c].nom);
    }
    ht_ajouter_c(&f, ", __rang FROM (SELECT *, row_number() OVER () AS __rang FROM (");
    ht_ajouter_c(&f, n->requete);
    ht_ajouter_c(&f, "\n))");
    ht_remplacer(&sql, f.c, decalage, e0, e1, t->nval, t->val);
    free(f.c);
    for (size_t i = 0; i < t->nval; i++) ht_parametre(q, t->val[i]);
  } else {
    ht_remplacer(&sql, n->sql, decalage, e0, e1, t->nval, t->val);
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
  ht_remplacer(&suite, modele.c ? modele.c : "", decalage, "", "", nfin, valfin);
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

/* Une valeur d'une colonne décimale rendue par DuckDB : un décimal, un entier (devenu décimal) ou rien. */
static HValeur ht_decimale(HValeur v, const char *nom) {
  if (v.genre == H_RIEN || v.genre == H_DECIMAL) return v;
  if (v.genre == H_ENTIER || (v.genre == H_NOMBRE && v.v.n == (double)(int64_t)v.v.n)) return h_en_decimal(v);
  h_erreur("la colonne « %s » est décimale, mais le moteur rend un nombre à virgule : dans une requête SQL, écrivez CAST(… AS DECIMAL(18, 2)).", nom);
}

static const HColT *ht_colonne_de(HTab *t, const char *nom) {
  for (size_t c = 0; c < ht_ncol(t); c++) if (strcmp(ht_col(t)[c].nom, nom) == 0) return &ht_col(t)[c];
  return NULL;
}

/* Les colonnes décimales d'un résultat : chaque case vérifiée (un entier y devient un décimal). */
static void ht_decimaliser(HtResultat *r, size_t ncol, const HColT *col) {
  for (size_t c = 0; c < ncol && c < r->ncol; c++) {
    if (!ht_est(&col[c], "decimal")) continue;
    for (size_t i = 0; i < r->nlig; i++) {
      HValeur *x = &r->cases[i * r->ncol + c];
      HValeur d = ht_decimale(*x, col[c].nom);
      h_garder(d);
      h_lacher(*x);
      *x = d;
    }
  }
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
  ht_decimaliser(&r, ncol, col);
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
  const HColT *col = ht_colonne_de(t, nom);
  bool decimale = col && ht_est(col, "decimal");
  for (size_t i = 0; i < r.nlig; i++) valeurs[i] = decimale ? ht_decimale(r.cases[i], nom) : r.cases[i];
  HValeur liste = h_liste(r.nlig, valeurs);
  free(valeurs);
  ht_resultat_liberer(&r);
  return liste;
}

HValeur ht_agregat(HValeur v, const char *operation, const char *nom) {
  HTab *t = ht_de(v, h_ligne);
  const HColT *col = ht_colonne_de(t, nom);
  bool decimale = col && ht_est(col, "decimal");
  const char *calcul = strcmp(operation, "somme") == 0 ? "coalesce(sum(c), 0)" : strcmp(operation, "moyenne") == 0 ? (decimale ? "__humalis_division(sum(c), count(c))" : "avg(c)") : strcmp(operation, "minimum") == 0 ? "min(c)"
    : strcmp(operation, "maximum") == 0 ? "max(c)" : strcmp(operation, "mediane") == 0 ? "median(c)" : strcmp(operation, "ecartType") == 0 ? "stddev_pop(c)" : "count(c)";
  HtTexte fin = { 0 };
  ht_ajouter_f(&fin, "SELECT count(c) AS n, CASE WHEN count(c) = 0 THEN NULL ELSE %s END AS v FROM (SELECT ", calcul);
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
    return decimale ? h_en_decimal(h_nombre(0)) : h_nombre(0);
  }
  if (decimale) {
    HValeur d = ht_decimale(resultat, nom);
    h_garder(d);
    h_lacher(resultat);
    resultat = d;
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
      bool nombre = ht_est(&col[c], "nombre") || ht_est(&col[c], "entier") || ht_est(&col[c], "decimal");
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

/* Vrai si « s » n'est qu'un nombre ou un numéro de téléphone (comme texteCsv du web, avec la virgule en plus). */
static int ht_est_nombre_ou_tel(const char *s) {
  const unsigned char *p = (const unsigned char *)s;
  if (*p == '+' || *p == '-') {
    if (*p == '-' && p[1] == '\0') return 1;
    p++;
  }
  if (*p == '\0') return 0;
  for (; *p; p++) {
    unsigned char c = *p;
    if ((c >= '0' && c <= '9') || c == ' ' || c == '\t' || c == '\n' || c == '\r' || c == '(' || c == ')' || c == '.' || c == ',' || c == '-') continue;
    /* Les espaces insécables d'un nombre français : U+00A0, U+2009, U+202F. */
    if (c == 0xC2 && p[1] == 0xA0) { p++; continue; }
    if (c == 0xE2 && p[1] == 0x80 && (p[2] == 0x89 || p[2] == 0xAF)) { p += 2; continue; }
    return 0;
  }
  return 1;
}

/* Une case d'un CSV écrit : « ; » entre les cases, virgule décimale, guillemets si besoin. */
static void ht_case_csv(HtTexte *e, HValeur v) {
  if (v.genre == H_RIEN) return;
  if (v.genre == H_BOOLEEN) { ht_ajouter_c(e, v.v.b ? "true" : "false"); return; }
  if (v.genre == H_NOMBRE || v.genre == H_ENTIER || v.genre == H_DECIMAL) {
    char *s = strdup(ht_car(v.genre == H_DECIMAL ? h_decimal_canonique(v, NULL, NULL) : h_en_texte(v)));
    char *point = strchr(s, '.');
    if (point) *point = ',';
    ht_ajouter_c(e, s);
    free(s);
    return;
  }
  const char *s = ht_car(v);
  int formule = (s[0] == '=' || s[0] == '+' || s[0] == '-' || s[0] == '@' || s[0] == '\t' || s[0] == '\r') && !ht_est_nombre_ou_tel(s);
  if (!strpbrk(s, ";\"\r\n")) {
    if (formule) ht_ajouter_c(e, "'");
    ht_ajouter_c(e, s);
    return;
  }
  ht_ajouter_c(e, "\"");
  if (formule) ht_ajouter_c(e, "'");
  for (const char *p = s; *p; p++) {
    if (*p == '"') ht_ajouter_c(e, "\"\"");
    else ht_ajouter(e, p, 1);
  }
  ht_ajouter_c(e, "\"");
}

static void ht_json_valeur(HtTexte *e, HValeur v) {
  if (v.genre == H_RIEN) { ht_ajouter_c(e, "null"); return; }
  if (v.genre == H_BOOLEEN) { ht_ajouter_c(e, v.v.b ? "true" : "false"); return; }
  if (v.genre == H_NOMBRE && !isfinite(v.v.n)) { ht_ajouter_c(e, "null"); return; }
  if (v.genre == H_NOMBRE || v.genre == H_ENTIER) { ht_ajouter_c(e, ht_car(h_en_texte(v))); return; }
  /* Un décimal en JSON : un texte canonique (« "12.5" »), comme partout dans Humalis. */
  if (v.genre == H_DECIMAL) v = h_decimal_canonique(v, NULL, NULL);
  ht_ajouter_c(e, "\"");
  for (const unsigned char *p = (const unsigned char *)ht_car(v); *p; p++) {
    if (*p == '"') ht_ajouter_c(e, "\\\"");
    else if (*p == '\\') ht_ajouter_c(e, "\\\\");
    else if (*p == '\n') ht_ajouter_c(e, "\\n");
    else if (*p == '\r') ht_ajouter_c(e, "\\r");
    else if (*p == '\t') ht_ajouter_c(e, "\\t");
    else if (*p == '\b') ht_ajouter_c(e, "\\b");
    else if (*p == '\f') ht_ajouter_c(e, "\\f");
    else if (*p < 0x20) ht_ajouter_f(e, "\\u%04x", *p);
    else ht_ajouter(e, (const char *)p, 1);
  }
  ht_ajouter_c(e, "\"");
}

/* Les lignes d'un résultat, en CSV, en JSON ou en JSON par lignes : le même texte que le programme Node. */
static void ht_texte_des_lignes(HtTexte *e, HtResultat *r, size_t ncol, const HColT *col, const char *format, bool *premiere) {
  bool csv = strcmp(format, "csv") == 0, lignes = strcmp(format, "jsonl") == 0;
  for (size_t i = 0; i < r->nlig; i++) {
    if (csv) {
      for (size_t c = 0; c < ncol; c++) { if (c) ht_ajouter_c(e, ";"); ht_case_csv(e, r->cases[i * r->ncol + c]); }
      ht_ajouter_c(e, "\n");
    } else {
      if (!lignes) ht_ajouter_c(e, *premiere ? "[\n " : ",\n ");
      ht_ajouter_c(e, "{");
      for (size_t c = 0; c < ncol; c++) {
        if (c) ht_ajouter_c(e, ",");
        ht_json_valeur(e, h_texte(col[c].nom));
        ht_ajouter_c(e, ":");
        ht_json_valeur(e, r->cases[i * r->ncol + c]);
      }
      ht_ajouter_c(e, lignes ? "}\n" : "}");
    }
    *premiere = false;
  }
}

/*
 * « ecrire t dans le fichier "x.csv" » : CSV (« ; » et virgule décimale), JSON (une ligne par objet), JSON par lignes
 * ou Parquet. CSV et JSON s'écrivent ici, comme dans le programme Node : le fichier est le même, octet pour octet. Les
 * lignes passent par une table temporaire, lue 100 000 à la fois. Le Parquet est écrit par DuckDB.
 */
static void ht_ecrire(HObjet *o, HValeur chemin_v) {
  HTab *t = (HTab *)o;
  const char *chemin = h_chemin(chemin_v);
  size_t l = strlen(chemin);
  const char *format = (l >= 8 && strcmp(chemin + l - 8, ".parquet") == 0) ? "parquet" : (l >= 6 && strcmp(chemin + l - 6, ".jsonl") == 0) || (l >= 7 && strcmp(chemin + l - 7, ".ndjson") == 0) ? "jsonl"
    : (l >= 5 && strcmp(chemin + l - 5, ".json") == 0) ? "json" : (l >= 4 && (strcmp(chemin + l - 4, ".csv") == 0 || strcmp(chemin + l - 4, ".txt") == 0)) ? "csv" : NULL;
  if (!format) h_erreur("« ecrire … dans le fichier » : un tableau s’écrit dans un fichier .csv, .json, .jsonl ou .parquet (« %s »).", chemin);
  bool croise = strcmp(t->n->op, "croise") == 0;
  if (croise) ht_preparer_croise(t);
  size_t ncol = ht_ncol(t);
  const HColT *col = ht_col(t);
  /* Les colonnes, dans leur ordre (un tableau croisé nomme les siennes « __case1 »… en SQL). */
  HtTexte noms = { 0 };
  for (size_t c = 0; c < ncol; c++) {
    if (c) ht_ajouter_c(&noms, ", ");
    if (croise && c) ht_ajouter_f(&noms, "\"__case%zu\" AS ", c);
    ht_nom_sql(&noms, col[c].nom);
  }
  if (strcmp(format, "parquet") == 0) {
    HtTexte fin = { 0 };
    ht_ajouter_c(&fin, "SELECT ");
    ht_ajouter_c(&fin, noms.c);
    ht_ajouter_c(&fin, " FROM %s ORDER BY __rang");
    HtTexte apres = { 0 };
    ht_ajouter_c(&apres, ") TO ");
    ht_texte_sql(&apres, chemin);
    ht_ajouter_c(&apres, " (FORMAT parquet)");
    HtResultat r = ht_requete(t, fin.c, 0, NULL, "COPY (", apres.c);
    ht_resultat_liberer(&r);
    free(fin.c);
    free(apres.c);
    free(noms.c);
    return;
  }
  /* Le calcul d'abord (une table temporaire, ou les lignes d'un tableau croisé) : une erreur ne laisse pas de fichier
     à moitié écrit. */
  HtResultat croisees = { 0 };
  if (croise) croisees = ht_lignes(t, 0);
  else {
    HtTexte fin = { 0 };
    ht_ajouter_c(&fin, "SELECT ");
    ht_ajouter_c(&fin, noms.c);
    ht_ajouter_c(&fin, ", row_number() OVER (ORDER BY __rang) AS __n FROM %s");
    HtResultat cree = ht_requete(t, fin.c, 0, NULL, "CREATE OR REPLACE TEMP TABLE __ecriture_humalis AS ", NULL);
    ht_resultat_liberer(&cree);
    free(fin.c);
  }
  FILE *f = fopen(chemin, "wb");
  if (!f) h_erreur("« ecrire … dans le fichier » : impossible d'écrire « %s ».", chemin);
  bool premiere = true;
  HtTexte e = { 0 };
  ht_ajouter(&e, "", 0);
  if (strcmp(format, "csv") == 0) {
    for (size_t c = 0; c < ncol; c++) { if (c) ht_ajouter_c(&e, ";"); ht_case_csv(&e, h_texte(col[c].nom)); }
    ht_ajouter_c(&e, "\n");
  }
  if (croise) {
    ht_texte_des_lignes(&e, &croisees, ncol, col, format, &premiere);
    ht_resultat_liberer(&croisees);
  } else {
    HtTexte bloc = { 0 };
    ht_ajouter_c(&bloc, "SELECT ");
    for (size_t c = 0; c < ncol; c++) { if (c) ht_ajouter_c(&bloc, ", "); ht_nom_sql(&bloc, col[c].nom); }
    ht_ajouter_c(&bloc, " FROM __ecriture_humalis WHERE __n > $1 AND __n <= $2 ORDER BY __n");
    const double taille = 100000;
    for (double debut = 0;; debut += taille) {
      HValeur bornes[2] = { h_nombre(debut), h_nombre(debut + taille) };
      HtResultat r = ht_executer(bloc.c, 2, bornes);
      ht_decimaliser(&r, ncol, col);
      ht_texte_des_lignes(&e, &r, ncol, col, format, &premiere);
      size_t n = r.nlig;
      ht_resultat_liberer(&r);
      fwrite(e.c, 1, e.n, f);
      e.n = 0;
      e.c[0] = '\0';
      if ((double)n < taille) break;
    }
    free(bloc.c);
    HtResultat fini = ht_executer("DROP TABLE IF EXISTS __ecriture_humalis", 0, NULL);
    ht_resultat_liberer(&fini);
  }
  if (strcmp(format, "json") == 0) ht_ajouter_c(&e, premiere ? "[]\n" : "\n]\n");
  fwrite(e.c, 1, e.n, f);
  fclose(f);
  free(e.c);
  free(noms.c);
}
`;
