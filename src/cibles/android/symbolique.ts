/**
 * Calcul symbolique exact (Zone 7, étape Y6) sur Android :
 * - SymEngine 0.15.0 (`boostmp`, zéro LGPL) compilé par le NDK Android dans
 *   `app/src/main/cpp/symbolique/` autour de notre enveloppe C++ MIT (`humalis-symbolique.h` /
 *   `humalis-symbolique.cpp`) et du pont JNI (`pont_jni.cpp` -> `libsymbolique_humalis.so`).
 * - `Symbolique.kt` exécute chaque calcul dans `withContext(Dispatchers.Default)` afin
 *   de ne jamais bloquer le fil principal Jetpack Compose.
 */
import type { NoeudSymboliqueRI, ValeurSymboliqueRI } from '../../ri/symbolique.js';
import type { Valeur } from '../../ri/types.js';
import { EMPREINTE_SYMENGINE, HUMALIS_SYMBOLIQUE_CPP, HUMALIS_SYMBOLIQUE_H, VERSION_BOOST, VERSION_SYMENGINE } from '../commun/symbolique-natif.js';
import { ERREUR_EVALUATION_BRUTE, ERREUR_EVALUATION_REELLE } from '../commun/symbolique-meta.js';
import { chaineKotlin } from './noms.js';

const prefixeJni = (paquet: string): string => paquet.replaceAll('_', '_1').replaceAll('.', '_');

