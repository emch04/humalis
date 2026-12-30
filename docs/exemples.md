# Humalis — Exemples de référence

Date : 2026-08-15 (mis à jour le 2026-10-29)

Ces exemples servent de base à la grammaire et de suite de tests
bout-en-bout. **Ils sont vérifiés par `tests/exemples-doc.test.ts`** :

- un bloc qui commence par `page` est un programme complet : il doit
  compiler sans erreur (les avertissements sont permis) ;
- un autre bloc est un fragment : il est placé dans une page, puis il doit
  être accepté par le parser. Un fragment peut viser un élément ou une
  variable qu'il ne déclare pas : seule sa syntaxe est vérifiée.

## Structure de page

```humalis
page "accueil" :
    titre "Bienvenue sur mon site"
```

```humalis
page "contact" :
    texte "Contactez-nous ici"
```

```humalis
page "accueil" :
    titre "Bienvenue"
    texte "Ceci est la page d'accueil"
```

```humalis
page "profil" :
    image "photo_profil.png" avec description "Photo de profil"
```

```humalis
page "accueil" :
    lien "En savoir plus" vers "apropos"
```

Dans une application, une page dessinée pour une taille : elle garde celle de son
texte et prend la place de la fenêtre, sans marge (Mac et Windows).

```humalis
page "atelier" en pleine fenetre dessinee pour 1280 par 820 :
    titre "Atelier"
    bouton "Volet" avec raccourci "controle+\\"
    quand l'utilisateur clique sur "Volet" :
        afficher "Le volet s'ouvre"
```

## Style visuel

```humalis
titre "Bienvenue" avec couleur bleu et taille grande

bouton "Valider" avec fond vert et texte blanc

texte "Attention" avec couleur rouge

titre "Titre" avec position centrée

bouton "Annuler" avec fond gris et bordure arrondie
```

## Le CSS fait son travail

Humalis s'occupe des composants ; l'apparence fine se règle en CSS
. `avec style "…"` donne des classes CSS à un élément. Le
CSS s'écrit dans un bloc `style :` en haut du fichier, recopié tel quel
comme la balise `<style>` en HTML, ou dans un fichier séparé avec
`utiliser style "./theme.css"`. Il est chargé après les styles de
Humalis : il peut redéfinir les raccourcis (`avec fond vert`…).

```humalis
style :
    .grand-titre {
        font-size: 3rem;
        color: #1f5fbf;
    }
    .principal:hover { opacity: 0.9; }

page "accueil" :
    titre "Bienvenue" avec style "grand-titre"
    bouton "Commencer" avec fond vert et style "principal"
```

Le CSS vaut pour le web et l'application de bureau ; les applications natives le suivent en partie
(voir le tableau des cibles du guide).

## La mise en page : section, bloc, ligne, colonne, grille

Humalis donne la structure, le CSS l'apparence. Un bloc
regroupe des éléments : `section "Titre" :` (une partie de page et son
titre), `bloc :` (une boîte), `ligne :` (côte à côte), `colonne :` (les uns
sous les autres), `grille :` (des colonnes selon la largeur de l'écran).
Chacun accepte `avec style "…"` et les styles nommés. Ces mots ne sont des
blocs qu'en tête de ligne, suivis de `:`, de `avec` ou du titre d'une
section : `variable ligne = 1` reste permis.

```humalis
page "carte" :
    variable plats = ["Poisson braisé", "Liboke", "Pondu"]
    section "La carte" avec style "carte" :
        grille :
            pour chaque plat dans plats :
                bloc avec style "fiche" :
                    texte plat
                    bouton "Choisir"
                    quand l'utilisateur clique sur "Choisir" :
                        afficher "{plat} : bon choix"
        ligne :
            lien "Réserver" vers "reservation"
            lien "Accueil" vers "accueil"
```

## Régler la mise en page, selon l'appareil, avec un thème

Quelques réglages nommés.
Le reste est du CSS (`avec style "…"`).

```humalis
page "accueil" :
    section "Nos plats" avec largeur large et remplissage grande :
        grille avec colonnes 3 et espacement moyenne :
            bloc avec ombre legere et bordure douce et remplissage moyenne :
                texte "Poisson braisé"
    ligne avec repartition entre et alignement centre :
        lien "Accueil" vers "accueil"
        bouton "Réserver"
    bloc avec degrade bleu vers violet et colle :
        texte "Toujours visible, en dégradé"
```

- `colonnes 1` à `6` (grille, sur ordinateur ; 2 au plus sur tablette, 1 sur
  téléphone), `espacement` et `remplissage` (`aucune`, `petite`, `moyenne`,
  `grande`), `alignement` (`debut`, `centre`, `fin`, `etire`),
  `repartition` (`debut`, `centre`, `fin`, `entre`, `autour`), `largeur`
  (`etroite`, `normale`, `large`, `pleine`), `ombre` (`aucune`, `legere`,
  `moyenne`, `forte`), `bordure` (`arrondie`, `carree`, `douce`, `ronde`).
- `degrade bleu vers violet` (puis `vertical` ou `horizontal`), `colle`
  (en haut) et `colle en bas`.
- Chaque réglage dit où il se règle : `colonnes` seulement sur une grille.

**Selon l'appareil** : `sur telephone :`, `sur tablette ou ordinateur :`.
Téléphone : moins de 640 px ; tablette : de 640 à 1023 px ; ordinateur :
1024 px et plus. Sur le web, c'est du CSS seul (le HTML prérendu est le
même partout).

**Un thème** : le bloc `theme :` donne les couleurs (claires et sombres), les
polices, le mode et la largeur des pages. Une couleur du thème s'emploie
comme `bleu` ou `rouge`. `changer theme par sombre` laisse le visiteur
choisir (gardé dans le navigateur).

```humalis
theme :
    couleur marque clair "#0e5a6b" sombre "#5fc3d6"
    police titres "Playfair Display" depuis "./playfair.woff2"
    mode automatique

entete avec colle :
    ligne avec repartition entre :
        lien "Le Fleuve" vers "accueil"
        bouton "Mode sombre" avec nom "bascule"
        quand l'utilisateur clique sur "bascule" :
            changer theme par sombre

pied :
    texte "Ouvert de mardi à dimanche"

page "accueil" :
    titre "Bienvenue" avec couleur marque

page "connexion" sans entete et sans pied :
    titre "Connexion"
```

`entete :` et `pied :` sont communs à toutes les pages (sauf `sans entete`,
`sans pied`) ; il n'y en a qu'un de chaque.

## Les éléments d'écran : icônes, onglets, accordéon, carrousel…

Ces mots ne sont des éléments qu'en tête de ligne, suivis de ce qu'ils attendent :
`variable compteur = 0` reste permis.

```humalis
page "plat" :
    variable note = 3
    variable quantite = 1
    calcul total = quantite * 28000
    fil d'Ariane :
        lien "Accueil" vers "plat"
        texte "Poisson braisé"
    icone "panier" avec taille grande et description "Panier"
    bouton "Ajouter" avec icone "plus"
    badge "Nouveau" avec fond vert
    avatar "Camille Martin" avec photo "camille.jpg"
    etoiles note avec modifiable
    compteur quantite avec minimum 1 et maximum 10
    texte "Total : {total} FC"
    progression 40 avec pourcentage
    chargement "Un instant…"
    onglets :
        onglet "Description" avec icone "document" :
            texte "Poisson braisé, riz et banane plantain."
        onglet "Avis" :
            texte "Un régal."
    accordeon :
        deroulant "Annulation" avec ouvert :
            texte "Jusqu'à 24 heures avant."
        deroulant "Paiement" :
            texte "Sur place."
    carrousel avec automatique 5 et visibles 1 :
        image "salle.jpg" avec description "La salle du restaurant"
        image "terrasse.jpg" avec description "La terrasse au bord du fleuve"
    code qr "https://lefleuve.cd/plat/poisson" avec taille petite
```

- `icone "nom"` : une icône vectorielle de Lucide (jamais un émoji), noms
  français d'une liste fermée (alias acceptés, suggestion si le nom est
  inconnu) ; `avec icone "…"` sur un bouton, un lien, un titre, un texte, un
  onglet.
- `badge`, `avatar` (photo ou initiales), `progression` (`maximum`,
  `pourcentage`, `rien` pour une barre sans fin), `chargement`, `etoiles`
  (demi-étoiles ; `modifiable` change la variable), `compteur` (lié à une
  variable nombre, borné par `minimum` et `maximum`), `code qr` (deux mots).
- `vue web "https://…" avec description "…"` (deux mots) : la page d'un autre
  site dans l'application (WKWebView, WebView ; un cadre et un lien « Ouvrir le
  site » sur le web). Adresse en `https://` ou variable ; `description`
  obligatoire ; `hauteur ecran`, `nom`. `quand la vue web "nom" change
  d'adresse :` donne `adresse` (Apple et Android ; avertissement sur le web).
- `onglets :` / `onglet "Titre" :`, `deroulant "Titre" :`, `accordeon :`
  (un seul ouvert, ou `avec plusieurs`), `carrousel :` (`automatique`,
  `visibles`), `fil d'Ariane :` (liens, puis le texte de la page en cours).
- `avec description "…"` : le texte qu'un lecteur d'écran lit.

## Nommer un élément

Un élément se désigne par son libellé (`"Se connecter"`) ou par un nom
donné avec `avec nom "…"`. Le compilateur cherche d'abord le nom.

```humalis
page "connexion" :
    champ "email"
    bouton "Se connecter" avec fond vert et nom "connexion"
    quand l'utilisateur clique sur "connexion" :
        afficher "Connexion en cours"
```

## Événements et actions simples

```humalis
quand l'utilisateur clique sur "bouton_connexion" :
    afficher "Connexion en cours"

quand l'utilisateur survole "image_produit" :
    afficher "Aperçu du produit"

quand la page se charge :
    afficher "Chargement terminé"

quand l'utilisateur clique sur "bouton_menu" :
    montrer "menu_deroulant"

quand l'utilisateur clique sur "fermer" :
    cacher "popup_bienvenue"

quand le formulaire "connexion" est soumis :
    afficher "Formulaire envoyé"

quand l'utilisateur clique sur "voir_plus" :
    changer texte de "description" par "Description complète ici"

quand l'utilisateur clique sur "lien_accueil" :
    rediriger vers "accueil"
```

`afficher "…"` montre toujours un message. Pour faire apparaître ou
disparaître un élément, on écrit `montrer "…"` et `cacher "…"`.

Un événement s'écrit là où est son élément : dans la page,
une boucle, un `si`, un `sinon`, un bloc ou un formulaire. Jamais dans un
autre événement.

```humalis
page "compteur" :
    variable clics = 0
    texte "Clics : {clics}"
    si clics est inferieur a 3 :
        bouton "Encore"
        quand l'utilisateur clique sur "Encore" :
            changer clics par clics + 1
```

## Variables

```humalis
variable note = 12

variable nom_utilisateur = "Camille"

variable connecte = faux

variable panier_vide = vrai

variable age = 22
```

Pour changer la valeur d'une variable déjà déclarée :

```humalis
page "compteur" :
    variable clics = 0
    texte "Vous avez cliqué {clics} fois"
    bouton "Remettre à zéro"
    quand l'utilisateur clique sur "Remettre à zéro" :
        changer clics par 0
```

## Conditions

```humalis
si note est inférieure à 10 :
    afficher "Échec"
sinon :
    afficher "Réussite"

si connecte est vrai :
    montrer "menu_utilisateur"
sinon :
    montrer "bouton_connexion"

si age est supérieur ou égal à 18 :
    afficher "Accès autorisé"
sinon :
    afficher "Accès refusé"

si panier_vide est vrai :
    afficher "Votre panier est vide"
```

**La valeur au choix.** `… si … sinon …` choisit une valeur : seule en bout de
ligne, ou entre parenthèses dans une ligne d'élément. Le bouton garde sa place :
seuls son icône et son nom lu changent.

```humalis
page "lecteur" :
    variable lecture = faux
    calcul etat = "Lecture" si lecture sinon "Pause"
    titre "Lecteur"
    texte "{etat}"
    bouton icone ("pause" si lecture sinon "lecture_media") avec nom "Lecture" et description ("Mettre en pause" si lecture sinon "Lire")
    quand l'utilisateur clique sur "Lecture" :
        changer lecture par non lecture
```

## Listes et boucles

```humalis
variable produits = ["Pomme", "Banane", "Orange"]

pour chaque nom dans produits :
    afficher nom

variable eleves = ["Marie", "Jean", "Awa"]

pour chaque nom dans eleves :
    texte nom avec couleur bleu
```

Une liste vide se teste avant la boucle :

```humalis
page "panier" :
    variable panier = []
    si panier est vide :
        afficher "Le panier est vide"
    sinon :
        pour chaque nom dans panier :
            afficher nom
```

```humalis
page "resultats" :
    variable notes = [8, 14, 11]
    pour chaque note dans notes :
        si note est inférieure à 10 :
            afficher "Échec pour {note}"
        sinon :
            afficher "Réussite pour {note}"
```

## Calculs et listes

Les calculs se font sur des nombres, avec `+`, `-`, `*`, `/` et des
parenthèses. Pour coller du texte, on utilise `{…}` dans les guillemets.

```humalis
page "compteur" :
    variable clics = 0
    texte "Vous avez cliqué {clics} fois"
    bouton "Cliquer"
    quand l'utilisateur clique sur "Cliquer" :
        changer clics par clics + 1
```

`calcul` déclare une valeur qui **se recalcule seule** quand ce dont elle
dépend change. On ne peut pas la changer avec `changer … par`.

```humalis
page "devis" :
    variable prix = 20
    variable quantite = 3
    calcul total = (prix * quantite) + 5
    texte "Total, livraison comprise : {total} €"
```

Un `calcul` écrit dans un `si`, un bloc ou une boucle se lit aussi dans les
événements de cet endroit.

```humalis
page "tarifs" :
    variable tarifs = [10, 20]
    variable choisi = 0
    pour chaque tarif dans tarifs :
        calcul ttc = tarif * 1,2
        texte "{ttc en euros}"
        bouton "Choisir"
        quand l'utilisateur clique sur "Choisir" :
            changer choisi par ttc
    texte "Choisi : {choisi en euros}"
```

`ajouter … à …`, `retirer … de …` et `nombre de …` travaillent sur les
listes. Un événement écrit **dans une boucle** sait sur quel élément on a
cliqué : il voit la variable de la boucle.

```humalis
page "boutique" :
    variable produits = ["Livre", "Stylo", "Cahier"]
    variable panier = []
    calcul nombre_articles = nombre de panier
    texte "Articles dans le panier : {nombre_articles}"
    pour chaque nom dans produits :
        texte nom
        bouton "Ajouter"
        quand l'utilisateur clique sur "Ajouter" :
            ajouter nom à panier
        bouton "Retirer"
        quand l'utilisateur clique sur "Retirer" :
            retirer nom de panier
```

## Partager une variable entre les pages

