/**
 * Types simples des valeurs Humalis, déduits des valeurs initiales.
 * « inconnu » veut dire que l'analyse ne sait pas : elle ne refuse rien
 * dans ce cas, elle ne signale que ce qu'elle sait.
 */
import type { Expression } from '../parser/ast.js';
import { type Dimension, decrireDimension, memesDimensions } from './unites.js';

export type TypeValeur =
  /** `date` : un champ « date » ; « instant » s'il vient d'une source (un jour ou un instant, dans un fuseau quelconque). */
  | { genre: 'texte'; date?: true | 'instant' }
  | { genre: 'decimal' }
  | { genre: 'octets' }
  | { genre: 'elementXml' }
  | { genre: 'image' }
  /** « symbole x », « lire formule "x^2 + 1" » : une formule mathématique exacte. */
  | { genre: 'formule' }
  /** `entier` : « nombre entier » (un nombre sans virgule, connu à la compilation ou vérifié à l'exécution). */
  | { genre: 'nombre'; entier?: true; bornes?: { min: number; max: number }; unite?: Dimension }
  | { genre: 'booleen' }
  /** « canal » : des valeurs passent d'une tâche à l'autre ; `de` est la sorte de ce qu'on y envoie. */
  | { genre: 'canal'; de: TypeValeur }
  /** « lancer tache f(x) dans t » : la tâche, qu'on attend ou qu'on arrête. */
  | { genre: 'tache' }
  /** `ensemble` : « ensemble vide », « ensemble de [1, 2] » ; une liste où chaque valeur n'est qu'une fois. */
  | { genre: 'liste'; de: TypeValeur; ensemble?: true }
  /** « suite de nombres » : des valeurs produites une à une, à la demande (« produire n », « lignes du fichier »). */
  | { genre: 'suite'; de: TypeValeur }
  /** « lire tableau "ventes.csv" » : un tableau de données ; `de` est la fiche d'une ligne (ses colonnes). */
  | { genre: 'tableau'; de: TypeValeur; croise?: true }
  /** Une sorte libre d'une fonction : « (liste de quelque chose) rend la meme chose ». Va avec tout. */
  | { genre: 'sorte'; nom: string }
  /** Un enregistrement d'une donnée du serveur (« produit »). */
  | { genre: 'donnee'; nom: string }
  /** Une fiche écrite dans le programme (« fiche avec nom "Livre" et prix 12 »), avec le type de chaque champ. */
  /**
   * `recursif` : un renvoi au type déclaré `modele` depuis l'un de ses champs (« enfants : liste de noeuds ») ; ses
   * champs sont ceux du type déclaré, lus par son nom (aucune boucle dans les objets).
   */
  | {
      genre: 'fiche';
      /** `rien` : le champ peut manquer (« plan.objectif » d'un modèle impossible), donc se comparer à « rien ». */
      champs: { nom: string; type: TypeValeur; date?: true; rien?: true }[];
      fichier?: string;
      modele?: string;
      recursif?: true;
      /**
       * Un type à plusieurs formes : chacune avec ses champs ; `champs` les réunit tous, plus « forme » (le nom de la
       * forme de la valeur). `forme` : la forme connue de cette valeur (« cercle avec … », ou dans « cas cercle »).
       */
      formes?: { nom: string; champs: { nom: string; type: TypeValeur; date?: true }[] }[];
      forme?: string;
      /** Le type caché d'un rôle (« affichable ») : une forme par type qui le respecte (src/analyse/roles-langage.ts). */
      role?: true;
      /** Un type générique (« type boite de quelque chose : ») : le nom de ses sortes, dans l'ordre. */
      sortes?: string[];
      /** Ce que reçoit chaque sorte (« boite de nombres » : [nombre]) ; pour le type générique lui-même, ses sortes. */
      arguments?: TypeValeur[];
      /** Une fiche cachée dont les champs se lisent par position. */
      tuple?: true;
    }
  /**
   * Une fonction passée comme valeur : « double », « (n donne n * 2) ». `parametres` absent : on ne sait pas
   * combien de valeurs elle reçoit (« avec f (fonction) »).
   */
  | { genre: 'fonction'; parametres?: TypeValeur[]; retour: TypeValeur }
  /**
   * `probable` : ce qu'un composant reçoit, d'après les pages qui le placent. Il met en forme un nombre et retrouve les champs
   * d'une liste ; il ne refuse jamais rien, car un composant reçoit ce qu'on lui donne.
   */
  | { genre: 'inconnu'; probable?: TypeValeur };

