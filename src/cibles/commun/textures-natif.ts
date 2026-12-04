/**
 * Le transcodeur de textures compressées .ktx2 sur Apple, Android et Windows (niveau 5C, phrase 47) :
 * Basis Universal (licence Apache-2.0, transcodeur SEUL — jamais l'encodeur), suivi sur le même modèle que Jolt
 * (`src/cibles/commun/physique-natif.ts`).
 *
 * Les sources du transcodeur sont téléchargées une fois d'une étiquette GitHub fixe dans `HUMALIS_CACHE`, seuls
 * les fichiers du dossier `transcoder/` et la licence `LICENSE` sont recopiés dans le projet produit, et notre
 * petite couche C (`textures_humalis.h` et `.cpp`) expose une fonction unique `ht_transcoder_ktx2` que Swift,
 * Android (JNI) et Windows (P/Invoke) appellent avec le format compressé natif de leur plateforme :
 * - Apple (Metal) : ASTC 4×4 (iOS / Apple Silicon) ou BC7 (Mac Intel), repli RGBA8 ;
 * - Android (OpenGL ES 3.0) : ASTC 4×4 si présent sinon ETC2 (obligatoire en ES 3.0), repli RGBA8 ;
 * - Windows (Direct3D 11) : BC7 (`DXGI_FORMAT_BC7_UNORM`), repli RGBA8.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { join, relative } from 'node:path';
import type { InfoMedia } from '../../ri/medias.js';

/** Étiquette GitHub fixe de BinomialLLC/basis_universal (licence Apache-2.0). */
export const VERSION_BASIS = '1_50_0_2';
const ADRESSE_BASIS = `https://github.com/BinomialLLC/basis_universal/archive/refs/tags/v${VERSION_BASIS}.tar.gz`;
/** L'empreinte SHA-256 de l'archive de l'étiquette, vérifiée à chaque téléchargement. */
export const EMPREINTE_BASIS = '0ef344cc7e3373ca9c15de2bd80512ea4ea17e09ed895febdf9e70f6c789bc27';

function dossierCache(): string {
  if (process.env.HUMALIS_CACHE) return process.env.HUMALIS_CACHE;
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Caches', 'humalis');
  if (platform() === 'win32') return join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'humalis');
  return join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'humalis');
}

export function dossierCacheBasis(): string {
  return join(dossierCache(), 'basis_universal', `basis_universal-${VERSION_BASIS}`);
}

/**
 * Les sources du transcodeur Basis Universal seul (`transcoder/*.h`, `transcoder/basisu_transcoder.cpp` et `LICENSE`),
 * jamais `encoder/`. Rend les chemins relatifs (`BasisUniversal/transcoder/...` et `BasisUniversal/LICENSE`).
 */
/**
 * Télécharge (une fois) et extrait le transcodeur : les sources C++ (`transcoder/`), la licence, et le transcodeur
 * WebAssembly déjà construit par le projet (`webgl/transcoder/build/basis_transcoder.js` et `.wasm`).
 */
export function assurerBasis(dire: (message: string) => void = () => {}): void {
  const dossier = dossierCacheBasis();
  if (['transcoder/basisu_transcoder.cpp', 'webgl/transcoder/build/basis_transcoder.wasm', 'zstd/zstddeclib.c'].every((f) => existsSync(join(dossier, f)))) return;
  const parent = join(dossierCache(), 'basis_universal');
  mkdirSync(parent, { recursive: true });
  const archive = join(parent, `basis_universal-${VERSION_BASIS}.tar.gz`);
  if (!existsSync(archive) || empreinte(archive) !== EMPREINTE_BASIS) {
    dire(`Téléchargement du transcodeur Basis Universal v${VERSION_BASIS} (textures .ktx2, licence Apache-2.0), une seule fois…`);
    try {
      execFileSync('curl', ['-sSfL', '-o', archive, ADRESSE_BASIS], { stdio: ['ignore', 'ignore', 'pipe'] });
    } catch {
      throw new Error(`les sources du transcodeur Basis Universal v${VERSION_BASIS} n’ont pas pu être téléchargées depuis ${ADRESSE_BASIS} : vérifiez la connexion, puis recompilez.`);
    }
    if (empreinte(archive) !== EMPREINTE_BASIS) {
      rmSync(archive, { force: true });
      throw new Error(`l’archive de Basis Universal v${VERSION_BASIS} téléchargée n’a pas l’empreinte attendue : elle a été écartée.`);
    }
  }
  const racine = `basis_universal-${VERSION_BASIS}`;
  execFileSync('tar', ['-xzf', archive, '-C', parent, `${racine}/transcoder`, `${racine}/LICENSE`, `${racine}/webgl/transcoder/build/basis_transcoder.js`, `${racine}/webgl/transcoder/build/basis_transcoder.wasm`, `${racine}/zstd/zstddeclib.c`, `${racine}/zstd/zstd.h`, `${racine}/zstd/LICENSE`], { stdio: 'ignore' });
}

