/**
 * Paquets natifs précompilés épinglés pour l'IA sur l'appareil (IA5 suites, P3) :
 * - llama.cpp b10400 (licence MIT, https://github.com/ggml-org/llama.cpp) :
 *   - Apple : XCFramework officiel (ios-arm64, ios-arm64_x86_64-simulator, macos-arm64_x86_64), version et SHA-256 fixés ;
 *   - Android : bibliothèques précompilées arm64-v8a officielles + en-têtes b10400, version et SHA-256 fixés ;
 * - ONNX Runtime 1.32.0 (licence MIT, https://github.com/microsoft/onnxruntime) :
 *   - Apple : XCFramework officiel Microsoft avec fournisseur CoreML (NuGet Microsoft.ML.OnnxRuntime), version et SHA-256 fixés ;
 *   - Android : AAR officiel Maven Central `com.microsoft.onnxruntime:onnxruntime-android:1.32.0`, version et SHA-256 fixés.
 *
 * Chaque archive est téléchargée une seule fois dans le cache Humalis (HUMALIS_CACHE ou ~/Library/Caches/humalis),
 * vérifiée par son empreinte SHA-256, puis liée au projet produit uniquement si le programme déclare un modèle .gguf ou .onnx.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { join } from 'node:path';
import type { Application } from '../../ri/types.js';
import { copierFramework, frameworkAbime } from './copie-frameworks.js';
import { REFUS_REPONSE_ONNX_LONGUE, REFUS_REPONSE_ONNX_NULLE } from './ia-appareil.js';
import { TEXTE_JNI_CPP } from './jni-texte.js';

/** llama.cpp b10400 (licence MIT) : dernière version officielle incluant la tranche simulateur iOS dans son XCFramework. */
export const VERSION_LLAMA_CPP = 'b10400';
export const ADRESSE_LLAMA_APPLE = `https://github.com/ggml-org/llama.cpp/releases/download/${VERSION_LLAMA_CPP}/llama-${VERSION_LLAMA_CPP}-xcframework.zip`;
export const EMPREINTE_LLAMA_APPLE = 'ba83d0e9893c76bac0d001aa3e67bb4ca0aedf1e3dec53a1afa97291818bc69b';

export const ADRESSE_LLAMA_ANDROID = `https://github.com/ggml-org/llama.cpp/releases/download/${VERSION_LLAMA_CPP}/llama-${VERSION_LLAMA_CPP}-bin-android-arm64.tar.gz`;
export const EMPREINTE_LLAMA_ANDROID = '2d250fa3cae04c49a1a650b1ece944a2515476704e99384871179b303c145465';

/** En-têtes C officiels de llama.cpp b10400 (licence MIT) pour la couche JNI Android. */
export const ENTETES_LLAMA_ANDROID: readonly { nom: string; adresse: string; sha256: string }[] = [
  { nom: 'llama.h', adresse: `https://raw.githubusercontent.com/ggml-org/llama.cpp/${VERSION_LLAMA_CPP}/include/llama.h`, sha256: '1fbcba4003cfc089fa9681973acb3d9e24e465f32c3506ceb0ec7fa29952bdae' },
  { nom: 'ggml.h', adresse: `https://raw.githubusercontent.com/ggml-org/llama.cpp/${VERSION_LLAMA_CPP}/ggml/include/ggml.h`, sha256: '5dd0551fcd1a3992c1acd31870315b9e7222ed4e71e8b439b60d60d91c7671ac' },
  { nom: 'ggml-alloc.h', adresse: `https://raw.githubusercontent.com/ggml-org/llama.cpp/${VERSION_LLAMA_CPP}/ggml/include/ggml-alloc.h`, sha256: '94e4cd069b9313b2ceb35dacec901981e0bb478d8bb31035b7126be091998c23' },
  { nom: 'ggml-backend.h', adresse: `https://raw.githubusercontent.com/ggml-org/llama.cpp/${VERSION_LLAMA_CPP}/ggml/include/ggml-backend.h`, sha256: '46d84cb998105f871240864fd0f55446939a2fe86c5c281afa63a010fb1f65a2' },
  { nom: 'ggml-cpu.h', adresse: `https://raw.githubusercontent.com/ggml-org/llama.cpp/${VERSION_LLAMA_CPP}/ggml/include/ggml-cpu.h`, sha256: '316279e004cdeb8e6ef78599acb602bf79a8abdf897fed9fd1914808c1518c6e' },
  { nom: 'ggml-opt.h', adresse: `https://raw.githubusercontent.com/ggml-org/llama.cpp/${VERSION_LLAMA_CPP}/ggml/include/ggml-opt.h`, sha256: '3586de1bc8a934b5c72339e2b6937b0641e8f149b512231e666f67de0736eea2' },
  { nom: 'gguf.h', adresse: `https://raw.githubusercontent.com/ggml-org/llama.cpp/${VERSION_LLAMA_CPP}/ggml/include/gguf.h`, sha256: 'e56714aab702e5ce62ee587a409643c08f7e93e8fbb77f48ef7cc85075f96fa4' },
];

/** ONNX Runtime 1.32.0 (licence MIT) : paquet officiel Microsoft (CoreML sur Apple, AAR Maven Central sur Android). */
export const VERSION_ONNX_RUNTIME = '1.32.0';
export const ADRESSE_ONNX_APPLE = `https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/${VERSION_ONNX_RUNTIME}/microsoft.ml.onnxruntime.${VERSION_ONNX_RUNTIME}.nupkg`;
export const EMPREINTE_ONNX_APPLE = 'a9150bc2992cbbb6722070da9910e1ffa989a8bfc67bdd5bb8e745ca755641db';

export const COORDONNEE_ONNX_ANDROID = `com.microsoft.onnxruntime:onnxruntime-android:${VERSION_ONNX_RUNTIME}`;
export const EMPREINTE_ONNX_ANDROID = '8e8dbb412ed4939675a157702f0c1e3621b436a645af7f7244536ac20bfad628';

export function emploieModeleGguf(application: Application): boolean {
  return Boolean(application.iasAppareil?.some((ia) => ia.moteur === 'gguf'));
}

export function emploieModeleOnnx(application: Application): boolean {
  return Boolean(application.iasAppareil?.some((ia) => ia.moteur === 'onnx'));
}

export function emploieIaSysteme(application: Application): boolean {
  return Boolean(application.iasAppareil?.some((ia) => ia.moteur === 'systeme'));
}

function dossierCache(): string {
  if (process.env.HUMALIS_CACHE) return process.env.HUMALIS_CACHE;
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Caches', 'humalis');
  if (platform() === 'win32') return join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'humalis');
  return join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'humalis');
}

function empreinteFichier(fichier: string): string {
  return createHash('sha256').update(readFileSync(fichier)).digest('hex');
}

function telechargerEtVerifier(adresse: string, destination: string, shaAttendu: string, libelle: string, dire: (m: string) => void): void {
  if (existsSync(destination) && empreinteFichier(destination) === shaAttendu) return;
  mkdirSync(join(destination, '..'), { recursive: true });
  dire(`Téléchargement de ${libelle}, une seule fois…`);
  try {
    execFileSync('curl', ['-sSfL', '-o', destination, adresse], { stdio: ['ignore', 'ignore', 'pipe'] });
  } catch {
    rmSync(destination, { force: true });
    throw new Error(`${libelle} n'a pas pu être téléchargé depuis ${adresse} : vérifiez la connexion, puis recompilez.`);
  }
  if (empreinteFichier(destination) !== shaAttendu) {
    rmSync(destination, { force: true });
    throw new Error(`l'archive de ${libelle} téléchargée n'a pas l'empreinte SHA-256 attendue : elle a été écartée.`);
  }
}

