/**
 * Le multijoueur des jeux (étape 6D, phrases 56 à 58 validées par le responsable ; le mot est « salon », car
 * « partie » reste aux sauvegardes).
 *
 * Dans un serveur :
 *     salon "circuit" jusqu'a 8 joueurs a 20 envois par seconde [pour connecte]
 *     quand un joueur rejoint "circuit" :            quand un joueur quitte "circuit" :
 *     quand un evenement "tour" arrive dans "circuit" :          a chaque pas de "circuit" :
 *         envoyer evenement "tour-valide" avec evenement au salon
 *
 * Dans une page ou une scène :
 *     creer un salon "circuit" dans code_salon       rejoindre le salon "circuit" [avec code code_salon]
 *     quitter le salon       partager pilote avec le salon       envoyer evenement "tour" [avec …] au salon
 *     si le salon est connecte :       joueurs du salon       quand un evenement "tour" arrive :
 *
 * Les petits mots (« un », « le », « du », « au », « a », « de ») sont écartés par le lexer.
 */
import type { Comparaison, Expression, InstructionServeur } from './ast.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { FluxTokens } from './fluxTokens.js';
import type { Token } from '../lexer/types.js';
import { estLeMot } from './parser.js';

/** Une phrase de salon dans une page : `salon` est le nom du salon visé (creer, rejoindre). */
export interface ActionSalon {
  type: 'ActionSalon';
  operation: 'creer' | 'rejoindre' | 'quitter' | 'partager' | 'evenement';
  salon?: string;
  /** « rejoindre … avec code c » : le code du salon privé. */
  code?: Expression;
  /** « partager v » : la fiche partagée ; « envoyer evenement … avec v » : la fiche envoyée. */
  valeur?: Expression;
  /** « envoyer evenement "tour" » : le nom de l'événement. */
  evenement?: string;
  /** « creer un salon … dans code_salon » : la variable qui reçoit le code. */
  destination?: string;
  ligne: number;
}

/** « joueurs du salon », « le salon est connecte ». */
export interface ValeurSalon {
  type: 'ValeurSalon';
  operation: 'joueurs' | 'connecte';
  ligne: number;
}

/** « salon "circuit" jusqu'a 8 joueurs a 20 envois par seconde pour connecte » dans un serveur. */
export interface SalonServeur {
  nom: string;
  max: number;
  /** Les envois par seconde ; absent : 20. */
  cadence?: number;
  /** Qui peut entrer : absent, tout le monde. */
  pour?: string[];
  ligne: number;
}

/** Un bloc d'un salon, écrit au niveau du serveur et rattaché au salon par son nom. */
export interface BlocSalon {
  quand: 'rejoint' | 'quitte' | 'evenement' | 'pas';
  salon: string;
  /** « quand un evenement "tour" arrive dans "circuit" » : le nom de l'événement. */
  evenement?: string;
  corps: InstructionServeur[];
  ligne: number;
}

/** « envoyer evenement "tour-valide" avec evenement au salon » dans un bloc de salon du serveur. */
export interface EnvoiEvenementSalon {
  type: 'EnvoiEvenementSalon';
  evenement: string;
  valeur?: Expression;
  ligne: number;
}

const EXEMPLES = {
  salon: 'salon "circuit" jusqu\'a 8 joueurs a 20 envois par seconde',
  creer: 'creer un salon "circuit" dans code_salon',
  rejoindre: 'rejoindre le salon "circuit" avec code code_salon',
  partager: 'partager pilote avec le salon',
  evenement: 'envoyer evenement "tour-termine" avec fiche avec temps chrono au salon',
  quand: 'quand un evenement "tour-termine" arrive :',
  quandServeur: 'quand un evenement "tour-termine" arrive dans "circuit" :',
  joueur: 'quand un joueur rejoint "circuit" :',
  pas: 'a chaque pas de "circuit" :',
} as const;

const estPonctuation = (t: Token, valeur: string) => t.type === 'PONCTUATION' && t.valeur === valeur;
/** La fin de la ligne : rien d'autre ne suit sur elle. */
const finDeLigne = (flux: FluxTokens, decalage: number) => {
  const t = flux.regarder(decalage);
  return t.type === 'FIN_LIGNE' || t.type === 'FIN_FICHIER' || t.type === 'DEDENT' || t.type === 'INDENT' || t.ligne !== flux.regarder(decalage - 1).ligne;
};

