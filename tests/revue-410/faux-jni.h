/*
 * Revue 4.1.0 : un faux JNIEnv minimal, pour appeler un pont JNI produit hors d'Android sous AddressSanitizer.
 * - Les tableaux Java sont bornés comme dans ART : une région hors du tableau lève ArrayIndexOutOfBoundsException (une
 *   exception « en attente »).
 * - Tout appel JNI fait alors qu'une exception est en attente est une faute (ART l'arrête sous CheckJNI) : il est
 *   compté dans faux_jni_appels_fautifs.
 * - Les chaînes Java sont en UTF-16, comme dans ART. NewStringUTF vérifie le « Modified UTF-8 » comme CheckJNI
 *   (check_jni.cc, CheckUtfBytes) : un octet de tête ou de suite illégal est une faute. GetStringUTFChars rend du
 *   Modified UTF-8 : U+0000 en C0 80, un caractère hors du plan de base en deux surrogates de trois octets.
 * - Un rappel Kotlin (CallVoidMethod) est simulé : il garde les chaînes reçues et peut lever une exception au morceau
 *   numéro faux_jni_lever_au_rappel.
 */
#pragma once
#include <jni.h>
#include <cstdarg>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

struct FauxTableau {
  int genre; /* 0 int, 1 double, 2 float, 3 objets */
  std::vector<jint> i;
  std::vector<jdouble> d;
  std::vector<jfloat> f;
  std::vector<jobject> o;
  jsize n() const { return genre == 0 ? (jsize)i.size() : genre == 1 ? (jsize)d.size() : genre == 2 ? (jsize)f.size() : (jsize)o.size(); }
};

struct FausseChaine { std::u16string u; };

static bool faux_jni_exception = false;
static int faux_jni_appels_fautifs = 0;
static int faux_jni_rappels = 0;
static int faux_jni_lever_au_rappel = -1;
static std::vector<std::u16string> faux_jni_morceaux;

static void faux_jni_verifier(const char *nom) {
  if (faux_jni_exception) {
    faux_jni_appels_fautifs++;
    std::fprintf(stderr, "FAUTE JNI : %s appelé avec une exception en attente\n", nom);
  }
}

/* UTF-16 vers UTF-8 standard (pour afficher) ; un surrogate isolé devient U+FFFD. */
static std::string faux_jni_utf8(const std::u16string &u) {
  std::string s;
  for (size_t k = 0; k < u.size(); k++) {
    unsigned c = u[k];
    if (c >= 0xD800 && c <= 0xDBFF && k + 1 < u.size() && u[k + 1] >= 0xDC00 && u[k + 1] <= 0xDFFF) {
      c = 0x10000 + ((c - 0xD800) << 10) + (u[k + 1] - 0xDC00);
      k++;
    } else if (c >= 0xD800 && c <= 0xDFFF) {
      c = 0xFFFD;
    }
    if (c < 0x80) s += (char)c;
    else if (c < 0x800) { s += (char)(0xC0 | (c >> 6)); s += (char)(0x80 | (c & 0x3F)); }
    else if (c < 0x10000) { s += (char)(0xE0 | (c >> 12)); s += (char)(0x80 | ((c >> 6) & 0x3F)); s += (char)(0x80 | (c & 0x3F)); }
    else { s += (char)(0xF0 | (c >> 18)); s += (char)(0x80 | ((c >> 12) & 0x3F)); s += (char)(0x80 | ((c >> 6) & 0x3F)); s += (char)(0x80 | (c & 0x3F)); }
  }
  return s;
}

/* Le texte d'une chaîne Java du faux JNIEnv, en UTF-8 standard. */
static std::string faux_jni_texte(jstring s) { return s ? faux_jni_utf8(reinterpret_cast<FausseChaine *>(s)->u) : std::string("(nul)"); }