/** Télécharge (si absent), vérifie par SHA-256 et extrait `llama.xcframework` pour Apple. Retourne son chemin local. */
export function preparerLlamaApple(dire: (message: string) => void = () => {}): string {
  const parent = join(dossierCache(), 'llama');
  const extrait = join(parent, VERSION_LLAMA_CPP, 'llama.xcframework');
  if (!existsSync(join(extrait, 'Info.plist')) || frameworkAbime(extrait)) {
    const archive = join(parent, `llama-${VERSION_LLAMA_CPP}-xcframework.zip`);
    telechargerEtVerifier(ADRESSE_LLAMA_APPLE, archive, EMPREINTE_LLAMA_APPLE, `llama.cpp ${VERSION_LLAMA_CPP} (XCFramework Apple, licence MIT)`, dire);
    const cible = join(parent, VERSION_LLAMA_CPP);
    mkdirSync(cible, { recursive: true });
    execFileSync('unzip', ['-q', '-o', archive, '-d', cible], { stdio: 'ignore' });
    const source = join(cible, 'build-apple', 'llama.xcframework');
    if (existsSync(source)) {
      copierFramework(source, extrait);
      rmSync(join(cible, 'build-apple'), { recursive: true, force: true });
    }
  }
  return extrait;
}

/** Télécharge (si absent), vérifie par SHA-256 et extrait `onnxruntime.xcframework` (CoreML, MIT) pour Apple. */
export function preparerOnnxApple(dire: (message: string) => void = () => {}): string {
  const parent = join(dossierCache(), 'onnxruntime');
  const extrait = join(parent, VERSION_ONNX_RUNTIME, 'onnxruntime.xcframework');
  if (!existsSync(join(extrait, 'Info.plist'))) {
    const nupkg = join(parent, `microsoft.ml.onnxruntime.${VERSION_ONNX_RUNTIME}.nupkg`);
    telechargerEtVerifier(ADRESSE_ONNX_APPLE, nupkg, EMPREINTE_ONNX_APPLE, `ONNX Runtime ${VERSION_ONNX_RUNTIME} (XCFramework Apple CoreML, licence MIT)`, dire);
    const cible = join(parent, VERSION_ONNX_RUNTIME);
    mkdirSync(cible, { recursive: true });
    execFileSync('unzip', ['-q', '-o', nupkg, 'runtimes/ios/native/onnxruntime.xcframework.zip', 'LICENSE', '-d', cible], { stdio: 'ignore' });
    execFileSync('unzip', ['-q', '-o', join(cible, 'runtimes', 'ios', 'native', 'onnxruntime.xcframework.zip'), '-d', cible], { stdio: 'ignore' });
    rmSync(join(cible, 'runtimes'), { recursive: true, force: true });
  }
  return extrait;
}

/** Télécharge (si absents), vérifie par SHA-256 et prépare les `.so` arm64-v8a + en-têtes officiels llama.cpp pour Android. */
export function preparerLlamaAndroid(dire: (message: string) => void = () => {}): { dossierLibs: string; dossierEntetes: string } {
  const parent = join(dossierCache(), 'llama');
  const dossierLibs = join(parent, VERSION_LLAMA_CPP, 'android-arm64');
  const dossierEntetes = join(parent, VERSION_LLAMA_CPP, 'include');

  if (!existsSync(join(dossierLibs, 'libllama.so'))) {
    const archive = join(parent, `llama-${VERSION_LLAMA_CPP}-bin-android-arm64.tar.gz`);
    telechargerEtVerifier(ADRESSE_LLAMA_ANDROID, archive, EMPREINTE_LLAMA_ANDROID, `llama.cpp ${VERSION_LLAMA_CPP} (Android arm64, licence MIT)`, dire);
    const tmp = join(parent, `${VERSION_LLAMA_CPP}-android-extract`);
    rmSync(tmp, { recursive: true, force: true });
    mkdirSync(tmp, { recursive: true });
    execFileSync('tar', ['-xzf', archive, '-C', tmp], { stdio: 'ignore' });
    mkdirSync(dossierLibs, { recursive: true });
    const sous = join(tmp, `llama-${VERSION_LLAMA_CPP}`);
    for (const nom of readdirSync(sous)) {
      if (nom === 'LICENSE' || /^lib(llama|ggml|ggml-base|ggml-cpu-android_[^/]+)\.so$/.test(nom)) {
        cpSync(join(sous, nom), join(dossierLibs, nom));
      }
    }
    rmSync(tmp, { recursive: true, force: true });
  }

  mkdirSync(dossierEntetes, { recursive: true });
  for (const h of ENTETES_LLAMA_ANDROID) {
    const dest = join(dossierEntetes, h.nom);
    telechargerEtVerifier(h.adresse, dest, h.sha256, `en-tête llama.cpp ${VERSION_LLAMA_CPP}/${h.nom} (licence MIT)`, dire);
  }

  return { dossierLibs, dossierEntetes };
}

/** Installe les binaires précompilés vérifiés dans le projet Apple déjà écrit sur disque. */
export function installerBinairesIaApple(sortie: string, application: Application, dire: (m: string) => void = () => {}): void {
  if (emploieModeleGguf(application)) {
    const src = preparerLlamaApple(dire);
    const dest = join(sortie, 'LlamaHumalis', 'llama.xcframework');
    copierFramework(src, dest);
  }
  if (emploieModeleOnnx(application)) {
    const src = preparerOnnxApple(dire);
    const dest = join(sortie, 'OnnxHumalis', 'onnxruntime.xcframework');
    copierFramework(src, dest);
  }
}

/** Installe les binaires précompilés vérifiés dans le projet Android déjà écrit sur disque. */
export function installerBinairesIaAndroid(sortie: string, application: Application, dire: (m: string) => void = () => {}): void {
  if (!emploieModeleGguf(application)) return;
  const { dossierLibs, dossierEntetes } = preparerLlamaAndroid(dire);
  const jniLibs = join(sortie, 'app', 'src', 'main', 'jniLibs', 'arm64-v8a');
  mkdirSync(jniLibs, { recursive: true });
  for (const nom of readdirSync(dossierLibs)) {
    if (nom.endsWith('.so')) {
      cpSync(join(dossierLibs, nom), join(jniLibs, nom));
    }
  }
  const dossierCpp = existsSync(join(sortie, 'app', 'src', 'main', 'cpp', 'llama', 'CMakeLists.txt'))
    ? join(sortie, 'app', 'src', 'main', 'cpp', 'llama', 'llama_include')
    : join(sortie, 'app', 'src', 'main', 'cpp', 'llama_include');
  mkdirSync(dossierCpp, { recursive: true });
  for (const h of ENTETES_LLAMA_ANDROID) {
    cpSync(join(dossierEntetes, h.nom), join(dossierCpp, h.nom));
  }
}

