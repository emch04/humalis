/**
 * La carte « ros2 » : un ordinateur sous Linux avec ROS 2 Jazzy (un Raspberry Pi, un PC). Les tâches sont des fils
 * POSIX, les minuteries des fils qui attendent leur heure, les nœuds des nœuds rclc. Écrit en carte-ros2.c, à côté du
 * programme produit, dans un paquet ROS 2 (colcon) et son Dockerfile.
 */

import { ADRESSE_SOURCES_OPENCV, EMPREINTE_SOURCES_OPENCV, VERSION_OPENCV } from '../commun/vision-natif.js';

/** Les nœuds ROS 2 en C sur rclc : communs à la carte Linux (ROS 2) et à l'ESP32 (micro-ROS). */
export const NOEUDS_RCLC_C = String.raw`/*
 * Les nœuds ROS 2 en C sur rclc, communs à la carte Linux (ROS 2) et à l'ESP32 (micro-ROS). La carte fournit avant
 * ce code : hr_relier (le contexte rclc), hr_agent_present (vrai sur Linux), et HR_MICRO_ROS sur une carte.
 */
#include <rcl/rcl.h>
#include <rcl/error_handling.h>
#include <rclc/rclc.h>
#include <rclc/executor.h>
#include <rclc_parameter/rclc_parameter.h>
#include <rosidl_runtime_c/string_functions.h>
#include <rosidl_runtime_c/primitives_sequence_functions.h>
#include <geometry_msgs/msg/twist.h>
/* En-têtes des messages déclarés */
#include <nav_msgs/msg/odometry.h>
#include <sensor_msgs/msg/imu.h>
#include <sensor_msgs/msg/battery_state.h>
#include <sensor_msgs/msg/laser_scan.h>
#include <std_srvs/srv/trigger.h>
#include <diagnostic_msgs/msg/diagnostic_array.h>
#include <diagnostic_msgs/msg/diagnostic_status.h>

/* Ce que chaque carte définit après ce code : le contexte rclc, et l'agent (micro-ROS) qui répond. */
static rcl_ret_t hr_relier(rclc_support_t *support, rcl_allocator_t *allocateur);
static bool hr_agent_present(void);

static const HMicrologiciel *hr_ros = NULL;
static volatile bool hr_pret = false;
static volatile bool hr_tourne = true;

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
typedef union {
  geometry_msgs__msg__Twist twist;
  nav_msgs__msg__Odometry odometrie;
  sensor_msgs__msg__Imu imu;
  sensor_msgs__msg__BatteryState batterie;
  sensor_msgs__msg__LaserScan laser;
/* Stockage des messages déclarés */
} HRMessage;
static HRMessage hr_recus[HR_MAX];
static std_srvs__srv__Trigger_Request hr_requetes[HR_MAX];
static std_srvs__srv__Trigger_Response hr_reponses[HR_MAX];

/* Une réponse de service : le fil des événements la donne, le fil de l'exécuteur l'attend (5 secondes au plus). */
static pthread_mutex_t hr_attente_verrou = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t hr_attente = PTHREAD_COND_INITIALIZER;
static bool hr_repondu[HR_MAX];

typedef struct {
  const rosidl_message_type_support_t *(*support)(void);
  bool (*initialiser)(void *);
  void (*terminer)(void *);
  void (*vers)(void *, const HChampRos *);
  void (*depuis)(const void *, const HChampRos *);
} HRAdaptateur;

static H_PEUT_SERVIR double hr_nombre(HValeur v) {
  return v.genre == H_ENTIER ? (double)v.v.e : v.genre == H_NOMBRE ? v.v.n : 0.0;
}

static void hr_quaternion(geometry_msgs__msg__Quaternion *q, double roulis, double tangage, double cap);
static void hr_angles(const geometry_msgs__msg__Quaternion *q, double *roulis, double *tangage, double *cap);

/* Adaptateurs des messages déclarés */

static const HRAdaptateur *hr_adaptateur(const char *nom) {
/* Recherche des adaptateurs */
  return NULL;
}

static const rosidl_message_type_support_t *hr_type(const char *message) {
  const HRAdaptateur *a = hr_adaptateur(message);
  if (a) return a->support();
  if (strcmp(message, "Twist") == 0) return ROSIDL_GET_MSG_TYPE_SUPPORT(geometry_msgs, msg, Twist);
  if (strcmp(message, "Odometry") == 0) return ROSIDL_GET_MSG_TYPE_SUPPORT(nav_msgs, msg, Odometry);
  if (strcmp(message, "Imu") == 0) return ROSIDL_GET_MSG_TYPE_SUPPORT(sensor_msgs, msg, Imu);
  if (strcmp(message, "BatteryState") == 0) return ROSIDL_GET_MSG_TYPE_SUPPORT(sensor_msgs, msg, BatteryState);
  return ROSIDL_GET_MSG_TYPE_SUPPORT(sensor_msgs, msg, LaserScan);
}

static bool hr_init_message(const char *message, void *m) {
  const HRAdaptateur *a = hr_adaptateur(message);
  if (a) return a->initialiser(m);
  if (strcmp(message, "Twist") == 0) return geometry_msgs__msg__Twist__init(m);
  if (strcmp(message, "Odometry") == 0) return nav_msgs__msg__Odometry__init(m);
  if (strcmp(message, "Imu") == 0) return sensor_msgs__msg__Imu__init(m);
  if (strcmp(message, "BatteryState") == 0) return sensor_msgs__msg__BatteryState__init(m);
  sensor_msgs__msg__LaserScan *laser = m;
  if (!sensor_msgs__msg__LaserScan__init(laser)) return false;
  if (!rosidl_runtime_c__float__Sequence__init(&laser->ranges, HR_LASER)) {
    sensor_msgs__msg__LaserScan__fini(laser);
    return false;
  }
  laser->ranges.size = 0;
  return true;
}

static void hr_fini_message(const char *message, void *m) {
  const HRAdaptateur *a = hr_adaptateur(message);
  if (a) a->terminer(m);
  else if (strcmp(message, "Twist") == 0) geometry_msgs__msg__Twist__fini(m);
  else if (strcmp(message, "Odometry") == 0) nav_msgs__msg__Odometry__fini(m);
  else if (strcmp(message, "Imu") == 0) sensor_msgs__msg__Imu__fini(m);
  else if (strcmp(message, "BatteryState") == 0) sensor_msgs__msg__BatteryState__fini(m);
  else sensor_msgs__msg__LaserScan__fini(m);
}

/* Un cap (et un roulis, un tangage) en quaternion, et le retour. */
static void hr_quaternion(geometry_msgs__msg__Quaternion *q, double roulis, double tangage, double cap) {
  double cr = h_cosinus_exact(roulis / 2), sr = h_sinus_exact(roulis / 2), ct = h_cosinus_exact(tangage / 2), st = h_sinus_exact(tangage / 2), cc = h_cosinus_exact(cap / 2), sc = h_sinus_exact(cap / 2);
  q->w = cr * ct * cc + sr * st * sc;
  q->x = sr * ct * cc - cr * st * sc;
  q->y = cr * st * cc + sr * ct * sc;
  q->z = cr * ct * sc - sr * st * cc;
}

static void hr_angles(const geometry_msgs__msg__Quaternion *q, double *roulis, double *tangage, double *cap) {
  *roulis = h_atan2_exact(2 * (q->w * q->x + q->y * q->z), 1 - 2 * (q->x * q->x + q->y * q->y));
  double s = 2 * (q->w * q->y - q->z * q->x);
  *tangage = fabs(s) >= 1 ? copysign(M_PI / 2, s) : h_asin_exact(s);
  *cap = h_atan2_exact(2 * (q->w * q->z + q->x * q->y), 1 - 2 * (q->y * q->y + q->z * q->z));
}

static void hr_horodater(builtin_interfaces__msg__Time *t) {
#ifdef HR_MICRO_ROS
  if (rmw_uros_epoch_synchronized()) {
    int64_t ns = rmw_uros_epoch_nanos();
    t->sec = (int32_t)(ns / 1000000000);
    t->nanosec = (uint32_t)(ns % 1000000000);
    return;
  }
#endif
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
    size_t n = l->ranges.data ? (l->ranges.size < HR_LASER ? l->ranges.size : HR_LASER) : 0;
    /* Un rayon sans écho (inf ou NaN, REP 117) : 0, une mesure manquée, comme dans le monde simulé. */
    for (size_t k = 0; k < n; k++) liste[k] = isfinite(l->ranges.data[k]) ? l->ranges.data[k] : 0;
    return n;
  }
  return 0;
}

static void hr_recu(const void *message, void *contexte) {
  int r = (int)(intptr_t)contexte;
  const HRecevoirRos *x = &hr_ros->ros->recevoirs[r];
  const HRAdaptateur *a = hr_adaptateur(x->message);
  if (a) {
    hcs_verrouiller();
    a->depuis(message, x->champs);
    hcs_deverrouiller();
    hc_ros_signaler_reception(r);
    return;
  }
  double v[16] = { 0 };
  static double liste[HR_LASER];
  size_t n = hr_depuis_ros(hr_ros->ros->recevoirs[r].message, message, v, liste);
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
  /* La file pleine : « échec » tout de suite, plutôt qu'au bout de 5 s. */
  if (!hc_ros_appeler(s)) {
    hr_reponses[s].success = false;
    rosidl_runtime_c__String__assign(&hr_reponses[s].message, "la file des événements est pleine : l'appel n'a pas été pris");
    return;
  }
  pthread_mutex_unlock(&hr_rcl);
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
  pthread_mutex_lock(&hr_rcl);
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
  for (int p = 0; p < hr_ros->ros->nombre_parametres; p++) {
    const HParametreRos *q = &hr_ros->ros->parametres[p];
    if (q->noeud != noeud || strcmp(q->nom, nouveau->name.data) != 0) continue;
    const ParameterValue *v = &nouveau->value;
    /* NaN ou infini : refusé (ros2 param set répond « Setting parameter failed ») ; il désarmerait toute borne. */
    bool pris;
    if (v->type == RCLC_PARAMETER_DOUBLE) pris = hc_ros_regler_parametre(p, v->double_value);
    else if (v->type == RCLC_PARAMETER_INT) pris = hc_ros_regler_parametre(p, (double)v->integer_value);
    else if (v->type == RCLC_PARAMETER_BOOL) pris = hc_ros_regler_parametre(p, v->bool_value ? 1 : 0);
    else return false;
    if (!pris) return false;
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

/* Un résultat qu'on ne regarde pas (ce qui est défait l'est au mieux). */
static void hr_ignorer(rcl_ret_t r) { (void)r; }

/* La raison d'un échec de création (le contexte, un nœud, un sujet…). */
static char hr_raison[1400];
static int hr_crees_noeuds, hr_crees_abonnements, hr_crees_editeurs, hr_crees_services, hr_messages_initialises;
static bool hr_crees_parametres[HR_MAX], hr_cree_executeur, hr_cree_support, hr_cree_diagnostics;

#define HR_ESSAYER(appel, quoi) do { if ((appel) != RCL_RET_OK) { snprintf(hr_raison, sizeof hr_raison, "ROS 2 : %s (%s).", quoi, rcl_get_error_string().str); rcl_reset_error(); return false; } } while (0)

/* Défait ce qui a été créé (après un échec, ou quand l'agent micro-ROS est perdu). */
static void hr_detruire(void) {
  for (int i = 0; i < hr_crees_abonnements; i++) hr_ignorer(rcl_subscription_fini(&hr_abonnements[i], &hr_noeuds[hr_ros->ros->recevoirs[i].noeud]));
  for (int i = 0; i < hr_crees_editeurs; i++) hr_ignorer(rcl_publisher_fini(&hr_editeurs[i], &hr_noeuds[hr_ros->ros->publications[i].noeud]));
  for (int i = 0; i < hr_crees_services; i++) hr_ignorer(rcl_service_fini(&hr_services[i], &hr_noeuds[hr_ros->ros->services[i].noeud]));
  for (int i = 0; i < HR_MAX; i++) if (hr_crees_parametres[i]) hr_ignorer(rclc_parameter_server_fini(&hr_parametres[i], &hr_noeuds[i]));
  if (hr_cree_diagnostics) hr_ignorer(rcl_publisher_fini(&hr_diagnostics, &hr_noeuds[0]));
  if (hr_cree_executeur) hr_ignorer(rclc_executor_fini(&hr_executeur));
  for (int i = 0; i < hr_messages_initialises; i++) hr_fini_message(hr_ros->ros->recevoirs[i].message, &hr_recus[i]);
  hr_messages_initialises = 0;
  for (int i = 0; i < hr_crees_noeuds; i++) hr_ignorer(rcl_node_fini(&hr_noeuds[i]));
  if (hr_cree_support) hr_ignorer(rclc_support_fini(&hr_support));
  hr_crees_noeuds = hr_crees_abonnements = hr_crees_editeurs = hr_crees_services = 0;
  for (int i = 0; i < HR_MAX; i++) hr_crees_parametres[i] = false;
  hr_cree_executeur = hr_cree_support = hr_cree_diagnostics = false;
  rcl_reset_error();
}

/* Crée le contexte, les nœuds, les abonnements, les éditeurs, les services, les paramètres et /diagnostics. */
static bool hr_creer(void) {
  const HRos *ros = hr_ros->ros;
  hr_allocateur = rcl_get_default_allocator();
  HR_ESSAYER(hr_relier(&hr_support, &hr_allocateur), "le contexte ne démarre pas");
  hr_cree_support = true;
  size_t poignees = (size_t)(ros->nombre_recevoirs + ros->nombre_services);
  for (int i = 0; i < ros->nombre_noeuds; i++) {
    HR_ESSAYER(rclc_node_init_default(&hr_noeuds[i], ros->noeuds[i], "", &hr_support), "un nœud ne démarre pas");
    hr_crees_noeuds = i + 1;
    hr_avec_parametres[i] = false;
    for (int p = 0; p < ros->nombre_parametres; p++) if (ros->parametres[p].noeud == i) hr_avec_parametres[i] = true;
    if (hr_avec_parametres[i]) poignees += RCLC_EXECUTOR_PARAMETER_SERVER_HANDLES;
  }
  HR_ESSAYER(rclc_executor_init(&hr_executeur, &hr_support.context, poignees ? poignees : 1, &hr_allocateur), "l'exécuteur ne démarre pas");
  hr_cree_executeur = true;
  for (int r = 0; r < ros->nombre_recevoirs; r++) {
    const HRecevoirRos *x = &ros->recevoirs[r];
    if (!hr_init_message(x->message, &hr_recus[r])) {
      snprintf(hr_raison, sizeof hr_raison, "ROS 2 : le message « %s » ne peut pas être réservé.", x->message);
      return false;
    }
    hr_messages_initialises = r + 1;
    HR_ESSAYER(rclc_subscription_init_default(&hr_abonnements[r], &hr_noeuds[x->noeud], hr_type(x->message), x->sujet), "un abonnement ne démarre pas");
    hr_crees_abonnements = r + 1;
    HR_ESSAYER(rclc_executor_add_subscription_with_context(&hr_executeur, &hr_abonnements[r], &hr_recus[r], hr_recu, (void *)(intptr_t)r, ON_NEW_DATA), "un abonnement ne s'ajoute pas");
  }
  for (int p = 0; p < ros->nombre_publications; p++) {
    const HPublicationRos *x = &ros->publications[p];
    HR_ESSAYER(rclc_publisher_init_default(&hr_editeurs[p], &hr_noeuds[x->noeud], hr_type(x->message), x->sujet), "un éditeur ne démarre pas");
    hr_crees_editeurs = p + 1;
  }
  for (int s = 0; s < ros->nombre_services; s++) {
    std_srvs__srv__Trigger_Request__init(&hr_requetes[s]);
    std_srvs__srv__Trigger_Response__init(&hr_reponses[s]);
    HR_ESSAYER(rclc_service_init_default(&hr_services[s], &hr_noeuds[ros->services[s].noeud], ROSIDL_GET_SRV_TYPE_SUPPORT(std_srvs, srv, Trigger), ros->services[s].nom), "un service ne démarre pas");
    hr_crees_services = s + 1;
    HR_ESSAYER(rclc_executor_add_service_with_context(&hr_executeur, &hr_services[s], &hr_requetes[s], &hr_reponses[s], hr_service, (void *)(intptr_t)s), "un service ne s'ajoute pas");
  }
  /* Les paramètres : déclarés avec la valeur que la variable de la carte a maintenant. */
  for (int i = 0; i < ros->nombre_noeuds; i++) {
    if (!hr_avec_parametres[i]) continue;
    HR_ESSAYER(rclc_parameter_server_init_default(&hr_parametres[i], &hr_noeuds[i]), "les paramètres ne démarrent pas");
    hr_crees_parametres[i] = true;
    for (int p = 0; p < ros->nombre_parametres; p++) {
      const HParametreRos *q = &ros->parametres[p];
      if (q->noeud != i) continue;
      if (q->variable->genre == H_BOOLEEN) {
        HR_ESSAYER(rclc_add_parameter(&hr_parametres[i], q->nom, RCLC_PARAMETER_BOOL), "un paramètre ne se déclare pas");
        hr_ignorer(rclc_parameter_set_bool(&hr_parametres[i], q->nom, q->variable->v.b));
      } else {
        HR_ESSAYER(rclc_add_parameter(&hr_parametres[i], q->nom, RCLC_PARAMETER_DOUBLE), "un paramètre ne se déclare pas");
        hr_ignorer(rclc_parameter_set_double(&hr_parametres[i], q->nom, q->variable->genre == H_ENTIER ? (double)q->variable->v.e : q->variable->v.n));
      }
    }
    HR_ESSAYER(rclc_executor_add_parameter_server_with_context(&hr_executeur, &hr_parametres[i], hr_parametre, (void *)(intptr_t)i), "les paramètres ne s'ajoutent pas");
  }
  /* L'état du robot, sur /diagnostics. */
  HR_ESSAYER(rclc_publisher_init_default(&hr_diagnostics, &hr_noeuds[0], ROSIDL_GET_MSG_TYPE_SUPPORT(diagnostic_msgs, msg, DiagnosticArray), "/diagnostics"), "/diagnostics ne démarre pas");
  hr_cree_diagnostics = true;
  return true;
}

static void hr_annoncer(void) {
  printf("Nœuds ROS 2 prêts :");
  for (int i = 0; i < hr_ros->ros->nombre_noeuds; i++) printf(" %s", hr_ros->ros->noeuds[i]);
  printf("\n");
  fflush(stdout);
}

static void hr_publier_etat(int etat);

/* L'exécuteur : les messages reçus, les services, les paramètres ; l'état sur /diagnostics chaque seconde. Sur une
 * carte, il attend l'agent micro-ROS, crée les nœuds, et les recrée si l'agent disparaît puis revient. Un seul fil à
 * la fois parle à rcl (micro-ROS n'est pas sûr entre plusieurs fils). */
static void *hr_executeur_fil(void *p) {
  (void)p;
  int64_t prochain = 0, verification = 0;
  while (hr_tourne) {
    if (!hr_pret) {
      if (!hr_agent_present()) {
        hcs_dormir(500000);
        continue;
      }
      pthread_mutex_lock(&hr_rcl);
      bool cree = hr_creer();
      if (!cree) hr_detruire();
      pthread_mutex_unlock(&hr_rcl);
      if (!cree) {
        fprintf(stderr, "%s Nouvel essai dans une seconde.\n", hr_raison);
        hcs_dormir(1000000);
        continue;
      }
      hr_pret = true;
      hr_annoncer();
    }
    pthread_mutex_lock(&hr_rcl);
    hr_ignorer(rclc_executor_spin_some(&hr_executeur, RCL_MS_TO_NS(10)));
    pthread_mutex_unlock(&hr_rcl);
    /* Rendre la main : sinon ce fil reprend le verrou aussitôt, et les publications (une autre tâche) ne l'ont presque
       jamais quand les messages reçus se suivent vite (une centrale à 100 Hz). */
    hcs_dormir(1000);
    int64_t maintenant = hcs_maintenant();
    if (maintenant >= prochain) {
      hr_publier_etat(hc_ros_etat_numero());
      prochain = maintenant + 1000000;
    }
#ifdef HR_MICRO_ROS
    /* L'agent répond-il encore ? Sinon, les nœuds sont défaits et recréés à son retour. */
    if (maintenant >= verification) {
      verification = maintenant + 1000000;
      pthread_mutex_lock(&hr_rcl);
      bool present = rmw_uros_ping_agent(100, 3) == RMW_RET_OK;
      if (!present) {
        hr_pret = false;
        rmw_context_t *contexte = rcl_context_get_rmw_context(&hr_support.context);
        hr_ignorer(rmw_uros_set_context_entity_destroy_session_timeout(contexte, 0));
        hr_detruire();
      }
      pthread_mutex_unlock(&hr_rcl);
      if (!present) fprintf(stderr, "ROS 2 : l'agent micro-ROS ne répond plus ; la carte attend son retour.\n");
    }
#else
    (void)verification;
#endif
  }
  return NULL;
}

void hcs_ros_lancer(const HMicrologiciel *m) {
  hr_ros = m;
  if (m->ros->nombre_noeuds > HR_MAX || m->ros->nombre_recevoirs > HR_MAX || m->ros->nombre_publications > HR_MAX || m->ros->nombre_services > HR_MAX) hcs_arreter("trop de nœuds, de sujets ou de services (16 au plus de chaque).");
  pthread_mutexattr_t a;
  pthread_mutexattr_init(&a);
  pthread_mutexattr_settype(&a, PTHREAD_MUTEX_RECURSIVE);
  pthread_mutex_init(&hr_rcl, &a);
#ifndef HR_MICRO_ROS
  /* Sur Linux, les nœuds sont prêts avant les tâches ; un échec arrête le programme (le lanceur le dit). */
  if (!hr_creer()) hcs_arreter(hr_raison);
  hr_pret = true;
  hr_annoncer();
#endif
  pthread_t fil;
  pthread_attr_t attributs;
  pthread_attr_init(&attributs);
  pthread_attr_setstacksize(&attributs, 16384);
  pthread_create(&fil, &attributs, hr_executeur_fil, NULL);
  pthread_attr_destroy(&attributs);
  pthread_detach(fil);
}

bool hcs_ros_publier_champs(int publication) {
  if (!hr_ros) return true;
  const HPublicationRos *x = &hr_ros->ros->publications[publication];
  const HRAdaptateur *a = hr_adaptateur(x->message);
  if (!a) return false;
  if (!hr_pret) return true;
  HRMessage message;
  if (!a->initialiser(&message)) {
    fprintf(stderr, "ROS 2 : le message « %s » ne peut pas être réservé.\n", x->message);
    return true;
  }
  hcs_verrouiller();
  a->vers(&message, x->champs);
  hcs_deverrouiller();
  pthread_mutex_lock(&hr_rcl);
  rcl_ret_t r = hr_pret ? rcl_publish(&hr_editeurs[publication], &message, NULL) : RCL_RET_OK;
  pthread_mutex_unlock(&hr_rcl);
  if (r != RCL_RET_OK) fprintf(stderr, "ROS 2 : « %s » n'est pas publié sur %s (%s).\n", x->variable, x->sujet, rcl_get_error_string().str);
  a->terminer(&message);
  return true;
}

void hcs_ros_publier(int publication, const double *valeurs, const double *liste, size_t nombre_liste) {
  if (!hr_pret) return;
  const HPublicationRos *x = &hr_ros->ros->publications[publication];
  HRMessage m;
  if (!hr_init_message(x->message, &m)) return;
  hr_vers_ros(x->message, valeurs, liste, nombre_liste, &m);
  pthread_mutex_lock(&hr_rcl);
  rcl_ret_t r = rcl_publish(&hr_editeurs[publication], &m, NULL);
  pthread_mutex_unlock(&hr_rcl);
  if (r != RCL_RET_OK) fprintf(stderr, "ROS 2 : « %s » n'est pas publié sur %s (%s).\n", x->variable, x->sujet, rcl_get_error_string().str);
  hr_fini_message(x->message, &m);
}

void hcs_ros_etat(int etat) {
  hr_publier_etat(etat);
  printf("état : %s\n", hr_ros->ros->etats[etat]);
  fflush(stdout);
}

/* L'état du robot sur /diagnostics : « normal » OK, un état d'urgence ERROR, les autres WARN. */
static void hr_publier_etat(int etat) {
  if (!hr_pret) return;
  const char *nom = hr_ros->ros->etats[etat];
  diagnostic_msgs__msg__DiagnosticArray d;
  diagnostic_msgs__msg__DiagnosticArray__init(&d);
  hr_horodater(&d.header.stamp);
  diagnostic_msgs__msg__DiagnosticStatus__Sequence__init(&d.status, 1);
  diagnostic_msgs__msg__DiagnosticStatus *s = &d.status.data[0];
  s->level = etat == 0 ? diagnostic_msgs__msg__DiagnosticStatus__OK : strstr(nom, "urgence") ? diagnostic_msgs__msg__DiagnosticStatus__ERROR : diagnostic_msgs__msg__DiagnosticStatus__WARN;
  rosidl_runtime_c__String__assign(&s->name, hr_ros->ros->noeuds[0]);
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
  for (int p = 0; p < hr_ros->ros->nombre_publications; p++) {
    if (strcmp(hr_ros->ros->publications[p].message, "Twist") == 0) hcs_ros_publier(p, zero, NULL, 0);
  }
}
`;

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

