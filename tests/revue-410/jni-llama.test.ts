/**
 * Revue 4.1.0, seconde passe : le pont JNI Android de llama.cpp (LLAMA_HUMALIS_JNI_CPP) appelé avec le faux JNIEnv
 * (faux-jni.h : chaînes UTF-16 comme dans ART, contrôle du Modified UTF-8 comme CheckJNI, rappel Kotlin simulé), au-dessus
 * du vrai cœur (LLAMA_HUMALIS_CPP) et du framework macOS de llama.cpp, avec un vrai modèle, sous AddressSanitizer et
 * UndefinedBehaviorSanitizer.
 */
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { LLAMA_HUMALIS_H, LLAMA_HUMALIS_JNI_CPP, VERSION_LLAMA_CPP } from '../../src/cibles/commun/ia-natif.js';
import { coeurSurProcesseur, INTERPOSITIONS_LLAMA } from './aide-llama.js';
import { cacheMoteurs, construireBanc, dossierRevue, ecrire, exiger, faute, frameworkMac, jdk, lancer, modele, injouable } from './aide-moteurs.js';

const INJOUABLE = injouable(true);

const ICI = new URL('.', import.meta.url).pathname;

const BANC = `#include "faux-jni.h"
${INTERPOSITIONS_LLAMA}
#include "llama_humalis_jni.cpp"
#include <cstdio>

static jobjectArray objets(std::vector<std::string> v) {
  auto *t = new FauxTableau{3, {}, {}, {}, {}};
  for (auto &s : v) t->o.push_back(faux_jni_chaine(s));
  return reinterpret_cast<jobjectArray>(t);
}

int main(int argc, char **argv) {
  if (argc < 3) return 2;
  const std::string mode = argv[1];
  JNIEnv *env = faux_jni_env();
  jstring chemin = faux_jni_chaine(argv[2]);
  jobject rappel = reinterpret_cast<jobject>(0x1);
  jstring consigne = faux_jni_chaine("Tu es bref.");
  jstring oui = faux_jni_chaine("root ::= \\"oui\\"");
  /* Une réponse longue et déterministe : la grammaire n'autorise la fin qu'après 2 000 caractères. */
  jstring longue = faux_jni_chaine("root ::= \\"ab\\"{1000}");
  jstring rendu = nullptr;
  if (mode == "sain") {
    rendu = jni_generer(env, nullptr, chemin, consigne, faux_jni_chaine("Réponds oui."), oui, 8, rappel);
  } else if (mode == "coupe") {
    /* La réponse s'arrête après un jeton, au milieu d'un caractère de quatre octets (U+1D11E). */
    rendu = jni_generer(env, nullptr, chemin, consigne, faux_jni_chaine("Écris la clef de sol."), faux_jni_chaine("root ::= \\"\\xf0\\x9d\\x84\\x9e\\xf0\\x9d\\x84\\x9e\\""), 1, rappel);
  } else if (mode == "entree") {
    /* Un emoji (hors du plan de base) et un U+0000 dans la question. */
    rendu = jni_generer(env, nullptr, chemin, consigne, faux_jni_chaine(std::string("Répète : \\xf0\\x9f\\x98\\x80 a\\0b", 19)), oui, 8, rappel);
  } else if (mode == "tours") {
    rendu = jni_generer_tours(env, nullptr, chemin, objets({"system", "user"}), objets({"Tu es bref.", "Réponds oui \\xf0\\x9f\\x98\\x80."}), oui, 8, rappel);
  } else if (mode == "rappel-leve") {
    /* Le rappel Kotlin lève au premier morceau ; sans cela, la réponse fait 64 jetons. */
    faux_jni_lever_au_rappel = 0;
    rendu = jni_generer(env, nullptr, chemin, consigne, faux_jni_chaine("Écris ab."), longue, 64, rappel);
  } else if (mode == "rappel-leve-tours") {
    faux_jni_lever_au_rappel = 0;
    rendu = jni_generer_tours(env, nullptr, chemin, objets({"user"}), objets({"Écris ab."}), longue, 64, rappel);
  } else if (mode == "rappel-sain") {
    rendu = jni_generer(env, nullptr, chemin, consigne, faux_jni_chaine("Écris ab."), longue, 64, rappel);
  } else if (mode == "absent") {
    rendu = jni_generer(env, nullptr, faux_jni_chaine("/nexiste/pas.gguf"), consigne, faux_jni_chaine("Bonjour"), oui, 8, rappel);
  } else {
    return 2;
  }
  std::string tout;
  int remplacements = 0;
  for (auto &m : faux_jni_morceaux) {
    tout += faux_jni_utf8(m);
    for (char16_t c : m) if (c == 0xFFFD) remplacements++;
  }
  std::printf("rendu=%s\\n", rendu ? faux_jni_texte(rendu).c_str() : "(nul)");
  std::printf("exception=%d\\nfautes JNI=%d\\nsurrogates=%d\\nnul_modifie=%d\\ntirages=%d\\n", faux_jni_exception ? 1 : 0, faux_jni_appels_fautifs, g_surrogates, g_nul_modifie, g_tirages);
  std::printf("morceaux=%zu\\nremplacements=%d\\ntexte=%s\\n", faux_jni_morceaux.size(), remplacements, tout.c_str());
  return 0;
}
`;

let banc = '';
let qwen = '';