/** Télécharge (si absent), vérifie par SHA-256 et extrait les en-têtes et binaires Windows (x64/arm64) d'ONNX Runtime 1.32.0 (MIT). */
export function preparerOnnxWindows(dire: (message: string) => void = () => {}): string {
  const parent = join(dossierCache(), 'onnxruntime');
  const extrait = join(parent, `${VERSION_ONNX_RUNTIME}-windows`);
  if (!existsSync(join(extrait, 'include', 'onnxruntime_c_api.h'))) {
    const nupkg = join(parent, `microsoft.ml.onnxruntime.${VERSION_ONNX_RUNTIME}.nupkg`);
    telechargerEtVerifier(ADRESSE_ONNX_APPLE, nupkg, EMPREINTE_ONNX_APPLE, `ONNX Runtime ${VERSION_ONNX_RUNTIME} (Windows x64/arm64, licence MIT)`, dire);
    const tmp = join(parent, `${VERSION_ONNX_RUNTIME}-win-extract`);
    rmSync(tmp, { recursive: true, force: true });
    mkdirSync(tmp, { recursive: true });
    execFileSync('unzip', ['-q', '-o', nupkg, 'build/native/include/*', 'runtimes/win-x64/native/*', 'runtimes/win-arm64/native/*', 'LICENSE', '-d', tmp], { stdio: 'ignore' });
    rmSync(extrait, { recursive: true, force: true });
    mkdirSync(extrait, { recursive: true });
    cpSync(join(tmp, 'build', 'native', 'include'), join(extrait, 'include'), { recursive: true });
    cpSync(join(tmp, 'runtimes', 'win-x64', 'native'), join(extrait, 'win-x64'), { recursive: true });
    cpSync(join(tmp, 'runtimes', 'win-arm64', 'native'), join(extrait, 'win-arm64'), { recursive: true });
    if (existsSync(join(tmp, 'LICENSE'))) cpSync(join(tmp, 'LICENSE'), join(extrait, 'LICENSE'));
    rmSync(tmp, { recursive: true, force: true });
  }
  return extrait;
}

/** Installe les binaires ONNX Runtime Windows vérifiés (x64 et arm64) dans le projet Windows déjà écrit sur disque. */
export function installerBinairesIaWindows(sortie: string, application: Application, dire: (m: string) => void = () => {}): void {
  if (!emploieModeleOnnx(application)) return;
  const src = preparerOnnxWindows(dire);
  const dest = join(sortie, 'natif', 'onnx');
  mkdirSync(dest, { recursive: true });
  for (const sous of ['include', 'win-x64', 'win-arm64']) {
    if (existsSync(join(src, sous))) cpSync(join(src, sous), join(dest, sous), { recursive: true });
  }
  if (existsSync(join(src, 'LICENSE'))) cpSync(join(src, 'LICENSE'), join(dest, 'LICENSE'));
}

// ─── Couche C++ commune sur llama.cpp (Apple + Android) ──────────────────

export const LLAMA_HUMALIS_H = `// Produit par Humalis : moteur GGUF sur llama.cpp ${VERSION_LLAMA_CPP} (licence MIT), partagé entre Apple, Android et Windows.
#pragma once

#if defined(_WIN32) && defined(HUMALIS_LLAMA_EXPORTS)
#define HUMALIS_LLAMA_API __declspec(dllexport)
#else
#define HUMALIS_LLAMA_API
#endif

#ifdef __cplusplus
extern "C" {
#endif

typedef void (*humalis_llama_morceau_cb)(const char *texte_utf8, void *ctx);

/** Initialise les moteurs ggml/llama une fois (sur Android, dossier_backends = nativeLibraryDir ; sur Apple/Windows, NULL). */
HUMALIS_LLAMA_API void humalis_llama_init(const char *dossier_backends);

/**
 * Charge (ou réutilise en cache) un fichier .gguf vérifié et génère la réponse au fil de l'eau.
 * Si grammaire_gbnf est non vide, contraint la génération par grammaire GBNF (comme <donnee>).
 * Retourne 0 en cas de succès, < 0 en cas d'erreur (raison UTF-8 dans erreur_buf).
 */
HUMALIS_LLAMA_API int humalis_llama_generer(
    const char *chemin_modele,
    const char *consigne,
    const char *invite,
    const char *grammaire_gbnf,
    int max_tokens,
    humalis_llama_morceau_cb sur_morceau,
    void *cb_ctx,
    char *erreur_buf,
    int erreur_cap);

/**
 * Comme humalis_llama_generer, pour une conversation entière (agents de l'appareil) : n messages, chacun avec son rôle
 * ("system", "user" ou "assistant"), mis en forme par le gabarit de conversation du modèle.
 */
HUMALIS_LLAMA_API int humalis_llama_generer_tours(
    const char *chemin_modele,
    const char *const *roles,
    const char *const *contenus,
    int n_messages,
    const char *grammaire_gbnf,
    int max_tokens,
    humalis_llama_morceau_cb sur_morceau,
    void *cb_ctx,
    char *erreur_buf,
    int erreur_cap);

#ifdef __cplusplus
}
#endif
`;

