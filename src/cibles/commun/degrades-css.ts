/**
 * Lecture des dégradés CSS (« linear-gradient », « radial-gradient », « conic-gradient » et leurs variantes « repeating-… »)
 * pour les pages dessinées sur toutes les cibles natives.
 */
import { angleCss } from './couleurs-css.js';
import type { Mesure } from './css-exact.js';

export type CouleurDegrade = [number, number, number, number];
export interface ArretDegrade { c: CouleurDegrade; p: number; q?: number }
export interface DegradeLineaire { a: number; rp?: true; s: ArretDegrade[] }
export interface DegradeRadial { x: number; y: number; px?: number; py?: number; rx: number; ry: number; ci?: true; rp?: true; s: ArretDegrade[] }
export interface DegradeConique { a: number; x: number; y: number; px?: number; py?: number; s: ArretDegrade[] }

export interface OutilsDegradeCss {
  courante: CouleurDegrade;
  couleur(v: string, courante?: CouleurDegrade): CouleurDegrade | undefined;
  arrets(parties: string[]): ArretDegrade[];
  placeFond(v: string): { x: Mesure; y: Mesure };
  parVirgules(v: string): string[];
  parEspaces(v: string): string[];
}

const arrondir = (n: number) => Number(n.toFixed(3));
const ENTETE_DEGRADE = /(?:-webkit-)?(repeating-)?(linear|radial|conic)-gradient\(/gi;
const ESPACE_COULEUR = /\bin\s+[\w-]+(?:\s+(?:shorter|longer|increasing|decreasing)\s+hue)?/gi;

/** Trouve la parenthèse fermante correspondant à celle ouverte en `debut` (indice juste après « ( »). */
function finParenthese(texte: string, debut: number): number {
  let profondeur = 1, guillemet = '';
  for (let i = debut; i < texte.length; i++) {
    const c = texte[i]!;
    if (guillemet) { if (c === guillemet) guillemet = ''; continue; }
    if (c === '"' || c === "'") { guillemet = c; continue; }
    if (c === '(') profondeur++;
    else if (c === ')') {
      profondeur--;
      if (profondeur === 0) return i;
    }
  }
  return -1;
}

/** Remplace tous les appels « …-gradient(…) » d'une couche par un espace, quelle que soit l'imbrication de parenthèses. */
export function effacerDegradesCss(couche: string): string {
  let sortie = '', i = 0;
  ENTETE_DEGRADE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ENTETE_DEGRADE.exec(couche)) !== null) {
    const fin = finParenthese(couche, m.index + m[0].length);
    if (fin < 0) break;
    sortie += couche.slice(i, m.index) + ' ';
    i = fin + 1;
    ENTETE_DEGRADE.lastIndex = i;
  }
  return sortie + couche.slice(i);
}

/** Extrait le premier dégradé CSS d'une couche, s'il y en a un. */
export function extraireDegradeCss(couche: string): { genre: 'linear' | 'radial' | 'conic'; repete: boolean; interieur: string } | undefined {
  ENTETE_DEGRADE.lastIndex = 0;
  const m = ENTETE_DEGRADE.exec(couche);
  if (!m) return undefined;
  const fin = finParenthese(couche, m.index + m[0].length);
  if (fin < 0) return undefined;
  return {
    repete: Boolean(m[1]),
    genre: m[2]!.toLowerCase() as 'linear' | 'radial' | 'conic',
    interieur: couche.slice(m.index + m[0].length, fin),
  };
}

/** Mélange linéaire de deux couleurs RGBA à la proportion `t` (de 0 à 1). */
function melanger(a: CouleurDegrade, b: CouleurDegrade, t: number): CouleurDegrade {
  const k = Math.max(0, Math.min(1, t));
  return [
    arrondir(a[0] + (b[0] - a[0]) * k),
    arrondir(a[1] + (b[1] - a[1]) * k),
    arrondir(a[2] + (b[2] - a[2]) * k),
    arrondir(a[3] + (b[3] - a[3]) * k),
  ];
}

