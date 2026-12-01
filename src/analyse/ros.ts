/**
 * Les règles du niveau 5 (nœuds ROS 2 et supervision, src/parser/ros.ts) : les sujets, leurs types, les nœuds
 * supervisés, « aucune … depuis », la réponse d'un service.
 */
import type { ActionRos, Expression, Micrologiciel, ValeurRos } from '../parser/ast.js';
import type { TypeValeur } from './types.js';
import { BOOLEEN, TEXTE } from './types.js';
import { mesureEcrite } from './unites.js';

const TEMPS = mesureEcrite('seconde').dimension;
const memeDimension = (a: readonly number[], b: readonly number[]) => a.every((x, i) => x === b[i]);
const SUJET = /^\/[A-Za-z][A-Za-z0-9_]*(\/[A-Za-z][A-Za-z0-9_]*)*$/;
const NOM_ROS = /^[a-z][a-z0-9_]*$/;

/** Un texte écrit (sans morceau calculé), sinon undefined. */
function texteEcrit(e: Expression | undefined): string | undefined {
  if (e?.type !== 'Chaine' || !e.parties.every((p) => p.type === 'texte')) return undefined;
  return e.parties.map((p) => (p as { valeur: string }).valeur).join('');
}

/** « etat » est un texte ; « aucune commande depuis 500 millisecondes » un booléen. */
export function typeValeurRos(v: ValeurRos, typeDe: (e: Expression) => TypeValeur, erreur: (m: string, l: number) => void): TypeValeur {
  if (v.lecture === 'etat') return TEXTE;
  const t = v.duree ? typeDe(v.duree) : undefined;
  if (!(t?.genre === 'nombre' && t.unite && memeDimension(t.unite, TEMPS))) erreur(`« aucune ${v.message} depuis » attend une durée écrite avec son unité : aucune ${v.message} depuis 500 millisecondes.`, v.ligne);
  return BOOLEEN;
}

/** La sorte des valeurs des actions du niveau 5. */
export function verifierActionRos(a: ActionRos, outils: { typeDe(e: Expression): TypeValeur; erreur(m: string, l: number): void }): void {
  if (a.operation === 'rendre') {
    const t = a.valeur ? outils.typeDe(a.valeur) : undefined;
    if (t && t.genre !== 'texte' && (t.genre as string) !== 'inconnu') outils.erreur('un service rend un texte (sa réponse) : rendre "arrêt demandé".', a.ligne);
  }
  // Le sujet d'une publication : un texte écrit, vérifié avec les autres sujets (analyserRos).
}

/** Toutes les valeurs d'un arbre (instructions, expressions) d'un type donné. */
function chercher<T>(racine: unknown, type: string): T[] {
  const trouves: T[] = [];
  const vus = new Set<unknown>();
  const parcourir = (x: unknown) => {
    if (!x || typeof x !== 'object' || vus.has(x)) return;
    vus.add(x);
    if ((x as { type?: string }).type === type) trouves.push(x as T);
    for (const v of Object.values(x)) parcourir(v);
  };
  parcourir(racine);
  return trouves;
}

/** Les règles d'ensemble : noms, sujets, types d'un sujet, nœuds supervisés, messages reçus. */
export function analyserRos(m: Micrologiciel, erreur: (message: string, ligne: number) => void): void {
  const ros = m.ros;
  if (!ros) return;
  const noeuds = new Map<string, number>();
  for (const n of ros.noeuds) {
    if (!NOM_ROS.test(n.nom)) erreur(`le nom d'un nœud ROS 2 s'écrit en minuscules, chiffres et « _ », et commence par une lettre : noeud "base_mobile" :.`, n.ligne);
    if (noeuds.has(n.nom)) erreur(`le nœud « ${n.nom} » existe déjà (ligne ${noeuds.get(n.nom)}).`, n.ligne);
    noeuds.set(n.nom, n.ligne);
  }
  for (const s of ros.superviseurs) {
    if (!noeuds.has(s.noeud)) erreur(`« ${s.noeud} » n'est pas un nœud de ce fichier ; ${noeuds.size ? `nœuds : ${[...noeuds.keys()].join(', ')}` : 'déclarez-le : noeud "base_mobile" :'}.`, s.ligne);
  }

  // Chaque sujet : bien écrit, et un seul type de message.
  const types = new Map<string, { message: string; ligne: number }>();
  const sujet = (e: Expression, message: string, ligne: number) => {
    const texte = texteEcrit(e);
    if (texte === undefined) {
      erreur('un sujet ROS 2 est un texte écrit : "/cmd_vel".', ligne);
      return;
    }
    if (!SUJET.test(texte)) {
      erreur(`un sujet ROS 2 commence par « / », puis des lettres, des chiffres et « _ » (« / » entre deux parties) : "/cmd_vel" ; « ${texte} » ne l'est pas.`, ligne);
      return;
    }
    const deja = types.get(texte);
    if (deja && deja.message !== message) erreur(`le sujet « ${texte} » porte déjà des ${deja.message} (ligne ${deja.ligne}) : un sujet a un seul type de message.`, ligne);
    else if (!deja) types.set(texte, { message, ligne });
  };
  const typeDe = new Map(ros.noeuds.flatMap((n) => n.messages.map((x) => [x.nom, x.message] as [string, string])));
  for (const e of m.evenements) if (e.genre === 'message') sujet(e.sujet, e.message, e.ligne);
  for (const a of chercher<ActionRos>(m, 'ActionRos')) {
    if (a.operation === 'publier' && a.valeur) sujet(a.valeur, typeDe.get(a.noms[0]!) ?? '', a.ligne);
  }

  // Les services : un nom ROS 2, une fois par nœud.
  const services = new Set<string>();
  for (const e of m.evenements) {
    if (e.genre !== 'service') continue;
    if (!NOM_ROS.test(e.nom)) erreur(`le nom d'un service s'écrit en minuscules, chiffres et « _ » : service "arret_urgence" :.`, e.ligne);
    if (services.has(`${e.noeud}/${e.nom}`)) erreur(`le service « ${e.nom} » existe déjà dans le nœud « ${e.noeud} ».`, e.ligne);
    services.add(`${e.noeud}/${e.nom}`);
  }

  // « aucune commande depuis … » : « commande » est un message reçu.
  const recus = new Set(ros.noeuds.flatMap((n) => n.messages.filter((x) => x.recu).map((x) => x.nom)));
  for (const v of chercher<ValeurRos>(m, 'ValeurRos')) {
    if (v.lecture === 'aucune' && !recus.has(v.message!)) {
      erreur(`« ${v.message} » n’est pas un message reçu par un nœud : « aucune … depuis » compte le temps depuis le dernier message reçu (recevoir ${v.message} (Twist) sur "/cmd_vel" :).`, v.ligne);
    }
  }
}

/** Un message de diagnostic avec les champs des messages écrits comme dans le fichier (« sortie.angulaire.z »). */
export function nomsLisibles(message: string): string {
  return message.replace(/\b([a-z][a-z0-9_]*?)__([a-z0-9_]+(?:__[a-z0-9_]+)*)\b/g, (_, a: string, b: string) => `${a}.${b.replace(/__/g, '.')}`);
}
