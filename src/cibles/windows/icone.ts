import { dimensionsImage } from '../../image/entete.js';

export const FICHIER_ICONE_WINDOWS = 'icone.ico';

function pngRgba256(octets: Buffer): boolean {
  const dimensions = dimensionsImage(octets);
  return dimensions?.format === 'png' && dimensions.largeur === 256 && dimensions.hauteur === 256
    && octets.length >= 33 && octets[24] === 8 && octets[25] === 6;
}

/** Un ICO admet plusieurs tailles, avec 0 pour 256 dans son répertoire. */
export function contientIconeWindows(octets: Buffer): boolean {
  if (octets.length < 6 || octets.readUInt32LE(0) !== 0x00010000) return false;
  const nombre = octets.readUInt16LE(4);
  const finDuRepertoire = 6 + nombre * 16;
  if (finDuRepertoire > octets.length) return false;
  for (let entree = 6; entree < finDuRepertoire; entree += 16) {
    if (octets[entree] !== 0 || octets[entree + 1] !== 0) continue;
    const longueur = octets.readUInt32LE(entree + 8);
    const debut = octets.readUInt32LE(entree + 12);
    if (longueur < 24 || debut < finDuRepertoire || debut + longueur > octets.length) continue;
    const contenu = octets.subarray(debut, debut + longueur);
    if (pngRgba256(contenu)) return true;
    // Un DIB contient le dessin et son masque, soit deux fois la hauteur.
    if (contenu.length >= 40 && contenu.readUInt32LE(0) === 40 && contenu.readInt32LE(4) === 256 && contenu.readInt32LE(8) === 512) return true;
  }
  return false;
}

export function formatIconeWindows(fichier: string, octets: Buffer): 'ico' | 'png' | undefined {
  if (/\.ico$/i.test(fichier) && contientIconeWindows(octets)) return 'ico';
  if (/\.png$/i.test(fichier) && pngRgba256(octets)) return 'png';
  return undefined;
}

/** Un PNG RGBA de 256×256 peut être repris tel quel dans un conteneur ICO. */
export function iconeWindows(fichier: string, octets: Buffer): Buffer | undefined {
  const format = formatIconeWindows(fichier, octets);
  if (format === undefined) return undefined;
  if (format === 'ico') return octets;
  const entete = Buffer.alloc(22);
  entete.writeUInt16LE(1, 2); // Type ICO.
  entete.writeUInt16LE(1, 4); // Une image.
  entete.writeUInt16LE(1, 10); // Un plan de couleur.
  entete.writeUInt16LE(32, 12);
  entete.writeUInt32LE(octets.length, 14);
  entete.writeUInt32LE(entete.length, 18);
  return Buffer.concat([entete, octets]);
}
