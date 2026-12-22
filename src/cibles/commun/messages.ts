import { MESSAGES, messageEnLangues } from '../../i18n/messages.js';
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
export function messageNatif(fr: string, application: Pick<Application, 'langues'>, ecrire: { chaine: (texte: string) => string; langues: (versions: { code: string; texte: string }[]) => string }): string {
  const versions = messageEnLangues(fr, (application.langues ?? []).map((l) => l.code));
  return versions ? ecrire.langues(versions) : ecrire.chaine(fr);
}

/**
 * Un fichier de la bibliothèque d'une cible native, dans une application en plusieurs langues : chaque message intégré,
 * écrit en français entre guillemets, devient un appel qui rend celui de la langue choisie. Les messages à trous (« ${…} »)
 * sont écrits par la page elle-même. `constantes` prépare ce qu'une cible ne sait pas remplir par un appel.
 */
export function traduireLaBibliotheque(
  code: string,
  codes: string[],
  ecrire: { chaine: (texte: string) => string; langues: (versions: { code: string; texte: string }[]) => string; constantes: (code: string, litteral: string) => string },
): string {
  let resultat = code;
  // Mis de côté d'abord : la version d'un message peut être le texte d'un autre.
  const appels: string[] = [];
  for (const m of MESSAGES) {
    if (m.fr.includes('${')) continue;
    const litteral = ecrire.chaine(m.fr);
    // Déjà dans un appel de langues (« "fr": "…" ») : la bibliothèque l'a écrit elle-même.
    const seul = new RegExp(`(?<!"\\w{2}"[:,] )${litteral.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'g');
    if (!seul.test(resultat)) continue;
    const versions = messageEnLangues(m.fr, codes);
    if (!versions) continue;
    const rang = appels.push(ecrire.langues(versions)) - 1;
    resultat = ecrire.constantes(resultat, litteral).replace(seul, () => `\u0000${rang}\u0000`);
  }
  return appels.length === 0 ? code : resultat.replace(/\u0000(\d+)\u0000/g, (_, rang: string) => appels[Number(rang)]!);
}
