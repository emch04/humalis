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
#ifdef H_FILS
#include <pthread.h>
#endif

/* Toute lecture interne de l'environnement attend que TZ soit rétabli. */
#ifdef H_FILS
static pthread_mutex_t h_verrou_fuseau = PTHREAD_MUTEX_INITIALIZER;
static void h_verrouiller_fuseau(void) { pthread_mutex_lock(&h_verrou_fuseau); }
static void h_deverrouiller_fuseau(void) { pthread_mutex_unlock(&h_verrou_fuseau); }
#else
static void h_verrouiller_fuseau(void) {}
static void h_deverrouiller_fuseau(void) {}
#endif

#define H_TAMPON 99u
#define H_IMMORTEL UINT32_MAX

const HValeur H_RIEN_V = { H_RIEN, { .e = 0 } };
H_PAR_FIL int h_ligne = 0;
H_PAR_FIL bool h_condition = false;
H_PAR_FIL HEssai *h_essai_courant = NULL;
/** L'essai du bas de chaque fil : le programme, ou le corps d'une tâche (« quitter » et « arreter » y remontent). */
static H_PAR_FIL HEssai *h_essai_base = NULL;

/* ─── La mémoire ──────────────────────────────────────────────────────── */

#ifdef H_CARTE
/*
 * Sur une carte, chaque tâche réserve sa mémoire au démarrage : une zone de taille fixe (voir « Les zones », à la fin
 * de ce fichier). Rien ne passe par malloc après le démarrage, et deux cœurs ne se disputent jamais un même tas.
 */
static void *hz_allouer(size_t octets);
static void *hz_agrandir(void *p, size_t octets);
static void hz_rendre(void *p);
static void *hz_calloc(size_t nombre, size_t taille);
static void *h_allouer(size_t octets) { return hz_allouer(octets); }
static void *h_agrandir(void *p, size_t octets) { return hz_agrandir(p, octets); }
#define free(p) hz_rendre(p)
#define calloc(n, t) hz_calloc(n, t)
#define H_SANS_RECYCLAGE 1
#else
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
#endif

/*
 * Les petits blocs (les fiches) : un bloc rendu est gardé pour le prochain de même taille, sans repasser par malloc.
 * Sous AddressSanitizer, chaque bloc va à malloc et free, pour que les accès hors des bornes restent vus (le choix est
 * fait dans humalis.h : H_SANS_RECYCLAGE). Les fiches à forme fixe de programme.c prennent leurs blocs ici aussi.
 */
#ifndef H_SANS_RECYCLAGE
H_PAR_FIL void *h_libres[H_CLASSES];
#endif

static void *h_petit_allouer(size_t octets) {
#ifndef H_SANS_RECYCLAGE
  size_t k = (octets + 15) / 16;
  if (k >= 1 && k <= H_CLASSES) {
    void *p = h_libres[k - 1];
    if (p) {
      h_libres[k - 1] = *(void **)p;
      return p;
    }
    return h_allouer(k * 16);
  }
#endif
  return h_allouer(octets);
}

static void h_petit_rendre(void *p, size_t octets) {
#ifndef H_SANS_RECYCLAGE
  size_t k = (octets + 15) / 16;
  if (k >= 1 && k <= H_CLASSES) {
    *(void **)p = h_libres[k - 1];
    h_libres[k - 1] = p;
    return;
  }
#endif
  (void)octets;
  free(p);
}

void *h_bloc_neuf(size_t octets) { return h_petit_allouer(octets); }
void h_bloc_vieux(void *p, size_t octets) { h_petit_rendre(p, octets); }
void *h_memoire_agrandir(void *p, size_t octets) { return p ? h_agrandir(p, octets) : h_allouer(octets); }
void h_memoire_rendre(void *p) { free(p); }
void (*h_formes_liberer)(HObjet *o) = NULL;

H_PEUT_SERVIR static void h_petits_liberer(void) {
#ifndef H_SANS_RECYCLAGE
  for (size_t k = 0; k < H_CLASSES; k++) {
    while (h_libres[k]) {
      void *p = h_libres[k];
      h_libres[k] = *(void **)p;
      free(p);
    }
  }
#endif
}

/** Un bloc de mémoire brute (un tableau de travail) rangé dans la zone : libéré avec elle, même après une erreur. */
typedef struct { HObjet tete; void *memoire; } HBloc;

