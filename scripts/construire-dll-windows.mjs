#!/usr/bin/env node
/**
 * Construit les DLL natives toutes prêtes de la cible Windows, pour x64 et ARM64, depuis macOS ou Linux.
 *
 * Chaque DLL contient son moteur en liaison statique et notre enveloppe C ; elle n'importe que des bibliothèques de
 * Windows (aucun « Visual C++ Redistributable » à installer). Moteur et enveloppe sont compilés par le même compilateur
 * (llvm-mingw), et seule une interface C en sort : l'ABI C++ de MSVC n'entre jamais en jeu.
 *
 *   node --experimental-loader ./scripts/charger-typescript.mjs scripts/construire-dll-windows.mjs [moteurs…] [options]
 *
 *   moteurs            optim ortools symbolique vision llama whisper onnx textures (tous par défaut)
 *   --architecture     x64 ou arm64 (les deux par défaut)
 *   --travail <dossier>  où construire (HUMALIS_CACHE/dll-windows-construction par défaut)
 *   --sortie <dossier>   où écrire les .dll.gz, les licences et empreintes.json (<travail>/sortie par défaut)
 *   --epingler         écrit la table des empreintes (src/cibles/windows/dll-pretes-empreintes.ts) ; seul, sans rien
 *                      reconstruire si la sortie est complète
 *   --revision <nom>   la révision des DLL, dans leur adresse (celle de la table par défaut)
 *   --emplois <n>      nombre de compilations en même temps (huit au plus par défaut)
 *   --garder           reprend une construction commencée au lieu de repartir de zéro
 *
 * Il faut : CMake 3.28 ou plus, tar, curl et (pour ONNX Runtime) Python 3. Le compilateur, Ninja et les sources sont
 * téléchargés une fois et vérifiés par leur empreinte SHA-256. Publier des DLL différentes demande une nouvelle révision (--revision) :
 * une version de Humalis déjà installée attend les empreintes de la sienne.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, homedir, platform } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { dossierCacheHumalis, preparerSourcesWhisper } from '../src/cibles/commun/whisper-natif.ts';
import { preparerSourcesOpenCv } from '../src/cibles/commun/vision-natif.ts';
import { preparerSourcesHighs } from '../src/cibles/commun/optim-natif.ts';
import { preparerEnTetesBoost, preparerSourcesSymEngine } from '../src/cibles/commun/symbolique-natif.ts';
import { VERSION_LLAMA_CPP, VERSION_ONNX_RUNTIME } from '../src/cibles/commun/ia-natif.ts';
import { assurerBasis, dossierCacheBasis } from '../src/cibles/commun/textures-natif.ts';
import { defautsImportations, lirePe } from './dll-windows/lire-pe.mjs';
import { isoler } from './dll-windows/isoler.mjs';
import { ENVELOPPES, empreinteDesSources } from './dll-windows/sources.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));

// ─── Outils et sources épinglés ──────────────────────────────────────────

export const VERSION_LLVM_MINGW = '20261202';
const LLVM_MINGW = {
  darwin: { nom: `llvm-mingw-${VERSION_LLVM_MINGW}-ucrt-macos-universal`, sha256: 'cbf33e0d169989c45f250c01e22f6db85471def1c53474a9b408419de2f2e4fa' },
  'linux-x64': { nom: `llvm-mingw-${VERSION_LLVM_MINGW}-ucrt-ubuntu-22.04-x86_64`, sha256: 'a6e2251b0e80035795726afe6b8f5be7c095826ff28434188ce18c4b82f0802b' },
  'linux-arm64': { nom: `llvm-mingw-${VERSION_LLVM_MINGW}-ucrt-ubuntu-22.04-aarch64`, sha256: 'b2cf20bc5e8ca2a1c9a15b4d060ab8de51cde47df4c98dd3eb4e7fab755bf4b7' },
};
const VERSION_NINJA = '1.13.2';
const NINJA = {
  darwin: { nom: 'ninja-mac.zip', sha256: 'c99048673aa765960a99cf10c6ddb9f1fad506099ff0a0e137ad8960a88f321b' },
  'linux-x64': { nom: 'ninja-linux.zip', sha256: '5749cbc4e668273514150a80e387a957f933c6ed3f5f11e03fb30955e2bbead6' },
  'linux-arm64': { nom: 'ninja-linux-aarch64.zip', sha256: 'fd2cacc8050a7f12a16a2e48f9e06fca5c14fc4c2bee2babb67b58be17a607fc' },
};
const SOURCES = {
  llama: {
    adresse: `https://github.com/ggml-org/llama.cpp/archive/refs/tags/${VERSION_LLAMA_CPP}.tar.gz`,
    sha256: '44bc8aee96c23a145b39ebf5da59bbea4c2480b8b21049da218c60b8b8c99a35',
    dossier: `llama.cpp-${VERSION_LLAMA_CPP}`,
  },
  ortools: {
    adresse: 'https://github.com/google/or-tools/archive/refs/tags/v9.15.tar.gz',
    sha256: '6395a00a97ff30af878ee8d7fd5ad0ab1c7844f7219182c6d71acbee1b5f3026',
    nom: 'or-tools-9.15.tar.gz',
    dossier: 'or-tools-9.15',
  },
  onnx: {
    adresse: `https://github.com/microsoft/onnxruntime/archive/refs/tags/v${VERSION_ONNX_RUNTIME}.tar.gz`,
    sha256: '8bb6dde72d89509b8c014a440bf113505d86af99e8f143da3de1a3feb8132561',
    nom: `onnxruntime-${VERSION_ONNX_RUNTIME}.tar.gz`,
    dossier: `onnxruntime-${VERSION_ONNX_RUNTIME}`,
  },
};

/** Les dépendances d'OR-Tools 9.15, aux versions de son cmake/dependencies/CMakeLists.txt, avec ses propres correctifs. */
const COMMIT_BZIP2 = '66c46b8c9436613fd81bc5d03f63a61933a4dcc3';
const DEPENDANCES_ORTOOLS = {
  ZLIB: { adresse: 'https://github.com/madler/zlib/releases/download/v1.3.1/zlib-1.3.1.tar.gz', sha256: '9a93b2b7dfdac77ceba5a558a580e74667dd6fede4585b91eefb60f03b72df23', dossier: 'zlib-1.3.1', correctif: 'ZLIB-v1.3.1.patch', licence: ['zlib', 'LICENSE'] },
  BZIP2: { adresse: `https://gitlab.com/bzip2/bzip2/-/archive/${COMMIT_BZIP2}/bzip2-${COMMIT_BZIP2}.tar.gz`, sha256: '3a4cff5f9d197e9e6c6138660afa6b1f9370df0bed135bd949243f6dfc83b3e1', dossier: `bzip2-${COMMIT_BZIP2}`, correctif: 'bzip2.patch', licence: ['bzip2', 'COPYING'] },
  ABSL: { adresse: 'https://github.com/abseil/abseil-cpp/releases/download/20250814.1/abseil-cpp-20250814.1.tar.gz', sha256: '1692f77d1739bacf3f94337188b78583cf09bab7e420d2dc6c5605a4f86785a1', dossier: 'abseil-cpp-20250814.1', correctif: 'abseil-cpp-20250814.1.patch', licence: ['Abseil (Apache 2.0)', 'LICENSE'] },
  PROTOBUF: { adresse: 'https://github.com/protocolbuffers/protobuf/releases/download/v33.1/protobuf-33.1.tar.gz', sha256: 'fda132cb0c86400381c0af1fe98bd0f775cb566cb247cdcc105e344e00acc30e', dossier: 'protobuf-33.1', correctif: 'protobuf-v33.1.patch', licence: ['Protocol Buffers', 'LICENSE'] },
  RE2: { adresse: 'https://github.com/google/re2/releases/download/2025-08-12/re2-2025-08-12.tar.gz', sha256: '2f3bec634c3e51ea1faf0d441e0a8718b73ef758d7020175ed7e352df3f6ae12', dossier: 're2-2025-08-12', correctif: 're2-2025-08-12.patch', licence: ['RE2', 'LICENSE'] },
  EIGEN3: { adresse: 'https://gitlab.com/libeigen/eigen/-/archive/3.4.0/eigen-3.4.0.tar.gz', sha256: '8586084f71f9bde545ee7fa6d00288b264a2b7ac3607b974e54d13e7162c1c72', dossier: 'eigen-3.4.0', correctif: 'eigen3-3.4.0.patch', licence: ['Eigen (MPL 2.0, sources : https://gitlab.com/libeigen/eigen, version 3.4.0)', 'COPYING.MPL2'] },
};
/** Le traducteur de Protocol Buffers, pour la machine qui construit. */
const PROTOC = {
  '33.1': {
    darwin: { nom: 'protoc-33.1-osx-universal_binary.zip', sha256: '58b485f719987cd541bd68b123f9fac47704ed36f410a4f70074e7bf2059d6b7' },
    'linux-x64': { nom: 'protoc-33.1-linux-x86_64.zip', sha256: 'f3340e28a83d1c637d8bafdeed92b9f7db6a384c26bca880a6e5217b40a4328b' },
    'linux-arm64': { nom: 'protoc-33.1-linux-aarch_64.zip', sha256: '6018147740548e0e0f764408c87f4cd040e6e1c1203e13aeacaf811892b604f3' },
  },
};

