/**
 * Les contours des régions de la carte navigable (niveau 5F des jeux) : la marche le long de chaque région, la
 * simplification, et les trous rattachés au contour extérieur. Les algorithmes suivent ceux de Recast
 * (recastnavigation, licence zlib, voir NOTICE), réécrits à la main.
 *
 * Un sommet de contour : x, y, z (en cellules et tranches) et un quatrième nombre (la région voisine et des drapeaux).
 *
 * Module pur (sans `node:*`).
 */
import { type ChampCompact, REGION_BORDURE, SANS_VOISINE } from './regions.js';
import { decalageX, decalageZ } from './voxels.js';

export const SOMMET_BORDURE = 0x10000;
export const BORD_DE_ZONE = 0x20000;
export const MASQUE_REGION = 0xffff;

export interface Contour {
  /** Sommets simplifiés (x, y, z, drapeaux) à plat. */
  sommets: number[];
  region: number;
  zone: number;
}

const voisine = (chf: ChampCompact, i: number, dir: number): number => chf.voisines[i * 4 + dir]!;

function hauteurCoin(chf: ChampCompact, i: number, dir: number): { h: number; bordure: boolean } {
  let ch = chf.y[i]!;
  const dirp = (dir + 1) & 3;
  const regs = [0, 0, 0, 0];
  regs[0] = chf.region[i]! | (chf.zone[i]! << 16);
  const a = voisine(chf, i, dir);
  if (a !== SANS_VOISINE) {
    ch = Math.max(ch, chf.y[a]!);
    regs[1] = chf.region[a]! | (chf.zone[a]! << 16);
    const a2 = voisine(chf, a, dirp);
    if (a2 !== SANS_VOISINE) {
      ch = Math.max(ch, chf.y[a2]!);
      regs[2] = chf.region[a2]! | (chf.zone[a2]! << 16);
    }
  }
  const b = voisine(chf, i, dirp);
  if (b !== SANS_VOISINE) {
    ch = Math.max(ch, chf.y[b]!);
    regs[3] = chf.region[b]! | (chf.zone[b]! << 16);
    const b2 = voisine(chf, b, dir);
    if (b2 !== SANS_VOISINE) {
      ch = Math.max(ch, chf.y[b2]!);
      regs[2] = chf.region[b2]! | (chf.zone[b2]! << 16);
    }
  }
  let bordure = false;
  for (let j = 0; j < 4; j++) {
    const ra = regs[j]!, rb = regs[(j + 1) & 3]!, rc = regs[(j + 2) & 3]!, rd = regs[(j + 3) & 3]!;
    const deuxExterieurs = (ra & rb & REGION_BORDURE) !== 0 && ra === rb;
    const deuxInterieurs = ((rc | rd) & REGION_BORDURE) === 0;
    const memeZone = rc >>> 16 === rd >>> 16;
    const sansZero = ra !== 0 && rb !== 0 && rc !== 0 && rd !== 0;
    if (deuxExterieurs && deuxInterieurs && memeZone && sansZero) {
      bordure = true;
      break;
    }
  }
  return { h: ch, bordure };
}

function suivreContour(chf: ChampCompact, x: number, z: number, i: number, drapeaux: Uint8Array, points: number[]): void {
  let dir = 0;
  while ((drapeaux[i]! & (1 << dir)) === 0) dir++;
  const dirDepart = dir, iDepart = i;
  const zone = chf.zone[i];
  let iter = 0;
  while (++iter < 40000) {
    if (drapeaux[i]! & (1 << dir)) {
      const coin = hauteurCoin(chf, i, dir);
      let px = x, pz = z;
      if (dir === 0) pz++;
      else if (dir === 1) { px++; pz++; }
      else if (dir === 2) px++;
      let r = 0;
      let bordZone = false;
      const a = voisine(chf, i, dir);
      if (a !== SANS_VOISINE) {
        r = chf.region[a]!;
        if (zone !== chf.zone[a]) bordZone = true;
      }
      if (coin.bordure) r |= SOMMET_BORDURE;
      if (bordZone) r |= BORD_DE_ZONE;
      points.push(px, coin.h, pz, r);
      drapeaux[i] = drapeaux[i]! & ~(1 << dir);
      dir = (dir + 1) & 3;
    } else {
      const ni = voisine(chf, i, dir);
      if (ni === SANS_VOISINE) return;
      x += decalageX(dir);
      z += decalageZ(dir);
      i = ni;
      dir = (dir + 3) & 3;
    }
    if (iDepart === i && dirDepart === dir) break;
  }
}

