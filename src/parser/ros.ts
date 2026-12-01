/**
 * L'embarqué, niveau 5 (phrases validées par le responsable le 1er décembre 2026) : les nœuds ROS 2 et leur supervision.
 *
 *     noeud "base_mobile" :
 *         parametre vitesse_max = 0,6 metres par seconde
 *         variable odometrie (Odometry)
 *
 *         recevoir commande (Twist) sur "/cmd_vel" :
 *             changer odometrie.vitesse.lineaire.x par commande.lineaire.x
 *
 *         publier odometrie sur "/odom" toutes les 20 millisecondes
 *
 *         service "arret_urgence" :
 *             passer en etat "urgence"
 *             rendre "arrêt demandé"
 *
 *     superviser base_mobile :
 *         si aucune commande depuis 500 millisecondes :
 *             arreter les moteurs
 *
 * Tout se ramène à la mécanique de la carte : un message est un ensemble de variables de la carte, une par champ
 * numérique (« odometrie.vitesse.lineaire.x » est la variable « odometrie__vitesse__lineaire__x », avec son unité) ;
 * « recevoir » et « service » sont des événements de la carte ; « publier … toutes les … » est une minuterie ;
 * « superviser » est une tâche de 10 ms, de priorité « supervision ».
 */
import { ErreurSyntaxique } from './erreurs.js';
import type { FluxTokens } from './fluxTokens.js';
import type { Token } from '../lexer/types.js';
import type { ActionRos, Affectation, DeclarationVariable, EvenementCarte, Expression, Instruction, NoeudRos, ReferenceVariable, TacheCarte, ValeurRos } from './ast.js';
import { analyserBloc, analyserExpression, analyserOperande, analyserVariable, chaqueLigne, estLeMot } from './parser.js';

/* ─── Les types de messages ─────────────────────────────────────────────── */

/** Un type de message : ses champs, chacun une unité (un nombre), un sous-message ou une liste de nombres. */
type Champs = { [champ: string]: string | Champs };
const vecteur = (unite: string): Champs => ({ x: unite, y: unite, z: unite });
const TWIST: Champs = { lineaire: vecteur('metre par seconde'), angulaire: vecteur('radian par seconde') };

/** Les types ROS courants, avec leurs champs en français et leurs unités (« liste:metre » : une liste de mètres). */
export const MESSAGES_ROS: Record<string, { ros: string; champs: Champs }> = {
  Twist: { ros: 'geometry_msgs/msg/Twist', champs: TWIST },
  Odometry: { ros: 'nav_msgs/msg/Odometry', champs: { position: vecteur('metre'), cap: 'radian', vitesse: TWIST } },
  Imu: { ros: 'sensor_msgs/msg/Imu', champs: { acceleration: vecteur('metre par seconde par seconde'), rotation: vecteur('radian par seconde'), roulis: 'radian', tangage: 'radian', cap: 'radian' } },
  BatteryState: { ros: 'sensor_msgs/msg/BatteryState', champs: { tension: 'volt', courant: 'ampere', charge: 'pourcent' } },
  LaserScan: { ros: 'sensor_msgs/msg/LaserScan', champs: { angle_min: 'radian', angle_max: 'radian', pas: 'radian', distances: 'liste:metre' } },
};

/** Le nombre de distances qu'une variable LaserScan garde (un tour à 0,5°). */
export const DISTANCES_LASER = 720;

/** Les feuilles d'un type : « vitesse.lineaire.x » et son unité, dans l'ordre des champs. */
export function feuillesDe(message: string): { chemin: string; unite: string }[] {
  const feuilles: { chemin: string; unite: string }[] = [];
  const parcourir = (champs: Champs, avant: string) => {
    for (const [nom, c] of Object.entries(champs)) {
      const chemin = avant ? `${avant}.${nom}` : nom;
      if (typeof c === 'string') feuilles.push({ chemin, unite: c });
      else parcourir(c, chemin);
    }
  };
  parcourir(MESSAGES_ROS[message]!.champs, '');
  return feuilles;
}

/** « odometrie » et « vitesse.lineaire.x » : la variable de la carte qui porte ce champ. */
export const nomAPlat = (variable: string, chemin: string) => `${variable}__${chemin.replace(/\./g, '__')}`;

