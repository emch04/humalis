/**
 * Essais d'attaque de la zone « robotique, ROS 2 et Gazebo » (revue 4.1.0).
 * Chaque bloc prouve un défaut avant correction, puis la fermeture de la classe de défauts et les cas sains voisins.
 */
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { compilerProjet } from '../../src/fichiers.js';
import { compiler } from '../../src/compilateur.js';
import { genererMicrologiciel, verifierPourCarte } from '../../src/cibles/carte/projet.js';
import { construireProgrammeWasm } from '../../src/robotique/lanceur.js';
import { avecReperes, appliquerLignesHumalis } from '../../src/cibles/lignes-humalis.js';
import { composeYaml, genererGazebo, pontEnYaml } from '../../src/robotique/gazebo.js';
import { importerMjcfMonde, importerMjcfRobot, importerSdf, importerUrdf } from '../../src/robotique/import.js';
import { ecrireMjcf } from '../../src/robotique/mjcf.js';
import { MONDE_JS } from '../../src/robotique/monde-js.js';
import { MONDE_SIMULE_C } from '../../src/robotique/monde-simule.js';
import { fichiersPaquetRos } from '../../src/cibles/carte/ros2.js';
import type { Robot } from '../../src/parser/ast-robots.js';

function dansDossierTemporaire(fn: (racine: string) => void): void {
  const racine = mkdtempSync(join(tmpdir(), 'humalis-revue-robot-'));
  try {
    fn(racine);
  } finally {
    rmSync(racine, { recursive: true, force: true });
  }
}

async function dansDossierTemporaireAsync(fn: (racine: string) => Promise<void>): Promise<void> {
  const racine = mkdtempSync(join(tmpdir(), 'humalis-revue-robot-'));
  try {
    await fn(racine);
  } finally {
    rmSync(racine, { recursive: true, force: true });
  }
}

