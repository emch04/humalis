/**
 * carte-simulee.c : la carte simulée, pour essayer un micrologiciel sur cette machine, sans matériel.
 *
 * - Un temps virtuel et une simulation à événements : seules les attentes font avancer le temps ; le temps de calcul
 *   n'est pas mesuré.
 * - Chaque tâche a son fil d'exécution, mais un seul tourne à la fois : à chaque instant, la tâche prête de plus haute
 *   priorité (puis la première écrite) ; la tâche des événements (interruptions, minuteries) passe avant toutes.
 * - Un scénario donne les entrées : « 120 ms : bouton descend », « 0 ms : sonde a 1,65 volts », « fin a 3 secondes ».
 * - Le journal porte le temps : « [120 ms] led : haut ».
 * - Liée à un monde (« ./micrologiciel --monde ») : le lanceur de simulation donne le temps pas à pas et les
 *   entrées par l'entrée standard (« E codeur_gauche monte », « E /scan recoit … », « T 1000 ») ; la carte rend son
 *   journal, ses broches de sortie, ses publications et son état sur la sortie standard (« J », « B », « P », « X »),
 *   puis « F » à la fin de chaque pas.
 *
 * Écrit avec String.raw : le C s'écrit tel quel.
 */
import { HMUP_C, OPENSSL_CLI_C } from '../../embarque/mise-a-jour-carte.js';