const typesConnus = () => Object.keys(MESSAGES_ROS).join(', ');

/* ─── Ce que la lecture du fichier a vu ─────────────────────────────────── */

let noeuds: NoeudRos[] = [];
let superviseurs: { noeud: string; ligne: number }[] = [];
let etats = new Set<string>();
/** Chaque message nommé (variable d'un nœud, message d'un « recevoir ») : son type. */
let messages = new Map<string, string>();
/** Les variables de la carte que les nœuds déclarent (paramètres, champs des messages, variables). */
let declarations: DeclarationVariable[] = [];
let evenements: EvenementCarte[] = [];
let taches: TacheCarte[] = [];
/** Dans un « service » : « rendre » donne la réponse. */
let dansUnService = false;

export function commencerLectureRos(): void {
  noeuds = [];
  superviseurs = [];
  etats = new Set();
  messages = new Map();
  declarations = [];
  evenements = [];
  taches = [];
  dansUnService = false;
}

/** Avant l'analyse : les messages d'un micrologiciel redeviennent connus (un texte « {commande.lineaire.x} » est relu). */
export function restaurerMessages(noeudsLus: NoeudRos[] | undefined): void {
  messages = new Map((noeudsLus ?? []).flatMap((n) => n.messages.map((m) => [m.nom, m.message] as [string, string])));
}

/** Ce que les nœuds ajoutent au micrologiciel, à la fin de la lecture. */
export function rosLu(): { ros?: { noeuds: NoeudRos[]; etats: string[]; superviseurs: { noeud: string; ligne: number }[] }; evenements: EvenementCarte[]; taches: TacheCarte[]; declarations: DeclarationVariable[] } {
  const vu = noeuds.length > 0 || superviseurs.length > 0;
  return { ...(vu ? { ros: { noeuds, etats: [...etats], superviseurs } } : {}), evenements, taches, declarations };
}

/* ─── Petits outils ─────────────────────────────────────────────────────── */

const estPonctuation = (t: Token, v: string) => t.type === 'PONCTUATION' && t.valeur === v;
const estNom = (t: Token) => (t.type === 'IDENTIFIANT' || t.type === 'MOT_CLE') && /^[a-z_][a-z0-9_]*$/u.test(t.valeur);
const finDeLigne = (t: Token) => t.type === 'FIN_LIGNE' || t.type === 'FIN_FICHIER' || t.type === 'DEDENT' || t.type === 'INDENT';
const ecrit = (t: Token) => t.original ?? t.valeur;

function deuxPoints(flux: FluxTokens, exemple: string): void {
  if (!estPonctuation(flux.actuel(), ':')) throw new ErreurSyntaxique(`il manque les deux-points à la fin de la ligne : ${exemple}`, flux.actuel().ligne);
  flux.avancer();
}

function mot(flux: FluxTokens, attendu: string, exemple: string): void {
  if (!estLeMot(flux.actuel(), attendu)) throw new ErreurSyntaxique(`il manque « ${attendu} » : ${exemple}`, flux.actuel().ligne);
  flux.avancer();
}

/** « (Twist) » : le type d'un message, entre parenthèses. */
function typeEntreParentheses(flux: FluxTokens, exemple: string): string {
  if (!estPonctuation(flux.actuel(), '(')) throw new ErreurSyntaxique(`le type du message s'écrit entre parenthèses : ${exemple}`, flux.actuel().ligne);
  flux.avancer();
  const t = flux.avancer();
  const type = ecrit(t);
  if (!MESSAGES_ROS[type]) throw new ErreurSyntaxique(`« ${type} » n'est pas un type de message connu ; types connus : ${typesConnus()}.`, t.ligne);
  if (!estPonctuation(flux.actuel(), ')')) throw new ErreurSyntaxique(`il manque la parenthèse fermante : ${exemple}`, flux.actuel().ligne);
  flux.avancer();
  return type;
}

/** Les variables de la carte d'un message : une par champ, à zéro dans son unité ; une liste bornée pour des distances. */
function declarerMessage(nom: string, message: string, ligne: number): void {
  messages.set(nom, message);
  for (const f of feuillesDe(message)) {
    const valeur: Expression = f.unite.startsWith('liste:')
      ? { type: 'ListeBornee', de: 'nombre', borne: DISTANCES_LASER, ligne }
      : { type: 'Mesure', valeur: 0, unite: f.unite, ligne };
    declarations.push({ type: 'Variable', nom: nomAPlat(nom, f.chemin), valeur, ligne });
  }
}

