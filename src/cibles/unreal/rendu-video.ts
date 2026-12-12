/**
 * Orchestration du rendu vidéo cinématographique Unreal Engine 5.9 (Zone 8, étape U5) :
 * - Analyse et validation des options de `humalis filmer`,
 * - Sécurité et bornes de ressources (§ 10 : durée max 5 min par défaut, délai max, vérification d'espace disque libre
 *   avec marge de 20 Gio avant rendu en suite d'images, exécution sans shell),
 * - Assemblage FFmpeg en `.mp4` (H.264) ou `.mov` (Apple ProRes 422 HQ) avec mixage audio,
 * - Sonde `ffprobe` pour vérification automatique (résolution, cadence, nombre d'images, durée, piste audio).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, statfsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { QualiteSequence } from '../../parser/ast-sequences.js';
import { avecDossierExport, livrerFichier } from './sorties.js';
import { cheminOutil, trouverFfmpeg } from './outils.js';
import { REGLAGES_QUALITE_UNREAL } from './sequences.js';

export type FormatVideo = 'mp4' | 'prores' | 'images';

export const DUREE_MAX_DEFAUT_SECONDES = 300;
export const DELAI_MAX_DEFAUT_SECONDES = 1800;
export const MARGE_DISQUE_OCTETS = 20 * 1024 ** 3;

const FORMATS_VALIDES: readonly FormatVideo[] = ['mp4', 'prores', 'images'];
const QUALITES_VALIDES: readonly QualiteSequence[] = ['apercu', 'haute', 'cinema', 'photo'];

export interface OptionsFilmer {
  fichier: string;
  sequence?: string;
  cible: 'unreal';
  sortie?: string;
  format: FormatVideo;
  qualite?: QualiteSequence;
  dureeMax: number;
  delaiMax: number;
  projet?: string;
  largeur?: number;
  hauteur?: number;
  echauffement?: number;
  sansImporter?: boolean;
}

export type ResultatAnalyseFilmer = { ok: true; options: OptionsFilmer } | { ok: false; message: string };

/** Analyse les arguments de `humalis filmer`. */
export function analyserOptionsFilmer(args: readonly string[]): ResultatAnalyseFilmer {
  let fichier: string | undefined;
  let sequence: string | undefined;
  let cible = 'unreal';
  let sortie: string | undefined;
  let format: FormatVideo = 'mp4';
  let qualite: QualiteSequence | undefined;
  let dureeMax = DUREE_MAX_DEFAUT_SECONDES;
  let delaiMax = DELAI_MAX_DEFAUT_SECONDES;
  let projet: string | undefined;
  let largeur: number | undefined;
  let hauteur: number | undefined;
  let echauffement: number | undefined;
  let sansImporter = false;

  const lireValeur = (i: number, nom: string): string | undefined => {
    const val = args[i + 1];
    if (val === undefined || val.startsWith('--')) return undefined;
    void nom;
    return val;
  };

  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '--sans-importer') {
      sansImporter = true;
      continue;
    }
    if (a.startsWith('--')) {
      const val = lireValeur(i, a);
      if (val === undefined) {
        return { ok: false, message: `L'option « ${a} » de « humalis filmer » attend une valeur.` };
      }
      i++;
      switch (a) {
        case '--sequence':
          sequence = val;
          break;
        case '--cible':
          cible = val;
          break;
        case '--sortie':
          sortie = val;
          break;
        case '--format':
          if (!FORMATS_VALIDES.includes(val as FormatVideo)) {
            return { ok: false, message: `Format vidéo « ${val} » inconnu : choisissez parmi mp4, prores ou images.` };
          }
          format = val as FormatVideo;
          break;
        case '--qualite':
          if (!QUALITES_VALIDES.includes(val as QualiteSequence)) {
            return { ok: false, message: `Qualité « ${val} » inconnue : choisissez parmi apercu, haute, cinema ou photo.` };
          }
          qualite = val as QualiteSequence;
          break;
        case '--duree-max': {
          const n = Number(val);
          if (!Number.isFinite(n) || n <= 0) {
            return { ok: false, message: `« --duree-max » doit être un nombre de secondes strictement positif (reçu : ${val}).` };
          }
          dureeMax = n;
          break;
        }
        case '--delai-max': {
          const n = Number(val);
          if (!Number.isSafeInteger(Math.round(n * 1000)) || Math.round(n * 1000) < 1) {
            return { ok: false, message: `« --delai-max » doit représenter au moins une milliseconde et tenir dans un nombre entier sûr de millisecondes (reçu : ${val}).` };
          }
          delaiMax = n;
          break;
        }
        case '--projet':
          projet = val;
          break;
        case '--largeur': {
          const n = Number(val);
          if (!Number.isInteger(n) || n < 64 || n > 7680) {
            return { ok: false, message: `« --largeur » doit être un entier entre 64 et 7680 pixels (reçu : ${val}).` };
          }
          largeur = n;
          break;
        }
        case '--hauteur': {
          const n = Number(val);
          if (!Number.isInteger(n) || n < 64 || n > 4320) {
            return { ok: false, message: `« --hauteur » doit être un entier entre 64 et 4320 pixels (reçu : ${val}).` };
          }
          hauteur = n;
          break;
        }
        case '--echauffement': {
          const n = Number(val);
          if (!Number.isInteger(n) || n < 0 || n > 240) {
            return { ok: false, message: `« --echauffement » doit être un entier entre 0 et 240 images (reçu : ${val}).` };
          }
          echauffement = n;
          break;
        }
        default:
          return { ok: false, message: `Option « ${a} » inconnue pour « humalis filmer ».` };
      }
    } else if (!fichier) {
      fichier = a;
    } else {
      return { ok: false, message: `Un seul fichier .humalis est attendu par « humalis filmer » (reçu aussi : ${a}).` };
    }
  }

  if (!fichier) {
    return { ok: false, message: 'Indiquez le fichier .humalis à filmer : humalis filmer fichier.humalis --sequence nom --cible unreal --sortie film.mp4.' };
  }
  if (cible !== 'unreal') {
    return { ok: false, message: `« humalis filmer » prend actuellement en charge uniquement --cible unreal (reçu : --cible ${cible}).` };
  }
  // La sortie doit porter l'extension de son format, pour qu'une faute de
  // frappe n'écrase ni le programme ni un autre fichier, et ne jamais commencer par un tiret (une option d'un outil).
  if (sortie !== undefined) {
    const nom = sortie.split(/[\\/]/).pop() ?? '';
    if (nom.startsWith('-')) {
      return { ok: false, message: `La sortie « ${sortie} » commence par un tiret : donnez-lui un autre nom (par exemple ./film.mp4).` };
    }
    if (format === 'mp4' && !/\.mp4$/i.test(sortie)) {
      return { ok: false, message: `La sortie d'une vidéo mp4 se termine par .mp4 (reçu : ${sortie}).` };
    }
    if (format === 'prores' && !/\.mov$/i.test(sortie)) {
      return { ok: false, message: `La sortie d'une vidéo ProRes se termine par .mov (reçu : ${sortie}).` };
    }
    if (format === 'images' && /\.(mp4|mov|humalis|png)$/i.test(sortie)) {
      return { ok: false, message: `La sortie d'une suite d'images est un dossier (reçu : ${sortie}).` };
    }
  }

  return {
    ok: true,
    options: {
      fichier,
      ...(sequence !== undefined ? { sequence } : {}),
      cible: 'unreal',
      ...(sortie !== undefined ? { sortie } : {}),
      format,
      ...(qualite !== undefined ? { qualite } : {}),
      dureeMax,
      delaiMax,
      ...(projet !== undefined ? { projet } : {}),
      ...(largeur !== undefined ? { largeur } : {}),
      ...(hauteur !== undefined ? { hauteur } : {}),
      ...(echauffement !== undefined ? { echauffement } : {}),
      sansImporter,
    },
  };
}

