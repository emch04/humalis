/**
 * Découverte des outils externes de la cible Unreal Engine 5 :
 * - Unreal Engine 5.9+ (`HUMALIS_UNREAL`, `UNREAL_ENGINE`, `UE_ROOT`, dossier standard ou `PATH`),
 * - nombre de fichiers C++ compilés en même temps, d'après la mémoire de l'ordinateur,
 * - Blender (5.2 LTS / 5.3+) et FFmpeg s'ils sont installés.
 *
 * Aucun outil externe n'est requis pour compiler un projet texte : ils n'interviennent qu'à l'importation,
 * la construction ou le rendu hors écran, et sont toujours appelés sans shell (`spawnSync` avec tableau d'arguments).
 */
import { spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, readFileSync, statSync } from 'node:fs';
import { availableParallelism, homedir, totalmem } from 'node:os';
import { basename, delimiter, dirname, isAbsolute, join, resolve } from 'node:path';
import { VERSION_UNREAL, VERSION_UNREAL_MAJEURE, VERSION_UNREAL_MINEURE } from './version.js';

export interface InstallationUnreal {
  ok: true;
  racine: string;
  editeurCmd: string;
  runUat?: string;
  version: string;
  majeure: number;
  mineure: number;
  correctif: number;
}

export interface RefusUnreal {
  ok: false;
  raison: 'variable-invalide' | 'trop-ancien' | 'absent';
  version?: string;
  message: string;
}

export type ResultatUnreal = InstallationUnreal | RefusUnreal;

export interface OptionsDecouverteUnreal {
  env?: Record<string, string | undefined>;
  plateforme?: NodeJS.Platform;
  dossierPersonnel?: string;
  existe?: (chemin: string) => boolean;
  lire?: (chemin: string) => string | undefined;
}

export interface OutilExterne {
  chemin: string;
  version: string;
}

function sousDossierBinaires(plateforme: NodeJS.Platform): { dossier: string; editeurCmd: string; runUat: string } {
  if (plateforme === 'win32') return { dossier: 'Win64', editeurCmd: 'UnrealEditor-Cmd.exe', runUat: 'RunUAT.bat' };
  if (plateforme === 'linux') return { dossier: 'Linux', editeurCmd: 'UnrealEditor-Cmd', runUat: 'RunUAT.sh' };
  return { dossier: 'Mac', editeurCmd: 'UnrealEditor-Cmd', runUat: 'RunUAT.sh' };
}

/** Déduit le dossier racine d'Unreal depuis un chemin (racine UE_5.9, UnrealEditor-Cmd, ou UnrealEditor.app). */
function normaliserRacine(candidat: string, plateforme: NodeJS.Platform): string {
  const propre = candidat.replace(/[\\/]+$/, '');
  const nom = basename(propre);
  const { editeurCmd } = sousDossierBinaires(plateforme);
  if (nom === editeurCmd || nom === 'UnrealEditor' || nom === 'UnrealEditor.exe' || nom === 'UnrealEditor.app') {
    // .../Engine/Binaries/<Plateforme>/UnrealEditor-Cmd → remonte de 3 niveaux vers la racine UE
    return dirname(dirname(dirname(dirname(propre))));
  }
  if (nom === 'Engine') return dirname(propre);
  return propre;
}

function lireVersionBuild(racine: string, lire: (chemin: string) => string | undefined): { majeure: number; mineure: number; correctif: number; version: string } | undefined {
  const texte = lire(join(racine, 'Engine', 'Build', 'Build.version'));
  if (!texte) return undefined;
  try {
    const json = JSON.parse(texte) as { MajorVersion?: unknown; MinorVersion?: unknown; PatchVersion?: unknown };
    if (typeof json.MajorVersion !== 'number' || typeof json.MinorVersion !== 'number') return undefined;
    const correctif = typeof json.PatchVersion === 'number' ? json.PatchVersion : 0;
    return {
      majeure: json.MajorVersion,
      mineure: json.MinorVersion,
      correctif,
      version: `${json.MajorVersion}.${json.MinorVersion}.${correctif}`,
    };
  } catch {
    return undefined;
  }
}