function pontJniSymbolique(paquet: string): string {
  const p = `Java_${prefixeJni(paquet)}_SymboliqueHumalis`;
  return `// Produit par Humalis : pont JNI pour le calcul symbolique exact (SymEngine ${VERSION_SYMENGINE}, boostmp, MIT).
#include "humalis-symbolique.h"
#include <jni.h>
#include <cmath>
#include <cstdio>
#include <sstream>
#include <string>
#include <vector>

static std::string hs_json_str(const char *s) {
  std::string out = "\\"";
  if (s) {
    for (const unsigned char *q = reinterpret_cast<const unsigned char *>(s); *q; ++q) {
      if (*q == '\\\\') out += "\\\\\\\\";
      else if (*q == '"') out += "\\\\\\"";
      else if (*q == '\\n') out += "\\\\n";
      else if (*q == '\\r') out += "\\\\r";
      else if (*q == '\\t') out += "\\\\t";
      else if (*q < 0x20) {
        char buf[8];
        std::snprintf(buf, sizeof(buf), "\\\\u%04x", *q);
        out += buf;
      } else {
        out.push_back(static_cast<char>(*q));
      }
    }
  }
  out += "\\"";
  return out;
}

static jstring hs_ret_erreur(JNIEnv *env, const char *defaut) {
  const char *err = hs_derniere_erreur();
  std::string msg = (err && err[0]) ? err : defaut;
  if (msg == ${JSON.stringify(ERREUR_EVALUATION_BRUTE)}) msg = ${JSON.stringify(ERREUR_EVALUATION_REELLE)};
  std::string j = "{\\"erreur\\":" + hs_json_str(msg.c_str()) + "}";
  return env->NewStringUTF(j.c_str());
}

static jstring hs_ret_formule(JNIEnv *env, HSFormule *f) {
  if (!f) return hs_ret_erreur(env, "erreur de calcul symbolique.");
  char *txt = hs_en_texte(f);
  hs_liberer(f);
  if (!txt) return hs_ret_erreur(env, "impossible de formater la formule.");
  std::string j = "{\\"texte\\":" + hs_json_str(txt) + "}";
  hs_liberer_texte(txt);
  return env->NewStringUTF(j.c_str());
}

static HSFormule *hs_depuis_jstring(JNIEnv *env, jstring s, bool commeSymbole = false) {
  if (!s) return nullptr;
  const char *c = env->GetStringUTFChars(s, nullptr);
  HSFormule *f = commeSymbole ? hs_symbole(c) : hs_lire_formule(c);
  env->ReleaseStringUTFChars(s, c);
  return f;
}

static std::vector<HSFormule *> hs_lire_tableau(JNIEnv *env, jobjectArray arr) {
  std::vector<HSFormule *> out;
  if (!arr) return out;
  jsize n = env->GetArrayLength(arr);
  out.reserve(static_cast<size_t>(n));
  for (jsize i = 0; i < n; ++i) {
    jstring js = static_cast<jstring>(env->GetObjectArrayElement(arr, i));
    HSFormule *f = hs_depuis_jstring(env, js, false);
    if (js) env->DeleteLocalRef(js);
    if (!f) {
      for (auto *x : out) hs_liberer(x);
      out.clear();
      return out;
    }
    out.push_back(f);
  }
  return out;
}

extern "C" {

JNIEXPORT jstring JNICALL ${p}_nativeVersion(JNIEnv *env, jobject) {
  return env->NewStringUTF(hs_version_symengine());
}

JNIEXPORT jstring JNICALL ${p}_nativeSymbole(JNIEnv *env, jobject, jstring nom) {
  hs_fixer_delai_ms(5000);
  return hs_ret_formule(env, hs_depuis_jstring(env, nom, true));
}

JNIEXPORT jstring JNICALL ${p}_nativeConstante(JNIEnv *env, jobject, jint genre) {
  hs_fixer_delai_ms(5000);
  return hs_ret_formule(env, hs_constante(static_cast<int>(genre)));
}

JNIEXPORT jstring JNICALL ${p}_nativeDecimal(JNIEnv *env, jobject, jstring ecriture) {
  hs_fixer_delai_ms(5000);
  if (!ecriture) return hs_ret_erreur(env, "nombre vide.");
  const char *c = env->GetStringUTFChars(ecriture, nullptr);
  HSFormule *f = hs_decimal_texte(c);
  env->ReleaseStringUTFChars(ecriture, c);
  return hs_ret_formule(env, f);
}

JNIEXPORT jstring JNICALL ${p}_nativeNombreDouble(JNIEnv *env, jobject, jdouble v) {
  hs_fixer_delai_ms(5000);
  return hs_ret_formule(env, hs_nombre_double(static_cast<double>(v)));
}

JNIEXPORT jstring JNICALL ${p}_nativeLireFormule(JNIEnv *env, jobject, jstring txt) {
  hs_fixer_delai_ms(5000);
  return hs_ret_formule(env, hs_depuis_jstring(env, txt, false));
}

JNIEXPORT jstring JNICALL ${p}_nativeEnLatex(JNIEnv *env, jobject, jstring fJ) {
  hs_fixer_delai_ms(5000);
  HSFormule *f = hs_depuis_jstring(env, fJ, false);
  if (!f) return hs_ret_erreur(env, "formule invalide.");
  char *ltx = hs_en_latex(f);
  hs_liberer(f);
  if (!ltx) return hs_ret_erreur(env, "impossible de convertir en LaTeX.");
  std::string j = "{\\"latex\\":" + hs_json_str(ltx) + "}";
  hs_liberer_texte(ltx);
  return env->NewStringUTF(j.c_str());
}

JNIEXPORT jstring JNICALL ${p}_nativeOppose(JNIEnv *env, jobject, jstring fJ) {
  hs_fixer_delai_ms(5000);
  HSFormule *a = hs_depuis_jstring(env, fJ, false);
  if (!a) return hs_ret_erreur(env, "formule invalide.");
  HSFormule *r = hs_oppose(a);
  hs_liberer(a);
  return hs_ret_formule(env, r);
}

JNIEXPORT jstring JNICALL ${p}_nativeBinaire(JNIEnv *env, jobject, jint op, jstring gJ, jstring dJ) {
  hs_fixer_delai_ms(5000);
  HSFormule *g = hs_depuis_jstring(env, gJ, false);
  if (!g) return hs_ret_erreur(env, "formule gauche invalide.");
  HSFormule *d = hs_depuis_jstring(env, dJ, false);
  if (!d) { hs_liberer(g); return hs_ret_erreur(env, "formule droite invalide."); }
  HSFormule *r = nullptr;
  if (op == 1) r = hs_ajouter(g, d);
  else if (op == 2) r = hs_soustraire(g, d);
  else if (op == 3) r = hs_multiplier(g, d);
  else if (op == 4) r = hs_diviser(g, d);
  else if (op == 5) r = hs_puissance(g, d);
  hs_liberer(g);
  hs_liberer(d);
  return hs_ret_formule(env, r);
}

JNIEXPORT jstring JNICALL ${p}_nativeUnaire(JNIEnv *env, jobject, jint fn, jstring aJ) {
  hs_fixer_delai_ms(5000);
  HSFormule *a = hs_depuis_jstring(env, aJ, false);
  if (!a) return hs_ret_erreur(env, "formule invalide.");
  HSFormule *r = hs_fonction_unaire(static_cast<int>(fn), a);
  hs_liberer(a);
  return hs_ret_formule(env, r);
}

JNIEXPORT jstring JNICALL ${p}_nativeDerivee(JNIEnv *env, jobject, jstring fJ, jstring vJ, jint ordre) {
  hs_fixer_delai_ms(5000);
  HSFormule *f = hs_depuis_jstring(env, fJ, false);
  if (!f) return hs_ret_erreur(env, "formule invalide.");
  HSFormule *v = hs_depuis_jstring(env, vJ, false);
  if (!v) { hs_liberer(f); return hs_ret_erreur(env, "symbole invalide."); }
  HSFormule *r = hs_derivee(f, v, static_cast<int>(ordre));
  hs_liberer(f);
  hs_liberer(v);
  return hs_ret_formule(env, r);
}

JNIEXPORT jstring JNICALL ${p}_nativeTransformer(JNIEnv *env, jobject, jint kind, jstring fJ) {
  hs_fixer_delai_ms(5000);
  HSFormule *f = hs_depuis_jstring(env, fJ, false);
  if (!f) return hs_ret_erreur(env, "formule invalide.");
  HSFormule *r = nullptr;
  if (kind == 1) r = hs_developper(f);
  else if (kind == 2) r = hs_simplifier(f);
  else if (kind == 3) r = hs_factoriser(f);
  hs_liberer(f);
  return hs_ret_formule(env, r);
}

JNIEXPORT jstring JNICALL ${p}_nativeSubstituer(JNIEnv *env, jobject, jstring fJ, jobjectArray ancArr, jobjectArray nouvArr) {
  hs_fixer_delai_ms(5000);
  HSFormule *f = hs_depuis_jstring(env, fJ, false);
  if (!f) return hs_ret_erreur(env, "formule invalide.");
  auto anc = hs_lire_tableau(env, ancArr);
  auto nouv = hs_lire_tableau(env, nouvArr);
  if (anc.size() != nouv.size()) {
    hs_liberer(f);
    for (auto *x : anc) hs_liberer(x);
    for (auto *x : nouv) hs_liberer(x);
    return hs_ret_erreur(env, "parametres de substitution invalides.");
  }
  HSFormule *r = hs_substituer(f, static_cast<int>(anc.size()), anc.data(), nouv.data());
  hs_liberer(f);
  for (auto *x : anc) hs_liberer(x);
  for (auto *x : nouv) hs_liberer(x);
  return hs_ret_formule(env, r);
}

JNIEXPORT jstring JNICALL ${p}_nativeEvaluer(JNIEnv *env, jobject, jstring fJ, jobjectArray varsArr, jobjectArray valsArr) {
  hs_fixer_delai_ms(5000);
  HSFormule *f = hs_depuis_jstring(env, fJ, false);
  if (!f) return hs_ret_erreur(env, "formule invalide.");
  auto vars = hs_lire_tableau(env, varsArr);
  auto vals = hs_lire_tableau(env, valsArr);
  double out = 0.0;
  int ok = (vars.size() == vals.size())
    ? hs_evaluer(f, static_cast<int>(vars.size()), vars.data(), vals.data(), &out)
    : 0;
  hs_liberer(f);
  for (auto *x : vars) hs_liberer(x);
  for (auto *x : vals) hs_liberer(x);
  if (!ok) return hs_ret_erreur(env, "impossible d'evaluer la formule.");
  if (out == 0.0) out = 0.0;
  char buf[64];
  std::snprintf(buf, sizeof(buf), "%.17g", out);
  std::string j = std::string("{\\"nombre\\":") + buf + "}";
  return env->NewStringUTF(j.c_str());
}

JNIEXPORT jstring JNICALL ${p}_nativeValeurNumerique(JNIEnv *env, jobject, jstring fJ) {
  hs_fixer_delai_ms(5000);
  HSFormule *f = hs_depuis_jstring(env, fJ, false);
  if (!f) return hs_ret_erreur(env, "formule invalide.");
  double out = 0.0;
  int ok = hs_valeur_numerique(f, &out);
  hs_liberer(f);
  if (!ok) return hs_ret_erreur(env, "impossible de calculer la valeur numerique.");
  if (out == 0.0) out = 0.0;
  char buf[64];
  std::snprintf(buf, sizeof(buf), "%.17g", out);
  std::string j = std::string("{\\"nombre\\":") + buf + "}";
  return env->NewStringUTF(j.c_str());
}

JNIEXPORT jstring JNICALL ${p}_nativeEquivalente(JNIEnv *env, jobject, jstring gJ, jstring dJ) {
  hs_fixer_delai_ms(5000);
  HSFormule *g = hs_depuis_jstring(env, gJ, false);
  if (!g) return hs_ret_erreur(env, "formule gauche invalide.");
  HSFormule *d = hs_depuis_jstring(env, dJ, false);
  if (!d) { hs_liberer(g); return hs_ret_erreur(env, "formule droite invalide."); }
  int r = hs_est_equivalente(g, d);
  hs_liberer(g);
  hs_liberer(d);
  if (r < 0) return hs_ret_erreur(env, "impossible de comparer les formules.");
  return env->NewStringUTF(r == 1 ? "{\\"booleen\\":true}" : "{\\"booleen\\":false}");
}

JNIEXPORT jstring JNICALL ${p}_nativeVerifierParametres(JNIEnv *env, jobject, jstring fJ, jobjectArray varsArr) {
  hs_fixer_delai_ms(5000);
  HSFormule *f = hs_depuis_jstring(env, fJ, false);
  if (!f) return hs_ret_erreur(env, "formule invalide.");
  auto vars = hs_lire_tableau(env, varsArr);
  int ok = !vars.empty() ? hs_verifier_parametres(f, static_cast<int>(vars.size()), vars.data()) : 0;
  char *txt = ok ? hs_en_texte(f) : nullptr;
  hs_liberer(f);
  for (auto *x : vars) hs_liberer(x);
  if (!ok || !txt) {
    if (txt) hs_liberer_texte(txt);
    return hs_ret_erreur(env, "parametres invalides pour « en fonction de ».");
  }
  std::string j = "{\\"texte\\":" + hs_json_str(txt) + "}";
  hs_liberer_texte(txt);
  return env->NewStringUTF(j.c_str());
}

JNIEXPORT jstring JNICALL ${p}_nativeResoudreEquation(JNIEnv *env, jobject, jstring gJ, jstring dJ, jstring vJ, jboolean complexes) {
  hs_fixer_delai_ms(5000);
  HSFormule *g = hs_depuis_jstring(env, gJ, false);
  HSFormule *d = g ? hs_depuis_jstring(env, dJ, false) : nullptr;
  HSFormule *v = d ? hs_depuis_jstring(env, vJ, false) : nullptr;
  if (!g || !d || !v) {
    hs_liberer(g); hs_liberer(d); hs_liberer(v);
    return hs_ret_erreur(env, "parametres invalides pour resoudre equation.");
  }
  HSFormule **racines = nullptr;
  int nb = 0;
  int ok = hs_resoudre_equation(g, d, v, complexes ? 1 : 0, &racines, &nb);
  hs_liberer(g); hs_liberer(d); hs_liberer(v);
  if (!ok) return hs_ret_erreur(env, "impossible de resoudre l'equation.");
  std::ostringstream ss;
  ss << "{\\"liste\\":[";
  for (int i = 0; i < nb; ++i) {
    char *txt = hs_en_texte(racines[i]);
    if (i > 0) ss << ",";
    ss << hs_json_str(txt ? txt : "");
    hs_liberer_texte(txt);
  }
  ss << "]}";
  hs_liberer_liste(racines, nb);
  return env->NewStringUTF(ss.str().c_str());
}

JNIEXPORT jstring JNICALL ${p}_nativeResoudreEquations(JNIEnv *env, jobject, jobjectArray gArr, jobjectArray dArr, jobjectArray vArr) {
  hs_fixer_delai_ms(5000);
  auto gs = hs_lire_tableau(env, gArr);
  auto ds = hs_lire_tableau(env, dArr);
  auto vs = hs_lire_tableau(env, vArr);
  if (gs.empty() || gs.size() != ds.size() || vs.empty()) {
    for (auto *x : gs) hs_liberer(x);
    for (auto *x : ds) hs_liberer(x);
    for (auto *x : vs) hs_liberer(x);
    return hs_ret_erreur(env, "parametres invalides pour resoudre equations.");
  }
  HSFormule **vals = nullptr;
  int statut = 0;
  int ok = hs_resoudre_systeme(static_cast<int>(gs.size()), gs.data(), ds.data(), static_cast<int>(vs.size()), vs.data(), &vals, &statut);
  std::vector<std::string> noms;
  for (auto *v : vs) {
    char *t = hs_en_texte(v);
    noms.push_back(t ? t : "");
    hs_liberer_texte(t);
  }
  for (auto *x : gs) hs_liberer(x);
  for (auto *x : ds) hs_liberer(x);
  for (auto *x : vs) hs_liberer(x);
  if (!ok) return hs_ret_erreur(env, "impossible de resoudre le systeme.");
  if (statut == 0) {
    hs_liberer_liste(vals, static_cast<int>(noms.size()));
    return env->NewStringUTF("{\\"rien\\":true}");
  }
  std::ostringstream ss;
  ss << "{\\"dico\\":{";
  for (size_t i = 0; i < noms.size(); ++i) {
    char *t = vals ? hs_en_texte(vals[i]) : nullptr;
    if (i > 0) ss << ",";
    ss << hs_json_str(noms[i].c_str()) << ":" << hs_json_str(t ? t : "");
    hs_liberer_texte(t);
  }
  ss << "}}";
  hs_liberer_liste(vals, static_cast<int>(noms.size()));
  return env->NewStringUTF(ss.str().c_str());
}

JNIEXPORT jstring JNICALL ${p}_nativePrimitive(JNIEnv *env, jobject, jstring fJ, jstring vJ) {
  hs_fixer_delai_ms(5000);
  HSFormule *f = hs_depuis_jstring(env, fJ, false);
  HSFormule *v = f ? hs_depuis_jstring(env, vJ, false) : nullptr;
  if (!f || !v) { hs_liberer(f); hs_liberer(v); return hs_ret_erreur(env, "parametres invalides pour primitive."); }
  HSFormule *r = hs_primitive(f, v);
  hs_liberer(f); hs_liberer(v);
  return hs_ret_formule(env, r);
}

JNIEXPORT jstring JNICALL ${p}_nativeIntegrale(JNIEnv *env, jobject, jstring fJ, jstring vJ, jstring dJ, jstring fiJ) {
  hs_fixer_delai_ms(5000);
  HSFormule *f = hs_depuis_jstring(env, fJ, false);
  HSFormule *v = f ? hs_depuis_jstring(env, vJ, false) : nullptr;
  HSFormule *d = v ? hs_depuis_jstring(env, dJ, false) : nullptr;
  HSFormule *fi = d ? hs_depuis_jstring(env, fiJ, false) : nullptr;
  if (!f || !v || !d || !fi) { hs_liberer(f); hs_liberer(v); hs_liberer(d); hs_liberer(fi); return hs_ret_erreur(env, "parametres invalides pour integrale."); }
  HSFormule *r = hs_integrale(f, v, d, fi);
  hs_liberer(f); hs_liberer(v); hs_liberer(d); hs_liberer(fi);
  return hs_ret_formule(env, r);
}

JNIEXPORT jstring JNICALL ${p}_nativeSerie(JNIEnv *env, jobject, jstring fJ, jstring vJ, jstring cJ, jint ordre) {
  hs_fixer_delai_ms(5000);
  HSFormule *f = hs_depuis_jstring(env, fJ, false);
  HSFormule *v = f ? hs_depuis_jstring(env, vJ, false) : nullptr;
  HSFormule *c = v ? hs_depuis_jstring(env, cJ, false) : nullptr;
  if (!f || !v || !c) { hs_liberer(f); hs_liberer(v); hs_liberer(c); return hs_ret_erreur(env, "parametres invalides pour serie."); }
  HSFormule *r = hs_serie(f, v, c, static_cast<int>(ordre));
  hs_liberer(f); hs_liberer(v); hs_liberer(c);
  return hs_ret_formule(env, r);
}

JNIEXPORT jstring JNICALL ${p}_nativeLimite(JNIEnv *env, jobject, jstring fJ, jstring vJ, jstring cJ, jint cote) {
  hs_fixer_delai_ms(5000);
  HSFormule *f = hs_depuis_jstring(env, fJ, false);
  HSFormule *v = f ? hs_depuis_jstring(env, vJ, false) : nullptr;
  HSFormule *c = v ? hs_depuis_jstring(env, cJ, false) : nullptr;
  if (!f || !v || !c) { hs_liberer(f); hs_liberer(v); hs_liberer(c); return hs_ret_erreur(env, "parametres invalides pour limite."); }
  HSFormule *r = hs_limite(f, v, c, static_cast<int>(cote));
  hs_liberer(f); hs_liberer(v); hs_liberer(c);
  return hs_ret_formule(env, r);
}

} // extern "C"
`;
}

