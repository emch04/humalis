/**
 * Génère syntaxes/humalis.tmLanguage.json à partir des listes de
 * src/lexer/motsCles.ts (les mots du lexer) et de
 * src/vocabulaire/coloration.ts (tous les autres, avec leur place). La
 * grammaire n'est jamais écrite à la main : un mot ajouté au vocabulaire
 * est colorié sans autre travail (tests/couverture-grammaire.test.ts).
 *
 * Lancer : npm run grammaire (fait aussi par `npm test` et `npm run build`).
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as motsCles from '../../../src/lexer/motsCles.js';
import { ACTIONS_PERMISES, MOTS_AU_MILIEU, MOTS_EN_TETE, OPTIONS, TOURNURES as TOURNURES_DE_LA_TABLE, UNITES, VALEURS_DE_STYLE } from '../../../src/vocabulaire/coloration.js';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const sortie = join(racine, 'syntaxes', 'humalis.tmLanguage.json');

const CONSTANTES = new Set(['vrai', 'faux']);

/**
 * Séparation réservés / contextuels. Si motsCles.ts n'a pas encore
 * MOTS_RESERVES, tous les mots-clés sont colorés comme réservés.
 */
const tous: Set<string> = motsCles.MOTS_CLES;
const reserves: Set<string> | null =
  (motsCles as Record<string, unknown>).MOTS_RESERVES instanceof Set
    ? ((motsCles as Record<string, unknown>).MOTS_RESERVES as Set<string>)
    : null;
if (!reserves) {
  console.warn(
    'MOTS_RESERVES absent de motsCles.ts : tous les mots-clés sont colorés en keyword.control.humalis.',
  );
}

const motsReserves = [...tous].filter(
  (m) => !CONSTANTES.has(m) && (reserves === null || reserves.has(m)),
);
const motsContextuels = [...tous].filter(
  (m) => !CONSTANTES.has(m) && reserves !== null && !reserves.has(m),
);
const constantes = [...tous].filter((m) => CONSTANTES.has(m));

/**
 * Accords que le lexer ramène à la forme canonique (« égale » → « egal ») :
 * lus dans VARIANTES de motsCles.ts, la seule liste qui fait foi.
 */
const ACCORDS: Record<string, string[]> = {};
for (const [accord, canonique] of motsCles.VARIANTES) {
  (ACCORDS[canonique] ??= []).push(accord);
}

/** Chaque voyelle accepte ses formes accentuées : le lexer ignore les accents. */
const CLASSES: Record<string, string> = {
  a: '[aàâä]',
  e: '[eéèêë]',
  i: '[iîï]',
  o: '[oôö]',
  u: '[uùûü]',
  c: '[cç]',
};

function motversRegex(mot: string): string {
  return [...mot].map((lettre) => CLASSES[lettre] ?? lettre).join('');
}

function alternatives(mots: string[]): string {
  const formes = new Set<string>();
  for (const mot of mots) {
    formes.add(mot);
    for (const accord of ACCORDS[mot] ?? []) formes.add(accord);
  }
  return [...formes]
    .sort((a, b) => b.length - a.length || a.localeCompare(b))
    .map(motversRegex)
    .join('|');
}

function motEntier(mots: string[]): string {
  return `(?<![\\p{L}0-9_])(?i:${alternatives(mots)})(?![\\p{L}0-9_])`;
}

/** Une suite de mots séparés par des espaces, avec leurs accents ; « _ » : un mot facultatif (« le », « de »…). */
const suite = (...mots: string[]) => mots.map(motversRegex).join('[ ]+');

/**
 * Les tournures que le parser lit par leur texte (ni mots-clés, ni réservées :
 * ailleurs, ces mots restent des noms libres). Seule la tournure entière est coloriée.
 */
