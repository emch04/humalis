/**
 * La carte « ros2 » : un ordinateur sous Linux avec ROS 2 Jazzy (un Raspberry Pi, un PC). Les tâches sont des fils
 * POSIX, les minuteries des fils qui attendent leur heure, les nœuds des nœuds rclc. Écrit en carte-ros2.c, à côté du
 * programme produit, dans un paquet ROS 2 (colcon) et son Dockerfile.
 */

/** carte-ros2.c : la carte Linux d'un micrologiciel Humalis qui a des nœuds ROS 2. */
export const CARTE_ROS2_C = String.raw`/*
 * carte-ros2.c : la carte Linux (ROS 2 Jazzy, rclc) d'un programme Humalis à nœuds ROS 2 (produit par Humalis).
 *   colcon build, puis : ros2 run <paquet> <programme>
 */
#if !defined(_GNU_SOURCE)
#define _GNU_SOURCE
#endif
#include "humalis.h"

#include <errno.h>
#include <math.h>
#include <pthread.h>
#include <sched.h>
#include <signal.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

#include <rcl/rcl.h>
#include <rclc/rclc.h>
#include <rclc/executor.h>
#include <rclc_parameter/rclc_parameter.h>
#include <rosidl_runtime_c/string_functions.h>
#include <rosidl_runtime_c/primitives_sequence_functions.h>
#include <geometry_msgs/msg/twist.h>
#include <nav_msgs/msg/odometry.h>
#include <sensor_msgs/msg/imu.h>
#include <sensor_msgs/msg/battery_state.h>
#include <sensor_msgs/msg/laser_scan.h>
#include <std_srvs/srv/trigger.h>
#include <diagnostic_msgs/msg/diagnostic_array.h>
#include <diagnostic_msgs/msg/diagnostic_status.h>

static const HMicrologiciel *hr_m = NULL;
static int hr_argc = 0;
static char **hr_argv = NULL;

/* ─── Le temps ────────────────────────────────────────────────────────── */

static struct timespec hr_depart;

int64_t hcs_maintenant(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return (int64_t)(t.tv_sec - hr_depart.tv_sec) * 1000000 + (t.tv_nsec - hr_depart.tv_nsec) / 1000;
}

static void hr_jusqua(int64_t quand) {
  struct timespec t = hr_depart;
  int64_t ns = (int64_t)t.tv_nsec + (quand % 1000000) * 1000;
  t.tv_sec += (time_t)(quand / 1000000 + ns / 1000000000);
  t.tv_nsec = (long)(ns % 1000000000);
  while (clock_nanosleep(CLOCK_MONOTONIC, TIMER_ABSTIME, &t, NULL) == EINTR) {}
}

void hcs_dormir(int64_t microsecondes) { hr_jusqua(hcs_maintenant() + microsecondes); }

/* Le tour suivant d'une tâche périodique ; un tour en retard ne fait pas rattraper les tours manqués. */
void hcs_attendre_jusqua(int64_t *reveil, int64_t periode) {
  *reveil += periode;
  int64_t maintenant = hcs_maintenant();
  if (*reveil < maintenant) *reveil = maintenant;
  else hr_jusqua(*reveil);
}

/* ─── La section critique, les textes ─────────────────────────────────── */

static pthread_mutex_t hr_verrou;
void hcs_verrouiller(void) { pthread_mutex_lock(&hr_verrou); }
void hcs_deverrouiller(void) { pthread_mutex_unlock(&hr_verrou); }
void hcs_textes_prendre(void) {}
void hcs_textes_rendre(void) {}

H_SANS_RETOUR void hcs_arreter(const char *raison) {
  fprintf(stderr, "Arrêt : %s\n", raison);
  fflush(stderr);
  exit(1);
}

void hcs_ligne(const char *texte, size_t octets, bool erreur) {
  FILE *f = erreur ? stderr : stdout;
  fprintf(f, "%.*s\n", (int)octets, texte);
  fflush(f);
}

/* ─── Les files ───────────────────────────────────────────────────────── */

typedef struct {
  pthread_mutex_t verrou;
  pthread_cond_t remplie;
  unsigned char *valeurs;
  size_t places, taille, debut, nombre;
} HFile;

size_t hcs_place_file(size_t places, size_t taille) { return sizeof(HFile) + places * taille + 16; }

void *hcs_file(void *place, size_t places, size_t taille) {
  HFile *f = place;
  pthread_mutex_init(&f->verrou, NULL);
  pthread_cond_init(&f->remplie, NULL);
  f->valeurs = (unsigned char *)(f + 1);
  f->places = places;
  f->taille = taille;
  f->debut = 0;
  f->nombre = 0;
  return f;
}

bool hcs_deposer(void *file, const void *element) {
  HFile *f = file;
  pthread_mutex_lock(&f->verrou);
  bool place = f->nombre < f->places;
  if (place) {
    memcpy(f->valeurs + ((f->debut + f->nombre) % f->places) * f->taille, element, f->taille);
    f->nombre++;
    pthread_cond_signal(&f->remplie);
  }
  pthread_mutex_unlock(&f->verrou);
  return place;
}

void hcs_prendre(void *file, void *element) {
  HFile *f = file;
  pthread_mutex_lock(&f->verrou);
  while (f->nombre == 0) pthread_cond_wait(&f->remplie, &f->verrou);
  memcpy(element, f->valeurs + f->debut * f->taille, f->taille);
  f->debut = (f->debut + 1) % f->places;
  f->nombre--;
  pthread_mutex_unlock(&f->verrou);
}

size_t hcs_nombre(void *file) {
  HFile *f = file;
  pthread_mutex_lock(&f->verrou);
  size_t n = f->nombre;
  pthread_mutex_unlock(&f->verrou);
  return n;
}

/* ─── Les tâches ──────────────────────────────────────────────────────── */

typedef struct { void (*corps)(void *); void *argument; } HDepart;

static void *hr_depart_fil(void *p) {
  HDepart d = *(HDepart *)p;
  free(p);
  d.corps(d.argument);
  return NULL;
}

/* Une tâche : un fil POSIX (la pile de Linux, plus grande que celle d'une carte). Sa priorité passe en temps réel
 * (SCHED_FIFO) quand le système le permet (CAP_SYS_NICE, ou ulimit -r) ; sinon elle reste ordinaire. */
void hcs_creer_tache(const char *nom, void (*corps)(void *), void *argument, void *pile, size_t octets_pile, int priorite, int coeur) {
  (void)pile;
  (void)octets_pile;
  HDepart *d = malloc(sizeof *d);
  d->corps = corps;
  d->argument = argument;
  pthread_t fil;
  pthread_attr_t a;
  pthread_attr_init(&a);
  pthread_attr_setstacksize(&a, 1024 * 1024);
  if (pthread_create(&fil, &a, hr_depart_fil, d) != 0) hcs_arreter("la tâche ne démarre pas.");
  pthread_attr_destroy(&a);
  struct sched_param sp = { .sched_priority = 10 + priorite * 3 };
  if (sp.sched_priority > sched_get_priority_max(SCHED_FIFO)) sp.sched_priority = sched_get_priority_max(SCHED_FIFO);
  (void)pthread_setschedparam(fil, SCHED_FIFO, &sp);
  if (coeur >= 0) {
    cpu_set_t c;
    CPU_ZERO(&c);
    CPU_SET(coeur, &c);
    (void)pthread_setaffinity_np(fil, sizeof c, &c);
  }
  char court[16];
  snprintf(court, sizeof court, "%s", nom);
  pthread_setname_np(fil, court);
  pthread_detach(fil);
}

/* ─── Les minuteries ──────────────────────────────────────────────────── */

static void *hr_file_evenements = NULL;

static void *hr_minuterie(void *p) {
  int i = (int)(intptr_t)p;
  int64_t periode = hr_m->evenements[i].periode, reveil = hcs_maintenant();
  for (;;) {
    reveil += periode;
    hr_jusqua(reveil);
    if (!hcs_deposer(hr_file_evenements, &i)) fprintf(stderr, "Minuterie : la file des événements est pleine, un tour est sauté.\n");
  }
  return NULL;
}

void hcs_activer_evenements(const HMicrologiciel *m, void *file) {
  hr_file_evenements = file;
  for (int i = 0; i < m->nombre_evenements; i++) {
    if (m->evenements[i].genre != 1) continue;
    pthread_t fil;
    pthread_create(&fil, NULL, hr_minuterie, (void *)(intptr_t)i);
    pthread_detach(fil);
  }
}

/* ─── Le chien de garde : un tour qui ne finit pas arrête le programme (le lanceur le relance) ── */

#define HR_SUIVIS 64
static int64_t hr_chien = 0;
static struct { pthread_t fil; const char *tache; int64_t depuis; bool actif; } hr_suivis[HR_SUIVIS];

static void *hr_chien_fil(void *p) {
  (void)p;
  for (;;) {
    hcs_dormir(hr_chien / 4 > 10000 ? hr_chien / 4 : 10000);
    int64_t maintenant = hcs_maintenant();
    hcs_verrouiller();
    for (int i = 0; i < HR_SUIVIS; i++) {
      if (hr_suivis[i].actif && maintenant - hr_suivis[i].depuis > hr_chien) {
        fprintf(stderr, "Chien de garde : la tâche « %s » n'a pas fini son tour à temps ; le programme s'arrête.\n", hr_suivis[i].tache);
        exit(3);
      }
    }
    hcs_deverrouiller();
  }
  return NULL;
}

void hcs_chien(int64_t microsecondes) {
  hr_chien = microsecondes;
  pthread_t fil;
  pthread_create(&fil, NULL, hr_chien_fil, NULL);
  pthread_detach(fil);
}

void hcs_chien_suivre(const char *tache) {
  hcs_verrouiller();
  for (int i = 0; i < HR_SUIVIS; i++) {
    if (!hr_suivis[i].actif) {
      hr_suivis[i].fil = pthread_self();
      hr_suivis[i].tache = tache;
      hr_suivis[i].depuis = hcs_maintenant();
      hr_suivis[i].actif = true;
      break;
    }
  }
  hcs_deverrouiller();
}

void hcs_chien_lacher(void) {
  hcs_verrouiller();
  for (int i = 0; i < HR_SUIVIS; i++) if (hr_suivis[i].actif && pthread_equal(hr_suivis[i].fil, pthread_self())) hr_suivis[i].actif = false;
  hcs_deverrouiller();
}

/* ─── Ce qu'un ordinateur n'a pas : broches, bus, radio d'une carte (l'analyse ne les laisse pas venir ici) ── */

void hcs_ecrire(const HBroche *b, int i, bool niveau) { (void)b; (void)i; (void)niveau; hcs_arreter("un ordinateur sous Linux n'a pas de broches : les moteurs sont des sujets ROS 2."); }
bool hcs_lire(const HBroche *b, int i) { (void)b; (void)i; hcs_arreter("un ordinateur sous Linux n'a pas de broches."); }
void hcs_regler(const HBroche *b, int i, double rapport) { (void)b; (void)i; (void)rapport; }
double hcs_tension(const HBroche *b, int i) { (void)b; (void)i; hcs_arreter("un ordinateur sous Linux n'a pas d'entrée analogique."); }
int hcs_i2c(HBus *b, int adresse, const uint8_t *ecrit, size_t n_ecrit, uint8_t *lu, size_t n_lu) { (void)b; (void)adresse; (void)ecrit; (void)n_ecrit; (void)lu; (void)n_lu; return 1; }
int hcs_spi(HBus *b, const uint8_t *envoye, uint8_t *recu, size_t n) { (void)b; (void)envoye; (void)recu; (void)n; return 1; }
int hcs_serie_ecrire(HBus *b, const uint8_t *octets, size_t n) { (void)b; (void)octets; (void)n; return 1; }
int hcs_serie_lire(HBus *b, uint8_t *octets, size_t n) { (void)b; (void)octets; (void)n; return 1; }
int hcs_serie_ligne(HBus *b, char *ligne, size_t place, size_t *n) { (void)b; (void)ligne; (void)place; (void)n; return 1; }
const char *hcs_erreur_bus(int code) { (void)code; return "un ordinateur sous Linux n'a pas de bus de carte"; }
int hcs_wifi(const char *reseau, const char *cle, void *file) { (void)reseau; (void)cle; (void)file; return 1; }
void hcs_messagerie(const HMicrologiciel *m, const char *adresse, void *file) { (void)m; (void)adresse; (void)file; }
int hcs_publier(const char *sujet, const char *texte, size_t n) { (void)sujet; (void)texte; (void)n; return 1; }
void hcs_bluetooth(const HMicrologiciel *m) { (void)m; }
void hcs_notifier(int c, const uint8_t *octets, size_t n) { (void)c; (void)octets; (void)n; }
int hcs_mettre_a_jour(const char *adresse, const char *cle, char *raison, size_t place) { (void)adresse; (void)cle; snprintf(raison, place, "un paquet ROS 2 se met à jour par son dépôt (apt, image Docker)."); return 1; }
void hcs_valider_mise_a_jour(void) {}
H_SANS_RETOUR void hcs_dormir_profond(int64_t us, int broche, int niveau) { (void)us; (void)broche; (void)niveau; hcs_arreter("un ordinateur sous Linux ne dort pas comme une carte."); }

/* ─── La mémoire « avec memorisee » : un fichier par clé, dans HUMALIS_MEMOIRE (par défaut ./memoire) ── */

static void hr_chemin(char *chemin, size_t place, const char *cle) {
  const char *dossier = getenv("HUMALIS_MEMOIRE");
  if (!dossier || !*dossier) dossier = "memoire";
  mkdir(dossier, 0700);
  snprintf(chemin, place, "%s/%s", dossier, cle);
}

bool hcs_relire(const char *cle, void *valeur, size_t *n) {
  char chemin[512];
  hr_chemin(chemin, sizeof chemin, cle);
  FILE *f = fopen(chemin, "rb");
  if (!f) return false;
  *n = fread(valeur, 1, *n, f);
  fclose(f);
  return true;
}

void hcs_garder(const char *cle, const void *valeur, size_t n, bool secret) {
  (void)secret;
  char chemin[512], provisoire[530];
  hr_chemin(chemin, sizeof chemin, cle);
  snprintf(provisoire, sizeof provisoire, "%s.nouveau", chemin);
  FILE *f = fopen(provisoire, "wb");
  if (!f) return;
  fwrite(valeur, 1, n, f);
  fclose(f);
  chmod(provisoire, 0600);
  rename(provisoire, chemin);
}

/* ─── Les nœuds ROS 2 (rclc) ──────────────────────────────────────────── */

#define HR_MAX 16
#define HR_LASER 2048

static rcl_allocator_t hr_allocateur;
static rclc_support_t hr_support;
static rcl_node_t hr_noeuds[HR_MAX];
static rclc_parameter_server_t hr_parametres[HR_MAX];
static bool hr_avec_parametres[HR_MAX];
static rclc_executor_t hr_executeur;
static rcl_subscription_t hr_abonnements[HR_MAX];
static rcl_publisher_t hr_editeurs[HR_MAX];
static rcl_service_t hr_services[HR_MAX];
static rcl_publisher_t hr_diagnostics;
static pthread_mutex_t hr_rcl;

/* Les messages reçus, et les requêtes et réponses des services. */
static union {
  geometry_msgs__msg__Twist twist;
  nav_msgs__msg__Odometry odometrie;
  sensor_msgs__msg__Imu imu;
  sensor_msgs__msg__BatteryState batterie;
  sensor_msgs__msg__LaserScan laser;
} hr_recus[HR_MAX];
static std_srvs__srv__Trigger_Request hr_requetes[HR_MAX];
static std_srvs__srv__Trigger_Response hr_reponses[HR_MAX];

/* Une réponse de service : le fil des événements la donne, le fil de l'exécuteur l'attend (5 secondes au plus). */
static pthread_mutex_t hr_attente_verrou = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t hr_attente = PTHREAD_COND_INITIALIZER;
static bool hr_repondu[HR_MAX];

static const rosidl_message_type_support_t *hr_type(const char *message) {
  if (strcmp(message, "Twist") == 0) return ROSIDL_GET_MSG_TYPE_SUPPORT(geometry_msgs, msg, Twist);
  if (strcmp(message, "Odometry") == 0) return ROSIDL_GET_MSG_TYPE_SUPPORT(nav_msgs, msg, Odometry);
  if (strcmp(message, "Imu") == 0) return ROSIDL_GET_MSG_TYPE_SUPPORT(sensor_msgs, msg, Imu);
  if (strcmp(message, "BatteryState") == 0) return ROSIDL_GET_MSG_TYPE_SUPPORT(sensor_msgs, msg, BatteryState);
  return ROSIDL_GET_MSG_TYPE_SUPPORT(sensor_msgs, msg, LaserScan);
}

static void hr_init_message(const char *message, void *m) {
  if (strcmp(message, "Twist") == 0) geometry_msgs__msg__Twist__init(m);
  else if (strcmp(message, "Odometry") == 0) nav_msgs__msg__Odometry__init(m);
  else if (strcmp(message, "Imu") == 0) sensor_msgs__msg__Imu__init(m);
  else if (strcmp(message, "BatteryState") == 0) sensor_msgs__msg__BatteryState__init(m);
  else {
    sensor_msgs__msg__LaserScan__init(m);
    rosidl_runtime_c__float__Sequence__init(&((sensor_msgs__msg__LaserScan *)m)->ranges, HR_LASER);
    ((sensor_msgs__msg__LaserScan *)m)->ranges.size = 0;
  }
}

static void hr_fini_message(const char *message, void *m) {
  if (strcmp(message, "Twist") == 0) geometry_msgs__msg__Twist__fini(m);
  else if (strcmp(message, "Odometry") == 0) nav_msgs__msg__Odometry__fini(m);
  else if (strcmp(message, "Imu") == 0) sensor_msgs__msg__Imu__fini(m);
  else if (strcmp(message, "BatteryState") == 0) sensor_msgs__msg__BatteryState__fini(m);
  else sensor_msgs__msg__LaserScan__fini(m);
}

/* Un cap (et un roulis, un tangage) en quaternion, et le retour. */
static void hr_quaternion(geometry_msgs__msg__Quaternion *q, double roulis, double tangage, double cap) {
  double cr = cos(roulis / 2), sr = sin(roulis / 2), ct = cos(tangage / 2), st = sin(tangage / 2), cc = cos(cap / 2), sc = sin(cap / 2);
  q->w = cr * ct * cc + sr * st * sc;
  q->x = sr * ct * cc - cr * st * sc;
  q->y = cr * st * cc + sr * ct * sc;
  q->z = cr * ct * sc - sr * st * cc;
}

static void hr_angles(const geometry_msgs__msg__Quaternion *q, double *roulis, double *tangage, double *cap) {
  *roulis = atan2(2 * (q->w * q->x + q->y * q->z), 1 - 2 * (q->x * q->x + q->y * q->y));
  double s = 2 * (q->w * q->y - q->z * q->x);
  *tangage = fabs(s) >= 1 ? copysign(M_PI / 2, s) : asin(s);
  *cap = atan2(2 * (q->w * q->z + q->x * q->y), 1 - 2 * (q->y * q->y + q->z * q->z));
}

static void hr_horodater(builtin_interfaces__msg__Time *t) {
  struct timespec r;
  clock_gettime(CLOCK_REALTIME, &r);
  t->sec = (int32_t)r.tv_sec;
  t->nanosec = (uint32_t)r.tv_nsec;
}

/* Les champs Humalis (dans l'ordre de leur type, unités de base) → le message ROS 2. */
static void hr_vers_ros(const char *message, const double *v, const double *liste, size_t n, void *m) {
  if (strcmp(message, "Twist") == 0) {
    geometry_msgs__msg__Twist *t = m;
    t->linear.x = v[0]; t->linear.y = v[1]; t->linear.z = v[2];
    t->angular.x = v[3]; t->angular.y = v[4]; t->angular.z = v[5];
  } else if (strcmp(message, "Odometry") == 0) {
    nav_msgs__msg__Odometry *o = m;
    hr_horodater(&o->header.stamp);
    rosidl_runtime_c__String__assign(&o->header.frame_id, "odom");
    rosidl_runtime_c__String__assign(&o->child_frame_id, "base_link");
    o->pose.pose.position.x = v[0]; o->pose.pose.position.y = v[1]; o->pose.pose.position.z = v[2];
    hr_quaternion(&o->pose.pose.orientation, 0, 0, v[3]);
    o->twist.twist.linear.x = v[4]; o->twist.twist.linear.y = v[5]; o->twist.twist.linear.z = v[6];
    o->twist.twist.angular.x = v[7]; o->twist.twist.angular.y = v[8]; o->twist.twist.angular.z = v[9];
  } else if (strcmp(message, "Imu") == 0) {
    sensor_msgs__msg__Imu *u = m;
    hr_horodater(&u->header.stamp);
    rosidl_runtime_c__String__assign(&u->header.frame_id, "imu");
    u->linear_acceleration.x = v[0]; u->linear_acceleration.y = v[1]; u->linear_acceleration.z = v[2];
    u->angular_velocity.x = v[3]; u->angular_velocity.y = v[4]; u->angular_velocity.z = v[5];
    hr_quaternion(&u->orientation, v[6], v[7], v[8]);
  } else if (strcmp(message, "BatteryState") == 0) {
    sensor_msgs__msg__BatteryState *b = m;
    hr_horodater(&b->header.stamp);
    b->voltage = (float)v[0];
    b->current = (float)v[1];
    b->percentage = (float)(v[2] / 100.0);
    b->present = true;
  } else {
    sensor_msgs__msg__LaserScan *l = m;
    hr_horodater(&l->header.stamp);
    rosidl_runtime_c__String__assign(&l->header.frame_id, "laser");
    l->angle_min = (float)v[0]; l->angle_max = (float)v[1]; l->angle_increment = (float)v[2];
    if (n > HR_LASER) n = HR_LASER;
    for (size_t k = 0; k < n; k++) l->ranges.data[k] = (float)liste[k];
    l->ranges.size = n;
  }
}

/* Le message ROS 2 → les champs Humalis ; rend le nombre de distances (LaserScan). */
static size_t hr_depuis_ros(const char *message, const void *m, double *v, double *liste) {
  if (strcmp(message, "Twist") == 0) {
    const geometry_msgs__msg__Twist *t = m;
    v[0] = t->linear.x; v[1] = t->linear.y; v[2] = t->linear.z;
    v[3] = t->angular.x; v[4] = t->angular.y; v[5] = t->angular.z;
  } else if (strcmp(message, "Odometry") == 0) {
    const nav_msgs__msg__Odometry *o = m;
    double r, t;
    v[0] = o->pose.pose.position.x; v[1] = o->pose.pose.position.y; v[2] = o->pose.pose.position.z;
    hr_angles(&o->pose.pose.orientation, &r, &t, &v[3]);
    v[4] = o->twist.twist.linear.x; v[5] = o->twist.twist.linear.y; v[6] = o->twist.twist.linear.z;
    v[7] = o->twist.twist.angular.x; v[8] = o->twist.twist.angular.y; v[9] = o->twist.twist.angular.z;
  } else if (strcmp(message, "Imu") == 0) {
    const sensor_msgs__msg__Imu *u = m;
    v[0] = u->linear_acceleration.x; v[1] = u->linear_acceleration.y; v[2] = u->linear_acceleration.z;
    v[3] = u->angular_velocity.x; v[4] = u->angular_velocity.y; v[5] = u->angular_velocity.z;
    hr_angles(&u->orientation, &v[6], &v[7], &v[8]);
  } else if (strcmp(message, "BatteryState") == 0) {
    const sensor_msgs__msg__BatteryState *b = m;
    v[0] = b->voltage; v[1] = b->current; v[2] = b->percentage * 100.0;
  } else {
    const sensor_msgs__msg__LaserScan *l = m;
    v[0] = l->angle_min; v[1] = l->angle_max; v[2] = l->angle_increment;
    size_t n = l->ranges.size < HR_LASER ? l->ranges.size : HR_LASER;
    for (size_t k = 0; k < n; k++) liste[k] = l->ranges.data[k];
    return n;
  }
  return 0;
}

static void hr_recu(const void *message, void *contexte) {
  int r = (int)(intptr_t)contexte;
  double v[16] = { 0 };
  static double liste[HR_LASER];
  size_t n = hr_depuis_ros(hr_m->ros->recevoirs[r].message, message, v, liste);
  hc_ros_recevoir(r, v, liste, n);
}

/* Un service appelé : son bloc tourne dans le fil des événements ; la réponse revient ici. */
static void hr_service(const void *requete, void *reponse, void *contexte) {
  (void)requete;
  (void)reponse;
  int s = (int)(intptr_t)contexte;
  pthread_mutex_lock(&hr_attente_verrou);
  hr_repondu[s] = false;
  pthread_mutex_unlock(&hr_attente_verrou);
  hc_ros_appeler(s);
  struct timespec limite;
  clock_gettime(CLOCK_REALTIME, &limite);
  limite.tv_sec += 5;
  pthread_mutex_lock(&hr_attente_verrou);
  while (!hr_repondu[s]) {
    if (pthread_cond_timedwait(&hr_attente, &hr_attente_verrou, &limite) == ETIMEDOUT) {
      hr_reponses[s].success = false;
      rosidl_runtime_c__String__assign(&hr_reponses[s].message, "le service n'a pas répondu en 5 secondes");
      break;
    }
  }
  pthread_mutex_unlock(&hr_attente_verrou);
}

void hcs_ros_repondre(int service, bool reussi, const char *texte, size_t octets) {
  char t[600];
  snprintf(t, sizeof t, "%.*s", (int)octets, texte);
  pthread_mutex_lock(&hr_attente_verrou);
  hr_reponses[service].success = reussi;
  rosidl_runtime_c__String__assign(&hr_reponses[service].message, t);
  hr_repondu[service] = true;
  pthread_cond_broadcast(&hr_attente);
  pthread_mutex_unlock(&hr_attente_verrou);
}

/* Un paramètre réglé de l'extérieur (ros2 param set) : la variable de la carte prend sa valeur. */
static bool hr_parametre(const Parameter *ancien, const Parameter *nouveau, void *contexte) {
  (void)ancien;
  int noeud = (int)(intptr_t)contexte;
  if (!nouveau) return false;
  for (int p = 0; p < hr_m->ros->nombre_parametres; p++) {
    const HParametreRos *q = &hr_m->ros->parametres[p];
    if (q->noeud != noeud || strcmp(q->nom, nouveau->name.data) != 0) continue;
    const ParameterValue *v = &nouveau->value;
    if (v->type == RCLC_PARAMETER_DOUBLE) hc_ros_regler_parametre(p, v->double_value);
    else if (v->type == RCLC_PARAMETER_INT) hc_ros_regler_parametre(p, (double)v->integer_value);
    else if (v->type == RCLC_PARAMETER_BOOL) hc_ros_regler_parametre(p, v->bool_value ? 1 : 0);
    else return false;
    char t[48];
    snprintf(t, sizeof t, "%.10g", v->type == RCLC_PARAMETER_DOUBLE ? v->double_value : v->type == RCLC_PARAMETER_INT ? (double)v->integer_value : (double)v->bool_value);
    char *virgule = strchr(t, '.');
    if (virgule) *virgule = ',';
    printf("paramètre %s : %s\n", q->nom, t);
    fflush(stdout);
    return true;
  }
  return false;
}

static void hr_verifier(rcl_ret_t r, const char *quoi) {
  if (r != RCL_RET_OK) {
    char t[1400];
    snprintf(t, sizeof t, "ROS 2 : %s (%s).", quoi, rcl_get_error_string().str);
    hcs_arreter(t);
  }
}

static volatile bool hr_tourne = true;

static void hr_publier_etat(int etat);

/* L'exécuteur : les messages reçus, les services, les paramètres ; et l'état sur /diagnostics chaque seconde. */
static void *hr_executeur_fil(void *p) {
  (void)p;
  int64_t prochain = 0;
  while (hr_tourne) {
    rclc_executor_spin_some(&hr_executeur, RCL_MS_TO_NS(10));
    if (hcs_maintenant() >= prochain) {
      hr_publier_etat(hc_ros_etat_numero());
      prochain = hcs_maintenant() + 1000000;
    }
  }
  return NULL;
}

void hcs_ros_lancer(const HMicrologiciel *m) {
  const HRos *ros = m->ros;
  pthread_mutexattr_t a;
  pthread_mutexattr_init(&a);
  pthread_mutexattr_settype(&a, PTHREAD_MUTEX_RECURSIVE);
  pthread_mutex_init(&hr_rcl, &a);
  hr_allocateur = rcl_get_default_allocator();
  hr_verifier(rclc_support_init(&hr_support, hr_argc, (const char *const *)hr_argv, &hr_allocateur), "le contexte ne démarre pas");
  if (ros->nombre_noeuds > HR_MAX || ros->nombre_recevoirs > HR_MAX || ros->nombre_publications > HR_MAX || ros->nombre_services > HR_MAX) hcs_arreter("trop de nœuds, de sujets ou de services (16 au plus de chaque).");
  size_t poignees = (size_t)(ros->nombre_recevoirs + ros->nombre_services);
  for (int i = 0; i < ros->nombre_noeuds; i++) {
    hr_verifier(rclc_node_init_default(&hr_noeuds[i], ros->noeuds[i], "", &hr_support), "un nœud ne démarre pas");
    for (int p = 0; p < ros->nombre_parametres; p++) {
      if (ros->parametres[p].noeud == i) hr_avec_parametres[i] = true;
    }
    if (hr_avec_parametres[i]) poignees += RCLC_EXECUTOR_PARAMETER_SERVER_HANDLES;
  }
  hr_verifier(rclc_executor_init(&hr_executeur, &hr_support.context, poignees ? poignees : 1, &hr_allocateur), "l'exécuteur ne démarre pas");
  for (int r = 0; r < ros->nombre_recevoirs; r++) {
    const HRecevoirRos *x = &ros->recevoirs[r];
    hr_init_message(x->message, &hr_recus[r]);
    hr_verifier(rclc_subscription_init_default(&hr_abonnements[r], &hr_noeuds[x->noeud], hr_type(x->message), x->sujet), "un abonnement ne démarre pas");
    hr_verifier(rclc_executor_add_subscription_with_context(&hr_executeur, &hr_abonnements[r], &hr_recus[r], hr_recu, (void *)(intptr_t)r, ON_NEW_DATA), "un abonnement ne s'ajoute pas");
  }
  for (int p = 0; p < ros->nombre_publications; p++) {
    const HPublicationRos *x = &ros->publications[p];
    hr_verifier(rclc_publisher_init_default(&hr_editeurs[p], &hr_noeuds[x->noeud], hr_type(x->message), x->sujet), "un éditeur ne démarre pas");
  }
  for (int s = 0; s < ros->nombre_services; s++) {
    std_srvs__srv__Trigger_Request__init(&hr_requetes[s]);
    std_srvs__srv__Trigger_Response__init(&hr_reponses[s]);
    hr_verifier(rclc_service_init_default(&hr_services[s], &hr_noeuds[ros->services[s].noeud], ROSIDL_GET_SRV_TYPE_SUPPORT(std_srvs, srv, Trigger), ros->services[s].nom), "un service ne démarre pas");
    hr_verifier(rclc_executor_add_service_with_context(&hr_executeur, &hr_services[s], &hr_requetes[s], &hr_reponses[s], hr_service, (void *)(intptr_t)s), "un service ne s'ajoute pas");
  }
  /* Les paramètres : déclarés avec la valeur de départ écrite dans le fichier. */
  for (int i = 0; i < ros->nombre_noeuds; i++) {
    if (!hr_avec_parametres[i]) continue;
    hr_verifier(rclc_parameter_server_init_default(&hr_parametres[i], &hr_noeuds[i]), "les paramètres ne démarrent pas");
    for (int p = 0; p < ros->nombre_parametres; p++) {
      const HParametreRos *q = &ros->parametres[p];
      if (q->noeud != i) continue;
      if (q->variable->genre == H_BOOLEEN) {
        hr_verifier(rclc_add_parameter(&hr_parametres[i], q->nom, RCLC_PARAMETER_BOOL), "un paramètre ne se déclare pas");
        rclc_parameter_set_bool(&hr_parametres[i], q->nom, q->variable->v.b);
      } else {
        hr_verifier(rclc_add_parameter(&hr_parametres[i], q->nom, RCLC_PARAMETER_DOUBLE), "un paramètre ne se déclare pas");
        rclc_parameter_set_double(&hr_parametres[i], q->nom, q->variable->genre == H_ENTIER ? (double)q->variable->v.e : q->variable->v.n);
      }
    }
    hr_verifier(rclc_executor_add_parameter_server_with_context(&hr_executeur, &hr_parametres[i], hr_parametre, (void *)(intptr_t)i), "les paramètres ne s'ajoutent pas");
  }
  /* L'état du robot, publié sur /diagnostics à chaque changement (et au départ). */
  hr_verifier(rclc_publisher_init_default(&hr_diagnostics, &hr_noeuds[0], ROSIDL_GET_MSG_TYPE_SUPPORT(diagnostic_msgs, msg, DiagnosticArray), "/diagnostics"), "/diagnostics ne démarre pas");
  pthread_t fil;
  pthread_create(&fil, NULL, hr_executeur_fil, NULL);
  pthread_detach(fil);
  printf("Nœuds ROS 2 prêts :");
  for (int i = 0; i < ros->nombre_noeuds; i++) printf(" %s", ros->noeuds[i]);
  printf("\n");
  fflush(stdout);
}

void hcs_ros_publier(int publication, const double *valeurs, const double *liste, size_t nombre_liste) {
  const HPublicationRos *x = &hr_m->ros->publications[publication];
  union {
    geometry_msgs__msg__Twist twist;
    nav_msgs__msg__Odometry odometrie;
    sensor_msgs__msg__Imu imu;
    sensor_msgs__msg__BatteryState batterie;
    sensor_msgs__msg__LaserScan laser;
  } m;
  hr_init_message(x->message, &m);
  hr_vers_ros(x->message, valeurs, liste, nombre_liste, &m);
  pthread_mutex_lock(&hr_rcl);
  rcl_ret_t r = rcl_publish(&hr_editeurs[publication], &m, NULL);
  pthread_mutex_unlock(&hr_rcl);
  if (r != RCL_RET_OK) fprintf(stderr, "ROS 2 : « %s » n'est pas publié sur %s (%s).\n", x->variable, x->sujet, rcl_get_error_string().str);
  hr_fini_message(x->message, &m);
}

void hcs_ros_etat(int etat) {
  hr_publier_etat(etat);
  printf("état : %s\n", hr_m->ros->etats[etat]);
  fflush(stdout);
}

/* L'état du robot sur /diagnostics : « normal » OK, un état d'urgence ERROR, les autres WARN. */
static void hr_publier_etat(int etat) {
  const char *nom = hr_m->ros->etats[etat];
  diagnostic_msgs__msg__DiagnosticArray d;
  diagnostic_msgs__msg__DiagnosticArray__init(&d);
  hr_horodater(&d.header.stamp);
  diagnostic_msgs__msg__DiagnosticStatus__Sequence__init(&d.status, 1);
  diagnostic_msgs__msg__DiagnosticStatus *s = &d.status.data[0];
  s->level = etat == 0 ? diagnostic_msgs__msg__DiagnosticStatus__OK : strstr(nom, "urgence") ? diagnostic_msgs__msg__DiagnosticStatus__ERROR : diagnostic_msgs__msg__DiagnosticStatus__WARN;
  rosidl_runtime_c__String__assign(&s->name, hr_m->ros->noeuds[0]);
  rosidl_runtime_c__String__assign(&s->message, nom);
  rosidl_runtime_c__String__assign(&s->hardware_id, "humalis");
  pthread_mutex_lock(&hr_rcl);
  rcl_ret_t r = rcl_publish(&hr_diagnostics, &d, NULL);
  pthread_mutex_unlock(&hr_rcl);
  if (r != RCL_RET_OK) fprintf(stderr, "ROS 2 : l'état n'est pas publié sur /diagnostics (%s).\n", rcl_get_error_string().str);
  diagnostic_msgs__msg__DiagnosticArray__fini(&d);
}

/* « arreter les moteurs » sur un ordinateur : un Twist nul sur chaque sujet Twist que les nœuds publient. */
void hcs_ros_arreter(void) {
  static const double zero[6] = { 0 };
  for (int p = 0; p < hr_m->ros->nombre_publications; p++) {
    if (strcmp(hr_m->ros->publications[p].message, "Twist") == 0) hcs_ros_publier(p, zero, NULL, 0);
  }
}

/* ─── Le départ ───────────────────────────────────────────────────────── */

void hcs_preparer(const HMicrologiciel *m) {
  hr_m = m;
  pthread_mutexattr_t a;
  pthread_mutexattr_init(&a);
  pthread_mutexattr_settype(&a, PTHREAD_MUTEX_RECURSIVE);
  pthread_mutex_init(&hr_verrou, &a);
}

/* Le fil principal attend Ctrl+C (ou l'arrêt du lanceur), puis ferme les nœuds proprement. */
int hcs_tourner(const HMicrologiciel *m) {
  sigset_t s;
  sigemptyset(&s);
  sigaddset(&s, SIGINT);
  sigaddset(&s, SIGTERM);
  int recu = 0;
  sigwait(&s, &recu);
  hr_tourne = false;
  if (m->ros) {
    usleep(20000);
    rclc_executor_fini(&hr_executeur);
    rclc_support_fini(&hr_support);
  }
  printf("Arrêt demandé : les nœuds sont fermés.\n");
  fflush(stdout);
  return 0;
}

extern HMicrologiciel hc_micrologiciel;

int main(int argc, char **argv) {
  hr_argc = argc;
  hr_argv = argv;
  clock_gettime(CLOCK_MONOTONIC, &hr_depart);
  /* Ctrl+C va au fil principal (hcs_tourner) : les fils créés ensuite héritent de ce masque. */
  sigset_t s;
  sigemptyset(&s);
  sigaddset(&s, SIGINT);
  sigaddset(&s, SIGTERM);
  pthread_sigmask(SIG_BLOCK, &s, NULL);
  return hc_lancer(&hc_micrologiciel);
}
`;