function preparerFauxEnTetesRos(inc: string): void {
  for (const sub of ['rcl', 'rclc', 'rclc_parameter', 'rosidl_runtime_c', 'geometry_msgs/msg', 'nav_msgs/msg', 'sensor_msgs/msg', 'std_srvs/srv', 'diagnostic_msgs/msg', 'paquet_humalis/msg']) {
    mkdirSync(join(inc, sub), { recursive: true });
  }
  writeFileSync(join(inc, 'faux_sys.h'), `
#ifndef FAUX_SYS_H
#define FAUX_SYS_H
#include <pthread.h>
#include <string.h>
#include <time.h>
#ifdef __APPLE__
typedef int cpu_set_t;
#define CPU_ZERO(p) (*(p) = 0)
#define CPU_SET(c, p) ((void)(c), *(p) = 1)
#endif
static inline int humalis_setaffinity_np(pthread_t t, size_t s, const cpu_set_t *c) { (void)t; (void)s; (void)c; return 0; }
static inline int humalis_setname_np(pthread_t t, const char *n) { (void)t; (void)n; return 0; }
#define pthread_setaffinity_np humalis_setaffinity_np
#ifdef __APPLE__
#define pthread_setname_np humalis_setname_np
#ifndef TIMER_ABSTIME
#define TIMER_ABSTIME 1
static inline int clock_nanosleep(clockid_t id, int fl, const struct timespec *req, struct timespec *rem) { (void)id; (void)fl; (void)req; (void)rem; return 0; }
#endif
#endif
#endif
`);
  writeFileSync(join(inc, 'rcl/rcl.h'), `
#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
typedef int rcl_ret_t;
#define RCL_RET_OK 0
typedef struct { int dummy; } rcl_allocator_t;
typedef struct { int dummy; } rcl_node_t;
typedef struct { int dummy; } rcl_subscription_t;
typedef struct { int dummy; } rcl_publisher_t;
typedef struct { int dummy; } rcl_service_t;
typedef struct { int dummy; } rcl_node_options_t;
typedef struct { int dummy; } rcl_subscription_options_t;
typedef struct { int dummy; } rcl_publisher_options_t;
typedef struct { int dummy; } rcl_service_options_t;
typedef struct { int dummy; } rosidl_message_type_support_t;
typedef struct { int dummy; } rosidl_service_type_support_t;
typedef struct { int dummy; } rmw_qos_profile_t;
static const rmw_qos_profile_t rmw_qos_profile_default = {0};
static const rmw_qos_profile_t rmw_qos_profile_sensor_data = {0};
static inline rcl_allocator_t rcl_get_default_allocator(void) { return (rcl_allocator_t){0}; }
static inline rcl_node_t rcl_get_zero_initialized_node(void) { return (rcl_node_t){0}; }
static inline rcl_node_options_t rcl_node_get_default_options(void) { return (rcl_node_options_t){0}; }
static inline rcl_ret_t rcl_node_fini(rcl_node_t *n) { (void)n; return 0; }
static inline rcl_ret_t rcl_subscription_fini(rcl_subscription_t *s, rcl_node_t *n) { (void)s; (void)n; return 0; }
static inline rcl_ret_t rcl_publisher_fini(rcl_publisher_t *p, rcl_node_t *n) { (void)p; (void)n; return 0; }
static inline rcl_ret_t rcl_service_fini(rcl_service_t *s, rcl_node_t *n) { (void)s; (void)n; return 0; }
`);
  writeFileSync(join(inc, 'rcl/error_handling.h'), `
#pragma once
typedef struct { const char *str; } rcutils_error_string_t;
static inline rcutils_error_string_t rcl_get_error_string(void) { return (rcutils_error_string_t){"ok"}; }
static inline void rcl_reset_error(void) {}
`);
  writeFileSync(join(inc, 'rclc/rclc.h'), `
#pragma once
#include <rcl/rcl.h>
typedef struct { int context; } rclc_support_t;
static inline rcl_ret_t rclc_support_init(rclc_support_t *s, int argc, const char *const *argv, rcl_allocator_t *a) { (void)s; (void)argc; (void)argv; (void)a; return 0; }
static inline rcl_ret_t rclc_support_fini(rclc_support_t *s) { (void)s; return 0; }
static inline rcl_ret_t rclc_node_init_default(rcl_node_t *n, const char *name, const char *ns, rclc_support_t *s) { (void)n; (void)name; (void)ns; (void)s; return 0; }
static inline rcl_ret_t rclc_subscription_init(rcl_subscription_t *sub, rcl_node_t *n, const rosidl_message_type_support_t *ts, const char *topic, const rmw_qos_profile_t *qos) { (void)sub; (void)n; (void)ts; (void)topic; (void)qos; return 0; }
static inline rcl_ret_t rclc_subscription_init_default(rcl_subscription_t *sub, rcl_node_t *n, const rosidl_message_type_support_t *ts, const char *topic) { (void)sub; (void)n; (void)ts; (void)topic; return 0; }
static inline rcl_ret_t rclc_publisher_init_default(rcl_publisher_t *pub, rcl_node_t *n, const rosidl_message_type_support_t *ts, const char *topic) { (void)pub; (void)n; (void)ts; (void)topic; return 0; }
static inline rcl_ret_t rclc_service_init_default(rcl_service_t *srv, rcl_node_t *n, const rosidl_service_type_support_t *ts, const char *name) { (void)srv; (void)n; (void)ts; (void)name; return 0; }
#define ROSIDL_GET_MSG_TYPE_SUPPORT(p, m, n) ((const rosidl_message_type_support_t *)0)
#define ROSIDL_GET_SRV_TYPE_SUPPORT(p, s, n) ((const rosidl_service_type_support_t *)0)
rcl_ret_t rcl_publish(const rcl_publisher_t *p, const void *msg, void *alloc);
`);
  writeFileSync(join(inc, 'rclc/executor.h'), `
#pragma once
#include <rcl/rcl.h>
typedef struct { int dummy; } rclc_executor_t;
#define RCL_MS_TO_NS(ms) ((ms) * 1000000ULL)
#define ON_NEW_DATA 0
static inline rclc_executor_t rclc_executor_get_zero_initialized_executor(void) { return (rclc_executor_t){0}; }
static inline rcl_ret_t rclc_executor_init(rclc_executor_t *e, void *c, size_t n, rcl_allocator_t *a) { (void)e; (void)c; (void)n; (void)a; return 0; }
static inline rcl_ret_t rclc_executor_fini(rclc_executor_t *e) { (void)e; return 0; }
static inline rcl_ret_t rclc_executor_spin_some(rclc_executor_t *e, uint64_t t) { (void)e; (void)t; return 0; }
static inline rcl_ret_t rclc_executor_add_subscription_with_context(rclc_executor_t *e, rcl_subscription_t *s, void *m, void (*cb)(const void *, void *), void *ctx, int o) { (void)e; (void)s; (void)m; (void)cb; (void)ctx; (void)o; return 0; }
static inline rcl_ret_t rclc_executor_add_service_with_context(rclc_executor_t *e, rcl_service_t *s, void *rq, void *rp, void (*cb)(const void *, void *, void *), void *ctx) { (void)e; (void)s; (void)rq; (void)rp; (void)cb; (void)ctx; return 0; }
`);
  writeFileSync(join(inc, 'rclc_parameter/rclc_parameter.h'), `
#pragma once
#include <rclc/executor.h>
typedef struct { int dummy; } rclc_parameter_server_t;
typedef struct { int type; bool bool_value; int64_t integer_value; double double_value; } ParameterValue;
typedef struct { struct { char *data; } name; ParameterValue value; } Parameter;
#define RCLC_PARAMETER_MAX_STRING_LENGTH 64
#define RCLC_PARAMETER_EXECUTOR_HANDLES_NUMBER 0
#define RCLC_EXECUTOR_PARAMETER_SERVER_HANDLES 0
enum { RCLC_PARAMETER_BOOL = 1, RCLC_PARAMETER_INT = 2, RCLC_PARAMETER_DOUBLE = 3 };
typedef bool (*rclc_parameter_callback_t)(const Parameter *, const Parameter *, void *);
static inline rcl_ret_t rclc_parameter_server_init_default(rclc_parameter_server_t *s, rcl_node_t *n) { (void)s; (void)n; return 0; }
static inline rcl_ret_t rclc_parameter_server_fini(rclc_parameter_server_t *s, rcl_node_t *n) { (void)s; (void)n; return 0; }
static inline rcl_ret_t rclc_executor_add_parameter_server(rclc_executor_t *e, rclc_parameter_server_t *s, rclc_parameter_callback_t cb) { (void)e; (void)s; (void)cb; return 0; }
static inline rcl_ret_t rclc_executor_add_parameter_server_with_context(rclc_executor_t *e, rclc_parameter_server_t *s, rclc_parameter_callback_t cb, void *ctx) { (void)e; (void)s; (void)cb; (void)ctx; return 0; }
static inline rcl_ret_t rclc_add_parameter(rclc_parameter_server_t *s, const char *n, int t) { (void)s; (void)n; (void)t; return 0; }
static inline rcl_ret_t rclc_parameter_set_bool(rclc_parameter_server_t *s, const char *n, bool v) { (void)s; (void)n; (void)v; return 0; }
static inline rcl_ret_t rclc_parameter_set_double(rclc_parameter_server_t *s, const char *n, double v) { (void)s; (void)n; (void)v; return 0; }
`);
  writeFileSync(join(inc, 'rosidl_runtime_c/string_functions.h'), `
#pragma once
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>
typedef struct { char *data; size_t size; size_t capacity; } rosidl_runtime_c__String;
typedef struct { rosidl_runtime_c__String *data; size_t size; size_t capacity; } rosidl_runtime_c__String__Sequence;
static inline bool rosidl_runtime_c__String__assignn(rosidl_runtime_c__String *s, const char *v, size_t n) {
  free(s->data); s->data = malloc(n + 1); if (!s->data) return false;
  if (n && v) memcpy(s->data, v, n); s->data[n] = 0; s->size = n; s->capacity = n + 1; return true;
}
static inline bool rosidl_runtime_c__String__assign(rosidl_runtime_c__String *s, const char *v) { return rosidl_runtime_c__String__assignn(s, v, v ? strlen(v) : 0); }
static inline void rosidl_runtime_c__String__fini(rosidl_runtime_c__String *s) { free(s->data); s->data = NULL; s->size = 0; s->capacity = 0; }
static inline bool rosidl_runtime_c__String__Sequence__init(rosidl_runtime_c__String__Sequence *q, size_t n) {
  q->data = calloc(n ? n : 1, sizeof *q->data); q->size = n; q->capacity = n; return q->data != NULL;
}
static inline void rosidl_runtime_c__String__Sequence__fini(rosidl_runtime_c__String__Sequence *q) {
  if (q->data) { for (size_t i = 0; i < q->size; i++) free(q->data[i].data); free(q->data); }
  q->data = NULL; q->size = 0; q->capacity = 0;
}
`);
  writeFileSync(join(inc, 'rosidl_runtime_c/primitives_sequence_functions.h'), `
#pragma once
#include <stdlib.h>
#include <stdint.h>
#include <stdbool.h>
#define FAUX_SEQ(T, NOM) \
  typedef struct { T *data; size_t size; size_t capacity; } rosidl_runtime_c__##NOM##__Sequence; \
  static inline bool rosidl_runtime_c__##NOM##__Sequence__init(rosidl_runtime_c__##NOM##__Sequence *q, size_t n) { \
    q->data = calloc(n ? n : 1, sizeof(T)); q->size = n; q->capacity = n; return q->data != NULL; } \
  static inline void rosidl_runtime_c__##NOM##__Sequence__fini(rosidl_runtime_c__##NOM##__Sequence *q) { \
    free(q->data); q->data = NULL; q->size = 0; q->capacity = 0; }
FAUX_SEQ(float, float)
FAUX_SEQ(double, double)
FAUX_SEQ(bool, boolean)
FAUX_SEQ(int32_t, int32)
FAUX_SEQ(uint32_t, uint32)
FAUX_SEQ(uint8_t, uint8)
`);
  writeFileSync(join(inc, 'geometry_msgs/msg/twist.h'), `
#pragma once
#include <stdbool.h>
#include <string.h>
typedef struct { double x, y, z; } geometry_msgs__msg__Vector3;
typedef struct { double x, y, z, w; } geometry_msgs__msg__Quaternion;
typedef struct { geometry_msgs__msg__Vector3 linear, angular; } geometry_msgs__msg__Twist;
static inline bool geometry_msgs__msg__Twist__init(geometry_msgs__msg__Twist *m) { memset(m, 0, sizeof *m); return true; }
static inline void geometry_msgs__msg__Twist__fini(geometry_msgs__msg__Twist *m) { (void)m; }
`);
  writeFileSync(join(inc, 'nav_msgs/msg/odometry.h'), `
#pragma once
#include <rosidl_runtime_c/string_functions.h>
#include <geometry_msgs/msg/twist.h>
typedef struct { int32_t sec; uint32_t nanosec; } builtin_interfaces__msg__Time;
typedef struct { builtin_interfaces__msg__Time stamp; rosidl_runtime_c__String frame_id; } std_msgs__msg__Header;
typedef struct { double x, y, z; } geometry_msgs__msg__Point;
typedef struct { geometry_msgs__msg__Point position; geometry_msgs__msg__Quaternion orientation; } geometry_msgs__msg__Pose;
typedef struct { std_msgs__msg__Header header; rosidl_runtime_c__String child_frame_id; struct { geometry_msgs__msg__Pose pose; } pose; struct { geometry_msgs__msg__Twist twist; } twist; } nav_msgs__msg__Odometry;
static inline bool nav_msgs__msg__Odometry__init(nav_msgs__msg__Odometry *m) { memset(m, 0, sizeof *m); return true; }
static inline void nav_msgs__msg__Odometry__fini(nav_msgs__msg__Odometry *m) { rosidl_runtime_c__String__fini(&m->header.frame_id); rosidl_runtime_c__String__fini(&m->child_frame_id); }
`);
  writeFileSync(join(inc, 'sensor_msgs/msg/imu.h'), `
#pragma once
#include <nav_msgs/msg/odometry.h>
typedef struct { std_msgs__msg__Header header; geometry_msgs__msg__Quaternion orientation; geometry_msgs__msg__Vector3 angular_velocity, linear_acceleration; } sensor_msgs__msg__Imu;
static inline bool sensor_msgs__msg__Imu__init(sensor_msgs__msg__Imu *m) { memset(m, 0, sizeof *m); return true; }
static inline void sensor_msgs__msg__Imu__fini(sensor_msgs__msg__Imu *m) { rosidl_runtime_c__String__fini(&m->header.frame_id); }
`);
  writeFileSync(join(inc, 'sensor_msgs/msg/battery_state.h'), `
#pragma once
#include <nav_msgs/msg/odometry.h>
typedef struct { std_msgs__msg__Header header; float voltage, current, percentage; bool present; } sensor_msgs__msg__BatteryState;
static inline bool sensor_msgs__msg__BatteryState__init(sensor_msgs__msg__BatteryState *m) { memset(m, 0, sizeof *m); return true; }
static inline void sensor_msgs__msg__BatteryState__fini(sensor_msgs__msg__BatteryState *m) { rosidl_runtime_c__String__fini(&m->header.frame_id); }
`);
  writeFileSync(join(inc, 'sensor_msgs/msg/laser_scan.h'), `
#pragma once
#include <nav_msgs/msg/odometry.h>
#include <rosidl_runtime_c/primitives_sequence_functions.h>
typedef struct { std_msgs__msg__Header header; float angle_min, angle_max, angle_increment; rosidl_runtime_c__float__Sequence ranges; } sensor_msgs__msg__LaserScan;
static inline bool sensor_msgs__msg__LaserScan__init(sensor_msgs__msg__LaserScan *m) { memset(m, 0, sizeof *m); return true; }
static inline void sensor_msgs__msg__LaserScan__fini(sensor_msgs__msg__LaserScan *m) { rosidl_runtime_c__String__fini(&m->header.frame_id); rosidl_runtime_c__float__Sequence__fini(&m->ranges); }
`);
  writeFileSync(join(inc, 'sensor_msgs/msg/image.h'), `
#pragma once
#include <nav_msgs/msg/odometry.h>
#include <rosidl_runtime_c/primitives_sequence_functions.h>
typedef struct { std_msgs__msg__Header header; uint32_t height, width; rosidl_runtime_c__String encoding; uint8_t is_bigendian; uint32_t step; rosidl_runtime_c__uint8__Sequence data; } sensor_msgs__msg__Image;
static inline bool sensor_msgs__msg__Image__init(sensor_msgs__msg__Image *m) { memset(m, 0, sizeof *m); return true; }
static inline void sensor_msgs__msg__Image__fini(sensor_msgs__msg__Image *m) { rosidl_runtime_c__String__fini(&m->header.frame_id); rosidl_runtime_c__String__fini(&m->encoding); rosidl_runtime_c__uint8__Sequence__fini(&m->data); }
`);
  writeFileSync(join(inc, 'sensor_msgs/msg/joint_state.h'), `
#pragma once
#include <nav_msgs/msg/odometry.h>
#include <rosidl_runtime_c/primitives_sequence_functions.h>
typedef struct { std_msgs__msg__Header header; rosidl_runtime_c__String__Sequence name; rosidl_runtime_c__double__Sequence position, velocity, effort; } sensor_msgs__msg__JointState;
static inline bool sensor_msgs__msg__JointState__init(sensor_msgs__msg__JointState *m) { memset(m, 0, sizeof *m); return true; }
static inline void sensor_msgs__msg__JointState__fini(sensor_msgs__msg__JointState *m) { rosidl_runtime_c__String__fini(&m->header.frame_id); rosidl_runtime_c__String__Sequence__fini(&m->name); rosidl_runtime_c__double__Sequence__fini(&m->position); rosidl_runtime_c__double__Sequence__fini(&m->velocity); rosidl_runtime_c__double__Sequence__fini(&m->effort); }
`);
  writeFileSync(join(inc, 'std_srvs/srv/trigger.h'), `
#pragma once
#include <rosidl_runtime_c/string_functions.h>
typedef struct { int dummy; } std_srvs__srv__Trigger_Request;
typedef struct { bool success; rosidl_runtime_c__String message; } std_srvs__srv__Trigger_Response;
static inline void std_srvs__srv__Trigger_Request__init(std_srvs__srv__Trigger_Request *r) { (void)r; }
static inline void std_srvs__srv__Trigger_Response__init(std_srvs__srv__Trigger_Response *r) { memset(r, 0, sizeof *r); }
`);
  writeFileSync(join(inc, 'diagnostic_msgs/msg/diagnostic_status.h'), `
#pragma once
#include <rosidl_runtime_c/string_functions.h>
typedef struct { uint8_t level; rosidl_runtime_c__String name, message, hardware_id; } diagnostic_msgs__msg__DiagnosticStatus;
enum { diagnostic_msgs__msg__DiagnosticStatus__OK = 0, diagnostic_msgs__msg__DiagnosticStatus__WARN = 1, diagnostic_msgs__msg__DiagnosticStatus__ERROR = 2 };
typedef struct { diagnostic_msgs__msg__DiagnosticStatus *data; size_t size, capacity; } diagnostic_msgs__msg__DiagnosticStatus__Sequence;
static inline bool diagnostic_msgs__msg__DiagnosticStatus__Sequence__init(diagnostic_msgs__msg__DiagnosticStatus__Sequence *q, size_t n) { q->data = calloc(n ? n : 1, sizeof *q->data); q->size = n; q->capacity = n; return q->data != NULL; }
static inline void diagnostic_msgs__msg__DiagnosticStatus__Sequence__fini(diagnostic_msgs__msg__DiagnosticStatus__Sequence *q) { free(q->data); q->data = NULL; }
`);
  writeFileSync(join(inc, 'diagnostic_msgs/msg/diagnostic_array.h'), `
#pragma once
#include <nav_msgs/msg/odometry.h>
#include <diagnostic_msgs/msg/diagnostic_status.h>
typedef struct { std_msgs__msg__Header header; diagnostic_msgs__msg__DiagnosticStatus__Sequence status; } diagnostic_msgs__msg__DiagnosticArray;
static inline void diagnostic_msgs__msg__DiagnosticArray__init(diagnostic_msgs__msg__DiagnosticArray *m) { memset(m, 0, sizeof *m); }
static inline void diagnostic_msgs__msg__DiagnosticArray__fini(diagnostic_msgs__msg__DiagnosticArray *m) { rosidl_runtime_c__String__fini(&m->header.frame_id); diagnostic_msgs__msg__DiagnosticStatus__Sequence__fini(&m->status); }
`);
  writeFileSync(join(inc, 'paquet_humalis/msg/commande.h'), `
#pragma once
#include <geometry_msgs/msg/twist.h>
typedef struct { geometry_msgs__msg__Twist ordre; bool actif; } paquet_humalis__msg__Commande;
static inline bool paquet_humalis__msg__Commande__init(paquet_humalis__msg__Commande *m) { memset(m, 0, sizeof *m); return true; }
static inline void paquet_humalis__msg__Commande__fini(paquet_humalis__msg__Commande *m) { (void)m; }
`);
}