export const LLAMA_HUMALIS_CPP = `// Produit par Humalis : exécution GGUF locale via llama.cpp ${VERSION_LLAMA_CPP} (licence MIT).
#include "llama_humalis.h"

#if defined(__APPLE__) && !defined(HUMALIS_LLAMA_LOCAL_HEADERS)
#include <TargetConditionals.h>
#include <llama/llama.h>
#include <llama/ggml-backend.h>
#else
#include "llama.h"
#include "ggml-backend.h"
#endif

#include <algorithm>
#include <cstdio>
#include <cstring>
#include <iterator>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

namespace {

std::mutex g_mutex;
bool g_init = false;
std::string g_chemin_charge;
llama_model *g_modele = nullptr;
llama_context *g_contexte = nullptr;
/** Les textes des jetons de contrôle du modèle chargé (« <|im_start|> », « <|im_end|> »...), du plus long au plus court. */
std::vector<std::string> g_textes_controle;
/** Les premiers octets de ces textes : un octet absent de cette table ne commence aucun jeton de contrôle. */
bool g_premiers_octets[256] = {};

void ecrire_erreur(char *buf, int cap, const char *msg) {
    if (!buf || cap <= 0) return;
    std::snprintf(buf, static_cast<size_t>(cap), "%s", msg ? msg : "Erreur llama.cpp.");
}

/** Retourne le plus grand préfixe UTF-8 complet (ne coupe jamais un caractère multi-octets français). */
size_t longueur_utf8_complete(const std::string &s) {
    size_t n = s.size();
    if (n == 0) return 0;
    size_t i = n;
    while (i > 0 && (static_cast<unsigned char>(s[i - 1]) & 0xC0) == 0x80) {
        --i;
    }
    if (i == 0) return 0;
    unsigned char lead = static_cast<unsigned char>(s[i - 1]);
    size_t attendu = 1;
    if ((lead & 0x80) == 0x00) attendu = 1;
    else if ((lead & 0xE0) == 0xC0) attendu = 2;
    else if ((lead & 0xF0) == 0xE0) attendu = 3;
    else if ((lead & 0xF8) == 0xF0) attendu = 4;
    else return i - 1;
    return (n - (i - 1) >= attendu) ? n : (i - 1);
}

/**
 * Recense les textes des jetons de contrôle du modèle : la conversation mise en forme est découpée avec ses jetons de
 * contrôle (ceux du gabarit), donc le contenu d'un message ne doit en écrire aucun.
 */
void recenser_textes_controle(const llama_vocab *vocab) {
    g_textes_controle.clear();
    const int32_t n = llama_vocab_n_tokens(vocab);
    for (int32_t i = 0; i < n; ++i) {
        if (!(llama_vocab_get_attr(vocab, i) & (LLAMA_TOKEN_ATTR_CONTROL | LLAMA_TOKEN_ATTR_UNKNOWN))) continue;
        const char *texte = llama_vocab_get_text(vocab, i);
        if (texte && texte[0] != '\\0') g_textes_controle.emplace_back(texte);
    }
    std::sort(g_textes_controle.begin(), g_textes_controle.end(), [](const std::string &a, const std::string &b) { return a.size() > b.size() || (a.size() == b.size() && a < b); });
    g_textes_controle.erase(std::unique(g_textes_controle.begin(), g_textes_controle.end()), g_textes_controle.end());
    std::fill(std::begin(g_premiers_octets), std::end(g_premiers_octets), false);
    for (const auto &t : g_textes_controle) g_premiers_octets[static_cast<unsigned char>(t[0])] = true;
}

/**
 * Le contenu d'un message, lu comme du texte : tout texte de jeton de contrôle qu'il écrit est coupé par U+2060 (gluon
 * de mots, invisible) après son premier caractère, ou remplacé par U+FFFD s'il n'a qu'un caractère. Une donnée ne peut
 * donc ni fermer son tour ni ouvrir celui d'un autre rôle. Rend false si une marque subsiste malgré tout.
 */
bool neutraliser(const char *texte, std::string &sortie) {
    const std::string source = texte ? texte : "";
    sortie.clear();
    sortie.reserve(source.size());
    // Un seul passage, de gauche à droite : le plus long texte de contrôle qui commence ici est coupé.
    for (size_t pos = 0; pos < source.size();) {
        const std::string *trouve = nullptr;
        if (g_premiers_octets[static_cast<unsigned char>(source[pos])]) {
            for (const auto &t : g_textes_controle) {
                if (t[0] == source[pos] && source.compare(pos, t.size(), t) == 0) { trouve = &t; break; }
            }
        }
        if (!trouve) {
            sortie += source[pos++];
            continue;
        }
        size_t premier = 1;
        while (premier < trouve->size() && (static_cast<unsigned char>((*trouve)[premier]) & 0xC0) == 0x80) ++premier;
        if (premier >= trouve->size()) {
            sortie += "\\xEF\\xBF\\xBD";
        } else {
            sortie.append(*trouve, 0, premier);
            sortie += "\\xE2\\x81\\xA0";
            sortie.append(*trouve, premier, std::string::npos);
        }
        pos += trouve->size();
    }
    for (const auto &t : g_textes_controle) {
        if (sortie.find(t) != std::string::npos) return false;
    }
    return true;
}

std::string formater_messages(const llama_model *modele, const std::vector<llama_chat_message> &msgs) {
    const char *tmpl = llama_model_chat_template(modele, nullptr);
    if (tmpl && tmpl[0] != '\\0') {
        int32_t besoin = llama_chat_apply_template(tmpl, msgs.data(), msgs.size(), true, nullptr, 0);
        if (besoin > 0) {
            std::string sortie(static_cast<size_t>(besoin) + 1, '\\0');
            int32_t reel = llama_chat_apply_template(tmpl, msgs.data(), msgs.size(), true, sortie.data(), static_cast<int32_t>(sortie.size()));
            if (reel > 0) {
                sortie.resize(static_cast<size_t>(reel));
                return sortie;
            }
        }
    }
    // Repli ChatML standard (Qwen2.5, SmolLM2, etc.) si aucun gabarit n'est embarqué.
    std::string repli;
    for (const auto &m : msgs) {
        repli += "<|im_start|>";
        repli += m.role;
        repli += "\\n";
        repli += m.content;
        repli += "<|im_end|>\\n";
    }
    repli += "<|im_start|>assistant\\n";
    return repli;
}

/** La consigne et la question mises en forme, leur contenu lu comme du texte ; false si l'un ne peut pas l'être. */
bool formater_conversation(const llama_model *modele, const char *consigne, const char *invite, std::string &sortie) {
    std::string consigne_texte, invite_texte;
    if (!neutraliser(consigne, consigne_texte) || !neutraliser(invite, invite_texte)) return false;
    std::vector<llama_chat_message> msgs;
    if (!consigne_texte.empty()) {
        msgs.push_back({"system", consigne_texte.c_str()});
    }
    msgs.push_back({"user", invite_texte.c_str()});
    sortie = formater_messages(modele, msgs);
    return true;
}

const char *const MESSAGE_MARQUES = "Le texte contient des marques réservées au modèle qui ne peuvent pas être lues comme du texte.";

/**
 * Une exception de llama.cpp (son API C en lève : point de code invalide, grammaire sans issue) ou de la mémoire ne
 * sort jamais de l'interface C, où elle arrêterait l'application : elle devient un refus (code -11).
 */
int refuser_exception(char *buf, int cap, const char *quoi) {
    if (buf && cap > 0) std::snprintf(buf, static_cast<size_t>(cap), "llama.cpp a refusé la demande (%s).", (quoi && quoi[0] != '\\0') ? quoi : "erreur inconnue");
    return -11;
}

int executer_invite(const std::string &prompt, const char *grammaire_gbnf, int max_tokens, humalis_llama_morceau_cb sur_morceau, void *cb_ctx, char *erreur_buf, int erreur_cap);
int preparer_modele(const char *chemin_modele, char *erreur_buf, int erreur_cap);

} // namespace

extern "C" void humalis_llama_init(const char *dossier_backends) {
    try {
        std::lock_guard<std::mutex> verrou(g_mutex);
        if (g_init) return;
        if (dossier_backends && dossier_backends[0] != '\\0') {
            ggml_backend_load_all_from_path(dossier_backends);
        } else {
            ggml_backend_load_all();
        }
        llama_backend_init();
        g_init = true;
    } catch (...) {
        // Rien n'est noté initialisé : preparer_modele réessaiera.
    }
}

extern "C" int humalis_llama_generer(
    const char *chemin_modele,
    const char *consigne,
    const char *invite,
    const char *grammaire_gbnf,
    int max_tokens,
    humalis_llama_morceau_cb sur_morceau,
    void *cb_ctx,
    char *erreur_buf,
    int erreur_cap) {
    if (!chemin_modele || chemin_modele[0] == '\\0') {
        ecrire_erreur(erreur_buf, erreur_cap, "Chemin du modèle GGUF manquant.");
        return -1;
    }
    try {
        std::lock_guard<std::mutex> verrou(g_mutex);
        const int pret = preparer_modele(chemin_modele, erreur_buf, erreur_cap);
        if (pret != 0) return pret;
        std::string prompt;
        if (!formater_conversation(g_modele, consigne, invite, prompt)) {
            ecrire_erreur(erreur_buf, erreur_cap, MESSAGE_MARQUES);
            return -10;
        }
        return executer_invite(prompt, grammaire_gbnf, max_tokens, sur_morceau, cb_ctx, erreur_buf, erreur_cap);
    } catch (const std::exception &e) {
        return refuser_exception(erreur_buf, erreur_cap, e.what());
    } catch (...) {
        return refuser_exception(erreur_buf, erreur_cap, nullptr);
    }
}

extern "C" int humalis_llama_generer_tours(
    const char *chemin_modele,
    const char *const *roles,
    const char *const *contenus,
    int n_messages,
    const char *grammaire_gbnf,
    int max_tokens,
    humalis_llama_morceau_cb sur_morceau,
    void *cb_ctx,
    char *erreur_buf,
    int erreur_cap) {
    if (!chemin_modele || chemin_modele[0] == '\\0') {
        ecrire_erreur(erreur_buf, erreur_cap, "Chemin du modèle GGUF manquant.");
        return -1;
    }
    if (!roles || !contenus || n_messages <= 0 || n_messages > 512) {
        ecrire_erreur(erreur_buf, erreur_cap, "Conversation vide ou trop longue.");
        return -9;
    }
    try {
        std::lock_guard<std::mutex> verrou(g_mutex);
        const int pret = preparer_modele(chemin_modele, erreur_buf, erreur_cap);
        if (pret != 0) return pret;
        // Chaque contenu est lu comme du texte (voir neutraliser) ; les messages pointent dans « textes », déjà à sa taille.
        std::vector<std::string> textes(static_cast<size_t>(n_messages));
        std::vector<llama_chat_message> msgs;
        for (int i = 0; i < n_messages; ++i) {
            const char *role = roles[i] ? roles[i] : "user";
            if (std::strcmp(role, "system") != 0 && std::strcmp(role, "user") != 0 && std::strcmp(role, "assistant") != 0) role = "user";
            if (!neutraliser(contenus[i], textes[static_cast<size_t>(i)])) {
                ecrire_erreur(erreur_buf, erreur_cap, MESSAGE_MARQUES);
                return -10;
            }
            msgs.push_back({role, textes[static_cast<size_t>(i)].c_str()});
        }
        return executer_invite(formater_messages(g_modele, msgs), grammaire_gbnf, max_tokens, sur_morceau, cb_ctx, erreur_buf, erreur_cap);
    } catch (const std::exception &e) {
        return refuser_exception(erreur_buf, erreur_cap, e.what());
    } catch (...) {
        return refuser_exception(erreur_buf, erreur_cap, nullptr);
    }
}

namespace {

/** Charge (ou garde en cache) le modèle et son contexte ; appelée sous g_mutex. */
int preparer_modele(const char *chemin_modele, char *erreur_buf, int erreur_cap) {
    if (!g_init) {
        ggml_backend_load_all();
        llama_backend_init();
        g_init = true;
    }

    if (g_chemin_charge != chemin_modele || !g_modele || !g_contexte) {
        if (g_contexte) { llama_free(g_contexte); g_contexte = nullptr; }
        if (g_modele) { llama_model_free(g_modele); g_modele = nullptr; }
        g_chemin_charge.clear();

        llama_model_params mparams = llama_model_default_params();
#if defined(__APPLE__) && !TARGET_OS_SIMULATOR
        mparams.n_gpu_layers = 99;
#else
        mparams.n_gpu_layers = 0;
#endif
        g_modele = llama_model_load_from_file(chemin_modele, mparams);
        if (!g_modele) {
            ecrire_erreur(erreur_buf, erreur_cap, "Impossible de charger le modèle GGUF sur cet appareil.");
            return -2;
        }

        llama_context_params cparams = llama_context_default_params();
        cparams.n_ctx = 4096;
        cparams.n_batch = 512;
        int coeurs = static_cast<int>(std::thread::hardware_concurrency());
        int fils = std::max(2, std::min(4, coeurs > 0 ? coeurs : 4));
        cparams.n_threads = fils;
        cparams.n_threads_batch = fils;

        g_contexte = llama_init_from_model(g_modele, cparams);
        if (!g_contexte) {
            llama_model_free(g_modele);
            g_modele = nullptr;
            ecrire_erreur(erreur_buf, erreur_cap, "Impossible d'initialiser la mémoire de contexte du modèle GGUF.");
            return -3;
        }
        // Le modèle n'est noté chargé qu'une fois ses jetons de contrôle recensés : si le recensement échoue (mémoire),
        // l'appel suivant recharge tout au lieu de garder une liste incomplète.
        recenser_textes_controle(llama_model_get_vocab(g_modele));
        g_chemin_charge = chemin_modele;
    }
    return 0;
}

/** Décode l'invite mise en forme, puis génère au fil de l'eau (avec la grammaire si elle est donnée) ; sous g_mutex. */
int executer_invite(const std::string &prompt, const char *grammaire_gbnf, int max_tokens, humalis_llama_morceau_cb sur_morceau, void *cb_ctx, char *erreur_buf, int erreur_cap) {
    llama_memory_clear(llama_get_memory(g_contexte), true);

    const llama_vocab *vocab = llama_model_get_vocab(g_modele);

    int32_t n_est = -llama_tokenize(vocab, prompt.c_str(), static_cast<int32_t>(prompt.size()), nullptr, 0, true, true);
    if (n_est <= 0) {
        ecrire_erreur(erreur_buf, erreur_cap, "Impossible de découper la question pour ce modèle GGUF.");
        return -4;
    }
    const int limite = (max_tokens > 0 && max_tokens <= 1024) ? max_tokens : 256;
    if (n_est >= static_cast<int32_t>(llama_n_ctx(g_contexte)) - limite - 16) {
        ecrire_erreur(erreur_buf, erreur_cap, "La question dépasse la mémoire de contexte de cet appareil.");
        return -5;
    }

    std::vector<llama_token> tokens(static_cast<size_t>(n_est));
    int32_t n_reel = llama_tokenize(vocab, prompt.c_str(), static_cast<int32_t>(prompt.size()), tokens.data(), n_est, true, true);
    if (n_reel < 0) {
        ecrire_erreur(erreur_buf, erreur_cap, "Erreur lors de la préparation de la question.");
        return -6;
    }
    tokens.resize(static_cast<size_t>(n_reel));

    const int32_t taille_lot = 512;
    for (int32_t debut = 0; debut < n_reel; debut += taille_lot) {
        int32_t nb = std::min(taille_lot, n_reel - debut);
        llama_batch lot = llama_batch_get_one(tokens.data() + debut, nb);
        if (llama_decode(g_contexte, lot) != 0) {
            ecrire_erreur(erreur_buf, erreur_cap, "Erreur lors de l'analyse de la question par llama.cpp.");
            return -7;
        }
    }

    llama_sampler_chain_params sparams = llama_sampler_chain_default_params();
    // Libéré à la sortie, même par une exception (grammaire sans issue, rappel qui lève).
    std::unique_ptr<llama_sampler, void (*)(llama_sampler *)> echantillonneur(llama_sampler_chain_init(sparams), llama_sampler_free);
    const bool avec_grammaire = (grammaire_gbnf && grammaire_gbnf[0] != '\\0');
    if (avec_grammaire) {
        llama_sampler *g = llama_sampler_init_grammar(vocab, grammaire_gbnf, "root");
        if (!g) {
            ecrire_erreur(erreur_buf, erreur_cap, "La grammaire GBNF du schéma est invalide.");
            return -8;
        }
        llama_sampler_chain_add(echantillonneur.get(), g);
        llama_sampler_chain_add(echantillonneur.get(), llama_sampler_init_greedy());
    } else {
        llama_sampler_chain_add(echantillonneur.get(), llama_sampler_init_top_p(0.9f, 1));
        llama_sampler_chain_add(echantillonneur.get(), llama_sampler_init_temp(0.4f));
        llama_sampler_chain_add(echantillonneur.get(), llama_sampler_init_dist(42));
    }

    std::string attente_utf8;
    char piece[256];

    for (int i = 0; i < limite; ++i) {
        llama_token tok = llama_sampler_sample(echantillonneur.get(), g_contexte, -1);
        if (llama_vocab_is_eog(vocab, tok)) break;

        int32_t n = llama_token_to_piece(vocab, tok, piece, static_cast<int32_t>(sizeof(piece)), 0, false);
        if (n > 0) {
            attente_utf8.append(piece, static_cast<size_t>(n));
            size_t pret = longueur_utf8_complete(attente_utf8);
            if (pret > 0 && sur_morceau) {
                std::string tranche = attente_utf8.substr(0, pret);
                attente_utf8.erase(0, pret);
                sur_morceau(tranche.c_str(), cb_ctx);
            }
        }

        llama_batch suivant = llama_batch_get_one(&tok, 1);
        if (llama_decode(g_contexte, suivant) != 0) {
            break;
        }
    }

    if (!attente_utf8.empty() && sur_morceau) {
        sur_morceau(attente_utf8.c_str(), cb_ctx);
    }

    return 0;
}

} // namespace
`;

