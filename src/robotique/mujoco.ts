/**
 * MuJoCo (licence Apache 2, https://github.com/google-deepmind/mujoco), le simulateur physique de la Zone 5 :
 * `humalis lancer … --monde …` et les essais `test "…" dans le monde "…"`. Le compilateur n'en dépend pas : seul le
 * lanceur de simulation s'en sert, comme whisper.cpp pour la parole.
 *
 * La bibliothèque C de la publication officielle 4.1.0 est téléchargée une fois dans le cache de Humalis
 * (HUMALIS_CACHE), depuis GitHub, et vérifiée par l'empreinte SHA-256 que GitHub publie pour chaque archive (épinglée
 * ici). Une archive dont l'empreinte diffère est écartée ; hors ligne et sans cache, la simulation est refusée avec
 * un message qui dit quoi faire.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { arch as architectureMachine, platform } from 'node:os';
import { join } from 'node:path';
import { dossierCacheHumalis } from '../cibles/commun/whisper-natif.js';

export const VERSION_MUJOCO = '4.1.0';

export interface ArchiveMujoco {
  nom: string;
  sha256: string;
  /** En octets, telle que GitHub la publie. */
  taille: number;
  systeme: 'darwin' | 'linux' | 'win32';
}

/** Les archives de la publication 4.1.0 (1er décembre 2026) et leur empreinte publiée par GitHub. */
export const ARCHIVES_MUJOCO: Readonly<Record<string, ArchiveMujoco>> = {
  darwin: { nom: 'mujoco-4.1.0-macos-universal2.dmg', sha256: 'd32ee72dbb63a9a3e40947fabe89d8f16f19c8709c8a7e18ad43797b0ce4e699', taille: 54457954, systeme: 'darwin' },
  'linux-x64': { nom: 'mujoco-4.1.0-linux-x86_64.tar.gz', sha256: '37ccefc17bbd880239337c1a51622140b19287769130acb619ceccf921eae8a7', taille: 30067711, systeme: 'linux' },
  'linux-arm64': { nom: 'mujoco-4.1.0-linux-aarch64.tar.gz', sha256: '622b605b48805efc24ddc536d5e4bddcd555840290823f96e0ae5070c213b2af', taille: 29508201, systeme: 'linux' },
  'win32-x64': { nom: 'mujoco-4.1.0-windows-x86_64.zip', sha256: '1c5c6ec5da048e242082ea794e92fc52fe4bb0e90f4cf474407b233edc52e748', taille: 22238565, systeme: 'win32' },
};

export const adresseMujoco = (archive: ArchiveMujoco): string => `https://github.com/google-deepmind/mujoco/releases/download/${VERSION_MUJOCO}/${archive.nom}`;

/** L'archive de ce système (le Mac : une seule archive universelle pour Apple Silicon et Intel). */
export function archiveMujoco(plateforme: string = platform(), architecture: string = architectureMachine()): ArchiveMujoco | undefined {
  if (plateforme === 'darwin') return ARCHIVES_MUJOCO.darwin;
  return ARCHIVES_MUJOCO[`${plateforme}-${architecture}`];
}

/** Ce que le lanceur passe au compilateur C, et où la bibliothèque est rangée. */
export interface MujocoPret {
  /** Le dossier où se trouve `mujoco/mujoco.h` (sur le Mac : les en-têtes du framework, lus par -F). */
  include: string;
  /** Les options du compilateur C : en-têtes, bibliothèque, chemin de recherche à l'exécution. */
  options: string[];
  /** Le dossier de la bibliothèque partagée (Windows : à ajouter au PATH pour lancer). */
  bibliotheque: string;
  /** L'application de MuJoCo livrée avec la publication (la fenêtre), quand elle y est. */
  application?: string;
}

