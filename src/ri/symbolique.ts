/**
 * Représentation intermédiaire (RI) du calcul symbolique exact (Zone 7, étape Y1) :
 * traduit les déclarations de symboles, `lire formule`, `en latex de`, les constantes
 * exactes et réalise la propagation exacte de haut en bas (ex. `(1 / 3) * x` → `x / 3`).
 */
import type { Expression } from '../parser/ast.js';
import type { OperationSymbolique } from '../parser/symbolique.js';
import type { ResultatAnalyse } from '../analyse/analyse.js';
import type { Valeur } from './types.js';

export type ConstanteSymboliqueRI = 'pi' | 'e' | 'infini';
export type FonctionUnaireSymboliqueRI = 'sin' | 'cos' | 'tan' | 'exp' | 'ln' | 'sqrt' | 'abs';

export type NoeudSymboliqueRI =
  | { genre: 'symbole'; nom: string; ligne: number }
  | { genre: 'constante'; constante: ConstanteSymboliqueRI; ligne: number }
  | { genre: 'decimalExact'; ecriture: string; ligne: number }
  | { genre: 'depuisNombre'; valeur: Valeur; estDecimal?: boolean; ligne: number }
  | { genre: 'oppose'; valeur: Valeur; ligne: number }
  | { genre: 'binaire'; operateur: '+' | '-' | '*' | '/' | '^'; gauche: Valeur; droite: Valeur; ligne: number }
  | { genre: 'unaire'; fonction: FonctionUnaireSymboliqueRI; valeur: Valeur; ligne: number }
  | { genre: 'lireFormule'; texte: Valeur; ligne: number }
  | { genre: 'enLatex'; formule: Valeur; ligne: number };

export interface ValeurSymboliqueRI {
  type: 'symbolique';
  noeud: NoeudSymboliqueRI;
  ligne: number;
}

const FONCTIONS_UNAIRES_MAP: Record<string, FonctionUnaireSymboliqueRI> = {
  sinus: 'sin',
  cosinus: 'cos',
  tangente: 'tan',
  exponentielle: 'exp',
  logarithme: 'ln',
  valeurAbsolue: 'abs',
};

function sym(noeud: NoeudSymboliqueRI): ValeurSymboliqueRI {
  return { type: 'symbolique', noeud, ligne: noeud.ligne };
}

/**
 * Propagation exacte de haut en bas : convertit tout sous-arbre arithmétique qui contribue
 * à une `formule` en opérations symboliques exactes (`1 / 3` → rationnel exact `1/3`,
 * `0,5` → rationnel exact `1/2`, `pi` → constante `pi`, `racine de 2` → `sqrt(2)`).
 */
export function traduireEnFormuleExacte(
  expr: Expression,
  analyse: ResultatAnalyse,
  traduireValeur: (e: Expression) => Valeur,
): Valeur {
  if (expr.type === 'Nombre') {
    return sym({ genre: 'decimalExact', ecriture: expr.ecriture ?? String(expr.valeur), ligne: expr.ligne });
  }
  if (expr.type === 'OperationSymbolique') {
    if (expr.operation === 'enLatex') {
      return traduireOperationSymbolique(expr, analyse, traduireValeur);
    }
    return traduireOperationSymbolique(expr, analyse, traduireValeur);
  }
  if (expr.type === 'Calcul') {
    if (expr.operateur === '-' && expr.gauche.type === 'Nombre' && expr.gauche.valeur === 0) {
      return sym({ genre: 'oppose', valeur: traduireEnFormuleExacte(expr.droite, analyse, traduireValeur), ligne: expr.ligne });
    }
    return sym({
      genre: 'binaire',
      operateur: expr.operateur,
      gauche: traduireEnFormuleExacte(expr.gauche, analyse, traduireValeur),
      droite: traduireEnFormuleExacte(expr.droite, analyse, traduireValeur),
      ligne: expr.ligne,
    });
  }
  if (expr.type === 'OperationNombre' && expr.operation === 'racine') {
    return sym({ genre: 'unaire', fonction: 'sqrt', valeur: traduireEnFormuleExacte(expr.valeur, analyse, traduireValeur), ligne: expr.ligne });
  }
  if (expr.type === 'OperationGeneraliste') {
    if (expr.operation === 'pi') {
      return sym({ genre: 'constante', constante: 'pi', ligne: expr.ligne });
    }
    if (expr.operation === 'puissance' && expr.arguments.length === 2) {
      return sym({
        genre: 'binaire',
        operateur: '^',
        gauche: traduireEnFormuleExacte(expr.arguments[0]!, analyse, traduireValeur),
        droite: traduireEnFormuleExacte(expr.arguments[1]!, analyse, traduireValeur),
        ligne: expr.ligne,
      });
    }
    const fn = FONCTIONS_UNAIRES_MAP[expr.operation];
    if (fn && expr.arguments.length === 1) {
      return sym({ genre: 'unaire', fonction: fn, valeur: traduireEnFormuleExacte(expr.arguments[0]!, analyse, traduireValeur), ligne: expr.ligne });
    }
  }

  const type = analyse.symbolique.typesNoeuds.get(expr);
  if (type?.genre === 'formule') {
    return traduireValeur(expr);
  }
  if (type?.genre === 'decimal') {
    return sym({ genre: 'depuisNombre', valeur: traduireValeur(expr), estDecimal: true, ligne: expr.ligne });
  }
  if (analyse.symbolique.expressionsFormules.has(expr)) {
    return traduireValeur(expr);
  }
  // Variable ou appel de fonction inconnu/formule : si son type est inconnu, `depuisNombre` laissera passer une formule intacte à l'exécution !
  return sym({ genre: 'depuisNombre', valeur: traduireValeur(expr), ligne: expr.ligne });
}

export function traduireOperationSymbolique(
  expr: OperationSymbolique,
  analyse: ResultatAnalyse,
  traduireValeur: (e: Expression) => Valeur,
): ValeurSymboliqueRI {
  switch (expr.operation) {
    case 'constanteE':
      return sym({ genre: 'constante', constante: 'e', ligne: expr.ligne });
    case 'infini':
      return sym({ genre: 'constante', constante: 'infini', ligne: expr.ligne });
    case 'lireFormule':
      return sym({ genre: 'lireFormule', texte: traduireValeur(expr.texte), ligne: expr.ligne });
    case 'enLatex':
      return sym({ genre: 'enLatex', formule: traduireEnFormuleExacte(expr.formule, analyse, traduireValeur), ligne: expr.ligne });
  }
}

/** Vrai si la RI emploie le calcul symbolique (SymEngine). */
export function utiliseSymbolique(racine: unknown): boolean {
  let trouve = false;
  const vus = new Set<unknown>();
  const visiter = (noeud: unknown): void => {
    if (trouve || !noeud || typeof noeud !== 'object' || vus.has(noeud)) return;
    vus.add(noeud);
    if (Array.isArray(noeud)) {
      for (const el of noeud) visiter(el);
      return;
    }
    const o = noeud as Record<string, unknown>;
    if (o.type === 'symbolique') {
      trouve = true;
      return;
    }
    for (const v of Object.values(o)) visiter(v);
  };
  visiter(racine);
  return trouve;
}
