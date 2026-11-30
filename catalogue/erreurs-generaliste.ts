/**
 * Les messages de Humalis généraliste : le programme en ligne de commande (« programme : », les fichiers,
 * « quitter avec le code »), le texte (« decouper », « caractere … de »…) et les dictionnaires. Rangés à part et
 * ajoutés au catalogue (`erreurs.ts`). Comme partout : le site affiche le message que produit le compilateur.
 */
import type { EntreeErreur, GroupeErreur } from './erreurs';

const e = (id: string, groupe: GroupeErreur, titre: string, explication: string, correction: string, fautif: string, corrige: string, motif: string, sites = 1): EntreeErreur => ({
  id, groupe, titre, explication, correction, fautif, corrige, motif, gravite: 'erreur', sites, atteignable: true,
});

/** Un programme dont le corps est `lignes`. */
const programme = (lignes: string[]) => ['programme :', ...lignes.map((l) => `    ${l}`)].join('\n');

/** Une page qui affiche un calcul. */
const calcul = (lignes: string[], affiche = '{x}') => ['page "accueil" :', '    titre "Accueil"', ...lignes.map((l) => `    ${l}`), `    texte "${affiche}"`].join('\n');

/** Une page dont le bouton « Changer » fait `action`. */
const clic = (avant: string[], action: string) => ['page "accueil" :', '    titre "Accueil"', ...avant.map((l) => `    ${l}`), '    bouton "Changer"', '    quand l\'utilisateur clique sur "Changer" :', `        ${action}`, '    texte "Prêt"'].join('\n');

