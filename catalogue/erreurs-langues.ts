/**
 * Les messages des langues (bloc `langues :`, version `en anglais "…"`, bloc
 * `traductions`, `selecteur de langue`, `changer langue par …`), rangés à part et ajoutés
 * à la fin du catalogue (`erreurs.ts`). Comme partout : aucun message n'est
 * écrit ici, le site affiche celui que produit le compilateur.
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
  gravite: options.gravite ?? 'erreur',
  sites: options.sites ?? 1,
  atteignable: options.atteignable ?? true,
});

/** Retire le premier saut de ligne : on écrit les programmes à partir de la ligne suivante. */
const p = (texte: string): string => texte.replace(/^\n/, '').replace(/\n\s*$/, '');

/** Le bloc des deux langues, en haut du fichier. */
const LANGUES = 'langues :\n    francais\n    anglais\n';

export const ENTREES_ERREURS_LANGUES: readonly EntreeErreur[] = [
  // --- Le bloc « langues » ---
  e('langues-deux-blocs', 'grammaire', 'Deux blocs « langues »',
    'Les langues du site se déclarent une seule fois, en haut du fichier : la première est celle des textes écrits.',
    'Garde un seul bloc « langues » et mets-y toutes les langues, une par ligne.',
    p(`
${LANGUES}
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'un seul bloc « langues »'),
  e('langues-apres-les-pages', 'grammaire', 'Le bloc « langues » après les pages',
    'Humalis doit connaître les langues avant de lire les textes des pages : le bloc s’écrit tout en haut.',
    'Déplace le bloc « langues » au début du fichier.',
    p(`
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"

${LANGUES}
`),
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'le bloc « langues » s\'écrit en haut du fichier'),
  e('langues-ligne-invalide', 'grammaire', 'Une langue entre guillemets',
    'Chaque ligne du bloc « langues » est le nom d’une langue, écrit comme un mot du langage : francais, anglais.',
    'Retire les guillemets autour du nom de la langue.',
    p(`
langues :
    "francais"
    anglais

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'une ligne du bloc « langues » est le nom d\'une langue'),
  e('langues-ligne-nom', 'grammaire', 'Une langue entre guillemets sur la ligne « langues : »',
    'Sur la ligne « langues : », chaque langue est un nom écrit comme un mot du langage : francais, anglais.',
    'Retire les guillemets autour du nom de la langue.',
    p(`
langues : francais, "anglais"

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    p(`
langues : francais, anglais

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'après « langues : », on attend le nom d\'une langue'),
  e('langues-virgule-oubliee', 'grammaire', 'Deux langues sans virgule',
    'Sur une seule ligne, les langues se séparent par des virgules, comme dans une phrase.',
    'Mets une virgule entre deux langues.',
    p(`
langues : francais anglais

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    p(`
langues : francais, anglais

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'séparez les langues par des virgules'),
  e('langues-virgule-de-trop', 'grammaire', 'Une virgule en fin de ligne des langues',
    'Une virgule annonce une autre langue : à la fin de la ligne, elle n’annonce rien.',
    'Retire la dernière virgule, ou écris la langue qui manque.',
    p(`
langues : francais, anglais,

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    p(`
langues : francais, anglais

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'après la virgule, il manque le nom d\'une langue'),
  e('langues-ligne-et-bloc', 'grammaire', 'Des langues sur la ligne et en dessous',
    'Les langues s’écrivent d’une seule façon à la fois : sur la ligne « langues : », ou en dessous, une par ligne.',
    'Garde une seule des deux façons.',
    p(`
langues : francais
    anglais

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    p(`
langues : francais, anglais

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'soit sur la ligne, soit en dessous'),
  e('langue-inconnue', 'sens', 'Une langue que Humalis ne connaît pas',
    'Humalis connaît le nom de quelques langues ; un mot mal écrit n’en fait pas partie.',
    'Corrige le nom de la langue (le message propose le plus proche).',
    p(`
langues :
    francais
    anglai

page "accueil" :
    titre "Bienvenue"
`),
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'n\'est pas une langue connue de Humalis', { sites: 2 }),
  e('langue-pas-disponible', 'sens', 'Une langue pas encore disponible',
    'Une langue connue de Humalis mais dont ses propres messages ne sont pas encore traduits. Aujourd’hui, toutes les langues connues sont disponibles : français, anglais, espagnol, portugais, swahili et lingala.',
    'Choisis une langue disponible.',
    p(`
langues :
    francais
    espagnol

page "accueil" :
    titre "Bienvenue"
`),
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'n\'est pas encore disponible',
    { atteignable: false }),
  e('langues-adresse-mal-ecrite', 'grammaire', 'Une adresse par langue mal écrite',
    'Après les langues, « avec adresse par langue » donne à chaque langue sa propre adresse : /en/accueil pour l’anglais.',
    'Écris la phrase en entier : langues : francais, anglais avec adresse par langue',
    p(`
langues : francais, anglais avec adresse

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    p(`
langues : francais, anglais avec adresse par langue

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'avec adresse par langue'),
  e('langue-en-double', 'sens', 'Une langue écrite deux fois',
    'Chaque langue n’apparaît qu’une fois dans le bloc « langues ».',
    'Retire la ligne en double.',
    p(`
langues :
    francais
    anglais
    anglais

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'est déjà dans le bloc « langues »'),
  e('langues-vide', 'sens', 'Un bloc « langues » vide',
    'Le bloc « langues » annonce les langues du site : sans aucune, il ne dit rien.',
    'Écris les langues en dessous, décalées, une par ligne : la première est celle des textes.',
    p(`
langues :

page "accueil" :
    titre "Bienvenue"
`),
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'le bloc « langues » est vide'),

  // --- Les versions écrites à côté ---
  e('version-sans-langues', 'sens', 'Une version sans bloc « langues »',
    'Une version « en anglais "…" » ne sert que si le site déclare ses langues : Humalis doit savoir laquelle est celle des textes écrits.',
    'Ajoute le bloc « langues : » en haut du fichier, avec francais puis anglais.',
    p(`
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'mais le fichier ne déclare pas ses langues'),
  e('version-langue-non-declaree', 'sens', 'Une version dans une langue non déclarée',
    'Une version n’est écrite que pour une langue du bloc « langues ».',
    'Ajoute la langue au bloc, ou retire cette version.',
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome" en espagnol "Bienvenido"
`),
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'n\'est pas dans le bloc « langues »'),
  e('version-langue-de-base', 'sens', 'Une version dans la langue des textes',
    'La première langue du bloc « langues » est celle des textes écrits tels quels : une version dans cette langue ferait double emploi.',
    'Écris la version dans une autre langue du bloc, par exemple « en anglais ».',
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en francais "Salut" en anglais "Welcome"
`),
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'la version à ajouter est celle d\'une autre langue'),
  e('version-en-double', 'sens', 'Deux versions de la même langue',
    'Un texte a au plus une version dans chaque langue : Humalis ne saurait pas laquelle montrer.',
    'Garde une seule version anglaise.',
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome" en anglais "Hello"
`),
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'pour le même texte'),
  e('version-variable-oubliee', 'avertissement', 'Une version qui oublie une valeur',
    'Le texte de base montre une valeur entre accolades ; sa version ne la montre pas, donc la personne qui lit dans l’autre langue ne la voit pas.',
    'Ajoute la même valeur entre accolades dans la version.',
    p(`
${LANGUES}
page "panier" :
    titre "Le panier" en anglais "The cart"
    variable total = 3
    texte "Total : {total}" en anglais "Total"
`),
    p(`
${LANGUES}
page "panier" :
    titre "Le panier" en anglais "The cart"
    variable total = 3
    texte "Total : {total}" en anglais "Total: {total}"
`),
    'n\'utilise pas {total}', { gravite: 'avertissement' }),
  e('version-dans-un-choix', 'sens', 'Une version dans les valeurs d’un choix',
    'Les valeurs d’un choix ou d’une liste déroulante partent au serveur telles qu’elles sont écrites : si elles changeaient avec la langue, le serveur recevrait tantôt l’une, tantôt l’autre.',
    'Donne à chaque choix traduit sa valeur, écrite après la traduction : elle reste la même dans toutes les langues.',
    p(`
${LANGUES}
page "commande" :
    titre "Commander" en anglais "Order"
    choix "Taille" en anglais "Size" parmi ["Petit" en anglais "Small", "Grand"]
`),
    p(`
${LANGUES}
page "commande" :
    titre "Commander" en anglais "Order"
    choix "Taille" en anglais "Size" parmi ["Petit" en anglais "Small" valeur "S", "Grand" en anglais "Large" valeur "L"]
`),
    'la valeur d\'un choix est envoyée au serveur'),
  e('texte-sans-version', 'avertissement', 'Un texte sans version',
    'Le site déclare plusieurs langues, mais ce texte n’existe que dans la première : la personne qui lit dans une autre langue le verra tel quel.',
    'Écris sa version à côté (« en anglais "…" ») ou dans un bloc « traductions anglais : ». Avant une mise en ligne, « humalis compile --exigeant » refuse les textes oubliés.',
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue"
`),
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    'n\'a pas de version anglaise', { gravite: 'avertissement' }),
  e('bouton-confirmer-sans-version', 'avertissement', 'Un bouton de « confirmer » sans version',
    'Les deux boutons d’une question (« avec oui "…" et non "…" ») se traduisent par le bloc « traductions » : sans leur version, la personne qui lit dans une autre langue verrait la question traduite, mais des boutons en français.',
    'Ajoute chaque mot des boutons au bloc « traductions anglais : ».',
    p(`
${LANGUES}
traductions anglais :
    "Effacer" : "Delete"

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
    bouton "Effacer" en anglais "Delete"
    quand l'utilisateur clique sur "Effacer" :
        confirmer "Tout effacer ?" en anglais "Delete everything?" avec oui "Effacer" et non "Garder" :
            afficher "Fait" en anglais "Done"
`),
    p(`
${LANGUES}
traductions anglais :
    "Effacer" : "Delete"
    "Garder" : "Keep"

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
    bouton "Effacer" en anglais "Delete"
    quand l'utilisateur clique sur "Effacer" :
        confirmer "Tout effacer ?" en anglais "Delete everything?" avec oui "Effacer" et non "Garder" :
            afficher "Fait" en anglais "Done"
`),
    'de « confirmer » n\'a pas de version', { gravite: 'avertissement' }),

  // --- Le bloc « traductions » ---
  e('traductions-sans-langues', 'sens', 'Un bloc « traductions » sans bloc « langues »',
    'Les traductions rangées dans un bloc demandent, comme les versions écrites à côté, de savoir quelles sont les langues du site.',
    'Ajoute le bloc « langues : » en haut du fichier.',
    p(`
traductions anglais :
    "Bienvenue" : "Welcome"

page "accueil" :
    titre "Bienvenue"
`),
    p(`
${LANGUES}
traductions anglais :
    "Bienvenue" : "Welcome"

page "accueil" :
    titre "Bienvenue"
`),
    'le bloc « traductions » demande d\'abord un bloc « langues : »'),
  e('traduction-en-double', 'sens', 'Une traduction donnée deux fois',
    'Chaque texte a au plus une version par langue dans le bloc « traductions ».',
    'Garde une seule ligne pour ce texte.',
    p(`
${LANGUES}
traductions anglais :
    "Bienvenue" : "Welcome"
    "Bienvenue" : "Hello"

page "accueil" :
    titre "Bienvenue"
`),
    p(`
${LANGUES}
traductions anglais :
    "Bienvenue" : "Welcome"

page "accueil" :
    titre "Bienvenue"
`),
    'a déjà une version anglaise dans ce bloc'),
  e('choix-valeur-entre-guillemets', 'grammaire', 'La valeur d’un choix n’est pas un texte écrit',
    'La valeur d’un choix est gardée et envoyée telle quelle : c’est un texte entre guillemets, sans valeur insérée.',
    'Mets la valeur entre guillemets.',
    p(`
${LANGUES}
page "alerte" :
    titre "Alerte" en anglais "Alert"
    liste deroulante "Gravité" en anglais "Severity" parmi ["Haute" en anglais "High" valeur 3, "Basse" en anglais "Low" valeur "basse"]
`),
    p(`
${LANGUES}
page "alerte" :
    titre "Alerte" en anglais "Alert"
    liste deroulante "Gravité" en anglais "Severity" parmi ["Haute" en anglais "High" valeur "haute", "Basse" en anglais "Low" valeur "basse"]
`),
    'la valeur d\'un choix s\'écrit entre guillemets'),
  e('choix-valeur-vide', 'grammaire', 'Un choix a une valeur vide',
    'Une liste où rien n’est choisi vaut déjà un texte vide : un choix qui aurait cette valeur ne se distinguerait pas.',
    'Donne une valeur au choix, ou nomme la liste sans choix avec « avec indice "Toutes" ».',
    p(`
${LANGUES}
page "alerte" :
    titre "Alerte" en anglais "Alert"
    liste deroulante "Gravité" en anglais "Severity" parmi ["Toutes" en anglais "All" valeur "", "Basse" en anglais "Low" valeur "basse"]
`),
    p(`
${LANGUES}
page "alerte" :
    titre "Alerte" en anglais "Alert"
    liste deroulante "Gravité" en anglais "Severity" parmi ["Haute" en anglais "High" valeur "haute", "Basse" en anglais "Low" valeur "basse"] avec indice "Toutes" en anglais "All"
`),
    'une valeur vide est déjà celle de la liste'),
  e('choix-traduction-apres-valeur', 'grammaire', 'La traduction est écrite après la valeur',
    'La traduction suit le texte qu’elle traduit. La valeur, elle, ne se traduit pas : elle vient en dernier.',
    'Écris la traduction juste après le texte, puis la valeur.',
    p(`
${LANGUES}
page "alerte" :
    titre "Alerte" en anglais "Alert"
    liste deroulante "Gravité" en anglais "Severity" parmi ["Haute" valeur "haute" en anglais "High", "Basse" en anglais "Low" valeur "basse"]
`),
    p(`
${LANGUES}
page "alerte" :
    titre "Alerte" en anglais "Alert"
    liste deroulante "Gravité" en anglais "Severity" parmi ["Haute" en anglais "High" valeur "haute", "Basse" en anglais "Low" valeur "basse"]
`),
    'la traduction s\'écrit avant la valeur'),
  e('choix-valeur-manquante', 'grammaire', 'Un choix composé n’a pas de valeur',
    'Un texte qui contient une valeur insérée change pendant que la page vit : il ne peut pas servir de valeur à envoyer.',
    'Écris la valeur après le texte.',
    p(`
page "alerte" :
    variable n = 2
    titre "Alerte"
    choix "Gravité" parmi ["Haute ({n})", "Basse" valeur "basse"]
`),
    p(`
page "alerte" :
    variable n = 2
    titre "Alerte"
    choix "Gravité" parmi ["Haute ({n})" valeur "haute", "Basse" valeur "basse"]
`),
    'ce choix n\'a pas de valeur'),
  e('choix-valeur-en-double', 'grammaire', 'Deux choix ont la même valeur',
    'La page ne saurait pas lequel des deux est choisi.',
    'Donne une valeur différente à chaque choix.',
    p(`
${LANGUES}
page "alerte" :
    titre "Alerte" en anglais "Alert"
    liste deroulante "Gravité" en anglais "Severity" parmi ["Haute" en anglais "High" valeur "haute", "Basse" en anglais "Low" valeur "haute"]
`),
    p(`
${LANGUES}
page "alerte" :
    titre "Alerte" en anglais "Alert"
    liste deroulante "Gravité" en anglais "Severity" parmi ["Haute" en anglais "High" valeur "haute", "Basse" en anglais "Low" valeur "basse"]
`),
    'deux choix ont la valeur'),
  e('choix-texte-pas-texte', 'sens', 'Ce que la personne lit dans un choix n’est pas un texte',
    'Dans une liste où les choix ont leur valeur, ce qui s’écrit avant « valeur » est montré à la personne : c’est un texte.',
    'Mets-le entre guillemets.',
    p(`
page "taille" :
    titre "Taille"
    choix "Taille" parmi [42 valeur "m", "44" valeur "l"]
`),
    p(`
page "taille" :
    titre "Taille"
    choix "Taille" parmi ["42" valeur "m", "44" valeur "l"]
`),
    'ce que la personne lit dans un choix est un texte'),
  e('choix-traduit-par-le-bloc', 'avertissement', 'Un choix traduit par le bloc « traductions » n’a pas sa valeur',
    'Sans valeur à lui, un choix envoie le texte que la personne lit : « Haute » en français, « High » en anglais. Le serveur reçoit deux valeurs pour la même chose.',
    'Donne à chaque choix sa valeur, la même dans toutes les langues.',
    p(`
${LANGUES}
traductions anglais :
    "Haute" : "High"

page "alerte" :
    titre "Alerte" en anglais "Alert"
    liste deroulante "Gravité" en anglais "Severity" parmi ["Haute", "B2"]
`),
    p(`
${LANGUES}
traductions anglais :
    "Haute" : "High"

page "alerte" :
    titre "Alerte" en anglais "Alert"
    liste deroulante "Gravité" en anglais "Severity" parmi ["Haute" valeur "haute", "Basse" en anglais "Low" valeur "basse"]
`),
    'la valeur envoyée change avec la langue', { gravite: 'avertissement' }),
  e('choix-valeur-traduite', 'avertissement', 'La valeur d’un choix est aussi un texte traduit',
    'Le bloc « traductions » traduit ce texte partout où il est écrit, aussi quand la page compare le choix : dans l’autre langue, la comparaison serait fausse.',
    'Donne au choix une valeur qui ne s’affiche nulle part.',
    p(`
${LANGUES}
traductions anglais :
    "Haute" : "High"
    "Basse" : "Low"

page "alerte" :
    titre "Alerte" en anglais "Alert"
    liste deroulante "Gravité" en anglais "Severity" parmi ["Haute" valeur "Haute", "Basse" valeur "basse"]
`),
    p(`
${LANGUES}
traductions anglais :
    "Haute" : "High"
    "Basse" : "Low"

page "alerte" :
    titre "Alerte" en anglais "Alert"
    liste deroulante "Gravité" en anglais "Severity" parmi ["Haute" valeur "haute", "Basse" valeur "basse"]
`),
    'est aussi un texte traduit', { gravite: 'avertissement' }),
  e('traduction-inutilisee', 'avertissement', 'Une traduction qui ne sert à rien',
    'Une ligne du bloc « traductions » vise un texte écrit exactement de la même façon dans le programme. Aucun texte ne correspond : c’est souvent une faute de frappe.',
    'Corrige le texte de la ligne (le message propose le plus proche), ou retire la ligne.',
    p(`
${LANGUES}
traductions anglais :
    "Bienvenu" : "Welcome"

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
`),
    p(`
${LANGUES}
traductions anglais :
    "Bienvenue" : "Welcome"

page "accueil" :
    titre "Bienvenue"
`),
    'cette traduction ne sert à rien', { gravite: 'avertissement' }),

  // --- Choisir la langue ---
  e('selecteur-sans-langues', 'sens', '« selecteur de langue » sans bloc « langues »',
    'Le sélecteur montre les langues du site : il faut d’abord les déclarer.',
    'Ajoute le bloc « langues : » en haut du fichier.',
    p(`
page "accueil" :
    selecteur de langue
    titre "Bienvenue"
`),
    p(`
${LANGUES}
page "accueil" :
    selecteur de langue
    titre "Bienvenue" en anglais "Welcome"
`),
    '« selecteur de langue » demande un bloc « langues : »'),
  e('changer-langue-inconnue', 'sens', '« changer langue par » une langue non déclarée',
    '« langue » est la langue choisie par la personne : elle ne peut prendre que l’une des langues du bloc « langues ».',
    'Écris l’une des langues déclarées, sans guillemets.',
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
    bouton "Español" en anglais "Español"
    quand l'utilisateur clique sur "Español" :
        changer langue par espagnol
`),
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
    bouton "English" en anglais "English"
    quand l'utilisateur clique sur "English" :
        changer langue par anglais
`),
    'attend une langue du bloc « langues »'),
  e('variable-langue', 'sens', 'Une variable qui s’appelle « langue »',
    'Avec un bloc « langues », « langue » est la langue choisie par la personne (« si langue est anglais »). Une variable du même nom la cacherait.',
    'Donne un autre nom à la variable, par exemple « langue_du_livre ».',
    p(`
${LANGUES}
page "livre" :
    titre "Le livre" en anglais "The book"
    variable langue = "lingala"
`),
    p(`
${LANGUES}
page "livre" :
    titre "Le livre" en anglais "The book"
    variable langue_du_livre = "lingala"
`),
    '« langue » est la langue choisie par la personne (« si langue est anglais »'),
  e('langue-sans-bloc', 'sens', '« langue » sans bloc « langues »',
    '« langue » et les noms des langues (anglais, francais) ne sont des valeurs connues que si le fichier déclare ses langues.',
    'Ajoute le bloc « langues : » en haut du fichier.',
    p(`
page "accueil" :
    titre "Bienvenue"
    bouton "English"
    quand l'utilisateur clique sur "English" :
        changer langue par anglais
`),
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
    bouton "English" en anglais "English"
    quand l'utilisateur clique sur "English" :
        changer langue par anglais
`),
    'déclarez d\'abord les langues en haut du fichier'),
  e('texte-simple-avec-variable', 'sens', 'Une variable dans un texte qui n’en accepte pas',
    'L’indice d’un champ, le nom d’une série de graphique, le nom et la description du site sont des textes écrits tels quels : ils ne lisent pas les variables de la page. Leur version dans une autre langue non plus.',
    'Retire les accolades de la version : écris le texte entier, sans « {…} ».',
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
    champ texte "Nom" en anglais "Name" avec indice "Votre nom" en anglais "Your {nom}"
`),
    p(`
${LANGUES}
page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
    champ texte "Nom" en anglais "Name" avec indice "Votre nom" en anglais "Your name"
`),
    'n\'accepte pas de « {variable} »'),
];