// ─── Couche C ONNX Runtime CoreML pour Apple ────────────────────────────

export const ONNX_HUMALIS_H = `// Produit par Humalis : moteur ONNX Runtime ${VERSION_ONNX_RUNTIME} (licence MIT) pour Apple et Windows.
#pragma once

#if defined(_WIN32) && defined(HUMALIS_ONNX_EXPORTS)
#define HUMALIS_ONNX_API __declspec(dllexport)
#else
#define HUMALIS_ONNX_API
#endif

#ifdef __cplusplus
extern "C" {
#endif

/**
 * Exécute un modèle .onnx vérifié avec une entrée texte UTF-8 et écrit le texte de sortie dans sortie_buf.
 * Active CoreML sur Apple (repli CPU) et CPU/DirectML sur Windows.
 * Retourne 0 en cas de succès, < 0 sinon (détail dans erreur_buf).
 */
HUMALIS_ONNX_API int humalis_onnx_executer(
    const char *chemin_modele,
    const char *entree_utf8,
    char *sortie_buf,
    int sortie_cap,
    char *erreur_buf,
    int erreur_cap);

#ifdef __cplusplus
}
#endif
`;

export const ONNX_HUMALIS_C = `// Produit par Humalis : exécution ONNX Runtime ${VERSION_ONNX_RUNTIME} (licence MIT, CoreML Apple / Windows).
#include "onnx_humalis.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#if defined(_WIN32)
#include <windows.h>
#include "onnxruntime_c_api.h"
#define HUMALIS_ORT_DISPO 1
#elif defined(__APPLE__) && defined(__has_include) && __has_include(<onnxruntime/onnxruntime_c_api.h>)
#include <onnxruntime/onnxruntime_c_api.h>
#if __has_include(<onnxruntime/coreml_provider_factory.h>)
#include <onnxruntime/coreml_provider_factory.h>
#define HUMALIS_ORT_COREML 1
#endif
#define HUMALIS_ORT_DISPO 1
#endif

#ifdef HUMALIS_ORT_DISPO
// ONNX Runtime 1.32 (macOS, iOS, Android) envoie de la télémétrie à Microsoft (1DS, « OneCollector ») dès qu'un
// environnement est créé ; Windows passe par ETW. Le texte reste sur l'appareil : la télémétrie est coupée avant le
// premier environnement (ORT_DISABLE_TELEMETRY, lu à sa création ; DisableTelemetryEvents seul ne suffit pas).
#if defined(_WIN32)
static INIT_ONCE humalis_ort_une_fois = INIT_ONCE_STATIC_INIT;
static BOOL CALLBACK humalis_ort_sans_telemetrie(PINIT_ONCE une, PVOID p, PVOID *c) {
    (void)une; (void)p; (void)c;
    _putenv_s("ORT_DISABLE_TELEMETRY", "1");
    return TRUE;
}
#define HUMALIS_ORT_COUPER_TELEMETRIE() InitOnceExecuteOnce(&humalis_ort_une_fois, humalis_ort_sans_telemetrie, NULL, NULL)
#else
#include <pthread.h>
static pthread_once_t humalis_ort_une_fois = PTHREAD_ONCE_INIT;
static void humalis_ort_sans_telemetrie(void) { setenv("ORT_DISABLE_TELEMETRY", "1", 1); }
#define HUMALIS_ORT_COUPER_TELEMETRIE() pthread_once(&humalis_ort_une_fois, humalis_ort_sans_telemetrie)
#endif
#endif

static void ecrire_msg(char *buf, int cap, const char *msg) {
    if (!buf || cap <= 0) return;
    snprintf(buf, (size_t)cap, "%s", msg ? msg : "Erreur ONNX Runtime.");
}

#ifdef HUMALIS_ORT_DISPO
#define HUMALIS_CONTRAT_ONNX "Sur l'appareil, Humalis lance un modèle .onnx qui reçoit un seul texte et rend un texte (un classeur de messages, par exemple) ; pour un modèle de langue, prenez un fichier .gguf."

/* 1 si l'entrée (entree = 1) ou la sortie (entree = 0) numéro « indice » est un tenseur de textes, 0 sinon, -1 si illisible. */
static int humalis_onnx_type_est_texte(const OrtApi *api, OrtSession *session, int entree, size_t indice) {
    OrtTypeInfo *info = NULL;
    OrtStatus *st = entree ? api->SessionGetInputTypeInfo(session, indice, &info) : api->SessionGetOutputTypeInfo(session, indice, &info);
    if (st) { api->ReleaseStatus(st); return -1; }
    int resultat = 0;
    const OrtTensorTypeAndShapeInfo *tenseur = NULL;
    st = api->CastTypeInfoToTensorInfo(info, &tenseur);
    if (st) { api->ReleaseStatus(st); resultat = -1; }
    else if (tenseur) {
        ONNXTensorElementDataType type = ONNX_TENSOR_ELEMENT_DATA_TYPE_UNDEFINED;
        st = api->GetTensorElementType(tenseur, &type);
        if (st) { api->ReleaseStatus(st); resultat = -1; }
        else resultat = type == ONNX_TENSOR_ELEMENT_DATA_TYPE_STRING ? 1 : 0;
    }
    api->ReleaseTypeInfo(info);
    return resultat;
}
#endif

int humalis_onnx_executer(
    const char *chemin_modele,
    const char *entree_utf8,
    char *sortie_buf,
    int sortie_cap,
    char *erreur_buf,
    int erreur_cap) {
#ifndef HUMALIS_ORT_DISPO
    (void)chemin_modele; (void)entree_utf8; (void)sortie_buf; (void)sortie_cap;
    ecrire_msg(erreur_buf, erreur_cap, "ONNX Runtime (CoreML) n'est disponible que sur iOS / iPadOS dans cette version.");
    return -1;
#else
    const OrtApi *api = OrtGetApiBase()->GetApi(ORT_API_VERSION);
    if (!api) {
        ecrire_msg(erreur_buf, erreur_cap, "Impossible d'initialiser l'API ONNX Runtime.");
        return -2;
    }
    OrtEnv *env = NULL;
    OrtSessionOptions *opts = NULL;
    OrtSession *session = NULL;
    OrtAllocator *alloc = NULL;
    OrtValue *entree = NULL;
    OrtValue *sortie = NULL;
    char *nom_entree = NULL;
    char *nom_sortie = NULL;
    OrtStatus *st = NULL;
    int code = -3;

    HUMALIS_ORT_COUPER_TELEMETRIE();
    st = api->CreateEnv(ORT_LOGGING_LEVEL_WARNING, "humalis", &env);
    if (st) { ecrire_msg(erreur_buf, erreur_cap, api->GetErrorMessage(st)); api->ReleaseStatus(st); goto fin; }
    st = api->DisableTelemetryEvents(env);
    if (st) api->ReleaseStatus(st);
    st = api->CreateSessionOptions(&opts);
    if (st) { ecrire_msg(erreur_buf, erreur_cap, api->GetErrorMessage(st)); api->ReleaseStatus(st); goto fin; }

#ifdef HUMALIS_ORT_COREML
    // Active CoreML (Neural Engine / GPU) quand disponible ; ignore l'erreur pour garder le repli CPU.
    OrtStatus *stCoreml = OrtSessionOptionsAppendExecutionProvider_CoreML(opts, 0);
    if (stCoreml) api->ReleaseStatus(stCoreml);
#endif

#ifdef _WIN32
    {
        int n_w = MultiByteToWideChar(CP_UTF8, 0, chemin_modele ? chemin_modele : "", -1, NULL, 0);
        wchar_t *chemin_w = (n_w > 0) ? (wchar_t *)malloc((size_t)n_w * sizeof(wchar_t)) : NULL;
        if (!chemin_w) { ecrire_msg(erreur_buf, erreur_cap, "Chemin du modèle ONNX illisible."); goto fin; }
        MultiByteToWideChar(CP_UTF8, 0, chemin_modele, -1, chemin_w, n_w);
        st = api->CreateSession(env, chemin_w, opts, &session);
        free(chemin_w);
    }
#else
    st = api->CreateSession(env, chemin_modele, opts, &session);
#endif
    if (st) {
        // Sur iPhone et iPad, StringNormalizer sans locale précisée cherche « en-US.UTF-8 », absente d'iOS.
        if (strstr(api->GetErrorMessage(st), "Failed to construct locale")) {
            ecrire_msg(erreur_buf, erreur_cap, "Ce modèle ONNX normalise le texte sans préciser sa langue (attribut « locale » de StringNormalizer) : sur cet appareil, ONNX Runtime demande une locale écrite dans le modèle, par exemple « en_US.UTF-8 ». Convertissez de nouveau le modèle avec cette locale.");
        } else {
            ecrire_msg(erreur_buf, erreur_cap, api->GetErrorMessage(st));
        }
        api->ReleaseStatus(st);
        goto fin;
    }
    st = api->GetAllocatorWithDefaultOptions(&alloc);
    if (st) { ecrire_msg(erreur_buf, erreur_cap, api->GetErrorMessage(st)); api->ReleaseStatus(st); goto fin; }
    st = api->SessionGetInputName(session, 0, alloc, &nom_entree);
    if (st) { ecrire_msg(erreur_buf, erreur_cap, api->GetErrorMessage(st)); api->ReleaseStatus(st); goto fin; }
    st = api->SessionGetOutputName(session, 0, alloc, &nom_sortie);
    if (st) { ecrire_msg(erreur_buf, erreur_cap, api->GetErrorMessage(st)); api->ReleaseStatus(st); goto fin; }

    // Un modèle .onnx reçoit un seul texte et rend un texte (un classeur de messages, par exemple) ; un modèle qui
    // attend des jetons (« input_ids », « attention_mask ») est refusé clairement, avant de le lancer.
    {
        size_t nb_entrees = 0;
        st = api->SessionGetInputCount(session, &nb_entrees);
        if (st) { ecrire_msg(erreur_buf, erreur_cap, api->GetErrorMessage(st)); api->ReleaseStatus(st); goto fin; }
        int entree_texte = humalis_onnx_type_est_texte(api, session, 1, 0);
        if (nb_entrees != 1 || entree_texte != 1) {
            char liste[256] = "";
            for (size_t i = 0; i < nb_entrees && i < 6; i++) {
                char *nom = NULL;
                OrtStatus *stn = api->SessionGetInputName(session, i, alloc, &nom);
                if (stn) { api->ReleaseStatus(stn); continue; }
                size_t deja = strlen(liste);
                snprintf(liste + deja, sizeof(liste) - deja, "%s« %s »", deja ? ", " : "", nom);
                (void)api->AllocatorFree(alloc, nom);
            }
            snprintf(erreur_buf, (size_t)erreur_cap,
                "Ce modèle ONNX attend %s au lieu d'un seul texte (un modèle qui attend des jetons a besoin d'un tokeniseur, que Humalis ne fournit pas). %s",
                liste, HUMALIS_CONTRAT_ONNX);
            goto fin;
        }
        if (humalis_onnx_type_est_texte(api, session, 0, 0) != 1) {
            snprintf(erreur_buf, (size_t)erreur_cap, "Ce modèle ONNX ne rend pas de texte (sa première sortie « %s » n'est pas un texte). %s",
                nom_sortie, HUMALIS_CONTRAT_ONNX);
            goto fin;
        }
    }

    {
        int64_t forme[1] = {1};
        const char *donnees[1] = { entree_utf8 ? entree_utf8 : "" };
        st = api->CreateTensorAsOrtValue(alloc, forme, 1, ONNX_TENSOR_ELEMENT_DATA_TYPE_STRING, &entree);
        if (st) { ecrire_msg(erreur_buf, erreur_cap, api->GetErrorMessage(st)); api->ReleaseStatus(st); goto fin; }
        st = api->FillStringTensor(entree, donnees, 1);
        if (st) { ecrire_msg(erreur_buf, erreur_cap, api->GetErrorMessage(st)); api->ReleaseStatus(st); goto fin; }
        const char *noms_in[1] = { nom_entree };
        const char *noms_out[1] = { nom_sortie };
        st = api->Run(session, NULL, noms_in, (const OrtValue *const *)&entree, 1, noms_out, 1, &sortie);
        if (st) { ecrire_msg(erreur_buf, erreur_cap, api->GetErrorMessage(st)); api->ReleaseStatus(st); goto fin; }

        size_t len = 0;
        st = api->GetStringTensorElementLength(sortie, 0, &len);
        if (!st && sortie_buf && sortie_cap > 0 && len > (size_t)(sortie_cap - 1)) {
            ecrire_msg(erreur_buf, erreur_cap, "${REFUS_REPONSE_ONNX_LONGUE}");
        } else if (!st && sortie_buf && sortie_cap > 0) {
            st = api->GetStringTensorElement(sortie, len, 0, sortie_buf);
            if (!st) {
                sortie_buf[len] = '\\0';
                if (memchr(sortie_buf, 0, len)) {
                    sortie_buf[0] = '\\0';
                    ecrire_msg(erreur_buf, erreur_cap, "${REFUS_REPONSE_ONNX_NULLE}");
                } else {
                    code = 0;
                }
            } else {
                ecrire_msg(erreur_buf, erreur_cap, api->GetErrorMessage(st));
                api->ReleaseStatus(st);
            }
        } else {
            if (st) api->ReleaseStatus(st);
            ecrire_msg(erreur_buf, erreur_cap, "Le modèle ONNX n'a pas renvoyé de texte.");
        }
    }

fin:
    if (sortie) api->ReleaseValue(sortie);
    if (entree) api->ReleaseValue(entree);
    if (nom_entree && alloc) (void)api->AllocatorFree(alloc, nom_entree);
    if (nom_sortie && alloc) (void)api->AllocatorFree(alloc, nom_sortie);
    if (session) api->ReleaseSession(session);
    if (opts) api->ReleaseSessionOptions(opts);
    if (env) api->ReleaseEnv(env);
    return code;
#endif
}
`;

