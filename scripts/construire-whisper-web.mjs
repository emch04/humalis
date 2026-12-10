#!/usr/bin/env node
/**
 * Construit whisper.cpp en WebAssembly pour « transcrire » sur le web et le bureau (IA7), une fois par ordinateur :
 * les sources officielles v1.9.6 (empreinte vérifiée), le pont src/cibles/commun/whisper-natif.ts
 * (WHISPER_HUMALIS_WEB_CPP), emsdk à la version épinglée. Le résultat va dans le cache Humalis (HUMALIS_CACHE) ;
 * la commande le recopie dans chaque projet qui transcrit, après avoir vérifié ses empreintes.
 *
 *   EMSDK=<dossier d'emsdk> node --experimental-loader ./scripts/charger-typescript.mjs scripts/construire-whisper-web.mjs
 *
 * Il faut : emsdk (activé à la version VERSION_EMSDK), CMake, et quelques minutes.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { FICHIERS_WHISPER_WEB, VERSION_EMSDK, WHISPER_HUMALIS_WEB_CPP, dossierCacheHumalis, dossierWhisperWeb, preparerSourcesWhisper } from '../src/cibles/commun/whisper-natif.ts';

const emsdk = process.env.EMSDK;
if (!emsdk || !existsSync(join(emsdk, 'emsdk_env.sh'))) {
  console.error(`Indiquez le dossier d'emsdk ${VERSION_EMSDK} dans la variable EMSDK.`);
  process.exit(1);
}
/** Une commande dans l'environnement d'emsdk. */
const em = (commande, cwd) => execFileSync('bash', ['-c', `source "${emsdk}/emsdk_env.sh" >/dev/null 2>&1 && ${commande}`], { cwd, stdio: 'inherit' });
const version = execFileSync('bash', ['-c', `source "${emsdk}/emsdk_env.sh" >/dev/null 2>&1 && emcc --version`], { encoding: 'utf8' });
if (!version.includes(VERSION_EMSDK)) {
  console.error(`emsdk doit être à la version ${VERSION_EMSDK} (les empreintes du résultat en dépendent) : « ./emsdk install ${VERSION_EMSDK} && ./emsdk activate ${VERSION_EMSDK} ».`);
  process.exit(1);
}

const sources = preparerSourcesWhisper((m) => console.log(m));
const travail = join(dossierCacheHumalis(), 'whisper', 'construction-web');
rmSync(travail, { recursive: true, force: true });
mkdirSync(travail, { recursive: true });
// Aucun chemin de l'ordinateur qui construit ne doit rester dans le module : le résultat est le même partout.
const prefixes = [[sources, 'whisper.cpp'], [travail, 'construction'], [emsdk, 'emsdk']].flatMap(([chemin, nom]) => [...new Set([chemin, realpathSync.native(chemin)])].map((c) => `-ffile-prefix-map=${c}=${nom}`));
const drapeaux = ['-pthread -msimd128', ...prefixes].join(' ');
console.log('Configuration de whisper.cpp pour WebAssembly…');
em(`emcmake cmake -S "${sources}" -B construction -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DWHISPER_BUILD_EXAMPLES=OFF -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_SERVER=OFF -DGGML_NATIVE=OFF -DGGML_OPENMP=OFF -DCMAKE_C_FLAGS="${drapeaux}" -DCMAKE_CXX_FLAGS="${drapeaux}"`, travail);
console.log('Compilation de whisper.cpp…');
em(`cmake --build construction --target whisper -j ${Math.max(1, Math.min(8, cpus().length - 1))}`, travail);

writeFileSync(join(travail, 'whisper_humalis_web.cpp'), WHISPER_HUMALIS_WEB_CPP);
const bibliotheques = ['construction/src/libwhisper.a', 'construction/ggml/src/libggml.a', 'construction/ggml/src/libggml-base.a', 'construction/ggml/src/libggml-cpu.a'];
for (const b of bibliotheques) if (!existsSync(join(travail, b))) throw new Error(`bibliothèque attendue absente : ${b}`);
const sortie = join(travail, 'sortie');
mkdirSync(sortie, { recursive: true });
console.log('Édition des liens du module…');
em([
  'em++ -O3', drapeaux, 'whisper_humalis_web.cpp',
  `-I "${join(sources, 'include')}" -I "${join(sources, 'ggml', 'include')}"`,
  ...bibliotheques,
  '-lembind -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=worker -sALLOW_MEMORY_GROWTH=1',
  '-sINITIAL_MEMORY=256MB -sMAXIMUM_MEMORY=4GB -sSTACK_SIZE=4MB',
  "-sPTHREAD_POOL_SIZE='Math.min(8,navigator.hardwareConcurrency||4)'",
  '-o sortie/whisper-humalis.js',
].join(' '), travail);

const destination = dossierWhisperWeb();
rmSync(destination, { recursive: true, force: true });
mkdirSync(destination, { recursive: true });
for (const nom of ['whisper-humalis.js', 'whisper-humalis.wasm']) cpSync(join(sortie, nom), join(destination, nom));
cpSync(join(sources, 'LICENSE'), join(destination, 'LICENSE'));
console.log(`\nConstruit dans ${destination} :`);
let tousPareils = true;
for (const nom of ['whisper-humalis.js', 'whisper-humalis.wasm', 'LICENSE']) {
  const sha = createHash('sha256').update(readFileSync(join(destination, nom))).digest('hex');
  const attendu = FICHIERS_WHISPER_WEB[nom];
  if (attendu !== sha) tousPareils = false;
  console.log(`  ${nom}  ${sha}${attendu === sha ? '  (conforme)' : `  (attendu : ${attendu ?? 'non épinglé'})`}`);
}
rmSync(travail, { recursive: true, force: true });
if (!tousPareils) {
  console.log('\nLes empreintes diffèrent de celles épinglées dans src/cibles/commun/whisper-natif.ts (FICHIERS_WHISPER_WEB).');
  process.exitCode = 1;
}
