/**
 * Une valeur lue pendant l'affichage ne ferme jamais l'application : une date illisible, une position hors de la liste, un texte qui
 * n'est pas un nombre donnent une valeur vide, et le journal dit pourquoi. Dans une action, la même erreur arrive à « essayer », ou
 * s'affiche. Android et Windows s'en servent ; Apple a la même porte (valeurOuVideHumalis).
 */
import type { Valeur } from '../../ri/types.js';

const PEUVENT_REFUSER = new Set<Valeur['type']>(['appel', 'generaliste', 'element', 'listeRepetee', 'operationNombre', 'listeAvecFonction', 'dateDecalee', 'joursEntre', 'intervalle', 'symbolique', 'gpu', 'optimiser', 'affecter', 'fichierModele']);

/** Ces calculs lisent n'importe quelle valeur (0 pour ce qui n'est pas un nombre) : seul ce qu'ils contiennent peut refuser. */
const LISENT_TOUT = new Set(['sinus', 'cosinus', 'pi', 'valeurAbsolue', 'arrondiInferieur', 'arrondiSuperieur']);

/** Vrai si le calcul de cette valeur peut refuser celle qu'on lui donne. « entier » : vrai pour un calcul entre entiers, qui refuse un dépassement. */
export function peutRefuser(v: Valeur, entier: (v: Valeur) => boolean): boolean {
  if (v.type === 'calcul') return entier(v);
  if (v.type === 'generaliste' && LISENT_TOUT.has(v.operation) && !entier(v)) return v.arguments.some((a) => contientRefus(a, entier));
  return PEUVENT_REFUSER.has(v.type);
}

function contientRefus(objet: unknown, entier: (v: Valeur) => boolean): boolean {
  if (Array.isArray(objet)) return objet.some((o) => contientRefus(o, entier));
  if (!objet || typeof objet !== 'object') return false;
  return ('type' in objet && peutRefuser(objet as Valeur, entier)) || Object.values(objet).some((o) => contientRefus(o, entier));
}
