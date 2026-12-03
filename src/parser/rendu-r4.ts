/**
 * L'analyse syntaxique du palier R4 du rendu réaliste (phrases 71 et 72, validées le 2 déc. 2026) :
 * - 71 : « et vernis N », « et refraction N », « et velours N », « et translucidite N » : des réglages de
 *   « materiau », lus dans jeux3d.ts comme « lueur » ;
 * - 72 : « vent venant de 1, 0, 0,3 avec force 0,4 » : une ligne de la scène 3d (une par scène), lue ici ;
 *   « … avec feuillage » : une option de « modele » et de « modeles … selon », lue avec leurs autres réglages.
 */
import type { Token } from '../lexer/types.js';
import { normaliser } from '../lexer/motsCles.js';
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { Expression } from './ast.js';
import type { Vent } from './ast-jeux.js';
import { estLeMot } from './miseEnPage.js';
import { commenceUneValeur } from './elements.js';

export const EXEMPLES_R4 = {
  vent: 'vent venant de 1, 0, 0,3 avec force 0,4',
  feuillage: 'modeles "sapin.glb" selon arbres avec feuillage',
  vernis: 'materiau "carrosserie" avec couleur "#b0141c" et metal 0,6 et rugosite 0,4 et vernis 1',
  verre: 'materiau "verre" avec couleur "#ffffff" et rugosite 0 et transparence 1 et refraction 1,5',
  velours: 'materiau "velours" avec couleur "#3b1f5c" et velours 0,8',
  peau: 'materiau "peau" avec couleur "#e0ac8a" et translucidite 0,5',
} as const;

const valeurSuit = (token: Token): boolean => commenceUneValeur(token) || (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '-'));
const finDeLigne = (token: Token): boolean => token.type === 'FIN_LIGNE' || token.type === 'FIN_FICHIER' || token.type === 'DEDENT' || token.type === 'INDENT';
const mot = (token: Token): string => normaliser(token.original ?? token.valeur);

/** « vent venant de … » (ou « vent de … », mal écrit) en tête de ligne : lu partout, l'analyse dit s'il est hors d'une scène 3d. */
export function estVent(flux: FluxTokens): boolean {
  const t = flux.actuel();
  if (!estLeMot(t, 'vent')) return false;
  const suivant = flux.regarder(1);
  if (suivant.ligne !== t.ligne) return false;
  return estLeMot(suivant, 'venant') || (flux.liaisonA(1)?.valeur === 'de' && valeurSuit(suivant));
}

/** Phrase 72 : « vent venant de X, Y, Z avec force N ». */
export function analyserVent(flux: FluxTokens, expression: (flux: FluxTokens) => Expression): Vent {
  const ligne = flux.actuel().ligne;
  const exemple = EXEMPLES_R4.vent;
  flux.avancer();
  if (!estLeMot(flux.actuel(), 'venant')) throw new ErreurSyntaxique(`le vent dit d’où il vient, une direction, et sa force : ${exemple}`, ligne);
  flux.avancer();
  flux.accepterLiaison('de');
  const direction: Expression[] = [];
  for (let i = 0; i < 3; i++) {
    if (i > 0 && !flux.accepter('PONCTUATION', ',')) throw new ErreurSyntaxique(`la direction du vent a trois nombres, séparés par une virgule et une espace : ${exemple}`, ligne);
    if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`la direction du vent a trois nombres : ${exemple}`, ligne);
    direction.push(expression(flux));
  }
  if (!flux.accepter('MOT_CLE', 'avec') || !estLeMot(flux.actuel(), 'force')) throw new ErreurSyntaxique(`le vent a sa force, de 0 (calme) à 2 (tempête) : ${exemple}`, ligne);
  flux.avancer();
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`le vent a sa force, de 0 (calme) à 2 (tempête) : ${exemple}`, ligne);
  const force = expression(flux);
  if (!finDeLigne(flux.actuel())) {
    const lu = flux.actuel();
    throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » est de trop : on écrit ${exemple}`, ligne);
  }
  return { type: 'Vent', direction: direction as [Expression, Expression, Expression], force, ligne };
}

/** Le mot « feuillage » d'une option de modèle. */
export const estFeuillage = (token: Token): boolean => mot(token) === 'feuillage';
