import type { Etat, Valeur } from '../../ri/types.js';

/**
 * « copier … » : une valeur secrète ne traîne pas dans le presse-papiers (les autres appareils de la personne, un historique, une bulle à
 * l'écran). Le compilateur reconnaît un mot de passe tapé et une variable « memorisee en secret » ; l'application, à l'exécution, une valeur
 * venue d'une réponse que le serveur réserve (« no-store »). Le reste, un lien à coller plus tard, se copie comme d'habitude.
 */
export const nomsSecrets = (...etats: readonly Etat[][]): Set<string> => new Set(etats.flat().filter((e) => e.secret).map((e) => e.nom));
export function copieReservee(valeur: Valeur, secretes: ReadonlySet<string>, champsSecrets: ReadonlySet<string>): boolean {
  let oui = false;
  const voir = (x: unknown): void => {
    if (oui || !x || typeof x !== 'object') return;
    const o = x as { type?: string; id?: string; nom?: string; variable?: string };
    if ((o.type === 'champ' && champsSecrets.has(o.id ?? '')) || (o.type === 'variable' && secretes.has(o.nom ?? '')) || (typeof o.variable === 'string' && secretes.has(o.variable.split('.')[0]!))) oui = true;
    else Object.values(o).forEach(voir);
  };
  voir(valeur);
  return oui;
}
