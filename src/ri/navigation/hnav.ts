/**
 * Le format des cartes navigables (`.hnav`, niveau 5F des jeux) : tout en binaire petit-boutiste, pour que chaque
 * plateforme le relise en quelques lignes (JavaScript, Swift, Kotlin, C#) :
 *
 *   [0..3]   magique ASCII « HNAV »
 *   [4..7]   version uint32 (1)
 *   [8..11]  nombre de tuiles uint32
 *   [12..15] taille d'une cellule (m) float32
 *   [16..19] hauteur du marcheur (m) float32
 *   [20..23] rayon du marcheur (m) float32
 *   [24..27] hauteur de marche (m) float32
 *   [28..31] taille d'une tuile (m) float32
 *   puis, pour chaque tuile :
 *     tx int32, tz int32, nombre de sommets uint32, nombre de polygones uint32,
 *     sommets (x, y, z en mètres, float32),
 *     polygones (6 sommets puis 6 voisins par polygone, uint16 ; 0xffff : aucun ; 0x8000 | côté : bord de la tuile,
 *     côté 0 : −x, 1 : +z, 2 : +x, 3 : −z), complétés d'un uint16 nul si leur nombre de valeurs est impair.
 *
 * Module pur (sans `node:*`).
 */

export const MAGIC_HNAV = 'HNAV';
export const VERSION_HNAV = 1;

export interface TuileNav {
  tx: number;
  tz: number;
  sommets: Float32Array;
  /** 12 valeurs par polygone. */
  polygones: Uint16Array;
}

export interface CarteNav {
  cs: number;
  hauteur: number;
  rayon: number;
  montee: number;
  tailleTuile: number;
  tuiles: TuileNav[];
}

/** Écrit une carte navigable en `.hnav`. */
export function ecrireHnav(carte: CarteNav): Uint8Array {
  let taille = 32;
  for (const t of carte.tuiles) taille += 16 + t.sommets.length * 4 + Math.ceil(t.polygones.length / 2) * 4;
  const octets = new Uint8Array(taille);
  const vue = new DataView(octets.buffer);
  octets.set([0x48, 0x4e, 0x41, 0x56], 0);
  vue.setUint32(4, VERSION_HNAV, true);
  vue.setUint32(8, carte.tuiles.length, true);
  vue.setFloat32(12, carte.cs, true);
  vue.setFloat32(16, carte.hauteur, true);
  vue.setFloat32(20, carte.rayon, true);
  vue.setFloat32(24, carte.montee, true);
  vue.setFloat32(28, carte.tailleTuile, true);
  let o = 32;
  for (const t of carte.tuiles) {
    vue.setInt32(o, t.tx, true);
    vue.setInt32(o + 4, t.tz, true);
    vue.setUint32(o + 8, t.sommets.length / 3, true);
    vue.setUint32(o + 12, t.polygones.length / 12, true);
    o += 16;
    for (const v of t.sommets) { vue.setFloat32(o, v, true); o += 4; }
    for (const p of t.polygones) { vue.setUint16(o, p, true); o += 2; }
    if (t.polygones.length % 2) o += 2;
  }
  return octets;
}

/** Relit un `.hnav`. */
export function lireHnav(octets: Uint8Array, nom = 'carte.hnav'): CarteNav {
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  if (octets.byteLength < 32 || vue.getUint32(0, false) !== 0x484e4156) throw new Error(`« ${nom} » n’est pas une carte navigable produite par Humalis (signature HNAV absente).`);
  if (vue.getUint32(4, true) !== VERSION_HNAV) throw new Error(`« ${nom} » : version de carte navigable inconnue.`);
  const n = vue.getUint32(8, true);
  const carte: CarteNav = {
    cs: vue.getFloat32(12, true),
    hauteur: vue.getFloat32(16, true),
    rayon: vue.getFloat32(20, true),
    montee: vue.getFloat32(24, true),
    tailleTuile: vue.getFloat32(28, true),
    tuiles: [],
  };
  let o = 32;
  for (let i = 0; i < n; i++) {
    if (o + 16 > octets.byteLength) throw new Error(`« ${nom} » : carte navigable tronquée.`);
    const tx = vue.getInt32(o, true), tz = vue.getInt32(o + 4, true);
    const ns = vue.getUint32(o + 8, true), np = vue.getUint32(o + 12, true);
    o += 16;
    if (o + ns * 12 + np * 24 > octets.byteLength) throw new Error(`« ${nom} » : carte navigable tronquée.`);
    const sommets = new Float32Array(ns * 3);
    for (let k = 0; k < ns * 3; k++) { sommets[k] = vue.getFloat32(o, true); o += 4; }
    const polygones = new Uint16Array(np * 12);
    for (let k = 0; k < np * 12; k++) { polygones[k] = vue.getUint16(o, true); o += 2; }
    if ((np * 12) % 2) o += 2;
    carte.tuiles.push({ tx, tz, sommets, polygones });
  }
  return carte;
}