// ─── Arguments ───────────────────────────────────────────────────────────

const MOTEURS = ['optim', 'ortools', 'symbolique', 'vision', 'llama', 'whisper', 'onnx', 'textures'];
const arguments_ = process.argv.slice(2);
const option = (nom) => {
  const i = arguments_.indexOf(`--${nom}`);
  return i < 0 ? undefined : arguments_.splice(i, 2)[1];
};
const drapeau = (nom) => {
  const i = arguments_.indexOf(`--${nom}`);
  if (i >= 0) arguments_.splice(i, 1);
  return i >= 0;
};
const architectureDemandee = option('architecture');
const travail = resolve(option('travail') ?? join(dossierCacheHumalis(), 'dll-windows-construction'));
const sortie = resolve(option('sortie') ?? join(travail, 'sortie'));
const emploisDemandes = option('emplois');
const garder = drapeau('garder');
const epingler = drapeau('epingler');
const TABLE = join(ICI, '..', 'src', 'cibles', 'windows', 'dll-pretes-empreintes.ts');
const revision = option('revision') ?? /REVISION_DLL_WINDOWS = '(\w+)'/.exec(readFileSync(TABLE, 'utf8'))?.[1] ?? '1';
const inconnus = arguments_.filter((m) => !MOTEURS.includes(m));
if (inconnus.length > 0 || (architectureDemandee !== undefined && !['x64', 'arm64'].includes(architectureDemandee))) {
  console.error(`Moteurs : ${MOTEURS.join(', ')} ; architectures : x64, arm64. Pas reconnu : ${[...inconnus, ...(architectureDemandee && !['x64', 'arm64'].includes(architectureDemandee) ? [architectureDemandee] : [])].join(', ')}.`);
  process.exit(2);
}
const demandes = arguments_.length > 0 ? arguments_ : epingler && existsSync(join(sortie, 'empreintes.json')) ? [] : MOTEURS;
const architectures = architectureDemandee ? [architectureDemandee] : ['x64', 'arm64'];

// ─── Téléchargement vérifié ──────────────────────────────────────────────

const sha256 = (donnees) => createHash('sha256').update(donnees).digest('hex');
const dire = (m) => console.log(m);

function telecharger(adresse, empreinte, nom = adresse.split('/').pop()) {
  const dossier = join(travail, 'telecharges');
  const fichier = join(dossier, nom);
  if (existsSync(fichier) && sha256(readFileSync(fichier)) === empreinte) return fichier;
  mkdirSync(dossier, { recursive: true });
  dire(`Téléchargement de ${adresse}…`);
  const temporaire = `${fichier}.${process.pid}.part`;
  try {
    execFileSync('curl', ['-sSfL', '--proto', '=https', '--proto-redir', '=https', '-o', temporaire, adresse], { stdio: 'inherit' });
    const recue = sha256(readFileSync(temporaire));
    if (recue !== empreinte) {
      throw new Error(`${adresse} n'a pas l'empreinte SHA-256 attendue (attendue ${empreinte}, reçue ${recue}) : le fichier a été écarté.`);
    }
    renameSync(temporaire, fichier);
  } finally {
    rmSync(temporaire, { force: true });
  }
  return fichier;
}

/** Extrait une archive vérifiée dans son propre dossier ; rend le dossier « attendu » qu'elle contient. */
function extraire(archive, parent, attendu) {
  const dossier = join(parent, attendu);
  if (!existsSync(dossier)) {
    mkdirSync(parent, { recursive: true });
    execFileSync('tar', ['-xf', archive, '-C', parent], { stdio: 'inherit' });
    if (!existsSync(dossier)) throw new Error(`« ${attendu} » est introuvable dans ${archive}.`);
  }
  return dossier;
}

