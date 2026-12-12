/**
 * Revue 4.1.0, seconde passe : les enveloppes de whisper.cpp produites par Humalis, compilées sous AddressSanitizer et
 * UndefinedBehaviorSanitizer contre le framework macOS de whisper.cpp du cache, et appelées avec un vrai modèle
 * (Whisper base q5_1, HUMALIS_MODELES) et l'enregistrement de référence des sources officielles (jfk.wav) :
 * - l'enveloppe C++ commune de la DLL Windows (WHISPER_HUMALIS_WIN_CPP, dans src/cibles/commun) ;
 * - le pont JNI d'Android (WHISPER_HUMALIS_JNI_CPP), avec le faux JNIEnv (faux-jni.h).
 */
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { fichiersWhisperAndroid } from '../../src/cibles/android/parole.js';
import { PUBLICATION_WHISPER_APPLE, VERSION_WHISPER, WHISPER_HUMALIS_WIN_CPP, WHISPER_HUMALIS_WIN_H } from '../../src/cibles/commun/whisper-natif.js';
import { cacheMoteurs, construireBanc, dossierRevue, ecrire, exiger, faute, frameworkMac, jdk, lancer, modele } from './aide-moteurs.js';

const ICI = new URL('.', import.meta.url).pathname;

const BANC = `#include "faux-jni.h"
#include "whisper_humalis.cpp"
#include "whisper_humalis_jni.cpp"
#include <atomic>
#include <cmath>
#include <fstream>
#include <iterator>
#include <limits>
#include <thread>

/* Les échantillons d'un WAV PCM 16 bits mono (le morceau « data »), en flottants comme les rend l'application. */
static std::vector<float> lire_wav(const char *chemin) {
  std::ifstream f(chemin, std::ios::binary);
  std::vector<char> o((std::istreambuf_iterator<char>(f)), std::istreambuf_iterator<char>());
  std::vector<float> e;
  for (size_t i = 12; i + 8 <= o.size();) {
    uint32_t t;
    std::memcpy(&t, &o[i + 4], 4);
    if (std::memcmp(&o[i], "data", 4) == 0) {
      size_t n = std::min<size_t>(t, o.size() - i - 8) / 2;
      for (size_t k = 0; k < n; k++) { int16_t v; std::memcpy(&v, &o[i + 8 + 2 * k], 2); e.push_back(v / 32768.0f); }
      break;
    }
    i += 8 + static_cast<size_t>(t) + (t & 1);
  }
  return e;
}
static bool utf8_valide(const std::string &s) {
  for (size_t i = 0; i < s.size();) {
    unsigned char c = static_cast<unsigned char>(s[i]);
    size_t n = c < 0x80 ? 1 : (c >= 0xC2 && c <= 0xDF) ? 2 : (c >= 0xE0 && c <= 0xEF) ? 3 : (c >= 0xF0 && c <= 0xF4) ? 4 : 0;
    if (n == 0 || i + n > s.size()) return false;
    for (size_t k = 1; k < n; k++) if ((static_cast<unsigned char>(s[i + k]) & 0xC0) != 0x80) return false;
    i += n;
  }
  return true;
}
static std::vector<float> echantillons(const std::string &quoi, const char *wav) {
  std::vector<float> e;
  if (quoi == "vide") return e;
  if (quoi == "un") return {0.1f};
  if (quoi == "nan") return std::vector<float>(16000 * 3, std::numeric_limits<float>::quiet_NaN());
  if (quoi == "inf") return std::vector<float>(16000 * 3, std::numeric_limits<float>::infinity());
  if (quoi == "enorme") return std::vector<float>(16000 * 3, 1e30f);
  e = lire_wav(wav);
  if (quoi == "nan-milieu") for (size_t k = e.size() / 2; k < e.size() / 2 + 100 && k < e.size(); k++) e[k] = std::numeric_limits<float>::quiet_NaN();
  return e;
}

int main(int argc, char **argv) {
  if (argc < 5) return 2;
  const std::string mode = argv[1], quoi = argv[4];
  const char *modele = argv[2], *wav = argv[3];
  const char *langue = argc > 5 ? argv[5] : "fr";
  const int cap = argc > 6 ? std::atoi(argv[6]) : 128 * 1024;
  std::vector<float> e = echantillons(quoi, wav);
  if (mode == "win") {
    std::vector<char> sortie(static_cast<size_t>(cap > 0 ? cap : 1)), erreur(512);
    int rc = humalis_whisper_transcrire(modele, e.empty() ? nullptr : e.data(), static_cast<int>(e.size()), langue, sortie.data(), cap, erreur.data(), 512);
    std::string texte = sortie.data();
    std::printf("rc=%d\\nerreur=%s\\nvalide=%d\\noctets=%zu\\ntexte=%s\\n", rc, erreur.data(), utf8_valide(texte) ? 1 : 0, texte.size(), texte.c_str());
  } else if (mode == "jni") {
    JNIEnv *env = faux_jni_env();
    auto *t = new FauxTableau{2, {}, {}, e, {}};
    jstring r = transcrire(env, nullptr, faux_jni_chaine(modele), reinterpret_cast<jfloatArray>(t), faux_jni_chaine(langue), 4);
    std::printf("rendu=%s\\nfautes JNI=%d\\n", r ? faux_jni_texte(r).c_str() : "(nul)", faux_jni_appels_fautifs);
  } else if (mode == "simultane") {
    /* Quatre fils : deux par l'enveloppe commune, deux par le pont JNI ; un modèle sain et un modèle abîmé (argv[5]). */
    std::atomic<int> ok{0}, refus{0};
    std::vector<std::thread> fils;
    for (int i = 0; i < 4; i++) fils.emplace_back([&, i] {
      const char *m = (i % 2) ? argv[5] : modele;
      if (i < 2) {
        std::vector<char> sortie(4096), erreur(512);
        (humalis_whisper_transcrire(m, e.data(), static_cast<int>(e.size()), "en", sortie.data(), 4096, erreur.data(), 512) == 0 ? ok : refus)++;
      } else {
        JNIEnv *env = faux_jni_env();
        auto *t = new FauxTableau{2, {}, {}, e, {}};
        (transcrire(env, nullptr, faux_jni_chaine(m), reinterpret_cast<jfloatArray>(t), faux_jni_chaine("en"), 2) ? ok : refus)++;
      }
    });
    for (auto &f : fils) f.join();
    std::printf("ok=%d\\nrefus=%d\\n", ok.load(), refus.load());
  } else {
    return 2;
  }
  return 0;
}
`;