/** Découpe une polyligne d'arrêts sur l'intervalle [0, 1] avec clamp aux extrémités. */
function couperSurUnTour(source: { c: CouleurDegrade; p: number }[]): ArretDegrade[] {
  if (source.length === 0) return [];
  if (source.length === 1) return [{ c: source[0]!.c, p: 0 }, { c: source[0]!.c, p: 1 }];
  const sortie: { c: CouleurDegrade; p: number }[] = [];
  if (source[0]!.p > 0) sortie.push({ c: source[0]!.c, p: 0 });
  for (let i = 0; i < source.length; i++) {
    const cur = source[i]!;
    const prec = i > 0 ? source[i - 1]! : undefined;
    if (prec && prec.p < 0 && cur.p >= 0) {
      const t = cur.p > prec.p ? -prec.p / (cur.p - prec.p) : 1;
      sortie.push({ c: melanger(prec.c, cur.c, t), p: 0 });
    }
    if (cur.p >= 0 && cur.p <= 1) {
      sortie.push({ c: cur.c, p: cur.p });
    } else if (prec && prec.p <= 1 && cur.p > 1) {
      if (prec.p < 1) {
        const t = (1 - prec.p) / (cur.p - prec.p);
        sortie.push({ c: melanger(prec.c, cur.c, t), p: 1 });
      }
      break;
    }
  }
  if (sortie.length === 0) {
    const c = source[0]!.p > 1 ? source[0]!.c : source.at(-1)!.c;
    return [{ c, p: 0 }, { c, p: 1 }];
  }
  if (sortie.at(-1)!.p < 1) sortie.push({ c: source.at(-1)!.c, p: 1 });
  return sortie.map((a) => ({ c: a.c, p: arrondir(a.p) }));
}

/** Lit les arrêts angulaires d'un dégradé conique (en %, deg, turn, rad, grad), et déplie les répétitions sur [0, 1]. */
function arretsConiques(parties: string[], o: OutilsDegradeCss, repete: boolean): ArretDegrade[] {
  const lus: { c: CouleurDegrade; p?: number }[] = [];
  const lirePart = (mot: string): number | undefined => {
    const m = mot.trim();
    if (m.endsWith('%')) {
      const n = parseFloat(m);
      return Number.isNaN(n) ? undefined : n / 100;
    }
    const a = angleCss(m);
    return a === undefined ? undefined : a / 360;
  };
  for (const partie of parties) {
    const mots = o.parEspaces(partie);
    if (mots.length === 0) continue;
    const c = o.couleur(mots[0]!, o.courante);
    if (!c) continue;
    const pos = mots.slice(1).map(lirePart).filter((p): p is number => p !== undefined);
    if (pos.length === 0) lus.push({ c });
    else for (const p of pos) lus.push({ c, p });
  }
  if (lus.length === 0) return [];
  lus[0]!.p ??= 0;
  let maxVu = lus[0]!.p!;
  for (let i = 1; i < lus.length; i++) {
    if (lus[i]!.p !== undefined) {
      if (lus[i]!.p! < maxVu) lus[i]!.p = maxVu;
      else maxVu = lus[i]!.p!;
    }
  }
  lus[lus.length - 1]!.p ??= Math.max(1, maxVu);
  for (let i = 1; i < lus.length - 1; i++) {
    if (lus[i]!.p !== undefined) continue;
    let j = i;
    while (lus[j]!.p === undefined) j++;
    const debut = lus[i - 1]!.p!, fin = lus[j]!.p!;
    for (let k = i; k < j; k++) lus[k]!.p = debut + ((fin - debut) * (k - i + 1)) / (j - i + 1);
    i = j;
  }
  const nets = lus.map((a, i) => {
    let c = a.c;
    if (c[3] === 0) {
      const voisin = lus.slice(i + 1).find((x) => x.c[3] > 0) ?? [...lus.slice(0, i)].reverse().find((x) => x.c[3] > 0);
      if (voisin) c = [voisin.c[0], voisin.c[1], voisin.c[2], 0];
    }
    return { c, p: a.p! };
  });
  if (!repete) return couperSurUnTour(nets);
  const debut = nets[0]!.p, fin = nets.at(-1)!.p, periode = fin - debut;
  if (periode < 0.002) {
    const c = nets.at(-1)!.c;
    return [{ c, p: 0 }, { c, p: 1 }];
  }
  const deplies: { c: CouleurDegrade; p: number }[] = [];
  const kMin = Math.floor(-fin / periode) - 1;
  const kMax = Math.ceil((1 - debut) / periode) + 1;
  for (let k = kMin; k <= kMax; k++) {
    const dec = k * periode;
    for (const a of nets) deplies.push({ c: a.c, p: a.p + dec });
  }
  return couperSurUnTour(deplies);
}

