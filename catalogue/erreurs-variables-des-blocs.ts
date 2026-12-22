/**
 * Les messages d'une variable déclarée dans un bloc et changée par un événement. Rangés à part et ajoutés à la fin du
 * catalogue (`erreurs.ts`). Aucun message n'est écrit ici : le site affiche celui que produit le compilateur.
 */
import type { EntreeErreur, GroupeErreur } from './erreurs';

const e = (
  id: string,
  groupe: GroupeErreur,
  titre: string,
  explication: string,
  correction: string,
  fautif: string,
  corrige: string,
  motif: string,
  options: { gravite?: 'erreur' | 'avertissement'; sites?: number; atteignable?: boolean } = {},
): EntreeErreur => ({
  id, groupe, titre, explication, correction, fautif, corrige, motif,
  gravite: options.gravite ?? (groupe === 'avertissement' ? 'avertissement' : 'erreur'),
  sites: options.sites ?? 1,
  atteignable: options.atteignable ?? true,
});

const page = (...lignes: string[]) => ['page "accueil" :', '    titre "Accueil"', ...lignes.map((l) => `    ${l}`)].join('\n');

export const ENTREES_ERREURS_VARIABLES_DES_BLOCS: EntreeErreur[] = [
  e('variable-de-ligne-changee', 'sens', 'Une variable de ligne changée par un événement',
    'Dans un « pour chaque », une variable suit sa ligne, mais un événement change une variable de la page : il n’y en aurait qu’une pour toutes les lignes.',
    'Mets la ligne dans un composant : chaque exemplaire garde sa variable. Si une seule variable suffit, déclare-la avant la boucle.',
    page('variable taches = ["Lire", "Écrire"]', 'pour chaque tache dans taches :', '    variable ouvert = faux', '    bouton "Voir"', '    quand l\'utilisateur clique sur "Voir" :', '        changer ouvert par vrai', '    si ouvert :', '        texte tache'),
    ['composant "UneTache" :', '    parametre tache', '    variable ouvert = faux', '    bouton "Voir"', '    quand l\'utilisateur clique sur "Voir" :', '        changer ouvert par vrai', '    si ouvert :', '        texte tache', '', page('variable taches = ["Lire", "Écrire"]', 'pour chaque tache dans taches :', '    UneTache avec tache tache')].join('\n'),
    'est déclarée dans une boucle'),
  e('variable-de-bloc-depart', 'sens', 'Une valeur de départ qui n’existe qu’ici',
    'Une variable de bloc qu’un événement change devient une variable de la page. Sa valeur de départ est donc lue à l’ouverture de la page, quand ce qu’elle lit dans ce « si » ou ce bloc n’existe peut-être pas encore.',
    'Déclare la variable en haut de la page, et donne-lui sa valeur dans un événement.',
    page('variable produit = rien', 'si produit n\'est pas rien :', '    variable choix = produit.nom', '    bouton "Effacer"', '    quand l\'utilisateur clique sur "Effacer" :', '        changer choix par ""', '    texte choix'),
    page('variable produit = rien', 'variable choix = ""', 'si produit n\'est pas rien :', '    bouton "Choisir"', '    quand l\'utilisateur clique sur "Choisir" :', '        changer choix par produit.nom', '    texte choix'),
    "qui n'existe qu'ici"),
  e('evenement-page-ligne', 'sens', 'Un événement de toute la page lit la ligne d’une boucle',
    'Le chargement de la page, une touche du clavier ou la fermeture d’une fenêtre ont lieu pour toute la page. Écrits dans un « pour chaque », ils ne savent pas de quelle ligne il s’agit.',
    'Mets la ligne dans un composant : chaque exemplaire a son propre événement. Sinon, écris l’événement hors de la boucle.',
    page('variable noms = ["Léa", "Sam"]', 'variable dernier = ""', 'pour chaque nom dans noms :', '    texte nom', '    quand la page se charge :', '        changer dernier par nom', 'texte dernier'),
    page('variable noms = ["Léa", "Sam"]', 'variable dernier = ""', 'pour chaque nom dans noms :', '    texte nom', 'quand la page se charge :', '    changer dernier par element 2 de noms', 'texte dernier'),
    'a lieu pour toute la page, pas pour une ligne'),
];
