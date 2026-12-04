// Banc du son natif (son_humalis.c sur miniaudio) : donne un fichier son à la couche C comme Swift (hs_donnees), ou au
// lien JNI comme Kotlin, puis le joue comme l'application : une source en boucle, un son ponctuel, des réglages, un
// arrêt avec fondu. Le moteur tourne sur le périphérique « nul » de miniaudio : le décodage, le mélange, le passe-bas
// et la réverbération sont ceux de l'application. Compilé avec AddressSanitizer et UndefinedBehaviorSanitizer.
//
//   banc-son fichier <chemin> [ms]        la couche C (ms : durée de lecture, 150 par défaut)
//   banc-son jni <chemin> [ms]            le lien JNI
//   banc-son lot <liste> <c|jni> [ms]     chaque chemin de la liste
//   banc-son nan <chemin>                 paramètres NaN / Inf sur les réglages et l'arrêt
//   banc-son jni-invalide <cas>           appels JNI nuls ou OOM
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <iterator>
#include <string>
#include <thread>
#include <vector>

#include "jni-factice.h"
#include "miniaudio/miniaudio.h"
#include "son_humalis.h"

extern "C" JNIEXPORT jint JNI_OnLoad(JavaVM *vm, void *);

namespace {

std::vector<unsigned char> lire(const char *chemin) {
  std::ifstream f(chemin, std::ios::binary);
  return std::vector<unsigned char>(std::istreambuf_iterator<char>(f), {});
}

void attendre(int ms) { std::this_thread::sleep_for(std::chrono::milliseconds(ms)); }

/**
 * Le décodage du son ENTIER, par le même décodeur que le moteur emploie pour les octets gardés par hs_donnees
 * (ma_decoder_init_memory, flottants, canaux du fichier, 48 kHz) : le jeu le fait au fil de la lecture, le banc d'un
 * coup, pour atteindre la fin du fichier sans attendre sa durée. Au plus 30 minutes.
 */
unsigned long long decoderTout(const std::vector<unsigned char> &octets) {
  ma_decoder_config c = ma_decoder_config_init(ma_format_f32, 0, 48000);
  ma_decoder d;
  if (octets.empty() || ma_decoder_init_memory(octets.data(), octets.size(), &c, &d) != MA_SUCCESS) return 0;
  std::vector<float> tampon(4096 * 8);
  unsigned long long total = 0;
  while (total < 48000ull * 60 * 30) {
    ma_uint64 lues = 0;
    ma_uint64 voulues = 4096 / (d.outputChannels ? d.outputChannels : 1);
    if (voulues == 0 || ma_decoder_read_pcm_frames(&d, tampon.data(), voulues, &lues) != MA_SUCCESS || lues == 0) break;
    total += lues;
  }
  ma_decoder_uninit(&d);
  return total;
}

void jouer(const std::vector<unsigned char> &octets, bool jni, int ms) {
  const char *nom = "pack/son.wav";
  if (!hs_ouvrir()) {
    std::fprintf(stderr, "banc son : le moteur ne s'ouvre pas\n");
    std::exit(2);
  }
  int garde = 0, source = -1;
  if (!jni) {
    // Le fichier dans un tampon de sa taille exacte, comme Data dans l'application.
    void *tampon = std::malloc(octets.size() ? octets.size() : 1);
    if (!octets.empty()) std::memcpy(tampon, octets.data(), octets.size());
    garde = hs_donnees(nom, tampon, int(octets.size()));
    std::free(tampon);
    source = hs_source(nom);
    hs_ponctuel(nom, 1, 0, 2, 0.8, 4000);
  } else {
    JNIEnv *env = jf_env();
    auto donnees = reinterpret_cast<jboolean (*)(JNIEnv *, jclass, jstring, jbyteArray)>(jf_methode("donnees"));
    auto src = reinterpret_cast<jint (*)(JNIEnv *, jclass, jstring)>(jf_methode("source"));
    auto ponctuel = reinterpret_cast<void (*)(JNIEnv *, jclass, jstring, jdouble, jdouble, jdouble, jdouble, jdouble)>(jf_methode("ponctuel"));
    garde = donnees(env, nullptr, jf_chaine(nom), jf_tableau_octets(octets.data(), octets.size())) ? 1 : 0;
    source = src(env, nullptr, jf_chaine(nom));
    ponctuel(env, nullptr, jf_chaine(nom), 1, 0, 2, 0.8, 4000);
  }
  hs_ecouteur(0, 0, 0, 0, 0, -1);
  hs_acoustique(2.0, 0.4);
  for (int t = 0; t < ms; t += 25) {
    if (source >= 0) hs_regler(source, 3, 0, 1, 0.7, 1.2, 1500);
    attendre(25);
  }
  if (source >= 0) hs_arreter(source, 0.05);
  attendre(60);
  std::printf("%s, source %d, %llu trames\n", garde ? "garde" : "refuse", source, decoderTout(octets));
  hs_fermer();
}

void eprouverNonFinis(const std::vector<unsigned char> &octets) {
  const char *nom = "pack/son.wav";
  if (!hs_ouvrir()) std::exit(2);
  hs_donnees(nom, octets.data(), int(octets.size()));
  int s = hs_source(nom);
  hs_ecouteur(NAN, INFINITY, -INFINITY, NAN, INFINITY, 0);
  hs_acoustique(NAN, NAN);
  hs_acoustique(INFINITY, -INFINITY);
  if (s >= 0) hs_regler(s, NAN, INFINITY, -INFINITY, NAN, NAN, NAN);
  hs_ponctuel(nom, NAN, 0, INFINITY, NAN, NAN);
  attendre(40);
  if (s >= 0) hs_arreter(s, NAN);
  attendre(40);
  hs_fermer();
}

}  // namespace

