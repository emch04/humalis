/**
 * Calcul déterministe d'une séquence (Zone 8, U4) : partagé par les essais et modèle de référence
 * pour les lecteurs JavaScript (`sequence-web.ts`), GDScript (`humalis_sequence.gd`), Swift, Kotlin et C#.
 *
 * Toutes les fonctions trigonométriques passent par les fonctions exactes (CORE-MATH) afin de
 * garantir les mêmes nombres au bit près sur chaque cible.
 */
import type { Valeur } from '../../ri/types.js';
import type { CibleRegardRI, SequenceRI } from '../../ri/sequences.js';
import type { CourbeSequence } from '../../parser/ast-sequences.js';
import { sinus, cosinus } from './maths-exactes.js';
import { focaleEnChamp } from './camera-cinema.js';

const RAD = Math.PI / 180;

/** Interpolation sur [0, 1] : `douce` (Hermite t²(3 − 2t)) ou `lineaire`. */
export function courbeSequence(u: number, courbe: CourbeSequence): number {
  const c = Math.max(0, Math.min(1, u));
  return courbe === 'douce' ? c * c * (3 - 2 * c) : c;
}

/** Interpolation linéaire d'un vecteur 3D. */
function lerp3(a: [number, number, number], b: [number, number, number], k: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

/** Spline cubique uniforme de Catmull-Rom sur une liste d'au moins 2 points 3D, pour k ∈ [0, 1]. */
export function evaluerSpline(points: readonly [number, number, number][], k: number): [number, number, number] {
  const n = points.length;
  if (n === 0) return [0, 0, 0];
  if (n === 1) return [points[0]![0], points[0]![1], points[0]![2]];
  const c = Math.max(0, Math.min(1, k));
  const s = c * (n - 1);
  const i = Math.min(n - 2, Math.max(0, Math.floor(s)));
  const f = s - i;
  const f2 = f * f;
  const f3 = f2 * f;
  const p0 = points[Math.max(0, i - 1)]!;
  const p1 = points[i]!;
  const p2 = points[i + 1]!;
  const p3 = points[Math.min(n - 1, i + 2)]!;
  return [0, 1, 2].map((j) =>
    0.5 * (
      2 * p1[j]! +
      (-p0[j]! + p2[j]!) * f +
      (2 * p0[j]! - 5 * p1[j]! + 4 * p2[j]! - p3[j]!) * f2 +
      (-p0[j]! + 3 * p1[j]! - 3 * p2[j]! + p3[j]!) * f3
    ),
  ) as [number, number, number];
}

/** État complet évalué d'une séquence à un instant virtuel `t` (en secondes). */
export interface EtatSequence {
  plan?: string;
  temps: number;
  camera?: { oeil: [number, number, number]; cible: [number, number, number] };
  focale?: number;
  champ?: number;
  ouverture?: number;
  heure?: number;
  exposition?: number;
  miseAuPoint?: { mode: 'distance'; distance: number } | { mode: 'fiche'; cibleNom?: string; position: [number, number, number] };
  positions: Record<string, [number, number, number]>;
  rotations: Record<string, [number, number, number]>;
  animations: Record<string, { nom: string; temps: number; sansBoucle: boolean; vitesse: number }>;
  fonduNoir: number;
}

/** Évalue une `Valeur` simple (constante, variable, champ, liste, calcul élémentaire) dans un environnement. */
function evalValeur(v: Valeur, env: Record<string, unknown>): unknown {
  switch (v.type) {
    case 'nombre': return v.valeur;
    case 'booleen': return v.valeur;
    case 'rien': return undefined;
    case 'texte': return v.parties.map((p) => ('texte' in p ? p.texte : String(env[p.variable] ?? ''))).join('');
    case 'variable': return env[v.nom];
    case 'champDonnee': {
      const obj = evalValeur(v.objet, env);
      return obj && typeof obj === 'object' ? (obj as Record<string, unknown>)[v.champ] : undefined;
    }
    case 'liste': return v.elements.map((e) => evalValeur(e, env));
    case 'fiche': {
      const o: Record<string, unknown> = {};
      for (const ch of v.champs) o[ch.nom] = evalValeur(ch.valeur, env);
      return o;
    }
    case 'calcul': {
      const g = Number(evalValeur(v.gauche, env) ?? 0);
      const d = Number(evalValeur(v.droite, env) ?? 0);
      if (v.operateur === '+') return g + d;
      if (v.operateur === '-') return g - d;
      if (v.operateur === '*') return g * d;
      if (v.operateur === '/') return d === 0 ? 0 : g / d;
      return 0;
    }
    default: return 0;
  }
}

const nb = (v: unknown, defaut = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : defaut);
const vec3 = (t: [Valeur, Valeur, Valeur], env: Record<string, unknown>): [number, number, number] => [
  nb(evalValeur(t[0], env)),
  nb(evalValeur(t[1], env)),
  nb(evalValeur(t[2], env)),
];

function lirePointFiche(v: unknown): [number, number, number] {
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return [nb(o.x), nb(o.y), nb(o.z)];
  }
  return [0, 0, 0];
}

