/**
 * La cible sans temps réel : les pages statiques.
 * Le programme s'y arrête avec une raison claire plutôt que d'y être imité.
 */
import type { Diagnostic } from '../analyse/erreurs.js';
import type { Application } from '../ri/types.js';

export function verifierTempsReelPourLaCible(application: Application, cible: string): Diagnostic[] {
  const serveur = application.serveurs.find((s) => s.routes.some((r) => r.interne !== undefined));
  if (!serveur) return [];
  const phrase = serveur.discussions?.[0] ? `la discussion « ${serveur.discussions[0].nom} »` : serveur.salles?.[0] ? `la salle « ${serveur.salles[0].nom} »` : 'les appels';
  const ligne = serveur.discussions?.[0]?.ligne ?? serveur.salles?.[0]?.ligne ?? 1;
  if (cible === 'statique') return [{ gravite: 'erreur', ligne, message: `${phrase} a besoin d'un serveur en direct : une page statique ne peut pas la montrer. Compilez avec --cible web.` }];
  return [];
}
