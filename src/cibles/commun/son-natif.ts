/**
 * Le son 3D des jeux sur Apple et Android (niveau 5G, phrases 51 et 52) : miniaudio 0.11.25 (licence MIT-0 ou
 * domaine public, au choix), son nœud de réverbération (extras/nodes/ma_reverb_node, verblib, MIT-0 ou domaine
 * public), et notre couche C (`son_humalis.h` et `.c`) que Swift appelle directement et Kotlin par JNI.
 *
 * Les sources sont téléchargées une fois (l'archive de l'étiquette 0.11.25 sur GitHub, vérifiée par son empreinte
 * SHA-256), gardées dans le cache de Humalis (HUMALIS_CACHE, sinon le dossier des caches de l'utilisateur), puis
 * recopiées dans le projet produit, comme Jolt (physique-natif.ts).
 *
 * Partage des rôles : miniaudio décode, mélange et place chaque source dans l'espace (direction, panoramique) ;
 * son atténuation et son Doppler sont coupés, car le gain selon la distance, le Doppler, l'occlusion et l'acoustique
 * viennent des formules communes (son3d.ts), les mêmes sur le web.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { join } from 'node:path';

export const VERSION_MINIAUDIO = '0.11.25';
const ADRESSE_MINIAUDIO = `https://github.com/mackron/miniaudio/archive/refs/tags/${VERSION_MINIAUDIO}.tar.gz`;
/** L'empreinte SHA-256 de l'archive de l'étiquette, vérifiée à chaque téléchargement. */
export const EMPREINTE_MINIAUDIO = 'b900edcffe979816e2560a0580b9b1216d674b4f17fbadeca8f777a7f8ab0274';

/** Les fichiers recopiés, par chemin relatif dans l'archive : l'en-tête, la réverbération et la licence. */
const FICHIERS_MINIAUDIO = ['miniaudio.h', 'LICENSE', 'extras/nodes/ma_reverb_node/ma_reverb_node.h', 'extras/nodes/ma_reverb_node/ma_reverb_node.c', 'extras/nodes/ma_reverb_node/verblib.h'];

function dossierCache(): string {
  if (process.env.HUMALIS_CACHE) return process.env.HUMALIS_CACHE;
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Caches', 'humalis');
  if (platform() === 'win32') return join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'humalis');
  return join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'humalis');
}

function empreinte(fichier: string): string {
  return createHash('sha256').update(readFileSync(fichier)).digest('hex');
}

/**
 * Les sources de miniaudio recopiées dans le projet produit, par chemin relatif (« miniaudio/miniaudio.h »,
 * « miniaudio/extras/nodes/ma_reverb_node/verblib.h »…) : le nœud de réverbération inclut « ../../../miniaudio.h ».
 */
export function sourcesDeMiniaudio(dire: (message: string) => void = () => {}): Map<string, string> {
  const parent = join(dossierCache(), 'miniaudio');
  const dossier = join(parent, `miniaudio-${VERSION_MINIAUDIO}`);
  if (!FICHIERS_MINIAUDIO.every((f) => existsSync(join(dossier, f)))) {
    mkdirSync(parent, { recursive: true });
    const archive = join(parent, `miniaudio-${VERSION_MINIAUDIO}.tar.gz`);
    if (!existsSync(archive) || empreinte(archive) !== EMPREINTE_MINIAUDIO) {
      dire(`Téléchargement de miniaudio ${VERSION_MINIAUDIO} (le son 3d, licence MIT-0), une seule fois…`);
      try {
        execFileSync('curl', ['-sSfL', '-o', archive, ADRESSE_MINIAUDIO], { stdio: ['ignore', 'ignore', 'pipe'] });
      } catch {
        throw new Error(`miniaudio ${VERSION_MINIAUDIO} (le son 3d) n'a pas pu être téléchargé depuis ${ADRESSE_MINIAUDIO} : vérifiez la connexion, puis recompilez.`);
      }
      if (empreinte(archive) !== EMPREINTE_MINIAUDIO) {
        rmSync(archive, { force: true });
        throw new Error(`l'archive de miniaudio ${VERSION_MINIAUDIO} téléchargée n'a pas l'empreinte attendue : elle a été écartée.`);
      }
    }
    execFileSync('tar', ['-xzf', archive, '-C', parent, ...FICHIERS_MINIAUDIO.map((f) => `miniaudio-${VERSION_MINIAUDIO}/${f}`)], { stdio: 'ignore' });
  }
  return new Map(FICHIERS_MINIAUDIO.map((f) => [`miniaudio/${f}`, readFileSync(join(dossier, f), 'utf8')]));
}

