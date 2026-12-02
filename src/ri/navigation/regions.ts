/**
 * Le champ compact et les régions de la carte navigable (niveau 5F des jeux) : les tranches praticables et leurs
 * voisines, le rognage du rayon du marcheur, le champ de distances et les régions par ligne de partage des eaux.
 * Les algorithmes suivent ceux de Recast (recastnavigation, licence zlib, voir NOTICE), réécrits à la main.
 *
 * Module pur (sans `node:*`).
 */
import { GrilleVoxels, HAUTEUR_MAX, ZONE_NULLE, decalageX, decalageZ } from './voxels.js';

/** Une région de bordure (la marge d'une tuile) : marquée par ce bit. */
export const REGION_BORDURE = 0x8000;
/** Pas de voisine dans cette direction. */
export const SANS_VOISINE = -1;

/** Le champ compact : les tranches praticables (leur sol `y` et la place au-dessus `h`), et leurs voisines. */
export interface ChampCompact {
  largeur: number;
  hauteur: number;
  hauteurMarcheur: number;
  montee: number;
  bordure: number;
  bmin: [number, number, number];
  cs: number;
  ch: number;
  /** Par cellule : première tranche, nombre de tranches. */
  premiere: Int32Array;
  nombre: Int32Array;
  y: Int32Array;
  h: Int32Array;
  zone: Uint8Array;
  region: Int32Array;
  distance: Int32Array;
  /** Par tranche et direction : la tranche voisine (indice absolu) ou SANS_VOISINE. */
  voisines: Int32Array;
  maxRegions: number;
  maxDistance: number;
}

/** Construit le champ compact des tranches praticables. */
export function construireChampCompact(g: GrilleVoxels, hauteurMarcheur: number, montee: number, bordure: number): ChampCompact {
  const { largeur: w, hauteur: hh } = g;
  const premiere = new Int32Array(w * hh);
  const nombre = new Int32Array(w * hh);
  const ys: number[] = [], hs: number[] = [], zs: number[] = [];
  for (let c = 0; c < w * hh; c++) {
    premiere[c] = ys.length;
    for (let s = g.tetes[c]!; s !== -1; s = g.suivant[s]!) {
      if (g.zone[s] === ZONE_NULLE) continue;
      const bas = g.smax[s]!;
      const haut = g.suivant[s] !== -1 ? g.smin[g.suivant[s]!]! : HAUTEUR_MAX;
      ys.push(Math.max(0, Math.min(HAUTEUR_MAX, bas)));
      hs.push(Math.max(0, Math.min(HAUTEUR_MAX, haut - bas)));
      zs.push(g.zone[s]!);
    }
    nombre[c] = ys.length - premiere[c]!;
  }
  const n = ys.length;
  const chf: ChampCompact = {
    largeur: w, hauteur: hh, hauteurMarcheur, montee, bordure,
    bmin: [g.bmin[0], g.bmin[1], g.bmin[2]], cs: g.cs, ch: g.ch,
    premiere, nombre,
    y: Int32Array.from(ys), h: Int32Array.from(hs), zone: Uint8Array.from(zs),
    region: new Int32Array(n), distance: new Int32Array(n),
    voisines: new Int32Array(n * 4).fill(SANS_VOISINE),
    maxRegions: 0, maxDistance: 0,
  };
  for (let z = 0; z < hh; z++) {
    for (let x = 0; x < w; x++) {
      const c = x + z * w;
      for (let i = premiere[c]!; i < premiere[c]! + nombre[c]!; i++) {
        for (let dir = 0; dir < 4; dir++) {
          const nx = x + decalageX(dir), nz = z + decalageZ(dir);
          if (nx < 0 || nz < 0 || nx >= w || nz >= hh) continue;
          const nc = nx + nz * w;
          for (let k = premiere[nc]!; k < premiere[nc]! + nombre[nc]!; k++) {
            const bas = Math.max(chf.y[i]!, chf.y[k]!);
            const haut = Math.min(chf.y[i]! + chf.h[i]!, chf.y[k]! + chf.h[k]!);
            if (haut - bas >= hauteurMarcheur && Math.abs(chf.y[k]! - chf.y[i]!) <= montee) {
              chf.voisines[i * 4 + dir] = k;
              break;
            }
          }
        }
      }
    }
  }
  return chf;
}

