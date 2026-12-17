/**
 * « avec style "allume" si nuit » : une classe CSS qui suit une condition. Le navigateur l'applique telle quelle
 * (web, site statique, moteur, bureau). Les applications Apple et Android calculent le style de chaque cas et
 * choisissent selon la condition ; Windows repose le style de l'élément quand elle change.
 */
import type { Test } from '../../ri/types.js';

export interface ClassesSi { classes: string[]; si: Test }

/** Plus de quatre conditions : seize styles déjà, pour un seul élément. */
export const refusStyleConditionnel = (classes: string[]) =>
  `« avec style "${classes.join(' ')}" si … » : quatre conditions au plus sur un même élément. Écrivez deux éléments, l'un dans « si … : », l'autre dans « sinon : ».`;