/** Vrai si le programme a du son 3d : une source de scène, une acoustique, ou un son « depuis » une fiche. */
export function emploieLeSon3d(application: unknown): boolean {
  const texte = JSON.stringify((application as { ecrans?: unknown }).ecrans ?? application);
  return /"genre":"(son|acoustique)"/.test(texte) || /"type":"son","operation":"son"[^}]*"depuis":/.test(texte);
}

/** L'en-tête C : ce que Swift (par le module du paquet) et le JNI d'Android appellent. */
export const SON_H = `// Produit par Humalis : le son 3d des jeux (miniaudio ${VERSION_MINIAUDIO}, licence MIT-0), vu depuis C.
#ifndef SON_HUMALIS_H
#define SON_HUMALIS_H
#ifdef __cplusplus
extern "C" {
#endif

/** Ouvre le moteur (une seule fois ; les appels suivants ne font rien) : 1 si le son marche, 0 sinon. */
int hs_ouvrir(void);
/** Ferme le moteur et libère toutes les sources. */
void hs_fermer(void);
/** Met le son en pause (1) ou le reprend (0) : l'application passe en arrière-plan, ou revient. */
void hs_pause(int enPause);
/** Un fichier son (.wav ou .mp3) donné en octets, copiés, sous un nom : 1 s'il est gardé. */
int hs_donnees(const char *nom, const void *octets, int taille);
/** Vrai (1) si ce nom a déjà ses octets. */
int hs_connu(const char *nom);
/** L'auditeur : la caméra, sa place et la direction où elle regarde ; le haut est +y. */
void hs_ecouteur(double x, double y, double z, double ax, double ay, double az);
/** Une source qui joue en boucle (« son "…" … en boucle ») : son numéro (0 ou plus), ou -1. */
int hs_source(const char *nom);
/** Les réglages d'une source pour ce pas : place, gain (0 à 1), hauteur (Doppler, 1 inchangée), coupure (Hz). */
void hs_regler(int source, double x, double y, double z, double gain, double hauteur, double coupure);
/** Arrête une source avec un fondu (en secondes), puis la libère. */
void hs_arreter(int source, double fondu);
/** Un son ponctuel (« jouer le son "…" depuis … »), placé, joué une fois. */
void hs_ponctuel(const char *nom, double x, double y, double z, double gain, double coupure);
/** L'acoustique du lieu : la durée de la réverbération (en secondes) et la part du son qui y passe (0 à 0,7). */
void hs_acoustique(double duree, double humide);

#ifdef __cplusplus
}
#endif
#endif
`;

/**
 * La couche C sur miniaudio. Sur Apple elle est compilée en Objective-C (son_humalis.m) : miniaudio le demande sur
 * iOS pour la session audio. Chaque voix : le son → un passe-bas (occlusion) → un séparateur, dont la première
 * sortie va droit aux haut-parleurs et la seconde, réglée par la part « humide », à la réverbération partagée.
 */
