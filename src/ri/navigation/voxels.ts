/**
 * Les voxels de la carte navigable (niveau 5F des jeux) : les triangles pixellisés en colonnes de cellules, puis les
 * filtres (petites marches, rebords, plafonds trop bas). Les algorithmes suivent ceux de Recast (recastnavigation,
 * licence zlib, voir NOTICE), réécrits à la main.
 *
 * Repère d'une grille : x et z en cellules (taille `cs`), y en tranches (hauteur `ch`) au-dessus de `bmin[1]`.
 *
 * Module pur (sans `node:*`).
 */
import type { SolideNav } from './geometrie.js';

/** Une cellule sans rien de praticable. */
export const ZONE_NULLE = 0;
/** Une cellule praticable. */
export const ZONE_PRATICABLE = 63;
export const HAUTEUR_MAX = 0xffff;

/** Une grille de colonnes de tranches pleines (un « heightfield » de Recast). */
export class GrilleVoxels {
  readonly tetes: Int32Array;
  smin: number[] = [];
  smax: number[] = [];
  zone: number[] = [];
  suivant: number[] = [];
  private libres: number[] = [];

  constructor(
    readonly largeur: number,
    readonly hauteur: number,
    readonly bmin: readonly [number, number, number],
    readonly bmax: readonly [number, number, number],
    readonly cs: number,
    readonly ch: number,
    /** La première cellule de la grille, en cellules depuis l'origine du monde (les lignes tombent sur des multiples exacts). */
    readonly origine: readonly [number, number] = [Math.round(bmin[0] / cs), Math.round(bmin[2] / cs)],
  ) {
    this.tetes = new Int32Array(largeur * hauteur).fill(-1);
  }

  private nouvelle(smin: number, smax: number, zone: number): number {
    const i = this.libres.length ? this.libres.pop()! : this.smin.length;
    this.smin[i] = smin;
    this.smax[i] = smax;
    this.zone[i] = zone;
    this.suivant[i] = -1;
    return i;
  }

  /** Ajoute une tranche [smin, smax] à la colonne (x, z), fusionnée avec celles qu'elle touche. */
  ajouter(x: number, z: number, smin: number, smax: number, zone: number, seuilFusion: number): void {
    const idx = x + z * this.largeur;
    const s = this.nouvelle(smin, smax, zone);
    let prec = -1;
    let cur = this.tetes[idx]!;
    while (cur !== -1) {
      if (this.smin[cur]! > this.smax[s]!) break;
      if (this.smax[cur]! < this.smin[s]!) {
        prec = cur;
        cur = this.suivant[cur]!;
        continue;
      }
      if (this.smin[cur]! < this.smin[s]!) this.smin[s] = this.smin[cur]!;
      if (this.smax[cur]! > this.smax[s]!) this.smax[s] = this.smax[cur]!;
      if (Math.abs(this.smax[s]! - this.smax[cur]!) <= seuilFusion) this.zone[s] = Math.max(this.zone[s]!, this.zone[cur]!);
      const apres = this.suivant[cur]!;
      this.libres.push(cur);
      if (prec !== -1) this.suivant[prec] = apres;
      else this.tetes[idx] = apres;
      cur = apres;
    }
    if (prec !== -1) {
      this.suivant[s] = this.suivant[prec]!;
      this.suivant[prec] = s;
    } else {
      this.suivant[s] = this.tetes[idx]!;
      this.tetes[idx] = s;
    }
  }
}

