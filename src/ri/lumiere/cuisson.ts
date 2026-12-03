/**
 * La cuisson de la lumière indirecte (palier R3, phrase 67), à la compilation : une grille de sondes, chacune
 * mesurant la lumière qui lui arrive de toutes les directions (le ciel masqué par les murs et les toits, et la lumière
 * renvoyée par les surfaces), en plusieurs passages (un rebond de plus à chaque passage).
 *
 * Ce que garde une sonde : pour chaque couleur, quatre nombres (a, bx, by, bz) tels que la lumière reçue par une
 * surface de normale n, divisée par π, vaut max(0, a + b·n) — les harmoniques sphériques d'ordre 1, déjà convoluées
 * par le cosinus. Divisée par π, elle se multiplie directement par la couleur de la surface, comme l'ancienne lumière
 * d'ambiance (`uAmbiante * base`) qu'elle remplace. Pour un ciel uniforme de valeur L : a = L, b = 0.
 * En plus : la part de ciel visible (0 à 1, vers le haut) et la vie (0 : la sonde est dans un mur).
 *
 * Aucun hasard : les directions sont une spirale de Fibonacci, tournée pour chaque sonde par une suite fixe ; la
 * même entrée donne les mêmes nombres. Module pur.
 */
import { rayonCache, rayonProche, type Arbre } from './bvh.js';

export type Vec3 = [number, number, number];

/** La géométrie immobile : l'arbre, puis la couleur et la lueur de chaque triangle rangé (3 nombres chacun). */
export interface SceneCuisson {
  arbre: Arbre;
  albedo: Float32Array;
  lueur: Float32Array;
}

/** La lumière : le ciel (luminance par direction, déjà « divisée par π » comme les sondes), le soleil, les lumières. */
export interface LumieresCuisson {
  ciel: (dx: number, dy: number, dz: number) => Vec3 | number[];
  /** `direction` : là où va la lumière (vers le bas), comme dans la scène ; `couleur` : couleur × intensité. */
  soleil?: { direction: Vec3 | number[]; couleur: Vec3 | number[] };
  ponctuelles: { x: number; y: number; z: number; couleur: Vec3 | number[]; portee: number }[];
}

export interface Grille {
  origine: Vec3;
  pas: number;
  n: Vec3;
}

export interface ResultatCuisson {
  grille: Grille;
  /** 12 nombres par sonde : (a, bx, by, bz) en rouge, vert, bleu. */
  sh: Float32Array;
  /** La part de ciel visible vers le haut, de 0 à 1. */
  ciel: Float32Array;
  /** 1 : la sonde mesure ; 0 : elle est dans un mur (sa lumière vient de ses voisines). */
  vie: Uint8Array;
}

/** Le décalage le long de la normale, en part du pas, à la lecture d'une sonde (contre les fuites au pied des murs). */
export const DECALAGE_NORMALE = 0.3;
/** Au-delà de cette part de rayons qui touchent l'envers d'une face, la sonde est dans un mur. */
export const PART_ENVERS = 0.25;
export const SONDES_MAX = 16384;
export const SONDES_DEFAUT = 8192;
export const AXES_MAX: Vec3 = [32, 16, 32];
export const PAS_MIN = 0.5;

/** La grille qui couvre la boîte (agrandie d'un pas) : au plus 32 × 16 × 32 sondes et 8 192 en tout, pas ≥ 0,5 m. */
export function grilleAutomatique(boite: { min: number[]; max: number[] }, sondes = SONDES_DEFAUT): Grille {
  const taille = [0, 1, 2].map((k) => Math.max(0, boite.max[k]! - boite.min[k]!));
  let pas = PAS_MIN;
  const comptes = (p: number) => taille.map((t, k) => Math.min(AXES_MAX[k]!, Math.ceil(t / p) + 3)) as Vec3;
  const couvre = (p: number) => taille.every((t, k) => Math.ceil(t / p) + 3 <= AXES_MAX[k]!);
  // Le plus petit pas (par quarts de mètre au-dessus de 0,5) qui couvre la boîte avec assez peu de sondes.
  while (!couvre(pas) || comptes(pas).reduce((a, b) => a * b, 1) > sondes) pas = pas < 4 ? pas + 0.25 : pas * 1.25;
  const n = comptes(pas);
  const origine = [0, 1, 2].map((k) => (boite.min[k]! + boite.max[k]!) / 2 - ((n[k]! - 1) * pas) / 2) as Vec3;
  return { origine, pas, n };
}

