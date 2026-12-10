/**
 * OpenCV 5.1.0 (licence Apache 2.0, https://github.com/opencv/opencv) pour la vision (Zone 5, étape S7) :
 * - C et ROS 2 : enveloppe C (`humalis-vision.h` / `humalis-vision.cpp`, `extern "C"`) autour d'OpenCV 5.1.0 réduit
 *   (modules core, imgproc, objdetect, imgcodecs) ;
 * - web, bureau et serveur Node : WebAssembly construit depuis les mêmes sources et la même enveloppe C++ par
 *   `scripts/construire-vision-web.mjs` (emsdk épinglé), livré dans `ressources/vision-web/` ;
 * - Apple : `opencv2.xcframework` officiel 5.1.0 (`opencv-5.1.0-ios-framework.zip`), empreinte SHA-256 épinglée ;
 * - Android : SDK Android officiel 5.1.0 (`opencv-5.1.0-android-sdk.zip`), empreinte SHA-256 épinglée ;
 * - Windows : la même enveloppe C compilée en DLL (`humalis-vision.dll`) et appelée par P/Invoke depuis C#.
 *
 * Sécurité (§ 8) : dimensions largeur × hauteur bornées (8192 max, 67 108 864 pixels max) AVANT décodage par lecture
 * de l'en-tête binaire, formats permis listés (PNG, JPEG, BMP, WebP), chemins relatifs dans le projet uniquement.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dossierCacheHumalis, VERSION_EMSDK } from './whisper-natif.js';

export { dossierCacheHumalis, VERSION_EMSDK };

export const VERSION_OPENCV = '5.1.0';

/** Sources officielles OpenCV 5.1.0 (tag GitHub opencv/opencv 5.1.0, 6 nov. 2026). */
export const ADRESSE_SOURCES_OPENCV = `https://github.com/opencv/opencv/archive/refs/tags/${VERSION_OPENCV}.tar.gz`;
export const EMPREINTE_SOURCES_OPENCV = '638c1dae7e37e45afea21aa217dc667ad7cf57acc66cdf652c074f1e0e5ad6d2';

/** Framework iOS officiel OpenCV 5.1.0 (opencv2.framework / xcframework). */
export const ADRESSE_OPENCV_APPLE = `https://github.com/opencv/opencv/releases/download/${VERSION_OPENCV}/opencv-${VERSION_OPENCV}-ios-framework.zip`;
export const EMPREINTE_OPENCV_APPLE = '6fe1e1deda814e9f7eb6ca3e1b22289037c88738bdc81daf6f705813e8ae7e1c';

/** SDK Android officiel OpenCV 5.1.0. */
export const ADRESSE_OPENCV_ANDROID = `https://github.com/opencv/opencv/releases/download/${VERSION_OPENCV}/opencv-${VERSION_OPENCV}-android-sdk.zip`;
export const EMPREINTE_OPENCV_ANDROID = '24db86c14db3246bff8a8adc2ed97d59c8227a11c7a32bed189f2c2c04e552a4';

/** Bibliothèque Windows officielle OpenCV 5.1.0 (x64 et arm64). */
export const ADRESSE_OPENCV_WINDOWS_X64 = `https://github.com/opencv/opencv/releases/download/${VERSION_OPENCV}/opencv-${VERSION_OPENCV}-windows.exe`;
export const EMPREINTE_OPENCV_WINDOWS_X64 = '7f3365154dcc3543eb75855e9dd1e144e94c7f666be16ed2e563faa5d93b0b7b';
export const ADRESSE_OPENCV_WINDOWS_ARM64 = `https://github.com/opencv/opencv/releases/download/${VERSION_OPENCV}/opencv-${VERSION_OPENCV}-windows-arm64.exe`;
export const EMPREINTE_OPENCV_WINDOWS_ARM64 = '171f06fbb234da354811088651bfc350b11081d581c03512aee53d6ff0935eff';

/** Empreintes des fichiers WebAssembly livrés dans ressources/vision-web/ (scripts/construire-vision-web.mjs). */
export const FICHIERS_VISION_WEB: Readonly<Record<string, string>> = {
  'vision-humalis.js': '3b7276103a8791edf3a60ee1f308629f36ea301623552b0801375b30a6dcaac0',
  'vision-humalis.wasm': '7bc283e92aabd3f2aa10f191b200e72d1288e5adcb26e09e02a4f5ac1869355d',
  LICENSE: 'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30',
};

/** Le WebAssembly livré dans le paquet : `ressources/vision-web/` à la racine de Humalis. */
export const dossierVisionWeb = (): string => fileURLToPath(new URL('../../../ressources/vision-web/', import.meta.url));

const empreinte = (donnees: Buffer): string => createHash('sha256').update(donnees).digest('hex');

function telechargerEtVerifier(adresse: string, destination: string, shaAttendu: string, libelle: string, dire: (m: string) => void): void {
  if (existsSync(destination) && empreinte(readFileSync(destination)) === shaAttendu) return;
  mkdirSync(join(destination, '..'), { recursive: true });
  dire(`Téléchargement de ${libelle}, une seule fois…`);
  try {
    execFileSync('curl', ['-sSfL', '-o', destination, adresse], { stdio: ['ignore', 'ignore', 'pipe'] });
  } catch {
    rmSync(destination, { force: true });
    throw new Error(`${libelle} n'a pas pu être téléchargé depuis ${adresse} : vérifiez la connexion, puis recompilez.`);
  }
  if (empreinte(readFileSync(destination)) !== shaAttendu) {
    rmSync(destination, { force: true });
    throw new Error(`l'archive de ${libelle} téléchargée n'a pas l'empreinte SHA-256 attendue : elle a été écartée.`);
  }
}

/** Télécharge (si absentes), vérifie et extrait les sources d'OpenCV 5.1.0. Rend leur dossier. */
export function preparerSourcesOpenCv(dire: (message: string) => void = () => {}): string {
  const parent = join(dossierCacheHumalis(), 'opencv');
  const dossier = join(parent, `sources-${VERSION_OPENCV}`, `opencv-${VERSION_OPENCV}`);
  if (!existsSync(join(dossier, 'CMakeLists.txt'))) {
    const archive = join(parent, `opencv-${VERSION_OPENCV}.tar.gz`);
    telechargerEtVerifier(ADRESSE_SOURCES_OPENCV, archive, EMPREINTE_SOURCES_OPENCV, `OpenCV ${VERSION_OPENCV} (sources, licence Apache 2.0)`, dire);
    const cible = join(parent, `sources-${VERSION_OPENCV}`);
    rmSync(cible, { recursive: true, force: true });
    mkdirSync(cible, { recursive: true });
    execFileSync('tar', ['-xzf', archive, '-C', cible], { stdio: 'ignore' });
  }
  return dossier;
}

