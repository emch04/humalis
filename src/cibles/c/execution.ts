import { C_PERSISTANCE } from './execution-persistance.js';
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
import { C_CARTE } from './execution-carte.js';
import { C_TACHES } from './execution-taches.js';

export { HUMALIS_H } from './execution-h.js';

export const HUMALIS_C = C_BASE + C_TEXTES + C_LISTES + C_CALCULS + C_JSON + C_MATRICES + C_SYSTEME + C_TACHES + C_CARTE + C_PERSISTANCE;