function versionSuffisante(majeure: number, mineure: number): boolean {
  return majeure > VERSION_UNREAL_MAJEURE || (majeure === VERSION_UNREAL_MAJEURE && mineure >= VERSION_UNREAL_MINEURE);
}

/** Emplacements connus d'Unreal Engine 5.9+ selon le système (sans chemin propre à une machine). */
function candidatsStandards(plateforme: NodeJS.Platform, env: Record<string, string | undefined>, dossierPersonnel: string): string[] {
  const versions = ['UE_5.10', 'UE_5.9'];
  const liste: string[] = [];
  if (plateforme === 'darwin') {
    const racineComptes = dirname(dossierPersonnel);
    for (const v of versions) {
      liste.push(join(racineComptes, 'Shared', 'Epic Games', v));
      liste.push(join('/Applications', 'Epic Games', v));
    }
    liste.push('/opt/UnrealEngine');
  } else if (plateforme === 'win32') {
    const base = env.ProgramFiles ?? 'C:/Program Files';
    for (const v of versions) liste.push(join(base, 'Epic Games', v));
  } else {
    for (const v of versions) {
      liste.push(join(dossierPersonnel, 'UnrealEngine', v));
      liste.push(join('/opt', 'UnrealEngine', v));
    }
    liste.push(join(dossierPersonnel, 'UnrealEngine'), '/opt/UnrealEngine');
  }
  return liste;
}

function lireFichierUtf8(chemin: string): string | undefined {
  try {
    return readFileSync(chemin, 'utf8');
  } catch {
    return undefined;
  }
}

function verifierCandidat(
  candidat: string,
  plateforme: NodeJS.Platform,
  existe: (chemin: string) => boolean,
  lire: (chemin: string) => string | undefined,
): ResultatUnreal | undefined {
  // Un chemin relatif écrit exprès (HUMALIS_UNREAL=../UE_5.9) part du dossier courant.
  if (!isAbsolute(candidat) && !/^[A-Za-z]:[\\/]/.test(candidat)) candidat = resolve(candidat);
  const { dossier, editeurCmd, runUat } = sousDossierBinaires(plateforme);
  const racine = normaliserRacine(candidat, plateforme);
  const binaire = join(racine, 'Engine', 'Binaries', dossier, editeurCmd);
  const binaireDirect = existe(candidat) && basename(candidat) === editeurCmd ? candidat : undefined;
  const cmd = binaireDirect ?? (existe(binaire) ? binaire : undefined);
  if (!cmd) return undefined;

  const infoVersion = lireVersionBuild(racine, lire);
  const uat = join(racine, 'Engine', 'Build', 'BatchFiles', runUat);
  if (infoVersion && !versionSuffisante(infoVersion.majeure, infoVersion.mineure)) {
    return {
      ok: false,
      raison: 'trop-ancien',
      version: infoVersion.version,
      message: `Unreal Engine ${infoVersion.version} est trop ancien pour ce projet (il faut Unreal Engine ${VERSION_UNREAL} ou plus récent) : indiquez une installation plus récente dans HUMALIS_UNREAL ou compilez avec --sans-importer.`,
    };
  }
  const version = infoVersion?.version ?? `${VERSION_UNREAL}.0`;
  return {
    ok: true,
    racine,
    editeurCmd: cmd,
    ...(existe(uat) ? { runUat: uat } : {}),
    version,
    majeure: infoVersion?.majeure ?? VERSION_UNREAL_MAJEURE,
    mineure: infoVersion?.mineure ?? VERSION_UNREAL_MINEURE,
    correctif: infoVersion?.correctif ?? 0,
  };
}

/**
 * Cherche Unreal Engine 5.9+ sur la machine : `HUMALIS_UNREAL`, sinon `UNREAL_ENGINE` / `UE_ROOT`, sinon les
 * emplacements standard de la plateforme. Rend toujours un résultat structuré (installation ou refus clair).
 */
