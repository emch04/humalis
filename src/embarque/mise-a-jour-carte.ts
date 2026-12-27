/**
 * La mise à jour hybride sur la carte (format HMUP, voir signature.ts) : le C commun à la carte ESP32 et à la carte
 * simulée, et la vérification ML-DSA-65 par mldsa-native.
 *
 * - mldsa-native 2.1.0 (vérifié formellement ; licence Apache-2.0, ISC ou MIT, au choix) : l'archive de l'étiquette
 *   sur GitHub, vérifiée par son empreinte SHA-256, gardée dans le cache de Humalis puis recopiée dans le projet produit
 *   avec sa licence, comme miniaudio et Jolt. Seul le C portable est copié (ni assembleur ni moteur natif). La PSA
 *   d'ESP-IDF 6.1 n'expose pas encore ML-DSA (son pilote « pqcp » est expérimental et ne fait que ML-DSA-87).
 * - La carte vérifie ML-DSA en flux, sans garder le micrologiciel en mémoire : le « mu externe » de FIPS 204
 *   (mu = SHAKE256(SHAKE256(clé, 64) ‖ 0 ‖ longueur du contexte ‖ contexte ‖ message, 64)), calculé morceau par morceau
 *   pendant le téléchargement, puis la vérification de mldsa-native sur ce mu. C'est exactement ML-DSA pur : la signature
 *   posée par node:crypto (OpenSSL) sur le message entier tient.
 * - Ses grandes structures vont sur le tas (MLD_CONFIG_REDUCE_RAM, environ 10 ko), pas sur la pile de la tâche.
 *
 * Écrit avec String.raw : le C s'écrit tel quel.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { join } from 'node:path';

export const VERSION_MLDSA_NATIVE = '2.1.0';
const ADRESSE_MLDSA_NATIVE = `https://github.com/pq-code-package/mldsa-native/archive/refs/tags/v${VERSION_MLDSA_NATIVE}.tar.gz`;
/** L'empreinte SHA-256 de l'archive de l'étiquette v2.1.0, vérifiée à chaque téléchargement. */
export const EMPREINTE_MLDSA_NATIVE = '6983c47f9df878dc327d09bf512ccbf092b8077f8dcde8c7c4c43935f5220a5f';

function dossierCache(): string {
  if (process.env.HUMALIS_CACHE) return process.env.HUMALIS_CACHE;
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Caches', 'humalis');
  if (platform() === 'win32') return join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'humalis');
  return join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'humalis');
}

const empreinte = (fichier: string): string => createHash('sha256').update(readFileSync(fichier)).digest('hex');

/** Les fichiers recopiés : la licence, l'unité de compilation unique et le C portable (src/ et src/fips202/). */
function fichiersRecopies(dossier: string): string[] {
  const dans = (sous: string, motif: RegExp) => readdirSync(join(dossier, sous)).filter((f) => motif.test(f)).sort().map((f) => `${sous}/${f}`);
  return ['LICENSE', 'mldsa/mldsa_native.c', 'mldsa/mldsa_native.h', ...dans('mldsa/src', /\.(c|h|inc)$/), ...dans('mldsa/src/fips202', /\.(c|h)$/)];
}

/**
 * Les sources de mldsa-native recopiées dans le projet produit, par chemin relatif (« mldsa-native/LICENSE »,
 * « mldsa-native/mldsa/mldsa_native.c »…). Téléchargées une seule fois.
 */
