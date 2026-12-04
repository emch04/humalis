import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { dimensionsImage } from '../../image/entete.js';

export const FICHIER_ICONE_WINDOWS = 'icone.ico';
const DIMENSION_MAX_ICONE = 8192;

interface EnTetePng {
  largeur: number;
  hauteur: number;
  profondeur: number;
  couleur: number;
  entrelace: number;
  palette?: Buffer;
  transparence?: Buffer;
  donnees: Buffer[];
}

function lireMorceauxPng(octets: Buffer): EnTetePng | undefined {
  if (octets.length < 33 || octets.readUInt32BE(0) !== 0x89504e47 || octets.readUInt32BE(4) !== 0x0d0a1a0a) return undefined;
  let largeur = 0, hauteur = 0, profondeur = 0, couleur = 0, entrelace = 0;
  let ihdrVu = false, iendVu = false;
  let palette: Buffer | undefined, transparence: Buffer | undefined;
  const donnees: Buffer[] = [];
  for (let i = 8; i < octets.length;) {
    if (i + 12 > octets.length) return undefined;
    const longueur = octets.readUInt32BE(i);
    if (longueur > octets.length - i - 12) return undefined;
    const type = octets.toString('latin1', i + 4, i + 8);
    const contenu = octets.subarray(i + 8, i + 8 + longueur);
    if (type === 'IHDR') {
      if (ihdrVu || longueur < 13 || contenu[10] !== 0 || contenu[11] !== 0) return undefined;
      largeur = contenu.readUInt32BE(0);
      hauteur = contenu.readUInt32BE(4);
      profondeur = contenu[8]!;
      couleur = contenu[9]!;
      entrelace = contenu[12]!;
      ihdrVu = true;
    } else if (type === 'PLTE') palette = contenu;
    else if (type === 'tRNS') transparence = contenu;
    else if (type === 'IDAT') donnees.push(contenu);
    else if (type === 'IEND') { iendVu = true; break; }
    i += 12 + longueur;
  }
  if (!ihdrVu || !iendVu || donnees.length === 0) return undefined;
  return { largeur, hauteur, profondeur, couleur, entrelace, ...(palette ? { palette } : {}), ...(transparence ? { transparence } : {}), donnees };
}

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

/** Un PNG lu en RGBA 8 bits : non entrelacé, 8 ou 16 bits par composante, gris, RVB, palette (8 bits), avec ou sans alpha. */
function decoderPngRgba(octets: Buffer): { largeur: number; hauteur: number; rgba: Uint8Array } | undefined {
  const png = lireMorceauxPng(octets);
  if (!png) return undefined;
  const { largeur, hauteur, profondeur, couleur, entrelace, palette, transparence, donnees } = png;
  const composantes = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[couleur];
  if (!composantes || entrelace !== 0 || largeur === 0 || hauteur === 0 || largeur > DIMENSION_MAX_ICONE || hauteur > DIMENSION_MAX_ICONE) return undefined;
  if (!(profondeur === 8 || (profondeur === 16 && couleur !== 3))) return undefined;
  if (couleur === 3 && (!palette || palette.length < 3 || palette.length % 3 !== 0)) return undefined;
  const pas = composantes * (profondeur / 8);
  const ligne = largeur * pas;
  const attendu = hauteur * (ligne + 1);
  let brut: Buffer;
  try { brut = inflateSync(Buffer.concat(donnees), { maxOutputLength: attendu }); } catch { return undefined; }
  if (brut.length !== attendu) return undefined;
  const lignes = new Uint8Array(hauteur * ligne);
  for (let y = 0; y < hauteur; y++) {
    const filtre = brut[y * (ligne + 1)]!;
    const source = y * (ligne + 1) + 1;
    const cible = y * ligne;
    for (let x = 0; x < ligne; x++) {
      const a = x >= pas ? lignes[cible + x - pas]! : 0;
      const b = y > 0 ? lignes[cible - ligne + x]! : 0;
      const c = x >= pas && y > 0 ? lignes[cible - ligne + x - pas]! : 0;
      const v = brut[source + x]!;
      let r: number;
      if (filtre === 0) r = v;
      else if (filtre === 1) r = v + a;
      else if (filtre === 2) r = v + b;
      else if (filtre === 3) r = v + ((a + b) >> 1);
      else if (filtre === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      else return undefined;
      lignes[cible + x] = r & 0xff;
    }
  }
  const rgba = new Uint8Array(largeur * hauteur * 4);
  const octet = (i: number) => lignes[i * (profondeur / 8)]!; // le poids fort d'une composante de 16 bits
  for (let p = 0; p < largeur * hauteur; p++) {
    const base = p * composantes;
    let r: number, v: number, b: number, alpha = 255;
    if (couleur === 3) {
      const indice = lignes[p]!;
      r = palette![indice * 3] ?? 0; v = palette![indice * 3 + 1] ?? 0; b = palette![indice * 3 + 2] ?? 0;
      alpha = transparence && indice < transparence.length ? transparence[indice]! : 255;
    } else if (couleur === 0 || couleur === 4) {
      r = v = b = octet(base);
      if (couleur === 4) alpha = octet(base + 1);
    } else {
      r = octet(base); v = octet(base + 1); b = octet(base + 2);
      if (couleur === 6) alpha = octet(base + 3);
    }
    rgba.set([r, v, b, alpha], p * 4);
  }
  return { largeur, hauteur, rgba };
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
