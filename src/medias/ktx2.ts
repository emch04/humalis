/**
 * Lecture et validation d'en-tête KTX2 (Khronos KTX 2.0, Basis Universal — niveau 5C, phrase 47).
 *
 * Aucune dépendance externe : lecture binaire directe des 80 octets d'en-tête, de l'index des niveaux
 * et du descripteur de format de données (DFD) pour distinguer ETC1S, UASTC et RGBA8.
 */
import { deflateSync } from 'node:zlib';

/** Signature officielle KTX 2.0 (12 octets : « KTX 20 »\r\n\x1A\n). */
export const SIGNATURE_KTX2 = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a] as const;

export const VK_FORMAT_UNDEFINED = 0;
export const VK_FORMAT_R8G8B8A8_UNORM = 37;
export const VK_FORMAT_R8G8B8A8_SRGB = 43;

export const DFD_MODEL_RGBSDA = 1;
export const DFD_MODEL_ETC1S = 163;
export const DFD_MODEL_UASTC = 166;

export type SchemaKtx2 = 'etc1s' | 'uastc' | 'rgba8' | 'inconnu';

export interface EnteteKtx2 {
  vkFormat: number;
  typeSize: number;
  largeur: number;
  hauteur: number;
  profondeur: number;
  couches: number;
  faces: number;
  niveaux: number;
  supercompression: number;
  dfdOffset: number;
  dfdLongueur: number;
  schema: SchemaKtx2;
  niveau0: { offset: number; longueur: number; longueurDecompressee: number };
}

/** Vrai si les premiers octets correspondent à la signature KTX2. */
export function estKtx2(octets: Uint8Array): boolean {
  return octets.byteLength >= 12 && SIGNATURE_KTX2.every((v, i) => octets[i] === v);
}

/** Lit un uint64 petit-boutiste dans la plage sûre JS. */
function u64Le(vue: DataView, off: number): number {
  const lo = vue.getUint32(off, true);
  const hi = vue.getUint32(off + 4, true);
  return hi * 0x100000000 + lo;
}

/** Lit et valide l'en-tête d'un fichier .ktx2 ; lève une erreur explicite en français si le fichier est invalide. */
export function lireEnteteKtx2(octets: Uint8Array, fichier = 'texture.ktx2'): EnteteKtx2 {
  if (octets.byteLength < 80 + 24) {
    throw new Error(`« ${fichier} » est trop court pour être une texture KTX2 valide.`);
  }
  if (!estKtx2(octets)) {
    throw new Error(`« ${fichier} » n’a pas la signature KTX2 attendue (« KTX 20 »).`);
  }
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  const vkFormat = vue.getUint32(12, true);
  const typeSize = vue.getUint32(16, true);
  const largeur = vue.getUint32(20, true);
  const hauteur = vue.getUint32(24, true);
  const profondeur = vue.getUint32(28, true);
  const couches = vue.getUint32(32, true);
  const faces = vue.getUint32(36, true);
  const niveaux = Math.max(1, vue.getUint32(40, true));
  const supercompression = vue.getUint32(44, true);
  const dfdOffset = vue.getUint32(48, true);
  const dfdLongueur = vue.getUint32(52, true);

  if (largeur === 0 || hauteur === 0 || largeur > 16384 || hauteur > 16384) {
    throw new Error(`« ${fichier} » : dimensions KTX2 invalides (${largeur}×${hauteur}).`);
  }
  if (profondeur !== 0) {
    throw new Error(`« ${fichier} » : les textures KTX2 3D ne sont pas prises en charge.`);
  }
  if (faces !== 1 && faces !== 6) {
    throw new Error(`« ${fichier} » : nombre de faces KTX2 invalide (${faces}).`);
  }
  if (supercompression > 3) {
    throw new Error(`« ${fichier} » : schéma de supercompression KTX2 inconnu (${supercompression}).`);
  }
  if (80 + niveaux * 24 > octets.byteLength) {
    throw new Error(`« ${fichier} » : index des niveaux KTX2 tronqué.`);
  }

  const niveau0 = {
    offset: u64Le(vue, 80),
    longueur: u64Le(vue, 88),
    longueurDecompressee: u64Le(vue, 96),
  };
  if (niveau0.offset + niveau0.longueur > octets.byteLength) {
    throw new Error(`« ${fichier} » : les données du niveau 0 KTX2 dépassent la taille du fichier.`);
  }

  let schema: SchemaKtx2 = 'inconnu';
  if (vkFormat === VK_FORMAT_R8G8B8A8_UNORM || vkFormat === VK_FORMAT_R8G8B8A8_SRGB) {
    schema = 'rgba8';
  } else if (vkFormat === VK_FORMAT_UNDEFINED && dfdOffset > 0 && dfdOffset + 16 <= octets.byteLength) {
    // Dans le DFD KTX2 : 4 octets totalSize + bloc basique (colorModel à l'octet +12 du DFD).
    const colorModel = octets[dfdOffset + 12]!;
    if (colorModel === DFD_MODEL_ETC1S) schema = 'etc1s';
    else if (colorModel === DFD_MODEL_UASTC) schema = 'uastc';
  }

  return {
    vkFormat,
    typeSize,
    largeur,
    hauteur,
    profondeur,
    couches,
    faces,
    niveaux,
    supercompression,
    dfdOffset,
    dfdLongueur,
    schema,
    niveau0,
  };
}

