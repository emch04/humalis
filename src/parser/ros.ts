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
import type { Token } from '../lexer/types.js';
import type { ActionRos, Affectation, DeclarationVariable, EvenementCarte, Expression, Instruction, NoeudRos, ReferenceVariable, TacheCarte, ValeurRos } from './ast.js';
import { feuillesDe, MESSAGES_ROS, TYPES_CHAMP_ROS, type ChampMessageRos, type MessageRos } from './messages-ros.js';
import { FluxTokens } from './fluxTokens.js';
import { analyserTypeAnnote, analyserBloc, analyserExpression, analyserOperande, analyserVariable, chaqueLigne, estLeMot } from './parser.js';

/* ─── Les types de messages ─────────────────────────────────────────────── */

export { feuillesDe, MESSAGES_ROS } from './messages-ros.js';

/** « odometrie » et « vitesse.lineaire.x » : la variable de la carte qui porte ce champ. */
export const nomAPlat = (variable: string, chemin: string) => `${variable}__${chemin.replace(/\./g, '__')}`;

let types: Record<string, MessageRos> = { ...MESSAGES_ROS };
const typesConnus = () => Object.keys(types).join(', ');
const declarationRos = (flux: FluxTokens) => estLeMot(flux.actuel(), 'message') && estLeMot(flux.regarder(1), 'ros');

/** Recense les types avant la lecture des nœuds, y compris les références en avant. */
export function recenserTypesRos(sources: Token[][]): Record<string, MessageRos> {
  const connus = { ...MESSAGES_ROS };
  const declarations = new Set<string>();
  const adresses = new Set<string>();
  for (const jetons of sources) {
    if (!jetons.some((t, i) => estLeMot(t, 'message') && jetons[i + 1] && estLeMot(jetons[i + 1]!, 'ros'))) continue;
    const flux = new FluxTokens(jetons);
    while (!flux.estFini()) {
      if (flux.niveau() !== 0 || !declarationRos(flux)) {
        flux.avancer();
        continue;
      }
      const message = analyserMessageRos(flux);
      if (declarations.has(message.nom) || adresses.has(message.ros) || (Object.hasOwn(MESSAGES_ROS, message.nom) && MESSAGES_ROS[message.nom]!.ros !== message.ros)) {
        throw new ErreurSyntaxique(`le type de message ROS « ${message.nom} » ou son adresse est déjà déclaré.`, message.ligne!);
      }
      declarations.add(message.nom);
      adresses.add(message.ros);
      connus[message.nom] = message;
    }
  }
  const resolus = new Set<string>();
  function verifier(message: MessageRos, enCours: Set<string>): void {
    if (resolus.has(message.nom)) return;
    if (enCours.has(message.nom)) throw new ErreurSyntaxique(`les messages ROS forment un cycle autour de « ${message.nom} » : un message ne peut pas se contenir.`, message.ligne!);
    enCours.add(message.nom);
    for (const c of message.champs) {
      if (TYPES_CHAMP_ROS.has(c.type)) continue;
      if (!Object.hasOwn(connus, c.type)) {
        throw new ErreurSyntaxique(`« ${c.type} » n'est pas un type de champ ROS connu : écrivez une unité, nombre, texte, booleen, liste de nombres ou un type de message déclaré.`, c.ligne ?? message.ligne!);
      }
      verifier(connus[c.type]!, enCours);
    }
    enCours.delete(message.nom);
    resolus.add(message.nom);
  }
  for (const nom of declarations) verifier(connus[nom]!, new Set());
  return connus;
}

