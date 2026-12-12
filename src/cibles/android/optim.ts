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
import { chaineKotlin, cleJson, nomKotlin } from './noms.js';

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

/** Une variable du modèle ; une borne absente est nulle. Sorte : 0 nombre, 1 entier, 2 booléen. */
internal class VariableOptim(var basse: Double?, var haute: Double?, val sorte: Int, var cout: Double = 0.0)
internal class ContrainteOptim(val indices: IntArray, val coeffs: DoubleArray, val basse: Double?, val haute: Double?)
internal class ModeleOptim(val sens: String) {
    var constante = 0.0
    val variables = ArrayList<VariableOptim>()
    val contraintes = ArrayList<ContrainteOptim>()
}
internal class ReponseOptim(val statut: String, val objectif: Double?, val ecart: Double, val duree: Double, val valeurs: DoubleArray?, val noms: List<String>) {
    fun enFiche(solution: Map<String, Any?>): Map<String, Any?> =
        mapOf("statut" to statut, "objectif" to objectif, "ecart" to ecart, "duree" to duree, "solution" to solution)
}

/** Les contrôles et les conversions communs à toutes les opérations d'optimisation, les mêmes que sur le web. */
internal object OutilsOptim {
    const val MAX_VARS = 50_000
    const val MAX_ROWS = 100_000
    private const val DELAI_MAX = 60.0

    fun refus(message: String, ligne: Int) = IllegalStateException("$message (ligne $ligne).")

    fun delai(d: Double, ligne: Int): Double {
        if (!d.isFinite() || d <= 0.0) throw refus("le délai de « en au plus … secondes » doit être strictement supérieur à 0", ligne)
        return minOf(d, DELAI_MAX)
    }

    fun liste(v: Any?): List<Any?>? = when (v) {
        is List<*> -> v
        is Array<*> -> v.toList()
        else -> null
    }

    /** L'entier le plus proche, une moitié vers le haut : le même arrondi que sur le web. */
    fun arrondir(v: Double): Double {
        val bas = floor(v)
        return if (v - bas >= 0.5) bas + 1.0 else bas
    }

    fun sansZeroNegatif(v: Double): Double = if (v == 0.0) 0.0 else v

    fun ecrire(v: Double): String = if (floor(v) == v && kotlin.math.abs(v) < 1e15) v.toLong().toString() else v.toString()

    fun egaux(a: Any?, b: Any?): Boolean = when {
        a === b -> true
        a == null || b == null -> false
        a is Number && b is Number -> a.toDouble() == b.toDouble()
        a is List<*> && b is List<*> -> a.size == b.size && a.indices.all { egaux(a[it], b[it]) }
        a is Map<*, *> && b is Map<*, *> -> a.size == b.size && a.all { (cle, v) -> b.containsKey(cle) && egaux(v, b[cle]) }
        else -> a == b
    }

    fun rang(liste: List<Any?>, valeur: Any?): Int = liste.indexOfFirst { egaux(it, valeur) }

    fun libelle(v: Any?): String = when (v) {
        null -> "rien"
        is String -> v
        is Number -> ecrire(v.toDouble())
        is Map<*, *> -> v["nom"] as? String ?: "fiche"
        else -> v.toString()
    }
}

class OptimContexteHumalis(sens: String, private val ligne: Int) {
    companion object {
        /** Le nombre d'une valeur ; ce qui n'en est pas un n'est jamais lu comme 0. */
        fun enNombre(v: Any?): Double = when (v) {
            is Number -> v.toDouble()
            is Boolean -> if (v) 1.0 else 0.0
            is String -> v.toDoubleOrNull() ?: Double.NaN
            else -> Double.NaN
        }

        /** La liste d'une boucle ; ce qui n'est pas une liste est refusé, jamais lu comme une liste vide. */
        fun enListe(v: Any?): List<Any?> = OutilsOptim.liste(v) ?: throw IllegalStateException("l'optimisation attend une liste.")
    }

    private class Decision(val champ: String, val sorte: Int, val liste1: List<Any?>?, val liste2: List<Any?>?, val debut: Int)

    private val decisions = LinkedHashMap<String, Decision>()
    internal val modele = ModeleOptim(sens)

    private fun verifierPlafond(enPlus: Long, l: Int) {
        if (modele.variables.size + enPlus > OutilsOptim.MAX_VARS) throw OutilsOptim.refus("le modèle dépasse le plafond de ${'$'}{OutilsOptim.MAX_VARS} variables autorisé", l)
    }

