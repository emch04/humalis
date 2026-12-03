/**
 * L'analyse syntaxique du palier R3 du rendu réaliste (phrases 67 à 69, validées le 2 déc. 2026 ; la phrase 70, les
 * rayons du soleil, est une option du brouillard, lue dans atmosphere.ts) :
 * - 67 : « lumiere indirecte », « lumiere indirecte qui suit le soleil » : une ligne de la scène, pas une forme (la
 *   lumière indirecte est calculée à la compilation pour toute la scène) ;
 * - 68 : « reflets a 0, 2, 0 dans 20 par 6 par 20 metres » : un lieu de reflets (largeur sur x, hauteur sur y,
 *   profondeur sur z, comme un cube) ;
 * - 69 : « eau a 0, 0, -200 de 400 par 400 avec vagues 0,3 », « eau a 0, 1,5, 0 de 30 par 12 avec couleur "#2f6f73"
 *   et vagues 0,1 » : une surface d'eau, placée et taillée comme un plan.
 *
 * Isolé dans son propre fichier, comme l'atmosphère et le rendu réaliste de R2.
 */
import type { Token } from '../lexer/types.js';
import { normaliser } from '../lexer/motsCles.js';
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { Expression } from './ast.js';
import type { FormeScene, LumiereIndirecte } from './ast-jeux.js';
import type { Outils3d } from './jeux3d.js';
import { estLeMot } from './miseEnPage.js';
import { commenceUneValeur } from './elements.js';

export const EXEMPLES_R3 = {
  indirecte: 'lumiere indirecte',
  suitLeSoleil: 'lumiere indirecte qui suit le soleil',
  reflets: 'reflets a 0, 2, 0 dans 20 par 6 par 20 metres',
  eau: 'eau a 0, 0, -200 de 400 par 400 avec vagues 0,3',
  eauCouleur: 'eau a 0, 1,5, 0 de 30 par 12 avec couleur "#2f6f73" et vagues 0,1',
  rayons: 'brouillard entre 20 et 160 metres avec rayons du soleil',
} as const;

const valeurSuit = (token: Token): boolean => commenceUneValeur(token) || (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '-'));
const finDeLigne = (token: Token): boolean => token.type === 'FIN_LIGNE' || token.type === 'FIN_FICHIER' || token.type === 'DEDENT' || token.type === 'INDENT';
const mot = (token: Token): string => normaliser(token.original ?? token.valeur);
const METRES = ['metre', 'metres', 'm'];

/** « lumiere indirecte » en tête de ligne (lu partout : l'analyse dit s'il est hors d'une scène 3d). */
export function estLumiereIndirecte(flux: FluxTokens): boolean {
  const t = flux.actuel();
  const suivant = flux.regarder(1);
  return estLeMot(t, 'lumiere') && estLeMot(suivant, 'indirecte') && suivant.ligne === t.ligne;
}

/** Phrase 67 : « lumiere indirecte [qui suit le soleil] ». */
export function analyserLumiereIndirecte(flux: FluxTokens): LumiereIndirecte {
  const ligne = flux.actuel().ligne;
  flux.avancer();
  flux.avancer();
  const lumiere: LumiereIndirecte = { type: 'LumiereIndirecte', ligne };
  if (estLeMot(flux.actuel(), 'qui')) {
    flux.avancer();
    const attendus = ['suit', 'le', 'soleil'];
    for (const attendu of attendus) {
      const t = flux.actuel();
      if (finDeLigne(t) || (mot(t) !== attendu && !(attendu === 'le' && flux.accepterLiaison('le')))) {
        throw new ErreurSyntaxique(`la lumière indirecte suit le soleil, et seulement lui : ${EXEMPLES_R3.suitLeSoleil}`, ligne);
      }
      if (mot(t) === attendu) flux.avancer();
    }
    lumiere.suitLeSoleil = true;
  }
  if (!finDeLigne(flux.actuel())) {
    const lu = flux.actuel();
    throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » est de trop : on écrit ${EXEMPLES_R3.indirecte}, ou ${EXEMPLES_R3.suitLeSoleil}`, ligne);
  }
  return lumiere;
}

/** Une taille suivie ou non d'une unité de distance (« 20 metres ») : rend le nombre. */
function lireTaille(flux: FluxTokens, outils: Outils3d, exemple: string, ligne: number): Expression {
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque une taille, en mètres : ${exemple}`, ligne);
  const lue = outils.expression(flux);
  if (lue.type === 'Mesure') {
    if (!METRES.includes(normaliser(lue.unite))) throw new ErreurSyntaxique(`« ${lue.unite} » ne va pas ici : ${exemple}`, ligne);
    return { type: 'Nombre', valeur: lue.valeur, ligne: lue.ligne };
  }
  return lue;
}

