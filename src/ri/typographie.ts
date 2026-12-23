/**
 * Les espaces insécables du français, posés une fois dans la RI : toutes les
 * cibles (web du moteur Humalis, statique, bureau, Apple, Android, Windows) affichent
 * donc le même texte.
 *
 * Devant « ; ? ! » et à l'intérieur des guillemets « », une espace fine
 * insécable (U+202F) ; devant « : », une espace insécable (U+00A0). Une espace
 * déjà écrite est remplacée ; une espace absente est ajoutée seulement en fin de
 * mot (« Quoi? » → « Quoi ? », « Prix: 12 » → « Prix : 12 »). Restent intacts :
 * les adresses (http://…, www.…), les heures (9:30), le code entre accents
 * graves, les textes « sans traduction », et les valeurs lues dans les {variables}.
 *
 * Seuls les textes affichés changent (contenu d'un élément, message) : une
 * valeur envoyée au serveur ou comparée reste telle qu'écrite.
 */
import type { PartiesTexte, Valeur } from './types.js';

const FINE = ' ';
const INSECABLE = ' ';

/**
 * Le texte coupé en morceaux : aux places impaires, les mots qui sont des adresses (« http://… », « www.… »), auxquels
 * on ne touche pas. Repérés mot par mot, en un seul passage : l'expression `\S*(?::\/\/|www\.)\S*` d'avant revenait
 * en arrière à chaque position d'un long mot sans adresse, un temps quadratique.
 */
function couperAuxAdresses(texte: string): string[] {
  const morceaux: string[] = [];
  let debut = 0;
  for (const mot of texte.matchAll(/\S+/g)) {
    if (!mot[0].includes('://') && !mot[0].includes('www.')) continue;
    morceaux.push(texte.slice(debut, mot.index), mot[0]);
    debut = mot.index + mot[0].length;
  }
  morceaux.push(texte.slice(debut));
  return morceaux;
}

