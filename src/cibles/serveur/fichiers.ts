/**
 * Les fichiers des données du serveur produit (« fichier : fichier accepte ".cbz", ".pdf" avec maximum 500 Mo ») :
 * la réception d'un formulaire multipart en flux (busboy, rien n'est gardé en mémoire), le rangement sous un nom tiré
 * au hasard (sur le disque, ou dans un stockage objet compatible S3), le service du fichier avec les plages (Range),
 * et la présentation des fiches : la clé de rangement ne sort jamais, la page lit une adresse à la place.
 *
 * Les droits ne sont pas décidés ici : chaque route garde ses gardes des packs Astratra (connexion, rôles, CSRF) et
 * sa séparation par compte ou par groupe, avant que ce module ne lise un octet.
 */
import type { ServeurRI, TypeChamp } from '../../ri/types.js';
import { camel } from '../web/noms.js';

/** busboy (le lecteur de formulaires d'Express et de multer) et ses types : publiés bien avant le 1er novembre 2026. */
export const VERSION_BUSBOY = '1.6.0';
export const VERSION_TYPES_BUSBOY = '1.5.4';
/** aws4fetch : la signature des requêtes d'un stockage compatible S3 (R2, S3), sans dépendance ; publié en août 2024. */
export const VERSION_AWS4FETCH = '1.0.20';

/** Les extensions de chaque famille de « accepte » (la liste fermée du choix de fichier, sans le SVG). */
const EXTENSIONS_DES_FAMILLES: Record<string, string[]> = {
  images: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'],
  audio: ['.mp3', '.ogg', '.oga', '.wav', '.m4a', '.aac', '.flac', '.weba'],
  videos: ['.mp4', '.webm', '.ogv', '.mov'],
  pdf: ['.pdf'],
  documents: ['.txt', '.csv', '.doc', '.docx', '.xls', '.xlsx', '.odt', '.ods'],
};

/** Les types servis : seuls ceux qu'on connaît ; un autre fichier se télécharge comme des octets. */
export const TYPES_DES_EXTENSIONS: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.weba': 'audio/webm',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.ogv': 'video/ogg', '.mov': 'video/quicktime',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8',
  '.doc': 'application/msword', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.odt': 'application/vnd.oasis.opendocument.text', '.ods': 'application/vnd.oasis.opendocument.spreadsheet',
  '.cbz': 'application/vnd.comicbook+zip', '.cbr': 'application/vnd.comicbook-rar', '.epub': 'application/epub+zip', '.zip': 'application/zip',
};

/** Ce qui s'affiche dans le navigateur ; le reste se télécharge (Content-Disposition: attachment). */
export const TYPES_AFFICHES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'application/pdf'];

type ChampFichier = { nom: string; type: Extract<TypeChamp, { genre: 'fichier' }> };

/** Le champ fichier d'une donnée (il n'y en a qu'un, l'analyse y veille). */
export function champFichier(donnee: ServeurRI['donnees'][number]): ChampFichier | undefined {
  const champ = donnee.champs.find((c) => c.type.genre === 'fichier');
  return champ ? { nom: champ.nom, type: champ.type as ChampFichier['type'] } : undefined;
}

export const avecFichiers = (serveur: ServeurRI): boolean => serveur.donnees.some((d) => champFichier(d) !== undefined);

/** Ce que le serveur vérifie d'un fichier reçu : son champ, ses extensions (en minuscules, avec le point), sa taille. */
export function regleFichier(champ: ChampFichier): string {
  const extensions = [...new Set([...champ.type.accepte.flatMap((f) => EXTENSIONS_DES_FAMILLES[f] ?? []), ...champ.type.extensions.map((e) => e.toLowerCase())])];
  return JSON.stringify({ champ: camel(champ.nom), extensions, octets: champ.type.octets ?? 0 });
}

