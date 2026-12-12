/**
 * monde.c : le monde simulé (Zone 5, S2 et S3), un programme C lié à MuJoCo que `humalis lancer … --monde …` compile
 * à chaque lancement avec le plan du modèle (les noms MuJoCo de chaque partie reliée au programme).
 *
 * - Il charge le MJCF écrit par Humalis, lance chaque programme (sa carte simulée, liée : « micrologiciel --monde »)
 *   et les fait avancer ensemble, pas à pas (1 ms) : à chaque pas, les capteurs lus dans l'état du monde partent vers
 *   les programmes (« E … »), chaque programme tourne jusqu'au temps suivant (« T … ») et rend ses broches, ses
 *   publications et son journal ; puis les modulations deviennent les commandes des moteurs et MuJoCo avance d'un pas.
 * - Les sujets sont reliés entre les programmes et au monde, sans ROS : une publication part, au pas suivant, vers
 *   chaque autre programme qui reçoit ce sujet.
 * - Tout est déterministe : le même monde et les mêmes programmes donnent le même journal.
 * - Le journal garde le format de la carte simulée : « [1240 ms] base-mobile : moteur_gauche : 35 % ».
 *
 * Écrit avec String.raw : le C s'écrit tel quel. `ecrireMondeC` y ajoute les tables du plan.
 */
import type { PlanDuModele } from './mjcf.js';