export const DECIMAL: TypeValeur = { genre: 'decimal' };
export const FORMULE: TypeValeur = { genre: 'formule' };
export const OCTETS: TypeValeur = { genre: 'octets' };
export const TEXTE: TypeValeur = { genre: 'texte' };
export const NOMBRE: TypeValeur = { genre: 'nombre' };
export const BOOLEEN: TypeValeur = { genre: 'booleen' };
export const INCONNU: TypeValeur = { genre: 'inconnu' };

export const estTuple = (type: TypeValeur): type is Extract<TypeValeur, { genre: 'fiche' }> & { tuple: true } =>
  type.genre === 'fiche' && type.tuple === true;

/** La position écrite d'un champ, ou zéro si elle n'est pas utilisable. */
export function positionTuple(expression: Expression, taille: number): number {
  const position = expression.type === 'Nombre' ? expression.valeur : 0;
  return Number.isInteger(position) && position >= 1 && position <= taille ? position : 0;
}

export const typeTuple = (elements: TypeValeur[]): TypeValeur => ({
  genre: 'fiche', tuple: true, champs: elements.map((type, i) => ({ nom: `element_${i + 1}`, type })),
});

export const listeDe = (de: TypeValeur): TypeValeur => ({ genre: 'liste', de });

/** Une matrice : une liste de lignes, chacune une liste de nombres. */
export const MATRICE: TypeValeur = listeDe(listeDe(NOMBRE));

/** Ce qui peut être une matrice : une liste de listes de nombres, ou une liste dont les éléments ne sont pas encore connus. */
export function estMatrice(type: TypeValeur): boolean {
  if (type.genre !== 'liste') return false;
  if (type.de.genre === 'inconnu') return true;
  return type.de.genre === 'liste' && (type.de.de.genre === 'inconnu' || type.de.de.genre === 'nombre');
}

/** Une matrice sûre : une liste de listes (de nombres, ou pas encore connus). */
export const estMatriceConnue = (type: TypeValeur): boolean => estMatrice(type) && type.genre === 'liste' && type.de.genre === 'liste';

/** « un texte », « un nombre »… pour les messages d'erreur. */
export function decrireType(type: TypeValeur): string {
  switch (type.genre) {
    case 'suite':
      if (type.de.genre === 'decimal') return 'une suite de décimaux exacts';
      if (type.de.genre === 'octets') return 'une suite d’octets';
      return `une suite de ${decrireType(type.de).replace(/^une? /, '')}s`;
    case 'tableau':
      return 'un tableau de données';
    case 'decimal':
      return 'un décimal exact';
    case 'octets':
      return 'des octets';
    case 'elementXml':
      return 'un élément XML';
    case 'image':
      return 'une image';
    case 'formule':
      return 'une formule';
    case 'texte':
      return 'un texte';
    case 'nombre':
      if (type.unite) return decrireDimension(type.unite);
      return type.entier ? 'un nombre entier' : 'un nombre';
    case 'sorte':
      return `une valeur de n'importe quelle sorte (${type.nom})`;
    case 'booleen':
      return 'un booléen (vrai ou faux)';
    case 'canal':
      return 'un canal';
    case 'tache':
      return 'une tâche';
    case 'liste':
      return type.ensemble ? 'un ensemble' : 'une liste';
    case 'donnee':
      return `une donnée « ${type.nom} »`;
    case 'fiche':
      return type.tuple ? `un tuple de ${type.champs.length} éléments` : type.modele ? `un « ${nomDuModele(type)} »` : 'une fiche';
    case 'fonction':
      return 'une fonction';
    case 'inconnu':
      return 'une valeur de type inconnu';
  }
}