/** Un champ de message : « commande.lineaire.x » (le flux est sur « commande ») ; rend le chemin lu. */
function lireChemin(flux: FluxTokens, nom: string): string {
  const message = messages.get(nom)!;
  const debut = flux.avancer();
  let champs: Champs | string = MESSAGES_ROS[message]!.champs;
  const chemin: string[] = [];
  while (estPonctuation(flux.actuel(), '.') && typeof champs !== 'string') {
    flux.avancer();
    const t = flux.avancer();
    const champ = ecrit(t);
    const suivant: Champs | string | undefined = champs[champ];
    if (suivant === undefined) {
      const ici = chemin.length ? `${nom}.${chemin.join('.')}` : nom;
      throw new ErreurSyntaxique(`« ${champ} » n'est pas un champ de « ${ici} » (${chemin.length ? 'champs' : message}) ; champs : ${Object.keys(champs).join(', ')}.`, t.ligne);
    }
    chemin.push(champ);
    champs = suivant;
  }
  if (typeof champs !== 'string') {
    const exemple = `${nom}.${[...chemin, ...premierChemin(champs)].join('.')}`;
    throw new ErreurSyntaxique(`un champ de message se lit jusqu'au nombre : ${exemple}.`, debut.ligne);
  }
  return chemin.join('.');
}

function premierChemin(champs: Champs): string[] {
  const [nom, c] = Object.entries(champs)[0]!;
  return typeof c === 'string' ? [nom] : [nom, ...premierChemin(c)];
}

/* ─── En haut du fichier ──────────────────────────────────────────────── */

/** « noeud "base_mobile" : » ou « superviser base_mobile : » ; rend vrai s'il l'a lu. */
export function lireHautRos(flux: FluxTokens): boolean {
  const t = flux.actuel();
  if (estLeMot(t, 'noeud') && flux.regarder(1).type === 'CHAINE') {
    lireNoeud(flux);
    return true;
  }
  if (estLeMot(t, 'superviser') && estNom(flux.regarder(1)) && estPonctuation(flux.regarder(2), ':')) {
    flux.avancer();
    const noeud = flux.avancer().valeur;
    deuxPoints(flux, 'superviser base_mobile :');
    superviseurs.push({ noeud, ligne: t.ligne });
    const periode: Expression = { type: 'Mesure', valeur: 10, unite: 'milliseconde', ligne: t.ligne };
    taches.push({ nom: `supervision_${noeud}`, periode, priorite: 'supervision', corps: analyserBloc(flux), ligne: t.ligne });
    return true;
  }
  return false;
}

