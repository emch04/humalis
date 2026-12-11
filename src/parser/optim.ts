/**
 * Optimisation mathématique (Zone 6, étape O1) : le bloc « optimiser : » et « resoudre fichier modele "…" ».
 *
 * Phrases du plan validé (§ 5.1 et § 5.6) :
 * - « optimiser : » avec :
 *   - « choisir x (nombre [entier] [entre a et b | au moins a | au plus b]) » / « choisir b (booleen) »
 *   - « choisir q pour chaque p dans liste (…) » (1D, lu « q de p », rendu en liste)
 *   - « choisir flux pour chaque e dans origines et chaque m dans destinations (…) » (2D, lu « flux de e, m », rendu en matrice)
 *   - « maximiser <expr> » / « minimiser <expr> » (facultatif)
 *   - « contrainte <expr> est inferieur ou egal a <expr> » (ou « est superieur ou egal a », « est egal a »)
 *   - « pour chaque p dans liste : » / « pour chaque i de a a b : » contenant des contraintes
 *   - « somme pour chaque p dans liste de <expr> » (ou « somme pour chaque i de a a b de <expr> »)
 *   - « en au plus <duree> secondes » (facultatif, défaut 30 s)
 * - « resoudre fichier modele "modeles/production.mps" [en au plus 30 secondes] »
 */
import type { Expression } from './ast.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { FluxTokens } from './fluxTokens.js';
import type { Token } from '../lexer/types.js';
import { analyserExpression, chaqueLigne, commenceUneValeur, estLeMot } from './parser.js';

export interface DecisionOptim {
  nom: string;
  index1?: { variable: string; liste: Expression };
  index2?: { variable: string; liste: Expression };
  sorte: 'nombre' | 'entier' | 'booleen';
  min?: Expression;
  max?: Expression;
  ligne: number;
}

export interface SommeOptim {
  type: 'SommeOptim';
  variable: string;
  liste?: Expression;
  debut?: Expression;
  fin?: Expression;
  corps: Expression;
  ligne: number;
}

export interface AccesDecisionOptim {
  type: 'AccesDecisionOptim';
  nom: string;
  index1: Expression;
  index2?: Expression;
  ligne: number;
}

export type OperateurContrainteOptim = '<=' | '>=' | '=' | '<' | '>';
export type OperateurConditionOptim = '<=' | '>=' | '=' | '!=' | '<' | '>';

export type ConditionOptim =
  | { genre: 'ou'; gauche: ConditionOptim; droite: ConditionOptim; ligne: number }
  | { genre: 'et'; gauche: ConditionOptim; droite: ConditionOptim; ligne: number }
  | { genre: 'non'; valeur: ConditionOptim; ligne: number }
  | { genre: 'comparaison'; gauche: Expression; operateur: OperateurConditionOptim; droite: Expression; ligne: number }
  | { genre: 'booleen'; valeur: Expression; ligne: number };

export type ContrainteOptim =
  | {
      genre: 'lineaire';
      gauche: Expression;
      operateur: OperateurContrainteOptim;
      droite: Expression;
      ligne: number;
    }
  | {
      genre: 'tousDifferents';
      variable?: string;
      liste?: Expression;
      debut?: Expression;
      fin?: Expression;
      corps?: Expression;
      elements?: Expression[];
      ligne: number;
    }
  | {
      genre: 'implication';
      condition: ConditionOptim;
      consequence: ConditionOptim;
      ligne: number;
    }
  | {
      genre: 'cardinalite';
      mode: 'auMoins' | 'auPlus' | 'exactement';
      seuil: Expression;
      elements: ConditionOptim[];
      ligne: number;
    }
  | {
      genre: 'boucle';
      variable: string;
      liste?: Expression;
      debut?: Expression;
      fin?: Expression;
      corps: ContrainteOptim[];
      ligne: number;
    };

export interface BlocOptimiser {
  type: 'OperationOptim';
  operation: 'optimiser';
  decisions: DecisionOptim[];
  objectif?: { sens: 'maximiser' | 'minimiser'; expression: Expression; ligne: number };
  /** Présence d'un second objectif (signalé par l'analyse). */
  objectifEnDouble?: number;
  contraintes: ContrainteOptim[];
  delai?: Expression;
  /** Présence d'un second « en au plus … secondes » (signalé par l'analyse). */
  delaiEnDouble?: number;
  ligne: number;
}

export interface ResoudreFichierModele {
  type: 'OperationOptim';
  operation: 'fichierModele';
  chemin: Expression;
  delai?: Expression;
  ligne: number;
}

export interface BlocTournees {
  type: 'OperationOptim';
  operation: 'tournees';
  depot?: Expression;
  arrets?: Expression;
  nbVehicules?: Expression;
  capaciteUniforme?: Expression;
  capacitesListe?: Expression;
  distances?: Expression;
  durees?: Expression;
  champDemande?: { nom: string; ligne: number };
  champFenetreDebut?: { nom: string; ligne: number };
  champFenetreFin?: { nom: string; ligne: number };
  dureeService?: Expression;
  sansRetourAuDepot: boolean;
  coutFixeVehicule?: Expression;
  delai?: Expression;
  delaiEnDouble?: number;
  ligne: number;
}

export interface BlocEmploiDuTemps {
  type: 'OperationOptim';
  operation: 'emploiDuTemps';
  taches?: Expression;
  champDuree?: { nom: string; ligne: number };
  champRessource?: { nom: string; ligne: number };
  champDebutTot?: { nom: string; ligne: number };
  champFinTard?: { nom: string; ligne: number };
  horizon?: Expression;
  ordres: { avant: Expression; apres: Expression; ligne: number }[];
  ordresListes: Expression[];
  indispos: { ressource: Expression; debut: Expression; fin: Expression; ligne: number }[];
  objectif?: 'duree' | 'retards';
  objectifEnDouble?: number;
  delai?: Expression;
  delaiEnDouble?: number;
  ligne: number;
}

export type ConditionAffecter =
  | { genre: 'ou'; gauche: ConditionAffecter; droite: ConditionAffecter; ligne: number }
  | { genre: 'et'; gauche: ConditionAffecter; droite: ConditionAffecter; ligne: number }
  | { genre: 'non'; valeur: ConditionAffecter; ligne: number }
  | { genre: 'paire'; source: Expression; cible: Expression; ligne: number };

export type ContrainteLogiqueAffecter =
  | { genre: 'implication'; condition: ConditionAffecter; consequence: ConditionAffecter; ligne: number }
  | { genre: 'cardinalite'; mode: 'auMoins' | 'auPlus' | 'exactement'; seuil: Expression; elements: ConditionAffecter[]; ligne: number };

export interface RegleCardAffecter {
  liste: Expression;
  mode: 'entre' | 'exactement' | 'auPlus' | 'auMoins';
  min?: Expression;
  max?: Expression;
  ligne: number;
}

export interface BlocAffecter {
  type: 'OperationOptim';
  operation: 'affecter';
  sources: Expression;
  cibles: Expression;
  cout?: Expression;
  regles: RegleCardAffecter[];
  interdits: { source: Expression; cible: Expression; ligne: number }[];
  obliges: { source: Expression; cible: Expression; ligne: number }[];
  contraintesLogiques: ContrainteLogiqueAffecter[];
  objectif?: 'minimiser' | 'maximiser';
  delai?: Expression;
  delaiEnDouble?: number;
  ligne: number;
}

export type OperationOptim = BlocOptimiser | ResoudreFichierModele | BlocTournees | BlocEmploiDuTemps | BlocAffecter;

export interface OutilsOptim {
  facteur: (flux: FluxTokens) => Expression;
  facteurSeul: (flux: FluxTokens) => Expression;
}