function cmakeSymboliqueAndroid(): string {
  return `# Produit par Humalis : enveloppe JNI libsymbolique_humalis.so autour de SymEngine ${VERSION_SYMENGINE} (boostmp, zéro LGPL, SHA-256 ${EMPREINTE_SYMENGINE}).
cmake_minimum_required(VERSION 3.22)
project(symbolique_humalis CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

set(SYMENGINE_PREBUILT_DIR "")
if(DEFINED SYMENGINE_ANDROID_DIR AND EXISTS "\${SYMENGINE_ANDROID_DIR}/lib/libsymengine.a")
  set(SYMENGINE_PREBUILT_DIR "\${SYMENGINE_ANDROID_DIR}")
elseif(DEFINED ENV{SYMENGINE_ANDROID_DIR} AND EXISTS "\$ENV{SYMENGINE_ANDROID_DIR}/lib/libsymengine.a")
  set(SYMENGINE_PREBUILT_DIR "\$ENV{SYMENGINE_ANDROID_DIR}")
elseif(EXISTS "\${CMAKE_CURRENT_SOURCE_DIR}/symengine-prebuilt/\${ANDROID_ABI}/lib/libsymengine.a")
  set(SYMENGINE_PREBUILT_DIR "\${CMAKE_CURRENT_SOURCE_DIR}/symengine-prebuilt/\${ANDROID_ABI}")
endif()

set(BOOST_INC_DIR "")
if(DEFINED BOOST_HEADERS_DIR AND EXISTS "\${BOOST_HEADERS_DIR}/boost/multiprecision/cpp_int.hpp")
  set(BOOST_INC_DIR "\${BOOST_HEADERS_DIR}")
elseif(DEFINED ENV{BOOST_HEADERS_DIR} AND EXISTS "\$ENV{BOOST_HEADERS_DIR}/boost/multiprecision/cpp_int.hpp")
  set(BOOST_INC_DIR "\$ENV{BOOST_HEADERS_DIR}")
elseif(EXISTS "\${CMAKE_CURRENT_SOURCE_DIR}/boost-headers/boost/multiprecision/cpp_int.hpp")
  set(BOOST_INC_DIR "\${CMAKE_CURRENT_SOURCE_DIR}/boost-headers")
endif()

add_library(symbolique_humalis SHARED
  humalis-symbolique.cpp
  pont_jni.cpp
)

if(NOT SYMENGINE_PREBUILT_DIR STREQUAL "" AND NOT BOOST_INC_DIR STREQUAL "")
  target_include_directories(symbolique_humalis PRIVATE
    \${CMAKE_CURRENT_SOURCE_DIR}
    \${SYMENGINE_PREBUILT_DIR}/include
    \${BOOST_INC_DIR}
  )
  set(SYM_LIBS "\${SYMENGINE_PREBUILT_DIR}/lib/libsymengine.a")
  if(EXISTS "\${SYMENGINE_PREBUILT_DIR}/lib/libteuchos.a")
    list(APPEND SYM_LIBS "\${SYMENGINE_PREBUILT_DIR}/lib/libteuchos.a")
  endif()
  target_link_libraries(symbolique_humalis PRIVATE \${SYM_LIBS} m log)
else()
  message(FATAL_ERROR "SymEngine ${VERSION_SYMENGINE} ou en-têtes Boost ${VERSION_BOOST} introuvables pour Android NDK : fournissez SYMENGINE_ANDROID_DIR et BOOST_HEADERS_DIR.")
endif()
`;
}

