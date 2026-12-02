/**
 * Les polygones convexes de la carte navigable (niveau 5F des jeux) : chaque contour triangulé, les triangles fusionnés
 * en polygones d'au plus 6 sommets, leurs voisinages, et les arêtes posées sur le bord de la tuile. Les algorithmes
 * suivent ceux de Recast (recastnavigation, licence zlib, voir NOTICE), réécrits à la main.
 *
 * Module pur (sans `node:*`).
 */
import { type Contour, SOMMET_BORDURE, egaux, gauche, gaucheOuSur, intersection, intersectionPropre } from './contours.js';

/** Au plus 6 sommets par polygone, comme Recast et Detour. */
export const SOMMETS_PAR_POLYGONE = 6;
export const AUCUN = 0xffff;
/** Une arête au bord de la tuile : 0x8000 | côté (0 : −x, 1 : +z, 2 : +x, 3 : −z). */
export const BORD_DE_TUILE = 0x8000;

export interface MaillagePolygones {
  /** Sommets (x, y, z en cellules et tranches de la tuile) à plat. */
  sommets: number[];
  /** Par polygone : 6 sommets puis 6 voisins (AUCUN, un polygone, ou BORD_DE_TUILE | côté). */
  polygones: number[];
  regions: number[];
}

const MASQUE = 0x0fffffff;
const MARQUE = 0x80000000 | 0;
const suivant = (i: number, n: number) => (i + 1 < n ? i + 1 : 0);
const precedent = (i: number, n: number) => (i - 1 >= 0 ? i - 1 : n - 1);

function sommetDe(v: number[], indices: Int32Array, i: number): number[] {
  const k = (indices[i]! & MASQUE) * 4;
  return [v[k]!, v[k + 1]!, v[k + 2]!];
}

function dansCone(i: number, j: number, n: number, v: number[], idx: Int32Array, lache: boolean): boolean {
  const pi = sommetDe(v, idx, i), pj = sommetDe(v, idx, j), pi1 = sommetDe(v, idx, suivant(i, n)), pin1 = sommetDe(v, idx, precedent(i, n));
  if (gaucheOuSur(pin1, pi, pi1)) return lache ? gaucheOuSur(pi, pj, pin1) && gaucheOuSur(pj, pi, pi1) : gauche(pi, pj, pin1) && gauche(pj, pi, pi1);
  return !(gaucheOuSur(pi, pj, pi1) && gaucheOuSur(pj, pi, pin1));
}

function diagonaleInterne(i: number, j: number, n: number, v: number[], idx: Int32Array, lache: boolean): boolean {
  const d0 = sommetDe(v, idx, i), d1 = sommetDe(v, idx, j);
  for (let k = 0; k < n; k++) {
    const k1 = suivant(k, n);
    if (k === i || k1 === i || k === j || k1 === j) continue;
    const p0 = sommetDe(v, idx, k), p1 = sommetDe(v, idx, k1);
    if (egaux(d0, p0) || egaux(d1, p0) || egaux(d0, p1) || egaux(d1, p1)) continue;
    if (lache ? intersectionPropre(d0, d1, p0, p1) : intersection(d0, d1, p0, p1)) return false;
  }
  return true;
}

const diagonale = (i: number, j: number, n: number, v: number[], idx: Int32Array, lache = false) => dansCone(i, j, n, v, idx, lache) && diagonaleInterne(i, j, n, v, idx, lache);

