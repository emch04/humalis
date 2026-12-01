/**
 * Types simples des valeurs Humalis, déduits des valeurs initiales.
 * « inconnu » veut dire que l'analyse ne sait pas : elle ne refuse rien
 * dans ce cas, elle ne signale que ce qu'elle sait.
 */
import type { Expression } from '../parser/ast.js';
import { type Dimension, decrireDimension, memesDimensions } from './unites.js';

export type TypeValeur =
  | { genre: 'texte' }
  | { genre: 'decimal' }
  | { genre: 'octets' }
  /** `entier` : « nombre entier » (un nombre sans virgule, connu à la compilation ou vérifié à l'exécution). */
  | { genre: 'nombre'; entier?: true; bornes?: { min: number; max: number }; unite?: Dimension }
  | { genre: 'booleen' }
  /** « canal » : des valeurs passent d'une tâche à l'autre ; `de` est la sorte de ce qu'on y envoie. */
  | { genre: 'canal'; de: TypeValeur }
  /** « lancer tache f(x) dans t » : la tâche, qu'on attend ou qu'on arrête. */
  | { genre: 'tache' }
  /** `ensemble` : « ensemble vide », « ensemble de [1, 2] » ; une liste où chaque valeur n'est qu'une fois. */
  | { genre: 'liste'; de: TypeValeur; ensemble?: true }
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
      champs: { nom: string; type: TypeValeur; date?: true }[];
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
      /** Une fiche cachée dont les champs se lisent par position. */
      tuple?: true;
    }
  /**
   * Une fonction passée comme valeur : « double », « (n donne n * 2) ». `parametres` absent : on ne sait pas
   * combien de valeurs elle reçoit (« avec f (fonction) »).
   */
  | { genre: 'fonction'; parametres?: TypeValeur[]; retour: TypeValeur }
  | { genre: 'inconnu' };

export const DECIMAL: TypeValeur = { genre: 'decimal' };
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

/** Une matrice : une liste de lignes, chacune une liste de nombres (niveau 5). */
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
    case 'decimal':
      return 'un décimal exact';
    case 'octets':
      return 'des octets';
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
      return type.tuple ? `un tuple de ${type.champs.length} éléments` : type.modele ? `un « ${type.modele} »` : 'une fiche';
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
  };
  const contenu = pluriels[type.de.genre];
  return contenu ? `une liste de ${contenu}` : 'une liste';
}

export const estConnu = (type: TypeValeur) => type.genre !== 'inconnu';

/** Deux types qui peuvent se remplacer : un type inconnu va avec tout. */
export function compatibles(a: TypeValeur, b: TypeValeur): boolean {
  if (!estConnu(a) || !estConnu(b)) return true;
  if (a.genre === 'sorte' || b.genre === 'sorte') return true;
  if (a.genre === 'liste' && b.genre === 'liste') return compatibles(a.de, b.de);
  // Deux mesures d'unités différentes : des mètres ne remplacent pas des secondes.
  if (a.genre === 'nombre' && b.genre === 'nombre' && a.unite && b.unite) return memesDimensions(a.unite, b.unite);
  if (a.genre === 'donnee' && b.genre === 'donnee') return a.nom === b.nom;
  if (a.genre === 'fonction' && b.genre === 'fonction') return !a.parametres || !b.parametres || a.parametres.length === b.parametres.length;
  // Deux fiches vont ensemble si elles ont les mêmes champs, de types qui vont ensemble ; deux valeurs du même type
  // déclaré vont ensemble (un renvoi à soi-même n'a pas ses champs).
  if (a.genre === 'fiche' && b.genre === 'fiche') {
    if (a.tuple !== b.tuple) return false;
    if (a.modele !== undefined && a.modele === b.modele) return true;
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

export const NOMBRE_ENTIER: TypeValeur = { genre: 'nombre', entier: true };
export const ensembleDe = (de: TypeValeur): TypeValeur => ({ genre: 'liste', de, ensemble: true });

/** Les sortes libres d'un type attendu, liées à ce qui est reçu : « liste de quelque chose » et une liste de textes. */
export function lierSortes(attendu: TypeValeur, recu: TypeValeur, liens: Map<string, TypeValeur>): void {
  if (!estConnu(recu)) return;
  if (attendu.genre === 'sorte') {
    if (!liens.has(attendu.nom)) liens.set(attendu.nom, recu);
    return;
  }
  if (attendu.genre === 'liste' && recu.genre === 'liste') lierSortes(attendu.de, recu.de, liens);
  if (estTuple(attendu) && estTuple(recu) && attendu.champs.length === recu.champs.length) {
    attendu.champs.forEach((champ, i) => lierSortes(champ.type, recu.champs[i].type, liens));
  }
}

/** Un type où chaque sorte libre est remplacée par ce qu'elle a reçu (sinon : inconnu). */
export function avecSortes(type: TypeValeur, liens: Map<string, TypeValeur>): TypeValeur {
  if (type.genre === 'sorte') return liens.get(type.nom) ?? { genre: 'inconnu' };
  if (type.genre === 'liste') return { ...type, de: avecSortes(type.de, liens) };
  if (estTuple(type)) return typeTuple(type.champs.map((champ) => avecSortes(champ.type, liens)));
  return type;
}
