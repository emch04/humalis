/**
 * Une valeur lue pendant l'affichage ne ferme jamais l'application : une date illisible, une position hors de la liste, un texte qui
 * n'est pas un nombre donnent une valeur vide, et le journal dit pourquoi. Dans une action, la même erreur arrive à « essayer », ou
 * s'affiche. Android et Windows s'en servent ; Apple a la même porte (valeurOuVideHumalis).
 */
import type { Valeur } from '../../ri/types.js';

const PEUVENT_REFUSER = new Set<Valeur['type']>(['appel', 'generaliste', 'element', 'listeRepetee', 'operationNombre', 'listeAvecFonction', 'dateDecalee', 'joursEntre', 'intervalle', 'symbolique', 'gpu', 'optimiser', 'affecter', 'fichierModele']);

/** Vrai si le calcul de cette valeur peut refuser celle qu'on lui donne. */
export const peutRefuser = (v: Valeur): boolean => PEUVENT_REFUSER.has(v.type);
