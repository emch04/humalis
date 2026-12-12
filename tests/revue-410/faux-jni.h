/*
 * Revue 4.1.0 : un faux JNIEnv minimal, pour appeler un pont JNI produit hors d'Android sous AddressSanitizer. Les
 * tableaux Java sont bornés comme dans ART : une région hors du tableau lève ArrayIndexOutOfBoundsException (une
 * exception « en attente »). Tout appel JNI fait ensuite, alors qu'une exception est en attente, est une faute
 * (ART l'arrête sous CheckJNI) : il est compté dans faux_jni_appels_fautifs.
 */
#pragma once
#include <jni.h>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

struct FauxTableau {
  int genre; /* 0 int, 1 double */
  std::vector<jint> i;
  std::vector<jdouble> d;
  jsize n() const { return genre == 0 ? (jsize)i.size() : (jsize)d.size(); }
};

static bool faux_jni_exception = false;
static int faux_jni_appels_fautifs = 0;
static std::string faux_jni_derniere_chaine;

static void faux_jni_verifier(const char *nom) {
  if (faux_jni_exception) {
    faux_jni_appels_fautifs++;
    std::fprintf(stderr, "FAUTE JNI : %s appelé avec une exception en attente\n", nom);
  }
}

static jsize JNICALL f_GetArrayLength(JNIEnv *, jarray a) {
  faux_jni_verifier("GetArrayLength");
  return reinterpret_cast<FauxTableau *>(a)->n();
}
static void JNICALL f_GetDoubleArrayRegion(JNIEnv *, jdoubleArray a, jsize debut, jsize n, jdouble *buf) {
  faux_jni_verifier("GetDoubleArrayRegion");
  auto *t = reinterpret_cast<FauxTableau *>(a);
  if (debut < 0 || n < 0 || (long)debut + n > t->n()) { faux_jni_exception = true; return; }
  if (n) std::memcpy(buf, t->d.data() + debut, (size_t)n * sizeof(jdouble));
}
static void JNICALL f_GetIntArrayRegion(JNIEnv *, jintArray a, jsize debut, jsize n, jint *buf) {
  faux_jni_verifier("GetIntArrayRegion");
  auto *t = reinterpret_cast<FauxTableau *>(a);
  if (debut < 0 || n < 0 || (long)debut + n > t->n()) { faux_jni_exception = true; return; }
  if (n) std::memcpy(buf, t->i.data() + debut, (size_t)n * sizeof(jint));
}
static jstring JNICALL f_NewStringUTF(JNIEnv *, const char *s) {
  faux_jni_verifier("NewStringUTF");
  faux_jni_derniere_chaine = s ? s : "";
  return reinterpret_cast<jstring>(&faux_jni_derniere_chaine);
}
static const char *JNICALL f_GetStringUTFChars(JNIEnv *, jstring s, jboolean *) {
  faux_jni_verifier("GetStringUTFChars");
  return strdup(reinterpret_cast<std::string *>(s)->c_str());
}
static void JNICALL f_ReleaseStringUTFChars(JNIEnv *, jstring, const char *c) { std::free(const_cast<char *>(c)); }
static jboolean JNICALL f_ExceptionCheck(JNIEnv *) { return faux_jni_exception ? JNI_TRUE : JNI_FALSE; }
static jthrowable JNICALL f_ExceptionOccurred(JNIEnv *) { return faux_jni_exception ? reinterpret_cast<jthrowable>(1) : nullptr; }
static void JNICALL f_ExceptionClear(JNIEnv *) { faux_jni_exception = false; }

static JNIEnv *faux_jni_env() {
  static JNINativeInterface_ table;
  static JNIEnv env;
  std::memset(&table, 0, sizeof table);
  table.GetArrayLength = f_GetArrayLength;
  table.GetDoubleArrayRegion = f_GetDoubleArrayRegion;
  table.GetIntArrayRegion = f_GetIntArrayRegion;
  table.NewStringUTF = f_NewStringUTF;
  table.GetStringUTFChars = f_GetStringUTFChars;
  table.ReleaseStringUTFChars = f_ReleaseStringUTFChars;
  table.ExceptionCheck = f_ExceptionCheck;
  table.ExceptionOccurred = f_ExceptionOccurred;
  table.ExceptionClear = f_ExceptionClear;
  env.functions = &table;
  return &env;
}