// ─── Couche JNI et CMake pour Android (llama.cpp b10400 précompilé) ──────

export const LLAMA_HUMALIS_JNI_CPP = `// Produit par Humalis : pont JNI vers llama.cpp ${VERSION_LLAMA_CPP} (licence MIT) sur Android.
#include <jni.h>
#include "llama_humalis.h"
#include <string>
#include <vector>

${TEXTE_JNI_CPP}
struct ContexteCallbackJni {
    JNIEnv *env;
    jobject callback;
    jmethodID methode;
};

/**
 * Lancée quand le rappel Kotlin a levé : le cœur la rattrape (aucune exception ne sort de son interface C), libère ce
 * qu'il tient et rend un refus. La génération s'arrête donc au morceau qui a levé, sans autre appel JNI.
 */
struct ArretRappelJni {};

static void relayer_morceau_jni(const char *texte_utf8, void *ctx) {
    if (!texte_utf8 || !ctx) return;
    auto *c = static_cast<ContexteCallbackJni *>(ctx);
    jstring js = humalis_chaine_java(c->env, texte_utf8);
    if (js) {
        c->env->CallVoidMethod(c->callback, c->methode, js);
        c->env->DeleteLocalRef(js);
    }
    // Une exception Java en attente (levée par surMorceau, ou mémoire manquante) : plus aucun appel JNI permis.
    if (c->env->ExceptionCheck()) throw ArretRappelJni{};
}

static void jni_init(JNIEnv *env, jclass, jstring jDossier) {
    const HumalisTexteJava dossier = humalis_texte_java(env, jDossier);
    humalis_llama_init(dossier.c());
}

static jstring jni_generer(
    JNIEnv *env,
    jclass,
    jstring jChemin,
    jstring jConsigne,
    jstring jInvite,
    jstring jGrammaire,
    jint maxTokens,
    jobject callback) {
    const HumalisTexteJava chemin = humalis_texte_java(env, jChemin);
    const HumalisTexteJava consigne = humalis_texte_java(env, jConsigne);
    const HumalisTexteJava invite = humalis_texte_java(env, jInvite);
    const HumalisTexteJava grammaire = humalis_texte_java(env, jGrammaire);

    ContexteCallbackJni cbCtx{env, callback, nullptr};
    if (callback) {
        jclass cls = env->GetObjectClass(callback);
        cbCtx.methode = env->GetMethodID(cls, "surMorceau", "(Ljava/lang/String;)V");
        env->DeleteLocalRef(cls);
    }

    char erreur[512] = {0};
    int rc = humalis_llama_generer(
        chemin.c(),
        consigne.c(),
        invite.c(),
        grammaire.c(),
        static_cast<int>(maxTokens),
        cbCtx.methode ? relayer_morceau_jni : nullptr,
        &cbCtx,
        erreur,
        static_cast<int>(sizeof(erreur)));

    // L'exception du rappel remonte telle quelle à Kotlin : rien d'autre n'est appelé tant qu'elle est en attente.
    if (rc == 0 || env->ExceptionCheck()) return nullptr;
    return humalis_chaine_java(env, erreur[0] ? erreur : "Erreur lors de l'exécution du modèle GGUF.");
}

/** Une conversation entière (agents de l'appareil) : rôles et contenus, mis en forme par le gabarit du modèle. */
static jstring jni_generer_tours(
    JNIEnv *env,
    jclass,
    jstring jChemin,
    jobjectArray jRoles,
    jobjectArray jContenus,
    jstring jGrammaire,
    jint maxTokens,
    jobject callback) {
    const jsize n = (jRoles && jContenus) ? env->GetArrayLength(jRoles) : 0;
    if (n <= 0 || n != env->GetArrayLength(jContenus)) return humalis_chaine_java(env, "Conversation vide ou mal formée.");
    const HumalisTexteJava chemin = humalis_texte_java(env, jChemin);
    const HumalisTexteJava grammaire = humalis_texte_java(env, jGrammaire);
    // Chaque texte est copié en UTF-8, puis sa référence locale rendue tout de suite.
    std::vector<HumalisTexteJava> textes;
    textes.reserve(static_cast<size_t>(2 * n));
    for (jsize i = 0; i < n; ++i) {
        for (jobjectArray tableau : {jRoles, jContenus}) {
            auto chaine = static_cast<jstring>(env->GetObjectArrayElement(tableau, i));
            textes.push_back(humalis_texte_java(env, chaine));
            if (chaine) env->DeleteLocalRef(chaine);
        }
    }
    std::vector<const char *> roles;
    std::vector<const char *> contenus;
    for (jsize i = 0; i < n; ++i) {
        roles.push_back(textes[static_cast<size_t>(2 * i)].c());
        contenus.push_back(textes[static_cast<size_t>(2 * i + 1)].c());
    }

    ContexteCallbackJni cbCtx{env, callback, nullptr};
    if (callback) {
        jclass cls = env->GetObjectClass(callback);
        cbCtx.methode = env->GetMethodID(cls, "surMorceau", "(Ljava/lang/String;)V");
        env->DeleteLocalRef(cls);
    }
    char erreur[512] = {0};
    int rc = humalis_llama_generer_tours(
        chemin.c(),
        roles.data(),
        contenus.data(),
        static_cast<int>(n),
        grammaire.c(),
        static_cast<int>(maxTokens),
        cbCtx.methode ? relayer_morceau_jni : nullptr,
        &cbCtx,
        erreur,
        static_cast<int>(sizeof(erreur)));

    // L'exception du rappel remonte telle quelle à Kotlin : rien d'autre n'est appelé tant qu'elle est en attente.
    if (rc == 0 || env->ExceptionCheck()) return nullptr;
    return humalis_chaine_java(env, erreur[0] ? erreur : "Erreur lors de l'exécution du modèle GGUF.");
}

static const JNINativeMethod METHODES[] = {
    {"initialiser", "(Ljava/lang/String;)V", reinterpret_cast<void *>(jni_init)},
    {"generer", "(Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;ILCLASSE_CALLBACK_LLAMA;)Ljava/lang/String;", reinterpret_cast<void *>(jni_generer)},
    {"genererTours", "(Ljava/lang/String;[Ljava/lang/String;[Ljava/lang/String;Ljava/lang/String;ILCLASSE_CALLBACK_LLAMA;)Ljava/lang/String;", reinterpret_cast<void *>(jni_generer_tours)},
};

JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM *vm, void *) {
    JNIEnv *env = nullptr;
    if (vm->GetEnv(reinterpret_cast<void **>(&env), JNI_VERSION_1_6) != JNI_OK || !env) return JNI_ERR;
    jclass cls = env->FindClass("CLASSE_LLAMA_HUMALIS");
    if (!cls) return JNI_ERR;
    if (env->RegisterNatives(cls, METHODES, 3) != 0) return JNI_ERR;
    return JNI_VERSION_1_6;
}
`;

