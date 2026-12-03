import type { EntreeVocabulaire } from './types.js';

// Le multijoueur des jeux (étape 6D) : les salons du serveur Humalis.

const exemple = `serveur "course" :
    salon "circuit" jusqu'a 4 joueurs a 20 envois par seconde
    quand un joueur rejoint "circuit" :
        envoyer evenement "arrivee" avec fiche avec nom joueur.nom au salon

page "course" :
    variable moi = fiche avec x 0 et y 0
    variable code_salon = ""
    titre "Course"
    bouton "Créer"
    quand l'utilisateur clique sur "Créer" :
        creer un salon "circuit" dans code_salon
        partager moi avec le salon
    quand un evenement "arrivee" arrive :
        changer moi.x par nombre de joueurs du salon
`;

function mot(
  mot: string, categorie: EntreeVocabulaire['categorie'],
  appel: string, description: string, serveur: string | null = null, accentue?: string,
): EntreeVocabulaire {
  const cible = { produit: appel };
  return {
    mot, categorie, contextes: ['tournure'], concept: 'jeu.salon.' + mot.replaceAll(' ', '.'),
    ...(accentue ? { accentue } : {}),
    variantes: [], cibles: { web: cible, desktop: cible, statique: null, serveur: serveur === null ? null : { produit: serveur } },
    statut: 'supporte', etape: 0, couvre: [], exemple, description,
  };
}

export const ENTREES_SALONS = [
  mot('salon', 'structure', '—', 'Dans un serveur : « salon "circuit" jusqu\'a 8 joueurs a 20 envois par seconde » ; de 2 à 16 joueurs, de 10 à 30 envois par seconde.', 'creerSalons(…) et /humalis/salons/<nom>'),
  { ...mot('envois par seconde', 'option', '—', 'La cadence d\'un salon : « salon "circuit" jusqu\'a 8 joueurs a 20 envois par seconde » (de 10 à 30 ; 20 sans la dire).', 'la cadence du salon'), variantes: ['envoi par seconde'] },
  mot('joueur rejoint', 'evenement', '—', 'Sur le serveur : « quand un joueur rejoint "circuit" : » ; « joueur » donne id, nom et compte. « refuser » refuse l\'entrée.', 'bloc « rejoint » du salon'),
  mot('joueur quitte', 'evenement', '—', 'Sur le serveur : « quand un joueur quitte "circuit" : », après un départ ou la fin de la grâce de 15 s.', 'bloc « quitte » du salon'),
  mot('pas salon', 'evenement', '—', 'Sur le serveur : « a chaque pas de "circuit" : », à la cadence du salon, avec « ecart ».', 'bloc « pas » du salon'),
  mot('creer salon', 'action', 'await salonCreer(…)', '« creer un salon "circuit" dans code_salon » : un salon privé ; son code (6 caractères) va dans la variable.', null, 'créer salon'),
  mot('rejoindre salon', 'action', 'await salonRejoindre(…)', '« rejoindre le salon "circuit" » (le premier salon ouvert qui a de la place) ou « … avec code c ».'),
  mot('quitter salon', 'action', 'salonQuitter()', '« quitter le salon ».'),
  mot('partager salon', 'action', 'salonPartager(…)', '« partager moi avec le salon » : la fiche part à la cadence du salon.'),
  mot('envoyer evenement', 'action', 'salonEnvoyer(…)', '« envoyer evenement "tour" avec fiche avec temps t au salon » : fiable et dans l\'ordre.', 'envoi à tous les joueurs du salon', 'envoyer événement'),
  mot('evenement arrive', 'evenement', 'salonEcouter(…)', 'Dans une page : « quand un evenement "tour" arrive : » ; « evenement » est la fiche reçue, « expediteur » qui l\'envoie. Sur le serveur : « … arrive dans "circuit" : ».', 'bloc « evenement » du salon', 'événement arrive'),
  mot('joueurs salon', 'valeur', 'salonJoueurs()', '« joueurs du salon » : les autres joueurs (id, nom, latence, connecte et ce qu\'ils partagent), lissés. Sur le serveur : tous les joueurs.', 'la liste des joueurs du salon'),
  mot('salon connecte', 'comparaison', 'salonConnecte()', '« si le salon est connecte : » : faux avant l\'entrée, pendant une reconnexion, après « quitter le salon ».', null, 'salon connecté'),
  mot('expediteur', 'valeur', 'salonExpediteur()', 'Dans « quand un evenement … arrive » : l\'id du joueur qui l\'a envoyé (« serveur » si c\'est le serveur).', null, 'expéditeur'),
] as const;