const voisine = (chf: ChampCompact, i: number, dir: number): number => chf.voisines[i * 4 + dir]!;

/** Les deux passes de la transformée de distance (orthogonale + 2, diagonale + 3). */
function passesDistance(chf: ChampCompact, dist: Int32Array, plafond: number): void {
  const { largeur: w, hauteur: h } = chf;
  for (let z = 0; z < h; z++) {
    for (let x = 0; x < w; x++) {
      const c = x + z * w;
      for (let i = chf.premiere[c]!; i < chf.premiere[c]! + chf.nombre[c]!; i++) {
        let a = voisine(chf, i, 0);
        if (a !== SANS_VOISINE) {
          dist[i] = Math.min(dist[i]!, Math.min(dist[a]! + 2, plafond));
          const aa = voisine(chf, a, 3);
          if (aa !== SANS_VOISINE) dist[i] = Math.min(dist[i]!, Math.min(dist[aa]! + 3, plafond));
        }
        a = voisine(chf, i, 3);
        if (a !== SANS_VOISINE) {
          dist[i] = Math.min(dist[i]!, Math.min(dist[a]! + 2, plafond));
          const aa = voisine(chf, a, 2);
          if (aa !== SANS_VOISINE) dist[i] = Math.min(dist[i]!, Math.min(dist[aa]! + 3, plafond));
        }
      }
    }
  }
  for (let z = h - 1; z >= 0; z--) {
    for (let x = w - 1; x >= 0; x--) {
      const c = x + z * w;
      for (let i = chf.premiere[c]!; i < chf.premiere[c]! + chf.nombre[c]!; i++) {
        let a = voisine(chf, i, 2);
        if (a !== SANS_VOISINE) {
          dist[i] = Math.min(dist[i]!, Math.min(dist[a]! + 2, plafond));
          const aa = voisine(chf, a, 1);
          if (aa !== SANS_VOISINE) dist[i] = Math.min(dist[i]!, Math.min(dist[aa]! + 3, plafond));
        }
        a = voisine(chf, i, 1);
        if (a !== SANS_VOISINE) {
          dist[i] = Math.min(dist[i]!, Math.min(dist[a]! + 2, plafond));
          const aa = voisine(chf, a, 0);
          if (aa !== SANS_VOISINE) dist[i] = Math.min(dist[i]!, Math.min(dist[aa]! + 3, plafond));
        }
      }
    }
  }
}

/** Rogne le rayon du marcheur (en cellules) autour de ce qui n'est pas praticable. */
export function rognerRayon(chf: ChampCompact, rayon: number): void {
  const n = chf.y.length;
  const dist = new Int32Array(n).fill(255);
  for (let i = 0; i < n; i++) {
    if (chf.zone[i] === ZONE_NULLE) {
      dist[i] = 0;
      continue;
    }
    let nc = 0;
    for (let dir = 0; dir < 4; dir++) {
      const a = voisine(chf, i, dir);
      if (a !== SANS_VOISINE && chf.zone[a] !== ZONE_NULLE) nc++;
    }
    if (nc !== 4) dist[i] = 0;
  }
  passesDistance(chf, dist, 255);
  const seuil = rayon * 2;
  for (let i = 0; i < n; i++) if (dist[i]! < seuil) chf.zone[i] = ZONE_NULLE;
}