function resoudreRegard(r: CibleRegardRI, env: Record<string, unknown>, positions: Record<string, [number, number, number]>): [number, number, number] {
  if (r.genre === 'point') return vec3(r.point, env);
  if (r.cibleNom !== undefined && positions[r.cibleNom]) return positions[r.cibleNom]!;
  return lirePointFiche(evalValeur(r.fiche, env));
}

/** Évalue de façon purement déterministe l'état d'une `SequenceRI` à l'instant virtuel `t` (secondes). */
export function evaluerSequence(seq: SequenceRI, t: number, env: Record<string, unknown> = {}): EtatSequence {
  const tc = Math.max(0, Math.min(seq.duree, Number.isFinite(t) ? t : 0));
  const positions: Record<string, [number, number, number]> = {};
  const rotations: Record<string, [number, number, number]> = {};
  const animations: Record<string, { nom: string; temps: number; sansBoucle: boolean; vitesse: number }> = {};

  let planActif: SequenceRI['plans'][number] | undefined;
  let focale: number | undefined;
  let ouverture: number | undefined;
  let heure: number | undefined;
  let exposition: number | undefined;
  let miseAuPoint: EtatSequence['miseAuPoint'];
  let camera: EtatSequence['camera'];
  let fonduNoir = 0;

  for (let idx = 0; idx < seq.plans.length; idx++) {
    const p = seq.plans[idx]!;
    if (tc < p.debut) break;
    const estDernier = idx === seq.plans.length - 1;
    const fini = tc >= p.fin && !estDernier;
    const u = p.fin > p.debut ? Math.max(0, Math.min(1, (tc - p.debut) / (p.fin - p.debut))) : 1;

    // 1. Objets d'abord (pour que le regard caméra et la mise au point suivent une cible qui bouge dans le même plan).
    for (const d of p.deplacements) {
      positions[d.cibleNom] = lerp3(vec3(d.de, env), vec3(d.vers, env), courbeSequence(u, d.courbe));
    }
    for (const r of p.rotations) {
      rotations[r.cibleNom] = lerp3(vec3(r.de, env), vec3(r.vers, env), courbeSequence(u, r.courbe));
    }
    for (const a of p.animations) {
      if (tc >= a.instant) {
        animations[a.cibleNom] = { nom: a.nom, temps: (tc - a.instant) * a.vitesse, sansBoucle: a.sansBoucle, vitesse: a.vitesse };
      }
    }

    // 2. Réglages persistants ou animés.
    if (p.focale) {
      focale = p.focale.mode === 'fixe' ? p.focale.valeur : p.focale.debut + (p.focale.fin - p.focale.debut) * u;
    }
    if (p.ouverture !== undefined) ouverture = p.ouverture;
    if (p.heure) heure = p.heure.debut + (p.heure.fin - p.heure.debut) * u;
    if (p.exposition) exposition = p.exposition.debut + (p.exposition.fin - p.exposition.debut) * u;
    if (p.miseAuPoint) {
      if (p.miseAuPoint.mode === 'distance') {
        miseAuPoint = { mode: 'distance', distance: p.miseAuPoint.debut + (p.miseAuPoint.fin - p.miseAuPoint.debut) * u };
      } else {
        const pos =
          p.miseAuPoint.cibleNom !== undefined && positions[p.miseAuPoint.cibleNom]
            ? positions[p.miseAuPoint.cibleNom]!
            : lirePointFiche(evalValeur(p.miseAuPoint.cible, env));
        miseAuPoint = { mode: 'fiche', cibleNom: p.miseAuPoint.cibleNom, position: pos };
      }
    }

    // 3. Caméra.
    if (p.camera) {
      const k = courbeSequence(u, p.camera.courbe);
      if (p.camera.genre === 'deplacement') {
        const oeil = lerp3(vec3(p.camera.de, env), vec3(p.camera.vers, env), k);
        const cible = resoudreRegard(p.camera.regardant, env, positions);
        camera = { oeil, cible };
      } else if (p.camera.genre === 'chemin') {
        const brute = evalValeur(p.camera.chemin, env);
        const pts: [number, number, number][] = Array.isArray(brute) ? brute.map(lirePointFiche) : [];
        const oeil = evaluerSpline(pts, k);
        const cible = resoudreRegard(p.camera.regardant, env, positions);
        camera = { oeil, cible };
      } else if (p.camera.genre === 'orbite') {
        const centre = resoudreRegard(p.camera.autour, env, positions);
        const h = nb(evalValeur(p.camera.hauteur, env));
        const a1 = nb(evalValeur(p.camera.angleDebut, env));
        const a2 = nb(evalValeur(p.camera.angleFin, env));
        const rad = (a1 + (a2 - a1) * k) * RAD;
        const oeil: [number, number, number] = [
          centre[0] + sinus(rad) * p.camera.rayon,
          centre[1] + h,
          centre[2] + cosinus(rad) * p.camera.rayon,
        ];
        camera = { oeil, cible: centre };
      }
    }

    planActif = p;
    if (!fini) {
      let fondu = 0;
      if (p.fonduDepuisNoir && p.fonduDepuisNoir > 0 && tc - p.debut < p.fonduDepuisNoir) {
        fondu = Math.max(fondu, 1 - (tc - p.debut) / p.fonduDepuisNoir);
      }
      if (p.fonduVersNoir && p.fonduVersNoir > 0 && p.fin - tc < p.fonduVersNoir) {
        fondu = Math.max(fondu, 1 - (p.fin - tc) / p.fonduVersNoir);
      }
      fonduNoir = Math.max(0, Math.min(1, fondu));
      break;
    } else {
      fonduNoir = p.fonduVersNoir && p.fonduVersNoir > 0 ? 1 : 0;
    }
  }

  return {
    ...(planActif ? { plan: planActif.nom } : {}),
    temps: tc,
    ...(camera ? { camera } : {}),
    ...(focale !== undefined ? { focale, champ: focaleEnChamp(focale) } : {}),
    ...(ouverture !== undefined ? { ouverture } : {}),
    ...(heure !== undefined ? { heure } : {}),
    ...(exposition !== undefined ? { exposition } : {}),
    ...(miseAuPoint ? { miseAuPoint } : {}),
    positions,
    rotations,
    animations,
    fonduNoir,
  };
}

/** Vrai si l'application contient au moins une séquence dans une de ses pages. */
export function emploieLesSequences(application: { ecrans: { sequences?: SequenceRI[] }[] }): boolean {
  return application.ecrans.some((e) => e.sequences !== undefined && e.sequences.length > 0);
}
