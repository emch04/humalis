/**
 * Un seul contrat pour le JavaScript extérieur (« utiliser module ») :
 * `(element, proprietes) => nettoyage | { mettreAJour, detruire }`.
 * Le module n'est chargé que par les pages qui s'en servent.
 */
export function adaptateursJs(): string {
  return `// Produit par Humalis : relie du JavaScript extérieur à la page, par un seul contrat.
import { effet, nettoyer, sansSuivi } from './moteur.js';

const fermer = (instance) => {
  if (typeof instance === 'function') instance();
  else instance?.detruire?.();
};

/** Le contrat commun : charge le module à part, lui donne ses propriétés, le nettoie à la fin. */
function monter(element, charger, lire) {
  let fini = false;
  let instance;
  let empreinte;
  let generation = 0;

  async function lancer(proprietes) {
    const moi = ++generation;
    const m = await charger();
    if (fini || moi !== generation) return;
    const rendu = await m.default(element, proprietes);
    if (fini || moi !== generation) fermer(rendu);
    else instance = rendu;
  }

  effet(() => {
    const proprietes = lire();
    const nouvelle = JSON.stringify(proprietes);
    if (nouvelle === empreinte) return;
    const premiere = empreinte === undefined;
    empreinte = nouvelle;
    sansSuivi(() => {
      if (premiere) return void lancer(proprietes).catch((erreur) => console.error(erreur));
      if (instance && typeof instance === 'object' && instance.mettreAJour) return instance.mettreAJour(proprietes);
      fermer(instance);
      instance = undefined;
      element.replaceChildren();
      lancer(proprietes).catch((erreur) => console.error(erreur));
    });
  });

  nettoyer(() => {
    fini = true;
    fermer(instance);
    instance = undefined;
    element.replaceChildren();
  });
}

export function monterModule(element, charger, lire) {
  monter(element, charger, lire);
}

`;
}
