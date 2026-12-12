/**
 * L'optimisation mathématique (Zone 6, étape O6) sur Android :
 * - HiGHS 1.16.1 (licence MIT, variante sans HiPO) compilé par le NDK Android dans
 *   `app/src/main/cpp/optim/` autour de notre enveloppe C mince (`humalis-optim.h` /
 *   `humalis-optim.c`) et du pont JNI (`pont_jni.cpp` -> `liboptim_humalis.so`).
 * - `Optim.kt` exécute chaque résolution dans `withContext(Dispatchers.Default)` afin
 *   de ne jamais bloquer le fil principal Jetpack Compose.
 * - OR-Tools (tournées, emploi du temps, contraintes combinatoires CP-SAT) est refusé à la
 *   compilation sur Android (code HUM-4093) en invitant à placer le calcul dans une action du serveur.
 */
import type { ContrainteOptimRI, ExprLineaireRI, ValeurAffecterRI, ValeurFichierModeleRI, ValeurOptimRI } from '../../ri/optim.js';
import type { Valeur } from '../../ri/types.js';
import { EMPREINTE_HIGHS, HUMALIS_OPTIM_C, HUMALIS_OPTIM_H, VERSION_HIGHS } from '../commun/optim-natif.js';
import { chaineKotlin, nomKotlin } from './noms.js';

const prefixeJni = (paquet: string): string => paquet.replaceAll('_', '_1').replaceAll('.', '_');

