/**
 * L'analyse du multijoueur (étape 6D) : les salons d'un serveur, leurs blocs, et ce que les pages en disent.
 *
 * - Un salon : un nom qui forme l'adresse /humalis/salons/<nom>, de 2 à 16 joueurs, de 10 à 30 envois par seconde,
 *   « pour » vérifié comme pour un websocket ; chaque bloc nomme un salon du serveur, une fois.
 * - Les événements : chaque nom attendu (« quand un evenement "x" arrive », dans une page ou dans le serveur) est
 *   envoyé quelque part. Ceux qu'une page envoie forment la liste fermée que le serveur accepte d'un client.
 * - « joueurs du salon » : une liste de fiches (id, nom, latence, connecte) avec les champs partagés.
 */
import type { Evenement, Expression, Instruction, Page, Serveur } from '../parser/ast.js';
import type { ActionSalon, BlocSalon, ValeurSalon } from '../parser/salons.js';
import { BOOLEEN, INCONNU, NOMBRE, TEXTE, type TypeValeur } from './types.js';
import { proposerNom } from './suggestions.js';

type Erreur = (message: string, ligne: number) => void;

/** Le nom que les blocs d'un salon donnent à « joueurs du salon » (une locale du serveur). */
export const LOCALE_JOUEURS_SALON = 'joueurs_du_salon';

export const JOUEURS_MAX = 16;
export const CADENCE_DEFAUT = 20;

/** Les champs que chaque joueur porte, quoi qu'il partage. */
export const CHAMPS_JOUEUR: { nom: string; type: TypeValeur }[] = [
  { nom: 'id', type: TEXTE },
  { nom: 'nom', type: TEXTE },
  { nom: 'latence', type: NOMBRE },
  { nom: 'connecte', type: BOOLEEN },
];

/** Le type de « joueurs du salon » calculé par l'analyse des pages, lu par la RI (les cibles natives en ont besoin). */
export const TYPES_JOUEURS = new WeakMap<ValeurSalon, TypeValeur>();

const NOM_ADRESSE = /^[a-z0-9][a-z0-9-]*$/;

export function verifierNomEvenement(nom: string, ligne: number, erreur: Erreur): void {
  if (!NOM_ADRESSE.test(nom)) erreur(`l'événement « ${nom} » : son nom s'écrit en minuscules, chiffres et tirets (« tour-termine », « etoile-1 »).`, ligne);
}

