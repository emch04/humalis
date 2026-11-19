/**
 * Les messages des fichiers rangés par le serveur : « fichier : fichier accepte … avec maximum … » dans une donnée,
 * et « envoyer fichier … vers "route" » vers le serveur du projet. Rangés à part et ajoutés à la fin du catalogue
 * (`erreurs.ts`). Comme partout : le site affiche le message que produit le compilateur.
 */
import type { EntreeErreur, GroupeErreur } from './erreurs';

const e = (id: string, groupe: GroupeErreur, titre: string, explication: string, correction: string, fautif: string, corrige: string, motif: string): EntreeErreur => ({
  id, groupe, titre, explication, correction, fautif, corrige, motif, gravite: 'erreur', sites: 1, atteignable: true,
});

const CHAMP = '        fichier : fichier accepte pdf avec maximum 20 Mo';
const ACCUEIL = 'page "accueil" :\n    titre "Accueil"';

/** Un serveur dont la donnée « tome » a un champ fichier ; `champ` remplace la ligne du champ, `plus` s'ajoute au serveur. */
const serveur = (champ = CHAMP, plus = '', droits = '        tout le monde peut lire tome\n        tout le monde peut creer tome\n        seul admin peut modifier tome') =>
  `serveur "medias" :\n${plus}    donnee tome :\n        titre : texte\n${champ}\n    route "tomes" :\n${droits}`;

/** Le serveur, puis une page d'administration qui choisit un PDF et lance `action` au clic. */
const page = (action: string, avant = '') =>
  `${serveur()}\n\npage "import" reservee a admin sinon vers "accueil" :\n    titre "Importer"\n    variable choisi = rien\n    variable tome = rien\n    fichier "Choisir un PDF" dans choisi accepte pdf\n    bouton "Envoyer"\n    quand l'utilisateur clique sur "Envoyer" :\n${avant}        ${action}\n\n${ACCUEIL}`;
const ENVOI = 'envoyer fichier choisi vers "tomes" avec titre = "Frieren" fichier dans tome';

