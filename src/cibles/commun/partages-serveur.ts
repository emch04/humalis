/**
 * Les variables partagées remplies par une réponse du serveur ou d'une source (« envoyer requete … dans profil ») : à la fin de la
 * session (déconnexion, expiration, suppression ou changement de compte), elles reprennent leur valeur de départ, en mémoire et
 * sur l'appareil. Rien de privé ne reste sur l'écran de connexion. Ce qui doit rester d'une personne à l'autre (un thème) s'écrit
 * « memorisee ».
 */
import type { Application } from '../../ri/types.js';

/** L'application a une connexion : quelqu'un y entre, et en sort. */
export const aUneConnexion = (application: Application): boolean =>
  application.sources.some((s) => s.session) || application.ecrans.some((e) => e.reservee) || /"type":"(?:connexion(?:Google|Apple)?|ouvertureSession|deconnexion|suppressionCompte)"/.test(JSON.stringify([application.ecrans, application.composants, application.disposition]));

/**
 * Les autres variables partagées, celles que la personne a remplies en se servant de l'application (un brouillon, une recherche, une
 * pièce jointe) : quand quelqu'un s'en va vraiment, elles repartent de zéro aussi. « memorisee » dit qu'une valeur reste sur l'appareil :
 * elle reste. « memorisee en secret » part avec la personne : un secret n'est pas pour la suivante. Une connexion n'en efface aucune : la
 * formule choisie avant d'entrer est encore là après.
 */
export function partagesDeLaPersonne(application: Application): Set<string> {
  const duServeur = partagesDuServeur(application);
  return new Set(application.partages.filter((p) => !p.locale && (!p.memorisee || p.secret) && !p.horsLigne && !p.lectureSeule && !duServeur.has(p.nom)).map((p) => p.nom));
}

/**
 * Les secrets gardés par une page ou un composant (« memorisee en secret », sans « partagee ») : ils sont à la personne connectée, et partent
 * du coffre de l'appareil avec elle.
 */
export function secretsDesPages(application: Application): { ecran: string; nom: string }[] {
  if (!aUneConnexion(application)) return [];
  return [...application.ecrans, ...application.composants].flatMap((e) => e.etat.filter((v) => v.memorisee && v.secret).map((v) => ({ ecran: e.nom, nom: v.nom })));
}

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