/** Télécharge (si absent), vérifie et extrait le framework Apple officiel d'OpenCV 5.1.0. */
export function preparerOpenCvApple(dire: (message: string) => void = () => {}): string {
  const parent = join(dossierCacheHumalis(), 'opencv');
  const cible = join(parent, `apple-${VERSION_OPENCV}`);
  const xc = join(cible, 'opencv2.xcframework');
  const fw = join(cible, 'opencv2.framework');
  if (!existsSync(xc) && !existsSync(fw)) {
    const archive = join(parent, `opencv-${VERSION_OPENCV}-ios-framework.zip`);
    telechargerEtVerifier(ADRESSE_OPENCV_APPLE, archive, EMPREINTE_OPENCV_APPLE, `OpenCV ${VERSION_OPENCV} (framework Apple, licence Apache 2.0)`, dire);
    rmSync(cible, { recursive: true, force: true });
    mkdirSync(cible, { recursive: true });
    execFileSync('unzip', ['-q', '-o', archive, '-d', cible], { stdio: 'ignore' });
  }
  return existsSync(xc) ? xc : fw;
}

/** Télécharge (si absent), vérifie et extrait le SDK Android officiel d'OpenCV 5.1.0. */
export function preparerOpenCvAndroid(dire: (message: string) => void = () => {}): string {
  const parent = join(dossierCacheHumalis(), 'opencv');
  const cible = join(parent, `android-${VERSION_OPENCV}`);
  const sdk = join(cible, 'OpenCV-android-sdk');
  if (!existsSync(join(sdk, 'sdk', 'native', 'jni'))) {
    const archive = join(parent, `opencv-${VERSION_OPENCV}-android-sdk.zip`);
    telechargerEtVerifier(ADRESSE_OPENCV_ANDROID, archive, EMPREINTE_OPENCV_ANDROID, `OpenCV ${VERSION_OPENCV} (SDK Android, licence Apache 2.0)`, dire);
    rmSync(cible, { recursive: true, force: true });
    mkdirSync(cible, { recursive: true });
    execFileSync('unzip', ['-q', '-o', archive, '-d', cible], { stdio: 'ignore' });
  }
  return sdk;
}

/** Lit et vérifie les empreintes SHA-256 des fichiers WebAssembly d'OpenCV livrés dans le paquet. */
export function lireVisionWeb(dossier = dossierVisionWeb()): Map<string, Buffer> {
  const fichiers = new Map<string, Buffer>();
  for (const [nom, sha] of Object.entries(FICHIERS_VISION_WEB)) {
    const chemin = join(dossier, nom);
    if (!existsSync(chemin)) {
      throw new Error(`« ${nom} » (OpenCV en WebAssembly) manque dans le paquet de Humalis (ressources/vision-web) : reconstruisez-le ou réinstallez Humalis.`);
    }
    const donnees = readFileSync(chemin);
    if (sha && empreinte(donnees) !== sha) {
      throw new Error(`« ${nom} » (OpenCV en WebAssembly) n'a pas l'empreinte attendue : le fichier est abîmé ou a été remplacé.`);
    }
    fichiers.set(nom, donnees);
  }
  return fichiers;
}

/**
 * En-tête C (`extern "C"`) de l'enveloppe OpenCV 5.1.0 de Humalis :
 * utilisée telle quelle par la cible C, la cible ROS 2, le pont Windows P/Invoke (DLL) et le pont WebAssembly.
 */
export const HUMALIS_VISION_H = String.raw`/*
 * humalis-vision.h : enveloppe C (extern "C") autour d'OpenCV 5.1.0 pour Humalis (Zone 5, étape S7).
 * Modules OpenCV requis : core, imgproc, objdetect, imgcodecs.
 */
#ifndef HUMALIS_VISION_H
#define HUMALIS_VISION_H

#include <stddef.h>
#include <stdint.h>

#ifdef _WIN32
#  ifdef HUMALIS_VISION_EXPORTS
#    define HV_API __declspec(dllexport)
#  else
#    define HV_API __declspec(dllimport)
#  endif
#else
#  define HV_API
#endif

#ifdef __cplusplus
extern "C" {
#endif

/* Bornes de sécurité (§ 8) vérifiées avant tout décodage et avant redimensionnement. */
#define HUMALIS_VISION_DIM_MAX 8192
#define HUMALIS_VISION_PIXELS_MAX 67108864ULL

typedef struct HumalisImage HumalisImage;

typedef struct {
  double centre_x;
  double centre_y;
  double surface;
  double boite_x;
  double boite_y;
  double boite_largeur;
  double boite_hauteur;
} HumalisTache;

typedef struct {
  double debut_x;
  double debut_y;
  double fin_x;
  double fin_y;
  double angle;
} HumalisLigne;

typedef struct {
  char *texte;
  double centre_x;
  double centre_y;
  double boite_x;
  double boite_y;
  double boite_largeur;
  double boite_hauteur;
} HumalisCodeQr;

typedef struct {
  int rouge;
  int vert;
  int bleu;
} HumalisPixel;

/* Décode une image PNG, JPEG, BMP ou WebP après vérification de l'en-tête et des dimensions. */
HV_API HumalisImage *hv_decoder(const uint8_t *octets, size_t taille, char *erreur, size_t taille_erreur);

/* Construit une image depuis des pixels bruts (ROS 2 sensor_msgs/Image : rgb8, bgr8, mono8, rgba8, bgra8). */
HV_API HumalisImage *hv_depuis_brut(int largeur, int hauteur, const char *codage, int pas,
                                    const uint8_t *donnees, size_t taille, char *erreur, size_t taille_erreur);

HV_API void hv_liberer_image(HumalisImage *img);

HV_API int hv_largeur(const HumalisImage *img);
HV_API int hv_hauteur(const HumalisImage *img);

HV_API HumalisImage *hv_gris(const HumalisImage *img, char *erreur, size_t taille_erreur);
HV_API HumalisImage *hv_redimensionner(const HumalisImage *img, int largeur, int hauteur, char *erreur, size_t taille_erreur);
HV_API HumalisImage *hv_flou(const HumalisImage *img, int rayon, char *erreur, size_t taille_erreur);
HV_API HumalisImage *hv_bords(const HumalisImage *img, char *erreur, size_t taille_erreur);

/* Taches de couleur : couleur = nom ("rouge"…) ou "#rrggbb" ; tolerance < 0 pour mode HSV (couleur nommée), sinon 0..255 (RGB). */
HV_API int hv_taches(const HumalisImage *img, const char *couleur, double tolerance,
                     HumalisTache **sortie, size_t *nombre, char *erreur, size_t taille_erreur);
HV_API void hv_liberer_taches(HumalisTache *taches);

/* Détection de segments (Canny si nécessaire + HoughLinesP), triés par longueur décroissante. */
HV_API int hv_lignes(const HumalisImage *img, HumalisLigne **sortie, size_t *nombre, char *erreur, size_t taille_erreur);
HV_API void hv_liberer_lignes(HumalisLigne *lignes);

/* Détection et décodage de codes QR (cv::QRCodeDetector). */
HV_API int hv_codes_qr(const HumalisImage *img, HumalisCodeQr **sortie, size_t *nombre, char *erreur, size_t taille_erreur);
HV_API void hv_liberer_codes_qr(HumalisCodeQr *codes, size_t nombre);

/* Lecture d'un pixel (x, y) en composantes RVB (0..255). */
HV_API int hv_pixel(const HumalisImage *img, int x, int y, HumalisPixel *sortie, char *erreur, size_t taille_erreur);

/* Encode l'image en octets PNG, JPEG, BMP ou WebP (extension avec point, ex. ".png"). */
HV_API int hv_encoder(const HumalisImage *img, const char *extension, uint8_t **sortie, size_t *taille, char *erreur, size_t taille_erreur);
HV_API void hv_liberer_octets(uint8_t *octets);

/* Enregistre l'image dans un fichier relatif au projet, dans un format permis. */
HV_API int hv_enregistrer(const HumalisImage *img, const char *chemin, char *erreur, size_t taille_erreur);

#ifdef __cplusplus
}
#endif

#endif
`;