/** La ligne en cours finit par « avec le salon » (« le » est écarté). */
function finitParAvecLeSalon(flux: FluxTokens): boolean {
  const ligne = flux.actuel().ligne;
  let i = 1;
  while (flux.regarder(i).ligne === ligne && !['FIN_LIGNE', 'FIN_FICHIER', 'INDENT', 'DEDENT'].includes(flux.regarder(i).type)) i++;
  return i >= 3 && estLeMot(flux.regarder(i - 1), 'salon') && (flux.regarder(i - 2).valeur === 'avec' || estLeMot(flux.regarder(i - 2), 'avec'));
}

function nomDuSalon(flux: FluxTokens, exemple: string): string {
  return flux.attendre('CHAINE', undefined, `le nom du salon entre guillemets : ${exemple}`).valeur;
}

function attendreMot(flux: FluxTokens, mot: string, exemple: string): void {
  if (!estLeMot(flux.actuel(), mot)) throw new ErreurSyntaxique(`il manque « ${mot} » : ${exemple}`, flux.actuel().ligne);
  flux.avancer();
}

/** « evenement "nom" [avec v] salon » après « envoyer » (déjà lu) : le nom et la fiche. */
function lireEnvoiEvenement(flux: FluxTokens, lire: (flux: FluxTokens) => Expression): { evenement: string; valeur?: Expression } {
  flux.avancer();
  const evenement = flux.attendre('CHAINE', undefined, `le nom de l'événement entre guillemets : ${EXEMPLES.evenement}`).valeur;
  let valeur: Expression | undefined;
  if (flux.verifier('MOT_CLE', 'avec') || estLeMot(flux.actuel(), 'avec')) {
    flux.avancer();
    valeur = lire(flux);
  }
  if (!estLeMot(flux.actuel(), 'salon')) throw new ErreurSyntaxique(`un événement part « au salon » : ${EXEMPLES.evenement}`, flux.actuel().ligne);
  flux.avancer();
  return { evenement, ...(valeur ? { valeur } : {}) };
}

/** Vrai si la phrase est « envoyer evenement "…" … ». */
export function estEnvoiEvenement(flux: FluxTokens): boolean {
  return estLeMot(flux.actuel(), 'envoyer') && estLeMot(flux.regarder(1), 'evenement') && flux.regarder(2).type === 'CHAINE';
}

/** Une phrase de salon dans une page, ou undefined. */
export function analyserActionSalon(flux: FluxTokens, lire: (flux: FluxTokens) => Expression): ActionSalon | undefined {
  const t = flux.actuel();
  const ligne = t.ligne;
  if (estEnvoiEvenement(flux)) {
    flux.avancer();
    return { type: 'ActionSalon', operation: 'evenement', ...lireEnvoiEvenement(flux, lire), ligne };
  }
  // « creer un salon "circuit" dans code_salon »
  if (estLeMot(t, 'creer') && estLeMot(flux.regarder(1), 'salon') && flux.regarder(2).type === 'CHAINE') {
    flux.avancer();
    flux.avancer();
    const salon = nomDuSalon(flux, EXEMPLES.creer);
    if (!(flux.verifier('MOT_CLE', 'dans') || estLeMot(flux.actuel(), 'dans'))) throw new ErreurSyntaxique(`« dans » et la variable qui reçoit le code du salon : ${EXEMPLES.creer}`, ligne);
    flux.avancer();
    const destination = flux.attendreNom(`la variable qui reçoit le code du salon : ${EXEMPLES.creer}`).nom;
    return { type: 'ActionSalon', operation: 'creer', salon, destination, ligne };
  }
  // « rejoindre le salon "circuit" [avec code code_salon] »
  if (estLeMot(t, 'rejoindre') && estLeMot(flux.regarder(1), 'salon')) {
    flux.avancer();
    flux.avancer();
    const salon = nomDuSalon(flux, EXEMPLES.rejoindre);
    if (flux.verifier('MOT_CLE', 'avec') || estLeMot(flux.actuel(), 'avec')) {
      flux.avancer();
      attendreMot(flux, 'code', EXEMPLES.rejoindre);
      return { type: 'ActionSalon', operation: 'rejoindre', salon, code: lire(flux), ligne };
    }
    return { type: 'ActionSalon', operation: 'rejoindre', salon, ligne };
  }
  // « quitter le salon »
  if (estLeMot(t, 'quitter') && estLeMot(flux.regarder(1), 'salon') && finDeLigne(flux, 2)) {
    flux.avancer();
    flux.avancer();
    return { type: 'ActionSalon', operation: 'quitter', ligne };
  }
  // « partager pilote avec le salon » (« partager nom avec message … » est le partage du système : interactions.ts).
  if (estLeMot(t, 'partager') && flux.regarder(1).ligne === ligne && finitParAvecLeSalon(flux)) {
    flux.avancer();
    const valeur = lire(flux);
    if (!(flux.verifier('MOT_CLE', 'avec') || estLeMot(flux.actuel(), 'avec')) || !estLeMot(flux.regarder(1), 'salon')) {
      throw new ErreurSyntaxique(`on partage une fiche « avec le salon » : ${EXEMPLES.partager}`, ligne);
    }
    flux.avancer();
    flux.avancer();
    return { type: 'ActionSalon', operation: 'partager', valeur, ligne };
  }
  return undefined;
}

