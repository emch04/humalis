/** Les sources (API existantes) dans le site produit : le nom de la variable qui change leur adresse. */
import type { SourceRI } from '../../ri/types.js';

/** Le nom de la variable d'environnement qui change l'adresse d'une source (une adresse n'est pas un secret). */
export const variableDAdresse = (source: SourceRI, prefixe: 'VITE'): string =>
  `${prefixe}_HUMALIS_SOURCE_${source.nom.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').toUpperCase()}`;
