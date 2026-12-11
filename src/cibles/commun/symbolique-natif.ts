/**
 * Calcul symbolique exact (Zone 7, étape Y0) :
 * - SymEngine 0.15.0 (licence MIT, quelques fichiers Trilinos/Teuchos en BSD-3-Clause,
 *   https://github.com/symengine/symengine) compilé strictement avec `-DINTEGER_CLASS=boostmp`
 *   (Boost.Multiprecision en-têtes seuls, Boost Software License 1.0), sans GMP, sans MPFR,
 *   sans MPC, sans FLINT, sans ARB, sans LLVM (zéro dépendance LGPL/GPL).
 * - Construction reproductible en bibliothèque statique native (`libsymengine.a` + `libteuchos.a`)
 *   pour la cible C natif, et en WebAssembly (`humalis-symbolique.mjs` + `humalis-symbolique.wasm`)
 *   par Emscripten pour la cible programme Node (`--cible programme` et `humalis lancer`).
 * - Enveloppe C mince `humalis-symbolique.h` + `humalis-symbolique.cpp` (MIT) : même moteur C++
 *   exact sur toutes les cibles.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { arch, cpus, homedir, platform } from 'node:os';
import { join } from 'node:path';
import { VERSION_ENVELOPPE_SYMBOLIQUE, VERSION_SYMENGINE } from './symbolique-meta.js';
import { HUMALIS_SYMBOLIQUE_COUCHE_CPP } from './symbolique-couche-cpp.js';
import { HUMALIS_SYMBOLIQUE_Y4_CPP } from './symbolique-y4-cpp.js';
import { HUMALIS_SYMBOLIQUE_Y5_CPP } from './symbolique-y5-cpp.js';

export { VERSION_ENVELOPPE_SYMBOLIQUE, VERSION_SYMENGINE };
export const ADRESSE_SYMENGINE = `https://github.com/symengine/symengine/archive/refs/tags/v${VERSION_SYMENGINE}.tar.gz`;
export const EMPREINTE_SYMENGINE = '9f75f0367221abd88b9b60ef7b104b4aa1e34e99d3152c3df2bb2467bad2f04f';

export const VERSION_BOOST = '1.87.0';
export const ADRESSE_BOOST = `https://github.com/boostorg/boost/releases/download/boost-${VERSION_BOOST}/boost-${VERSION_BOOST}-b2-nodocs.tar.xz`;
export const EMPREINTE_BOOST = '3abd7a51118a5dd74673b25e0a3f0a4ab1752d8d618f4b8cea84a603aeecc680';

export interface OptionsPreparationSymbolique {
  /** Dossier de cache Humalis (sinon HUMALIS_CACHE ou le dossier des caches du système). */
  cache?: string;
  /** Refuse tout téléchargement réseau si l'archive n'est pas déjà dans le cache avec la bonne empreinte. */
  horsLigne?: boolean;
  /** Journalisation optionnelle des téléchargements et constructions. */
  dire?: (message: string) => void;
}

export interface InstallationSymEngineNative {
  dossierInstall: string;
  dossierInclude: string;
  dossierBoostInclude: string;
  dossierLib: string;
  bibliotheque: string;
  teuchos?: string;
}

export interface PaquetSymboliqueWasm {
  dossier: string;
  mjs: string;
  wasm: string;
  empreinteWasm: string;
}

/** Le dossier des caches de Humalis. */
export function dossierCacheSymbolique(override?: string): string {
  if (override) return override;
  if (process.env.HUMALIS_CACHE) return process.env.HUMALIS_CACHE;
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Caches', 'humalis');
  if (platform() === 'win32') return join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'humalis');
  return join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'humalis');
}

export function empreinteSha256(fichier: string): string {
  return createHash('sha256').update(readFileSync(fichier)).digest('hex');
}

function estHorsLigne(options?: OptionsPreparationSymbolique): boolean {
  if (options?.horsLigne !== undefined) return options.horsLigne;
  const v = process.env.HUMALIS_HORS_LIGNE;
  return v === '1' || v === 'true' || v === 'oui';
}

export function telechargerEtVerifierSymbolique(
  adresse: string,
  destination: string,
  shaAttendu: string,
  libelle: string,
  options?: OptionsPreparationSymbolique,
): void {
  if (existsSync(destination)) {
    const actuel = empreinteSha256(destination);
    if (actuel === shaAttendu) return;
    rmSync(destination, { force: true });
    if (estHorsLigne(options)) {
      throw new Error(`l'archive en cache de ${libelle} n'a pas l'empreinte SHA-256 attendue et le mode hors ligne interdit de la retélécharger.`);
    }
  }
  if (estHorsLigne(options)) {
    throw new Error(`${libelle} est absent du cache et le mode hors ligne (HUMALIS_HORS_LIGNE=1) interdit de le télécharger depuis ${adresse}.`);
  }
  mkdirSync(join(destination, '..'), { recursive: true });
  (options?.dire ?? (() => {}))(`Téléchargement de ${libelle}, une seule fois…`);
  try {
    execFileSync('curl', ['-sSfL', '-o', destination, adresse], { stdio: ['ignore', 'ignore', 'pipe'] });
  } catch {
    rmSync(destination, { force: true });
    throw new Error(`${libelle} n'a pas pu être téléchargé depuis ${adresse} : vérifiez la connexion, puis recompilez.`);
  }
  const calculee = empreinteSha256(destination);
  if (calculee !== shaAttendu) {
    rmSync(destination, { force: true });
    throw new Error(`l'archive de ${libelle} téléchargée n'a pas l'empreinte SHA-256 attendue (attendu ${shaAttendu}, reçu ${calculee}) : elle a été écartée.`);
  }
}

/**
 * Télécharge (si absent), vérifie par SHA-256 et extrait les sources officielles de SymEngine 0.15.0 (MIT).
 */
export function preparerSourcesSymEngine(options?: OptionsPreparationSymbolique): string {
  const parent = join(dossierCacheSymbolique(options?.cache), 'symbolique');
  const dossierSources = join(parent, `symengine-${VERSION_SYMENGINE}`);
  if (!existsSync(join(dossierSources, 'symengine', 'basic.h'))) {
    const archive = join(parent, `symengine-${VERSION_SYMENGINE}.tar.gz`);
    telechargerEtVerifierSymbolique(
      ADRESSE_SYMENGINE,
      archive,
      EMPREINTE_SYMENGINE,
      `sources SymEngine ${VERSION_SYMENGINE} (licence MIT)`,
      options,
    );
    mkdirSync(parent, { recursive: true });
    execFileSync('tar', ['-xzf', archive, '-C', parent], { stdio: 'ignore' });
  }
  return dossierSources;
}

/**
 * Télécharge (si absent), vérifie par SHA-256 et extrait uniquement les en-têtes de Boost 1.87.0 (Boost Software License 1.0)
 * nécessaires à `-DINTEGER_CLASS=boostmp`, puis écrit un `BoostConfig.cmake` en-têtes seuls.
 */
export function preparerEnTetesBoost(options?: OptionsPreparationSymbolique): string {
  const parent = join(dossierCacheSymbolique(options?.cache), 'symbolique');
  const dossierHeaders = join(parent, `boost-headers-${VERSION_BOOST}`);
  const configCmake = join(dossierHeaders, 'lib', 'cmake', 'Boost', 'BoostConfig.cmake');
  if (!existsSync(join(dossierHeaders, 'boost', 'multiprecision', 'cpp_int.hpp'))) {
    const archive = join(parent, `boost-${VERSION_BOOST}-b2-nodocs.tar.xz`);
    telechargerEtVerifierSymbolique(
      ADRESSE_BOOST,
      archive,
      EMPREINTE_BOOST,
      `en-têtes Boost ${VERSION_BOOST} (Boost Software License 1.0)`,
      options,
    );
    mkdirSync(dossierHeaders, { recursive: true });
    execFileSync(
      'tar',
      ['-xJf', archive, '-C', dossierHeaders, '--strip-components=1', `boost-${VERSION_BOOST}/boost`, `boost-${VERSION_BOOST}/LICENSE_1_0.txt`],
      { stdio: 'ignore' },
    );
  }
  if (!existsSync(configCmake)) {
    mkdirSync(join(dossierHeaders, 'lib', 'cmake', 'Boost'), { recursive: true });
    writeFileSync(
      configCmake,
      `set(Boost_FOUND TRUE)
set(Boost_VERSION "${VERSION_BOOST}")
get_filename_component(_boost_root "\${CMAKE_CURRENT_LIST_DIR}/../../.." ABSOLUTE)
set(Boost_INCLUDE_DIRS "\${_boost_root}")
set(Boost_INCLUDE_DIR "\${_boost_root}")
set(Boost_LIBRARIES "")
if (NOT TARGET Boost::headers)
  add_library(Boost::headers INTERFACE IMPORTED)
  set_target_properties(Boost::headers PROPERTIES INTERFACE_INCLUDE_DIRECTORIES "\${_boost_root}")
endif()
if (NOT TARGET Boost::boost)
  add_library(Boost::boost INTERFACE IMPORTED)
  set_target_properties(Boost::boost PROPERTIES INTERFACE_INCLUDE_DIRECTORIES "\${_boost_root}")
endif()
`,
    );
  }
  return dossierHeaders;
}

/**
 * Cherche une installation native existante de SymEngine 0.15.0 (`HUMALIS_SYMENGINE_C`, `SYMENGINE_C`, ou le cache Humalis).
 * Ne lance pas de compilation si elle manque.
 */
