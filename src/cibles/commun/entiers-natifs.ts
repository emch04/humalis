/**
 * Le nombre entier natif de Kotlin et de C#, comme en Swift : « (nombre entier) » et « rend nombre entier » sont des
 * entiers de 64 bits (Long, long) dans le code produit. Celui qui appelle une fonction convertit ce qu'il lui passe
 * (un nombre écrit tel quel ; sinon vérifié : une virgule est une erreur qui nomme la fonction). Entre deux entiers,
 * « + », « - », « * », « quotient » et « reste » restent des entiers exacts ; « / » donne un nombre à virgule.
 *
 * Les valeurs du reste du programme restent souples (Any?, object?) : un Long y entre tel quel, et la bibliothèque
 * de chaque cible le lit exactement (affichage, égalité, comparaison, JSON).
 */
import type { TypeValeur } from '../../analyse/types.js';
import type { Application, FonctionRI, Valeur } from '../../ri/types.js';
import { listesChangeesSurPlace, nomsChanges } from '../../ri/actions.js';

/** Les fonctions écrites en haut du fichier, par nom : leurs paramètres et ce qu'elles rendent. */
export type FonctionsConnues = ReadonlyMap<string, FonctionRI>;

export const fonctionsConnues = (application: Pick<Application, 'fonctions'>): FonctionsConnues =>
  new Map(application.fonctions.map((f) => [f.nom, f]));

/** Ce qu'un paramètre « nombre entier » devient : un entier, un entier ou rien, une liste d'entiers. */
export type GenreEntier = 'entier' | 'entierOuRien' | 'listeEntiers';

export function genreEntier(type: TypeValeur, ouRien?: boolean): GenreEntier | undefined {
  if (type.genre === 'nombre' && type.entier) return ouRien ? 'entierOuRien' : 'entier';
  if (!ouRien && type.genre === 'liste' && !type.ensemble && type.de.genre === 'nombre' && type.de.entier) return 'listeEntiers';
  return undefined;
}

/** La fonction rend un entier natif dans sa signature (pas « ou rien », pas une suite ni une fonction qui attend). */
export const rendEntierNatif = (f: FonctionRI): boolean =>
  f.retour.genre === 'nombre' && f.retour.entier === true && !f.retourOuRien && !f.suite && !f.attend;

/** Ce que « rendre » convertit dans une fonction qui rend un nombre entier, même dans une signature souple. */
export const retourEntier = (f: FonctionRI): { ou: string; ouRien: boolean } | undefined =>
  f.retour.genre === 'nombre' && f.retour.entier === true && !f.suite
    ? { ou: `la fonction « ${f.nom} » (rend nombre entier)`, ouRien: f.retourOuRien === true }
    : undefined;

/**
 * Le genre natif de chaque paramètre dans la signature : un paramètre que la fonction change reste souple (la
 * fonction y range n'importe quelle valeur), mais celui qui appelle l'a déjà converti.
 */
export function parametresNatifs(f: FonctionRI, changes: ReadonlySet<string>): Map<string, GenreEntier> {
  const genres = new Map<string, GenreEntier>();
  for (const p of f.parametres) {
    const genre = genreEntier(p.type, p.ouRien);
    if (genre && !changes.has(p.nom)) genres.set(p.nom, genre);
  }
  return genres;
}

const signatures = new WeakMap<FonctionRI, Map<string, GenreEntier>>();

/** La signature native d'une fonction : le genre de chaque paramètre typé (ceux qu'elle change restent souples). */
export function signatureNative(f: FonctionRI): ReadonlyMap<string, GenreEntier> {
  let genres = signatures.get(f);
  if (!genres) {
    genres = parametresNatifs(f, new Set([...nomsChanges(f.corps), ...listesChangeesSurPlace(f.parametres.map((p) => p.nom), f.corps)]));
    signatures.set(f, genres);
  }
  return genres;
}

/** Les paramètres lus comme des entiers natifs dans le corps : ceux de genre « entier » gardés tels quels. */
export const entiersDuCorps = (genres: ReadonlyMap<string, GenreEntier>): Set<string> =>
  new Set([...genres].filter(([, g]) => g === 'entier').map(([nom]) => nom));

/** Un nombre entier écrit (« 3 », « -1 ») que les doubles représentent exactement. */
export const estEntierEcrit = (v: Valeur): v is Extract<Valeur, { type: 'nombre' }> =>
  v.type === 'nombre' && Number.isSafeInteger(v.valeur);

/** Le message de la conversion d'une valeur passée à un paramètre. */
export const ouParametre = (fonction: string, parametre: string): string => `la fonction « ${fonction} » (${parametre})`;

/**
 * Une valeur que le code produit tient pour un entier natif, d'après ce qu'on sait à la compilation : une variable
 * entière, l'appel d'une fonction qui rend un entier, et les calculs exacts entre eux (au moins un vrai entier, l'autre
 * un entier ou un nombre entier écrit).
 */
export function estEntierNatif(v: Valeur, entiers: ReadonlySet<string> | undefined, fonctions: FonctionsConnues): boolean {
  switch (v.type) {
    case 'variable':
      return entiers?.has(v.nom) === true;
    case 'appel': {
      if (v.valeur) return false;
      const f = fonctions.get(v.nom);
      return f !== undefined && rendEntierNatif(f);
    }
    case 'calcul':
      return v.operateur !== '/' && deuxEntiers(v.gauche, v.droite, entiers, fonctions);
    case 'operationNombre':
      return (v.operation === 'quotient' || v.operation === 'reste') && v.diviseur !== undefined && deuxEntiers(v.valeur, v.diviseur, entiers, fonctions);
    default:
      return false;
  }
}

function deuxEntiers(a: Valeur, b: Valeur, entiers: ReadonlySet<string> | undefined, fonctions: FonctionsConnues): boolean {
  const vrai = (v: Valeur) => estEntierNatif(v, entiers, fonctions);
  return (vrai(a) || estEntierEcrit(a)) && (vrai(b) || estEntierEcrit(b)) && (vrai(a) || vrai(b));
}