export function sourcesDeBasis(dire: (message: string) => void = () => {}): Map<string, Buffer> {
  const dossier = dossierCacheBasis();
  assurerBasis(dire);
  const fichiers = new Map<string, Buffer>();
  const parcourir = (d: string) => {
    for (const nom of readdirSync(d)) {
      const chemin = join(d, nom);
      const rel = relative(dossier, chemin).split('\\').join('/');
      if (statSync(chemin).isDirectory()) {
        parcourir(chemin);
      } else if (/\.(h|hpp|cpp|inc)$/.test(nom)) {
        fichiers.set(`BasisUniversal/${rel}`, readFileSync(chemin));
      }
    }
  };
  parcourir(join(dossier, 'transcoder'));
  // Le décodeur Zstandard (licence BSD) : les .ktx2 UASTC sont souvent supercompressés par Zstandard.
  for (const f of ['zstd/zstd.h', 'zstd/zstddeclib.c', 'zstd/LICENSE']) if (existsSync(join(dossier, f))) fichiers.set(`BasisUniversal/${f}`, readFileSync(join(dossier, f)));
  if (existsSync(join(dossier, 'LICENSE'))) {
    fichiers.set('BasisUniversal/LICENSE', readFileSync(join(dossier, 'LICENSE')));
  }
  return fichiers;
}

export function sourcesDeBasisTexte(dire?: (message: string) => void): Map<string, string> {
  return new Map([...sourcesDeBasis(dire)].map(([c, octets]) => [c, octets.toString('utf8')]));
}

function empreinte(fichier: string): string {
  return createHash('sha256').update(readFileSync(fichier)).digest('hex');
}

export { emploieDesTexturesKtx2 } from './textures-ktx2.js';

/** L'en-tête C unique pour Apple (bridging header), Android (JNI) et Windows (DLL P/Invoke). */
export const TEXTURES_H = `// Produit par Humalis : transcodage des textures .ktx2 (Basis Universal ${VERSION_BASIS}, Apache-2.0), vue depuis C.
#ifndef TEXTURES_HUMALIS_H
#define TEXTURES_HUMALIS_H
#ifdef __cplusplus
extern "C" {
#endif

/** Format cible demandé : 0=RGBA8, 1=ASTC_4x4, 2=BC7, 3=ETC2_RGBA, 4=BC3. Jusqu'à 16 niveaux mip contigus dans donnees. */
typedef struct {
  int largeur;
  int hauteur;
  int format;
  int tailleOctets;
  int niveaux;
  int largeursNiveaux[16];
  int hauteursNiveaux[16];
  int decalagesNiveaux[16];
  int taillesNiveaux[16];
  unsigned char *donnees;
} HTTextureDecodee;

/** Transcode un fichier .ktx2 en mémoire vers formatCible (avec repli RGBA8 automatique). Rend 1 si réussi, 0 sinon. */
int ht_transcoder_ktx2(const unsigned char *octets, int longueur, int formatCible, HTTextureDecodee *sortie);

/** Libère la mémoire allouée dans sortie->donnees. */
void ht_liberer_texture(HTTextureDecodee *sortie);

#ifdef __cplusplus
}
#endif
#endif
`;

