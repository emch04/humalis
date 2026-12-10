/**
 * Représentation intermédiaire (RI) de l'optimisation mathématique (Zone 6, étape O1) :
 * - `optimiser` : décisions (scalaires, 1D, 2D), objectif linéaire facultatif, contraintes linéaires (et boucles), délai ;
 * - `fichierModele` : résolution d'un fichier .lp ou .mps par chemin relatif littéral.
 *
 * Chaque expression linéaire est décomposée en `ExprLineaireRI` afin que toutes les cibles (Node, C…)
 * évaluent les coefficients et constantes de manière identique et exacte.
 */
import type { Expression } from '../parser/ast.js';
import type { BlocOptimiser, ContrainteOptim, OperationOptim } from '../parser/optim.js';
import type { ResultatAnalyse } from '../analyse/analyse.js';
import type { Valeur } from './types.js';

export type ExprLineaireRI =
  | { genre: 'constante'; valeur: Valeur }
  | { genre: 'decision'; nom: string; index1?: Valeur; index2?: Valeur; ligne: number }
  | { genre: 'somme'; operateur: '+' | '-'; gauche: ExprLineaireRI; droite: ExprLineaireRI }
  | { genre: 'oppose'; valeur: ExprLineaireRI }
  | { genre: 'echelle'; facteur: Valeur; cible: ExprLineaireRI }
  | { genre: 'division'; cible: ExprLineaireRI; diviseur: Valeur; ligne: number }
  | { genre: 'sommeBoucle'; variable: string; liste?: Valeur; debut?: Valeur; fin?: Valeur; corps: ExprLineaireRI; ligne: number };

export interface DecisionOptimRI {
  nom: string;
  index1?: { variable: string; liste: Valeur };
  index2?: { variable: string; liste: Valeur };
  sorte: 'nombre' | 'entier' | 'booleen';
  min?: Valeur;
  max?: Valeur;
  ligne: number;
}

export type ContrainteOptimRI =
  | {
      genre: 'lineaire';
      gauche: ExprLineaireRI;
      operateur: '<=' | '>=' | '=';
      droite: ExprLineaireRI;
      ligne: number;
    }
  | {
      genre: 'boucle';
      variable: string;
      liste?: Valeur;
      debut?: Valeur;
      fin?: Valeur;
      corps: ContrainteOptimRI[];
      ligne: number;
    };

export interface ValeurOptimRI {
  type: 'optimiser';
  decisions: DecisionOptimRI[];
  objectif?: { sens: 'maximiser' | 'minimiser'; expression: ExprLineaireRI; ligne: number };
  contraintes: ContrainteOptimRI[];
  delai?: Valeur;
  ligne: number;
}

export interface ValeurFichierModeleRI {
  type: 'fichierModele';
  chemin: string;
  delai?: Valeur;
  ligne: number;
}

function contientDecisionAst(expr: Expression, decisions: ReadonlySet<string>, masque: ReadonlySet<string>): boolean {
  switch (expr.type) {
    case 'Reference':
      return !masque.has(expr.nom) && decisions.has(expr.nom);
    case 'AccesDecisionOptim':
      return true;
    case 'Calcul':
      return contientDecisionAst(expr.gauche, decisions, masque) || contientDecisionAst(expr.droite, decisions, masque);
    case 'SommeOptim': {
      const sous = new Set(masque);
      sous.add(expr.variable);
      return contientDecisionAst(expr.corps, decisions, sous);
    }
    default:
      return false;
  }
}

export function traduireOperationOptim(
  expression: OperationOptim,
  analyse: ResultatAnalyse,
  traduireValeur: (e: Expression) => Valeur,
): ValeurOptimRI | ValeurFichierModeleRI {
  if (expression.operation === 'fichierModele') {
    const chemin = analyse.optim.fichiers.get(expression) ?? '';
    return {
      type: 'fichierModele',
      chemin,
      ...(expression.delai ? { delai: traduireValeur(expression.delai) } : {}),
      ligne: expression.ligne,
    };
  }
  return traduireBlocOptimiser(expression, analyse, traduireValeur);
}

function traduireCollection(expr: Expression, analyse: ResultatAnalyse, traduireValeur: (e: Expression) => Valeur): Valeur {
  const colonnes = analyse.optim.collectionsTableaux.get(expr);
  const v = traduireValeur(expr);
  if (!colonnes) return v;
  return {
    type: 'lectureTableau',
    lecture: { genre: 'liste' },
    tableau: { op: 'source', valeur: v, colonnes, valeurs: [], ligne: expr.ligne },
  };
}

