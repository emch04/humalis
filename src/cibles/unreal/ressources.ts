/**
 * Ressources binaires générées à la compilation pour Unreal Engine 5.9 (Zone 8, étape U3) — zéro dépendance externe :
 * - `hlutVersLutPng256x16` : convertit une table d'étalonnage `.hlut` (issue de `.cube`) en bande LUT PNG 256×16
 *   (16 tranches bleues de 16×16 rouge/vert), le format exact attendu par `PostProcessSettings.color_grading_lut`.
 * - `hterrVersGlb` : convertit un terrain `.hterr` (issu de la carte d'altitudes PNG) en maillage binaire glTF 2.0
 *   (`.glb`, mètres Humalis +Y haut, normales et UV exacts) importable directement par Interchange + Nanite.
 */
import { deflateSync } from 'node:zlib';
import { lireHterr, type PlacementTerrain } from '../../ri/terrain.js';

// ─── CRC32 + encodeur PNG RGB8 minimal (sans dépendance externe) ──────────

const TABLE_CRC = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(octets: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < octets.length; i++) c = TABLE_CRC[(c ^ octets[i]!) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function blocPng(type: string, donnees: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + donnees.length);
  const vue = new DataView(out.buffer);
  vue.setUint32(0, donnees.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(donnees, 8);
  vue.setUint32(8 + donnees.length, crc32(out.subarray(4, 8 + donnees.length)), false);
  return out;
}

function encoderPngRgb8(largeur: number, hauteur: number, rgb: Uint8Array): Uint8Array {
  const stride = largeur * 3;
  const brut = new Uint8Array(hauteur * (1 + stride));
  for (let y = 0; y < hauteur; y++) {
    brut[y * (1 + stride)] = 0; // filtre None
    brut.set(rgb.subarray(y * stride, (y + 1) * stride), y * (1 + stride) + 1);
  }
  const idat = Uint8Array.from(deflateSync(brut));
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, largeur, false);
  v.setUint32(4, hauteur, false);
  ihdr[8] = 8; // 8 bits par canal
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const bIhdr = blocPng('IHDR', ihdr);
  const bIdat = blocPng('IDAT', idat);
  const bIend = blocPng('IEND', new Uint8Array(0));
  const total = new Uint8Array(sig.length + bIhdr.length + bIdat.length + bIend.length);
  let off = 0;
  for (const part of [sig, bIhdr, bIdat, bIend]) {
    total.set(part, off);
    off += part.length;
  }
  return total;
}

/**
 * Convertit un fichier binaire `.hlut` (HLUT v1 : taille N, N³ texels RGBA8, rouge le plus rapide) en image PNG
 * 256×16 RGB8 (16 tranches bleues de 16×16 rouge/vert) utilisable directement comme `ColorGradingLUT` dans Unreal.
 */
export function hlutVersLutPng256x16(octetsHlut: Uint8Array): Uint8Array {
  if (
    octetsHlut.byteLength < 12 ||
    octetsHlut[0] !== 0x48 ||
    octetsHlut[1] !== 0x4c ||
    octetsHlut[2] !== 0x55 ||
    octetsHlut[3] !== 0x54
  ) {
    throw new Error('fichier .hlut invalide pour la conversion LUT Unreal.');
  }
  const vue = new DataView(octetsHlut.buffer, octetsHlut.byteOffset, octetsHlut.byteLength);
  const n = vue.getUint32(8, true);
  if (n < 2 || n > 65 || octetsHlut.byteLength < 12 + n * n * n * 4) {
    throw new Error(`taille de table .hlut invalide (${n}).`);
  }

  const lireTexel = (ir: number, ig: number, ib: number, c: number): number => {
    const idx = (ib * n * n + ig * n + ir) * 4 + 12 + c;
    return octetsHlut[idx]! / 255;
  };

  const echantillonner = (r: number, g: number, b: number): [number, number, number] => {
    const fr = r * (n - 1);
    const fg = g * (n - 1);
    const fb = b * (n - 1);
    const r0 = Math.floor(fr);
    const g0 = Math.floor(fg);
    const b0 = Math.floor(fb);
    const r1 = Math.min(n - 1, r0 + 1);
    const g1 = Math.min(n - 1, g0 + 1);
    const b1 = Math.min(n - 1, b0 + 1);
    const tr = fr - r0;
    const tg = fg - g0;
    const tb = fb - b0;
    const out: [number, number, number] = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      const c000 = lireTexel(r0, g0, b0, c);
      const c100 = lireTexel(r1, g0, b0, c);
      const c010 = lireTexel(r0, g1, b0, c);
      const c110 = lireTexel(r1, g1, b0, c);
      const c001 = lireTexel(r0, g0, b1, c);
      const c101 = lireTexel(r1, g0, b1, c);
      const c011 = lireTexel(r0, g1, b1, c);
      const c111 = lireTexel(r1, g1, b1, c);
      const c00 = c000 * (1 - tr) + c100 * tr;
      const c10 = c010 * (1 - tr) + c110 * tr;
      const c01 = c001 * (1 - tr) + c101 * tr;
      const c11 = c011 * (1 - tr) + c111 * tr;
      const c0 = c00 * (1 - tg) + c10 * tg;
      const c1 = c01 * (1 - tg) + c11 * tg;
      out[c] = c0 * (1 - tb) + c1 * tb;
    }
    return out;
  };

  const largeur = 256;
  const hauteur = 16;
  const rgb = new Uint8Array(largeur * hauteur * 3);
  for (let ib = 0; ib < 16; ib++) {
    const b = ib / 15;
    for (let ig = 0; ig < 16; ig++) {
      const g = ig / 15;
      for (let ir = 0; ir < 16; ir++) {
        const r = ir / 15;
        const [or, og, ob] = echantillonner(r, g, b);
        const x = ib * 16 + ir;
        const y = ig;
        const p = (y * largeur + x) * 3;
        rgb[p] = Math.round(Math.max(0, Math.min(1, or)) * 255);
        rgb[p + 1] = Math.round(Math.max(0, Math.min(1, og)) * 255);
        rgb[p + 2] = Math.round(Math.max(0, Math.min(1, ob)) * 255);
      }
    }
  }
  return encoderPngRgb8(largeur, hauteur, rgb);
}