/** « joueurs du salon » : une valeur, ou undefined. */
export function analyserValeurSalon(flux: FluxTokens): ValeurSalon | undefined {
  const t = flux.actuel();
  if (estLeMot(t, 'joueurs') && estLeMot(flux.regarder(1), 'salon') && flux.regarder(2).type !== 'CHAINE') {
    flux.avancer();
    flux.avancer();
    return { type: 'ValeurSalon', operation: 'joueurs', ligne: t.ligne };
  }
  return undefined;
}

/** « le salon est connecte », « le salon n'est pas connecte » commencent ici (pour reconnaître une comparaison). */
export function commenceTestSalon(flux: FluxTokens, decalage: number): boolean {
  return estLeMot(flux.regarder(decalage), 'salon') && flux.regarder(decalage + 1).type === 'MOT_CLE' && flux.regarder(decalage + 1).valeur === 'est'
    && (estLeMot(flux.regarder(decalage + 2), 'connecte') || (estLeMot(flux.regarder(decalage + 2), 'pas') && estLeMot(flux.regarder(decalage + 3), 'connecte')));
}

export function analyserTestSalon(flux: FluxTokens): Comparaison | undefined {
  if (!commenceTestSalon(flux, 0)) return undefined;
  const t = flux.avancer();
  flux.avancer();
  const pas = estLeMot(flux.actuel(), 'pas');
  if (pas) flux.avancer();
  flux.avancer();
  return { type: 'Comparaison', gauche: { type: 'ValeurSalon', operation: 'connecte', ligne: t.ligne }, operateur: pas ? 'faux' : 'vrai', seule: true, ligne: t.ligne };
}

/** « quand un evenement "tour" arrive : » (après « quand ») : le nom de l'événement, ou undefined. */
export function lireEvenementSalon(flux: FluxTokens): string | undefined {
  if (!estLeMot(flux.actuel(), 'evenement') || flux.regarder(1).type !== 'CHAINE' || !estLeMot(flux.regarder(2), 'arrive')) return undefined;
  flux.avancer();
  const nom = flux.avancer().valeur;
  flux.avancer();
  if (estLeMot(flux.actuel(), 'dans')) throw new ErreurSyntaxique(`« … arrive dans "salon" » s'écrit dans le bloc serveur ; dans une page : ${EXEMPLES.quand}`, flux.actuel().ligne);
  return nom;
}

// ─── Le serveur ───────────────────────────────────────────────────────────

/** Une ligne de salon dans un serveur : « salon "…" », les blocs « quand un joueur … », « quand un evenement … arrive dans … », « a chaque pas de … ». */
export function estLigneSalon(flux: FluxTokens): boolean {
  const t = flux.actuel();
  if (estLeMot(t, 'salon') && flux.regarder(1).type === 'CHAINE') return true;
  if (estLeMot(t, 'quand') && estLeMot(flux.regarder(1), 'joueur') && (estLeMot(flux.regarder(2), 'rejoint') || estLeMot(flux.regarder(2), 'quitte'))) return true;
  if (estLeMot(t, 'quand') && estLeMot(flux.regarder(1), 'evenement') && flux.regarder(2).type === 'CHAINE') return true;
  return estLeMot(t, 'chaque') && estLeMot(flux.regarder(1), 'pas');
}