export const SON_C = String.raw`// Produit par Humalis : le son 3d des jeux, sur miniaudio (licence MIT-0 ou domaine public).
#define MINIAUDIO_IMPLEMENTATION
#define MA_NO_ENCODING
#define MA_NO_GENERATION
/* Les remarques du compilateur sur le code de miniaudio lui-même ne concernent pas l'application. */
#if defined(__clang__)
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wshorten-64-to-32"
#endif
#include "miniaudio/miniaudio.h"
#include "miniaudio/extras/nodes/ma_reverb_node/ma_reverb_node.c"
#if defined(__clang__)
#pragma clang diagnostic pop
#endif
#include "son_humalis.h"

#include <math.h>
#include <stdlib.h>
#include <string.h>

#define HS_VOIX 64
#define HS_NOMS 64

typedef struct {
  int occupee;      /* 0 libre, 1 en marche */
  int boucle;       /* 1 : source de la scène ; 0 : son ponctuel */
  int arret;        /* 1 : s'éteint (fondu), libérée quand le son s'est tu */
  ma_sound son;
  ma_lpf_node passeBas;
  ma_splitter_node separateur;
  double coupure;
} HSVoix;

typedef struct {
  char nom[256];
  void *octets;
} HSNom;

static ma_engine moteur;
static ma_context contexte;
static ma_reverb_node reverb;
static ma_mutex verrou;
static int ouvert = 0;
static int enEchec = 0;
static HSVoix voix[HS_VOIX];
static HSNom noms[HS_NOMS];
static double humideActuel = 0.0;

static ma_uint32 canaux(void) { return ma_engine_get_channels(&moteur); }
static ma_uint32 frequence(void) { return ma_engine_get_sample_rate(&moteur); }
static float borne(double v, double a, double b) {
  if (isnan(v)) return (float)a;
  return (float)(v < a ? a : (v > b ? b : v));
}
static float fini(double v) { return isfinite(v) ? (float)v : 0.0f; }

static void liberer(HSVoix *v) {
  if (!v->occupee) return;
  ma_sound_uninit(&v->son);
  ma_lpf_node_uninit(&v->passeBas, NULL);
  ma_splitter_node_uninit(&v->separateur, NULL);
  v->occupee = 0;
}

/** Libère les voix qui se sont tues (un son ponctuel fini, une source éteinte après son fondu). */
static void nettoyer(void) {
  int i;
  for (i = 0; i < HS_VOIX; i++) {
    HSVoix *v = &voix[i];
    if (!v->occupee) continue;
    if ((v->arret || !v->boucle) && !ma_sound_is_playing(&v->son)) liberer(v);
  }
}

int hs_ouvrir(void) {
  ma_engine_config reglages;
  ma_context_config cc;
  ma_reverb_node_config cr;
  if (ouvert) return 1;
  if (enEchec) return 0;
  if (ma_mutex_init(&verrou) != MA_SUCCESS) { enEchec = 1; return 0; }
  /* Sur iPhone, miniaudio passerait la session en « lecture et enregistrement » (le micro) : il garde celle de
     l'application, réglée en « ambiance » avant l'ouverture. Ailleurs, ce réglage n'a pas d'effet. */
  cc = ma_context_config_init();
  cc.coreaudio.sessionCategory = ma_ios_session_category_none;
  if (ma_context_init(NULL, 0, &cc, &contexte) != MA_SUCCESS) { ma_mutex_uninit(&verrou); enEchec = 1; return 0; }
  reglages = ma_engine_config_init();
  reglages.pContext = &contexte;
  if (ma_engine_init(&reglages, &moteur) != MA_SUCCESS) { ma_context_uninit(&contexte); ma_mutex_uninit(&verrou); enEchec = 1; return 0; }
  memset(voix, 0, sizeof(voix));
  memset(noms, 0, sizeof(noms));
  /* La réverbération partagée : seule sa part « humide » sort (chaque voix y envoie ce que l'acoustique demande). */
  cr = ma_reverb_node_config_init(canaux() > 2 ? 2 : canaux(), frequence());
  cr.dryVolume = 0.0f;
  cr.wetVolume = 1.0f / 3.0f;
  cr.roomSize = 0.0f;
  cr.damping = 0.5f;
  if (canaux() <= 2 && ma_reverb_node_init(ma_engine_get_node_graph(&moteur), &cr, NULL, &reverb) == MA_SUCCESS) {
    ma_node_attach_output_bus(&reverb, 0, ma_engine_get_endpoint(&moteur), 0);
  } else {
    memset(&reverb, 0, sizeof(reverb));
  }
  /* Le haut du monde est +y, comme les scènes 3d de Humalis. */
  ma_engine_listener_set_world_up(&moteur, 0, 0.0f, 1.0f, 0.0f);
  ouvert = 1;
  return 1;
}

void hs_fermer(void) {
  int i;
  if (!ouvert) return;
  ma_mutex_lock(&verrou);
  for (i = 0; i < HS_VOIX; i++) liberer(&voix[i]);
  if (reverb.baseNode.vtable != NULL) ma_reverb_node_uninit(&reverb, NULL);
  ma_engine_uninit(&moteur);
  ma_context_uninit(&contexte);
  for (i = 0; i < HS_NOMS; i++) {
    if (noms[i].octets) free(noms[i].octets);
    noms[i].octets = NULL;
    noms[i].nom[0] = 0;
  }
  ouvert = 0;
  ma_mutex_unlock(&verrou);
  ma_mutex_uninit(&verrou);
}

void hs_pause(int enPause) {
  if (!ouvert) return;
  if (enPause) ma_engine_stop(&moteur);
  else ma_engine_start(&moteur);
}

int hs_connu(const char *nom) {
  int i;
  if (!ouvert || !nom) return 0;
  for (i = 0; i < HS_NOMS; i++) if (noms[i].octets && strcmp(noms[i].nom, nom) == 0) return 1;
  return 0;
}

int hs_donnees(const char *nom, const void *octets, int taille) {
  int i;
  void *copie;
  if (!ouvert || !nom || !octets || taille <= 0 || strlen(nom) >= sizeof(noms[0].nom)) return 0;
  if (hs_connu(nom)) return 1;
  for (i = 0; i < HS_NOMS; i++) if (!noms[i].octets) break;
  if (i == HS_NOMS) return 0;
  copie = malloc((size_t)taille);
  if (!copie) return 0;
  memcpy(copie, octets, (size_t)taille);
  if (ma_resource_manager_register_encoded_data(ma_engine_get_resource_manager(&moteur), nom, copie, (size_t)taille) != MA_SUCCESS) {
    free(copie);
    return 0;
  }
  noms[i].octets = copie;
  strcpy(noms[i].nom, nom);
  return 1;
}

void hs_ecouteur(double x, double y, double z, double ax, double ay, double az) {
  if (!ouvert) return;
  if (isfinite(x) && isfinite(y) && isfinite(z)) ma_engine_listener_set_position(&moteur, 0, (float)x, (float)y, (float)z);
  if (isfinite(ax) && isfinite(ay) && isfinite(az) && fabs(ax) + fabs(ay) + fabs(az) > 1e-9) {
    ma_engine_listener_set_direction(&moteur, 0, (float)ax, (float)ay, (float)az);
  }
}

/** Une voix neuve : le son, son passe-bas, son séparateur (haut-parleurs + réverbération). -1 si rien n'est libre. */
static int nouvelleVoix(const char *nom, int boucle) {
  int i;
  HSVoix *v;
  ma_lpf_node_config cl;
  ma_splitter_node_config cs;
  ma_node_graph *graphe = ma_engine_get_node_graph(&moteur);
  nettoyer();
  for (i = 0; i < HS_VOIX; i++) if (!voix[i].occupee) break;
  if (i == HS_VOIX) return -1;
  v = &voix[i];
  memset(v, 0, sizeof(*v));
  cl = ma_lpf_node_config_init(canaux(), frequence(), 20000.0, 2);
  if (ma_lpf_node_init(graphe, &cl, NULL, &v->passeBas) != MA_SUCCESS) return -1;
  cs = ma_splitter_node_config_init(canaux());
  if (ma_splitter_node_init(graphe, &cs, NULL, &v->separateur) != MA_SUCCESS) { ma_lpf_node_uninit(&v->passeBas, NULL); return -1; }
  if (ma_sound_init_from_file(&moteur, nom, MA_SOUND_FLAG_DECODE, NULL, NULL, &v->son) != MA_SUCCESS) {
    ma_splitter_node_uninit(&v->separateur, NULL);
    ma_lpf_node_uninit(&v->passeBas, NULL);
    return -1;
  }
  /* miniaudio place le son (direction) ; la baisse avec la distance et le Doppler viennent des formules communes. */
  ma_sound_set_spatialization_enabled(&v->son, MA_TRUE);
  ma_sound_set_positioning(&v->son, ma_positioning_absolute);
  ma_sound_set_attenuation_model(&v->son, ma_attenuation_model_none);
  ma_sound_set_doppler_factor(&v->son, 0.0f);
  ma_sound_set_looping(&v->son, boucle ? MA_TRUE : MA_FALSE);
  ma_node_attach_output_bus(&v->son, 0, &v->passeBas, 0);
  ma_node_attach_output_bus(&v->passeBas, 0, &v->separateur, 0);
  ma_node_attach_output_bus(&v->separateur, 0, ma_engine_get_endpoint(&moteur), 0);
  if (reverb.baseNode.vtable != NULL) ma_node_attach_output_bus(&v->separateur, 1, &reverb, 0);
  ma_node_set_output_bus_volume(&v->separateur, 1, (float)humideActuel);
  v->occupee = 1;
  v->boucle = boucle;
  v->coupure = 20000.0;
  return i;
}

static void reglerCoupure(HSVoix *v, double coupure) {
  ma_lpf_config c;
  double voulu = borne(coupure, 200.0, frequence() * 0.45);
  if (fabs(voulu - v->coupure) < v->coupure * 0.02) return;
  c = ma_lpf_config_init(ma_format_f32, canaux(), frequence(), voulu, 2);
  if (ma_lpf_node_reinit(&c, &v->passeBas) == MA_SUCCESS) v->coupure = voulu;
}

int hs_source(const char *nom) {
  int i;
  if (!ouvert || !hs_connu(nom)) return -1;
  ma_mutex_lock(&verrou);
  i = nouvelleVoix(nom, 1);
  if (i >= 0) {
    ma_sound_set_volume(&voix[i].son, 0.0f);
    /* Un fondu d'entrée de 50 ms : pas de claquement quand la ligne apparaît. */
    ma_sound_set_fade_in_milliseconds(&voix[i].son, 0.0f, 1.0f, 50);
    ma_sound_start(&voix[i].son);
  }
  ma_mutex_unlock(&verrou);
  return i;
}

void hs_regler(int source, double x, double y, double z, double gain, double hauteur, double coupure) {
  HSVoix *v;
  if (!ouvert || source < 0 || source >= HS_VOIX) return;
  ma_mutex_lock(&verrou);
  v = &voix[source];
  if (v->occupee && !v->arret) {
    ma_sound_set_position(&v->son, fini(x), fini(y), fini(z));
    ma_sound_set_volume(&v->son, borne(gain, 0.0, 1.0));
    ma_sound_set_pitch(&v->son, borne(hauteur, 0.5, 2.0));
    reglerCoupure(v, coupure);
  }
  ma_mutex_unlock(&verrou);
}

void hs_arreter(int source, double fondu) {
  HSVoix *v;
  if (!ouvert || source < 0 || source >= HS_VOIX) return;
  ma_mutex_lock(&verrou);
  v = &voix[source];
  if (v->occupee && !v->arret) {
    v->arret = 1;
    ma_sound_stop_with_fade_in_milliseconds(&v->son, (ma_uint64)(borne(fondu, 0.0, 10.0) * 1000.0));
  }
  ma_mutex_unlock(&verrou);
}

void hs_ponctuel(const char *nom, double x, double y, double z, double gain, double coupure) {
  int i;
  if (!ouvert || !hs_connu(nom)) return;
  ma_mutex_lock(&verrou);
  i = nouvelleVoix(nom, 0);
  if (i >= 0) {
    ma_sound_set_position(&voix[i].son, fini(x), fini(y), fini(z));
    ma_sound_set_volume(&voix[i].son, borne(gain, 0.0, 1.0));
    reglerCoupure(&voix[i], coupure);
    ma_sound_start(&voix[i].son);
  }
  ma_mutex_unlock(&verrou);
}

void hs_acoustique(double duree, double humide) {
  int i;
  if (!ouvert) return;
  ma_mutex_lock(&verrou);
  humideActuel = borne(humide, 0.0, 1.0);
  if (reverb.baseNode.vtable != NULL) {
    /* Freeverb : la taille de la pièce règle la longueur de la traîne (0,5 s à 6 s environ). */
    verblib_set_room_size(&reverb.reverb, borne((duree - 0.4) / 5.6, 0.0, 1.0));
  }
  for (i = 0; i < HS_VOIX; i++) if (voix[i].occupee) ma_node_set_output_bus_volume(&voix[i].separateur, 1, (float)humideActuel);
  ma_mutex_unlock(&verrou);
}
`;

