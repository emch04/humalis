/**
 * Représentation intermédiaire (RI) de l'optimisation mathématique (Zone 6, étape O1) :
 * - `optimiser` : décisions (scalaires, 1D, 2D), objectif linéaire facultatif, contraintes linéaires (et boucles), délai ;
 * - `fichierModele` : résolution d'un fichier .lp ou .mps par chemin relatif littéral.
 *
 * Chaque expression linéaire est décomposée en `ExprLineaireRI` afin que toutes les cibles (Node, C…)
 * évaluent les coefficients et constantes de manière identique et exacte.
 */
import type { Expression } from '../parser/ast.js';
import type { BlocAffecter, BlocEmploiDuTemps, BlocOptimiser, BlocTournees, ConditionAffecter, ConditionOptim, ContrainteOptim, OperationOptim, OperateurConditionOptim } from '../parser/optim.js';
import type { ResultatAnalyse } from '../analyse/analyse.js';
import type { MoteurOptim } from '../analyse/optim.js';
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

export type ConditionOptimRI =
  | { genre: 'ou'; gauche: ConditionOptimRI; droite: ConditionOptimRI; ligne: number }
  | { genre: 'et'; gauche: ConditionOptimRI; droite: ConditionOptimRI; ligne: number }
  | { genre: 'non'; valeur: ConditionOptimRI; ligne: number }
  | { genre: 'comparaison'; gauche: ExprLineaireRI; operateur: OperateurConditionOptim; droite: ExprLineaireRI; ligne: number }
  | { genre: 'decisionBool'; nom: string; index1?: Valeur; index2?: Valeur; ligne: number }
  | { genre: 'constanteBool'; valeur: Valeur; ligne: number };