function distancePointSegment(x: number, z: number, px: number, pz: number, qx: number, qz: number): number {
  const pqx = qx - px, pqz = qz - pz;
  let dx = x - px, dz = z - pz;
  const d = pqx * pqx + pqz * pqz;
  let t = pqx * dx + pqz * dz;
  if (d > 0) t /= d;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  dx = px + t * pqx - x;
  dz = pz + t * pqz - z;
  return dx * dx + dz * dz;
}

function simplifier(points: number[], simplifie: number[], erreurMax: number, longueurMax: number): void {
  const pn = points.length / 4;
  let connexions = false;
  for (let i = 0; i < points.length; i += 4) if ((points[i + 3]! & MASQUE_REGION) !== 0) { connexions = true; break; }
  if (connexions) {
    for (let i = 0; i < pn; i++) {
      const ii = (i + 1) % pn;
      const regionsDifferentes = (points[i * 4 + 3]! & MASQUE_REGION) !== (points[ii * 4 + 3]! & MASQUE_REGION);
      const bordsZones = (points[i * 4 + 3]! & BORD_DE_ZONE) !== (points[ii * 4 + 3]! & BORD_DE_ZONE);
      if (regionsDifferentes || bordsZones) simplifie.push(points[i * 4]!, points[i * 4 + 1]!, points[i * 4 + 2]!, i);
    }
  }
  if (simplifie.length === 0) {
    let llx = points[0]!, lly = points[1]!, llz = points[2]!, lli = 0;
    let urx = points[0]!, ury = points[1]!, urz = points[2]!, uri = 0;
    for (let i = 0; i < points.length; i += 4) {
      const x = points[i]!, y = points[i + 1]!, z = points[i + 2]!;
      if (x < llx || (x === llx && z < llz)) { llx = x; lly = y; llz = z; lli = i / 4; }
      if (x > urx || (x === urx && z > urz)) { urx = x; ury = y; urz = z; uri = i / 4; }
    }
    simplifie.push(llx, lly, llz, lli, urx, ury, urz, uri);
  }
  for (let i = 0; i < simplifie.length / 4;) {
    const ii = (i + 1) % (simplifie.length / 4);
    let ax = simplifie[i * 4]!, az = simplifie[i * 4 + 2]!;
    const ai = simplifie[i * 4 + 3]!;
    let bx = simplifie[ii * 4]!, bz = simplifie[ii * 4 + 2]!;
    const bi = simplifie[ii * 4 + 3]!;
    let maxd = 0, maxi = -1;
    let ci: number, cinc: number, endi: number;
    if (bx > ax || (bx === ax && bz > az)) {
      cinc = 1;
      ci = (ai + cinc) % pn;
      endi = bi;
    } else {
      cinc = pn - 1;
      ci = (bi + cinc) % pn;
      endi = ai;
      [ax, bx] = [bx, ax];
      [az, bz] = [bz, az];
    }
    if ((points[ci * 4 + 3]! & MASQUE_REGION) === 0 || (points[ci * 4 + 3]! & BORD_DE_ZONE)) {
      while (ci !== endi) {
        const d = distancePointSegment(points[ci * 4]!, points[ci * 4 + 2]!, ax, az, bx, bz);
        if (d > maxd) { maxd = d; maxi = ci; }
        ci = (ci + cinc) % pn;
      }
    }
    if (maxi !== -1 && maxd > erreurMax * erreurMax) {
      simplifie.splice((i + 1) * 4, 0, points[maxi * 4]!, points[maxi * 4 + 1]!, points[maxi * 4 + 2]!, maxi);
    } else i++;
  }
  if (longueurMax > 0) {
    for (let i = 0; i < simplifie.length / 4;) {
      const ii = (i + 1) % (simplifie.length / 4);
      const ax = simplifie[i * 4]!, az = simplifie[i * 4 + 2]!, ai = simplifie[i * 4 + 3]!;
      const bx = simplifie[ii * 4]!, bz = simplifie[ii * 4 + 2]!, bi = simplifie[ii * 4 + 3]!;
      let maxi = -1;
      const ci = (ai + 1) % pn;
      if ((points[ci * 4 + 3]! & MASQUE_REGION) === 0) {
        const dx = bx - ax, dz = bz - az;
        if (dx * dx + dz * dz > longueurMax * longueurMax) {
          const n = bi < ai ? bi + pn - ai : bi - ai;
          if (n > 1) {
            if (bx > ax || (bx === ax && bz > az)) maxi = (ai + Math.floor(n / 2)) % pn;
            else maxi = (ai + Math.floor((n + 1) / 2)) % pn;
          }
        }
      }
      if (maxi !== -1) simplifie.splice((i + 1) * 4, 0, points[maxi * 4]!, points[maxi * 4 + 1]!, points[maxi * 4 + 2]!, maxi);
      else i++;
    }
  }
  for (let i = 0; i < simplifie.length / 4; i++) {
    const ai = (simplifie[i * 4 + 3]! + 1) % pn;
    const bi = simplifie[i * 4 + 3]!;
    simplifie[i * 4 + 3] = (points[ai * 4 + 3]! & (MASQUE_REGION | BORD_DE_ZONE)) | (points[bi * 4 + 3]! & SOMMET_BORDURE);
  }
}

