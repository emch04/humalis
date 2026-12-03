/**
 * Le fichier de la lumière indirecte cuite (.hlum, palier R3, phrase 67), sur le modèle de .hmod, .hciel, .hterr :
 *
 *   [0..3]   magique ASCII « HLUM »
 *   [4..7]   version uint32 petit-boutiste (1)
 *   [8..11]  longueur du JSON (multiple de 4, complété d'espaces)
 *   [12..]   JSON : { version, origine, pas, n, heures: number[], sondes }
 *   puis, pour chaque heure, ses sondes : 12 demi-flottants par sonde (a, bx, by, bz en rouge, vert, bleu : la
 *   lumière reçue, divisée par π, vaut max(0, a + b·n)), soit 24 octets ;
 *   puis, une fois, 4 octets par sonde : part de ciel (0 à 255), vie (0 ou 255), 0, 0 ;
 *   puis, seulement pour « qui suit le soleil » (R3d, la clé `suit` du JSON) : l'arbre de boîtes (32 octets par nœud,
 *   la disposition de bvh.ts, lue telle quelle par la carte graphique), les triangles rangés (9 flottants chacun) et
 *   leur matière (6 flottants chacun : couleur, lueur). Le JSON porte aussi l'échelle du ciel de chaque heure (24
 *   nombres : le ciel physique mis à l'échelle de l'ambiance de cette heure, comme à la cuisson) et les lumières
 *   ponctuelles fixes.
 *
 * Les demi-flottants se chargent tels quels dans une texture 3D RGBA16F (WebGL 2, OpenGL ES 3.0, Metal, Direct3D 11).
 * Une heure du ciel qui change est cuite toutes les deux heures (choix C1) ; l'affichage mêle les deux plus proches.
 *
 * Module pur.
 */
import type { Grille } from './cuisson.js';

export const MAGIC_HLUM = 'HLUM';
/** Le nom de la lumière cuite d'une scène (« scene-patio.hlum »). */
export const nomLumiereScene = (idScene: string): string => `${idScene}.hlum`;
export const VERSION_HLUM = 1;
/** Les heures cuites quand l'heure du ciel change pendant la partie (choix C1). */
export const HEURES_CUITES: readonly number[] = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];

export interface HeureCuite {
  heure: number;
  sh: Float32Array;
}

/** La géométrie à recalculer sur la carte graphique (« qui suit le soleil »), au plus 65 536 triangles. */
export interface SuitHlum {
  /** L'arbre de boîtes, 32 octets par nœud (bvh.ts). */
  noeuds: ArrayBuffer;
  /** Les triangles rangés dans l'ordre de l'arbre, 9 nombres chacun. */
  triangles: Float32Array;
  /** Couleur et lueur de chaque triangle rangé, 6 nombres chacun. */
  matieres: Float32Array;
  /** L'échelle du ciel physique de chaque heure, de 0 h à 23 h. */
  echelles: number[];
  /** Les lumières ponctuelles fixes : place, portée, couleur × intensité. */
  ponctuelles: { x: number; y: number; z: number; portee: number; couleur: number[] }[];
}

/** Au-delà, la géométrie ne part pas sur la carte : la lumière suit le soleil par les heures cuites (choix C2). */
export const TRIANGLES_SUIT_MAX = 65536;

export interface DonneesHlum {
  grille: Grille;
  /** Une seule heure (NaN quand la scène n'a pas de ciel à heure), ou les douze heures cuites. */
  heures: HeureCuite[];
  ciel: Float32Array;
  vie: Uint8Array;
  /** Seulement pour « qui suit le soleil ». */
  suit?: SuitHlum;
}

const tampon = new DataView(new ArrayBuffer(4));
/** Un nombre en demi-flottant (IEEE 754, arrondi au plus proche). */
export function versDemi(v: number): number {
  tampon.setFloat32(0, v);
  const x = tampon.getUint32(0);
  const signe = (x >>> 16) & 0x8000;
  let e = ((x >>> 23) & 0xff) - 127 + 15;
  let m = x & 0x7fffff;
  if (((x >>> 23) & 0xff) === 0xff) return signe | 0x7c00 | (m ? 0x200 : 0);
  if (e >= 0x1f) return signe | 0x7c00;
  if (e <= 0) {
    if (e < -10) return signe;
    m = (m | 0x800000) >> (1 - e);
    return signe | ((m + 0x1000) >> 13);
  }
  const demi = signe | (e << 10) | (m >> 13);
  return m & 0x1000 ? demi + 1 : demi;
}

/** Un demi-flottant en nombre. */
export function depuisDemi(h: number): number {
  const s = h & 0x8000 ? -1 : 1;
  const e = (h >> 10) & 0x1f;
  const m = h & 0x3ff;
  if (e === 0) return s * m * 2 ** -24;
  if (e === 0x1f) return m ? NaN : s * Infinity;
  return s * (1 + m / 1024) * 2 ** (e - 15);
}