/** Dimensions KTX2 rapides pour entetes-image.ts, ou undefined si invalide. */
export function dimensionsKtx2(octets: Uint8Array): { largeur: number; hauteur: number } | undefined {
  if (!estKtx2(octets) || octets.byteLength < 28) return undefined;
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  const largeur = vue.getUint32(20, true);
  const hauteur = vue.getUint32(24, true);
  return largeur > 0 && hauteur > 0 ? { largeur, hauteur } : undefined;
}

/** Construit un descripteur DFD minimal (28 octets) pour le colorModel donné. */
function construireDfd(colorModel: number, srgb: boolean): Uint8Array {
  const dfd = new Uint8Array(28);
  const v = new DataView(dfd.buffer);
  v.setUint32(0, 28, true); // dfdTotalSize
  v.setUint16(4, 0, true); // vendorId
  v.setUint16(6, 0, true); // descriptorType (KHR_DF_KHR_DESCRIPTORTYPE_BASICFORMAT)
  v.setUint16(8, 2, true); // versionNumber
  v.setUint16(10, 24, true); // descriptorBlockSize
  dfd[12] = colorModel;
  dfd[13] = 1; // KHR_DF_PRIMARIES_BT709
  dfd[14] = srgb ? 2 : 1; // KHR_DF_TRANSFER_SRGB / LINEAR
  dfd[15] = 0; // flags
  return dfd;
}

/**
 * Emballe des pixels RGBA8 (4 octets/pixel) dans un conteneur KTX2 conforme à la spécification KTX 2.0
 * (avec supercompression ZLIB optionnelle pour réduire la taille).
 */
export function creerKtx2Rgba8(
  largeur: number,
  hauteur: number,
  rgba: Uint8Array,
  opts: { compresserZlib?: boolean; srgb?: boolean } = {},
): Uint8Array {
  const attendu = largeur * hauteur * 4;
  if (rgba.byteLength < attendu) {
    throw new Error(`creerKtx2Rgba8 : ${attendu} octets attendus, ${rgba.byteLength} reçus.`);
  }
  const brut = rgba.subarray(0, attendu);
  const compresse = opts.compresserZlib ? new Uint8Array(deflateSync(brut)) : brut;
  const dfd = construireDfd(DFD_MODEL_RGBSDA, opts.srgb === true);
  const dfdOffset = 80 + 24;
  const debutDonnees = (dfdOffset + dfd.byteLength + 15) & ~15;
  const sortie = new Uint8Array(debutDonnees + compresse.byteLength);
  const v = new DataView(sortie.buffer);

  sortie.set(SIGNATURE_KTX2, 0);
  v.setUint32(12, opts.srgb ? VK_FORMAT_R8G8B8A8_SRGB : VK_FORMAT_R8G8B8A8_UNORM, true);
  v.setUint32(16, 1, true); // typeSize
  v.setUint32(20, largeur, true);
  v.setUint32(24, hauteur, true);
  v.setUint32(28, 0, true); // pixelDepth
  v.setUint32(32, 0, true); // layerCount
  v.setUint32(36, 1, true); // faceCount
  v.setUint32(40, 1, true); // levelCount
  v.setUint32(44, opts.compresserZlib ? 3 : 0, true); // supercompressionScheme (3 = ZLIB, 0 = None)
  v.setUint32(48, dfdOffset, true);
  v.setUint32(52, dfd.byteLength, true);
  // Index niveau 0 (24 octets à partir de 80)
  v.setUint32(80, debutDonnees, true);
  v.setUint32(84, 0, true);
  v.setUint32(88, compresse.byteLength, true);
  v.setUint32(92, 0, true);
  v.setUint32(96, brut.byteLength, true);
  v.setUint32(100, 0, true);
  sortie.set(dfd, dfdOffset);
  sortie.set(compresse, debutDonnees);
  return sortie;
}

/** Crée une petite texture KTX2 d'essai déclarant un schéma Basis Universal (ETC1S ou UASTC) pour les essais d'en-tête. */
export function creerKtx2FacticeBasisu(largeur: number, hauteur: number, schema: 'etc1s' | 'uastc'): Uint8Array {
  const dfd = construireDfd(schema === 'etc1s' ? DFD_MODEL_ETC1S : DFD_MODEL_UASTC, false);
  const dfdOffset = 80 + 24;
  const debutDonnees = (dfdOffset + dfd.byteLength + 15) & ~15;
  const donnees = new Uint8Array(16);
  const sortie = new Uint8Array(debutDonnees + donnees.byteLength);
  const v = new DataView(sortie.buffer);

  sortie.set(SIGNATURE_KTX2, 0);
  v.setUint32(12, VK_FORMAT_UNDEFINED, true);
  v.setUint32(16, 1, true);
  v.setUint32(20, largeur, true);
  v.setUint32(24, hauteur, true);
  v.setUint32(28, 0, true);
  v.setUint32(32, 0, true);
  v.setUint32(36, 1, true);
  v.setUint32(40, 1, true);
  v.setUint32(44, schema === 'etc1s' ? 1 : 0, true);
  v.setUint32(48, dfdOffset, true);
  v.setUint32(52, dfd.byteLength, true);
  v.setUint32(80, debutDonnees, true);
  v.setUint32(88, donnees.byteLength, true);
  v.setUint32(96, donnees.byteLength, true);
  sortie.set(dfd, dfdOffset);
  sortie.set(donnees, debutDonnees);
  return sortie;
}
