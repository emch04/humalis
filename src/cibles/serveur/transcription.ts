/**
 * « transcrire memo.audio dans dit » dans le serveur : le fichier d'une fiche part vers un service de
 * transcription choisi par celui qui déploie, au format `/v1/audio/transcriptions` (compatible OpenAI ; whisper.cpp
 * le sert avec `whisper-server --inference-path /v1/audio/transcriptions`). Rien par défaut : sans
 * HUMALIS_TRANSCRIPTION_ADRESSE, le serveur le dit au démarrage et refuse chaque transcription avec un message clair.
 *
 * Le son est vérifié avant de partir : présent, non vide, 25 Mo au plus, un son reconnu à ses premiers octets
 * (WAV, MP3, FLAC, Ogg, MP4/M4A, WebM), 10 minutes au plus quand sa durée se lit (WAV). La clé, s'il y en a une, ne
 * part qu'en https (http seulement vers cette machine). Un échec est un refus : l'action est annulée, rien n'est rangé.
 */
import type { ServeurRI } from '../../ri/types.js';

export const avecTranscription = (serveur: ServeurRI): boolean => Boolean(serveur.transcription);

/** Les lignes du .env.exemple. */
export const ENV_TRANSCRIPTION = `# La transcription (« transcrire » dans le serveur) : un service choisi par vous, au format /v1/audio/transcriptions
# (compatible OpenAI ; whisper.cpp : whisper-server --inference-path /v1/audio/transcriptions). Rien par défaut :
# sans adresse, chaque transcription est refusée. L'adresse complète, jusqu'à /audio/transcriptions.
HUMALIS_TRANSCRIPTION_ADRESSE=
# Le modèle demandé au service (facultatif ; whisper-server l'ignore), et la clé si le service en demande une.
HUMALIS_TRANSCRIPTION_MODELE=
HUMALIS_TRANSCRIPTION_CLE=
`;

/** Dans creerServeur : l'outil, avec le rangement des fichiers et la langue de l'application. */
export const outilsTranscription = (serveur: ServeurRI): string => serveur.transcription ? `  // « transcrire » : le fichier d'une fiche, par le service réglé dans le .env ; un échec est un refus.
  const { transcrireHumalis } = creerTranscription(process.env, { rangement, langue: ${JSON.stringify(serveur.transcription.langue)}, refus: (message, statut) => new Refus(message, statut) });
  void transcrireHumalis;
` : '';

/** Au démarrage : un réglage faux arrête le serveur ; l'absence de réglage est dite, sans l'arrêter. */
export const demarrageTranscription = (serveur: ServeurRI): string => serveur.transcription ? `{
  const reglage = reglageTranscription(process.env);
  if ('faux' in reglage) arreter(reglage.faux);
  else if ('manque' in reglage) console.warn('L' + reglage.manque.slice(1) + ' « transcrire » sera refusé tant que ce n\\'est pas réglé.');
  else console.log('Transcription : ' + new URL(reglage.adresse).origin + '.');
}
` : '';