/** Les salons d'un serveur et leurs blocs : bornes, noms, « pour », un bloc par salon et par sorte. */
export function analyserSalonsDuServeur(serveur: Serveur, erreur: Erreur, traduireBloc: (bloc: BlocSalon) => void): void {
  const noms = new Set<string>();
  const roles = new Set(['tous', 'connecte', 'admin', 'membre', ...(serveur.roles ?? [])]);
  for (const salon of serveur.salons ?? []) {
    if (!NOM_ADRESSE.test(salon.nom)) erreur(`le salon « ${salon.nom} » : son nom forme l'adresse /humalis/salons/${salon.nom} ; écrivez-le en minuscules, chiffres et tirets (« circuit », « arene-2 »).`, salon.ligne);
    if (noms.has(salon.nom)) erreur(`le salon « ${salon.nom} » existe déjà dans ce serveur.`, salon.ligne);
    noms.add(salon.nom);
    if (!Number.isInteger(salon.max) || salon.max < 2) erreur(`un salon reçoit au moins 2 joueurs : salon "${salon.nom}" jusqu'a 2 joueurs.`, salon.ligne);
    else if (salon.max > JOUEURS_MAX) erreur(`un salon reçoit ${JOUEURS_MAX} joueurs au plus (au-delà, le relais d'une seule connexion par joueur ne suit plus) : salon "${salon.nom}" jusqu'a ${JOUEURS_MAX} joueurs.`, salon.ligne);
    if (salon.cadence !== undefined && (!Number.isInteger(salon.cadence) || salon.cadence < 10 || salon.cadence > 30)) {
      erreur(`un salon relaie de 10 à 30 envois par seconde (20 par défaut) : salon "${salon.nom}" jusqu'a ${salon.max} joueurs a 20 envois par seconde.`, salon.ligne);
    }
    for (const qui of salon.pour ?? []) {
      if (!roles.has(qui)) erreur(`« pour ${qui} » : on écrit tous, connecte, ou un rôle du serveur (${[...roles].filter((r) => r !== 'tous' && r !== 'connecte').join(', ')}).${proposerNom(qui, [...roles])}`, salon.ligne);
    }
    const pour = salon.pour ?? [];
    if ((pour.includes('tous') || pour.includes('connecte')) && pour.length > 1) erreur(`« pour ${pour.join(' et ')} » : « tous » et « connecte » s'écrivent seuls.`, salon.ligne);
  }
  const vus = new Set<string>();
  for (const bloc of serveur.blocsSalons ?? []) {
    const phrase = bloc.quand === 'pas' ? `a chaque pas de "${bloc.salon}"` : bloc.quand === 'evenement' ? `quand un evenement "${bloc.evenement}" arrive dans "${bloc.salon}"` : `quand un joueur ${bloc.quand} "${bloc.salon}"`;
    if (!noms.has(bloc.salon)) {
      erreur(`« ${phrase} » : il n'y a aucun salon « ${bloc.salon} » dans ce serveur. ${noms.size ? `Salons : ${[...noms].join(', ')}.${proposerNom(bloc.salon, [...noms])}` : 'Déclarez-le : salon "' + bloc.salon + '" jusqu\'a 8 joueurs'}`, bloc.ligne);
    }
    const cle = `${bloc.salon}\u0000${bloc.quand}\u0000${bloc.evenement ?? ''}`;
    if (vus.has(cle)) erreur(`« ${phrase} » est déjà écrit dans ce serveur.`, bloc.ligne);
    vus.add(cle);
    if (bloc.evenement !== undefined) verifierNomEvenement(bloc.evenement, bloc.ligne, erreur);
    traduireBloc(bloc);
  }
}

/** Parcourt des instructions (blocs, conditions, boucles, événements) et rend chaque phrase de salon. */
export function actionsSalon(corps: readonly Instruction[]): ActionSalon[] {
  const trouvees: ActionSalon[] = [];
  const voir = (x: unknown): void => {
    if (Array.isArray(x)) {
      for (const e of x) voir(e);
      return;
    }
    if (!x || typeof x !== 'object') return;
    const n = x as Record<string, unknown>;
    if (n.type === 'ActionSalon') trouvees.push(n as unknown as ActionSalon);
    for (const v of Object.values(n)) if (v && typeof v === 'object') voir(v);
  };
  voir(corps);
  return trouvees;
}

/** Les événements attendus par les pages : « quand un evenement "x" arrive ». */
function evenementsAttendus(corps: readonly Instruction[]): Evenement[] {
  const trouves: Evenement[] = [];
  const voir = (x: unknown): void => {
    if (Array.isArray(x)) {
      for (const e of x) voir(e);
      return;
    }
    if (!x || typeof x !== 'object') return;
    const n = x as Record<string, unknown>;
    if (n.type === 'Evenement' && n.genre === 'evenementSalon') trouves.push(n as unknown as Evenement);
    for (const v of Object.values(n)) if (v && typeof v === 'object') voir(v);
  };
  voir(corps);
  return trouves;
}

/** Les événements que le serveur envoie dans les blocs de ses salons. */
function envoisDuServeur(serveur: Serveur): Set<string> {
  const noms = new Set<string>();
  const voir = (x: unknown): void => {
    if (Array.isArray(x)) {
      for (const e of x) voir(e);
      return;
    }
    if (!x || typeof x !== 'object') return;
    const n = x as Record<string, unknown>;
    if (n.type === 'EnvoiEvenementSalon') noms.add(String(n.evenement));
    for (const v of Object.values(n)) if (v && typeof v === 'object') voir(v);
  };
  voir(serveur.blocsSalons ?? []);
  return noms;
}