const TOURNURES: string[] = [
  // Le serveur et le bloc site, en tête de ligne.
  `(?<=^[ ]*)${suite('erreurs', 'pendant')}`,
  `(?<=^[ ]*)${suite('connexion', 'google')}`,
  `(?<=^[ ]*)${motversRegex('emails')}(?=[ ]*(?:#.*)?$)`,
  `(?<=^[ ]*)${motversRegex('invitations')}(?=[ ]+${motversRegex('vers')}\\b)`,
  `(?<=^[ ]*)${suite('mot', 'de', 'passe', 'oublie')}`,
  // Après le type d'un champ.
  `(?<=[ ])${suite('au', 'depart')}`,
  `(?<=[ ])${suite('du', 'site')}(?=[ ]*(?:${suite('non', 'vide')}[ ]*)?(?:#.*)?$)`,
  `(?<=[ ])${suite('non', 'vide')}(?=[ ]*(?:#.*)?$)`,
  `(?<=[ ])${suite('calcule')}(?=[ ]+(?:${motversRegex('nombre')}|${motversRegex('somme')})\\b)`,
  // « nombre au plus 50 », « de 60 au plus » (en fin de ligne), « au plus 5 millisecondes » (une tâche).
  `(?<=[ ])${suite('au', 'plus')}(?=[ ]|[ ]*(?:#.*)?$)`,
  // Une règle de route.
  `(?<=[ ])${suite('par', 'identifiant')}`,
  `(?<=${motversRegex('peut')}[ ]${motversRegex('lire')}[ ])${motversRegex('comptes')}`,
  `(?<=${motversRegex('peut')}[ ]${motversRegex('supprimer')}[ ])${motversRegex('comptes')}`,
  `(?<=[ ])${suite('cree')}(?=[ ]*:)`,
  `(?<=[ ])${suite('modifie')}(?=[ ]*:)`,
  `(?<=[ ])${suite('modifiee')}(?=[ ]*:)`,
  // Sous « quand … est cree : ».
  `(?<=^[ ]*${motversRegex('envoyer')}[ ])${motversRegex('email')}`,
  `(?<=[ ])${suite('aux', 'admins')}`,
  `(?<=[ ])${motversRegex('sujet')}(?=[ ]+")`,
  // Les phrases des pages.
  `(?<=^[ ]*)${motversRegex('inviter')}(?=[ ]+[^(=])`,
  `(?<=[ ])${suite('comme', 'admin')}`,
  `(?<=^[ ]*)${suite('demander', 'un', 'lien', 'de', 'mot', 'de', 'passe')}`,
  `(?<=^[ ]*)${suite('choisir', 'le', 'mot', 'de', 'passe')}`,
];

/** Entre deux mots d'une tournure : des espaces, et les mots de liaison que le parser saute (« tout le monde », « emploi du temps »). */
const ENTRE = "[ ]+(?:(?:[cdjlmnst]['’][ ]*)|(?:l(?:[aà]|es?)|une?|d(?:u|es?)|aux?|[aà]|se)[ ]+)*";

/**
 * Une liste de mots en une expression courte : les débuts communs ne sont écrits qu'une fois (« se(?:ction|quence) »).
 * Avec presque mille mots, l'expression reste lisible d'un trait par le moteur, et le plus long l'emporte.
 */
function arbre(mots: readonly string[]): string {
  interface Noeud { fin: boolean; suite: Map<string, Noeud> }
  const neuf = (): Noeud => ({ fin: false, suite: new Map() });
  const tete = neuf();
  for (const mot of mots) {
    let n = tete;
    for (const lettre of mot) { if (!n.suite.has(lettre)) n.suite.set(lettre, neuf()); n = n.suite.get(lettre)!; }
    n.fin = true;
  }
  const ecrire = (n: Noeud): string => {
    const branches = [...n.suite].map(([lettre, s]) => (lettre === ' ' ? ENTRE : (CLASSES[lettre] ?? lettre)) + ecrire(s));
    if (branches.length === 0) return '';
    // Un mot qui finit ici et continue ailleurs (« plan », « planifier ») : il doit finir pour de bon, ou continuer.
    if (n.fin) return `(?:${branches.join('|')})?`;
    return branches.length === 1 ? branches[0]! : `(?:${branches.join('|')})`;
  };
  return ecrire(tete);
}
/** Un mot de liaison peut ouvrir la phrase : « a chaque image », « se souvient des conversations », « au plus 6 etapes ». */
const LIAISON = "(?:(?:aux?|[aà]|en|se|les?|la)[ ]+){0,2}";
const FIN_DE_MOT = '(?![\\p{L}0-9_])';
/** Un nom qu'on règle, appelle ou déclare n'est pas un mot du langage : « couleur = 3 », « plan.ouvrir », « prix : nombre ». */
const PAS_UN_NOM = `(?![ ]*(?:[=(.\\[]|[+\\-]=|:[ ]*[^ #\\n]))`;