/** Triangule un contour par oreilles (la diagonale la plus courte d'abord) ; rend des triangles d'indices de sommets. */
function trianguler(v: number[]): number[] | undefined {
  let n = v.length / 4;
  const idx = new Int32Array(n);
  for (let i = 0; i < n; i++) idx[i] = i;
  const tris: number[] = [];
  for (let i = 0; i < n; i++) {
    const i1 = suivant(i, n), i2 = suivant(i1, n);
    if (diagonale(i, i2, n, v, idx)) idx[i1] = idx[i1]! | MARQUE;
  }
  while (n > 3) {
    let minLong = -1, mini = -1;
    for (let i = 0; i < n; i++) {
      const i1 = suivant(i, n);
      if (idx[i1]! & MARQUE) {
        const p0 = sommetDe(v, idx, i), p2 = sommetDe(v, idx, suivant(i1, n));
        const dx = p2[0]! - p0[0]!, dz = p2[2]! - p0[2]!;
        const l = dx * dx + dz * dz;
        if (minLong < 0 || l < minLong) { minLong = l; mini = i; }
      }
    }
    if (mini === -1) {
      minLong = -1;
      for (let i = 0; i < n; i++) {
        const i1 = suivant(i, n), i2 = suivant(i1, n);
        if (diagonale(i, i2, n, v, idx, true)) {
          const p0 = sommetDe(v, idx, i), p2 = sommetDe(v, idx, suivant(i2, n));
          const dx = p2[0]! - p0[0]!, dz = p2[2]! - p0[2]!;
          const l = dx * dx + dz * dz;
          if (minLong < 0 || l < minLong) { minLong = l; mini = i; }
        }
      }
      if (mini === -1) return tris.length ? tris : undefined;
    }
    let i = mini;
    let i1 = suivant(i, n);
    const i2 = suivant(i1, n);
    tris.push(idx[i]! & MASQUE, idx[i1]! & MASQUE, idx[i2]! & MASQUE);
    n--;
    for (let k = i1; k < n; k++) idx[k] = idx[k + 1]!;
    if (i1 >= n) i1 = 0;
    i = precedent(i1, n);
    if (diagonale(precedent(i, n), i1, n, v, idx)) idx[i] = idx[i]! | MARQUE;
    else idx[i] = idx[i]! & MASQUE;
    if (diagonale(i, suivant(i1, n), n, v, idx)) idx[i1] = idx[i1]! | MARQUE;
    else idx[i1] = idx[i1]! & MASQUE;
  }
  tris.push(idx[0]! & MASQUE, idx[1]! & MASQUE, idx[2]! & MASQUE);
  return tris;
}

const nombreSommets = (p: number[]): number => {
  for (let i = 0; i < SOMMETS_PAR_POLYGONE; i++) if (p[i] === AUCUN) return i;
  return SOMMETS_PAR_POLYGONE;
};

const gaucheStrict = (s: number[], a: number, b: number, c: number) =>
  (s[b * 3]! - s[a * 3]!) * (s[c * 3 + 2]! - s[a * 3 + 2]!) - (s[c * 3]! - s[a * 3]!) * (s[b * 3 + 2]! - s[a * 3 + 2]!) < 0;

/** La valeur d'une fusion de deux polygones (la longueur² de l'arête commune), ou −1 si elle n'est pas possible. */
function valeurFusion(pa: number[], pb: number[], s: number[]): { v: number; ea: number; eb: number } {
  const na = nombreSommets(pa), nb = nombreSommets(pb);
  if (na + nb - 2 > SOMMETS_PAR_POLYGONE) return { v: -1, ea: -1, eb: -1 };
  let ea = -1, eb = -1;
  for (let i = 0; i < na && ea === -1; i++) {
    let va0 = pa[i]!, va1 = pa[(i + 1) % na]!;
    if (va0 > va1) [va0, va1] = [va1, va0];
    for (let j = 0; j < nb; j++) {
      let vb0 = pb[j]!, vb1 = pb[(j + 1) % nb]!;
      if (vb0 > vb1) [vb0, vb1] = [vb1, vb0];
      if (va0 === vb0 && va1 === vb1) { ea = i; eb = j; break; }
    }
  }
  if (ea === -1 || eb === -1) return { v: -1, ea, eb };
  if (!gaucheStrict(s, pa[(ea + na - 1) % na]!, pa[ea]!, pb[(eb + 2) % nb]!)) return { v: -1, ea, eb };
  if (!gaucheStrict(s, pb[(eb + nb - 1) % nb]!, pb[eb]!, pa[(ea + 2) % na]!)) return { v: -1, ea, eb };
  const va = pa[ea]!, vb = pa[(ea + 1) % na]!;
  const dx = s[va * 3]! - s[vb * 3]!, dz = s[va * 3 + 2]! - s[vb * 3 + 2]!;
  return { v: dx * dx + dz * dz, ea, eb };
}

function fusionnerPolygones(pa: number[], pb: number[], ea: number, eb: number): number[] {
  const na = nombreSommets(pa), nb = nombreSommets(pb);
  const t = new Array<number>(SOMMETS_PAR_POLYGONE).fill(AUCUN);
  let n = 0;
  for (let i = 0; i < na - 1; i++) t[n++] = pa[(ea + 1 + i) % na]!;
  for (let i = 0; i < nb - 1; i++) t[n++] = pb[(eb + 1 + i) % nb]!;
  return t;
}