/** Découpe un polygone (x, y, z à plat) par la droite `axe = x` : `dessous` reçoit la part < x, `dessus` le reste. */
function diviser(entree: number[], dessous: number[], dessus: number[], x: number, axe: number): void {
  dessous.length = 0;
  dessus.length = 0;
  const n = entree.length / 3;
  const d: number[] = [];
  for (let i = 0; i < n; i++) d[i] = x - entree[i * 3 + axe]!;
  for (let i = 0, j = n - 1; i < n; j = i, i++) {
    const ina = d[j]! >= 0;
    const inb = d[i]! >= 0;
    if (ina !== inb) {
      const s = d[j]! / (d[j]! - d[i]!);
      for (let k = 0; k < 3; k++) {
        const v = entree[j * 3 + k]! + (entree[i * 3 + k]! - entree[j * 3 + k]!) * s;
        dessous.push(v);
        dessus.push(v);
      }
      if (d[i]! > 0) dessous.push(entree[i * 3]!, entree[i * 3 + 1]!, entree[i * 3 + 2]!);
      else if (d[i]! < 0) dessus.push(entree[i * 3]!, entree[i * 3 + 1]!, entree[i * 3 + 2]!);
    } else {
      if (d[i]! >= 0) {
        dessous.push(entree[i * 3]!, entree[i * 3 + 1]!, entree[i * 3 + 2]!);
        if (d[i]! !== 0) continue;
      }
      dessus.push(entree[i * 3]!, entree[i * 3 + 1]!, entree[i * 3 + 2]!);
    }
  }
}

/**
 * Pixellise un triangle : `rendu(x, z, smin, smax)` reçoit chaque morceau de triangle dans une colonne, en tranches
 * (déjà bornées à la grille).
 */
function pixelliserTriangle(g: GrilleVoxels, v: number[], rendu: (x: number, z: number, smin: number, smax: number) => void, sansDegeneres = false): void {
  const { bmin, bmax, cs, ch, largeur: w, hauteur: h } = g;
  const [ox, oz] = g.origine;
  const ich = 1 / ch;
  const by = bmax[1] - bmin[1];
  let minx = v[0]!, maxx = v[0]!, miny = v[1]!, maxy = v[1]!, minz = v[2]!, maxz = v[2]!;
  for (let k = 1; k < 3; k++) {
    minx = Math.min(minx, v[k * 3]!); maxx = Math.max(maxx, v[k * 3]!);
    miny = Math.min(miny, v[k * 3 + 1]!); maxy = Math.max(maxy, v[k * 3 + 1]!);
    minz = Math.min(minz, v[k * 3 + 2]!); maxz = Math.max(maxz, v[k * 3 + 2]!);
  }
  if (minx > bmax[0] || maxx < bmin[0] || miny > bmax[1] || maxy < bmin[1] || minz > bmax[2] || maxz < bmin[2]) return;
  let z0 = Math.floor(minz / cs) - oz;
  let z1 = Math.floor(maxz / cs) - oz;
  z0 = Math.max(-1, Math.min(h - 1, z0));
  z1 = Math.max(0, Math.min(h - 1, z1));
  let entree = v.slice();
  const ligne: number[] = [], reste: number[] = [], morceau: number[] = [], reste2: number[] = [];
  for (let z = z0; z <= z1; z++) {
    diviser(entree, ligne, reste, (oz + z + 1) * cs, 2);
    entree = reste.slice();
    if (ligne.length < 9 || z < 0) continue;
    let lx = ligne[0]!, hx = ligne[0]!;
    for (let i = 3; i < ligne.length; i += 3) {
      lx = Math.min(lx, ligne[i]!);
      hx = Math.max(hx, ligne[i]!);
    }
    let x0 = Math.floor(lx / cs) - ox;
    let x1 = Math.floor(hx / cs) - ox;
    if (x1 < 0 || x0 >= w) continue;
    x0 = Math.max(-1, Math.min(w - 1, x0));
    x1 = Math.max(0, Math.min(w - 1, x1));
    let rangee = ligne.slice();
    for (let x = x0; x <= x1; x++) {
      diviser(rangee, morceau, reste2, (ox + x + 1) * cs, 0);
      rangee = reste2.slice();
      if (morceau.length < 9 || x < 0) continue;
      // Un morceau sans surface (posé sur la ligne d'une cellule) : rien pour un triangle qu'on peut fouler, ni pour un
      // solide plein (ses colonnes ont toutes un morceau du dessus ou du dessous qui a une surface).
      if (sansDegeneres) {
        let aire = 0;
        const n = morceau.length / 3;
        for (let i = 0, j = n - 1; i < n; j = i++) aire += morceau[j * 3]! * morceau[i * 3 + 2]! - morceau[i * 3]! * morceau[j * 3 + 2]!;
        if (Math.abs(aire) < 1e-9 * cs * cs) continue;
      }
      let smin = morceau[1]!, smax = morceau[1]!;
      for (let i = 4; i < morceau.length; i += 3) {
        smin = Math.min(smin, morceau[i]!);
        smax = Math.max(smax, morceau[i]!);
      }
      smin -= bmin[1];
      smax -= bmin[1];
      if (smax < 0 || smin > by) continue;
      if (smin < 0) smin = 0;
      if (smax > by) smax = by;
      // Le bruit des flottants (1,1 / 0,1 = 11,000000000000002) ne fait pas monter d'une tranche.
      const ismin = Math.max(0, Math.min(HAUTEUR_MAX, Math.floor(smin * ich + 1e-6)));
      const ismax = Math.max(ismin + 1, Math.min(HAUTEUR_MAX, Math.ceil(smax * ich - 1e-6)));
      rendu(x, z, ismin, ismax);
    }
  }
}

