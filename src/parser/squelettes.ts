/**
 * L'analyse syntaxique des animations de squelettes 3D (niveau 5B des jeux, phrase 49) :
 * - « modele "voyageur.glb" a … avec animation allure en fondu de 0,25 seconde » ;
 * - « modele "voyageur.glb" a … avec melange de "marcher" et "courir" par facteur » ;
 * - « modele "voyageur.glb" a … avec animation "saluer" sans boucle et vitesse 1,2 ».
 *
 * Isolé dans son propre fichier pour garder les changements dans jeux3d.ts minimaux.
 */
import type { Token } from '../lexer/types.js';
import { normaliser } from '../lexer/motsCles.js';
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { Expression } from './ast.js';
import type { FormeScene } from './ast-jeux.js';
import type { Outils3d } from './jeux3d.js';
import { estLeMot } from './miseEnPage.js';
import { commenceUneValeur } from './elements.js';

const valeurSuit = (token: Token): boolean => commenceUneValeur(token) || (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '-'));
const mot = (token: Token): string => normaliser(token.original ?? token.valeur);
const DIVISEURS_FONDU: Record<string, number> = { milliseconde: 1000, millisecondes: 1000, ms: 1000, seconde: 1, secondes: 1, s: 1 };

export const EXEMPLES_SQUELETTES = {
  fondu: 'modele "voyageur.glb" a 0, 0, 0 avec animation allure en fondu de 0,25 seconde',
  melange: 'modele "voyageur.glb" a 0, 0, 0 avec melange de "marcher" et "courir" par facteur',
  vitesse: 'modele "voyageur.glb" a 0, 0, 0 avec animation "saluer" sans boucle et vitesse 1,2',
} as const;

function accepterPar(flux: FluxTokens): boolean {
  if (flux.accepter('MOT_CLE', 'par')) return true;
  if (!estLeMot(flux.actuel(), 'par')) return false;
  flux.avancer();
  return true;
}

/** Une durée de fondu en secondes (« 0,25 seconde », « 250 millisecondes », « duree secondes »). */
function lireDureeFondu(flux: FluxTokens, outils: Outils3d, ligne: number): Expression {
  if (!valeurSuit(flux.actuel())) {
    throw new ErreurSyntaxique(`il manque la durée du fondu, en secondes : ${EXEMPLES_SQUELETTES.fondu}`, ligne);
  }
  const lue = outils.expression(flux);
  if (lue.type === 'Mesure') {
    const diviseur = DIVISEURS_FONDU[normaliser(lue.unite)];
    if (diviseur === undefined) {
      throw new ErreurSyntaxique(`la durée d’un fondu se compte en secondes ou en millisecondes : ${EXEMPLES_SQUELETTES.fondu}`, ligne);
    }
    return { type: 'Nombre', valeur: lue.valeur / diviseur, ligne: lue.ligne };
  }
  const diviseur = DIVISEURS_FONDU[mot(flux.actuel())];
  if (diviseur === undefined) {
    throw new ErreurSyntaxique(`il manque l’unité après la durée du fondu (seconde ou milliseconde) : ${EXEMPLES_SQUELETTES.fondu}`, ligne);
  }
  flux.avancer();
  if (diviseur === 1) return lue;
  if (lue.type === 'Nombre') return { type: 'Nombre', valeur: lue.valeur / diviseur, ligne: lue.ligne };
  return { type: 'Calcul', operateur: '/', gauche: lue, droite: { type: 'Nombre', valeur: diviseur, ligne }, ligne };
}

/** Modificateurs qui suivent « animation … » ou « melange … » : « en fondu de 0,25 seconde », « sans boucle ». */
function lireModificateursAnimation(flux: FluxTokens, outils: Outils3d, forme: FormeScene): void {
  for (;;) {
    if (estLeMot(flux.actuel(), 'en') && estLeMot(flux.regarder(1), 'fondu')) {
      const ligne = flux.actuel().ligne;
      flux.avancer();
      flux.avancer();
      if (!flux.accepterLiaison('de')) {
        throw new ErreurSyntaxique(`la durée du fondu s’écrit après « de » : ${EXEMPLES_SQUELETTES.fondu}`, ligne);
      }
      forme.fonduAnimation = lireDureeFondu(flux, outils, ligne);
      continue;
    }
    if (estLeMot(flux.actuel(), 'sans') && estLeMot(flux.regarder(1), 'boucle')) {
      flux.avancer();
      flux.avancer();
      forme.sansBoucle = true;
      continue;
    }
    break;
  }
}

/** Option « animation <expr> [en fondu de <duree>] [sans boucle] » (phrases 24 et 49). */
export function lireOptionAnimation(flux: FluxTokens, outils: Outils3d, forme: FormeScene, ligne: number): void {
  if (!valeurSuit(flux.actuel())) {
    throw new ErreurSyntaxique(`il manque le nom de l’animation : ${EXEMPLES_SQUELETTES.fondu}`, ligne);
  }
  forme.animationModele = outils.expression(flux);
  lireModificateursAnimation(flux, outils, forme);
}

/** Option « melange de <anim1> et <anim2> par <facteur> [en fondu de <duree>] [sans boucle] » (phrase 49). */
export function lireOptionMelange(flux: FluxTokens, outils: Outils3d, forme: FormeScene, ligne: number): void {
  if (!flux.accepterLiaison('de') || !valeurSuit(flux.actuel())) {
    throw new ErreurSyntaxique(`un mélange nomme deux animations après « de » : ${EXEMPLES_SQUELETTES.melange}`, ligne);
  }
  const premiere = outils.expression(flux);
  if (!flux.accepter('MOT_CLE', 'et') || !valeurSuit(flux.actuel())) {
    throw new ErreurSyntaxique(`les deux animations d’un mélange sont séparées par « et » : ${EXEMPLES_SQUELETTES.melange}`, ligne);
  }
  const seconde = outils.expression(flux);
  if (!accepterPar(flux) || !valeurSuit(flux.actuel())) {
    throw new ErreurSyntaxique(`un mélange donne son facteur après « par », de 0 à 1 : ${EXEMPLES_SQUELETTES.melange}`, ligne);
  }
  const facteur = outils.expression(flux);
  forme.melangeAnimation = { premiere, seconde, facteur };
  lireModificateursAnimation(flux, outils, forme);
}

/** Option « vitesse <expr> » sur un modèle animé (phrase 49). */
export function lireOptionVitesseAnimation(flux: FluxTokens, outils: Outils3d, forme: FormeScene, ligne: number): void {
  if (!valeurSuit(flux.actuel())) {
    throw new ErreurSyntaxique(`il manque la vitesse de l’animation, plus grande que 0 : ${EXEMPLES_SQUELETTES.vitesse}`, ligne);
  }
  forme.vitesseAnimation = outils.expression(flux);
}
