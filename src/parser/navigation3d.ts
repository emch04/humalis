/**
 * L'analyse syntaxique des chemins et de la navigation 3D (niveau 5F des jeux, phrase 50, validée le 1er décembre) :
 * - « navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre », dans une scène 3d, avec les options
 *   « pente maximale 45 degres » et « hauteur de marche 0,4 metre » (après « avec » ou « et ») ;
 * - « chemin depuis sentinelle vers voyageur » : la liste des étapes { x, y, z } du plus court chemin.
 *
 * (`navigation.ts` est la navigation entre les pages.)
 */
import type { Token } from '../lexer/types.js';
import { normaliser } from '../lexer/motsCles.js';
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { Expression } from './ast.js';
import type { FormeScene, ValeurJeu } from './ast-jeux.js';
import type { Outils3d } from './jeux3d.js';
import { estLeMot } from './miseEnPage.js';
import { commenceUneValeur } from './elements.js';

const valeurSuit = (token: Token): boolean => commenceUneValeur(token) || (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '-'));
const mot = (token: Token): string => normaliser(token.original ?? token.valeur);
const METRES = ['metre', 'metres', 'm'];
const DEGRES = ['degre', 'degres'];

export const EXEMPLES_NAVIGATION = {
  navigation: 'navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre',
  options: 'navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre avec pente maximale 45 degres et hauteur de marche 0,4 metre',
  chemin: 'chemin depuis sentinelle vers voyageur',
} as const;

/** Un mot écrit, qu'il soit un mot-clé du lexer ou un nom. */
function accepterMot(flux: FluxTokens, attendu: string): boolean {
  if (!estLeMot(flux.actuel(), attendu) && !(flux.actuel().type === 'MOT_CLE' && flux.actuel().valeur === attendu)) return false;
  flux.avancer();
  return true;
}