function pontJniOptim(paquet: string): string {
  const p = `Java_${prefixeJni(paquet)}_OptimHumalis`;
  return `// Produit par Humalis : pont JNI pour l'optimisation mathématique (HiGHS ${VERSION_HIGHS}, MIT).
#include "humalis-optim.h"
#include <jni.h>
#include <cmath>
#include <cstdio>
#include <sstream>
#include <string>
#include <vector>

static std::string ho_json_str(const char *s) {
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

static std::string ho_json_num(double v) {
  if (!std::isfinite(v)) return "null";
  if (v == 0.0) return "0";
  char buf[64];
  std::snprintf(buf, sizeof(buf), "%.15g", v);
  return std::string(buf);
}

static std::string ho_serialiser_resultat(const HOResultat &res, bool avec_noms) {
  std::ostringstream ss;
  if (res.statut == HO_STATUT_ERREUR) {
    ss << "{\\"erreur\\":" << ho_json_str(res.erreur) << "}";
    return ss.str();
  }
  ss << "{\\"statut\\":" << ho_json_str(ho_libelle_statut(res.statut))
     << ",\\"objectif\\":" << (res.a_objectif ? ho_json_num(res.objectif) : "null")
     << ",\\"ecart\\":" << ho_json_num(res.ecart)
     << ",\\"duree\\":" << ho_json_num(res.duree)
     << ",\\"valeurs\\":";
  if (!res.a_solution || !res.valeurs) {
    ss << "null";
  } else {
    ss << "[";
    for (int i = 0; i < res.nb_variables; ++i) {
      if (i > 0) ss << ",";
      ss << ho_json_num(res.valeurs[i]);
    }
    ss << "]";
  }
  if (avec_noms) {
    ss << ",\\"noms\\":";
    if (!res.a_solution || !res.noms) {
      ss << "null";
    } else {
      ss << "[";
      for (int i = 0; i < res.nb_variables; ++i) {
        if (i > 0) ss << ",";
        ss << ho_json_str(res.noms[i] ? res.noms[i] : "");
      }
      ss << "]";
    }
  }
  ss << "}";
  return ss.str();
}

extern "C" {

JNIEXPORT jstring JNICALL ${p}_nativeVersion(JNIEnv *env, jobject) {
  return env->NewStringUTF(ho_version_highs());
}

JNIEXPORT jstring JNICALL ${p}_nativeResoudre(
    JNIEnv *env,
    jobject,
    jint sens,
    jdouble constanteObj,
    jdoubleArray bassesArr,
    jdoubleArray hautesArr,
    jdoubleArray coutsArr,
    jintArray sortesArr,
    jintArray cOffsetsArr,
    jintArray cIndicesArr,
    jdoubleArray cCoeffsArr,
    jdoubleArray cBassesArr,
    jdoubleArray cHautesArr,
    jdouble delai
) {
  HOModele *m = ho_creer();
  if (!m) return env->NewStringUTF("{\\"erreur\\":\\"impossible d'initialiser HiGHS.\\"}");

  ho_objectif(m, static_cast<HOSens>(sens), static_cast<double>(constanteObj));

  /* Toutes les longueurs sont comparées avant toute lecture : aucune région hors d'un tableau Java (l'exception
     resterait en attente pendant les appels JNI suivants), aucun décalage de contrainte hors des termes. */
  auto longueur = [env](jarray a) -> jsize { return a ? env->GetArrayLength(a) : 0; };
  jsize nbVars = longueur(bassesArr);
  jsize nbRows = longueur(cBassesArr);
  jsize nbOffsets = longueur(cOffsetsArr);
  jsize nbTermes = longueur(cIndicesArr);
  if (longueur(hautesArr) != nbVars || longueur(coutsArr) != nbVars || longueur(sortesArr) != nbVars ||
      longueur(cHautesArr) != nbRows || longueur(cCoeffsArr) != nbTermes ||
      (nbRows > 0 && nbOffsets != nbRows + 1) || (nbRows == 0 && nbTermes != 0)) {
    ho_detruire(m);
    return env->NewStringUTF("{\\"erreur\\":\\"tableaux du modèle de longueurs incohérentes.\\"}");
  }
  std::vector<jdouble> basses(static_cast<size_t>(nbVars));
  std::vector<jdouble> hautes(static_cast<size_t>(nbVars));
  std::vector<jdouble> couts(static_cast<size_t>(nbVars));
  std::vector<jint> sortes(static_cast<size_t>(nbVars));
  if (nbVars > 0) {
    env->GetDoubleArrayRegion(bassesArr, 0, nbVars, basses.data());
    env->GetDoubleArrayRegion(hautesArr, 0, nbVars, hautes.data());
    env->GetDoubleArrayRegion(coutsArr, 0, nbVars, couts.data());
    env->GetIntArrayRegion(sortesArr, 0, nbVars, sortes.data());
    if (env->ExceptionCheck()) { ho_detruire(m); return nullptr; }
  }
  for (jsize i = 0; i < nbVars; ++i) {
    if (ho_ajouter_variable(m, basses[i], hautes[i], couts[i], static_cast<HOVarType>(sortes[i])) < 0) {
      ho_detruire(m);
      return env->NewStringUTF("{\\"erreur\\":\\"variable invalide ou plafond dépassé dans HiGHS.\\"}");
    }
  }

  if (nbRows > 0) {
    std::vector<jint> offsets(static_cast<size_t>(nbOffsets));
    std::vector<jint> indices(static_cast<size_t>(nbTermes));
    std::vector<jdouble> coeffs(static_cast<size_t>(nbTermes));
    std::vector<jdouble> cb(static_cast<size_t>(nbRows));
    std::vector<jdouble> ch(static_cast<size_t>(nbRows));
    env->GetIntArrayRegion(cOffsetsArr, 0, nbOffsets, offsets.data());
    if (nbTermes > 0) {
      env->GetIntArrayRegion(cIndicesArr, 0, nbTermes, indices.data());
      env->GetDoubleArrayRegion(cCoeffsArr, 0, nbTermes, coeffs.data());
    }
    env->GetDoubleArrayRegion(cBassesArr, 0, nbRows, cb.data());
    env->GetDoubleArrayRegion(cHautesArr, 0, nbRows, ch.data());
    if (env->ExceptionCheck()) { ho_detruire(m); return nullptr; }
    for (jsize r = 0; r < nbRows; ++r) {
      if (offsets[r] < 0 || offsets[r] > offsets[r + 1] || offsets[r + 1] > nbTermes) {
        ho_detruire(m);
        return env->NewStringUTF("{\\"erreur\\":\\"décalages de contraintes incohérents.\\"}");
      }
    }

    for (jsize r = 0; r < nbRows; ++r) {
      int deb = offsets[r];
      int fin = offsets[r + 1];
      int n = fin - deb;
      std::vector<int> idx(static_cast<size_t>(n > 0 ? n : 0));
      for (int k = 0; k < n; ++k) idx[k] = static_cast<int>(indices[deb + k]);
      if (ho_ajouter_contrainte(m, n, n > 0 ? idx.data() : nullptr, n > 0 ? &coeffs[deb] : nullptr, cb[r], ch[r]) != 0) {
        ho_detruire(m);
        return env->NewStringUTF("{\\"erreur\\":\\"contrainte invalide ou plafond dépassé dans HiGHS.\\"}");
      }
    }
  }

  HOResultat res = ho_resoudre(m, static_cast<double>(delai), 1);
  ho_detruire(m);
  std::string json = ho_serialiser_resultat(res, false);
  ho_liberer_resultat(&res);
  return env->NewStringUTF(json.c_str());
}

JNIEXPORT jstring JNICALL ${p}_nativeResoudreFichierModele(
    JNIEnv *env,
    jobject,
    jstring cheminJ,
    jdouble delai,
    jlong tailleMax
) {
  if (!cheminJ) return env->NewStringUTF("{\\"erreur\\":\\"chemin de fichier modèle absent.\\"}");
  const char *chemin = env->GetStringUTFChars(cheminJ, nullptr);
  HOResultat res = ho_resoudre_fichier_modele(chemin, static_cast<double>(delai), static_cast<size_t>(tailleMax > 0 ? tailleMax : 0), 1);
  env->ReleaseStringUTFChars(cheminJ, chemin);
  std::string json = ho_serialiser_resultat(res, true);
  ho_liberer_resultat(&res);
  return env->NewStringUTF(json.c_str());
}

} // extern "C"
`;
}