/** Le parent est un lien non propriétaire, détaché quand le parent est libéré. */
typedef struct HXml {
  HObjet tete;
  HValeur nom, attributs, contenu;
  struct HXml *parent;
} HXml;

static bool h_tas(HValeur v) { return v.genre >= H_TEXTE; }

/* Compilé avec -DH_COMPTER, le programme compte ses objets vivants et dit à la fin s'il en reste (une fuite). */
#ifdef H_COMPTER
static long h_vivants = 0;
#ifdef H_FILS
#define H_NAISSANCE() ((void)__atomic_add_fetch(&h_vivants, 1, __ATOMIC_RELAXED))
#define H_MORT() ((void)__atomic_sub_fetch(&h_vivants, 1, __ATOMIC_RELAXED))
#else
#define H_NAISSANCE() (h_vivants++)
#define H_MORT() (h_vivants--)
#endif
#else
#define H_NAISSANCE() ((void)0)
#define H_MORT() ((void)0)
#endif
#ifdef H_COMPTER
void h_compter_naissance(void) { H_NAISSANCE(); }
void h_compter_mort(void) { H_MORT(); }
#endif

static void h_liberer_objet(HObjet *o);
static void h_liberer_tache_ou_canal(HObjet *o);
#ifndef H_CARTE
/* Les suites reposent sur les tâches de l'ordinateur : une carte électronique n'en a pas. */
static void h_liberer_suite(HObjet *o);
#endif

static void h_garder_objet(HObjet *o) {
#ifdef H_FILS
  if (__atomic_load_n(&o->references, __ATOMIC_RELAXED) != H_IMMORTEL) __atomic_add_fetch(&o->references, 1, __ATOMIC_RELAXED);
#else
  if (o->references != H_IMMORTEL) o->references++;
#endif
}

static H_PAR_FIL HObjet **h_liberer_file = NULL;
static H_PAR_FIL size_t h_liberer_nombre = 0, h_liberer_capacite = 0;
static H_PAR_FIL bool h_en_liberation = false;

static void h_liberer_objet(HObjet *o);

static void h_lacher_objet(HObjet *o) {
#ifdef H_FILS
  if (__atomic_load_n(&o->references, __ATOMIC_RELAXED) == H_IMMORTEL) return;
  if (__atomic_sub_fetch(&o->references, 1, __ATOMIC_ACQ_REL) == 0) {
#else
  if (o->references == H_IMMORTEL) return;
  if (--o->references == 0) {
#endif
    if (h_en_liberation) {
      if (h_liberer_nombre == h_liberer_capacite) {
        h_liberer_capacite = h_liberer_capacite ? h_liberer_capacite * 2 : 64;
        h_liberer_file = h_agrandir(h_liberer_file, h_liberer_capacite * sizeof *h_liberer_file);
      }
      h_liberer_file[h_liberer_nombre++] = o;
      return;
    }
    h_en_liberation = true;
    h_liberer_objet(o);
    while (h_liberer_nombre > 0) h_liberer_objet(h_liberer_file[--h_liberer_nombre]);
    h_en_liberation = false;
  }
}

void h_garder(HValeur v) {
  if (h_tas(v)) h_garder_objet(v.v.o);
}

void h_lacher(HValeur v) {
  if (h_tas(v)) h_lacher_objet(v.v.o);
}

static void h_liberer_objet(HObjet *o) {
  /* Une fiche à forme fixe (programme.c) : sa forme est dans les bits hauts de son genre. */
  if ((o->genre & 0xffu) == H_FORME) {
    h_formes_liberer(o);
    return;
  }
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
      if (d->valeurs != (HValeur *)(d + 1)) {
        free(d->cles);
        free(d->valeurs);
      }
      if (d->index) free(d->index);
      H_MORT();
      h_petit_rendre(d, sizeof *d + d->interne * (sizeof(HValeur) + sizeof(HTexte *)));
      return;
    }
    case H_XML: {
      HXml *x = (HXml *)o;
      HListe *contenu = (HListe *)x->contenu.v.o;
      for (size_t i = 0; i < contenu->nombre; i++) {
        if (contenu->elements[i].genre == H_XML) ((HXml *)contenu->elements[i].v.o)->parent = NULL;
      }
      h_lacher(x->nom);
      h_lacher(x->attributs);
      h_lacher(x->contenu);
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
    /* Un objet d'un module à part (un tableau de données) : il libère lui-même ce qu'il tient. */
    case H_EXTERNE:
      ((HObjetExterne *)o)->liberer(o);
      break;
    case H_CANAL:
    case H_TACHE:
      h_liberer_tache_ou_canal(o);
      break;
#ifndef H_CARTE
    case H_SUITE:
      h_liberer_suite(o);
      break;
#endif
    default:
      break;
  }
  H_MORT();
  free(o);
}

