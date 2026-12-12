/**
 * whisper.cpp (licence MIT, https://github.com/ggml-org/whisper.cpp) pour « transcrire » (IA7) :
 * - Apple : XCFramework officiel `whisper-b5907-xcframework.zip` (ios-arm64, simulateur, macOS…), empreinte fixée ;
 * - Android : sources officielles v1.9.6, empreinte fixée, compilées par le NDK dans le projet produit ;
 * - web et bureau : le WebAssembly construit depuis ces mêmes sources par `scripts/construire-whisper-web.mjs`
 *   (emsdk épinglé), avec le pont `whisper_humalis_web.cpp` ci-dessous. Il est livré dans le paquet de Humalis
 *   (`ressources/whisper-web/`, licence de whisper.cpp comprise) : personne n'a besoin d'emsdk. Le script reconstruit
 *   les mêmes fichiers, aux mêmes empreintes.
 *
 * Apple et Android : téléchargés une fois dans le cache Humalis (HUMALIS_CACHE). Tout est vérifié par son empreinte
 * SHA-256, et ajouté au projet produit seulement si la page transcrit avec un modèle déclaré (`"pour": "transcrire"`
 * dans humalis.modeles.json).
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copierFramework, frameworkAbime } from './copie-frameworks.js';

/** La version de whisper.cpp (sources) et la publication dont vient le XCFramework (le commit juste avant v1.9.6). */
export const VERSION_WHISPER = '1.9.6';
export const PUBLICATION_WHISPER_APPLE = 'b5907';

export const ADRESSE_WHISPER_APPLE = `https://github.com/ggml-org/whisper.cpp/releases/download/${PUBLICATION_WHISPER_APPLE}/whisper-${PUBLICATION_WHISPER_APPLE}-xcframework.zip`;
/** L'empreinte publiée par GitHub pour cette archive. */
export const EMPREINTE_WHISPER_APPLE = '2482ad38f3c8f25a0521d284c9ad3e5838aaa812f57c936f32624b9b7b1bc36c';

/** L'archive des sources du tag v1.9.6 (commit 96ec4d9823e9d0211944172da35f9f29134af990). */
export const ADRESSE_SOURCES_WHISPER = `https://github.com/ggml-org/whisper.cpp/archive/refs/tags/v${VERSION_WHISPER}.tar.gz`;
export const EMPREINTE_SOURCES_WHISPER = '7ab15dc88022d2425ad94dcffd8abbf1b6d7018089b4e48d6b40780738e0b445';

/** La version d'emsdk qui construit le WebAssembly (le résultat en dépend : ses empreintes sont fixées pour elle). */
export const VERSION_EMSDK = '7.0.4';

/** Les fichiers du WebAssembly livré, et leur empreinte (scripts/construire-whisper-web.mjs retombe sur les mêmes). */
export const FICHIERS_WHISPER_WEB: Readonly<Record<string, string>> = {
  'whisper-humalis.js': 'a1b311c0ca92da8f357a89215a93cef1572e9fe053868f8f1e75dc6cdb1acc61',
  'whisper-humalis.wasm': '194aab18e1059c5b0fc0eca79366dd396061eceafe758cbee9753b8e53ffa0fa',
  /** La licence MIT de whisper.cpp et de ggml, recopiée avec le module. */
  LICENSE: '94f29bbed6a22c35b992c5c6ebf0e7c92f13b836b90f36f461c9cf2f0f1d010d',
};

export function dossierCacheHumalis(): string {
  if (process.env.HUMALIS_CACHE) return process.env.HUMALIS_CACHE;
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Caches', 'humalis');
  if (platform() === 'win32') return join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'humalis');
  return join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'humalis');
}

/**
 * Le WebAssembly livré dans le paquet : `ressources/whisper-web/` à la racine de Humalis (le même chemin depuis src/ et
 * depuis dist/, qui ont la même profondeur).
 */
export const dossierWhisperWeb = (): string => fileURLToPath(new URL('../../../ressources/whisper-web/', import.meta.url));

const empreinte = (donnees: Buffer): string => createHash('sha256').update(donnees).digest('hex');