/** Pile des décisions indexées (nom -> arité 1 ou 2) des blocs « optimiser : » en cours d'analyse. */
const pileDecisionsIndexees: Map<string, 1 | 2>[] = [];

const mot = (flux: FluxTokens, valeur: string, decalage = 0) => estLeMot(flux.regarder(decalage), valeur);
const de = (flux: FluxTokens, decalage: number) => flux.liaisonA(decalage)?.valeur === 'de';
const commenceValeurOuParenthese = (t: Token) => commenceUneValeur(t) || (t.type === 'PONCTUATION' && t.valeur === '(');

function finDeLigneApres(flux: FluxTokens, decalage: number): boolean {
  const t = flux.regarder(decalage);
  return t.type === 'FIN_LIGNE' || t.type === 'INDENT' || t.type === 'DEDENT' || t.type === 'FIN_FICHIER';
}

function ariteDecisionCourante(nom: string): 1 | 2 | undefined {
  for (let i = pileDecisionsIndexees.length - 1; i >= 0; i--) {
    const a = pileDecisionsIndexees[i]!.get(nom);
    if (a !== undefined) return a;
  }
  return undefined;
}

/**
 * Une phrase d'optimisation qui commence ici, ou undefined si rien n'est lu.
 * Appelé dans `analyserFacteurSeul` de `src/parser/parser.ts`.
 */
export function analyserValeurOptim(flux: FluxTokens, outils: OutilsOptim): Expression | undefined {
  const token = flux.actuel();
  const ligne = token.ligne;

  // « optimiser : » puis un bloc indenté.
  if (estLeMot(token, 'optimiser') && flux.regarder(1).type === 'PONCTUATION' && flux.regarder(1).valeur === ':' && finDeLigneApres(flux, 2)) {
    flux.avancer();
    flux.avancer();
    return lireBlocOptimiser(flux, ligne, outils);
  }

  // « planifier tournees : » puis un bloc indenté.
  if (
    estLeMot(token, 'planifier')
    && (mot(flux, 'tournees', 1) || mot(flux, 'tournee', 1))
    && flux.regarder(2).type === 'PONCTUATION' && flux.regarder(2).valeur === ':'
    && finDeLigneApres(flux, 3)
  ) {
    flux.avancer();
    flux.avancer();
    flux.avancer();
    return lireBlocTournees(flux, ligne);
  }

  // « planifier emploi du temps : » puis un bloc indenté (« du » est une liaison).
  if (
    estLeMot(token, 'planifier')
    && mot(flux, 'emploi', 1)
    && mot(flux, 'temps', 2)
    && flux.regarder(3).type === 'PONCTUATION' && flux.regarder(3).valeur === ':'
    && finDeLigneApres(flux, 4)
  ) {
    flux.avancer();
    flux.avancer();
    flux.avancer();
    flux.avancer();
    return lireBlocEmploiDuTemps(flux, ligne, outils);
  }

  // « affecter <sources> a <cibles> : » puis un bloc indenté (« a » est une liaison).
  if (estLeMot(token, 'affecter')) {
    const m = flux.marque();
    flux.avancer();
    if (commenceValeurOuParenthese(flux.actuel())) {
      const sources = lireListeChoisir(flux, outils);
      const aLiaison = flux.liaisonAvant()?.valeur === 'a';
      const aMot = estLeMot(flux.actuel(), 'a');
      if (aLiaison || aMot) {
        if (aMot) flux.avancer();
        if (commenceValeurOuParenthese(flux.actuel())) {
          const cibles = lireListeChoisir(flux, outils);
          if (flux.verifier('PONCTUATION', ':') && finDeLigneApres(flux, 1)) {
            flux.avancer();
            return lireBlocAffecter(flux, ligne, sources, cibles, outils);
          }
        }
      }
    }
    flux.revenir(m);
  }

  // « resoudre fichier modele "modeles/production.mps" [en au plus 30 secondes] ».
  if (estLeMot(token, 'resoudre') && mot(flux, 'fichier', 1) && mot(flux, 'modele', 2)) {
    flux.avancer();
    flux.avancer();
    flux.avancer();
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique('« resoudre fichier modele » attend le chemin du fichier .lp ou .mps entre guillemets : resoudre fichier modele "modeles/production.mps"', ligne);
    }
    const chemin = outils.facteurSeul(flux);
    let delai: Expression | undefined;
    if (estLeMot(flux.actuel(), 'en') && mot(flux, 'plus', 1)) {
      delai = lireDelai(flux);
    }
    return { type: 'OperationOptim', operation: 'fichierModele', chemin, ...(delai ? { delai } : {}), ligne };
  }

  // Dans un bloc « optimiser : » : « somme pour chaque p dans liste de <expr> » (ou « de 1 a n de <expr> »).
  if (pileDecisionsIndexees.length > 0 && estLeMot(token, 'somme') && mot(flux, 'pour', 1) && mot(flux, 'chaque', 2)) {
    return lireSommeOptim(flux, ligne, outils);
  }

  // Dans un bloc « optimiser : » : accès à une décision indexée « quantite de p » ou « flux de e, m ».
  if (pileDecisionsIndexees.length > 0 && (token.type === 'IDENTIFIANT' || (token.type === 'MOT_CLE' && !token.reserve))) {
    const nom = token.original ?? token.valeur;
    const arite = ariteDecisionCourante(nom);
    if (arite !== undefined && de(flux, 1) && commenceValeurOuParenthese(flux.regarder(1))) {
      flux.avancer();
      const index1 = outils.facteurSeul(flux);
      if (arite === 2 && flux.accepter('PONCTUATION', ',')) {
        const index2 = outils.facteurSeul(flux);
        return { type: 'AccesDecisionOptim', nom, index1, index2, ligne };
      }
      return { type: 'AccesDecisionOptim', nom, index1, ligne };
    }
  }

  return undefined;
}

/** Pré-scan sans avancer le flux pour connaître les décisions 1D/2D du bloc « optimiser : » avant de lire son corps. */
function recenserDecisionsIndexees(flux: FluxTokens): Map<string, 1 | 2> {
  const carte = new Map<string, 1 | 2>();
  let profondeur = 0;
  let debut = 0;
  while (flux.regarder(debut).type === 'FIN_LIGNE') debut++;
  if (flux.regarder(debut).type !== 'INDENT') return carte;
  profondeur = 1;
  for (let i = debut + 1; ; i++) {
    const t = flux.regarder(i);
    if (t.type === 'FIN_FICHIER') break;
    if (t.type === 'INDENT') {
      profondeur++;
      continue;
    }
    if (t.type === 'DEDENT') {
      profondeur--;
      if (profondeur <= 0) break;
      continue;
    }
    if (profondeur === 1 && estLeMot(t, 'choisir')) {
      const nomToken = flux.regarder(i + 1);
      if (nomToken.type === 'IDENTIFIANT' || (nomToken.type === 'MOT_CLE' && !nomToken.reserve)) {
        const nom = nomToken.original ?? nomToken.valeur;
        if (estLeMot(flux.regarder(i + 2), 'pour') && estLeMot(flux.regarder(i + 3), 'chaque')) {
          // Cherche « et chaque » ou « et pour chaque » avant « ( » sur la même ligne.
          let est2D = false;
          for (let j = i + 4; ; j++) {
            const u = flux.regarder(j);
            if (u.type === 'FIN_LIGNE' || u.type === 'FIN_FICHIER' || (u.type === 'PONCTUATION' && u.valeur === '(')) break;
            if (estLeMot(u, 'et') && (estLeMot(flux.regarder(j + 1), 'chaque') || (estLeMot(flux.regarder(j + 1), 'pour') && estLeMot(flux.regarder(j + 2), 'chaque')))) {
              est2D = true;
              break;
            }
          }
          carte.set(nom, est2D ? 2 : 1);
        }
      }
    }
  }
  return carte;
}

