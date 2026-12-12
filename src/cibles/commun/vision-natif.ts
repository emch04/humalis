/**
 * OpenCV 5.1.0 (licence Apache 2.0, https://github.com/opencv/opencv) pour la vision (Zone 5, étape S7) :
 * - C et ROS 2 : enveloppe C (`humalis-vision.h` / `humalis-vision.cpp`, `extern "C"`) autour d'OpenCV 5.1.0 réduit
 *   (modules core, imgproc, objdetect, imgcodecs) ;
 * - web, bureau et serveur Node : WebAssembly construit depuis les mêmes sources et la même enveloppe C++ par
 *   `scripts/construire-vision-web.mjs` (emsdk épinglé), livré dans `ressources/vision-web/` ;
 * - Apple : `opencv2.xcframework` (iPhone, simulateur, Mac), construit sur le Mac du développeur depuis les mêmes sources ;
 * - Android : SDK Android officiel 5.1.0 (`opencv-5.1.0-android-sdk.zip`), empreinte SHA-256 épinglée ;
 * - Windows : la même enveloppe C compilée en DLL (`humalis-vision.dll`) et appelée par P/Invoke depuis C#.
 *
 * Sécurité (§ 8) : dimensions largeur × hauteur bornées (8192 max, 67 108 864 pixels max) AVANT décodage par lecture
 * de l'en-tête binaire, formats permis listés (PNG, JPEG, BMP, WebP), chemins relatifs dans le projet uniquement.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, platform } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dossierCacheHumalis, VERSION_EMSDK } from './whisper-natif.js';
import { TRANCHES_APPLE, cmakePourTranche, contientTranches } from './xcframework-apple.js';

export { dossierCacheHumalis, VERSION_EMSDK };

export const VERSION_OPENCV = '5.1.0';

/** Sources officielles OpenCV 5.1.0 (tag GitHub opencv/opencv 5.1.0, 6 nov. 2026). */
export const ADRESSE_SOURCES_OPENCV = `https://github.com/opencv/opencv/archive/refs/tags/${VERSION_OPENCV}.tar.gz`;
export const EMPREINTE_SOURCES_OPENCV = '638c1dae7e37e45afea21aa217dc667ad7cf57acc66cdf652c074f1e0e5ad6d2';

/** SDK Android officiel OpenCV 5.1.0. */
export const ADRESSE_OPENCV_ANDROID = `https://github.com/opencv/opencv/releases/download/${VERSION_OPENCV}/opencv-${VERSION_OPENCV}-android-sdk.zip`;
export const EMPREINTE_OPENCV_ANDROID = '24db86c14db3246bff8a8adc2ed97d59c8227a11c7a32bed189f2c2c04e552a4';

/** Bibliothèque Windows officielle OpenCV 5.1.0 (x64 et arm64). */
export const ADRESSE_OPENCV_WINDOWS_X64 = `https://github.com/opencv/opencv/releases/download/${VERSION_OPENCV}/opencv-${VERSION_OPENCV}-windows.exe`;
export const EMPREINTE_OPENCV_WINDOWS_X64 = '7f3365154dcc3543eb75855e9dd1e144e94c7f666be16ed2e563faa5d93b0b7b';
export const ADRESSE_OPENCV_WINDOWS_ARM64 = `https://github.com/opencv/opencv/releases/download/${VERSION_OPENCV}/opencv-${VERSION_OPENCV}-windows-arm64.exe`;
export const EMPREINTE_OPENCV_WINDOWS_ARM64 = '171f06fbb234da354811088651bfc350b11081d581c03512aee53d6ff0935eff';

/** Variante du module WebAssembly de vision : le noyau léger (sans dnn), ou le module complet (noyau + dnn). */
export type VarianteVisionWeb = 'noyau' | 'dnn';

/** Empreintes des fichiers du noyau WebAssembly (sans dnn ni protobuf) dans ressources/vision-web/. */
export const FICHIERS_VISION_WEB_NOYAU: Readonly<Record<string, string>> = {
  'vision-humalis.js': '8d9301aefdcf2d710e5fe70ed4472bc1a11aaeceafd96034a36e42913d987f2c',
  'vision-humalis.wasm': '159339982c5a6424a5ce1963e684409a26e0406693e90e4b51228c08fdcb4626',
  LICENSE: 'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30',
  'LICENCES-TIERCES.txt': 'f1452b2c3808d80011a22b65362ac16e6f9cf6e95c31dd0ec0aecb76a18b3c64',
};

/** Empreintes des fichiers du module WebAssembly complet (noyau + dnn + protobuf) dans ressources/vision-web/. */
export const FICHIERS_VISION_WEB_DNN: Readonly<Record<string, string>> = {
  'vision-humalis-dnn.js': '4182d9429bceaa6a1e166293355a57b143201efd085d95272c09272c722c0261',
  'vision-humalis-dnn.wasm': 'b1f920b585ce2b33add2d8c92379859967031cc8b88ecd5b24f0a8f1ce87ba92',
  LICENSE: 'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30',
  'LICENCES-TIERCES-DNN.txt': 'a23510d1840047c19c0cfe546647db42e663abfd0e7aadfa5c088bd92e28e751',
};

/** Empreintes de tous les fichiers WebAssembly livrés dans ressources/vision-web/ (scripts/construire-vision-web.mjs). */
export const FICHIERS_VISION_WEB: Readonly<Record<string, string>> = {
  ...FICHIERS_VISION_WEB_NOYAU,
  ...FICHIERS_VISION_WEB_DNN,
};

/** Empreintes attendues pour la variante demandée (« noyau » ou « dnn »). */
export function fichiersAttendusVisionWeb(variante: VarianteVisionWeb = 'noyau'): Readonly<Record<string, string>> {
  return variante === 'dnn' ? FICHIERS_VISION_WEB_DNN : FICHIERS_VISION_WEB_NOYAU;
}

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

const OPTIONS_OPENCV_ETEINTES = ['BUILD_SHARED_LIBS', 'BUILD_TESTS', 'BUILD_PERF_TESTS', 'BUILD_EXAMPLES', 'BUILD_APPS', 'BUILD_opencv_apps', 'BUILD_JAVA', 'BUILD_opencv_python2', 'BUILD_opencv_python3',
  'BUILD_opencv_js', 'BUILD_OBJC', 'WITH_OPENCL', 'WITH_IPP', 'WITH_ITT', 'WITH_EIGEN', 'WITH_LAPACK', 'WITH_TIFF', 'WITH_OPENEXR', 'WITH_OPENJPEG', 'WITH_JASPER', 'WITH_AVIF', 'WITH_IMGCODEC_HDR',
  'WITH_IMGCODEC_SUNRASTER', 'WITH_IMGCODEC_PXM', 'WITH_IMGCODEC_PFM', 'WITH_FLATBUFFERS', 'UPDATE_PROTO_FILES', 'WITH_ONNXRUNTIME', 'WITH_KLEIDICV', 'OPENCV_ALLOW_DOWNLOADS', 'WITH_VTK', 'WITH_FFMPEG',
  'WITH_GSTREAMER', 'WITH_AVFOUNDATION', 'WITH_1394', 'WITH_ADE', 'WITH_TBB', 'WITH_OPENMP', 'WITH_OBSENSOR', 'OPENCV_GENERATE_PKGCONFIG'];
const OPTIONS_OPENCV_ALLUMEES = ['WITH_PROTOBUF', 'BUILD_PROTOBUF', 'WITH_QUIRC', 'BUILD_ZLIB', 'BUILD_PNG', 'BUILD_JPEG', 'BUILD_WEBP', 'WITH_PNG', 'WITH_JPEG', 'WITH_WEBP'];

/**
 * OpenCV 5.1.0 pour Apple : `opencv2.xcframework` (iPhone et iPad, simulateur, Mac), construit une fois depuis les sources
 * vérifiées et gardé dans le cache. L'archive officielle d'OpenCV n'a ni le simulateur des Mac à puce Apple, ni le Mac, et Xcode
 * ne l'accepte pas comme bibliothèque d'un paquet.
 */