export function trouverUnreal(options: OptionsDecouverteUnreal = {}): ResultatUnreal {
  const env = options.env ?? process.env;
  const plateforme = options.plateforme ?? process.platform;
  const dossierPersonnel = options.dossierPersonnel ?? homedir();
  const existe = options.existe ?? existsSync;
  const lire = options.lire ?? lireFichierUtf8;

  const explicite = env.HUMALIS_UNREAL?.trim();
  if (explicite) {
    const verif = verifierCandidat(explicite, plateforme, existe, lire);
    if (verif) return verif;
    return {
      ok: false,
      raison: 'variable-invalide',
      message: `La variable HUMALIS_UNREAL (« ${explicite} ») ne pointe pas vers une installation Unreal Engine ${VERSION_UNREAL}+ valide (UnrealEditor-Cmd introuvable). Corrigez HUMALIS_UNREAL ou compilez avec --sans-importer.`,
    };
  }

  let tropAncien: RefusUnreal | undefined;
  const variables = [env.UNREAL_ENGINE?.trim(), env.UE_ROOT?.trim()].filter((v): v is string => Boolean(v));
  const candidats = [...variables, ...candidatsStandards(plateforme, env, dossierPersonnel)];
  for (const candidat of candidats) {
    const verif = verifierCandidat(candidat, plateforme, existe, lire);
    if (!verif) continue;
    if (verif.ok) return verif;
    if (verif.raison === 'trop-ancien' && !tropAncien) tropAncien = verif;
  }

  if (tropAncien) return tropAncien;
  return {
    ok: false,
    raison: 'absent',
    message: `Unreal Engine ${VERSION_UNREAL} ou plus récent est introuvable sur cette machine : installez Unreal Engine ${VERSION_UNREAL} ou indiquez son chemin dans HUMALIS_UNREAL (ou compilez avec --sans-importer).`,
  };
}

/**
 * Combien de fichiers C++ Unreal compile en même temps : chacun peut demander plusieurs gigaoctets, donc un pour 8 Go de
 * mémoire, sans dépasser le nombre de cœurs. Les scripts produits (construire.sh, construire.ps1) font le même calcul.
 */
export function actionsParallelesUnreal(octets: number = totalmem(), coeurs: number = availableParallelism()): number {
  return Math.max(1, Math.min(Math.max(1, coeurs), Math.round(octets / 1024 ** 3 / 8)));
}

/** `BuildConfiguration.xml` d'UnrealBuildTool, pour un ordinateur qui a peu de mémoire : facultatif, à copier à la main. */
export function configurationPeuDeMemoire(maxActions = 2): string {
  const actions = Math.max(1, Math.min(8, Math.trunc(maxActions)));
  return [
    '<?xml version="1.0" encoding="utf-8" ?>',
    '<Configuration xmlns="https://www.unrealengine.com/BuildConfiguration">',
    '  <ParallelExecutor>',
    `    <MaxProcessorCount>${actions}</MaxProcessorCount>`,
    '  </ParallelExecutor>',
    '  <BuildConfiguration>',
    `    <MaxParallelActions>${actions}</MaxParallelActions>`,
    '    <bAllowUBAExecutor>false</bAllowUBAExecutor>',
    '  </BuildConfiguration>',
    '</Configuration>',
    '',
  ].join('\n');
}

/** Emplacement standard de `BuildConfiguration.xml` pour l'utilisateur courant. */
export function cheminBuildConfiguration(plateforme: NodeJS.Platform = process.platform, dossierPersonnel: string = homedir(), env: Record<string, string | undefined> = process.env): string {
  if (plateforme === 'win32') {
    const appData = env.APPDATA ?? join(dossierPersonnel, 'AppData', 'Roaming');
    return join(appData, 'Unreal Engine', 'UnrealBuildTool', 'BuildConfiguration.xml');
  }
  return join(dossierPersonnel, '.config', 'Unreal Engine', 'UnrealBuildTool', 'BuildConfiguration.xml');
}

/**
 * L'éditeur d'Unreal ouvre de lui-même un « bus de messages » sur le réseau local (UDP, groupe 230.0.0.1:6666) : toute
 * machine du réseau qui connaît le nom de la session peut y envoyer une commande de console, donc du Python. Un rendu dure
 * des minutes ou des heures : Humalis lance toujours Unreal sans ce bus, dont une scène et sa vidéo n'ont pas l'usage.
 */
