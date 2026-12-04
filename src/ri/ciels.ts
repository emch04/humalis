/**
 * Les ciels panoramiques 3D (niveau 5A des jeux, phrase 43) : « ciel avec image "coucher-soleil.hdr" ».
 *
 * À la compilation, Humalis lit l'image panoramique équirectangulaire (.hdr, .png ou .jpg), la projette en
 * carte cube (6 faces : +X, -X, +Y, -Y, +Z, -Z), préfiltre 4 niveaux de reflets pour les matériaux métalliques
 * et lisses, calcule les couleurs d'horizon et d'ambiante, et écrit le tout dans un format binaire simple
 * (« .hciel »), identique sur toutes les plateformes (WebGL 2, Metal, OpenGL ES 3.0, Direct3D 11).
 *
 * Format binaire .hciel :
 * - octets 0..3 : « HCIE »
 * - octets 4..7 : version (1, uint32 petit-boutiste)
 * - octets 8..11 : longueur du JSON (multiple de 4, uint32 petit-boutiste)
 * - octets 12..12+L : JSON UTF-8 complété d'espaces
 * - données binaires : faces RGBA8 encodées en RGBM (plage 16.0), alignées sur 4 octets.
 */
import { inflateSync } from 'node:zlib';
import type { Application } from './types.js';
import type { InfoMedia } from './medias.js';

export const extensionCiel = '.hciel';
const PLAGE_RGBM = 16;

export interface ImageLineaire {
  largeur: number;
  hauteur: number;
  /** RVB linéaire flottant, 3 nombres par pixel, de haut en bas, de gauche à droite. */
  pixels: Float32Array;
}

export interface CielConverti {
  octets: Uint8Array;
  tailleFond: number;
  tailleReflets: number;
  horizon: [number, number, number];
  ambiante: [number, number, number];
}

// ─── Décodeur Radiance .hdr (RGBE) ───

function decoderHdr(octets: Uint8Array, fichier: string): ImageLineaire {
  let pos = 0;
  const lireLigne = (): string => {
    const debut = pos;
    while (pos < octets.byteLength && octets[pos] !== 0x0a) pos++;
    const fin = pos > debut && octets[pos - 1] === 0x0d ? pos - 1 : pos;
    if (pos < octets.byteLength) pos++;
    return new TextDecoder().decode(octets.subarray(debut, fin));
  };
  const premiere = lireLigne();
  if (!premiere.startsWith('#?RADIANCE') && !premiere.startsWith('#?RGBE')) {
    throw new Error(`« ${fichier} » n’est pas une image Radiance .hdr valide.`);
  }
  while (pos < octets.byteLength) {
    const ligne = lireLigne();
    if (ligne === '') break;
  }
  const dims = lireLigne();
  const m = /^([+-])Y\s+(\d+)\s+([+-])X\s+(\d+)$/.exec(dims.trim());
  if (!m) throw new Error(`« ${fichier} » : dimensions Radiance .hdr illisibles (« ${dims} »).`);
  const inverserY = m[1] === '+';
  const hauteur = Number(m[2]);
  const inverserX = m[3] === '-';
  const largeur = Number(m[4]);
  if (!largeur || !hauteur || largeur > LARGEUR_MAX_CIEL || hauteur > HAUTEUR_MAX_CIEL) {
    throw new Error(`« ${fichier} » : dimensions .hdr hors limites (${largeur}×${hauteur}).`);
  }

  const pixels = new Float32Array(largeur * hauteur * 3);
  const ligneRgbe = new Uint8Array(largeur * 4);

  for (let y = 0; y < hauteur; y++) {
    if (pos + 4 > octets.byteLength) throw new Error(`« ${fichier} » : fichier .hdr tronqué.`);
    const b0 = octets[pos]!;
    const b1 = octets[pos + 1]!;
    const b2 = octets[pos + 2]!;
    const b3 = octets[pos + 3]!;
    if (largeur >= 8 && largeur <= 0x7fff && b0 === 2 && b1 === 2 && ((b2 << 8) | b3) === largeur) {
      // Nouveau format RLE par canal (R, G, B, E).
      pos += 4;
      for (let canal = 0; canal < 4; canal++) {
        let x = 0;
        while (x < largeur) {
          if (pos >= octets.byteLength) throw new Error(`« ${fichier} » : flux RLE .hdr tronqué.`);
          const code = octets[pos++]!;
          if (code > 128) {
            const compte = code - 128;
            if (x + compte > largeur || pos >= octets.byteLength) throw new Error(`« ${fichier} » : ligne RLE .hdr invalide.`);
            const val = octets[pos++]!;
            for (let k = 0; k < compte; k++) ligneRgbe[(x + k) * 4 + canal] = val;
            x += compte;
          } else {
            const compte = code;
            if (compte === 0 || x + compte > largeur || pos + compte > octets.byteLength) throw new Error(`« ${fichier} » : ligne RLE .hdr invalide.`);
            for (let k = 0; k < compte; k++) ligneRgbe[(x + k) * 4 + canal] = octets[pos++]!;
            x += compte;
          }
        }
      }
    } else {
      // Non compressé (4 octets RGBE par pixel).
      if (pos + largeur * 4 > octets.byteLength) throw new Error(`« ${fichier} » : données .hdr tronquées.`);
      ligneRgbe.set(octets.subarray(pos, pos + largeur * 4));
      pos += largeur * 4;
    }
    const yd = inverserY ? hauteur - 1 - y : y;
    for (let x = 0; x < largeur; x++) {
      const xd = inverserX ? largeur - 1 - x : x;
      const e = ligneRgbe[x * 4 + 3]!;
      const dst = (yd * largeur + xd) * 3;
      if (e > 0) {
        const facteur = Math.pow(2, e - 136);
        pixels[dst] = (ligneRgbe[x * 4]! + 0.5) * facteur;
        pixels[dst + 1] = (ligneRgbe[x * 4 + 1]! + 0.5) * facteur;
        pixels[dst + 2] = (ligneRgbe[x * 4 + 2]! + 0.5) * facteur;
      }
    }
  }
  return { largeur, hauteur, pixels };
}

