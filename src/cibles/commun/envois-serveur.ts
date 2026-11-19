/**
 * « envoyer fichier f vers "tomes" avec … » vers une route du serveur du projet : le web, le moteur (donc
 * « humalis lancer ») et le bureau l'envoient. Les applications natives (Apple, Android, Windows) ne l'envoient
 * pas encore : leur compilation le refuse, avec la ligne, plutôt que de produire un bouton qui n'enverrait rien.
 */
import type { Application } from '../../ri/types.js';

/** Chaque envoi vers le serveur du projet, avec sa ligne et ce qui est écrit. */
export function envoisAuServeurDuProjet(application: Application): { ligne: number; ecrit: string }[] {
  const trouves: { ligne: number; ecrit: string }[] = [];
  const voir = (valeur: unknown): void => {
    if (Array.isArray(valeur)) valeur.forEach(voir);
    else if (valeur && typeof valeur === 'object') {
      const noeud = valeur as Record<string, unknown>;
      if (noeud.type === 'envoiFichier' && noeud.serveurDuProjet === true) {
        trouves.push({ ligne: Number(noeud.ligne ?? 0), ecrit: `envoyer fichier ${String(noeud.variable)} vers "${String(noeud.adresse).replace(/^\/api\//, '')}"` });
      }
      for (const v of Object.values(noeud)) voir(v);
    }
  };
  voir([application.ecrans, application.composants, application.fonctions, application.disposition ?? null]);
  return trouves;
}

/** Les refus d'une cible native, un par envoi. */
export function refusDesEnvoisAuServeur(application: Application, cible: 'Apple' | 'Android' | 'Windows'): { gravite: 'erreur'; ligne: number; message: string }[] {
  return envoisAuServeurDuProjet(application).map(({ ligne, ecrit }) => ({
    gravite: 'erreur',
    ligne,
    message: `l’envoi d’un fichier vers le serveur du projet (${ecrit}) n’est pas encore disponible sur la cible ${cible} : compilez pour le web ou le bureau, ou essayez-le avec humalis lancer.`,
  }));
}
