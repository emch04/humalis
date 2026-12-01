/**
 * Le calcul sur la carte graphique (plan 2026-12-01-jeux-et-gpu, phrases validées le 1er décembre) :
 *
 *     variable produit = m fois n sur la carte graphique
 *     variable carres = transformer mesures avec carre sur la carte graphique
 *     variable total = somme de mesures sur la carte graphique
 *     pour chaque i de 1 a nombre de xs sur la carte graphique :
 *         changer element i de suivantes par element i de xs + element i de vxs * duree
 *
 * Le parser pose « sur la carte graphique » sur la dernière valeur lue (n, f, mesures, la fin de
 * l'intervalle) ; l'analyse le remonte sur l'opération entière (src/analyse/gpu.ts).
 */
import type { Expression } from './ast.js';

/** « … sur la carte graphique » : l'opération faite sur la carte graphique, en précision simple. */
export interface SurCarteGraphique {
  type: 'SurCarteGraphique';
  /** Après l'analyse : `m fois n`, `transformer … avec f`, `somme de …` ; avant, la dernière valeur lue. */
  valeur: Expression;
  ligne: number;
}