/** Estime de façon prudente la taille sur disque (en octets) d'une suite d'images PNG. */
export function estimerOctetsImages(largeur: number, hauteur: number, nbImages: number, qualite: QualiteSequence): number {
  const reglage = REGLAGES_QUALITE_UNREAL[qualite];
  // Les trois couleurs sans compter sur la compression (l'opacité, toujours pleine, ne pèse rien), le filtre de chaque ligne
  // et une marge pour les blocs PNG.
  const octetsParPixel = reglage.bitsPng === 16 ? 6 : 3;
  return (Math.ceil((largeur * octetsParPixel + 1) * hauteur * 1.01) + 4096) * nbImages;
}

/** Vérifie la durée maximale autorisée avant de lancer un rendu vidéo (§ 10). */
export function verifierBornesFilmer(
  seq: { nom: string; duree: number; largeur: number; hauteur: number; cadence: number },
  options: { dureeMax?: number },
): { ok: true } | { ok: false; message: string } {
  const max = options.dureeMax ?? DUREE_MAX_DEFAUT_SECONDES;
  if (!Number.isFinite(max) || max <= 0 || !Number.isFinite(seq.duree) || seq.duree <= 0 ||
      !Number.isInteger(seq.largeur) || seq.largeur < 1 || seq.largeur > 7680 ||
      !Number.isInteger(seq.hauteur) || seq.hauteur < 1 || seq.hauteur > 4320 ||
      !Number.isInteger(seq.cadence) || seq.cadence < 12 || seq.cadence > 120 ||
      !Number.isSafeInteger(Math.round(seq.duree * seq.cadence))) {
    return { ok: false, message: `Durée, dimensions ou cadence invalides pour la séquence « ${seq.nom} ».` };
  }
  if (seq.duree > max) {
    return {
      ok: false,
      message: `La séquence « ${seq.nom} » dure ${seq.duree} secondes, au-delà de la limite de sécurité de ${max} secondes : passez --duree-max ${Math.ceil(seq.duree)} pour confirmer ce rendu long.`,
    };
  }
  return { ok: true };
}