/** Le champ de distances au bord (adouci), qui guide la ligne de partage des eaux. */
export function construireChampDistances(chf: ChampCompact): void {
  const n = chf.y.length;
  const src = new Int32Array(n).fill(0xffff);
  for (let i = 0; i < n; i++) {
    let nc = 0;
    for (let dir = 0; dir < 4; dir++) {
      const a = voisine(chf, i, dir);
      if (a !== SANS_VOISINE && chf.zone[a] === chf.zone[i]) nc++;
    }
    if (nc !== 4) src[i] = 0;
  }
  passesDistance(chf, src, 0xffff);
  let maxD = 0;
  for (let i = 0; i < n; i++) maxD = Math.max(maxD, src[i]!);
  // Flou 3 × 3 (seuil 1).
  const dst = new Int32Array(n);
  const seuil = 2;
  for (let i = 0; i < n; i++) {
    const cd = src[i]!;
    if (cd <= seuil) {
      dst[i] = cd;
      continue;
    }
    let d = cd;
    for (let dir = 0; dir < 4; dir++) {
      const a = voisine(chf, i, dir);
      if (a !== SANS_VOISINE) {
        d += src[a]!;
        const a2 = voisine(chf, a, (dir + 1) & 3);
        d += a2 !== SANS_VOISINE ? src[a2]! : cd;
      } else d += cd * 2;
    }
    dst[i] = Math.floor((d + 5) / 9);
  }
  chf.distance = dst;
  chf.maxDistance = maxD;
}

interface Entree { x: number; z: number; i: number }

/** Les régions par ligne de partage des eaux ; les petites régions fusionnées ou retirées. */
export function construireRegions(chf: ChampCompact, aireMin: number, aireFusion: number): void {
  const { largeur: w, hauteur: h, bordure } = chf;
  const n = chf.y.length;
  const reg = new Int32Array(n);
  const dist = new Int32Array(n);
  let regionId = 1;
  let niveau = (chf.maxDistance + 1) & ~1;
  const iterationsExpansion = 8;
  const peindre = (minx: number, maxx: number, minz: number, maxz: number, id: number) => {
    for (let z = minz; z < maxz; z++) for (let x = minx; x < maxx; x++) {
      const c = x + z * w;
      for (let i = chf.premiere[c]!; i < chf.premiere[c]! + chf.nombre[c]!; i++) if (chf.zone[i] !== ZONE_NULLE) reg[i] = id;
    }
  };
  if (bordure > 0) {
    const bw = Math.min(w, bordure), bh = Math.min(h, bordure);
    peindre(0, bw, 0, h, regionId++ | REGION_BORDURE);
    peindre(w - bw, w, 0, h, regionId++ | REGION_BORDURE);
    peindre(0, w, 0, bh, regionId++ | REGION_BORDURE);
    peindre(0, w, h - bh, h, regionId++ | REGION_BORDURE);
  }
  const NB = 8;
  const piles: Entree[][] = Array.from({ length: NB }, () => []);
  const pile: Entree[] = [];
  let sId = -1;
  while (niveau > 0) {
    niveau = niveau >= 2 ? niveau - 2 : 0;
    sId = (sId + 1) & (NB - 1);
    if (sId === 0) trierParNiveau(chf, reg, niveau, piles);
    else for (const e of piles[sId - 1]!) if (e.i >= 0 && reg[e.i] === 0) piles[sId]!.push(e);
    etendre(chf, reg, dist, iterationsExpansion, niveau, piles[sId]!, false);
    for (const e of piles[sId]!) {
      if (e.i >= 0 && reg[e.i] === 0) {
        if (inonder(chf, reg, dist, e.x, e.z, e.i, niveau, regionId, pile)) regionId++;
      }
    }
  }
  etendre(chf, reg, dist, iterationsExpansion * 8, 0, pile, true);
  chf.maxRegions = fusionnerEtFiltrer(chf, reg, aireMin, aireFusion, regionId);
  chf.region = reg;
}

