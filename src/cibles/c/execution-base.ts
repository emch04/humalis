/**
 * humalis.c, première partie : la mémoire (références, zone, variables), les erreurs et le lancement du programme.
 */
export const C_BASE = String.raw`/*
 * humalis.c : l'exécution des programmes Humalis traduits en C (voir humalis.h).
 * Produit par Humalis ; C11, sans autre dépendance que la bibliothèque C (et -lm).
 */
#if !defined(_WIN32) && !defined(_POSIX_C_SOURCE)
#define _POSIX_C_SOURCE 200809L
#endif
#include "humalis.h"

#include <errno.h>
#include <math.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#ifndef H_SANS_SYSTEME
#include <dirent.h>
#include <sys/stat.h>
#include <unistd.h>
#endif

#define H_TAMPON 99u
#define H_IMMORTEL UINT32_MAX

const HValeur H_RIEN_V = { H_RIEN, { .e = 0 } };
int h_ligne = 0;
bool h_condition = false;
HEssai *h_essai_courant = NULL;

/* ─── La mémoire ──────────────────────────────────────────────────────── */

static void *h_allouer(size_t octets) {
  void *p = malloc(octets ? octets : 1);
  if (!p) {
    fputs("Erreur : la mémoire est pleine.\n", stderr);
    exit(70);
  }
  return p;
}

static void *h_agrandir(void *p, size_t octets) {
  void *q = realloc(p, octets ? octets : 1);
  if (!q) {
    fputs("Erreur : la mémoire est pleine.\n", stderr);
    exit(70);
  }
  return q;
}

/** Un bloc de mémoire brute (un tableau de travail) rangé dans la zone : libéré avec elle, même après une erreur. */
typedef struct { HObjet tete; void *memoire; } HBloc;

static bool h_tas(HValeur v) { return v.genre >= H_TEXTE; }

/* Compilé avec -DH_COMPTER, le programme compte ses objets vivants et dit à la fin s'il en reste (une fuite). */
#ifdef H_COMPTER
static long h_vivants = 0;
#define H_NAISSANCE() (h_vivants++)
#define H_MORT() (h_vivants--)
#else
#define H_NAISSANCE() ((void)0)
#define H_MORT() ((void)0)
#endif

static void h_liberer_objet(HObjet *o);

static void h_garder_objet(HObjet *o) {
  if (o->references != H_IMMORTEL) o->references++;
}

static void h_lacher_objet(HObjet *o) {
  if (o->references == H_IMMORTEL) return;
  if (--o->references == 0) h_liberer_objet(o);
}

void h_garder(HValeur v) {
  if (h_tas(v)) h_garder_objet(v.v.o);
}

void h_lacher(HValeur v) {
  if (h_tas(v)) h_lacher_objet(v.v.o);
}

static void h_liberer_objet(HObjet *o) {
  switch (o->genre) {
    case H_LISTE: {
      HListe *l = (HListe *)o;
      for (size_t i = 0; i < l->nombre; i++) h_lacher(l->elements[i]);
      free(l->elements);
      break;
    }
    case H_DICO: {
      HDico *d = (HDico *)o;
      for (size_t i = 0; i < d->nombre; i++) {
        h_lacher_objet(&d->cles[i]->tete);
        h_lacher(d->valeurs[i]);
      }
      free(d->cles);
      free(d->valeurs);
      free(d->index);
      break;
    }
    case H_FONCTION: {
      HFonction *f = (HFonction *)o;
      for (size_t i = 0; i < f->captures; i++) h_lacher(f->valeurs[i]);
      break;
    }
    case H_TAMPON:
      free(((HBloc *)o)->memoire);
      break;
    default:
      break;
  }
  H_MORT();
  free(o);
}

/* ─── La zone des valeurs intermédiaires ──────────────────────────────── */

static HObjet **h_zone_objets = NULL;
static size_t h_zone_nombre = 0, h_zone_capacite = 0;

static void h_zone_ajouter(HObjet *o) {
  if (h_zone_nombre == h_zone_capacite) {
    h_zone_capacite = h_zone_capacite ? h_zone_capacite * 2 : 256;
    h_zone_objets = h_agrandir(h_zone_objets, h_zone_capacite * sizeof *h_zone_objets);
  }
  h_zone_objets[h_zone_nombre++] = o;
}

HValeur h_temporaire(HValeur v) {
  if (h_tas(v) && v.v.o->references != H_IMMORTEL) h_zone_ajouter(v.v.o);
  return v;
}

/** Une valeur lue dans un conteneur, gardée par la zone : elle reste valable jusqu'à la fin de l'instruction. */
static HValeur h_prise(HValeur v) {
  h_garder(v);
  return h_temporaire(v);
}

size_t h_zone(void) { return h_zone_nombre; }

void h_zone_liberer(size_t marque) {
  while (h_zone_nombre > marque) h_lacher_objet(h_zone_objets[--h_zone_nombre]);
}

/** Un tableau de travail de n octets, libéré avec la zone. */
static void *h_bloc(size_t octets) {
  HBloc *b = h_allouer(sizeof *b);
  H_NAISSANCE();
  b->tete.references = 1;
  b->tete.genre = H_TAMPON;
  b->memoire = h_allouer(octets);
  h_zone_ajouter(&b->tete);
  return b->memoire;
}

/* ─── Les variables des fonctions ─────────────────────────────────────── */

#define H_CASES_PAR_BLOC 4096
static HValeur **h_cases = NULL;
static size_t h_cases_nombre = 0, h_cases_blocs = 0;

HValeur *h_variable(void) {
  size_t bloc = h_cases_nombre / H_CASES_PAR_BLOC;
  if (bloc == h_cases_blocs) {
    h_cases = h_agrandir(h_cases, (h_cases_blocs + 1) * sizeof *h_cases);
    h_cases[h_cases_blocs++] = h_allouer(H_CASES_PAR_BLOC * sizeof(HValeur));
  }
  HValeur *c = &h_cases[bloc][h_cases_nombre % H_CASES_PAR_BLOC];
  h_cases_nombre++;
  *c = H_RIEN_V;
  return c;
}

HValeur *h_parametre(HValeur recue) {
  HValeur *c = h_variable();
  h_garder(recue);
  *c = recue;
  return c;
}

static void h_variables_liberer(size_t marque) {
  while (h_cases_nombre > marque) {
    h_cases_nombre--;
    HValeur *c = &h_cases[h_cases_nombre / H_CASES_PAR_BLOC][h_cases_nombre % H_CASES_PAR_BLOC];
    HValeur v = *c;
    *c = H_RIEN_V;
    h_lacher(v);
  }
}

HCadre h_ouvrir(void) {
  HCadre c = { h_cases_nombre, h_zone_nombre, h_ligne };
  return c;
}

HValeur h_fermer(HCadre cadre, HValeur rendue) {
  h_garder(rendue);
  h_variables_liberer(cadre.variables);
  h_zone_liberer(cadre.zone);
  h_ligne = cadre.ligne;
  return h_temporaire(rendue);
}

void h_vider(HCadre cadre) { h_zone_liberer(cadre.zone); }

void h_changer(HValeur *variable, HValeur valeur) {
  HValeur ancienne = *variable;
  h_garder(valeur);
  *variable = valeur;
  h_lacher(ancienne);
}

/* ─── Les valeurs simples ─────────────────────────────────────────────── */

HValeur h_nombre(double n) {
  HValeur v = { H_NOMBRE, { .n = n } };
  return v;
}

HValeur h_entier(int64_t e) {
  HValeur v = { H_ENTIER, { .e = e } };
  return v;
}

HValeur h_booleen(bool b) {
  HValeur v = { H_BOOLEEN, { .b = b } };
  return v;
}

static HValeur h_objet(HObjet *o) {
  HValeur v = { (HGenre)o->genre, { .o = o } };
  return v;
}

static bool h_est_nombre(HValeur v) { return v.genre == H_NOMBRE || v.genre == H_ENTIER; }
static double h_double(HValeur v) { return v.genre == H_ENTIER ? (double)v.v.e : v.v.n; }

/* ─── Les erreurs ─────────────────────────────────────────────────────── */

static HEssai *h_essai_principal = NULL;
static bool h_quitte = false;
static int h_code_de_sortie = 0;

void h_essai_entrer(HEssai *essai) {
  essai->avant = h_essai_courant;
  essai->variables = h_cases_nombre;
  essai->zone = h_zone_nombre;
  essai->ligne = h_ligne;
  essai->raison = H_RIEN_V;
  h_essai_courant = essai;
}

void h_essai_sortir(HEssai *essai) { h_essai_courant = essai->avant; }

/** Remonte jusqu'à l'essai le plus proche : les variables et les valeurs intermédiaires traversées sont libérées. */
H_SANS_RETOUR static void h_remonter(HEssai *essai, HValeur raison) {
  h_variables_liberer(essai->variables);
  h_zone_liberer(essai->zone);
  h_essai_courant = essai->avant;
  essai->raison = h_temporaire(raison);
  longjmp(essai->saut, 1);
}

static HValeur h_texte_objet(const char *octets, size_t n);

H_SANS_RETOUR void h_erreur(const char *format, ...) {
  va_list a;
  va_start(a, format);
  va_list b;
  va_copy(b, a);
  int n = vsnprintf(NULL, 0, format, a);
  va_end(a);
  char *message = h_allouer((size_t)(n < 0 ? 0 : n) + 1);
  vsnprintf(message, (size_t)(n < 0 ? 0 : n) + 1, format, b);
  va_end(b);
  HValeur raison = h_texte_objet(message, strlen(message));
  free(message);
  h_remonter(h_essai_courant, raison);
}

HValeur h_en_texte(HValeur v);

H_SANS_RETOUR void h_refuser(HValeur message) {
  HValeur texte = h_en_texte(message);
  h_garder(texte);
  h_remonter(h_essai_courant, texte);
}

H_SANS_RETOUR void h_quitter(HValeur code) {
  double c = h_en_double(code);
  h_code_de_sortie = isfinite(c) ? (int)trunc(c) : 0;
  h_quitte = true;
  h_remonter(h_essai_principal, H_RIEN_V);
}

HValeur h_verifier_entier(HValeur v, const char *ou) {
  if (v.genre == H_ENTIER) return v;
  if (v.genre == H_NOMBRE && isfinite(v.v.n) && v.v.n == trunc(v.v.n)) {
    if (fabs(v.v.n) < 9007199254740992.0) return h_entier((int64_t)v.v.n);
    return v;
  }
  HValeur t = h_en_texte(v);
  HTexte *x = (HTexte *)t.v.o;
  char *ecrit = h_bloc(x->octets + 1);
  memcpy(ecrit, x->car, x->octets + 1);
  char *point = strchr(ecrit, '.');
  if (point) *point = ',';
  h_erreur("%s attend un nombre entier ; %s n'en est pas un.", ou, ecrit);
}

/* « (nombre entre -90 et 90) » : le contrat d'une valeur reçue ou rendue (niveau 5). */
double h_en_double(HValeur v);
HValeur h_verifier_bornes(HValeur v, double min, double max, const char *ou, const char *bornes) {
  double n = h_en_double(v);
  if (n >= min && n <= max) return v;
  HValeur t = h_en_texte(v);
  HTexte *x = (HTexte *)t.v.o;
  char *ecrit = h_bloc(x->octets + 1);
  memcpy(ecrit, x->car, x->octets + 1);
  char *point = strchr(ecrit, '.');
  if (point) *point = ',';
  h_erreur("%s un nombre entre %s ; %s n'y est pas.", ou, bornes, ecrit);
}

/* ─── Les textes écrits dans le programme ─────────────────────────────── */

typedef struct { const char *cle; HTexte *texte; } HLitteral;
static HLitteral *h_litteraux = NULL;
static size_t h_litteraux_nombre = 0, h_litteraux_places = 0;

static size_t h_unites_utf16(const char *s, size_t n);

static HTexte *h_texte_nouveau(const char *octets, size_t n) {
  HTexte *t = h_allouer(sizeof *t + n + 1);
  H_NAISSANCE();
  t->tete.references = 1;
  t->tete.genre = H_TEXTE;
  t->octets = n;
  memcpy(t->car, octets, n);
  t->car[n] = '\0';
  t->unites = h_unites_utf16(octets, n);
  return t;
}

static size_t h_hacher_pointeur(const void *p) {
  uint64_t x = (uint64_t)(uintptr_t)p;
  x ^= x >> 33;
  x *= 0xff51afd7ed558ccdULL;
  x ^= x >> 33;
  return (size_t)x;
}

HValeur h_texte(const char *litteral) {
  if (h_litteraux_nombre * 2 >= h_litteraux_places) {
    size_t places = h_litteraux_places ? h_litteraux_places * 2 : 256;
    HLitteral *nouveaux = calloc(places, sizeof *nouveaux);
    if (!nouveaux) exit(70);
    for (size_t i = 0; i < h_litteraux_places; i++) {
      if (!h_litteraux[i].cle) continue;
      size_t j = h_hacher_pointeur(h_litteraux[i].cle) & (places - 1);
      while (nouveaux[j].cle) j = (j + 1) & (places - 1);
      nouveaux[j] = h_litteraux[i];
    }
    free(h_litteraux);
    h_litteraux = nouveaux;
    h_litteraux_places = places;
  }
  size_t j = h_hacher_pointeur(litteral) & (h_litteraux_places - 1);
  while (h_litteraux[j].cle && h_litteraux[j].cle != litteral) j = (j + 1) & (h_litteraux_places - 1);
  if (!h_litteraux[j].cle) {
    HTexte *t = h_texte_nouveau(litteral, strlen(litteral));
    t->tete.references = H_IMMORTEL;
    h_litteraux[j].cle = litteral;
    h_litteraux[j].texte = t;
    h_litteraux_nombre++;
  }
  return h_objet(&h_litteraux[j].texte->tete);
}

static void h_litteraux_liberer(void) {
  for (size_t i = 0; i < h_litteraux_places; i++) {
    if (!h_litteraux[i].cle) continue;
    H_MORT();
    free(h_litteraux[i].texte);
  }
  free(h_litteraux);
  h_litteraux = NULL;
  h_litteraux_nombre = h_litteraux_places = 0;
}

/** Un texte neuf, gardé une fois (pas encore dans la zone). */
static HValeur h_texte_objet(const char *octets, size_t n) { return h_objet(&h_texte_nouveau(octets, n)->tete); }

HValeur h_texte_n(const char *octets, size_t n) { return h_temporaire(h_texte_objet(octets, n)); }

static HTexte *h_t(HValeur v) { return (HTexte *)v.v.o; }
static HListe *h_l(HValeur v) { return (HListe *)v.v.o; }
static HDico *h_d(HValeur v) { return (HDico *)v.v.o; }

/* ─── Le lancement ────────────────────────────────────────────────────── */

static HValeur h_texte_utf8(const char *octets, size_t n);
static HValeur h_liste_vide(size_t capacite);
static void h_liste_pousser(HListe *l, HValeur v);

int h_lancer(int argc, char **argv, void (*programme)(HValeur arguments)) {
  HEssai principal;
  h_essai_principal = &principal;
  h_essai_entrer(&principal);
  int code = 0;
  if (setjmp(principal.saut) == 0) {
#if defined(__wasi__) && !defined(H_SANS_SYSTEME)
    /* En WebAssembly (WASI), le programme part du dossier où il est lancé (lancer.mjs le donne dans PWD). */
    const char *ici = getenv("PWD");
    if (ici && ici[0] == '/') (void)chdir(ici);
#endif
    HValeur arguments = h_liste_vide((size_t)(argc > 1 ? argc - 1 : 0));  /* dans la zone */
    for (int i = 1; i < argc; i++) h_liste_pousser(h_l(arguments), h_texte_utf8(argv[i], strlen(argv[i])));
    programme(arguments);
    code = 0;
  } else if (h_quitte) {
    code = h_code_de_sortie;
  } else {
    fflush(stdout);
    HTexte *raison = h_t(principal.raison);
    if (h_ligne > 0) fprintf(stderr, "Erreur, ligne %d : %s\n", h_ligne, raison->car);
    else fprintf(stderr, "Erreur : %s\n", raison->car);
    code = 1;
  }
  h_essai_courant = NULL;
  h_variables_liberer(0);
  h_zone_liberer(0);
  for (size_t i = 0; i < h_cases_blocs; i++) free(h_cases[i]);
  free(h_cases);
  h_cases = NULL;
  h_cases_blocs = 0;
  free(h_zone_objets);
  h_zone_objets = NULL;
  h_zone_capacite = 0;
  h_litteraux_liberer();
  fflush(stdout);
#ifdef H_COMPTER
  if (h_vivants != 0) fprintf(stderr, "humalis : %ld objets non libérés à la fin du programme.\n", h_vivants);
#endif
  return code;
}
`;
