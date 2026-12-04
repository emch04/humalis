/**
 * La reconnaissance des éléments d'écran :
 * `icone`, `badge`, `avatar`, `progression`, `chargement`, `etoiles`,
 * `compteur`, `code qr`, `vue web`, et les blocs `onglets`, `deroulant`, `accordeon`,
 * `carrousel`, `fil d'Ariane`.
 *
 * Aucun de ces mots n'est réservé : ils ne sont des éléments qu'en tête de
 * ligne, suivis de ce qu'ils attendent (un texte, une valeur, `:`, `avec`).
 * `variable compteur = 0` et `afficher badge` restent permis.
 */
import type { Token } from '../lexer/types.js';
import type { FluxTokens } from './fluxTokens.js';
import type { GenreBloc, NomElement } from './ast.js';
import { estLeMot } from './miseEnPage.js';

/** Les éléments d'une ligne, qui prennent une valeur (ou rien, pour `chargement`). */
const ELEMENTS_ECRAN: NomElement[] = ['icone', 'badge', 'avatar', 'progression', 'chargement', 'etoiles', 'compteur', 'audio', 'video'];

/** Une valeur commence ici : un texte, un nombre, un nom, `[`, `-`. */
export function commenceUneValeur(token: Token): boolean {
  return (
    token.type === 'CHAINE' ||
    token.type === 'NOMBRE' ||
    token.type === 'IDENTIFIANT' ||
    (token.type === 'MOT_CLE' && (!token.reserve || ['vrai', 'faux', 'rien'].includes(token.valeur))) ||
    (token.type === 'PONCTUATION' && token.valeur === '[')
  );
}

/**
 * Un élément d'écran en tête de ligne : le ou les mots sont consommés et le
 * nom de l'élément renvoyé. `code qr` et `vue web` s'écrivent en deux mots
 * (`code` ou `vue` seul reste un nom).
 */
export function lireElementEcran(flux: FluxTokens): NomElement | undefined {
  const actuel = flux.actuel();
  if (estLeMot(actuel, 'code') && estLeMot(flux.regarder(1), 'qr') && commenceUneValeur(flux.regarder(2))) {
    flux.avancer();
    flux.avancer();
    return 'qr';
  }
  // « vue web "https://…" », « vue web lien » : deux mots aussi (« vue » et « web » seuls restent des noms).
  if (estLeMot(actuel, 'vue') && estLeMot(flux.regarder(1), 'web') && commenceUneValeur(flux.regarder(2))) {
    flux.avancer();
    flux.avancer();
    return 'vueWeb';
  }
  // « vue document modele » : un document écrit par le programme (« vue » et « document » seuls restent des noms).
  if (estLeMot(actuel, 'vue') && estLeMot(flux.regarder(1), 'document') && commenceUneValeur(flux.regarder(2))) {
    flux.avancer();
    flux.avancer();
    return 'vueDocument';
  }
  const nom = ELEMENTS_ECRAN.find((n) => estLeMot(actuel, n));
  if (!nom) return undefined;
  const suivant = flux.regarder(1);
  const ouAvec = suivant.type === 'FIN_LIGNE' || (suivant.type === 'MOT_CLE' && suivant.valeur === 'avec');
  // `chargement` seul (ou suivi de `avec`) est un indicateur sans texte.
  // « badge non lus de "support" » : « non » commence ici une valeur.
  const nonLus = estLeMot(suivant, 'non') && estLeMot(flux.regarder(2), 'lus');
  if (nonLus || (nom === 'chargement' ? ouAvec || commenceUneValeur(suivant) : commenceUneValeur(suivant))) {
    flux.avancer();
    return nom;
  }
  return undefined;
}

/** Les blocs de la vue qui ont un titre entre guillemets : leur titre est celui du bloc. */
export const GENRES_AVEC_TITRE: GenreBloc[] = ['onglet', 'deroulant'];
/** Les blocs de la vue qui contiennent d'autres blocs ou éléments, introduits par `:`. */
export const GENRES_COMPOSITES: GenreBloc[] = ['onglets', 'onglet', 'deroulant', 'accordeon', 'carrousel', 'filAriane'];

/** `fil d'Ariane :` s'écrit en deux mots (`d'` est un mot de liaison déjà sauté) : `fil` seul reste un nom. */
export function estFilAriane(flux: FluxTokens): boolean {
  return estLeMot(flux.actuel(), 'fil') && estLeMot(flux.regarder(1), 'ariane') && (flux.regarder(2).valeur === ':' || flux.regarder(2).valeur === 'avec');
}