function telechargerEtVerifier(adresse: string, destination: string, shaAttendu: string, libelle: string, dire: (m: string) => void): void {
  if (existsSync(destination) && empreinte(readFileSync(destination)) === shaAttendu) return;
  mkdirSync(join(destination, '..'), { recursive: true });
  dire(`Téléchargement de ${libelle}, une seule fois…`);
  try {
    execFileSync('curl', ['-sSfL', '-o', destination, adresse], { stdio: ['ignore', 'ignore', 'pipe'] });
  } catch {
    rmSync(destination, { force: true });
    throw new Error(`${libelle} n'a pas pu être téléchargé depuis ${adresse} : vérifiez la connexion, puis recompilez.`);
  }
  if (empreinte(readFileSync(destination)) !== shaAttendu) {
    rmSync(destination, { force: true });
    throw new Error(`l'archive de ${libelle} téléchargée n'a pas l'empreinte SHA-256 attendue : elle a été écartée.`);
  }
}

/** Télécharge (si absent), vérifie et extrait `whisper.xcframework`. Rend son chemin. */
export function preparerWhisperApple(dire: (message: string) => void = () => {}): string {
  const parent = join(dossierCacheHumalis(), 'whisper');
  const extrait = join(parent, PUBLICATION_WHISPER_APPLE, 'whisper.xcframework');
  if (!existsSync(join(extrait, 'Info.plist')) || frameworkAbime(extrait)) {
    const archive = join(parent, `whisper-${PUBLICATION_WHISPER_APPLE}-xcframework.zip`);
    telechargerEtVerifier(ADRESSE_WHISPER_APPLE, archive, EMPREINTE_WHISPER_APPLE, `whisper.cpp ${PUBLICATION_WHISPER_APPLE} (XCFramework Apple, licence MIT)`, dire);
    const cible = join(parent, PUBLICATION_WHISPER_APPLE);
    rmSync(cible, { recursive: true, force: true });
    mkdirSync(cible, { recursive: true });
    execFileSync('unzip', ['-q', '-o', archive, '-d', cible], { stdio: 'ignore' });
    copierFramework(join(cible, 'build-apple', 'whisper.xcframework'), extrait);
    rmSync(join(cible, 'build-apple'), { recursive: true, force: true });
  }
  return extrait;
}

/** Télécharge (si absentes), vérifie et extrait les sources de whisper.cpp v1.9.6. Rend leur dossier. */
export function preparerSourcesWhisper(dire: (message: string) => void = () => {}): string {
  const parent = join(dossierCacheHumalis(), 'whisper');
  const dossier = join(parent, `sources-${VERSION_WHISPER}`, `whisper.cpp-${VERSION_WHISPER}`);
  if (!existsSync(join(dossier, 'include', 'whisper.h'))) {
    const archive = join(parent, `whisper.cpp-v${VERSION_WHISPER}.tar.gz`);
    telechargerEtVerifier(ADRESSE_SOURCES_WHISPER, archive, EMPREINTE_SOURCES_WHISPER, `whisper.cpp ${VERSION_WHISPER} (sources, licence MIT)`, dire);
    const cible = join(parent, `sources-${VERSION_WHISPER}`);
    rmSync(cible, { recursive: true, force: true });
    mkdirSync(cible, { recursive: true });
    execFileSync('tar', ['-xzf', archive, '-C', cible], { stdio: 'ignore' });
  }
  return dossier;
}

/** Recopie dans un projet Android ce que CMake compile : whisper.cpp et ggml (sources, en-têtes, CMake, licence). */
export function copierSourcesWhisper(sources: string, destination: string): void {
  rmSync(destination, { recursive: true, force: true });
  mkdirSync(destination, { recursive: true });
  for (const element of ['CMakeLists.txt', 'LICENSE', 'cmake', 'include', 'src', 'ggml']) {
    cpSync(join(sources, element), join(destination, element), { recursive: true });
  }
}

/**
 * Les fichiers du WebAssembly de whisper.cpp, lus dans le cache et vérifiés par leur empreinte. Absents ou faux :
 * une erreur qui dit comment les construire.
 */