function lireNoeud(flux: FluxTokens): void {
  const debut = flux.avancer();
  const nom = flux.avancer().valeur;
  deuxPoints(flux, 'noeud "base_mobile" :');
  const noeud: NoeudRos = { nom, parametres: [], messages: [], publications: [], ligne: debut.ligne };
  noeuds.push(noeud);
  chaqueLigne(flux, () => {
    const t = flux.actuel();
    // « parametre vitesse_max = 0,6 metres par seconde ».
    if (estLeMot(t, 'parametre')) {
      flux.avancer();
      const n = flux.avancer();
      if (!estNom(n)) throw new ErreurSyntaxique(`un paramètre a un nom : parametre vitesse_max = 0,6 metres par seconde`, t.ligne);
      if (!estPonctuation(flux.actuel(), '=')) throw new ErreurSyntaxique(`un paramètre a sa valeur de départ : parametre ${n.valeur} = 0,6 metres par seconde`, t.ligne);
      flux.avancer();
      declarations.push({ type: 'Variable', nom: n.valeur, valeur: analyserExpression(flux), ligne: t.ligne });
      noeud.parametres.push({ nom: n.valeur, ligne: t.ligne });
      return;
    }
    // « variable odometrie (Odometry) », ou une variable de la carte (« variable compte = 0 »).
    if (t.type === 'MOT_CLE' && t.valeur === 'variable' && estPonctuation(flux.regarder(2), '(') && /^[A-Z]/.test(ecrit(flux.regarder(3)))) {
      flux.avancer();
      const n = flux.avancer();
      const message = typeEntreParentheses(flux, `variable ${n.valeur} (Odometry)`);
      noeud.messages.push({ nom: n.valeur, message, recu: false, ligne: t.ligne });
      declarerMessage(n.valeur, message, t.ligne);
      return;
    }
    if (t.type === 'MOT_CLE' && t.valeur === 'variable') {
      declarations.push(analyserVariable(flux));
      return;
    }
    // « recevoir commande (Twist) sur "/cmd_vel" : ».
    if (estLeMot(t, 'recevoir')) {
      flux.avancer();
      const n = flux.avancer();
      if (!estNom(n)) throw new ErreurSyntaxique('un message reçu a un nom : recevoir commande (Twist) sur "/cmd_vel" :', t.ligne);
      const message = typeEntreParentheses(flux, `recevoir ${n.valeur} (Twist) sur "/cmd_vel" :`);
      mot(flux, 'sur', `recevoir ${n.valeur} (${message}) sur "/sujet" :`);
      const sujet = analyserOperande(flux);
      deuxPoints(flux, `recevoir ${n.valeur} (${message}) sur "/sujet" :`);
      noeud.messages.push({ nom: n.valeur, message, recu: true, ligne: t.ligne });
      declarerMessage(n.valeur, message, t.ligne);
      evenements.push({ genre: 'message', noeud: nom, nom: n.valeur, message, sujet, corps: analyserBloc(flux), ligne: t.ligne });
      return;
    }
    // « publier odometrie sur "/odom" toutes les 20 millisecondes ».
    if (estLeMot(t, 'publier')) {
      flux.avancer();
      const v = flux.avancer();
      if (!messages.has(v.valeur)) throw new ErreurSyntaxique(`« ${v.valeur} » n’est pas un message : déclarez-le dans le nœud (variable ${v.valeur} (Odometry)).`, t.ligne);
      mot(flux, 'sur', `publier ${v.valeur} sur "/sujet" toutes les 100 millisecondes`);
      const sujet = analyserOperande(flux);
      mot(flux, 'toutes', `publier ${v.valeur} sur "/sujet" toutes les 100 millisecondes`);
      const periode = analyserOperande(flux);
      noeud.publications.push({ variable: v.valeur, sujet, ligne: t.ligne });
      const publier: ActionRos = { type: 'ActionRos', operation: 'publier', noms: [v.valeur], valeur: sujet, ligne: t.ligne };
      evenements.push({ genre: 'minuterie', periode, corps: [publier], ligne: t.ligne });
      return;
    }
    // « service "arret_urgence" : ».
    if (estLeMot(t, 'service') && flux.regarder(1).type === 'CHAINE') {
      flux.avancer();
      const s = flux.avancer().valeur;
      deuxPoints(flux, `service "${s}" :`);
      dansUnService = true;
      try {
        evenements.push({ genre: 'service', noeud: nom, nom: s, corps: analyserBloc(flux), ligne: t.ligne });
      } finally {
        dansUnService = false;
      }
      return;
    }
    throw new ErreurSyntaxique('un nœud déclare ses paramètres, ses messages, ce qu\'il reçoit, ce qu\'il publie et ses services : parametre …, variable odometrie (Odometry), recevoir commande (Twist) sur "/cmd_vel" :, publier odometrie sur "/odom" toutes les 20 millisecondes, service "arret_urgence" :', t.ligne);
  });
}

/* ─── Dans les blocs ──────────────────────────────────────────────────── */