/** « une liste de textes » : pour dire ce que contient une liste. */
export function decrireListe(type: TypeValeur): string {
  if (type.genre !== 'liste') return decrireType(type);
  const pluriels: Record<string, string> = {
    texte: 'textes',
    nombre: 'nombres',
    booleen: 'booléens',
    liste: 'listes',
    donnee: 'données',
    fiche: 'fiches',
    fonction: 'fonctions',
    image: 'images',
    formule: 'formules',
  };
  const contenu = pluriels[type.de.genre];
  return contenu ? `une liste de ${contenu}` : 'une liste';
}

export const estConnu = (type: TypeValeur) => type.genre !== 'inconnu';

/** Le type, ou celui qu'il a probablement (voir `probable`). */
export const leProbable = (type: TypeValeur): TypeValeur => (type.genre === 'inconnu' ? (type.probable ?? type) : type);

/** Un type probable : un décimal et des octets se lisent autrement selon d'où ils viennent, on n'en dit rien. */
export const probablement = (type: TypeValeur | undefined): TypeValeur =>
  type === undefined || type.genre === 'decimal' || type.genre === 'octets' ? { genre: 'inconnu' } : type.genre === 'inconnu' ? type : { genre: 'inconnu', probable: type };

/** Deux types qui peuvent se remplacer : un type inconnu va avec tout. */
export function compatibles(a: TypeValeur, b: TypeValeur): boolean {
  if (!estConnu(a) || !estConnu(b)) return true;
  if (a.genre === 'sorte' || b.genre === 'sorte') return true;
  if (a.genre === 'liste' && b.genre === 'liste') return compatibles(a.de, b.de);
  if (a.genre === 'suite' && b.genre === 'suite') return compatibles(a.de, b.de);
  // Deux tableaux vont ensemble si leurs lignes ont les mêmes colonnes (le type déclaré n'a pas à être nommé).
  if (a.genre === 'tableau' && b.genre === 'tableau') return !estConnu(a.de) || !estConnu(b.de) || compatiblesLignes(a.de, b.de);
  // Deux mesures d'unités différentes : des mètres ne remplacent pas des secondes.
  if (a.genre === 'nombre' && b.genre === 'nombre' && a.unite && b.unite) return memesDimensions(a.unite, b.unite);
  if (a.genre === 'donnee' && b.genre === 'donnee') return a.nom === b.nom;
  if (a.genre === 'fonction' && b.genre === 'fonction') return !a.parametres || !b.parametres || a.parametres.length === b.parametres.length;
  // Deux fiches vont ensemble si elles ont les mêmes champs, de types qui vont ensemble ; deux valeurs du même type
  // déclaré vont ensemble (un renvoi à soi-même n'a pas ses champs).
  if (a.genre === 'fiche' && b.genre === 'fiche') {
    if (a.tuple !== b.tuple) return false;
    // Deux valeurs d'un même type déclaré ; pour un type générique, chaque sorte reçue doit aller avec l'autre.
    if (a.modele !== undefined && a.modele === b.modele) return !a.arguments || !b.arguments || a.arguments.every((x, i) => !b.arguments![i] || compatibles(x, b.arguments![i]!));
    if (a.recursif || b.recursif) return true;
    return (
      a.champs.length === b.champs.length &&
      a.champs.every((c) => {
        const autre = b.champs.find((d) => d.nom === c.nom);
        return autre !== undefined && compatibles(c.type, autre.type);
      })
    );
  }
  return a.genre === b.genre;
}