/** Vrai si la normale du triangle (b − a) × (c − a) monte assez pour qu'on y marche. */
function praticable(v: number[], cosPente: number): boolean {
  const e0 = [v[3]! - v[0]!, v[4]! - v[1]!, v[5]! - v[2]!];
  const e1 = [v[6]! - v[0]!, v[7]! - v[1]!, v[8]! - v[2]!];
  const nx = e0[1]! * e1[2]! - e0[2]! * e1[1]!;
  const ny = e0[2]! * e1[0]! - e0[0]! * e1[2]!;
  const nz = e0[0]! * e1[1]! - e0[1]! * e1[0]!;
  const l = Math.hypot(nx, ny, nz);
  return l > 0 && ny / l > cosPente;
}

/**
 * Pixellise un solide dans la grille. Un solide plein remplit chaque colonne de son point le plus bas (ou de son fond)
 * à son point le plus haut ; le dessus est praticable si le triangle qui l'atteint l'est. Un modèle ajoute chaque
 * morceau de surface, comme Recast.
 */
export function pixelliserSolide(g: GrilleVoxels, s: SolideNav, cosPente: number, seuilFusion: number): void {
  const v = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  if (!s.plein) {
    for (let t = 0; t < s.indices.length; t += 3) {
      for (let k = 0; k < 3; k++) {
        const i = s.indices[t + k]! * 3;
        v[k * 3] = s.sommets[i]!; v[k * 3 + 1] = s.sommets[i + 1]!; v[k * 3 + 2] = s.sommets[i + 2]!;
      }
      const zone = praticable(v, cosPente) ? ZONE_PRATICABLE : ZONE_NULLE;
      pixelliserTriangle(g, v, (x, z, smin, smax) => g.ajouter(x, z, smin, smax, zone, seuilFusion), zone === ZONE_PRATICABLE);
    }
    return;
  }
  // Plein : le plus bas, le plus haut et la zone du dessus de chaque colonne touchée.
  const colonnes = new Map<number, [number, number, number]>();
  for (let t = 0; t < s.indices.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const i = s.indices[t + k]! * 3;
      v[k * 3] = s.sommets[i]!; v[k * 3 + 1] = s.sommets[i + 1]!; v[k * 3 + 2] = s.sommets[i + 2]!;
    }
    const zone = praticable(v, cosPente) ? ZONE_PRATICABLE : ZONE_NULLE;
    pixelliserTriangle(g, v, (x, z, smin, smax) => {
      const cle = x + z * g.largeur;
      const c = colonnes.get(cle);
      if (!c) {
        colonnes.set(cle, [smin, smax, zone]);
        return;
      }
      if (smin < c[0]) c[0] = smin;
      if (smax > c[1] + seuilFusion) {
        c[1] = smax;
        c[2] = zone;
      } else if (smax >= c[1] - seuilFusion) {
        if (smax > c[1]) c[1] = smax;
        c[2] = Math.max(c[2], zone);
      }
    }, true);
  }
  const fond = s.fond === undefined ? undefined : Math.max(0, Math.floor((s.fond - g.bmin[1]) / g.ch));
  for (const [cle, [smin, smax, zone]] of colonnes) {
    const x = cle % g.largeur, z = Math.floor(cle / g.largeur);
    g.ajouter(x, z, fond === undefined ? smin : Math.min(fond, smin), smax, zone, seuilFusion);
  }
}

