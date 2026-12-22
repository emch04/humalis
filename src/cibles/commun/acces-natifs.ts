import type { AccesNatif, Application } from '../../ri/types.js';

/**
 * Ce que les composants natifs d'une plateforme demandent (« avec microphone "…" ») : pour chaque accès, la raison que
 * lit la personne. Deux composants qui demandent le même accès : leurs raisons se suivent.
 */
export function accesDesComposants(application: Pick<Application, 'composantsExternes'>, plateforme: 'apple' | 'android'): Partial<Record<AccesNatif, string>> {
  const acces: Partial<Record<AccesNatif, string>> = {};
  for (const c of application.composantsExternes) {
    if (c[plateforme] === undefined) continue;
    for (const [nom, raison] of Object.entries(c.acces ?? {}) as [AccesNatif, string][]) {
      if (acces[nom] === undefined) acces[nom] = raison;
      else if (!acces[nom]!.includes(raison)) acces[nom] += ` ${raison}`;
    }
  }
  return acces;
}
