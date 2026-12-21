import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { VOCABULAIRE } from '../src/vocabulaire/table.ts';
import { ENTREES_ERREURS } from '../catalogue/erreurs.ts';
import { CODES } from '../catalogue/codes.ts';

const racine = new URL('../', import.meta.url);

/** Un petit programme complet, placé près du début pour qu’un outil qui tronque le fichier le garde ; tests/llms.test.ts le compile. */
const EXEMPLE_COMPLET = `serveur "carnet" :
    donnee note :
        titre : texte de 1 a 120 caracteres
    route "notes" :
        tout le monde peut lire note
        tout le monde peut creer note
        seul admin peut modifier note

page "accueil" :
    variable notes = []
    titre "Mes notes"
    formulaire "nouvelle" :
        champ "Titre" avec obligatoire
        bouton "Ajouter"
    pour chaque n dans notes :
        texte n.titre
    quand la page se charge :
        envoyer requete vers "notes" dans notes
    quand le formulaire "nouvelle" est soumis :
        envoyer requete vers "notes" avec titre = champ "Titre"
        vider champ "Titre"
        envoyer requete vers "notes" dans notes
        afficher "Note ajoutée"`;

const sansAccent = (texte) => texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'").toLowerCase();

/**
 * Les tournures que la table ne donne pas bien d’elle-même, par concept :
 * une chaîne remplace la tournure tirée de la description, null retire l’entrée
 * (un qualificatif, un mot qui n’existe que dans une autre tournure de la liste).
 */
const TOURNURES = {
  // Événements
  'evenement.quand': null,
  'evenement.clic': 'quand l’utilisateur clique sur "…" :',
  'evenement.utilisateur': null,
  'evenement.sur': null,
  'evenement.survol': 'quand l’utilisateur survole "…" :',
  'evenement.chargement': 'quand la page se charge :',
  'evenement.soumission': 'quand le formulaire "…" est soumis :',
  'serveur.websocketEvenement': 'quand un client arrive :',
  'embarque.wifi': 'quand le wifi revient :',
  // Droits
  'droit.lire': 'tout le monde peut lire produit',
  'droit.creer': 'connecte peut creer avis',
  'droit.modifier': 'seul admin peut modifier produit',
  'droit.supprimer': 'seul admin peut supprimer produit',
  'droit.admin': null,
  'droit.tout': null,
  'droit.peut': null,
  // Actions
  'action.afficher': 'afficher "…"',
  'action.montrer': 'montrer "…"',
  'action.cacher': 'cacher "…"',
  'action.rediriger': 'rediriger vers "…"',
  'requete.requete': null,
  'programme.quitter': 'quitter avec le code 1',
  'action.inviter': 'inviter champ "Adresse" comme admin',
  'action.messagePersistant': 'afficher "…" sans disparaitre',
  'action.faireServeur': 'faire "rembourser" sur commande',
  'action.horsLigne': null,
  'action.liensProfonds.mot': null,
  'action.paquetSwiftMot': null,
  'action.paquetSwiftProduit': null,
  'action.demanderIa': null,
  'compte.cleAccesMot': null,
  'forme.commandeVocaleMot': null,
  'forme.clicDroitMot': null,
  'forme.demarrageDiscret': null,
  'forme.fichiers': null,
  'forme.jour': null,
  'forme.minutes': null,
  'embarque.miseAJour': 'valider la mise a jour',
  'action.actionMessage': 'afficher "Produit supprimé" avec action "Annuler" :',
  'jeu.sauvegarder': 'sauvegarder etat dans la partie "départ" avec version 2',
  'jeu.charger.partie': 'charger la partie "départ" dans etat',
  'jeu.supprimer.partie': 'supprimer la partie "départ"',
  'jeu.succes': 'succes "balise" titre "Balise" avec description "Trouver le passage"',
  'jeu.debloquer.succes': 'debloquer le succes "balise"',
  'jeu.salon.pas.salon': 'a chaque pas de "circuit" :',
  'archive.lire.archive': 'lire l\'archive "notes.zip" dans index',
  'archive.fichier.archive': 'lire le fichier "note.txt" de l\'archive "notes.zip" dans note',
  'archive.extraire.archive': 'extraire l\'archive "notes.zip" dans le dossier "sortie"',
  'archive.creer.archive': 'creer l\'archive "notes.zip" avec les fichiers ["note.txt"]',
  // Options
  'option.et': null,
  'option.avec': null,
  'option.minimum': 'avec minimum 1',
  'option.maximum': 'avec maximum 10',
  'option.indice': 'avec indice "vous@exemple.fr"',
  'option.obligatoire': 'avec obligatoire',
  'option.nouvelOnglet': 'avec nouvel onglet',
  'option.etiquette': 'avec etiquette mois et valeur montant',
  'option.valeur': null,
  'animation.cascade': 'avec animation montee au defilement et en cascade',
  'jeu.suit': 'camera qui suit heros',
  'jeu.focale': 'avec focale 35 millimetres',
  'jeu.ouverture': 'avec ouverture 2,8',
  'jeu.sequence': 'sequence "presentation" de 1920 par 1080 a 24 images par seconde :',
  'jeu.qualite': 'qualite cinema',
  'jeu.courbe': 'avec courbe douce',
  'jeu.animer': 'animer heure du ciel de 16,5 vers 18,5',
  'jeu.volume': 'avec volume 0,5',
  'jeu.version.partie': 'version de la partie "départ"',
  'embarque.i2c': 'bus i2c capteurs : donnees 8, horloge 9, a 400 kilohertz',
  'embarque.spi': 'bus spi ecran : horloge 12, donnees 11, retour 13, choix 10, a 20 megahertz',
  'embarque.caracteristique': 'en lecture et en ecriture',
  'archive.taille.compressee': null,
  'archive.modifie.le': null,
};

