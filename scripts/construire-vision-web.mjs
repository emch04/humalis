#!/usr/bin/env node
/**
 * Reconstruit OpenCV 5.1.0 réduit + l'enveloppe C humalis-vision en deux binaires WebAssembly pour le web,
 * le bureau (Electron), le serveur et Node :
 *  1) noyau (`vision-humalis.js` + `vision-humalis.wasm`) : core, imgproc, objdetect, imgcodecs, calib, video
 *     (sans dnn ni protobuf) — recopié quand le programme n'emploie pas `objets dans … avec le modele …` ;
 *  2) complet (`vision-humalis-dnn.js` + `vision-humalis-dnn.wasm`) : noyau + dnn + protobuf — recopié seulement
 *     quand le programme emploie `objets dans … avec le modele …`.
 *
 * Les fichiers obtenus (binaires et licences) sont comparés aux empreintes épinglées dans FICHIERS_VISION_WEB
 * et vérifiés sans aucun chemin de la machine de construction.
 *
 *   EMSDK=<dossier d'emsdk> node --experimental-loader ./scripts/charger-typescript.mjs scripts/construire-vision-web.mjs
 *
 * Avec --remplacer, les fichiers obtenus remplacent ceux de ressources/vision-web (après un changement du pont ou de
 * version) ; il faut alors épingler leurs nouvelles empreintes dans FICHIERS_VISION_WEB_NOYAU et FICHIERS_VISION_WEB_DNN.
 *
 * Il faut : emsdk (activé à la version VERSION_EMSDK), CMake, et quelques minutes.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import {
  FICHIERS_VISION_WEB,
  HUMALIS_VISION_CPP,
  HUMALIS_VISION_H,
  VERSION_EMSDK,
  VISION_HUMALIS_WEB_CPP,
  dossierCacheHumalis,
  dossierVisionWeb,
  preparerSourcesOpenCv,
} from '../src/cibles/commun/vision-natif.ts';

const emsdk = process.env.EMSDK;
if (!emsdk || !existsSync(join(emsdk, 'emsdk_env.sh'))) {
  console.error(`Indiquez le dossier d'emsdk ${VERSION_EMSDK} dans la variable EMSDK.`);
  process.exit(1);
}
const em = (commande, cwd) => execFileSync('bash', ['-c', `source "${emsdk}/emsdk_env.sh" >/dev/null 2>&1 && ${commande}`], { cwd, stdio: 'inherit' });
const version = execFileSync('bash', ['-c', `source "${emsdk}/emsdk_env.sh" >/dev/null 2>&1 && emcc --version`], { encoding: 'utf8' });
if (!version.includes(VERSION_EMSDK)) {
  console.error(`emsdk doit être à la version ${VERSION_EMSDK} (les empreintes du résultat en dépendent) : « ./emsdk install ${VERSION_EMSDK} && ./emsdk activate ${VERSION_EMSDK} ».`);
  process.exit(1);
}

const sources = preparerSourcesOpenCv((m) => console.log(m));
const travail = join(dossierCacheHumalis(), 'opencv', 'construction-web');
const conserver = process.argv.includes('--conserver-construction');
if (!conserver) rmSync(travail, { recursive: true, force: true });
mkdirSync(travail, { recursive: true });
const installation = join(travail, 'install');

const prefixes = [[sources, 'opencv'], [travail, 'construction'], [emsdk, 'emsdk']].flatMap(([chemin, nom]) =>
  [...new Set([chemin, realpathSync.native(chemin)])].map((c) => `-ffile-prefix-map=${c}=${nom}`),
);
const drapeauxC = ['-O3 -fwasm-exceptions', ...prefixes].join(' ');
const drapeauxCxx = ['-O3 -fwasm-exceptions', ...prefixes].join(' ');

const makeXcode = '/Applications/Xcode.app/Contents/Developer/usr/bin/make';
const drapeauMake = existsSync(makeXcode) ? `-DCMAKE_MAKE_PROGRAM="${makeXcode}"` : '';

if (!conserver || !existsSync(join(installation, 'lib', 'libopencv_dnn.a')) || process.argv.includes('--reconfigurer')) {
  console.log('Configuration d\'OpenCV 5.1.0 (modules noyau + dnn) pour WebAssembly…');
  em([
    `emcmake cmake -S "${sources}" -B construction`,
    drapeauMake,
    `-DCMAKE_BUILD_TYPE=Release`,
    `-DCMAKE_INSTALL_PREFIX="${installation}"`,
    `-DBUILD_SHARED_LIBS=OFF`,
    `-DBUILD_LIST=core,imgproc,objdetect,imgcodecs,calib,video,dnn`,
    `-DBUILD_TESTS=OFF -DBUILD_PERF_TESTS=OFF -DBUILD_EXAMPLES=OFF -DBUILD_APPS=OFF`,
    `-DBUILD_opencv_apps=OFF -DBUILD_JAVA=OFF -DBUILD_opencv_python2=OFF -DBUILD_opencv_python3=OFF -DBUILD_opencv_js=OFF`,
    `-DCPU_BASELINE="" -DCPU_DISPATCH="" -DCV_ENABLE_INTRINSICS=OFF`,
    `-DWITH_PTHREADS_PF=OFF -DWITH_OPENCL=OFF -DWITH_IPP=OFF -DWITH_ITT=OFF -DWITH_EIGEN=OFF -DWITH_LAPACK=OFF`,
    `-DWITH_TIFF=OFF -DWITH_OPENEXR=OFF -DWITH_OPENJPEG=OFF -DWITH_JASPER=OFF -DWITH_AVIF=OFF`,
    `-DWITH_IMGCODEC_HDR=OFF -DWITH_IMGCODEC_SUNRASTER=OFF -DWITH_IMGCODEC_PXM=OFF -DWITH_IMGCODEC_PFM=OFF`,
    `-DWITH_FLATBUFFERS=OFF -DWITH_PROTOBUF=ON -DBUILD_PROTOBUF=ON -DUPDATE_PROTO_FILES=OFF`,
    `-DWITH_ONNXRUNTIME=OFF -DWITH_KLEIDICV=OFF -DOPENCV_ALLOW_DOWNLOADS=OFF`,
    `-DWITH_VTK=OFF -DWITH_FFMPEG=OFF -DWITH_GSTREAMER=OFF`,
    `-DWITH_1394=OFF -DWITH_V4L=OFF -DWITH_ADE=OFF -DWITH_TBB=OFF -DWITH_OPENMP=OFF`,
    `-DWITH_QUIRC=ON`,
    `-DBUILD_ZLIB=ON -DBUILD_PNG=ON -DBUILD_JPEG=ON -DBUILD_WEBP=ON`,
    `-DWITH_PNG=ON -DWITH_JPEG=ON -DWITH_WEBP=ON`,
    `-DCMAKE_C_FLAGS="${drapeauxC}"`,
    `-DCMAKE_CXX_FLAGS="${drapeauxCxx}"`,
  ].filter(Boolean).join(' '), travail);

  // Aucun chemin de la machine ni horodatage dans cv::getBuildInformation() : le .wasm est reproductible partout.
  const versionInc = join(travail, 'construction', 'modules', 'core', 'version_string.inc');
  if (existsSync(versionInc)) writeFileSync(versionInc, '"OpenCV 5.1.0 (Humalis WebAssembly)\\n"');

  console.log('Compilation et installation d\'OpenCV 5.1.0 WebAssembly…');
  const jobs = Math.max(1, Math.min(6, cpus().length - 1));
  em(`cmake --build construction -j ${jobs}`, travail);
  em(`cmake --install construction`, travail);
}

writeFileSync(join(travail, 'humalis-vision.h'), HUMALIS_VISION_H);
writeFileSync(join(travail, 'humalis-vision.cpp'), HUMALIS_VISION_CPP);
writeFileSync(join(travail, 'vision_humalis_web.cpp'), VISION_HUMALIS_WEB_CPP);

const dossierLib = join(installation, 'lib');
const dossierTiers = join(dossierLib, 'opencv5', '3rdparty');

const ordreNoyau = [
  'libopencv_calib.a',
  'libopencv_video.a',
  'libopencv_objdetect.a',
  'libopencv_features.a',
  'libopencv_geometry.a',
  'libopencv_flann.a',
  'libopencv_imgcodecs.a',
  'libopencv_imgproc.a',
  'libopencv_core.a',
];
const tiersNoyau = [
  'liblibjpeg-turbo.a',
  'liblibpng.a',
  'liblibwebp.a',
  'libzlib.a',
];
const ordreDnn = ['libopencv_dnn.a', ...ordreNoyau];
const tiersDnn = [
  'liblibjpeg-turbo.a',
  'liblibpng.a',
  'liblibprotobuf.a',
  'liblibwebp.a',
  'libzlib.a',
];

for (const obligatoire of ['libopencv_core.a', 'libopencv_imgproc.a', 'libopencv_imgcodecs.a', 'libopencv_objdetect.a', 'libopencv_calib.a', 'libopencv_video.a', 'libopencv_dnn.a']) {
  if (!existsSync(join(dossierLib, obligatoire))) throw new Error(`bibliothèque attendue absente : ${obligatoire}`);
}
for (const tiersObligatoire of tiersDnn) {
  if (!existsSync(join(dossierTiers, tiersObligatoire))) throw new Error(`bibliothèque tierce attendue absente : ${tiersObligatoire}`);
}

const bibliothequesNoyau = [
  ...ordreNoyau.map((n) => join(dossierLib, n)).filter((p) => existsSync(p)),
  ...tiersNoyau.map((n) => join(dossierTiers, n)).filter((p) => existsSync(p)),
];
const bibliothequesDnn = [
  ...ordreDnn.map((n) => join(dossierLib, n)).filter((p) => existsSync(p)),
  ...tiersDnn.map((n) => join(dossierTiers, n)).filter((p) => existsSync(p)),
];

const sortie = join(travail, 'sortie');
rmSync(sortie, { recursive: true, force: true });
mkdirSync(sortie, { recursive: true });

function lierVariante(nomSortie, bibliotheques, drapeauxSupp = []) {
  console.log(`Édition des liens de ${nomSortie}…`);
  em([
    'em++ -std=c++17',
    drapeauxCxx,
    ...drapeauxSupp,
    'humalis-vision.cpp vision_humalis_web.cpp',
    `-I "${travail}" -I "${join(installation, 'include', 'opencv5')}"`,
    ...bibliotheques.map((b) => `"${b}"`),
    '-lembind -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web,worker,node -sALLOW_MEMORY_GROWTH=1',
    '-sINITIAL_MEMORY=32MB -sMAXIMUM_MEMORY=1GB -sSTACK_SIZE=2MB',
    `-o sortie/${nomSortie}.js`,
  ].join(' '), travail);
}

lierVariante('vision-humalis', bibliothequesNoyau, ['-DHUMALIS_VISION_SANS_DNN']);
lierVariante('vision-humalis-dnn', bibliothequesDnn, []);

function assemblerLicencesTierces(avecDnn) {
  const sections = [
    ['libjpeg-turbo (JPEG)', join(sources, '3rdparty', 'libjpeg-turbo', 'LICENSE.md')],
    ['libpng (PNG)', join(sources, '3rdparty', 'libpng', 'LICENSE')],
    ['libwebp (WebP)', join(sources, '3rdparty', 'libwebp', 'COPYING')],
    ['zlib', join(sources, '3rdparty', 'zlib', 'LICENSE')],
    ['Berkeley SoftFloat', join(installation, 'share', 'licenses', 'opencv5', 'SoftFloat-COPYING.txt')],
  ];
  if (avecDnn) {
    sections.push(['Protocol Buffers (protobuf, pour OpenCV DNN)', join(sources, '3rdparty', 'protobuf', 'LICENSE')]);
  }
  const entete = avecDnn
    ? 'Licences tierces embarquées dans vision-humalis-dnn.wasm (OpenCV 5.1.0 WebAssembly : noyau + module dnn).\nOpenCV 5.1.0 lui-même est sous licence Apache 2.0 (voir le fichier LICENSE joint).\n'
    : 'Licences tierces embarquées dans vision-humalis.wasm (OpenCV 5.1.0 WebAssembly : noyau sans dnn).\nOpenCV 5.1.0 lui-même est sous licence Apache 2.0 (voir le fichier LICENSE joint).\n';
  const corps = sections.map(([titre, chemin]) => {
    if (!existsSync(chemin)) throw new Error(`fichier de licence attendu absent : ${chemin}`);
    const texte = readFileSync(chemin, 'utf8').replace(/\r\n/g, '\n').trim();
    return `${'='.repeat(72)}\n${titre}\n${'='.repeat(72)}\n\n${texte}\n`;
  });
  return `${entete}\n${corps.join('\n')}`;
}

const obtenus = join(travail, 'obtenus');
rmSync(obtenus, { recursive: true, force: true });
mkdirSync(obtenus, { recursive: true });
const tousLesFichiers = [
  'vision-humalis.js',
  'vision-humalis.wasm',
  'vision-humalis-dnn.js',
  'vision-humalis-dnn.wasm',
  'LICENSE',
  'LICENCES-TIERCES.txt',
  'LICENCES-TIERCES-DNN.txt',
];
for (const nom of ['vision-humalis.js', 'vision-humalis.wasm', 'vision-humalis-dnn.js', 'vision-humalis-dnn.wasm']) {
  cpSync(join(sortie, nom), join(obtenus, nom));
}
cpSync(join(sources, 'LICENSE'), join(obtenus, 'LICENSE'));
writeFileSync(join(obtenus, 'LICENCES-TIERCES.txt'), assemblerLicencesTierces(false), 'utf8');
writeFileSync(join(obtenus, 'LICENCES-TIERCES-DNN.txt'), assemblerLicencesTierces(true), 'utf8');

// Vérification : aucun chemin de l'ordinateur qui construit ne doit fuiter dans les fichiers produits.
const motifFuite = /\/Users\/|\/Volumes\/|\/home\/(?!web_user\b)[a-z]|C:\\\\Users/;
for (const nom of tousLesFichiers) {
  const contenu = readFileSync(join(obtenus, nom)).toString('latin1');
  if (motifFuite.test(contenu)) {
    throw new Error(`un chemin de la machine reste dans « ${nom} » : construction refusée.`);
  }
}

const livres = dossierVisionWeb();
const sha = (chemin) => (existsSync(chemin) ? createHash('sha256').update(readFileSync(chemin)).digest('hex') : 'absent');
console.log('\nRésultat :');
let tousPareils = true;
for (const nom of tousLesFichiers) {
  const obtenu = sha(join(obtenus, nom));
  const attendu = FICHIERS_VISION_WEB[nom];
  const livre = sha(join(livres, nom));
  if (obtenu !== attendu || obtenu !== livre) tousPareils = false;
  console.log(`  ${nom.padEnd(26)}  ${obtenu}${obtenu === attendu && obtenu === livre ? '  (identique au fichier livré)' : `  (épinglé : ${attendu || 'non épinglé'} ; livré : ${livre})`}`);
}
if (process.argv.includes('--remplacer')) {
  mkdirSync(livres, { recursive: true });
  for (const nom of tousLesFichiers) cpSync(join(obtenus, nom), join(livres, nom));
  console.log('\nLes fichiers de ressources/vision-web sont remplacés.');
}
if (!conserver) rmSync(travail, { recursive: true, force: true });
if (!tousPareils) {
  console.log('\nLes empreintes diffèrent : vérifiez la version d\'emsdk, ou épinglez les nouvelles dans src/cibles/commun/vision-natif.ts (FICHIERS_VISION_WEB_NOYAU / FICHIERS_VISION_WEB_DNN).');
  process.exitCode = 1;
}