/* ─── La zone des valeurs intermédiaires ──────────────────────────────── */

/* Sur une carte, les tableaux de travail partent petits : ils vivent dans la zone de la tâche. */
#ifdef H_CARTE
#define H_ZONE_DEPART 32
#else
#define H_ZONE_DEPART 256
#endif
static H_PAR_FIL HObjet **h_zone_objets = NULL;
static H_PAR_FIL size_t h_zone_nombre = 0, h_zone_capacite = 0;

static void h_zone_ajouter(HObjet *o) {
  if (h_zone_nombre == h_zone_capacite) {
    h_zone_capacite = h_zone_capacite ? h_zone_capacite * 2 : H_ZONE_DEPART;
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

#ifdef H_CARTE
#define H_CASES_PAR_BLOC 64
#else
#define H_CASES_PAR_BLOC 4096
#endif
static H_PAR_FIL HValeur **h_cases = NULL;
static H_PAR_FIL size_t h_cases_nombre = 0, h_cases_blocs = 0;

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

void h_fermer_rien(HCadre cadre) {
  h_variables_liberer(cadre.variables);
  h_zone_liberer(cadre.zone);
  h_ligne = cadre.ligne;
}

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

void h_essai_entrer(HEssai *essai) {
  essai->avant = h_essai_courant;
  essai->variables = h_cases_nombre;
  essai->zone = h_zone_nombre;
  essai->ligne = h_ligne;
  essai->raison = H_RIEN_V;
  essai->genre = 0;
  essai->code = 0;
  h_essai_courant = essai;
}

void h_essai_sortir(HEssai *essai) { h_essai_courant = essai->avant; }

/** Remonte jusqu'à l'essai le plus proche : les variables et les valeurs intermédiaires traversées sont libérées. */
H_SANS_RETOUR static void h_remonter(HEssai *essai, HValeur raison) {
  essai->genre = 0;
  h_variables_liberer(essai->variables);
  h_zone_liberer(essai->zone);
  h_essai_courant = essai->avant;
  essai->raison = h_temporaire(raison);
  longjmp(essai->saut, 1);
}

static HValeur h_texte_objet(const char *octets, size_t n);

H_SANS_RETOUR void h_erreur(const char *format, ...) {
  if (!format) format = "erreur";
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

/** Remonte jusqu'au bas du fil (« quitter », « arreter » une tâche, la fin forcée) : aucun « essayer » ne l'arrête. */
H_SANS_RETOUR static void h_remonter_au_bas(int genre, int code) {
  HEssai *base = h_essai_base;
  h_variables_liberer(base->variables);
  h_zone_liberer(base->zone);
  h_essai_courant = base->avant;
  base->raison = H_RIEN_V;
  base->genre = genre;
  base->code = code;
  longjmp(base->saut, 1);
}

H_SANS_RETOUR void h_quitter(HValeur code) {
  double c = h_en_double(code);
  h_remonter_au_bas(1, isfinite(c) ? (int)trunc(c) : 0);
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

/* « (nombre entre -90 et 90) » : le contrat d'une valeur reçue ou rendue. */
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
  t->source = NULL;
  return t;
}

static size_t h_hacher_pointeur(const void *p) {
  uint64_t x = (uint64_t)(uintptr_t)p;
  x ^= x >> 33;
  x *= 0xff51afd7ed558ccdULL;
  x ^= x >> 33;
  return (size_t)x;
}

/** Les derniers textes écrits demandés : retrouvés sans chercher dans la table. Sur une carte, la table se lit sous le
 * verrou des textes (h_texte) : le cache est commun, et ne s'ajoute pas aux variables propres de chaque tâche. */
#ifdef H_CARTE
static struct { const char *cle; HTexte *texte; } h_derniers_litteraux[64];
#else
static H_PAR_FIL struct { const char *cle; HTexte *texte; } h_derniers_litteraux[64];
#endif
#ifdef H_FILS
static pthread_mutex_t h_verrou_litteraux = PTHREAD_MUTEX_INITIALIZER;
#endif

static HValeur h_texte_table(const char *litteral) {
  size_t k = (size_t)(((uint64_t)(uintptr_t)litteral * 0x9E3779B97F4A7C15ULL) >> 58);
  if (h_derniers_litteraux[k].cle == litteral) return h_objet(&h_derniers_litteraux[k].texte->tete);
#ifdef H_FILS
  pthread_mutex_lock(&h_verrou_litteraux);
#endif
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
    t->source = litteral;
    h_litteraux[j].cle = litteral;
    h_litteraux[j].texte = t;
    h_litteraux_nombre++;
  }
  HTexte *trouve = h_litteraux[j].texte;
#ifdef H_FILS
  pthread_mutex_unlock(&h_verrou_litteraux);
#endif
  h_derniers_litteraux[k].cle = litteral;
  h_derniers_litteraux[k].texte = trouve;
  return h_objet(&trouve->tete);
}

#ifdef H_CARTE
static void hc_textes_entrer(void);
static void hc_textes_sortir(void);
/* Sur une carte, les tâches tournent ensemble : la table des textes écrits se lit et s'écrit sous un verrou, et ses
 * textes vivent dans la zone commune (ils ne sont jamais libérés). */
HValeur h_texte(const char *litteral) {
  hc_textes_entrer();
  HValeur v = h_texte_table(litteral);
  hc_textes_sortir();
  return v;
}
#else
HValeur h_texte(const char *litteral) { return h_texte_table(litteral); }
#endif

H_PEUT_SERVIR static void h_litteraux_liberer(void) {
  memset(h_derniers_litteraux, 0, sizeof h_derniers_litteraux);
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

/** Les variables, la zone et leurs tableaux : rendus quand un fil (le programme ou une tâche) se termine. */
static void h_memoire_du_fil_liberer(void) {
  h_variables_liberer(0);
  h_zone_liberer(0);
  for (size_t i = 0; i < h_cases_blocs; i++) free(h_cases[i]);
  free(h_cases);
  h_cases = NULL;
  h_cases_blocs = 0;
  free(h_zone_objets);
  h_zone_objets = NULL;
  h_zone_capacite = 0;
  free(h_liberer_file);
  h_liberer_file = NULL;
  h_liberer_nombre = h_liberer_capacite = 0;
  h_petits_liberer();
}

#ifndef H_CARTE
static void h_ordonnanceur_debut(void);
static int h_ordonnanceur_fin(int code);
#if !defined(H_SANS_SYSTEME) && !defined(__wasi__)
static void h_parties_debut(const char *programme);
static void h_parties_fin(void);
#endif

int h_lancer(int argc, char **argv, void (*programme)(HValeur arguments)) {
#if !defined(H_SANS_SYSTEME) && !defined(__wasi__)
  if (argc > 0) h_parties_debut(argv[0]);
#endif
  HEssai principal;
  h_essai_base = &principal;
  h_ordonnanceur_debut();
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
  } else if (principal.genre == 1) {
    code = principal.code;
  } else if (principal.genre == 3) {
    /* Le programme attend ce qui n'arrivera jamais : h_ordonnanceur_fin le dit. */
    code = 1;
  } else {
    fflush(stdout);
    HTexte *raison = h_t(principal.raison);
    if (h_ligne > 0) fprintf(stderr, "Erreur, ligne %d : %s\n", h_ligne, raison->car);
    else fprintf(stderr, "Erreur : %s\n", raison->car);
    code = 1;
  }
  h_essai_courant = NULL;
  h_zone_liberer(0);
  /* Les tâches qui travaillent encore finissent ; l'erreur d'une tâche que personne n'a attendue est dite. */
  code = h_ordonnanceur_fin(code);
#if !defined(H_SANS_SYSTEME) && !defined(__wasi__)
  h_parties_fin();
#endif
  h_memoire_du_fil_liberer();
  h_litteraux_liberer();
  h_petits_liberer();
  fflush(stdout);
#ifdef H_COMPTER
  if (h_vivants != 0) fprintf(stderr, "humalis : %ld objets non libérés à la fin du programme.\n", h_vivants);
#endif
  return code;
}
#endif
`;