/**
 * Implémentation C++ (`humalis-vision.cpp`) de l'enveloppe C autour d'OpenCV 5.1.0.
 */
export const HUMALIS_VISION_CPP = String.raw`/*
 * humalis-vision.cpp : implémentation OpenCV 5.1.0 de l'enveloppe C de Humalis (Zone 5, étape S7).
 */
#define HUMALIS_VISION_EXPORTS
#include "humalis-vision.h"

#include <opencv2/core.hpp>
#include <opencv2/imgcodecs.hpp>
#include <opencv2/imgproc.hpp>
#include <opencv2/objdetect.hpp>

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

struct HumalisImage {
  cv::Mat mat;
};

static void definir_erreur(char *erreur, size_t taille, const std::string &msg) {
  if (!erreur || taille == 0) return;
  size_t n = std::min(msg.size(), taille - 1);
  std::memcpy(erreur, msg.data(), n);
  erreur[n] = '\0';
}

static bool verifier_dimensions(int largeur, int hauteur, char *erreur, size_t taille_erreur) {
  if (largeur <= 0 || hauteur <= 0 || largeur > HUMALIS_VISION_DIM_MAX || hauteur > HUMALIS_VISION_DIM_MAX) {
    definir_erreur(erreur, taille_erreur,
      "dimensions d'image hors limites (" + std::to_string(largeur) + "x" + std::to_string(hauteur) +
      ", maximum " + std::to_string(HUMALIS_VISION_DIM_MAX) + ")");
    return false;
  }
  uint64_t pixels = static_cast<uint64_t>(largeur) * static_cast<uint64_t>(hauteur);
  if (pixels > HUMALIS_VISION_PIXELS_MAX) {
    definir_erreur(erreur, taille_erreur, "l'image dépasse la limite de sécurité de 67 108 864 pixels");
    return false;
  }
  return true;
}

static uint32_t lire_be32(const uint8_t *p) {
  return (static_cast<uint32_t>(p[0]) << 24) | (static_cast<uint32_t>(p[1]) << 16) |
         (static_cast<uint32_t>(p[2]) << 8) | static_cast<uint32_t>(p[3]);
}

static uint16_t lire_be16(const uint8_t *p) {
  return static_cast<uint16_t>((static_cast<uint16_t>(p[0]) << 8) | static_cast<uint16_t>(p[1]));
}

static uint32_t lire_le32(const uint8_t *p) {
  return static_cast<uint32_t>(p[0]) | (static_cast<uint32_t>(p[1]) << 8) |
         (static_cast<uint32_t>(p[2]) << 16) | (static_cast<uint32_t>(p[3]) << 24);
}

static uint16_t lire_le16(const uint8_t *p) {
  return static_cast<uint16_t>(p[0] | (static_cast<uint16_t>(p[1]) << 8));
}

/* Vérifie le format (PNG, JPEG, BMP, WebP uniquement) et lit largeur/hauteur AVANT imdecode (§ 8). */
static bool verifier_entete_avant_decodage(const uint8_t *octets, size_t taille, char *erreur, size_t taille_erreur) {
  if (!octets || taille < 12) {
    definir_erreur(erreur, taille_erreur, "données d'image vides ou trop courtes");
    return false;
  }
  /* PNG */
  static const uint8_t sig_png[8] = {0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
  if (taille >= 24 && std::memcmp(octets, sig_png, 8) == 0 && std::memcmp(octets + 12, "IHDR", 4) == 0) {
    uint32_t l = lire_be32(octets + 16);
    uint32_t h = lire_be32(octets + 20);
    if (l > HUMALIS_VISION_DIM_MAX || h > HUMALIS_VISION_DIM_MAX) {
      return verifier_dimensions(HUMALIS_VISION_DIM_MAX + 1, 1, erreur, taille_erreur);
    }
    return verifier_dimensions(static_cast<int>(l), static_cast<int>(h), erreur, taille_erreur);
  }
  /* JPEG */
  if (taille >= 4 && octets[0] == 0xFF && octets[1] == 0xD8 && octets[2] == 0xFF) {
    size_t i = 2;
    while (i + 4 < taille) {
      if (octets[i] != 0xFF) { i++; continue; }
      while (i < taille && octets[i] == 0xFF) i++;
      if (i >= taille) break;
      uint8_t marqueur = octets[i++];
      if (marqueur == 0xD8 || marqueur == 0x01 || (marqueur >= 0xD0 && marqueur <= 0xD7)) continue;
      if (marqueur == 0xD9 || marqueur == 0xDA) break;
      if (i + 2 > taille) break;
      uint16_t len = lire_be16(octets + i);
      if (len < 2 || i + len > taille) break;
      if ((marqueur >= 0xC0 && marqueur <= 0xC3) || (marqueur >= 0xC5 && marqueur <= 0xC7) ||
          (marqueur >= 0xC9 && marqueur <= 0xCB) || (marqueur >= 0xCD && marqueur <= 0xCF)) {
        if (len >= 7 && i + 7 <= taille) {
          int h = static_cast<int>(lire_be16(octets + i + 3));
          int l = static_cast<int>(lire_be16(octets + i + 5));
          return verifier_dimensions(l, h, erreur, taille_erreur);
        }
        break;
      }
      i += len;
    }
    definir_erreur(erreur, taille_erreur, "en-tête JPEG invalide ou dimensions introuvables");
    return false;
  }
  /* BMP */
  if (taille >= 26 && octets[0] == 'B' && octets[1] == 'M') {
    int32_t l = static_cast<int32_t>(lire_le32(octets + 18));
    int32_t h = static_cast<int32_t>(lire_le32(octets + 22));
    int abs_h = h < 0 ? (h == INT32_MIN ? HUMALIS_VISION_DIM_MAX + 1 : -h) : h;
    return verifier_dimensions(l, abs_h, erreur, taille_erreur);
  }
  /* WebP */
  if (taille >= 30 && std::memcmp(octets, "RIFF", 4) == 0 && std::memcmp(octets + 8, "WEBP", 4) == 0) {
    if (std::memcmp(octets + 12, "VP8 ", 4) == 0) {
      int l = static_cast<int>(lire_le16(octets + 26) & 0x3FFF);
      int h = static_cast<int>(lire_le16(octets + 28) & 0x3FFF);
      return verifier_dimensions(l, h, erreur, taille_erreur);
    }
    if (std::memcmp(octets + 12, "VP8L", 4) == 0) {
      uint32_t bits = lire_le32(octets + 21);
      int l = static_cast<int>((bits & 0x3FFF) + 1);
      int h = static_cast<int>(((bits >> 14) & 0x3FFF) + 1);
      return verifier_dimensions(l, h, erreur, taille_erreur);
    }
    if (std::memcmp(octets + 12, "VP8X", 4) == 0) {
      int l = static_cast<int>((octets[24] | (octets[25] << 8) | (octets[26] << 16)) + 1);
      int h = static_cast<int>((octets[27] | (octets[28] << 8) | (octets[29] << 16)) + 1);
      return verifier_dimensions(l, h, erreur, taille_erreur);
    }
    definir_erreur(erreur, taille_erreur, "en-tête WebP invalide");
    return false;
  }
  definir_erreur(erreur, taille_erreur, "format d'image non autorisé : seuls PNG, JPEG, BMP et WebP sont acceptés");
  return false;
}

static bool extension_permise(const std::string &ext) {
  return ext == ".png" || ext == ".jpg" || ext == ".jpeg" || ext == ".webp" || ext == ".bmp";
}

static std::string minuscule(std::string s) {
  for (char &c : s) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
  return s;
}

static bool chemin_image_sur(const char *chemin, std::string &ext_out, char *erreur, size_t taille_erreur) {
  if (!chemin || chemin[0] == '\0') {
    definir_erreur(erreur, taille_erreur, "le chemin d'enregistrement d'image est vide");
    return false;
  }
  std::string s(chemin);
  if (s[0] == '/' || s[0] == '\\' || (s.size() >= 2 && std::isalpha(static_cast<unsigned char>(s[0])) && s[1] == ':')) {
    definir_erreur(erreur, taille_erreur, "chemin d'image absolu interdit : utilisez un chemin relatif dans le projet");
    return false;
  }
  if (s.find("://") != std::string::npos) {
    definir_erreur(erreur, taille_erreur, "adresse interdite pour enregistrer une image");
    return false;
  }
  size_t debut = 0;
  while (debut <= s.size()) {
    size_t fin = s.find_first_of("/\\", debut);
    std::string part = (fin == std::string::npos) ? s.substr(debut) : s.substr(debut, fin - debut);
    if (part == "..") {
      definir_erreur(erreur, taille_erreur, "le chemin d'image ne peut pas sortir du projet avec « .. »");
      return false;
    }
    if (fin == std::string::npos) break;
    debut = fin + 1;
  }
  size_t point = s.rfind('.');
  if (point == std::string::npos) {
    definir_erreur(erreur, taille_erreur, "extension d'image manquante : utilisez .png, .jpg, .jpeg, .webp ou .bmp");
    return false;
  }
  ext_out = minuscule(s.substr(point));
  if (!extension_permise(ext_out)) {
    definir_erreur(erreur, taille_erreur, "format d'image non autorisé : utilisez .png, .jpg, .jpeg, .webp ou .bmp");
    return false;
  }
  return true;
}

static HumalisImage *creer_depuis_mat(const cv::Mat &m) {
  HumalisImage *img = new HumalisImage();
  img->mat = m.clone();
  return img;
}

HV_API HumalisImage *hv_decoder(const uint8_t *octets, size_t taille, char *erreur, size_t taille_erreur) {
  if (!verifier_entete_avant_decodage(octets, taille, erreur, taille_erreur)) return nullptr;
  try {
    std::vector<uint8_t> tampon(octets, octets + taille);
    cv::Mat brut = cv::imdecode(tampon, cv::IMREAD_UNCHANGED);
    if (brut.empty()) {
      definir_erreur(erreur, taille_erreur, "impossible de décoder l'image");
      return nullptr;
    }
    if (!verifier_dimensions(brut.cols, brut.rows, erreur, taille_erreur)) return nullptr;
    cv::Mat normalise;
    if (brut.depth() != CV_8U) {
      double echelle = (brut.depth() == CV_16U) ? (1.0 / 257.0) : 255.0;
      brut.convertTo(normalise, CV_8U, echelle);
    } else {
      normalise = brut;
    }
    cv::Mat final_mat;
    if (normalise.channels() == 4) {
      cv::cvtColor(normalise, final_mat, cv::COLOR_BGRA2BGR);
    } else if (normalise.channels() == 3 || normalise.channels() == 1) {
      final_mat = normalise;
    } else {
      definir_erreur(erreur, taille_erreur, "nombre de canaux d'image non pris en charge");
      return nullptr;
    }
    return creer_depuis_mat(final_mat);
  } catch (const std::exception &ex) {
    definir_erreur(erreur, taille_erreur, std::string("échec du décodage : ") + ex.what());
    return nullptr;
  }
}

HV_API HumalisImage *hv_depuis_brut(int largeur, int hauteur, const char *codage, int pas,
                                    const uint8_t *donnees, size_t taille, char *erreur, size_t taille_erreur) {
  if (!verifier_dimensions(largeur, hauteur, erreur, taille_erreur)) return nullptr;
  if (!donnees || !codage) {
    definir_erreur(erreur, taille_erreur, "données d'image brute absentes");
    return nullptr;
  }
  std::string enc = minuscule(codage);
  int canaux = 3;
  bool est_rgb = false;
  bool est_rgba = false;
  bool est_bgra = false;
  if (enc == "mono8" || enc == "8uc1") {
    canaux = 1;
  } else if (enc == "bgr8" || enc == "8uc3") {
    canaux = 3;
  } else if (enc == "rgb8") {
    canaux = 3;
    est_rgb = true;
  } else if (enc == "rgba8") {
    canaux = 4;
    est_rgba = true;
  } else if (enc == "bgra8" || enc == "8uc4") {
    canaux = 4;
    est_bgra = true;
  } else {
    definir_erreur(erreur, taille_erreur, "codage d'image ROS non pris en charge : " + enc);
    return nullptr;
  }
  int pas_effectif = pas > 0 ? pas : largeur * canaux;
  if (pas_effectif < largeur * canaux || static_cast<size_t>(pas_effectif) * static_cast<size_t>(hauteur) > taille) {
    definir_erreur(erreur, taille_erreur, "tampon d'image brute trop court pour ses dimensions");
    return nullptr;
  }
  try {
    int type = (canaux == 1) ? CV_8UC1 : (canaux == 3 ? CV_8UC3 : CV_8UC4);
    cv::Mat vue(hauteur, largeur, type, const_cast<uint8_t *>(donnees), static_cast<size_t>(pas_effectif));
    cv::Mat resultat;
    if (est_rgb) cv::cvtColor(vue, resultat, cv::COLOR_RGB2BGR);
    else if (est_rgba) cv::cvtColor(vue, resultat, cv::COLOR_RGBA2BGR);
    else if (est_bgra) cv::cvtColor(vue, resultat, cv::COLOR_BGRA2BGR);
    else resultat = vue.clone();
    return creer_depuis_mat(resultat);
  } catch (const std::exception &ex) {
    definir_erreur(erreur, taille_erreur, std::string("échec de lecture de l'image brute : ") + ex.what());
    return nullptr;
  }
}

HV_API void hv_liberer_image(HumalisImage *img) {
  delete img;
}

HV_API int hv_largeur(const HumalisImage *img) {
  return img ? img->mat.cols : 0;
}

HV_API int hv_hauteur(const HumalisImage *img) {
  return img ? img->mat.rows : 0;
}

HV_API HumalisImage *hv_gris(const HumalisImage *img, char *erreur, size_t taille_erreur) {
  if (!img || img->mat.empty()) {
    definir_erreur(erreur, taille_erreur, "image vide pour « niveaux de gris »");
    return nullptr;
  }
  try {
    if (img->mat.channels() == 1) return creer_depuis_mat(img->mat);
    cv::Mat gris;
    cv::cvtColor(img->mat, gris, cv::COLOR_BGR2GRAY);
    return creer_depuis_mat(gris);
  } catch (const std::exception &ex) {
    definir_erreur(erreur, taille_erreur, ex.what());
    return nullptr;
  }
}

HV_API HumalisImage *hv_redimensionner(const HumalisImage *img, int largeur, int hauteur, char *erreur, size_t taille_erreur) {
  if (!img || img->mat.empty()) {
    definir_erreur(erreur, taille_erreur, "image vide pour « redimensionnee »");
    return nullptr;
  }
  if (!verifier_dimensions(largeur, hauteur, erreur, taille_erreur)) return nullptr;
  try {
    cv::Mat redim;
    cv::resize(img->mat, redim, cv::Size(largeur, hauteur), 0.0, 0.0, cv::INTER_LINEAR);
    return creer_depuis_mat(redim);
  } catch (const std::exception &ex) {
    definir_erreur(erreur, taille_erreur, ex.what());
    return nullptr;
  }
}

HV_API HumalisImage *hv_flou(const HumalisImage *img, int rayon, char *erreur, size_t taille_erreur) {
  if (!img || img->mat.empty()) {
    definir_erreur(erreur, taille_erreur, "image vide pour « flou »");
    return nullptr;
  }
  if (rayon < 1 || rayon > 255) {
    definir_erreur(erreur, taille_erreur, "le rayon du flou doit être compris entre 1 et 255 pixels");
    return nullptr;
  }
  try {
    int k = (rayon % 2 == 1) ? rayon : (rayon + 1);
    cv::Mat floute;
    cv::GaussianBlur(img->mat, floute, cv::Size(k, k), 0.0);
    return creer_depuis_mat(floute);
  } catch (const std::exception &ex) {
    definir_erreur(erreur, taille_erreur, ex.what());
    return nullptr;
  }
}

HV_API HumalisImage *hv_bords(const HumalisImage *img, char *erreur, size_t taille_erreur) {
  if (!img || img->mat.empty()) {
    definir_erreur(erreur, taille_erreur, "image vide pour « bords »");
    return nullptr;
  }
  try {
    cv::Mat gris;
    if (img->mat.channels() == 1) gris = img->mat;
    else cv::cvtColor(img->mat, gris, cv::COLOR_BGR2GRAY);
    cv::Mat bords;
    cv::Canny(gris, bords, 50.0, 150.0);
    return creer_depuis_mat(bords);
  } catch (const std::exception &ex) {
    definir_erreur(erreur, taille_erreur, ex.what());
    return nullptr;
  }
}

static bool lire_hexa(const std::string &s, int &r, int &g, int &b) {
  if (s.empty() || s[0] != '#') return false;
  std::string h = s.substr(1);
  if (h.size() == 3) {
    std::string e;
    for (char c : h) { e.push_back(c); e.push_back(c); }
    h = e;
  }
  if (h.size() != 6) return false;
  for (char c : h) if (!std::isxdigit(static_cast<unsigned char>(c))) return false;
  r = std::stoi(h.substr(0, 2), nullptr, 16);
  g = std::stoi(h.substr(2, 2), nullptr, 16);
  b = std::stoi(h.substr(4, 2), nullptr, 16);
  return true;
}

static bool couleur_nommee_rgb(const std::string &nom, int &r, int &g, int &b) {
  if (nom == "rouge")  { r = 198; g = 40;  b = 40;  return true; }
  if (nom == "bleu")   { r = 31;  g = 95;  b = 191; return true; }
  if (nom == "vert")   { r = 46;  g = 125; b = 50;  return true; }
  if (nom == "jaune")  { r = 242; g = 194; b = 0;   return true; }
  if (nom == "orange") { r = 230; g = 81;  b = 0;   return true; }
  if (nom == "violet") { r = 106; g = 63;  b = 181; return true; }
  if (nom == "rose")   { r = 194; g = 24;  b = 91;  return true; }
  if (nom == "gris")   { r = 95;  g = 99;  b = 104; return true; }
  if (nom == "noir")   { r = 29;  g = 29;  b = 31;  return true; }
  if (nom == "blanc")  { r = 255; g = 255; b = 255; return true; }
  return false;
}

HV_API int hv_taches(const HumalisImage *img, const char *couleur, double tolerance,
                     HumalisTache **sortie, size_t *nombre, char *erreur, size_t taille_erreur) {
  if (!sortie || !nombre) return -1;
  *sortie = nullptr;
  *nombre = 0;
  if (!img || img->mat.empty() || !couleur) {
    definir_erreur(erreur, taille_erreur, "image ou couleur absente pour « taches de couleur »");
    return -1;
  }
  try {
    cv::Mat bgr;
    if (img->mat.channels() == 1) cv::cvtColor(img->mat, bgr, cv::COLOR_GRAY2BGR);
    else bgr = img->mat;

    std::string c = minuscule(std::string(couleur));
    cv::Mat masque;
    int r = 0, g = 0, b = 0;
    if (tolerance < 0.0 && couleur_nommee_rgb(c, r, g, b)) {
      /* Mode HSV pour une couleur nommée sans tolérance explicite. */
      cv::Mat hsv;
      cv::cvtColor(bgr, hsv, cv::COLOR_BGR2HSV);
      if (c == "rouge") {
        cv::Mat m1, m2;
        cv::inRange(hsv, cv::Scalar(0, 70, 50), cv::Scalar(10, 255, 255), m1);
        cv::inRange(hsv, cv::Scalar(170, 70, 50), cv::Scalar(179, 255, 255), m2);
        cv::bitwise_or(m1, m2, masque);
      } else if (c == "orange") {
        cv::inRange(hsv, cv::Scalar(11, 70, 50), cv::Scalar(22, 255, 255), masque);
      } else if (c == "jaune") {
        cv::inRange(hsv, cv::Scalar(23, 70, 50), cv::Scalar(35, 255, 255), masque);
      } else if (c == "vert") {
        cv::inRange(hsv, cv::Scalar(36, 70, 50), cv::Scalar(85, 255, 255), masque);
      } else if (c == "bleu") {
        cv::inRange(hsv, cv::Scalar(86, 70, 50), cv::Scalar(130, 255, 255), masque);
      } else if (c == "violet") {
        cv::inRange(hsv, cv::Scalar(131, 50, 40), cv::Scalar(155, 255, 255), masque);
      } else if (c == "rose") {
        cv::inRange(hsv, cv::Scalar(156, 40, 60), cv::Scalar(169, 255, 255), masque);
      } else if (c == "blanc") {
        cv::inRange(hsv, cv::Scalar(0, 0, 210), cv::Scalar(179, 35, 255), masque);
      } else if (c == "noir") {
        cv::inRange(hsv, cv::Scalar(0, 0, 0), cv::Scalar(179, 255, 45), masque);
      } else { /* gris */
        cv::inRange(hsv, cv::Scalar(0, 0, 46), cv::Scalar(179, 35, 209), masque);
      }
    } else {
      if (!lire_hexa(c, r, g, b) && !couleur_nommee_rgb(c, r, g, b)) {
        definir_erreur(erreur, taille_erreur, "couleur inconnue pour la vision : " + c);
        return -1;
      }
      double tol = tolerance < 0.0 ? 30.0 : std::clamp(tolerance, 0.0, 255.0);
      int itol = static_cast<int>(std::lround(tol));
      cv::Scalar bas(std::max(0, b - itol), std::max(0, g - itol), std::max(0, r - itol));
      cv::Scalar haut(std::min(255, b + itol), std::min(255, g + itol), std::min(255, r + itol));
      cv::inRange(bgr, bas, haut, masque);
    }

    cv::Mat labels, stats, centroids;
    int n = cv::connectedComponentsWithStats(masque, labels, stats, centroids, 8, CV_32S);
    std::vector<HumalisTache> taches;
    for (int i = 1; i < n; i++) {
      int aire = stats.at<int>(i, cv::CC_STAT_AREA);
      if (aire < 4) continue;
      HumalisTache t;
      t.surface = static_cast<double>(aire);
      t.centre_x = centroids.at<double>(i, 0);
      t.centre_y = centroids.at<double>(i, 1);
      t.boite_x = static_cast<double>(stats.at<int>(i, cv::CC_STAT_LEFT));
      t.boite_y = static_cast<double>(stats.at<int>(i, cv::CC_STAT_TOP));
      t.boite_largeur = static_cast<double>(stats.at<int>(i, cv::CC_STAT_WIDTH));
      t.boite_hauteur = static_cast<double>(stats.at<int>(i, cv::CC_STAT_HEIGHT));
      taches.push_back(t);
    }
    std::sort(taches.begin(), taches.end(), [](const HumalisTache &a, const HumalisTache &b) {
      if (a.surface != b.surface) return a.surface > b.surface;
      if (a.boite_x != b.boite_x) return a.boite_x < b.boite_x;
      return a.boite_y < b.boite_y;
    });
    if (!taches.empty()) {
      *sortie = static_cast<HumalisTache *>(std::malloc(taches.size() * sizeof(HumalisTache)));
      if (!*sortie) {
        definir_erreur(erreur, taille_erreur, "mémoire insuffisante");
        return -1;
      }
      std::memcpy(*sortie, taches.data(), taches.size() * sizeof(HumalisTache));
      *nombre = taches.size();
    }
    return 0;
  } catch (const std::exception &ex) {
    definir_erreur(erreur, taille_erreur, ex.what());
    return -1;
  }
}

HV_API void hv_liberer_taches(HumalisTache *taches) {
  std::free(taches);
}

HV_API int hv_lignes(const HumalisImage *img, HumalisLigne **sortie, size_t *nombre, char *erreur, size_t taille_erreur) {
  if (!sortie || !nombre) return -1;
  *sortie = nullptr;
  *nombre = 0;
  if (!img || img->mat.empty()) {
    definir_erreur(erreur, taille_erreur, "image vide pour « lignes »");
    return -1;
  }
  try {
    cv::Mat gris;
    if (img->mat.channels() == 1) gris = img->mat;
    else cv::cvtColor(img->mat, gris, cv::COLOR_BGR2GRAY);

    /* Si l'image n'est pas déjà une carte binaire de contours (0 / 255), appliquer Canny. */
    bool deja_binaire = true;
    for (int y = 0; y < gris.rows && deja_binaire; y++) {
      const uint8_t *ligne = gris.ptr<uint8_t>(y);
      for (int x = 0; x < gris.cols; x++) {
        if (ligne[x] != 0 && ligne[x] != 255) { deja_binaire = false; break; }
      }
    }
    cv::Mat bords;
    if (deja_binaire) bords = gris;
    else cv::Canny(gris, bords, 50.0, 150.0);

    std::vector<cv::Vec4i> segs;
    cv::HoughLinesP(bords, segs, 1.0, CV_PI / 180.0, 30, 20.0, 10.0);
    std::vector<HumalisLigne> lignes;
    lignes.reserve(segs.size());
    for (const auto &s : segs) {
      HumalisLigne l;
      l.debut_x = static_cast<double>(s[0]);
      l.debut_y = static_cast<double>(s[1]);
      l.fin_x = static_cast<double>(s[2]);
      l.fin_y = static_cast<double>(s[3]);
      l.angle = std::atan2(l.fin_y - l.debut_y, l.fin_x - l.debut_x) * (180.0 / CV_PI);
      lignes.push_back(l);
    }
    auto len2 = [](const HumalisLigne &l) {
      double dx = l.fin_x - l.debut_x, dy = l.fin_y - l.debut_y;
      return dx * dx + dy * dy;
    };
    std::sort(lignes.begin(), lignes.end(), [&](const HumalisLigne &a, const HumalisLigne &b) {
      double la = len2(a), lb = len2(b);
      if (la != lb) return la > lb;
      if (a.debut_x != b.debut_x) return a.debut_x < b.debut_x;
      return a.debut_y < b.debut_y;
    });
    if (!lignes.empty()) {
      *sortie = static_cast<HumalisLigne *>(std::malloc(lignes.size() * sizeof(HumalisLigne)));
      if (!*sortie) {
        definir_erreur(erreur, taille_erreur, "mémoire insuffisante");
        return -1;
      }
      std::memcpy(*sortie, lignes.data(), lignes.size() * sizeof(HumalisLigne));
      *nombre = lignes.size();
    }
    return 0;
  } catch (const std::exception &ex) {
    definir_erreur(erreur, taille_erreur, ex.what());
    return -1;
  }
}

HV_API void hv_liberer_lignes(HumalisLigne *lignes) {
  std::free(lignes);
}

static HumalisCodeQr fabriquer_qr(const std::string &texte, const cv::Point2f pts[4]) {
  HumalisCodeQr q;
  q.texte = static_cast<char *>(std::malloc(texte.size() + 1));
  if (q.texte) {
    std::memcpy(q.texte, texte.data(), texte.size());
    q.texte[texte.size()] = '\0';
  }
  double min_x = pts[0].x, max_x = pts[0].x, min_y = pts[0].y, max_y = pts[0].y;
  double sx = 0.0, sy = 0.0;
  for (int k = 0; k < 4; k++) {
    min_x = std::min(min_x, static_cast<double>(pts[k].x));
    max_x = std::max(max_x, static_cast<double>(pts[k].x));
    min_y = std::min(min_y, static_cast<double>(pts[k].y));
    max_y = std::max(max_y, static_cast<double>(pts[k].y));
    sx += pts[k].x;
    sy += pts[k].y;
  }
  q.centre_x = sx / 4.0;
  q.centre_y = sy / 4.0;
  q.boite_x = min_x;
  q.boite_y = min_y;
  q.boite_largeur = max_x - min_x;
  q.boite_hauteur = max_y - min_y;
  return q;
}

HV_API int hv_codes_qr(const HumalisImage *img, HumalisCodeQr **sortie, size_t *nombre, char *erreur, size_t taille_erreur) {
  if (!sortie || !nombre) return -1;
  *sortie = nullptr;
  *nombre = 0;
  if (!img || img->mat.empty()) {
    definir_erreur(erreur, taille_erreur, "image vide pour « codes qr »");
    return -1;
  }
  try {
    cv::QRCodeDetector detecteur;
    std::vector<std::string> textes;
    std::vector<cv::Point2f> points;
    std::vector<HumalisCodeQr> resultats;
    if (detecteur.detectAndDecodeMulti(img->mat, textes, points) && !textes.empty()) {
      for (size_t i = 0; i < textes.size(); i++) {
        if (textes[i].empty() || (i + 1) * 4 > points.size()) continue;
        resultats.push_back(fabriquer_qr(textes[i], &points[i * 4]));
      }
    }
    if (resultats.empty()) {
      std::vector<cv::Point2f> pts_un;
      std::string un = detecteur.detectAndDecode(img->mat, pts_un);
      if (!un.empty() && pts_un.size() == 4) {
        resultats.push_back(fabriquer_qr(un, pts_un.data()));
      }
    }
    if (!resultats.empty()) {
      *sortie = static_cast<HumalisCodeQr *>(std::malloc(resultats.size() * sizeof(HumalisCodeQr)));
      if (!*sortie) {
        for (auto &q : resultats) std::free(q.texte);
        definir_erreur(erreur, taille_erreur, "mémoire insuffisante");
        return -1;
      }
      std::memcpy(*sortie, resultats.data(), resultats.size() * sizeof(HumalisCodeQr));
      *nombre = resultats.size();
    }
    return 0;
  } catch (const std::exception &ex) {
    definir_erreur(erreur, taille_erreur, ex.what());
    return -1;
  }
}

HV_API void hv_liberer_codes_qr(HumalisCodeQr *codes, size_t nombre) {
  if (!codes) return;
  for (size_t i = 0; i < nombre; i++) std::free(codes[i].texte);
  std::free(codes);
}

HV_API int hv_pixel(const HumalisImage *img, int x, int y, HumalisPixel *sortie, char *erreur, size_t taille_erreur) {
  if (!sortie) return -1;
  if (!img || img->mat.empty()) {
    definir_erreur(erreur, taille_erreur, "image vide pour « pixel »");
    return -1;
  }
  if (x < 0 || y < 0 || x >= img->mat.cols || y >= img->mat.rows) {
    definir_erreur(erreur, taille_erreur,
      "position de pixel (" + std::to_string(x) + ", " + std::to_string(y) + ") hors de l'image (" +
      std::to_string(img->mat.cols) + "x" + std::to_string(img->mat.rows) + ")");
    return -1;
  }
  if (img->mat.channels() == 1) {
    int v = img->mat.at<uint8_t>(y, x);
    sortie->rouge = v;
    sortie->vert = v;
    sortie->bleu = v;
  } else {
    cv::Vec3b p = img->mat.at<cv::Vec3b>(y, x);
    sortie->rouge = p[2];
    sortie->vert = p[1];
    sortie->bleu = p[0];
  }
  return 0;
}

HV_API int hv_encoder(const HumalisImage *img, const char *extension, uint8_t **sortie, size_t *taille, char *erreur, size_t taille_erreur) {
  if (!sortie || !taille) return -1;
  *sortie = nullptr;
  *taille = 0;
  if (!img || img->mat.empty()) {
    definir_erreur(erreur, taille_erreur, "image vide pour l'encodage");
    return -1;
  }
  std::string ext = extension ? minuscule(extension) : ".png";
  if (!extension_permise(ext)) {
    definir_erreur(erreur, taille_erreur, "format d'encodage non autorisé : " + ext);
    return -1;
  }
  try {
    std::vector<uint8_t> buf;
    if (!cv::imencode(ext, img->mat, buf) || buf.empty()) {
      definir_erreur(erreur, taille_erreur, "impossible d'encoder l'image au format " + ext);
      return -1;
    }
    *sortie = static_cast<uint8_t *>(std::malloc(buf.size()));
    if (!*sortie) {
      definir_erreur(erreur, taille_erreur, "mémoire insuffisante");
      return -1;
    }
    std::memcpy(*sortie, buf.data(), buf.size());
    *taille = buf.size();
    return 0;
  } catch (const std::exception &ex) {
    definir_erreur(erreur, taille_erreur, ex.what());
    return -1;
  }
}

HV_API void hv_liberer_octets(uint8_t *octets) {
  std::free(octets);
}

HV_API int hv_enregistrer(const HumalisImage *img, const char *chemin, char *erreur, size_t taille_erreur) {
  std::string ext;
  if (!chemin_image_sur(chemin, ext, erreur, taille_erreur)) return -1;
  uint8_t *octets = nullptr;
  size_t taille = 0;
  if (hv_encoder(img, ext.c_str(), &octets, &taille, erreur, taille_erreur) != 0) return -1;
  FILE *f = std::fopen(chemin, "wb");
  if (!f) {
    hv_liberer_octets(octets);
    definir_erreur(erreur, taille_erreur, std::string("impossible d'ouvrir « ") + chemin + " » en écriture");
    return -1;
  }
  size_t ecrit = std::fwrite(octets, 1, taille, f);
  std::fclose(f);
  hv_liberer_octets(octets);
  if (ecrit != taille) {
    definir_erreur(erreur, taille_erreur, std::string("écriture incomplète de « ") + chemin + " »");
    return -1;
  }
  return 0;
}
`;

