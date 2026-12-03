/**
 * L'analyse syntaxique du monde par morceaux (niveau 5E des jeux, phrase 48) :
 * - « zone "village" autour de 200, 0, -150 de rayon 180 metres : »
 * - « morceau "foret-nord.hscene" autour de 0, 0, -400 de rayon 240 metres »
 * - « si la zone "village" est chargee : » / « si la zone "village" n'est pas chargee : »
 * et le décor du niveau 6C (phrase 53) :
 * - « decor "village.hscene" » et « decor "village.hscene" a 100, 0, -50 » : un morceau toujours chargé ;
 * - « repere "depart" a 12, 0, -30 avec rotation 90 degres » (une ligne d'un .hscene) ;
 * - « repere "depart" dans "village.hscene" » (une valeur : la fiche x, y, z, rotation).
 *
 * Isolé dans son propre fichier pour garder les changements dans jeux3d.ts et jeux.ts minimaux.
 */
import type { Token } from '../lexer/types.js';
import { normaliser } from '../lexer/motsCles.js';
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { Comparaison, Expression, Instruction } from './ast.js';
import type { FormeScene, ValeurJeu } from './ast-jeux.js';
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
  decor: 'decor "village.hscene" a 100, 0, -50',
  repere: 'repere "depart" a 12, 0, -30 avec rotation 90 degres',
  valeurRepere: 'variable depart = repere "depart" dans "village.hscene"',
} as const;
const DEGRES = ['degre', 'degres'];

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

