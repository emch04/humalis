/**
 * L'arbre de boîtes englobantes et le lancer de rayons de la lumière indirecte (palier R3, phrase 67), écrits à la
 * main, sans dépendance. L'arbre est construit par découpe selon la surface (12 casiers par axe), puis aplati dans un
 * seul tableau : la même disposition sert au processeur (cuisson à la compilation) et à la carte graphique
 * (« qui suit le soleil »).
 *
 * Un nœud tient en 8 nombres de 32 bits : min x, y, z, puis `a` (entier), max x, y, z, puis `b` (entier).
 * - feuille : `b` > 0, ses triangles sont `a` … `a + b - 1` (dans l'ordre rangé) ;
 * - nœud intérieur : `b` = 0, son enfant gauche suit (indice + 1), son enfant droit est `a`.
 *
 * Module pur.
 */

export const FEUILLE_MAX = 4;
const CASIERS = 12;

export interface Arbre {
  /** 8 valeurs par nœud ; `entiers` est la même mémoire lue en entiers (pour `a` et `b`). */
  noeuds: Float32Array;
  entiers: Int32Array;
  /** Les triangles rangés dans l'ordre de l'arbre : 9 nombres chacun. */
  triangles: Float32Array;
  /** Pour chaque triangle rangé, son numéro d'origine. */
  ordre: Uint32Array;
}

