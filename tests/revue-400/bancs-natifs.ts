/**
 * Revue 4.0.0 : la construction des bancs natifs (physique, textures, son) à partir des sources que Humalis met dans
 * les projets produits : la couche C telle que le compilateur l'écrit aujourd'hui, et les bibliothèques épinglées.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PHYSIQUE_CPP, PHYSIQUE_H, PHYSIQUE_JNI_CPP, sourcesDeJolt } from '../../src/cibles/commun/physique-natif.js';
import { SON_C, SON_H, SON_JNI_C, sourcesDeMiniaudio } from '../../src/cibles/commun/son-natif.js';
import { CMAKE_TEXTURES_ANDROID, TEXTURES_CPP, TEXTURES_H, TEXTURES_JNI_CPP, sourcesDeBasis } from '../../src/cibles/commun/textures-natif.js';
import { BANCS, SANITISEURS, compiler, dossierConstruction, ecrire, ecrireSources, inclureJni, lier, type Unite } from './aide-natif.js';

/** Au plus quatre compilations à la fois : d'autres travaux tournent sur la machine. */
const PARALLELES = 4;

function bancsCommuns(dossier: string): void {
  for (const f of ['jni-factice.h', 'jni-factice.cpp']) ecrire(join(dossier, f), readFileSync(join(BANCS, f)));
}

/** Le banc de la physique : Jolt, physique_humalis.cpp, physique_jni.cpp, la machine Java factice. Rend son chemin. */
export async function construirePhysique(): Promise<string> {
  const jni = inclureJni();
  if (!jni) throw new Error('jni.h introuvable (NDK d’Android ou JDK)');
  const src = join(dossierConstruction(), 'physique');
  ecrireSources(src, sourcesDeJolt());
  ecrire(join(src, 'physique_humalis.h'), PHYSIQUE_H);
  ecrire(join(src, 'physique_humalis.cpp'), PHYSIQUE_CPP);
  ecrire(join(src, 'physique_jni.cpp'), PHYSIQUE_JNI_CPP);
  ecrire(join(src, 'banc-physique.cpp'), readFileSync(join(BANCS, 'banc-physique.cpp')));
  bancsCommuns(src);
  const base = [...SANITISEURS, '-O1', '-DNDEBUG', '-I', src, '-I', jni];
  const jolt = [...sourcesDeJolt().keys()].filter((c) => c.endsWith('.cpp')).map((c): Unite => ({ source: join(src, c), langue: 'c++', drapeaux: [...base, '-w'] }));
  const entete = join(src, 'physique_humalis.h');
  const avecLongueur = /nombreHauteurs/.test(PHYSIQUE_H) ? ['-DHP_TERRAIN_AVEC_LONGUEUR'] : [];
  const nous: Unite[] = [
    { source: join(src, 'physique_humalis.cpp'), langue: 'c++', drapeaux: base, dependances: [entete] },
    { source: join(src, 'physique_jni.cpp'), langue: 'c++', drapeaux: base, dependances: [entete] },
    { source: join(src, 'jni-factice.cpp'), langue: 'c++', drapeaux: base, dependances: [join(src, 'jni-factice.h')] },
    { source: join(src, 'banc-physique.cpp'), langue: 'c++', drapeaux: [...base, ...avecLongueur], dependances: [entete, join(src, 'jni-factice.h')] },
  ];
  const objets = await compiler([...jolt, ...nous], PARALLELES);
  const banc = join(src, 'banc-physique');
  lier(objets, banc);
  return banc;
}