/* Une chaîne Java faite depuis un texte UTF-8 standard (par le banc, pas par le pont). */
static jstring faux_jni_chaine(const std::string &s) {
  auto *c = new FausseChaine;
  for (size_t k = 0; k < s.size();) {
    unsigned char b = (unsigned char)s[k];
    unsigned cp; size_t n;
    if (b < 0x80) { cp = b; n = 1; } else if ((b & 0xE0) == 0xC0) { cp = b & 0x1F; n = 2; } else if ((b & 0xF0) == 0xE0) { cp = b & 0x0F; n = 3; } else { cp = b & 0x07; n = 4; }
    for (size_t j = 1; j < n && k + j < s.size(); j++) cp = (cp << 6) | ((unsigned char)s[k + j] & 0x3F);
    k += n;
    if (cp >= 0x10000) { cp -= 0x10000; c->u += (char16_t)(0xD800 + (cp >> 10)); c->u += (char16_t)(0xDC00 + (cp & 0x3FF)); }
    else c->u += (char16_t)cp;
  }
  return reinterpret_cast<jstring>(c);
}

/* Le contrôle de CheckJNI sur NewStringUTF (ART, check_jni.cc, CheckUtfBytes) : 0 si accepté, sinon l'octet fautif. */
static unsigned faux_jni_octet_illegal(const char *bytes) {
  while (*bytes != '\0') {
    const unsigned char *utf8 = reinterpret_cast<const unsigned char *>(bytes++);
    switch (*utf8 >> 4) {
      case 0x00: case 0x01: case 0x02: case 0x03: case 0x04: case 0x05: case 0x06: case 0x07: break;
      case 0x08: case 0x09: case 0x0a: case 0x0b: return *utf8;
      case 0x0f:
        if ((*utf8 & 0x08) == 0) {
          utf8 = reinterpret_cast<const unsigned char *>(bytes++);
          if ((*utf8 & 0xc0) != 0x80) return *utf8 ? *utf8 : 0x100;
        } else {
          return *utf8;
        }
        [[fallthrough]];
      case 0x0e:
        utf8 = reinterpret_cast<const unsigned char *>(bytes++);
        if ((*utf8 & 0xc0) != 0x80) return *utf8 ? *utf8 : 0x100;
        [[fallthrough]];
      case 0x0c: case 0x0d:
        utf8 = reinterpret_cast<const unsigned char *>(bytes++);
        if ((*utf8 & 0xc0) != 0x80) return *utf8 ? *utf8 : 0x100;
        break;
    }
  }
  return 0;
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
static void JNICALL f_GetFloatArrayRegion(JNIEnv *, jfloatArray a, jsize debut, jsize n, jfloat *buf) {
  faux_jni_verifier("GetFloatArrayRegion");
  auto *t = reinterpret_cast<FauxTableau *>(a);
  if (debut < 0 || n < 0 || (long)debut + n > t->n()) { faux_jni_exception = true; return; }
  if (n) std::memcpy(buf, t->f.data() + debut, (size_t)n * sizeof(jfloat));
}
static jobject JNICALL f_GetObjectArrayElement(JNIEnv *, jobjectArray a, jsize i) {
  faux_jni_verifier("GetObjectArrayElement");
  auto *t = reinterpret_cast<FauxTableau *>(a);
  if (i < 0 || i >= t->n()) { faux_jni_exception = true; return nullptr; }
  return t->o[(size_t)i];
}
static jstring JNICALL f_NewStringUTF(JNIEnv *, const char *s) {
  faux_jni_verifier("NewStringUTF");
  if (!s) return nullptr;
  if (unsigned b = faux_jni_octet_illegal(s)) {
    faux_jni_appels_fautifs++;
    if (b == 0x100) std::fprintf(stderr, "FAUTE JNI : NewStringUTF : le texte n'est pas du Modified UTF-8 (caractère coupé par la fin du texte) ; CheckJNI arrête le processus\n");
    else std::fprintf(stderr, "FAUTE JNI : NewStringUTF : le texte n'est pas du Modified UTF-8 (octet illégal 0x%x) ; CheckJNI arrête le processus\n", b);
  }
  return faux_jni_chaine(s);
}
static jstring JNICALL f_NewString(JNIEnv *, const jchar *u, jsize n) {
  faux_jni_verifier("NewString");
  if (n < 0 || (n > 0 && !u)) { faux_jni_appels_fautifs++; return nullptr; }
  auto *c = new FausseChaine;
  c->u.assign(reinterpret_cast<const char16_t *>(u), (size_t)n);
  return reinterpret_cast<jstring>(c);
}
static jsize JNICALL f_GetStringLength(JNIEnv *, jstring s) {
  faux_jni_verifier("GetStringLength");
  return (jsize)reinterpret_cast<FausseChaine *>(s)->u.size();
}
static void JNICALL f_GetStringRegion(JNIEnv *, jstring s, jsize debut, jsize n, jchar *buf) {
  faux_jni_verifier("GetStringRegion");
  auto &u = reinterpret_cast<FausseChaine *>(s)->u;
  if (debut < 0 || n < 0 || (size_t)debut + (size_t)n > u.size()) { faux_jni_exception = true; return; }
  if (n) std::memcpy(buf, u.data() + debut, (size_t)n * sizeof(jchar));
}
static const jchar *JNICALL f_GetStringChars(JNIEnv *, jstring s, jboolean *copie) {
  faux_jni_verifier("GetStringChars");
  auto &u = reinterpret_cast<FausseChaine *>(s)->u;
  auto *c = static_cast<jchar *>(std::malloc((u.size() + 1) * sizeof(jchar)));
  if (!u.empty()) std::memcpy(c, u.data(), u.size() * sizeof(jchar));
  c[u.size()] = 0;
  if (copie) *copie = JNI_TRUE;
  return c;
}
static void JNICALL f_ReleaseStringChars(JNIEnv *, jstring, const jchar *c) { std::free(const_cast<jchar *>(c)); }
/* Modified UTF-8, comme ART : U+0000 en C0 80, chaque surrogate en trois octets. */
static const char *JNICALL f_GetStringUTFChars(JNIEnv *, jstring s, jboolean *copie) {
  faux_jni_verifier("GetStringUTFChars");
  std::string m;
  for (char16_t c16 : reinterpret_cast<FausseChaine *>(s)->u) {
    unsigned c = c16;
    if (c != 0 && c < 0x80) m += (char)c;
    else if (c < 0x800) { m += (char)(0xC0 | (c >> 6)); m += (char)(0x80 | (c & 0x3F)); }
    else { m += (char)(0xE0 | (c >> 12)); m += (char)(0x80 | ((c >> 6) & 0x3F)); m += (char)(0x80 | (c & 0x3F)); }
  }
  if (copie) *copie = JNI_TRUE;
  return strdup(m.c_str());
}
static void JNICALL f_ReleaseStringUTFChars(JNIEnv *, jstring, const char *c) { std::free(const_cast<char *>(c)); }
static jclass JNICALL f_GetObjectClass(JNIEnv *, jobject o) {
  faux_jni_verifier("GetObjectClass");
  return reinterpret_cast<jclass>(o);
}
static jmethodID JNICALL f_GetMethodID(JNIEnv *, jclass, const char *nom, const char *) {
  faux_jni_verifier("GetMethodID");
  return std::strcmp(nom, "surMorceau") == 0 ? reinterpret_cast<jmethodID>(0x5) : nullptr;
}
static void JNICALL f_CallVoidMethodV(JNIEnv *, jobject, jmethodID, va_list args) {
  faux_jni_verifier("CallVoidMethod");
  jstring s = va_arg(args, jstring);
  faux_jni_morceaux.push_back(s ? reinterpret_cast<FausseChaine *>(s)->u : std::u16string());
  if (faux_jni_rappels++ == faux_jni_lever_au_rappel) faux_jni_exception = true; /* le rappel Kotlin lève */
}
static void JNICALL f_DeleteLocalRef(JNIEnv *, jobject) {}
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
  table.GetFloatArrayRegion = f_GetFloatArrayRegion;
  table.GetObjectArrayElement = f_GetObjectArrayElement;
  table.NewStringUTF = f_NewStringUTF;
  table.NewString = f_NewString;
  table.GetStringLength = f_GetStringLength;
  table.GetStringRegion = f_GetStringRegion;
  table.GetStringChars = f_GetStringChars;
  table.ReleaseStringChars = f_ReleaseStringChars;
  table.GetStringUTFChars = f_GetStringUTFChars;
  table.ReleaseStringUTFChars = f_ReleaseStringUTFChars;
  table.GetObjectClass = f_GetObjectClass;
  table.GetMethodID = f_GetMethodID;
  table.CallVoidMethodV = f_CallVoidMethodV;
  table.DeleteLocalRef = f_DeleteLocalRef;
  table.ExceptionCheck = f_ExceptionCheck;
  table.ExceptionOccurred = f_ExceptionOccurred;
  table.ExceptionClear = f_ExceptionClear;
  env.functions = &table;
  return &env;
}