/** src/humalis/transcription.ts : écrit seulement si le serveur transcrit. */
export const TRANSCRIPTION_TS = String.raw`// Produit par Humalis : « transcrire » dans le serveur, par le service réglé dans le .env.
import type { Readable } from 'node:stream';

/** Ce que le service reçoit au plus : la limite des services compatibles OpenAI. */
export const SON_MAX = 25 * 1024 * 1024;
/** Dix minutes au plus, quand la durée se lit dans le fichier (WAV). */
export const DUREE_MAX_SECONDES = 600;
/** Le service a deux minutes pour répondre, et sa réponse texte ne dépasse pas 5 Mo. */
const DELAI_MS = 120_000;
const REPONSE_TRANSCRIPTION_MAX = 5 * 1024 * 1024;

async function lireReponseBornee(reponse: Response): Promise<string | null> {
  if (Number(reponse.headers.get('content-length')) > REPONSE_TRANSCRIPTION_MAX) {
    await reponse.body?.cancel().catch(() => undefined);
    return null;
  }
  const lecteur = reponse.body?.getReader();
  if (!lecteur) return '';
  const morceaux: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    total += value.byteLength;
    if (total > REPONSE_TRANSCRIPTION_MAX) {
      await lecteur.cancel().catch(() => undefined);
      return null;
    }
    morceaux.push(value);
  }
  return Buffer.concat(morceaux).toString('utf8');
}

export interface ReglageTranscription { adresse: string; modele: string; cle: string }

interface RangementLu { lire(cle: string): Promise<Readable | null> }

export interface OptionsTranscription {
  /** Où sont rangés les fichiers des données (le même que celui des routes). */
  rangement: RangementLu;
  /** La langue de l'application (code ISO 639-1, par exemple fr). */
  langue: string;
  refus: (message: string, statut?: number) => Error;
  /** Pour les essais : un autre fetch. */
  fetch?: typeof fetch;
}

/** Vrai pour une adresse de cette machine : la clé peut y aller en http. */
function surLaMachine(adresse: string): boolean {
  try {
    const hote = new URL(adresse).hostname.replace(/^\[|\]$/g, '');
    return hote === 'localhost' || hote === '127.0.0.1' || hote === '::1' || hote.endsWith('.localhost');
  } catch {
    return false;
  }
}

/** Le réglage lu dans le .env ; « manque » sans adresse, « faux » pour une adresse ou une clé mal réglée. */
export function reglageTranscription(env: Record<string, string | undefined>): ReglageTranscription | { manque: string } | { faux: string } {
  const adresse = (env.HUMALIS_TRANSCRIPTION_ADRESSE ?? '').trim();
  const modele = (env.HUMALIS_TRANSCRIPTION_MODELE ?? '').trim();
  const cle = (env.HUMALIS_TRANSCRIPTION_CLE ?? '').trim();
  if (!adresse) return { manque: "la transcription n'est pas réglée sur ce serveur : renseignez HUMALIS_TRANSCRIPTION_ADRESSE dans le .env (un service au format /v1/audio/transcriptions)." };
  let url: URL;
  try {
    url = new URL(adresse);
  } catch {
    return { faux: 'HUMALIS_TRANSCRIPTION_ADRESSE doit être une adresse complète, par exemple https://service.exemple/v1/audio/transcriptions.' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { faux: 'HUMALIS_TRANSCRIPTION_ADRESSE doit commencer par https:// ou http://.' };
  if (url.username || url.password) return { faux: 'HUMALIS_TRANSCRIPTION_ADRESSE ne doit pas contenir de nom ni de mot de passe : la clé va dans HUMALIS_TRANSCRIPTION_CLE.' };
  if (cle && url.protocol === 'http:' && !surLaMachine(adresse)) return { faux: 'HUMALIS_TRANSCRIPTION_ADRESSE doit commencer par https:// pour recevoir la clé (http:// seulement vers cette machine : localhost, 127.0.0.1).' };
  return { adresse, modele, cle };
}

/** Le genre du son, reconnu à ses premiers octets ; undefined si ce n'est pas un son. */
export function genreDuSon(o: Uint8Array): string | undefined {
  const a = (debut: number, ...octets: number[]) => octets.every((x, i) => o[debut + i] === x);
  const texte = (debut: number, t: string) => a(debut, ...[...t].map((c) => c.charCodeAt(0)));
  if (texte(0, 'RIFF') && texte(8, 'WAVE')) return 'wav';
  if (texte(0, 'fLaC')) return 'flac';
  if (texte(0, 'OggS')) return 'ogg';
  if (texte(0, 'ID3') || (o[0] === 0xff && ((o[1] ?? 0) & 0xe0) === 0xe0)) return 'mp3';
  if (texte(4, 'ftyp')) return 'mp4';
  if (a(0, 0x1a, 0x45, 0xdf, 0xa3)) return 'webm';
  return undefined;
}

/**
 * La durée d'un WAV, lue dans ses morceaux « fmt » et « data » ; undefined si l'en-tête ne se lit pas ou se contredit
 * (morceau « fmt » absent ou coupé, pas de « data », débit nul). En PCM (et en flottant), le débit déclaré doit valoir
 * fréquence × bloc : un débit faux ne fait pas passer 11 minutes pour une seconde.
 */
export function dureeWav(o: Uint8Array): number | undefined {
  const vue = new DataView(o.buffer, o.byteOffset, o.byteLength);
  let octetsParSeconde = 0;
  for (let p = 12; p + 8 <= o.length;) {
    const nom = String.fromCharCode(o[p]!, o[p + 1]!, o[p + 2]!, o[p + 3]!);
    const taille = vue.getUint32(p + 4, true);
    if (nom === 'fmt ') {
      if (taille < 16 || p + 24 > o.length) return undefined;
      const format = vue.getUint16(p + 8, true);
      const frequence = vue.getUint32(p + 12, true);
      const declare = vue.getUint32(p + 16, true);
      const bloc = vue.getUint16(p + 20, true);
      // PCM (1), flottant (3), extensible (0xFFFE) : le débit est exactement fréquence × bloc ; un autre débit déclaré
      // est un en-tête qui se contredit.
      const pcm = format === 1 || format === 3 || format === 0xfffe;
      if (pcm && declare !== frequence * bloc) return undefined;
      octetsParSeconde = declare;
      if (octetsParSeconde <= 0) return undefined;
    }
    if (nom === 'data') return octetsParSeconde > 0 ? Math.min(taille, o.length - p - 8) / octetsParSeconde : undefined;
    p += 8 + taille + (taille % 2);
  }
  return undefined;
}

/** Les marques de ce qui n'est pas de la parole ([Musique], (rires)) sont retirées, comme sur l'appareil. */
export function texteNettoye(texte: string): string {
  return texte.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Le fichier d'une fiche (son nom, son type, sa clé de rangement), sinon undefined. */
function fichierDe(valeur: unknown): { nom: string; type: string; cle: string } | undefined {
  if (!valeur || typeof valeur !== 'object') return undefined;
  const f = valeur as Record<string, unknown>;
  return typeof f.cle === 'string' ? { nom: typeof f.nom === 'string' ? f.nom : 'son', type: typeof f.type === 'string' ? f.type : 'application/octet-stream', cle: f.cle } : undefined;
}

/** Le fichier lu en entier, coupé au-delà de SON_MAX (le surplus dit « trop grand »). */
async function lireEnEntier(flux: Readable): Promise<Buffer> {
  const morceaux: Buffer[] = [];
  let total = 0;
  for await (const morceau of flux) {
    const b = Buffer.isBuffer(morceau) ? morceau : Buffer.from(morceau as Uint8Array);
    total += b.length;
    morceaux.push(b);
    if (total > SON_MAX) {
      flux.destroy();
      break;
    }
  }
  return Buffer.concat(morceaux);
}

/** Le message d'erreur du service, court et sans retour à la ligne, s'il en donne un. */
function messageDuService(brut: string): string {
  try {
    const j = JSON.parse(brut) as { error?: { message?: unknown } | string; message?: unknown };
    const m = typeof j.error === 'string' ? j.error : typeof j.error?.message === 'string' ? j.error.message : typeof j.message === 'string' ? j.message : '';
    return m.replace(/\s+/g, ' ').trim().slice(0, 200);
  } catch {
    return '';
  }
}

export function creerTranscription(env: Record<string, string | undefined>, options: OptionsTranscription) {
  const envoyer = options.fetch ?? fetch;
  return {
    transcrireHumalis: async (valeur: unknown): Promise<string> => {
      const reglage = reglageTranscription(env);
      if ('manque' in reglage) throw options.refus(reglage.manque, 503);
      if ('faux' in reglage) throw options.refus("la transcription est mal réglée sur ce serveur : " + reglage.faux, 503);
      const fichier = fichierDe(valeur);
      if (!fichier) throw options.refus("il n'y a pas de son à transcrire : la fiche n'a pas de fichier.", 400);
      const flux = await options.rangement.lire(fichier.cle);
      if (!flux) throw options.refus("le son à transcrire n'existe plus.", 404);
      const octets = await lireEnEntier(flux);
      if (!octets.length) throw options.refus('le son à transcrire est vide.', 400);
      if (octets.length > SON_MAX) throw options.refus('le son à transcrire dépasse 25 Mo.', 413);
      const genre = genreDuSon(octets);
      if (!genre) throw options.refus("ce fichier n'est pas un son : on transcrit un WAV, MP3, FLAC, Ogg, M4A ou WebM.", 400);
      const duree = genre === 'wav' ? dureeWav(octets) : undefined;
      // Un WAV dont l'en-tête ne se lit pas ou se contredit n'est pas envoyé : sa durée ne se vérifie pas.
      if (genre === 'wav' && duree === undefined) throw options.refus("ce son WAV est illisible : son en-tête est incomplet ou incohérent.", 400);
      if (duree !== undefined && duree > DUREE_MAX_SECONDES) throw options.refus('le son à transcrire dure plus de 10 minutes.', 413);
      if (duree === 0) throw options.refus('le son à transcrire est vide.', 400);
      const formulaire = new FormData();
      formulaire.append('file', new Blob([new Uint8Array(octets)], { type: fichier.type }), fichier.nom);
      if (reglage.modele) formulaire.append('model', reglage.modele);
      formulaire.append('language', options.langue);
      formulaire.append('response_format', 'json');
      let reponse: Response;
      try {
        reponse = await envoyer(reglage.adresse, {
          method: 'POST',
          body: formulaire,
          headers: reglage.cle ? { authorization: 'Bearer ' + reglage.cle } : {},
          redirect: 'error',
          signal: AbortSignal.timeout(DELAI_MS),
        });
      } catch (erreur) {
        const delai = erreur instanceof Error && (erreur.name === 'TimeoutError' || erreur.name === 'AbortError');
        throw options.refus(delai ? "le service de transcription n'a pas répondu à temps : réessayez." : 'le service de transcription ne répond pas : réessayez plus tard.', 503);
      }
      const brut = await lireReponseBornee(reponse);
      if (brut === null) throw options.refus('la réponse du service de transcription dépasse 5 Mo.', 502);
      if (!reponse.ok) {
        const detail = messageDuService(brut);
        throw options.refus('le service de transcription a refusé ce son (statut ' + reponse.status + (detail ? ' : ' + detail : '') + ').', 502);
      }
      let texte: unknown;
      try {
        texte = (JSON.parse(brut) as { text?: unknown }).text;
      } catch {
        texte = undefined;
      }
      if (typeof texte !== 'string') throw options.refus('la réponse du service de transcription est illisible.', 502);
      return texteNettoye(texte);
    },
  };
}
`;
