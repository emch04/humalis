/**
 * Dans une page dessinée, un composant écrit en Humalis est dessiné à l'endroit où il est appelé,
 * comme sur le site, où son contenu est écrit à sa place : le CSS de la page (sélecteurs composés,
 * « @media ») le vise alors comme le reste. Chaque appel reçoit sa propre copie du contenu, pour que
 * le style résolu dépende de l'endroit, et la même copie sert au CSS et au code Swift.
 */
import type { ComposantHumalis, NoeudVue } from '../../ri/types.js';

const copies = new WeakMap<object, NoeudVue[]>();

/** Un composant sans état, sans calcul ni événement : son contenu peut être écrit à sa place. */
export function composantDessinable(c: ComposantHumalis): boolean {
  // Une fenêtre, un champ ou un formulaire gardent leur vue à part : la page ne les a pas recensés.
  return c.etat.length === 0 && c.calculs.length === 0 && c.gestionnaires.length === 0 && !/"type":"(fenetre|formulaire)"|"genre":"champ"/.test(JSON.stringify(c.vue));
}

/** Le contenu du composant pour cet appel : toujours la même copie pour le même appel. */
export function contenuDeLAppel(appel: Extract<NoeudVue, { type: 'composant' }>, composant: ComposantHumalis): NoeudVue[] {
  let lu = copies.get(appel);
  if (!lu) {
    lu = structuredClone(composant.vue);
    copies.set(appel, lu);
  }
  return lu;
}