export const CARTE_SIMULEE_C = String.raw`/*
 * carte-simulee.c : la carte simulée d'un micrologiciel Humalis (produit par Humalis).
 *   cc -std=c11 -O1 -pthread -DH_CARTE -DH_CARTE_SIMULEE -o micrologiciel programme.c humalis.c carte-simulee.c -lm
 *   ./micrologiciel scenario.txt
 */
#if !defined(_POSIX_C_SOURCE)
#define _POSIX_C_SOURCE 200809L
#endif
#include "humalis.h"

#include <ctype.h>
#include <errno.h>
#include <math.h>
#include <pthread.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/wait.h>
#ifdef __EMSCRIPTEN__
/* Dans une page : la carte simulée compilée par Emscripten. Les tâches y sont des fibres (une seule
 * tourne à la fois, comme les fils sous le verrou) ; le lanceur du monde donne chaque pas par une fonction
 * JavaScript asynchrone (ASYNCIFY), sans fil ni mémoire partagée. */
#include <emscripten.h>
#include <emscripten/fiber.h>
/* La fin de la carte (fin de la simulation, chien de garde, arrêt) : dite à la page, puis plus rien ne tourne
 * (« exit » ne remonte pas d'un pas repris par ASYNCIFY). */
EM_JS(void, hs_signaler_fin, (int code), { if (Module.programmeFini) Module.programmeFini(code); });
/* Une attente sans fin, sans minuterie (rien ne retient la page ni Node). */
EM_ASYNC_JS(void, hs_attendre_toujours, (void), { await new Promise(() => {}); });
__attribute__((noreturn)) static void hs_quitter(int code) {
  fflush(stdout);
  hs_signaler_fin(code);
  for (;;) hs_attendre_toujours();
}
#define exit(code) hs_quitter(code)
#endif

/* ─── Le temps, les fils, l'ordonnanceur ──────────────────────────────── */

typedef enum { F_PRET, F_DORT, F_FILE, F_FINI } HEtatFil;

typedef struct HFil {
#ifdef __EMSCRIPTEN__
  emscripten_fiber_t fibre;
#endif
  pthread_t fil;
  pthread_cond_t tour;
  HEtatFil etat;
  int64_t reveil;
  void *file;
  int priorite, ordre;
  const char *nom;
  void (*corps)(void *);
  void *argument;
  bool en_tour;
  int64_t debut_tour;
} HFil;

#define HS_FILS 64
static HFil hs_fils[HS_FILS];
static int hs_nombre_fils = 0;
static pthread_mutex_t hs_verrou = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t hs_rendu = PTHREAD_COND_INITIALIZER;
/** Le fil qui a la main (NULL : l'ordonnanceur). */
static HFil *hs_courant = NULL;
static _Thread_local HFil *hs_moi = NULL;
static bool hs_demarre = false;
static int64_t hs_maintenant = 0;
static int64_t hs_fin = 10 * 1000000LL;
static int64_t hs_chien = 0;
static const HMicrologiciel *hs_m = NULL;
/* Liée à un monde : le temps avance jusqu'à la cible que donne le lanceur de simulation. */
static bool hs_lie = false;
static int64_t hs_cible = 0;

static void hs_temps(char *dans, size_t n, int64_t us) {
  if (us % 1000 == 0) snprintf(dans, n, "%lld ms", (long long)(us / 1000));
  else {
    snprintf(dans, n, "%.3f ms", (double)us / 1000.0);
    char *p = strchr(dans, '.');
    if (p) *p = ',';
    /* les zéros de trop : « 0,500 ms » → « 0,5 ms » */
    char *fin = strstr(dans, " ms");
    while (fin && fin > dans && fin[-1] == '0') { memmove(fin - 1, fin, strlen(fin) + 1); fin--; }
  }
}

void hcs_ligne(const char *texte, size_t octets, bool erreur) {
  (void)erreur;
  if (hs_lie) {
    printf("J %lld %.*s\n", (long long)hs_maintenant, (int)octets, texte);
    fflush(stdout);
    return;
  }
  char t[48];
  hs_temps(t, sizeof t, hs_maintenant);
  printf("[%s] %.*s\n", t, (int)octets, texte);
  fflush(stdout);
}

/* « journal … » : comme une ligne du port série ; avertissement et erreur sur la sortie d'erreur. */
void hcs_journal(int niveau, const char *texte, size_t octets) {
  if (hs_lie) {
    hcs_ligne(texte, octets, niveau >= 2);
    return;
  }
  char t[48];
  hs_temps(t, sizeof t, hs_maintenant);
  FILE *f = niveau >= 2 ? stderr : stdout;
  fflush(stdout);
  fprintf(f, "[%s] %.*s\n", t, (int)octets, texte);
  fflush(f);
}

static void hs_dire(const char *format, ...) {
  char tampon[400];
  va_list a;
  va_start(a, format);
  int n = vsnprintf(tampon, sizeof tampon, format, a);
  va_end(a);
  if (n > 0) hcs_ligne(tampon, (size_t)n < sizeof tampon ? (size_t)n : sizeof tampon - 1, false);
}

H_SANS_RETOUR void hcs_arreter(const char *raison) {
  hs_dire("%s La carte redémarre.", raison);
  exit(4);
}

int64_t hcs_maintenant(void) { return hs_maintenant; }

#ifdef __EMSCRIPTEN__
/* La fibre de l'ordonnanceur (la boucle de la simulation), et la pile qu'ASYNCIFY lui donne. */
static emscripten_fiber_t hs_fibre_ordonnanceur;
static char hs_pile_asyncify_ordonnanceur[256 * 1024];
static bool hs_fibre_prete = false;
#endif

/* Le fil courant rend la main à l'ordonnanceur, puis attend son tour (sous hs_verrou). */
static void hs_ceder(void) {
  HFil *moi = hs_moi;
  hs_courant = NULL;
#ifdef __EMSCRIPTEN__
  emscripten_fiber_swap(&moi->fibre, &hs_fibre_ordonnanceur);
#else
  pthread_cond_signal(&hs_rendu);
  while (hs_courant != moi) pthread_cond_wait(&moi->tour, &hs_verrou);
#endif
}

void hcs_dormir(int64_t us) {
  if (!hs_demarre || !hs_moi) {
    /* Pendant le démarrage, rien d'autre ne tourne : le temps avance d'un coup. */
    hs_maintenant += us;
    return;
  }
  pthread_mutex_lock(&hs_verrou);
  hs_moi->etat = F_DORT;
  hs_moi->reveil = hs_maintenant + us;
  hs_ceder();
  pthread_mutex_unlock(&hs_verrou);
}

void hcs_attendre_jusqua(int64_t *reveil, int64_t periode) {
  *reveil += periode;
  if (*reveil <= hs_maintenant) *reveil = hs_maintenant;
  hcs_dormir(*reveil - hs_maintenant);
}

void hcs_verrouiller(void) {}
void hcs_deverrouiller(void) {}
void hcs_textes_prendre(void) {}
void hcs_textes_rendre(void) {}

/* ─── Les files ───────────────────────────────────────────────────────── */

typedef struct {
  unsigned char *valeurs;
  size_t places, taille, debut, nombre;
} HFile;

size_t hcs_place_file(size_t places, size_t taille) { return sizeof(HFile) + places * taille + 16; }

void *hcs_file(void *place, size_t places, size_t taille) {
  HFile *f = place;
  f->valeurs = (unsigned char *)(f + 1);
  f->places = places;
  f->taille = taille;
  f->debut = f->nombre = 0;
  return f;
}

size_t hcs_nombre(void *file) { return ((HFile *)file)->nombre; }

/* Appelée avec hs_verrou pris, ou pendant le démarrage. */
static bool hs_deposer(HFile *f, const void *e) {
  if (f->nombre == f->places) return false;
  memcpy(f->valeurs + ((f->debut + f->nombre) % f->places) * f->taille, e, f->taille);
  f->nombre++;
  /* Le premier qui attend cette file (le plus prioritaire) est prêt. */
  HFil *choisi = NULL;
  for (int i = 0; i < hs_nombre_fils; i++) {
    HFil *x = &hs_fils[i];
    if (x->etat == F_FILE && x->file == f && (!choisi || x->priorite > choisi->priorite)) choisi = x;
  }
  if (choisi) choisi->etat = F_PRET;
  return true;
}

bool hcs_deposer(void *file, const void *element) {
  /* Avant le départ, ou depuis la boucle de la simulation (qui tient déjà le verrou : un message ROS 2 du scénario). */
  if (!hs_demarre || !hs_moi) return hs_deposer(file, element);
  pthread_mutex_lock(&hs_verrou);
  bool r = hs_deposer(file, element);
  pthread_mutex_unlock(&hs_verrou);
  return r;
}

void hcs_prendre(void *file, void *element) {
  HFile *f = file;
  if (!hs_demarre || !hs_moi) {
    if (f->nombre == 0) hcs_arreter("le démarrage attend une valeur qui n'arrivera jamais (recevoir … depuis un canal vide).");
  } else {
    pthread_mutex_lock(&hs_verrou);
    while (f->nombre == 0) {
      hs_moi->etat = F_FILE;
      hs_moi->file = f;
      hs_ceder();
    }
    pthread_mutex_unlock(&hs_verrou);
  }
  memcpy(element, f->valeurs + f->debut * f->taille, f->taille);
  f->debut = (f->debut + 1) % f->places;
  f->nombre--;
}

/* ─── Les tâches ──────────────────────────────────────────────────────── */

#ifdef __EMSCRIPTEN__
/* Le début d'une fibre : le corps de la tâche, puis la main rendue pour toujours. */
static void hs_depart_fibre(void *p) {
  HFil *f = p;
  f->corps(f->argument);
  f->etat = F_FINI;
  hs_courant = NULL;
  emscripten_fiber_swap(&f->fibre, &hs_fibre_ordonnanceur);
}
#endif

static void *hs_depart(void *p) {
  HFil *f = p;
  hs_moi = f;
  pthread_mutex_lock(&hs_verrou);
  while (hs_courant != f) pthread_cond_wait(&f->tour, &hs_verrou);
  pthread_mutex_unlock(&hs_verrou);
  f->corps(f->argument);
  pthread_mutex_lock(&hs_verrou);
  f->etat = F_FINI;
  hs_courant = NULL;
  pthread_cond_signal(&hs_rendu);
  pthread_mutex_unlock(&hs_verrou);
  return NULL;
}

void hcs_creer_tache(const char *nom, void (*corps)(void *), void *argument, void *pile, size_t octets_pile, int priorite, int coeur) {
  (void)pile; (void)octets_pile; (void)coeur;
  if (hs_nombre_fils == HS_FILS) hcs_arreter("trop de tâches pour la carte simulée.");
  HFil *f = &hs_fils[hs_nombre_fils];
  memset(f, 0, sizeof *f);
  f->ordre = hs_nombre_fils++;
  f->nom = nom;
  f->corps = corps;
  f->argument = argument;
  f->priorite = priorite;
  f->etat = F_PRET;
#ifdef __EMSCRIPTEN__
  if (!hs_fibre_prete) {
    emscripten_fiber_init_from_current_context(&hs_fibre_ordonnanceur, hs_pile_asyncify_ordonnanceur, sizeof hs_pile_asyncify_ordonnanceur);
    hs_fibre_prete = true;
  }
  /* Des piles statiques : avec une pile prise sur le tas, le formatage des nombres d'Emscripten se trompe dans une
   * fibre (« %.9g » de 0,05 donne « 0.50 »). */
  static char hs_piles_c[HS_FILS][256 * 1024] __attribute__((aligned(16)));
  static char hs_piles_asyncify[HS_FILS][64 * 1024] __attribute__((aligned(16)));
  emscripten_fiber_init(&f->fibre, hs_depart_fibre, f, hs_piles_c[f->ordre], sizeof hs_piles_c[0], hs_piles_asyncify[f->ordre], sizeof hs_piles_asyncify[0]);
  return;
#endif
  pthread_cond_init(&f->tour, NULL);
  pthread_attr_t a;
  pthread_attr_init(&a);
  pthread_attr_setstacksize(&a, 8u << 20);
  if (pthread_create(&f->fil, &a, hs_depart, f) != 0) hcs_arreter("la carte simulée ne peut pas créer de fil.");
  pthread_attr_destroy(&a);
}

/* ─── Le chien de garde ───────────────────────────────────────────────── */

void hcs_chien(int64_t us) { hs_chien = us; }
void hcs_chien_suivre(const char *tache) {
  (void)tache;
  if (hs_moi) { hs_moi->en_tour = true; hs_moi->debut_tour = hs_maintenant; }
}
void hcs_chien_lacher(void) {
  if (hs_moi) hs_moi->en_tour = false;
}

/* ─── Les broches et le scénario ──────────────────────────────────────── */

static bool hs_niveaux[64];
static double hs_tensions[64];
static double hs_rapports[64];
static bool hs_sorties_vues[64];

/** Une entrée du scénario : genre 0 un niveau, 1 une tension, 2 des registres d'un composant i2c, 3 un texte reçu par une
 * liaison série. */
typedef struct { int64_t quand; int broche; int genre; double valeur; int adresse, registre; uint8_t *octets; size_t nombre; size_t ordre; } HEntree;
static HEntree *hs_entrees = NULL;
static void hs_servir(const HEntree *e);
static void hs_appliquer_ros(const HEntree *e);
/* Les messages et les appels du temps 0, remis quand la file des événements existe (hcs_ros_lancer). */
static const HEntree *hs_differes[64];
static int hs_nombre_differes = 0;
static size_t hs_nombre_entrees = 0, hs_prochaine_entree = 0;
static void *hs_file_evenements = NULL;
static int64_t *hs_minuteries = NULL;

void hcs_ecrire(const HBroche *b, int i, bool niveau) {
  if (hs_sorties_vues[i] && hs_niveaux[i] == niveau) return;
  hs_sorties_vues[i] = true;
  hs_niveaux[i] = niveau;
  if (hs_lie) printf("B %s %d\n", b->nom, niveau ? 1 : 0);
  hs_dire("%s : %s", b->nom, niveau ? "haut" : "bas");
}

bool hcs_lire(const HBroche *b, int i) { (void)b; return hs_niveaux[i]; }

void hcs_regler(const HBroche *b, int i, double rapport) {
  if (hs_sorties_vues[i] && fabs(hs_rapports[i] - rapport) < 1e-9) return;
  hs_sorties_vues[i] = true;
  hs_rapports[i] = rapport;
  if (hs_lie) printf("B %s %.9g\n", b->nom, rapport);
  char p[40];
  snprintf(p, sizeof p, "%.4g", rapport * 100.0);
  char *v = strchr(p, '.');
  if (v) *v = ',';
  hs_dire("%s : %s %%", b->nom, p);
}

double hcs_tension(const HBroche *b, int i) { (void)b; return hs_tensions[i]; }

/* ─── Les bus ─────────────────────────────────────────────────────────── */

/** Un composant i2c imité : ses 256 registres et le registre en cours (il avance à chaque octet). */
typedef struct { int bus, adresse; uint8_t registres[256]; uint8_t pointeur; } HComposant;
#define HS_COMPOSANTS 64
static HComposant hs_composants[HS_COMPOSANTS];
static int hs_nombre_composants = 0;
/** Ce que chaque liaison série a reçu, pas encore lu. */
typedef struct { char *octets; size_t nombre, place; } HRecu;
static HRecu hs_recus[16];

static HComposant *hs_composant(int bus, int adresse, bool creer) {
  for (int i = 0; i < hs_nombre_composants; i++) if (hs_composants[i].bus == bus && hs_composants[i].adresse == adresse) return &hs_composants[i];
  if (!creer || hs_nombre_composants == HS_COMPOSANTS) return NULL;
  HComposant *c = &hs_composants[hs_nombre_composants++];
  memset(c, 0, sizeof *c);
  c->bus = bus;
  c->adresse = adresse;
  return c;
}

static int hs_place_bus(HBus *b) { return (int)(b - hs_m->bus); }

static void hs_hexa(char *dans, size_t place, const uint8_t *octets, size_t n) {
  size_t k = 0;
  dans[0] = 0;
  for (size_t i = 0; i < n && k + 4 < place; i++) k += (size_t)snprintf(dans + k, place - k, i ? " %02X" : "%02X", octets[i]);
}

const char *hcs_erreur_bus(int code) { return code == HCS_SANS_REPONSE ? "rien ne répond" : "erreur de la carte simulée"; }

int hcs_i2c(HBus *b, int adresse, const uint8_t *ecrit, size_t n_ecrit, uint8_t *lu, size_t n_lu) {
  HComposant *c = hs_composant(hs_place_bus(b), adresse, false);
  if (!c) return HCS_SANS_REPONSE;
  if (n_ecrit > 0) {
    c->pointeur = ecrit[0];
    for (size_t i = 1; i < n_ecrit; i++) c->registres[c->pointeur++] = ecrit[i];
    if (n_lu == 0) {
      char h[800];
      hs_hexa(h, sizeof h, ecrit, n_ecrit);
      hs_dire("%s → 0x%02X : %s", b->nom, adresse, h);
    }
  }
  for (size_t i = 0; i < n_lu; i++) lu[i] = c->registres[c->pointeur++];
  return 0;
}

int hcs_spi(HBus *b, const uint8_t *envoye, uint8_t *recu, size_t n) {
  char h[800];
  hs_hexa(h, sizeof h, envoye, n);
  hs_dire("%s → %s", b->nom, h);
  if (recu) memset(recu, 0, n);
  return 0;
}

int hcs_serie_ecrire(HBus *b, const uint8_t *octets, size_t n) {
  bool texte = true;
  for (size_t i = 0; i < n; i++) if (octets[i] < 32 && octets[i] != '\r' && octets[i] != '\n') texte = false;
  if (texte) {
    char t[800];
    size_t k = 0;
    for (size_t i = 0; i < n && k + 3 < sizeof t; i++) {
      if (octets[i] == '\r') { t[k++] = '\\'; t[k++] = 'r'; }
      else if (octets[i] == '\n') { t[k++] = '\\'; t[k++] = 'n'; }
      else t[k++] = (char)octets[i];
    }
    t[k] = 0;
    hs_dire("%s → \"%s\"", b->nom, t);
  } else {
    char h[800];
    hs_hexa(h, sizeof h, octets, n);
    hs_dire("%s → %s", b->nom, h);
  }
  return 0;
}

/** Attend que la liaison ait reçu de quoi lire (une ligne entière, ou n octets). */
static void hs_attendre_recu(HRecu *r, bool ligne, size_t n) {
  for (;;) {
    if (ligne ? memchr(r->octets ? r->octets : "", '\n', r->nombre) != NULL : r->nombre >= n) return;
    if (!hs_demarre || !hs_moi) hcs_arreter("le démarrage attend sur une liaison série ce qui n'arrivera jamais.");
    pthread_mutex_lock(&hs_verrou);
    hs_moi->etat = F_FILE;
    hs_moi->file = r;
    hs_ceder();
    pthread_mutex_unlock(&hs_verrou);
  }
}

static void hs_consommer(HRecu *r, size_t n) {
  memmove(r->octets, r->octets + n, r->nombre - n);
  r->nombre -= n;
}

int hcs_serie_lire(HBus *b, uint8_t *octets, size_t n) {
  HRecu *r = &hs_recus[hs_place_bus(b)];
  hs_attendre_recu(r, false, n);
  memcpy(octets, r->octets, n);
  hs_consommer(r, n);
  return 0;
}

int hcs_serie_ligne(HBus *b, char *ligne, size_t place, size_t *n) {
  HRecu *r = &hs_recus[hs_place_bus(b)];
  hs_attendre_recu(r, true, 0);
  size_t fin = (size_t)((char *)memchr(r->octets, '\n', r->nombre) - r->octets);
  size_t k = fin > 0 && r->octets[fin - 1] == '\r' ? fin - 1 : fin;
  if (k > place) k = place;
  memcpy(ligne, r->octets, k);
  *n = k;
  hs_consommer(r, fin + 1);
  return 0;
}

/** Une entrée du scénario arrive sur un bus : des registres changent, ou une liaison reçoit une ligne. */
static void hs_appliquer_bus(const HEntree *e) {
  if (e->genre == 2) {
    HComposant *c = hs_composant(e->broche, e->adresse, true);
    if (c) for (size_t i = 0; i < e->nombre; i++) c->registres[(e->registre + i) & 0xFF] = e->octets[i];
    return;
  }
  HRecu *r = &hs_recus[e->broche];
  if (r->nombre + e->nombre + 1 > r->place) {
    r->place = (r->nombre + e->nombre + 1) * 2;
    r->octets = realloc(r->octets, r->place);
  }
  memcpy(r->octets + r->nombre, e->octets, e->nombre);
  r->nombre += e->nombre;
  if (e->genre == 3) r->octets[r->nombre++] = '\n';
  for (int i = 0; i < hs_nombre_fils; i++) if (hs_fils[i].etat == F_FILE && hs_fils[i].file == r) hs_fils[i].etat = F_PRET;
}

static void hs_refuser_scenario(int ligne, const char *texte, const char *pourquoi) {
  fprintf(stderr, "Scénario, ligne %d : %s (« %s »).\n", ligne, pourquoi, texte);
  exit(2);
}

/* « 120 ms », « 1,5 secondes », « 2 minutes », « 500 microsecondes » : en microsecondes ; -1 si ce n'en est pas une. */
static int64_t hs_duree(const char **p) {
  char *fin;
  char nombre[64];
  size_t n = 0;
  while (**p == ' ') (*p)++;
  while ((isdigit((unsigned char)**p) || **p == ',' || **p == '.') && n < sizeof nombre - 1) nombre[n++] = *(*p)++ == ',' ? '.' : (*p)[-1];
  nombre[n] = 0;
  if (!n) return -1;
  double x = strtod(nombre, &fin);
  while (**p == ' ') (*p)++;
  static const struct { const char *mot; double facteur; } unites[] = {
    { "microsecondes", 1 }, { "microseconde", 1 }, { "µs", 1 }, { "millisecondes", 1e3 }, { "milliseconde", 1e3 }, { "ms", 1e3 },
    { "secondes", 1e6 }, { "seconde", 1e6 }, { "s", 1e6 }, { "minutes", 6e7 }, { "minute", 6e7 },
  };
  for (size_t i = 0; i < sizeof unites / sizeof *unites; i++) {
    size_t l = strlen(unites[i].mot);
    if (strncmp(*p, unites[i].mot, l) == 0 && !isalpha((unsigned char)(*p)[l])) {
      *p += l;
      return (int64_t)llround(x * unites[i].facteur);
    }
  }
  return -1;
}

static int hs_broche_nommee(const char *nom, size_t n) {
  for (int i = 0; i < hs_m->nombre_broches; i++) {
    if (strlen(hs_m->broches[i].nom) == n && strncmp(hs_m->broches[i].nom, nom, n) == 0) return i;
  }
  return -1;
}

static void hs_ajouter_entree(HEntree e, size_t *places) {
  if (hs_nombre_entrees == *places) {
    *places = *places ? *places * 2 : 16;
    hs_entrees = realloc(hs_entrees, *places * sizeof *hs_entrees);
  }
  e.ordre = hs_nombre_entrees;
  hs_entrees[hs_nombre_entrees++] = e;
}

static int hs_bus_nomme(const char *nom, size_t n) {
  for (int i = 0; i < hs_m->nombre_bus; i++) {
    if (strlen(hs_m->bus[i].nom) == n && strncmp(hs_m->bus[i].nom, nom, n) == 0) return i;
  }
  return -1;
}

/** « 0x76 », « 0b1010 » ou « 118 » ; -1 si ce n'en est pas un. */
static long hs_entier(const char **p) {
  while (**p == ' ') (*p)++;
  char *fin;
  long x;
  if ((*p)[0] == '0' && ((*p)[1] == 'x' || (*p)[1] == 'X')) x = strtol(*p + 2, &fin, 16);
  else if ((*p)[0] == '0' && ((*p)[1] == 'b' || (*p)[1] == 'B')) x = strtol(*p + 2, &fin, 2);
  else if (isdigit((unsigned char)**p)) x = strtol(*p, &fin, 10);
  else return -1;
  *p = fin;
  return x;
}

/** « capteurs a 0x76, registre 0xD0 = [0x60] » ou « gps recoit "$GPGGA,…" ». */
static void hs_lire_entree_bus(HEntree *e, int bus, const char *p, int numero, const char *ligne) {
  e->broche = bus;
  while (*p == ' ') p++;
  if (strncmp(p, "recoit ", 7) == 0 || strncmp(p, "reçoit ", 8) == 0) {
    if (hs_m->bus[bus].genre != 2) hs_refuser_scenario(numero, ligne, "« recoit » va à une liaison série");
    p += p[1] == 'e' ? 7 : 8;
    while (*p == ' ') p++;
    /* « air recoit [0x42, 0x4D, …] » : des octets, tels quels (sans fin de ligne). */
    if (*p == '[') {
      p++;
      e->genre = 4;
      e->octets = malloc(512);
      for (;;) {
        while (*p == ' ' || *p == ',') p++;
        if (*p == ']') break;
        long o = hs_entier(&p);
        if (o < 0 || o > 255 || e->nombre == 512) hs_refuser_scenario(numero, ligne, "un octet va de 0 à 255 (0xFF)");
        e->octets[e->nombre++] = (uint8_t)o;
      }
      return;
    }
    p = strchr(p, '"');
    const char *fin = p ? strrchr(p + 1, '"') : NULL;
    if (!p || !fin || fin == p) hs_refuser_scenario(numero, ligne, "le texte reçu s'écrit entre guillemets : gps recoit \"$GPGGA,…\"");
    e->genre = 3;
    e->nombre = (size_t)(fin - p - 1);
    e->octets = malloc(e->nombre + 1);
    memcpy(e->octets, p + 1, e->nombre);
    return;
  }
  if (hs_m->bus[bus].genre != 0) hs_refuser_scenario(numero, ligne, "des registres sont ceux d'un composant i2c : capteurs a 0x76, registre 0xD0 = [0x60]");
  if (p[0] == 'a' && p[1] == ' ') p += 2;
  e->adresse = (int)hs_entier(&p);
  while (*p == ' ' || *p == ',') p++;
  if (e->adresse < 0 || strncmp(p, "registre", 8) != 0) hs_refuser_scenario(numero, ligne, "un composant i2c s'écrit : capteurs a 0x76, registre 0xD0 = [0x60]");
  p += 8;
  e->registre = (int)hs_entier(&p);
  while (*p == ' ') p++;
  if (e->registre < 0 || e->registre > 255 || *p != '=') hs_refuser_scenario(numero, ligne, "un registre va de 0 à 255 (0xFF), puis « = [ … ] »");
  p++;
  while (*p == ' ') p++;
  if (*p != '[') hs_refuser_scenario(numero, ligne, "les octets s'écrivent entre crochets : [0x60, 0x01]");
  p++;
  e->genre = 2;
  e->octets = malloc(256);
  for (;;) {
    while (*p == ' ' || *p == ',') p++;
    if (*p == ']') break;
    long o = hs_entier(&p);
    if (o < 0 || o > 255 || e->nombre == 256) hs_refuser_scenario(numero, ligne, "un octet va de 0 à 255 (0xFF)");
    e->octets[e->nombre++] = (uint8_t)o;
  }
}

/** « wifi se coupe », « wifi revient », « messagerie station/commandes recoit "…" », « bluetooth ecrit intervalle = 30 »,
 * « serveur "https://…/station.signe.bin" sert "station.signe.bin" » (un fichier de cette machine). */
static bool hs_lire_entree_connectee(HEntree *e, const char *nom, size_t n, const char *p, int numero, const char *ligne) {
  while (*p == ' ') p++;
  if (n == 7 && strncmp(nom, "serveur", 7) == 0) {
    /* Deux textes entre guillemets : l'adresse, puis le fichier ; rangés l'un après l'autre, séparés par un zéro. */
    const char *a1 = strchr(p, '"'), *a2 = a1 ? strchr(a1 + 1, '"') : NULL;
    const char *milieu = a2 ? a2 + 1 : NULL;
    while (milieu && *milieu == ' ') milieu++;
    const char *f1 = milieu && strncmp(milieu, "sert", 4) == 0 ? strchr(milieu, '"') : NULL, *f2 = f1 ? strchr(f1 + 1, '"') : NULL;
    if (!a2 || !f2) hs_refuser_scenario(numero, ligne, "un serveur s'écrit : serveur \"https://…/station.signe.bin\" sert \"station.signe.bin\"");
    size_t na = (size_t)(a2 - a1 - 1), nf = (size_t)(f2 - f1 - 1);
    e->genre = 8;
    e->nombre = na + 1 + nf;
    e->octets = malloc(e->nombre + 1);
    memcpy(e->octets, a1 + 1, na);
    e->octets[na] = 0;
    memcpy(e->octets + na + 1, f1 + 1, nf);
    e->octets[e->nombre] = 0;
    return true;
  }
  if (n == 4 && strncmp(nom, "wifi", 4) == 0) {
    e->genre = 5;
    if (strncmp(p, "se coupe", 8) == 0) e->valeur = 0;
    else if (strncmp(p, "revient", 7) == 0) e->valeur = 1;
    else hs_refuser_scenario(numero, ligne, "le Wi-Fi « se coupe » ou « revient »");
    return true;
  }
  if (n == 10 && strncmp(nom, "messagerie", 10) == 0) {
    const char *sujet = p;
    while (*p && *p != ' ') p++;
    size_t ns = (size_t)(p - sujet);
    e->genre = 6;
    e->registre = -1;
    for (int i = 0; i < hs_m->nombre_abonnements; i++) if (strlen(hs_m->abonnements[i].sujet) == ns && strncmp(hs_m->abonnements[i].sujet, sujet, ns) == 0) e->registre = i;
    if (e->registre < 0) hs_refuser_scenario(numero, ligne, "ce sujet n'a pas d'abonnement dans la messagerie");
    while (*p == ' ') p++;
    const char *debut = strchr(p, '"'), *fin = debut ? strrchr(debut + 1, '"') : NULL;
    if (strncmp(p, "recoit", 6) != 0 || !debut || !fin || fin == debut) hs_refuser_scenario(numero, ligne, "un message s'écrit : messagerie station/commandes recoit \"texte\"");
    e->nombre = (size_t)(fin - debut - 1);
    e->octets = malloc(e->nombre + 1);
    memcpy(e->octets, debut + 1, e->nombre);
    return true;
  }
  if (n == 9 && strncmp(nom, "bluetooth", 9) == 0) {
    if (strncmp(p, "ecrit ", 6) != 0) hs_refuser_scenario(numero, ligne, "le téléphone écrit : bluetooth ecrit intervalle = 30");
    p += 6;
    while (*p == ' ') p++;
    const char *c = p;
    while (*p && *p != ' ' && *p != '=') p++;
    size_t nc = (size_t)(p - c);
    e->genre = 7;
    e->broche = -1;
    for (int i = 0; i < hs_m->nombre_caracteristiques; i++) if (strlen(hs_m->caracteristiques[i].nom) == nc && strncmp(hs_m->caracteristiques[i].nom, c, nc) == 0) e->broche = i;
    if (e->broche < 0) hs_refuser_scenario(numero, ligne, "ce nom n'est pas une caractéristique Bluetooth");
    while (*p == ' ' || *p == '=') p++;
    /* La valeur, comme le téléphone l'écrit : un texte, ou un nombre dans le format de la caractéristique. */
    const HCaracteristique *car = &hs_m->caracteristiques[e->broche];
    e->octets = malloc(HC_TEXTE_CARTE);
    if (*p == '"') {
      const char *fin = strrchr(p + 1, '"');
      if (!fin || fin == p) hs_refuser_scenario(numero, ligne, "un texte s'écrit entre guillemets");
      e->nombre = (size_t)(fin - p - 1) < HC_TEXTE_CARTE ? (size_t)(fin - p - 1) : HC_TEXTE_CARTE;
      memcpy(e->octets, p + 1, e->nombre);
      return true;
    }
    char chiffres[64];
    size_t k = 0;
    while (*p && *p != ' ' && k < sizeof chiffres - 1) { chiffres[k++] = *p == ',' ? '.' : *p; p++; }
    chiffres[k] = 0;
    double x = strtod(chiffres, NULL);
    long u = strlen(car->uuid) == 4 ? strtol(car->uuid, NULL, 16) : -1;
    if (u == 0x2A21 || u == 0x2A6E || u == 0x2A6F) {
      long v = lround(u == 0x2A21 ? x : x * 100);
      e->octets[0] = (uint8_t)v;
      e->octets[1] = (uint8_t)(v >> 8);
      e->nombre = 2;
    } else if (u == 0x2A19) {
      e->octets[0] = (uint8_t)lround(x);
      e->nombre = 1;
    } else {
      e->nombre = strlen(chiffres);
      memcpy(e->octets, chiffres, e->nombre);
    }
    return true;
  }
  return false;
}

/* ─── Le scénario des nœuds ROS 2 ─────────────────────────────
 * « 50 ms : /cmd_vel recoit lineaire.x 0,3, angulaire.z 0,1 » (les unités de base : m/s, rad/s, volts…),
 * « 250 ms : appel arret_urgence », « 0 ms : parametre vitesse_max a 0,2 ». */

/* Un nombre écrit à la française (« 0,3 », « -12,5 ») ; rend faux s'il n'y en a pas. */
static bool hs_lire_nombre(const char **p, double *x) {
  char nombre[64];
  size_t n = 0;
  const char *q = *p;
  if (*q == '-') nombre[n++] = *q++;
  while ((isdigit((unsigned char)*q) || (*q == ',' && isdigit((unsigned char)q[1]))) && n < sizeof nombre - 1) {
    nombre[n++] = *q == ',' ? '.' : *q;
    q++;
  }
  nombre[n] = 0;
  if (!n || (n == 1 && nombre[0] == '-')) return false;
  *x = strtod(nombre, NULL);
  *p = q;
  return true;
}

typedef struct {
  double nombre;
  size_t debut, longueur;
  HTexteCarte texte;
} HChampRosSimule;

/* Les nombres des listes d'un message : autant que la ligne peut en porter (un chiffre et un « ; » chacun au moins),
   pour qu'une image entière (des dizaines de milliers d'octets) passe. Rangés après les champs et les textes. */
#define HS_ROS_TEXTES_PAR_LISTE 32

static bool hs_lire_texte_ros(const char **debut, HTexteCarte *texte) {
  const char *p = *debut;
  const char *fin = *p == '"' ? strchr(p + 1, '"') : NULL;
  if (!fin || (size_t)(fin - p - 1) > HC_TEXTE_CARTE) return false;
  texte->n = (size_t)(fin - p - 1);
  memcpy(texte->octets, p + 1, texte->n);
  texte->octets[texte->n] = 0;
  *debut = fin + 1;
  return true;
}

static bool hs_lire_entree_ros(HEntree *e, const char *nom, size_t n, const char *p, int numero, const char *ligne) {
  const HRos *ros = hs_m->ros;
  if (!ros) return false;
  while (*p == ' ') p++;
  char pourquoi[300];
  if (nom[0] == '/') {
    e->genre = 9;
    e->registre = -1;
    for (int i = 0; i < ros->nombre_recevoirs; i++) if (strlen(ros->recevoirs[i].sujet) == n && strncmp(ros->recevoirs[i].sujet, nom, n) == 0) e->registre = i;
    if (e->registre < 0) {
      snprintf(pourquoi, sizeof pourquoi, "aucun nœud ne reçoit le sujet « %.*s »", (int)n, nom);
      hs_refuser_scenario(numero, ligne, pourquoi);
    }
    const HRecevoirRos *r = &ros->recevoirs[e->registre];
    if (strncmp(p, "recoit", 6) != 0) hs_refuser_scenario(numero, ligne, "un message s'écrit : /cmd_vel recoit lineaire.x 0,3, angulaire.z 0,1");
    p += 6;
    size_t champs = (size_t)r->nombre_champs;
    size_t place_textes = 0;
    for (size_t k = 0; k < champs; k++) if (r->champs[k].liste_textes) place_textes += HS_ROS_TEXTES_PAR_LISTE;
    size_t capacite = strlen(p) / 2 + 1;
    HChampRosSimule *contenu = calloc(1, champs * sizeof *contenu + place_textes * sizeof(HTexteCarte) + capacite * sizeof(double));
    if (!contenu) hs_refuser_scenario(numero, ligne, "la mémoire du scénario est pleine");
    HTexteCarte *textes = (HTexteCarte *)(contenu + champs);
    double *listes = (double *)(textes + place_textes);
    size_t place = 0, places_textes_lues = 0;
    for (;;) {
      while (*p == ' ' || *p == ',') p++;
      if (!*p) break;
      const char *nom_champ = p;
      while (*p && *p != ' ') p++;
      size_t longueur = (size_t)(p - nom_champ);
      int k = 0;
      while (k < r->nombre_champs && (strlen(r->champs[k].chemin) != longueur || strncmp(r->champs[k].chemin, nom_champ, longueur) != 0)) k++;
      if (k == r->nombre_champs && hs_lie) {
        /* Liée à un monde : un champ que ce nœud ne lit pas (le message vient d'un autre programme) est sauté. */
        while (*p == ' ') p++;
        if (*p == '[') { const char *f = strchr(p, ']'); p = f ? f + 1 : p + strlen(p); }
        else if (*p == '"') { const char *f = strchr(p + 1, '"'); p = f ? f + 1 : p + strlen(p); }
        else while (*p && *p != ',') p++;
        continue;
      }
      if (k == r->nombre_champs) {
        snprintf(pourquoi, sizeof pourquoi, "« %.*s » n'est pas un champ d'un %s", (int)longueur, nom_champ, r->message);
        hs_refuser_scenario(numero, ligne, pourquoi);
      }
      const HChampRos *champ = &r->champs[k];
      HChampRosSimule *valeur = &contenu[k];
      while (*p == ' ') p++;
      if (champ->liste) {
        if (*p != '[') hs_refuser_scenario(numero, ligne, "une liste s'écrit entre crochets, séparée par « ; » : distances [3; 2; 0,4]");
        p++;
        valeur->debut = champ->liste_textes ? places_textes_lues : place;
        valeur->longueur = 0;
        for (;;) {
          while (*p == ' ' || *p == ';') p++;
          if (*p == ']') { p++; break; }
          if (champ->liste_textes) {
            if (valeur->longueur == HS_ROS_TEXTES_PAR_LISTE || places_textes_lues == place_textes || !hs_lire_texte_ros(&p, &textes[places_textes_lues])) {
              hs_refuser_scenario(numero, ligne, "une liste de textes s'écrit entre crochets avec des guillemets : noms [\"un\"; \"deux\"]");
            }
            places_textes_lues++;
          } else {
            if (place == capacite || !hs_lire_nombre(&p, &listes[place])) hs_refuser_scenario(numero, ligne, "une liste s'écrit entre crochets, séparée par « ; » : distances [3; 2; 0,4]");
            place++;
          }
          valeur->longueur++;
        }
      } else if (champ->texte) {
        if (!hs_lire_texte_ros(&p, &valeur->texte)) hs_refuser_scenario(numero, ligne, "un texte s'écrit entre guillemets (128 octets au plus)");
      } else if (champ->booleen && strncmp(p, "vrai", 4) == 0) {
        valeur->nombre = 1;
        p += 4;
      } else if (champ->booleen && strncmp(p, "faux", 4) == 0) {
        valeur->nombre = 0;
        p += 4;
      } else if (!hs_lire_nombre(&p, &valeur->nombre)) {
        hs_refuser_scenario(numero, ligne, "chaque champ a sa valeur : lineaire.x 0,3");
      }
    }
    e->octets = (uint8_t *)contenu;
    return true;
  }
  if (n == 5 && strncmp(nom, "appel", 5) == 0) {
    e->genre = 10;
    e->registre = -1;
    for (int i = 0; i < ros->nombre_services; i++) if (strcmp(ros->services[i].nom, p) == 0) e->registre = i;
    if (e->registre < 0) {
      snprintf(pourquoi, sizeof pourquoi, "« %s » n'est pas un service d'un nœud", p);
      hs_refuser_scenario(numero, ligne, pourquoi);
    }
    return true;
  }
  if (n == 9 && strncmp(nom, "parametre", 9) == 0) {
    const char *c = p;
    while (*p && *p != ' ') p++;
    size_t nc = (size_t)(p - c);
    e->genre = 11;
    e->registre = -1;
    for (int i = 0; i < ros->nombre_parametres; i++) if (strlen(ros->parametres[i].nom) == nc && strncmp(ros->parametres[i].nom, c, nc) == 0) e->registre = i;
    if (e->registre < 0) {
      snprintf(pourquoi, sizeof pourquoi, "« %.*s » n'est pas un paramètre d'un nœud", (int)nc, c);
      hs_refuser_scenario(numero, ligne, pourquoi);
    }
    while (*p == ' ') p++;
    if (strncmp(p, "a ", 2) != 0) hs_refuser_scenario(numero, ligne, "un paramètre se règle : parametre vitesse_max a 0,2");
    p += 2;
    if (!hs_lire_nombre(&p, &e->valeur)) hs_refuser_scenario(numero, ligne, "la valeur d'un paramètre est un nombre : parametre vitesse_max a 0,2");
    return true;
  }
  return false;
}

static int hs_comparer_entrees(const void *a, const void *b) {
  const HEntree *x = a, *y = b;
  /* Au même instant, l'ordre du scénario. */
  return x->quand < y->quand ? -1 : x->quand > y->quand ? 1 : x->ordre < y->ordre ? -1 : 1;
}

/* Une entrée, après son temps : « bouton descend », « sonde a 1,65 volts », « /cmd_vel recoit … »… Refusée (le
 * programme s'arrête) si elle ne se lit pas. */
static void hs_lire_entree(HEntree *e, const char *p, int numero, const char *ligne) {
  while (*p == ' ') p++;
  const char *nom = p;
  while (*p && *p != ' ') p++;
  size_t long_nom = (size_t)(p - nom);
  if (hs_lire_entree_ros(e, nom, long_nom, p, numero, ligne)) return;
  if (hs_lire_entree_connectee(e, nom, long_nom, p, numero, ligne)) return;
  int bus = hs_bus_nomme(nom, long_nom);
  if (bus >= 0) {
    hs_lire_entree_bus(e, bus, p, numero, ligne);
    return;
  }
  int b = hs_broche_nommee(nom, (size_t)(p - nom));
  if (b < 0) hs_refuser_scenario(numero, ligne, "ce nom n'est ni une broche ni un bus des branchements");
  while (*p == ' ') p++;
  e->broche = b;
  if (strcmp(p, "descend") == 0 || strcmp(p, "monte") == 0) {
    if (hs_m->broches[b].mode != HC_ENTREE) hs_refuser_scenario(numero, ligne, "« monte » et « descend » vont à une entrée");
    e->valeur = strcmp(p, "monte") == 0;
  } else if (p[0] == 'a' && p[1] == ' ') {
    if (hs_m->broches[b].mode != HC_ANALOGIQUE) hs_refuser_scenario(numero, ligne, "« a … volts » va à une entrée analogique");
    p += 2;
    char nombre[64];
    size_t n = 0;
    while ((isdigit((unsigned char)*p) || *p == ',' || *p == '.' || *p == '-') && n < sizeof nombre - 1) { nombre[n++] = *p == ',' ? '.' : *p; p++; }
    nombre[n] = 0;
    while (*p == ' ') p++;
    double facteur = strncmp(p, "millivolt", 9) == 0 ? 1e-3 : strncmp(p, "volt", 4) == 0 ? 1.0 : -1.0;
    if (!n || facteur < 0) hs_refuser_scenario(numero, ligne, "une tension s'écrit en volts : sonde a 1,65 volts");
    e->genre = 1;
    e->valeur = strtod(nombre, NULL) * facteur;
  } else {
    hs_refuser_scenario(numero, ligne, "une entrée « monte » ou « descend » ; une entrée analogique est « a 1,65 volts »");
  }
}

static void hs_lire_scenario(const char *chemin) {
  FILE *f = fopen(chemin, "r");
  if (!f) {
    fprintf(stderr, "Scénario : le fichier « %s » ne s'ouvre pas.\n", chemin);
    exit(2);
  }
  char ligne[512];
  int numero = 0;
  size_t places = 0;
  while (fgets(ligne, sizeof ligne, f)) {
    numero++;
    ligne[strcspn(ligne, "\r\n")] = 0;
    const char *p = ligne;
    while (*p == ' ' || *p == '\t') p++;
    if (!*p || *p == '#') continue;
    if (strncmp(p, "fin a ", 6) == 0 || strncmp(p, "fin à ", 7) == 0) {
      p += p[4] == 'a' ? 6 : 7;
      int64_t d = hs_duree(&p);
      if (d < 0) hs_refuser_scenario(numero, ligne, "la fin s'écrit avec sa durée : fin a 3 secondes");
      /* Liée à un monde : le lanceur décide de la fin (« --pendant ») ; « fin a » du scénario n'y compte pas. */
      if (!hs_lie) hs_fin = d;
      continue;
    }
    int64_t quand = hs_duree(&p);
    if (quand < 0) hs_refuser_scenario(numero, ligne, "une ligne commence par son temps : 120 ms : bouton descend");
    while (*p == ' ') p++;
    if (*p != ':') hs_refuser_scenario(numero, ligne, "il manque les deux-points après le temps");
    p++;
    HEntree e = { quand, 0, 0, 0, 0, 0, NULL, 0, 0 };
    hs_lire_entree(&e, p, numero, ligne);
    hs_ajouter_entree(e, &places);
  }
  fclose(f);
  /* Un scénario sans entrée n'a pas de tableau : qsort refuse un pointeur nul, même pour zéro élément. */
  if (hs_nombre_entrees) qsort(hs_entrees, hs_nombre_entrees, sizeof *hs_entrees, hs_comparer_entrees);
}

void hcs_preparer(const HMicrologiciel *m) {
  hs_m = m;
  for (int i = 0; i < m->nombre_broches && i < 64; i++) {
    hs_niveaux[i] = m->broches[i].mode == HC_ENTREE && m->broches[i].tirage > 0;
    hs_tensions[i] = 0;
    hs_rapports[i] = 0;
    hs_sorties_vues[i] = false;
  }
  /* Les appareils des branchements répondent (leurs registres valent 0 tant que le scénario ne dit rien). */
  for (int i = 0; i < m->nombre_appareils; i++) if (m->bus[m->appareils[i].bus].genre == 0) hs_composant(m->appareils[i].bus, m->appareils[i].adresse, true);
  /* Les entrées déjà passées (au temps 0, ou avant un réveil) sont là avant le démarrage : seul leur dernier état compte
   * pour les broches ; les registres restent ; les messages et les lignes d'avant un sommeil sont perdus. */
  bool reveil = hs_maintenant > 0;
  for (size_t k = 0; k < hs_nombre_entrees && hs_entrees[k].quand <= hs_maintenant; k++) {
    const HEntree *e = &hs_entrees[k];
    if (e->genre == 1) hs_tensions[e->broche] = e->valeur;
    else if (e->genre == 0) hs_niveaux[e->broche] = e->valeur != 0;
    else if (e->genre == 2) hs_appliquer_bus(e);
    else if (e->genre == 8) hs_servir(e);
    else if (e->genre == 11) hs_appliquer_ros(e);
    else if ((e->genre == 9 || e->genre == 10) && !reveil && hs_nombre_differes < 64) hs_differes[hs_nombre_differes++] = e;
    else if ((e->genre == 3 || e->genre == 4) && !reveil) hs_appliquer_bus(e);
    if (k + 1 > hs_prochaine_entree) hs_prochaine_entree = k + 1;
  }
}

void hcs_activer_evenements(const HMicrologiciel *m, void *file) {
  hs_file_evenements = file;
  hs_minuteries = calloc((size_t)m->nombre_evenements + 1, sizeof *hs_minuteries);
  for (int i = 0; i < m->nombre_evenements; i++) hs_minuteries[i] = m->evenements[i].genre == 1 ? hs_maintenant + m->evenements[i].periode : -1;
}

/* Une entrée du scénario : son niveau ou sa tension change ; une interruption sur ce front dépose son numéro. */
static void hs_wifi_change(bool revient);
static void *hs_file_messages;
static bool hs_wifi_connecte;

static void hs_appliquer(const HEntree *e) {
  if (e->genre == 5) {
    hs_wifi_change(e->valeur != 0);
    return;
  }
  if (e->genre == 6) {
    if (!hs_file_messages || !hs_wifi_connecte) return;
    HMessage m;
    m.abonnement = e->registre;
    m.n = e->nombre < sizeof m.texte ? e->nombre : sizeof m.texte;
    memcpy(m.texte, e->octets, m.n);
    hs_dire("messagerie ← %s : %.*s", hs_m->abonnements[e->registre].sujet, (int)m.n, m.texte);
    hs_deposer(hs_file_messages, &m);
    return;
  }
  if (e->genre == 8) {
    hs_servir(e);
    return;
  }
  if (e->genre >= 9 && e->genre <= 11) {
    hs_appliquer_ros(e);
    return;
  }
  if (e->genre == 7) {
    if (hc_decoder(e->broche, e->octets, e->nombre)) hs_dire("bluetooth ← %s", hs_m->caracteristiques[e->broche].nom);
    else hs_dire("bluetooth ← %s : refusé (pas un nombre fini)", hs_m->caracteristiques[e->broche].nom);
    return;
  }
  if (e->genre >= 2) {
    hs_appliquer_bus(e);
    return;
  }
  if (e->genre == 1) {
    hs_tensions[e->broche] = e->valeur;
    return;
  }
  bool avant = hs_niveaux[e->broche], apres = e->valeur != 0;
  hs_niveaux[e->broche] = apres;
  if (avant == apres || !hs_file_evenements) return;
  for (int i = 0; i < hs_m->nombre_evenements; i++) {
    const HEvenementCarte *x = &hs_m->evenements[i];
    if (x->genre != 0 || x->broche != e->broche) continue;
    if (x->front == 0 || (x->front > 0) == apres) hs_deposer(hs_file_evenements, &i);
  }
}


/* ─── Flash, Wi-Fi, messagerie, Bluetooth, mise à jour, sommeil ─── */

/** La flash de la carte simulée : en mémoire, gardée d'un réveil à l'autre avec les variables gardées. */
typedef struct { char cle[32]; uint8_t valeur[HC_TEXTE_CARTE + 16]; size_t n; } HCleFlash;
static HCleFlash hs_flash[64];
static int hs_nombre_flash = 0;

bool hcs_relire(const char *cle, void *valeur, size_t *n) {
  for (int i = 0; i < hs_nombre_flash; i++) {
    if (strcmp(hs_flash[i].cle, cle) == 0) {
      size_t k = hs_flash[i].n < *n ? hs_flash[i].n : *n;
      memcpy(valeur, hs_flash[i].valeur, k);
      *n = k;
      return true;
    }
  }
  return false;
}

void hcs_garder(const char *cle, const void *valeur, size_t n, bool secret) {
  (void)secret;
  int i = 0;
  while (i < hs_nombre_flash && strcmp(hs_flash[i].cle, cle) != 0) i++;
  if (i == hs_nombre_flash) {
    if (hs_nombre_flash == 64) return;
    hs_nombre_flash++;
    snprintf(hs_flash[i].cle, sizeof hs_flash[i].cle, "%s", cle);
  }
  if (n > sizeof hs_flash[i].valeur) n = sizeof hs_flash[i].valeur;
  memcpy(hs_flash[i].valeur, valeur, n);
  hs_flash[i].n = n;
}

static bool hs_wifi_connecte = false;
static char hs_reseau[HC_TEXTE_CARTE + 1];
static bool hs_messagerie_reliee = false;
static void hs_messagerie_relier(void);

int hcs_wifi(const char *reseau, const char *cle, void *file) {
  (void)cle;
  hs_file_evenements = file;
  snprintf(hs_reseau, sizeof hs_reseau, "%s", reseau);
  hs_wifi_connecte = true;
  hs_dire("wifi : connecté à « %s »", reseau);
  hs_messagerie_relier();
  return 0;
}

/* Le Wi-Fi se coupe ou revient (le scénario) : les blocs « quand le wifi … » sont joués. */
static void hs_wifi_change(bool revient) {
  if (revient == hs_wifi_connecte) return;
  hs_wifi_connecte = revient;
  hs_dire(revient ? "wifi : revenu (« %s »)" : "wifi : coupé (« %s »)", hs_reseau);
  if (revient) hs_messagerie_relier();
  else hs_messagerie_reliee = false;
  if (!hs_file_evenements) return;
  for (int i = 0; i < hs_m->nombre_evenements; i++) {
    const HEvenementCarte *x = &hs_m->evenements[i];
    if (x->genre == 2 && (x->front > 0) == revient) hs_deposer(hs_file_evenements, &i);
  }
}

static void *hs_file_messages = NULL;
static char hs_adresse_messagerie[HC_TEXTE_CARTE + 1];

/* Les messages publiés hors connexion attendent en file (comme dans le client MQTT, qui les garde en mémoire). */
#define HS_EN_ATTENTE 64
typedef struct { char sujet[HC_TEXTE_CARTE + 1]; char texte[256]; size_t n; } HEnAttente;
static HEnAttente hs_en_attente[HS_EN_ATTENTE];
static int hs_nombre_en_attente = 0;

/* La messagerie se relie dès que le Wi-Fi l'est (comme le client MQTT, qui réessaie tant que le réseau manque), puis
 * envoie ce qui attendait. */
static void hs_messagerie_relier(void) {
  if (!hs_file_messages || hs_messagerie_reliee || !hs_wifi_connecte) return;
  hs_messagerie_reliee = true;
  char montree[HC_TEXTE_CARTE + 1];
  hc_adresse_montree(hs_adresse_messagerie, montree, sizeof montree);
  hs_dire("messagerie : connectée à %s", montree);
  for (int i = 0; i < hs_nombre_en_attente; i++) hs_dire("messagerie → %s : %.*s", hs_en_attente[i].sujet, (int)hs_en_attente[i].n, hs_en_attente[i].texte);
  hs_nombre_en_attente = 0;
}

void hcs_messagerie(const HMicrologiciel *m, const char *adresse, void *file) {
  (void)m;
  hs_file_messages = file;
  snprintf(hs_adresse_messagerie, sizeof hs_adresse_messagerie, "%s", adresse);
  hs_messagerie_relier();
}

int hcs_publier(const char *sujet, const char *texte, size_t n) {
  if (n > sizeof hs_en_attente[0].texte) n = sizeof hs_en_attente[0].texte;
  if (hs_messagerie_reliee) {
    hs_dire("messagerie → %s : %.*s", sujet, (int)n, texte);
    return 0;
  }
  /* Hors connexion : en file ; la file pleine, le message est refusé (une erreur que « essayer » rattrape). */
  if (hs_nombre_en_attente == HS_EN_ATTENTE) return 2;
  HEnAttente *a = &hs_en_attente[hs_nombre_en_attente++];
  snprintf(a->sujet, sizeof a->sujet, "%s", sujet);
  memcpy(a->texte, texte, n);
  a->n = n;
  return 0;
}

void hcs_bluetooth(const HMicrologiciel *m) { hs_dire("bluetooth : « %s » visible", m->nom_bluetooth); }

void hcs_notifier(int i, const uint8_t *octets, size_t n) {
  char h[400];
  hs_hexa(h, sizeof h, octets, n);
  hs_dire("bluetooth → %s : %s", hs_m->caracteristiques[i].nom, h);
}

/* La mise à jour : le scénario dit quel fichier de cette machine le serveur sert à une adresse. La carte simulée juge le
 * fichier comme la vraie : le format hybride (HMUP : ECDSA P-256 et ML-DSA-65, l'anti-retour) avec les deux clés, ou
 * l'ancien format avec une clé ECDSA seule ; ECDSA par la commande openssl, ML-DSA-65 par mldsa-native, comme la carte. */
#define HS_SERVEURS 8
static char *hs_serveurs[HS_SERVEURS][2];
static int hs_nombre_serveurs = 0;
static bool hs_en_essai = false, hs_essai_premier = false;

static void hs_servir(const HEntree *e) {
  const char *adresse = (const char *)e->octets, *fichier = adresse + strlen(adresse) + 1;
  for (int i = 0; i < hs_nombre_serveurs; i++) {
    if (strcmp(hs_serveurs[i][0], adresse) == 0) {
      hs_serveurs[i][1] = (char *)fichier;
      return;
    }
  }
  if (hs_nombre_serveurs < HS_SERVEURS) {
    hs_serveurs[hs_nombre_serveurs][0] = (char *)adresse;
    hs_serveurs[hs_nombre_serveurs++][1] = (char *)fichier;
  }
}

H_SANS_RETOUR static void hs_relancer(int64_t quand);

#ifdef HC_AVEC_OTA
${OPENSSL_CLI_C}
#define HM_EN_MEMOIRE 1
${HMUP_C}

int hcs_mettre_a_jour(const char *adresse, const char *cle, char *raison, size_t place) {
  const char *fichier = NULL;
  for (int i = 0; i < hs_nombre_serveurs; i++) if (strcmp(hs_serveurs[i][0], adresse) == 0) fichier = hs_serveurs[i][1];
  if (!fichier || !hs_wifi_connecte) {
    snprintf(raison, place, "le serveur ne répond pas.");
    return 1;
  }
  FILE *f = fopen(fichier, "rb");
  if (!f) {
    snprintf(raison, place, "le fichier « %s » ne s'ouvre pas.", fichier);
    return 1;
  }
  fseek(f, 0, SEEK_END);
  long n = ftell(f);
  fseek(f, 0, SEEK_SET);
  uint8_t *octets = n > 0 ? malloc((size_t)n) : NULL;
  if (!octets || fread(octets, 1, (size_t)n, f) != (size_t)n) {
    fclose(f);
    free(octets);
    snprintf(raison, place, "le serveur répond 200 (longueur %ld).", n);
    return 1;
  }
  fclose(f);
  HmCles *c = malloc(sizeof *c);
  int r = c ? hm_lire_cles(cle, c, raison, place) : HM_MEMOIRE;
  uint32_t version = 0;
  if (!c) snprintf(raison, place, "la mémoire manque pour lire la clé publique.");
  else if (r) {
  } else if (c->hybride) {
    r = hm_verifier_en_memoire(octets, (size_t)n, c, hm_version_gardee(), &version, raison, place);
  } else if (hm_hybride_deja()) {
    r = 1;
    snprintf(raison, place, "cette carte a déjà reçu une mise à jour hybride : elle n'accepte plus une clé ECDSA seule.");
  } else if (n <= 64) {
    r = 1;
    snprintf(raison, place, "le fichier est trop court (%ld octets).", n);
  } else if (!hcs_ecdsa(c->ec, octets, (size_t)n - 64, octets + n - 64)) {
    r = 1;
    snprintf(raison, place, "la signature ne correspond pas : le micrologiciel est refusé.");
  }
  bool hybride = c && c->hybride;
  free(c);
  free(octets);
  if (r) {
    if (hs_openssl_absent) snprintf(raison, place, "la carte simulée vérifie la signature avec openssl, absent de cette machine.");
    return 1;
  }
  if (hybride) {
    hm_noter_attente(version, 1);
    hs_dire("mise à jour %lu téléchargée, signatures ECDSA et ML-DSA-65 vérifiées : la carte redémarre sur la nouvelle version", (unsigned long)version);
  } else {
    hs_dire("mise à jour téléchargée, signature vérifiée : la carte redémarre sur la nouvelle version");
  }
  hs_en_essai = true;
  hs_essai_premier = false;
  hs_relancer(hs_maintenant);
  return 0;
}

/* La nouvelle version a fait ses preuves : elle reste, et son numéro devient celui que la carte garde. Sans mise à jour
 * en essai, rien à valider (une version en attente qui n'a pas tenu est oubliée). La carte simulée n'a que deux
 * partitions : 0, l'ancienne, et 1, la nouvelle en essai. */
void hcs_valider_mise_a_jour(void) {
  if (!hs_en_essai) {
    hm_valider(0);
    return;
  }
  hs_en_essai = false;
  hm_valider(1);
  hs_dire("mise à jour validée");
}
#else
int hcs_mettre_a_jour(const char *adresse, const char *cle, char *raison, size_t place) {
  (void)adresse; (void)cle;
  snprintf(raison, place, "la mise à jour n'est pas compilée dans ce micrologiciel.");
  return 1;
}

void hcs_valider_mise_a_jour(void) {}
#endif

/* Le sommeil profond : la carte simulée se relance elle-même, au temps du réveil, avec ses variables gardées et sa
 * flash (dans la variable d'environnement HUMALIS_REPRISE). */
static char **hs_arguments = NULL;

static int64_t hs_reveil_par_broche(int numero, int niveau) {
  for (size_t k = hs_prochaine_entree; k < hs_nombre_entrees; k++) {
    const HEntree *e = &hs_entrees[k];
    if (e->genre == 0 && hs_m->broches[e->broche].numero == numero && (e->valeur != 0) == (niveau != 0)) return e->quand;
  }
  return -1;
}

H_SANS_RETOUR void hcs_dormir_profond(int64_t us, int broche, int niveau) {
  int64_t reveil = broche >= 0 ? hs_reveil_par_broche(broche, niveau) : hs_maintenant + us;
  char t[48];
  if (broche >= 0) hs_dire("la carte dort jusqu'à ce que la broche %d %s", broche, niveau ? "monte" : "descende");
  else {
    hs_temps(t, sizeof t, us);
    hs_dire("la carte dort %s", t);
  }
  if (reveil < 0 || reveil >= hs_fin) {
    hs_maintenant = hs_fin;
    hs_dire("fin de la simulation");
    exit(0);
  }
  hs_relancer(reveil);
}

/* La carte redémarre (réveil, ou nouvelle version) : la carte simulée se relance elle-même, à ce temps. */
H_SANS_RETOUR static void hs_relancer(int64_t reveil) {
  /* L'état qui survit : le temps, la nouvelle version en essai, les variables gardées, la flash. */
  size_t place = 64 + (size_t)hs_m->nombre_gardees * 40 + (size_t)hs_nombre_flash * (32 + 3 * (HC_TEXTE_CARTE + 16));
  char *etat = malloc(place);
  size_t k = (size_t)snprintf(etat, place, "%lld%s", (long long)reveil, !hs_en_essai ? "" : hs_essai_premier ? "?" : "!");
  for (int i = 0; i < hs_m->nombre_gardees; i++) {
    HValeur *v = hs_m->gardees[i];
    k += (size_t)snprintf(etat + k, place - k, ";%d:%.17g", (int)v->genre, v->genre == H_BOOLEEN ? (double)v->v.b : v->genre == H_ENTIER ? (double)v->v.e : v->v.n);
  }
  for (int i = 0; i < hs_nombre_flash; i++) {
    k += (size_t)snprintf(etat + k, place - k, "|%s=", hs_flash[i].cle);
    for (size_t j = 0; j < hs_flash[i].n; j++) k += (size_t)snprintf(etat + k, place - k, "%02X", hs_flash[i].valeur[j]);
  }
  setenv("HUMALIS_REPRISE", etat, 1);
  fflush(stdout);
#ifdef __EMSCRIPTEN__
  free(etat);
  hcs_arreter("dans une page, la carte simulée ne se relance pas (sommeil profond, mise à jour).");
#endif
  execv(hs_arguments[0], hs_arguments);
  hcs_arreter("la carte simulée ne peut pas se relancer.");
}

/* Au réveil : le temps, les variables gardées et la flash reprennent leur valeur. */
static void hs_reprendre(void) {
  const char *etat = getenv("HUMALIS_REPRISE");
  if (!etat) return;
  char *fin;
  hs_maintenant = strtoll(etat, &fin, 10);
  /* « ! » : une nouvelle version vient d'être installée (premier démarrage) ; « ? » : elle a déjà démarré une fois sans
   * être validée, et ce redémarrage-ci la défait. */
  int essai = *fin == '!' ? 1 : *fin == '?' ? 2 : 0;
  if (essai) fin++;
  for (int i = 0; i < hs_m->nombre_gardees && *fin == ';'; i++) {
    int genre = (int)strtol(fin + 1, &fin, 10);
    double x = strtod(fin + 1, &fin);
    HValeur *v = hs_m->gardees[i];
    v->genre = (HGenre)genre;
    if (genre == H_BOOLEEN) v->v.b = x != 0;
    else if (genre == H_ENTIER) v->v.e = (int64_t)x;
    else v->v.n = x;
  }
  while (*fin == '|' && hs_nombre_flash < 64) {
    HCleFlash *f = &hs_flash[hs_nombre_flash++];
    const char *egal = strchr(fin + 1, '=');
    if (!egal) break;
    snprintf(f->cle, sizeof f->cle, "%.*s", (int)(egal - fin - 1), fin + 1);
    fin = (char *)egal + 1;
    f->n = 0;
    while (isxdigit((unsigned char)fin[0]) && isxdigit((unsigned char)fin[1]) && f->n < sizeof f->valeur) {
      char h[3] = { fin[0], fin[1], 0 };
      f->valeur[f->n++] = (uint8_t)strtol(h, NULL, 16);
      fin += 2;
    }
  }
  unsetenv("HUMALIS_REPRISE");
  if (essai == 1) {
    hs_dire("redémarrage");
    hs_en_essai = true;
    hs_essai_premier = true;
  } else {
    hs_dire("réveil");
    if (essai == 2) hs_dire("la nouvelle version n'a pas été validée : retour à l'ancienne");
  }
}

/* ─── Les nœuds ROS 2 sur la carte simulée ──────────────────── */

/* Un nombre pour le journal, à la française : « 0,3 », « 12 ». */
static void hs_nombre_fr(char *t, size_t place, double x) {
  snprintf(t, place, "%.10g", x);
  char *v = strchr(t, '.');
  if (v) *v = ',';
}

static void hs_appliquer_ros(const HEntree *e) {
  const HRos *ros = hs_m->ros;
  if (e->genre == 9) {
    const HRecevoirRos *x = &ros->recevoirs[e->registre];
    const HChampRosSimule *valeurs = (const HChampRosSimule *)e->octets;
    size_t place_textes = 0;
    for (int k = 0; k < x->nombre_champs; k++) if (x->champs[k].liste_textes) place_textes += HS_ROS_TEXTES_PAR_LISTE;
    const HTexteCarte *textes = (const HTexteCarte *)(valeurs + x->nombre_champs);
    const double *listes = (const double *)(textes + place_textes);
    hcs_verrouiller();
    for (int k = 0; k < x->nombre_champs; k++) {
      const HChampRos *champ = &x->champs[k];
      const HChampRosSimule *v = &valeurs[k];
      if (champ->texte) {
        *champ->texte = v->texte;
      } else if (champ->liste) {
        HListe *liste = (HListe *)champ->variable->v.o;
        size_t n = v->longueur < liste->borne ? v->longueur : liste->borne;
        if (champ->liste_textes) {
          memcpy(liste->textes_carte, textes + v->debut, n * sizeof *textes);
        } else for (size_t j = 0; j < n; j++) {
          double nombre = listes[v->debut + j];
          liste->elements[j] = champ->booleen ? h_booleen(nombre != 0) : h_nombre(nombre);
        }
        liste->nombre = n;
      } else {
        *champ->variable = champ->booleen ? h_booleen(v->nombre != 0) : h_nombre(v->nombre);
      }
    }
    hcs_deverrouiller();
    hc_ros_signaler_reception(e->registre);
  }
  else if (e->genre == 10) hc_ros_appeler(e->registre);
  else {
    hc_ros_regler_parametre(e->registre, e->valeur);
    char v[48];
    hs_nombre_fr(v, sizeof v, e->valeur);
    hs_dire("paramètre %s : %s", ros->parametres[e->registre].nom, v);
  }
}

void hcs_ros_lancer(const HMicrologiciel *m) {
  (void)m;
  for (int i = 0; i < hs_nombre_differes; i++) hs_appliquer_ros(hs_differes[i]);
  hs_nombre_differes = 0;
}

/* Liée à un monde : la publication, entière, au format du scénario (« P /cmd_vel recoit lineaire.x 0,3, … »), pour
 * que le lanceur la donne aux nœuds qui reçoivent ce sujet. */
static size_t hs_lie_nombre(char *t, size_t place, const HValeur *v) {
  double x = v->genre == H_ENTIER ? (double)v->v.e : v->genre == H_BOOLEEN ? (double)v->v.b : v->v.n;
  if (!isfinite(x)) x = 0;
  int n = snprintf(t, place, "%.10f", x);
  if (n < 0 || (size_t)n >= place) return 0;
  char *point = strchr(t, '.');
  if (point) {
    char *fin = t + n;
    while (fin > point + 1 && fin[-1] == '0') *--fin = 0;
    if (fin == point + 1) *--fin = 0;
    else *point = ',';
    n = (int)(fin - t);
  }
  if (strcmp(t, "-0") == 0) { t[0] = '0'; t[1] = 0; n = 1; }
  return (size_t)n;
}

static void hs_lie_publier(int p) {
  const HPublicationRos *x = &hs_m->ros->publications[p];
  bool urgence = hc_ros_en_urgence();
  static char ligne[1 << 17];
  size_t k = (size_t)snprintf(ligne, sizeof ligne, "P %s recoit", x->sujet);
  for (int i = 0; i < x->nombre_champs && k < sizeof ligne - 256; i++) {
    const HChampRos *c = &x->champs[i];
    k += (size_t)snprintf(ligne + k, sizeof ligne - k, "%s %s ", i ? "," : "", c->chemin);
    if (c->texte) {
      k += (size_t)snprintf(ligne + k, sizeof ligne - k, "\"%s\"", c->texte->octets);
    } else if (c->liste) {
      const HListe *l = (const HListe *)c->variable->v.o;
      ligne[k++] = '[';
      for (size_t j = 0; j < l->nombre && k < sizeof ligne - 256; j++) {
        if (j) { ligne[k++] = ';'; ligne[k++] = ' '; }
        if (c->liste_textes) k += (size_t)snprintf(ligne + k, sizeof ligne - k, "\"%s\"", ((const HTexteCarte *)l->textes_carte)[j].octets);
        else k += hs_lie_nombre(ligne + k, sizeof ligne - k, &l->elements[j]);
      }
      ligne[k++] = ']';
      ligne[k] = 0;
    } else if (c->booleen) {
      k += (size_t)snprintf(ligne + k, sizeof ligne - k, "%s", c->variable->v.b ? "vrai" : "faux");
    } else if (c->twist && urgence) {
      k += (size_t)snprintf(ligne + k, sizeof ligne - k, "0");
    } else {
      k += hs_lie_nombre(ligne + k, sizeof ligne - k, c->variable);
    }
  }
  printf("%s\n", ligne);
}

bool hcs_ros_publier_champs(int p) {
  if (hs_lie) hs_lie_publier(p);
  const HPublicationRos *x = &hs_m->ros->publications[p];
  if (strcmp(x->message, "Twist") == 0 || strcmp(x->message, "Odometry") == 0
      || strcmp(x->message, "Imu") == 0 || strcmp(x->message, "BatteryState") == 0
      || strcmp(x->message, "LaserScan") == 0) return false;
  bool urgence = hc_ros_en_urgence();
  char ligne[1200] = { 0 };
  size_t place = 0;
  hcs_verrouiller();
  for (int i = 0; i < x->nombre_champs && place < sizeof ligne - 1; i++) {
    const HChampRos *c = &x->champs[i];
    const char *sep = place ? ", " : "";
    if (c->texte) {
      place += (size_t)snprintf(ligne + place, sizeof ligne - place, "%s%s \"%s\"", sep, c->chemin, c->texte->octets);
    } else if (c->liste) {
      const HListe *l = (const HListe *)c->variable->v.o;
      place += (size_t)snprintf(ligne + place, sizeof ligne - place, "%s%s (%zu valeurs)", sep, c->chemin, l->nombre);
    } else if (c->booleen) {
      place += (size_t)snprintf(ligne + place, sizeof ligne - place, "%s%s %s", sep, c->chemin, c->variable->v.b ? "vrai" : "faux");
    } else {
      char valeur[48];
      double nombre = (c->twist && urgence) ? 0.0 : (c->variable->genre == H_ENTIER ? (double)c->variable->v.e : c->variable->v.n);
      hs_nombre_fr(valeur, sizeof valeur, nombre);
      place += (size_t)snprintf(ligne + place, sizeof ligne - place, "%s%s %s", sep, c->chemin, valeur);
    }
  }
  hcs_deverrouiller();
  hs_dire("%s : %s", x->sujet, ligne);
  return true;
}

static void hs_lie_twist(const HPublicationRos *x, const double *valeurs) {
  if (!hs_lie || strcmp(x->message, "Twist") != 0) return;
  char pbuf[256];
  size_t pk = (size_t)snprintf(pbuf, sizeof pbuf, "P %s recoit", x->sujet);
  for (int c = 0, j = 0; c < x->nombre_champs && pk < sizeof pbuf - 64; c++) {
    if (x->champs[c].liste) continue;
    char t[48];
    hs_nombre_fr(t, sizeof t, valeurs[j++]);
    pk += (size_t)snprintf(pbuf + pk, sizeof pbuf - pk, "%s %s %s", c ? "," : "", x->champs[c].chemin, t);
  }
  printf("%s\n", pbuf);
}

/* « [100 ms] /odom : vitesse.lineaire.x 0,3 » : les champs non nuls ; « tout à zéro » sinon. */
void hcs_ros_publier(int p, const double *valeurs, const double *liste, size_t nombre_liste) {
  (void)liste;
  const HPublicationRos *x = &hs_m->ros->publications[p];
  hs_lie_twist(x, valeurs);
  char ligne[1200];
  size_t k = 0;
  ligne[0] = 0;
  for (int c = 0, j = 0; c < x->nombre_champs; c++) {
    if (x->champs[c].liste) {
      if (nombre_liste) k += (size_t)snprintf(ligne + k, sizeof ligne - k, "%s%s (%zu valeurs)", k ? ", " : "", x->champs[c].chemin, nombre_liste);
      continue;
    }
    double v = valeurs[j++];
    if (v == 0.0 || k >= sizeof ligne - 80) continue;
    char t[48];
    hs_nombre_fr(t, sizeof t, v);
    k += (size_t)snprintf(ligne + k, sizeof ligne - k, "%s%s %s", k ? ", " : "", x->champs[c].chemin, t);
  }
  hs_dire("%s : %s", x->sujet, k ? ligne : "tout à zéro");
}

void hcs_ros_etat(int etat) {
  if (hs_lie) printf("X %s\n", hs_m->ros->etats[etat]);
  hs_dire("état : %s", hs_m->ros->etats[etat]);
}

void hcs_ros_repondre(int service, bool reussi, const char *texte, size_t octets) {
  const char *nom = hs_m->ros->services[service].nom;
  if (!reussi) hs_dire("service %s : échec (%.*s)", nom, (int)octets, texte);
  else if (octets) hs_dire("service %s : %.*s", nom, (int)octets, texte);
  else hs_dire("service %s : fait", nom);
}

void hcs_ros_arreter(void) {
  if (!hs_lie || !hs_m->ros) return;
  static const double zero[6] = { 0 };
  for (int p = 0; p < hs_m->ros->nombre_publications; p++) hs_lie_twist(&hs_m->ros->publications[p], zero);
}

/* ─── La boucle de la simulation ──────────────────────────────────────── */

static void hs_donner_la_main(HFil *f) {
  hs_courant = f;
#ifdef __EMSCRIPTEN__
  hs_moi = f;
  emscripten_fiber_swap(&hs_fibre_ordonnanceur, &f->fibre);
  hs_moi = NULL;
#else
  pthread_cond_signal(&f->tour);
  while (hs_courant != NULL) pthread_cond_wait(&hs_rendu, &hs_verrou);
#endif
}

static HFil *hs_choisir(void) {
  HFil *choisi = NULL;
  for (int i = 0; i < hs_nombre_fils; i++) {
    HFil *f = &hs_fils[i];
    if (f->etat == F_PRET && (!choisi || f->priorite > choisi->priorite)) choisi = f;
  }
  return choisi;
}

/* Liée à un monde : la fin d'un pas. La carte dit « F », puis lit les entrées du monde (posées à ce temps) jusqu'au
 * temps suivant (« T … ») ; l'entrée standard fermée termine la simulation. */
#ifdef __EMSCRIPTEN__
/* Le pas suivant, donné par la page : les entrées puis « T … », en un texte (libéré par la carte). */
EM_ASYNC_JS(char *, hs_attendre_pas, (void), {
  const texte = await Module.pasSuivant();
  const n = lengthBytesUTF8(texte) + 1;
  const p = _malloc(n);
  stringToUTF8(texte, p, n);
  return p;
});
#endif

static void hs_lie_pas(void) {
  printf("F\n");
  fflush(stdout);
  static char *ligne = NULL;
  static size_t place = 0;
#ifdef __EMSCRIPTEN__
  /* Ce qui suivait « T … » dans le texte précédent est lu d'abord, comme une ligne suivante de l'entrée standard. */
  static char *pas = NULL, *curseur = NULL;
  if (!pas || !*curseur) { free(pas); pas = curseur = hs_attendre_pas(); }
#endif
  for (;;) {
#ifdef __EMSCRIPTEN__
    if (!*curseur) { free(pas); pas = curseur = hs_attendre_pas(); }
    char *fin = strchr(curseur, '\n');
    size_t longueur = fin ? (size_t)(fin - curseur) : strlen(curseur);
    if (longueur + 1 > place) { place = longueur + 1; ligne = realloc(ligne, place); }
    memcpy(ligne, curseur, longueur);
    ligne[longueur] = 0;
    curseur += longueur + (fin ? 1 : 0);
    ssize_t n = (ssize_t)longueur;
#else
    ssize_t n = getline(&ligne, &place, stdin);
    if (n < 0) exit(0);
#endif
    while (n > 0 && (ligne[n - 1] == '\n' || ligne[n - 1] == '\r')) ligne[--n] = 0;
    if (ligne[0] == 'T' && ligne[1] == ' ') {
      int64_t t = strtoll(ligne + 2, NULL, 10);
      hs_cible = t > hs_maintenant ? t : hs_maintenant;
      return;
    }
    if (ligne[0] == 'Q') exit(0);
    if (ligne[0] == 'E' && ligne[1] == ' ') {
      HEntree e = { hs_maintenant, 0, 0, 0, 0, 0, NULL, 0, 0 };
      hs_lire_entree(&e, ligne + 2, 0, ligne + 2);
      hs_appliquer(&e);
      free(e.octets);
    }
  }
}

int hcs_tourner(const HMicrologiciel *m) {
  (void)m;
  /* Les entrées du temps 0 sont posées avant tout ; celles d'après arrivent à leur heure. */
  hs_demarre = true;
  if (hs_lie) {
    /* Ce que le lanceur doit savoir : les nœuds, et les sujets qu'ils reçoivent. */
    for (int i = 0; hs_m->ros && i < hs_m->ros->nombre_noeuds; i++) printf("N %s\n", hs_m->ros->noeuds[i]);
    for (int i = 0; hs_m->ros && i < hs_m->ros->nombre_recevoirs; i++) printf("R %s\n", hs_m->ros->recevoirs[i].sujet);
  }
  pthread_mutex_lock(&hs_verrou);
  for (;;) {
    HFil *f = hs_choisir();
    if (f) {
      hs_donner_la_main(f);
      continue;
    }
    /* Rien n'est prêt : le temps avance jusqu'au prochain réveil, à la prochaine entrée ou minuterie, ou à la fin. */
    int64_t prochain = hs_fin;
    for (int i = 0; i < hs_nombre_fils; i++) if (hs_fils[i].etat == F_DORT && hs_fils[i].reveil < prochain) prochain = hs_fils[i].reveil;
    if (hs_prochaine_entree < hs_nombre_entrees && hs_entrees[hs_prochaine_entree].quand < prochain) prochain = hs_entrees[hs_prochaine_entree].quand;
    for (int i = 0; hs_minuteries && i < m->nombre_evenements; i++) if (hs_minuteries[i] >= 0 && hs_minuteries[i] < prochain) prochain = hs_minuteries[i];
    if (prochain < hs_maintenant) prochain = hs_maintenant;
    if (hs_lie && prochain > hs_cible) prochain = hs_cible + 1;
    /* Le chien de garde : un tour suivi qui dure plus que lui fait redémarrer la carte. */
    if (hs_chien) {
      for (int i = 0; i < hs_nombre_fils; i++) {
        HFil *x = &hs_fils[i];
        if (x->en_tour && x->debut_tour + hs_chien <= prochain) {
          hs_maintenant = x->debut_tour + hs_chien;
          char d[48];
          hs_temps(d, sizeof d, hs_chien);
          if (hs_chien % 1000000 == 0) snprintf(d, sizeof d, "%lld s", (long long)(hs_chien / 1000000));
          hs_dire("chien de garde : la tâche « %s » n'a pas fini son tour depuis %s ; la carte redémarre.", x->nom, d);
          exit(3);
        }
      }
    }
    if (hs_lie && prochain > hs_cible) {
      hs_maintenant = hs_cible;
      hs_lie_pas();
      continue;
    }
    if (prochain >= hs_fin) {
      hs_maintenant = hs_fin;
      hs_dire("fin de la simulation");
      exit(0);
    }
    hs_maintenant = prochain;
    while (hs_prochaine_entree < hs_nombre_entrees && hs_entrees[hs_prochaine_entree].quand <= hs_maintenant) hs_appliquer(&hs_entrees[hs_prochaine_entree++]);
    for (int i = 0; hs_minuteries && i < m->nombre_evenements; i++) {
      if (hs_minuteries[i] >= 0 && hs_minuteries[i] <= hs_maintenant) {
        hs_deposer(hs_file_evenements, &i);
        hs_minuteries[i] += m->evenements[i].periode;
      }
    }
    for (int i = 0; i < hs_nombre_fils; i++) if (hs_fils[i].etat == F_DORT && hs_fils[i].reveil <= hs_maintenant) hs_fils[i].etat = F_PRET;
  }
}

/* ─── Le lancement ────────────────────────────────────────────────────── */

extern HMicrologiciel hc_micrologiciel;

int main(int argc, char **argv) {
  hs_m = &hc_micrologiciel;
  hs_arguments = argv;
  int a = 1;
  if (argc > a && strcmp(argv[a], "--monde") == 0) {
    hs_lie = true;
    hs_fin = INT64_MAX;
    a++;
  }
  if (argc > a) hs_lire_scenario(argv[a]);
  hs_reprendre();
  return hc_lancer(&hc_micrologiciel);
}
`;