/** Un composant de l'auteur, avec sa majuscule : « Fiche avec nom "Livre" ». */
const PAS_UN_COMPOSANT = `(?!\\p{Lu}[\\p{L}0-9_]*[ ]*(?:$|[ ]avec\\b))`;

const grammaire = {
  $schema:
    'https://raw.githubusercontent.com/martinring/tmlanguage/master/tmlanguage.json',
  name: 'Humalis',
  scopeName: 'source.humalis',
  patterns: [
    { include: '#blocCode' },
    { include: '#blocStyle' },
    { include: '#commentaire' },
    { include: '#chaine' },
    { include: '#constante' },
    { include: '#tournures' },
    { include: '#tetes' },
    { include: '#options' },
    { include: '#reserve' },
    { include: '#contextuel' },
    { include: '#milieu' },
    { include: '#nombre' },
    { include: '#ponctuation' },
  ],
  repository: {
    blocCode: {
      // « code humalis : », « code : », et « code humalis avec animation frappe au defilement : ».
      begin: '^([ ]*)(code)(?:[ ]+(?!avec\\b)[\\p{L}][\\p{L}0-9_]*)?(?:[ ]+avec[ ]+animation[ ]+frappe(?:[ ]+au[ ]+d[eé]filement)?)?[ ]*(:)[ ]*$',
      beginCaptures: {
        '2': { name: 'support.function.humalis' },
        '3': { name: 'punctuation.separator.humalis' },
      },
      end: '^(?!\\1[ ]+|[ ]*$)',
      contentName: 'string.unquoted.humalis',
    },
    // « style : » en haut du fichier : les lignes indentées sont du CSS,
    // recopié tel quel par le compilateur.
    blocStyle: {
      begin: '^(style)\\s*(:)\\s*$',
      beginCaptures: {
        '1': { name: 'support.function.humalis' },
        '2': { name: 'punctuation.separator.humalis' },
      },
      end: '^(?=\\S)',
      contentName: 'source.css.embedded.humalis',
      patterns: [{ include: 'source.css' }],
    },
    tournures: {
      name: 'support.function.humalis',
      match: `(?<![\\p{L}0-9_])(?i:${TOURNURES.join('|')})(?![\\p{L}0-9_])`,
    },
    // En tête de ligne : une tournure entière (« planifier emploi du temps »), sinon son premier mot.
    tetes: {
      patterns: [
        { match: `^([ ]*)((?i:${LIAISON}${arbre(TOURNURES_DE_LA_TABLE)}))${FIN_DE_MOT}${PAS_UN_NOM}`, captures: { '2': { name: 'support.function.humalis' } } },
        // Les mots réservés (« si », « page ») gardent leur couleur.
        { match: `^([ ]*)${PAS_UN_COMPOSANT}(?!(?i:${alternatives([...motsReserves, ...constantes])})${FIN_DE_MOT})((?i:${LIAISON}${arbre(MOTS_EN_TETE)}))${FIN_DE_MOT}${PAS_UN_NOM}`, captures: { '2': { name: 'support.function.humalis' } } },
        // Ailleurs dans la ligne, une tournure de plusieurs mots ne peut pas être un nom : un nom tient en un mot.
        { match: `(?<![\\p{L}0-9_.])(?i:${arbre(TOURNURES_DE_LA_TABLE)})${FIN_DE_MOT}`, name: 'support.function.humalis' },
      ],
    },
    // « avec couleur rouge et taille grande » : l'option, et sa valeur quand elle est du langage.
    options: {
      match: `(?<![\\p{L}0-9_])((?i:avec|et))[ ]+((?i:${arbre(OPTIONS)}))${FIN_DE_MOT}(?![ ]*(?:[.(+\\-*/]|(?i:est|sont)\\b))(?:[ ]+((?i:${arbre(VALEURS_DE_STYLE)}))${FIN_DE_MOT})?`,
      captures: { '1': { name: 'keyword.control.humalis' }, '2': { name: 'support.function.humalis' }, '3': { name: 'support.constant.property-value.humalis' } },
    },
    milieu: {
      patterns: [
        // « gerant peut lire et modifier » : le droit, puis chaque action.
        { match: `(?<=[ ])((?i:${arbre(['peut', 'peuvent'])}))[ ]+((?i:${arbre(ACTIONS_PERMISES)}))(?:[ ]+(et|ou)[ ]+((?i:${arbre(ACTIONS_PERMISES)})))?${FIN_DE_MOT}`, captures: { '1': { name: 'support.function.humalis' }, '2': { name: 'support.function.humalis' }, '3': { name: 'keyword.control.humalis' }, '4': { name: 'support.function.humalis' } } },
        // Un mot entre deux autres : « variable depuis = 3 » est un nom, « lire a depuis b » non.
        { match: `(?<=[\\p{L}0-9_)"\\]][ ])(?i:${arbre(MOTS_AU_MILIEU)})(?=[ ]+["\\[\\p{L}0-9{(])`, name: 'support.function.humalis' },
        { match: `(?<![\\p{L}0-9_])([0-9]+(?:,[0-9]+)?)[ ]+((?i:${arbre(UNITES)}))${FIN_DE_MOT}`, captures: { '1': { name: 'constant.numeric.humalis' }, '2': { name: 'keyword.other.unit.humalis' } } },
      ],
    },
    commentaire: {
      name: 'comment.line.number-sign.humalis',
      match: '#.*$',
    },
    chaine: {
      name: 'string.quoted.double.humalis',
      begin: '"',
      end: '"|$',
      beginCaptures: { '0': { name: 'punctuation.definition.string.begin.humalis' } },
      endCaptures: { '0': { name: 'punctuation.definition.string.end.humalis' } },
      patterns: [
        { match: '\\\\\\\\' },
        { name: 'constant.character.escape.humalis', match: '\\\\"' },
        // `titre "Bonjour"` : le code d'une phrase, guillemets compris (il ne ferme pas la chaîne).
        { name: 'markup.inline.raw.humalis', match: '`[^`]+`' },
        {
          match: '(\\{)([^}"]*)(\\})',
          captures: {
            '1': { name: 'punctuation.section.interpolation.begin.humalis' },
            '2': { name: 'variable.other.humalis' },
            '3': { name: 'punctuation.section.interpolation.end.humalis' },
          },
        },
      ],
    },
    constante: {
      name: 'constant.language.humalis',
      match: motEntier(constantes),
    },
    reserve: {
      name: 'keyword.control.humalis',
      match: motEntier(motsReserves),
    },
    contextuel: {
      name: 'support.function.humalis',
      match: motsContextuels.length > 0 ? motEntier(motsContextuels) : '(?!)',
    },
    nombre: {
      name: 'constant.numeric.humalis',
      match: '(?<![\\p{L}0-9_])[0-9]+(?![\\p{L}0-9_])',
    },
    ponctuation: {
      patterns: [
        { name: 'punctuation.separator.humalis', match: ':' },
        { name: 'punctuation.separator.comma.humalis', match: ',' },
        { name: 'keyword.operator.assignment.humalis', match: '=' },
        { name: 'punctuation.definition.array.humalis', match: '[\\[\\]]' },
      ],
    },
  },
};

mkdirSync(dirname(sortie), { recursive: true });
writeFileSync(sortie, JSON.stringify(grammaire, null, 2) + '\n');
console.log(
  `Grammaire générée : ${motsReserves.length} réservés, ${motsContextuels.length} contextuels, ${constantes.length} constantes.`,
);