/** Le nom d'un paquet ROS 2 : minuscules, chiffres, « _ ». */
export const nomPaquetRos = (nom: string) => nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^([^a-z])/, 'n$1') || 'robot';

/** Les fichiers du paquet ROS 2 (colcon), autour du programme produit. */
export function fichiersPaquetRos(nom: string, source: string): [string, string][] {
  const dependances = ['rcl', 'rclc', 'rclc_parameter', 'rosidl_runtime_c', 'geometry_msgs', 'nav_msgs', 'sensor_msgs', 'std_srvs', 'diagnostic_msgs'];
  const packageXml = [
    '<?xml version="1.0"?>',
    '<?xml-model href="http://download.ros.org/schema/package_format3.xsd" schematypens="http://www.w3.org/2001/XMLSchema"?>',
    '<package format="3">',
    `  <name>${nom}</name>`,
    '  <version>1.0.0</version>',
    `  <description>Produit par Humalis depuis ${source} : nœuds ROS 2 en C (rclc).</description>`,
    '  <maintainer email="robot@exemple.invalid">à préciser</maintainer>',
    '  <license>à préciser</license>',
    '  <buildtool_depend>ament_cmake</buildtool_depend>',
    ...dependances.map((d) => `  <depend>${d}</depend>`),
    '  <export>',
    '    <build_type>ament_cmake</build_type>',
    '  </export>',
    '</package>',
    '',
  ].join('\n');
  const cmake = [
    `# Produit par Humalis depuis ${source} : le paquet ROS 2 (colcon build).`,
    'cmake_minimum_required(VERSION 3.8)',
    `project(${nom} C)`,
    'set(CMAKE_C_STANDARD 11)',
    'set(CMAKE_C_EXTENSIONS ON)',
    'find_package(ament_cmake REQUIRED)',
    ...dependances.map((d) => `find_package(${d} REQUIRED)`),
    `add_executable(${nom} src/programme.c src/humalis.c src/carte-ros2.c)`,
    `target_compile_definitions(${nom} PRIVATE H_CARTE H_CARTE_ROS2)`,
    `target_compile_options(${nom} PRIVATE -Wall -Wextra -O2)`,
    `ament_target_dependencies(${nom} ${dependances.join(' ')})`,
    `target_link_libraries(${nom} m)`,
    `install(TARGETS ${nom} DESTINATION lib/\${PROJECT_NAME})`,
    'ament_package()',
    '',
  ].join('\n');
  const dockerfile = [
    `# Produit par Humalis depuis ${source} : le paquet construit et lancé dans ROS 2 Jazzy.`,
    '#   docker build -t ' + nom + ' .',
    '#   docker run --rm -it --network host ' + nom,
    'FROM ros:jazzy-ros-base',
    'RUN apt-get update && apt-get install -y --no-install-recommends ros-jazzy-rclc ros-jazzy-rclc-parameter && rm -rf /var/lib/apt/lists/*',
    'WORKDIR /ws',
    `COPY . src/${nom}`,
    `RUN . /opt/ros/jazzy/setup.sh && colcon build --packages-select ${nom} --event-handlers console_direct+`,
    `CMD ["bash", "-c", ". /ws/install/setup.sh && exec ros2 run ${nom} ${nom}"]`,
    '',
  ].join('\n');
  return [['package.xml', packageXml], ['CMakeLists.txt', cmake], ['Dockerfile', dockerfile], ['.dockerignore', 'build\ninstall\nlog\n']];
}
