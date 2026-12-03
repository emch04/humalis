/**
 * L'analyse syntaxique du palier R2 du rendu réaliste (phrases 63 à 66, validées le 2 déc. 2026) :
 * - 63 et 64 : « rendu realiste », « rendu realiste avec exposition 1,2 et halo 0,6 », « … sans halo et sans ombre de
 *   contact » : une ligne de la scène, pas une forme (la chaîne d'image se prépare au début de la scène) ;
 * - 65 : « mise au point sur voiture avec flou 0,4 », « mise au point a 12 metres » : une forme, réévaluée à chaque
 *   image (la fiche suivie bouge) ;
 * - 66 : « etalonnage "soir-dore.cube" », « etalonnage "soir-dore.cube" a 60 % » : une ligne de la scène.
 *
 * Isolé dans son propre fichier, comme l'atmosphère : jeux.ts et jeux3d.ts n'y gagnent qu'un appel chacun.
 */
import type { Token } from '../lexer/types.js';
import { normaliser } from '../lexer/motsCles.js';
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { Expression } from './ast.js';
import type { Etalonnage, FormeScene, RenduRealiste } from './ast-jeux.js';
import { estLeMot } from './miseEnPage.js';
import { commenceUneValeur } from './elements.js';

export const EXEMPLES_REALISTE = {
  rendu: 'rendu realiste avec exposition 1,2 et halo 0,6',
  sans: 'rendu realiste sans halo et sans ombre de contact',
  miseAuPointFiche: 'mise au point sur voiture avec flou 0,4',
  miseAuPointDistance: 'mise au point a 12 metres',
  etalonnage: 'etalonnage "soir-dore.cube" a 60 %',
} as const;

const valeurSuit = (token: Token): boolean => commenceUneValeur(token) || (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '-'));
const finDeLigne = (token: Token): boolean => token.type === 'FIN_LIGNE' || token.type === 'FIN_FICHIER' || token.type === 'DEDENT' || token.type === 'INDENT';
const mot = (token: Token): string => normaliser(token.original ?? token.valeur);
const METRES = ['metre', 'metres', 'm'];
/** Le petit mot « a », écrit avec ou sans accent (« à 12 mètres », « à 60 % »). */
const accepterA = (flux: FluxTokens): boolean => flux.accepterLiaison('a') || flux.accepterLiaison('à');

/** « rendu realiste » en tête de ligne (lu partout : l'analyse dit s'il est hors d'une scène 3d). */
export function estRenduRealiste(flux: FluxTokens): boolean {
  const t = flux.actuel();
  const suivant = flux.regarder(1);
  return estLeMot(t, 'rendu') && estLeMot(suivant, 'realiste') && suivant.ligne === t.ligne;
}

/** « etalonnage "…" » en tête de ligne ; dans une scène 3d, « etalonnage » suivi d'autre chose (pour dire comment l'écrire). */
export function estEtalonnage(flux: FluxTokens, dansUneScene3d: boolean): boolean {
  const t = flux.actuel();
  if (!estLeMot(t, 'etalonnage')) return false;
  const suivant = flux.regarder(1);
  return suivant.type === 'CHAINE' || (dansUneScene3d && suivant.ligne === t.ligne && !(suivant.type === 'PONCTUATION' && suivant.valeur === '='));
}

