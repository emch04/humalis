/**
 * Les mots des tableaux de données (zone « données et analyse ») : dans un programme (DuckDB s'il est installé, sinon
 * l'exécuteur de repli), et dans les pages web et de bureau (DuckDB-WASM si le site héberge ses extensions, sinon
 * l'exécuteur de repli dans la page). Chaque exemple lit « produits.csv » (nom;prix), le fichier que donne l'essai
 * de la table.
 */
import type { EntreeVocabulaire } from './types.js';

const BASE = `type produit :
    nom : texte
    prix : nombre

programme :
    variable produits = lire tableau "produits.csv"
`;

function entree(mot: string, variantes: string[], categorie: EntreeVocabulaire['categorie'], produit: string, description: string, corps: string): EntreeVocabulaire {
  return {
    mot, variantes, categorie, concept: 'tableaux.' + mot.replaceAll(' ', '_'), contextes: ['tournure'], programme: true,
    cibles: { web: null, desktop: null, statique: null, serveur: null },
    statut: 'supporte', etape: 0, couvre: [`duckdb:${produit}`], description, exemple: BASE + corps,
  };
}

/** Les tableaux dans une page : le web les calcule dans le navigateur, le bureau reprend le web. */
const DANS_LA_PAGE = {
  web: { produit: '<table> (DuckDB-WASM ou l’exécuteur de repli, dans la page)' },
  desktop: { produit: '<table> (DuckDB-WASM ou l’exécuteur de repli, dans la page)', note: 'comme la cible web : Electron affiche la page web' },
  serveur: null,
  statique: null,
};