function retirerSegmentsDegeneres(s: number[]): void {
  let n = s.length / 4;
  for (let i = 0; i < n; i++) {
    const ni = (i + 1) % n;
    if (s[i * 4] === s[ni * 4] && s[i * 4 + 2] === s[ni * 4 + 2]) {
      s.splice(i * 4, 4);
      n--;
    }
  }
}

function aire2d(v: number[]): number {
  const n = v.length / 4;
  let aire = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) aire += v[i * 4]! * v[j * 4 + 2]! - v[j * 4]! * v[i * 4 + 2]!;
  return Math.trunc((aire + 1) / 2);
}

// Géométrie entière sur (x, z) : x à l'indice 0, z à l'indice 2.
type P = readonly number[];
export const aire2 = (a: P, b: P, c: P): number => (b[0]! - a[0]!) * (c[2]! - a[2]!) - (c[0]! - a[0]!) * (b[2]! - a[2]!);
export const gauche = (a: P, b: P, c: P): boolean => aire2(a, b, c) < 0;
export const gaucheOuSur = (a: P, b: P, c: P): boolean => aire2(a, b, c) <= 0;
export const alignes = (a: P, b: P, c: P): boolean => aire2(a, b, c) === 0;
export const egaux = (a: P, b: P): boolean => a[0] === b[0] && a[2] === b[2];
function intersectionPropre(a: P, b: P, c: P, d: P): boolean {
  if (alignes(a, b, c) || alignes(a, b, d) || alignes(c, d, a) || alignes(c, d, b)) return false;
  return gauche(a, b, c) !== gauche(a, b, d) && gauche(c, d, a) !== gauche(c, d, b);
}
function entre(a: P, b: P, c: P): boolean {
  if (!alignes(a, b, c)) return false;
  if (a[0] !== b[0]) return (a[0]! <= c[0]! && c[0]! <= b[0]!) || (a[0]! >= c[0]! && c[0]! >= b[0]!);
  return (a[2]! <= c[2]! && c[2]! <= b[2]!) || (a[2]! >= c[2]! && c[2]! >= b[2]!);
}
export function intersection(a: P, b: P, c: P, d: P): boolean {
  return intersectionPropre(a, b, c, d) || entre(a, b, c) || entre(a, b, d) || entre(c, d, a) || entre(c, d, b);
}
export { intersectionPropre };

const sommet = (v: number[], i: number): number[] => [v[i * 4]!, v[i * 4 + 1]!, v[i * 4 + 2]!];

function dansCone(i: number, n: number, v: number[], pj: P): boolean {
  const pi = sommet(v, i), pi1 = sommet(v, (i + 1) % n), pin1 = sommet(v, (i + n - 1) % n);
  if (gaucheOuSur(pin1, pi, pi1)) return gauche(pi, pj, pin1) && gauche(pj, pi, pi1);
  return !(gaucheOuSur(pi, pj, pi1) && gaucheOuSur(pj, pi, pin1));
}

function coupeContour(d0: P, d1: P, i: number, n: number, v: number[]): boolean {
  for (let k = 0; k < n; k++) {
    const k1 = (k + 1) % n;
    if (i === k || i === k1) continue;
    const p0 = sommet(v, k), p1 = sommet(v, k1);
    if (egaux(d0, p0) || egaux(d1, p0) || egaux(d0, p1) || egaux(d1, p1)) continue;
    if (intersection(d0, d1, p0, p1)) return true;
  }
  return false;
}