function lireBlocOptimiser(flux: FluxTokens, ligne: number, outils: OutilsOptim): BlocOptimiser {
  const decisions: DecisionOptim[] = [];
  let objectif: BlocOptimiser['objectif'];
  let objectifEnDouble: number | undefined;
  const contraintes: ContrainteOptim[] = [];
  let delai: Expression | undefined;
  let delaiEnDouble: number | undefined;

  const indexees = recenserDecisionsIndexees(flux);
  pileDecisionsIndexees.push(indexees);
  try {
    chaqueLigne(flux, () => {
      const t = flux.actuel();
      if (estLeMot(t, 'choisir')) {
        decisions.push(lireChoisir(flux, outils));
        return;
      }
      if (estLeMot(t, 'maximiser') || estLeMot(t, 'minimiser')) {
        const sens = estLeMot(t, 'maximiser') ? 'maximiser' : 'minimiser';
        flux.avancer();
        const expression = analyserExpression(flux);
        if (objectif) {
          objectifEnDouble = t.ligne;
        } else {
          objectif = { sens, expression, ligne: t.ligne };
        }
        return;
      }
      if (estLeMot(t, 'contrainte')) {
        contraintes.push(lireContrainte(flux, outils));
        return;
      }
      if (estLeMot(t, 'pour') && mot(flux, 'chaque', 1)) {
        contraintes.push(lireBoucleContraintes(flux, outils));
        return;
      }
      if (estLeMot(t, 'en') && mot(flux, 'plus', 1)) {
        const lu = lireDelai(flux);
        if (delai) {
          delaiEnDouble = t.ligne;
        } else {
          delai = lu;
        }
        return;
      }
      throw new ErreurSyntaxique(
        'dans « optimiser : », on écrit « choisir … », « maximiser … » ou « minimiser … », « contrainte … », « pour chaque … : » ou « en au plus … secondes ».',
        t.ligne,
      );
    });
  } finally {
    pileDecisionsIndexees.pop();
  }

  return {
    type: 'OperationOptim',
    operation: 'optimiser',
    decisions,
    ...(objectif ? { objectif } : {}),
    ...(objectifEnDouble !== undefined ? { objectifEnDouble } : {}),
    contraintes,
    ...(delai ? { delai } : {}),
    ...(delaiEnDouble !== undefined ? { delaiEnDouble } : {}),
    ligne,
  };
}

/** Lit le nom d'une liste/tableau dans « pour chaque p dans <liste> (domaine) » sans avaler « (domaine) » comme appel. */
function lireListeChoisir(flux: FluxTokens, outils: OutilsOptim): Expression {
  const t = flux.actuel();
  if (t.type === 'IDENTIFIANT' || (t.type === 'MOT_CLE' && !t.reserve)) {
    const suivant = flux.regarder(1);
    if (suivant.type === 'PONCTUATION' && suivant.valeur === '(') {
      flux.avancer();
      return { type: 'Reference', nom: t.original ?? t.valeur, ligne: t.ligne };
    }
    if (suivant.type === 'PONCTUATION' && suivant.valeur === '.') {
      flux.avancer();
      let expr: Expression = { type: 'Reference', nom: t.original ?? t.valeur, ligne: t.ligne };
      while (flux.verifier('PONCTUATION', '.')) {
        flux.avancer();
        const champ = flux.attendreNom('le nom du champ');
        expr = { type: 'AccesChamp', objet: expr, champ: champ.nom, ligne: champ.ligne };
      }
      return expr;
    }
  }
  return outils.facteur(flux);
}

function lireChoisir(flux: FluxTokens, outils: OutilsOptim): DecisionOptim {
  const debut = flux.avancer(); // « choisir »
  const nom = flux.attendreNom('le nom de la décision (choisir chaises (nombre entier entre 0 et 100))').nom;

  let index1: DecisionOptim['index1'];
  let index2: DecisionOptim['index2'];

  if (estLeMot(flux.actuel(), 'pour')) {
    flux.avancer();
    if (!estLeMot(flux.actuel(), 'chaque')) {
      throw new ErreurSyntaxique('après « pour », on écrit « chaque » : choisir quantite pour chaque p dans catalogue (…)', flux.actuel().ligne);
    }
    flux.avancer();
    const var1 = flux.attendreNom('le nom de l’élément parcouru (choisir quantite pour chaque p dans catalogue (…))').nom;
    flux.attendre('MOT_CLE', 'dans', '« dans » suivi de la liste ou du tableau (choisir quantite pour chaque p dans catalogue (…))');
    const liste1 = lireListeChoisir(flux, outils);
    index1 = { variable: var1, liste: liste1 };

    if (estLeMot(flux.actuel(), 'et')) {
      flux.avancer();
      if (estLeMot(flux.actuel(), 'pour')) flux.avancer();
      if (!estLeMot(flux.actuel(), 'chaque')) {
        throw new ErreurSyntaxique('pour une décision à deux entrées, on écrit : choisir flux pour chaque e dans origines et chaque m dans destinations (…)', flux.actuel().ligne);
      }
      flux.avancer();
      const var2 = flux.attendreNom('le nom du second élément parcouru (et chaque m dans destinations)').nom;
      flux.attendre('MOT_CLE', 'dans', '« dans » suivi de la seconde liste (et chaque m dans destinations)');
      const liste2 = lireListeChoisir(flux, outils);
      index2 = { variable: var2, liste: liste2 };
    }
  }

  flux.attendre('PONCTUATION', '(', `le domaine de « ${nom} » entre parenthèses, par exemple : (nombre entier entre 0 et 100) ou (booleen)`);
  let sorte: DecisionOptim['sorte'];
  let min: Expression | undefined;
  let max: Expression | undefined;

  if (estLeMot(flux.actuel(), 'booleen')) {
    flux.avancer();
    sorte = 'booleen';
  } else if (estLeMot(flux.actuel(), 'nombre')) {
    flux.avancer();
    if (estLeMot(flux.actuel(), 'entier')) {
      flux.avancer();
      sorte = 'entier';
    } else {
      sorte = 'nombre';
    }
    // Bornes facultatives : « entre a et b », « au moins a », « au plus b » (et « au moins a et au plus b »).
    if (estLeMot(flux.actuel(), 'entre')) {
      flux.avancer();
      min = analyserExpression(flux);
      flux.attendre('MOT_CLE', 'et', `« et » entre les deux bornes de « ${nom} » : (nombre entre 0 et 100)`);
      max = analyserExpression(flux);
    } else {
      for (let i = 0; i < 2; i++) {
        if (estLeMot(flux.actuel(), 'moins') && min === undefined) {
          flux.avancer();
          min = analyserExpression(flux);
        } else if (estLeMot(flux.actuel(), 'plus') && max === undefined) {
          flux.avancer();
          max = analyserExpression(flux);
        } else {
          break;
        }
        if (estLeMot(flux.actuel(), 'et') && (mot(flux, 'moins', 1) || mot(flux, 'plus', 1))) {
          flux.avancer();
        } else {
          break;
        }
      }
    }
  } else {
    throw new ErreurSyntaxique(
      `le domaine d’une décision commence par « nombre », « nombre entier » ou « booleen » (par exemple : choisir ${nom} (nombre entier entre 0 et 100)).`,
      flux.actuel().ligne,
    );
  }

  flux.attendre('PONCTUATION', ')', `la parenthèse fermante « ) » après le domaine de « ${nom} »`);
  return {
    nom,
    ...(index1 ? { index1 } : {}),
    ...(index2 ? { index2 } : {}),
    sorte,
    ...(min ? { min } : {}),
    ...(max ? { max } : {}),
    ligne: debut.ligne,
  };
}