// ─── Décodeur PNG (sans dépendance externe, via node:zlib) ───

function paeth(gauche: number, haut: number, diag: number): number {
  const p = gauche + haut - diag;
  const dg = Math.abs(p - gauche);
  const dh = Math.abs(p - haut);
  const dd = Math.abs(p - diag);
  return dg <= dh && dg <= dd ? gauche : dh <= dd ? haut : diag;
}

function decoderPng(octets: Uint8Array, fichier: string): ImageLineaire {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (octets.byteLength < 33 || sig.some((v, i) => octets[i] !== v)) {
    throw new Error(`« ${fichier} » n’est pas une image PNG valide.`);
  }
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  let pos = 8;
  let largeur = 0;
  let hauteur = 0;
  let profondeur = 0;
  let typeCouleur = 0;
  let palette: Uint8Array | undefined;
  const idats: Uint8Array[] = [];

  while (pos + 12 <= octets.byteLength) {
    const longueur = vue.getUint32(pos, false);
    const nom = String.fromCharCode(octets[pos + 4]!, octets[pos + 5]!, octets[pos + 6]!, octets[pos + 7]!);
    const debut = pos + 8;
    const fin = debut + longueur;
    if (fin + 4 > octets.byteLength) break;
    if (nom === 'IHDR') {
      if (longueur < 13 || octets[debut + 10] !== 0 || octets[debut + 11] !== 0) {
        throw new Error(`« ${fichier} » : en-tête IHDR PNG invalide.`);
      }
      largeur = vue.getUint32(debut, false);
      hauteur = vue.getUint32(debut + 4, false);
      profondeur = octets[debut + 8]!;
      typeCouleur = octets[debut + 9]!;
      const entrelace = octets[debut + 12]!;
      if (entrelace !== 0) throw new Error(`« ${fichier} » : les PNG entrelacés ne sont pas pris en charge pour un ciel.`);
      if (profondeur !== 8 && profondeur !== 16) throw new Error(`« ${fichier} » : profondeur PNG ${profondeur} bits non prise en charge (utilisez 8 ou 16 bits).`);
    } else if (nom === 'PLTE') {
      palette = octets.subarray(debut, fin);
    } else if (nom === 'IDAT') {
      idats.push(octets.subarray(debut, fin));
    } else if (nom === 'IEND') {
      break;
    }
    pos = fin + 4;
  }

  if (!largeur || !hauteur || idats.length === 0) throw new Error(`« ${fichier} » : image PNG incomplète.`);
  const canaux = typeCouleur === 0 ? 1 : typeCouleur === 2 ? 3 : typeCouleur === 3 ? 1 : typeCouleur === 4 ? 2 : typeCouleur === 6 ? 4 : 0;
  if (!canaux) throw new Error(`« ${fichier} » : type de couleur PNG inconnu (${typeCouleur}).`);
  if (largeur > LARGEUR_MAX_CIEL || hauteur > HAUTEUR_MAX_CIEL) {
    throw new Error(`« ${fichier} » fait ${largeur}×${hauteur} pixels : un ciel mesure au plus ${LARGEUR_MAX_CIEL}×${HAUTEUR_MAX_CIEL} pixels.`);
  }

  if (typeCouleur === 3 && (!palette || palette.length < 3)) {
    throw new Error(`« ${fichier} » : image PNG indexée sans palette valide.`);
  }
  const compresse = new Uint8Array(idats.reduce((s, c) => s + c.byteLength, 0));
  let off = 0;
  for (const c of idats) {
    compresse.set(c, off);
    off += c.byteLength;
  }
  const octetsParCanal = profondeur / 8;
  const bpp = canaux * octetsParCanal;
  const stride = largeur * bpp;
  const attendu = hauteur * (1 + stride);
  // Taux maximal théorique DEFLATE ≈ 1032:1 (RFC 1951) : évite d'allouer >1 Go pour un flux piégé minuscule.
  if (attendu > Math.max(8192, compresse.byteLength * 1100)) {
    throw new Error(`« ${fichier} » : données PNG tronquées.`);
  }
  const brut = decompresserPng(compresse, attendu, fichier);
  if (brut.byteLength < attendu) throw new Error(`« ${fichier} » : données PNG tronquées.`);

  const decomp = new Uint8Array(hauteur * stride);
  for (let y = 0; y < hauteur; y++) {
    const filtre = brut[y * (1 + stride)]!;
    if (filtre > 4) throw new Error(`« ${fichier} » : filtre PNG inconnu (${filtre}).`);
    const srcBase = y * (1 + stride) + 1;
    const dstBase = y * stride;
    for (let i = 0; i < stride; i++) {
      const brutV = brut[srcBase + i]!;
      const g = i >= bpp ? decomp[dstBase + i - bpp]! : 0;
      const h = y > 0 ? decomp[dstBase - stride + i]! : 0;
      const d = y > 0 && i >= bpp ? decomp[dstBase - stride + i - bpp]! : 0;
      let val = brutV;
      if (filtre === 1) val = (brutV + g) & 255;
      else if (filtre === 2) val = (brutV + h) & 255;
      else if (filtre === 3) val = (brutV + ((g + h) >> 1)) & 255;
      else if (filtre === 4) val = (brutV + paeth(g, h, d)) & 255;
      decomp[dstBase + i] = val;
    }
  }

  const pixels = new Float32Array(largeur * hauteur * 3);
  const diviseur = profondeur === 16 ? 65535 : 255;
  const lireCanal = (base: number, idx: number) =>
    profondeur === 16 ? ((decomp[base + idx * 2]! << 8) | decomp[base + idx * 2 + 1]!) / diviseur : decomp[base + idx]! / diviseur;

  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      const base = y * stride + x * bpp;
      let r = 0;
      let g = 0;
      let b = 0;
      if (typeCouleur === 0 || typeCouleur === 4) {
        r = g = b = lireCanal(base, 0);
      } else if (typeCouleur === 3 && palette) {
        const idx = decomp[base]! * 3;
        r = (palette[idx] ?? 0) / 255;
        g = (palette[idx + 1] ?? 0) / 255;
        b = (palette[idx + 2] ?? 0) / 255;
      } else {
        r = lireCanal(base, 0);
        g = lireCanal(base, 1);
        b = lireCanal(base, 2);
      }
      const dst = (y * largeur + x) * 3;
      pixels[dst] = Math.pow(r, 2.2);
      pixels[dst + 1] = Math.pow(g, 2.2);
      pixels[dst + 2] = Math.pow(b, 2.2);
    }
  }
  return { largeur, hauteur, pixels };
}