export interface OptionsMujoco {
  dire?: (message: string) => void;
  /** Le téléchargement (curl par défaut) ; remplacé par les essais. */
  telecharger?: (adresse: string, destination: string) => void;
  cache?: string;
  plateforme?: string;
  architecture?: string;
  /** Une autre archive que celle du système (les essais). */
  archive?: ArchiveMujoco;
}

const empreinte = (fichier: string): string => createHash('sha256').update(readFileSync(fichier)).digest('hex');

function telechargerAvecCurl(adresse: string, destination: string): void {
  execFileSync('curl', ['-sSfL', '--proto', '=https', '-o', destination, adresse], { stdio: ['ignore', 'ignore', 'pipe'] });
}

/** Le dossier extrait est prêt quand son en-tête et sa bibliothèque y sont. */
function pret(dossier: string, systeme: ArchiveMujoco['systeme']): MujocoPret | undefined {
  if (systeme === 'darwin') {
    const framework = join(dossier, 'mujoco.framework');
    if (!existsSync(join(framework, 'Headers', 'mujoco.h'))) return undefined;
    const application = join(dossier, 'MuJoCo.app');
    return {
      include: join(framework, 'Headers'),
      options: [`-F${dossier}`, '-framework', 'mujoco', `-Wl,-rpath,${dossier}`],
      bibliotheque: dossier,
      ...(existsSync(application) ? { application } : {}),
    };
  }
  const include = join(dossier, 'include');
  const lib = join(dossier, 'lib');
  if (!existsSync(join(include, 'mujoco', 'mujoco.h'))) return undefined;
  if (systeme === 'win32') return { include, options: [`-I${include}`, `-L${lib}`, '-lmujoco'], bibliotheque: join(dossier, 'bin') };
  return { include, options: [`-I${include}`, `-L${lib}`, '-lmujoco', `-Wl,-rpath,${lib}`], bibliotheque: lib };
}

/** Le premier dossier qui porte ce nom, à deux niveaux au plus (l'image disque de la publication). */
function chercher(dossier: string, nom: string, profondeur = 2): string | undefined {
  let entrees;
  try { entrees = readdirSync(dossier, { withFileTypes: true }); } catch { return undefined; }
  for (const e of entrees) if (e.name === nom) return join(dossier, e.name);
  if (profondeur === 0) return undefined;
  for (const e of entrees) {
    if (!e.isDirectory() || e.isSymbolicLink() || e.name.endsWith('.framework')) continue;
    const trouve = chercher(join(dossier, e.name), nom, profondeur - 1);
    if (trouve) return trouve;
  }
  return undefined;
}

/** Extrait l'archive vérifiée dans `destination` (vide). */
function extraire(fichier: string, archive: ArchiveMujoco, destination: string): void {
  mkdirSync(destination, { recursive: true });
  if (archive.systeme === 'darwin') {
    // L'image disque, montée en lecture seule et sans fenêtre du Finder, le temps d'en copier le framework.
    const montage = mkdtempSync(join(destination, '..', 'montage-'));
    try {
      execFileSync('hdiutil', ['attach', '-nobrowse', '-readonly', '-noautoopen', '-mountpoint', montage, fichier], { stdio: 'ignore', timeout: 120_000 });
    } catch {
      rmSync(montage, { recursive: true, force: true });
      throw new Error('macOS refuse de monter l\'image disque (la session du Mac est peut-être verrouillée, ou l\'accès aux volumes est refusé à ce programme) ; ouvrez la session et relancez.');
    }
    try {
      const framework = chercher(montage, 'mujoco.framework');
      if (!framework) throw new Error(`l'image disque de MuJoCo ${VERSION_MUJOCO} ne contient pas mujoco.framework.`);
      cpSync(framework, join(destination, 'mujoco.framework'), { recursive: true, verbatimSymlinks: true });
      const application = chercher(montage, 'MuJoCo.app');
      if (application) cpSync(application, join(destination, 'MuJoCo.app'), { recursive: true, verbatimSymlinks: true });
    } finally {
      execFileSync('hdiutil', ['detach', montage, '-quiet'], { stdio: 'ignore' });
      rmSync(montage, { recursive: true, force: true });
    }
    return;
  }
  const temporaire = mkdtempSync(join(destination, '..', 'extraction-'));
  try {
    // tar lit aussi le zip de Windows (bsdtar, livré avec Windows 10 et 11).
    execFileSync('tar', ['-xf', fichier, '-C', temporaire], { stdio: 'ignore' });
    const entrees = readdirSync(temporaire);
    const racine = entrees.length === 1 && existsSync(join(temporaire, entrees[0]!, 'include')) ? join(temporaire, entrees[0]!) : temporaire;
    for (const e of readdirSync(racine)) renameSync(join(racine, e), join(destination, e));
  } finally {
    rmSync(temporaire, { recursive: true, force: true });
  }
}