Une variable écrite **en haut du fichier** avec `avec partagee` est vue et
modifiée par toutes les pages. Avec `avec memorisee`, elle est aussi
gardée après un rechargement (dans le navigateur). `memorisee` marche
aussi sur une variable de page.

```humalis
variable panier = [] avec partagee et memorisee

page "boutique" :
    calcul nombre_articles = nombre de panier
    texte "Articles : {nombre_articles}"
    bouton "Ajouter un livre"
    quand l'utilisateur clique sur "Ajouter un livre" :
        ajouter "Livre" à panier
    lien "Voir le panier" vers "panier"

page "panier" :
    titre "Votre panier"
    pour chaque nom dans panier :
        texte nom
    lien "Retour" vers "boutique"
```

`avec memorisee en secret` est refusé sur le web : le navigateur n'a pas
de coffre sûr pour un secret. La connexion passera par les packs Astratra.

## Composants et modules

Un composant s'écrit en Humalis (`composant "…" :`, avec ses
paramètres) ; une bibliothèque JavaScript s'utilise par un module
(`utiliser module`). Dans une page, un nom qui commence par une
majuscule est un composant ou un module ; ses propriétés suivent `avec`.

```humalis
utiliser module "Carte" depuis "./modules/carte.js"

composant "Fiche" :
    parametre nom
    parametre prix
    texte nom
    texte "{prix} €"

page "accueil" :
    variable prix_minimum = 2
    Carte avec titre "Fournitures scolaires" et prix prix_minimum
    Fiche avec nom "Livre" et prix 12
```

Le module est cherché à côté du fichier Humalis et recopié dans le
projet produit. Il exporte par défaut une fonction qui reçoit l'élément
où dessiner et ses propriétés, et rend de quoi nettoyer.

Un composant posé dans une scène 3d se donne aussi pour le web (un
dessin écrit en JavaScript) et pour Godot (un script `.gd` ou une scène
`.tscn`, joints au projet Godot). Il s'y place comme une forme, avec ses
réglages :

```humalis
utiliser composant "Ocean" sur web "./ocean.js" et sur godot "./ocean.gd"

page "plage" :
    titre "La plage"
    scene 3d "plage" de 960 par 540 avec description "Une plage au coucher du soleil" :
        camera a 0, 4, 9 regardant 0, 0, 0
        Ocean a 0, 0, 0 avec hauteur des vagues 0,5
```

Et pour prévisualiser un cadrage cinématographique, `focale`, `ouverture` et un
bloc `sequence` découpé en plans :

```humalis
page "visite" :
    variable sujet = fiche avec x 0 et y 1 et z 0
    titre "Visite"
    bouton "Rejouer"
    scene 3d "cour" de 960 par 540 avec description "Une séquence de caméra 3D" :
        rendu realiste
        ciel avec heure 16
        camera a 0, 2, 12 regardant 0, 1, 0 avec focale 35 millimetres et ouverture 2,8
        plan a 0, 0, 0 de 30 par 30 avec couleur "#d9cbb3"
        cube a sujet.x, sujet.y, sujet.z de 2 par 2 par 2 avec couleur "#c0392b"
    sequence "visite" de 1920 par 1080 a 24 images par seconde :
        qualite cinema
        plan "approche" de 0 a 4 secondes :
            deplacer camera de 0, 2, 12 vers 4, 3, 7 regardant sujet avec courbe douce
            animer focale de 35 vers 50 millimetres
            fondu depuis noir pendant 0,5 seconde
        plan "orbite" de 4 a 8 secondes :
            tourner camera autour de sujet a 7 metres et hauteur 2,5 metres de -30 a 60 degres
            regler focale a 85 millimetres et ouverture a 2,8
            fondu vers noir pendant 0,5 seconde
    quand l'utilisateur clique sur "Rejouer" :
        jouer la sequence "visite"
```

## Requêtes

`envoyer requete vers "…"` lit des données, ou en envoie avec `avec`.
`dans` range la réponse dans une variable.

```humalis
page "catalogue" :
    variable produits = []
    quand la page se charge :
        envoyer requete vers "/produits" dans produits
    pour chaque nom dans produits :
        texte nom
```

```humalis
page "inscription" :
    champ "email"
    bouton "S'inscrire"
    quand l'utilisateur clique sur "S'inscrire" :
        si le champ "email" est vide :
            afficher erreur "Email requis"
        sinon :
            envoyer requete vers "/inscription" avec le champ "email"
            afficher "Merci !"
```

## Commentaires

Tout ce qui suit `#` jusqu'à la fin de la ligne est ignoré, sauf entre
guillemets.

```humalis
# La page d'accueil du site
page "accueil" :
    titre "Article #1"    # le # entre guillemets reste du texte
```

## Le serveur

Un bloc `serveur` décrit les **données** (des champs typés : `texte`,
`nombre`, `booleen`, `date`, `liste de …`), les **routes** (`route
"produits"` donne `/api/produits`) et **qui peut faire quoi** : `tout le
monde`, `connecte` ou `seul admin` peut `lire`, `creer`, `modifier` ou
`supprimer`. `modifier` couvre aussi créer et supprimer quand ils n'ont pas
leur propre règle. **Une action sans règle est refusée à tout le monde.**

```humalis
serveur "boutique" :
    donnee produit :
        nom : texte
        prix : nombre
        disponible : booleen
    donnee avis :
        produit : texte
        note : nombre
    route "produits" :
        tout le monde peut lire produit
        seul admin peut modifier produit
    route "avis" :
        tout le monde peut lire avis
        connecte peut creer avis
        seul admin peut modifier avis
```

La connexion, les sessions, les rôles et les protections viennent des
packs Astratra : Humalis n'invente aucune sécurité.

### Lire une API externe dans une tâche

```humalis
serveur "catalogue" :
    donnee serie :
        titre : texte
        anilist : nombre
    route "series" :
        tout le monde peut lire serie
    tous les jours a 4 h :
        envoyer requete vers "https://graphql.anilist.co" avec query = "query { Page { media { id title { romaji } } } }" dans reponse
        pour chaque m dans reponse.data.Page.media :
            creer serie avec titre = m.title.romaji et anilist = m.id
```

Utilise `vers l'environnement "CATALOGUE_URL"` pour régler l’adresse dans l’environnement
du serveur. Sans `avec`, la requête est un GET.

## Le lien écran ↔ serveur

Quand le serveur et les pages sont dans le même fichier, une page lit les
données de son serveur avec `envoyer requete`, et le point lit un champ
(`p.nom`, `{p.prix}`). Le compilateur vérifie tout avant de lancer quoi
que ce soit : la route existe, le champ existe, son type est le bon.

```humalis
serveur "boutique" :
    donnee produit :
        nom : texte
        prix : nombre
    route "produits" :
        tout le monde peut lire produit
        seul admin peut modifier produit

page "boutique" :
    variable produits = []
    quand la page se charge :
        envoyer requete vers "produits" dans produits
    pour chaque p dans produits :
        texte p.nom
        texte "{p.prix} €"
```

Avec `texte p.prixx`, le compilateur répond : « le champ « prixx » n'existe
pas dans la donnée « produit ». Champs : nom, prix ».

## La connexion depuis une page

Avec le serveur dans le même fichier, une page connecte la personne
(`se connecter avec champ "email" et champ "mot de passe"`), sait si elle
est connectée (`si utilisateur est connecte :`, ou `admin`), et la
déconnecte (`se deconnecter`). La session est gardée par le serveur (un
cookie que la page ne peut pas lire) : la page ne garde jamais le mot de
passe, qui est effacé de son champ dès l'envoi.

```humalis
serveur "avis" :
    donnee avis :
        commentaire : texte
    route "avis" :
        tout le monde peut lire avis
        connecte peut creer avis

page "avis" :
    si utilisateur est connecte :
        champ "commentaire"
        bouton "Publier"
        bouton "Se déconnecter"
    sinon :
        champ "email"
        champ "mot de passe"
        bouton "Se connecter"
    quand l'utilisateur clique sur "Se connecter" :
        se connecter avec champ "email" et champ "mot de passe"
        afficher "Bienvenue"
    quand l'utilisateur clique sur "Publier" :
        envoyer requete vers "avis" avec champ "commentaire"
    quand l'utilisateur clique sur "Se déconnecter" :
        se deconnecter
```

Si la connexion échoue, la page affiche « Email ou mot de passe
incorrect. » (sans dire lequel des deux) et la suite de l'événement ne
s'exécute pas : « Bienvenue » ne s'affiche qu'après une connexion réussie.
Cacher le bouton « Publier » ne protège rien : c'est la règle `connecte
peut creer avis` du serveur qui refuse un visiteur.


## Inviter, retrouver un mot de passe, envoyer un e-mail

Le serveur envoie des e-mails avec `emails`. `invitations vers …` et
`mot de passe oublie vers …` disent quelle page ouvre le lien reçu (ou, pour un
serveur partagé entre plusieurs applications, une adresse complète en `https://`) ;
`comptes` est la liste des comptes de la connexion.

```humalis
serveur "boutique" :
    emails
    invitations vers "bienvenue"
    mot de passe oublie vers "bienvenue"
    donnee message :
        nom : texte
    route "messages" :
        tout le monde peut creer message
        seul admin peut lire message
        quand message est cree :
            envoyer email aux admins avec sujet "Nouveau message" et texte "De {message.nom}"
    route "equipe" :
        seul admin peut lire comptes
        seul admin peut supprimer comptes

page "accueil" :
    titre "Connexion"
    champ email "Adresse"
    bouton "Inviter"
    quand l'utilisateur clique sur "Inviter" :
        inviter champ "Adresse" comme admin
    bouton "Mot de passe oublié"
    quand l'utilisateur clique sur "Mot de passe oublié" :
        demander un lien de mot de passe pour champ "Adresse"

page "bienvenue" :
    titre "Choisis ton mot de passe"
    champ mot de passe "Nouveau"
    bouton "Valider"
    quand l'utilisateur clique sur "Valider" :
        choisir le mot de passe avec champ "Nouveau"
```

## Ce que le serveur décide

Après le type d'un champ, `au depart`, `calcule`, `au plus` et `du site` retirent la
décision à la requête ; `par identifiant` ouvre une fiche à la fois.

```humalis
serveur "boutique" :
    donnee produit :
        prix : nombre
    donnee suivi :
        etape : texte
    donnee commande :
        refs : liste de texte
        photos : liste de texte du site
        total : nombre calcule somme prix de produit par refs
        suivi : texte
        statut : texte au depart "en_attente"
        jour : date au depart aujourd'hui
    route "produits" :
        tout le monde peut lire produit
        seul admin peut modifier produit
    route "suivis" :
        tout le monde peut lire suivi par identifiant
        seul admin peut modifier suivi
    route "commandes" :
        tout le monde peut creer commande
        seul admin peut lire commande
        seul admin peut modifier commande
        quand commande est cree :
            creer suivi avec etape "en_attente" dans commande.suivi

page "accueil" :
    titre "Accueil"
```

## Modifier et supprimer sur le serveur

Une page change ou supprime une donnée lue sur une route. `supprimer … de`
agit sur le serveur, à ne pas confondre avec `retirer … de`, qui ne change
que la liste de la page. Le compilateur vérifie la route, les champs, leurs
types, et prévient si la règle d'accès refusera un visiteur.

```humalis
serveur "boutique" :
    donnee produit :
        nom : texte
        prix : nombre
    route "produits" :
        tout le monde peut lire produit
        seul admin peut modifier produit

page "gestion" :
    variable produits = []
    quand la page se charge :
        envoyer requete vers "produits" dans produits
    si utilisateur est admin :
        pour chaque p dans produits :
            texte "{p.nom} : {p.prix} €"
            bouton "Baisser le prix"
            quand l'utilisateur clique sur "Baisser le prix" :
                modifier p dans "produits" avec prix = p.prix - 1
                envoyer requete vers "produits" dans produits
            bouton "Supprimer"
            quand l'utilisateur clique sur "Supprimer" :
                supprimer p de "produits"
                envoyer requete vers "produits" dans produits
```

## Une page par produit

Une page peut recevoir une valeur dans son adresse (`/produit/42`). Un lien
la lui donne ; la page lit ce seul élément sur le serveur. Tant que le
serveur n'a pas répondu, la variable vaut `rien`.

```humalis
serveur "boutique" :
    donnee produit :
        nom : texte
        prix : nombre
    route "produits" :
        tout le monde peut lire produit
        seul admin peut modifier produit

page "catalogue" :
    variable produits = []
    quand la page se charge :
        envoyer requete vers "produits" dans produits
    pour chaque p dans produits :
        lien p.nom vers "produit" avec id p.id

page "produit" avec parametre id :
    variable produit = rien
    quand la page se charge :
        envoyer requete vers "produits" avec id dans produit
    si produit est rien :
        texte "Chargement du produit…"
    sinon :
        titre produit.nom
        texte "{produit.prix} €"
```

`p.id` est l'identifiant que le serveur donne à chaque donnée. Un lien qui
oublie le paramètre est refusé, comme un paramètre que la page ne connaît
pas. `rediriger vers "produit" avec id p.id` marche aussi.
## Les formulaires

Un bloc `formulaire "…" :` regroupe des champs et un bouton. La touche
Entrée dans un champ, ou le bouton, l'envoie ; `quand le formulaire "…"
est soumis :` dit ce qui se passe. Avant l'envoi, les champs obligatoires
et la forme des valeurs sont vérifiés (un message en français dit quoi
corriger) ; après un envoi réussi, les champs sont vidés. Si le serveur
refuse l'envoi, l'événement s'arrête et les champs restent remplis.

```humalis
serveur "contact" :
    donnee message :
        email : texte
        contenu : texte
    route "messages" :
        tout le monde peut creer message
        seul admin peut lire message

page "contact" :
    formulaire "message" :
        champ email "email" avec obligatoire et indice "vous@exemple.cd"
        champ texte long "contenu" avec obligatoire
        bouton "Envoyer"
    quand le formulaire "message" est soumis :
        envoyer requete vers "messages" avec champ "email" et champ "contenu"
        afficher "Merci !"
```

La sorte d'un champ s'écrit juste après `champ`, avant son libellé ; sans
sorte, c'est un texte d'une ligne. Un champ `nombre` vaut un nombre, une
case à cocher vrai ou faux, les autres un texte.

```humalis
page "inscription" :
    variable pays = ["Congo", "Belgique", "France"]
    formulaire "inscription" :
        champ "Nom" avec obligatoire
        champ email "Email"
        champ telephone "Téléphone"
        champ nombre "Âge" avec minimum 12 et maximum 120
        champ date "Naissance"
        champ heure "Heure d'arrivée"
        champ mot de passe "Mot de passe"
        champ texte long "Présentation" avec indice "Quelques mots sur vous"
        champ adresse web "Site"
        case a cocher "J'accepte les conditions" avec obligatoire
        choix "Taille" parmi ["S", "M", "L"]
        liste deroulante "Pays" parmi pays avec indice "Choisissez un pays"
        bouton "S'inscrire"
    quand le formulaire "inscription" est soumis :
        si champ "Âge" est inferieur a 18 :
            afficher "Une personne majeure vous accompagnera."
        afficher "Bienvenue !"