// ─── Décodeur JPEG baseline (SOF0, sans dépendance externe) ───

const ZIGZAG = [
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28,
  35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55,
  62, 63,
];

interface TableHuffman {
  codes: Map<number, number>;
  longueurMin: number;
}

/** Les dimensions maximales d'un ciel panoramique (HDR, PNG, JPEG) : une image équirectangulaire de 16 K. */
const LARGEUR_MAX_CIEL = 16384;
const HAUTEUR_MAX_CIEL = 8192;
const COS_IDCT = Float64Array.from({ length: 64 }, (_, idx) => {
  const x = idx & 7;
  const u = idx >> 3;
  const cu = u === 0 ? 1 / Math.SQRT2 : 1;
  return cu * Math.cos(((2 * x + 1) * u * Math.PI) / 16) * 0.5;
});

/** Les données PNG décompressées, jamais plus que l'image n'en demande : une bombe de décompression est refusée. */
function decompresserPng(compresse: Uint8Array, attendu: number, fichier: string): Buffer {
  try {
    return inflateSync(compresse, { maxOutputLength: Math.max(1, attendu) });
  } catch (erreur) {
    if ((erreur as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE') {
      throw new Error(`« ${fichier} » : les données PNG décompressées dépassent la taille de l’image (${attendu} octets).`);
    }
    throw new Error(`« ${fichier} » : les données compressées PNG sont corrompues.`);
  }
}

function construireHuffman(comptes: Uint8Array, symboles: Uint8Array): TableHuffman {
  const codes = new Map<number, number>();
  let longueurMin = 17;
  let code = 0;
  let k = 0;
  for (let len = 1; len <= 16; len++) {
    const n = comptes[len - 1]!;
    if (n > 0 && len < longueurMin) longueurMin = len;
    for (let i = 0; i < n; i++) {
      codes.set((len << 16) | code, symboles[k++]!);
      code++;
    }
    code <<= 1;
  }
  return { codes, longueurMin: longueurMin <= 16 ? longueurMin : 1 };
}

function idct8x8(bloc: Float32Array, temp: Float32Array, sortie: Float32Array): void {
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      let somme = 0;
      for (let u = 0; u < 8; u++) somme += bloc[y * 8 + u]! * COS_IDCT[u * 8 + x]!;
      temp[y * 8 + x] = somme;
    }
  }
  for (let x = 0; x < 8; x++) {
    for (let y = 0; y < 8; y++) {
      let somme = 0;
      for (let v = 0; v < 8; v++) somme += temp[v * 8 + x]! * COS_IDCT[v * 8 + y]!;
      sortie[y * 8 + x] = Math.max(0, Math.min(255, somme + 128));
    }
  }
}