export function preparerOpenCvApple(dire: (message: string) => void = () => {}): string {
  const parent = join(dossierCacheHumalis(), 'opencv');
  const destination = join(parent, `apple-xcframework-${VERSION_OPENCV}`, 'opencv2.xcframework');
  if (contientTranches(destination)) return destination;
  if (platform() !== 'darwin') throw new Error('la vision sur iPhone, iPad et Mac demande de compiler sur un Mac avec Xcode.');
  try {
    execFileSync('cmake', ['--version'], { stdio: 'ignore' });
  } catch {
    throw new Error("la vision sur iPhone, iPad et Mac demande CMake pour construire OpenCV, une seule fois : installez-le (cmake.org, ou « brew install cmake »), puis recompilez.");
  }
  const sources = preparerSourcesOpenCv(dire);
  const jobs = String(Math.max(1, Math.min(cpus().length, 6)));
  const args = ['-create-xcframework'];
  for (const tranche of TRANCHES_APPLE) {
    const construction = join(parent, `build-apple-${VERSION_OPENCV}-${tranche}`);
    const installe = join(parent, `install-apple-${VERSION_OPENCV}-${tranche}`);
    const bibliotheque = join(installe, 'libopencv2.a');
    if (!existsSync(bibliotheque)) {
      dire(`Construction d'OpenCV ${VERSION_OPENCV} pour ${{ iphoneos: 'iPhone et iPad', iphonesimulator: 'le simulateur', macos: 'le Mac' }[tranche]}, une seule fois (quelques minutes)…`);
      rmSync(installe, { recursive: true, force: true });
      const lancer = (programme: string, arguments_: string[]) => {
        try {
          execFileSync(programme, arguments_, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 });
        } catch (e) {
          const { stdout, stderr } = e as { stdout?: Buffer; stderr?: Buffer };
          const fautes = `${stdout ?? ''}\n${stderr ?? ''}`.split('\n').filter((l) => /error|erreur/i.test(l)).slice(0, 5).join('\n');
          throw new Error(`OpenCV ${VERSION_OPENCV} n'a pas pu être construit pour Apple (${tranche}).\n${fautes}`);
        }
      };
      lancer('cmake', ['-S', sources, '-B', construction, '-DCMAKE_BUILD_TYPE=Release', `-DCMAKE_INSTALL_PREFIX=${installe}`, '-DBUILD_LIST=core,imgproc,objdetect,imgcodecs,calib,video,dnn',
        ...cmakePourTranche(tranche), ...OPTIONS_OPENCV_ETEINTES.map((o) => `-D${o}=OFF`), ...OPTIONS_OPENCV_ALLUMEES.map((o) => `-D${o}=ON`)]);
      // Ni la date, ni les dossiers de cette machine dans l'application.
      const fiche = join(construction, 'modules', 'core', 'version_string.inc');
      if (existsSync(fiche)) writeFileSync(fiche, `"OpenCV ${VERSION_OPENCV} (Humalis, Apple)\\n"`);
      const dossiers = join(construction, 'opencv_data_config.hpp');
      if (existsSync(dossiers)) writeFileSync(dossiers, ['INSTALL_PREFIX', 'DATA_INSTALL_PATH', 'BUILD_DIR', 'DATA_BUILD_DIR_SEARCH_PATHS', 'INSTALL_DATA_DIR_RELATIVE'].map((n) => `#define OPENCV_${n} ""\n`).join(''));
      lancer('cmake', ['--build', construction, '-j', jobs]);
      lancer('cmake', ['--install', construction]);
      const statiques = (readdirSync(installe, { recursive: true }) as string[]).filter((f) => f.endsWith('.a')).map((f) => join(installe, f));
      lancer('xcrun', ['libtool', '-static', '-no_warning_for_no_symbols', '-o', `${bibliotheque}.part`, ...statiques]);
      renameSync(`${bibliotheque}.part`, bibliotheque);
      rmSync(construction, { recursive: true, force: true });
    }
    const enTetes = existsSync(join(installe, 'include', 'opencv5')) ? join(installe, 'include', 'opencv5') : join(installe, 'include');
    args.push('-library', bibliotheque, '-headers', enTetes);
  }
  rmSync(destination, { recursive: true, force: true });
  mkdirSync(join(destination, '..'), { recursive: true });
  execFileSync('xcodebuild', [...args, '-output', destination], { stdio: 'pipe' });
  return destination;
}