const machine = platform() === 'darwin' ? 'darwin' : `linux-${process.arch}`;
if (!LLVM_MINGW[machine]) throw new Error(`Construisez depuis macOS ou Linux (x64 ou arm64) : ${platform()}-${process.arch} n'est pas prévu.`);

function preparerOutils() {
  const l = LLVM_MINGW[machine];
  const outils = join(travail, 'outils');
  const llvm = extraire(telecharger(`https://github.com/mstorsjo/llvm-mingw/releases/download/${VERSION_LLVM_MINGW}/${l.nom}.tar.xz`, l.sha256), outils, l.nom);
  const n = NINJA[machine];
  const ninja = join(outils, `ninja-${VERSION_NINJA}`);
  if (!existsSync(join(ninja, 'ninja'))) {
    const archive = telecharger(`https://github.com/ninja-build/ninja/releases/download/v${VERSION_NINJA}/${n.nom}`, n.sha256, `ninja-${VERSION_NINJA}-${n.nom}`);
    mkdirSync(ninja, { recursive: true });
    execFileSync('unzip', ['-q', '-o', archive, '-d', ninja], { stdio: 'inherit' });
  }
  return { llvm, ninja: join(ninja, 'ninja') };
}
const outils = preparerOutils();
const TRIPLET = { x64: 'x86_64-w64-mingw32', arm64: 'aarch64-w64-mingw32' };
const PROCESSEUR = { x64: 'x86_64', arm64: 'aarch64' };
const compilateur = (arch, cxx = true) => join(outils.llvm, 'bin', `${TRIPLET[arch]}-clang${cxx ? '++' : ''}`);

/** Les chemins de cette machine n'entrent pas dans les DLL, et deux constructions donnent les mêmes octets. */
const prefixes = (...dossiers) => [travail, dossierCacheHumalis(), ...dossiers]
  .flatMap((d) => [...new Set([d, existsSync(d) ? realpathSync.native(d) : d])])
  .map((d) => `-ffile-prefix-map=${d}=.`);
const DURCISSEMENT = ['-fstack-protector-strong', '-D_WIN32_WINNT=0x0A00'];
const TAILLE = ['-ffunction-sections', '-fdata-sections'];
const LIEN = ['-shared', '-static', '-s', '-Wl,--gc-sections', '-Wl,--no-insert-timestamp', '-Wl,--dynamicbase', '-Wl,--nxcompat', '-Wl,--high-entropy-va'];

function chaineCmake(arch, drapeaux = [], drapeauxCxx = []) {
  const fichier = join(travail, `chaine-${arch}.cmake`);
  const base = [...DURCISSEMENT, ...TAILLE, ...prefixes(), ...drapeaux].join(' ');
  writeFileSync(fichier, `set(CMAKE_SYSTEM_NAME Windows)
set(CMAKE_SYSTEM_VERSION 10.0)
set(CMAKE_SYSTEM_PROCESSOR ${PROCESSEUR[arch]})
set(CMAKE_C_COMPILER "${compilateur(arch, false)}")
set(CMAKE_CXX_COMPILER "${compilateur(arch)}")
set(CMAKE_RC_COMPILER "${join(outils.llvm, 'bin', `${TRIPLET[arch]}-windres`)}")
set(CMAKE_FIND_ROOT_PATH "${join(outils.llvm, TRIPLET[arch])}")
set(CMAKE_FIND_ROOT_PATH_MODE_PROGRAM NEVER)
set(CMAKE_FIND_ROOT_PATH_MODE_LIBRARY ONLY)
set(CMAKE_FIND_ROOT_PATH_MODE_INCLUDE ONLY)
set(CMAKE_FIND_ROOT_PATH_MODE_PACKAGE ONLY)
set(CMAKE_C_FLAGS_INIT "${base}")
set(CMAKE_CXX_FLAGS_INIT "${[base, ...drapeauxCxx].join(' ')}")
set(CMAKE_EXE_LINKER_FLAGS_INIT "-static")
set(CMAKE_SHARED_LINKER_FLAGS_INIT "-static")
`);
  return fichier;
}

const emplois = String(Math.max(1, Number(emploisDemandes) || Math.min(8, cpus().length - 2)));

/** Compile ; `aiguille` : le moteur choisit ses noyaux selon le processeur, chaque jeu d'instructions garde ses fonctions. */
function construireObjets(construction, cibles = [], aiguille = false) {
  const compiler = () => execFileSync('cmake', ['--build', construction, '-j', emplois, ...cibles.flatMap((c) => ['--target', c])], { stdio: 'inherit' });
  compiler();
  if (!aiguille) return;
  const renommes = isoler(outils.llvm, construction);
  dire(`${renommes} fonctions communes isolées par jeu d'instructions`);
  if (renommes > 0) compiler();
  if (isoler(outils.llvm, construction) > 0) throw new Error("des fonctions restent communes à plusieurs jeux d'instructions : la DLL s'arrêterait sur un PC plus ancien.");
}

function cmake(sources, construction, arch, reglages, { cibles = [], drapeaux = [], drapeauxCxx = [], installer = false, aiguille = false } = {}) {
  if (!garder) rmSync(construction, { recursive: true, force: true });
  mkdirSync(construction, { recursive: true });
  if (!existsSync(join(construction, 'build.ninja'))) {
    execFileSync('cmake', ['-S', sources, '-B', construction, '-G', 'Ninja', `-DCMAKE_MAKE_PROGRAM=${outils.ninja}`,
      `-DCMAKE_TOOLCHAIN_FILE=${chaineCmake(arch, drapeaux, drapeauxCxx)}`, '-DCMAKE_BUILD_TYPE=Release', ...reglages], { stdio: 'inherit' });
  }
  construireObjets(construction, cibles, aiguille);
  if (installer) execFileSync('cmake', ['--install', construction], { stdio: 'inherit' });
}

/** Les fonctions que le C# produit appelle dans une DLL, lues dans ses [DllImport] : la DLL doit toutes les exporter. */
const fonctionsAppelees = (() => {
  const parDll = new Map();
  const visiter = (d) => readdirSync(d, { withFileTypes: true }).forEach((e) => {
    if (e.isDirectory()) return visiter(join(d, e.name));
    const texte = readFileSync(join(d, e.name), 'utf8');
    let constante;
    const motif = /const string DLL = "([\w-]+)"|\[DllImport\((?:"([\w-]+)(?:\.dll)?"|DLL)[^)]*\)[^\]]*\](?:\s*\[[^\]]*\])*\s*(?:private|public|internal)\s+static\s+(?:unsafe\s+)?extern\s+[\w<>[\]?*]+\s+(\w+)\(/g;
    for (const m of texte.matchAll(motif)) {
      if (m[1]) { constante = m[1]; continue; }
      const dll = m[2] ?? constante;
      parDll.set(dll, (parDll.get(dll) ?? new Set()).add(m[3]));
    }
  });
  visiter(join(ICI, '..', 'src', 'cibles', 'windows'));
  return (dll) => {
    const trouvees = parDll.get(dll);
    if (!trouvees) throw new Error(`aucun [DllImport("${dll}")] dans src/cibles/windows.`);
    return [...trouvees].sort();
  };
})();