export function sourcesDeMldsaNative(dire: (message: string) => void = () => {}): Map<string, string> {
  const parent = join(dossierCache(), 'mldsa-native');
  const dossier = join(parent, `mldsa-native-${VERSION_MLDSA_NATIVE}`);
  if (!existsSync(join(dossier, 'mldsa', 'mldsa_native.c')) || !existsSync(join(dossier, 'LICENSE'))) {
    mkdirSync(parent, { recursive: true });
    const archive = join(parent, `mldsa-native-v${VERSION_MLDSA_NATIVE}.tar.gz`);
    if (!existsSync(archive) || empreinte(archive) !== EMPREINTE_MLDSA_NATIVE) {
      dire(`Téléchargement de mldsa-native ${VERSION_MLDSA_NATIVE} (la vérification ML-DSA-65 sur la carte, licence Apache-2.0, ISC ou MIT), une seule fois…`);
      try {
        execFileSync('curl', ['-sSfL', '-o', archive, ADRESSE_MLDSA_NATIVE], { stdio: ['ignore', 'ignore', 'pipe'] });
      } catch {
        throw new Error(`mldsa-native ${VERSION_MLDSA_NATIVE} (la vérification des mises à jour sur la carte) n'a pas pu être téléchargé depuis ${ADRESSE_MLDSA_NATIVE} : vérifiez la connexion, puis recompilez.`);
      }
      if (empreinte(archive) !== EMPREINTE_MLDSA_NATIVE) {
        rmSync(archive, { force: true });
        throw new Error(`l'archive de mldsa-native ${VERSION_MLDSA_NATIVE} téléchargée n'a pas l'empreinte attendue : elle a été écartée.`);
      }
    }
    execFileSync('tar', ['-xzf', archive, '-C', parent, `mldsa-native-${VERSION_MLDSA_NATIVE}/LICENSE`, `mldsa-native-${VERSION_MLDSA_NATIVE}/mldsa`], { stdio: 'ignore' });
  }
  return new Map(fichiersRecopies(dossier).map((f) => [`mldsa-native/${f}`, readFileSync(join(dossier, f), 'utf8')]));
}

/** La configuration de mldsa-native : ML-DSA-65, vérification seule, structures sur le tas. */
export const HM_MLDSA_CONFIG_H = String.raw`/* Produit par Humalis : la configuration de mldsa-native ${VERSION_MLDSA_NATIVE} pour la carte (vérification ML-DSA-65 seule). */
#ifndef HM_MLDSA_CONFIG_H
#define HM_MLDSA_CONFIG_H
#define MLD_CONFIG_PARAMETER_SET 65
#define MLD_CONFIG_NAMESPACE_PREFIX hm_mldsa
#define MLD_CONFIG_NO_KEYPAIR_API
#define MLD_CONFIG_NO_SIGN_API
#define MLD_CONFIG_NO_RANDOMIZED_API
#define MLD_CONFIG_INTERNAL_API_QUALIFIER static
#define MLD_CONFIG_EXTERNAL_API_QUALIFIER static
/* Moins de mémoire, un peu plus lent ; et les grandes structures sur le tas, pas sur la pile de la tâche. */
#define MLD_CONFIG_REDUCE_RAM
#define MLD_CONFIG_CUSTOM_ALLOC_FREE
#if !defined(__ASSEMBLER__)
#include <stddef.h>
void *hm_mldsa_allouer(size_t octets);
void hm_mldsa_liberer(void *p);
#define MLD_CUSTOM_ALLOC(v, T, N) T *v = (T *)hm_mldsa_allouer(sizeof(T) * (N))
#define MLD_CUSTOM_FREE(v, T, N) hm_mldsa_liberer(v)
#endif
#endif
`;

export const HM_MLDSA_H = String.raw`/* Produit par Humalis : la vérification ML-DSA-65 en flux (mu externe de FIPS 204), par mldsa-native. */
#ifndef HM_MLDSA_H
#define HM_MLDSA_H
#include <stddef.h>
#include <stdint.h>

#define HM_MLDSA_CLE 1952
#define HM_MLDSA_SIGNATURE 3309

typedef struct HmMldsa HmMldsa;
/** Commence : la clé brute (1 952 octets) et le contexte (255 octets au plus) ; NULL si la mémoire manque. */
HmMldsa *hm_mldsa_debut(const uint8_t cle[HM_MLDSA_CLE], const uint8_t *contexte, size_t n);
/** Le message, morceau par morceau. */
void hm_mldsa_ajouter(HmMldsa *f, const uint8_t *octets, size_t n);
/** Finit et vérifie : 0 si la signature tient ; libère f dans tous les cas. */
int hm_mldsa_finir(HmMldsa *f, const uint8_t signature[HM_MLDSA_SIGNATURE], const uint8_t cle[HM_MLDSA_CLE]);
/** Abandonne sans vérifier (téléchargement interrompu, autre refus) ; libère f. */
void hm_mldsa_abandonner(HmMldsa *f);
/** Le plus de tas pris à la fois par la vérification, en octets (mesure). */
size_t hm_mldsa_tas_max(void);
#endif
`;

