/**
 * La construction d'une carte navigable en tuiles (niveau 5F des jeux) : pour chaque tuile d'une grille alignée sur
 * l'origine du monde, les solides qui la touchent (avec une bordure) sont pixellisés, filtrés, rognés, découpés en
 * régions, puis en contours et en polygones convexes. Les arêtes posées sur le bord d'une tuile se raccordent à celles
 * de ses voisines à l'exécution.
 *
 * Module pur (sans `node:*`).
 */
import type { SolideNav } from './geometrie.js';
import { GrilleVoxels, filtrerPetitsObstacles, filtrerPlafondsBas, filtrerRebords, pixelliserSolide } from './voxels.js';
import { construireChampCompact, construireChampDistances, construireRegions, rognerRayon } from './regions.js';
import { construireContours } from './contours.js';
import { construirePolygones } from './polygones.js';
import type { CarteNav, TuileNav } from './hnav.js';

/** Le marcheur et ses réglages (en mètres et en degrés). */
export interface Marcheur {
  hauteur: number;
  rayon: number;
  pente: number;
  marche: number;
}

/** Les réglages d'une construction, dérivés du marcheur et de l'étendue du monde. */
export interface Reglages {
  cs: number;
  ch: number;
  /** En cellules. */
  tailleTuile: number;
  bordure: number;
  hauteurMarcheur: number;
  montee: number;
  rayon: number;
  cosPente: number;
  erreurMax: number;
  longueurMax: number;
  aireMin: number;
  aireFusion: number;
  /** L'altitude la plus basse et la plus haute du monde (communes à la scène et à ses morceaux). */
  ymin: number;
  ymax: number;
}

export const CELLULES_PAR_TUILE = 128;
/** Au plus tant de cellules sur le plus grand côté du monde : au-delà, les cellules grandissent. */
export const CELLULES_MAX = 4096;

export interface Boite { min: [number, number, number]; max: [number, number, number] }

/** La boîte qui contient des solides. */
export function boiteDe(solides: SolideNav[]): Boite | undefined {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const s of solides) {
    for (let i = 0; i < s.sommets.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k]!, s.sommets[i + k]!);
        max[k] = Math.max(max[k]!, s.sommets[i + k]!);
      }
    }
    if (s.fond !== undefined) min[1] = Math.min(min[1], s.fond);
  }
  return Number.isFinite(min[0]) ? { min, max } : undefined;
}

/** Les réglages pour un marcheur dans un monde de cette étendue. */
export function reglagesPour(m: Marcheur, boite: Boite): Reglages {
  const etendue = Math.max(boite.max[0] - boite.min[0], boite.max[2] - boite.min[2], 1);
  const cs = Math.max(m.rayon / 2, 0.05, etendue / CELLULES_MAX);
  const ch = cs / 2;
  const rayon = Math.max(1, Math.ceil(m.rayon / cs - 1e-6));
  return {
    cs,
    ch,
    tailleTuile: CELLULES_PAR_TUILE,
    bordure: rayon + 3,
    hauteurMarcheur: Math.ceil(m.hauteur / ch - 1e-6),
    montee: Math.floor(m.marche / ch + 1e-6),
    rayon,
    cosPente: Math.cos((m.pente * Math.PI) / 180),
    erreurMax: 1.3,
    longueurMax: Math.max(1, Math.floor(12 / cs)),
    aireMin: 64,
    aireFusion: 400,
    ymin: boite.min[1] - 1,
    ymax: boite.max[1] + m.hauteur + 1,
  };
}

/** Les tuiles (tx, tz) qu'une boîte touche, bordure comprise. */
export function tuilesTouchees(boite: Boite, r: Reglages): [number, number][] {
  const t = r.tailleTuile * r.cs;
  const marge = r.bordure * r.cs;
  const x0 = Math.floor((boite.min[0] - marge) / t), x1 = Math.floor((boite.max[0] + marge) / t);
  const z0 = Math.floor((boite.min[2] - marge) / t), z1 = Math.floor((boite.max[2] + marge) / t);
  const liste: [number, number][] = [];
  for (let tz = z0; tz <= z1; tz++) for (let tx = x0; tx <= x1; tx++) liste.push([tx, tz]);
  return liste;
}