function trierParNiveau(chf: ChampCompact, reg: Int32Array, niveauDepart: number, piles: Entree[][]): void {
  const depart = niveauDepart >> 1;
  for (const p of piles) p.length = 0;
  const { largeur: w, hauteur: h } = chf;
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const c = x + z * w;
    for (let i = chf.premiere[c]!; i < chf.premiere[c]! + chf.nombre[c]!; i++) {
      if (chf.zone[i] === ZONE_NULLE || reg[i] !== 0) continue;
      const lvl = chf.distance[i]! >> 1;
      let s = depart - lvl;
      if (s >= piles.length) continue;
      if (s < 0) s = 0;
      piles[s]!.push({ x, z, i });
    }
  }
}

function etendre(chf: ChampCompact, reg: Int32Array, dist: Int32Array, maxIter: number, niveau: number, pile: Entree[], remplir: boolean): void {
  const { largeur: w, hauteur: h } = chf;
  if (remplir) {
    pile.length = 0;
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      const c = x + z * w;
      for (let i = chf.premiere[c]!; i < chf.premiere[c]! + chf.nombre[c]!; i++) {
        if (chf.distance[i]! >= niveau && reg[i] === 0 && chf.zone[i] !== ZONE_NULLE) pile.push({ x, z, i });
      }
    }
  } else {
    for (const e of pile) if (e.i >= 0 && reg[e.i] !== 0) e.i = -1;
  }
  let iter = 0;
  const sales: number[] = [];
  while (pile.length > 0) {
    let echecs = 0;
    sales.length = 0;
    for (const e of pile) {
      if (e.i < 0) {
        echecs++;
        continue;
      }
      const i = e.i;
      let r = reg[i]!;
      let d2 = 0xffff;
      const zone = chf.zone[i];
      for (let dir = 0; dir < 4; dir++) {
        const a = voisine(chf, i, dir);
        if (a === SANS_VOISINE || chf.zone[a] !== zone) continue;
        if (reg[a]! > 0 && (reg[a]! & REGION_BORDURE) === 0 && dist[a]! + 2 < d2) {
          r = reg[a]!;
          d2 = dist[a]! + 2;
        }
      }
      if (r) {
        e.i = -1;
        sales.push(i, r, d2);
      } else echecs++;
    }
    for (let k = 0; k < sales.length; k += 3) {
      reg[sales[k]!] = sales[k + 1]!;
      dist[sales[k]!] = sales[k + 2]!;
    }
    if (echecs === pile.length) break;
    if (niveau > 0 && ++iter >= maxIter) break;
  }
}

function inonder(chf: ChampCompact, reg: Int32Array, dist: Int32Array, x: number, z: number, i: number, niveau: number, r: number, pile: Entree[]): boolean {
  const zone = chf.zone[i];
  pile.length = 0;
  pile.push({ x, z, i });
  reg[i] = r;
  dist[i] = 0;
  const lev = niveau >= 2 ? niveau - 2 : 0;
  let compte = 0;
  while (pile.length > 0) {
    const { x: cx, z: cz, i: ci } = pile.pop()!;
    let ar = 0;
    for (let dir = 0; dir < 4; dir++) {
      const a = voisine(chf, ci, dir);
      if (a === SANS_VOISINE || chf.zone[a] !== zone) continue;
      const nr = reg[a]!;
      if (nr & REGION_BORDURE) continue;
      if (nr !== 0 && nr !== r) {
        ar = nr;
        break;
      }
      const a2 = voisine(chf, a, (dir + 1) & 3);
      if (a2 !== SANS_VOISINE) {
        if (chf.zone[a2] !== zone) continue;
        const nr2 = reg[a2]!;
        if (nr2 !== 0 && nr2 !== r) {
          ar = nr2;
          break;
        }
      }
    }
    if (ar !== 0) {
      reg[ci] = 0;
      continue;
    }
    compte++;
    for (let dir = 0; dir < 4; dir++) {
      const a = voisine(chf, ci, dir);
      if (a === SANS_VOISINE || chf.zone[a] !== zone) continue;
      if (chf.distance[a]! >= lev && reg[a] === 0) {
        reg[a] = r;
        dist[a] = 0;
        pile.push({ x: cx + decalageX(dir), z: cz + decalageZ(dir), i: a });
      }
    }
  }
  return compte > 0;
}

