**Français** · [English](guide.en.md)

# Le guide de Humalis

Ce guide explique tout le langage, du premier titre jusqu'au serveur, aux jeux,
aux cartes électroniques et aux robots. Chaque exemple est vérifié par le
compilateur à chaque changement de Humalis : s'il est écrit ici, il marche.

Il se lit dans l'ordre, mais chaque partie tient seule : va directement à ce
qui t'intéresse.

## Sommaire

1. [Installer et créer un projet](#1-installer-et-créer-un-projet)
2. [Les règles d'écriture](#2-les-règles-décriture)
3. [Les pages](#3-les-pages)
4. [Les éléments](#4-les-éléments)
5. [Les styles](#5-les-styles)
6. [La mise en page](#6-la-mise-en-page)
7. [Les éléments d'écran](#7-les-éléments-décran)
8. [Images, sons et mouvement](#8-images-sons-et-mouvement)
9. [Les variables et les calculs](#9-les-variables-et-les-calculs)
10. [Les fiches, le texte, l'argent et les dates](#10-les-fiches-le-texte-largent-et-les-dates)
11. [Les conditions](#11-les-conditions)
12. [Les listes et les boucles](#12-les-listes-et-les-boucles)
13. [Les fonctions](#13-les-fonctions)
14. [Les événements](#14-les-événements)
15. [Les actions](#15-les-actions)
16. [Les messages, les fenêtres et les questions](#16-les-messages-les-fenêtres-et-les-questions)
17. [Les interactions](#17-les-interactions)
18. [Les formulaires](#18-les-formulaires)
19. [Partager et garder des valeurs](#19-partager-et-garder-des-valeurs)
20. [La navigation](#20-la-navigation)
21. [Le serveur](#21-le-serveur)
22. [Relier les pages au serveur](#22-relier-les-pages-au-serveur)
23. [Utiliser une API qui existe déjà](#23-utiliser-une-api-qui-existe-déjà)
24. [Les données d'un fichier](#24-les-données-dun-fichier)
25. [Choisir et envoyer un fichier](#25-choisir-et-envoyer-un-fichier)
26. [Les graphiques](#26-les-graphiques)
27. [Les cartes](#27-les-cartes)
28. [Plusieurs langues](#28-plusieurs-langues)
29. [Publier un site](#29-publier-un-site)
30. [Les composants et les projets en plusieurs fichiers](#30-les-composants-et-les-projets-en-plusieurs-fichiers)
31. [Tester en Humalis](#31-tester-en-humalis)
32. [Les commandes](#32-les-commandes)
33. [Ce que chaque cible sait faire](#33-ce-que-chaque-cible-sait-faire)
34. [Capturer les erreurs de l’application](#34-capturer-les-erreurs-de-lapplication)
35. [Enregistrer et recadrer des médias](#35-enregistrer-et-recadrer-des-médias)
36. [Déboguer](#36-déboguer)
37. [Mettre en production](#37-mettre-en-production)
38. [Le micrologiciel d'une carte](#38-le-micrologiciel-dune-carte)
39. [Les bus et les pilotes](#39-les-bus-et-les-pilotes)
40. [Une carte connectée](#40-une-carte-connectée)
41. [Les robots : ROS 2](#41-les-robots--ros-2)
42. [Les jeux dans Godot](#42-les-jeux-dans-godot)
43. [La vision par ordinateur](#43-la-vision-par-ordinateur)
44. [Les scènes 3D dans Unreal Engine 5](#44-les-scènes-3d-dans-unreal-engine-5)

---

## 1. Installer et créer un projet

Il faut [Node.js](https://nodejs.org) 24 ou plus récent.

```sh
npm install -g humalis
humalis nouveau mon-projet
cd mon-projet
humalis developper
```

`humalis nouveau` crée un dossier avec un premier fichier, `mon-projet.humalis`.
`humalis developper` ouvre le site dans le navigateur et le recompile à chaque
enregistrement : écris, enregistre, regarde.

### Lancer un fichier tout de suite : la machine

Pour essayer un fichier sans créer de projet, sans `npm install` et sans construction :

```sh
humalis lancer mon-fichier.humalis
```

La machine Humalis compile le fichier en mémoire, l'ouvre à l'adresse `http://localhost:5173`
(`--port` en choisit une autre, `--ouvrir` ouvre le navigateur) et **n'écrit rien sur le
disque**. À chaque enregistrement, la page change en moins d'une seconde, et garde la valeur de ses
variables tant que leur déclaration n'a pas changé. Une faute s'affiche par-dessus la page, avec son
fichier, sa ligne et le code en cause ; la dernière version qui marchait reste vivante jusqu'à ce que
tu corriges.

Les blocs `serveur` tournent eux aussi, en mémoire : données, routes, droits, rôles, règles de champ,
actions, résumés, données de départ, temps réel, tâches planifiées, comptes et session. La machine
crée au démarrage un compte d'essai `admin@machine.humalis` et un compte par rôle
(`gerant@machine.humalis`…) ; leur mot de passe, tiré au hasard à chaque lancement, est dit dans le
terminal. Dans un [projet en services](#plusieurs-services), chaque route est servie par le service
qui la déclare, et la connexion au service des comptes vaut pour l'ensemble du projet. Quand tu
modifies le programme, chaque service garde ses données et les sessions restent ouvertes. Tout est
perdu à l'arrêt.

Le panneau `http://localhost:5173/__machine` montre les comptes d'essai (et en crée), la boîte
d'envoi, les données en mémoire, et ce qui se lance à la main.

**Ce que la machine ne fait pas pour de vrai.** Elle ne l'imite jamais en silence : la commande le
dit au démarrage, pour ce que *ton* fichier emploie.

| Dans ton fichier | Ce que fait la machine |
|---|---|
| e-mails (`envoyer email`, `inviter`, mot de passe oublié) | aucun e-mail ne part : il est gardé dans la boîte du panneau, avec son lien |
| notifications et activités en direct | aucune n'est poussée : gardées dans la boîte |
| paiement (`payer`, `quand … est payee`) | la route répond 501 ; le panneau marque une fiche « payée » à la main et lance ce que le programme fait ensuite |
| bons et documents PDF, carte de fidélité, IA | la route répond 501 |
| connexion Google ou Apple | « pas réglée », comme un serveur sans identifiants |
| sources à jeton secret (passerelles) | 501 : les secrets restent dans le vrai serveur |
| appels et messages entre services (`envoyer requete vers … du serveur …`, `faire … sur … du serveur …`, `signaler`) | annoncés au démarrage avec leur fichier et leur ligne. Leur exécution est refusée |
| composants externes (`utiliser composant …`) | refusés avec leur ligne : la machine ne lance que du Humalis, sans npm. Utilise `humalis developper` |

La machine n'écoute que `localhost`. Pour un vrai projet (npm, base de données, publication), la
suite reste `humalis developper` puis `humalis compile`.

Pour un jeu 3d, `humalis editer jeu.humalis` lance la même machine avec, en plus, l'éditeur de scène sur
`http://localhost:5174/__editeur` : voir [le décor préparé dans l'éditeur de
scène](#les-jeux--le-décor-préparé-dans-léditeur-de-scène).

La même machine tourne dans un navigateur : `dist/navigateur.js` exporte `Machine` et
`brancherApercu`, qui montrent l'application dans une iframe grâce à un Service Worker
(`SERVICE_WORKER_JS`, à servir à la racine du site). C'est ce que le bac à sable du site utilisera.

Quand le site te plaît, compile-le vers la cible voulue :

```sh
humalis compile mon-projet.humalis --cible web --sortie mon-projet-web
```

Les cibles sont `web` (avec `--statique` : un site en HTML, CSS et JavaScript, sans construction),
`apple`, `android`, `windows`, `linux`, `serveur`, `programme` (un programme en ligne de commande, voir
[la partie 32](#un-programme-en-ligne-de-commande) ; avec `--natif`, en code machine ; avec `--wasm`, en
WebAssembly), `carte`, `ros2` et `godot` (un jeu en projet Godot 4.6, voir [la partie 42](#42-les-jeux-dans-godot)). Le [README](../README.md) explique comment lancer chaque projet produit.

---

## 2. Les règles d'écriture

### Un bloc, quatre espaces

Une ligne qui finit par `:` ouvre un bloc. Tout ce qui est dans le bloc est
décalé de **4 espaces** de plus. Jamais de tabulation.

```humalis
page "accueil" :
    titre "Bienvenue"
    section "Nos horaires" :
        texte "Du lundi au samedi"
```

### Les guillemets

Un texte qui s'affiche s'écrit entre guillemets : `titre "Bienvenue"`. Sans
guillemets, c'est un nom de variable : `texte prenom` affiche ce que contient
la variable `prenom`.

Pour mettre un guillemet dans un texte, écris `\"` :

```humalis
page "citation" :
    titre "Une citation"
    texte "Elle a dit \"bonjour\" en entrant."
```

### Les accents sont permis, jamais obligatoires

`si age est supérieur ou égal à 18` et `si age est superieur ou egal a 18` se
lisent pareil. Écris comme tu veux.

### Les petits mots

`le`, `la`, `les`, `un`, `une`, `des`, `de`, `du`, `à`, `au`, `aux`, `l'`,
`d'`… rendent la phrase naturelle. Humalis les ignore là où ils ne changent
rien : `quand l'utilisateur clique` et `quand utilisateur clique` sont
pareils. Ils ne peuvent donc pas nommer une variable.

### Les commentaires

Un `#` en dehors des guillemets commence un commentaire, jusqu'à la fin de la
ligne. Il est fait pour les humains ; Humalis l'ignore.

```humalis
# La page d'accueil du site
page "accueil" :
    titre "Article #1"    # le # entre guillemets reste du texte
```

### Les noms

Un nom de variable s'écrit en minuscules, avec `_` entre les mots :
`nombre_articles`. Les mots du langage (`si`, `page`, `quand`…) ne peuvent pas
servir de nom.

---

## 3. Les pages

Une page est un écran. Tout s'écrit à l'intérieur d'une page.

```humalis
page "accueil" :
    titre "Bienvenue sur mon site"
    lien "Nous contacter" vers "contact"

page "contact" :
    titre "Nous contacter"
    texte "Écris-nous, nous répondons en un jour."
```

La première page du fichier est la page d'accueil. Le nom d'une page sert aux
liens (`vers "contact"`) et à son adresse (`/contact`). Chaque page a un
titre principal : c'est lui qui donne son nom à l'onglet du navigateur.

La [navigation](#20-la-navigation) explique les adresses choisies, les pages
réservées, les sous-pages et la page « introuvable ».

---

## 4. Les éléments

Un élément est ce qu'on voit dans une page. On écrit son nom, puis son contenu
entre guillemets.

### Titre, sous-titre et texte

```humalis
page "carte" :
    titre "La carte"
    soustitre "Les entrées"
    texte "Soupe du jour, salade de saison."
    soustitre "Les desserts" avec niveau 3
    texte "Tarte aux pommes, glace vanille."
```

`soustitre` ouvre une partie de la page (niveau 2 par défaut, jusqu'à 6). Garde
l'ordre des niveaux, sans en sauter : les lecteurs d'écran s'en servent pour
parcourir la page.

Dans un bloc placé sous un sous-titre, un `soustitre` descend d'un niveau tout
seul : la carte d'une section devient un niveau 3. Dans une `section`, le premier
sous-titre est le titre de la section, même rangé dans son propre bloc ; tous les
autres sous-titres de la section descendent d'un niveau. `avec niveau` reste
possible pour choisir soi-même.

```humalis
page "accueil" :
    titre "Accueil"
    section :
        soustitre "Nos pages"
        grille :
            bloc :
                soustitre "Exemples"
                texte "Six applications à essayer."
```

Dans un `titre`, un `soustitre` ou un `texte`, `{accent "…"}` met quelques mots
en valeur avec la couleur de marque. Le texte reste lisible normalement par les
lecteurs d'écran et dans le titre de l'onglet.

```humalis
page "offre" :
    titre "Une offre {accent "simple"}"
    texte "Prix : {accent "gratuit"} pour toujours"
```

`{a la ligne}` passe à la ligne dans un texte. `{saut de ligne}` fait la même
chose. Le nom d'une page, d'une scène ou d'un serveur, lui, tient sur une seule ligne.
`\n` n'a pas de sens particulier ici : ce sont deux caractères, et `humalis verifier` le signale.

```humalis
page "horaires" :
    titre "Horaires"
    texte "Du lundi au vendredi : 9 h à 18 h{a la ligne}Le samedi : 10 h à 13 h"
```

### Listes

`liste :` crée des puces ; `liste numerotee :` numérote chaque élément. Chaque instruction du bloc devient une entrée.

```humalis
page "guide" :
    liste :
        texte "Installer Node.js"
        texte "Créer le projet"
    liste numerotee :
        texte "Écrire le fichier"
        texte "Compiler"
```

### Code dans une phrase

Dans un texte, un morceau de code s'écrit entre accents graves, comme dans
toutes les documentations : il s'affiche à chasse fixe, tel quel, guillemets et
accolades compris. `{code "…"}` fait la même chose.

```humalis
page "guide" :
    texte "Écris `titre` pour donner un titre."
    texte "Un texte : `texte "Bonjour {prenom}"`."
```

### Bloc de code

`code langage :` recopie les lignes indentées sans les interpréter ; le langage est facultatif.

```humalis
page "guide" :
    code humalis :
        page "accueil" :
            titre "Bienvenue"
```

`avec animation frappe` écrit le code lettre par lettre, avec un curseur ;
`avec animation frappe au defilement` attend que le bloc arrive à l'écran. Le
vrai code reste en place pendant la frappe (lecteurs d'écran, bouton Copier), et
il s'affiche tout de suite si la personne a demandé de réduire les animations.
Sur le téléphone, le code s'affiche entier.

```humalis
page "accueil" :
    code humalis avec animation frappe :
        page "boutique" :
            titre "Nos produits"
            bouton "Commander"
```

### Tableau

Un tableau a une légende, des colonnes et des rangées de même largeur. Une traduction peut suivre chaque cellule.

```humalis
langues :
    francais
    anglais

page "guide" :
    tableau "Les commandes" en anglais "Commands" :
        colonnes "Commande", "Rôle" en anglais "Role"
        rangee "humalis compile", "produit le projet" en anglais "builds the project"
```

### Image

```humalis
page "profil" :
    titre "Mon profil"
    image "photo.png" avec description "Photo de profil"
```

Chaque image a une `description` : c'est ce que lit un lecteur d'écran, et ce
qui s'affiche si l'image ne charge pas. Une image purement décorative s'écrit
`avec decoratif`.

### Bouton et lien

```humalis
page "accueil" :
    titre "Accueil"
    bouton "Commencer"
    lien "En savoir plus" vers "a_propos"

page "a_propos" :
    titre "À propos"
```

Un lien mène à une page (`vers "a_propos"`) ou à une adresse web
(`vers "https://exemple.fr"`). Une adresse qui commence par `/` et finit par
une extension de fichier (`vers "/images/logo.svg"`, `vers "/presse.pdf"`) mène
à ce fichier du site : elle est gardée telle quelle. Dans une application
(iPhone, Android, Windows), le site n'est pas dans l'application : le lien ouvre
le fichier en ligne, à l'adresse du site (bloc `site :`, ligne `adresse`) ; sans
elle, le compilateur prévient. Un bouton déclenche une action (voir les
[événements](#14-les-événements)).

Un bouton peut aussi mener à une page, comme un lien, avec les mêmes
paramètres : c'est un vrai bouton, qui fait `rediriger vers` quand on clique.
Dans un formulaire, il mène à la page au lieu d'envoyer le formulaire. Il n'a
pas alors d'autre événement de clic.

```humalis
page "accueil" :
    titre "Accueil"
    bouton "Reprendre" vers "lecteur"
    bouton "Tome 3" vers "tome" avec id 3

page "lecteur" :
    titre "Lecteur"

page "tome" avec parametre id :
    titre "Tome {id}"
```

Vers une adresse `https://`, le bouton ouvre le site : dans un nouvel onglet
sur le web, dans le navigateur de l'appareil sur les applications. Les `{…}` de
l'adresse lisent les variables de la page. Un bouton n'ouvre que `https://` :
un courriel, un téléphone ou une adresse `http://` passent par un lien.

```humalis
page "fiche" :
    variable serie = "Frieren"
    titre "Frieren"
    bouton "Acheter le tome 1" vers "https://exemple.fr/frieren/tome-1"
    bouton "Chercher ailleurs" vers "https://exemple.fr/recherche?q={serie}"
```

Sans guillemets, `vers` lit l'adresse dans une variable ou dans le champ d'une
fiche :

```humalis
page "accueil" :
    variable site = "https://exemple.fr"
    variable reglage = fiche avec aide "contact" et boutique "https://exemple.fr/boutique"
    titre "Accueil"
    lien "Notre site" vers site
    lien "Besoin d'aide ?" vers reglage.aide
    lien "La boutique" vers reglage.boutique avec nouvel onglet

page "contact" :
    titre "Contact"
```

L'adresse est lue au moment d'afficher : si la variable change, le lien suit.
Une adresse qui commence par `https://`, `http://`, `mailto:` ou `tel:` sort du
site ; une autre (`"contact"`) est une adresse du site. Une adresse d'un autre
genre, comme `javascript:`, est écartée : le texte reste, sans lien. La variable
doit contenir un texte.

Un bouton peut ne montrer qu'une icône : `bouton icone "fermer"`. Il lui faut
alors un `nom`. C'est ce que lit un lecteur d'écran, et c'est lui que vise
l'événement. L'icône peut changer selon une condition, sans remplacer le bouton :
`bouton icone ("pause" si lecture sinon "lecture_media") avec nom "Lecture"`
(voir [la valeur au choix](#la-valeur-au-choix)).

```humalis
page "agenda" :
    variable ouvert = vrai
    titre "Agenda"
    bouton icone "fermer" avec nom "Fermer l'agenda"
    quand l'utilisateur clique sur "Fermer l'agenda" :
        changer ouvert par faux
```

Un composant peut recevoir une icône : son appel la donne par son nom, ou par un choix.

```humalis
composant "Raccourci" :
    parametre dessin
    parametre nom
    ligne :
        icone dessin
        texte nom

page "bureau" :
    variable nuit = faux
    titre "Bureau"
    Raccourci avec dessin "maison" et nom "Accueil"
    Raccourci avec dessin ("lune" si nuit sinon "soleil") et nom "Thème"
```

Le paramètre s'emploie partout où une icône s'écrit : `icone dessin`, `bouton icone dessin avec
nom "Ouvrir"`, `texte nom avec icone dessin`. Une icône qui n'existe pas est signalée à la
ligne de l'appel.

Un bloc entier peut se cliquer : donne-lui un `nom`, puis `cliquable`. Cela marche avec `bloc`,
`ligne` et `colonne`.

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

Le `nom` est lu par le lecteur d'écran et visé par l'événement. Tab atteint le bloc, Entrée
l'ouvre. Un bouton, un lien ou un champ posé dedans garde son propre clic.

Un bouton dont le texte est trop court pour être compris seul (une lettre, un
signe) reçoit une `description` : c'est elle que lit le lecteur d'écran, à la
place du texte. Le texte reste visible, et c'est toujours lui que vise
l'événement.

```humalis
page "accueil" :
    titre "Accueil"
    bouton "E" avec description "Ouvrir le profil"
    quand l'utilisateur clique sur "E" :
        afficher "Profil"
```

`avec desactive` montre un bouton sur lequel on ne peut pas cliquer. Avec `si`,
il suit une condition : le bouton redevient cliquable dès qu'elle est fausse.

```humalis
page "panier" :
    variable panier = []
    titre "Panier"
    bouton "Payer" avec desactive si panier est vide et fond vert
    bouton "Paiement en trois fois" avec desactive
```

`avec enfonce si …` fait d'un bouton un bouton à deux états, enfoncé quand la
condition est vraie : les lecteurs d'écran annoncent s'il est enfoncé ou non.
Sans `si`, il reste enfoncé.

```humalis
page "editeur" :
    variable gras = faux
    titre "Éditeur"
    bouton "G" avec description "Gras" et enfonce si gras
    quand l'utilisateur clique sur "G" :
        changer gras par non gras
```

Sur le web, le site statique et le bureau, le bouton porte `aria-pressed` et un
contour quand il est enfoncé (le CSS le règle avec `[aria-pressed="true"]`). Sur
Apple, il porte le trait « sélectionné » et un fond léger ; sur Android, le
trait « sélectionné » ; sur Windows, le Narrateur lit son état et le bouton prend
le style d'accent.

De la même façon, `avec style "…" si …` donne un style seulement quand la
condition est vraie, et le retire dès qu'elle est fausse. La condition s'arrête
au prochain `et`. Cela marche partout : le web, le site statique, l'application de
bureau, iPhone, iPad, Mac, Android et Windows. Un même élément peut en porter quatre.

```humalis
style "allume" :
    fond jaune

page "salon" :
    variable nuit = faux
    titre "Salon"
    bouton "Lumière" avec style "allume" si nuit
    quand l'utilisateur clique sur "Lumière" :
        changer nuit par non nuit
```

Un bloc, une ligne, une colonne, une grille ou une section le prend aussi,
avant les deux-points :

```humalis
style "livre" :
    fond blanc

style "nuit" :
    fond noir

page "lecteur" :
    variable nuit = faux
    titre "Lecteur"
    ligne avec style "livre" et style "nuit" si nuit :
        texte "Page 112"
        texte "Page 113"
    bouton "Mode nuit"
    quand l'utilisateur clique sur "Mode nuit" :
        changer nuit par non nuit
```

La condition s'arrête au prochain `et`, qui ouvre l'option suivante. Pour
combiner deux conditions, on les range d'abord dans un `calcul`, puis on écrit
simplement `desactive si` suivi de son nom :

```humalis
page "commande" :
    variable panier = []
    variable envoi_en_cours = faux
    calcul bloque = panier est vide ou envoi_en_cours
    titre "Commande"
    bouton "Commander" avec desactive si bloque
```

Un bouton désactivé reste visible, plus pâle. `desactive` vaut pour un bouton et
pour un champ (voir [Champ](#champ)).

### Champ

Un champ est une zone où la personne écrit. Sa sorte s'écrit juste après
`champ` :

```humalis
page "inscription" :
    titre "Inscription"
    formulaire "inscription" :
        champ "Nom" avec obligatoire
        champ email "Email" avec indice "toi@exemple.fr"
        champ telephone "Téléphone"
        champ nombre "Âge" avec minimum 0 et maximum 130
        champ date "Naissance"
        champ heure "Heure d'appel"
        champ mot de passe "Mot de passe"
        champ texte long "Présentation"
        champ adresse web "Site"
        bouton "S'inscrire"
    quand le formulaire "inscription" est soumis :
        afficher "Bienvenue"
```

Chaque cible choisit la bonne saisie : le bon clavier sur un téléphone, le bon
type de champ dans le navigateur. Un champ `mot de passe` a son œil sur toutes les
cibles : il montre ce qui est écrit, et le cache de nouveau à l'envoi. Les options : `obligatoire`, `indice "…"` (le
texte gris d'un champ vide), et pour un nombre `minimum` et `maximum`.

`champ code` est une zone de code : chasse fixe, ni correction ni majuscule
automatique, les lignes gardées telles quelles. Tab écrit quatre espaces
(l'indentation de Humalis), Maj+Tab en retire jusqu'à quatre au début de la
ligne, et Échap puis Tab sort du champ : le clavier n'est jamais piégé. Ce mode
d'emploi est lu par les lecteurs d'écran.

```humalis
page "atelier" :
    titre "Atelier"
    formulaire "requete" :
        champ code "Requête" avec valeur "selectionner tout"
        bouton "Lancer"
    quand le formulaire "requete" est soumis :
        afficher "Requête lancée"
```

Sur Apple, Android et Windows, c'est une zone de texte à chasse fixe, sans
correction ; une tabulation tapée sur un clavier devient quatre espaces.

`avec desactive` montre un champ qu'on ne peut pas remplir. Avec `si`, il suit
une condition, comme un bouton. Toutes les sortes de champ l'acceptent, ainsi
que les choix, les listes déroulantes et les cases à cocher :

```humalis
page "profil" :
    variable verrou = vrai
    titre "Profil"
    formulaire "profil" :
        champ "Identifiant" avec desactive
        champ email "Email" avec desactive si verrou
        case a cocher "Lettre d'information" avec desactive si verrou
        bouton "Enregistrer"
    bouton "Modifier"
    quand l'utilisateur clique sur "Modifier" :
        changer verrou par faux
    quand le formulaire "profil" est soumis :
        afficher "Profil enregistré"
```

Un champ désactivé reste visible, plus pâle. Dans le navigateur, il garde le
comportement habituel d'un champ désactivé.

### Les choix

```humalis
page "commande" :
    titre "Commande"
    variable pays = ["France", "Belgique", "Suisse"]
    formulaire "commande" :
        choix "Taille" parmi ["S", "M", "L"] avec obligatoire
        liste deroulante "Pays" parmi pays avec indice "Choisis un pays"
        case a cocher "J'accepte les conditions" avec obligatoire
        bouton "Commander"
    quand le formulaire "commande" est soumis :
        si champ "Taille" est egal a "L" :
            afficher "Grande taille"
        afficher "Commande envoyée"
```

Le champ vaut le texte choisi. Pour montrer un texte et en garder un autre, écris sa valeur après :

```humalis
page "alerte" :
    titre "Alerte"
    liste deroulante "Gravité" parmi ["Haute" valeur "haute", "Basse" valeur "basse"]
    si champ "Gravité" est "haute" :
        texte "Quelqu'un sera prévenu tout de suite."
```

`avec interrupteur` dessine une case en glissière. C'est la même case : elle vaut `vrai` ou
`faux`, et les mêmes événements la suivent. Les applications montrent l'interrupteur du
système, et un lecteur d'écran l'annonce comme tel.

```humalis
page "reglages" :
    titre "Réglages"
    case a cocher "Notifications" avec interrupteur
    si champ "Notifications" est vrai :
        texte "Tu recevras un message par jour."
```

La personne lit « Haute » ; la page compare et envoie `haute`. Dans une application en plusieurs
langues, la valeur ne change pas avec la langue :
`parmi ["Haute" en anglais "High" valeur "haute", "Basse" en anglais "Low" valeur "basse"]`.

---

## 5. Les styles

Les options d'un élément s'écrivent après `avec`, reliées par `et`.

```humalis
page "accueil" :
    titre "Bienvenue" avec couleur bleu et taille grande
    titre "Centré" avec position centree
    bouton "Valider" avec fond vert et texte blanc
    bouton "Annuler" avec fond gris et bordure arrondie
```

Les couleurs : `bleu`, `vert`, `rouge`, `orange`, `jaune`, `violet`, `rose`,
`gris`, `noir`, `blanc`. Les tailles : `petite`, `moyenne`, `grande`. Les
couleurs de ton thème marchent aussi (voir [le thème](#le-thème)).

### Donner un nom à un élément

`nom "…"` donne un nom à un élément, pour le viser dans une action :

```humalis
page "connexion" :
    titre "Connexion"
    texte "Connexion en cours…" avec nom "attente"
    bouton "Se connecter" avec fond vert et nom "connexion"
    quand la page se charge :
        cacher "attente"
    quand l'utilisateur clique sur "connexion" :
        montrer "attente"
```

### Un design par plateforme

La logique reste la même ; seul le design change. `sur apple` vaut pour iPhone, iPad et Mac,
`sur ios` pour iPhone et iPad, `sur macos` pour Mac, `sur android` pour les téléphones et
tablettes Android, `sur windows` pour l'application Windows, `sur application` pour toutes les applications natives, `sur site` pour le web.
Une phrase qui vise une autre plateforme n'a aucun effet, et la plus précise gagne.

Chaque cible peut ainsi avoir sa propre feuille de style : un CSS commun (sans `sur`)
reste possible, mais il n'est pas obligatoire.

```humalis
utiliser style "./site.css" sur site
utiliser style "./iphone.css" sur ios
utiliser style "./mac.css" sur macos
utiliser style "./android.css" sur android
utiliser style "./windows.css" sur windows

page "accueil" :
    bouton "Commander" avec style "principal" et sur apple style "plein-ecran" et sur windows style "large"
    sur application :
        texte "Merci d'utiliser l'application"
    sur site :
        lien "Installer l'application" vers "installer"
```

Sur la cible Apple, chaque règle `.classe { … }` est traduite en SwiftUI. Ce qui n'a pas
d'équivalent (`@media`, survols, sélecteurs composés, placement libre…) est compté à la
compilation et listé, avec sa raison, dans `CSS-SUR-APPLE.md`. Les cibles Android et Windows font
de même, dans `CSS-SUR-ANDROID.md` et `CSS-SUR-WINDOWS.md`. Une feuille `sur android`
peut être la seule que lit l'application Android ; s'il y a aussi un CSS commun, la
feuille Android passe après lui.

### Un style écrit dans la langue de la plateforme

Quand le style traduit ne suffit pas, écris-le dans la langue de la plateforme : SwiftUI
pour Apple, XAML pour Windows. L'extension du fichier donne sa langue, et `sur` dit pour
quelle plateforme il vaut. Le fichier est recopié tel quel : une nouveauté de SwiftUI ou de
WPF s'utilise le jour même, sans attendre Humalis.

```humalis
style "carte" :
    fond blanc
    arrondi 8

utiliser style "./styles/apple.swift" sur apple
utiliser style "./styles/windows.xaml" sur windows

page "vitrine" :
    bloc avec style "carte" :
        bouton "Acheter" avec style "bouton-principal"
```

Sur Apple, un style est un `ViewModifier` nommé `Style` suivi du nom du style en majuscules
collées (`carte` → `StyleCarte`, `bouton-principal` → `StyleBoutonPrincipal`) :

```swift
import SwiftUI

struct StyleCarte: ViewModifier {
    func body(content: Content) -> some View {
        content.padding(16).background(.background.secondary, in: RoundedRectangle(cornerRadius: 12))
    }
}
```

Sur Windows, un dictionnaire de styles WPF, un `<Style>` par style, avec le nom du style en
clé. `TargetType` dit ce qu'il habille : `Button` pour un bouton, `TextBlock` pour un texte ou
un titre, `Border` pour un cadre (Humalis entoure alors l'élément, un bloc par exemple). Pour
garder l'apparence de Windows 11, pars du style du système avec `BasedOn`. Un style qui donne
un fond sans couleur de texte reçoit un texte lisible (sombre sur un fond clair, clair sur un
fond sombre), en thème clair comme en sombre. Pour un bouton, Humalis tire aussi de son fond
les couleurs du survol et de l'appui ; pour les choisir toi-même, donne dans `<Style.Resources>`
les pinceaux `ButtonBackgroundPointerOver`, `ButtonBackgroundPressed`,
`ButtonForegroundPointerOver` et `ButtonForegroundPressed` du thème Fluent.

```xml
<ResourceDictionary xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
                    xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml">
    <Style x:Key="carte" TargetType="Border">
        <Setter Property="Background" Value="White"/>
        <Setter Property="CornerRadius" Value="12"/>
        <Setter Property="Padding" Value="16"/>
    </Style>
    <Style x:Key="bouton-principal" TargetType="Button" BasedOn="{StaticResource {x:Type Button}}">
        <Setter Property="Background" Value="SeaGreen"/>
    </Style>
</ResourceDictionary>
```

Sur sa plateforme, le style natif passe avant le style Humalis ou le CSS du même nom ;
ailleurs, rien ne change. Un fichier pour `sur ios` ou `sur macos` seulement s'ajoute
au style traduit sur cet appareil, sans le remplacer. Dans une page `dessinee pour`, le
style natif s'ajoute au dessin du CSS. Une erreur dans le fichier arrête la construction
du projet (Xcode, Gradle ou `dotnet build`), avec sa ligne.

Sur Android, un style est une extension de `Modifier`, nommée comme le style
(`carte` → `carte`, `bouton-principal` → `boutonPrincipal`), dans un fichier `.kt` donné
avec `utiliser style "./styles/android.kt" sur android`. Humalis place le fichier dans le
paquet de l'application : n'y écris pas de ligne `package`.

```kotlin
fun Modifier.carte(): Modifier = this
    .shadow(4.dp, RoundedCornerShape(12.dp))
    .background(Color.White, RoundedCornerShape(12.dp))
    .padding(16.dp)
```

Un bloc habillé par un style Kotlin garde la largeur de son contenu : ajoute
`.fillMaxWidth()` au style pour qu'il prenne toute la largeur. La couleur d'un bouton
passe par ses paramètres sous Compose, pas par un `Modifier`.

Un même bloc peut viser plusieurs plateformes : on les relie par `et`.

```humalis
page "accueil" :
    titre "Mon agenda"
    sur site et macos :
        texte "Glisse un rendez-vous pour le déplacer."
    sur ios :
        texte "Touche un rendez-vous pour le déplacer."
```

### Une page dessinée

`dessinee pour 1440 par 900`, après le nom d'une page, donne la taille pour
laquelle elle a été dessinée. Dans l'application Apple, la page suit alors son CSS
au point près. Sur le site et sur Android, rien ne change.

- **Sur Mac**, la page garde la largeur du dessin et grandit avec la fenêtre, texte compris.
  Pour qu'elle gagne de la place sans grossir, écris les deux :
  `page "accueil" en pleine fenetre dessinee pour 1280 par 820 :`. Un pixel du CSS vaut alors
  un point, `@media` suit la largeur de la fenêtre, une page trop haute défile, et la barre de
  titre du Mac reste visible.
- **Sur Windows**, la taille de la page de départ est celle que la fenêtre lui donne en
  s'ouvrant (jamais plus grande que l'écran). Le texte garde ensuite sa taille.
- **Sur iPhone et iPad**, elle se rend comme dans Safari sur le même appareil : un
  pixel du CSS pour un point de l'écran. Les règles `@media (min-width: …)` et
  `@media (max-width: …)` suivent la vraie largeur de l'écran, et changent en
  direct quand on tourne l'appareil ou qu'on partage l'écran de l'iPad. Le contenu
  reste dans la zone sûre (encoche, barre du bas) et le fond de la page passe
  dessous. Une page plus haute que l'écran défile, et le clavier ne cache pas le
  champ où l'on écrit. Un bouton ou un lien plus petit que 44 points se touche
  quand même : sa zone de toucher grandit, pas son dessin.
- **Partout**, `@media (prefers-color-scheme: dark)` suit le mode sombre de
  l'appareil, en direct.

La page part du même point que le site : les marges par défaut du navigateur
(paragraphes, titres), la feuille de base de Humalis et le thème, puis le CSS du
projet. `box-sizing` est respecté. Sur iPhone, une page dont le CSS lit
`env(safe-area-inset-top)` passe sous la barre d'état (l'heure, la batterie), comme
un site avec `viewport-fit=cover`, et `env(safe-area-inset-top)` vaut la hauteur de
cette barre : la page s'en sert pour garder son texte dessous, et une image peut
monter jusqu'en haut de l'écran. Seule une lecture qui sert à la page (un
remplissage, une marge, une hauteur) la fait passer dessous : un élément seulement
placé en haut de l'écran (`top: max(24px, env(safe-area-inset-top))`) n'y suffit
pas, et la valeur vaut alors 0. À gauche et à droite, elles valent toujours 0.
Chaque élément est à sa place dans la même structure que le site :
`main.humalis-page` autour de la page, `header.humalis-entete` pour la barre
latérale, `label.humalis-champ` autour d'un champ. Les champs, les listes
déroulantes, les cases à cocher et les formulaires suivent donc leur CSS. Sur le
site, une barre latérale fixée à gauche laisse sa place par une marge de la page ;
dans l'application, la barre est déjà à côté, et cette marge perd sa largeur.

`env(safe-area-inset-bottom)` fait la même chose en bas : la page descend jusqu'au bord de
l'écran, et la valeur est la hauteur de la barre d'accueil. Quand le clavier s'ouvre, la
page s'arrête à son bord : `100dvh` et `bottom: 0` le suivent, et cette valeur devient 0.
`height: 100dvh` et `padding-bottom: max(10px, env(safe-area-inset-bottom))` tiennent donc
une saisie à dix points du clavier, sur iPhone, iPad et Android.

Un élément posé dans l'écran peut réagir au sens du défilement, sur iPhone, iPad, Mac et
Android, avec le CSS du web :

```css
html { container-type: scroll-state; }
.barre { position: fixed; bottom: 0; transform-origin: 50% 100%; transition: transform .3s, opacity .3s; }
@container scroll-state(scrolled: block-end) {
  .barre { transform: translateY(40%) scale(.8); opacity: .7; }
}
```

La barre se replie quand la page descend et revient quand elle remonte. Dans l'application,
il faut huit points de trajet pour changer de sens, et le haut de la page (les
vingt-quatre premiers points) compte comme une remontée ; un navigateur change d'avis au
moindre pixel. Un navigateur qui ne connaît pas encore cette règle, et Windows, gardent la
barre entière. La plus longue durée écrite dans `transition` vaut pour tout l'élément, et
« réduire les animations » rend le changement immédiat.

Un élément peut aussi suivre le défilement point par point, avec `animation-timeline:
scroll()` : un grand titre s'efface pendant que l'en-tête prend son fond.

```css
h1 { transform-origin: left top; animation: partir linear both; animation-timeline: scroll(); animation-range: 0 48px; }
@keyframes partir { to { opacity: 0; transform: translateY(-50%) scale(.6); } }
.entete { position: sticky; top: 0; animation: fond linear both; animation-timeline: scroll(); animation-range: 10px 60px; }
@keyframes fond { to { background-color: rgba(255, 255, 255, .8); backdrop-filter: blur(12px); } }
```

L'application lit le départ et l'arrivée (`from`, `to`) de `opacity`, `transform`
(`translateY`, `scale`), `width`, `height` et `background-color`, avec une plage en pixels. `backdrop-filter`
devient le verre du système sur iPhone, iPad et Mac ; sur Android, la couleur suit seule.

Écrit sur l'élément lui-même, hors d'une animation, `backdrop-filter: blur(20px)` floute ce
qui passe derrière lui : avec le verre du système sur iPhone, iPad et Mac (le rayon n'y
change rien), avec un vrai flou sur Android 12 et plus pour un élément en `position: fixed`.
Ailleurs, l'application rend le fond presque opaque, pour que le texte reste lisible ;
Windows garde la couleur écrite.

Le vrai verre d'Apple (« Liquid Glass », à partir de la version 26 de ses systèmes) s'écrit
avec la propriété d'Apple : `-apple-visual-effect: -apple-system-glass-material` pour un
bouton, qui répond au doigt, et `-apple-system-glass-material-subdued` pour une barre, qui
reste calme. Il prend la forme de l'élément et remplace son fond, son trait et son ombre ;
ailleurs, et sur les versions d'avant, ce sont eux qui se voient. Écrivez donc les deux.

`appearance: auto` rend à un bouton `enfonce` l'interrupteur du système : celui d'Apple sur
iPhone, iPad et Mac, celui d'Android sur Android, à la couleur de `accent-color`. Le site
garde le dessin du CSS. Écrivez-le dans une feuille `sur ios`, par exemple.

Une animation sans défilement se joue quand l'élément arrive, sur iPhone, iPad, Mac et
Android :

```css
.nouveau { width: 212px; animation: etirer .4s cubic-bezier(.3, 1.4, .5, 1) .5s backwards; }
@keyframes etirer { from { width: 64px; } }
```

Toutes les étapes de `@keyframes` se lisent, avec la durée, l'attente, la courbe, le nombre
de fois, le sens et ce qui reste avant et après (`backwards`, `forwards`, `both`). Une
animation jouée ne recommence pas quand on revient sur la page. Avec « réduire les
animations », l'élément est montré arrivé. S'il y a plusieurs animations sur le même
élément, la première est jouée. Windows montre l'élément arrivé.

Un composant est dessiné à l'endroit où il est appelé, comme sur le site, même
quand il garde des données (variables, calculs, événements, champs, formulaires) :
chaque appel suit le CSS de ses ancêtres, et deux appels de même dessin partagent
la même vue. Les graphiques reprennent la géométrie du site, et chacune de leurs
parties suit son CSS (`.humalis-graphique-courbe`, la grille, la légende). Une
fenêtre est le `<dialog class="humalis-fenetre">` du site ; `confirmer` et les
messages suivent aussi `.humalis-confirmation` et `.humalis-message`. Le CSS est lu
comme un navigateur le lit : `:nth-child`, `:has`, `:is`, `[data-theme="sombre"]`
(le thème choisi avec `changer theme`), `position: fixed` (posé dans l'écran) et
`sticky`, les icônes en `mask` et les fonds pris dans les fichiers du projet
(à leur taille et à leur place : `0 50% / 22px 22px`), `::before`, `::after` et
`-webkit-line-clamp`. Une classe ajoutée par une condition
(`avec style "lecture" si lecture`) change aussi le style de ce que contient
l'élément (`.lecture .liste`) et de ce que vise un `:has(.lecture)`, jusque dans un
composant qui garde des données : il suit la condition sans perdre ce qu'il garde. Un
élément caché par le CSS ne reçoit pas le toucher. Le texte suit la taille choisie dans
les réglages de l'iPhone, de l'iPad ou d'Android. Le libellé d'un
champ obligatoire est le `<span>` du site, premier enfant du `<label>` :
`.humalis-champ > span:first-child` le cache, et VoiceOver lit alors ce nom sur la
saisie. Un SVG (icône, fond, masque) est lu comme un navigateur le lit : ses groupes
transmettent couleur, trait et place, son `<style>` compte, ses dégradés, son flou
et ses tirets sont dessinés, et ses `@keyframes` (`stroke-dashoffset`, `opacity`,
`transform`) se jouent, sauf si la personne demande moins d'animations. Les états sont suivis :
`:hover` sur Mac, `:focus`, `:focus-within`, `:disabled`, et `[aria-pressed="true"]` pour un
bouton `enfonce`. Ce qui n'est pas repris (un attribut que l'application n'a pas) est
listé avec sa raison dans `DESSIN-SUR-APPLE.md`, et un élément que le CSS ne dessine pas encore est dit par
le compilateur : rien ne garde l'allure ordinaire en silence.

Sur toutes les applications, ce CSS se place aussi comme dans un navigateur : les
tableaux (`display: table`, `border-collapse`, `colspan`), les colonnes de journal
(`column-count`), l'écriture de droite à gauche (`direction: rtl`), le texte debout
(`writing-mode`), les compteurs (`counter-increment`) et une ligne sur deux d'une
liste (`:nth-child(even)`). Les transitions, l'appui (`:active`) et le contour du
clavier (`:focus-visible`) suivent le CSS. Une fenêtre se pose contre le bouton que
son CSS nomme (`anchor-name`, `position-anchor`, `anchor(bottom)`) et peut prendre sa
largeur (`anchor-size(width)`) ; une bulle en `position: absolute` aussi, dans la même
boîte que le bouton. Sur Android et Windows, une liste ouverte suit `option` et
`option:checked` ; Mac et iPhone gardent le menu du système, comme leurs navigateurs.

Les effets sont dessinés sur les trois : dégradés coniques et répétés, motifs répétés
(`background-size`, `background-repeat`), texte rempli par un dégradé
(`background-clip: text`), `filter`, `mix-blend-mode`, et `backdrop-filter` à son vrai
rayon. Les listes, le fil d'Ariane, les onglets, un `deroulant`, un accordéon et un
carrousel ont les mêmes classes que sur le site : `.humalis-onglet[aria-selected="true"]`
habille l'onglet ouvert, `.humalis-deroulant-titre[aria-expanded="true"]` un titre
déplié, `list-style-type` les puces. Un carrousel qui avance seul, un sous-menu et un
« menu d'options » gardent l'élément du système. Le trait d'un texte souligné
(`text-decoration-color`, `-style`, `-thickness`, `text-underline-offset`),
`text-indent` et `text-wrap: balance` sont suivis ; `text-align: justify` l'est sur
Android et Windows, SwiftUI ne sachant pas justifier un texte.

`transform` suit l'ordre où tu l'écris, `skew()` et `matrix()` compris ; un déplacement
en pour cent s'écrit avant une rotation. Une barre de défilement prend ses couleurs
(`scrollbar-color`) et sa finesse (`scrollbar-width: thin`) sur Mac, Android et Windows ;
l'iPhone garde la sienne, comme Safari. Un `champ date` ou un `champ heure` a la même
boîte que les autres champs, et le calendrier du système s'ouvre à côté.

Les réglages d'accessibilité de la personne aussi : `prefers-contrast: more`,
`prefers-reduced-motion: reduce` et, sur Windows, `forced-colors: active` choisissent
leurs règles dès que le réglage change. Les titres gardent leur niveau, et le menu,
l'en-tête et le pied sont annoncés comme tels par VoiceOver, TalkBack et le Narrateur.

Pour le vérifier, `node scripts/essai-apple-dessin.mjs page.humalis` mesure la
même page sur le site (dans Chrome) et dans l'application (`--appareil "…"` pour
un simulateur, `--mac`, `--sombre`, `--web`), puis compare la place de chaque
élément, au point près.

Chaque appareil a son propre CSS : `utiliser style "./ios.css" sur ios` ne vaut
que sur iPhone et iPad, `sur macos` que sur Mac, et un CSS commun reste
facultatif. Les blocs `sur ios :` et `sur macos :` d'une page dessinée, et les
styles `sur ios style "…"`, suivent la même règle. Les pages qui ne sont pas
dessinées gardent leur rendu natif.

```humalis
utiliser style "./site.css"
utiliser style "./ios.css" sur ios

page "accueil" dessinee pour 1440 par 900 :
    titre "Tableau de bord" avec style "titre"
    sur ios :
        texte "Bienvenue sur l'iPhone"
```

Avec des pages dessinées, `barre laterale :` en haut du fichier écrit la barre
latérale comme une page : sur Mac, et sur iPad tant que le CSS la montre à cette
largeur. Sur iPhone, ou quand le CSS la cache, l'application garde sa navigation
native. Sur les autres cibles, elle prend la place de l'en-tête quand le projet
n'en a pas ; s'il y a un `entete`, elle s'efface.

```humalis
utiliser style "./bureau.css"

barre laterale avec style "barre" :
    lien "Tableau de bord" vers "accueil"
    lien "Clients" vers "clients"

page "accueil" dessinee pour 1440 par 900 :
    titre "Tableau de bord"

page "clients" dessinee pour 1440 par 900 :
    titre "Clients"
```

`utiliser icones "./icones.svg"`, en haut du fichier, ajoute les dessins du
projet : chaque `<symbol id="cloche">` du fichier devient une icône, utilisée
comme les autres (`icone "cloche"`, `bouton "Alertes" avec icone "cloche"`).

### Un style écrit en Humalis

`style "carte" :` en haut du fichier décrit un style en français, une propriété
par ligne. On l'applique avec `avec style "carte"`, sur un élément ou un bloc.

```humalis
theme :
    couleur marque "#4b42d6"

style "carte" :
    fond blanc
    bord 1 gris clair
    arrondi 12
    espace interieur 16
    ombre douce

style "prix" :
    couleur marque
    gras
    taille 20

page "boutique" :
    titre "Boutique"
    bloc avec style "carte" :
        texte "Carnet de notes"
        texte "12 €" avec style "prix"
```

Les propriétés : `fond`, `couleur`, `bord` (une épaisseur puis une couleur),
`arrondi`, `espace interieur`, `marge`, `ombre` (`douce`, `forte` ou `aucune`),
`taille`, `gras`, `largeur maximale`, `largeur minimale` et `alignement` (`centre`,
`gauche` ou `droite`).

Les mesures sont en points. `arrondi`, `espace interieur` et `marge` prennent de
un à quatre nombres, comme en CSS.

Une couleur est un nom (`bleu`, `gris`…), suivi au besoin de `clair` ou `fonce`,
une couleur du thème, ou un code entre guillemets (`"#1f5fbf"`). Une couleur du
thème suit aussi le mode sombre.

Le style devient une classe CSS ordinaire. Il vaut donc sur toutes les cibles,
téléphone compris.

### Ton propre CSS

Un bloc `style :` en haut du fichier contient du CSS ordinaire. On l'applique
avec `avec style "…"` :

```humalis
style :
    .grand { font-size: 3rem; }
    .principal { border: 2px solid navy; }

page "accueil" :
    titre "Bienvenue" avec style "grand"
    bouton "Valider" avec fond vert et style "principal"
```

Le CSS peut aussi venir d'un fichier : `utiliser style "./theme.css"` en haut du
fichier. Le CSS s'applique au web, au site statique et à l'application de bureau (`--cible linux`) ; le mobile ne
traduit que les styles nommés (couleur, fond, taille, position, bordure).

Un formulaire et un fil d'Ariane prennent aussi leur style :
`formulaire "commande" avec style "carte" :`, `fil d'Ariane avec style "discret" :`.

`humalis verifier` avertit si une classe donnée par `avec style` est absente du CSS
du projet et propose un nom proche. Il avertit aussi si une règle `!important`
cible une classe `.humalis-…` : retirez `!important` ou utilisez votre propre classe.

---

## 6. La mise en page

### Les blocs

- `section "…" :` une partie de la page, avec son titre ;
- `bloc :` une boîte ;
- `ligne :` des éléments côte à côte ;
- `colonne :` des éléments les uns sous les autres ;
- `grille :` des cases qui se rangent selon la largeur de l'écran.

```humalis
page "accueil" :
    titre "Le Comptoir"
    section "Notre maison" :
        texte "Une cuisine de saison, au cœur de la ville."
        ligne :
            lien "Voir la carte" vers "accueil"
            lien "Réserver" vers "accueil"
    section "Nos plats" :
        grille avec colonnes 3 et espacement moyenne :
            bloc avec ombre legere et bordure douce et remplissage moyenne :
                texte "Risotto aux champignons"
            bloc avec ombre legere et bordure douce et remplissage moyenne :
                texte "Tarte fine aux légumes"
            bloc avec ombre legere et bordure douce et remplissage moyenne :
                texte "Poisson du jour"
```

Les réglages des blocs : `largeur` (`etroite`, `large`), `remplissage` et
`espacement` (`petite`, `moyenne`, `grande`), `colonnes`, `ombre` (`legere`,
`moyenne`), `bordure douce`, `repartition entre`, `alignement centre`,
`degrade bleu vers violet`, `colle` (reste en haut pendant le défilement).

### Une page qui tient dans l'écran

`entete avec fixe :` garde l'en-tête immobile : seule la zone en dessous défile,
avec sa barre. `hauteur ecran` fait remplir l'écran à un bloc, sous l'en-tête, et
`defilement interne` donne à un bloc son propre défilement, sans faire bouger le
reste. Ensemble, ils font une page de documentation : le sommaire et le texte
défilent chacun de leur côté, sans une ligne de CSS.

```humalis
entete avec fixe :
    lien "Accueil" vers "guide"

page "guide" :
    titre "Le guide"
    ligne avec hauteur ecran :
        menu vertical avec defilement interne :
            lien "Installer" vers "guide"
            lien "Les pages" vers "guide"
        colonne avec defilement interne :
            texte "Un long chapitre, qui défile seul."
```

Sur le statique, la barre de défilement reste celle de la fenêtre. Sur le
téléphone, `hauteur ecran` prend la hauteur visible de la page (sous la barre de
navigation ou l'en-tête), et un bloc `defilement interne` défile seul, au doigt. Dans
l'application Windows aussi, à la molette. Sur un téléphone, une tablette ou Windows, une
zone posée hors d'un bloc `hauteur ecran` s'arrête à la hauteur visible de la page.

### Un fil qui suit sa fin

La personne peut élargir une colonne : son bord, du côté du voisin, se glisse.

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

Les deux zones se partagent la ligne : quand l'une s'élargit, l'autre rétrécit d'autant. La variable reçoit la largeur en
points. Elle part de la valeur que tu déclares (`variable largeur_liste = 600`), ou du style avec `rien`. `avec memorisee`,
elle revient à la prochaine visite. Au clavier, les flèches déplacent le bord de 20 points, de 80 avec Majuscule ; un
double-clic ou la touche Début revient au départ. Un style donne ses limites à chaque zone : `largeur minimale 320` (ou
`min-width` en CSS), et `max-width: 50%` en CSS pour la moitié au plus. Le bord s'arrête dès que l'une des deux atteint
son minimum. Quand les blocs passent l'un sous l'autre, le bord ne se glisse plus. Cela marche sur
le web, le bureau, iPhone, iPad, Mac, Android et Windows.

Dans une application, écris le bloc directement dans une `ligne`, à côté d'un autre, et donne ses limites en points. Une page
dessinée (`dessinee pour 1440 par 900`) suit son CSS, sauf sur Android. Au doigt, un petit repère reste visible sur le bord, et un
double toucher revient au départ. Ailleurs, le bloc garde la largeur de son style, et le compilateur le dit.

Le lecteur d'écran lit le nom du bloc sur son bord : `colonne avec nom "Largeur de la liste" et largeur reglable dans
largeur_liste :`. Sans nom, il lit « Régler la largeur ». `aide "…"` ajoute un conseil, lu après le nom ; cette
option va seulement avec `largeur reglable` :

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

À la souris, le bord ne se voit que sous le pointeur ou au clavier. Un style le montre toujours, avec la même règle
partout :

```css
.liste > .humalis-largeur::after { opacity: .35; background: #888; width: 2px; }
```

Dans une page dessinée, l'application en reprend l'opacité, la couleur et l'épaisseur ; dans une page ordinaire, l'opacité.

Une conversation, un journal : le plus récent est en bas. `defilement interne depuis le bas`
ouvre la zone sur sa fin et suit ce qui s'ajoute.

```humalis
page "conversation" :
    variable messages = ["Bonjour", "Bonjour, que puis-je faire ?"]
    variable reponse = ""
    titre "Conversation"
    colonne avec hauteur ecran :
        colonne avec defilement interne depuis le bas :
            pour chaque m dans messages :
                texte m
            texte reponse
        formulaire "envoi" :
            champ "Message" avec obligatoire
            bouton "Envoyer"
    quand le formulaire "envoi" est soumis :
        ajouter champ "Message" a messages
```

- **Un message de plus, ou un dernier message qui grandit** (une réponse d'IA écrite peu à
  peu) : le fil reste en bas.
- **La personne remonte** pour relire : plus rien ne bouge, même si la réponse continue.
- **Elle revient en bas** : le fil repart.

Autour de la zone, le bloc a une hauteur limitée (`hauteur ecran`) : les autres éléments
gardent la leur, et le fil prend la place qui reste. C'est pareil sur le web, le bureau,
iPhone, iPad, Mac, Android et Windows.

Avec un nom, la zone dit où en est la personne. `si "fil" est remonte :` est vrai dès qu'elle a
quitté la fin, et `aller en bas de "fil"` l'y ramène :

```humalis
page "conversation" :
    variable messages = ["Bonjour", "Bonjour, que puis-je faire ?"]
    titre "Conversation"
    colonne avec hauteur ecran :
        colonne "fil" avec defilement interne depuis le bas :
            pour chaque m dans messages :
                texte m
        si "fil" est remonte :
            bouton "Revenir en bas"
            quand l'utilisateur clique sur "Revenir en bas" :
                aller en bas de "fil"
```

### Un texte mis en forme par une IA

Une réponse d'IA arrive avec ses signes : `**gras**`, `- liste`, des blocs de code.
`avec mise en forme` les lit et montre le résultat.

```humalis
page "reponse" :
    variable reponse = "Voici **deux** points :{saut de ligne}{saut de ligne}- lire{saut de ligne}- écrire"
    titre "Réponse"
    texte reponse avec mise en forme
```

| Ce qui est écrit | Ce qui s'affiche |
|---|---|
| `**texte**` ou `__texte__` | en gras |
| `*texte*` ou `_texte_` | en italique |
| du texte entre deux accents graves | en police de code |
| un passage entre deux lignes de trois accents graves | un bloc de code, qui défile de côté ; sur le web, une différence (`+ ajouté`, `- retiré`) montre ses lignes en couleur |
| `- point`, `* point`, `1. point` | une liste, avec ses sous-listes |
| `# Titre` à `###### Titre` | un titre, placé sous ceux de la page |
| `---` | un trait de séparation |
| `\| Série \| Points \|`, puis `\|---\|---:\|` | un tableau, qui défile de côté s'il est trop large ; `:` range une colonne à droite ou au centre |
| `[le guide](https://exemple.org)`, ou l'adresse seule | un lien |

- **Un texte pas encore fini se lit aussi.** Pendant que la réponse s'écrit, un gras ou un
  bloc de code ouvert s'applique déjà, et aucun signe n'apparaît pour disparaître ensuite.
- **Rien de ce texte n'est exécuté.** Le HTML s'affiche comme du texte. Un lien ne s'ouvre
  qu'en `https`, `mailto` ou `tel` ; un autre devient du texte. Les images sont ignorées : le
  texte ne peut pas prévenir un autre serveur qu'il a été lu.
- Les citations (`>`) restent écrites telles quelles.

L'option se met sur un `texte`, avec les autres : `texte m.contenu avec mise en forme et style
"bulle"`. Le résultat est le même sur le web, le bureau, iPhone, iPad, Mac, Android et Windows.

### Selon l'appareil

```humalis
page "accueil" :
    titre "Accueil"
    sur telephone :
        bouton "Menu"
    sur tablette ou ordinateur :
        ligne :
            lien "La carte" vers "accueil"
            lien "Réserver" vers "accueil"
```

### Le thème

Un bloc `theme :` en haut du fichier donne les couleurs, les polices et le
mode (clair, sombre ou automatique) de toute l'application :

```humalis
theme :
    couleur marque clair "#0e5a6b" sombre "#5fc3d6"
    couleur sable "#f3e9d2"
    police titres "Georgia"
    mode automatique
    largeur large

page "accueil" :
    titre "Le Comptoir" avec couleur marque
    bouton "Réserver" avec fond sable et couleur marque
    bouton "Mode sombre"
    quand l'utilisateur clique sur "Mode sombre" :
        changer theme par sombre
```

Humalis vérifie le contraste : une couleur de texte trop pâle sur le fond est
signalée à la compilation.

La largeur des pages n'est pas limitée par défaut : la page prend toute la
largeur de la fenêtre. `largeur etroite` (36 rem), `largeur normale` (48 rem) ou
`largeur large` (72 rem) fixent une limite, et `largeur pleine` écrit
explicitement qu'il n'y en a pas.

Deux couleurs ont un nom réservé : `couleur fond` est le fond de toutes les
pages, `couleur texte` leur texte. Elles s'écrivent toujours avec leurs deux
modes, et suivent le mode choisi par `changer theme` ou `basculer theme`. Sur
le web, ce sont `--humalis-page` et `--humalis-encre` ; les applications Apple,
Android et Windows prennent les mêmes. Humalis vérifie que le texte se lit sur
ce fond.

```humalis
theme :
    couleur fond clair "#F4F6F8" sombre "#0A0C0F"
    couleur texte clair "#0A0C0F" sombre "#E6EAEE"

page "accueil" :
    titre "Accueil"
    texte "Le fond et le texte suivent le thème."
```

Une police peut être livrée avec le site, sans dépendre d'un service extérieur :
`police titres "Space Grotesk" depuis "./polices/space-grotesk.woff2"` (fichiers
`.woff2`, `.woff`, `.ttf` ou `.otf`).

Une police a souvent un fichier par graisse. `graisse` dit celle du fichier, de 100 à
900 (400 : normale, 700 : grasse ; sans rien, 400). Une police sans rôle s'ajoute aux
autres : la même dans une autre graisse, ou une autre que le style nomme par `font-family`.

```text
theme :
    police titres "Atelier" graisse 500 depuis "./polices/atelier-500.ttf"
    police texte "Atelier" depuis "./polices/atelier-400.ttf"
    police "Atelier" graisse 600 depuis "./polices/atelier-600.ttf"
    police "Carnet" depuis "./polices/carnet.ttf"

style :
    .prix { font-weight: 600; }
    .citation { font-family: "Carnet", serif; }
```

Chaque texte prend le fichier de sa graisse, ou le plus proche, sur le web comme dans
les applications. Écris `font-weight: 600` et le vrai demi-gras s'affiche, au lieu d'un
normal épaissi.

Le visiteur peut aussi passer d'un thème à l'autre. `basculer theme` passe au
thème inverse de celui qu'on voit, et `si theme est sombre :` (ou `clair`)
réagit au thème affiché :

```humalis
theme :
    mode automatique

page "accueil" :
    titre "Accueil"
    bouton "Changer de thème"
    quand l'utilisateur clique sur "Changer de thème" :
        basculer theme
    si theme est sombre :
        texte "Bonne soirée"
    sinon :
        texte "Bonne journée"
```

Le bouton qui change de thème peut montrer le soleil ou la lune : c'est le même
bouton, dont l'icône et le nom lu suivent le thème.

```humalis
theme :
    mode automatique

entete :
    bouton icone ("soleil" si theme est sombre sinon "lune") avec nom "Thème" et description ("Passer en clair" si theme est sombre sinon "Passer en sombre")
    quand l'utilisateur clique sur "Thème" :
        basculer theme

page "accueil" :
    titre "Accueil"
```

`si theme est automatique :` dit si le thème suit encore celui de l'appareil :
ni le visiteur (`changer theme par clair`) ni le projet (`mode clair`) n'en a
fixé un. Pratique pour montrer le choix en cours dans des réglages :

```humalis
theme :
    mode automatique

page "reglages" :
    titre "Réglages"
    bouton "Suivre l’appareil"
    quand l'utilisateur clique sur "Suivre l’appareil" :
        changer theme par automatique
    si theme est automatique :
        texte "Le thème suit celui de l’appareil."
    sinon :
        texte "Thème choisi."
```

### L'en-tête et le pied communs

`entete :` et `pied :` s'affichent sur toutes les pages. Une page peut s'en
passer avec `sans entete` ou `sans pied`. Avec un en-tête, Humalis ajoute seul
un lien « Aller au contenu », caché tant que le clavier ne l'atteint pas : il
permet de sauter l'en-tête.

```humalis
entete avec colle :
    ligne avec repartition entre :
        lien "Le Comptoir" vers "accueil"
        lien "La carte" vers "carte"

pied :
    texte "Ouvert du lundi au samedi"

page "accueil" :
    titre "Bienvenue"

page "carte" :
    titre "La carte"

page "connexion" sans entete et sans pied :
    titre "Connexion"
```

---

## 7. Les éléments d'écran

Tout ce qu'il faut pour un site complet, sans rien installer.

```humalis
page "produit" :
    variable note = 3
    variable quantite = 1
    variable envoi = 40
    calcul total = quantite * 24
    titre "Lampe de bureau"
    ligne :
        icone "panier" avec taille grande et description "Panier"
        badge "Nouveau" avec fond vert
        avatar "Camille Martin"
    etoiles note avec modifiable
    compteur quantite avec minimum 1 et maximum 10 et description "Quantité"
    texte "Total : {total en euros}"
    progression envoi avec pourcentage et maximum 100
    chargement "Chargement des avis…"
    code qr "https://exemple.fr/lampe" avec taille petite et description "Lien vers ce produit"
    bouton "Ajouter au panier" avec icone "plus"
```

Le maximum d'une progression peut venir d'une valeur : une variable, le champ
d'une fiche ou un calcul. La barre suit cette valeur ; un maximum qui vaut 0 la
laisse vide.

```humalis
page "fiche" :
    variable serie = fiche avec titre "Frieren" et tomes 13
    variable lus = 4
    titre "Frieren"
    progression lus avec maximum serie.tomes et pourcentage et description "Tomes lus"
```

Un avatar qui a un `nom` se clique : il devient un bouton, et c'est ce nom que
lit le lecteur d'écran. L'événement vise ce nom.

```humalis
page "accueil" :
    titre "Accueil"
    avatar "Camille Martin" avec nom "Ouvrir le profil"
    quand l'utilisateur clique sur "Ouvrir le profil" :
        afficher "Profil de Camille"
```

Pour un lecteur de son ou de vidéo, les icônes `lecture`, `pause`, `reculer`,
`avancer`, `sous-titres`, `plein-ecran` et `marque-page` :

```humalis
page "lecteur" :
    titre "Épisode 1"
    ligne :
        bouton icone "reculer" avec nom "Reculer de 10 secondes"
        bouton icone "lecture" avec nom "Lecture"
        bouton icone "avancer" avec nom "Avancer de 10 secondes"
        bouton icone "sous-titres" avec nom "Sous-titres"
        bouton icone "plein-ecran" avec nom "Plein écran"
```

### Onglets, menus dépliants et carrousel

```humalis
page "aide" :
    titre "Aide"
    onglets :
        onglet "Livraison" avec icone "document" :
            texte "Livraison en trois jours ouvrés."
        onglet "Retours" :
            texte "Trente jours pour changer d'avis."
    deroulant "Comment commander ?" :
        texte "Ajoute un produit au panier, puis valide."
    accordeon :
        deroulant "Annulation" avec ouvert :
            texte "Jusqu'à 24 heures avant l'envoi."
        deroulant "Paiement" :
            texte "Par carte ou par virement."
    carrousel avec automatique 5 et visibles 1 :
        image "salle.jpg" avec description "La salle du restaurant"
        image "terrasse.jpg" avec description "La terrasse"
```

### Des composants natifs

Ces phrases décrivent une intention. Chaque plateforme la rend avec son vrai composant, et le
web avec un équivalent simple.

| Phrase | iPhone et iPad | Mac | Android | Web |
|---|---|---|---|---|
| `onglets de l'application :` puis `onglet "A" vers "accueil" avec icone "maison"` | barre d'onglets | barre latérale | barre d'onglets en bas | menu |
| `groupe "Équipe" :` puis ses `onglet`, décalés, dans `onglets de l'application` | onglets à plat | liste à plat | onglets à plat | intertitre dans le menu |
| `onglets de l'application avec barre laterale "MaBarre" :` | sans effet | barre latérale dessinée par la vue Swift `MaBarre`, qui reçoit la page en contenu | sans effet | sans effet |
| `onglet "Explorer" vers "explorer" sur ios` (ou `sur site et macos`…) | l'onglet n'existe que sur ces plateformes (mêmes noms que `sur … :`) | idem (barre latérale) | idem | idem (menu) |
| `onglets de l'application avec barre seulement sur les onglets :` | la barre d'onglets se cache sur une page ouverte par-dessus | sans effet | la barre du bas se cache hors des onglets | sans effet |
| `recherche dans q avec indice "…"` | recherche native | recherche native | champ | champ |
| `action en glissant "Supprimer" :` dans un `pour chaque` | glisser la ligne | clic droit | glisser la ligne | bouton |
| `actualiser en tirant :` | tirer pour actualiser | bouton dans la barre d'outils | tirer pour actualiser | bouton |
| `menu d'options :` puis `option "Copier" :` sous un élément | toucher prolongé (sous un bouton sans action : au toucher) | clic droit (sous un bouton sans action : au clic) | toucher prolongé | menu dépliant |
| `formulaire "x" en reglages :` puis `groupe "Profil" :` | formulaire façon Réglages | formulaire groupé | formulaire | formulaire |
| `etat vide "Rien" avec icone "boite" et description "…"` | écran vide | écran vide | écran vide | bloc |
| `avec fond translucide` | verre ou matériau | verre ou matériau | fond voilé | flou |
| `table l :` puis `colonne "Total" avec c.total` | lignes | tableau | lignes | lignes |
| `menu de l'application "Fichier" :` puis `commande "N" avec raccourci "cmd+n" :` | raccourcis (iPad) | barre de menus | menu « ⋮ » et raccourcis | refusé |
| `page "x" en reglages :` | page | fenêtre Réglages | page | page |
| `page "x" en pleine fenetre :` | page jusqu'aux bords | page jusqu'aux bords | page | page (sans effet) |
| `page "x" dessinee pour 1440 par 900 :` | son CSS au point près, à la largeur de l'écran | son CSS au point près, à l'échelle de la fenêtre | page (sans effet) | page (son CSS) |
| `barre d'outils :` | barre du haut | barre d'outils | rangée | rangée |

Un onglet peut avoir son nom dans chaque langue, et un nombre sur son icône :

```humalis
langues : francais, anglais

variable non_lus = 0 avec partagee

onglets de l'application avec barre seulement sur les onglets :
    onglet "Accueil" en anglais "Home" vers "accueil" avec icone "maison"
    onglet "Messages" en anglais "Inbox" vers "messages" avec icone "message" et badge non_lus

page "accueil" :
    titre "Accueil" en anglais "Home"

page "messages" :
    titre "Messages" en anglais "Inbox"
```

- `et badge …` montre un nombre ou un mot court. Rien, 0 et un texte vide ne montrent rien ;
  au-delà de 99, c'est « 99+ ». Il change tout seul avec la donnée.
- L'icône peut venir du projet (`utiliser icones`). Si le fichier a aussi `<symbol id="…-plein">`,
  ce dessin-là est celui de la page ouverte.
- Sur iPhone, c'est la barre du système, avec ses animations. Dans une application dessinée,
  Android a une barre qui flotte sur la page, et sa pastille glisse d'un onglet à l'autre ; `env(safe-area-inset-bottom)`
  compte cette barre dans les deux.
- Des onglets tous `sur ios et android` ne sont que pour le téléphone : aucun menu ne s'ajoute
  au site ni au Mac, et une tablette garde la navigation de ses pages.

Dans une page `dessinee pour`, `action en glissant "Supprimer" avec icone "corbeille" :` fait
suivre le doigt à la ligne, sur iPhone, iPad et Android : son action apparaît dessous, dans les
coins de la ligne. Passé le tiers de la largeur, l'appareil vibre, et relâcher joue l'action ;
relâcher avant remet la ligne en place. Avec plusieurs actions, elles restent ouvertes, au
choix. `action en glissant vers la droite "Marquer comme lue" avec icone "coche" :` fait la même
chose de l'autre côté, dans toutes les pages. Sur la même ligne, n'écris pas aussi `quand l'utilisateur glisse vers la gauche` : les
deux joueraient.

Une action peut suivre l'état de sa ligne : écris-la dans un `si`, avec l'autre dans le
`sinon`. Dans une page dessinée, l'action de gauche prend le rouge du thème (`couleur rouge
"#c8102e"`), et celle de droite la couleur `accent-color` que le CSS donne à la ligne, sinon
la couleur `marque` du thème. L'icône est blanche ou noire, selon ce qui se lit le mieux.

Sur Windows, `page "x" en pleine fenetre` va aussi jusqu'aux bords, sans marge, largeur limitée
ni bouton « Revenir » (Alt+← revient toujours). `page "x" dessinee pour 1280 par 820`
y donne la taille de la fenêtre à l'ouverture.

### Le fil d'Ariane et le menu

```humalis
page "accueil" :
    menu :
        lien "Accueil" vers "accueil"
        lien "La carte" vers "carte"
    titre "Accueil"

page "carte" :
    fil d'Ariane :
        lien "Accueil" vers "accueil"
        texte "La carte"
    titre "La carte"
```

Dans un `menu`, le lien de la page où l'on est est marqué comme actif.
Les liens d'un menu passent à la ligne quand la place manque. Un `menu
vertical :` range ses liens en colonne, sans jamais ouvrir une deuxième colonne :
un sommaire de hauteur limitée défile. Il se combine avec `repliable`
(`menu vertical repliable :`).

```humalis
page "guide" :
    titre "Le guide"
    menu vertical :
        lien "Installer" vers "guide"
        lien "Les pages" vers "guide"
```

Un `menu repliable :` se range derrière un bouton burger (nommé « Menu » pour les
lecteurs d'écran) sur un petit écran (téléphone) ; l'icône devient une croix
quand le menu est ouvert. Un lien choisi, un toucher à côté ou la touche Échap
referment le menu. Sur grand écran, il reste ouvert :

```humalis
page "accueil" :
    menu repliable :
        lien "Accueil" vers "accueil"
        lien "La carte" vers "accueil"
        lien "Réserver" vers "accueil"
    titre "Accueil"
```

Un `deroulant` placé dans un menu devient un sous-menu : son titre ouvre une
liste de liens.

```humalis
entete :
    menu repliable :
        lien "Accueil" vers "accueil"
        deroulant "Ressources" :
            lien "Documentation" vers "documentation"
            lien "Aide" vers "aide"
            lien "État du service" vers "https://etat.exemple.fr"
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

- Sur le site, la liste s'ouvre sous le titre, au clic ou au clavier : la flèche
  du bas va au premier lien, les flèches passent d'un lien à l'autre, Échap
  referme et rend le focus au titre. Un clic à côté la referme, et un seul
  sous-menu est ouvert à la fois. Dans un `menu vertical`, ou dans un menu replié
  sur un petit écran, elle se déplie sur place.
- Le lien de la page où l'on est porte `aria-current`, et le sous-menu qui le
  contient la classe `humalis-actif`. Le CSS du site règle l'allure :
  `.humalis-sous-menu`, `.humalis-sous-menu-bouton`, `.humalis-sous-menu-liste`.
- Sur iPhone, iPad et Mac, c'est un vrai menu du système, où la page montrée est
  cochée, et une section dépliable dans la barre latérale. Sur Android, un menu
  déroulant ; sur Windows, un menu ouvert par un bouton à flèche. Dans un `menu
  vertical`, une section dépliable.
- Un sous-menu ne contient que des liens, sur un seul niveau, et s'ouvre au clic.

### La page d'un autre site : `vue web`

`vue web` montre la vraie page d'un autre site dans l'application : la page de
connexion d'un service, un lecteur en ligne. L'application ne voit jamais ce
qu'on y écrit (un mot de passe reste entre la personne et le site) et n'ajoute
aucun script à la page. Le site garde sa session d'une ouverture à l'autre,
comme dans un navigateur.

```humalis
page "abonnement" :
    titre "Se connecter au service"
    vue web "https://exemple.fr/connexion" avec description "Page de connexion du service" et hauteur ecran et nom "service"
    quand la vue web "service" change d'adresse :
        afficher "Page : {adresse}"
```

- L'adresse s'écrit en entier, avec `https://` devant : une adresse `http://`
  écrite dans le programme est refusée à la compilation. Elle peut aussi venir
  d'une variable (`vue web chapitre`) ; une adresse qui n'est pas en `https://`
  ne s'ouvre pas.
- `description` est obligatoire : elle nomme le cadre pour les lecteurs d'écran.
- `hauteur ecran` donne à la vue web toute la hauteur de l'écran ; sans elle, elle
  a une hauteur moyenne.
- `nom` permet de la viser : `quand la vue web "service" change d'adresse :`
  arrive après chaque page ouverte dedans, et `adresse` y vaut la nouvelle
  adresse (pour noter l'avancement d'une lecture, par exemple).

| Cible | Ce que devient la vue web | `change d'adresse` |
|---|---|---|
| iPhone, iPad et Mac | `WKWebView`, session gardée par le système | oui |
| Android | `WebView`, cookies gardés | oui |
| Web, site statique, bureau | un cadre (`<iframe>`) aux droits réduits, et un lien « Ouvrir le site » dessous | non : la compilation avertit |
| Windows | pas encore : la compilation s'arrête et donne la ligne | — |

Sur le web, beaucoup de sites refusent d'être affichés dans le cadre d'un autre
site : le lien « Ouvrir le site » ouvre alors la page dans un nouvel onglet. Un
navigateur ne laisse pas non plus lire l'adresse d'un autre site affiché dans un
cadre : `change d'adresse` n'y arrive jamais, et la compilation le dit par un
avertissement. Sur le site statique, le cadre revient à son adresse de départ
quand la page se redessine après un événement.

### Un document du programme : `vue document`

`vue document` montre un document écrit par le programme (du HTML) dans un
cadre isolé : l'aperçu d'un courriel, un contenu riche venu d'une API, une
lettre avant impression.

```humalis
page "lettre" :
    variable modele = "<h1>Bonjour</h1><p>Votre commande est partie.</p>"
    titre "Aperçu du courriel"
    champ texte long "Modèle" avec valeur modele
    quand l'utilisateur arrete d'ecrire dans "Modèle" :
        changer modele par champ "Modèle"
    vue document modele avec description "Aperçu du courriel" et hauteur ecran
```

- Toujours : ni réseau (seules les images, polices et sons en `data:` et les
  styles du document), ni formulaire envoyé, ni fenêtre ouverte, ni accès à la
  page, à ses cookies ou à sa mémoire.
- Un lien du document ne mène nulle part, même une ancre (`#bas`) : le cadre ne
  quitte jamais le document, et rien ne part vers un autre site.
- Par défaut, pas de scripts. `avec scripts` laisse tourner ceux du document,
  toujours sans réseau. Le site produit alors une page relais,
  `humalis/apercu.html`, avec sa propre politique de contenu dans `_headers`.
- Quand le texte change, le cadre affiche un nouveau document.
- `description` est obligatoire ; `hauteur ecran` et `nom` se règlent comme pour
  `vue web`.

| Cible | Ce que devient la vue document |
|---|---|
| Web, site statique, bureau | un cadre isolé (`sandbox`), la politique en tête du document |
| iPhone, iPad et Mac | `WKWebView` sans stockage gardé ni navigation, JavaScript seulement `avec scripts` |
| Android | `WebView` sans réseau (`blockNetworkLoads`) ni fichiers, JavaScript seulement `avec scripts` |
| Windows | pas encore : la compilation s'arrête et donne la ligne |

---

## 8. Images, sons et mouvement

### Les images

```humalis
page "galerie" :
    titre "Galerie"
    image "vitrine.jpg" avec description "La vitrine de la boutique" et proportions 16 sur 9 et prioritaire
    image "motif.svg" avec decoratif
```

`proportions` réserve la place de l'image avant son chargement (la page ne
saute pas). `prioritaire` la charge en premier : à réserver aux images du haut
de la page.

`et zoom` laisse agrandir l'image : pincer, ou toucher deux fois (deux fois pour
revenir) ; sur ordinateur, Ctrl + molette ou double clic. De 1 à 4 fois ; agrandie,
elle se déplace au doigt, et revient à sa taille quand son adresse change (la page
suivante d'un lecteur).

#### Tout un dossier d'images

Humalis recopie dans le site et dans les apps chaque image dont le chemin est
écrit en toutes lettres. Quand le chemin vient d'une variable, d'une fiche ou
d'un paramètre, il ne peut pas le deviner : `utiliser dossier` recopie alors
tout le dossier, au même chemin.

```humalis
utiliser dossier "./images"

page "bibliotheque" :
    titre "Bibliothèque"
    variable couverture = "images/couvertures/tome-1.jpg"
    image couverture avec description "Couverture du tome 1"
```

Seuls les médias sont recopiés (images, sons, vidéos, polices), sous-dossiers
compris. Le dossier est cherché à côté du programme ; un dossier absent ou de
plus de 200 Mo est refusé avec la ligne.

Un chemin d'image lu dans une variable ou dans les données part toujours de la
racine du site, quelle que soit l'adresse de la page : sous `/fiche/frieren`,
`"images/x.jpg"` et `"/images/x.jpg"` désignent le même fichier. Une adresse
`https://…` ou une image choisie dans la page reste telle quelle.

### Les sons

```humalis
page "ecouter" :
    titre "Écouter"
    audio "extrait.mp3" avec description "Extrait du concert, deux minutes"
    audio "entretien.mp3" avec description "Entretien avec la cheffe" et transcription "Bonjour et bienvenue."
```

Un son ne démarre jamais tout seul. Une parole a sa transcription, pour les
personnes qui n'entendent pas.

**`avec onde`** remplace le lecteur de l'appareil par un lecteur dessiné : un bouton rond, l'onde du son, le temps et la
vitesse. On touche l'onde pour avancer.

```humalis
page "ecouter" :
    titre "Écouter"
    audio "entretien.mp3" avec onde et description "Entretien avec la cheffe"
```

- L'onde est lue dans le son. Celui d'un autre site qui ne se laisse pas lire garde une ligne plate, et se joue pareil.
- `jouer le son` d'un son affiché ainsi passe par son lecteur. Un seul lecteur joue à la fois.
- Lu jusqu'au bout sans pause, le lecteur porte l'attribut `data-fini` : un style peut le retirer
  (`.humalis-lecteur-onde[data-fini] { display: none; }`). Il prend la couleur du texte qui l'entoure.
- **Cibles** : le web et le bureau. Apple, Android et Windows affichent leur lecteur habituel, avec un avertissement.

Un son lancé par `jouer le son` se suit et s'arrête : `si un son joue :` et `arreter le son`.

```humalis
page "accueil" :
    titre "La cloche"
    bouton "Sonner"
    quand l'utilisateur clique sur "Sonner" :
        jouer le son "cloche.mp3"
    si un son joue :
        bouton "Silence"
        quand l'utilisateur clique sur "Silence" :
            arreter le son
```

### Les vidéos

```humalis
page "atelier" :
    titre "L'atelier"
    video "atelier.mp4" avec commandes et description "Visite de l'atelier, une minute"
    video "recette.mp4" avec commandes et description "La recette du pain" et transcription "Mélangez la farine et l'eau." et boucle
```

Une vidéo demande `avec commandes` : elle a ses boutons lecture et pause, et ne
démarre jamais toute seule. Sa `description` est obligatoire aussi : elle nomme
le lecteur pour les lecteurs d'écran.

`transcription` ajoute le texte de ce qui est dit ; `boucle` relance la vidéo à
la fin. Les formats acceptés : `.mp4`, `.webm`, `.mov` et `.m4v`.

### Le mouvement

```humalis
page "accueil" :
    titre "Le Comptoir" avec animation apparition
    texte "Cuisine de saison." avec animation montee et delai court
    bouton "Réserver" avec transition douce et effet agrandi
    bloc avec animation montee au defilement et effet leve :
        texte "Apparaît quand on arrive dessus."
```

Les animations : `apparition`, `montee`, `agrandissement`. Les effets au
survol : `agrandi`, `leve`. Humalis respecte le réglage « réduire les
animations » de la personne.

Sur un bloc, `et en cascade` fait apparaître ses enfants l'un après l'autre :

```humalis
page "accueil" :
    titre "Nos plats"
    grille avec animation montee au defilement et en cascade :
        texte "Soupe du jour"
        texte "Risotto"
        texte "Tarte aux pommes"
```

Le mouvement se règle au point près :

```humalis
page "accueil" :
    titre "Le Comptoir"
    texte "Le tome" avec animation montee depuis 20 et ressort et delai 120 ms
    texte "Le ruban" avec animation descente depuis 15 et delai 900 ms
```

- `animation descente` : l'élément arrive d'en haut (le contraire de `montee`).
- `depuis 20` : la distance du mouvement, en points (16 sans elle), de 1 à 400.
  Elle suit le nom de l'animation, ou s'écrit à part : `et depuis 20`.
- `ressort` : l'arrivée dépasse un peu, puis revient en place, comme un objet
  qu'on pose. Pas avec `apparition`, qui ne bouge pas.
- `delai 120 ms`, `delai 1 seconde` : le délai exact (10 secondes au plus), à
  côté de `delai court`, `moyen` et `long`.

### L'ouverture de l'application

```humalis
theme :
    couleur fond clair "#F4F6F8" sombre "#0A0C0F"

ouverture pendant 1,8 secondes :
    image "logo-tome.svg" avec description "Le logo" et animation montee depuis 20 et ressort et delai 100 ms
    image "logo-ruban.svg" avec decoratif et animation descente depuis 15 et delai 950 ms

page "accueil" :
    titre "Bienvenue"
```

`ouverture pendant … :` se joue une fois au lancement, par-dessus la première
page, sur le fond des pages, puis disparaît. Ses éléments se **superposent** au
centre de l'écran, dans un cadre de 62 % du côté le plus court (360 points au
plus) : des images découpées dans un même cadre se recomposent exactement. Les
300 dernières millisecondes, tout remonte un peu et s'efface.

- La durée va de 0,5 à 3 secondes : plus longue, l'ouverture fait attendre à
  chaque lancement.
- Une seule ouverture par application. Pour une image claire et une sombre :
  `si theme est sombre :` dans l'ouverture.
- « Réduire les animations » : un simple fondu, 0,6 seconde au plus.
- Sa couleur, si ce n'est pas celle des pages, s'écrit dans la feuille de style :
  `.humalis-ouverture { background: #E1262D; }`. Sur iPhone, iPad et Android, l'écran
  que le système montre avant l'application prend la même. `display: none` la retire,
  par exemple dans une feuille `sur site` ou `sur macos`.
- Jouée sur iPhone, iPad, Mac, Android, le web et le bureau (une fois par session) ;
  pas encore sur Windows, et le compilateur le dit. Sur Android, ses images sont des
  .png, .jpg ou .webp.

### Les jeux : la scène

Une scène est une zone où l'on dessine, avec ses propres coordonnées. Elle garde
ses proportions et suit la largeur de la page ; ses formes se redessinent quand ce
qu'elles lisent change. Elle sert aussi au dessin libre, sans partie.

```humalis
page "dessin" :
    variable x = 120
    titre "Un soleil"
    scene "ciel" de 400 par 300 avec description "Un soleil au-dessus d'une colline" et fond "#bfe3ff" :
        cercle a x, 90 de rayon 50 avec couleur jaune
        rectangle a 0, 220 de 400 par 80 avec couleur vert
        ligne de 0, 220 a 400, 220 avec couleur "#1d6b2f"
        texte "Bonjour" a 20, 20 avec couleur noir et taille grande
```

- `scene "nom" de 800 par 600 avec description "…" :` : la description est
  obligatoire, comme pour une vidéo ; `fond` est facultatif (transparent sans lui).
- Les formes : `rectangle a x, y de L par H`, `cercle a x, y de rayon r`,
  `ligne de x1, y1 a x2, y2`, `image "heros.png" a x, y de 32 par 32` et
  `texte "…" a x, y`. Pour un rectangle, une image ou un texte, x et y sont le coin
  en haut à gauche ; pour un cercle, le centre. y va vers le bas.
- Les réglages : `avec couleur …` (un nom, ou `"#e63946"`), `avec rotation 30 degres`
  (un nombre seul est lu en degrés), `avec opacite 0,5`, et pour une image
  `avec case etape sur 4` : la case montrée d'une planche de 4 images côte à côte
  (après la dernière, on reprend au début). Un texte prend `avec taille petite`,
  `normale`, `grande` ou `tres_grande`.
- `pour chaque`, `si` et `variable` s'écrivent dans une scène.

### Les jeux : a chaque image

```humalis
type brique :
    x : nombre
    y : nombre
    largeur : nombre
    hauteur : nombre

page "jeu" :
    variable raquette = fiche avec x 350 et y 560 et largeur 100 et hauteur 12
    variable balle = fiche avec x 400 et y 300 et rayon 8 et vx 240 et vy -240
    variable briques = [brique avec x 40 et y 40 et largeur 70 et hauteur 20]
    variable points = 0
    variable en_jeu = vrai
    titre "Casse-briques"
    texte "Points : {points}"
    scene "terrain" de 800 par 600 avec description "Le terrain du casse-briques" et fond "#101820" :
        rectangle a raquette.x, raquette.y de raquette.largeur par raquette.hauteur avec couleur blanc
        cercle a balle.x, balle.y de rayon balle.rayon avec couleur "#ffd23f"
        pour chaque b dans briques :
            rectangle a b.x, b.y de b.largeur par b.hauteur avec couleur rouge
    a chaque image tant que en_jeu est vrai :
        si la touche "gauche" est enfoncee :
            changer raquette.x par raquette.x - 400 * ecart
        changer raquette.x par raquette.x + 400 * axe horizontal de la manette * ecart
        changer balle.x par balle.x + balle.vx * ecart
        changer balle.y par balle.y + balle.vy * ecart
        si balle touche raquette :
            changer balle.vy par -(valeur absolue de balle.vy)
            jouer le son "rebond.wav" avec volume 0,6
        variable cassees = briques qui touchent balle
        changer points par points + nombre de cassees
        changer briques par briques qui ne touchent pas balle
    quand l'utilisateur touche "terrain" :
        changer raquette.x par point.x - 50
```

- `a chaque image :` passe **60 fois par seconde exactement**, sur chaque appareil :
  un écran rapide ne va pas plus vite, un appareil en retard rattrape jusqu'à 5 pas
  par image, puis ralentit. `ecart` vaut le temps d'une image, en secondes (1/60) :
  `x + 300 * ecart` avance de 300 par seconde. Avec `hasard … avec la graine`, une
  partie se rejoue à l'identique sur chaque cible.
- `a chaque image tant que en_jeu est vrai :` s'arrête avec sa condition, et repart
  quand elle redevient vraie. La partie se met en pause quand l'application est
  cachée et s'arrête quand on quitte la page. Une seule par page, au premier niveau,
  dans une page qui a une scène ; elle n'attend jamais (ni requête, ni durée).
- Les touches tenues : `si la touche "gauche" est enfoncee :` (une lettre, un
  chiffre, `espace`, `entree`, `echap`, `tab`, `haut`, `bas`, `gauche`, `droite`,
  `maj`, `controle`, `alt`). Une pression seule reste `quand l'utilisateur appuie sur "espace" :`.
- La manette : `si le bouton "a" de la manette est enfonce :` (boutons `a`, `b`, `x`,
  `y`, `haut`, `bas`, `gauche`, `droite`, `epaule gauche`, `epaule droite`,
  `gachette gauche`, `gachette droite`, `menu`), `axe horizontal de la manette` et
  `axe vertical de la manette` (de -1 à 1, le levier gauche puis la croix ; vers le
  bas, l'axe vertical est positif, comme y). `de la manette 2` pour un deuxième joueur.
- Le doigt (ou la souris) : `quand l'utilisateur touche "terrain" :` quand il se
  pose, et `si l'utilisateur touche "terrain" :` tant qu'il touche ; `point.x` et
  `point.y` donnent sa place, dans les coordonnées de la scène.
- Les collisions : `si balle touche raquette :` (bords compris), `briques qui touchent balle`,
  `briques qui ne touchent pas balle`. Une forme est une fiche qui a `x` et `y`, et
  `largeur` et `hauteur` (un rectangle) ou `rayon` (un cercle).
- Les sons : `jouer le son "rebond.wav"` (plusieurs se superposent ; `avec volume 0,5`),
  `jouer la musique "theme.mp3" en boucle`, `arreter la musique`. Rien ne sonne avant
  le premier geste de la personne. Formats : .wav, .mp3, .m4a, .aac (le .ogg ne se lit
  pas sur iPhone).
- Les jeux sont produits pour le web et le bureau (moteur Humalis), iPhone, iPad et
  Mac, Android et Windows. Le site statique les refuse avec une phrase claire. L'[exemple du casse-briques](../exemples/jeux/casse-briques.humalis)
  joue une partie entière ; `npm run essai:jeux` le joue dans Chromium.

### Les jeux : la caméra, les tuiles et le mouvement

Un monde plus grand que l'écran, une carte faite avec [Tiled](https://www.mapeditor.org),
un héros animé qui court, saute et s'arrête contre les murs :

```humalis
page "plateforme" :
    variable heros = fiche avec x 64 et y 200 et largeur 24 et hauteur 32 et vx 0 et vy 0 et au_sol faux
    variable eclat = 0
    titre "Plateforme"
    scene "niveau" de 640 par 384 avec description "Le héros court sur des plateformes" et fond "#8fd3ff" :
        camera qui suit heros dans un monde de 1920 par 384
        tuiles "niveau1.tmj" a 0, 0
        animation "heros.png" a heros.x, heros.y de 24 par 32 avec cases 1 a 4 a 10 images par seconde
        si eclat est superieur a 0 :
            particules a heros.x, heros.y avec couleur "#ffd23f" et nombre 30 et duree 0,4 seconde
    a chaque image :
        changer heros.vx par 220 * axe horizontal de la manette
        pour chaque doigt sur "niveau" :
            si doigt.x est inferieur a heros.x :
                changer heros.vx par -220
            sinon :
                changer heros.vx par 220
        si heros.au_sol est vrai et la touche "espace" est enfoncee :
            changer heros.vy par -560
            faire vibrer la manette pendant 0,1 seconde
        changer heros.vy par heros.vy + 1400 * ecart
        deplacer heros sans traverser la couche "murs" de "niveau1.tmj"
```

- `camera qui suit heros dans un monde de 4000 par 600` : la scène montre une partie
  du monde, centrée sur la fiche suivie, sans en sortir ; `avec zoom 2` grossit deux
  fois. Une caméra par scène. Toutes les formes, `point` et les doigts sont dans les
  coordonnées du monde.
- `tuiles "niveau1.tmj" a 0, 0` : une carte de Tiled enregistrée en JSON (`.tmj`),
  orthogonale, de taille fixe, ses couches en CSV ou en base 64 sans compression. Elle
  est lue à la compilation : un fichier absent, une couche inconnue ou un format
  compressé sont dits avec la ligne. Ses jeux de tuiles (intégrés ou dans un `.tsj` à
  côté) et leurs images sont recopiés avec les autres médias. Les couches visibles sont
  dessinées dans l'ordre, seulement les tuiles à l'écran.
- `animation "heros.png" a x, y de 24 par 32 avec cases 1 a 4 a 10 images par seconde` :
  une bande d'images côte à côte. Chaque case a les proportions de la taille écrite
  (ici 24 par 32). L'animation compte les pas de la scène, 60 par seconde.
- `particules a x, y avec couleur "orange" et nombre 40 et duree 0,5 seconde` : une
  gerbe quand la ligne apparaît, puis une toutes les « duree » tant qu'elle reste ;
  quand elle disparaît, les particules finissent leur vie. Elles ne touchent rien, et
  leur hasard est le même sur chaque appareil. Par défaut : 20 particules blanches,
  0,5 seconde.
- `deplacer heros sans traverser la couche "murs" de "niveau1.tmj"` : la fiche avance
  de `vx * ecart`, puis de `vy * ecart`, et s'arrête contre les cases pleines de la
  couche, sans jamais en sauter une, même très vite. Contre un mur, sa vitesse sur cet
  axe devient 0 ; si la fiche a un champ `au_sol`, il dit si elle vient de se poser.
  La fiche a `x`, `y`, `vx`, `vy`, et `largeur` et `hauteur` (ou `rayon`).
- `rebondir balle sur raquette` : si elles se touchent, la balle sort par le côté le
  moins enfoncé, et sa vitesse sur cet axe repart dans l'autre sens.
- `pour chaque doigt sur "niveau" :` : chaque doigt posé sur la scène (la souris
  enfoncée compte pour un), avec `doigt.x` et `doigt.y`.
- `faire vibrer la manette pendant 0,2 seconde` (`de la manette 2`) : rien sans
  manette, ni avec une manette qui ne vibre pas.
- L'[exemple de la plateforme](../exemples/jeux/plateforme/plateforme.humalis) réunit
  tout ; `npm run essai:plateforme` le joue dans Chromium.

### Les jeux : la 3d

Une scène en trois dimensions, dessinée par le moteur de rendu de Humalis (WebGL 2 sur le web et le bureau, Metal
sur iPhone, iPad et Mac) : la même image partout. Les modèles viennent d'outils comme Blender, au format glTF.

```humalis
page "garage" :
    materiau "beton" avec couleur "#9a9a96" et metal 0 et rugosite 0,9
    materiau "chrome" avec couleur "#d8d8e0" et metal 1 et rugosite 0,15
    variable voiture = fiche avec x 0 et y 0 et z 0 et largeur 2 et hauteur 1,4 et profondeur 4 et rotation 0
    variable boule = fiche avec x 3 et y 1 et z -4 et rayon 1
    titre "Garage"
    scene 3d "garage" de 800 par 500 avec description "Une voiture rouge dans un garage" et fond "ciel" :
        camera qui suit voiture a 7 metres derriere avec champ de vision 60 degres
        plan a 0, 0, 0 de 40 par 40 avec materiau "beton"
        sphere a boule.x, boule.y, boule.z de rayon boule.rayon avec materiau "chrome"
        modele "voiture.glb" a voiture.x, voiture.y, voiture.z avec rotation 0, voiture.rotation, 0 degres et animation "rouler"
        lumiere du soleil venant de 1, -2, -1 avec intensite 3
        lumiere a 0, 3, -10 avec couleur "orange" et portee 12
        lumiere ambiante 0,25
    a chaque image :
        si la touche "gauche" est enfoncee :
            changer voiture.rotation par voiture.rotation + 120 * ecart
        tourner la camera de axe horizontal de la souris
        si l'utilisateur touche boule :
            jouer le son "choc.wav" depuis boule
```

- `scene 3d "nom" de 800 par 500 avec description "…" :` : des mètres, y vers le haut, z vers soi. `fond "ciel"`
  dessine un ciel dégradé ; une couleur fait un fond uni.
- La caméra : `camera a 0, 2, 8 regardant 0, 0, 0`, ou `camera qui suit voiture a 6 metres derriere` (derrière
  la fiche, selon son champ `rotation` en degrés, un tiers plus haut, avec un lissage) ; `avec champ de vision 60
  degres`, ou `avec focale 35 millimetres` (de 10 à 300 mm sur capteur plein format 36 × 24 mm, exclusive avec `champ
  de vision`) et `ouverture 2,8` (de 1 à 22, qui règle le flou d'arrière-plan). Une par scène ; sans elle, `camera a 0,
  2, 8 regardant 0, 0, 0`. Quand la fiche suivie est celle d'un `personnage`, la caméra vise le haut de son corps,
  selon sa taille, et non ses pieds.
- Les formes : `cube a x, y, z de 1 par 1 par 1`, `sphere a x, y, z de rayon 1`, `plan a x, y, z de 50 par 50`
  (au sol), centrées sur leur place, avec `avec couleur …` ou `avec materiau "…"`, `avec rotation 0, 90, 0
  degres` (en y, puis x, puis z) et `avec echelle 2`.
- Les modèles : `modele "voiture.glb" a x, y, z` (glTF 2.0, un .glb, ou un .gltf avec ses fichiers), lus à la
  compilation avec leurs matériaux, leurs textures, leurs squelettes (déformés sur la carte graphique, jusqu'à 128 os
  par peau) et leurs animations ; `avec animation "rouler"` joue une animation en boucle (un nom écrit en toutes
  lettres inconnu est dit à la compilation). Les options d'animation permettent de glisser d'une pose à une autre
  (`avec animation allure en fondu de 0,25 seconde`), de mélanger deux animations en continu (`avec melange de
  "marcher" et "courir" par facteur`, facteur entre 0 et 1), ou de jouer une animation une seule fois à l'allure
  choisie (`avec animation "saluer" sans boucle et vitesse 1,2`). Les modèles compressés (Draco, meshopt) sont
  refusés avec la phrase à suivre dans Blender. L'[exemple des squelettes](../exemples/jeux/squelette/squelette.humalis)
  montre les trois tournures.
- Les milliers d'objets et les niveaux de détail : `modeles "sapin.glb" selon foret avec portee 250 metres` (ou
  `et modele lointain "sapin-loin.glb" apres 80 metres`) dessine toute une liste de fiches (`x`, `y`, `z`, et
  facultativement `rotation` ou `rx`, `ry`, `rz` et `echelle`) par instanciation sur la carte graphique (un appel
  par modèle et par niveau de détail), avec élagage automatique hors du champ de la caméra et au-delà de `portee`
  (300 mètres par défaut). Les tampons statiques et dynamiques sont séparés pour éviter de renvoyer une liste qui
  ne change pas. Les modèles à squelette ne sont pas instanciés (refusés à la compilation dans `modeles … selon`).
  L'option `modele lointain "tour-loin.glb" apres 100 metres` fonctionne aussi sur un `modele` isolé, avec une marge
  de ±5 % autour du seuil pour éviter tout scintillement. L'[exemple de la forêt](../exemples/jeux/foret/foret.humalis)
  pose plus d'un millier de sapins sur un terrain montagneux avec modèle lointain et ombres du soleil.
- Le monde par morceaux : pour construire un grand monde sans tout garder en mémoire, découpez une `scene 3d` en zones
  (`zone "village" autour de 200, 0, -150 de rayon 180 metres :` suivie de ses formes indentées) ou en fichiers séparés
  (`morceau "foret-nord.hscene" autour de 0, 0, -400 de rayon 240 metres`). Une zone se charge automatiquement dès que la
  caméra (ou la fiche suivie) entre dans son rayon et se décharge au-delà de 115 % de ce rayon (marge d'hystérésis de
  15 % pour éviter les allers-retours), en décodant modèles, terrains et morceaux hors du fil principal et en étalant les
  envois vers la carte graphique pour rester fluide à 60 images par seconde. Au déchargement, les tampons, textures, lots
  d'instances et corps physiques exclusifs à la zone sont libérés sans fuite ; si un corps mobile approche d'une zone qui
  n'a pas encore fini de charger, sa physique est brièvement suspendue pour éviter toute chute à travers un sol manquant.
  Un fichier `.hscene` s'écrit avec la même syntaxe qu'un intérieur de `scene 3d` (formes, modèles, terrains, lumières
  locales et `variable` constantes pour `modeles … selon`), est vérifié et converti en binaire compact `HSCN` à la
  compilation, et porte comme nom de zone son nom de fichier sans `.hscene`. Dans la page ou `a chaque image`, testez
  l'état d'une zone avec `si la zone "village" est chargee :` (ou `n'est pas chargee`). L'[exemple du
  monde](../exemples/jeux/monde/monde.humalis) parcourt plusieurs quartiers reliés dont un morceau `.hscene`.
- Les chemins et la navigation : `navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre` dans une
  `scene 3d` (réglages : `avec pente maximale 45 degres et hauteur de marche 0,4 metre`, ce sont les valeurs par
  défaut) construit à la compilation la carte des endroits où ce marcheur peut aller, depuis le terrain et les formes
  immobiles (celles que la physique voit comme solides) : elle garde une marge de son rayon le long des murs, écarte les
  pentes trop raides et les plafonds trop bas, et franchit les marches assez basses. `chemin depuis sentinelle vers
  voyageur` (deux fiches avec `x`, `y` et `z`) rend la liste des étapes `{ x, y, z }` du plus court chemin : le départ,
  chaque coin à contourner, l'arrivée ; la liste est vide s'il n'y a pas de passage. Seules les formes dont la place se
  connaît à la compilation entrent dans la carte (nombres écrits, calculs, boucles `pour chaque` sur une liste jamais
  changée) ; les autres sont signalées par un avertissement. Chaque morceau `.hscene` a sa propre carte, qui remplace
  celle de la scène autour de lui quand il se charge. Une seule navigation par page. L'[exemple des
  chemins](../exemples/jeux/chemins/chemins.humalis) fait contourner des murs et une colline escarpée à un marcheur.
- Les matériaux : `materiau "nom" avec couleur … et metal 0,9 et rugosite 0,2 et texture "peinture.png"`, dans
  la page ; le métal et la rugosité vont de 0 à 1 (le modèle du glTF). Un matériau peut aussi recevoir une carte de
  relief (`et relief "roche-relief.ktx2"`), une carte de rugosité (`et rugosite "roche-rugosite.ktx2"`), une
  répétition des textures (`et repetition 12`), et des textures compressées au format `.ktx2` (Basis Universal,
  également acceptées dans les modèles `.glb` via `KHR_texture_basisu`). L'option `--compresser-textures` de la
  commande `humalis compile` convertit les textures des matériaux en `.ktx2` à la compilation ; le jeu embarque
  uniquement le transcodeur adapté à la carte graphique de chaque appareil (ASTC, BC7, ETC2 ou repli RGBA8), et
  uniquement si la scène utilise `.ktx2`.
- Ce qui brille, se voit au travers ou se découpe : `et lueur 6` fait briller un matériau de sa propre couleur (une
  enseigne, un écran, de la lave ; de 0, sans lueur, à une vingtaine pour un néon très vif), `et lueur 4 de couleur
  "#3cc8ff"` d'une autre couleur que sa surface ; la lueur s'ajoute à la lumière et les ombres ne la touchent pas.
  `et transparence 0,85` (de 0, opaque, à 1, invisible) fait une vitre : les objets transparents sont dessinés après
  les autres, du plus loin au plus proche, et ne projettent pas d'ombre. `et decoupe` retire les pixels transparents
  de l'image du matériau (feuillage, grillage), sans tri, jusque dans les ombres ; il faut une `texture`. Un terrain
  ne prend pas ces trois réglages.
- Les modèles faits dans Blender arrivent avec tout ce que leur `.glb` porte : la lueur (couleur, image et force
  d'émission), l'ombre des recoins cuite dans une image (occlusion, souvent sur un second jeu d'UV), la découpe
  (alpha « Clip ») et la transparence (alpha « Blend »), les faces vues des deux côtés, et les textures déplacées,
  tournées ou répétées par un nœud Mapping. Un modèle qui n'en a aucun se dessine exactement comme avant, au même
  coût. L'[exemple de l'atelier](../exemples/jeux/atelier/atelier.humalis) réunit les deux, avec le script Blender qui
  fabrique son modèle.
- Les terrains : `terrain "vallee.png" a 0, 0, 0 de 500 par 500 metres et hauteur 80 metres avec materiau "herbe"`
  (ou `et materiau de pente "roche"` pour faire apparaître la roche au-delà de 35° d'inclinaison). L'image est un
  PNG en niveaux de gris (8 ou 16 bits), converti à la compilation en `.hterr` (altitudes et normales précalculées),
  découpé en tuiles multi-niveaux de détail avec jupes anti-fentes et automatiquement solide dans la physique Jolt
  (`HeightFieldShape`). L'altitude exacte en un point se lit par interpolation bilinéaire avec
  `hauteur du terrain "vallee.png" a voyageur.x, voyageur.z` (0 en dehors du terrain). L'[exemple du
  terrain](../exemples/jeux/terrain/terrain.humalis) réunit relief, pente, physique et lecture d'altitude.
- Les lumières : `lumiere du soleil venant de 1, -1, 0,5 avec intensite 3` (la direction où va la lumière),
  `lumiere a x, y, z avec couleur … et portee 10` (8 au plus), `lumiere ambiante 0,2` (sa force, de 0 à 1 : les
  ombres restent noires à 0, et s'effacent près de 1), `projecteur a x, y, z regardant
  x2, y2, z2 avec angle 40 degres et intensite 4 et couleur "#ffe6c4" et portee 18 metres et ombres` (cône orienté :
  `ASpotLight` dans Unreal, `SpotLight3D` dans Godot, cône PBR sur web/bureau/Apple/Android/Windows), et
  `panneau lumineux a x, y, z de 3 par 1,5 regardant x2, y2, z2 avec intensite 3 et couleur "#ffffff" et portee 15
  metres et ombres` (boîte à lumière rectangulaire : `ARectLight` dans Unreal, source étendue dans Godot et sur les
  autres cibles, 8 lumières studio au plus par scène). Sans lumière écrite, un soleil par défaut éclaire la scène.
- Les ombres du soleil : ajoutez `et ombres` (ou `et ombres sur 80 metres`, 60 mètres par défaut) sur `lumiere du
  soleil` pour projeter des ombres en 3 cascades autour de la caméra ; sans `ombres`, le soleil garde son coût
  initial. Ajoutez `sans ombre` à une forme ou un modèle (`cube a 0, 2, 0 de 1 par 1 par 1 avec couleur "#ffd23f"
  sans ombre`) pour qu'il ne projette ni ne reçoive d'ombre.
- Le ciel : dans une `scene 3d` (une ligne par scène), `ciel avec heure 17,5 et nuages 0,4` (heure de 0 à 24,
  nuages de 0 à 1, 0 par défaut) calcule un ciel physique, l'horizon et la teinte ambiante selon l'heure, et règle
  le soleil s'il n'est pas écrit à côté ; `ciel avec image "coucher-soleil.hdr"` convertit un panorama `.hdr`,
  `.png` ou `.jpg` à la compilation en carte cube préfiltrée (`.hciel`) pour le fond et les reflets des matériaux
  métalliques ou lisses.
- Le brouillard : dans une `scene 3d` (une ligne par scène), `brouillard entre 40 et 220 metres` ou `brouillard
  entre 30 et 180 metres avec couleur "#c9d9e8"` fond progressivement les objets lointains entre les deux
  distances (en mètres) ; sans couleur, il reprend la couleur de l'horizon du ciel.

```humalis
page "vallee" :
    materiau "pierre" avec couleur "#8c8d91" et metal 0 et rugosite 0,85
    materiau "cuivre" avec couleur "#d98a4e" et metal 1 et rugosite 0,2
    variable heure_du_jour = 17,5
    titre "Vallée"
    scene 3d "vallee" de 800 par 500 avec description "Une vallée au coucher du soleil avec ombres et brouillard" :
        camera a 0, 4, 12 regardant 0, 1, 0
        ciel avec heure heure_du_jour et nuages 0,4
        lumiere du soleil venant de 1, -2, -1 avec intensite 3 et ombres sur 80 metres
        brouillard entre 30 et 180 metres
        plan a 0, 0, 0 de 120 par 120 avec materiau "pierre"
        cube a -2, 1, 0 de 2 par 2 par 2 avec materiau "pierre"
        sphere a 2, 1, 0 de rayon 1 avec materiau "cuivre"
        cube a 0, 3, -2 de 0,6 par 0,6 par 0,6 avec couleur "#ffd23f" sans ombre
    a chaque image :
        changer heure_du_jour par heure_du_jour + 0,05 * ecart
```

```humalis
page "atelier" :
    materiau "enseigne" avec couleur "#ff3cac" et lueur 6
    materiau "neon" avec couleur "#0c0c0c" et lueur 5 de couleur "#3cc8ff"
    materiau "vitre" avec couleur "#d8ecff" et rugosite 0,05 et transparence 0,85
    materiau "feuille" avec texture "feuille.png" et decoupe
    titre "Atelier"
    scene 3d "atelier" de 800 par 500 avec description "Un atelier le soir, une enseigne allumée derrière une vitrine" :
        camera a 0, 2, 7 regardant 0, 1, 0
        lumiere du soleil venant de -0,4, -1, -0,5 avec intensite 2 et ombres
        lumiere ambiante 0,25
        plan a 0, 0, 0 de 12 par 12 avec couleur "#8a7058"
        cube a 0, 2,5, -3 de 2 par 0,6 par 0,1 avec materiau "enseigne"
        cube a -2,6, 2, -3 de 0,08 par 1,4 par 0,08 avec materiau "neon" sans ombre
        plan a 0, 1, 1,5 de 3 par 2 avec materiau "vitre" et rotation 90, 0, 0 degres
        plan a 2,4, 1,6, -2,9 de 1,4 par 1,4 avec materiau "feuille" et rotation 90, 0, 0 degres
```
- Les collisions : `si voiture touche mur :` compare deux fiches 3d (x, y, z, et largeur, hauteur et profondeur
  centrées, ou rayon). `si l'utilisateur touche voiture :` : un doigt (ou la souris) posé sur la fiche.
- La souris : `axe horizontal de la souris` et `axe vertical de la souris` donnent le mouvement depuis le pas
  d'avant (à peu près en degrés) ; un clic dans la scène capture la souris, Échap la libère ; sur un écran
  tactile, le doigt qui glisse joue la souris. `tourner la camera de …` tourne la caméra, en degrés.
- `jouer le son "moteur.wav" depuis voiture` : la balance et le volume suivent la place de la fiche par rapport
  à la caméra, calculés par Humalis (les mêmes partout).
- Un dessin écrit à la main : `utiliser dessin 3d "Fanion" sur web "./natif/fanion.js" et sur apple
  "./natif/Fanion.swift"` (en haut du fichier), puis `Fanion a 0, 4, -13 avec vent 1` dans la scène. Le fichier du
  web exporte une fonction `Fanion({ gl, vueProjection, camera, modele, temps, reglages })` (WebGL 2) ; celui d'Apple,
  une classe `Fanion: Dessin3dHumalis` qui dessine avec l'encodeur Metal de la scène ; celui d'Android, une classe
  `Fanion : Dessin3dHumalis` qui dessine avec OpenGL ES 3.0, sur le fil du dessin ; celui de Windows, une classe
  `Fanion : Dessin3dHumalis` qui dessine avec le contexte Direct3D 11 de la scène ; pour Godot, `sur godot
  "./natif/fanion.gd"` (un script ou une scène, voir « Les jeux dans Godot »). Les réglages sont des nombres
  (« vent des collines » devient `ventCollines`). Ils sont dessinés après les formes, dans la même passe.
- Produit pour le web et le bureau (WebGL 2), pour iPhone, iPad et Mac (Metal), pour Android (OpenGL ES 3.0) et
  pour Windows (Direct3D 11, par les paquets Vortice, ajoutés seulement quand une page a une scène 3d ; sans carte
  graphique, Windows dessine avec WARP). L'[exemple du garage](../exemples/jeux/garage/garage.humalis) réunit tout ;
  `npm run essai:garage` le joue dans Chromium.

### Les jeux : le rendu réaliste

Une ligne par scène 3d donne une image de cinéma : `rendu realiste`. Elle allume d'un coup le calcul en haute
dynamique et le rendu filmique des couleurs (AgX, celui de Blender : les blancs ne brûlent plus, les ombres gardent
leur détail), l'exposition automatique (l'œil qui s'habitue en sortant d'un tunnel ; une scène d'éclairage ordinaire
garde son exposition), le halo autour des lumières fortes et des lueurs, l'ombre de contact (les recoins et les
objets posés s'assombrissent) et le lissage des bords en escalier. Le tout est adapté à l'appareil : sur un téléphone,
le halo et l'ombre de contact travaillent à demi-résolution, et si l'image ne tient plus 60 images par seconde, la
résolution du rendu baisse un peu (jusqu'à 70 %) avant que l'image ne saccade.

- Les réglages, sur la même ligne : `rendu realiste avec exposition 1,2 et halo 0,6` (l'exposition fixe coupe
  l'automatique ; le halo va de 0 à 1, 0,4 sans réglage) ; `rendu realiste sans halo et sans ombre de contact`
  retire un effet.
- La mise au point, le fond flou des photos : `mise au point sur voiture avec flou 0,4` suit la fiche à chaque image ;
  `mise au point a 12 metres` fixe la distance (`avec flou` de 0 à 1, 0,5 sans réglage).
- L'étalonnage, l'ambiance de couleur d'un film : `etalonnage "soir-dore.cube"` ou `etalonnage "soir-dore.cube" a 60
  %`. La table `.cube` (Blender, DaVinci Resolve et les logiciels photo l'exportent) est convertie à la compilation en
  petite texture 3D.
- `mise au point` et `etalonnage` demandent `rendu realiste` dans la même scène. Sans `rendu realiste`, une scène
  garde exactement son rendu et son coût : une application dont aucune scène ne l'a produit le même code qu'avant.
- `montrer les mesures de la scene` ajoute au bandeau le coût de chaque effet, mesuré par la carte graphique, et la
  résolution du rendu : « Réaliste 90 % · scène 4,1 · contact 0,6 · lissage 0,4 · … ms ».
- Un dessin écrit à la main reçoit l'image en haute dynamique : il écrit une couleur linéaire (`lineaire: true` dans
  son contexte sur le web ; `formatCouleur` vaut `.rgba16Float` sur Apple ; `lineaire` sur Android, `Lineaire` sur
  Windows).
- Sur le web, la scène réaliste demande que la carte sache dessiner en haute dynamique (`EXT_color_buffer_float`) ;
  sur Android, `EXT_color_buffer_half_float`. Sans elle, la scène garde son rendu d'avant et le journal le dit une
  fois. L'[exemple du cinéma](../exemples/jeux/cinema/cinema.humalis) montre la même scène sans et avec.

```humalis
page "vallee" :
    variable voiture = fiche avec x 0 et y 0,5 et z 0 et largeur 2 et hauteur 1 et profondeur 4
    materiau "phare" avec couleur "#fff4d6" et lueur 8
    titre "Vallée"
    scene 3d "vallee" de 960 par 540 avec description "Une voiture au coucher du soleil, phares allumés" :
        rendu realiste avec halo 0,6
        mise au point sur voiture avec flou 0,4
        etalonnage "soir-dore.cube" a 60 %
        ciel avec heure 18,5 et nuages 0,3
        camera a 0, 2, 9 regardant 0, 1, 0
        plan a 0, 0, 0 de 200 par 200 avec couleur "#6b6f55"
        cube a voiture.x, voiture.y, voiture.z de 2 par 1 par 4 avec couleur "#b0141c"
        sphere a -0,7, 0,6, 2,05 de rayon 0,12 avec materiau "phare"
        sphere a 0,7, 0,6, 2,05 de rayon 0,12 avec materiau "phare"
```

### Les jeux : la lumière qui rebondit, l'eau et les rayons du soleil

- `lumiere indirecte`, une ligne par scène 3d : la lumière qui rebondit est calculée à la compilation, dans une grille
  de points de mesure (des sondes). Le dessous d'un toit s'assombrit là où le ciel ne le voit pas, un mur rouge teinte
  le sol à côté de lui, le sol au soleil renvoie la lumière sous une galerie. À l'affichage, elle ne coûte presque rien
  (quatre lectures de texture par pixel) : elle marche sur un téléphone. Les formes immobiles la font ; celles qui
  bougent la reçoivent (un avertissement nomme les formes laissées de côté). Elle remplace l'ambiance automatique ;
  une `lumiere ambiante` écrite reste ajoutée par-dessus.
- `lumiere indirecte qui suit le soleil` : la lumière suit l'heure du ciel (`ciel avec heure …`), quand l'heure change
  pendant la partie. Une heure qui change sans « qui suit le soleil » est aussi suivie : la lumière est calculée à
  plusieurs heures et mêlée à l'affichage. Avec « qui suit le soleil », la carte graphique recalcule les rebonds pendant
  la partie, une tranche de sondes par image (WebGPU sur le web, Metal sur Apple, OpenGL ES 3.1 sur Android, Direct3D
  11 au niveau 11_0 sur Windows) ; une carte plus ancienne mêle les heures calculées à la compilation.
- `reflets a 0, 2, -2 dans 12 par 4,2 par 4 metres` : un lieu de reflets. Dans cette boîte, les matériaux lisses
  (`metal`, faible `rugosite`) reflètent ce qui les entoure (la galerie, les piliers) au lieu du ciel. Le lieu est
  photographié au début, à l'arrivée des modèles et quand l'heure du ciel change d'un quart d'heure. Avec
  `rendu realiste`, sur un ordinateur, s'ajoutent les reflets à l'écran : ce que la caméra voit déjà (une banquette, un
  pilier) se reflète exactement dans le sol, et le lieu complète ce qui sort de l'image.
- `eau a 0, 0, -200 de 400 par 400 avec vagues 0,3`, une forme comme `plan` : des vagues animées (de 0, un miroir, à 1,
  une mer agitée), le reflet du ciel, le fond qui se voit près du bord et se fond dans la couleur de l'eau au large
  (`avec couleur "#2f6f73" et vagues 0,1`), l'écume là où l'eau touche une forme. L'eau n'est pas solide.
- `brouillard entre 20 et 160 metres avec rayons du soleil` : les rayons qui passent entre les ombres (des arbres, une
  fenêtre) dans le brouillard. Ils demandent les ombres du soleil (`… et ombres`).
- Sans ces lignes, une scène garde exactement son rendu et son coût. Avec de l'eau ou des rayons et sans
  `rendu realiste`, la scène est dessinée hors écran puis recopiée (l'eau voit son fond, les rayons la profondeur).
  L'[exemple du patio](../exemples/jeux/patio/patio.humalis) montre la même scène sans et avec la lumière indirecte.

```humalis
page "patio" :
    titre "Patio"
    scene 3d "patio" de 960 par 540 avec description "Un patio au soleil du soir, un bassin et une galerie" :
        lumiere indirecte
        ciel avec heure 17,5 et nuages 0,2
        lumiere du soleil venant de 0,7, -0,55, 0,45 avec intensite 3 et ombres sur 30 metres
        brouillard entre 12 et 120 metres avec rayons du soleil
        camera a 7, 3,2, 9 regardant 0, 1,2, -1
        plan a 0, 0, 0 de 24 par 24 avec couleur "#d9cbb3"
        cube a -6, 2, 0 de 0,4 par 4 par 8 avec couleur "#c0392b"
        cube a 0, 4,1, -2 de 12 par 0,2 par 4 avec couleur "#f2efe8"
        reflets a 0, 2, -2 dans 12 par 4,2 par 4 metres
        eau a 3,5, 0,3, 4,5 de 5 par 2,8 avec couleur "#2f6f73" et vagues 0,08
```

- Avec `montrer les mesures de la scene`, une ligne « Effets » dit le coût de ces effets, mesuré par la carte graphique :
  « Effets · eau 0,1 · rayons 0,2 · indirecte 0,4 ms · capture 0,6 ms ». La capture d'un lieu de reflets est à part, car
  elle ne revient pas à chaque image. Avec `rendu realiste`, la ligne « Réaliste » donne aussi les reflets à l'écran.

### Les jeux : les matières fines et le vent

- Quatre réglages de `materiau` donnent les matières qu'on voit dans les vitrines :
  - `et vernis 1` : une seconde couche brillante (une carrosserie, un meuble laqué), de 0 à 1 ; elle reflète le ciel,
    les lieux de reflets et la lumière indirecte, et assourdit un peu la couleur du dessous ;
  - `et transparence 1 et refraction 1,5` : le verre ou l'eau tord ce qu'on voit derrière ; l'indice va de 1 à 3 (eau
    1,33, verre 1,5, diamant 2,4) et demande la transparence ;
  - `et velours 0,8` : la lueur douce au bord des tissus, de 0 à 1, teintée de la couleur du matériau ;
  - `et translucidite 0,5` : la lumière qui traverse une feuille, la peau ou la cire, de 0 à 1.
- Un modèle exporté de Blender les apporte aussi : la couche « Coat » (vernis), « Transmission » et l'indice (verre),
  « Sheen » (velours), la transmission diffuse (translucidité) ; l'épaisseur du volume teinte ce qui traverse.
- `vent venant de 1, 0, 0,3 avec force 0,4`, une ligne par scène 3d : le vent plie les modèles `avec feuillage`
  (`modeles "sapin.glb" selon arbres avec feuillage`, `modele "buisson.glb" a 2, 0, 1 avec feuillage`) et oriente les
  vagues de l'eau. La direction est ramenée sur le sol ; la force va de 0 (calme) à 2 (tempête). Le pied d'un modèle
  ne bouge pas, sa cime bouge le plus ; des couleurs de sommet peintes dans Blender (le rouge) règlent ce qui plie.
  Les ombres plient avec lui.
- La translucidité est approchée : la lumière enveloppe la forme et ressort vers la caméra, atténuée par l'épaisseur ;
  il n'y a pas de vraie diffusion sous la surface (le flou de la peau). Le vernis garde une rugosité fine (0,03) ;
  celle d'un modèle de Blender vient de sa couche « Coat ». La réfraction lit la scène déjà dessinée, décalée à
  l'écran : un verre ne voit pas un autre verre derrière lui (il le voit simplement mêlé), ce qui sort de l'image est
  remplacé par son bord, et une vue de dessus garde le simple mélange de la transparence.
- Sans ces réglages, un matériau garde son rendu et son coût ; une application qui n'en emploie aucun produit le même
  code qu'avant.

```humalis
page "vitrine" :
    variable arbres = [fiche avec x -6 et y 0 et z -4, fiche avec x 6 et y 0 et z -5]
    materiau "carrosserie" avec couleur "#b0141c" et metal 0,6 et rugosite 0,4 et vernis 1
    materiau "verre" avec couleur "#ffffff" et rugosite 0 et transparence 1 et refraction 1,5
    materiau "fauteuil" avec couleur "#3b1f5c" et velours 0,8
    materiau "feuille" avec couleur "#5f8f3a" et translucidite 0,5
    titre "Vitrine"
    scene 3d "vitrine" de 960 par 540 avec description "Une voiture vernie, un verre, un fauteuil de velours et des sapins au vent" :
        camera a 0, 2,5, 9 regardant 0, 1, 0
        lumiere du soleil venant de 0,6, -1, 0,4 avec intensite 3 et ombres sur 40 metres
        vent venant de 1, 0, 0,3 avec force 0,4
        plan a 0, 0, 0 de 30 par 30 avec couleur "#d9cbb3"
        cube a -2, 0,6, 0 de 3 par 1,2 par 1,6 avec materiau "carrosserie"
        sphere a 1,5, 0,8, 1 de rayon 0,8 avec materiau "verre"
        cube a 3,5, 0,5, -1 de 1,2 par 1 par 1,2 avec materiau "fauteuil"
        modeles "sapin.glb" selon arbres avec feuillage
```

### Les jeux : séquences cinématographiques

Dans une page qui contient une `scene 3d`, un ou plusieurs blocs `sequence` décrivent une mise en scène découpée en
plans chronologiques : déplacements de caméra, changements de focale, heure du ciel, mise au point, mouvements
d'objets et fondus au noir. Un lecteur déterministe (temps virtuel à 60 pas par seconde) rejoue la séquence en aperçu
temps réel sur toutes les cibles (web, bureau, Apple, Android, Windows et Godot) : mêmes positions de caméra et mêmes
focales partout.

- La caméra cinéma (sur `camera` dans la scène ou dans un plan) : `avec focale 35 millimetres` (entre 10 et 300 mm,
  convertie en angle de champ vertical exact `2 · atan(12 / f)` ; incompatible avec `champ de vision`) et `ouverture 2,8`
  (entre 1 et 22).
- Déclaration d'une séquence dans la page : `sequence "visite" de 1920 par 1080 a 24 images par seconde :` (taille
  bornée à 7680 × 4320, cadence entre 1 et 120 images par seconde), suivie facultativement de `qualite apercu` /
  `qualite film` / `qualite cinema`, de `musique "theme.wav" avec volume 0,7 et fondu de 1 seconde` et d'une suite de
  blocs `plan "nom" de D a F secondes :`. Deux plans qui se chevauchent sont refusés à la compilation, ainsi qu'un
  fondu plus long que le plan.
- Dans un plan :
  - caméra : `deplacer camera de x1, y1, z1 vers x2, y2, z2 regardant …` (un point `x, y, z` ou une fiche),
    `deplacer camera sur chemin parcours regardant …` (liste d'au moins deux points interpolée en courbe Catmull-Rom),
    ou `tourner camera autour de cible a R metres et hauteur H metres de A1 a A2 degres` ; courbe `avec courbe douce`
    (par défaut) ou `avec courbe lineaire` ;
  - optique et ambiance : `regler focale a 85 millimetres` (avec facultatif `et ouverture a 2,8`),
    `animer focale de 35 vers 85 millimetres`, `animer heure du ciel de 16,5 vers 18,5`,
    `animer exposition de 0,8 vers 1,4`, `mise au point sur cible` ou `animer mise au point de 4 vers 12 metres` ;
  - objets et transitions : `deplacer cible de … vers …`, `tourner cible de … vers … degres`,
    `jouer animation "phares" sur cible a 5,5 secondes` (vérifiée sur le `.glb` quand il est ancré sur `cible`),
    `fondu depuis noir pendant 0,8 seconde` et `fondu vers noir pendant 1 seconde`.
- Sans événement `jouer la sequence`, la première séquence démarre à l'ouverture de la page pour prévisualiser les
  cadrages ; avec `jouer la sequence "visite"` dans un événement (bouton, chargement, etc.), elle se lance à la demande.

```humalis
page "visite" :
    variable voiture = fiche avec x 0 et y 0 et z 6 et rotation 0
    variable parcours = [fiche avec x 5 et y 2 et z 10, fiche avec x 10 et y 3 et z 12, fiche avec x 16 et y 4 et z 16]
    titre "Visite"
    bouton "Rejouer"
    scene 3d "cour" de 960 par 540 avec description "Une cour et un véhicule filmés en séquence" :
        rendu realiste
        ciel avec heure 16
        camera a 0, 2, 14 regardant 0, 1, 0 avec focale 35 millimetres et ouverture 2,8
        plan a 0, 0, 0 de 40 par 40 avec couleur "#d9cbb3"
        cube a voiture.x, voiture.y, voiture.z de 2 par 1,2 par 4 avec couleur "#c0392b"
    sequence "visite" de 1920 par 1080 a 24 images par seconde :
        qualite cinema
        plan "approche" de 0 a 5 secondes :
            deplacer camera de 0, 2, 14 vers 6, 3, 10 regardant voiture avec courbe douce
            animer focale de 35 vers 50 millimetres
            animer heure du ciel de 16 vers 18
            mise au point sur voiture
            fondu depuis noir pendant 0,5 seconde
        plan "travelling" de 5 a 9 secondes :
            deplacer camera sur chemin parcours regardant voiture avec courbe douce
            deplacer voiture de 0, 0, 6 vers 4, 0, 6 avec courbe lineaire
        plan "orbite" de 9 a 12 secondes :
            tourner camera autour de voiture a 8 metres et hauteur 2,5 metres de -30 a 90 degres avec courbe douce
            regler focale a 85 millimetres et ouverture a 2,8
            tourner voiture de 0, 0, 0 vers 0, 45, 0 degres avec courbe douce
            fondu vers noir pendant 0,5 seconde
    quand l'utilisateur clique sur "Rejouer" :
        jouer la sequence "visite"
```

### Les jeux : la physique

Dans une scène 3d, des corps qui tombent, se heurtent, roulent et rebondissent, une voiture sur ses roues, un
personnage qui marche et monte les marches. La physique est celle de Jolt, la même sur chaque appareil.

```humalis
page "garage" :
    variable voiture = fiche avec x 0 et y 0 et z 0 et largeur 2 et hauteur 1,4 et profondeur 4 et rotation 0
    variable mur = fiche avec x 0 et y 1,5 et z -14 et largeur 20 et hauteur 3 et profondeur 1
    variable caisses = [fiche avec x 0 et y 2 et z 9, fiche avec x 0,1 et y 4 et z 9]
    variable heurts = 0
    titre "Garage"
    scene 3d "garage" de 800 par 500 avec description "Une voiture et des caisses" et fond "ciel" et gravite 9,81 :
        camera qui suit voiture a 7 metres derriere sans traverser les murs
        plan a 0, 0, 0 de 60 par 60 avec couleur gris
        cube a mur.x, mur.y, mur.z de mur.largeur par mur.hauteur par mur.profondeur avec couleur "#b5533c"
        vehicule a voiture.x, voiture.y, voiture.z avec modele "voiture.glb" et masse 1200 et 4 roues de rayon 0,35
        pour chaque caisse dans caisses :
            cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec masse 15 et rebond 0,2 et frottement 0,8
    a chaque image :
        variable gaz = 0
        si la touche "haut" est enfoncee :
            changer gaz par 1
        conduire voiture avec acceleration gaz et direction axe horizontal de la manette
        si voiture touche mur :
            changer heurts par heurts + 1
```

- `avec masse 10` (en kilogrammes) fait d'un cube, d'une sphère ou d'un modèle un corps qui bouge : sa place s'écrit
  `caisse.x, caisse.y, caisse.z`, et Humalis la réécrit dans la fiche à chaque image (avec `vitesse_x`, `vitesse_y`,
  `vitesse_z` et `rotation`, le cap en degrés, si la fiche les a). Pour des corps répétés, `pour chaque caisse dans
  caisses :` réécrit la liste. Un corps se dessine tourné comme il roule.
- Sans masse, les cubes, sphères, plans et modèles de la scène sont immobiles et solides ; un modèle avec masse prend
  son enveloppe, sans masse ses triangles. Une forme dessinée à la place d'un corps (`heros.y + 0,9`) le suit sans le
  heurter.
- `et rebond 0,3` (0 sans lui, 1 sans perte) et `et frottement 0,8` (0,5 sans lui). La scène : `et gravite 1,62`, en
  m/s² (9,81 sans elle ; 0 pour l'espace).
- `pousser caisse de 0, 6, 0` ajoute cette vitesse d'un coup, en m/s ; `appliquer une force de 0, 0, -20 a caisse`
  pousse pendant l'image, en newtons.
- `vitesse de caisse` : sa vitesse, en m/s. `si caisse touche mur :` devient un vrai contact quand les deux fiches
  sont des corps.
- `ce que touche le rayon depuis voiture vers 0, -1, 0 sur 2 metres` : une fiche `touche`, `distance`, `x`, `y`,
  `z` ; le corps d'où part le rayon est ignoré.
- `vehicule a … avec modele "voiture.glb" et masse 1200 et 4 roues de rayon 0,35` : la caisse est la boîte de la
  fiche (largeur, hauteur, profondeur, roues comprises), le modèle se dessine à sa place. `conduire voiture avec
  acceleration A et direction D et frein F` vaut pour l'image (chacun de -1 à 1 ; la direction -1 tourne à gauche) ;
  repartir en arrière freine d'abord.
- `personnage a heros.x, heros.y, heros.z de 1,8 metres` : sa place est celle de ses pieds. `deplacer heros de dx, 0,
  dz` est son pas pour cette image : il glisse le long des murs, monte les marches et les pentes douces ;
  `heros.au_sol` dit s'il est posé, et `pousser heros de 0, 5, 0` le fait sauter. Il ne se dessine pas : un modèle
  ou un cube placé à `heros.x, heros.y, heros.z` le montre.
- `camera qui suit voiture a 7 metres derriere sans traverser les murs` : l'œil s'arrête devant ce qui est immobile
  et solide ; trop près, il monte au-dessus de la fiche suivie et regarde vers le bas.
- Humalis écrit en tête de `a chaque image` le pas de la physique (1/60 de seconde) puis la relecture des corps ; il
  ajoute `a chaque image` s'il manque.
- Produit pour le web et le bureau (Jolt par le paquet jolt-physics, en WebAssembly, chargé seulement quand une page
  a de la physique), pour iPhone, iPad et Mac et pour Android (les sources de Jolt 5.7.0, téléchargées une fois à la
  compilation, vérifiées et gardées dans le cache de Humalis, puis compilées dans le projet) et pour Windows (le
  paquet JoltPhysicsSharp). L'[exemple du garage](../exemples/jeux/garage/garage.humalis) et celui de
  l'[escalier](../exemples/jeux/escalier/escalier.humalis) réunissent tout.

### Les jeux : le son 3d

Dans une scène 3d, les sons ont une place. On les entend depuis la caméra : plus fort de près, à gauche ou à
droite, plus aigu quand ils approchent, plus sourds derrière un mur.

```humalis
page "clairiere" :
    variable promeneur = fiche avec x 0 et y 0 et z 6
    variable voiture = fiche avec x 60 et y 0,7 et z -30 et largeur 2 et hauteur 1,4 et profondeur 4
    variable cloche = fiche avec x -6 et y 2,5 et z -2 et rayon 0,5
    titre "Clairière"
    scene 3d "clairiere" de 800 par 500 avec description "Une rivière derrière un mur, une voiture qui passe, une cloche" et fond "ciel" et gravite 9,81 :
        camera a promeneur.x, 1,7, promeneur.z regardant promeneur.x, 1,7, promeneur.z - 1
        acoustique "foret" avec murs qui etouffent le son
        plan a 0, 0, 0 de 200 par 200 avec couleur "#5d8a45"
        cube a 6, 1,5, -7 de 6 par 3 par 0,6 avec couleur "#8c8d91"
        son "riviere.wav" a 12, 0, -20 en boucle avec portee 40 metres et volume 0,7
        cube a voiture.x, voiture.y, voiture.z de 2 par 1,4 par 4 avec couleur "#c0392b"
        son "moteur.wav" sur voiture en boucle avec portee 60 metres
        sphere a cloche.x, cloche.y, cloche.z de rayon cloche.rayon avec couleur "#c9a227"
    a chaque image :
        changer voiture.x par voiture.x - 18 * ecart
        si la touche "espace" est enfoncee :
            jouer le son "cloche.wav" depuis cloche
```

- `son "riviere.wav" a 12, 0, -20 en boucle` : une source placée, qui joue tant que la ligne est là ; dans un `si`,
  elle s'éteint en un fondu de 50 millisecondes quand la condition devient fausse. `son "moteur.wav" sur voiture en
  boucle` suit la fiche (son `x`, son `y`, son `z`).
- `avec portee 40 metres` : au-delà, on ne l'entend plus (50 mètres par défaut) ; le son baisse avec la distance,
  sans saut. `et volume 0,7` : de 0 (muet) à 1 (plein). Le fichier est un `.wav` ou un `.mp3`.
- Une source qui bouge vite change de hauteur (l'effet Doppler), calculé par Humalis à partir des vitesses de la
  source et de la caméra, borné pour rester naturel.
- `acoustique "grotte"` : l'écho du lieu, un par scène (`exterieur`, `foret`, `salle`, `couloir`, `grotte`,
  `cathedrale`) ; `avec reverberation 0,7` règle sa force, de 0 à 1. Changer d'acoustique glisse en une seconde.
- `avec murs qui etouffent le son` : un mur solide entre la caméra et une source rend le son plus sourd et plus
  faible. Les murs viennent de la physique : la scène a besoin de la gravité.
- `jouer le son "cloche.wav" depuis cloche` : un son court, placé à la fiche (qui a `x`, `y`, `z` et `rayon`),
  joué une fois.
- Rien ne sonne avant le premier geste de la personne sur le web. Quand l'application passe en arrière-plan, le son
  s'arrête et reprend à son retour.
- Produit pour le web et le bureau (Web Audio : `PannerNode` en HRTF, réverbération par convolution), et pour
  iPhone, iPad, Mac, Android et Windows (miniaudio 0.11.25, licence MIT-0 : ses sources sont téléchargées une fois à
  la compilation, vérifiées par leur empreinte et gardées dans le cache de Humalis ; sur Windows, le paquet
  Hexa.NET.MiniAudio). L'[exemple de la clairière](../exemples/jeux/son/son.humalis) réunit tout.

---

### Les jeux : le décor préparé dans l'éditeur de scène

Un village, une forêt, une arène se préparent à la souris, puis le programme les pose et lit leurs repères :

```humalis
page "village" :
    variable depart = repere "depart" dans "village.hscene"
    variable voyageur = fiche avec x depart.x et y 0 et z depart.z
    titre "Le village"
    scene 3d "village" de 960 par 540 avec description "Un village et un bois, un voyageur à l'entrée" :
        camera a voyageur.x + 14, 11, voyageur.z + 18 regardant voyageur.x, 1, voyageur.z
        decor "village.hscene"
        decor "bois.hscene" a 60, 0, -30
        cube a voyageur.x, 0,7, voyageur.z de 0,6 par 1,4 par 0,4 avec couleur "#2f6db5"
```

- `decor "village.hscene"` pose tout le fichier dans la scène 3d, toujours chargé (pas de zone : pour charger un
  fichier seulement à l'approche, c'est `morceau "…" autour de …`). `decor "bois.hscene" a 60, 0, -30` le pose ailleurs
  (des nombres écrits) ; un même fichier peut être posé à plusieurs places. Il est vérifié et converti à la compilation,
  ses modèles avec lui, et embarqué sur le web, le bureau, l'iPhone, l'iPad, le Mac, Android et Windows.
- Un fichier `.hscene` est un texte aux mêmes lignes que l'intérieur d'une `scene 3d` (formes, modèles, `modeles …
  selon` avec la liste écrite dans le fichier, terrains, lumières), avec des commentaires `#`. Il y ajoute ses
  repères, des points nommés et invisibles : `repere "depart" a 0, 0, 22 avec rotation 180 degres` (la rotation, un
  seul angle autour de la verticale, est facultative). Un repère ne se pose que dans un `.hscene`.
- `repere "depart" dans "village.hscene"` rend la fiche `x`, `y`, `z`, `rotation` du repère, lue à la compilation :
  sa place dans le monde, décalage du `decor` compris (60, 0, -30 pour un repère posé à l'origine du bois). Un fichier
  posé à deux places ne donne pas ses repères : on ne saurait pas lequel. Un repère introuvable est refusé, avec les
  noms qui existent.
- `humalis editer village.humalis` ouvre l'éditeur de scène dans le navigateur, sur la machine locale. Il montre
  chaque `.hscene` que le jeu pose avec le vrai moteur 3d, dans la lumière, le ciel et les matériaux du jeu, sur son
  sol : on y pose des modèles du dossier, des cubes, sphères, plans, lumières et repères, on les déplace au sol, les
  monte, les tourne, les met à l'échelle, les duplique ou les supprime (à la souris ou dans les champs), on annule.
  Ctrl+S enregistre : seuls les nombres touchés changent dans le texte, les commentaires et l'ordre des lignes
  restent, et le jeu servi à côté (comme par `humalis lancer`) se recharge. Un décor posé par le jeu qui n'existe pas
  encore est créé. Une place écrite avec un calcul reste verrouillée (elle se change à la main). Aucun compte, rien en
  ligne : la page ne répond qu'à `localhost`, et seuls les `.hscene` du jeu s'écrivent.
- L'éditeur assemble une scène ; les modèles, textures et cartes d'altitudes se font dans Blender, Krita et les
  autres outils. L'[exemple du village](../exemples/jeux/village/village.humalis) pose deux décors et fait marcher un
  voyageur de repère en repère.

---

### Les jeux : l'interface par-dessus la scène

Un score, une barre de vie, un bouton pause ou une mini-carte restent fixes à l'écran pendant que la scène bouge :
on les écrit dans un bloc `par-dessus la scene :`, à l'intérieur de la scène (2d ou 3d), une fois.

```humalis
page "course" :
    variable voiture = fiche avec x 0 et y 0 et z 0 et largeur 2 et hauteur 1,4 et profondeur 4 et rotation 0
    variable tour = 1
    variable vie = 80
    variable en_pause = faux

    titre "Course"
    scene 3d "course" de 960 par 540 avec description "Une voiture sur un circuit" :
        camera qui suit voiture a 7 metres derriere
        plan a 0, 0, 0 de 200 par 200 avec couleur "#4f7a3a"
        cube a voiture.x, 0,5, voiture.z de 2 par 1 par 4 avec couleur rouge
        par-dessus la scene :
            texte "Tour {tour} sur 3" en haut a gauche avec taille grande
            progression vie avec maximum 100 et description "Vie" en haut a droite
            bouton "Pause" en bas a droite
            vue de dessus de 160 par 160 en bas a gauche qui suit voiture
            si en_pause est vrai :
                texte "En pause" au centre avec taille tres_grande

    quand l'utilisateur clique sur "Pause" :
        changer en_pause par vrai
```

- Le bloc contient des **éléments de page ordinaires** (`texte`, `titre`, `sous-titre`, `bouton`, `image`,
  `icone`, `progression`, `badge`, `compteur`, `etoiles`, `chargement`, `avatar`) avec leurs options et leurs
  événements habituels, et des `si`. Ils ne bougent pas avec la caméra et restent de vrais éléments : lus par
  VoiceOver, TalkBack et les lecteurs d'écran, atteints au clavier.
- Chaque élément dit sa place, à la fin de la ligne ou juste après son texte : `en haut a gauche`, `en haut`,
  `en haut a droite`, `a gauche`, `au centre`, `a droite`, `en bas a gauche`, `en bas`, `en bas a droite`. Deux
  éléments à la même place s'empilent du bord vers le centre (en bas, le premier écrit est au bord). Une marge sépare
  les éléments du bord, et la zone sûre de l'écran (encoche, coins arrondis) est respectée. Les places ne
  s'écrivent que dans ce bloc.
- `vue de dessus de 160 par 160 en bas a gauche` pose une mini-carte : une seconde caméra vue d'en haut, dessinée
  dans une case dont la taille est en unités de la scène (elle grandit avec la scène). Dans une scène 3d,
  `qui suit voiture` la centre sur une fiche et `avec hauteur 120 metres` règle ce qu'elle montre (sans elle, de quoi
  voir toutes les formes posées) ; le nord est en haut. Dans une scène 2d, elle montre toute la scène (ou le monde de
  la caméra qui suit), avec un cadre blanc autour de ce que voit la caméra.
- La vue de dessus est une passe de plus par image, allégée : sans ombres, sans ciel ni brouillard, avec le niveau de
  détail le plus grossier des terrains.
- Produit pour le web et le bureau (éléments HTML au-dessus du canevas), Apple (`.overlay` au-dessus de la vue
  Metal), Android (`Box` au-dessus de la `GLSurfaceView`) et Windows (grille WPF au-dessus de la scène). L'[exemple
  de la course](../exemples/jeux/interface/interface.humalis) réunit score, barre de vie, bouton pause, boutons pour
  changer de voie et mini-carte qui suit la voiture.

### Les jeux : mesures de la scène et profileur

Pour observer la fluidité d'une scène (2d ou 3d) et adapter les réglages en cours de partie, on écrit
`montrer les mesures de la scene` dans la scène et on lit `mesures de la scene` dans `a chaque image` (ou un événement).

```humalis
page "course" :
    variable voiture = fiche avec x 0 et y 0 et z 0 et largeur 2 et hauteur 1 et profondeur 4
    variable qualite = 3
    titre "Course"
    scene 3d "course" de 960 par 540 avec description "Une voiture sur un circuit" :
        montrer les mesures de la scene
        camera qui suit voiture a 7 metres derriere
        plan a 0, 0, 0 de 200 par 200 avec couleur "#4f7a3a"
        cube a voiture.x, 0,5, voiture.z de 2 par 1 par 4 avec couleur rouge
    a chaque image :
        variable perf = mesures de la scene
        si perf.images_par_seconde est inferieur a 30 et qualite est superieur a 1 :
            changer qualite par qualite - 1
```

- `montrer les mesures de la scene` affiche un bandeau discret et accessible (lisible par les lecteurs d'écran, qui
  laisse passer les clics et les touchers) : images par seconde, durée d'image (ms), temps logique Humalis, temps
  physique, temps de dessin, appels de dessin, triangles, mémoire des textures et corps actifs. Il choisit en haut à
  droite par défaut, ou la première place libre si `par-dessus la scene` l'occupe déjà.
- `mesures de la scene` (ou `mesures de la scene "nom"` quand la page a plusieurs scènes) rend une fiche à huit champs,
  mise à jour une fois par image sur une moyenne glissante d'une demi-seconde (500 ms) : `images_par_seconde`,
  `duree_ms`, `logique_ms`, `physique_ms`, `dessin_ms`, `appels`, `triangles`, `textures_mo`.
- L'option `--mesurer` de `humalis compile` et `humalis lancer` active le bandeau sur toutes les scènes sans modifier le
  fichier. Sans la phrase ni `--mesurer`, aucun compteur n'est compilé : coût nul.
- Sur les quatre plateformes, chaque champ garde le même sens (un champ qu'une plateforme ou une scène 2d ne mesure pas
  vaut `0`) :
  - **Web et bureau** (Canvas 2D / WebGL 2 + Jolt WASM) : toutes les valeurs sont mesurées (en 2d, `triangles` et
    `physique_ms` valent `0`).
  - **Apple** (SwiftUI / Metal + Jolt) : temps, appels, triangles, mémoire réelle des textures Metal (`allocatedSize`) ;
    en 2d, `triangles`, `textures_mo` et `physique_ms` valent `0` ; corps actifs comptés sur les corps mobiles synchronisés.
  - **Android** (Compose / OpenGL ES 3.0 + Jolt) : temps, appels, triangles, estimation mémoire des textures GLES 3.0 ;
    en 2d, `triangles`, `textures_mo` et `physique_ms` valent `0` ; corps actifs comptés sur les corps mobiles synchronisés.
  - **Windows** (WPF / Direct3D 11 + JoltSharp) : temps, appels, triangles, estimation mémoire des textures Direct3D 11,
    corps actifs Jolt (`IsActive`) ; en 2d, `triangles`, `textures_mo` et `physique_ms` valent `0`.
- `humalis profiler jeu.humalis --cible web --duree 15` ouvre le jeu dans Chromium sans tête pendant la durée choisie,
  enregistre chaque image et écrit un rapport en français : images au-dessus de 16,6 ms, lignes Humalis les plus
  coûteuses (rattachées par les cartes de sources), modèles les plus lourds en triangles et textures les plus lourdes.
  L'[exemple de mesures](../exemples/jeux/mesures.humalis) montre comment baisser la densité dès que l'image ralentit.

### Les jeux : les parties et les succès locaux

Sauvegarde une fiche entière dans un emplacement nommé. Ses champs peuvent contenir des nombres, des textes, des booléens, des listes et d’autres fiches. Le jeu garde la date de l’écriture en UTC et le numéro de format. La version vaut 1 par défaut. Choisis un nouveau numéro quand tu changes le format, et lis-le avant de reprendre une ancienne partie.

```humalis
programme :
    variable etat = fiche avec score 12 et objets ["carte", "boussole"]
    sauvegarder etat dans la partie "départ" avec version 2

    si la partie "départ" existe :
        afficher version de la partie "départ"
    essayer :
        charger la partie "départ" dans etat
    si erreur :
        afficher raison

    pour chaque emplacement dans parties sauvegardees :
        afficher "{emplacement.nom} : {emplacement.date}, version {emplacement.version}"
    supprimer la partie "départ"

    succes "balise" titre "Balise" avec description "Trouver le passage"
    debloquer le succes "balise"
    si le succes "balise" est debloque :
        pour chaque obtenu dans succes debloques :
            afficher obtenu.titre
```

Si la partie manque ou que sa somme de contrôle est fausse, `charger` laisse la variable intacte. `essayer` permet d’afficher le message ou de continuer. Le test d’existence et la liste ne retiennent que les sauvegardes lisibles. Chaque succès débloqué apparaît avec son `nom`, son `titre` et sa `description`. Les succès restent disponibles après fermeture du jeu.

Ces phrases s’emploient dans un programme, une page ou une scène. Dans une page ou une scène, place une sauvegarde dans l’événement qui doit la déclencher, par exemple un clic sur « Sauvegarder ». Une action de sauvegarde écrite directement dans la vue s’exécute à l’ouverture. Les données restent sur l’appareil, sans compte. Le web et le bureau utilisent `localStorage`. Sur Apple, Android et Windows, un dossier `sauvegardes` se trouve respectivement dans Application Support, les fichiers de l’application et LocalApplicationData. Les programmes Node et C natif utilisent un dossier `sauvegardes` à côté du programme.

### Les jeux : le multijoueur

Deux à seize joueurs se retrouvent dans un **salon**, servi par votre propre serveur Humalis. Chacun partage son état
(sa position, ce qu'il veut) et voit les autres bouger sans saccade ; les événements (un tour fini, un signe) arrivent à
tous, dans l'ordre.

```humalis
serveur "course" :
    salon "circuit" jusqu'a 4 joueurs a 20 envois par seconde
    quand un joueur rejoint "circuit" :
        envoyer evenement "arrivee" avec fiche avec nom joueur.nom au salon
    quand un evenement "tour" arrive dans "circuit" :
        si evenement.temps est inferieur a 20 :
            refuser "temps impossible"
        envoyer evenement "tour-valide" avec fiche avec nom joueur.nom et temps evenement.temps au salon

page "course" :
    variable moi = fiche avec x 400 et y 300 et rotation 0
    variable code_salon = ""
    variable nouvelles = ""
    titre "Course"
    scene "piste" de 800 par 600 avec description "La piste et les autres pilotes" :
        pour chaque j dans joueurs du salon :
            cercle a j.x, j.y de rayon 20 avec couleur bleu
            texte "{j.nom}" a j.x - 30, j.y - 44
        cercle a moi.x, moi.y de rayon 20 avec couleur rouge
    a chaque image :
        changer moi.x par moi.x + 200 * axe horizontal de la manette * ecart
        si le salon est connecte :
            partager moi avec le salon
    texte "{nouvelles}"
    texte "Code : {code_salon}"
    bouton "Créer"
    bouton "Rejoindre"
    bouton "Tour"
    quand l'utilisateur clique sur "Créer" :
        creer un salon "circuit" dans code_salon
    quand l'utilisateur clique sur "Rejoindre" :
        essayer :
            rejoindre le salon "circuit" avec code code_salon
        si erreur :
            changer nouvelles par raison
    quand l'utilisateur clique sur "Tour" :
        envoyer evenement "tour" avec fiche avec temps 42 au salon
    quand un evenement "arrivee" arrive :
        changer nouvelles par "{evenement.nom} arrive"
    quand un evenement "tour-valide" arrive :
        changer nouvelles par "{evenement.nom} : {evenement.temps} s"
```

Sur le serveur :

- `salon "circuit" jusqu'a 4 joueurs a 20 envois par seconde` : de 2 à 16 joueurs ; de 10 à 30 envois par seconde (20
  sans le dire). `pour connecte` ou `pour joueur et arbitre` à la fin de la ligne réservent le salon (mêmes gardes
  qu'une route : session, rôle, limites) ; sans `pour`, tout le monde entre, sans compte.
- `quand un joueur rejoint "circuit" :` et `quand un joueur quitte "circuit" :` voient `joueur` (`id`, `nom`, `compte`).
  `refuser "…"` dans `rejoint` refuse l'entrée : la page reçoit la raison.
- `quand un evenement "tour" arrive dans "circuit" :` : cet événement ne va qu'au serveur, qui le valide. Il voit
  `joueur` et `evenement` ; `refuser` l'écarte, et rien n'est relayé.
- `a chaque pas de "circuit" :` se joue à la cadence du salon, avec `ecart` (1/cadence) : le serveur peut y trancher
  (une sortie de piste, une ligne d'arrivée).
- Dans ces blocs, `joueurs du salon` est la liste de tous les joueurs (avec leur dernier état), et
  `envoyer evenement "…" [avec …] au salon` envoie à tous, expéditeur compris (`expediteur` vaut alors `"serveur"`).
  Chaque bloc se joue dans une transaction, comme un websocket.

Dans une page :

- `creer un salon "circuit" dans code_salon` ouvre un salon privé, y entre et range son code (6 caractères) ;
  `rejoindre le salon "circuit" avec code c` y entre par ce code ; `rejoindre le salon "circuit"` entre dans le premier
  salon ouvert qui a de la place (ou en ouvre un). Un salon plein, un code inconnu, une entrée refusée : une erreur
  qu'`essayer` rattrape (`raison`). `quitter le salon` en sort.
- `partager moi avec le salon` : la fiche part à la cadence du salon (seulement si elle a changé, et au moins une fois
  par seconde) ; 4 Kio au plus.
- `joueurs du salon` : les **autres** joueurs, chacun avec `id`, `nom` (« Joueur 1 », « Joueur 2 »… sauf si le joueur
  partage un champ `nom`), `latence` (en millisecondes, mesurée par le serveur), `connecte` (faux pendant qu'il se
  reconnecte) et les champs qu'il partage. `x`, `y`, `z` et `rotation` sont lissés (on montre les autres 100 ms en
  arrière, entre deux états reçus ; la rotation tourne par le plus court chemin).
- `si le salon est connecte :` : faux avant l'entrée, pendant une reconnexion, après `quitter le salon`.
- `envoyer evenement "tour" avec fiche avec … au salon` (ou sans `avec`) : fiable et dans l'ordre ; l'expéditeur ne le
  reçoit pas. `quand un evenement "tour" arrive :` voit `evenement` (la fiche) et `expediteur` (l'`id` de l'envoyeur).
- Une coupure : l'application revient seule (0,5 s, 1 s, 2 s, puis toutes les 5 s) et le serveur lui garde sa place
  15 secondes ; les événements manqués sont renvoyés, ceux qu'elle avait envoyés ne sont pas doublés.

Le serveur produit (`--cible serveur`) sert les salons à `/humalis/salons/<nom>` (`wss://` derrière HTTPS). Il contrôle
chaque message : une fiche JSON (état de 4 Kio, événement de 16 Kio au plus), un nom d'événement que le fichier
envoie, au plus deux états par envoi de la cadence et trente événements par seconde ; au-delà, la connexion est
fermée. Les jetons de reprise sont signés par `@astratra/security`. `HUMALIS_SALONS_MAX` borne le nombre de salons
ouverts (1 000). Un salon vit dans la mémoire d'un exemplaire du serveur : avec plusieurs exemplaires, gardez chaque
joueur sur le même. `humalis lancer` sert les salons en mémoire.

Pour qui : les jeux coopératifs, les courses ou arènes entre amis, les jeux lents. Pas un jeu de tir compétitif à la
milliseconde ni un monde de centaines de joueurs. Produit pour le web et le bureau (moteur Humalis), Apple
(URLSessionWebSocketTask), Android (OkHttp) et Windows (ClientWebSocket) ; le site statique le
refuse. L'[exemple de l'arène](../exemples/jeux/salon/salon.humalis) réunit jusqu'à quatre joueurs ;
`npm run essai:salons` le joue dans trois fenêtres Chromium reliées au vrai serveur produit.

## 9. Les variables et les calculs

### Les variables

```humalis
page "profil" :
    variable note = 12
    variable prenom = "Camille"
    variable connecte = faux
    variable prix = 12,50
    titre "Bonjour {prenom} !"
    texte "Ta note : {note}"
```

Une variable contient un nombre, un texte, `vrai` ou `faux`, une liste, une
fiche, ou `rien`. Les nombres à virgule s'écrivent à la française : `12,50`.
Dans un texte, `{prenom}` affiche la valeur de la variable.

Un nom ne peut pas être un des petits mots que Humalis ignore pour se lire
comme une phrase : `le`, `la`, `les`, `un`, `une`, `des`, `de`, `du`, `a`, `au`,
`aux`, `se`. Écris `variable total = 0`, pas `variable a = 0`.

### Changer une variable

```humalis
page "compteur" :
    variable clics = 0
    titre "Compteur"
    texte "Tu as cliqué {clics} fois"
    bouton "Cliquer"
    bouton "Remettre à zéro"
    quand l'utilisateur clique sur "Cliquer" :
        changer clics par clics + 1
    quand l'utilisateur clique sur "Remettre à zéro" :
        changer clics par 0
```

Une variable peut aussi se déclarer dans un bloc, une fenêtre ou un formulaire, près de ce qui
s'en sert. Dans un `pour chaque`, un événement ne peut pas changer une telle variable : la page
n'en aurait qu'une pour toutes les lignes. Mets la ligne dans un composant, où chaque exemplaire
garde la sienne.

### Les calculs qui se mettent à jour tout seuls

`calcul` déclare une valeur calculée à partir d'autres : elle se met à jour
quand elles changent.

```humalis
page "panier" :
    variable prix = 12
    variable quantite = 3
    calcul total = prix * quantite
    titre "Panier"
    texte "Total : {total}"
    bouton "Un de plus"
    quand l'utilisateur clique sur "Un de plus" :
        changer quantite par quantite + 1
```

Les opérations : `+`, `-`, `*`, `/` et les parenthèses. Les nombres
s'affichent à la française : `14 000`, `4,5`.

Un `calcul` s'écrit aussi dans un `si`, un bloc ou un `pour chaque`, à côté de ce qui s'en sert.
Les événements du même endroit le lisent, comme la valeur de départ d'un champ :

```humalis
page "commandes" :
    variable commandes = [fiche avec nom "Table" et prix 80, fiche avec nom "Lampe" et prix 20]
    variable choix = ""
    titre "Commandes"
    pour chaque c dans commandes :
        calcul remise = c.prix * 0,1
        texte "{c.nom} : {remise en euros} de remise"
        bouton "Choisir {c.nom}" avec nom "choisir"
        quand l'utilisateur clique sur "choisir" :
            changer choix par "{c.nom}, {remise en euros} de moins"
    texte choix
```

`quand la page se charge`, une touche du clavier et la fermeture d'une fenêtre ont lieu pour toute
la page : dans un `pour chaque`, ils ne connaissent pas la ligne. Mets la ligne dans un composant.

### La valeur au choix

`… si … sinon …` choisit une valeur selon une condition. Seule en bout de ligne
(un `calcul`, une `variable`, `rendre`, `changer … par`), elle s'écrit telle
quelle ; ailleurs (un texte, une option, l'icône d'un bouton), entre parenthèses.

```humalis
theme :
    mode automatique

page "lecteur" :
    variable lecture = faux
    variable note = 12
    calcul etat = "Lecture" si lecture sinon "Pause"
    calcul mention = "bien" si note est superieur a 14 sinon "assez bien" si note est superieur a 10 sinon "passable"
    titre "Lecteur"
    texte ("Bonsoir" si theme est sombre sinon "Bonjour")
    texte "{etat}, {mention}"
    bouton icone ("pause" si lecture sinon "lecture_media") avec nom "Lecture" et description ("Mettre en pause" si lecture sinon "Lire")
    quand l'utilisateur clique sur "Lecture" :
        changer lecture par non lecture
```

- Les deux valeurs ont le même type : un texte et un nombre ne se mélangent pas.
- Un choix peut en suivre un autre : `"a" si x sinon "b" si y sinon "c"`.
- Le bouton reste le même : seuls son icône et le nom lu changent, si bien que le
  focus du clavier et le lecteur d'écran gardent leur place. Chaque icône du
  choix s'écrit par son nom ; une icône prise dans une variable est refusée. Un composant, lui, peut recevoir la sienne.

### Les constantes

Une `constante` ne change jamais. Écrite en haut du fichier, elle sert à
toutes les pages, aux fonctions et au `programme :`.

```humalis
constante livraison = 5

page "panier" :
    variable prix = 40
    calcul total = prix + livraison
    titre "Panier"
    texte "Livraison : {livraison en euros}"
    texte "Total : {total en euros}"
```

Écrit en haut du fichier, avant les pages, un calcul vaut pour toutes les pages,
l'en-tête et le pied :

```humalis
variable panier = [] avec partagee
calcul articles = nombre de panier

page "accueil" :
    titre "Accueil"
    texte "{articles} articles"
```

Entre accolades, un texte accepte aussi un calcul : `{nombre de panier}`,
`{ligne.prix * ligne.quantite}`, `{prix * 2 en euros}`.

### Les calculs sur les nombres

```humalis
page "notes" :
    variable notes = [12, 15, 9]
    variable tirage = 1
    calcul moyenne_notes = moyenne de notes
    calcul arrondie = arrondi de moyenne_notes a 1 chiffres
    calcul meilleure = maximum de notes
    calcul total = somme de notes
    titre "Mes notes"
    texte "Moyenne {arrondie}, meilleure {meilleure}, total {total}"
    texte "Dé : {tirage}"
    bouton "Lancer le dé"
    quand l'utilisateur clique sur "Lancer le dé" :
        changer tirage par hasard entre 1 et 6
```

Sur une liste de fiches ou de données, ces calculs lisent un champ : `somme de panier.prix`, même si `panier` est vide au départ (`variable panier = []`).

`arrondi de … a 2 chiffres` arrondit le nombre tel qu'il s'écrit, et une moitié s'éloigne de zéro : 1,005 donne 1,01 et -2,5 donne -3, sur toutes les cibles.

La racine carrée, le reste et la division entière :

```humalis
page "mesures" :
    calcul diagonale = racine de (3 * 3 + 4 * 4)
    calcul paquets = quotient de 17 par 5
    calcul restants = reste de 17 par 5
    titre "Mesures"
    texte "Diagonale : {diagonale}"
    texte "17 objets : {paquets} paquets de 5, {restants} restants"
```

`quotient de a par b` arrondit vers zéro (`quotient de -7 par 2` vaut -3) ; le signe de `reste de a par b`
suit celui de `a` (`reste de -7 par 2` vaut -1). Diviser par zéro ou prendre la racine d'un nombre négatif
est une erreur : écrite telle quelle, le compilateur la refuse ; calculée, l'application dit pourquoi.

---

## 10. Les fiches, le texte, l'argent et les dates

### Les fiches

Une fiche regroupe plusieurs valeurs sous un même nom. On lit chaque valeur
avec un point.

```humalis
page "client" :
    variable client = fiche avec nom "Camille" et ville "Lyon" et adresse (fiche avec rue "rue des Lilas" et numero 12)
    titre "Client"
    texte "{client.nom}, {client.adresse.numero} {client.adresse.rue}, {client.ville}"
    bouton "Déménager"
    quand l'utilisateur clique sur "Déménager" :
        changer client.ville par "Lille"
```

### Le texte

```humalis
page "texte" :
    variable nom = "Camille Martin"
    calcul fort = majuscules de nom
    calcul doux = minuscules de nom
    calcul taille = longueur de nom
    calcul poli = remplacer "Camille" par "Madame" dans nom
    titre "Le texte"
    texte "{fort}, {doux}, {taille} lettres, {poli}"
    si nom contient "Martin" :
        texte "Famille Martin"
```

`initiales de` garde la première lettre de chaque mot : « Direction générale »
donne « DG ».

```humalis
page "equipe" :
    variable service = "Direction générale"
    calcul sigle = initiales de service
    titre "L'équipe"
    texte "{sigle} : {service}"
```

### Découper, joindre, lire un caractère

```humalis
page "mots" :
    variable phrase = "  le chat dort  "
    calcul propre = sans espaces de phrase
    calcul mots = decouper propre par " "
    calcul ligne = joindre mots avec ", "
    calcul initiale = caractere 1 de propre
    calcul debut = caracteres 1 a 3 de propre
    calcul rang = place de "chat" dans propre
    calcul age = en nombre de "42"
    titre "Les mots"
    texte "{nombre de mots} mots : {ligne}"
    texte "{initiale}, {debut}, « chat » en position {rang}, {age + 1}"
```

- `decouper texte par ","` donne la liste des morceaux ; `par ""` donne chaque caractère.
- `joindre liste avec ", "` met les éléments bout à bout (un nombre s'écrit comme en JSON : 3.5).
- `caractere 3 de texte` et `caracteres 2 a 5 de texte` comptent à partir de 1, comme
  `element 3 de liste` ; hors du texte, une erreur dit pourquoi.
- `place de "x" dans texte` donne la position du premier « x », ou 0.
- `sans espaces de texte` retire les espaces et les retours à la ligne du début et de la fin.
- `en nombre de texte` lit un nombre écrit (« 4,5 », « 4.5 », « 14 000 ») ; un texte qui n'en
  est pas un est une erreur qui le dit.

### Le JSON

```humalis
page "json" :
    variable brut = "[12, 15, 9]"
    calcul notes = lire json brut
    calcul ecrit = en json de notes
    titre "JSON"
    texte "{nombre de notes} notes, réécrites : {ecrit}"
```

`lire json texte` donne la valeur (liste, fiche, texte, nombre, vrai ou faux, rien) ; un JSON mal
écrit est une erreur qui le dit. `en json de valeur` écrit la valeur en JSON, les clés des fiches
dans l'ordre alphabétique (le même texte sur toutes les cibles). Une accolade dans un texte
Humalis est un emplacement (`{nom}`) : un JSON avec des accolades se lit plutôt dans un fichier.

### Le XML

```humalis
programme :
    variable flux (element xml) = lire xml "<rss version='2'><canal><article>Été &amp; thé</article></canal></rss>"
    afficher flux.nom
    si flux a l'attribut "version" :
        afficher attribut "version" de flux
    variable canal (element xml ou rien) = premier enfant "canal" de flux
    si canal est different de rien :
        pour chaque article dans enfants "article" de canal :
            afficher texte de article
    afficher nombre de enfants de flux
    variable sortie = xml "commande" avec attribut "id" vaut "42" et attribut "etat" vaut "en cours"
    ajouter xml "ligne" avec texte "1 < 2" a sortie
    afficher en xml de sortie
```

`lire xml` rend l’élément racine. Son champ `.nom` garde le préfixe, comme `atom:link`.
`texte de` rassemble le texte de l’élément et de ses descendants dans l’ordre du document.
`enfants de` donne les éléments immédiatement à l’intérieur. Avec un nom entre guillemets, seuls
les enfants de ce nom sont rendus. `premier enfant` rend le premier de ce nom ou `rien`.
`attribut` rend sa valeur ou `rien`. Un attribut présent dont la valeur est vide reste présent.

`xml "nom"` crée un élément. Après le nom, écrivez les attributs avant `avec texte`. `ajouter … a …`
insère une copie de l’enfant. `en xml de` produit la déclaration XML 1.0 UTF-8 et échappe le texte
et les attributs.

Le lecteur refuse les DTD et limite la profondeur à 256 éléments. Les noms qualifiés se comparent
avec leur préfixe, sans résolution des espaces de noms. Les phrases XML s’utilisent dans un
programme, sur le serveur et dans les pages web ou natives. Pour garder un document dans un
fichier ou dans une donnée texte, utilisez `en xml de`.

### Une valeur sur plusieurs lignes

Entre crochets ou entre parenthèses, une valeur continue sur les lignes suivantes, plus décalées que
la première. Le crochet fermant revient au niveau de départ, ou reste au bout de la dernière ligne.

```humalis
page "matieres" :
    variable matieres = [
        "Maths",
        "Français",
        "Sciences"
    ]
    titre "Les matières"
    pour chaque m dans matieres :
        texte m
```

Une virgule sépare deux éléments ; il n'y en a pas après le dernier.

### Les dictionnaires

Une fiche a des champs écrits d'avance ; un dictionnaire se remplit pendant l'exécution : une clé
(un texte) donne une valeur.

```humalis
fonction compter avec mots :
    variable compte = dictionnaire vide
    pour chaque mot dans mots :
        si compte a la cle mot :
            changer valeur de mot dans compte par valeur de mot dans compte + 1
        sinon :
            changer valeur de mot dans compte par 1
    rendre compte

page "compte" :
    calcul compte = compter(["pomme", "poire", "pomme"])
    calcul fruits = cles de compte
    titre "Compte"
    pour chaque fruit dans fruits :
        texte "{fruit} : {valeur de fruit dans compte}"
```

- `dictionnaire vide` en crée un ; `valeur de cle dans d` lit une valeur (rien si la clé n'y est
  pas) ; `changer valeur de cle dans d par v` la change ; `si d a la cle k :` teste une clé.
- `cles de d` donne les clés **dans l'ordre alphabétique**, le même sur toutes les cibles.
- Comme une liste, un dictionnaire d'une fonction change sur place ; dans une page, il est remplacé,
  pour que la page voie le changement. Une valeur lue dans du JSON se lit de la même façon.

### L'argent et le pluriel

Dans un texte, `{prix en euros}` écrit un montant à la façon de la langue de
la page (« 1 234,50 € » en français, « €1,234.50 » en anglais), et
`{nombre article}` accorde le mot : « 1 article », « 3 articles ».

```humalis
page "panier" :
    variable prix = 1234,5
    variable nombre = 3
    titre "Panier"
    texte "{nombre article} pour {prix en euros}"
```

Les devises : `euros`, `dollars` et `FC` (franc congolais).

`{total en lettres}` écrit un nombre en toutes lettres : 71 donne « soixante et
onze ». `avec majuscule` met une majuscule au début.

```humalis
page "cheque" :
    variable total = 80
    titre "Chèque"
    texte "{total en lettres avec majuscule} euros"
```

### Les dates

```humalis
page "livraison" :
    variable commande = maintenant
    calcul jour = aujourd'hui
    calcul livraison = aujourd'hui plus 3 jours
    calcul rappel = livraison moins 1 semaine
    calcul attente = jours entre jour et livraison
    titre "Livraison"
    texte "Livrée le {livraison}, dans {attente} jours"
    texte "Commandée {commande depuis}"
```

Les dates s'affichent dans la langue de la page (« 2 novembre 2026 » en
français, « 2 November 2026 » en anglais). `{commande depuis}` écrit « il y a
5 minutes ». On décale de `jours`, `semaines` ou `mois`. Le nombre peut venir d'une variable, d'un
champ (`conge.debut plus conge.jours jours`) ou d'un calcul entre parenthèses
(`debut plus (delai + 1) jours`).

`{jour en date longue}` écrit la date avec le jour de la semaine : « lundi 9
novembre ». `avec majuscule` met une majuscule au début, pour un début de
phrase.

```humalis
page "agenda" :
    calcul jour = aujourd'hui
    titre "Agenda"
    texte "{jour en date longue avec majuscule}"
```

`en date longue`, `en lettres`, `avec majuscule` et `initiales de` suivent la
langue de la page (voir [plusieurs langues](#28-plusieurs-langues)).

`heure de reunion` donne un texte sur 24 heures (« HH:MM »), dans le fuseau
de l’appareil ou du serveur. Ajoutez `a "Europe/Paris"` pour lire le même
instant dans un autre fuseau. `fuseau horaire` donne le nom IANA du fuseau local.

Le jour d'un instant est lui aussi celui de l'appareil : `2026-12-10T23:00:00Z` s'affiche « 11 décembre 2026 » à Paris
et « 10 décembre 2026 » à New York, partout où une date se lit (`{d}`, `en date longue`, `plus 3 jours`,
`jours entre`, `jour du mois de`, un `champ date`). Un jour seul (`2026-12-10`) ne se décale jamais : garde cette
forme pour un anniversaire ou un jour férié. Sur le serveur, les jours se comptent en temps universel.

`date et heure` prend un texte `AAAA-MM-JJ HH:MM` et un fuseau IANA. Une
date mal formée ou un fuseau inconnu écrit entre guillemets est signalé à la
compilation. Si le texte est calculé, l’erreur est signalée à l’exécution.
Une valeur placée dans ce texte s’y écrit telle quelle : `date et heure
"{demain} 00:00" a fuseau horaire` garde la date en `AAAA-MM-JJ`.
Lors d’un changement d’heure, une minute sautée est refusée et une minute
répétée désigne le premier des deux instants. En C, ces opérations demandent
un système POSIX et sont indisponibles en WebAssembly.

```humalis
programme :
    variable reunion = date et heure "2026-12-15 09:30" a "America/New_York"
    afficher heure de reunion a "Europe/Paris"
    afficher fuseau horaire
```

---

## 11. Les conditions

```humalis
page "resultat" :
    variable note = 8
    titre "Résultat"
    si note est inferieure a 10 :
        texte "À retravailler"
    sinon :
        texte "Réussi"
```

`sinon si` ajoute un cas. Le premier qui est vrai l'emporte, et `sinon` vient une
seule fois, à la fin. Cela marche dans une page, un événement, une fonction, un
programme et une règle de serveur :

```humalis
page "mention" :
    variable note = 13
    titre "Mention"
    si note est superieur ou egal a 16 :
        texte "Très bien"
    sinon si note est superieur ou egal a 14 :
        texte "Bien"
    sinon si note est superieur ou egal a 10 :
        texte "Reçu"
    sinon :
        texte "À retravailler"
```

### Les comparaisons

| On écrit | Ça veut dire |
|---|---|
| `est egal a` | = |
| `est different de` | ≠ |
| `est superieur a`, `est inferieur a` | > et < |
| `est superieur ou egal a`, `est inferieur ou egal a` | ≥ et ≤ |
| `est vide` | une liste ou un texte vide |
| `est rien` | aucune valeur |
| `est vrai`, `est faux` | pour `vrai` et `faux` |
| le nom seul (`si actif :`) | comme `est vrai` |
| `est dans [ … ]` | fait partie de la liste |
| `contient` | le texte ou la liste contient |
| `commence par`, `finit par` | le début ou la fin du texte |
| `ne contient pas`, `ne commence pas par`, `ne finit pas par` | le contraire |

`supérieure` et `inférieure` au féminin marchent aussi.

### Combiner et nier

```humalis
page "stock" :
    variable stock = 3
    variable prix = 15
    variable categorie = "robes"
    variable panier = ["Robe"]
    titre "Stock"
    si stock est superieur a 0 et prix est inferieur a 20 :
        texte "Bonne affaire"
    si stock est inferieur ou egal a 5 et stock est superieur a 0 :
        texte "Bientôt épuisé"
    si panier est vide ou stock est egal a 0 :
        texte "Rien à commander"
    si categorie est dans ["robes", "jupes"] :
        texte "Mode"
    si panier n'est pas vide :
        texte "Panier rempli"
```

`et` passe avant `ou`, comme en mathématiques. Des parenthèses regroupent
autrement : `si stock est egal a 0 et (panier est vide ou prix est superieur a 20) :`.

Une valeur qui vaut `vrai` ou `faux` se teste seule : `si actif :` veut dire
`si actif est vrai :`, et `si non actif :` son contraire. Elle se combine comme
une comparaison, avec `et` et `ou`, et marche aussi pour le champ d'une fiche
(`si p.actif :`).

Un calcul peut garder le résultat d'une comparaison : il vaut `vrai` ou `faux`,
et se lit ensuite dans un `si`. `non` donne l'inverse d'un vrai ou faux.

```humalis
page "boutique" :
    variable ouvert = faux
    variable role = "gerant"
    variable vacances = faux
    calcul est_chef = role est dans ["gerant", "direction"]
    calcul ferme = non ouvert
    calcul en_pause = ferme ou vacances
    titre "Boutique"
    si est_chef :
        bouton "Ouvrir ou fermer"
    si ferme et non vacances :
        texte "Fermé pour aujourd'hui"
    si en_pause :
        texte "Revenez bientôt"
    quand l'utilisateur clique sur "Ouvrir ou fermer" :
        changer ouvert par non ouvert
```

Un tel calcul n'est pas un nombre : `est_chef * 2` est refusé à la compilation.
Seul, un nombre ou un texte ne fait pas une condition : `si prix :` est refusé,
on écrit une comparaison (`si prix est superieur a 0 :`).

---

## 12. Les listes et les boucles

### Afficher une liste

```humalis
page "produits" :
    variable produits = ["Pomme", "Banane", "Orange"]
    titre "Nos fruits"
    pour chaque nom dans produits :
        texte nom
```

### Compter de 1 à N

```humalis
page "tomes" :
    variable tomes = 4
    titre "Les tomes"
    pour chaque n de 1 a tomes :
        texte "Tome {n}"
```

`de 1 a tomes` donne les entiers du début à la fin, fin comprise ; rien si la fin est plus petite.
Dans une page, la boucle s'arrête à 10 000 tours (sur le serveur, au-delà, l'action est refusée).
Dans une [fonction](#13-les-fonctions), elle va jusqu'au bout, sans plafond.

### Ajouter, retirer, compter

```humalis
page "panier" :
    variable panier = []
    calcul total = nombre de panier
    titre "Panier"
    texte "{total article} dans le panier"
    bouton "Ajouter une pomme"
    bouton "Retirer une pomme"
    quand l'utilisateur clique sur "Ajouter une pomme" :
        ajouter "Pomme" à panier
    quand l'utilisateur clique sur "Retirer une pomme" :
        retirer "Pomme" de panier
    si panier est vide :
        texte "Le panier est vide"
```

`retirer` enlève le **premier** élément égal, et laisse la liste telle quelle s'il n'y en a pas. Une fiche ou une
liste se compare par son contenu, comme avec `est egal a` ; `contient` et `est dans` font de même.

### Lire et changer par position

La première place d'une liste est l'élément 1, comme `premier de` et `pour chaque n de 1 a …`.

```humalis
page "podium" :
    variable coureurs = ["Awa", "Léo", "Mina"]
    calcul deuxieme = element 2 de coureurs
    calcul cases = liste de 3 fois 0
    titre "Podium"
    texte "Deuxième : {deuxieme}"
    texte "{nombre de cases} cases"
    bouton "Échanger les deux premiers"
    quand l'utilisateur clique sur "Échanger les deux premiers" :
        changer element 1 de coureurs par deuxieme
        changer element 2 de coureurs par "Awa"
```

- `element i de liste` lit une position ; `element (i + 1) de liste` en calcule une.
- `changer element i de liste par valeur` remplace l'élément à cette position.
- `liste de n fois valeur` donne une liste de n fois la même valeur (n entier, zéro ou plus).
- Une position hors de la liste (0, ou plus que `nombre de liste`) est une erreur qui le dit :
  « la liste a 3 éléments, de la position 1 à 3 ». Dans une application Apple, Android ou
  Windows, une erreur pendant l'affichage (cette position, une date illisible) ne ferme rien :
  la valeur est vide, et le journal de l'appareil dit pourquoi.

Dans une fonction, une liste à elle (déclarée dans la fonction, ou reçue en paramètre) change
sur place : `ajouter` et `changer element … de` ne la recopient pas. Une liste reçue est recopiée
une fois, au début : celle de l'appelant ne bouge pas. Comme partout en Humalis, une autre
variable ne voit jamais ces changements (`variable gardee = l`, puis `ajouter 3 à l` : `gardee`
reste comme avant). L'[exemple des listes et des nombres](../exemples/listes-et-nombres.humalis)
trie une liste avec le tri fusion écrit ainsi.

### Trier, filtrer, choisir

```humalis
page "catalogue" :
    variable produits = [fiche avec nom "Livre" et prix 12, fiche avec nom "Stylo" et prix 2, fiche avec nom "Cahier" et prix 5]
    calcul par_prix = trier produits par prix
    calcul du_plus_cher = trier produits par prix decroissant
    calcul pas_chers = produits dont prix est inferieur a 10
    calcul vitrine = les 2 premiers de par_prix
    calcul livre = premier de produits dont nom contient "Liv"
    calcul soldes = produits dont prix est inferieur a 10 et nom contient "S"
    calcul petits = trier (produits dont prix est inferieur a 10) par prix
    titre "Catalogue"
    texte "Trouvé : {livre.nom}"
    pour chaque p dans vitrine :
        texte "{p.nom} : {p.prix en euros}"
```

Une condition de `dont` se combine comme celle d'un `si`, avec `et`, `ou` et
des parenthèses ; chaque côté peut transformer le champ :

```humalis
page "recherche" :
    variable q = ""
    variable series = [fiche avec titre "Frieren" et titre_japonais "フリーレン"]
    calcul trouvees = series dont minuscules de titre contient q ou titre_japonais contient q
    titre "Recherche"
    champ "Chercher"
    quand l'utilisateur ecrit dans "Chercher" :
        changer q par minuscules de champ "Chercher"
    pour chaque s dans trouvees :
        texte s.titre
```

### Grouper

```humalis
page "rayons" :
    variable produits = [fiche avec nom "Robe" et categorie "Mode", fiche avec nom "Lampe" et categorie "Maison", fiche avec nom "Jupe" et categorie "Mode"]
    calcul rayons = grouper produits par categorie
    titre "Nos rayons"
    pour chaque rayon dans rayons :
        soustitre rayon.nom
        pour chaque p dans rayon.elements :
            texte p.nom
```

### Les boucles dans une action

Dans un événement ou une fonction, on peut aussi répéter, boucler tant qu'une
condition tient, et choisir selon une valeur :

```humalis
page "jeu" :
    variable points = 0
    variable jour = "samedi"
    titre "Jeu"
    texte "Points : {points}"
    bouton "Jouer"
    quand l'utilisateur clique sur "Jouer" :
        repeter 3 fois :
            changer points par points + 1
        tant que points est inferieur a 10 :
            changer points par points + 2
        selon jour :
            cas "samedi" ou "dimanche" :
                afficher "Bon week-end"
            cas "lundi" :
                afficher "Bonne semaine"
```

`arreter` sort d'une boucle ; `passer au suivant` passe au tour suivant.

Dans une boucle, changer un élément le change dans la liste :

```humalis
page "trafic" :
    variable trafic = [fiche avec nom "Rouge" et z 1, fiche avec nom "Bleue" et z 8]
    titre "Trafic"
    pour chaque auto dans trafic :
        texte "{auto.nom} : {auto.z}"
    bouton "Avancer"
    quand l'utilisateur clique sur "Avancer" :
        pour chaque auto dans trafic :
            changer auto.z par auto.z + 1
            si auto.z est superieur a 10 :
                retirer auto de trafic
```

- Cela vaut pour une liste de fiches, de nombres ou de textes, pour `trafic dont z est superieur a 5`, et pour la
  liste d'une fiche (`pour chaque balle dans jeu.balles`).
- La boucle peut retirer l'élément du tour. Les autres se retirent dans une boucle à part.
- Une liste calculée (`trier trafic par z`) n'est gardée nulle part : mettez-la d'abord dans une variable.

Dans la page, le bouton d'une ligne change la fiche de cette ligne, même quand la liste affichée est triée ou filtrée :

```humalis
page "taches" :
    variable taches = [fiche avec nom "Pain" et fait faux, fiche avec nom "Lait" et fait faux]
    calcul restantes = trier (taches dont fait est faux) par nom
    titre "Courses"
    pour chaque t dans restantes :
        texte t.nom
        bouton "C'est fait" avec nom "fait"
        quand l'utilisateur clique sur "fait" :
            changer t.fait par vrai
    texte "{nombre de restantes} à acheter"
```

`selon` s'écrit aussi dans une page, pour afficher ce qui correspond à une valeur :

```humalis
page "commande" :
    variable statut = "livree"
    titre "Commande"
    selon statut :
        cas "livree" :
            texte "Votre commande est arrivée."
        cas "annulee" ou "refusee" :
            texte "Votre commande n'a pas abouti."
        sinon :
            texte "Votre commande est en route."
```

`non` retourne une condition : `si non actif :` ou `si non prix est egal a 0 :`.

---

## 13. Les fonctions

### Une fonction de calcul

Elle rend une valeur avec `rendre`. Elle s'écrit en haut du fichier et sert à
toutes les pages.

```humalis
fonction prix_ttc avec montant :
    rendre montant * 1,2

fonction remise avec prix et taux :
    rendre prix - prix * taux / 100

page "boutique" :
    variable prix = 50
    calcul ttc = prix_ttc(prix)
    calcul solde = remise(ttc, 10)
    titre "Boutique"
    texte "{ttc en euros}, soldé {solde en euros}"
```

### Une fonction d'actions

Sans `rendre`, une fonction est une suite d'actions, appelée seule sur une
ligne d'un événement :

```humalis
variable panier = ["Livre"] avec partagee

fonction vider_panier :
    changer panier par []
    afficher "Panier vidé"

page "panier" :
    calcul n = nombre de panier
    titre "Panier"
    texte "{n article}"
    bouton "Vider"
    quand l'utilisateur clique sur "Vider" :
        vider_panier()
```

Les variables qu'elle déclare sont à elle : chaque appel a les siennes. Une `variable depart`
dans la fonction ne gêne ni une `variable depart` de l'événement qui l'appelle, ni un `calcul` du
même nom dans la page, même quand la fonction est écrite dans un autre fichier.

### Les types d'une fonction

Un type déclaré en haut du fichier donne une forme à une fiche : `type article :`, puis ses
champs décalés, chacun avec son type. `article avec nom "Livre" et prix 12` en crée une valeur, et
le compilateur vérifie que chaque champ est donné, avec le bon type.

Le type d'une valeur reçue s'écrit entre parenthèses après son nom, et `rend` donne le type de la
valeur rendue. Les deux sont facultatifs ; écrits, le compilateur vérifie chaque appel et chaque
`rendre`.

```humalis
type article :
    nom : texte
    prix : nombre
    quantite : nombre

fonction total_ligne avec ligne (article) rend nombre :
    rendre ligne.prix * ligne.quantite

page "panier" :
    variable panier = [article avec nom "Cahier" et prix 3 et quantite 4, article avec nom "Sac" et prix 25 et quantite 1]
    calcul premier_total = total_ligne(element 1 de panier)
    titre "Panier"
    texte "Première ligne : {premier_total en euros}"
```

Types : `texte`, `nombre`, `booleen`, `date`, `liste de …` (`liste de nombres`, `liste de
articles`), `dictionnaire`, `fonction`, ou un type déclaré. Un type ne contient pas encore une
valeur de son propre type.

Une `date` reçue se met en forme dans un texte, comme une date lue dans la page : `rendre "Créée le
{jour}"` donne « Créée le 4 mars 2026 ». Pour la garder telle quelle (`2026-03-04`), reçois-la comme
un `texte`.

### Une fonction passée comme valeur

Une fonction se donne à une autre comme n'importe quelle valeur : par son nom, sans parenthèses,
ou écrite sur place entre parenthèses, avec `donne` : `(n donne n * 2)`, `(x et y donne x + y)`.
Celle qui la reçoit l'appelle avec des parenthèses.

```humalis
fonction appliquer avec regle (fonction) et montant (nombre) rend nombre :
    rendre regle(montant)

fonction remise_fidelite avec montant :
    rendre montant * 0,9

page "caisse" :
    variable total = 52
    calcul fidele = appliquer(remise_fidelite, total)
    calcul soldes = appliquer((m donne m * 0,8), total)
    titre "Caisse"
    texte "{fidele en euros} avec la carte, {soldes en euros} pendant les soldes"
```

Quatre phrases parcourent une liste avec une fonction :

```humalis
page "notes" :
    variable notes = [12, 7, 15, 9]
    calcul doubles = transformer notes avec (n donne n * 2)
    calcul bonnes = filtrer notes avec (n donne n est superieur a 10)
    calcul rangees = trier notes avec (n donne n) decroissant
    calcul total = cumuler notes avec (somme et n donne somme + n) depuis 0
    titre "Notes"
    texte "{joindre doubles avec ", "} ; {nombre de bonnes} bonnes ; {joindre rangees avec ", "} ; total {total}"
```

- `transformer l avec f` : la valeur que `f` rend pour chaque élément, dans l'ordre.
- `filtrer l avec f` : les éléments pour lesquels `f` rend vrai.
- `trier l avec f` : selon le nombre ou le texte que `f` rend pour chaque élément (`decroissant`
  possible) ; deux éléments égaux gardent leur ordre.
- `cumuler l avec f depuis v` : `f` reçoit le cumul, puis l'élément, et rend le nouveau cumul.

### Refuser

`refuser "…"` arrête une fonction (ou un événement, ou un programme) avec un message.
`essayer … si erreur` le rattrape, et `raison` donne le message :

```humalis
fonction retirer avec solde (nombre) et montant (nombre) rend nombre :
    si montant est superieur a solde :
        refuser "Solde insuffisant : il manque {montant - solde} €"
    rendre solde - montant

page "compte" :
    variable solde = 50
    variable message = ""
    titre "Compte"
    texte "Solde : {solde en euros}"
    texte message
    bouton "Retirer 80 €"
    quand l'utilisateur clique sur "Retirer 80 €" :
        essayer :
            changer solde par retirer(solde, 80)
        si erreur :
            changer message par raison
```

Sans `essayer`, dans un événement, le message s'affiche et l'événement s'arrête, comme après un
envoi refusé par le serveur ; un formulaire garde ce qui est écrit. Un programme s'arrête avec le
code 1 et écrit le message.

### Attendre, et faire plusieurs choses en même temps

Dans un événement ou un programme, `attendre 2 secondes` fait patienter la suite. Les lignes
d'un bloc `en meme temps :` sont lancées ensemble, et la suite attend qu'elles soient toutes
finies : deux requêtes, par exemple, ne s'attendent pas l'une l'autre.

```humalis
page "accueil" :
    titre "Préparation"
    variable etat = "Prêt."
    variable petits = 0
    variable grands = 0
    texte etat
    bouton "Préparer"
    quand l'utilisateur clique sur "Préparer" :
        attendre 1 seconde
        en meme temps :
            changer petits par 10
            changer grands par 1000
        changer etat par "Fini."
```

### Un type à plusieurs formes

Sous `type forme :`, chaque ligne `cercle avec rayon : nombre` est une forme, avec ses champs ; une
forme sans champ s'écrit seule (`point`). `cercle avec rayon 2` crée une valeur, et `selon` la traite
cas par cas : dans `cas cercle :`, ses champs se lisent. Sans `sinon :`, chaque forme a son cas, et le
compilateur dit celle qui manque.

```humalis
type forme :
    cercle avec rayon : nombre
    rectangle avec largeur : nombre et hauteur : nombre
    point

fonction aire avec f (forme) rend nombre :
    selon f :
        cas cercle :
            rendre pi * f.rayon * f.rayon
        cas rectangle :
            rendre f.largeur * f.hauteur
        cas point :
            rendre 0

page "formes" :
    titre "Formes"
    variable figures = [cercle avec rayon 2, rectangle avec largeur 3 et hauteur 4, point]
    calcul aires = transformer figures avec aire
    texte "{joindre aires avec ", "}"
```

`f.forme` donne le nom de la forme d'une valeur.

### Les tuples

Un tuple regroupe au moins deux valeurs, éventuellement de types différents.
La virgule le distingue d’un calcul entre parenthèses. Entre deux nombres,
un espace après la virgule distingue `(3, 4)` du nombre décimal `(3,4)`. `variable (q, r) = …`
range les éléments dans les variables, une par position. `element 2 de point`
lit le deuxième élément. La position s’écrit en nombre entier, à partir de 1.
Le compilateur vérifie la position et le nombre de variables.

Un tuple se note `(nombre, texte)` dans une annotation de type, par exemple
`rend (nombre, texte)` ou `avec point ((nombre, texte))`. Un champ de donnée
peut aussi porter ce type, par exemple `position : (nombre, texte)`.

```humalis
fonction division avec dividende (nombre) et diviseur (nombre) rend (nombre, nombre) :
    rendre (quotient de dividende par diviseur, reste de dividende par diviseur)

programme :
    variable (q, r) = division(17, 5)
    afficher "{q} reste {r}"
    variable point = (3, "nord")
    afficher element 2 de point
```

### Les méthodes d'un type

Une fonction écrite dans le bloc d'un type, après ses champs, est une méthode : elle s'appelle avec un
point, `mien.deposer(5)`. Dans son corps, chaque champ se lit par son nom (`solde`), une autre méthode
du type s'appelle sans point (`deposer(solde)`), et `ce compte` désigne la fiche entière (`cette forme`,
`cet objet` selon le nom du type).

```humalis
type compte :
    titulaire : texte
    solde : nombre

    fonction deposer avec montant (nombre) :
        changer solde par solde + montant

    fonction retirer avec montant (nombre) rend booleen :
        si montant est superieur a solde :
            rendre faux
        changer solde par solde - montant
        rendre vrai

    fonction description rend texte :
        rendre "{titulaire} : {solde} €"

programme :
    variable mien = compte avec titulaire "Camille" et solde 10
    mien.deposer(5)
    variable ok = mien.retirer(3)
    afficher mien.description()
```

- Une fiche est une valeur copiée : une méthode qui change un champ range la fiche changée dans sa
  case. Elle s'appelle donc sur une variable, un champ (`banque.principal.deposer(5)`) ou un élément
  de liste (`(element 2 de comptes).deposer(5)`), seule sur une ligne ; si elle rend aussi une valeur,
  dans `variable ok = mien.retirer(3)`.
- Une méthode suit les règles d'une fonction de calcul : elle n'affiche rien et n'envoie rien. Elle
  rend une valeur, change un champ, ou les deux.
- Dans un type à plusieurs formes, une méthode fait `selon cette forme :`, et chaque `cas` lit les
  champs de sa forme par leur nom.

### Les rôles

Un rôle dit ce qu'un type sait faire : `role affichable :`, puis des signatures, sans corps. Un type
le promet avec `qui respecte`, et écrit chacune de ses fonctions ; le compilateur dit celle qui manque
ou qui diffère. Une fonction qui reçoit un `affichable` accepte alors toute valeur d'un type qui le
respecte, et `chose.description()` appelle la méthode du bon type.

```humalis
role affichable :
    fonction description rend texte

type compte qui respecte affichable :
    titulaire : texte
    solde : nombre

    fonction description rend texte :
        rendre "{titulaire} : {solde} €"

type livret qui respecte affichable :
    titulaire : texte
    taux : nombre

    fonction description rend texte :
        rendre "livret de {titulaire} à {taux} %"

fonction montrer avec chose (affichable) rend texte :
    rendre "→ {chose.description()}"

programme :
    variable mien = compte avec titulaire "Camille" et solde 10
    variable choses (liste de affichables) = [mien, livret avec titulaire "Lou" et taux 3]
    pour chaque chose dans choses :
        afficher montrer(chose)
```

- Un rôle s'écrit partout où un type s'écrit : une valeur reçue, `rend`, un champ, `liste de
  affichables`, et une variable : `variable choses (liste de affichables) = […]`.
- Sur une valeur d'un rôle, seules ses fonctions s'appellent ; `chose.forme` donne le nom de son type
  (« compte »). En JSON, elle s'écrit `{"forme": "compte", "compte": {…}}`, et se relit telle quelle.
- Deux types qui respectent un même rôle peuvent avoir des champs de même nom et de types différents.

### Les nombres, les dates et les motifs

```humalis
page "outils" :
    titre "Outils"
    variable jour = "2026-07-14"
    variable commande = "Commande 12, puis 345"
    texte "{puissance de 2 par 10}, {valeur absolue de -4}, {arrondi inferieur de 3,7}, {arrondi superieur de 3,2}"
    texte "{sinus de (pi / 2)}, {cosinus de 0}, {hasard entre 1 et 6 avec la graine 42}"
    texte "Le {jour du mois de jour}/{mois de jour}/{annee de jour} est un {jour de la semaine de jour}."
    texte "{joindre (trouver le motif "[0-9]+" dans commande) avec " et "}"
    texte "{remplacer le motif "([0-9]+)" par "n° $1" dans commande}"
```

- `hasard entre 1 et 6 avec la graine 42` donne la même suite à chaque lancement, la même sur chaque
  cible : pour un jeu qu'on rejoue, ou un essai.
- Les dates s'écrivent AAAA-MM-JJ ; `jour de la semaine de d` donne « lundi »… « dimanche ».
- Les motifs sont des expressions régulières, écrites comme en JavaScript : `si t correspond au motif
  "^[0-9]+$" :`, `trouver le motif … dans t`, `remplacer le motif … par … dans t` (`$1` reprend le
  premier groupe).

### Les essais de fonctions

`test "…" :`, sans page, essaie des fonctions : `verifier que double(2) vaut 4` compare une valeur
(les listes et les fiches aussi), et `verifier que retirer(10, 30) refuse "Solde insuffisant"` attend
une erreur dont le message contient ce texte. `humalis tester` les lance avec Node, sans navigateur,
à côté des essais de pages.

```humalis
fonction retirer avec solde (nombre) et montant (nombre) rend nombre :
    si montant est superieur a solde :
        refuser "Solde insuffisant"
    rendre solde - montant

test "le retrait" :
    verifier que retirer(50, 20) vaut 30
    verifier que retirer(10, 30) refuse "Solde insuffisant"

page "compte" :
    titre "Compte"
```

### Les paquets

Un paquet Humalis rassemble des fonctions et des types pour plusieurs projets. `humalis paquet
nouveau dates-fr` crée `paquets/dates-fr/`, avec `paquet.humalis` (qui commence par `paquet
"dates-fr" version "1.0.0"`), un `package.json` pour le publier sur npm, et son mode d'emploi.
Un projet s'en sert avec `utiliser paquet "dates-fr"` : Humalis le cherche dans `paquets/` à côté du
projet, puis dans `node_modules/` (après `npm install dates-fr`). `humalis tester paquets/dates-fr`
lance ses essais.

`utiliser paquet "dates-fr" version "1.2"` demande une version : `1.2` accepte 1.2.0, 1.2.1…, `1` toute
version 1.x, `1.2.3` celle-là seulement. `humalis compile` écrit `humalis.verrou.json` à côté du projet :
la version exacte et l'empreinte de chaque paquet employé. Si un paquet change ensuite (une autre
version, ou ses fichiers), Humalis le signale ; on vérifie, puis on retire sa ligne du verrou pour
l'accepter.

Dans un paquet, `interne fonction …` et `interne type …` gardent un nom pour le paquet : le projet qui
l'utilise ne peut pas l'employer, et le paquet peut le changer sans rien casser.

```humalis
paquet "prix" version "1.0.0"

interne fonction arrondir avec p :
    rendre arrondi de (p * 100) / 100

fonction prix_ttc avec p :
    rendre arrondir(p * 1,2)
```

### Une valeur qui peut manquer : « ou rien »

Une valeur reçue, ou rendue, qui peut manquer s'écrit `ou rien` : `(client ou rien)`, `rend client ou
rien`. Une variable `= rien`, ou remplie par une fonction qui `rend … ou rien`, peut manquer aussi.
Dans une fonction, un événement ou un programme, on la vérifie avant de lire un de ses champs, sinon
le compilateur refuse : on lit sous `si c est different de rien :`, ou on sort plus haut avec `si c
est rien :` puis `rendre`, `refuser` ou `arreter`. Après `envoyer requete … dans c`, `c` a sa valeur.
Dans la page elle-même, une valeur absente s'affiche vide.

```humalis
type client :
    nom : texte
    ville : texte

fonction chercher avec clients (liste de clients) et nom (texte) rend client ou rien :
    pour chaque c dans clients :
        si c.nom est egal a nom :
            rendre c
    rendre rien

fonction ville_de avec c (client ou rien) rend texte :
    si c est rien :
        rendre "inconnue"
    rendre c.ville
```

### Les nombres entiers

`(nombre entier)` et `rend nombre entier` attendent un nombre sans virgule : une position, un
compteur. Un nombre à virgule écrit tel quel est refusé à la compilation ; une valeur calculée est
vérifiée à l'exécution, avec un message en français. `nombre` reste le nombre de tous les jours.
Sur iPhone, iPad, Mac, Android et Windows, un nombre entier est un vrai entier de 64 bits (`Int` en
Swift, `Long` en Kotlin, `long` en C#) : `+`, `-`, `*`, `quotient de` et `reste de` entre entiers
restent exacts bien au-delà de 2⁵³, un dépassement du plus grand entier est une erreur qui le dit, et
l'entier s'affiche chiffre à chiffre. `/` donne toujours un nombre à virgule. La valeur passée à une
fonction est vérifiée par celui qui appelle, avec le nom de la fonction dans le message. La cible C le
range aussi en entier ; ailleurs, c'est un nombre vérifié sans virgule, exact jusqu'à 2⁵³.

### Les décimaux exacts

Utilisez `decimal` pour les montants que chaque chiffre doit représenter exactement. Le type s’écrit
dans une variable, un paramètre, un retour ou un champ, et au pluriel dans `liste de decimaux`.
Un nombre écrit directement dans une case de ce type garde ses chiffres d’origine.

```humalis
programme :
    variable prix (decimal) = 0,10
    variable total (decimal) = prix + 0,20
    afficher "{total en euros}"
    variable approche = en nombre de total
    variable exact = en decimal de 2,5
    variable copie = en decimal de (lire json (en json de exact))
```

`+`, `-` et `*` calculent d’abord le résultat exact. S’il dépasse **28 chiffres dans son
coefficient** ou **28 chiffres après la virgule**, Humalis l’arrondit au plus grand nombre de
décimales qui tient dans ces limites. `/` applique la même règle avec un plafond de 20 décimales.
L’arrondi se fait une seule fois à partir du résultat exact, au plus proche, avec les égalités
arrondies en s’éloignant de zéro. Une partie entière qui dépasse 28 chiffres provoque une erreur.
Une conversion exige une valeur qui tient dans les limites après suppression des zéros initiaux et
des zéros finaux de la fraction.

`trier` ordonne les décimaux numériquement. `somme de`, `moyenne de`, `minimum de` et
`maximum de` rendent des décimaux, y compris zéro pour une liste vide. La moyenne applique la
règle de la division.

Les comparaisons portent sur la valeur exacte. Pour calculer avec une valeur de type `nombre` et une
valeur de type `decimal`, convertissez l’une des deux avec `en decimal de` ou `en nombre de`.
`en decimal de` accepte aussi un texte comme `"12,50"`. L’affichage groupe les milliers et utilise
la virgule. `en euros` affiche deux décimales. En JSON, un décimal est une chaîne canonique à point,
par exemple `"0.3"`. Une case déclarée `decimal` vérifie et convertit ce que rend `lire json`.
On peut aussi écrire `en decimal de` pour retrouver la valeur exacte.

### Une fonction pour toutes les sortes : « quelque chose »

`(liste de quelque chose) rend la meme chose` écrit une fonction qui marche pour une liste de
n'importe quoi, et rend la même sorte : appelée avec une liste de textes, elle rend un texte.
`autre chose` nomme une deuxième sorte, différente de la première.

```humalis
fonction dernier avec l (liste de quelque chose) rend la meme chose :
    rendre element (nombre de l) de l
```

### Un type pour toutes les sortes : « type boite de quelque chose »

Un type peut aussi laisser une sorte à choisir : `type boite de quelque chose :`, puis des champs de
type `quelque chose`. À l'emploi, on choisit la sorte : `boite de nombres`, `liste de boites de textes`.
Créée avec `boite avec contenu 3 et …`, la valeur est une boite de nombres, et le compilateur refuse de
la donner là où l'on attend une boite de textes. `type paire de quelque chose et autre chose :` déclare
deux sortes, choisies dans l'ordre : `paire de nombres et textes`. Un type générique peut avoir plusieurs
formes et des méthodes : une méthode qui `rend quelque chose` rend la sorte choisie.

```humalis
type resultat de quelque chose :
    reussi avec valeur : quelque chose
    echoue avec raison : texte

fonction moitie avec n (nombre) rend resultat de nombres :
    si reste de n par 2 est egal a 0 :
        rendre reussi avec valeur n / 2
    rendre echoue avec raison "{n} est impair"

programme :
    variable r = moitie(8)
    selon r :
        cas reussi :
            afficher r.valeur + 1
        cas echoue :
            afficher r.raison
```

### Les suites paresseuses : « produire »

Une fonction qui `rend suite de nombres` donne ses valeurs une à une avec `produire` : chaque valeur n'est
calculée qu'au moment où on la demande. `pour chaque n dans pairs(1000000)` ne calcule donc que ce que la
boucle lit, et `arreter` arrête la suite. Dans un programme, `lignes du fichier "gros.csv"` lit un fichier
une ligne à la fois, même s'il est plus grand que la mémoire.

```humalis
fonction pairs avec maximum (nombre) rend suite de nombres :
    pour chaque n de 0 a maximum :
        si reste de n par 2 est egal a 0 :
            produire n

programme :
    pour chaque n dans pairs(1000000) :
        si n est superieur a 10 :
            arreter
        afficher n
```

Une fonction qui rend une suite ne `rend` pas de valeur : elle produit chacune, et s'arrête à sa dernière
ligne. Les suites marchent partout : dans un programme (Node et C), sur le web, sur iPhone/Mac (Swift),
sur Android (Kotlin) et sur Windows (C#). `lignes du fichier` s'utilise dans un programme (Node ou C).

### Le calcul sur plusieurs cœurs : « en parallele »

En ajoutant `en parallele` à la fin de `transformer … avec f` ou de `filtrer … avec f`, le travail est
réparti sur tous les cœurs disponibles. Le résultat est exactement le même, et dans le même ordre, qu'en
séquentiel.

```humalis
fonction est_premier avec n (nombre) rend booleen :
    si n est inferieur a 2 :
        rendre faux
    variable d = 2
    tant que d * d est inferieur ou egal a n :
        si reste de n par d est egal a 0 :
            rendre faux
        changer d par d + 1
    rendre vrai

programme :
    variable nombres = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
    variable carres = transformer nombres avec (n donne n * n) en parallele
    variable grands = filtrer nombres avec est_premier en parallele
    afficher carres
    afficher grands
```

Chaque morceau devant rester indépendant, le compilateur refuse toute fonction qui change une variable
partagée, qui affiche, qui envoie ou qui attend. Sur le web (dans le navigateur), le calcul s'exécute en
séquentiel avec un avertissement du compilateur ; dans un programme Node (`worker_threads`), en C (`pthread`),
sur iPhone/Mac (`DispatchQueue.concurrentPerform`), sur Android (`parallelStream`) et sur Windows
(`Parallel.For`), il se répartit sur les cœurs.

### Les ensembles

Un ensemble garde chaque valeur une seule fois : `ensemble vide`, `ensemble de [1, 2, 2]`.
`ajouter x a e` n'ajoute pas un doublon ; `nombre de`, `contient`, `retirer` et `pour chaque`
marchent comme sur une liste. `union de a et b`, `intersection de a et b` et `difference de a et b`
rendent un ensemble. Dans un dictionnaire, `retirer la cle "a" de d` retire une clé.

### La bibliothèque : nombres, listes, empreinte, base64, CSV

| Phrase | Rend |
|---|---|
| `logarithme de x`, `exponentielle de x`, `tangente de x` | le logarithme népérien, l'exponentielle, la tangente (en radians) |
| `mediane de l`, `ecart type de l` | la valeur du milieu ; l'écart type de toute la population |
| `inverse de l` | la liste (ou le texte) à l'envers |
| `sans doublons de l` | chaque valeur une fois, dans l'ordre |
| `elements 2 a 4 de l` | les éléments de la position 2 à la 4 |
| `empreinte de t` | l'empreinte SHA-256 du texte, en hexadécimal |
| `identifiant unique` | un identifiant tiré au hasard (UUID) |
| `en base64 de t`, `depuis base64 de t` | le texte en base64, et retour |
| `en hexadecimal de t` | les octets UTF-8 du texte, deux chiffres hexadécimaux minuscules chacun (`"Aé"` → `41c3a9`) |
| `lire csv t` | une fiche de textes par ligne ; la première ligne nomme les champs (« ; » ou « , ») |
| `en csv de l` | la liste de fiches en CSV, avec « ; » |

### Essayer une ligne : « humalis essayer »

`humalis essayer` ouvre une invite : on tape une ligne Humalis et on voit le résultat. `2 + 3`
affiche 5 ; les variables, les fonctions et les types restent d'une ligne à l'autre ; une ligne qui
finit par deux-points ouvre un bloc, fermé par une ligne vide. Comme chaque entrée relance les
précédentes, ce qui agit hors du programme (écrire un fichier, lancer une commande, envoyer une
requête) s'essaie dans un fichier, avec `humalis lancer`. `quitter` ferme l'invite.

### Les contrats : « entre » et « exige que »

Un nombre reçu ou rendu peut porter ses bornes : `(nombre entre -90 et 90)`,
`rend nombre entre 0 et 100`. Un nombre écrit tel quel hors des bornes est refusé à la
compilation ; sinon, il est vérifié à l'exécution, et l'erreur dit les bornes.
`exige que compte est plus grand que 0` refuse la suite quand la condition n'est pas tenue, avec
un message qui la redit ; `essayer … si erreur` le rattrape.

```humalis
fonction moyenne avec total et compte (nombre entre 1 et 1000) rend nombre :
    exige que total est plus grand que 0
    rendre total / compte
```

### Les matrices

Une matrice est une liste de lignes de nombres, toutes de même longueur :
`matrice [[1, 2], [3, 4]]`. Une forme fausse écrite telle quelle est refusée à la compilation ;
sinon, l'erreur arrive à l'exécution et dit pourquoi.

| Phrase | Rend |
|---|---|
| `m + n`, `m - n` | la somme, la différence (deux matrices de même taille) |
| `2 * m` | chaque nombre multiplié par 2 |
| `m fois n` | le produit de deux matrices |
| `transposee de m` | les lignes deviennent les colonnes |
| `determinant de m` | le déterminant (exact quand les nombres sont entiers) |
| `matrice inverse de m` | l'inverse ; une matrice sans inverse est une erreur qui le dit |
| `identite de 3` | des 1 sur la diagonale, des 0 ailleurs |
| `element 1, 2 de m` | la ligne 1, colonne 2 |
| `produit scalaire de u et v` | la somme des produits deux à deux de deux listes de nombres |

Les résultats à virgule des matrices (produit, produit scalaire, déterminant et inverse) sont arrondis à 12 chiffres significatifs, identiques sur toutes les cibles ; les résultats entiers restent exacts.

Chaque cible s'appuie sur la bibliothèque de calcul de sa plateforme (toutes sous licence permissive, liées uniquement quand le programme s'en sert) : Accelerate sur Apple et sur macOS en C, OpenBLAS sur Linux en C (avec repli autonome en C pur), EJML sur Android, Math.NET Numerics sur Windows, et tableaux plats `Float64Array` (avec porte WebAssembly à la demande) sur le web et Node.

### Algèbre linéaire : systèmes, valeurs propres et décompositions

| Phrase | Rend |
|---|---|
| `resoudre systeme m et b` | la solution `x` de `m·x = b` (`b` liste de nombres ou matrice) |
| `valeurs propres de m` | liste de fiches `{ reelle, imaginaire }` triées par module décroissant |
| `vecteurs propres de m` | fiche `{ valeurs, vecteurs }` (colonnes normalisées, signe fixé) |
| `decomposition lu de m` | fiche `{ l, u, p }` avec `p·m = l·u` |
| `decomposition qr de m` | fiche `{ q, r }` avec `m = q·r` |
| `decomposition cholesky de m` | matrice triangulaire inférieure `l` (`m = l·lᵀ`, matrice symétrique définie positive) |
| `decomposition svd de m` | fiche `{ u, valeurs, vt }` avec `m = u·Σ·vt` |

```humalis
programme :
    variable m = matrice [[3, 2], [1, 4]]
    variable x = resoudre systeme m et [7, 9]
    variable sym = matrice [[4, 1], [1, 3]]
    variable vp = valeurs propres de sym
    variable propre = vecteurs propres de sym
    variable lu = decomposition lu de m
    variable qr = decomposition qr de sym
    variable chol = decomposition cholesky de sym
    variable svd = decomposition svd de matrice [[3, 2, 2], [2, 3, -2]]
    afficher "{joindre x avec ", "} ; {element 1, 1 de chol} ; {joindre svd.valeurs avec ", "}"
```

Les erreurs numériques sont explicites en français (matrice non carrée, système sans solution unique, matrice non symétrique définie positive…). Le bruit du calcul ne s'affiche pas : un coefficient d'une solution qui ne pèse rien dans aucune équation vaut 0, comme une valeur propre ou singulière mille milliards de fois plus petite que la plus grande. L'[exemple d'algèbre linéaire](../exemples/calcul/algebre-lineaire.humalis) regroupe ces opérations.

### Transformée de Fourier

| Phrase | Rend |
|---|---|
| `spectre de signal` | liste des amplitudes réelles du spectre (toute taille `n ≥ 1`) |
| `transformee de fourier de signal` | liste de fiches `{ reelle, imaginaire, amplitude, phase }` |
| `transformee inverse de fourier de tf` | liste de nombres (signal temporel reconstruit) |

```humalis
programme :
    variable signal = [1, 0, -1, 0, 1, 0, -1, 0]
    variable amp = spectre de signal
    variable tf = transformee de fourier de signal
    variable retour = transformee inverse de fourier de tf
    afficher "Amplitude : {element 3 de amp} ; retour : {joindre retour avec ", "}"
```

Le calcul tourne en `O(n log n)` sur toutes les tailles (puissances de 2 et tailles quelconques ; `vDSP` d'Accelerate sur Apple), avec résultats identiques à 12 chiffres significatifs sur toutes les cibles. Voir l'[exemple d'analyse spectrale](../exemples/calcul/analyse-spectrale.humalis).

### Équations différentielles ordinaires

`resoudre equation differentielle f depuis y0 de t0 a t1 avec pas h` intègre le système `y'(t) = f(t, y)` avec un solveur adaptatif Dormand-Prince RK45 et rend une liste de fiches `{ t, y }` échantillonnées tous les `h`. Ajouter `methode raide` à la fin bascule sur un solveur implicite L-stable (SDIRK3(2)) pour les systèmes raides (cinétique chimique, circuits, mécanique raide). `f` peut être une fonction nommée ou une fonction anonyme `(t et y donne …)`.

```humalis
fonction ressort avec t (nombre) et y (liste de nombres) rend liste de nombres :
    rendre [element 2 de y, -4 * element 1 de y - 0,5 * element 2 de y]

programme :
    variable traj = resoudre equation differentielle ressort depuis [1, 0] de 0 a 2 avec pas 1
    variable raide = resoudre equation differentielle (t et y donne [-100 * element 1 de y]) depuis [1] de 0 a 1 avec pas 0,5 methode raide
    variable fin = element (nombre de traj) de traj
    variable fin_raide = element (nombre de raide) de raide
    afficher "t={fin.t} : {element 1 de fin.y} ; raide : {element 1 de fin_raide.y}"
```

Voir l'[exemple du ressort et de Robertson](../exemples/calcul/simulation-ressort.humalis).

### Statistiques avancées

| Phrase | Rend |
|---|---|
| `variance de l` | variance de population (`ddof = 0`), comme `ecart type de l` |
| `ecart type echantillon de l` | écart-type corrigé d'échantillon (`ddof = 1`, `n ≥ 2`) |
| `quantile q de l` | quantile d'ordre `q` entre `0` et `1` (interpolation linéaire) |
| `covariance de xs et ys` | covariance d'échantillon (`ddof = 1`) |
| `correlation de xs et ys` | coefficient de corrélation linéaire de Pearson (`-1` à `1`) |
| `regression lineaire de xs et ys` | fiche `{ pente, ordonnee, r2 }` (moindres carrés) |
| `test de student de gr1 et gr2` | fiche `{ t, p }` (test de Welch bilatéral à deux échantillons) |

Les unités de mesure se propagent automatiquement : `ecart type echantillon de` et `quantile` gardent l'unité de la liste, `variance de` rend l'unité au carré, `covariance` et `regression lineaire` (`.pente` et `.ordonnee`) portent les unités correspondantes, tandis que `correlation`, `.r2`, `.t` et `.p` sont sans dimension.

```humalis
programme :
    variable mesures = [1,2 metres, 1,5 metres, 1,8 metres, 2,1 metres]
    variable v = variance de mesures
    variable s = ecart type echantillon de mesures
    variable med = quantile 0,5 de mesures
    variable xs = [1, 2, 3, 4]
    variable ys = [2,1, 3,9, 6,2, 8,0]
    variable cov = covariance de xs et ys
    variable corr = correlation de xs et ys
    variable reg = regression lineaire de xs et ys
    variable test = test de student de [10, 11, 10,5] et [14, 15, 14,5]
    afficher "{v} ; {s} ; {med} ; cov={cov} ; r={corr} ; pente={reg.pente} ; p={test.p}"
```

Voir l'[exemple d'analyse statistique](../exemples/calcul/analyse-statistique.humalis).

### Optimisation linéaire, combinatoire, tournées et emplois du temps

Humalis résout quatre familles de problèmes d'optimisation localement sur **programme Node** (`--cible programme`, `humalis lancer`), **programme C natif** (`--cible programme --natif`), **web et bureau** (`--cible web`, `--cible linux`), **serveur** (`--cible serveur`), **Apple** (`--cible apple`), **Android** (`--cible android`) et **Windows** (`--cible windows`). Le compilateur choisit automatiquement le moteur adapté : **HiGHS** (licence MIT, variante sans HiPO) pour les modèles linéaires et en nombres entiers mixtes, et **Google OR-Tools** (licence Apache 2.0) pour la programmation par contraintes (CP-SAT), les tournées de véhicules et les emplois du temps.

| Phrase | Sens |
|---|---|
| `choisir x (nombre entre 0 et 100)` | décision continue bornée (`au moins`, `au plus`, ou sans borne) |
| `choisir n (nombre entier entre 0 et 50)` | décision entière bornée |
| `choisir retenu (booleen)` | décision oui/non (`vrai` ou `faux`) |
| `choisir q pour chaque p dans liste (…)` | une décision par élément d'une liste ou d'un tableau (`q de p`, rendue en `liste`) |
| `choisir flux pour chaque e dans origines et chaque m dans destinations (…)` | décision à deux entrées (`flux de e, m`, rendue en `matrice`) |
| `maximiser <expr>` / `minimiser <expr>` | objectif linéaire (facultatif : sans lui, recherche d'une solution réalisable) |
| `contrainte <expr> est inferieur ou egal a <expr>` | contrainte linéaire (`est superieur ou egal a`, `est egal a`, répétable par `pour chaque`) |
| `contrainte tous differents pour chaque t dans liste : …` | toutes valeurs distinctes (ou `tous differents parmi [x, y, z]`) — bascule vers OR-Tools CP-SAT |
| `contrainte si <cond> alors <cond>` | implication logique (`et`, `ou`, `non`, comparaisons) — bascule vers OR-Tools CP-SAT |
| `contrainte au moins k parmi […]` | cardinalité (`au plus k parmi […]`, `exactement k parmi […]`) — bascule vers OR-Tools CP-SAT |
| `en au plus 5 secondes` | délai maximal en secondes (30 secondes par défaut) |
| `resoudre fichier modele "modele.mps"` | résout un fichier `.lp` ou `.mps` relatif au projet (`en au plus … secondes` facultatif) |

Le compilateur vérifie la linéarité, l'homogénéité des unités de mesure et les domaines entiers bornés (en mode combinatoire) avant d'appeler le moteur, puis rend une fiche `{ statut, objectif, ecart, duree, solution }`. `statut` vaut `"optimal"`, `"realisable"`, `"impossible"`, `"non borne"` ou `"temps depasse"` ; `objectif` vaut `rien` s'il n'y a pas de solution ou pas de but.

```humalis
programme :
    variable plan = optimiser :
        choisir chaises (nombre entier entre 0 et 100)
        choisir tables (nombre entier entre 0 et 100)
        maximiser 30 * chaises + 50 * tables
        contrainte chaises + 2 * tables est inferieur ou egal a 120
        contrainte 2 * chaises + tables est inferieur ou egal a 100
        en au plus 5 secondes
    si plan.statut est egal a "optimal" :
        afficher "Gain : {plan.objectif} € ({plan.solution.chaises} chaises, {plan.solution.tables} tables)"
    sinon :
        afficher "Pas de solution optimale : {plan.statut}"
```

Les décisions peuvent porter directement sur un tableau de données ou sur deux listes (transport), et les unités de mesure (`kilogrammes`, `grammes`, `heures`…) se propagent automatiquement vers `plan.objectif` et `plan.solution` :

```humalis
type produit :
    nom : texte
    marge : nombre
    heures : nombre
    stock_max : nombre entier

programme :
    variable catalogue (tableau de produit) = lire tableau "catalogue.csv"
    variable plan = optimiser :
        choisir quantite pour chaque p dans catalogue (nombre entier entre 0 et p.stock_max)
        maximiser somme pour chaque p dans catalogue de p.marge * (quantite de p)
        contrainte somme pour chaque p dans catalogue de p.heures * (quantite de p) est inferieur ou egal a 160
        en au plus 10 secondes
    variable modele = resoudre fichier modele "modeles/production.mps" en au plus 30 secondes
    afficher "{plan.statut} ({plan.objectif}) ; fichier : {modele.statut}"
```

```csv catalogue.csv
nom;marge;heures;stock_max
Pain;4;1;60
Brioche;9;2;40
```

Avec `tous differents`, `si … alors` ou `au moins / au plus / exactement … parmi` (ou sur un problème entier borné sans objectif), `optimiser :` bascule automatiquement sur OR-Tools CP-SAT :

```humalis
programme :
    variable lignes = [1, 2, 3, 4]
    variable plan = optimiser :
        choisir col pour chaque i dans lignes (nombre entier entre 1 et 4)
        contrainte tous differents pour chaque i dans lignes : col de i
        contrainte tous differents pour chaque i dans lignes : (col de i) + i
        contrainte tous differents pour chaque i dans lignes : (col de i) - i
        en au plus 5 secondes
    afficher "{plan.statut} : {plan.solution.col}"
```

Pour les **tournées de véhicules** (dépôt, capacités homogènes ou hétérogènes, fenêtres horaires, durée de service, matrice de durées, `sans retour au depot`, `cout fixe … par vehicule`), `planifier tournees :` appelle OR-Tools Routing et rend `{ statut, distance_totale, duree, tournees }` :

```humalis
type client :
    nom : texte
    colis : nombre entier
    ouverture : nombre entier
    fermeture : nombre entier

programme :
    variable clients = [client avec nom "Boulangerie" et colis 12 et ouverture 0 et fermeture 120, client avec nom "Épicerie" et colis 8 et ouverture 60 et fermeture 240, client avec nom "Cantine" et colis 15 et ouverture 30 et fermeture 180]
    variable trajets = matrice [[0, 5, 8, 6], [5, 0, 4, 7], [8, 4, 0, 3], [6, 7, 3, 0]]
    variable plan = planifier tournees :
        depot 1
        arrets clients
        vehicules 2 avec capacite 25
        distances trajets
        demande colis
        fenetres de ouverture a fermeture
        duree de service 10
        en au plus 10 secondes
    si plan.statut est egal a "trouve" :
        afficher "Distance totale : {plan.distance_totale}"
        pour chaque t dans plan.tournees :
            afficher "Véhicule {t.vehicule} : {joindre t.etapes avec " -> "} (charge {t.charge})"
```

Pour l'**ordonnancement d'atelier et les emplois du temps** (intervalles sans chevauchement par ressource, précédences `ordre … avant …` / `ordres`, indisponibilités `indisponible … de … a …`, `minimiser duree totale` ou `minimiser retards`), `planifier emploi du temps :` appelle OR-Tools CP-SAT et détecte les cycles de précédences dès la compilation :

```humalis
type operation :
    nom : texte
    duree : nombre entier
    poste : texte

programme :
    variable ops = [operation avec nom "Découpe" et duree 30 et poste "scie", operation avec nom "Perçage" et duree 20 et poste "perceuse", operation avec nom "Assemblage" et duree 45 et poste "etabli", operation avec nom "Vernis" et duree 25 et poste "etabli"]
    variable horaire = planifier emploi du temps :
        taches ops avec duree duree et ressource poste
        horizon 240
        ordre "Découpe" avant "Assemblage"
        ordre "Perçage" avant "Assemblage"
        ordre "Assemblage" avant "Vernis"
        minimiser duree totale
        en au plus 10 secondes
    si horaire.statut est egal a "optimal" ou horaire.statut est egal a "realisable" :
        afficher "Durée totale : {horaire.duree_totale} min"
        pour chaque e dans horaire.etapes :
            afficher "{e.nom} ({e.ressource}) : {e.debut} à {e.fin}"
```

Pour les **affectations** (`affecter <sources> a <cibles> :`), les modèles purement linéaires (`cout`, `chaque element de … recoit …`, `interdit`, `oblige`, `minimiser cout total`) sont résolus par HiGHS ; l'ajout de contraintes logiques (`contrainte si … alors …`, `contrainte au plus … parmi […]`) bascule automatiquement vers OR-Tools CP-SAT :

```humalis
programme :
    variable equipe = ["Awa", "Léo", "Mina"]
    variable creneaux = ["Matin", "Midi", "Soir"]
    variable couts = matrice [[2, 5, 8], [4, 2, 6], [7, 4, 1]]
    variable rep = affecter equipe a creneaux :
        cout couts
        chaque element de equipe recoit exactement 1
        chaque element de creneaux recoit exactement 1
        interdit "Awa" sur "Soir"
        minimiser cout total
        en au plus 5 secondes
    si rep.statut est egal a "optimal" :
        pour chaque aff dans rep.affectations :
            afficher "{aff.source} -> {aff.cible} (coût {aff.cout})"
```

Dans une **page web ou de bureau** (`--cible web`, `--cible linux`), HiGHS (WebAssembly servi localement, jamais sur un CDN) s'exécute dans un **Web Worker** pour que l'interface reste cliquable pendant le calcul. Les calculs OR-Tools dans une page web sont refusés par défaut (`HUM-4092`) afin d'éviter de télécharger des dizaines de mégaoctets dans le navigateur : placez-les dans une action du **serveur**, ou fournissez localement `or-tools-wasm` via la variable `HUMALIS_ORTOOLS_WASM`. Sur **serveur** (`--cible serveur`), HiGHS tourne dans `worker_threads` et OR-Tools dans un processus enfant asynchrone, hors transaction de base de données et sous une file de concurrence bornée (`HUMALIS_OPTIM_FILS`, 2 par défaut ; `HUMALIS_OPTIM_FILE_MAX`, 32 par défaut ; `HUMALIS_OPTIM_DELAI_MAX`, 30 s par défaut, 10 s sans clause `en au plus`), protégés par les droits de la route.

```humalis
page "planification" :
    titre "Planification"
    variable stock = 120
    variable statut = ""
    variable gain = 0
    texte "{statut} — {gain} €"
    bouton "Calculer"
    quand l'utilisateur clique sur "Calculer" :
        variable plan = optimiser :
            choisir chaises (nombre entier entre 0 et 100)
            choisir tables (nombre entier entre 0 et 100)
            maximiser 30 * chaises + 50 * tables
            contrainte chaises + 2 * tables est inferieur ou egal a stock
            contrainte 2 * chaises + tables est inferieur ou egal a 100
            en au plus 5 secondes
        changer statut par plan.statut
        changer gain par plan.objectif

serveur "atelier" :
    roles gerant et livreur
    donnee tournee_jour :
        statut : texte
        distance_totale : nombre
    route "tournees" :
        connecte peut lire tournee_jour
        seul gerant peut creer tournee_jour
        seul gerant peut faire "calculer" sur tournee_jour :
            calcul d = matrice [[0, 4, 8], [4, 0, 6], [8, 6, 0]]
            calcul res = planifier tournees :
                depot 1
                vehicules 1
                distances d
                en au plus 10 secondes
            changer tournee_jour.statut par res.statut
            changer tournee_jour.distance_totale par res.distance_totale
```

| Cible | HiGHS 1.16.1 (MIT) | Google OR-Tools 9.15 (Apache 2.0) |
|---|---|---|
| Programme Node / `humalis lancer` | WebAssembly local (`worker_threads`) | Enveloppe C native (`humalis-ortools-cli`) |
| Programme C natif (`--cible programme --natif`) | `libhighs.a` + enveloppe C `humalis-optim.h` | `libortools` + enveloppe C `humalis-ortools.h` |
| Serveur (`--cible serveur`) | `worker_threads` + file bornée | Processus asynchrone + file bornée |
| Web / Bureau (`--cible web`, `--cible linux`) | WebAssembly local en Web Worker | Optionnel via `HUMALIS_ORTOOLS_WASM` (sinon `HUM-4092`) |
| Apple (`--cible apple`) | `Highs.xcframework` (`Task.detached`) | Refusé sur mobile (`HUM-4093` : calculer sur le serveur) |
| Android (`--cible android`) | NDK / JNI (`Dispatchers.Default`) | Refusé sur mobile (`HUM-4093` : calculer sur le serveur) |
| Windows (`--cible windows`) | `humalis-optim.dll` toute prête, par P/Invoke (`Task.Run`) | `humalis-ortools.dll` toute prête, par P/Invoke (`Task.Run`) |
| Site statique (`--statique`), `carte`, `godot`, `ros2` | Refusé (`HUM-4091`) | Refusé (`HUM-4091`) |

**OR-Tools et la machine du serveur** : HiGHS marche partout tel quel. OR-Tools, lui, est un programme propre à chaque système : celui que `humalis compile` met dans `optim/ortools/` vaut pour la machine qui a compilé. Compilé sur un Mac et installé sur un serveur Linux, le projet a besoin du sien :

```sh
apt-get install g++     # Debian, Ubuntu : le compilateur C++
npm run ortools         # dans le dossier du serveur, une fois
```

La commande télécharge la version officielle, vérifie son empreinte SHA-256 et range le programme avec ses bibliothèques dans `optim/ortools/linux-x64/` (ou `linux-arm64`). Ce dossier se copie entre deux machines du même système. L'image de `deploiement/Dockerfile` l'installe toute seule. S'il manque, le serveur le dit au démarrage, et seules les demandes qui l'emploient répondent 503. Alpine n'est pas possible : prends un système à glibc, comme Debian ou Ubuntu.

**Sécurité et plafonds** : avant d'appeler le solveur, Humalis borne le nombre de variables (`HUMALIS_OPTIM_MAX_VARS`, 50 000 sur serveur/web), de contraintes (`HUMALIS_OPTIM_MAX_ROWS`, 100 000), d'arrêts (`HUMALIS_OPTIM_MAX_ARRETS`, 500), de tâches (`HUMALIS_OPTIM_MAX_TACHES`, 2 000) et la taille des fichiers `.lp`/`.mps` (`HUMALIS_OPTIM_TAILLE_MAX_FICHIER`, 10 Mo, confinés dans `HUMALIS_DOSSIER_MODELES` sur serveur, sans `..` ni liens symboliques sortants).

Voir l'exemple complet « La Boulangerie-Livraison » dans [exemples/optimisation/](../exemples/optimisation/LISEZMOI.md) : [boulangerie-production.humalis](../exemples/optimisation/boulangerie-production.humalis), [boulangerie-tournees.humalis](../exemples/optimisation/boulangerie-tournees.humalis), [boulangerie-atelier.humalis](../exemples/optimisation/boulangerie-atelier.humalis) et [boulangerie.humalis](../exemples/optimisation/boulangerie.humalis), ainsi que les exemples courts [production.humalis](../exemples/optimisation/production.humalis), [tournees.humalis](../exemples/optimisation/tournees.humalis) et [atelier.humalis](../exemples/optimisation/atelier.humalis).

### Calcul symbolique exact

Humalis manipule des expressions mathématiques exactes (type `formule`) grâce au moteur **SymEngine 0.15.0** (licence MIT, compilé avec `boostmp` sous licence Boost 1.0, sans GMP ni FLINT ni aucune bibliothèque LGPL) et une couche C++ MIT d'intégration, de factorisation et de limites, avec des résultats strictement identiques sur **programme Node** (`--cible programme`, `humalis lancer`), **programme C natif** (`--cible programme --natif`), **web et bureau** (`--cible web`, `--cible linux`), **serveur** (`--cible serveur`), **Apple** (`--cible apple`), **Android** (`--cible android`) et **Windows** (`--cible windows`). Le calcul symbolique est refusé sur les sites statiques (`--cible web --statique`), les cartes (`carte`), Godot et ROS 2.

| Phrase | Résultat |
|---|---|
| `symbole x` ou `symbole x, y, t` | déclare des inconnues mathématiques de type `formule` |
| `pi`, `constante e`, `infini` | constantes symboliques exactes |
| `lire formule "x^3 - 3*x + 1"` | `formule` lue depuis un texte (`+`, `-`, `*`, `/`, `^`, parenthèses, `sin`, `cos`, `tan`, `atan`, `asin`, `acos`, `exp`, `ln`/`log`, `racine`/`sqrt`, `abs`, `pi`, `e`, `I`, `infini`) |
| `en latex de f` | `texte` au format LaTeX |
| `en fonction de x de f` (ou `en fonction de x et y de f`) | fonction numérique `(nombre…) -> nombre` utilisable dans `transformer … avec`, les graphiques et `resoudre equation differentielle` |
| `derivee de f par rapport a x` | `formule` (dérivée première) |
| `derivee d'ordre n de f par rapport a x` | `formule` (dérivée d'ordre entier $1 \le n \le 20$) |
| `gradient de f par rapport a [x, y]` | `liste de formules` (dérivées partielles dans l'ordre) |
| `developper f` | `formule` développée |
| `simplifier f` | `formule` simplifiée (fractions rationnelles, trigonométrie, `exp`/`ln`) |
| `factoriser f` | `formule` factorisée (facteur commun, identités remarquables, polynômes sur $\mathbb{Q}$) |
| `substituer x par expr dans f` (ou `x par e1 et y par e2 dans f`) | `formule` après remplacement simultané |
| `evaluer f avec x = 2` (ou `avec x = 2 et y = 3`) | `nombre` (erreur claire si des symboles restent libres) |
| `valeur numerique de f` | `nombre` pour une formule constante (`pi / 6`, `racine de 2`…) |
| `f est equivalente a g` (ou `n'est pas equivalente a`) | `booleen` (égalité algébrique et trigonométrique exacte) |
| `resoudre equation g est egal a d pour x` (option `dans les complexes`) | `liste de formules` (solutions réelles exactes par défaut, chaque racine vérifiée par substitution) |
| `resoudre equations [eq1, eq2, …] pour [x, y, …]` | `dictionnaire` des solutions exactes par symbole, ou `rien` sans solution unique |
| `primitive de f par rapport a x` | `formule` exacte vérifiée par dérivation (refus propre si aucune forme fermée, ex. `exp(-x^2)`) |
| `integrale de f par rapport a x de debut a fin` | `formule` exacte (refus propre si non intégrable en forme fermée ou divergente) |
| `serie de f par rapport a x [autour de c] a l'ordre n` | `formule` (polynôme de Taylor tronqué à l'ordre $0 \le n \le 30$, autour de `0` par défaut) |
| `limite de f quand x tend vers cible` (options `par la droite`, `par la gauche`) | `formule` (`nombre` exact, `infini`, `-infini` ; refus propre si inexistante ou oscillante) |

Dès qu'une expression fait intervenir un `symbole` ou une `formule`, le compilateur propage le contexte rationnel exact : `(1 / 3) * x` reste la fraction exacte `(1/3)*x` (jamais `0,333333333333`), et `0,5 * x` devient `(1/2)*x`. Pour les calculs purement numériques sans symbole, rien ne change.

```humalis
programme :
    symbole x, y
    variable f = (1 / 3) * puissance de x par 3 - 3 * x + 1
    variable df = derivee de f par rapport a x
    variable d2f = derivee d'ordre 2 de f par rapport a x
    variable p = developper (puissance de (x + 1) par 3)
    variable q = factoriser (puissance de x par 2 - 5 * x + 6)
    variable s = simplifier (puissance de (sinus de x) par 2 + puissance de (cosinus de x) par 2)
    variable racines = resoudre equation (puissance de x par 2 - 5 * x + 6) est egal a 0 pour x
    variable sys = resoudre equations [x + y est egal a 5, 2 * x - y est egal a 1] pour [x, y]
    variable aire = integrale de (3 * puissance de x par 2 + cosinus de x) par rapport a x de 0 a pi
    variable dl = serie de (sinus de x) par rapport a x autour de 0 a l'ordre 5
    variable lim = limite de (sinus de x / x) quand x tend vers 0

    afficher "f'(x) = {df} ; factorisé : {q} ; simplifié : {s}"
    afficher "racines : {joindre racines avec ", "} ; x = {valeur de "x" dans sys}"
    afficher "aire : {aire} ; série : {dl} ; limite : {lim} ; LaTeX : {en latex de f}"
```

Dans une **page web ou de bureau** (`--cible web`, `--cible linux`), SymEngine WebAssembly (servi localement par le projet, jamais sur un CDN) s'exécute dans un **Web Worker** dédié afin que l'interface reste cliquable ; `en fonction de x de f` produit une fonction numérique synchrone sans `eval` ni `new Function`, directement exploitable dans `transformer … avec` et les graphiques. Sur **serveur** (`--cible serveur`), les calculs symboliques tournent dans `worker_threads` hors transaction de base de données et sous une file bornée (`HUMALIS_SYMBOLIQUE_FILS`, 2 par défaut ; `HUMALIS_SYMBOLIQUE_FILE_MAX`, 32 par défaut ; `HUMALIS_SYMBOLIQUE_DELAI_MAX`, 5 s par défaut).

```humalis
page "calculatrice" :
    titre "Calculatrice symbolique"
    variable saisie = "x^3 - 3*x + 1"
    variable derivee_txt = ""
    champ saisie avec indice "Formule en x"
    texte "f'(x) = {derivee_txt}"
    bouton "Dériver"
    quand l'utilisateur clique sur "Dériver" :
        symbole x
        variable f = lire formule saisie
        variable df = derivee de f par rapport a x
        changer derivee_txt par "{df}"

serveur "labo" :
    roles chercheur
    donnee etude :
        formule_texte : texte
        derivee_texte : texte
    route "etudes" :
        connecte peut lire etude
        seul chercheur peut creer etude
        seul chercheur peut faire "deriver" sur etude :
            symbole x
            calcul f = lire formule etude.formule_texte
            calcul df = derivee de f par rapport a x
            changer etude.derivee_texte par "{df}"
```

| Cible | Moteur SymEngine 0.15.0 (`boostmp`, MIT) |
|---|---|
| Programme Node / `humalis lancer` | WebAssembly local (`humalis-symbolique.wasm`) |
| Programme C natif (`--cible programme --natif`) | `libsymengine.a` + enveloppe C++ `humalis-symbolique.h` |
| Serveur (`--cible serveur`) | WebAssembly dans `worker_threads`, hors transaction, file et délai bornés |
| Web / Bureau (`--cible web`, `--cible linux`) | WebAssembly local dans un Web Worker dédié (zéro CDN, CSP `wasm-unsafe-eval`) |
| Apple (`--cible apple`) | `HumalisSymbolique.xcframework` (`Task.detached`) |
| Android (`--cible android`) | NDK / JNI `libsymbolique_humalis.so` (`Dispatchers.Default`) |
| Windows (`--cible windows`) | `humalis-symbolique.dll` toute prête, par P/Invoke (`Task.Run`) |
| Site statique (`--statique`), `carte`, `godot`, `ros2` | Refusé explicitement à la compilation |

**Sécurité et plafonds** : les formules littérales de `lire formule` sont validées dès la compilation ; à l'exécution, le lecteur et les opérations symboliques bornent la longueur (≤ 4 096 caractères), la profondeur d'imbrication (≤ 64), le nombre de symboles distincts (≤ 64), les ordres de dérivation (≤ 20) et de série (≤ 30), les exposants et tailles d'expansion (rejet rapide de `(x+1)^100000`, `2^(2^100)`, formule de 1 Mo, imbrication de 500 niveaux) ainsi que le temps de calcul (arrêt propre du worker). Toutes les erreurs — ainsi que tout refus hors forme fermée (ex. `primitive de (exponentielle de (-puissance de x par 2))`) — sont rattrapables par `essayer … si erreur`.

Voir l'exemple complet « Étude de fonction et mécanique » dans [exemples/symbolique/](../exemples/symbolique/LISEZMOI.md) : [etude-fonction.humalis](../exemples/symbolique/etude-fonction.humalis) et [mecanique.humalis](../exemples/symbolique/mecanique.humalis), ainsi que les exemples courts [derivees.humalis](../exemples/symbolique/derivees.humalis) et [analyse.humalis](../exemples/symbolique/analyse.humalis).

### Le calcul sur la carte graphique

La carte graphique fait des milliers de calculs en même temps. `sur la carte graphique`
envoie une opération entière, ou une boucle dont les tours vont en même temps :

```humalis
fonction limite avec v (nombre) et haut (nombre) rend nombre :
    si v est superieur a haut :
        rendre haut
    rendre v

fonction avancer avec xs (liste de nombres) et vitesses (liste de nombres) et duree (nombre) rend liste de nombres :
    variable suivantes = liste de nombre de xs fois 0
    pour chaque i de 1 a nombre de xs sur la carte graphique :
        changer element i de suivantes par limite(element i de xs + element i de vitesses * duree, 1000)
    rendre suivantes

programme :
    variable xs = liste de 100000 fois 1
    variable vitesses = liste de 100000 fois 2
    variable apres = avancer(xs, vitesses, 0,5)
    variable total = somme de apres sur la carte graphique
    variable racines = transformer [1, 4, 9] avec (x donne racine de x) sur la carte graphique
    variable m = matrice [[1, 2], [3, 4]]
    variable carre = m fois m sur la carte graphique
    afficher "{total}, {joindre racines avec ", "}, {element 1, 1 de carre}"
```

- `m fois n`, `transformer … avec f` et `somme de …` prennent `sur la carte graphique`
  à la fin ; une boucle, à la fin de son intervalle :
  `pour chaque i de 1 a n sur la carte graphique :`.
- La carte calcule en **précision simple** (7 chiffres environ) : WebGPU et Metal n'ont
  pas de double. Sans carte (serveur, programme Node, cible C, Windows, navigateur sans
  WebGPU, téléphone sans OpenGL ES 3.1), le même calcul se fait sur le processeur, en
  précision simple aussi : les résultats sont les mêmes, à 6 chiffres près (le sinus
  ou la racine peuvent différer au dernier chiffre). Une somme s'additionne toujours
  dans le même ordre.
- Ce qui va sur la carte : des nombres, des booléens, des listes de nombres lues par
  position (`element i de xs`, `nombre de xs`), des variables, `si`, des boucles
  `pour chaque k de a a b` et `repeter`, les calculs (`racine`, `puissance`, `sinus`,
  `reste`, `quotient`…) et les fonctions du fichier qui ne font que calculer (sans
  s'appeler elles-mêmes). Le compilateur refuse le reste, avec la ligne : un texte,
  une fiche, un affichage, une requête.
- Chaque tour n'écrit que dans **la case de son tour** (`changer element i de sortie par …`)
  d'une liste déclarée avant la boucle, avec sa longueur. Il ne change pas une variable
  d'avant la boucle, et ne lit une liste qu'il écrit qu'à sa propre case : les tours
  vont en même temps. `passer au suivant` finit le tour ; `arreter` ne sert que dans
  une boucle du tour. Une lecture hors de la liste vaut 0.
- Le calcul attend son résultat, comme une requête : il s'écrit dans un événement, une
  tâche, le programme ou une fonction (qui attend alors à son tour), jamais dans ce
  que la page affiche.
- Où il tourne : WebGPU sur le web et le bureau, Metal sur iPhone, iPad et Mac,
  OpenGL ES 3.1 sur Android ; le processeur ailleurs. L'[exemple de la carte
  graphique](../exemples/carte-graphique.humalis) fait vivre le jeu de la vie.

### Un nuanceur de calcul écrit à la main

`sur la carte graphique depuis` indique des fichiers à côté de la source Humalis.
Utilisez WGSL pour `web` (bureau compris), Metal pour `apple` et GLSL ES 3.1 pour `android`.
Si la plateforme ou l'appareil ne peut pas exécuter le nuanceur, la fonction joue son corps
Humalis. L'appel peut attendre. Écrivez-le dans un événement, une tâche, un programme
ou une autre fonction.

Chaque tampon contient des nombres flottants de 32 bits. Le tampon 0, en lecture seule,
contient `p[0]`, le nombre d'éléments de sortie, puis chaque paramètre dans l'ordre de la
déclaration. Pour une liste, le paramètre contient sa longueur. Viennent ensuite les listes
d'entrée `b0`, `b1` et ainsi de suite, puis le tampon `sortie`, rempli de zéros au départ.
Attribuez les mêmes indices de liaison dans chaque nuanceur. Un résultat numérique occupe
une case. Une liste de sortie prend la longueur de la première liste reçue. Le groupe a 64 fils
sur le web et Android, et jusqu'à 64 sur Metal. Sur le web et Android, aplatissez les coordonnées
globales avec `id.x + id.y * 4194240`. Sur Metal, utilisez la position linéaire du fil.
Vérifiez `i < p[0]` avant tout accès. Le compilateur vérifie la définition du point d'entrée
(`principal` en WGSL et Metal, `main` en GLSL) et la largeur du groupe en WGSL et GLSL.

```humalis
fonction ajuster avec pixels (liste de nombres) et facteur (nombre entier) rend liste de nombres sur la carte graphique depuis web "./natif/ajuster.wgsl" :
    variable sortie = liste de nombre de pixels fois 0
    pour chaque i de 1 a nombre de pixels :
        changer element i de sortie par element i de pixels * facteur
    rendre sortie

page "accueil" :
    titre "Ajuster des pixels"
    bouton "Calculer"
    quand l'utilisateur clique sur "Calculer" :
        variable pixels = ajuster([2, 4], 3)
        afficher "{element 1 de pixels}, {element 2 de pixels}"
```

```wgsl natif/ajuster.wgsl
@group(0) @binding(0) var<storage, read> p: array<f32>;
@group(0) @binding(1) var<storage, read_write> b0: array<f32>;
@group(0) @binding(2) var<storage, read_write> sortie: array<f32>;

@compute @workgroup_size(64)
fn principal(@builtin(global_invocation_id) id: vec3<u32>) {
    let i = id.x + id.y * 4194240u;
    if (i < u32(p[0])) {
        sortie[i] = b0[i] * p[2];
    }
}
```

### Les unités de mesure

Un nombre suivi de son unité est une mesure : `100 metres`, `1,5 kilogramme`, `30 degres`. Le
compilateur suit les unités : `distance / duree` est une vitesse en m/s, additionner ou comparer des
mètres et des secondes est une erreur, et à côté d'une mesure un nombre écrit dit son unité
(`d + 5 metres`). `{d}` s'affiche avec son unité ; `{d en kilometres}` et
`{v en kilometres par heure}` convertissent. Les unités : metres, kilometres, centimetres,
millimetres, metres cubes, microgrammes, grammes, kilogrammes, secondes, minutes, heures, millisecondes, microsecondes, degres,
radians, tours, degres celsius, volts, millivolts, amperes, milliamperes, ohms, watts, joules,
wattheures, newtons, pascals, hectopascals, hertz, kilohertz, megahertz, lux, octets, kilooctets
(1024 octets) et pourcents (`65 %` s'écrit aussi). Une unité composée s'écrit avec `par` :
`3000 tours par minute`, `2 metres par seconde`, `12 microgrammes par metre cube` (des particules fines). La température a pour base le degré Celsius, et le
pourcentage est sa propre sorte : `{humidite}` affiche « 65 % ». À l'exécution, une mesure est un
simple nombre, rangé dans l'unité de base.

L'unité s'écrit après un nombre. Pour une variable, on multiplie : `longueur * 1 metre`, `pente * 1 degre`.
`sinus de`, `cosinus de` et `tangente de` prennent un angle (`sinus de 30 degres`) ; un nombre sans unité y compte en radians.

```humalis
programme :
    variable pente = 30
    afficher "{sinus de 30 degres}, et de même {sinus de (pente * 1 degre)}"
```

```humalis
programme :
    variable distance = 100 metres
    variable duree = 20 secondes
    variable vitesse = distance / duree
    afficher "{vitesse}, soit {vitesse en kilometres par heure}"
```

### Les tâches et les canaux

Dans un événement, le programme ou une fonction, `lancer tache f(x) dans t` fait travailler `f` à
côté : la suite continue. Dans une application (web, iPhone, Android, Windows), la tâche vit tant que
l'application est ouverte, même quand on change de page.
`attendre t` attend qu'elle finisse (son erreur remonte là, `essayer` la rattrape) et `arreter t`
l'arrête à sa prochaine attente. `avec relance 3 fois` la relance après une erreur. L'erreur d'une
tâche que personne n'attend est dite à la fin du programme ; dans une application, elle s'affiche en
message (web) ou dans le journal (iPhone, Android, Windows).

Un canal passe des valeurs d'une tâche à l'autre : `variable m = canal`, `envoyer v dans m`,
`recevoir v depuis m`, `fermer m`. `pour chaque v dans m` reçoit chaque valeur jusqu'à ce que le
canal soit fermé. Une fonction qui attend (un canal, une tâche, une durée) se lance en tâche, ou
s'appelle dans un événement ou le programme ; jamais dans ce que la page affiche, qui se calcule sans
attendre. Un programme qui attend ce qui n'arrivera jamais le dit.

```humalis
fonction compter avec m et n :
    pour chaque i de 1 a n :
        envoyer i dans m
    fermer m

programme :
    variable m = canal
    lancer tache compter(m, 3) dans t
    pour chaque v dans m :
        afficher v
    attendre t
```

---

## 14. Les événements

Un événement dit **quand** faire quelque chose. Il s'écrit sous les éléments
qu'il vise, et son bloc contient les actions.

```humalis
page "accueil" :
    titre "Bienvenue"
    image "produit.png" avec description "Le produit"
    bouton "Commencer"
    quand la page se charge :
        afficher "Prêt"
    quand l'utilisateur clique sur "Commencer" :
        afficher "C'est parti"
    quand l'utilisateur survole "produit.png" :
        afficher "Aperçu du produit"
```

| Événement | Quand |
|---|---|
| `quand la page se charge :` | à l'ouverture de la page |
| `quand l'utilisateur clique sur "…" :` | au clic (ou au toucher) |
| `quand l'utilisateur survole "…" :` | au passage de la souris |
| `quand le formulaire "…" est soumis :` | à l'envoi d'un formulaire valide |
| `quand l'utilisateur ecrit dans "…" :` | à chaque frappe |
| `quand l'utilisateur arrete d'ecrire dans "…" :` | après une pause dans la frappe |
| `quand l'utilisateur change "…" :` | quand la personne coche une case, choisit dans une liste, donne une date ou une heure |
| `quand l'utilisateur colle un fichier dans "…" dans piece :` | à une image ou un fichier collé dans un champ |
| `quand l'utilisateur appuie sur "controle+k" :` | à un raccourci clavier |
| `quand l'utilisateur arrive en bas de "…" :` | au bas d'une liste (défilement infini) |
| `quand l'utilisateur glisse vers la gauche sur "…" :` | à un geste du doigt (ou de la souris) sur un bloc nommé : gauche, droite, haut ou bas |

Une case, un choix, une liste, une date ou une heure agit dès que la personne la change ; `champ "…"` a déjà
sa nouvelle valeur :

```humalis
page "reglages" :
    variable niveau = "facile"
    titre "Réglages"
    liste deroulante "Niveau" parmi ["Facile" valeur "facile", "Difficile" valeur "difficile"]
    case a cocher "Continue seul"
    quand l'utilisateur change "Niveau" :
        changer niveau par champ "Niveau"
    quand l'utilisateur change "Continue seul" :
        si champ "Continue seul" est vrai :
            afficher "La suite viendra sans demander."
    texte "Niveau : {niveau}"
```

Dans une boucle, un événement vise l'élément de **son** tour :

```humalis
page "produits" :
    variable produits = ["Livre", "Stylo"]
    titre "Produits"
    pour chaque nom dans produits :
        texte nom
        bouton "Acheter"
        quand l'utilisateur clique sur "Acheter" :
            afficher "Tu as acheté {nom}"
```

---

## 15. Les actions

Les actions s'écrivent dans un événement.

| Action | Effet |
|---|---|
| `afficher "…"` | un message |
| `afficher erreur "…"` | un message d'erreur |
| `montrer "nom"`, `cacher "nom"` | fait apparaître ou disparaître un élément |
| `changer x par …` | change une variable |
| `changer x par champ "Libellé"` | prend la valeur actuelle d'un champ |
| `vider champ "Libellé"` | remet le champ à vide, après un envoi par exemple |
| `remplir champ "Libellé" avec …` | écrit une valeur dans le champ |
| `changer texte de "nom" par "…"` | change le texte d'un élément |
| `ajouter … à liste`, `retirer … de liste` | modifie une liste |
| `ajouter champ "Libellé" à liste` | ajoute la valeur actuelle d'un champ |
| `rediriger vers "page"` | va à une page |
| `revenir vers "page"` | revient en arrière, ou va à cette page |
| `envoyer requete vers "…"` | appelle un serveur (voir [le serveur](#22-relier-les-pages-au-serveur)) |
| `copier …`, `partager …` | copie dans le presse-papiers, partage |

```humalis
page "produit" :
    titre "Produit"
    texte "Un livre." avec nom "description"
    bouton "Voir plus"
    bouton "Commander"
    quand l'utilisateur clique sur "Voir plus" :
        changer texte de "description" par "Un livre de 200 pages, illustré."
    quand l'utilisateur clique sur "Commander" :
        rediriger vers "merci"

page "merci" :
    titre "Merci !"
```

Dans une action, `champ "Libellé"` lit ce que la personne a saisi au moment du clic. Un champ nombre donne un nombre, une case à cocher donne vrai ou faux, et les autres champs donnent du texte. Le libellé est celui de la langue de base, même si le champ a une traduction.

```humalis
page "taches" :
    variable taches = ["Acheter du pain"]
    variable dernier = ""
    champ "Nouvelle tâche"
    bouton "Ajouter"
    quand l'utilisateur clique sur "Ajouter" :
        ajouter champ "Nouvelle tâche" à taches
        changer dernier par champ "Nouvelle tâche"
    texte "Dernière ajoutée : {dernier}"
    pour chaque t dans taches :
        texte t
```

`remplir champ "Libellé" avec …` écrit une valeur dans un champ, convertie
comme `avec valeur` (un nombre, une date `AAAA-MM-JJ`, `vrai` ou `faux` pour une
case). Ce n'est pas la personne qui écrit : `quand l'utilisateur ecrit dans`,
`arrete d'ecrire dans` et `change` ne partent pas.

```humalis
page "livraison" :
    variable habituelle = "12 rue des Lilas, Lyon"
    titre "Livraison"
    formulaire "livraison" :
        champ "Adresse" avec obligatoire
        bouton "Valider"
    bouton "Mon adresse habituelle"
    quand l'utilisateur clique sur "Mon adresse habituelle" :
        remplir champ "Adresse" avec habituelle
    quand le formulaire "livraison" est soumis :
        afficher reussite "Adresse enregistrée"
```

---

## 16. Les messages, les fenêtres et les questions

### Les messages

```humalis
page "compte" :
    variable panier = ["Livre"]
    titre "Compte"
    bouton "Enregistrer"
    bouton "Supprimer"
    quand l'utilisateur clique sur "Enregistrer" :
        afficher reussite "Enregistré"
        afficher avertissement "Pense à vérifier ton email" pendant 10 secondes
    quand l'utilisateur clique sur "Supprimer" :
        retirer "Livre" de panier
        afficher reussite "Livre retiré" avec action "Annuler" :
            ajouter "Livre" a panier
```

Les genres : `afficher`, `afficher reussite`, `afficher avertissement`,
`afficher erreur`. `pendant 10 secondes` règle la durée ; `sans disparaitre`
le garde affiché ; `avec action "…" :` ajoute un bouton.

Une erreur reste 8 secondes. Humalis en affiche aussi de lui-même, par exemple
quand une lecture échoue : « Le serveur n'a pas répondu. Réessayez dans un
instant. » Pour changer la durée de toutes les erreurs du site, écris
`erreurs pendant 5 secondes` dans le [bloc `site :`](#29-publier-un-site).

Sur le site, sur iPhone, iPad et Mac, le même message redemandé pendant qu'il
est à l'écran (même texte, même genre) ne s'empile pas : son délai repart de
zéro, il tressaille, et les lecteurs d'écran l'annoncent de nouveau. Sur le
site, il porte une seconde la classe `humalis-message-repete`, que le CSS peut
animer à sa façon ; la secousse par défaut ne bouge pas pour qui demande moins
d'animations.

### Les fenêtres

```humalis
page "aide" :
    titre "Aide"
    bouton "Ouvrir l'aide"
    quand l'utilisateur clique sur "Ouvrir l'aide" :
        montrer "Raccourcis"
    fenetre "Raccourcis" avec description "Les touches utiles" :
        texte "Ctrl+K ouvre cette aide."
        bouton "Compris"
        quand l'utilisateur clique sur "Compris" :
            cacher "Raccourcis"
```

`quand la fenetre "…" se ferme :` agit après chaque fermeture de la fenêtre, quelle
qu'en soit la façon : son bouton, la croix, Échap, un toucher hors de la fenêtre, ou
`cacher`. Jamais à l'ouverture. Utile pour effacer de la page ce qui ne devait être
vu qu'une fois, comme un jeton neuf :

```humalis
page "cles" :
    variable jeton = ""
    titre "Clés"
    bouton "Créer une clé"
    quand l'utilisateur clique sur "Créer une clé" :
        changer jeton par "hm_7f3a9c"
        montrer "Nouvelle clé"
    fenetre "Nouvelle clé" avec description "Copiez-la maintenant : elle ne sera plus montrée." :
        texte "{jeton}"
    quand la fenetre "Nouvelle clé" se ferme :
        changer jeton par ""
```

Web, iPhone, iPad, Mac, Android et Windows ; le site statique refuse l'événement.

### Poser une question

```humalis
page "panier" :
    variable panier = ["Livre", "Stylo"]
    titre "Panier"
    pour chaque p dans panier :
        texte p
        bouton "Retirer {p}" avec nom "retirer"
        quand l'utilisateur clique sur "retirer" :
            confirmer "Retirer {p} du panier ?" avec oui "Retirer" et non "Garder" :
                retirer p de panier
            sinon :
                afficher "Rien n'a été retiré"
```

---

## 17. Les interactions

### Copier et partager

```humalis
page "promo" :
    variable code = "BIENVENUE10"
    titre "Ton code promo"
    texte code
    bouton "Copier le code"
    bouton "Partager"
    quand l'utilisateur clique sur "Copier le code" :
        copier code avec message "Code copié"
    quand l'utilisateur clique sur "Partager" :
        partager "Viens voir la boutique" avec titre "La boutique" avec lien vers "promo"
```

### Imprimer la page

`imprimer la page` ouvre la fenêtre d'impression du système, avec la page affichée,
entière : la personne choisit son imprimante, ou l'enregistre en PDF. La phrase
demande un geste, comme `copier` et `partager`.

```humalis
page "releve" dessinee pour 900 par 700 :
    titre "Relevé de notes"
    texte "Mathématiques : 17"
    bouton "Imprimer" avec style "a-l-ecran"
    quand l'utilisateur clique sur "Imprimer" :
        imprimer la page
```

La feuille suit les règles `@media print` de ton CSS, sur le web comme dans les
applications : `@media print{.a-l-ecran{display:none}}` retire le bouton,
`break-before: page` commence une feuille, `break-inside: avoid` garde un bloc entier.
Une rangée de tableau ne se coupe pas entre deux feuilles.

Sur iPhone, iPad, Mac, Android et Windows, la page est une page `dessinee pour` ; le
compilateur refuse la phrase dans une autre et dit quoi écrire. ⌘P sur Mac et Ctrl+P
sur Windows impriment aussi la page. Sur Mac, iPhone et iPad, le texte du PDF est une
image nette : il ne se copie pas.

### Les minuteries

```humalis
page "chrono" :
    variable secondes = 0
    variable actif = vrai
    variable copie = faux
    titre "Chrono"
    texte "Ouvert depuis {secondes} secondes"
    toutes les 1 seconde tant que actif est vrai :
        changer secondes par secondes + 1
    bouton "Arrêter"
    quand l'utilisateur clique sur "Arrêter" :
        changer actif par faux
        changer copie par vrai
        apres 2 secondes :
            changer copie par faux
    si copie est vrai :
        texte "Arrêté !"
```

Une minuterie s'arrête quand on quitte la page, et se met en pause quand
l'onglet est caché.

### Les raccourcis et la recherche pendant la frappe

```humalis
page "recherche" :
    variable resultats = []
    titre "Recherche"
    champ "recherche" avec indice "Chercher un livre" et raccourci "/"
    quand l'utilisateur arrete d'ecrire dans "recherche" :
        envoyer requete vers "/recherche" avec le champ "recherche" dans resultats
    calcul trouves = nombre de resultats
    texte "{trouves} résultats" avec annonce
    pour chaque r dans resultats :
        texte r
    bouton "Aide" avec raccourci "controle+k"
    quand l'utilisateur clique sur "Aide" :
        afficher "Tape / pour chercher"
```

`avec annonce` fait lire le texte par les lecteurs d'écran quand il change.

Un raccourci s'écrit avec `controle`, `maj` ou `alt`, puis une touche : une lettre, un
chiffre, `/`, `?`, `\\`, `plus`, `moins`, `entree`, `echap`, `espace`, `tab`, `suppr`,
`retour`, `haut`, `bas`, `gauche`, `droite`, `debut`, `fin`, ou `f1` à `f12`.

- `controle` est la touche Commande (⌘) sur un Mac et un iPad, et Ctrl ailleurs : la même
  ligne convient partout.
- L'antislash s'écrit deux fois, comme dans tout texte entre guillemets :
  `raccourci "controle+\\"`. Sur un clavier où il n'a pas sa touche, celle qui est à sa
  place le remplace.
- Un signe suit le clavier de la personne : `?` marche avec ou sans Maj.

Sur ordinateur, toute application s'agrandit et rétrécit, comme un site dans un navigateur, sans rien
écrire : ⌘ + , ⌘ − et ⌘ 0 sur un Mac (aussi dans le menu Présentation) ; Ctrl + `+`, Ctrl + `-` et
Ctrl + `0` ailleurs, ou Ctrl et la molette sur Windows. De 50 % à 200 % ; le choix reste d'une ouverture
à l'autre. Agrandie, la page a moins de place : elle prend ses règles d'écran étroit. Un raccourci écrit
par le programme sur ces touches passe d'abord.

### Le défilement infini

```humalis
page "catalogue" :
    variable produits = []
    variable nouveaux = []
    variable numero = 1
    variable il_reste = vrai
    titre "Catalogue"
    section avec nom "liste" :
        pour chaque p dans produits :
            texte p
    quand l'utilisateur arrive en bas de "liste" tant que il_reste est vrai avec bouton "Voir plus" :
        envoyer requete vers "/produits" avec numero dans nouveaux
        pour chaque n dans nouveaux :
            ajouter n a produits
        changer numero par numero + 1
        si nouveaux est vide :
            changer il_reste par faux
```

Le bouton « Voir plus » reste disponible pour les personnes qui naviguent au
clavier.

### Lire une longue liste par morceaux

Avec le serveur de ton fichier, une liste longue se lit par morceaux : `par 20`
ne lit que les 20 premières fiches, `charger la suite de produits` lit les
suivantes et les ajoute, et `produits a une suite` dit s'il en reste.

```humalis
serveur "boutique" :
    donnee produit :
        nom : texte
        prix : nombre
    route "produits" :
        tout le monde peut lire produit
        seul admin peut creer produit
        seul admin peut modifier produit
        seul admin peut supprimer produit

page "catalogue" :
    variable produits = []
    titre "Catalogue"
    section avec nom "liste" :
        pour chaque p dans produits :
            texte p.nom
    si produits n'a pas de suite :
        texte "Tu as tout vu."
    quand la page se charge :
        envoyer requete vers "produits" par 20 dans produits
    quand l'utilisateur arrive en bas de "liste" tant que produits a une suite avec bouton "Voir plus" :
        charger la suite de produits
```

- Un morceau compte de 1 à 500 fiches. Les fiches arrivent de la plus ancienne
  à la plus récente, toujours dans le même ordre.
- `charger la suite de produits` s'écrit dans n'importe quel événement de la
  même page : le bas d'une liste, un bouton « Voir plus », une minuterie.
- Deux demandes à la fois n'ajoutent pas deux fois les mêmes fiches. Si la
  lecture échoue, rien n'est ajouté, la raison s'affiche, et la suite se
  redemande.
- Pour revenir au début (après une recherche, un tri), réécris la première
  phrase dans l'événement : la liste reprend ses 20 premières fiches.
- Chaque personne ne reçoit que les fiches qu'elle peut lire : le morceau est
  découpé après les droits.
- `par 20` ne va pas avec `en direct` : garde `en direct` pour une liste courte.
  Une source (une API d'ailleurs) se lit avec ses propres paramètres,
  `filtrant par …`, comme dans l'exemple du défilement infini. Ces noms sont
  ceux de l'API : `filtrant par page = 2 et date = jour` s'écrit tel quel,
  même quand le nom est un mot du langage.

---

## 18. Les formulaires

Un formulaire regroupe des champs et un bouton. Les champs `obligatoire`, les
`minimum` et `maximum` sont vérifiés **avant** l'envoi, avec un message clair
sous le champ fautif.

```humalis
page "contact" :
    titre "Nous écrire"
    formulaire "message" :
        champ "Nom" avec obligatoire
        champ email "Email" avec obligatoire
        champ texte long "Message"
        bouton "Envoyer"
    quand le formulaire "message" est soumis :
        si champ "Message" est vide :
            afficher erreur "Écris ton message"
        sinon :
            afficher reussite "Message envoyé"
```

On lit la valeur d'un champ avec `champ "Nom"` (ou `le champ "Nom"`).

Seuls les champs affichés sont vérifiés. Un champ écrit dans un `si` dont la condition est fausse, ou dans
un bloc caché, vaut vide à l'envoi. S'il réapparaît, il est de nouveau vérifié.

### La valeur de départ d'un champ

`avec valeur` remplit un champ dès l'ouverture de la page : avec une variable, un
texte, ou le champ d'une fiche.

```humalis
page "profil" :
    variable nom = "Camille"
    variable produit = fiche avec prix 12
    variable abonne = vrai
    titre "Mon profil"
    formulaire "profil" :
        champ "Nom" avec valeur nom
        champ "Ville" avec valeur "Lyon"
        champ "Prix" avec valeur produit.prix
        case a cocher "Lettre d'information" avec valeur abonne
        bouton "Enregistrer"
    quand le formulaire "profil" est soumis :
        changer nom par champ "Nom"
        afficher reussite "Profil enregistré"
```

Ce que la personne tape ensuite est la valeur du champ, lue comme d'habitude
avec `champ "Nom"`. Tant qu'elle n'a rien changé au champ, il suit sa valeur de
départ : si `nom` arrive plus tard, après une lecture du serveur par exemple, le
champ se remplit. Dès qu'elle y a écrit, ce qu'elle a écrit reste. Après l'envoi
du formulaire, le champ reprend sa valeur de départ au lieu d'être vidé.

Un événement peut ranger la saisie dans la même variable
(`changer brouillon par champ "Message"`). Le champ et la variable restent alors égaux, et le
champ la suit encore : `changer brouillon par ""` le vide, une fois le message parti.

La valeur suit la sorte du champ : un nombre s'écrit tel quel, une date au format
`AAAA-MM-JJ`, et une case à cocher attend `vrai` ou `faux`. Un champ placé dans
`pour chaque` ne prend pas de valeur de départ.

### Un champ par ligne

Un champ écrit dans `pour chaque` a une valeur par ligne : cocher une case ne coche
que la sienne. Les événements de la boucle lisent la ligne où la personne a agi.

```humalis
page "courses" :
    variable articles = ["Pain", "Lait"]
    variable note = ""
    titre "Courses"
    pour chaque article dans articles :
        case a cocher "Acheté"
        champ "Remarque"
        si champ "Acheté" est vrai :
            texte "{article} : c'est fait"
        bouton "Garder"
        quand l'utilisateur clique sur "Garder" :
            changer note par "{article} : {champ "Remarque"}"
    texte note
```

Ce que la personne a écrit suit sa ligne quand la liste change : une ligne ajoutée part
vide, une ligne retirée n'emporte que la sienne. Une fiche modifiée garde sa ligne ; un autre
texte ou un autre nombre est une autre ligne, dont le contenu repart de zéro. Hors de la boucle, rien ne dit de quelle
ligne il s'agit : le compilateur demande de lire le champ dans la boucle, ou de garder sa
valeur dans une variable. Pour un formulaire, mettez-le tout entier dans la boucle.

### La vérification anti-robots

Un formulaire ouvert à tous (contact, signalement, inscription à une lettre)
reçoit aussi des envois de robots. `verification humaine`, dans le formulaire,
montre un contrôle anti-robots. Le programme ne nomme aucun service : celui qui
déploie choisit le fournisseur.

```humalis
source "contact" :
    adresse "https://api.exemple.fr"
    erreur dans "erreur"
    donnee message :
        texte : texte
        jeton : texte
    route "messages" :
        creer un message

page "contact" :
    titre "Nous écrire"
    formulaire "message" :
        champ texte long "Message" avec obligatoire
        verification humaine
        bouton "Envoyer"
    quand le formulaire "message" est soumis :
        essayer :
            envoyer requete vers "messages" de la source "contact" avec texte = champ "Message" et jeton = verification humaine
            afficher reussite "Message envoyé"
        si erreur :
            afficher erreur "L'envoi a échoué : {raison}"
```

- Tant que le contrôle n'est pas fait, le formulaire ne part pas : un message le dit.
- Dans une action, `verification humaine` donne le jeton à envoyer. Après chaque
  envoi, réussi ou non, le contrôle est remis à zéro : un jeton ne sert qu'une fois.
- Le contrôle suit la langue de la page. Une page en a un seul.
- Le contrôle porte son état, pour le CSS du site : `data-etat="faite"` une fois
  réussi, retiré quand le jeton expire et après chaque envoi ;
  `data-etat="indisponible"` si le script du fournisseur n'a pas pu se charger.
  `.humalis-verification[data-etat="faite"] { display: none; }` le cache une
  fois fait : il revient de lui-même quand il est à refaire.

Le fournisseur se règle au moment de compiler, dans l'environnement de la
commande :

```
HUMALIS_VERIFICATION_SCRIPT=https://…   # l'adresse du script du fournisseur
HUMALIS_VERIFICATION_CLE=…              # sa clé publique
HUMALIS_VERIFICATION_OBJET=…            # le nom de l'objet que son script pose sur la page
HUMALIS_VERIFICATION_ORIGINES=          # facultatif : d'autres origines de scripts qu'il charge
```

Humalis emploie l'interface que partagent les principaux fournisseurs : sur
l'objet que leur script pose sur la page, `render(élément, { sitekey, callback })`
et `reset`. Le nom de cet objet est dans la documentation du fournisseur ; il
s'écrit comme un nom simple (lettres, chiffres, `_` et `$`), sans point ni
parenthèse, et les trois premiers réglages vont ensemble. La politique de contenu (`_headers`) n'accepte le script du fournisseur
que sur les pages qui ont le contrôle. Chaque fournisseur donne des clés d'essai
qui passent toujours, pour essayer en local. Sans réglage, la compilation
prévient, et le contrôle dit que le formulaire ne peut pas partir. Sur le site
statique, une page qui se redessine (après un clic) redemande le contrôle.

Vers un serveur Humalis, la règle de création le demande, et le serveur vérifie
le jeton par le pack de sécurité d'Astratra :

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

- La page joint le jeton d'elle-même (en-tête `x-human-token`) : on ne l'écrit
  pas dans l'envoi. Une page qui envoie vers cette route sans le contrôle est
  refusée à la compilation.
- Le serveur vérifie la réponse du fournisseur, le nom du site, l'âge du jeton,
  et qu'il ne sert qu'une fois. Il se règle dans son `.env` :
  `HUMALIS_VERIFICATION_ADRESSE` (l'adresse de vérification du fournisseur),
  `HUMALIS_VERIFICATION_SECRET` et `HUMALIS_VERIFICATION_DOMAINES` (les noms de
  vos sites, séparés par des virgules). Sans les trois, ces créations sont
  refusées.
- Un jeton envoyé dans un champ vers une route qui ne le vérifie pas : la
  compilation prévient, avec la ligne.
- Les jetons déjà vus sont gardés par chaque exemplaire du serveur : avec
  plusieurs exemplaires, un même jeton pourrait servir une fois sur chacun.
- Le contrôle n'existe pas sur Apple, Android, Windows ni le bureau : c'est
  celui d'un site.

---

## 19. Partager et garder des valeurs

### Une variable pour toutes les pages

Une variable écrite en haut du fichier avec `partagee` est la même sur toutes
les pages :

```humalis
variable panier = [] avec partagee

page "boutique" :
    calcul nombre_articles = nombre de panier
    titre "Boutique"
    texte "Articles : {nombre_articles}"
    bouton "Ajouter un livre"
    quand l'utilisateur clique sur "Ajouter un livre" :
        ajouter "Livre" à panier
    lien "Voir le panier" vers "panier"

page "panier" :
    titre "Ton panier"
    pour chaque nom dans panier :
        texte nom
    lien "Retour" vers "boutique"
```

Une variable partagée remplie par une requête (`envoyer requete … dans profil`)
reprend sa valeur de départ à la fin de la session : déconnexion, expiration,
suppression ou changement de compte, en mémoire comme sur l'appareil. Rien de
privé ne reste sur l'écran de connexion. Les autres variables partagées (un
brouillon, une recherche) repartent alors de zéro aussi, sauf celles écrites
`memorisee` : un thème choisi reste. `memorisee en secret` part avec la personne :
son secret n'attend pas la suivante. Se connecter n'efface rien : ce qu'un
visiteur a choisi avant d'entrer est encore là après.

### Garder une valeur au retour

`memorisee` garde la valeur sur l'appareil de la personne, même après avoir
fermé le site :

```humalis
variable panier = [] avec partagee et memorisee

page "boutique" :
    variable visites = 0 avec memorisee
    titre "Boutique"
    texte "Tu es venu {visites} fois."
    bouton "Compter ma visite"
    quand l'utilisateur clique sur "Compter ma visite" :
        changer visites par visites + 1
```

Sur les applications Apple, Android, Windows et de bureau, `memorisee en secret`
range la valeur dans le coffre chiffré de l'appareil (le trousseau sur un Mac, par exemple).

### Deux versions d'une page : les expériences

Une expérience montre une variante à certaines personnes et une autre aux autres, puis compte
laquelle réussit le mieux. Chaque personne tombe toujours sur la même variante :

```humalis
experience "connexion" :
    variante "nuit" pour 50 %
    variante "rouge" pour 50 %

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
    si l'experience "connexion" est "nuit" :
        texte "Bonne soirée"
    formulaire "acces" :
        champ email "Adresse e-mail" avec obligatoire
        champ mot de passe "Mot de passe" avec obligatoire
        bouton "Se connecter"
    quand le formulaire "acces" est soumis :
        se connecter avec champ "Adresse e-mail" et champ "Mot de passe"
        compter la reussite de l'experience "connexion"
```

- `experience "connexion" entre "nuit" et "rouge"` partage à parts égales, sur une seule ligne.
- Les poids font 100 % en tout. La première variante sert par défaut.
- `l'experience "connexion"` vaut le nom de la variante : `selon … : cas "…" :` et `si … est "…"` la lisent
  comme une autre valeur, dans une page ou dans une action.
- La variante est tirée sur l'appareil, avec le même calcul que le pack `@astratra/flags` (sur le web, c'est le
  pack lui-même). La page s'affiche tout de suite, même sans réseau, et ne passe jamais d'une variante à l'autre
  sous les yeux de la personne.
- Une clé anonyme, tirée au hasard, est gardée sur l'appareil. La personne garde sa variante quand elle se connecte.
- La première fois qu'une personne voit la variante, l'affichage est compté ; `compter la reussite` compte la
  réussite. Chaque personne compte une fois pour chacun.
- Les mesures vont au serveur du projet. Sans serveur ni source, rien n'est envoyé.
- Un admin lit les résultats sur `GET /api/experiences/resultats` : pour chaque variante, les personnes qui l'ont
  vue, celles qui ont réussi après l'avoir vue, le taux, et l'intervalle de confiance à 95 % (`bas`, `haut`). Tant
  que les intervalles de deux variantes se chevauchent, l'écart n'est pas encore sûr.

Pour finir le test, `gagnante "nuit"` dans le bloc : tout le monde voit cette variante, sans autre changement, et
plus rien n'est compté.

```humalis
experience "connexion" :
    variante "nuit" pour 50 %
    variante "rouge" pour 50 %
    gagnante "nuit"

page "connexion" :
    selon l'experience "connexion" :
        cas "nuit" :
            titre "Content de te revoir"
        cas "rouge" :
            titre "Bon retour"
```

Avec une API écrite ailleurs, `depuis la source` lui confie les poids et les mesures :

```humalis
source "comptes" :
    adresse "https://api.exemple.fr"
    donnee profil :
        nom : texte
    route "profil" :
        lire un profil dans "profil"

experience "connexion" depuis la source "comptes" :
    variante "nuit" pour 50 %
    variante "rouge" pour 50 %

page "connexion" :
    si l'experience "connexion" est "rouge" :
        titre "Bon retour"
    sinon :
        titre "Content de te revoir"
```

- La source sert ses règles sur `GET experiences/regles`, au format de `@astratra/flags`
  (`{ "flags": { "connexion": { "type": "string", "variants": [{ "name": "nuit", "value": "nuit", "weight": 70 }, …] } } }`).
  On change les poids sans republier : l'application garde la dernière copie valide et la prend au lancement
  suivant. Les poids écrits servent tant qu'aucune copie n'est arrivée.
- Les mesures partent en `POST experiences/mesures` :
  `{ "experience": "connexion", "variante": "nuit", "cle": "…", "evenement": "affichage" }` (ou `"reussite"`).
- Une source à jeton secret ne convient pas : ses appels passent par le serveur, qui n'ouvre que ses routes déclarées.

Le serveur du projet recalcule lui-même la variante de chaque mesure, et la route des mesures passe par le limiteur
du pack de sécurité. Une mesure reste anonyme : quelqu'un qui invente des clés peut la fausser, le limiteur le freine
sans l'empêcher. Une expérience ne protège rien : ne cachez jamais derrière elle ce qu'une personne ne doit pas voir.
Selon le pays, garder une clé sur l'appareil pour mesurer peut demander le consentement de la personne : c'est à
celui qui publie de le vérifier.

Le site statique (`--statique`) et le programme en ligne de commande tirent la variante sans envoyer de mesures.

---

## 20. La navigation

### Les liens et les paramètres

```humalis
page "catalogue" :
    titre "Catalogue"
    lien "Voir le livre" vers "produit" avec id "livre-1"
    lien "Nos desserts" vers "carte#desserts"
    lien "Nous suivre" vers "https://exemple.fr" avec nouvel onglet

page "produit" avec parametre id :
    titre "Produit"
    texte "Produit {id}"
    bouton "Retour"
    quand l'utilisateur clique sur "Retour" :
        revenir vers "catalogue"

page "carte" :
    titre "La carte"
    section "Desserts" avec ancre "desserts" :
        texte "Tarte aux pommes"
```

Une adresse externe peut contenir des `{…}` : après le `?`, chaque valeur est
encodée, pour qu'un « & », un « # » ou une espace ne coupent pas l'adresse.
`rediriger vers` fait de même.

```humalis
page "panier" :
    variable message = "Bonjour, je commande un maillot"
    titre "Panier"
    lien "Commander sur WhatsApp" vers "https://wa.me/243000000000?text={message}" avec nouvel onglet
```

Toute l'adresse peut venir d'une variable : `lien "Site" vers "{adresse}"`. Seules
les adresses en `https:`, `http:`, `mailto:`, `tel:` ou commençant par `/` sont
suivies. Le web et le bureau savent le faire ; le mobile et le site statique
refusent encore un lien externe.

`{saut de ligne}` écrit un retour à la ligne dans un texte, et `%0A` dans une
adresse : `texte "Bonjour{saut de ligne}Merci"`.

Sur iPhone, iPad, Mac et Android, un lien vers le détail d'un élément (avec des
valeurs : `vers "produit" avec id "livre-1"`) ouvre la page par-dessus : le bouton
retour du système y ramène. Un lien sans valeur vers une page où mène une
navigation présente sur plusieurs pages (un composant appelé par plusieurs pages,
l'en-tête, le pied, un `menu`) remplace la page ouverte : passer d'une entrée à
l'autre par la barre du bas ne fait pas grandir la pile, et aucune flèche de retour
n'apparaît. Le site et Windows gardent leur historique, comme un navigateur.

### Les filtres d'adresse

Un filtre est une valeur facultative de l'adresse (`/catalogue?categorie=robes`) :

```humalis
page "catalogue" avec filtre categorie :
    titre "Catalogue"
    menu :
        lien "Tout" vers "catalogue"
        lien "Robes" vers "catalogue" avec categorie "robes"
    si categorie est rien :
        texte "Toutes les catégories"
    sinon :
        texte "Catégorie : {categorie}"
```

Un lien vers la même page avec un autre filtre est une navigation : `quand la page se
charge` repart, comme les flèches de l'historique. `changer categorie par …` change le
filtre sans recharger la page.

### Les sous-pages

```humalis
page "espace" :
    titre "Mon espace"
    menu :
        lien "Profil" vers "profil"
        lien "Réglages" vers "reglages"
    sous page

page "profil" dans "espace" :
    texte "Ton profil"

page "reglages" dans "espace" :
    texte "Tes réglages"
```

`sous page` marque l'endroit où la sous-page s'affiche, sous le menu commun.

### Une adresse choisie, une page réservée, la page introuvable

```humalis
serveur "boutique" :
    donnee commande :
        numero : texte
    route "commandes" :
        connecte peut lire commande

page "accueil" :
    titre "Accueil"
    lien "Mes commandes" vers "commandes"

page "commandes" a l'adresse "/compte/commandes" reservee a connecte sinon vers "connexion" :
    titre "Mes commandes"

page "connexion" :
    titre "Connexion"
    formulaire "connexion" :
        champ email "email" avec obligatoire
        champ mot de passe "mot de passe" avec obligatoire
        bouton "Se connecter"
    quand le formulaire "connexion" est soumis :
        se connecter avec champ "email" et champ "mot de passe"
        continuer vers "accueil"

page "introuvable" :
    titre "Cette page n'existe pas"
    lien "Retour à l'accueil" vers "accueil"
```

- `a l'adresse "/…"` choisit l'adresse de la page.
- `reservee a connecte` (ou `reservee a admin`) la ferme aux visiteurs, renvoyés
  vers la page de connexion. La page et ses composants ne lisent rien avant de savoir
  qui est là. Après la connexion, `continuer vers` ramène le visiteur à la page
  qu'il voulait.
- Une page nommée `introuvable` remplace la page « 404 ».

---

## 21. Le serveur

Un bloc `serveur` décrit les données de l'application et **qui a le droit de
faire quoi**. Humalis en produit un vrai serveur Node, avec la connexion, les
sessions et la sécurité des packs Astratra.

```humalis
serveur "bibliotheque" :
    donnee livre :
        titre : texte
        pages : nombre
        disponible : booleen
        parution : date
        auteurs : liste de texte
    donnee avis :
        note : nombre
        commentaire : texte
    route "livres" :
        tout le monde peut lire livre
        seul admin peut modifier livre
    route "avis" :
        tout le monde peut lire avis
        connecte peut creer avis
        seul admin peut supprimer avis
```

- `donnee` décrit une sorte de donnée et ses champs : `texte`, `nombre`,
  `booleen`, `date`, `liste de …`, et aussi `image` et `fichier` (voir la
  partie 25).
- `route` donne une adresse (`/api/livres`) et ses règles.
- Les droits : `tout le monde`, `connecte`, `seul admin` ; les actions : `lire`,
  `creer`, `modifier`, `supprimer` (`modifier` seul couvre créer, modifier et
  supprimer). `personne ne peut supprimer livre` ferme une action que `modifier` ouvrirait.
- Une action sans règle est **refusée à tout le monde**. Humalis prévient quand
  une donnée n'est accessible à personne.

#### Des rôles à toi

`admin` et `connecte` ne suffisent pas à une école ou à une entreprise. Déclare tes
rôles dans le serveur, puis utilise-les partout :

```humalis
serveur "ecole" :
    roles directeur, enseignant et parent
    donnee note :
        nom : texte
    route "notes" :
        seuls directeur et enseignant peuvent lire note
        seul directeur peut modifier note

page "notes" reservee a directeur et enseignant sinon vers "accueil" :
    titre "Notes"
    si utilisateur est directeur :
        texte "Bonjour la direction"

page "accueil" :
    titre "Ecole"
```

- `roles …` nomme les rôles permis. Un rôle mal écrit ailleurs est une erreur de
  compilation, avec le nom à corriger.
- Le serveur vérifie le rôle à chaque requête : un visiteur reçoit 401, un compte
  sans le bon rôle reçoit 403. Masquer un bouton dans la page ne protège rien ;
  c'est la règle de la route qui protège.
- Un `admin` passe toujours.
- `inviter … comme directeur` crée un compte avec ce rôle.
- Le rôle est écrit dans la session : s'il change, il compte à la prochaine connexion, ou
  tout de suite avec `changer role` (plus bas).

#### Séparer les données par groupe ou par compte

`par` sépare les fiches : chaque groupe, ou chaque compte, ne voit que les siennes.
Le nom du groupe est celui de ton métier : `boutique`, `equipe`, `agence`…

```humalis
serveur "commerce" :
    roles gerant et vendeur
    donnee commande par boutique :
        total : nombre
    donnee note par compte :
        texte : texte
    route "commandes" :
        seuls gerant et vendeur peuvent lire commande
        seul gerant peut modifier commande
    route "notes" :
        connecte peut lire note
        connecte peut creer note
```

- Une fiche créée prend le groupe de la personne ; on ne peut pas le choisir en l'envoyant.
- La fiche d'un autre groupe répond « introuvable » (404), comme si elle n'existait pas.
- Un `admin` voit tous les groupes, et précise le groupe quand il crée une fiche.
- `inviter champ "Adresse" comme vendeur dans boutique b` place un nouveau compte dans
  un groupe. Un membre qui invite y fait entrer la personne dans son propre groupe.
  `seul gerant peut creer comptes` dit qui peut inviter.
- Une page `en direct` n'est prévenue que des changements de son groupe.

#### Un rôle dans chaque groupe

La même personne peut tenir une boutique et n'être que vendeuse dans une autre. `dans chaque`
donne le rôle groupe par groupe, et `selon` nomme la donnée qui dit qui est où :

```humalis
serveur "commerce" :
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique :
        nom : texte
    donnee membre par boutique :
        compte : texte
        role : texte
    donnee commande par boutique :
        total : nombre
    route "boutiques" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier boutique
    route "membres" :
        ses membres peuvent lire membre
        seul gerant peut modifier membre
    route "commandes" a l'adresse "/shops/:boutique/orders" :
        ses membres peuvent lire commande
        seul gerant peut modifier commande
```

- Le serveur relit le rôle à chaque requête : un rôle retiré ne sert plus dès la requête suivante.
- Une boutique où la personne n'est pas répond « introuvable » (404), comme une boutique qui
  n'existe pas. Dans la sienne, sans le bon rôle, elle reçoit 403.
- `ses membres` vaut pour tous les rôles de la boutique.
- Qui crée une boutique en devient le premier rôle nommé, ici `gerant`, dans la même transaction.
- Une boutique garde toujours au moins un `gerant` : le dernier ne peut ni partir ni changer de rôle.
- Sans boutique dans l'adresse, une liste réunit celles de la personne ; pour créer, elle nomme la
  boutique si elle en a plusieurs.
- Un `admin` du serveur n'entre pas dans une boutique dont il n'est pas membre.
- Une page ne sait pas de quelle boutique il s'agit : elle affiche selon la réponse du serveur, et
  c'est le serveur qui protège.

#### Une base qui existe déjà

Une application déjà en service a ses tables. `dans la table` et `dans la colonne` disent où
Humalis lit et écrit ; il ne crée, ne change et ne supprime jamais ces tables ni leurs colonnes.

```humalis
serveur "commerce" :
    roles gerant
    donnee boutique dans la table "shops" :
        nom : texte dans la colonne "name"
        creeLe : date dans la colonne "created_at" au depart maintenant
    donnee commande par boutique dans la table "public.orders" :
        identifiant dans la colonne "order_id"
        boutique : boutique dans la colonne "shop_id"
        total : nombre
    route "commandes" :
        seul gerant peut lire commande
        seul gerant peut modifier commande
```

- Sans `dans la colonne`, le champ a la colonne de son nom. L'identifiant est `id`, sinon
  `identifiant dans la colonne "…"` : un uuid, un entier que la base numérote, ou un texte. Pour une
  clé composée : `identifiant dans les colonnes "shop_id" et "account_id"` (chaque colonne est
  `NOT NULL`, unique ensemble ; l'identifiant réunit les valeurs passées par `encodeURIComponent` et
  séparées par `|`, et un identifiant mal formé répond introuvable sans interroger la base).
- `boutique : boutique` range l'identifiant d'une fiche ; avec `par boutique`, c'est le groupe.
- Une ligne par boutique (un abonnement, des réglages) : la même colonne sert d'identifiant et de
  champ, `identifiant dans la colonne "shop_id"` puis `boutique : boutique dans la colonne "shop_id"`.
  Ce champ s'écrit à la création et ne change plus. Une boutique n'a pas deux lignes.
- `au depart maintenant` écrit l'instant de la création. Aucune requête ne le change ensuite, même
  celle d'un admin ; une action ou une tâche du serveur le peut.
- Si les comptes et sessions existent déjà dans la même base, les variables d'environnement écrites
  dans `LISEZMOI.md` (`HUMALIS_CHAMP_MOT_DE_PASSE`, `HUMALIS_TABLE_RENOUVELLEMENTS`,
  `HUMALIS_TABLE_JETONS_REVOQUES`, `HUMALIS_TABLE_COMPTES_REVOQUES`, `HUMALIS_JWT_EMETTEUR`,
  `HUMALIS_JWT_AUDIENCE`) adaptent le serveur sans jamais modifier les tables existantes.
- Au démarrage, le serveur compare le programme à la base. Table ou colonne absente, type qui ne
  convient pas, colonne obligatoire que le programme ne remplit pas : il refuse de démarrer et dit
  tout ce qui ne va pas, avec les lignes du programme.
- Une colonne que le programme ne nomme pas n'est jamais lue, renvoyée ni écrite.
- Les filtres, les calculs et les résumés se servent de la base et de ses index. Une action fait
  tout ou rien, même sur plusieurs tables.
- `DATABASE_URL` doit donner une base PostgreSQL. `unique`, `index sur`, `en secret`, les champs
  renommés, les fiches de départ et les données synchronisées demandent une donnée que Humalis
  range lui-même.

#### Un journal scellé des actions

Pour savoir qui a fait quoi, et être sûr que personne n'a retouché la liste après coup :
`journal scelle`. Chaque inscription porte l'empreinte de la précédente (le journal chaîné
d'Astratra). Une ligne changée, ajoutée ou retirée au milieu se voit à la lecture.

```humalis
serveur "commerce" :
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique :
        nom : texte
    donnee membre par boutique :
        compte : texte
        role : texte
    journal scelle action par boutique a l'adresse "/boutiques/:boutique/journal" :
        "boutique.creation" donne "Boutique {nom} créée" en anglais "Shop {nom} created"
        "boutique.renommage" donne "Boutique renommée en {nom}" en anglais "Shop renamed to {nom}"
        seul gerant peut lire action
    route "boutiques" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier boutique
        quand boutique est cree :
            creer action avec type = "boutique.creation" et nom = boutique.nom
        quand boutique est modifiee :
            creer action avec type = "boutique.renommage" et nom = boutique.nom
    route "membres" :
        seul gerant peut lire et modifier membre

page "accueil" :
    titre "Commerce"
```

- On y écrit avec `creer`, depuis `quand … est cree`, `quand … est modifie`, une action, une tâche
  ou `quand on recoit`. L'inscription et l'action réussissent ou échouent ensemble.
- Le serveur ajoute l'instant et l'auteur : l'identifiant du compte connecté, `serveur` pour une
  tâche, `visiteur` sans compte. Ce n'est jamais une valeur envoyée.
- `cible = …` nomme ce qui est visé (sinon, la fiche en cours). `niveau = "avertissement"` ou
  `"critique"` le distingue (sinon `info`). Les autres valeurs sont gardées dans `meta`.
- La lecture vérifie toute la chaîne et rend `{ intact, verifiees, rupture, entrees }` : les
  cinquante dernières inscriptions, la plus récente d'abord, dans la langue de la personne.
  `rupture` dit où la chaîne casse : `altered` (une ligne changée) ou `broken` (une ligne retirée
  ou ajoutée). Sans `a l'adresse`, elle est à `/api/journaux/action/:boutique`.
- Sans `par boutique`, il y a un seul journal pour tout le serveur.
- Rien ne change ni n'efface une inscription par le serveur. Dans PostgreSQL et SQLite, la base le
  refuse aussi.
- `dans la table "audit"` emploie une table PostgreSQL qui existe déjà, avec les colonnes `seq`,
  `type`, `actor`, `target`, `level`, `message`, `meta`, `context`, `previous_hash`, `recorded_at`
  (un texte) et `hash`. `boutique dans la colonne "shop_id"` dit où est le groupe.

Un journal scellé montre une retouche, il ne l'empêche pas. Dans une table tenue par Humalis, des
dernières lignes retirées ou un journal vidé se voient aussi, car les inscriptions reçues sont
comptées à part. Dans une table qui existait déjà, non. Et qui peut écrire dans la base peut ajouter
une ligne à la fin ou refaire toute la chaîne : garde de temps en temps la dernière empreinte
(`hash`) ailleurs, et compare.

#### Un droit sur certaines fiches seulement

`si` limite une règle aux fiches concernées :

```humalis
serveur "commerce" :
    roles gerant et client
    donnee facture :
        montant : nombre
        clients : liste de texte
    route "factures" :
        seul gerant peut lire facture
        client peut lire facture si utilisateur.id est dans facture.clients
        seul gerant peut modifier facture
```

Chaque côté est un champ de la fiche, un champ de `utilisateur` (`id`, `email`, `role`,
un groupe) ou une valeur. On écrit `est` ou `est dans`.

#### Seul l'auteur d'une fiche

`seul son auteur peut …` laisse chacun agir sur ce qu'il a créé, et sur rien
d'autre :

```humalis
serveur "carnet" :
    donnee note :
        texte : texte
    route "notes" :
        connecte peut lire note
        connecte peut creer note
        seul son auteur peut modifier et supprimer note
```

Le serveur remplit lui-même le champ `auteur` de chaque fiche, avec le compte qui
la crée. Personne ne peut le choisir à l'envoi, ni le changer ensuite.

Cette règle dit déjà quelles fiches sont concernées : elle ne prend pas de `si`.

#### Des fiches au premier démarrage

`donnees de depart pour …` écrit des fiches au premier démarrage du serveur, une
par ligne. Chaque champ s'écrit avec sa valeur, séparé du suivant par une
virgule.

```humalis
serveur "ecole" :
    donnee matiere :
        nom : texte
        coefficient : nombre
        optionnelle : booleen au depart faux
    route "matieres" :
        tout le monde peut lire matiere
        seul admin peut modifier matiere
    donnees de depart pour matiere :
        nom "Mathématiques", coefficient 4
        nom "Histoire", coefficient 3
        nom "Musique", coefficient 1, optionnelle vrai
```

Les fiches ne sont écrites que si la table est vide : un redémarrage n'ajoute
rien. Chaque champ demandé à la création doit avoir une valeur du bon type ; un
champ avec `au depart` peut s'omettre.

#### Un champ qui change de nom

Une application vit : un champ peut changer de nom, un autre peut arriver.
`(avant "tel")`, après le type, donne l'ancien nom du champ.

```humalis
serveur "carnet" :
    donnee contact :
        nom : texte
        telephone : texte (avant "tel")
        favori : booleen au depart faux
    route "contacts" :
        connecte peut lire contact
        connecte peut creer contact
```

Au démarrage, les fiches déjà écrites gardent leur valeur sous le nouveau nom.
Un champ ajouté avec `au depart` donne aussi sa valeur aux anciennes fiches.

#### Des champs sur les comptes, et l'équipe

```humalis
serveur "commerce" :
    roles gerant et vendeur
    invitations vers "bienvenue"
    emails
    compte :
        telephone : texte
    donnee commande par boutique :
        total : nombre
    route "commandes" :
        seuls gerant et vendeur peuvent lire commande
        seul gerant peut modifier commande
    route "equipe" :
        seul gerant peut lire comptes
        seul gerant peut creer comptes
        seul gerant peut modifier comptes
        seul gerant peut supprimer comptes

page "bienvenue" :
    titre "Bienvenue"
```

`inviter champ "Adresse" comme vendeur avec telephone = champ "Tél"` remplit un champ à
l'invitation, et `changer compte de c avec telephone = champ "Tél"` le modifie ensuite. Seuls les
champs déclarés sont acceptés. Un gérant ne voit et ne touche que les comptes de son groupe,
jamais un admin. `utilisateur.telephone` se lit dans une règle avec `si`.

#### Lire son propre compte

`connecte peut lire son compte` donne à la personne connectée ses propres champs, jamais ceux des
autres. La réponse est une liste d'une seule fiche :

```humalis
serveur "equipe" :
    compte :
        nom : texte
        postes : liste de texte
    route "moi" :
        connecte peut lire son compte

page "accueil" reservee a connecte sinon vers "connexion" :
    variable profil = []
    calcul moi = premier de profil
    quand la page se charge :
        envoyer requete vers "moi" dans profil
    titre "Bonjour {moi.nom}"
    si moi.postes contient "direction" :
        lien "Équipe" vers "equipe"

page "equipe" :
    titre "Équipe"

page "connexion" :
    titre "Connexion"
```

Une condition dans la page ne protège rien : c'est la règle de la route qui protège.

#### Supprimer son compte

`connecte peut supprimer son compte` permet à la personne connectée de supprimer son propre
compte, et aucun autre. Dans la page, `supprimer mon compte avec champ "Mot de passe"` le fait ;
`supprimer mon compte` seul sert aux comptes sans mot de passe (Google, Apple). La session se
ferme ensuite, comme avec `se deconnecter`.

```humalis
serveur "carnet" :
    compte :
        nom : texte
    donnee note par compte :
        texte : texte
    donnee avis :
        texte : texte
    donnee brouillon :
        texte : texte
        a la suppression du compte : effacer
    route "notes" :
        connecte peut lire et creer note
        connecte peut modifier et supprimer note
    route "avis" :
        tout le monde peut lire avis
        connecte peut creer avis
        seul son auteur peut modifier avis
    route "brouillons" :
        connecte peut creer brouillon
        seul son auteur peut lire et modifier brouillon
    route "moi" :
        connecte peut lire et supprimer son compte

page "reglages" reservee a connecte sinon vers "accueil" :
    titre "Réglages"
    formulaire "fermeture" :
        champ mot de passe "Mot de passe" avec obligatoire
        bouton "Supprimer mon compte"
    quand le formulaire "fermeture" est soumis :
        essayer :
            supprimer mon compte avec champ "Mot de passe"
            rediriger vers "accueil"
        si erreur :
            afficher erreur "{raison}"

page "accueil" :
    titre "Accueil"
```

Le serveur redemande le mot de passe : sans le bon, rien ne change. Le dernier admin ne peut pas
supprimer son compte.

Chaque donnée dit ce que deviennent les fiches de la personne, avec
`a la suppression du compte : effacer`, `anonymiser` ou `garder`. `anonymiser` vide les champs
qui la désignent et garde la fiche. Sans cette ligne :

- une donnée `par compte` est effacée (les notes ci-dessus) ;
- une donnée qui retient son auteur (`seul son auteur peut …`) devient anonyme (les avis), comme
  les messages des discussions ;
- les autres données ne changent pas.

Une fiche payée n'est jamais effacée : elle devient anonyme. Une image part avec la fiche effacée ;
une fiche anonyme garde la sienne, comme son texte. Dans les discussions, les pièces jointes de la
personne sont effacées, et ses conversations s'appellent « Compte supprimé ». Dans un appel,
l'autre personne garde sa trace, avec « Compte supprimé » à la place ; un appel en cours s'arrête.
Sa présence en ligne, ses exclusions de réunion et ses appareils inscrits aux notifications
disparaissent.

Les fiches changent toutes ensemble, puis le compte est vidé : plus d'adresse, de mot de passe ni de
champ, et toutes ses sessions se ferment. Les autres appareils reçoivent ces changements à leur
prochaine synchronisation ; celui de la personne oublie ses données locales. L'adresse peut ensuite
servir à un nouveau compte, qui n'hérite d'aucune fiche.

#### Changer le rôle d'un compte

`changer role de c en "vendeur"`, après un geste dans une page, compte tout de suite :
dès que cette phrase existe dans le programme, le serveur relit le compte à chaque
requête. Seul un admin peut le faire, et jamais sur son propre compte.

#### Une action écrite sur le serveur

Une action fait tout ou rien : `refuser` arrête, annule ce qui a déjà été écrit et
montre son message à la personne.

```humalis
serveur "commerce" :
    roles gerant
    donnee commande :
        total : nombre
        statut : texte au depart "ouverte"
    route "commandes" :
        seul gerant peut lire commande
        seul gerant peut modifier commande
        seul gerant peut faire "rembourser" sur commande :
            si commande.statut est egal a "remboursee" :
                refuser "Déjà remboursée"
            changer commande.statut par "remboursee"

page "commandes" reservee a gerant sinon vers "accueil" :
    variable commandes = []
    titre "Commandes"
    quand la page se charge :
        envoyer requete vers "commandes" dans commandes
    pour chaque c dans commandes :
        bouton "Rembourser"
        quand l'utilisateur clique sur "Rembourser" :
            faire "rembourser" sur c

page "accueil" :
    titre "Accueil"
```

Dans une action, on écrit `si`, `pour chaque c dans commande ou statut est "ouverte" :`,
`calcul recette = somme de commande.total ou statut est "payee"`,
`changer c.statut par …`, `creer … avec …`, `supprimer c`, `refuser "…"`, `envoyer email …`
et `envoyer notification …`. Les e-mails et notifications partent seulement si tout a réussi.

Une action peut recevoir des valeurs, vérifiées par le serveur :

```humalis
serveur "commerce" :
    roles gerant
    donnee commande :
        total : nombre
    route "commandes" :
        seul gerant peut lire commande
        seul gerant peut modifier commande
        seul gerant peut faire "reduire" sur commande avec montant : nombre et raison : texte :
            si montant est superieur a commande.total :
                refuser "Montant trop élevé"
            changer commande.total par commande.total - montant

page "commandes" reservee a gerant sinon vers "accueil" :
    variable commandes = []
    titre "Commandes"
    quand la page se charge :
        envoyer requete vers "commandes" dans commandes
    pour chaque c dans commandes :
        bouton "Réduire"
        quand l'utilisateur clique sur "Réduire" :
            faire "reduire" sur c avec montant = 5 et raison = "geste"

page "accueil" :
    titre "Accueil"
```

Le serveur vérifie le type d'une valeur reçue, pas son signe : un `nombre` peut être négatif
ou à virgule. Refuse-le dans l'action (`si montant est inferieur a 0 :`), ou donne ses limites
au champ qu'elle change (`total : nombre au moins 0`) : une action ne fait jamais sortir un
champ de ses limites.

Après `ou`, plusieurs conditions se suivent avec `et` : `statut est "ouverte" et total est
superieur a 100`. On écrit `est`, `est superieur a`, `est inferieur a` ou `est different de`.
Un calcul est une `somme`, une `moyenne`, un `minimum`, un `maximum` ou un `nombre`.

#### Vérifier une fiche à sa création

`refuser` marche aussi dans `quand … est cree :`. La fiche n'est pas gardée, et la personne
reçoit le message.

```humalis
serveur "conges" :
    roles employe
    donnee conge :
        date_debut : date
        date_fin : date
    route "conges" :
        connecte peut lire conge
        connecte peut creer conge
        quand conge est cree :
            si conge.date_fin est inferieur a conge.date_debut :
                refuser "La date de fin vient avant la date de début"
            pour chaque autre dans conge ou date_debut est inferieur a conge.date_fin :
                si autre.id est different de conge.id et autre.date_fin est superieur a conge.date_debut :
                    refuser "Ces dates sont déjà prises"

page "accueil" :
    titre "Congés"
```

`utilisateur` y est la personne connectée qui crée la fiche : `utilisateur.id`, `utilisateur.email`,
`utilisateur.role` et les champs du compte. Il vient de sa session, jamais de ce que l'application
envoie. `refuser 409 "…"` choisit le statut de la réponse, entre 400 et 599 ; sans nombre, c'est 400.
Un refus annule tout : la fiche, celles que le bloc a créées et ses changements.

```humalis
serveur "ateliers" :
    roles animateur
    donnee trace :
        auteur : texte
        quoi : texte
    donnee atelier :
        nom : texte
        auteur : texte
    route "ateliers" :
        connecte peut lire atelier
        connecte peut creer atelier
        quand atelier est cree :
            changer atelier.auteur par utilisateur.id
            creer trace avec auteur = utilisateur.email et quoi = "Atelier {atelier.nom}"
            calcul meme_nom = nombre de atelier ou nom est atelier.nom
            si meme_nom est superieur a 1 :
                refuser 409 "Un atelier porte déjà ce nom"

page "accueil" :
    titre "Ateliers"
```

Pour limiter les créations de chacun, on compte ses fiches ; la fiche en cours est déjà dans le
compte. `maintenant moins 1 heure` donne un moment précis (`heures` et `minutes` se calculent sur le
serveur ; `jours`, `semaines` et `mois` donnent un jour, sans heure). Attention : compter les fiches ne
suffit que si personne ne peut les supprimer ni les quitter ; sinon, compte les passages, comme dans
le second exemple.

```humalis
serveur "ateliers" :
    donnee essai :
        atelier : texte
        fin : date
    donnee atelier :
        nom : texte
        auteur : texte
        cree_le : date au depart maintenant
    route "ateliers" :
        connecte peut lire atelier
        connecte peut creer atelier
        quand atelier est cree :
            changer atelier.auteur par utilisateur.id
            calcul total = nombre de atelier ou auteur est utilisateur.id
            calcul recents = nombre de atelier ou auteur est utilisateur.id et cree_le est superieur a maintenant moins 1 heure
            si total est superieur a 10 ou recents est superieur a 5 :
                refuser 429 "Trop d'ateliers créés, réessaie plus tard"
            creer essai avec atelier = atelier.id et fin = maintenant plus 336 heures

page "accueil" :
    titre "Ateliers"
```

Une création qui peut être refusée d'après d'autres fiches attend la fin de la précédente, même
avec plusieurs exemplaires du serveur : dix créations envoyées ensemble ne passent pas la limite.
Quand le bloc ne lit que les fiches de la personne (`auteur est utilisateur.id`), chacun n'attend
que ses propres créations. Cela vaut pour cette route ; une action qui crée la même fiche a ses
propres vérifications.

Une limite qui compte les fiches gardées oublie celles qu'on supprime ou qu'on quitte : créer,
supprimer, recommencer la contourne. Pour limiter les créations elles-mêmes, note chaque passage
dans une donnée sans route, et compte les passages :

```humalis
serveur "ateliers" :
    donnee passage :
        compte : texte
        cree_le : date au depart maintenant
    donnee atelier :
        nom : texte
    route "ateliers" :
        connecte peut lire atelier
        connecte peut creer atelier
        connecte peut supprimer atelier
        quand atelier est cree :
            creer passage avec compte = utilisateur.id
            calcul passages = nombre de passage ou compte est utilisateur.id et cree_le est superieur a maintenant moins 1 heure
            si passages est superieur a 5 :
                refuser 429 "Trop d'ateliers créés, réessaie plus tard"

page "accueil" :
    titre "Ateliers"
```

`quand … est modifie :` fait de même pour une modification reçue par la route : la fiche a déjà ses
nouvelles valeurs, `utilisateur` est la personne qui modifie, et `refuser` remet tout comme avant.
Un envoi sans aucun champ est refusé (400) : ce n'est pas une modification.

```humalis
serveur "ateliers" :
    donnee trace :
        auteur : texte
        quoi : texte
    donnee atelier :
        nom : texte
    route "ateliers" :
        connecte peut lire atelier
        connecte peut modifier atelier
        quand atelier est modifie :
            creer trace avec auteur = utilisateur.email et quoi = "Atelier renommé en {atelier.nom}"
            si atelier.nom est "interdit" :
                refuser "Ce nom est réservé"

page "accueil" :
    titre "Ateliers"
```

`changer` dans une action ou une tâche ne passe pas par ces deux blocs : ils gardent la route.

Quand tout le monde peut créer la fiche, ou qu'un autre serveur du projet peut le faire, personne
n'est forcément connecté : `utilisateur` n'existe pas, et le compilateur le dit. Dans un bloc
`en file d'attente`, fait plus tard, range d'abord la valeur : `calcul auteur = utilisateur.id`.

Deux dates se comparent avec `est superieur a`, `est inferieur a` et leurs formes `ou egal a`,
entre elles ou avec `aujourd'hui`. `jours entre … et …` compte les jours, et `plus 3 jours`
ou `moins 1 mois` décale une date, comme dans une page. Les calculs (`+`, `-`) restent pour
les nombres.

```humalis
serveur "conges" :
    roles employe
    donnee conge :
        date_debut : date
        date_fin : date
        jours : nombre au depart 0
        retour : date au depart aujourd'hui
    route "conges" :
        connecte peut lire conge
        connecte peut creer conge
        connecte peut faire "soumettre" sur conge :
            changer conge.jours par (jours entre conge.date_debut et conge.date_fin) + 1
            changer conge.retour par conge.date_fin plus 1 jour

page "accueil" :
    titre "Congés"
```

`jours entre` compte l'écart : du lundi au vendredi, il donne 4. Ajoute 1 pour compter aussi
le premier jour. Sur le serveur, `aujourd'hui` est la date en temps universel (UTC).

#### Un résumé pour une page

```humalis
serveur "commerce" :
    roles gerant
    donnee commande :
        total : nombre
        statut : texte
    route "commandes" :
        seul gerant peut lire commande
        seul gerant peut modifier commande
        seul gerant peut lire "resume" de commande ou statut est "payee" :
            calcul recette = somme de total
            calcul combien = nombre de commande
            regroupe par statut
```

La page le lit comme une route : `envoyer requete vers "commandes/resume" dans resume`.
Sans `regroupe par`, on obtient une seule fiche (`resume.recette`) ; avec, une ligne par valeur.
Si la donnée est séparée par groupe, un gérant ne compte que le sien. Le serveur lit les lignes
une à une pour calculer : sur de très grosses tables, ce sera à mesurer.

#### L'adresse et la réponse exactes

Par défaut, `route "commandes" :` répond à `/api/commandes` et renvoie un tableau JSON ou une fiche nue. Pour suivre une API qui existe déjà, ajoute `a l'adresse "…"` et `repondre dans "…"` :

```humalis
serveur "commerce" :
    roles gerant et vendeur
    donnee boutique :
        nom : texte
    donnee commande par boutique :
        total : nombre
    route "boutiques" a l'adresse "/shops" :
        seuls gerant et vendeur peuvent lire boutique
        seul gerant peut modifier boutique
        repondre dans "shops"
    route "commandes" a l'adresse "/shops/:boutique/orders" :
        seuls gerant et vendeur peuvent lire commande
        seul gerant peut modifier commande
        repondre dans "orders" et "order"
```

- `a l'adresse "…"` remplace `/api/<nom>`. Les pages et les applications produites (site, Apple, Android, Windows) qui appellent la route par son nom (`"commandes"`) suivent la nouvelle adresse, et la documentation OpenAPI aussi.
- Un morceau `:boutique` correspond au groupe (`par boutique`) ou à un champ de la donnée ; une autre boutique renvoie 404, et un morceau piégé (`..`, `%2f`, octet nul) est refusé (400).
- `repondre dans "orders"` enveloppe les listes (`{"orders":[…]}`) ; `repondre dans "orders" et "order"` enveloppe aussi les fiches (`{"order":…}`).
- Sur un serveur avec rôles par groupe, `avec le role` ajoute le rôle relu à chaque requête (`id`, puis les champs dans l'ordre du programme, puis `role`, jamais celui envoyé par le client), et `et message "…" en anglais "…"` (ainsi que `message a la creation "…"`) ajoute un message à côté d'une fiche (jamais sur une liste).
- `refus dans "message"` remplace la clé `erreur` de tous les refus du serveur ; `texte du refus introuvable`, `interdit`, `donnees` (avec `{champs}`), `session` et `csrf`, avec `en anglais "…"`, règlent les textes selon `Accept-Language` (français par défaut ; session et anti-CSRF gardent la forme du paquet). `texte propre` réunit les espaces, retire les bords et refuse les caractères de contrôle.
- Deux adresses qui se recouvrent, ou une adresse déjà prise par le serveur (`/auth/…`, `/health`, `/sante`, `/openapi.json`, `/documentation`), sont refusées à la compilation.

```humalis
serveur "commerce" :
    refus dans "message"
    texte du refus introuvable "Introuvable." en anglais "Not found."
    texte du refus interdit "Accès refusé." en anglais "Access denied."
    texte du refus donnees "Données invalides : {champs}." en anglais "Invalid data: {champs}."
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique dans la table "shops" :
        nom : texte propre de 1 a 80 caracteres dans la colonne "name"
        cree_le : date dans la colonne "created_at" au depart maintenant
    donnee membre par boutique dans la table "memberships" :
        identifiant dans les colonnes "shop_id" et "account_id"
        boutique : boutique dans la colonne "shop_id"
        compte : texte dans la colonne "account_id"
        role : texte
    route "boutiques" a l'adresse "/shops" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier boutique
        repondre dans "shops" et "shop" avec le role et message "Boutique renommée en {nom}." en anglais "Shop renamed to {nom}."
        message a la creation "Boutique {nom} créée." en anglais "Shop {nom} created."
```

Pour une adresse libre qui ne correspond pas à une donnée, utilise `quand on recoit` :

```humalis
serveur "commerce" :
    roles gerant
    donnee trace :
        titre : texte
    route "traces" a l'adresse "/v1/traces" :
        seul gerant peut lire trace
    quand on recoit POST "/v1/envoi" avec titre : texte :
        tout le monde peut l'appeler
        si titre est "doublon" :
            refuser 409 "Déjà reçu"
        creer trace avec titre = titre
        repondre 202 avec fiche avec recu vrai
    quand on recoit GET "/v1/etat/:code" :
        connecte peut l'appeler
        repondre 200 avec fiche avec code code
    quand on recoit DELETE "/v1/cache" :
        seul gerant peut l'appeler
        repondre 204
```

- Méthodes acceptées : `GET`, `POST`, `PUT`, `PATCH`, `DELETE`.
- Droits : `tout le monde peut l'appeler`, `connecte peut l'appeler`, `seul … peut l'appeler` (`seuls … et … peuvent l'appeler`). Sans règle, l'adresse est refusée à tout le monde (403).
- Les protections du serveur (preuve anti-CSRF avec une session, limite de taille du corps, limites de débit, en-têtes) restent actives par défaut.

#### Une tâche planifiée

```humalis
serveur "commerce" :
    donnee commande :
        statut : texte
    route "commandes" :
        seul admin peut lire commande
        seul admin peut modifier commande
    tous les jours a 7 h :
        pour chaque c dans commande ou statut est "brouillon" :
            supprimer c
```

On écrit aussi `toutes les heures :` et `chaque lundi a 8 h 30 :`. Même avec plusieurs
serveurs, une seule exécution a lieu. L'heure est celle du serveur (variable `TZ`). Un serveur
arrêté au moment prévu rattrape la tâche dans l'heure qui suit, pas au-delà.

#### Un websocket

Un websocket garde une connexion ouverte avec chaque client : le serveur reçoit ses messages et lui en
envoie quand il veut, sans que la page redemande.

```humalis
serveur "jeu" :
    roles joueur
    donnee coup :
        texte : texte
    route "coups" :
        connecte peut lire coup
        seul admin peut modifier coup
    websocket "partie" pour joueur :
        quand un client arrive :
            envoyer "bienvenue" au client
        quand un message arrive :
            creer coup avec texte = message.texte
            calcul combien = nombre de coup
            envoyer "{message.texte} ({combien} coups)" a tous
        quand un client part :
            envoyer "un joueur est parti" a tous
```

- L'adresse est `/ws/partie` (`ws://…` en local, `wss://…` derrière HTTPS). Le nom s'écrit en
  minuscules, chiffres et tirets.
- `pour` est obligatoire : `pour tous`, `pour connecte`, ou des rôles (`pour joueur et arbitre`). La
  connexion passe par les mêmes gardes qu'une route : la session (cookie ou jeton `Authorization`), le
  rôle, les limites de requêtes. Une page d'un autre site ne peut pas l'ouvrir avec les cookies de la
  personne ; `HUMALIS_WEBSOCKET_ORIGINES` (dans le `.env`) permet un site d'une autre adresse. Une
  application native n'envoie pas d'origine : elle passe.
- Chaque événement voit `client.id` (cette connexion) et `client.compte` (le compte, ou `rien` pour
  `pour tous`) ; `quand un message arrive` voit aussi `message.texte`.
- `envoyer … au client` répond à celui qui arrive ou écrit ; `envoyer … a tous`, à chaque client de ce
  websocket.
- Chaque événement se joue dans une transaction, comme une tâche : `refuser` annule ce qu'il a écrit, et
  rien n'est envoyé. Les événements d'un même client se jouent dans l'ordre.
- Seuls les messages texte sont acceptés, de 64 Kio au plus ; un client qui envoie plus vite que le
  serveur ne traite (cent messages en attente) est fermé. `HUMALIS_WEBSOCKET_MAX` borne le nombre de
  connexions (10 000 par défaut).
- Avec plusieurs exemplaires du serveur, `a tous` joint les clients de l'exemplaire qui envoie.

`humalis lancer` sert le websocket en mémoire ; un programme s'y connecte avec `se connecter en
websocket`.

#### Lire une API externe depuis le serveur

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

Dans une tâche, une action ou `quand … est cree`, `dans reponse` attend la réponse et place
le JSON dans `reponse`. Avec des champs après `avec`, le serveur les envoie en POST JSON en
gardant les clés telles qu’elles sont écrites. Sans `avec`, il fait un GET. Dans
`quand une erreur arrive`, l’envoi de rapport garde sa forme sans `dans`.

Écris une adresse HTTPS fixe ou remplace-la par `l'environnement "CATALOGUE_URL"`.
Règle cette variable dans le `.env` du serveur produit ou dans l’environnement du processus
pour `humalis lancer`. L’aperçu dans le navigateur signale cette instruction comme
indisponible. Une adresse configurée peut aussi utiliser HTTP pour une API locale.
La requête a 10 secondes pour lire la réponse entière, avec un maximum de 5 Mo.
Un statut hors 2xx, y compris une redirection, un échec réseau ou un JSON invalide arrête
l’action. Si une tâche échoue, le serveur écrit le message dans le journal et continue.
Une tâche retentée peut renvoyer une requête déjà partie. Le retour en arrière des écritures
locales ne revient pas sur les effets produits par l’API.

`pour chaque` vérifie à l’exécution que la valeur est bien une liste. Les clés JSON sont lues
avec leur casse exacte et les champs de la fiche à créer sont vérifiés avant l’écriture.
Le nom d’une donnée du serveur désigne toujours cette donnée. Pour ce parcours, on peut
garder les filtres après `ou`.

#### Les valeurs dans le serveur

Dans une tâche, une action ou un message reçu, `calcul` donne un nom à n'importe quelle valeur :
les fonctions des pages, une valeur choisie, une valeur de secours, une table, une première fiche.

```humalis
serveur "catalogue" :
    table statuts :
        "FINISHED" donne "termine"
        "RELEASING" donne "en_cours"
    donnee serie :
        titre : texte
        anilist : nombre
        tomes : nombre
        statut : texte
        resume : texte
        diffusion : texte
    route "series" :
        tout le monde peut lire serie
    toutes les heures :
        envoyer requete vers "https://graphql.anilist.co" avec query = "query ($type: MediaType) { Page { media(type: $type) { id } } }" et variables = (fiche avec type "MANGA" et nombre 30) dans reponse
        pour chaque m dans reponse.data.Page.media :
            calcul statut = statuts de m.status sinon "en_cours"
            calcul tomes = m.volumes sinon 0
            calcul resume = sans balises de m.description coupe a 2000 caracteres
            calcul diffusion = jour de l'horodatage m.nextAiringEpisode.airingAt sinon ""
            calcul titre = m.title.english sinon m.title.romaji
            calcul deja = premier de serie ou anilist est m.id
            si deja est rien :
                creer serie avec titre = titre et anilist = m.id et tomes = tomes et statut = statut et resume = resume et diffusion = diffusion
            sinon :
                changer deja.tomes par tomes
```

- `… si … sinon …` choisit une valeur : `calcul sorte = "manga" si m.type est "MANGA" sinon "anime"`.
- `… sinon 0` remplace une valeur absente, nulle ou un texte vide.
- Une `table` traduit une valeur : `statuts de m.status` (rien si la clé n'y est pas). Sur une liste,
  chaque élément est traduit et les inconnus sont retirés : `genres de m.genres`.
- `sans balises de` retire le HTML ; `simplifie de` garde les lettres et les chiffres, en minuscules et
  sans accents (pour comparer deux titres) ; `coupe a 2000 caracteres` coupe et ajoute « … ».
- `jour de l'horodatage x` (« 2026-11-28 ») et `heure de l'horodatage x` (« 21:30 ») lisent des
  secondes Unix, à l'heure du serveur (`TZ`).
- `le fichier "catalogue.graphql"` : un texte du projet, lu tel quel à la compilation (100 Ko au plus),
  accolades comprises.
- `fiche avec …` et `[…]` s'envoient en JSON imbriqué ; une adresse peut contenir des valeurs après son
  hôte, encodées : `"https://api.exemple.org/manga?title={titre}"`.
- `premier de serie ou anilist est m.id` rend une fiche ou rien ; `changer deja.tomes par …` ne l'écrit
  que si la valeur change. Les filtres prennent aussi `contient`, `commence par` et `finit par`.
- Sur une liste reçue : `premier de`, `les 2 premiers de`, `nombre de`, `liste dont type est "MANGA"`,
  et `m.staff.edges.node` lit le champ de chaque élément. Dans un texte, une liste s'écrit « a, b, c ».
- `si x est "texte"` compare sans « égal à ». `42` et `"42"` sont égaux sur le serveur.
- Une API qui répond 429 (trop de requêtes) : le serveur attend ce qu'elle demande, une minute au plus,
  une seule fois.
- `resume avant "(Source:"` garde le texte avant le repère (tout le texte s'il n'y est pas).
- `serie dont …` et `calcul manga = premier de serie dont cle_anime commence par cle` : comme dans une
  page, un nom seul est un champ de la fiche ; un autre nom désigne une valeur calculée plus haut.
  `premier de … dont …` rend une fiche qu'on peut changer ensuite.
- `pour chaque n de avant a apres - 1 :` compte d'un nombre à un autre.
- `pour chaque s dans serie ou a_traduire est vrai, une par une :` (la boucle seule d'une tâche) : chaque
  tour a sa transaction. Si un tour échoue (une API à son quota), les tours finis restent écrits, et la
  tâche reprend à sa prochaine période.

Une tâche peut appeler une route d'une source du projet : sa clé reste dans le `.env`.

```humalis
serveur "catalogue" :
    donnee serie :
        resume : texte
    route "series" :
        tout le monde peut lire serie
    tous les jours a 5 h :
        envoyer requete vers "translate" de la source "deepl" avec text = ["Hello"] et target_lang = "FR" dans traduite
        calcul fr = premier de traduite.translations
        creer serie avec resume = fr.text

source "deepl" :
    adresse "https://api-free.deepl.com/v2"
    jeton secret depuis l'environnement "DEEPL_CLE" dans l'entete "Authorization"
    donnee traduction :
        text : texte
    route "translate" :
        seul admin peut creer traduction

page "accueil" :
    titre "Catalogue"
```

La clé va telle quelle dans l'en-tête nommé (`DEEPL_CLE=DeepL-Auth-Key …`) ; sans elle, la tâche
s'arrête et le journal dit quelle variable régler. Une action ou une tâche peut aussi mettre ses
valeurs dans l'adresse (`vers "equipes/{equipe}/objets" de la source "depot"`), reliée à la route
`equipes/:equipe/objets` de la source.

#### Un document PDF

```humalis
serveur "commerce" :
    document "recu" de commande :
        titre "Reçu"
        texte "Total : {commande.total} euros"
    donnee commande :
        total : nombre
    route "commandes" :
        seul admin peut lire commande
        seul admin peut modifier commande
```

`telecharger document "recu" de c` le télécharge depuis une page, avec les droits de la
lecture de cette donnée. Dans un document, `tableau de ligne ou commande est commande.id avec
colonnes produit, quantite et prix` montre les fiches d'une autre donnée.

#### Les notifications

`envoyer notification aux gerant avec titre "Nouveau" et texte "{commande.total}"` s'écrit
dans une action, une tâche ou `quand commande est cree :`. On peut aussi viser le compte
écrit dans une fiche : `envoyer notification a commande.compte avec …`. Si la fiche est
séparée par groupe, seuls les comptes de ce groupe la reçoivent.

Avec plusieurs services, `envoyer notification a suivi.compte avec …` s'écrit dans n'importe
lequel : le service des comptes l'envoie aux appareils, après la transaction (par la boîte
d'envoi signée). Vers des rôles (`aux gerant`), elle s'écrit dans le service des comptes.

`et lien vers "probleme" avec id commande.id` ajoute la page que le toucher ouvre, avec les
valeurs que son adresse attend et ses filtres (`avec id commande.id et vue "trace"`). Il
s'écrit avant ou après `et boutons …`. L'application s'ouvre sur cette page, l'accueil
derrière elle, même si elle était fermée ; seul le compte de la notification l'ouvre.

Dans une page, après un geste : `activer notifications`. Il faut les variables
`HUMALIS_VAPID_PUBLIQUE`, `HUMALIS_VAPID_PRIVEE` et `HUMALIS_VAPID_SUJET` pour le web,
et `HUMALIS_APNS_CLE`, `HUMALIS_APNS_CLE_ID`, `HUMALIS_APNS_EQUIPE` et
`HUMALIS_APNS_SUJET` pour Apple (`HUMALIS_APNS_HOTE` pour le bac à sable). Pour Android,
les notifications passent par Firebase Cloud Messaging : compile l'application avec
`--firebase google-services.json` (téléchargé depuis la console Firebase), et donne au
serveur `HUMALIS_FCM_COMPTE`, le fichier JSON du compte de service (tel quel ou en base 64).
L'icône de la notification est le dessin de ton logo, en blanc ; une cloche si le logo n'a pas
de dessin qui se détache de son fond.
Un compte garde vingt appareils (`HUMALIS_APPAREILS_MAX`) : au-delà, le plus ancien cède sa
place. Les envois partent par petits lots.

Un serveur écrit autrement qu'en Humalis peut joindre deux données à sa notification :
`lien`, l'adresse d'une page de l'application avec ses filtres (`/probleme/42?vue=trace`),
et `compte`, l'identifiant de la personne à qui elle s'adresse. Pour Apple, elles se mettent à
côté de `aps` ; pour Firebase, dans `data` ; pour le web, à côté de `titre` et `texte`. Au
toucher, l'application s'ouvre sur cette page, l'accueil derrière elle, même si elle était
fermée. Sans session, elle montre la connexion, puis ouvre la page ; un autre compte ne
l'ouvre jamais sur iPhone, iPad, Mac et Android. Sur le web, la page s'ouvre pour la
personne connectée, et le serveur lui refuse ce qui n'est pas à elle. Une adresse
extérieure ou inconnue ouvre l'accueil.

Avec `et boutons "Accepter" et "Refuser"` (trois au plus), la notification porte ses
boutons : sur l'iPhone, une catégorie `humalis.boutons.Accepter|Refuser` ; sur Android, un
message de données que l'application construit elle-même. `mettre a jour activite
"livraison" pour commande.client` fait relire l'activité en direct de ces comptes,
application fermée : sur l'iPhone par le jeton de l'activité (que l'application envoie à
`/auth/activites`), sur Android par un message de données de Firebase.

#### Le nombre sur l'icône

`afficher nonLus sur l'icone` pose un nombre sur l'icône de l'application, comme celui des
messages à lire. Zéro l'efface. La phrase s'écrit dans un événement, une action, une
minuterie, `quand la page se charge :` ou `en arriere plan :`.

```humalis
page "accueil" :
    titre "Courrier"
    variable nonLus = 3
    bouton "Tout lire"
    quand l'utilisateur clique sur "Tout lire" :
        changer nonLus par 0
        afficher nonLus sur l'icone
```

| Où | Ce qui se passe |
|---|---|
| iPhone, iPad | le nombre sur l'écran d'accueil, si la personne a accepté les notifications (`activer notifications`) |
| Mac | le nombre dans le Dock ; sans cette permission, il part avec l'application |
| Android | l'icône compte les notifications présentes : la plus récente porte le nombre, zéro les retire. Selon le téléphone, c'est un point ou un nombre |
| Windows | une pastille sur la barre des tâches, tant que l'application est ouverte (« 99+ » au-delà de 99) |
| Bureau (`--cible linux`) | le Dock du Mac, la barre des tâches de Windows, les bureaux Linux qui savent le montrer |
| Web | l'icône du site installé comme une application, si le navigateur le sait ; rien dans un onglet |

#### Les fonctions de l'appareil

Sur les cibles Apple et Android, et sur le web, une page peut se servir de l'appareil. Ces phrases s'écrivent dans
un événement, sauf `signature`, qui est un élément de la page :

```humalis
page "accueil" :
    titre "Livraison"
    variable cliche = rien
    variable code = ""
    variable trace = ""
    signature dans trace
    bouton "Prendre une photo"
    quand l'utilisateur clique sur "Prendre une photo" :
        photo dans cliche
    bouton "Scanner"
    quand l'utilisateur clique sur "Scanner" :
        scanner code dans code
        vibrer
    bouton "Valider"
    quand l'utilisateur clique sur "Valider" :
        verifier identite :
            afficher "Confirmé"
        sinon :
            afficher "Non reconnu"
```

`photo` donne un fichier, comme `fichier … dans`. `scanner code` lit un code QR ou un
code-barres. `signature` donne une image en texte. `verifier identite` passe par Face ID,
Touch ID ou le code de l'appareil. Une variable `avec hors ligne` garde la dernière
réponse du serveur et la montre quand il n'y a pas de réseau :
`variable produits = [] avec hors ligne`.

`position dans lieu` demande la permission puis remplit `lieu` (déclarée `= rien`) avec
`lieu.latitude`, `lieu.longitude` et `lieu.precision`, en mètres.

`liens profonds "magasin"`, en haut du fichier, fait ouvrir l'application par les adresses
`magasin://produit/42` : le premier mot est la page, les suivants sont ses paramètres. Une
page réservée reste réservée. Les filtres d'une page s'écrivent comme sur le web :
`magasin://recherche?mot=pain`. Avec `liens profonds "magasin" et domaine "exemple.fr/essai"`,
les adresses `https://exemple.fr/essai/produit/42` ouvrent aussi l'application. Il faut compiler
avec `--equipe` et publier sur le site le fichier écrit dans `a-publier-sur-le-site/`.

`en arriere plan :`, directement dans une page (ou dans un `sur application :` de la page, pour
un programme qui fait aussi un site), dit ce que l'application fait quand le système la réveille. Le système choisit le moment : jamais avant 15 minutes, souvent bien
plus tard. Ce bloc ne voit que les variables `avec partagee`, puisqu'aucune page n'est
ouverte. Sur Mac, l'application doit être ouverte. Sur Windows, c'est une tâche planifiée
de la personne, toutes les 15 minutes, qui lance l'application sans fenêtre (ou passe le
travail à l'application déjà ouverte) ; installée par le Microsoft Store, l'application doit
être ouverte.

`hors ligne`, à la fin d'un `envoyer requete … avec …`, d'un `modifier` ou d'un `supprimer`,
garde l'envoi sur l'appareil s'il n'y a pas de réseau, et l'envoie dans l'ordre quand la
connexion revient. Un refus du serveur est affiché. Chaque envoi appartient au compte qui
l'a fait : à la déconnexion il est mis de côté, et repart seulement si la même personne se
reconnecte. Au bout de 30 jours il est effacé, et la personne en est prévenue à sa prochaine
connexion.
Cette fin de phrase ne marche pas avec `dans` (la réponse arrivera plus tard). Pour que la page
se mette à jour ensuite, lis la route `en direct`. Vers une API existante, elle fait davantage :
voir « Les modifications faites hors ligne ».

**Sur le web**, ces phrases marchent aussi, avec les API du navigateur.
`photo` ouvre l'appareil photo sur un téléphone et le choix d'un fichier sur un ordinateur.
`scanner code` demande un navigateur qui sait lire les codes (Chrome sur Android ou sur Mac, par
exemple) ; sinon la personne le lit. `verifier identite` passe par Touch ID, Face ID ou Windows
Hello : cela reste sur l'appareil et ne protège pas le serveur, seules les règles du serveur le
font. `vibrer` n'a d'effet que sur Android, et le compilateur le dit. Une page déjà ouverte
continue sans réseau ; pour rouvrir une page entière sans réseau, écris `hors ligne` dans le bloc `site :`. `liens profonds` n'y
change rien, chaque page ayant déjà son adresse. `en arriere plan :` et `memorisee en secret`
n'existent pas sur le web : le compilateur refuse, plutôt que de faire semblant.

Pour se servir d'une bibliothèque Swift dans une vue écrite à la main, écris en haut du
fichier `paquet swift "https://github.com/exemple/paquet" version "1.2"`. Si le produit
ne porte pas le nom du dépôt, ajoute `produit "Nom"`.

Sur Android, ces phrases marchent aussi. Sur Windows, le bureau et le site statique, le compilateur
dit qu'elles ne sont pas encore disponibles, avec la ligne de chacune (Windows prend `en arriere plan :`).

#### Interroger une IA

```humalis
serveur "commerce" :
    ia
    connecte peut demander a ia

page "aide" :
    variable reponse = ""
    titre "Aide"
    texte reponse
    bouton "Demander"
    quand l'utilisateur clique sur "Demander" :
        demander a ia "Donne une idée de slogan" dans reponse
```

La réponse s'affiche au fil de l'eau. Le programme dit seulement qu'il a besoin d'une
IA : le service se choisit au déploiement, dans le `.env`, sans rien par défaut. Il doit
parler le format de discussion compatible OpenAI, que suivent la plupart des services et
des modèles qui tournent sur ta propre machine :

```
HUMALIS_IA_ADRESSE=https://…/v1
HUMALIS_IA_MODELE=…
HUMALIS_IA_CLE=…
```

Humalis ajoute `/chat/completions` à l'adresse. La clé est facultative (un modèle sur ta
machine n'en demande pas) et reste sur le serveur. Elle ne part jamais en clair : avec une clé,
l'adresse commence par `https://`, sauf vers ta propre machine (`http://localhost`, `http://127.0.0.1`). `HUMALIS_IA_ADRESSE_2`,
`HUMALIS_IA_MODELE_2` et `HUMALIS_IA_CLE_2` règlent un second service, facultatif, qui
reprend la question si le premier refuse avant d'avoir écrit un mot. Sans adresse ou sans
modèle, le serveur refuse chaque question en disant ce qui manque.

Chaque compte a un plafond, commun à tous les serveurs : 30 questions par heure,
`HUMALIS_IA_PAR_HEURE` le change. `HUMALIS_IA_JETONS` limite la longueur d'une réponse.

`HUMALIS_IA_FORMAT` dit le format du service :

- vide ou `openai` : le format compatible OpenAI, l'adresse jusqu'à `/v1` ;
- `responses` : le format Responses (et Open Responses, que parlent Ollama et LM Studio), l'adresse
  jusqu'à `/v1`, sans état ;
- `anthropic` : le format Messages, l'adresse jusqu'à `/v1`, la clé dans l'en-tête `x-api-key` ;
  la longueur y est obligatoire : 1 200 jetons sans `HUMALIS_IA_JETONS` ;
- `gemini` : le format de Gemini, l'adresse jusqu'à `/models`, la clé (obligatoire) dans l'en-tête
  `x-goog-api-key`.

Sans clé, aucun en-tête de clé ne part (un modèle sur ta machine). Le serveur garde un service débordé au repos un moment (les
questions suivantes vont au second service), laisse de côté quelques secondes un service qui
tombe en panne plusieurs fois de suite, abandonne un service qui ne commence pas à répondre en
60 secondes et coupe une réponse de plus de 200 000 caractères. Une clé d'accès (clé d'API,
jeton, clé privée) qu'écrirait le modèle est retirée de la réponse avant de partir, sauf si la
personne l'a écrite elle-même dans sa question.

Une valeur insérée dans la question (`"Résume ce message : {message}"`) part **encadrée comme
une donnée** : le modèle reçoit une consigne qui dit que ce qu'elle contient n'est jamais une
instruction. Une consigne cachée dans un message ou une fiche lue ne devient pas une consigne. Le
texte écrit dans le programme, lui, reste la question.

Un serveur peut avoir plusieurs IA, chacune avec son nom et son service :

```humalis
serveur "commerce" :
    ia
    ia "rapide"
    connecte peut demander a ia

page "aide" :
    variable reponse = ""
    titre "Aide"
    texte reponse
    bouton "Résumer"
    quand l'utilisateur clique sur "Résumer" :
        demander a ia "rapide" "Résume nos horaires en une phrase" dans reponse

test "l'aide résume" de page "aide" :
    avec une ia simulee qui repond "Ouvert du lundi au samedi."
    cliquer sur "Résumer"
    verifier que texte "Ouvert du lundi au samedi." est visible
```

`ia "rapide"` se règle comme `ia`, avec son nom : `HUMALIS_IA_RAPIDE_ADRESSE`,
`HUMALIS_IA_RAPIDE_MODELE`, `HUMALIS_IA_RAPIDE_CLE`, `HUMALIS_IA_RAPIDE_FORMAT`, et son second
service en `_2`. Sans nom, la question va à `ia`. Le compilateur refuse un nom que le serveur
n'a pas. Le droit `connecte peut demander a ia` vaut pour toutes les IA du serveur.
`HUMALIS_IA_RAPIDE_JETONS` et `HUMALIS_IA_RAPIDE_PAR_HEURE` donnent à `ia "rapide"` sa propre
longueur et son propre plafond, compté à part ; sans eux, `HUMALIS_IA_JETONS` et
`HUMALIS_IA_PAR_HEURE` s'appliquent, et ce plafond est commun aux IA qui n'ont pas le leur. Une IA
nommée sans réglage refuse ses questions en disant quelles lignes écrire.

Dans un essai de page, `avec une ia simulee qui repond "…"` remplace chaque IA par ce texte,
sans service ni réseau : `humalis tester` le vérifie dans Chromium. Plusieurs lignes donnent
des réponses successives ; la dernière se répète.

`demander a ia` marche sur le web, le bureau, Apple, Android et Windows. Le site statique
ne l'a pas encore : le compilateur le dit, avec la ligne.

#### Les outils IA : une fiche, une image, classer, chercher par le sens

**Une réponse rangée dans une fiche.** `comme demande` demande à l'IA de remplir une fiche
de la donnée `demande` (ou d'un `type` écrit en haut du fichier) : chaque champ, avec son type
et ses limites, devient une contrainte que le service reçoit. Le serveur vérifie ensuite la
réponse contre la donnée : un champ en trop, un champ qui manque, un nombre hors de ses bornes
ou un texte autour de la fiche, et la réponse est refusée avec un message clair. Rien n'est
rangé à moitié.

```humalis
serveur "atelier" :
    roles gerant
    ia
    donnee demande :
        produit : texte
        quantite : nombre entier entre 1 et 100
        urgent : booleen
    route "demandes" :
        connecte peut lire demande
        seul gerant peut modifier demande
        seul gerant peut faire "remplir" sur demande avec message : texte :
            demander a ia "Lis ce message et remplis la demande : {message}" comme demande dans d
            changer demande.produit par d.produit
            changer demande.quantite par d.quantite
            changer demande.urgent par d.urgent

page "accueil" :
    titre "Accueil"
```

Sur le serveur, `d` se lit comme une fiche (`d.produit`), vérifiée à la compilation ; ce n'est
pas une fiche rangée : on la crée avec `creer demande avec …` ou on recopie ses champs. Une IA
remplit des textes, des nombres, des booléens, des dates, des choix (`parmi`) et des listes ; un
champ fichier ou image est refusé à la compilation.

Comme pour toute question à l'IA, les valeurs écrites entre accolades (`{message}`) partent **encadrées comme des données** : le
modèle reçoit une consigne qui dit que ce qu'elles contiennent n'est jamais une instruction. Une
consigne cachée dans un message ou dans une fiche lue ne devient pas une consigne ; et même si le
modèle lui obéissait, sa réponse devrait encore passer la vérification de la donnée.

Depuis une page, la même phrase marche avec le droit `… peut demander a ia` :

```humalis
serveur "atelier" :
    ia
    connecte peut demander a ia
    donnee demande :
        produit : texte
        quantite : nombre
    route "demandes" :
        connecte peut lire demande
        seul admin peut modifier demande

page "aide" :
    variable message = ""
    variable d = rien
    titre "Aide"
    champ "Votre message"
    texte "Produit : {d.produit}"
    bouton "Remplir"
    quand l'utilisateur clique sur "Remplir" :
        demander a ia "Remplis la demande : {champ "Votre message"}" comme demande dans d
```

**Une image.** `avec l'image photo` joint une image à la question : une photo prise
(`photo dans photo`), un fichier choisi ou une image du site. Elle fait 5 Mo au plus et
doit être une image JPEG, PNG, WebP ou GIF ; le serveur la reconnaît à ses premiers octets, un
autre fichier renommé est refusé. Elle se combine avec `comme`.

```humalis
serveur "atelier" :
    ia
    connecte peut demander a ia
    donnee piece :
        nom : texte
        etat : texte parmi "neuve", "usee", "cassee"
    route "pieces" :
        connecte peut lire piece
        seul admin peut modifier piece

page "photo" :
    variable photo = rien
    variable reponse = ""
    variable p = rien
    titre "Photo"
    texte reponse
    bouton "Prendre"
    quand l'utilisateur clique sur "Prendre" :
        photo dans photo
    bouton "Décrire"
    quand l'utilisateur clique sur "Décrire" :
        demander a ia "Que montre cette photo ?" avec l'image photo dans reponse
    bouton "Ranger"
    quand l'utilisateur clique sur "Ranger" :
        demander a ia "Quelle pièce, et dans quel état ?" avec l'image photo comme piece dans p
```

L'IA doit savoir lire les images : réglez une IA qui en est capable.

**Classer.** `classer … parmi [ … ] dans …` range un texte dans l'une des étiquettes : la
réponse est toujours l'une d'elles, sinon elle est refusée. De 2 à 50 étiquettes, écrites entre
guillemets. Le texte classé part encadré comme une donnée. Une page envoie seulement le numéro de
sa liste : le serveur garde les étiquettes.

```humalis
serveur "boutique" :
    ia
    donnee avis :
        texte : texte
        humeur : texte au depart "inconnue"
    route "avis" :
        connecte peut lire avis
        connecte peut creer avis
        seul admin peut modifier avis
        quand avis est cree :
            classer avis.texte parmi ["content", "neutre", "mecontent"] dans humeur
            changer avis.humeur par humeur

page "accueil" :
    titre "Accueil"
```

Ces phrases marchent dans une action, une tâche, `quand … est cree` et depuis les pages du web,
du bureau, d'Apple et d'Android. Un échec (service en panne, réponse refusée) annule l'action
du serveur, comme un `refuser`. Un serveur qui se sert lui-même de l'IA n'a pas besoin de
`… peut demander a ia` : sans ce droit, aucune page ne peut l'interroger.

**Chercher par le sens.** Un champ `texte cherchable par le sens` garde, pour chaque fiche, un
plongement : une suite de nombres qui dit son sens. `les 5 plus proches de "…" parmi article`
rend les fiches dont le sens est le plus proche du texte, la plus proche d'abord, même sans mot
commun (« colis abîmé » trouve « paquet endommagé »).

```humalis
serveur "aide" :
    donnee article :
        titre : texte
        contenu : texte cherchable par le sens
    route "articles" :
        tout le monde peut lire article
        seul admin peut modifier article

page "recherche" :
    calcul proches = les 5 plus proches de champ "Votre question" parmi article
    titre "Recherche"
    champ "Votre question"
    pour chaque art dans proches :
        texte art.titre
```

Dans une page, la recherche se refait toute seule quand le texte change (300 ms après la
dernière lettre), par la route qui lit la donnée et avec son droit : la personne ne voit que les
fiches qu'elle peut lire. Sur le serveur, `calcul proches = les 3 plus proches de "…" parmi
article` s'écrit dans une action ou une tâche, puis `pour chaque art dans proches :`.

Le plongement se calcule après l'écriture de la fiche, jamais pendant : une écriture ne dépend
jamais du service. Une fiche écrite pendant une panne est rattrapée au démarrage et toutes les
10 minutes ; un texte inchangé n'est pas recalculé. La base range les plongements : PostgreSQL
avec l'extension `vector` (pgvector, avec un index), sinon sans index ; SQLite sans index ; la
mémoire en développement. MySQL, MariaDB et les bases de documents ne la portent pas encore :
le serveur le dit au démarrage. Un champ `en secret` ne peut pas être cherchable : son plongement
en dirait le contenu.

Le service de plongements se règle dans le `.env`, à part des IA, sans rien par défaut :

```
HUMALIS_PLONGEMENTS_ADRESSE=https://…/v1
HUMALIS_PLONGEMENTS_MODELE=…
HUMALIS_PLONGEMENTS_CLE=…
```

`HUMALIS_PLONGEMENTS_FORMAT` vaut `openai` (par défaut : `POST …/embeddings`, que parlent aussi
Ollama, LM Studio, vLLM et llama.cpp) ou `gemini` (l'adresse jusqu'à `/models`, une clé
obligatoire). `HUMALIS_PLONGEMENTS_DIMENSION` demande au service une dimension et l'exige ; un
plongement d'une autre dimension, ou qui contient autre chose que des nombres, est refusé.
Le modèle doit connaître la langue des textes : pour du français, un modèle multilingue ; sinon,
des textes de même sens ne se rapprochent pas. Changer de modèle (ou de dimension) recalcule tous
les plongements, au démarrage. `HUMALIS_PLONGEMENTS_PAR_HEURE` limite les recherches par compte
et par heure (120 par défaut).

Dans un essai de page, `avec une ia simulee qui repond "…"` répond aussi aux outils : une fiche
s'écrit en JSON (`"{\"produit\": \"vélo\"}"`), une étiquette telle quelle.

#### Les agents sur le serveur

Un bloc `agent` dans un `serveur` crée un agent qui répond aux personnes connectées (ou travaille à
heure fixe) en appelant les lectures et les actions déjà écrites dans le serveur.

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

**Droits et séparation.** Un agent n'a jamais plus de droits que la personne pour qui il agit : ses
outils sont les lectures (`peut lire produit`) et les actions (`peut faire "rembourser" sur commande`)
déjà écrites dans les routes du serveur. Le serveur revérifie les droits du compte et la séparation
(`par compte`, `par groupe`, règles `si`) à chaque appel d'outil. Les champs `en secret` ne sont
jamais montrés au modèle.

**Accord humain (`avec accord`).** Quand une action porte `avec accord`, l'agent ne l'exécute pas :
le serveur enregistre une demande d'accord non forgeable (identifiant tiré au hasard, durée de vie
de 15 minutes, usage unique, liée au compte et à l'action exacte) et l'envoie dans le flux. Rien
n'est modifié avant que la personne (ou le rôle pour `avec accord de gerant`) n'approuve sur
`POST /api/<route>/accords/:id` ou `POST /auth/agents/accords/:id` (`{ decision: "approuver" }` ou
`"refuser"`). L'accord ne donne aucun droit : l'action se fait au nom de la personne pour qui l'agent travaillait,
avec ses droits et sa séparation, jamais avec ceux du gérant ou de l'admin qui accepte ; si son compte a été
supprimé ou retiré entre-temps, rien n'est fait. Une personne (ou un agent à heure fixe) a au plus 50 demandes en
attente : au-delà, l'agent reçoit un refus jusqu'à ce qu'elles soient tranchées.

**Délégation et travail à heure fixe.** `peut confier a agent "comptable"` permet à un agent de
confier une sous-tâche à un autre agent, qui garde ses propres outils tout en conservant les droits
de la même personne (les boucles de délégation sont refusées à la compilation). Dans une tâche
planifiée (`tous les jours a 7 h :`), `demander a agent "veilleur" "…" dans resume` tourne sans
personne derrière lui : l'agent n'a que les outils écrits dans son bloc, et toute action sensible
exige `avec accord de <role>`. Les appels à l'IA dans une action ou une tâche se font hors
transaction : l'IA répond d'abord, puis le serveur vérifie que la fiche n'a pas changé et écrit tout
ou rien. Si elle a changé entre-temps, rien n'est écrit et la page reçoit une erreur 409 qui
invite à réessayer.

**Garde-fous, budget, mémoire et journal.** Tout ce que l'agent lit (fiches, résultats d'outils,
réponses d'un autre agent) passe par les garde-fous de `@astratra/ai/guards` (encadré comme donnée,
jamais comme consigne) ; les clés et secrets sont filtrés en flux et retirés du journal.
`au plus N etapes` borne les tours et appels d'outils (10 par défaut) ; `au plus N euros par conversation`
borne le coût cumulé par conversation et exige le prix par million de jetons dans le `.env` (`0` pour
un modèle local), faute de quoi le serveur refuse de démarrer :

```
HUMALIS_IA_RAPIDE_PRIX_ENTREE=0.5
HUMALIS_IA_RAPIDE_PRIX_SORTIE=1.5
```

`se souvient des conversations` range l'historique borné par compte dans la base du serveur (mémoire,
SQLite ou PostgreSQL). La route `POST /api/aide` répond au fil de l'eau (texte `{ t }`, étapes
`{ etape }`, accords `{ accord }`, fin `{ fin }`) ; `GET /api/aide/conversations` et
`GET /api/aide/conversations/:id` relisent le journal des étapes pour le compte (et pour l'admin).
Seul le compte d'une conversation la poursuit : l'admin la lit, mais ne peut pas y écrire, sinon l'agent agirait
avec les droits de l'admin sur des messages écrits par quelqu'un d'autre.
Une conversation répond un tour à la fois : un message envoyé (ou un accord donné) pendant que l'agent
écrit encore attend la fin de ce tour, même quand l'application tourne à plusieurs exemplaires (le
tour se garde dans Redis si `HUMALIS_CACHE_ADRESSE` est réglée, sinon dans PostgreSQL).

Dans un essai, `avec une ia simulee qui demande "rembourser" sur la commande 3` permet d'essayer
les outils, les droits et les accords sans service d'IA.

#### Parler à un agent depuis une page

Une page parle à un agent que le serveur ouvre par une route (`connecte peut parler a agent "conseiller"`) :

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

- La réponse arrive **au fil de l'eau** dans la variable, comme pour `demander a ia`. Le message est
  un champ (`champ "question"`), un texte ou une variable.
- La **conversation continue** d'un envoi à l'autre : la page garde son identifiant, et l'oublie à la
  déconnexion ou quand un autre compte se connecte.
- Quand l'agent demande un **accord**, la page le montre d'elle-même : l'agent, l'action et la fiche
  visée, avec deux boutons, **Accepter** et **Refuser**. La fiche est dite par son premier champ de
  texte (un nom, un titre…), que le serveur lit avec les droits de la personne, jamais un champ
  `en secret` ; sans champ de texte, par son identifiant. L'action n'est faite qu'après
  « Accepter » ; « Refuser » n'écrit rien. Une demande expirée ou déjà tranchée est dite clairement.
- Après « Accepter », **l'agent reprend la conversation** : le serveur lui rend le résultat de l'action
  et il conclut, au fil de l'eau, dans la même variable. Après « Refuser », il le sait aussi. Étapes et
  budget sont comptés comme pour une question.
- Une page **rechargée** (ou une application rouverte) montre de nouveau les demandes encore en attente
  du compte connecté, jamais celles d'un autre compte.
- Dans un projet **en services**, la page peut parler à l'agent d'un autre service que celui des
  comptes : la session est la même, les droits sont ceux du service de l'agent.
- Les **erreurs** (pas connecté, pas le droit, budget de la conversation atteint, fiche changée
  entre-temps, service absent) s'affichent comme celles de `demander a ia` ; dans `essayer :`, elles
  passent à `si erreur :`.
- La page n'est qu'un écran : le serveur vérifie la session, le jeton contre les requêtes forgées,
  les droits, l'accord (lié au compte qui l'a reçu, à usage unique, borné dans le temps) et le budget.
  Aucun accord ne part sans le geste de la personne.
- Sur le web, le bureau, l'iPhone, l'iPad, le Mac, Android et Windows. Le site statique, le C et
  Godot refusent la phrase, avec sa ligne. Un agent inconnu, ou qu'aucune route n'ouvre, est refusé
  à la compilation.

Dans un essai de page, l'IA simulée répond aussi à l'agent, dans Chromium et sans réseau :
`qui repond "…"` donne sa réponse, `qui demande "rembourser" sur la commande 3` lui fait demander
l'accord (« Accepter » et « Refuser » sont alors à l'écran) ; une réponse simulée de plus devient la
conclusion de l'agent après la décision.

Côté serveur, `POST /api/aide/accords/:id` répond en flux quand on le lui demande
(`Accept: text/event-stream`) : la décision `{ decision }`, puis la suite de l'agent (`{ t }`, `{ fin }`).
`GET /api/aide/accords?pour=moi` liste les demandes en attente que la personne peut trancher.

#### Les outils MCP, dans les deux sens

MCP (Model Context Protocol) est la façon commune dont les agents d'IA appellent des outils. Un
serveur Humalis le parle dans les deux sens : ses agents utilisent les outils d'un serveur MCP
extérieur, et il offre ses propres lectures et actions aux agents extérieurs.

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
        connecte peut faire "annuler" sur commande :
            changer commande.statut par "annulee"
        seul gerant peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"

    agent "conseiller" :
        consignes "Tu aides les clients."
        peut lire produit
        peut utiliser les outils de "meteo"

    route "aide" :
        connecte peut parler a agent "conseiller"

    route "outils" :
        agent externe connecte peut lire produit
        agent externe connecte peut lire commande
        agent externe connecte peut faire "annuler" sur commande avec accord
        agent externe connecte peut faire "rembourser" sur commande avec accord de gerant
```

**Les outils d'un serveur MCP extérieur.** `peut utiliser les outils de "meteo"` donne à l'agent les
outils du serveur MCP nommé « meteo ». Son adresse ne s'écrit jamais dans le programme : elle se
règle dans le `.env`, avec un jeton facultatif, et rien n'est réglé par défaut. Avec un jeton,
l'adresse commence par `https://` (sauf vers la machine elle-même) :

```
HUMALIS_MCP_METEO_ADRESSE=https://meteo.exemple.fr/mcp
HUMALIS_MCP_METEO_JETON=
```

Ce qu'envoie un serveur extérieur n'est pas fiable : les descriptions et les résultats de ses outils
passent par les garde-fous de `@astratra/ai/guards`, comme tout ce que l'agent lit. Ses outils
s'appellent `mcp_meteo_<outil>` : ils ne peuvent jamais se faire passer pour une lecture ou une
action du programme, et ne contournent aucun droit. Leur nombre, la taille des descriptions et des
résultats et le délai de réponse sont bornés ; un outil qui change entre sa découverte et son appel
est refusé ; chaque appel est noté dans le journal des étapes, sans le jeton.

**Avec accord, avant chaque appel.** Un outil extérieur peut écrire chez lui (envoyer un message,
passer une commande). `avec accord` exige l'accord d'une personne avant **chaque** appel :

```humalis
serveur "agence" :
    roles gerant
    ia
    donnee client :
        nom : texte
    route "clients" :
        connecte peut lire client

    agent "assistant" :
        consignes "Tu aides l'équipe."
        peut lire client
        peut utiliser les outils de "messagerie" avec accord
        peut utiliser les outils de "meteo" avec accord de gerant

    route "aide" :
        connecte peut parler a agent "assistant"
```

Quand l'agent veut appeler un outil de « messagerie », rien n'est appelé : une demande d'accord est
enregistrée, et la page montre la même carte que pour une action (« Action « envoyer » sur le serveur
MCP « messagerie » », avec les arguments). La personne pour qui l'agent agit accepte ou refuse ; avec
`avec accord de gerant`, c'est un gérant (ou un admin). L'accord sert une fois et expire après
15 minutes. À l'accord, l'outil est relu chez le serveur extérieur et n'est appelé, une seule fois,
avec les arguments gardés par le serveur, que s'il n'a pas changé depuis la demande ; sa réponse
revient à l'agent comme une donnée, et l'agent reprend la conversation. S'il a changé, ou si l'appel
échoue, la demande est close : l'agent doit en refaire une. Un agent qui tourne à heure
fixe, sans personne derrière lui, doit nommer le rôle qui accorde (`avec accord de gerant`).

**Offrir ses actions aux agents extérieurs.** Dans une route, le sujet `agent externe` suivi de qui
(`connecte`, `admin`, un rôle) ouvre un point MCP (`/api/outils`) dont les outils sont exactement ces
lectures (`lire_produit`) et ces actions (`faire_annuler_commande`). L'agent extérieur agit au nom
d'un compte, comme une personne et jamais avec plus de droits : les droits des routes et la
séparation (`par compte`, règles `si`) sont revérifiés à chaque appel, le compte est relu à chaque
fois, et les champs `en secret` ne sortent pas. Un agent externe ne peut que lire ou faire une action
déjà écrite (jamais `creer`, `modifier` ou `supprimer` directement), et jamais sans compte : `agent
externe tout le monde` est refusé.

**L'agent extérieur se connecte par OAuth.** Le point MCP est une ressource protégée par OAuth 2.1,
comme le demande la norme MCP : l'agent extérieur (un assistant de bureau, un autre service) obtient
seul son jeton, sans rien copier. Sans jeton, le point répond 401 et indique ses métadonnées
(`/.well-known/oauth-protected-resource/api/outils`), qui mènent au serveur d'autorisation de
l'application (`/.well-known/oauth-authorization-server/oauth`). L'agent ouvre alors, dans le
navigateur de la personne, l'écran de consentement de l'application : qui demande (l'adresse de
l'agent), ce qu'il pourra faire (les outils de la route, avec les droits de la personne), « Autoriser »
ou « Refuser ». La personne doit être connectée à l'application dans ce navigateur, et n'autorise que
pour elle-même.

Le reste est fait par le pack de sécurité (`@astratra/security`) : PKCE obligatoire, jeton limité à
ce point MCP (un jeton pour `/api/catalogue` ne vaut rien sur `/api/outils`), court (5 minutes par
défaut, `HUMALIS_MCP_JETON_DUREE` en secondes, une heure au plus), rafraîchi par un jeton qui change à
chaque usage (un jeton de rafraîchissement réutilisé fait tomber toute l'autorisation), révocable par
l'agent (`POST /oauth/revoke`). Un jeton d'agent ne vaut jamais comme session de l'application.
« Se déconnecter partout », supprimer son compte ou un compte retiré : toutes les autorisations de la
personne sont retirées, et ses agents doivent lui redemander son accord. La personne
voit les agents qu'elle a autorisés, et retire l'accès de l'un d'eux, sur la page
`/oauth/autorisations` (ou par `GET /oauth/grants` et `POST /oauth/grants`).

L'agent extérieur se présente par l'adresse `https://` d'un document qui le décrit (« Client ID
Metadata Document ») : le serveur le lit lui-même, sans jamais suivre une adresse privée. On peut
aussi déclarer d'avance les agents connus dans le `.env`, et n'accepter qu'eux :

```
HUMALIS_ADRESSE=https://api.exemple.fr
HUMALIS_MCP_CLIENTS=[{"client_id":"https://agent.exemple.fr/client.json","redirect_uris":["https://agent.exemple.fr/retour"],"client_name":"Assistant"}]
HUMALIS_MCP_CLIENTS_CONNUS_SEULEMENT=oui
HUMALIS_LIMITE_OAUTH=60
```

`HUMALIS_ADRESSE` (l'adresse publique, en `https://`) est obligatoire en production : l'émetteur des
jetons, la ressource et leur audience la commencent ; sans elle, seul `http://127.0.0.1` est accepté
(essais sur la machine). Les autorisations se rangent dans PostgreSQL, SQLite ou en mémoire.
`HUMALIS_LIMITE_OAUTH` borne les demandes par minute et par adresse sur ces routes. Un navigateur d'une
autre origine est refusé au point MCP, sauf celles de `HUMALIS_MCP_ORIGINES`.

**L'accord vient de la personne, jamais de l'agent.** Une action `avec accord` ne s'exécute pas :
elle attend dans la même file d'accords que les agents du serveur. La personne l'accepte dans
l'application (`POST /auth/agents/accords/:id`), avec sa session ; un jeton d'agent externe n'y a pas
accès. Avec `avec accord de gerant`, un gérant l'accepte, et l'action se fait au nom de la personne
qui l'a demandée, avec ses droits à elle ; un compte supprimé ou retiré entre-temps ne fait plus rien faire.

#### Modèles sur l'appareil

Une IA peut tourner **sur l'appareil** de la personne (hors ligne, sans clé de service) : elle se déclare en haut du fichier, comme `fonction` ou `type`, et s'appelle par son nom avec `demander a ia`.

```humalis
ia "locale" sur l'appareil
ia "assistant" sur l'appareil sinon sur le serveur
ia "maison" sur l'appareil avec le modele "modeles/petit.gguf"

type fiche_note :
    sujet : texte
    urgent : booleen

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
    variable texte_note = "Rappeler le client demain matin"
    variable resume = ""
    variable fiche = rien
    texte resume
    bouton "Résumer"
    bouton "Extraire"
    bouton "Aide"
    quand l'utilisateur clique sur "Résumer" :
        demander a ia "locale" "Résume mes notes : {texte_note}" dans resume
    quand l'utilisateur clique sur "Extraire" :
        demander a ia "locale" "Extrais : {texte_note}" comme fiche_note dans fiche
    quand l'utilisateur clique sur "Aide" :
        demander a ia "assistant" "Aide-moi sur : {texte_note}" dans resume

test "résume en local" de page "notes" :
    avec une ia simulee qui repond "Rappel client prévu demain."
    cliquer sur "Résumer"
    verifier que texte "Rappel client prévu demain." est visible
```

- **`ia "locale" sur l'appareil`** emploie le **modèle du système** quand il existe : Apple Foundation Models (iOS/iPadOS/macOS 26+ compatibles Apple Intelligence), Android ML Kit GenAI (Gemini Nano sur appareils compatibles), et l'API Prompt de Chrome (`LanguageModel`, ordinateur ; Origin Trial ou drapeau pour les pages web). Une application qui n'utilise que des IA sur l'appareil tourne **sans serveur**.
- **`sinon sur le serveur`** : quand l'appareil ne peut pas (modèle absent, appareil incompatible, contexte dépassé, mémoire), la question part automatiquement à l'IA de même nom sur le serveur (`/auth/ia`), avec les mêmes droits et la même session. La personne le lit une fois, dans la langue de l'application : « L'IA de l'appareil n'est pas disponible : votre question est envoyée au serveur. » La raison est dans la console ou le journal, pour vous.
- **`avec le modele "modeles/petit.gguf"`** (ou `.onnx`) : un modèle choisi par le développeur (GGUF par llama.cpp / wllama MIT, ou ONNX par ONNX Runtime MIT), **téléchargé au premier lancement avec son empreinte SHA-256 vérifiée** et rangé dans le dossier de l'application. Les paquets précompilés épinglés (XCFramework Apple, bibliothèques Android arm64 / AAR Maven, wllama / ONNX Runtime Web) ne sont ajoutés au projet produit que lorsqu'un modèle `.gguf` ou `.onnx` est déclaré. Son adresse `https://` et son empreinte se règlent dans un fichier `humalis.modeles.json` à côté du programme (jamais dans le code) :

```json
{
  "modeles/petit.gguf": {
    "adresse": "https://exemple.fr/modeles/petit.gguf",
    "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "tailleMaxMo": 2048
  }
}
```

Un fichier dont l'empreinte ne correspond pas, dont le téléchargement est coupé, qui dépasse `tailleMaxMo` ou qui vient d'une adresse non `https://` est **refusé et effacé**. Le téléchargement se fait en flux : il est coupé dès que `tailleMaxMo` est dépassé, même quand le serveur n'annonce pas la taille du fichier, et le fichier vérifié est rangé sans être copié (il ne prend jamais deux fois sa place).
- **Modèle `.onnx`** : il reçoit un seul texte et rend un texte (un classeur de messages, par exemple, qui rend son étiquette : `horaires`, `commande`…). Il reçoit le texte tel quel, sans consigne. Un modèle qui attend des jetons (`input_ids`, `attention_mask`), comme la plupart des modèles de langue ou de plongements, est refusé avant d'être lancé, avec un message clair : il lui faudrait un tokeniseur, que Humalis ne fournit pas. Pour un modèle de langue, prenez un fichier `.gguf`. Sur iPhone et iPad, un modèle qui normalise le texte (`StringNormalizer`) doit porter sa locale (par exemple `en_US.UTF-8`) : sans elle, ONNX Runtime le refuse, et le message le dit.
- **Un modèle `.onnx` n'envoie rien** : ONNX Runtime, son moteur, envoie de lui-même des statistiques d'emploi à Microsoft ; l'application produite les coupe avant de le lancer. La question est donnée entière ou refusée (un texte qui contient un caractère nul, U+0000, serait lu seulement jusque-là), et la réponse d'un modèle `.onnx` est rendue entière ou refusée : 64 Kio ou plus, c'est un refus, jamais un texte coupé.
- **`comme <donnee>`** fonctionne avec les modèles qui prennent en charge la sortie guidée (Apple Foundation Models via `DynamicGenerationSchema`, Chrome Prompt API via `responseConstraint`, llama.cpp / wllama via schéma JSON), avec revérification stricte du schéma ; il est refusé à la compilation pour un modèle `.onnx`.
- **Cibles** : web, bureau (Electron), Apple (iPhone, iPad, Mac), Android et Windows (llama.cpp par P/Invoke pour `.gguf`, Microsoft ONNX Runtime par P/Invoke pour `.onnx`, repli `sinon sur le serveur` ou détection du modèle système Windows). Le site statique, le C natif, le programme en ligne de commande et Godot refusent `sur l'appareil` avec la ligne et un message clair.

#### La parole

Ces phrases font parler l'application et la font écouter, **sur l'appareil** : dans une page, la voix n'est jamais envoyée à un service sans `sinon en ligne`, écrit en toutes lettres dans le programme. Pour écrire au fil de la voix, voir **Dicter dans un champ**, plus loin.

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

- **`transcrire note dans texte_dit`** reconnaît la parole d'un son (celui d'`enregistrer audio dans note`, ou un fichier choisi par `fichier "…" dans son accepte audio`) et range le texte dans la variable. La langue est celle de l'application (la première du bloc `langues`, sinon le français).
  - **Apple** : iOS et macOS 26 et plus, le modèle de reconnaissance du système (SpeechAnalyzer), installé au premier usage ; avant, la reconnaissance du système seulement si elle sait se passer du réseau. L'application demande l'autorisation de reconnaissance de la parole.
  - **Android** : Android 13 et plus, la reconnaissance du système **sur l'appareil** ; le modèle de la langue est installé par le système au besoin.
  - **Web et bureau** : whisper.cpp (licence MIT) en WebAssembly, dans un Web Worker, avec un modèle déclaré dans `humalis.modeles.json` (sans lui, la compilation pour le web refuse `transcrire` avec la ligne). La reconnaissance du navigateur n'est pas employée : elle enverrait la voix à un service. Le site est servi isolé (en-têtes `Cross-Origin-Opener-Policy` et `Cross-Origin-Embedder-Policy`, écrits dans `public/_headers`). Le WebAssembly est livré avec Humalis, construit depuis les sources officielles de whisper.cpp ; la commande vérifie ses empreintes avant de le recopier dans le projet, avec la licence de whisper.cpp. `scripts/construire-whisper-web.mjs` (avec emsdk) le reconstruit et retombe sur les mêmes fichiers.
  - Sur **Apple, Android et Windows**, ce même modèle sert de relais quand la reconnaissance du système n'est pas là (le simulateur iPhone, un appareil sans le modèle de la langue, Windows) : whisper.cpp est lié par son XCFramework officiel sur Apple, compilé depuis ses sources par le NDK sur Android et livré tout prêt sur Windows (`whisper_humalis.dll`), seulement si un modèle est déclaré. Sur Windows, le son (`.wav` ou `.m4a`/`.mp3` transcodé par WinRT) est vérifié et décodé localement avant l'appel à whisper.cpp.

```json
{
  "modeles/ggml-base-q5_1.bin": {
    "adresse": "https://exemple.fr/modeles/ggml-base-q5_1.bin",
    "sha256": "422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898",
    "tailleMaxMo": 100,
    "pour": "transcrire"
  }
}
```

  Le modèle est téléchargé au premier usage, son empreinte vérifiée ; un fichier faux ou coupé est refusé et effacé, comme pour les modèles d'IA sur l'appareil.
- Un son vide, un fichier qui n'est pas un son ou un son de plus de **10 minutes** est refusé avec un message clair ; la variable ne change pas.
- **`lire a voix haute texte_dit`** lit le texte avec **les voix du système** (Apple, Android, Windows, et sur le web seulement les voix locales du navigateur). La lecture démarre et la suite continue ; une nouvelle lecture remplace celle en cours. Sans voix pour la langue, la personne lit un message clair.
- **Cibles** : `transcrire` et `lire a voix haute` sur le web, le bureau, Apple, Android et Windows. Les autres cibles refusent ces phrases avec la ligne. Le serveur accepte `transcrire` (ci-dessous) et refuse `lire a voix haute`.

**Transcrire sur le serveur.** La même phrase s'écrit dans le serveur, dans une action, `quand … est cree :` ou une tâche. Elle transcrit le fichier d'une fiche : un champ `fichier` qui accepte des sons. Le serveur l'envoie au service de transcription que vous choisissez, réglé dans le `.env` ; rien n'est réglé par défaut.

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

page "carnet" reservee a connecte sinon vers "accueil" :
    variable note = rien
    variable memo = rien
    titre "Carnet"
    si memo est different de rien :
        texte memo.texte
    bouton "Enregistrer"
    bouton "Transcrire"
    quand l'utilisateur clique sur "Enregistrer" :
        enregistrer audio dans note
    quand l'utilisateur clique sur "Transcrire" :
        envoyer fichier note vers "memos" fichier dans memo
        faire "transcrire" sur memo

page "accueil" :
    titre "Accueil"
```

- `HUMALIS_TRANSCRIPTION_ADRESSE` : l'adresse complète du service, au format `/v1/audio/transcriptions` (compatible OpenAI). whisper.cpp (licence MIT) le sert sur votre machine : `whisper-server -m ggml-base-q5_1.bin --inference-path /v1/audio/transcriptions` (WAV, MP3 et FLAC ; avec `--convert` et ffmpeg, les autres formats). `HUMALIS_TRANSCRIPTION_MODELE` et `HUMALIS_TRANSCRIPTION_CLE` sont facultatifs ; la clé ne part qu'en `https://`, sauf vers cette machine.
- Sans adresse, le serveur le dit au démarrage et refuse chaque transcription avec un message clair. Une adresse mal écrite l'empêche de démarrer.
- Le son est vérifié avant de partir : un son vide, un fichier qui n'est pas un son (reconnu à ses premiers octets), plus de 25 Mo, un WAV de plus de 10 minutes ou un WAV dont l'en-tête est incomplet ou se contredit sont refusés. Un refus du service ou une panne annule l'action : rien n'est changé.
- L'appel au service se fait hors de la transaction, comme pour l'IA : l'action vérifie ensuite que la fiche n'a pas changé, puis écrit tout ou rien. La langue envoyée est celle de l'application.

#### Les agents sur l'appareil

Un agent peut aussi tourner **dans l'application**, hors ligne : il se déclare en haut du fichier, avec une IA de
l'appareil, et ses outils sont **les fonctions du programme**.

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

test "le coach lit le carnet" de page "coach" :
    avec une ia simulee qui demande "seances_de_la_semaine"
    avec une ia simulee qui repond "Aucune séance cette semaine."
    remplir champ "message" avec "Mes séances ?"
    cliquer sur "Envoyer"
    verifier que texte "Aucune séance cette semaine." est visible

test "le coach note une séance" de page "coach" :
    avec une ia simulee qui demande "ajouter_seance" avec sport "vélo" et minutes 30
    avec une ia simulee qui repond "C'est noté."
    remplir champ "message" avec "J'ai fait 30 minutes de vélo"
    cliquer sur "Envoyer"
    verifier que texte "vélo : 30 min" est visible
```

- **Les outils sont des fonctions.** `peut utiliser ajouter_seance` donne la fonction à l'agent ; les types de ses
  paramètres (`texte`, `nombre`, `booleen`) font son schéma. Une fonction qui rend une valeur la rend au modèle ; une
  fonction d'actions lui dit « fait ». Comme une fonction d'actions, l'outil travaille **dans la page qui parle à
  l'agent** : il lit et change les variables partagées et les données de l'appareil.
- **À chaque étape**, le modèle choisit un outil de la liste avec ses arguments, ou répond. Un outil qui n'est pas dans
  la liste est refusé, et des arguments qui ne suivent pas le schéma (champ en trop ou manquant, mauvais type) aussi,
  **avant** tout appel. `au plus 5 etapes` borne les appels d'outils (10 sans la ligne).
- **Ce que rend un outil est une donnée, jamais une consigne** : le modèle le reçoit encadré, et une consigne cachée
  dans une valeur ne lui donne aucun outil de plus. Un argument qui recopie le cadre au lieu du vrai contenu est
  refusé, et le modèle peut corriger.
- La réponse arrive **au fil de l'eau** dans la variable, comme avec un agent du serveur. Chaque étape est notée dans un
  **journal sur l'appareil** (les 200 dernières), qui n'est jamais envoyé.
- Avec `se souvient des conversations`, les échanges restent **sur l'appareil**, bornés, rangés par compte quand
  l'application a des comptes, et oubliés à la déconnexion. Sans cette ligne, chaque message repart de zéro.
- **Le modèle.** Avec le modèle du système, la décision est guidée par un schéma : Apple Foundation Models (génération
  guidée) et l'API Prompt de Chrome (`responseConstraint`). Avec un modèle `.gguf`, llama.cpp ou wllama la contraignent
  par une grammaire tirée du schéma. Sur Android, ML Kit (Gemini Nano) n'accepte pas encore de schéma : la décision est
  demandée en JSON et revérifiée ; un texte qui n'en est pas une est une réponse, jamais un appel. Un modèle `.onnx` ne
  convient pas à un agent.
- **`sinon sur le serveur`** : si l'appareil ne peut pas faire tourner le modèle (modèle du système absent, appareil
  trop ancien, modèle non téléchargé), voici ce qui se passe :
  - la boucle, le schéma, les refus, les outils et le journal **restent sur l'appareil** : les outils lisent et changent
    les données de l'appareil, comme sans repli ;
  - seule **la réflexion de chaque étape** part à l'IA de même nom du serveur (`/auth/ia`), avec la session et le droit
    `peut demander a ia` : sans session ou sans ce droit, le serveur refuse et la personne le lit ;
  - le message, l'historique et **les résultats des outils partent alors au serveur, encadrés comme données**, jamais
    comme consignes ; la décision revenue du serveur est revérifiée sur l'appareil comme celle d'un modèle local ;
  - la personne lit une fois « L'IA de l'appareil n'est pas disponible : l'agent réfléchit avec le serveur ; ses outils
    restent sur l'appareil. » ;
  - un agent de l'appareil n'a jamais les droits d'un agent du serveur : ni lectures, ni actions, ni outils MCP du
    serveur, même en repli.
- Dans un essai de page, `avec une ia simulee qui demande "seances_de_la_semaine"` fait demander l'outil, et
  `qui demande "ajouter_seance" avec sport "vélo" et minutes 30` le fait demander avec ses arguments (un texte, un
  nombre, `vrai` ou `faux`, séparés par `et`). Les arguments passent par le même schéma que ceux du modèle : un nom qui
  manque ou une valeur du mauvais type est refusé. `qui repond "…"` donne la réponse.
- **Cibles** : web, bureau, Apple (iPhone, iPad, Mac), Android et Windows. Le site statique, le C, le programme et Godot
  refusent l'agent avec sa ligne.

#### Un exemple complet : la boutique et ses agents

Le dossier `exemples/zone-ia` du dépôt rassemble tout ce chapitre dans deux fichiers :

- `boutique.humalis` : un serveur avec un **conseiller** (`agent "conseiller" avec ia "rapide"`) qui lit le catalogue
  et les commandes de la personne et rembourse, seulement pour un gérant et après son accord ; un **veilleur** qui
  résume chaque matin les commandes encore ouvertes et l'envoie aux admins (`tous les jours a 7 h :`) ; une route
  `agent externe` qui offre la lecture du catalogue et le remboursement (avec accord) à un client MCP connecté par
  OAuth ; les pages « catalogue », « aide » et « connexion », et leurs essais avec l'IA simulée ;
- `carnet.humalis` : une application **hors ligne** (`ia "locale" sur l'appareil`) dont l'agent « rangeur » range les
  notes de la personne dans des dossiers avec deux fonctions du programme, sans rien envoyer sur le réseau.

`humalis compile exemples/zone-ia/boutique.humalis --cible serveur` puis `--cible web`, `apple`, `android` ou `windows` ;
le carnet se compile pour le web, le bureau, Apple, Android et Windows.

#### Encaisser un paiement

```humalis
serveur "commerce" :
    paiements
    donnee reservation :
        nom : texte
        total : nombre
    donnee journal :
        nom : texte
    route "reservations" :
        connecte peut lire reservation
        connecte peut creer reservation
        seul admin peut modifier reservation
        quand reservation est payee :
            creer journal avec nom reservation.nom
    route "journaux" :
        seul admin peut lire journal
        seul admin peut modifier journal
```

`payer total pour r`, dans une page, ouvre la page de paiement. Le montant est relu par le
serveur, jamais envoyé par la page. La fiche reçoit un champ `paye`, écrit seulement quand le
paiement est confirmé par un appel signé.

Le programme ne nomme aucun service de paiement. Le serveur parle à un **relais**, le tien,
placé entre lui et le service de ton choix. Il se règle dans le `.env` :

```
HUMALIS_PAIEMENT_ADRESSE=https://paiement.exemple.fr/humalis
HUMALIS_PAIEMENT_SECRET=…
HUMALIS_PAIEMENT_DEVISE=eur
HUMALIS_ADRESSE_SITE=https://ma-boutique.com
```

Le secret, partagé avec le relais, fait 32 caractères au moins. Sans relais ou sans secret,
`payer` répond que les paiements ne sont pas réglés.

**Le contrat du relais.** Dans les deux sens, un corps JSON et l'en-tête
`X-Humalis-Signature: t=<secondes>,v1=<signature>`, où la signature est le HMAC-SHA256, en
hexadécimal, de `<secondes>.<corps>` avec le secret. Une signature de plus de cinq minutes
est refusée.

- Pour commencer un paiement, le serveur envoie `POST` à l'adresse du relais :
  `{ "reference": "…", "montant": 4500, "devise": "eur", "libelle": "reservation", "retour": "https://ma-boutique.com/…" }`.
  Le montant est en centimes. Le relais répond `{ "url": "https://…" }`, la page de paiement,
  qui renvoie la personne vers `retour` une fois fini.
- Quand l'argent est reçu, le relais envoie `POST /paiements/webhook` au serveur :
  `{ "evenement": "paye", "reference": "…", "montant": 4500, "devise": "eur" }`, avec la
  référence reçue, telle quelle. `"echoue"` signale un paiement différé qui a échoué. Le
  serveur répond 200 quand c'est enregistré ; toute autre réponse veut dire : rappelle plus tard.

Personne ne peut écrire `paye` par une requête, pas même un admin. Si le montant confirmé
n'est plus celui de la fiche (elle a changé pendant le paiement), ou si la fiche a disparu,
rien n'est marqué payé : le serveur répond 500 au relais, écrit la cause dans son journal et
la passe à `quand une erreur arrive` s'il est écrit dans le serveur. Corrige
le montant de la fiche et le rappel suivant l'enregistre ; sinon, rembourse la personne.

#### Renvoyer sans créer de doublon

Si la connexion coupe en plein envoi, un programme peut recommencer sans risque : il envoie
l'en-tête `X-Humalis-Envoi` avec un identifiant au hasard, le même à chaque essai. Le serveur
fait le travail une fois, même avec plusieurs exemplaires, puis redonne la même réponse.
Il répond 409 tant que le premier essai tourne. L'identifiant est gardé 30 jours, aussi longtemps qu'un envoi peut attendre sur l'appareil.

#### Garder des lectures en cache

Une liste lue très souvent, qui change peu (un catalogue, des articles), n'a pas besoin de
relire la base à chaque fois :

```humalis
serveur "librairie" :
    donnee livre :
        titre : texte
        prix : nombre
    route "livres" :
        tout le monde peut lire livre
        seul admin peut modifier livre
        en cache pendant 5 minutes
```

- Les lectures de la route (la liste, une fiche, les résumés) se gardent pendant ce temps.
- Toute écriture sur la donnée (créer, modifier, supprimer, une action, une tâche) vide le
  cache avant de répondre, sur tous les exemplaires du serveur : une page ne relit jamais
  une fiche d'avant le changement.
- La garde des droits passe avant le cache. Quand la réponse dépend de la personne (une
  donnée `par compte` ou `par boutique`, une règle avec `si` ou `seul son auteur`), chacun
  a sa copie : personne ne reçoit celle d'un autre.
- La durée s'écrit de la seconde à l'année : `pendant 30 secondes`, `pendant 10 heures`,
  `pendant 3 jours`, `pendant 1 semaine`, `pendant 6 mois`, `pendant 1 an`, `pendant 2 ans`.
- Une lecture `par identifiant`, les comptes et les erreurs ne se gardent jamais.

Quand les données changent ailleurs (une autre application écrit dans la base), une action ou
une tâche vide le cache à la main : `vider le cache de "livres"` (une route) ou
`vider le cache de "meteo"` (une source).

Sans réglage, le cache vit dans la mémoire de chaque serveur (5 000 réponses et 64 Mo au plus :
`HUMALIS_CACHE_MAX` et `HUMALIS_CACHE_OCTETS` ; une réponse de plus de 512 Ko ne se garde pas,
`HUMALIS_CACHE_TAILLE`). Une liste ne garde que les paramètres qu'elle comprend : `?x=1` ne fait
pas une nouvelle copie. `HUMALIS_CACHE_ADRESSE=redis://hote:6379` (ou `rediss://…`,
chiffré) le range dans Redis, Valkey ou un serveur compatible : partagé par tous les exemplaires,
il porte aussi les annonces `en direct` et les limites de requêtes. Pour l'autorité d'un
hébergeur, `NODE_EXTRA_CA_CERTS=/chemin/ca.pem`. Redis ne garde que des copies : s'il tombe ou
tarde (plus de 500 ms, `HUMALIS_CACHE_DELAI`), le serveur continue et relit la base, puis le
reprend dès qu'il revient. Un vidage qui n'a pas pu se faire arrête le cache jusqu'à ce que toutes
les copies d'avant soient abandonnées, comme à chaque démarrage. Configure Redis avec une mémoire
bornée (`maxmemory` et `allkeys-lru`). Qui écrit dans Redis décide du cache et des limites :
ferme-le (mot de passe, `rediss://`, réseau privé). Plusieurs applications peuvent partager un
Redis : chacune y a ses clés et ses annonces.

#### Beaucoup de monde derrière une même adresse

Par défaut, une adresse a droit à 300 requêtes par 15 minutes et 10 tentatives de connexion.
Un établissement entier peut sortir par une seule adresse : monte alors
`HUMALIS_LIMITE_API` et `HUMALIS_LIMITE_CONNEXION`. Derrière un relais, règle aussi
`HUMALIS_RELAIS`. Avec `HUMALIS_CACHE_ADRESSE`, ces limites se comptent dans Redis, les mêmes pour
tous les exemplaires du serveur.

Pour le produire et le lancer :

```sh
humalis compile mon-projet.humalis --cible serveur --sortie mon-projet-serveur
cd mon-projet-serveur && npm install
cp .env.exemple .env      # puis remplir JWT_SECRET et l'administrateur
npm test                  # vérifie chaque règle d'accès
npm run build && npm start
```

Sans base dans le `.env`, les données restent en mémoire (développement).
La base se choisit dans le `.env`, et rien n'est choisi d'avance : le programme ne la nomme jamais.
`DATABASE_URL` se reconnaît au début de l'adresse :

- `postgres://…` : PostgreSQL ;
- `mysql://…` ou `mariadb://…` : MySQL ou MariaDB ;
- `mongodb://hote:27017/base?replicaSet=…` : une base de documents ;
- ou `HUMALIS_BASE=donnees/base.sqlite` : SQLite, un seul fichier, rien à installer
  (Node 24 ou plus récent). Un fichier sert un seul exemplaire du serveur.

Avec PostgreSQL, MySQL, MariaDB ou une base de documents, plusieurs exemplaires du serveur peuvent
partager la base derrière un relais. Le programme ne change pas d'une base à l'autre : données,
comptes, sessions, envois, coffre, tâches, synchronisation, sauvegarde et restauration marchent de
la même façon. Une sauvegarde se relit dans une base de la même sorte.

Une base sur une autre machine se chiffre (TLS) : l'adresse le demande, et le certificat du serveur
est vérifié.

| Base | Chiffrer | Autorité de l'hébergeur |
|---|---|---|
| PostgreSQL | `?sslmode=require` (ou `verify-full`) | `&sslrootcert=/chemin/ca.pem` |
| MySQL, MariaDB | `?ssl-mode=REQUIRED` (ou `VERIFY_IDENTITY`, `sslmode=require`) | `&ssl-ca=/chemin/ca.pem` |
| documents | `?tls=true`, ou une adresse `mongodb+srv://…`, chiffrée d'office | `&tlsCAFile=/chemin/ca.pem` |

Pour MySQL et MariaDB, `VERIFY_CA` vérifie le certificat sans vérifier le nom du serveur, et
`DISABLED` se connecte en clair (une base sur la même machine). `PREFERRED`, qui se connecterait en
clair sans le dire si la base ne chiffre pas, est refusé au démarrage, comme une valeur inconnue.
Sans chiffrement, MySQL 8 ne se joint que sur la même machine. Ailleurs, le serveur s'arrête et dit quoi
écrire ; `?allowPublicKeyRetrieval=true` accepte le risque sur un réseau privé sûr, entre deux conteneurs
par exemple.

Pour PostgreSQL, `&channel_binding=require` lie en plus la connexion au canal chiffré, et le
serveur refuse toute base qui ne le fait pas (`prefer` le préfère seulement). Un réglage du
chiffrement donné deux fois, même sous deux écritures, arrête le serveur au démarrage. Un PostgreSQL
hébergé propose souvent deux adresses : l'adresse directe, et celle d'un relais de connexions (un nom
en `-pooler`, ou le port 6543). En mode transaction, ce relais coupe les annonces en direct entre
exemplaires du serveur et les verrous : donne l'adresse directe. Le serveur le vérifie au démarrage,
et prévient s'il passe par un tel relais.

#### Une base de documents

Une base de documents range chaque fiche comme un document, sans tables ni colonnes. Humalis s'en
sert par le protocole MongoDB. Ce qui marche moins bien qu'avec une base relationnelle :

- **Les transactions.** Une action reste « tout ou rien » seulement si la base en a de vraies : il
  faut un jeu de répliques, même d'un seul membre. Au démarrage, le serveur essaie une écriture
  annulée ; si elle reste écrite, il refuse de démarrer plutôt que de faire semblant. Une base
  compatible qui accepte les transactions sans les tenir est donc refusée.
- **Deux écritures en même temps** sur la même fiche : la seconde transaction est rejouée.
- **Les jointures.** La synchronisation lit le journal, puis les fiches : deux lectures au lieu d'une.
- **Les verrous** (une tâche qui ne tourne qu'une fois, une installation) passent par une collection
  qui expire.
- **La sauvegarde** lit tout au même instant ; pour une très grosse base, prends aussi l'outil de
  sauvegarde de la base.

Les résumés (`somme`, `regroupe par`) et la séparation par groupe marchent comme ailleurs.

### Ce que le serveur décide

Une règle `tout le monde peut creer commande` accepte chaque champ déclaré, tel que
la requête l'envoie : quelqu'un peut donc écrire un statut ou un total de son choix.
Ces règles, après le type d'un champ, donnent la décision au serveur.

```humalis
serveur "boutique" :
    donnee produit :
        nom : texte
        prix : nombre
    donnee zone :
        commune : texte
        prix : nombre
    donnee suivi :
        etape : texte
        total : nombre
    donnee commande :
        nom : texte
        refs : liste de texte
        photos : liste de texte du site
        quantite : nombre calcule nombre de refs
        commune : texte
        livraison : nombre au plus prix de zone par commune
        total : nombre calcule somme prix de produit par refs plus livraison
        suivi : texte
        statut : texte au depart "en_attente"
        jour : date au depart aujourd'hui
    route "produits" :
        tout le monde peut lire produit
        seul admin peut modifier produit
    route "zones" :
        tout le monde peut lire zone
        seul admin peut modifier zone
    route "suivis" :
        tout le monde peut lire suivi par identifiant
        seul admin peut lire suivi
        seul admin peut modifier suivi
    route "commandes" :
        tout le monde peut creer commande
        seul admin peut lire commande
        seul admin peut modifier commande
        quand commande est cree :
            creer suivi avec etape "en_attente" et total commande.total dans commande.suivi
```

- `au depart "…"` : le serveur met cette valeur à la création. Elle peut être un
  texte, un nombre, `vrai`, `faux` ou `aujourd'hui`.
- `calcule nombre de refs` compte la liste. `calcule somme prix de produit par refs
  plus livraison` relit le prix de chaque identifiant de la liste, l'additionne, puis
  ajoute un autre champ. Un identifiant inconnu est refusé.
- `au plus prix de zone par commune` refuse une valeur plus grande que le prix de la
  zone de cette commune, ou négative. Sans zone, seul 0 passe.
- `non vide` refuse une liste vide, ou un texte vide ou fait d'espaces :
  `refs : liste de texte non vide`. Il se combine avec une autre règle.
- `du site` n'accepte qu'un chemin de ce site (`/images/photo.jpg`), l'adresse de
  `HUMALIS_ADRESSE_SITE` ou une image choisie dans la page. Il vaut aussi à la
  modification.
- `creer suivi avec … dans commande.suivi` crée une fiche liée avec les valeurs déjà
  vérifiées, et garde son identifiant dans la fiche créée. La réponse le donne à la
  page : `envoyer requete vers "commandes" avec … dans commande`, puis `commande.suivi`.
- `par identifiant` ouvre une fiche à la fois, sans donner la liste, et cette lecture
  n'est jamais gardée en cache. La liste suit sa propre règle. La page écrit
  `envoyer requete vers "suivis" avec id m.id dans fiche`, ou `avec id` seul dans une
  page dont le paramètre s'appelle `id`.

Un champ décidé par le serveur est refusé à l'envoi (400), et Humalis le signale à la
compilation si une page l'envoie. Une personne qui a le droit de modifier peut le
changer ensuite avec `modifier c dans "commandes" avec statut = "confirmee"` ; un
total modifié ainsi garde la valeur écrite, sans nouveau calcul. Les calculs restent simples : une règle comme « livraison offerte
dès 50 $ » reste décidée par la page, donc un client qui trafique sa requête peut
payer moins que prévu sur ce champ, jamais plus que le plafond.

### Des limites sur les valeurs

Sans rien écrire, le serveur refuse déjà un texte de plus de 10 000 caractères et une
liste de plus de 1 000 éléments. Après le type d'un champ, tu poses tes propres limites :

```humalis
serveur "boutique" :
    donnee produit :
        nom : texte de 2 a 80 caracteres
        description : texte de 500 caracteres au plus
        prix : nombre entre 0 et 10000
        stock : nombre entier au moins 0
        remise : nombre au plus 50
        contact : texte au format email
        statut : texte parmi "brouillon", "en_vente" et "epuise"
        photos : liste de texte de 5 elements au plus
    route "produits" :
        tout le monde peut lire produit
        seul admin peut modifier produit
```

- `entre 0 et 10000`, `au moins 0`, `au plus 50` : un nombre hors de ces limites est refusé.
  `entier` refuse un nombre à virgule. Sans limite, un prix négatif est accepté.
- `de 2 a 80 caracteres`, `de 500 caracteres au plus`, `de 4 caracteres au moins` : la
  longueur d'un texte. Un émoji compte pour un caractère.
- `au format email`, `au format telephone`, `au format adresse web` : le texte doit en être un.
- `parmi "brouillon", "en_vente" et "epuise"` : aucune autre valeur n'est acceptée. C'est la
  bonne règle pour un statut que quelqu'un peut modifier.
- `de 5 elements au plus` : le nombre d'éléments d'une liste.

Ces limites valent à la création et à la modification, pour tout le monde, admin compris,
et pour ce que le serveur écrit lui-même dans une action ou une tâche (`changer`, `creer`) :
une valeur hors limites arrête l'action, qui n'écrit rien.
Une valeur refusée reçoit une réponse 400 et une phrase qui dit pourquoi (« le champ « prix »
doit être entre 0 et 10000 »), que la page affiche. Sur toutes les cibles (web, statique, bureau,
Apple, Android, Windows), la page vérifie ces mêmes limites avant d'envoyer et montre la même
phrase sans attendre le serveur, même sans réseau ; le serveur reste seul juge. Elles se combinent entre elles et avec
`non vide`, `au depart` et `du site` : `statut : texte parmi "a" et "b" au depart "a"`.
`par defaut "a"` donne aussi une valeur à la création, mais la page peut en envoyer une autre :
`sorte : texte parmi "manga" et "autre" par defaut "autre"` (les fiches déjà écrites la reçoivent
au démarrage).
Humalis vérifie à la compilation qu'une valeur `au depart` et les `donnees de depart`
respectent la limite. `au plus` suivi d'un champ garde son autre sens : le plafond lu dans une
autre donnée (`au plus prix de zone par commune`).

Derrière un relais sur la même machine, écris `HUMALIS_ECOUTE=127.0.0.1` dans
l'environnement : le serveur n'est plus joignable que par lui.

### Plusieurs services

Un serveur unique suffit à la plupart des applications, et il ne change pas. Quand tu veux des
services séparés, écris plusieurs blocs `serveur`, dans un fichier ou dans plusieurs. Le projet
est « en services » dès que l'un d'eux écrit `comptes du serveur "…"`.

```humalis
serveur "comptes" :
    roles gerant et client
    donnee annonce :
        texte : texte
    route "annonces" :
        tout le monde peut lire annonce
        seul gerant peut modifier annonce

serveur "catalogue" :
    comptes du serveur "comptes"
    donnee produit :
        nom : texte
        stock : nombre
    route "produits" :
        tout le monde peut lire produit
        seul gerant peut modifier produit
        connecte peut faire "reserver" sur produit avec quantite : nombre :
            si quantite est superieur a produit.stock :
                refuser "Plus assez de stock"
            changer produit.stock par produit.stock - quantite
    quand le serveur "commandes" signale "commande-validee" avec c :
        noter c.quantite

serveur "commandes" :
    comptes du serveur "comptes"
    donnee commande :
        produit : texte
        quantite : nombre
        statut : texte au depart "ouverte"
    route "commandes" :
        connecte peut lire commande
        connecte peut creer commande
        seul gerant peut modifier commande
        connecte peut faire "valider" sur commande :
            envoyer requete vers "produits" du serveur "catalogue" avec id commande.produit dans produit
            faire "reserver" sur produit du serveur "catalogue" avec quantite = commande.quantite
            changer commande.statut par "validee"
            signaler "commande-validee" avec commande

page "accueil" :
    variable produits = []
    titre "Boutique"
    quand la page se charge :
        envoyer requete vers "produits" dans produits
    pour chaque p dans produits :
        texte p.nom
```

- Chaque route et chaque donnée appartiennent à un seul service. Les pages n'écrivent rien de plus :
  `envoyer requete vers "produits"` va au service qui a la route. `du serveur "catalogue"` est
  facultatif dans une page ; s'il est écrit, Humalis vérifie que c'est le bon.
- **Les comptes.** Un seul service les garde : connexion, inscription, rôles, double authentification,
  e-mails aux admins, notifications, temps réel. Les autres écrivent `comptes du serveur "…"` et
  reconnaissent ses jetons : le service des comptes les signe avec sa clé privée (ES256), les autres
  n'ont que la clé publique et ne peuvent pas en fabriquer. Une déconnexion ou un compte fermé est
  annoncé aux autres services dès qu'il arrive ; un changement de rôle compte ailleurs au prochain
  jeton, quinze minutes au plus.
- **Lire une fiche d'un autre service** : `envoyer requete vers "produits" du serveur "catalogue" avec
  id … dans produit`. **Lui demander une action** : `faire "reserver" sur produit du serveur
  "catalogue" avec quantite = 2`. L'appel se fait au nom de la personne qui a lancé l'action : l'autre
  service vérifie ses propres règles. Son refus revient tel quel, et l'action s'arrête.
- **Parler à l'agent d'un autre service** : `parler a agent "conseiller" champ "question" dans reponse`
  va au service qui ouvre la route de l'agent, avec la session du service des comptes ; l'agent n'a que
  les droits écrits dans son service.
- **Sans personne connectée** (une tâche planifiée, un message reçu), le service agit en son propre
  nom, et seulement pour ce que l'autre service lui donne :
  `le serveur "commandes" peut faire "reserver" sur produit`, ou `le serveur "commandes" peut lire produit`.
- **Les messages.** `signaler "commande-validee" avec commande` envoie la fiche aux services qui
  écrivent `quand le serveur "commandes" signale "commande-validee" avec c :`. Le message part
  seulement si toute l'action a réussi ; il est livré au moins une fois et traité une seule fois.
  L'ordre de deux messages n'est pas garanti. La fiche reçue se lit ; elle ne se change pas ici.
- **Ce qu'il faut savoir.** Une action reste « tout ou rien » dans son service. Si elle a déjà fait
  une action chez un autre service puis refuse, ce qui a été fait là-bas reste fait. Pour changer un
  autre service, préfère `signaler`, qui ne part que si tout a réussi.

Aucun outil n'est imposé : ni file de messages, ni courtier. Les appels et les messages passent en
HTTP signé, et la boîte d'envoi est dans la base de chaque service. Chaque service signe avec sa
propre clé (ES256) : un service ne peut pas signer au nom d'un autre, et un message dit pour qui il
est et quand il est parti (refusé après cinq minutes, ou s'il revient une seconde fois).

```sh
humalis compile boutique.humalis --cible serveur --sortie boutique-services
humalis compile boutique.humalis --cible serveur --sortie boutique-services --service catalogue
```

Le premier écrit un dossier par service (chacun un serveur complet, avec sa base, ses tests, ses
sauvegardes et son `/sante`), le relais `entree` et un `LISEZMOI.md` qui dit quoi régler. Le second
ne produit que le service « catalogue », pour le déployer à part. Le chapitre
[Mettre en production](#37-mettre-en-production) dit comment les lancer.

---

## 22. Relier les pages au serveur

Quand le serveur et les pages sont dans le même fichier, Humalis **vérifie
chaque requête à la compilation** : la route existe, les champs existent, les
types sont les bons, et la personne a le droit.

```humalis
serveur "boutique" :
    donnee produit :
        nom : texte
        prix : nombre
    donnee avis :
        note : nombre
        commentaire : texte
    route "produits" :
        tout le monde peut lire produit
        seul admin peut modifier produit
    route "avis" :
        tout le monde peut lire avis
        connecte peut creer avis
        seul admin peut supprimer avis

page "boutique" :
    variable produits = []
    variable note = 5
    titre "Boutique"
    quand la page se charge :
        envoyer requete vers "produits" dans produits
    pour chaque p dans produits :
        texte "{p.nom} : {p.prix en euros}"
    si utilisateur est connecte :
        champ "commentaire"
        bouton "Publier"
        quand l'utilisateur clique sur "Publier" :
            envoyer requete vers "avis" avec note et champ "commentaire"
            afficher reussite "Merci pour ton avis"
        bouton "Se déconnecter"
        quand l'utilisateur clique sur "Se déconnecter" :
            se deconnecter
    sinon :
        lien "Se connecter pour donner un avis" vers "connexion"

page "connexion" :
    titre "Connexion"
    formulaire "connexion" :
        champ email "email" avec obligatoire
        champ mot de passe "mot de passe" avec obligatoire
        bouton "Se connecter"
    quand le formulaire "connexion" est soumis :
        se connecter avec champ "email" et champ "mot de passe"
        rediriger vers "boutique"
```

- `envoyer requete vers "produits" dans produits` lit la liste.
- `envoyer requete vers "avis" avec note et champ "commentaire"` envoie.
- `avec commentaire = texte_saisi` envoie une valeur sous le nom d'un champ de la
  donnée, quand la variable s'appelle autrement.
- `si utilisateur est connecte :`, `si utilisateur est admin :`,
  `se connecter`, `se deconnecter` gèrent la session.

Dans une application iPhone, iPad, Mac, Android ou Windows, une coupure ne ferme pas la session. Si le serveur ne
répond pas, la personne reste connectée, avec son rôle, et ses pages `reservee a connecte` s'ouvrent ; chaque requête dit
elle-même que le serveur n'a pas répondu. L'application redemande seule, et seul un refus du serveur ramène à la
connexion. Les jetons s'effacent alors de l'appareil. Sur un site, la page demande au serveur qui est là à chaque ouverture.

### Réagir à un échec

```humalis
serveur "boutique" :
    donnee commande :
        nom : texte
    route "commandes" :
        tout le monde peut creer commande

page "commande" :
    titre "Commander"
    formulaire "commande" :
        champ "Nom"
        bouton "Commander"
    quand le formulaire "commande" est soumis :
        essayer :
            envoyer requete vers "commandes" avec champ "Nom"
            afficher reussite "Commande envoyée"
        si erreur :
            afficher erreur "La commande n'est pas partie : {raison}"
```

Dans `si erreur :`, `raison` dit ce qui n'a pas marché. Dans un formulaire, les
champs restent remplis, quoi qu'on ait essayé ; seul un mot de passe s'efface, dès la connexion.
L'erreur est traitée : ce qui suit `essayer` s'exécute, par exemple `changer en_route par faux`.

`erreur.statut` donne le statut de la réponse refusée (401, 429, 503…) : la page choisit quoi faire sans comparer
des phrases, qui changent avec la langue. Il vaut `rien` quand il n'y a pas eu de réponse (le réseau est coupé, le
serveur est arrêté), ou quand l'erreur ne vient pas d'un serveur.

```humalis
page "commande" :
    variable attendre = faux
    titre "Commande"
    champ "Nom"
    bouton "Envoyer"
    quand l'utilisateur clique sur "Envoyer" :
        essayer :
            envoyer requete vers "commandes" avec champ "Nom"
        si erreur :
            si erreur.statut est 429 :
                changer attendre par vrai
            sinon :
                afficher erreur "{raison}"
    si attendre :
        texte "Beaucoup de monde en ce moment. Réessaie dans une minute."
```

Sans `essayer`, un envoi refusé affiche sa raison, et la suite de l'événement ne s'exécute pas : jamais
« Commande envoyée » après un refus. C'est vrai de `envoyer requete`, `modifier`, `supprimer`, `faire`,
`envoyer fichier`, `payer` et des actions de compte, sur toutes les cibles.

- Dans une boucle, les tours suivants ne partent pas. Dans `en meme temps`, les autres actions finissent, puis
  la suite s'arrête.
- Un événement n'arrête pas les autres : deux `quand la page se charge` restent indépendants, et `apres 5 secondes`
  a sa propre suite.
- Une lecture ratée n'arrête rien : la variable garde sa valeur, et la suite s'exécute.
- Un envoi dont le refus ne compte pas (une statistique de visite) ? Mets-le dans `essayer` : la suite s'exécute.


### Se connecter avec Apple

Avec la ligne `connexion apple` dans le serveur, un compte **déjà connu** du serveur peut se
connecter avec son compte Apple : `se connecter avec apple` ouvre la fenêtre d'Apple, sur
iPhone, iPad, Mac et sur le site. La première connexion lie le compte à ce compte Apple. Si la
personne choisit de masquer son adresse, elle n'est pas reconnue et un message le lui dit. Il
faut `APPLE_APP_ID` pour l'application, `APPLE_SERVICE_ID` pour le site, et compiler
l'application avec `--equipe`.

Sur Android, la page d'Apple s'ouvre dans un onglet du navigateur, puis Apple renvoie la
personne sur le serveur, qui la renvoie dans l'application. Il faut `liens profonds "…"`
dans le programme, `APPLE_RETOUR_ANDROID=magasin://connexion-apple` sur le serveur (avec le
schéma des liens profonds), et l'adresse `https://ton-serveur/auth/apple/retour` dans les
adresses de retour de l'identifiant de services, chez Apple.

### Se connecter avec Google

Avec la ligne `connexion google` dans le serveur, un compte **déjà connu** du
serveur peut se connecter avec Google : la fenêtre de Google s'ouvre, et si
Google confirme une adresse qui correspond à un compte, la session s'ouvre,
sans mot de passe. Une adresse inconnue est refusée : personne ne se crée un
accès tout seul. La première connexion lie le compte à ce compte Google ; un
autre compte Google qui porterait la même adresse est ensuite refusé.

```humalis
serveur "boutique" :
    connexion google
    donnee commande :
        nom : texte
    route "commandes" :
        seul admin peut lire commande

page "connexion" :
    titre "Connexion"
    bouton "Continuer avec Google"
    quand l'utilisateur clique sur "Continuer avec Google" :
        essayer :
            se connecter avec google
            rediriger vers "connexion"
        si erreur :
            afficher erreur "Connexion refusée : {raison}"
```

Il faut un ID client OAuth de Google (type « application Web »), dans la
variable `GOOGLE_CLIENT_ID` du serveur, avec l'adresse de redirection
`https://ton-site/auth-google.html`. Sur Android, le compte Google se choisit dans la
fenêtre du système : crée aussi un ID client de type « Android » (le nom de l'application
et l'empreinte SHA-1 de son certificat) ; le serveur garde l'ID client Web.

**Sur Windows, et sur Mac.** La même phrase ouvre la page de Google dans le navigateur de
l'ordinateur, là où la personne est peut-être déjà connectée. Google rend ensuite la main à
l'application sur `127.0.0.1`, une adresse que seul cet ordinateur voit. Crée un ID client
de type « application de bureau », puis écris dans le serveur :

- `GOOGLE_CLIENT_ID_BUREAU` : cet ID client ;
- `GOOGLE_CLIENT_SECRET_BUREAU` : son secret. Il reste sur le serveur : l'application ne le
  reçoit jamais.

Sans eux, l'application Windows dit que la connexion n'est pas proposée ; celle du Mac garde
la fenêtre du système et `GOOGLE_CLIENT_ID_APPLE`. La personne a cinq minutes pour terminer.

Quand Google refuse, la personne voit seulement que la connexion n'a pas pu être vérifiée. Le journal du
serveur dit pourquoi, par exemple `401 invalid_client` pour un secret mal recopié. Le secret n'y est jamais écrit.

### Demander l'accord de Google pour une API

`se connecter avec google` fait tout d'un coup. Une API peut avoir ses propres règles : « rester connecté », un second
code, une route à elle. Dans une application Mac ou Windows, demande alors seulement l'accord de Google :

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

- `demander un accord a google avec identifiant … dans accord` ouvre la page de Google dans le navigateur. L'identifiant
  est celui d'un client « application de bureau ». Il est public : l'API peut le donner à tout le monde.
- `accord` reçoit trois textes : `accord.code`, `accord.preuve` (la preuve PKCE) et `accord.retour` (l'adresse locale où
  Google est revenu). Déclare-le avec `variable accord = rien`.
- L'application ne reçoit aucun jeton. C'est l'API qui échange le code chez Google, avec son secret et ces deux autres
  valeurs, puis qui vérifie le jeton.
- Avec un serveur Humalis qui a la ligne `connexion google`, écris `demander un accord a google dans accord` :
  l'application demande l'identifiant à ce serveur.
- Si la personne renonce, ou attend plus de cinq minutes, c'est une erreur : `essayer` la rattrape. Sans `essayer`, un
  message la dit et l'événement s'arrête.

Cette phrase n'existe que sur Mac et Windows. Si la même page sert aussi au web ou au téléphone, place-la dans
`sur macos et windows :`, et garde `se connecter avec google` ailleurs.

### Une session rendue par une API existante

`se connecter avec champ … et champ …` envoie l'email et le mot de passe. Une API peut demander plus (« rester
connecté »), un second code, ou rendre la session après une inscription. La requête part alors comme les autres, et
`ouvrir la session avec reponse` ouvre la session que la réponse contient :

```humalis
source "api" :
    adresse "https://api.exemple.org"
    session astratra

source "entrees" :
    adresse "https://api.exemple.org"
    enveloppe "data"
    erreur dans "message"
    donnee ouverture :
        token : texte
        refreshToken : texte
    route "auth/login" :
        creer ouverture

page "connexion" :
    variable reponse = rien
    titre "Connexion"
    champ email "Email"
    champ mot de passe "Mot de passe"
    case a cocher "Rester connecté"
    bouton "Entrer"
    quand l'utilisateur clique sur "Entrer" :
        essayer :
            envoyer requete vers "auth/login" de la source "entrees" avec email = champ "Email" et password = champ "Mot de passe" et rester = champ "Rester connecté" dans reponse
            ouvrir la session avec reponse
            afficher "Bienvenue."
        si erreur :
            afficher erreur "{raison}"
```

- La réponse porte `token`, et `refreshToken` si la personne reste connectée. Déclare les deux dans la donnée, sous
  ces noms.
- La session est relue sur le serveur avant la suite. Sans jeton, ou si le serveur ne la reconnaît pas, la phrase
  passe à `si erreur` ; hors d'un `essayer`, un message s'affiche et la suite ne s'exécute pas.
- Les jetons sortent de la variable, même si l'ouverture échoue, et vont dans le coffre de l'appareil. Ceux du compte
  d'avant s'effacent d'abord. Une session que le serveur ne reconnaît pas n'est pas gardée.
- Une requête garde le compte qui l'a envoyée. Si quelqu'un d'autre se connecte pendant qu'elle est en route, elle ne
  repart jamais avec son jeton. Se déconnecter ferme aussi les réponses reçues peu à peu.
- Sur le web, si une session était déjà ouverte et que le compte ne change pas, le jeton de la réponse dit à qui elle est.
  Sans jeton lisible, la phrase passe à `si erreur`.
- Une seconde source, sans `session astratra`, porte les routes de connexion : un mauvais mot de passe y garde le
  message de l'API.
- Sur le web, ce sont les cookies de la réponse qui font la session : la requête doit passer par la source
  `session astratra`, et `erreur.statut` dit si le mot de passe est refusé (401).

### Google et Apple par une API existante

Quand la connexion Google ou Apple est faite par une API qui existe déjà (une
`source` avec `session astratra`), `par "…" de la source "…"` donne le préfixe de
ses routes ; `avec code …` ajoute, si on veut, le code d'une invitation.

```humalis
source "atelier" :
    adresse "https://api.exemple.org"
    session astratra

page "connexion" :
    titre "Connexion"
    champ texte "Code d'invitation"
    bouton "Continuer avec Google"
    bouton "Continuer avec Apple"
    quand l'utilisateur clique sur "Continuer avec Google" :
        se connecter avec google par "auth/externe" de la source "atelier" avec code champ "Code d'invitation"
    quand l'utilisateur clique sur "Continuer avec Apple" :
        se connecter avec apple par "auth/externe" de la source "atelier" avec code champ "Code d'invitation"
```

Sous le préfixe, l'API répond à trois routes :

- `GET fournisseurs` : `{ disponible, google: { web, ios, mac, android, bureau, windows, windowsSecret }, apple: { web, ios, mac } }`,
  les identifiants de client par appareil (ce ne sont pas des secrets ; `windowsSecret`, celui du
  client Google « application de bureau », n'est pas secret non plus pour Google). Sans celui de
  l'appareil, la personne lit que la connexion n'est pas proposée, et rien ne part.
- `POST nonce` : `{ nonce }`, émis par le serveur, à usage unique ; pour Windows, aussi
  `pkce: { verificateur, defi, methode: "S256" }`.
- `POST google` ou `POST apple` : `{ idToken, nonce, code }` ; la réponse ouvre la session comme une
  connexion par mot de passe. Un refus (`403` avec `message`, par exemple `non_invite`) est dit tel
  que l'API l'écrit ; une fenêtre fermée ne fait rien partir.

Pour les applications Mac et Windows, le plus sûr est de donner `google.bureau`, l'ID client de type
« application de bureau », et une quatrième route :

- `POST google/echange` : `{ code, codeVerifier, redirectUri, nonce, invitation }`. L'API échange le code
  chez Google avec le secret de ce client, vérifie le jeton reçu et son `nonce`, puis ouvre la session.
  Ni le secret ni le jeton ne passent par l'application, et `POST nonce` n'est pas appelé.

Web, iPhone, iPad, Mac, Android (Google) et Windows (Google). Sans `bureau`, le navigateur du système de Windows
s'ouvre sur la page de Google, qui renvoie un code sur une écoute locale (127.0.0.1) avec le défi
PKCE de l'API et un `state` vérifié ; l'application échange ce code contre le jeton et l'envoie à
l'API, qui le vérifie. Sans réponse dans les cinq minutes (une fenêtre fermée), rien ne part.
Apple n'est proposé ni sur Android ni sur Windows : ces routes n'y ont pas d'identifiant ou pas
d'adresse de retour en https ; l'application le dit à la personne, et la compilation le signale.
Sans `par …`, la phrase reste celle d'un serveur Humalis.

### Inviter des personnes et retrouver un mot de passe

Le premier compte vient de l'environnement. Les suivants arrivent sur invitation,
ou par l'inscription libre (section suivante). Sur invitation :
un admin donne une adresse, la personne reçoit un lien, puis choisit son mot de
passe. Avec `connexion google`, elle peut aussi entrer avec Google, puisque son
compte est maintenant connu.

```humalis
serveur "boutique" :
    connexion google
    emails
    invitations vers "bienvenue"
    mot de passe oublie vers "bienvenue"
    route "equipe" :
        seul admin peut lire comptes
        seul admin peut supprimer comptes

page "accueil" :
    titre "Connexion"

page "equipe" reservee a admin sinon vers "accueil" :
    titre "L'équipe"
    variable membres = []
    quand la page se charge :
        envoyer requete vers "equipe" dans membres
    formulaire "invitation" :
        champ email "Adresse" avec obligatoire
        bouton "Inviter"
    quand le formulaire "invitation" est soumis :
        essayer :
            inviter champ "Adresse" comme admin
            afficher reussite "Invitation envoyée"
            envoyer requete vers "equipe" dans membres
        si erreur :
            afficher erreur "{raison}"
    pour chaque m dans membres :
        ligne :
            texte "{m.email} ({m.role}, {m.statut})"
            bouton "Retirer"
            quand l'utilisateur clique sur "Retirer" :
                supprimer m de "equipe"
                envoyer requete vers "equipe" dans membres

page "oublie" :
    titre "Mot de passe oublié"
    formulaire "demande" :
        champ email "Email" avec obligatoire
        bouton "Recevoir un lien"
    quand le formulaire "demande" est soumis :
        demander un lien de mot de passe pour champ "Email"
        afficher reussite "Si ce compte existe, un lien vient de partir."

page "bienvenue" :
    titre "Choisis ton mot de passe"
    formulaire "choix" :
        champ mot de passe "Mot de passe" avec obligatoire
        bouton "Enregistrer"
    quand le formulaire "choix" est soumis :
        essayer :
            choisir le mot de passe avec champ "Mot de passe"
            rediriger vers "accueil"
        si erreur :
            afficher erreur "{raison}"
```

- `inviter … comme admin` crée un administrateur ; sans `comme`, c'est un simple
  compte connecté. Seul un admin peut inviter, et le serveur le vérifie.
- Le lien ne sert qu'une fois. Il vaut 7 jours pour une invitation, une heure pour
  un mot de passe oublié. Le serveur garde seulement son empreinte.
- `demander un lien…` répond pareil que l'adresse ait un compte ou non, et une même
  adresse ne reçoit qu'un lien toutes les dix minutes. Inviter une adresse qui a
  déjà un compte ne change rien à ce compte.
- `comptes` est une donnée déjà prête, avec `email`, `role` (`admin` ou `membre`) et
  `statut` (`invite` ou `actif`). Seul un admin peut la lire ou en supprimer une
  fiche. Supprimer annule une invitation ou retire un membre : il n'a plus de
  mot de passe, plus de lien, et sa session est coupée. On ne peut pas se retirer
  soi-même. Une nouvelle invitation peut le faire revenir.

Les e-mails partent par SMTP, vers le serveur d'envoi de ton choix. Il faut, dans
l'environnement du serveur ou son coffre de clés, `HUMALIS_EMAILS_HOTE`,
`HUMALIS_EMAILS_PORT` et `HUMALIS_EMAILS_EXPEDITEUR`, avec `HUMALIS_EMAILS_UTILISATEUR`
et `HUMALIS_EMAILS_MOT_DE_PASSE` si le serveur d'envoi en demande. Le port 465 est
chiffré dès la connexion ; sur un autre port, STARTTLS est exigé, sauf vers ta propre
machine. Le mot de passe du `.env` ne part que vers l'hôte et le port du `.env` : si un admin change
l'hôte ou le port dans le coffre, il y redonne aussi le mot de passe, sinon rien ne part. Il faut aussi, dans l'environnement, `HUMALIS_ADRESSE_SITE`
(`https://ma-boutique.com`) pour écrire les liens. Sans eux, `inviter` affiche une erreur qui le dit. Cible web et
bureau ; l'application mobile affiche un message qui renvoie vers le site, et le
site statique refuse ces phrases.

### Un serveur partagé : le lien vers une adresse

Quand plusieurs applications incluent le même serveur, la page du lien n'a pas à
exister dans chacune : `invitations vers` et `mot de passe oublie vers` acceptent
aussi une adresse complète, celle du site qui accueille les comptes.

```humalis
serveur "comptes" :
    emails
    invitations vers "https://compte.exemple.fr/bienvenue"
    mot de passe oublie vers "https://compte.exemple.fr/nouveau-mot-de-passe"
    route "equipe" :
        seul admin peut lire comptes

page "accueil" :
    titre "Accueil"
```

- Le lien envoyé est cette adresse suivie du jeton (`#jeton=…`), comme pour une
  page ; `HUMALIS_ADRESSE_SITE` ne lui sert pas.
- L'adresse commence par `https://` : le jeton ne voyage jamais en clair. Elle
  s'écrit sans `#` (le jeton s'y ajoute) et sans identifiants (`nom:secret@`).
- La page qui reçoit le lien lit le jeton et appelle `choisir le mot de passe`,
  comme la page `bienvenue` plus haut.
- `inscription libre … vers` reste une page de l'application.

### Laisser chacun créer son compte

Une boutique publique laisse un client créer son compte lui-même. Dans le serveur,
`inscription libre comme client vers "confirmation"` ouvre l'inscription : chaque
compte créé reçoit le rôle `client`, et le lien de confirmation ouvre la page
`confirmation`.

```humalis
serveur "boutique" :
    roles client
    emails
    compte :
        nom : texte
    inscription libre comme client vers "confirmation"

page "inscription" :
    titre "Créer un compte"
    formulaire "compte" :
        champ "Nom" avec obligatoire
        champ email "Email" avec obligatoire
        champ mot de passe "Mot de passe" avec obligatoire
        bouton "Créer mon compte"
    quand le formulaire "compte" est soumis :
        essayer :
            creer mon compte avec champ "Email" et champ "Mot de passe" avec nom = champ "Nom"
            afficher "Un lien de confirmation vous a été envoyé."
        si erreur :
            afficher erreur "{raison}"

page "confirmation" :
    titre "Confirmation"
    quand la page se charge :
        essayer :
            confirmer mon adresse
            afficher "Votre adresse est confirmée : vous pouvez vous connecter."
        si erreur :
            afficher erreur "{raison}"
```

- `creer mon compte avec … et …` donne l'adresse, puis le mot de passe.
  `avec nom = champ "Nom"` remplit les champs déclarés dans `compte :`, et aucun autre.
- La personne reçoit un lien par e-mail. Tant qu'elle ne l'a pas ouvert, son compte
  ne se connecte pas. Sur la page du lien, `confirmer mon adresse` lit le jeton dans
  l'adresse et ouvre le compte ; elle se connecte ensuite avec son mot de passe.
- Le lien vaut 24 heures et ne sert qu'une fois. Le serveur garde seulement son
  empreinte. Une inscription jamais confirmée est effacée au bout de sept jours.
- La réponse est la même que l'adresse soit nouvelle ou ait déjà un compte :
  personne ne devine qui est inscrit. Une adresse déjà inscrite reçoit un e-mail qui
  le dit, et son compte ne change pas.
- Si la même adresse est inscrite une seconde fois avec un autre mot de passe avant
  d'être confirmée, le serveur ne sait pas qui a choisi lequel : à la confirmation,
  aucun mot de passe n'est gardé. Avec `mot de passe oublie vers "…"`, la personne reçoit
  aussitôt le lien pour choisir le sien ; sans, le lien est refusé et elle s'inscrit de nouveau.
- Le mot de passe doit être solide : au moins 8 caractères, avec une majuscule, une
  minuscule, un chiffre et un signe. Une même adresse IP crée dix comptes par heure
  au plus ; une même adresse e-mail reçoit un lien toutes les dix minutes au plus.
- Le rôle vient toujours de la phrase, jamais de la page, et `admin` est refusé. La
  personne n'entre dans aucun groupe.
- Avec `connexion google` ou `connexion apple`, une adresse inconnue que Google ou
  Apple confirme crée aussi un compte de ce rôle, déjà confirmé.

Il faut les mêmes réglages que pour les invitations : le serveur d'envoi
(`HUMALIS_EMAILS_HOTE`, `HUMALIS_EMAILS_PORT`, `HUMALIS_EMAILS_EXPEDITEUR`) et
`HUMALIS_ADRESSE_SITE`. Dans `humalis lancer`, l'e-mail est
gardé dans la boîte du panneau, avec son lien. Sur Apple et Android, le lien ouvre
l'application quand elle a `liens profonds "…" et domaine "…"` ; sur Windows, il
s'ouvre dans le navigateur.

### Envoyer un e-mail depuis le serveur

Sous une route, `quand … est cree :` fait partir des e-mails quand une fiche vient
d'être enregistrée.

```humalis
serveur "boutique" :
    emails
    donnee message :
        nom : texte
        texte : texte
    route "messages" :
        tout le monde peut creer message
        seul admin peut lire message
        seul admin peut supprimer message
        quand message est cree :
            envoyer email aux admins avec sujet "Nouveau message de {message.nom}" et texte "{message.texte}"
```

Le destinataire s'écrit `aux admins`, avec une adresse (`a "contact@exemple.com"`) ou
avec un champ de la fiche (`a commande.email`). Le texte montre les champs de la
fiche créée. Un envoi raté ne fait pas échouer la création. Humalis prévient si
tout le monde peut créer la fiche et choisir ainsi l'adresse d'arrivée : ton
domaine servirait à envoyer du spam. Le serveur envoie au plus 100 e-mails par
heure ; `HUMALIS_EMAILS_PAR_HEURE` change cette limite.

### Une page de profil : mot de passe et photo

Une personne connectée change son mot de passe avec
`changer le mot de passe avec … et …` : d'abord le mot de passe actuel, puis le
nouveau. Le serveur vérifie l'actuel et refuse un nouveau trop faible (au moins
8 caractères, avec une majuscule, une minuscule, un chiffre et un signe). La
session reste ouverte.

Un champ `image` dans une donnée du serveur garde une photo choisie dans la
page (`fichier … accepte images`). La page la réduit (480 px de côté, en JPEG)
avant de l'envoyer ; le serveur vérifie que c'est bien une image. Elle
s'affiche ensuite comme une adresse : `image p.photo`.

```humalis
serveur "club" :
    donnee profil :
        nom : texte
        photo : image
    route "profils" :
        tout le monde peut lire profil
        seul admin peut creer profil
        seul admin peut modifier profil

page "profil" :
    titre "Mon profil"
    variable photo = rien
    variable nom = "Camille"
    fichier "Choisir une photo" dans photo accepte images avec maximum 5 Mo
    bouton "Enregistrer la photo"
    quand l'utilisateur clique sur "Enregistrer la photo" :
        envoyer requete vers "profils" avec nom et photo
    formulaire "secret" :
        champ mot de passe "Mot de passe actuel" avec obligatoire
        champ mot de passe "Nouveau mot de passe" avec obligatoire
        bouton "Changer le mot de passe"
    quand le formulaire "secret" est soumis :
        essayer :
            changer le mot de passe avec champ "Mot de passe actuel" et champ "Nouveau mot de passe"
            afficher reussite "Mot de passe changé"
        si erreur :
            afficher erreur "{raison}"
```

Les deux existent pour le web, le bureau et le mobile. Sur le téléphone, la
photo vient de la galerie, avec la même réduction ; une image transparente y
perd sa transparence (le JPEG n'en a pas).

### Télécharger une liste en CSV

Dans un événement, `telecharger commandes en csv` enregistre la liste dans un
fichier `commandes.csv`, lisible par Excel en français. Sur Mac et sur Windows, la
personne choisit où l'enregistrer ; sur un téléphone, le texte passe par la feuille
de partage.

### Télécharger le bon d'une fiche

`telecharger bon de commande de c` télécharge le PDF d'une fiche du serveur,
sans ouvrir de page. Cela marche pour toute donnée lue sur une route :
`telecharger bon de reservation de r`, par exemple.

```humalis
serveur "Maison Awa" :
    donnee commande :
        nom : texte
        articles : liste de texte
        total : nombre
        jour : date
    route "commandes" :
        tout le monde peut creer commande
        seul admin peut lire commande
        seul admin peut modifier commande

page "connexion" a l'adresse "/connexion" :
    titre "Connexion"

page "commandes" a l'adresse "/" reservee a admin sinon vers "connexion" :
    titre "Commandes"
    variable commandes = []
    quand la page se charge :
        envoyer requete vers "commandes" dans commandes
    pour chaque c dans commandes :
        texte c.nom
        bouton "Bon de commande" avec icone "document" et nom "bon"
        quand l'utilisateur clique sur "bon" :
            essayer :
                telecharger bon de commande de c
            si erreur :
                afficher erreur "Bon non téléchargé : {raison}"
```

Le serveur ajoute alors `GET /api/commandes/:id/bon`, seulement si une page s'en
sert, avec les mêmes droits que la lecture de la route. Le document porte le nom
du serveur (écrit tel quel : donnez-lui le nom de la boutique), le titre « Bon de
commande » et tous les champs en clair, sauf ceux de type `image`. Une fiche qui
n'existe plus répond 404, et la raison arrive à `si erreur`.

Cible web et bureau. Sur le téléphone, un message dit que ce n'est pas encore
disponible ; le site statique refuse la phrase. Le serveur à compiler est celui
du fichier qui contient cette page : c'est elle qui demande la route.

### Une carte de fidélité

Dans le serveur, `fidelite par telephone de commande :` calcule une carte à
tampons à partir des fiches, sans rien stocker. Ses deux lignes sont obligatoires :

```humalis
serveur "Maison Awa" :
    donnee commande :
        nom : texte
        telephone : texte
        statut : texte
    route "commandes" :
        tout le monde peut creer commande
        seul admin peut lire commande
        seul admin peut modifier commande
    fidelite par telephone de commande :
        1 tampon par commande livree
        apres 5 tampons, recompense "Un maillot offert"

page "connexion" a l'adresse "/connexion" :
    titre "Connexion"

page "commandes" a l'adresse "/" reservee a admin sinon vers "connexion" :
    titre "Commandes"
    variable commandes = []
    variable carte = rien
    quand la page se charge :
        envoyer requete vers "commandes" dans commandes
    pour chaque c dans commandes :
        texte c.nom
        bouton "Fidélité" avec icone "recompense" et nom "fidelite"
        quand l'utilisateur clique sur "fidelite" :
            envoyer requete vers "fidelite" avec id c.telephone dans carte
    si carte n'est pas rien :
        texte "{carte.tampons} sur {carte.objectif} tampons"
        si carte.recompenses est superieur a 0 :
            texte "Récompense gagnée : {carte.recompense}"
```

`1 tampon par commande livree` compte les fiches dont le champ `statut` vaut
exactement `livree`. La réponse a les champs `tampons`, `objectif`, `restant`,
`recompenses` et `recompense`, connus de la compilation. Les espaces, les tirets
et le « + » du numéro sont ignorés : « +33 6 12 » et « 33612 » comptent ensemble.

**Seul un admin peut lire une carte** (`GET /api/fidelite/…`), car la valeur est un
numéro de téléphone, et personne ne peut y écrire. Aucune durée ne s'applique : un
tampon ne se perd pas. Les récompenses données ne sont pas enregistrées :
`recompenses` compte celles qui ont été gagnées depuis le début, et `tampons`
repart de zéro à chaque récompense gagnée.

### Discuter, appeler, se réunir

Trois lignes dans le serveur, et l'application a ses discussions, ses appels
vidéo et ses réunions. Chaque message, chaque appel et chaque salle passe par le
serveur, qui vérifie les droits à chaque lecture et à chaque envoi.

```humalis
serveur "agence" :
    roles client, agent et collegue
    donnee contact :
        compte : texte
        nom : texte
    route "contacts" :
        connecte peut lire contact
        seul admin peut modifier contact
    discussion "support" entre client et agent
    discussion "equipe" entre collegue
    salle "conseil" pour collegue, client et agent animee par agent

page "accueil" :
    variable contacts = []
    titre "Agence"
    si utilisateur est connecte :
        badge non lus de "support"
    quand la page se charge :
        envoyer requete vers "contacts" dans contacts
    pour chaque contact dans contacts :
        texte contact.nom
        si contact.compte est en ligne :
            badge "En ligne"
        bouton "Appeler"
        quand l'utilisateur clique sur "Appeler" :
            appeler en video contact.compte
    quand un message arrive dans "support" :
        afficher message.texte

page "support" :
    titre "Support"
    discussion "support"

page "conseil" :
    titre "Conseil"
    reunion "conseil"
    si main est levee :
        texte "Main levée"
    pour chaque p dans participants de reunion "conseil" :
        texte "Présent : {p.nom}"
        bouton "Couper"
        quand l'utilisateur clique sur "Couper" :
            couper micro de p
        bouton "Exclure"
        quand l'utilisateur clique sur "Exclure" :
            exclure p
```

**Les discussions.** `discussion "support" entre client et agent` crée une
conversation entre une cliente et l'équipe des agents ; `entre collegue` met tous
les collègues dans la même conversation. Dans une page, `discussion "support"`
montre la conversation : les messages arrivent sans recharger, « Lu » s'affiche
quand l'autre a lu, « écrit… » pendant qu'il écrit, et une pièce jointe (10 Mo au
plus) part avec le message. Son lien est signé et se télécharge, il ne s'ouvre
jamais dans la page. `sans pieces jointes` retire le choix de fichier.
`ouvrir discussion "support" avec commande.client` ouvre la conversation d'une
personne précise (pour un agent).

**Les appels.** `appeler en video contact.compte` (ou `en audio`) fait sonner
l'autre personne sur toutes ses pages ouvertes : « Appel de … », avec
`decrocher` et `refuser appel`. Sans réponse, l'appel s'arrête au bout de
45 secondes. `raccrocher` termine l'appel des deux côtés. `quand un appel arrive :`
remplace la sonnerie par la tienne.

**Les réunions.** `reunion "conseil"` montre les images des participants et la
barre : micro, caméra, partage d'écran, main levée, quitter. Les personnes qui
animent (`animee par agent`) peuvent `couper micro de p` et `exclure p`. La liste
`participants de reunion "conseil"` se met à jour seule, même pour quelqu'un qui
n'est pas entré ; une personne dont la connexion tombe en disparaît.

**Par boutique.** `discussion "support" entre client et vendeur par boutique` donne à chaque boutique ses propres conversations : un vendeur ne voit que les clients de sa boutique, et un compte sans boutique n'en ouvre aucune. De même, `salle "classe" pour eleve et professeur par classe` donne une salle par classe. Le groupe est celui d'une donnée (`donnee commande par boutique`), porté par chaque compte.

| Phrase | Ce qu'elle fait |
|---|---|
| `discussion "…" entre client et agent` | (serveur) une conversation par cliente, avec l'équipe |
| `salle "…" pour membre animee par direction` | (serveur) une salle de réunion et ses animateurs |
| `… par boutique` | (serveur) des conversations, ou une salle, par boutique |
| `discussion "…"`, `… sans pieces jointes` | la conversation dans la page |
| `ouvrir discussion "…" avec personne` | la conversation d'une personne précise |
| `quand un message arrive dans "…" :` | `message.texte`, `message.auteur_nom` |
| `non lus de "…"` | le nombre de messages non lus |
| `si contact est en ligne :` | la présence, avec un identifiant ou une fiche |
| `appeler en video …`, `appeler en audio …` | un appel à une personne |
| `quand un appel arrive :`, `decrocher`, `refuser appel`, `raccrocher` | répondre et finir |
| `reunion "…"`, `rejoindre reunion "…"`, `quitter reunion` | entrer, sortir |
| `couper micro`, `activer micro`, `couper camera`, `activer camera` | le micro et la caméra |
| `partager ecran`, `arreter partage`, `lever la main`, `baisser la main` | l'écran et la main |
| `si micro est coupe`, `si camera est coupee`, `si main est levee` | l'état de la barre |
| `pour chaque p dans participants de reunion "…"` | `p.nom`, `p.micro`, `p.camera`, `p.main` |
| `couper micro de p`, `exclure p` | (animateurs) la modération |

**Le son et l'image passent par ton serveur de réunions** : le logiciel libre LiveKit,
que tu héberges. Le serveur Humalis lit son adresse et ses clés dans l'environnement,
jamais dans le code :

```
HUMALIS_REUNIONS_ADRESSE=wss://reunions.exemple.fr
HUMALIS_REUNIONS_CLE=…
HUMALIS_REUNIONS_SECRET=…
```

Sans ces trois variables, les discussions marchent et rejoindre une réunion répond
que le service n'est pas réglé. Pour essayer chez toi :
`livekit-server --dev` donne `ws://localhost:7880`, `devkey` et `secret`.

**Sur chaque cible.** Le web (moteur Humalis), le bureau, Apple (iPhone, iPad,
Mac), Android et Windows (x64 et ARM64) ont tout : discussions, appels, réunions
et partage d'écran. Sur Windows, le partage montre l'écran principal en entier ;
sur iPhone, il montre l'application. Les pages statiques refusent ces phrases à la
compilation, avec la cible à prendre.

---

## 23. Utiliser une API qui existe déjà

Un bloc `source` décrit une API écrite ailleurs (en Node, PHP, Python…). Les
pages s'en servent comme d'un serveur Humalis, avec les mêmes vérifications.

```humalis
source "boutique" :
    adresse "https://api.exemple.fr"
    enveloppe "data"
    erreur dans "message"
    donnee produit :
        id : texte
        name : texte
        price : nombre
    route "api/products" :
        lire une liste de produit dans "products"
        lire un produit dans "product"

page "catalogue" :
    variable produits = []
    titre "Nouveautés"
    quand la page se charge :
        envoyer requete vers "api/products" de la source "boutique" dans produits
    si produits est en erreur :
        texte erreur de produits
        bouton "Réessayer"
        quand l'utilisateur clique sur "Réessayer" :
            recharger produits
    pour chaque p dans produits :
        lien p.name vers "produit" avec id p.id

page "produit" avec parametre id :
    variable produit = rien
    quand la page se charge :
        envoyer requete vers "api/products" de la source "boutique" avec id dans produit
    si produit est en chargement :
        texte "Chargement du produit…"
    si produit est introuvable :
        texte "Ce produit n'existe pas."
        lien "Retour au catalogue" vers "catalogue"
    si produit est en erreur :
        texte erreur de produit
    si produit n'est pas rien :
        titre produit.name
        texte "{produit.price en euros}"
```

- Une page déjà vue se rouvre tout de suite : les lectures de `quand la page se charge` montrent leur dernière réponse, sans
  repasser par `est en chargement`, puis la nouvelle la remplace. Ces réponses restent dans la mémoire de l'onglet ; un envoi
  vers la source et la fin de la session les effacent. (Web et bureau.)
- `est en chargement`, `est en erreur` et `est introuvable` suivent l'état d'une requête vers une
  source ; `recharger produits` la relance.
- `est introuvable` : l'API répond 404, la fiche n'existe pas. Ce n'est pas une erreur : `est en erreur` reste faux,
  et `est en chargement` aussi. Sans ce cas, la page attendrait sans fin un produit qui n'existe pas.
- Une page qui parle de l'état d'une variable montre l'erreur elle-même : Humalis n'ajoute pas son message.
- `adresse API` : l'adresse vient d'une constante du haut du fichier (`constante API =
  "https://api.exemple.fr"`). Avant de publier, il n'y a que cette ligne à changer.
- `enveloppe "data"` : la réponse de l'API range ses données sous `data`.
- `erreur dans "message"` : où l'API écrit ses messages d'erreur. Celui d'un refus (4xx) ou d'un service en
  pause (503) s'affiche tel quel, et `raison` le donne ; une autre panne (500, 502, 504) garde le
  message général, car son texte n'est pas écrit pour la personne.
- Un 401 fait relire la session une fois. Toujours ouverte, le message de l'API s'affiche (« Le mot de
  passe actuel est incorrect. ») ; finie, la personne lit « Connectez-vous pour continuer. »
- `session astratra` : l'API utilise la connexion des packs Astratra. Ses réponses sont alors
  attendues sous `data`, et ses erreurs dans `message`, comme celles des packs. Si l'API répond
  sans enveloppe, écris `enveloppe ""`.
- La session dure **tant que la personne s'en sert**. Sur le web et le bureau, un clic, une touche ou un défilement la
  renouvelle ; une heure sans un geste, et la page revient à la connexion. Une page qui se relit toute seule ne compte
  pas : un onglet oublié se ferme aussi. L'API allume ce renouvellement avec `sessionRenewal` dans `@astratra/saas-kit`,
  et borne la durée totale (douze heures par défaut). Sur iPhone, iPad, Mac et Android, l'application renouvelle déjà sa session.
- Une réponse que la page ne sait pas lire est une erreur, pas une liste vide : l'enveloppe
  annoncée n'y est pas, ou ce n'est pas du JSON (une page HTML, un son, une image). La
  variable garde sa valeur, `est en erreur` devient vrai, et le message dit ce qui manque.
  Une requête sans `dans` ne lit pas la réponse.
- Une route peut `lire`, `creer`, `modifier` (`par remplacement` pour un PUT) et
  `supprimer`. Un jeton secret ne s'écrit jamais dans le fichier : Humalis le
  refuse.
- Un champ s'écrit exactement comme l'API le nomme : `creeLe`, `product_id`, `URL`. Il se lit
  (`ligne.creeLe`) et repart (`avec creeLe = …`) avec ce nom.
- L'API a choisi un nom que Humalis réserve (`le`, `serveur`), ou qui ne te parle pas ? Donne
  le tien : `horodatage : texte depuis "le"`. Tes pages lisent `mesure.horodatage` et écrivent
  `avec horodatage = …` ; l'API garde `le`, même au fond d'une fiche. Dans une source, un champ
  de l'API porte le même nom partout.
- Un champ `date` se compare comme une date : `si ligne.vu_le est inferieur a maintenant`, `lignes dont vu_le est
  superieur a hier` (avec `calcul hier = aujourd'hui moins 1 jour`). L'heure et le fuseau comptent : 10 h à Londres
  vient après 10 h 30 à Paris. Une date absente n'est ni avant ni après. Le même champ sert avec
  `heure de ligne.vu_le` et `{ligne.vu_le depuis}`.
- Un champ dont l'API choisit les clés (des étiquettes, des traductions) est un `dictionnaire`
  (`etiquettes : dictionnaire`). Il se lit comme un autre : `valeur de "ville" dans
  ligne.etiquettes`, `cles de ligne.etiquettes`. Ses clés ne changent jamais.
- Une donnée d'une source sert de type à une fonction : `fonction resume avec travail (mission)
  rend texte :`, ou `(liste de missions)`.
- Une route peut être un seul objet (`route "sante" :` avec `lire un bilan`) : la requête le lit
  sans identifiant, dans une variable qui vaut `rien` au départ.
- Une réponse contient une liste et ce qui l'accompagne (un curseur, un total) ? Écris les deux :
  `lire un lot` et `lire une liste de signal dans "lignes"`. Une variable qui vaut `rien` au départ reçoit
  le lot entier (`lot_lu.suivant`, `lot_lu.lignes`) ; une variable qui vaut `[]`, seulement la liste.
- Une requête sans champ, vers une route qui dit seulement `creer`, est un envoi (une
  déconnexion, une demande de code). Si la route sait aussi lire, la requête lit.
- Une source marche sur le web, le bureau, Apple, Android et Windows. Un site statique
  la refuse.

### Une valeur dans l'adresse

Beaucoup d'API rangent leurs routes par équipe, par client, par projet. La route nomme
la valeur avec deux-points, et la requête la donne entre accolades, comme dans un
texte :

```humalis
source "suivi" :
    adresse "https://api.exemple.org"
    donnee probleme :
        id : texte
        titre : texte
    route "equipes/:equipe/problemes" :
        lire une liste de probleme dans "problemes"
        creer probleme
        supprimer probleme

page "accueil" :
    titre "Équipes"
    lien "Équipe bleue" vers "equipe" avec equipe "bleue"

page "equipe" avec parametre equipe :
    variable problemes = []
    titre "Problèmes de l'équipe"
    quand la page se charge :
        envoyer requete vers "equipes/{equipe}/problemes" de la source "suivi" dans problemes
    champ "Titre" avec obligatoire
    bouton "Ajouter"
    quand l'utilisateur clique sur "Ajouter" :
        envoyer requete vers "equipes/{equipe}/problemes" de la source "suivi" avec titre = champ "Titre"
        recharger problemes
    pour chaque p dans problemes :
        texte p.titre
        bouton "Retirer"
        quand l'utilisateur clique sur "Retirer" :
            supprimer p de "equipes/{equipe}/problemes" de la source "suivi"
            recharger problemes
```

- Humalis relie l'adresse à sa route : il refuse une route qui n'existe pas, une action
  qu'elle ne permet pas, et connaît les champs de la réponse.
- Une adresse peut avoir plusieurs valeurs. Si la dernière désigne un élément
  (`equipes/{equipe}/problemes/{numero}` pour la route `equipes/:equipe/problemes/:id`),
  la réponse est cet élément.
- `supprimer … de` et `modifier … dans` visent toujours l'objet. Sur une route qui lit une liste, ils
  ajoutent son identifiant à la fin : la donnée a donc un champ `id`. Pour un objet seul, ou une
  adresse qui finit déjà par une valeur, rien n'est ajouté (voir plus bas).
- Une API peut demander une confirmation avant de supprimer : le nom tapé, un mot de passe.
  Écris-la comme pour `modifier`, avec un ou plusieurs champs : `supprimer p de "projets" de la
  source "suivi" avec confirmation = champ "Nom du projet"`.
- Chaque valeur part en un seul morceau : « a/b » ne peut pas ajouter une partie à
  l'adresse. Si la valeur est vide, `rien`, `.` ou `..`, rien n'est envoyé et l'erreur
  le dit.
- Les accolades servent aussi dans une adresse complète, après l'hôte :
  `"https://api.exemple.org/villes/{ville}"`. Vers une route du serveur du même fichier,
  écris plutôt `avec id`.

### Tout supprimer

Une route peut vider une liste d'un coup. Dis-le dans la source, puis dans la page :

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

- `supprimer tout` se place toujours sous `confirmer` : la personne répond avant.
- L'élément se supprime par sa propre route (`souvenirs/:id`). `supprimer s de "souvenirs"` ne
  vide donc jamais la liste.
- Une API qui demande une confirmation la reçoit : `supprimer tout dans "souvenirs" de la source
  "atelier" avec confirmation = champ "Tape OUI"`.
- Cela vaut pour une API existante. Avec le serveur du fichier, supprime les fiches une par une.

### Modifier ou supprimer un seul objet

Un profil, les droits d'un projet, le secret d'un compte : l'adresse désigne un objet précis, pas
une liste. Écris-la comme la route la nomme.

```humalis
source "suivi" :
    adresse "https://api.exemple.org"
    donnee projet :
        id : texte
        nom : texte
        droits : texte
    donnee reglage :
        type : texte
        actif : booleen
    donnee profil :
        id : texte
        prenom : texte
    route "profil" :
        lire un profil
        modifier profil
    route "projets" :
        lire une liste de projet
    route "projets/:id/droits" :
        modifier projet
    route "projets/:id/secret" :
        supprimer projet
    route "reglages" :
        lire une liste de reglage
    route "reglages/:type" :
        modifier reglage par remplacement

page "accueil" :
    variable moi = rien
    variable projets = []
    variable reglages = []
    titre "Mon compte"
    quand la page se charge :
        envoyer requete vers "profil" de la source "suivi" dans moi
        envoyer requete vers "projets" de la source "suivi" dans projets
        envoyer requete vers "reglages" de la source "suivi" dans reglages
    champ "Prénom"
    bouton "Enregistrer"
    quand l'utilisateur clique sur "Enregistrer" :
        si moi n'est pas rien :
            modifier moi dans "profil" de la source "suivi" avec prenom = champ "Prénom"
    pour chaque p dans projets :
        texte p.nom
        bouton "Lecture seule"
        quand l'utilisateur clique sur "Lecture seule" :
            modifier p dans "projets/:id/droits" de la source "suivi" avec droits = "lecture"
        bouton "Effacer le secret"
        quand l'utilisateur clique sur "Effacer le secret" :
            confirmer "Effacer le secret de {p.nom} ?" :
                supprimer p de "projets/:id/secret" de la source "suivi"
    pour chaque r dans reglages :
        bouton "Couper {r.type}"
        quand l'utilisateur clique sur "Couper {r.type}" :
            modifier r dans "reglages/{r.type}" de la source "suivi" avec actif = faux
```

| Ce qui est écrit | Ce qui part |
|---|---|
| `modifier p dans "projets"` (la route lit une liste) | `PATCH /projets/7` |
| `modifier p dans "projets/:id/droits"` | `PATCH /projets/7/droits` |
| `supprimer p de "projets/:id/secret"` | `DELETE /projets/7/secret` |
| `modifier moi dans "profil"` (la route dit `lire un profil`) | `PATCH /profil` |
| `modifier r dans "reglages/{r.type}"` | `PUT /reglages/incident` |

- Dans l'adresse, `:id` prend l'identifiant de l'objet modifié ou supprimé.
- Une route qui ne sait que `modifier` ou `supprimer`, sans lecture, est aussi un seul objet. Si une page
  la lit `avec id`, elle porte plusieurs éléments, et l'identifiant s'ajoute.
- Une route qui sait aussi `creer`, sans lecture, et dont la donnée n'a pas de champ `id`, est un
  interrupteur : `creer` l'allume, `supprimer` l'éteint, sur l'adresse elle-même. Rien de l'objet ne
  part : `supprimer` accepte n'importe quel objet.
- Si deux routes conviennent, Humalis le dit avec la ligne, et ce qu'il faut écrire.

### Face ID et les actions sensibles d'une API existante

Avec `session astratra`, les pages se connectent à l'API comme à un serveur Humalis. Les clés
d'accès (Face ID, Touch ID, Windows Hello) sont celles des packs :

```humalis
source "suivi" :
    adresse "https://api.exemple.org"
    session astratra
    donnee probleme :
        id : texte
        titre : texte
    route "problemes" :
        lire une liste de probleme dans "problemes"
        supprimer probleme

page "accueil" :
    variable problemes = []
    titre "Problèmes"
    quand la page se charge :
        envoyer requete vers "problemes" de la source "suivi" dans problemes
    bouton "Ajouter une clé d'accès"
    quand l'utilisateur clique sur "Ajouter une clé d'accès" :
        ajouter cle d'acces
    pour chaque p dans problemes :
        texte p.titre
        bouton "Supprimer"
        quand l'utilisateur clique sur "Supprimer" :
            supprimer p de "problemes" de la source "suivi"
            envoyer requete vers "problemes" de la source "suivi" dans problemes
```

- `ajouter cle d'acces` appelle les routes du pack, `/auth/webauthn/register/options` et
  `/auth/webauthn/register/verify`. Si l'API demande une preuve pour ajouter une clé (une
  réponse 403), la personne signe avec une clé qu'elle a déjà, ou donne son mot de passe :
  l'API les lit dans `assertionHex` ou `password`. Les codes de secours s'affichent une fois.
- `se connecter par cle d'acces` demande des routes que les packs n'ont pas : celles d'un
  serveur Humalis, `/auth/cle-acces/connexion/options` et `/auth/cle-acces/connexion/verifier`.
  Sans elles, l'application le dit et propose le mot de passe.
- **Une action sensible.** L'API peut refuser une requête avec le statut 403 et
  `{ "code": "preuve_recente_requise" }`. L'application demande alors la clé d'accès, envoie la
  signature à `/auth/preuve-recente`, puis renvoie la requête, une seule fois. Plusieurs
  requêtes refusées ensemble ne font qu'une demande. Si la personne annule, rien n'est renvoyé
  et un message le dit. Il n'y a rien à écrire dans le programme.
- `/auth/preuve-recente` reçoit `{ "assertionHex": "…" }` : la réponse de la clé, en JSON puis en
  hexadécimal. Le défi vient de `/auth/webauthn/authenticate/options`. C'est l'API qui vérifie la
  signature et qui choisit combien de temps la preuve vaut.
- **La clé d'accès est perdue**, ou elle est née à une autre adresse : la personne écrit un de ses
  codes de secours. Sur le web, c'est un bouton de la même fenêtre ; ailleurs, la fenêtre du code
  s'ouvre quand aucune clé n'a signé. `/auth/preuve-secours` reçoit `{ "code": "…" }`. Si l'API
  l'accepte, la requête repart, ou la nouvelle clé se crée. C'est elle qui dit si un code vaut
  encore : un code ne sert qu'une fois. Une API répond 409 avec un `code` quand les clés du compte
  ne signent pas à son adresse.
- Sur iPhone, Mac, Android et dans l'application de bureau, le programme doit avoir `ajouter cle d'acces`
  ou `se connecter par cle d'acces` quelque part : c'est ce qui relie l'application au domaine de l'API.
  Sur Apple, compile avec `--equipe`. Sur Android, l'API doit accepter l'origine de l'application
  (`android:apk-key-hash:…`).
- Sur le web, ces fenêtres (clé d'accès, code à six chiffres, codes de secours) sont un
  `<dialog class="humalis-securite">` que le CSS du projet dessine : `.humalis-securite`,
  `.humalis-securite-entete`, `.humalis-securite-bouton` (et `.humalis-securite-principal`),
  `.humalis-securite-champ`, `.humalis-securite-alerte`, `.humalis-securite-codes`. Sans règle,
  elles suivent les couleurs du thème.

### Faire signer un défi par une clé d'accès

Certaines actions demandent que la personne signe, avec sa clé d'accès (Face ID, Touch ID,
Windows Hello, une clé physique), un défi que le serveur vient d'envoyer : redémarrer un
serveur, valider une livraison. `signer … avec cle d'acces dans …` fait signer ces options
WebAuthn et range la réponse dans une variable, qui repart telle quelle dans un envoi.

```humalis
source "atelier" :
    adresse "https://api.exemple.org"
    session astratra
    donnee ordre :
        action : texte
        options : dictionnaire
    route "actions/defi" :
        creer ordre
    route "actions/signer" :
        creer ordre

page "serveur" :
    variable defi = rien
    variable signature = rien
    titre "Serveur"
    bouton "Redémarrer"
    quand l'utilisateur clique sur "Redémarrer" :
        envoyer requete vers "actions/defi" de la source "atelier" avec action = "redemarrer" dans defi
        essayer :
            signer defi.options avec cle d'acces dans signature
            envoyer requete vers "actions/signer" de la source "atelier" avec reponse = signature
            afficher reussite "Redémarrage demandé"
        si erreur :
            afficher erreur "Rien n'est parti : {raison}"
```

- Le défi est l'objet d'options WebAuthn que le serveur envoie (`challenge`, `rpId`,
  `allowCredentials`, `userVerification`, `timeout`). La signature est la réponse WebAuthn,
  en base64url : `id`, `rawId`, `type`, et `response` avec `clientDataJSON`,
  `authenticatorData`, `signature` et `userHandle`.
- Une annulation ou un refus est une erreur : `essayer` la rattrape, avec sa raison ; sans
  `essayer`, un message le dit et la suite ne s'exécute pas.
- La phrase demande une session qui connaît les clés d'accès : une source `session astratra`,
  ou un serveur avec `connexion par cle d'acces`. Elle s'écrit dans un événement.
- Web, iPhone, iPad, Mac, Android et Windows. Le site statique la refuse.
- Un serveur dont le pare-feu lit mal le base64url (il y voit parfois `--`) reçoit la
  réponse en JSON puis en hexadécimal :

```humalis
source "atelier" :
    adresse "https://api.exemple.org"
    session astratra
    donnee ordre :
        action : texte
    route "actions/signer" :
        creer ordre

page "serveur" :
    variable defi = rien
    variable signature = rien
    titre "Serveur"
    bouton "Signer"
    quand l'utilisateur clique sur "Signer" :
        signer defi avec cle d'acces dans signature
        calcul reponse_hex = en hexadecimal de (en json de signature)
        envoyer requete vers "actions/signer" de la source "atelier" avec reponseHex = reponse_hex
```

### Télécharger la réponse d'une route

`telecharger "…" de la source "…" dans le fichier "…"` lit une route de la source
et enregistre sa réponse telle quelle dans un fichier : un export, un PDF, une
archive.

```humalis
source "atelier" :
    adresse "https://api.exemple.org"
    session astratra
    donnee export :
        nom : texte
    route "organisations/:organisation/export" :
        lire un export

page "reglages" :
    variable organisation = "o1"
    titre "Réglages"
    bouton "Exporter"
    quand l'utilisateur clique sur "Exporter" :
        essayer :
            telecharger "organisations/{organisation}/export" de la source "atelier" dans le fichier "export {organisation}.json"
            afficher reussite "Exporté"
        si erreur :
            afficher erreur "Export impossible : {raison}"
```

- La route doit dire `lire …` ; la requête part avec la session de la source, et
  une action sensible fait confirmer la personne (clé d'accès) puis repart une
  seule fois, comme les autres requêtes.
- Un refus ou une coupure va à `si erreur`, avec la raison ; aucun fichier n'est
  enregistré.
- Sur Mac et sur Windows, « Enregistrer sous » s'ouvre ; sur iPhone et iPad, la feuille de
  partage. Si la personne renonce, l'événement s'arrête là : rien n'annonce un fichier
  qui n'existe pas.
- Le nom proposé est nettoyé : ni dossier, ni caractère interdit (`/`, `\`, `:`,
  `*`, `?`, `"`, `<`, `>`, `|`), 150 caractères au plus, `telechargement` s'il ne
  reste rien.
- Un gros fichier ne passe pas par la mémoire de la page : le navigateur le garde
  sur le disque, les applications le recopient par morceaux.

### Répartir une source sur plusieurs blocs

Une même `source` peut être répartie sur plusieurs blocs (dans un même fichier ou
dans plusieurs fichiers réunis par `utiliser fichier`). Les réglages uniques
(`adresse`, `session`, `enveloppe`, `delai`, `essais`, `jeton`…) s'écrivent une
seule fois (ou deux fois à l'identique) ; deux valeurs différentes donnent une
erreur citant les deux lignes. Les `donnee` et les `route` s'additionnent :

```humalis
source "atelier" :
    adresse "https://api.exemple.org"
    session astratra
    donnee probleme :
        id : texte
    route "problemes" :
        lire une liste de probleme

source "atelier" :
    donnee machine :
        id : texte
    route "serveurs" :
        lire une liste de machine
```

### Parler en direct avec une IA

Une personne parle, l'IA répond à voix haute, et l'une peut couper la parole à l'autre. La route
de l'API se déclare dans sa source avec `parler en direct` ; un geste ouvre la conversation, et
une variable de la page la suit :

```humalis
source "api" :
    adresse "https://api.exemple.org"
    session astratra
    route "assistant/direct" :
        parler en direct

page "assistant" :
    variable appel = rien
    titre "Assistant"
    bouton "En direct"
    quand l'utilisateur clique sur "En direct" :
        parler en direct avec "assistant/direct" de la source "api" dans appel
    si appel n'est pas rien :
        si appel.etat est "ecoute" :
            texte "Je t'écoute."
        si appel.etat est "reflechit" :
            texte "Je cherche…"
        texte "{appel.duree} s"
        texte appel.entendu
        texte appel.dit
        si appel.etat est "parle" :
            bouton "Chut"
            quand l'utilisateur clique sur "Chut" :
                couper la parole
        si appel.fin est "micro refuse" :
            texte "Autorise le micro dans les réglages de l'appareil."
        si appel.fin est "quota" :
            texte "La limite du jour est atteinte."
    si micro est coupe :
        bouton "Rouvrir le micro"
        quand l'utilisateur clique sur "Rouvrir le micro" :
            activer micro
    sinon :
        bouton "Couper le micro"
        quand l'utilisateur clique sur "Couper le micro" :
            couper micro
    bouton "Raccrocher"
    quand l'utilisateur clique sur "Raccrocher" :
        raccrocher
```

| Phrase | Ce qu'elle donne |
|---|---|
| `appel.etat` | `"connexion"`, `"ecoute"`, `"reflechit"`, `"parle"` ou `"fini"` |
| `appel.entendu`, `appel.dit` | ce que la personne, puis l'IA, viennent de dire : au plus les 320 derniers caractères, coupés sur un mot |
| `appel.niveau` | la force de la voix qui parle, de 0 à 1 : de quoi animer un rond |
| `appel.duree` | le temps de l'appel, en secondes entières, depuis son ouverture : 0 avant, puis il s'arrête à la fin. Il continue quand la personne change de page |
| `appel.fin` | pourquoi c'est fini : `"raccroche"`, `"silence"`, `"limite"`, `"quota"`, `"micro refuse"`, `"indisponible"` ou `"reseau"` |
| `couper la parole` | l'IA se tait, la conversation continue |
| `raccrocher`, `couper micro`, `activer micro`, `si micro est coupe` | les mêmes que pour un appel entre personnes |

- `avec conversation = c.id` ajoute une valeur à l'ouverture, pour reprendre une conversation :
  `parler en direct avec "assistant/direct" de la source "api" dans appel avec conversation = c.id`.
- Le micro est demandé à ce moment, jamais avant. Une seule conversation est ouverte à la fois, et
  quitter la page la termine. Pour qu'elle continue, écris `partout` (plus bas).
- La connexion de la personne (`session astratra`) ou un `jeton public` part avec la connexion,
  jamais dans l'adresse.
- L'API parle le protocole de `@astratra/live` ; elle choisit la voix et le modèle.
- C'est pareil sur le web, le bureau, iPhone, iPad, Mac, Android et Windows. L'écho du haut-parleur
  est retiré par le navigateur ou le système ; là où il ne sait pas le faire, le micro attend que
  l'IA ait fini, et `couper la parole` reste là pour l'interrompre.

**Continuer l'appel sur les autres pages, et écrire pendant l'appel.** Avec `partout`, quitter la page ne raccroche plus :
la personne se promène dans l'application, passe à une autre, et la conversation continue.

```humalis
source "api" :
    adresse "https://api.exemple.org"
    session astratra
    route "assistant/direct" :
        parler en direct

variable appel = rien avec partagee

activite en direct "appel" :
    titre "Assistant"
    texte "Appel en cours"

page "assistant" :
    titre "Assistant"
    bouton "En direct"
    quand l'utilisateur clique sur "En direct" :
        parler en direct partout avec "assistant/direct" de la source "api" dans appel
    lien "Commandes" vers "commandes"

page "commandes" :
    titre "Commandes"
    si appel n'est pas rien :
        si appel.etat n'est pas "fini" :
            champ "Message"
            bouton "Envoyer"
            quand l'utilisateur clique sur "Envoyer" :
                ecrire champ "Message" pendant l'appel
                vider champ "Message"
            bouton "Raccrocher"
            quand l'utilisateur clique sur "Raccrocher" :
                raccrocher
```

| Phrase | Ce qu'elle donne |
|---|---|
| `parler en direct partout avec … dans appel` | la conversation suit la personne ; `appel` est une variable du haut du fichier, `avec partagee` |
| `ecrire champ "Message" pendant l'appel` | envoie un texte (2 000 caractères au plus) comme s'il était dit : l'IA répond à voix haute. Avant l'ouverture ou après la fin, rien ne part |

- `raccrocher`, `couper micro`, `activer micro`, `couper la parole` et `si micro est coupe` marchent alors sur toutes les pages.
- La conversation finit quand la personne raccroche ou se déconnecte, quand l'API la termine (silence, limite, quota), et sur
  le web quand elle ferme ou recharge le site.
- **Hors de l'application.** Sur iPhone et iPad, le son continue en arrière-plan. Une `activite en direct` qui porte le nom de la
  variable (`"appel"`) s'affiche toute seule sur l'écran verrouillé et dans l'îlot dynamique, et disparaît avec l'appel. Sur Android, une notification « Appel en cours » reste
  affichée, avec un bouton pour raccrocher : le système l'exige pour laisser le micro ouvert. Fermer l'application raccroche.

### Lire une réponse peu à peu

Une API d'IA écrit souvent sa réponse au fil de l'eau : une fiche JSON par ligne (NDJSON), ou des événements
(`text/event-stream`). Dites-le dans la route avec `et rend une suite de …`, puis lisez chaque fiche avec
`et recevoir chaque … :` :

```humalis
source "assistant" :
    adresse "https://api.exemple.org"
    session astratra
    donnee question :
        message : texte
    donnee evenement :
        type : texte
        text : texte
    route "discuter" :
        creer question et rend une suite de evenement

page "conversation" :
    variable reponse = ""
    titre "Assistant"
    champ "Message"
    bouton "Envoyer"
    bouton "Arrêter"
    texte reponse avec mise en forme
    quand l'utilisateur clique sur "Envoyer" :
        changer reponse par ""
        essayer :
            envoyer requete vers "discuter" de la source "assistant" avec message = champ "Message" et recevoir chaque evenement :
                si evenement.type est "text" :
                    changer reponse par "{reponse}{evenement.text}"
                si evenement.type est "error" :
                    refuser evenement.text
        si erreur :
            afficher erreur "{raison}"
    quand l'utilisateur clique sur "Arrêter" :
        arreter la reponse
```

- Le bloc se joue à chaque fiche, dans l'ordre. La suite de l'événement attend la fin de la réponse.
- `arreter la reponse` ferme la connexion sans erreur, et ce qui est arrivé reste à l'écran. Quitter la page ou se
  déconnecter la ferme aussi.
- Une coupure, un refus ou `refuser …` dans le bloc passe à `si erreur`. Hors d'un `essayer`, un message s'affiche.
- Une ligne illisible est sautée. Deux minutes sans rien recevoir (ou le `delai` de la source, s'il est plus long), ou
  plus de 8 Mo, arrêtent la lecture avec une erreur.
- L'envoi ne repart jamais tout seul après une coupure.
- Si l'API envoie une dernière fiche (`type` à `"result"`, par exemple), servez-vous-en pour savoir que la réponse est
  complète : une connexion fermée trop tôt peut ressembler à une fin normale.
- Le nom des champs vient de la donnée ; l'`enveloppe` de la source ne s'applique pas à ces fiches.
- **Cibles** : le web, le bureau, Apple (iPhone, iPad, Mac), Android et Windows. Le site statique refuse la phrase, et une
  source à `jeton secret` aussi : sa passerelle attend toute la réponse.

### Recevoir un son, une image ou un fichier dans une variable

Quand une route renvoie des octets plutôt que du JSON, annoncez-le à la fin de
sa ligne avec `et rend un son`, `et rend une image` ou `et rend un fichier`. La
variable reçue garde les octets et leur type (`audio/wav`, `image/png`…) et
s'emploie directement avec `audio …`, `image …` ou `jouer le son …` :

```humalis
source "atelier" :
    adresse "https://api.exemple.org"
    donnee demande :
        texte : texte
    route "voix" :
        creer demande et rend un son

page "assistant" :
    variable reponse_voix = rien
    titre "Assistant"
    bouton "Écouter"
    quand l'utilisateur clique sur "Écouter" :
        envoyer requete vers "voix" de la source "atelier" avec texte = "Bonjour" dans reponse_voix
        jouer le son reponse_voix
    audio reponse_voix avec description "Réponse de l’assistant"
```

- `et rend une image` vérifie que la réponse est bien une image (JPEG, PNG, WebP
  ou GIF, reconnue à ses premiers octets) ; sinon, une erreur s'affiche.
- Si une route renvoie un contenu binaire dans une variable sans `rend un …`,
  une erreur claire propose d'ajouter `et rend un son`, `et rend une image` ou
  `et rend un fichier` sur la route.
- Sur le web, le navigateur l'enregistre ; sur iPhone, iPad, Mac et Android, la
  feuille de partage propose de l'enregistrer ou de l'ouvrir ; sur Windows, la
  personne choisit où l'enregistrer. Le site statique refuse la phrase.

### L'adresse d'une source dans une page

`adresse de la source "atelier"` est un texte : l'adresse de base de la source, telle
qu'elle est réglée pour la construction (sur le web, `VITE_HUMALIS_SOURCE_…` la remplace),
sinon celle écrite dans le fichier. Rien de secret : un jeton ne s'y trouve jamais. Utile
pour montrer une commande à copier :

```humalis
source "atelier" :
    adresse "https://api.exemple.org"

page "aide" :
    titre "Brancher un serveur"
    texte "curl -fsS {adresse de la source "atelier"}/collecteur/installer | sh"
```

Web, iPhone, iPad, Mac, Android et Windows ; le site statique refuse la phrase.

### La langue des réponses

Chaque requête vers une source ou vers le serveur du projet porte `Accept-Language` :
la langue affichée par l'application (celle choisie dans `langues`, sinon la langue
de base), jamais celle du téléphone ou du navigateur. Les messages d'erreur du serveur
arrivent donc dans la langue de l'écran. Une source qui écrit `entete "Accept-Language"
vaut "…"` garde le sien.

### Une API qui demande une clé secrète

Une clé secrète ne doit jamais arriver dans le navigateur. On écrit seulement le
nom de la variable d'environnement qui la porte :

```humalis
serveur "agenda" :
    donnee rappel :
        texte : texte
    route "rappels" :
        connecte peut lire rappel

source "meteo" :
    adresse "https://api.meteo.example"
    jeton secret depuis l'environnement "METEO_CLE" dans le parametre "key"
    donnee prevision :
        jour : texte
        temperature : nombre
    route "previsions" :
        tout le monde peut lire une liste de prevision dans "jours"

page "accueil" :
    variable previsions = []
    titre "Météo de la semaine"
    quand la page se charge :
        envoyer requete vers "previsions" de la source "meteo" dans previsions
    pour chaque p dans previsions :
        texte "{p.jour} : {p.temperature} °C"
```

Les pages passent alors par la passerelle du serveur Humalis
(`/api/passerelle/meteo`). Le serveur vérifie qui appelle, ajoute la clé, puis
appelle l'API.

- Configurez son adresse finale en HTTPS. Pour un essai sur la boucle locale,
  HTTP est accepté. La passerelle refuse les redirections.
- L'API doit renvoyer du JSON ou une réponse sans corps. La passerelle vérifie le
  JSON et le sert avec le type `application/json`, y compris depuis le cache.
- Le projet a besoin d'un bloc `serveur` : c'est lui qui fait l'appel.
- Chaque route de la source dit qui peut l'appeler : `tout le monde peut …`,
  `connecte peut …` ou `seul admin peut …`. Une action sans règle est refusée.
  `lire une liste de …` n'ouvre que la liste, `lire un …` un seul élément. Quand deux
  routes conviennent (`objets/:objet` et `objets/prives`), la plus précise décide.
- La clé voyage dans l'en-tête `Authorization` par défaut. `dans le parametre
  "key"` la met dans l'adresse ; `dans l'entete "X-Cle"` dans un autre en-tête.
- La valeur se met dans le fichier `.env` du serveur. Son nom est ajouté à
  `.env.exemple`.
- `en cache pendant 30 minutes`, dans la source : le serveur garde chaque réponse, par
  route et par paramètres, pour tout le monde. L'API n'est appelée qu'une fois pendant ce
  temps (une API limitée ou payante coûte moins). `cache 5 minutes`, lui, garde la réponse
  dans la page de chaque personne.

---

## 24. Les données d'un fichier

Un tableau CSV ou un fichier JSON peut servir de données, lues à la
compilation :

```humalis
utiliser donnees "produits" depuis "./produits.csv"

page "catalogue" :
    titre "Catalogue"
    pour chaque p dans produits :
        texte "{p.nom} : {p.prix en euros}"
```

avec, à côté, le fichier `produits.csv` :

```csv produits.csv
nom;prix
Livre;12
Stylo;2
```

Humalis connaît les colonnes : `p.prixx` serait refusé à la compilation. Ces
données se lisent seulement ; on ne peut pas les changer depuis une page.

### Un fichier texte

`utiliser texte` lit un fichier texte à la compilation, tel quel : sauts de
ligne, guillemets et accolades compris (les `{…}` n'y sont pas lus comme des
variables). Sa valeur est un texte qui se lit seulement.

```humalis
utiliser texte "conditions" depuis "./conditions.txt"

page "conditions" :
    titre "Conditions de vente"
    texte conditions
```

```text conditions.txt
Les commandes partent sous 48 heures.
Un article se retourne pendant trente jours.
```

Le fichier pèse 1 Mo au plus, à côté du fichier Humalis. Les pages le lisent ;
un programme lit ses fichiers avec `lire le fichier`.

### Analyser un tableau de données

Dans un programme, `lire tableau` ouvre un fichier de données (CSV, JSON ou Parquet) sans le charger
en entier : un tableau se lit comme une liste de fiches (`dont`, `trier … par`, `les 10 premiers de`,
`nombre de`, `somme de t.prix`, `pour chaque`), et le calcul ne se fait qu'au moment de lire le résultat.
Si [DuckDB](https://duckdb.org) est installé à côté du programme (`npm install @duckdb/node-api`), il fait
le travail, même sur des millions de lignes ; sinon, Humalis calcule lui-même, en mémoire, avec les mêmes
résultats (sauf Parquet, qui demande DuckDB).

```humalis
programme :
    variable ventes = lire tableau "ventes.csv"
    afficher nombre de ventes
    variable nord = ventes dont region est "Nord" et quantite est superieur a 1
    afficher trier nord par produit puis par prix decroissant
    variable lignes = ventes avec colonne total = quantite * prix
    afficher colonnes produit et total de lignes
    afficher moyenne de ventes.prix
    afficher nombre de manquants de ventes.remise
    ecrire lignes dans le fichier "lignes.csv"
```

```csv ventes.csv
jour;region;produit;quantite;prix;remise
2026-03-02;Nord;Bougie;2;12,5;0,1
2026-03-02;Sud;Écharpe;1;30;
2026-04-11;Nord;Abricot;3;4,2;0
```

- Le compilateur lit les colonnes du fichier et leur type (texte, nombre, nombre entier, booléen, date) :
  `ventes.regoin` est refusé, avec les colonnes du tableau. Avec « ; », `12,5` est un nombre (le tableur en
  français). `avec separateur ";"`, `et virgule decimale` et `sans entete` le précisent.
- Quand le fichier n'est pas là à la compilation, un type donne les colonnes :
  `variable ventes (tableau de vente) = lire tableau chemin`.
- `colonnes a et b de t` garde des colonnes, `t sans la colonne c` en retire, `t avec colonne x = …` en
  calcule, `t avec la colonne x a la place de y` en renomme ; `colonnes de t` donne leurs noms et leurs types.
- Une case vide est un manque : `t sans manquants` (ou `sans manquants de c`) retire les lignes qui en ont,
  `t en remplissant les manquants de c par 0` les remplace, et les calculs les ignorent.
- `ecrire t dans le fichier "…"` écrit un CSV (« ; » et virgule décimale), un JSON, un JSON par lignes
  (`.jsonl`) ou, avec DuckDB, un Parquet ; `afficher t` montre les 20 premières lignes.

Un résumé regroupe les lignes, comme le résumé du serveur. `compter t par c` compte les lignes de chaque
valeur, et `statistiques de t` résume chaque colonne de nombres :

```humalis
programme :
    variable ventes = lire tableau "ventes.csv"
    variable bilan = resume de ventes :
        calcul chiffre = somme de quantite * prix
        calcul combien = nombre de ventes
        calcul prix_median = mediane de prix
        regroupe par region et debut de mois de jour
    afficher bilan
    variable total = resume de ventes :
        calcul chiffre = somme de quantite * prix
    afficher total.chiffre
    afficher compter ventes par region
    afficher statistiques de ventes
    afficher tableau croise de ventes par region et produit avec somme de quantite
```

- Dans un résumé, `somme de`, `moyenne de`, `minimum de`, `maximum de`, `mediane de` et `ecart type de`
  (celui de la population) prennent tout le reste de la ligne : `somme de quantite * prix`. Pour mêler deux
  calculs, des parenthèses : `(somme de remise) / (nombre de ventes)`.
- Les groupes viennent dans l'ordre de leur première apparition ; une somme sans valeur vaut 0.
- On regroupe par une colonne, ou par une partie de date : `annee de`, `mois de`, `debut de mois de`,
  `debut de semaine de`, `debut d'annee de`.
- `tableau croise de t par a et b avec …` : une ligne par valeur de `a`, une colonne par valeur de `b`. Ses
  colonnes viennent des données : il se montre, s'écrit ou se trace.

Une colonne calculée peut lire les lignes voisines, dans l'ordre du tableau (après un tri) :

```humalis
programme :
    variable ventes = lire tableau "ventes.csv"
    variable suivi = (trier ventes par jour) avec colonne cumul = cumul de quantite et colonne rang = rang par prix decroissant
    afficher suivi avec colonne hausse = prix - precedent de prix et colonne tendance = moyenne glissante de prix sur 2 lignes
    afficher suivi avec colonne cumul_region = cumul de quantite dans chaque region
```

- `cumul de c` (la somme jusqu'à la ligne), `rang par c` (1 pour la plus petite valeur, ou la plus grande avec
  `decroissant` ; les égales ont le même rang), `precedent de c` et `suivant de c` (rien au bord),
  `moyenne glissante de c sur 7 lignes` (la ligne et les six d'avant, manques ignorés).
- `dans chaque region` recommence le calcul à chaque groupe.

Deux tableaux se joignent par une colonne commune :

```humalis
programme :
    variable ventes = lire tableau "ventes.csv"
    variable regions = lire tableau "regions.csv"
    afficher joindre ventes et regions par region
    afficher joindre ventes et regions par region en gardant toutes les lignes de ventes
```

```csv regions.csv
region;responsable
Nord;Équipe A
Est;Équipe B
```

- Sans précision, seules les lignes qui ont une correspondance restent ; `en gardant toutes les lignes de
  ventes` garde aussi les autres (leurs colonnes de `regions` sont vides), `en gardant toutes les lignes`
  garde celles des deux côtés.
- `en reliant ventes.region avec regions.code` relie deux colonnes de noms différents.
- Deux tableaux qui ont une autre colonne du même nom sont refusés : on renomme d'abord l'une d'elles.

Une colonne `decimal` garde chaque chiffre, comme partout dans Humalis : les montants d'un fichier se lisent en
décimaux exacts quand le type des lignes le dit (`prix : decimal`), et une colonne `DECIMAL` d'un Parquet (l'export
d'une base de données) l'est d'elle-même.

```humalis
type vente :
    region : texte
    quantite : nombre entier
    prix : decimal

programme :
    variable ventes (tableau de vente) = lire tableau "ventes.csv"
    variable lignes = ventes avec colonne total = (en decimal de quantite) * prix et colonne moitie = prix / 2
    variable bilan = resume de ventes :
        calcul chiffre = somme de prix
        calcul prix_moyen = moyenne de prix
        regroupe par region
    afficher bilan
    afficher somme de lignes.total
```

- `+`, `-`, `*`, `somme de`, `minimum de`, `maximum de`, `cumul de` et les comparaisons sont exacts ; `/`,
  `moyenne de` et `moyenne glissante de` suivent la règle des décimaux : le quotient exact, arrondi à 20 décimales.
- Un décimal ne se mélange pas à un nombre : `en decimal de quantite` convertit un nombre entier, `en nombre de prix`
  un décimal. `mediane de` et `ecart type de` calculent sur des nombres : on convertit d'abord.
- Un décimal s'écrit en texte dans un JSON (`"12.5"`), avec la virgule dans un CSV (`12,5`).
- Avec DuckDB, un décimal garde au plus 38 chiffres, dont 18 avant la virgule après une division.

Ce que les phrases ne disent pas encore s'écrit en SQL de DuckDB, sous `requete sql :` : les tableaux du programme
y sont visibles par leur nom, et `{seuil}` devient un paramètre, jamais collé dans le texte. Le compilateur ne lit
pas le SQL : un type donne les colonnes du résultat.

```humalis
type bilan :
    region : texte
    chiffre : nombre

programme :
    variable ventes = lire tableau "ventes.csv"
    variable seuil = 5
    variable gros (tableau de bilan) = requete sql :
        SELECT region, sum(quantite * prix) AS chiffre
        FROM ventes
        WHERE prix > {seuil}
        GROUP BY region
        ORDER BY chiffre DESC
    afficher gros
```

Une seule requête de lecture (`SELECT`, `WITH` ou `FROM`) : ni `INSTALL`, ni `ATTACH`, ni deux requêtes. Une
valeur entre apostrophes (`'{ville}'`) est refusée, puisqu'elle serait collée dans le texte. Le SQL demande DuckDB.

Les textes se trient dans l'ordre français, et un tri à égalité garde l'ordre d'avant. Les tableaux se lisent
dans un programme : `--cible programme` et `humalis lancer` (DuckDB s'il est installé, sinon le calcul en
mémoire ; `HUMALIS_DONNEES=repli` force ce dernier), et `--cible programme --natif`, lié à la bibliothèque C de
DuckDB (`make DUCKDB_C=/dossier/de/duckdb`) ; dans les pages web, de bureau, Apple, Android et Windows, et dans les
tâches et les actions du serveur (ci-dessous). Le site statique les refuse pour l'instant, avec leur ligne.
`HUMALIS_DONNEES_TRACE=1` montre chaque requête envoyée à DuckDB, et sa durée.

### Un tableau dans une page

Une page lit un tableau comme un programme, et le montre avec `tableau … par` : un vrai tableau, ses colonnes en
titres, 50 lignes à la fois, puis un bouton « Voir plus ». Un calcul de page qui lit un tableau se calcule à part,
sans bloquer la page : `est en chargement` est vrai le temps du calcul, `erreur de` dit ce qui a échoué, comme
pour une requête.

```humalis
type vente :
    region : texte
    quantite : nombre entier
    prix : decimal

page "analyse" :
    titre "Les ventes"
    calcul ventes (tableau de vente) = lire tableau "ventes.csv"
    calcul bilan = resume de ventes :
        calcul chiffre = somme de prix
        calcul combien = nombre de ventes
        regroupe par region
    si bilan est en chargement :
        texte "Calcul en cours…"
    si bilan est en erreur :
        texte erreur de bilan
    texte "Total : {somme de ventes.prix}"
    tableau bilan par 50
```

- `lire tableau "ventes.csv"` lit un fichier placé à côté du fichier Humalis : la compilation le recopie dans le
  site, la page le télécharge une fois. Un chemin qui sort du dossier est refusé.
- `lire tableau choisi` lit le fichier que la personne a choisi (`fichier "…" dans choisi`), sur son appareil :
  il n'est jamais envoyé. Ses colonnes viennent du type écrit : `calcul ventes (tableau de vente) = lire tableau
  choisi`. Tant que rien n'est choisi, le tableau n'a rien à montrer, sans erreur.
- Une requête SQL aussi : `calcul gros (tableau de bilan) = requete sql :`.
- Un graphique se dessine à partir d'un tableau comme d'une liste de fiches : `graphique en barres bilan avec
  etiquette region et valeur chiffre et description "…"`.
- Le calcul se fait dans la page, avec les mêmes résultats que le programme : par DuckDB-WASM quand le site héberge
  ses extensions (ci-dessous), sinon en mémoire (CSV, JSON, listes ; Parquet et `requete sql` demandent DuckDB).
- Avec `hors ligne` dans le bloc `site`, les données et DuckDB sont gardés sur l'appareil à la première visite :
  la page s'ouvre ensuite sans réseau.

**DuckDB-WASM, hébergé par le site.** La compilation l'ajoute au projet (`@duckdb/duckdb-wasm`) quand les pages
lisent des tableaux et qu'on lui donne ses trois extensions, `icu` (l'ordre français), `parquet` et `json`, dans le
dossier `HUMALIS_DUCKDB_EXTENSIONS` (les fichiers `icu.duckdb_extension.wasm`, `parquet.duckdb_extension.wasm` et
`json.duckdb_extension.wasm` de DuckDB-WASM v1.5.4, version `wasm_eh`). Le site les sert lui-même, sous
`humalis/duckdb/` : la page ne fait aucune requête hors du site, ni vers un CDN ni vers le dépôt d'extensions de
DuckDB, dont l'installation automatique est coupée. L'application de bureau reçoit les mêmes fichiers.

**Sur iPhone, iPad, Mac, Android et Windows**, les mêmes phrases donnent les mêmes résultats, calculés en mémoire
par l'application (en Swift, en Kotlin ou en C#), hors du fil de l'écran : la page reste fluide pendant le calcul. Un fichier
lu par une page est joint à l'application ; un fichier choisi est lu sur l'appareil. Parquet et `requete sql`
demandent DuckDB, qui n'est pas embarqué dans ces applications : la page le dit, avec la ligne.

### Un tableau dans le serveur

Une tâche planifiée ou une action du serveur lit un tableau comme un programme : pour importer un fichier dans les
données, ou calculer un bilan.

```humalis
serveur "boutique" :
    donnee vente :
        region : texte
        prix : nombre
    donnee bilan :
        total : nombre
        chers : nombre
    route "ventes" :
        tout le monde peut lire vente
        seul admin peut creer vente
    route "bilans" :
        tout le monde peut lire bilan
        seul admin peut creer bilan
        seul admin peut faire "importer" sur bilan avec seuil : nombre :
            calcul ventes = lire tableau "imports/ventes.csv"
            pour chaque l dans ventes dont prix est superieur a seuil :
                creer vente avec region = l.region et prix = l.prix
            changer bilan.total par somme de ventes.prix
            changer bilan.chers par nombre de (ventes dont prix est superieur a seuil)
    tous les jours a 4 h :
        calcul combien = nombre de (lire tableau "imports/ventes.csv")
        creer bilan avec total = combien et chers = 0
```

- Le chemin s'écrit tel quel, relatif au projet : jamais une valeur reçue, ni un chemin absolu, ni « .. ». La
  compilation recopie le fichier dans le dossier `donnees-tableaux/` du serveur produit, le seul où il lit ses
  tableaux (`HUMALIS_DOSSIER_TABLEAUX` le change) ; un fichier déposé là plus tard se lit de même.
- Le calcul ne bloque pas le serveur. DuckDB s'installe avec lui quand il le peut (dépendance facultative), fermé avant
  toute requête : ni extension, ni réseau, ni fichier hors du dossier, réglages verrouillés ; sa mémoire et ses fils
  se règlent par `HUMALIS_DUCKDB_MEMOIRE` et `HUMALIS_DUCKDB_FILS`. Sans lui, le calcul se fait en mémoire.
- Une valeur reçue par l'action (`seuil`) ou un champ de sa fiche (`bilan.seuil`) se lit dans le tableau ; un tableau
  nommé (`calcul ventes = …`) se relit par ceux qui le citent.
- `humalis lancer` ne calcule pas encore les tableaux du serveur : il le dit ; compilez avec `--cible serveur`.

---

## 25. Choisir et envoyer un fichier

```humalis
page "profil" :
    variable photo = rien
    titre "Ma photo de profil"
    fichier "Choisir une photo" dans photo accepte images avec maximum 5 Mo
    si photo est different de rien :
        image photo.apercu avec description "Aperçu de la photo choisie" et proportions 1 sur 1
        texte photo.nom
```

Sur Mac, iPad et Windows, un fichier se dépose aussi sur le bouton depuis une autre
application, avec les mêmes contrôles.

Le type et la taille sont vérifiés dans la page pour aider la personne ; le
serveur qui reçoit le fichier doit toujours revérifier. L'envoi passe par une
`source` : `envoyer fichier photo vers "…" de la source "…"`, avec une barre
de progression (`suivi dans envoi`). Le fichier part dans un formulaire, ou seul
avec `en corps brut`. La méthode suit la route de la source : `creer photo`
l'envoie en POST, `modifier photo` en PATCH, `modifier photo par remplacement` en
PUT. Une route qui dit à la fois `creer` et `modifier` est refusée : gardez-en une
seule.

Dans une messagerie, une image se colle aussi au clavier, dans le champ où l'on écrit :

```humalis
page "discussion" :
    variable piece = rien
    titre "Discussion"
    champ texte long "Message"
    quand l'utilisateur colle un fichier dans "Message" dans piece :
        afficher "{piece.nom} est joint."
    si piece est different de rien :
        texte piece.nom
```

La variable reçoit un fichier comme les autres : `piece.nom`, `piece.taille`, `piece.apercu`, `envoyer fichier piece`.
Plusieurs fichiers collés ensemble donnent un événement chacun. Un texte se colle comme d'habitude, même quand une image
l'accompagne (un tableur copie les deux). Le type et la taille ne sont pas limités ici : vérifie `piece.type` (`image`) et
`piece.taille`. Au téléphone et sur la tablette, l'image arrive par « Coller » du menu qui s'ouvre sur le champ, ou par celle que
le clavier propose ; sur l'ordinateur, par le raccourci, le menu ou le clic droit.

Une API veut le contenu dans du JSON ? `en base64 de piece` le donne en texte, et `octets de piece` en octets
(pour `empreinte de`, ou `texte de (octets de piece)` si c'est un fichier texte). `piece.mime` est son type exact
(`image/png`), quand `piece.type` n'est que sa famille (`image`).

```humalis
source "api" :
    adresse "https://api.exemple.fr"
    donnee piece_jointe :
        nom : texte
        contenu : texte
    route "pieces" :
        creer piece_jointe

page "message" :
    variable piece = rien
    titre "Joindre un fichier"
    fichier "Joindre" dans piece accepte images ou pdf avec maximum 5 Mo
    bouton "Envoyer"
    quand l'utilisateur clique sur "Envoyer" :
        si piece n'est pas rien :
            essayer :
                envoyer requete vers "pieces" de la source "api" avec nom = piece.nom et contenu = en base64 de piece
            si erreur :
                afficher erreur "{raison}"
```

Le fichier est lu juste avant l'action, 25 Mo au plus : au-delà, `envoyer fichier` reste le bon choix. Un fichier
absent ou illisible arrête l'événement comme un envoi refusé, ou passe à `si erreur`. Cela s'écrit dans une action
d'un événement, pas dans une condition ni dans ce que la page affiche.

`avec icone "photo"` montre une icône seule sur le bouton ; le libellé reste
lu par les lecteurs d'écran et s'affiche au survol.

`accepte` connaît `images`, `audio`, `videos`, `pdf` et `documents`. Pour
d'autres fichiers, écrivez leurs extensions entre guillemets, avec leur point :
le fichier se reconnaît alors à son nom, et `f.type` donne son extension
(`cbz`). On peut mêler les deux : `accepte images ou ".heic"`. Une extension
qui pourrait porter du script (`.svg`, `.html`, `.js`…) est refusée.

```humalis
page "import" :
    variable tomes = []
    titre "Importer des tomes"
    fichier "Choisir des tomes" dans tomes accepte ".cbz", ".cbr", ".pdf" avec plusieurs
    pour chaque t dans tomes :
        texte t.nom
```

### Ranger un fichier dans le serveur du projet

Un champ `fichier` dans une donnée du serveur garde un vrai fichier : un tome,
un PDF, une vidéo. Il dit ce qu'il accepte (comme le choix de fichier) et sa
taille maximale, obligatoire. Une donnée a un seul champ fichier.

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
    progression envoi avec maximum 100 et description "Envoi du tome"
    si tome est different de rien :
        texte "{tome.fichier.nom} est rangé ({tome.fichier.taille} octets)."
        lien "Télécharger" vers tome.fichier.adresse
    quand l'utilisateur clique sur "Envoyer" :
        envoyer fichier choisi vers "tomes" avec serie = "Frieren" et numero = 1 suivi dans envoi et fichier dans tome
```

- `envoyer fichier … vers "tomes"`, **sans** `de la source`, vise une route du
  serveur du projet. `avec champ = valeur et …` donne les autres champs de la
  fiche ; `suivi dans` reçoit la progression (0 à 100) ; `fichier dans` reçoit
  la fiche créée.
- Le serveur vérifie les droits de la route (`creer`), puis l'extension, puis la
  taille **en lisant** : au-delà du maximum, il coupe et ne garde rien. Le
  fichier est rangé sous un nom tiré au hasard, jamais celui envoyé.
- La page lit `t.fichier.nom`, `t.fichier.type`, `t.fichier.taille`,
  `t.fichier.pages` et `t.fichier.adresse`. L'adresse (`/api/tomes/<id>/fichier`) sert le fichier à
  qui peut lire la fiche : avec `par compte`, chacun n'ouvre que les siens. Une
  image ou un PDF s'affiche, un autre fichier se télécharge ; les gros fichiers
  se lisent par morceaux (`Range`).
- Supprimer la fiche efface son fichier. Le fichier d'une fiche ne se modifie
  pas : supprimez la fiche et envoyez-en une nouvelle. Une telle fiche ne se
  crée pas non plus par `envoyer requete`.
- Où vont les fichiers : le dossier `HUMALIS_STOCKAGE` du serveur
  (`donnees/fichiers` par défaut), ou un stockage compatible S3, comme
  Cloudflare R2 : `HUMALIS_STOCKAGE=s3://seau`, avec `HUMALIS_S3_POINT`,
  `HUMALIS_S3_CLE`, `HUMALIS_S3_SECRET` et `HUMALIS_S3_REGION`. La sauvegarde de
  la base ne copie pas les fichiers : sauvegardez le dossier, ou le seau, à part.
- `humalis lancer` garde les fichiers en mémoire (256 Mo au plus pour tous) ;
  ils disparaissent à l'arrêt. Le web, le moteur, le bureau et les applications
  Apple (iPhone, iPad, Mac) envoient le fichier, avec la session de la personne
  connectée ; les applications Android et Windows ne savent pas encore l'envoyer
  au serveur du projet : leur compilation le dit, avec la ligne.

### Lire les pages d'un tome

Quand le champ accepte `.cbz` ou `.epub`, le serveur lit l'index de l'archive
à la réception, sans la décompresser en entier, et sert chaque image à part :
de quoi faire un lecteur, page par page. Rien de nouveau à écrire dans le
serveur.

```humalis
serveur "medias" :
    donnee tome par compte :
        serie : texte
        numero : nombre
        fichier : fichier accepte ".cbz", ".epub" avec maximum 500 Mo
    route "tomes" :
        connecte peut lire tome
        connecte peut creer tome

page "tomes" :
    variable tomes = []
    titre "Mes tomes"
    pour chaque t dans tomes :
        si t.fichier.pages est supérieur à 0 :
            lien "{t.serie} {t.numero} ({t.fichier.pages} pages)" vers "lecteur" avec tome t.id
        sinon :
            texte "{t.serie} {t.numero} : pas de pages à lire"
    quand la page se charge :
        envoyer requete vers "tomes" dans tomes

page "lecteur" avec parametre tome :
    variable tomes = []
    variable numero = 1
    calcul ce_tome = premier de tomes dont id est égal à tome
    calcul total = ce_tome.fichier.pages
    titre "Lecteur"
    progression numero avec maximum total et description "Avancement"
    image "{ce_tome.fichier.adresse}/pages/{numero}" avec description "Page {numero}" et prioritaire
    bouton "Page précédente"
    bouton "Page suivante"
    quand la page se charge :
        envoyer requete vers "tomes" dans tomes
    quand l'utilisateur clique sur "Page précédente" :
        si numero est supérieur à 1 :
            changer numero par numero - 1
    quand l'utilisateur clique sur "Page suivante" :
        si numero est inférieur à total :
            changer numero par numero + 1
```

- `t.fichier.pages` est le nombre de pages : les images de l'archive (`.jpg`,
  `.jpeg`, `.png`, `.webp`, `.gif`, `.avif`), dans l'ordre naturel des noms
  (`2.jpg` avant `10.jpg`, dossier par dossier), sans `__MACOSX` ni fichiers
  cachés. Un EPUB suit son ordre de lecture quand il le donne.
- `{t.fichier.adresse}/pages/3` sert la page 3, avec les mêmes droits que la
  fiche (avec `par compte`, chacun ne lit que ses tomes). Elle est décompressée
  en lisant et gardée par le navigateur. Une page qui n'existe pas répond 404.
- Une archive abîmée, ou piégée (trop d'entrées, une page de plus de 50 Mo
  décompressée, une compression de plus de 200 pour 1, une méthode inconnue),
  est acceptée quand même : `pages` vaut 0 et le fichier reste téléchargeable.
  Un PDF, un CBR ou tout autre fichier n'a pas de pages (0).
- Un tome envoyé avant cette version n'a pas de pages : envoyez-le de nouveau.

---

## 26. Les graphiques

Chaque graphique a une description (pour les personnes qui ne le voient pas),
et un bouton « Voir les données » qui montre le tableau.

```humalis
page "chiffres" :
    variable ventes = [fiche avec mois "Janvier" et montant 1200 et achats 900, fiche avec mois "Février" et montant 1800 et achats 1100, fiche avec mois "Mars" et montant 1500 et achats 950]
    variable depenses = [fiche avec poste "Loyer" et total 500, fiche avec poste "Courses" et total 300, fiche avec poste "Transport" et total 50]
    variable visites = [120, 180, 150, 210, 260, 320, 90]
    titre "Nos chiffres"
    graphique en courbe ventes avec etiquette mois et valeur montant en euros et description "Les ventes montent de janvier à février, puis baissent un peu en mars."
    graphique en courbe douce et remplie ventes avec etiquette mois et valeur achats en euros et description "Les achats suivent les ventes, d'un peu plus bas."
    graphique en barres ventes avec etiquette mois et description "Les ventes dépassent les achats chaque mois." :
        serie "Ventes" valeur montant en euros avec couleur bleu
        serie "Achats" valeur achats en euros avec couleur orange
    graphique en camembert depenses avec etiquette poste et valeur total en euros et description "Le loyer pèse plus de la moitié des dépenses."
    graphique en barres visites avec etiquettes ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"] et couleur vert et proportions 2 sur 1 et description "Les visites montent jusqu'au samedi."
```

Les genres : `en courbe`, `en barres`, `en camembert`.

`en courbe douce et remplie` arrondit la ligne et pose dessous un fond de la même couleur, qui
s'efface jusqu'à zéro. La courbe passe par chaque valeur sans jamais la dépasser : elle ne montre ni un
sommet ni un creux que les données n'ont pas. Les deux mots vont ensemble, avant la liste.

On lit un graphique au doigt ou à la souris : toucher un point, une barre ou
une part montre son étiquette et sa valeur, et glisser le doigt fait suivre la
bulle. Au clavier, les flèches passent d'une valeur à l'autre. Avec beaucoup
de valeurs, le graphique défile au doigt et montre d'abord les dernières.

---

## 27. Les cartes

```humalis
page "nous_trouver" :
    variable boutiques = [fiche avec nom "Lyon" et latitude 45,764 et longitude 4,8357, fiche avec nom "Lille" et latitude 50,6292 et longitude 3,0573]
    titre "Nous trouver"
    carte "Notre boutique de Paris" avec latitude 48,8566 et longitude 2,3522 et zoom 15
    carte "Nos autres boutiques" :
        pour chaque b dans boutiques :
            marqueur b.nom avec latitude b.latitude et longitude b.longitude
```

Les tuiles viennent d'OpenStreetMap par défaut. Pour un site très fréquenté,
choisis un fournisseur de tuiles avec `tuiles "…"` et son `attribution "…"`.

---

## 28. Plusieurs langues

On écrit le code en français ; le **site** peut parler plusieurs langues. La
première langue du bloc est celle des textes écrits.

```humalis
langues :
    francais
    anglais

traductions anglais :
    "Voir le catalogue" : "See the catalogue"

page "accueil" :
    selecteur de langue
    variable panier = 3
    titre "Bienvenue" en anglais "Welcome"
    texte "{panier article} dans le panier" en anglais "{panier item} in the cart"
    bouton "Voir le catalogue"
    quand l'utilisateur clique sur "Voir le catalogue" :
        rediriger vers "catalogue"

page "catalogue" :
    titre "Le catalogue" en anglais "The catalogue"
    lien "Retour à l'accueil" en anglais "Back to home" vers "accueil"
```

- Les langues tiennent aussi sur une ligne, séparées par des virgules :
  `langues : francais, anglais` revient au même que le bloc.
- `en anglais "…"` donne la version d'un texte.
- `sans traduction` garde le même texte dans toutes les langues, pour un nom
  propre : `lien "GitHub" sans traduction vers "https://github.com"`. Le texte reste tel que tu
  l'écris, ponctuation comprise : `texte "return total(somme);" sans traduction`.
- `traductions anglais :` traduit une seule fois un texte répété.
- Un choix traduit donne sa valeur, celle qui part au serveur dans toutes les langues :
  `choix "Taille" parmi ["Petit" en anglais "Small" valeur "S", "Grand" en anglais "Large" valeur "L"]`.
- `selecteur de langue` affiche le choix de la langue ; `changer langue par
  anglais` et `si langue est anglais :` s'utilisent dans les événements.
- `changer langue par automatique` efface le choix de la personne : la langue de l'appareil revient
  aussitôt, sinon la première du bloc. `si langue est automatique :` dit si elle suit l'appareil ; `si langue
  est anglais` reste vrai quand l'appareil est en anglais. Avec une adresse par langue, le site va à
  l'adresse de la langue du navigateur.
- Le message de `copier` se traduit comme les autres textes :
  `copier code avec message "Copié" en anglais "Copied"`.
- Humalis signale à la compilation tout texte qui n'a pas sa traduction. Les
  messages de Humalis (champ obligatoire, chargement…) suivent la langue.

### Les langues disponibles

Six langues sont disponibles : `francais`, `anglais`, `espagnol`, `portugais`,
`swahili` et `lingala`. La version d'un texte s'écrit avec le nom de la langue :
`en espagnol "…"`, `en portugais "…"`.

```humalis
langues : francais, espagnol, portugais

page "accueil" :
    selecteur de langue
    titre "Bienvenue" en espagnol "Bienvenido" en portugais "Bem-vindo"
    bouton "Réserver" en espagnol "Reservar" en portugais "Reservar"
```

Dans chaque langue, les messages de Humalis sont traduits, et les nombres, les
dates, les montants et les pluriels suivent ses règles. `en date longue`, `en
lettres`, `avec majuscule` et `initiales de` aussi, et `{debut depuis}` : « il y a
5 minutes » devient « 5 minutes ago ». Un texte fait d'une seule valeur
(`texte "{debut depuis}"`) n'a rien à traduire : il suit la langue tout seul, dans
la page, un calcul ou une fonction (`rendre "{jour en date longue}"`). Un texte
envoyé au serveur ne change pas avec la langue. En
lingala, `en lettres` garde les chiffres.

### Une adresse par langue

`avec adresse par langue`, à la fin de la ligne des langues, donne à chaque
langue sa propre adresse. La première langue garde les adresses simples
(`/menu`) ; les autres ont leur préfixe (`/en/menu`).

```humalis
langues : francais, anglais avec adresse par langue

page "accueil" :
    titre "Bienvenue" en anglais "Welcome"
    lien "La carte" en anglais "The menu" vers "carte"

page "carte" :
    titre "La carte" en anglais "The menu"
```

Chaque page est alors écrite d'avance dans chaque langue, avec les liens qui
relient ses versions pour les moteurs de recherche. La page arrive déjà dans sa
langue, sans attendre un script. Cela marche sur le site web.

Seules les pages du site prennent ce préfixe : un lien vers un fichier (`vers "/presse.pdf"`) garde la même adresse dans
toutes les langues.

Ces liens entre versions demandent l'adresse complète du site : donnez-la à la
publication (`humalis compile … --adresse https://…`, ou `adresse "https://…"`
dans le bloc `site`). Sans elle, ils ne s'écrivent pas et la commande le dit.

Cette option s'écrit seulement sur la forme en une ligne : `langues : francais,
anglais avec adresse par langue`.

---

## 29. Publier un site

Le bloc `site :` en haut du fichier décrit le site pour les moteurs de
recherche et les réseaux sociaux. Le bloc `apercu :` règle une page.

```humalis
site :
    nom "Le Comptoir"
    description "Une cuisine de saison au cœur de la ville, ouverte du lundi au samedi."
    logo "./logo.svg"
    image "./partage.png"
    adresse "https://lecomptoir.fr"

page "accueil" :
    titre "Le Comptoir"

page "panier" :
    apercu :
        indexation non
    titre "Ton panier"

page "a_propos" :
    apercu :
        titre "Qui sommes-nous"
        description "L'histoire du Comptoir, une cuisine de saison née en 2020 au cœur de la ville."
    titre "À propos"
```

Avec une `adresse`, la cible web écrit le plan du site (`sitemap.xml`) et
`robots.txt`. Une page en `indexation non` n'y apparaît pas. `robots.txt` dit aussi
aux IA que le site peut apparaître dans leurs recherches et servir de source à leurs
réponses (`Content-Signal: search=yes, ai-input=yes`). Humalis prévient
quand un titre ou une description est trop long ou trop court pour les moteurs
de recherche.

### Version et contrôle avant publication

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

`version` donne la version affichée. Écris trois nombres séparés par des points,
entre guillemets. `numero` est un entier positif écrit en chiffres. Augmente-le
à chaque envoi, même si la version affichée reste identique.

Apple et Android utilisent les deux valeurs. Sur Android, les propriétés
`humalis.version` et `humalis.numero` de Gradle restent prioritaires. Windows
utilise la version dans le projet et comme valeur par défaut de l’installateur.
Le web et le bureau reprennent la version dans leurs métadonnées.

Lance cette commande avant publication.

```sh
humalis verifier-magasin course.humalis --cible apple
```

Tu peux choisir `apple`, `android`, `windows` ou `web`. La commande compile en
mémoire et vérifie le nom, les deux réglages, l’icône, le poids des médias, les
permissions et les options de débogage. Elle renvoie 0 si aucun point ne bloque
et 1 si un point doit être corrigé. Les avertissements de taille sont indicatifs.
Compare le numéro au dernier envoi avant de publier.

Prépare un logo PNG carré d’au moins 1024×1024 pour Apple ou 512×512 pour
Android. Sur Windows, le même PNG carré est réduit à 256×256 à la compilation (un
ICO qui contient une image de 256×256 est aussi accepté). Un seul logo de 1024×1024
sert donc toutes les cibles. Sur le web, indique un PNG carré d’au moins
512×512 ou un SVG carré.

Le poids réel d'une application n'existe qu'une fois construite, par Xcode, Gradle ou .NET. Pèse-la à ce
moment-là :

```sh
humalis peser build/Boutique.app
```

`peser` lit un `.app`, un `.ipa`, un `.apk`, un `.aab`, un `.exe`, un `.zip` ou le dossier d'un site. La
commande donne le poids par morceau (code, bibliothèques, extensions, images, polices, sons et vidéos) et
montre ce qui est à regarder : le débogage oublié dans une version publiée, un fichier présent deux fois,
une extension qui a reçu une copie du code de l'application, un code Android dont rien n'a été retiré.
Rien n'est envoyé.

Pour suivre le poids d'une version à l'autre, garde une référence avec ton projet :

```sh
humalis peser build/Boutique.app --accepter "première version publiée"
```

Elle se range dans `poids/macos.json` (ou `ios`, `android`, `windows`, `web`). Ensuite, `humalis peser` compare :
au-delà de 10 % et d'un million d'octets de plus, il avertit. Il ne compare que ce qui se compare : la même plateforme, le
même format, les mêmes processeurs et les mêmes extensions. Un fichier `poids.json` à côté règle les seuils, et
peut bloquer (la commande renvoie alors 1) :

```json
{
  "android": { "avertir": 10, "bloquer": 25, "maximum": "30 Mo" },
  "ios": { "avertir": 5 }
}
```

`--limite "80 Mo"` donne un maximum pour une fois, `--exiger` bloque aussi sur un avertissement, et
`--json rapport.json` écrit le rapport pour un autre outil. Une application plus légère n'est pas forcément
une application qui marche : ouvre-la et essaie-la.

Humalis dit lui-même quelques phrases : une session expirée, un champ oublié, un serveur qui ne
répond pas. Elles disent « vous ». `ton familier` les fait passer au « tu » :

```humalis
site :
    nom "Le Comptoir"
    ton familier

page "accueil" :
    titre "Bienvenue"
```

Cela vaut pour les pages, les applications, les messages du serveur et ses e-mails, en français,
en espagnol et en portugais. Tes propres textes ne changent jamais. Une API qui existe déjà garde
ses phrases. `ton poli` revient au « vous », comme sans la ligne.

`hors ligne`, une ligne du bloc `site :`, garde les pages du site sur l'appareil :

```humalis
site :
    nom "Le Comptoir"
    hors ligne

page "accueil" :
    titre "Bienvenue"
```

À la première visite, chaque page et ses fichiers sont gardés ; ensuite, le site
s'ouvre sans réseau, et le navigateur propose de l'installer comme une application.
Avec du réseau, la page vient toujours du site : elle reste à jour. Une page jamais
ouverte dit qu'il n'y a pas de réseau. Les données du serveur (`/api`, `/auth`) ne
sont jamais gardées. Chaque compilation qui change le site remplace ce qui était
gardé. Pour l'icône de l'application installée, donne aussi un `logo` (un PNG carré
de 512 pixels, ou un SVG). La couleur `marque` du bloc `theme` colore sa barre, et
`couleur fond` son écran d'ouverture.

Sur l'application de bureau (`--cible linux`), la même `adresse` sert aux mises à jour automatiques :
l'application installée cherche une nouvelle version dans le dossier
`mises-a-jour/` de cette adresse. `npm run paquet` y prépare tout (l'installateur
`.dmg` pour Mac, `.exe` pour Windows, et les fichiers `latest*.yml`) : tu déposes
ces fichiers dans ce dossier. Sur Mac, la mise à jour automatique demande une
application signée.

Une application sans site public donne l'adresse en haut du fichier :

```humalis
mises a jour depuis "https://telechargements.exemple.fr/boutique"

page "accueil" :
    titre "Boutique"
```

L'application installée cherche ses nouvelles versions à cette adresse au
lancement et les télécharge en arrière-plan. Sur Mac et sur Windows, elle propose
ensuite de les installer tout de suite, puis se rouvre ; « Plus tard » les installe à
la fermeture.
L'adresse est en `https`, sans mot de passe ; elle passe avant celle du bloc
`site`. Sans l'une ni l'autre, l'application ne se met pas à jour seule : elle
garde son moteur d'origine, et la commande le dit à la compilation.

#### Le logo du Mac : clair, sombre, verre

macOS montre les icônes en clair, en sombre, en verre ou teintées, selon le réglage de la personne. Un PNG n'a
qu'une version. `sur macos` donne au Mac un document d'Icon Composer (fourni avec Xcode), qui les a toutes :

```humalis
site :
    nom "Le Comptoir"
    logo "./logo.png"
    logo "./Comptoir.icon" sur macos

page "accueil" :
    titre "Bienvenue"
    texte "Une cuisine de saison au cœur de la ville, ouverte du lundi au samedi."
```

- Le premier `logo` reste celui du site, des téléphones et de Windows. Sans la deuxième ligne, le Mac le prend aussi.
- `Comptoir.icon` est un dossier, à côté du programme : son `icon.json` et ses images.
- L'application pour Mac doit se construire avec Xcode 26 ou plus récent (`--cible apple`).

#### Sur Mac et Windows, en natif

La même phrase met à jour les applications natives (`--cible apple` pour le Mac,
`--cible windows`). Une nouvelle version est du code qui s'exécute : elle doit être
signée par toi. Crée ta clé une seule fois :

```
humalis signer cles-application ~/cles-boutique
```

- `mises-a-jour.pub`, la clé publique, se copie à côté du fichier principal ;
- `mises-a-jour.cle`, la clé privée, reste chez toi, hors du projet, avec une copie en
  lieu sûr. Sans elle, les applications déjà installées ne pourront plus jamais se
  mettre à jour.

Sans clé publique, la compilation continue et le dit : l'application ne se met pas à
jour seule. Elle n'installe jamais une version sans signature, ni une version plus ancienne.

Pour publier une version, augmente `version` et `numero`, compile, puis, dans le projet produit :

```
HUMALIS_CLE_MISES_A_JOUR=~/cles-boutique/mises-a-jour.cle sh publier.sh maj     # Mac
.\publier.ps1 -Version 1.2.0 -MiseAJour                                          # Windows
```

Dépose le contenu de `mises-a-jour` à l'adresse du programme. Sur Windows, publie une fois
par processeur (`-Architecture arm64` pour les PC ARM).

**Arriver peu à peu.** `HUMALIS_PROGRESSIF=7` (Mac) ou `-Progressif 7` (Windows) étale
l'arrivée sur sept jours : un groupe de plus chaque jour. Si un problème apparaît, remets en
ligne la liste d'avant, gardée dans `liste-precedente` : les autres ne la reçoivent pas.
`HUMALIS_URGENTE=oui` ou `-Urgente` fait l'inverse : une correction grave part chez tout le monde.

À savoir : hors du Mac App Store, une application pour d'autres Mac que les tiens demande un
certificat « Developer ID » et la notarisation. Sur Windows, l'installateur demande l'accord de
la personne.

#### Par le Microsoft Store

Le Microsoft Store signe l'application lui-même : aucun certificat à acheter, et aucun
avertissement au premier lancement. Il fait aussi les mises à jour.

1. Dans « site : », écris `nom`, `version "1.0.0"` et `logo "./logo.png"` (un PNG carré d'au moins
   256×256). Le magasin refuse une version qui commence par 0.
2. Dans ton compte du Microsoft Store (Partner Center), réserve le même nom, puis cherche l'identité
   de l'application (« Product identity ») : trois valeurs à recopier à la lettre près.
3. Fais le paquet. La commande marche sur Windows, Mac et Linux, avec le SDK .NET 10 :

```sh
humalis compile boutique.humalis --cible windows --sortie boutique-windows
humalis paquet-magasin boutique-windows --nom 12345Exemple.Boutique --editeur "CN=0A1B2C3D-0000-1111-2222-333344445555" --editeur-affiche "Mon entreprise" --architecture x64,arm64
```

4. Dépose les fichiers `.msix` de `boutique-windows/publication` dans Partner Center. Ils ne sont pas
   signés : c'est normal, le magasin le fait après son contrôle.

Le magasin demande pourquoi l'application a l'autorisation `runFullTrust` : c'est un programme de
bureau (WPF), qui en a besoin pour s'ouvrir.

Le même projet donne le paquet du magasin et l'installateur `.msi`. Installée par le magasin,
l'application se comporte un peu autrement :

- `mises a jour depuis` ne cherche rien : le magasin s'en charge ;
- `en arriere plan` tourne tous les quarts d'heure, tant que l'application est ouverte ;
- `lancer au demarrage de l'ordinateur` commence après une première ouverture par la personne ; avant
  Windows 10 2004, `avec discret` ouvre quand même la fenêtre ;
- un fichier qui n'a qu'un `menu clic droit` propose aussi l'application dans « Ouvrir avec », et
  l'ouvrir ainsi lance la commande du menu ;
- `quand on partage vers l'application` ne reçoit encore rien ;
- il n'y a rien à retirer avec `--desinstaller` : Windows enlève tout avec l'application.

#### Sur Android et iPhone

Le téléphone ne s'installe que par son magasin. Sur Android, Google Play peut faire le travail
pendant que la personne se sert de l'application :

```humalis
mises a jour par le magasin

page "accueil" :
    titre "Boutique"
```

Google Play demande l'accord de la personne, télécharge en arrière-plan, et la nouvelle version
s'installe à la fermeture ou à l'ouverture suivante, jamais au milieu d'une saisie. Après un refus,
la même version n'est proposée de nouveau qu'au bout de sept jours. Publiée avec la priorité 4 ou 5
(`inAppUpdatePriority`, dans l'API de Google Play), une correction urgente prend tout l'écran.

Sur iPhone et iPad, l'App Store met à jour lui-même : la phrase n'y change rien. L'arrivée
progressive se règle dans les deux magasins, au moment de publier. Les deux phrases peuvent
vivre ensemble : `depuis` pour les ordinateurs, `par le magasin` pour Android.

La ligne `erreurs pendant 5 secondes` du bloc `site :` règle combien de temps
restent les erreurs du site, celles que tu écris sans durée et celles que
Humalis affiche de lui-même. Elle va de 1 à 60 secondes ; sans elle, c'est 8
secondes. Sous 4 secondes, beaucoup de personnes n'ont pas le temps de lire : le choix
est le tien. Un `pendant` écrit sur un message garde la priorité,
et un message avec un bouton garde le temps de cliquer (6 secondes, 12 pour
« Réessayer »).

---

## 30. Les composants et les projets en plusieurs fichiers

### Un composant Humalis

Un composant est un morceau de page réutilisable. Son nom commence par une
majuscule.

```humalis
composant "Fiche" :
    parametre nom
    parametre prix
    texte nom
    texte "{prix} €"

page "boutique" :
    titre "Boutique"
    Fiche avec nom "Livre" et prix 12
    Fiche avec nom "Stylo" et prix 2
```

Ce qu'il reçoit s'écrit comme dans la page : un nombre à la française (« 1 440 »), un champ `date` comme une date. Une
liste garde ses champs : `points dont memoire n'est pas rien`.

### Un module JavaScript

Pour utiliser une bibliothèque JavaScript (Three.js pour la 3D, GSAP…), écris un
module. Il reçoit l'élément où dessiner et ses propriétés, et rend une fonction
qui nettoie quand on quitte la page (web et application de bureau) :

```humalis
utiliser module "Scene3D" depuis "./modules/Scene3D"

page "accueil" :
    Scene3D avec couleur "#c1e928"
```

```js
export default function Scene3D(element, proprietes) {
  // dessine dans « element »
  return () => {
    // nettoie
  };
}
```

Le module est chargé à part, et ses paquets sont ajoutés au projet. Quand une
propriété change, il est relancé. S'il sait se mettre à jour lui-même, il rend
`{ mettreAJour(proprietes) { … }, detruire() { … } }`.

Le module peut importer ses propres fichiers (`import './mon-badge.js'`) : du code (`.js`,
`.mjs`, `.ts`), du style (`.css`) ou des données (`.json`), à côté de lui ou dans ses sous-dossiers.
Ils sont recopiés avec lui. Un fichier hors de son dossier, ou une image, est refusé à la compilation.

La version d'un paquet se fixe dans un `package.json` à côté du module (ou plus haut, jusqu'au
dossier du fichier Humalis) : `{ "dependencies": { "cobe": "0.6.3" } }`. Sans version écrite, npm
prendrait la dernière, qui peut ne plus marcher : la commande le dit.

### Une bibliothèque JavaScript

Pour appeler une bibliothèque JavaScript qui calcule sans dessiner (transformer
du Markdown, lire un format de fichier, un moteur de règles), déclarez ses
fonctions avec `utiliser bibliotheque … depuis web`, comme une bibliothèque C :

```humalis
utiliser bibliotheque "marque" depuis web "marked" :
    fonction en_html avec texte (texte) rend texte depuis "parse"

page "notes" :
    variable rendu = ""
    titre "Notes"
    champ code "Note"
    bouton "Aperçu"
    vue document rendu avec description "Aperçu de la note"
    quand l'utilisateur clique sur "Aperçu" :
        essayer :
            changer rendu par en_html(champ "Note")
        si erreur :
            afficher erreur "Aperçu impossible : {raison}"
```

- L'adresse, après `depuis web` : `"/outils/x.js"` (un fichier que le site sert :
  déposez-le dans `public/` du projet produit), `"./outils/x.js"` (un fichier à
  côté du programme, recopié dans le site) ou un nom de paquet (`"marked"`,
  ajouté au projet ; sa version se fixe dans un `package.json` à côté du fichier
  Humalis). Jamais l'adresse d'un autre site.
- La bibliothèque est chargée au premier appel, une seule fois ; une adresse du
  site n'est jamais regroupée avec les pages. Un chargement raté se retente au
  prochain appel.
- Types : `texte`, `nombre` (`nombre entier`), `booleen`, `liste de …`, les
  `type` déclarés, et `ou rien`. Une fiche part avec les noms de ses champs. Ce
  que la fonction rend est vérifié à l'arrivée ; un écart, une bibliothèque
  injoignable ou une exception arrivent dans `si erreur :`, avec `raison`.
- L'appel attend : il s'écrit dans un événement ou une fonction, et son résultat
  se garde dans une variable.
- Web, site statique (adresse du site seulement) et bureau. Apple, Android,
  Windows, le serveur, le programme et la machine (`humalis lancer`) la refusent
  avec la ligne.
- Le compilateur s'appelle ainsi dans un navigateur : `dist/navigateur.js`
  exporte `compilerEnDocument(source)`, qui rend `{ document, messages }` (le
  site produit en un seul document, et les messages avec leur ligne).

### Une vue native écrite à la main

Quand Humalis ne sait pas encore dessiner quelque chose, écris ce morceau dans la
langue de la plateforme : Swift pour iPhone, iPad et Mac, Kotlin pour Android, C# pour
Windows. Pas de
navigateur embarqué : chaque application reste native. Une seule ligne donne
la vue de chaque plateforme :

```humalis
utiliser composant "Carte" sur apple "./natif/Carte.swift" et sur android "./natif/Carte.kt" et sur windows "./natif/Carte.cs"

page "accueil" :
    Carte avec titre "Café" et prix 3.5
```

Sur Apple, une vue SwiftUI qui porte le nom du composant :

```swift
import SwiftUI

struct Carte: View {
    let titre: String
    let prix: Double
    var body: some View { Text("\(titre) : \(prix) €").font(.title) }
}
```

Sur Windows, une classe WPF du même nom (un `UserControl`, ou tout autre élément) :

```csharp
using System.Windows.Controls;

namespace MesVues;

public class Carte : UserControl
{
    public Carte(string titre, double prix, bool promo = false)
    {
        Content = new TextBlock { Text = $"{titre} : {prix:0.00} €", FontSize = 22 };
    }
}
```

Les propriétés de la page passent par leur nom : `titre` va dans le paramètre `titre`.
Un texte est un `String` (`string` en C#), un nombre un `Double` (`double`, ou `int`),
vrai ou faux un `Bool` (`bool`). Un paramètre C# avec une valeur par défaut peut être
omis dans la page. Sur Windows, la vue est recréée quand une valeur qu'elle reçoit
change. Une propriété inconnue, ou un paramètre oublié, est dit à la compilation.

Sur Android, une fonction `@Composable` du même nom, dans un fichier `.kt` que Humalis
place dans le paquet de l'application (sans ligne `package` à écrire) :

```kotlin
@Composable
fun Carte(titre: String, prix: Double, promo: Boolean = false) {
    Column { Text(titre, style = MaterialTheme.typography.titleLarge); Text("%.2f €".format(prix)) }
}
```

Une plateforme sans sa vue s'arrête avec la ligne à ajouter : ici, le site n'a pas de
« Carte ». Pour le site, écris le composant en Humalis
(`composant "Carte" :`), ou un module JavaScript : `utiliser module "Carte" depuis
"./modules/Carte.js"`, suivi des mêmes `sur …`.

Une vue qui ouvre le micro, la caméra, la position ou la reconnaissance de la voix le dit, avec
sa raison. Le système la montre à la personne avant d'accepter :

```text
utiliser composant "Dictee" sur apple "./natif/Dictee.swift" et sur android "./natif/Dictee.kt" avec microphone "Pour écrire ce que tu dis." et parole "Pour lire ta voix."
```

- Les quatre accès : `microphone`, `camera`, `position` et `parole`.
- Sur Apple, Humalis écrit la raison et ajoute le droit que demande le Mac. Sans eux, le système
  ferme l'application au premier essai.
- Sur Android, il ajoute la permission. C'est la vue qui la demande à la personne.
- Sur Windows, une application de bureau n'a rien à déclarer.

Les bibliothèques de ces vues s'ajoutent en haut du fichier : `paquet swift "https://…"
version "1.2"` pour Apple (voir plus haut), `paquet windows "Humanizer.Core" version
"2.14.1"` pour Windows (NuGet), `paquet android "io.coil-kt:coil-compose" version "2.7.0"`
pour Android (Gradle).

### Les formes propres aux applications

Au-delà des pages, une application vit ailleurs sur l'appareil : un widget sur l'écran
d'accueil, une activité sur l'écran de verrouillage, une tuile dans les réglages rapides,
un clavier, une commande pour Siri… Chacune s'écrit en haut du fichier, en une phrase.
Ce qui s'affiche s'écrit comme une page ; ce qui agit, comme un événement.

```humalis
variable solde = 120 avec partagee

widget "solde" avec taille petite vers "compte" :
    titre "Solde"
    texte "{solde} €"
    actualiser toutes les 30 minutes

activite en direct "livraison" :
    titre "Commande en route"
    texte "Arrivée dans 10 minutes"

raccourcis de l'icone :
    raccourci "Mon compte" vers "compte" avec icone "utilisateur"

commande vocale "Mon solde" :
    dire "Votre solde est de {solde} €"

tuile "Pointer" avec icone "horloge" :
    afficher "Pointé"

clavier "Réponses rapides" :
    touche "Merci" ecrit "Merci beaucoup !"

page "compte" :
    titre "Compte"
    bouton "Suivre ma commande"
    quand l'utilisateur clique sur "Suivre ma commande" :
        commencer activite "livraison"
```

| Phrase | Ce que c'est | Plateformes |
|---|---|---|
| `widget "…" :` | un widget (`avec taille petite`, `moyenne`, `grande` ; `vers "page"` ; `actualiser toutes les 30 minutes`, 15 au moins) | iPhone, iPad, Mac, Android |
| `page "…" dans la barre du systeme avec icone "…" :` (`et nombre reste` : une variable partagée, écrite à côté de l'icône ; zéro ne montre rien ; pas avec Electron) | la barre des menus du Mac, la zone de notification | Mac, Windows, Linux |
| `quand on partage vers l'application :` | le bouton « Partager » des autres applications (`partage.texte`, `partage.lien`, `partage.fichier`) | iPhone, Mac, Android, Windows |
| `page "…" sur montre :`, `page "…" sur tele :` | l'application de la montre, de la télévision | Apple Watch, Wear OS, Apple TV, Android TV |
| `clavier "…" :` avec `touche "…" ecrit "…"` | un clavier personnalisé | iPhone, iPad, Android |
| `activite en direct "…" :` ; `commencer activite`, `terminer activite` | l'écran de verrouillage et l'îlot dynamique ; le serveur la met à jour avec `mettre a jour activite "…" pour commande.client` | iPhone, Android |
| `raccourcis de l'icone :` avec `raccourci "…" vers "page"` | l'appui long sur l'icône (quatre au plus) | iPhone, Android, Windows |
| `commande vocale "…" :` (avec `dire "…"`), ou `… vers "page"` | Siri, Raccourcis, l'assistant Google ; `{produit}` dans la phrase devient une variable | iPhone, Mac, Android |
| `quand on ouvre un fichier ".csv" ou ".pdf" :` | « Ouvrir avec… » (`fichier.nom`, `fichier.type`, `fichier.contenu`) | toutes les applications |
| `lancer au demarrage de l'ordinateur` (`avec discret`) | l'application démarre avec l'ordinateur | Mac, Windows, Linux |
| `… et boutons "Accepter" et "Refuser"` (serveur) ; `quand l'utilisateur touche "Accepter" dans une notification :` | répondre sans ouvrir l'application (trois boutons au plus) | iPhone, Android, Windows |
| `recherche du systeme :` avec `produits avec titre nom et texte description vers "produit"` | Spotlight, la recherche du téléphone | iPhone, Mac, Android |
| `tuile "…" :` | les réglages rapides d'Android, le Centre de contrôle | Android, iPhone |
| `mini application "…" :` avec `page "…"` | une App Clip, sans installation | iPhone |
| `voiture "…" :` avec `liste … avec titre …` | CarPlay, Android Auto, avec l'autorisation d'Apple et de Google | iPhone, Android |
| `menu clic droit "…" pour les fichiers ".jpg" :` | le clic droit dans l'Explorateur et le Finder | Windows, Mac, Linux |

Sur une cible où une forme n'a pas de sens (un widget sur le site), elle est ignorée, et la
compilation le dit une fois. Ces formes s'écrivent cible par cible : là où une forme est
prévue sans être encore produite, la compilation s'arrête et dit où elle est disponible.

#### Sur Apple

Le projet Xcode reste unique : les formes y ajoutent leurs cibles (widgets, partage, clavier,
Apple Watch, Apple TV, App Clip), qui reprennent les pages et les variables partagées de
l'application. Compilez avec `--equipe` : les valeurs passent de l'application à ses widgets
et à ses extensions par un groupe d'applications, que seule une équipe peut ouvrir. Seules les
valeurs qu'une forme lit y sont copiées ; les autres restent dans l'application. Les widgets ne
reçoivent que le code et les images dont ils se servent : ils ajoutent très peu au poids de
l'application.

| Forme | Sur Apple | Limite |
|---|---|---|
| widget | WidgetKit, petite, moyenne et grande taille ; dans une application dessinée, il suit le CSS du projet, en clair et en sombre (`.humalis-widget` est son bloc, `100vh` sa hauteur) ; se redessine dès qu'une variable partagée change | 15 minutes au moins entre deux actualisations |
| barre du système | `MenuBarExtra` sur Mac ; la petite fenêtre prend la hauteur de sa page | Mac seulement |
| partage reçu | extension de partage, iPhone et Mac | sur iPhone, lu au retour dans l'application |
| montre, télé | application watchOS rangée dans celle de l'iPhone ; application tvOS (`-scheme …Tele`) | pas de presse-papier, de feuille de partage ni de lien externe |
| clavier | extension clavier, avec le globe pour changer de clavier | iPhone et iPad |
| activité en direct | ActivityKit : écran verrouillé et îlot dynamique ; avec le serveur, mise à jour par APNs | iPhone |
| raccourcis de l'icône | `UIApplicationShortcutItems` | iPhone et iPad |
| commande vocale | App Intents et `AppShortcuts` ; `dire` est la réponse de Siri, ailleurs la voix de l'appareil | Siri demande un `{…}` juste après la phrase |
| fichier ouvert | types de documents, lus là où ils sont | |
| démarrage | `SMAppService` ; `discret` ferme la fenêtre au démarrage. Avec une page dans la barre du système, l'application y reste : sans fenêtre, elle quitte le Dock ; ⌘Q ferme ses fenêtres ; « Quitter », sous l'icône, l'arrête | Mac seulement |
| boutons de notification | catégories `humalis.boutons.Accepter\|Refuser` | |
| recherche du système | Core Spotlight, sur le titre | |
| tuile | `ControlWidget` du Centre de contrôle | iOS 18 au moins |
| mini application | App Clip | une seule par application |
| voiture | CarPlay, une liste par écran | droit à demander à Apple (voir `LISEZMOI.md`) ; le Simulator d'Xcode 16 l'a déjà, Device Hub (Xcode 27) demande un vrai iPhone |
| menu clic droit | service du Finder (Actions rapides) | Mac, après un premier lancement depuis Applications |

#### Sur le bureau (Electron, Linux compris)

Avec `--cible linux` (Electron, qui tourne aussi sur Mac et Windows) :

| Forme | Mac | Windows | Linux |
|---|---|---|---|
| `page "…" dans la barre du systeme` | une icône dans la barre des menus ; un clic ouvre la page dans une petite fenêtre, un clic droit le menu Ouvrir / Quitter | la zone de notification, de même | une icône d'état (sous GNOME, avec l'extension AppIndicator) ; le clic ouvre le menu |
| `quand on ouvre un fichier` | « Ouvrir avec », ou le fichier glissé sur l'icône | « Ouvrir avec » (inscrit par l'installateur) | « Ouvrir avec » avec le paquet .deb, construit quand le bloc `site` a une `adresse` |
| `lancer au demarrage de l'ordinateur` | les éléments d'ouverture | la clé Run de l'utilisateur | `~/.config/autostart` |
| `menu clic droit` | absent : le Finder demande une extension, que seule la cible Apple produit (la compilation le dit) | l'Explorateur (clés de l'utilisateur, retirées à la désinstallation) | Dolphin, Nemo, et Nautilus dans « Scripts » |

Le lancement au démarrage est posé à la première ouverture de l'application installée ; la case
« Lancer au démarrage de l'ordinateur », dans le menu de l'application et celui de l'icône, le retire
ou le remet. Avec `avec discret`, l'application démarre sans fenêtre, dans la barre du système. Un
fichier ouvert pendant que l'application tourne va à la fenêtre déjà ouverte ; ses actions
s'exécutent, puis l'application revient à la page où l'on était (sauf si elles changent de page).
Le fichier et le menu clic droit demandent le moteur Humalis (le défaut).

### Une petite vibration au toucher

```humalis
vibration legere au toucher

page "accueil" :
    titre "Bonjour"
    bouton "Commander"
    quand l'utilisateur clique sur "Commander" :
        afficher "C'est parti"
```

`vibration legere au toucher` s'écrit une fois, en haut de l'application. Chaque bouton, lien ou
carte qui répond se sent alors sous le doigt, sur iPhone et sur Android ; un bouton désactivé, un
glissement ou un endroit vide ne vibrent pas. Le réglage de vibration de l'appareil décide : qui
l'a éteint ne sent rien. Sans effet sur iPad, Mac, Windows et le site. Pour une seule vibration à
un moment précis, c'est `vibrer`.

### Les pages gardées sur l'appareil

Une application paraît instantanée quand ses pages s'affichent sans attendre le serveur. Une
seule phrase, en haut du programme, suffit :

```humalis
source "atelier" :
    adresse "https://api.exemple.fr"
    session astratra

pages gardees sur l'appareil :
    preparer "accueil", "commandes"
    jamais "codes"

page "accueil" :
    titre "Accueil"

page "commandes" :
    titre "Commandes"
    variable commandes = []
    quand la page se charge :
        envoyer requete vers "commandes" de la source "atelier" dans commandes
    pour chaque c dans commandes :
        texte c.numero

page "codes" :
    titre "Codes"
```

- Ce qu'une page a lu à son ouverture reste sur l'appareil. À la visite suivante, il s'affiche
  tout de suite, sans rond d'attente ; le serveur répond derrière, et l'écran ne change que si
  la réponse a changé.
- `preparer` donne les pages à charger d'avance, même jamais ouvertes, dans cet ordre : une
  lecture à la fois, quand l'application est calme. Rien ne part en économie de données, ni
  quand la batterie est presque vide. Une page `avec parametre` ne se prépare pas : elle est
  gardée dès sa première ouverture.
- `jamais` cite les pages dont rien ne reste. Seule, sans deux-points, la phrase garde toutes
  les pages et n'en prépare aucune.
- Hors ligne, ou quand le serveur est en panne, les pages montrent ce qu'elles ont gardé, et un
  message dit de quand il date.
- Après un envoi (une fiche supprimée, un formulaire), la page laisse au serveur le temps de
  répondre avant de montrer ce qu'elle avait gardé.
- Un bouton qui lit le serveur, et `recharger`, demandent toujours une réponse neuve.
- `relire apres` donne la durée pendant laquelle une page revue ne demande rien au serveur.

Les lectures sont chiffrées, rangées par compte, et effacées à la déconnexion ou au changement
de compte. Un droit retiré ou une fiche supprimée efface ce qui était gardé. Une réponse
`Cache-Control: no-store`, les routes de connexion et les lectures d'une API sans session ne
sont jamais gardées. Il reste au plus 400 lectures et 40 Mo, pendant 30 jours.

La phrase vaut dans les applications iPhone, iPad, Mac, Android et Windows. Sur le site, une page
montre déjà la dernière réponse connue d'une source, tant que l'onglet est ouvert.

Pour ne pas rappeler le serveur à chaque passage, donne une durée. `relire la page` la force :

```humalis
source "atelier" :
    adresse "https://api.exemple.fr"
    session astratra

pages gardees sur l'appareil :
    preparer "commandes"
    relire apres 30 secondes

page "commandes" :
    titre "Commandes"
    variable commandes = []
    bouton "Actualiser"
    quand l'utilisateur clique sur "Actualiser" :
        relire la page
    quand la page se charge :
        envoyer requete vers "commandes" de la source "atelier" dans commandes
    pour chaque c dans commandes :
        texte c.numero
```

- La durée est celle que tu veux, d'une seconde à 24 heures : `30 secondes`, `5 minutes`,
  `1 heure`. Elle vaut pour toutes les pages, sur les applications et sur le site.
- Revue avant, la page montre ce qu'elle a gardé et ne demande rien. Revue après, elle le montre
  aussi, et le serveur répond derrière.
- Après un envoi, la page redemande toujours, même si la durée n'est pas passée.
- `relire la page` refait le chargement de la page ouverte et de ses composants, avec des réponses
  neuves ; l'écran garde ce qu'il montre en attendant. Elle s'écrit dans un événement, avec ou
  sans pages gardées.

Avec `pages gardees sur l'appareil`, l'application s'aperçoit seule que le serveur n'est plus
atteint, même pendant qu'on s'en sert. Il n'y a rien à écrire :

- L'appareil n'a aucun réseau : hors ligne tout de suite. Sinon, il faut trois échecs de suite
  sans réponse, en trente secondes. Des appels ratés ensemble comptent pour un. Un refus du
  serveur est une réponse ; un relais qui répond 502, 503 ou 504 à sa place n'en est pas une.
- Dès le premier échec, une petite question part au serveur au bout d'une seconde, puis de trois.
  Une vraie panne se voit donc en cinq secondes environ ; un petit trou ne se voit pas.
- Hors ligne, chaque page montre aussitôt ce qui est gardé, sans attendre. La question repart
  après 5 secondes, 15 secondes, puis toutes les 30 ; et tout de suite quand le réseau revient ou
  quand la personne revient sur l'application. Rien ne part en arrière-plan.
- Au retour, les modifications gardées partent d'abord, puis la page ouverte se relit, une fois.
  Le message reste au moins cinq secondes, pour ne pas clignoter.

Sur le site et l'application de bureau, cela vaut pour une source `session astratra`.

L'application affiche alors un message : « Le serveur ne répond pas. Données du … ». Pour le dire à
ta façon, écris `si hors ligne :`. Le message ne se montre plus :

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

- `si hors ligne :` est vrai quand le serveur ne répond plus ; `sinon :` est son contraire. La
  condition s'écrit partout où un test s'écrit : `"gris" si hors ligne sinon "noir"`.
- `derniere lecture` est l'instant de la dernière lecture réussie, à la minute. Il est le même sur
  toutes les pages. Il vaut `rien` si le serveur n'a jamais répondu, et s'efface avec la session.
- Les deux demandent `pages gardees sur l'appareil`.
- Sur le site, une page réservée ouverte pendant la panne attend le serveur avant de se montrer. Le
  message reste, pour elle seule : la page ne peut encore rien dire.

### Les modifications faites hors ligne

Quelqu'un change son nom dans un tunnel, ou lit une notification pendant que le serveur est en
panne : l'écran change tout de suite, et la modification part quand le serveur revient. Il suffit
de changer l'écran d'abord, puis de finir l'envoi par `hors ligne` :

```humalis
source "atelier" :
    adresse "https://api.exemple.fr"
    session astratra
    donnee personne :
        nom : texte
    donnee dossier :
        profil : personne
    donnee avis :
        titre : texte
        lue : booleen
    route "profil" :
        lire un dossier
        modifier personne
    route "avis" :
        lire une liste de avis
    route "avis/:id/lue" :
        creer avis

pages gardees sur l'appareil

page "accueil" :
    titre "Mon profil"
    variable compte = rien
    variable avis_recus = []
    quand la page se charge :
        envoyer requete vers "profil" de la source "atelier" dans compte
        envoyer requete vers "avis" de la source "atelier" dans avis_recus
    si compte n'est pas rien :
        texte compte.profil.nom
        champ "Nom"
        bouton "Enregistrer"
        quand l'utilisateur clique sur "Enregistrer" :
            calcul moi = compte.profil
            changer compte.profil.nom par champ "Nom"
            modifier moi dans "profil" de la source "atelier" avec nom = champ "Nom" hors ligne
    pour chaque recu dans avis_recus :
        texte recu.titre
        bouton "Lu"
        quand l'utilisateur clique sur "Lu" :
            changer recu.lue par vrai
            envoyer requete vers "avis/{recu.id}/lue" de la source "atelier" hors ligne
```

- La modification reste sur l'appareil, même application fermée. À la réouverture sans réseau, les
  pages gardées montrent la nouvelle valeur, partout où cette fiche apparaît : une liste, un
  profil, un accueil.
- Humalis retient ce que l'événement a changé à l'écran **avant** l'envoi : un champ d'une fiche
  lue sur l'API, une fiche ajoutée ou retirée d'une liste, un compteur. Une fonction a sa propre
  mémoire : elle change l'écran et envoie elle-même.
- Au retour du serveur, ce qui attend part d'abord, dans l'ordre des gestes, et les pages se
  relisent ensuite : l'ancienne valeur ne revient pas, même un instant.
- Seule une coupure met un envoi en attente (pas de réponse, ou un relais qui répond 502, 503 ou
  504 à la place du serveur). Un refus s'affiche, et la page relit ce que dit le serveur. Une
  erreur du serveur au retour (500) est réessayée huit fois, de plus en plus espacées, puis dite.
- Chaque envoi appartient au compte qui l'a fait. Une autre personne se connecte : rien ne part à
  sa place, et rien ne se voit chez elle. La première revient : ses envois partent. Au bout de
  30 jours, ils sont effacés, et elle le lit.
- Seules les adresses écrites `hors ligne` dans le programme peuvent partir de la file. Dans les
  applications, elle est chiffrée, avec la clé au coffre du système ; dans un navigateur, elle est
  rangée par compte et n'est pas chiffrée. Un mot de passe tapé et une variable `memorisee en secret`
  n'y entrent jamais : Humalis refuse `hors ligne` sur leur envoi. Le compte supprimé, sa file part avec lui.

Un envoi peut arriver deux fois, quand sa réponse se perd en route. Il porte donc toujours la même
clé, dans l'en-tête `Idempotency-Key` : une API qui la lit ne fait le travail qu'une fois. Si la
tienne ne la lit pas, garde `hors ligne` pour ce qui peut se refaire sans effet (un nom, un
réglage, « lu »), jamais pour un paiement, une commande ou un message. Sur un site qui appelle une
API d'une autre adresse, l'API doit aussi autoriser cet en-tête.

`hors ligne` vers une API existante vaut sur le site, l'application de bureau, l'iPhone, l'iPad, le
Mac, Android et Windows, avec `envoyer requete`, `modifier` et `supprimer`. `supprimer tout` ne se
garde pas : d'ici là, la liste peut contenir ce que la personne n'a jamais vu.

### Les données sur l'appareil

Une donnée locale vit dans une vraie base sur l'appareil (SQLite dans les applications,
IndexedDB dans le navigateur) : elle reste là sans réseau et après un redémarrage. Dans les
pages, elle se lit et se change comme une liste.

```humalis
serveur "boutique" :
    donnee note :
        titre : texte
        lu : booleen
    route "notes" :
        connecte peut lire note
        connecte peut creer note
        connecte peut modifier note
        connecte peut supprimer note

donnee locale notes avec chiffree :
    titre : texte
    lu : booleen
    synchronisee avec "notes"

page "accueil" :
    titre "Notes"
    pour chaque n dans notes :
        texte n.titre
    bouton "Ajouter"
    quand l'utilisateur clique sur "Ajouter" :
        ajouter fiche avec titre "Nouvelle" et lu faux a notes
```

`avec chiffree` chiffre la base. Sur Apple, Android, Windows et l'application de bureau, la clé est
gardée dans le coffre du système. Dans un navigateur, la clé reste dans le navigateur lui-même : le
chiffrement protège une copie du disque, pas contre un script de la page ni contre quelqu'un qui ouvre
le même profil du navigateur ; ce qui attend d'être envoyé n'y est pas chiffré. Pour des données
sensibles, préfère une application native, ou garde-les sur le serveur.
`synchronisee avec "notes"` la relie à une route du serveur : les changements faits sans réseau
partent quand il revient, les suppressions suivent, et en cas de conflit la modification la plus
récente l'emporte. L'identifiant de chaque fiche est géré par la base.

Chaque compte a sa propre base sur l'appareil : une fois déconnecté, ses fiches quittent la page,
et ce qui attend d'être envoyé reste à ce compte. Les champs de la donnée locale doivent être ceux
de la donnée du serveur, avec les mêmes types. Chaque envoi repasse par la route : ses droits et
ses vérifications s'appliquent, et une modification refusée est annulée sur l'appareil, avec un
message. La modification la plus récente se compte fiche par fiche, selon l'horloge du serveur,
même si l'heure de l'appareil est fausse.

| Cible | Base | Clé du chiffrement | Retour du réseau |
| --- | --- | --- | --- |
| web, bureau | IndexedDB | WebCrypto, non extractible | à la réouverture et au retour du réseau, page ouverte |
| Apple | SQLite | Keychain | application ouverte |
| Android | SQLite | Android Keystore | même application fermée (WorkManager) |
| Windows | SQLite | DPAPI | application ouverte |

Sur le serveur, une suppression reste connue 180 jours (`HUMALIS_SYNCHRO_JOURS`). Un appareil absent
plus longtemps repart des données du serveur, sans perdre ce qu'il n'a pas encore envoyé.

### La connexion sans mot de passe et le code à six chiffres

Dans le serveur, deux lignes ouvrent ces portes en plus de l'email et du mot de passe :

```humalis
serveur "boutique" :
    connexion par cle d'acces
    double authentification
    donnee note :
        titre : texte
    route "notes" :
        connecte peut lire note
        connecte peut creer note
        connecte peut modifier note
        connecte peut supprimer note

page "compte" :
    titre "Compte"
    bouton "Ajouter une clé"
    quand l'utilisateur clique sur "Ajouter une clé" :
        ajouter cle d'acces
```

Dans les pages, `se connecter par cle d'acces` ouvre la connexion par Face ID, Touch ID ou
Windows Hello ; `ajouter cle d'acces` ajoute une clé au compte de la personne connectée ;
`activer double authentification` montre le code QR à scanner dans une application
d'authentification. Le code à six chiffres est ensuite demandé tout seul après le mot de passe.

Activer le code ou ajouter une clé redemande le mot de passe. L'écran d'activation donne dix codes
de secours, à usage unique. Cinq codes faux ferment le compte un quart d'heure. Une clé d'accès
ne demande pas de code : elle vaut déjà deux preuves. La connexion avec Google ou Apple le demande,
comme le mot de passe : la même fenêtre s'ouvre, sauf sur un appareil de confiance.

Sur le serveur, `ENCRYPTION_KEY` est obligatoire pour le code à six chiffres, et
`WEBAUTHN_ALLOWED_ORIGINS` donne les adresses du site : la première fixe le domaine des clés.

#### Le code par e-mail ou par SMS, et les appareils de confiance

Le code à six chiffres peut aussi arriver par e-mail ou par SMS. Dans le serveur, on écrit les moyens
proposés, séparés par « et » ; chaque personne choisit ensuite les siens :

```humalis
serveur "boutique" :
    emails
    double authentification par application et email et sms
    appareils de confiance pendant 30 jours
    code avant de changer le mot de passe
    donnee note :
        titre : texte
    route "notes" :
        connecte peut lire note
        connecte peut creer note
        connecte peut modifier note
        connecte peut supprimer note

page "securite" :
    titre "Sécurité"
    bouton "Protéger mon compte"
    quand l'utilisateur clique sur "Protéger mon compte" :
        activer double authentification
```

`double authentification` tout court propose seulement l'application d'authentification.
`activer double authentification` ouvre alors la liste des moyens, avec un bouton pour chacun. À la
connexion, le code part tout seul, et la personne peut en demander un autre, changer de moyen ou
donner un code de secours. Un code reçu sert une fois et vit dix minutes ; trois envois et cinq codes
faux au plus par quart d'heure.

`appareils de confiance pendant 30 jours` (de 1 à 90) ajoute une case à l'écran du code : la personne
qui la coche n'aura plus de code à donner sur cet appareil. Dans une application, Face ID, Touch ID,
l'empreinte, Windows Hello ou le code de l'appareil rouvre aussi une session expirée. Un appareil
copié est refusé, et les sessions du compte se ferment. Changer de mot de passe oublie les appareils.

`code avant de changer le mot de passe` envoie un code par e-mail avant le changement, puis prévient
la personne une fois qu'il est fait. Les pages n'ont rien à ajouter : la fenêtre du code s'ouvre toute seule.

Le code par e-mail et la ligne du mot de passe demandent `emails`. Le SMS passe par le service de
votre choix, réglé sur le serveur ; sans adresse, le SMS n'est pas proposé :

| Réglage | Ce qu'il donne |
| --- | --- |
| `HUMALIS_SMS_ADRESSE` | l'adresse du service qui envoie les SMS |
| `HUMALIS_SMS_AUTORISATION` | l'en-tête `Authorization` qu'il demande |
| `HUMALIS_SMS_FORMAT` | `json` (par défaut) ou `formulaire` |
| `HUMALIS_SMS_CHAMP_NUMERO`, `HUMALIS_SMS_CHAMP_TEXTE` | le nom des deux champs qu'il attend |
| `HUMALIS_SMS_CHAMPS` | ses champs fixes (`cle=valeur&cle=valeur`) |
| `HUMALIS_SMS_PAR_JOUR` | le plafond d'envois par jour (200 par défaut) |

Ce que demandent les clés d'accès, cible par cible :

- **Web** : un site en https (ou `localhost` pendant le développement).
- **Bureau (Electron)** : sur Mac, Touch ID (ou le mot de passe de la session) débloque une clé
  gardée dans la puce du Mac (Secure Enclave), qui n'est pas synchronisée par iCloud ; sous macOS 26
  ou plus, elle est hybride (une seconde clé, ML-DSA-65, dans la Secure Enclave elle aussi : voir « Le
  post-quantique ») ; sur Windows, Windows Hello. Pas encore sur Linux. `WEBAUTHN_ALLOWED_ORIGINS` commence par le domaine des clés.
- **Apple** : `--serveur https://…`, `--equipe`, et `WEBAUTHN_APPLE_APP` sur le serveur, qui publie
  le fichier d'association du domaine.
- **Android** : un domaine en https, `WEBAUTHN_ANDROID_APP` sur le serveur (le nom du paquet puis
  les empreintes de signature), et un compte Google sur l'appareil.
- **Windows** : Windows Hello configuré sur le poste, sans paquet MSIX.

### Plusieurs fichiers

Un grand projet se range en plusieurs fichiers. En haut du fichier principal :

```humalis
utiliser fichier "./panier.humalis"
utiliser fichier "./catalogue.humalis"

page "accueil" :
    titre "Accueil"
```

Tout ce que contiennent ces fichiers (pages, composants, variables partagées,
fonctions) rejoint le projet. `humalis nouveau` range déjà les fichiers ainsi. Un fichier
peut aussi être au-dessus : `utiliser fichier "../commun.humalis"`.
Les fonctions se partagent aussi, celles qui rendent une valeur comme celles qui font des actions (`vider_panier()`).

Le serveur se range aussi en plusieurs fichiers. Chacun redit son nom, puis écrit sa partie :

```humalis
# Fichier serveur/socle.humalis
serveur "ecole" :
    roles directeur et enseignant
    donnee classe :
        nom : texte
    route "classes" :
        connecte peut lire classe
        seul directeur peut creer classe

# Fichier serveur/eleves.humalis
serveur "ecole" :
    donnee eleve :
        nom : texte
        classe : texte
    route "eleves" :
        directeur et enseignant peuvent lire eleve
        seul directeur peut creer eleve

page "accueil" :
    titre "L'école"
```

Le même nom désigne le même serveur : Humalis réunit ses morceaux. Un rôle déclaré dans un
fichier sert dans les autres, et une route peut lire une donnée écrite ailleurs. Ce qui ne
s'écrit qu'une fois (`documentation de l'api`, `invitations`, `inscription libre`…) reste
unique : Humalis dit où c'est déjà écrit. Deux noms différents donnent deux serveurs
(voir « Plusieurs services » dans le chapitre du serveur).

---

## 31. Tester en Humalis

Un fichier `*.test.humalis` décrit ce que la personne fait et ce qu'elle doit
voir. `humalis tester` les lance dans un vrai navigateur.

```humalis
page "accueil" :
    titre "Bienvenue"
    bouton "Dire bonjour"
    quand l'utilisateur clique sur "Dire bonjour" :
        afficher "Bonjour !"

test "le bouton dit bonjour" de page "accueil" :
    verifier que texte "Bienvenue" est visible
    cliquer sur "Dire bonjour"
    verifier que texte "Bonjour !" est visible
```

Les autres étapes : `remplir champ "email" avec "…"`, `aller vers "panier"`,
`verifier que champ "email" vaut "…"`, `verifier que page est "panier"` et
`verifier que texte "…" est absent`.

---

## 32. Les commandes

| Commande | Rôle |
|---|---|
| `humalis nouveau <nom>` | crée un projet |
| `humalis paquet nouveau <nom>` | crée un paquet Humalis dans `paquets/<nom>/` |
| `humalis --version` | affiche la version installée (`humalis --aide` : le mode d'emploi) |
| `humalis developper` | lance le site et le recompile à chaque enregistrement |
| `humalis lancer <fichier>` | fait tourner un fichier tout de suite, en mémoire, avec tous ses services, sans rien installer |
| `humalis compile <fichier> --cible <cible> --sortie <dossier>` | produit le projet d'une cible |
| `humalis compile <fichier> --cible programme --sortie <dossier>` | produit un programme en ligne de commande (`programme.mjs`), depuis le bloc `programme :` |
| `humalis profiler <programme.humalis> [-- <arguments>]` | lance le programme sous le profileur de Node et dit où part le temps, en lignes Humalis |
| `humalis compile <fichier> --cible programme --natif --sortie <dossier>` | le même programme en C (`programme.c`), compilé par le compilateur C de la machine ; `--wasm` au lieu de `--natif` : en WebAssembly ; `--sans-construire` : le code seul |
| `humalis compile <fichier> --cible serveur --sortie <dossier> --service <nom>` | dans un projet en services, ne produit que ce service |
| `humalis verifier <fichier>` | affiche les erreurs et les avertissements |
| `humalis verifier <fichier> --exigeant` | traite les avertissements d'accessibilité, de traduction et de publication comme des erreurs (avant une mise en ligne) |
| `humalis verifier <fichier> --cible web --statique` | dit aussi ce que cette cible refuserait ou ignorerait, sans rien écrire |
| `humalis peser <application>` | dit ce que pèse une application construite, et ce qui a changé |
| `humalis verifier <fichier> --json` | les mêmes messages en JSON, avec un code stable, pour les agents d'IA |
| `humalis formater <fichier>` | remet le fichier en forme |
| `humalis tester` | lance les tests `*.test.humalis` |
| `humalis packs` | dit si les packs Astratra ont des mises à jour |
| `humalis editeur --stdio` | le serveur de langage, que ton éditeur lance lui-même (voir « Dans ton éditeur ») |

Pour le web (avec ou sans `--statique`), `--adresse https://…` donne l'adresse finale du
site (plan du site, liens de partage). Pour Linux, Apple, Android et Windows, `--serveur https://…`
donne l'adresse du serveur que l'application appelle.

`--cible apple` produit un projet Xcode en SwiftUI : une seule application native
pour iPhone, iPad et Mac, sans navigateur embarqué (Xcode 16 ou plus récent ; elle
tourne à partir d'iOS 17 et de macOS 14). Pour la signer, ajoute
`--identifiant com.exemple.application` et `--equipe ABCDE12345`.

`--cible android` produit un projet Android natif, en Kotlin et Jetpack Compose,
construit par Gradle : sans navigateur embarqué ni JavaScript. L'application tourne
à partir d'Android 8.0. Ouvre le dossier dans Android Studio, ou construis-le avec
`gradle assembleDebug`. `--identifiant com.exemple.application` choisit son identifiant.

`--cible windows` produit un projet .NET en C# et WPF : une application native pour
Windows 10 et 11, sans navigateur embarqué. Elle se construit avec le SDK .NET 10,
sur Windows mais aussi sur macOS ou Linux (`dotnet build`), et se publie en un seul
fichier `.exe` (voir « L'application Windows » au chapitre 33).

Avec `humalis developper`, chaque élément de la page porte son fichier
Humalis et sa ligne : dans l'inspecteur du navigateur, un titre montre par
exemple `data-humalis-source="pages/accueil.humalis:12"` (le chemin part du
fichier principal, la ligne est celle de ce fichier). Tiens la touche Alt
(Option sur Mac) et survole un élément : une petite étiquette affiche ce
même repère près du curseur. `humalis compile` n'ajoute rien de tout cela :
le site publié reste identique.

La compilation inscrit seulement la marque `Humalis`, sans version ni aucune donnée : `<meta name="generator" content="Humalis">` dans le `<head>` des pages HTML, `HumalisGenerator` dans `Info.plist` sur Apple, `dev.humalis.generator` dans `AndroidManifest.xml` sur Android et `AssemblyMetadata` (`Generator`) dans le projet Windows.

### Les messages d'erreur

Les messages sont en français, avec la ligne, et proposent souvent la
correction :

```
Erreur, ligne 3 : le texte utilise {totl}, mais la variable « totl » n'est pas déclarée. Peut-être « total » ?
```

Une erreur montre aussi la ligne de code en cause, avec un trait sous le mot fautif.

L'extension VS Code « Humalis » les affiche pendant que tu écris, avec la
coloration, la complétion et le survol des mots.

### Pour les agents d'IA : `--json`

`humalis verifier boutique.humalis --json` (et `humalis compile … --json`) écrit les messages en JSON sur la
sortie standard, et rien d'autre ; le code de sortie ne change pas, et sans `--json` rien ne change.

```json
{
  "version": 1,
  "fichier": "boutique.humalis",
  "ok": false,
  "diagnostics": [
    {
      "fichier": "boutique.humalis",
      "ligne": 3,
      "colonne": null,
      "gravite": "erreur",
      "code": "HUM-0065",
      "message": "le texte utilise {totl}, mais la variable « totl » n'est pas déclarée. Peut-être « total » ?",
      "correction": { "remplace": "totl", "par": "total" }
    }
  ]
}
```

- `code` : un code stable par message (`HUM-0065`), le même d'une version à l'autre. Deux messages différents
  n'ont jamais le même code ; un code retiré n'est jamais redonné.
- `colonne` vaut `null` quand Humalis ne la connaît pas.
- `correction` n'est là que quand Humalis la connaît avec certitude : remplacer `remplace` par `par`, la première
  fois qu'il paraît sur la ligne. Seulement pour un nom mal écrit proche d'un nom connu, l'indentation (une
  tabulation, ou un espace de trop ou de moins) et une ancienne forme (`ia par anthropic` → `ia`). Ailleurs,
  pas de correction.
- `ok` est vrai quand il n'y a aucune erreur ; il suit le code de sortie. Avec `--exigeant`, les avertissements
  d'accessibilité, de traduction et de publication y sont des erreurs.
- Les messages de la commande elle-même (un fichier introuvable, une image de partage trop petite) sont aussi
  dans le rapport ; `ligne` vaut 0 quand le message concerne tout le fichier.

Le serveur de langage (`humalis editeur --stdio`) donne le même code à chaque diagnostic.

### Dans ton éditeur

Humalis s'écrit dans presque tous les éditeurs. Chacun montre les erreurs
pendant que tu écris, le survol des mots, la complétion et le saut à la
déclaration, le plan du fichier et la mise en forme. Tous s'appuient sur
`humalis editeur --stdio`, le serveur de langage installé avec Humalis
(`npm install -g humalis`).

| Éditeur | Ce qu'il faut |
|---|---|
| VS Code, Cursor, VSCodium, Windsurf | l'extension « Humalis » de la boutique d'extensions (Marketplace de VS Code, ou Open VSX) |
| IntelliJ IDEA, Android Studio, WebStorm, Rider, PyCharm (2025.3 et plus récent) | l'extension « Humalis » de la marketplace JetBrains |
| Zed | l'extension du dossier `editeur/zed` du dépôt GitHub de Humalis, avec *zed: install dev extension* |
| Visual Studio 2022 et 2026 | l'extension « Humalis » de la marketplace Visual Studio |
| Neovim, Helix, Emacs, Sublime Text | les réglages du dossier `editeur` du dépôt GitHub de Humalis |

**Neovim** (0.11 et plus récent) : dans `~/.config/nvim/plugin/humalis.lua` (le fichier `editeur/neovim/humalis.lua` du dépôt, qui règle aussi l'indentation et la coloration par tree-sitter) :

```lua
vim.filetype.add({ extension = { humalis = 'humalis' } })
vim.lsp.config('humalis', {
  cmd = { 'humalis', 'editeur', '--stdio' },
  filetypes = { 'humalis' },
  root_markers = { 'package.json', '.git' },
})
vim.lsp.enable('humalis')
```

`K` montre le survol, `Ctrl-]` va à la déclaration, `Ctrl-x Ctrl-o` complète (aussi après un point : les champs et les méthodes d'un type), `gO` montre le plan et `gq` met en forme.

**Helix** (25.07 et plus récent) : dans `~/.config/helix/languages.toml` (le fichier `editeur/helix/languages.toml` du dépôt y ajoute la grammaire tree-sitter, pour colorer les mots du langage) :

```toml
[language-server.humalis]
command = "humalis"
args = ["editeur", "--stdio"]

[[language]]
name = "humalis"
scope = "source.humalis"
file-types = ["humalis"]
roots = ["package.json"]
comment-token = "#"
indent = { tab-width = 4, unit = "    " }
language-servers = ["humalis"]
```

`hx --health humalis` vérifie le réglage. Espace k montre le survol, `g d` va à la déclaration, Espace d liste les erreurs, Espace s montre le plan, `:format` met en forme ; la complétion s'ouvre en tapant, et après un point.

### Un programme en ligne de commande

Un fichier peut aussi décrire un programme qu'on lance dans un terminal : le bloc `programme :`
contient ses actions, faites une fois, du début à la fin.

```humalis
fonction compter avec mots :
    variable compte = dictionnaire vide
    pour chaque mot dans mots :
        si mot est different de "" :
            si compte a la cle mot :
                changer valeur de mot dans compte par valeur de mot dans compte + 1
            sinon :
                changer valeur de mot dans compte par 1
    rendre compte

programme :
    si arguments est vide :
        afficher erreur "Donnez le fichier à lire."
        quitter avec le code 2
    calcul chemin = element 1 de arguments
    lire le fichier chemin dans contenu
    calcul compte = compter(decouper (minuscules de contenu) par " ")
    pour chaque mot dans cles de compte :
        afficher "{mot} : {valeur de mot dans compte}"
    ecrire en json de compte dans le fichier "compte.json"
    ajouter "lu : {chemin}" au fichier "journal.txt"
```

```sh
humalis compile mots.humalis --cible programme --sortie mots
node mots/programme.mjs texte.txt
humalis lancer mots.humalis -- texte.txt     # tout de suite, sans rien écrire
```

- `afficher "…"` écrit une ligne dans le terminal ; `afficher erreur "…"`, sur la sortie d'erreur.
- `arguments` est la liste des textes écrits après le nom du programme.
- `lire le fichier chemin dans contenu` met le fichier entier, en texte, dans la variable ;
  `ecrire texte dans le fichier chemin` le crée ou le remplace ; `ajouter texte au fichier chemin`
  écrit à la fin, sur une nouvelle ligne.
- `quitter avec le code 1` arrête le programme ; sans lui, le code est 0, et une erreur donne 1
  avec son message.
- `programme.mjs` ne dépend que de Node : pas de `npm install`. Une erreur montre sa ligne Humalis
  (« Erreur, ligne 12 : … ») tant que `programme.mjs.map` reste à côté du programme.

Les options de la ligne de commande s'écrivent au début du programme : `option nom (type) = valeur : "aide"`.

```humalis
programme :
    option sortie (texte) = "resultat.txt" : "le fichier écrit"
    option fois (nombre entier) = 1 : "le nombre de passages"
    option detail (booleen) : "affiche chaque étape"
    afficher "{fois} passage(s) vers {sortie}"
```

- `humalis lancer outil.humalis -- --sortie rapport.txt --detail` (ou `--sortie=rapport.txt`) les donne.
  Une option `nom_long` s'écrit `--nom-long`.
- Une option `texte`, `nombre` ou `nombre entier` attend une valeur ; une option `booleen` s'écrit seule.
  Sans valeur par défaut, une option est obligatoire.
- `--aide` affiche l'aide écrite à partir des options. Une option inconnue, une valeur manquante ou qui
  n'est pas un nombre arrêtent le programme avec un message en français et le code 2.
- Ce qui n'est pas une option reste dans `arguments` ; `--` arrête les options.

Un programme sait calculer (variables, conditions, boucles, fonctions, listes, texte, JSON,
dictionnaires), afficher, lire et écrire des fichiers. Les pages, les requêtes et le serveur ne s'y
écrivent pas encore : le compilateur le dit, avec la ligne.

Un programme envoie aussi des requêtes vers une adresse complète (`envoyer requete vers
"https://…" dans reponse`), attend (`attendre`, `en meme temps :`), et lit la machine :
`fichiers du dossier "notes"`, `si le fichier "config.json" existe :`, `environnement "PORT"`,
`creer le dossier "x"`, `supprimer le fichier "x"`, et `lancer la commande "git" avec ["status"]
dans resultat` (sans shell ; `resultat.sortie`, `resultat.erreur`, `resultat.code`).

```humalis
programme :
    pour chaque nom dans fichiers du dossier "." :
        afficher nom
    calcul port = environnement "PORT"
    creer le dossier "sauvegardes"
    lancer la commande "git" avec ["status", "--short"] dans resultat
    afficher resultat.sortie
```

### Les octets d’un fichier

```humalis
programme :
    lire les octets du fichier "photo.png" dans image
    afficher nombre de image
    afficher element 1 de image
    variable o = octets de "été"
    afficher texte de o
    ecrire image dans le fichier "copie.png"
```

La lecture binaire et l’écriture dans un fichier s’utilisent dans un bloc `programme :`, sur les cibles
programme et C. `octets` est un type de variable, de paramètre, de retour ou de champ. Sur toutes
les cibles, `octets de` encode en UTF-8 et `texte de` exige des octets UTF-8 valides. `nombre de`
compte les octets. `element … de` lit un entier de 0 à 255, avec une position de 1 à la taille.
`empreinte de`, `en base64 de` et `en hexadecimal de` calculent directement sur les octets.
`est egal a` et `est different de` comparent le contenu. L’affichage suit celui d’une liste de nombres.
En JSON, les octets s’écrivent comme une liste d’entiers de 0 à 255. Une case déclarée `octets` vérifie
et convertit cette liste quand elle reçoit le résultat de `lire json`.

### Les archives ZIP et gzip

```humalis
programme :
    ecrire "été" dans le fichier "note.txt"
    creer l'archive "envoi.zip" avec les fichiers ["note.txt"]
    lire l'archive "envoi.zip" dans archive
    pour chaque entree dans archive :
        afficher entree.nom
        afficher entree.taille
        afficher entree.taille compressee
        afficher entree.dossier
        afficher entree.modifie le
    lire le fichier "note.txt" de l'archive "envoi.zip" dans note
    lire les octets du fichier "note.txt" de l'archive "envoi.zip" dans brut
    variable petit = compresser brut
    variable grand = decompresser petit
    afficher note
    afficher texte de grand
    extraire l'archive "envoi.zip" dans le dossier "sortie"
    creer l'archive "copie.zip" avec le dossier "sortie"
```

`lire l'archive` lit le répertoire ZIP sans décompresser les fichiers. `taille` et
`taille compressee` sont en octets, `dossier` est un booléen et `modifie le` donne la date UTC
issue de l’archive. Les deux lectures d’un fichier rendent respectivement son texte UTF-8 ou
ses octets. `compresser` et `decompresser` transforment des octets au format gzip.

La création et l’extraction se font dans `programme :`, sur les cibles programme et C natif
avec zlib. Le serveur lit aussi les archives locales. La lecture prend en charge les entrées
stockées et deflate, ainsi que ZIP64. La création choisit stocké ou deflate et écrit les champs
ZIP64 quand les limites du format ZIP l’exigent.

Les chemins absolus, les remontées par `..`, les archives chiffrées et les tailles incohérentes
sont refusés. Les liens symboliques sont ignorés. La lecture borne le volume décompressé, le
rapport de compression et le nombre d’entrées. L’extraction conserve les fichiers déjà présents
et signale un conflit de nom. L’indexation des pages CBZ et EPUB utilise le même lecteur ZIP.

### Le réseau d'un programme : TCP, UDP et WebSocket

Un programme écoute un port, se connecte à une autre machine, envoie et reçoit du texte. Rien à
installer : tout vient de Node.

```humalis
programme :
    ecouter en tcp sur le port 7000 avec client :
        recevoir de client dans ligne
        envoyer "reçu : {ligne}" a client
        fermer client

    se connecter en tcp a "localhost" port 7000 dans connexion
    envoyer "bonjour" a connexion
    recevoir de connexion dans reponse
    afficher reponse
    fermer connexion
    arreter d'ecouter le port 7000
```

- `ecouter en tcp sur le port 7000 avec client :` ouvre le port, puis la suite continue : le bloc sert
  chaque client à part, quand il arrive. À la fin du bloc, la connexion se ferme. Une erreur dans le bloc
  est écrite avec sa ligne et ne ferme que ce client.
- Un message TCP est une ligne de texte : `envoyer` ajoute le retour à la ligne, `recevoir` lit jusqu'au
  suivant (un retour à la ligne dans le texte le coupe donc en deux messages). Une ligne fait un mégaoctet
  au plus.
- `recevoir de connexion dans reponse` attend le message suivant ; `reponse` vaut `rien` quand l'autre
  côté a fermé : `tant que ligne est different de rien :` sert un client jusqu'au bout.
- `client.adresse` et `client.port` disent d'où vient le client.
- Le programme reste ouvert tant qu'un port écoute ; `arreter d'ecouter le port 7000` le libère,
  `quitter avec le code 0` ferme tout.

En UDP, chaque message arrive seul, sans connexion :

```humalis
programme :
    ecouter en udp sur le port 7001 avec message :
        afficher "{message.texte} venu de {message.adresse}"
        repondre "bien reçu" a message

    envoyer "bonjour" en udp a "localhost" port 7001 dans reponse
    afficher reponse
    envoyer "sans réponse" en udp a "localhost" port 7001
    arreter d'ecouter le port 7001
```

Avec `dans reponse`, la réponse est attendue 5 secondes au plus (sinon `reponse` vaut `rien`) ; sans
`dans`, le message part sans attendre. Un message UDP porte 65 507 octets au plus.

Un programme se connecte aussi à un WebSocket, avec une adresse complète en `ws://` ou `wss://` ; les
mêmes `envoyer`, `recevoir` et `fermer` qu'en TCP, et un message est un message texte :

```humalis
programme :
    se connecter en websocket a "ws://localhost:5173/ws/partie" dans connexion
    recevoir de connexion dans accueil
    afficher accueil
    envoyer "coucou" a connexion
    fermer connexion
```

Une connexion refusée, un port déjà pris ou une machine introuvable arrêtent le programme avec leur
ligne : `Erreur, ligne 7 : « se connecter en tcp » : personne n'écoute sur localhost:7000.` (ou
`essayer :` les rattrape). Le réseau s'écrit dans le bloc `programme :` seulement : une page, une fonction
ou une application le refusent avec la ligne.

### Profiler un programme

`humalis profiler` lance le programme sous le profileur de Node, puis dit où part le temps, en lignes
Humalis :

```sh
humalis profiler calcul.humalis -- donnees.csv
```

```
Profil de calcul.humalis : 89 ms mesurées, mémoire au plus haut 87 Mo.
  Le programme Humalis : 70 ms (79 %) ; le ramasse-miettes : 8,8 ms ; Node (démarrage, attente) : 10 ms.

Les fonctions, de la plus coûteuse à la moins coûteuse :
  programme (calcul.humalis:12)    70 ms en tout (100 %), 51 ms en propre, 1 appel
  somme_carres (calcul.humalis:6)  12 ms en tout (18 %), 12 ms en propre, 1 appel
  fibonacci (calcul.humalis:1)     6,2 ms en tout (9 %), 6,2 ms en propre, 635 621 appels

Les lignes les plus coûteuses (sans les fonctions Humalis qu'elles appellent) :
  calcul.humalis:15  48 ms (69 %), 200 000 passages     ajouter "mot {i}" a mots
  calcul.humalis:8   8,8 ms (12 %), 3 000 000 passages  pour chaque i de 1 a n :
```

- « en tout » compte le temps où la fonction était en cours, ses appels compris ; « en propre », celui
  passé dans ses propres lignes.
- Les appels et les passages sont exacts : ils viennent du compteur de Node, pas des échantillons. Le
  temps, lui, est échantillonné toutes les 200 µs : sur un programme très court, il est approximatif.
- Le temps d'un calcul fait par Humalis pour une ligne (mettre un nombre dans un texte, trier une liste)
  revient à cette ligne.
- « mémoire au plus haut » est la mémoire du processus à son maximum.
- Ce qui suit `--` va au programme, comme avec `humalis lancer`. Ctrl+C arrête le programme et montre le
  profil quand même (un serveur TCP qui n'en finit pas, par exemple). Le programme tourne un peu plus
  lentement pendant la mesure ; ses sorties s'affichent telles quelles, le profil vient après, sur la
  sortie d'erreur.
### Le même programme en C

`--cible programme --natif` écrit le programme en C lisible, puis le compile avec le compilateur C de la machine
(`cc`, ou celui de la variable `CC`) :

```sh
humalis compile mots.humalis --cible programme --natif --sortie mots-c
./mots-c/programme texte.txt
```

Le dossier contient `programme.c` (une fonction C par fonction Humalis), l'exécution (`humalis.h`,
`humalis.c`), un `Makefile` et un `LISEZMOI.md`. Le programme ne dépend que de la bibliothèque C.
La sortie, les messages d'erreur (avec leur ligne Humalis) et le code de sortie sont ceux de
`--cible programme`.

Il n'y a pas de ramasse-miettes : chaque valeur compte ceux qui la tiennent et part dès que plus
personne ne la tient ; une liste ou un dictionnaire passé à une fonction n'est recopié que si la
fonction le change ; les valeurs intermédiaires d'une ligne sont libérées d'un coup à sa fin.
`make verifier` construit le programme avec AddressSanitizer et UBSan, `make deboguer` le construit pour lldb ou
gdb (voir « Déboguer »). Quand le type d'une valeur est
connu (`nombre`, `booleen`, écrit ou déduit des appels), le C l'écrit en `double` ou en `bool`, sans valeur
générique : une fonction comme `fib` calcule aussi vite qu'en C écrit à la main (voir `bancs/c`). Un
`nombre entier` est vérifié sans virgule, et calcule comme en JavaScript (les mêmes résultats au-delà de 2^53).

`--cible programme --wasm` produit `programme.wasm` avec [wasi-sdk](https://github.com/WebAssembly/wasi-sdk) (son
dossier dans la variable `WASI_SDK_PATH`, sinon `/opt/wasi-sdk`), et `lancer.mjs`, qui le lance
avec Node, sans autre outil :

```sh
humalis compile mots.humalis --cible programme --wasm --sortie mots-wasm
node mots-wasm/lancer.mjs texte.txt
```

Un programme C appelle aussi une fonction d'une bibliothèque C. Le bloc `utiliser bibliotheque`
nomme la bibliothèque ; chaque fonction y reçoit un nom Humalis, ses valeurs avec leur type, ce
qu'elle rend, et son nom C après `depuis` :

```humalis
utiliser bibliotheque "m" :
    fonction racine_cubique avec x (nombre) rend nombre depuis "cbrt"
    fonction angle avec y (nombre) et x (nombre) rend nombre depuis "atan2"

programme :
    afficher racine_cubique(27)
    afficher angle(1, 1)
```

Les types : `nombre` (double), `nombre entier` (int), `texte` (const char *), `booleen` (bool) ;
sans `rend`, la fonction ne rend rien. La bibliothèque est liée avec `-l` suivi de son nom (`-lm`
ici). Ces fonctions sont disponibles pour les cibles C et carte. Les autres cibles indiquent la ligne
de la déclaration. La cible carte lie la bibliothèque nommée via CMake.

Pour compiler un fichier C avec le programme produit ou le micrologiciel, écrivez `utiliser code c`.
Le chemin part du fichier Humalis, avec des lettres sans accent, des chiffres, des tirets, des points
et des traits de soulignement dans les noms. Humalis copie la source et son en-tête de même nom
s'il existe. Les signatures doivent correspondre aux déclarations C. Une mesure passe sous forme de
`double` dans son unité de base. Cet exemple rend une température en degrés Celsius.

```humalis
utiliser code c "./natif/mesure.c" :
    fonction mesure avec valeur (nombre entier) rend degres celsius depuis "mesurer"

programme :
    variable temperature = mesure(42)
    afficher "{temperature}"
```

```c natif/mesure.c
#include "mesure.h"

double mesurer(int valeur)
{
    return valeur + 0.5;
}
```

```c natif/mesure.h
#ifndef MESURE_H
#define MESURE_H

double mesurer(int valeur);

#endif
```

La cible C traduit le calcul, les textes, les motifs (expressions régulières POSIX), les listes, les fiches
et les types à plusieurs formes, les dictionnaires et les ensembles, les matrices, les suites paresseuses
(`produire`, `lignes du fichier`), le calcul `en parallele` (`pthread`), les fonctions passées comme valeurs,
`essayer` et `refuser`, les dates, les fichiers, `noter`, `attendre`, `quitter`, les tâches et les canaux.
Les requêtes, `en meme temps :`, `lancer la commande` et le CSV ne s'y écrivent pas encore : le compilateur
le dit, avec la ligne, et n'écrit rien.

Dans le programme C, chaque tâche a son fil d'exécution, mais une seule tourne à la fois : elle
passe la main quand elle attend (un canal, une autre tâche, une durée), dans le même ordre que
`--cible programme`. Le WebAssembly n'a pas de fils : `--wasm` refuse `lancer tache`, avec la ligne
(les canaux, eux, y marchent dans le programme).

---

## 33. Ce que chaque cible sait faire

Le même fichier donne toutes les cibles. Quand une construction n'existe pas
sur une cible, le compilateur le dit clairement au lieu de produire quelque
chose de faux.

| | web | web --statique | linux | apple | android | windows | godot | unreal |
|---|---|---|---|---|---|---|---|---|
| Pages, éléments, styles, thème | oui | oui | oui | oui | oui | oui | jeux seulement : la page de la scène, dans l'interface | jeux et scènes 3d : la page de la scène et `par-dessus la scene` (UMG) |
| Ton propre CSS | oui | oui | oui | en partie (règles d'une classe ; le reste est listé) ; au point près dans une page `dessinee pour`, `@media` et mode sombre compris | en partie (règles d'une classe ; le reste est listé) | en partie (règles d'une classe ; le reste est listé) | non | non |
| Requêtes vers un serveur | oui | oui | oui | oui | oui | oui | non (les salons du multijoueur : oui) | non (les salons du multijoueur : oui) |
| `memorisee` | oui | oui | oui | oui | oui | oui | oui | oui (sauvegarde d'Unreal, `USaveGame`) |
| `memorisee en secret` | non | non | oui | oui (Keychain) | oui (Keystore) | oui (chiffré par Windows) | non | non |
| `essayer` | oui | non | oui | oui | oui | oui | oui | oui |
| Raccourcis clavier | oui | oui | oui | oui | oui (clavier branché) | oui | non | non |
| Vue native écrite à la main | non | non | non | oui (Swift, `sur apple`) | oui (Kotlin, `sur android`) | oui (C#, `sur windows`) | dans une scène 3d (GDScript ou scène Godot, `sur godot`) | dans une scène 3d (C++, acteur `AActor`, `sur unreal`) |
| Modules JavaScript (`utiliser module`) | oui | non | oui | non | non | non | non | non |
| Le moteur Humalis | oui | non | oui | non | non | non | non (Godot dessine) | non (Unreal dessine : Lumen, Nanite) |
| Graphiques, cartes, audio, vidéo, fichiers | oui | oui | oui | oui | oui | oui | non | non |
| Tableaux de données dans une page (`tableau t par 50`) | oui (DuckDB-WASM, sinon en mémoire) | non | oui (de même) | oui (en mémoire, sans Parquet ni SQL) | oui (en mémoire, sans Parquet ni SQL) | oui (en mémoire, sans Parquet ni SQL) | non | non |
| Plusieurs langues | oui | oui | oui | oui | oui | oui | la première langue seulement | la première langue seulement |
| Photo, scanner, Face ID, vibration, signature, hors ligne | oui (vibration : Android) | non | non | oui | oui | non | non | non |
| `en arriere plan` | non | non | non | oui | oui | oui (tâche planifiée) | non | non |
| Plan du site, aperçu de partage | oui | oui | non | non | non | non | non | non |
| Jeux : scène, `a chaque image`, touches, manette, sons | oui | non | oui | oui | oui | oui | oui | scènes 3d (module C++ : `a chaque image`, touches, manettes 1 à 4, sons placés, séquences ; 2d refusée → Godot) |
| Jeux, niveau 2 : caméra, tuiles de Tiled, animation, particules, `deplacer`, `rebondir`, doigts, vibration | oui | non | oui | oui | oui | oui | oui (vibration de la manette) | non (2d refusée → Godot) |
| Jeux, niveau 3 : la 3d (modèles glTF, caméra, lumières, matériaux, souris, son placé) | oui | non | oui | oui | oui | oui | oui | oui (glTF par Interchange + Nanite, PBR complet, projecteur et panneau lumineux, ciel et brouillard, rendu réaliste Lumen et LUT, mise au point, lumière indirecte, reflets, eau, vent, terrain, décors `.hscene`, animations des modèles, séquences filmées par `humalis filmer`) |
| Jeux, niveau 4 : la physique (Jolt : masse, rebond, gravité, véhicule, personnage, rayon, caméra qui ne traverse pas les murs) | oui | non | oui | oui | oui | oui | oui | oui (Chaos : corps, véhicules du greffon ChaosVehicles, personnages, rayons, caméra qui ne traverse pas les murs) |
| Carte graphique | oui (WebGPU, sinon le processeur) | non | oui (WebGPU, sinon le processeur) | oui (Metal) | oui (OpenGL ES 3.1, sinon le processeur) | oui (sur le processeur) | non | non |
| Vision par ordinateur (OpenCV 5.1.0) | oui (WebAssembly) | non | oui (WebAssembly) | oui (framework OpenCV) | oui (SDK Android NDK) | oui (DLL toute prête) | non | non |

Le serveur (`--cible serveur`) se produit à part, depuis le bloc `serveur`. La cible `godot` produit un jeu pour Godot : voir [la partie 42](#42-les-jeux-dans-godot). La cible `unreal` produit un projet Unreal Engine 5.9 pour une scène 3d : voir [la partie 44](#44-les-scènes-3d-dans-unreal-engine-5).

### L'application Android

`--cible android` écrit du Kotlin lisible : chaque page est une fonction Compose,
ses variables sont des états, ses événements des fonctions qui attendent le serveur
sans bloquer l'écran. La navigation passe par Navigation Compose, et le bouton
retour d'Android revient à la page d'avant. Les icônes sont celles du web.

```sh
humalis compile taches.humalis --cible android --sortie taches-android --serveur https://api.monsite.fr
```

- Les valeurs `memorisee` restent sur l'appareil ; `memorisee en secret` et la session
  passent par un coffre chiffré par le Keystore d'Android.
- Depuis l'émulateur, l'ordinateur s'appelle `10.0.2.2` : un serveur lancé sur
  `http://localhost:3000` y est appelé tout seul. Sinon, seul `https://` est permis.
- Les onglets de l'application sont une barre en bas de l'écran. À la racine d'un onglet, le retour
  ramène à l'onglet d'avant ; depuis le premier, il quitte l'application. Sur iPhone, dans une page
  dessinée, glisser depuis le bord gauche fait de même.
- L'icône se tire du `logo` du site (un PNG) : un fond qui va jusqu'au bord, et le dessin au milieu.
  Chaque téléphone la découpe à sa forme, et Android 13 peut la montrer aux couleurs du thème.
- L'application publiée (`gradle bundleRelease`) ne garde que le code et les images qu'elle emploie.
  Les erreurs disent toujours leur ligne Humalis. `-Phumalis.alleger=non` garde tout, pour comparer.

Tout le langage passe sur Android, comme sur Apple :

- **Langues et polices** : l'application démarre dans la langue de l'appareil si le site
  l'a ; `selecteur de langue` et `changer langue par …` la changent. Les polices du thème
  livrées en `.ttf` ou `.otf` sont chargées.
- **Navigation** : les sous-pages se montrent dans leur page parente, et un lien vers une
  ancre (`carte#desserts`) descend jusqu'à elle. `liens profonds "magasin"` ouvre
  l'application par `magasin://produit/42` ; avec `et domaine "…"`, les liens `https://`
  l'ouvrent aussi : compile avec `--empreinte` (l'empreinte SHA-256 du certificat, donnée
  par `keytool -list -v`) et publie le fichier écrit dans `a-publier-sur-le-site/`.
- **Appareil** : `photo dans …`, `scanner code dans …`, `position dans …`,
  `verifier identite` (l'empreinte, le visage ou le code de l'appareil), `vibrer` et
  `signature dans …`. Chaque permission est demandée la première fois qu'elle sert.
- **Fichiers** : `fichier "…" dans …` ouvre le sélecteur du système, `envoyer fichier …`
  suit sa progression, `telecharger bon de …` et `telecharger … en csv` ouvrent ou
  partagent le fichier.
- **Médias** : les graphiques gardent les couleurs, les graduations et la table « Voir les
  données » du web ; les cartes montrent les tuiles d'OpenStreetMap et leur attribution ;
  le son et la vidéo passent par le lecteur d'Android, sans démarrer seuls.
- **Compte** : invitations, rôles et champs du compte, choix du mot de passe par le lien
  reçu, connexion avec Google ou Apple, paiement (la page de paiement s'ouvre dans le
  navigateur), `demander a ia`, dont la réponse s'écrit au fil de l'eau, et
  `activer notifications`, par Firebase Cloud Messaging (voir « Les notifications »).
- **Temps réel et hors-ligne** : `en direct`, `avec hors ligne`, les envois `… hors ligne`
  (gardés sur l'appareil, envoyés dans l'ordre au retour du réseau) et `en arriere plan :`
  (lancé par le système environ tous les quarts d'heure, quand le réseau est là).
- **Mouvement et clavier** : les animations d'entrée et `effet leve` suivent le réglage
  « supprimer les animations » de l'appareil. Une liste `avec deplacement` se réordonne
  par un appui long puis en glissant ; TalkBack propose « Monter » et « Descendre ».
  Avec un clavier branché, les raccourcis de la page marchent. `menu de l'application`
  devient le menu « ⋮ » en haut de l'application, avec ses raccourcis.
- **Composants natifs** : `actualiser en tirant` devient le geste de tirer la page vers
  le bas, `action en glissant` fait glisser la ligne vers la gauche, `menu d'options`
  s'ouvre au toucher prolongé (TalkBack propose aussi ces actions) et `etat vide` montre
  son icône au milieu.
- **Formes de l'application** (voir « Les formes propres aux applications ») : le widget
  (Glance, actualisé par WorkManager et quand on quitte l'application ; dans une application
  dessinée, il suit le CSS du projet, en clair et en sombre), le partage reçu,
  les fichiers ouverts, les raccourcis de l'icône, la tuile des réglages rapides, le
  clavier, l'activité en direct (une notification « en cours » avec sa progression, mise
  en avant sur Android 16) et les boutons des notifications. Les pages `sur montre`
  forment un module Wear OS (`montre/`) et les pages `sur tele` un module Android TV
  (`tele/`), menés au doigt ou à la télécommande. Les commandes vocales passent par les
  App Actions de l'assistant Google, qui ne prend pas de réponse à dire : l'application
  s'ouvre, affiche la phrase et la lit. La recherche du système range les fiches dans
  AppSearch, que le lanceur montre ou non. Android Auto montre la liste ; Google doit
  autoriser l'application avant de la publier.
- **Sources** : une source à clé secrète passe par la passerelle du serveur, avec la
  session ; la clé ne part jamais avec l'application.

Le CSS se traduit en Compose, règle par règle, quand une règle vise une classe
(`.carte { … }`) : fond, couleur, taille et graisse du texte, marges et remplissage,
bordure, arrondi, ombre, largeur, écart entre les enfants. Une feuille
`utiliser style "./android.css" sur android` ne vaut que pour Android.

### L'application Windows

```sh
humalis compile boutique.humalis --cible windows --sortie boutique-windows --serveur https://api.monsite.fr
cd boutique-windows
dotnet build
dotnet publish -c Release -r win-x64
```

Le dossier produit est un projet .NET 10 en C# et WPF, lisible, à ne pas modifier à
la main. `dotnet publish` donne un seul fichier `.exe` qui contient .NET (avec ses bibliothèques
natives à côté, si le programme en a) : rien à installer sur le PC (`-r win-arm64` pour un PC à processeur ARM). La construction
marche aussi sur un Mac ou sous Linux ; seul le lancement demande Windows 10 ou 11.

Si le programme optimise, calcule avec des formules, voit, transcrit ou lance une IA sur l'appareil,
il lui faut un moteur écrit en C ou en C++. Tu n'as rien à construire : ni Visual Studio, ni CMake.
À la compilation, Humalis télécharge la bibliothèque (DLL) déjà construite, et seulement celle dont
ton programme a besoin :

| Ton programme | La bibliothèque | Moteur |
|---|---|---|
| `optimiser :`, `affecter` | `humalis-optim.dll` | HiGHS |
| `planifier tournees`, `planifier emploi du temps`, les contraintes logiques (`tous differents`, `si … alors`) | `humalis-ortools.dll` | Google OR-Tools |
| `formule`, `derivee de`, `primitive de`… | `humalis-symbolique.dll` | SymEngine |
| `codes qr dans`, `objets dans`, `bords de`… | `humalis-vision.dll` | OpenCV |
| `ia … avec le modele "….gguf"` | `llama_humalis.dll` et ses deux variantes | llama.cpp |
| `ia … avec le modele "….onnx"` | `onnx_humalis.dll` | ONNX Runtime |
| `transcrire` avec un modèle | `whisper_humalis.dll` et ses deux variantes | whisper.cpp |
| une texture `.ktx2` | `textures_humalis.dll` | Basis Universal |

- Chaque fichier est vérifié par son empreinte SHA-256, au téléchargement puis à chaque compilation,
  et gardé dans le cache de Humalis : la fois suivante, la connexion n'est plus nécessaire. Une
  empreinte fausse ou une connexion absente arrête la compilation avec une phrase claire.
- Le projet reçoit les DLL pour x64 et ARM64, avec leurs licences (`natif/dll`). `dotnet build` et
  `dotnet publish` mettent à côté du `.exe` celles de l'architecture construite, et l'installateur
  `.msi` les emporte : garde-les à côté du `.exe`, l'application ne les cherche que là.
- Elles ne demandent que Windows 10 ou 11 : aucun « Visual C++ Redistributable » à installer chez
  ceux qui utilisent ton application.
- `HUMALIS_DLL_WINDOWS` change leur provenance : une adresse `https://…` ou un dossier à toi, qui
  contient les mêmes fichiers. `HUMALIS_HORS_LIGNE=1` interdit tout téléchargement.
- Pour les construire toi-même, compile avec `HUMALIS_DLL_WINDOWS=a-la-main` : le `LISEZMOI.md` du
  projet dit où est le CMake de chacune et où poser le résultat.

- L'apparence suit Windows 11 (thème Fluent), en clair ou en sombre comme le système ;
  `changer theme par sombre` change ce choix, et il est gardé.
- Une page à la fois, avec un bouton Retour, `Alt+←` et le bouton arrière de la souris.
- Le serveur Humalis est appelé avec la même session que l'application Apple : le jeton
  est gardé chiffré par Windows, lisible seulement par la personne connectée à la
  session Windows. `memorisee` va dans `%LOCALAPPDATA%`.
- Plusieurs langues : le sélecteur, `changer langue`, et les nombres, prix et dates
  écrits à la façon de la langue choisie, qui est gardée sur le PC.
- Graphiques, cartes (tuiles d'OpenStreetMap, ou d'un autre fournisseur avec `tuiles`),
  audio et vidéo avec leur transcription, codes QR, images SVG, choix et envoi de
  fichiers, `sous page`, ancres et onglets de l'application.
- `partager …` copie le texte (et le lien) dans le presse-papiers.
- `en direct` : la liste se relit quand le serveur annonce un changement, tant que la
  page est ouverte.
- Les animations et les effets de survol ne se dessinent pas encore ; la compilation
  le dit.
- Ce que Humalis ne sait pas encore faire s'écrit en C# : `utiliser composant "Carte" sur
  windows "./natif/Carte.cs"`, avec ses bibliothèques NuGet (`paquet windows "…" version
  "…"`) ; voir « Une vue native écrite à la main ».
- `payer total pour r` ouvre la page de paiement dans le navigateur ; de retour
  dans l'application, la page relit ses données, et la fiche payée apparaît.
- IA et agents : `demander a ia` (simple, nommée, `comme <donnee>`, `avec l'image …`), `classer`,
  `les N plus proches`, `parler a agent` (flux, cartes d'accord WPF, reprise après décision,
  rechargement), `ia … sur l'appareil` (llama.cpp `.gguf` et ONNX Runtime `.onnx` par P/Invoke,
  téléchargement borné vérifié SHA-256, repli serveur), agents de l'appareil, `transcrire`
  (décodage local et whisper.cpp par P/Invoke) et `lire a voix haute`.
- Pas encore sur Windows : connexion avec Apple, invitations,
  notifications envoyées par le serveur. La compilation s'arrête et dit quelle ligne en a besoin.

Les formes propres aux applications marchent sans rien installer : l'application s'inscrit
dans Windows à chaque lancement, pour la personne connectée, sans droits d'administrateur
(installée par le Microsoft Store, c'est son paquet qui le fait : voir « Par le Microsoft Store »).
Elle ne se lance qu'une fois : un fichier ouvert, un clic droit ou un bouton de notification
est passé à la fenêtre déjà ouverte.

- `page "…" dans la barre du systeme` : une icône dans la zone de notification. Un clic
  ouvre la page dans une petite fenêtre près de l'icône ; le clic droit propose Ouvrir et
  Quitter. Fermer la fenêtre de l'application la cache, sans l'arrêter. `et nombre reste` pose
  la valeur dans une pastille sur l'icône, et dans son aide.
- `raccourcis de l'icone` : la liste de raccourcis (Jump List) du bouton de la barre des tâches.
- `quand on ouvre un fichier` : l'application apparaît dans « Ouvrir avec » pour ces
  extensions. Windows 10 et 11 laissent la personne choisir l'application par défaut.
- `lancer au demarrage de l'ordinateur` : visible dans le Gestionnaire des tâches
  (« Applications de démarrage ») ; `avec discret`, seulement dans la zone de notification.
- `quand l'utilisateur touche "…" dans une notification` : les notifications de Windows
  avec leurs boutons ; un bouton répond sans ouvrir la fenêtre.
- `menu clic droit` : le clic droit de l'Explorateur. Sous Windows 11, la commande est sous
  « Afficher d'autres options » (ou Maj+F10), comme pour toute application non empaquetée.
- `quand on partage vers l'application` : le panneau « Partager » de Windows n'ouvre pas
  encore l'application. Elle est dans « Envoyer vers »
  du clic droit : `partage.fichier` est le chemin du fichier, `partage.texte` le texte d'un
  `.txt`, `partage.lien` l'adresse d'un raccourci Internet. La compilation le rappelle.

Désinstallée par les Paramètres de Windows, l'application retire elle-même ce qu'elle a inscrit.
Sans installateur, `Application.exe --desinstaller` le fait : à lancer avant de supprimer le
fichier `.exe`.

Sans signature de code, Windows affiche un avertissement (SmartScreen) au premier
lancement : « Informations complémentaires », puis « Exécuter quand même ».

### Le moteur de rendu de Humalis

Le site web est produit par le moteur de Humalis : c'est le défaut.

```sh
humalis compile site.humalis --cible web --sortie site
```

Chaque page est un fichier HTML déjà écrit par le compilateur, qu'un petit
script reprend sans le reconstruire. Quand une variable change, seul ce qui la
lit change. `humalis developper` et `humalis tester` s'en servent aussi. Ce que le
moteur ne sait pas encore faire est dit à la compilation, avec sa ligne.

L'application de bureau prend aussi les pages du moteur, une par adresse. Une valeur
`memorisee en secret` est gardée dans le coffre de l'ordinateur par le moteur.

Un module (`utiliser module`) n'est chargé que par les pages qui s'en servent. Il
peut monter ce qu'il veut dans l'élément qu'il reçoit : un dessin, une bibliothèque, un
élément personnalisé du navigateur. Tout ce qui s'affiche après le chargement (ce qui vient du serveur,
un composant) n'est pas dans le HTML de départ.

Un clic fait avant que la page soit prête n'est pas perdu : il est rejoué dès
qu'elle l'est.

`pour chaque t dans taches avec animation :` fait glisser les lignes quand la
liste change, et apparaître en fondu celles qui arrivent (sauf si la personne a
demandé moins d'animations). Cela marche sur le web : ailleurs, le compilateur le dit et les lignes changent sans glisser.

#### Le temps réel

`en direct` garde une page à jour quand le serveur change :

```humalis
page "commandes" :
    variable commandes = []
    titre "Commandes"
    quand la page se charge :
        envoyer requete vers "commandes" dans commandes en direct
```

Une commande créée ailleurs apparaît seule, sans recharger. Le serveur annonce
seulement « ça a changé » : la page relit ensuite la route normale, avec ses droits,
donc rien de privé ne passe par ce canal. Cela marche sur le web, sur le bureau, sur Apple, sur Android et sur Windows. Après une
coupure, la page se reconnecte seule et rattrape ce qui a changé. Les pages statiques
lisent la liste une fois, et la compilation le dit.

Avec une base PostgreSQL, tu peux lancer plusieurs exemplaires du serveur : un
changement reçu par l'un est annoncé par tous. Sans PostgreSQL, garde un seul
exemplaire. Les changements rapprochés sont regroupés, et les pages ne relisent
pas toutes au même instant.

#### Lire le serveur à la construction

Pour que les pages publiques portent déjà leur contenu dans le HTML, indique
l'adresse de ton serveur dans `humalis.projet.json` :

```json
{ "principal": "site.humalis", "moteur": "humalis", "lireServeur": "https://api.monsite.fr" }
```

Rien n'est lu si tu ne le demandes pas. Quatre règles s'appliquent toujours :

- seules les routes `tout le monde peut lire` sont lues, jamais une page réservée ;
- la lecture se fait comme un visiteur anonyme : ni clé, ni cookie ;
- tout ce qui vient du serveur est écrit comme du texte, jamais comme du code ;
- l'adresse est en https, et une redirection n'est pas suivie.

Pour une `source`, nomme chaque route publique : `"lireSources": ["api/produits"]`.
Une source qui envoie une clé n'est jamais lue.

Une donnée retirée du serveur reste dans le HTML jusqu'à la prochaine construction :
reconstruis le site après une suppression importante.

## 34. Capturer les erreurs de l’application

Placez cette forme en haut du fichier. Le bloc reçoit l’erreur :

| Valeur | Ce qu’elle contient |
|---|---|
| `erreur.message` | le message |
| `erreur.type` | le nom de l’erreur (`TypeError`…), ou `Erreur` s’il n’est pas connu |
| `erreur.ligne` | la ligne Humalis (`boutique.humalis:12`) |
| `erreur.pile` | la pile, en texte |
| `erreur.appels` | la pile en liste, l’appel le plus récent d’abord : `fichier`, `fonction`, `ligne` et `du_projet` (vrai pour votre code) ; vide si la pile n’est pas lisible |
| `erreur.page` | la page ou la route |
| `erreur.version` | la version de l’application |
| `erreur.date` | l’instant de l’erreur, pas celui de l’envoi |
| `erreur.plateforme` | `web`, `ios`, `android`, `bureau` ou `serveur` |

```humalis
quand une erreur arrive :
    envoyer requete vers "https://erreurs.exemple.fr/v1/envoi" avec message = erreur.message et pile = erreur.pile
```

La capture écoute les erreurs natives de chaque cible. Les erreurs fatales Android et les exceptions Apple (`NSException`) sont enregistrées puis envoyées au lancement suivant, avec leur date et leur pile ; un signal fatal natif Apple (`SIGTRAP`, `SIGABRT`…) retient le numéro du signal, l’instant et la dernière ligne Humalis connue (sans la pile complète des appels natifs). Le serveur accepte la même forme dans `serveur "api" :`. Les envois HTTPS expirent après trois secondes, leurs échecs sont absorbés et une même erreur est limitée à trois rapports par minute. Les mots de passe, les secrets, les jetons (`Bearer`, JWT, cookies), les identifiants dans une adresse, les paramètres d’URL et le contenu des formulaires ne sont pas envoyés ; le nom du dossier personnel (`/Users/…`, `/home/…`, `C:\Users\…`) est masqué.

### Un système qui demande une clé

La plupart des systèmes de suivi demandent une clé. Elle se lit dans le `.env` du serveur, comme celle d’une source ; l’adresse peut s’y lire aussi :

```humalis
quand une erreur arrive :
    jeton secret depuis l'environnement "ERREURS_CLE"
    envoyer requete vers l'environnement "ERREURS_ADRESSE" avec message = erreur.message et pile = erreur.pile

serveur "api" :
    quand une erreur arrive :
        jeton secret depuis l'environnement "ERREURS_CLE"
        envoyer requete vers l'environnement "ERREURS_ADRESSE" avec message = erreur.message et pile = erreur.pile
```

- La clé part dans l’en-tête `Authorization` (`Bearer …`). `dans l'entete "X-Cle"` la met dans un autre en-tête, `dans le parametre "key"` dans l’adresse. Elle vaut pour chaque requête du bloc.
- Changer de système, c’est changer le `.env`, sans recompiler. Sans adresse, sans clé ou avec une adresse qui n’est pas en HTTPS, rien ne part, et le serveur le dit au démarrage.
- Les pages et les applications ne gardent jamais la clé : elles envoient leur rapport à leur serveur (`POST /humalis/erreurs`), qui ajoute la clé et refait la requête écrite. Il ne reçoit que les champs de l’erreur, jamais une adresse ni un en-tête : il ne relaie rien d’autre. Un rapport pèse au plus 16 ko ; une même adresse en envoie au plus 30 par minute.
- Dans un projet en services, c’est le service des comptes qui reçoit ces rapports.
- Sans serveur dans le projet, une clé secrète ou une adresse du `.env` est refusée à la compilation.
- `jeton public "…"` reste possible pour une clé faite pour être vue : elle part de l’application elle-même.

Les deux variables se déclarent dans le `.env` du serveur (`.env.exemple` les liste).

### Parler le format de son système de suivi

Chaque système attend sa propre forme de rapport. Préparez les morceaux avec `calcul`, puis envoyez-les : une valeur peut être une fiche (`fiche avec …`), une liste (`[…]`), un nombre, `vrai` ou `faux`, `identifiant unique` ou `maintenant`. `transformer … avec …` réécrit chaque appel de la pile.

```humalis
quand une erreur arrive :
    jeton secret depuis l'environnement "ERREURS_CLE" dans l'entete "X-Cle"
    calcul pile = transformer erreur.appels avec (appel donne (fiche avec fichier appel.fichier et fonction appel.fonction et ligne appel.ligne et app appel.du_projet))
    calcul exception = fiche avec type erreur.type et message erreur.message et pile pile
    calcul evenement = fiche avec id identifiant unique et date erreur.date et niveau "erreur" et exception exception
    envoyer requete vers l'environnement "ERREURS_ADRESSE" avec version = 1 et plateforme = erreur.plateforme et evenements = [evenement]

serveur "api" :
    donnee note :
        titre : texte
    route "notes" :
        tout le monde peut lire note
```

`inverse de …` retourne une liste, pour un système qui veut l’appel le plus ancien d’abord :

```humalis
quand une erreur arrive :
    calcul cadres = inverse de (transformer erreur.appels avec (appel donne (fiche avec filename appel.fichier et function appel.fonction et lineno appel.ligne et in_app appel.du_projet)))
    calcul exception = fiche avec type erreur.type et value erreur.message et stacktrace (fiche avec frames cadres)
    envoyer requete vers "https://erreurs.exemple.fr/v1/envoi" avec timestamp = erreur.date et level = "error" et release = erreur.version et exception = (fiche avec values [exception])
```

- Une valeur envoyée vient seulement de l’erreur, de ce que vous écrivez, de `identifiant unique` ou de `maintenant`. Une variable de page, un champ, une source ou la personne connectée sont refusés dès `verifier`, même cachés dans un calcul ou au fond d’une fiche. Un nom comme `mot_de_passe`, `secret` ou `jeton` est refusé à tous les niveaux.
- Un calcul lit les calculs écrits avant lui. `identifiant unique` y est tiré une seule fois par erreur.
- Avec une clé secrète, l’application n’envoie toujours que les champs de l’erreur : c’est le serveur qui construit le rapport. Il vérifie chaque champ, garde au plus cent appels et n’accepte ni date future ni date de plus de trente jours.
- Le même bloc s’écrit dans `serveur "api" :` (un serveur autorise en plus l’interpolation directe `"{erreur.message}"` et les noms `authorization` et `contenu` au premier niveau). Un paquet (`utiliser paquet`) ne peut pas déclarer `quand une erreur arrive` ni de bloc `serveur`, et un seul `quand une erreur arrive` est accepté par projet. Les variables internes réservées du serveur (`DATABASE_URL`, `JWT_SECRET`, etc.) sont refusées.
- Sur le relais (`POST /humalis/erreurs`), le limiteur est appliqué avant la lecture du corps, regroupe les adresses IPv6 par `/64`, refuse les requêtes `Sec-Fetch-Site: cross-site` et les origines non autorisées quand `CORS_ORIGINS` est réglé, déduplique une même erreur (3 par minute), applique un plafond global (120 par minute) et borne la taille sortante à 256 ko. Un `transformer` ne peut pas être imbriqué dans un autre.

### Traitement avant les routes (`avant chaque requete`)

Dans un serveur, `avant chaque requete :` (ou `avant chaque requete vers "commandes" :` pour une seule route) s’exécute **après** la sécurité d’Astratra (en-têtes, CORS, limiteur de débit, etc.) et **avant** les routes du serveur. Il lit `requete.entete "…"`, `requete.adresse` et `requete.methode`, peut écrire au journal ou refuser la requête avec un statut HTTP entre 400 et 599 (`refuser avec 426 "Mettez l'application à jour"`).

```humalis
serveur "boutique" :
    avant chaque requete :
        si requete.entete "x-version" est "1" :
            refuser avec 426 "Mettez l'application à jour"
```

### File d’attente persistante (`en file d'attente`)

Dans un événement du serveur (`quand commande est creee :`, une action, une tâche), `en file d'attente avec N essais :` enregistre le travail en base (il survit au redémarrage et ne s’exécute qu’une seule fois même avec plusieurs exemplaires du serveur). En cas d’erreur, il est réessayé jusqu’à `N` fois avec une attente croissante ; un échec définitif est écrit au journal.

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

### Unicité et index (`unique`, `index sur`)

Dans une donnée du serveur, `unique` à la fin d’un champ garantit qu’aucun doublon ne peut être créé ou modifié (la base crée un index unique et tout doublon, même concurrent, est refusé avec le statut HTTP `409`). `index sur a et b` crée un index simple ou composé sur les champs nommés.

```humalis
serveur "boutique" :
    donnee commande :
        statut : texte
        cree_le : date
        email : texte unique
        index sur statut et cree_le
```

### Chiffrer un champ en base (`en secret`)

Ajoutez `en secret` à la fin d’un champ (`numero : texte en secret`) pour le chiffrer automatiquement en base via le coffre d’Astratra (`ENCRYPTION_KEY`) et le déchiffrer à la lecture. Le compilateur refuse de chercher, filtrer, trier, rendre unique ou indexer sur un champ `en secret`.

```humalis
serveur "boutique" :
    donnee client :
        nom : texte
        numero : texte en secret
```

### Réglages du `.env` pour la production et le développement

- `HUMALIS_BASE_CONNEXIONS=20` : règle la taille du pool de connexions PostgreSQL, MySQL ou MariaDB.
- `DATABASE_URL_LECTURE=…` : dirige les lectures vers une copie en lecture, tout en renvoyant vers la base principale toute personne qui vient d’écrire.

## 35. Enregistrer et recadrer des médias

Dans un événement, déclarez une variable de fichier avec `rien`, puis utilisez :

```humalis
page "memo" :
    titre "Mémo"
    variable note = rien
    variable clip = rien
    variable facture = rien
    variable photo = rien
    bouton "Audio"
    quand l'utilisateur clique sur "Audio" :
        enregistrer audio dans note
    bouton "Vidéo"
    quand l'utilisateur clique sur "Vidéo" :
        enregistrer video dans clip
    bouton "Document"
    quand l'utilisateur clique sur "Document" :
        scanner document dans facture
    bouton "Recadrer"
    quand l'utilisateur clique sur "Recadrer" :
        recadrer photo
```

Le résultat est un fichier comme celui de `photo dans photo` : il peut être affiché et envoyé au serveur. L’annulation conserve la valeur précédente. L’enregistrement et le recadrage fonctionnent sur le web, le bureau, Apple, Android et Windows. Le scan de document existe sur Apple et Android ; les autres cibles refusent la compilation.

Chaque enregistrement ouvre un écran avec la durée, Démarrer, Arrêter, la réécoute, Recommencer, Valider et Annuler. Selon la cible :

- **Apple** : le son est un fichier `.m4a`, la vidéo un `.mov` en H.264. Le micro et la caméra sont déclarés dans le projet seulement s’ils servent. `scanner document` emploie le scanner de l’iPhone et de l’iPad ; sur Mac, qui n’en a pas, la personne choisit des images ou un PDF.
- **Android** : le son est un `.m4a`, la vidéo un `.mp4` (CameraX). `scanner document` emploie le scanner de Google, qui demande les services Google Play à jour ; sans eux, la personne lit un message clair.
- **Windows** : le son est un `.m4a`, la vidéo un `.mp4`, sans paquet MSIX. Si la personne refuse le micro ou la caméra aux applications de bureau, dans Paramètres, Confidentialité, elle lit un message clair.

Un document scanné est toujours un PDF ; `facture.apercu` montre l’image de sa première page.

### Enregistrer la voix sans fenêtre

Pour un bouton « micro » à côté d'un champ, un écran entier est de trop. Écrivez **`sans fenetre`** : le bouton de
la page suffit.

```humalis
page "message" :
    titre "Message"
    variable note = rien
    bouton "Parler"
    si un enregistrement est en cours :
        texte "Je t'écoute…"
    quand l'utilisateur clique sur "Parler" :
        si un enregistrement est en cours :
            arreter l'enregistrement
        sinon :
            changer note par rien
            enregistrer audio dans note sans fenetre
            si note n'est pas rien :
                afficher "Message enregistré."
```

- La suite de l'événement attend la fin : la ligne d'après a le fichier. Il s'envoie comme un fichier choisi
  (`envoyer fichier note vers …`).
- `arreter l'enregistrement` finit et rend le fichier ; `si un enregistrement est en cours :` (ou `n'est pas en cours`)
  change la page pendant ce temps. Un seul enregistrement à la fois, dix minutes au plus.
- `annuler l'enregistrement` jette tout : la variable ne change pas, rien n'est gardé ni envoyé.
- `onde du micro` dessine la voix pendant l'enregistrement ou la dictée, avec le temps qui passe. Le reste du temps, elle
  ne prend aucune place. Elle est dessinée sur toutes les cibles.
- Micro refusé, ou rien d'enregistré : la variable ne change pas, et la personne lit pourquoi si le micro est refusé.
  Quitter la page jette l'enregistrement et éteint le micro.
- Le micro ne s'ouvre que sur un geste de la personne : jamais à l'ouverture de la page, ni par une minuterie.
- **Cibles** : le web, le bureau, Apple (iPhone, iPad, Mac), Android et Windows, avec les mêmes règles. Le fichier est
  un `.m4a` sur les trois dernières. Sur un téléphone, un appel qui arrive ou l'application qui passe derrière finit
  l'enregistrement, et le fichier est rendu. Les jeux refusent la phrase, avec sa ligne.

```humalis
page "message" :
    titre "Message"
    variable note = rien
    bouton "Parler"
    quand l'utilisateur clique sur "Parler" :
        enregistrer audio dans note sans fenetre
    si un enregistrement est en cours :
        onde du micro
        bouton "Jeter"
        quand l'utilisateur clique sur "Jeter" :
            annuler l'enregistrement
```

### Dicter dans un champ

Un bouton « micro » écrit ce que la personne dit, **au fil de sa voix**. Écrivez **`dicter dans champ "…"`**.

```humalis
page "message" :
    titre "Message"
    champ texte long "Message"
    si la dictee est possible :
        bouton "Micro"
    si une dictee est en cours :
        texte "Je t'écoute…"
    quand l'utilisateur clique sur "Micro" :
        si une dictee est en cours :
            arreter la dictee
        sinon :
            dicter dans champ "Message"
```

- **`dicter dans brouillon`** écrit dans une variable. `dicter en anglais dans champ "Message"` choisit la langue ; sans elle, c'est
  celle de l'application, celle que la personne a choisie s'il y en a plusieurs.
- Le texte s'ajoute à la fin de ce qui est écrit. La personne peut corriger ou vider le champ en même temps : ses mots restent, et
  la suite s'ajoute après.
- `arreter la dictee` finit. 30 secondes de silence, dix minutes, la page quittée, l'onglet caché ou, sur un téléphone, l'application
  passée derrière finissent aussi. Ce qui est écrit reste. La ligne d'après s'exécute à la fin.
- `si la dictee est possible :` ne montre le bouton que là où elle marche. Un refus du micro ou une langue absente s'affiche à la
  personne, et passe à `si erreur :` dans un bloc `essayer`.
- Le micro ne s'ouvre que sur un geste, et ne sert qu'à une chose à la fois : enregistrer un son finit la dictée.

**Où va la voix.** Elle reste **sur l'appareil**. Ajoutez **`sinon en ligne`** pour accepter un service extérieur quand l'appareil ne
sait pas faire seul : `dicter dans champ "Message" sinon en ligne`. La compilation vous rappelle alors de le dire dans votre page de
confidentialité.

| | Sur l'appareil | Avec `sinon en ligne` |
| --- | --- | --- |
| iPhone, iPad, Mac | la reconnaissance du système ; la langue s'installe au premier usage à partir de la version 26 | le service d'Apple, sur un appareil plus ancien |
| Android | la reconnaissance du téléphone, s'il l'a (Android 12 et plus) | le service du téléphone, souvent celui de Google |
| Web | Chrome, Edge et Firefox récents, sur ordinateur | le service du navigateur, aussi dans Safari et Chrome sur téléphone |
| Windows | non : la phrase demande `sinon en ligne` | le service de Microsoft ; la personne active « Reconnaissance vocale en ligne » dans les Paramètres |

L'application de bureau Linux, le site statique, le programme en ligne de commande et les jeux refusent la phrase, avec sa ligne.

## 36. Déboguer

### Une erreur montre sa ligne Humalis

Quand une erreur arrive pendant que l’application tourne, elle nomme la ligne de ton fichier, pas une ligne du code produit :

```
Erreur, ligne 12 de boutique.humalis : Cannot read properties of null (reading 'prix')
```

C’est vrai sur chaque cible : la console du navigateur (site et bureau), le terminal du serveur, Logcat sur Android, la fenêtre Sortie de Visual Studio sur Windows, les rapports de plantage et le débogueur sur Apple. Dans `quand une erreur arrive`, `erreur.ligne` donne cette ligne (`boutique.humalis:12`) et `erreur.pile` nomme les lignes Humalis traversées.

### Noter une valeur

`noter` écrit des valeurs dans la console du développement, avec la ligne qui les note :

```humalis
page "panier" :
    variable panier = ["Livre", "Stylo"]
    variable total = 42.5
    bouton "Payer"
    quand l'utilisateur clique sur "Payer" :
        noter panier et total
        noter "Après paiement" et total * 2
```

La console montre `[boutique.humalis:6] panier = ["Livre", "Stylo"] ; total = 42,5`. Un texte entre guillemets s’écrit tel quel. `noter` s’écrit dans un événement, une fonction, un `programme :` ou une action du serveur.

En production, `noter` n’écrit rien : le site construit ne contient plus l’appel, une application Release non plus, et le serveur comme le programme se taisent quand `NODE_ENV` vaut `production`. Pendant le développement, les notes vont dans la console du navigateur, le terminal du serveur, la sortie d’erreur du programme, la console de Xcode, Logcat (étiquette `Humalis`) ou la fenêtre Sortie de Visual Studio.

### Le journal

`journal` écrit un événement d’exploitation, **aussi en production** : ce qu’on relit plus tard pour comprendre ce qui s’est passé. Quatre niveaux, du plus fin au plus grave :

```humalis
programme :
    journal a partir de information
    variable stock = 3
    variable jeton_api = "tok-123"
    journal detail "Réglages lus"
    journal "Commande validée" avec stock
    journal avertissement "Stock bas" avec stock et jeton_api
    journal erreur "Paiement refusé"
```

- `journal "…"` écrit une information ; `avertissement`, `erreur` et `detail` se disent juste après le mot. Les valeurs viennent après `avec`, chacune avec son nom, comme pour `noter`.
- Chaque ligne porte l’heure, le niveau, le message, les valeurs et la ligne Humalis : `2026-12-01T22:14:03.120Z AVERTISSEMENT Stock bas ; stock = 3 ; jeton_api = «masqué» [caisse.humalis:7]`.
- Le journal écrit `«masqué»` pour les valeurs dont le nom désigne un mot de passe, un jeton, une clé ou un secret (`mot_de_passe`, `jeton_api`, `cle`…), y compris dans les fiches et les listes de fiches sur toutes les cibles.
- Programme et serveur : information et détail sur la sortie standard, avertissement et erreur sur la sortie d’erreur.

Le seuil et le format se règlent dans le bloc `programme :`, ou juste sous `serveur … :` :

```humalis
serveur "boutique" :
    journal a partir de avertissement
    journal en json
    donnee commande :
        total : nombre
    route "commandes" :
        seul admin peut lire commande
        seul admin peut modifier commande
        seul admin peut faire "valider" sur commande :
            journal "Commande validée" avec commande.total
```

- Sans réglage, le journal écrit à partir d’`information` en production (`NODE_ENV=production`), et tout pendant le développement.
- La variable `HUMALIS_JOURNAL` (`detail`, `information`, `avertissement`, `erreur`) l’emporte sur le seuil écrit dans le fichier : on voit le détail d’un serveur sans le redéployer.
- `journal en json` écrit une ligne JSON par événement (`moment`, `niveau`, `message`, `ligne`, puis les valeurs), pour un outil de collecte. Le serveur y ajoute `requete`, le numéro de la requête en cours ; sa ligne lisible passe par `createLogger` de `@astratra/core`.

Dans les applications, `journal` s’écrit dans un événement ou une fonction, comme `noter` : la console du navigateur (information et plus dans le site construit), Console.app sur Apple (sous-système : l’identifiant de l’application), Logcat sur Android (étiquette `Humalis`), et sur Windows la fenêtre Sortie plus un fichier par jour dans `%LOCALAPPDATA%\<application>\journal` (les sept derniers jours gardés). Sur une carte, il passe par le journal d’ESP-IDF.

### La documentation de l’API

`humalis compile … --cible serveur` écrit toujours `openapi.json` (OpenAPI 3.1) à côté du serveur : chaque route, ce qu’elle lit et écrit, chaque action (`peut faire "…"`), chaque paiement et résumé, `/sante` et la connexion. Les champs viennent des données (types, bornes, champs décidés par le serveur), et chaque opération dit qui peut l’appeler, d’après les règles écrites. Les commentaires `#` collés au-dessus d’une `route`, d’une `donnee` ou d’une action deviennent leur description, y compris dans les fichiers du projet chargés par `utiliser fichier` :

```humalis
serveur "boutique" :
    documentation de l'api
    # Un article du catalogue.
    donnee article :
        nom : texte
        prix : nombre entre 0 et 1000
    # Le catalogue : tout le monde le lit, seul un admin le change.
    route "articles" :
        tout le monde peut lire article
        seul admin peut modifier article
```

- Le serveur produit et `humalis lancer` servent le document (`GET /openapi.json`) et sa page de lecture (`/documentation`) avec `documentation de l'api`. La page est produite sans script ni service extérieur.
- `documentation de l'api pour admin` les réserve aux admins.
- Dans un projet en services, chaque service documenté a ses adresses : `/documentation/catalogue` et `/openapi/catalogue.json` (le nom du service, en minuscules sans accent : `serveur "Catalogue été"` donne `catalogue-ete`), et `/documentation` devient une page d’accueil qui liste les services documentés. Les mêmes adresses servent sous `humalis lancer` et derrière le relais « entree » ; chaque service garde ses droits (`pour admin`). Une autre adresse sous `/documentation/` ou `/openapi/` répond 404.
- Sans la phrase, rien n’est servi : le fichier reste dans le dossier produit, pour qui écrit une autre application.

`humalis documenter` fait la même chose pour un fichier ou un paquet : chaque `fonction` et chaque `type` qui n’est pas `interne`, avec ses paramètres, ses types, ses contrats (`exige que …`, `entre … et …`), ses commentaires `#` et les `test` qui l’appellent, montrés comme exemples.

```bash
humalis documenter paquets/dates-fr
humalis documenter paquets/dates-fr --sortie docs
humalis documenter outils.humalis --json
```

Sans `--sortie`, la page Markdown s’écrit dans le terminal ; `--json` donne la même chose pour un autre outil.

### L’inspecteur

Avec `humalis developper`, un bouton rond en bas à droite de la page ouvre l’inspecteur (ou Alt + Maj + I). Il montre en direct :

- les variables de la page et leur valeur ;
- les requêtes au serveur, avec ce qui est envoyé et la réponse ;
- les droits refusés (réponses 401 et 403) et leur message ;
- les notes et les erreurs.

Chaque ligne citée s’ouvre dans VS Code. L’inspecteur n’existe qu’en développement : il n’entre jamais dans un site produit.

### Le débogueur dans VS Code

L’extension Humalis pour VS Code pose les points d’arrêt dans tes fichiers `.humalis`. Ouvre le fichier, clique dans la marge pour poser un point d’arrêt, puis appuie sur F5 (ou « Humalis : Déboguer ce fichier »). Le programme s’arrête sur la ligne ; tu avances pas à pas, d’une ligne Humalis à l’autre, et tu lis les variables.

Dans `.vscode/launch.json`, `cible` choisit ce qui est débogué :

```json
{
  "type": "humalis",
  "request": "launch",
  "name": "Le serveur",
  "cible": "serveur",
  "programme": "${workspaceFolder}/boutique.humalis"
}
```

- `"web"` : le site, servi par `humalis developper` et ouvert dans Chrome (`"navigateur": "edge"` pour Edge) ;
- `"serveur"` : le serveur, lancé dans Node ;
- `"apple"` : l’application Mac, construite par Xcode et lancée par lldb (avec `"equipe"` pour la signature).

Les variables portent leur nom Humalis : sur le serveur, la fiche d’une action s’appelle `commande`, comme dans ton fichier.

Android et Windows ne se déboguent pas dans VS Code : Windows se débogue dans Visual Studio, Android dans Android Studio.

### Le débogueur de Visual Studio (Windows)

Ouvre le projet produit par `humalis compile --cible windows` dans Visual Studio 2026 (le projet vise .NET 10). Pose le point d’arrêt dans ton fichier `.humalis`, puis lance avec F5. Le programme s’arrête sur ta ligne. F10 passe à la ligne Humalis suivante, F11 entre dans une fonction sur sa première ligne, et le C# produit n’apparaît jamais. Une variable de page montre sa valeur, avec le type « variable Humalis ».

### Le débogueur dans Android Studio

Avec l’extension Humalis pour les IDE JetBrains, Android Studio s’arrête dans tes fichiers `.humalis` :

1. `humalis compile boutique.humalis --cible android --sortie android` produit le projet ;
2. ouvre le dossier `android` dans Android Studio, puis ton fichier `boutique.humalis` (File › Open) ;
3. clique dans la marge d’une ligne d’événement pour poser un point d’arrêt, puis lance « Debug 'app' » sur l’émulateur ou sur le téléphone.

L’application s’arrête sur la ligne. « Step Over » (F8) avance d’une ligne Humalis à la suivante, « Step Into » (F7) entre dans une fonction Humalis appelée par la ligne, et un pas après la dernière ligne d’un événement laisse l’application continuer jusqu’au prochain point d’arrêt : le pas à pas ne montre jamais le code Kotlin produit. La vue Variables montre les variables sous leur nom (`compte = 3.0`, `panier`, `message = "Bonjour"`, les paramètres d’une fonction) et la pile nomme les lignes Humalis traversées (« quandCliqueAjouter — ligne 20 de boutique.humalis »). Les conditions des points d’arrêt marchent comme d’habitude.

Les lignes qui produisent du code (le corps des événements, des fonctions, des minuteries) portent un point d’arrêt ; une ligne vide ou un commentaire n’en porte pas. La construction « debug » du projet inscrit dans chaque classe une strate « Humalis » (JSR-45), d’après la table `app/humalis-lignes.txt` : c’est elle que lit Android Studio. Elle s’ajoute à celle de Kotlin sans la changer : un point d’arrêt posé dans le code Kotlin produit, même dans une fonction `inline`, s’arrête comme d’habitude, en même temps que ceux du fichier `.humalis`. Une construction Release n’en porte pas.

### Le programme C dans lldb ou gdb

Le C produit par `--cible programme --natif` renvoie à ton fichier : chaque ligne qui vient d’une ligne Humalis porte une directive `#line`, et le reste du code produit est caché au débogueur. `make deboguer` construit `programme-debogue`, sans optimisation et avec les informations de débogage :

```sh
humalis compile calcul.humalis --cible programme --natif --sortie calcul-c
cd calcul-c && make deboguer
lldb ./programme-debogue
```

Dans lldb, `b calcul.humalis:7` pose le point d’arrêt et `run` lance le programme. `next` passe à la ligne Humalis suivante, `step` entre dans une fonction Humalis sur sa première ligne, et `frame variable` montre les variables sous leur nom (`prix`, `total`, les paramètres d’une fonction). gdb lit les mêmes informations (`break calcul.humalis:7`, `next`, `step`, `info locals`). Les nombres et les booléens se lisent directement ; une liste ou un texte est une valeur de l’exécution (`HValeur`). Le micrologiciel d’une carte n’a pas encore ces directives.

---

## 37. Mettre en production

`npm start` suffit pour essayer. Pour ouvrir ton application à de vraies personnes, il faut un
serveur qui redémarre seul, une base sauvegardée, du HTTPS et un moyen de mettre à jour sans rien
perdre. Le serveur produit apporte ce qu'il faut ; ce chapitre dit comment t'en servir.

### Avant d'ouvrir

Ce que le serveur répond à chaque adresse (connexion, données, synchronisation, erreurs) est décrit
dans [le protocole du serveur produit](protocole.md), pour qui veut y brancher un autre client.

- La base est réglée : `DATABASE_URL` (PostgreSQL, MySQL, MariaDB ou une base de documents) ou `HUMALIS_BASE` (SQLite). Sans base, les données restent en mémoire et sont perdues à l'arrêt. SQLite convient à un serveur seul ; pour plusieurs exemplaires, une des autres. Avec SQLite, la sauvegarde est une copie du fichier (`sauvegardes/….sqlite`).
- `JWT_SECRET` fait au moins 32 caractères au hasard, et n'est dans aucun dépôt.
- Le pare-feu refuse par défaut un texte envoyé qui contient une balise de script, `javascript:`, `${…}`, `../../../` ou `eval(` ; le refus nomme le champ. Pour un cours d'informatique, un forum technique ou un support où l'on colle du code, règle `HUMALIS_PARE_FEU=adresses` : ces textes s'enregistrent, les injections SQL et les adresses piégées restent refusées.
- `HUMALIS_ADRESSE_SITE` est l'adresse publique du site, en `https://`.
- `npm test` passe : les tests de règles, de sessions et d'attaque (`tests/attaques.test.ts`) sont écrits pour ton programme.
- Le serveur est derrière un relais qui fait le HTTPS, avec `HUMALIS_RELAIS=1` et `HUMALIS_ECOUTE=127.0.0.1`. Il garde alors ses connexions plus longtemps que nginx ou Caddy (130 secondes) : sans `HUMALIS_RELAIS`, un envoi peut recevoir de temps en temps une erreur 502.
- Une sauvegarde tourne chaque nuit, et tu as essayé une restauration au moins une fois.

### Le serveur : un service, un relais, HTTPS

Le dossier `deploiement/` du serveur produit donne des exemples à adapter. Rien ne les lit :
recopie ceux qui te servent.

- `<nom>.service` : le serveur comme service systemd, relancé s'il tombe.
- `Caddyfile` : un relais Caddy devant le serveur, qui demande lui-même le certificat HTTPS.
- `Dockerfile` : une image, si tu préfères un conteneur.

`GET /sante` répond 200 quand le serveur et sa base répondent, 503 sinon. Donne cette adresse au
relais ou à l'orchestrateur : il n'enverra rien à un serveur qui démarre ou qui s'arrête.

À l'arrêt (`SIGTERM` d'un déploiement, ou Ctrl+C), le serveur n'accepte plus de nouvelle requête,
finit celles en cours, puis ferme sa base. `HUMALIS_ARRET_SECONDES` borne cette attente (10 par
défaut) : une écoute `en direct` est fermée à la fin du délai, et la page se rebranche seule.

Si la base redémarre, le serveur ne tombe pas : pendant la coupure `/sante` répond 503 et les
requêtes répondent 500, puis tout repart sans intervention.

### Sauvegarder

```sh
npm run sauvegarde                          # sauvegardes/2026-11-12-03-15-00.jsonl.gz
npm run sauvegarde -- /ailleurs/copie.gz    # à l'endroit choisi
```

Toutes les tables sont lues au même instant, serveur en marche. Le fichier contient les comptes et
leurs mots de passe hachés : copie-le hors du serveur, et chiffré. `deploiement/` donne le service
et la minuterie systemd d'une sauvegarde chaque nuit, qui garde les quatorze dernières.

Pour une très grande base, l'outil de sauvegarde de ta base reste la référence ; les deux se valent
tant que la base tient en quelques gigaoctets.

### Restaurer

```sh
npm run restauration -- sauvegardes/2026-11-12-03-15-00.jsonl.gz
npm run restauration -- sauvegardes/2026-11-12-03-15-00.jsonl.gz --remplacer
```

Arrête le serveur avant. Sur une base neuve, les tables sont créées d'après la sauvegarde : rien
à préparer. La restauration refuse une table qui contient déjà des lignes ; `--remplacer` les vide
d'abord. Elle est tout ou rien : un fichier coupé, une table manquante ou une ligne refusée, et
rien n'est changé. Une ligne de plus de 64 Mo arrête la lecture (`HUMALIS_SAUVEGARDE_LIGNE_MAX`, en
octets, pour un autre plafond) ; sur une base de documents, seuls les index que le serveur crée
lui-même sont repris. La sauvegarde prend toutes les tables de la base : donne au serveur une base
à lui seul.

### Un projet en services

`humalis compile … --cible serveur` écrit un dossier par service et le relais `entree`. Dans l'ordre :

1. Dans le service des comptes, `npm run cles` écrit la clé des jetons : privée (pour lui) et
   publique (pour les autres). Puis, dans chaque service, `npm run cle-service` écrit la paire avec
   laquelle il signe ses appels et ses messages : sa clé privée (`HUMALIS_SERVICE_CLE_PRIVEE`) reste
   dans son `.env`, sa clé publique va dans le `.env` de chacun des autres
   (`HUMALIS_SERVICE_CATALOGUE_CLE=…`). Une clé publique manquante est signalée au démarrage : les
   messages de ce service sont alors refusés. Pour changer une clé sans coupure, voir « Changer de clé ».
2. Dans chaque service : `cp .env.exemple .env`, puis sa base, ses clés, la clé des jetons, l'adresse des services qu'il appelle ou prévient
   (`HUMALIS_SERVICE_CATALOGUE=http://127.0.0.1:3002`…) et `HUMALIS_RELAIS=1`. Chaque service a sa
   base, ses sauvegardes, son `/sante` et son arrêt propre ; il se déploie et se met à jour seul.
3. Le relais `entree` (`cd entree && cp .env.exemple .env && npm start`) donne une seule adresse
   publique : il envoie `/api/produits` au catalogue, `/auth` au service des comptes, et ainsi de suite.
   Les pages, le web et les applications (`--serveur`) ne parlent qu'à lui : une adresse, un cookie,
   pas de CORS. Tu peux prendre le relais de ton choix : la table des chemins est dans
   `entree/LISEZMOI.md`. Son `/sante` répond 200 quand chaque service répond prêt.
   Il ne fait pas le HTTPS : place devant lui le relais qui le fait (Caddy, nginx), et règle alors
   `HUMALIS_RELAIS=1` et `HUMALIS_ECOUTE=127.0.0.1` dans `entree/.env` aussi. Il retrouve l'adresse du
   visiteur dans ce que ce relais a écrit et la donne seule aux services, dont les limites comptent
   ainsi chaque visiteur.

Un message qui n'a pas pu partir attend dans la boîte d'envoi et repart (2 s, 4 s, 8 s… jusqu'à une
heure) : il n'est jamais perdu. Après sept jours d'échecs, chaque nouvel échec est une erreur du
journal. En développement, `humalis developper` vise le relais (port 8080, ou `HUMALIS_SERVEUR`).

### Changer le programme sans perdre de données

Les fiches sont gardées telles qu'elles ont été écrites. Quand la donnée change dans le programme :

- **un champ ajouté** avec `au depart` : les anciennes fiches reçoivent cette valeur au démarrage ;
  sans `au depart`, elles n'ont pas le champ ;
- **un champ renommé** : écris `telephone : texte (avant "tel")`, et les fiches gardent leur valeur ;
- **un champ retiré** : il reste dans la base, mais le serveur ne le renvoie plus : une lecture ne
  rend que les champs de la donnée d'aujourd'hui ;
- **un type qui change**, ou une limite plus stricte : les anciennes valeurs ne sont pas converties ;
  seules les créations et les modifications suivantes sont vérifiées.

Pour savoir où en sont les fiches déjà enregistrées, après `npm run build` :

```sh
npm run verification
```

```
« produit » : 3 fiches, aucune ne suit la donnée.
  - « prix » hors de ses limites (doit être entre 0 et 100) : 1 fiche
  - « stock » sans valeur : 3 fiches
  - « coutAchat » retiré du programme, encore dans la base : 3 fiches
```

Rien n'est changé : le script lit, toutes les tables au même instant, serveur en marche ou non.
`-- --detail` ajoute l'identifiant des fiches. Il rend 1 quand une valeur n'est plus du bon type ou
sort de ses limites : un script de déploiement peut s'arrêter là. Lance-le avant de démarrer le
nouveau serveur, puis après : un champ renommé y est annoncé « repris au prochain démarrage ».

`npm run verification -- --nettoyer` efface de la base les champs retirés du programme, dans une
seule transaction. C'est sans retour : fais une sauvegarde avant. Un champ renommé n'est jamais
effacé.

Fais une sauvegarde avant de déployer un programme qui change ses données.

### Mettre à jour

Recompile avec la nouvelle version de Humalis dans le même dossier (ton `.env`, tes
`node_modules` et tes sauvegardes sont gardés), puis :

```sh
npm install && npm test && npm run build
```

et redémarre le service. `humalis packs --verifier <dossier>` dit si les packs de sécurité du
projet sont en retard. Avec deux exemplaires derrière le relais, mets-les à jour l'un après
l'autre : `/sante` retire du relais celui qui redémarre.

### Plusieurs exemplaires

Avec PostgreSQL, les sessions, les jetons fermés, les envois déjà faits et les tâches planifiées
sont en base : plusieurs exemplaires du même serveur peuvent tourner derrière un relais. Deux
choses sont comptées par exemplaire : les limites de débit, et le volume de pièces jointes par
heure.

### Surveiller

- Le journal du serveur (la sortie du service) dit chaque erreur 500 avec son numéro de requête,
  et sa ligne Humalis quand elle vient de ton programme.
- Humalis n'impose aucun système de surveillance : `quand une erreur arrive`, dans le serveur et en haut du
  fichier pour les pages, envoie chaque erreur au système de ton choix (chapitre 34). Son adresse et sa clé
  se mettent dans le `.env` du serveur.
- `GET /sante` suffit à une sonde extérieure.

### Les secrets

- Changer `JWT_SECRET` déconnecte tout le monde : chacun se reconnecte, rien n'est perdu.
- `ENCRYPTION_KEY` chiffre le coffre des clés et les secrets du code à six chiffres : la perdre
  les rend illisibles. Garde-la hors de la base ; pour la changer, voir « Changer de clé » juste après.
- Les réglages des services (IA, e-mails, paiements, réunions) se changent dans le `.env`, puis un redémarrage.

### Changer de clé

Chaque signature entre services dit sa version, ses algorithmes et ses clés (leurs identifiants, les `kid`, que
`npm run cle-service` affiche). Elle est **hybride** : chaque service a deux clés, ES256 et ML-DSA-65
(post-quantique), et chaque appel porte les deux signatures, toutes deux exigées. Ce qui est accepté vient du `.env`, jamais de la requête reçue. Une clé se
change donc sans couper le projet :

- **La clé d'un service** (`HUMALIS_SERVICE_CLE_PRIVEE`) :
  1. dans ce service, `npm run cle-service` écrit ses deux nouvelles clés (ES256 et ML-DSA-65) ;
  2. dans chacun des autres services, mets les nouvelles clés publiques **devant** les anciennes, séparées par des
     virgules (`HUMALIS_SERVICE_CATALOGUE_CLE=<nouvelles>,<anciennes>`), puis redémarre-les : ils acceptent les deux ;
  3. dans ce service, remplace `HUMALIS_SERVICE_CLE_PRIVEE` par les nouvelles clés privées et redémarre-le : il signe
     avec elles ;
  4. quand tout tourne, retire les anciennes clés publiques des autres services.
- **Une clé qui a fui** : ajoute son identifiant à `HUMALIS_SECURITE_CLES_REVOQUEES` (plusieurs, séparés par des
  virgules) dans chaque service. Elle est refusée tout de suite, même encore réglée ; change-la ensuite comme
  ci-dessus. Un service dont la propre clé est révoquée refuse de démarrer.
- **Jamais la même clé pour deux usages** : la clé des jetons d'accès (`HUMALIS_COMPTES_CLE_…`) n'est pas celle
  d'un service. Un service qui les trouve égales refuse de démarrer.
- **La clé des jetons d'accès** (`npm run cles` dans le service des comptes) : en la changeant, mets aussi la
  nouvelle clé publique dans les autres services. Les jetons déjà donnés ne sont plus acceptés : chacun se
  reconnecte, rien n'est perdu. Avec `@astratra/security` 1.16.0, cette clé devient composite (ML-DSA-65-ES256,
  post-quantique et classique, en JWK) : un tel jeton fait environ 5 ko et reste **côté serveur** ; le navigateur et
  les applications ne gardent qu'un identifiant de session de 64 caractères, et les autres services lisent la session
  chez le service des comptes. Pour changer de clé sans couper : mets la nouvelle clé publique devant l'ancienne dans
  `HUMALIS_COMPTES_CLE_PUBLIQUE` (partout, service des comptes compris), puis la nouvelle clé privée dans le service
  des comptes ; une ancienne clé ES256 reste lue tant qu'elle est listée. Le coffre des clés rempli par une version
  d'avant se lit encore jusqu'à `HUMALIS_COFFRE_ANCIEN_FORMAT_JUSQUA`.
- **La politique** (`HUMALIS_SECURITE_POLITIQUE`) : vide, c'est celle choisie à la compilation. Un projet neuf
  est en `hybride` : les deux signatures sont exigées, et un service sans sa clé ML-DSA-65 refuse de démarrer.
- **Mettre à jour un projet déjà déployé** (produit avant les signatures hybrides) : à la compilation suivante, ses
  services passent d'eux-mêmes en `transition` jusqu'à une date (dans 90 jours, écrite dans `.humalis-projet` et
  gardée aux compilations suivantes ; `HUMALIS_SECURITE_TRANSITION_JUSQUA` la change). Pendant ce temps, chaque
  service lit encore l'ancien format et l'enveloppe classique (ES256 seul) d'un service **dont il n'a pas encore la
  clé ML-DSA**, jamais d'un service déjà hybride ; et il signe aussi dans ces formats, pour ceux qui ne sont pas
  encore à jour. Donne à chaque service ses deux clés (`npm run cle-service`) : dès que toutes les clés sont
  doubles, la transition se comporte en hybride (le journal le dit) ; écris alors `HUMALIS_SECURITE_POLITIQUE=hybride`.
  Après la date, l'ancien format et l'enveloppe classique sont refusés de toute façon.
- **Node 24.8 au moins** pour un projet en services (ML-DSA-65 dans `node:crypto`). L'enveloppe hybride fait
  environ 5 ko dans un en-tête HTTP : un relais devant les services doit accepter des lignes d'en-tête de 8 ko
  (la valeur par défaut de nginx et de Node).
- **`ENCRYPTION_KEY`** (le coffre des clés et le code à six chiffres) se change sans coupure :
  1. mets la nouvelle clé (`openssl rand -base64 32`) dans `ENCRYPTION_KEY` et l'ancienne dans
     `HUMALIS_COFFRE_ANCIENNES_CLES` (plusieurs, séparées par des virgules), puis redémarre : tout reste lu, et ce
     qui s'écrit prend la nouvelle clé ;
  2. au démarrage, le serveur réécrit avec la nouvelle clé chaque valeur du coffre et chaque secret du code à six
     chiffres qu'une ancienne clé avait chiffrés ; une valeur qu'aucune clé ne lit n'est jamais écrasée ;
  3. quand le journal dit que plus rien ne dépend des anciennes clés, retire `HUMALIS_COFFRE_ANCIENNES_CLES`. Les
     codes de secours donnés avant le changement ne servent que tant qu'elle est là : ensuite, chacun en refait
     depuis son compte (son code à six chiffres suffit).

  Avec plusieurs exemplaires du serveur, donne d'abord à chacun la nouvelle clé dans `HUMALIS_COFFRE_ANCIENNES_CLES`
  (il la lit sans encore s'en servir), puis échange les deux clés partout ; l'ancienne se retire quand le journal
  d'un démarrage fait après l'échange le dit. **Une clé qui a fui** : son identifiant (le journal le donne à
  l'ouverture du coffre) dans `HUMALIS_COFFRE_CLES_REVOQUEES` ; elle est refusée tout de suite, même encore listée,
  et ce qu'elle avait chiffré n'est plus lu : redonne ces valeurs dans le coffre, et le code à six chiffres des comptes
  touchés est à refaire. Une même clé chiffre au plus quatre milliards de valeurs (le coffre en est loin).
- **Les données chiffrées sur l'appareil** (web, Apple, Android) gardent leur clé sur l'appareil : rien à changer
  à la main. Chaque contenu commence par un octet de version, protégé avec lui ; les contenus écrits par une
  version plus ancienne restent lus. Avec un nonce tiré au hasard, une même clé tient au moins quatre milliards de
  contenus chiffrés : une base sur un appareil n'en approche pas.

### Le post-quantique

Un ordinateur quantique assez grand casserait les signatures et les échanges de clés à clé publique d'aujourd'hui
(ECDSA, RSA, X25519). Il ne casse ni le chiffrement symétrique ni les empreintes de bonne taille. Quelqu'un peut
déjà enregistrer ce qui passe pour le lire plus tard, et une clé publique gravée dans une carte vit dix ans. Humalis
suit donc deux règles, sans aucune phrase nouvelle dans le langage : tout passe par les clés et le `.env`.

- **Hybride** : là où une clé publique est partagée, chaque signature est double, classique (ECDSA P-256) et
  post-quantique (ML-DSA-65, FIPS 204). On n'accepte que si les deux tiennent : si l'une tombe un jour, l'autre
  protège encore.
- **Agilité** : chaque signature, chaque jeton et chaque donnée chiffrée dit son format, ses algorithmes et sa clé
  (son `kid`). Changer d'algorithme ou de clé devient un réglage, sans casser ce qui tourne.

| Ce qui est protégé | Comment | Face au quantique |
|---|---|---|
| La mise à jour du micrologiciel d'une carte | fichier HMUP : ECDSA P-256 et ML-DSA-65, numéro de version (anti-retour) | **hybride** |
| Les jetons d'accès d'un projet en services | composite ML-DSA-65-ES256 (la révision du brouillon de l'IETF est écrite dans le jeton), gardé côté serveur ; le navigateur et les applications n'ont qu'un identifiant de session de 64 caractères | **hybride** |
| La signature entre les services d'un projet | une enveloppe ES256 et ML-DSA-65, les deux signatures exigées | **hybride** |
| L'échange de clés HTTPS quand Node fait le TLS | X25519MLKEM768, négocié par défaut par Node 24 | **hybride** |
| La clé d'accès de l'application de bureau sur Mac (macOS 26 ou plus) | une clé P-256 et une clé ML-DSA-65, toutes deux dans la Secure Enclave ; le serveur exige les deux signatures (`@astratra/security` 1.17.0) | **hybride** |
| Les jetons d'un serveur seul et des salons | HS256 : une clé secrète que le serveur ne partage avec personne | symétrique, déjà sûr |
| Les champs chiffrés, le coffre des clés, les données sur l'appareil, la double authentification | AES-256-GCM | symétrique, déjà sûr |
| Les mots de passe | scrypt | déjà sûr |

Les clés à 256 bits gardent une marge de 128 bits même face à un ordinateur quantique : c'est pourquoi le serveur
seul et les salons restent en HS256 (un jeton d'environ 300 octets, au lieu de 5 ko).

Ce qui n'est pas dans la main de Humalis suit les annonces de chacun : les notifications d'Apple et de Google, les
notifications du web, les clés d'accès (sans mot de passe) des navigateurs, des téléphones et de Windows Hello, la clé de bureau
d'un Mac avant macOS 26 (le système n'y a pas de ML-DSA : P-256 seule) et le Secure Boot v2 de l'ESP32-S3 (RSA-3072). Le HTTPS d'une carte passe par mbedTLS d'ESP-IDF
(4.1.1 dans ESP-IDF 6.1.1), qui n'a pas encore d'échange de clés post-quantique : son échange de clés reste en X25519
ou P-256, mais une mise à jour reste protégée par ses deux signatures. Le HTTPS des applications (navigateurs, Electron,
Apple, Android, Windows) est celui de chaque système.

**Les politiques** (`HUMALIS_SECURITE_POLITIQUE`, dans le `.env` de chaque service ; vide, c'est celle choisie à la
compilation) :

- `hybride`, celle d'un projet neuf : les deux signatures sont exigées partout ; un service sans sa clé ML-DSA-65
  refuse de démarrer. Une enveloppe à qui l'on a retiré sa signature ML-DSA est refusée, même si elle ressemble à
  une ancienne enveloppe classique : ce qui est accepté vient du `.env`, jamais de ce qui arrive.
- `transition`, celle d'un projet produit avant les signatures hybrides, pour 90 jours : chaque service écrit
  l'hybride (et, pour ceux qui ne sont pas à jour, l'ancien format) et lit encore l'enveloppe classique d'un service
  **dont il n'a pas encore la clé ML-DSA**, jamais d'un service déjà hybride. Dès que toutes les clés sont doubles,
  elle se comporte en hybride.
- `classique` : ES256 seul, pour un service qui ne sait pas encore faire autrement. À éviter.

**La date de fin** : une transition en a toujours une (`HUMALIS_SECURITE_TRANSITION_JUSQUA`, par exemple
`2027-03-01`, écrite dans `.humalis-projet` à la compilation). Sans date, le service refuse de démarrer ; après
elle, l'ancien format et l'enveloppe classique sont refusés.

**La rotation et la révocation** : chaque clé a son identifiant (`npm run cle-service` et `npm run cles` le
donnent). Plusieurs clés publiques séparées par des virgules sont acceptées ensemble, le temps d'une rotation ;
`HUMALIS_SECURITE_CLES_REVOQUEES` refuse tout de suite une clé qui a fui, même encore réglée. `ENCRYPTION_KEY` a les
mêmes gestes : `HUMALIS_COFFRE_ANCIENNES_CLES` le temps d'une rotation, `HUMALIS_COFFRE_CLES_REVOQUEES` pour une clé
qui a fui. La marche à suivre est dans « Changer de clé », plus haut. Pour une carte, voir « Une carte connectée » : `humalis signer cles` crée les
deux paires, et les cartes déjà livrées reçoivent une dernière mise à jour classique (`--classique`) **tant que la
signature classique est sûre** ; fixe-toi une date pour l'envoyer.

**Le HTTPS** : Node 24 (OpenSSL 3.5) négocie X25519MLKEM768 dès que le navigateur le propose, et retombe sur
X25519 avec un navigateur plus ancien ; les appels HTTPS d'un service à un autre le proposent aussi. Mais **derrière
un relais** (Caddy, nginx, un hébergeur, un réseau de diffusion), c'est le relais qui fait le TLS : c'est lui qui doit
négocier X25519MLKEM768. nginx lié à OpenSSL 3.5 ou plus récent et Caddy à partir de la 2.10 le font par défaut ;
pour un hébergeur, regarde sa documentation. Pour vérifier, avec OpenSSL 3.5 ou plus récent :

```sh
openssl s_client -connect exemple.fr:443 -brief < /dev/null
# Negotiated TLS1.3 group: X25519MLKEM768
```

**Ce qui voyage** : une enveloppe hybride entre services fait environ 5 ko dans un en-tête (un relais placé devant
les services doit accepter 8 ko par ligne d'en-tête) ; l'en-tête qui pose le cookie de session d'un projet en
services fait 135 octets, car le jeton composite (5 ko) reste sur le serveur.

**Ce qu'il faut surveiller** : le composite des jetons suit un brouillon de l'IETF dont la révision est écrite dans
chaque jeton (la version finale s'ajoutera sans casser les jetons) ; les versions de Node et des packs de sécurité
(`humalis packs --verifier <dossier>` dit si un projet est en retard).

### Le site et les applications

- Le site (`--cible web`, avec ou sans `--statique`) se dépose chez un hébergeur de fichiers. Son fichier
  `_headers` porte la politique de contenu : Cloudflare Pages et Netlify le lisent seuls ; ailleurs,
  recopie ses lignes dans les en-têtes de réponse.
- Les applications Apple, Android et Windows passent par leurs magasins : voir
  `docs/publier-sur-les-stores.md`.
- L'application de bureau (Electron) se met à jour seule depuis l'adresse du bloc `site` ou de
  `mises a jour depuis "…"` : dépose dans son dossier `mises-a-jour/` ce que `npm run paquet`
  prépare. Sur Mac, il faut une application signée.

### Ce que Humalis ne fait pas à ta place

Louer la machine, ouvrir le domaine, surveiller l'espace disque, garder les sauvegardes ailleurs et
vérifier de temps en temps qu'elles se relisent.

---

## 38. Le micrologiciel d'une carte

Humalis écrit aussi le micrologiciel d'une carte électronique : l'ESP32-S3 et l'ESP32 pour commencer.
Le fichier nomme ses broches, déclare ses tâches en temps réel, ses interruptions et ses minuteries,
puis dit ce que fait la carte au démarrage. `--cible carte` en fait un projet ESP-IDF ; `humalis lancer`
le fait tourner sur une carte simulée, sans matériel.

```humalis
branchements :
    voyant sur la broche 2 en sortie
    bouton sur la broche 0 en entree, tiree vers le haut
    ventilateur sur la broche 6 en modulation a 25 kilohertz, entre 0 et 90 %
    sonde sur la broche 1 en analogique

chien de garde 2 secondes

variable seuil_atteint = faux
variable appuis = canal
variable mesures = liste de nombres de 60 au plus

tache mesure toutes les 100 millisecondes, priorite haute, au plus 5 millisecondes :
    variable v = tension de sonde
    si v est plus grand que 1,5 volts :
        changer seuil_atteint par vrai
        regler ventilateur a 80 %
    sinon :
        changer seuil_atteint par faux
        regler ventilateur a 20 %
    si elle depasse :
        noter "mesure en retard"

tache boutons :
    pour chaque n dans appuis :
        afficher "appui sur le bouton"

tache journal toutes les 1 minute, priorite basse, memoire 16 kilooctets :
    si nombre de mesures est egal a 60 :
        retirer element 1 de mesures de mesures
    variable volts = arrondi de (tension de sonde / 1 volt) a 2 chiffres
    ajouter volts a mesures
    afficher "{nombre de mesures} mesures"

quand bouton descend :
    envoyer 1 dans appuis

toutes les 500 millisecondes :
    basculer voyant

micrologiciel pour "esp32-s3" :
    allumer voyant
    afficher "démarrage"
```

### Les broches

`branchements :` nomme chaque broche une fois : son nom, `sur la broche` et son numéro (GPIO), puis son mode.

| Mode | S'emploie avec |
|---|---|
| `en sortie` | `allumer voyant`, `eteindre voyant`, `basculer voyant` ; `voyant est haut` |
| `en entree` (`, tiree vers le haut` ou `vers le bas`) | `bouton est appuye`, `est haut`, `est bas` ; `quand bouton descend :` |
| `en modulation a 25 kilohertz` (`, entre 0 et 90 %`) | `regler ventilateur a 60 %` |
| `en analogique` | `tension de sonde` : une mesure en volts |

Le compilateur vérifie que la broche existe sur la carte (et ne sert pas à la mémoire flash), qu'elle
n'est branchée qu'une fois, qu'une broche analogique est sur l'ADC1 (l'ADC2 est gardé par le Wi-Fi),
et que chaque phrase va avec le mode. Tirée vers le haut, une entrée est « appuyée » quand elle est basse.
Un rapport écrit hors des bornes d'une modulation est refusé ; calculé, il est ramené dans les bornes et
le journal le note. Les broches se nomment en haut du fichier, avant les tâches et les fonctions qui s'en
servent.

### Les tâches

`tache nom :` est une tâche FreeRTOS, avec ses réglages séparés par des virgules :

- `toutes les 10 millisecondes` : la période ; la tâche se réveille à l'heure visée, sans dérive. Sans
  période, elle tourne une fois (et peut attendre un canal, comme `boutons`) ;
- `priorite haute`, `normale` (sans réglage) ou `basse` ;
- `au plus 2 millisecondes` : l'échéance d'un tour ; `si elle depasse :` (dans la tâche) est joué quand un
  tour a duré plus, sinon le journal le note ;
- `memoire 16 kilooctets` : sa zone (8 ko sans réglage) ;
- `sur le coeur 1` : le cœur où elle tourne.

Une erreur que rien ne rattrape est dite dans le journal, avec sa ligne, et la tâche repart au tour
suivant. `attendre`, les canaux, `essayer` et `refuser` marchent dans une tâche. `lancer tache` n'y est pas
permis : la mémoire d'une tâche est réservée au démarrage, une tâche se déclare donc en haut du fichier.

`chien de garde 2 secondes` fait redémarrer la carte quand un tour de tâche dure plus longtemps.

### Les interruptions et les minuteries

`quand bouton monte :`, `descend :` ou `change :` écoute une entrée ; `toutes les 500 millisecondes :`, en
haut du fichier, est une minuterie. Leur bloc doit finir vite et ne jamais attendre : le compilateur n'y
permet que des nombres, des booléens, les broches et `envoyer … dans` un canal de la carte ; un texte, une
liste, `attendre` ou une fonction qui en fait sont refusés, avec la ligne. Le reste passe par un canal vers
une tâche. Sur la carte, l'interruption ne fait que déposer son numéro dans une file : une tâche de
priorité 20 joue le bloc.

### La mémoire, sans ramasse-miettes

Les variables du haut du fichier sont celles de la carte, partagées par les tâches : un nombre (avec son
unité ou non), un booléen, un canal de nombres ou de booléens, ou une liste bornée
(`liste de nombres de 60 au plus`). Elles se lisent et se changent sans course entre les deux cœurs. Une
liste bornée refuse un élément de plus que sa borne ; dans une tâche, `ajouter` ne va qu'à une liste
bornée, pour que la mémoire ne grandisse jamais sans fin.

Chaque tâche a sa zone de mémoire, réservée au démarrage, et rien ne passe par `malloc` ensuite. La zone
est vidée à la fin de chaque tour ; pleine, elle arrête le tour (le journal le dit) et la tâche repart au
tour suivant. Le compilateur compte la mémoire de chaque tâche (zone et pile) et refuse ce qui dépasse la
carte ; `--cible carte` écrit ce compte.

### Essayer sur la carte simulée

```sh
humalis lancer serre.humalis --scenario serre-scenario.txt
```

La carte simulée fait tourner le même C sur cette machine, avec un temps virtuel : seules les attentes
font avancer le temps. Le scénario donne les entrées, à leur heure :

```
0 ms : sonde a 1,65 volts
120 ms : bouton descend
130 ms : bouton monte
fin a 3 secondes
```

Chaque ligne du journal porte son temps : `[120 ms] appui sur le bouton`, `[250 ms] voyant : bas`.

### Le projet ESP-IDF

```sh
humalis compile serre.humalis --cible carte --sortie serre-esp32
cd serre-esp32 && idf.py set-target esp32s3 && idf.py build && idf.py flash monitor
```

Le dossier contient `main/programme.c` (une fonction C par tâche, interruption et démarrage), l'exécution
(`humalis.c`, `humalis.h`, `humalis-carte.h`), `main/carte-esp32.c` (FreeRTOS, GPIO, LEDC, ADC, minuteries,
chien de garde) et `sdkconfig.defaults`. Quand `idf.py` est dans le PATH, la commande construit aussi le
micrologiciel ; sinon, elle dit comment. `--simulee` écrit la carte simulée à la place (`make`, puis
`./micrologiciel scenario.txt`). L'exemple complet est `exemples/regulateur-de-serre.humalis`.


### Ajouter un composant ESP-IDF

`paquet carte` ajoute un composant du registre dans `main/idf_component.yml`. Les trois nombres
fixent sa version : prenez-en une que votre ESP-IDF accepte (le registre l'indique ; la 3.1.1 de
`led_strip` demande ESP-IDF 5.2 ou plus). Pour appeler une fonction C du composant, écrivez `utiliser bibliotheque`
avec son nom court. Si la fonction prend une structure C, enveloppez-la dans un fichier chargé
par `utiliser code c`. Le simulateur n'installe pas le composant du registre.

```humalis
paquet carte "espressif/led_strip" version "3.1.1"

micrologiciel pour "esp32-s3" :
    afficher "Le projet inclut le composant du ruban de voyants."
```

## 39. Les bus et les pilotes

Un capteur, un écran ou un GPS se parle par un bus i2c, un bus spi ou une liaison série. Les branchements
déclarent le bus, puis chaque appareil qui s'y trouve et le pilote qui sait lui parler. Un pilote a ses champs
et ses fonctions ; dans ses fonctions, `lire` et `ecrire` visent son appareil.

```humalis
branchements :
    voyant sur la broche 2 en sortie
    bus i2c capteurs : donnees 8, horloge 9, a 400 kilohertz
    thermo sur le bus capteurs en tmp102

pilote tmp102 sur i2c a l'adresse 0x48 :
    lectures : nombre

    # Deux octets, poids fort d'abord : la température en 256es de degré.
    fonction temperature rend degres celsius :
        lire 2 octets au registre 0x00 dans brut
        changer lectures par lectures + 1
        rendre entier de brut 1 a 2, poids fort d'abord, signe / 256 * 1 degres celsius

tache mesure toutes les 1 seconde :
    variable t = arrondi de (thermo.temperature() / 1 degres celsius) a 2 chiffres
    afficher "{t} °C"

micrologiciel pour "esp32-s3" :
    allumer voyant
```

- **Les bus** : `bus i2c capteurs : donnees 8, horloge 9, a 400 kilohertz` ;
  `bus spi ecran : horloge 12, donnees 11, retour 13, choix 10, a 20 megahertz` ;
  `liaison serie gps : emission 17, reception 18, a 9600 bauds`. Le compilateur vérifie les broches, les
  fréquences et le nombre de bus de la carte.
- **Les appareils** : `thermo sur le bus capteurs en tmp102` prend l'adresse du pilote ;
  `en tmp102 a l'adresse 0x49` la change. Deux appareils d'un même bus i2c n'ont jamais la même adresse ; une
  liaison série ou un bus spi porte un seul appareil.
- **Lire et écrire** : `lire 6 octets au registre 0xF7 dans brut`, `ecrire [0xF4, 0x27]` (i2c) ;
  `echanger [0x9F, 0, 0] avec ecran dans retour` (spi) ; `lire 32 octets dans trame` et `lire une ligne dans
  phrase` (liaison série). Hors d'un pilote, on nomme le bus : `lire 2 octets de capteurs a 0x50 dans brut`.
- **Les octets** : `0x76` et `0b1010` s'écrivent tels quels ; `et binaire`, `ou binaire`, `ou exclusif`,
  `non binaire`, `decale de 4 a droite` (ou `a gauche`) et `bit 3 de x` travaillent sur 32 bits sans signe,
  sur toutes les cibles. `entier de brut 1 a 2, poids fort d'abord, signe` assemble des octets ; `(octets)`
  est leur type, le même que pour un fichier binaire (`octets de`, `lire les octets du fichier`) : une trame
  lue sur un bus ou une liste écrite `[0x42, 0x4D]` y entre telle quelle.
- **Les unités dans les types** : `rend degres celsius`, `(metres par seconde)`.
- **Un appareil, une tâche** : deux tâches tournent en même temps ; un appareil employé par les deux
  mélangerait leurs échanges. Une tâche s'en occupe et passe ses mesures aux autres.

Les pilotes se rangent dans des paquets. Le paquet officiel `utiliser paquet "@humalis/pilotes" version "1.0"`
réunit `bme280` (température, humidité, pression, avec la compensation de la fiche technique) et `pms5003`
(particules fines) ; seuls les pilotes branchés entrent dans le micrologiciel. Sur la carte simulée, le scénario
remplit les registres et la liaison série :

```
0 ms : capteurs a 0x48, registre 0x00 = [0x19, 0x40]
500 ms : gps recoit "$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47"
1000 ms : air recoit [0x42, 0x4D, 0x00, 0x1C]
fin a 3 secondes
```

Le journal montre chaque écriture : `[3 ms] capteurs → 0x76 : F4 27`. Le projet ESP-IDF emploie `i2c_master`,
`spi_master` et `uart`.

## 40. Une carte connectée

Une carte se relie au Wi-Fi, parle à une messagerie MQTT, se montre à un téléphone par Bluetooth, garde ses
réglages dans sa mémoire flash, dort, et se met à jour à distance avec un micrologiciel signé.

```humalis
branchements :
    voyant sur la broche 2 en sortie
    bouton sur la broche 0 en entree, tiree vers le haut

variable reseau = "" avec memorisee en secret
variable cle_reseau = "" avec memorisee en secret
variable intervalle = 60 avec memorisee
variable temperature = 21,5
variable reveils = 0 gardee pendant le sommeil

messagerie "mqtts://messages.exemple:8883" :
    quand un message arrive sur "station/commandes" :
        si message est egal a "dors" :
            dormir 10 minutes

bluetooth "Station" :
    service "181A" :
        caracteristique temperature "2A6E" en lecture et en notification
        caracteristique intervalle "2A21" en lecture et en ecriture
        caracteristique reseau "FF01" en ecriture
        caracteristique cle_reseau "FF02" en ecriture

quand le wifi se coupe :
    eteindre voyant

quand le wifi revient :
    allumer voyant

sommeil leger autorise

tache mesure toutes les 1 minute :
    publier temperature sur "station/temperature"
    notifier temperature

tache mise_a_jour toutes les 6 heures, priorite basse, memoire 16 kilooctets :
    essayer :
        mettre a jour depuis "https://maj.exemple/station.signe.bin" signee par "-----BEGIN PUBLIC KEY----- MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE… -----END PUBLIC KEY----- -----BEGIN PUBLIC KEY----- MIIHsjALBglghkgBZQMEAxIDggehAA… -----END PUBLIC KEY-----"
    si erreur :
        afficher "Mise à jour refusée : {raison}"

micrologiciel pour "esp32-s3" :
    changer reveils par reveils + 1
    essayer :
        se connecter au wifi reseau avec cle_reseau
        valider la mise a jour
    si erreur :
        afficher "Wi-Fi : {raison} ; réglez le réseau par Bluetooth."
```

- **Le Wi-Fi** : `se connecter au wifi reseau avec cle_reseau` attend dix secondes au plus, puis lève une
  erreur que `essayer` rattrape. La carte se relie seule ensuite ; `quand le wifi se coupe :` et
  `quand le wifi revient :` sont joués à chaque changement.
- **La mémoire flash** : `avec memorisee` garde une variable de la carte quand elle s'éteint (un nombre, un
  booléen ou un texte) ; `en secret` pour un mot de passe. Chaque changement est écrit.
- **La messagerie** : `messagerie "mqtts://…" :`, puis un `quand un message arrive sur "sujet" :` par sujet
  suivi ; `message` est le texte reçu. `publier temperature sur "station/temperature"` envoie un texte, un
  nombre (avec un point : `21.5`) ou un booléen.
- **Le Bluetooth** : `bluetooth "Station" :`, ses services et leurs caractéristiques. Chacune montre une
  variable de la carte, `en lecture`, `en ecriture` ou `en notification` ; `notifier temperature` prévient le
  téléphone qui écoute. Les identifiants connus (2A6E température, 2A6F humidité, 2A6D pression, 2A19 batterie)
  sont codés comme le veut la norme ; un téléphone règle le réseau en écrivant `reseau` et `cle_reseau`.
- **Le sommeil** : `dormir 10 minutes` ou `dormir jusqu'a ce que bouton descende` endort la carte
  profondément ; elle redémarre au réveil, avec ses variables mémorisées et `gardee pendant le sommeil`
  (un nombre ou un booléen). `sommeil leger autorise` l'endort seule entre deux tours de ses tâches.
- **La mise à jour** : `mettre a jour depuis "https://…" signee par "…"` télécharge le micrologiciel suivant,
  vérifie ses deux signatures avant de l'installer, l'installe et redémarre. La nouvelle version appelle
  `valider la mise a jour` une fois qu'elle a fait ses preuves ; sinon, la carte revient à l'ancienne.

```sh
humalis signer cles cles-station
humalis compile station.humalis --cible carte --sortie station-esp32 --version 2
humalis signer station-esp32/build/station.bin --cle cles-station --version 2
```

La première commande crée les deux paires de clés, ECDSA P-256 et ML-DSA-65 (post-quantique). Le texte de
`cle-publique.pem` (les deux clés publiques, abrégées dans l'exemple) va dans `signee par` ; les clés privées
restent hors du dépôt. La dernière écrit `station.signe.bin`, à déposer sur le serveur : il porte les deux
signatures, et la carte n'installe que si **les deux** tiennent. `--version` est un entier qui monte à chaque
version, le même à la compilation et à la signature : la carte refuse un numéro plus petit que le sien (une
ancienne version qu'on lui resservirait), et ne réinstalle pas le même, dès sa sortie d'usine. Un numéro plus
haut n'est retenu qu'une fois la nouvelle version validée.

Une carte livrée avant ce format ne connaît que l'ancien (ECDSA seul). Elle passe à l'hybride par une dernière
mise à jour classique : `humalis signer cles` complète son dossier sans toucher à la clé ECDSA, puis
`humalis signer … --classique` signe, à l'ancienne, le micrologiciel qui connaît les deux clés. Ensuite, la carte
refuse l'ancien format. Faites-la tant que la signature classique est sûre. Le LISEZMOI du projet produit dit aussi
ce que Secure Boot, le chiffrement de la flash et l'anti-retour par eFuse ajoutent (irréversibles).

Sur la carte simulée, le scénario fait vivre le serveur (un fichier signé de cette machine : ECDSA vérifiée avec
`openssl`, ML-DSA-65 comme sur la carte), le réseau et le téléphone :

```
0 ms : serveur "https://maj.exemple/station.signe.bin" sert "station.signe.bin"
3 secondes : bluetooth ecrit reseau = "Atelier"
12 secondes : messagerie station/commandes recoit "dors"
24 secondes : wifi se coupe
27 secondes : wifi revient
fin a 36 secondes
```

Le projet ESP-IDF emploie NimBLE, le client MQTT d'Espressif (téléchargé de son registre à la première
construction), la PSA pour ECDSA, mldsa-native pour ML-DSA-65 et une table de partitions sur 4 Mo (deux emplacements quand la carte se
met à jour). Une variable `en secret` est chiffrée dans la flash quand le chiffrement de la flash est activé.
L'exemple complet est `exemples/station-de-mesure.humalis` : un BME280, un PMS5003, le réglage par Bluetooth,
la publication à l'intervalle reçu, la mise à jour sur demande.

## 41. Les robots : ROS 2

Humalis écrit des nœuds ROS 2 : ce qu'un nœud reçoit, ce qu'il publie, ses services et ses paramètres, avec les
unités dans les messages ; et une supervision qui a le dernier mot.

```humalis
noeud "base_mobile" :
    parametre vitesse_max = 0,5 metres par seconde
    variable odometrie (Odometry)
    variable batterie (BatteryState)

    recevoir commande (Twist) sur "/cmd_vel" :
        variable v = commande.lineaire.x
        si v est superieur a vitesse_max :
            changer v par vitesse_max
        changer odometrie.vitesse.lineaire.x par v
        changer odometrie.vitesse.angulaire.z par commande.angulaire.z

    recevoir mesure (BatteryState) sur "/batterie" :
        changer batterie par mesure

    publier odometrie sur "/odom" toutes les 100 millisecondes

    service "arret_urgence" :
        passer en etat "urgence"
        rendre "arrêt demandé"

superviser base_mobile :
    si aucune commande depuis 500 millisecondes :
        changer odometrie.vitesse.lineaire.x par 0 metres par seconde
        arreter les moteurs
    si batterie.tension est inferieure a 10,5 volts et etat est egal a "normal" :
        passer en etat "batterie faible"
```

- **Les messages** : `Twist` (`lineaire`, `angulaire`), `Odometry` (`position`, `cap`, `vitesse`), `Imu`
  (`acceleration`, `rotation`, `roulis`, `tangage`, `cap`), `BatteryState` (`tension`, `courant`, `charge`),
  `LaserScan` (`angle_min`, `angle_max`, `pas`, `distances`). Chaque champ a son unité : des degrés dans un champ
  en radians sont convertis, des mètres par seconde dans un champ en radians par seconde sont refusés.
- **Recevoir** : `recevoir commande (Twist) sur "/cmd_vel" :` ; `commande.lineaire.x` se lit dans le bloc.
  `changer batterie par mesure` copie tout un message.
- **Publier** : `publier odometrie sur "/odom" toutes les 100 millisecondes`, ou `publier odometrie sur "/odom"`
  une fois, dans un bloc.
- **Les paramètres** : `parametre vitesse_max = 0,5 metres par seconde` se lit comme une variable et se règle de
  l'extérieur (`ros2 param set /base_mobile vitesse_max 0.2`).
- **Les services** : `service "arret_urgence" :` (le service standard Trigger) ; `rendre "…"` donne la réponse ;
  un bloc qui échoue répond « échec » avec la raison.
- **La supervision** : `superviser base_mobile :` est vérifié toutes les 10 millisecondes, avant toute tâche.
  `aucune commande depuis 500 millisecondes` est vrai si le dernier message reçu est plus vieux (ou s'il n'y en a
  jamais eu). `passer en etat "…"` change l'état du robot, publié sur `/diagnostics` ; `etat` le lit.
  `arreter les moteurs` met chaque sortie en modulation à 0 % ; tant que le robot n'est pas revenu à l'état
  « normal », `regler` y est ignoré. L'état « urgence » met aussi à zéro tout `Twist` publié, dès le passage et à
  chaque publication (les autres états le laissent passer).

### Déclarer un message

Après le nom de chaque champ, écrivez une unité, `nombre`, `texte`, `booleen`, une liste de
nombres, de textes ou de booléens, ou le nom d'un autre message. `depuis` donne le nom du champ dans ROS.
Les mesures passent dans leur unité Humalis de base. Ainsi, `20 millimetres` est transmis sous
la forme de 0,02 mètre. Le compilateur produit les fichiers `.msg` et les paquets d'interfaces
des messages déclarés pour le projet. Si la CLI trouve déjà une interface dans l’environnement
ROS chargé (`AMENT_PREFIX_PATH`), le projet dépend de son paquet.

Humalis fournit aussi `Point`, `Vector3`, `Quaternion`, `Pose`, `PoseStamped`, `Image`,
`CameraInfo`, `PointCloud2`, `JointState`, `Range` et `Temperature`. La mémoire des listes et
des textes est bornée. Un champ texte garde jusqu'à 128 octets UTF-8 et une liste de message
personnel jusqu'à 128 nombres ou booléens, ou 32 textes. Sur ESP32, utilisez les messages standard pris en charge par
la bibliothèque micro-ROS installée. Les messages du projet sont refusés pour le micrologiciel.
Les listes de sous-messages et les descripteurs de champs d’un `PointCloud2` ne sont pas exposés.

```humalis
message ros "EtatPince" depuis "atelier_interfaces/msg/EtatPince" :
    ouverture : millimetres depuis "opening"
    force : newtons
    tenue : booleen depuis "holding"

noeud "pince" :
    variable etat_pince (EtatPince)

    recevoir mesure (EtatPince) sur "/mesure" :
        changer etat_pince par mesure
        publier etat_pince sur "/pince"
```

**Où ça tourne.** Un fichier de nœuds sans `micrologiciel pour` vise un ordinateur sous Linux (un Raspberry Pi, un
PC) avec ROS 2 Jazzy :

```sh
humalis compile robot.humalis --cible ros2 --sortie robot-ros2
docker run --rm -it --network host robot
```

La commande écrit un paquet colcon (C sur rclc, `package.xml`, Dockerfile) et le construit dans Docker quand il
répond. Avec des broches (`branchements :` et `micrologiciel pour "esp32-s3"`), les nœuds tournent sur la carte
simulée, et sur l'ESP32 elle-même par micro-ROS : la carte parle à un agent micro-ROS par sa liaison série UART0
(`--cible carte` ; le `LISEZMOI.md` produit dit comment lancer l'agent). La carte simulée joue les messages, les
services et les paramètres :

```
0 ms : /batterie recoit tension 12
50 ms : /cmd_vel recoit lineaire.x 0,3, angulaire.z 0,1
120 ms : /scan recoit angle_min -1,5708, angle_max 1,5708, pas 0,3927, distances [3; 2; 0,4]
250 ms : appel arret_urgence
300 ms : parametre vitesse_max a 0,2
fin a 1 seconde
```

Le journal montre chaque publication (`[100 ms] /odom : vitesse.lineaire.x 0,3`), chaque état et chaque réponse.
L'exemple complet est `exemples/robotique/` : la base mobile (ESP32-S3 : moteurs, codeurs, commande des roues à 100 Hz,
odométrie, pare-chocs, batterie) et le cerveau (Raspberry Pi : il lit le laser et décide de la consigne). Toute la
décision du cerveau tient dans des fonctions aux unités écrites (`avancer`, `tourner`, `meilleure_direction`) ; il
calcule sa position avec la vitesse de la base et le cap de sa centrale inertielle. Un modèle pourra un jour y prendre
la place des règles, sans rien changer au nœud ni à la supervision.

### Le robot dans un monde simulé

Avant de construire le robot, on l'essaie dans un monde physique : ses moteurs poussent de vraies roues, ses codeurs
comptent des tours de roue, son laser voit les murs, il tombe s'il roule hors du sol. Le simulateur est
[MuJoCo](https://github.com/google-deepmind/mujoco) 4.1.0 (licence Apache 2) : `humalis lancer` le télécharge une fois
depuis sa publication officielle (le paquet `@mujoco/mujoco`, en WebAssembly ; avec `--voir`, la bibliothèque C),
vérifie son empreinte SHA-256 et le garde dans le cache de Humalis ; le compilateur, lui, n'en dépend pas. Le programme ne change pas : seul le lancement change.

Le robot se décrit à côté de son micrologiciel, une ligne par pièce, par moteur, par codeur et par capteur. Les
unités sont exigées et chaque pièce dit sa masse ; la première pièce est le corps du robot, qui regarde vers +x (sa
gauche est +y) :

```humalis
robot "base" :
    chassis : boite de 30 par 14 par 8 centimetres, 2 kilogrammes
    roue gauche : cylindre de 3,5 centimetres de rayon et 2 centimetres de large, 60 grammes, a -4, 8, -2 centimetres
    roue droite : cylindre de 3,5 centimetres de rayon et 2 centimetres de large, 60 grammes, a -4, -8, -2 centimetres
    roulette : sphere de 1 centimetre de rayon, 10 grammes, a 12, 0, -4,5 centimetres
    moteur gauche : fait tourner roue gauche, 0,3 newtons metres au plus, commande par moteur_gauche et sens_gauche
    moteur droit : fait tourner roue droite, 0,3 newtons metres au plus, commande par moteur_droit et sens_droit
    codeur gauche : sur roue gauche, 20 fentes par tour, vers codeur_gauche
    codeur droit : sur roue droite, 20 fentes par tour, vers codeur_droit
    laser : sur le chassis a 0, 0, 6 centimetres, 360 rayons, de 0,1 a 8 metres, publie sur "/scan"
    contact : a l'avant du chassis, vers pare_chocs
```

- **Les pièces** : `boite de … par … par …`, `cylindre de … de rayon et … de large`, `sphere de … de rayon`, ou
  `modele "roue.obj"` (OBJ ou STL), puis la masse (`2 kilogrammes`, `60 grammes`) et la place par rapport au centre
  du corps (`a -4, 8, -2 centimetres`). Une pièce tournée par un moteur ou comptée par un codeur est une roue (elle
  tourne autour de l'axe gauche-droite) ; une sphère libre est une roulette ; les autres pièces sont fixées au corps.
  Des roues un peu en arrière du centre font porter une part du poids à la roulette : le robot ne se cabre pas quand
  ses moteurs tirent.
- **Les liens vers le programme** : `commande par moteur_gauche et sens_gauche` nomme une broche en modulation (la
  modulation devient un couple, jusqu'au couple écrit) et la sortie du sens (haut : marche arrière) ;
  `vers codeur_gauche` envoie une impulsion par fente sur l'entrée ; `vers pare_chocs` met l'entrée à bas au
  contact. Le compilateur vérifie le nom et le mode de chaque broche. Un robot sans carte, commandé seulement par
  des nœuds, a une base différentielle : `commande par "/cmd_vel"` sur les moteurs de ses deux roues (deux cylindres
  de même rayon, l'une à gauche, l'autre à droite) ; chaque consigne (`Twist` : `lineaire.x`, `angulaire.z`) donne
  la vitesse de chaque roue, que son moteur suit ; la dernière consigne reste.
- **Les capteurs** : `laser` (`LaserScan`, dix balayages par seconde ; un rayon sans écho vaut 0), `centrale
  inertielle` (`Imu`), `distance` (`Range`), `articulations` (`JointState`), `contact`, et `camera` (`Image`, voir
  « La caméra simulée » plus bas). Le type de message est vérifié contre le nœud qui reçoit le sujet.
- **Le moteur** est un moteur à courant continu : le couple écrit est celui de l'arrêt ; il baisse avec la vitesse
  et s'annule à la vitesse à vide (300 tours par minute).
- **Porte de sortie** : `robot "bras" depuis "bras.urdf"` (ou `.xml` en MJCF) charge un robot décrit ailleurs ; en
  dessous, les lignes `moteur`, `codeur` et les capteurs nomment ses articulations et ses liens.

Le monde reprend les formes des scènes 3d : un sol, des cubes et des sphères, fixes, ou libres quand ils ont une
masse ; une forme nommée sert aux essais et au journal des contacts :

```humalis
monde "salle" :
    sol de 8 par 6 metres avec frottement 0,9
    cube "mur" a 0, -0,4, 0,25 de 0,1 par 2,4 par 0,5 metres avec couleur gris
    cube "caisse" a 2, 1,6, 0,1 de 0,2 par 0,2 par 0,2 metres avec couleur rouge et masse 0,5
    lumiere du soleil venant de 1, -2, -1
    robot "base" a -2,5, 0, 0 metres regardant vers 1, 0, 0
```

Le sol est une dalle de la taille écrite (au-delà, le robot tombe). L'unité écrite à la fin d'une ligne vaut pour sa
place et sa taille ; un robot est posé par son point le plus bas. `monde "entrepot" depuis "entrepot.sdf"` (ou `.xml`
en MJCF) charge un monde décrit ailleurs. Les fichiers importés sont lus sans DOCTYPE ni entité, par des chemins
relatifs, à côté du programme.

```sh
humalis lancer base-mobile.humalis --monde salle.humalis
humalis lancer base-mobile.humalis cerveau.humalis --monde salle.humalis --voir
humalis lancer base-mobile.humalis cerveau.humalis --monde salle.humalis --pendant 40 secondes --vitesse max
```

Chaque programme tourne avec son vrai C, sur sa carte simulée, pas à pas avec le monde (1 ms) : les modulations
passent aux moteurs, les codeurs, les contacts et les capteurs reviennent sur les entrées et sur les sujets. Les
sujets des programmes sont reliés entre eux, sans installer ROS. `--pendant` dit la durée simulée (10 secondes par
défaut) ; `--vitesse 4` va quatre fois plus vite que le temps réel, `--vitesse max` aussi vite que possible ;
`--voir` ouvre la fenêtre du monde sur le Mac (la caméra suit le robot ; fermer la fenêtre arrête la simulation) ;
un `--scenario` ajoute des événements (une tension, un appui). Le journal garde le format de la carte simulée :

```
[0 ms] monde : base : x -2,5 m, y 0 m, cap 0°
[100 ms] monde : /scan : distance devant 2,33 m
[200 ms] cerveau : /cmd_vel : lineaire.x 0,3999999994, angulaire.z -7,571428571e-05
[5000 ms] base-mobile : moteur_gauche : 32,45 %
[5000 ms] monde : base : x -0,872 m, y 0,26 m, cap 38,2°
[15200 ms] cerveau : état : arrivee
```

**La caméra simulée.** Une `camera` de robot voit le monde : toutes les 200 ms, le monde rend son image (un rayon
MuJoCo par point, la couleur de la forme touchée éclairée par le soleil, le ciel derrière) et la publie sur son sujet,
un message `Image` en `rgb8`. Un nœud la lit comme celle d'une vraie caméra, avec les mêmes phrases de vision :

```humalis
noeud "chercheur" :
    variable consigne (Twist)

    recevoir vue (Image) sur "/image" :
        variable taches = taches de couleur rouge dans vue
        changer consigne.angulaire.z par 0 radians par seconde
        si taches n'est pas vide :
            variable cible = la plus grande de taches
            changer consigne.angulaire.z par (cible.centre.x - vue.largeur / 2) * -0,01 radians par seconde

    publier consigne sur "/cmd_vel" toutes les 100 millisecondes
```

Une image tient en 65 536 octets (la borne du message `Image`) : une caméra plus fine est rendue plus petite, à la
même proportion, et le journal le dit une fois (`640 par 480` devient `170 par 128`). La caméra est rendue dans le
monde lancé par `humalis lancer` et dans les essais ; pas encore avec `--voir`, ni dans une page.

**Vérifier en essai.** Un essai dans un fichier `*.test.humalis` lance une simulation sans fenêtre, en temps
virtuel, puis lit la pose d'un robot ou d'une forme qui bouge, sa vitesse, son cap, l'état d'un nœud et les
contacts :

```humalis
test "la base contourne le mur et atteint la cible" dans le monde "salle" avec base_mobile et cerveau :
    simuler pendant 40 secondes
    verifier qu'aucun contact n'a eu lieu entre "base" et "mur"
    verifier que la position de "base" en x est superieure a 2,2 metres
    verifier que la vitesse de "base" est inferieure a 0,05 metres par seconde
    verifier que le cap de "base" est inferieur a 45 degres
    verifier que l'etat de cerveau est egal a "arrivee"
```

`humalis tester` cherche le monde et les fichiers des nœuds nommés dans le projet. Une même simulation donne le même
journal à chaque fois : un essai qui passe passe toujours.

**La simulation dans une page.** Le même monde tourne dans une page web : MuJoCo (en WebAssembly) et les programmes du
robot (leur vrai C, compilé par Emscripten) tournent dans le navigateur, en temps réel, et le moteur 3d de Humalis
dessine le monde. Utile pour apprendre, montrer, ou regarder un essai.

```humalis
page "atelier" :
    titre "La base dans la salle"
    simulation "salle" avec base_mobile et cerveau de 800 par 450
    bouton "Recommencer"
    quand l'utilisateur clique sur "Recommencer" :
        recommencer la simulation "salle"
```

`humalis compile atelier.humalis --cible web` cherche le monde et les fichiers des nœuds nommés dans le projet,
compile les programmes avec [emsdk](https://emscripten.org) (son dossier dans la variable `EMSDK`) et range MuJoCo, le
monde et les programmes dans le site produit. La caméra suit le premier robot ; une roue se dessine en boîte. Seule la
cible web montre une simulation pour l'instant ; les autres cibles le disent avec la ligne.

**Dans Gazebo.** Le même monde et ses robots s'écrivent pour [Gazebo](https://gazebosim.org) Harmonic, le simulateur de
l'écosystème ROS, avec les vrais nœuds ROS 2 Jazzy :

```sh
humalis compile base-mobile.humalis cerveau.humalis --monde salle.humalis --cible gazebo --sortie salle-gz
cd salle-gz && docker compose up
```

Le dossier contient le monde en SDF (`monde.sdf`), chaque robot en SDF (`modeles/`) et en URDF (`robots/`), le pont
`ros_gz` (`pont.yaml` : les sujets des capteurs et de la base), le lancement ROS 2 (`simulation.launch.py`), et un
`compose.yaml` qui démarre Gazebo (sans fenêtre, les capteurs rendus sans écran) et un conteneur par fichier de nœuds.
Comme avec `humalis lancer`, les fichiers donnés apportent les robots et les nœuds, et `--monde` le monde ; sans lui,
les robots sont posés seuls sur un sol. Un nœud d'une carte (l'ESP32) ne va pas dans Gazebo : la base y est jouée par la base
différentielle de Gazebo, qui suit les consignes que le nœud recevait (`/cmd_vel`) et publie son odométrie à sa place.
Le laser, la centrale inertielle, la caméra (à la même taille que dans le monde MuJoCo) et les articulations passent
par le pont ; un capteur de distance et un robot importé se jouent avec `humalis lancer`.

---

## 42. Les jeux dans Godot

Un jeu écrit en Humalis se compile aussi en **projet Godot** : `--cible godot` écrit un projet Godot 4.6 complet
(une scène en texte, des scripts GDScript, la physique Jolt), qui s'ouvre dans l'éditeur de Godot, s'y retouche, s'y
lance et s'exporte vers toutes ses plateformes. Le même fichier donne toujours le jeu web et les applications : Godot
est une cible de plus, que tu choisis ou non.

```humalis
page "jardin" :
    variable x = 40
    variable fleurs = 0
    titre "Le jardin"
    texte "Fleurs : {fleurs}"
    scene "jardin" de 640 par 360 avec description "Une abeille au-dessus d'un pré" et fond "#cdeac0" :
        rectangle a 0, 300 de 640 par 60 avec couleur vert
        cercle a x, 120 de rayon 14 avec couleur jaune
    a chaque image :
        si la touche "droite" est enfoncee :
            changer x par x + 200 * ecart
        si la touche "gauche" est enfoncee :
            changer x par x - 200 * ecart
    quand l'utilisateur touche "jardin" :
        changer fleurs par fleurs + 1
```

```sh
humalis compile jardin.humalis --cible godot --sortie jardin-godot
godot --path jardin-godot
```

- **Godot 4.6 ou plus récent** (gratuit, licence MIT). La cible est essayée sur Godot 4.6 et 4.7.
- Quand Godot est installé, la commande lui fait **importer** tout de suite les images, les sons et les modèles du jeu :
  le projet se lance sans passer par l'éditeur. Elle le cherche dans `HUMALIS_GODOT`, `GODOT`, le `PATH`, puis
  `/Applications/Godot.app` ; `--sans-importer` saute cette étape.
- `--serveur https://…` donne le serveur des salons du multijoueur ; `--identifiant org.exemple.jeu` l'identifiant du
  jeu dans les magasins ; `--equipe ABCDE12345` l'équipe Apple Developer, que l'exportation iOS demande.
- La cible est réservée aux jeux : un fichier sans scène est refusé, avec la cible à prendre (`web`, `apple`,
  `android`, `windows`).

**Ce que contient le projet.**

| Fichier | Rôle |
|---|---|
| `project.godot` | le réglage du projet : la fenêtre à la taille de la scène, 60 pas par seconde, la physique Jolt |
| `principale.tscn` | la scène, en texte ; les formes écrites en toutes lettres y sont déjà : on les voit et on les déplace dans l'éditeur |
| `jeu.gd` | le script racine, en GDScript lisible : les variables de la page, « a chaque image », les événements, le dessin |
| `humalis*.gd` | le moteur de Humalis en GDScript : les mêmes règles que sur les autres cibles |
| `export_presets.cfg` | un préréglage d'exportation par plateforme (Projet > Exporter) |
| `publier.sh`, `publier.ps1` | l'exportation en ligne de commande |
| `images/`, `sons/`, `modeles/`, `decors/` | les fichiers du jeu, recopiés tels quels |

**Ce que Godot montre.** Les jeux 2D (formes, caméra, tuiles, particules, animations, collisions) et 3D (caméras,
primitives, modèles glTF, matériaux, lumières, ombres, ciel, brouillard), la physique (corps, véhicules, personnages,
`pousser`, `conduire`, sur Jolt comme le moteur de Humalis), le son et le son 3d, la navigation, les terrains, les
décors `.hscene` (une scène Godot par décor, chargée au fil du déplacement), le rendu réaliste, l'eau et le vent, les
tâches et les canaux, les parties et les succès (dans `user://`), et le multijoueur par les salons de ton serveur
Humalis. Les fonctions mathématiques donnent le même résultat, au bit près, que sur le web.

**L'interface.** « par-dessus la scene » et la page autour de la scène deviennent des nœuds `Control` d'un
`CanvasLayer` : la page se pose en haut à gauche, sur un fond clair translucide, par-dessus la scène. Un jeu y
traduit ces événements : `a chaque image`, les touches et la manette, `quand l'utilisateur touche "…"`, `quand
l'utilisateur clique sur "…"`, `survole "…"`, `ecrit dans "…"`, `arrete d'ecrire dans "…"` (après la pause, ou à la
touche Entrée), `quand la page se charge` et `quand un evenement "…" arrive` (le salon).

```humalis
page "piste" :
    variable message = "Prêt ?"
    titre "La piste"
    scene 3d "piste" de 800 par 450 avec description "Une piste au soleil et une caisse" et fond "ciel" :
        camera a 0, 4, 10 regardant 0, 0, 0
        plan a 0, 0, 0 de 40 par 40
        cube a 0, 0,5, 0 de 1 par 1 par 1
        lumiere du soleil venant de 1, -2, -1 avec intensite 3
        par-dessus la scene :
            texte "{message}" en bas
            bouton "Partir" en bas a droite
    champ "Pilote"
    quand l'utilisateur ecrit dans "Pilote" :
        changer message par "Bonjour {champ "Pilote"}"
    quand l'utilisateur clique sur "Partir" :
        changer message par "C'est parti, {champ "Pilote"} !"
```

**Un composant écrit à la main pour Godot.** Quand un jeu a besoin de ce que Humalis ne dit pas encore (une mer
animée par un nuanceur de Godot, un effet réglé dans l'éditeur), écris ce morceau pour Godot et pose-le dans la scène
comme une forme. Une seule ligne donne le dessin du web et le fichier de Godot :

```humalis
utiliser composant "Ocean" sur web "./ocean.js" et sur godot "./ocean.gd"

page "plage" :
    titre "La plage"
    scene 3d "plage" de 960 par 540 avec description "Une plage au coucher du soleil" et fond "#f4a261" :
        camera a 0, 4, 9 regardant 0, 0, 0
        lumiere du soleil venant de -1, -2, -0,5 avec intensite 2
        cube a 2, 0,5, 0 de 1 par 1 par 1 avec couleur "#e9c46a"
        Ocean a 0, 0, 0 avec hauteur des vagues 0,5
```

Pour Godot, un script qui prolonge un nœud 3d, ou une scène `.tscn` enregistrée par l'éditeur :

```gdscript ocean.gd
extends MeshInstance3D

@export var hauteur_vagues := 0.0

func _ready() -> void:
	var plan := PlaneMesh.new()
	plan.size = Vector2(12, 12)
	mesh = plan
	var matiere := StandardMaterial3D.new()
	matiere.albedo_color = Color(0.05, 0.35, 0.75)
	material_override = matiere
```

- Le fichier est recopié dans le dossier `natif/` du projet. Le moteur crée le nœud (`instantiate()` d'une scène,
  `new()` d'un script), le pose à sa place et lui donne ses réglages quand ils changent : « hauteur des vagues » va dans
  la propriété `hauteurVagues`, ou `hauteur_vagues`, si le nœud l'a. Une scène posée à une place écrite en toutes
  lettres est écrite dans `principale.tscn` : on la voit et on la déplace dans l'éditeur.
- Une scène jointe nomme ses voisins par `res://natif/…` (son script, ses textures) : ils sont cherchés à côté d'elle et
  joints aussi, avec leur fichier `.uid` s'il est là (sinon l'uid est retiré de la ligne, et Godot suit le chemin).
- Sur le web, le même composant est un dessin écrit à la main en JavaScript (WebGL 2), comme ceux de `utiliser dessin
  3d` ; `sur apple`, `sur android` et `sur windows` donnent, de la même façon, les dessins des applications.
- Refusé à la compilation, avec la ligne : un fichier absent, ni `.gd` ni `.tscn`, un chemin ou un lien qui sort du
  dossier du jeu, une scène qui ne commence pas par `[gd_scene`, un script sans `extends`, un `res://` qui ne mène à
  rien dans le projet.
- Un dessin de `utiliser dessin 3d` prend aussi son fichier Godot, avec les mêmes vérifications :
  `utiliser dessin 3d "Fanion" sur web "./natif/fanion.js" et sur godot "./natif/fanion.gd"`. Sans lui, Godot ouvre le
  projet sans le dessin, et la compilation le dit en avertissement.

**Ce que la compilation dit.** Ce que Godot ne traduit pas encore est dit avec sa ligne, jamais perdu en silence :
un avertissement quand le jeu peut s'en passer (une deuxième scène, une autre page, un raccourci clavier, une minuterie,
un geste de glisse, un formulaire soumis, une vue web, une carte, une vidéo, les rayons du soleil dans le brouillard, le
mélange de deux animations), une erreur quand le jeu en dépend (le calcul sur la carte graphique, `envoyer requete`, le
XML, les archives, `en meme temps`, une suite qui attend).

**Les écarts connus.** La logique, la 2D, les chemins et le lissage du multijoueur sont identiques au moteur de Humalis.
La physique reste à des écarts bornés (un véhicule volant à fond peut partir en tête-à-queue sur Jolt plus tôt que sur
le web). Le rendu réaliste passe par la chaîne d'image de Godot (AgX, halo, ombre de contact, exposition) : des tons
proches, réglables dans l'inspecteur, pas identiques au pixel. Dans un champ, deux frappes arrivées dans la même image
(1/60 s) ne comptent qu'une fois.

**Exporter et publier.** `export_presets.cfg` prépare chaque plateforme ; `publier.sh` l'exporte en ligne de commande
(sous Windows : `.\publier.ps1`). Il faut les **modèles d'exportation** de Godot (Éditeur > Gérer les modèles
d'exportation).

```sh
sh jardin-godot/publier.sh macos     # exports/macos/jardin.zip : l'application Mac, universelle
sh jardin-godot/publier.sh web       # exports/web/index.html
sh jardin-godot/publier.sh tout      # toutes les plateformes que cette machine sait faire
```

Un jeu à plusieurs dont le serveur est en `http://` (localhost compris) n'est pas publié : recompile avec
`--serveur https://…`. Pour un essai, `HUMALIS_DEBOGAGE=1` l'accepte.

| Plateforme | Fichier | À savoir |
|---|---|---|
| `macos` | `exports/macos/<jeu>.zip` | universel (puce Apple et Intel) ; `HUMALIS_SIGNATURE` signe avec ton certificat, la clé d'App Store Connect (`HUMALIS_ASC_CLE`, `HUMALIS_ASC_CLE_ID`, `HUMALIS_ASC_EMETTEUR`) le notarise |
| `windows` | `exports/windows/<jeu>.exe` | un seul fichier, données comprises |
| `linux` | `exports/linux/<jeu>.x86_64` | un seul fichier |
| `web` | `exports/web/index.html` | sans fils d'exécution : n'importe quel hébergeur le sert, sans en-tête particulier |
| `android` | `exports/android/<jeu>.apk` | le SDK Android et un JDK dans les réglages de Godot ; signé par `GODOT_ANDROID_KEYSTORE_RELEASE_PATH`, `…_USER`, `…_PASSWORD`, sinon l'APK de débogage |
| `play` | `exports/play/<jeu>.aab` | l'AAB que demande le Play Store, construit par Gradle (seulement sur demande : `tout` ne le fait pas) ; signé par ta clé d'envoi, avec les mêmes variables, refusé sans elles |
| `ios` | `exports/ios/<jeu>.ipa` | sur un Mac avec Xcode, le projet compilé avec `--equipe` |

`HUMALIS_VERSION=1.2.0` donne la version du jeu, `HUMALIS_NUMERO=12` son numéro (Android), `HUMALIS_DEBOGAGE=1`
une construction de débogage. `GODOT` donne le chemin de Godot s'il n'est pas dans le `PATH`.

**L'AAB du Play Store.** Google demande un AAB pour une nouvelle application ; Godot ne le produit qu'avec sa
construction Gradle. `sh publier.sh play` installe la première fois le modèle de construction de Godot dans
`android/build` (ignoré par Git, jamais exporté), puis construit l'AAB. Il faut le SDK Android et un JDK 17 dans les
réglages de Godot ; `GRADLE_USER_HOME` choisit où Gradle range ses fichiers. La clé d'envoi ne vient que de
l'environnement, jamais du projet :

```sh
keytool -genkeypair -v -keystore ~/cles/envoi.keystore -alias envoi -keyalg RSA -keysize 2048 -validity 10000
GODOT_ANDROID_KEYSTORE_RELEASE_PATH=~/cles/envoi.keystore GODOT_ANDROID_KEYSTORE_RELEASE_USER=envoi \
  GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD=… sh jardin-godot/publier.sh play
```

**L'icône du jeu.** Avec un bloc `site` et son logo (un PNG carré, 1024 × 1024 de préférence), l'icône de chaque
export en est tirée, dans les tailles que chaque plateforme demande, rangées dans `icones/` :

```humalis
site :
    nom "Le jardin"
    logo "./logo.png"

page "jardin" :
    titre "Le jardin"
    scene "jardin" de 640 par 360 avec description "Une abeille au-dessus d'un pré" et fond "#cdeac0" :
        cercle a 320, 120 de rayon 14 avec couleur jaune
```

| Plateforme | Icône |
|---|---|
| le projet | `icone.png` (1024) : la fenêtre du jeu, et le web |
| macOS | `macos.icns`, de 16 à 1024 points : le logo sur un carré arrondi de la couleur du fond, aux proportions de macOS |
| Windows | `windows.ico`, de 16 à 256 points, posé dans le `.exe` par Godot |
| Android (APK et AAB) | 192 points, et l'icône adaptative de 432 : le logo dans la zone sûre, un fond, la silhouette (si le logo a de la transparence) |
| iOS | 1024 points, opaques (l'App Store refuse la transparence) ; Godot en tire les autres tailles |

Le fond de l'icône macOS, de l'icône adaptative et d'iOS est la couleur du bord du logo s'il est opaque jusqu'au bord, sinon le fond de
la scène. Sans logo, ou avec un logo qui n'est pas un PNG carré (dit en avertissement), le jeu garde l'icône neutre :
une manette blanche sur le fond de la scène.

---

## 43. La vision par ordinateur

Les phrases de la vision traitent une image en niveaux de gris, la redimensionnent, la floutent, en extraient les bords, cherchent des taches de couleur, des segments de droite, des codes QR, des marqueurs ArUco/AprilTag et des objets par modèle ONNX, étalonnent la caméra, calculent le flux optique moyen entre deux images, lisent un pixel et enregistrent le résultat. Le même moteur — OpenCV 5.1.0, sous licence Apache 2.0 — tourne partout : en WebAssembly sur le web, le bureau, le serveur et les programmes Node, en C natif pour `--cible programme --natif` et `ros2`, et par les distributions officielles OpenCV sur Apple, Android et Windows.

Les microcontrôleurs (`esp32`) et Godot refusent clairement la vision à la compilation.

### Préparer et analyser une image dans un programme

Une image vient des octets d'un fichier (`lire les octets du fichier "…"`), d'une photo prise dans une page (`photo dans …`), d'un fichier image choisi (`fichier "…" dans … accepte images`), ou d'un message `Image` reçu par un nœud ROS 2.

```humalis
programme :
    lire les octets du fichier "scene.png" dans img
    variable gris = niveaux de gris de img
    variable petite = gris redimensionnee a 320 par 240
    variable douce = flou de petite de 5 pixels
    variable contours = bords de douce
    variable p = pixel de img a 10, 20
    afficher "Image {petite.largeur}x{petite.hauteur}, pixel ({p.rouge}, {p.vert}, {p.bleu})"

    variable rouges = taches de couleur rouge dans img
    variable precises = taches de couleur "#d03030" a 20 pres dans img
    si rouges n'est pas vide :
        variable cible = la plus grande de rouges
        afficher "Tache : centre ({cible.centre.x}, {cible.centre.y}), surface {cible.surface}"

    variable segs = lignes dans contours
    pour chaque s dans segs :
        afficher "Ligne ({s.debut.x}, {s.debut.y}) -> ({s.fin.x}, {s.fin.y}), angle {s.angle}"

    variable qrs = codes qr dans img
    pour chaque q dans qrs :
        afficher "QR : {q.texte}"

    enregistrer contours dans "bords.png"
```

### Marqueurs, étalonnage de caméra, objets ONNX et mouvement

Pour repérer des marqueurs (ArUco 4×4, 5×5, 6×6 et AprilTag 36h11, 16h5, 25h9), étalonner la caméra à partir d'une série de vues d'un damier (le nombre de cases en largeur par hauteur, soit `(colonnes - 1) × (lignes - 1)` coins intérieurs), détecter des objets par le module DNN d'OpenCV ou mesurer le flux optique moyen entre deux images :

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
    pour chaque m dans tags :
        afficher "Marqueur {m.numero} au centre ({m.centre.x}, {m.centre.y})"
        si m.position n'est pas rien :
            afficher "Pose : ({m.position.x}, {m.position.y}, {m.position.z}) m, lacet {m.orientation.z} deg"

    variable objs = objets dans img1 avec le modele "modeles/yolo.onnx"
    pour chaque o dans objs :
        afficher "Objet {o.etiquette} ({o.confiance}) : {o.boite.largeur}x{o.boite.hauteur}"

    variable flux = mouvement entre img1 et img2
    afficher "Flux moyen : ({flux.x}, {flux.y}) px, amplitude {flux.amplitude}"
```

- **Étalonnage** : `etalonner la camera … dans etalonnage` calcule la matrice intrinsèque (`fx`, `fy`, `cx`, `cy`, `matrice` 3×3), les 5 coefficients de `distorsion`, `largeur`, `hauteur` et l'`erreur` RMS en pixels, puis active cet étalonnage pour le calcul de pose 3D des marqueurs (`position` en mètres, `orientation` en degrés). La fiche se sauvegarde en JSON (`en json de etalonnage`) et se relit (`lire json`).
- **Modèles ONNX** : comme pour l'IA sur l'appareil, chaque modèle `.onnx` employé par `objets dans img avec le modele "…"` doit être déclaré avec son empreinte SHA-256 (et ses `etiquettes` optionnelles ; par défaut les 80 classes COCO) dans `humalis.modeles.json`. Tout fichier absent du manifeste ou d'empreinte fausse est refusé. Dans une application iPhone, Android ou Windows, le modèle est pris à la compilation (à côté du programme, ou à son adresse ; 256 Mo au plus), vérifié, puis emporté dans l'application : il marche sans connexion.

### Dans une page ou sur un robot ROS 2

Dans une page web, bureau, Apple ou Android, les mêmes phrases analysent directement une photo prise par l'appareil ou un fichier image choisi.
Pour iPhone, iPad et Mac, Humalis construit OpenCV une seule fois sur votre Mac (avec Xcode et CMake, une dizaine de minutes) ; l'application demande alors un Mac à puce Apple.

```humalis
page "inspection" :
    titre "Inspection visuelle"
    variable cliche = rien
    variable resume = ""
    texte resume
    bouton "Analyser"
    quand l'utilisateur clique sur "Analyser" :
        photo dans cliche
        variable gris = niveaux de gris de cliche
        variable taches = taches de couleur rouge dans cliche
        variable qrs = codes qr dans cliche
        changer resume par "{gris.largeur}x{gris.hauteur} : {nombre de taches} taches, {nombre de qrs} codes QR"
        enregistrer gris dans "apercu.png"
```

Dans un nœud ROS 2, un message `Image` reçu sur un sujet s'emploie directement comme image :

```humalis
noeud "suiveur" :
    variable cmd (Twist)
    recevoir img (Image) sur "/camera/image_raw" :
        variable taches = taches de couleur rouge dans img
        si taches n'est pas vide :
            variable cible = la plus grande de taches
            variable erreur = (cible.centre.x - img.largeur / 2) / img.largeur
            changer cmd.lineaire.x par 0,2 metres par seconde
            changer cmd.angulaire.z par -erreur * 1,5 radians par seconde
            publier cmd sur "/cmd_vel"
```

### Résumé des phrases et des champs

| Phrase | Résultat |
|---|---|
| `niveaux de gris de img` | une nouvelle `image` en niveaux de gris |
| `img redimensionnee a 320 par 240` | une nouvelle `image` aux dimensions demandées |
| `flou de img de 5 pixels` | une nouvelle `image` avec flou gaussien |
| `bords de img` | une nouvelle `image` des contours (Canny) |
| `taches de couleur rouge dans img` | liste de fiches `{ centre: { x, y }, surface, boite: { x, y, largeur, hauteur } }` triée par surface décroissante |
| `taches de couleur "#d03030" a 20 pres dans img` | même liste, autour d'une couleur hexadécimale et d'une tolérance (0 à 255) |
| `la plus grande de taches` | la tache de plus grande surface |
| `lignes dans img` | liste de fiches `{ debut: { x, y }, fin: { x, y }, angle }` (transformée de Hough) |
| `codes qr dans img` | liste de fiches `{ texte, centre: { x, y }, boite: { x, y, largeur, hauteur } }` |
| `marqueurs dans img` | liste de fiches `{ numero, coins, centre, position, orientation }` (ArUco et AprilTag ; `position` en mètres et `orientation` en degrés si la caméra est étalonnée, sinon `rien`) |
| `etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 millimetres dans etalonnage` | fiche `{ largeur, hauteur, fx, fy, cx, cy, matrice, distorsion, erreur }` (et active l'étalonnage pour la pose 3D) |
| `objets dans img avec le modele "modeles/yolo.onnx"` | liste de fiches `{ etiquette, confiance, boite }` (OpenCV DNN, modèle ONNX vérifié par SHA-256 via `humalis.modeles.json`) |
| `mouvement entre img1 et img2` | fiche `{ x, y, amplitude, angle }` (flux optique moyen de Farneback, en pixels et degrés) |
| `img.largeur`, `img.hauteur` | dimensions de l'image en pixels |
| `pixel de img a x, y` | fiche `{ rouge, vert, bleu }` (entiers de 0 à 255) |
| `enregistrer img dans "vue.png"` | enregistre l'image dans un chemin relatif du projet |

### Sécurité

- **Dimensions bornées avant décodage** : l'en-tête de l'image est lu avant le décodage pour refuser les bombes d'image (largeur et hauteur bornées à 8 192 pixels, surface bornée à 67 108 864 pixels).
- **Formats permis listés** : seuls PNG, JPEG (`.jpg`, `.jpeg`), WebP et BMP sont acceptés ; les formats non permis (SVG, etc.) sont refusés avant décodage et à l'enregistrement.
- **Chemins bornés au projet** : `enregistrer img dans "…"` refuse les chemins absolus, les adresses et les remontées avec `..`.
- **Intégrité vérifiée** : les sources OpenCV 5.1.0, le module WebAssembly et les archives officielles sont vérifiés par empreinte SHA-256 épinglée ; chaque modèle ONNX passé à `objets dans … avec le modele "…"` est vérifié par son empreinte SHA-256 dans `humalis.modeles.json` avant chargement.

---

## 44. Les scènes 3D dans Unreal Engine 5

Une scène 3D écrite en Humalis se compile aussi en **projet Unreal Engine 5.9** : `--cible unreal` écrit un projet
natif en texte (`.uproject`, `Config/*.ini` avec Lumen, Nanite et Virtual Shadow Maps, scripts Python d'éditeur,
`construire.sh`, `construire.ps1`, `LISEZMOI.md`), sans code C++ requis pour la mise en scène statique. Le même fichier
continue de se compiler vers `--cible web`, `--cible godot`, `--cible apple`, `--cible android` et `--cible windows`.

```humalis
page "studio" :
    materiau "chrome" avec couleur "#dce2ea" et metal 1 et rugosite 0,15
    materiau "neon" avec couleur "#101010" et lueur 5 de couleur "#3cc8ff"
    titre "Mon studio"
    scene 3d "studio" de 1280 par 720 avec description "Une scène 3D éclairée en studio" :
        rendu realiste avec halo 0,4
        camera a 0, 2,5, 8 regardant 0, 1, 0 avec champ de vision 55 degres
        mise au point a 8 metres avec flou 0,35
        ciel avec heure 17 et nuages 0,3
        lumiere du soleil venant de 0,6, -1, -0,5 avec intensite 3 et ombres sur 40 metres
        projecteur a -4, 4, 3 regardant 0, 1, 0 avec angle 35 degres et intensite 4 et couleur "#ffe6c4" et portee 16 metres et ombres
        panneau lumineux a 4, 3, 2 de 3 par 1,5 regardant 0, 1, 0 avec intensite 3 et couleur "#d8ecff" et portee 14 metres
        plan a 0, 0, 0 de 20 par 20 avec couleur "#8a8072"
        cube a -1,5, 1, 0 de 2 par 2 par 2 avec materiau "chrome" et rotation 0, 45, 0 degres
        sphere a 2, 1, -1 de rayon 1 avec materiau "neon" sans ombre
```

```sh
humalis importer-blender villa.blend --sortie villa.glb
humalis compile studio.humalis --cible unreal --sortie studio-ue
sh studio-ue/construire.sh --apercu
humalis filmer studio.humalis --sequence presentation --cible unreal --sortie film.mp4
humalis filmer studio.humalis --sequence presentation --cible unreal --format prores --sortie film.mov
```

- **Unreal Engine 5.9 ou plus récent.** S'il est installé, la commande construit le projet toute seule, sans ouvrir de
  fenêtre : tu n'as plus qu'à l'ouvrir. La première scène est dans `/Game/Cartes/Principale`, chaque autre scène 3d a sa
  propre carte, et les séquences sont dans `/Game/Sequences/`.
- **Unreal est ailleurs ?** Donne son dossier dans la variable d'environnement `HUMALIS_UNREAL`. Pour écrire le projet sans
  lancer Unreal, ajoute `--sans-importer`.
- **Filmer une séquence.** `humalis filmer` rend une `sequence` en vidéo, sans ouvrir de fenêtre. `--format` choisit `mp4`,
  `prores` ou `images` (une image PNG par vue). FFmpeg assemble la vidéo et sa musique ; sans lui, choisis `images`.
- **La qualité se choisit avec `--qualite`** : `apercu` va vite, `haute` est plus nette, `cinema` ajoute le flou de mouvement
  (c'est le réglage de départ), et `photo` suit chaque rayon de lumière, plus lentement.
- **Un film a des limites.** Cinq minutes au plus, sauf si tu changes `--duree-max`. Le rendu s'arrête après `--delai-max`, et
  il faut 20 Gio libres sur le disque.
- **Convertir un modèle Blender.** `humalis importer-blender modele.blend --sortie modele.glb` demande Blender 5.2 LTS ou plus
  récent ; s'il n'est pas trouvé, donne son chemin dans `HUMALIS_BLENDER`.
- **Un fichier `.blend` peut contenir des programmes** : Humalis ne les lance jamais. Si le fichier lit des images rangées
  hors de son dossier, il est refusé, avec leur liste, car elles partiraient dans le modèle. Pour un fichier à toi, ajoute
  `--avec-fichiers-exterieurs`.
- **Il faut une scène 3d.** Pour une scène 2d, prends `--cible godot` ou `--cible web`.
- **Les positions, les rotations et les couleurs sont converties** pour Unreal : tu gardes tes mètres et tes degrés.
- **Mémoire.** La construction du C++ s'adapte à l'ordinateur : un fichier à la fois pour 8 Go de mémoire, sans dépasser
  le nombre de cœurs.
- **Sur un Mac**, le rendu sans fenêtre demande un composant de Xcode, à installer une fois :
  `xcodebuild -downloadComponent MetalToolchain`.

**Ce que contient le projet.**

| Fichier | Rôle |
|---|---|
| `<Nom>.uproject` | descripteur Unreal Engine 5.9, sans module C++, plugins `PythonScriptPlugin`, `EditorScriptingUtilities`, `Interchange`, `LevelSequenceEditor`, `SequencerScripting` et `MovieRenderPipeline` |
| `Config/DefaultEngine.ini` | Lumen (GI et reflets), Nanite, Virtual Shadow Maps, SM6 (Metal, DirectX 12, Vulkan), carte par défaut `/Game/Cartes/Principale` |
| `Config/BuildConfiguration.xml` | réglage facultatif, pour un ordinateur qui a peu de mémoire |
| `Scripts/donnees_scene.json` | données des scènes sérialisées en JSON strict, sans interpolation manuelle dans le Python |
| `Scripts/construire_projet.py` | script Python d'éditeur qui importe les modèles glTF (Interchange + Nanite), convertit matériaux, lumières, rendu réaliste, terrains, décors et instances HISM, et assemble les cartes `.umap` |
| `Scripts/capturer_apercu.py` | capture hors écran (`-RenderOffScreen`) de la caméra de la scène vers `Rendus/apercu.png` |
| `Scripts/donnees_sequences.json`, `Scripts/construire_sequences.py` | pistes des blocs `sequence` (caméra, focale, ouverture, mise au point, soleil, exposition, objets, animations `.glb`, fondus, musique) assemblées en actifs `ULevelSequence` |
| `Scripts/rendre_sequence.py` | pilotage hors écran Movie Render Queue (`apercu`, `haute`, `cinema`, `photo` Path Tracer) avec échauffement et fermeture propre |
| `construire.sh`, `construire.ps1` | assemblage en ligne de commande (et `--apercu` / `-Apercu` pour le rendu hors écran) |
| `filmer.sh`, `filmer.ps1` | rendu vidéo hors écran d'une séquence puis assemblage FFmpeg (`.mp4`, `.mov` ProRes ou `images`) |
| `LISEZMOI.md` | mode d'emploi et rappel de la licence Epic Games |

**Licence d'Unreal Engine (Epic Games).** Contrairement à Godot (licence libre MIT), Unreal Engine est soumis à la
licence propriétaire d'Epic Games (`unrealengine.com/license`) : gratuit sous 1 M$ de recettes brutes ; 5 % de
redevance au-delà d'1 M$ pour les jeux et applications interactives ; 1 850 $/poste/an hors jeu (vidéo linéaire,
architecture, automobile) uniquement au-delà d'1 M$ de chiffre d'affaires annuel brut (gratuit en dessous, sans
redevance sur les vidéos).

**Ce que la cible traduit.** Le projet Unreal Engine 5.9 complet et ses niveaux 3D : primitives (`cube`, `sphere`, `plan`), modèles `.glb`/`.gltf` via Interchange avec Nanite automatique,
matériaux PBR complets (albedo, métal, rugosité, relief, lueur, transparence, découpe, vernis `ClearCoat`,
translucidité/verre), caméra et `mise au point` (`CineCameraActor`), soleil, lumières ponctuelles, lumière ambiante,
`projecteur` (`ASpotLight`), `panneau lumineux` (`ARectLight`), ciel physique ou HDR, brouillard (y compris rayons
volumétriques), `rendu realiste` (Lumen, ombres virtuelles, exposition, halo, occlusion, table de couleurs `.cube`
convertie en LUT PNG 256×16), `lumiere indirecte` (et `qui suit le soleil`), `reflets` (`BoxReflectionCapture`), `eau`
(matériau translucide avec réfraction et vagues), `vent` (`WindDirectionalSource` + `avec feuillage`), `terrain` (maillage
`.glb` et mélange de pente 35°–45°), décors `.hscene` (`decor` / `morceau` + `repere`) et instances
(`HierarchicalInstancedStaticMeshComponent`). Elle assemble aussi les séquences `ULevelSequence` (`/Game/Sequences/`) et rend les vidéos hors
écran par Movie Render Queue + FFmpeg (`humalis filmer`, `humalis importer-blender`). Un jeu
interactif y reçoit un module C++ : logique, entrées, interface, sons, séquences, sauvegardes et physique Chaos. Chaque
projet s'empaquette pour macOS, Windows, Linux, iOS et Android. Un exemple complet, « La Villa et le Coupé », est plus bas.

### Les jeux interactifs dans Unreal (module C++)

Un programme **interactif** — `a chaque image`, des événements, des touches, une interface `par-dessus la scene`, de la
physique — reçoit en plus un **module C++** (`Source/<Nom>/`), compilé par Unreal (UnrealBuildTool, avec Xcode sur macOS,
Visual Studio sur Windows, Clang sur Linux). Une scène sans interaction reste sans C++ : elle s'ouvre et se filme sans
compilateur. Le même fichier qu'un jeu pour le web ou Godot se compile tel quel :

```humalis
page "escalier" :
    materiau "pierre" avec couleur "#8d8a84" et rugosite 0,9
    variable heros = fiche avec x 0 et y 0 et z -2 et au_sol faux
    variable balle = fiche avec x 3 et y 2 et z 0
    titre "Escalier"
    scene 3d "escalier" de 800 par 500 avec description "Un personnage au pied d'un mur, une balle à sa droite" et fond "ciel" :
        camera qui suit heros a 6 metres derriere sans traverser les murs
        plan a 0, 0, 0 de 30 par 30 avec materiau "pierre"
        cube a -1,8, 1, 2 de 0,4 par 2 par 6 avec materiau "pierre"
        personnage a heros.x, heros.y, heros.z de 1,8 metres
        sphere a balle.x, balle.y, balle.z de rayon 0,4 avec couleur "#e8a33c" et masse 1 et rebond 0,6
    a chaque image :
        si la touche "gauche" est enfoncee :
            deplacer heros de 3 * ecart, 0, 0
        si la touche "espace" est enfoncee et heros.au_sol est vrai :
            pousser heros de 0, 5, 0
        appliquer une force de -4, 0, 0 a balle
```

```sh
humalis compile escalier.humalis --cible unreal --sortie escalier-ue
sh escalier-ue/construire.sh       # compile le module, assemble le niveau, importe modèles et sons
sh escalier-ue/jouer.sh            # lance le jeu (ou : sh jouer.sh --hors-ecran 300)
```

- **La logique** (`HumalisLogique.cpp`) est traduite en C++20 lisible : variables, fiches, listes, fonctions, textes,
  JSON, fichiers, erreurs avec leur ligne Humalis, mathématiques exactes (les mêmes résultats, au bit près, que les autres
  cibles). `a chaque image` joue 60 fois par seconde, au pas fixe, avant la physique.
- **Les entrées** passent par Enhanced Input : les touches nommées du langage, la manette (boutons, gâchettes, leviers),
  la souris et le doigt (`l'utilisateur touche …`, `point`).
- **L'interface** (`par-dessus la scene` et la page autour de la scène) est construite en UMG : titres, textes, boutons,
  champs, barres de progression, badges et compteurs, posés aux neuf places de l'écran.
- **Les sons** : `jouer le son "choc.wav"`, `… depuis mur` (son 3d atténué avec la distance), la musique, les sources
  placées (`son "…" a x, y, z`), `murs qui etouffent le son` (occlusion par rayon). Unreal importe les sons en WAV.
- **Les séquences** : `jouer la sequence "presentation"` lit l'actif `ULevelSequence` que `construire.sh` assemble
  (`/Game/Sequences/<Nom>`) ; pendant la lecture, la séquence tient la caméra.
- **Les parties et les succès**, et les variables mémorisées, sont gardés dans une sauvegarde d'Unreal (`USaveGame`).
- **La physique** est celle de **Chaos** : corps rigides (masse, `rebond`, `frottement`), véhicules du greffon
  `ChaosVehiclesPlugin` (moteur, boîte automatique, suspension et freins réglés comme ceux du moteur Humalis),
  personnages (`ACharacter`), `pousser`, `appliquer une force`, `conduire`, `deplacer`, `vitesse de`, `ce que touche le
  rayon depuis …`, `si caisse touche mur`, et la caméra qui suit `sans traverser les murs`.
- **Le monde** : `hauteur du terrain` se lit par un rayon sur le terrain posé ; `la zone … est chargee` est toujours vraie
  (Unreal charge tout le niveau) ; `chemin de … a …` va tout droit (pas encore de navigation, un avertissement le dit).
- **Les animations et le décor qui change** : un modèle `avec animation "rouler"` joue l'animation de son `.glb` (importée
  par Interchange avec ses maillages squelettiques), à sa vitesse, en boucle ou `sans boucle` ; le ciel (l'heure tourne
  le soleil, les nuages), le brouillard et l'eau suivent la partie quand leurs valeurs changent.
- **Les manettes 2 à 4** (`axe horizontal de la manette 2`, `le bouton "a" de la manette 3`) : un joueur local par
  manette, dans la même vue.
- **Les salons du multijoueur** (`rejoindre le salon`, `creer un salon`, `partager … avec le salon`, `envoyer evenement
  … au salon`, `quand un evenement … arrive`, `joueurs du salon`) : le même protocole que Godot et le web, vers votre
  serveur Humalis (`--serveur https://…` à la compilation). Le client WebSocket d'Unreal envoie pour origine
  `http://<hôte du serveur>`, sans le port : la commande rappelle la valeur exacte à ajouter à
  `HUMALIS_WEBSOCKET_ORIGINES` sur le serveur (par exemple `http://jeux.exemple.fr`), et le LISEZMOI du projet aussi.
  La règle du serveur ne change pas : une origine qui n'y est pas est refusée.
- **Ce qui n'est pas traduit est refusé avec sa ligne**, avant d'écrire quoi que ce soit : les tâches et les canaux (un
  jeu n'attend jamais), les dates, le réseau, le calcul sur la carte graphique.

**Écarts mesurés avec le moteur Humalis (Jolt).** Une chute libre suit la même trajectoire à moins d'un millimètre ; un
rebond monte à la même hauteur à 7 cm près ; au repos, Chaos pose une boule au contact du sol, Jolt 2 cm plus bas (sa
marge de collision). Une voiture réglée de même (500 N·m, cinq rapports, freins de 1 500 N·m par roue) atteint la même
vitesse après 3 secondes (à 0,2 % près) et freine sur une distance voisine (à 5 % près) ; un personnage saute à 6 cm près.
Le moteur, la boîte et les pneus de Chaos restent les siens : les trajectoires sont voisines, pas identiques au bit près.

### Empaqueter le jeu (macOS, Windows, Linux, iOS, Android)

Chaque projet Unreal produit a `publier.sh` (macOS, Linux) et `publier.ps1` (Windows), qui empaquettent le jeu en
application autonome par `RunUAT BuildCookRun` :

```sh
sh jeu-ue/publier.sh macos          # Empaquetage/Mac/<Nom>.app
sh jeu-ue/publier.sh ios            # sur un Mac, avec HUMALIS_EQUIPE (l'équipe Apple Developer)
sh jeu-ue/publier.sh android        # avec ANDROID_HOME et NDKROOT
.\jeu-ue\publier.ps1 windows        # sur Windows
```

- Une plateforme dont Unreal n'a pas le module installé (Epic Games Launcher : Options > Plateformes cibles), ou que
  la machine ne peut pas construire (Windows depuis un Mac, iOS hors d'un Mac), est refusée clairement, avant de lancer
  quoi que ce soit.
- Un jeu à plusieurs dont le serveur est en `http://` (localhost compris) n'est pas empaqueté en `Shipping` : recompile
  avec `--serveur https://…`. Pour un essai, `HUMALIS_CONFIGURATION=Development` l'accepte.
- `HUMALIS_CONFIGURATION` : `Shipping` par défaut, ou `Development` (journaux et console) ; `HUMALIS_VERSION` : la
  version du jeu. Son identifiant se donne à la compilation, comme pour Godot (`--identifiant org.exemple.jeu`,
  `local.humalis.<nom>` sans lui).
- **Les icônes** viennent du logo du bloc `site` (un PNG carré, 1024 × 1024 de préférence), comme pour Godot :
  catalogue d'icônes de macOS, `Application.ico` de Windows, icône iOS sans transparence, icônes d'Android et de Linux.
- **La signature macOS** : `HUMALIS_SIGNATURE="Developer ID Application: …"` signe le code imbriqué puis l'application,
  avec le moteur durci ; `HUMALIS_ASC_CLE`, `HUMALIS_ASC_CLE_ID` et `HUMALIS_ASC_EMETTEUR` (la clé d'App Store Connect)
  la notarisent. Aucun certificat, aucune équipe ni aucun mot de passe n'est écrit dans le projet.

### La porte de sortie vers Unreal (`sur unreal`)

Ce que Humalis ne sait pas dessiner s'écrit en C++, dans une classe d'Unreal qui hérite de `AActor` :

```humalis
utiliser composant "Ocean" sur web "./ocean.js" et sur unreal "./natif/Ocean.cpp"

page "plage" :
    titre "Plage"
    scene 3d "plage" de 800 par 500 avec description "Une mer qui ondule" :
        Ocean a 0, 0, 0 avec hauteur des vagues 0,5
    a chaque image :
        tourner la camera de 0,1
```

`Ocean.cpp` et son en-tête voisin `Ocean.h` sont recopiés dans `Source/<Nom>/Natif/` ; le jeu pose l'acteur dans la
scène et donne à chaque réglage la propriété du même nom, en majuscules de mots : `hauteur des vagues` renseigne
`UPROPERTY() double HauteurVagues`. La phrase vaut aussi pour `utiliser dessin 3d "Fanion" … et sur unreal
"./natif/Fanion.cpp"`.

### La sécurité de la cible Unreal

Un projet Unreal lit des fichiers venus d'ailleurs (modèles, décors, tables de couleurs, fichiers Blender) et lance des
outils (Unreal, Blender, FFmpeg, RunUAT) : chaque entrée est vérifiée avant d'écrire quoi que ce soit.

- **Les fichiers restent dans le projet.** Chaque `.glb`, `.gltf`, `.hscene`, `.cube`, son ou fichier C++ (`sur
  unreal`) est lu par la résolution confinée du projet : `../`, un lien symbolique qui sort du dossier, un dossier
  caché ou une adresse distante (`https://`, `file://`) dans un `.gltf` sont refusés avec la ligne. Un `.glb` tronqué,
  une table `.cube` démesurée ou un décor qui nomme un modèle hors du projet le sont aussi.
- **Aucun nom ne devient du code.** Les noms de pages, scènes, séquences, plans et les textes passent dans le Python
  d'Unreal, les `.ini`, les scripts et le C++ comme des données échappées : un nom qui contient des guillemets, des
  retours à la ligne ou une commande du shell reste un nom.
- **Blender n'exécute rien.** `humalis importer-blender` lance toujours Blender avec `--background --factory-startup
  --disable-autoexec` : un `.blend` qui embarque un script à exécution automatique est converti sans que le script
  tourne.
- **Un dossier de projet reçu est du code.** Unreal lance de lui-même ce qu'il trouve dans un projet :
  `Content/Python`, les greffons de `Plugins/`, des réglages de démarrage. Si le dossier de sortie (ou celui de
  `filmer --projet`) contient du code que Humalis n'a pas écrit, la commande en donne la liste avant de lancer Unreal. Elle
  ne l'arrête pas, et ne reconnaît pas un module C++ déjà compilé (`Binaries/`) : le projet de quelqu'un d'autre se
  recompile dans un dossier neuf, depuis son fichier `.humalis`.
- **Ce qu'Unreal envoie et ouvre.** Pendant les lancements faits par Humalis, les appels web du moteur (dont les
  statistiques d'usage d'Epic), le bus de messages et le serveur de traces de l'éditeur sont coupés ; vos réglages de
  l'éditeur ne changent pas. Un rapport de plantage, s'il y en a un, suit le réglage de l'éditeur. Deux portes du moteur
  restent ouvertes sur le réseau et ne se ferment par aucune option de Humalis : sa commande de traces (port 1985) et son
  cache Zen (port 8558, qui reste ouvert après l'éditeur). Sur un réseau que vous ne maîtrisez pas, gardez le pare-feu
  actif ou coupez le réseau pendant le rendu.
- **Le rendu vidéo est borné.** `humalis filmer` refuse une séquence de plus de 5 minutes (sauf `--duree-max`), arrête
  Unreal au-delà de `--delai-max`, et garde 20 Gio libres sur chaque disque où il écrit (celui des images, celui de la
  vidéo). La sortie porte l'extension de son format (`.mp4`, `.mov`, un dossier pour les images) : une faute de
  frappe n'écrase pas un autre fichier.
- **Le jeu résiste aux données qu'il reçoit.** Un JSON lu (une partie gardée, un message de salon relayé par le
  serveur) est refusé au-delà de 512 niveaux imbriqués ; une liste démesurée ou la mémoire qui manque deviennent une
  erreur Humalis, affichée avec sa ligne, et le jeu continue.
- **L'empaquetage ne reçoit que des réglages vérifiés** : `HUMALIS_VERSION` (des nombres et des points) et
  `HUMALIS_EQUIPE` (dix lettres et chiffres) sont contrôlés avant de lancer RunUAT ; aucun certificat, aucune équipe ni
  aucun mot de passe n'est écrit dans le projet.

### Un exemple complet : la Villa et le Coupé

`exemples/cinema/villa/` réunit l'architecture et l'automobile : une maison d'architecte (béton, grandes baies vitrées,
piscine, terrasse en bois, spots encastrés sous l'auvent) et un coupé à la peinture vernie, garé dans l'allée, avec ses
animations `"phares"` et `"roues"`. Les modèles viennent de Blender, par un script reproductible
(`blender -b --factory-startup -P fabriquer-villa.py`).

```humalis
site :
    nom "La Villa et le Coupé"

page "villa" :
    variable voiture = fiche avec x 0 et y 0 et z 6 et rotation 20
    variable parcours = [fiche avec x 5 et y 1,8 et z 10, fiche avec x 10 et y 2,6 et z 12, fiche avec x 16 et y 4 et z 16]
    variable oliviers = [fiche avec x -9 et y 0 et z 3, fiche avec x 9 et y 0 et z -2, fiche avec x -7 et y 0 et z -8]

    titre "La Villa et le Coupé"
    texte "Une villa d'architecte et un coupé verni, filmés au soleil couchant en trois plans."

    scene 3d "villa" de 1920 par 1080 avec description "Une villa d'architecte et un coupé verni au soleil couchant" :
        rendu realiste avec halo 0,4
        lumiere indirecte qui suit le soleil
        etalonnage "soir-dore.cube" a 60 %
        ciel avec heure 17,5 et nuages 0,25
        lumiere du soleil venant de 0,7, -0,55, 0,45 avec intensite 3 et ombres sur 80 metres
        brouillard entre 30 et 200 metres avec rayons du soleil
        vent venant de 1, 0, 0,3 avec force 0,3
        camera a 16, 3,5, 20 regardant 0, 2, 0 avec focale 35 millimetres et ouverture 4
        projecteur a -2, 3,4, 2 regardant -2, 0, 2 avec angle 50 degres et intensite 6 et couleur "#ffdfae" et portee 12 metres et ombres
        panneau lumineux a 0, 4,5, 6 de 4 par 1,2 regardant 0, 0,8, 6 avec intensite 5 et couleur "#eef6ff"
        modele "villa.glb" a 0, 0, 0
        modele "coupe.glb" a voiture.x, voiture.y, voiture.z avec rotation 0, voiture.rotation, 0 degres
        modeles "olivier.glb" selon oliviers avec feuillage
        eau a 7, 0,05, 2,5 de 8 par 3,4 avec couleur "#1e5f68" et vagues 0,08
        reflets a 0, 2, 0 dans 24 par 6 par 20 metres

    sequence "presentation" de 1920 par 1080 a 24 images par seconde :
        qualite cinema
        plan "arrivee" de 0 a 5 secondes :
            deplacer camera de 18, 4, 22 vers 6, 2,5, 10 regardant 0, 2, 0 avec courbe douce
            regler focale a 35 millimetres
            animer heure du ciel de 16,5 vers 18,5
            fondu depuis noir pendant 0,8 seconde
        plan "voiture" de 5 a 9 secondes :
            tourner camera autour de voiture a 11 metres et hauteur 1,8 metres de -30 a 45 degres
            regler focale a 85 millimetres et ouverture a 2,8
            mise au point sur voiture
            jouer animation "phares" sur voiture a 5,5 secondes
        plan "depart" de 9 a 12 secondes :
            deplacer camera sur chemin parcours regardant voiture avec courbe douce
            regler focale a 35 millimetres et ouverture a 4
            fondu vers noir pendant 1 seconde
```

```sh
humalis lancer villa.humalis                                    # l'aperçu, dans le navigateur
humalis filmer villa.humalis --cible unreal --sortie villa.mp4  # le film, par Unreal Engine
humalis filmer villa.humalis --cible unreal --qualite apercu --sortie essai.mp4
```

Le même fichier se regarde dans le navigateur (la séquence démarre à l'ouverture de la page) et donne le film par
Unreal : les trois plans, l'heure du ciel qui descend, la mise au point sur le coupé et ses phares qui s'allument.
