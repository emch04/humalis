/**
 * Lecture CSS des filtres graphiques (« filter », « backdrop-filter ») et des modes de fusion (« mix-blend-mode »)
 * pour les pages dessinées.
 */
import { angleCss } from './couleurs-css.js';

export type CouleurFiltreJ = [number, number, number, number];
export interface OmbreFiltreJ { x: number; y: number; f: number; c: CouleurFiltreJ }
export interface FiltreJ {
  b?: number;
  br?: number;
  ct?: number;
  gs?: number;
  sa?: number;
  sp?: number;
  hr?: number;
  iv?: number;
  op?: number;
  ds?: OmbreFiltreJ;
}

const MODES_FUSION = new Set([
  'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn',
  'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color',
  'luminosity', 'plus-lighter', 'plus-darker',
]);

function arrondir4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/**
 * Lit « mix-blend-mode ».
 * Retourne « null » pour « normal » / réinitialisation (efface la fusion), le mot normalisé si connu, ou « undefined » si inconnu.
 */
export function lireModeFusionCss(valeur: string): string | null | undefined {
  const m = valeur.trim().toLowerCase();
  if (m === 'normal' || m === 'initial' || m === 'unset' || m === 'revert') return null;
  return MODES_FUSION.has(m) ? m : undefined;
}

/** Découpe les jetons séparés par des espaces au niveau zéro de parenthèses et de guillemets. */
function jetonsNiveauZero(s: string): string[] {
  const out: string[] = [];
  let debut = -1, prof = 0, guil = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (guil) {
      if (c === '\\') { i++; continue; }
      if (c === guil) guil = '';
      continue;
    }
    if (c === '"' || c === "'") { if (debut < 0) debut = i; guil = c; continue; }
    if (c === '(') { if (debut < 0) debut = i; prof++; continue; }
    if (c === ')') { prof = Math.max(0, prof - 1); continue; }
    if (prof === 0 && /\s/.test(c)) {
      if (debut >= 0) { out.push(s.slice(debut, i)); debut = -1; }
      continue;
    }
    if (debut < 0) debut = i;
  }
  if (debut >= 0) out.push(s.slice(debut));
  return out;
}

function lireProportion(brut: string, defaut: number, plafond?: number): number | undefined {
  const t = brut.trim();
  if (!t) return defaut;
  if (t.endsWith('%')) {
    const n = Number(t.slice(0, -1));
    if (!Number.isFinite(n) || n < 0) return undefined;
    const v = n / 100;
    return plafond !== undefined ? Math.min(plafond, v) : v;
  }
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return plafond !== undefined ? Math.min(plafond, n) : n;
}

function lireLongueurPx(brut: string, taillePolice: number, signé = false): number | undefined {
  const t = brut.trim().toLowerCase();
  if (t === '0') return 0;
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+))(px|rem|em|pt)?$/.exec(t);
  if (!m) return undefined;
  const n = Number(m[1]);
  const u = m[2];
  if (!u && n !== 0) return undefined;
  if (!signé && n < 0) return undefined;
  const k = u === 'rem' ? 16 : u === 'em' ? taillePolice : u === 'pt' ? 4 / 3 : 1;
  return n * k;
}

function lireOmbreFiltre(
  arg: string,
  taillePolice: number,
  lireCouleur: (s: string) => CouleurFiltreJ | undefined,
  courante: CouleurFiltreJ,
): OmbreFiltreJ | undefined {
  const jetons = jetonsNiveauZero(arg);
  if (jetons.length < 2 || jetons.length > 4) return undefined;
  // La couleur peut précéder ou suivre les 2 ou 3 longueurs.
  const premierLong = lireLongueurPx(jetons[0]!, taillePolice, true);
  let debutLong = 0;
  let c: CouleurFiltreJ | undefined;
  if (premierLong === undefined) {
    c = lireCouleur(jetons[0]!);
    if (!c) return undefined;
    debutLong = 1;
  }
  const restants = jetons.slice(debutLong);
  if (restants.length < 2) return undefined;
  const x = lireLongueurPx(restants[0]!, taillePolice, true);
  const y = lireLongueurPx(restants[1]!, taillePolice, true);
  if (x === undefined || y === undefined) return undefined;
  let f = 0;
  let idxFin = 2;
  if (restants.length >= 3) {
    const flou = lireLongueurPx(restants[2]!, taillePolice, false);
    if (flou !== undefined) { f = flou; idxFin = 3; }
  }
  if (idxFin < restants.length) {
    if (c !== undefined || restants.length - idxFin > 1) return undefined;
    c = lireCouleur(restants[idxFin]!);
    if (!c) return undefined;
  }
  return { x: arrondir4(x), y: arrondir4(y), f: arrondir4(f), c: c ?? courante };
}

