/**
 * La vision (S7) sur Android : `Vision.kt` appelle par JNI notre enveloppe C
 * (`humalis-vision.h` / `humalis-vision.cpp`) compilée par le NDK contre le SDK Android
 * officiel OpenCV 5.1.0 (`OpenCV-android-sdk/sdk/native/jni`).
 */
import { EMPREINTE_OPENCV_ANDROID, HUMALIS_VISION_CPP, HUMALIS_VISION_H, VERSION_OPENCV } from '../commun/vision-natif.js';
import type { ModelesVision } from '../commun/modeles-vision.js';
import { chaineKotlin } from './noms.js';

/** Convertit un nom de paquet Java/Kotlin (« com.exemple.app ») en préfixe JNI (« com_exemple_app »). */
const prefixeJni = (paquet: string): string => paquet.replaceAll('_', '_1').replaceAll('.', '_');

/** Pont JNI C++ autour de `humalis-vision.h` (OpenCV 5.1.0) pour `VisionHumalis`. */
function pontJniVision(paquet: string): string {
  const p = `Java_${prefixeJni(paquet)}_VisionHumalis`;
  return `// Produit par Humalis : pont JNI pour la vision (OpenCV ${VERSION_OPENCV}).
#include "humalis-vision.h"
#include <jni.h>
#include <sstream>
#include <string>
#include <vector>

static std::string echapper_json(const char *s) {
  std::string out = "\\"";
  if (s) {
    for (const unsigned char *p = reinterpret_cast<const unsigned char *>(s); *p; ++p) {
      if (*p == '\\\\') out += "\\\\\\\\";
      else if (*p == '"') out += "\\\\\\"";
      else if (*p == '\\n') out += "\\\\n";
      else if (*p == '\\r') out += "\\\\r";
      else if (*p == '\\t') out += "\\\\t";
      else out.push_back(static_cast<char>(*p));
    }
  }
  out += "\\"";
  return out;
}

static void lever_exception(JNIEnv *env, const char *msg) {
  jclass cls = env->FindClass("java/lang/IllegalStateException");
  if (cls) env->ThrowNew(cls, (msg && msg[0]) ? msg : "échec de la vision OpenCV");
}

static HumalisImage *decoder_jni(JNIEnv *env, jbyteArray octets) {
  if (!octets) { lever_exception(env, "image absente"); return nullptr; }
  jsize n = env->GetArrayLength(octets);
  std::vector<uint8_t> buf(static_cast<size_t>(n));
  if (n > 0) env->GetByteArrayRegion(octets, 0, n, reinterpret_cast<jbyte *>(buf.data()));
  char err[512] = {0};
  HumalisImage *img = hv_decoder(buf.data(), buf.size(), err, sizeof(err));
  if (!img) lever_exception(env, err);
  return img;
}

static jbyteArray encoder_jni(JNIEnv *env, const HumalisImage *img, const char *ext) {
  uint8_t *out = nullptr;
  size_t taille = 0;
  char err[512] = {0};
  if (hv_encoder(img, ext, &out, &taille, err, sizeof(err)) != 0 || !out) {
    lever_exception(env, err);
    return nullptr;
  }
  jbyteArray res = env->NewByteArray(static_cast<jsize>(taille));
  if (res && taille > 0) env->SetByteArrayRegion(res, 0, static_cast<jsize>(taille), reinterpret_cast<const jbyte *>(out));
  hv_liberer_octets(out);
  return res;
}

extern "C" {

JNIEXPORT jintArray JNICALL ${p}_nativeInfos(JNIEnv *env, jobject, jbyteArray octets) {
  HumalisImage *img = decoder_jni(env, octets);
  if (!img) return nullptr;
  jint dims[2] = { hv_largeur(img), hv_hauteur(img) };
  hv_liberer_image(img);
  jintArray res = env->NewIntArray(2);
  if (res) env->SetIntArrayRegion(res, 0, 2, dims);
  return res;
}

JNIEXPORT jbyteArray JNICALL ${p}_nativeGris(JNIEnv *env, jobject, jbyteArray octets) {
  HumalisImage *img = decoder_jni(env, octets);
  if (!img) return nullptr;
  char err[512] = {0};
  HumalisImage *out = hv_gris(img, err, sizeof(err));
  hv_liberer_image(img);
  if (!out) { lever_exception(env, err); return nullptr; }
  jbyteArray res = encoder_jni(env, out, ".png");
  hv_liberer_image(out);
  return res;
}

JNIEXPORT jbyteArray JNICALL ${p}_nativeRedimensionner(JNIEnv *env, jobject, jbyteArray octets, jint l, jint h) {
  HumalisImage *img = decoder_jni(env, octets);
  if (!img) return nullptr;
  char err[512] = {0};
  HumalisImage *out = hv_redimensionner(img, l, h, err, sizeof(err));
  hv_liberer_image(img);
  if (!out) { lever_exception(env, err); return nullptr; }
  jbyteArray res = encoder_jni(env, out, ".png");
  hv_liberer_image(out);
  return res;
}

JNIEXPORT jbyteArray JNICALL ${p}_nativeFlou(JNIEnv *env, jobject, jbyteArray octets, jint rayon) {
  HumalisImage *img = decoder_jni(env, octets);
  if (!img) return nullptr;
  char err[512] = {0};
  HumalisImage *out = hv_flou(img, rayon, err, sizeof(err));
  hv_liberer_image(img);
  if (!out) { lever_exception(env, err); return nullptr; }
  jbyteArray res = encoder_jni(env, out, ".png");
  hv_liberer_image(out);
  return res;
}

JNIEXPORT jbyteArray JNICALL ${p}_nativeBords(JNIEnv *env, jobject, jbyteArray octets) {
  HumalisImage *img = decoder_jni(env, octets);
  if (!img) return nullptr;
  char err[512] = {0};
  HumalisImage *out = hv_bords(img, err, sizeof(err));
  hv_liberer_image(img);
  if (!out) { lever_exception(env, err); return nullptr; }
  jbyteArray res = encoder_jni(env, out, ".png");
  hv_liberer_image(out);
  return res;
}

JNIEXPORT jstring JNICALL ${p}_nativeTaches(JNIEnv *env, jobject, jbyteArray octets, jstring jCouleur, jdouble tolerance) {
  HumalisImage *img = decoder_jni(env, octets);
  if (!img) return nullptr;
  const char *c = jCouleur ? env->GetStringUTFChars(jCouleur, nullptr) : "";
  HumalisTache *taches = nullptr;
  size_t n = 0;
  char err[512] = {0};
  int rc = hv_taches(img, c, tolerance, &taches, &n, err, sizeof(err));
  if (jCouleur) env->ReleaseStringUTFChars(jCouleur, c);
  hv_liberer_image(img);
  if (rc != 0) { lever_exception(env, err); return nullptr; }
  std::ostringstream os;
  os << "[";
  for (size_t i = 0; i < n; ++i) {
    if (i > 0) os << ",";
    os << "{\\"centre\\":{\\"x\\":" << taches[i].centre_x << ",\\"y\\":" << taches[i].centre_y
       << "},\\"surface\\":" << taches[i].surface
       << ",\\"boite\\":{\\"x\\":" << taches[i].boite_x << ",\\"y\\":" << taches[i].boite_y
       << ",\\"largeur\\":" << taches[i].boite_largeur << ",\\"hauteur\\":" << taches[i].boite_hauteur << "}}";
  }
  os << "]";
  hv_liberer_taches(taches);
  return env->NewStringUTF(os.str().c_str());
}

JNIEXPORT jstring JNICALL ${p}_nativeLignes(JNIEnv *env, jobject, jbyteArray octets) {
  HumalisImage *img = decoder_jni(env, octets);
  if (!img) return nullptr;
  HumalisLigne *lignes = nullptr;
  size_t n = 0;
  char err[512] = {0};
  int rc = hv_lignes(img, &lignes, &n, err, sizeof(err));
  hv_liberer_image(img);
  if (rc != 0) { lever_exception(env, err); return nullptr; }
  std::ostringstream os;
  os << "[";
  for (size_t i = 0; i < n; ++i) {
    if (i > 0) os << ",";
    os << "{\\"debut\\":{\\"x\\":" << lignes[i].debut_x << ",\\"y\\":" << lignes[i].debut_y
       << "},\\"fin\\":{\\"x\\":" << lignes[i].fin_x << ",\\"y\\":" << lignes[i].fin_y
       << "},\\"angle\\":" << lignes[i].angle << "}";
  }
  os << "]";
  hv_liberer_lignes(lignes);
  return env->NewStringUTF(os.str().c_str());
}

JNIEXPORT jstring JNICALL ${p}_nativeCodesQr(JNIEnv *env, jobject, jbyteArray octets) {
  HumalisImage *img = decoder_jni(env, octets);
  if (!img) return nullptr;
  HumalisCodeQr *codes = nullptr;
  size_t n = 0;
  char err[512] = {0};
  int rc = hv_codes_qr(img, &codes, &n, err, sizeof(err));
  hv_liberer_image(img);
  if (rc != 0) { lever_exception(env, err); return nullptr; }
  std::ostringstream os;
  os << "[";
  for (size_t i = 0; i < n; ++i) {
    if (i > 0) os << ",";
    os << "{\\"texte\\":" << echapper_json(codes[i].texte)
       << ",\\"centre\\":{\\"x\\":" << codes[i].centre_x << ",\\"y\\":" << codes[i].centre_y
       << "},\\"boite\\":{\\"x\\":" << codes[i].boite_x << ",\\"y\\":" << codes[i].boite_y
       << ",\\"largeur\\":" << codes[i].boite_largeur << ",\\"hauteur\\":" << codes[i].boite_hauteur << "}}";
  }
  os << "]";
  hv_liberer_codes_qr(codes, n);
  return env->NewStringUTF(os.str().c_str());
}

JNIEXPORT jintArray JNICALL ${p}_nativePixel(JNIEnv *env, jobject, jbyteArray octets, jint x, jint y) {
  HumalisImage *img = decoder_jni(env, octets);
  if (!img) return nullptr;
  HumalisPixel p = {0, 0, 0};
  char err[512] = {0};
  int rc = hv_pixel(img, x, y, &p, err, sizeof(err));
  hv_liberer_image(img);
  if (rc != 0) { lever_exception(env, err); return nullptr; }
  jint rgb[3] = { p.rouge, p.vert, p.bleu };
  jintArray res = env->NewIntArray(3);
  if (res) env->SetIntArrayRegion(res, 0, 3, rgb);
  return res;
}

JNIEXPORT jbyteArray JNICALL ${p}_nativeEncoder(JNIEnv *env, jobject, jbyteArray octets, jstring jExt) {
  HumalisImage *img = decoder_jni(env, octets);
  if (!img) return nullptr;
  const char *ext = jExt ? env->GetStringUTFChars(jExt, nullptr) : ".png";
  jbyteArray res = encoder_jni(env, img, ext);
  if (jExt) env->ReleaseStringUTFChars(jExt, ext);
  hv_liberer_image(img);
  return res;
}

JNIEXPORT jstring JNICALL ${p}_nativeEtalonner(JNIEnv *env, jobject, jobjectArray jImages, jint colonnes, jint lignes, jdouble tailleCase) {
  if (!jImages) { lever_exception(env, "liste d'images absente"); return nullptr; }
  jsize nb = env->GetArrayLength(jImages);
  std::vector<HumalisImage *> imgs;
  imgs.reserve(static_cast<size_t>(nb));
  for (jsize i = 0; i < nb; ++i) {
    auto arr = reinterpret_cast<jbyteArray>(env->GetObjectArrayElement(jImages, i));
    HumalisImage *im = decoder_jni(env, arr);
    env->DeleteLocalRef(arr);
    if (!im) {
      for (auto *p : imgs) hv_liberer_image(p);
      return nullptr;
    }
    imgs.push_back(im);
  }
  HumalisEtalonnage etal;
  char err[512] = {0};
  int rc = hv_etalonner_camera(imgs.data(), imgs.size(), colonnes, lignes, tailleCase, &etal, err, sizeof(err));
  for (auto *p : imgs) hv_liberer_image(p);
  if (rc != 0) { lever_exception(env, err); return nullptr; }
  std::ostringstream os;
  os << "{\\"largeur\\":" << etal.largeur << ",\\"hauteur\\":" << etal.hauteur
     << ",\\"fx\\":" << etal.fx << ",\\"fy\\":" << etal.fy << ",\\"cx\\":" << etal.cx << ",\\"cy\\":" << etal.cy
     << ",\\"matrice\\":[";
  for (int i = 0; i < 9; ++i) { if (i > 0) os << ","; os << etal.matrice[i]; }
  os << "],\\"distorsion\\":[";
  for (int i = 0; i < 5; ++i) { if (i > 0) os << ","; os << etal.distorsion[i]; }
  os << "],\\"erreur\\":" << etal.erreur << "}";
  return env->NewStringUTF(os.str().c_str());
}

JNIEXPORT jstring JNICALL ${p}_nativeMarqueurs(JNIEnv *env, jobject, jbyteArray octets) {
  HumalisImage *img = decoder_jni(env, octets);
  if (!img) return nullptr;
  HumalisMarqueur *marqueurs = nullptr;
  size_t n = 0;
  char err[512] = {0};
  int rc = hv_marqueurs(img, &marqueurs, &n, err, sizeof(err));
  hv_liberer_image(img);
  if (rc != 0) { lever_exception(env, err); return nullptr; }
  std::ostringstream os;
  os << "[";
  for (size_t i = 0; i < n; ++i) {
    if (i > 0) os << ",";
    os << "{\\"numero\\":" << marqueurs[i].numero << ",\\"coins\\":[";
    for (int k = 0; k < 4; ++k) {
      if (k > 0) os << ",";
      os << "{\\"x\\":" << marqueurs[i].coins_x[k] << ",\\"y\\":" << marqueurs[i].coins_y[k] << "}";
    }
    os << "],\\"centre\\":{\\"x\\":" << marqueurs[i].centre_x << ",\\"y\\":" << marqueurs[i].centre_y << "}";
    if (marqueurs[i].a_pose) {
      os << ",\\"position\\":{\\"x\\":" << marqueurs[i].pos_x << ",\\"y\\":" << marqueurs[i].pos_y << ",\\"z\\":" << marqueurs[i].pos_z << "}"
         << ",\\"orientation\\":{\\"x\\":" << marqueurs[i].orient_x << ",\\"y\\":" << marqueurs[i].orient_y << ",\\"z\\":" << marqueurs[i].orient_z << "}";
    } else {
      os << ",\\"position\\":null,\\"orientation\\":null";
    }
    os << "}";
  }
  os << "]";
  hv_liberer_marqueurs(marqueurs);
  return env->NewStringUTF(os.str().c_str());
}

JNIEXPORT jstring JNICALL ${p}_nativeObjets(JNIEnv *env, jobject, jbyteArray octets, jbyteArray jModele, jstring jSha, jstring jEtiq) {
  HumalisImage *img = decoder_jni(env, octets);
  if (!img) return nullptr;
  if (!jModele) { hv_liberer_image(img); lever_exception(env, "modèle ONNX absent"); return nullptr; }
  jsize mn = env->GetArrayLength(jModele);
  std::vector<uint8_t> mod(static_cast<size_t>(mn));
  if (mn > 0) env->GetByteArrayRegion(jModele, 0, mn, reinterpret_cast<jbyte *>(mod.data()));
  const char *sha = jSha ? env->GetStringUTFChars(jSha, nullptr) : "";
  const char *etiq = jEtiq ? env->GetStringUTFChars(jEtiq, nullptr) : nullptr;
  HumalisObjet *objets = nullptr;
  size_t n = 0;
  char err[512] = {0};
  int rc = hv_objets(img, mod.data(), mod.size(), sha, (etiq && etiq[0]) ? etiq : nullptr, &objets, &n, err, sizeof(err));
  if (jSha) env->ReleaseStringUTFChars(jSha, sha);
  if (jEtiq) env->ReleaseStringUTFChars(jEtiq, etiq);
  hv_liberer_image(img);
  if (rc != 0) { lever_exception(env, err); return nullptr; }
  std::ostringstream os;
  os << "[";
  for (size_t i = 0; i < n; ++i) {
    if (i > 0) os << ",";
    os << "{\\"etiquette\\":" << echapper_json(objets[i].etiquette)
       << ",\\"confiance\\":" << objets[i].confiance
       << ",\\"boite\\":{\\"x\\":" << objets[i].boite_x << ",\\"y\\":" << objets[i].boite_y
       << ",\\"largeur\\":" << objets[i].boite_largeur << ",\\"hauteur\\":" << objets[i].boite_hauteur << "}}";
  }
  os << "]";
  hv_liberer_objets(objets, n);
  return env->NewStringUTF(os.str().c_str());
}

JNIEXPORT jstring JNICALL ${p}_nativeMouvement(JNIEnv *env, jobject, jbyteArray octets1, jbyteArray octets2) {
  HumalisImage *img1 = decoder_jni(env, octets1);
  if (!img1) return nullptr;
  HumalisImage *img2 = decoder_jni(env, octets2);
  if (!img2) { hv_liberer_image(img1); return nullptr; }
  HumalisMouvement mv;
  char err[512] = {0};
  int rc = hv_mouvement(img1, img2, &mv, err, sizeof(err));
  hv_liberer_image(img1);
  hv_liberer_image(img2);
  if (rc != 0) { lever_exception(env, err); return nullptr; }
  std::ostringstream os;
  os << "{\\"x\\":" << mv.x << ",\\"y\\":" << mv.y << ",\\"amplitude\\":" << mv.amplitude << ",\\"angle\\":" << mv.angle << "}";
  return env->NewStringUTF(os.str().c_str());
}

}
`;
}

