// Banc de la physique native (physique_humalis.cpp sur Jolt) : appelle la couche C comme Swift, et son lien JNI
// comme Kotlin, avec des données lues dans un scénario. Compilé avec AddressSanitizer et UndefinedBehaviorSanitizer.
//
// Le scénario est un texte de mots séparés par des blancs :
//   modele <cle> <nombrePoints> <x y z …> <nombreIndices> <i …>      la couche C, comme Physique.swift
//   modele-invalide <nul|negatif-points|negatif-indices|points-nuls|indices-nuls>  appels C invalides
//   jni-invalide <cas>                                              appels JNI nuls, trop courts ou OOM
//   modele-jni <cle> <nombreFlottants> <f …> <nombreEntiers> <i …>  le lien JNI, comme Physique.kt
//   terrain <cle> <colonnes> <lignes> <n> <h …>                     la couche C (n hauteurs réellement données)
//   terrain-jni <cle> <colonnes> <lignes> <n> <h …>                 le lien JNI (un FloatArray de n hauteurs)
//   terrain-jni-uniforme <cle> <colonnes> <lignes> <n> <h>          idem, n fois la même hauteur
//   debut | forme <genre> <role> <cle|-> <x> <y> <z> <l> <h> <p> | fin   une lecture de la scène
//   avancer <n> | rayon <x> <y> <z> <dx> <dy> <dz> <longueur> | fermer
// Les tableaux sont alloués à leur taille exacte : AddressSanitizer voit toute lecture qui en sort.
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <string>
#include <vector>

#include "jni-factice.h"
#include "physique_humalis.h"

extern "C" JNIEXPORT jint JNI_OnLoad(JavaVM *vm, void *);

namespace {

std::ifstream entree;

std::string mot() {
  std::string m;
  if (!(entree >> m)) {
    std::fprintf(stderr, "banc physique : scénario incomplet\n");
    std::exit(2);
  }
  return m;
}
long entier() { return std::strtol(mot().c_str(), nullptr, 10); }
double nombre() { return std::strtod(mot().c_str(), nullptr); }
unsigned long nonSigne() { return std::strtoul(mot().c_str(), nullptr, 10); }

/** Un tableau à la taille exacte (malloc, pour qu'AddressSanitizer en garde les bornes). */
template <typename T>
T *tableau(size_t n) {
  return static_cast<T *>(std::malloc(n ? n * sizeof(T) : 1));
}

template <typename F>
F methode(const char *nom) {
  void *p = jf_methode(nom);
  if (!p) {
    std::fprintf(stderr, "banc physique : méthode JNI « %s » absente\n", nom);
    std::exit(2);
  }
  return reinterpret_cast<F>(p);
}

}  // namespace