/** La lumière (divisée par π) que reçoit une surface de normale n au point p, lue dans les sondes (filtrage linéaire). */
export function lireSonde(sh: Float32Array, g: Grille, px: number, py: number, pz: number, nx: number, ny: number, nz: number): Vec3 {
  const d = g.pas * DECALAGE_NORMALE;
  const q = [px + nx * d, py + ny * d, pz + nz * d];
  const f = [0, 1, 2].map((k) => Math.min(g.n[k]! - 1, Math.max(0, (q[k]! - g.origine[k]!) / g.pas)));
  const coeffs = new Float64Array(12);
  for (let c = 0; c < 8; c++) {
    let poids = 1;
    const idx = [0, 1, 2].map((k) => {
      const base = Math.min(Math.floor(f[k]!), Math.max(0, g.n[k]! - 2));
      const t = f[k]! - base;
      const haut = (c >> k) & 1;
      poids *= g.n[k]! === 1 ? (haut ? 0 : 1) : haut ? t : 1 - t;
      return Math.min(g.n[k]! - 1, base + haut);
    });
    if (poids === 0) continue;
    const s = (idx[2]! * g.n[1] + idx[1]!) * g.n[0] + idx[0]!;
    for (let k = 0; k < 12; k++) coeffs[k]! += sh[s * 12 + k]! * poids;
  }
  return [0, 1, 2].map((c) => Math.max(0, coeffs[c * 4]! + coeffs[c * 4 + 1]! * nx + coeffs[c * 4 + 2]! * ny + coeffs[c * 4 + 3]! * nz)) as Vec3;
}

/** Les directions d'une sonde : une spirale de Fibonacci sur la sphère. */
function spirale(n: number): Float64Array {
  const d = new Float64Array(n * 3);
  const or = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * or;
    d[i * 3] = Math.cos(a) * r;
    d[i * 3 + 1] = y;
    d[i * 3 + 2] = Math.sin(a) * r;
  }
  return d;
}

/** Une rotation fixe pour la sonde `k` (quaternion tiré d'une suite xorshift), en matrice 3 × 3. */
function rotation(k: number): number[] {
  let x = (k * 2654435761 + 1013904223) >>> 0 || 1;
  const suivant = () => {
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    return x / 4294967296;
  };
  const u1 = suivant(), u2 = suivant(), u3 = suivant();
  const a = Math.sqrt(1 - u1), b = Math.sqrt(u1);
  const qx = a * Math.sin(2 * Math.PI * u2), qy = a * Math.cos(2 * Math.PI * u2), qz = b * Math.sin(2 * Math.PI * u3), qw = b * Math.cos(2 * Math.PI * u3);
  return [
    1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy + qz * qw), 2 * (qx * qz - qy * qw),
    2 * (qx * qy - qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz + qx * qw),
    2 * (qx * qz + qy * qw), 2 * (qy * qz - qx * qw), 1 - 2 * (qx * qx + qy * qy),
  ];
}

/** L'atténuation d'une lumière ponctuelle : la même formule que `attenuationHumalis` des nuanceurs. */
function attenuation(distance: number, portee: number): number {
  const r = distance / Math.max(portee, 0.0001);
  const r2 = r * r;
  const q = Math.min(1, Math.max(0, 1 - r2 * r2));
  return (q * q) / (distance * distance + 1);
}

