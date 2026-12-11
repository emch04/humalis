/**
 * Calcul symbolique exact (Zone 7, étapes Y1 et Y2) : analyse syntaxique.
 *
 * Phrases du plan validé (§ 5.1 et § 5.2 uniquement) :
 * - Y1 :
 *   - `symbole x` / `symbole x, y, t`
 *   - `lire formule <texte>`
 *   - `en latex de <formule>`
 *   - `constante e`, `infini` (et `pi` déjà reconnu par le parser)
 * - Y2 :
 *   - `derivee de f par rapport a x`
 *   - `derivee d'ordre n de f par rapport a x`
 *   - `gradient de f par rapport a [x, y]`
 *   - `developper f`
 *   - `substituer x par e1 [et y par e2 ...] dans f`
 *   - `evaluer f avec x = v1 [et y = v2 ...]`
 *   - `valeur numerique de f`
 *   - `f est equivalente a g` (dans analyserApresEst de parser.ts)
 */
import type { Expression } from './ast.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { FluxTokens } from './fluxTokens.js';
import type { Token } from '../lexer/types.js';
import { analyserExpression, commenceUneValeur, estLeMot } from './parser.js';

export interface DeclarationSymbole {
  type: 'DeclarationSymbole';
  noms: string[];
  ligne: number;
}

export interface PaireSymboleExpr {
  cible: Expression;
  valeur: Expression;
  ligne: number;
}

export interface EquationSymbolique {
  gauche: Expression;
  droite: Expression;
  ligne: number;
}

export type OperationSymbolique =
  | { type: 'OperationSymbolique'; operation: 'lireFormule'; texte: Expression; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'enLatex'; formule: Expression; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'enFonction'; variables: Expression[]; formule: Expression; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'constanteE'; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'infini'; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'derivee'; formule: Expression; variable: Expression; ordre?: Expression; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'gradient'; formule: Expression; variables: Expression; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'developper'; formule: Expression; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'simplifier'; formule: Expression; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'factoriser'; formule: Expression; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'substituer'; remplacements: PaireSymboleExpr[]; formule: Expression; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'evaluer'; formule: Expression; valeurs: PaireSymboleExpr[]; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'valeurNumerique'; formule: Expression; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'resoudreEquation'; gauche: Expression; droite: Expression; variable: Expression; complexes: boolean; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'resoudreEquations'; equations: EquationSymbolique[]; variables: Expression; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'primitive'; formule: Expression; variable: Expression; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'integrale'; formule: Expression; variable: Expression; debut: Expression; fin: Expression; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'serie'; formule: Expression; variable: Expression; centre?: Expression; ordre: Expression; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'limite'; formule: Expression; variable: Expression; cible: Expression; cote: 'deux' | 'droite' | 'gauche'; ligne: number };

export interface OutilsSymbolique {
  facteur: (flux: FluxTokens) => Expression;
  facteurSeul: (flux: FluxTokens) => Expression;
}

const commenceValeurOuParenthese = (t: Token) =>
  commenceUneValeur(t) || (t.type === 'PONCTUATION' && (t.valeur === '(' || t.valeur === '-'));

/** Vrai si le prochain jeton est une parenthèse séparée par au moins un espace (ex. `developper (x + 1)` vs appel `developper(x)`). */
function estAppelColle(flux: FluxTokens): boolean {
  const mot = flux.actuel();
  const suite = flux.regarder(1);
  return suite.type === 'PONCTUATION' && suite.valeur === '(' && suite.ligne === mot.ligne && suite.colonne === mot.colonne + (mot.original ?? mot.valeur).length;
}

function lireEstEgalA(flux: FluxTokens, quoi: string): void {
  if (!flux.accepter('MOT_CLE', 'est') || !flux.accepter('MOT_CLE', 'egal')) {
    throw new ErreurSyntaxique(
      `dans « ${quoi} », écrivez « est egal a » entre les deux membres de l’équation.`,
      flux.actuel().ligne,
    );
  }
  flux.accepterLiaison('a');
  if (estLeMot(flux.actuel(), 'a')) flux.avancer();
}