/** Le lien JNI d'Android : la classe Kotlin SonNatif (son chemin remplace CLASSE_SON_HUMALIS). */
export const SON_JNI_C = String.raw`// Produit par Humalis : le son 3d des jeux, vu depuis Kotlin (JNI).
#include <stddef.h>
#include <jni.h>
#include "son_humalis.h"

static jboolean ouvrir(JNIEnv *env, jclass c) { (void)env; (void)c; return hs_ouvrir() ? JNI_TRUE : JNI_FALSE; }
static void fermer(JNIEnv *env, jclass c) { (void)env; (void)c; hs_fermer(); }
static void mettreEnPause(JNIEnv *env, jclass c, jboolean p) { (void)env; (void)c; hs_pause(p ? 1 : 0); }
static jboolean connu(JNIEnv *env, jclass c, jstring nom) {
  const char *n;
  int r;
  (void)c;
  if (!nom) return JNI_FALSE;
  n = (*env)->GetStringUTFChars(env, nom, NULL);
  if (!n) return JNI_FALSE;
  r = hs_connu(n);
  (*env)->ReleaseStringUTFChars(env, nom, n);
  return r ? JNI_TRUE : JNI_FALSE;
}
static jboolean donnees(JNIEnv *env, jclass c, jstring nom, jbyteArray octets) {
  const char *n;
  jsize taille;
  jbyte *o;
  int r;
  (void)c;
  if (!nom || !octets) return JNI_FALSE;
  taille = (*env)->GetArrayLength(env, octets);
  if (taille <= 0) return JNI_FALSE;
  n = (*env)->GetStringUTFChars(env, nom, NULL);
  if (!n) return JNI_FALSE;
  o = (*env)->GetByteArrayElements(env, octets, NULL);
  if (!o) {
    (*env)->ReleaseStringUTFChars(env, nom, n);
    return JNI_FALSE;
  }
  r = hs_donnees(n, o, (int)taille);
  (*env)->ReleaseByteArrayElements(env, octets, o, JNI_ABORT);
  (*env)->ReleaseStringUTFChars(env, nom, n);
  return r ? JNI_TRUE : JNI_FALSE;
}
static void ecouteur(JNIEnv *env, jclass c, jdouble x, jdouble y, jdouble z, jdouble ax, jdouble ay, jdouble az) { (void)env; (void)c; hs_ecouteur(x, y, z, ax, ay, az); }
static jint source(JNIEnv *env, jclass c, jstring nom) {
  const char *n;
  int r;
  (void)c;
  if (!nom) return -1;
  n = (*env)->GetStringUTFChars(env, nom, NULL);
  if (!n) return -1;
  r = hs_source(n);
  (*env)->ReleaseStringUTFChars(env, nom, n);
  return (jint)r;
}
static void regler(JNIEnv *env, jclass c, jint s, jdouble x, jdouble y, jdouble z, jdouble g, jdouble h, jdouble k) { (void)env; (void)c; hs_regler((int)s, x, y, z, g, h, k); }
static void arreter(JNIEnv *env, jclass c, jint s, jdouble f) { (void)env; (void)c; hs_arreter((int)s, f); }
static void ponctuel(JNIEnv *env, jclass c, jstring nom, jdouble x, jdouble y, jdouble z, jdouble g, jdouble k) {
  const char *n;
  (void)c;
  if (!nom) return;
  n = (*env)->GetStringUTFChars(env, nom, NULL);
  if (!n) return;
  hs_ponctuel(n, x, y, z, g, k);
  (*env)->ReleaseStringUTFChars(env, nom, n);
}
static void acoustique(JNIEnv *env, jclass c, jdouble d, jdouble h) { (void)env; (void)c; hs_acoustique(d, h); }

static const JNINativeMethod METHODES[] = {
    {"ouvrir", "()Z", (void *)ouvrir},
    {"fermer", "()V", (void *)fermer},
    {"pause", "(Z)V", (void *)mettreEnPause},
    {"connu", "(Ljava/lang/String;)Z", (void *)connu},
    {"donnees", "(Ljava/lang/String;[B)Z", (void *)donnees},
    {"ecouteur", "(DDDDDD)V", (void *)ecouteur},
    {"source", "(Ljava/lang/String;)I", (void *)source},
    {"regler", "(IDDDDDD)V", (void *)regler},
    {"arreter", "(ID)V", (void *)arreter},
    {"ponctuel", "(Ljava/lang/String;DDDDD)V", (void *)ponctuel},
    {"acoustique", "(DD)V", (void *)acoustique},
};

JNIEXPORT jint JNI_OnLoad(JavaVM *vm, void *reserve) {
  JNIEnv *env = NULL;
  jclass classe;
  (void)reserve;
  if ((*vm)->GetEnv(vm, (void **)&env, JNI_VERSION_1_6) != JNI_OK) return JNI_ERR;
  classe = (*env)->FindClass(env, "CLASSE_SON_HUMALIS");
  if (!classe || (*env)->RegisterNatives(env, classe, METHODES, (jint)(sizeof(METHODES) / sizeof(METHODES[0]))) != 0) return JNI_ERR;
  return JNI_VERSION_1_6;
}
`;

