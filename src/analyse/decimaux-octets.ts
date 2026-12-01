import type { Expression, OperationGeneralisteNom } from '../parser/ast.js';

export const MELANGE_DECIMAL = 'un calcul ou une case ne mélange pas decimal et nombre. Écrivez « en decimal de » ou « en nombre de » pour convertir la valeur.';

export const OPERATIONS_DECIMALES = {
  '+': 'additionDecimale',
  '-': 'soustractionDecimale',
  '*': 'produitDecimal',
  '/': 'divisionDecimale',
} as const satisfies Record<string, OperationGeneralisteNom>;

export function nombreEcritEnDecimal(expression: Expression): Extract<Expression, { type: 'OperationGeneraliste' }> | undefined {
  if (expression.type !== 'Nombre') return undefined;
  return {
    type: 'OperationGeneraliste',
    operation: 'enDecimal',
    arguments: [{ type: 'Chaine', parties: [{ type: 'texte', valeur: expression.ecriture ?? String(expression.valeur) }], ligne: expression.ligne }],
    ligne: expression.ligne,
  };
}

export const comparaisonsDecimales = new Set(['egal', 'different', 'inferieur', 'superieur', 'inferieurOuEgal', 'superieurOuEgal']);


/** Un calcul composé uniquement de nombres écrits peut prendre le type de sa case. */
export function estCalculEcrit(expression: Expression): boolean {
  return expression.type === 'Nombre' ||
    (expression.type === 'Calcul' && estCalculEcrit(expression.gauche) && estCalculEcrit(expression.droite));
}