/** src/humalis/fichiers.ts : écrit seulement si une donnée a un champ fichier. */
export const FICHIERS_TS = `// Produit par Humalis : les fichiers des données (« fichier : fichier accepte … avec maximum … »).
// Un fichier arrive dans un formulaire multipart, lu en flux et coupé au-delà du maximum ; il est rangé sous un nom
// tiré au hasard, jamais celui envoyé. Les droits restent ceux de la route (packs Astratra) : ce module ne lit rien
// avant eux.
import busboy from 'busboy';
import { AwsV4Signer, AwsClient } from 'aws4fetch';
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, open, rename, rm, stat } from 'node:fs/promises';
import { request as requeteHttp } from 'node:http';
import { request as requeteHttps } from 'node:https';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { createInflateRaw, inflateRaw as inflateRawRappel } from 'node:zlib';

const gonflerBrut = promisify(inflateRawRappel);
import type { RequestHandler, Response } from 'express';
import { debutDesDonnees, EXTENSIONS_ARCHIVES, indexerArchive, TYPES_DES_PAGES, type PageArchive } from './archives.js';
import type { Schema } from './verifier.js';

/** Ce que la fiche garde d'un fichier ; « cle » le retrouve et ne sort jamais dans une réponse. */
export interface FichierRange {
  nom: string;
  type: string;
  taille: number;
  cle: string;
  /** Les pages d'une archive d'images (CBZ, EPUB), lues à la réception ; les réponses n'en donnent que le nombre. */
  archive?: PageArchive[];
}

/** « fichier : fichier accepte ".cbz", ".pdf" avec maximum 500 Mo », lu par le compilateur. */
export interface RegleFichier {
  champ: string;
  extensions: string[];
  octets: number;
}

/** Où sont rangés les fichiers : un dossier (par défaut), ou un seau S3 / R2. */
export interface Rangement {
  /**
   * Écrit le flux sous cette clé ; rejette si le flux échoue (la clé ne reste pas à moitié écrite). « examiner » lit le
   * fichier complet sur ce disque (l'index d'une archive), avant qu'il ne soit rangé.
   */
  ecrire(cle: string, flux: Readable, examiner?: (chemin: string) => Promise<void>): Promise<void>;
  /** Le fichier, ou la plage [debut, fin] (incluse) ; null s'il n'existe plus. */
  lire(cle: string, plage?: { debut: number; fin: number }): Promise<Readable | null>;
  effacer(cle: string): Promise<void>;
  /** Dit où sont les fichiers, pour le journal et la sauvegarde. */
  decrire(): string;
}

const CLE_VALIDE = /^[A-Za-z0-9_-]{16,64}$/;
const nouvelleCle = () => randomBytes(18).toString('base64url');

/** Le rangement sur le disque : HUMALIS_STOCKAGE (un dossier), par défaut donnees/fichiers. */
export function rangementSurDisque(dossier: string): Rangement {
  const racine = resolve(dossier);
  let pret: Promise<unknown> | undefined;
  const chemin = (cle: string) => {
    if (!CLE_VALIDE.test(cle)) throw new Error('clé de fichier invalide');
    return join(racine, cle);
  };
  return {
    async ecrire(cle, flux, examiner) {
      await (pret ??= mkdir(racine, { recursive: true }));
      const partiel = chemin(cle) + '.partiel';
      try {
        await pipeline(flux, createWriteStream(partiel, { flags: 'wx' }));
        if (examiner) await examiner(partiel);
        await rename(partiel, chemin(cle));
      } catch (erreur) {
        await rm(partiel, { force: true });
        throw erreur;
      }
    },
    async lire(cle, plage) {
      const fichier = chemin(cle);
      let taille = 0;
      try {
        taille = (await stat(fichier)).size;
      } catch {
        return null;
      }
      if (plage && (plage.debut < 0 || plage.debut > plage.fin || plage.fin >= taille)) return null;
      return createReadStream(fichier, plage ? { start: plage.debut, end: plage.fin } : {});
    },
    async effacer(cle) {
      await rm(chemin(cle), { force: true });
    },
    decrire: () => 'le dossier ' + racine,
  };
}

/**
 * Le rangement dans un stockage objet compatible S3 (Cloudflare R2, Amazon S3, MinIO) : HUMALIS_STOCKAGE=s3://seau,
 * HUMALIS_S3_POINT (l'adresse du service, par exemple https://<compte>.r2.cloudflarestorage.com), HUMALIS_S3_CLE,
 * HUMALIS_S3_SECRET et HUMALIS_S3_REGION (auto par défaut, ce que R2 attend). Le fichier reçu passe d'abord par un
 * fichier temporaire : S3 veut connaître sa taille avant de le recevoir, et son empreinte signe l'envoi.
 */
export function rangementS3(seau: string, env: Record<string, string | undefined>): Rangement {
  const point = (env.HUMALIS_S3_POINT ?? '').trim().replace(/\\/+$/, '');
  const accessKeyId = (env.HUMALIS_S3_CLE ?? '').trim();
  const secretAccessKey = (env.HUMALIS_S3_SECRET ?? '').trim();
  const region = (env.HUMALIS_S3_REGION ?? '').trim() || 'auto';
  const pointSur = (() => {
    try {
      const u = new URL(point);
      return u.protocol === 'https:' || (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]'));
    } catch {
      return false;
    }
  })();
  if (!pointSur || accessKeyId === '' || secretAccessKey === '' || !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(seau)) {
    throw new Error('HUMALIS_STOCKAGE=s3://' + seau + ' demande un nom de seau valable, HUMALIS_S3_POINT (https://…), HUMALIS_S3_CLE et HUMALIS_S3_SECRET');
  }
  const client = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region });
  const adresse = (cle: string) => {
    if (!CLE_VALIDE.test(cle)) throw new Error('clé de fichier invalide');
    return point + '/' + seau + '/' + cle;
  };
  /** PUT signé, le corps lu depuis le fichier temporaire, avec sa taille. */
  const deposer = async (cle: string, chemin: string, taille: number, empreinte: string) => {
    const signee = await new AwsV4Signer({ method: 'PUT', url: adresse(cle), headers: { 'content-length': String(taille), 'x-amz-content-sha256': empreinte }, accessKeyId, secretAccessKey, service: 's3', region }).sign();
    const entetes = Object.fromEntries(signee.headers.entries());
    await new Promise<void>((fini, echec) => {
      const envoi = (signee.url.protocol === 'https:' ? requeteHttps : requeteHttp)(signee.url, { method: 'PUT', headers: entetes }, (reponse) => {
        reponse.resume();
        reponse.on('end', () => (reponse.statusCode !== undefined && reponse.statusCode < 300 ? fini() : echec(new Error('le stockage S3 a répondu ' + reponse.statusCode))));
      });
      envoi.on('error', echec);
      createReadStream(chemin).on('error', echec).pipe(envoi);
    });
  };
  return {
    async ecrire(cle, flux, examiner) {
      const dossier = await mkdtemp(join(tmpdir(), 'humalis-envoi-'));
      const chemin = join(dossier, 'fichier');
      try {
        const empreinte = createHash('sha256');
        let taille = 0;
        flux.on('data', (morceau: Buffer) => {
          empreinte.update(morceau);
          taille += morceau.length;
        });
        await pipeline(flux, createWriteStream(chemin));
        if (examiner) await examiner(chemin);
        await deposer(cle, chemin, taille, empreinte.digest('hex'));
      } finally {
        await rm(dossier, { recursive: true, force: true });
      }
    },
    async lire(cle, plage) {
      const reponse = await client.fetch(adresse(cle), { method: 'GET', headers: plage ? { range: 'bytes=' + plage.debut + '-' + plage.fin } : {} });
      if (reponse.status === 404 || reponse.status === 416) return null;
      if (!reponse.ok || !reponse.body) throw new Error('le stockage S3 a répondu ' + reponse.status);
      return Readable.fromWeb(reponse.body as Parameters<typeof Readable.fromWeb>[0]);
    },
    async effacer(cle) {
      const reponse = await client.fetch(adresse(cle), { method: 'DELETE' });
      if (!reponse.ok && reponse.status !== 404) throw new Error('le stockage S3 a répondu ' + reponse.status);
    },
    decrire: () => 'le seau ' + seau + ' de ' + point,
  };
}

/** Le rangement choisi par l'environnement : HUMALIS_STOCKAGE=dossier (par défaut donnees/fichiers), ou s3://seau. */
export function rangementDeLEnvironnement(env: Record<string, string | undefined> = process.env): Rangement {
  const reglage = (env.HUMALIS_STOCKAGE ?? '').trim();
  if (reglage.startsWith('s3://')) return rangementS3(reglage.slice('s3://'.length).replace(/\\/+$/, ''), env);
  return rangementSurDisque(reglage === '' ? 'donnees/fichiers' : reglage);
}

/** Les types servis : seuls ceux qu'on connaît ; un autre fichier se télécharge comme des octets. */
const TYPES: Record<string, string> = ${JSON.stringify(TYPES_DES_EXTENSIONS)};
/** Ce qui s'affiche dans le navigateur ; le reste se télécharge (Content-Disposition: attachment). */
const AFFICHES = new Set(${JSON.stringify(TYPES_AFFICHES)});

const extensionDe = (nom: string) => (/\\.[^./\\\\]+$/.exec(nom)?.[0] ?? '').toLowerCase();
/** Le nom montré : sans chemin ni caractère de contrôle, 200 caractères au plus. */
const nomPropre = (nom: string) => (nom.split(/[\\\\/]/).pop() ?? '').replace(/[\\u0000-\\u001f\\u007f]/g, '').slice(0, 200) || 'fichier';

function ecrireTaille(octets: number): string {
  if (octets >= 1024 * 1024 * 1024) return (octets / (1024 * 1024 * 1024)).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Go';
  if (octets >= 1024 * 1024) return (octets / (1024 * 1024)).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Mo';
  if (octets >= 1024) return Math.round(octets / 1024).toLocaleString('fr-FR') + ' Ko';
  return octets + ' octets';
}

/** Un champ du formulaire est du texte : un nombre, vrai ou faux, une liste redeviennent ce que le schéma attend. */
function lireChamp(type: Schema[string] | undefined, texte: string): unknown {
  if (type === 'nombre' && /^-?\\d+(?:[.,]\\d+)?$/.test(texte.trim())) return Number(texte.trim().replace(',', '.'));
  if (type === 'booleen' && ['true', 'false', 'vrai', 'faux'].includes(texte)) return texte === 'true' || texte === 'vrai';
  if (typeof type === 'object') {
    try {
      return JSON.parse(texte);
    } catch {
      return texte;
    }
  }
  return texte;
}

/**
 * L'index d'une archive d'images (CBZ, EPUB) reçue, lu par morceaux dans le fichier encore sur ce disque : le répertoire
 * central du zip, jamais tout le fichier. Une archive illisible ou piégée n'a pas de pages, et l'envoi reste accepté.
 */
async function indexerSurLeDisque(chemin: string, extension: string): Promise<PageArchive[]> {
  const fichier = await open(chemin, 'r');
  try {
    const { size } = await fichier.stat();
    const lire = async (debut: number, fin: number) => {
      const longueur = Math.max(0, fin - debut + 1);
      const octets = new Uint8Array(longueur);
      const { bytesRead } = await fichier.read(octets, 0, longueur, debut);
      return octets.subarray(0, bytesRead);
    };
    // Seuls de petits textes (le paquet d'un EPUB, ses pages XHTML) sont décompressés ici, 4 Mo au plus chacun, hors du fil principal.
    const decompresser = async (octets: Uint8Array, maximum: number) => new Uint8Array(await gonflerBrut(octets, { maxOutputLength: Math.max(1, maximum) }));
    return await indexerArchive(lire, size, extension, decompresser);
  } finally {
    await fichier.close();
  }
}

export interface OptionsReception {
  regle: RegleFichier;
  schema: Schema;
  rangement: Rangement;
  /** Le pare-feu du serveur, rejoué sur les champs du formulaire (le pack ne lit que le JSON) : la raison d'un refus. */
  pareFeu?: (chemin: string, requete: unknown, champs: Record<string, unknown>) => string | undefined;
  /** Un texte mal formé (un demi-caractère Unicode) est refusé, comme dans le JSON. */
  malForme?: (valeur: unknown) => boolean;
}

/**
 * La création d'une fiche qui a un fichier : un formulaire multipart, le fichier sous le nom de son champ, les autres
 * champs à côté. L'extension est vérifiée avant d'écrire, la taille en lisant (au-delà du maximum, rien n'est gardé).
 * Puis la route continue comme pour du JSON : req.body reçoit les autres champs, res.locals.fichierRecu le fichier ;
 * si la création échoue ensuite (champ manquant, droits), le fichier rangé est effacé.
 */
export function recevoirFichier({ regle, schema, rangement, pareFeu, malForme }: OptionsReception): RequestHandler {
  return (req, res, next) => {
    const refuser = (statut: number, erreur: string) => {
      if (!res.headersSent) res.status(statut).json({ erreur });
    };
    if (!/^multipart\\/form-data\\b/i.test(String(req.headers['content-type'] ?? ''))) {
      refuser(400, \`le champ « \${regle.champ} » est un fichier : envoyez la fiche en formulaire (multipart/form-data), avec le fichier sous le nom « \${regle.champ} »\`);
      return;
    }
    let lecteur: ReturnType<typeof busboy>;
    try {
      lecteur = busboy({ headers: req.headers, limits: { files: 1, fileSize: regle.octets, fields: 100, fieldSize: 64 * 1024, parts: 101 } });
    } catch {
      refuser(400, 'le formulaire envoyé est mal formé');
      return;
    }
    const champs: Record<string, string> = Object.create(null);
    let refus: { statut: number; erreur: string } | undefined;
    let recu: FichierRange | undefined;
    let fluxEnCours: Readable | undefined;
    let ecriture: Promise<void> = Promise.resolve();
    const garder = (statut: number, erreur: string) => {
      refus ??= { statut, erreur };
    };
    lecteur.on('field', (nom, valeur, info) => {
      if (info.valueTruncated || info.nameTruncated) garder(413, \`le champ « \${nomPropre(nom)} » est trop long\`);
      else champs[nom] = valeur;
    });
    lecteur.on('file', (nom, flux, info) => {
      if (nom !== regle.champ) {
        flux.resume();
        garder(400, \`ce formulaire n'attend qu'un fichier, sous le nom « \${regle.champ} »\`);
        return;
      }
      const extension = extensionDe(info.filename ?? '');
      if (!regle.extensions.includes(extension)) {
        flux.resume();
        garder(415, \`« \${nomPropre(info.filename ?? '')} » n'est pas accepté : le champ « \${regle.champ} » accepte \${regle.extensions.join(', ')}\`);
        return;
      }
      fluxEnCours = flux;
      const cle = nouvelleCle();
      let taille = 0;
      // Une archive d'images (CBZ, EPUB) : son index, lu une fois rangée en entier, avant qu'elle ne parte.
      let archive: PageArchive[] = [];
      const examiner = EXTENSIONS_ARCHIVES.includes(extension)
        ? async (chemin: string) => {
            if ((flux as unknown as { truncated?: boolean }).truncated) return;
            archive = await indexerSurLeDisque(chemin, extension).catch(() => []);
          }
        : undefined;
      // Les octets sont comptés au passage, sans rien garder : le rangement lit à son rythme.
      const compteur = new Transform({
        transform(morceau: Buffer, _codage, suite) {
          taille += morceau.length;
          suite(null, morceau);
        },
      });
      flux.on('error', (erreur) => compteur.destroy(erreur));
      flux.pipe(compteur);
      // Au-delà du maximum, busboy coupe le flux : le morceau écrit est effacé, rien n'est gardé.
      flux.on('limit', () => garder(413, \`ce fichier dépasse \${ecrireTaille(regle.octets)}\`));
      ecriture = rangement.ecrire(cle, compteur, examiner).then(
        async () => {
          if ((flux as unknown as { truncated?: boolean }).truncated || refus) await rangement.effacer(cle).catch(() => undefined);
          else recu = { nom: nomPropre(info.filename ?? ''), type: TYPES[extension] ?? 'application/octet-stream', taille, cle, ...(archive.length > 0 ? { archive } : {}) };
        },
        async (erreur: unknown) => {
          await rangement.effacer(cle).catch(() => undefined);
          console.error('[fichiers] écriture impossible :', erreur instanceof Error ? erreur.message : erreur);
          garder(503, "le fichier n'a pas pu être rangé : réessayez dans un instant");
        },
      );
    });
    lecteur.on('filesLimit', () => garder(400, \`ce formulaire n'attend qu'un fichier, sous le nom « \${regle.champ} »\`));
    lecteur.on('fieldsLimit', () => garder(413, 'ce formulaire a trop de champs'));
    lecteur.on('partsLimit', () => garder(413, 'ce formulaire a trop de parties'));
    lecteur.on('error', () => {
      garder(400, 'le formulaire envoyé est mal formé');
      void ecriture.then(async () => {
        if (recu) await rangement.effacer(recu.cle).catch(() => undefined);
        refuser(refus!.statut, refus!.erreur);
      });
    });
    lecteur.on('close', () => {
      void ecriture.then(async () => {
        const donnees = Object.fromEntries(Object.entries(champs).map(([nom, texte]) => [nom, lireChamp(Object.hasOwn(schema, nom) ? schema[nom] : undefined, texte)]));
        if (!refus && recu && malForme?.(donnees)) garder(400, 'un texte envoyé est mal formé (un caractère Unicode coupé en deux)');
        const raison = !refus && recu ? pareFeu?.(req.path, req.query, { ...donnees, [regle.champ]: recu.nom }) : undefined;
        if (raison !== undefined) garder(403, raison);
        if (!refus && !recu) garder(400, \`le champ « \${regle.champ} » manque : choisissez un fichier\`);
        if (refus) {
          if (recu) await rangement.effacer(recu.cle).catch(() => undefined);
          refuser(refus.statut, refus.erreur);
          return;
        }
        const fichier = recu!;
        // Une création refusée plus loin (champ manquant, groupe, droits) ne laisse pas de fichier sans fiche : il est
        // effacé avant que le refus parte (et, pour une réponse sans JSON, dès qu'elle est partie).
        const envoyer = res.json.bind(res);
        res.json = ((corps: unknown) => {
          if (res.statusCode < 300) return envoyer(corps);
          void rangement.effacer(fichier.cle).catch(() => undefined).finally(() => envoyer(corps));
          return res;
        }) as Response['json'];
        res.on('finish', () => {
          if (res.statusCode >= 300) void rangement.effacer(fichier.cle).catch(() => undefined);
        });
        req.body = donnees;
        res.locals.fichierRecu = fichier;
        next();
      });
    });
    const interrompre = () => {
      if (req.complete) return;
      garder(400, 'envoi interrompu');
      fluxEnCours?.destroy(new Error('envoi interrompu'));
      lecteur.destroy(new Error('envoi interrompu'));
    };
    req.on('aborted', interrompre);
    req.on('close', interrompre);
    req.pipe(lecteur);
  };
}

/** Le fichier d'une fiche déjà lue et permise : son type, attachment sauf pour une image ou un PDF, les plages. */
export async function servirFichier(req: { headers: Record<string, string | string[] | undefined> }, res: Response, rangement: Rangement, valeur: unknown): Promise<void> {
  const fichier = valeur as Partial<FichierRange> | null | undefined;
  if (!fichier || typeof fichier.cle !== 'string' || !CLE_VALIDE.test(fichier.cle)) {
    res.set('Cache-Control', 'no-store').status(404).json({ erreur: "cette fiche n'a pas de fichier" });
    return;
  }
  const taille = typeof fichier.taille === 'number' && fichier.taille >= 0 ? fichier.taille : 0;
  const type = typeof fichier.type === 'string' && Object.values(TYPES).includes(fichier.type) ? fichier.type : 'application/octet-stream';
  const nom = encodeURIComponent(nomPropre(String(fichier.nom ?? 'fichier')));
  res.set({
    'Content-Type': type,
    'Content-Disposition': (AFFICHES.has(type) ? 'inline' : 'attachment') + "; filename*=UTF-8''" + nom,
    'Accept-Ranges': 'bytes',
    // Une image servie seule n'exécute rien ; un autre fichier se télécharge.
    ...(type.startsWith('image/') ? { 'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'" } : {}),
  });
  // « Range: bytes=0-1023 », « bytes=1024- », « bytes=-500 » : une seule plage ; plusieurs, le fichier entier.
  const demande = String(req.headers.range ?? '');
  const plage = /^bytes=(\\d*)-(\\d*)$/.exec(demande.trim());
  let debut = 0;
  let fin = taille - 1;
  if (plage && (plage[1] !== '' || plage[2] !== '')) {
    if (plage[1] === '') {
      debut = Math.max(0, taille - Number(plage[2]));
    } else {
      debut = Number(plage[1]);
      if (plage[2] !== '') fin = Math.min(Number(plage[2]), taille - 1);
    }
    if (debut > fin || debut >= taille) {
      res.set('Content-Range', 'bytes */' + taille).status(416).end();
      return;
    }
  }
  const partiel = plage !== null && (plage[1] !== '' || plage[2] !== '');
  const flux = await rangement.lire(fichier.cle, partiel ? { debut, fin } : undefined);
  if (!flux) {
    res.set('Cache-Control', 'no-store').status(404).json({ erreur: 'ce fichier est introuvable' });
    return;
  }
  res.status(partiel ? 206 : 200).set('Content-Length', String(taille === 0 ? 0 : fin - debut + 1));
  if (partiel) res.set('Content-Range', 'bytes ' + debut + '-' + fin + '/' + taille);
  try {
    await pipeline(flux, res);
  } catch {
    // La personne a fermé la page pendant le téléchargement : rien à faire.
  }
}

/** Les premiers octets d'un flux (l'en-tête local d'une page), au plus « maximum ». */
async function debutDuFlux(flux: Readable | null, maximum: number): Promise<Uint8Array | undefined> {
  if (!flux) return undefined;
  const morceaux: Buffer[] = [];
  let total = 0;
  for await (const morceau of flux) {
    morceaux.push(morceau as Buffer);
    total += (morceau as Buffer).length;
    if (total >= maximum) break;
  }
  flux.destroy();
  return new Uint8Array(Buffer.concat(morceaux).subarray(0, maximum));
}

/**
 * GET /:id/<champ>/pages/:numero : la page n (de 1 à pages) d'une archive d'images, d'une fiche déjà lue et permise.
 * Elle est lue à sa place dans l'archive (deux plages : l'en-tête local, puis les données) et décompressée en flux, sans
 * jamais dépasser la taille de l'index. Hors limites : 404. Le fichier d'une fiche ne change pas : la page se garde.
 */
export async function servirPage(res: Response, rangement: Rangement, valeur: unknown, numero: string): Promise<void> {
  const fichier = valeur as Partial<FichierRange> | null | undefined;
  const archive = fichier && Array.isArray(fichier.archive) ? fichier.archive : [];
  const n = /^[1-9]\\d{0,5}$/.test(numero) ? Number(numero) : 0;
  const page = n >= 1 && n <= archive.length ? archive[n - 1] : undefined;
  const refuser = (erreur: string) => {
    res.set('Cache-Control', 'no-store').status(404).json({ erreur });
  };
  if (!fichier || typeof fichier.cle !== 'string' || !CLE_VALIDE.test(fichier.cle) || archive.length === 0) {
    refuser("ce fichier n'a pas de pages : seules les archives d'images (CBZ, EPUB) en ont");
    return;
  }
  if (!Array.isArray(page)) {
    refuser(\`cette page n'existe pas : le fichier a \${archive.length} page\${archive.length > 1 ? 's' : ''}\`);
    return;
  }
  const [position, compresse, taille, methode, extension, finEntree] = page;
  const tailleMax = Math.min(
    typeof fichier.taille === 'number' && Number.isSafeInteger(fichier.taille) && fichier.taille >= 0 ? fichier.taille : Infinity,
    typeof finEntree === 'number' && Number.isSafeInteger(finEntree) && finEntree >= 0 ? finEntree : Infinity,
  );
  const type = Object.hasOwn(TYPES_DES_PAGES, extension) ? TYPES_DES_PAGES[extension] : undefined;
  if (![position, compresse, taille].every((x) => Number.isSafeInteger(x) && x >= 0) || (methode !== 0 && methode !== 8) || !type || taille > 50 * 1024 * 1024 || position + 30 > tailleMax) {
    refuser('cette page ne se lit pas');
    return;
  }
  const entete = await debutDuFlux(await rangement.lire(fichier.cle, { debut: position, fin: position + 29 }), 30);
  const vue = entete && entete.byteLength === 30 ? new DataView(entete.buffer, entete.byteOffset, entete.byteLength) : undefined;
  const drapeaux = vue ? vue.getUint16(6, true) : 1;
  const debut = vue && (drapeaux & 0x2041) === 0 && vue.getUint16(8, true) === methode ? debutDesDonnees(entete!, position) : -1;
  if (debut < 0 || debut + compresse > tailleMax) {
    refuser('cette page ne se lit pas');
    return;
  }
  const flux = compresse === 0 ? null : await rangement.lire(fichier.cle, { debut, fin: debut + compresse - 1 });
  if (compresse > 0 && !flux) {
    refuser('cette page ne se lit pas');
    return;
  }
  res.status(200).set({
    'Content-Type': type,
    'Content-Length': String(taille),
    'Content-Disposition': 'inline',
    'Cache-Control': 'private, max-age=86400, immutable',
    // Une image servie seule n'exécute rien.
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
  });
  if (!flux) {
    res.end();
    return;
  }
  // Jamais plus d'octets que l'index n'en annonce : une page qui ment s'arrête là.
  let sortis = 0;
  const borne = new Transform({
    transform(morceau: Buffer, _codage, suite) {
      sortis += morceau.length;
      suite(sortis > taille ? new Error('page plus grande que son index') : null, morceau);
    },
    flush(suite) {
      suite(sortis === taille ? null : new Error('page incomplète'));
    },
  });
  try {
    if (methode === 8) await pipeline(flux, createInflateRaw(), borne, res);
    else await pipeline(flux, borne, res);
  } catch {
    // La personne a fermé la page, ou l'archive est abîmée : la réponse s'arrête.
    res.destroy();
  }
}

/** Efface le fichier d'une fiche supprimée ; une erreur est notée dans le journal, la suppression reste faite. */
export async function effacerFichier(rangement: Rangement, valeur: unknown): Promise<void> {
  const cle = (valeur as Partial<FichierRange> | null | undefined)?.cle;
  if (typeof cle !== 'string' || !CLE_VALIDE.test(cle)) return;
  await rangement.effacer(cle).catch((erreur: unknown) => console.error('[fichiers] effacement impossible :', erreur instanceof Error ? erreur.message : erreur));
}

/** Une fiche telle que la page la lit : { nom, type, taille, pages, adresse } à la place de ce que garde le serveur. */
function presenter(valeur: unknown, base: string, champ: string, profondeur = 0): unknown {
  if (profondeur > 4 || valeur === null || typeof valeur !== 'object') return valeur;
  if (Array.isArray(valeur)) return valeur.map((v) => presenter(v, base, champ, profondeur + 1));
  const objet = valeur as Record<string, unknown>;
  const range = objet[champ] as Partial<FichierRange> | null | undefined;
  if (range && typeof range === 'object' && 'cle' in range && objet.id !== undefined) {
    const adresse = (process.env.HUMALIS_ADRESSE ?? '').trim().replace(/\\/+$/, '') + base + '/' + encodeURIComponent(String(objet.id)) + '/' + champ;
    const pages = Array.isArray(range.archive) ? range.archive.length : 0;
    return { ...objet, [champ]: { nom: range.nom, type: range.type, taille: range.taille, pages, adresse } };
  }
  // Une enveloppe (« { changements: […] } ») : les fiches sont dedans.
  return Object.fromEntries(Object.entries(objet).map(([cle, v]) => [cle, presenter(v, base, champ, profondeur + 1)]));
}

/** Chaque réponse JSON de la route passe par là : la clé de rangement n'en sort jamais. */
export function presenterFichiers(base: string, champ: string): RequestHandler {
  return (_req, res, next) => {
    const envoyer = res.json.bind(res);
    res.json = ((corps: unknown) => envoyer(presenter(corps, base, champ))) as Response['json'];
    next();
  };
}
`;

