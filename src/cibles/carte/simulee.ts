/**
 * carte-simulee.c : la carte simulée, pour essayer un micrologiciel sur cette machine, sans matériel.
 *
 * - Un temps virtuel et une simulation à événements : seules les attentes font avancer le temps ; le temps de calcul
 *   n'est pas mesuré.
 * - Chaque tâche a son fil d'exécution, mais un seul tourne à la fois : à chaque instant, la tâche prête de plus haute
 *   priorité (puis la première écrite) ; la tâche des événements (interruptions, minuteries) passe avant toutes.
 * - Un scénario donne les entrées : « 120 ms : bouton descend », « 0 ms : sonde a 1,65 volts », « fin a 3 secondes ».
 * - Le journal porte le temps : « [120 ms] led : allumée ».
 *
 * Écrit avec String.raw : le C s'écrit tel quel.
 */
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

/* ─── Le temps, les fils, l'ordonnanceur ──────────────────────────────── */

typedef enum { F_PRET, F_DORT, F_FILE, F_FINI } HEtatFil;

typedef struct HFil {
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

static void hs_temps(char *dans, size_t n, int64_t us) {
  if (us % 1000 == 0) snprintf(dans, n, "%lld ms", (long long)(us / 1000));
  else {
    snprintf(dans, n, "%.3f ms", (double)us / 1000.0);
    char *p = strchr(dans, '.');
    if (p) *p = ',';
    /* les zéros de trop : « 0,500 ms » → « 0,5 ms » */
    char *fin = strstr(dans, " ms");
    while (fin && fin[-1] == '0') { memmove(fin - 1, fin, strlen(fin) + 1); fin--; }
  }
}

void hcs_ligne(const char *texte, size_t octets, bool erreur) {
  (void)erreur;
  char t[48];
  hs_temps(t, sizeof t, hs_maintenant);
  printf("[%s] %.*s\n", t, (int)octets, texte);
  fflush(stdout);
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

/* Le fil courant rend la main à l'ordonnanceur, puis attend son tour (sous hs_verrou). */
static void hs_ceder(void) {
  HFil *moi = hs_moi;
  hs_courant = NULL;
  pthread_cond_signal(&hs_rendu);
  while (hs_courant != moi) pthread_cond_wait(&moi->tour, &hs_verrou);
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
  if (!hs_demarre) return hs_deposer(file, element);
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

typedef struct { int64_t quand; int broche; int genre; /* 0 niveau, 1 tension */ double valeur; } HEntree;
static HEntree *hs_entrees = NULL;
static size_t hs_nombre_entrees = 0, hs_prochaine_entree = 0;
static void *hs_file_evenements = NULL;
static int64_t *hs_minuteries = NULL;

void hcs_ecrire(const HBroche *b, int i, bool niveau) {
  if (hs_sorties_vues[i] && hs_niveaux[i] == niveau) return;
  hs_sorties_vues[i] = true;
  hs_niveaux[i] = niveau;
  hs_dire("%s : %s", b->nom, niveau ? "allumée" : "éteinte");
}

bool hcs_lire(const HBroche *b, int i) { (void)b; return hs_niveaux[i]; }

void hcs_regler(const HBroche *b, int i, double rapport) {
  if (hs_sorties_vues[i] && fabs(hs_rapports[i] - rapport) < 1e-9) return;
  hs_sorties_vues[i] = true;
  hs_rapports[i] = rapport;
  char p[40];
  snprintf(p, sizeof p, "%.4g", rapport * 100.0);
  char *v = strchr(p, '.');
  if (v) *v = ',';
  hs_dire("%s : %s %%", b->nom, p);
}

double hcs_tension(const HBroche *b, int i) { (void)b; return hs_tensions[i]; }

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

static int hs_comparer_entrees(const void *a, const void *b) {
  const HEntree *x = a, *y = b;
  return x->quand < y->quand ? -1 : x->quand > y->quand ? 1 : 0;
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
      hs_fin = d;
      continue;
    }
    int64_t quand = hs_duree(&p);
    if (quand < 0) hs_refuser_scenario(numero, ligne, "une ligne commence par son temps : 120 ms : bouton descend");
    while (*p == ' ') p++;
    if (*p != ':') hs_refuser_scenario(numero, ligne, "il manque les deux-points après le temps");
    p++;
    while (*p == ' ') p++;
    const char *nom = p;
    while (*p && *p != ' ') p++;
    int b = hs_broche_nommee(nom, (size_t)(p - nom));
    if (b < 0) hs_refuser_scenario(numero, ligne, "cette broche n'est pas dans les branchements");
    while (*p == ' ') p++;
    HEntree e = { quand, b, 0, 0 };
    if (strcmp(p, "descend") == 0 || strcmp(p, "monte") == 0) {
      if (hs_m->broches[b].mode != HC_ENTREE) hs_refuser_scenario(numero, ligne, "« monte » et « descend » vont à une entrée");
      e.valeur = strcmp(p, "monte") == 0;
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
      e.genre = 1;
      e.valeur = strtod(nombre, NULL) * facteur;
    } else {
      hs_refuser_scenario(numero, ligne, "une entrée « monte » ou « descend » ; une entrée analogique est « a 1,65 volts »");
    }
    if (hs_nombre_entrees == places) {
      places = places ? places * 2 : 16;
      hs_entrees = realloc(hs_entrees, places * sizeof *hs_entrees);
    }
    hs_entrees[hs_nombre_entrees++] = e;
  }
  fclose(f);
  qsort(hs_entrees, hs_nombre_entrees, sizeof *hs_entrees, hs_comparer_entrees);
}

void hcs_preparer(const HMicrologiciel *m) {
  hs_m = m;
  for (int i = 0; i < m->nombre_broches && i < 64; i++) {
    hs_niveaux[i] = m->broches[i].mode == HC_ENTREE && m->broches[i].tirage > 0;
    hs_tensions[i] = 0;
    hs_rapports[i] = 0;
    hs_sorties_vues[i] = false;
  }
}

void hcs_activer_evenements(const HMicrologiciel *m, void *file) {
  hs_file_evenements = file;
  hs_minuteries = calloc((size_t)m->nombre_evenements + 1, sizeof *hs_minuteries);
  for (int i = 0; i < m->nombre_evenements; i++) hs_minuteries[i] = m->evenements[i].genre == 1 ? hs_maintenant + m->evenements[i].periode : -1;
}

/* Une entrée du scénario : son niveau ou sa tension change ; une interruption sur ce front dépose son numéro. */
static void hs_appliquer(const HEntree *e) {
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

/* ─── La boucle de la simulation ──────────────────────────────────────── */

static void hs_donner_la_main(HFil *f) {
  hs_courant = f;
  pthread_cond_signal(&f->tour);
  while (hs_courant != NULL) pthread_cond_wait(&hs_rendu, &hs_verrou);
}

static HFil *hs_choisir(void) {
  HFil *choisi = NULL;
  for (int i = 0; i < hs_nombre_fils; i++) {
    HFil *f = &hs_fils[i];
    if (f->etat == F_PRET && (!choisi || f->priorite > choisi->priorite)) choisi = f;
  }
  return choisi;
}

int hcs_tourner(const HMicrologiciel *m) {
  (void)m;
  /* Les entrées du temps 0 sont posées avant tout ; celles d'après arrivent à leur heure. */
  hs_demarre = true;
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
  hcs_preparer(&hc_micrologiciel);
  if (argc > 1) hs_lire_scenario(argv[1]);
  /* Les entrées du temps 0 (une tension de départ, une entrée déjà basse) sont là avant le démarrage. */
  while (hs_prochaine_entree < hs_nombre_entrees && hs_entrees[hs_prochaine_entree].quand <= 0) {
    const HEntree *e = &hs_entrees[hs_prochaine_entree++];
    if (e->genre == 1) hs_tensions[e->broche] = e->valeur;
    else hs_niveaux[e->broche] = e->valeur != 0;
  }
  return hc_lancer(&hc_micrologiciel);
}
`;