function estDifferentMot(t: Token): boolean {
  return estLeMot(t, 'different') || estLeMot(t, 'differents') || estLeMot(t, 'differentes');
}

function lireContrainte(flux: FluxTokens, outils: OutilsOptim): ContrainteOptim {
  const debut = flux.avancer(); // « contrainte »
  const t = flux.actuel();

  // « contrainte tous differents pour chaque t dans liste : expr » ou « contrainte tous differents parmi [...] ».
  if ((estLeMot(t, 'tous') || estLeMot(t, 'toutes')) && estDifferentMot(flux.regarder(1))) {
    return lireTousDifferents(flux, debut.ligne, outils);
  }

  // « contrainte si <condition> alors <condition> ».
  if (estLeMot(t, 'si')) {
    return lireImplication(flux, debut.ligne);
  }

  // « contrainte au moins k parmi [...] » / « au plus k parmi [...] » / « exactement k parmi [...] ».
  if (
    estLeMot(t, 'exactement')
    || (flux.liaisonAvant()?.valeur === 'au' && (estLeMot(t, 'moins') || estLeMot(t, 'plus')))
  ) {
    return lireCardinalite(flux, debut.ligne);
  }

  const gauche = analyserExpression(flux);
  const operateur = lireComparateurContrainte(flux, debut.ligne);
  const droite = analyserExpression(flux);
  return { genre: 'lineaire', gauche, operateur, droite, ligne: debut.ligne };
}

function lireTousDifferents(flux: FluxTokens, ligne: number, outils: OutilsOptim): Extract<ContrainteOptim, { genre: 'tousDifferents' }> {
  flux.avancer(); // « tous » / « toutes »
  flux.avancer(); // « differents »
  if (estLeMot(flux.actuel(), 'parmi')) {
    flux.avancer();
    flux.attendre('PONCTUATION', '[', 'une liste entre crochets après « tous differents parmi » : contrainte tous differents parmi [x, y, z]');
    const elements: Expression[] = [];
    if (!flux.verifier('PONCTUATION', ']')) {
      for (;;) {
        elements.push(analyserExpression(flux));
        if (!flux.accepter('PONCTUATION', ',')) break;
      }
    }
    flux.attendre('PONCTUATION', ']', '« ] » à la fin de « tous differents parmi […] »');
    return { genre: 'tousDifferents', elements, ligne };
  }
  if (estLeMot(flux.actuel(), 'pour') && mot(flux, 'chaque', 1)) {
    flux.avancer();
    flux.avancer();
    const variable = flux.attendreNom('le nom de l’élément dans « tous differents pour chaque t dans … : … »').nom;
    let liste: Expression | undefined;
    let borneDebut: Expression | undefined;
    let borneFin: Expression | undefined;
    if (flux.liaisonA(0)?.valeur === 'de' && !flux.verifier('MOT_CLE', 'dans')) {
      borneDebut = outils.facteurSeul(flux);
      if (flux.liaisonA(0)?.valeur !== 'a' && !estLeMot(flux.actuel(), 'a')) {
        throw new ErreurSyntaxique('on écrit : tous differents pour chaque i de 1 a n : …', ligne);
      }
      if (estLeMot(flux.actuel(), 'a')) flux.avancer();
      borneFin = outils.facteurSeul(flux);
    } else {
      flux.attendre('MOT_CLE', 'dans', '« dans » suivi de la liste (tous differents pour chaque t dans taches : …)');
      liste = analyserExpression(flux);
    }
    flux.attendre('PONCTUATION', ':', '« : » suivi de l’expression dans « tous differents pour chaque … : … »');
    const corps = analyserExpression(flux);
    return {
      genre: 'tousDifferents',
      variable,
      ...(liste ? { liste } : { debut: borneDebut, fin: borneFin }),
      corps,
      ligne,
    };
  }
  throw new ErreurSyntaxique(
    'après « tous differents », on écrit « pour chaque t dans liste : … » ou « parmi [x, y, z] ».',
    flux.actuel().ligne,
  );
}

function lireImplication(flux: FluxTokens, ligne: number): Extract<ContrainteOptim, { genre: 'implication' }> {
  flux.avancer(); // « si »
  const condition = lireConditionOu(flux);
  if (!estLeMot(flux.actuel(), 'alors')) {
    throw new ErreurSyntaxique('dans une contrainte logique, on écrit « alors » après la condition : contrainte si <condition> alors <condition>', flux.actuel().ligne);
  }
  flux.avancer();
  const consequence = lireConditionOu(flux);
  return { genre: 'implication', condition, consequence, ligne };
}

function lireCardinalite(flux: FluxTokens, ligne: number): Extract<ContrainteOptim, { genre: 'cardinalite' }> {
  const t = flux.avancer();
  const mode: 'auMoins' | 'auPlus' | 'exactement' = estLeMot(t, 'exactement')
    ? 'exactement'
    : estLeMot(t, 'moins')
      ? 'auMoins'
      : 'auPlus';
  const seuil = analyserExpression(flux);
  if (!estLeMot(flux.actuel(), 'parmi')) {
    throw new ErreurSyntaxique('on écrit « parmi […] » après le nombre : contrainte au moins 2 parmi [a, b, c]', flux.actuel().ligne);
  }
  flux.avancer();
  flux.attendre('PONCTUATION', '[', 'une liste entre crochets après « parmi » : contrainte au moins 2 parmi [a, b, c]');
  const elements: ConditionOptim[] = [];
  if (!flux.verifier('PONCTUATION', ']')) {
    for (;;) {
      elements.push(lireConditionOu(flux));
      if (!flux.accepter('PONCTUATION', ',')) break;
    }
  }
  flux.attendre('PONCTUATION', ']', '« ] » à la fin de la liste après « parmi »');
  return { genre: 'cardinalite', mode, seuil, elements, ligne };
}

function lireConditionOu(flux: FluxTokens): ConditionOptim {
  let gauche = lireConditionEt(flux);
  while (estLeMot(flux.actuel(), 'ou')) {
    const l = flux.avancer().ligne;
    const droite = lireConditionEt(flux);
    gauche = { genre: 'ou', gauche, droite, ligne: l };
  }
  return gauche;
}

function lireConditionEt(flux: FluxTokens): ConditionOptim {
  let gauche = lireConditionAtome(flux);
  while (estLeMot(flux.actuel(), 'et')) {
    const l = flux.avancer().ligne;
    const droite = lireConditionAtome(flux);
    gauche = { genre: 'et', gauche, droite, ligne: l };
  }
  return gauche;
}