export function lireWhisperWeb(dossier = dossierWhisperWeb()): Map<string, Buffer> {
  const fichiers = new Map<string, Buffer>();
  for (const [nom, sha] of Object.entries(FICHIERS_WHISPER_WEB)) {
    const chemin = join(dossier, nom);
    if (!existsSync(chemin)) {
      throw new Error(`« ${nom} » (whisper.cpp en WebAssembly) manque dans le paquet de Humalis (ressources/whisper-web) : réinstallez Humalis.`);
    }
    const donnees = readFileSync(chemin);
    if (empreinte(donnees) !== sha) {
      throw new Error(`« ${nom} » (whisper.cpp en WebAssembly) n'a pas l'empreinte attendue : le fichier est abîmé ou a été remplacé. Réinstallez Humalis.`);
    }
    fichiers.set(nom, donnees);
  }
  return fichiers;
}

/**
 * Le pont entre la page et whisper.cpp, compilé avec ses sources par emsdk : il tourne dans un Web Worker, charge le
 * modèle depuis la mémoire (aucun fichier) et rend le texte reconnu, sans lire la sortie de whisper.cpp.
 */
export const WHISPER_HUMALIS_WEB_CPP = String.raw`// Produit par Humalis : whisper.cpp dans un Web Worker (licence MIT).
#include "whisper.h"

#include <emscripten/bind.h>
#include <emscripten/val.h>

#include <algorithm>
#include <cstdint>
#include <string>
#include <vector>

using emscripten::val;

static whisper_context * contexte = nullptr;

// whisper.cpp et ggml écrivent leur journal sur la sortie d'erreur : la console de la page reste propre.
static void silence(enum ggml_log_level, const char *, void *) {}

// Le modèle ggml, reçu en octets (vérifiés par la page avant l'envoi).
static bool charger(const val & octets) {
    whisper_log_set(silence, nullptr);
    std::vector<uint8_t> donnees = emscripten::convertJSArrayToNumberVector<uint8_t>(octets);
    if (contexte != nullptr) {
        whisper_free(contexte);
        contexte = nullptr;
    }
    whisper_context_params reglages = whisper_context_default_params();
    reglages.use_gpu = false;
    contexte = whisper_init_from_buffer_with_params(donnees.data(), donnees.size(), reglages);
    return contexte != nullptr;
}

// Le son en 16 kHz mono (Float32Array), la langue (« fr ») et le nombre de fils.
static val transcrire(const val & audio, const std::string & langue, int fils) {
    val resultat = val::object();
    if (contexte == nullptr) {
        resultat.set("ok", false);
        resultat.set("message", std::string("aucun modèle chargé"));
        return resultat;
    }
    std::vector<float> echantillons = emscripten::convertJSArrayToNumberVector<float>(audio);
    whisper_full_params parametres = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    parametres.print_realtime = false;
    parametres.print_progress = false;
    parametres.print_timestamps = false;
    parametres.print_special = false;
    parametres.translate = false;
    parametres.no_context = true;
    parametres.language = langue.c_str();
    parametres.n_threads = std::max(1, fils);
    if (whisper_full(contexte, parametres, echantillons.data(), static_cast<int>(echantillons.size())) != 0) {
        resultat.set("ok", false);
        resultat.set("message", std::string("whisper_full a échoué"));
        return resultat;
    }
    std::string texte;
    const int segments = whisper_full_n_segments(contexte);
    for (int i = 0; i < segments; ++i) texte += whisper_full_get_segment_text(contexte, i);
    resultat.set("ok", true);
    resultat.set("texte", texte);
    return resultat;
}

EMSCRIPTEN_BINDINGS(whisper_humalis) {
    emscripten::function("charger", &charger);
    emscripten::function("transcrire", &transcrire);
}
`;

/** En-tête C de l'enveloppe Windows `whisper_humalis.dll` (appelée par P/Invoke depuis C#). */
export const WHISPER_HUMALIS_WIN_H = `// Produit par Humalis : enveloppe C de whisper.cpp ${VERSION_WHISPER} (licence MIT) pour Windows (P/Invoke).
#pragma once

#if defined(_WIN32) && defined(HUMALIS_WHISPER_EXPORTS)
#define HUMALIS_WHISPER_API __declspec(dllexport)
#else
#define HUMALIS_WHISPER_API
#endif

#ifdef __cplusplus
extern "C" {
#endif

/**
 * Transcrit des échantillons audio mono 16 kHz (float32) avec un modèle ggml vérifié.
 * Retourne 0 en cas de succès (texte UTF-8 dans sortie_buf), < 0 sinon (message dans erreur_buf).
 */
HUMALIS_WHISPER_API int humalis_whisper_transcrire(
    const char *chemin_modele,
    const float *echantillons,
    int n_echantillons,
    const char *langue,
    char *sortie_buf,
    int sortie_cap,
    char *erreur_buf,
    int erreur_cap);

#ifdef __cplusplus
}
#endif
`;

