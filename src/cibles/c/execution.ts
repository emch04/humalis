/**
 * L'exécution C : humalis.h et humalis.c, recopiés à côté de chaque programme produit par la cible C.
 */
import { C_BASE } from './execution-base.js';
import { C_TEXTES } from './execution-textes.js';
import { C_LISTES } from './execution-listes.js';
import { C_CALCULS } from './execution-calculs.js';
import { C_JSON } from './execution-json.js';
import { C_SYSTEME } from './execution-systeme.js';
import { C_MATRICES } from './execution-matrices.js';
import { C_TACHES } from './execution-taches.js';
import { C_CARTE } from './execution-carte.js';

export { HUMALIS_H } from './execution-h.js';

export { HUMALIS_CARTE_H } from './execution-carte.js';

/** Sur une carte (H_CARTE), les tâches et les canaux sont ceux de la carte (execution-carte.ts). */
export const HUMALIS_C = C_BASE + C_TEXTES + C_LISTES + C_CALCULS + C_JSON + C_MATRICES + C_SYSTEME + '\n#ifndef H_CARTE\n' + C_TACHES + '\n#endif\n' + C_CARTE;
