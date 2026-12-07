/**
 * Les noms des IA d'un serveur (« ia "rapide" ») : chacun nomme ses réglages dans le .env du serveur produit
 * (HUMALIS_IA_RAPIDE_ADRESSE…). Le même calcul sert au compilateur et au serveur produit (src/cibles/serveur/ia.ts).
 */

/** « Vision 2 » se règle par HUMALIS_IA_VISION_2_… : sans accent, en majuscules, le reste en « _ ». */
export function variableIa(nom: string): string {
  return nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

/** Un nom qui peut nommer des réglages : une lettre d'abord, puis des lettres, des chiffres, des espaces, - ou _ (30 au plus). */
export const nomIaValide = (nom: string): boolean => nom.length <= 30 && /^\p{L}[\p{L}\p{N} _-]*$/u.test(nom) && variableIa(nom) !== '';
