/** L'adresse des nouvelles versions d'une application installée, commune aux cibles Linux, Mac et Windows. */
import type { Application } from '../../ri/types.js';

/**
 * L'adresse des mises à jour automatiques : celle de « mises a jour depuis "https://…" », sinon le
 * dossier « mises-a-jour/ » de l'adresse du bloc « site ». Sans l'une ni l'autre : pas de mise à jour automatique.
 */
export function adresseDesMisesAJour(application: Application): string | undefined {
  if (application.misesAJour) return `${application.misesAJour.adresse}/`;
  const adresse = application.site?.adresse;
  if (!adresse || !/^https:\/\/[^/\s]+/.test(adresse)) return undefined;
  return `${adresse.replace(/\/+$/, '')}/mises-a-jour/`;
}

/** Sur Mac et Windows : l'adresse et la clé publique. Sans clé, aucune mise à jour : une version non signée ne s'installe jamais. */
export function misesAJourNatives(application: Application, cle: string | undefined): { adresse: string; cle: string } | undefined {
  const adresse = adresseDesMisesAJour(application);
  return adresse && cle ? { adresse, cle } : undefined;
}
