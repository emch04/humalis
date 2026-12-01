import type { EntreeVocabulaire } from './types.js';

const exemple = `programme :
    variable etat = fiche avec score 8
    succes "balise" titre "Balise" avec description "Trouver le passage"
    sauvegarder etat dans la partie "départ" avec version 2
    si la partie "départ" existe :
        charger la partie "départ" dans etat
    afficher version de la partie "départ"
    variable emplacements = parties sauvegardees
    supprimer la partie "départ"
    debloquer le succes "balise"
    si le succes "balise" est debloque :
        variable obtenus = succes debloques
`;

function mot(
  mot: string, categorie: EntreeVocabulaire['categorie'],
  appel: string, description: string, accentue?: string,
): EntreeVocabulaire {
  const cible = { produit: appel };
  return {
    mot, categorie, contextes: ['tournure'], concept: 'jeu.' + mot.replaceAll(' ', '.'),
    ...(accentue ? { accentue } : {}),
    variantes: [], cibles: { web: cible, desktop: cible, statique: cible, serveur: null },
    statut: 'supporte', etape: 0, couvre: [], exemple, description,
  };
}

export const ENTREES_PERSISTANCE = [
  mot('sauvegarder', 'action', 'enregistrerPartieHumalis(…)', 'Enregistre une fiche entière dans la partie nommée, sur cet appareil.'),
  mot('charger partie', 'action', 'lirePartieHumalis(…)', 'Charge la partie dans une variable fiche. Une erreur laisse la variable intacte.'),
  mot('supprimer partie', 'action', 'supprimerPartieHumalis(…)', 'Supprime une partie nommée du stockage local.'),
  mot('partie', 'comparaison', 'partieExisteHumalis(…)', '« Si la partie "…" existe » regarde si la sauvegarde est présente et lisible.'),
  mot('version partie', 'option', 'versionPartieHumalis(…)', 'Numérote le format de la sauvegarde. « Version de la partie "…" » lit ce numéro.'),
  mot('parties sauvegardees', 'valeur', 'partiesSauvegardeesHumalis()', 'Les parties lisibles, chacune avec son nom, sa date et sa version.', 'parties sauvegardées'),
  mot('succes', 'action', 'declarerSuccesHumalis(…)', 'Déclare le titre et la description d’un succès local.', 'succès'),
  mot('debloquer succes', 'action', 'debloquerSuccesHumalis(…)', 'Débloque le succès sur cet appareil.', 'débloquer succès'),
  mot('debloque', 'comparaison', 'succesEstDebloqueHumalis(…)', 'Vérifie si le succès est déjà débloqué.', 'débloqué'),
  mot('succes debloques', 'valeur', 'succesDebloquesHumalis()', 'Les succès obtenus, chacun avec son nom, son titre et sa description.', 'succès débloqués'),
] as const;