function cmakeOptimAndroid(): string {
  return `# Produit par Humalis : enveloppe JNI liboptim_humalis.so autour de HiGHS ${VERSION_HIGHS} (variante MIT, SHA-256 ${EMPREINTE_HIGHS}).
cmake_minimum_required(VERSION 3.22)
project(optim_humalis C CXX)

set(CMAKE_C_STANDARD 11)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

set(HIGHS_PREBUILT_DIR "")
if(DEFINED HIGHS_ANDROID_DIR AND EXISTS "\${HIGHS_ANDROID_DIR}/lib/libhighs.a")
  set(HIGHS_PREBUILT_DIR "\${HIGHS_ANDROID_DIR}")
elseif(DEFINED ENV{HIGHS_ANDROID_DIR} AND EXISTS "\$ENV{HIGHS_ANDROID_DIR}/lib/libhighs.a")
  set(HIGHS_PREBUILT_DIR "\$ENV{HIGHS_ANDROID_DIR}")
elseif(DEFINED ENV{HIGHS_ANDROID_ROOT} AND EXISTS "\$ENV{HIGHS_ANDROID_ROOT}/\${ANDROID_ABI}/lib/libhighs.a")
  set(HIGHS_PREBUILT_DIR "\$ENV{HIGHS_ANDROID_ROOT}/\${ANDROID_ABI}")
elseif(EXISTS "\${CMAKE_CURRENT_SOURCE_DIR}/highs-prebuilt/\${ANDROID_ABI}/lib/libhighs.a")
  set(HIGHS_PREBUILT_DIR "\${CMAKE_CURRENT_SOURCE_DIR}/highs-prebuilt/\${ANDROID_ABI}")
endif()

add_library(optim_humalis SHARED
  humalis-optim.c
  pont_jni.cpp
)

if(NOT HIGHS_PREBUILT_DIR STREQUAL "")
  target_include_directories(optim_humalis PRIVATE
    \${CMAKE_CURRENT_SOURCE_DIR}
    \${HIGHS_PREBUILT_DIR}/include/highs
  )
  target_link_libraries(optim_humalis PRIVATE
    \${HIGHS_PREBUILT_DIR}/lib/libhighs.a
    m
    log
  )
elseif(EXISTS "\${CMAKE_CURRENT_SOURCE_DIR}/highs/CMakeLists.txt")
  set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
  set(BUILD_TESTING OFF CACHE BOOL "" FORCE)
  set(BUILD_CXX_EXE OFF CACHE BOOL "" FORCE)
  set(BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
  set(FAST_BUILD ON CACHE BOOL "" FORCE)
  set(FORTRAN OFF CACHE BOOL "" FORCE)
  set(CSHARP OFF CACHE BOOL "" FORCE)
  set(PYTHON OFF CACHE BOOL "" FORCE)
  set(HIPO OFF CACHE BOOL "" FORCE)
  set(ZLIB OFF CACHE BOOL "" FORCE)
  add_subdirectory(highs)
  target_include_directories(optim_humalis PRIVATE
    \${CMAKE_CURRENT_SOURCE_DIR}
    \${CMAKE_CURRENT_SOURCE_DIR}/highs/highs
    \${CMAKE_CURRENT_BINARY_DIR}/highs
  )
  target_link_libraries(optim_humalis PRIVATE highs m log)
else()
  message(FATAL_ERROR "HiGHS ${VERSION_HIGHS} introuvable pour Android NDK : fournissez HIGHS_ANDROID_DIR ou copiez les sources HiGHS dans app/src/main/cpp/optim/highs.")
endif()
`;
}

/** Fichiers C/C++/CMake livrés dans `app/src/main/cpp/optim/` du projet Android. */
export function fichiersOptimAndroid(paquet: string, dossier = 'app/src/main/cpp/optim'): Map<string, string> {
  return new Map([
    [`${dossier}/CMakeLists.txt`, cmakeOptimAndroid()],
    [`${dossier}/humalis-optim.h`, HUMALIS_OPTIM_H],
    [`${dossier}/humalis-optim.c`, HUMALIS_OPTIM_C],
    [`${dossier}/pont_jni.cpp`, pontJniOptim(paquet)],
  ]);
}

