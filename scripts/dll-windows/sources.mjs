/**
 * Ce dont dépend chaque DLL toute prête : nos enveloppes, l'aiguillage, notre correctif et la version du moteur. Leur
 * empreinte est épinglée avec la DLL ; la suite d'essais échoue si une enveloppe change sans que la DLL soit refaite.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { WHISPER_HUMALIS_WIN_CPP, WHISPER_HUMALIS_WIN_H, EMPREINTE_SOURCES_WHISPER } from '../../src/cibles/commun/whisper-natif.ts';
import { EMPREINTE_SOURCES_OPENCV, HUMALIS_VISION_CPP, HUMALIS_VISION_H } from '../../src/cibles/commun/vision-natif.ts';
import { EMPREINTE_HIGHS, HUMALIS_OPTIM_C_WINDOWS, HUMALIS_OPTIM_H } from '../../src/cibles/commun/optim-natif.ts';
import { HUMALIS_ORTOOLS_CLI_CPP, HUMALIS_ORTOOLS_CPP, HUMALIS_ORTOOLS_H, VERSION_ORTOOLS } from '../../src/cibles/commun/optim-ortools-natif.ts';
import { EMPREINTE_BOOST, EMPREINTE_SYMENGINE, HUMALIS_SYMBOLIQUE_CPP, HUMALIS_SYMBOLIQUE_H } from '../../src/cibles/commun/symbolique-natif.ts';
import { MARQUE_SYMENGINE } from '../../src/cibles/commun/symbolique-meta.ts';
import { LLAMA_HUMALIS_CPP, LLAMA_HUMALIS_H, ONNX_HUMALIS_C, ONNX_HUMALIS_H, VERSION_LLAMA_CPP, VERSION_ONNX_RUNTIME } from '../../src/cibles/commun/ia-natif.ts';
import { EMPREINTE_BASIS, TEXTURES_CPP, TEXTURES_H } from '../../src/cibles/commun/textures-natif.ts';

const lire = (nom) => readFileSync(new URL(nom, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

/** Les fichiers de l'enveloppe de chaque moteur, tels que le script les compile. */
export const ENVELOPPES = {
  optim: { 'humalis-optim.h': HUMALIS_OPTIM_H, 'humalis-optim.c': HUMALIS_OPTIM_C_WINDOWS },
  ortools: { 'humalis-ortools.h': HUMALIS_ORTOOLS_H, 'humalis-ortools.cpp': HUMALIS_ORTOOLS_CPP, 'humalis-ortools-json.cpp': HUMALIS_ORTOOLS_CLI_CPP },
  symbolique: { 'humalis-symbolique.h': HUMALIS_SYMBOLIQUE_H, 'humalis-symbolique.cpp': HUMALIS_SYMBOLIQUE_CPP },
  vision: { 'humalis-vision.h': HUMALIS_VISION_H, 'humalis-vision.cpp': HUMALIS_VISION_CPP },
  llama: { 'llama_humalis.h': LLAMA_HUMALIS_H, 'llama_humalis.cpp': LLAMA_HUMALIS_CPP },
  whisper: { 'whisper_humalis.h': WHISPER_HUMALIS_WIN_H, 'whisper_humalis.cpp': WHISPER_HUMALIS_WIN_CPP },
  onnx: { 'onnx_humalis.h': ONNX_HUMALIS_H, 'onnx_humalis.c': ONNX_HUMALIS_C },
  textures: { 'textures_humalis.h': TEXTURES_H, 'textures_humalis.cpp': TEXTURES_CPP },
};

const MOTEURS = {
  optim: [EMPREINTE_HIGHS],
  ortools: [VERSION_ORTOOLS],
  symbolique: [MARQUE_SYMENGINE, EMPREINTE_SYMENGINE, EMPREINTE_BOOST],
  vision: [EMPREINTE_SOURCES_OPENCV],
  llama: [VERSION_LLAMA_CPP, lire('./aiguillage.c')],
  whisper: [EMPREINTE_SOURCES_WHISPER, lire('./aiguillage.c')],
  onnx: [VERSION_ONNX_RUNTIME, lire('./onnxruntime-mingw.patch')],
  textures: [EMPREINTE_BASIS],
};

/** Le code sans ses commentaires (les chaînes restent telles quelles) : récrire un commentaire ne change pas la DLL. */
export const sansCommentaires = (code) =>
  code.replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m) => (m[0] === '/' ? '' : m));

export const empreinteDesSources = (moteur) => {
  const enveloppe = Object.fromEntries(Object.entries(ENVELOPPES[moteur]).map(([nom, code]) => [nom, sansCommentaires(code)]));
  return createHash('sha256').update(JSON.stringify([enveloppe, MOTEURS[moteur]])).digest('hex');
};
