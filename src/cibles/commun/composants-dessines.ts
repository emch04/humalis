/**
 * Dans une page dessinée, un composant écrit en Humalis est dessiné à l'endroit où il est appelé,
 * comme sur le site, où son contenu est écrit à sa place : le CSS de la page (sélecteurs composés,
 * « @media ») le vise alors comme le reste. Chaque appel reçoit sa propre copie du contenu, pour que
 * le style résolu dépende de l'endroit, et la même copie sert au CSS et au code Swift.
 */
import type { ComposantHumalis, NoeudVue } from '../../ri/types.js';

const copies = new WeakMap<object, NoeudVue[]>();

const dessinables = new WeakMap<ComposantHumalis, boolean>();

/**
 * Un composant sans état, sans calcul ni événement : son contenu peut être écrit à sa place. Un calcul ou une constante du
 * haut du programme est recopié dans chaque composant : celui que sa vue ne lit pas n'y change rien.
 */
export function composantDessinable(c: ComposantHumalis): boolean {
  let lu = dessinables.get(c);
  if (lu === undefined) {
    const vue = JSON.stringify(c.vue);
    // Une fenêtre, un champ ou un formulaire gardent leur vue à part : la page ne les a pas recensés.
    lu = c.etat.length === 0 && c.gestionnaires.length === 0 && !c.calculs.some((x) => new RegExp(`\\b${x.nom}\\b`).test(vue)) && !/"type":"(fenetre|formulaire)"|"genre":"champ"/.test(vue);
    dessinables.set(c, lu);
  }
  return lu;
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
