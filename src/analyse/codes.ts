/**
 * Le code stable d'un message (« HUM-0142 »), pour « humalis verifier --json » et le serveur de langage
 * (décidé avec le mainteneur le 17 novembre 2026). Les codes sont écrits dans catalogue/codes.ts.
 *
 * Un message se reconnaît à son gabarit : le message sans ce qui change d'un programme à l'autre (les noms entre
 * « », les textes entre guillemets, les nombres, les listes de noms connus, la suggestion « Peut-être … »). Deux
 * messages du même gabarit ont le même code ; deux gabarits différents, jamais. La table vient du catalogue
 * (scripts/generer-codes.mjs) ; un message que le gabarit ne retrouve pas est reconnu à son motif.
 */
import { CODES_DES_GABARITS, CODES_DES_MOTIFS } from './codes-erreurs.js';

const LISTES = /\b(Données|Champs|Sources|Routes|Valeurs connues|Valeurs attendues|Serveurs|Actions|Rôles|Pages|Écrans|Composants)( possibles| connues)? : [^.]*/g;

/** Certaines variantes citent une phrase fixe du langage plutôt qu'un nom fourni par le programme. */
const PHRASES_FIXES: Readonly<Record<string, RegExp>> = {
  'après «…», écrivez «…»': /écrivez « (?:plus (?:grand|petit) )?(que|égal à) »$/,
  '«…» demande la ligne «…» dans le serveur "…".': /demande la ligne «([^»]+)»/,
  '«…» : le nombre de tampons doit être un entier positif.': /^« (apres) \d/,
  'un seul bloc «…» par application : il est déjà déclaré (ligne 0).': /^un seul bloc «([^»]+)»/,
  "le bloc «…» s'écrit en haut du fichier, avant les pages.": /^le bloc «([^»]+)»/,
  '«…» est déjà donné dans le bloc «…» (ligne 0).': /^« (hors ligne|erreurs) » est déjà donné dans le bloc « site »/,
  "une route n'a qu'un seul «…» : il est déjà écrit ligne 0.": /un seul «([^»]+)»/,
  '«…» ne s’écrit qu’une fois par application.': /^«([^»]+)»/,
  'le bloc «…» a déjà son «…» (ligne 0) : réunissez les deux.': /a déjà son « (glisse vers|arrive en bas de)/,
  '«…» est déjà écrit ligne 0.': /^«([^»]+)» est déjà écrit ligne/,
  "«…» : le projet n'a qu'un serveur.": /" (signale|peut) … »/,
  "un fichier n'a qu'un bloc «…» (le premier est ligne 0).": /^un fichier n'a qu'un bloc «([^»]+)»/,
  'un seul bloc «…» par micrologiciel (le premier est ligne 0).': /^un seul bloc «([^»]+)»/,
};

export function gabaritDuMessage(message: string): string {
  const gabarit = message
    .replace(/ Peut-être «[^»]*» \?.*$/s, '')
    .replace(/ de [^\s«»]+\.humalis\b/g, '')
    .replace(LISTES, '$1$2 : …')
    .replace(/«[^»]*»/g, '«…»')
    .replace(/"[^"]*"/g, '"…"')
    .replace(/\{[^}]*\}/g, '{…}')
    .replace(/-?\d+([,.]\d+)?/g, '0')
    .trim();
  const condition = /; « (est vide|contient) » s'applique à un texte ou à une liste\.$/.exec(message)?.[1];
  if (condition) return `${gabarit} [${condition}]`;
  const phrase = Object.hasOwn(PHRASES_FIXES, gabarit) ? PHRASES_FIXES[gabarit]?.exec(message)?.[1]?.trim() : undefined;
  if (gabarit.startsWith('«…» attend un nombre ;') && /^« (?:plus|moins) … [^»]+ » attend un nombre ;/.test(message)) {
    return `${gabarit} [durée]`;
  }
  return phrase ? `${gabarit} [${phrase}]` : gabarit;
}

const parGabarit = new Map(CODES_DES_GABARITS);

export function codeDuMessage(message: string): string | undefined {
  const exact = parGabarit.get(gabaritDuMessage(message));
  if (exact) return exact;
  for (const [motif, code] of CODES_DES_MOTIFS) if (message.includes(motif)) return code;
  return undefined;
}