int main(int argc, char **argv) {
  if (argc < 2) {
    std::fprintf(stderr, "usage : banc-physique <scénario>\n");
    return 2;
  }
  entree.open(argv[1]);
  if (!entree) return 2;
  if (JNI_OnLoad(jf_vm(), nullptr) != JNI_VERSION_1_6) {
    std::fprintf(stderr, "banc physique : JNI_OnLoad a échoué\n");
    return 2;
  }
  JNIEnv *env = jf_env();
  HPMonde *monde = hp_monde_creer();
  std::string commande;
  while (entree >> commande) {
    if (commande == "modele") {
      std::string cle = mot();
      long np = entier();
      float *p = tableau<float>(size_t(np) * 3);
      for (long i = 0; i < np * 3; i++) p[i] = float(nombre());
      long ni = entier();
      unsigned int *idx = tableau<unsigned int>(size_t(ni));
      for (long i = 0; i < ni; i++) idx[i] = static_cast<unsigned int>(nonSigne());
      hp_modele(cle.c_str(), p, int(np), idx, int(ni));
      std::free(p);
      std::free(idx);
    } else if (commande == "modele-invalide") {
      std::string cas = mot();
      float p[9] = {0, 0, 0, 1, 0, 0, 0, 1, 0};
      unsigned int idx[3] = {0, 1, 2};
      if (cas == "nul") hp_modele(nullptr, p, 3, idx, 3);
      else if (cas == "negatif-points") hp_modele("m", p, -1, idx, 3);
      else if (cas == "negatif-indices") hp_modele("m", p, 3, idx, -1);
      else if (cas == "points-nuls") hp_modele("m", nullptr, 3, idx, 3);
      else if (cas == "indices-nuls") hp_modele("m", p, 3, nullptr, 3);
      else return 2;
    } else if (commande == "jni-invalide") {
      std::string cas = mot();
      auto modele = methode<void (*)(JNIEnv *, jclass, jstring, jfloatArray, jintArray)>("modele");
      auto terrain = methode<void (*)(JNIEnv *, jclass, jstring, jfloatArray, jint, jint)>("terrain");
      auto lectureDebut = methode<void (*)(JNIEnv *, jclass, jlong, jdouble)>("lectureDebut");
      auto lectureForme = methode<jint (*)(JNIEnv *, jclass, jlong, jint, jint, jint, jdoubleArray, jint, jstring)>("lectureForme");
      auto lectureFin = methode<void (*)(JNIEnv *, jclass, jlong)>("lectureFin");
      auto orientation = methode<jboolean (*)(JNIEnv *, jclass, jlong, jint, jdoubleArray)>("orientation");
      auto camera = methode<void (*)(JNIEnv *, jclass, jlong, jdoubleArray, jdoubleArray)>("camera");
      auto corps = methode<jboolean (*)(JNIEnv *, jclass, jdouble, jdouble, jdouble, jdoubleArray)>("corps");
      auto rayon = methode<void (*)(JNIEnv *, jclass, jdouble, jdouble, jdouble, jdouble, jdouble, jdouble, jdouble, jdoubleArray)>("rayon");
      auto zones = methode<void (*)(JNIEnv *, jclass, jlong, jdoubleArray)>("zonesNonChargees");
      auto fermer = methode<void (*)(JNIEnv *, jclass, jlong)>("mondeFermer");
      jlong m = reinterpret_cast<jlong>(monde);
      float p[9] = {0, 0, 0, 1, 0, 0, 0, 1, 0};
      int idx[3] = {0, 1, 2};
      double d15[15] = {0};
      double d2[2] = {0};
      if (cas == "modele-cle-nulle") modele(env, nullptr, nullptr, jf_tableau_float(p, 9), jf_tableau_int(idx, 3));
      else if (cas == "modele-points-nuls") modele(env, nullptr, jf_chaine("m"), nullptr, jf_tableau_int(idx, 3));
      else if (cas == "modele-indices-nuls") modele(env, nullptr, jf_chaine("m"), jf_tableau_float(p, 9), nullptr);
      else if (cas == "modele-valide") modele(env, nullptr, jf_chaine("m"), jf_tableau_float(p, 9), jf_tableau_int(idx, 3));
      else if (cas == "terrain-cle-nulle") terrain(env, nullptr, nullptr, jf_tableau_float(p, 4), 2, 2);
      else if (cas == "terrain-hauteurs-nulles") terrain(env, nullptr, jf_chaine("t"), nullptr, 2, 2);
      else if (cas == "terrain-valide") terrain(env, nullptr, jf_chaine("t"), jf_tableau_float(p, 4), 2, 2);
      else if (cas == "forme-modele-nul") lectureForme(env, nullptr, m, 1, 0, 1, jf_tableau_double(d15, 15), 0, nullptr);
      else if (cas == "forme-nombres-nuls") lectureForme(env, nullptr, m, 1, 0, 1, nullptr, 0, jf_chaine(""));
      else if (cas == "forme-nombres-courts") lectureForme(env, nullptr, m, 1, 0, 1, jf_tableau_double(d2, 2), 0, jf_chaine(""));
      else if (cas == "forme-valide") lectureForme(env, nullptr, m, 1, 0, 1, jf_tableau_double(d15, 15), 0, jf_chaine(""));
      else if (cas == "orientation-nulle") orientation(env, nullptr, m, 0, nullptr);
      else if (cas == "orientation-courte") orientation(env, nullptr, m, 0, jf_tableau_double(d2, 2));
      else if (cas == "camera-nulle") camera(env, nullptr, m, nullptr, nullptr);
      else if (cas == "camera-courte") camera(env, nullptr, m, jf_tableau_double(d2, 2), jf_tableau_double(d2, 2));
      else if (cas == "corps-nul") corps(env, nullptr, 0, 0, 0, nullptr);
      else if (cas == "corps-court") corps(env, nullptr, 0, 0, 0, jf_tableau_double(d2, 2));
      else if (cas == "rayon-nul") rayon(env, nullptr, 0, 0, 0, 0, -1, 0, 10, nullptr);
      else if (cas == "rayon-court") rayon(env, nullptr, 0, 0, 0, 0, -1, 0, 10, jf_tableau_double(d2, 2));
      else if (cas == "monde-nul") {
        lectureDebut(env, nullptr, 0, 9.81);
        lectureForme(env, nullptr, 0, 1, 0, 1, jf_tableau_double(d15, 15), 0, jf_chaine(""));
        lectureFin(env, nullptr, 0);
        orientation(env, nullptr, 0, 0, jf_tableau_double(d15, 4));
        camera(env, nullptr, 0, jf_tableau_double(d15, 6), jf_tableau_double(d15, 3));
        zones(env, nullptr, 0, nullptr);
        fermer(env, nullptr, 0);
      } else if (cas == "zones-valide") {
        zones(env, nullptr, m, jf_tableau_double(d15, 4));
      } else return 2;
      (void)jf_exception();
    } else if (commande == "modele-jni") {
      std::string cle = mot();
      long nf = entier();
      std::vector<float> f(static_cast<size_t>(nf));
      for (auto &v : f) v = float(nombre());
      long ni = entier();
      std::vector<int> idx(static_cast<size_t>(ni));
      for (auto &v : idx) v = int(entier());
      auto modele = methode<void (*)(JNIEnv *, jclass, jstring, jfloatArray, jintArray)>("modele");
      modele(env, nullptr, jf_chaine(cle.c_str()), jf_tableau_float(f.data(), f.size()), jf_tableau_int(idx.data(), idx.size()));
    } else if (commande == "terrain") {
      std::string cle = mot();
      long colonnes = entier(), lignes = entier(), n = entier();
      float *h = tableau<float>(size_t(n));
      for (long i = 0; i < n; i++) h[i] = float(nombre());
#ifdef HP_TERRAIN_AVEC_LONGUEUR
      hp_terrain(cle.c_str(), h, int(n), int(colonnes), int(lignes));
#else
      hp_terrain(cle.c_str(), h, int(colonnes), int(lignes));
#endif
      std::free(h);
    } else if (commande == "terrain-jni" || commande == "terrain-jni-uniforme") {
      std::string cle = mot();
      long colonnes = entier(), lignes = entier(), n = entier();
      std::vector<float> h(static_cast<size_t>(n));
      if (commande == "terrain-jni") {
        for (auto &v : h) v = float(nombre());
      } else {
        float v = float(nombre());
        for (auto &x : h) x = v;
      }
      auto terrain = methode<void (*)(JNIEnv *, jclass, jstring, jfloatArray, jint, jint)>("terrain");
      terrain(env, nullptr, jf_chaine(cle.c_str()), jf_tableau_float(h.data(), h.size()), jint(colonnes), jint(lignes));
    } else if (commande == "debut") {
      hp_lecture_debut(monde, 9.81);
    } else if (commande == "forme") {
      int genre = int(entier()), role = int(entier());
      std::string cle = mot();
      double x = nombre(), y = nombre(), z = nombre(), l = nombre(), h = nombre(), p = nombre();
      hp_lecture_forme(monde, 1, genre, role, x, y, z, 0, 0, 0, l, h, p, 0.5, 1, 1, 0.2, 0.5, 4, 0.4, cle == "-" ? "" : cle.c_str());
    } else if (commande == "fin") {
      hp_lecture_fin(monde);
    } else if (commande == "avancer") {
      long n = entier();
      for (long i = 0; i < n; i++) hp_avancer();
    } else if (commande == "rayon") {
      double v[7];
      for (double &x : v) x = nombre();
      double s[5];
      hp_rayon(v[0], v[1], v[2], v[3], v[4], v[5], v[6], s);
      std::printf("rayon %g %g\n", s[0], s[1]);
    } else if (commande == "fermer") {
      hp_monde_fermer(monde);
      monde = nullptr;
    } else {
      std::fprintf(stderr, "banc physique : commande inconnue « %s »\n", commande.c_str());
      return 2;
    }
  }
  if (monde) hp_monde_fermer(monde);
  std::printf("banc physique : terminé\n");
  return 0;
}
