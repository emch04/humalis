/**
 * Les variables partagées remplies par une réponse du serveur ou d'une source (« envoyer requete … dans profil ») : à la fin de la
 * session (déconnexion, expiration, suppression ou changement de compte), elles reprennent leur valeur de départ, en mémoire et
 * sur l'appareil. Rien de privé ne reste sur l'écran de connexion. Ce que la personne a choisi elle-même (un thème, un filtre)
 * n'est rempli par aucune requête : cela reste.
 */
import type { Application } from '../../ri/types.js';

export function partagesDuServeur(application: Application): Set<string> {
  const partages = new Set(application.partages.filter((p) => !p.locale).map((p) => p.nom));
  const remplies = new Set<string>();
  const parcourir = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(parcourir);
    if (!x || typeof x !== 'object') return;
    const o = x as { type?: unknown; resultat?: unknown };
    if (o.type === 'requete' && typeof o.resultat === 'string' && partages.has(o.resultat)) remplies.add(o.resultat);
    Object.values(o).forEach(parcourir);
  };
  parcourir([application.ecrans, application.composants, application.fonctions, application.disposition]);
  return remplies;
}
