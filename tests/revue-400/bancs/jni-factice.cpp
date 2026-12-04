// La machine Java factice des bancs (voir jni-factice.h).
#include "jni-factice.h"

#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <map>
#include <memory>
#include <string>
#include <vector>

namespace {

enum class Genre { Chaine, Tableau, Classe };

struct Objet {
  Genre genre;
  size_t tailleElement = 1;
  size_t nombre = 0;
  std::vector<unsigned char> octets;
  std::string texte;
};

std::vector<std::unique_ptr<Objet>> &objets() {
  static std::vector<std::unique_ptr<Objet>> o;
  return o;
}
std::map<std::string, void *> &methodes() {
  static std::map<std::string, void *> m;
  return m;
}
/** Les copies rendues par Get<Type>ArrayElements, avec leur tableau. */
std::map<void *, Objet *> &copies() {
  static std::map<void *, Objet *> c;
  return c;
}
bool exceptionEnAttente = false;

[[noreturn]] void faute(const char *fonction, const char *raison) {
  std::fprintf(stderr, "JNI factice : %s : %s (ART s'arrête : « JNI DETECTED ERROR IN APPLICATION »)\n", fonction, raison);
  std::fflush(stderr);
  std::abort();
}

Objet *objet(jobject o, const char *fonction) {
  if (!o) faute(fonction, "objet nul");
  return reinterpret_cast<Objet *>(o);
}

void sansException(const char *fonction) {
  if (exceptionEnAttente) faute(fonction, "appelée avec une exception en attente");
}

jobject nouveau(Genre g, size_t tailleElement, size_t nombre, const void *donnees) {
  auto o = std::make_unique<Objet>();
  o->genre = g;
  o->tailleElement = tailleElement;
  o->nombre = nombre;
  o->octets.resize(tailleElement * nombre);
  if (donnees && !o->octets.empty()) std::memcpy(o->octets.data(), donnees, o->octets.size());
  objets().push_back(std::move(o));
  return reinterpret_cast<jobject>(objets().back().get());
}

/** Toute fonction JNI que les liens n'emploient pas : l'appeler arrête le banc. */
void nonPrevue() { faute("(fonction JNI non prévue par le banc)", "appel inattendu"); }

jclass FindClass(JNIEnv *, const char *nom) {
  sansException("FindClass");
  Objet *c = reinterpret_cast<Objet *>(nouveau(Genre::Classe, 1, 0, nullptr));
  c->texte = nom ? nom : "";
  return reinterpret_cast<jclass>(c);
}
jint RegisterNatives(JNIEnv *, jclass, const JNINativeMethod *liste, jint nombre) {
  sansException("RegisterNatives");
  for (jint i = 0; i < nombre; i++) methodes()[liste[i].name] = liste[i].fnPtr;
  return JNI_OK;
}
jsize GetArrayLength(JNIEnv *, jarray t) {
  sansException("GetArrayLength");
  return jsize(objet(t, "GetArrayLength")->nombre);
}

/** Get<Type>ArrayElements : une copie de la taille exacte du tableau (ou nul si JF_OOM_ARRAY est défini). */
void *elements(jarray t, const char *fonction, jboolean *copie) {
  sansException(fonction);
  Objet *o = objet(t, fonction);
  if (std::getenv("JF_OOM_ARRAY")) {
    exceptionEnAttente = true;  // OutOfMemoryError
    return nullptr;
  }
  void *p = std::malloc(o->octets.size() ? o->octets.size() : 1);
  if (!p) return nullptr;
  if (!o->octets.empty()) std::memcpy(p, o->octets.data(), o->octets.size());
  copies()[p] = o;
  if (copie) *copie = JNI_TRUE;
  return p;
}
void rendre(jarray t, void *p, jint mode, const char *fonction) {
  Objet *o = objet(t, fonction);
  auto i = copies().find(p);
  if (i == copies().end() || i->second != o) faute(fonction, "pointeur qui ne vient pas de ce tableau");
  if (mode == 0 || mode == JNI_COMMIT) std::memcpy(o->octets.data(), p, o->octets.size());
  if (mode != JNI_COMMIT) {
    copies().erase(i);
    std::free(p);
  }
}

/** Get/Set<Type>ArrayRegion : hors du tableau, rien n'est copié et une exception reste en attente. */
bool region(jarray t, jsize debut, jsize longueur, const char *fonction, Objet **sortie) {
  sansException(fonction);
  Objet *o = objet(t, fonction);
  if (debut < 0 || longueur < 0 || size_t(debut) + size_t(longueur) > o->nombre) {
    exceptionEnAttente = true;  // ArrayIndexOutOfBoundsException
    return false;
  }
  *sortie = o;
  return true;
}

jfloat *GetFloatArrayElements(JNIEnv *, jfloatArray t, jboolean *c) { return static_cast<jfloat *>(elements(t, "GetFloatArrayElements", c)); }
void ReleaseFloatArrayElements(JNIEnv *, jfloatArray t, jfloat *p, jint m) { rendre(t, p, m, "ReleaseFloatArrayElements"); }
jint *GetIntArrayElements(JNIEnv *, jintArray t, jboolean *c) { return static_cast<jint *>(elements(t, "GetIntArrayElements", c)); }
void ReleaseIntArrayElements(JNIEnv *, jintArray t, jint *p, jint m) { rendre(t, p, m, "ReleaseIntArrayElements"); }
jbyte *GetByteArrayElements(JNIEnv *, jbyteArray t, jboolean *c) { return static_cast<jbyte *>(elements(t, "GetByteArrayElements", c)); }
void ReleaseByteArrayElements(JNIEnv *, jbyteArray t, jbyte *p, jint m) { rendre(t, p, m, "ReleaseByteArrayElements"); }
jdouble *GetDoubleArrayElements(JNIEnv *, jdoubleArray t, jboolean *c) { return static_cast<jdouble *>(elements(t, "GetDoubleArrayElements", c)); }
void ReleaseDoubleArrayElements(JNIEnv *, jdoubleArray t, jdouble *p, jint m) { rendre(t, p, m, "ReleaseDoubleArrayElements"); }

void GetDoubleArrayRegion(JNIEnv *, jdoubleArray t, jsize d, jsize n, jdouble *b) {
  Objet *o;
  if (region(t, d, n, "GetDoubleArrayRegion", &o) && n > 0) std::memcpy(b, o->octets.data() + size_t(d) * 8, size_t(n) * 8);
}
void SetDoubleArrayRegion(JNIEnv *, jdoubleArray t, jsize d, jsize n, const jdouble *b) {
  Objet *o;
  if (region(t, d, n, "SetDoubleArrayRegion", &o) && n > 0) std::memcpy(o->octets.data() + size_t(d) * 8, b, size_t(n) * 8);
}
void SetIntArrayRegion(JNIEnv *, jintArray t, jsize d, jsize n, const jint *b) {
  Objet *o;
  if (region(t, d, n, "SetIntArrayRegion", &o) && n > 0) std::memcpy(o->octets.data() + size_t(d) * 4, b, size_t(n) * 4);
}
void SetByteArrayRegion(JNIEnv *, jbyteArray t, jsize d, jsize n, const jbyte *b) {
  Objet *o;
  if (region(t, d, n, "SetByteArrayRegion", &o) && n > 0) std::memcpy(o->octets.data() + size_t(d), b, size_t(n));
}
/** NewByteArray : une taille négative, ou plus grande que le tas Java (JF_TAS_MAX octets), rend nul avec une exception. */
jbyteArray NewByteArray(JNIEnv *, jsize n) {
  sansException("NewByteArray");
  const char *tas = std::getenv("JF_TAS_MAX");
  if (n < 0 || (tas && double(n) > std::atof(tas))) {
    exceptionEnAttente = true;  // NegativeArraySizeException ou OutOfMemoryError
    return nullptr;
  }
  return reinterpret_cast<jbyteArray>(nouveau(Genre::Tableau, 1, size_t(n), nullptr));
}
const char *GetStringUTFChars(JNIEnv *, jstring s, jboolean *copie) {
  sansException("GetStringUTFChars");
  Objet *o = objet(s, "GetStringUTFChars");
  if (std::getenv("JF_OOM_STRING")) {
    exceptionEnAttente = true;  // OutOfMemoryError
    return nullptr;
  }
  char *p = static_cast<char *>(std::malloc(o->texte.size() + 1));
  std::memcpy(p, o->texte.c_str(), o->texte.size() + 1);
  if (copie) *copie = JNI_TRUE;
  return p;
}
void ReleaseStringUTFChars(JNIEnv *, jstring s, const char *p) {
  objet(s, "ReleaseStringUTFChars");
  if (!p) faute("ReleaseStringUTFChars", "pointeur nul");
  std::free(const_cast<char *>(p));
}
jboolean ExceptionCheck(JNIEnv *) { return exceptionEnAttente ? JNI_TRUE : JNI_FALSE; }

JNINativeInterface fonctions() {
  JNINativeInterface f;
  void **cases = reinterpret_cast<void **>(&f);
  for (size_t i = 0; i < sizeof(f) / sizeof(void *); i++) cases[i] = reinterpret_cast<void *>(&nonPrevue);
  f.FindClass = FindClass;
  f.RegisterNatives = RegisterNatives;
  f.GetArrayLength = GetArrayLength;
  f.GetFloatArrayElements = GetFloatArrayElements;
  f.ReleaseFloatArrayElements = ReleaseFloatArrayElements;
  f.GetIntArrayElements = GetIntArrayElements;
  f.ReleaseIntArrayElements = ReleaseIntArrayElements;
  f.GetByteArrayElements = GetByteArrayElements;
  f.ReleaseByteArrayElements = ReleaseByteArrayElements;
  f.GetDoubleArrayElements = GetDoubleArrayElements;
  f.ReleaseDoubleArrayElements = ReleaseDoubleArrayElements;
  f.GetDoubleArrayRegion = GetDoubleArrayRegion;
  f.SetDoubleArrayRegion = SetDoubleArrayRegion;
  f.SetIntArrayRegion = SetIntArrayRegion;
  f.SetByteArrayRegion = SetByteArrayRegion;
  f.NewByteArray = NewByteArray;
  f.GetStringUTFChars = GetStringUTFChars;
  f.ReleaseStringUTFChars = ReleaseStringUTFChars;
  f.ExceptionCheck = ExceptionCheck;
  return f;
}

JNINativeInterface tableEnv = fonctions();
JNIEnv env{&tableEnv};

jint GetEnv(JavaVM *, void **sortie, jint) {
  *sortie = &env;
  return JNI_OK;
}
JNIInvokeInterface tableVm = [] {
  JNIInvokeInterface f;
  void **cases = reinterpret_cast<void **>(&f);
  for (size_t i = 0; i < sizeof(f) / sizeof(void *); i++) cases[i] = reinterpret_cast<void *>(&nonPrevue);
  f.GetEnv = GetEnv;
  return f;
}();
JavaVM vm{&tableVm};

}  // namespace