export const OPTION_UNREAL_SANS_BUS = '-UDPMESSAGING_TRANSPORT_ENABLE=0';

/**
 * Unreal lance aussi de lui-même un serveur de traces (UnrealTraceServer), qui écoute sur le réseau (ports 1981 et 1989)
 * tant que l'éditeur tourne : Humalis ne trace rien, et ne le demande pas.
 */
export const OPTION_UNREAL_SANS_SERVEUR_DE_TRACES = '-notraceserver';

/**
 * L'éditeur envoie des statistiques d'usage à Epic (machine, durée, type de projet), sauf si son réglage le refuse : Humalis
 * les coupe pour ses propres lancements, en coupant les appels web du moteur, dont un import et un rendu n'ont pas l'usage.
 *
 * Surtout pas par le réglage `bSendUsageData` lui-même, ni sur la ligne de commande ni dans les fichiers du projet : en
 * gardant ses réglages, l'éditeur retire du compte une valeur égale à celle qu'on lui donne. Le « non » déjà enregistré
 * d'un utilisateur serait effacé, et les envois repris à sa prochaine ouverture de l'éditeur (vu avec Unreal 5.9).
 */
export const OPTION_UNREAL_SANS_STATISTIQUES = '-ini:Engine:[HTTP]:bEnableHttp=False';

/** Ce que porte chaque lancement d'Unreal par Humalis, et par les scripts joints au projet (shell, puis PowerShell). */
export const OPTIONS_UNREAL_FERMEES: readonly string[] = [OPTION_UNREAL_SANS_BUS, OPTION_UNREAL_SANS_SERVEUR_DE_TRACES, OPTION_UNREAL_SANS_STATISTIQUES];
// Entre apostrophes : les crochets d'un réglage seraient un motif de fichiers pour le shell.
export const OPTIONS_UNREAL_FERMEES_SH = OPTIONS_UNREAL_FERMEES.map((option) => `'${option}'`).join(' ');
export const OPTIONS_UNREAL_FERMEES_PS1 = OPTIONS_UNREAL_FERMEES.map((option) => `'${option}'`).join(' ');

/**
 * Unreal relit sa ligne de commande d'un seul tenant, et son greffon Python coupe le chemin d'un script au premier « .py » :
 * de « …/demo.py films/Scripts/construire_projet.py », il lance le fichier « …/demo.py ». Un guillemet y ouvre une chaîne.
 * Rend ce qui, dans le chemin du dossier d'un projet, ferait lancer autre chose que le script produit, ou perdre le
 * projet ; rien sinon.
 */
export function cheminMalLuParUnreal(dossierProjet: string): string | undefined {
  const chemin = resolve(dossierProjet);
  if (chemin.includes('"')) return 'un guillemet';
  if (/\.py/i.test(chemin)) return '« .py »';
  // « v=2 final » : Unreal met ses guillemets après le « = », et ne retrouve plus le projet (l'import échoue).
  if (/=.* /.test(chemin)) return 'un « = » suivi d\'une espace';
  return undefined;
}

/** La même garde, dans les scripts joints au projet : il a pu être déplacé depuis sa compilation. */
export const GARDE_CHEMIN_UNREAL_SH = `case "$ICI" in *.[pP][yY]*|*\\"*|*=*" "*)
  echo "Le dossier de ce projet porte « .py », un guillemet, ou un « = » suivi d'une espace dans son chemin : Unreal Engine le lirait de travers. Déplacez le projet dans un autre dossier." >&2
  exit 2 ;;
esac`;
export const GARDE_CHEMIN_UNREAL_PS1 = `if ($Ici -match '\\.py|=.* ') { throw 'Le dossier de ce projet porte « .py », ou un « = » suivi d''une espace, dans son chemin : Unreal Engine le lirait de travers. Déplacez le projet dans un autre dossier.' }`;