/** Fichiers C++/CMake livrés dans `app/src/main/cpp/symbolique/` du projet Android. */
export function fichiersSymboliqueAndroid(paquet: string, dossier = 'app/src/main/cpp/symbolique'): Map<string, string> {
  return new Map([
    [`${dossier}/CMakeLists.txt`, cmakeSymboliqueAndroid()],
    [`${dossier}/humalis-symbolique.h`, HUMALIS_SYMBOLIQUE_H],
    [`${dossier}/humalis-symbolique.cpp`, HUMALIS_SYMBOLIQUE_CPP],
    [`${dossier}/pont_jni.cpp`, pontJniSymbolique(paquet)],
  ]);
}

/** `Symbolique.kt` : façade Kotlin asynchrone (`Dispatchers.Default`) au-dessus de JNI `libsymbolique_humalis.so`. */
export const SYMBOLIQUE_KOTLIN = String.raw`// Produit par Humalis : calcul symbolique exact sur Android (SymEngine ${VERSION_SYMENGINE} boostmp, NDK/JNI, Dispatchers.Default).
package PAQUET

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

data class FormuleHumalis(val texte: String, val estSymbole: Boolean = false) : EcritureHumalis {
    override fun toString(): String = texte
    override fun enTexte(): String = texte
}

object SymboliqueHumalis {
    init {
        System.loadLibrary("symbolique_humalis")
    }

    external fun nativeVersion(): String
    private external fun nativeSymbole(nom: String): String
    private external fun nativeConstante(genre: Int): String
    private external fun nativeDecimal(ecriture: String): String
    private external fun nativeNombreDouble(v: Double): String
    private external fun nativeLireFormule(texte: String): String
    private external fun nativeEnLatex(f: String): String
    private external fun nativeOppose(f: String): String
    private external fun nativeBinaire(op: Int, g: String, d: String): String
    private external fun nativeUnaire(fn: Int, a: String): String
    private external fun nativeDerivee(f: String, v: String, ordre: Int): String
    private external fun nativeTransformer(kind: Int, f: String): String
    private external fun nativeSubstituer(f: String, anc: Array<String>, nouv: Array<String>): String
    private external fun nativeEvaluer(f: String, vars: Array<String>, vals: Array<String>): String
    private external fun nativeValeurNumerique(f: String): String
    private external fun nativeEquivalente(g: String, d: String): String
    private external fun nativeVerifierParametres(f: String, vars: Array<String>): String
    private external fun nativeResoudreEquation(g: String, d: String, v: String, complexes: Boolean): String
    private external fun nativeResoudreEquations(gs: Array<String>, ds: Array<String>, vs: Array<String>): String
    private external fun nativePrimitive(f: String, v: String): String
    private external fun nativeIntegrale(f: String, v: String, d: String, fi: String): String
    private external fun nativeSerie(f: String, v: String, c: String, ordre: Int): String
    private external fun nativeLimite(f: String, v: String, c: String, cote: Int): String

    private fun versTexte(v: Any?, ligne: Int): String = when (v) {
        is FormuleHumalis -> v.texte
        is String -> v
        is Number -> v.toDouble().toString()
        else -> throw IllegalStateException("une formule attend un symbole, une formule ou un nombre (ligne $ligne).")
    }

    private fun lireJson(brut: String, ligne: Int): JSONObject {
        val obj = JSONObject(brut)
        if (obj.has("erreur")) {
            throw IllegalStateException(obj.optString("erreur", "erreur de calcul symbolique.") + " (ligne $ligne)")
        }
        return obj
    }

    suspend fun symbole(nom: String, ligne: Int): FormuleHumalis = withContext(Dispatchers.Default) {
        FormuleHumalis(lireJson(nativeSymbole(nom), ligne).getString("texte"), true)
    }

    suspend fun constante(genre: String, ligne: Int): FormuleHumalis = withContext(Dispatchers.Default) {
        val code = when (genre) { "pi" -> 1; "e" -> 2; "infini" -> 3; else -> 4 }
        FormuleHumalis(lireJson(nativeConstante(code), ligne).getString("texte"))
    }

    suspend fun decimal(ecriture: String, ligne: Int): FormuleHumalis = withContext(Dispatchers.Default) {
        FormuleHumalis(lireJson(nativeDecimal(ecriture), ligne).getString("texte"))
    }

    suspend fun depuisValeur(v: Any?, ligne: Int): FormuleHumalis {
        if (v is FormuleHumalis) return v
        if (v is Number) return withContext(Dispatchers.Default) {
            FormuleHumalis(lireJson(nativeNombreDouble(v.toDouble()), ligne).getString("texte"))
        }
        return lireFormule(versTexte(v, ligne), ligne)
    }

    suspend fun oppose(v: Any?, ligne: Int): FormuleHumalis = withContext(Dispatchers.Default) {
        FormuleHumalis(lireJson(nativeOppose(versTexte(v, ligne)), ligne).getString("texte"))
    }

    suspend fun binaire(op: String, g: Any?, d: Any?, ligne: Int): FormuleHumalis = withContext(Dispatchers.Default) {
        val code = when (op) { "+" -> 1; "-" -> 2; "*" -> 3; "/" -> 4; "^" -> 5; else -> 0 }
        FormuleHumalis(lireJson(nativeBinaire(code, versTexte(g, ligne), versTexte(d, ligne)), ligne).getString("texte"))
    }

    suspend fun unaire(fn: String, v: Any?, ligne: Int): FormuleHumalis = withContext(Dispatchers.Default) {
        val code = when (fn) { "sin" -> 1; "cos" -> 2; "tan" -> 3; "exp" -> 4; "ln" -> 5; "sqrt" -> 6; "abs" -> 7; else -> 0 }
        FormuleHumalis(lireJson(nativeUnaire(code, versTexte(v, ligne)), ligne).getString("texte"))
    }

    suspend fun lireFormule(texte: String, ligne: Int): FormuleHumalis = withContext(Dispatchers.Default) {
        FormuleHumalis(lireJson(nativeLireFormule(texte), ligne).getString("texte"))
    }

    suspend fun enLatex(f: Any?, ligne: Int): String = withContext(Dispatchers.Default) {
        lireJson(nativeEnLatex(versTexte(f, ligne)), ligne).getString("latex")
    }

    suspend fun derivee(f: Any?, variable: Any?, ordre: Any?, ligne: Int): FormuleHumalis = withContext(Dispatchers.Default) {
        val n = (ordre as? Number)?.toInt() ?: 1
        FormuleHumalis(lireJson(nativeDerivee(versTexte(f, ligne), versTexte(variable, ligne), n), ligne).getString("texte"))
    }

    suspend fun gradient(f: Any?, variables: Any?, ligne: Int): List<FormuleHumalis> = withContext(Dispatchers.Default) {
        val ft = versTexte(f, ligne)
        val liste = (variables as? List<*>) ?: throw IllegalStateException("« gradient de … par rapport a » attend une liste de symboles (ligne $ligne).")
        liste.map { v -> FormuleHumalis(lireJson(nativeDerivee(ft, versTexte(v, ligne), 1), ligne).getString("texte")) }
    }

    suspend fun developper(f: Any?, ligne: Int): FormuleHumalis = withContext(Dispatchers.Default) {
        FormuleHumalis(lireJson(nativeTransformer(1, versTexte(f, ligne)), ligne).getString("texte"))
    }

    suspend fun simplifier(f: Any?, ligne: Int): FormuleHumalis = withContext(Dispatchers.Default) {
        FormuleHumalis(lireJson(nativeTransformer(2, versTexte(f, ligne)), ligne).getString("texte"))
    }

    suspend fun factoriser(f: Any?, ligne: Int): FormuleHumalis = withContext(Dispatchers.Default) {
        FormuleHumalis(lireJson(nativeTransformer(3, versTexte(f, ligne)), ligne).getString("texte"))
    }

    suspend fun substituer(f: Any?, paires: List<Pair<Any?, Any?>>, ligne: Int): FormuleHumalis = withContext(Dispatchers.Default) {
        val anc = Array(paires.size) { versTexte(paires[it].first, ligne) }
        val nouv = Array(paires.size) { versTexte(paires[it].second, ligne) }
        FormuleHumalis(lireJson(nativeSubstituer(versTexte(f, ligne), anc, nouv), ligne).getString("texte"))
    }

    suspend fun evaluer(f: Any?, paires: List<Pair<Any?, Any?>>, ligne: Int): Double = withContext(Dispatchers.Default) {
        val vars = Array(paires.size) { versTexte(paires[it].first, ligne) }
        val vals = Array(paires.size) { versTexte(paires[it].second, ligne) }
        lireJson(nativeEvaluer(versTexte(f, ligne), vars, vals), ligne).getDouble("nombre")
    }

    suspend fun valeurNumerique(f: Any?, ligne: Int): Double = withContext(Dispatchers.Default) {
        lireJson(nativeValeurNumerique(versTexte(f, ligne)), ligne).getDouble("nombre")
    }

    suspend fun equivalente(g: Any?, d: Any?, ligne: Int): Boolean = withContext(Dispatchers.Default) {
        lireJson(nativeEquivalente(versTexte(g, ligne), versTexte(d, ligne)), ligne).getBoolean("booleen")
    }

    suspend fun enFonction(variables: List<Any?>, f: Any?, ligne: Int): FonctionHumalis = withContext(Dispatchers.Default) {
        val vars = Array(variables.size) { versTexte(variables[it], ligne) }
        val texte = lireJson(nativeVerifierParametres(versTexte(f, ligne), vars), ligne).getString("texte")
        FonctionHumalis(vars.size) { recues ->
            val vals = Array(vars.size) { i ->
                val n = (recues[i] as? Number)?.toDouble() ?: throw IllegalStateException("un nombre fini est attendu (ligne $ligne).")
                n.toString()
            }
            lireJson(nativeEvaluer(texte, vars, vals), ligne).getDouble("nombre")
        }
    }

    suspend fun resoudreEquation(g: Any?, d: Any?, variable: Any?, complexes: Boolean, ligne: Int): List<FormuleHumalis> = withContext(Dispatchers.Default) {
        val obj = lireJson(nativeResoudreEquation(versTexte(g, ligne), versTexte(d, ligne), versTexte(variable, ligne), complexes), ligne)
        val arr = obj.getJSONArray("liste")
        List(arr.length()) { i -> FormuleHumalis(arr.getString(i)) }
    }

    suspend fun resoudreEquations(equations: List<Pair<Any?, Any?>>, variables: Any?, ligne: Int): Map<String, FormuleHumalis>? = withContext(Dispatchers.Default) {
        val listeVars = (variables as? List<*>) ?: throw IllegalStateException("« resoudre equations … pour » attend une liste de symboles (ligne $ligne).")
        val gs = Array(equations.size) { versTexte(equations[it].first, ligne) }
        val ds = Array(equations.size) { versTexte(equations[it].second, ligne) }
        val vs = Array(listeVars.size) { versTexte(listeVars[it], ligne) }
        val obj = lireJson(nativeResoudreEquations(gs, ds, vs), ligne)
        if (obj.optBoolean("rien", false)) return@withContext null
        val dico = obj.getJSONObject("dico")
        val out = LinkedHashMap<String, FormuleHumalis>()
        val it = dico.keys()
        while (it.hasNext()) {
            val k = it.next()
            out[k] = FormuleHumalis(dico.getString(k))
        }
        out
    }

    suspend fun primitive(f: Any?, variable: Any?, ligne: Int): FormuleHumalis = withContext(Dispatchers.Default) {
        FormuleHumalis(lireJson(nativePrimitive(versTexte(f, ligne), versTexte(variable, ligne)), ligne).getString("texte"))
    }

    suspend fun integrale(f: Any?, variable: Any?, debut: Any?, fin: Any?, ligne: Int): FormuleHumalis = withContext(Dispatchers.Default) {
        FormuleHumalis(lireJson(nativeIntegrale(versTexte(f, ligne), versTexte(variable, ligne), versTexte(debut, ligne), versTexte(fin, ligne)), ligne).getString("texte"))
    }

    suspend fun serie(f: Any?, variable: Any?, centre: Any?, ordre: Any?, ligne: Int): FormuleHumalis = withContext(Dispatchers.Default) {
        val n = (ordre as? Number)?.toInt() ?: 0
        FormuleHumalis(lireJson(nativeSerie(versTexte(f, ligne), versTexte(variable, ligne), versTexte(centre, ligne), n), ligne).getString("texte"))
    }

    suspend fun limite(f: Any?, variable: Any?, cible: Any?, cote: Int, ligne: Int): FormuleHumalis = withContext(Dispatchers.Default) {
        FormuleHumalis(lireJson(nativeLimite(versTexte(f, ligne), versTexte(variable, ligne), versTexte(cible, ligne), cote), ligne).getString("texte"))
    }
}
`;