/** Cuit la grille : `passages` = nombre de rebonds de la lumière des surfaces (3 par défaut). */
export function cuire(scene: SceneCuisson, lumieres: LumieresCuisson, grille: Grille, reglages: { rayons?: number; passages?: number } = {}): ResultatCuisson {
  const nRayons = reglages.rayons ?? 256;
  const passages = Math.max(1, reglages.passages ?? 3);
  const [nx, ny, nz] = grille.n;
  const total = nx * ny * nz;
  const directions = spirale(nRayons);
  const { arbre, albedo, lueur } = scene;
  const tri = arbre.triangles;
  // La normale géométrique de chaque triangle rangé.
  const normales = new Float32Array((tri.length / 9) * 3);
  for (let t = 0; t < tri.length / 9; t++) {
    const o = t * 9;
    const e1 = [tri[o + 3]! - tri[o]!, tri[o + 4]! - tri[o + 1]!, tri[o + 5]! - tri[o + 2]!];
    const e2 = [tri[o + 6]! - tri[o]!, tri[o + 7]! - tri[o + 1]!, tri[o + 8]! - tri[o + 2]!];
    const c = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
    const l = Math.hypot(c[0]!, c[1]!, c[2]!) || 1;
    normales.set([c[0]! / l, c[1]! / l, c[2]! / l], t * 3);
  }
  const soleil = lumieres.soleil;
  const versSoleil = soleil ? (() => { const d = soleil.direction; const l = Math.hypot(d[0]!, d[1]!, d[2]!) || 1; return [-d[0]! / l, -d[1]! / l, -d[2]! / l]; })() : undefined;
  const echelleBiais = Math.max(1e-3, grille.pas * 1e-3);

  let sh = new Float32Array(total * 12);
  const ciel = new Float32Array(total);
  const vie = new Uint8Array(total).fill(1);
  const position = (s: number): Vec3 => {
    const i = s % nx, j = Math.floor(s / nx) % ny, k = Math.floor(s / (nx * ny));
    return [grille.origine[0] + i * grille.pas, grille.origine[1] + j * grille.pas, grille.origine[2] + k * grille.pas];
  };
  // La lumière directe reçue en un point de normale n (soleil et lumières ponctuelles, avec leurs ombres).
  const directe = (px: number, py: number, pz: number, n: number[]): number[] => {
    const e = [0, 0, 0];
    const ox = px + n[0]! * echelleBiais, oy = py + n[1]! * echelleBiais, oz = pz + n[2]! * echelleBiais;
    if (soleil && versSoleil) {
      const nl = n[0]! * versSoleil[0]! + n[1]! * versSoleil[1]! + n[2]! * versSoleil[2]!;
      if (nl > 0 && !rayonCache(arbre, ox, oy, oz, versSoleil[0]!, versSoleil[1]!, versSoleil[2]!)) for (let c = 0; c < 3; c++) e[c]! += soleil.couleur[c]! * nl;
    }
    for (const l of lumieres.ponctuelles) {
      const dx = l.x - px, dy = l.y - py, dz = l.z - pz;
      const dist = Math.max(Math.hypot(dx, dy, dz), 0.0001);
      const nl = (n[0]! * dx + n[1]! * dy + n[2]! * dz) / dist;
      if (nl <= 0) continue;
      const att = attenuation(dist, l.portee);
      if (att <= 0) continue;
      if (rayonCache(arbre, ox, oy, oz, dx / dist, dy / dist, dz / dist, 1e-4, dist - 1e-3)) continue;
      for (let c = 0; c < 3; c++) e[c]! += l.couleur[c]! * att * nl;
    }
    return e;
  };

  for (let passage = 0; passage < passages; passage++) {
    const precedent = sh;
    const suivant = new Float32Array(total * 12);
    for (let s = 0; s < total; s++) {
      const [px, py, pz] = position(s);
      const m = rotation(s);
      const acc = new Float64Array(12);
      let envers = 0;
      let haut = 0;
      let ouvert = 0;
      for (let r = 0; r < nRayons; r++) {
        const x0 = directions[r * 3]!, y0 = directions[r * 3 + 1]!, z0 = directions[r * 3 + 2]!;
        const dx = m[0]! * x0 + m[3]! * y0 + m[6]! * z0;
        const dy = m[1]! * x0 + m[4]! * y0 + m[7]! * z0;
        const dz = m[2]! * x0 + m[5]! * y0 + m[8]! * z0;
        const touche = rayonProche(arbre, px, py, pz, dx, dy, dz);
        let li: number[];
        if (dy > 0) haut++;
        if (!touche) {
          li = lumieres.ciel(dx, dy, dz) as number[];
          if (dy > 0) ouvert++;
        } else {
          const t = touche.triangle;
          let n = [normales[t * 3]!, normales[t * 3 + 1]!, normales[t * 3 + 2]!];
          if (n[0]! * dx + n[1]! * dy + n[2]! * dz > 0) {
            envers++;
            n = [-n[0]!, -n[1]!, -n[2]!];
          }
          const hx = px + dx * touche.t, hy = py + dy * touche.t, hz = pz + dz * touche.t;
          const e = directe(hx, hy, hz, n);
          const indirecte = passage > 0 ? lireSonde(precedent, grille, hx, hy, hz, n[0]!, n[1]!, n[2]!) : [0, 0, 0];
          li = [0, 1, 2].map((c) => lueur[t * 3 + c]! + albedo[t * 3 + c]! * (e[c]! / Math.PI + indirecte[c]!));
        }
        for (let c = 0; c < 3; c++) {
          acc[c * 4]! += li[c]!;
          acc[c * 4 + 1]! += li[c]! * dx;
          acc[c * 4 + 2]! += li[c]! * dy;
          acc[c * 4 + 3]! += li[c]! * dz;
        }
      }
      // a = moyenne de la lumière reçue ; b = (2 / N) Σ L·ω (projection d'ordre 1, convoluée par le cosinus, / π).
      for (let c = 0; c < 3; c++) {
        suivant[s * 12 + c * 4] = acc[c * 4]! / nRayons;
        for (let k = 1; k < 4; k++) suivant[s * 12 + c * 4 + k] = (2 * acc[c * 4 + k]!) / nRayons;
      }
      if (passage === passages - 1) {
        vie[s] = envers / nRayons > PART_ENVERS ? 0 : 1;
        ciel[s] = haut > 0 ? ouvert / haut : 0;
      } else if (passage === 0) {
        vie[s] = envers / nRayons > PART_ENVERS ? 0 : 1;
      }
    }
    dilater(suivant, vie, grille);
    sh = suivant;
  }
  return { grille, sh, ciel, vie };
}