export type ContrainteOptimRI =
  | {
      genre: 'lineaire';
      gauche: ExprLineaireRI;
      operateur: '<=' | '>=' | '=';
      droite: ExprLineaireRI;
      ligne: number;
    }
  | {
      genre: 'tousDifferents';
      variable?: string;
      liste?: Valeur;
      debut?: Valeur;
      fin?: Valeur;
      corps?: ExprLineaireRI;
      elements?: ExprLineaireRI[];
      ligne: number;
    }
  | {
      genre: 'implication';
      condition: ConditionOptimRI;
      consequence: ConditionOptimRI;
      ligne: number;
    }
  | {
      genre: 'cardinalite';
      mode: 'auMoins' | 'auPlus' | 'exactement';
      seuil: Valeur;
      elements: ConditionOptimRI[];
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
  moteur: MoteurOptim;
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

export interface ValeurTourneesRI {
  type: 'tournees';
  depot?: Valeur;
  arrets?: Valeur;
  nbVehicules?: Valeur;
  capaciteUniforme?: Valeur;
  capacitesListe?: Valeur;
  distances: Valeur;
  durees?: Valeur;
  champDemande?: string;
  champFenetreDebut?: string;
  champFenetreFin?: string;
  dureeService?: Valeur;
  sansRetourAuDepot: boolean;
  coutFixeVehicule?: Valeur;
  delai?: Valeur;
  ligne: number;
}

export interface ValeurEmploiDuTempsRI {
  type: 'emploiDuTemps';
  taches: Valeur;
  champDuree: string;
  champRessource?: string;
  champDebutTot?: string;
  champFinTard?: string;
  horizon: Valeur;
  ordres: { avant: Valeur; apres: Valeur; ligne: number }[];
  ordresListes: Valeur[];
  indispos: { ressource: Valeur; debut: Valeur; fin: Valeur; ligne: number }[];
  objectif: 'aucun' | 'duree' | 'retards';
  delai?: Valeur;
  ligne: number;
}

export type ConditionAffecterRI =
  | { genre: 'ou'; gauche: ConditionAffecterRI; droite: ConditionAffecterRI; ligne: number }
  | { genre: 'et'; gauche: ConditionAffecterRI; droite: ConditionAffecterRI; ligne: number }
  | { genre: 'non'; valeur: ConditionAffecterRI; ligne: number }
  | { genre: 'paire'; source: Valeur; cible: Valeur; ligne: number };

export type ContrainteLogiqueAffecterRI =
  | { genre: 'implication'; condition: ConditionAffecterRI; consequence: ConditionAffecterRI; ligne: number }
  | { genre: 'cardinalite'; mode: 'auMoins' | 'auPlus' | 'exactement'; seuil: Valeur; elements: ConditionAffecterRI[]; ligne: number };

export interface ValeurAffecterRI {
  type: 'affecter';
  moteur: MoteurOptim;
  sources: Valeur;
  cibles: Valeur;
  cout?: Valeur;
  regles: { liste: Valeur; cote: 'sources' | 'cibles' | 'auto'; mode: 'entre' | 'exactement' | 'auPlus' | 'auMoins'; min?: Valeur; max?: Valeur; ligne: number }[];
  interdits: { source: Valeur; cible: Valeur; ligne: number }[];
  obliges: { source: Valeur; cible: Valeur; ligne: number }[];
  contraintesLogiques: ContrainteLogiqueAffecterRI[];
  objectif?: 'minimiser' | 'maximiser';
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
): ValeurOptimRI | ValeurFichierModeleRI | ValeurTourneesRI | ValeurEmploiDuTempsRI | ValeurAffecterRI {
  if (expression.operation === 'fichierModele') {
    const chemin = analyse.optim.fichiers.get(expression) ?? '';
    return {
      type: 'fichierModele',
      chemin,
      ...(expression.delai ? { delai: traduireValeur(expression.delai) } : {}),
      ligne: expression.ligne,
    };
  }
  if (expression.operation === 'tournees') {
    return traduireBlocTournees(expression, analyse, traduireValeur);
  }
  if (expression.operation === 'emploiDuTemps') {
    return traduireBlocEmploiDuTemps(expression, analyse, traduireValeur);
  }
  if (expression.operation === 'affecter') {
    return traduireBlocAffecter(expression, analyse, traduireValeur);
  }
  return traduireBlocOptimiser(expression, analyse, traduireValeur);
}

function traduireBlocEmploiDuTemps(
  bloc: BlocEmploiDuTemps,
  analyse: ResultatAnalyse,
  traduireValeur: (e: Expression) => Valeur,
): ValeurEmploiDuTempsRI {
  return {
    type: 'emploiDuTemps',
    taches: bloc.taches ? traduireCollection(bloc.taches, analyse, traduireValeur) : { type: 'liste', elements: [] },
    champDuree: bloc.champDuree?.nom ?? 'duree',
    ...(bloc.champRessource ? { champRessource: bloc.champRessource.nom } : {}),
    ...(bloc.champDebutTot ? { champDebutTot: bloc.champDebutTot.nom } : {}),
    ...(bloc.champFinTard ? { champFinTard: bloc.champFinTard.nom } : {}),
    horizon: bloc.horizon ? traduireValeur(bloc.horizon) : { type: 'nombre', valeur: 0 },
    ordres: bloc.ordres.map((o) => ({ avant: traduireValeur(o.avant), apres: traduireValeur(o.apres), ligne: o.ligne })),
    ordresListes: bloc.ordresListes.map((ol) => traduireValeur(ol)),
    indispos: bloc.indispos.map((i) => ({ ressource: traduireValeur(i.ressource), debut: traduireValeur(i.debut), fin: traduireValeur(i.fin), ligne: i.ligne })),
    objectif: bloc.objectif ?? 'aucun',
    ...(bloc.delai ? { delai: traduireValeur(bloc.delai) } : {}),
    ligne: bloc.ligne,
  };
}

function traduireCondAffecter(cond: ConditionAffecter, traduireValeur: (e: Expression) => Valeur): ConditionAffecterRI {
  if (cond.genre === 'ou' || cond.genre === 'et') {
    return { genre: cond.genre, gauche: traduireCondAffecter(cond.gauche, traduireValeur), droite: traduireCondAffecter(cond.droite, traduireValeur), ligne: cond.ligne };
  }
  if (cond.genre === 'non') {
    return { genre: 'non', valeur: traduireCondAffecter(cond.valeur, traduireValeur), ligne: cond.ligne };
  }
  return { genre: 'paire', source: traduireValeur(cond.source), cible: traduireValeur(cond.cible), ligne: cond.ligne };
}

function traduireBlocAffecter(
  bloc: BlocAffecter,
  analyse: ResultatAnalyse,
  traduireValeur: (e: Expression) => Valeur,
): ValeurAffecterRI {
  const moteur: MoteurOptim = analyse.optim.affectations.get(bloc)?.moteur ?? (bloc.contraintesLogiques.length > 0 ? 'cpsat' : 'highs');
  return {
    type: 'affecter',
    moteur,
    sources: traduireCollection(bloc.sources, analyse, traduireValeur),
    cibles: traduireCollection(bloc.cibles, analyse, traduireValeur),
    ...(bloc.cout ? { cout: traduireValeur(bloc.cout) } : {}),
    regles: bloc.regles.map((r) => {
      let cote: 'sources' | 'cibles' | 'auto' = 'auto';
      if (r.liste.type === 'Reference') {
        if (bloc.sources.type === 'Reference' && r.liste.nom === bloc.sources.nom) cote = 'sources';
        else if (bloc.cibles.type === 'Reference' && r.liste.nom === bloc.cibles.nom) cote = 'cibles';
      }
      return {
        liste: traduireCollection(r.liste, analyse, traduireValeur),
        cote,
        mode: r.mode,
        ...(r.min ? { min: traduireValeur(r.min) } : {}),
        ...(r.max ? { max: traduireValeur(r.max) } : {}),
        ligne: r.ligne,
      };
    }),
    interdits: bloc.interdits.map((p) => ({ source: traduireValeur(p.source), cible: traduireValeur(p.cible), ligne: p.ligne })),
    obliges: bloc.obliges.map((p) => ({ source: traduireValeur(p.source), cible: traduireValeur(p.cible), ligne: p.ligne })),
    contraintesLogiques: bloc.contraintesLogiques.map((cl) =>
      cl.genre === 'implication'
        ? { genre: 'implication' as const, condition: traduireCondAffecter(cl.condition, traduireValeur), consequence: traduireCondAffecter(cl.consequence, traduireValeur), ligne: cl.ligne }
        : { genre: 'cardinalite' as const, mode: cl.mode, seuil: traduireValeur(cl.seuil), elements: cl.elements.map((e) => traduireCondAffecter(e, traduireValeur)), ligne: cl.ligne },
    ),
    ...(bloc.objectif ? { objectif: bloc.objectif } : {}),
    ...(bloc.delai ? { delai: traduireValeur(bloc.delai) } : {}),
    ligne: bloc.ligne,
  };
}

function traduireBlocTournees(
  bloc: BlocTournees,
  analyse: ResultatAnalyse,
  traduireValeur: (e: Expression) => Valeur,
): ValeurTourneesRI {
  return {
    type: 'tournees',
    ...(bloc.depot ? { depot: traduireValeur(bloc.depot) } : {}),
    ...(bloc.arrets ? { arrets: traduireCollection(bloc.arrets, analyse, traduireValeur) } : {}),
    ...(bloc.nbVehicules ? { nbVehicules: traduireValeur(bloc.nbVehicules) } : {}),
    ...(bloc.capaciteUniforme ? { capaciteUniforme: traduireValeur(bloc.capaciteUniforme) } : {}),
    ...(bloc.capacitesListe ? { capacitesListe: traduireValeur(bloc.capacitesListe) } : {}),
    distances: bloc.distances ? traduireValeur(bloc.distances) : { type: 'liste', elements: [] },
    ...(bloc.durees ? { durees: traduireValeur(bloc.durees) } : {}),
    ...(bloc.champDemande ? { champDemande: bloc.champDemande.nom } : {}),
    ...(bloc.champFenetreDebut ? { champFenetreDebut: bloc.champFenetreDebut.nom } : {}),
    ...(bloc.champFenetreFin ? { champFenetreFin: bloc.champFenetreFin.nom } : {}),
    ...(bloc.dureeService ? { dureeService: traduireValeur(bloc.dureeService) } : {}),
    sansRetourAuDepot: bloc.sansRetourAuDepot,
    ...(bloc.coutFixeVehicule ? { coutFixeVehicule: traduireValeur(bloc.coutFixeVehicule) } : {}),
    ...(bloc.delai ? { delai: traduireValeur(bloc.delai) } : {}),
    ligne: bloc.ligne,
  };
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

  const traduireCondition = (cond: ConditionOptim, masque: ReadonlySet<string>): ConditionOptimRI => {
    switch (cond.genre) {
      case 'ou':
        return { genre: 'ou', gauche: traduireCondition(cond.gauche, masque), droite: traduireCondition(cond.droite, masque), ligne: cond.ligne };
      case 'et':
        return { genre: 'et', gauche: traduireCondition(cond.gauche, masque), droite: traduireCondition(cond.droite, masque), ligne: cond.ligne };
      case 'non':
        return { genre: 'non', valeur: traduireCondition(cond.valeur, masque), ligne: cond.ligne };
      case 'comparaison':
        return {
          genre: 'comparaison',
          gauche: traduireLineaire(cond.gauche, masque),
          operateur: cond.operateur,
          droite: traduireLineaire(cond.droite, masque),
          ligne: cond.ligne,
        };
      case 'booleen': {
        const e = cond.valeur;
        if (e.type === 'Reference' && !masque.has(e.nom) && nomsDecisions.has(e.nom)) {
          return { genre: 'decisionBool', nom: e.nom, ligne: e.ligne };
        }
        if (e.type === 'AccesDecisionOptim') {
          return {
            genre: 'decisionBool',
            nom: e.nom,
            index1: traduireValeur(e.index1),
            ...(e.index2 ? { index2: traduireValeur(e.index2) } : {}),
            ligne: e.ligne,
          };
        }
        return { genre: 'constanteBool', valeur: traduireValeur(e), ligne: e.ligne };
      }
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
    if (c.genre === 'tousDifferents') {
      if (c.elements) {
        return {
          genre: 'tousDifferents',
          elements: c.elements.map((el) => traduireLineaire(el, masque)),
          ligne: c.ligne,
        };
      }
      const sous = new Set(masque);
      sous.add(c.variable!);
      return {
        genre: 'tousDifferents',
        variable: c.variable,
        ...(c.liste ? { liste: traduireCollection(c.liste, analyse, traduireValeur) } : { debut: traduireValeur(c.debut!), fin: traduireValeur(c.fin!) }),
        corps: traduireLineaire(c.corps!, sous),
        ligne: c.ligne,
      };
    }
    if (c.genre === 'implication') {
      return {
        genre: 'implication',
        condition: traduireCondition(c.condition, masque),
        consequence: traduireCondition(c.consequence, masque),
        ligne: c.ligne,
      };
    }
    if (c.genre === 'cardinalite') {
      return {
        genre: 'cardinalite',
        mode: c.mode,
        seuil: traduireValeur(c.seuil),
        elements: c.elements.map((el) => traduireCondition(el, masque)),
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

  const moteur: MoteurOptim = analyse.optim.blocs.get(bloc)?.moteur ?? 'highs';
  const masqueVide = new Set<string>();
  return {
    type: 'optimiser',
    moteur,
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

/** Vrai si la RI emploie HiGHS (optimiser linéaire/MIP, fichier .lp/.mps, ou affecter linéaire). */
export function utiliseHighs(racine: unknown): boolean {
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
    if (o.type === 'fichierModele' || (o.type === 'optimiser' && o.moteur !== 'cpsat') || (o.type === 'affecter' && o.moteur !== 'cpsat')) {
      trouve = true;
      return;
    }
    for (const v of Object.values(o)) visiter(v);
  };
  visiter(racine);
  return trouve;
}

/** Vrai si la RI emploie OR-Tools CP-SAT (optimiser combinatoire, emploi du temps, ou affecter combinatoire). */
export function utiliseOrToolsCpSat(racine: unknown): boolean {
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
    if ((o.type === 'optimiser' && o.moteur === 'cpsat') || o.type === 'emploiDuTemps' || (o.type === 'affecter' && o.moteur === 'cpsat')) {
      trouve = true;
      return;
    }
    for (const v of Object.values(o)) visiter(v);
  };
  visiter(racine);
  return trouve;
}

/** Vrai si la RI emploie OR-Tools Routing (« planifier tournees : »). */
export function utiliseOrToolsRouting(racine: unknown): boolean {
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
    if (o.type === 'tournees') {
      trouve = true;
      return;
    }
    for (const v of Object.values(o)) visiter(v);
  };
  visiter(racine);
  return trouve;
}

/** Vrai si la RI emploie OR-Tools (optimiser CP-SAT, tournées, emploi du temps, ou affecter combinatoire). */
export function utiliseOrTools(racine: unknown): boolean {
  return utiliseOrToolsCpSat(racine) || utiliseOrToolsRouting(racine);
}

/** Vrai si la RI contient au moins une opération d'optimisation (HiGHS ou OR-Tools). */
export function utiliseOptim(racine: unknown): boolean {
  return utiliseHighs(racine) || utiliseOrTools(racine);
}

/** Tous les chemins littéraux de « resoudre fichier modele "…" » employés dans la RI (dans l'ordre, uniques). */
export function fichiersModelesOptim(racine: unknown): string[] {
  const chemins = new Set<string>();
  const vus = new Set<unknown>();
  const visiter = (noeud: unknown): void => {
    if (!noeud || typeof noeud !== 'object' || vus.has(noeud)) return;
    vus.add(noeud);
    if (Array.isArray(noeud)) {
      for (const el of noeud) visiter(el);
      return;
    }
    const o = noeud as Record<string, unknown>;
    if (o.type === 'fichierModele' && typeof o.chemin === 'string' && o.chemin.length > 0) {
      chemins.add(o.chemin);
      return;
    }
    for (const v of Object.values(o)) visiter(v);
  };
  visiter(racine);
  return [...chemins];
}