/**
 * MuJoCo prêt à compiler et à lancer : téléchargé si l'archive manque ou est abîmée, vérifié, extrait une fois.
 * Lève une erreur en français (système sans publication, hors ligne sans cache, empreinte fausse).
 */
export function preparerMujoco(options: OptionsMujoco = {}): MujocoPret {
  const archive = options.archive ?? archiveMujoco(options.plateforme, options.architecture);
  if (!archive) {
    throw new Error(`MuJoCo ${VERSION_MUJOCO} n'a pas de publication pour ce système (${options.plateforme ?? platform()}, ${options.architecture ?? architectureMachine()}) : la simulation tourne sur macOS, Linux (x86_64, aarch64) et Windows (x86_64).`);
  }
  const parent = join(options.cache ?? dossierCacheHumalis(), 'mujoco');
  const dossier = join(parent, VERSION_MUJOCO);
  const deja = pret(dossier, archive.systeme);
  if (deja) return deja;
  mkdirSync(parent, { recursive: true });
  const fichier = join(parent, archive.nom);
  if (!existsSync(fichier) || empreinte(fichier) !== archive.sha256) {
    rmSync(fichier, { force: true });
    (options.dire ?? (() => {}))(`Téléchargement de MuJoCo ${VERSION_MUJOCO} (licence Apache 2, ${Math.round(archive.taille / 1e6)} Mo), une seule fois…`);
    try {
      (options.telecharger ?? telechargerAvecCurl)(adresseMujoco(archive), fichier);
    } catch {
      rmSync(fichier, { force: true });
      throw new Error(`MuJoCo ${VERSION_MUJOCO} n'est pas dans le cache de Humalis et n'a pas pu être téléchargé depuis ${adresseMujoco(archive)} : vérifiez la connexion, puis relancez. La simulation n'a pas tourné.`);
    }
    if (!existsSync(fichier) || empreinte(fichier) !== archive.sha256) {
      rmSync(fichier, { force: true });
      throw new Error(`l'archive de MuJoCo ${VERSION_MUJOCO} téléchargée n'a pas l'empreinte SHA-256 attendue : elle a été écartée. La simulation n'a pas tourné.`);
    }
  }
  rmSync(dossier, { recursive: true, force: true });
  try {
    extraire(fichier, archive, dossier);
  } catch (erreur) {
    rmSync(dossier, { recursive: true, force: true });
    throw new Error(`l'archive de MuJoCo ${VERSION_MUJOCO} ne s'extrait pas : ${(erreur as Error).message}`);
  }
  const fait = pret(dossier, archive.systeme);
  if (!fait) {
    rmSync(dossier, { recursive: true, force: true });
    throw new Error(`l'archive de MuJoCo ${VERSION_MUJOCO} n'a pas la forme attendue (mujoco/mujoco.h manque).`);
  }
  return fait;
}

/* ─── MuJoCo en WebAssembly (le paquet officiel @mujoco/mujoco) ───────── */