export const ENTREES_ERREURS_GENERALISTE: EntreeErreur[] = [
  e('programme-deux-fois', 'grammaire', 'Deux blocs « programme : »',
    'Un fichier décrit un seul programme en ligne de commande : il commence en haut de son bloc et finit en bas.',
    'Réunissez les deux blocs en un seul, ou écrivez le second comme une fonction.',
    [programme(['afficher "Bonjour"']), programme(['afficher "Au revoir"'])].join('\n\n'), programme(['afficher "Bonjour"', 'afficher "Au revoir"']),
    'un fichier n\'a qu\'un bloc « programme : »'),
  e('ecrire-dans-le-fichier', 'grammaire', 'Écrire sans « le fichier »',
    '« ecrire texte dans le fichier chemin » écrit un texte dans un fichier.',
    'Ajoutez « le fichier » avant le chemin.',
    programme(['ecrire "Bonjour" dans "salut.txt"']), programme(['ecrire "Bonjour" dans le fichier "salut.txt"']),
    'on écrit : ecrire contenu dans le fichier "copie.txt"'),
  e('quitter-avec-le-code', 'grammaire', 'Quitter sans « le code »',
    '« quitter avec le code 1 » arrête le programme avec ce code de sortie.',
    'Écrivez « le code » avant le nombre.',
    programme(['quitter avec 1']), programme(['quitter avec le code 1']),
    'on écrit : quitter avec le code 1'),
  e('fichier-hors-programme', 'sens', 'Un fichier dans une page',
    'Une page ou une fonction n\'a ni fichiers ni terminal : les fichiers et « quitter » s\'écrivent dans le bloc « programme : ».',
    'Écrivez ces actions dans « programme : », et compilez avec --cible programme.',
    clic([], 'lire le fichier "notes.txt" dans contenu'), clic(['variable contenu = ""'], 'changer contenu par "notes"'),
    's\'écrit dans le bloc « programme : »'),
  e('fichier-chemin-texte', 'sens', 'Un chemin ou un code de la mauvaise sorte',
    'Le chemin d\'un fichier est un texte ; le code de « quitter avec le code » est un nombre.',
    'Écrivez le chemin entre guillemets : lire le fichier "notes.txt" dans contenu.',
    programme(['lire le fichier 3 dans contenu']), programme(['lire le fichier "3.txt" dans contenu']),
    'attend le chemin du fichier en texte'),
  e('fichier-variable-texte', 'sens', 'Lire un fichier dans un nombre',
    'Le contenu d\'un fichier est un texte : la variable qui le reçoit est un texte.',
    'Lisez le fichier dans une autre variable, puis convertissez : en nombre de contenu.',
    programme(['variable total = 0', 'lire le fichier "total.txt" dans total']), programme(['lire le fichier "total.txt" dans contenu', 'calcul total = en nombre de contenu']),
    'le contenu d\'un fichier est un texte'),
  e('dictionnaire-attendu-changer', 'sens', 'Changer une clé de ce qui n\'est pas un dictionnaire',
    '« changer valeur de cle dans d par v » change un dictionnaire, créé par « dictionnaire vide ».',
    'Créez le dictionnaire avec : variable prix = dictionnaire vide.',
    clic(['variable prix = [1, 2]'], 'changer valeur de "livre" dans prix par 12'), clic(['variable prix = dictionnaire vide'], 'changer valeur de "livre" dans prix par 12'),
    'change un dictionnaire'),
  e('decouper-texte-attendu', 'sens', 'Découper ou joindre la mauvaise sorte de valeur',
    '« decouper » découpe un texte ; « joindre » joint une liste ; « place de » et « sans espaces de » lisent un texte.',
    'Donnez un texte à découper : decouper "un deux" par " ".',
    calcul(['calcul x = decouper 12 par " "'], '{nombre de x}'), calcul(['calcul x = decouper "1 2" par " "'], '{nombre de x}'),
    'attend un texte à découper'),
  e('dictionnaire-attendu', 'sens', 'Lire une clé dans ce qui n\'est pas un dictionnaire',
    '« valeur de … dans », « cles de » et « a la cle » lisent un dictionnaire, créé par « dictionnaire vide ».',
    'Lisez un dictionnaire : variable prix = dictionnaire vide.',
    calcul(['calcul x = valeur de "livre" dans [1, 2]']), calcul(['variable prix = dictionnaire vide', 'calcul x = valeur de "livre" dans prix']),
    'lit un dictionnaire (variable compte = dictionnaire vide)'),
  e('caractere-position', 'sens', 'Un caractère avant le début du texte',
    'Les positions d\'un texte commencent à 1 : caractere 1 de nom est le premier.',
    'Écrivez une position entière, à partir de 1.',
    calcul(['variable nom = "Awa"', 'calcul x = caractere 0 de nom']), calcul(['variable nom = "Awa"', 'calcul x = caractere 1 de nom']),
    'la position est un nombre entier, à partir de 1 (caractere 1 de nom est le premier)'),
  e('retirer-dans-dictionnaire', 'sens', '« retirer » dans un dictionnaire',
    '« ajouter » et « retirer » changent une liste. Un dictionnaire se change clé par clé.',
    'Changez la valeur de la clé : changer valeur de "a" dans d par …',
    programme(['variable d = dictionnaire vide', 'changer valeur de "a" dans d par 1', 'retirer "a" de d', 'afficher cles de d']), programme(['variable d = dictionnaire vide', 'changer valeur de "a" dans d par 1', 'changer valeur de "a" dans d par 0', 'afficher cles de d']),
    'est un dictionnaire ; on ne peut ajouter ou retirer que dans une liste'),
  e('operation-inconnue', 'grammaire', 'Une opération que Humalis ne connaît pas',
    'Un mot inconnu suivi d\'une valeur (« tangente de 1 ») ne se lit pas : Humalis ne sait pas quelle opération faire.',
    'Employez une opération de Humalis (racine de, valeur absolue de, sinus de…), ou écrivez une fonction.',
    programme(['afficher tangente de 1']), programme(['afficher sinus de 1']),
    'n\'est pas une opération de Humalis'),
  { ...e('liste-virgules-collees', 'sens', 'Une liste écrite sans espaces après les virgules',
    'Une virgule collée entre deux chiffres fait un nombre à virgule : [3,1,2] contient 3,1 et 2, pas trois nombres.',
    'Mettez une espace après chaque virgule qui sépare deux éléments : [3, 1, 2].',
    programme(['variable l = [3,1,2]', 'afficher nombre de l']), programme(['variable l = [3, 1, 2]', 'afficher nombre de l']),
    'une virgule collée entre deux chiffres fait un nombre à virgule'), gravite: 'avertissement' },
];