/** Des phrases récentes, chacune avec un programme complet que tests/llms.test.ts compile. */
const PHRASES = [
  ['style "carte" :', 'En haut du fichier, un style écrit en Humalis, une propriété par ligne ; on l’emploie avec « avec style "carte" ».', 'style "carte" :\n    fond blanc\n    bord 1 gris clair\n    arrondi 12\n    espace interieur 16\n\npage "accueil" :\n    titre "Accueil"\n    bloc avec style "carte" :\n        texte "Un produit"'],
  ['seul son auteur peut …', 'Dans une route du serveur : seul le compte qui a créé la fiche peut la modifier ou la supprimer. Le champ « auteur » est rempli par le serveur.', 'serveur "avis" :\n    donnee avis :\n        texte : texte\n    route "avis" :\n        tout le monde peut lire avis\n        connecte peut creer avis\n        seul son auteur peut modifier et supprimer avis\n\npage "accueil" :\n    titre "Avis"'],
  ['nombre entre 0 et 100, texte de 2 a 80 caracteres', 'Après le type d’un champ, les limites que le serveur impose à la création et à la modification : « entre », « au moins », « au plus », « entier » pour un nombre ; une longueur, « au format email » (ou telephone, adresse web) et « parmi » pour un texte ; « de 5 elements au plus » pour une liste. Sans rien écrire, un texte est limité à 10 000 caractères et une liste à 1 000 éléments.', 'serveur "boutique" :\n    donnee produit :\n        nom : texte de 2 a 80 caracteres\n        description : texte de 500 caracteres au plus\n        prix : nombre entre 0 et 10000\n        stock : nombre entier au moins 0\n        remise : nombre au plus 50\n        contact : texte au format email\n        statut : texte parmi "brouillon", "en_vente" et "epuise"\n        photos : liste de texte de 5 elements au plus\n    route "produits" :\n        tout le monde peut lire produit\n        seul admin peut modifier produit\n\npage "accueil" :\n    titre "Boutique"'],
  ['donnees de depart pour …', 'Les premières fiches, écrites au premier démarrage si la table est vide.', 'serveur "boutique" :\n    donnee produit :\n        nom : texte\n        prix : nombre\n    route "produits" :\n        tout le monde peut lire produit\n    donnees de depart pour produit :\n        nom "Café", prix 3\n        nom "Thé", prix 2\n\npage "accueil" :\n    titre "Boutique"'],
  ['avec adresse par langue', 'Chaque langue a ses propres adresses : /contact en français, /en/contact en anglais.', 'langues : francais, anglais avec adresse par langue\n\npage "accueil" :\n    titre "Bienvenue" en anglais "Welcome"'],
  ['{a la ligne}', 'Un saut de ligne dans un texte.', 'page "accueil" :\n    titre "Adresse"\n    texte "12 rue des Lilas{a la ligne}Lyon"'],
  ["widget \"…\" :", "En haut du fichier, une forme d’application : widget de l’écran d’accueil, activité en direct, tuile, commande vocale, clavier, menu clic droit, page sur montre ou dans la barre du système. Ce qui s’affiche s’écrit comme une page ; ce qui agit, comme un événement.", "variable solde = 120 avec partagee\n\nwidget \"solde\" avec taille petite :\n    texte \"{solde} €\"\n    actualiser toutes les 30 minutes\n\ncommande vocale \"Mon solde\" :\n    dire \"Votre solde est de {solde} €\"\n\npage \"accueil\" :\n    titre \"Accueil\""],
  ["envoyer requete vers une API dans reponse", "Dans une tâche, une action ou quand une fiche est créée : lit le JSON d’une adresse HTTPS fixe ou réglée avec « vers l’environnement ». GET sans « avec », POST JSON avec les champs fournis. Délai de 10 secondes et réponse de 5 Mo au plus. « pour chaque » peut parcourir une liste du JSON.", 'serveur "catalogue" :\n    donnee serie :\n        titre : texte\n    route "series" :\n        tout le monde peut lire serie\n    tous les jours a 4 h :\n        envoyer requete vers "https://catalogue.exemple.fr/series" dans reponse\n        pour chaque serie_lue dans reponse.series :\n            creer serie avec titre = serie_lue.titre'],
  ["quand une erreur arrive :", "En haut du fichier : reçoit chaque erreur non rattrapée de l’application, avec erreur.message, erreur.type, erreur.pile, erreur.appels (la pile en liste : fichier, fonction, ligne, du_projet), erreur.ligne, erreur.page, erreur.version, erreur.date et erreur.plateforme. Des « calcul », des fiches et des listes donnent la forme que veut le système de suivi.", "quand une erreur arrive :\n    calcul pile = transformer erreur.appels avec (appel donne (fiche avec fichier appel.fichier et ligne appel.ligne))\n    calcul exception = fiche avec type erreur.type et message erreur.message et pile pile\n    envoyer requete vers \"https://erreurs.exemple.fr/v1/envoi\" avec date = erreur.date et exception = exception\n\npage \"accueil\" :\n    titre \"Accueil\""],
  ["enregistrer audio dans …", "Les médias de l’appareil : enregistrer audio, enregistrer video, scanner document dans une variable, et recadrer photo.", "page \"memo\" :\n    titre \"Mémo\"\n    variable note = rien\n    bouton \"Audio\"\n    quand l'utilisateur clique sur \"Audio\" :\n        enregistrer audio dans note"],
  ["donnee locale … avec chiffree :", "Une donnée gardée sur l’appareil, lue comme une liste ; « avec chiffree » la chiffre, « synchronisee avec \"route\" » l’envoie au serveur quand le réseau revient.", "serveur \"carnet\" :\n    donnee note :\n        titre : texte\n    route \"notes\" :\n        connecte peut lire note\n        connecte peut creer note\n        connecte peut modifier note\n        connecte peut supprimer note\n\ndonnee locale notes avec chiffree :\n    titre : texte\n    synchronisee avec \"notes\"\n\npage \"accueil\" :\n    titre \"Notes\"\n    pour chaque n dans notes :\n        texte n.titre"],
  ["connexion par cle d'acces", "Dans le serveur : les clés d’accès (Face ID, Touch ID, Windows Hello) et « double authentification » (le code à six chiffres). Dans les pages : se connecter par cle d’acces, ajouter cle d’acces, activer double authentification.", "serveur \"boutique\" :\n    connexion par cle d'acces\n    double authentification\n    donnee note :\n        titre : texte\n    route \"notes\" :\n        connecte peut lire note\n\npage \"compte\" :\n    titre \"Compte\"\n    bouton \"Ajouter une clé\"\n    quand l'utilisateur clique sur \"Ajouter une clé\" :\n        ajouter cle d'acces"],
  ["discussion \"…\" entre … et …", "Le temps réel : une discussion déclarée dans le serveur, montrée dans une page ; « appeler en video », « salle … pour … animee par … » et « reunion \"…\" » font les appels et les réunions ; « … par boutique » donne des conversations ou une salle par groupe (LiveKit, par les variables d’environnement LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET).", "serveur \"boutique\" :\n    roles client et agent\n    discussion \"support\" entre client et agent\n\npage \"accueil\" :\n    titre \"Support\"\n    discussion \"support\"\n    quand un message arrive dans \"support\" :\n        afficher message.texte"],
  ["utiliser composant \"…\" sur apple \"…\"", "Une porte de sortie native : une vue écrite en Swift, Kotlin ou C#, avec ses bibliothèques (paquet swift, paquet android, paquet windows). « utiliser style \"…\" sur apple » fait de même pour un style.", "paquet windows \"Humanizer.Core\" version \"2.14.1\"\nutiliser composant \"Carte\" sur apple \"./natif/Carte.swift\" et sur android \"./natif/Carte.kt\" et sur windows \"./natif/Carte.cs\"\n\npage \"vitrine\" :\n    Carte avec titre \"Café\" et prix 3.5"],
  ["envoyer requete vers \"…\" par 20 dans …", "Une longue liste du serveur du fichier se lit par morceaux : « par 20 » lit les 20 premières fiches, « charger la suite de produits » lit les suivantes et les ajoute, « produits a une suite » dit s’il en reste.", "serveur \"boutique\" :\n    donnee produit :\n        nom : texte\n    route \"produits\" :\n        tout le monde peut lire produit\n\npage \"accueil\" :\n    variable produits = []\n    titre \"Produits\"\n    section avec nom \"liste\" :\n        pour chaque p dans produits :\n            texte p.nom\n    quand la page se charge :\n        envoyer requete vers \"produits\" par 20 dans produits\n    quand l'utilisateur arrive en bas de \"liste\" tant que produits a une suite avec bouton \"Voir plus\" :\n        charger la suite de produits"],
  ["inscription libre comme client vers \"confirmation\"", "Dans le serveur : chacun crée son compte, au rôle donné (jamais admin), et le lien de confirmation envoyé par e-mail ouvre la page donnée. Dans les pages : « creer mon compte avec … et … » (adresse, puis mot de passe ; « avec nom = … » pour les champs de « compte : ») et « confirmer mon adresse » sur la page du lien. Demande « emails ».", "serveur \"boutique\" :\n    roles client\n    emails\n    compte :\n        nom : texte\n    inscription libre comme client vers \"confirmation\"\n\npage \"inscription\" :\n    titre \"Créer un compte\"\n    formulaire \"compte\" :\n        champ \"Nom\" avec obligatoire\n        champ email \"Email\" avec obligatoire\n        champ mot de passe \"Mot de passe\" avec obligatoire\n        bouton \"Créer mon compte\"\n    quand le formulaire \"compte\" est soumis :\n        essayer :\n            creer mon compte avec champ \"Email\" et champ \"Mot de passe\" avec nom = champ \"Nom\"\n            afficher \"Un lien de confirmation vous a été envoyé.\"\n        si erreur :\n            afficher erreur \"{raison}\"\n\npage \"confirmation\" :\n    titre \"Confirmation\"\n    quand la page se charge :\n        essayer :\n            confirmer mon adresse\n            afficher \"Votre adresse est confirmée : vous pouvez vous connecter.\"\n        si erreur :\n            afficher erreur \"{raison}\""],
  ["mises a jour depuis \"https://…\"", "En haut du fichier : où l’application de bureau installée cherche ses nouvelles versions (https seulement).", "mises a jour depuis \"https://telechargements.exemple.fr/boutique\"\n\npage \"accueil\" :\n    titre \"Boutique\""],
  ["montrer les mesures de la scene", "Dans une scène (2d ou 3d) : affiche un bandeau discret et accessible (img/s, ms, logique, physique, dessin, appels, triangles, textures, corps). « mesures de la scene » (ou « mesures de la scene \"nom\" ») rend une fiche à huit champs moyennés sur 500 ms. L’option « --mesurer » l’active partout sans toucher au fichier ; sans eux, zéro compteur compilé.", "page \"course\" :\n    variable qualite = 3\n    titre \"Course\"\n    scene 3d \"course\" de 960 par 540 avec description \"Une scène mesurée\" :\n        montrer les mesures de la scene\n        cube a 0, 0, -5 de 2 par 2 par 2 avec couleur rouge\n    a chaque image :\n        variable perf = mesures de la scene\n        si perf.images_par_seconde est inferieur a 30 et qualite est superieur a 1 :\n            changer qualite par qualite - 1"],
  ["100 metres, 30 degres, sinus de …", "Une mesure : l’unité suit un nombre écrit, et le compilateur suit les unités (« distance / duree » est une vitesse). Après une variable, on multiplie par une unité : « pente * 1 degre ». « sinus de », « cosinus de » et « tangente de » prennent un angle ; un nombre sans unité y compte en radians. « {v en kilometres par heure} » convertit.", "programme :\n    variable pente = 30\n    variable vitesse = 100 metres / 20 secondes\n    afficher \"{sinus de 30 degres} {cosinus de (pente * 1 degre)}\"\n    afficher \"{vitesse en kilometres par heure}\""],
  ["resoudre systeme m et b, valeurs propres, decompositions", "Algèbre linéaire avancée, identique sur toutes les cibles (arrondi à 12 chiffres significatifs) : « resoudre systeme m et b », « valeurs propres de m » (liste de fiches { reelle, imaginaire }), « vecteurs propres de m » ({ valeurs, vecteurs }), « decomposition lu de m » ({ l, u, p }), « decomposition qr de m » ({ q, r }), « decomposition cholesky de m » (matrice L) et « decomposition svd de m » ({ u, valeurs, vt }).", "programme :\n    variable m = matrice [[3, 2], [1, 4]]\n    variable x = resoudre systeme m et [7, 9]\n    variable sym = matrice [[4, 1], [1, 3]]\n    variable vp = valeurs propres de sym\n    variable propre = vecteurs propres de sym\n    variable lu = decomposition lu de m\n    variable qr = decomposition qr de sym\n    variable chol = decomposition cholesky de sym\n    variable svd = decomposition svd de m\n    afficher \"{joindre x avec \", \"} ; {element 1, 1 de chol} ; {joindre svd.valeurs avec \", \"}\""],
  ["transformee de fourier de, spectre de, transformee inverse de fourier de", "Analyse spectrale en O(n log n) pour toute taille n ≥ 1 : « spectre de signal » rend la liste des amplitudes réelles, « transformee de fourier de signal » rend la liste des fiches { reelle, imaginaire, amplitude, phase }, et « transformee inverse de fourier de tf » reconstruit le signal temporel.", "programme :\n    variable signal = [1, 0, -1, 0, 1, 0, -1, 0]\n    variable amp = spectre de signal\n    variable tf = transformee de fourier de signal\n    variable retour = transformee inverse de fourier de tf\n    afficher \"{element 3 de amp} ; {joindre retour avec \", \"}\""],
  ["resoudre equation differentielle f depuis y0 de t0 a t1 avec pas h [methode raide]", "Intégration d’équations différentielles ordinaires y'(t) = f(t, y) : solveur adaptatif RK45 par défaut, ou solveur implicite L-stable (SDIRK3) avec « methode raide » en fin de phrase. Rend une liste de fiches { t, y }. Accepte une fonction nommée ou anonyme.", "fonction ressort avec t (nombre) et y (liste de nombres) rend liste de nombres :\n    rendre [element 2 de y, -4 * element 1 de y - 0,5 * element 2 de y]\n\nprogramme :\n    variable traj = resoudre equation differentielle ressort depuis [1, 0] de 0 a 2 avec pas 1\n    variable raide = resoudre equation differentielle (t et y donne [-100 * element 1 de y]) depuis [1] de 0 a 1 avec pas 0,5 methode raide\n    afficher \"{nombre de traj}, {nombre de raide}\""],
  ["variance de, ecart type echantillon de, quantile, covariance, correlation, regression lineaire, test de student", "Statistiques avancées avec propagation des unités de mesure : « variance de l » (population), « ecart type echantillon de l » (ddof=1), « quantile q de l », « covariance de xs et ys », « correlation de xs et ys », « regression lineaire de xs et ys » ({ pente, ordonnee, r2 }) et « test de student de a et b » ({ t, p }, Welch bilatéral).", "programme :\n    variable xs = [1, 2, 3, 4]\n    variable ys = [2,1, 3,9, 6,2, 8,0]\n    variable v = variance de xs\n    variable s = ecart type echantillon de xs\n    variable q = quantile 0,5 de xs\n    variable cov = covariance de xs et ys\n    variable corr = correlation de xs et ys\n    variable reg = regression lineaire de xs et ys\n    variable test = test de student de [10, 11, 10,5] et [14, 15, 14,5]\n    afficher \"{v}, {s}, {q}, {cov}, {corr}, {reg.pente}, {test.p}\""],
  ["sequence \"…\" de L par H a N images par seconde :", "Dans une page contenant une « scene 3d », décrit une mise en scène en plans chronologiques (mouvements de caméra, spline « sur chemin », orbite « autour de », focale 10 à 300 mm, ouverture 1 à 22, heure du ciel, exposition, mise au point, déplacements/rotations/animations d’objets et fondus au noir), rejouée en aperçu déterministe 60 Hz sur web, bureau, Apple, Android, Windows et Godot ; « jouer la sequence \"…\" » la lance depuis un événement.", "page \"visite\" :\n    variable sujet = fiche avec x 0 et y 1 et z 0\n    titre \"Visite\"\n    bouton \"Rejouer\"\n    scene 3d \"cour\" de 960 par 540 avec description \"Une séquence de caméra\" :\n        rendu realiste\n        ciel avec heure 16\n        camera a 0, 2, 12 regardant 0, 1, 0 avec focale 35 millimetres et ouverture 2,8\n        plan a 0, 0, 0 de 30 par 30 avec couleur \"#d9cbb3\"\n        cube a sujet.x, sujet.y, sujet.z de 2 par 2 par 2 avec couleur \"#c0392b\"\n    sequence \"visite\" de 1920 par 1080 a 24 images par seconde :\n        qualite cinema\n        plan \"approche\" de 0 a 4 secondes :\n            deplacer camera de 0, 2, 12 vers 4, 3, 7 regardant sujet avec courbe douce\n            animer focale de 35 vers 50 millimetres\n            fondu depuis noir pendant 0,5 seconde\n        plan \"orbite\" de 4 a 8 secondes :\n            tourner camera autour de sujet a 7 metres et hauteur 2,5 metres de -30 a 60 degres\n            regler focale a 85 millimetres et ouverture a 2,8\n            fondu vers noir pendant 0,5 seconde\n    quand l'utilisateur clique sur \"Rejouer\" :\n        jouer la sequence \"visite\""],
  ["projecteur a … regardant …, panneau lumineux a … de L par H regardant …", "Dans une « scene 3d » : lumières de studio sur toutes les cibles 3D (web, bureau, Apple, Android, Windows, Godot et Unreal Engine 5.9 : ASpotLight et ARectLight). « projecteur » vise un point avec « angle … degres », « intensite », « couleur », « portee … metres » et « ombres » ; « panneau lumineux » éclaire depuis un rectangle « de L par H » avec « intensite », « couleur », « portee … metres » et « ombres ». Huit lumières studio au plus par scène.", "page \"studio\" :\n    titre \"Studio\"\n    scene 3d \"studio\" de 960 par 540 avec description \"Un cube éclairé en studio\" :\n        camera a 0, 2,5, 7 regardant 0, 1, 0\n        projecteur a -3, 4, 2 regardant 0, 1, 0 avec angle 35 degres et intensite 4 et couleur \"#ffe6c4\" et portee 16 metres et ombres\n        panneau lumineux a 3, 3, 2 de 3 par 1,5 regardant 0, 1, 0 avec intensite 3 et couleur \"#d8ecff\" et portee 14 metres\n        plan a 0, 0, 0 de 16 par 16 avec couleur \"#808080\"\n        cube a 0, 1, 0 de 2 par 2 par 2 avec couleur \"#d8d8e0\""],
];