/** Implémentation C++ de `whisper_humalis.dll` sur whisper.cpp v1.9.6 (MIT). */
export const WHISPER_HUMALIS_WIN_CPP = `// Produit par Humalis : transcription locale sur Windows par whisper.cpp ${VERSION_WHISPER} (licence MIT).
#include "whisper_humalis.h"
#include "whisper.h"

#include <algorithm>
#include <cstdio>
#include <cstring>
#include <exception>
#include <mutex>
#include <string>
#include <thread>

namespace {

std::mutex g_mutex_whisper;
std::string g_modele_chemin;
whisper_context *g_ctx = nullptr;

void silence_whisper(enum ggml_log_level, const char *, void *) {}

// Copie bornée par la capacité, coupée avant un caractère UTF-8 qui ne tiendrait pas en entier.
void ecrire(char *buf, int cap, const char *msg) {
    if (!buf || cap <= 0) return;
    const char *m = msg ? msg : "";
    size_t n = std::strlen(m);
    if (n > static_cast<size_t>(cap) - 1) {
        n = static_cast<size_t>(cap) - 1;
        while (n > 0 && (static_cast<unsigned char>(m[n]) & 0xC0) == 0x80) --n;
    }
    std::memcpy(buf, m, n);
    buf[n] = '\\0';
}

int transcrire_sans_garde(
    const char *chemin_modele,
    const float *echantillons,
    int n_echantillons,
    const char *langue,
    char *sortie_buf,
    int sortie_cap,
    char *erreur_buf,
    int erreur_cap) {
    if (!chemin_modele || chemin_modele[0] == '\\0') {
        ecrire(erreur_buf, erreur_cap, "Chemin du modèle de transcription manquant.");
        return -1;
    }
    if (!echantillons || n_echantillons <= 0) {
        ecrire(erreur_buf, erreur_cap, "L'enregistrement est vide : il n'y a rien à transcrire.");
        return -2;
    }
    std::lock_guard<std::mutex> verrou(g_mutex_whisper);
    whisper_log_set(silence_whisper, nullptr);
    if (g_modele_chemin != chemin_modele || !g_ctx) {
        if (g_ctx) { whisper_free(g_ctx); g_ctx = nullptr; }
        g_modele_chemin.clear();
        whisper_context_params cparams = whisper_context_default_params();
        cparams.use_gpu = false;
        g_ctx = whisper_init_from_file_with_params(chemin_modele, cparams);
        if (!g_ctx) {
            ecrire(erreur_buf, erreur_cap, "Le modèle de transcription ne peut pas être chargé.");
            return -3;
        }
        g_modele_chemin = chemin_modele;
    }
    whisper_full_params params = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    params.print_progress = false;
    params.print_realtime = false;
    params.print_timestamps = false;
    params.print_special = false;
    params.translate = false;
    params.no_context = true;
    params.language = (langue && langue[0] != '\\0') ? langue : "fr";
    int coeurs = static_cast<int>(std::thread::hardware_concurrency());
    params.n_threads = std::max(1, std::min(8, coeurs > 1 ? coeurs - 1 : 2));
    if (whisper_full(g_ctx, params, echantillons, n_echantillons) != 0) {
        ecrire(erreur_buf, erreur_cap, "La transcription a échoué.");
        return -4;
    }
    std::string texte;
    const int n = whisper_full_n_segments(g_ctx);
    for (int i = 0; i < n; ++i) {
        const char *seg = whisper_full_get_segment_text(g_ctx, i);
        if (seg) texte += seg;
    }
    ecrire(sortie_buf, sortie_cap, texte.c_str());
    return 0;
}

} // namespace

// Aucune exception C++ ne traverse l'interface C : whisper.cpp en lève (modèle tronqué ou abîmé, mémoire épuisée).
// Le contexte, peut-être laissé à moitié, est libéré : l'appel suivant recharge le modèle.
extern "C" int humalis_whisper_transcrire(
    const char *chemin_modele,
    const float *echantillons,
    int n_echantillons,
    const char *langue,
    char *sortie_buf,
    int sortie_cap,
    char *erreur_buf,
    int erreur_cap) {
    try {
        return transcrire_sans_garde(chemin_modele, echantillons, n_echantillons, langue, sortie_buf, sortie_cap, erreur_buf, erreur_cap);
    } catch (const std::exception &e) {
        std::string message = std::string("whisper.cpp a refusé la transcription (") + e.what() + ").";
        ecrire(erreur_buf, erreur_cap, message.c_str());
    } catch (...) {
        ecrire(erreur_buf, erreur_cap, "whisper.cpp a refusé la transcription.");
    }
    try {
        std::lock_guard<std::mutex> verrou(g_mutex_whisper);
        if (g_ctx) { whisper_free(g_ctx); g_ctx = nullptr; }
        g_modele_chemin.clear();
    } catch (...) {
    }
    if (sortie_buf && sortie_cap > 0) sortie_buf[0] = '\\0';
    return -5;
}
`;