/** Les règles sur un morceau de texte qui n'est pas une adresse. */
function regles(texte: string, apresVariable: boolean): string {
  // Une suite d'espaces n'est essayée qu'à partir de son début (« (?<!…) ») : sinon chaque position d'une longue suite
  // sans signe derrière repartait jusqu'au bout.
  let t = texte
    .replace(/(?<![   ])[   ]+([;?!])/g, `${FINE}$1`)
    .replace(/(?<![   ])[   ]+:/g, `${INSECABLE}:`)
    .replace(/«[   ]+/g, `«${FINE}`)
    .replace(/(?<![   ])[   ]+»/g, `${FINE}»`)
    // Une espace absente, en fin de mot seulement : « a?b » ou « 9:30 » ne bougent pas.
    .replace(/([\p{L}\p{N})\]»])([;?!]+)(?=[\s"')\]»]|$)/gu, `$1${FINE}$2`)
    .replace(/(\p{L})(:)(?=\s|$)/gu, `$1${INSECABLE}$2`)
    .replace(/«(?=[^\s  ])/g, `«${FINE}`)
    .replace(/([^\s  ])»/g, `$1${FINE}»`);
  // « {nom}? » : le signe suit directement la valeur d'une variable.
  if (apresVariable) t = t.replace(/^([;?!]+)(?=\s|$)/, `${FINE}$1`).replace(/^:(?=\s|$)/, `${INSECABLE}:`).replace(/^»/, `${FINE}»`);
  return t;
}

/** « Bonjour ! » avec une espace fine insécable ; les adresses restent telles quelles. */
export function espacerEnFrancais(texte: string, apresVariable = false): string {
  return couperAuxAdresses(texte)
    .map((morceau, i) => (i % 2 === 1 ? morceau : regles(morceau, apresVariable && i === 0)))
    .join('');
}

function espacerParties(parties: PartiesTexte): PartiesTexte {
  return parties.map((partie, i) => {
    if (!('texte' in partie) || partie.code) return partie;
    const precedente = parties[i - 1];
    const apresVariable = precedente !== undefined && 'variable' in precedente;
    // « {x} « … » » : avant une variable, l'ouverture « garde son espace fine.
    const suivante = parties[i + 1];
    let texte = espacerEnFrancais(partie.texte, apresVariable);
    if (suivante && 'variable' in suivante) texte = texte.replace(/«$/, `«${FINE}`);
    return texte === partie.texte ? partie : { ...partie, texte };
  });
}

/** Le texte, espacé dans ses parties en français : la langue de base si c'est le français, et sa version française. */
function espacerValeur(valeur: Valeur, langue: string | undefined): Valeur {
  if (valeur.type !== 'texte') return valeur;
  // « "return total(somme);" sans traduction » : le texte reste tel qu'il est écrit.
  if (valeur.telQuel) {
    const { telQuel: _telQuel, ...ecrit } = valeur;
    return ecrit;
  }
  return {
    ...valeur,
    parties: langue === 'fr' ? espacerParties(valeur.parties) : valeur.parties,
    ...(valeur.versions ? { versions: valeur.versions.map((v) => (v.code === 'fr' ? { ...v, parties: espacerParties(v.parties) } : v)) } : {}),
  };
}

const GENRES_TEXTE = new Set(['titre', 'soustitre', 'texte', 'bouton', 'lien', 'champ']);

type Objet = Record<string, unknown>;

/** « si langue est anglais : » : la langue des textes de chaque branche, quand on la connaît. */
function languesDesBranches(test: unknown, codes: string[]): [string | undefined, string | undefined] | undefined {
  const t = test as { gauche?: Valeur; operateur?: string; droite?: Valeur } | undefined;
  if (!t || t.gauche?.type !== 'variable' || t.gauche.nom !== 'langue' || t.droite?.type !== 'texte') return undefined;
  const [partie] = t.droite.parties;
  if (t.droite.parties.length !== 1 || !partie || !('texte' in partie)) return undefined;
  const code = partie.texte;
  const autre = codes.length === 2 ? codes.find((c) => c !== code) : undefined;
  if (t.operateur === 'egal') return [code, autre];
  if (t.operateur === 'different') return [autre, code];
  return undefined;
}

function parcourir(noeud: unknown, langue: string | undefined, codes: string[]): void {
  if (Array.isArray(noeud)) {
    for (const enfant of noeud) parcourir(enfant, langue, codes);
    return;
  }
  if (noeud === null || typeof noeud !== 'object') return;
  const objet = noeud as Objet;
  if (objet.type === 'element' && GENRES_TEXTE.has(objet.genre as string) && objet.contenu) objet.contenu = espacerValeur(objet.contenu as Valeur, langue);
  if (objet.type === 'message' && objet.texte) objet.texte = espacerValeur(objet.texte as Valeur, langue);
  const branches = 'alors' in objet && 'sinon' in objet ? languesDesBranches(objet.test, codes) : undefined;
  for (const [cle, enfant] of Object.entries(objet)) {
    if (cle === 'serveurs' || cle === 'contenu' || (cle === 'texte' && objet.type === 'message')) continue;
    if (branches && cle === 'alors') parcourir(enfant, branches[0], codes);
    else if (branches && cle === 'sinon') parcourir(enfant, branches[1], codes);
    else parcourir(enfant, langue, codes);
  }
}

/** Pose les espaces insécables dans les textes affichés de l'application, là où ils sont en français. */
export function espacerLesTextes(application: object, langueDeBase: string, codes: string[]): void {
  parcourir(application, langueDeBase, codes);
}

/** Une copie de l'application où l'espace fine des textes affichés est une espace insécable ordinaire. */
export function sansEspaceFine<T extends object>(application: T): T {
  const elargir = (v: unknown): unknown => {
    if (typeof v === 'string') return v.replaceAll(FINE, INSECABLE);
    if (Array.isArray(v)) return v.map(elargir);
    if (v === null || typeof v !== 'object') return v;
    // Seul le texte écrit change : une valeur lue ou comparée dans une partie reste telle quelle.
    const o = v as Objet;
    return { ...o, ...(typeof o.texte === 'string' ? { texte: elargir(o.texte) } : {}), ...(o.parties ? { parties: elargir(o.parties) } : {}), ...(o.versions ? { versions: elargir(o.versions) } : {}) };
  };
  // Un objet que deux endroits partagent reste partagé dans la copie : le dessin reconnaît une condition à son objet.
  const faites = new Map<object, unknown>();
  const copier = (n: unknown): unknown => {
    if (n === null || typeof n !== 'object' || n instanceof Map || n instanceof Set) return n;
    const deja = faites.get(n);
    if (deja) return deja;
    if (Array.isArray(n)) { const l: unknown[] = []; faites.set(n, l); for (const x of n) l.push(copier(x)); return l; }
    const o: Objet = {};
    faites.set(n, o);
    for (const [cle, v] of Object.entries(n)) o[cle] = copier(v);
    if (o.type === 'element' && GENRES_TEXTE.has(o.genre as string) && o.contenu) o.contenu = elargir(o.contenu);
    if (o.type === 'message' && o.texte) o.texte = elargir(o.texte);
    return o;
  };
  return copier(application) as T;
}