function accepterPar(flux: FluxTokens): boolean {
  if (flux.accepter('MOT_CLE', 'par')) return true;
  if (!estLeMot(flux.actuel(), 'par')) return false;
  flux.avancer();
  return true;
}

/** La place « a x, y, z » d'une forme de R3. */
function lirePlace(flux: FluxTokens, outils: Outils3d, exemple: string, ligne: number): [Expression, Expression, Expression] {
  const valeurs: Expression[] = [];
  for (let i = 0; i < 3; i++) {
    if (i > 0 && !flux.accepter('PONCTUATION', ',')) throw new ErreurSyntaxique(`en 3d, une place a trois nombres séparés par une virgule et une espace (x, y, z) : ${exemple}`, ligne);
    if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la place, trois nombres (x, y, z) : ${exemple}`, ligne);
    valeurs.push(outils.expression(flux));
  }
  return valeurs as [Expression, Expression, Expression];
}

/** Phrases 68 (« reflets a … dans … ») et 69 (« eau a … de … ») dans une scène 3d, ou undefined. */
export function analyserFormeR3(flux: FluxTokens, outils: Outils3d): FormeScene | undefined {
  const token = flux.actuel();
  const genre = estLeMot(token, 'reflets') ? 'reflets' : estLeMot(token, 'eau') ? 'eau' : undefined;
  if (!genre || flux.liaisonA(1)?.valeur !== 'a') return undefined;
  const ligne = token.ligne;
  flux.avancer();
  flux.accepterLiaison('a');
  const exemple = genre === 'reflets' ? EXEMPLES_R3.reflets : EXEMPLES_R3.eau;
  const [x, y, z] = lirePlace(flux, outils, exemple, ligne);
  const forme: FormeScene = { type: 'FormeScene', genre, x, y, z, ligne };
  if (genre === 'reflets') {
    if (!estLeMot(flux.actuel(), 'dans') && !flux.accepter('MOT_CLE', 'dans')) {
      throw new ErreurSyntaxique(`un lieu de reflets dit sa taille après « dans » : ${exemple}`, ligne);
    }
    if (estLeMot(flux.actuel(), 'dans')) flux.avancer();
    forme.largeur = lireTaille(flux, outils, exemple, ligne);
    if (!accepterPar(flux)) throw new ErreurSyntaxique(`les tailles sont séparées par « par » : ${exemple}`, ligne);
    forme.hauteur = lireTaille(flux, outils, exemple, ligne);
    if (!accepterPar(flux)) throw new ErreurSyntaxique(`un lieu de reflets a trois tailles : largeur, hauteur, profondeur. ${exemple}`, ligne);
    forme.profondeur = lireTaille(flux, outils, exemple, ligne);
    if (METRES.includes(mot(flux.actuel()))) flux.avancer();
  } else {
    if (!flux.accepterLiaison('de')) throw new ErreurSyntaxique(`l’eau a sa taille, largeur par profondeur : ${exemple}`, ligne);
    forme.largeur = lireTaille(flux, outils, exemple, ligne);
    if (!accepterPar(flux)) throw new ErreurSyntaxique(`les tailles sont séparées par « par » : ${exemple}`, ligne);
    forme.profondeur = lireTaille(flux, outils, exemple, ligne);
    if (METRES.includes(mot(flux.actuel()))) flux.avancer();
    if (flux.accepter('MOT_CLE', 'avec')) {
      do {
        const option = flux.actuel();
        const nom = mot(option);
        if (nom === 'couleur') {
          flux.avancer();
          forme.couleur = outils.couleur(flux);
        } else if (nom === 'vagues' || nom === 'vague') {
          flux.avancer();
          if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la force des vagues, de 0 à 1 : ${exemple}`, ligne);
          forme.vagues = outils.expression(flux);
        } else {
          throw new ErreurSyntaxique(`« ${option.original ?? option.valeur} » ne se règle pas sur l’eau. Réglages possibles : couleur, vagues. Par exemple : ${EXEMPLES_R3.eauCouleur}`, ligne);
        }
      } while (flux.accepter('MOT_CLE', 'et'));
    }
  }
  if (!finDeLigne(flux.actuel())) {
    const lu = flux.actuel();
    throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » est de trop : ${exemple}`, ligne);
  }
  return forme;
}