/** Lie une DLL : nos sources et les bibliothèques statiques du moteur. */
function lier(dll, arch, { sources, inclusions = [], bibliotheques = [], systeme = [], drapeaux = [], norme = 'c++17' }) {
  mkdirSync(dirname(dll), { recursive: true });
  const exports = `${dll}.def`;
  writeFileSync(exports, `EXPORTS\n${fonctionsAppelees(nomAppele(dll)).join('\n')}\n`);
  const objets = sources.map((source) => {
    const objet = `${source}.${arch}.${dll.split('/').pop()}.o`;
    const c = source.endsWith('.c');
    execFileSync(compilateur(arch, !c), [c ? '-std=c11' : `-std=${norme}`, '-O2', '-DNDEBUG', ...DURCISSEMENT, ...TAILLE, ...prefixes(), ...drapeaux,
      ...inclusions.map((i) => `-I${i}`), '-c', source, '-o', objet], { stdio: 'inherit' });
    return objet;
  });
  execFileSync(compilateur(arch), [...LIEN, '-o', dll, exports, ...objets, '-Wl,--start-group', ...bibliotheques, '-Wl,--end-group', ...['pthread', ...systeme].map((s) => `-l${s}`)], { stdio: 'inherit' });
  return dll;
}

/** Le nom que le C# appelle : « llama_humalis-rapide.dll » répond aux mêmes fonctions que « llama_humalis.dll ». */
const nomAppele = (dll) => dll.split('/').pop().replace(/(-base|-rapide)?\.dll$/, '');

const ecrireSources = (dossier, fichiers) => {
  mkdirSync(dossier, { recursive: true });
  for (const [nom, contenu] of Object.entries(fichiers)) writeFileSync(join(dossier, nom), contenu);
};

const bibliothequesDans = (dossier) => {
  const trouvees = [];
  const visiter = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) visiter(join(d, e.name));
      else if (e.name.endsWith('.a') && !e.name.endsWith('.dll.a')) trouvees.push(join(d, e.name));
    }
  };
  visiter(dossier);
  return trouvees.sort();
};

// ─── Les moteurs ─────────────────────────────────────────────────────────
// Chaque fonction rend { dll: [chemins], licences: [[titre, fichier]] }.

const construction = (moteur, arch) => join(travail, 'construction', `${moteur}-${arch}`);

function construireOptim(arch) {
  const sources = preparerSourcesHighs({ dire });
  const c = construction('optim', arch);
  cmake(sources, join(c, 'moteur'), arch, [`-DCMAKE_INSTALL_PREFIX=${join(c, 'installe')}`, '-DHIPO=OFF', '-DZLIB=OFF', '-DBUILD_SHARED_LIBS=OFF', '-DBUILD_TESTING=OFF',
    '-DBUILD_EXAMPLES=OFF', '-DBUILD_CXX_EXE=OFF', '-DFORTRAN=OFF', '-DCSHARP=OFF', '-DPYTHON_BUILD_SETUP=OFF', '-DFAST_BUILD=ON'], { installer: true });
  const e = join(c, 'enveloppe');
  ecrireSources(e, ENVELOPPES.optim);
  return {
    dll: [lier(join(c, 'humalis-optim.dll'), arch, {
      sources: [join(e, 'humalis-optim.c')], inclusions: [e, join(c, 'installe', 'include', 'highs')],
      bibliotheques: bibliothequesDans(join(c, 'installe')), drapeaux: ['-DHUMALIS_OPTIM_EXPORTS'],
    })],
    licences: [['HiGHS (MIT)', join(sources, 'LICENSE.txt')], ['HiGHS, composants tiers', join(sources, 'THIRD_PARTY_NOTICES.md')]],
  };
}

function construireSymbolique(arch) {
  const sources = preparerSourcesSymEngine({ dire });
  const boost = preparerEnTetesBoost({ dire });
  const c = construction('symbolique', arch);
  cmake(sources, join(c, 'moteur'), arch, [`-DCMAKE_INSTALL_PREFIX=${join(c, 'installe')}`, `-DBoost_DIR=${join(boost, 'lib', 'cmake', 'Boost')}`, '-DINTEGER_CLASS=boostmp',
    '-DWITH_SYMENGINE_THREAD_SAFE=ON', '-DWITH_MPFR=OFF', '-DWITH_MPC=OFF', '-DWITH_FLINT=OFF', '-DWITH_ARB=OFF', '-DWITH_LLVM=OFF', '-DWITH_BFD=OFF', '-DWITH_ECM=OFF',
    '-DWITH_PRIMESIEVE=OFF', '-DWITH_PTHREAD=OFF', '-DWITH_OPENMP=OFF', '-DBUILD_SHARED_LIBS=OFF', '-DBUILD_TESTS=OFF', '-DBUILD_BENCHMARKS=OFF', '-DBUILD_BENCHMARKS_GOOGLE=OFF',
    // Teuchos appelle std::terminate sans inclure <exception>, que libc++ n'apporte pas par ailleurs.
    '-DWITH_SYMENGINE_TEUCHOS=ON'], { installer: true, drapeauxCxx: ['-include', 'exception'] });
  const e = join(c, 'enveloppe');
  ecrireSources(e, ENVELOPPES.symbolique);
  return {
    dll: [lier(join(c, 'humalis-symbolique.dll'), arch, {
      sources: [join(e, 'humalis-symbolique.cpp')], inclusions: [e, join(c, 'installe', 'include'), boost],
      bibliotheques: bibliothequesDans(join(c, 'installe')), drapeaux: ['-DHUMALIS_SYMBOLIQUE_EXPORTS'],
    })],
    licences: [['SymEngine (MIT) et ses composants', join(sources, 'LICENSE')], ['Boost (Boost Software License 1.0)', join(boost, 'LICENSE_1_0.txt')]],
  };
}