/** Une sonde morte (dans un mur) prend la moyenne de ses voisines vivantes, de proche en proche. */
function dilater(sh: Float32Array, vie: Uint8Array, g: Grille): void {
  const [nx, ny, nz] = g.n;
  const rempli = Uint8Array.from(vie);
  for (let tour = 0; tour < 16; tour++) {
    let change = false;
    const ajout: [number, Float64Array][] = [];
    for (let s = 0; s < rempli.length; s++) {
      if (rempli[s]) continue;
      const i = s % nx, j = Math.floor(s / nx) % ny, k = Math.floor(s / (nx * ny));
      const somme = new Float64Array(12);
      let n = 0;
      for (const [di, dj, dk] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
        const a = i + di, b = j + dj, c = k + dk;
        if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue;
        const v = (c * ny + b) * nx + a;
        if (!rempli[v]) continue;
        for (let q = 0; q < 12; q++) somme[q]! += sh[v * 12 + q]!;
        n++;
      }
      if (n > 0) {
        for (let q = 0; q < 12; q++) somme[q]! /= n;
        ajout.push([s, somme]);
      }
    }
    for (const [s, v] of ajout) {
      sh.set(v, s * 12);
      rempli[s] = 1;
      change = true;
    }
    if (!change) break;
  }
}
