import type { TypeChamp } from '../../ri/types.js';
import { camel } from '../web/noms.js';

/** La forme d'un champ, telle que le serveur produit la vérifie. */
export function schemaChamp(type: TypeChamp): string {
  if (type.genre === 'texte' && type.image) return "'image'";
  if (type.genre === 'liste') return `{ liste: ${schemaChamp(type.de)} }`;
  if (type.genre === 'fiche') {
    const champs = type.champs.map((champ) => `${camel(champ.nom)}: ${schemaChamp(champ.type)}`).join(', ');
    return `{ fiche: { ${champs} } }`;
  }
  return `'${type.genre}'`;
}