/** Fichiers CMake et C++ de `whisper_humalis.dll` dans `natif/whisper/` du projet Windows. */
export function fichiersWhisperWindows(dossier = 'natif/whisper'): Map<string, string> {
  const cmake = `# Produit par Humalis : whisper_humalis.dll sur whisper.cpp ${VERSION_WHISPER} (licence MIT, SHA-256 ${EMPREINTE_SOURCES_WHISPER}).
cmake_minimum_required(VERSION 3.20)
project(whisper_humalis CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_library(whisper_humalis SHARED whisper_humalis.cpp)
target_compile_definitions(whisper_humalis PRIVATE HUMALIS_WHISPER_EXPORTS)
set_target_properties(whisper_humalis PROPERTIES PREFIX "")

if(EXISTS "\${CMAKE_CURRENT_SOURCE_DIR}/whisper.cpp/CMakeLists.txt")
  set(WHISPER_BUILD_TESTS OFF CACHE BOOL "" FORCE)
  set(WHISPER_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
  set(WHISPER_BUILD_SERVER OFF CACHE BOOL "" FORCE)
  set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
  add_subdirectory(whisper.cpp)
  target_include_directories(whisper_humalis PRIVATE whisper.cpp/include whisper.cpp/ggml/include)
  target_link_libraries(whisper_humalis PRIVATE whisper)
elseif(DEFINED ENV{HUMALIS_WHISPER_WIN})
  target_include_directories(whisper_humalis PRIVATE "$ENV{HUMALIS_WHISPER_WIN}/include")
  target_link_libraries(whisper_humalis PRIVATE "$ENV{HUMALIS_WHISPER_WIN}/lib/whisper.lib")
else()
  message(FATAL_ERROR "whisper.cpp ${VERSION_WHISPER} introuvable : compilez avec humalis compile ou définissez HUMALIS_WHISPER_WIN.")
endif()
`;
  return new Map([
    [`${dossier}/CMakeLists.txt`, cmake],
    [`${dossier}/whisper_humalis.h`, WHISPER_HUMALIS_WIN_H],
    [`${dossier}/whisper_humalis.cpp`, WHISPER_HUMALIS_WIN_CPP],
  ]);
}

export function licencesTiercesWhisperWindows(): string {
  return `## whisper.cpp (${VERSION_WHISPER})
- Licence : MIT (https://github.com/ggml-org/whisper.cpp)
- Empreinte SHA-256 des sources officielles : \`${EMPREINTE_SOURCES_WHISPER}\`
- Usage : transcription vocale sur l'appareil via \`whisper_humalis.dll\` (P/Invoke).`;
}

/** Recopie les sources officielles vérifiées de whisper.cpp v1.9.6 dans `natif/whisper/whisper.cpp/` du projet Windows. */
export function installerWhisperWindows(sortie: string, dire: (m: string) => void = () => {}): void {
  const sources = preparerSourcesWhisper(dire);
  copierSourcesWhisper(sources, join(sortie, 'natif', 'whisper', 'whisper.cpp'));
}
