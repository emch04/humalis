import { posix } from 'node:path';

/**
 * Le chemin d'un fichier qu'une ressource désigne (l'« uri » d'un modèle glTF, le jeu de tuiles ou l'image d'une carte
 * de Tiled), relatif au fichier Humalis. Une ressource vient souvent d'ailleurs (un pack téléchargé) et ce qu'elle
 * désigne part dans le jeu construit : elle ne désigne donc jamais un fichier hors du dossier du programme et de son
 * propre dossier, ni un fichier ou un dossier caché (« .env », « .ssh », « .git »).
 *
 * `dossier` est le dossier de la ressource ; `encodee` dit que la référence est une adresse (glTF : « %20 »…).
 */
export function cheminDeRessource(dossier: string, reference: string, ressource: string, encodee = false): string {
  let chemin = reference;
  if (encodee) {
    try {
      chemin = decodeURIComponent(reference);
    } catch {
      throw new Error(`« ${ressource} » désigne « ${reference} », une adresse mal encodée.`);
    }
  }
  if (!chemin || /[\\\0]/.test(chemin) || posix.isAbsolute(chemin) || /^[a-z][a-z0-9+.-]*:/i.test(chemin)) {
    throw new Error(`« ${ressource} » désigne « ${reference} » : seul un chemin relatif à la ressource, avec des « / », est accepté.`);
  }
  const resolu = posix.normalize(posix.join(dossier, chemin));
  const sort = (relatif: string) => relatif === '..' || relatif.startsWith('../') || posix.isAbsolute(relatif);
  if (sort(resolu) && sort(posix.relative(dossier, resolu))) {
    throw new Error(`« ${ressource} » désigne « ${reference} », hors du dossier du programme et de son propre dossier : une ressource ne lit que les fichiers du programme.`);
  }
  if (resolu.split('/').some((partie) => partie.startsWith('.') && partie !== '.' && partie !== '..')) {
    throw new Error(`« ${ressource} » désigne « ${reference} », un fichier ou un dossier caché : il ne part pas dans le jeu construit.`);
  }
  return resolu;
}

/** Le format d'une image d'après ses premiers octets (jamais d'après son nom), ou undefined. */
export function signatureImage(octets: Uint8Array): 'image/png' | 'image/jpeg' | 'image/webp' | 'image/ktx2' | undefined {
  const commence = (signature: number[], depuis = 0) => octets.length >= depuis + signature.length && signature.every((o, i) => octets[depuis + i] === o);
  if (commence([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (commence([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (commence([0x52, 0x49, 0x46, 0x46]) && commence([0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  if (commence([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/ktx2';
  return undefined;
}

/** Extensions de scripts, scènes, ressources ou fichiers d'importation capables de faire exécuter du code par un moteur. */
export const EXTENSION_RESSOURCE_ACTIVE = /\.(gd|tscn|scn|tres|res|import|uid|gdextension|gdshader|gdshaderinc|cfg|cs|dll|so|dylib)$/i;

/** Vrai si le chemin porte une extension d'image acceptée comme média de jeu ou de carte. */
export const estExtensionImageMedia = (chemin: string): boolean => /\.(png|jpe?g|webp|gif|svg|bmp|ico|avif|ktx2)$/i.test(chemin);

/** Vrai si le chemin porte une extension sonore acceptée comme média de jeu. */
export const estExtensionAudioMedia = (chemin: string): boolean => /\.(wav|mp3|ogg|flac|opus|m4a|aac)$/i.test(chemin);