export function trouverLibSymEngineNative(options?: { cache?: string }): InstallationSymEngineNative | undefined {
  const parent = join(dossierCacheSymbolique(options?.cache), 'symbolique');
  const boostHeaders = join(parent, `boost-headers-${VERSION_BOOST}`);
  const candidats: string[] = [];
  if (process.env.HUMALIS_SYMENGINE_C) candidats.push(process.env.HUMALIS_SYMENGINE_C);
  if (process.env.SYMENGINE_C) candidats.push(process.env.SYMENGINE_C);
  candidats.push(join(parent, `install-${VERSION_SYMENGINE}-${platform()}-${arch()}`));

  for (const dossierInstall of candidats) {
    const dossierInclude = join(dossierInstall, 'include');
    const entete = join(dossierInclude, 'symengine', 'basic.h');
    for (const sousLib of ['lib', 'lib64']) {
      const dossierLib = join(dossierInstall, sousLib);
      const bibStatique = join(dossierLib, 'libsymengine.a');
      const teuchos = join(dossierLib, 'libteuchos.a');
      if (existsSync(entete) && existsSync(bibStatique)) {
        const dossierBoostInclude = existsSync(join(boostHeaders, 'boost', 'multiprecision', 'cpp_int.hpp'))
          ? boostHeaders
          : (process.env.HUMALIS_BOOST_INCLUDE ?? dossierInclude);
        return {
          dossierInstall,
          dossierInclude,
          dossierBoostInclude,
          dossierLib,
          bibliotheque: bibStatique,
          ...(existsSync(teuchos) ? { teuchos } : {}),
        };
      }
    }
  }
  return undefined;
}

/**
 * Construit (une seule fois par plateforme) et installe `libsymengine.a` (boostmp, zéro LGPL) dans le cache Humalis.
 */