/* « journal … » : la sortie standard, ou la sortie d'erreur pour avertissement et erreur (lue par ros2 launch). */
void hcs_journal(int niveau, const char *texte, size_t octets) {
  FILE *f = niveau >= 2 ? stderr : stdout;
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
    /* Une minuterie dont le tour précédent attend encore n'en ajoute pas un second (hc_deposer_une_fois). */
    if (!hc_deposer_une_fois(i)) fprintf(stderr, "Minuterie : la file des événements est pleine, un tour est sauté.\n");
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

/* ─── Le contexte rclc : DDS directement, avec les arguments de la ligne de commande ── */

${NOEUDS_RCLC_C}

static rcl_ret_t hr_relier(rclc_support_t *support, rcl_allocator_t *allocateur) {
  return rclc_support_init(support, hr_argc, (const char *const *)hr_argv, allocateur);
}

static bool hr_agent_present(void) { return true; }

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
export function nomPaquetRos(titre: string, interfaces: string[] = []): string {
  let nom = titre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^([^a-z])/, 'n$1') || 'robot';
  while (interfaces.includes(nom)) nom += '_noeud';
  return nom;
}

/** Les fichiers du paquet ROS 2 (colcon), autour du programme produit. */
export function fichiersPaquetRos(nom: string, source: string, interfaces: string[] = [], externes: string[] = [], sourcesMaths: readonly string[] = [], avecVision = false): [string, string][] {
  const sourceLigne = source.replace(/[\r\n]+/g, ' ');
  const sourceXml = sourceLigne.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const dependances = [...new Set(['rcl', 'rclc', 'rclc_parameter', 'rosidl_runtime_c', 'geometry_msgs', 'nav_msgs', 'sensor_msgs', 'std_srvs', 'diagnostic_msgs', ...interfaces, ...externes])];
  const packageXml = [
    '<?xml version="1.0"?>',
    '<?xml-model href="http://download.ros.org/schema/package_format3.xsd" schematypens="http://www.w3.org/2001/XMLSchema"?>',
    '<package format="3">',
    `  <name>${nom}</name>`,
    '  <version>1.0.0</version>',
    `  <description>Produit par Humalis depuis ${sourceXml} : nœuds ROS 2 en C (rclc).</description>`,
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
  const sourcesVision = avecVision ? ' src/humalis-vision.cpp src/humalis-vision-c.c' : '';
  const cmake = [
    `# Produit par Humalis depuis ${sourceLigne} : le paquet ROS 2 (colcon build).`,
    'cmake_minimum_required(VERSION 3.8)',
    `project(${nom} ${avecVision ? 'C CXX' : 'C'})`,
    'set(CMAKE_C_STANDARD 11)',
    'set(CMAKE_C_EXTENSIONS ON)',
    ...(avecVision ? ['set(CMAKE_CXX_STANDARD 17)', 'set(CMAKE_CXX_STANDARD_REQUIRED ON)'] : []),
    'find_package(ament_cmake REQUIRED)',
    ...dependances.map((d) => `find_package(${d} REQUIRED)`),
    ...(avecVision ? [`find_package(OpenCV ${VERSION_OPENCV} REQUIRED COMPONENTS core imgproc objdetect imgcodecs calib video dnn)`] : []),
    `add_executable(${nom} src/programme.c src/humalis.c src/carte-ros2.c${sourcesMaths.map((f) => ` src/${f}`).join('')}${sourcesVision})`,
    `target_compile_definitions(${nom} PRIVATE H_CARTE H_CARTE_ROS2)`,
    ...(avecVision
      ? [`target_include_directories(${nom} PRIVATE \${OpenCV_INCLUDE_DIRS})`, `target_compile_options(${nom} PRIVATE $<$<COMPILE_LANGUAGE:C>:-Wall -Wextra -O2 -ffp-contract=off> $<$<COMPILE_LANGUAGE:CXX>:-O2>)`]
      : [`target_compile_options(${nom} PRIVATE -Wall -Wextra -O2 -ffp-contract=off)`]),
    `ament_target_dependencies(${nom} ${dependances.join(' ')})`,
    `target_link_libraries(${nom} ${avecVision ? '${OpenCV_LIBS} ' : ''}m)`,
    `install(TARGETS ${nom} DESTINATION lib/\${PROJECT_NAME})`,
    'ament_package()',
    '',
  ].join('\n');
  const etapeOpenCv = avecVision ? [
    `# Étape de construction d'OpenCV ${VERSION_OPENCV} réduit (core, imgproc, objdetect, imgcodecs, calib, video, dnn), empreinte SHA-256 vérifiée.`,
    'FROM ros:jazzy-ros-base AS opencv',
    'RUN apt-get update && apt-get install -y --no-install-recommends build-essential cmake curl ca-certificates && rm -rf /var/lib/apt/lists/*',
    'WORKDIR /tmp/opencv',
    `RUN curl -sSfL -o opencv.tar.gz ${ADRESSE_SOURCES_OPENCV} && \\`,
    `    echo "${EMPREINTE_SOURCES_OPENCV}  opencv.tar.gz" | sha256sum -c - && \\`,
    '    tar -xzf opencv.tar.gz && \\',
    `    cmake -S opencv-${VERSION_OPENCV} -B build -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX=/usr/local \\`,
    '      -DBUILD_SHARED_LIBS=ON -DBUILD_LIST=core,imgproc,objdetect,imgcodecs,calib,video,dnn \\',
    '      -DWITH_PROTOBUF=ON -DBUILD_PROTOBUF=ON -DUPDATE_PROTO_FILES=OFF -DWITH_ONNXRUNTIME=OFF \\',
    '      -DBUILD_TESTS=OFF -DBUILD_PERF_TESTS=OFF -DBUILD_EXAMPLES=OFF -DBUILD_DOCS=OFF \\',
    '      -DBUILD_opencv_apps=OFF -DBUILD_opencv_java=OFF -DBUILD_opencv_python2=OFF -DBUILD_opencv_python3=OFF \\',
    '      -DBUILD_ZLIB=ON -DBUILD_PNG=ON -DBUILD_JPEG=ON -DBUILD_WEBP=ON \\',
    '      -DWITH_PNG=ON -DWITH_JPEG=ON -DWITH_WEBP=ON -DWITH_QUIRC=ON \\',
    '      -DWITH_TIFF=OFF -DWITH_OPENEXR=OFF -DWITH_FFMPEG=OFF -DWITH_GSTREAMER=OFF -DWITH_GTK=OFF -DWITH_QT=OFF -DWITH_VTK=OFF && \\',
    '    cmake --build build --target install -j"$(nproc)" && \\',
    '    rm -rf /tmp/opencv',
    '',
  ] : [];
  const dockerfile = [
    `# Produit par Humalis depuis ${sourceLigne} : le paquet construit et lancé dans ROS 2 Jazzy.`,
    '#   docker build -t ' + nom + ' .',
    '#   docker run --rm -it --network host ' + nom,
    ...etapeOpenCv,
    'FROM ros:jazzy-ros-base',
    ...(avecVision ? ['COPY --from=opencv /usr/local /usr/local', 'RUN ldconfig'] : []),
    'RUN apt-get update && apt-get install -y --no-install-recommends ros-jazzy-rclc ros-jazzy-rclc-parameter && rm -rf /var/lib/apt/lists/*',
    'WORKDIR /ws',
    ...(interfaces.length
      ? [`COPY package.xml CMakeLists.txt src/${nom}/`, `COPY src/ src/${nom}/src/`, 'COPY interfaces/ src/']
      : [`COPY . src/${nom}`]),
    `RUN . /opt/ros/jazzy/setup.sh && colcon build --packages-up-to ${nom} --event-handlers console_direct+`,
    `CMD ["bash", "-c", ". /ws/install/setup.sh && exec ros2 run ${nom} ${nom}"]`,
    '',
  ].join('\n');
  return [['package.xml', packageXml], ['CMakeLists.txt', cmake], ['Dockerfile', dockerfile], ['.dockerignore', 'build\ninstall\nlog\n']];
}