/**
 * La couche C++ du transcodeur KTX2.
 * Compile avec Basis Universal (`HUMALIS_AVEC_BASIS=1`) pour ETC1S/UASTC, et lit aussi directement
 * les KTX2 RGBA8 non compressés afin de fonctionner même sans les sources externes dans un essai léger.
 */
export const TEXTURES_CPP = String.raw`// Produit par Humalis : transcodeur KTX2 (Basis Universal, licence Apache-2.0).
#include "textures_humalis.h"

#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <mutex>

#ifdef HUMALIS_AVEC_BASIS
#include "BasisUniversal/transcoder/basisu_transcoder.h"
#endif

namespace {

constexpr unsigned char SIG_KTX2[12] = {0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a};

uint32_t lireU32(const unsigned char *p) {
  return uint32_t(p[0]) | (uint32_t(p[1]) << 8) | (uint32_t(p[2]) << 16) | (uint32_t(p[3]) << 24);
}

uint64_t lireU64(const unsigned char *p) {
  return uint64_t(lireU32(p)) | (uint64_t(lireU32(p + 4)) << 32);
}

constexpr uint32_t MAX_DIMENSION = 16384;
constexpr uint64_t MAX_SORTIE = 256ull * 1024 * 1024;

#ifdef HUMALIS_AVEC_BASIS
void preparerBasis() {
  static std::once_flag fait;
  std::call_once(fait, [] { basist::basisu_transcoder_init(); });
}

basist::transcoder_texture_format versFormatBasis(int formatCible) {
  switch (formatCible) {
    case 1: return basist::transcoder_texture_format::cTFASTC_4x4_RGBA;
    case 2: return basist::transcoder_texture_format::cTFBC7_RGBA;
    case 3: return basist::transcoder_texture_format::cTFETC2_RGBA;
    case 4: return basist::transcoder_texture_format::cTFBC3_RGBA;
    default: return basist::transcoder_texture_format::cTFRGBA32;
  }
}
#endif

}  // namespace

extern "C" {

int ht_transcoder_ktx2(const unsigned char *octets, int longueur, int formatCible, HTTextureDecodee *sortie) {
  if (!octets || !sortie || longueur < 104) return 0;
  std::memset(sortie, 0, sizeof(*sortie));
  if (std::memcmp(octets, SIG_KTX2, 12) != 0) return 0;

  const uint32_t vkFormat = lireU32(octets + 12);
  const uint32_t largeur = lireU32(octets + 20);
  const uint32_t hauteur = lireU32(octets + 24);
  const uint32_t nbNiveauxEntete = lireU32(octets + 40);
  const uint32_t supercomp = lireU32(octets + 44);
  if (largeur == 0 || hauteur == 0 || largeur > MAX_DIMENSION || hauteur > MAX_DIMENSION) return 0;
  if (nbNiveauxEntete > 16) return 0;

  const uint64_t tailleFichier = uint64_t(longueur);
  const uint32_t nbIndex = nbNiveauxEntete > 0 ? nbNiveauxEntete : 1;
  if (80ull + uint64_t(nbIndex) * 24ull > tailleFichier) return 0;
  auto dansFichier = [&](uint64_t off, uint64_t len) { return off <= tailleFichier && len <= tailleFichier - off; };
  // Pré-valider DFD, KVD, SGD et chaque entrée d'index de niveau sans débordement (Basis Universal additionne en 32/64 bits).
  if (!dansFichier(lireU32(octets + 48), lireU32(octets + 52))) return 0;
  if (!dansFichier(lireU32(octets + 56), lireU32(octets + 60))) return 0;
  if (!dansFichier(lireU64(octets + 64), lireU64(octets + 72))) return 0;
  for (uint32_t m = 0; m < nbIndex; m++) {
    const unsigned char *entree = octets + 80 + size_t(m) * 24;
    if (!dansFichier(lireU64(entree), lireU64(entree + 8)) || lireU64(entree + 16) > MAX_SORTIE) return 0;
  }

  const uint64_t nivOffset = lireU64(octets + 80);
  const uint64_t nivLongueur = lireU64(octets + 88);

  // KTX2 RGBA8 non supercompressé : copie directe.
  if ((vkFormat == 37 || vkFormat == 43) && supercomp == 0) {
    const uint64_t attendu = uint64_t(largeur) * uint64_t(hauteur) * 4ull;
    if (attendu == 0 || attendu > MAX_SORTIE || nivLongueur < attendu) return 0;
    auto *buf = static_cast<unsigned char *>(std::malloc(size_t(attendu)));
    if (!buf) return 0;
    std::memcpy(buf, octets + nivOffset, size_t(attendu));
    sortie->largeur = int(largeur);
    sortie->hauteur = int(hauteur);
    sortie->format = 0;
    sortie->tailleOctets = int(attendu);
    sortie->niveaux = 1;
    sortie->largeursNiveaux[0] = int(largeur);
    sortie->hauteursNiveaux[0] = int(hauteur);
    sortie->decalagesNiveaux[0] = 0;
    sortie->taillesNiveaux[0] = int(attendu);
    sortie->donnees = buf;
    return 1;
  }

#ifdef HUMALIS_AVEC_BASIS
  preparerBasis();
  basist::ktx2_transcoder ktx;
  if (!ktx.init(octets, uint32_t(longueur))) return 0;
  // La couche ne demande que des formats SDR (RGBA8, ASTC, BC7, ETC2, BC3) et les schémas gérés par Basis
  // (0=aucun, 1=BasisLZ pour ETC1S, 2=Zstandard pour UASTC) : évite les assert() internes de Basis Universal.
  if (ktx.is_hdr() || (!ktx.is_etc1s() && !ktx.is_uastc())) return 0;
  if (ktx.is_uastc() && supercomp != 0 && supercomp != 2) return 0;
  if (ktx.is_etc1s() && supercomp != 1) return 0;
  if (!ktx.start_transcoding()) return 0;

  const uint32_t nbNiveauxBrut = ktx.get_levels();
  const uint32_t nbNiveaux = nbNiveauxBrut > 16 ? 16 : (nbNiveauxBrut > 0 ? nbNiveauxBrut : 1);
  basist::ktx2_image_level_info infos[16];
  const auto &indexNiveaux = ktx.get_level_index();
  for (uint32_t mip = 0; mip < nbNiveaux; mip++) {
    if (!ktx.get_image_level_info(infos[mip], mip, 0, 0)) return 0;
    if (infos[mip].m_orig_width == 0 || infos[mip].m_orig_height == 0 || infos[mip].m_orig_width > MAX_DIMENSION || infos[mip].m_orig_height > MAX_DIMENSION) return 0;
    if (ktx.is_uastc() && mip < indexNiveaux.size()) {
      const uint64_t minBrut = uint64_t(infos[mip].m_total_blocks) * 16ull;
      const uint64_t tailleDispo = supercomp == 0 ? indexNiveaux[mip].m_byte_length : indexNiveaux[mip].m_uncompressed_byte_length;
      if (tailleDispo < minBrut) return 0;
      if (supercomp == 0 && ((indexNiveaux[mip].m_byte_offset & 3ull) != 0 || indexNiveaux[mip].m_uncompressed_byte_length != indexNiveaux[mip].m_byte_length)) return 0;
    }
  }

  int choisi = formatCible;
  basist::transcoder_texture_format tf = versFormatBasis(choisi);

  auto transcoder = [&](basist::transcoder_texture_format f, int code) -> bool {
    const uint64_t parBloc = basist::basis_get_bytes_per_block_or_pixel(f);
    if (parBloc == 0) return false;
    uint64_t tailleTotale = 0;
    uint32_t nbBlocsMip[16];
    uint64_t decalages[16];
    uint64_t tailles[16];
    for (uint32_t mip = 0; mip < nbNiveaux; mip++) {
      uint64_t nbBlocs = 0;
      if (f == basist::transcoder_texture_format::cTFRGBA32) {
        nbBlocs = uint64_t(infos[mip].m_orig_width) * uint64_t(infos[mip].m_orig_height);
      } else {
        const uint64_t bx = (uint64_t(infos[mip].m_orig_width) + 3ull) / 4ull;
        const uint64_t by = (uint64_t(infos[mip].m_orig_height) + 3ull) / 4ull;
        nbBlocs = bx * by;
        if (infos[mip].m_total_blocks != nbBlocs) return false;
      }
      if (nbBlocs == 0 || nbBlocs > UINT32_MAX || nbBlocs > MAX_SORTIE / parBloc) return false;
      const uint64_t tailleMip = nbBlocs * parBloc;
      if (tailleMip > MAX_SORTIE - tailleTotale) return false;
      nbBlocsMip[mip] = uint32_t(nbBlocs);
      decalages[mip] = tailleTotale;
      tailles[mip] = tailleMip;
      tailleTotale += tailleMip;
    }
    if (tailleTotale == 0 || tailleTotale > MAX_SORTIE) return false;
    auto *buf = static_cast<unsigned char *>(std::malloc(size_t(tailleTotale)));
    if (!buf) return false;
    // Un état neuf par tentative : si un niveau échoue en Zstandard, m_def_state de Basis Universal garderait
    // l'indice du niveau précédent avec un tampon redimensionné, faisant planter le repli RGBA8.
    basist::ktx2_transcoder_state etat;
    etat.clear();
    for (uint32_t mip = 0; mip < nbNiveaux; mip++) {
      if (!ktx.transcode_image_level(mip, 0, 0, buf + decalages[mip], nbBlocsMip[mip], f, 0, 0, 0, -1, -1, &etat)) {
        std::free(buf);
        return false;
      }
      sortie->largeursNiveaux[mip] = int(infos[mip].m_orig_width);
      sortie->hauteursNiveaux[mip] = int(infos[mip].m_orig_height);
      sortie->decalagesNiveaux[mip] = int(decalages[mip]);
      sortie->taillesNiveaux[mip] = int(tailles[mip]);
    }
    sortie->largeur = int(infos[0].m_orig_width);
    sortie->hauteur = int(infos[0].m_orig_height);
    sortie->format = code;
    sortie->tailleOctets = int(tailleTotale);
    sortie->niveaux = int(nbNiveaux);
    sortie->donnees = buf;
    return true;
  };

  if (transcoder(tf, choisi)) return 1;
  // Repli RGBA8 garanti si le format compressé n'est pas disponible.
  if (choisi != 0 && transcoder(basist::transcoder_texture_format::cTFRGBA32, 0)) return 1;
#endif
  return 0;
}

void ht_liberer_texture(HTTextureDecodee *sortie) {
  if (sortie && sortie->donnees) {
    std::free(sortie->donnees);
    sortie->donnees = nullptr;
  }
}

}  // extern "C"
`;

