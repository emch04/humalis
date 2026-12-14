/**
 * Les messages des listes lues par position et des calculs sur les nombres : « element 2 de notes »,
 * « changer element 2 de notes par … », « liste de 10 fois 0 », « racine de x », « reste de a par b »,
 * « quotient de a par b ». Rangés à part et ajoutés au catalogue (`erreurs.ts`).
 * Comme partout : le site affiche le message que produit le compilateur.
 */
import type { EntreeErreur, GroupeErreur } from './erreurs';

const e = (id: string, groupe: GroupeErreur, titre: string, explication: string, correction: string, fautif: string, corrige: string, motif: string, sites = 1): EntreeErreur => ({
  id, groupe, titre, explication, correction, fautif, corrige, motif, gravite: 'erreur', sites, atteignable: true,
});

/** Une page qui affiche un calcul. */
const calcul = (lignes: string[], affiche = '{x}') => ['page "accueil" :', '    titre "Accueil"', ...lignes.map((l) => `    ${l}`), `    texte "${affiche}"`].join('\n');

/** Une page dont le bouton « Changer » fait `action` sur la liste `notes` (et une variable `nom`). */
const clic = (action: string) => [
  'page "accueil" :',
  '    titre "Accueil"',
  '    variable notes = [12, 15, 9]',
  '    variable nom = "Awa"',
  '    bouton "Changer"',
  '    quand l\'utilisateur clique sur "Changer" :',
  `        ${action}`,
  '    texte "{nom} : {notes}"',
].join('\n');

const NOTES = 'variable notes = [12, 15, 9]';

/** Une page dont le bouton « Avancer » parcourt des voitures et les change. */
const boucle = (liste: string, ...actions: string[]) => [
  'page "accueil" :',
  '    titre "Accueil"',
  '    variable trafic = [fiche avec z 1, fiche avec z 5]',
  '    bouton "Avancer"',
  '    quand l\'utilisateur clique sur "Avancer" :',
  `        pour chaque auto dans ${liste} :`,
  ...actions.map((a) => `            ${a}`),
  '    texte "{nombre de trafic}"',
].join('\n');
const AVANCE = 'changer auto.z par auto.z + 1';