int main(int argc, char **argv) {
  if (argc < 3) {
    std::fprintf(stderr, "usage : banc-son fichier|jni|lot …\n");
    return 2;
  }
  if (JNI_OnLoad(jf_vm(), nullptr) != JNI_VERSION_1_6) return 2;
  std::string mode = argv[1];
  if (mode == "fichier" || mode == "jni") jouer(lire(argv[2]), mode == "jni", argc > 3 ? std::atoi(argv[3]) : 150);
  else if (mode == "nan") eprouverNonFinis(lire(argv[2]));
  else if (mode == "jni-invalide") {
    JNIEnv *env = jf_env();
    auto ouvrir = reinterpret_cast<jboolean (*)(JNIEnv *, jclass)>(jf_methode("ouvrir"));
    auto fermer = reinterpret_cast<void (*)(JNIEnv *, jclass)>(jf_methode("fermer"));
    auto connu = reinterpret_cast<jboolean (*)(JNIEnv *, jclass, jstring)>(jf_methode("connu"));
    auto donnees = reinterpret_cast<jboolean (*)(JNIEnv *, jclass, jstring, jbyteArray)>(jf_methode("donnees"));
    auto src = reinterpret_cast<jint (*)(JNIEnv *, jclass, jstring)>(jf_methode("source"));
    auto ponctuel = reinterpret_cast<void (*)(JNIEnv *, jclass, jstring, jdouble, jdouble, jdouble, jdouble, jdouble)>(jf_methode("ponctuel"));
    ouvrir(env, nullptr);
    std::string cas = argv[2];
    unsigned char b[4] = {1, 2, 3, 4};
    if (cas == "connu-nul") (void)connu(env, nullptr, nullptr);
    else if (cas == "donnees-nom-nul") (void)donnees(env, nullptr, nullptr, jf_tableau_octets(b, 4));
    else if (cas == "donnees-octets-nuls") (void)donnees(env, nullptr, jf_chaine("a.wav"), nullptr);
    else if (cas == "source-nul") (void)src(env, nullptr, nullptr);
    else if (cas == "ponctuel-nul") ponctuel(env, nullptr, nullptr, 0, 0, 0, 1, 1000);
    else if (cas == "valide") {
      (void)connu(env, nullptr, jf_chaine("a.wav"));
      (void)jf_exception();
      (void)donnees(env, nullptr, jf_chaine("a.wav"), jf_tableau_octets(b, 4));
      (void)jf_exception();
      (void)src(env, nullptr, jf_chaine("a.wav"));
      (void)jf_exception();
      ponctuel(env, nullptr, jf_chaine("a.wav"), 0, 0, 0, 1, 1000);
    } else return 2;
    (void)jf_exception();
    fermer(env, nullptr);
  } else if (mode == "lot" && argc >= 4) {
    std::ifstream liste(argv[2]);
    std::string chemin;
    bool jni = std::string(argv[3]) == "jni";
    int ms = argc > 4 ? std::atoi(argv[4]) : 30;
    while (std::getline(liste, chemin)) {
      if (chemin.empty()) continue;
      std::printf("essai %s : ", chemin.c_str());
      std::fflush(stdout);
      jouer(lire(chemin.c_str()), jni, ms);
      std::fflush(stdout);
    }
  } else return 2;
  std::printf("banc son : terminé\n");
  return 0;
}