export function symboliqueKotlin(valeur: ValeurSymboliqueRI, x: (v: Valeur) => string): string {
  const n: NoeudSymboliqueRI = valeur.noeud;
  switch (n.genre) {
    case 'symbole':
      return `SymboliqueHumalis.symbole(${chaineKotlin(n.nom)}, ${n.ligne})`;
    case 'constante':
      return `SymboliqueHumalis.constante(${chaineKotlin(n.constante)}, ${n.ligne})`;
    case 'decimalExact':
      return `SymboliqueHumalis.decimal(${chaineKotlin(n.ecriture)}, ${n.ligne})`;
    case 'depuisNombre':
      return `SymboliqueHumalis.depuisValeur(${x(n.valeur)}, ${n.ligne})`;
    case 'oppose':
      return `SymboliqueHumalis.oppose(${x(n.valeur)}, ${n.ligne})`;
    case 'binaire':
      return `SymboliqueHumalis.binaire(${chaineKotlin(n.operateur)}, ${x(n.gauche)}, ${x(n.droite)}, ${n.ligne})`;
    case 'unaire':
      return `SymboliqueHumalis.unaire(${chaineKotlin(n.fonction)}, ${x(n.valeur)}, ${n.ligne})`;
    case 'lireFormule':
      return `SymboliqueHumalis.lireFormule(${x(n.texte)}.toString(), ${n.ligne})`;
    case 'enLatex':
      return `SymboliqueHumalis.enLatex(${x(n.formule)}, ${n.ligne})`;
    case 'enFonction': {
      const vars = n.variables.map((v) => x(v)).join(', ');
      return `SymboliqueHumalis.enFonction(listOf(${vars}), ${x(n.formule)}, ${n.ligne})`;
    }
    case 'derivee':
      return `SymboliqueHumalis.derivee(${x(n.formule)}, ${x(n.variable)}, ${n.ordre ? x(n.ordre) : '1'}, ${n.ligne})`;
    case 'gradient':
      return `SymboliqueHumalis.gradient(${x(n.formule)}, ${x(n.variables)}, ${n.ligne})`;
    case 'developper':
      return `SymboliqueHumalis.developper(${x(n.formule)}, ${n.ligne})`;
    case 'simplifier':
      return `SymboliqueHumalis.simplifier(${x(n.formule)}, ${n.ligne})`;
    case 'factoriser':
      return `SymboliqueHumalis.factoriser(${x(n.formule)}, ${n.ligne})`;
    case 'substituer': {
      const paires = n.paires.map((p) => `(${x(p.cible)} to ${x(p.valeur)})`).join(', ');
      return `SymboliqueHumalis.substituer(${x(n.formule)}, listOf(${paires}), ${n.ligne})`;
    }
    case 'evaluer': {
      const paires = n.paires.map((p) => `(${x(p.cible)} to ${x(p.valeur)})`).join(', ');
      return `SymboliqueHumalis.evaluer(${x(n.formule)}, listOf(${paires}), ${n.ligne})`;
    }
    case 'valeurNumerique':
      return `SymboliqueHumalis.valeurNumerique(${x(n.formule)}, ${n.ligne})`;
    case 'equivalente':
      return `SymboliqueHumalis.equivalente(${x(n.gauche)}, ${x(n.droite)}, ${n.ligne})`;
    case 'resoudreEquation':
      return `SymboliqueHumalis.resoudreEquation(${x(n.gauche)}, ${x(n.droite)}, ${x(n.variable)}, ${n.complexes ? 'true' : 'false'}, ${n.ligne})`;
    case 'resoudreEquations': {
      const eqs = n.equations.map((eq) => `(${x(eq.gauche)} to ${x(eq.droite)})`).join(', ');
      return `SymboliqueHumalis.resoudreEquations(listOf(${eqs}), ${x(n.variables)}, ${n.ligne})`;
    }
    case 'primitive':
      return `SymboliqueHumalis.primitive(${x(n.formule)}, ${x(n.variable)}, ${n.ligne})`;
    case 'integrale':
      return `SymboliqueHumalis.integrale(${x(n.formule)}, ${x(n.variable)}, ${x(n.debut)}, ${x(n.fin)}, ${n.ligne})`;
    case 'serie':
      return `SymboliqueHumalis.serie(${x(n.formule)}, ${x(n.variable)}, ${n.centre ? x(n.centre) : '0.0'}, ${x(n.ordre)}, ${n.ligne})`;
    case 'limite': {
      const code = n.cote === 'droite' ? 1 : n.cote === 'gauche' ? -1 : 0;
      return `SymboliqueHumalis.limite(${x(n.formule)}, ${x(n.variable)}, ${x(n.cible)}, ${code}, ${n.ligne})`;
    }
  }
}
