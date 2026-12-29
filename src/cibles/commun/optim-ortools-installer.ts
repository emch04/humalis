/**
 * OR-Tools installé sur la machine où le programme tourne : `humalis-ortools-cli` et, à côté de lui dans `lib/`, les seules
 * bibliothèques dont il a besoin. Le dossier se déplace et se copie tel quel entre deux machines du même système.
 *
 * Un seul chemin, celui de `scripts/installer-ortools.mjs` : la commande `humalis compile` le lance pour sa propre machine, et
 * celui qui déploie le relance sur la sienne (`npm run ortools`), dans l'image Docker comprise.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { dossierCacheOptim, type OptionsPreparationOptim } from './optim-natif.js';
import { archivesOrTools, HUMALIS_ORTOOLS_CLI_CPP, HUMALIS_ORTOOLS_CPP, HUMALIS_ORTOOLS_H, VERSION_ORTOOLS } from './optim-ortools-natif.js';

/** Ce qu'un projet emporte pour installer OR-Tools là où il tourne. */
export function fichiersInstallationOrTools(): Map<string, string> {
  return new Map([
    ['optim/ortools-sources/humalis-ortools.h', HUMALIS_ORTOOLS_H],
    ['optim/ortools-sources/humalis-ortools.cpp', HUMALIS_ORTOOLS_CPP],
    ['optim/ortools-sources/humalis-ortools-cli.cpp', HUMALIS_ORTOOLS_CLI_CPP],
    ['scripts/installer-ortools.mjs', installerOrToolsMjs()],
  ]);
}

/** Le paquet de cette machine, construit une seule fois dans le cache ; rend son dossier. */
export function preparerPaquetOrTools(options?: OptionsPreparationOptim): string {
  const cache = dossierCacheOptim(options?.cache);
  const atelier = join(cache, 'ortools', 'atelier');
  for (const [chemin, contenu] of fichiersInstallationOrTools()) {
    mkdirSync(dirname(join(atelier, chemin)), { recursive: true });
    writeFileSync(join(atelier, chemin), contenu);
  }
  options?.dire?.(`Préparation d'OR-Tools ${VERSION_ORTOOLS} pour cette machine (une seule fois)…`);
  try {
    const sortie = execFileSync(process.execPath, [join(atelier, 'scripts/installer-ortools.mjs'), '--paquet'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, HUMALIS_CACHE: cache, ...(options?.horsLigne ? { HUMALIS_HORS_LIGNE: '1' } : {}) },
    });
    return sortie.trim().split('\n').at(-1)!;
  } catch (erreur) {
    const dit = String((erreur as { stderr?: unknown }).stderr ?? '').trim();
    throw new Error(dit || (erreur as Error).message);
  }
}