let banc = '';
let base = '';
let jfk = '';

function appeler(args: string[], delaiMs = 300_000) {
  const r = lancer(banc, args, { delaiMs });
  const champs: Record<string, string> = {};
  for (const ligne of r.sortie.split('\n')) {
    const i = ligne.indexOf('=');
    if (i > 0) champs[ligne.slice(0, i)] = ligne.slice(i + 1);
  }
  return { ...r, champs };
}

beforeAll(() => {
  base = modele('whisper-cpp/ggml-base-q5_1.bin');
  jfk = exiger(join(cacheMoteurs(), 'whisper', `sources-${VERSION_WHISPER}`, `whisper.cpp-${VERSION_WHISPER}`, 'samples', 'jfk.wav'));
  const JDK = jdk();
  exiger(join(JDK, 'include', 'jni.h'));
  const dossier = dossierRevue('whisper');
  const fw = frameworkMac(join(cacheMoteurs(), 'whisper', PUBLICATION_WHISPER_APPLE, 'whisper.xcframework'), 'whisper', dossier);
  const pont = fichiersWhisperAndroid('org.essai', 'w').get('w/whisper_humalis_jni.cpp')!;
  ecrire(join(dossier, 'whisper_humalis.h'), WHISPER_HUMALIS_WIN_H);
  ecrire(join(dossier, 'whisper_humalis.cpp'), WHISPER_HUMALIS_WIN_CPP);
  ecrire(join(dossier, 'whisper_humalis_jni.cpp'), pont);
  const empreinte = createHash('sha256').update(WHISPER_HUMALIS_WIN_CPP).update(pont).digest('hex');
  ecrire(join(dossier, 'banc.cpp'), `${BANC}// sources ${empreinte}\n`);
  banc = construireBanc(
    dossier,
    'banc-whisper',
    [join(dossier, 'banc.cpp')],
    ['-std=c++17', '-I', ICI, '-I', dossier, '-I', join(fw, 'whisper.framework', 'Headers'), '-I', join(JDK, 'include'), '-I', join(JDK, 'include', 'darwin')],
    ['-F', fw, '-framework', 'whisper', `-Wl,-rpath,${fw}`],
    true,
  );
}, 600_000);

describe('pont JNI de whisper : la transcription passe en UTF-16', () => {
  it('jfk.wav transcrit en français arrive à Kotlin avec ses accents, sans faute JNI', () => {
    const r = appeler(['jni', base, jfk, 'wav', 'fr']);
    expect(faute(r), r.erreurs).toBe('');
    expect(r.champs['fautes JNI']).toBe('0');
    expect(r.champs.rendu).toMatch(/[àâçéèêëîïôûùüÿœ]/);
    expect(r.champs.rendu).not.toContain('�');
  }, 400_000);
});