function analyserMessageRos(flux: FluxTokens): MessageRos {
  const debut = flux.avancer();
  flux.avancer();
  const nom = flux.attendre('CHAINE', undefined, 'le nom Humalis du message entre guillemets').valeur;
  if (!/^[A-Z][A-Za-z0-9]*$/.test(nom)) throw new ErreurSyntaxique(`« ${nom} » n'est pas un nom de type ROS : commencez par une majuscule, comme « EtatPince ».`, debut.ligne);
  mot(flux, 'depuis', 'message ros "EtatPince" depuis "atelier_interfaces/msg/EtatPince" :');
  const ros = flux.attendre('CHAINE', undefined, 'l’adresse du message ROS entre guillemets').valeur;
  if (!/^[a-z][a-z0-9]*(?:_[a-z0-9]+)*\/msg\/[A-Z][A-Za-z0-9]*$/.test(ros)) {
    throw new ErreurSyntaxique(`« ${ros} » n'est pas une adresse de message ROS : écrivez « paquet/msg/Type ».`, debut.ligne);
  }
  const standard = Object.values(MESSAGES_ROS).find((m) => m.ros === ros);
  deuxPoints(flux, 'message ros "EtatPince" depuis "atelier_interfaces/msg/EtatPince" :');
  const champs: ChampMessageRos[] = [];
  const noms = new Set<string>();
  const cibles = new Set<string>();
  chaqueLigne(flux, () => {
    const n = flux.avancer();
    const nom = ecrit(n);
    const nomValide = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;
    if (!nomValide.test(nom)) throw new ErreurSyntaxique(`« ${nom} » n'est pas un nom de champ ROS : écrivez un nom en minuscules, comme « ouverture ».`, n.ligne);
    flux.attendre('PONCTUATION', ':', 'deux-points entre le nom et le type du champ ROS');
    const lu = analyserTypeAnnote(flux, 'le type du champ ROS, comme « metres » ou « booleen »');
    const element = lu.genre === 'liste' ? lu.de! : lu;
    const type = element.genre === 'nombre' ? 'float64' : element.genre === 'texte' ? 'string'
      : element.genre === 'booleen' ? 'bool' : element.genre === 'nomme' && !element.arguments ? element.nom! : undefined;
    if (!type || lu.ouRien || element.ouRien || (lu.genre === 'liste' && !['float64', 'bool', 'string'].includes(type))) {
      throw new ErreurSyntaxique('ce type de champ ROS ne convient pas : écrivez une unité, nombre, texte, booleen, une liste de nombres, de textes ou de booléens, ou un message déclaré.', n.ligne);
    }
    let cible = nom;
    if (estLeMot(flux.actuel(), 'depuis')) {
      flux.avancer();
      cible = flux.attendre('CHAINE', undefined, 'le nom du champ en ROS entre guillemets').valeur;
    }
    if (!nomValide.test(cible)) throw new ErreurSyntaxique(`« ${cible} » n'est pas un nom de champ ROS : utilisez des minuscules, des chiffres et « _ » entre les mots.`, n.ligne);
    if (noms.has(nom) || cibles.has(cible)) throw new ErreurSyntaxique(`le champ ROS « ${nom} » ou son nom « ${cible} » est déjà déclaré.`, n.ligne);
    noms.add(nom);
    cibles.add(cible);
    const original = standard?.champs.find((c) => c.ros === cible);
    if (standard && (!original || Boolean(original.liste) !== (lu.genre === 'liste') || (type !== original.type && !(type === 'float64' && !['string', 'bool'].includes(original.type) && TYPES_CHAMP_ROS.has(original.type))))) {
      throw new ErreurSyntaxique(`le type de champ ROS « ${cible} » ne correspond pas au message standard « ${standard.nom} ».`, n.ligne);
    }
    champs.push({ nom, ros: cible, type: original?.type ?? type, unite: element.genre === 'nombre' ? element.unite : undefined, liste: original?.liste ?? (lu.genre === 'liste' ? (type === 'string' ? 32 : 128) : undefined), fixe: original?.fixe, ligne: n.ligne });
  });
  if (!champs.length) throw new ErreurSyntaxique('un message ROS déclare au moins un champ : écrivez par exemple « ouverture : metres » en dessous, décalé.', debut.ligne);
  if (standard?.historique) throw new ErreurSyntaxique(`le message ROS historique « ${standard.nom} » est déjà fourni par Humalis : utilisez son nom directement.`, debut.ligne);
  const paquetStandard = /^(geometry_msgs|sensor_msgs|nav_msgs|std_msgs|builtin_interfaces|diagnostic_msgs)\//.test(ros);
  return { nom, ros, champs, ligne: debut.ligne, ...(paquetStandard ? { externe: true } : { personnel: true }) };
}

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
  types = { ...MESSAGES_ROS };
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
export function restaurerMessages(noeudsLus: NoeudRos[] | undefined, typesLus?: Record<string, MessageRos>): void {
  types = typesLus ?? { ...MESSAGES_ROS };
  messages = new Map((noeudsLus ?? []).flatMap((n) => n.messages.map((m) => [m.nom, m.message] as [string, string])));
}