const VARIANTES = {
  x64: {
    base: ['-DGGML_SSE42=ON', '-DGGML_AVX=OFF', '-DGGML_AVX2=OFF', '-DGGML_FMA=OFF', '-DGGML_F16C=OFF', '-DGGML_BMI2=OFF'],
    rapide: ['-DGGML_SSE42=ON', '-DGGML_AVX=ON', '-DGGML_AVX2=ON', '-DGGML_FMA=ON', '-DGGML_F16C=ON', '-DGGML_BMI2=ON'],
  },
  arm64: { base: ['-DGGML_CPU_ARM_ARCH=armv8-a'], rapide: ['-DGGML_CPU_ARM_ARCH=armv8.2-a+dotprod+fp16'] },
};

/** llama.cpp et whisper.cpp : deux variantes du moteur entier, et la DLL d'aiguillage au nom attendu par le C#. */
function construireGgml(arch, { moteur, sources, reglages, enveloppe, fichier, definition, inclusions, cible, drapeauxCxx = [] }) {
  const c = construction(moteur, arch);
  const dll = [];
  for (const [variante, instructions] of Object.entries(VARIANTES[arch])) {
    const m = join(c, `moteur-${variante}`);
    cmake(sources, m, arch, ['-DBUILD_SHARED_LIBS=OFF', '-DGGML_NATIVE=OFF', '-DGGML_OPENMP=OFF', '-DGGML_BUILD_TESTS=OFF', '-DGGML_BUILD_EXAMPLES=OFF', ...reglages, ...instructions], { cibles: [cible], drapeauxCxx });
    const e = join(c, `enveloppe-${variante}`);
    ecrireSources(e, enveloppe);
    dll.push(lier(join(c, `${fichier}-${variante}.dll`), arch, {
      sources: [join(e, `${fichier}.cpp`)], inclusions: [e, ...inclusions.map((i) => join(sources, i))], bibliotheques: bibliothequesDans(m), drapeaux: definition,
    }));
  }
  const a = join(c, 'aiguillage');
  ecrireSources(a, { ...enveloppe, 'aiguillage.c': readFileSync(join(ICI, 'dll-windows', 'aiguillage.c'), 'utf8') });
  dll.unshift(lier(join(c, `${fichier}.dll`), arch, {
    sources: [join(a, 'aiguillage.c')], inclusions: [a], drapeaux: [...definition, `-DNOM_MOTEUR=L"${fichier}"`, moteur === 'llama' ? '-DMOTEUR_LLAMA' : '-DMOTEUR_WHISPER'],
  }));
  return dll;
}

function construireLlama(arch) {
  const s = SOURCES.llama;
  const sources = extraire(telecharger(s.adresse, s.sha256, `llama.cpp-${VERSION_LLAMA_CPP}.tar.gz`), join(travail, 'sources'), s.dossier);
  return {
    dll: construireGgml(arch, {
      moteur: 'llama', sources, fichier: 'llama_humalis', cible: 'llama', inclusions: ['include', 'ggml/include'],
      reglages: ['-DLLAMA_BUILD_COMMON=OFF', '-DLLAMA_BUILD_TESTS=OFF', '-DLLAMA_BUILD_TOOLS=OFF', '-DLLAMA_BUILD_EXAMPLES=OFF', '-DLLAMA_BUILD_SERVER=OFF', '-DLLAMA_BUILD_APP=OFF',
        '-DLLAMA_BUILD_UI=OFF', '-DLLAMA_OPENSSL=OFF', '-DGGML_CPU_KLEIDIAI=OFF'],
      enveloppe: ENVELOPPES.llama,
      definition: ['-DHUMALIS_LLAMA_EXPORTS', '-DHUMALIS_LLAMA_LOCAL_HEADERS'],
      // llama-graph.h appelle getenv et atoi sans inclure <cstdlib>, que libc++ n'apporte pas par ailleurs.
      drapeauxCxx: ['-include', 'cstdlib'],
    }),
    licences: [['llama.cpp et ggml (MIT)', join(sources, 'LICENSE')]],
  };
}

function construireWhisper(arch) {
  const sources = preparerSourcesWhisper(dire);
  return {
    dll: construireGgml(arch, {
      moteur: 'whisper', sources, fichier: 'whisper_humalis', cible: 'whisper', inclusions: ['include', 'ggml/include'],
      reglages: ['-DWHISPER_BUILD_TESTS=OFF', '-DWHISPER_BUILD_EXAMPLES=OFF', '-DWHISPER_BUILD_SERVER=OFF'],
      enveloppe: ENVELOPPES.whisper,
      definition: ['-DHUMALIS_WHISPER_EXPORTS'],
    }),
    licences: [['whisper.cpp et ggml (MIT)', join(sources, 'LICENSE')]],
  };
}

function construireTextures(arch) {
  assurerBasis(dire);
  const basis = dossierCacheBasis();
  const c = construction('textures', arch);
  const e = join(c, 'enveloppe');
  ecrireSources(e, ENVELOPPES.textures);
  cpSync(join(basis, 'transcoder'), join(e, 'BasisUniversal', 'transcoder'), { recursive: true });
  cpSync(join(basis, 'zstd'), join(e, 'BasisUniversal', 'zstd'), { recursive: true });
  return {
    dll: [lier(join(c, 'textures_humalis.dll'), arch, {
      sources: ['textures_humalis.cpp', 'BasisUniversal/transcoder/basisu_transcoder.cpp', 'BasisUniversal/zstd/zstddeclib.c'].map((f) => join(e, f)),
      inclusions: [e], drapeaux: ['-DHUMALIS_AVEC_BASIS=1', '-DBASISD_SUPPORT_KTX2=1', '-DBASISD_SUPPORT_KTX2_ZSTD=1', '-DBASISU_SUPPORT_SSE=0', '-fno-strict-aliasing'],
    })],
    licences: [['Basis Universal (Apache 2.0)', join(basis, 'LICENSE')]],
  };
}