export const ENTREES_ERREURS_LISTES_NOMBRES: EntreeErreur[] = [
  e('boucle-change-liste-calculee', 'sens', 'Changer les fiches d’une liste calculée',
    'Dans une boucle, changer une fiche la change dans la liste. Une liste calculée sur place n’est gardée nulle part : le changement serait perdu.',
    'Garde la liste dans une variable, ou parcours directement celle d’où elle vient.',
    boucle('trier trafic par z', AVANCE), boucle('trafic dont z est superieur a 2', AVANCE),
    'ne peut pas changer ici : cette boucle parcourt une liste calculée'),
  e('boucle-change-et-retire', 'sens', 'Retirer une autre fiche pendant qu’on change celles de la liste',
    'La boucle suit la place de chaque fiche pour la changer. Elle peut retirer celle du tour, pas une autre.',
    'Retire la fiche du tour, ou retire les autres dans une boucle à part.',
    boucle('trafic', AVANCE, 'retirer (premier de trafic) de trafic'), boucle('trafic', AVANCE, 'retirer auto de trafic'),
    'elle peut en retirer celle du tour'),
  e('boucle-change-et-remplace', 'sens', 'Remplacer la liste pendant qu’on change ses fiches',
    'La boucle range chaque fiche changée à sa place dans la liste : elle ne peut pas être remplacée en même temps.',
    'Change la liste après la boucle, ou juste avant « arreter ».',
    boucle('trafic', AVANCE, 'changer trafic par []'), boucle('trafic', AVANCE, 'changer trafic par []', 'arreter'),
    'on ne remplace pas la liste en même temps'),
  e('element-position-nombre', 'sens', 'Une position qui n’est pas un nombre',
    '« element … de » lit l’élément à une position : 1 pour le premier, 2 pour le deuxième…',
    'Donne la position en nombre : element 2 de notes.',
    calcul([NOTES, 'calcul x = element "deux" de notes']), calcul([NOTES, 'calcul x = element 2 de notes']),
    '« element … de » attend une position en nombre'),
  e('element-position-entiere', 'sens', 'Une position avant le début de la liste',
    'Les positions d’une liste commencent à 1 : element 1 de notes est le premier élément.',
    'Écris une position entière, à partir de 1.',
    calcul([NOTES, 'calcul x = element 0 de notes']), calcul([NOTES, 'calcul x = element 1 de notes']),
    'la position est un nombre entier, à partir de 1'),
  e('element-pas-une-liste', 'sens', 'Une position dans ce qui n’est pas une liste',
    '« element … de » lit une liste : un texte ou un nombre n’a pas de positions.',
    'Lis une liste, ou un caractère avec une autre tournure.',
    calcul(['variable nom = "Awa"', 'calcul x = element 1 de nom']), calcul([NOTES, 'calcul x = element 1 de notes']),
    '« element … de » lit une liste'),
  e('liste-de-nombre', 'sens', 'Un nombre d’éléments qui n’est pas un nombre',
    '« liste de 10 fois 0 » donne une liste de 10 zéros : le nombre d’éléments vient juste après « liste de ».',
    'Écris le nombre d’éléments en nombre : liste de 3 fois 0.',
    calcul(['calcul x = liste de "trois" fois 0'], '{nombre de x}'), calcul(['calcul x = liste de 3 fois 0'], '{nombre de x}'),
    '« liste de … fois » attend un nombre d\'éléments'),
  e('liste-de-entier', 'sens', 'Un nombre d’éléments à virgule ou négatif',
    'Une liste a un nombre entier d’éléments : zéro ou plus.',
    'Écris un nombre entier : liste de 3 fois 0.',
    calcul(['calcul x = liste de 2,5 fois 0'], '{nombre de x}'), calcul(['calcul x = liste de 2 fois 0'], '{nombre de x}'),
    'le nombre d\'éléments est un entier, zéro ou plus'),
  e('operation-nombre-attendu', 'sens', 'Une racine, un reste ou un quotient d’un texte',
    '« racine de », « reste de … par … » et « quotient de … par … » calculent sur des nombres.',
    'Donne un nombre : racine de 16.',
    calcul(['calcul x = racine de "seize"']), calcul(['calcul x = racine de 16']),
    '« racine de » attend un nombre'),
  e('reste-par-zero', 'sens', 'Un reste ou un quotient par zéro',
    'On ne divise pas par zéro : « reste de 17 par 0 » n’a pas de valeur.',
    'Divise par un autre nombre.',
    calcul(['calcul x = reste de 17 par 0']), calcul(['calcul x = reste de 17 par 5']),
    'on ne divise pas par zéro'),
  e('racine-negative', 'sens', 'La racine d’un nombre négatif',
    'Un nombre négatif n’a pas de racine carrée.',
    'Prends la racine d’un nombre positif ou nul.',
    calcul(['calcul x = racine de -4']), calcul(['calcul x = racine de 4']),
    'un nombre négatif n\'a pas de racine'),
  e('changer-element-position-nombre', 'sens', 'Changer une position qui n’est pas un nombre',
    '« changer element 2 de notes par 18 » remplace l’élément à cette position : 1 pour le premier.',
    'Donne la position en nombre.',
    clic('changer element "deux" de notes par 18'), clic('changer element 2 de notes par 18'),
    'attend une position en nombre (changer element 1 de notes par …)'),
  e('changer-element-pas-une-liste', 'sens', 'Changer une position de ce qui n’est pas une liste',
    '« changer element … de » change une position d’une liste.',
    'Change une liste, ou change la variable entière : changer nom par "Ali".',
    clic('changer element 1 de nom par "Ali"'), clic('changer nom par "Ali"'),
    'change une position d\'une liste'),
  e('changer-element-type', 'sens', 'Mettre dans une liste une valeur d’une autre sorte',
    'Une liste garde des éléments d’une même sorte : une liste de nombres reçoit des nombres.',
    'Mets une valeur de la même sorte : changer element 1 de notes par 10.',
    clic('changer element 1 de notes par "dix"'), clic('changer element 1 de notes par 10'),
    '« notes » est une liste de nombres ; on ne peut pas y mettre un texte'),
  e('changer-element-de', 'grammaire', 'Changer une position sans « de »',
    '« changer element 3 de notes par 0 » s’écrit avec la position, « de », puis la liste.',
    'Ajoute « de » entre la position et la liste.',
    clic('changer element 1 notes par 10'), clic('changer element 1 de notes par 10'),
    'on écrit : changer element 3 de nombres par 0'),
];