function appeler(mode: string) {
  const r = lancer(banc, [mode, qwen], { delaiMs: 180_000 });
  const champs: Record<string, string> = {};
  for (const ligne of r.sortie.split('\n')) {
    const i = ligne.indexOf('=');
    if (i > 0) champs[ligne.slice(0, i)] = ligne.slice(i + 1);
  }
  return { ...r, champs };
}

beforeAll(() => {
  if (INJOUABLE) return;
  qwen = modele('qwen2.5-0.5b-instruct-gguf/qwen2.5-0.5b-instruct-q4_k_m.gguf');
  const JDK = jdk();
  exiger(join(JDK, 'include', 'jni.h'));
  const dossier = dossierRevue('jni-llama');
  const fw = frameworkMac(join(cacheMoteurs(), 'llama', VERSION_LLAMA_CPP, 'llama.xcframework'), 'llama', dossier);
  const coeur = coeurSurProcesseur();
  const pont = LLAMA_HUMALIS_JNI_CPP.replaceAll('CLASSE_CALLBACK_LLAMA', 'org/essai/RecepteurMorceauLlama').replaceAll('CLASSE_LLAMA_HUMALIS', 'org/essai/LlamaNatifHumalis');
  ecrire(join(dossier, 'llama_humalis.h'), LLAMA_HUMALIS_H);
  ecrire(join(dossier, 'coeur.cpp'), coeur);
  ecrire(join(dossier, 'llama_humalis_jni.cpp'), pont);
  const empreinte = createHash('sha256').update(coeur).update(pont).update(BANC).digest('hex');
  ecrire(join(dossier, 'banc.cpp'), `${BANC}// sources ${empreinte}\n`);
  banc = construireBanc(
    dossier,
    'banc-jni-llama',
    [join(dossier, 'banc.cpp')],
    ['-std=c++17', '-I', ICI, '-I', dossier, '-I', join(JDK, 'include'), '-I', join(JDK, 'include', 'darwin'), '-F', fw],
    ['-F', fw, '-framework', 'llama', `-Wl,-rpath,${fw}`],
    true,
  );
}, 600_000);

describe.skipIf(INJOUABLE)('pont JNI de llama : les textes passent en UTF-16, jamais en Modified UTF-8', () => {
  it('une réponse coupée au milieu d’un caractère arrive à Kotlin avec U+FFFD, sans faute CheckJNI', () => {
    const r = appeler('coupe');
    expect(faute(r), r.erreurs).toBe('');
    expect(r.champs['fautes JNI'], r.erreurs.split('\n').filter((l) => l.startsWith('FAUTE')).join('\n')).toBe('0');
    expect(r.champs.rendu).toBe('(nul)');
    expect(Number(r.champs.remplacements)).toBeGreaterThanOrEqual(1);
  }, 300_000);

  it('un emoji et un U+0000 de la question arrivent au moteur en UTF-8 (ni surrogates encodés, ni C0 80)', () => {
    const r = appeler('entree');
    expect(faute(r), r.erreurs).toBe('');
    expect(r.champs['fautes JNI']).toBe('0');
    expect(r.champs.surrogates).toBe('0');
    expect(r.champs.nul_modifie).toBe('0');
    expect(r.champs.texte).toBe('oui');
  }, 300_000);

  it('une conversation (genererTours) avec un emoji : UTF-8 au moteur, réponse rendue', () => {
    const r = appeler('tours');
    expect(faute(r), r.erreurs).toBe('');
    expect(r.champs['fautes JNI']).toBe('0');
    expect(r.champs.surrogates).toBe('0');
    expect(r.champs.texte).toBe('oui');
  }, 300_000);

  it('témoins : réponse saine rendue telle quelle ; erreur rendue en français, accents compris', () => {
    const sain = appeler('sain');
    expect(faute(sain), sain.erreurs).toBe('');
    expect(sain.champs['fautes JNI']).toBe('0');
    expect(sain.champs.texte).toBe('oui');
    expect(sain.champs.remplacements).toBe('0');
    const absent = appeler('absent');
    expect(absent.champs['fautes JNI']).toBe('0');
    expect(absent.champs.rendu).toBe('Impossible de charger le modèle GGUF sur cet appareil.');
  }, 300_000);
});

describe.skipIf(INJOUABLE)('pont JNI de llama : un rappel Kotlin qui lève arrête la génération', () => {
  for (const mode of ['rappel-leve', 'rappel-leve-tours']) {
    it(`${mode === 'rappel-leve' ? 'generer' : 'genererTours'} : plus aucun appel JNI ensuite, génération arrêtée, l’exception remonte à Kotlin`, () => {
      const r = appeler(mode);
      expect(faute(r), r.erreurs).toBe('');
      expect(r.champs['fautes JNI'], r.erreurs.split('\n').filter((l) => l.startsWith('FAUTE')).slice(0, 3).join('\n')).toBe('0');
      expect(r.champs.morceaux).toBe('1');
      expect(Number(r.champs.tirages)).toBeLessThanOrEqual(3);
      expect(r.champs.exception).toBe('1');
      expect(r.champs.rendu).toBe('(nul)');
    }, 300_000);
  }

  it('témoin : un rappel qui ne lève pas reçoit toute la réponse', () => {
    const r = appeler('rappel-sain');
    expect(faute(r), r.erreurs).toBe('');
    expect(r.champs['fautes JNI']).toBe('0');
    expect(r.champs.tirages).toBe('64');
    expect(Number(r.champs.morceaux)).toBeGreaterThan(10);
    expect(r.champs.exception).toBe('0');
  }, 300_000);
});