function construireVision(arch) {
  const sources = preparerSourcesOpenCv(dire);
  const c = construction('vision', arch);
  const installe = join(c, 'installe');
  const m = join(c, 'moteur');
  const reglages = [`-DCMAKE_INSTALL_PREFIX=${installe}`, '-DBUILD_SHARED_LIBS=OFF', '-DBUILD_LIST=core,imgproc,objdetect,imgcodecs,calib,video,dnn',
    ...['BUILD_TESTS', 'BUILD_PERF_TESTS', 'BUILD_EXAMPLES', 'BUILD_APPS', 'BUILD_opencv_apps', 'BUILD_JAVA', 'BUILD_opencv_python2', 'BUILD_opencv_python3', 'BUILD_opencv_js',
      'WITH_OPENCL', 'WITH_DIRECTX', 'WITH_DIRECTML', 'WITH_IPP', 'WITH_ITT', 'WITH_EIGEN', 'WITH_LAPACK', 'WITH_TIFF', 'WITH_OPENEXR', 'WITH_OPENJPEG', 'WITH_JASPER', 'WITH_AVIF',
      'WITH_IMGCODEC_HDR', 'WITH_IMGCODEC_SUNRASTER', 'WITH_IMGCODEC_PXM', 'WITH_IMGCODEC_PFM', 'WITH_FLATBUFFERS', 'UPDATE_PROTO_FILES', 'WITH_ONNXRUNTIME', 'WITH_KLEIDICV',
      'OPENCV_ALLOW_DOWNLOADS', 'WITH_VTK', 'WITH_FFMPEG', 'WITH_GSTREAMER', 'WITH_MSMF', 'WITH_DSHOW', 'WITH_WIN32UI', 'WITH_1394', 'WITH_ADE', 'WITH_TBB', 'WITH_OPENMP',
      'WITH_OBSENSOR', 'OPENCV_GENERATE_PKGCONFIG'].map((o) => `-D${o}=OFF`),
    ...['WITH_PROTOBUF', 'BUILD_PROTOBUF', 'WITH_QUIRC', 'BUILD_ZLIB', 'BUILD_PNG', 'BUILD_JPEG', 'BUILD_WEBP', 'WITH_PNG', 'WITH_JPEG', 'WITH_WEBP'].map((o) => `-D${o}=ON`)];
  // Chaque configuration récrit la fiche de construction (date, chemins) : elle est remplacée avant de compiler, même
  // quand on reprend une construction commencée (--garder).
  if (!garder) rmSync(c, { recursive: true, force: true });
  mkdirSync(m, { recursive: true });
  execFileSync('cmake', ['-S', sources, '-B', m, '-G', 'Ninja', `-DCMAKE_MAKE_PROGRAM=${outils.ninja}`, `-DCMAKE_TOOLCHAIN_FILE=${chaineCmake(arch)}`, '-DCMAKE_BUILD_TYPE=Release', ...reglages], { stdio: 'inherit' });
  const fiche = join(m, 'modules', 'core', 'version_string.inc');
  if (!existsSync(fiche)) throw new Error(`fiche de construction d'OpenCV introuvable : ${fiche}`);
  writeFileSync(fiche, '"OpenCV 5.1.0 (Humalis, Windows)\\n"');
  // Et les dossiers de construction, où OpenCV chercherait ses fichiers de données : il n'en a pas dans une application.
  const dossiers = join(m, 'opencv_data_config.hpp');
  if (!existsSync(dossiers)) throw new Error(`dossiers de données d'OpenCV introuvables : ${dossiers}`);
  writeFileSync(dossiers, '#define OPENCV_INSTALL_PREFIX ""\n#define OPENCV_DATA_INSTALL_PATH ""\n#define OPENCV_BUILD_DIR ""\n#define OPENCV_DATA_BUILD_DIR_SEARCH_PATHS ""\n#define OPENCV_INSTALL_DATA_DIR_RELATIVE ""\n');
  construireObjets(m, [], true);
  execFileSync('cmake', ['--install', m], { stdio: 'inherit' });
  const e = join(c, 'enveloppe');
  ecrireSources(e, ENVELOPPES.vision);
  // OpenCV installe la licence de chaque composant qu'il embarque, sauf celle de libwebp.
  const embarquees = join(installe, 'share', 'licenses', 'opencv5');
  const composants = readdirSync(embarquees).filter((f) => !/README(\.md)?$/.test(f)).sort().map((f) => [f.replace(/[-_]?(LICENSE|COPYING|OFL)?(\.txt|\.md)?$/i, '').replace(/-README\.ijg$/, ' (IJG)'), join(embarquees, f)]);
  return {
    dll: [lier(join(c, 'humalis-vision.dll'), arch, {
      sources: [join(e, 'humalis-vision.cpp')], inclusions: [e, join(installe, 'include', 'opencv5'), join(installe, 'include')],
      bibliotheques: bibliothequesDans(installe), drapeaux: ['-DHUMALIS_VISION_EXPORTS'], systeme: ['ole32', 'oleaut32', 'uuid', 'gdi32'],
    })],
    licences: [['OpenCV (Apache 2.0)', join(sources, 'LICENSE')], ...composants, ['libwebp', join(sources, '3rdparty', 'libwebp', 'COPYING')]],
  };
}

function preparerProtoc(version) {
  const p = PROTOC[version][machine];
  const dossier = join(travail, 'outils', `protoc-${version}`);
  if (!existsSync(join(dossier, 'bin', 'protoc'))) {
    mkdirSync(dossier, { recursive: true });
    execFileSync('unzip', ['-q', '-o', telecharger(`https://github.com/protocolbuffers/protobuf/releases/download/v${version}/${p.nom}`, p.sha256), '-d', dossier], { stdio: 'inherit' });
  }
  return join(dossier, 'bin', 'protoc');
}

/** Remplace un morceau exact d'un fichier des sources : s'il a changé, la construction s'arrête au lieu de deviner. */
function remplacer(fichier, morceaux) {
  const depart = readFileSync(fichier, 'utf8');
  let texte = depart;
  for (const [avant, apres] of morceaux) {
    if (texte.includes(apres) && !texte.includes(avant)) continue;
    if (!texte.includes(avant)) throw new Error(`« ${avant} » est introuvable dans ${fichier}.`);
    texte = texte.replaceAll(avant, apres);
  }
  if (texte !== depart) writeFileSync(fichier, texte);
}