/** Le banc des textures : textures_humalis.cpp avec Basis Universal et Zstandard, textures_jni.cpp. */
export async function construireTextures(options: { ndebug?: boolean } = {}): Promise<string> {
  const jni = inclureJni();
  if (!jni) throw new Error('jni.h introuvable (NDK d’Android ou JDK)');
  const ndebug = options.ndebug ?? /\bNDEBUG\b/.test(CMAKE_TEXTURES_ANDROID);
  const src = join(dossierConstruction(), ndebug ? 'textures' : 'textures-debug');
  ecrireSources(src, sourcesDeBasis());
  ecrire(join(src, 'textures_humalis.h'), TEXTURES_H);
  ecrire(join(src, 'textures_humalis.cpp'), TEXTURES_CPP);
  ecrire(join(src, 'textures_jni.cpp'), TEXTURES_JNI_CPP);
  ecrire(join(src, 'banc-textures.cpp'), readFileSync(join(BANCS, 'banc-textures.cpp')));
  bancsCommuns(src);
  // Les mêmes définitions que le CMakeLists.txt d'Android (y compris NDEBUG s'il y figure).
  const basis = [...(ndebug ? ['-DNDEBUG'] : []), '-DHUMALIS_AVEC_BASIS=1', '-DBASISD_SUPPORT_KTX2=1', '-DBASISD_SUPPORT_KTX2_ZSTD=1', '-DBASISU_SUPPORT_SSE=0'];
  const base = [...SANITISEURS, '-O1', ...basis, '-I', src, '-I', jni];
  const entete = join(src, 'textures_humalis.h');
  const objets = await compiler([
    { source: join(src, 'BasisUniversal/transcoder/basisu_transcoder.cpp'), langue: 'c++', drapeaux: [...base, '-w'] },
    // zstddeclib.c (code tiers) additionne le code d'erreur négatif à `op` juste avant `if (ZSTD_isError) break`,
    // sans déréférencer `op` : on désactive pointer-overflow uniquement sur ce fichier tiers, en gardant ASan et tout le reste d'UBSan.
    { source: join(src, 'BasisUniversal/zstd/zstddeclib.c'), langue: 'c', drapeaux: [...base, '-fno-sanitize=pointer-overflow', '-w'] },
    { source: join(src, 'textures_humalis.cpp'), langue: 'c++', drapeaux: base, dependances: [entete] },
    { source: join(src, 'textures_jni.cpp'), langue: 'c++', drapeaux: base, dependances: [entete] },
    { source: join(src, 'jni-factice.cpp'), langue: 'c++', drapeaux: base, dependances: [join(src, 'jni-factice.h')] },
    { source: join(src, 'banc-textures.cpp'), langue: 'c++', drapeaux: base, dependances: [entete, join(src, 'jni-factice.h')] },
  ], PARALLELES);
  const banc = join(src, 'banc-textures');
  lier(objets, banc);
  return banc;
}

/**
 * Le banc du son : son_humalis.c sur miniaudio, son_jni.c. Le moteur s'ouvre sur le périphérique « nul » de miniaudio
 * (aucune carte son, aucune autorisation) : le décodage, le mélange et les nœuds sont ceux de l'application.
 */
export async function construireSon(): Promise<string> {
  const jni = inclureJni();
  if (!jni) throw new Error('jni.h introuvable (NDK d’Android ou JDK)');
  const src = join(dossierConstruction(), 'son');
  ecrireSources(src, sourcesDeMiniaudio());
  ecrire(join(src, 'son_humalis.h'), SON_H);
  ecrire(join(src, 'son_humalis.c'), SON_C);
  ecrire(join(src, 'son_jni.c'), SON_JNI_C);
  ecrire(join(src, 'banc-son.cpp'), readFileSync(join(BANCS, 'banc-son.cpp')));
  bancsCommuns(src);
  const base = [...SANITISEURS, '-O1', '-I', src, '-I', jni];
  const entete = join(src, 'son_humalis.h');
  const objets = await compiler([
    { source: join(src, 'son_humalis.c'), langue: 'c', drapeaux: [...base, '-DMA_ENABLE_ONLY_SPECIFIC_BACKENDS', '-DMA_ENABLE_NULL', '-w'], dependances: [entete] },
    // Le stdint.h d'Android (bionic) apporte NULL, que son_jni.c emploie ; celui de macOS non.
    { source: join(src, 'son_jni.c'), langue: 'c', drapeaux: [...base, '-include', 'stddef.h'], dependances: [entete] },
    { source: join(src, 'jni-factice.cpp'), langue: 'c++', drapeaux: base, dependances: [join(src, 'jni-factice.h')] },
    { source: join(src, 'banc-son.cpp'), langue: 'c++', drapeaux: base, dependances: [entete, join(src, 'jni-factice.h')] },
  ], PARALLELES);
  const banc = join(src, 'banc-son');
  lier(objets, banc);
  return banc;
}