/** CMakeLists.txt NDK liant `libvision_humalis.so` au SDK Android officiel OpenCV 5.1.0. */
const CMAKE_VISION_ANDROID = `# Produit par Humalis : vision S7 avec le SDK Android officiel OpenCV ${VERSION_OPENCV} (SHA-256 ${EMPREINTE_OPENCV_ANDROID}).
cmake_minimum_required(VERSION 3.22.1)
project(vision_humalis CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if(DEFINED ENV{OPENCV_ANDROID_SDK})
  set(OpenCV_DIR "$ENV{OPENCV_ANDROID_SDK}/sdk/native/jni")
elseif(EXISTS "\${CMAKE_CURRENT_SOURCE_DIR}/OpenCV-android-sdk/sdk/native/jni")
  set(OpenCV_DIR "\${CMAKE_CURRENT_SOURCE_DIR}/OpenCV-android-sdk/sdk/native/jni")
endif()

find_package(OpenCV ${VERSION_OPENCV} REQUIRED COMPONENTS core imgproc objdetect imgcodecs calib video dnn)

add_library(vision_humalis SHARED
  humalis-vision.cpp
  pont_jni.cpp
)
target_include_directories(vision_humalis PRIVATE \${CMAKE_CURRENT_SOURCE_DIR} \${OpenCV_INCLUDE_DIRS})
target_link_libraries(vision_humalis PRIVATE \${OpenCV_LIBS} log)
`;