export const ENTREES_ERREURS_FICHIERS_SERVEUR: EntreeErreur[] = [
  e('fichier-serveur-liste', 'sens', 'Une liste de fichiers',
    'Une donnée a un seul champ fichier pour l’instant : une liste de fichiers n’existe pas encore.',
    'Garde un seul champ « fichier », ou range chaque fichier dans sa propre fiche.',
    `${serveur('        pages : liste de fichier accepte pdf avec maximum 20 Mo')}\n\n${ACCUEIL}`, `${serveur()}\n\n${ACCUEIL}`,
    'une liste de fichiers n’existe pas encore'),
  e('fichier-serveur-deux', 'sens', 'Deux champs fichier dans une donnée',
    'Une donnée a un seul champ fichier pour l’instant.',
    'Garde un seul champ fichier, ou range l’autre fichier dans une autre donnée.',
    `${serveur(`        couverture : fichier accepte images avec maximum 2 Mo\n${CHAMP}`)}\n\n${ACCUEIL}`, `${serveur()}\n\n${ACCUEIL}`,
    'a déjà un champ fichier'),
  e('fichier-serveur-sans-accepte', 'sens', 'Un champ fichier qui n’accepte rien de précis',
    'Le serveur ne range que ce qui est écrit après « accepte » : des familles (images, pdf, documents, audio, videos) ou des extensions avec leur point.',
    'Écris ce que le champ accepte, par exemple accepte pdf ou accepte ".cbz", ".epub".',
    `${serveur('        fichier : fichier avec maximum 20 Mo')}\n\n${ACCUEIL}`, `${serveur()}\n\n${ACCUEIL}`,
    'ne dit pas ce qu’il accepte'),
  e('fichier-serveur-sans-maximum', 'sens', 'Un champ fichier sans taille maximale',
    'Le serveur coupe un envoi trop gros en le lisant : il lui faut une limite.',
    'Ajoute « avec maximum » et une taille, par exemple avec maximum 20 Mo.',
    `${serveur('        fichier : fichier accepte pdf')}\n\n${ACCUEIL}`, `${serveur()}\n\n${ACCUEIL}`,
    'n’a pas de taille maximale'),
  e('fichier-serveur-compte', 'sens', 'Un fichier dans le compte',
    'Les champs du compte vivent dans les packs de connexion, qui ne rangent pas de fichier.',
    'Range le fichier dans une donnée « par compte », avec sa route.',
    `${serveur(CHAMP, '    compte :\n        avatar : fichier accepte images avec maximum 1 Mo\n')}\n\n${ACCUEIL}`, `${serveur(CHAMP, '    compte :\n        surnom : texte\n')}\n\n${ACCUEIL}`,
    'un compte n’a pas de champ fichier'),
  e('fichier-serveur-depart', 'sens', 'Un fichier dans les données de départ',
    'Un fichier arrive par un envoi : les données de départ n’en écrivent pas.',
    'Retire le champ fichier de la fiche de départ.',
    `${serveur()}\n    donnees de depart pour tome :\n        titre "A", fichier "a.pdf"\n\n${ACCUEIL}`, `${serveur()}\n    donnees de depart pour tome :\n        titre "A"\n\n${ACCUEIL}`,
    'pas dans les données de départ'),
  e('fichier-serveur-logique', 'sens', 'Le serveur qui écrit un fichier',
    'Seul un envoi remplit un champ fichier : le serveur ne l’écrit pas lui-même.',
    'Retire ce champ de « creer » ou de « changer ».',
    `${serveur(CHAMP, '', '        tout le monde peut lire tome\n        tout le monde peut creer tome\n        seul admin peut modifier tome\n        seul admin peut faire "vider" sur tome :\n            changer tome.fichier par "x"')}\n\n${ACCUEIL}`,
    `${serveur(CHAMP, '', '        tout le monde peut lire tome\n        tout le monde peut creer tome\n        seul admin peut modifier tome\n        seul admin peut faire "vider" sur tome :\n            changer tome.titre par "x"')}\n\n${ACCUEIL}`,
    'seul un envoi le remplit'),
  e('envoi-fichier-route-sans-champ-fichier', 'sens', 'Envoyer un fichier vers une donnée sans champ fichier',
    'Le serveur range le fichier dans le champ fichier de la donnée de la route : il en faut un.',
    'Ajoute un champ fichier à la donnée, par exemple fichier : fichier accepte pdf avec maximum 20 Mo.',
    page(ENVOI).replace(`${CHAMP}\n`, ''), page(ENVOI),
    'n’a pas de champ fichier : ajoutez-en un'),
  e('envoi-fichier-serveur-corps-brut', 'sens', '« en corps brut » ou « sous le nom » vers le serveur du projet',
    'Le serveur du projet reçoit toujours un formulaire, avec le fichier sous le nom de son champ.',
    'Retire « en corps brut » ou « sous le nom ».',
    page(ENVOI.replace('vers "tomes"', 'vers "tomes" sous le nom "pdf"')), page(ENVOI),
    'règlent l’envoi vers une source'),
  e('envoi-fichier-serveur-champ-fichier', 'sens', 'Le fichier redonné dans « avec »',
    'Le fichier part déjà avec « envoyer fichier » : « avec » donne les autres champs de la fiche.',
    'Retire le champ fichier de « avec ».',
    page(ENVOI.replace('titre = "Frieren"', 'titre = "Frieren" et fichier = "x"')), page(ENVOI),
    'est le fichier envoyé'),
  e('requete-donnee-avec-fichier', 'sens', 'Créer par une requête une fiche qui a un fichier',
    'Une fiche qui a un champ fichier se crée en envoyant le fichier : le serveur attend un formulaire, avec le fichier et les autres champs ensemble.',
    'Écris envoyer fichier … vers "…" avec … à la place de envoyer requete.',
    page('envoyer requete vers "tomes" avec titre = "Frieren" dans tome'), page(ENVOI),
    'une fiche se crée avec envoyer fichier'),
  e('modification-champ-fichier', 'sens', 'Changer le fichier d’une fiche',
    'Le fichier d’une fiche arrive à sa création et ne se change pas ensuite.',
    'Supprime la fiche, puis envoies-en une nouvelle.',
    page('modifier tome dans "tomes" avec fichier = "autre"', `        ${ENVOI}\n`), page('modifier tome dans "tomes" avec titre = "autre"', `        ${ENVOI}\n`),
    'le fichier d’une fiche ne se change pas'),
];