/** L'unité de compilation : mldsa-native tout entier (sa seule unité), puis le flux. */
export const HM_MLDSA_C = String.raw`/*
 * hm-mldsa.c : la vérification ML-DSA-65 de la carte. Produit par Humalis.
 * mldsa-native ${VERSION_MLDSA_NATIVE} (https://github.com/pq-code-package/mldsa-native), licence Apache-2.0, ISC ou MIT :
 * voir mldsa-native/LICENSE. Seul le C portable est compilé.
 */
#if !defined(ESP_PLATFORM) && !defined(_POSIX_C_SOURCE)
#define _POSIX_C_SOURCE 200809L  /* posix_memalign, absent du C11 strict */
#endif
#define MLD_CONFIG_FILE "hm-mldsa-config.h"
/* mldsa-native garde des fonctions que cette vérification n'appelle pas. */
#pragma GCC diagnostic ignored "-Wunused-function"
#include "mldsa-native/mldsa/mldsa_native.c"

#include <stdlib.h>
#include <string.h>
#include "hm-mldsa.h"
#ifdef ESP_PLATFORM
#include "esp_heap_caps.h"
#endif

/* Le tas, aligné sur 32 octets comme mldsa-native le demande ; la taille notée devant chaque bloc sert à la mesure. */
#define HM_TETE 32
static size_t hm_tas_courant = 0, hm_tas_max = 0;

void *hm_mldsa_allouer(size_t octets) {
  void *p = NULL;
#ifdef ESP_PLATFORM
  p = heap_caps_aligned_alloc(32, octets + HM_TETE, MALLOC_CAP_8BIT);
#else
  if (posix_memalign(&p, 32, octets + HM_TETE) != 0) p = NULL;
#endif
  if (!p) return NULL;
  *(size_t *)p = octets;
  hm_tas_courant += octets + HM_TETE;
  if (hm_tas_courant > hm_tas_max) hm_tas_max = hm_tas_courant;
  return (uint8_t *)p + HM_TETE;
}

void hm_mldsa_liberer(void *p) {
  if (!p) return;
  size_t *bloc = (size_t *)((uint8_t *)p - HM_TETE);
  hm_tas_courant -= *bloc + HM_TETE;
#ifdef ESP_PLATFORM
  heap_caps_free(bloc);
#else
  free(bloc);
#endif
}

size_t hm_mldsa_tas_max(void) { return hm_tas_max; }

/* Les fonctions de mldsa-native sont statiques, dans cette même unité : appelées par leur nom complet
 * (préfixe hm_mldsa_, les macros de nom étant retirées à la fin de mldsa_native.c). */
struct HmMldsa { mld_shake256ctx etat; };

HmMldsa *hm_mldsa_debut(const uint8_t cle[HM_MLDSA_CLE], const uint8_t *contexte, size_t n) {
  uint8_t tr[64], tete[2];
  if (n > 255) return NULL;
  HmMldsa *f = (HmMldsa *)hm_mldsa_allouer(sizeof *f);
  if (!f) return NULL;
  /* tr = SHAKE256(clé publique, 64) */
  hm_mldsa_shake256_init(&f->etat);
  hm_mldsa_shake256_absorb(&f->etat, cle, HM_MLDSA_CLE);
  hm_mldsa_shake256_finalize(&f->etat);
  hm_mldsa_shake256_squeeze(tr, sizeof tr, &f->etat);
  hm_mldsa_shake256_release(&f->etat);
  /* mu = SHAKE256(tr ‖ 0 ‖ n ‖ contexte ‖ message, 64) : ML-DSA pur (FIPS 204, algorithme 3). */
  hm_mldsa_shake256_init(&f->etat);
  hm_mldsa_shake256_absorb(&f->etat, tr, sizeof tr);
  tete[0] = 0;
  tete[1] = (uint8_t)n;
  hm_mldsa_shake256_absorb(&f->etat, tete, sizeof tete);
  if (n) hm_mldsa_shake256_absorb(&f->etat, contexte, n);
  return f;
}

void hm_mldsa_ajouter(HmMldsa *f, const uint8_t *octets, size_t n) {
  if (n) hm_mldsa_shake256_absorb(&f->etat, octets, n);
}

int hm_mldsa_finir(HmMldsa *f, const uint8_t signature[HM_MLDSA_SIGNATURE], const uint8_t cle[HM_MLDSA_CLE]) {
  uint8_t mu[64];
  hm_mldsa_shake256_finalize(&f->etat);
  hm_mldsa_shake256_squeeze(mu, sizeof mu, &f->etat);
  hm_mldsa_shake256_release(&f->etat);
  hm_mldsa_liberer(f);
  int r = hm_mldsa_verify_extmu(signature, mu, cle);
  memset(mu, 0, sizeof mu);
  return r == 0 ? 0 : 1;
}

void hm_mldsa_abandonner(HmMldsa *f) {
  if (!f) return;
  hm_mldsa_shake256_release(&f->etat);
  hm_mldsa_liberer(f);
}
`;