/** Le pont JNI d'Android pour `TexturesKtx2Natif` (son chemin remplace CLASSE_TEXTURES_HUMALIS). */
export const TEXTURES_JNI_CPP = String.raw`// Produit par Humalis : transcodeur KTX2 vu depuis Kotlin (JNI).
#include <jni.h>
#include "textures_humalis.h"

namespace {
jbyteArray transcoder(JNIEnv *env, jclass, jbyteArray entree, jint formatCible, jintArray infos) {
  if (!entree || !infos) return nullptr;
  jsize len = env->GetArrayLength(entree);
  if (len <= 0) return nullptr;
  jbyte *src = env->GetByteArrayElements(entree, nullptr);
  if (!src) return nullptr;
  HTTextureDecodee res{};
  int ok = ht_transcoder_ktx2(reinterpret_cast<const unsigned char *>(src), int(len), int(formatCible), &res);
  env->ReleaseByteArrayElements(entree, src, JNI_ABORT);
  if (!ok || !res.donnees || res.tailleOctets <= 0) {
    ht_liberer_texture(&res);
    return nullptr;
  }
  jint meta[68] = {};
  meta[0] = res.largeur;
  meta[1] = res.hauteur;
  meta[2] = res.format;
  meta[3] = res.niveaux;
  for (int m = 0; m < res.niveaux && m < 16; m++) {
    meta[4 + m * 4 + 0] = res.largeursNiveaux[m];
    meta[4 + m * 4 + 1] = res.hauteursNiveaux[m];
    meta[4 + m * 4 + 2] = res.decalagesNiveaux[m];
    meta[4 + m * 4 + 3] = res.taillesNiveaux[m];
  }
  const jsize nbInfos = env->GetArrayLength(infos);
  if (nbInfos > 0) env->SetIntArrayRegion(infos, 0, nbInfos < 68 ? nbInfos : 68, meta);
  jbyteArray out = env->NewByteArray(res.tailleOctets);
  if (!out) {
    ht_liberer_texture(&res);
    return nullptr;
  }
  env->SetByteArrayRegion(out, 0, res.tailleOctets, reinterpret_cast<const jbyte *>(res.donnees));
  ht_liberer_texture(&res);
  return out;
}

const JNINativeMethod METHODES[] = {
    {const_cast<char *>("transcoder"), const_cast<char *>("([BI[I)[B"), reinterpret_cast<void *>(transcoder)},
};
}  // namespace

extern "C" JNIEXPORT jint JNI_OnLoad(JavaVM *vm, void *) {
  JNIEnv *env = nullptr;
  if (vm->GetEnv(reinterpret_cast<void **>(&env), JNI_VERSION_1_6) != JNI_OK) return JNI_ERR;
  jclass classe = env->FindClass("CLASSE_TEXTURES_HUMALIS");
  if (!classe || env->RegisterNatives(classe, METHODES, 1) != 0) return JNI_ERR;
  return JNI_VERSION_1_6;
}
`;