export function cmakeLlamaAndroid(estSousDossier: boolean): string {
  const jniDir = estSousDossier ? '../../jniLibs' : '../jniLibs';
  return `# Produit par Humalis : pont JNI vers llama.cpp ${VERSION_LLAMA_CPP} précompilé (licence MIT, SHA-256 ${EMPREINTE_LLAMA_ANDROID}).
cmake_minimum_required(VERSION 3.22.1)
project(llama_humalis LANGUAGES CXX)

if(ANDROID_ABI STREQUAL "arm64-v8a")
    set(LLAMA_LIBS_DIR "\${CMAKE_CURRENT_SOURCE_DIR}/${jniDir}/arm64-v8a")

    add_library(llama_prebuilt SHARED IMPORTED)
    set_target_properties(llama_prebuilt PROPERTIES IMPORTED_LOCATION "\${LLAMA_LIBS_DIR}/libllama.so")

    add_library(ggml_prebuilt SHARED IMPORTED)
    set_target_properties(ggml_prebuilt PROPERTIES IMPORTED_LOCATION "\${LLAMA_LIBS_DIR}/libggml.so")

    add_library(ggml_base_prebuilt SHARED IMPORTED)
    set_target_properties(ggml_base_prebuilt PROPERTIES IMPORTED_LOCATION "\${LLAMA_LIBS_DIR}/libggml-base.so")

    add_library(llama_humalis SHARED
        llama_humalis.cpp
        llama_humalis_jni.cpp
    )
    target_compile_features(llama_humalis PRIVATE cxx_std_17)
    target_compile_definitions(llama_humalis PRIVATE HUMALIS_LLAMA_LOCAL_HEADERS=1)
    target_include_directories(llama_humalis PRIVATE "\${CMAKE_CURRENT_SOURCE_DIR}" "\${CMAKE_CURRENT_SOURCE_DIR}/llama_include")
    target_link_libraries(llama_humalis PRIVATE llama_prebuilt ggml_prebuilt ggml_base_prebuilt log)
endif()
`;
}
