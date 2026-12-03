/**
 * L'analyse syntaxique de l'instanciation 3D et des niveaux de détail (niveau 5D des jeux, phrase 46) :
 * - « modeles "sapin.glb" selon foret avec portee 250 metres » ;
 * - « modeles "sapin.glb" selon foret avec portee 250 metres et modele lointain "sapin-loin.glb" apres 80 metres » ;
 * - « modele "tour.glb" a 120, 0, -90 avec modele lointain "tour-loin.glb" apres 100 metres ».
 *
 * Isolé dans son propre fichier pour garder les changements dans jeux3d.ts et jeux.ts minimaux.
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
import { lireSansOmbre } from './atmosphere.js';

const valeurSuit = (token: Token): boolean => commenceUneValeur(token) || (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '-'));
const mot = (token: Token): string => normaliser(token.original ?? token.valeur);
const METRES = ['metre', 'metres', 'm'];

export const EXEMPLES_INSTANCES = {
  modeles: 'modeles "sapin.glb" selon foret avec portee 250 metres',
  lointain: 'modeles "sapin.glb" selon foret avec portee 250 metres et modele lointain "sapin-loin.glb" apres 80 metres',
  modeleLointain: 'modele "tour.glb" a 120, 0, -90 avec modele lointain "tour-loin.glb" apres 100 metres',
} as const;

/** Une distance suivie ou non d'une unité en mètres (« 250 metres », « 80 m », « 80 »). */
function lireMetres(flux: FluxTokens, outils: Outils3d, exemple: string, ligne: number): Expression {
  if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque une distance en mètres : ${exemple}`, ligne);
  const lue = outils.expression(flux);
  if (lue.type === 'Mesure') {
    if (!METRES.includes(normaliser(lue.unite))) throw new ErreurSyntaxique(`« ${lue.unite} » ne va pas ici : ${exemple}`, ligne);
    return { type: 'Nombre', valeur: lue.valeur, ligne: lue.ligne };
  }
  if (METRES.includes(mot(flux.actuel()))) flux.avancer();
  return lue;
}

/**
 * Lit l'option « modele lointain "…" apres N metres » (après que le mot « modele » a déjà été consommé),
 * partagée entre « modele "…" » et « modeles "…" selon … ».
 */
export function lireOptionModeleLointain(flux: FluxTokens, outils: Outils3d, forme: FormeScene, ligne: number): void {
  const exemple = forme.genre === 'modeles' ? EXEMPLES_INSTANCES.lointain : EXEMPLES_INSTANCES.modeleLointain;
  if (!estLeMot(flux.actuel(), 'lointain')) {
    throw new ErreurSyntaxique(`on écrit « modele lointain "…" apres N metres » : ${exemple}`, ligne);
  }
  flux.avancer();
  if (flux.actuel().type !== 'CHAINE') {
    throw new ErreurSyntaxique(`le fichier du modèle lointain s’écrit entre guillemets, en toutes lettres : il est lu à la compilation. ${exemple}`, ligne);
  }
  forme.modeleLointain = flux.avancer().valeur;
  if (!estLeMot(flux.actuel(), 'apres')) {
    throw new ErreurSyntaxique(`un modèle lointain indique sa distance de bascule après « apres » : ${exemple}`, ligne);
  }
  flux.avancer();
  forme.distanceLointain = lireMetres(flux, outils, exemple, ligne);
}

/** Phrase 46 : « modeles "sapin.glb" selon foret [avec portee 250 metres [et modele lointain "sapin-loin.glb" apres 80 metres]] [sans ombre] ». */
export function analyserFormeInstances(flux: FluxTokens, outils: Outils3d): FormeScene | undefined {
  const token = flux.actuel();
  if (!estLeMot(token, 'modeles')) return undefined;
  const exemple = EXEMPLES_INSTANCES.modeles;
  const ligne = token.ligne;
  flux.avancer();

  if (flux.actuel().type !== 'CHAINE') {
    throw new ErreurSyntaxique(`le fichier des modèles s’écrit entre guillemets, en toutes lettres : il est lu à la compilation. ${exemple}`, ligne);
  }
  const fichier = flux.avancer().valeur;

  if (!estLeMot(flux.actuel(), 'selon')) {
    throw new ErreurSyntaxique(`« modeles » demande la liste des placements après « selon » : ${exemple}`, ligne);
  }
  flux.avancer();
  if (!valeurSuit(flux.actuel())) {
    throw new ErreurSyntaxique(`il manque la liste des fiches après « selon » : ${exemple}`, ligne);
  }
  const sourceInstances = outils.expression(flux);

  const zero: Expression = { type: 'Nombre', valeur: 0, ligne };
  const forme: FormeScene = {
    type: 'FormeScene',
    genre: 'modeles',
    x: zero,
    y: zero,
    fichier,
    sourceInstances,
    ligne,
  };

  lireSansOmbre(flux, forme, exemple);
  if (flux.accepter('MOT_CLE', 'avec')) {
    do {
      const option = flux.actuel();
      const nom = mot(option);
      if (nom === 'portee') {
        flux.avancer();
        forme.portee = lireMetres(flux, outils, exemple, option.ligne);
      } else if (nom === 'modele') {
        flux.avancer();
        lireOptionModeleLointain(flux, outils, forme, option.ligne);
      } else if (nom === 'feuillage') {
        // Palier R4 (phrase 72) : les modèles plient au vent de la scène.
        flux.avancer();
        forme.feuillage = true;
      } else {
        throw new ErreurSyntaxique(`« ${option.original ?? option.valeur} » ne se règle pas sur « modeles ». Réglages possibles : portee, modele lointain, feuillage. Par exemple : ${EXEMPLES_INSTANCES.lointain}`, option.ligne);
      }
    } while (flux.accepter('MOT_CLE', 'et'));
  }
  lireSansOmbre(flux, forme, exemple);
  return forme;
}