function dossierExistant(dossier: string): string {
  let courant = resolve(dossier);
  while (!existsSync(courant)) {
    const parent = dirname(courant);
    if (parent === courant) break;
    courant = parent;
  }
  return courant;
}

function espaceLibreOctets(dossier: string): number {
  const st = statfsSync(dossierExistant(dossier));
  return Number(st.bavail) * Number(st.bsize);
}

/** Vérifie que le disque garde au moins 20 Gio de marge libre après l'écriture estimée de la suite d'images (§ 10). */
export function verifierEspaceDisque(
  dossier: string,
  octetsEstimes: number,
  lireLibre: (d: string) => number = espaceLibreOctets,
): { ok: true; disponibleOctets: number } | { ok: false; message: string } {
  let disponible: number;
  try {
    disponible = lireLibre(dossier);
  } catch {
    disponible = NaN;
  }
  if (!Number.isSafeInteger(octetsEstimes) || octetsEstimes < 0) return { ok: false, message: "L'estimation de la taille du rendu est invalide." };
  // Un disque réseau ou en ligne ne donne pas toujours sa place, ou en annonce une démesurée : le rendu n'est pas bloqué pour cela.
  if (!Number.isFinite(disponible) || disponible < 0) return { ok: true, disponibleOctets: 0 };
  if (disponible - octetsEstimes < MARGE_DISQUE_OCTETS) {
    const estMio = Math.ceil(octetsEstimes / (1024 ** 2));
    const dispGio = (disponible / (1024 ** 3)).toFixed(1);
    const margeGio = Math.round(MARGE_DISQUE_OCTETS / (1024 ** 3));
    return {
      ok: false,
      message: `Refus par sécurité : espace disque insuffisant pour rendre cette suite d'images (estimation ${estMio} Mio, disponible ${dispGio} Gio, marge minimale exigée ${margeGio} Gio). Libérez de l'espace ou réduisez la résolution.`,
    };
  }
  return { ok: true, disponibleOctets: disponible };
}

