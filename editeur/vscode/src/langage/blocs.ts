/**
 * Le bloc qui contient une ligne, lu sur l'indentation du texte : cela
 * marche aussi pour une ligne en cours de frappe, que le parser ne lit pas.
 */
import { normaliser } from '../../../../src/vocabulaire/normaliser.js';
import { indentation } from './document.js';

/** Où se trouve une ligne : hors de tout bloc, dans une page, un événement, le serveur… */
export type GenreBloc = 'fichier' | 'vue' | 'evenement' | 'serveur' | 'donnee' | 'route' | 'apresCreation' | 'site' | 'style';

const estVide = (ligne: string) => ligne.trim() === '' || ligne.trim().startsWith('#');

/**
 * Les lignes d'en-tête des blocs qui contiennent la ligne `ligne`, de la
 * plus proche à la plus lointaine (la page, le serveur…). `marge` :
 * l'indentation de la ligne, si on la connaît mieux que son texte (le
 * curseur sur une ligne encore vide).
 */
export function entetes(lignes: readonly string[], ligne: number, marge = indentation(lignes[ligne - 1] ?? '')): number[] {
  const resultat: number[] = [];
  let courante = marge;
  for (let k = ligne - 1; k >= 1 && courante > 0; k--) {
    const texte = lignes[k - 1] ?? '';
    if (estVide(texte)) continue;
    const i = indentation(texte);
    if (i < courante) {
      resultat.push(k);
      courante = i;
    }
  }
  return resultat;
}

/**
 * Pour chaque ligne (à partir de 1), le bloc le plus proche qui la contient : `entetes(lignes, ligne)[0]`, mais pour
 * toutes les lignes en un seul passage, une pile tenant les blocs ouverts. Appeler entetes() pour chaque déclaration
 * remontait le fichier à chaque fois : un temps quadratique sur une longue page (revue de sécurité 4.0.0, R400-Z6-4).
 */
export function blocsProches(lignes: readonly string[]): (number | undefined)[] {
  const blocs: (number | undefined)[] = [undefined];
  const pile: { marge: number; ligne: number }[] = [];
  for (let ligne = 1; ligne <= lignes.length; ligne++) {
    const texte = lignes[ligne - 1] ?? '';
    const marge = indentation(texte);
    let k = pile.length - 1;
    while (k >= 0 && pile[k].marge >= marge) k--;
    blocs.push(marge > 0 && k >= 0 ? pile[k].ligne : undefined);
    if (!estVide(texte)) {
      while (pile.length > 0 && pile[pile.length - 1].marge >= marge) pile.pop();
      pile.push({ marge, ligne });
    }
  }
  return blocs;
}

/** Le premier mot d'une ligne, sans accent ni majuscule. */
export function premierMot(ligne: string): string {
  return normaliser(ligne.trim().match(/^[\p{L}_]+/u)?.[0] ?? '');
}

/** Le genre du bloc le plus proche, d'après ses en-têtes. `motDe` : le premier mot d'une ligne, s'il est déjà connu. */
export function genreBloc(lignes: readonly string[], chaine: readonly number[], motDe = (k: number) => premierMot(lignes[k - 1] ?? '')): GenreBloc {
  if (chaine.length === 0) return 'fichier';
  const mots = chaine.map(motDe);
  // « quand message est cree : » sous une route : ce n'est pas un événement de page.
  if (mots[0] === 'quand' && mots[1] === 'route') return 'apresCreation';
  if (mots.includes('quand')) return 'evenement';
  for (const mot of mots) {
    if (mot === 'donnee') return 'donnee';
    if (mot === 'route') return 'route';
    if (mot === 'serveur') return 'serveur';
    if (mot === 'page' || mot === 'composant') return 'vue';
    if (mot === 'style') return 'style';
    if (mot === 'site') return 'site';
  }
  return 'vue';
}

/** La page ou le composant qui contient la ligne : la ligne de son en-tête. */
export function enteteRacine(lignes: readonly string[], chaine: readonly number[], motDe = (k: number) => premierMot(lignes[k - 1] ?? '')): number | undefined {
  const racine = chaine[chaine.length - 1];
  return racine !== undefined && ['page', 'composant'].includes(motDe(racine)) ? racine : undefined;
}