/** Le repère écrit dans un micrologiciel construit avec « --version » : « humalis-version-micrologiciel=3 ». */
export const REPERE_VERSION = 'humalis-version-micrologiciel=';

/**
 * Le C commun aux deux cartes : lire les clés du programme, juger l'en-tête, l'anti-retour (NVS), et la vérification
 * d'un fichier tenu en mémoire (carte simulée, essais). La carte fournit avant de l'inclure :
 *   static bool hcs_sha256(const uint8_t *octets, size_t n, uint8_t empreinte[32]);
 *   static bool hcs_ecdsa(const uint8_t cle[91], const uint8_t *message, size_t n, const uint8_t signature[64]);
 * (la seconde seulement pour la vérification en mémoire, HM_EN_MEMOIRE). Les codes de refus sont ceux de signature.ts.
 */
export const HMUP_C = String.raw`
/* ─── La mise à jour hybride (HMUP) : ce que la carte accepte vient de la clé du programme, jamais du fichier ─── */
#include "hm-mldsa.h"

#define HM_ENTETE 46
#define HM_SIG_EC 64
#define HM_SIG_PQ HM_MLDSA_SIGNATURE
#define HM_SPKI_EC 91
#define HM_SPKI_PQ 1974
#define HM_LONGUEUR_MAX (16u * 1024u * 1024u)
/* Le message signé commence par cette étiquette et un octet nul ; ML-DSA la reçoit aussi en contexte. */
static const uint8_t HM_ETIQUETTE[22] = "humalis-micrologiciel";
#define HM_LONGUEUR_ETIQUETTE 21
/* Le début fixe d'une clé publique (SubjectPublicKeyInfo, DER) : P-256 (id-ecPublicKey, prime256v1), ML-DSA-65. */
static const uint8_t HM_TETE_EC[26] = {0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00};
static const uint8_t HM_TETE_PQ[22] = {0x30, 0x82, 0x07, 0xb2, 0x30, 0x0b, 0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x03, 0x12, 0x03, 0x82, 0x07, 0xa1, 0x00};

/* Les codes de refus (les mêmes que signature.ts) ; 0 : accepté. */
enum { HM_OK = 0, HM_FORMAT, HM_VERSION_DU_FORMAT, HM_ALGORITHME, HM_CLE_INCONNUE, HM_LONGUEUR, HM_VERSION_ANCIENNE, HM_DEJA_INSTALLEE, HM_SIGNATURE_ECDSA, HM_SIGNATURE_ML_DSA, HM_CLE_CLASSIQUE_SEULE, HM_CLES, HM_MEMOIRE };

/* Les clés de la carte, lues dans le texte de « signee par » : ECDSA P-256, puis ML-DSA-65 pour l'hybride. */
typedef struct {
  uint8_t ec[HM_SPKI_EC];       /* le point non compressé en ec + 26 */
  uint8_t pq[HM_SPKI_PQ];       /* la clé brute en pq + 22 */
  uint8_t id_ec[12], id_pq[12]; /* les identifiants : le début de leur empreinte SHA-256, comme l'en-tête */
  bool hybride;
} HmCles;

static uint32_t hm_lire32(const uint8_t *o) { return ((uint32_t)o[0] << 24) | ((uint32_t)o[1] << 16) | ((uint32_t)o[2] << 8) | o[3]; }
static uint16_t hm_lire16(const uint8_t *o) { return (uint16_t)(((uint16_t)o[0] << 8) | o[1]); }

/* Un bloc PEM « PUBLIC KEY » à partir de *texte : décodé dans der ; rend sa longueur, -2 s'il n'y en a plus, -1 si mal
 * formé (un caractère hors de base64, du texte après le bourrage, trop long). */
static int hm_pem(const char **texte, uint8_t *der, size_t place) {
  const char *debut = strstr(*texte, "-----BEGIN PUBLIC KEY-----");
  if (!debut) return -2;
  const char *fin = strstr(debut + 26, "-----END PUBLIC KEY-----");
  if (!fin) return -1;
  size_t n = 0;
  uint32_t acc = 0;
  int bits = 0;
  bool bourrage = false;
  for (const char *p = debut + 26; p < fin; p++) {
    char ch = *p;
    if (ch == ' ' || ch == '\n' || ch == '\r' || ch == '\t') continue;
    if (ch == '=') { bourrage = true; continue; }
    int v = ch >= 'A' && ch <= 'Z' ? ch - 'A' : ch >= 'a' && ch <= 'z' ? ch - 'a' + 26 : ch >= '0' && ch <= '9' ? ch - '0' + 52 : ch == '+' ? 62 : ch == '/' ? 63 : -1;
    if (v < 0 || bourrage) return -1;
    acc = (acc << 6) | (uint32_t)v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      if (n >= place) return -1;
      der[n++] = (uint8_t)(acc >> bits);
    }
  }
  *texte = fin + 24;
  return (int)n;
}

/* Le texte de la clé : un ou deux blocs ; tout le reste est refusé. Le décodage se fait sur le tas (près de 2 ko). */
static int hm_lire_cles_dans(const char *texte, HmCles *c, uint8_t *der, char *raison, size_t place) {
  uint8_t empreinte[32];
  const char *suite = texte;
  memset(c, 0, sizeof *c);
  int n = hm_pem(&suite, der, HM_SPKI_PQ + 1);
  if (n != HM_SPKI_EC || memcmp(der, HM_TETE_EC, sizeof HM_TETE_EC) != 0 || der[26] != 0x04) {
    snprintf(raison, place, "la clé publique commence par une clé ECDSA P-256 en PEM (puis la clé ML-DSA-65 pour l'hybride).");
    return HM_CLES;
  }
  memcpy(c->ec, der, HM_SPKI_EC);
  n = hm_pem(&suite, der, HM_SPKI_PQ + 1);
  if (n != -2) {
    if (n != HM_SPKI_PQ || memcmp(der, HM_TETE_PQ, sizeof HM_TETE_PQ) != 0) {
      snprintf(raison, place, "la seconde clé publique n'est pas une clé ML-DSA-65 en PEM.");
      return HM_CLES;
    }
    memcpy(c->pq, der, HM_SPKI_PQ);
    c->hybride = true;
    if (hm_pem(&suite, der, HM_SPKI_PQ + 1) != -2) {
      snprintf(raison, place, "le texte de la clé publique contient deux clés au plus (ECDSA P-256, puis ML-DSA-65).");
      return HM_CLES;
    }
  }
  if (!hcs_sha256(c->ec, HM_SPKI_EC, empreinte)) { snprintf(raison, place, "l'empreinte de la clé publique ne se calcule pas."); return HM_CLES; }
  memcpy(c->id_ec, empreinte, 12);
  if (c->hybride) {
    if (!hcs_sha256(c->pq, HM_SPKI_PQ, empreinte)) { snprintf(raison, place, "l'empreinte de la clé publique ne se calcule pas."); return HM_CLES; }
    memcpy(c->id_pq, empreinte, 12);
  }
  return HM_OK;
}

static int hm_lire_cles(const char *texte, HmCles *c, char *raison, size_t place) {
  uint8_t *der = malloc(HM_SPKI_PQ + 1);
  if (!der) { snprintf(raison, place, "la mémoire manque pour lire la clé publique."); return HM_MEMOIRE; }
  int r = hm_lire_cles_dans(texte, c, der, raison, place);
  free(der);
  return r;
}

/* L'en-tête (46 octets ; moins si le fichier est plus court), jugé dans l'ordre de signature.ts. total : la longueur du
 * fichier entier ; gardee : la version que la carte garde. Rend 0 et la version et la longueur du micrologiciel. */
static int hm_lire_entete(const uint8_t *e, int64_t total, const HmCles *c, uint32_t gardee, uint32_t *version, uint32_t *longueur, char *raison, size_t place) {
  if (total < 6 || memcmp(e, "HMUP", 4) != 0) {
    snprintf(raison, place, "le fichier n'est pas une mise à jour hybride (HMUP) : le micrologiciel est refusé.");
    return HM_FORMAT;
  }
  if (e[4] != 1) {
    snprintf(raison, place, "le format %u du fichier est inconnu (cette carte lit le format 1) : le micrologiciel est refusé.", (unsigned)e[4]);
    return HM_VERSION_DU_FORMAT;
  }
  if (total < HM_ENTETE || e[5] != 2 || hm_lire16(e + 6) != HM_ENTETE || hm_lire32(e + 8) == 0) {
    snprintf(raison, place, "l'en-tête du fichier est mal formé : le micrologiciel est refusé.");
    return HM_FORMAT;
  }
  if (e[16] != 1 || hm_lire16(e + 17) != HM_SIG_EC || e[31] != 2 || hm_lire16(e + 32) != HM_SIG_PQ) {
    snprintf(raison, place, "le fichier n'annonce pas ECDSA P-256 puis ML-DSA-65, les seuls algorithmes de cette carte : le micrologiciel est refusé.");
    return HM_ALGORITHME;
  }
  if (memcmp(e + 19, c->id_ec, 12) != 0 || memcmp(e + 34, c->id_pq, 12) != 0) {
    snprintf(raison, place, "le fichier est signé par d'autres clés que celles de la carte : le micrologiciel est refusé.");
    return HM_CLE_INCONNUE;
  }
  uint32_t v = hm_lire32(e + 8), n = hm_lire32(e + 12);
  if (n == 0 || n > HM_LONGUEUR_MAX || total != (int64_t)HM_ENTETE + n + HM_SIG_EC + HM_SIG_PQ) {
    snprintf(raison, place, "la longueur du fichier ne correspond pas à son en-tête : le micrologiciel est refusé.");
    return HM_LONGUEUR;
  }
  if (v < gardee) {
    snprintf(raison, place, "la version %lu est plus ancienne que celle de la carte (%lu) : le micrologiciel est refusé.", (unsigned long)v, (unsigned long)gardee);
    return HM_VERSION_ANCIENNE;
  }
  if (v == gardee) {
    snprintf(raison, place, "la version %lu est déjà installée sur la carte.", (unsigned long)v);
    return HM_DEJA_INSTALLEE;
  }
  *version = v;
  *longueur = n;
  return HM_OK;
}

/* Le début de la vérification ML-DSA : le contexte (l'étiquette), puis le début du message (l'étiquette, l'octet nul,
 * l'en-tête). La signature ECDSA, elle, prend les mêmes 22 + 46 octets dans son empreinte SHA-256. */
static HmMldsa *hm_debut_mldsa(const HmCles *c, const uint8_t entete[HM_ENTETE]) {
  HmMldsa *f = hm_mldsa_debut(c->pq + 22, HM_ETIQUETTE, HM_LONGUEUR_ETIQUETTE);
  if (!f) return NULL;
  hm_mldsa_ajouter(f, HM_ETIQUETTE, sizeof HM_ETIQUETTE);
  hm_mldsa_ajouter(f, entete, HM_ENTETE);
  return f;
}

/* L'anti-retour logiciel, dans la flash (NVS) : « maj.version », la plus haute version validée ; « maj.attente », la
 * version installée qui n'a pas encore fait ses preuves, avec sa partition. Une version n'est retenue que lorsqu'elle a
 * démarré et s'est validée (« valider la mise a jour ») sur sa partition : si elle échoue et que la carte revient à
 * l'ancienne, elle peut être réessayée. */
static uint32_t hm_version_flash(void) {
  uint8_t o[4];
  size_t n = sizeof o;
  return hcs_relire("maj.version", o, &n) && n == 4 ? hm_lire32(o) : 0;
}

/* La version de ce micrologiciel (« humalis compile … --version 3 ») : le plancher de l'anti-retour, dès la sortie
 * d'usine. Sans elle, une carte flashée par le câble, qui n'a encore validé aucune mise à jour, accepterait toute
 * version signée, même la plus ancienne. */
#ifndef HM_VERSION_PROPRE
#define HM_VERSION_PROPRE 0
#endif
static uint32_t hm_version_gardee(void) {
  uint32_t v = hm_version_flash();
  return v > (uint32_t)HM_VERSION_PROPRE ? v : (uint32_t)HM_VERSION_PROPRE;
}

static void hm_ecrire32(uint8_t *o, uint32_t x) { o[0] = (uint8_t)(x >> 24); o[1] = (uint8_t)(x >> 16); o[2] = (uint8_t)(x >> 8); o[3] = (uint8_t)x; }

static void hm_noter_attente(uint32_t version, uint32_t partition) {
  uint8_t o[8];
  hm_ecrire32(o, version);
  hm_ecrire32(o + 4, partition);
  hcs_garder("maj.attente", o, sizeof o, false);
}

static uint32_t hm_attente(uint32_t *partition) {
  uint8_t o[8];
  size_t n = sizeof o;
  if (!hcs_relire("maj.attente", o, &n) || n != 8) return 0;
  if (partition) *partition = hm_lire32(o + 4);
  return hm_lire32(o);
}

/* « valider la mise a jour » : la version en attente devient la version gardée, si la carte tourne bien sur sa
 * partition ; sinon (la carte est revenue à l'ancienne), elle est oubliée. */
static void hm_valider(uint32_t partition_courante) {
  uint32_t partition = 0, attente = hm_attente(&partition);
  if (!attente) return;
  if (partition == partition_courante && attente > hm_version_flash()) {
    uint8_t o[4];
    hm_ecrire32(o, attente);
    hcs_garder("maj.version", o, sizeof o, false);
  }
  hm_noter_attente(0, 0);
}

/* Une carte qui a déjà accepté une mise à jour hybride n'accepte plus l'ancien format (aucune rétrogradation). */
static bool hm_hybride_deja(void) { return hm_version_flash() > 0 || hm_attente(NULL) > 0; }

#ifdef HM_EN_MEMOIRE
/* Un fichier tenu en mémoire tout entier (carte simulée, essais), jugé comme la carte ESP32 le juge en flux. */
static int hm_verifier_en_memoire(const uint8_t *f, size_t total, const HmCles *c, uint32_t gardee, uint32_t *version, char *raison, size_t place) {
  uint8_t entete[HM_ENTETE] = {0};
  uint32_t longueur = 0;
  if (!c->hybride) { snprintf(raison, place, "la clé de la carte est classique seule : le format hybride ne se vérifie pas."); return HM_CLE_CLASSIQUE_SEULE; }
  memcpy(entete, f, total < HM_ENTETE ? total : HM_ENTETE);
  int r = hm_lire_entete(entete, (int64_t)total, c, gardee, version, &longueur, raison, place);
  if (r) return r;
  size_t n = sizeof HM_ETIQUETTE + HM_ENTETE + longueur;
  uint8_t *message = malloc(n);
  if (!message) { snprintf(raison, place, "la mémoire manque pour vérifier la mise à jour."); return HM_MEMOIRE; }
  memcpy(message, HM_ETIQUETTE, sizeof HM_ETIQUETTE);
  memcpy(message + sizeof HM_ETIQUETTE, f, HM_ENTETE + longueur);
  const uint8_t *sig_ec = f + HM_ENTETE + longueur, *sig_pq = sig_ec + HM_SIG_EC;
  bool ec = hcs_ecdsa(c->ec, message, n, sig_ec);
  free(message);
  if (!ec) { snprintf(raison, place, "la signature ECDSA ne correspond pas : le micrologiciel est refusé."); return HM_SIGNATURE_ECDSA; }
  HmMldsa *pq = hm_debut_mldsa(c, entete);
  if (!pq) { snprintf(raison, place, "la mémoire manque pour vérifier la mise à jour."); return HM_MEMOIRE; }
  hm_mldsa_ajouter(pq, f + HM_ENTETE, longueur);
  if (hm_mldsa_finir(pq, sig_pq, c->pq + 22) != 0) { snprintf(raison, place, "la signature ML-DSA-65 ne correspond pas : le micrologiciel est refusé."); return HM_SIGNATURE_ML_DSA; }
  return HM_OK;
}
#endif
`;