/** CMakeLists.txt d'Android pour le transcodeur KTX2 (compilé avec ou sans les sources Basis Universal). */
export const CMAKE_TEXTURES_ANDROID = `# Produit par Humalis : transcodeur KTX2 (Basis Universal ${VERSION_BASIS}, Apache-2.0) pour Android.
cmake_minimum_required(VERSION 3.22.1)
project(textureshumalis C CXX)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(SOURCES textures_humalis.cpp textures_jni.cpp)
if(EXISTS "\${CMAKE_CURRENT_SOURCE_DIR}/BasisUniversal/transcoder/basisu_transcoder.cpp")
  list(APPEND SOURCES BasisUniversal/transcoder/basisu_transcoder.cpp BasisUniversal/zstd/zstddeclib.c)
  add_compile_definitions(HUMALIS_AVEC_BASIS=1 BASISD_SUPPORT_KTX2=1 BASISD_SUPPORT_KTX2_ZSTD=1 BASISU_SUPPORT_SSE=0)
endif()
add_library(textureshumalis SHARED \${SOURCES})
target_include_directories(textureshumalis PRIVATE \${CMAKE_CURRENT_SOURCE_DIR})
target_compile_options(textureshumalis PRIVATE -O2)
target_compile_definitions(textureshumalis PRIVATE NDEBUG)
`;