```

`mot de passe` s'écrit aussi `mot_de_passe`, `texte long` aussi
`texte_long`, `case à cocher` avec ou sans accent. `minimum` et `maximum`
ne valent que pour un champ `nombre` ; `indice` n'a pas de sens sur une
case à cocher ni sur un choix : le compilateur le dit.

Un choix montre un texte et en garde un autre, le même dans toutes les langues :

```humalis
langues :
    francais
    anglais

page "alerte" :
    titre "Alerte" en anglais "Alert"
    liste deroulante "Gravité" en anglais "Severity" parmi ["Haute" en anglais "High" valeur "haute", "Basse" en anglais "Low" valeur "basse"]
    si champ "Gravité" est "haute" :
        texte "Urgent" en anglais "Urgent now"
```

Une case, un choix, une liste, une date ou une heure agit dès que la personne la change :

```humalis
page "reglages" :
    variable niveau = "facile"
    titre "Réglages"
    liste deroulante "Niveau" parmi ["Facile" valeur "facile", "Difficile" valeur "difficile"]
    quand l'utilisateur change "Niveau" :
        changer niveau par champ "Niveau"
    texte "Niveau : {niveau}"
```

Le champ a déjà sa nouvelle valeur. Une valeur posée par la page (`remplir champ`) ne déclenche rien, et un champ où
l'on écrit garde `ecrit dans` et `arrete d'ecrire dans`.

Une image ou un fichier collé arrive dans une variable, comme un fichier choisi, sur toutes les cibles :

```humalis
page "discussion" :
    variable piece = rien
    titre "Discussion"
    champ texte long "Message"
    quand l'utilisateur colle un fichier dans "Message" dans piece :
        afficher "{piece.nom} est joint."
```

Le bord d'un bloc se glisse, et la variable garde sa largeur (web et bureau) :

```humalis
page "messagerie" :
    variable largeur_liste = rien avec memorisee
    titre "Messagerie"
    ligne :
        colonne avec largeur reglable dans largeur_liste :
            texte "Les conversations"
        colonne :
            texte "La conversation ouverte"
```

Le lecteur d'écran lit le nom et l'aide du bloc sur ce bord :

```humalis
page "messagerie" :
    variable largeur_liste = rien
    titre "Messagerie"
    ligne :
        colonne avec nom "Largeur de la liste" et aide "Glisse pour agrandir ; double-clic pour revenir" et largeur reglable dans largeur_liste :
            texte "Les conversations"
        colonne :
            texte "La conversation ouverte"
```

## Le même programme en site statique