    /** « choisir … » : une variable, une par élément d'une liste, ou une par paire d'éléments de deux listes. */
    fun declarer(nom: String, champ: String, sorte: String, arite: Int, liste1: Any?, liste2: Any?, borneMin: ((Any?, Any?) -> Double)?, borneMax: ((Any?, Any?) -> Double)?, l: Int) {
        val code = when (sorte) { "booleen" -> 2; "entier" -> 1; else -> 0 }
        val l1 = if (arite >= 1) OutilsOptim.liste(liste1) else null
        val l2 = if (arite == 2) OutilsOptim.liste(liste2) else null
        if ((arite >= 1 && l1 == null) || (arite == 2 && l2 == null)) {
            throw OutilsOptim.refus("« choisir $nom » attend ${'$'}{if (arite == 1) "une liste" else "deux listes"}", l)
        }
        verifierPlafond((l1?.size ?: 1).toLong() * (l2?.size ?: 1), l)
        decisions[nom] = Decision(champ, code, l1, l2, modele.variables.size)
        for (a in l1 ?: listOf(null)) for (b in l2 ?: listOf(null)) {
            val bas = if (code == 2) 0.0 else borneMin?.invoke(a, b)
            val haut = if (code == 2) 1.0 else borneMax?.invoke(a, b)
            if ((bas != null && !bas.isFinite()) || (haut != null && !haut.isFinite())) throw OutilsOptim.refus("borne invalide pour la décision « $nom »", l)
            if (bas != null && haut != null && bas > haut) {
                throw OutilsOptim.refus("les bornes de la décision « $nom » sont inversées (${'$'}{OutilsOptim.ecrire(bas)} > ${'$'}{OutilsOptim.ecrire(haut)})", l)
            }
            modele.variables.add(VariableOptim(bas, haut, code))
        }
    }

    private fun indice(liste: List<Any?>, valeur: Any?, boucle: Pair<List<Any?>, Int>?, nom: String, l: Int): Int {
        // Le rang d'une boucle ne vaut que pour la liste qu'elle parcourt, jamais pour une autre.
        if (boucle != null && boucle.first === liste) return boucle.second
        val rang = OutilsOptim.rang(liste, valeur)
        return if (rang >= 0) rang else throw OutilsOptim.refus("élément introuvable dans l'index de la décision « $nom »", l)
    }

    fun terme(termes: MutableMap<Int, Double>, nom: String, coeff: Double, idx1: Any?, rang1: Pair<List<Any?>, Int>?, idx2: Any?, rang2: Pair<List<Any?>, Int>?, l: Int) {
        if (coeff == 0.0) return
        if (!coeff.isFinite()) throw OutilsOptim.refus("coefficient invalide dans « optimiser : »", l)
        val d = decisions[nom] ?: throw OutilsOptim.refus("décision inconnue « $nom »", l)
        var col = d.debut
        if (d.liste1 != null) {
            val i = indice(d.liste1, idx1, rang1, nom, l)
            col += if (d.liste2 == null) i else i * d.liste2.size + indice(d.liste2, idx2, rang2, nom, l)
        }
        termes[col] = (termes[col] ?: 0.0) + coeff
    }

    fun definirObjectif(termes: Map<Int, Double>, constante: Double) {
        if (!constante.isFinite()) throw OutilsOptim.refus("constante d'objectif invalide dans « optimiser : »", ligne)
        modele.constante = constante
        for ((col, coeff) in termes) modele.variables[col].cout = coeff
    }

    fun ajouterContrainte(termes: Map<Int, Double>, operateur: String, rhs: Double, l: Int) {
        if (modele.contraintes.size >= OutilsOptim.MAX_ROWS) throw OutilsOptim.refus("le modèle dépasse le plafond de ${'$'}{OutilsOptim.MAX_ROWS} contraintes autorisé", l)
        if (!rhs.isFinite()) throw OutilsOptim.refus("constante invalide dans une contrainte", l)
        val tries = termes.entries.filter { it.value != 0.0 }.sortedBy { it.key }
        modele.contraintes.add(ContrainteOptim(
            IntArray(tries.size) { tries[it].key }, DoubleArray(tries.size) { tries[it].value },
            if (operateur == "<=") null else rhs, if (operateur == ">=") null else rhs
        ))
    }