function lireParRapportA(flux: FluxTokens, quoi: string, ligne: number): void {
  if (!flux.accepter('MOT_CLE', 'par') || !estLeMot(flux.actuel(), 'rapport')) {
    throw new ErreurSyntaxique(
      `« ${quoi} » attend « par rapport a <symbole> » (par exemple : ${quoi} de f par rapport a x).`,
      ligne,
    );
  }
  flux.avancer(); // « rapport »
  if (!flux.accepterLiaison('a') && !estLeMot(flux.actuel(), 'a')) {
    throw new ErreurSyntaxique(
      `après « par rapport », écrivez « a » suivi du symbole (par exemple : ${quoi} de f par rapport a x).`,
      flux.actuel().ligne,
    );
  }
  if (estLeMot(flux.actuel(), 'a')) flux.avancer();
}

/**
 * Lit une instruction « symbole x » ou « symbole x, y, t », ou retourne undefined si ce n'est pas
 * une déclaration de symbole (afin que « symbole » reste contextuel).
 */
export function analyserInstructionSymbole(flux: FluxTokens): DeclarationSymbole | undefined {
  const token = flux.actuel();
  if (!estLeMot(token, 'symbole')) return undefined;
  const suivant = flux.regarder(1);
  // « symbole = ... » ou « symbole(...) » ou « symbole.champ » : reste une référence ordinaire.
  if (suivant.type === 'PONCTUATION' && ['=', '(', '.', ':'].includes(suivant.valeur)) return undefined;
  if (suivant.type === 'FIN_LIGNE' || suivant.type === 'FIN_FICHIER' || suivant.type === 'DEDENT') {
    flux.avancer();
    throw new ErreurSyntaxique(
      '« symbole » attend au moins un nom d’inconnue : symbole x (ou symbole x, y, t).',
      token.ligne,
    );
  }
  flux.avancer(); // « symbole »
  const noms: string[] = [];
  for (;;) {
    const { nom } = flux.attendreNom('le nom du symbole (par exemple : symbole x ou symbole x, y, t)');
    noms.push(nom);
    if (!flux.accepter('PONCTUATION', ',')) break;
  }
  return { type: 'DeclarationSymbole', noms, ligne: token.ligne };
}

/**
 * Lit une expression symbolique (Y1 et Y2).
 */