/** Construit l'arbre de `triangles` (9 nombres par triangle : trois sommets x, y, z). */
export function construireArbre(triangles: Float32Array): Arbre {
  const n = Math.floor(triangles.length / 9);
  const centres = new Float32Array(n * 3);
  const mins = new Float32Array(n * 3);
  const maxs = new Float32Array(n * 3);
  for (let t = 0; t < n; t++) {
    for (let k = 0; k < 3; k++) {
      const a = triangles[t * 9 + k]!, b = triangles[t * 9 + 3 + k]!, c = triangles[t * 9 + 6 + k]!;
      mins[t * 3 + k] = Math.min(a, b, c);
      maxs[t * 3 + k] = Math.max(a, b, c);
      centres[t * 3 + k] = (mins[t * 3 + k]! + maxs[t * 3 + k]!) * 0.5;
    }
  }
  const indices = new Uint32Array(n);
  for (let i = 0; i < n; i++) indices[i] = i;
  const noeuds: number[] = [];
  const entiers: number[] = [];

  const boite = (debut: number, fin: number) => {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = debut; i < fin; i++) {
      const t = indices[i]!;
      for (let k = 0; k < 3; k++) {
        b[k] = Math.min(b[k]!, mins[t * 3 + k]!);
        b[3 + k] = Math.max(b[3 + k]!, maxs[t * 3 + k]!);
      }
    }
    return b;
  };
  const surface = (b: number[]) => {
    const dx = Math.max(0, b[3]! - b[0]!), dy = Math.max(0, b[4]! - b[1]!), dz = Math.max(0, b[5]! - b[2]!);
    return dx * dy + dy * dz + dz * dx;
  };

  const construire = (debut: number, fin: number): number => {
    const ici = noeuds.length / 8;
    const b = n === 0 ? [0, 0, 0, 0, 0, 0] : boite(debut, fin);
    noeuds.push(b[0]!, b[1]!, b[2]!, 0, b[3]!, b[4]!, b[5]!, 0);
    entiers.push(0, 0);
    const nombre = fin - debut;
    const feuille = () => {
      entiers[ici * 2] = debut;
      entiers[ici * 2 + 1] = Math.max(nombre, 0);
      return ici;
    };
    if (nombre <= FEUILLE_MAX) return feuille();
    // La boîte des centres décide des casiers.
    const cmin = [Infinity, Infinity, Infinity], cmax = [-Infinity, -Infinity, -Infinity];
    for (let i = debut; i < fin; i++) {
      const t = indices[i]!;
      for (let k = 0; k < 3; k++) {
        cmin[k] = Math.min(cmin[k]!, centres[t * 3 + k]!);
        cmax[k] = Math.max(cmax[k]!, centres[t * 3 + k]!);
      }
    }
    let meilleur = { cout: Infinity, axe: -1, coupe: 0 };
    for (let axe = 0; axe < 3; axe++) {
      const etendue = cmax[axe]! - cmin[axe]!;
      if (etendue <= 1e-9) continue;
      const comptes = new Array<number>(CASIERS).fill(0);
      const boites = Array.from({ length: CASIERS }, () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
      for (let i = debut; i < fin; i++) {
        const t = indices[i]!;
        const c = Math.min(CASIERS - 1, Math.floor(((centres[t * 3 + axe]! - cmin[axe]!) / etendue) * CASIERS));
        comptes[c]!++;
        const bb = boites[c]!;
        for (let k = 0; k < 3; k++) {
          bb[k] = Math.min(bb[k]!, mins[t * 3 + k]!);
          bb[3 + k] = Math.max(bb[3 + k]!, maxs[t * 3 + k]!);
        }
      }
      for (let coupe = 1; coupe < CASIERS; coupe++) {
        const g = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        const d = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        let ng = 0, nd = 0;
        for (let c = 0; c < CASIERS; c++) {
          const cible = c < coupe ? g : d;
          if (c < coupe) ng += comptes[c]!;
          else nd += comptes[c]!;
          const bb = boites[c]!;
          for (let k = 0; k < 3; k++) {
            cible[k] = Math.min(cible[k]!, bb[k]!);
            cible[3 + k] = Math.max(cible[3 + k]!, bb[3 + k]!);
          }
        }
        if (ng === 0 || nd === 0) continue;
        const cout = surface(g) * ng + surface(d) * nd;
        if (cout < meilleur.cout) meilleur = { cout, axe, coupe };
      }
    }
    if (meilleur.axe < 0 || meilleur.cout >= surface(b) * nombre) {
      if (nombre <= FEUILLE_MAX * 4 || meilleur.axe < 0) {
        // Rien à gagner : une feuille, ou une coupe au milieu si elle est trop grosse.
        if (meilleur.axe < 0) return nombre <= 64 ? feuille() : couperAuMilieu(debut, fin, ici, b);
        return feuille();
      }
    }
    const axe = meilleur.axe;
    const etendue = cmax[axe]! - cmin[axe]!;
    let milieu = debut;
    for (let i = debut; i < fin; i++) {
      const t = indices[i]!;
      const c = Math.min(CASIERS - 1, Math.floor(((centres[t * 3 + axe]! - cmin[axe]!) / etendue) * CASIERS));
      if (c < meilleur.coupe) {
        indices[i] = indices[milieu]!;
        indices[milieu] = t;
        milieu++;
      }
    }
    if (milieu === debut || milieu === fin) return couperAuMilieu(debut, fin, ici, b);
    construire(debut, milieu);
    entiers[ici * 2] = construire(milieu, fin);
    entiers[ici * 2 + 1] = 0;
    return ici;
  };

  /** Des centres confondus : on coupe la liste en deux, sans ordre. */
  const couperAuMilieu = (debut: number, fin: number, ici: number, _b: number[]): number => {
    const milieu = (debut + fin) >> 1;
    construire(debut, milieu);
    entiers[ici * 2] = construire(milieu, fin);
    entiers[ici * 2 + 1] = 0;
    return ici;
  };

  construire(0, n);
  const memoire = new ArrayBuffer(noeuds.length * 4);
  const f = new Float32Array(memoire);
  const e = new Int32Array(memoire);
  for (let i = 0; i < noeuds.length / 8; i++) {
    for (let k = 0; k < 8; k++) f[i * 8 + k] = noeuds[i * 8 + k]!;
    e[i * 8 + 3] = entiers[i * 2]!;
    e[i * 8 + 7] = entiers[i * 2 + 1]!;
  }
  const ranges = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) ranges.set(triangles.subarray(indices[i]! * 9, indices[i]! * 9 + 9), i * 9);
  return { noeuds: f, entiers: e, triangles: ranges, ordre: indices };
}

/** Le résultat du rayon le plus proche : distance, triangle (rangé), et coordonnées barycentriques. */
export interface Touche {
  t: number;
  triangle: number;
  u: number;
  v: number;
}

const EPS = 1e-9;

/** Möller–Trumbore : la distance du triangle `i` (rangé) le long du rayon, ou -1. */
function rayonTriangle(tri: Float32Array, i: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, sortie: { u: number; v: number }): number {
  const o = i * 9;
  const ax = tri[o]!, ay = tri[o + 1]!, az = tri[o + 2]!;
  const e1x = tri[o + 3]! - ax, e1y = tri[o + 4]! - ay, e1z = tri[o + 5]! - az;
  const e2x = tri[o + 6]! - ax, e2y = tri[o + 7]! - ay, e2z = tri[o + 8]! - az;
  const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (det > -EPS && det < EPS) return -1;
  const inv = 1 / det;
  const sx = ox - ax, sy = oy - ay, sz = oz - az;
  const u = (sx * px + sy * py + sz * pz) * inv;
  if (u < 0 || u > 1) return -1;
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
  const v = (dx * qx + dy * qy + dz * qz) * inv;
  if (v < 0 || u + v > 1) return -1;
  const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
  sortie.u = u;
  sortie.v = v;
  return t;
}