function lireConditionAtome(flux: FluxTokens): ConditionOptim {
  const t = flux.actuel();
  if (estLeMot(t, 'non')) {
    flux.avancer();
    return { genre: 'non', valeur: lireConditionAtome(flux), ligne: t.ligne };
  }
  if (flux.verifier('PONCTUATION', '(')) {
    const m = flux.marque();
    flux.avancer();
    try {
      const dedans = lireConditionOu(flux);
      if (flux.accepter('PONCTUATION', ')')) {
        const suiv = flux.actuel();
        const suiteArith = (suiv.type === 'PONCTUATION' && ['+', '-', '*', '/'].includes(suiv.valeur))
          || estLeMot(suiv, 'est');
        if (!suiteArith) return dedans;
      }
    } catch {
      // C'était une expression parenthésée dans une comparaison (ex. (a + b) est egal a 5).
    }
    flux.revenir(m);
  }
  const gauche = analyserExpression(flux);
  if (flux.verifier('MOT_CLE', 'est')) {
    const negLiaison = flux.liaisonAvant()?.valeur === 'n';
    flux.avancer(); // « est »
    let inverser = negLiaison;
    if (estLeMot(flux.actuel(), 'pas')) {
      flux.avancer();
      inverser = true;
    }
    if (estLeMot(flux.actuel(), 'vrai')) {
      flux.avancer();
      const base: ConditionOptim = { genre: 'booleen', valeur: gauche, ligne: t.ligne };
      return inverser ? { genre: 'non', valeur: base, ligne: t.ligne } : base;
    }
    if (estLeMot(flux.actuel(), 'faux')) {
      flux.avancer();
      const base: ConditionOptim = { genre: 'booleen', valeur: gauche, ligne: t.ligne };
      return inverser ? base : { genre: 'non', valeur: base, ligne: t.ligne };
    }
    let operateur: OperateurConditionOptim;
    if (estDifferentMot(flux.actuel())) {
      flux.avancer();
      operateur = inverser ? '=' : '!=';
    } else {
      const m = flux.marque();
      const u = flux.actuel();
      if (estLeMot(u, 'egal')) {
        flux.avancer();
        operateur = inverser ? '!=' : '=';
      } else if (estLeMot(u, 'inferieur')) {
        flux.avancer();
        if (estLeMot(flux.actuel(), 'ou') && mot(flux, 'egal', 1)) {
          flux.avancer(); flux.avancer();
          operateur = inverser ? '>' : '<=';
        } else {
          operateur = inverser ? '>=' : '<';
        }
      } else if (estLeMot(u, 'superieur')) {
        flux.avancer();
        if (estLeMot(flux.actuel(), 'ou') && mot(flux, 'egal', 1)) {
          flux.avancer(); flux.avancer();
          operateur = inverser ? '<' : '>=';
        } else {
          operateur = inverser ? '<=' : '>';
        }
      } else if (estLeMot(u, 'plus') && (mot(flux, 'petit', 1) || mot(flux, 'grand', 1))) {
        const petit = mot(flux, 'petit', 1);
        flux.avancer(); flux.avancer();
        if (estLeMot(flux.actuel(), 'ou') && mot(flux, 'egal', 1)) {
          flux.avancer(); flux.avancer();
          operateur = petit ? (inverser ? '>' : '<=') : (inverser ? '<' : '>=');
        } else {
          if (estLeMot(flux.actuel(), 'que')) flux.avancer();
          operateur = petit ? (inverser ? '>=' : '<') : (inverser ? '<=' : '>');
        }
      } else {
        flux.revenir(m);
        throw new ErreurSyntaxique(
          'dans une condition de « optimiser : », on compare avec « est egal a », « est different de », « est inferieur ou egal a », « est superieur ou egal a », « est vrai » ou « est faux ».',
          u.ligne,
        );
      }
    }
    const droite = analyserExpression(flux);
    if (droite.type === 'Booleen' && (operateur === '=' || operateur === '!=')) {
      const base: ConditionOptim = { genre: 'booleen', valeur: gauche, ligne: t.ligne };
      const vraiAttendu = operateur === '=' ? droite.valeur : !droite.valeur;
      return vraiAttendu ? base : { genre: 'non', valeur: base, ligne: t.ligne };
    }
    return { genre: 'comparaison', gauche, operateur, droite, ligne: t.ligne };
  }
  return { genre: 'booleen', valeur: gauche, ligne: t.ligne };
}

function lireComparateurContrainte(flux: FluxTokens, ligne: number): OperateurContrainteOptim {
  if (!flux.accepter('MOT_CLE', 'est')) {
    throw new ErreurSyntaxique(
      'une contrainte compare deux expressions avec « est inferieur ou egal a », « est superieur ou egal a » ou « est egal a ».',
      ligne,
    );
  }
  const t = flux.actuel();
  if (estLeMot(t, 'egal')) {
    flux.avancer();
    return '=';
  }
  if (estLeMot(t, 'inferieur')) {
    flux.avancer();
    if (estLeMot(flux.actuel(), 'ou') && mot(flux, 'egal', 1)) {
      flux.avancer();
      flux.avancer();
      return '<=';
    }
    return '<';
  }
  if (estLeMot(t, 'superieur')) {
    flux.avancer();
    if (estLeMot(flux.actuel(), 'ou') && mot(flux, 'egal', 1)) {
      flux.avancer();
      flux.avancer();
      return '>=';
    }
    return '>';
  }
  if (estLeMot(t, 'plus') && (mot(flux, 'petit', 1) || mot(flux, 'grand', 1))) {
    const petit = mot(flux, 'petit', 1);
    flux.avancer();
    flux.avancer();
    if (estLeMot(flux.actuel(), 'ou') && mot(flux, 'egal', 1)) {
      flux.avancer();
      flux.avancer();
      return petit ? '<=' : '>=';
    }
    if (estLeMot(flux.actuel(), 'que')) flux.avancer();
    return petit ? '<' : '>';
  }
  throw new ErreurSyntaxique(
    'une contrainte compare deux expressions avec « est inferieur ou egal a », « est superieur ou egal a » ou « est egal a ».',
    t.ligne,
  );
}

function lireBoucleContraintes(flux: FluxTokens, outils: OutilsOptim): Extract<ContrainteOptim, { genre: 'boucle' }> {
  const debut = flux.avancer(); // « pour »
  flux.avancer(); // « chaque »
  const variable = flux.attendreNom('le nom de l’élément parcouru dans « pour chaque … »').nom;
  let liste: Expression | undefined;
  let borneDebut: Expression | undefined;
  let borneFin: Expression | undefined;

  if (flux.liaisonA(0)?.valeur === 'de' && !flux.verifier('MOT_CLE', 'dans')) {
    borneDebut = analyserExpression(flux);
    if (flux.liaisonA(0)?.valeur !== 'a' && !estLeMot(flux.actuel(), 'a')) {
      throw new ErreurSyntaxique('on écrit : pour chaque i de 1 a n : (le début, « a », puis la fin)', debut.ligne);
    }
    if (estLeMot(flux.actuel(), 'a')) flux.avancer();
    borneFin = analyserExpression(flux);
  } else {
    flux.attendre('MOT_CLE', 'dans', '« dans » suivi de la liste à parcourir, ou « de 1 a n »');
    liste = analyserExpression(flux);
  }
  flux.attendre('PONCTUATION', ':', '« : » pour ouvrir le bloc de contraintes de « pour chaque »');

  const corps: ContrainteOptim[] = [];
  chaqueLigne(flux, () => {
    const t = flux.actuel();
    if (estLeMot(t, 'contrainte')) {
      corps.push(lireContrainte(flux, outils));
      return;
    }
    if (estLeMot(t, 'pour') && mot(flux, 'chaque', 1)) {
      corps.push(lireBoucleContraintes(flux, outils));
      return;
    }
    throw new ErreurSyntaxique('dans une boucle de « optimiser : », on écrit des lignes « contrainte … » ou un autre « pour chaque … : ».', t.ligne);
  });

  return {
    genre: 'boucle',
    variable,
    ...(liste ? { liste } : { debut: borneDebut, fin: borneFin }),
    corps,
    ligne: debut.ligne,
  };
}