/**
 * Le paquet npm officiel de MuJoCo 4.1.0 (Apache 2), compilé en WebAssembly par Google DeepMind : le moteur du monde
 * simulé dans Node (`humalis lancer … --monde`, les essais), le même sur tous les systèmes. Téléchargé une fois dans
 * le cache, vérifié par son empreinte SHA-256 et par l'intégrité SHA-512 que publie le registre npm.
 */
export const PAQUET_MUJOCO_WASM = {
  adresse: `https://registry.npmjs.org/@mujoco/mujoco/-/mujoco-${VERSION_MUJOCO}.tgz`,
  sha256: 'd312a6de29c529eb8a928f487e670346abee6e1dcd632bd3e9765b559eabc900',
  integrite: 'sha512-o24tXKVpfg/cxTam0mw5jijh8X76yz3HFaCWmrgdV+e1/7+Fd/09HD6QXlLssF0YHSg8JlEhcfUDDwjg5k3ZZA==',
  taille: 3475429,
} as const;

/** Le module JavaScript de MuJoCo en WebAssembly (mujoco.js, à côté de mujoco.wasm), prêt à importer. */
export function preparerMujocoWasm(options: Omit<OptionsMujoco, 'archive' | 'plateforme' | 'architecture'> & { paquet?: { adresse: string; sha256: string; integrite: string; taille: number } } = {}): string {
  const paquet = options.paquet ?? PAQUET_MUJOCO_WASM;
  const parent = join(options.cache ?? dossierCacheHumalis(), 'mujoco');
  const dossier = join(parent, `wasm-${VERSION_MUJOCO}`);
  const module = join(dossier, 'package', 'mujoco.js');
  if (existsSync(module) && existsSync(join(dossier, 'package', 'mujoco.wasm'))) return module;
  mkdirSync(parent, { recursive: true });
  const fichier = join(parent, `mujoco-npm-${VERSION_MUJOCO}.tgz`);
  const verifie = () => {
    const octets = readFileSync(fichier);
    return createHash('sha256').update(octets).digest('hex') === paquet.sha256 && `sha512-${createHash('sha512').update(octets).digest('base64')}` === paquet.integrite;
  };
  if (!existsSync(fichier) || !verifie()) {
    rmSync(fichier, { force: true });
    (options.dire ?? (() => {}))(`Téléchargement de MuJoCo ${VERSION_MUJOCO} en WebAssembly (paquet officiel @mujoco/mujoco, licence Apache 2, ${Math.round(paquet.taille / 1e5) / 10} Mo), une seule fois…`);
    try {
      (options.telecharger ?? telechargerAvecCurl)(paquet.adresse, fichier);
    } catch {
      rmSync(fichier, { force: true });
      throw new Error(`MuJoCo ${VERSION_MUJOCO} n'est pas dans le cache de Humalis et n'a pas pu être téléchargé depuis ${paquet.adresse} : vérifiez la connexion, puis relancez. La simulation n'a pas tourné.`);
    }
    if (!existsSync(fichier) || !verifie()) {
      rmSync(fichier, { force: true });
      throw new Error(`le paquet de MuJoCo ${VERSION_MUJOCO} téléchargé n'a pas l'empreinte attendue : il a été écarté. La simulation n'a pas tourné.`);
    }
  }
  rmSync(dossier, { recursive: true, force: true });
  mkdirSync(dossier, { recursive: true });
  try {
    execFileSync('tar', ['-xzf', fichier, '-C', dossier], { stdio: 'ignore' });
  } catch (erreur) {
    rmSync(dossier, { recursive: true, force: true });
    throw new Error(`le paquet de MuJoCo ${VERSION_MUJOCO} ne s'extrait pas : ${(erreur as Error).message}`);
  }
  if (!existsSync(module)) {
    rmSync(dossier, { recursive: true, force: true });
    throw new Error(`le paquet de MuJoCo ${VERSION_MUJOCO} n'a pas la forme attendue (package/mujoco.js manque).`);
  }
  return module;
}