/** Ce que les nœuds ajoutent au micrologiciel, à la fin de la lecture. */
export function rosLu(): { ros?: { types: Record<string, MessageRos>; noeuds: NoeudRos[]; etats: string[]; superviseurs: { noeud: string; ligne: number }[] }; evenements: EvenementCarte[]; taches: TacheCarte[]; declarations: DeclarationVariable[] } {
  const vu = noeuds.length > 0 || superviseurs.length > 0;
  return { ...(vu ? { ros: { types, noeuds, etats: [...etats], superviseurs } } : {}), evenements, taches, declarations };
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
  if (!Object.hasOwn(types, type)) throw new ErreurSyntaxique(`« ${type} » n'est pas un type de message connu ; types connus : ${typesConnus()}.`, t.ligne);
  if (!estPonctuation(flux.actuel(), ')')) throw new ErreurSyntaxique(`il manque la parenthèse fermante : ${exemple}`, flux.actuel().ligne);
  flux.avancer();
  return type;
}

/** Les variables de la carte d'un message : une par champ, à zéro dans son unité ; une liste bornée pour des distances. */
function declarerMessage(nom: string, message: string, ligne: number): void {
  messages.set(nom, message);
  for (const f of feuillesDe(message, types)) {
    const valeur: Expression = f.liste
      ? { type: 'ListeBornee', de: f.type === 'bool' ? 'booleen' : f.type === 'string' ? 'texte' : 'nombre', unite: types[message]!.historique ? undefined : f.unite, borne: f.liste, ligne }
      : f.type === 'bool' ? { type: 'Booleen', valeur: false, ligne }
      : f.type === 'string' ? { type: 'Chaine', parties: [], ligne }
      : f.unite ? { type: 'Mesure', valeur: 0, unite: f.unite, ligne }
      : { type: 'Nombre', valeur: 0, ligne };
    declarations.push({ type: 'Variable', nom: nomAPlat(nom, f.chemin), valeur, champRos: true, ligne });
  }
}

/** Un champ de message : « commande.lineaire.x » (le flux est sur « commande ») ; rend le chemin lu. */
function lireChemin(flux: FluxTokens, nom: string): string {
  const message = messages.get(nom)!;
  const debut = flux.avancer();
  const feuilles = feuillesDe(message, types);
  let chemin = '';
  while (estPonctuation(flux.actuel(), '.')) {
    flux.avancer();
    const t = flux.avancer();
    const champ = ecrit(t);
    const attendu = chemin ? `${chemin}.${champ}` : champ;
    if (!feuilles.some((f) => f.chemin === attendu || f.chemin.startsWith(attendu + '.'))) {
      const prefixe = chemin ? chemin + '.' : '';
      const connus = new Set(feuilles.filter((f) => f.chemin.startsWith(prefixe)).map((f) => f.chemin.slice(prefixe.length).split('.')[0]));
      throw new ErreurSyntaxique(`« ${champ} » n'est pas un champ de « ${prefixe ? nom + '.' + chemin : nom} » (${chemin ? 'champs' : message}) ; champs : ${[...connus].join(', ')}.`, t.ligne);
    }
    chemin = attendu;
  }
  if (!feuilles.some((f) => f.chemin === chemin)) {
    throw new ErreurSyntaxique(`un champ de message se lit jusqu'au nombre : ${nom}.${feuilles.find((f) => f.chemin.startsWith(chemin))!.chemin}.`, debut.ligne);
  }
  return chemin;
}

/* ─── En haut du fichier ──────────────────────────────────────────────── */

/** « noeud "base_mobile" : » ou « superviser base_mobile : » ; rend vrai s'il l'a lu. */
export function lireHautRos(flux: FluxTokens): boolean {
  const t = flux.actuel();
  if (declarationRos(flux)) {
    analyserMessageRos(flux);
    return true;
  }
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
      if (!messages.has(source.valeur) || !finDeLigne(flux.regarder(1))) throw new ErreurSyntaxique(`« ${nom} » est un message : changez-le par un message du même type (changer ${nom} par mesure), ou changez un de ses champs (changer ${nom}.${feuillesDe(messages.get(nom)!, types)[0]!.chemin} par …).`, t.ligne);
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

/** Le nom de la variable qui porte un champ, aussi pour le changement d'une liste. */
export function lireReferenceChampRos(flux: FluxTokens): ReferenceVariable | undefined {
  const t = flux.actuel();
  if (!messages.has(t.valeur) || !estPonctuation(flux.regarder(1), '.')) return undefined;
  return { type: 'Reference', nom: nomAPlat(t.valeur, lireChemin(flux, t.valeur)), ligne: t.ligne };
}

/** « etat », « aucune commande depuis 500 millisecondes », « commande.lineaire.x ». */
export function lireValeurRos(flux: FluxTokens): Expression | undefined {
  const t = flux.actuel();
  const champ = lireReferenceChampRos(flux);
  if (champ) return champ;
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