function fusionnerTrous(exterieur: Contour, trous: Contour[]): void {
  const avecGauche = trous.map((c) => {
    let minx = c.sommets[0]!, minz = c.sommets[2]!, ig = 0;
    for (let i = 0; i < c.sommets.length / 4; i++) {
      const x = c.sommets[i * 4]!, z = c.sommets[i * 4 + 2]!;
      if (x < minx || (x === minx && z < minz)) { minx = x; minz = z; ig = i; }
    }
    return { c, minx, minz, ig };
  });
  avecGauche.sort((a, b) => (a.minx !== b.minx ? a.minx - b.minx : a.minz - b.minz));
  for (let i = 0; i < avecGauche.length; i++) {
    const trou = avecGauche[i]!.c;
    const nt = trou.sommets.length / 4;
    let index = -1;
    let meilleur = avecGauche[i]!.ig;
    for (let iter = 0; iter < nt; iter++) {
      const coin = sommet(trou.sommets, meilleur);
      const ne = exterieur.sommets.length / 4;
      const diags: { v: number; d: number }[] = [];
      for (let j = 0; j < ne; j++) {
        if (dansCone(j, ne, exterieur.sommets, coin)) {
          const dx = exterieur.sommets[j * 4]! - coin[0]!, dz = exterieur.sommets[j * 4 + 2]! - coin[2]!;
          diags.push({ v: j, d: dx * dx + dz * dz });
        }
      }
      diags.sort((a, b) => a.d - b.d);
      index = -1;
      for (const dg of diags) {
        const pt = sommet(exterieur.sommets, dg.v);
        let coupe = coupeContour(pt, coin, dg.v, ne, exterieur.sommets);
        for (let k = i; k < avecGauche.length && !coupe; k++) {
          const autre = avecGauche[k]!.c;
          coupe ||= coupeContour(pt, coin, -1, autre.sommets.length / 4, autre.sommets);
        }
        if (!coupe) { index = dg.v; break; }
      }
      if (index !== -1) break;
      meilleur = (meilleur + 1) % nt;
    }
    if (index === -1) continue;
    // Le contour extérieur, puis le trou, chacun refermé sur son premier sommet.
    const ne = exterieur.sommets.length / 4;
    const s: number[] = [];
    for (let k = 0; k <= ne; k++) s.push(...exterieur.sommets.slice(((index + k) % ne) * 4, ((index + k) % ne) * 4 + 4));
    for (let k = 0; k <= nt; k++) s.push(...trou.sommets.slice(((meilleur + k) % nt) * 4, ((meilleur + k) % nt) * 4 + 4));
    exterieur.sommets = s;
    trou.sommets = [];
  }
}

/** Les contours de chaque région (en cellules de la tuile, sans sa bordure). */
export function construireContours(chf: ChampCompact, erreurMax: number, longueurMax: number): Contour[] {
  const { largeur: w, hauteur: h, bordure } = chf;
  const n = chf.y.length;
  const drapeaux = new Uint8Array(n);
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const c = x + z * w;
    for (let i = chf.premiere[c]!; i < chf.premiere[c]! + chf.nombre[c]!; i++) {
      const r0 = chf.region[i]!;
      if (r0 === 0 || (r0 & REGION_BORDURE)) { drapeaux[i] = 0; continue; }
      let res = 0;
      for (let dir = 0; dir < 4; dir++) {
        const a = voisine(chf, i, dir);
        const r = a !== SANS_VOISINE ? chf.region[a]! : 0;
        if (r === r0) res |= 1 << dir;
      }
      drapeaux[i] = res ^ 0xf;
    }
  }
  const contours: Contour[] = [];
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const c = x + z * w;
    for (let i = chf.premiere[c]!; i < chf.premiere[c]! + chf.nombre[c]!; i++) {
      if (drapeaux[i] === 0 || drapeaux[i] === 0xf) { drapeaux[i] = 0; continue; }
      const region = chf.region[i]!;
      if (!region || (region & REGION_BORDURE)) continue;
      const points: number[] = [];
      const simplifie: number[] = [];
      suivreContour(chf, x, z, i, drapeaux, points);
      simplifier(points, simplifie, erreurMax, longueurMax);
      retirerSegmentsDegeneres(simplifie);
      if (simplifie.length / 4 >= 3) {
        if (bordure > 0) for (let k = 0; k < simplifie.length; k += 4) { simplifie[k] -= bordure; simplifie[k + 2] -= bordure; }
        contours.push({ sommets: simplifie, region, zone: chf.zone[i]! });
      }
    }
  }
  // Les trous : rattachés au contour extérieur de leur région.
  const sens = contours.map((c) => (aire2d(c.sommets) < 0 ? -1 : 1));
  if (sens.some((s) => s < 0)) {
    const parRegion = new Map<number, { exterieur?: Contour; trous: Contour[] }>();
    contours.forEach((c, i) => {
      const r = parRegion.get(c.region) ?? { trous: [] };
      if (sens[i]! > 0) r.exterieur = c;
      else r.trous.push(c);
      parRegion.set(c.region, r);
    });
    for (const r of parRegion.values()) if (r.trous.length && r.exterieur) fusionnerTrous(r.exterieur, r.trous);
  }
  return contours.filter((c) => c.sommets.length >= 12);
}