function lireSommeOptim(flux: FluxTokens, ligne: number, outils: OutilsOptim): SommeOptim {
  flux.avancer(); // « somme »
  flux.avancer(); // « pour »
  flux.avancer(); // « chaque »
  const variable = flux.attendreNom('le nom de l’élément dans « somme pour chaque p dans liste de … »').nom;
  let liste: Expression | undefined;
  let debut: Expression | undefined;
  let fin: Expression | undefined;

  if (flux.liaisonA(0)?.valeur === 'de' && !flux.verifier('MOT_CLE', 'dans')) {
    debut = outils.facteurSeul(flux);
    if (flux.liaisonA(0)?.valeur !== 'a' && !estLeMot(flux.actuel(), 'a')) {
      throw new ErreurSyntaxique('on écrit : somme pour chaque i de 1 a n de …', ligne);
    }
    if (estLeMot(flux.actuel(), 'a')) flux.avancer();
    fin = outils.facteurSeul(flux);
  } else {
    flux.attendre('MOT_CLE', 'dans', '« dans » suivi de la liste (somme pour chaque p dans catalogue de …)');
    liste = lireListeChoisir(flux, outils);
  }

  if (!de(flux, 0)) {
    throw new ErreurSyntaxique('« de » suivi du terme à additionner : somme pour chaque p dans catalogue de p.marge * (quantite de p)', flux.actuel().ligne);
  }
  const corps = analyserExpression(flux);
  return {
    type: 'SommeOptim',
    variable,
    ...(liste ? { liste } : { debut, fin }),
    corps,
    ligne,
  };
}

function lireDelai(flux: FluxTokens): Expression {
  const debut = flux.avancer(); // « en »
  flux.avancer(); // « plus » (après la liaison « au »)
  const expr = analyserExpression(flux);
  // « en au plus 5 secondes » : analyserExpression lit déjà « 5 secondes » comme une Mesure ;
  // « en au plus delai secondes » : on consomme le mot « secondes » qui suit la variable.
  if (expr.type !== 'Mesure') {
    const t = flux.actuel();
    if (estLeMot(t, 'seconde') || estLeMot(t, 'secondes')) {
      flux.avancer();
    } else {
      throw new ErreurSyntaxique('le délai s’écrit en secondes : en au plus 5 secondes', debut.ligne);
    }
  }
  return expr;
}

function lireBlocTournees(flux: FluxTokens, ligne: number): BlocTournees {
  let depot: Expression | undefined;
  let arrets: Expression | undefined;
  let nbVehicules: Expression | undefined;
  let capaciteUniforme: Expression | undefined;
  let capacitesListe: Expression | undefined;
  let distances: Expression | undefined;
  let durees: Expression | undefined;
  let champDemande: { nom: string; ligne: number } | undefined;
  let champFenetreDebut: { nom: string; ligne: number } | undefined;
  let champFenetreFin: { nom: string; ligne: number } | undefined;
  let dureeService: Expression | undefined;
  let sansRetourAuDepot = false;
  let coutFixeVehicule: Expression | undefined;
  let delai: Expression | undefined;
  let delaiEnDouble: number | undefined;

  chaqueLigne(flux, () => {
    const t = flux.actuel();
    if (estLeMot(t, 'depot')) {
      flux.avancer();
      depot = analyserExpression(flux);
      return;
    }
    if (estLeMot(t, 'arrets') || estLeMot(t, 'arret')) {
      flux.avancer();
      arrets = analyserExpression(flux);
      return;
    }
    if (estLeMot(t, 'vehicules') || estLeMot(t, 'vehicule')) {
      flux.avancer();
      if (estLeMot(flux.actuel(), 'avec')) {
        flux.avancer();
        if (!estLeMot(flux.actuel(), 'capacites') && !estLeMot(flux.actuel(), 'capacite')) {
          throw new ErreurSyntaxique('après « vehicules avec », on écrit « capacites [20, 35] ».', flux.actuel().ligne);
        }
        flux.avancer();
        capacitesListe = analyserExpression(flux);
        return;
      }
      nbVehicules = analyserExpression(flux);
      if (estLeMot(flux.actuel(), 'avec')) {
        flux.avancer();
        if (!estLeMot(flux.actuel(), 'capacite') && !estLeMot(flux.actuel(), 'capacites')) {
          throw new ErreurSyntaxique('après « vehicules N avec », on écrit « capacite 25 ».', flux.actuel().ligne);
        }
        flux.avancer();
        capaciteUniforme = analyserExpression(flux);
      }
      return;
    }
    if (estLeMot(t, 'distances') || estLeMot(t, 'distance')) {
      flux.avancer();
      distances = analyserExpression(flux);
      return;
    }
    if (estLeMot(t, 'durees')) {
      flux.avancer();
      durees = analyserExpression(flux);
      return;
    }
    if (estLeMot(t, 'demande')) {
      flux.avancer();
      const ch = flux.attendreNom('le nom du champ de demande sur les clients (demande colis)');
      champDemande = { nom: ch.nom, ligne: ch.ligne };
      return;
    }
    if (estLeMot(t, 'fenetres') || estLeMot(t, 'fenetre')) {
      flux.avancer();
      const chDeb = flux.attendreNom('le champ d’ouverture des fenêtres horaires (fenetres de ouverture a fermeture)');
      if (flux.liaisonAvant()?.valeur !== 'a' && !estLeMot(flux.actuel(), 'a')) {
        throw new ErreurSyntaxique('on écrit : fenetres de ouverture a fermeture (avec « a » entre les deux champs)', t.ligne);
      }
      if (estLeMot(flux.actuel(), 'a')) flux.avancer();
      const chFin = flux.attendreNom('le champ de fermeture des fenêtres horaires (fenetres de ouverture a fermeture)');
      champFenetreDebut = { nom: chDeb.nom, ligne: chDeb.ligne };
      champFenetreFin = { nom: chFin.nom, ligne: chFin.ligne };
      return;
    }
    if (estLeMot(t, 'duree') && mot(flux, 'service', 1)) {
      flux.avancer();
      flux.avancer();
      dureeService = analyserExpression(flux);
      return;
    }
    if (estLeMot(t, 'sans') && mot(flux, 'retour', 1) && mot(flux, 'depot', 2)) {
      flux.avancer();
      flux.avancer();
      flux.avancer();
      sansRetourAuDepot = true;
      return;
    }
    if (estLeMot(t, 'cout') && mot(flux, 'fixe', 1)) {
      flux.avancer();
      flux.avancer();
      coutFixeVehicule = analyserExpression(flux);
      if (!estLeMot(flux.actuel(), 'par') || !(mot(flux, 'vehicule', 1) || mot(flux, 'vehicules', 1))) {
        throw new ErreurSyntaxique('on écrit : cout fixe 50 par vehicule', t.ligne);
      }
      flux.avancer();
      flux.avancer();
      return;
    }
    if (estLeMot(t, 'en') && mot(flux, 'plus', 1)) {
      const lu = lireDelai(flux);
      if (delai) delaiEnDouble = t.ligne;
      else delai = lu;
      return;
    }
    throw new ErreurSyntaxique(
      'dans « planifier tournees : », on écrit « depot », « arrets », « vehicules », « distances », « durees », « demande », « fenetres de … a … », « duree de service », « sans retour au depot », « cout fixe … par vehicule » ou « en au plus … secondes ».',
      t.ligne,
    );
  });

  return {
    type: 'OperationOptim',
    operation: 'tournees',
    ...(depot ? { depot } : {}),
    ...(arrets ? { arrets } : {}),
    ...(nbVehicules ? { nbVehicules } : {}),
    ...(capaciteUniforme ? { capaciteUniforme } : {}),
    ...(capacitesListe ? { capacitesListe } : {}),
    ...(distances ? { distances } : {}),
    ...(durees ? { durees } : {}),
    ...(champDemande ? { champDemande } : {}),
    ...(champFenetreDebut ? { champFenetreDebut } : {}),
    ...(champFenetreFin ? { champFenetreFin } : {}),
    ...(dureeService ? { dureeService } : {}),
    sansRetourAuDepot,
    ...(coutFixeVehicule ? { coutFixeVehicule } : {}),
    ...(delai ? { delai } : {}),
    ...(delaiEnDouble !== undefined ? { delaiEnDouble } : {}),
    ligne,
  };
}