const DX = [-1, 0, 1, 0];
const DZ = [0, 1, 0, -1];
export const decalageX = (dir: number): number => DX[dir]!;
export const decalageZ = (dir: number): number => DZ[dir]!;

/** Un obstacle non praticable juste au-dessus d'une surface praticable (une marche) devient praticable. */
export function filtrerPetitsObstacles(g: GrilleVoxels, montee: number): void {
  for (let i = 0; i < g.tetes.length; i++) {
    let prec = -1, precPraticable = false, precZone = ZONE_NULLE;
    for (let s = g.tetes[i]!; s !== -1; s = g.suivant[s]!) {
      const praticableIci = g.zone[s] !== ZONE_NULLE;
      if (!praticableIci && precPraticable && Math.abs(g.smax[s]! - g.smax[prec]!) <= montee) g.zone[s] = precZone;
      precPraticable = praticableIci;
      precZone = g.zone[s]!;
      prec = s;
    }
  }
}

/** Les rebords : une tranche praticable dont un voisin tombe plus bas que la hauteur de marche n'est plus praticable. */
export function filtrerRebords(g: GrilleVoxels, hauteurMarcheur: number, montee: number): void {
  const { largeur: w, hauteur: h } = g;
  for (let z = 0; z < h; z++) {
    for (let x = 0; x < w; x++) {
      for (let s = g.tetes[x + z * w]!; s !== -1; s = g.suivant[s]!) {
        if (g.zone[s] === ZONE_NULLE) continue;
        const bas = g.smax[s]!;
        const haut = g.suivant[s] !== -1 ? g.smin[g.suivant[s]!]! : HAUTEUR_MAX;
        let minh = HAUTEUR_MAX;
        let asmin = g.smax[s]!, asmax = g.smax[s]!;
        for (let dir = 0; dir < 4; dir++) {
          const dx = x + DX[dir]!, dz = z + DZ[dir]!;
          if (dx < 0 || dz < 0 || dx >= w || dz >= h) {
            minh = Math.min(minh, -montee - bas);
            continue;
          }
          let ns = g.tetes[dx + dz * w]!;
          let nbas = -montee;
          let nhaut = ns !== -1 ? g.smin[ns]! : HAUTEUR_MAX;
          if (Math.min(haut, nhaut) - Math.max(bas, nbas) > hauteurMarcheur) minh = Math.min(minh, nbas - bas);
          for (; ns !== -1; ns = g.suivant[ns]!) {
            nbas = g.smax[ns]!;
            nhaut = g.suivant[ns] !== -1 ? g.smin[g.suivant[ns]!]! : HAUTEUR_MAX;
            if (Math.min(haut, nhaut) - Math.max(bas, nbas) > hauteurMarcheur) {
              minh = Math.min(minh, nbas - bas);
              if (Math.abs(nbas - bas) <= montee) {
                if (nbas < asmin) asmin = nbas;
                if (nbas > asmax) asmax = nbas;
              }
            }
          }
        }
        if (minh < -montee) g.zone[s] = ZONE_NULLE;
        else if (asmax - asmin > montee) g.zone[s] = ZONE_NULLE;
      }
    }
  }
}

/** Les plafonds trop bas : moins de place au-dessus que la hauteur du marcheur. */
export function filtrerPlafondsBas(g: GrilleVoxels, hauteurMarcheur: number): void {
  for (let i = 0; i < g.tetes.length; i++) {
    for (let s = g.tetes[i]!; s !== -1; s = g.suivant[s]!) {
      const bas = g.smax[s]!;
      const haut = g.suivant[s] !== -1 ? g.smin[g.suivant[s]!]! : HAUTEUR_MAX;
      if (haut - bas <= hauteurMarcheur) g.zone[s] = ZONE_NULLE;
    }
  }
}