/** Lit un dégradé linéaire, radial ou conique (simple ou répété). */
export function lireDegradeCss(
  couche: string,
  o: OutilsDegradeCss,
): { l?: DegradeLineaire; r?: DegradeRadial; co?: DegradeConique } | undefined {
  const lu = extraireDegradeCss(couche);
  if (!lu) return undefined;
  const parties = o.parVirgules(lu.interieur);
  if (parties.length === 0) return undefined;

  if (lu.genre === 'linear') {
    let angle = 180;
    const tete = parties[0]!.replace(ESPACE_COULEUR, ' ').trim();
    const premierMot = o.parEspaces( parties[0]! )[0] ?? '';
    if (!o.couleur(premierMot, o.courante)) {
      if (/^-?\d*\.?\d+(?:e-?\d+)?(?:deg|turn|rad|grad)$/i.test(tete)) {
        angle = angleCss(tete) ?? 180;
        parties.shift();
      } else if (tete.startsWith('to ')) {
        const sens = tete.slice(3).trim().replace(/\s+/g, ' ');
        angle = { top: 0, right: 90, bottom: 180, left: 270, 'top right': 45, 'right top': 45, 'bottom right': 135, 'right bottom': 135, 'bottom left': 225, 'left bottom': 225, 'top left': 315, 'left top': 315 }[sens] ?? 180;
        parties.shift();
      } else if (tete === '' && /\bin\s+/i.test(parties[0]!)) {
        parties.shift();
      }
    }
    return { l: { a: arrondir(angle), ...(lu.repete ? { rp: true as const } : {}), s: o.arrets(parties) } };
  }

  if (lu.genre === 'radial') {
    let x = 50, y = 50, rx = 70.7, ry = 70.7, enPlus: { px?: number; py?: number } = {};
    const tete = parties[0]!.replace(ESPACE_COULEUR, ' ').trim();
    const cercle = /\bcircle\b/i.test(tete) && !o.couleur(o.parEspaces(parties[0]!)[0] ?? '', o.courante);
    if (!o.couleur(o.parEspaces(parties[0]!)[0] ?? '', o.courante)) {
      parties.shift();
      const idxAt = tete.search(/\bat\s+/i);
      const taille = (idxAt >= 0 ? tete.slice(0, idxAt) : tete).trim();
      const centre = idxAt >= 0 ? tete.slice(idxAt).replace(/^at\s+/i, '').trim() : undefined;
      if (centre) {
        const p = o.placeFond(centre);
        x = p.x.c ?? 0;
        y = p.y.c ?? 0;
        enPlus = { ...(p.x.p ? { px: p.x.p } : {}), ...(p.y.p ? { py: p.y.p } : {}) };
      }
      const d = o.parEspaces(taille).filter((m) => m.endsWith('%'));
      if (d.length >= 1) { rx = parseFloat(d[0]!); ry = parseFloat(d[1] ?? d[0]!); }
      else if (/\bclosest-side\b/i.test(taille)) { rx = Math.min(x, 100 - x); ry = Math.min(y, 100 - y); }
      else if (/\bfarthest-side\b/i.test(taille)) { rx = Math.max(x, 100 - x); ry = Math.max(y, 100 - y); }
      else if (/\bclosest-corner\b/i.test(taille)) { rx = Math.min(x, 100 - x) * Math.SQRT2; ry = Math.min(y, 100 - y) * Math.SQRT2; }
      else {
        const fx = Math.max(x, 100 - x), fy = Math.max(y, 100 - y);
        rx = fx * Math.SQRT2;
        ry = fy * Math.SQRT2;
      }
    }
    return {
      r: {
        x, y, ...enPlus, rx: arrondir(rx), ry: arrondir(ry),
        ...(cercle ? { ci: true as const } : {}),
        ...(lu.repete ? { rp: true as const } : {}),
        s: o.arrets(parties),
      },
    };
  }

  // conic-gradient / repeating-conic-gradient
  let angle = 0, x = 50, y = 50, enPlus: { px?: number; py?: number } = {};
  if (!o.couleur(o.parEspaces(parties[0]!)[0] ?? '', o.courante)) {
    const tete = parties.shift()!.replace(ESPACE_COULEUR, ' ').trim();
    const idxAt = tete.search(/\bat\s+/i);
    const avantAt = (idxAt >= 0 ? tete.slice(0, idxAt) : tete).trim();
    const centre = idxAt >= 0 ? tete.slice(idxAt).replace(/^at\s+/i, '').trim() : undefined;
    const mFrom = /\bfrom\s+([^\s]+)/i.exec(avantAt);
    if (mFrom) angle = angleCss(mFrom[1]!) ?? 0;
    if (centre) {
      const p = o.placeFond(centre);
      x = p.x.c ?? 0;
      y = p.y.c ?? 0;
      enPlus = { ...(p.x.p ? { px: p.x.p } : {}), ...(p.y.p ? { py: p.y.p } : {}) };
    }
  }
  return { co: { a: arrondir(angle), x, y, ...enPlus, s: arretsConiques(parties, o, lu.repete) } };
}
