/**
 * Les mots que les éditeurs colorient. Le lexer ne connaît qu'une soixantaine de mots : les autres (« route »,
 * « optimiser », « tout le monde »…) sont lus par le parser à leur place, et restent ailleurs des noms libres. Une
 * grammaire d'éditeur ne suit pas le parser ; elle reçoit donc ici, tirés de la table, les mots avec la place où ils sont
 * sûrement du langage : en tête de ligne, en groupe de plusieurs mots, ou après « avec ».
 */
import { VOCABULAIRE } from './table.js';

/** Des mots en tête de ligne que le parser lit sans entrée dans la table (robots, simulation, essais de page, tâches). */
const TETES_HORS_TABLE = [
  'bord', 'cliquer', 'client', 'codeur', 'couper', 'echoue', 'espace', 'gras', 'indexation', 'lever', 'logo', 'moteur', 'point',
  'recommencer', 'reussi', 'robot', 'roue', 'simulation', 'simuler', 'sol', 'suppression', 'tache',
];

/** Des tournures que la table range mot à mot (sans leurs mots de liaison, comme elle). */
const TOURNURES_HORS_TABLE = ['tout monde', 'parler agent', 'demander ia', 'sinon serveur', 'lever main', 'suppression compte', 'aller en bas', 'centrale inertielle', 'ses membres'];

const liaisons = new Set(VOCABULAIRE.filter((e) => e.categorie === 'liaison').map((e) => e.mot));
const formes = VOCABULAIRE.filter((e) => e.categorie !== 'liaison').flatMap((e) => [e.mot, ...e.variantes].map((mot) => ({ mot, entree: e })));
const uniques = (mots: Iterable<string>): string[] => [...new Set(mots)].sort();
const utiles = (mot: string) => mot.split(/[ -]+/).filter((m) => /^[\p{L}][\p{L}0-9_]*$/u.test(m));

/**
 * Les mots qui commencent une ligne : chaque mot de la table, et le premier mot de chaque tournure. Seuls, les mots de
 * liaison (« le », « a ») et les valeurs de style (« bleu ») n'y sont pas.
 */
export const MOTS_EN_TETE: readonly string[] = uniques([
  ...formes.filter(({ entree }) => entree.categorie !== 'valeurStyle').map(({ mot }) => utiles(mot)[0]).filter((m): m is string => m !== undefined && !liaisons.has(m)),
  ...TETES_HORS_TABLE,
]);

/** Les tournures de plusieurs mots (« tout monde », « emploi temps ») : sans leurs mots de liaison, comme dans la table. */
export const TOURNURES: readonly string[] = uniques([
  ...formes.map(({ mot }) => utiles(mot).filter((m) => !liaisons.has(m))).filter((m) => m.length > 1).map((m) => m.join(' ')),
  ...TOURNURES_HORS_TABLE,
]);

/** Ce qui suit « avec » ou « et » : une option de style (« couleur »), puis parfois sa valeur (« rouge »). « avec nom et photo » donne des champs. */
export const OPTIONS: readonly string[] = uniques(formes.filter(({ mot, entree }) => entree.categorie === 'style' && entree.contextes.includes('option') && !mot.includes(' ')).map(({ mot }) => mot));
export const VALEURS_DE_STYLE: readonly string[] = uniques(formes.filter(({ mot, entree }) => entree.contextes.includes('valeurStyle') && !mot.includes(' ')).map(({ mot }) => mot));

/** Au milieu d'une phrase, entre deux mots : « gerant peut modifier », « fonction prix(a) rend nombre », « du 3 au 5 depuis "x" ». */
export const MOTS_AU_MILIEU: readonly string[] = ['depuis', 'entre', 'parmi', 'pendant', 'peut', 'peuvent', 'rend', 'toutes', 'tous'];
/** Les actions permises : « gerant peut lire et modifier ». */
export const ACTIONS_PERMISES: readonly string[] = ['creer', 'lire', 'modifier', 'supprimer', 'utiliser'];
/** Les unités, seulement après un nombre : « toutes les 10 secondes ». */
export const UNITES: readonly string[] = [
  'metres', 'metre', 'centimetres', 'centimetre', 'millimetres', 'millimetre', 'kilometres', 'kilometre', 'grammes', 'gramme', 'kilogrammes', 'kilogramme',
  'millisecondes', 'milliseconde', 'secondes', 'seconde', 'minutes', 'minute', 'heures', 'heure', 'jours', 'jour', 'semaines', 'semaine', 'mois', 'ans', 'an',
  'degres', 'degre', 'radians', 'radian', 'kilohertz', 'hertz', 'volts', 'volt', 'newtons', 'newton', 'fois', 'octets', 'ko', 'mo', 'go', 'pixels', 'euros', 'euro', 'centimes', 'etapes', 'etape',
].sort();