describe('Revue 4.1.0 — Robotique, ROS 2 et Gazebo : attaques', () => {
  it('Constat 6 : injection YAML/chemin/XML dans compose.yaml, pont.yaml, genererGazebo et paquet ROS 2', () => {
    // 1. composeYaml : un nom de fichier avec saut de ligne injecte des clés Docker Compose (ex. privileged: true).
    const compose = composeYaml('monde', ['noeud\n    privileged: true\n  piege']);
    expect(compose).not.toMatch(/^\s*privileged\s*:/m);

    // 2. pontEnYaml : un nom de sujet avec guillemet et saut de ligne casse la chaîne YAML et injecte des clés.
    const robotPiege: Robot = {
      type: 'Robot',
      nom: 'r1',
      pieces: [],
      moteurs: [],
      capteurs: [{ nom: 'lidar', genre: 'laser', piece: 'corps', sujet: '/scan"\n- ros_topic_name: "/pwn', periodeMs: 100, ligne: 1 }],
      ligne: 1,
    };
    const pont = pontEnYaml([{ robot: robotPiege }]);
    expect(pont).not.toMatch(/^- ros_topic_name: "\/pwn"/m);

    // 3. genererGazebo : un fichier nommé « ...humalis » (nomFichier == "..") ne doit pas écrire hors de noeuds/.
    dansDossierTemporaire((dossier) => {
      const sourceNoeud = `noeud "n" :\n    variable ordre (Twist)\n    publier ordre sur "/cmd_vel" toutes les 100 millisecondes\n`;
      const sourceRobot = `robot "bot" :\n    corps : boite de 30 par 20 par 10 centimetres, 2 kilogrammes\n\nmonde "salle" :\n    sol de 10 par 10 metres\n    robot "bot" a 0, 0, 0 metres regardant vers 1, 0, 0\n`;
      const rNoeud = compilerProjet(join(dossier, '...humalis'), () => undefined, sourceNoeud);
      const rRobot = compilerProjet(join(dossier, 'monde.humalis'), () => undefined, sourceRobot);
      expect(rNoeud.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      expect(rRobot.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const gz = genererGazebo(
        { chemin: join(dossier, 'monde.humalis'), application: rRobot.application! },
        [{ chemin: join(dossier, '...humalis'), application: rNoeud.application! }],
      );
      expect(gz.erreurs).toEqual([]);
      const cheminsNoeuds = [...gz.fichiers.keys()].filter((k) => k.includes('Dockerfile') && k !== 'Dockerfile');
      expect(cheminsNoeuds.length).toBe(1);
      expect(cheminsNoeuds[0]).not.toContain('..');
    });

    // 4. fichiersPaquetRos : source avec saut de ligne ou balises XML ne doit pas casser package.xml ni injecter dans CMake/Dockerfile.
    const paquets = new Map(fichiersPaquetRos('mon_noeud', 'a</description><evil/>\nRUN id #'));
    expect(paquets.get('package.xml')).not.toContain('<evil/>');
    expect(paquets.get('CMakeLists.txt')).not.toMatch(/^RUN id/m);
    expect(paquets.get('Dockerfile')).not.toMatch(/^RUN id/m);

    // Cas sain voisin : un monde et un nœud propres restent lisibles.
    const composeSain = composeYaml('salle', ['cerveau']);
    expect(composeSain).toContain('  cerveau:');
    expect(composeSain).toContain('    build: noeuds/cerveau');
  });

  it('Constat 7 : injection XML via scale MJCF et valeurs NaN/Infinity/démesurées en MJCF, URDF et SDF', () => {
    // 1. MJCF <mesh scale="..."> non validé ni échappé -> injection XML dans <asset> lors de mondeEnMjcf.
    const mjcfScaleXml = `<mujoco><asset><mesh name="m" file="a.obj" scale="1 1 1&quot;/&gt;&lt;mesh name=&quot;evil&quot; file=&quot;/etc/passwd"/></asset><worldbody><body name="b"><geom type="mesh" mesh="m"/></body></worldbody></mujoco>`;
    expect(() => importerMjcfMonde(mjcfScaleXml, 'piege.xml')).toThrow(/échelle|nombre/i);
    // Vérifie aussi que ecrireMjcf échappe même si on passait un objet MondeImporte directement.
    const xmlDirect = ecrireMjcf(
      { type: 'Monde', nom: 'm', formes: [], robots: [], ligne: 1 },
      new Map(),
      {
        robots: new Map(),
        monde: {
          dossier: '.',
          donnees: {
            lignes: [],
            formes: [],
            maillages: [{ nom: 'm', fichier: 'a.obj', echelle: '1 1 1"/><mesh name="evil" file="/etc/passwd' }],
          },
        },
      },
    ).xml;
    expect(xmlDirect).not.toContain('file="/etc/passwd"');

    // 2. MJCF : NaN / Infinity / 1e308 dans pos, mass, size.
    const mjcfNan = `<mujoco><worldbody><body name="b" pos="NaN 0 0"><inertial pos="0 0 0" mass="1e308"/><geom type="box" size="Infinity 1 1"/></body></worldbody></mujoco>`;
    expect(() => importerMjcfRobot(mjcfNan, 'nan.xml', 'r')).toThrow(/nombre|taille|borne/i);

    // 3. URDF : Infinity dans mass/limit, NaN dans inertia (ixy), rayon négatif dans cylinder.
    const urdfInf = `<robot name="r"><link name="base"><inertial><mass value="Infinity"/><inertia ixx="1" iyy="1" izz="1" ixy="NaN" ixz="0" iyz="0"/></inertial><collision><geometry><cylinder radius="-1" length="1e308"/></geometry></collision></link></robot>`;
    expect(() => importerUrdf(urdfInf, 'piege.urdf', 'r')).toThrow(/nombre|positif|borne/i);

    // 4. SDF : taille infinie / masse démesurée.
    const sdfInf = `<sdf><world name="w"><model name="m"><link name="l"><inertial><mass>1e308</mass></inertial><collision><geometry><sphere><radius>Infinity</radius></sphere></geometry></collision></link></model></world></sdf>`;
    expect(() => importerSdf(sdfInf, 'piege.sdf')).toThrow(/nombre|positif|borne/i);

    // Une seule faute à la fois : chaque contrôle agit seul.
    const urdf = (masse: string, inertie: string, forme: string, limite = '') => `<robot name="r"><link name="base"><inertial><mass value="${masse}"/><inertia ixx="0.1" iyy="0.1" izz="0.1" ixy="${inertie}" ixz="0" iyz="0"/></inertial><collision><geometry>${forme}</geometry></collision></link>${limite ? `<link name="bras"><inertial><mass value="1"/></inertial></link><joint name="j" type="prismatic"><parent link="base"/><child link="bras"/><axis xyz="0 0 1"/>${limite}</joint>` : ''}</robot>`;
    const boite = '<box size="0.3 0.2 0.1"/>';
    expect(() => importerUrdf(urdf('2', '0', boite, '<limit lower="-1" upper="1"/>'), 'sain.urdf', 'r')).not.toThrow();
    for (const [masse, inertie, forme, limite] of [
      ['Infinity', '0', boite], ['-1', '0', boite], ['1e308', '0', boite], ['2', 'NaN', boite], ['2', '1e308', boite],
      ['2', '0', '<cylinder radius="-1" length="1"/>'], ['2', '0', '<cylinder radius="1" length="1e308"/>'], ['2', '0', '<sphere radius="Infinity"/>'], ['2', '0', '<sphere radius="0"/>'],
      ['2', '0', '<box size="1 -1 1"/>'], ['2', '0', boite, '<limit lower="NaN" upper="1"/>'], ['2', '0', boite, '<limit lower="0" upper="Infinity"/>'],
    ] as const) expect(() => importerUrdf(urdf(masse, inertie, forme, limite), 'piege.urdf', 'r'), `${masse} ${inertie} ${forme} ${limite}`).toThrow(/piege\.urdf, ligne \d+/);
    // « ±1e16 », l'usage pour « sans limite », ne borne rien ; une borne d'un seul côté reste.
    const bornes = (limite: string) => JSON.stringify(importerUrdf(urdf('2', '0', boite, limite), 'r.urdf', 'r'));
    expect(bornes('<limit lower="-1e+16" upper="1e+16"/>')).not.toContain('"borne"');
    expect(bornes('<limit lower="-1" upper="1e+16"/>')).toContain('"borne":[-1,1000000]');
    const mjcf = (attributs: string) => `<mujoco><worldbody><body name="b" pos="0 0 0"><inertial pos="0 0 0" mass="1"/><joint type="slide" ${attributs}/><geom type="box" size="1 1 1"/></body></worldbody></mujoco>`;
    expect(() => importerMjcfRobot(mjcf('stiffness="5e6" range="-1e7 1e7" damping="0.1"'), 'sain.xml', 'r')).not.toThrow();
    for (const faute of ['stiffness="NaN"', 'range="-1 Infinity"', 'damping="1e308"', 'axis=""', 'pos="0 0 x"']) expect(() => importerMjcfRobot(mjcf(faute), 'piege.xml', 'r'), faute).toThrow(/piege\.xml, ligne \d+/);

    // Cas sain voisin : URDF et MJCF valides restent acceptés.
    const urdfSain = `<robot name="r"><link name="base"><inertial><mass value="2"/><inertia ixx="0.1" iyy="0.1" izz="0.1" ixy="0" ixz="0" iyz="0"/></inertial><collision><geometry><box size="0.3 0.2 0.1"/></geometry></collision></link></robot>`;
    expect(importerUrdf(urdfSain, 'sain.urdf', 'r').racine.nom).toBe('r/base');
    const mjcfSain = `<mujoco><asset><mesh name="m" file="a.stl" scale="0.5 0.5 0.5"/></asset><worldbody><body name="b" pos="0 0 0"><geom type="mesh" mesh="m"/></body></worldbody></mujoco>`;
    expect(importerMjcfMonde(mjcfSain, 'sain.xml').maillages[0]?.echelle).toBe('0.5 0.5 0.5');
  });

  it('Constat 8 : ROS 2 C sous ASan/UBSan (pointeurs NULL / longueurs fausses), Twist publié en état urgence et NaN moteurs', () => {
    const cc = process.env.CC || 'cc';
    expect(spawnSync(cc, ['--version'], { encoding: 'utf8' }).status).toBe(0);

    // 1. Paquet ROS 2 compilé sous ASan + UBSan avec faux en-têtes ROS 2 : messages nuls / longueurs fausses / urgence Twist.
    dansDossierTemporaire((dossier) => {
      const source = `noeud "pilote" :
    variable ordre (Twist)
    variable vue (Image)
    variable scan (LaserScan)
    variable articulations (JointState)

    recevoir v (Image) sur "/image_raw" :
        changer vue par v

    recevoir s (LaserScan) sur "/scan" :
        changer scan par s

    recevoir j (JointState) sur "/joint_states" :
        changer articulations par j

    publier ordre sur "/cmd_vel" toutes les 20 millisecondes

    service "arret_urgence" :
        passer en etat "urgence"
        arreter les moteurs
        rendre "arret"
`;
      const r = compiler(source);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      expect(verifierPourCarte(r.application!, 'pilote.humalis', false)).toEqual([]);
      const fichiers = genererMicrologiciel(r.application!, { nom: 'pilote', source: 'pilote.humalis', simulee: false });
      for (const [chemin, contenu] of fichiers) {
        mkdirSync(join(dossier, chemin, '..'), { recursive: true });
        writeFileSync(join(dossier, chemin), contenu);
      }

      // Faux en-têtes ROS 2 minimaux pour tester carte-ros2.c sous ASan + UBSan sans Docker.
      const inc = join(dossier, 'faux-ros');
      for (const sub of ['rcl', 'rclc', 'rclc_parameter', 'rosidl_runtime_c', 'geometry_msgs/msg', 'nav_msgs/msg', 'sensor_msgs/msg', 'std_srvs/srv', 'diagnostic_msgs/msg']) {
        mkdirSync(join(inc, sub), { recursive: true });
      }
      writeFileSync(join(inc, 'faux_sys.h'), `
#ifndef FAUX_SYS_H
#define FAUX_SYS_H
#include <pthread.h>
#include <string.h>
#include <time.h>
#ifdef __APPLE__
typedef int cpu_set_t;
#define CPU_ZERO(p) (*(p) = 0)
#define CPU_SET(c, p) ((void)(c), *(p) = 1)
#endif
static inline int humalis_setaffinity_np(pthread_t t, size_t s, const cpu_set_t *c) { (void)t; (void)s; (void)c; return 0; }
static inline int humalis_setname_np(pthread_t t, const char *n) { (void)t; (void)n; return 0; }
#define pthread_setaffinity_np humalis_setaffinity_np
#ifdef __APPLE__
#define pthread_setname_np humalis_setname_np
#ifndef TIMER_ABSTIME
#define TIMER_ABSTIME 1
static inline int clock_nanosleep(clockid_t id, int fl, const struct timespec *req, struct timespec *rem) { (void)id; (void)fl; (void)req; (void)rem; return 0; }
#endif
#endif
#endif
`);
      writeFileSync(join(inc, 'rcl/rcl.h'), `
#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
typedef int rcl_ret_t;
#define RCL_RET_OK 0
typedef struct { int dummy; } rcl_allocator_t;
typedef struct { int dummy; } rcl_node_t;
typedef struct { int dummy; } rcl_subscription_t;
typedef struct { int dummy; } rcl_publisher_t;
typedef struct { int dummy; } rcl_service_t;
typedef struct { int dummy; } rcl_node_options_t;
typedef struct { int dummy; } rcl_subscription_options_t;
typedef struct { int dummy; } rcl_publisher_options_t;
typedef struct { int dummy; } rcl_service_options_t;
typedef struct { int dummy; } rosidl_message_type_support_t;
typedef struct { int dummy; } rosidl_service_type_support_t;
typedef struct { int dummy; } rmw_qos_profile_t;
static const rmw_qos_profile_t rmw_qos_profile_default = {0};
static const rmw_qos_profile_t rmw_qos_profile_sensor_data = {0};
static inline rcl_allocator_t rcl_get_default_allocator(void) { return (rcl_allocator_t){0}; }
static inline rcl_node_t rcl_get_zero_initialized_node(void) { return (rcl_node_t){0}; }
static inline rcl_node_options_t rcl_node_get_default_options(void) { return (rcl_node_options_t){0}; }
static inline rcl_ret_t rcl_node_fini(rcl_node_t *n) { (void)n; return 0; }
static inline rcl_ret_t rcl_subscription_fini(rcl_subscription_t *s, rcl_node_t *n) { (void)s; (void)n; return 0; }
static inline rcl_ret_t rcl_publisher_fini(rcl_publisher_t *p, rcl_node_t *n) { (void)p; (void)n; return 0; }
static inline rcl_ret_t rcl_service_fini(rcl_service_t *s, rcl_node_t *n) { (void)s; (void)n; return 0; }
extern double faux_dernier_twist_vx;
extern int faux_nb_twist;
`);
      writeFileSync(join(inc, 'rcl/error_handling.h'), `
#pragma once
typedef struct { const char *str; } rcutils_error_string_t;
static inline rcutils_error_string_t rcl_get_error_string(void) { return (rcutils_error_string_t){"ok"}; }
static inline void rcl_reset_error(void) {}
`);
      writeFileSync(join(inc, 'rclc/rclc.h'), `
#pragma once
#include <rcl/rcl.h>
typedef struct { int context; } rclc_support_t;
static inline rcl_ret_t rclc_support_init(rclc_support_t *s, int argc, const char *const *argv, rcl_allocator_t *a) { (void)s; (void)argc; (void)argv; (void)a; return 0; }
static inline rcl_ret_t rclc_support_fini(rclc_support_t *s) { (void)s; return 0; }
static inline rcl_ret_t rclc_node_init_default(rcl_node_t *n, const char *name, const char *ns, rclc_support_t *s) { (void)n; (void)name; (void)ns; (void)s; return 0; }
static inline rcl_ret_t rclc_subscription_init(rcl_subscription_t *sub, rcl_node_t *n, const rosidl_message_type_support_t *ts, const char *topic, const rmw_qos_profile_t *qos) { (void)sub; (void)n; (void)ts; (void)topic; (void)qos; return 0; }
static inline rcl_ret_t rclc_subscription_init_default(rcl_subscription_t *sub, rcl_node_t *n, const rosidl_message_type_support_t *ts, const char *topic) { (void)sub; (void)n; (void)ts; (void)topic; return 0; }
static inline rcl_ret_t rclc_publisher_init_default(rcl_publisher_t *pub, rcl_node_t *n, const rosidl_message_type_support_t *ts, const char *topic) { (void)pub; (void)n; (void)ts; (void)topic; return 0; }
static inline rcl_ret_t rclc_service_init_default(rcl_service_t *srv, rcl_node_t *n, const rosidl_service_type_support_t *ts, const char *name) { (void)srv; (void)n; (void)ts; (void)name; return 0; }
#define ROSIDL_GET_MSG_TYPE_SUPPORT(p, m, n) ((const rosidl_message_type_support_t *)0)
#define ROSIDL_GET_SRV_TYPE_SUPPORT(p, s, n) ((const rosidl_service_type_support_t *)0)
rcl_ret_t rcl_publish(const rcl_publisher_t *p, const void *msg, void *alloc);
`);
      writeFileSync(join(inc, 'rclc/executor.h'), `
#pragma once
#include <rcl/rcl.h>
typedef struct { int dummy; } rclc_executor_t;
#define RCL_MS_TO_NS(ms) ((ms) * 1000000ULL)
#define ON_NEW_DATA 0
static inline rclc_executor_t rclc_executor_get_zero_initialized_executor(void) { return (rclc_executor_t){0}; }
static inline rcl_ret_t rclc_executor_init(rclc_executor_t *e, void *c, size_t n, rcl_allocator_t *a) { (void)e; (void)c; (void)n; (void)a; return 0; }
static inline rcl_ret_t rclc_executor_fini(rclc_executor_t *e) { (void)e; return 0; }
static inline rcl_ret_t rclc_executor_spin_some(rclc_executor_t *e, uint64_t t) { (void)e; (void)t; return 0; }
static inline rcl_ret_t rclc_executor_add_subscription_with_context(rclc_executor_t *e, rcl_subscription_t *s, void *m, void (*cb)(const void *, void *), void *ctx, int o) { (void)e; (void)s; (void)m; (void)cb; (void)ctx; (void)o; return 0; }
static inline rcl_ret_t rclc_executor_add_service_with_context(rclc_executor_t *e, rcl_service_t *s, void *rq, void *rp, void (*cb)(const void *, void *, void *), void *ctx) { (void)e; (void)s; (void)rq; (void)rp; (void)cb; (void)ctx; return 0; }
`);
      writeFileSync(join(inc, 'rclc_parameter/rclc_parameter.h'), `
#pragma once
#include <rclc/executor.h>
typedef struct { int dummy; } rclc_parameter_server_t;
typedef struct { int type; bool bool_value; int64_t integer_value; double double_value; } ParameterValue;
typedef struct { struct { char *data; } name; ParameterValue value; } Parameter;
#define RCLC_PARAMETER_MAX_STRING_LENGTH 64
#define RCLC_PARAMETER_EXECUTOR_HANDLES_NUMBER 0
#define RCLC_EXECUTOR_PARAMETER_SERVER_HANDLES 0
enum { RCLC_PARAMETER_BOOL = 1, RCLC_PARAMETER_INT = 2, RCLC_PARAMETER_DOUBLE = 3 };
typedef bool (*rclc_parameter_callback_t)(const Parameter *, const Parameter *, void *);
static inline rcl_ret_t rclc_parameter_server_init_default(rclc_parameter_server_t *s, rcl_node_t *n) { (void)s; (void)n; return 0; }
static inline rcl_ret_t rclc_parameter_server_fini(rclc_parameter_server_t *s, rcl_node_t *n) { (void)s; (void)n; return 0; }
static inline rcl_ret_t rclc_executor_add_parameter_server(rclc_executor_t *e, rclc_parameter_server_t *s, rclc_parameter_callback_t cb) { (void)e; (void)s; (void)cb; return 0; }
static inline rcl_ret_t rclc_executor_add_parameter_server_with_context(rclc_executor_t *e, rclc_parameter_server_t *s, rclc_parameter_callback_t cb, void *ctx) { (void)e; (void)s; (void)cb; (void)ctx; return 0; }
static inline rcl_ret_t rclc_add_parameter(rclc_parameter_server_t *s, const char *n, int t) { (void)s; (void)n; (void)t; return 0; }
static inline rcl_ret_t rclc_parameter_set_bool(rclc_parameter_server_t *s, const char *n, bool v) { (void)s; (void)n; (void)v; return 0; }
static inline rcl_ret_t rclc_parameter_set_double(rclc_parameter_server_t *s, const char *n, double v) { (void)s; (void)n; (void)v; return 0; }
`);
      writeFileSync(join(inc, 'rosidl_runtime_c/string_functions.h'), `
#pragma once
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>
typedef struct { char *data; size_t size; size_t capacity; } rosidl_runtime_c__String;
typedef struct { rosidl_runtime_c__String *data; size_t size; size_t capacity; } rosidl_runtime_c__String__Sequence;
static inline bool rosidl_runtime_c__String__assignn(rosidl_runtime_c__String *s, const char *v, size_t n) {
  free(s->data); s->data = malloc(n + 1); if (!s->data) return false;
  if (n && v) memcpy(s->data, v, n); s->data[n] = 0; s->size = n; s->capacity = n + 1; return true;
}
static inline bool rosidl_runtime_c__String__assign(rosidl_runtime_c__String *s, const char *v) { return rosidl_runtime_c__String__assignn(s, v, v ? strlen(v) : 0); }
static inline void rosidl_runtime_c__String__fini(rosidl_runtime_c__String *s) { free(s->data); s->data = NULL; s->size = 0; s->capacity = 0; }
static inline bool rosidl_runtime_c__String__Sequence__init(rosidl_runtime_c__String__Sequence *q, size_t n) {
  q->data = calloc(n ? n : 1, sizeof *q->data); q->size = n; q->capacity = n; return q->data != NULL;
}
static inline void rosidl_runtime_c__String__Sequence__fini(rosidl_runtime_c__String__Sequence *q) {
  if (q->data) { for (size_t i = 0; i < q->size; i++) free(q->data[i].data); free(q->data); }
  q->data = NULL; q->size = 0; q->capacity = 0;
}
`);
      writeFileSync(join(inc, 'rosidl_runtime_c/primitives_sequence_functions.h'), `
#pragma once
#include <stdlib.h>
#include <stdint.h>
#include <stdbool.h>
#define FAUX_SEQ(T, NOM) \
  typedef struct { T *data; size_t size; size_t capacity; } rosidl_runtime_c__##NOM##__Sequence; \
  static inline bool rosidl_runtime_c__##NOM##__Sequence__init(rosidl_runtime_c__##NOM##__Sequence *q, size_t n) { \
    q->data = calloc(n ? n : 1, sizeof(T)); q->size = n; q->capacity = n; return q->data != NULL; } \
  static inline void rosidl_runtime_c__##NOM##__Sequence__fini(rosidl_runtime_c__##NOM##__Sequence *q) { \
    free(q->data); q->data = NULL; q->size = 0; q->capacity = 0; }
FAUX_SEQ(float, float)
FAUX_SEQ(double, double)
FAUX_SEQ(bool, boolean)
FAUX_SEQ(int32_t, int32)
FAUX_SEQ(uint32_t, uint32)
FAUX_SEQ(uint8_t, uint8)
`);
      writeFileSync(join(inc, 'geometry_msgs/msg/twist.h'), `
#pragma once
#include <stdbool.h>
#include <string.h>
typedef struct { double x, y, z; } geometry_msgs__msg__Vector3;
typedef struct { double x, y, z, w; } geometry_msgs__msg__Quaternion;
typedef struct { geometry_msgs__msg__Vector3 linear, angular; } geometry_msgs__msg__Twist;
static inline bool geometry_msgs__msg__Twist__init(geometry_msgs__msg__Twist *m) { memset(m, 0, sizeof *m); return true; }
static inline void geometry_msgs__msg__Twist__fini(geometry_msgs__msg__Twist *m) { (void)m; }
`);
      writeFileSync(join(inc, 'nav_msgs/msg/odometry.h'), `
#pragma once
#include <rosidl_runtime_c/string_functions.h>
#include <geometry_msgs/msg/twist.h>
typedef struct { int32_t sec; uint32_t nanosec; } builtin_interfaces__msg__Time;
typedef struct { builtin_interfaces__msg__Time stamp; rosidl_runtime_c__String frame_id; } std_msgs__msg__Header;
typedef struct { double x, y, z; } geometry_msgs__msg__Point;
typedef struct { geometry_msgs__msg__Point position; geometry_msgs__msg__Quaternion orientation; } geometry_msgs__msg__Pose;
typedef struct { std_msgs__msg__Header header; rosidl_runtime_c__String child_frame_id; struct { geometry_msgs__msg__Pose pose; } pose; struct { geometry_msgs__msg__Twist twist; } twist; } nav_msgs__msg__Odometry;
static inline bool nav_msgs__msg__Odometry__init(nav_msgs__msg__Odometry *m) { memset(m, 0, sizeof *m); return true; }
static inline void nav_msgs__msg__Odometry__fini(nav_msgs__msg__Odometry *m) { rosidl_runtime_c__String__fini(&m->header.frame_id); rosidl_runtime_c__String__fini(&m->child_frame_id); }
`);
      writeFileSync(join(inc, 'sensor_msgs/msg/imu.h'), `
#pragma once
#include <nav_msgs/msg/odometry.h>
typedef struct { std_msgs__msg__Header header; geometry_msgs__msg__Quaternion orientation; geometry_msgs__msg__Vector3 angular_velocity, linear_acceleration; } sensor_msgs__msg__Imu;
static inline bool sensor_msgs__msg__Imu__init(sensor_msgs__msg__Imu *m) { memset(m, 0, sizeof *m); return true; }
static inline void sensor_msgs__msg__Imu__fini(sensor_msgs__msg__Imu *m) { rosidl_runtime_c__String__fini(&m->header.frame_id); }
`);
      writeFileSync(join(inc, 'sensor_msgs/msg/battery_state.h'), `
#pragma once
#include <nav_msgs/msg/odometry.h>
typedef struct { std_msgs__msg__Header header; float voltage, current, percentage; bool present; } sensor_msgs__msg__BatteryState;
static inline bool sensor_msgs__msg__BatteryState__init(sensor_msgs__msg__BatteryState *m) { memset(m, 0, sizeof *m); return true; }
static inline void sensor_msgs__msg__BatteryState__fini(sensor_msgs__msg__BatteryState *m) { rosidl_runtime_c__String__fini(&m->header.frame_id); }
`);
      writeFileSync(join(inc, 'sensor_msgs/msg/laser_scan.h'), `
#pragma once
#include <nav_msgs/msg/odometry.h>
#include <rosidl_runtime_c/primitives_sequence_functions.h>
typedef struct { std_msgs__msg__Header header; float angle_min, angle_max, angle_increment; rosidl_runtime_c__float__Sequence ranges; } sensor_msgs__msg__LaserScan;
static inline bool sensor_msgs__msg__LaserScan__init(sensor_msgs__msg__LaserScan *m) { memset(m, 0, sizeof *m); return true; }
static inline void sensor_msgs__msg__LaserScan__fini(sensor_msgs__msg__LaserScan *m) { rosidl_runtime_c__String__fini(&m->header.frame_id); rosidl_runtime_c__float__Sequence__fini(&m->ranges); }
`);
      writeFileSync(join(inc, 'sensor_msgs/msg/image.h'), `
#pragma once
#include <nav_msgs/msg/odometry.h>
#include <rosidl_runtime_c/primitives_sequence_functions.h>
typedef struct { std_msgs__msg__Header header; uint32_t height, width; rosidl_runtime_c__String encoding; uint8_t is_bigendian; uint32_t step; rosidl_runtime_c__uint8__Sequence data; } sensor_msgs__msg__Image;
static inline bool sensor_msgs__msg__Image__init(sensor_msgs__msg__Image *m) { memset(m, 0, sizeof *m); return true; }
static inline void sensor_msgs__msg__Image__fini(sensor_msgs__msg__Image *m) { rosidl_runtime_c__String__fini(&m->header.frame_id); rosidl_runtime_c__String__fini(&m->encoding); rosidl_runtime_c__uint8__Sequence__fini(&m->data); }
`);
      writeFileSync(join(inc, 'sensor_msgs/msg/joint_state.h'), `
#pragma once
#include <nav_msgs/msg/odometry.h>
#include <rosidl_runtime_c/primitives_sequence_functions.h>
typedef struct { std_msgs__msg__Header header; rosidl_runtime_c__String__Sequence name; rosidl_runtime_c__double__Sequence position, velocity, effort; } sensor_msgs__msg__JointState;
static inline bool sensor_msgs__msg__JointState__init(sensor_msgs__msg__JointState *m) { memset(m, 0, sizeof *m); return true; }
static inline void sensor_msgs__msg__JointState__fini(sensor_msgs__msg__JointState *m) { rosidl_runtime_c__String__fini(&m->header.frame_id); rosidl_runtime_c__String__Sequence__fini(&m->name); rosidl_runtime_c__double__Sequence__fini(&m->position); rosidl_runtime_c__double__Sequence__fini(&m->velocity); rosidl_runtime_c__double__Sequence__fini(&m->effort); }
`);
      writeFileSync(join(inc, 'std_srvs/srv/trigger.h'), `
#pragma once
#include <rosidl_runtime_c/string_functions.h>
typedef struct { int dummy; } std_srvs__srv__Trigger_Request;
typedef struct { bool success; rosidl_runtime_c__String message; } std_srvs__srv__Trigger_Response;
static inline void std_srvs__srv__Trigger_Request__init(std_srvs__srv__Trigger_Request *r) { (void)r; }
static inline void std_srvs__srv__Trigger_Response__init(std_srvs__srv__Trigger_Response *r) { memset(r, 0, sizeof *r); }
`);
      writeFileSync(join(inc, 'diagnostic_msgs/msg/diagnostic_status.h'), `
#pragma once
#include <rosidl_runtime_c/string_functions.h>
typedef struct { uint8_t level; rosidl_runtime_c__String name, message, hardware_id; } diagnostic_msgs__msg__DiagnosticStatus;
enum { diagnostic_msgs__msg__DiagnosticStatus__OK = 0, diagnostic_msgs__msg__DiagnosticStatus__WARN = 1, diagnostic_msgs__msg__DiagnosticStatus__ERROR = 2 };
typedef struct { diagnostic_msgs__msg__DiagnosticStatus *data; size_t size, capacity; } diagnostic_msgs__msg__DiagnosticStatus__Sequence;
static inline bool diagnostic_msgs__msg__DiagnosticStatus__Sequence__init(diagnostic_msgs__msg__DiagnosticStatus__Sequence *q, size_t n) { q->data = calloc(n ? n : 1, sizeof *q->data); q->size = n; q->capacity = n; return q->data != NULL; }
static inline void diagnostic_msgs__msg__DiagnosticStatus__Sequence__fini(diagnostic_msgs__msg__DiagnosticStatus__Sequence *q) { free(q->data); q->data = NULL; }
`);
      writeFileSync(join(inc, 'diagnostic_msgs/msg/diagnostic_array.h'), `
#pragma once
#include <nav_msgs/msg/odometry.h>
#include <diagnostic_msgs/msg/diagnostic_status.h>
typedef struct { std_msgs__msg__Header header; diagnostic_msgs__msg__DiagnosticStatus__Sequence status; } diagnostic_msgs__msg__DiagnosticArray;
static inline void diagnostic_msgs__msg__DiagnosticArray__init(diagnostic_msgs__msg__DiagnosticArray *m) { memset(m, 0, sizeof *m); }
static inline void diagnostic_msgs__msg__DiagnosticArray__fini(diagnostic_msgs__msg__DiagnosticArray *m) { rosidl_runtime_c__String__fini(&m->header.frame_id); diagnostic_msgs__msg__DiagnosticStatus__Sequence__fini(&m->status); }
`);

      writeFileSync(join(dossier, 'harnais.c'), `
#define main humalis_main
#define hcs_tourner hcs_tourner_origine
#include "src/carte-ros2.c"
#undef hcs_tourner
#undef main

double faux_dernier_twist_vx = -999.0;
int faux_nb_twist = 0;

rcl_ret_t rcl_publish(const rcl_publisher_t *p, const void *msg, void *alloc) {
  (void)alloc;
  if (p == &hr_editeurs[0]) {
    const geometry_msgs__msg__Twist *t = msg;
    faux_dernier_twist_vx = t->linear.x;
    faux_nb_twist++;
  }
  return RCL_RET_OK;
}

int hcs_tourner(const HMicrologiciel *m) {
  (void)m;
  hr_tourne = false;

  // Attaque 1 : Image avec encoding.data == NULL et size > 0, data.data == NULL et size > 0.
  sensor_msgs__msg__Image img = {0};
  img.width = 4; img.height = 4; img.step = 12;
  img.encoding.size = 10; img.encoding.data = NULL;
  img.data.size = 100; img.data.data = NULL;
  hr_recu(&img, (void *)(intptr_t)0);

  // Attaque 2 : LaserScan avec ranges.data == NULL et size = 999999, angle_min = NAN.
  sensor_msgs__msg__LaserScan scan = {0};
  scan.angle_min = 0.0f / 0.0f;
  scan.ranges.size = 999999; scan.ranges.data = NULL;
  hr_recu(&scan, (void *)(intptr_t)1);

  // Attaque 3 : JointState avec name.data == NULL et size > 0.
  sensor_msgs__msg__JointState js = {0};
  js.name.size = 5; js.name.data = NULL;
  js.position.size = 5; js.position.data = NULL;
  hr_recu(&js, (void *)(intptr_t)2);

  // Attaque 4 : Passage en état d'urgence, puis publication Twist non nulle -> Twist doit être mis à zéro !
  *hc_micrologiciel.ros->publications[0].champs[0].variable = h_nombre(0.5);
  hc_ros_passer(1); // "urgence"
  hc_ros_publier(0);
  if (faux_nb_twist == 0 || faux_dernier_twist_vx != 0.0) {
    fprintf(stderr, "Twist non nul publié en urgence : %g\\n", faux_dernier_twist_vx);
    return 2;
  }

  // Cas sain voisin : retour en état normal (0) -> publication Twist 0.5 passe normalement.
  hc_ros_passer(0);
  hc_ros_publier(0);
  if (faux_dernier_twist_vx != 0.5) {
    fprintf(stderr, "Twist sain bloqué en état normal : %g\\n", faux_dernier_twist_vx);
    return 3;
  }
  return 0;
}

int main(void) {
  return hc_lancer(&hc_micrologiciel);
}
`);

      const srcsMaths = [...fichiers.keys()].filter((f) => f.startsWith('src/maths/') && f.endsWith('.c'));
      const resCompil = spawnSync(cc, [
        '-D_GNU_SOURCE',
        '-O1', '-g', '-fsanitize=address,undefined', '-fno-omit-frame-pointer', '-std=c11', '-pthread',
        '-DH_CARTE', '-DH_CARTE_ROS2',
        '-Isrc', '-I' + inc, '-include', join(inc, 'faux_sys.h'),
        '-o', 'harnais', 'harnais.c', 'src/programme.c', 'src/humalis.c', ...srcsMaths, '-lm',
      ], { cwd: dossier, encoding: 'utf8' });
      expect(resCompil.status, resCompil.stderr).toBe(0);

      const exec = spawnSync(join(dossier, 'harnais'), [], { cwd: dossier, encoding: 'utf8', env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0' } });
      expect(exec.status, exec.stderr).toBe(0);
    });

    // 2. Moteurs : NaN/Infinity jamais transmis à d.ctrl / hm_d->ctrl et hc_regler refuse Infinity.
    expect(MONDE_JS).toContain('Number.isFinite(u)');
    expect(MONDE_SIMULE_C).toContain('!isfinite(u)');
  }, 60_000);

  it('Suite Constat 8 : Twist passe en normal et batterie faible, zéro seulement en urgence (dès le passage, bloc, périodique, message déclaré, MuJoCo et programme sans urgence)', () => {
    const cc = process.env.CC || 'cc';
    expect(spawnSync(cc, ['--version'], { encoding: 'utf8' }).status).toBe(0);

    const entetesFaux = preparerFauxEnTetesRos;

    // 1. ROS 2 C sous ASan+UBSan : « batterie faible » passe (index 1), « urgence » (index 2) met à zéro dès le passage et sur chaque publication (Twist direct + message déclaré contenant un Twist), retour à « normal » repasse.
    dansDossierTemporaire((dossier) => {
      const source = `message ros "Commande" depuis "paquet_humalis/msg/Commande" :
    ordre : Twist
    actif : booleen

noeud "pilote" :
    variable ordre (Twist)
    variable paquet (Commande)

    publier ordre sur "/cmd_vel" toutes les 500 millisecondes
    publier paquet sur "/paquet" toutes les 500 millisecondes

    service "publier_bloc" :
        publier ordre sur "/cmd_vel"
        rendre "ok"

    service "batterie" :
        passer en etat "batterie faible"
        rendre "faible"

    service "arret_urgence" :
        passer en etat "urgence"
        rendre "arret"

    service "reprendre" :
        passer en etat "normal"
        rendre "normal"
`;
      const r = compiler(source);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      expect(verifierPourCarte(r.application!, 'pilote.humalis', false)).toEqual([]);
      const fichiers = genererMicrologiciel(r.application!, { nom: 'pilote', source: 'pilote.humalis', simulee: false });
      for (const [chemin, contenu] of fichiers) {
        mkdirSync(join(dossier, chemin, '..'), { recursive: true });
        writeFileSync(join(dossier, chemin), contenu);
      }

      const inc = join(dossier, 'faux-ros');
      entetesFaux(inc);
      writeFileSync(join(dossier, 'harnais.c'), `
#define main humalis_main
#define hcs_tourner hcs_tourner_origine
#include "src/carte-ros2.c"
#undef hcs_tourner
#undef main

static double derniere_twist_vx = -999.0;
static int nb_twist = 0;
static double dernier_paquet_vx = -999.0;
static bool dernier_paquet_actif = false;
static int nb_paquet = 0;

rcl_ret_t rcl_publish(const rcl_publisher_t *p, const void *msg, void *alloc) {
  (void)alloc;
  if (p == &hr_editeurs[0]) {
    const geometry_msgs__msg__Twist *t = msg;
    derniere_twist_vx = t->linear.x;
    nb_twist++;
  } else if (p == &hr_editeurs[1]) {
    const paquet_humalis__msg__Commande *c = msg;
    dernier_paquet_vx = c->ordre.linear.x;
    dernier_paquet_actif = c->actif;
    nb_paquet++;
  }
  return RCL_RET_OK;
}

static int index_etat(const char *nom) {
  for (int i = 0; i < hc_micrologiciel.ros->nombre_etats; i++) {
    if (strcmp(hc_micrologiciel.ros->etats[i], nom) == 0) return i;
  }
  return -1;
}

int hcs_tourner(const HMicrologiciel *m) {
  (void)m;
  hr_tourne = false;
  int e_normal = index_etat("normal");
  int e_faible = index_etat("batterie faible");
  int e_urgence = index_etat("urgence");
  if (e_normal != 0 || e_faible != 1 || e_urgence != 2) return 10;

  *hc_micrologiciel.ros->publications[0].champs[0].variable = h_nombre(0.5);
  *hc_micrologiciel.ros->publications[1].champs[0].variable = h_nombre(0.4);
  *hc_micrologiciel.ros->publications[1].champs[6].variable = h_booleen(true);

  // normal -> passe
  hc_ros_publier(0);
  hc_ros_publier(1);
  if (derniere_twist_vx != 0.5 || dernier_paquet_vx != 0.4 || !dernier_paquet_actif) return 11;

  // batterie faible (hors normal mais pas urgence) -> passe toujours
  hc_ros_passer(e_faible);
  hc_ros_publier(0);
  hc_ros_publier(1);
  if (derniere_twist_vx != 0.5) { fprintf(stderr, "Twist bloqué en batterie faible : %g\\n", derniere_twist_vx); return 12; }
  if (dernier_paquet_vx != 0.4) { fprintf(stderr, "Paquet Twist bloqué en batterie faible : %g\\n", dernier_paquet_vx); return 13; }

  // Passage en urgence : mise à zéro immédiate AVANT même la publication suivante
  int avant_t = nb_twist, avant_p = nb_paquet;
  hc_ros_passer(e_urgence);
  if (nb_twist <= avant_t || derniere_twist_vx != 0.0) { fprintf(stderr, "Twist non mis à zéro au passage en urgence (nb=%d->%d, vx=%g)\\n", avant_t, nb_twist, derniere_twist_vx); return 14; }
  if (nb_paquet <= avant_p || dernier_paquet_vx != 0.0 || !dernier_paquet_actif) { fprintf(stderr, "Paquet Twist non mis à zéro au passage en urgence (nb=%d->%d, vx=%g)\\n", avant_p, nb_paquet, dernier_paquet_vx); return 15; }

  // Publication suivante en urgence -> reste à zéro
  hc_ros_publier(0);
  hc_ros_publier(1);
  if (derniere_twist_vx != 0.0 || dernier_paquet_vx != 0.0) return 16;

  // Retour en normal -> passe de nouveau
  hc_ros_passer(e_normal);
  hc_ros_publier(0);
  hc_ros_publier(1);
  if (derniere_twist_vx != 0.5 || dernier_paquet_vx != 0.4) return 17;
  return 0;
}

int main(void) { return hc_lancer(&hc_micrologiciel); }
`);
      const srcsMaths = [...fichiers.keys()].filter((f) => f.startsWith('src/maths/') && f.endsWith('.c'));
      const resCompil = spawnSync(cc, [
        '-D_GNU_SOURCE',
        '-O1', '-g', '-fsanitize=address,undefined', '-fno-omit-frame-pointer', '-std=c11', '-pthread',
        '-DH_CARTE', '-DH_CARTE_ROS2',
        '-Isrc', '-I' + inc, '-include', join(inc, 'faux_sys.h'),
        '-o', 'harnais', 'harnais.c', 'src/programme.c', 'src/humalis.c', ...srcsMaths, '-lm',
      ], { cwd: dossier, encoding: 'utf8' });
      expect(resCompil.status, resCompil.stderr).toBe(0);
      const exec = spawnSync(join(dossier, 'harnais'), [], { cwd: dossier, encoding: 'utf8', env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0' } });
      expect(exec.status, exec.stderr).toBe(0);
    });

    // 2. Programme sans état « urgence » : aucun Twist n'est bloqué en « batterie faible ».
    dansDossierTemporaire((dossier) => {
      const source = `noeud "pilote" :
    variable ordre (Twist)
    publier ordre sur "/cmd_vel" toutes les 500 millisecondes
    service "batterie" :
        passer en etat "batterie faible"
        rendre "faible"
`;
      const r = compiler(source);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const fichiers = genererMicrologiciel(r.application!, { nom: 'pilote', source: 'pilote.humalis', simulee: false });
      for (const [chemin, contenu] of fichiers) {
        mkdirSync(join(dossier, chemin, '..'), { recursive: true });
        writeFileSync(join(dossier, chemin), contenu);
      }
      const inc = join(dossier, 'faux-ros');
      entetesFaux(inc);
      writeFileSync(join(dossier, 'harnais.c'), `
#define main humalis_main
#define hcs_tourner hcs_tourner_origine
#include "src/carte-ros2.c"
#undef hcs_tourner
#undef main

static double derniere_twist_vx = -999.0;
rcl_ret_t rcl_publish(const rcl_publisher_t *p, const void *msg, void *alloc) {
  (void)alloc;
  if (p == &hr_editeurs[0]) derniere_twist_vx = ((const geometry_msgs__msg__Twist *)msg)->linear.x;
  return RCL_RET_OK;
}
int hcs_tourner(const HMicrologiciel *m) {
  (void)m;
  hr_tourne = false;
  *hc_micrologiciel.ros->publications[0].champs[0].variable = h_nombre(0.5);
  hc_ros_passer(1); // "batterie faible", sans état "urgence" dans le programme
  hc_ros_publier(0);
  if (derniere_twist_vx != 0.5) { fprintf(stderr, "Twist bloqué sans état urgence : %g\\n", derniere_twist_vx); return 21; }
  return 0;
}
int main(void) { return hc_lancer(&hc_micrologiciel); }
`);
      const srcsMaths = [...fichiers.keys()].filter((f) => f.startsWith('src/maths/') && f.endsWith('.c'));
      const resCompil = spawnSync(cc, [
        '-D_GNU_SOURCE',
        '-O1', '-g', '-fsanitize=address,undefined', '-fno-omit-frame-pointer', '-std=c11', '-pthread',
        '-DH_CARTE', '-DH_CARTE_ROS2',
        '-Isrc', '-I' + inc, '-include', join(inc, 'faux_sys.h'),
        '-o', 'harnais', 'harnais.c', 'src/programme.c', 'src/humalis.c', ...srcsMaths, '-lm',
      ], { cwd: dossier, encoding: 'utf8' });
      expect(resCompil.status, resCompil.stderr).toBe(0);
      const exec = spawnSync(join(dossier, 'harnais'), [], { cwd: dossier, encoding: 'utf8', env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0' } });
      expect(exec.status, exec.stderr).toBe(0);
    });

    // 3. Carte simulée liée à MuJoCo (--monde) sous ASan+UBSan : « batterie faible » passe, passage en « urgence » met immédiatement à zéro, bloc/périodique/message déclaré suivent, retour à « normal » repasse.
    dansDossierTemporaire((dossier) => {
      const source = `message ros "Commande" depuis "paquet_humalis/msg/Commande" :
    ordre : Twist
    actif : booleen

noeud "pilote" :
    variable ordre (Twist)
    variable paquet (Commande)
    publier ordre sur "/cmd_vel" toutes les 100 millisecondes
    publier paquet sur "/paquet" toutes les 100 millisecondes

    service "avancer" :
        changer ordre.lineaire.x par 0,5 metres par seconde
        changer paquet.ordre.lineaire.x par 0,4 metres par seconde
        changer paquet.actif par vrai
        publier ordre sur "/cmd_vel"
        rendre "avance"

    service "batterie" :
        passer en etat "batterie faible"
        rendre "faible"

    service "arret_urgence" :
        passer en etat "urgence"
        rendre "arret"

    service "reprendre" :
        passer en etat "normal"
        rendre "ok"
`;
      const r = compiler(source);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const fichiers = genererMicrologiciel(r.application!, { nom: 'pilote', source: 'pilote.humalis', simulee: true });
      for (const [chemin, contenu] of fichiers) {
        mkdirSync(join(dossier, chemin, '..'), { recursive: true });
        writeFileSync(join(dossier, chemin), contenu);
      }
      const srcsMaths = [...fichiers.keys()].filter((f) => f.startsWith('maths/') && f.endsWith('.c'));
      const resCompil = spawnSync(cc, [
        '-D_GNU_SOURCE',
        '-O1', '-g', '-fsanitize=address,undefined', '-fno-omit-frame-pointer', '-std=c11', '-pthread',
        '-DH_CARTE', '-DH_CARTE_SIMULEE',
        '-o', 'simulee', 'programme.c', 'humalis.c', 'carte-simulee.c', ...srcsMaths, '-lm',
      ], { cwd: dossier, encoding: 'utf8' });
      expect(resCompil.status, resCompil.stderr).toBe(0);

      const commandes = [
        'E appel avancer',
        'T 20000',
        'E appel batterie',
        'T 120000',
        'E appel arret_urgence',
        'T 130000',
        'E appel avancer',
        'T 220000',
        'E appel reprendre',
        'T 320000',
        'Q',
        '',
      ].join('\n');
      const exec = spawnSync(join(dossier, 'simulee'), ['--monde'], {
        cwd: dossier,
        input: commandes,
        encoding: 'utf8',
        env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0' },
      });
      expect(exec.status, exec.stderr).toBe(0);
      const lignes = exec.stdout.split('\n');
      const idxBatterie = lignes.findIndex((l) => l === 'X batterie faible');
      const idxUrgence = lignes.findIndex((l) => l === 'X urgence');
      const idxNormal = lignes.findIndex((l, i) => i > idxUrgence && l === 'X normal');
      expect(idxBatterie).toBeGreaterThan(-1);
      expect(idxUrgence).toBeGreaterThan(idxBatterie);
      expect(idxNormal).toBeGreaterThan(idxUrgence);

      // En « batterie faible », avant « urgence » : Twist 0,5 et paquet.ordre 0,4 passent.
      const enBatterie = lignes.slice(idxBatterie, idxUrgence);
      expect(enBatterie.some((l) => l.startsWith('P /cmd_vel recoit') && l.includes('lineaire.x 0,5'))).toBe(true);
      expect(enBatterie.some((l) => l.startsWith('P /paquet recoit') && l.includes('ordre.lineaire.x 0,4'))).toBe(true);

      // Dès le passage en « urgence » (avant le premier tour périodique suivant à 200 ms) : mise à zéro immédiate.
      const enUrgence = lignes.slice(idxUrgence, idxNormal);
      expect(enUrgence.some((l) => l.startsWith('P /cmd_vel recoit') && l.includes('lineaire.x 0,'))).toBe(true);
      expect(enUrgence.some((l) => l.startsWith('P /paquet recoit') && l.includes('ordre.lineaire.x 0,'))).toBe(true);
      expect(enUrgence.some((l) => l.includes('lineaire.x 0,5') || l.includes('ordre.lineaire.x 0,4'))).toBe(false);

      // Retour à « normal » : Twist 0,5 et paquet.ordre 0,4 repassent.
      const apresNormal = lignes.slice(idxNormal);
      expect(apresNormal.some((l) => l.startsWith('P /cmd_vel recoit') && l.includes('lineaire.x 0,5'))).toBe(true);
      expect(apresNormal.some((l) => l.startsWith('P /paquet recoit') && l.includes('ordre.lineaire.x 0,4'))).toBe(true);
    });

    // 4. Pont micro-ROS (ESP32) : embarque bien hc_ros_en_urgence et les mêmes adaptateurs rclc/hcs_ros_publier_champs.
    const rEsp = compiler(`noeud "base" :
    variable ordre (Twist)
    publier ordre sur "/cmd_vel" toutes les 100 millisecondes
    service "batterie" :
        passer en etat "batterie faible"
        rendre "faible"
    service "arret" :
        passer en etat "urgence"
        rendre "arret"

micrologiciel pour "esp32-s3" :
    afficher "ok"
`);
    expect(rEsp.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fEsp = genererMicrologiciel(rEsp.application!, { nom: 'base', source: 'base.humalis', simulee: false });
    expect(fEsp.get('main/humalis.c')).toContain('hc_ros_en_urgence');
    expect(fEsp.get('main/humalis.c')).not.toContain('hc_ros_etat_numero() != 0 && strcmp(x->message, "Twist")');
  }, 120_000);

  it('Constat 9 : la mémoire WebAssembly d’un programme simulé est bornée (-sMAXIMUM_MEMORY=256MB)', async () => {
    const emsdk = process.env.EMSDK;
    expect(Boolean(emsdk && existsSync(join(emsdk, 'emsdk_env.sh')))).toBe(true);
    await dansDossierTemporaireAsync(async (dossier) => {
      const source = `noeud "borne" :\n    variable ordre (Twist)\n    publier ordre sur "/cmd_vel" toutes les 50 millisecondes\n`;
      const chemin = join(dossier, 'borne.humalis');
      writeFileSync(chemin, source);
      const r = compiler(source);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const cacheEm = join(tmpdir(), 'humalis-revue-em-cache');
      mkdirSync(cacheEm, { recursive: true });
      const fait = construireProgrammeWasm({ chemin, application: r.application! }, join(dossier, 'wasm'), emsdk!, cacheEm);
      expect(fait.erreur).toBeUndefined();
      expect(fait.module).toBeDefined();
      const { default: fabrique } = await import(pathToFileURL(fait.module!).href);
      const m = await fabrique({ locateFile: (f: string) => join(dossier, 'wasm', f), noInitialRun: true });
      expect(m).toBeDefined();
      // Lire la section mémoire (id 5) du binaire .wasm : flags=1 (maximum présent) et max <= 2048 pages (128 Mio).
      const wasm = readFileSync(join(dossier, 'wasm', 'borne.wasm'));
      let pos = 8;
      let maxPages: number | undefined;
      while (pos < wasm.length) {
        const id = wasm[pos++]!;
        let len = 0, shift = 0;
        for (;;) { const b = wasm[pos++]!; len |= (b & 0x7f) << shift; if (!(b & 0x80)) break; shift += 7; }
        const fin = pos + len;
        if (id === 5) {
          pos++; // count
          const flags = wasm[pos++]!;
          while (wasm[pos++]! & 0x80) {} // initial
          if (flags & 1) {
            let max = 0, s = 0;
            for (;;) { const b = wasm[pos++]!; max |= (b & 0x7f) << s; if (!(b & 0x80)) break; s += 7; }
            maxPages = max;
          }
          break;
        }
        pos = fin;
      }
      expect(maxPages, 'la mémoire WASM doit avoir un maximum explicite <= 4096 pages (256 Mio)').toBeDefined();
      expect(maxPages!).toBeLessThanOrEqual(4096);
    });
  }, 120_000);
});