/** Construit une tuile ; undefined si rien n'y est praticable. */
export function construireTuile(tx: number, tz: number, solides: SolideNav[], r: Reglages): TuileNav | undefined {
  const t = r.tailleTuile * r.cs;
  const marge = r.bordure * r.cs;
  const bmin: [number, number, number] = [tx * t - marge, r.ymin, tz * t - marge];
  const bmax: [number, number, number] = [(tx + 1) * t + marge, r.ymax, (tz + 1) * t + marge];
  const cote = r.tailleTuile + 2 * r.bordure;
  const g = new GrilleVoxels(cote, cote, bmin, bmax, r.cs, r.ch, [tx * r.tailleTuile - r.bordure, tz * r.tailleTuile - r.bordure]);
  for (const s of solides) pixelliserSolide(g, s, r.cosPente, r.montee);
  filtrerPetitsObstacles(g, r.montee);
  filtrerRebords(g, r.hauteurMarcheur, r.montee);
  filtrerPlafondsBas(g, r.hauteurMarcheur);
  const chf = construireChampCompact(g, r.hauteurMarcheur, r.montee, r.bordure);
  rognerRayon(chf, r.rayon);
  construireChampDistances(chf);
  construireRegions(chf, r.aireMin, r.aireFusion);
  const contours = construireContours(chf, r.erreurMax, r.longueurMax);
  const pm = construirePolygones(contours, r.tailleTuile, r.tailleTuile, true);
  if (pm.regions.length === 0) return undefined;
  const sommets = new Float32Array(pm.sommets.length);
  for (let i = 0; i < pm.sommets.length; i += 3) {
    sommets[i] = (tx * r.tailleTuile + pm.sommets[i]!) * r.cs;
    // Le dessus d'une tranche est au plus une tranche au-dessus du sol : la carte se pose sur le sol.
    sommets[i + 1] = r.ymin + (pm.sommets[i + 1]! - 1) * r.ch;
    sommets[i + 2] = (tz * r.tailleTuile + pm.sommets[i + 2]!) * r.cs;
  }
  return { tx, tz, sommets, polygones: Uint16Array.from(pm.polygones) };
}

/** La boîte d'un solide. */
function boiteSolide(s: SolideNav): Boite {
  return boiteDe([s])!;
}

/** Range les solides par tuile touchée (bordure comprise). */
export function solidesParTuile(solides: SolideNav[], r: Reglages): Map<string, SolideNav[]> {
  const parTuile = new Map<string, SolideNav[]>();
  for (const s of solides) {
    const b = boiteSolide(s);
    for (const [tx, tz] of tuilesTouchees(b, r)) {
      const cle = `${tx},${tz}`;
      const liste = parTuile.get(cle);
      if (liste) liste.push(s);
      else parTuile.set(cle, [s]);
    }
  }
  return parTuile;
}

/**
 * Construit les tuiles demandées (toutes celles que touchent les solides, sans `seules`). `memoire` garde les tuiles
 * déjà construites (la clé dit leurs solides et les réglages) : `humalis lancer` ne refait que ce qui change.
 */
export function construireCarte(m: Marcheur, solides: SolideNav[], r: Reglages, seules?: Set<string>, memoire?: Map<string, TuileNav | null>, empreinte?: (s: SolideNav) => string): CarteNav {
  const parTuile = solidesParTuile(solides, r);
  const tuiles: TuileNav[] = [];
  const cles = [...parTuile.keys()].filter((c) => !seules || seules.has(c)).sort((a, b) => {
    const [ax, az] = a.split(',').map(Number) as [number, number];
    const [bx, bz] = b.split(',').map(Number) as [number, number];
    return az - bz || ax - bx;
  });
  for (const cle of cles) {
    const [tx, tz] = cle.split(',').map(Number) as [number, number];
    const liste = parTuile.get(cle)!;
    const cleMemoire = memoire && empreinte ? `${cle}|${JSON.stringify(r)}|${liste.map(empreinte).join('|')}` : undefined;
    let tuile: TuileNav | null | undefined = cleMemoire !== undefined ? memoire!.get(cleMemoire) : undefined;
    if (tuile === undefined) {
      tuile = construireTuile(tx, tz, liste, r) ?? null;
      if (cleMemoire !== undefined) memoire!.set(cleMemoire, tuile);
    }
    if (tuile) tuiles.push(tuile);
  }
  return { cs: r.cs, hauteur: m.hauteur, rayon: m.rayon, montee: m.marche, tailleTuile: r.tailleTuile * r.cs, tuiles };
}
