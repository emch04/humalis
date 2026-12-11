import { C_XML } from './execution-xml.js';
import { C_PERSISTANCE } from './execution-persistance.js';
/**
 * L'exécution C : humalis.h et humalis.c, recopiés à côté de chaque programme produit par la cible C.
 */
import { C_BASE } from './execution-base.js';
import { C_TEXTES } from './execution-textes.js';
import { C_DECIMAUX_OCTETS } from './execution-decimaux-octets.js';
import { C_LISTES } from './execution-listes.js';
import { calculsC } from './execution-calculs.js';
import { C_JSON } from './execution-json.js';
import { C_SYSTEME } from './execution-systeme.js';
import { C_MATRICES } from './execution-matrices.js';
import { C_CARTE } from './execution-carte.js';
import { C_TACHES } from './execution-taches.js';
import { C_SUITES } from './execution-suites.js';
import { C_PARALLELE } from './execution-parallele.js';
import { C_MOTIFS } from './execution-motifs.js';
import { C_MICROLOGICIEL } from './execution-micrologiciel.js';

export { HUMALIS_H } from './execution-h.js';

export { HUMALIS_CARTE_H } from './execution-micrologiciel.js';

/**
 * Sur une carte électronique (H_CARTE), les tâches et les canaux sont ceux de la carte (execution-micrologiciel.ts) :
 * les tâches de l'ordinateur, et les suites et le calcul en parallèle qui reposent sur elles, n'y sont pas.
 * C_CARTE est la carte graphique des jeux (execution-carte.ts), calculée sur le processeur.
 */
export const executionC = (triNumerique: boolean) =>
  C_BASE + C_TEXTES + C_DECIMAUX_OCTETS + C_LISTES + calculsC(triNumerique) + C_JSON + C_MATRICES + C_SYSTEME
  + '\n#ifndef H_CARTE\n' + C_TACHES + C_SUITES + C_PARALLELE + '\n#endif\n'
  + C_MOTIFS + C_CARTE + C_MICROLOGICIEL + C_PERSISTANCE + C_XML;

export const HUMALIS_C = executionC(false);
