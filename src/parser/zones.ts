/**
 * L'analyse syntaxique du monde par morceaux (niveau 5E des jeux, phrase 48) :
 * - « zone "village" autour de 200, 0, -150 de rayon 180 metres : »
 * - « morceau "foret-nord.hscene" autour de 0, 0, -400 de rayon 240 metres »
 * - « si la zone "village" est chargee : » / « si la zone "village" n'est pas chargee : »
 *
 * Isolé dans son propre fichier pour garder les changements dans jeux3d.ts et jeux.ts minimaux.
 */
import type { Token } from '../lexer/types.js';
import { normaliser } from '../lexer/motsCles.js';
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { Comparaison, Expression, Instruction } from './ast.js';
import type { FormeScene } from './ast-jeux.js';
import type { Outils3d } from './jeux3d.js';
import { estLeMot } from './miseEnPage.js';
import { commenceUneValeur } from './elements.js';

const valeurSuit = (token: Token): boolean =>
  commenceUneValeur(token) || (token.type === 'PONCTUATION' && (token.valeur === '(' || token.valeur === '-'));
const mot = (token: Token): string => normaliser(token.original ?? token.valeur);
const METRES = ['metre', 'metres', 'm'];

export const EXEMPLES_ZONES = {
  zone: 'zone "village" autour de 200, 0, -150 de rayon 180 metres :',
  morceau: 'morceau "foret-nord.hscene" autour de 0, 0, -400 de rayon 240 metres',
  chargee: 'si la zone "village" est chargee :',
} as const;

/** Dérive le nom de zone d'un fichier .hscene (« ./quartiers/foret-nord.hscene » → « foret-nord »). */
export function nomZoneDeMorceau(fichier: string): string {
  const propre = fichier.replace(/\\/g, '/').split('/').pop() ?? fichier;
  return propre.replace(/\.hscene$/i, '');
}

/** Lit trois coordonnées « x, y, z » après « autour de ». */
function lireCentre3d(flux: FluxTokens, outils: Outils3d, exemple: string, ligne: number): [Expression, Expression, Expression] {
  flux.accepterLiaison('de');
  const valeurs: Expression[] = [];
  for (let i = 0; i < 3; i++) {
    if (i > 0 && !flux.accepter('PONCTUATION', ',')) {
      throw new ErreurSyntaxique(`en 3d, le centre d’une zone a trois nombres séparés par une virgule et une espace (x, y, z) : ${exemple}`, ligne);
    }
    if (!valeurSuit(flux.actuel())) {
      throw new ErreurSyntaxique(`il manque le centre de la zone, trois nombres (x, y, z) : ${exemple}`, ligne);
    }
    valeurs.push(outils.expression(flux));
  }
  return valeurs as [Expression, Expression, Expression];
}

/** Lit une distance en mètres (« 180 metres », « 180 m », « 180 »). */
function lireRayonMetres(flux: FluxTokens, outils: Outils3d, exemple: string, ligne: number): Expression {
  if (!valeurSuit(flux.actuel())) {
    throw new ErreurSyntaxique(`il manque le rayon de chargement, en mètres : ${exemple}`, ligne);
  }
  const lue = outils.expression(flux);
  if (lue.type === 'Mesure') {
    if (!METRES.includes(normaliser(lue.unite))) {
      throw new ErreurSyntaxique(`« ${lue.unite} » ne va pas ici : le rayon d’une zone se compte en mètres. ${exemple}`, ligne);
    }
    return { type: 'Nombre', valeur: lue.valeur, ligne: lue.ligne };
  }
  if (METRES.includes(mot(flux.actuel()))) {
    flux.avancer();
  } else if (flux.actuel().type === 'IDENTIFIANT' || flux.actuel().type === 'MOT_CLE') {
    const mauvais = flux.actuel().original ?? flux.actuel().valeur;
    throw new ErreurSyntaxique(`« ${mauvais} » ne va pas ici : le rayon d’une zone se compte en mètres. ${exemple}`, ligne);
  }
  return lue;
}

/** Phrase 48 : « zone "…" autour de x, y, z de rayon R metres : » ou « morceau "….hscene" autour de x, y, z de rayon R metres ». */
export function analyserFormeZone(flux: FluxTokens, outils: Outils3d): FormeScene | undefined {
  const token = flux.actuel();
  const estZone = estLeMot(token, 'zone');
  const estMorceau = estLeMot(token, 'morceau');
  if (!estZone && !estMorceau) return undefined;

  const ligne = token.ligne;
  const exemple = estZone ? EXEMPLES_ZONES.zone : EXEMPLES_ZONES.morceau;
  flux.avancer();

  if (flux.actuel().type !== 'CHAINE') {
    throw new ErreurSyntaxique(
      estZone
        ? `le nom d’une zone s’écrit entre guillemets : ${exemple}`
        : `le fichier .hscene d’un morceau s’écrit entre guillemets, en toutes lettres : ${exemple}`,
      ligne,
    );
  }
  const nomOuFichier = flux.avancer().valeur;

  if (!estLeMot(flux.actuel(), 'autour')) {
    throw new ErreurSyntaxique(`on indique le centre après « autour de » : ${exemple}`, ligne);
  }
  flux.avancer();
  const [x, y, z] = lireCentre3d(flux, outils, exemple, ligne);

  if (!estLeMot(flux.actuel(), 'rayon')) {
    throw new ErreurSyntaxique(`on indique la portée après « de rayon » : ${exemple}`, ligne);
  }
  flux.avancer();
  const rayon = lireRayonMetres(flux, outils, exemple, ligne);

  if (estZone) {
    flux.attendre('PONCTUATION', ':', `deux-points à la fin de la zone, puis ses formes en dessous : ${exemple}`);
    const corps: Instruction[] = outils.bloc ? outils.bloc(flux) : [];
    return {
      type: 'FormeScene',
      genre: 'zone',
      nomZone: nomOuFichier,
      x,
      y,
      z,
      rayon,
      corps,
      ligne,
    };
  }

  if (flux.verifier('PONCTUATION', ':')) {
    throw new ErreurSyntaxique(`un morceau lit ses formes dans le fichier .hscene, sans bloc « : » en dessous : ${exemple}`, ligne);
  }
  return {
    type: 'FormeScene',
    genre: 'morceau',
    fichier: nomOuFichier,
    nomZone: nomZoneDeMorceau(nomOuFichier),
    x,
    y,
    z,
    rayon,
    ligne,
  };
}

/** Phrase 48 : « la zone "village" est chargee » ou « la zone "village" n'est pas chargee ». */
export function analyserComparaisonZone(flux: FluxTokens): Comparaison | undefined {
  const token = flux.actuel();
  if (!estLeMot(token, 'zone')) return undefined;
  if (flux.regarder(1).type !== 'CHAINE') return undefined;
  const apres = flux.regarder(2);
  if (apres.type !== 'MOT_CLE' || apres.valeur !== 'est') return undefined;
  flux.avancer();
  const nom = flux.avancer().valeur;
  flux.avancer(); // « est »
  const pas = estLeMot(flux.actuel(), 'pas');
  if (pas) flux.avancer();
  if (!/^charge(e|es|s)?$/.test(mot(flux.actuel()))) {
    throw new ErreurSyntaxique(`on écrit : ${EXEMPLES_ZONES.chargee}`, token.ligne);
  }
  flux.avancer();
  return {
    type: 'Comparaison',
    gauche: { type: 'ValeurJeu', operation: 'zoneChargee', zone: nom, ligne: token.ligne },
    operateur: pas ? 'faux' : 'vrai',
    ligne: token.ligne,
  };
}