/** `Optim.kt` : façade Kotlin asynchrone (`withContext(Dispatchers.Default)`) au-dessus de JNI `liboptim_humalis.so`. */
export const OPTIM_KOTLIN = String.raw`// Produit par Humalis : l'optimisation mathématique sur Android (HiGHS ${VERSION_HIGHS}, NDK/JNI, hors du fil principal).
package PAQUET

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.floor
import kotlin.math.round

internal data class OptimVarDesc(val basse: Double, val haute: Double, val sorte: Int)
internal data class OptimContrainteDesc(val indices: IntArray, val coeffs: DoubleArray, val basse: Double, val haute: Double)

internal sealed class OptimFormeVar {
    data class Scalaire(val col: Int, val sorte: Int) : OptimFormeVar()
    data class UnD(val cles: List<String>, val cols: IntArray, val sorte: Int) : OptimFormeVar()
    data class DeuxD(val cles1: List<String>, val cles2: List<String>, val cols: List<IntArray>, val sorte: Int) : OptimFormeVar()
}

class OptimContexteHumalis(sensTexte: String, private val ligne: Int) {
    companion object {
        private const val MAX_VARS = 50_000
        private const val MAX_ROWS = 100_000

        fun enNombre(v: Any?): Double = when (v) {
            is Number -> v.toDouble()
            is Boolean -> if (v) 1.0 else 0.0
            is String -> v.toDoubleOrNull() ?: Double.NaN
            else -> Double.NaN
        }

        fun enListe(v: Any?): List<Any?> = when (v) {
            is List<*> -> v
            is Array<*> -> v.toList()
            else -> emptyList()
        }

        fun cleDe(item: Any?, rang: Int): String {
            if (item is String) return item
            if (item is Number) {
                val d = item.toDouble()
                return if (floor(d) == d) d.toLong().toString() else d.toString()
            }
            if (item is Map<*, *>) {
                for (cle in listOf("nom", "id", "libelle", "titre", "code")) {
                    val champ = item[cle]
                    if (champ is String) return champ
                }
            }
            return (rang + 1).toString()
        }
    }

    internal val sens: Int = when (sensTexte) {
        "maximiser" -> -1
        "minimiser" -> 1
        else -> 0
    }
    internal val variables = mutableListOf<OptimVarDesc>()
    internal val couts = mutableListOf<Double>()
    internal var constanteObj = 0.0
    internal val contraintes = mutableListOf<OptimContrainteDesc>()
    internal val formes = mutableListOf<Pair<String, OptimFormeVar>>()
    private val parNom = HashMap<String, Int>()
    private val indexCle1 = HashMap<String, Map<String, Int>>()
    private val indexCle2 = HashMap<String, Map<String, Int>>()

    private fun ajouterColonne(basse: Double, haute: Double, sorte: Int): Int {
        if (variables.size >= MAX_VARS) {
            throw IllegalStateException("le modèle dépasse le plafond autorisé de $MAX_VARS variables (ligne $ligne).")
        }
        if (basse.isNaN() || haute.isNaN() || basse > haute) {
            throw IllegalStateException("bornes de variable invalides dans « optimiser : » (ligne $ligne).")
        }
        val col = variables.size
        variables.add(OptimVarDesc(basse, haute, sorte))
        couts.add(0.0)
        return col
    }

    fun declarer(
        nom: String,
        sorte: String,
        liste1: Any? = null,
        liste2: Any? = null,
        borneMin: ((Any?, Any?) -> Double)? = null,
        borneMax: ((Any?, Any?) -> Double)? = null
    ) {
        val codeSorte = when (sorte) {
            "booleen" -> 2
            "entier" -> 1
            else -> 0
        }
        val defBasse = if (codeSorte == 2) 0.0 else Double.NEGATIVE_INFINITY
        val defHaute = if (codeSorte == 2) 1.0 else Double.POSITIVE_INFINITY

        if (liste1 == null) {
            val lb = borneMin?.invoke(null, null) ?: defBasse
            val ub = borneMax?.invoke(null, null) ?: defHaute
            val col = ajouterColonne(lb, ub, codeSorte)
            parNom[nom] = formes.size
            formes.add(nom to OptimFormeVar.Scalaire(col, codeSorte))
            return
        }

        val l1 = enListe(liste1)
        if (liste2 == null) {
            val cles = ArrayList<String>(l1.size)
            val cols = IntArray(l1.size)
            val map1 = HashMap<String, Int>(l1.size)
            for (i in l1.indices) {
                val item = l1[i]
                val cle = cleDe(item, i)
                val lb = borneMin?.invoke(item, null) ?: defBasse
                val ub = borneMax?.invoke(item, null) ?: defHaute
                cles.add(cle)
                cols[i] = ajouterColonne(lb, ub, codeSorte)
                map1[cle] = i
            }
            parNom[nom] = formes.size
            formes.add(nom to OptimFormeVar.UnD(cles, cols, codeSorte))
            indexCle1[nom] = map1
            return
        }

        val l2 = enListe(liste2)
        val cles1 = ArrayList<String>(l1.size)
        val cles2 = ArrayList<String>(l2.size)
        val map1 = HashMap<String, Int>(l1.size)
        val map2 = HashMap<String, Int>(l2.size)
        for (i in l1.indices) {
            val c1 = cleDe(l1[i], i)
            cles1.add(c1)
            map1[c1] = i
        }
        for (j in l2.indices) {
            val c2 = cleDe(l2[j], j)
            cles2.add(c2)
            map2[c2] = j
        }
        val cols = ArrayList<IntArray>(l1.size)
        for (i in l1.indices) {
            val row = IntArray(l2.size)
            for (j in l2.indices) {
                val lb = borneMin?.invoke(l1[i], l2[j]) ?: defBasse
                val ub = borneMax?.invoke(l1[i], l2[j]) ?: defHaute
                row[j] = ajouterColonne(lb, ub, codeSorte)
            }
            cols.add(row)
        }
        parNom[nom] = formes.size
        formes.add(nom to OptimFormeVar.DeuxD(cles1, cles2, cols, codeSorte))
        indexCle1[nom] = map1
        indexCle2[nom] = map2
    }

    private fun resoudreIndice(nom: String, valeur: Any?, rang: Int?, map: Map<String, Int>?, taille: Int, l: Int): Int {
        if (rang != null && rang in 0 until taille) return rang
        if (map != null && valeur != null) {
            val idx = map[cleDe(valeur, 0)]
            if (idx != null) return idx
        }
        val n = enNombre(valeur)
        if (n.isFinite()) {
            val idx = n.toInt() - 1
            if (idx in 0 until taille) return idx
        }
        throw IllegalStateException("indice inconnu pour la décision « $nom » dans « optimiser : » (ligne $l).")
    }

    fun colonne(nom: String, idx1: Any? = null, rang1: Int? = null, idx2: Any? = null, rang2: Int? = null, l: Int): Int {
        val pos = parNom[nom] ?: throw IllegalStateException("décision inconnue « $nom » dans « optimiser : » (ligne $l).")
        return when (val f = formes[pos].second) {
            is OptimFormeVar.Scalaire -> f.col
            is OptimFormeVar.UnD -> f.cols[resoudreIndice(nom, idx1, rang1, indexCle1[nom], f.cols.size, l)]
            is OptimFormeVar.DeuxD -> {
                val i = resoudreIndice(nom, idx1, rang1, indexCle1[nom], f.cols.size, l)
                val j = resoudreIndice(nom, idx2, rang2, indexCle2[nom], f.cols[i].size, l)
                f.cols[i][j]
            }
        }
    }

    fun terme(termes: MutableMap<Int, Double>, nom: String, coeff: Double, idx1: Any? = null, rang1: Int? = null, idx2: Any? = null, rang2: Int? = null, l: Int) {
        if (!coeff.isFinite()) throw IllegalStateException("coefficient invalide dans « optimiser : » (ligne $l).")
        if (coeff == 0.0) return
        val col = colonne(nom, idx1, rang1, idx2, rang2, l)
        termes[col] = (termes[col] ?: 0.0) + coeff
    }

    fun definirObjectif(termes: Map<Int, Double>, constante: Double) {
        if (!constante.isFinite()) throw IllegalStateException("constante d'objectif invalide dans « optimiser : » (ligne $ligne).")
        constanteObj = constante
        for ((col, coef) in termes) couts[col] += coef
    }

    fun ajouterContrainte(termes: Map<Int, Double>, operateur: String, rhs: Double, l: Int) {
        if (contraintes.size >= MAX_ROWS) {
            throw IllegalStateException("le modèle dépasse le plafond autorisé de $MAX_ROWS contraintes (ligne $l).")
        }
        if (!rhs.isFinite()) throw IllegalStateException("borne de contrainte invalide dans « optimiser : » (ligne $l).")
        val lb = if (operateur == ">=" || operateur == "=") rhs else Double.NEGATIVE_INFINITY
        val ub = if (operateur == "<=" || operateur == "=") rhs else Double.POSITIVE_INFINITY
        val entries = termes.entries.filter { it.value != 0.0 }.sortedBy { it.key }
        contraintes.add(OptimContrainteDesc(
            indices = IntArray(entries.size) { entries[it].key },
            coeffs = DoubleArray(entries.size) { entries[it].value },
            basse = lb,
            haute = ub
        ))
    }
}

object OptimHumalis {
    private const val TAILLE_MAX_FICHIER: Long = 10L * 1024L * 1024L

    init {
        System.loadLibrary("optim_humalis")
    }

    external fun nativeVersion(): String
    private external fun nativeResoudre(
        sens: Int,
        constanteObj: Double,
        basses: DoubleArray,
        hautes: DoubleArray,
        couts: DoubleArray,
        sortes: IntArray,
        cOffsets: IntArray,
        cIndices: IntArray,
        cCoeffs: DoubleArray,
        cBasses: DoubleArray,
        cHautes: DoubleArray,
        delai: Double
    ): String
    private external fun nativeResoudreFichierModele(chemin: String, delai: Double, tailleMax: Long): String

    private fun normaliserValeur(v: Double, sorte: Int): Any = when (sorte) {
        2 -> v >= 0.5
        1 -> round(v)
        else -> if (v == 0.0) 0.0 else v
    }

    private fun executerModele(ctx: OptimContexteHumalis, delai: Double): Map<String, Any?> {
        val n = ctx.variables.size
        val basses = DoubleArray(n) { ctx.variables[it].basse }
        val hautes = DoubleArray(n) { ctx.variables[it].haute }
        val couts = DoubleArray(n) { ctx.couts[it] }
        val sortes = IntArray(n) { ctx.variables[it].sorte }

        val m = ctx.contraintes.size
        val offsets = IntArray(m + 1)
        var totalTermes = 0
        for (r in 0 until m) {
            offsets[r] = totalTermes
            totalTermes += ctx.contraintes[r].indices.size
        }
        offsets[m] = totalTermes
        val indices = IntArray(totalTermes)
        val coeffs = DoubleArray(totalTermes)
        val cb = DoubleArray(m)
        val ch = DoubleArray(m)
        var pos = 0
        for (r in 0 until m) {
            val c = ctx.contraintes[r]
            cb[r] = c.basse
            ch[r] = c.haute
            for (k in c.indices.indices) {
                indices[pos] = c.indices[k]
                coeffs[pos] = c.coeffs[k]
                pos++
            }
        }

        val brut = nativeResoudre(ctx.sens, ctx.constanteObj, basses, hautes, couts, sortes, offsets, indices, coeffs, cb, ch, delai)
        val obj = JSONObject(brut)
        if (obj.has("erreur")) {
            throw IllegalStateException(obj.optString("erreur", "échec de l'optimisation HiGHS."))
        }
        val statut = obj.getString("statut")
        val objectif: Double? = if (obj.isNull("objectif")) null else obj.getDouble("objectif")
        val ecart = obj.optDouble("ecart", 0.0)
        val duree = obj.optDouble("duree", 0.0)
        val valsJson: JSONArray? = if (obj.isNull("valeurs")) null else obj.optJSONArray("valeurs")
        val solution: Map<String, Any?>? = if (valsJson == null) null else {
            val sol = LinkedHashMap<String, Any?>()
            for ((nom, forme) in ctx.formes) {
                when (forme) {
                    is OptimFormeVar.Scalaire -> sol[nom] = normaliserValeur(valsJson.getDouble(forme.col), forme.sorte)
                    is OptimFormeVar.UnD -> {
                        val d1 = LinkedHashMap<String, Any?>()
                        for (k in forme.cles.indices) d1[forme.cles[k]] = normaliserValeur(valsJson.getDouble(forme.cols[k]), forme.sorte)
                        sol[nom] = d1
                    }
                    is OptimFormeVar.DeuxD -> {
                        val d1 = LinkedHashMap<String, Any?>()
                        for (i in forme.cles1.indices) {
                            val d2 = LinkedHashMap<String, Any?>()
                            for (j in forme.cles2.indices) d2[forme.cles2[j]] = normaliserValeur(valsJson.getDouble(forme.cols[i][j]), forme.sorte)
                            d1[forme.cles1[i]] = d2
                        }
                        sol[nom] = d1
                    }
                }
            }
            sol
        }
        return mapOf(
            "statut" to statut,
            "objectif" to objectif,
            "ecart" to ecart,
            "duree" to duree,
            "solution" to solution
        )
    }

    suspend fun optimiser(
        sens: String,
        delai: Double? = null,
        ligne: Int,
        construire: (OptimContexteHumalis) -> Unit
    ): Map<String, Any?> {
        val ctx = OptimContexteHumalis(sens, ligne)
        construire(ctx)
        val d = delai ?: 30.0
        if (!d.isFinite() || d <= 0.0) {
            throw IllegalStateException("le délai d'optimisation doit être un nombre strictement positif (ligne $ligne).")
        }
        val delaiBorne = minOf(d, 60.0)
        return withContext(Dispatchers.Default) {
            executerModele(ctx, delaiBorne)
        }
    }

    private fun validerCheminModele(chemin: String, ligne: Int): String {
        if (chemin.isEmpty() || chemin.contains('\u0000')) {
            throw IllegalStateException("chemin de fichier modèle invalide (ligne $ligne).")
        }
        if (chemin.startsWith("/") || chemin.startsWith("\\") || chemin.contains("://")) {
            throw IllegalStateException("« resoudre fichier modele » n'accepte qu'un chemin relatif au projet (ligne $ligne).")
        }
        val segments = chemin.split('/', '\\')
        if (segments.contains("..")) {
            throw IllegalStateException("« resoudre fichier modele » interdit de remonter hors du projet avec « .. » (ligne $ligne).")
        }
        val min = chemin.lowercase()
        if (!min.endsWith(".lp") && !min.endsWith(".mps")) {
            throw IllegalStateException("« resoudre fichier modele » n'accepte que les fichiers .lp ou .mps (ligne $ligne).")
        }
        return chemin
    }

    suspend fun resoudreFichierModele(chemin: String, delai: Double? = null, ligne: Int): Map<String, Any?> {
        val propre = validerCheminModele(chemin, ligne)
        val d = minOf(maxOf(delai ?: 30.0, 0.001), 60.0)
        return withContext(Dispatchers.Default) {
            val brut = nativeResoudreFichierModele(propre, d, TAILLE_MAX_FICHIER)
            val obj = JSONObject(brut)
            if (obj.has("erreur")) {
                throw IllegalStateException(obj.optString("erreur", "échec de la lecture du fichier modèle HiGHS."))
            }
            val valsJson = if (obj.isNull("valeurs")) null else obj.optJSONArray("valeurs")
            val nomsJson = if (obj.isNull("noms")) null else obj.optJSONArray("noms")
            val vars: Map<String, Double>? = if (valsJson == null) null else {
                val map = LinkedHashMap<String, Double>()
                for (i in 0 until valsJson.length()) {
                    val nom = if (nomsJson != null && i < nomsJson.length()) nomsJson.getString(i) else "x$i"
                    val v = valsJson.getDouble(i)
                    map[nom] = if (v == 0.0) 0.0 else v
                }
                map
            }
            mapOf(
                "statut" to obj.getString("statut"),
                "objectif" to (if (obj.isNull("objectif")) null else obj.getDouble("objectif")),
                "ecart" to obj.optDouble("ecart", 0.0),
                "duree" to obj.optDouble("duree", 0.0),
                "variables" to vars
            )
        }
    }

    suspend fun affecter(
        sources: Any?,
        cibles: Any?,
        couts: Any?,
        capacites: Any? = null,
        besoins: Any? = null,
        maximiser: Boolean = false,
        delai: Double? = null,
        ligne: Int
    ): Map<String, Any?> {
        val srcs = OptimContexteHumalis.enListe(sources)
        val cibs = OptimContexteHumalis.enListe(cibles)
        val mat = OptimContexteHumalis.enListe(couts).map { r -> OptimContexteHumalis.enListe(r).map { OptimContexteHumalis.enNombre(it) } }
        val caps = if (capacites == null) emptyList() else OptimContexteHumalis.enListe(capacites).map { OptimContexteHumalis.enNombre(it) }
        val bes = if (besoins == null) emptyList() else OptimContexteHumalis.enListe(besoins).map { OptimContexteHumalis.enNombre(it) }

        if (srcs.isEmpty() || cibs.isEmpty()) {
            return mapOf(
                "statut" to "impossible",
                "cout_total" to null,
                "coutTotal" to null,
                "objectif" to null,
                "duree" to 0.0,
                "affectations" to emptyList<Any>()
            )
        }
        val ctx = OptimContexteHumalis(if (maximiser) "maximiser" else "minimiser", ligne)
        ctx.declarer("x", "booleen", srcs, cibs)
        val obj = HashMap<Int, Double>()
        for (i in srcs.indices) {
            for (j in cibs.indices) {
                val c = if (i < mat.size && j < mat[i].size) mat[i][j] else 0.0
                ctx.terme(obj, "x", c, rang1 = i, rang2 = j, l = ligne)
            }
        }
        ctx.definirObjectif(obj, 0.0)
        for (i in srcs.indices) {
            val lTerms = HashMap<Int, Double>()
            for (j in cibs.indices) ctx.terme(lTerms, "x", 1.0, rang1 = i, rang2 = j, l = ligne)
            val cap = if (i < caps.size && caps[i].isFinite()) caps[i] else 1.0
            ctx.ajouterContrainte(lTerms, "<=", cap, ligne)
        }
        for (j in cibs.indices) {
            val cTerms = HashMap<Int, Double>()
            for (i in srcs.indices) ctx.terme(cTerms, "x", 1.0, rang1 = i, rang2 = j, l = ligne)
            val b = if (j < bes.size && bes[j].isFinite()) bes[j] else 1.0
            ctx.ajouterContrainte(cTerms, "=", b, ligne)
        }
        val d = minOf(maxOf(delai ?: 30.0, 0.001), 60.0)
        val res = withContext(Dispatchers.Default) { executerModele(ctx, d) }
        val affectations = mutableListOf<Map<String, Any?>>()
        val sol = res["solution"] as? Map<*, *>
        val xMap = sol?.get("x") as? Map<*, *>
        if (xMap != null) {
            for (i in srcs.indices) {
                val c1 = OptimContexteHumalis.cleDe(srcs[i], i)
                val row = xMap[c1] as? Map<*, *> ?: continue
                for (j in cibs.indices) {
                    val c2 = OptimContexteHumalis.cleDe(cibs[j], j)
                    if (row[c2] == true) {
                        val c = if (i < mat.size && j < mat[i].size) mat[i][j] else 0.0
                        affectations.add(mapOf("source" to c1, "cible" to c2, "cout" to c))
                    }
                }
            }
        }
        return mapOf(
            "statut" to res["statut"],
            "cout_total" to res["objectif"],
            "coutTotal" to res["objectif"],
            "objectif" to res["objectif"],
            "duree" to res["duree"],
            "affectations" to affectations
        )
    }
}
`;