    /** Une valeur, une liste ou une liste de listes par décision, dans l'ordre des listes du programme. */
    internal fun solution(valeurs: DoubleArray?): Map<String, Any?> {
        val sol = LinkedHashMap<String, Any?>()
        for ((nom, d) in decisions) {
            val lire = { k: Int -> valeurs!![d.debut + k].let { if (d.sorte == 2) it >= 0.5 else it } }
            val valeur: Any? = when {
                valeurs == null -> if (d.liste1 == null) null else emptyList<Any?>()
                d.liste1 == null -> lire(0)
                d.liste2 == null -> d.liste1.indices.map(lire)
                else -> d.liste1.indices.map { i -> d.liste2.indices.map { j -> lire(i * d.liste2.size + j) } }
            }
            sol[d.champ] = valeur
            sol[nom] = valeur
        }
        return sol
    }
}

/** Une règle « chaque element de … recoit … » de « affecter … a … : ». */
class RegleAffecter(val liste: Any?, val cote: String, val min: Double?, val max: Double?, val ligne: Int)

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

    /** La réponse du pont natif. « sortes » : celles des variables ; absentes pour un fichier modèle, qui a des noms. */
    private fun lire(brut: String, aObjectif: Boolean, sortes: IntArray?): ReponseOptim {
        val obj = JSONObject(brut)
        if (obj.has("erreur")) throw IllegalStateException(obj.optString("erreur", "échec de l'optimisation HiGHS."))
        val valeurs = if (obj.isNull("valeurs")) null else obj.getJSONArray("valeurs").let { v ->
            DoubleArray(v.length()) { i -> OutilsOptim.sansZeroNegatif(v.getDouble(i).let { if (sortes != null && sortes[i] != 0) OutilsOptim.arrondir(it) else it }) }
        }
        val noms = if (sortes != null || valeurs == null) emptyList() else (if (obj.isNull("noms")) JSONArray() else obj.getJSONArray("noms")).let { n ->
            valeurs.indices.map { i -> n.optString(i, "").ifEmpty { "x${'$'}{i + 1}" } }
        }
        return ReponseOptim(
            obj.getString("statut"),
            if (!aObjectif || obj.isNull("objectif")) null else OutilsOptim.sansZeroNegatif(obj.getDouble("objectif")),
            obj.optDouble("ecart", 0.0), obj.optDouble("duree", 0.0), valeurs, noms
        )
    }

    private suspend fun executer(m: ModeleOptim, delai: Double): ReponseOptim = withContext(Dispatchers.Default) {
        val (v, c) = m.variables to m.contraintes
        val sortes = IntArray(v.size) { v[it].sorte }
        val offsets = IntArray(c.size + 1)
        for (r in c.indices) offsets[r + 1] = offsets[r] + c[r].indices.size
        val indices = IntArray(offsets[c.size])
        val coeffs = DoubleArray(offsets[c.size])
        for (r in c.indices) {
            c[r].indices.copyInto(indices, offsets[r])
            c[r].coeffs.copyInto(coeffs, offsets[r])
        }
        val sens = when (m.sens) { "maximiser" -> -1; "minimiser" -> 1; else -> 0 }
        lire(nativeResoudre(
            sens, m.constante,
            DoubleArray(v.size) { v[it].basse ?: Double.NEGATIVE_INFINITY }, DoubleArray(v.size) { v[it].haute ?: Double.POSITIVE_INFINITY },
            DoubleArray(v.size) { v[it].cout }, sortes, offsets, indices, coeffs,
            DoubleArray(c.size) { c[it].basse ?: Double.NEGATIVE_INFINITY }, DoubleArray(c.size) { c[it].haute ?: Double.POSITIVE_INFINITY }, delai
        ), m.sens != "aucun", sortes)
    }

    suspend fun optimiser(sens: String, delai: Double, ligne: Int, construire: (OptimContexteHumalis) -> Unit): Map<String, Any?> {
        val d = OutilsOptim.delai(delai, ligne)
        val ctx = OptimContexteHumalis(sens, ligne)
        construire(ctx)
        val rep = executer(ctx.modele, d)
        return rep.enFiche(ctx.solution(rep.valeurs))
    }

    suspend fun resoudreFichierModele(chemin: String, delai: Double, ligne: Int): Map<String, Any?> {
        val d = OutilsOptim.delai(delai, ligne)
        if (chemin.isEmpty() || chemin.contains('\u0000') || chemin.contains(':') || chemin[0] == '/' || chemin[0] == '\\' || ".." in chemin.split('/', '\\')) {
            throw OutilsOptim.refus("« resoudre fichier modele » n'accepte qu'un chemin relatif au projet sans « .. »", ligne)
        }
        if (!chemin.endsWith(".lp", ignoreCase = true) && !chemin.endsWith(".mps", ignoreCase = true)) {
            throw OutilsOptim.refus("« resoudre fichier modele » n'accepte que les fichiers .lp ou .mps", ligne)
        }
        val rep = withContext(Dispatchers.Default) { lire(nativeResoudreFichierModele(chemin, d, TAILLE_MAX_FICHIER), true, null) }
        return rep.enFiche(rep.noms.withIndex().associate { (i, nom) -> nom to rep.valeurs!![i] })
    }

    suspend fun affecter(
        sources: Any?, cibles: Any?, cout: Any?, avecCout: Boolean, regles: List<RegleAffecter>,
        interdits: List<Pair<Any?, Any?>>, obliges: List<Pair<Any?, Any?>>, objectif: String?, delai: Double, ligne: Int
    ): Map<String, Any?> {
        val d = OutilsOptim.delai(delai, ligne)
        val srcs = OutilsOptim.liste(sources)
        val cibs = OutilsOptim.liste(cibles)
        if (srcs == null || cibs == null) throw OutilsOptim.refus("« affecter … a … : » attend deux listes", ligne)
        val ns = srcs.size
        val nc = cibs.size
        if (ns.toLong() * nc > OutilsOptim.MAX_VARS) throw OutilsOptim.refus("l'affectation dépasse le plafond de ${'$'}{OutilsOptim.MAX_VARS} variables autorisé", ligne)

        val couts = DoubleArray(ns * nc)
        if (avecCout) {
            val lignes = OutilsOptim.liste(cout)?.map { OutilsOptim.liste(it) }
            if (lignes == null || lignes.size != ns || lignes.any { it == null || it.size != nc }) {
                throw OutilsOptim.refus("la matrice « cout » doit avoir $ns lignes et $nc colonnes", ligne)
            }
            for (i in 0 until ns) for (j in 0 until nc) {
                val v = OptimContexteHumalis.enNombre(lignes[i]!![j])
                if (!v.isFinite()) throw OutilsOptim.refus("coût invalide dans la matrice « cout »", ligne)
                couts[i * nc + j] = v
            }
        }
        fun position(paire: Pair<Any?, Any?>): Int {
            val i = OutilsOptim.rang(srcs, paire.first)
            val j = OutilsOptim.rang(cibs, paire.second)
            if (i < 0) throw OutilsOptim.refus("élément « ${'$'}{OutilsOptim.libelle(paire.first)} » introuvable dans la liste des sources", ligne)
            if (j < 0) throw OutilsOptim.refus("élément « ${'$'}{OutilsOptim.libelle(paire.second)} » introuvable dans la liste des cibles", ligne)
            return i * nc + j
        }
        fun resultat(statut: String, total: Double?, duree: Double, affectations: List<Any?>): Map<String, Any?> =
            mapOf("statut" to statut, "coutTotal" to total, "cout_total" to total, "objectif" to total, "duree" to duree, "affectations" to affectations)

        // Bornées à 0 ou 1 une par une : une paire interdite reste à 0, une paire obligée à 1.
        val modele = ModeleOptim(objectif ?: "aucun")
        for (c in couts) modele.variables.add(VariableOptim(0.0, 1.0, 2, c))
        for (p in interdits) modele.variables[position(p)].haute = 0.0
        for (p in obliges) modele.variables[position(p)].basse = 1.0
        if (modele.variables.any { it.basse!! > it.haute!! }) return resultat("impossible", null, 0.0, emptyList())

        for (regle in regles) {
            val parSource = when {
                regle.cote == "sources" -> true
                regle.cote == "cibles" -> false
                OutilsOptim.egaux(regle.liste, sources) -> true
                OutilsOptim.egaux(regle.liste, cibles) -> false
                else -> throw OutilsOptim.refus("la liste de « chaque element de … recoit » doit être l'une des deux listes de « affecter … a … : »", regle.ligne)
            }
            for (v in listOf(regle.min, regle.max)) if (v != null && !v.isFinite()) throw OutilsOptim.refus("nombre invalide dans « chaque element de … recoit »", regle.ligne)
            for (a in 0 until (if (parSource) ns else nc)) {
                if (modele.contraintes.size >= OutilsOptim.MAX_ROWS) throw OutilsOptim.refus("l'affectation dépasse le plafond de ${'$'}{OutilsOptim.MAX_ROWS} contraintes autorisé", regle.ligne)
                val indices = if (parSource) IntArray(nc) { a * nc + it } else IntArray(ns) { it * nc + a }
                modele.contraintes.add(ContrainteOptim(indices, DoubleArray(indices.size) { 1.0 }, regle.min?.let(OutilsOptim::arrondir), regle.max?.let(OutilsOptim::arrondir)))
            }
        }

        val rep = executer(modele, d)
        val valeurs = rep.valeurs ?: return resultat(rep.statut, null, rep.duree, emptyList())
        val affectations = ArrayList<Any?>()
        var somme = 0.0
        for (i in 0 until ns) for (j in 0 until nc) if (valeurs[i * nc + j] >= 0.5) {
            somme += couts[i * nc + j]
            affectations.add(mapOf("source" to srcs[i], "cible" to cibs[j], "cout" to couts[i * nc + j]))
        }
        return resultat(rep.statut, OutilsOptim.sansZeroNegatif(somme), rep.duree, affectations)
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
        sousRangs.set(expr.variable, `(${lVar} to ${iVar})`);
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
      sousRangs.set(c.variable, `(${lVar} to ${iVar})`);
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

/** Un nombre, ou `null` quand l'option n'est pas écrite. */
const nombreKotlin = (v: Valeur | undefined, ctx: ContexteGenOptimKotlin, defaut = 'null') => (v ? `OptimContexteHumalis.enNombre(${ctx.x(v)})` : defaut);

export function optimiserKotlin(v: ValeurOptimRI, ctx: ContexteGenOptimKotlin): string {
  const lignes: string[] = [];
  for (const d of v.decisions) {
    const l1 = d.index1 ? ctx.x(d.index1.liste) : 'null';
    const l2 = d.index2 ? ctx.x(d.index2.liste) : 'null';
    const locales: { nom: string; code: string }[] = [];
    if (d.index1) locales.push({ nom: d.index1.variable, code: '_i1' });
    if (d.index2) locales.push({ nom: d.index2.variable, code: '_i2' });
    const borne = (b: Valeur | undefined) => (b ? `{ _i1, _i2 -> ${ctx.avecLocales(locales, () => nombreKotlin(b, ctx))} }` : 'null');
    lignes.push(`_ctx.declarer(${chaineKotlin(d.nom)}, ${chaineKotlin(cleJson(d.nom))}, ${chaineKotlin(d.sorte)}, ${d.index2 ? 2 : d.index1 ? 1 : 0}, ${l1}, ${l2}, ${borne(d.min)}, ${borne(d.max)}, ${d.ligne})`);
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
  return `OptimHumalis.optimiser(${chaineKotlin(v.objectif ? v.objectif.sens : 'aucun')}, ${nombreKotlin(v.delai, ctx, '30.0')}, ${v.ligne}) { _ctx -> ${lignes.join('; ')} }`;
}

export function fichierModeleKotlin(v: ValeurFichierModeleRI, ctx: ContexteGenOptimKotlin): string {
  return `OptimHumalis.resoudreFichierModele(${chaineKotlin(v.chemin)}, ${nombreKotlin(v.delai, ctx, '30.0')}, ${v.ligne})`;
}

export function affecterKotlin(v: ValeurAffecterRI, ctx: ContexteGenOptimKotlin): string {
  const paires = (ps: { source: Valeur; cible: Valeur }[]) => `listOf<Pair<Any?, Any?>>(${ps.map((p) => `(${ctx.x(p.source)} to ${ctx.x(p.cible)})`).join(', ')})`;
  const regles = v.regles.map((r) => `RegleAffecter(${ctx.x(r.liste)}, ${chaineKotlin(r.cote)}, ${nombreKotlin(r.min, ctx)}, ${nombreKotlin(r.max, ctx)}, ${r.ligne})`);
  return `OptimHumalis.affecter(${[
    `sources = ${ctx.x(v.sources)}`,
    `cibles = ${ctx.x(v.cibles)}`,
    `cout = ${v.cout ? ctx.x(v.cout) : 'null'}`,
    `avecCout = ${v.cout ? 'true' : 'false'}`,
    `regles = listOf<RegleAffecter>(${regles.join(', ')})`,
    `interdits = ${paires(v.interdits)}`,
    `obliges = ${paires(v.obliges)}`,
    `objectif = ${v.objectif ? chaineKotlin(v.objectif) : 'null'}`,
    `delai = ${nombreKotlin(v.delai, ctx, '30.0')}`,
    `ligne = ${v.ligne}`,
  ].join(', ')})`;
}
