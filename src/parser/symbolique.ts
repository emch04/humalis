/**
 * Calcul symbolique exact (Zone 7, étapes Y1 et Y2) : analyse syntaxique.
 *
 * Phrases du plan validé (§ 5.1 et § 5.2 uniquement) :
 * - Y1 :
 *   - `symbole x` / `symbole x, y, t`
 *   - `lire formule <texte>`
 *   - `en latex de <formule>`
 *   - `constante e`, `infini` (et `pi` déjà reconnu par le parser)
 */
import type { Expression } from './ast.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { FluxTokens } from './fluxTokens.js';
import type { Token } from '../lexer/types.js';
import { commenceUneValeur, estLeMot } from './parser.js';

export interface DeclarationSymbole {
  type: 'DeclarationSymbole';
  noms: string[];
  ligne: number;
}

export type OperationSymbolique =
  | { type: 'OperationSymbolique'; operation: 'lireFormule'; texte: Expression; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'enLatex'; formule: Expression; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'constanteE'; ligne: number }
  | { type: 'OperationSymbolique'; operation: 'infini'; ligne: number };

export interface OutilsSymbolique {
  facteur: (flux: FluxTokens) => Expression;
  facteurSeul: (flux: FluxTokens) => Expression;
}

const commenceValeurOuParenthese = (t: Token) =>
  commenceUneValeur(t) || (t.type === 'PONCTUATION' && (t.valeur === '(' || t.valeur === '-'));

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
 * Lit une expression symbolique (Y1) : « lire formule … », « en latex de … », « constante e », « infini ».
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