extern "C" {
JavaVM *jf_vm(void) { return &vm; }
JNIEnv *jf_env(void) { return &env; }
jstring jf_chaine(const char *texte) {
  Objet *o = reinterpret_cast<Objet *>(nouveau(Genre::Chaine, 1, 0, nullptr));
  o->texte = texte;
  return reinterpret_cast<jstring>(o);
}
jfloatArray jf_tableau_float(const float *v, size_t n) { return reinterpret_cast<jfloatArray>(nouveau(Genre::Tableau, 4, n, v)); }
jintArray jf_tableau_int(const int *v, size_t n) { return reinterpret_cast<jintArray>(nouveau(Genre::Tableau, 4, n, v)); }
jbyteArray jf_tableau_octets(const void *v, size_t n) { return reinterpret_cast<jbyteArray>(nouveau(Genre::Tableau, 1, n, v)); }
jdoubleArray jf_tableau_double(const double *v, size_t n) { return reinterpret_cast<jdoubleArray>(nouveau(Genre::Tableau, 8, n, v)); }
size_t jf_longueur(jarray t) { return t ? reinterpret_cast<Objet *>(t)->nombre : 0; }
const void *jf_elements(jarray t) { return t ? reinterpret_cast<Objet *>(t)->octets.data() : nullptr; }
int jf_exception(void) {
  int e = exceptionEnAttente ? 1 : 0;
  exceptionEnAttente = false;
  return e;
}
void *jf_methode(const char *nom) {
  auto i = methodes().find(nom);
  return i == methodes().end() ? nullptr : i->second;
}
}
