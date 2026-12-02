import type { OperationGeneralisteNom } from '../parser/ast.js';
import { BOOLEEN, NOMBRE, OCTETS, TEXTE, listeDe, type TypeValeur } from './types.js';

/** Signatures des nouvelles opérations avant l'ajout de la ligne par la RI. */
export const ELEMENT_XML: TypeValeur = { genre: 'elementXml' };
export const ENTREES_ARCHIVE: TypeValeur = listeDe({
  genre: 'fiche',
  champs: [
    { nom: 'nom', type: TEXTE },
    { nom: 'taille', type: NOMBRE },
    { nom: 'taille_compressee', type: NOMBRE },
    { nom: 'dossier', type: BOOLEEN },
    { nom: 'modifie_le', type: TEXTE, date: true },
  ],
});

export const SIGNATURES_XML_ARCHIVES: Partial<Record<OperationGeneralisteNom, { mot: string; arguments: readonly TypeValeur[]; retour: TypeValeur }>> = {
  lireXml: { mot: 'lire xml', arguments: [TEXTE], retour: ELEMENT_XML },
  creerXml: { mot: 'xml', arguments: [TEXTE, TEXTE, listeDe(listeDe(TEXTE))], retour: ELEMENT_XML },
  nomXml: { mot: '.nom', arguments: [ELEMENT_XML], retour: TEXTE },
  texteXml: { mot: 'texte de', arguments: [ELEMENT_XML], retour: TEXTE },
  enXml: { mot: 'en xml de', arguments: [ELEMENT_XML], retour: TEXTE },
  enfantsXml: { mot: 'enfants de', arguments: [ELEMENT_XML], retour: listeDe(ELEMENT_XML) },
  enfantsXmlNom: { mot: 'enfants … de', arguments: [TEXTE, ELEMENT_XML], retour: listeDe(ELEMENT_XML) },
  premierEnfantXml: { mot: 'premier enfant … de', arguments: [TEXTE, ELEMENT_XML], retour: ELEMENT_XML },
  attributXml: { mot: 'attribut … de', arguments: [TEXTE, ELEMENT_XML], retour: TEXTE },
  aAttributXml: { mot: 'a l’attribut', arguments: [ELEMENT_XML, TEXTE], retour: BOOLEEN },
  ajouterXml: { mot: 'ajouter … a', arguments: [ELEMENT_XML, ELEMENT_XML], retour: ELEMENT_XML },
  compresserOctets: { mot: 'compresser', arguments: [OCTETS], retour: OCTETS },
  decompresserOctets: { mot: 'decompresser', arguments: [OCTETS], retour: OCTETS },
};

export function estGzip(operation: OperationGeneralisteNom): boolean {
  return operation === 'compresserOctets' || operation === 'decompresserOctets';
}