export const ENTREES_TABLEAUX: EntreeVocabulaire[] = [
  {
    mot: 'tableau par', variantes: ['voir plus'], categorie: 'element', concept: 'tableaux.tableau_par', contextes: ['tournure'],
    cibles: DANS_LA_PAGE, statut: 'supporte', etape: 0, couvre: ['html:table'],
    description: '« tableau bilan par 50 » montre les lignes d’un tableau de données dans une page, 50 à la fois, puis « Voir plus ». Un calcul de page qui lit un tableau se calcule à part : « bilan est en chargement » le temps du calcul, « erreur de bilan » s’il échoue. « lire tableau choisi » lit le fichier choisi par la personne, sur son appareil (le type écrit donne ses colonnes).',
    exemple: 'page "accueil" :\n    calcul produits = lire tableau "produits.csv"\n    calcul chers = trier produits par prix decroissant\n    si chers est en chargement :\n        texte "Calcul en cours…"\n    tableau chers par 50\n',
  },
  entree('lire tableau', ['separateur', 'virgule decimale', 'sans entete'], 'valeur', 'read_csv',
    '« lire tableau "ventes.csv" » lit un tableau de données (CSV, JSON, Parquet), sans le charger en entier. Options : avec separateur ";", et virgule decimale, sans entete. Le type « (tableau de vente) » donne les colonnes quand le fichier n’est pas là à la compilation.',
    '    afficher nombre de produits\n'),
  entree('en tableau', ['en liste'], 'valeur', 'VALUES',
    '« en tableau de l » fait d’une liste de fiches un tableau ; « en liste de t » lit toutes les lignes d’un tableau en liste de fiches.',
    '    variable petit = en tableau de [fiche avec nom "Livre" et prix 12]\n    variable lignes = en liste de produits\n    afficher nombre de lignes\n    afficher nombre de petit\n'),
  entree('colonnes de', ['sans colonne', 'sans colonnes'], 'valeur', 'SELECT',
    '« colonnes nom et prix de t » garde ces colonnes ; « t sans la colonne prix » les retire ; « colonnes de t » donne le nom et le type de chaque colonne.',
    '    afficher colonnes nom de produits\n    afficher produits sans la colonne prix\n    afficher colonnes de produits\n'),
  entree('avec colonne', ['a la place'], 'valeur', 'SELECT … AS',
    '« t avec colonne ttc = prix * 1,2 » calcule une colonne sur chaque ligne ; « t avec la colonne montant a la place de prix » renomme une colonne.',
    '    afficher produits avec colonne ttc = prix * 1,2 et colonne double = ttc * 2\n    afficher produits avec la colonne montant a la place de prix\n'),
  entree('puis par', [], 'option', 'ORDER BY',
    '« trier t par categorie puis par prix decroissant » : plusieurs clés, les textes dans l’ordre français, à égalité dans l’ordre d’avant.',
    '    afficher trier produits par nom puis par prix decroissant\n'),
  entree('resume', ['regroupe'], 'valeur', 'GROUP BY',
    '« resume de t : », puis « calcul total = somme de prix » (somme, moyenne, minimum, maximum, mediane, ecart type, nombre) et « regroupe par categorie et mois de jour ». Sans « regroupe par », une seule ligne, lue comme une fiche.',
    '    variable bilan = resume de produits :\n        calcul total = somme de prix\n        calcul combien = nombre de produits\n        calcul ecart = ecart type de prix\n        calcul median = mediane de prix\n        regroupe par nom\n    afficher bilan\n'),
  entree('compter', [], 'valeur', 'GROUP BY … ORDER BY count(*) DESC',
    '« compter t par categorie » : le nombre de lignes de chaque valeur, de la plus fréquente à la moins fréquente.',
    '    afficher compter produits par nom\n'),
  entree('joindre et', ['en gardant toutes lignes', 'tout', 'en reliant'], 'valeur', 'JOIN',
    '« joindre a et b par client_id » relie les lignes qui ont la même valeur ; « en gardant toutes les lignes de a » garde aussi celles de a sans correspondance ; « en reliant a.x avec b.y » quand les colonnes ont deux noms.',
    '    variable stocks = en tableau de [fiche avec nom "Livre" et quantite 3]\n    afficher joindre produits et stocks par nom\n    afficher joindre produits et stocks par nom en gardant toutes les lignes de produits\n    variable rayons = en tableau de [fiche avec article "Livre" et rayon "B"]\n    afficher joindre produits et rayons en reliant produits.nom avec rayons.article en gardant toutes les lignes\n'),
  entree('manquants', ['sans manquants', 'en remplissant'], 'valeur', 'IS NULL',
    '« nombre de manquants de t.c » compte les cases vides ; « t sans manquants [de c] » retire les lignes qui en ont ; « t en remplissant les manquants de c par 0 » les remplace.',
    '    afficher nombre de manquants de produits.prix\n    afficher produits sans manquants\n    afficher produits sans manquants de prix\n    afficher produits en remplissant les manquants de prix par 0\n'),
  entree('statistiques', [], 'valeur', 'SUMMARIZE',
    '« statistiques de t » : pour chaque colonne de nombres, le nombre de valeurs, les manques, le minimum, le maximum, la moyenne, l’écart type et les quartiles.',
    '    afficher statistiques de produits\n'),
  entree('tableau croise', [], 'valeur', 'PIVOT',
    '« tableau croise de t par region et mois de jour avec somme de prix » : une ligne par valeur de la première clé, une colonne par valeur de la seconde.',
    '    afficher tableau croise de produits par nom et prix avec nombre de produits\n'),
  entree('cumul', ['rang par', 'precedent', 'suivant', 'moyenne glissante', 'sur lignes', 'dans chaque'], 'valeur', 'OVER (ORDER BY …)',
    '« cumul de c », « rang par c [decroissant] », « precedent de c », « suivant de c » et « moyenne glissante de c sur 7 lignes » lisent les lignes voisines, dans l’ordre du tableau (après un tri) ; « dans chaque g » recommence à chaque groupe. Ils s’emploient dans « avec colonne … = … ».',
    '    variable suivi = (trier produits par nom) avec colonne cumul = cumul de prix et colonne rang = rang par prix decroissant et colonne avant = precedent de prix et colonne apres = suivant de prix et colonne lisse = moyenne glissante de prix sur 3 lignes\n    afficher suivi\n    afficher produits avec colonne par_nom = cumul de prix dans chaque nom\n'),
  entree('requete sql', [], 'valeur', 'SQL de DuckDB',
    '« requete sql : » puis du SQL de DuckDB, décalé : une porte de sortie pour ce que les phrases ne disent pas encore. Les tableaux du programme y sont visibles par leur nom ; « {valeur} » devient un paramètre, jamais collé dans le texte. Une seule requête de lecture ; DuckDB seulement ; un type donne les colonnes du résultat.',
    '    variable seuil = 10\n    variable chers (tableau de produit) = requete sql :\n        SELECT nom, prix FROM produits WHERE prix > {seuil} ORDER BY prix DESC\n    afficher chers\n'),
  entree('debut de mois', ['debut de semaine', 'debut annee'], 'valeur', 'date_trunc',
    '« debut de mois de jour » (et debut de semaine, debut d’annee) : la date du début de la période, pour regrouper par mois ou par semaine.',
    '    variable dates = en tableau de [fiche avec jour "2026-03-14"]\n    afficher dates avec colonne mois = debut de mois de jour et colonne semaine = debut de semaine de jour et colonne annee = debut d\'annee de jour\n'),
];
