/**
 * L'analyse syntaxique de l'atmosphère 3D (niveau 5A des jeux, phrases 42 à 44) :
 * - 42 : « lumiere du soleil ... et ombres [sur 80 metres] » et « ... sans ombre » sur une forme ou un modèle ;
 * - 43 : « ciel avec heure 17,5 et nuages 0,4 » ou « ciel avec image "coucher-soleil.hdr" » ;
 * - 44 : « brouillard entre 40 et 220 metres [avec couleur "#c9d9e8"] ».
 *
 * Isolé dans son propre fichier pour garder les changements dans jeux3d.ts et parser.ts minimaux.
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
const METRES = ['metre', 'metres', 'm'];

export const EXEMPLES_ATMOSPHERE = {
  cielHeure: 'ciel avec heure 17,5 et nuages 0,4',
  cielImage: 'ciel avec image "coucher-soleil.hdr"',
  brouillard: 'brouillard entre 40 et 220 metres',
  brouillardCouleur: 'brouillard entre 30 et 180 metres avec couleur "#c9d9e8"',
  brouillardRayons: 'brouillard entre 20 et 160 metres avec rayons du soleil',
  ombres: 'lumiere du soleil venant de 1, -2, -1 avec intensite 3 et ombres sur 80 metres',
} as const;

/** Une valeur suivie ou non d'une unité de distance (« 80 metres ») : rend le nombre. */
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

/** Option « ombres [sur 80 metres] » sur un soleil (phrase 42). */
export function lireOptionOmbres(flux: FluxTokens, outils: Outils3d, forme: FormeScene, ligne: number): void {
  forme.ombres = true;
  if (flux.accepter('MOT_CLE', 'sur') || (estLeMot(flux.actuel(), 'sur') && (flux.avancer(), true))) {
    forme.porteeOmbres = lireMetres(flux, outils, EXEMPLES_ATMOSPHERE.ombres, ligne);
  }
}

/** Mention « sans ombre » sur une forme 3D ou un modèle (phrase 42). */
export function lireSansOmbre(flux: FluxTokens, forme: FormeScene, exemple: string): void {
  if (!estLeMot(flux.actuel(), 'sans')) return;
  const ligne = flux.actuel().ligne;
  flux.avancer();
  if (!estLeMot(flux.actuel(), 'ombre')) {
    throw new ErreurSyntaxique(`on écrit « sans ombre » sur une forme ou un modèle : ${exemple} sans ombre`, ligne);
  }
  flux.avancer();
  forme.sansOmbre = true;
}

/** Phrases 43 (« ciel ... ») et 44 (« brouillard ... ») dans une scène 3d, ou undefined. */
export function analyserFormeAtmosphere(flux: FluxTokens, outils: Outils3d): FormeScene | undefined {
  const token = flux.actuel();
  const zero: Expression = { type: 'Nombre', valeur: 0, ligne: token.ligne };
  const base = { type: 'FormeScene' as const, x: zero, y: zero, ligne: token.ligne };

  if (estLeMot(token, 'ciel')) {
    flux.avancer();
    if (!flux.accepter('MOT_CLE', 'avec')) {
      throw new ErreurSyntaxique(`un ciel se règle avec une heure ou une image : ${EXEMPLES_ATMOSPHERE.cielHeure}, ou ${EXEMPLES_ATMOSPHERE.cielImage}`, token.ligne);
    }
    const forme: FormeScene = { ...base, genre: 'ciel' };
    do {
      const option = flux.actuel();
      const nom = mot(option);
      if (nom === 'image') {
        flux.avancer();
        if (flux.actuel().type !== 'CHAINE') {
          throw new ErreurSyntaxique(`l’image panoramique du ciel s’écrit entre guillemets, en toutes lettres : elle est convertie à la compilation. ${EXEMPLES_ATMOSPHERE.cielImage}`, option.ligne);
        }
        forme.fichier = flux.avancer().valeur;
      } else if (nom === 'heure') {
        flux.avancer();
        if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque l’heure du ciel, de 0 à 24 : ${EXEMPLES_ATMOSPHERE.cielHeure}`, option.ligne);
        forme.heure = outils.expression(flux);
      } else if (nom === 'nuages' || nom === 'nuage') {
        flux.avancer();
        if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la couverture de nuages, de 0 à 1 : ${EXEMPLES_ATMOSPHERE.cielHeure}`, option.ligne);
        forme.nuages = outils.expression(flux);
      } else {
        throw new ErreurSyntaxique(`« ${option.original ?? option.valeur} » ne se règle pas sur le ciel. Réglages possibles : heure, nuages, image. Par exemple : ${EXEMPLES_ATMOSPHERE.cielHeure}`, option.ligne);
      }
    } while (flux.accepter('MOT_CLE', 'et'));

    if (forme.fichier !== undefined && (forme.heure !== undefined || forme.nuages !== undefined)) {
      throw new ErreurSyntaxique(`un ciel a soit une heure (et des nuages), soit une image panoramique, pas les deux : ${EXEMPLES_ATMOSPHERE.cielHeure}, ou ${EXEMPLES_ATMOSPHERE.cielImage}`, token.ligne);
    }
    if (forme.fichier === undefined && forme.heure === undefined) {
      throw new ErreurSyntaxique(`un ciel sans image a besoin d’une heure, de 0 à 24 : ${EXEMPLES_ATMOSPHERE.cielHeure}`, token.ligne);
    }
    return forme;
  }

  if (estLeMot(token, 'brouillard')) {
    flux.avancer();
    if (!estLeMot(flux.actuel(), 'entre')) {
      throw new ErreurSyntaxique(`le brouillard donne sa distance de début et sa distance de fin avec « entre » : ${EXEMPLES_ATMOSPHERE.brouillard}`, token.ligne);
    }
    flux.avancer();
    const debut = lireMetres(flux, outils, EXEMPLES_ATMOSPHERE.brouillard, token.ligne);
    if (!flux.accepter('MOT_CLE', 'et')) {
      throw new ErreurSyntaxique(`les deux distances du brouillard sont séparées par « et » : ${EXEMPLES_ATMOSPHERE.brouillard}`, token.ligne);
    }
    const fin = lireMetres(flux, outils, EXEMPLES_ATMOSPHERE.brouillard, token.ligne);
    const forme: FormeScene = { ...base, genre: 'brouillard', debut, fin };
    if (flux.accepter('MOT_CLE', 'avec')) {
      // « avec couleur "…" », « avec rayons du soleil » (palier R3, phrase 70), ou les deux séparés par « et ».
      do {
        const option = flux.actuel();
        if (estLeMot(option, 'couleur') && forme.couleur === undefined) {
          flux.avancer();
          forme.couleur = outils.couleur(flux);
        } else if (estLeMot(option, 'rayons') && !forme.rayons) {
          flux.avancer();
          flux.accepterLiaison('du');
          if (!estLeMot(flux.actuel(), 'soleil')) {
            throw new ErreurSyntaxique(`on écrit « rayons du soleil » : ${EXEMPLES_ATMOSPHERE.brouillardRayons}`, option.ligne);
          }
          flux.avancer();
          forme.rayons = true;
        } else {
          throw new ErreurSyntaxique(`« ${option.original ?? option.valeur} » ne se règle pas sur le brouillard. Réglages possibles : couleur, rayons du soleil. Par exemple : ${EXEMPLES_ATMOSPHERE.brouillardCouleur}`, option.ligne);
        }
      } while (flux.accepter('MOT_CLE', 'et'));
    }
    return forme;
  }

  return undefined;
}