/** « salon "circuit" jusqu'a 8 joueurs a 20 envois par seconde pour connecte ». */
export function analyserLigneSalon(flux: FluxTokens): SalonServeur {
  const debut = flux.avancer();
  const nom = flux.avancer().valeur;
  const manque = () => new ErreurSyntaxique(`il manque le nombre de joueurs : ${EXEMPLES.salon}`, debut.ligne);
  if (!estLeMot(flux.actuel(), 'jusqu')) throw manque();
  flux.avancer();
  if (estPonctuation(flux.actuel(), '\'')) flux.avancer();
  const nombre = flux.actuel();
  if (nombre.type !== 'NOMBRE' || !estLeMot(flux.regarder(1), 'joueurs') && !estLeMot(flux.regarder(1), 'joueur')) throw manque();
  flux.avancer();
  flux.avancer();
  const max = Number(nombre.valeur);
  let cadence: number | undefined;
  if (flux.actuel().type === 'NOMBRE' && flux.actuel().ligne === debut.ligne) {
    const n = flux.avancer();
    if (!estLeMot(flux.actuel(), 'envois') && !estLeMot(flux.actuel(), 'envoi')) throw new ErreurSyntaxique(`après le nombre, « envois par seconde » : ${EXEMPLES.salon}`, debut.ligne);
    flux.avancer();
    attendreMot(flux, 'par', EXEMPLES.salon);
    attendreMot(flux, 'seconde', EXEMPLES.salon);
    cadence = Number(n.valeur);
  }
  let pour: string[] | undefined;
  if (estLeMot(flux.actuel(), 'pour') && flux.actuel().ligne === debut.ligne) {
    flux.avancer();
    pour = [];
    do {
      const qui = flux.actuel();
      if (qui.type !== 'IDENTIFIANT' && qui.type !== 'MOT_CLE') throw new ErreurSyntaxique('après « pour », qui peut entrer : tous, connecte, ou des rôles (pour joueur et arbitre)', qui.ligne);
      flux.avancer();
      pour.push(qui.original ?? qui.valeur);
    } while (flux.accepter('PONCTUATION', ',') || flux.accepter('MOT_CLE', 'et'));
  }
  if (!finDeLigne(flux, 0)) throw new ErreurSyntaxique(`la ligne du salon s'arrête là : ${EXEMPLES.salon}`, debut.ligne);
  return { nom, max, ...(cadence !== undefined ? { cadence } : {}), ...(pour ? { pour } : {}), ligne: debut.ligne };
}

/** Un bloc d'un salon : l'en-tête est lu ici, le corps par `corps`. */
export function analyserBlocSalon(flux: FluxTokens, corps: (flux: FluxTokens) => InstructionServeur[]): BlocSalon {
  const debut = flux.avancer();
  let quand: BlocSalon['quand'];
  let evenement: string | undefined;
  let exemple: string;
  if (estLeMot(debut, 'chaque')) {
    flux.avancer();
    quand = 'pas';
    exemple = EXEMPLES.pas;
  } else if (estLeMot(flux.actuel(), 'joueur')) {
    flux.avancer();
    quand = estLeMot(flux.avancer(), 'rejoint') ? 'rejoint' : 'quitte';
    exemple = EXEMPLES.joueur;
  } else {
    flux.avancer();
    evenement = flux.avancer().valeur;
    exemple = EXEMPLES.quandServeur;
    attendreMot(flux, 'arrive', exemple);
    if (!(flux.verifier('MOT_CLE', 'dans') || estLeMot(flux.actuel(), 'dans'))) throw new ErreurSyntaxique(`sur le serveur, un événement arrive « dans » un salon : ${exemple}`, debut.ligne);
    flux.avancer();
    quand = 'evenement';
  }
  const salon = nomDuSalon(flux, exemple);
  flux.attendre('PONCTUATION', ':', `deux-points à la fin de la ligne : ${exemple}`);
  return { quand, salon, ...(evenement !== undefined ? { evenement } : {}), corps: corps(flux), ligne: debut.ligne };
}

/** « envoyer evenement "…" [avec v] au salon » dans le serveur, ou undefined. */
export function analyserEnvoiEvenementServeur(flux: FluxTokens, lire: (flux: FluxTokens) => Expression): EnvoiEvenementSalon | undefined {
  if (!estEnvoiEvenement(flux)) return undefined;
  const debut = flux.avancer();
  return { type: 'EnvoiEvenementSalon', ...lireEnvoiEvenement(flux, lire), ligne: debut.ligne };
}