/**
 * Pont Emscripten (`vision_humalis_web.cpp`) autour de la MÊME enveloppe C (`humalis-vision.h` / `humalis-vision.cpp`)
 * pour web, bureau (Electron) et serveur Node : garantit des résultats strictement identiques à la cible C et à ROS 2.
 */
export const VISION_HUMALIS_WEB_CPP = String.raw`// Produit par Humalis : OpenCV 5.1.0 en WebAssembly (licence Apache 2.0), même enveloppe C que la cible C et ROS 2.
#include "humalis-vision.h"

#include <emscripten/bind.h>
#include <emscripten/val.h>

#include <cstdint>
#include <memory>
#include <string>
#include <vector>

using emscripten::val;

static val erreur_js(const char *msg) {
  val r = val::object();
  r.set("ok", false);
  r.set("erreur", std::string(msg && msg[0] ? msg : "erreur de vision"));
  return r;
}

static val vers_uint8array(const uint8_t *donnees, size_t taille) {
  val arr = val::global("Uint8Array").new_(taille);
  if (taille > 0) {
    val vue = val(emscripten::typed_memory_view(taille, donnees));
    arr.call<void>("set", vue);
  }
  return arr;
}

static std::vector<uint8_t> depuis_octets_js(const val &octets) {
  return emscripten::convertJSArrayToNumberVector<uint8_t>(octets);
}

static HumalisImage *decoder_ou_erreur(const val &octets, char *err, size_t n_err) {
  std::vector<uint8_t> v = depuis_octets_js(octets);
  return hv_decoder(v.data(), v.size(), err, n_err);
}

static val image_en_resultat(const HumalisImage *img, const char *ext = ".png") {
  char err[512] = {0};
  uint8_t *out = nullptr;
  size_t taille = 0;
  if (hv_encoder(img, ext, &out, &taille, err, sizeof(err)) != 0) return erreur_js(err);
  val r = val::object();
  r.set("ok", true);
  r.set("largeur", hv_largeur(img));
  r.set("hauteur", hv_hauteur(img));
  r.set("octets", vers_uint8array(out, taille));
  hv_liberer_octets(out);
  return r;
}

static val js_infos(const val &octets) {
  char err[512] = {0};
  HumalisImage *img = decoder_ou_erreur(octets, err, sizeof(err));
  if (!img) return erreur_js(err);
  val r = val::object();
  r.set("ok", true);
  r.set("largeur", hv_largeur(img));
  r.set("hauteur", hv_hauteur(img));
  hv_liberer_image(img);
  return r;
}

static val js_gris(const val &octets) {
  char err[512] = {0};
  HumalisImage *img = decoder_ou_erreur(octets, err, sizeof(err));
  if (!img) return erreur_js(err);
  HumalisImage *res = hv_gris(img, err, sizeof(err));
  hv_liberer_image(img);
  if (!res) return erreur_js(err);
  val out = image_en_resultat(res);
  hv_liberer_image(res);
  return out;
}

static val js_redimensionner(const val &octets, int largeur, int hauteur) {
  char err[512] = {0};
  HumalisImage *img = decoder_ou_erreur(octets, err, sizeof(err));
  if (!img) return erreur_js(err);
  HumalisImage *res = hv_redimensionner(img, largeur, hauteur, err, sizeof(err));
  hv_liberer_image(img);
  if (!res) return erreur_js(err);
  val out = image_en_resultat(res);
  hv_liberer_image(res);
  return out;
}

static val js_flou(const val &octets, int rayon) {
  char err[512] = {0};
  HumalisImage *img = decoder_ou_erreur(octets, err, sizeof(err));
  if (!img) return erreur_js(err);
  HumalisImage *res = hv_flou(img, rayon, err, sizeof(err));
  hv_liberer_image(img);
  if (!res) return erreur_js(err);
  val out = image_en_resultat(res);
  hv_liberer_image(res);
  return out;
}

static val js_bords(const val &octets) {
  char err[512] = {0};
  HumalisImage *img = decoder_ou_erreur(octets, err, sizeof(err));
  if (!img) return erreur_js(err);
  HumalisImage *res = hv_bords(img, err, sizeof(err));
  hv_liberer_image(img);
  if (!res) return erreur_js(err);
  val out = image_en_resultat(res);
  hv_liberer_image(res);
  return out;
}

static val js_taches(const val &octets, const std::string &couleur, double tolerance) {
  char err[512] = {0};
  HumalisImage *img = decoder_ou_erreur(octets, err, sizeof(err));
  if (!img) return erreur_js(err);
  HumalisTache *taches = nullptr;
  size_t n = 0;
  int rc = hv_taches(img, couleur.c_str(), tolerance, &taches, &n, err, sizeof(err));
  hv_liberer_image(img);
  if (rc != 0) return erreur_js(err);
  val liste = val::array();
  for (size_t i = 0; i < n; i++) {
    val item = val::object();
    val centre = val::object();
    centre.set("x", taches[i].centre_x);
    centre.set("y", taches[i].centre_y);
    val boite = val::object();
    boite.set("x", taches[i].boite_x);
    boite.set("y", taches[i].boite_y);
    boite.set("largeur", taches[i].boite_largeur);
    boite.set("hauteur", taches[i].boite_hauteur);
    item.set("centre", centre);
    item.set("surface", taches[i].surface);
    item.set("boite", boite);
    liste.set(i, item);
  }
  hv_liberer_taches(taches);
  val r = val::object();
  r.set("ok", true);
  r.set("taches", liste);
  return r;
}

static val js_lignes(const val &octets) {
  char err[512] = {0};
  HumalisImage *img = decoder_ou_erreur(octets, err, sizeof(err));
  if (!img) return erreur_js(err);
  HumalisLigne *lignes = nullptr;
  size_t n = 0;
  int rc = hv_lignes(img, &lignes, &n, err, sizeof(err));
  hv_liberer_image(img);
  if (rc != 0) return erreur_js(err);
  val liste = val::array();
  for (size_t i = 0; i < n; i++) {
    val item = val::object();
    val debut = val::object();
    debut.set("x", lignes[i].debut_x);
    debut.set("y", lignes[i].debut_y);
    val fin = val::object();
    fin.set("x", lignes[i].fin_x);
    fin.set("y", lignes[i].fin_y);
    item.set("debut", debut);
    item.set("fin", fin);
    item.set("angle", lignes[i].angle);
    liste.set(i, item);
  }
  hv_liberer_lignes(lignes);
  val r = val::object();
  r.set("ok", true);
  r.set("lignes", liste);
  return r;
}

static val js_codes_qr(const val &octets) {
  char err[512] = {0};
  HumalisImage *img = decoder_ou_erreur(octets, err, sizeof(err));
  if (!img) return erreur_js(err);
  HumalisCodeQr *codes = nullptr;
  size_t n = 0;
  int rc = hv_codes_qr(img, &codes, &n, err, sizeof(err));
  hv_liberer_image(img);
  if (rc != 0) return erreur_js(err);
  val liste = val::array();
  for (size_t i = 0; i < n; i++) {
    val item = val::object();
    val centre = val::object();
    centre.set("x", codes[i].centre_x);
    centre.set("y", codes[i].centre_y);
    val boite = val::object();
    boite.set("x", codes[i].boite_x);
    boite.set("y", codes[i].boite_y);
    boite.set("largeur", codes[i].boite_largeur);
    boite.set("hauteur", codes[i].boite_hauteur);
    item.set("texte", std::string(codes[i].texte ? codes[i].texte : ""));
    item.set("centre", centre);
    item.set("boite", boite);
    liste.set(i, item);
  }
  hv_liberer_codes_qr(codes, n);
  val r = val::object();
  r.set("ok", true);
  r.set("codes", liste);
  return r;
}

static val js_pixel(const val &octets, int x, int y) {
  char err[512] = {0};
  HumalisImage *img = decoder_ou_erreur(octets, err, sizeof(err));
  if (!img) return erreur_js(err);
  HumalisPixel p;
  int rc = hv_pixel(img, x, y, &p, err, sizeof(err));
  hv_liberer_image(img);
  if (rc != 0) return erreur_js(err);
  val pixel = val::object();
  pixel.set("rouge", p.rouge);
  pixel.set("vert", p.vert);
  pixel.set("bleu", p.bleu);
  val r = val::object();
  r.set("ok", true);
  r.set("pixel", pixel);
  return r;
}

static val js_encoder(const val &octets, const std::string &extension) {
  char err[512] = {0};
  HumalisImage *img = decoder_ou_erreur(octets, err, sizeof(err));
  if (!img) return erreur_js(err);
  val out = image_en_resultat(img, extension.c_str());
  hv_liberer_image(img);
  return out;
}

EMSCRIPTEN_BINDINGS(vision_humalis) {
  emscripten::function("infos", &js_infos);
  emscripten::function("gris", &js_gris);
  emscripten::function("redimensionner", &js_redimensionner);
  emscripten::function("flou", &js_flou);
  emscripten::function("bords", &js_bords);
  emscripten::function("taches", &js_taches);
  emscripten::function("lignes", &js_lignes);
  emscripten::function("codesQr", &js_codes_qr);
  emscripten::function("pixel", &js_pixel);
  emscripten::function("encoder", &js_encoder);
}
`;
