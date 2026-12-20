import type { Application } from '../../ri/types.js';

export const PAS_UNE_IMAGE = "La réponse n'est pas une image (JPEG, PNG, WebP ou GIF attendu).";
export const BINAIRE_SANS_REND_DEBUT = 'La route a renvoyé un contenu binaire (';
export const BINAIRE_SANS_REND_FIN = ') mais n’annonce pas ce qu’elle rend. Ajoutez « et rend un son », « et rend une image » ou « et rend un fichier » sur la route.';

function contientObjet(racine: unknown, predicat: (o: Record<string, unknown>) => boolean): boolean {
  if (!racine || typeof racine !== 'object') return false;
  if (Array.isArray(racine)) return racine.some((x) => contientObjet(x, predicat));
  const o = racine as Record<string, unknown>;
  if (predicat(o)) return true;
  return Object.values(o).some((v) => contientObjet(v, predicat));
}

/** Vrai si le programme déclare ou appelle une route avec « et rend un son / une image / un fichier ». */
export function emploieRendSource(application: Application): boolean {
  if (application.sources.some((s) => s.avecRend)) return true;
  return contientObjet(
    [application.ecrans, application.composants, application.fonctions, application.disposition, application.ouverture, application.formes, application.programme],
    (o) => o.type === 'requete' && typeof o.rend === 'string',
  );
}

/** Vrai si le programme utilise « jouer le son … » ou « jouer la musique … » avec une valeur reçue plutôt qu'un chemin fixe. */
export function emploieSonValeur(application: Application): boolean {
  return contientObjet(
    [application.ecrans, application.composants, application.fonctions, application.disposition, application.ouverture, application.formes, application.programme],
    (o) => o.type === 'son' && o.valeur !== undefined,
  );
}
