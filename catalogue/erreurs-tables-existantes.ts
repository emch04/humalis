/**
 * Les messages d'une donnée rangée dans une table qui existe déjà : « donnee commande dans la table "orders" ». Rangés à part et
 * ajoutés à la fin du catalogue (`erreurs.ts`). Aucun message n'est écrit ici : le site affiche celui que produit le compilateur.
 */
import type { EntreeErreur, GroupeErreur } from './erreurs';

const e = (
  id: string,
  titre: string,
  explication: string,
  correction: string,
  fautif: string,
  corrige: string,
  motif: string,
  options: { groupe?: GroupeErreur; gravite?: 'erreur' | 'avertissement'; sites?: number } = {},
): EntreeErreur => ({
  id, groupe: options.groupe ?? 'sens', titre, explication, correction, fautif, corrige, motif,
  gravite: options.gravite ?? 'erreur',
  sites: options.sites ?? 1,
  atteignable: true,
});

/** Une boutique dans la table « shops », ses commandes dans « orders ». */
const programme = (o: { table?: string; debut?: string[]; nom?: string; total?: string; fin?: string[]; bas?: string[] } = {}) => [
  'serveur "commerce" :',
  '    roles gerant',
  '    donnee boutique dans la table "shops" :',
  '        nom : texte dans la colonne "name"',
  `    donnee commande par boutique${o.table ?? ' dans la table "orders"'} :`,
  ...(o.debut ?? []),
  `        ${o.nom ?? 'boutique : boutique dans la colonne "shop_id"'}`,
  `        ${o.total ?? 'total : nombre'}`,
  ...(o.fin ?? []),
  '    route "boutiques" :',
  '        seul gerant peut lire et creer et modifier et supprimer boutique',
  '    route "commandes" :',
  '        seul gerant peut lire et creer et modifier et supprimer commande',
  ...(o.bas ?? []),
].join('\n');
const BON = programme();
/** Une donnée que le serveur range lui-même : ni table, ni colonne. */
const ORDINAIRE = (ligne: string) => `serveur "boutique" :\n    donnee produit :\n${ligne}        nom : texte\n    route "produits" :\n        tout le monde peut lire produit\n        seul admin peut creer et modifier et supprimer produit`;
const CLE = (ligne: string) => programme({ debut: [`        ${ligne}`] });
const DEUX = 'identifiant dans les colonnes "shop_id" et "order_id"';
const LOCALE = (table: string) => `serveur "carnet" :
    donnee note par compte${table} :
        titre : texte
    route "notes" :
        connecte peut lire note
        connecte peut creer note
        connecte peut modifier note
        connecte peut supprimer note

donnee locale notes :
    titre : texte
    synchronisee avec "notes"

page "accueil" :
    titre "Notes"
    pour chaque n dans notes :
        texte n.titre`;