/** Une mesure suivie ou non de son unité (« 1,8 metres », « 45 degres », « 0,4 ») : rend le nombre. */
function lireMesure(flux: FluxTokens, outils: Outils3d, unites: string[], exemple: string, quoi: string, ligne: number): Expression {
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque ${quoi} : ${exemple}`, ligne);
  const lue = outils.expression(flux);
  if (lue.type === 'Mesure') {
    if (!unites.includes(normaliser(lue.unite))) throw new ErreurSyntaxique(`« ${lue.unite} » ne va pas ici : ${quoi} s’écrit en ${unites[1]}. ${exemple}`, ligne);
    return { type: 'Nombre', valeur: lue.valeur, ligne: lue.ligne };
  }
  if (unites.includes(mot(flux.actuel()))) flux.avancer();
  else if (flux.actuel().type === 'IDENTIFIANT' && flux.actuel().ligne === ligne && !['et', 'avec'].includes(mot(flux.actuel()))) {
    throw new ErreurSyntaxique(`« ${flux.actuel().original ?? flux.actuel().valeur} » ne va pas ici : ${quoi} s’écrit en ${unites[1]}. ${exemple}`, ligne);
  }
  return lue;
}

/** Phrase 50 : « navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre [avec pente maximale 45 degres et hauteur de marche 0,4 metre] ». */
export function analyserFormeNavigation(flux: FluxTokens, outils: Outils3d): FormeScene | undefined {
  const token = flux.actuel();
  if (!estLeMot(token, 'navigation')) return undefined;
  const suivant = flux.regarder(1);
  if (!estLeMot(suivant, 'pour') && !(suivant.type === 'MOT_CLE' && suivant.valeur === 'pour')) return undefined;
  const exemple = EXEMPLES_NAVIGATION.navigation;
  const ligne = token.ligne;
  flux.avancer();
  flux.avancer();
  if (!accepterMot(flux, 'marcheur')) throw new ErreurSyntaxique(`la navigation se règle pour un marcheur : ${exemple}`, ligne);
  flux.accepterLiaison('de');
  if (!accepterMot(flux, 'hauteur')) throw new ErreurSyntaxique(`le marcheur a sa hauteur, en mètres : ${exemple}`, ligne);
  const hauteur = lireMesure(flux, outils, METRES, exemple, 'la hauteur du marcheur', ligne);
  if (!flux.accepter('MOT_CLE', 'et') || !accepterMot(flux, 'rayon')) throw new ErreurSyntaxique(`le marcheur a son rayon, en mètres, après « et rayon » : ${exemple}`, ligne);
  const rayon = lireMesure(flux, outils, METRES, exemple, 'le rayon du marcheur', ligne);
  const zero: Expression = { type: 'Nombre', valeur: 0, ligne };
  const forme: FormeScene = { type: 'FormeScene', genre: 'navigation', x: zero, y: zero, hauteur, rayon, ligne };
  if (flux.accepter('MOT_CLE', 'avec') || flux.accepter('MOT_CLE', 'et')) {
    do {
      const option = flux.actuel();
      const nom = mot(option);
      if (nom === 'pente') {
        flux.avancer();
        if (!accepterMot(flux, 'maximale') && !accepterMot(flux, 'maximum')) throw new ErreurSyntaxique(`on écrit : pente maximale 45 degres. ${EXEMPLES_NAVIGATION.options}`, option.ligne);
        if (forme.penteMaximale) throw new ErreurSyntaxique('la pente maximale est déjà réglée sur cette ligne.', option.ligne);
        forme.penteMaximale = lireMesure(flux, outils, DEGRES, EXEMPLES_NAVIGATION.options, 'la pente maximale', option.ligne);
      } else if (nom === 'hauteur') {
        flux.avancer();
        flux.accepterLiaison('de');
        if (!accepterMot(flux, 'marche')) throw new ErreurSyntaxique(`on écrit : hauteur de marche 0,4 metre. ${EXEMPLES_NAVIGATION.options}`, option.ligne);
        if (forme.hauteurMarche) throw new ErreurSyntaxique('la hauteur de marche est déjà réglée sur cette ligne.', option.ligne);
        forme.hauteurMarche = lireMesure(flux, outils, METRES, EXEMPLES_NAVIGATION.options, 'la hauteur de marche', option.ligne);
      } else {
        throw new ErreurSyntaxique(`« ${option.original ?? option.valeur} » ne se règle pas sur la navigation. Réglages possibles : pente maximale, hauteur de marche. Par exemple : ${EXEMPLES_NAVIGATION.options}`, option.ligne);
      }
    } while (flux.accepter('MOT_CLE', 'et'));
  }
  return forme;
}

/** « sentinelle », « partie.voyageur » : une fiche nommée, lue sans prendre le « vers » qui suit. */
function lireFiche(flux: FluxTokens, quoi: string, ligne: number): Expression {
  const t = flux.actuel();
  if (t.type !== 'IDENTIFIANT') throw new ErreurSyntaxique(`il manque ${quoi}, une fiche avec x, y et z, par son nom : ${EXEMPLES_NAVIGATION.chemin}`, ligne);
  flux.avancer();
  let valeur: Expression = { type: 'Reference', nom: t.original ?? t.valeur, ligne: t.ligne };
  while (flux.verifier('PONCTUATION', '.') && (flux.regarder(1).type === 'IDENTIFIANT' || flux.regarder(1).type === 'MOT_CLE')) {
    flux.avancer();
    const champ = flux.avancer();
    valeur = { type: 'AccesChamp', objet: valeur, champ: champ.original ?? champ.valeur, ligne: t.ligne };
  }
  return valeur;
}

/** Phrase 50 : « chemin depuis sentinelle vers voyageur » : la liste des étapes. */
export function analyserValeurChemin(flux: FluxTokens): ValeurJeu | undefined {
  const token = flux.actuel();
  if (!estLeMot(token, 'chemin') || !estLeMot(flux.regarder(1), 'depuis')) return undefined;
  const ligne = token.ligne;
  flux.avancer();
  flux.avancer();
  const gauche = lireFiche(flux, 'le départ', ligne);
  if (!flux.accepter('MOT_CLE', 'vers') && !accepterMot(flux, 'vers')) throw new ErreurSyntaxique(`le chemin va vers une fiche : ${EXEMPLES_NAVIGATION.chemin}`, ligne);
  const droite = lireFiche(flux, 'l’arrivée', ligne);
  return { type: 'ValeurJeu', operation: 'chemin', gauche, droite, ligne };
}