interface Region {
  nombre: number;
  id: number;
  zone: number;
  remap: boolean;
  visitee: boolean;
  chevauche: boolean;
  connexions: number[];
  planchers: number[];
}

function bordSolide(chf: ChampCompact, reg: Int32Array, i: number, dir: number): boolean {
  const a = voisine(chf, i, dir);
  const r = a !== SANS_VOISINE ? reg[a]! : 0;
  return r !== reg[i];
}

function suivreContourRegion(chf: ChampCompact, reg: Int32Array, x: number, z: number, i: number, dir: number, cont: number[]): void {
  const dirDepart = dir, iDepart = i;
  let regCourante = 0;
  const a0 = voisine(chf, i, dir);
  if (a0 !== SANS_VOISINE) regCourante = reg[a0]!;
  cont.push(regCourante);
  let iter = 0;
  while (++iter < 40000) {
    if (bordSolide(chf, reg, i, dir)) {
      const a = voisine(chf, i, dir);
      const r = a !== SANS_VOISINE ? reg[a]! : 0;
      if (r !== regCourante) {
        regCourante = r;
        cont.push(regCourante);
      }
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
  if (cont.length > 1) {
    for (let j = 0; j < cont.length;) {
      const nj = (j + 1) % cont.length;
      if (cont[j] === cont[nj]) cont.splice(j, 1);
      else j++;
    }
  }
}

function retirerVoisinesAdjacentes(r: Region): void {
  for (let i = 0; i < r.connexions.length && r.connexions.length > 1;) {
    const ni = (i + 1) % r.connexions.length;
    if (r.connexions[i] === r.connexions[ni]) r.connexions.splice(i, 1);
    else i++;
  }
}

function remplacerVoisine(r: Region, ancien: number, nouveau: number): void {
  let change = false;
  for (let i = 0; i < r.connexions.length; i++) if (r.connexions[i] === ancien) { r.connexions[i] = nouveau; change = true; }
  for (let i = 0; i < r.planchers.length; i++) if (r.planchers[i] === ancien) r.planchers[i] = nouveau;
  if (change) retirerVoisinesAdjacentes(r);
}

function peutFusionner(a: Region, b: Region): boolean {
  if (a.zone !== b.zone) return false;
  let n = 0;
  for (const c of a.connexions) if (c === b.id) n++;
  if (n > 1) return false;
  return !a.planchers.includes(b.id);
}

function ajouterPlancher(r: Region, id: number): void {
  if (!r.planchers.includes(id)) r.planchers.push(id);
}

function fusionner(a: Region, b: Region): boolean {
  const aid = a.id, bid = b.id;
  const acon = a.connexions.slice(), bcon = b.connexions;
  const insa = acon.indexOf(bid);
  if (insa === -1) return false;
  const insb = bcon.indexOf(aid);
  if (insb === -1) return false;
  a.connexions = [];
  for (let i = 0; i < acon.length - 1; i++) a.connexions.push(acon[(insa + 1 + i) % acon.length]!);
  for (let i = 0; i < bcon.length - 1; i++) a.connexions.push(bcon[(insb + 1 + i) % bcon.length]!);
  retirerVoisinesAdjacentes(a);
  for (const f of b.planchers) ajouterPlancher(a, f);
  a.nombre += b.nombre;
  b.nombre = 0;
  b.connexions = [];
  return true;
}

function fusionnerEtFiltrer(chf: ChampCompact, reg: Int32Array, aireMin: number, aireFusion: number, maxRegionId: number): number {
  const { largeur: w, hauteur: h } = chf;
  const nreg = maxRegionId + 1;
  const regions: Region[] = Array.from({ length: nreg }, (_, i) => ({ nombre: 0, id: i, zone: 0, remap: false, visitee: false, chevauche: false, connexions: [], planchers: [] }));
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const c = x + z * w;
    for (let i = chf.premiere[c]!; i < chf.premiere[c]! + chf.nombre[c]!; i++) {
      const r = reg[i]!;
      if (r === 0 || r >= nreg) continue;
      const region = regions[r]!;
      region.nombre++;
      for (let j = chf.premiere[c]!; j < chf.premiere[c]! + chf.nombre[c]!; j++) {
        if (i === j) continue;
        const plancher = reg[j]!;
        if (plancher === 0 || plancher >= nreg) continue;
        if (plancher === r) region.chevauche = true;
        ajouterPlancher(region, plancher);
      }
      if (region.connexions.length > 0) continue;
      region.zone = chf.zone[i]!;
      let ndir = -1;
      for (let dir = 0; dir < 4; dir++) if (bordSolide(chf, reg, i, dir)) { ndir = dir; break; }
      if (ndir !== -1) suivreContourRegion(chf, reg, x, z, i, ndir, region.connexions);
    }
  }
  // Les régions trop petites, et qui ne touchent pas le bord d'une tuile, sont retirées.
  for (let i = 0; i < nreg; i++) {
    const region = regions[i]!;
    if (region.id === 0 || (region.id & REGION_BORDURE) || region.nombre === 0 || region.visitee) continue;
    let toucheBord = false, total = 0;
    const pile = [i];
    const trace: number[] = [];
    region.visitee = true;
    while (pile.length) {
      const ri = pile.pop()!;
      const cr = regions[ri]!;
      total += cr.nombre;
      trace.push(ri);
      for (const c of cr.connexions) {
        if (c & REGION_BORDURE) { toucheBord = true; continue; }
        const v = regions[c]!;
        if (v.visitee || v.id === 0 || (v.id & REGION_BORDURE)) continue;
        pile.push(v.id);
        v.visitee = true;
      }
    }
    if (total < aireMin && !toucheBord) for (const t of trace) { regions[t]!.nombre = 0; regions[t]!.id = 0; }
  }
  // Les petites régions fusionnées à leur plus petite voisine.
  let fusions: number;
  do {
    fusions = 0;
    for (let i = 0; i < nreg; i++) {
      const region = regions[i]!;
      if (region.id === 0 || (region.id & REGION_BORDURE) || region.chevauche || region.nombre === 0) continue;
      if (region.nombre > aireFusion && region.connexions.includes(0)) continue;
      let plusPetite = 0xfffffff, cible = region.id;
      for (const c of region.connexions) {
        if (c & REGION_BORDURE) continue;
        const m = regions[c]!;
        if (m.id === 0 || (m.id & REGION_BORDURE) || m.chevauche) continue;
        if (m.nombre < plusPetite && peutFusionner(region, m) && peutFusionner(m, region)) {
          plusPetite = m.nombre;
          cible = m.id;
        }
      }
      if (cible !== region.id) {
        const ancien = region.id;
        if (fusionner(regions[cible]!, region)) {
          for (const r of regions) {
            if (r.id === 0 || (r.id & REGION_BORDURE)) continue;
            if (r.id === ancien) r.id = cible;
            remplacerVoisine(r, ancien, cible);
          }
          fusions++;
        }
      }
    }
  } while (fusions > 0);
  // Les numéros resserrés.
  for (const r of regions) r.remap = r.id !== 0 && (r.id & REGION_BORDURE) === 0;
  let gen = 0;
  for (let i = 0; i < nreg; i++) {
    if (!regions[i]!.remap) continue;
    const ancien = regions[i]!.id;
    const nouveau = ++gen;
    for (let j = i; j < nreg; j++) if (regions[j]!.id === ancien) { regions[j]!.id = nouveau; regions[j]!.remap = false; }
  }
  for (let i = 0; i < reg.length; i++) if ((reg[i]! & REGION_BORDURE) === 0) reg[i] = regions[reg[i]!]!.id;
  return gen;
}