function decoderJpeg(octets: Uint8Array, fichier: string): ImageLineaire {
  if (octets.byteLength < 4 || octets[0] !== 0xff || octets[1] !== 0xd8) {
    throw new Error(`« ${fichier} » n’est pas une image JPEG valide.`);
  }
  let pos = 2;
  const dqt: (Uint16Array | undefined)[] = [];
  const huffDc: (TableHuffman | undefined)[] = [];
  const huffAc: (TableHuffman | undefined)[] = [];
  let largeur = 0;
  let hauteur = 0;
  let intervalleRedemarrage = 0;
  const composantes: { id: number; h: number; v: number; qt: number; dc: number; ac: number; pred: number }[] = [];
  let debutFlux = -1;

  while (pos + 2 <= octets.byteLength) {
    if (octets[pos] !== 0xff) {
      pos++;
      continue;
    }
    while (pos < octets.byteLength && octets[pos] === 0xff) pos++;
    if (pos >= octets.byteLength) break;
    const marqueur = octets[pos++]!;
    if (marqueur === 0xd9) break;
    if (marqueur === 0x01 || (marqueur >= 0xd0 && marqueur <= 0xd7)) continue;
    if (pos + 2 > octets.byteLength) break;
    const len = (octets[pos]! << 8) | octets[pos + 1]!;
    if (len < 2) throw new Error(`« ${fichier} » : longueur de marqueur JPEG invalide.`);
    const fin = pos + len;
    if (fin > octets.byteLength) break;

    if (marqueur === 0xdb) {
      let p = pos + 2;
      while (p < fin) {
        const info = octets[p++]!;
        const prec = info >> 4;
        const id = info & 15;
        if (id > 3 || p + (prec ? 128 : 64) > fin) throw new Error(`« ${fichier} » : table de quantification JPEG invalide.`);
        const table = new Uint16Array(64);
        for (let i = 0; i < 64; i++) table[i] = prec ? (octets[p++]! << 8) | octets[p++]! : octets[p++]!;
        dqt[id] = table;
      }
    } else if (marqueur === 0xc4) {
      let p = pos + 2;
      while (p < fin) {
        if (p + 17 > fin) throw new Error(`« ${fichier} » : table Huffman JPEG tronquée.`);
        const info = octets[p++]!;
        const classe = info >> 4;
        const id = info & 15;
        const comptes = octets.subarray(p, p + 16);
        p += 16;
        let total = 0;
        for (const c of comptes) total += c;
        if (classe > 1 || id > 3 || total > 256 || p + total > fin) throw new Error(`« ${fichier} » : table Huffman JPEG invalide.`);
        const symboles = octets.subarray(p, p + total);
        p += total;
        const table = construireHuffman(comptes, symboles);
        if (classe === 0) huffDc[id] = table;
        else huffAc[id] = table;
      }
    } else if (marqueur === 0xdd) {
      if (len < 4) throw new Error(`« ${fichier} » : marqueur DRI JPEG invalide.`);
      intervalleRedemarrage = (octets[pos + 2]! << 8) | octets[pos + 3]!;
    } else if (marqueur === 0xc2) {
      throw new Error(`« ${fichier} » est un JPEG progressif : enregistrez-le en JPEG standard (baseline), en .png ou en .hdr.`);
    } else if (marqueur === 0xc0) {
      if (len < 8 || composantes.length > 0) throw new Error(`« ${fichier} » : en-tête d’image JPEG invalide.`);
      hauteur = (octets[pos + 3]! << 8) | octets[pos + 4]!;
      largeur = (octets[pos + 5]! << 8) | octets[pos + 6]!;
      const nComp = octets[pos + 7]!;
      if ((nComp !== 1 && nComp !== 3) || len < 8 + 3 * nComp) throw new Error(`« ${fichier} » : en-tête d’image JPEG invalide (${nComp} composantes).`);
      if (largeur > LARGEUR_MAX_CIEL || hauteur > HAUTEUR_MAX_CIEL) {
        throw new Error(`« ${fichier} » fait ${largeur}×${hauteur} pixels : un ciel mesure au plus ${LARGEUR_MAX_CIEL}×${HAUTEUR_MAX_CIEL} pixels.`);
      }
      let p = pos + 8;
      for (let i = 0; i < nComp; i++) {
        const id = octets[p++]!;
        const ech = octets[p++]!;
        const qt = octets[p++]!;
        // Un facteur nul rendait la largeur d'un bloc nulle : la conversion bouclait sans fin.
        if (ech >> 4 < 1 || ech >> 4 > 4 || (ech & 15) < 1 || (ech & 15) > 4 || qt > 3) {
          throw new Error(`« ${fichier} » : facteur d’échantillonnage JPEG invalide (${ech >> 4}×${ech & 15}, de 1 à 4 attendu).`);
        }
        composantes.push({ id, h: ech >> 4, v: ech & 15, qt, dc: 0, ac: 0, pred: 0 });
      }
    } else if (marqueur === 0xda) {
      if (len < 3) throw new Error(`« ${fichier} » : marqueur SOS JPEG invalide.`);
      const nComp = octets[pos + 2]!;
      if (nComp < 1 || nComp > 4 || pos + 3 + 2 * nComp > fin) throw new Error(`« ${fichier} » : marqueur SOS JPEG tronqué.`);
      let p = pos + 3;
      for (let i = 0; i < nComp; i++) {
        const id = octets[p++]!;
        const sel = octets[p++]!;
        const comp = composantes.find((c) => c.id === id);
        if (comp) {
          comp.dc = sel >> 4;
          comp.ac = sel & 15;
        }
      }
      debutFlux = fin;
      break;
    }
    pos = fin;
  }

  if (!largeur || !hauteur || debutFlux < 0 || composantes.length === 0) {
    throw new Error(`« ${fichier} » : image JPEG incomplète ou illisible.`);
  }

  let fluxPos = debutFlux;
  let bitBuf = 0;
  let bitCount = 0;
  const lireBit = (): number => {
    if (bitCount === 0) {
      // Des données qui s'arrêtent avant la fin de l'image : un fichier de quelques octets ne fait plus décoder des
      // millions de blocs à partir de zéros.
      if (fluxPos >= octets.byteLength) throw new Error(`« ${fichier} » : image JPEG tronquée (les données s’arrêtent avant la fin de l’image).`);
      let o = octets[fluxPos++]!;
      if (o === 0xff && fluxPos < octets.byteLength) {
        const suiv = octets[fluxPos]!;
        if (suiv === 0x00) fluxPos++;
        else if (suiv >= 0xd0 && suiv <= 0xd7) {
          fluxPos++;
          o = octets[fluxPos++] ?? 0;
        }
      }
      bitBuf = o;
      bitCount = 8;
    }
    bitCount--;
    return (bitBuf >> bitCount) & 1;
  };
  const lireBits = (n: number): number => {
    let val = 0;
    for (let i = 0; i < n; i++) val = (val << 1) | lireBit();
    return val;
  };
  const etendre = (val: number, len: number): number => (len === 0 ? 0 : val < 1 << (len - 1) ? val - ((1 << len) - 1) : val);
  const lireSymbole = (table: TableHuffman): number => {
    let code = 0;
    for (let len = 1; len <= 16; len++) {
      code = (code << 1) | lireBit();
      const sym = table.codes.get((len << 16) | code);
      if (sym !== undefined) return sym;
    }
    throw new Error(`« ${fichier} » : flux Huffman JPEG invalide.`);
  };

  const maxH = Math.max(...composantes.map((c) => c.h));
  const maxV = Math.max(...composantes.map((c) => c.v));
  const sommeHv = composantes.reduce((s, c) => s + c.h * c.v, 0);
  if (sommeHv > 16 || composantes.some((c) => maxH % c.h !== 0 || maxV % c.v !== 0)) {
    throw new Error(`« ${fichier} » : échantillonnage JPEG incohérent.`);
  }
  const mcuL = maxH * 8;
  const mcuH = maxV * 8;
  const nbMcuX = Math.ceil(largeur / mcuL);
  const nbMcuY = Math.ceil(hauteur / mcuH);
  let minBitsMcu = 0;
  for (const comp of composantes) {
    const qt = dqt[comp.qt];
    const dcT = huffDc[comp.dc];
    const acT = huffAc[comp.ac];
    if (!qt || !dcT || !acT) throw new Error(`« ${fichier} » : tables JPEG manquantes.`);
    minBitsMcu += comp.h * comp.v * (dcT.longueurMin + acT.longueurMin);
  }
  // Chaque bloc 8×8 consomme au moins minBitsMcu/(h*v) bits : évite d'allouer >1 Go sur un flux trop court.
  if (nbMcuX * nbMcuY * minBitsMcu > (octets.byteLength - debutFlux) * 8) {
    throw new Error(`« ${fichier} » : image JPEG tronquée (les données s’arrêtent avant la fin de l’image).`);
  }
  const plans = composantes.map(() => new Float32Array(largeur * hauteur));
  const zz = new Float32Array(64);
  const idctTemp = new Float32Array(64);
  const bloc = new Float32Array(64);
  let compteMcu = 0;

  for (let my = 0; my < nbMcuY; my++) {
    for (let mx = 0; mx < nbMcuX; mx++) {
      if (intervalleRedemarrage > 0 && compteMcu > 0 && compteMcu % intervalleRedemarrage === 0) {
        bitCount = 0;
        for (const c of composantes) c.pred = 0;
      }
      compteMcu++;
      for (let ci = 0; ci < composantes.length; ci++) {
        const comp = composantes[ci]!;
        const qt = dqt[comp.qt]!;
        const dcT = huffDc[comp.dc]!;
        const acT = huffAc[comp.ac]!;
        const plan = plans[ci]!;
        const echX = maxH / comp.h;
        const echY = maxV / comp.v;
        for (let by = 0; by < comp.v; by++) {
          for (let bx = 0; bx < comp.h; bx++) {
            zz.fill(0);
            const tDc = lireSymbole(dcT);
            comp.pred += etendre(lireBits(tDc), tDc);
            zz[0] = comp.pred * qt[0]!;
            let idx = 1;
            while (idx < 64) {
              const sym = lireSymbole(acT);
              if (sym === 0) break;
              const zeros = sym >> 4;
              const taille = sym & 15;
              idx += zeros;
              if (idx >= 64) break;
              if (taille > 0) zz[ZIGZAG[idx]!] = etendre(lireBits(taille), taille) * qt[idx]!;
              idx++;
            }
            idct8x8(zz, idctTemp, bloc);
            for (let py = 0; py < 8; py++) {
              for (let px = 0; px < 8; px++) {
                const v = bloc[py * 8 + px]!;
                for (let sy = 0; sy < echY; sy++) {
                  const gy = my * mcuH + (by * 8 + py) * echY + sy;
                  if (gy >= hauteur) continue;
                  for (let sx = 0; sx < echX; sx++) {
                    const gx = mx * mcuL + (bx * 8 + px) * echX + sx;
                    if (gx < largeur) plan[gy * largeur + gx] = v;
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  const pixels = new Float32Array(largeur * hauteur * 3);
  const gris = composantes.length === 1;
  for (let i = 0; i < largeur * hauteur; i++) {
    const yv = plans[0]![i]!;
    let r = yv;
    let g = yv;
    let b = yv;
    if (!gris && plans.length >= 3) {
      const cb = plans[1]![i]! - 128;
      const cr = plans[2]![i]! - 128;
      r = Math.max(0, Math.min(255, yv + 1.402 * cr));
      g = Math.max(0, Math.min(255, yv - 0.344136 * cb - 0.714136 * cr));
      b = Math.max(0, Math.min(255, yv + 1.772 * cb));
    }
    pixels[i * 3] = Math.pow(r / 255, 2.2);
    pixels[i * 3 + 1] = Math.pow(g / 255, 2.2);
    pixels[i * 3 + 2] = Math.pow(b / 255, 2.2);
  }
  return { largeur, hauteur, pixels };
}

/** Décode une image panoramique .hdr, .png ou .jpg en RVB linéaire flottant. */
export function decoderImagePanoramique(fichier: string, octets: Uint8Array): ImageLineaire {
  if (/\.hdr$/i.test(fichier)) return decoderHdr(octets, fichier);
  if (/\.png$/i.test(fichier)) return decoderPng(octets, fichier);
  if (/\.jpe?g$/i.test(fichier)) return decoderJpeg(octets, fichier);
  throw new Error(`« ${fichier} » n’est pas une image panoramique acceptée (.hdr, .png ou .jpg).`);
}

// ─── Projection équirectangulaire → carte cube RGBM + préfiltrage des reflets ───

function echantillonnerEqui(img: ImageLineaire, dx: number, dy: number, dz: number): [number, number, number] {
  const len = Math.hypot(dx, dy, dz) || 1;
  const nx = dx / len;
  const ny = Math.max(-1, Math.min(1, dy / len));
  const nz = dz / len;
  const u = ((Math.atan2(nz, nx) / (2 * Math.PI)) + 0.5) % 1;
  const v = Math.acos(ny) / Math.PI;
  const fx = (u < 0 ? u + 1 : u) * img.largeur - 0.5;
  const fy = Math.max(0, Math.min(img.hauteur - 1, v * img.hauteur - 0.5));
  const x0 = ((Math.floor(fx) % img.largeur) + img.largeur) % img.largeur;
  const x1 = (x0 + 1) % img.largeur;
  const y0 = Math.max(0, Math.min(img.hauteur - 1, Math.floor(fy)));
  const y1 = Math.max(0, Math.min(img.hauteur - 1, y0 + 1));
  const tx = fx - Math.floor(fx);
  const ty = fy - Math.floor(fy);
  const p = img.pixels;
  const out: [number, number, number] = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const c00 = p[(y0 * img.largeur + x0) * 3 + c]!;
    const c10 = p[(y0 * img.largeur + x1) * 3 + c]!;
    const c01 = p[(y1 * img.largeur + x0) * 3 + c]!;
    const c11 = p[(y1 * img.largeur + x1) * 3 + c]!;
    const haut = c00 + (c10 - c00) * tx;
    const bas = c01 + (c11 - c01) * tx;
    out[c] = haut + (bas - haut) * ty;
  }
  return out;
}

/** Direction 3D pour un texel (u, v) dans [-1, 1] sur la face f (0:+X, 1:-X, 2:+Y, 3:-Y, 4:+Z, 5:-Z). */
function directionFace(face: number, u: number, v: number): [number, number, number] {
  switch (face) {
    case 0: return [1, -v, -u];
    case 1: return [-1, -v, u];
    case 2: return [u, 1, v];
    case 3: return [u, -1, -v];
    case 4: return [u, -v, 1];
    default: return [-u, -v, -1];
  }
}

function encoderRgbm(r: number, g: number, b: number, out: Uint8Array, off: number): void {
  const cr = Math.max(0, r) / PLAGE_RGBM;
  const cg = Math.max(0, g) / PLAGE_RGBM;
  const cb = Math.max(0, b) / PLAGE_RGBM;
  let m = Math.min(1, Math.max(cr, cg, cb, 1e-6));
  m = Math.ceil(m * 255) / 255;
  out[off] = Math.min(255, Math.round((cr / m) * 255));
  out[off + 1] = Math.min(255, Math.round((cg / m) * 255));
  out[off + 2] = Math.min(255, Math.round((cb / m) * 255));
  out[off + 3] = Math.min(255, Math.round(m * 255));
}

function construireFaceCube(img: ImageLineaire, taille: number, rugosite: number): Uint8Array {
  const sortie = new Uint8Array(6 * taille * taille * 4);
  const echantillons = rugosite <= 0.01 ? 1 : 24;
  const angleMax = rugosite * Math.PI * 0.45;
  for (let face = 0; face < 6; face++) {
    for (let y = 0; y < taille; y++) {
      const v = ((y + 0.5) / taille) * 2 - 1;
      for (let x = 0; x < taille; x++) {
        const u = ((x + 0.5) / taille) * 2 - 1;
        const [rx, ry, rz] = directionFace(face, u, v);
        const rl = Math.hypot(rx, ry, rz) || 1;
        const nx = rx / rl;
        const ny = ry / rl;
        const nz = rz / rl;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        if (echantillons === 1) {
          [sr, sg, sb] = echantillonnerEqui(img, nx, ny, nz);
        } else {
          // Base orthonormée autour de (nx, ny, nz) pour le lobe préfiltré.
          const refY = Math.abs(ny) < 0.9 ? 1 : 0;
          const refX = refY === 0 ? 1 : 0;
          let tx = refY * nz - 0 * ny;
          let ty = 0 * nx - refX * nz;
          let tz = refX * ny - refY * nx;
          const tl = Math.hypot(tx, ty, tz) || 1;
          tx /= tl; ty /= tl; tz /= tl;
          const bx = ny * tz - nz * ty;
          const by = nz * tx - nx * tz;
          const bz = nx * ty - ny * tx;
          let poidsTotal = 0;
          for (let k = 0; k < echantillons; k++) {
            const frac = (k + 0.5) / echantillons;
            const theta = angleMax * Math.sqrt(frac);
            const phi = k * 2.399963229728653; // angle d'or
            const st = Math.sin(theta);
            const ct = Math.cos(theta);
            const cp = Math.cos(phi);
            const sp = Math.sin(phi);
            const dx = nx * ct + (tx * cp + bx * sp) * st;
            const dy = ny * ct + (ty * cp + by * sp) * st;
            const dz = nz * ct + (tz * cp + bz * sp) * st;
            const [er, eg, eb] = echantillonnerEqui(img, dx, dy, dz);
            sr += er * ct;
            sg += eg * ct;
            sb += eb * ct;
            poidsTotal += ct;
          }
          sr /= poidsTotal || 1;
          sg /= poidsTotal || 1;
          sb /= poidsTotal || 1;
        }
        const off = ((face * taille + y) * taille + x) * 4;
        encoderRgbm(sr, sg, sb, sortie, off);
      }
    }
  }
  return sortie;
}

/** Convertit une image panoramique (.hdr, .png, .jpg) au format binaire .hciel. */
export function convertirCiel(fichier: string, lire: (chemin: string) => Uint8Array | undefined): CielConverti {
  const octets = lire(fichier);
  if (!octets) throw new Error(`l’image du ciel « ${fichier} » est introuvable (elle est cherchée à côté du fichier Humalis).`);
  const img = decoderImagePanoramique(fichier, octets);

  // Taille d'une face du fond : puissance de 2 entre 16 et 128 selon la largeur de l'image source.
  let tailleFond = 16;
  while (tailleFond * 2 <= 128 && tailleFond * 8 <= img.largeur) tailleFond *= 2;
  const tailleReflets = 16;

  // Horizon (équateur) et ambiante (hémisphère supérieur).
  let hr = 0; let hg = 0; let hb = 0; let hn = 0;
  let ar = 0; let ag = 0; let ab = 0; let an = 0;
  const pasY = Math.max(1, Math.floor(img.hauteur / 32));
  const pasX = Math.max(1, Math.floor(img.largeur / 64));
  for (let y = 0; y < img.hauteur; y += pasY) {
    const theta = ((y + 0.5) / img.hauteur) * Math.PI;
    const dy = Math.cos(theta);
    for (let x = 0; x < img.largeur; x += pasX) {
      const idx = (y * img.largeur + x) * 3;
      const r = img.pixels[idx]!;
      const g = img.pixels[idx + 1]!;
      const b = img.pixels[idx + 2]!;
      if (Math.abs(dy) < 0.18) {
        hr += r; hg += g; hb += b; hn++;
      }
      if (dy > 0) {
        ar += r; ag += g; ab += b; an++;
      }
    }
  }
  const tonemap = (v: number) => v / (v + 1);
  const horizon: [number, number, number] = hn > 0 ? [tonemap(hr / hn), tonemap(hg / hn), tonemap(hb / hn)] : [0.6, 0.7, 0.8];
  const ambiante: [number, number, number] = an > 0
    ? [Math.min(0.6, (ar / an) * 0.35), Math.min(0.6, (ag / an) * 0.35), Math.min(0.6, (ab / an) * 0.35)]
    : [0.2, 0.22, 0.25];

  const donnees: Uint8Array[] = [];
  let tailleTotale = 0;
  const ajouter = (morceau: Uint8Array): [number, number] => {
    const debut = tailleTotale;
    donnees.push(morceau);
    tailleTotale += morceau.byteLength;
    const reste = (4 - (tailleTotale % 4)) % 4;
    if (reste) {
      donnees.push(new Uint8Array(reste));
      tailleTotale += reste;
    }
    return [debut, morceau.byteLength];
  };

  const fond = ajouter(construireFaceCube(img, tailleFond, 0));
  const rugosites = [0.05, 0.35, 0.68, 1.0];
  const reflets = rugosites.map((rug, niveau) => ajouter(construireFaceCube(img, Math.max(2, tailleReflets >> niveau), rug)));

  const description = {
    version: 1,
    format: 'rgbm',
    plage: PLAGE_RGBM,
    tailleFond,
    fond,
    tailleReflets,
    niveauxReflets: reflets.length,
    reflets,
    horizon,
    ambiante,
  };
  let texte = JSON.stringify(description);
  while (Buffer.byteLength(texte) % 4) texte += ' ';
  const json8 = new TextEncoder().encode(texte);
  const sortie = new Uint8Array(12 + json8.byteLength + tailleTotale);
  const vue = new DataView(sortie.buffer);
  sortie.set([0x48, 0x43, 0x49, 0x45], 0); // « HCIE »
  vue.setUint32(4, 1, true);
  vue.setUint32(8, json8.byteLength, true);
  sortie.set(json8, 12);
  let offset = 12 + json8.byteLength;
  for (const d of donnees) {
    sortie.set(d, offset);
    offset += d.byteLength;
  }
  return { octets: sortie, tailleFond, tailleReflets, horizon, ambiante };
}

/**
 * Lit les images panoramiques nommées par « ciel avec image "…" » dans le programme et les convertit en .hciel.
 * Rend les erreurs (vide si tout va bien) et les ciels convertis, à recopier avec les autres médias.
 */
export function chargerCiels3d(
  application: Application,
  lire: (chemin: string) => Uint8Array | undefined,
): { erreurs: { message: string; ligne: number }[]; medias: Map<string, InfoMedia> } {
  const erreurs: { message: string; ligne: number }[] = [];
  const medias = new Map<string, InfoMedia>();
  const ciels = new Map<string, number>();
  const voir = (x: unknown, ligne: number): void => {
    if (Array.isArray(x)) {
      for (const e of x) voir(e, ligne);
      return;
    }
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    const ici = typeof o.ligne === 'number' ? o.ligne : ligne;
    if (o.type === 'forme' && o.genre === 'ciel' && typeof o.fichier === 'string' && !ciels.has(o.fichier)) {
      ciels.set(o.fichier, ici);
    }
    for (const valeur of Object.values(o)) if (valeur && typeof valeur === 'object') voir(valeur, ici);
  };
  for (const e of [...application.ecrans, ...application.composants]) voir(e.vue, 0);
  for (const [fichier, ligne] of ciels) {
    try {
      const c = convertirCiel(fichier, lire);
      medias.set(fichier, { octets: c.octets.byteLength, genre: 'ciel', contenu: Buffer.from(c.octets).toString('base64') });
    } catch (e) {
      erreurs.push({ message: (e as Error).message, ligne });
    }
  }
  return { erreurs, medias };
}