export function preparerLibSymEngineNative(options?: OptionsPreparationSymbolique): InstallationSymEngineNative {
  const existante = trouverLibSymEngineNative(options);
  if (existante) return existante;

  const sources = preparerSourcesSymEngine(options);
  const boostHeaders = preparerEnTetesBoost(options);
  const parent = join(dossierCacheSymbolique(options?.cache), 'symbolique');
  const tag = `${VERSION_SYMENGINE}-${platform()}-${arch()}`;
  const dossierBuild = join(parent, `build-${tag}`);
  const dossierInstall = join(parent, `install-${tag}`);
  mkdirSync(dossierBuild, { recursive: true });
  mkdirSync(dossierInstall, { recursive: true });

  const dire = options?.dire ?? (() => {});
  dire(`Construction de SymEngine ${VERSION_SYMENGINE} (boostmp, zéro LGPL, une seule fois)…`);
  const emplois = Math.max(1, Math.min(4, cpus().length));
  try {
    execFileSync(
      'cmake',
      [
        '-S', sources,
        '-B', dossierBuild,
        '-DCMAKE_BUILD_TYPE=Release',
        `-DCMAKE_INSTALL_PREFIX=${dossierInstall}`,
        `-DCMAKE_PREFIX_PATH=${boostHeaders}`,
        `-DBoost_DIR=${join(boostHeaders, 'lib', 'cmake', 'Boost')}`,
        '-DINTEGER_CLASS=boostmp',
        '-DWITH_SYMENGINE_THREAD_SAFE=ON',
        '-DWITH_MPFR=OFF',
        '-DWITH_MPC=OFF',
        '-DWITH_FLINT=OFF',
        '-DWITH_ARB=OFF',
        '-DWITH_LLVM=OFF',
        '-DWITH_BFD=OFF',
        '-DWITH_ECM=OFF',
        '-DWITH_PRIMESIEVE=OFF',
        '-DWITH_PTHREAD=OFF',
        '-DWITH_OPENMP=OFF',
        '-DBUILD_SHARED_LIBS=OFF',
        '-DBUILD_TESTS=OFF',
        '-DBUILD_BENCHMARKS=OFF',
        '-DBUILD_BENCHMARKS_GOOGLE=OFF',
        '-DWITH_SYMENGINE_TEUCHOS=ON',
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    );
    execFileSync(
      'cmake',
      ['--build', dossierBuild, '--target', 'install', '-j', String(emplois)],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    );
  } catch (err) {
    const detail = err instanceof Error && 'stderr' in err ? String((err as { stderr?: unknown }).stderr ?? '') : String(err);
    throw new Error(`la construction native de SymEngine ${VERSION_SYMENGINE} a échoué (vérifiez cmake et le compilateur C++17) : ${detail.slice(0, 600)}`);
  }

  const installee = trouverLibSymEngineNative(options);
  if (!installee) {
    throw new Error(`SymEngine ${VERSION_SYMENGINE} a été construit mais libsymengine.a est introuvable dans ${dossierInstall}.`);
  }
  return installee;
}

/**
 * Cherche un module WebAssembly déjà construit (`humalis-symbolique.mjs` + `humalis-symbolique.wasm` + empreinte SHA-256).
 */
export function trouverSymboliqueWasm(options?: { cache?: string }): PaquetSymboliqueWasm | undefined {
  const candidats: string[] = [];
  if (process.env.HUMALIS_SYMBOLIQUE_WASM) candidats.push(process.env.HUMALIS_SYMBOLIQUE_WASM);
  candidats.push(join(dossierCacheSymbolique(options?.cache), 'symbolique', `wasm-${VERSION_SYMENGINE}-v${VERSION_ENVELOPPE_SYMBOLIQUE}`));

  for (const dossier of candidats) {
    const mjs = join(dossier, 'humalis-symbolique.mjs');
    const wasm = join(dossier, 'humalis-symbolique.wasm');
    const fichierSha = join(dossier, 'humalis-symbolique.wasm.sha256');
    if (existsSync(mjs) && existsSync(wasm)) {
      const reel = empreinteSha256(wasm);
      if (existsSync(fichierSha)) {
        const attendu = readFileSync(fichierSha, 'utf8').trim();
        if (attendu && attendu !== reel) continue;
      }
      return { dossier, mjs, wasm, empreinteWasm: reel };
    }
  }
  return undefined;
}

function trouverOutilEmscripten(nom: 'emcmake' | 'em++'): string {
  if (process.env.EMSDK) {
    const candidat = join(process.env.EMSDK, 'upstream', 'emscripten', nom);
    if (existsSync(candidat)) return candidat;
  }
  return nom;
}

/**
 * Construit (une seule fois) le module WebAssembly `humalis-symbolique.mjs` + `humalis-symbolique.wasm`
 * depuis SymEngine 0.15.0 (`boostmp`) et notre enveloppe C++ `humalis-symbolique.cpp` via Emscripten.
 */
export function preparerSymboliqueWasm(options?: OptionsPreparationSymbolique): PaquetSymboliqueWasm {
  const existant = trouverSymboliqueWasm(options);
  if (existant) return existant;

  const parent = join(dossierCacheSymbolique(options?.cache), 'symbolique');
  const sources = preparerSourcesSymEngine(options);
  const boostHeaders = preparerEnTetesBoost(options);
  const dossierBuild = join(parent, `build-${VERSION_SYMENGINE}-wasm32`);
  const dossierInstall = join(parent, `install-${VERSION_SYMENGINE}-wasm32`);
  const libWasm = join(dossierInstall, 'lib', 'libsymengine.a');
  const teuchosWasm = join(dossierInstall, 'lib', 'libteuchos.a');

  const dire = options?.dire ?? (() => {});
  const emcmake = trouverOutilEmscripten('emcmake');
  const empp = trouverOutilEmscripten('em++');

  if (!existsSync(libWasm)) {
    mkdirSync(dossierBuild, { recursive: true });
    mkdirSync(dossierInstall, { recursive: true });
    dire(`Construction de SymEngine ${VERSION_SYMENGINE} en WebAssembly (boostmp, une seule fois)…`);
    const emplois = Math.max(1, Math.min(4, cpus().length));
    try {
      execFileSync(
        emcmake,
        [
          'cmake',
          '-S', sources,
          '-B', dossierBuild,
          '-DCMAKE_BUILD_TYPE=MinSizeRel',
          `-DCMAKE_INSTALL_PREFIX=${dossierInstall}`,
          '-DCMAKE_FIND_ROOT_PATH_MODE_PACKAGE=BOTH',
          '-DCMAKE_FIND_ROOT_PATH_MODE_INCLUDE=BOTH',
          `-DCMAKE_PREFIX_PATH=${boostHeaders}`,
          `-DBoost_DIR=${join(boostHeaders, 'lib', 'cmake', 'Boost')}`,
          '-DCMAKE_CXX_STANDARD=17',
          '-DCMAKE_CXX_FLAGS=-std=c++17 -fexceptions -include exception',
          '-DINTEGER_CLASS=boostmp',
          '-DWITH_SYMENGINE_THREAD_SAFE=OFF',
          '-DWITH_MPFR=OFF',
          '-DWITH_MPC=OFF',
          '-DWITH_FLINT=OFF',
          '-DWITH_ARB=OFF',
          '-DWITH_LLVM=OFF',
          '-DWITH_BFD=OFF',
          '-DWITH_ECM=OFF',
          '-DWITH_PRIMESIEVE=OFF',
          '-DWITH_PTHREAD=OFF',
          '-DWITH_OPENMP=OFF',
          '-DBUILD_SHARED_LIBS=OFF',
          '-DBUILD_TESTS=OFF',
          '-DBUILD_BENCHMARKS=OFF',
          '-DBUILD_BENCHMARKS_GOOGLE=OFF',
          '-DWITH_SYMENGINE_TEUCHOS=ON',
        ],
        { stdio: ['ignore', 'ignore', 'pipe'] },
      );
      execFileSync(
        'cmake',
        ['--build', dossierBuild, '--target', 'install', '-j', String(emplois)],
        { stdio: ['ignore', 'ignore', 'pipe'] },
      );
    } catch (err) {
      const detail = err instanceof Error && 'stderr' in err ? String((err as { stderr?: unknown }).stderr ?? '') : String(err);
      throw new Error(`la construction WebAssembly de SymEngine ${VERSION_SYMENGINE} a échoué (vérifiez EMSDK/emcmake) : ${detail.slice(0, 600)}`);
    }
  }

  const dossierWasm = join(parent, `wasm-${VERSION_SYMENGINE}-v${VERSION_ENVELOPPE_SYMBOLIQUE}`);
  mkdirSync(dossierWasm, { recursive: true });
  const hPath = join(dossierWasm, 'humalis-symbolique.h');
  const cppPath = join(dossierWasm, 'humalis-symbolique.cpp');
  const mjsPath = join(dossierWasm, 'humalis-symbolique.mjs');
  const wasmPath = join(dossierWasm, 'humalis-symbolique.wasm');
  writeFileSync(hPath, HUMALIS_SYMBOLIQUE_H);
  writeFileSync(cppPath, HUMALIS_SYMBOLIQUE_CPP);

  const exportsWasm = [
    '_malloc',
    '_free',
    '_hs_version_symengine',
    '_hs_derniere_erreur',
    '_hs_effacer_erreur',
    '_hs_liberer',
    '_hs_cloner',
    '_hs_liberer_texte',
    '_hs_symbole',
    '_hs_entier_texte',
    '_hs_rationnel_texte',
    '_hs_decimal_texte',
    '_hs_nombre_double',
    '_hs_constante',
    '_hs_oppose',
    '_hs_ajouter',
    '_hs_soustraire',
    '_hs_multiplier',
    '_hs_diviser',
    '_hs_puissance',
    '_hs_fonction_unaire',
    '_hs_lire_formule',
    '_hs_en_texte',
    '_hs_en_latex',
    '_hs_est_symbole',
    '_hs_derivee',
    '_hs_developper',
    '_hs_substituer',
    '_hs_evaluer',
    '_hs_valeur_numerique',
    '_hs_est_equivalente',
    '_hs_simplifier',
    '_hs_factoriser',
    '_hs_liberer_liste',
    '_hs_resoudre_equation',
    '_hs_resoudre_systeme',
    '_hs_primitive',
    '_hs_integrale',
    '_hs_serie',
    '_hs_limite',
  ];

  dire(`Assemblage du module WebAssembly humalis-symbolique.wasm (SymEngine ${VERSION_SYMENGINE})…`);
  try {
    const libs = [libWasm, ...(existsSync(teuchosWasm) ? [teuchosWasm] : [])];
    execFileSync(
      empp,
      [
        '-Os',
        '-std=c++17',
        '-fexceptions',
        `-I${dossierWasm}`,
        '-isystem', join(dossierInstall, 'include'),
        '-isystem', boostHeaders,
        cppPath,
        ...libs,
        '-sMODULARIZE=1',
        '-sEXPORT_ES6=1',
        '-sEXPORT_NAME=creerModuleSymboliqueHumalis',
        '-sALLOW_MEMORY_GROWTH=1',
        '-sMAXIMUM_MEMORY=268435456',
        '-sSTACK_SIZE=2097152',
        '-sNO_EXIT_RUNTIME=1',
        `-sEXPORTED_FUNCTIONS=${JSON.stringify(exportsWasm)}`,
        '-sEXPORTED_RUNTIME_METHODS=["UTF8ToString","stringToUTF8","lengthBytesUTF8","HEAP32","HEAPF64"]',
        '-o', mjsPath,
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    );
  } catch (err) {
    const detail = err instanceof Error && 'stderr' in err ? String((err as { stderr?: unknown }).stderr ?? '') : String(err);
    throw new Error(`l'assemblage de humalis-symbolique.wasm a échoué : ${detail.slice(0, 600)}`);
  }

  const empreinteWasm = empreinteSha256(wasmPath);
  writeFileSync(join(dossierWasm, 'humalis-symbolique.wasm.sha256'), empreinteWasm + '\n');
  return { dossier: dossierWasm, mjs: mjsPath, wasm: wasmPath, empreinteWasm };
}

export interface EnveloppeSymEngineNative {
  installation: InstallationSymEngineNative;
  objetWrapper: string;
  drapeauxLien: string[];
}

/**
 * Compile (une seule fois par version d'enveloppe et plateforme) `humalis-symbolique.cpp` en objet natif
 * `humalis-symbolique.o` dans le cache Humalis, prêt à être lié par `cc` avec `libsymengine.a`.
 */
export function preparerEnveloppeSymEngine(options?: OptionsPreparationSymbolique): EnveloppeSymEngineNative {
  const inst = trouverLibSymEngineNative(options) ?? preparerLibSymEngineNative(options);
  const parent = join(dossierCacheSymbolique(options?.cache), 'symbolique');
  const dossierObj = join(parent, `wrapper-${VERSION_SYMENGINE}-v${VERSION_ENVELOPPE_SYMBOLIQUE}-${platform()}-${arch()}`);
  const hPath = join(dossierObj, 'humalis-symbolique.h');
  const cppPath = join(dossierObj, 'humalis-symbolique.cpp');
  const objPath = join(dossierObj, 'humalis-symbolique.o');
  const shaPath = join(dossierObj, 'humalis-symbolique.cpp.sha256');
  const shaSource = createHash('sha256').update(HUMALIS_SYMBOLIQUE_H + '\n' + HUMALIS_SYMBOLIQUE_CPP).digest('hex');

  const dejaPret = existsSync(objPath) && existsSync(shaPath) && readFileSync(shaPath, 'utf8').trim() === shaSource;
  if (!dejaPret) {
    mkdirSync(dossierObj, { recursive: true });
    const suffixe = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const tmpH = join(dossierObj, `humalis-symbolique-${suffixe}.h`);
    const tmpCpp = join(dossierObj, `humalis-symbolique-${suffixe}.cpp`);
    const tmpObj = join(dossierObj, `humalis-symbolique-${suffixe}.o`);
    const tmpSha = join(dossierObj, `humalis-symbolique-${suffixe}.sha256`);
    writeFileSync(tmpH, HUMALIS_SYMBOLIQUE_H);
    writeFileSync(hPath, HUMALIS_SYMBOLIQUE_H);
    writeFileSync(tmpCpp, HUMALIS_SYMBOLIQUE_CPP);
    const cxx = process.env.CXX || 'c++';
    try {
      execFileSync(
        cxx,
        [
          '-O2',
          '-std=c++17',
          `-I${dossierObj}`,
          '-isystem', inst.dossierInclude,
          '-isystem', inst.dossierBoostInclude,
          '-c', tmpCpp,
          '-o', tmpObj,
        ],
        { stdio: ['ignore', 'ignore', 'pipe'] },
      );
      renameSync(tmpObj, objPath);
      writeFileSync(cppPath, HUMALIS_SYMBOLIQUE_CPP);
      writeFileSync(tmpSha, shaSource + '\n');
      renameSync(tmpSha, shaPath);
    } catch (err) {
      rmSync(tmpObj, { force: true });
      const detail = err instanceof Error && 'stderr' in err ? String((err as { stderr?: unknown }).stderr ?? '') : String(err);
      throw new Error(`la compilation de l'enveloppe C++ SymEngine a échoué : ${detail.slice(0, 600)}`);
    } finally {
      rmSync(tmpH, { force: true });
      rmSync(tmpCpp, { force: true });
      rmSync(tmpSha, { force: true });
    }
  }

  const cppLib = platform() === 'darwin' ? '-lc++' : '-lstdc++';
  const drapeauxLien = [
    inst.bibliotheque,
    ...(inst.teuchos ? [inst.teuchos] : []),
    cppLib,
  ];
  return { installation: inst, objetWrapper: objPath, drapeauxLien };
}

/** Notice de licences tierces pour les projets qui emploient le calcul symbolique. */
export function licencesTiercesSymbolique(cible: 'node' | 'c'): string {
  const mode = cible === 'c'
    ? `bibliothèque statique native SymEngine ${VERSION_SYMENGINE} (INTEGER_CLASS=boostmp)`
    : `module WebAssembly humalis-symbolique.wasm compilé depuis SymEngine ${VERSION_SYMENGINE} (INTEGER_CLASS=boostmp)`;
  return `# Licences tierces (calcul symbolique)

Ce projet emploie ${mode}, sans GMP, sans MPFR, sans MPC, sans FLINT ni aucune bibliothèque LGPL/GPL.

## SymEngine ${VERSION_SYMENGINE} (MIT, utilitaires Trilinos/Teuchos BSD-3-Clause)

https://github.com/symengine/symengine

\`\`\`
The MIT License (MIT)

Copyright (c) 2013-2026 SymEngine Development Team

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
\`\`\`

## Boost.Multiprecision ${VERSION_BOOST} (Boost Software License 1.0, en-têtes seuls)

https://www.boost.org/LICENSE_1_0.txt

\`\`\`
Boost Software License - Version 1.0 - August 17th, 2003

Permission is hereby granted, free of charge, to any person or organization
obtaining a copy of the software and accompanying documentation covered by
this license (the "Software") to use, reproduce, display, distribute,
execute, and transmit the Software, and to prepare derivative works of the
Software, and to permit third-parties to whom the Software is furnished to
do so, all subject to the following:

The copyright notices in the Software and this entire statement, including
the above license grant, this restriction and the following disclaimer,
must be included in all copies of the Software, in whole or in part, and
all derivative works of the Software, unless such copies or derivative
works are solely in the form of machine-executable object code generated by
a source language processor.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
COPYRIGHT HOLDERS OR ANYONE DISTRIBUTING THE SOFTWARE BE LIABLE FOR ANY
DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE
USE OR OTHER DEALINGS IN THE SOFTWARE.
\`\`\`
`;
}

// ─── Enveloppe C mince : humalis-symbolique.h et humalis-symbolique.cpp ──

export const HUMALIS_SYMBOLIQUE_H = `/* Produit par Humalis : enveloppe C de calcul symbolique sur SymEngine ${VERSION_SYMENGINE} (boostmp, MIT). */
#ifndef HUMALIS_SYMBOLIQUE_H
#define HUMALIS_SYMBOLIQUE_H

#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

/** Handle opaque vers une formule symbolique exacte SymEngine. */
typedef struct HSFormule HSFormule;

/** Constantes symboliques exactes. */
typedef enum {
  HS_CONST_PI = 1,
  HS_CONST_E = 2,
  HS_CONST_INFINI = 3,
  HS_CONST_MOINS_INFINI = 4
} HSConstante;

/** Fonctions mathématiques élémentaires unaires. */
typedef enum {
  HS_FN_SIN = 1,
  HS_FN_COS = 2,
  HS_FN_TAN = 3,
  HS_FN_EXP = 4,
  HS_FN_LN = 5,
  HS_FN_SQRT = 6,
  HS_FN_ABS = 7
} HSFonctionUnaire;

/** Version de SymEngine liée (ex. "0.15.0"). */
const char *hs_version_symengine(void);

/** Dernière erreur en français produite sur ce fil (chaîne vide si aucune). */
const char *hs_derniere_erreur(void);

/** Efface le tampon de dernière erreur. */
void hs_effacer_erreur(void);

/** Libère une formule allouée par cette interface (sans effet si NULL). */
void hs_liberer(HSFormule *f);

/** Clone le handle d'une formule (partage l'arbre immuable sous-jacent). */
HSFormule *hs_cloner(const HSFormule *f);

/** Libère une chaîne allouée par hs_en_texte ou hs_en_latex. */
void hs_liberer_texte(char *s);

/* ─── Construction exacte (Y1) ─────────────────────────────────────────── */

HSFormule *hs_symbole(const char *nom);
HSFormule *hs_entier_texte(const char *chiffres);
HSFormule *hs_rationnel_texte(const char *num, const char *den);
HSFormule *hs_decimal_texte(const char *ecriture);
HSFormule *hs_nombre_double(double v);
HSFormule *hs_constante(int genre);

/* ─── Opérations algébriques et fonctions élémentaires (Y1) ────────────── */

HSFormule *hs_oppose(const HSFormule *a);
HSFormule *hs_ajouter(const HSFormule *a, const HSFormule *b);
HSFormule *hs_soustraire(const HSFormule *a, const HSFormule *b);
HSFormule *hs_multiplier(const HSFormule *a, const HSFormule *b);
HSFormule *hs_diviser(const HSFormule *a, const HSFormule *b);
HSFormule *hs_puissance(const HSFormule *base, const HSFormule *exposant);
HSFormule *hs_fonction_unaire(int fn, const HSFormule *a);

/* ─── Lecture depuis un texte et formatage (Y1) ────────────────────────── */

HSFormule *hs_lire_formule(const char *texte);
char *hs_en_texte(const HSFormule *f);
char *hs_en_latex(const HSFormule *f);
int hs_est_symbole(const HSFormule *f);

/* ─── Dérivation, développement, substitution, évaluation, équivalence (Y2) */

HSFormule *hs_derivee(const HSFormule *f, const HSFormule *var, int ordre);
HSFormule *hs_developper(const HSFormule *f);
HSFormule *hs_substituer(const HSFormule *f, int nb, const HSFormule *const *anciens, const HSFormule *const *nouveaux);
int hs_evaluer(const HSFormule *f, int nb, const HSFormule *const *vars, const HSFormule *const *vals, double *sortie);
int hs_valeur_numerique(const HSFormule *f, double *sortie);
int hs_est_equivalente(const HSFormule *a, const HSFormule *b);

/* ─── Simplification et factorisation (Y3) ─────────────────────────────── */

HSFormule *hs_simplifier(const HSFormule *f);
HSFormule *hs_factoriser(const HSFormule *f);

/* ─── Résolution d'équations et de systèmes (Y4) ───────────────────────── */

void hs_liberer_liste(HSFormule **liste, int nb);
int hs_resoudre_equation(const HSFormule *gauche, const HSFormule *droite, const HSFormule *var,
                         int complexes, HSFormule ***sortie_racines, int *sortie_nb);
int hs_resoudre_systeme(int nb_eq, const HSFormule *const *gauches, const HSFormule *const *droites,
                        int nb_vars, const HSFormule *const *vars,
                        HSFormule ***sortie_vals, int *sortie_statut);

/* ─── Intégration, séries de Taylor et limites (Y5) ────────────────────── */

HSFormule *hs_primitive(const HSFormule *f, const HSFormule *var);
HSFormule *hs_integrale(const HSFormule *f, const HSFormule *var, const HSFormule *debut, const HSFormule *fin);
HSFormule *hs_serie(const HSFormule *f, const HSFormule *var, const HSFormule *centre, int ordre);
HSFormule *hs_limite(const HSFormule *f, const HSFormule *var, const HSFormule *cible, int cote);

#ifdef __cplusplus
}
#endif

#endif
`;

export const HUMALIS_SYMBOLIQUE_CPP = `/* Produit par Humalis : enveloppe C++17 de calcul symbolique sur SymEngine ${VERSION_SYMENGINE} (boostmp, MIT). */
#include "humalis-symbolique.h"

#include <symengine/add.h>
#include <symengine/basic.h>
#include <symengine/complex.h>
#include <symengine/complex_double.h>
#include <symengine/constants.h>
#include <symengine/derivative.h>
#include <symengine/eval_double.h>
#include <symengine/functions.h>
#include <symengine/infinity.h>
#include <symengine/integer.h>
#include <symengine/mul.h>
#include <symengine/nan.h>
#include <symengine/pow.h>
#include <symengine/printers.h>
#include <symengine/printers/strprinter.h>
#include <symengine/rational.h>
#include <symengine/series.h>
#include <symengine/simplify.h>
#include <symengine/subs.h>
#include <symengine/symbol.h>
#include <symengine/symengine_config.h>
#include <symengine/symengine_exception.h>
#include <symengine/visitor.h>

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <map>
#include <set>
#include <sstream>
#include <string>
#include <tuple>
#include <vector>

using namespace SymEngine;

namespace {

constexpr size_t HS_MAX_LONGUEUR = 4096;
constexpr int HS_MAX_PROFONDEUR = 64;
constexpr size_t HS_MAX_SYMBOLES = 64;
constexpr size_t HS_MAX_NOEUDS = 50000;
constexpr int HS_MAX_ORDRE_DERIVEE = 20;
constexpr long HS_MAX_EXPOSANT_ENTIER = 10000;
constexpr long HS_MAX_EXPOSANT_DEVELOPPER = 500;
constexpr size_t HS_MAX_CHIFFRES_ENTIER = 300000; /* ~10^6 bits */

#if defined(__EMSCRIPTEN__)
static std::string g_derniere_erreur;
#else
static thread_local std::string g_derniere_erreur;
#endif

void fixer_erreur(const std::string &msg) {
  g_derniere_erreur = msg;
}

void effacer_erreur() {
  g_derniere_erreur.clear();
}

char *dupliquer_cstr(const std::string &s) {
  char *out = (char *)std::malloc(s.size() + 1);
  if (!out) {
    fixer_erreur("memoire insuffisante pour formater la formule.");
    return nullptr;
  }
  std::memcpy(out, s.c_str(), s.size() + 1);
  return out;
}

/** Compte les noeuds d'un arbre SymEngine en s'arretant des que limite est depassee. */
size_t compter_noeuds(const RCP<const Basic> &e, size_t limite) {
  std::vector<RCP<const Basic>> pile;
  pile.push_back(e);
  size_t n = 0;
  while (!pile.empty()) {
    auto cur = pile.back();
    pile.pop_back();
    n++;
    if (n > limite) return n;
    for (const auto &arg : cur->get_args()) {
      pile.push_back(arg);
    }
  }
  return n;
}

bool verifier_taille_entier(const integer_class &val) {
  std::string s = val.str();
  if (!s.empty() && s[0] == '-') s.erase(0, 1);
  return s.size() <= HS_MAX_CHIFFRES_ENTIER;
}

/** Imprimeur texte lisible Humalis : ^ au lieu de **, e, infini, ln, abs. */
class HumalisStrPrinter : public BaseVisitor<HumalisStrPrinter, StrPrinter> {
public:
  using StrPrinter::bvisit;

  void _print_pow(std::ostringstream &o, const RCP<const Basic> &a, const RCP<const Basic> &b) override {
    if (eq(*b, *rational(1, 2))) {
      o << "sqrt(" << apply(a) << ")";
      return;
    }
    if (eq(*b, *rational(-1, 2))) {
      o << "1/sqrt(" << apply(a) << ")";
      return;
    }
    if (eq(*b, *minus_one)) {
      o << "1/" << parenthesizeLT(a, PrecedenceEnum::Pow);
      return;
    }
    o << parenthesizeLE(a, PrecedenceEnum::Pow) << "^" << parenthesizeLT(b, PrecedenceEnum::Pow);
  }

  void bvisit(const Constant &x) {
    if (x.get_name() == "E") {
      str_ = "e";
    } else {
      str_ = x.get_name();
    }
  }

  void bvisit(const Infty &x) {
    if (x.is_negative_infinity()) str_ = "-infini";
    else if (x.is_positive_infinity()) str_ = "infini";
    else str_ = "infini";
  }

  void bvisit(const Log &x) {
    str_ = "ln(" + apply(x.get_arg()) + ")";
  }

  void bvisit(const Abs &x) {
    str_ = "abs(" + apply(x.get_arg()) + ")";
  }
};

std::string imprimer_texte_humalis(const Basic &b) {
  HumalisStrPrinter p;
  std::string s = p.apply(b);
  /* Securite si un sous-visiteur de base a emis ** */
  size_t pos = 0;
  while ((pos = s.find("**", pos)) != std::string::npos) {
    s.replace(pos, 2, "^");
    pos += 1;
  }
  return s;
}

/** Verifie qu'un developpement ne va pas exploser (exposant trop grand sur une somme). */
bool verifier_developpement_sur(const RCP<const Basic> &e, std::string &raison) {
  if (compter_noeuds(e, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) {
    raison = "la formule depasse le plafond de taille autorise (50 000 noeuds).";
    return false;
  }
  std::vector<RCP<const Basic>> pile;
  pile.push_back(e);
  while (!pile.empty()) {
    auto cur = pile.back();
    pile.pop_back();
    if (is_a<Pow>(*cur)) {
      const auto &pw = down_cast<const Pow &>(*cur);
      auto base = pw.get_base();
      auto exp = pw.get_exp();
      if (is_a<Integer>(*exp)) {
        const auto &ie = down_cast<const Integer &>(*exp);
        integer_class abs_e = ie.as_integer_class();
        if (abs_e < 0) abs_e = -abs_e;
        if (is_a<Add>(*base)) {
          size_t nb_termes = base->get_args().size();
          if (abs_e > HS_MAX_EXPOSANT_DEVELOPPER || (nb_termes >= 3 && abs_e > 40) || (nb_termes >= 4 && abs_e > 15)) {
            raison = "l'exposant est trop grand pour developper cette formule sans explosion memoire.";
            return false;
          }
        }
      }
    }
    for (const auto &arg : cur->get_args()) pile.push_back(arg);
  }
  return true;
}

/** Reecrit exp(ln(u)) -> u et ln(exp(u)) -> u (constantes reelles / puissances de e) pour l'equivalence. */
class NormaliseurExpLn : public BaseVisitor<NormaliseurExpLn> {
public:
  RCP<const Basic> res;

  RCP<const Basic> appliquer(const RCP<const Basic> &x) {
    x->accept(*this);
    return res;
  }

  void bvisit(const Pow &x) {
    auto b = appliquer(x.get_base());
    auto e = appliquer(x.get_exp());
    if (eq(*b, *E)) {
      if (is_a<Log>(*e)) {
        res = down_cast<const Log &>(*e).get_arg();
        return;
      }
      if (is_a<Mul>(*e)) {
        const auto &m = down_cast<const Mul &>(*e);
        RCP<const Basic> log_arg;
        vec_basic autres;
        if (!eq(*m.get_coef(), *one)) autres.push_back(m.get_coef());
        int nb_log = 0;
        for (const auto &kv : m.get_dict()) {
          if (is_a<Log>(*kv.first) && eq(*kv.second, *one) && nb_log == 0) {
            log_arg = down_cast<const Log &>(*kv.first).get_arg();
            nb_log++;
          } else {
            autres.push_back(eq(*kv.second, *one) ? kv.first : pow(kv.first, kv.second));
          }
        }
        if (nb_log == 1) {
          auto expo = autres.empty() ? RCP<const Basic>(one) : mul(autres);
          res = pow(log_arg, expo);
          return;
        }
      }
      if (is_a<Add>(*e)) {
        bool a_log = false;
        for (const auto &t : e->get_args()) {
          if (is_a<Log>(*t) || is_a<Mul>(*t)) {
            std::vector<RCP<const Basic>> p = {t};
            while (!p.empty()) {
              auto cur = p.back(); p.pop_back();
              if (is_a<Log>(*cur)) { a_log = true; break; }
              for (const auto &a : cur->get_args()) p.push_back(a);
            }
          }
          if (a_log) break;
        }
        if (a_log) {
          vec_basic prods;
          for (const auto &t : e->get_args()) prods.push_back(appliquer(exp(t)));
          res = mul(prods);
          return;
        }
      }
    }
    if ((eq(*e, *rational(1, 2)) || eq(*e, *rational(-1, 2))) && is_a<Integer>(*b)) {
      integer_class n = down_cast<const Integer &>(*b).as_integer_class();
      if (n > 1 && n <= integer_class(1000000000000LL)) {
        long long nv = std::stoll(n.str());
        long long k = 1;
        long long r = nv;
        for (long long p = 2; p * p <= r && p <= 1000000LL; p += (p == 2 ? 1 : 2)) {
          while (r % (p * p) == 0) { r /= (p * p); k *= p; }
        }
        if (k > 1) {
          RCP<const Basic> sq = (r == 1) ? RCP<const Basic>(integer(k)) : mul(integer(k), sqrt(integer(r)));
          res = eq(*e, *rational(1, 2)) ? sq : div(one, sq);
          return;
        }
      }
    }
    res = pow(b, e);
  }

  void bvisit(const Log &x) {
    auto a = appliquer(x.get_arg());
    if (eq(*a, *E)) { res = one; return; }
    if (is_a<Pow>(*a)) {
      const auto &pw = down_cast<const Pow &>(*a);
      if (eq(*pw.get_base(), *E)) {
        res = pw.get_exp();
        return;
      }
    }
    res = log(a);
  }

  void bvisit(const Add &x) {
    vec_basic args;
    for (const auto &a : x.get_args()) args.push_back(appliquer(a));
    res = add(args);
  }

  void bvisit(const Mul &x) {
    vec_basic args;
    for (const auto &a : x.get_args()) args.push_back(appliquer(a));
    res = mul(args);
  }

  void bvisit(const Sin &x) { res = sin(appliquer(x.get_arg())); }
  void bvisit(const Cos &x) { res = cos(appliquer(x.get_arg())); }
  void bvisit(const Tan &x) { res = tan(appliquer(x.get_arg())); }
  void bvisit(const Abs &x) { res = abs(appliquer(x.get_arg())); }
  void bvisit(const Basic &x) { res = x.rcp_from_this(); }
};

/** Reecrit sin/cos/tan via exponentielles complexes pour trancher les identites trigonometriques exactes. */
class ReecrivainTrigo : public BaseVisitor<ReecrivainTrigo> {
public:
  bool a_trigo = false;
  RCP<const Basic> res;

  /* Calcule exp(I * u) en distribuant sur les sommes et en evaluant les angles constants (ex. pi/4). */
  RCP<const Basic> exp_imag(const RCP<const Basic> &u) {
    auto ue = expand(u);
    if (is_a<Add>(*ue)) {
      vec_basic prods;
      for (const auto &t : ue->get_args()) prods.push_back(exp_imag(t));
      return mul(prods);
    }
    if (free_symbols(*ue).empty()) {
      auto c = cos(ue);
      auto s = sin(ue);
      /* Si SymEngine connait la valeur exacte de cos(ue) et sin(ue) (ex. pi/4, pi/3, pi/2) */
      if (!is_a<Cos>(*c) && !is_a<Sin>(*s)) {
        return add(c, mul(I, s));
      }
    }
    return exp(mul(I, ue));
  }

  RCP<const Basic> appliquer(const RCP<const Basic> &x) {
    x->accept(*this);
    return res;
  }

  void bvisit(const Sin &x) {
    a_trigo = true;
    auto u = appliquer(x.get_arg());
    res = div(sub(exp_imag(u), exp_imag(neg(u))), mul(integer(2), I));
  }

  void bvisit(const Cos &x) {
    a_trigo = true;
    auto u = appliquer(x.get_arg());
    res = div(add(exp_imag(u), exp_imag(neg(u))), integer(2));
  }

  void bvisit(const Tan &x) {
    a_trigo = true;
    auto u = appliquer(x.get_arg());
    auto ep = exp_imag(u);
    auto em = exp_imag(neg(u));
    res = div(sub(ep, em), mul(I, add(ep, em)));
  }

  void bvisit(const Add &x) {
    vec_basic args;
    for (const auto &a : x.get_args()) args.push_back(appliquer(a));
    res = add(args);
  }

  void bvisit(const Mul &x) {
    vec_basic args;
    for (const auto &a : x.get_args()) args.push_back(appliquer(a));
    res = mul(args);
  }

  void bvisit(const Pow &x) {
    res = pow(appliquer(x.get_base()), appliquer(x.get_exp()));
  }

  void bvisit(const Log &x) {
    res = log(appliquer(x.get_arg()));
  }

  void bvisit(const Abs &x) {
    res = abs(appliquer(x.get_arg()));
  }

  void bvisit(const Basic &x) {
    res = x.rcp_from_this();
  }
};

RCP<const Basic> construire_decimal_exact(const std::string &brut, std::string &erreur) {
  std::string s;
  s.reserve(brut.size());
  for (char c : brut) {
    if (c == ' ' || c == '_') continue;
    s.push_back(c == ',' ? '.' : c);
  }
  if (s.empty()) {
    erreur = "nombre vide dans la formule.";
    return {};
  }
  bool neg_sign = false;
  size_t i = 0;
  if (s[i] == '+') i++;
  else if (s[i] == '-') { neg_sign = true; i++; }

  std::string chiffres;
  size_t decimales = 0;
  bool vu_point = false;
  bool vu_chiffre = false;
  for (; i < s.size(); i++) {
    char c = s[i];
    if (c >= '0' && c <= '9') {
      chiffres.push_back(c);
      vu_chiffre = true;
      if (vu_point) decimales++;
    } else if (c == '.' && !vu_point) {
      vu_point = true;
    } else {
      erreur = "nombre mal forme dans la formule : « " + brut + " ».";
      return {};
    }
  }
  if (!vu_chiffre) {
    erreur = "nombre mal forme dans la formule : « " + brut + " ».";
    return {};
  }
  if (chiffres.size() > HS_MAX_CHIFFRES_ENTIER || decimales > 10000) {
    erreur = "le nombre depasse la taille maximale autorisee.";
    return {};
  }
  /* Retire les zeros en tete */
  size_t first_nz = chiffres.find_first_not_of('0');
  if (first_nz == std::string::npos) return zero;
  chiffres = chiffres.substr(first_nz);
  if (neg_sign) chiffres.insert(chiffres.begin(), '-');
  integer_class num(chiffres);
  if (decimales == 0) return integer(num);
  std::string den_str = "1" + std::string(decimales, '0');
  integer_class den(den_str);
  return Rational::from_two_ints(*integer(num), *integer(den));
}

/** Parseur recursif descendant sur et borne pour « lire formule "..." ». */
class ParseurFormule {
  const std::string &src_;
  size_t pos_ = 0;
  int prof_ = 0;
  std::set<std::string> symboles_;
  std::string erreur_;

  void sauter_espaces() {
    while (pos_ < src_.size() && std::isspace(static_cast<unsigned char>(src_[pos_]))) pos_++;
  }

  bool fin() {
    sauter_espaces();
    return pos_ >= src_.size();
  }

  char courant() {
    sauter_espaces();
    return pos_ < src_.size() ? src_[pos_] : '\\0';
  }

  static bool est_debut_ident(unsigned char c) {
    return std::isalpha(c) || c == '_' || c >= 0x80;
  }

  static bool est_suite_ident(unsigned char c) {
    return std::isalnum(c) || c == '_' || c >= 0x80;
  }

  RCP<const Basic> parse_expr() {
    auto g = parse_terme();
    if (g.is_null()) return {};
    for (;;) {
      char c = courant();
      if (c == '+') {
        pos_++;
        auto d = parse_terme();
        if (d.is_null()) return {};
        g = add(g, d);
      } else if (c == '-') {
        pos_++;
        auto d = parse_terme();
        if (d.is_null()) return {};
        g = sub(g, d);
      } else {
        break;
      }
    }
    return g;
  }

  RCP<const Basic> parse_terme() {
    auto g = parse_unaire();
    if (g.is_null()) return {};
    for (;;) {
      char c = courant();
      if (c == '*') {
        if (pos_ + 1 < src_.size() && src_[pos_ + 1] == '*') {
          erreur_ = "pour une puissance, ecrivez « ^ » plutot que « ** ».";
          return {};
        }
        pos_++;
        auto d = parse_unaire();
        if (d.is_null()) return {};
        g = mul(g, d);
      } else if (c == '/') {
        pos_++;
        auto d = parse_unaire();
        if (d.is_null()) return {};
        if (eq(*d, *zero)) {
          erreur_ = "division par zero dans la formule.";
          return {};
        }
        g = div(g, d);
      } else {
        break;
      }
    }
    return g;
  }

  RCP<const Basic> parse_unaire() {
    char c = courant();
    if (c == '+') {
      pos_++;
      if (++prof_ > HS_MAX_PROFONDEUR) {
        erreur_ = "la formule est trop profondement imbriquee (maximum 64 niveaux).";
        return {};
      }
      auto v = parse_unaire();
      prof_--;
      return v;
    }
    if (c == '-') {
      pos_++;
      if (++prof_ > HS_MAX_PROFONDEUR) {
        erreur_ = "la formule est trop profondement imbriquee (maximum 64 niveaux).";
        return {};
      }
      auto v = parse_unaire();
      prof_--;
      if (v.is_null()) return {};
      return neg(v);
    }
    return parse_puissance();
  }

  RCP<const Basic> parse_puissance() {
    auto base = parse_primaire();
    if (base.is_null()) return {};
    if (courant() == '^') {
      pos_++;
      if (++prof_ > HS_MAX_PROFONDEUR) {
        erreur_ = "la formule est trop profondement imbriquee (maximum 64 niveaux).";
        return {};
      }
      auto exp = parse_unaire();
      prof_--;
      if (exp.is_null()) return {};
      /* Garde-fou contre les entiers astronomiques comme 2^(2^100). */
      if (is_a<Integer>(*base) && is_a<Integer>(*exp)) {
        const auto &ib = down_cast<const Integer &>(*base);
        const auto &ie = down_cast<const Integer &>(*exp);
        integer_class ab = ib.as_integer_class();
        if (ab < 0) ab = -ab;
        integer_class ae = ie.as_integer_class();
        if (ae < 0) ae = -ae;
        if (ab > 1 && ae > HS_MAX_EXPOSANT_ENTIER) {
          erreur_ = "l'exposant est trop grand : le resultat depasserait la taille maximale autorisee.";
          return {};
        }
      }
      if (eq(*base, *zero) && is_a_Number(*exp) && down_cast<const Number &>(*exp).is_negative()) {
        erreur_ = "division par zero (puissance negative de 0) dans la formule.";
        return {};
      }
      auto r = pow(base, exp);
      if (is_a<Integer>(*r) && !verifier_taille_entier(down_cast<const Integer &>(*r).as_integer_class())) {
        erreur_ = "l'entier produit depasse la taille maximale autorisee.";
        return {};
      }
      return r;
    }
    return base;
  }

  RCP<const Basic> parse_primaire() {
    sauter_espaces();
    if (pos_ >= src_.size()) {
      erreur_ = "la formule s'arrete de facon inattendue.";
      return {};
    }
    char c = src_[pos_];
    if (c == '(') {
      pos_++;
      if (++prof_ > HS_MAX_PROFONDEUR) {
        erreur_ = "la formule est trop profondement imbriquee (maximum 64 niveaux).";
        return {};
      }
      auto interieur = parse_expr();
      prof_--;
      if (interieur.is_null()) return {};
      if (courant() != ')') {
        erreur_ = "il manque une parenthese fermante « ) » dans la formule.";
        return {};
      }
      pos_++;
      return interieur;
    }

    if (std::isdigit(static_cast<unsigned char>(c)) || c == '.') {
      size_t debut = pos_;
      bool vu_point = false;
      while (pos_ < src_.size()) {
        char ch = src_[pos_];
        if (std::isdigit(static_cast<unsigned char>(ch))) {
          pos_++;
        } else if ((ch == '.' || ch == ',') && !vu_point && pos_ + 1 < src_.size() && std::isdigit(static_cast<unsigned char>(src_[pos_ + 1]))) {
          vu_point = true;
          pos_++;
        } else {
          break;
        }
      }
      std::string nb = src_.substr(debut, pos_ - debut);
      return construire_decimal_exact(nb, erreur_);
    }

    if (est_debut_ident(static_cast<unsigned char>(c))) {
      size_t debut = pos_;
      while (pos_ < src_.size() && est_suite_ident(static_cast<unsigned char>(src_[pos_]))) pos_++;
      std::string nom = src_.substr(debut, pos_ - debut);

      /* Constantes exactes */
      if (nom == "pi") return pi;
      if (nom == "e") return E;
      if (nom == "infini") return Inf;
      if (nom == "I") return I;

      /* Fonctions elementaires */
      auto est_fn = [&](const std::string &n) {
        return n == "sin" || n == "cos" || n == "tan" || n == "exp" || n == "ln" || n == "log" || n == "sqrt" || n == "racine" || n == "abs" || n == "atan" || n == "asin" || n == "acos";
      };
      if (courant() == '(') {
        if (!est_fn(nom)) {
          erreur_ = "fonction inconnue « " + nom + " » dans la formule (fonctions acceptees : sin, cos, tan, exp, ln, log, racine, sqrt, abs, atan, asin, acos).";
          return {};
        }
        pos_++; /* '(' */
        if (++prof_ > HS_MAX_PROFONDEUR) {
          erreur_ = "la formule est trop profondement imbriquee (maximum 64 niveaux).";
          return {};
        }
        auto arg = parse_expr();
        prof_--;
        if (arg.is_null()) return {};
        if (courant() != ')') {
          erreur_ = "il manque une parenthese fermante « ) » apres l'argument de « " + nom + " ».";
          return {};
        }
        pos_++; /* ')' */
        if (nom == "sin") return sin(arg);
        if (nom == "cos") return cos(arg);
        if (nom == "tan") return tan(arg);
        if (nom == "exp") return exp(arg);
        if (nom == "ln" || nom == "log") return log(arg);
        if (nom == "sqrt" || nom == "racine") return sqrt(arg);
        if (nom == "abs") return abs(arg);
        if (nom == "atan") return atan(arg);
        if (nom == "asin") return asin(arg);
        if (nom == "acos") return acos(arg);
      } else if (est_fn(nom)) {
        erreur_ = "ecrivez des parentheses apres « " + nom + " » : " + nom + "(x).";
        return {};
      }

      symboles_.insert(nom);
      if (symboles_.size() > HS_MAX_SYMBOLES) {
        erreur_ = "la formule contient trop de symboles distincts (maximum 64).";
        return {};
      }
      return symbol(nom);
    }

    erreur_ = std::string("caractere inattendu « ") + c + " » dans la formule.";
    return {};
  }

public:
  explicit ParseurFormule(const std::string &s) : src_(s) {}

  RCP<const Basic> analyser() {
    if (src_.size() > HS_MAX_LONGUEUR) {
      erreur_ = "la formule depasse la longueur maximale autorisee (4 096 caracteres).";
      return {};
    }
    if (fin()) {
      erreur_ = "la formule est vide.";
      return {};
    }
    auto e = parse_expr();
    if (e.is_null()) return {};
    if (!fin()) {
      char c = courant();
      erreur_ = std::string("suite inattendue dans la formule a partir de « ") + c + " » (pensez au signe « * » pour multiplier).";
      return {};
    }
    if (compter_noeuds(e, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) {
      erreur_ = "la formule depasse la taille maximale autorisee.";
      return {};
    }
    return e;
  }

  const std::string &erreur() const { return erreur_; }
};

} // namespace

struct HSFormule {
  RCP<const Basic> expr;
};

static HSFormule *envelopper(const RCP<const Basic> &e) {
  if (e.is_null()) return nullptr;
  auto *f = new (std::nothrow) HSFormule{e};
  if (!f) fixer_erreur("memoire insuffisante.");
  return f;
}

extern "C" {

const char *hs_version_symengine(void) {
  return SYMENGINE_VERSION;
}

const char *hs_derniere_erreur(void) {
  return g_derniere_erreur.c_str();
}

void hs_effacer_erreur(void) {
  effacer_erreur();
}

void hs_liberer(HSFormule *f) {
  delete f;
}

HSFormule *hs_cloner(const HSFormule *f) {
  effacer_erreur();
  if (!f) {
    fixer_erreur("formule nulle.");
    return nullptr;
  }
  return envelopper(f->expr);
}

void hs_liberer_texte(char *s) {
  std::free(s);
}

HSFormule *hs_symbole(const char *nom) {
  effacer_erreur();
  if (!nom || nom[0] == '\\0') {
    fixer_erreur("le nom du symbole est vide.");
    return nullptr;
  }
  try {
    return envelopper(symbol(std::string(nom)));
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible de creer le symbole : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_entier_texte(const char *chiffres) {
  effacer_erreur();
  if (!chiffres || chiffres[0] == '\\0') {
    fixer_erreur("entier vide.");
    return nullptr;
  }
  try {
    std::string err;
    auto e = construire_decimal_exact(chiffres, err);
    if (e.is_null()) {
      fixer_erreur(err);
      return nullptr;
    }
    return envelopper(e);
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("entier invalide : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_rationnel_texte(const char *num, const char *den) {
  effacer_erreur();
  if (!num || !den || num[0] == '\\0' || den[0] == '\\0') {
    fixer_erreur("fraction invalide.");
    return nullptr;
  }
  try {
    integer_class n(num);
    integer_class d(den);
    if (d == 0) {
      fixer_erreur("division par zero dans la formule.");
      return nullptr;
    }
    if (!verifier_taille_entier(n) || !verifier_taille_entier(d)) {
      fixer_erreur("le nombre depasse la taille maximale autorisee.");
      return nullptr;
    }
    return envelopper(Rational::from_two_ints(*integer(n), *integer(d)));
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("fraction invalide : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_decimal_texte(const char *ecriture) {
  effacer_erreur();
  if (!ecriture || ecriture[0] == '\\0') {
    fixer_erreur("nombre vide.");
    return nullptr;
  }
  try {
    std::string err;
    auto e = construire_decimal_exact(ecriture, err);
    if (e.is_null()) {
      fixer_erreur(err);
      return nullptr;
    }
    return envelopper(e);
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("nombre decimal invalide : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_nombre_double(double v) {
  effacer_erreur();
  if (std::isnan(v)) {
    fixer_erreur("un nombre NaN ne peut pas entrer dans une formule.");
    return nullptr;
  }
  if (std::isinf(v)) {
    return envelopper(v > 0 ? RCP<const Basic>(Inf) : RCP<const Basic>(NegInf));
  }
  if (v == 0.0) return envelopper(zero);
  if (std::floor(v) == v && std::fabs(v) < 9007199254740992.0) {
    long long iv = static_cast<long long>(v);
    return envelopper(integer(iv));
  }
  /* Convertit en decimal court exact (%.15g -> rationnel) pour garder 0.5 == 1/2, 0.25 == 1/4, 1.5 == 3/2. */
  char buf[64];
  std::snprintf(buf, sizeof(buf), "%.15g", v);
  /* Gestion d'une eventuelle notation scientifique */
  std::string s(buf);
  auto pos_e = s.find_first_of("eE");
  if (pos_e != std::string::npos) {
    std::string mant = s.substr(0, pos_e);
    int exp10 = std::atoi(s.substr(pos_e + 1).c_str());
    std::string err;
    auto m = construire_decimal_exact(mant, err);
    if (m.is_null()) { fixer_erreur(err); return nullptr; }
    if (exp10 >= 0 && exp10 <= 308) {
      std::string p10 = "1" + std::string(static_cast<size_t>(exp10), '0');
      return envelopper(mul(m, integer(integer_class(p10))));
    }
    if (exp10 < 0 && exp10 >= -308) {
      std::string p10 = "1" + std::string(static_cast<size_t>(-exp10), '0');
      return envelopper(div(m, integer(integer_class(p10))));
    }
    return envelopper(real_double(v));
  }
  std::string err;
  auto r = construire_decimal_exact(s, err);
  if (r.is_null()) { fixer_erreur(err); return nullptr; }
  return envelopper(r);
}

HSFormule *hs_constante(int genre) {
  effacer_erreur();
  switch (genre) {
    case HS_CONST_PI: return envelopper(pi);
    case HS_CONST_E: return envelopper(E);
    case HS_CONST_INFINI: return envelopper(Inf);
    case HS_CONST_MOINS_INFINI: return envelopper(NegInf);
    default:
      fixer_erreur("constante symbolique inconnue.");
      return nullptr;
  }
}

HSFormule *hs_oppose(const HSFormule *a) {
  effacer_erreur();
  if (!a) { fixer_erreur("formule nulle."); return nullptr; }
  try {
    return envelopper(neg(a->expr));
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("erreur symbolique : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_ajouter(const HSFormule *a, const HSFormule *b) {
  effacer_erreur();
  if (!a || !b) { fixer_erreur("formule nulle."); return nullptr; }
  try {
    auto r = add(a->expr, b->expr);
    if (compter_noeuds(r, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) {
      fixer_erreur("la formule depasse la taille maximale autorisee.");
      return nullptr;
    }
    return envelopper(r);
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("erreur d'addition symbolique : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_soustraire(const HSFormule *a, const HSFormule *b) {
  effacer_erreur();
  if (!a || !b) { fixer_erreur("formule nulle."); return nullptr; }
  try {
    auto r = sub(a->expr, b->expr);
    if (compter_noeuds(r, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) {
      fixer_erreur("la formule depasse la taille maximale autorisee.");
      return nullptr;
    }
    return envelopper(r);
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("erreur de soustraction symbolique : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_multiplier(const HSFormule *a, const HSFormule *b) {
  effacer_erreur();
  if (!a || !b) { fixer_erreur("formule nulle."); return nullptr; }
  try {
    auto r = mul(a->expr, b->expr);
    if (compter_noeuds(r, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) {
      fixer_erreur("la formule depasse la taille maximale autorisee.");
      return nullptr;
    }
    return envelopper(r);
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("erreur de multiplication symbolique : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_diviser(const HSFormule *a, const HSFormule *b) {
  effacer_erreur();
  if (!a || !b) { fixer_erreur("formule nulle."); return nullptr; }
  try {
    if (eq(*b->expr, *zero)) {
      fixer_erreur("division par zero dans la formule.");
      return nullptr;
    }
    auto r = div(a->expr, b->expr);
    if (compter_noeuds(r, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) {
      fixer_erreur("la formule depasse la taille maximale autorisee.");
      return nullptr;
    }
    return envelopper(r);
  } catch (const DivisionByZeroError &) {
    fixer_erreur("division par zero dans la formule.");
    return nullptr;
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("erreur de division symbolique : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_puissance(const HSFormule *base, const HSFormule *exposant) {
  effacer_erreur();
  if (!base || !exposant) { fixer_erreur("formule nulle."); return nullptr; }
  try {
    if (is_a<Integer>(*base->expr) && is_a<Integer>(*exposant->expr)) {
      const auto &ib = down_cast<const Integer &>(*base->expr);
      const auto &ie = down_cast<const Integer &>(*exposant->expr);
      integer_class ab = ib.as_integer_class();
      if (ab < 0) ab = -ab;
      integer_class ae = ie.as_integer_class();
      if (ae < 0) ae = -ae;
      if (ab > 1 && ae > HS_MAX_EXPOSANT_ENTIER) {
        fixer_erreur("l'exposant est trop grand : le resultat depasserait la taille maximale autorisee.");
        return nullptr;
      }
    }
    if (eq(*base->expr, *zero) && is_a_Number(*exposant->expr) && down_cast<const Number &>(*exposant->expr).is_negative()) {
      fixer_erreur("division par zero (puissance negative de 0) dans la formule.");
      return nullptr;
    }
    auto r = pow(base->expr, exposant->expr);
    if (is_a<Integer>(*r) && !verifier_taille_entier(down_cast<const Integer &>(*r).as_integer_class())) {
      fixer_erreur("l'entier produit depasse la taille maximale autorisee.");
      return nullptr;
    }
    return envelopper(r);
  } catch (const DivisionByZeroError &) {
    fixer_erreur("division par zero dans la formule.");
    return nullptr;
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("erreur de puissance symbolique : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_fonction_unaire(int fn, const HSFormule *a) {
  effacer_erreur();
  if (!a) { fixer_erreur("formule nulle."); return nullptr; }
  try {
    RCP<const Basic> r;
    switch (fn) {
      case HS_FN_SIN: r = sin(a->expr); break;
      case HS_FN_COS: r = cos(a->expr); break;
      case HS_FN_TAN: r = tan(a->expr); break;
      case HS_FN_EXP: r = exp(a->expr); break;
      case HS_FN_LN: r = log(a->expr); break;
      case HS_FN_SQRT: r = sqrt(a->expr); break;
      case HS_FN_ABS: r = abs(a->expr); break;
      default:
        fixer_erreur("fonction symbolique inconnue.");
        return nullptr;
    }
    return envelopper(r);
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("erreur symbolique : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_lire_formule(const char *texte) {
  effacer_erreur();
  if (!texte) {
    fixer_erreur("la formule est vide.");
    return nullptr;
  }
  try {
    std::string s(texte);
    ParseurFormule p(s);
    auto e = p.analyser();
    if (e.is_null()) {
      fixer_erreur(p.erreur());
      return nullptr;
    }
    return envelopper(e);
  } catch (const DivisionByZeroError &) {
    fixer_erreur("division par zero dans la formule.");
    return nullptr;
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("formule invalide : ") + ex.what());
    return nullptr;
  }
}

char *hs_en_texte(const HSFormule *f) {
  effacer_erreur();
  if (!f) { fixer_erreur("formule nulle."); return nullptr; }
  try {
    return dupliquer_cstr(imprimer_texte_humalis(*f->expr));
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible d'afficher la formule : ") + ex.what());
    return nullptr;
  }
}

char *hs_en_latex(const HSFormule *f) {
  effacer_erreur();
  if (!f) { fixer_erreur("formule nulle."); return nullptr; }
  try {
    return dupliquer_cstr(latex(*f->expr));
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible de convertir la formule en LaTeX : ") + ex.what());
    return nullptr;
  }
}

int hs_est_symbole(const HSFormule *f) {
  if (!f || f->expr.is_null()) return 0;
  return is_a<Symbol>(*f->expr) ? 1 : 0;
}

HSFormule *hs_derivee(const HSFormule *f, const HSFormule *var, int ordre) {
  effacer_erreur();
  if (!f || !var) { fixer_erreur("formule ou symbole manquant pour la derivee."); return nullptr; }
  if (!is_a<Symbol>(*var->expr)) {
    fixer_erreur("« par rapport a » attend un symbole (ex. x), pas une expression composee.");
    return nullptr;
  }
  if (ordre < 1) {
    fixer_erreur("l'ordre d'une derivee doit etre un entier superieur ou egal a 1.");
    return nullptr;
  }
  if (ordre > HS_MAX_ORDRE_DERIVEE) {
    fixer_erreur("l'ordre d'une derivee ne peut pas depasser 20.");
    return nullptr;
  }
  try {
    auto sym = rcp_static_cast<const Symbol>(var->expr);
    auto cur = f->expr;
    for (int i = 0; i < ordre; i++) {
      cur = cur->diff(sym);
      if (compter_noeuds(cur, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) {
        fixer_erreur("la derivee depasse la taille maximale autorisee (50 000 noeuds).");
        return nullptr;
      }
    }
    return envelopper(cur);
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible de calculer la derivee : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_developper(const HSFormule *f) {
  effacer_erreur();
  if (!f) { fixer_erreur("formule nulle."); return nullptr; }
  try {
    std::string raison;
    if (!verifier_developpement_sur(f->expr, raison)) {
      fixer_erreur(raison);
      return nullptr;
    }
    auto r = expand(f->expr);
    if (compter_noeuds(r, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) {
      fixer_erreur("la formule developpee depasse la taille maximale autorisee (50 000 noeuds).");
      return nullptr;
    }
    return envelopper(r);
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible de developper la formule : ") + ex.what());
    return nullptr;
  }
}

HSFormule *hs_substituer(const HSFormule *f, int nb, const HSFormule *const *anciens, const HSFormule *const *nouveaux) {
  effacer_erreur();
  if (!f) { fixer_erreur("formule nulle."); return nullptr; }
  if (nb < 0 || (nb > 0 && (!anciens || !nouveaux))) {
    fixer_erreur("parametres de substitution invalides.");
    return nullptr;
  }
  try {
    map_basic_basic m;
    for (int i = 0; i < nb; i++) {
      if (!anciens[i] || !nouveaux[i]) {
        fixer_erreur("formule nulle dans la substitution.");
        return nullptr;
      }
      if (!is_a<Symbol>(*anciens[i]->expr)) {
        fixer_erreur("« substituer » remplace un symbole (ex. x), pas une expression composee.");
        return nullptr;
      }
      m[anciens[i]->expr] = nouveaux[i]->expr;
    }
    /* SymEngine::subs applique le dictionnaire simultanement sur l'arbre. */
    auto r = f->expr->subs(m);
    if (compter_noeuds(r, HS_MAX_NOEUDS) > HS_MAX_NOEUDS) {
      fixer_erreur("la formule obtenue apres substitution depasse la taille maximale autorisee.");
      return nullptr;
    }
    return envelopper(r);
  } catch (const DivisionByZeroError &) {
    fixer_erreur("division par zero lors de la substitution.");
    return nullptr;
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible de substituer dans la formule : ") + ex.what());
    return nullptr;
  }
}

static int evaluer_en_double(const RCP<const Basic> &expr, double *sortie) {
  auto libres = free_symbols(*expr);
  if (!libres.empty()) {
    std::vector<std::string> noms;
    for (const auto &s : libres) noms.push_back(imprimer_texte_humalis(*s));
    std::sort(noms.begin(), noms.end());
    std::string liste;
    for (size_t i = 0; i < noms.size(); i++) {
      if (i > 0) liste += ", ";
      liste += "« " + noms[i] + " »";
    }
    if (noms.size() == 1) {
      fixer_erreur("impossible de calculer une valeur numerique : le symbole " + liste + " n'a pas de valeur.");
    } else {
      fixer_erreur("impossible de calculer une valeur numerique : les symboles " + liste + " n'ont pas de valeur.");
    }
    return 0;
  }
  try {
    if (is_a<Infty>(*expr)) {
      const auto &inf = down_cast<const Infty &>(*expr);
      if (inf.is_positive_infinity()) { *sortie = INFINITY; return 1; }
      if (inf.is_negative_infinity()) { *sortie = -INFINITY; return 1; }
      fixer_erreur("la valeur est un infini non reel.");
      return 0;
    }
    double v = eval_double(*expr);
    if (std::isnan(v)) {
      fixer_erreur("la formule n'a pas de valeur numerique reelle definie en ce point.");
      return 0;
    }
    if (v == 0.0) v = 0.0; /* Normalise -0.0 en 0.0 */
    *sortie = v;
    return 1;
  } catch (const DomainError &) {
    fixer_erreur("la formule est hors du domaine reel en ce point (ex. racine ou logarithme d'un nombre negatif).");
    return 0;
  } catch (const DivisionByZeroError &) {
    fixer_erreur("division par zero lors de l'evaluation numerique.");
    return 0;
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible d'evaluer numeriquement la formule : ") + ex.what());
    return 0;
  }
}

int hs_evaluer(const HSFormule *f, int nb, const HSFormule *const *vars, const HSFormule *const *vals, double *sortie) {
  effacer_erreur();
  if (!f || !sortie) { fixer_erreur("formule nulle."); return 0; }
  if (nb < 0 || (nb > 0 && (!vars || !vals))) {
    fixer_erreur("parametres d'evaluation invalides.");
    return 0;
  }
  try {
    map_basic_basic m;
    for (int i = 0; i < nb; i++) {
      if (!vars[i] || !vals[i]) { fixer_erreur("valeur manquante dans « evaluer »."); return 0; }
      if (!is_a<Symbol>(*vars[i]->expr)) {
        fixer_erreur("« evaluer … avec » attend des noms de symboles.");
        return 0;
      }
      m[vars[i]->expr] = vals[i]->expr;
    }
    auto remp = f->expr->subs(m);
    return evaluer_en_double(remp, sortie);
  } catch (const DivisionByZeroError &) {
    fixer_erreur("division par zero lors de l'evaluation.");
    return 0;
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible d'evaluer la formule : ") + ex.what());
    return 0;
  }
}

int hs_valeur_numerique(const HSFormule *f, double *sortie) {
  effacer_erreur();
  if (!f || !sortie) { fixer_erreur("formule nulle."); return 0; }
  return evaluer_en_double(f->expr, sortie);
}

int hs_est_equivalente(const HSFormule *a, const HSFormule *b) {
  effacer_erreur();
  if (!a || !b) { fixer_erreur("formule nulle."); return -1; }
  try {
    if (eq(*a->expr, *b->expr)) return 1;
    NormaliseurExpLn norm;
    auto diff = sub(norm.appliquer(a->expr), norm.appliquer(b->expr));
    if (eq(*diff, *zero)) return 1;

    std::string raison;
    if (!verifier_developpement_sur(diff, raison)) {
      fixer_erreur(raison);
      return -1;
    }

    auto de = expand(diff);
    if (eq(*de, *zero)) return 1;

    /* Mise au meme denominateur pour les fractions rationnelles */
    RCP<const Basic> num, den;
    as_numer_denom(de, outArg(num), outArg(den));
    if (verifier_developpement_sur(num, raison)) {
      if (eq(*expand(num), *zero)) return 1;
    }

    /* Simplification SymEngine */
    auto simp = simplify(de);
    if (eq(*simp, *zero)) return 1;
    if (verifier_developpement_sur(simp, raison)) {
      auto se = expand(simp);
      if (eq(*se, *zero)) return 1;
      as_numer_denom(se, outArg(num), outArg(den));
      if (verifier_developpement_sur(num, raison) && eq(*expand(num), *zero)) return 1;
    }

    /* Reecriture trigonometrique exacte par Euler */
    ReecrivainTrigo rt;
    auto trig = rt.appliquer(simp);
    if (rt.a_trigo && compter_noeuds(trig, HS_MAX_NOEUDS) <= HS_MAX_NOEUDS) {
      as_numer_denom(trig, outArg(num), outArg(den));
      if (verifier_developpement_sur(num, raison)) {
        auto ne = expand(num);
        if (eq(*ne, *zero)) return 1;
        if (eq(*expand(simplify(ne)), *zero)) return 1;
      }
    }

    return 0;
  } catch (const std::exception &ex) {
    fixer_erreur(std::string("impossible de comparer les formules : ") + ex.what());
    return -1;
  }
}

} // extern "C"
` + HUMALIS_SYMBOLIQUE_COUCHE_CPP + HUMALIS_SYMBOLIQUE_Y4_CPP + HUMALIS_SYMBOLIQUE_Y5_CPP;
