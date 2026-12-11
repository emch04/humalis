/**
 * L'analyse syntaxique des lumières de studio et d'architecture (Zone 8, plan 2026-12-11-z8-unreal.md, § 6.3) :
 * - P2 : `projecteur a X, Y, Z regardant X2, Y2, Z2 [avec angle A degres] [et intensite I] [et couleur C] [et portee P metres] [et ombres]`
 * - P3 : `panneau lumineux a X, Y, Z de L par H regardant X2, Y2, Z2 [avec intensite I] [et couleur C] [et portee P metres] [et ombres]`
 *
 * Isolé dans son propre fichier pour rester ciblé et sans mot réservé global.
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

export const EXEMPLES_LUMIERES_STUDIO = {
  projecteur: 'projecteur a 4, 3,2, 2 regardant 4, 0, 2 avec angle 45 degres et intensite 8 et couleur "#fff1d6" et portee 15 metres',
  panneau: 'panneau lumineux a 0, 4, 2 de 4 par 1,5 regardant 0, 0,8, 0 avec intensite 6 et couleur "#f7fbff"',
} as const;

const valeurSuit = (token: Token): boolean =>
  commenceUneValeur(token) || (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '-'));
const finDeLigne = (token: Token): boolean =>
  token.type === 'FIN_LIGNE' || token.type === 'FIN_FICHIER' || token.type === 'DEDENT' || token.type === 'INDENT';
const mot = (token: Token): string => normaliser(token.original ?? token.valeur);
const METRES = ['metre', 'metres', 'm'];
const DEGRES = ['degre', 'degres'];

function accepterPar(flux: FluxTokens): boolean {
  if (flux.accepter('MOT_CLE', 'par')) return true;
  if (!estLeMot(flux.actuel(), 'par')) return false;
  flux.avancer();
  return true;
}

function lireTroisStudio(flux: FluxTokens, outils: Outils3d, exemple: string, ligne: number): [Expression, Expression, Expression] {
  const valeurs: Expression[] = [];
  for (let i = 0; i < 3; i++) {
    if ((i > 0 && !flux.accepter('PONCTUATION', ',')) || !valeurSuit(flux.actuel())) {
      throw new ErreurSyntaxique(`en 3d, une place a trois nombres séparés par une virgule et une espace (x, y, z) : ${exemple}`, ligne);
    }
    valeurs.push(outils.expression(flux));
  }
  return valeurs as [Expression, Expression, Expression];
}

function lireNombreUnite(flux: FluxTokens, outils: Outils3d, unites: string[], exemple: string, ligne: number): Expression {
  if (!valeurSuit(flux.actuel())) {
    throw new ErreurSyntaxique(`il manque un nombre pour ce réglage : ${exemple}`, ligne);
  }
  const lue = outils.expression(flux);
  if (lue.type === 'Mesure') {
    if (!unites.includes(normaliser(lue.unite))) {
      throw new ErreurSyntaxique(`« ${lue.unite} » ne va pas comme unité ici : ${exemple}`, ligne);
    }
    return { type: 'Nombre', valeur: lue.valeur, ligne: lue.ligne };
  }
  if (unites.includes(mot(flux.actuel()))) flux.avancer();
  return lue;
}

/** Analyse P2 (`projecteur …`) ou P3 (`panneau lumineux …`) dans une scène 3d, ou renvoie `undefined`. */
export function analyserFormeLumiereStudio(flux: FluxTokens, outils: Outils3d): FormeScene | undefined {
  const token = flux.actuel();
  const estProjecteur = estLeMot(token, 'projecteur');
  const estPanneau = estLeMot(token, 'panneau') && estLeMot(flux.regarder(1), 'lumineux') && flux.regarder(1).ligne === token.ligne;
  if (!estProjecteur && !estPanneau) return undefined;

  const ligne = token.ligne;
  const genre = estProjecteur ? 'projecteur' : 'panneau';
  const exemple = estProjecteur ? EXEMPLES_LUMIERES_STUDIO.projecteur : EXEMPLES_LUMIERES_STUDIO.panneau;

  flux.avancer();
  if (estPanneau) flux.avancer();

  if (flux.liaisonAvant()?.valeur !== 'a') {
    throw new ErreurSyntaxique(
      estProjecteur
        ? `un projecteur a sa place, après « a » : ${exemple}`
        : `un panneau lumineux a sa place, après « a » : ${exemple}`,
      ligne,
    );
  }
  flux.accepterLiaison('a');
  const [x, y, z] = lireTroisStudio(flux, outils, exemple, ligne);
  const forme: FormeScene = { type: 'FormeScene', genre, x, y, z, ligne };

  if (estPanneau) {
    if (!flux.accepterLiaison('de') || !valeurSuit(flux.actuel())) {
      throw new ErreurSyntaxique(`un panneau lumineux a sa taille, largeur par hauteur : ${exemple}`, ligne);
    }
    forme.largeur = lireNombreUnite(flux, outils, METRES, exemple, ligne);
    if (!accepterPar(flux) || !valeurSuit(flux.actuel())) {
      throw new ErreurSyntaxique(`un panneau lumineux a deux tailles séparées par « par » (largeur par hauteur) : ${exemple}`, ligne);
    }
    forme.hauteur = lireNombreUnite(flux, outils, METRES, exemple, ligne);
  }

  if (!estLeMot(flux.actuel(), 'regardant')) {
    throw new ErreurSyntaxique(`cette lumière dit ce qu’elle regarde, après « regardant » : ${exemple}`, ligne);
  }
  flux.avancer();
  forme.cible = lireTroisStudio(flux, outils, exemple, ligne);

  const permis = estProjecteur ? ['angle', 'intensite', 'couleur', 'portee', 'ombres'] : ['intensite', 'couleur', 'portee', 'ombres'];
  if (flux.accepter('MOT_CLE', 'avec')) {
    do {
      const option = flux.actuel();
      const nom = mot(option);
      if (!permis.includes(nom)) {
        throw new ErreurSyntaxique(
          `« ${option.original ?? option.valeur} » ne se règle pas ici. Réglages possibles : ${permis.join(', ')}. Par exemple : ${exemple}`,
          option.ligne,
        );
      }
      flux.avancer();
      if (nom === 'angle') {
        forme.angle = lireNombreUnite(flux, outils, DEGRES, exemple, option.ligne);
      } else if (nom === 'intensite') {
        forme.intensite = lireNombreUnite(flux, outils, [], exemple, option.ligne);
      } else if (nom === 'couleur') {
        forme.couleur = outils.couleur(flux);
      } else if (nom === 'portee') {
        forme.portee = lireNombreUnite(flux, outils, METRES, exemple, option.ligne);
      } else if (nom === 'ombres') {
        forme.ombres = true;
      }
    } while (flux.accepter('MOT_CLE', 'et'));
  }

  if (!finDeLigne(flux.actuel())) {
    const lu = flux.actuel();
    throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » est de trop : ${exemple}`, lu.ligne);
  }

  return forme;
}