function construireOrTools(arch) {
  const racine = join(travail, 'sources');
  const s = SOURCES.ortools;
  const sources = extraire(telecharger(s.adresse, s.sha256, s.nom), racine, s.dossier);
  // Tout en liaison statique : OR-Tools demande des bibliothèques partagées pour ses dépendances.
  remplacer(join(sources, 'cmake', 'dependencies', 'CMakeLists.txt'), [['set(BUILD_SHARED_LIBS ON)', 'set(BUILD_SHARED_LIBS OFF)'], ['set(protobuf_BUILD_SHARED_LIBS ON)', 'set(protobuf_BUILD_SHARED_LIBS OFF)\n  set(protobuf_BUILD_PROTOC_BINARIES OFF)\n ']]);
  // Activer les exceptions de calcul (débogage) : sans effet avec MSVC, de même ici.
  remplacer(join(sources, 'ortools', 'util', 'fp_utils.h'), [['    !defined(__ANDROID__)\n', '    !defined(__ANDROID__) && !defined(__MINGW32__)\n']]);
  const dependances = Object.entries(DEPENDANCES_ORTOOLS).map(([nom, d]) => {
    const dossier = extraire(telecharger(d.adresse, d.sha256), racine, d.dossier);
    const applique = join(dossier, '.correctif-applique');
    if (!existsSync(applique)) {
      execFileSync('patch', ['-p1', '-s', '-i', join(sources, 'patches', d.correctif)], { cwd: dossier, stdio: 'inherit' });
      writeFileSync(applique, '');
    }
    return { nom, dossier, licence: [d.licence[0], join(dossier, d.licence[1])] };
  });
  const c = construction('ortools', arch);
  const installe = join(c, 'installe');
  cmake(sources, join(c, 'moteur'), arch, [`-DCMAKE_INSTALL_PREFIX=${installe}`, '-DBUILD_SHARED_LIBS=OFF', '-DBUILD_DEPS=ON', `-DOR_TOOLS_PROTOC_EXECUTABLE=${preparerProtoc('33.1')}`,
    ...dependances.map((d) => `-DFETCHCONTENT_SOURCE_DIR_${d.nom}=${d.dossier}`), '-DFETCHCONTENT_FULLY_DISCONNECTED=ON',
    // Humalis emploie CP-SAT et les tournées : ni les autres solveurs, ni FlatZinc. MathOpt reste, ses fichiers servent
    // au module Gurobi qu'OR-Tools ne sait pas retirer ; l'édition des liens l'écarte.
    ...['BUILD_TESTING', 'BUILD_SAMPLES', 'BUILD_EXAMPLES', 'BUILD_FLATZINC', 'BUILD_DOC', 'USE_COINOR', 'USE_HIGHS', 'USE_PDLP', 'USE_SCIP', 'USE_GLPK'].map((o) => `-D${o}=OFF`),
    '-DENABLE_SHARED_LIB=OFF', '-DENABLE_STATIC_LIB=ON', '-DCMAKE_POLICY_VERSION_MINIMUM=3.5'], { installer: true, drapeaux: ['-DNOMINMAX', '-DWIN32_LEAN_AND_MEAN', '-DNOGDI', '-D_USE_MATH_DEFINES', '-w'] });
  const e = join(c, 'enveloppe');
  ecrireSources(e, ENVELOPPES.ortools);
  return {
    dll: [lier(join(c, 'humalis-ortools.dll'), arch, {
      sources: [join(e, 'humalis-ortools.cpp'), join(e, 'humalis-ortools-json.cpp')], inclusions: [e, join(installe, 'include'), join(installe, 'include', 'eigen3')],
      bibliotheques: bibliothequesDans(join(c, 'moteur')), systeme: ['psapi', 'ws2_32', 'dbghelp', 'bcrypt', 'advapi32'],
      drapeaux: ['-DHUMALIS_ORTOOLS_EXPORTS', '-DHUMALIS_ORTOOLS_SANS_MAIN', '-DOR_PROTO_DLL=', '-DNOMINMAX', '-DWIN32_LEAN_AND_MEAN', '-DNOGDI', '-fwrapv', '-w'],
    })],
    licences: [['Google OR-Tools (Apache 2.0)', join(sources, 'LICENSE')], ...dependances.map((d) => d.licence)],
  };
}

/**
 * ONNX Runtime ne prévoit que MSVC sous Windows. Notre correctif (dll-windows/onnxruntime-mingw.patch) le construit avec
 * clang et libc++, sans la télémétrie de Microsoft, et garde ses noyaux de calcul optimisés. Ses dépendances viennent de
 * son cmake/deps.txt, chacune avec son empreinte.
 */
function construireOnnx(arch) {
  const s = SOURCES.onnx;
  const sources = extraire(telecharger(s.adresse, s.sha256, s.nom), join(travail, 'sources'), s.dossier);
  const correctif = readFileSync(join(ICI, 'dll-windows', 'onnxruntime-mingw.patch'));
  const applique = join(sources, '.correctif-applique');
  if (!existsSync(applique)) {
    execFileSync('patch', ['-p1', '-s'], { cwd: sources, input: correctif, stdio: ['pipe', 'inherit', 'inherit'] });
    writeFileSync(applique, sha256(correctif));
  } else if (readFileSync(applique, 'utf8') !== sha256(correctif)) {
    throw new Error(`le correctif d'ONNX Runtime a changé : supprimez ${sources}, puis relancez.`);
  }
  const c = construction('onnx', arch);
  const m = join(c, 'moteur');
  cmake(join(sources, 'cmake'), m, arch, [
    ...['BUILD_SHARED_LIB', 'BUILD_UNIT_TESTS', 'BUILD_BENCHMARKS', 'ENABLE_PYTHON', 'USE_1DS_TELEMETRY', 'USE_TELEMETRY', 'USE_KLEIDIAI', 'USE_SVE', 'USE_MIMALLOC', 'ENABLE_DELAY_LOADING_WIN_DLLS']
      .map((o) => `-Donnxruntime_${o}=OFF`),
    // Humalis n'emploie que le processeur : inutile de chercher les cartes du PC.
    '-Donnxruntime_DISABLE_DEVICE_DISCOVERY=ON', '-DCMAKE_CXX_SCAN_FOR_MODULES=OFF', '-DCMAKE_POLICY_VERSION_MINIMUM=3.5', '-Wno-dev'],
  { cibles: ['all', 're2'], aiguille: true, drapeaux: ['-w', '-D_USE_MATH_DEFINES'], drapeauxCxx: ['-DPLATFORM_WINDOWS', '-DNOGDI', '-DNOMINMAX'] });
  const e = join(c, 'enveloppe');
  ecrireSources(e, ENVELOPPES.onnx);
  return {
    dll: [lier(join(c, 'onnx_humalis.dll'), arch, {
      sources: [join(e, 'onnx_humalis.c')], inclusions: [e, join(sources, 'include', 'onnxruntime', 'core', 'session')],
      bibliotheques: bibliothequesDans(m), drapeaux: ['-DHUMALIS_ONNX_EXPORTS'], systeme: ['pathcch', 'imagehlp', 'dbghelp', 'shlwapi', 'advapi32', 'bcrypt'],
    })],
    licences: [['ONNX Runtime (MIT)', join(sources, 'LICENSE')], ['ONNX Runtime, composants tiers', join(sources, 'ThirdPartyNotices.txt')]],
  };
}

const CONSTRUIRE = { onnx: construireOnnx, ortools: construireOrTools, optim: construireOptim, symbolique: construireSymbolique, llama: construireLlama, whisper: construireWhisper, textures: construireTextures, vision: construireVision };

// ─── Contrôles ───────────────────────────────────────────────────────────

