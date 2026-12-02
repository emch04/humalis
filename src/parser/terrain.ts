/**
 * L'analyse syntaxique du terrain 3D et de l'altitude du sol (niveau 5C des jeux, phrase 45) :
 * - « terrain "vallee.png" a 0, 0, 0 de 500 par 500 metres et hauteur 80 metres avec materiau "herbe" » ;
 * - « terrain "vallee.png" a 0, 0, 0 de 500 par 500 metres et hauteur 80 metres avec materiau "herbe" et materiau de pente "roche" » ;
 * - « hauteur du terrain "vallee.png" a voyageur.x, voyageur.z ».
 *
 * Isolé dans son propre fichier pour garder les changements dans jeux3d.ts et parser.ts minimaux.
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
import { lireSansOmbre } from './atmosphere.js';

const valeurSuit = (token: Token): boolean => commenceUneValeur(token) || (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '-'));
const mot = (token: Token): string => normaliser(token.original ?? token.valeur);
const METRES = ['metre', 'metres', 'm'];

export const EXEMPLES_TERRAIN = {
  terrain: 'terrain "vallee.png" a 0, 0, 0 de 500 par 500 metres et hauteur 80 metres avec materiau "herbe"',
  terrainPente: 'terrain "vallee.png" a 0, 0, 0 de 500 par 500 metres et hauteur 80 metres avec materiau "herbe" et materiau de pente "roche"',
  hauteur: 'hauteur du terrain "vallee.png" a voyageur.x, voyageur.z',
} as const;

function accepterPar(flux: FluxTokens): boolean {
  if (flux.accepter('MOT_CLE', 'par')) return true;
  if (!estLeMot(flux.actuel(), 'par')) return false;
  flux.avancer();
  return true;
}

/** Une distance suivie ou non d'une unité en mètres (« 500 metres », « 80 m », « 500 »). */
function lireMetres(flux: FluxTokens, outils: Outils3d, exemple: string, ligne: number): Expression {
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque une mesure en mètres : ${exemple}`, ligne);
  const lue = outils.expression(flux);
  if (lue.type === 'Mesure') {
    if (!METRES.includes(normaliser(lue.unite))) throw new ErreurSyntaxique(`« ${lue.unite} » ne va pas ici : ${exemple}`, ligne);
    return { type: 'Nombre', valeur: lue.valeur, ligne: lue.ligne };
  }
  if (METRES.includes(mot(flux.actuel()))) flux.avancer();
  return lue;
}

/** « x, y, z » : trois valeurs séparées par des virgules. */
function lireTrois(flux: FluxTokens, outils: Outils3d, exemple: string, ligne: number): [Expression, Expression, Expression] {
  flux.accepterLiaison('a');
  const valeurs: Expression[] = [];
  for (let i = 0; i < 3; i++) {
    if (i > 0 && !flux.accepter('PONCTUATION', ',')) {
      throw new ErreurSyntaxique(`un terrain a sa place en trois nombres (x, y, z) : ${exemple}`, ligne);
    }
    if (!valeurSuit(flux.actuel())) {
      throw new ErreurSyntaxique(`il manque la place du terrain (x, y, z) : ${exemple}`, ligne);
    }
    valeurs.push(outils.expression(flux));
  }
  return valeurs as [Expression, Expression, Expression];
}

/** Phrase 45 : « terrain "vallee.png" a 0, 0, 0 de 500 par 500 metres et hauteur 80 metres avec materiau "herbe" [et materiau de pente "roche"] ». */
export function analyserFormeTerrain(flux: FluxTokens, outils: Outils3d): FormeScene | undefined {
  const token = flux.actuel();
  if (!estLeMot(token, 'terrain')) return undefined;
  const exemple = EXEMPLES_TERRAIN.terrain;
  const ligne = token.ligne;
  flux.avancer();

  if (flux.actuel().type !== 'CHAINE') {
    throw new ErreurSyntaxique(`l’image d’altitudes d’un terrain s’écrit entre guillemets, en toutes lettres : elle est lue à la compilation. ${exemple}`, ligne);
  }
  const fichier = flux.avancer().valeur;

  if (flux.liaisonAvant()?.valeur !== 'a') {
    throw new ErreurSyntaxique(`un terrain a sa place, après « a » : ${exemple}`, ligne);
  }
  const [x, y, z] = lireTrois(flux, outils, exemple, ligne);

  if (!flux.accepterLiaison('de')) {
    throw new ErreurSyntaxique(`un terrain a sa taille horizontale, après « de » : ${exemple}`, ligne);
  }
  const largeur = lireMetres(flux, outils, exemple, ligne);
  if (!accepterPar(flux)) {
    throw new ErreurSyntaxique(`la largeur et la profondeur d’un terrain sont séparées par « par » : ${exemple}`, ligne);
  }
  const profondeur = lireMetres(flux, outils, exemple, ligne);

  if (!flux.accepter('MOT_CLE', 'et') || !estLeMot(flux.actuel(), 'hauteur')) {
    throw new ErreurSyntaxique(`un terrain donne sa hauteur maximale après « et hauteur » : ${exemple}`, ligne);
  }
  flux.avancer();
  const hauteur = lireMetres(flux, outils, exemple, ligne);

  const forme: FormeScene = {
    type: 'FormeScene',
    genre: 'terrain',
    fichier,
    x,
    y,
    z,
    largeur,
    profondeur,
    hauteur,
    ligne,
  };

  lireSansOmbre(flux, forme, exemple);
  if (flux.accepter('MOT_CLE', 'avec')) {
    do {
      const option = flux.actuel();
      const nom = mot(option);
      if (nom === 'materiau') {
        flux.avancer();
        if (estLeMot(flux.actuel(), 'pente')) {
          flux.avancer();
          if (flux.actuel().type !== 'CHAINE') {
            throw new ErreurSyntaxique(`le matériau de pente s’écrit entre guillemets : ${EXEMPLES_TERRAIN.terrainPente}`, option.ligne);
          }
          forme.materiauPente = flux.avancer().valeur;
        } else {
          if (flux.actuel().type !== 'CHAINE') {
            throw new ErreurSyntaxique(`le nom du matériau d’un terrain s’écrit entre guillemets : ${exemple}`, option.ligne);
          }
          forme.materiau = flux.avancer().valeur;
        }
      } else if (nom === 'couleur') {
        flux.avancer();
        forme.couleur = outils.couleur(flux);
      } else if (nom === 'rebond') {
        flux.avancer();
        forme.rebond = outils.expression(flux);
      } else if (nom === 'frottement') {
        flux.avancer();
        forme.frottement = outils.expression(flux);
      } else {
        throw new ErreurSyntaxique(`« ${option.original ?? option.valeur} » ne se règle pas sur un terrain. Réglages possibles : materiau, materiau de pente, couleur, rebond, frottement. Par exemple : ${EXEMPLES_TERRAIN.terrainPente}`, option.ligne);
      }
    } while (flux.accepter('MOT_CLE', 'et'));
  }
  lireSansOmbre(flux, forme, exemple);
  return forme;
}

/** Phrase 45 : « hauteur du terrain "vallee.png" a voyageur.x, voyageur.z » : une valeur numérique. */
export function analyserValeurTerrain(flux: FluxTokens, outils: Outils3d): ValeurJeu | undefined {
  const token = flux.actuel();
  if (!estLeMot(token, 'hauteur') || !estLeMot(flux.regarder(1), 'terrain')) return undefined;
  const liaison = flux.liaisonA(1)?.valeur;
  if (liaison !== 'du' && liaison !== 'de') return undefined;
  const exemple = EXEMPLES_TERRAIN.hauteur;
  const ligne = token.ligne;
  flux.avancer();
  flux.avancer();
  if (flux.actuel().type !== 'CHAINE') {
    throw new ErreurSyntaxique(`le fichier du terrain s’écrit entre guillemets : ${exemple}`, ligne);
  }
  const fichier = flux.avancer().valeur;
  if (!flux.accepterLiaison('a') || !valeurSuit(flux.actuel())) {
    throw new ErreurSyntaxique(`donnez les coordonnées x et z après « a » : ${exemple}`, ligne);
  }
  const gauche = outils.expression(flux);
  if (!flux.accepter('PONCTUATION', ',') || !valeurSuit(flux.actuel())) {
    throw new ErreurSyntaxique(`les coordonnées x et z sont séparées par une virgule : ${exemple}`, ligne);
  }
  const droite = outils.expression(flux);
  return { type: 'ValeurJeu', operation: 'hauteurTerrain', fichier, gauche, droite, ligne };
}