function lireBlocEmploiDuTemps(flux: FluxTokens, ligne: number, outils: OutilsOptim): BlocEmploiDuTemps {
  let taches: Expression | undefined;
  let champDuree: { nom: string; ligne: number } | undefined;
  let champRessource: { nom: string; ligne: number } | undefined;
  let champDebutTot: { nom: string; ligne: number } | undefined;
  let champFinTard: { nom: string; ligne: number } | undefined;
  let horizon: Expression | undefined;
  const ordres: { avant: Expression; apres: Expression; ligne: number }[] = [];
  const ordresListes: Expression[] = [];
  const indispos: { ressource: Expression; debut: Expression; fin: Expression; ligne: number }[] = [];
  let objectif: 'duree' | 'retards' | undefined;
  let objectifEnDouble: number | undefined;
  let delai: Expression | undefined;
  let delaiEnDouble: number | undefined;

  chaqueLigne(flux, () => {
    const t = flux.actuel();
    if (estLeMot(t, 'taches') || estLeMot(t, 'tache')) {
      flux.avancer();
      taches = lireListeChoisir(flux, outils);
      if (!estLeMot(flux.actuel(), 'avec')) {
        throw new ErreurSyntaxique('après « taches <liste> », on écrit « avec duree <champ> et ressource <champ> ».', flux.actuel().ligne);
      }
      flux.avancer();
      for (;;) {
        const u = flux.actuel();
        if (estLeMot(u, 'duree')) {
          flux.avancer();
          const ch = flux.attendreNom('le nom du champ de durée sur les tâches (avec duree duree)');
          champDuree = { nom: ch.nom, ligne: ch.ligne };
        } else if (estLeMot(u, 'ressource')) {
          flux.avancer();
          const ch = flux.attendreNom('le nom du champ de ressource sur les tâches (et ressource poste)');
          champRessource = { nom: ch.nom, ligne: ch.ligne };
        } else if (estLeMot(u, 'debut') && mot(flux, 'plus', 1) && mot(flux, 'tot', 2)) {
          flux.avancer(); flux.avancer(); flux.avancer();
          const ch = flux.attendreNom('le nom du champ de début au plus tôt');
          champDebutTot = { nom: ch.nom, ligne: ch.ligne };
        } else if (estLeMot(u, 'fin') && mot(flux, 'plus', 1) && mot(flux, 'tard', 2)) {
          flux.avancer(); flux.avancer(); flux.avancer();
          const ch = flux.attendreNom('le nom du champ de fin au plus tard');
          champFinTard = { nom: ch.nom, ligne: ch.ligne };
        } else {
          throw new ErreurSyntaxique('dans « taches … avec … », on attend « duree <champ> », « ressource <champ> », « debut au plus tot <champ> » ou « fin au plus tard <champ> ».', u.ligne);
        }
        if (estLeMot(flux.actuel(), 'et')) {
          flux.avancer();
          continue;
        }
        break;
      }
      return;
    }
    if (estLeMot(t, 'horizon')) {
      flux.avancer();
      horizon = analyserExpression(flux);
      return;
    }
    if (estLeMot(t, 'ordre')) {
      flux.avancer();
      const lu = outils.facteurSeul(flux);
      if (lu.type === 'TexteAvant') {
        ordres.push({ avant: lu.valeur, apres: lu.repere, ligne: t.ligne });
        return;
      }
      if (!estLeMot(flux.actuel(), 'avant')) {
        throw new ErreurSyntaxique('on écrit : ordre "A" avant "B"', flux.actuel().ligne);
      }
      flux.avancer();
      const apres = analyserExpression(flux);
      ordres.push({ avant: lu, apres, ligne: t.ligne });
      return;
    }
    if (estLeMot(t, 'ordres')) {
      flux.avancer();
      ordresListes.push(analyserExpression(flux));
      return;
    }
    if (estLeMot(t, 'indisponible')) {
      flux.avancer();
      const ressource = outils.facteurSeul(flux);
      if (flux.liaisonAvant()?.valeur !== 'de' && !estLeMot(flux.actuel(), 'de')) {
        throw new ErreurSyntaxique('on écrit : indisponible "poste" de 60 a 90', t.ligne);
      }
      if (estLeMot(flux.actuel(), 'de')) flux.avancer();
      const debut = outils.facteurSeul(flux);
      if (flux.liaisonAvant()?.valeur !== 'a' && !estLeMot(flux.actuel(), 'a')) {
        throw new ErreurSyntaxique('on écrit : indisponible "poste" de 60 a 90', t.ligne);
      }
      if (estLeMot(flux.actuel(), 'a')) flux.avancer();
      const fin = analyserExpression(flux);
      indispos.push({ ressource, debut, fin, ligne: t.ligne });
      return;
    }
    if (estLeMot(t, 'minimiser')) {
      flux.avancer();
      let lu: 'duree' | 'retards';
      if (estLeMot(flux.actuel(), 'duree') && (mot(flux, 'totale', 1) || mot(flux, 'total', 1))) {
        flux.avancer(); flux.avancer();
        lu = 'duree';
      } else if (estLeMot(flux.actuel(), 'retards') || estLeMot(flux.actuel(), 'retard')) {
        flux.avancer();
        lu = 'retards';
      } else {
        throw new ErreurSyntaxique('dans « planifier emploi du temps : », on écrit « minimiser duree totale » ou « minimiser retards ».', flux.actuel().ligne);
      }
      if (objectif) objectifEnDouble = t.ligne;
      else objectif = lu;
      return;
    }
    if (estLeMot(t, 'en') && mot(flux, 'plus', 1)) {
      const lu = lireDelai(flux);
      if (delai) delaiEnDouble = t.ligne;
      else delai = lu;
      return;
    }
    throw new ErreurSyntaxique(
      'dans « planifier emploi du temps : », on écrit « taches … avec … », « horizon … », « ordre … avant … », « ordres … », « indisponible … de … a … », « minimiser duree totale / retards » ou « en au plus … secondes ».',
      t.ligne,
    );
  });

  return {
    type: 'OperationOptim',
    operation: 'emploiDuTemps',
    ...(taches ? { taches } : {}),
    ...(champDuree ? { champDuree } : {}),
    ...(champRessource ? { champRessource } : {}),
    ...(champDebutTot ? { champDebutTot } : {}),
    ...(champFinTard ? { champFinTard } : {}),
    ...(horizon ? { horizon } : {}),
    ordres,
    ordresListes,
    indispos,
    ...(objectif ? { objectif } : {}),
    ...(objectifEnDouble !== undefined ? { objectifEnDouble } : {}),
    ...(delai ? { delai } : {}),
    ...(delaiEnDouble !== undefined ? { delaiEnDouble } : {}),
    ligne,
  };
}

function lireConditionAffecterOu(flux: FluxTokens, outils: OutilsOptim): ConditionAffecter {
  let g = lireConditionAffecterEt(flux, outils);
  while (estLeMot(flux.actuel(), 'ou')) {
    const l = flux.avancer().ligne;
    const d = lireConditionAffecterEt(flux, outils);
    g = { genre: 'ou', gauche: g, droite: d, ligne: l };
  }
  return g;
}

function lireConditionAffecterEt(flux: FluxTokens, outils: OutilsOptim): ConditionAffecter {
  let g = lireConditionAffecterAtome(flux, outils);
  while (estLeMot(flux.actuel(), 'et')) {
    const l = flux.avancer().ligne;
    const d = lireConditionAffecterAtome(flux, outils);
    g = { genre: 'et', gauche: g, droite: d, ligne: l };
  }
  return g;
}