/** Les polygones convexes de contours (en cellules de la tuile, de 0 à `largeur` et `hauteur`). */
export function construirePolygones(contours: Contour[], largeur: number, hauteur: number, avecBordure: boolean): MaillagePolygones {
  const nvp = SOMMETS_PAR_POLYGONE;
  const sommets: number[] = [];
  const index = new Map<string, number[]>();
  const ajouterSommet = (x: number, y: number, z: number): number => {
    const cle = `${x},${z}`;
    const liste = index.get(cle);
    if (liste) for (const i of liste) if (Math.abs(sommets[i * 3 + 1]! - y) <= 2) return i;
    const i = sommets.length / 3;
    sommets.push(x, y, z);
    if (liste) liste.push(i);
    else index.set(cle, [i]);
    return i;
  };
  const tous: number[][] = [];
  const regions: number[] = [];
  for (const c of contours) {
    const n = c.sommets.length / 4;
    if (n < 3) continue;
    const tris = trianguler(c.sommets);
    if (!tris) continue;
    const idx: number[] = [];
    for (let j = 0; j < n; j++) idx.push(ajouterSommet(c.sommets[j * 4]!, c.sommets[j * 4 + 1]!, c.sommets[j * 4 + 2]!));
    void SOMMET_BORDURE;
    let polys: number[][] = [];
    for (let j = 0; j < tris.length; j += 3) {
      const a = idx[tris[j]!]!, b = idx[tris[j + 1]!]!, d = idx[tris[j + 2]!]!;
      if (a !== b && a !== d && b !== d) {
        const p = new Array<number>(nvp).fill(AUCUN);
        p[0] = a; p[1] = b; p[2] = d;
        polys.push(p);
      }
    }
    if (!polys.length) continue;
    for (;;) {
      let meilleure = 0, pa = 0, pb = 0, ea = 0, eb = 0;
      for (let j = 0; j < polys.length - 1; j++) {
        for (let k = j + 1; k < polys.length; k++) {
          const f = valeurFusion(polys[j]!, polys[k]!, sommets);
          if (f.v > meilleure) { meilleure = f.v; pa = j; pb = k; ea = f.ea; eb = f.eb; }
        }
      }
      if (meilleure <= 0) break;
      polys[pa] = fusionnerPolygones(polys[pa]!, polys[pb]!, ea, eb);
      polys[pb] = polys[polys.length - 1]!;
      polys = polys.slice(0, -1);
    }
    for (const p of polys) {
      tous.push(p);
      regions.push(c.region);
    }
  }
  // Les voisinages : deux polygones qui partagent une arête.
  const polygones: number[] = [];
  for (const p of tous) polygones.push(...p, ...new Array<number>(nvp).fill(AUCUN));
  const aretes = new Map<string, [number, number]>();
  tous.forEach((p, i) => {
    const n = nombreSommets(p);
    for (let j = 0; j < n; j++) {
      const v0 = p[j]!, v1 = p[(j + 1) % n]!;
      const cle = v0 < v1 ? `${v0},${v1}` : `${v1},${v0}`;
      const autre = aretes.get(cle);
      if (autre && autre[0] !== i) {
        polygones[i * nvp * 2 + nvp + j] = autre[0];
        polygones[autre[0] * nvp * 2 + nvp + autre[1]] = i;
        aretes.delete(cle);
      } else aretes.set(cle, [i, j]);
    }
  });
  // Les arêtes posées sur le bord de la tuile : raccordées aux tuiles voisines à l'exécution.
  if (avecBordure) {
    tous.forEach((p, i) => {
      const n = nombreSommets(p);
      for (let j = 0; j < n; j++) {
        if (polygones[i * nvp * 2 + nvp + j] !== AUCUN) continue;
        const va = p[j]! * 3, vb = p[(j + 1) % n]! * 3;
        let cote = -1;
        if (sommets[va] === 0 && sommets[vb] === 0) cote = 0;
        else if (sommets[va + 2] === hauteur && sommets[vb + 2] === hauteur) cote = 1;
        else if (sommets[va] === largeur && sommets[vb] === largeur) cote = 2;
        else if (sommets[va + 2] === 0 && sommets[vb + 2] === 0) cote = 3;
        if (cote >= 0) polygones[i * nvp * 2 + nvp + j] = BORD_DE_TUILE | cote;
      }
    });
  }
  return { sommets, polygones, regions };
}