export const MONDE_SIMULE_C = String.raw`/*
 * monde.c : le monde simulé d'un robot Humalis, avec MuJoCo (produit par Humalis).
 *   cc -std=c11 -O2 -o monde monde.c <options de MuJoCo> -lm
 *   ./monde monde.xml --pendant 10000000 --vitesse 1 --programme base-mobile ./base-mobile
 */
#if !defined(_POSIX_C_SOURCE)
#define _POSIX_C_SOURCE 200809L
#endif
#include <mujoco/mujoco.h>

#include <errno.h>
#include <math.h>
#include <signal.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <sys/types.h>
#include <sys/wait.h>

#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif

/* ─── Le plan du modèle (écrit par Humalis) ───────────────────────────── */

typedef struct { const char *nom, *corps; } HMRobot;
typedef struct { int robot; const char *actionneur, *articulation; int programme; const char *modulation, *sens; } HMMoteur;
typedef struct { int robot; const char *articulation; int programme; const char *entree; int fentes; } HMCodeur;
typedef struct { int robot; const char *geom; int programme; const char *entree; } HMContact;
/** genre : 0 laser, 1 centrale inertielle, 2 distance, 3 articulations, 4 caméra. */
typedef struct { int robot; int genre; const char *nom, *site, *sujet; int rayons; double minimum, maximum; int64_t periode; } HMCapteur;
typedef struct { const char *nom, *geom, *corps; } HMForme;

/*__PLAN__*/

/* ─── Les nombres et le temps du journal, à la française ──────────────── */

static int64_t hm_maintenant = 0;

static void hm_temps(char *dans, size_t n, int64_t us) {
  if (us % 1000 == 0) snprintf(dans, n, "%lld ms", (long long)(us / 1000));
  else {
    snprintf(dans, n, "%.3f ms", (double)us / 1000.0);
    char *p = strchr(dans, '.');
    if (p) *p = ',';
    char *fin = strstr(dans, " ms");
    while (fin && fin[-1] == '0') { memmove(fin - 1, fin, strlen(fin) + 1); fin--; }
  }
}

/** « 0,3 », « -12 », « 0 » : au plus « decimales » chiffres après la virgule, sans zéro de trop. */
static size_t hm_nombre(char *t, size_t place, double x, int decimales) {
  if (!isfinite(x)) x = 0;
  int n = snprintf(t, place, "%.*f", decimales, x);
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

static int hm_plusieurs = 0;

static void hm_journal(const char *qui, const char *texte) {
  char t[48];
  hm_temps(t, sizeof t, hm_maintenant);
  if (qui && hm_plusieurs) printf("[%s] %s : %s\n", t, qui, texte);
  else if (qui) printf("[%s] %s\n", t, texte);
  else printf("[%s] monde : %s\n", t, texte);
}

/* ─── Les programmes liés ─────────────────────────────────────────────── */

typedef struct { char *octets; size_t n, place; } HMTampon;

static void hm_ajouter(HMTampon *t, const char *texte, size_t n) {
  if (t->n + n + 1 > t->place) {
    t->place = (t->n + n + 1) * 2;
    t->octets = realloc(t->octets, t->place);
    if (!t->octets) { fprintf(stderr, "monde : la mémoire manque.\n"); exit(1); }
  }
  memcpy(t->octets + t->n, texte, n);
  t->n += n;
  t->octets[t->n] = 0;
}

#define HM_BROCHES 64
typedef struct {
  const char *nom, *chemin, *scenario;
  pid_t pid;
  FILE *vers, *depuis;
  bool fini;
  int code;
  char *noeuds[16];
  int nombre_noeuds;
  char *recus[64];
  int nombre_recus;
  char etat[96];
  char broches[HM_BROCHES][64];
  double valeurs[HM_BROCHES];
  int nombre_broches;
  /* Les entrées à donner au pas en cours, et celles reçues des autres programmes pour le pas suivant. */
  HMTampon courant, prochain;
} HMProgramme;

#define HM_PROGRAMMES 16
static HMProgramme hm_programmes[HM_PROGRAMMES];
static int hm_nombre_programmes = 0;

static double hm_broche(const HMProgramme *p, const char *nom) {
  for (int i = 0; i < p->nombre_broches; i++) if (strcmp(p->broches[i], nom) == 0) return p->valeurs[i];
  return 0;
}

static void hm_regler_broche(HMProgramme *p, const char *nom, double valeur) {
  for (int i = 0; i < p->nombre_broches; i++) if (strcmp(p->broches[i], nom) == 0) { p->valeurs[i] = valeur; return; }
  if (p->nombre_broches == HM_BROCHES) return;
  snprintf(p->broches[p->nombre_broches], sizeof p->broches[0], "%s", nom);
  p->valeurs[p->nombre_broches++] = valeur;
}

static bool hm_recoit(const HMProgramme *p, const char *sujet, size_t n) {
  for (int i = 0; i < p->nombre_recus; i++) if (strlen(p->recus[i]) == n && strncmp(p->recus[i], sujet, n) == 0) return true;
  return false;
}

static void hm_lancer(HMProgramme *p) {
  int vers[2], depuis[2];
  if (pipe(vers) != 0 || pipe(depuis) != 0) { fprintf(stderr, "monde : impossible de relier « %s ».\n", p->nom); exit(1); }
  pid_t pid = fork();
  if (pid < 0) { fprintf(stderr, "monde : impossible de lancer « %s ».\n", p->nom); exit(1); }
  if (pid == 0) {
    dup2(vers[0], 0);
    dup2(depuis[1], 1);
    close(vers[0]); close(vers[1]); close(depuis[0]); close(depuis[1]);
    if (p->scenario) execl(p->chemin, p->chemin, "--monde", p->scenario, (char *)NULL);
    else execl(p->chemin, p->chemin, "--monde", (char *)NULL);
    fprintf(stderr, "monde : « %s » ne se lance pas (%s).\n", p->chemin, strerror(errno));
    _exit(127);
  }
  close(vers[0]);
  close(depuis[1]);
  p->pid = pid;
  p->vers = fdopen(vers[1], "w");
  p->depuis = fdopen(depuis[0], "r");
  snprintf(p->etat, sizeof p->etat, "normal");
}

/** Lit ce que le programme rend jusqu'à la fin de son pas (« F ») ; ses publications vont aux autres programmes. */
static void hm_lire_pas(HMProgramme *p) {
  static char *ligne = NULL;
  static size_t place = 0;
  if (p->fini) return;
  for (;;) {
    ssize_t n = getline(&ligne, &place, p->depuis);
    if (n < 0) {
      int etat = 0;
      waitpid(p->pid, &etat, 0);
      p->fini = true;
      p->code = WIFEXITED(etat) ? WEXITSTATUS(etat) : 128 + (WIFSIGNALED(etat) ? WTERMSIG(etat) : 0);
      char texte[160];
      snprintf(texte, sizeof texte, "le programme s'est arrêté (code %d) ; ses moteurs n'ont plus de commande", p->code);
      hm_journal(p->nom, texte);
      p->nombre_broches = 0;
      return;
    }
    while (n > 0 && (ligne[n - 1] == '\n' || ligne[n - 1] == '\r')) ligne[--n] = 0;
    if (ligne[0] == 'F' && ligne[1] == 0) return;
    if (n < 2 || ligne[1] != ' ') continue;
    const char *reste = ligne + 2;
    switch (ligne[0]) {
      case 'J': {
        char *fin;
        long long quand = strtoll(reste, &fin, 10);
        int64_t avant = hm_maintenant;
        hm_maintenant = quand;
        hm_journal(p->nom, *fin == ' ' ? fin + 1 : fin);
        hm_maintenant = avant;
        break;
      }
      case 'B': {
        const char *espace = strchr(reste, ' ');
        if (!espace) break;
        char nom[64];
        snprintf(nom, sizeof nom, "%.*s", (int)(espace - reste), reste);
        hm_regler_broche(p, nom, strtod(espace + 1, NULL));
        break;
      }
      case 'P': {
        const char *espace = strchr(reste, ' ');
        size_t ns = espace ? (size_t)(espace - reste) : strlen(reste);
        for (int q = 0; q < hm_nombre_programmes; q++) {
          HMProgramme *autre = &hm_programmes[q];
          if (autre == p || autre->fini || !hm_recoit(autre, reste, ns)) continue;
          hm_ajouter(&autre->prochain, "E ", 2);
          hm_ajouter(&autre->prochain, reste, strlen(reste));
          hm_ajouter(&autre->prochain, "\n", 1);
        }
        break;
      }
      case 'X': snprintf(p->etat, sizeof p->etat, "%s", reste); break;
      case 'N': if (p->nombre_noeuds < 16) p->noeuds[p->nombre_noeuds++] = strdup(reste); break;
      case 'R': if (p->nombre_recus < 64) p->recus[p->nombre_recus++] = strdup(reste); break;
      default: break;
    }
  }
}

/** Donne ses entrées au programme et le fait tourner jusqu'au temps « cible ». */
static void hm_avancer(HMProgramme *p, int64_t cible) {
  if (p->fini) return;
  if (p->courant.n) fwrite(p->courant.octets, 1, p->courant.n, p->vers);
  fprintf(p->vers, "T %lld\n", (long long)cible);
  fflush(p->vers);
  p->courant.n = 0;
  hm_lire_pas(p);
}

static void hm_entree(int programme, const char *texte) {
  if (programme < 0 || programme >= hm_nombre_programmes || hm_programmes[programme].fini) return;
  HMTampon *t = &hm_programmes[programme].courant;
  hm_ajouter(t, "E ", 2);
  hm_ajouter(t, texte, strlen(texte));
  hm_ajouter(t, "\n", 1);
}

/** Un message d'un capteur, vers chaque programme qui reçoit son sujet. */
static void hm_publier(const char *sujet, const char *champs) {
  for (int q = 0; q < hm_nombre_programmes; q++) {
    HMProgramme *p = &hm_programmes[q];
    if (p->fini || !hm_recoit(p, sujet, strlen(sujet))) continue;
    hm_ajouter(&p->courant, "E ", 2);
    hm_ajouter(&p->courant, sujet, strlen(sujet));
    hm_ajouter(&p->courant, " recoit ", 8);
    hm_ajouter(&p->courant, champs, strlen(champs));
    hm_ajouter(&p->courant, "\n", 1);
  }
}

/* ─── Le monde ────────────────────────────────────────────────────────── */

static mjModel *hm_m = NULL;
static mjData *hm_d = NULL;
static int hm_corps_robots[64];
static int64_t *hm_demi_fentes = NULL;
static bool *hm_contacts_actifs = NULL;

static int hm_id(int genre, const char *nom, const char *quoi) {
  int id = mj_name2id(hm_m, genre, nom);
  if (id < 0) { fprintf(stderr, "monde : %s « %s » manque dans le modèle (défaut de Humalis).\n", quoi, nom); exit(1); }
  return id;
}

/** Le robot (son numéro) qui porte cette géométrie, ou -1. */
static int hm_robot_du_geom(int g) {
  int racine = hm_m->body_rootid[hm_m->geom_bodyid[g]];
  for (int r = 0; r < HM_NOMBRE_ROBOTS; r++) if (hm_corps_robots[r] == racine) return r;
  return -1;
}

/** Ce qu'un robot touche : le nom d'une forme, d'un autre robot, ou NULL (le sol, une forme sans nom). */
static const char *hm_objet_du_geom(int g, int robot) {
  int r = hm_robot_du_geom(g);
  if (r >= 0) return r == robot ? NULL : hm_robots[r].nom;
  const char *nom = mj_id2name(hm_m, mjOBJ_GEOM, g);
  if (!nom) return "?";
  if (strcmp(nom, HM_SOL) == 0) return NULL;
  for (int f = 0; f < HM_NOMBRE_FORMES; f++) if (strcmp(hm_formes[f].geom, nom) == 0) return hm_formes[f].nom;
  return "?";
}

/* Les contacts des robots avec les formes nommées et les autres robots : actifs maintenant, vus depuis le début. */
#define HM_TOUCHES 256
typedef struct { int robot; const char *objet; int64_t premier; bool actif, vu; } HMTouche;
static HMTouche hm_touches[HM_TOUCHES];
static int hm_nombre_touches = 0;

static HMTouche *hm_touche(int robot, const char *objet) {
  for (int i = 0; i < hm_nombre_touches; i++) if (hm_touches[i].robot == robot && strcmp(hm_touches[i].objet, objet) == 0) return &hm_touches[i];
  if (hm_nombre_touches == HM_TOUCHES) return NULL;
  HMTouche *t = &hm_touches[hm_nombre_touches++];
  t->robot = robot; t->objet = objet; t->premier = hm_maintenant; t->actif = false; t->vu = false;
  return t;
}

static void hm_suivre_contacts(void) {
  for (int i = 0; i < hm_nombre_touches; i++) hm_touches[i].vu = false;
  for (int c = 0; c < hm_d->ncon; c++) {
    const mjContact *x = &hm_d->contact[c];
    for (int cote = 0; cote < 2; cote++) {
      int r = hm_robot_du_geom(x->geom[cote]);
      if (r < 0) continue;
      const char *objet = hm_objet_du_geom(x->geom[1 - cote], r);
      if (!objet || strcmp(objet, "?") == 0) continue;
      HMTouche *t = hm_touche(r, objet);
      if (t) t->vu = true;
    }
  }
  for (int i = 0; i < hm_nombre_touches; i++) {
    HMTouche *t = &hm_touches[i];
    if (t->vu == t->actif) continue;
    t->actif = t->vu;
    char texte[256];
    snprintf(texte, sizeof texte, t->actif ? "%s touche « %s »" : "%s ne touche plus « %s »", hm_robots[t->robot].nom, t->objet);
    hm_journal(NULL, texte);
  }
}

static double hm_cap(int corps) {
  const mjtNum *q = hm_d->xquat + 4 * corps;
  return atan2(2 * (q[0] * q[3] + q[1] * q[2]), 1 - 2 * (q[2] * q[2] + q[3] * q[3]));
}

static void hm_ecrire_pose(int r) {
  int b = hm_corps_robots[r];
  char x[32], y[32], cap[32], texte[200];
  hm_nombre(x, sizeof x, hm_d->xpos[3 * b], 3);
  hm_nombre(y, sizeof y, hm_d->xpos[3 * b + 1], 3);
  hm_nombre(cap, sizeof cap, hm_cap(b) * 180 / M_PI, 1);
  snprintf(texte, sizeof texte, "%s : x %s m, y %s m, cap %s°", hm_robots[r].nom, x, y, cap);
  hm_journal(NULL, texte);
}

/** Un rayon depuis le point p dans la direction v (unitaire) : la distance du premier obstacle qui n'est pas le
 * robot lui-même, ou -1. */
static double hm_rayon(const mjtNum p[3], const mjtNum v[3], int robot, double maximum) {
  mjtNum depart[3] = { p[0], p[1], p[2] };
  double parcouru = 0;
  for (int essai = 0; essai < 8; essai++) {
    int geom = -1;
    mjtNum d = mj_ray(hm_m, hm_d, depart, v, NULL, 1, -1, &geom, NULL);
    if (d < 0 || geom < 0) return -1;
    if (hm_robot_du_geom(geom) != robot) return parcouru + d;
    /* Le robot lui-même : repartir juste après. */
    parcouru += d + 1e-4;
    if (parcouru > maximum) return -1;
    for (int k = 0; k < 3; k++) depart[k] = p[k] + v[k] * parcouru;
  }
  return -1;
}

static HMTampon hm_message;

static void hm_champ(const char *nom, double x) {
  char t[64];
  if (hm_message.n) hm_ajouter(&hm_message, ", ", 2);
  hm_ajouter(&hm_message, nom, strlen(nom));
  hm_ajouter(&hm_message, " ", 1);
  hm_ajouter(&hm_message, t, hm_nombre(t, sizeof t, x, 6));
}

static void hm_capteurs(int64_t t) {
  for (int i = 0; i < HM_NOMBRE_CAPTEURS; i++) {
    const HMCapteur *c = &hm_capteurs_plan[i];
    if (c->periode <= 0 || t % c->periode != 0 || t == 0) continue;
    int corps = hm_corps_robots[c->robot];
    const mjtNum *R = hm_d->xmat + 9 * corps;
    hm_message.n = 0;
    if (c->genre == 0 || c->genre == 2) {
      int site = hm_id(mjOBJ_SITE, c->site, "le capteur");
      const mjtNum *p = hm_d->site_xpos + 3 * site;
      int n = c->genre == 0 ? c->rayons : 1;
      double debut = c->genre == 0 ? -M_PI : 0, pas = c->genre == 0 ? 2 * M_PI / n : 0;
      if (c->genre == 0) { hm_champ("angle_min", debut); hm_champ("angle_max", debut + pas * (n - 1)); hm_champ("pas", pas); }
      else { hm_champ("rayonnement", 1); hm_champ("champ_de_vue", 0.05); hm_champ("minimum", c->minimum); hm_champ("maximum", c->maximum); }
      if (c->genre == 0) hm_ajouter(&hm_message, ", distances [", 13);
      double devant = -1;
      for (int k = 0; k < n; k++) {
        double a = debut + pas * k;
        /* Dans le plan du robot : x devant, y à gauche. */
        mjtNum local[3] = { cos(a), sin(a), 0 }, v[3];
        for (int r = 0; r < 3; r++) v[r] = R[3 * r] * local[0] + R[3 * r + 1] * local[1] + R[3 * r + 2] * local[2];
        double d = hm_rayon(p, v, c->robot, c->maximum);
        /* Hors de portée, ou sans écho : 0, une mesure manquée. */
        if (d < c->minimum || d > c->maximum) d = 0;
        if (c->genre == 2) { hm_champ("distance", d); devant = d; break; }
        if (k == n / 2) devant = d;
        char nombre[32];
        if (k) hm_ajouter(&hm_message, "; ", 2);
        hm_ajouter(&hm_message, nombre, hm_nombre(nombre, sizeof nombre, d, 4));
      }
      if (c->genre == 0) hm_ajouter(&hm_message, "]", 1);
      hm_publier(c->sujet, hm_message.octets);
      char texte[200], d[32];
      if (devant > 0) { hm_nombre(d, sizeof d, devant, 2); snprintf(texte, sizeof texte, "%s : distance devant %s m", c->sujet, d); }
      else snprintf(texte, sizeof texte, "%s : rien devant", c->sujet);
      hm_journal(NULL, texte);
    } else if (c->genre == 1) {
      char nom[200];
      snprintf(nom, sizeof nom, "%s/accelerometre", c->site);
      int acc = hm_id(mjOBJ_SENSOR, nom, "le capteur");
      snprintf(nom, sizeof nom, "%s/gyroscope", c->site);
      int gyr = hm_id(mjOBJ_SENSOR, nom, "le capteur");
      const mjtNum *a = hm_d->sensordata + hm_m->sensor_adr[acc], *w = hm_d->sensordata + hm_m->sensor_adr[gyr];
      const mjtNum *q = hm_d->xquat + 4 * corps;
      double roulis = atan2(2 * (q[0] * q[1] + q[2] * q[3]), 1 - 2 * (q[1] * q[1] + q[2] * q[2]));
      double s = 2 * (q[0] * q[2] - q[3] * q[1]);
      double tangage = fabs(s) >= 1 ? copysign(M_PI / 2, s) : asin(s);
      hm_champ("acceleration.x", a[0]); hm_champ("acceleration.y", a[1]); hm_champ("acceleration.z", a[2]);
      hm_champ("rotation.x", w[0]); hm_champ("rotation.y", w[1]); hm_champ("rotation.z", w[2]);
      hm_champ("roulis", roulis); hm_champ("tangage", tangage); hm_champ("cap", hm_cap(corps));
      hm_publier(c->sujet, hm_message.octets);
    } else if (c->genre == 3) {
      HMTampon *m = &hm_message;
      hm_ajouter(m, "noms [", 6);
      int premier = 1;
      for (int j = 0; j < HM_NOMBRE_ARTICULATIONS; j++) {
        if (hm_articulations[j].robot != c->robot) continue;
        if (!premier) hm_ajouter(m, "; ", 2);
        const char *nom = strchr(hm_articulations[j].nom, '/');
        hm_ajouter(m, "\"", 1);
        hm_ajouter(m, nom ? nom + 1 : hm_articulations[j].nom, strlen(nom ? nom + 1 : hm_articulations[j].nom));
        hm_ajouter(m, "\"", 1);
        premier = 0;
      }
      for (int champ = 0; champ < 2; champ++) {
        hm_ajouter(m, champ ? "], vitesses [" : "], positions [", champ ? 13 : 14);
        premier = 1;
        for (int j = 0; j < HM_NOMBRE_ARTICULATIONS; j++) {
          if (hm_articulations[j].robot != c->robot) continue;
          int id = hm_id(mjOBJ_JOINT, hm_articulations[j].nom, "l'articulation");
          double x = champ ? hm_d->qvel[hm_m->jnt_dofadr[id]] : hm_d->qpos[hm_m->jnt_qposadr[id]];
          char t[32];
          if (!premier) hm_ajouter(m, "; ", 2);
          hm_ajouter(m, t, hm_nombre(t, sizeof t, x, 6));
          premier = 0;
        }
      }
      hm_ajouter(m, "]", 1);
      hm_publier(c->sujet, m->octets);
    }
  }
}

/** Les codeurs (une impulsion par fente : deux fronts) et les contacts, vers les entrées des programmes. */
static void hm_entrees(bool premier) {
  for (int i = 0; i < HM_NOMBRE_CODEURS; i++) {
    const HMCodeur *c = &hm_codeurs[i];
    int j = hm_id(mjOBJ_JOINT, c->articulation, "l'articulation");
    double angle = hm_d->qpos[hm_m->jnt_qposadr[j]];
    /* Les fronts tombent entre deux positions de repos (+ 0,5) : une roue qui tremble à l'arrêt ne compte rien. */
    int64_t demi = (int64_t)floor(angle * c->fentes / M_PI + 0.5);
    if (premier) { hm_demi_fentes[i] = demi; continue; }
    /* Un codeur à un canal : chaque demi-fente franchie change le niveau, dans un sens comme dans l'autre. */
    int64_t ecart = demi - hm_demi_fentes[i];
    int64_t pas = ecart > 0 ? 1 : -1;
    for (int64_t k = 0; k != ecart; k += pas) {
      int64_t h = hm_demi_fentes[i] + k + pas;
      char texte[96];
      snprintf(texte, sizeof texte, "%s %s", c->entree, ((h % 2) + 2) % 2 == 0 ? "monte" : "descend");
      hm_entree(c->programme, texte);
    }
    hm_demi_fentes[i] = demi;
  }
  for (int i = 0; i < HM_NOMBRE_CONTACTS; i++) {
    const HMContact *c = &hm_contacts[i];
    int g = hm_id(mjOBJ_GEOM, c->geom, "le contact");
    bool touche = false;
    for (int k = 0; k < hm_d->ncon && !touche; k++) {
      const mjContact *x = &hm_d->contact[k];
      if (x->geom[0] != g && x->geom[1] != g) continue;
      int autre = x->geom[0] == g ? x->geom[1] : x->geom[0];
      if (hm_robot_du_geom(autre) != c->robot) touche = true;
    }
    if (premier) { hm_contacts_actifs[i] = touche; continue; }
    if (touche == hm_contacts_actifs[i]) continue;
    hm_contacts_actifs[i] = touche;
    /* Une entrée tirée vers le haut : le contact la met à bas. */
    char texte[96];
    snprintf(texte, sizeof texte, "%s %s", c->entree, touche ? "descend" : "monte");
    hm_entree(c->programme, texte);
  }
}

/** Les modulations (signées par le sens : haut, la marche arrière) deviennent les commandes des moteurs. */
static void hm_commandes(void) {
  for (int i = 0; i < HM_NOMBRE_MOTEURS; i++) {
    const HMMoteur *x = &hm_moteurs[i];
    int a = hm_id(mjOBJ_ACTUATOR, x->actionneur, "le moteur");
    double u = 0;
    if (x->programme >= 0 && x->modulation) {
      const HMProgramme *p = &hm_programmes[x->programme];
      u = hm_broche(p, x->modulation);
      if (x->sens && hm_broche(p, x->sens) > 0.5) u = -u;
    }
    hm_d->ctrl[a] = !isfinite(u) ? 0.0 : u < -1 ? -1 : u > 1 ? 1 : u;
  }
}

static void hm_echapper_json(FILE *f, const char *t) {
  fputc('"', f);
  for (; *t; t++) {
    if (*t == '"' || *t == '\\') fputc('\\', f);
    if ((unsigned char)*t >= 32) fputc(*t, f);
  }
  fputc('"', f);
}

/** Une ligne du rapport, pour les essais : la pose et la vitesse de chaque robot et des formes qui bougent, les
 * contacts vus depuis le début, l'état de chaque nœud. */
static void hm_rapport(FILE *f) {
  fprintf(f, "{\"temps\":%.6f,\"robots\":{", (double)hm_maintenant / 1e6);
  for (int r = 0; r < HM_NOMBRE_ROBOTS; r++) {
    int b = hm_corps_robots[r];
    const mjtNum *v = hm_d->cvel + 6 * b;
    (void)v;
    int libre = hm_m->body_jntadr[b];
    const mjtNum *qv = hm_d->qvel + hm_m->jnt_dofadr[libre];
    if (r) fputc(',', f);
    hm_echapper_json(f, hm_robots[r].nom);
    fprintf(f, ":{\"x\":%.9f,\"y\":%.9f,\"z\":%.9f,\"vx\":%.9f,\"vy\":%.9f,\"vz\":%.9f,\"cap\":%.9f}", hm_d->xpos[3 * b], hm_d->xpos[3 * b + 1], hm_d->xpos[3 * b + 2], qv[0], qv[1], qv[2], hm_cap(b));
  }
  fprintf(f, "},\"formes\":{");
  int premiere = 1;
  for (int i = 0; i < HM_NOMBRE_FORMES; i++) {
    if (!hm_formes[i].corps) continue;
    int b = hm_id(mjOBJ_BODY, hm_formes[i].corps, "la forme");
    int libre = hm_m->body_jntadr[b];
    const mjtNum *qv = hm_d->qvel + hm_m->jnt_dofadr[libre];
    if (!premiere) fputc(',', f);
    premiere = 0;
    hm_echapper_json(f, hm_formes[i].nom);
    fprintf(f, ":{\"x\":%.9f,\"y\":%.9f,\"z\":%.9f,\"vx\":%.9f,\"vy\":%.9f,\"vz\":%.9f,\"cap\":%.9f}", hm_d->xpos[3 * b], hm_d->xpos[3 * b + 1], hm_d->xpos[3 * b + 2], qv[0], qv[1], qv[2], hm_cap(b));
  }
  fprintf(f, "},\"contacts\":[");
  for (int i = 0; i < hm_nombre_touches; i++) {
    if (i) fputc(',', f);
    fputc('[', f);
    hm_echapper_json(f, hm_robots[hm_touches[i].robot].nom);
    fputc(',', f);
    hm_echapper_json(f, hm_touches[i].objet);
    fprintf(f, ",%lld]", (long long)hm_touches[i].premier);
  }
  fprintf(f, "],\"etats\":{");
  premiere = 1;
  for (int p = 0; p < hm_nombre_programmes; p++) {
    for (int k = 0; k < hm_programmes[p].nombre_noeuds; k++) {
      if (!premiere) fputc(',', f);
      premiere = 0;
      hm_echapper_json(f, hm_programmes[p].noeuds[k]);
      fputc(':', f);
      hm_echapper_json(f, hm_programmes[p].etat);
    }
  }
  fprintf(f, "},\"programmes\":{");
  for (int p = 0; p < hm_nombre_programmes; p++) {
    if (p) fputc(',', f);
    hm_echapper_json(f, hm_programmes[p].nom);
    if (hm_programmes[p].fini) fprintf(f, ":{\"arrete\":%d}", hm_programmes[p].code);
    else fprintf(f, ":{}");
  }
  fprintf(f, "}}\n");
  fflush(f);
}

#ifdef HM_AVEC_FENETRE
int hm_fenetre_ouvrir(const mjModel *m, const char *titre);
int hm_fenetre_dessiner(const mjModel *m, mjData *d, int corps);
void hm_fenetre_fermer(void);
#endif

static double hm_horloge(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return (double)t.tv_sec + t.tv_nsec / 1e9;
}

int main(int argc, char **argv) {
  if (argc < 2) { fprintf(stderr, "monde : il manque le modèle.\n"); return 2; }
  const char *modele = argv[1], *rapport = NULL;
  int64_t points[64];
  int nombre_points = 0, prochain_point = 0;
  int64_t pendant = 10000000;
  double vitesse = 1;
  bool voir = false;
  for (int i = 2; i < argc; i++) {
    if (strcmp(argv[i], "--pendant") == 0 && i + 1 < argc) pendant = strtoll(argv[++i], NULL, 10);
    else if (strcmp(argv[i], "--vitesse") == 0 && i + 1 < argc) { i++; vitesse = strcmp(argv[i], "max") == 0 ? 0 : strtod(argv[i], NULL); }
    else if (strcmp(argv[i], "--rapport") == 0 && i + 1 < argc) rapport = argv[++i];
    else if (strcmp(argv[i], "--points") == 0 && i + 1 < argc) {
      /* Les temps (en microsecondes, croissants) où le rapport s'écrit : la fin de chaque « simuler pendant ». */
      char *p = argv[++i];
      while (*p && nombre_points < 64) {
        points[nombre_points++] = strtoll(p, &p, 10);
        if (*p == ',') p++;
      }
    }
    else if (strcmp(argv[i], "--voir") == 0) voir = true;
    else if (strcmp(argv[i], "--programme") == 0 && i + 2 < argc && hm_nombre_programmes < HM_PROGRAMMES) {
      HMProgramme *p = &hm_programmes[hm_nombre_programmes++];
      memset(p, 0, sizeof *p);
      p->nom = argv[++i];
      p->chemin = argv[++i];
      if (i + 2 < argc && strcmp(argv[i + 1], "--scenario") == 0) { p->scenario = argv[i + 2]; i += 2; }
    }
  }
  hm_plusieurs = hm_nombre_programmes > 1;
  FILE *fichier_rapport = NULL;
  if (rapport) {
    fichier_rapport = fopen(rapport, "w");
    if (!fichier_rapport) { fprintf(stderr, "monde : le rapport « %s » ne s'écrit pas.\n", rapport); return 1; }
  }
  signal(SIGPIPE, SIG_IGN);
  char erreur[1000] = "";
  hm_m = mj_loadXML(modele, NULL, erreur, sizeof erreur);
  if (!hm_m) { fprintf(stderr, "monde : MuJoCo refuse le modèle : %s\n", erreur); return 1; }
  hm_d = mj_makeData(hm_m);
  for (int r = 0; r < HM_NOMBRE_ROBOTS; r++) hm_corps_robots[r] = hm_id(mjOBJ_BODY, hm_robots[r].corps, "le robot");
  hm_demi_fentes = calloc(HM_NOMBRE_CODEURS + 1, sizeof *hm_demi_fentes);
  hm_contacts_actifs = calloc(HM_NOMBRE_CONTACTS + 1, sizeof *hm_contacts_actifs);
  mj_forward(hm_m, hm_d);
  hm_entrees(true);
#ifdef HM_AVEC_FENETRE
  if (voir && hm_fenetre_ouvrir(hm_m, "Humalis : le monde simulé") != 0) voir = false;
#else
  if (voir) fprintf(stderr, "monde : la fenêtre n'est pas compilée ici ; la simulation tourne sans elle.\n");
  voir = false;
#endif
  for (int i = 0; i < hm_nombre_programmes; i++) hm_lancer(&hm_programmes[i]);
  for (int i = 0; i < hm_nombre_programmes; i++) hm_lire_pas(&hm_programmes[i]);
  for (int i = 0; i < HM_NOMBRE_CAPTEURS; i++) {
    if (hm_capteurs_plan[i].genre == 4) {
      char texte[300];
      snprintf(texte, sizeof texte, "la caméra « %s » n'est rendue que dans le monde en WebAssembly (sans --voir) : rien n'est publié sur %s", hm_capteurs_plan[i].nom, hm_capteurs_plan[i].sujet);
      hm_journal(NULL, texte);
    }
  }
  const int64_t pas = (int64_t)llround(hm_m->opt.timestep * 1e6);
  const double debut = hm_horloge();
  for (int r = 0; r < HM_NOMBRE_ROBOTS; r++) hm_ecrire_pose(r);
  while (hm_maintenant < pendant) {
    hm_capteurs(hm_maintenant);
    for (int i = 0; i < hm_nombre_programmes; i++) hm_avancer(&hm_programmes[i], hm_maintenant + pas);
    for (int i = 0; i < hm_nombre_programmes; i++) {
      /* Les publications reçues pendant ce pas sont données au pas suivant. */
      HMTampon t = hm_programmes[i].courant;
      hm_programmes[i].courant = hm_programmes[i].prochain;
      hm_programmes[i].prochain = t;
      hm_programmes[i].prochain.n = 0;
    }
    hm_commandes();
    mj_step(hm_m, hm_d);
    hm_maintenant += pas;
    hm_suivre_contacts();
    hm_entrees(false);
    if (hm_maintenant % 1000000 == 0) for (int r = 0; r < HM_NOMBRE_ROBOTS; r++) hm_ecrire_pose(r);
    while (fichier_rapport && prochain_point < nombre_points && points[prochain_point] <= hm_maintenant) {
      hm_rapport(fichier_rapport);
      prochain_point++;
    }
#ifdef HM_AVEC_FENETRE
    if (voir && hm_maintenant % 16000 == 0 && hm_fenetre_dessiner(hm_m, hm_d, HM_NOMBRE_ROBOTS ? hm_corps_robots[0] : 0) != 0) {
      hm_journal(NULL, "la fenêtre est fermée");
      voir = false;
      break;
    }
#endif
    if (vitesse > 0 && hm_maintenant % 10000 == 0) {
      double avance = (double)hm_maintenant / 1e6 / vitesse - (hm_horloge() - debut);
      if (avance > 0) {
        struct timespec attente = { (time_t)avance, (long)((avance - floor(avance)) * 1e9) };
        nanosleep(&attente, NULL);
      }
    }
  }
  hm_journal(NULL, "fin de la simulation");
  fflush(stdout);
  if (fichier_rapport) {
    if (nombre_points == 0) hm_rapport(fichier_rapport);
    fclose(fichier_rapport);
  }
  for (int i = 0; i < hm_nombre_programmes; i++) {
    HMProgramme *p = &hm_programmes[i];
    if (p->fini) continue;
    fprintf(p->vers, "Q\n");
    fclose(p->vers);
    int etat;
    waitpid(p->pid, &etat, 0);
  }
#ifdef HM_AVEC_FENETRE
  if (voir) hm_fenetre_fermer();
#endif
  mj_deleteData(hm_d);
  mj_deleteModel(hm_m);
  return 0;
}
`;