/**
 * Le chemin absolu d'un outil : un nom seul se cherche dans les dossiers absolus du PATH (jamais dans le dossier courant, où
 * un projet reçu pourrait poser son propre « ffmpeg ») ; un chemin écrit exprès (HUMALIS_FFMPEG=outils/ffmpeg) est pris tel quel.
 */
export function cheminOutil(candidat: string, env: Record<string, string | undefined>): string | undefined {
  if (isAbsolute(candidat)) return candidat;
  if (/[\\/]/.test(candidat)) return resolve(candidat);
  const nom = process.platform === 'win32' && !/\.exe$/i.test(candidat) ? candidat + '.exe' : candidat;
  for (const dossier of (env.PATH ?? env.Path ?? '').split(delimiter)) {
    if (!isAbsolute(dossier)) continue;
    try {
      const chemin = join(dossier, nom);
      accessSync(chemin, constants.X_OK);
      if (statSync(chemin).isFile()) return chemin;
    } catch {
      // Entrée absente ou inaccessible du PATH.
    }
  }
  return undefined;
}

/** Détecte Blender (optionnel : parcours Blender → glTF) sans jamais passer par un shell. */
export function trouverBlender(env: Record<string, string | undefined> = process.env, plateforme: NodeJS.Platform = process.platform): OutilExterne | undefined {
  const explicite = env.HUMALIS_BLENDER?.trim();
  const candidats = explicite
    ? [explicite]
    : [
        env.BLENDER,
        'blender',
        ...(plateforme === 'darwin' ? ['/Applications/Blender.app/Contents/MacOS/Blender'] : []),
      ].filter((c): c is string => Boolean(c));
  for (const candidat of candidats) {
    const chemin = cheminOutil(candidat, env);
    if (!chemin) continue;
    const r = spawnSync(chemin, ['--version'], { encoding: 'utf8', timeout: 15_000, env });
    const m = /^Blender\s+(\d+\.\d+(?:\.\d+)?(?:\s+LTS)?)/m.exec(r.stdout ?? '');
    if (!r.error && r.status === 0 && m) return { chemin, version: m[1]! };
  }
  return undefined;
}

/** Détecte FFmpeg (optionnel : encodage vidéo en aval) sans jamais passer par un shell. */
export function trouverFfmpeg(env: Record<string, string | undefined> = process.env): OutilExterne | undefined {
  const explicite = env.HUMALIS_FFMPEG?.trim();
  const candidats = explicite ? [explicite] : [env.FFMPEG, 'ffmpeg'].filter((c): c is string => Boolean(c));
  for (const candidat of candidats) {
    const chemin = cheminOutil(candidat, env);
    if (!chemin) continue;
    const r = spawnSync(chemin, ['-version'], { encoding: 'utf8', timeout: 15_000, env });
    const m = /^ffmpeg version\s+([^\s]+)/m.exec(r.stdout ?? '');
    if (!r.error && r.status === 0 && m) return { chemin, version: m[1]! };
  }
  return undefined;
}

/**
 * Sur macOS avec Xcode récent, le rendu hors écran Metal d'Unreal (`-RenderOffScreen`) demande le composant
 * Xcode « MetalToolchain » (`xcodebuild -downloadComponent MetalToolchain`). Hors macOS, renvoie toujours `true`.
 */
export function verifierMetalToolchainMac(plateforme: NodeJS.Platform = process.platform): { installe: boolean; detail?: string } {
  if (plateforme !== 'darwin') return { installe: true };
  const r = spawnSync('/usr/bin/xcodebuild', ['-showComponent', 'MetalToolchain'], { encoding: 'utf8', timeout: 15_000 });
  if (r.error) return { installe: false, detail: 'xcodebuild introuvable ou indisponible' };
  const texte = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
  if (/Status:\s*installed/i.test(texte)) return { installe: true };
  if (/Status:\s*uninstalled/i.test(texte)) {
    return { installe: false, detail: 'composant Xcode MetalToolchain absent (xcodebuild -downloadComponent MetalToolchain)' };
  }
  // Ancien Xcode où Metal est intégré sans composant séparé.
  return { installe: r.status === 0 };
}