/** Deux lignes de tableau : les mêmes colonnes, de types qui vont ensemble, quel que soit le nom du type. */
function compatiblesLignes(a: TypeValeur, b: TypeValeur): boolean {
  if (a.genre !== 'fiche' || b.genre !== 'fiche') return compatibles(a, b);
  return a.champs.length === b.champs.length && a.champs.every((c) => {
    const autre = b.champs.find((d) => d.nom === c.nom);
    return autre !== undefined && compatibles(c.type, autre.type);
  });
}

export const NOMBRE_ENTIER: TypeValeur = { genre: 'nombre', entier: true };
export const ensembleDe = (de: TypeValeur): TypeValeur => ({ genre: 'liste', de, ensemble: true });

/** Les sortes libres d'un type attendu, liées à ce qui est reçu : « liste de quelque chose » et une liste de textes. */
export function lierSortes(attendu: TypeValeur, recu: TypeValeur, liens: Map<string, TypeValeur>): void {
  if (!estConnu(recu)) return;
  if (attendu.genre === 'sorte') {
    if (!liens.has(attendu.nom)) liens.set(attendu.nom, recu);
    return;
  }
  if ((attendu.genre === 'liste' && recu.genre === 'liste') || (attendu.genre === 'suite' && recu.genre === 'suite')) lierSortes(attendu.de, recu.de, liens);
  // « boite de quelque chose » et une boite de nombres.
  if (attendu.genre === 'fiche' && recu.genre === 'fiche' && attendu.modele !== undefined && attendu.modele === recu.modele && attendu.arguments && recu.arguments) {
    attendu.arguments.forEach((argument, i) => recu.arguments![i] && lierSortes(argument, recu.arguments![i]!, liens));
  }
  if (estTuple(attendu) && estTuple(recu) && attendu.champs.length === recu.champs.length) {
    attendu.champs.forEach((champ, i) => lierSortes(champ.type, recu.champs[i].type, liens));
  }
}

/** Un type où chaque sorte libre est remplacée par ce qu'elle a reçu (sinon : inconnu). */
export function avecSortes(type: TypeValeur, liens: Map<string, TypeValeur>): TypeValeur {
  if (type.genre === 'sorte') return liens.get(type.nom) ?? { genre: 'inconnu' };
  if (type.genre === 'liste' || type.genre === 'suite') return { ...type, de: avecSortes(type.de, liens) };
  if (estTuple(type)) return typeTuple(type.champs.map((champ) => avecSortes(champ.type, liens)));
  // Un type générique : ses champs, ses formes et ses sortes, avec ce qu'elles ont reçu.
  if (type.genre === 'fiche' && type.arguments) {
    return {
      ...type,
      champs: type.champs.map((champ) => ({ ...champ, type: avecSortes(champ.type, liens) })),
      ...(type.formes ? { formes: type.formes.map((forme) => ({ ...forme, champs: forme.champs.map((champ) => ({ ...champ, type: avecSortes(champ.type, liens) })) })) } : {}),
      arguments: type.arguments.map((argument) => avecSortes(argument, liens)),
    };
  }
  return type;
}

/** « boite de nombres » : le nom d'un type générique avec ce que ses sortes ont reçu, pour les messages. */
export function nomDuModele(type: Extract<TypeValeur, { genre: 'fiche' }>): string {
  if (!type.arguments?.length || type.arguments.every((x) => x.genre === 'sorte' || x.genre === 'inconnu')) return type.modele ?? 'fiche';
  const nomDe = (t: TypeValeur): string => {
    if (t.genre === 'nombre') return 'nombres';
    if (t.genre === 'texte') return 'textes';
    if (t.genre === 'booleen') return 'booleens';
    if (t.genre === 'liste') return `listes de ${nomDe(t.de)}`;
    if (t.genre === 'fiche' && t.modele) return `${nomDuModele(t)}s`;
    if (t.genre === 'sorte') return t.nom;
    return 'valeurs';
  };
  return `${type.modele} de ${type.arguments.map(nomDe).join(' et ')}`;
}