export const ENTREES_ERREURS_TABLES_EXISTANTES: EntreeErreur[] = [
  e('table-existante-nom', 'Un nom de table impossible',
    'Le nom de la table part tel quel dans la base de données. Il ne contient que des lettres sans accent, des chiffres et « _ », et peut commencer par le nom d’un schéma : « public.orders ».',
    'Recopie le nom de la table, exactement comme dans la base.',
    programme({ table: ' dans la table "mes commandes"' }), BON,
    'ne peut pas nommer une table'),
  e('table-existante-colonne', 'Un nom de colonne impossible',
    'Comme la table, une colonne porte un nom simple : des lettres sans accent, des chiffres et « _ ». Le même message vaut pour la colonne d’un champ, pour celle de l’identifiant, et pour chacune des colonnes d’un identifiant composé.',
    'Recopie le nom de la colonne, exactement comme dans la base.',
    programme({ total: 'total : nombre dans la colonne "montant total"' }), BON,
    'ne peut pas nommer une colonne : ', { sites: 3 }),
  e('table-existante-champ-accentue', 'Un champ qui ne peut pas servir de colonne',
    'Sans « dans la colonne », le champ est rangé dans la colonne qui porte son nom. Un nom avec un accent n’en est pas un.',
    'Dis dans quelle colonne le champ est rangé.',
    programme({ total: 'quantité : nombre' }), programme({ total: 'quantité : nombre dans la colonne "quantity"' }),
    'écrivez où il est rangé'),
  e('table-existante-colonne-prise', 'Deux champs dans la même colonne',
    'Une colonne garde une seule valeur. Ici, deux champs (ou un champ et l’identifiant) seraient rangés au même endroit.',
    'Donne à chaque champ sa propre colonne.',
    programme({ total: 'total : nombre dans la colonne "shop_id"' }), BON,
    'chaque champ a sa colonne'),
  e('table-existante-cle-repetee', 'La même colonne deux fois dans l’identifiant',
    'Un identifiant composé réunit des colonnes différentes, par exemple la boutique et le numéro de la commande.',
    'Nomme chaque colonne une seule fois.',
    CLE('identifiant dans les colonnes "shop_id" et "shop_id"'), CLE(DEUX),
    'est citée deux fois dans l\'identifiant composé'),
  e('table-existante-cle-seule', 'Un identifiant composé d’une seule colonne',
    '« dans les colonnes » réunit au moins deux colonnes. Pour une seule, la phrase est au singulier.',
    'Ajoute la deuxième colonne, ou écris « identifiant dans la colonne "…" ».',
    CLE('identifiant dans les colonnes "order_id"'), CLE('identifiant dans la colonne "order_id"'),
    'demande au moins deux colonnes', { groupe: 'syntaxe' }),
  e('table-existante-identifiant-deux-fois', 'L’identifiant écrit deux fois',
    'Une fiche a un seul identifiant : une colonne, ou plusieurs réunies dans une même ligne.',
    'Garde une seule des deux lignes.',
    programme({ debut: ['        identifiant dans la colonne "order_id"', '        identifiant dans la colonne "uid"'] }), CLE('identifiant dans la colonne "order_id"'),
    'est déjà écrit (ligne', { groupe: 'syntaxe', sites: 2 }),
  e('table-existante-identifiant-incomplet', 'Une ligne « identifiant » mal écrite',
    'Après « identifiant dans », on attend « la colonne » ou « les colonnes ».',
    'Écris : identifiant dans la colonne "order_id".',
    CLE('identifiant dans "order_id"'), CLE('identifiant dans la colonne "order_id"'),
    'on écrit : identifiant dans la colonne', { groupe: 'syntaxe' }),
  e('table-existante-identifiant-sans-table', 'Un identifiant sans table existante',
    'Quand le serveur range lui-même une donnée, il choisit ses identifiants. « identifiant dans la colonne » ne sert qu’avec une table qui existe déjà.',
    'Ajoute « dans la table "…" » à la donnée, ou retire cette ligne.',
    ORDINAIRE('        identifiant dans la colonne "uid"\n'), ORDINAIRE(''),
    '« identifiant dans la colonne » vaut pour une table qui existe déjà', { groupe: 'syntaxe' }),
  e('table-existante-identifiants-sans-table', 'Un identifiant composé sans table existante',
    'Un identifiant de plusieurs colonnes vient d’une table qui existe déjà. Une donnée rangée par le serveur n’en a pas besoin.',
    'Ajoute « dans la table "…" » à la donnée, ou retire cette ligne.',
    ORDINAIRE('        identifiant dans les colonnes "a" et "b"\n'), ORDINAIRE(''),
    '« identifiant dans les colonnes » vaut pour une table qui existe déjà', { groupe: 'syntaxe' }),
  e('table-existante-colonne-sans-table', 'Une colonne sans table existante',
    'Quand le serveur range lui-même une donnée, il choisit ses colonnes. « dans la colonne » ne sert qu’avec une table qui existe déjà.',
    'Ajoute « dans la table "…" » à la donnée, ou retire « dans la colonne ».',
    ORDINAIRE('        prix : nombre dans la colonne "price"\n'), ORDINAIRE('        prix : nombre\n'),
    '« dans la colonne » range un champ dans une table qui existe déjà', { groupe: 'syntaxe' }),
  e('table-existante-colonne-deux-fois', 'Deux colonnes pour un seul champ',
    'Un champ est rangé dans une seule colonne.',
    'Garde une seule fois « dans la colonne ».',
    programme({ total: 'total : nombre dans la colonne "total" dans la colonne "amount"' }), programme({ total: 'total : nombre dans la colonne "amount"' }),
    'est déjà dans la colonne', { groupe: 'syntaxe' }),
  e('table-existante-index', 'Un index sur une table existante',
    '« index sur » crée un index dans la base. Humalis ne change jamais une table qui existe déjà.',
    'Retire « index sur » ; s’il en faut un, ajoute-le toi-même dans la base.',
    programme({ fin: ['        index sur total'] }), BON,
    'Humalis ne change pas la table existante'),
  e('table-existante-type', 'Un champ qu’une table existante ne sait pas ranger',
    'Une colonne garde une valeur simple : un texte, un nombre, un décimal, un booléen, une date, ou l’identifiant d’une fiche. Une liste, une fiche ou un fichier n’y tiennent pas.',
    'Change le type du champ, ou range cette donnée dans une donnée ordinaire.',
    programme({ total: 'total : liste de nombre' }), BON,
    'n\'y a pas de colonne'),
  e('table-existante-reference-inconnue', 'Un type inconnu dans une table existante',
    'Dans une table existante, un champ peut aussi avoir pour type le nom d’une autre donnée du serveur : il garde alors l’identifiant de sa fiche. Ce nom-ci n’est ni un type ni une donnée.',
    'Corrige le nom, ou déclare la donnée.',
    programme({ total: 'livreur : transporteur' }), programme({ total: 'livreur : boutique dans la colonne "seller_id"' }),
    'n\'est ni un type de champ ni une donnée de ce serveur'),
  e('table-existante-unique', '« unique » dans une table existante',
    '« unique » ferait créer un index par Humalis, qui ne change jamais une table existante. Si la base refuse déjà les doublons, le serveur le dira tout seul.',
    'Retire « unique ».',
    programme({ total: 'total : nombre unique' }), BON,
    'l\'unicité est gardée par la base'),
  e('table-existante-secret', '« en secret » dans une table existante',
    '« en secret » chiffre la valeur avant de la ranger. Les autres programmes qui lisent cette table ne la comprendraient plus.',
    'Retire « en secret », ou garde cette valeur dans une donnée ordinaire.',
    programme({ total: 'total : texte en secret' }), programme({ total: 'total : texte' }),
    'une table existante garde ses valeurs telles que les autres programmes les lisent'),
  e('table-existante-champ-renomme', 'Un champ renommé dans une table existante',
    '« (avant "…") » fait réécrire les fiches déjà enregistrées. Humalis ne change jamais d’un coup les lignes d’une table existante.',
    'Dis plutôt dans quelle colonne le champ est rangé.',
    programme({ total: 'total : nombre (avant "prix")' }), programme({ total: 'total : nombre dans la colonne "prix"' }),
    'Humalis ne change jamais d\'un coup les lignes'),
  e('table-existante-sens', 'La recherche par le sens dans une table existante',
    'Chercher par le sens demande de garder un calcul à côté de chaque fiche. Ce n’est pas encore possible dans une table existante.',
    'Retire « cherchable par le sens », ou range ce texte dans une donnée ordinaire.',
    programme({ total: 'total : texte cherchable par le sens' }), programme({ total: 'total : texte' }),
    'ce n\'est pas encore possible dans une table existante'),
  e('table-existante-donnees-de-depart', 'Des fiches de départ dans une table existante',
    'Une table qui existe déjà a ses propres lignes. Humalis n’y ajoute jamais de fiches au démarrage.',
    'Retire « donnees de depart », ou ajoute ces lignes toi-même dans la base.',
    programme({ bas: ['    donnees de depart pour boutique :', '        nom "Kin"'] }), BON,
    'n\'y écrit jamais de fiches de départ'),
  e('table-existante-synchronisee', 'Une donnée locale synchronisée avec une table existante',
    'Pour suivre les changements, la synchronisation pose des déclencheurs sur la table. Humalis ne change jamais une table existante.',
    'Synchronise avec une donnée que le serveur range lui-même.',
    LOCALE(' dans la table "notes"'), LOCALE(''),
    'n\'y pose pas les déclencheurs de la synchronisation'),
];
