/**
 * Revue 4.1.0 : ce que partagent les bancs du cœur llama (llama-natif) et de son pont JNI (jni-llama).
 */
import { LLAMA_HUMALIS_CPP } from '../../src/cibles/commun/ia-natif.js';

/** Le cœur produit, réglé pour calculer sur le processeur (Metal est refusé dans le bac à sable). */
export function coeurSurProcesseur(): string {
  const gpu = '#if defined(__APPLE__) && !TARGET_OS_SIMULATOR';
  const cpu = '        mparams.n_gpu_layers = 0;\n';
  if (!LLAMA_HUMALIS_CPP.includes(gpu) || !LLAMA_HUMALIS_CPP.includes(cpu)) throw new Error('le réglage des couches GPU du cœur llama a changé : adapter le banc');
  return LLAMA_HUMALIS_CPP.replace(gpu, '#if 0').replace(cpu, `${cpu}        static ggml_backend_dev_t aucun_peripherique[1] = {nullptr};\n        mparams.devices = aucun_peripherique;\n`);
}

/** Les interpositions du banc : mêmes fonctions que le moteur, qui l'appellent et comptent. */
export const INTERPOSITIONS_LLAMA = `#define llama_tokenize banc_llama_tokenize
#define llama_sampler_sample banc_llama_sampler_sample
#include "coeur.cpp"
#undef llama_tokenize
#undef llama_sampler_sample
extern "C" int32_t llama_tokenize(const llama_vocab *, const char *, int32_t, llama_token *, int32_t, bool, bool);
extern "C" llama_token llama_sampler_sample(llama_sampler *, llama_context *, int32_t);
static int g_controle = 0, g_tirages = 0, g_surrogates = 0, g_nul_modifie = 0;
extern "C" int32_t banc_llama_tokenize(const llama_vocab *v, const char *t, int32_t n, llama_token *j, int32_t m, bool a, bool p) {
  /* Ce que le moteur reçoit : un surrogate encodé (ED A0..BF), un U+0000 en Modified UTF-8 (C0 80). */
  if (m == 0)
    for (int32_t k = 0; k + 1 < n; k++) {
      const unsigned char x = static_cast<unsigned char>(t[k]), y = static_cast<unsigned char>(t[k + 1]);
      if (x == 0xED && y >= 0xA0) g_surrogates++;
      if (x == 0xC0 && y == 0x80) g_nul_modifie++;
    }
  int32_t r = llama_tokenize(v, t, n, j, m, a, p);
  if (r > 0 && j && m > 0)
    for (int32_t k = 0; k < r; k++) if (llama_vocab_get_attr(v, j[k]) & LLAMA_TOKEN_ATTR_CONTROL) g_controle++;
  return r;
}
extern "C" llama_token banc_llama_sampler_sample(llama_sampler *s, llama_context *c, int32_t i) { g_tirages++; return llama_sampler_sample(s, c, i); }
`;
