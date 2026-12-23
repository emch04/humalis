import { COMPOSANT_DES_ONGLETS } from '../../parser/parser.js';
import type { Application, ComposantHumalis } from '../../ri/types.js';

/**
 * « onglet "Messages" en anglais "Messages" vers "messages" et badge non_lus » : le nom et le badge de chaque onglet sont les
 * textes d'un composant interne, dans l'ordre. Une cible avec une barre d'onglets l'écrit à part ; les autres l'enlèvent.
 */
export function separerOngletsLus(application: Application): { application: Application; onglets?: ComposantHumalis } {
  const onglets = application.composants.find((c) => c.nom === COMPOSANT_DES_ONGLETS);
  return onglets ? { application: { ...application, composants: application.composants.filter((c) => c !== onglets) }, onglets } : { application };
}