Rien ne change non plus : `--cible web --statique` écrit un site en HTML, CSS et
JavaScript écrit en clair, sans framework et sans construction. Chaque
page devient un fichier (`index.html` pour l'entrée, `panier.html`…) qui
contient déjà son contenu, lisible sans JavaScript ; un petit script le
redessine après chaque événement. On le dépose tel quel chez un hébergeur,
ou on ouvre `index.html` d'un double clic.

```sh
humalis compile boutique.humalis --cible web --statique --sortie boutique-site
```

Une variable `partagee` passe d'une page à l'autre le temps de la visite ;
`memorisee` la garde au retour du visiteur. Un module JavaScript (`utiliser
module`) est refusé : un site statique n'est pas construit. Écris-le en
Humalis (`composant "…" :`).

## Un projet en plusieurs fichiers

Quand une application grandit, chaque partie peut avoir son fichier.
`utiliser fichier "…"` ajoute au projet les pages, les composants, les
variables partagées et le serveur d'un autre fichier. Le chemin part du
fichier qui l'écrit. Chaque fichier n'est lu qu'une fois ; deux fichiers qui
s'utilisent en boucle sont refusés, et une erreur dans un fichier utilisé
donne son nom et sa ligne. Un serveur s'écrit en plusieurs morceaux : chaque fichier
redit `serveur "…" :` avec le même nom, et Humalis les réunit.

<!-- fichier "boutique.humalis" -->
```humalis
utiliser fichier "./panier.humalis"

page "boutique" :
    titre "Nos produits"
    bouton "Ajouter un livre"
    quand l'utilisateur clique sur "Ajouter un livre" :
        ajouter "Livre" à panier
    lien "Voir le panier" vers "panier"
```

<!-- fichier "panier.humalis" -->
```humalis
variable panier = [] avec partagee

page "panier" :
    titre "Votre panier"
    pour chaque nom dans panier :
        texte nom
    lien "Retour à la boutique" vers "boutique"
```
## Le même programme sur l'ordinateur

Rien ne change non plus : `--cible linux` ouvre les pages du web, telles
quelles, dans une fenêtre Electron (Mac, Windows, Linux), avec un menu en
français. Le CSS et le survol y marchent comme sur le web.

```sh
humalis compile boutique.humalis --cible linux --sortie boutique-bureau
cd boutique-bureau && npm install && npm start
```

Les requêtes vers le serveur passent par l'application : son adresse se
donne avec `--serveur https://…` (ou `HUMALIS_SERVEUR` au lancement). Sur
l'ordinateur, `memorisee en secret` est permis : la valeur est chiffrée
dans le coffre du système (le trousseau sur Mac).

## Une API qui existe déjà : le bloc source

Un bloc `source "nom" :` décrit une API existante : son adresse, comment
s'y présenter et (facultatif) la forme de ses réponses. Une page l'appelle
avec `de la source "nom"` après l'adresse. Le compilateur vérifie la
source, la route, les champs et leurs types, comme pour un serveur du
fichier. Sans route déclarée, la requête reste permise, non vérifiée.

```humalis
source "boutique" :
    adresse "http://127.0.0.1:4420"
    enveloppe "data"
    erreur dans "message"
    donnee produit :
        id : texte
        name : texte
        price : nombre
        category : texte
    route "api/shop/products" :
        lire une liste de produit dans "products"
        lire un produit dans "product"

page "catalogue" :
    variable produits = []
    quand la page se charge :
        envoyer requete vers "api/shop/products" de la source "boutique" dans produits
    pour chaque p dans produits :
        lien p.name vers "produit" avec id p.id
    bouton "Maillots"
    quand l'utilisateur clique sur "Maillots" :
        envoyer requete vers "api/shop/products" de la source "boutique" filtrant par categorie = "maillots" dans produits
```

- `adresse API` : l'adresse vient de `constante API = "https://…"`, en haut du
  fichier.
- `enveloppe "data"` : la valeur utile est sous `data` dans la réponse ;
  `dans "products"` (sur une ligne de route) : puis sous `products`.
- Un champ garde le nom exact de l'API (`creeLe`, `product_id`), à la lecture
  et à l'envoi. `etiquettes : dictionnaire` : des clés choisies par l'API. Une
  donnée est aussi un type de fonction (`avec travail (mission)`).
- `horodatage : texte depuis "le"` : les pages lisent et écrivent
  `horodatage`, l'API garde `le`. Deux champs d'une donnée depuis le même nom
  sont une erreur ; dans une source, un champ de l'API a un seul nom.
- `lire un bilan` se lit sans identifiant quand la route est un seul objet.
  Sans champ, une requête vers une route qui dit seulement `creer` est un envoi.
- `lire un lot` et `lire une liste de signal dans "lignes"` sur une même route :
  une variable partie de `rien` reçoit le lot entier, une variable `[]` la liste.
- Une variable attend la réponse, et celle-ci n'est pas du JSON ou n'a pas
  l'enveloppe annoncée : c'est une erreur (`est en erreur`, `essayer`), et la
  variable garde sa valeur.
- `filtrant par k = v et …` ajoute `?k=v` à une lecture ; une valeur `rien`
  est omise. (`selon` sert au choix entre des cas.)
- Les lectures sont réessayées deux fois (coupure, 502, 503, 504, 429),
  jamais les envois ; délai de 10 secondes ; `essais`, `delai` et `cache 5
  minutes` se règlent dans la source. Un envoi réussi vide le cache.
- `session astratra` : cette API donne la session (cookie et jeton CSRF des
  packs). Ses réponses sont alors attendues sous `data` ; `enveloppe ""` dit
  qu'elle répond sans enveloppe. `ajouter cle d'acces` passe par les routes du
  pack (`/auth/webauthn/…`). Un refus 403 `preuve_recente_requise` demande la
  clé d'accès une fois, puis la requête repart une seule fois ; annuler ne
  renvoie rien.
- Une même `source` peut être répartie sur plusieurs blocs ou fichiers réunis
  par `utiliser fichier` : les `donnee` et les `route` s'additionnent, les
  réglages uniques (`adresse`, `session`, `delai`…) ne peuvent pas être en
  conflit.
- `et rend un son`, `et rend une image` ou `et rend un fichier` à la fin d'une
  règle de route garde les octets et leur type dans la variable (utilisable avec
  `audio …`, `image …` et `jouer le son …`) ; `et rend une image` vérifie les
  premiers octets (JPEG, PNG, WebP, GIF).
- Une réponse qui arrive peu à peu (NDJSON, `text/event-stream`) : `creer question et rend une suite de evenement` dans la
  route, puis `envoyer requete vers "discuter" de la source "assistant" avec message = champ "Message" et recevoir chaque
  evenement :` et le bloc joué à chaque fiche. `arreter la reponse` la coupe sans erreur ; `refuser …` dans le bloc passe à
  `si erreur`. Pas sur le site statique, ni avec un jeton secret.
- **Jetons.** `jeton public "pk_…"` part dans le code envoyé (refusé s'il
  ressemble à un secret : `sk_live_`, `ghp_`…). Un secret ne s'écrit jamais :
  `jeton secret "valeur"` est une erreur ; `jeton secret depuis
  l'environnement "NOM"` demande un bloc serveur, dont la passerelle fait
  l'appel avec la clé.
- L'adresse se change sans recompiler : `VITE_HUMALIS_SOURCE_BOUTIQUE` à la
  construction du site web.
- `supprimer m de "api/admin/equipe" de la source "boutique"` (DELETE) et
  `modifier p dans "api/admin/products/:id" de la source "boutique" avec
  price = 10` (PATCH, ou PUT si la route dit `modifier produit par
  remplacement`). L'identifiant se met à la fin de la route, ou à la place
  de `:id`.
- Un champ `date` se compare comme une date, fuseau compris : `postes dont
  vu_le est inferieur a maintenant`. Avec un nombre, c'est une erreur.
- Un seul objet, sans liste : `modifier p dans "projets/:id/droits" de la source "api" avec droits = "lecture"`,
  `supprimer p de "projets/:id/secret" de la source "api"` (`:id` prend l'identifiant de `p`), et
  `modifier moi dans "profil" de la source "api" avec prenom = "Ada"` quand la route dit `lire un profil`.
- Une API qui rend la session dans une réponse ordinaire (« rester connecté », un second code, une inscription) :
  `envoyer requete vers "auth/login" de la source "entrees" avec … dans reponse`, puis `ouvrir la session avec reponse`.
  La donnée déclare `token` et `refreshToken`.
- Un bouton « micro » sans fenêtre : `si un enregistrement est en cours :` → `arreter l'enregistrement`, sinon
  `enregistrer audio dans note sans fenetre` ; la ligne d'après a le fichier. Web, bureau, Apple, Android et Windows.
- Jeter ce qui s'enregistre : `annuler l'enregistrement`. Dessiner la voix pendant ce temps : `onde du micro`.
- Dicter dans un champ : `si une dictee est en cours :` → `arreter la dictee`, sinon `dicter dans champ "Message"`. La voix
  reste sur l'appareil ; `sinon en ligne` accepte un service extérieur, et Windows le demande.
- Une API qui veut une confirmation : `supprimer projet de "projets" de la
  source "api" avec confirmation = nom_tape`. Les champs partent dans le corps
  du DELETE, sous leur nom exact ; une preuve récente les renvoie aussi.
- **Chargement, erreur, réessayer.** Une variable qui reçoit une requête
  vers une source a un état que la page peut lire : `si produits est en
  chargement :`, `si produits est en erreur :`, `si produits est
  introuvable :` (un 404), `texte erreur de produits` (le message) et, dans
  un événement, `recharger produits` (relance sans le cache). Une page qui
  n'en parle pas reçoit d'office un message avec un bouton « Réessayer » ;
  une page qui en parle prend la main, Humalis se tait. Pas encore pour les
  requêtes vers le serveur du fichier.
- **Un envoi refusé arrête l'événement.** Après `envoyer requete … avec …`,
  `modifier`, `supprimer`, `faire`, `envoyer fichier` ou `payer`, la suite ne
  s'exécute que si le serveur a accepté, source ou serveur du fichier ; un
  `afficher reussite` n'a donc pas besoin d'`essayer`. Une lecture ratée
  n'arrête rien. `essayer` garde la suite malgré un refus.
- **Cibles.** Web, bureau, Apple, Android et Windows. Une source à jeton secret
  passe par la passerelle du serveur : Windows ne la prend pas encore, et le
  dit. Le site statique refuse une source, avec un message.

### Une valeur dans l'adresse

Une route nomme la valeur avec deux-points ; la requête la donne entre
accolades, comme dans un texte.

```humalis
source "suivi" :
    adresse "https://api.exemple.org"
    donnee probleme :
        id : texte
        titre : texte
    donnee projet :
        id : texte
        nom : texte
    route "equipes/:equipe/problemes" :
        lire une liste de probleme dans "problemes"
        creer probleme
        modifier probleme
        supprimer probleme
    route "equipes/:equipe/projets/:id" :
        lire un projet

page "accueil" :
    titre "Équipes"
    lien "Équipe bleue" vers "equipe" avec equipe "bleue" et projet "p7"

page "equipe" avec parametre equipe et parametre projet :
    variable problemes = []
    variable fiche_projet = rien
    titre "Équipe"
    quand la page se charge :
        envoyer requete vers "equipes/{equipe}/problemes" de la source "suivi" filtrant par etat = "ouvert" dans problemes
        envoyer requete vers "equipes/{equipe}/projets/{projet}" de la source "suivi" dans fiche_projet
    si fiche_projet n'est pas rien :
        texte fiche_projet.nom
    pour chaque p dans problemes :
        texte p.titre
        bouton "Fermer"
        quand l'utilisateur clique sur "Fermer" :
            modifier p dans "equipes/{equipe}/problemes" de la source "suivi" avec titre = "Fermé"
            recharger problemes
        bouton "Retirer"
        quand l'utilisateur clique sur "Retirer" :
            supprimer p de "equipes/{equipe}/problemes" de la source "suivi"
            recharger problemes
```

- Le compilateur relie l'adresse à sa route : `{equipe}` prend la place de
  `:equipe`. Il vérifie que la route existe, qu'elle permet l'action, et il
  connaît le type de la réponse. `equipes/{equipe}/projets/{projet}` lit un
  seul projet, comme `avec id projet`.
- `supprimer … de` et `modifier … dans` ajoutent l'identifiant de la fiche à la
  fin (ou à la place de `:id`).
- Chaque valeur part en **un seul morceau** : « a/b » devient `a%2Fb`, jamais
  deux morceaux. Une valeur vide ou `rien`, `.` ou `..` n'envoie rien, et
  l'erreur le dit (`erreur de problemes`, « si erreur », ou un message).
- Dans `si erreur`, `erreur.statut` donne le statut du refus : `si erreur.statut est 401 :`, `si erreur.statut est rien :`
  quand il n'y a pas eu de réponse.
- Une valeur est un texte ou un nombre, envoyé tel quel (1000, pas « 1 000 »).
- Refusé à la compilation : `:equipe` dans une requête, `{equipe}` dans une
  route, une valeur à la place de l'hôte, et les accolades vers une route du
  serveur du même fichier (écrire `avec id`).

## Les expériences : deux versions d'une page

Un bloc `experience "nom" :` partage les personnes entre des variantes, avec leurs poids
(100 % en tout) ; `experience "nom" entre "a" et "b"` partage à parts égales. Chaque
personne tombe toujours sur la même variante, tirée sur l'appareil avec le seau de
`@astratra/flags`. `l'experience "nom"` vaut le nom de la variante, lu par `selon` ou
`si … est …` ; `compter la reussite de l'experience "nom"` compte une réussite.
`gagnante "a"` finit le test ; `depuis la source "nom"` prend les poids de la source et
lui envoie les mesures. Le compilateur refuse des poids qui ne font pas 100 %, une
variante, une gagnante ou une expérience inconnues, avec la ligne.

```humalis
experience "connexion" :
    variante "nuit" pour 50 %
    variante "rouge" pour 50 %

experience "accueil" entre "cartes" et "liste"

serveur "app" :
    donnee note :
        texte : texte
    route "notes" :
        tout le monde peut lire note

page "connexion" :
    selon l'experience "connexion" :
        cas "nuit" :
            titre "Content de te revoir"
        cas "rouge" :
            titre "Bon retour"
    si l'experience "accueil" est "cartes" :
        texte "Vos projets en cartes"
    formulaire "acces" :
        champ email "Adresse e-mail" avec obligatoire
        champ mot de passe "Mot de passe" avec obligatoire
        bouton "Se connecter"
    quand le formulaire "acces" est soumis :
        se connecter avec champ "Adresse e-mail" et champ "Mot de passe"
        compter la reussite de l'experience "connexion"
```

## Adresse choisie, page réservée, page introuvable

L'en-tête d'une page s'étend, dans cet ordre : `adresse "/…"`,
`reservee a connecte|admin [sinon vers "…"]`, puis `avec parametre …`.

```humalis
source "compte" :
    adresse "http://localhost:4430"
    session astratra

page "commandes" a l'adresse "/admin/commandes" reservee a connecte sinon vers "connexion" :
    titre "Commandes"

page "connexion" :
    formulaire "connexion" :
        champ email "email" avec obligatoire
        champ mot de passe "mot de passe" avec obligatoire
        bouton "Se connecter"
    quand le formulaire "connexion" est soumis :
        se connecter avec champ "email" et champ "mot de passe"
        continuer vers "accueil"

page "introuvable" :
    titre "Cette page n'existe pas"
```

- `adresse "/collections/:slug"` choisit l'adresse de la page (celle du nom
  sinon) ; un morceau `:slug` déclare le paramètre de la page.
- `reservee a connecte` : la page attend de savoir qui est là (la session
  vient du serveur, ou d'une source `session astratra`), puis laisse passer
  ou renvoie vers `sinon vers "…"` (par défaut la page « connexion »).
  **C'est un confort, pas une protection** : tout le code du site est envoyé
  au navigateur, ce sont les routes du serveur qui protègent les données.
- `continuer vers "accueil"` : revient à la page voulue avant la connexion
  (seulement une adresse du site, jamais `https://…` ni `//…`), sinon va à
  la page donnée.
- La page nommée « introuvable » est la page 404 (une convention de nom,
  comme « accueil »).
- Le site statique refuse avec un message.

## Sous-pages, filtres d'adresse, ancres, retour, liens externes, menu

L'en-tête d'une page, dans cet ordre (chaque morceau est facultatif) :

```
page "NOM" [dans "PARENT"] [a l'adresse "/…"] [reservee a QUI [sinon vers "…"]] [avec parametre … et filtre …] :
```

**Sous-pages.** Une page `dans` une autre s'affiche à l'endroit de la ligne
`sous page` du parent. Sans adresse choisie, son adresse est celle du parent
suivie de son nom (`/admin/commandes`) ; une sous-page qui a l'adresse de
son parent est sa sous-page d'index. La protection d'un parent vaut pour
ses enfants.

```humalis
page "accueil" :
    menu :
        lien "Accueil" vers "accueil"
        lien "Catalogue" vers "catalogue"
        lien "Espace" vers "espace"
    titre "Bienvenue"
    lien "Écrire" vers "mailto:contact@exemple.cd"
    lien "WhatsApp" vers "https://wa.me/243000000000" avec nouvel onglet
    lien "Nos desserts" vers "carte#desserts"

page "espace" :
    titre "Espace"
    menu :
        lien "Profil" vers "profil"
        lien "Réglages" vers "reglages"
    sous page

page "profil" dans "espace" :
    texte "Votre profil"

page "reglages" dans "espace" a l'adresse "/espace" :
    texte "Vos réglages"
```

**Filtres d'adresse.** Un filtre est une valeur **facultative** de la requête
de l'adresse (`/catalogue?categorie=maillots`). Il se lit comme une variable
de la page (un texte, ou un nombre avec `filtre tri nombre`), vaut `rien`
quand l'adresse ne l'a pas, et se change avec `changer`, ce qui change
l'adresse (le bouton « retour » du navigateur ramène à l'état d'avant).
`changer categorie par rien` l'enlève. Un lien sans filtre efface les filtres.

```humalis
page "catalogue" avec filtre categorie :
    lien "Tout" vers "catalogue"
    lien "Costumes" vers "catalogue" avec categorie "costumes"
    si categorie est rien :
        texte "Toutes les catégories"
    sinon :
        texte "Catégorie : {categorie}"
    bouton "Passer aux robes"
    quand l'utilisateur clique sur "Passer aux robes" :
        changer categorie par "robes"
    bouton "Retour"
    quand l'utilisateur clique sur "Retour" :
        revenir vers "accueil"

page "accueil" :
    lien "Catalogue" vers "catalogue"
```

**Ancres.** `avec ancre "desserts"` (sur un élément ou un bloc) marque un
endroit ; `vers "carte#desserts"` y mène depuis une autre page, `vers
"#desserts"` depuis la même. Le nom suit les règles d'un identifiant (lettres
sans accent, chiffres, tirets) ; ce n'est pas `avec nom`.

```humalis
page "carte" :
    lien "Aller aux desserts" vers "#desserts"
    section "Desserts" avec ancre "desserts" :
        texte "Beignets"
```

**Retour et liens externes.** `revenir` est le retour du navigateur ;
`revenir vers "catalogue"` va à cette page quand la personne est arrivée
directement (lien partagé). Un lien peut mener à une adresse `https://`,
`http://`, `mailto:` ou `tel:`, avec `avec nouvel onglet` (l'application de bureau les
ouvre dans le navigateur du système). `javascript:`, `data:` et les autres
schémas sont refusés, à la compilation pour une adresse écrite, au moment d'y
aller (avec un message) pour une adresse reçue :

```humalis
page "commande" :
    variable lienPaiement = "https://wa.me/243000000000"
    bouton "Payer"
    quand l'utilisateur clique sur "Payer" :
        rediriger vers lienPaiement
```

**Lien actif et menu.** `menu :` est un bloc de navigation (`<nav>` sur le
web) ; un `lien` vers la page affichée prend `aria-current="page"` et la
classe `humalis-actif` (un lien vers une page à filtres n'est actif que si
l'adresse a les mêmes filtres), pour que le CSS mette l'entrée en valeur.

**Sous-menu.** Un `deroulant` dans un `menu` ouvre une liste de liens, au clic ou
au clavier ; Échap la referme, un clic à côté aussi. L'entrée qui contient la page
affichée prend la classe `humalis-actif`.

```humalis
entete :
    menu repliable :
        lien "Accueil" vers "accueil"
        deroulant "Ressources" :
            lien "Documentation" vers "documentation"
            lien "Aide" vers "aide"
        lien "Contact" vers "contact"

page "accueil" :
    titre "Accueil"

page "documentation" :
    titre "Documentation"

page "aide" :
    titre "Aide"

page "contact" :
    titre "Contact"
```

- Le site statique refuse avec un message.
- Pas encore : les sous-pages sur un site statique.

## Les interactions

Les messages ont un genre, une durée, et parfois un bouton ; une minuterie
s'écrit comme on la dit ; `copier` et `partager` disent à la personne ce qui
s'est passé ; `imprimer la page` ouvre la fenêtre d'impression.

```humalis
page "billet" :
    variable code = "REY-2026-0042"
    variable copie = faux
    variable panier = ["Robe"]
    titre "Ton billet"
    texte "Ton code : {code}"
    bouton "Copier le code" avec raccourci "controle+maj+c"
    quand l'utilisateur clique sur "Copier le code" :
        copier code avec message "Code copié"
        changer copie par vrai
        apres 2 secondes :
            changer copie par faux
    si copie est vrai :
        texte "Copié !"
    bouton "Partager"
    quand l'utilisateur clique sur "Partager" :
        partager "Mon billet Boutique Démo" avec lien vers "billet"
    bouton "Vider le panier"
    quand l'utilisateur clique sur "Vider le panier" :
        confirmer "Vider le panier ?" avec oui "Vider" et non "Garder" :
            changer panier par []
            afficher reussite "Panier vidé" avec action "Annuler" :
                changer panier par ["Robe"]
        sinon :
            afficher "Panier gardé" pendant 3 secondes
```

```humalis
page "releve" dessinee pour 900 par 700 :
    titre "Relevé de notes"
    texte "Mathématiques : 17"
    bouton "Imprimer"
    quand l'utilisateur clique sur "Imprimer" :
        imprimer la page
```

Une minuterie de la page démarre à son ouverture ; `tant que` la met en
pause, `arreter` l'arrête pour de bon. `mouvement est reduit` est vrai quand
la personne a demandé à son système de réduire les animations.

```humalis
page "accueil" :
    variable compte = 10
    variable actif = vrai
    titre "Compte à rebours"
    toutes les 1 seconde tant que actif est vrai :
        changer compte par compte - 1
        si compte est egal a 0 :
            arreter
    texte "Il reste {compte} secondes" avec annonce
    bouton "Pause"
    quand l'utilisateur clique sur "Pause" :
        changer actif par faux
    si mouvement est reduit :
        texte "Les animations sont réduites."
```

La recherche pendant la frappe attend une pause (300 millisecondes par
défaut, Entrée n'attend pas) ; une fenêtre s'ouvre avec `montrer` ; le bas
d'un bloc nommé charge la suite, avec un vrai bouton « Voir plus » pour le
clavier ; une liste `avec deplacement` se réordonne à la souris, au doigt et
au clavier.

```humalis
page "catalogue" :
    variable resultats = []
    variable produits = ["Robe wax"]
    variable il_reste = vrai
    variable taches = ["Acheter du pain", "Appeler Léa"]
    titre "Catalogue"
    champ "recherche" avec indice "Chercher une robe" et raccourci "/"
    quand l'utilisateur arrete d'ecrire dans "recherche" :
        envoyer requete vers "/recherche" avec le champ "recherche" dans resultats
    bouton "Aide"
    quand l'utilisateur clique sur "Aide" :
        montrer "Raccourcis"
    quand l'utilisateur appuie sur "controle+k" :
        montrer "Raccourcis"
    fenetre "Raccourcis" :
        texte "Tape / pour chercher."
    section avec nom "liste" :
        pour chaque p dans produits :
            texte p
    quand l'utilisateur arrive en bas de "liste" tant que il_reste est vrai :
        ajouter "Pagne" a produits
        changer il_reste par faux
    pour chaque t dans taches avec deplacement :
        texte t
    quand l'ordre de taches change :
        afficher reussite "Ordre enregistré"
```

- Le téléphone n'a pas de raccourcis (avertissement) ; il charge la suite
  avec le bouton « Voir plus » et réordonne avec « Monter » et
  « Descendre ». Le site statique refuse `avec deplacement`.
- Une question aide la personne : elle ne protège rien, le serveur vérifie
  toujours ce qu'on lui demande.

Une erreur reste 8 secondes. La ligne `erreurs` du bloc `site :` change la durée
de toutes les erreurs du site, celles que Humalis affiche de lui-même comprises :

```humalis
site :
    nom "Le Comptoir"
    erreurs pendant 5 secondes

page "accueil" :
    titre "Le Comptoir"
```

## Un son

```humalis
page "musique" :
    titre "Musique"
    audio "extrait.mp3" avec description "Extrait de la chanson Le Fleuve, 30 secondes"
    audio "entretien.mp3" avec description "Entretien avec la cheffe" et transcription "Bonjour et bienvenue au Fleuve." et boucle
```

- `audio "extrait.mp3" avec description "…"` : un lecteur avec ses commandes
  (lecture, pause, position, volume). **La description est obligatoire** :
  elle donne son nom au lecteur pour les lecteurs d'écran.
- `audio "extrait.mp3" avec onde et description "…"` : un lecteur dessiné, avec l'onde du son, le temps et la vitesse.
- **Le son ne démarre jamais seul** : `automatique` est refusé, avec son
  explication. Sur le web, le fichier n'est même pas téléchargé avant que la
  personne le lance (`preload="none"`).
- `et transcription "…"` : le texte de ce qui est dit, dans un bloc « Lire la
  transcription » sous le lecteur. Conseillée pour la parole : un
  avertissement le rappelle quand le nom du fichier annonce un entretien, un
  discours ou un podcast (une aide, pas une certitude). `et boucle` relance le
  son à la fin.
- Un fichier écrit à côté du programme est recopié dans le projet produit
  (`public/audio/`, `audio/`, `assets/audio/`) ; une adresse reste telle quelle.
  Formats : mp3, ogg, wav, m4a, aac, flac, opus.
- Web, bureau et site statique : le lecteur natif du navigateur, au clavier
  (Tab, puis Espace).
  Pas de pilotage depuis la page (jouer, pause par un bouton à soi) pour
  l'instant.

## Une carte

```humalis
page "contact" :
    titre "Nous trouver"
    carte "Le restaurant Le Fleuve, avenue de la Gombe" avec latitude -4,3250 et longitude 15,3222 et zoom 15

page "agences" :
    titre "Nos agences"
    variable agences = [fiche avec nom "Gombe" et adresse "12 avenue du Port" et latitude -4,3047 et longitude 15,3070, fiche avec nom "Limete" et adresse "5 avenue des Poids Lourds" et latitude -4,3353 et longitude 15,3446]
    carte "Nos deux agences à Kinshasa" :
        pour chaque agence dans agences :
            marqueur agence.nom avec adresse agence.adresse et latitude agence.latitude et longitude agence.longitude
        marqueur "Entrepôt" avec latitude -4,3902 et longitude 15,2611
```

- `carte "texte"` : **le texte est le nom de la carte** pour les lecteurs
  d'écran, comme le libellé d'un bouton : obligatoire, non vide. Une carte
  n'est jamais décorative.
- `avec latitude … et longitude …` donne le centre (les nombres négatifs et
  décimaux s'écrivent `-4,3250`), `et zoom 15` le niveau (de 1, le monde, à 18,
  une rue). Les mots `latitude` et `longitude` disent quoi est quoi : on ne
  peut pas les inverser sans le voir. Latitude entre -90 et 90, longitude entre
  -180 et 180, vérifiées quand elles sont écrites en clair.
- Sans centre, la carte **s'ajuste à ses marqueurs** ; avec un seul, zoom 15.
  Une carte sans centre ni marqueur est refusée : elle n'afficherait rien.
- `marqueur "Gombe" avec latitude … et longitude …` : le nom s'affiche dans une
  bulle (au clic, ou à Entrée au clavier) ; `adresse "…"` est facultative. Un
  marqueur se place dans une carte, dans un `pour chaque` ou un `si` au besoin.
  (Une variable de boucle ne s'appelle pas `a` : c'est un petit mot que Humalis
  saute. D'où `agence`.)
- **La liste des lieux est toujours écrite** sous la carte : nom, adresse, lien
  « Ouvrir dans OpenStreetMap ». Elle est lue par les lecteurs d'écran, présente
  sans JavaScript (c'est le contenu du site prérendu et le HTML de départ du site
  statique), et masquée à l'œil : le CSS de l'auteur peut la montrer
  (`.humalis-carte-lieux`).
- **Les tuiles** (les petites images de la carte) viennent d'OpenStreetMap, avec
  son attribution toujours affichée. `avec tuiles "https://…/{z}/{x}/{y}.png" et
  attribution "© MapTiler"` change de fournisseur : l'attribution devient
  obligatoire, l'adresse doit être en `https` et contenir `{z}`, `{x}` et `{y}`.
  Pour un site très visité, un fournisseur à contrat est nécessaire (la politique
  d'usage d'OpenStreetMap interdit l'usage massif).
- **Confidentialité** : chaque tuile envoie l'adresse IP du visiteur au
  fournisseur. La commande le dit, une fois par programme, en avertissement.
- Web et bureau : Leaflet 1.9.4, dépendance épinglée du projet produit,
  chargée à l'ouverture de la carte. Site statique : Leaflet recopié dans
  `humalis/` (aucun CDN, licence BSD-2-Clause dans `docs/licences/leaflet.md`).
- « Réduire les animations » : la carte ne zoome pas en animation, ne fond pas et
  n'a pas d'inertie. Les repères se focalisent au clavier (Tab, Entrée) et les
  commandes s'appellent « Agrandir » et « Réduire ». Pas de regroupement de
  marqueurs, d'itinéraires ni de hors ligne.

## Choisir un fichier et l'envoyer

Un fichier se choisit, s'affiche, puis s'envoie à une API déclarée (un bloc
`source`), avec une barre de progression. Le programme complet est
`exemples/fichier.humalis` (web et bureau).

```humalis
source "boutique" :
    adresse "http://localhost:3000"
    enveloppe "data"
    session astratra
    route "api/shop/photos" :
        creer photo
    donnee photo :
        fichier : texte

page "profil" :
    titre "Ma photo de profil"
    variable photo = rien
    variable envoi = 0
    variable adresse_photo = rien

    fichier "Choisir une photo" dans photo accepte images avec maximum 5 Mo

    si photo est different de rien :
        image photo.apercu avec description "Aperçu de la photo choisie" et proportions 1 sur 1
        texte photo.nom
        bouton "Envoyer la photo"
        progression envoi avec maximum 100 et description "Envoi de la photo"

    si adresse_photo est different de rien :
        image adresse_photo avec description "Votre photo de profil"

    quand l'utilisateur clique sur "Envoyer la photo" :
        envoyer fichier photo vers "api/shop/photos" de la source "boutique" en corps brut suivi dans envoi et fichier dans adresse_photo
```

- `fichier "Choisir une photo" dans photo` : le libellé est le texte du
  bouton ; `photo` reçoit le fichier choisi, ou `rien`. Un fichier choisi a
  cinq champs, en lecture seule : `nom`, `taille` (en octets), `type` (un
  mot : `image`, `audio`, `video`, `pdf`, `document`), `mime` (son type exact,
  `image/png`) et `apercu` (une adresse locale, seulement pour des images, des
  sons et des vidéos).
- Son contenu se met aussi dans du JSON : `envoyer requete vers "pieces" de la
  source "api" avec contenu = en base64 de photo`. `octets de photo` donne ses
  octets, `empreinte de photo` son empreinte. Dans une action seulement, 25 Mo
  au plus.
- `accepte` prend des mots d'une liste fermée : `images`, `audio`, `videos`,
  `pdf`, `documents` (`accepte images ou pdf`). Le SVG n'est pas une image
  acceptée : il peut contenir du script. `maximum 5 Mo` (ou `500 Ko`) fixe la
  taille (1 Ko vaut 1 024 octets) ; `plusieurs` donne une liste de fichiers.
- Le type et la taille sont vérifiés tout de suite, par la page, pour que la
  personne ne perde pas de temps : le type est lu dans les premiers octets du
  fichier, pas dans son nom. **Ce n'est qu'un confort.** Le serveur de l'API
  revérifie toujours ; Humalis ne prétend jamais protéger un serveur.
- `envoyer fichier photo vers "…" de la source "…"` : sans `en corps brut`,
  un formulaire (multipart) est envoyé, sous le nom `fichier` ou sous celui
  de `sous le nom "image"`. `suivi dans envoi` donne la progression de 0 à
  100 ; `fichier dans adresse_photo` reçoit le champ `fichier` de la
  réponse (ou toute la réponse s'il n'a pas ce champ). L'état de la requête
  s'applique à cette variable (`est en chargement`, `est en erreur`,
  `erreur de …`). Un envoi n'est jamais rejoué tout seul. L'envoi ne se
  retient pas (pas d'annulation pour l'instant).
- L'envoi vers une source à jeton secret est refusé.
- Web, bureau et moteur (`humalis lancer`) : le site statique refuse le
  programme à la compilation.

Sans `de la source`, le fichier part vers une route du **serveur du même
fichier**, dont la donnée a un champ `fichier` :

```humalis
serveur "medias" :
    donnee tome par compte :
        serie : texte
        numero : nombre
        fichier : fichier accepte ".cbz", ".pdf", ".epub" avec maximum 500 Mo
    route "tomes" :
        connecte peut lire tome
        connecte peut creer tome
        connecte peut supprimer tome

page "import" :
    variable choisi = rien
    variable envoi = 0
    variable tome = rien
    titre "Importer un tome"
    fichier "Choisir un tome" dans choisi accepte ".cbz", ".pdf", ".epub"
    bouton "Envoyer"
    si tome est different de rien :
        lien "Télécharger {tome.fichier.nom}" vers tome.fichier.adresse
    quand l'utilisateur clique sur "Envoyer" :
        envoyer fichier choisi vers "tomes" avec serie = "Frieren" et numero = 1 suivi dans envoi et fichier dans tome
```

- `fichier : fichier accepte … avec maximum …` : `accepte` et le maximum sont
  obligatoires ; une donnée a un seul champ fichier.
- Le serveur reçoit un formulaire multipart après les droits de la route, lit
  le fichier en flux (coupé au-delà du maximum) et le range sous un nom tiré au
  hasard : dossier `HUMALIS_STOCKAGE` ou seau S3 (`s3://…`). La fiche rend
  `{ nom, type, taille, adresse }` ; l'adresse sert le fichier à qui peut lire
  la fiche, avec les plages (`Range`). Supprimer la fiche efface le fichier.
- `avec champ = valeur` donne les autres champs ; `fichier dans tome` reçoit la
  fiche créée. Apple, Android et Windows refusent cet envoi à la compilation.
## Les graphiques

Une ligne pour une série : la liste, le champ des libellés, celui des
valeurs (avec sa devise, au besoin) et la description, obligatoire.

```humalis
page "ventes" :
    titre "Ventes du trimestre"
    variable ventes = [fiche avec mois "Janvier" et montant 120000, fiche avec mois "Février" et montant 180000, fiche avec mois "Mars" et montant 150000]
    graphique en courbe ventes avec etiquette mois et valeur montant en FC et description "Les ventes passent de 120 000 FC en janvier à 150 000 FC en mars, avec un sommet en février."
```

`courbe douce et remplie` arrondit la ligne, sans jamais dépasser les valeurs,
et pose dessous un fond qui s'efface jusqu'à zéro.

```humalis
page "tendance" :
    titre "La tendance"
    variable ventes = [fiche avec mois "Janvier" et montant 120000, fiche avec mois "Février" et montant 180000, fiche avec mois "Mars" et montant 150000]
    graphique en courbe douce et remplie ventes avec etiquette mois et valeur montant et description "Les ventes montent en février, puis baissent un peu en mars."
```

Plusieurs séries : un bloc, une ligne `serie` par série. Une liste de
nombres prend ses libellés dans `etiquettes`. Le camembert a une seule
série, et chaque part sa couleur.

```humalis
page "bilan" :
    titre "Bilan"
    variable mois = [fiche avec nom "Janvier" et ventes 120000 et achats 90000, fiche avec nom "Février" et ventes 180000 et achats 110000]
    variable depenses = [fiche avec poste "Loyer" et total 500, fiche avec poste "Courses" et total 300]
    variable visites = [120, 180, 150, 210]
    graphique en barres mois avec etiquette nom et description "Ventes et achats par mois, les ventes dépassent toujours les achats." :
        serie "Ventes" valeur ventes en FC avec couleur bleu
        serie "Achats" valeur achats en FC avec couleur orange
    graphique en camembert depenses avec etiquette poste et valeur total en euros et description "Le loyer pèse plus de la moitié des dépenses."
    graphique en barres visites avec etiquettes ["Lun", "Mar", "Mer", "Jeu"] et proportions 2 sur 1 et description "Visites de la semaine, en hausse jusqu'à jeudi."
```

- Du SVG écrit par Humalis, sans bibliothèque : une seule géométrie pour le
  web, l'application de bureau et le site statique (le
  dessin est déjà dans le HTML de départ). Un dessin étroit remplace le
  large sous 34rem.
- Chaque graphique est une figure : son dessin est une image nommée
  (« Graphique en courbe », puis la description), et la table « Voir les
  données » est toujours écrite. Les séries se distinguent aussi par la
  forme de leurs repères, et les parts d'un camembert par leur étiquette.
- Vérifié à la compilation : une liste, des champs qui existent, des
  valeurs qui sont des nombres, une couleur qui se voit sur le fond, pas de
  part négative ; avertissement au-delà de 8 parts ou de 40 barres.

## Deux langues : français et anglais

Le bloc `langues :` déclare les langues du site ; la première est celle
des textes écrits tels quels. Chaque texte reçoit sa version à côté, avec
`en anglais "…"`, partout où un texte s'écrit (titre, texte, bouton, lien,
libellé de champ, `afficher`, valeur d'une variable, aperçu).

```humalis
langues :
    francais
    anglais

page "accueil" :
    selecteur de langue
    titre "Bienvenue chez Boutique Démo" en anglais "Welcome to Boutique Démo"
    texte "Mode et maillots, livrés à Kinshasa." en anglais "Fashion and jerseys, delivered in Kinshasa."
    variable panier = 3
    texte "{panier article} dans le panier" en anglais "{panier item} in the cart"
    bouton "Ajouter" en anglais "Add" avec fond vert
```

Beaucoup de textes ? Le bloc `traductions anglais :` les range en un seul
endroit : partout où ce texte exact s'écrit, sa version anglaise est
montrée. Une version écrite à côté passe avant celle du bloc.

```humalis
langues :
    francais
    anglais

traductions anglais :
    "Voir le catalogue" : "See the catalogue"

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
    bouton "Voir le catalogue"
```

`langue` est la langue choisie par la personne : `si langue est anglais :`
la lit, `changer langue par francais` la change. `changer langue par automatique` efface ce choix :
la langue de l'appareil revient, et `si langue est automatique :` le dit.

```humalis
langues :
    francais
    anglais

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
    bouton "English" en anglais "Français"
    quand l'utilisateur clique sur "English" :
        si langue est anglais :
            changer langue par francais
        sinon :
            changer langue par anglais
```

- La personne voit d'abord la langue de son navigateur (ou de son
  téléphone), si le site la parle ; sinon la première du bloc. Son choix
  (sélecteur ou `changer langue par …`) est gardé par son appareil ; une
  langue seulement détectée ne l'est pas.
- Les montants et les pluriels suivent la langue : `{total en euros}` donne
  « 1 234,50 € » en français et « €1,234.50 » en anglais ; `{panier item}`
  donne « 1 item », « 2 items ».
- Les messages de Humalis aussi : les erreurs de champ (avec le libellé
  dans la langue), « Réessayer », la page introuvable, les boutons du
  carrousel, les noms lus par les lecteurs d'écran.
- Le compilateur avertit d'un texte visible sans version anglaise, et
  `humalis compile … --exigeant` le refuse avant une mise en ligne.
- Ne se traduisent pas : les valeurs d'un `choix` ou d'une liste déroulante
  (elles partent au serveur), les noms de pages, les textes venus d'une
  API. Un élément se vise toujours par son texte de base
  (`quand l'utilisateur clique sur "Voir le catalogue"`).
- Pas encore : une adresse par langue (`/en/…`), l'espagnol, le portugais,
  le swahili et le lingala (prévus).

## Le journal

`journal` écrit un événement aussi en production, du plus fin au plus grave
(`detail`, information sans mot, `avertissement`, `erreur`) ; le seuil et le
format se règlent sous `serveur … :`. Un jeton ou un mot de passe s'écrit
`«masqué»`.

```humalis
serveur "boutique" :
    journal a partir de information
    journal en json
    donnee commande :
        total : nombre
    route "commandes" :
        seul admin peut lire commande
        seul admin peut modifier commande
        seul admin peut faire "valider" sur commande :
            journal "Commande validée" avec commande.total
            si commande.total est plus grand que 500 :
                journal avertissement "Grosse commande" avec commande.total

page "caisse" :
    titre "Caisse"
    variable total = 12
    bouton "Payer"
    quand l'utilisateur clique sur "Payer" :
        journal "Paiement demandé" avec total
```

## Le logo du Mac, en plusieurs versions

`logo … sur macos` donne au Mac un document d'Icon Composer (clair, sombre, verre) ; l'autre `logo` reste celui de tous.

```humalis
site :
    nom "Course en vallée"
    logo "./logo.png"
    logo "./Course.icon" sur macos

page "accueil" :
    titre "Bienvenue"
    texte "Parcours les sentiers de la vallée et retrouve le point de départ."
```

## Versionner une application

```humalis
site :
    nom "Course en vallée"
    version "1.2.0"
    numero 7
    logo "./logo.png"

page "accueil" :
    titre "Bienvenue"
    texte "Parcours les sentiers de la vallée et retrouve le point de départ."
```

Augmente `numero` à chaque envoi. `version` est la valeur affichée.

## Combinaisons complètes

```humalis
page "connexion" :
    variable email_valide = faux
    champ "email"
    bouton "Se connecter"
    quand l'utilisateur clique sur "Se connecter" :
        si le champ "email" est vide :
            afficher erreur "Email requis"
        sinon :
            afficher "Connexion réussie"

page "produit" :
    variable stock = 0
    titre "Détail du produit"
    si stock est égal à 0 :
        afficher "Rupture de stock"
    sinon :
        bouton "Ajouter au panier"

page "accueil" :
    titre "Bienvenue" avec couleur bleu
    bouton "Commencer" avec fond vert
    quand l'utilisateur clique sur "Commencer" :
        variable etape = 1
        rediriger vers "onboarding"

page "liste_produits" :
    variable produits = ["Livre", "Stylo", "Cahier"]
    titre "Nos produits"
    pour chaque nom dans produits :
        texte nom
        bouton "Ajouter" avec fond vert
```

## Lire un flux XML et ranger le résultat dans une archive

```humalis
programme :
    variable flux = lire xml "<flux><titre>Promenade</titre></flux>"
    variable titre (element xml ou rien) = premier enfant "titre" de flux
    si titre est different de rien :
        afficher texte de titre
    ecrire en xml de flux dans le fichier "flux.xml"
    creer l'archive "flux.zip" avec les fichiers ["flux.xml"]
    lire le fichier "flux.xml" de l'archive "flux.zip" dans xml_lu
    variable copie = lire xml xml_lu
    afficher copie.nom
```

## Analyser un tableau de données

Un programme lit un fichier de données (CSV, JSON, Parquet) sans le charger en entier : DuckDB fait le calcul
s'il est installé, sinon Humalis le fait en mémoire, avec les mêmes résultats. Le type donne les colonnes quand
le fichier n'est pas là à la compilation.

```humalis
type vente :
    jour : date
    region : texte
    client_id : nombre entier
    quantite : nombre entier
    prix : nombre
    remise : nombre

type client :
    client_id : nombre entier
    nom : texte

programme :
    variable ventes (tableau de vente) = lire tableau "ventes.csv"
    variable clients (tableau de client) = lire tableau "clients.csv" avec separateur ","
    variable recentes = ventes dont annee de jour est 2026 et prix est superieur a 10
    variable lignes = recentes en remplissant les manquants de remise par 0 avec colonne total = quantite * prix * (1 - remise)
    variable bilan = resume de lignes :
        calcul chiffre = somme de total
        calcul panier_moyen = moyenne de total
        calcul combien = nombre de lignes
        regroupe par region et debut de mois de jour
    afficher trier bilan par region puis par chiffre decroissant
    variable fideles = resume de (joindre lignes et clients par client_id) :
        calcul depense = somme de total
        regroupe par client_id et nom
    afficher les 10 premiers de (trier fideles par depense decroissant)
    afficher compter ventes par region
    afficher statistiques de ventes
    afficher tableau croise de lignes par region et mois de jour avec somme de total
    afficher nombre de manquants de ventes.remise
    afficher mediane de ventes.prix
    ecrire bilan dans le fichier "bilan.csv"
```

## Un tableau de données dans une page

Une page lit un fichier du site ou le fichier choisi par la personne, et montre le résultat 50 lignes à la fois.
Le calcul se fait dans la page (DuckDB-WASM si le site héberge ses extensions, sinon en mémoire), sans la bloquer :
« en chargement » et « erreur de » valent pour un calcul de tableau comme pour une requête.

```humalis
type vente :
    region : texte
    prix : decimal

page "analyse" :
    variable choisi = rien
    titre "Vos ventes"
    fichier "Choisir un fichier de ventes" dans choisi accepte ".csv", ".parquet"
    calcul ventes (tableau de vente) = lire tableau choisi
    calcul bilan = resume de ventes :
        calcul chiffre = somme de prix
        calcul combien = nombre de ventes
        regroupe par region
    si bilan est en chargement :
        texte "Calcul en cours…"
    si bilan est en erreur :
        texte erreur de bilan
    tableau bilan par 50
```

## Appeler du C écrit à la main

L'exemple [code-c.humalis](../exemples/portes-natives/code-c.humalis) montre `utiliser code c` avec une
source et son en-tête. Le programme natif (`--cible programme --natif`) et la cible `carte` acceptent aussi `utiliser bibliotheque`
pour lier une bibliothèque C.

L'exemple [composant-carte.humalis](../exemples/portes-natives/composant-carte.humalis) ajoute un
composant du registre ESP-IDF à une version précise.

L'exemple [message-ros.humalis](../exemples/portes-natives/message-ros.humalis) produit un nœud ROS 2
et son paquet d'interfaces.

L'exemple [nuanceur.humalis](../exemples/portes-natives/nuanceur.humalis) appelle le même calcul
en WGSL, Metal et GLSL avec un corps de repli en Humalis.

## Un robot dans un monde simulé

Le robot à deux roues de [exemples/robotique](../exemples/robotique) : la base mobile (ESP32-S3) décrit aussi son
robot pour le simulateur, à côté de ses branchements ; [salle.humalis](../exemples/robotique/salle.humalis) est le
monde (un sol, un mur, une caisse rouge) ; le cerveau lit le laser et l'odométrie et va vers la cible en évitant le
mur ; le [suiveur](../exemples/robotique/suiveur.humalis) voit la caisse par la caméra de la base (OpenCV) et va
jusqu'à elle en évitant le mur par le laser ;
[tests/salle.test.humalis](../exemples/robotique/tests/salle.test.humalis) les vérifie en simulation, et
[atelier.humalis](../exemples/robotique/atelier.humalis) montre le cerveau dans une page (MuJoCo et les programmes en
WebAssembly, dessinés par le moteur 3d ; la vision ne tourne pas encore dans une page). Le
[chercheur](../exemples/robotique/chercheur.humalis) tourne la base vers la caisse, dans le
[coin rouge](../exemples/robotique/coin-rouge.humalis) ;
`humalis compile base-mobile.humalis cerveau.humalis --monde salle.humalis --cible gazebo` écrit le même
monde pour Gazebo, avec le cerveau.

```humalis
monde "salle" :
    sol de 8 par 6 metres avec frottement 0,9
    cube "mur" a 0, -0,4, 0,25 de 0,1 par 2,4 par 0,5 metres avec couleur gris
    cube "caisse" a 2, 1,6, 0,1 de 0,2 par 0,2 par 0,2 metres avec couleur rouge et masse 0,5
    robot "base" a -2,5, 0, 0 metres regardant vers 1, 0, 0

test "la base contourne le mur" dans le monde "salle" avec base_mobile et cerveau :
    simuler pendant 40 secondes
    verifier qu'aucun contact n'a eu lieu entre "base" et "mur"
    verifier que la position de "base" en x est superieure a 2,2 metres

test "le suiveur va jusqu'à la caisse" dans le monde "salle" avec base_mobile et suiveur :
    simuler pendant 30 secondes
    verifier qu'aucun contact n'a eu lieu entre "base" et "mur"
    verifier que l'etat de suiveur est egal a "arrivee"
```

## Un petit éditeur : zone de code, bibliothèque web, aperçu isolé

`champ code` est une zone de code ; `utiliser bibliotheque … depuis web` appelle une bibliothèque JavaScript chargée
au premier appel ; `vue document` montre le résultat dans un cadre isolé ; `remplir champ … avec` remet un modèle ;
`avec enfonce si` montre le bouton choisi. Un fichier texte voisin se lit avec `utiliser texte "nom" depuis "./…"`.

```humalis
utiliser bibliotheque "marque" depuis web "marked" :
    fonction en_html avec texte (texte) rend texte depuis "parse"

page "notes" :
    variable rendu = ""
    variable modele = "# Titre"
    variable scripts_permis = faux
    titre "Notes"
    champ code "Note" avec valeur modele
    bouton "Aperçu"
    bouton "Modèle"
    bouton "Scripts" avec enfonce si scripts_permis
    vue document rendu avec description "Aperçu de la note"
    quand l'utilisateur clique sur "Aperçu" :
        essayer :
            changer rendu par en_html(champ "Note")
        si erreur :
            afficher erreur "Aperçu impossible : {raison}"
    quand l'utilisateur clique sur "Modèle" :
        remplir champ "Note" avec modele
    quand l'utilisateur clique sur "Scripts" :
        changer scripts_permis par non scripts_permis
```

## Un formulaire gardé contre les robots

`verification humaine` montre le contrôle anti-robots du fournisseur choisi au déploiement ; le serveur Humalis le
vérifie sur la règle de création qui le demande.

```humalis
serveur "accueil" :
    donnee message :
        texte : texte
    route "messages" :
        tout le monde peut creer message avec verification humaine
        tout le monde peut lire message
        seul admin peut modifier message

page "contact" :
    titre "Nous écrire"
    formulaire "message" :
        champ texte long "texte" avec obligatoire
        verification humaine
        bouton "Envoyer"
    quand le formulaire "message" est soumis :
        envoyer requete vers "messages" avec champ "texte"
        afficher reussite "Message envoyé"
```

## Vérifier une requête avant les routes

```humalis
serveur "boutique" :
    donnee commande :
        produit : texte
    route "commandes" :
        tout le monde peut lire commande
    avant chaque requete :
        si requete.entete "x-version" est "1" :
            refuser avec 426 "Mettez l'application à jour"
    avant chaque requete vers "commandes" :
        si requete.methode est "POST" et requete.entete "x-maintenance" est "oui" :
            refuser avec 503 "Maintenance en cours"
```

## Envoyer en file d'attente avec essais

```humalis
serveur "boutique" :
    emails
    donnee commande :
        email : texte
    route "commandes" :
        tout le monde peut creer commande
        quand commande est creee :
            en file d'attente avec 3 essais :
                envoyer email a commande.email avec sujet "Reçu" et texte "Merci"
```

## Interroger une IA, ou plusieurs

Le service de chaque IA se choisit dans le `.env` (`HUMALIS_IA_ADRESSE`, `HUMALIS_IA_RAPIDE_ADRESSE`…) ;
dans un essai de page, une IA simulée répond sans service ni réseau.

```humalis
serveur "commerce" :
    ia
    ia "rapide"
    connecte peut demander a ia

page "aide" :
    variable reponse = ""
    titre "Aide"
    texte reponse
    bouton "Demander"
    quand l'utilisateur clique sur "Demander" :
        demander a ia "Donne une idée de slogan" dans reponse
    bouton "Résumer"
    quand l'utilisateur clique sur "Résumer" :
        demander a ia "rapide" "Résume nos horaires en une phrase" dans reponse

test "l'aide résume" de page "aide" :
    avec une ia simulee qui repond "Ouvert du lundi au samedi."
    cliquer sur "Résumer"
    verifier que texte "Ouvert du lundi au samedi." est visible
```

## Les outils IA : une fiche, une image, classer, chercher par le sens

Une réponse rangée dans une fiche et vérifiée contre la donnée (`comme demande`), une image jointe
(`avec l'image photo`), un texte classé dans une étiquette (`classer … parmi […]`), et les fiches
les plus proches par le sens (`texte cherchable par le sens`, `les 5 plus proches de … parmi …`).
Le service de plongements se règle dans le `.env` (`HUMALIS_PLONGEMENTS_ADRESSE`…).

```humalis
serveur "atelier" :
    roles gerant
    ia
    connecte peut demander a ia
    donnee demande :
        produit : texte
        quantite : nombre entier entre 1 et 100
    donnee avis :
        texte : texte
        humeur : texte au depart "inconnue"
    donnee article :
        titre : texte
        contenu : texte cherchable par le sens
    route "demandes" :
        connecte peut lire demande
        seul gerant peut modifier demande
        seul gerant peut faire "remplir" sur demande avec message : texte :
            demander a ia "Remplis la demande : {message}" comme demande dans d
            changer demande.produit par d.produit
            changer demande.quantite par d.quantite
    route "avis" :
        connecte peut lire avis
        connecte peut creer avis
        seul gerant peut modifier avis
        quand avis est cree :
            classer avis.texte parmi ["content", "neutre", "mecontent"] dans humeur
            changer avis.humeur par humeur
    route "articles" :
        tout le monde peut lire article
        seul gerant peut modifier article

page "aide" :
    variable photo = rien
    variable reponse = ""
    calcul proches = les 5 plus proches de champ "Votre question" parmi article
    titre "Aide"
    champ "Votre question"
    pour chaque art dans proches :
        texte art.titre
    texte reponse
    bouton "Photo"
    quand l'utilisateur clique sur "Photo" :
        photo dans photo
        demander a ia "Que montre cette photo ?" avec l'image photo dans reponse
```

## Les agents sur le serveur

Un bloc `agent` déclare ses consignes, ses lectures et actions (avec `avec accord` ou
`avec accord de <role>`), la délégation (`peut confier a agent "…"`), son budget d'étapes et
d'euros, et sa mémoire par compte (`se souvient des conversations`). Les droits de la personne sont
vérifiés par le serveur à chaque appel d'outil ; le prix par jeton se règle dans le `.env`.

```humalis
serveur "boutique" :
    roles gerant
    emails
    ia
    ia "rapide"
    donnee produit :
        nom : texte
        prix : nombre
    donnee commande :
        total : nombre
        statut : texte au depart "ouverte"
    route "produits" :
        tout le monde peut lire produit
    route "commandes" :
        connecte peut lire commande
        seul gerant peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"
        seul gerant peut faire "relancer" sur commande :
            changer commande.statut par "relancee"

    agent "comptable" :
        consignes "Tu vérifies les montants des commandes."
        peut lire commande
        au plus 5 etapes

    agent "conseiller" avec ia "rapide" :
        consignes "Tu aides les clients à choisir un produit et à suivre leur commande."
        peut lire produit
        peut lire commande
        peut faire "rembourser" sur commande avec accord
        peut confier a agent "comptable"
        au plus 10 etapes
        au plus 2 euros par conversation
        se souvient des conversations

    agent "veilleur" :
        consignes "Tu surveilles les commandes en retard."
        peut lire commande
        peut faire "relancer" sur commande avec accord de gerant

    route "aide" :
        connecte peut parler a agent "conseiller"

    tous les jours a 7 h :
        demander a agent "veilleur" "Résume les commandes en retard d'hier" dans resume
        envoyer email aux admins avec sujet "Retards" et texte "{resume}"
```

## Parler à un agent depuis une page

`parler a agent "conseiller" champ "question" dans reponse` envoie le message à la route de l'agent :
la réponse arrive au fil de l'eau, la conversation continue d'un envoi à l'autre, et une demande
d'accord s'affiche d'elle-même avec « Accepter » et « Refuser » (la fiche dite par son premier champ
de texte), l'agent conclut après la décision, et les demandes en attente reviennent quand la page est
rouverte. Droits, accords et budget restent vérifiés par le serveur, y compris pour l'agent d'un autre
service. Web, bureau, Apple et Android.

```humalis
serveur "boutique" :
    ia
    donnee commande :
        total : nombre
        statut : texte au depart "ouverte"
    route "commandes" :
        connecte peut lire commande
        connecte peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"
    agent "conseiller" :
        consignes "Tu aides les clients à suivre leur commande."
        peut lire commande
        peut faire "rembourser" sur commande avec accord
        se souvient des conversations
    route "aide" :
        connecte peut parler a agent "conseiller"

page "aide" :
    variable reponse = ""
    titre "Aide"
    champ "question"
    bouton "Envoyer"
    texte reponse
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "conseiller" champ "question" dans reponse

test "le conseiller demande l'accord" de page "aide" :
    avec une ia simulee qui demande "rembourser" sur la commande 3
    avec une ia simulee qui repond "Je propose de rembourser la commande 3."
    remplir champ "question" avec "Rembourse la commande 3"
    cliquer sur "Envoyer"
    verifier que texte "Je propose de rembourser la commande 3." est visible
    cliquer sur "Accepter"
```

## Les outils MCP, dans les deux sens

`peut utiliser les outils de "meteo"` donne à un agent les outils d'un serveur MCP extérieur, dont
l'adresse se règle dans le `.env` (`HUMALIS_MCP_METEO_ADRESSE`, `HUMALIS_MCP_METEO_JETON`). Le sujet
`agent externe` ouvre un point MCP qui offre aux agents extérieurs les lectures et les actions
écrites, au nom d'un compte, avec ses droits ; un accord vient toujours de la personne. L'agent
extérieur se connecte par OAuth 2.1 (consentement de la personne dans l'application, PKCE, jeton
limité au point MCP, liste des agents autorisés sur `/oauth/autorisations`). Avec `avec accord` (ou
`avec accord de gerant`), chaque appel d'un outil du serveur extérieur attend l'accord d'une personne.

```humalis
serveur "boutique" :
    roles gerant
    ia
    donnee produit :
        nom : texte
        prix : nombre
    donnee commande par compte :
        total : nombre
        statut : texte au depart "ouverte"
    route "produits" :
        tout le monde peut lire produit
    route "commandes" :
        connecte peut lire commande
        seul gerant peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"

    agent "conseiller" :
        consignes "Tu aides les clients."
        peut lire produit
        peut utiliser les outils de "meteo"
        peut utiliser les outils de "messagerie" avec accord

    route "aide" :
        connecte peut parler a agent "conseiller"

    route "outils" :
        agent externe connecte peut lire produit
        agent externe connecte peut faire "rembourser" sur commande avec accord
```

## Modèles sur l'appareil (et repli sur le serveur)

Déclarées en haut du fichier, `ia "locale" sur l'appareil`, `sinon sur le serveur` et `avec le modele "modeles/petit.gguf"` font tourner un modèle du système (Apple Foundation Models, Android ML Kit GenAI, Chrome Prompt API) ou un modèle GGUF/ONNX téléchargé au premier lancement avec empreinte SHA-256 vérifiée (`humalis.modeles.json`). Web, bureau, Apple et Android.

```humalis
ia "locale" sur l'appareil
ia "assistant" sur l'appareil sinon sur le serveur
ia "maison" sur l'appareil avec le modele "modeles/petit.gguf"

serveur "carnet" :
    ia "assistant"
    connecte peut demander a ia
    donnee note :
        contenu : texte
    route "notes" :
        connecte peut lire note
        connecte peut modifier note

page "notes" :
    titre "Notes"
    variable notes = "Acheter du pain et du lait"
    variable resume = ""
    texte resume
    bouton "Résumer"
    quand l'utilisateur clique sur "Résumer" :
        demander a ia "locale" "Résume mes notes : {notes}" dans resume
```

## La parole : transcrire et lire à voix haute

`transcrire note dans texte_dit` reconnaît la parole d'un son sur l'appareil (Apple : SpeechAnalyzer ; Android : la reconnaissance du système sur l'appareil ; partout, whisper.cpp avec le modèle de `humalis.modeles.json`, `"pour": "transcrire"`, obligatoire sur le web et le bureau, en relais sur Apple, Android et Windows). `lire a voix haute texte_dit` lit un texte avec les voix du système. Web, bureau, Apple, Android et Windows.

```humalis
page "dictee" :
    titre "Dictée"
    variable note = rien
    variable texte_dit = ""
    texte texte_dit
    bouton "Dicter"
    bouton "Écouter"
    quand l'utilisateur clique sur "Dicter" :
        enregistrer audio dans note
        transcrire note dans texte_dit
    quand l'utilisateur clique sur "Écouter" :
        lire a voix haute texte_dit
```

Sur le serveur, la même phrase transcrit le fichier d'une fiche par le service réglé dans le `.env`
(`HUMALIS_TRANSCRIPTION_ADRESSE`, au format `/v1/audio/transcriptions` ; whisper.cpp le sert avec `whisper-server`).
Rien n'est réglé par défaut : sans adresse, la transcription est refusée avec un message clair.

```humalis
serveur "carnet" :
    donnee memo par compte :
        audio : fichier accepte audio avec maximum 25 Mo
        texte : texte au depart ""
    route "memos" :
        connecte peut lire memo
        connecte peut creer memo
        connecte peut faire "transcrire" sur memo :
            transcrire memo.audio dans dit
            changer memo.texte par dit
```

## Les agents sur l'appareil

Un agent déclaré en haut du fichier, avec une IA de l'appareil, tourne dans l'application, hors ligne. Ses outils sont
les fonctions du programme (`peut utiliser …`), dont les paramètres typés font le schéma ; elles sont dépliées dans la
page qui parle à l'agent. Web, bureau, Apple, Android et Windows.

```humalis
ia "locale" sur l'appareil

type seance :
    sport : texte
    minutes : nombre

variable seances = [] avec partagee et memorisee

fonction ajouter_seance avec sport (texte) et minutes (nombre) :
    ajouter seance avec sport sport et minutes minutes a seances

fonction seances_de_la_semaine rend liste de seance :
    rendre seances

agent "coach" avec ia "locale" :
    consignes "Tu aides à tenir un carnet d'entraînement."
    peut utiliser ajouter_seance
    peut utiliser seances_de_la_semaine
    au plus 5 etapes
    se souvient des conversations

page "coach" :
    titre "Coach"
    variable reponse = ""
    champ "message"
    bouton "Envoyer"
    texte reponse
    pour chaque s dans seances :
        texte "{s.sport} : {s.minutes} min"
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "coach" champ "message" dans reponse

test "le coach note une séance" de page "coach" :
    avec une ia simulee qui demande "ajouter_seance" avec sport "vélo" et minutes 30
    avec une ia simulee qui repond "C'est noté."
    remplir champ "message" avec "J'ai fait 30 minutes de vélo"
    cliquer sur "Envoyer"
    verifier que texte "vélo : 30 min" est visible
```

Dans l'essai, `qui demande "ajouter_seance" avec sport "vélo" et minutes 30` fait demander l'outil avec ses arguments,
qui passent par le même schéma que ceux du modèle.

## Unicité d'un champ et index composé

```humalis
serveur "boutique" :
    donnee commande :
        statut : texte
        cree_le : date
        email : texte unique
        index sur statut et cree_le
    route "commandes" :
        tout le monde peut lire commande
```

## Chiffrer un champ sensible en base

```humalis
serveur "boutique" :
    donnee client :
        nom : texte
        numero : texte en secret
    route "clients" :
        tout le monde peut creer client
        tout le monde peut lire client
```

## Capturer les erreurs, au format de son système de suivi

La pile en liste (`erreur.appels`), des calculs et des valeurs composées. Une valeur envoyée ne vient que de l'erreur, d'une
valeur écrite, de `identifiant unique` ou de `maintenant`.

```humalis
quand une erreur arrive :
    jeton secret depuis l'environnement "ERREURS_CLE" dans l'entete "X-Cle"
    calcul pile = transformer erreur.appels avec (appel donne (fiche avec fichier appel.fichier et fonction appel.fonction et ligne appel.ligne et app appel.du_projet))
    calcul exception = fiche avec type erreur.type et message erreur.message et pile pile
    calcul evenement = fiche avec id identifiant unique et date erreur.date et niveau "erreur" et exception exception
    envoyer requete vers l'environnement "ERREURS_ADRESSE" avec version = 1 et plateforme = erreur.plateforme et evenements = [evenement]

page "accueil" :
    titre "Accueil"

serveur "api" :
    donnee note :
        titre : texte
    route "notes" :
        tout le monde peut lire note
```

## Calcul scientifique : algèbre linéaire, Fourier, équations différentielles et statistiques

Les phrases du calcul scientifique tournent à l'identique sur toutes les cibles (Node et web, C natif avec Accelerate ou OpenBLAS, Apple avec Accelerate, Android, Windows et Godot) : systèmes linéaires, valeurs et vecteurs propres, décompositions LU/QR/Cholesky/SVD, transformée de Fourier, équations différentielles ordinaires (y compris `methode raide`) et statistiques avancées avec propagation des unités.

Quatre exemples complets prêts à lancer se trouvent dans `exemples/calcul/` : [algebre-lineaire.humalis](../exemples/calcul/algebre-lineaire.humalis), [analyse-spectrale.humalis](../exemples/calcul/analyse-spectrale.humalis), [simulation-ressort.humalis](../exemples/calcul/simulation-ressort.humalis) et [analyse-statistique.humalis](../exemples/calcul/analyse-statistique.humalis).

```humalis
fonction ressort avec t (nombre) et y (liste de nombres) rend liste de nombres :
    rendre [element 2 de y, -4 * element 1 de y - 0,5 * element 2 de y]

programme :
    variable m = matrice [[3, 2], [1, 4]]
    variable sol = resoudre systeme m et [7, 9]
    variable sym = matrice [[4, 1], [1, 3]]
    variable vp = valeurs propres de sym
    variable propre = vecteurs propres de sym
    variable lu = decomposition lu de m
    variable qr = decomposition qr de sym
    variable chol = decomposition cholesky de sym
    variable svd = decomposition svd de matrice [[3, 2, 2], [2, 3, -2]]

    variable signal = [1, 0, -1, 0, 1, 0, -1, 0]
    variable amp = spectre de signal
    variable tf = transformee de fourier de signal
    variable retour = transformee inverse de fourier de tf

    variable traj = resoudre equation differentielle ressort depuis [1, 0] de 0 a 2 avec pas 1
    variable raide = resoudre equation differentielle (t et y donne [-100 * element 1 de y]) depuis [1] de 0 a 1 avec pas 0,5 methode raide

    variable xs = [1, 2, 3, 4]
    variable ys = [2,1, 3,9, 6,2, 8,0]
    variable v = variance de xs
    variable s = ecart type echantillon de xs
    variable q = quantile 0,5 de xs
    variable cov = covariance de xs et ys
    variable corr = correlation de xs et ys
    variable reg = regression lineaire de xs et ys
    variable test = test de student de [10, 11, 10,5] et [14, 15, 14,5]

    afficher "x={joindre sol avec ", "} ; chol={element 1, 1 de chol} ; pente={reg.pente} ; p={test.p}"
```

## Optimisation (HiGHS et OR-Tools)

`optimiser :` modélise un problème linéaire ou en nombres entiers (HiGHS, licence MIT) et bascule automatiquement sur OR-Tools CP-SAT (licence Apache 2.0) dès qu'une contrainte combinatoire (`tous differents`, `si … alors`, `au moins / au plus / exactement … parmi`) est écrite. `planifier tournees :` résout les tournées de véhicules (capacités, fenêtres horaires, durée de service), `planifier emploi du temps :` ordonnance des tâches sur ressources sans chevauchement, et `affecter … a … :` répartit des sources sur des cibles. Disponible en programme Node/C, sur le web et le bureau (HiGHS en Web Worker), sur le serveur (`worker_threads`, file bornée, droits de route), sur Apple (XCFramework), Android (NDK/JNI) et Windows (enveloppe C par P/Invoke).

Voir l'exemple complet « La Boulangerie-Livraison » dans [exemples/optimisation/](../exemples/optimisation/LISEZMOI.md) ([boulangerie-production.humalis](../exemples/optimisation/boulangerie-production.humalis), [boulangerie-tournees.humalis](../exemples/optimisation/boulangerie-tournees.humalis), [boulangerie-atelier.humalis](../exemples/optimisation/boulangerie-atelier.humalis), [boulangerie.humalis](../exemples/optimisation/boulangerie.humalis)), ainsi que [production.humalis](../exemples/optimisation/production.humalis), [tournees.humalis](../exemples/optimisation/tournees.humalis) et [atelier.humalis](../exemples/optimisation/atelier.humalis).

```humalis
type client :
    nom : texte
    colis : nombre entier
    ouverture : nombre entier
    fermeture : nombre entier

type operation :
    nom : texte
    duree : nombre entier
    poste : texte

programme :
    variable plan = optimiser :
        choisir chaises (nombre entier entre 0 et 100)
        choisir tables (nombre entier entre 0 et 100)
        maximiser 30 * chaises + 50 * tables
        contrainte chaises + 2 * tables est inferieur ou egal a 120
        contrainte 2 * chaises + tables est inferieur ou egal a 100
        en au plus 5 secondes
    variable logique = optimiser :
        choisir alice (booleen)
        choisir bruno (booleen)
        choisir claire (booleen)
        contrainte au moins 2 parmi [alice, bruno, claire]
        contrainte si alice alors non bruno
        en au plus 5 secondes
    variable clients = [client avec nom "Boulangerie" et colis 12 et ouverture 0 et fermeture 120, client avec nom "Épicerie" et colis 8 et ouverture 60 et fermeture 240]
    variable trajets = matrice [[0, 5, 8], [5, 0, 4], [8, 4, 0]]
    variable tour = planifier tournees :
        depot 1
        arrets clients
        vehicules 2 avec capacite 25
        distances trajets
        demande colis
        fenetres de ouverture a fermeture
        duree de service 10
        en au plus 5 secondes
    variable ops = [operation avec nom "Découpe" et duree 30 et poste "scie", operation avec nom "Assemblage" et duree 45 et poste "etabli"]
    variable edt = planifier emploi du temps :
        taches ops avec duree duree et ressource poste
        horizon 120
        ordre "Découpe" avant "Assemblage"
        minimiser duree totale
        en au plus 5 secondes
    variable equipe = ["Awa", "Léo"]
    variable creneaux = ["Matin", "Soir"]
    variable couts = matrice [[2, 5], [4, 1]]
    variable aff = affecter equipe a creneaux :
        cout couts
        chaque element de equipe recoit exactement 1
        chaque element de creneaux recoit exactement 1
        minimiser cout total
        en au plus 5 secondes
    variable fichier = resoudre fichier modele "modeles/production.mps" en au plus 10 secondes
    afficher "{plan.statut} ; {logique.statut} ; {tour.statut} ; {edt.statut} ; {aff.statut} ; {fichier.statut}"
```

## La vision par ordinateur

Les phrases de la vision s'appuient sur OpenCV 5.1.0 (WebAssembly pour le web, le bureau, le serveur et Node ; enveloppe C native pour `--cible programme --natif` et `ros2` ; distributions officielles pour Apple, Android et Windows) : niveaux de gris, redimensionnement, flou, bords, taches de couleur, segments de droite, codes QR, marqueurs ArUco/AprilTag, étalonnage de caméra, détection d'objets ONNX vérifiée par empreinte, flux optique moyen, lecture de pixel et enregistrement sûr.

```humalis
programme :
    lire les octets du fichier "scene.png" dans img
    variable gris = niveaux de gris de img
    variable petite = gris redimensionnee a 320 par 240
    variable douce = flou de petite de 5 pixels
    variable contours = bords de douce
    variable p = pixel de img a 10, 20
    variable taches = taches de couleur rouge dans img
    variable cible = la plus grande de taches
    variable segs = lignes dans contours
    variable qrs = codes qr dans img
    afficher "{petite.largeur}x{petite.hauteur} p={p.rouge} surface={cible.surface} lignes={nombre de segs} qr={nombre de qrs}"
    enregistrer contours dans "contours.png"
```

Sur un robot ROS 2, le même vocabulaire suit directement une tache de couleur reçue sur un sujet `Image` :

<!-- fichier "suiveur.humalis" -->
```humalis
noeud "suiveur" :
    variable cmd (Twist)
    recevoir img (Image) sur "/camera/image_raw" :
        variable taches = taches de couleur "#d03030" a 20 pres dans img
        si taches n'est pas vide :
            variable cible = la plus grande de taches
            variable erreur = (cible.centre.x - img.largeur / 2) / img.largeur
            changer cmd.lineaire.x par 0,2 metres par seconde
            changer cmd.angulaire.z par -erreur * 1,5 radians par seconde
            publier cmd sur "/cmd_vel"
```

Étalonnage de caméra sur un damier, marqueurs ArUco/AprilTag (avec pose 3D), détection d'objets ONNX vérifiée par empreinte (`humalis.modeles.json`) et flux optique moyen :

<!-- fichier "vision-avancee.humalis" -->
```humalis
programme :
    lire les octets du fichier "damier1.png" dans d1
    lire les octets du fichier "damier2.png" dans d2
    variable photos = [d1, d2]
    etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 millimetres dans etalonnage
    variable cam_json = en json de etalonnage
    ecrire cam_json dans le fichier "camera.json"

    lire les octets du fichier "vue1.png" dans img1
    lire les octets du fichier "vue2.png" dans img2
    variable tags = marqueurs dans img1
    variable objs = objets dans img1 avec le modele "modeles/yolo.onnx"
    variable flux = mouvement entre img1 et img2
    afficher "tags={nombre de tags} objs={nombre de objs} flux=({flux.x},{flux.y}) fx={etalonnage.fx}"
```

## Une conversation qui suit sa fin

`defilement interne depuis le bas` ouvre la zone sur le dernier message et suit ce qui s'ajoute, même
une réponse qui grandit. La personne remonte : rien ne bouge plus. Elle revient en bas : le fil repart.

```humalis
page "conversation" :
    variable messages = ["Bonjour", "Bonjour, que puis-je faire ?"]
    titre "Conversation"
    colonne avec hauteur ecran :
        colonne avec defilement interne depuis le bas :
            pour chaque m dans messages :
                texte m
        formulaire "envoi" :
            champ "Message" avec obligatoire
            bouton "Envoyer"
    quand le formulaire "envoi" est soumis :
        ajouter champ "Message" a messages
```

Avec un nom, la zone dit si la personne est remontée, et l'y ramène.

```humalis
page "conversation" :
    variable messages = ["Bonjour", "Bonjour, que puis-je faire ?"]
    titre "Conversation"
    colonne "fil" avec defilement interne depuis le bas :
        pour chaque m dans messages :
            texte m
    si "fil" est remonte :
        bouton "Revenir en bas"
        quand l'utilisateur clique sur "Revenir en bas" :
            aller en bas de "fil"
```

## Une conversation à voix haute avec une IA

La route se déclare avec `parler en direct` ; un geste ouvre la conversation, et la variable la suit :
`etat`, `entendu`, `dit`, `niveau`, `duree` (en secondes) et `fin`. Le micro n'est demandé qu'à ce moment, et quitter la page
termine la conversation. Un son lancé par `jouer le son` se suit aussi, avec `si un son joue :`.

```humalis
source "api" :
    adresse "https://api.exemple.org"
    session astratra
    route "assistant/direct" :
        parler en direct

page "assistant" :
    variable appel = rien
    variable numero = "c1"
    titre "Assistant"
    bouton "En direct"
    quand l'utilisateur clique sur "En direct" :
        parler en direct avec "assistant/direct" de la source "api" dans appel avec conversation = numero
    si appel n'est pas rien :
        texte "{appel.etat} : {appel.dit}"
        si appel.fin est "silence" :
            texte "Tu ne disais plus rien : j'ai raccroché."
    bouton "Chut"
    quand l'utilisateur clique sur "Chut" :
        couper la parole
    bouton "Raccrocher"
    quand l'utilisateur clique sur "Raccrocher" :
        raccrocher
    si un son joue :
        bouton "Silence"
        quand l'utilisateur clique sur "Silence" :
            arreter le son
```

## Une réponse d'IA mise en forme

`avec mise en forme` lit le gras, l'italique, le code, les listes, les titres et les liens écrits dans une
valeur, même pendant que la réponse s'écrit. Le HTML s'affiche comme du texte, un lien ne s'ouvre qu'en
`https`, `mailto` ou `tel`, et les images sont ignorées.

```humalis
page "reponse" :
    variable reponse = "Voici **deux** points :{saut de ligne}{saut de ligne}- lire{saut de ligne}- écrire"
    titre "Réponse"
    texte reponse avec mise en forme
```

## Calcul symbolique exact

`symbole`, `lire formule`, `derivee de`, `derivee d'ordre n`, `gradient de`, `developper`, `simplifier`, `factoriser`, `substituer … par … dans …`, `evaluer … avec …`, `valeur numerique de`, `est equivalente a`, `resoudre equation`, `resoudre equations`, `primitive de`, `integrale de`, `serie de`, `limite de`, `en latex de` et `en fonction de` exécutent le même moteur **SymEngine 0.15.0** (`boostmp`, MIT, sans LGPL) et sa couche C++ MIT en programme Node/C, sur le web et le bureau (Web Worker), sur le serveur (`worker_threads`, file bornée), sur Apple (`XCFramework`), Android (NDK/JNI) et Windows (P/Invoke).

Voir l'exemple complet « Étude de fonction et mécanique » dans [exemples/symbolique/](../exemples/symbolique/LISEZMOI.md) ([etude-fonction.humalis](../exemples/symbolique/etude-fonction.humalis), [mecanique.humalis](../exemples/symbolique/mecanique.humalis)), ainsi que [derivees.humalis](../exemples/symbolique/derivees.humalis) et [analyse.humalis](../exemples/symbolique/analyse.humalis).

```humalis
programme :
    symbole x, y
    variable f = (1 / 3) * puissance de x par 3 - 3 * x + 1
    variable df = derivee de f par rapport a x
    variable q = factoriser (puissance de x par 2 - 5 * x + 6)
    variable s = simplifier (puissance de (sinus de x) par 2 + puissance de (cosinus de x) par 2)
    variable r = resoudre equation (puissance de x par 2 - 5 * x + 6) est egal a 0 pour x
    variable sys = resoudre equations [x + y est egal a 5, 2 * x - y est egal a 1] pour [x, y]
    variable prim = primitive de (3 * puissance de x par 2 + cosinus de x) par rapport a x
    variable aire = integrale de (3 * puissance de x par 2 + cosinus de x) par rapport a x de 0 a pi
    variable dl = serie de (sinus de x) par rapport a x autour de 0 a l'ordre 5
    variable lim = limite de (sinus de x / x) quand x tend vers 0
    afficher "{df} ; {q} ; {s} ; {joindre r avec ", "} ; x={valeur de "x" dans sys} ; {prim} ; {aire} ; {dl} ; {lim} ; {en latex de f}"
```

## Plusieurs cas à la suite

```humalis
page "commande" :
    variable etat = "partie"
    variable adresse = "12 rue des Lilas"
    titre "Ta commande"
    si etat est egal a "prete" :
        texte "Elle attend le livreur."
    sinon si etat est egal a "partie" et adresse ne contient pas "Lilas" :
        texte "Elle est en route."
    sinon si etat ne commence pas par "p" :
        texte "Elle est arrivée."
    sinon :
        texte "Elle se prépare."
```

## Un composant qui reçoit son icône

```humalis
composant "Raccourci" :
    parametre dessin
    parametre nom
    icone dessin
    bouton icone dessin avec nom "Ouvrir"
    quand l'utilisateur clique sur "Ouvrir" :
        afficher nom

page "bureau" :
    variable nuit = faux
    titre "Bureau"
    Raccourci avec dessin "maison" et nom "Accueil"
    Raccourci avec dessin ("lune" si nuit sinon "soleil") et nom "Thème"
```

## Une police, un fichier par graisse

```humalis
theme :
    police titres "Atelier" graisse 500 depuis "./polices/atelier-500.ttf"
    police texte "Atelier" depuis "./polices/atelier-400.ttf"
    police "Atelier" graisse 600 depuis "./polices/atelier-600.ttf"

style :
    .prix { font-weight: 600; }

page "menu" :
    titre "Le menu"
    texte "12 €" avec style "prix"
```

## Un bloc qui se clique, avec son propre bouton

```humalis
page "planetes" :
    variable vu = ""
    titre "Planètes"
    pour chaque p dans ["Lune", "Mars"] :
        ligne avec nom "Ouvrir {p}" et cliquable :
            texte p
            bouton icone "corbeille" avec nom "Supprimer {p}"
            quand l'utilisateur clique sur "Supprimer {p}" :
                changer vu par "Supprimé : {p}"
        quand l'utilisateur clique sur "Ouvrir {p}" :
            changer vu par "Ouvert : {p}"
    texte vu
```

## Un interrupteur

```humalis
page "reglages" :
    titre "Réglages"
    case a cocher "Notifications" avec interrupteur
    si champ "Notifications" est vrai :
        texte "Tu recevras un message par jour."
```

## Continuer avec Google, pour une API qui a ses propres règles

Dans une application Mac ou Windows : la page de Google s'ouvre dans le navigateur, puis l'API échange le code et
ouvre la session. L'application ne reçoit aucun jeton de Google. Le fichier : `exemples/accord-google.humalis`.

```humalis
source "api" :
    adresse "https://api.exemple.org"
    session astratra
    donnee note :
        id : texte
        titre : texte
    route "notes" :
        lire une liste de note

source "entrees" :
    adresse "https://api.exemple.org"
    donnee externes :
        googleClientId : texte
    route "auth/externes" :
        lire externes
    donnee ouverture :
        code : texte
        preuve : texte
        retour : texte
        resterConnecte : booleen
        token : texte
        refreshToken : texte
    route "auth/google/echange" :
        creer ouverture

page "connexion" :
    variable externes = rien
    variable accord = rien
    variable reponse = rien
    quand la page se charge :
        envoyer requete vers "auth/externes" de la source "entrees" dans externes
    titre "Connexion"
    texte "La page de Google s’ouvre dans ton navigateur."
    case a cocher "Rester connecté"
    bouton "Continuer avec Google" avec desactive si externes est rien
    quand l'utilisateur clique sur "Continuer avec Google" :
        si externes est different de rien :
            essayer :
                demander un accord a google avec identifiant externes.googleClientId dans accord
                envoyer requete vers "auth/google/echange" de la source "entrees" avec code = accord.code et preuve = accord.preuve et retour = accord.retour et resterConnecte = champ "Rester connecté" dans reponse
                ouvrir la session avec reponse
                rediriger vers "notes"
            si erreur :
                afficher erreur "Connexion refusée : {raison}"

page "notes" reservee a connecte sinon vers "connexion" :
    variable notes = []
    titre "Notes"
    quand la page se charge :
        envoyer requete vers "notes" de la source "api" dans notes
    pour chaque n dans notes :
        texte n.titre
```

## Vider une liste d'une API, après une question

```humalis
source "atelier" :
    adresse "https://api.exemple.org"
    donnee souvenir :
        id : nombre
        texte : texte
    route "souvenirs" :
        lire une liste de souvenir
        supprimer tout
    route "souvenirs/:id" :
        supprimer souvenir

page "souvenirs" :
    titre "Souvenirs"
    variable liste = []
    quand la page se charge :
        envoyer requete vers "souvenirs" de la source "atelier" dans liste
    pour chaque s dans liste :
        texte s.texte
    bouton "Tout effacer"
    quand l'utilisateur clique sur "Tout effacer" :
        confirmer "Effacer tous les souvenirs ?" avec oui "Effacer" et non "Garder" :
            supprimer tout dans "souvenirs" de la source "atelier"
            changer liste par []
```

## Des phrases qui tutoient

```humalis
site :
    nom "Le Comptoir"
    ton familier

page "accueil" :
    titre "Bienvenue"
```

## Dire que le serveur ne répond plus

Pages gardées sur l'appareil : hors ligne, chaque page montre ce qu'elle a déjà lu, et le programme le dit à sa façon.

```humalis
source "atelier" :
    adresse "https://api.exemple.fr"
    session astratra

pages gardees sur l'appareil

page "accueil" :
    titre "Accueil"
    si hors ligne :
        si derniere lecture est rien :
            texte "Hors ligne"
        sinon :
            texte "Hors ligne · dernière lecture à {heure de derniere lecture}"
```

`relire apres` : une page revue avant la fin de la durée ne demande rien au serveur. `relire la page` force.

```humalis
source "atelier" :
    adresse "https://api.exemple.fr"
    session astratra

pages gardees sur l'appareil :
    relire apres 1 minute

page "accueil" :
    titre "Accueil"
    variable avis = []
    quand la page se charge :
        envoyer requete vers "avis" de la source "atelier" dans avis
    bouton "Actualiser"
    quand l'utilisateur clique sur "Actualiser" :
        relire la page
    pour chaque a_lire dans avis :
        texte a_lire.titre
```