/** Un dossier où le rendu écrit, et ce qu'il y écrit au plus (en octets). */
export interface LieuDuRendu {
  dossier: string;
  octets: number;
}

/**
 * Les dossiers dont le disque doit garder sa marge (§ 10) : celui des images (le projet temporaire, le projet donné par
 * --projet, ou la sortie d'une suite d'images), puis celui de la vidéo, souvent sur un autre disque.
 */
export function lieuxDuRenduFilmer(options: {
  format: FormatVideo;
  sortie: string;
  projet?: string;
  dossierTemporaire: string;
  octetsImages: number;
}): LieuDuRendu[] {
  if (options.format === 'images') return [{ dossier: options.sortie, octets: options.octetsImages }];
  const images = options.projet ?? options.dossierTemporaire;
  // Prévoir davantage pour le ProRes 422 HQ, qui compresse moins que le H.264.
  const proportion = options.format === 'prores' ? 0.25 : 0.1;
  return [
    { dossier: images, octets: options.octetsImages },
    { dossier: dirname(options.sortie), octets: Math.ceil(options.octetsImages * proportion) },
  ];
}

/** Vérifie la marge de chaque disque où le rendu écrit ; le premier refus, avec son dossier. */
export function verifierEspaceFilmer(
  lieux: readonly LieuDuRendu[],
  lireLibre: (d: string) => number = espaceLibreOctets,
  identifierVolume: (d: string) => number | string = dossier => statSync(dossierExistant(dossier)).dev,
): { ok: true } | { ok: false; message: string } {
  const budget = new Map<number | string, number>();
  for (const lieu of lieux) {
    let volume: number | string;
    try {
      volume = identifierVolume(lieu.dossier);
    } catch {
      volume = lieu.dossier;
    }
    if (!Number.isSafeInteger(lieu.octets) || lieu.octets < 0) return { ok: false, message: 'Estimation de taille invalide.' };
    const total = (budget.get(volume) ?? 0) + lieu.octets;
    budget.set(volume, total);
    const r = verifierEspaceDisque(lieu.dossier, total, lireLibre);
    if (!r.ok) return { ok: false, message: `${r.message} (dossier : ${lieu.dossier})` };
  }
  return { ok: true };
}

export interface ParamsFfmpeg {
  dossierImages: string;
  cadence: number;
  format: 'mp4' | 'prores';
  qualite: QualiteSequence;
  sortie: string;
  duree: number;
  startNumber?: number;
  musique?: { fichier: string; volume: number; fondu: number };
  env?: Record<string, string | undefined>;
}