export function analyserValeurSymbolique(flux: FluxTokens, outils: OutilsSymbolique): Expression | undefined {
  const token = flux.actuel();
  const ligne = token.ligne;

  // « lire formule "x^3 - 3*x + 1" » ou « lire formule expr ».
  if (estLeMot(token, 'lire') && estLeMot(flux.regarder(1), 'formule')) {
    flux.avancer();
    flux.avancer();
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        '« lire formule » attend un texte contenant une expression mathématique : lire formule "x^3 - 3*x + 1".',
        ligne,
      );
    }
    const texte = outils.facteurSeul(flux);
    return { type: 'OperationSymbolique', operation: 'lireFormule', texte, ligne };
  }

  // « en latex de f ».
  if (estLeMot(token, 'en') && estLeMot(flux.regarder(1), 'latex') && flux.liaisonA(2)?.valeur === 'de') {
    flux.avancer();
    flux.avancer();
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        '« en latex de » attend une formule : en latex de f.',
        ligne,
      );
    }
    const formule = outils.facteurSeul(flux);
    return { type: 'OperationSymbolique', operation: 'enLatex', formule, ligne };
  }

  // « en fonction de x [et y ...] de f » (Y6).
  if (estLeMot(token, 'en') && estLeMot(flux.regarder(1), 'fonction') && flux.liaisonA(2)?.valeur === 'de') {
    flux.avancer(); // « en »
    flux.avancer(); // « fonction »
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        '« en fonction de » attend au moins un symbole suivi de « de <formule> » : en fonction de x de f.',
        ligne,
      );
    }
    const variables: Expression[] = [];
    for (;;) {
      variables.push(outils.facteurSeul(flux));
      if (!flux.accepter('MOT_CLE', 'et')) break;
      if (!commenceValeurOuParenthese(flux.actuel())) {
        throw new ErreurSyntaxique(
          'après « et » dans « en fonction de », écrivez le symbole suivant : en fonction de x et y de f.',
          flux.actuel().ligne,
        );
      }
    }
    if (!flux.accepterLiaison('de') && !estLeMot(flux.actuel(), 'de')) {
      throw new ErreurSyntaxique(
        'après les symboles de « en fonction de », écrivez « de » suivi de la formule : en fonction de x de f.',
        flux.actuel().ligne,
      );
    }
    if (estLeMot(flux.actuel(), 'de')) flux.avancer();
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        'après « en fonction de … de », écrivez la formule : en fonction de x de f.',
        flux.actuel().ligne,
      );
    }
    const formule = outils.facteurSeul(flux);
    return { type: 'OperationSymbolique', operation: 'enFonction', variables, formule, ligne };
  }

  // « valeur numerique de f ».
  if (estLeMot(token, 'valeur') && estLeMot(flux.regarder(1), 'numerique') && flux.liaisonA(2)?.valeur === 'de') {
    flux.avancer();
    flux.avancer();
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        '« valeur numerique de » attend une formule : valeur numerique de (pi / 6).',
        ligne,
      );
    }
    const formule = outils.facteurSeul(flux);
    return { type: 'OperationSymbolique', operation: 'valeurNumerique', formule, ligne };
  }

  // « derivee d'ordre n de f par rapport a x » ou « derivee de f par rapport a x ».
  if (estLeMot(token, 'derivee')) {
    const l1 = flux.liaisonA(1)?.valeur;
    if ((l1 === "d'" || l1 === 'de') && estLeMot(flux.regarder(1), 'ordre')) {
      flux.avancer(); // « derivee »
      flux.avancer(); // « ordre »
      if (!commenceValeurOuParenthese(flux.actuel())) {
        throw new ErreurSyntaxique(
          '« derivee d\'ordre » attend un nombre entier suivi de « de <formule> par rapport a <symbole> ».',
          ligne,
        );
      }
      const ordre = outils.facteurSeul(flux);
      if (!flux.accepterLiaison('de') && !estLeMot(flux.actuel(), 'de')) {
        throw new ErreurSyntaxique(
          'après l’ordre de la dérivée, écrivez « de » suivi de la formule : derivee d\'ordre 2 de f par rapport a x.',
          flux.actuel().ligne,
        );
      }
      if (estLeMot(flux.actuel(), 'de')) flux.avancer();
      const formule = outils.facteurSeul(flux);
      lireParRapportA(flux, "derivee d'ordre n", ligne);
      const variable = outils.facteurSeul(flux);
      return { type: 'OperationSymbolique', operation: 'derivee', formule, variable, ordre, ligne };
    }
    if (l1 === 'de') {
      flux.avancer(); // « derivee »
      if (!commenceValeurOuParenthese(flux.actuel())) {
        throw new ErreurSyntaxique(
          '« derivee de » attend une formule : derivee de f par rapport a x.',
          ligne,
        );
      }
      const formule = outils.facteurSeul(flux);
      lireParRapportA(flux, 'derivee', ligne);
      const variable = outils.facteurSeul(flux);
      return { type: 'OperationSymbolique', operation: 'derivee', formule, variable, ligne };
    }
  }

  // « gradient de f par rapport a [x, y] ».
  if (estLeMot(token, 'gradient') && flux.liaisonA(1)?.valeur === 'de') {
    flux.avancer(); // « gradient »
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        '« gradient de » attend une formule : gradient de f par rapport a [x, y].',
        ligne,
      );
    }
    const formule = outils.facteurSeul(flux);
    lireParRapportA(flux, 'gradient', ligne);
    const variables = outils.facteurSeul(flux);
    return { type: 'OperationSymbolique', operation: 'gradient', formule, variables, ligne };
  }

  // « developper f » ou « developper (puissance de (x + 1) par 3) ».
  if (estLeMot(token, 'developper') && !estAppelColle(flux) && commenceValeurOuParenthese(flux.regarder(1))) {
    flux.avancer();
    const formule = outils.facteurSeul(flux);
    return { type: 'OperationSymbolique', operation: 'developper', formule, ligne };
  }

  // « simplifier f » (Y3).
  if (estLeMot(token, 'simplifier') && !estAppelColle(flux) && commenceValeurOuParenthese(flux.regarder(1))) {
    flux.avancer();
    const formule = outils.facteurSeul(flux);
    return { type: 'OperationSymbolique', operation: 'simplifier', formule, ligne };
  }

  // « factoriser f » (Y3).
  if (estLeMot(token, 'factoriser') && !estAppelColle(flux) && commenceValeurOuParenthese(flux.regarder(1))) {
    flux.avancer();
    const formule = outils.facteurSeul(flux);
    return { type: 'OperationSymbolique', operation: 'factoriser', formule, ligne };
  }

  // « substituer x par expr [et y par expr2 ...] dans f ».
  if (estLeMot(token, 'substituer') && !estAppelColle(flux) && commenceValeurOuParenthese(flux.regarder(1))) {
    flux.avancer(); // « substituer »
    const remplacements: PaireSymboleExpr[] = [];
    for (;;) {
      const lPaire = flux.actuel().ligne;
      const cible = outils.facteurSeul(flux);
      if (!flux.accepter('MOT_CLE', 'par')) {
        throw new ErreurSyntaxique(
          'dans « substituer », écrivez « par » entre le symbole et sa nouvelle expression : substituer x par y + 1 dans f.',
          flux.actuel().ligne,
        );
      }
      const valeur = analyserExpression(flux);
      remplacements.push({ cible, valeur, ligne: lPaire });
      if (!flux.accepter('MOT_CLE', 'et')) break;
    }
    if (!flux.accepter('MOT_CLE', 'dans')) {
      throw new ErreurSyntaxique(
        'dans « substituer », écrivez « dans » suivi de la formule cible : substituer x par y + 1 dans f.',
        flux.actuel().ligne,
      );
    }
    const formule = outils.facteurSeul(flux);
    return { type: 'OperationSymbolique', operation: 'substituer', remplacements, formule, ligne };
  }

  // « evaluer f avec x = 2 [et y = 3 ...] ».
  if (estLeMot(token, 'evaluer') && !estAppelColle(flux) && commenceValeurOuParenthese(flux.regarder(1))) {
    const m = flux.marque();
    flux.avancer(); // « evaluer »
    const formule = outils.facteurSeul(flux);
    if (!flux.accepter('MOT_CLE', 'avec')) {
      flux.revenir(m);
      throw new ErreurSyntaxique(
        '« evaluer » attend « avec » et au moins une valeur de symbole : evaluer f avec x = 2.',
        ligne,
      );
    }
    const valeurs: PaireSymboleExpr[] = [];
    for (;;) {
      const lPaire = flux.actuel().ligne;
      const cible = outils.facteurSeul(flux);
      if (!flux.accepter('PONCTUATION', '=')) {
        throw new ErreurSyntaxique(
          'dans « evaluer … avec », écrivez « = » entre le symbole et sa valeur : evaluer f avec x = 2.',
          flux.actuel().ligne,
        );
      }
      const valeur = analyserExpression(flux);
      valeurs.push({ cible, valeur, ligne: lPaire });
      if (!flux.accepter('MOT_CLE', 'et')) break;
    }
    return { type: 'OperationSymbolique', operation: 'evaluer', formule, valeurs, ligne };
  }

  // « resoudre equation <gauche> est egal a <droite> pour <symbole> [dans les complexes] » (Y4).
  // Laisse passer « resoudre equation differentielle ... » (Z2).
  if (estLeMot(token, 'resoudre') && estLeMot(flux.regarder(1), 'equation') && !estLeMot(flux.regarder(2), 'differentielle')) {
    flux.avancer(); // « resoudre »
    flux.avancer(); // « equation »
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        '« resoudre equation » attend une équation : resoudre equation (puissance de x par 2 - 1) est egal a 0 pour x.',
        ligne,
      );
    }
    const gauche = analyserExpression(flux);
    lireEstEgalA(flux, 'resoudre equation');
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        'après « est egal a », écrivez le second membre de l’équation (par exemple : est egal a 0 pour x).',
        flux.actuel().ligne,
      );
    }
    const droite = analyserExpression(flux);
    if (!flux.accepter('MOT_CLE', 'pour')) {
      throw new ErreurSyntaxique(
        'dans « resoudre equation », écrivez « pour » suivi du symbole inconnu : resoudre equation f est egal a 0 pour x.',
        flux.actuel().ligne,
      );
    }
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        'après « pour », indiquez le symbole inconnu (par exemple : pour x).',
        flux.actuel().ligne,
      );
    }
    const variable = outils.facteurSeul(flux);
    let complexes = false;
    if (flux.verifier('MOT_CLE', 'dans') && estLeMot(flux.regarder(1), 'complexes')) {
      flux.avancer(); // « dans » (la liaison « les » est sautée par FluxTokens)
      flux.avancer(); // « complexes »
      complexes = true;
    }
    return { type: 'OperationSymbolique', operation: 'resoudreEquation', gauche, droite, variable, complexes, ligne };
  }

  // « resoudre equations [<eq1>, <eq2>, ...] pour [x, y, ...] » (Y4).
  if (estLeMot(token, 'resoudre') && estLeMot(flux.regarder(1), 'equations')) {
    flux.avancer(); // « resoudre »
    flux.avancer(); // « equations »
    if (!flux.accepter('PONCTUATION', '[')) {
      throw new ErreurSyntaxique(
        '« resoudre equations » attend une liste d’équations entre crochets : resoudre equations [x + y est egal a 5, x - y est egal a 1] pour [x, y].',
        ligne,
      );
    }
    const equations: EquationSymbolique[] = [];
    if (flux.verifier('PONCTUATION', ']')) {
      throw new ErreurSyntaxique(
        'la liste d’équations de « resoudre equations » ne peut pas être vide.',
        flux.actuel().ligne,
      );
    }
    for (;;) {
      const lEq = flux.actuel().ligne;
      const gauche = analyserExpression(flux);
      lireEstEgalA(flux, 'resoudre equations');
      const droite = analyserExpression(flux);
      equations.push({ gauche, droite, ligne: lEq });
      if (!flux.accepter('PONCTUATION', ',')) break;
    }
    if (!flux.accepter('PONCTUATION', ']')) {
      throw new ErreurSyntaxique(
        'il manque « ] » à la fin de la liste d’équations de « resoudre equations ».',
        flux.actuel().ligne,
      );
    }
    if (!flux.accepter('MOT_CLE', 'pour')) {
      throw new ErreurSyntaxique(
        'dans « resoudre equations », écrivez « pour » suivi de la liste d’inconnues : pour [x, y].',
        flux.actuel().ligne,
      );
    }
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        'après « pour », indiquez la liste des symboles inconnus (par exemple : pour [x, y]).',
        flux.actuel().ligne,
      );
    }
    const variables = outils.facteurSeul(flux);
    return { type: 'OperationSymbolique', operation: 'resoudreEquations', equations, variables, ligne };
  }

  // « primitive de f par rapport a x » (Y5).
  if (estLeMot(token, 'primitive') && flux.liaisonA(1)?.valeur === 'de') {
    flux.avancer(); // « primitive »
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        '« primitive de » attend une formule : primitive de f par rapport a x.',
        ligne,
      );
    }
    const formule = outils.facteurSeul(flux);
    lireParRapportA(flux, 'primitive', ligne);
    const variable = outils.facteurSeul(flux);
    return { type: 'OperationSymbolique', operation: 'primitive', formule, variable, ligne };
  }

  // « integrale de f par rapport a x de debut a fin » (Y5).
  if (estLeMot(token, 'integrale') && flux.liaisonA(1)?.valeur === 'de') {
    flux.avancer(); // « integrale »
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        '« integrale de » attend une formule : integrale de f par rapport a x de 0 a pi.',
        ligne,
      );
    }
    const formule = outils.facteurSeul(flux);
    lireParRapportA(flux, 'integrale', ligne);
    const variable = outils.facteurSeul(flux);
    if (!flux.accepterLiaison('de') && !estLeMot(flux.actuel(), 'de')) {
      throw new ErreurSyntaxique(
        'dans « integrale de », précisez les bornes avec « de <debut> a <fin> » : integrale de f par rapport a x de 0 a pi.',
        flux.actuel().ligne,
      );
    }
    if (estLeMot(flux.actuel(), 'de')) flux.avancer();
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        'dans « integrale de », écrivez la borne inférieure après « de » : de 0 a pi.',
        flux.actuel().ligne,
      );
    }
    const debut = outils.facteurSeul(flux);
    if (!flux.accepterLiaison('a') && !estLeMot(flux.actuel(), 'a')) {
      throw new ErreurSyntaxique(
        'dans « integrale de », écrivez « a » entre les deux bornes : de 0 a pi.',
        flux.actuel().ligne,
      );
    }
    if (estLeMot(flux.actuel(), 'a')) flux.avancer();
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        'dans « integrale de », écrivez la borne supérieure après « a » : de 0 a pi.',
        flux.actuel().ligne,
      );
    }
    const fin = outils.facteurSeul(flux);
    return { type: 'OperationSymbolique', operation: 'integrale', formule, variable, debut, fin, ligne };
  }

  // « serie de f par rapport a x [autour de centre] a l'ordre n » (Y5).
  if (estLeMot(token, 'serie') && flux.liaisonA(1)?.valeur === 'de') {
    flux.avancer(); // « serie »
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        '« serie de » attend une formule : serie de (sinus de x) par rapport a x autour de 0 a l\'ordre 5.',
        ligne,
      );
    }
    const formule = outils.facteurSeul(flux);
    lireParRapportA(flux, 'serie', ligne);
    const variable = outils.facteurSeul(flux);
    let centre: Expression | undefined;
    if (estLeMot(flux.actuel(), 'autour')) {
      flux.avancer(); // « autour »
      if (!flux.accepterLiaison('de') && !estLeMot(flux.actuel(), 'de')) {
        throw new ErreurSyntaxique(
          'après « autour », écrivez « de » suivi du point de développement : autour de 0.',
          flux.actuel().ligne,
        );
      }
      if (estLeMot(flux.actuel(), 'de')) flux.avancer();
      if (!commenceValeurOuParenthese(flux.actuel())) {
        throw new ErreurSyntaxique(
          'après « autour de », écrivez le centre du développement : autour de 0.',
          flux.actuel().ligne,
        );
      }
      centre = outils.facteurSeul(flux);
    }
    if (!estLeMot(flux.actuel(), 'ordre')) {
      throw new ErreurSyntaxique(
        'dans « serie de », précisez l’ordre avec « a l\'ordre <n> » : serie de (sinus de x) par rapport a x autour de 0 a l\'ordre 5.',
        flux.actuel().ligne,
      );
    }
    flux.avancer(); // « ordre » (les liaisons « a » et « l' » sont sautées par FluxTokens)
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        'après « a l\'ordre », écrivez un nombre entier entre 0 et 30.',
        flux.actuel().ligne,
      );
    }
    const ordre = outils.facteurSeul(flux);
    return { type: 'OperationSymbolique', operation: 'serie', formule, variable, ...(centre ? { centre } : {}), ordre, ligne };
  }

  // « limite de f quand x tend vers cible [par la droite | par la gauche] » (Y5).
  if (estLeMot(token, 'limite') && flux.liaisonA(1)?.valeur === 'de') {
    flux.avancer(); // « limite »
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        '« limite de » attend une formule : limite de (sinus de x / x) quand x tend vers 0.',
        ligne,
      );
    }
    const formule = outils.facteurSeul(flux);
    if (!flux.accepter('MOT_CLE', 'quand') && !estLeMot(flux.actuel(), 'quand')) {
      throw new ErreurSyntaxique(
        'dans « limite de », écrivez « quand <symbole> tend vers <cible> » : limite de (sinus de x / x) quand x tend vers 0.',
        flux.actuel().ligne,
      );
    }
    if (estLeMot(flux.actuel(), 'quand')) flux.avancer();
    const variable = outils.facteurSeul(flux);
    if (!estLeMot(flux.actuel(), 'tend')) {
      throw new ErreurSyntaxique(
        'dans « limite de … quand x », écrivez « tend vers » suivi de la cible : quand x tend vers 0.',
        flux.actuel().ligne,
      );
    }
    flux.avancer(); // « tend »
    if (!flux.accepter('MOT_CLE', 'vers') && !estLeMot(flux.actuel(), 'vers')) {
      throw new ErreurSyntaxique(
        'après « tend », écrivez « vers » suivi de la cible : quand x tend vers 0.',
        flux.actuel().ligne,
      );
    }
    if (estLeMot(flux.actuel(), 'vers')) flux.avancer();
    if (!commenceValeurOuParenthese(flux.actuel())) {
      throw new ErreurSyntaxique(
        'après « tend vers », écrivez la valeur cible (par exemple 0 ou infini).',
        flux.actuel().ligne,
      );
    }
    const cible = outils.facteurSeul(flux);
    let cote: 'deux' | 'droite' | 'gauche' = 'deux';
    if (flux.verifier('MOT_CLE', 'par') && (estLeMot(flux.regarder(1), 'droite') || estLeMot(flux.regarder(1), 'gauche'))) {
      flux.avancer(); // « par » (la liaison « la » est sautée par FluxTokens)
      cote = estLeMot(flux.actuel(), 'droite') ? 'droite' : 'gauche';
      flux.avancer(); // « droite » ou « gauche »
    }
    return { type: 'OperationSymbolique', operation: 'limite', formule, variable, cible, cote, ligne };
  }

  // « constante e » (dans une expression ; la déclaration « constante tva = 16 » est une instruction).
  if (estLeMot(token, 'constante') && estLeMot(flux.regarder(1), 'e')) {
    const apres = flux.regarder(2);
    if (!(apres.type === 'PONCTUATION' && apres.valeur === '=')) {
      flux.avancer();
      flux.avancer();
      return { type: 'OperationSymbolique', operation: 'constanteE', ligne };
    }
  }

  // « infini » (constante symbolique exacte, sauf si utilisée comme nom suivi de « = » ou « ( »).
  if (estLeMot(token, 'infini') && !(flux.regarder(1).type === 'PONCTUATION' && ['=', '('].includes(flux.regarder(1).valeur))) {
    flux.avancer();
    return { type: 'OperationSymbolique', operation: 'infini', ligne };
  }

  return undefined;
}