/** `scripts/installer-ortools.mjs` : sans dépendance, lisible, refaisable. */
export function installerOrToolsMjs(): string {
  return `// Produit par Humalis : installe Google OR-Tools ${VERSION_ORTOOLS} (licence Apache 2.0) pour la machine où ce script tourne.
//   npm run ortools
// Il télécharge l'archive officielle, vérifie son empreinte SHA-256, compile l'enveloppe (optim/ortools-sources/) et écrit
// optim/ortools/<système>-<processeur>/ : le programme et, dans lib/, les bibliothèques dont il a besoin.
// Il faut un compilateur C++ (Debian, Ubuntu : apt-get install g++ ; Mac : xcode-select --install) et la commande tar.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { arch, homedir, platform } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ARCHIVES = ${JSON.stringify(archivesOrTools(), null, 2)};
const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sources = join(racine, 'optim', 'ortools-sources');
const machine = platform() + '-' + arch();
const destination = join(racine, 'optim', 'ortools', machine);
const PROGRAMME = 'humalis-ortools-cli';
const paquetSeul = process.argv.includes('--paquet');

class Refus extends Error {}

/** Le programme se lance et répond : une question inconnue suffit, il la refuse en JSON. */
function repond(dossier) {
  const programme = join(dossier, PROGRAMME);
  if (!existsSync(programme)) return false;
  const r = spawnSync(programme, [], { input: '{}', encoding: 'utf8', timeout: 30_000, env: {} });
  try { return typeof JSON.parse(r.stdout).erreur === 'string'; } catch { return false; }
}

function dossierCache() {
  if (process.env.HUMALIS_CACHE) return process.env.HUMALIS_CACHE;
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Caches', 'humalis');
  return join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'humalis');
}

function installationValable(dossier) {
  const nom = platform() === 'darwin' ? 'libortools.dylib' : 'libortools.so';
  for (const lib of ['lib', 'lib64']) {
    if (existsSync(join(dossier, 'include', 'ortools', 'sat', 'cp_model.h')) && existsSync(join(dossier, lib, nom))) return { include: join(dossier, 'include'), lib: join(dossier, lib) };
  }
  return null;
}

const empreinteDe = (contenu) => createHash('sha256').update(contenu).digest('hex');

/** L'archive officielle, extraite dans le cache ; HUMALIS_ORTOOLS_C désigne une installation déjà présente. */
async function obtenirOrTools(cache, archive) {
  if (process.env.HUMALIS_ORTOOLS_C) {
    const choisie = installationValable(process.env.HUMALIS_ORTOOLS_C);
    if (!choisie) throw new Refus('HUMALIS_ORTOOLS_C ne désigne pas une installation C++ d\\'OR-Tools : ' + process.env.HUMALIS_ORTOOLS_C);
    return choisie;
  }
  const extrait = join(cache, archive.dossierExtrait);
  const deja = installationValable(extrait);
  if (deja) return deja;
  const fichier = join(cache, archive.nomArchive);
  if (!existsSync(fichier) || empreinteDe(readFileSync(fichier)) !== archive.sha256) {
    if (process.env.HUMALIS_HORS_LIGNE === '1') throw new Refus('OR-Tools est absent du cache, et le mode hors ligne (HUMALIS_HORS_LIGNE=1) interdit de le télécharger.');
    console.error('Téléchargement de ' + archive.nomArchive + '…');
    let contenu;
    try {
      const reponse = await fetch(archive.url);
      if (!reponse.ok) throw new Error('réponse ' + reponse.status);
      contenu = Buffer.from(await reponse.arrayBuffer());
    } catch (erreur) {
      throw new Refus('OR-Tools n\\'a pas pu être téléchargé depuis ' + archive.url + ' (' + (erreur.cause?.message ?? erreur.message) + ').');
    }
    if (empreinteDe(contenu) !== archive.sha256) throw new Refus('L\\'archive d\\'OR-Tools reçue n\\'a pas l\\'empreinte SHA-256 attendue : elle a été écartée.');
    const provisoire = fichier + '.' + randomUUID();
    writeFileSync(provisoire, contenu);
    renameSync(provisoire, fichier);
  }
  // Extraite à part puis renommée : une extraction interrompue ne passe jamais pour une installation.
  const atelier = join(cache, 'extraction-' + randomUUID());
  mkdirSync(atelier, { recursive: true });
  try {
    execFileSync('tar', ['-xzf', fichier, '-C', atelier], { stdio: ['ignore', 'ignore', 'pipe'] });
    rmSync(extrait, { recursive: true, force: true });
    renameSync(join(atelier, archive.dossierExtrait), extrait);
  } catch (erreur) {
    throw new Refus('L\\'archive d\\'OR-Tools n\\'a pas pu être ouverte (commande tar) : ' + String(erreur.stderr || erreur.message).slice(0, 400));
  } finally {
    rmSync(atelier, { recursive: true, force: true });
  }
  const installee = installationValable(extrait);
  if (!installee) throw new Refus('OR-Tools a été extrait, mais ses fichiers sont introuvables dans ' + extrait + '.');
  return installee;
}

/** Les bibliothèques d'OR-Tools que le programme charge, directement ou non : [nom demandé, vrai fichier]. */
function bibliotheques(programme, lib) {
  const vraiLib = realpathSync(lib) + sep;
  const trouvees = new Map();
  if (platform() === 'darwin') {
    const aLire = [programme];
    while (aLire.length) {
      for (const ligne of execFileSync('otool', ['-L', aLire.pop()], { encoding: 'utf8' }).split('\\n').slice(1)) {
        const nom = /^\\s*@rpath\\/(\\S+)/.exec(ligne)?.[1];
        if (!nom || trouvees.has(nom) || !existsSync(join(lib, nom))) continue;
        trouvees.set(nom, realpathSync(join(lib, nom)));
        aLire.push(join(lib, nom));
      }
    }
  } else {
    const dit = execFileSync('ldd', [programme], { encoding: 'utf8', env: { ...process.env, LD_LIBRARY_PATH: lib } });
    const manquantes = [...dit.matchAll(/^\\s*(\\S+) => not found/gm)].map((m) => m[1]);
    if (manquantes.length) throw new Refus('Il manque à ce système : ' + manquantes.join(', ') + '.');
    for (const [, nom, chemin] of dit.matchAll(/^\\s*(\\S+) => (\\/.+?) \\(0x/gm)) {
      const vrai = realpathSync(chemin);
      if (vrai.startsWith(vraiLib)) trouvees.set(nom, vrai);
    }
  }
  if (!trouvees.size) throw new Refus('Aucune bibliothèque d\\'OR-Tools n\\'a été reconnue dans le programme compilé.');
  return trouvees;
}

function compiler(cxx, options) {
  const r = spawnSync(cxx, options, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error?.code === 'ENOENT') throw new Refus('Il faut un compilateur C++ (« ' + cxx + ' » est introuvable). Debian, Ubuntu : apt-get install g++. Mac : xcode-select --install.');
  if (r.status !== 0) throw new Refus('La compilation de l\\'enveloppe OR-Tools a échoué : ' + (r.stderr || r.error?.message || '').slice(0, 800));
}

/** Le paquet de cette machine, dans le cache : construit une seule fois par version et par sources. */
async function preparerPaquet() {
  const archive = ARCHIVES[machine];
  if (!archive) throw new Refus('OR-Tools ne s\\'installe pas tout seul sur ' + machine + '. Compile « optim/ortools-sources » avec ton installation, puis donne le programme dans HUMALIS_ORTOOLS_CLI.');
  if (platform() === 'linux' && !process.report.getReport().header.glibcVersionRuntime) {
    throw new Refus('OR-Tools n\\'est pas distribué pour ce Linux (musl, comme Alpine) : prends un système à glibc, par exemple l\\'image node:24-slim.');
  }
  const contenus = ['humalis-ortools.h', 'humalis-ortools.cpp', 'humalis-ortools-cli.cpp'].map((f) => readFileSync(join(sources, f)));
  const empreinte = empreinteDe(Buffer.concat([...contenus, readFileSync(fileURLToPath(import.meta.url)), Buffer.from(process.env.HUMALIS_ORTOOLS_C || '')])).slice(0, 12);
  const cache = join(dossierCache(), 'ortools');
  const paquet = join(cache, 'paquet-' + empreinte + '-' + machine);
  if (repond(paquet)) return paquet;

  mkdirSync(cache, { recursive: true });
  const { include, lib } = await obtenirOrTools(cache, archive);
  const mac = platform() === 'darwin';
  const cxx = process.env.CXX || (mac ? 'clang++' : 'c++');
  const atelier = join(cache, 'construction-' + randomUUID());
  mkdirSync(join(atelier, 'lib'), { recursive: true });
  try {
    console.error('Compilation de l\\'enveloppe OR-Tools (une seule fois)…');
    const objet = join(atelier, 'enveloppe.o');
    const programme = join(atelier, PROGRAMME);
    compiler(cxx, ['-O2', '-std=c++17', '-DOR_PROTO_DLL=', '-I' + sources, '-I' + include, '-c', join(sources, 'humalis-ortools.cpp'), '-o', objet]);
    // Le chemin des bibliothèques est relatif au programme : le dossier entier se déplace. Sous Linux, l'ancienne forme (RPATH)
    // vaut aussi pour les bibliothèques des bibliothèques.
    const chemin = mac ? ['-Wl,-rpath,@loader_path/lib'] : ['-Wl,--disable-new-dtags', '-Wl,-rpath,$ORIGIN/lib', '-Wl,-rpath-link,' + lib];
    compiler(cxx, ['-O2', '-std=c++17', '-I' + sources, join(sources, 'humalis-ortools-cli.cpp'), objet, '-L' + lib,
      ...['ortools', 'protobuf', 'absl_log_internal_message', 'absl_log_internal_check_op', 'absl_raw_logging_internal', 'absl_strings', 'absl_time'].map((l) => '-l' + l),
      ...chemin, mac ? '-lc++' : '-lstdc++', '-o', programme]);
    for (const [nom, fichier] of bibliotheques(programme, lib)) {
      copyFileSync(fichier, join(atelier, 'lib', basename(nom)));
      chmodSync(join(atelier, 'lib', basename(nom)), 0o755);
    }
    rmSync(objet);
    if (!repond(atelier)) throw new Refus('OR-Tools est compilé, mais le programme ne se lance pas sur cette machine : ' + (spawnSync(programme, [], { input: '{}', encoding: 'utf8', env: {} }).stderr || '').slice(0, 400));
    rmSync(paquet, { recursive: true, force: true });
    renameSync(atelier, paquet);
  } finally {
    rmSync(atelier, { recursive: true, force: true });
  }
  return paquet;
}

try {
  const paquet = await preparerPaquet();
  if (paquetSeul) {
    console.log(paquet);
  } else {
    rmSync(destination, { recursive: true, force: true });
    mkdirSync(dirname(destination), { recursive: true });
    cpSync(paquet, destination, { recursive: true });
    if (!repond(destination)) throw new Refus('OR-Tools est copié dans ' + destination + ', mais ne se lance pas.');
    console.log('OR-Tools ${VERSION_ORTOOLS} est installé pour cette machine : optim/ortools/' + machine + '/');
  }
} catch (erreur) {
  console.error(erreur instanceof Refus ? erreur.message : erreur);
  process.exitCode = 1;
}
`;
}