/** Les licences d'OpenCV et des composants qu'il embarque pour Apple, en un texte à joindre au projet. */
export function licencesOpenCvApple(): string {
  const parent = join(dossierCacheHumalis(), 'opencv');
  const embarquees = join(parent, `install-apple-${VERSION_OPENCV}-macos`, 'share', 'licenses', 'opencv5');
  const sources = join(parent, `sources-${VERSION_OPENCV}`, `opencv-${VERSION_OPENCV}`);
  const fichiers: [string, string][] = [['OpenCV (Apache 2.0)', join(sources, 'LICENSE')], ['libwebp', join(sources, '3rdparty', 'libwebp', 'COPYING')],
    ...(existsSync(embarquees) ? readdirSync(embarquees).sort().map((f): [string, string] => [f, join(embarquees, f)]) : [])];
  return fichiers.filter(([, f]) => existsSync(f)).map(([nom, f]) => `${'='.repeat(72)}\n${nom}\n${'='.repeat(72)}\n\n${readFileSync(f, 'utf8').trim()}\n`).join('\n');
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

/**
 * Lit et vérifie les empreintes SHA-256 des fichiers WebAssembly d'OpenCV livrés dans le paquet
 * pour la variante demandée (« noyau » sans dnn, ou « dnn » avec noyau + dnn).
 */
export function lireVisionWeb(variante: VarianteVisionWeb = 'noyau', dossier = dossierVisionWeb()): Map<string, Buffer> {
  const attendus = fichiersAttendusVisionWeb(variante);
  const fichiers = new Map<string, Buffer>();
  for (const [nom, sha] of Object.entries(attendus)) {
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
 * humalis-vision.h : enveloppe C (extern "C") autour d'OpenCV 5.1.0 pour Humalis (Zone 5, étapes S7 et S8).
 * Modules OpenCV requis : core, imgproc, objdetect, imgcodecs, calib, geometry, video, dnn.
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

typedef struct {
  int numero;
  double coins_x[4];
  double coins_y[4];
  double centre_x;
  double centre_y;
  int a_pose;
  double pos_x;
  double pos_y;
  double pos_z;
  double orient_x;
  double orient_y;
  double orient_z;
} HumalisMarqueur;

typedef struct {
  int largeur;
  int hauteur;
  double fx;
  double fy;
  double cx;
  double cy;
  double matrice[9];
  double distorsion[5];
  double erreur;
} HumalisEtalonnage;

typedef struct {
  char *etiquette;
  double confiance;
  double boite_x;
  double boite_y;
  double boite_largeur;
  double boite_hauteur;
} HumalisObjet;

typedef struct {
  double x;
  double y;
  double amplitude;
  double angle;
} HumalisMouvement;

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

/* Étalonnage de caméra sur une liste d'images d'un damier (colonnes x lignes cases, taille d'une case en mètres).
 * Active automatiquement l'étalonnage obtenu pour la pose 3D des marqueurs. */
HV_API int hv_etalonner_camera(const HumalisImage *const *images, size_t nb_images,
                               int colonnes_cases, int lignes_cases, double taille_case_m,
                               HumalisEtalonnage *sortie, char *erreur, size_t taille_erreur);

/* Définit ou efface l'étalonnage actif de la caméra (taille_marqueur_m <= 0 => 0,05 m par défaut). */
HV_API int hv_definir_etalonnage(const HumalisEtalonnage *etalonnage, double taille_marqueur_m,
                                 char *erreur, size_t taille_erreur);
HV_API void hv_effacer_etalonnage(void);

/* Détection des marqueurs ArUco et AprilTag ; calcule position (m) et orientation (°) si la caméra est étalonnée. */
HV_API int hv_marqueurs(const HumalisImage *img, HumalisMarqueur **sortie, size_t *nombre,
                        char *erreur, size_t taille_erreur);
HV_API void hv_liberer_marqueurs(HumalisMarqueur *marqueurs);

/* Détection d'objets par un modèle ONNX (cv::dnn::readNetFromONNX) vérifié par son empreinte SHA-256.
 * etiquettes_lignes (optionnel, noms séparés par '\n') remplace les 80 classes COCO par défaut. */
HV_API int hv_objets(const HumalisImage *img, const uint8_t *modele_octets, size_t modele_taille,
                     const char *sha256_attendu, const char *etiquettes_lignes,
                     HumalisObjet **sortie, size_t *nombre, char *erreur, size_t taille_erreur);
HV_API int hv_objets_fichier(const HumalisImage *img, const char *chemin_modele,
                             const char *sha256_attendu, const char *etiquettes_lignes,
                             HumalisObjet **sortie, size_t *nombre, char *erreur, size_t taille_erreur);
HV_API void hv_liberer_objets(HumalisObjet *objets, size_t nombre);

/* Flux optique moyen (Farneback, en pixels) entre deux images de même taille. */
HV_API int hv_mouvement(const HumalisImage *img1, const HumalisImage *img2,
                        HumalisMouvement *sortie, char *erreur, size_t taille_erreur);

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
#include <opencv2/calib.hpp>
#ifndef HUMALIS_VISION_SANS_DNN
#include <opencv2/dnn.hpp>
#endif
#include <opencv2/geometry.hpp>
#include <opencv2/imgcodecs.hpp>
#include <opencv2/imgproc.hpp>
#include <opencv2/objdetect.hpp>
#include <opencv2/objdetect/aruco_detector.hpp>
#include <opencv2/video/tracking.hpp>

#include <algorithm>
#include <array>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <mutex>
#include <string>
#include <utility>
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

/* ─── Zone 5, étape S8 : étalonnage, marqueurs ArUco/AprilTag, objets ONNX (dnn), flux optique ─── */

struct EtalonnageActif {
  bool valide = false;
  cv::Mat K;
  cv::Mat D;
  double taille_marqueur_m = 0.05;
};

static std::mutex g_mutex_vision;
static EtalonnageActif g_etalonnage;

static void matrice_en_euler_degres(const cv::Mat &R, double &rx, double &ry, double &rz) {
  double r00 = R.at<double>(0, 0), r10 = R.at<double>(1, 0);
  double r20 = R.at<double>(2, 0), r21 = R.at<double>(2, 1), r22 = R.at<double>(2, 2);
  double sy = std::hypot(r00, r10);
  double x = 0.0, y = 0.0, z = 0.0;
  if (sy > 1e-6) {
    x = std::atan2(r21, r22);
    y = std::atan2(-r20, sy);
    z = std::atan2(r10, r00);
  } else {
    x = std::atan2(-R.at<double>(1, 2), R.at<double>(1, 1));
    y = std::atan2(-r20, sy);
    z = 0.0;
  }
  const double rad2deg = 180.0 / CV_PI;
  rx = x * rad2deg;
  ry = y * rad2deg;
  rz = z * rad2deg;
}

HV_API int hv_definir_etalonnage(const HumalisEtalonnage *etalonnage, double taille_marqueur_m,
                                 char *erreur, size_t taille_erreur) {
  if (!etalonnage || etalonnage->fx <= 0.0 || etalonnage->fy <= 0.0) {
    definir_erreur(erreur, taille_erreur, "paramètres d'étalonnage invalides (focales fx et fy positives requises)");
    return -1;
  }
  std::lock_guard<std::mutex> verrou(g_mutex_vision);
  g_etalonnage.K = cv::Mat::zeros(3, 3, CV_64F);
  g_etalonnage.K.at<double>(0, 0) = etalonnage->fx;
  g_etalonnage.K.at<double>(0, 2) = etalonnage->cx;
  g_etalonnage.K.at<double>(1, 1) = etalonnage->fy;
  g_etalonnage.K.at<double>(1, 2) = etalonnage->cy;
  g_etalonnage.K.at<double>(2, 2) = 1.0;
  g_etalonnage.D = cv::Mat::zeros(1, 5, CV_64F);
  for (int i = 0; i < 5; i++) g_etalonnage.D.at<double>(0, i) = etalonnage->distorsion[i];
  g_etalonnage.taille_marqueur_m = (taille_marqueur_m > 0.0) ? taille_marqueur_m : 0.05;
  g_etalonnage.valide = true;
  return 0;
}

HV_API void hv_effacer_etalonnage(void) {
  std::lock_guard<std::mutex> verrou(g_mutex_vision);
  g_etalonnage.valide = false;
  g_etalonnage.K.release();
  g_etalonnage.D.release();
}

HV_API int hv_etalonner_camera(const HumalisImage *const *images, size_t nb_images,
                               int colonnes_cases, int lignes_cases, double taille_case_m,
                               HumalisEtalonnage *sortie, char *erreur, size_t taille_erreur) {
  if (!sortie) return -1;
  std::memset(sortie, 0, sizeof(*sortie));
  if (!images || nb_images == 0) {
    definir_erreur(erreur, taille_erreur, "aucune image fournie pour l'étalonnage de la caméra");
    return -1;
  }
  if (colonnes_cases < 3 || colonnes_cases > 50 || lignes_cases < 3 || lignes_cases > 50) {
    definir_erreur(erreur, taille_erreur, "le damier doit compter entre 3 et 50 cases en largeur et en hauteur");
    return -1;
  }
  if (!(taille_case_m >= 0.0005 && taille_case_m <= 10.0)) {
    definir_erreur(erreur, taille_erreur, "la taille d'une case du damier doit être comprise entre 0,5 millimètre et 10 mètres");
    return -1;
  }
  try {
    /* Un damier de C x L cases possède (C - 1) x (L - 1) coins intérieurs. */
    const cv::Size motif(colonnes_cases - 1, lignes_cases - 1);
    std::vector<cv::Point3f> points_damier;
    points_damier.reserve(static_cast<size_t>(motif.width * motif.height));
    for (int r = 0; r < motif.height; r++) {
      for (int c = 0; c < motif.width; c++) {
        points_damier.emplace_back(static_cast<float>(c * taille_case_m), static_cast<float>(r * taille_case_m), 0.0f);
      }
    }

    std::vector<std::vector<cv::Point3f>> obj_points;
    std::vector<std::vector<cv::Point2f>> img_points;
    cv::Size taille_img(0, 0);

    for (size_t i = 0; i < nb_images; i++) {
      if (!images[i] || images[i]->mat.empty()) continue;
      cv::Mat gris;
      if (images[i]->mat.channels() == 1) gris = images[i]->mat;
      else cv::cvtColor(images[i]->mat, gris, cv::COLOR_BGR2GRAY);
      if (taille_img.width == 0) {
        taille_img = gris.size();
      } else if (gris.size() != taille_img) {
        definir_erreur(erreur, taille_erreur, "toutes les images d'étalonnage doivent avoir la même taille");
        return -1;
      }
      std::vector<cv::Point2f> coins;
      bool trouve = cv::findChessboardCorners(
        gris, motif, coins,
        cv::CALIB_CB_ADAPTIVE_THRESH | cv::CALIB_CB_NORMALIZE_IMAGE | cv::CALIB_CB_FAST_CHECK
      );
      if (!trouve) {
        trouve = cv::findChessboardCorners(
          gris, motif, coins,
          cv::CALIB_CB_ADAPTIVE_THRESH | cv::CALIB_CB_NORMALIZE_IMAGE
        );
      }
      if (!trouve) continue;
      cv::cornerSubPix(
        gris, coins, cv::Size(11, 11), cv::Size(-1, -1),
        cv::TermCriteria(cv::TermCriteria::EPS + cv::TermCriteria::MAX_ITER, 30, 0.001)
      );
      obj_points.push_back(points_damier);
      img_points.push_back(std::move(coins));
    }

    if (img_points.empty()) {
      definir_erreur(erreur, taille_erreur,
        "damier introuvable dans les images fournies (vérifiez le nombre de cases : " +
        std::to_string(colonnes_cases) + " par " + std::to_string(lignes_cases) + ")");
      return -1;
    }

    cv::Mat K = cv::Mat::eye(3, 3, CV_64F);
    cv::Mat D = cv::Mat::zeros(1, 5, CV_64F);
    std::vector<cv::Mat> rvecs, tvecs;
    double rms = cv::calibrateCamera(obj_points, img_points, taille_img, K, D, rvecs, tvecs);

    sortie->largeur = taille_img.width;
    sortie->hauteur = taille_img.height;
    sortie->fx = K.at<double>(0, 0);
    sortie->fy = K.at<double>(1, 1);
    sortie->cx = K.at<double>(0, 2);
    sortie->cy = K.at<double>(1, 2);
    for (int r = 0; r < 3; r++) {
      for (int c = 0; c < 3; c++) sortie->matrice[r * 3 + c] = K.at<double>(r, c);
    }
    int nd = std::min(5, static_cast<int>(D.total()));
    cv::Mat d_plat = D.reshape(1, 1);
    for (int i = 0; i < 5; i++) sortie->distorsion[i] = (i < nd) ? d_plat.at<double>(0, i) : 0.0;
    sortie->erreur = rms;

    hv_definir_etalonnage(sortie, 0.05, erreur, taille_erreur);
    return 0;
  } catch (const std::exception &ex) {
    definir_erreur(erreur, taille_erreur, ex.what());
    return -1;
  }
}

HV_API int hv_marqueurs(const HumalisImage *img, HumalisMarqueur **sortie, size_t *nombre,
                        char *erreur, size_t taille_erreur) {
  if (!sortie || !nombre) return -1;
  *sortie = nullptr;
  *nombre = 0;
  if (!img || img->mat.empty()) {
    definir_erreur(erreur, taille_erreur, "image vide pour « marqueurs »");
    return -1;
  }
  try {
    cv::Mat gris;
    if (img->mat.channels() == 1) gris = img->mat;
    else cv::cvtColor(img->mat, gris, cv::COLOR_BGR2GRAY);

    static const cv::aruco::PredefinedDictionaryType dicts[] = {
      cv::aruco::DICT_4X4_250,
      cv::aruco::DICT_5X5_250,
      cv::aruco::DICT_6X6_250,
      cv::aruco::DICT_APRILTAG_36h11,
      cv::aruco::DICT_APRILTAG_16h5,
      cv::aruco::DICT_APRILTAG_25h9,
    };

    cv::aruco::DetectorParameters params;
    params.cornerRefinementMethod = cv::aruco::CORNER_REFINE_SUBPIX;

    EtalonnageActif etal;
    {
      std::lock_guard<std::mutex> verrou(g_mutex_vision);
      if (g_etalonnage.valide) {
        etal.valide = true;
        etal.K = g_etalonnage.K.clone();
        etal.D = g_etalonnage.D.clone();
        etal.taille_marqueur_m = g_etalonnage.taille_marqueur_m;
      }
    }

    std::vector<HumalisMarqueur> trouvees;
    for (cv::aruco::PredefinedDictionaryType dt : dicts) {
      cv::aruco::Dictionary dict = cv::aruco::getPredefinedDictionary(dt);
      cv::aruco::ArucoDetector detecteur(dict, params);
      std::vector<int> ids;
      std::vector<std::vector<cv::Point2f>> coins;
      detecteur.detectMarkers(gris, coins, ids);
      for (size_t i = 0; i < ids.size(); i++) {
        if (coins[i].size() != 4) continue;
        double cx = 0.0, cy = 0.0;
        for (int k = 0; k < 4; k++) { cx += coins[i][k].x; cy += coins[i][k].y; }
        cx /= 4.0;
        cy /= 4.0;
        bool doublon = false;
        for (const auto &existant : trouvees) {
          if (std::hypot(existant.centre_x - cx, existant.centre_y - cy) < 10.0) {
            doublon = true;
            break;
          }
        }
        if (doublon) continue;

        HumalisMarqueur m;
        std::memset(&m, 0, sizeof(m));
        m.numero = ids[i];
        m.centre_x = cx;
        m.centre_y = cy;
        for (int k = 0; k < 4; k++) {
          m.coins_x[k] = coins[i][k].x;
          m.coins_y[k] = coins[i][k].y;
        }
        if (etal.valide) {
          double s = etal.taille_marqueur_m * 0.5;
          std::vector<cv::Point3f> obj = {
            cv::Point3f(static_cast<float>(-s), static_cast<float>(s), 0.0f),
            cv::Point3f(static_cast<float>(s),  static_cast<float>(s), 0.0f),
            cv::Point3f(static_cast<float>(s),  static_cast<float>(-s), 0.0f),
            cv::Point3f(static_cast<float>(-s), static_cast<float>(-s), 0.0f),
          };
          cv::Mat rvec, tvec;
          if (cv::solvePnP(obj, coins[i], etal.K, etal.D, rvec, tvec, false, cv::SOLVEPNP_IPPE_SQUARE)) {
            m.a_pose = 1;
            m.pos_x = tvec.at<double>(0);
            m.pos_y = tvec.at<double>(1);
            m.pos_z = tvec.at<double>(2);
            cv::Mat R;
            cv::Rodrigues(rvec, R);
            matrice_en_euler_degres(R, m.orient_x, m.orient_y, m.orient_z);
          }
        }
        trouvees.push_back(m);
      }
    }

    std::sort(trouvees.begin(), trouvees.end(), [](const HumalisMarqueur &a, const HumalisMarqueur &b) {
      if (a.numero != b.numero) return a.numero < b.numero;
      if (a.centre_x != b.centre_x) return a.centre_x < b.centre_x;
      return a.centre_y < b.centre_y;
    });
    if (!trouvees.empty()) {
      *sortie = static_cast<HumalisMarqueur *>(std::malloc(trouvees.size() * sizeof(HumalisMarqueur)));
      if (!*sortie) {
        definir_erreur(erreur, taille_erreur, "mémoire insuffisante");
        return -1;
      }
      std::memcpy(*sortie, trouvees.data(), trouvees.size() * sizeof(HumalisMarqueur));
      *nombre = trouvees.size();
    }
    return 0;
  } catch (const std::exception &ex) {
    definir_erreur(erreur, taille_erreur, ex.what());
    return -1;
  }
}

HV_API void hv_liberer_marqueurs(HumalisMarqueur *marqueurs) {
  std::free(marqueurs);
}

#ifndef HUMALIS_VISION_SANS_DNN
/* ─── SHA-256 (FIPS 180-4) pour vérifier l'empreinte des modèles ONNX ─── */
static std::string calculer_sha256_hex(const uint8_t *donnees, size_t taille) {
  static const uint32_t K[64] = {
    0x428a2f98u, 0x71374491u, 0xb5c0fbcfu, 0xe9b5dba5u, 0x3956c25bu, 0x59f111f1u, 0x923f82a4u, 0xab1c5ed5u,
    0xd807aa98u, 0x12835b01u, 0x243185beu, 0x550c7dc3u, 0x72be5d74u, 0x80deb1feu, 0x9bdc06a7u, 0xc19bf174u,
    0xe49b69c1u, 0xefbe4786u, 0x0fc19dc6u, 0x240ca1ccu, 0x2de92c6fu, 0x4a7484aau, 0x5cb0a9dcu, 0x76f988dau,
    0x983e5152u, 0xa831c66du, 0xb00327c8u, 0xbf597fc7u, 0xc6e00bf3u, 0xd5a79147u, 0x06ca6351u, 0x14292967u,
    0x27b70a85u, 0x2e1b2138u, 0x4d2c6dfcu, 0x53380d13u, 0x650a7354u, 0x766a0abbu, 0x81c2c92eu, 0x92722c85u,
    0xa2bfe8a1u, 0xa81a664bu, 0xc24b8b70u, 0xc76c51a3u, 0xd192e819u, 0xd6990624u, 0xf40e3585u, 0x106aa070u,
    0x19a4c116u, 0x1e376c08u, 0x2748774cu, 0x34b0bcb5u, 0x391c0cb3u, 0x4ed8aa4au, 0x5b9cca4fu, 0x682e6ff3u,
    0x748f82eeu, 0x78a5636fu, 0x84c87814u, 0x8cc70208u, 0x90befffau, 0xa4506cebu, 0xbef9a3f7u, 0xc67178f2u,
  };
  uint32_t h[8] = {
    0x6a09e667u, 0xbb67ae85u, 0x3c6ef372u, 0xa54ff53au,
    0x510e527fu, 0x9b05688cu, 0x1f83d9abu, 0x5be0cd19u,
  };
  auto rotr = [](uint32_t x, uint32_t n) -> uint32_t { return (x >> n) | (x << (32 - n)); };
  auto traiter_bloc = [&](const uint8_t *b) {
    uint32_t w[64];
    for (int i = 0; i < 16; i++) {
      w[i] = (static_cast<uint32_t>(b[i * 4]) << 24) | (static_cast<uint32_t>(b[i * 4 + 1]) << 16) |
             (static_cast<uint32_t>(b[i * 4 + 2]) << 8) | static_cast<uint32_t>(b[i * 4 + 3]);
    }
    for (int i = 16; i < 64; i++) {
      uint32_t s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >> 3);
      uint32_t s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >> 10);
      w[i] = w[i - 16] + s0 + w[i - 7] + s1;
    }
    uint32_t a = h[0], b1 = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
    for (int i = 0; i < 64; i++) {
      uint32_t S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      uint32_t ch = (e & f) ^ ((~e) & g);
      uint32_t t1 = hh + S1 + ch + K[i] + w[i];
      uint32_t S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      uint32_t maj = (a & b1) ^ (a & c) ^ (b1 & c);
      uint32_t t2 = S0 + maj;
      hh = g; g = f; f = e; e = d + t1;
      d = c; c = b1; b1 = a; a = t1 + t2;
    }
    h[0] += a; h[1] += b1; h[2] += c; h[3] += d;
    h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  };
  size_t pos = 0;
  while (pos + 64 <= taille) {
    traiter_bloc(donnees + pos);
    pos += 64;
  }
  uint8_t fin[128];
  std::memset(fin, 0, sizeof(fin));
  size_t reste = taille - pos;
  if (reste > 0) std::memcpy(fin, donnees + pos, reste);
  fin[reste] = 0x80;
  size_t total_blocs = (reste < 56) ? 64 : 128;
  uint64_t bits = static_cast<uint64_t>(taille) * 8ULL;
  for (int i = 0; i < 8; i++) fin[total_blocs - 1 - i] = static_cast<uint8_t>((bits >> (i * 8)) & 0xFFu);
  traiter_bloc(fin);
  if (total_blocs == 128) traiter_bloc(fin + 64);
  static const char *hex = "0123456789abcdef";
  std::string out(64, '0');
  for (int i = 0; i < 8; i++) {
    for (int j = 0; j < 8; j++) out[i * 8 + j] = hex[(h[i] >> ((7 - j) * 4)) & 0xFu];
  }
  return out;
}

static bool egalite_constante_hex(const std::string &a, const std::string &b) {
  if (a.size() != 64 || b.size() != 64) return false;
  unsigned char diff = 0;
  for (size_t i = 0; i < 64; i++) {
    unsigned char ca = static_cast<unsigned char>(std::tolower(static_cast<unsigned char>(a[i])));
    unsigned char cb = static_cast<unsigned char>(std::tolower(static_cast<unsigned char>(b[i])));
    diff |= static_cast<unsigned char>(ca ^ cb);
  }
  return diff == 0;
}

/* Lecture minimale de la forme d'entrée [1, C, H, W] d'un fichier ONNX (wire format protobuf). */
static bool lire_varint_pb(const uint8_t *p, size_t n, size_t &i, uint64_t &out) {
  out = 0;
  int decal = 0;
  while (i < n && decal < 64) {
    uint8_t b = p[i++];
    out |= static_cast<uint64_t>(b & 0x7Fu) << decal;
    if ((b & 0x80u) == 0) return true;
    decal += 7;
  }
  return false;
}

static bool sauter_champ_pb(const uint8_t *p, size_t n, size_t &i, uint64_t wt) {
  if (wt == 0) { uint64_t v = 0; return lire_varint_pb(p, n, i, v); }
  if (wt == 1) { if (i + 8 > n) return false; i += 8; return true; }
  if (wt == 2) { uint64_t l = 0; if (!lire_varint_pb(p, n, i, l) || i + l > n) return false; i += static_cast<size_t>(l); return true; }
  if (wt == 5) { if (i + 4 > n) return false; i += 4; return true; }
  return false;
}

static void extraire_dims_shape_onnx(const uint8_t *p, size_t n, std::vector<int64_t> &dims) {
  size_t i = 0;
  while (i < n) {
    uint64_t tag = 0;
    if (!lire_varint_pb(p, n, i, tag)) break;
    uint64_t fn = tag >> 3, wt = tag & 7u;
    if (fn == 1 && wt == 2) {
      uint64_t l = 0;
      if (!lire_varint_pb(p, n, i, l) || i + l > n) break;
      const uint8_t *dp = p + i;
      size_t j = 0;
      int64_t val = -1;
      while (j < l) {
        uint64_t dt = 0;
        if (!lire_varint_pb(dp, static_cast<size_t>(l), j, dt)) break;
        if ((dt >> 3) == 1 && (dt & 7u) == 0) {
          uint64_t v = 0;
          if (lire_varint_pb(dp, static_cast<size_t>(l), j, v)) val = static_cast<int64_t>(v);
        } else if (!sauter_champ_pb(dp, static_cast<size_t>(l), j, dt & 7u)) break;
      }
      dims.push_back(val);
      i += static_cast<size_t>(l);
    } else if (!sauter_champ_pb(p, n, i, wt)) break;
  }
}

static void deviner_taille_entree_onnx(const uint8_t *p, size_t n, int &in_w, int &in_h) {
  in_w = 640;
  in_h = 640;
  size_t i = 0;
  while (i < n) {
    uint64_t tag = 0;
    if (!lire_varint_pb(p, n, i, tag)) break;
    uint64_t fn = tag >> 3, wt = tag & 7u;
    if (fn == 7 && wt == 2) { /* ModelProto.graph */
      uint64_t gl = 0;
      if (!lire_varint_pb(p, n, i, gl) || i + gl > n) break;
      const uint8_t *gp = p + i;
      size_t gi = 0;
      while (gi < gl) {
        uint64_t gt = 0;
        if (!lire_varint_pb(gp, static_cast<size_t>(gl), gi, gt)) break;
        if ((gt >> 3) == 11 && (gt & 7u) == 2) { /* GraphProto.input[0] */
          uint64_t vl = 0;
          if (!lire_varint_pb(gp, static_cast<size_t>(gl), gi, vl) || gi + vl > gl) break;
          const uint8_t *vp = gp + gi;
          size_t vi = 0;
          while (vi < vl) {
            uint64_t vt = 0;
            if (!lire_varint_pb(vp, static_cast<size_t>(vl), vi, vt)) break;
            if ((vt >> 3) == 2 && (vt & 7u) == 2) { /* ValueInfoProto.type */
              uint64_t tl = 0;
              if (!lire_varint_pb(vp, static_cast<size_t>(vl), vi, tl) || vi + tl > vl) break;
              const uint8_t *tp = vp + vi;
              size_t ti = 0;
              while (ti < tl) {
                uint64_t tt = 0;
                if (!lire_varint_pb(tp, static_cast<size_t>(tl), ti, tt)) break;
                if ((tt >> 3) == 1 && (tt & 7u) == 2) { /* TypeProto.tensor_type */
                  uint64_t tsl = 0;
                  if (!lire_varint_pb(tp, static_cast<size_t>(tl), ti, tsl) || ti + tsl > tl) break;
                  const uint8_t *tsp = tp + ti;
                  size_t tsi = 0;
                  while (tsi < tsl) {
                    uint64_t tst = 0;
                    if (!lire_varint_pb(tsp, static_cast<size_t>(tsl), tsi, tst)) break;
                    if ((tst >> 3) == 2 && (tst & 7u) == 2) { /* Tensor.shape */
                      uint64_t sl = 0;
                      if (!lire_varint_pb(tsp, static_cast<size_t>(tsl), tsi, sl) || tsi + sl > tsl) break;
                      std::vector<int64_t> dims;
                      extraire_dims_shape_onnx(tsp + tsi, static_cast<size_t>(sl), dims);
                      if (dims.size() >= 4 && dims[2] >= 8 && dims[2] <= 2048 && dims[3] >= 8 && dims[3] <= 2048) {
                        in_h = static_cast<int>(dims[2]);
                        in_w = static_cast<int>(dims[3]);
                        return;
                      }
                      tsi += static_cast<size_t>(sl);
                    } else if (!sauter_champ_pb(tsp, static_cast<size_t>(tsl), tsi, tst & 7u)) break;
                  }
                  ti += static_cast<size_t>(tsl);
                } else if (!sauter_champ_pb(tp, static_cast<size_t>(tl), ti, tt & 7u)) break;
              }
              vi += static_cast<size_t>(tl);
            } else if (!sauter_champ_pb(vp, static_cast<size_t>(vl), vi, vt & 7u)) break;
          }
          return;
        } else if (!sauter_champ_pb(gp, static_cast<size_t>(gl), gi, gt & 7u)) break;
      }
      return;
    } else if (!sauter_champ_pb(p, n, i, wt)) break;
  }
}

static const char *const ETIQUETTES_COCO[80] = {
  "person", "bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck", "boat", "traffic light",
  "fire hydrant", "stop sign", "parking meter", "bench", "bird", "cat", "dog", "horse", "sheep", "cow",
  "elephant", "bear", "zebra", "giraffe", "backpack", "umbrella", "handbag", "tie", "suitcase", "frisbee",
  "skis", "snowboard", "sports ball", "kite", "baseball bat", "baseball glove", "skateboard", "surfboard",
  "tennis racket", "bottle", "wine glass", "cup", "fork", "knife", "spoon", "bowl", "banana", "apple",
  "sandwich", "orange", "broccoli", "carrot", "hot dog", "pizza", "donut", "cake", "chair", "couch",
  "potted plant", "bed", "dining table", "toilet", "tv", "laptop", "mouse", "remote", "keyboard", "cell phone",
  "microwave", "oven", "toaster", "sink", "refrigerator", "book", "clock", "vase", "scissors", "teddy bear",
  "hair drier", "toothbrush"
};

struct EntreeCacheDnn {
  std::string sha256;
  cv::dnn::Net net;
  int in_w = 640;
  int in_h = 640;
};

static std::vector<EntreeCacheDnn> g_cache_dnn;

static std::vector<std::string> decouper_etiquettes(const char *etiquettes_lignes) {
  std::vector<std::string> out;
  if (etiquettes_lignes && etiquettes_lignes[0] != '\0') {
    std::string s(etiquettes_lignes);
    size_t debut = 0;
    while (debut <= s.size()) {
      size_t fin = s.find('\n', debut);
      std::string ligne = (fin == std::string::npos) ? s.substr(debut) : s.substr(debut, fin - debut);
      while (!ligne.empty() && (ligne.back() == '\r' || ligne.back() == ' ')) ligne.pop_back();
      if (!ligne.empty()) out.push_back(ligne);
      if (fin == std::string::npos) break;
      debut = fin + 1;
    }
  }
  if (out.empty()) {
    out.reserve(80);
    for (int i = 0; i < 80; i++) out.emplace_back(ETIQUETTES_COCO[i]);
  }
  return out;
}

static bool chemin_modele_sur(const char *chemin, char *erreur, size_t taille_erreur) {
  if (!chemin || chemin[0] == '\0') {
    definir_erreur(erreur, taille_erreur, "le chemin du modèle ONNX est vide");
    return false;
  }
  std::string s(chemin);
  if (s[0] == '/' || s[0] == '\\' || (s.size() >= 2 && std::isalpha(static_cast<unsigned char>(s[0])) && s[1] == ':') || s.find("://") != std::string::npos) {
    definir_erreur(erreur, taille_erreur, "chemin de modèle absolu ou adresse interdits : utilisez un chemin relatif dans le projet");
    return false;
  }
  size_t debut = 0;
  while (debut <= s.size()) {
    size_t fin = s.find_first_of("/\\", debut);
    std::string part = (fin == std::string::npos) ? s.substr(debut) : s.substr(debut, fin - debut);
    if (part == "..") {
      definir_erreur(erreur, taille_erreur, "le chemin du modèle ne peut pas sortir du projet avec « .. »");
      return false;
    }
    if (fin == std::string::npos) break;
    debut = fin + 1;
  }
  std::string m = minuscule(s);
  if (m.size() < 5 || m.substr(m.size() - 5) != ".onnx") {
    definir_erreur(erreur, taille_erreur, "le modèle doit être un fichier .onnx");
    return false;
  }
  return true;
}

HV_API int hv_objets(const HumalisImage *img, const uint8_t *modele_octets, size_t modele_taille,
                     const char *sha256_attendu, const char *etiquettes_lignes,
                     HumalisObjet **sortie, size_t *nombre, char *erreur, size_t taille_erreur) {
  if (!sortie || !nombre) return -1;
  *sortie = nullptr;
  *nombre = 0;
  if (!img || img->mat.empty()) {
    definir_erreur(erreur, taille_erreur, "image vide pour « objets »");
    return -1;
  }
  if (!modele_octets || modele_taille == 0) {
    definir_erreur(erreur, taille_erreur, "octets du modèle ONNX absents");
    return -1;
  }
  if (!sha256_attendu || std::strlen(sha256_attendu) != 64) {
    definir_erreur(erreur, taille_erreur, "empreinte SHA-256 attendue absente ou invalide dans humalis.modeles.json");
    return -1;
  }
  std::string attendu(sha256_attendu);
  std::string observe = calculer_sha256_hex(modele_octets, modele_taille);
  if (!egalite_constante_hex(observe, attendu)) {
    definir_erreur(erreur, taille_erreur,
      "l'empreinte SHA-256 du modèle ONNX ne correspond pas à humalis.modeles.json : le modèle a été refusé");
    return -1;
  }
  try {
    cv::Mat bgr;
    if (img->mat.channels() == 1) cv::cvtColor(img->mat, bgr, cv::COLOR_GRAY2BGR);
    else bgr = img->mat;

    std::lock_guard<std::mutex> verrou(g_mutex_vision);
    EntreeCacheDnn *entree = nullptr;
    for (auto &c : g_cache_dnn) {
      if (c.sha256 == observe) { entree = &c; break; }
    }
    if (!entree) {
      int in_w = 640, in_h = 640;
      deviner_taille_entree_onnx(modele_octets, modele_taille, in_w, in_h);
      cv::dnn::Net net = cv::dnn::readNetFromONNX(reinterpret_cast<const char *>(modele_octets), modele_taille);
      if (net.empty()) {
        definir_erreur(erreur, taille_erreur, "OpenCV DNN n'a pas pu charger le modèle ONNX");
        return -1;
      }
      net.setPreferableBackend(cv::dnn::DNN_BACKEND_OPENCV);
      net.setPreferableTarget(cv::dnn::DNN_TARGET_CPU);
      if (g_cache_dnn.size() >= 4) g_cache_dnn.erase(g_cache_dnn.begin());
      g_cache_dnn.push_back(EntreeCacheDnn{ observe, std::move(net), in_w, in_h });
      entree = &g_cache_dnn.back();
    }

    cv::Mat blob = cv::dnn::blobFromImage(bgr, 1.0 / 255.0, cv::Size(entree->in_w, entree->in_h), cv::Scalar(), true, false, CV_32F);
    entree->net.setInput(blob);
    cv::Mat out = entree->net.forward();
    if (out.empty()) return 0;

    std::vector<std::string> etiquettes = decouper_etiquettes(etiquettes_lignes);
    const float seuil_conf = 0.25f;
    const float seuil_nms = 0.45f;
    const double img_w = static_cast<double>(bgr.cols);
    const double img_h = static_cast<double>(bgr.rows);

    std::vector<cv::Rect2d> boites;
    std::vector<float> scores;
    std::vector<int> classes;

    auto ajouter_candidat = [&](float cx, float cy, float w, float h, float conf, int cls) {
      if (!(conf >= seuil_conf) || !(w > 0.0f) || !(h > 0.0f)) return;
      double sx = img_w / static_cast<double>(entree->in_w);
      double sy = img_h / static_cast<double>(entree->in_h);
      double dcx = cx, dcy = cy, dw = w, dh = h;
      if (dcx <= 2.0 && dcy <= 2.0 && dw <= 2.0 && dh <= 2.0) {
        dcx *= img_w; dcy *= img_h; dw *= img_w; dh *= img_h;
      } else {
        dcx *= sx; dcy *= sy; dw *= sx; dh *= sy;
      }
      double bx = std::clamp(dcx - dw * 0.5, 0.0, img_w);
      double by = std::clamp(dcy - dh * 0.5, 0.0, img_h);
      double bw = std::clamp(dw, 0.0, img_w - bx);
      double bh = std::clamp(dh, 0.0, img_h - by);
      if (bw < 1.0 || bh < 1.0) return;
      boites.emplace_back(bx, by, bw, bh);
      scores.push_back(std::min(1.0f, conf));
      classes.push_back(cls);
    };

    cv::Mat out32;
    if (out.depth() != CV_32F) out.convertTo(out32, CV_32F);
    else out32 = out;

    if (out32.dims == 3 && out32.size[0] == 1) {
      int d1 = out32.size[1];
      int d2 = out32.size[2];
      cv::Mat m2d(d1, d2, CV_32F, out32.ptr<float>());
      bool format_yolov8 = (d1 == 84) || (d1 >= 5 && (d2 == 1 || d1 <= d2));
      if (format_yolov8) {
        int nb_classes = d1 - 4;
        for (int j = 0; j < d2; j++) {
          float best_s = 0.0f;
          int best_c = 0;
          for (int c = 0; c < nb_classes; c++) {
            float sc = m2d.at<float>(4 + c, j);
            if (sc > best_s) { best_s = sc; best_c = c; }
          }
          if (best_s >= seuil_conf) {
            ajouter_candidat(m2d.at<float>(0, j), m2d.at<float>(1, j), m2d.at<float>(2, j), m2d.at<float>(3, j), best_s, best_c);
          }
        }
      } else if (d2 >= 6) {
        int nb_classes = d2 - 5;
        for (int i = 0; i < d1; i++) {
          const float *row = m2d.ptr<float>(i);
          float obj = row[4];
          if (obj < seuil_conf) continue;
          float best_s = 0.0f;
          int best_c = 0;
          for (int c = 0; c < nb_classes; c++) {
            float sc = row[5 + c] * obj;
            if (sc > best_s) { best_s = sc; best_c = c; }
          }
          if (best_s >= seuil_conf) {
            ajouter_candidat(row[0], row[1], row[2], row[3], best_s, best_c);
          }
        }
      }
    } else if (out32.dims == 2 && out32.cols >= 6) {
      int nb_classes = out32.cols - 5;
      for (int i = 0; i < out32.rows; i++) {
        const float *row = out32.ptr<float>(i);
        float obj = row[4];
        float best_s = 0.0f;
        int best_c = 0;
        for (int c = 0; c < nb_classes; c++) {
          float sc = row[5 + c] * obj;
          if (sc > best_s) { best_s = sc; best_c = c; }
        }
        if (best_s >= seuil_conf) {
          ajouter_candidat(row[0], row[1], row[2], row[3], best_s, best_c);
        }
      }
    }

    std::vector<int> indices;
    if (!boites.empty()) {
      cv::dnn::NMSBoxes(boites, scores, seuil_conf, seuil_nms, indices);
    }

    struct DetTemp {
      std::string etiquette;
      double confiance;
      cv::Rect2d boite;
    };
    std::vector<DetTemp> dets;
    dets.reserve(indices.size());
    for (int idx : indices) {
      int cls = classes[idx];
      std::string etiq = (cls >= 0 && static_cast<size_t>(cls) < etiquettes.size())
        ? etiquettes[static_cast<size_t>(cls)]
        : ("classe_" + std::to_string(cls));
      dets.push_back(DetTemp{ std::move(etiq), static_cast<double>(scores[idx]), boites[idx] });
    }
    std::sort(dets.begin(), dets.end(), [](const DetTemp &a, const DetTemp &b) {
      if (a.confiance != b.confiance) return a.confiance > b.confiance;
      if (a.etiquette != b.etiquette) return a.etiquette < b.etiquette;
      if (a.boite.x != b.boite.x) return a.boite.x < b.boite.x;
      return a.boite.y < b.boite.y;
    });

    if (!dets.empty()) {
      *sortie = static_cast<HumalisObjet *>(std::malloc(dets.size() * sizeof(HumalisObjet)));
      if (!*sortie) {
        definir_erreur(erreur, taille_erreur, "mémoire insuffisante");
        return -1;
      }
      for (size_t i = 0; i < dets.size(); i++) {
        HumalisObjet &o = (*sortie)[i];
        o.etiquette = static_cast<char *>(std::malloc(dets[i].etiquette.size() + 1));
        if (o.etiquette) {
          std::memcpy(o.etiquette, dets[i].etiquette.data(), dets[i].etiquette.size());
          o.etiquette[dets[i].etiquette.size()] = '\0';
        }
        o.confiance = dets[i].confiance;
        o.boite_x = dets[i].boite.x;
        o.boite_y = dets[i].boite.y;
        o.boite_largeur = dets[i].boite.width;
        o.boite_hauteur = dets[i].boite.height;
      }
      *nombre = dets.size();
    }
    return 0;
  } catch (const std::exception &ex) {
    definir_erreur(erreur, taille_erreur, ex.what());
    return -1;
  }
}

HV_API int hv_objets_fichier(const HumalisImage *img, const char *chemin_modele,
                             const char *sha256_attendu, const char *etiquettes_lignes,
                             HumalisObjet **sortie, size_t *nombre, char *erreur, size_t taille_erreur) {
  if (!chemin_modele_sur(chemin_modele, erreur, taille_erreur)) return -1;
  FILE *f = std::fopen(chemin_modele, "rb");
  if (!f) {
    definir_erreur(erreur, taille_erreur, std::string("impossible d'ouvrir le modèle ONNX « ") + chemin_modele + " »");
    return -1;
  }
  if (std::fseek(f, 0, SEEK_END) != 0) {
    std::fclose(f);
    definir_erreur(erreur, taille_erreur, "impossible de lire la taille du modèle ONNX");
    return -1;
  }
  long taille = std::ftell(f);
  if (taille <= 0 || taille > 512L * 1024L * 1024L) {
    std::fclose(f);
    definir_erreur(erreur, taille_erreur, "taille du modèle ONNX invalide ou supérieure à 512 Mo");
    return -1;
  }
  std::rewind(f);
  std::vector<uint8_t> octets(static_cast<size_t>(taille));
  size_t lu = std::fread(octets.data(), 1, octets.size(), f);
  std::fclose(f);
  if (lu != octets.size()) {
    definir_erreur(erreur, taille_erreur, "lecture incomplète du modèle ONNX");
    return -1;
  }
  return hv_objets(img, octets.data(), octets.size(), sha256_attendu, etiquettes_lignes, sortie, nombre, erreur, taille_erreur);
}
#else
HV_API int hv_objets(const HumalisImage *, const uint8_t *, size_t,
                     const char *, const char *,
                     HumalisObjet **sortie, size_t *nombre, char *erreur, size_t taille_erreur) {
  if (sortie) *sortie = nullptr;
  if (nombre) *nombre = 0;
  definir_erreur(erreur, taille_erreur, "la détection d'objets ONNX (module dnn) n'est pas incluse dans le noyau WebAssembly de vision");
  return -1;
}

HV_API int hv_objets_fichier(const HumalisImage *, const char *,
                             const char *, const char *,
                             HumalisObjet **sortie, size_t *nombre, char *erreur, size_t taille_erreur) {
  if (sortie) *sortie = nullptr;
  if (nombre) *nombre = 0;
  definir_erreur(erreur, taille_erreur, "la détection d'objets ONNX (module dnn) n'est pas incluse dans le noyau WebAssembly de vision");
  return -1;
}
#endif

HV_API void hv_liberer_objets(HumalisObjet *objets, size_t nombre) {
  if (!objets) return;
  for (size_t i = 0; i < nombre; i++) std::free(objets[i].etiquette);
  std::free(objets);
}

HV_API int hv_mouvement(const HumalisImage *img1, const HumalisImage *img2,
                        HumalisMouvement *sortie, char *erreur, size_t taille_erreur) {
  if (!sortie) return -1;
  std::memset(sortie, 0, sizeof(*sortie));
  if (!img1 || img1->mat.empty() || !img2 || img2->mat.empty()) {
    definir_erreur(erreur, taille_erreur, "images vides pour « mouvement entre … et … »");
    return -1;
  }
  if (img1->mat.cols != img2->mat.cols || img1->mat.rows != img2->mat.rows) {
    definir_erreur(erreur, taille_erreur, "les deux images doivent avoir la même taille pour calculer le mouvement");
    return -1;
  }
  try {
    cv::Mat g1, g2;
    if (img1->mat.channels() == 1) g1 = img1->mat;
    else cv::cvtColor(img1->mat, g1, cv::COLOR_BGR2GRAY);
    if (img2->mat.channels() == 1) g2 = img2->mat;
    else cv::cvtColor(img2->mat, g2, cv::COLOR_BGR2GRAY);

    cv::Mat flow;
    cv::calcOpticalFlowFarneback(g1, g2, flow, 0.5, 3, 15, 3, 5, 1.2, 0);

    int mx = (flow.cols >= 40) ? (flow.cols / 10) : 0;
    int my = (flow.rows >= 40) ? (flow.rows / 10) : 0;
    double sx = 0.0, sy = 0.0;
    uint64_t compte = 0;
    for (int y = my; y < flow.rows - my; y++) {
      const cv::Point2f *ligne = flow.ptr<cv::Point2f>(y);
      for (int x = mx; x < flow.cols - mx; x++) {
        sx += static_cast<double>(ligne[x].x);
        sy += static_cast<double>(ligne[x].y);
        compte++;
      }
    }
    if (compte > 0) {
      double dx = sx / static_cast<double>(compte);
      double dy = sy / static_cast<double>(compte);
      double amp = std::hypot(dx, dy);
      sortie->x = dx;
      sortie->y = dy;
      sortie->amplitude = amp;
      sortie->angle = (amp > 1e-9) ? (std::atan2(dy, dx) * (180.0 / CV_PI)) : 0.0;
    }
    return 0;
  } catch (const std::exception &ex) {
    definir_erreur(erreur, taille_erreur, ex.what());
    return -1;
  }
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

#include <algorithm>
#include <cstdint>
#include <cstring>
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

static val js_etalonner(const val &images_js, int colonnes, int lignes, double taille_case_m) {
  char err[512] = {0};
  unsigned nb = images_js["length"].as<unsigned>();
  std::vector<HumalisImage *> imgs;
  imgs.reserve(nb);
  for (unsigned i = 0; i < nb; i++) {
    HumalisImage *im = decoder_ou_erreur(images_js[i], err, sizeof(err));
    if (!im) {
      for (auto *p : imgs) hv_liberer_image(p);
      return erreur_js(err);
    }
    imgs.push_back(im);
  }
  HumalisEtalonnage etal;
  int rc = hv_etalonner_camera(imgs.data(), imgs.size(), colonnes, lignes, taille_case_m, &etal, err, sizeof(err));
  for (auto *p : imgs) hv_liberer_image(p);
  if (rc != 0) return erreur_js(err);

  val mat = val::array();
  for (int i = 0; i < 9; i++) mat.set(i, etal.matrice[i]);
  val dist = val::array();
  for (int i = 0; i < 5; i++) dist.set(i, etal.distorsion[i]);
  val e = val::object();
  e.set("largeur", etal.largeur);
  e.set("hauteur", etal.hauteur);
  e.set("fx", etal.fx);
  e.set("fy", etal.fy);
  e.set("cx", etal.cx);
  e.set("cy", etal.cy);
  e.set("matrice", mat);
  e.set("distorsion", dist);
  e.set("erreur", etal.erreur);
  val r = val::object();
  r.set("ok", true);
  r.set("etalonnage", e);
  return r;
}

static val js_definir_etalonnage(const val &e, double taille_marqueur_m) {
  char err[512] = {0};
  HumalisEtalonnage etal;
  std::memset(&etal, 0, sizeof(etal));
  etal.largeur = e["largeur"].as<int>();
  etal.hauteur = e["hauteur"].as<int>();
  etal.fx = e["fx"].as<double>();
  etal.fy = e["fy"].as<double>();
  etal.cx = e["cx"].as<double>();
  etal.cy = e["cy"].as<double>();
  val dist = e["distorsion"];
  if (!dist.isUndefined() && !dist.isNull()) {
    unsigned nd = std::min(5u, dist["length"].as<unsigned>());
    for (unsigned i = 0; i < nd; i++) etal.distorsion[i] = dist[i].as<double>();
  }
  int rc = hv_definir_etalonnage(&etal, taille_marqueur_m, err, sizeof(err));
  if (rc != 0) return erreur_js(err);
  val r = val::object();
  r.set("ok", true);
  return r;
}

static void js_effacer_etalonnage() {
  hv_effacer_etalonnage();
}

static val js_marqueurs(const val &octets) {
  char err[512] = {0};
  HumalisImage *img = decoder_ou_erreur(octets, err, sizeof(err));
  if (!img) return erreur_js(err);
  HumalisMarqueur *marqueurs = nullptr;
  size_t n = 0;
  int rc = hv_marqueurs(img, &marqueurs, &n, err, sizeof(err));
  hv_liberer_image(img);
  if (rc != 0) return erreur_js(err);
  val liste = val::array();
  for (size_t i = 0; i < n; i++) {
    val item = val::object();
    item.set("numero", marqueurs[i].numero);
    val coins = val::array();
    for (int k = 0; k < 4; k++) {
      val pt = val::object();
      pt.set("x", marqueurs[i].coins_x[k]);
      pt.set("y", marqueurs[i].coins_y[k]);
      coins.set(k, pt);
    }
    item.set("coins", coins);
    val centre = val::object();
    centre.set("x", marqueurs[i].centre_x);
    centre.set("y", marqueurs[i].centre_y);
    item.set("centre", centre);
    if (marqueurs[i].a_pose) {
      val pos = val::object();
      pos.set("x", marqueurs[i].pos_x);
      pos.set("y", marqueurs[i].pos_y);
      pos.set("z", marqueurs[i].pos_z);
      val ori = val::object();
      ori.set("x", marqueurs[i].orient_x);
      ori.set("y", marqueurs[i].orient_y);
      ori.set("z", marqueurs[i].orient_z);
      item.set("position", pos);
      item.set("orientation", ori);
    } else {
      item.set("position", val::null());
      item.set("orientation", val::null());
    }
    liste.set(i, item);
  }
  hv_liberer_marqueurs(marqueurs);
  val r = val::object();
  r.set("ok", true);
  r.set("marqueurs", liste);
  return r;
}

static bool js_avec_dnn() {
#ifdef HUMALIS_VISION_SANS_DNN
  return false;
#else
  return true;
#endif
}

static val js_objets(const val &octets, const val &modele_octets, const std::string &sha256, const std::string &etiquettes) {
#ifdef HUMALIS_VISION_SANS_DNN
  (void)octets;
  (void)modele_octets;
  (void)sha256;
  (void)etiquettes;
  return erreur_js("la détection d'objets ONNX (module dnn) n'est pas incluse dans le noyau WebAssembly de vision");
#else
  char err[512] = {0};
  HumalisImage *img = decoder_ou_erreur(octets, err, sizeof(err));
  if (!img) return erreur_js(err);
  std::vector<uint8_t> mod = depuis_octets_js(modele_octets);
  HumalisObjet *objets = nullptr;
  size_t n = 0;
  int rc = hv_objets(img, mod.data(), mod.size(), sha256.c_str(), etiquettes.empty() ? nullptr : etiquettes.c_str(), &objets, &n, err, sizeof(err));
  hv_liberer_image(img);
  if (rc != 0) return erreur_js(err);
  val liste = val::array();
  for (size_t i = 0; i < n; i++) {
    val item = val::object();
    val boite = val::object();
    boite.set("x", objets[i].boite_x);
    boite.set("y", objets[i].boite_y);
    boite.set("largeur", objets[i].boite_largeur);
    boite.set("hauteur", objets[i].boite_hauteur);
    item.set("etiquette", std::string(objets[i].etiquette ? objets[i].etiquette : ""));
    item.set("confiance", objets[i].confiance);
    item.set("boite", boite);
    liste.set(i, item);
  }
  hv_liberer_objets(objets, n);
  val r = val::object();
  r.set("ok", true);
  r.set("objets", liste);
  return r;
#endif
}

static val js_mouvement(const val &octets1, const val &octets2) {
  char err[512] = {0};
  HumalisImage *img1 = decoder_ou_erreur(octets1, err, sizeof(err));
  if (!img1) return erreur_js(err);
  HumalisImage *img2 = decoder_ou_erreur(octets2, err, sizeof(err));
  if (!img2) { hv_liberer_image(img1); return erreur_js(err); }
  HumalisMouvement mv;
  int rc = hv_mouvement(img1, img2, &mv, err, sizeof(err));
  hv_liberer_image(img1);
  hv_liberer_image(img2);
  if (rc != 0) return erreur_js(err);
  val m = val::object();
  m.set("x", mv.x);
  m.set("y", mv.y);
  m.set("amplitude", mv.amplitude);
  m.set("angle", mv.angle);
  val r = val::object();
  r.set("ok", true);
  r.set("mouvement", m);
  return r;
}

EMSCRIPTEN_BINDINGS(vision_humalis) {
  emscripten::function("avecDnn", &js_avec_dnn);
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
  emscripten::function("etalonner", &js_etalonner);
  emscripten::function("definirEtalonnage", &js_definir_etalonnage);
  emscripten::function("effacerEtalonnage", &js_effacer_etalonnage);
  emscripten::function("marqueurs", &js_marqueurs);
  emscripten::function("objets", &js_objets);
  emscripten::function("mouvement", &js_mouvement);
}
`;