/** L'entrée du rayon dans une boîte (slab), ou Infinity s'il la manque avant `tmax`. */
function entreeBoite(n: Float32Array, i: number, ox: number, oy: number, oz: number, ix: number, iy: number, iz: number, tmax: number): number {
  const o = i * 8;
  let t1 = (n[o]! - ox) * ix, t2 = (n[o + 4]! - ox) * ix;
  let tmin = Math.min(t1, t2), tm = Math.max(t1, t2);
  t1 = (n[o + 1]! - oy) * iy; t2 = (n[o + 5]! - oy) * iy;
  tmin = Math.max(tmin, Math.min(t1, t2)); tm = Math.min(tm, Math.max(t1, t2));
  t1 = (n[o + 2]! - oz) * iz; t2 = (n[o + 6]! - oz) * iz;
  tmin = Math.max(tmin, Math.min(t1, t2)); tm = Math.min(tm, Math.max(t1, t2));
  return tm >= Math.max(tmin, 0) && tmin < tmax ? Math.max(tmin, 0) : Infinity;
}

const pile = new Int32Array(128);

/** Le triangle le plus proche le long du rayon (origine, direction), entre `tmin` et `tmax` ; undefined sinon. */
export function rayonProche(a: Arbre, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, tmin = 1e-4, tmax = Infinity): Touche | undefined {
  if (a.triangles.length === 0) return undefined;
  const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
  const bary = { u: 0, v: 0 };
  let meilleur: Touche | undefined;
  let loin = tmax;
  let haut = 0;
  pile[haut++] = 0;
  while (haut > 0) {
    const i = pile[--haut]!;
    if (entreeBoite(a.noeuds, i, ox, oy, oz, ix, iy, iz, loin) === Infinity) continue;
    const b = a.entiers[i * 8 + 7]!;
    const aa = a.entiers[i * 8 + 3]!;
    if (b > 0) {
      for (let t = aa; t < aa + b; t++) {
        const d = rayonTriangle(a.triangles, t, ox, oy, oz, dx, dy, dz, bary);
        if (d > tmin && d < loin) {
          loin = d;
          meilleur = { t: d, triangle: t, u: bary.u, v: bary.v };
        }
      }
    } else {
      // Le plus proche des deux enfants d'abord.
      const g = i + 1;
      const dg = entreeBoite(a.noeuds, g, ox, oy, oz, ix, iy, iz, loin);
      const dd = entreeBoite(a.noeuds, aa, ox, oy, oz, ix, iy, iz, loin);
      if (dg < dd) {
        if (dd !== Infinity) pile[haut++] = aa;
        pile[haut++] = g;
      } else {
        if (dg !== Infinity) pile[haut++] = g;
        if (dd !== Infinity) pile[haut++] = aa;
      }
    }
  }
  return meilleur;
}

/** Vrai si un triangle coupe le rayon entre `tmin` et `tmax` (rayon d'ombre). */
export function rayonCache(a: Arbre, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, tmin = 1e-4, tmax = Infinity): boolean {
  if (a.triangles.length === 0) return false;
  const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
  const bary = { u: 0, v: 0 };
  let haut = 0;
  pile[haut++] = 0;
  while (haut > 0) {
    const i = pile[--haut]!;
    if (entreeBoite(a.noeuds, i, ox, oy, oz, ix, iy, iz, tmax) === Infinity) continue;
    const b = a.entiers[i * 8 + 7]!;
    const aa = a.entiers[i * 8 + 3]!;
    if (b > 0) {
      for (let t = aa; t < aa + b; t++) {
        const d = rayonTriangle(a.triangles, t, ox, oy, oz, dx, dy, dz, bary);
        if (d > tmin && d < tmax) return true;
      }
    } else {
      pile[haut++] = aa;
      pile[haut++] = i + 1;
    }
  }
  return false;
}

/** La recherche exhaustive (pour les essais) : le triangle d'origine le plus proche et sa distance. */
export function rayonExhaustif(triangles: Float32Array, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, tmin = 1e-4, tmax = Infinity): { t: number; triangle: number } | undefined {
  const bary = { u: 0, v: 0 };
  let meilleur: { t: number; triangle: number } | undefined;
  for (let i = 0; i < triangles.length / 9; i++) {
    const d = rayonTriangle(triangles, i, ox, oy, oz, dx, dy, dz, bary);
    if (d > tmin && d < tmax && (!meilleur || d < meilleur.t)) meilleur = { t: d, triangle: i };
  }
  return meilleur;
}