/** CMakeLists.txt de Windows pour compiler textures_humalis.dll (Basis Universal → BC7). */
export const CMAKE_TEXTURES_WINDOWS = `# Produit par Humalis : transcodeur KTX2 (Basis Universal ${VERSION_BASIS}, Apache-2.0) pour Windows.
cmake_minimum_required(VERSION 3.20)
project(textures_humalis C CXX)
set(CMAKE_CXX_STANDARD 17)
set(SOURCES textures_humalis.cpp)
if(EXISTS "\${CMAKE_CURRENT_SOURCE_DIR}/BasisUniversal/transcoder/basisu_transcoder.cpp")
  list(APPEND SOURCES BasisUniversal/transcoder/basisu_transcoder.cpp BasisUniversal/zstd/zstddeclib.c)
  add_compile_definitions(HUMALIS_AVEC_BASIS=1 BASISD_SUPPORT_KTX2=1 BASISD_SUPPORT_KTX2_ZSTD=1 BASISU_SUPPORT_SSE=0)
endif()
add_library(textures_humalis SHARED \${SOURCES})
set_target_properties(textures_humalis PROPERTIES
  WINDOWS_EXPORT_ALL_SYMBOLS ON
  MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
target_include_directories(textures_humalis PRIVATE \${CMAKE_CURRENT_SOURCE_DIR})
`;
