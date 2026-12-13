import { messageEnLangues } from '../../i18n/messages.js';
import type { Application } from '../../ri/types.js';

/** « erreurs pendant 2 secondes » du bloc site : le modèle des messages avec cette durée. Sans la ligne, il ne change pas. */
export function avecDureeDesErreurs(modele: string, application: Application): string {
  const duree = application.site?.dureeErreurs;
  if (duree === undefined) return modele;
  if (!modele.includes('erreur: 8000 }')) throw new Error('modèle des messages inattendu : erreur: 8000');
  return modele.replace('erreur: 8000 }', `erreur: ${duree} }`);
}

/** « sinon sur le serveur » : ce que la personne lit, une fois par lancement, quand l'appareil ne répond pas lui-même. */
export const REPLI_QUESTION = "L'IA de l'appareil n'est pas disponible : votre question est envoyée au serveur.";
export const REPLI_AGENT = "L'IA de l'appareil n'est pas disponible : l'agent réfléchit avec le serveur ; ses outils restent sur l'appareil.";

/**
 * Un message intégré dans le code d'une cible native : une chaîne, ou un appel à « t » avec chaque langue de l'application.
 * (Le web passe tous ses fichiers par `traduireMessages`.)
 */
export function messageNatif(fr: string, application: Application, ecrire: { chaine: (texte: string) => string; langues: (versions: { code: string; texte: string }[]) => string }): string {
  const versions = messageEnLangues(fr, (application.langues ?? []).map((l) => l.code));
  return versions ? ecrire.langues(versions) : ecrire.chaine(fr);
}