/** « publier odometrie sur "/odom" », « passer en etat "urgence" », « arreter les moteurs », « rendre "…" », « changer … ». */
export function lireActionRos(flux: FluxTokens): Instruction | undefined {
  const t = flux.actuel();
  if (estLeMot(t, 'publier') && messages.has(flux.regarder(1).valeur) && estLeMot(flux.regarder(2), 'sur')) {
    flux.avancer();
    const v = flux.avancer().valeur;
    flux.avancer();
    return { type: 'ActionRos', operation: 'publier', noms: [v], valeur: analyserExpression(flux), ligne: t.ligne };
  }
  if (estLeMot(t, 'passer') && estLeMot(flux.regarder(1), 'en') && estLeMot(flux.regarder(2), 'etat')) {
    flux.avancer();
    flux.avancer();
    flux.avancer();
    const e = flux.actuel();
    if (e.type !== 'CHAINE') throw new ErreurSyntaxique('l\'état du robot est un texte écrit : passer en etat "urgence"', t.ligne);
    flux.avancer();
    etats.add(e.valeur);
    return { type: 'ActionRos', operation: 'etat', noms: [], valeur: { type: 'Chaine', parties: [{ type: 'texte', valeur: e.valeur }], ligne: t.ligne } as Expression, ligne: t.ligne };
  }
  if (estLeMot(t, 'arreter') && estLeMot(flux.regarder(1), 'moteurs') && flux.regarder(1).ligne === t.ligne) {
    flux.avancer();
    flux.avancer();
    return { type: 'ActionRos', operation: 'arreter', noms: [], ligne: t.ligne };
  }
  if (dansUnService && estLeMot(t, 'rendre')) {
    flux.avancer();
    return { type: 'ActionRos', operation: 'rendre', noms: [], valeur: analyserExpression(flux), ligne: t.ligne };
  }
  if (estLeMot(t, 'changer') && messages.has(flux.regarder(1).valeur)) {
    const nom = flux.regarder(1).valeur;
    // « changer batterie par mesure » : tout le message.
    if (estLeMot(flux.regarder(2), 'par')) {
      flux.avancer();
      flux.avancer();
      flux.avancer();
      const source = flux.actuel();
      if (!messages.has(source.valeur) || !finDeLigne(flux.regarder(1))) throw new ErreurSyntaxique(`« ${nom} » est un message : changez-le par un message du même type (changer ${nom} par mesure), ou changez un de ses champs (changer ${nom}.${premierChemin(MESSAGES_ROS[messages.get(nom)!]!.champs).join('.')} par …).`, t.ligne);
      flux.avancer();
      if (messages.get(source.valeur) !== messages.get(nom)) throw new ErreurSyntaxique(`« ${nom} » est un ${messages.get(nom)} et « ${source.valeur} » un ${messages.get(source.valeur)} : un message se copie dans un message du même type.`, t.ligne);
      return { type: 'ActionRos', operation: 'copier', noms: [nom, source.valeur], ligne: t.ligne };
    }
    flux.avancer();
    // « changer odometrie.vitesse.lineaire.x par v ».
    const chemin = lireChemin(flux, nom);
    mot(flux, 'par', `changer ${nom}.${chemin} par …`);
    const affectation: Affectation = { type: 'Affectation', nom: nomAPlat(nom, chemin), valeur: analyserExpression(flux), ligne: t.ligne };
    return affectation;
  }
  return undefined;
}

/** « etat », « aucune commande depuis 500 millisecondes », « commande.lineaire.x ». */
export function lireValeurRos(flux: FluxTokens): Expression | undefined {
  const t = flux.actuel();
  if (messages.has(t.valeur) && estPonctuation(flux.regarder(1), '.')) {
    const ligne = t.ligne;
    const nom = t.valeur;
    const chemin = lireChemin(flux, nom);
    const r: ReferenceVariable = { type: 'Reference', nom: nomAPlat(nom, chemin), ligne };
    return r;
  }
  if (estLeMot(t, 'aucune') && estNom(flux.regarder(1)) && estLeMot(flux.regarder(2), 'depuis') && (noeuds.length > 0 || superviseurs.length > 0)) {
    flux.avancer();
    const message = flux.avancer().valeur;
    flux.avancer();
    const v: ValeurRos = { type: 'ValeurRos', lecture: 'aucune', message, duree: analyserOperande(flux), ligne: t.ligne };
    return v;
  }
  if (estLeMot(t, 'etat') && (noeuds.length > 0 || superviseurs.length > 0) && !estPonctuation(flux.regarder(1), '=')) {
    flux.avancer();
    const v: ValeurRos = { type: 'ValeurRos', lecture: 'etat', ligne: t.ligne };
    return v;
  }
  return undefined;
}

/** Les variables de la carte que les nœuds déclarent : elles rejoignent celles du haut du fichier. */
export function declarationsRos(): DeclarationVariable[] {
  return declarations;
}