// ─── Génération d'un maillage glTF 2.0 (.glb) depuis un terrain .hterr ────

/**
 * Construit un fichier glTF 2.0 binaire (`.glb`) représentant exactement le terrain `.hterr` dans le repère Humalis
 * (mètres, +Y vers le haut, origine centrée sur `(0, 0, 0)` du maillage afin que l'acteur UE soit placé à `placement`).
 */
export function hterrVersGlb(octetsHterr: Uint8Array, placement: PlacementTerrain, maxCote = 129): Uint8Array {
  const donnees = lireHterr(octetsHterr);
  const nx = Math.min(donnees.colonnes, Math.max(2, maxCote));
  const nz = Math.min(donnees.lignes, Math.max(2, maxCote));
  const nbSommets = nx * nz;
  const nbTriangles = (nx - 1) * (nz - 1) * 2;

  const positions = new Float32Array(nbSommets * 3);
  const normales = new Float32Array(nbSommets * 3);
  const uvs = new Float32Array(nbSommets * 2);
  const indices = new Uint32Array(nbTriangles * 3);

  const minP: [number, number, number] = [Infinity, Infinity, Infinity];
  const maxP: [number, number, number] = [-Infinity, -Infinity, -Infinity];

  const lireH = (u: number, v: number): number => {
    const gx = Math.max(0, Math.min(donnees.colonnes - 1, u * (donnees.colonnes - 1)));
    const gz = Math.max(0, Math.min(donnees.lignes - 1, v * (donnees.lignes - 1)));
    const x0 = Math.floor(gx);
    const z0 = Math.floor(gz);
    const x1 = Math.min(donnees.colonnes - 1, x0 + 1);
    const z1 = Math.min(donnees.lignes - 1, z0 + 1);
    const tx = gx - x0;
    const tz = gz - z0;
    const h00 = donnees.hauteurs[z0 * donnees.colonnes + x0]!;
    const h10 = donnees.hauteurs[z0 * donnees.colonnes + x1]!;
    const h01 = donnees.hauteurs[z1 * donnees.colonnes + x0]!;
    const h11 = donnees.hauteurs[z1 * donnees.colonnes + x1]!;
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  };

  for (let iz = 0; iz < nz; iz++) {
    const v = iz / (nz - 1);
    const z = (v - 0.5) * placement.profondeur;
    for (let ix = 0; ix < nx; ix++) {
      const u = ix / (nx - 1);
      const x = (u - 0.5) * placement.largeur;
      const y = lireH(u, v) * placement.hauteur;
      const idx = iz * nx + ix;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
      if (x < minP[0]) minP[0] = x;
      if (y < minP[1]) minP[1] = y;
      if (z < minP[2]) minP[2] = z;
      if (x > maxP[0]) maxP[0] = x;
      if (y > maxP[1]) maxP[1] = y;
      if (z > maxP[2]) maxP[2] = z;
    }
  }

  // Normales exactes par différences centrales sur la grille produite
  const dxPas = placement.largeur / (nx - 1);
  const dzPas = placement.profondeur / (nz - 1);
  for (let iz = 0; iz < nz; iz++) {
    const zm = Math.max(0, iz - 1);
    const zp = Math.min(nz - 1, iz + 1);
    const spanZ = Math.max(1e-6, (zp - zm) * dzPas);
    for (let ix = 0; ix < nx; ix++) {
      const xm = Math.max(0, ix - 1);
      const xp = Math.min(nx - 1, ix + 1);
      const spanX = Math.max(1e-6, (xp - xm) * dxPas);
      const hx = (positions[(iz * nx + xp) * 3 + 1]! - positions[(iz * nx + xm) * 3 + 1]!) / spanX;
      const hz = (positions[(zp * nx + ix) * 3 + 1]! - positions[(zm * nx + ix) * 3 + 1]!) / spanZ;
      const len = Math.hypot(-hx, 1, -hz) || 1;
      const idx = iz * nx + ix;
      normales[idx * 3] = -hx / len;
      normales[idx * 3 + 1] = 1 / len;
      normales[idx * 3 + 2] = -hz / len;
    }
  }

  // Triangles (enroulement anti-horaire vu d'en haut : normale +Y)
  let ptr = 0;
  for (let iz = 0; iz < nz - 1; iz++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      const i00 = iz * nx + ix;
      const i10 = i00 + 1;
      const i01 = i00 + nx;
      const i11 = i01 + 1;
      indices[ptr++] = i00;
      indices[ptr++] = i01;
      indices[ptr++] = i10;
      indices[ptr++] = i10;
      indices[ptr++] = i01;
      indices[ptr++] = i11;
    }
  }

  const posBytes = new Uint8Array(positions.buffer);
  const normBytes = new Uint8Array(normales.buffer);
  const uvBytes = new Uint8Array(uvs.buffer);
  const idxBytes = new Uint8Array(indices.buffer);

  const offPos = 0;
  const offNorm = offPos + posBytes.byteLength;
  const offUv = offNorm + normBytes.byteLength;
  const offIdx = offUv + uvBytes.byteLength;
  const binLen = offIdx + idxBytes.byteLength;
  const binPad = (4 - (binLen % 4)) % 4;
  const binTotal = binLen + binPad;

  const gltf = {
    asset: { version: '2.0', generator: 'Humalis Unreal Terrain' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'TerrainHumalis' }],
    meshes: [
      {
        name: 'TerrainHumalis',
        primitives: [
          {
            attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
            indices: 3,
          },
        ],
      },
    ],
    buffers: [{ byteLength: binLen }],
    bufferViews: [
      { buffer: 0, byteOffset: offPos, byteLength: posBytes.byteLength, target: 34962 },
      { buffer: 0, byteOffset: offNorm, byteLength: normBytes.byteLength, target: 34962 },
      { buffer: 0, byteOffset: offUv, byteLength: uvBytes.byteLength, target: 34962 },
      { buffer: 0, byteOffset: offIdx, byteLength: idxBytes.byteLength, target: 34963 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: nbSommets, type: 'VEC3', min: minP, max: maxP },
      { bufferView: 1, componentType: 5126, count: nbSommets, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: nbSommets, type: 'VEC2' },
      { bufferView: 3, componentType: 5125, count: indices.length, type: 'SCALAR' },
    ],
  };

  const jsonBrut = new TextEncoder().encode(JSON.stringify(gltf));
  const jsonPad = (4 - (jsonBrut.byteLength % 4)) % 4;
  const jsonTotal = jsonBrut.byteLength + jsonPad;

  const tailleTotale = 12 + 8 + jsonTotal + 8 + binTotal;
  const sortie = new Uint8Array(tailleTotale);
  const vue = new DataView(sortie.buffer);

  // En-tête GLB
  sortie.set([0x67, 0x6c, 0x54, 0x46], 0); // "glTF"
  vue.setUint32(4, 2, true);
  vue.setUint32(8, tailleTotale, true);

  // Chunk JSON
  vue.setUint32(12, jsonTotal, true);
  vue.setUint32(16, 0x4e4f534a, true); // "JSON"
  sortie.set(jsonBrut, 20);
  for (let i = 0; i < jsonPad; i++) sortie[20 + jsonBrut.byteLength + i] = 0x20;

  // Chunk BIN
  const debutBin = 20 + jsonTotal;
  vue.setUint32(debutBin, binTotal, true);
  vue.setUint32(debutBin + 4, 0x004e4942, true); // "BIN\0"
  const offData = debutBin + 8;
  sortie.set(posBytes, offData + offPos);
  sortie.set(normBytes, offData + offNorm);
  sortie.set(uvBytes, offData + offUv);
  sortie.set(idxBytes, offData + offIdx);

  return sortie;
}
