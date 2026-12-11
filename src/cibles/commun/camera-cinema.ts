/**
 * Caméra cinéma (Zone 8, P1) : focale en millimètres (référence plein format 36 × 24 mm, 10 à 300 mm)
 * et ouverture (diaphragme f-stop, f/1,0 à f/22).
 *
 * Conversion exacte en angle de champ vertical : fov = 2 · atan(12 / f) · (180 / π),
 * évaluée avec `arcTangenteExactHumalis` pour produire les mêmes bits sur chaque cible.
 */
import type { NoeudVue } from '../../ri/types.js';
import { scenesDe } from '../../ri/jeux.js';
import { arcTangente } from './maths-exactes.js';

/** Bornes de la focale plein format (en millimètres) et demi-hauteur du capteur 36 × 24 mm. */
export const FOCALE_MIN = 10;
export const FOCALE_MAX = 300;
export const DEMI_HAUTEUR_CAPTEUR_MM = 12;

/** Bornes de l'ouverture du diaphragme (f-stop). */
export const OUVERTURE_MIN = 1;
export const OUVERTURE_MAX = 22;

/** Angle de champ vertical (en degrés) d'une focale plein format (en millimètres). */
export function focaleEnChamp(focale: number): number {
  const f = Math.max(FOCALE_MIN, Math.min(FOCALE_MAX, focale));
  return 2 * arcTangente(DEMI_HAUTEUR_CAPTEUR_MM / f) * (180 / Math.PI);
}

/** Rayon de flou normalisé (0 à 1) dérivé d'une ouverture (f/2,8 → 0,5 ; f/1,4 → 1 ; f/16 → 0,0875). */
export function flouDeOuverture(ouverture: number): number {
  const o = Math.max(OUVERTURE_MIN, Math.min(OUVERTURE_MAX, ouverture));
  return Math.max(0, Math.min(1, 1.4 / o));
}

function contientCameraCinema(noeuds: NoeudVue[]): boolean {
  for (const n of noeuds) {
    if (n.type === 'forme' && (n.focale !== undefined || n.ouverture !== undefined)) return true;
    if (n.type === 'condition' && (contientCameraCinema(n.alors) || contientCameraCinema(n.sinon))) return true;
    if ('corps' in n && Array.isArray(n.corps) && contientCameraCinema(n.corps as NoeudVue[])) return true;
  }
  return false;
}

/** Vrai si au moins une scène de l'application règle une focale ou une ouverture cinéma (ou une séquence). */
export function emploieCameraCinema(application: { ecrans: { vue: NoeudVue[]; sequences?: unknown[] }[]; composants?: { vue: NoeudVue[] }[] }): boolean {
  for (const e of application.ecrans) {
    if (e.sequences && e.sequences.length > 0) return true;
    for (const s of scenesDe(e.vue)) if (contientCameraCinema(s.corps)) return true;
  }
  for (const c of application.composants ?? []) {
    for (const s of scenesDe(c.vue)) if (contientCameraCinema(s.corps)) return true;
  }
  return false;
}