/** Les fichiers C++/JNI à placer dans `app/src/main/cpp/vision/`. */
export function fichiersVisionAndroid(paquet: string, dossier = 'app/src/main/cpp/vision'): Map<string, string> {
  return new Map([
    [`${dossier}/CMakeLists.txt`, CMAKE_VISION_ANDROID],
    [`${dossier}/humalis-vision.h`, HUMALIS_VISION_H],
    [`${dossier}/humalis-vision.cpp`, HUMALIS_VISION_CPP],
    [`${dossier}/pont_jni.cpp`, pontJniVision(paquet)],
  ]);
}

/** `Vision.kt` avec les modèles du programme : leur empreinte et leurs étiquettes sont dans le code signé. */
export const visionKotlin = (modeles: ModelesVision): string => VISION_KOTLIN.replace('ModeleVision> = emptyMap()', () => `ModeleVision> = ${modeles.size === 0 ? 'emptyMap()' : `mapOf(${[...modeles].map(([chemin, m]) => `${chaineKotlin(chemin)} to ModeleVision(${chaineKotlin(m.sha256)}, listOf(${m.etiquettes.map(chaineKotlin).join(', ')}))`).join(', ')})`}`);

/** `Vision.kt` : façade Kotlin autour de `libvision_humalis.so` (OpenCV 5.1.0 NDK). */
export const VISION_KOTLIN = String.raw`// Produit par Humalis : la vision par ordinateur (OpenCV ${VERSION_OPENCV}, pont JNI humalis-vision).
package PAQUET

import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

data class ImageVisionHumalis(val octets: ByteArray, val largeur: Int = 0, val hauteur: Int = 0) {
    override fun toString(): String = "image(" + largeur + "x" + hauteur + ")"
}

object VisionHumalis {
    private val EXTENSIONS_PERMISES = setOf(".png", ".jpg", ".jpeg", ".webp", ".bmp")
    private var chargee = false

    init {
        try {
            System.loadLibrary("vision_humalis")
            chargee = true
        } catch (_: UnsatisfiedLinkError) {
            chargee = false
        }
    }

    private external fun nativeInfos(octets: ByteArray): IntArray
    private external fun nativeGris(octets: ByteArray): ByteArray
    private external fun nativeRedimensionner(octets: ByteArray, largeur: Int, hauteur: Int): ByteArray
    private external fun nativeFlou(octets: ByteArray, rayon: Int): ByteArray
    private external fun nativeBords(octets: ByteArray): ByteArray
    private external fun nativeTaches(octets: ByteArray, couleur: String, tolerance: Double): String
    private external fun nativeLignes(octets: ByteArray): String
    private external fun nativeCodesQr(octets: ByteArray): String
    private external fun nativePixel(octets: ByteArray, x: Int, y: Int): IntArray
    private external fun nativeEncoder(octets: ByteArray, extension: String): ByteArray
    private external fun nativeEtalonner(images: Array<ByteArray>, colonnes: Int, lignes: Int, tailleCase: Double): String
    private external fun nativeMarqueurs(octets: ByteArray): String
    private external fun nativeObjets(octets: ByteArray, modele: ByteArray, sha256: String, etiquettes: String): String
    private external fun nativeMouvement(octets1: ByteArray, octets2: ByteArray): String

    private fun exigerBibliotheque() {
        if (!chargee) error("la bibliothèque native vision_humalis (OpenCV ${VERSION_OPENCV}) n'est pas chargée.")
    }

    /** Le fichier d'une image tient en quelques dizaines de Mo : au-delà, il n'est pas lu. */
    private const val TAILLE_MAX_IMAGE = 64L * 1024 * 1024
    private const val TAILLE_MAX_MODELE = 256L * 1024 * 1024

    private class ModeleVision(val sha256: String, val etiquettes: List<String>)
    /** Les modèles du programme, déclarés dans humalis.modeles.json à la compilation. */
    private val modeles: Map<String, ModeleVision> = emptyMap()

    /** Une adresse de contenu, lue sans jamais garder plus que le plafond. */
    private fun lireBorne(flux: java.io.InputStream): ByteArray {
        val sortie = java.io.ByteArrayOutputStream()
        val tampon = ByteArray(65536)
        while (true) {
            val n = flux.read(tampon)
            if (n < 0) break
            if (sortie.size() + n > TAILLE_MAX_IMAGE) error("l'image dépasse la taille maximale autorisée.")
            sortie.write(tampon, 0, n)
        }
        return sortie.toByteArray()
    }

    /**
     * Le fichier d'une fiche : une copie que l'application garde chez elle (une photo prise, un fichier choisi ou reçu, une
     * image enregistrée). Une fiche venue d'ailleurs ne fait lire ni un autre fichier de l'appareil, ni un fichier sans fin.
     */
    private fun fichierDeLApplication(chemin: String): File {
        val ctx = Appli.contexte
        val fichier = File(chemin).canonicalFile
        val chezElle = listOf(ctx.cacheDir, ctx.filesDir).any { fichier.path.startsWith(it.canonicalPath + File.separator) }
        if (!chezElle || !fichier.isFile) error("ce fichier n'est pas une image gardée par l'application.")
        if (fichier.length() > TAILLE_MAX_IMAGE) error("l'image dépasse la taille maximale autorisée.")
        return fichier
    }

    private fun octetsDe(source: Any?): ByteArray = when (source) {
        is ImageVisionHumalis -> source.octets
        is ByteArray -> source
        is Map<*, *> -> {
            val brut = source["octets"]
            if (brut is ByteArray) brut
            else {
                val uriStr = source["uri"]?.toString() ?: source["chemin"]?.toString()
                if (uriStr == null) error("la fiche fournie ne contient pas d'image.")
                else if (uriStr.startsWith("content://")) {
                    Appli.contexte.contentResolver.openInputStream(Uri.parse(uriStr))?.use { lireBorne(it) }
                        ?: error("impossible de lire l'image sélectionnée.")
                } else fichierDeLApplication(uriStr.removePrefix("file://")).readBytes()
            }
        }
        else -> error("la valeur fournie n'est pas une image (octets PNG, JPEG, WebP ou BMP attendus).")
    }

    private fun verifierChemin(chemin: String): Pair<String, String> {
        if (chemin.isEmpty()) error("le chemin d'enregistrement d'image est vide.")
        if (chemin.contains('\u0000')) error("le chemin d'image contient un caractère interdit.")
        if (chemin.startsWith("/") || chemin.startsWith("\\") || chemin.contains("://")) {
            error("chemin d'image absolu ou adresse interdits : utilisez un chemin relatif dans le projet.")
        }
        if (chemin.split('/', '\\').any { it == ".." }) {
            error("le chemin d'image ne peut pas sortir du projet avec « .. ».")
        }
        val point = chemin.lastIndexOf('.')
        if (point < 0) error("extension d'image manquante : utilisez .png, .jpg, .jpeg, .webp ou .bmp.")
        val ext = chemin.substring(point).lowercase()
        if (ext !in EXTENSIONS_PERMISES) {
            error("format d'image non autorisé : utilisez .png, .jpg, .jpeg, .webp ou .bmp.")
        }
        return chemin to ext
    }

    private fun emballer(octets: ByteArray): ImageVisionHumalis {
        val dims = nativeInfos(octets)
        return ImageVisionHumalis(octets, dims[0], dims[1])
    }

    fun gris(source: Any?): ImageVisionHumalis {
        exigerBibliotheque()
        return emballer(nativeGris(octetsDe(source)))
    }

    fun redimensionner(source: Any?, largeur: Int, hauteur: Int): ImageVisionHumalis {
        exigerBibliotheque()
        return emballer(nativeRedimensionner(octetsDe(source), largeur, hauteur))
    }

    fun flou(source: Any?, rayon: Int): ImageVisionHumalis {
        exigerBibliotheque()
        return emballer(nativeFlou(octetsDe(source), rayon))
    }

    fun bords(source: Any?): ImageVisionHumalis {
        exigerBibliotheque()
        return emballer(nativeBords(octetsDe(source)))
    }

    fun taches(source: Any?, couleur: String, tolerance: Double = -1.0): List<Map<String, Any?>> {
        exigerBibliotheque()
        val arr = JSONArray(nativeTaches(octetsDe(source), couleur, tolerance))
        return List(arr.length()) { i ->
            val o = arr.getJSONObject(i)
            val c = o.getJSONObject("centre")
            val b = o.getJSONObject("boite")
            mapOf(
                "centre" to mapOf("x" to c.getDouble("x"), "y" to c.getDouble("y")),
                "surface" to o.getDouble("surface"),
                "boite" to mapOf("x" to b.getInt("x"), "y" to b.getInt("y"), "largeur" to b.getInt("largeur"), "hauteur" to b.getInt("hauteur")),
            )
        }
    }

    fun lignes(source: Any?): List<Map<String, Any?>> {
        exigerBibliotheque()
        val arr = JSONArray(nativeLignes(octetsDe(source)))
        return List(arr.length()) { i ->
            val o = arr.getJSONObject(i)
            val d = o.getJSONObject("debut")
            val f = o.getJSONObject("fin")
            mapOf(
                "debut" to mapOf("x" to d.getDouble("x"), "y" to d.getDouble("y")),
                "fin" to mapOf("x" to f.getDouble("x"), "y" to f.getDouble("y")),
                "angle" to o.getDouble("angle"),
            )
        }
    }

    fun codesQr(source: Any?): List<Map<String, Any?>> {
        exigerBibliotheque()
        val arr = JSONArray(nativeCodesQr(octetsDe(source)))
        return List(arr.length()) { i ->
            val o = arr.getJSONObject(i)
            val c = o.getJSONObject("centre")
            val b = o.getJSONObject("boite")
            mapOf(
                "texte" to o.getString("texte"),
                "centre" to mapOf("x" to c.getDouble("x"), "y" to c.getDouble("y")),
                "boite" to mapOf("x" to b.getInt("x"), "y" to b.getInt("y"), "largeur" to b.getInt("largeur"), "hauteur" to b.getInt("hauteur")),
            )
        }
    }

    fun pixel(source: Any?, x: Int, y: Int): Map<String, Any?> {
        exigerBibliotheque()
        val rgb = nativePixel(octetsDe(source), x, y)
        return mapOf("rouge" to rgb[0], "vert" to rgb[1], "bleu" to rgb[2])
    }

    fun largeur(source: Any?): Int {
        if (source is ImageVisionHumalis && source.largeur > 0) return source.largeur
        exigerBibliotheque()
        return nativeInfos(octetsDe(source))[0]
    }

    fun hauteur(source: Any?): Int {
        if (source is ImageVisionHumalis && source.hauteur > 0) return source.hauteur
        exigerBibliotheque()
        return nativeInfos(octetsDe(source))[1]
    }

    fun enregistrer(source: Any?, chemin: String) {
        val (relatif, ext) = verifierChemin(chemin)
        exigerBibliotheque()
        val encodes = nativeEncoder(octetsDe(source), ext)
        val ctx = Appli.contexte
        val racine = ctx.filesDir.canonicalFile
        val cible = File(racine, relatif).canonicalFile
        if (!cible.path.startsWith(racine.path + File.separator)) {
            error("le chemin d'image ne peut pas sortir du projet.")
        }
        cible.parentFile?.mkdirs()
        cible.writeBytes(encodes)
    }

    fun etalonner(source: Any?, colonnes: Int, lignes: Int, tailleCase: Double): Map<String, Any?> {
        exigerBibliotheque()
        val elements = (source as? List<*>) ?: error("« etalonner la camera » attend une liste d'images.")
        if (elements.isEmpty()) error("« etalonner la camera » attend au moins une image.")
        val imgs = Array(elements.size) { i -> octetsDe(elements[i]) }
        val o = JSONObject(nativeEtalonner(imgs, colonnes, lignes, tailleCase))
        val mArr = o.getJSONArray("matrice")
        val dArr = o.getJSONArray("distorsion")
        return mapOf(
            "largeur" to o.getInt("largeur"),
            "hauteur" to o.getInt("hauteur"),
            "fx" to o.getDouble("fx"),
            "fy" to o.getDouble("fy"),
            "cx" to o.getDouble("cx"),
            "cy" to o.getDouble("cy"),
            "matrice" to List(mArr.length()) { mArr.getDouble(it) },
            "distorsion" to List(dArr.length()) { dArr.getDouble(it) },
            "erreur" to o.getDouble("erreur"),
        )
    }

    fun marqueurs(source: Any?): List<Map<String, Any?>> {
        exigerBibliotheque()
        val arr = JSONArray(nativeMarqueurs(octetsDe(source)))
        return List(arr.length()) { i ->
            val o = arr.getJSONObject(i)
            val c = o.getJSONObject("centre")
            val coinsArr = o.getJSONArray("coins")
            val coins = List(coinsArr.length()) { k ->
                val pt = coinsArr.getJSONObject(k)
                mapOf("x" to pt.getDouble("x"), "y" to pt.getDouble("y"))
            }
            val pos = if (o.isNull("position")) null else o.getJSONObject("position").let {
                mapOf("x" to it.getDouble("x"), "y" to it.getDouble("y"), "z" to it.getDouble("z"))
            }
            val ori = if (o.isNull("orientation")) null else o.getJSONObject("orientation").let {
                mapOf("x" to it.getDouble("x"), "y" to it.getDouble("y"), "z" to it.getDouble("z"))
            }
            mapOf(
                "numero" to o.getInt("numero"),
                "coins" to coins,
                "centre" to mapOf("x" to c.getDouble("x"), "y" to c.getDouble("y")),
                "position" to pos,
                "orientation" to ori,
            )
        }
    }

    fun objets(source: Any?, modele: String): List<Map<String, Any?>> {
        if (modele.isEmpty() || modele.startsWith("/") || modele.startsWith("\\") || modele.contains("://") || modele.split('/', '\\').any { it == ".." } || !modele.lowercase().endsWith(".onnx")) {
            error("chemin de modèle ONNX interdit : utilisez un chemin relatif .onnx dans le projet.")
        }
        exigerBibliotheque()
        val ctx = Appli.contexte
        val racine = ctx.filesDir.canonicalFile
        // L'empreinte et les étiquettes viennent de la compilation, jamais d'un fichier posé à côté du modèle.
        val regle = modeles[modele] ?: error("le modèle « $modele » n'est pas déclaré avec son empreinte sha256 dans humalis.modeles.json.")
        val sha = regle.sha256
        val etiq = regle.etiquettes.joinToString("\n")
        // Le modèle que l'application emporte ; sinon, celui qu'elle a rangé chez elle. Son empreinte est vérifiée ensuite.
        val modOctets = try { ctx.assets.open("vision-$sha.onnx").use { it.readBytes() } } catch (_: java.io.IOException) {
            val cible = File(racine, modele).canonicalFile
            if (!cible.path.startsWith(racine.path + File.separator)) error("le chemin du modèle ONNX ne peut pas sortir du projet.")
            if (!cible.isFile) error("modèle ONNX « $modele » introuvable dans l'application.")
            if (cible.length() > TAILLE_MAX_MODELE) error("le modèle ONNX « $modele » dépasse la taille maximale autorisée.")
            cible.readBytes()
        }
        val arr = JSONArray(nativeObjets(octetsDe(source), modOctets, sha, etiq))
        return List(arr.length()) { i ->
            val o = arr.getJSONObject(i)
            val b = o.getJSONObject("boite")
            mapOf(
                "etiquette" to o.getString("etiquette"),
                "confiance" to o.getDouble("confiance"),
                "boite" to mapOf("x" to b.getDouble("x"), "y" to b.getDouble("y"), "largeur" to b.getDouble("largeur"), "hauteur" to b.getDouble("hauteur")),
            )
        }
    }

    fun mouvement(source1: Any?, source2: Any?): Map<String, Any?> {
        exigerBibliotheque()
        val o = JSONObject(nativeMouvement(octetsDe(source1), octetsDe(source2)))
        return mapOf(
            "x" to o.getDouble("x"),
            "y" to o.getDouble("y"),
            "amplitude" to o.getDouble("amplitude"),
            "angle" to o.getDouble("angle"),
        )
    }
}

fun visionGrisHumalis(img: Any?): ImageVisionHumalis = VisionHumalis.gris(img)
fun visionRedimensionnerHumalis(img: Any?, largeur: Any?, hauteur: Any?): ImageVisionHumalis =
    VisionHumalis.redimensionner(img, nombre(largeur).toInt(), nombre(hauteur).toInt())
fun visionFlouHumalis(img: Any?, rayon: Any?): ImageVisionHumalis = VisionHumalis.flou(img, nombre(rayon).toInt())
fun visionBordsHumalis(img: Any?): ImageVisionHumalis = VisionHumalis.bords(img)
fun visionTachesHumalis(img: Any?, couleur: Any?, tolerance: Any? = -1.0): List<Map<String, Any?>> =
    VisionHumalis.taches(img, texte(couleur), nombre(tolerance))
fun visionLignesHumalis(img: Any?): List<Map<String, Any?>> = VisionHumalis.lignes(img)
fun visionCodesQrHumalis(img: Any?): List<Map<String, Any?>> = VisionHumalis.codesQr(img)
fun visionPixelHumalis(img: Any?, x: Any?, y: Any?): Map<String, Any?> =
    VisionHumalis.pixel(img, nombre(x).toInt(), nombre(y).toInt())
fun visionLargeurHumalis(img: Any?): Int = VisionHumalis.largeur(img)
fun visionHauteurHumalis(img: Any?): Int = VisionHumalis.hauteur(img)
fun visionMarqueursHumalis(img: Any?): List<Map<String, Any?>> = VisionHumalis.marqueurs(img)
fun visionObjetsHumalis(img: Any?, modele: Any?): List<Map<String, Any?>> = VisionHumalis.objets(img, texte(modele))
fun visionMouvementHumalis(img1: Any?, img2: Any?): Map<String, Any?> = VisionHumalis.mouvement(img1, img2)

fun plusGrandeDeHumalis(liste: Any?): Any? {
    val elements = (liste as? List<*>) ?: error("« la plus grande de » attend une liste non vide.")
    if (elements.isEmpty()) error("« la plus grande de » : la liste est vide.")
    fun score(v: Any?): Double = when (v) {
        is Map<*, *> -> (v["surface"] as? Number)?.toDouble() ?: Double.NEGATIVE_INFINITY
        is Number -> v.toDouble()
        else -> Double.NEGATIVE_INFINITY
    }
    return elements.maxBy { score(it) }
}
`;
