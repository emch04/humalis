// Banc du transcodeur de textures natif (textures_humalis.cpp sur Basis Universal) : appelle ht_transcoder_ktx2 comme
// Swift et C# le font, et le lien JNI comme Kotlin, puis CONSOMME le résultat comme l'application : la copie de
// tailleOctets octets, puis, pour chaque niveau, la lecture que fait l'envoi à la carte graphique (largeur × hauteur × 4
// octets en RGBA8, un bloc de 16 octets par carré de 4 × 4 pixels dans les formats compressés), à partir du décalage
// du niveau. Compilé avec AddressSanitizer et UndefinedBehaviorSanitizer.
//
//   banc-textures fichier <chemin.ktx2> <format>            la couche C (format : 0 RGBA8, 1 ASTC, 2 BC7, 3 ETC2, 4 BC3)
//   banc-textures jni <chemin.ktx2> <format>                le lien JNI
//   banc-textures lot <liste> <format> <c|jni>              chaque chemin de la liste, l'un après l'autre
//   banc-textures decompresser <entree.ktx2> <sortie.ktx2>  la même texture sans la supercompression Zstandard
//   banc-textures jni-invalide <cas> <chemin.ktx2>          appels JNI nuls, trop courts ou OOM
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <iterator>
#include <string>
#include <vector>

#include "BasisUniversal/zstd/zstd.h"
#include "jni-factice.h"
#include "textures_humalis.h"

extern "C" JNIEXPORT jint JNI_OnLoad(JavaVM *vm, void *);

namespace {

std::vector<unsigned char> lire(const char *chemin) {
  std::ifstream f(chemin, std::ios::binary);
  return std::vector<unsigned char>(std::istreambuf_iterator<char>(f), {});
}

volatile unsigned somme = 0;

/** Ce que lit l'envoi d'un niveau à la carte graphique. */
size_t octetsDuNiveau(int format, long w, long h) {
  if (w <= 0 || h <= 0) return 0;
  if (format == 0) return size_t(w) * size_t(h) * 4;
  return size_t((w + 3) / 4) * size_t((h + 3) / 4) * 16;
}

/** La consommation de l'application : la copie de `taille` octets, puis la lecture de chaque niveau dans la copie. */
void consommer(const unsigned char *donnees, long taille, int format, int niveaux, const int *largeurs, const int *hauteurs, const int *decalages) {
  if (taille <= 0) return;
  auto *copie = static_cast<unsigned char *>(std::malloc(size_t(taille)));
  std::memcpy(copie, donnees, size_t(taille));
  int n = niveaux < 1 ? 1 : (niveaux > 16 ? 16 : niveaux);
  for (int m = 0; m < n; m++) {
    size_t a_lire = octetsDuNiveau(format, largeurs[m], hauteurs[m]);
    const unsigned char *p = copie + decalages[m];
    for (size_t i = 0; i < a_lire; i += 64) somme = somme + p[i];
    if (a_lire) somme = somme + p[a_lire - 1];
  }
  std::free(copie);
}

int parC(const std::vector<unsigned char> &octets, int format) {
  // Le fichier dans un tampon de sa taille exacte, comme Data et byte[] dans l'application.
  auto *tampon = static_cast<unsigned char *>(std::malloc(octets.size() ? octets.size() : 1));
  if (!octets.empty()) std::memcpy(tampon, octets.data(), octets.size());
  HTTextureDecodee s;
  int ok = ht_transcoder_ktx2(tampon, int(octets.size()), format, &s);
  std::free(tampon);
  if (ok != 1 || !s.donnees || s.tailleOctets <= 0) {
    std::printf("refusee\n");
    return 0;
  }
  std::printf("transcodee %dx%d format %d taille %d niveaux %d\n", s.largeur, s.hauteur, s.format, s.tailleOctets, s.niveaux);
  consommer(s.donnees, s.tailleOctets, s.format, s.niveaux, s.largeursNiveaux, s.hauteursNiveaux, s.decalagesNiveaux);
  ht_liberer_texture(&s);
  return 1;
}

int parJni(const std::vector<unsigned char> &octets, int format) {
  auto transcoder = reinterpret_cast<jbyteArray (*)(JNIEnv *, jclass, jbyteArray, jint, jintArray)>(jf_methode("transcoder"));
  if (!transcoder) {
    std::fprintf(stderr, "banc textures : méthode JNI absente\n");
    std::exit(2);
  }
  int zeros[68] = {0};
  jintArray infos = jf_tableau_int(zeros, 68);
  jbyteArray sortie = transcoder(jf_env(), nullptr, jf_tableau_octets(octets.data(), octets.size()), format, infos);
  const int *i = static_cast<const int *>(jf_elements(infos));
  if (jf_exception() || !sortie || i[0] <= 0 || i[1] <= 0) {
    std::printf("refusee\n");
    return 0;
  }
  int largeurs[16], hauteurs[16], decalages[16];
  for (int m = 0; m < 16; m++) {
    largeurs[m] = i[4 + m * 4];
    hauteurs[m] = i[5 + m * 4];
    decalages[m] = i[6 + m * 4];
  }
  std::printf("transcodee %dx%d format %d taille %zu niveaux %d\n", i[0], i[1], i[2], jf_longueur(sortie), i[3]);
  consommer(static_cast<const unsigned char *>(jf_elements(sortie)), long(jf_longueur(sortie)), i[2], i[3], largeurs, hauteurs, decalages);
  return 1;
}

uint32_t u32(const unsigned char *p) { return uint32_t(p[0]) | uint32_t(p[1]) << 8 | uint32_t(p[2]) << 16 | uint32_t(p[3]) << 24; }
uint64_t u64(const unsigned char *p) { return uint64_t(u32(p)) | uint64_t(u32(p + 4)) << 32; }
void ecrire64(unsigned char *p, uint64_t v) {
  for (int i = 0; i < 8; i++) p[i] = static_cast<unsigned char>(v >> (8 * i));
}

/** La même texture sans supercompression : chaque niveau décompressé par Zstandard, l'index des niveaux réécrit. */
int decompresser(const char *entree, const char *sortie) {
  std::vector<unsigned char> f = lire(entree);
  if (f.size() < 80 || u32(&f[44]) != 2) return 2;
  uint32_t niveaux = u32(&f[40]);
  if (niveaux == 0) niveaux = 1;
  size_t finIndex = 80 + size_t(niveaux) * 24;
  // Les métadonnées (DFD, paires clé-valeur) restent à leur place ; les niveaux suivent, alignés sur 16 octets.
  size_t finMeta = finIndex;
  for (size_t champ : {48, 56}) {
    uint32_t off = u32(&f[champ]), lon = u32(&f[champ + 4]);
    if (off + lon > finMeta) finMeta = off + lon;
  }
  std::vector<unsigned char> o(f.begin(), f.begin() + long(finMeta));
  std::memset(&o[44], 0, 4);
  std::memset(&o[64], 0, 16);  // pas de données globales (sgd)
  for (uint32_t m = 0; m < niveaux; m++) {
    unsigned char *e = &f[80 + m * 24];
    uint64_t off = u64(e), lon = u64(e + 8), brut = u64(e + 16);
    std::vector<unsigned char> d(brut);
    size_t r = ZSTD_decompress(d.data(), d.size(), &f[off], lon);
    if (ZSTD_isError(r) || r != brut) return 3;
    while (o.size() % 16) o.push_back(0);
    unsigned char *s = &o[80 + m * 24];
    ecrire64(s, o.size());
    ecrire64(s + 8, brut);
    ecrire64(s + 16, brut);
    o.insert(o.end(), d.begin(), d.end());
  }
  std::ofstream(sortie, std::ios::binary).write(reinterpret_cast<const char *>(o.data()), long(o.size()));
  return 0;
}

}  // namespace