/** Construit la liste d'arguments FFmpeg (sans jamais passer par un shell). */
export function argumentsFfmpeg(params: ParamsFfmpeg): string[] {
  const dossierAbs = resolve(params.dossierImages);
  const sortieAbs = resolve(params.sortie);
  const reglage = REGLAGES_QUALITE_UNREAL[params.qualite];
  const args: string[] = ['-nostdin', '-n', '-xerror', '-protocol_whitelist', 'file', '-f', 'image2',
    '-c:v', 'png', '-framerate', String(Math.round(params.cadence))];
  if (params.startNumber !== undefined && params.startNumber > 0) {
    args.push('-start_number', String(params.startNumber));
  }
  args.push('-i', join(dossierAbs.replace(/%/g, '%%'), 'image_%04d.png'));

  const aMusique = Boolean(params.musique?.fichier);
  if (aMusique && params.musique) {
    const fichier = resolve(params.musique.fichier);
    const format = /\.m4a$/i.test(fichier) ? 'mov' : /\.mp3$/i.test(fichier) ? 'mp3' : 'wav';
    args.push('-protocol_whitelist', 'file', '-f', format, '-i', fichier);
    args.push('-map', '0:v:0', '-map', '1:a:0');
  }

  if (params.format === 'prores') {
    args.push('-c:v', 'prores_ks', '-profile:v', '3', '-pix_fmt', 'yuv422p10le');
  } else {
    args.push(
      '-c:v', 'libx264',
      '-profile:v', 'high',
      '-crf', String(reglage.crf),
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart',
    );
  }

  if (aMusique && params.musique) {
    const filtres: string[] = [];
    const vol = Math.max(0, Math.min(2, params.musique.volume));
    filtres.push(`volume=${vol}`);
    const fondu = Math.max(0, Math.min(params.duree / 2, params.musique.fondu));
    if (fondu > 0) {
      const debutFin = Math.max(0, Number((params.duree - fondu).toFixed(3)));
      filtres.push(`afade=t=in:st=0:d=${fondu}`);
      filtres.push(`afade=t=out:st=${debutFin}:d=${fondu}`);
    }
    // Le son est complété par du silence, puis coupé à la durée exacte des images : « -shortest » seul laissait dépasser le son.
    filtres.push('apad', `atrim=end=${Math.max(1, Math.round(params.duree * params.cadence)) / Math.round(params.cadence)}`);
    args.push('-af', filtres.join(','));
    if (params.format === 'prores') {
      args.push('-c:a', 'pcm_s16le');
    } else {
      args.push('-c:a', 'aac', '-b:a', '192k');
    }
  }

  args.push(sortieAbs);
  return args;
}

/** Le remplissage à quatre chiffres est une largeur minimale. */
export function premiereImageComplete(dossier: string, attendu: number): number | undefined {
  if (!existsSync(dossier)) return undefined;
  const noms = new Set(readdirSync(dossier, { withFileTypes: true })
    .filter(f => f.isFile() && /^image_\d{4,}\.png$/.test(f.name)).map(f => f.name));
  if (!noms.size || noms.size !== attendu) return undefined;
  let premier = Infinity;
  for (const nom of noms) premier = Math.min(premier, Number(nom.slice(6, -4)));
  if (!Number.isSafeInteger(premier + attendu)) return undefined;
  for (let i = 0; i < attendu; i++) {
    if (!noms.has(`image_${String(premier + i).padStart(4, '0')}.png`)) return undefined;
  }
  return premier;
}

/** Assemble une suite d'images PNG (+ musique éventuelle) en `.mp4` (H.264) ou `.mov` (ProRes) via FFmpeg sans shell. */
export function assemblerVideoFfmpeg(params: ParamsFfmpeg): { ok: true; sortie: string; nbImages: number } | { ok: false; message: string } {
  const ffmpeg = trouverFfmpeg(params.env);
  if (!ffmpeg) {
    return {
      ok: false,
      message: 'FFmpeg est introuvable sur cette machine pour assembler la vidéo : installez FFmpeg (ou indiquez son chemin dans HUMALIS_FFMPEG), ou relancez avec --format images pour conserver la suite d\'images PNG.',
    };
  }

  const sortieAbs = resolve(params.sortie);
  const compte = Math.max(1, Math.round(params.duree * params.cadence));
  try {
    const premier = premiereImageComplete(params.dossierImages, compte);
    if (premier === undefined) {
      return { ok: false, message: `Suite PNG absente ou incomplète dans « ${params.dossierImages} » (${compte} images consécutives attendues).` };
    }
    if (existsSync(sortieAbs) && !statSync(sortieAbs).isFile()) return { ok: false, message: `La sortie « ${params.sortie} » n'est pas un fichier.` };
    return avecDossierExport(sortieAbs, (dossier) => {
      const sortie = join(dossier, params.format === 'prores' ? 'film.mov' : 'film.mp4');
      const args = argumentsFfmpeg({ ...params, sortie, startNumber: premier });
      const r = spawnSync(ffmpeg.chemin, args, {
        encoding: 'utf8', env: params.env, timeout: 600_000, maxBuffer: 32 * 1024 * 1024,
      });
      if (r.error || r.status !== 0 || !existsSync(sortie) || statSync(sortie).size === 0) {
        const detail = `${r.stderr ?? ''}\n${r.stdout ?? ''}`.trim().split('\n').slice(-12).join('\n');
        return { ok: false, message: `FFmpeg n'a pas pu assembler la vidéo dans « ${params.sortie} » : ${detail || r.error?.message || 'erreur inconnue'}.` };
      }
      livrerFichier(sortie, sortieAbs, true);
      return { ok: true, sortie: sortieAbs, nbImages: compte };
    });
  } catch {
    return { ok: false, message: `Impossible de lire les images ou d'écrire « ${params.sortie} ».` };
  }
}

