import { crc32, deflateSync } from 'node:zlib';
import { decoderPngRgba, lireMorceauxPng } from '../../image/png.js';
import { dimensionsImage } from '../../image/entete.js';

export const FICHIER_ICONE_WINDOWS = 'icone.ico';

function pngRgba256(octets: Buffer): boolean {
  const dimensions = dimensionsImage(octets);
  if (dimensions?.format !== 'png' || dimensions.largeur !== 256 || dimensions.hauteur !== 256) return false;
  const png = lireMorceauxPng(octets);
  return png !== undefined && png.profondeur === 8 && png.couleur === 6 && png.entrelace === 0;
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

/**
 * « ico » et « png » se reprennent tels quels ; « png-reduit » est un PNG carré plus grand (le 1024×1024 demandé par
 * Apple) ou d'un autre type de couleur, ramené à un PNG RGBA de 256×256 : un seul logo sert ainsi toutes les cibles.
 */
export function formatIconeWindows(fichier: string, octets: Buffer): 'ico' | 'png' | 'png-reduit' | undefined {
  if (/\.ico$/i.test(fichier) && contientIconeWindows(octets)) return 'ico';
  if (!/\.png$/i.test(fichier)) return undefined;
  if (pngRgba256(octets)) return 'png';
  return pngReduit256(octets) ? 'png-reduit' : undefined;
}

/** Le logo ramené à 256×256 (moyenne de chaque bloc, couleurs pondérées par l'alpha), encodé en PNG RGBA. */
function pngReduit256(octets: Buffer): Buffer | undefined {
  const image = decoderPngRgba(octets);
  if (!image || image.largeur !== image.hauteur || image.largeur < 256) return undefined;
  const n = image.largeur;
  const somme = new Float64Array(256 * 256 * 5);
  for (let y = 0; y < n; y++) {
    const ty = Math.floor((y * 256) / n);
    for (let x = 0; x < n; x++) {
      const t = (ty * 256 + Math.floor((x * 256) / n)) * 5;
      const s = (y * n + x) * 4;
      const a = image.rgba[s + 3]!;
      somme[t] += image.rgba[s]! * a; somme[t + 1] += image.rgba[s + 1]! * a; somme[t + 2] += image.rgba[s + 2]! * a;
      somme[t + 3] += a; somme[t + 4] += 1;
    }
  }
  const lignes = Buffer.alloc(256 * (1 + 256 * 4));
  for (let p = 0; p < 256 * 256; p++) {
    const t = p * 5;
    const alpha = somme[t + 3]!;
    const o = Math.floor(p / 256) * (1 + 256 * 4) + 1 + (p % 256) * 4;
    lignes[o] = alpha > 0 ? Math.round(somme[t]! / alpha) : 0;
    lignes[o + 1] = alpha > 0 ? Math.round(somme[t + 1]! / alpha) : 0;
    lignes[o + 2] = alpha > 0 ? Math.round(somme[t + 2]! / alpha) : 0;
    lignes[o + 3] = Math.round(alpha / somme[t + 4]!);
  }
  const morceau = (type: string, contenu: Buffer) => {
    const bloc = Buffer.alloc(12 + contenu.length);
    bloc.writeUInt32BE(contenu.length, 0);
    bloc.write(type, 4, 'latin1');
    contenu.copy(bloc, 8);
    bloc.writeUInt32BE(crc32(bloc.subarray(4, 8 + contenu.length)) >>> 0, 8 + contenu.length);
    return bloc;
  };
  const entete = Buffer.alloc(13);
  entete.writeUInt32BE(256, 0); entete.writeUInt32BE(256, 4);
  entete[8] = 8; entete[9] = 6; // 8 bits, RGBA.
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), morceau('IHDR', entete), morceau('IDAT', deflateSync(lignes, { level: 9 })), morceau('IEND', Buffer.alloc(0))]);
}

/** L'image PNG de 256×256 d'un ICO ; undefined s'il n'a qu'un dessin sans compression. */
export function pngDeLIcone(ico: Buffer): Buffer | undefined {
  if (!contientIconeWindows(ico)) return undefined;
  for (let entree = 6; entree < 6 + ico.readUInt16LE(4) * 16; entree += 16) {
    const debut = ico.readUInt32LE(entree + 12);
    const contenu = ico.subarray(debut, debut + ico.readUInt32LE(entree + 8));
    if (pngRgba256(contenu)) return contenu;
  }
  return undefined;
}

/** Un PNG RGBA de 256×256 peut être repris tel quel dans un conteneur ICO. */
export function iconeWindows(fichier: string, octets: Buffer): Buffer | undefined {
  const format = formatIconeWindows(fichier, octets);
  if (format === undefined) return undefined;
  if (format === 'ico') return octets;
  if (format === 'png-reduit') octets = pngReduit256(octets)!;
  const entete = Buffer.alloc(22);
  entete.writeUInt16LE(1, 2); // Type ICO.
  entete.writeUInt16LE(1, 4); // Une image.
  entete.writeUInt16LE(1, 10); // Un plan de couleur.
  entete.writeUInt16LE(32, 12);
  entete.writeUInt32LE(octets.length, 14);
  entete.writeUInt32LE(entete.length, 18);
  return Buffer.concat([entete, octets]);
}