// ─── Génération d'expressions Kotlin pour les opérations d'optimisation ──

export interface ContexteGenOptimKotlin {
  x: (v: Valeur) => string;
  avecLocales: <T>(noms: { nom: string; code: string }[], f: () => T) => T;
}

let compteurKtOptim = 0;
const tmpKt = (p: string) => `_ho_${p}_${++compteurKtOptim}`;

function exprLinKotlin(
  expr: ExprLineaireRI,
  echelle: string,
  termesVar: string,
  constVar: string,
  rangs: ReadonlyMap<string, string>,
  ctx: ContexteGenOptimKotlin,
): string {
  switch (expr.genre) {
    case 'constante':
      return `${constVar} += (${echelle}) * OptimContexteHumalis.enNombre(${ctx.x(expr.valeur)})`;
    case 'decision': {
      const idx1 = expr.index1 ? ctx.x(expr.index1) : 'null';
      const idx2 = expr.index2 ? ctx.x(expr.index2) : 'null';
      const r1 = expr.index1?.type === 'variable' ? (rangs.get(expr.index1.nom) ?? 'null') : 'null';
      const r2 = expr.index2?.type === 'variable' ? (rangs.get(expr.index2.nom) ?? 'null') : 'null';
      return `_ctx.terme(${termesVar}, ${chaineKotlin(expr.nom)}, ${echelle}, ${idx1}, ${r1}, ${idx2}, ${r2}, ${expr.ligne})`;
    }
    case 'oppose':
      return exprLinKotlin(expr.valeur, `-(${echelle})`, termesVar, constVar, rangs, ctx);
    case 'somme': {
      const g = exprLinKotlin(expr.gauche, echelle, termesVar, constVar, rangs, ctx);
      const d = exprLinKotlin(expr.droite, expr.operateur === '+' ? echelle : `-(${echelle})`, termesVar, constVar, rangs, ctx);
      return `${g}\n${d}`;
    }
    case 'echelle': {
      const f = tmpKt('f');
      const corps = exprLinKotlin(expr.cible, f, termesVar, constVar, rangs, ctx);
      return `run { val ${f} = (${echelle}) * OptimContexteHumalis.enNombre(${ctx.x(expr.facteur)}); if (${f} != 0.0) { ${corps} } }`;
    }
    case 'division': {
      const div = tmpKt('div');
      const f = tmpKt('f');
      const corps = exprLinKotlin(expr.cible, f, termesVar, constVar, rangs, ctx);
      return `run { val ${div} = OptimContexteHumalis.enNombre(${ctx.x(expr.diviseur)}); if (${div} == 0.0) throw IllegalStateException("division par zéro dans « optimiser : » (ligne ${expr.ligne})."); val ${f} = (${echelle}) / ${div}; if (${f} != 0.0) { ${corps} } }`;
    }
    case 'sommeBoucle': {
      const vKt = nomKotlin(expr.variable);
      if (expr.liste) {
        const lVar = tmpKt('l');
        const iVar = tmpKt('i');
        const listeCode = ctx.x(expr.liste);
        const sousRangs = new Map(rangs);
        sousRangs.set(expr.variable, iVar);
        const corps = ctx.avecLocales([{ nom: expr.variable, code: vKt }], () =>
          exprLinKotlin(expr.corps, echelle, termesVar, constVar, sousRangs, ctx),
        );
        return `run { val ${lVar} = OptimContexteHumalis.enListe(${listeCode}); for ((${iVar}, ${vKt}) in ${lVar}.withIndex()) { ${corps} } }`;
      }
      const deb = tmpKt('deb');
      const fin = tmpKt('fin');
      const debCode = ctx.x(expr.debut!);
      const finCode = ctx.x(expr.fin!);
      const sousRangs = new Map(rangs);
      sousRangs.delete(expr.variable);
      const corps = ctx.avecLocales([{ nom: expr.variable, code: `${vKt}.toDouble()` }], () =>
        exprLinKotlin(expr.corps, echelle, termesVar, constVar, sousRangs, ctx),
      );
      return `run { val ${deb} = OptimContexteHumalis.enNombre(${debCode}).toInt(); val ${fin} = OptimContexteHumalis.enNombre(${finCode}).toInt(); for (${vKt} in ${deb}..${fin}) { ${corps} } }`;
    }
  }
}

