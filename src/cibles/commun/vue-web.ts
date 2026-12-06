/**
 * La vue web (« vue web "https://…" ») selon la cible. Sur le web, le site statique et l'application de bureau,
 * elle est un cadre (<iframe>) : un navigateur ne laisse jamais lire l'adresse d'un autre site affiché dans un
 * cadre, donc « quand la vue web … change d'adresse » n'y arrive jamais. La compilation le dit, sans s'arrêter :
 * la vue web s'affiche quand même.
 */
import type { Application } from '../../ri/types.js';
import type { Diagnostic } from '../../analyse/erreurs.js';
import { nomMontre } from '../../outils/cibles.js';

/** Les cibles où la vue web est un cadre de navigateur. */
const CIBLES_CADRE = new Set(['web', 'statique', 'desktop']);

/** Les lignes des événements « change d'adresse », où qu'ils soient (page, boucle, composant). */
function lignesDesEvenements(racine: unknown): number[] {
  const lignes: number[] = [];
  const parcourir = (valeur: unknown): void => {
    if (Array.isArray(valeur)) {
      valeur.forEach(parcourir);
    } else if (valeur !== null && typeof valeur === 'object') {
      const objet = valeur as Record<string, unknown>;
      if (objet.declencheur === 'adresseVueWeb' && typeof objet.ligne === 'number') lignes.push(objet.ligne);
      Object.values(objet).forEach(parcourir);
    }
  };
  parcourir(racine);
  return [...new Set(lignes)].sort((a, b) => a - b);
}

export function verifierVueWebPourLaCible(application: Application, cible: string): Diagnostic[] {
  if (!CIBLES_CADRE.has(cible)) return [];
  return lignesDesEvenements([application.ecrans, application.composants]).map((ligne) => ({
    gravite: 'avertissement' as const,
    ligne,
    message: `« quand la vue web … change d'adresse » n'existe pas sur la cible ${nomMontre(cible)} : un navigateur ne laisse pas lire l'adresse d'un autre site affiché dans un cadre. La vue web s'affiche, l'événement n'arrive jamais.`,
  }));
}

/** Vrai si une page (ou un composant) affiche une vue web. */
export function emploieVueWeb(application: Application): boolean {
  return /"genre":"vueWeb"/.test(JSON.stringify([application.ecrans, application.composants]));
}
