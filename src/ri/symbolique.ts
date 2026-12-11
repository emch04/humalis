/**
 * Représentation intermédiaire (RI) du calcul symbolique exact (Zone 7, étapes Y1 et Y2) :
 * traduit les déclarations de symboles, `lire formule`, `en latex de`, les constantes
 * exactes, les opérations Y2 (`derivee`, `gradient`, `developper`, `substituer`, `evaluer`,
 * `valeur numerique`, `est equivalente a`) et la propagation exacte de haut en bas.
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
  | { genre: 'enLatex'; formule: Valeur; ligne: number }
  | { genre: 'enFonction'; variables: Valeur[]; formule: Valeur; ligne: number }
  | { genre: 'derivee'; formule: Valeur; variable: Valeur; ordre?: Valeur; ligne: number }
  | { genre: 'gradient'; formule: Valeur; variables: Valeur; ligne: number }
  | { genre: 'developper'; formule: Valeur; ligne: number }
  | { genre: 'simplifier'; formule: Valeur; ligne: number }
  | { genre: 'factoriser'; formule: Valeur; ligne: number }
  | { genre: 'substituer'; formule: Valeur; paires: { cible: Valeur; valeur: Valeur }[]; ligne: number }
  | { genre: 'evaluer'; formule: Valeur; paires: { cible: Valeur; valeur: Valeur }[]; ligne: number }
  | { genre: 'valeurNumerique'; formule: Valeur; ligne: number }
  | { genre: 'equivalente'; gauche: Valeur; droite: Valeur; ligne: number }
  | { genre: 'resoudreEquation'; gauche: Valeur; droite: Valeur; variable: Valeur; complexes: boolean; ligne: number }
  | { genre: 'resoudreEquations'; equations: { gauche: Valeur; droite: Valeur }[]; variables: Valeur; ligne: number }
  | { genre: 'primitive'; formule: Valeur; variable: Valeur; ligne: number }
  | { genre: 'integrale'; formule: Valeur; variable: Valeur; debut: Valeur; fin: Valeur; ligne: number }
  | { genre: 'serie'; formule: Valeur; variable: Valeur; centre?: Valeur; ordre: Valeur; ligne: number }
  | { genre: 'limite'; formule: Valeur; variable: Valeur; cible: Valeur; cote: 'deux' | 'droite' | 'gauche'; ligne: number };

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
    if (expr.operation === 'evaluer' || expr.operation === 'valeurNumerique') {
      return sym({ genre: 'depuisNombre', valeur: traduireOperationSymbolique(expr, analyse, traduireValeur), ligne: expr.ligne });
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
  return sym({ genre: 'depuisNombre', valeur: traduireValeur(expr), ligne: expr.ligne });
}

export function traduireOperationSymbolique(
  expr: OperationSymbolique,
  analyse: ResultatAnalyse,
  traduireValeur: (e: Expression) => Valeur,
): ValeurSymboliqueRI {
  const exacte = (e: Expression) => traduireEnFormuleExacte(e, analyse, traduireValeur);
  switch (expr.operation) {
    case 'constanteE':
      return sym({ genre: 'constante', constante: 'e', ligne: expr.ligne });
    case 'infini':
      return sym({ genre: 'constante', constante: 'infini', ligne: expr.ligne });
    case 'lireFormule':
      return sym({ genre: 'lireFormule', texte: traduireValeur(expr.texte), ligne: expr.ligne });
    case 'enLatex':
      return sym({ genre: 'enLatex', formule: exacte(expr.formule), ligne: expr.ligne });
    case 'enFonction':
      return sym({
        genre: 'enFonction',
        variables: expr.variables.map((v) => traduireValeur(v)),
        formule: exacte(expr.formule),
        ligne: expr.ligne,
      });
    case 'derivee':
      return sym({
        genre: 'derivee',
        formule: exacte(expr.formule),
        variable: traduireValeur(expr.variable),
        ...(expr.ordre ? { ordre: traduireValeur(expr.ordre) } : {}),
        ligne: expr.ligne,
      });
    case 'gradient':
      return sym({
        genre: 'gradient',
        formule: exacte(expr.formule),
        variables: traduireValeur(expr.variables),
        ligne: expr.ligne,
      });
    case 'developper':
      return sym({ genre: 'developper', formule: exacte(expr.formule), ligne: expr.ligne });
    case 'simplifier':
      return sym({ genre: 'simplifier', formule: exacte(expr.formule), ligne: expr.ligne });
    case 'factoriser':
      return sym({ genre: 'factoriser', formule: exacte(expr.formule), ligne: expr.ligne });
    case 'substituer':
      return sym({
        genre: 'substituer',
        formule: exacte(expr.formule),
        paires: expr.remplacements.map((p) => ({ cible: traduireValeur(p.cible), valeur: exacte(p.valeur) })),
        ligne: expr.ligne,
      });
    case 'evaluer':
      return sym({
        genre: 'evaluer',
        formule: exacte(expr.formule),
        paires: expr.valeurs.map((p) => ({ cible: traduireValeur(p.cible), valeur: exacte(p.valeur) })),
        ligne: expr.ligne,
      });
    case 'valeurNumerique':
      return sym({ genre: 'valeurNumerique', formule: exacte(expr.formule), ligne: expr.ligne });
    case 'resoudreEquation':
      return sym({
        genre: 'resoudreEquation',
        gauche: exacte(expr.gauche),
        droite: exacte(expr.droite),
        variable: traduireValeur(expr.variable),
        complexes: expr.complexes,
        ligne: expr.ligne,
      });
    case 'resoudreEquations':
      return sym({
        genre: 'resoudreEquations',
        equations: expr.equations.map((eq) => ({ gauche: exacte(eq.gauche), droite: exacte(eq.droite) })),
        variables: traduireValeur(expr.variables),
        ligne: expr.ligne,
      });
    case 'primitive':
      return sym({
        genre: 'primitive',
        formule: exacte(expr.formule),
        variable: traduireValeur(expr.variable),
        ligne: expr.ligne,
      });
    case 'integrale':
      return sym({
        genre: 'integrale',
        formule: exacte(expr.formule),
        variable: traduireValeur(expr.variable),
        debut: exacte(expr.debut),
        fin: exacte(expr.fin),
        ligne: expr.ligne,
      });
    case 'serie':
      return sym({
        genre: 'serie',
        formule: exacte(expr.formule),
        variable: traduireValeur(expr.variable),
        ...(expr.centre ? { centre: exacte(expr.centre) } : {}),
        ordre: traduireValeur(expr.ordre),
        ligne: expr.ligne,
      });
    case 'limite':
      return sym({
        genre: 'limite',
        formule: exacte(expr.formule),
        variable: traduireValeur(expr.variable),
        cible: exacte(expr.cible),
        cote: expr.cote,
        ligne: expr.ligne,
      });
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