/** Les noms d'événements que les pages du programme envoient : ce qu'un client a le droit d'envoyer au serveur. */
export function evenementsDesClients(pages: readonly Page[]): string[] {
  return [...new Set(pages.flatMap((p) => actionsSalon(p.corps)).filter((a) => a.operation === 'evenement').map((a) => a.evenement!))];
}

/** Chaque événement attendu (par une page ou un bloc du serveur) est envoyé quelque part. */
export function verifierEvenementsSalons(pages: readonly Page[], serveurs: readonly Serveur[], erreur: Erreur): void {
  const clients = new Set(evenementsDesClients(pages));
  const serveur = new Set(serveurs.flatMap((s) => [...envoisDuServeur(s)]));
  const conseil = (nom: string) => `ni par une page (envoyer evenement "${nom}" … au salon), ni par le serveur.`;
  for (const page of pages) {
    for (const e of evenementsAttendus(page.corps)) {
      const nom = e.cible ?? '';
      if (!clients.has(nom) && !serveur.has(nom)) erreur(`l'événement « ${nom} » n'est jamais envoyé : ${conseil(nom)}${proposerNom(nom, [...clients, ...serveur])}`, e.ligne);
    }
  }
  for (const s of serveurs) {
    for (const bloc of s.blocsSalons ?? []) {
      if (bloc.quand === 'evenement' && !clients.has(bloc.evenement!)) erreur(`l'événement « ${bloc.evenement} » n'est jamais envoyé par une page (envoyer evenement "${bloc.evenement}" … au salon) : le serveur ne le recevra pas.${proposerNom(bloc.evenement!, [...clients])}`, bloc.ligne);
    }
  }
}

/** Le salon nommé par une page : où il est déclaré, ou une erreur claire. */
export function salonDeLaPage(nom: string, salons: ReadonlyMap<string, string>, ligne: number, erreur: Erreur): void {
  if (salons.has(nom)) return;
  erreur(`le salon « ${nom} » n'existe dans aucun serveur de ce fichier.${salons.size ? ` Salons : ${[...salons.keys()].join(', ')}.${proposerNom(nom, [...salons.keys()])}` : ` Déclarez-le dans le serveur : salon "${nom}" jusqu'a 8 joueurs`}`, ligne);
}

/**
 * Le type de « joueurs du salon » : les champs de chaque joueur, plus ceux des fiches partagées par les pages (« partager
 * moi avec le salon ») quand leur type est connu. Une fiche partagée qu'on ne sait pas lire rend le type inconnu (les
 * cibles lisent alors les champs à l'exécution).
 */
export function typeDesJoueurs(partages: readonly (TypeValeur | undefined)[]): TypeValeur {
  const champs = [...CHAMPS_JOUEUR];
  for (const type of partages) {
    if (type === undefined || type.genre !== 'fiche') return { genre: 'liste', de: INCONNU };
    for (const champ of type.champs) {
      const deja = champs.findIndex((c) => c.nom === champ.nom);
      if (deja < 0) champs.push({ nom: champ.nom, type: champ.type });
      else if (CHAMPS_JOUEUR.every((c) => c.nom !== champ.nom) && JSON.stringify(champs[deja]!.type) !== JSON.stringify(champ.type)) champs[deja] = { nom: champ.nom, type: INCONNU };
    }
  }
  return { genre: 'liste', de: { genre: 'fiche', champs } };
}

/** Une expression de partage lisible sans rien évaluer : un nom de variable (le cas courant : « partager moi … »). */
export function nomPartage(valeur: Expression | undefined): string | undefined {
  return valeur?.type === 'Reference' ? valeur.nom : undefined;
}