/** Lit trois nombres « x, y, z » après « a » (la place d'un décor ou d'un repère). */
function lirePlace(flux: FluxTokens, outils: Outils3d, exemple: string, ligne: number): [Expression, Expression, Expression] {
  const valeurs: Expression[] = [];
  for (let i = 0; i < 3; i++) {
    if (i > 0 && !flux.accepter('PONCTUATION', ',')) {
      throw new ErreurSyntaxique(`en 3d, une place a trois nombres séparés par une virgule et une espace (x, y, z) : ${exemple}`, ligne);
    }
    if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque la place, trois nombres (x, y, z) : ${exemple}`, ligne);
    valeurs.push(outils.expression(flux));
  }
  return valeurs as [Expression, Expression, Expression];
}

const finDeLigne = (token: Token): boolean => token.type === 'FIN_LIGNE' || token.type === 'FIN_FICHIER' || token.type === 'DEDENT' || token.type === 'INDENT';

/** Phrase 53 : « decor "village.hscene" » ou « decor "village.hscene" a 100, 0, -50 » : un morceau toujours chargé, sans zone. */
function analyserDecor(flux: FluxTokens, outils: Outils3d): FormeScene {
  const token = flux.avancer();
  const ligne = token.ligne;
  const exemple = EXEMPLES_ZONES.decor;
  if (flux.actuel().type !== 'CHAINE') {
    throw new ErreurSyntaxique(`le fichier .hscene d’un décor s’écrit entre guillemets, en toutes lettres : ${exemple}`, ligne);
  }
  const fichier = flux.avancer().valeur;
  const zero: Expression = { type: 'Nombre', valeur: 0, ligne };
  const forme: FormeScene = { type: 'FormeScene', genre: 'morceau', toujours: true, fichier, nomZone: nomZoneDeMorceau(fichier), x: zero, y: zero, z: zero, ligne };
  if (flux.verifier('PONCTUATION', ':')) {
    throw new ErreurSyntaxique(`un décor lit ses formes dans le fichier .hscene, sans bloc « : » en dessous : ${exemple}`, ligne);
  }
  if (estLeMot(flux.actuel(), 'autour')) {
    throw new ErreurSyntaxique(`un décor est toujours chargé, il n’a pas de centre ni de rayon. Pour le charger seulement à l’approche : morceau "${fichier}" autour de 0, 0, -400 de rayon 240 metres`, ligne);
  }
  if (flux.liaisonAvant()?.valeur === 'a' && valeurSuit(flux.actuel())) {
    [forme.x, forme.y, forme.z] = lirePlace(flux, outils, exemple, ligne);
  } else if (!finDeLigne(flux.actuel())) {
    throw new ErreurSyntaxique(`après le fichier d’un décor, on écrit sa place (ou rien) : ${exemple}`, ligne);
  }
  return forme;
}

/** Phrase 53, dans un .hscene : « repere "depart" a 12, 0, -30 avec rotation 90 degres ». */
function analyserRepere(flux: FluxTokens, outils: Outils3d): FormeScene {
  const token = flux.avancer();
  const ligne = token.ligne;
  const exemple = EXEMPLES_ZONES.repere;
  const nomRepere = flux.avancer().valeur;
  if (flux.liaisonAvant()?.valeur !== 'a' || !valeurSuit(flux.actuel())) {
    throw new ErreurSyntaxique(`un repère a sa place, après « a » : ${exemple}`, ligne);
  }
  const [x, y, z] = lirePlace(flux, outils, exemple, ligne);
  const forme: FormeScene = { type: 'FormeScene', genre: 'repere', nomRepere, x, y, z, ligne };
  if (flux.accepter('MOT_CLE', 'avec')) {
    if (!estLeMot(flux.actuel(), 'rotation')) {
      const t = flux.actuel();
      throw new ErreurSyntaxique(`« ${t.original ?? t.valeur} » ne se règle pas sur un repère : seule sa rotation, en degrés. ${exemple}`, ligne);
    }
    flux.avancer();
    if (!valeurSuit(flux.actuel())) throw new ErreurSyntaxique(`il manque l’angle, en degrés : ${exemple}`, ligne);
    let angle = outils.expression(flux);
    if (angle.type === 'Mesure') {
      if (!DEGRES.includes(normaliser(angle.unite))) throw new ErreurSyntaxique(`« ${angle.unite} » ne va pas ici : la rotation d’un repère se compte en degrés. ${exemple}`, ligne);
      angle = { type: 'Nombre', valeur: angle.valeur, ligne: angle.ligne };
    }
    if (flux.verifier('PONCTUATION', ',')) {
      throw new ErreurSyntaxique(`un repère tourne d’un seul angle, autour de la verticale (sa direction au sol) : ${exemple}`, ligne);
    }
    if (DEGRES.includes(mot(flux.actuel()))) flux.avancer();
    forme.angle = angle;
  }
  return forme;
}

/** Phrase 53 : « repere "depart" dans "village.hscene" », une fiche x, y, z, rotation lue à la compilation. */
export function analyserValeurRepere(flux: FluxTokens): ValeurJeu | undefined {
  const token = flux.actuel();
  if (!estLeMot(token, 'repere') || flux.regarder(1).type !== 'CHAINE' || !estLeMot(flux.regarder(2), 'dans')) return undefined;
  const ligne = token.ligne;
  flux.avancer();
  const repere = flux.avancer().valeur;
  flux.avancer();
  if (flux.actuel().type !== 'CHAINE') {
    throw new ErreurSyntaxique(`le fichier .hscene du repère s’écrit entre guillemets, en toutes lettres : ${EXEMPLES_ZONES.valeurRepere}`, ligne);
  }
  const fichier = flux.avancer().valeur;
  return { type: 'ValeurJeu', operation: 'repere', repere, fichier, ligne };
}

/** Phrase 48 : « zone "…" autour de x, y, z de rayon R metres : » ou « morceau "….hscene" autour de x, y, z de rayon R metres ». */
export function analyserFormeZone(flux: FluxTokens, outils: Outils3d): FormeScene | undefined {
  const token = flux.actuel();
  if (estLeMot(token, 'decor') && flux.regarder(1).type !== 'PONCTUATION') return analyserDecor(flux, outils);
  if (estLeMot(token, 'repere') && flux.regarder(1).type === 'CHAINE' && !estLeMot(flux.regarder(2), 'dans')) return analyserRepere(flux, outils);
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