/** La tournure qu’un assistant peut écrire pour cette entrée, ou null si le mot n’existe qu’au milieu d’une phrase. */
function tournureDe(entree, fragment) {
  if (Object.hasOwn(TOURNURES, entree.concept)) return TOURNURES[entree.concept];
  if (/^style\.plateforme\./.test(entree.concept)) return null;
  const decouper = (texte) => sansAccent(texte).split(/[\s'’"(),.:]+/).filter(Boolean);
  const mots = decouper(entree.mot);
  const citation = [...(entree.description ?? '').matchAll(/«\s*([^»]+?)\s*»/g)].map((m) => m[1])
    .find((c) => c.includes(' ') && !c.startsWith('…') && mots.every((mot) => decouper(c).includes(mot)));
  if (citation) return citation;
  return fragment ? null : entree.accentue ?? entree.mot;
}

/** Les tournures d’une catégorie de la table : une par concept, sans doublon, chacune entre accents graves. */
function tournures(categorie) {
  const entrees = VOCABULAIRE.filter((entree) => entree.categorie === categorie && entree.statut === 'supporte');
  const parConcept = new Map();
  for (const entree of VOCABULAIRE) parConcept.set(entree.concept, (parConcept.get(entree.concept) ?? 0) + 1);
  const vues = new Set();
  const concepts = new Set();
  const liste = [];
  for (const entree of entrees) {
    if (concepts.has(entree.concept)) continue;
    const fragment = /Mot$|\.mot$/.test(entree.concept) || parConcept.get(entree.concept) > 1
      || /^(Dans «|Fait partie de|Avec «)/.test(entree.description ?? '');
    // L’apostrophe typographique des descriptions n’est pas celle du langage : « quand l'utilisateur ».
    const tournure = tournureDe(entree, fragment)?.replace(/’/g, "'") ?? null;
    if (tournure === null) continue;
    concepts.add(entree.concept);
    if (vues.has(tournure)) continue;
    vues.add(tournure);
    liste.push(`\`${tournure}\``);
  }
  return liste.join(' ; ');
}

export function produireLlms() {
  const mots = (categorie) => VOCABULAIRE.filter((entree) => entree.categorie === categorie && entree.statut === 'supporte')
    .map((entree) => entree.accentue ?? entree.mot).join(', ');
  const liaisons = VOCABULAIRE.filter((entree) => entree.categorie === 'liaison' && entree.statut === 'supporte')
    .map((entree) => `\`${entree.accentue && !entree.accentue.endsWith("'") ? `${entree.mot} (ou ${entree.accentue})` : entree.accentue ?? entree.mot}\``).join(', ');
  const exemplesDe = (concepts) => concepts.map((c) => VOCABULAIRE.find((e) => e.concept === c && e.statut === 'supporte')).filter(Boolean);
  const exemplesTable = exemplesDe(['option.desactive', 'element.video', 'page.dessinee', 'texte.initiales', 'texte.enLettres', 'texte.dateLongue', 'comparaison.non', 'serveur.auDepart', 'serveur.avant'])
    .map((e) => `### ${e.accentue ?? e.mot}\n\n${e.description}\n\n\`\`\`humalis\n${e.exemple}\n\`\`\``).join('\n\n');
  const phrases = PHRASES.map(([titre, explication, code]) => `### ${titre}\n\n${explication}\n\n\`\`\`humalis\n${code}\n\`\`\``).join('\n\n');
  return `# Humalis — guide court pour les assistants\n\nHumalis est un langage généraliste en français. Un fichier .humalis décrit des pages, des données, un serveur, un jeu, un programme en ligne de commande, le micrologiciel d’une carte électronique ou les nœuds d’un robot ; le compilateur produit un site web, un site statique, une application Apple, Android ou Windows, une application de bureau, le serveur, un programme (JavaScript, C ou WebAssembly), un projet ESP-IDF ou un paquet ROS 2, selon la cible (web, apple, android, windows, linux, serveur, programme, carte, ros2, godot, unreal ; le site statique est \`--cible web --statique\`, le programme en C \`--cible programme --natif\`).\n\n## Exemple complet vérifié\n\nUn serveur avec une donnée et sa route, une page qui lit les notes et en ajoute, et des événements. Ce programme compile tel quel ; pars d’un exemple comme celui-ci plutôt que d’une liste de mots.\n\n\`\`\`humalis\n${EXEMPLE_COMPLET}\n\`\`\`\n\n## Grammaire en une page\n\nLes listes ci-dessous donnent des tournures entières, tirées de la table du vocabulaire : remplace les noms et les textes d’exemple (\`produit\`, \`"…"\`) par les tiens, écris une tournure qui finit par « : » au-dessus d’un bloc indenté, et vérifie avec \`humalis verifier\`.\n\n- Les accents des mots du langage sont facultatifs : \`créer\` et \`creer\`, \`donnée\` et \`donnee\`, \`connecté\` et \`connecte\` sont acceptés. Ce guide les écrit le plus souvent sans accent ; les textes entre guillemets gardent les leurs (\`titre "Écrire une note"\`).\n- Une page commence par \`page "nom" :\`. Son contenu est indenté de 4 espaces ; chaque bloc ajoute 4 espaces.\n- Les éléments d’écran pris en charge : ${mots('element')}. Leur texte s’écrit entre guillemets.\n- Déclare une valeur avec \`variable nom = valeur\` ; une condition commence par \`si ... :\`.\n- Les événements pris en charge : ${tournures('evenement')}. Écris l’événement sous l’élément visé, puis l’action dans son bloc.\n- Les actions prises en charge : ${tournures('action')}.\n- Les mots de liaison (ignorés dans une phrase mais interdits comme nom de variable) : ${liaisons}.\n- Les options d’un élément ou d’une déclaration (une option suit « avec », plusieurs se séparent par « et ») : ${tournures('option')}.\n- Les droits d’une route du serveur : ${tournures('droit')}.\n\n## Pièges fréquents\n\n- \`a\` (ou \`à\`), \`de\`, \`le\`, \`un\` et les autres mots de liaison ne peuvent pas nommer une variable : ils sont ignorés dans une phrase.\n- Dans \`{nom}\`, les accolades n’acceptent qu’un nom de variable, sans calcul ni phrase.\n- Un événement s’écrit sous l’élément concerné, jamais comme une instruction isolée.\n- Utilise des espaces, jamais des tabulations ; indentation par multiples de 4.\n- Hors des guillemets, l’apostrophe est droite : \`quand l'utilisateur clique sur\`, jamais \`l’utilisateur\`.\n- Pour essayer un fichier sans créer de projet : \`humalis lancer mon-fichier.humalis\`.\n- Un jeu s’écrit avec \`scene "nom" de 800 par 600 avec description "…" :\` (2D) ou \`scene 3d\`, puis \`a chaque image :\`, où \`ecart\` est le temps écoulé en secondes.\n- Un programme en ligne de commande s’écrit dans un bloc \`programme :\` ; une carte, avec \`branchements :\` et \`micrologiciel pour "esp32-s3" :\` ; un robot, avec \`noeud "nom" :\` ; sa simulation, avec \`robot "base" :\` (pièces avec leur masse, moteurs, codeurs et capteurs reliés aux broches), \`monde "salle" :\` (unités exigées) et \`humalis lancer base.humalis --monde salle.humalis\` ; un essai en simulation, avec \`test "…" dans le monde "salle" avec base_mobile :\` puis \`simuler pendant 10 secondes\` ; le monde dans une page, avec \`simulation "salle" avec base_mobile de 800 par 450\` (cible web, emsdk dans \`EMSDK\`).\n\n## Installer et compiler\n\n- Installer : \`npm install -g humalis\` (Node.js 24 ou plus récent). \`humalis --version\` donne la version installée.\n- Créer un projet : \`humalis nouveau mon-projet\`, puis \`cd mon-projet\` et \`humalis developper\`, qui lance le site en local et le recompile à chaque enregistrement.\n- Essayer un fichier seul, sans créer de projet (Humalis installé) : \`humalis lancer mon-fichier.humalis\` ; tous ses blocs \`serveur\` tournent en mémoire, chacun avec ses routes et ses données. Le service des comptes ouvre la session commune. Les appels et messages entre services sont signalés au démarrage avec leur ligne.\n- Vérifier sans rien écrire : \`humalis verifier mon-fichier.humalis\` ; avec \`--cible apple\` (ou une autre cible), il dit aussi ce que cette cible refuserait.\n- Compiler : \`humalis compile mon-fichier.humalis --cible <cible> --sortie <dossier>\`. Les cibles : \`web\` (site prérendu ; avec \`--statique\`, HTML, CSS et JavaScript sans construction), \`apple\` (SwiftUI : iPhone, iPad et Mac), \`android\` (Kotlin et Jetpack Compose), \`windows\` (C# et WPF, Windows 10 et 11), \`linux\` (application de bureau Electron), \`serveur\` (Node et TypeScript), \`programme\` (ligne de commande en JavaScript ; avec \`--natif\`, le même programme en C compilé ; avec \`--wasm\`, en WebAssembly), \`carte\` (micrologiciel ESP32, projet ESP-IDF), \`ros2\` (paquet ROS 2), \`godot\` (un jeu en projet Godot 4.6, importé par Godot quand il est installé, exporté pour macOS, Windows, Linux, le web, Android (APK, et l'AAB du Play Store par \`sh publier.sh play\`) et iOS par \`sh publier.sh <plateforme>\`, l'icône tirée du logo du bloc \`site\` ; un composant écrit à la main pour Godot se pose dans une scène 3d : \`utiliser composant "Ocean" sur web "./ocean.js" et sur godot "./ocean.gd"\`, puis \`Ocean a 0, 0, 0\`) et \`unreal\` (une scène 3d en projet Unreal Engine 5.9 avec Lumen, Nanite, \`ULevelSequence\` et Movie Render Queue, assemblé par \`UnrealEditor-Cmd\` sans fenêtre, \`--sans-importer\` pour sauter ; \`humalis filmer fichier.humalis --sequence nom --cible unreal --sortie film.mp4 [--format mp4|prores|images] [--qualite apercu|haute|cinema|photo]\` rend la vidéo hors écran puis assemble par FFmpeg ; \`humalis importer-blender modele.blend --sortie modele.glb\` convertit un \`.blend\` avec \`--factory-startup --disable-autoexec\` ; un jeu interactif y reçoit un module C++ — logique au pas fixe, Enhanced Input, interface UMG, sons, séquences, sauvegardes, physique Chaos avec véhicules et personnages — compilé par \`sh construire.sh\` et lancé par \`sh jouer.sh\` ; tout projet s'empaquette par \`sh publier.sh macos | ios | android | linux\` (ou \`publier.ps1 windows\`), icônes tirées du logo du bloc \`site\`, signature macOS par \`HUMALIS_SIGNATURE\` ; un acteur C++ écrit à la main se pose avec \`utiliser composant "Ocean" sur web "./ocean.js" et sur unreal "./natif/Ocean.cpp"\`, son en-tête \`Ocean.h\` à côté, ses réglages vers les propriétés du même nom ; les salons du multijoueur vont vers \`--serveur https://…\`, et la commande rappelle l'origine à ajouter à \`HUMALIS_WEBSOCKET_ORIGINES\` sur le serveur, \`http://<hôte>\` sans le port ; exemple complet : \`exemples/cinema/villa\`, une villa et un coupé filmés en trois plans).\n- Sur un fichier qui contient aussi des pages ou un serveur, \`--cible programme\` (avec ou sans \`--natif\`) ne produit que le bloc \`programme :\`, avec les fonctions du fichier : les pages et les serveurs sont laissés de côté, on les compile avec leur propre cible. Sans bloc \`programme :\`, c’est une erreur.\n- Une application qui parle à son serveur reçoit son adresse avec \`--serveur https://…\` (linux, apple, android, windows) ; un site public, la sienne avec \`--adresse https://…\` (web, avec ou sans \`--statique\`).\n- Le serveur produit demande Node.js 22.9 ou plus récent. La base se choisit dans le .env, rien n’est choisi d’avance : \`DATABASE_URL\` commençant par \`postgres://\` (PostgreSQL), \`mysql://\` ou \`mariadb://\` (MySQL, MariaDB), \`mongodb://\` (une base de documents, avec un jeu de répliques pour les transactions), ou un seul fichier SQLite avec \`HUMALIS_BASE=donnees/base.sqlite\`. \`npm run sauvegarde\` et \`npm run restauration\` gardent et rendent ses données.\n- Plusieurs services : plusieurs blocs \`serveur\`, dont tous sauf un écrivent \`comptes du serveur "comptes"\`. Une action lit une fiche d’un autre service (\`envoyer requete vers "produits" du serveur "catalogue" avec id commande.produit dans produit\`), lui demande une action (\`faire "reserver" sur produit du serveur "catalogue" avec quantite = 2\`), ou lui signale un message (\`signaler "commande-validee" avec commande\`, reçu par \`quand le serveur "commandes" signale "commande-validee" avec c :\`). Sans personne connectée, l’autre service doit le permettre : \`le serveur "commandes" peut faire "reserver" sur produit\`. \`--cible serveur\` écrit un dossier par service et le relais \`entree\` ; \`--service <nom>\` n’en produit qu’un. Chaque service signe ses appels et ses messages avec sa propre clé ES256 : \`npm run cle-service\` écrit sa clé privée (\`HUMALIS_SERVICE_CLE_PRIVEE\`, dans son .env) et sa clé publique (\`HUMALIS_SERVICE_<NOM>_CLE\`, dans le .env des autres).\n- Pour un agent : \`humalis verifier mon-fichier.humalis --json\` écrit un rapport JSON sur la sortie standard (\`version\`, \`fichier\`, \`ok\`, \`diagnostics\` : \`fichier\`, \`ligne\`, \`colonne\` ou null, \`gravite\`, \`code\` stable comme \`HUM-0065\`, \`message\`, et \`correction\` \`{ remplace, par }\` seulement quand elle est sûre : appliquer sur la ligne, la première fois). Code de sortie inchangé. Même option pour \`humalis compile\`.\n- Mettre en forme : \`humalis formater mon-fichier.humalis\`. Lancer les tests Humalis d’un projet : \`humalis tester\`.\n\n## Phrases utiles, vérifiées\n\n${phrases}\n\n${exemplesTable}\n\n## Messages d’erreur\n\n${ENTREES_ERREURS.map((entree) => `- ${CODES[entree.id] ?? ''} ${entree.titre} : ${entree.motif}`).join('\n')}\n`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fileURLToPath(new URL(process.argv[1], 'file://'))) {
  const contenu = produireLlms();
  writeFileSync(new URL('llms.txt', racine), contenu);
}