function lireConditionAffecterAtome(flux: FluxTokens, outils: OutilsOptim): ConditionAffecter {
  const t = flux.actuel();
  if (estLeMot(t, 'non')) {
    flux.avancer();
    return { genre: 'non', valeur: lireConditionAffecterAtome(flux, outils), ligne: t.ligne };
  }
  if (flux.accepter('PONCTUATION', '(')) {
    const dedans = lireConditionAffecterOu(flux, outils);
    flux.attendre('PONCTUATION', ')', '« ) » à la fin de la condition');
    return dedans;
  }
  const source = outils.facteur(flux);
  if (!estLeMot(flux.actuel(), 'sur')) {
    throw new ErreurSyntaxique('dans une condition de « affecter … a … : », on écrit « <source> sur <cible> » (par exemple : "Awa" sur "Matin").', flux.actuel().ligne);
  }
  flux.avancer();
  const cible = outils.facteur(flux);
  return { genre: 'paire', source, cible, ligne: t.ligne };
}

function lireBlocAffecter(
  flux: FluxTokens,
  ligne: number,
  sources: Expression,
  cibles: Expression,
  outils: OutilsOptim,
): BlocAffecter {
  let cout: Expression | undefined;
  const regles: RegleCardAffecter[] = [];
  const interdits: { source: Expression; cible: Expression; ligne: number }[] = [];
  const obliges: { source: Expression; cible: Expression; ligne: number }[] = [];
  const contraintesLogiques: ContrainteLogiqueAffecter[] = [];
  let objectif: 'minimiser' | 'maximiser' | undefined;
  let delai: Expression | undefined;
  let delaiEnDouble: number | undefined;

  chaqueLigne(flux, () => {
    const t = flux.actuel();
    if (estLeMot(t, 'cout') || estLeMot(t, 'couts')) {
      flux.avancer();
      cout = analyserExpression(flux);
      return;
    }
    if (estLeMot(t, 'chaque') && (mot(flux, 'element', 1) || mot(flux, 'elements', 1))) {
      flux.avancer();
      flux.avancer();
      const liste = lireListeChoisir(flux, outils);
      if (!estLeMot(flux.actuel(), 'recoit')) {
        throw new ErreurSyntaxique('on écrit : chaque element de <liste> recoit exactement 1 (ou entre a et b, au plus k, au moins k)', flux.actuel().ligne);
      }
      flux.avancer();
      if (estLeMot(flux.actuel(), 'exactement')) {
        flux.avancer();
        const k = analyserExpression(flux);
        regles.push({ liste, mode: 'exactement', min: k, max: k, ligne: t.ligne });
      } else if (estLeMot(flux.actuel(), 'entre')) {
        flux.avancer();
        const mn = analyserExpression(flux);
        flux.attendre('MOT_CLE', 'et', '« et » entre les deux bornes de « recoit entre … et … »');
        const mx = analyserExpression(flux);
        regles.push({ liste, mode: 'entre', min: mn, max: mx, ligne: t.ligne });
      } else if (estLeMot(flux.actuel(), 'moins')) {
        flux.avancer();
        const mn = analyserExpression(flux);
        regles.push({ liste, mode: 'auMoins', min: mn, ligne: t.ligne });
      } else if (estLeMot(flux.actuel(), 'plus')) {
        flux.avancer();
        const mx = analyserExpression(flux);
        regles.push({ liste, mode: 'auPlus', max: mx, ligne: t.ligne });
      } else {
        throw new ErreurSyntaxique('après « recoit », on écrit « exactement k », « entre a et b », « au moins k » ou « au plus k ».', flux.actuel().ligne);
      }
      return;
    }
    if (estLeMot(t, 'interdit') || estLeMot(t, 'oblige')) {
      const estInterdit = estLeMot(t, 'interdit');
      flux.avancer();
      const source = analyserExpression(flux);
      if (!estLeMot(flux.actuel(), 'sur')) {
        throw new ErreurSyntaxique(`on écrit : ${estInterdit ? 'interdit' : 'oblige'} "Awa" sur "Soir"`, flux.actuel().ligne);
      }
      flux.avancer();
      const cible = analyserExpression(flux);
      if (estInterdit) interdits.push({ source, cible, ligne: t.ligne });
      else obliges.push({ source, cible, ligne: t.ligne });
      return;
    }
    if (estLeMot(t, 'minimiser') || estLeMot(t, 'maximiser')) {
      const sens = estLeMot(t, 'minimiser') ? 'minimiser' : 'maximiser';
      flux.avancer();
      if (!estLeMot(flux.actuel(), 'cout') || !mot(flux, 'total', 1)) {
        throw new ErreurSyntaxique('dans « affecter … a … : », on écrit « minimiser cout total » ou « maximiser cout total ».', flux.actuel().ligne);
      }
      flux.avancer();
      flux.avancer();
      objectif = sens;
      return;
    }
    if (estLeMot(t, 'contrainte')) {
      flux.avancer();
      const u = flux.actuel();
      if (estLeMot(u, 'si')) {
        flux.avancer();
        const condition = lireConditionAffecterOu(flux, outils);
        if (!estLeMot(flux.actuel(), 'alors')) {
          throw new ErreurSyntaxique('dans une contrainte logique, on écrit « alors » après la condition : contrainte si <condition> alors <condition>', flux.actuel().ligne);
        }
        flux.avancer();
        const consequence = lireConditionAffecterOu(flux, outils);
        contraintesLogiques.push({ genre: 'implication', condition, consequence, ligne: t.ligne });
        return;
      }
      if (estLeMot(u, 'exactement') || (flux.liaisonAvant()?.valeur === 'au' && (estLeMot(u, 'moins') || estLeMot(u, 'plus')))) {
        const tok = flux.avancer();
        const mode: 'auMoins' | 'auPlus' | 'exactement' = estLeMot(tok, 'exactement') ? 'exactement' : estLeMot(tok, 'moins') ? 'auMoins' : 'auPlus';
        const seuil = analyserExpression(flux);
        if (!estLeMot(flux.actuel(), 'parmi')) {
          throw new ErreurSyntaxique('on écrit « parmi […] » après le nombre : contrainte au moins 2 parmi [a, b, c]', flux.actuel().ligne);
        }
        flux.avancer();
        flux.attendre('PONCTUATION', '[', 'une liste entre crochets après « parmi »');
        const elements: ConditionAffecter[] = [];
        if (!flux.verifier('PONCTUATION', ']')) {
          for (;;) {
            elements.push(lireConditionAffecterOu(flux, outils));
            if (!flux.accepter('PONCTUATION', ',')) break;
          }
        }
        flux.attendre('PONCTUATION', ']', '« ] » à la fin de la liste après « parmi »');
        contraintesLogiques.push({ genre: 'cardinalite', mode, seuil, elements, ligne: t.ligne });
        return;
      }
      throw new ErreurSyntaxique('dans « affecter … a … : », une « contrainte » s’écrit « contrainte si … alors … » ou « contrainte au moins / au plus / exactement … parmi […] ».', u.ligne);
    }
    if (estLeMot(t, 'en') && mot(flux, 'plus', 1)) {
      const lu = lireDelai(flux);
      if (delai) delaiEnDouble = t.ligne;
      else delai = lu;
      return;
    }
    throw new ErreurSyntaxique(
      'dans « affecter … a … : », on écrit « cout … », « chaque element de … recoit … », « interdit … sur … », « oblige … sur … », « contrainte si … alors … », « minimiser cout total » ou « en au plus … secondes ».',
      t.ligne,
    );
  });

  return {
    type: 'OperationOptim',
    operation: 'affecter',
    sources,
    cibles,
    ...(cout ? { cout } : {}),
    regles,
    interdits,
    obliges,
    contraintesLogiques,
    ...(objectif ? { objectif } : {}),
    ...(delai ? { delai } : {}),
    ...(delaiEnDouble !== undefined ? { delaiEnDouble } : {}),
    ligne,
  };
}