/**
 * Les essais produits (règles, attaques, séparation) créent une fiche en JSON. Pour une route dont la donnée a un
 * fichier, la même création part en formulaire : `.send(x)` devient `.use(enFormulaire(x, …))`, qui envoie les
 * mêmes champs et un petit fichier d'essai. Ce que chaque essai attend (201, 400, 403…) reste le même.
 */
export function essaisEnFormulaire(texte: string, routes: { adresse: string; champ: string; extension: string }[]): string {
  let touche = false;
  const lignes = texte.split('\n').map((ligne) => {
    const route = routes.find((r) => ligne.includes(`.post('${r.adresse}')`) || ligne.includes(`.post(\`${r.adresse}\`)`));
    if (!route) return ligne;
    const debut = ligne.indexOf('.send(', ligne.indexOf('.post('));
    if (debut < 0) return ligne;
    // L'argument de .send(…), parenthèses et chaînes comprises.
    let profondeur = 0;
    let fin = -1;
    let chaine: string | undefined;
    for (let i = debut + '.send'.length; i < ligne.length; i++) {
      const c = ligne[i]!;
      if (chaine) {
        if (c === '\\') i++;
        else if (c === chaine) chaine = undefined;
      } else if (c === "'" || c === '"' || c === '`') chaine = c;
      else if (c === '(') profondeur++;
      else if (c === ')' && --profondeur === 0) {
        fin = i;
        break;
      }
    }
    if (fin < 0) return ligne;
    touche = true;
    const argument = ligne.slice(debut + '.send('.length, fin);
    const avant = ligne.slice(0, debut).replace(".set('content-type', 'application/json')", '');
    return `${avant}.use(enFormulaire(${argument}, ${JSON.stringify(route.champ)}, ${JSON.stringify(route.extension)}))${ligne.slice(fin + 1)}`;
  });
  if (!touche) return texte;
  const aide = `import { mkdtempSync as dossierDesEssaisHumalis } from 'node:fs';
import { tmpdir as temporaireHumalis } from 'node:os';

// Les fichiers d'essai vont dans un dossier temporaire, jamais dans celui du serveur (HUMALIS_STOCKAGE).
process.env.HUMALIS_STOCKAGE = dossierDesEssaisHumalis(temporaireHumalis() + '/humalis-essais-');

/** Une fiche qui a un fichier se crée en formulaire : les mêmes champs, puis un petit fichier d'essai. */
function enFormulaire(envoi: unknown, champ: string, extension: string) {
  const champs = (typeof envoi === 'string' ? JSON.parse(envoi) : envoi ?? {}) as Record<string, unknown>;
  return (requete: { field(nom: string, valeur: string): unknown; attach(nom: string, contenu: Buffer, fichier: string): unknown }) => {
    for (const [nom, valeur] of Object.entries(champs)) {
      if (nom !== champ && valeur !== null && valeur !== undefined) requete.field(nom, typeof valeur === 'string' ? valeur : JSON.stringify(valeur));
    }
    requete.attach(champ, Buffer.from('essai Humalis'), 'essai' + extension);
  };
}
`;
  const resultat = lignes.join('\n');
  const importation = resultat.indexOf("import request from 'supertest';");
  if (importation < 0) return resultat;
  const apres = resultat.indexOf('\n', importation) + 1;
  return resultat.slice(0, apres) + aide + resultat.slice(apres);
}

/** Les routes à fichier, pour essaisEnFormulaire : l'adresse, le champ, une extension acceptée. */
export function routesAFichier(serveur: ServeurRI): { adresse: string; champ: string; extension: string }[] {
  return serveur.routes.flatMap((route) => {
    const donnee = serveur.donnees.find((d) => d.nom === route.donnee);
    const champ = donnee ? champFichier(donnee) : undefined;
    if (!champ) return [];
    const { extensions } = JSON.parse(regleFichier(champ)) as { extensions: string[] };
    return [{ adresse: `/api/${route.adresse.replace(/^\/+/, '')}`, champ: camel(champ.nom), extension: extensions[0] ?? '.bin' }];
  });
}