const chaineC = (texte: string): string => JSON.stringify(texte);
const chaineOuNul = (texte: string | undefined): string => (texte === undefined ? 'NULL' : chaineC(texte));

/** Les programmes liés au monde : leur nom (pour le journal) et le fichier où chaque robot est décrit. */
export interface ProgrammeDuMonde {
  nom: string;
  /** Les robots que ce programme commande (ses broches, ses entrées). */
  robots: string[];
}

/** Le C du monde : le moteur générique et les tables du plan (les moteurs, codeurs, contacts et capteurs reliés). */
export function ecrireMondeC(plan: PlanDuModele, programmes: ProgrammeDuMonde[], sol: string): string {
  const programmeDe = (robot: string) => programmes.findIndex((p) => p.robots.includes(robot));
  const robots = plan.robots.map((r) => `  { ${chaineC(r.nom)}, ${chaineC(r.corps)} },`);
  const moteurs: string[] = [];
  const codeurs: string[] = [];
  const contacts: string[] = [];
  const capteurs: string[] = [];
  const articulations: string[] = [];
  plan.robots.forEach((r, i) => {
    const p = programmeDe(r.nom);
    for (const m of r.moteurs) moteurs.push(`  { ${i}, ${chaineC(m.actionneur)}, ${chaineC(m.articulation)}, ${p}, ${chaineOuNul(m.modulation)}, ${chaineOuNul(m.sens)} },`);
    for (const c of r.codeurs) codeurs.push(`  { ${i}, ${chaineC(c.articulation)}, ${p}, ${chaineC(c.entree)}, ${c.fentes} },`);
    for (const c of r.contacts) contacts.push(`  { ${i}, ${chaineC(c.geom)}, ${p}, ${chaineC(c.entree)} },`);
    for (const a of r.articulations) articulations.push(`  { ${i}, ${chaineC(a)} },`);
    for (const c of r.capteurs) {
      const genre = { laser: 0, centrale: 1, distance: 2, articulations: 3, camera: 4 }[c.genre];
      // Les périodes : le laser à 10 Hz, la centrale inertielle à 100 Hz, la distance à 20 Hz, les articulations à 50 Hz.
      const periode = { laser: 100000, centrale: 10000, distance: 50000, articulations: 20000, camera: 0 }[c.genre];
      const rayons = c.genre === 'laser' ? c.rayons : 1;
      const minimum = c.genre === 'laser' || c.genre === 'distance' ? c.minimum : 0;
      const maximum = c.genre === 'laser' || c.genre === 'distance' ? c.maximum : 0;
      capteurs.push(`  { ${i}, ${genre}, ${chaineC(c.nom)}, ${chaineOuNul(c.site)}, ${chaineC(c.sujet)}, ${rayons}, ${minimum}, ${maximum}, ${periode} },`);
    }
  });
  const table = (type: string, nom: string, lignes: string[], vide: string) => `static const ${type} ${nom}[] = {\n${lignes.length ? lignes.join('\n') : `  ${vide}`}\n};`;
  const tables = [
    `#define HM_SOL ${chaineC(sol)}`,
    `#define HM_NOMBRE_ROBOTS ${robots.length}`,
    `#define HM_NOMBRE_MOTEURS ${moteurs.length}`,
    `#define HM_NOMBRE_CODEURS ${codeurs.length}`,
    `#define HM_NOMBRE_CONTACTS ${contacts.length}`,
    `#define HM_NOMBRE_CAPTEURS ${capteurs.length}`,
    `#define HM_NOMBRE_ARTICULATIONS ${articulations.length}`,
    `#define HM_NOMBRE_FORMES ${plan.formes.length}`,
    table('HMRobot', 'hm_robots', robots, '{ NULL, NULL }'),
    table('HMMoteur', 'hm_moteurs', moteurs, '{ 0 }'),
    table('HMCodeur', 'hm_codeurs', codeurs, '{ 0 }'),
    table('HMContact', 'hm_contacts', contacts, '{ 0 }'),
    table('HMCapteur', 'hm_capteurs_plan', capteurs, '{ 0 }'),
    'typedef struct { int robot; const char *nom; } HMArticulation;',
    table('HMArticulation', 'hm_articulations', articulations, '{ 0, NULL }'),
    table('HMForme', 'hm_formes', plan.formes.map((f) => `  { ${chaineC(f.nom)}, ${chaineC(f.geom)}, ${chaineOuNul(f.corps)} },`), '{ NULL, NULL, NULL }'),
  ].join('\n');
  return MONDE_SIMULE_C.replace('/*__PLAN__*/', tables);
}