function contrainteKotlin(c: ContrainteOptimRI, rangs: ReadonlyMap<string, string>, ctx: ContexteGenOptimKotlin): string {
  if (c.genre === 'boucle') {
    const vKt = nomKotlin(c.variable);
    if (c.liste) {
      const lVar = tmpKt('cl');
      const iVar = tmpKt('ci');
      const listeCode = ctx.x(c.liste);
      const sousRangs = new Map(rangs);
      sousRangs.set(c.variable, iVar);
      const corps = ctx.avecLocales([{ nom: c.variable, code: vKt }], () =>
        c.corps.map((s) => contrainteKotlin(s, sousRangs, ctx)).join('\n'),
      );
      return `run { val ${lVar} = OptimContexteHumalis.enListe(${listeCode}); for ((${iVar}, ${vKt}) in ${lVar}.withIndex()) { ${corps} } }`;
    }
    const deb = tmpKt('cdeb');
    const fin = tmpKt('cfin');
    const debCode = ctx.x(c.debut!);
    const finCode = ctx.x(c.fin!);
    const sousRangs = new Map(rangs);
    sousRangs.delete(c.variable);
    const corps = ctx.avecLocales([{ nom: c.variable, code: `${vKt}.toDouble()` }], () =>
      c.corps.map((s) => contrainteKotlin(s, sousRangs, ctx)).join('\n'),
    );
    return `run { val ${deb} = OptimContexteHumalis.enNombre(${debCode}).toInt(); val ${fin} = OptimContexteHumalis.enNombre(${finCode}).toInt(); for (${vKt} in ${deb}..${fin}) { ${corps} } }`;
  }
  if (c.genre !== 'lineaire') {
    return `throw IllegalStateException("cette contrainte combinatoire OR-Tools n'est pas disponible sur Android (ligne ${c.ligne}).")`;
  }
  const tVar = tmpKt('t');
  const kVar = tmpKt('k');
  const g = exprLinKotlin(c.gauche, '1.0', tVar, kVar, rangs, ctx);
  const d = exprLinKotlin(c.droite, '-1.0', tVar, kVar, rangs, ctx);
  return `run { val ${tVar} = HashMap<Int, Double>(); var ${kVar} = 0.0; ${g}; ${d}; _ctx.ajouterContrainte(${tVar}, ${chaineKotlin(c.operateur)}, -${kVar}, ${c.ligne}) }`;
}