export interface InfoVideoFfprobe {
  largeur: number;
  hauteur: number;
  nbImages: number;
  duree: number;
  fps: number;
  tailleOctets: number;
  aAudio: boolean;
  codec: string;
}

function trouverFfprobe(env: Record<string, string | undefined> = process.env): string | undefined {
  const explicite = env.HUMALIS_FFPROBE?.trim();
  const candidats = explicite ? [explicite] : [env.FFPROBE, 'ffprobe'].filter((c): c is string => Boolean(c));
  for (const candidat of candidats) {
    const chemin = cheminOutil(candidat, env);
    if (!chemin) continue;
    const r = spawnSync(chemin, ['-version'], { encoding: 'utf8', timeout: 10_000, env });
    if (!r.error && r.status === 0) return chemin;
  }
  return undefined;
}

function parserFraction(texte: string | undefined): number {
  if (!texte) return 0;
  const parts = texte.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    return den > 0 ? num / den : 0;
  }
  return Number(texte) || 0;
}

/** Sonde un fichier vidéo avec `ffprobe` (sans shell) pour vérifier résolution, cadence, nombre d'images, durée et audio. */
export function sonderVideoFfprobe(cheminVideo: string, env: Record<string, string | undefined> = process.env): InfoVideoFfprobe | undefined {
  const ffprobe = trouverFfprobe(env);
  if (!ffprobe || !existsSync(cheminVideo)) return undefined;
  const abs = resolve(cheminVideo);
  const r = spawnSync(
    ffprobe,
    ['-v', 'error', '-protocol_whitelist', 'file', '-f', 'mov', '-print_format', 'json', '-show_format', '-show_streams', '-count_frames', abs],
    { encoding: 'utf8', env, timeout: 30_000, maxBuffer: 16 * 1024 * 1024 },
  );
  if (r.error || r.status !== 0 || !r.stdout) return undefined;
  try {
    const json = JSON.parse(r.stdout) as {
      streams?: {
        codec_type?: string;
        codec_name?: string;
        width?: number;
        height?: number;
        nb_read_frames?: string;
        nb_frames?: string;
        r_frame_rate?: string;
        avg_frame_rate?: string;
        duration?: string;
      }[];
      format?: { duration?: string; size?: string };
    };
    const video = json.streams?.find((s) => s.codec_type === 'video');
    if (!video) return undefined;
    const aAudio = Boolean(json.streams?.some((s) => s.codec_type === 'audio'));
    const nbImages = Number(video.nb_read_frames ?? video.nb_frames ?? 0);
    const duree = Number(json.format?.duration ?? video.duration ?? 0);
    const fps = parserFraction(video.r_frame_rate) || parserFraction(video.avg_frame_rate);
    const tailleOctets = Number(json.format?.size ?? statSync(abs).size);
    return {
      largeur: video.width ?? 0,
      hauteur: video.height ?? 0,
      nbImages,
      duree,
      fps,
      tailleOctets,
      aAudio,
      codec: video.codec_name ?? '',
    };
  } catch {
    return undefined;
  }
}
