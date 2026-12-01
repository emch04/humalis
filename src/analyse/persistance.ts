import type { Affectation, DeclarationVariable, OperationGeneraliste } from '../parser/ast.js';
import { OPERATIONS_PARTIES, type OperationPersistance } from '../parser/persistance.js';
import { BOOLEEN, INCONNU, NOMBRE, TEXTE, estConnu, type TypeValeur } from './types.js';

/** La déclaration qui reçoit le contenu, par opposition à une variable de même nom d'une autre portée. */
export const DESTINATIONS_PARTIES = new WeakMap<Affectation, DeclarationVariable>();

export const TYPE_EMPLACEMENTS: Extract<TypeValeur, { genre: 'liste' }> = { genre: 'liste', de: { genre: 'fiche', champs: [
  { nom: 'nom', type: TEXTE }, { nom: 'date', type: TEXTE }, { nom: 'version', type: NOMBRE },
] } };
export const TYPE_SUCCES: Extract<TypeValeur, { genre: 'liste' }> = { genre: 'liste', de: { genre: 'fiche', champs: [
  { nom: 'nom', type: TEXTE }, { nom: 'titre', type: TEXTE }, { nom: 'description', type: TEXTE },
] } };

export function estOperationPersistance(operation: string): operation is OperationPersistance {
  return Object.hasOwn(OPERATIONS_PARTIES, operation);
}

function serialisable(type: TypeValeur): boolean {
  if (!estConnu(type)) return true;
  switch (type.genre) {
    case 'fiche': return type.champs.every((champ) => serialisable(champ.type));
    case 'liste': return serialisable(type.de);
    case 'nombre': case 'texte': case 'booleen': return true;
    default: return false;
  }
}

export function analyserPersistance(expression: OperationGeneraliste, operation: OperationPersistance, types: TypeValeur[], erreur: (message: string, ligne: number) => void): TypeValeur {
  const mot = OPERATIONS_PARTIES[operation];
  const signaler = (message: string) => erreur(`« ${mot} » ${message}`, expression.ligne);
  if (operation === 'enregistrerPartie') {
    const fiche = types[0]!;
    if (estConnu(fiche) && (fiche.genre !== 'fiche' || !serialisable(fiche))) {
      signaler('attend une fiche composée de nombres, textes, booléens, listes ou fiches.');
    }
    const version = expression.arguments[2]!;
    const type = types[2]!;
    if ((estConnu(type) && type.genre !== 'nombre') ||
        (version.type === 'Nombre' && (!Number.isSafeInteger(version.valeur) || version.valeur < 1))) {
      signaler('attend une version entière positive (avec version 2).');
    }
  }
  switch (operation) {
    case 'versionPartie': return NOMBRE;
    case 'partieExiste': case 'succesEstDebloque': return BOOLEEN;
    case 'partiesSauvegardees': return TYPE_EMPLACEMENTS;
    case 'succesDebloques': return TYPE_SUCCES;
    default: return INCONNU;
  }
}