/**
 * Lit une liste de fonctions CSS « filter » ou « backdrop-filter ».
 * Les étapes neutres (« blur(0px) », « brightness(100%) ») sont omises pour ne rien coûter au JSON.
 */
export function lireFiltresCss(
  valeur: string,
  taillePolice: number,
  lireCouleur: (s: string) => CouleurFiltreJ | undefined,
  courante: CouleurFiltreJ,
  autoriserOmbre = true,
): { etapes: FiltreJ[]; inconnues: string[] } {
  const net = valeur.trim();
  const bas = net.toLowerCase();
  if (!net || bas === 'none' || bas === 'initial' || bas === 'unset' || bas === 'revert') {
    return { etapes: [], inconnues: [] };
  }
  const appels = jetonsNiveauZero(net);
  const etapes: FiltreJ[] = [];
  const inconnues: string[] = [];
  for (const appel of appels) {
    const ouv = appel.indexOf('(');
    if (ouv <= 0 || !appel.endsWith(')')) { inconnues.push(appel); continue; }
    const nom = appel.slice(0, ouv).trim().toLowerCase();
    const arg = appel.slice(ouv + 1, -1).trim();
    switch (nom) {
      case 'blur': {
        const px = arg === '' ? 0 : lireLongueurPx(arg, taillePolice, false);
        if (px === undefined) inconnues.push(appel);
        else if (px > 0) etapes.push({ b: arrondir4(px) });
        break;
      }
      case 'brightness': {
        const v = lireProportion(arg, 1);
        if (v === undefined) inconnues.push(appel);
        else if (Math.abs(v - 1) > 1e-5) etapes.push({ br: arrondir4(v) });
        break;
      }
      case 'contrast': {
        const v = lireProportion(arg, 1);
        if (v === undefined) inconnues.push(appel);
        else if (Math.abs(v - 1) > 1e-5) etapes.push({ ct: arrondir4(v) });
        break;
      }
      case 'grayscale': {
        const v = lireProportion(arg, 1, 1);
        if (v === undefined) inconnues.push(appel);
        else if (v > 1e-5) etapes.push({ gs: arrondir4(v) });
        break;
      }
      case 'saturate': {
        const v = lireProportion(arg, 1);
        if (v === undefined) inconnues.push(appel);
        else if (Math.abs(v - 1) > 1e-5) etapes.push({ sa: arrondir4(v) });
        break;
      }
      case 'sepia': {
        const v = lireProportion(arg, 1, 1);
        if (v === undefined) inconnues.push(appel);
        else if (v > 1e-5) etapes.push({ sp: arrondir4(v) });
        break;
      }
      case 'hue-rotate': {
        const a = arg === '' || arg === '0' ? 0 : angleCss(arg);
        if (a === undefined) inconnues.push(appel);
        else if (Math.abs(a) > 1e-4) etapes.push({ hr: arrondir4(a) });
        break;
      }
      case 'invert': {
        const v = lireProportion(arg, 1, 1);
        if (v === undefined) inconnues.push(appel);
        else if (v > 1e-5) etapes.push({ iv: arrondir4(v) });
        break;
      }
      case 'opacity': {
        const v = lireProportion(arg, 1, 1);
        if (v === undefined) inconnues.push(appel);
        else if (v < 1 - 1e-5) etapes.push({ op: arrondir4(v) });
        break;
      }
      case 'drop-shadow': {
        if (!autoriserOmbre) { inconnues.push(appel); break; }
        const ds = lireOmbreFiltre(arg, taillePolice, lireCouleur, courante);
        if (!ds) inconnues.push(appel);
        else etapes.push({ ds });
        break;
      }
      default:
        inconnues.push(appel);
        break;
    }
  }
  return { etapes, inconnues };
}