export function ecrireHlum(d: DonneesHlum): Uint8Array {
  const sondes = d.grille.n[0] * d.grille.n[1] * d.grille.n[2];
  const suit = d.suit ? { noeuds: d.suit.noeuds.byteLength / 32, triangles: d.suit.triangles.length / 9, echelles: d.suit.echelles, ponctuelles: d.suit.ponctuelles } : undefined;
  const json = JSON.stringify({ version: VERSION_HLUM, origine: d.grille.origine, pas: d.grille.pas, n: d.grille.n, heures: d.heures.map((h) => (Number.isFinite(h.heure) ? h.heure : null)), sondes, ...(suit ? { suit } : {}) });
  let texte = new TextEncoder().encode(json);
  const longueur = Math.ceil(texte.length / 4) * 4;
  if (longueur !== texte.length) {
    const c = new Uint8Array(longueur).fill(0x20);
    c.set(texte);
    texte = c;
  }
  const geometrie = d.suit ? d.suit.noeuds.byteLength + d.suit.triangles.byteLength + d.suit.matieres.byteLength : 0;
  const octets = new Uint8Array(12 + longueur + d.heures.length * sondes * 24 + sondes * 4 + geometrie);
  const vue = new DataView(octets.buffer);
  for (let i = 0; i < 4; i++) octets[i] = MAGIC_HLUM.charCodeAt(i);
  vue.setUint32(4, VERSION_HLUM, true);
  vue.setUint32(8, longueur, true);
  octets.set(texte, 12);
  let o = 12 + longueur;
  for (const h of d.heures) {
    for (let i = 0; i < sondes * 12; i++, o += 2) vue.setUint16(o, versDemi(h.sh[i] ?? 0), true);
  }
  for (let s = 0; s < sondes; s++, o += 4) {
    octets[o] = Math.round(Math.min(1, Math.max(0, d.ciel[s] ?? 0)) * 255);
    octets[o + 1] = d.vie[s] ? 255 : 0;
  }
  if (d.suit) {
    octets.set(new Uint8Array(d.suit.noeuds), o);
    o += d.suit.noeuds.byteLength;
    for (const f of [d.suit.triangles, d.suit.matieres]) {
      for (let i = 0; i < f.length; i++, o += 4) vue.setFloat32(o, f[i]!, true);
    }
  }
  return octets;
}

export function lireHlum(octets: Uint8Array, nom = 'lumiere.hlum'): DonneesHlum {
  if (octets.byteLength < 12 || String.fromCharCode(octets[0]!, octets[1]!, octets[2]!, octets[3]!) !== MAGIC_HLUM) {
    throw new Error(`« ${nom} » n’est pas une lumière indirecte cuite par Humalis.`);
  }
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  const version = vue.getUint32(4, true);
  if (version !== VERSION_HLUM) throw new Error(`« ${nom} » est une lumière indirecte de version ${version} : cette version de Humalis lit la version ${VERSION_HLUM}.`);
  const longueur = vue.getUint32(8, true);
  const j = JSON.parse(new TextDecoder().decode(octets.subarray(12, 12 + longueur))) as { origine: [number, number, number]; pas: number; n: [number, number, number]; heures: (number | null)[]; sondes: number; suit?: { noeuds: number; triangles: number; echelles: number[]; ponctuelles: SuitHlum['ponctuelles'] } };
  let o = 12 + longueur;
  const heures = j.heures.map((heure) => {
    const sh = new Float32Array(j.sondes * 12);
    for (let i = 0; i < sh.length; i++, o += 2) sh[i] = depuisDemi(vue.getUint16(o, true));
    return { heure: heure ?? NaN, sh };
  });
  const ciel = new Float32Array(j.sondes);
  const vie = new Uint8Array(j.sondes);
  for (let s = 0; s < j.sondes; s++, o += 4) {
    ciel[s] = octets[o]! / 255;
    vie[s] = octets[o + 1]! > 127 ? 1 : 0;
  }
  let suit: SuitHlum | undefined;
  if (j.suit) {
    const noeuds = octets.slice(o, o + j.suit.noeuds * 32).buffer;
    o += j.suit.noeuds * 32;
    const flottants = (n: number) => { const f = new Float32Array(n); for (let i = 0; i < n; i++, o += 4) f[i] = vue.getFloat32(o, true); return f; };
    const triangles = flottants(j.suit.triangles * 9);
    const matieres = flottants(j.suit.triangles * 6);
    suit = { noeuds, triangles, matieres, echelles: j.suit.echelles, ponctuelles: j.suit.ponctuelles };
  }
  return { grille: { origine: j.origine, pas: j.pas, n: j.n }, heures, ciel, vie, ...(suit ? { suit } : {}) };
}

/**
 * Les sondes d'une heure : la plus proche des heures cuites, ou le mélange des deux qui l'encadrent (le tour du
 * cadran compris : 23 h mêle 22 h et 0 h). Le même calcul est écrit dans chaque moteur.
 */
export function melangerHeures(heures: HeureCuite[], heure: number): Float32Array {
  if (heures.length === 1) return heures[0]!.sh;
  const h = ((heure % 24) + 24) % 24;
  const pas = 24 / heures.length;
  const i = Math.floor(h / pas) % heures.length;
  const t = (h - i * pas) / pas;
  const a = heures[i]!.sh;
  const b = heures[(i + 1) % heures.length]!.sh;
  if (t === 0) return a;
  const r = new Float32Array(a.length);
  for (let k = 0; k < a.length; k++) r[k] = a[k]! + (b[k]! - a[k]!) * t;
  return r;
}
