/**
 * Les terrains 3D (niveau 5C des jeux, phrase 45) :
 * - « terrain "vallee.png" a 0, 0, 0 de 500 par 500 metres et hauteur 80 metres avec materiau "herbe" [et materiau de pente "roche"] »
 * - « hauteur du terrain "vallee.png" a voyageur.x, voyageur.z »
 *
 * À la compilation, Humalis lit l'image d'altitudes PNG (8 ou 16 bits, niveaux de gris) SANS dépendance externe
 * (décodeur manuel via node:zlib), précalcule la grille de hauteurs normalisées [0..1] et les normales unitaires,
 * et écrit un fichier binaire simple « .hterr » (`HTER`) identique sur toutes les cibles (WebGL 2, Metal,
 * OpenGL ES 3.0, Direct3D 11).
 *
 * Format binaire .hterr :
 * - octets 0..3 : « HTER » (0x48, 0x54, 0x45, 0x52)
 * - octets 4..7 : version (1, uint32 petit-boutiste)
 * - octets 8..11 : longueur du JSON (multiple de 4, uint32 petit-boutiste)
 * - octets 12..12+L : JSON UTF-8 complété d'espaces
 * - données binaires : `hauteurs` (Float32Array, colonnes*lignes) puis `normales` (Float32Array, colonnes*lignes*3),
 *   alignés sur 4 octets en petit-boutiste.
 */
import { deflateSync, inflateSync } from 'node:zlib';
import type { Application } from './types.js';
import type { InfoMedia } from './medias.js';

export const extensionTerrain = '.hterr';
export const TAILLE_TUILE_DEFAUT = 16;

export interface ImageGrise {
  largeur: number;
  hauteur: number;
  profondeur: 8 | 16;
  /** Altitudes normalisées dans [0, 1], ligne par ligne (iz * largeur + ix). */
  hauteurs: Float32Array;
}

export interface DonneesHterr {
  colonnes: number;
  lignes: number;
  profondeurSource: 8 | 16;
  largeurDefaut: number;
  profondeurDefaut: number;
  hauteurDefaut: number;
  origineDefaut: [number, number, number];
  tailleTuile: number;
  hauteurs: Float32Array;
  normales: Float32Array;
}

export interface PlacementTerrain {
  ox: number;
  oy: number;
  oz: number;
  largeur: number;
  profondeur: number;
  hauteur: number;
}

export interface TerrainConverti {
  octets: Uint8Array;
  colonnes: number;
  lignes: number;
  profondeurSource: 8 | 16;
}

export interface MaillageLodTuile {
  pas: number;
  positions: Float32Array;
  normales: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  nbSommetsSurface: number;
  nbIndicesSurface: number;
  profondeurJupe: number;
}

export interface TuileTerrain {
  tx: number;
  tz: number;
  centre: [number, number, number];
  rayon: number;
  lods: MaillageLodTuile[];
}

// ─── Décodeur et encodeur PNG niveaux de gris 8/16 bits (sans dépendance externe) ───

function paeth(gauche: number, haut: number, diag: number): number {
  const p = gauche + haut - diag;
  const dg = Math.abs(p - gauche);
  const dh = Math.abs(p - haut);
  const dd = Math.abs(p - diag);
  return dg <= dh && dg <= dd ? gauche : dh <= dd ? haut : diag;
}

/**
 * Décode une image PNG en niveaux de gris (8 ou 16 bits, typeCouleur 0 ou 4) sans dépendance externe.
 * Refuse explicitement les images en couleur (RGB, RGBA, palette), entrelacées, ou de moins de 2×2 pixels.
 */