/** Un nombre écrit (« 1,2 », « -1 ») ; l'analyse vérifie ses bornes. */
function lireNombre(flux: FluxTokens, lireExpression: (f: FluxTokens) => Expression, exemple: string, quoi: string, ligne: number): Expression {
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque ${quoi}, un nombre : ${exemple}`, ligne);
  return lireExpression(flux);
}

/** Phrases 63 et 64 : « rendu realiste [avec … | sans …] ». */
export function analyserRenduRealiste(flux: FluxTokens, lireExpression: (f: FluxTokens) => Expression): RenduRealiste {
  const debut = flux.actuel();
  const ligne = debut.ligne;
  flux.avancer();
  flux.avancer();
  const rendu: RenduRealiste = { type: 'RenduRealiste', ligne };
  if (finDeLigne(flux.actuel())) return rendu;
  let mode: 'avec' | 'sans';
  if (flux.accepter('MOT_CLE', 'avec')) mode = 'avec';
  else if (estLeMot(flux.actuel(), 'sans')) {
    flux.avancer();
    mode = 'sans';
  } else {
    const lu = flux.actuel();
    throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » ne va pas ici. Le rendu réaliste se règle avec « avec » ou « sans » : ${EXEMPLES_REALISTE.rendu}, ou ${EXEMPLES_REALISTE.sans}`, ligne);
  }
  for (;;) {
    const option = flux.actuel();
    if (mode === 'sans') {
      if (estLeMot(option, 'halo')) {
        flux.avancer();
        rendu.sansHalo = true;
      } else if (estLeMot(option, 'ombre') && estLeMot(flux.regarder(1), 'contact')) {
        flux.avancer();
        flux.avancer();
        rendu.sansContact = true;
      } else {
        throw new ErreurSyntaxique(`on retire « halo » ou « ombre de contact » du rendu réaliste : ${EXEMPLES_REALISTE.sans}`, ligne);
      }
    } else {
      const nom = mot(option);
      if (nom === 'exposition') {
        flux.avancer();
        rendu.exposition = lireNombre(flux, lireExpression, EXEMPLES_REALISTE.rendu, 'l’exposition', ligne);
      } else if (nom === 'halo') {
        flux.avancer();
        rendu.halo = lireNombre(flux, lireExpression, EXEMPLES_REALISTE.rendu, 'la force du halo, de 0 à 1,', ligne);
      } else {
        throw new ErreurSyntaxique(`« ${option.original ?? option.valeur} » ne se règle pas sur le rendu réaliste. Réglages possibles : exposition, halo ; et on retire avec « sans » : halo, ombre de contact. Par exemple : ${EXEMPLES_REALISTE.rendu}`, ligne);
      }
    }
    if (!flux.accepter('MOT_CLE', 'et')) break;
    if (estLeMot(flux.actuel(), 'sans')) {
      flux.avancer();
      mode = 'sans';
    } else if (flux.accepter('MOT_CLE', 'avec')) {
      mode = 'avec';
    }
  }
  if (!finDeLigne(flux.actuel())) {
    const lu = flux.actuel();
    throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » est de trop ; les réglages du rendu réaliste sont séparés par « et » : ${EXEMPLES_REALISTE.rendu}`, ligne);
  }
  return rendu;
}

/** Phrase 66 : « etalonnage "soir-dore.cube" [a 60 %] ». */
export function analyserEtalonnage(flux: FluxTokens, lireExpression: (f: FluxTokens) => Expression): Etalonnage {
  const ligne = flux.actuel().ligne;
  flux.avancer();
  if (flux.actuel().type !== 'CHAINE') {
    throw new ErreurSyntaxique(`la table d’étalonnage est un fichier .cube, écrit entre guillemets en toutes lettres (il est converti à la compilation) : ${EXEMPLES_REALISTE.etalonnage}`, ligne);
  }
  const etalonnage: Etalonnage = { type: 'Etalonnage', fichier: flux.avancer().valeur, ligne };
  if (accepterA(flux)) {
    if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la force de l’étalonnage, en pour cent : ${EXEMPLES_REALISTE.etalonnage}`, ligne);
    const force = lireExpression(flux);
    // « 60 % » : le lexer peut lire « 60 % » comme une mesure en pour cent, ou le nombre suivi du signe.
    if (force.type === 'Mesure') {
      if (force.unite !== '%' && normaliser(force.unite) !== 'pourcent' && normaliser(force.unite) !== 'pourcents') throw new ErreurSyntaxique(`« ${force.unite} » ne va pas ici : la force de l’étalonnage est en pour cent. ${EXEMPLES_REALISTE.etalonnage}`, ligne);
      etalonnage.force = { type: 'Nombre', valeur: force.valeur, ligne: force.ligne };
    } else {
      if (!flux.accepter('PONCTUATION', '%')) throw new ErreurSyntaxique(`la force de l’étalonnage est en pour cent, suivie de « % » : ${EXEMPLES_REALISTE.etalonnage}`, ligne);
      etalonnage.force = force;
    }
  }
  if (!finDeLigne(flux.actuel())) {
    const lu = flux.actuel();
    throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » est de trop : ${EXEMPLES_REALISTE.etalonnage}`, ligne);
  }
  return etalonnage;
}

/** Phrase 65 : « mise au point sur fiche [avec flou N] » ou « mise au point a N metres [avec flou N] » ; undefined sinon. */
export function analyserFormeMiseAuPoint(flux: FluxTokens, lireExpression: (f: FluxTokens) => Expression): FormeScene | undefined {
  const token = flux.actuel();
  if (!estLeMot(token, 'mise') || !estLeMot(flux.regarder(1), 'point') || flux.liaisonA(1)?.valeur !== 'au') return undefined;
  const ligne = token.ligne;
  flux.avancer();
  flux.avancer();
  const zero: Expression = { type: 'Nombre', valeur: 0, ligne };
  const forme: FormeScene = { type: 'FormeScene', genre: 'miseAuPoint', x: zero, y: zero, ligne };
  const aide = `${EXEMPLES_REALISTE.miseAuPointFiche}, ou ${EXEMPLES_REALISTE.miseAuPointDistance}`;
  if (flux.accepter('MOT_CLE', 'sur') || (estLeMot(flux.actuel(), 'sur') && (flux.avancer(), true))) {
    if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la fiche que la mise au point rend nette : ${EXEMPLES_REALISTE.miseAuPointFiche}`, ligne);
    forme.suivi = lireExpression(flux);
  } else if (accepterA(flux)) {
    if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la distance de la mise au point, en mètres : ${EXEMPLES_REALISTE.miseAuPointDistance}`, ligne);
    const lue = lireExpression(flux);
    if (lue.type === 'Mesure') {
      if (!METRES.includes(normaliser(lue.unite))) throw new ErreurSyntaxique(`« ${lue.unite} » ne va pas ici : la distance de la mise au point est en mètres. ${EXEMPLES_REALISTE.miseAuPointDistance}`, ligne);
      forme.distance = { type: 'Nombre', valeur: lue.valeur, ligne: lue.ligne };
    } else {
      if (METRES.includes(mot(flux.actuel()))) flux.avancer();
      forme.distance = lue;
    }
  } else {
    throw new ErreurSyntaxique(`la mise au point dit ce qu’elle rend net, une fiche ou une distance : ${aide}`, ligne);
  }
  if (flux.accepter('MOT_CLE', 'avec')) {
    if (!estLeMot(flux.actuel(), 'flou')) {
      const lu = flux.actuel();
      throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » ne se règle pas sur la mise au point. Réglage possible : flou. Par exemple : ${EXEMPLES_REALISTE.miseAuPointFiche}`, ligne);
    }
    flux.avancer();
    forme.flou = lireNombre(flux, lireExpression, EXEMPLES_REALISTE.miseAuPointFiche, 'la force du flou, de 0 à 1,', ligne);
  }
  if (!finDeLigne(flux.actuel())) {
    const lu = flux.actuel();
    throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » est de trop : ${aide}`, ligne);
  }
  return forme;
}