/** Le CMakeLists.txt d'Android pour le son : miniaudio et sa couche C, en une bibliothèque partagée « sonhumalis ». */
export const CMAKE_SON_ANDROID = `# Produit par Humalis : le son 3d (miniaudio ${VERSION_MINIAUDIO}, licence MIT-0) et sa couche C, compilés pour Android.
cmake_minimum_required(VERSION 3.22.1)
project(sonhumalis C)
add_library(sonhumalis SHARED son_humalis.c son_jni.c)
target_include_directories(sonhumalis PRIVATE \${CMAKE_CURRENT_SOURCE_DIR})
target_compile_options(sonhumalis PRIVATE -O2)
target_compile_definitions(sonhumalis PRIVATE NDEBUG)
target_link_libraries(sonhumalis log m dl)
`;

/**
 * La section « Logiciels inclus » du LISEZMOI produit quand une scène a du son 3d : miniaudio et sa licence, et sur
 * Windows les paquets qui l'apportent déjà compilé. `paquets` : les paquets NuGet, avec leur version exacte.
 */
export function lisezmoiSon3d(comment: string, paquets: readonly { nom: string; version: string; licence: string }[] = []): string {
  return `
## Logiciels inclus : le son 3d

- miniaudio ${VERSION_MINIAUDIO} (https://miniaud.io), au choix dans le domaine public ou sous licence MIT-0 : ${comment}
${paquets.map((p) => `- ${p.nom} ${p.version}, licence ${p.licence}, version exacte épinglée dans le projet.\n`).join('')}`;
}