int main(int argc, char **argv) {
  if (argc < 4) {
    std::fprintf(stderr, "usage : banc-textures fichier|jni|lot|decompresser …\n");
    return 2;
  }
  std::string mode = argv[1];
  if (mode == "decompresser") return decompresser(argv[2], argv[3]);
  if (JNI_OnLoad(jf_vm(), nullptr) != JNI_VERSION_1_6) return 2;
  if (mode == "fichier") parC(lire(argv[2]), std::atoi(argv[3]));
  else if (mode == "jni") parJni(lire(argv[2]), std::atoi(argv[3]));
  else if (mode == "jni-invalide") {
    auto transcoder = reinterpret_cast<jbyteArray (*)(JNIEnv *, jclass, jbyteArray, jint, jintArray)>(jf_methode("transcoder"));
    if (!transcoder) return 2;
    std::string cas = argv[2];
    std::vector<unsigned char> octets = lire(argv[3]);
    int z[68] = {0};
    jbyteArray r = nullptr;
    if (cas == "entree-nulle") r = transcoder(jf_env(), nullptr, nullptr, 0, jf_tableau_int(z, 68));
    else if (cas == "infos-nulles") r = transcoder(jf_env(), nullptr, jf_tableau_octets(octets.data(), octets.size()), 0, nullptr);
    else if (cas == "infos-court") r = transcoder(jf_env(), nullptr, jf_tableau_octets(octets.data(), octets.size()), 0, jf_tableau_int(z, 2));
    else if (cas == "valide") r = transcoder(jf_env(), nullptr, jf_tableau_octets(octets.data(), octets.size()), 0, jf_tableau_int(z, 68));
    else return 2;
    (void)jf_exception();
    std::printf("%s\n", r ? "transcodee" : "refusee");
  } else if (mode == "lot" && argc >= 5) {
    std::ifstream liste(argv[2]);
    std::string chemin;
    bool jni = std::string(argv[4]) == "jni";
    while (std::getline(liste, chemin)) {
      if (chemin.empty()) continue;
      std::printf("essai %s : ", chemin.c_str());
      std::fflush(stdout);
      if (jni) parJni(lire(chemin.c_str()), std::atoi(argv[3]));
      else parC(lire(chemin.c_str()), std::atoi(argv[3]));
      std::fflush(stdout);
    }
  } else return 2;
  std::printf("banc textures : terminé\n");
  return 0;
}