function traduireBlocOptimiser(
  bloc: BlocOptimiser,
  analyse: ResultatAnalyse,
  traduireValeur: (e: Expression) => Valeur,
): ValeurOptimRI {
  const nomsDecisions = new Set(bloc.decisions.map((d) => d.nom));

  const traduireLineaire = (e: Expression, masque: ReadonlySet<string>): ExprLineaireRI => {
    if (!contientDecisionAst(e, nomsDecisions, masque)) {
      return { genre: 'constante', valeur: traduireValeur(e) };
    }
    switch (e.type) {
      case 'Reference':
        return { genre: 'decision', nom: e.nom, ligne: e.ligne };
      case 'AccesDecisionOptim':
        return {
          genre: 'decision',
          nom: e.nom,
          index1: traduireValeur(e.index1),
          ...(e.index2 ? { index2: traduireValeur(e.index2) } : {}),
          ligne: e.ligne,
        };
      case 'Calcul': {
        if (e.operateur === '+' || e.operateur === '-') {
          return {
            genre: 'somme',
            operateur: e.operateur,
            gauche: traduireLineaire(e.gauche, masque),
            droite: traduireLineaire(e.droite, masque),
          };
        }
        if (e.operateur === '*') {
          const gDep = contientDecisionAst(e.gauche, nomsDecisions, masque);
          if (gDep) {
            return { genre: 'echelle', facteur: traduireValeur(e.droite), cible: traduireLineaire(e.gauche, masque) };
          }
          return { genre: 'echelle', facteur: traduireValeur(e.gauche), cible: traduireLineaire(e.droite, masque) };
        }
        return {
          genre: 'division',
          cible: traduireLineaire(e.gauche, masque),
          diviseur: traduireValeur(e.droite),
          ligne: e.ligne,
        };
      }
      case 'SommeOptim': {
        const sous = new Set(masque);
        sous.add(e.variable);
        return {
          genre: 'sommeBoucle',
          variable: e.variable,
          ...(e.liste ? { liste: traduireCollection(e.liste, analyse, traduireValeur) } : { debut: traduireValeur(e.debut!), fin: traduireValeur(e.fin!) }),
          corps: traduireLineaire(e.corps, sous),
          ligne: e.ligne,
        };
      }
      default:
        return { genre: 'constante', valeur: traduireValeur(e) };
    }
  };

  const traduireContrainte = (c: ContrainteOptim, masque: ReadonlySet<string>): ContrainteOptimRI => {
    if (c.genre === 'boucle') {
      const sous = new Set(masque);
      sous.add(c.variable);
      return {
        genre: 'boucle',
        variable: c.variable,
        ...(c.liste ? { liste: traduireCollection(c.liste, analyse, traduireValeur) } : { debut: traduireValeur(c.debut!), fin: traduireValeur(c.fin!) }),
        corps: c.corps.map((s) => traduireContrainte(s, sous)),
        ligne: c.ligne,
      };
    }
    const op: '<=' | '>=' | '=' = c.operateur === '<' ? '<=' : c.operateur === '>' ? '>=' : c.operateur;
    return {
      genre: 'lineaire',
      gauche: traduireLineaire(c.gauche, masque),
      operateur: op,
      droite: traduireLineaire(c.droite, masque),
      ligne: c.ligne,
    };
  };

  const decisions: DecisionOptimRI[] = bloc.decisions.map((d) => ({
    nom: d.nom,
    ...(d.index1 ? { index1: { variable: d.index1.variable, liste: traduireCollection(d.index1.liste, analyse, traduireValeur) } } : {}),
    ...(d.index2 ? { index2: { variable: d.index2.variable, liste: traduireCollection(d.index2.liste, analyse, traduireValeur) } } : {}),
    sorte: d.sorte,
    ...(d.min ? { min: traduireValeur(d.min) } : {}),
    ...(d.max ? { max: traduireValeur(d.max) } : {}),
    ligne: d.ligne,
  }));

  const masqueVide = new Set<string>();
  return {
    type: 'optimiser',
    decisions,
    ...(bloc.objectif
      ? {
          objectif: {
            sens: bloc.objectif.sens,
            expression: traduireLineaire(bloc.objectif.expression, masqueVide),
            ligne: bloc.objectif.ligne,
          },
        }
      : {}),
    contraintes: bloc.contraintes.map((c) => traduireContrainte(c, masqueVide)),
    ...(bloc.delai ? { delai: traduireValeur(bloc.delai) } : {}),
    ligne: bloc.ligne,
  };
}

/** Vrai si la RI contient au moins un bloc « optimiser : » ou « resoudre fichier modele ». */
export function utiliseOptim(racine: unknown): boolean {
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
    if (o.type === 'optimiser' || o.type === 'fichierModele') {
      trouve = true;
      return;
    }
    for (const v of Object.values(o)) visiter(v);
  };
  visiter(racine);
  return trouve;
}