export function decoderPngGris(octets: Uint8Array, fichier: string): ImageGrise {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (octets.byteLength < 33 || sig.some((v, i) => octets[i] !== v)) {
    throw new Error(`« ${fichier} » n’est pas une image PNG valide.`);
  }
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  let pos = 8;
  let largeur = 0;
  let hauteur = 0;
  let profondeur = 0;
  let typeCouleur = -1;
  const idats: Uint8Array[] = [];

  while (pos + 12 <= octets.byteLength) {
    const longueur = vue.getUint32(pos, false);
    const nom = String.fromCharCode(octets[pos + 4]!, octets[pos + 5]!, octets[pos + 6]!, octets[pos + 7]!);
    const debut = pos + 8;
    const fin = debut + longueur;
    if (fin + 4 > octets.byteLength) break;
    if (nom === 'IHDR') {
      if (longueur < 13) throw new Error(`« ${fichier} » : en-tête IHDR PNG invalide.`);
      largeur = vue.getUint32(debut, false);
      hauteur = vue.getUint32(debut + 4, false);
      profondeur = octets[debut + 8]!;
      typeCouleur = octets[debut + 9]!;
      const compression = octets[debut + 10]!;
      const methodeFiltre = octets[debut + 11]!;
      const entrelace = octets[debut + 12]!;
      if (compression !== 0 || methodeFiltre !== 0) {
        throw new Error(`« ${fichier} » : méthode de compression ou de filtre PNG non standard.`);
      }
      if (entrelace !== 0) {
        throw new Error(`« ${fichier} » : les PNG entrelacés (Adam7) ne sont pas pris en charge pour un terrain ; enregistrez sans entrelacement.`);
      }
    } else if (nom === 'IDAT') {
      idats.push(octets.subarray(debut, fin));
    } else if (nom === 'IEND') {
      break;
    }
    pos = fin + 4;
  }

  if (typeCouleur < 0 || idats.length === 0) {
    throw new Error(`« ${fichier} » : image PNG incomplète.`);
  }
  if (largeur < 2 || hauteur < 2) {
    throw new Error(`« ${fichier} » fait ${largeur}×${hauteur} pixels : une image d’altitudes mesure au moins 2×2 pixels.`);
  }
  if (largeur > 4096 || hauteur > 4096) {
    throw new Error(`« ${fichier} » fait ${largeur}×${hauteur} pixels : maximum 4096×4096 pixels pour un terrain.`);
  }
  if (typeCouleur !== 0 && typeCouleur !== 4) {
    const nature = typeCouleur === 2 ? 'RVB en couleur' : typeCouleur === 6 ? 'RVBA en couleur' : typeCouleur === 3 ? 'à palette indexée' : `de type ${typeCouleur}`;
    throw new Error(`« ${fichier} » est une image ${nature} : un terrain demande un PNG en niveaux de gris (8 ou 16 bits).`);
  }
  if (profondeur !== 8 && profondeur !== 16) {
    throw new Error(`« ${fichier} » : profondeur PNG ${profondeur} bits non prise en charge pour un terrain (utilisez 8 ou 16 bits en niveaux de gris).`);
  }

  const totalIdat = idats.reduce((s, c) => s + c.byteLength, 0);
  const compresse = new Uint8Array(totalIdat);
  let off = 0;
  for (const c of idats) {
    compresse.set(c, off);
    off += c.byteLength;
  }
  const canaux = typeCouleur === 0 ? 1 : 2; // gris seul ou gris + alpha (on lit le canal gris)
  const octetsParCanal = profondeur / 8;
  const bpp = canaux * octetsParCanal;
  const stride = largeur * bpp;
  // Jamais plus que l'image n'en demande : une bombe de décompression est refusée avant de remplir la mémoire.
  let brut: Buffer;
  try {
    brut = inflateSync(compresse, { maxOutputLength: hauteur * (1 + stride) });
  } catch (erreur) {
    if ((erreur as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE') {
      throw new Error(`« ${fichier} » : les données PNG décompressées dépassent la taille de l’image (${hauteur * (1 + stride)} octets).`);
    }
    throw new Error(`« ${fichier} » : les données compressées PNG sont corrompues.`);
  }
  if (brut.byteLength < hauteur * (1 + stride)) {
    throw new Error(`« ${fichier} » : données PNG tronquées.`);
  }

  const decomp = new Uint8Array(hauteur * stride);
  for (let y = 0; y < hauteur; y++) {
    const filtre = brut[y * (1 + stride)]!;
    if (filtre > 4) throw new Error(`« ${fichier} » : filtre PNG inconnu (${filtre}) à la ligne ${y + 1}.`);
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

  const hauteurs = new Float32Array(largeur * hauteur);
  if (profondeur === 16) {
    for (let y = 0; y < hauteur; y++) {
      for (let x = 0; x < largeur; x++) {
        const b = y * stride + x * bpp;
        const v16 = (decomp[b]! << 8) | decomp[b + 1]!;
        hauteurs[y * largeur + x] = v16 / 65535;
      }
    }
  } else {
    for (let y = 0; y < hauteur; y++) {
      for (let x = 0; x < largeur; x++) {
        const b = y * stride + x * bpp;
        hauteurs[y * largeur + x] = decomp[b]! / 255;
      }
    }
  }
  return { largeur, hauteur, profondeur: profondeur as 8 | 16, hauteurs };
}

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function blocPng(nom: string, contenu: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + contenu.length);
  const v = new DataView(out.buffer);
  v.setUint32(0, contenu.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = nom.charCodeAt(i);
  out.set(contenu, 8);
  v.setUint32(8 + contenu.length, crc32(out.subarray(4, 8 + contenu.length)), false);
  return out;
}

/** Encode des valeurs [0..1] en PNG niveaux de gris (8 ou 16 bits, filtre Sub pour compacité). */
export function encoderPngGris(largeur: number, hauteur: number, valeurs: ArrayLike<number>, profondeur: 8 | 16 = 16): Uint8Array {
  const ihdr = new Uint8Array(13);
  const vi = new DataView(ihdr.buffer);
  vi.setUint32(0, largeur, false);
  vi.setUint32(4, hauteur, false);
  ihdr[8] = profondeur;
  ihdr[9] = 0; // niveaux de gris
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const bpp = profondeur / 8;
  const stride = largeur * bpp;
  const brut = new Uint8Array(hauteur * (1 + stride));
  for (let y = 0; y < hauteur; y++) {
    brut[y * (1 + stride)] = 0; // filtre None
    for (let x = 0; x < largeur; x++) {
      const v = Math.max(0, Math.min(1, valeurs[y * largeur + x] ?? 0));
      const dst = y * (1 + stride) + 1 + x * bpp;
      if (profondeur === 16) {
        const u16 = Math.round(v * 65535);
        brut[dst] = (u16 >> 8) & 255;
        brut[dst + 1] = u16 & 255;
      } else {
        brut[dst] = Math.round(v * 255);
      }
    }
  }
  const morceaux = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    blocPng('IHDR', ihdr),
    blocPng('IDAT', new Uint8Array(deflateSync(brut))),
    blocPng('IEND', new Uint8Array(0)),
  ];
  const total = morceaux.reduce((s, m) => s + m.byteLength, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const m of morceaux) {
    out.set(m, off);
    off += m.byteLength;
  }
  return out;
}

// ─── Calcul des normales et format binaire .hterr ───

/** Précalcule les normales unitaires (nx, ny, nz) de la grille pour des dimensions monde données. */
export function calculerNormalesTerrain(
  colonnes: number,
  lignes: number,
  hauteurs: Float32Array,
  largeur: number,
  profondeur: number,
  hauteur: number,
): Float32Array {
  const normales = new Float32Array(colonnes * lignes * 3);
  const pasX = largeur / Math.max(1, colonnes - 1);
  const pasZ = profondeur / Math.max(1, lignes - 1);
  const hAt = (ix: number, iz: number) => hauteurs[iz * colonnes + ix]! * hauteur;
  for (let iz = 0; iz < lignes; iz++) {
    const zH = Math.max(0, iz - 1);
    const zB = Math.min(lignes - 1, iz + 1);
    const dz = Math.max(1e-6, (zB - zH) * pasZ);
    for (let ix = 0; ix < colonnes; ix++) {
      const xG = Math.max(0, ix - 1);
      const xD = Math.min(colonnes - 1, ix + 1);
      const dx = Math.max(1e-6, (xD - xG) * pasX);
      const dhdx = (hAt(xD, iz) - hAt(xG, iz)) / dx;
      const dhdz = (hAt(ix, zB) - hAt(ix, zH)) / dz;
      const nx = -dhdx;
      const ny = 1;
      const nz = -dhdz;
      const len = Math.hypot(nx, ny, nz) || 1;
      const off = (iz * colonnes + ix) * 3;
      normales[off] = nx / len;
      normales[off + 1] = ny / len;
      normales[off + 2] = nz / len;
    }
  }
  return normales;
}

/** Convertit une image d'altitudes PNG (8 ou 16 bits, niveaux de gris) au format binaire .hterr. */
export function convertirTerrain(
  fichier: string,
  lire: (chemin: string) => Uint8Array | undefined,
  reglages: { largeur?: number; profondeur?: number; hauteur?: number; origine?: [number, number, number] } = {},
): TerrainConverti {
  const octets = lire(fichier);
  if (!octets) {
    throw new Error(`l’image d’altitudes du terrain « ${fichier} » est introuvable (elle est cherchée à côté du fichier Humalis).`);
  }
  const img = decoderPngGris(octets, fichier);
  const largeurDefaut = reglages.largeur && reglages.largeur > 0 ? reglages.largeur : 100;
  const profondeurDefaut = reglages.profondeur && reglages.profondeur > 0 ? reglages.profondeur : 100;
  const hauteurDefaut = reglages.hauteur && reglages.hauteur > 0 ? reglages.hauteur : 20;
  const origineDefaut: [number, number, number] = reglages.origine ?? [0, 0, 0];

  const normales = calculerNormalesTerrain(img.largeur, img.hauteur, img.hauteurs, largeurDefaut, profondeurDefaut, hauteurDefaut);

  const octetsHauteurs = new Uint8Array(img.hauteurs.buffer, img.hauteurs.byteOffset, img.hauteurs.byteLength);
  const octetsNormales = new Uint8Array(normales.buffer, normales.byteOffset, normales.byteLength);
  const debutHauteurs = 0;
  const debutNormales = octetsHauteurs.byteLength;
  const tailleDonnees = octetsHauteurs.byteLength + octetsNormales.byteLength;

  const description = {
    version: 1,
    colonnes: img.largeur,
    lignes: img.hauteur,
    profondeurSource: img.profondeur,
    largeurDefaut,
    profondeurDefaut,
    hauteurDefaut,
    origineDefaut,
    tailleTuile: TAILLE_TUILE_DEFAUT,
    hauteurs: [debutHauteurs, img.hauteurs.length],
    normales: [debutNormales, normales.length],
  };
  let texte = JSON.stringify(description);
  while (Buffer.byteLength(texte) % 4) texte += ' ';
  const json8 = new TextEncoder().encode(texte);
  const sortie = new Uint8Array(12 + json8.byteLength + tailleDonnees);
  const vue = new DataView(sortie.buffer);
  sortie.set([0x48, 0x54, 0x45, 0x52], 0); // « HTER »
  vue.setUint32(4, 1, true);
  vue.setUint32(8, json8.byteLength, true);
  sortie.set(json8, 12);
  sortie.set(octetsHauteurs, 12 + json8.byteLength + debutHauteurs);
  sortie.set(octetsNormales, 12 + json8.byteLength + debutNormales);

  return { octets: sortie, colonnes: img.largeur, lignes: img.hauteur, profondeurSource: img.profondeur };
}

/** Relit un fichier .hterr en mémoire (grille de hauteurs + normales précalculées). */
export function lireHterr(octets: Uint8Array, nom = 'terrain.hterr'): DonneesHterr {
  if (octets.byteLength < 12) throw new Error(`« ${nom} » n’est pas un terrain .hterr valide.`);
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  if (vue.getUint32(0, false) !== 0x48544552) {
    throw new Error(`« ${nom} » n’est pas un terrain converti par Humalis (signature HTER absente).`);
  }
  const longueurJson = vue.getUint32(8, true);
  if (longueurJson === 0 || longueurJson > octets.byteLength - 12) {
    throw new Error(`« ${nom} » : en-tête .hterr tronqué.`);
  }
  const debut = 12 + longueurJson;
  let json: {
    colonnes: number;
    lignes: number;
    profondeurSource: 8 | 16;
    largeurDefaut: number;
    profondeurDefaut: number;
    hauteurDefaut: number;
    origineDefaut: [number, number, number];
    tailleTuile: number;
    hauteurs: [number, number];
    normales: [number, number];
  };
  try {
    json = JSON.parse(new TextDecoder().decode(octets.subarray(12, debut)));
  } catch {
    throw new Error(`« ${nom} » : l’en-tête JSON du .hterr ne se lit pas.`);
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    throw new Error(`« ${nom} » : l’en-tête JSON du .hterr ne se lit pas.`);
  }
  if (!Number.isInteger(json.colonnes) || !Number.isInteger(json.lignes) ||
      json.colonnes < 2 || json.colonnes > 8192 || json.lignes < 2 || json.lignes > 8192) {
    throw new Error(`« ${nom} » : dimensions de terrain invalides (${String(json.colonnes)}×${String(json.lignes)}).`);
  }
  const lireF32 = (plage: unknown): Float32Array => {
    const [off, count] = Array.isArray(plage) ? plage : [];
    if (!Number.isSafeInteger(off) || !Number.isSafeInteger(count) || off < 0 || count < 0 ||
        off > octets.byteLength - debut || count * 4 > octets.byteLength - debut - off) {
      throw new Error(`« ${nom} » : une plage de valeurs du .hterr sort du fichier.`);
    }
    const out = new Float32Array(count);
    for (let i = 0; i < count; i++) out[i] = vue.getFloat32(debut + off + i * 4, true);
    return out;
  };
  const hauteurs = lireF32(json.hauteurs);
  const normales = lireF32(json.normales);
  if (hauteurs.length < json.colonnes * json.lignes || normales.length < json.colonnes * json.lignes * 3) {
    throw new Error(`« ${nom} » : grille de hauteurs ou normales du .hterr incomplète.`);
  }
  return {
    colonnes: json.colonnes,
    lignes: json.lignes,
    profondeurSource: json.profondeurSource,
    largeurDefaut: json.largeurDefaut,
    profondeurDefaut: json.profondeurDefaut,
    hauteurDefaut: json.hauteurDefaut,
    origineDefaut: Array.isArray(json.origineDefaut) && json.origineDefaut.length >= 3 ? json.origineDefaut : [0, 0, 0],
    tailleTuile: Math.min(512, Math.max(4, json.tailleTuile ?? TAILLE_TUILE_DEFAUT)),
    hauteurs,
    normales,
  };
}

// ─── Lecture bilinéaire identique sur toutes les plateformes ───

/**
 * Altitude exacte du terrain à la position monde (x, z), par interpolation bilinéaire.
 * Rend exactement 0 si (x, z) est hors du terrain.
 */
export function hauteurTerrain(donnees: DonneesHterr, p: PlacementTerrain, x: number, z: number): number {
  const { colonnes, lignes, hauteurs } = donnees;
  if (colonnes < 2 || lignes < 2 || p.largeur <= 0 || p.profondeur <= 0) return 0;
  const u = (x - (p.ox - p.largeur / 2)) / p.largeur;
  const v = (z - (p.oz - p.profondeur / 2)) / p.profondeur;
  if (u < 0 || u > 1 || v < 0 || v > 1) return 0;
  const fx = u * (colonnes - 1);
  const fz = v * (lignes - 1);
  const x0 = Math.min(colonnes - 1, Math.max(0, Math.floor(fx)));
  const z0 = Math.min(lignes - 1, Math.max(0, Math.floor(fz)));
  const x1 = Math.min(colonnes - 1, x0 + 1);
  const z1 = Math.min(lignes - 1, z0 + 1);
  const tx = fx - x0;
  const tz = fz - z0;
  const h00 = hauteurs[z0 * colonnes + x0]!;
  const h10 = hauteurs[z0 * colonnes + x1]!;
  const h01 = hauteurs[z1 * colonnes + x0]!;
  const h11 = hauteurs[z1 * colonnes + x1]!;
  const h0 = h00 + (h10 - h00) * tx;
  const h1 = h01 + (h11 - h01) * tx;
  return p.oy + (h0 + (h1 - h0) * tz) * p.hauteur;
}

// ─── Découpage en tuiles LOD avec jupes (sans fissures entre niveaux de détail) ───

/** Construit les tuiles multi-LOD d'un terrain avec jupes de bordure pour garantir l'absence de fissures. */
export function construireTuilesTerrain(donnees: DonneesHterr, p: PlacementTerrain): TuileTerrain[] {
  const { colonnes, lignes, hauteurs, normales } = donnees;
  const taille = Math.max(4, donnees.tailleTuile || TAILLE_TUILE_DEFAUT);
  const nbX = Math.max(1, Math.ceil((colonnes - 1) / taille));
  const nbZ = Math.max(1, Math.ceil((lignes - 1) / taille));
  const tuiles: TuileTerrain[] = [];

  // Re-normalisation si les dimensions diffèrent de celles précalculées dans .hterr.
  const sx = donnees.largeurDefaut / Math.max(1e-6, p.largeur);
  const sy = p.hauteur / Math.max(1e-6, donnees.hauteurDefaut);
  const sz = donnees.profondeurDefaut / Math.max(1e-6, p.profondeur);
  const normaleA = (ix: number, iz: number): [number, number, number] => {
    const off = (iz * colonnes + ix) * 3;
    const nx = normales[off]! * sx * sy;
    const ny = normales[off + 1]!;
    const nz = normales[off + 2]! * sz * sy;
    const len = Math.hypot(nx, ny, nz) || 1;
    return [nx / len, ny / len, nz / len];
  };

  for (let tz = 0; tz < nbZ; tz++) {
    const zDebut = tz * taille;
    const zFin = Math.min(lignes - 1, zDebut + taille);
    for (let tx = 0; tx < nbX; tx++) {
      const xDebut = tx * taille;
      const xFin = Math.min(colonnes - 1, xDebut + taille);
      const spanX = xFin - xDebut;
      const spanZ = zFin - zDebut;
      const pasPossibles = [1];
      if (spanX >= 2 && spanZ >= 2) pasPossibles.push(2);
      if (spanX >= 4 && spanZ >= 4) pasPossibles.push(4);

      // Profondeur de jupe : supérieure à tout écart vertical possible sur les frontières de la tuile.
      let hMin = Infinity;
      let hMax = -Infinity;
      for (let iz = zDebut; iz <= zFin; iz++) {
        for (let ix = xDebut; ix <= xFin; ix++) {
          const hy = p.oy + hauteurs[iz * colonnes + ix]! * p.hauteur;
          if (hy < hMin) hMin = hy;
          if (hy > hMax) hMax = hy;
        }
      }
      const profondeurJupe = Math.max(1.0, p.hauteur * 0.05, (hMax - hMin) * 0.5);

      const lods: MaillageLodTuile[] = pasPossibles.map((pas) => {
        const xs: number[] = [];
        for (let ix = xDebut; ix < xFin; ix += pas) xs.push(ix);
        xs.push(xFin);
        const zs: number[] = [];
        for (let iz = zDebut; iz < zFin; iz += pas) zs.push(iz);
        zs.push(zFin);

        const nxCount = xs.length;
        const nzCount = zs.length;
        const nbSurf = nxCount * nzCount;
        const pos: number[] = [];
        const norm: number[] = [];
        const uvs: number[] = [];
        const idx: number[] = [];

        const pousserSommet = (ix: number, iz: number, decalageY = 0) => {
          const u = ix / (colonnes - 1);
          const v = iz / (lignes - 1);
          const wx = p.ox - p.largeur / 2 + u * p.largeur;
          const wy = p.oy + hauteurs[iz * colonnes + ix]! * p.hauteur - decalageY;
          const wz = p.oz - p.profondeur / 2 + v * p.profondeur;
          const [nnx, nny, nnz] = normaleA(ix, iz);
          pos.push(wx, wy, wz);
          norm.push(nnx, nny, nnz);
          uvs.push(u, v);
        };

        for (let j = 0; j < nzCount; j++) {
          for (let i = 0; i < nxCount; i++) pousserSommet(xs[i]!, zs[j]!, 0);
        }
        for (let j = 0; j < nzCount - 1; j++) {
          for (let i = 0; i < nxCount - 1; i++) {
            const a = j * nxCount + i;
            const b = a + 1;
            const c = a + nxCount;
            const d = c + 1;
            idx.push(a, c, b, b, c, d);
          }
        }

        const nbIndicesSurface = idx.length;

        // Jupes sur les 4 bords de la tuile (élimine toute fissure entre tuiles de LOD différents).
        // Winding CCW orienté vers l'EXTÉRIEUR de la tuile pour préserver la normale de surface (devant == true).
        const ajouterJupe = (bord: { i: number; j: number }[]) => {
          const base = pos.length / 3;
          for (const pt of bord) pousserSommet(xs[pt.i]!, zs[pt.j]!, profondeurJupe);
          for (let k = 0; k < bord.length - 1; k++) {
            const s0 = bord[k]!.j * nxCount + bord[k]!.i;
            const s1 = bord[k + 1]!.j * nxCount + bord[k + 1]!.i;
            const j0 = base + k;
            const j1 = base + k + 1;
            idx.push(s0, s1, j0, s1, j1, j0);
          }
        };
        ajouterJupe(xs.map((_, i) => ({ i, j: 0 })));
        ajouterJupe(xs.map((_, i) => ({ i: nxCount - 1 - i, j: nzCount - 1 })));
        ajouterJupe(zs.map((_, j) => ({ i: 0, j: nzCount - 1 - j })));
        ajouterJupe(zs.map((_, j) => ({ i: nxCount - 1, j })));

        return {
          pas,
          positions: new Float32Array(pos),
          normales: new Float32Array(norm),
          uvs: new Float32Array(uvs),
          indices: new Uint32Array(idx),
          nbSommetsSurface: nbSurf,
          nbIndicesSurface,
          profondeurJupe,
        };
      });

      const cx = p.ox - p.largeur / 2 + ((xDebut + xFin) * 0.5 / (colonnes - 1)) * p.largeur;
      const cz = p.oz - p.profondeur / 2 + ((zDebut + zFin) * 0.5 / (lignes - 1)) * p.profondeur;
      const cy = (hMin + hMax) * 0.5;
      const demiX = ((xFin - xDebut) / (colonnes - 1)) * p.largeur * 0.5;
      const demiZ = ((zFin - zDebut) / (lignes - 1)) * p.profondeur * 0.5;
      const rayon = Math.hypot(demiX, (hMax - hMin) * 0.5, demiZ);
      tuiles.push({ tx, tz, centre: [cx, cy, cz], rayon, lods });
    }
  }
  return tuiles;
}

// ─── Chargement des terrains d'une application à la compilation ───

const nombreLiteral = (v: unknown): number | undefined =>
  v && typeof v === 'object' && (v as { type?: string }).type === 'nombre' && typeof (v as { valeur?: unknown }).valeur === 'number'
    ? (v as { valeur: number }).valeur
    : undefined;

/**
 * Lit les images d'altitudes nommées par « terrain "…" » dans le programme et les convertit en .hterr.
 * Rend les erreurs (vide si tout va bien) et les terrains convertis, à recopier avec les autres médias.
 */
export function chargerTerrains3d(
  application: Application,
  lire: (chemin: string) => Uint8Array | undefined,
  supplementaires: { fichier: string; ligne: number; largeur?: number; profondeur?: number; hauteur?: number; origine?: [number, number, number] }[] = [],
): { erreurs: { message: string; ligne: number }[]; medias: Map<string, InfoMedia> } {
  const erreurs: { message: string; ligne: number }[] = [];
  const medias = new Map<string, InfoMedia>();
  const terrains = new Map<string, { ligne: number; largeur?: number; profondeur?: number; hauteur?: number; origine?: [number, number, number] }>();

  const voir = (x: unknown, ligne: number): void => {
    if (Array.isArray(x)) {
      for (const e of x) voir(e, ligne);
      return;
    }
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    const ici = typeof o.ligne === 'number' ? o.ligne : ligne;
    if (o.type === 'forme' && o.genre === 'terrain' && typeof o.fichier === 'string' && !terrains.has(o.fichier)) {
      const ox = nombreLiteral(o.x) ?? 0;
      const oy = nombreLiteral(o.y) ?? 0;
      const oz = nombreLiteral(o.z) ?? 0;
      terrains.set(o.fichier, {
        ligne: ici,
        largeur: nombreLiteral(o.largeur),
        profondeur: nombreLiteral(o.profondeur),
        hauteur: nombreLiteral(o.hauteur),
        origine: [ox, oy, oz],
      });
    }
    for (const valeur of Object.values(o)) if (valeur && typeof valeur === 'object') voir(valeur, ici);
  };
  for (const e of [...application.ecrans, ...application.composants]) voir(e.vue, 0);
  for (const s of supplementaires) {
    if (!terrains.has(s.fichier)) terrains.set(s.fichier, { ligne: s.ligne, largeur: s.largeur, profondeur: s.profondeur, hauteur: s.hauteur, origine: s.origine });
  }

  for (const [fichier, infos] of terrains) {
    try {
      const t = convertirTerrain(fichier, lire, infos);
      medias.set(fichier, { octets: t.octets.byteLength, genre: 'terrain', largeur: t.colonnes, hauteur: t.lignes, contenu: Buffer.from(t.octets).toString('base64') });
    } catch (e) {
      erreurs.push({ message: (e as Error).message, ligne: infos.ligne });
    }
  }
  return { erreurs, medias };
}