/**
 * hcs_sha256 et hcs_ecdsa par la commande openssl (LibreSSL de macOS, OpenSSL ailleurs) : la carte simulée et les essais.
 * Aucune primitive écrite à la main ; trois fichiers temporaires, effacés aussitôt.
 */
export const OPENSSL_CLI_C = String.raw`
/* Vrai quand la commande openssl manque sur cette machine. */
static int hs_openssl_absent = 0;

static bool hs_ecrire_fichier(const char *chemin, const uint8_t *o, size_t n) {
  FILE *f = fopen(chemin, "wb");
  if (!f) return false;
  bool ok = fwrite(o, 1, n, f) == n;
  return fclose(f) == 0 && ok;
}

static bool hs_dossier_openssl(char *d, size_t place) {
  static int compte = 0;
  const char *tmp = getenv("TMPDIR");
  snprintf(d, place, "%s/humalis-maj-%d-%d", tmp && *tmp ? tmp : "/tmp", (int)getpid(), compte++);
  return mkdir(d, 0700) == 0;
}

static bool hcs_sha256(const uint8_t *octets, size_t n, uint8_t empreinte[32]) {
  char d[600], chemin[700], commande[900];
  if (!hs_dossier_openssl(d, sizeof d)) return false;
  snprintf(chemin, sizeof chemin, "%s/donnees.bin", d);
  bool ok = false;
  if (hs_ecrire_fichier(chemin, octets, n)) {
    snprintf(commande, sizeof commande, "openssl dgst -sha256 -binary '%s' 2>/dev/null", chemin);
    FILE *p = popen(commande, "r");
    if (p) {
      ok = fread(empreinte, 1, 32, p) == 32;
      int sortie = pclose(p);
      if (WIFEXITED(sortie) && WEXITSTATUS(sortie) == 127) hs_openssl_absent = 1;
      ok = sortie == 0 && ok;
    }
  }
  remove(chemin);
  rmdir(d);
  return ok;
}

/* Un entier ASN.1 (DER) : sans les zéros de tête, avec un zéro si le premier bit est levé. */
static size_t hs_entier_der(uint8_t *o, const uint8_t *x) {
  int k = 0;
  while (k < 31 && x[k] == 0) k++;
  size_t n = (size_t)(32 - k), j = 0;
  bool zero = x[k] & 0x80;
  o[j++] = 0x02;
  o[j++] = (uint8_t)(n + zero);
  if (zero) o[j++] = 0;
  memcpy(o + j, x + k, n);
  return j + n;
}

/* ECDSA P-256 sur SHA-256 ; la signature r‖s, passée à openssl en DER. */
static bool hcs_ecdsa(const uint8_t cle[91], const uint8_t *message, size_t n, const uint8_t signature[64]) {
  char d[600], chemin[3][700], commande[2400];
  if (!hs_dossier_openssl(d, sizeof d)) return false;
  snprintf(chemin[0], sizeof chemin[0], "%s/cle.der", d);
  snprintf(chemin[1], sizeof chemin[1], "%s/message.bin", d);
  snprintf(chemin[2], sizeof chemin[2], "%s/signature.der", d);
  uint8_t der[80];
  size_t k = 2;
  k += hs_entier_der(der + k, signature);
  k += hs_entier_der(der + k, signature + 32);
  der[0] = 0x30;
  der[1] = (uint8_t)(k - 2);
  bool ok = false;
  if (hs_ecrire_fichier(chemin[0], cle, 91) && hs_ecrire_fichier(chemin[1], message, n) && hs_ecrire_fichier(chemin[2], der, k)) {
    snprintf(commande, sizeof commande, "openssl dgst -sha256 -verify '%s' -keyform DER -signature '%s' '%s' >/dev/null 2>&1", chemin[0], chemin[2], chemin[1]);
    int sortie = system(commande);
    if (WIFEXITED(sortie) && WEXITSTATUS(sortie) == 127) hs_openssl_absent = 1;
    ok = sortie == 0;
  }
  for (int i = 0; i < 3; i++) remove(chemin[i]);
  rmdir(d);
  return ok;
}
`;

/** Les fichiers de la vérification ML-DSA à ajouter à un projet produit (carte ESP32 sous main/, carte simulée à la racine). */
export function fichiersMldsa(dire?: (message: string) => void): Map<string, string> {
  return new Map([...sourcesDeMldsaNative(dire), ['hm-mldsa-config.h', HM_MLDSA_CONFIG_H], ['hm-mldsa.h', HM_MLDSA_H], ['hm-mldsa.c', HM_MLDSA_C]]);
}