export function optimiserKotlin(v: ValeurOptimRI, ctx: ContexteGenOptimKotlin): string {
  const lignes: string[] = [];
  for (const d of v.decisions) {
    const l1 = d.index1 ? ctx.x(d.index1.liste) : 'null';
    const l2 = d.index2 ? ctx.x(d.index2.liste) : 'null';
    const locales: { nom: string; code: string }[] = [];
    if (d.index1) locales.push({ nom: d.index1.variable, code: '_i1' });
    if (d.index2) locales.push({ nom: d.index2.variable, code: '_i2' });
    const minFn = d.min ? `{ _i1, _i2 -> OptimContexteHumalis.enNombre(${ctx.avecLocales(locales, () => ctx.x(d.min!))}) }` : 'null';
    const maxFn = d.max ? `{ _i1, _i2 -> OptimContexteHumalis.enNombre(${ctx.avecLocales(locales, () => ctx.x(d.max!))}) }` : 'null';
    lignes.push(`_ctx.declarer(${chaineKotlin(d.nom)}, ${chaineKotlin(d.sorte)}, ${l1}, ${l2}, ${minFn}, ${maxFn})`);
  }
  if (v.objectif) {
    const tVar = tmpKt('ot');
    const kVar = tmpKt('ok');
    const corps = exprLinKotlin(v.objectif.expression, '1.0', tVar, kVar, new Map(), ctx);
    lignes.push(`run { val ${tVar} = HashMap<Int, Double>(); var ${kVar} = 0.0; ${corps}; _ctx.definirObjectif(${tVar}, ${kVar}) }`);
  }
  for (const c of v.contraintes) {
    lignes.push(contrainteKotlin(c, new Map(), ctx));
  }
  const sens = v.objectif ? v.objectif.sens : 'aucun';
  const delai = v.delai ? `OptimContexteHumalis.enNombre(${ctx.x(v.delai)})` : 'null';
  return `OptimHumalis.optimiser(${chaineKotlin(sens)}, ${delai}, ${v.ligne}) { _ctx -> ${lignes.join('; ')} }`;
}

export function fichierModeleKotlin(v: ValeurFichierModeleRI, ctx: ContexteGenOptimKotlin): string {
  const delai = v.delai ? `OptimContexteHumalis.enNombre(${ctx.x(v.delai)})` : 'null';
  return `OptimHumalis.resoudreFichierModele(${chaineKotlin(v.chemin)}, ${delai}, ${v.ligne})`;
}

export function affecterKotlin(v: ValeurAffecterRI, ctx: ContexteGenOptimKotlin): string {
  const cout = v.cout ? ctx.x(v.cout) : 'null';
  const delai = v.delai ? `OptimContexteHumalis.enNombre(${ctx.x(v.delai)})` : 'null';
  return `OptimHumalis.affecter(${ctx.x(v.sources)}, ${ctx.x(v.cibles)}, ${cout}, null, null, ${v.objectif === 'maximiser' ? 'true' : 'false'}, ${delai}, ${v.ligne})`;
}