function controler(dll, arch) {
  const pe = lirePe(readFileSync(dll));
  const defauts = [];
  if (pe.architecture !== arch) defauts.push(`architecture ${pe.architecture} au lieu de ${arch}`);
  defauts.push(...defautsImportations(pe.importations, readFileSync(dll)));
  const octets = readFileSync(dll).toString('latin1');
  for (const chemin of new Set([travail, dossierCacheHumalis(), resolve(ICI, '..'), homedir()].flatMap((d) => [d, existsSync(d) ? realpathSync.native(d) : d]))) {
    if (octets.includes(chemin)) defauts.push('contient un chemin de la machine de construction');
  }
  const appelees = fonctionsAppelees(nomAppele(dll));
  const manquantes = appelees.filter((f) => !pe.exportations.includes(f));
  const enTrop = pe.exportations.filter((f) => !appelees.includes(f) && !/^(humalis_|ho_|hs_|hv_|ht_)/.test(f));
  if (manquantes.length > 0) defauts.push(`n'exporte pas ${manquantes.join(', ')}, que le C# appelle`);
  if (enTrop.length > 0) defauts.push(`exporte ${enTrop.length} fonctions étrangères à notre enveloppe : ${enTrop.slice(0, 5).join(', ')}`);
  if (arch === 'arm64') {
    // Windows garde le registre x18 pour lui : une instruction qui l'écrit ferait tomber l'application.
    const code = execFileSync(join(outils.llvm, 'bin', 'llvm-objdump'), ['-d', '--no-show-raw-insn', dll], { encoding: 'utf8', maxBuffer: 4e9 });
    const ecritures = code.match(/^\s*[0-9a-f]+:\s+(?!st|cmp|cmn|tst|cbn?z|tbn?z|br|blr)[a-z0-9.]+\s+[xw]18\b.*$/gm) ?? [];
    if (ecritures.length > 0) defauts.push(`écrit ${ecritures.length} fois dans le registre x18, que Windows réserve (${ecritures[0].trim()})`);
  }
  if (defauts.length > 0) throw new Error(`${dll.split('/').pop()} (${arch}) : ${defauts.join(' ; ')}.`);
  return pe;
}

// ─── Construction ────────────────────────────────────────────────────────

mkdirSync(sortie, { recursive: true });
const registre = join(sortie, 'empreintes.json');
const empreintes = existsSync(registre) ? JSON.parse(readFileSync(registre, 'utf8')) : {};
const REGLE = '='.repeat(72);
/** Ce que la chaîne d'outils laisse dans chaque DLL : libc++, libunwind, compiler-rt et l'exécution de mingw-w64. */
const LICENCES_OUTILS = () => [
  ['LLVM : libc++, libunwind, compiler-rt (Apache 2.0 avec exception LLVM)', join(outils.llvm, 'LICENSE.TXT')],
  ['mingw-w64, bibliothèque d\'exécution', join(outils.llvm, 'x86_64-w64-mingw32', 'share', 'mingw32', 'COPYING.MinGW-w64-runtime.txt')],
  ['mingw-w64, winpthreads', join(outils.llvm, 'x86_64-w64-mingw32', 'share', 'mingw32', 'COPYING.winpthreads.txt')],
];

for (const moteur of demandes) {
  for (const arch of architectures) {
    dire(`\n### ${moteur}, ${arch}`);
    const { dll, licences } = CONSTRUIRE[moteur](arch);
    for (const chemin of dll) {
      const pe = controler(chemin, arch);
      const octets = readFileSync(chemin);
      const compresse = gzipSync(octets, { level: 9 });
      const nom = chemin.split('/').pop();
      const fichier = `${nom.slice(0, -4)}-win-${arch}.dll.gz`;
      writeFileSync(join(sortie, fichier), compresse);
      (empreintes[moteur] ??= {})[arch] ??= {};
      empreintes[moteur][arch][nom] = { fichier, taille: octets.length, sha256: sha256(octets), tailleCompressee: compresse.length, sha256Compresse: sha256(compresse) };
      dire(`${nom} (${arch}) : ${(octets.length / 1e6).toFixed(1)} Mo, ${(compresse.length / 1e6).toFixed(1)} Mo compressée, ${pe.exportations.length} fonctions, importe ${pe.importations.length} DLL de Windows`);
    }
    const texte = [...licences, ...LICENCES_OUTILS()].map(([titre, f]) => `${REGLE}\n${titre}\n${REGLE}\n\n${readFileSync(f, 'utf8').replace(/\r\n/g, '\n').trim()}\n`).join('\n');
    writeFileSync(join(sortie, `${moteur}-LICENCES.txt`), texte);
    ((empreintes[moteur] ??= {}).sources ??= {})[arch] = empreinteDesSources(moteur);
    (empreintes[moteur] ??= {}).licences = { fichier: `${moteur}-LICENCES.txt`, taille: Buffer.byteLength(texte), sha256: sha256(Buffer.from(texte)) };
    writeFileSync(registre, `${JSON.stringify(empreintes, null, 2)}\n`);
  }
}
if (epingler) {
  const manquants = MOTEURS.filter((m) => !empreintes[m]?.x64 || !empreintes[m]?.arm64);
  if (manquants.length > 0) throw new Error(`--epingler demande tous les moteurs et les deux architectures ; il manque ${manquants.join(', ')}.`);
  const perimes = MOTEURS.filter((m) => ['x64', 'arm64'].some((a) => empreintes[m].sources?.[a] !== empreinteDesSources(m)));
  if (perimes.length > 0) throw new Error(`--epingler : les sources de ${perimes.join(', ')} ont changé depuis leur construction ; reconstruisez-les (--garder ne refait que les enveloppes).`);
  const ordonnes = Object.fromEntries(MOTEURS.map((m) => [m, { sources: empreinteDesSources(m), x64: empreintes[m].x64, arm64: empreintes[m].arm64, licences: empreintes[m].licences }]));
  writeFileSync(TABLE, `/**
 * Écrit par \`scripts/construire-dll-windows.mjs --epingler\` : ne pas modifier à la main.
 * Les DLL toutes prêtes de la cible Windows, leur taille et leur empreinte SHA-256, compressées puis décompressées.
 */
import type { EmpreintesDllWindows } from './dll-pretes.js';

export const REVISION_DLL_WINDOWS = '${revision}';

export const EMPREINTES_DLL_WINDOWS: EmpreintesDllWindows = ${JSON.stringify(ordonnes, null, 2).replace(/"(\w+)":/g, '$1:').replace(/"/g, "'")};
`);
  dire(`Table écrite : ${TABLE}`);
}
dire(`\nÉcrit dans ${sortie} ; empreintes à épingler : ${registre}`);
