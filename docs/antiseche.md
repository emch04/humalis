<!--
La source de l'antisèche : site-public/pages/antiseche.humalis en est tiré par
`npm run site:antiseche`, et tests/antiseche.test.ts compile chaque formule.

## Section en français | Section in English | ancre
### Ce qu'on veut faire | What you want to do
```humalis page      une formule : racine, page, action, serveur, donnee, route, commande ou complet
```faux action       dans « Les pièges » : une tournure que le compilateur doit refuser
```terminal          une commande, qui n'est pas compilée
-->

## Écrire | Writing | ecrire

### Ouvrir un bloc : `:` en fin de ligne, puis 4 espaces de plus | Open a block: `:` at the end of the line, then 4 more spaces
```humalis page
section "Horaires" :
    texte "Du lundi au samedi"
```

### Afficher un texte fixe | Show fixed text
```humalis page
texte "Bonjour"
```

### Afficher ce que contient une variable | Show what a variable holds
```humalis page
texte prenom
```

### Mettre une variable dans un texte | Put a variable inside a text
```humalis page
texte "Bonjour {prenom}"
```

### Mettre un guillemet dans un texte | Put a quote inside a text
```humalis page
texte "Elle a dit \"bonjour\""
```

### Aller à la ligne dans un texte | Start a new line inside a text
```humalis page
texte "Bonjour,{a la ligne}À bientôt."
```

### Écrire un commentaire | Write a comment
```humalis page
# Une note pour les humains
```

### Donner plusieurs options à un élément : un seul `avec`, puis `et` | Give an element several options: one `avec`, then `et`
```humalis page
bouton "Valider" avec fond vert et texte blanc
```

## Les pages | Pages | pages

### Créer une page | Create a page
```humalis racine
page "bienvenue" :
    titre "Bienvenue"
```

### Choisir son adresse | Choose its address
```humalis racine
page "tarifs" a l'adresse "/tarifs" :
    titre "Tarifs"
```

### Lui passer une valeur dans l'adresse | Pass it a value in the address
```humalis racine
page "fiche" avec parametre numero :
    texte "Fiche {numero}"
```

### Lire un filtre de l'adresse (`?rayon=robes`) | Read a filter from the address (`?rayon=robes`)
```humalis racine
page "rayons" avec filtre rayon :
    si rayon est rien :
        texte "Tous les rayons"
```

### La réserver aux comptes connectés | Restrict it to signed-in accounts
```humalis racine
page "compte" reservee a connecte sinon vers "connexion" :
    titre "Mon compte"
```

### Faire un lien vers une page | Link to a page
```humalis page
lien "Nous écrire" vers "contact"
```

### Faire un lien avec une valeur | Link with a value
```humalis page
lien "Voir le livre" vers "produit" avec id "livre-1"
```

### Faire un lien vers un autre site | Link to another site
```humalis page
lien "Nous suivre" vers "https://exemple.fr" avec nouvel onglet
```

### Faire un lien vers l'adresse rangée dans une variable | Link to the address kept in a variable
```humalis page
variable site = "https://exemple.fr"
lien "Notre site" vers site
```

### Faire un lien vers un endroit de la page | Link to a place on the page
```humalis page
section "Desserts" avec ancre "desserts" :
    texte "Tarte aux pommes"
lien "Les desserts" vers "#desserts"
```

### Mettre une page dans une autre | Put a page inside another
```humalis racine
page "espace" :
    lien "Profil" vers "profil"
    sous page

page "profil" dans "espace" :
    texte "Ton profil"
```

### Ajouter un en-tête et un pied communs | Add a shared header and footer
```humalis racine
entete avec fixe :
    lien "Accueil" vers "essai"

pied :
    texte "Ouvert du lundi au samedi"
```

### Un sous-menu dans le menu | A submenu in the menu
```humalis racine
entete :
    menu repliable :
        lien "Accueil" vers "essai"
        deroulant "Ressources" :
            lien "Aide" vers "essai"
```

### Ranger les onglets de l'application en groupes | Group the app's tabs
```humalis racine
onglets de l'application :
    onglet "Contact" vers "contact"
    groupe "Compte" :
        onglet "Connexion" vers "connexion"
```

### Ranger une page dans son propre fichier | Keep a page in its own file
```humalis racine
utiliser fichier "./pages/panier.humalis"
```

## Les éléments | Elements | elements

### Titres | Headings
```humalis page
titre "Le catalogue"
soustitre "Les robes"
soustitre "En promotion" avec niveau 3
```

### Mettre un mot en valeur | Highlight a word
```humalis page
texte "Prix : {accent "gratuit"}"
```

### Montrer du code dans une phrase | Show code in a sentence
```humalis page
texte "Écris `titre` pour donner un titre."
```

### Image | Image
```humalis page
image "vitrine.jpg" avec description "La vitrine de la boutique"
```

### Bouton | Button
```humalis page
bouton "Ajouter" avec icone "panier"
```

### Bouton à icône seule : son nom est lu par le lecteur d'écran | Icon-only button: its name is read by the screen reader
```humalis page
bouton icone "fermer" avec nom "Fermer la fenêtre"
```

### Un bouton dont l'icône change, sans changer de bouton | A button whose icon changes, staying the same button
```humalis page
variable lecture = faux
bouton icone ("pause" si lecture sinon "lecture_media") avec nom "Lecture" et description ("Mettre en pause" si lecture sinon "Lire")
quand l'utilisateur clique sur "Lecture" :
    changer lecture par non lecture
```

### Avatar qui se clique : il lui faut un nom | Clickable avatar: it needs a name
```humalis page
avatar "Camille Martin" avec nom "Ouvrir le profil"
quand l'utilisateur clique sur "Ouvrir le profil" :
    afficher "Profil"
```

### Bouton au texte court : sa description est lue à la place | Button with a short text: its description is read instead
```humalis page
bouton "E" avec description "Ouvrir le profil"
```

### Style qui suit une condition (web, site statique, linux) | Style that follows a condition (web, static site, linux)
```humalis page
bouton "Payer" avec style "allume" si panier est vide
```

### Bouton qui mène à une page | Button that goes to a page
```humalis page
bouton "Reprendre" vers "contact"
```

### Bouton désactivé, toujours ou selon une condition | Disabled button, always or depending on a condition
```humalis page
bouton "Payer" avec desactive si panier est vide
bouton "Bientôt" avec desactive
```

### Vidéo : avec ses commandes et une description | Video: with its controls and a description
```humalis page
video "presentation.mp4" avec commandes et description "Présentation de la boutique"
```

### La page d'un autre site, dans l'application | Another site's page, inside the app
```humalis page
vue web "https://exemple.com/connexion" avec description "Page de connexion du service" et hauteur ecran et nom "service"
quand la vue web "service" change d'adresse :
    afficher "Page : {adresse}"
```

### Liste à puces et liste numérotée | Bulleted and numbered list
```humalis page
liste :
    texte "Une robe"
liste numerotee :
    texte "Choisir"
```

### Onglets et texte dépliable | Tabs and collapsible text
```humalis page
onglets :
    onglet "Livraison" :
        texte "En trois jours."
deroulant "Comment commander ?" :
    texte "Ajoute un produit au panier."
```

### Note, quantité, progression | Rating, quantity, progress
```humalis page
etoiles note avec modifiable
compteur quantite avec minimum 1 et maximum 10 et description "Quantité"
progression stock avec pourcentage et maximum 100
```

### Choisir un fichier | Choose a file
```humalis page
fichier "Choisir une photo" dans photo accepte images avec maximum 5 Mo
```

### Choisir un fichier par son extension | Choose a file by its extension
```humalis page
fichier "Choisir un tome" dans photo accepte ".cbz", ".cbr", ".pdf"
```

## Les formulaires | Forms | formulaires

### Un formulaire complet | A complete form
```humalis page
formulaire "message" :
    champ "Prénom" avec obligatoire
    champ email "Adresse" avec indice "toi@exemple.fr"
    bouton "Envoyer"
quand le formulaire "message" est soumis :
    afficher reussite "Message envoyé"
```

### Les sortes de champs | Kinds of fields
```humalis page
champ telephone "Téléphone"
champ nombre "Âge" avec minimum 0 et maximum 130
champ date "Naissance"
champ heure "Heure d'appel"
champ mot de passe "Mot de passe"
champ texte long "Présentation"
champ adresse web "Site"
```

### Un choix parmi plusieurs | One choice among several
```humalis page
choix "Taille" parmi ["S", "M", "L"] avec obligatoire
liste deroulante "Pays" parmi ["France", "Belgique"] avec indice "Choisis un pays"
```

### Une case à cocher | A checkbox
```humalis page
case a cocher "J'accepte les conditions" avec obligatoire
```

### Champ désactivé, toujours ou selon une condition | Disabled field, always or depending on a condition
```humalis page
champ "Référence" avec desactive
champ "Adresse de livraison" avec desactive si actif
```

### Remplir un champ dès le départ | Fill a field from the start
```humalis page
champ "Nom" avec valeur nom
```

### Lire ce qui a été écrit dans un champ | Read what was typed in a field
```humalis action
changer nom par champ "Nom"
```

### Vider un champ | Clear a field
```humalis action
vider champ "Nom"
```

### Écrire une valeur dans un champ | Write a value into a field
```humalis action
remplir champ "Nom" avec "Camille"
```

### Une zone de code | A code area
```humalis page
champ code "Requête"
```

### Un bouton enfoncé | A pressed button
```humalis page
bouton "Gras" avec enfonce
```

### Un document du programme, isolé | A document from the program, isolated
```humalis page
vue document "<p>Bonjour</p>" avec description "Aperçu"
```

## La mise en page et les styles | Layout and styles | mise-en-page

### Ranger côte à côte, l'un sous l'autre | Side by side, one below the other
```humalis page
ligne :
    texte "À gauche"
    texte "À droite"
colonne :
    texte "En haut"
    texte "En bas"
```

### Une grille de blocs | A grid of blocks
```humalis page
grille avec colonnes 3 et espacement moyenne :
    bloc avec ombre legere et remplissage moyenne :
        texte "Risotto"
```

### Selon l'écran | Depending on the screen
```humalis page
sur telephone :
    bouton "Menu"
sur tablette ou ordinateur :
    lien "La carte" vers "contact"
```

### Un même bloc pour plusieurs plateformes | One block for several platforms
```humalis page
sur site et macos :
    texte "Glisse un fichier ici."
```

### Couleurs et tailles | Colors and sizes
```humalis page
titre "Bienvenue" avec couleur bleu et taille grande et position centree
bouton "Annuler" avec fond gris et bordure arrondie
```

### Utiliser ta classe CSS | Use your CSS class
```humalis page
titre "Bienvenue" avec style "grand"
```

### Écrire un style en Humalis, une propriété par ligne | Write a style in Humalis, one property per line
```humalis racine
style "carte" :
    fond blanc
    bord 1 gris clair
    arrondi 12
    espace interieur 16
    ombre douce

page "vitrine" :
    titre "Vitrine"
    bloc avec style "carte" :
        texte "Un produit"
```

### Le thème du site | The site theme
```humalis racine
theme :
    couleur marque clair "#0e5a6b" sombre "#5fc3d6"
    police titres "Georgia"
    mode automatique
```

### Le fond et le texte de toutes les pages | The background and text of every page
```humalis racine
theme :
    couleur fond clair "#F4F6F8" sombre "#0A0C0F"
    couleur texte clair "#0A0C0F" sombre "#E6EAEE"
```

### Passer du clair au sombre | Switch between light and dark
```humalis action
basculer theme
```

### Faire apparaître un élément | Animate an element in
```humalis page
titre "Bienvenue" avec animation apparition
bloc avec animation montee au defilement :
    texte "Apparaît quand on arrive dessus."
```

### Un bloc qui remplit l'écran, une colonne qui défile seule | A block that fills the screen, a column that scrolls on its own
```humalis page
ligne avec hauteur ecran :
    colonne avec defilement interne :
        texte "Un long chapitre."
```

### Une conversation : elle s'ouvre sur la fin et suit les nouveaux messages | A conversation: opens on its end and follows new messages
```humalis page
variable messages = ["Bonjour"]
colonne avec hauteur ecran :
    colonne avec defilement interne depuis le bas :
        pour chaque m dans messages :
            texte m
```

### Le texte d'une IA, avec son gras, ses listes et son code | An AI's text, with its bold, lists and code
```humalis page
variable reponse = "Voici **deux** points"
texte reponse avec mise en forme
```

### Une page dessinée pour une taille d'écran | A page drawn for a screen size
```humalis racine
page "affiche" dessinee pour 1440 par 900 :
    titre "Affiche"
```

### Une page jusqu'aux bords de la fenêtre | A page that reaches the window edges
```humalis racine
page "galerie" en pleine fenetre :
    titre "Galerie"
```

### Un style écrit en SwiftUI, Kotlin ou XAML | A style written in SwiftUI, Kotlin or XAML
```humalis racine
utiliser style "./styles/apple.swift" sur apple
utiliser style "./styles/android.kt" sur android
utiliser style "./styles/windows.xaml" sur windows

page "vitrine" :
    bloc avec style "carte" :
        texte "Un produit"
```

### Ce que Humalis ne sait pas encore : une vue en Swift, Kotlin ou C# | What Humalis can't do yet: a view in Swift, Kotlin or C#
```humalis racine
paquet windows "Humanizer.Core" version "2.14.1"
utiliser composant "Carte" sur apple "./natif/Carte.swift" et sur android "./natif/Carte.kt" et sur windows "./natif/Carte.cs"

page "vitrine" :
    Carte avec titre "Café" et prix 3.5
```

### Les bibliothèques de ces vues : Swift, NuGet, Gradle | The libraries of these views: Swift, NuGet, Gradle
```humalis racine
paquet android "io.coil-kt:coil-compose" version "2.7.0"
paquet windows "Humanizer.Core" version "2.14.1"

page "accueil" :
    titre "Accueil"
```

### Un widget pour l'écran d'accueil | A home screen widget
```humalis racine
variable solde = 120 avec partagee

widget "solde" avec taille petite :
    texte "{solde} €"
    actualiser toutes les 30 minutes

page "accueil" :
    titre "Accueil"
```

### Une liste en direct | A live list
```humalis racine
serveur "notes" :
    donnee note :
        texte : texte
    route "notes" :
        tout le monde peut lire note
        tout le monde peut creer note

page "accueil" :
    variable notes = []
    titre "Notes"
    quand la page se charge :
        envoyer requete vers "notes" dans notes en direct
    pour chaque n dans notes :
        texte n.texte
```

### Lire une longue liste par morceaux | Read a long list in chunks
```humalis racine
serveur "boutique" :
    donnee produit :
        nom : texte
    route "produits" :
        tout le monde peut lire produit

page "accueil" :
    variable produits = []
    titre "Produits"
    section avec nom "liste" :
        pour chaque p dans produits :
            texte p.nom
    quand la page se charge :
        envoyer requete vers "produits" par 20 dans produits
    quand l'utilisateur arrive en bas de "liste" tant que produits a une suite avec bouton "Voir plus" :
        charger la suite de produits
```

### Une discussion entre clients et agents | A chat between clients and agents
```humalis racine
serveur "boutique" :
    roles client et agent
    discussion "support" entre client et agent

page "accueil" :
    titre "Support"
    discussion "support"
    quand un message arrive dans "support" :
        afficher message.texte
```

### Un appel vidéo | A video call
```humalis racine
serveur "agence" :
    donnee contact :
        compte : texte
        nom : texte
    route "contacts" :
        connecte peut lire contact

page "accueil" :
    variable contacts = []
    titre "Contacts"
    quand la page se charge :
        envoyer requete vers "contacts" dans contacts
    pour chaque contact dans contacts :
        texte contact.nom
        si contact.compte est en ligne :
            badge "En ligne"
        bouton "Appeler"
        quand l'utilisateur clique sur "Appeler" :
            appeler en video contact.compte
```

### Une réunion avec modération | A meeting with moderation
```humalis racine
serveur "ecole" :
    roles eleve et professeur
    donnee cours par classe :
        titre : texte
    salle "classe" pour eleve et professeur par classe animee par professeur

page "accueil" :
    titre "Classe"
    reunion "classe"
    pour chaque p dans participants de reunion "classe" :
        texte p.nom
        bouton "Couper"
        quand l'utilisateur clique sur "Couper" :
            couper micro de p
```

### Une activité en direct sur l'écran de verrouillage | A live activity on the lock screen
```humalis racine
activite en direct "livraison" :
    titre "Commande en route"

page "accueil" :
    titre "Accueil"
    bouton "Suivre"
    quand l'utilisateur clique sur "Suivre" :
        commencer activite "livraison"
```

### Recevoir un partage, ouvrir un fichier | Receive a share, open a file
```humalis racine
variable recus = [] avec partagee

quand on partage vers l'application :
    ajouter partage.texte a recus

quand on ouvre un fichier ".csv" :
    afficher "Fichier {fichier.nom}"

page "accueil" :
    titre "Accueil"
```

### Une commande pour Siri ou l'assistant Google | A Siri or Google Assistant command
```humalis racine
variable solde = 120 avec partagee

commande vocale "Mon solde" :
    dire "Votre solde est de {solde} €"

page "accueil" :
    titre "Accueil"
```

### Une tuile, des raccourcis sur l'icône, un clavier | A tile, icon shortcuts, a keyboard
```humalis racine
raccourcis de l'icone :
    raccourci "Mon compte" vers "accueil" avec icone "utilisateur"

tuile "Pointer" avec icone "horloge" :
    afficher "Pointé"

clavier "Réponses rapides" :
    touche "Merci" ecrit "Merci beaucoup !"

page "accueil" :
    titre "Accueil"
```

### Sur l'ordinateur : clic droit, barre du système, démarrage | On the computer: right-click, system bar, startup
```humalis racine
menu clic droit "Envoyer" pour les fichiers ".jpg" et ".png" :
    afficher "Reçu {fichier.nom}"

lancer au demarrage de l'ordinateur avec discret

page "rapide" dans la barre du systeme avec icone "horloge" :
    titre "Rapide"
```

### Une page pour la montre ou la télévision | A page for the watch or the TV
```humalis racine
page "minuteur" sur montre :
    titre "Minuteur"
```

### Des données gardées sur l'appareil, chiffrées et synchronisées | Data kept on the device, encrypted and synced
```humalis complet
serveur "carnet" :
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

## Les variables et les calculs | Variables and calculations | variables

### Une variable qui change, un calcul qui suit | A variable that changes, a calculation that follows
```humalis page
variable compte = 0
calcul double = compte * 2
```

### Choisir une valeur selon une condition | Pick a value from a condition
```humalis page
variable compte = 0
calcul etat = "Vide" si compte est egal a 0 sinon "Rempli"
texte "{etat}"
```

### Une valeur fixe pour tout le site | A fixed value for the whole site
```humalis racine
constante livraison = 5
```

### Partager entre les pages | Share between pages
```humalis racine
variable favoris = [] avec partagee
```

### Garder après avoir fermé le site | Keep after closing the site
```humalis racine
variable preferes = [] avec partagee et memorisee
```

### Changer une valeur | Change a value
```humalis action
changer note par note + 1
```

### Regrouper des valeurs dans une fiche | Group values in a record
```humalis page
variable client = fiche avec nom "Camille" et ville "Lyon"
texte "{client.nom}, {client.ville}"
```

### Calculer sur une liste de nombres | Calculate on a list of numbers
```humalis page
calcul total = somme de notes
calcul moyenne_notes = moyenne de notes
calcul meilleure = maximum de notes
calcul arrondie = arrondi de moyenne_notes a 1 chiffres
```

### Racine, reste, division entière | Square root, remainder, integer division
```humalis page
calcul diagonale = racine de (3 * 3 + 4 * 4)
calcul paquets = quotient de 17 par 5
calcul restants = reste de 17 par 5
```

### Tirer au sort | Draw at random
```humalis action
changer note par hasard entre 1 et 6
```

### Travailler le texte | Work with text
```humalis page
calcul fort = majuscules de nom
calcul taille = longueur de nom
calcul poli = remplacer "Camille" par "Madame" dans nom
```

### Découper, joindre, lire un caractère (la première position est 1) | Split, join, read a character (the first position is 1)
```humalis page
calcul mots = decouper nom par " "
calcul ligne = joindre mots avec ", "
calcul initiale = caractere 1 de nom
calcul debut = caracteres 1 a 3 de nom
calcul rang = place de "a" dans nom
calcul propre = sans espaces de nom
calcul age = en nombre de "42"
```

### Lire et écrire du JSON | Read and write JSON
```humalis page
calcul valeurs = lire json "[1, 2, 3]"
calcul ecrit = en json de notes
```

### Un dictionnaire : une clé donne une valeur | A dictionary: a key gives a value
```humalis racine
page "compte" :
    titre "Compte"
    variable compte = dictionnaire vide
    calcul vus = cles de compte
    texte "{nombre de vus} mots vus"
    bouton "Compter"
    quand l'utilisateur clique sur "Compter" :
        si compte a la cle "pomme" :
            changer valeur de "pomme" dans compte par valeur de "pomme" dans compte + 1
        sinon :
            changer valeur de "pomme" dans compte par 1
```

### Une date en toutes lettres, un nombre en lettres, des initiales | A date written out, a number in words, initials
```humalis page
calcul jour = aujourd'hui
calcul sigle = initiales de nom
texte "{jour en date longue avec majuscule}"
texte "{quantite en lettres avec majuscule} article"
```

### Le contraire d'un vrai ou faux, une comparaison gardée dans un calcul | The opposite of a true or false, a comparison kept in a calculation
```humalis page
calcul en_pause = non actif
calcul de_saison = categorie est dans ["robes", "jupes"]
```

### Afficher un prix, un pluriel | Show a price, a plural
```humalis page
texte "{quantite article} pour {prix en euros}"
```

### Calculer sur les dates | Calculate with dates
```humalis page
calcul livraison_prevue = aujourd'hui plus 3 jours
calcul attente = jours entre aujourd'hui et livraison_prevue
```

## Les conditions | Conditions | conditions

### Si, sinon | If, otherwise
```humalis page
si note est inferieure a 10 :
    texte "À retravailler"
sinon :
    texte "Réussi"
```

### Comparer | Compare
```humalis page
si stock est superieur a 0 :
    texte "En stock"
si stock est inferieur ou egal a 5 :
    texte "Bientôt épuisé"
si stock est egal a 0 :
    texte "Épuisé"
si nom est different de "Camille" :
    texte "Bonjour"
```

### Tester un vrai ou faux | Test a true or false
```humalis page
si actif :
    texte "Actif"
si actif est vrai :
    texte "Actif, écrit en entier"
```

### Le contraire : `non` | The opposite: `non`
```humalis page
si non actif :
    texte "En pause"
```

### Liste vide, valeur absente | Empty list, missing value
```humalis page
si panier est vide :
    texte "Rien pour l'instant"
si panier n'est pas vide :
    texte "Panier rempli"
si photo est rien :
    texte "Pas de photo"
si photo est different de rien :
    texte "Photo choisie"
```

### Contient, fait partie de | Contains, is one of
```humalis page
si nom contient "Martin" :
    texte "Famille Martin"
si categorie est dans ["robes", "jupes"] :
    texte "Mode"
```

### Combiner | Combine
```humalis page
si stock est superieur a 0 et prix est inferieur a 20 :
    texte "Bonne affaire"
si panier est vide ou stock est egal a 0 :
    texte "Rien à commander"
```

### Plusieurs cas | Several cases
```humalis page
selon categorie :
    cas "robes" ou "jupes" :
        texte "Mode"
    sinon :
        texte "Le reste"
```

### Selon la personne connectée | Depending on who is signed in
```humalis page
si utilisateur est connecte :
    texte "Bonjour"
```

## Les listes et les boucles | Lists and loops | listes

### Parcourir une liste | Go through a list
```humalis page
pour chaque p dans produits :
    texte "{p.nom} : {p.prix en euros}"
```

### Ajouter, retirer | Add, remove
```humalis action
ajouter "Pomme" à panier
retirer "Pomme" de panier
```

### Compter les éléments | Count the items
```humalis page
calcul dans_le_panier = nombre de panier
```

### Lire et changer par position (la première est 1) | Read and change by position (the first is 1)
```humalis page
calcul deuxieme = element 2 de notes
calcul zeros = liste de 3 fois 0
```

```humalis action
changer element 1 de notes par 20
```

### Trier | Sort
```humalis page
calcul moins_chers = trier produits par prix
calcul plus_chers = trier produits par prix decroissant
```

### Filtrer | Filter
```humalis page
calcul petits_prix = produits dont prix est inferieur a 10
calcul trouve = premier de produits dont nom contient "Liv"
```

### Garder les premiers, grouper | Keep the first ones, group
```humalis page
calcul vitrine = les 2 premiers de produits
calcul groupes = grouper produits par nom
```

### Répéter | Repeat
```humalis action
repeter 3 fois :
    changer note par note + 1
tant que note est inferieure a 10 :
    changer note par note + 2
```

## Les événements | Events | evenements

### Au chargement de la page | When the page loads
```humalis page
quand la page se charge :
    afficher "Prêt"
```

### Au clic | On click
```humalis page
bouton "Commencer"
quand l'utilisateur clique sur "Commencer" :
    afficher "C'est parti"
```

### Quand la personne a fini d'écrire | When the person stops typing
```humalis page
champ "recherche" avec indice "Chercher"
quand l'utilisateur arrete d'ecrire dans "recherche" :
    afficher "Recherche…"
```

### Toutes les X secondes | Every X seconds
```humalis page
toutes les 1 seconde tant que actif est vrai :
    changer note par note + 1
```

### Plus tard | Later
```humalis action
apres 2 secondes :
    changer actif par faux
```

## Les actions et les messages | Actions and messages | actions

### Afficher un message | Show a message
```humalis action
afficher "Prêt"
afficher reussite "Enregistré"
afficher erreur "Écris ton message"
afficher avertissement "Pense à vérifier ton email" pendant 10 secondes
```

### Aller vers une autre page | Go to another page
```humalis action
rediriger vers "contact"
```

### Demander confirmation | Ask for confirmation
```humalis action
confirmer "Vider le panier ?" avec oui "Vider" et non "Garder" :
    changer panier par []
sinon :
    afficher "Rien n'a été retiré"
```

### Ouvrir une fenêtre | Open a dialog
```humalis page
bouton "Ouvrir l'aide"
quand l'utilisateur clique sur "Ouvrir l'aide" :
    montrer "Raccourcis"
fenetre "Raccourcis" avec description "Les touches utiles" :
    texte "Ctrl+K ouvre cette aide."
```

### Montrer, cacher un élément nommé | Show, hide a named element
```humalis page
texte "Connexion en cours…" avec nom "attente"
quand la page se charge :
    cacher "attente"
```

### Copier, partager | Copy, share
```humalis action
copier nom avec message "Copié"
partager "Viens voir la boutique" avec titre "La boutique" avec lien vers "contact"
```

### Imprimer la page | Print the page
```humalis action
imprimer la page
```

## Le serveur | The server | serveur

### Déclarer des données | Declare data
```humalis complet
serveur "bibliotheque" :
    donnee livre :
        titre : texte
        pages : nombre
        disponible : booleen
        parution : date
        auteurs : liste de texte
    route "livres" :
        tout le monde peut lire livre
```

### Dire qui a le droit | Say who is allowed
```humalis route
tout le monde peut lire avis
connecte peut creer avis
seul admin peut modifier avis
seul admin peut supprimer avis
```

### Chacun agit seulement sur ce qu'il a créé | Each person acts only on what they created
```humalis route
connecte peut creer avis
seul son auteur peut modifier et supprimer avis
```

### Lire une fiche seulement avec son identifiant | Read a record only with its identifier
```humalis route
tout le monde peut lire avis par identifiant
```

### Un champ que le serveur calcule | A field the server calculates
```humalis donnee
quantite : nombre calcule nombre de refs
montant : nombre calcule somme prix de produit par refs
```

### Une valeur de départ imposée | An enforced starting value
```humalis donnee
statut : texte au depart "en_attente"
jour : date au depart aujourd'hui
```

### Renommer un champ sans perdre les fiches écrites | Rename a field without losing written records
```humalis donnee
telephone : texte (avant "tel")
```

### Écrire des fiches au premier démarrage | Write records on first start
```humalis complet
serveur "boutique" :
    donnee produit :
        nom : texte
        prix : nombre
    route "produits" :
        tout le monde peut lire produit
    donnees de depart pour produit :
        nom "Café", prix 3
        nom "Thé", prix 2
```

### Limiter ce que le client peut envoyer | Limit what the client can send
```humalis donnee
frais : nombre au plus prix de zone par commune
contenu : liste de texte non vide
photos : liste de texte du site
```

### Poser des limites sur les valeurs | Set limits on values
```humalis donnee
prix : nombre entre 0 et 10000
stock : nombre entier au moins 0
titre : texte de 2 a 80 caracteres
contact : texte au format email
statut : texte parmi "brouillon", "en_vente" et "epuise"
photos : liste de texte de 5 elements au plus
```

### Réagir à une création | React to a creation
```humalis commande
quand commande est cree :
    creer suivi avec etape "en_attente" et total commande.total dans commande.suivi
```

### Envoyer des e-mails, inviter, gérer l'oubli | Send email, invite, handle forgotten passwords
```humalis complet
serveur "boutique" :
    connexion google
    emails
    invitations vers "bienvenue"
    mot de passe oublie vers "bienvenue"

page "bienvenue" :
    titre "Bienvenue"
```

### Garder la clé d'un service sur le serveur | Keep a service's key on the server
```humalis complet
serveur "site" :
    donnee note :
        texte : texte
    route "notes" :
        tout le monde peut lire note

source "meteo" :
    adresse "https://api.meteo.example"
    jeton secret depuis l'environnement "METEO_CLE" dans le parametre "key"
    route "previsions" :
        tout le monde peut lire une liste de prevision dans "jours"
    donnee prevision :
        jour : texte

page "meteo" :
    variable previsions = []
    titre "Météo"
    quand la page se charge :
        envoyer requete vers "previsions" de la source "meteo" dans previsions
```

## Relier les pages au serveur | Connecting pages to the server | relier

### Charger des données | Load data
```humalis page
quand la page se charge :
    envoyer requete vers "produits" dans produits
```

### Envoyer des données | Send data
```humalis action
envoyer requete vers "commandes" avec nom et champ "Nom"
```

### Modifier, supprimer une fiche | Change, delete a record
```humalis page
pour chaque piece dans articles :
    bouton "Solder" avec nom "solder"
    quand l'utilisateur clique sur "solder" :
        modifier piece dans "produits" avec prix = 5
    bouton "Retirer" avec nom "retirer"
    quand l'utilisateur clique sur "retirer" :
        supprimer piece de "produits"
```

### Gérer une erreur | Handle an error
```humalis action
essayer :
    envoyer requete vers "commandes" avec nom
    afficher reussite "Commande envoyée"
si erreur :
    afficher erreur "La commande n'est pas partie : {raison}"
```

### Se connecter, se déconnecter | Sign in, sign out
```humalis action
se connecter avec champ "Email" et champ "Nom"
se deconnecter
```

### Se connecter avec Google | Sign in with Google
```humalis action
se connecter avec google
```

### Demander l'accord de Google (Mac et Windows) | Ask for Google's agreement (Mac and Windows)
```humalis action
demander un accord a google dans accord
demander un accord a google avec identifiant nom dans accord
```

### Inviter, gérer le mot de passe | Invite, manage the password
```humalis action
inviter champ "Email" comme admin
demander un lien de mot de passe pour champ "Email"
choisir le mot de passe avec champ "Nom"
changer le mot de passe avec champ "Nom" et champ "Email"
```

### Se connecter par clé d'accès, activer le code à six chiffres | Sign in with a passkey, turn on the six-digit code
```humalis complet
serveur "boutique" :
    connexion par cle d'acces
    double authentification
    donnee note :
        titre : texte
    route "notes" :
        connecte peut lire note

page "compte" :
    titre "Compte"
    bouton "Face ID"
    quand l'utilisateur clique sur "Face ID" :
        se connecter par cle d'acces
    bouton "Ajouter une clé"
    quand l'utilisateur clique sur "Ajouter une clé" :
        ajouter cle d'acces
    bouton "Code à six chiffres"
    quand l'utilisateur clique sur "Code à six chiffres" :
        activer double authentification
```

### Interroger une IA, ou une IA nommée | Ask an AI, or a named AI
```humalis complet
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
        demander a ia "rapide" "Résume nos horaires" dans reponse

test "l'aide répond" de page "aide" :
    avec une ia simulee qui repond "Ouvert le samedi."
    cliquer sur "Résumer"
    verifier que texte "Ouvert le samedi." est visible
```

### Une IA que le serveur n'a pas | An AI the server does not have
```faux complet
serveur "commerce" :
    ia
    connecte peut demander a ia

page "aide" :
    variable reponse = ""
    titre "Aide"
    texte reponse
    bouton "Résumer"
    quand l'utilisateur clique sur "Résumer" :
        demander a ia "rapide" "Résume nos horaires" dans reponse
```

### Les outils IA : une fiche, classer, chercher par le sens | AI tools: a record, classify, search by meaning
```humalis complet
serveur "atelier" :
    roles gerant
    ia
    donnee demande :
        produit : texte
        quantite : nombre
    donnee article :
        titre : texte
        contenu : texte cherchable par le sens
    route "demandes" :
        connecte peut lire demande
        seul gerant peut modifier demande
        seul gerant peut faire "remplir" sur demande avec message : texte :
            demander a ia "Remplis la demande : {message}" comme demande dans d
            changer demande.produit par d.produit
            classer message parmi ["urgent", "normal"] dans priorite
            noter priorite
    route "articles" :
        tout le monde peut lire article
        seul gerant peut modifier article

page "recherche" :
    calcul proches = les 5 plus proches de champ "Question" parmi article
    titre "Recherche"
    champ "Question"
    pour chaque art dans proches :
        texte art.titre
```

### Une recherche par le sens sur un nombre | Searching a number by meaning
```faux complet
serveur "atelier" :
    donnee article :
        prix : nombre cherchable par le sens
    route "articles" :
        tout le monde peut lire article
        seul admin peut modifier article
```

### Un agent sur le serveur avec accord, budget et mémoire | A server agent with approval, budget and memory
```humalis complet
serveur "boutique" :
    roles gerant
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
    agent "conseiller" avec ia "rapide" :
        consignes "Tu aides les clients à choisir un produit et à suivre leur commande."
        peut lire produit
        peut lire commande
        peut faire "rembourser" sur commande avec accord
        au plus 10 etapes
        au plus 2 euros par conversation
        se souvient des conversations
    route "aide" :
        connecte peut parler a agent "conseiller"
```

### Un agent ouvert à tout le monde | An agent open to everyone
```faux complet
serveur "boutique" :
    ia
    agent "conseiller" :
        consignes "Tu aides les clients."
    route "aide" :
        tout le monde peut parler a agent "conseiller"
```

### Une page qui parle à un agent | A page that talks to an agent
```humalis complet
serveur "boutique" :
    ia
    donnee commande :
        statut : texte au depart "ouverte"
    route "commandes" :
        connecte peut lire commande
        connecte peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"
    agent "conseiller" :
        consignes "Tu aides les clients à suivre leur commande."
        peut lire commande
        peut faire "rembourser" sur commande avec accord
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
```

### Parler à un agent qu'aucune route n'ouvre | Talking to an agent no route opens
```faux complet
serveur "boutique" :
    ia
    agent "conseiller" :
        consignes "Tu aides les clients."

page "aide" :
    variable reponse = ""
    titre "Aide"
    bouton "Envoyer"
    texte reponse
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "conseiller" "Bonjour" dans reponse
```

### Les outils MCP dans les deux sens | MCP tools both ways
```humalis complet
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
    route "aide" :
        connecte peut parler a agent "conseiller"
    route "outils" :
        agent externe connecte peut lire produit
        agent externe connecte peut faire "rembourser" sur commande avec accord
```

### Un client demande, le gérant accepte | A customer asks, the manager approves
```humalis complet
serveur "boutique" :
    roles gerant
    ia
    donnee commande par compte :
        total : nombre
        statut : texte au depart "ouverte"
    route "commandes" :
        connecte peut lire commande
        connecte peut faire "annuler" sur commande :
            changer commande.statut par "annulee"
    agent "guichet" :
        consignes "Tu aides les clients à suivre leur commande."
        peut lire commande
        peut faire "annuler" sur commande avec accord de gerant
    route "aide" :
        connecte peut parler a agent "guichet"
```

### Un outil MCP extérieur avec accord | An outside MCP tool with approval
```humalis complet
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

### Un accord sans rôle pour un agent à heure fixe | An approval without a role for a scheduled agent
```faux complet
serveur "agence" :
    roles gerant
    ia
    donnee client :
        nom : texte
    route "clients" :
        connecte peut lire client
    agent "veilleur" :
        consignes "Tu surveilles."
        peut lire client
        peut utiliser les outils de "messagerie" avec accord
    tous les jours a 7 h :
        demander a agent "veilleur" "Résume" dans resume
```

### Un agent externe sans compte | An outside agent without an account
```faux complet
serveur "boutique" :
    donnee produit :
        nom : texte
    route "produits" :
        tout le monde peut lire produit
    route "outils" :
        agent externe tout le monde peut lire produit
```

### Une IA sur l'appareil, avec modèle ou repli serveur | An on-device AI, with a model or server fallback
```humalis complet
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
    variable notes = "Pain et lait"
    variable resume = ""
    texte resume
    bouton "Résumer"
    quand l'utilisateur clique sur "Résumer" :
        demander a ia "locale" "Résume mes notes : {notes}" dans resume
```

### Une IA sur l'appareil déclarée dans un serveur | An on-device AI declared inside a server
```faux complet
serveur "carnet" :
    ia "locale" sur l'appareil
    connecte peut demander a ia
    donnee note :
        contenu : texte
    route "notes" :
        connecte peut lire note
        connecte peut modifier note
```

### Transcrire et lire à voix haute | Transcribe and read aloud
```humalis complet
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

### Transcrire sur le serveur | Transcribe on the server
```humalis complet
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

### Transcrire autre chose qu'un son | Transcribing something that is not a sound
```faux complet
page "dictee" :
    titre "Dictée"
    variable texte_dit = "Bonjour"
    bouton "Dicter"
    quand l'utilisateur clique sur "Dicter" :
        transcrire texte_dit dans texte_dit
```

### Un agent sur l'appareil, dont les outils sont des fonctions | An on-device agent whose tools are functions
```humalis complet
ia "locale" sur l'appareil

variable notes = [] avec partagee

fonction noter avec texte_note (texte) :
    ajouter texte_note a notes

agent "secretaire" avec ia "locale" :
    consignes "Tu ranges les notes."
    peut utiliser noter
    au plus 5 etapes

page "carnet" :
    titre "Carnet"
    variable reponse = ""
    champ "message"
    bouton "Envoyer"
    texte reponse
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "secretaire" champ "message" dans reponse

test "la secrétaire note" de page "carnet" :
    avec une ia simulee qui demande "noter" avec texte_note "Appeler le garage"
    avec une ia simulee qui repond "C'est noté."
    remplir champ "message" avec "Note : appeler le garage"
    cliquer sur "Envoyer"
    verifier que texte "C'est noté." est visible
```

### Un agent de l'appareil avec les lectures du serveur | An on-device agent with server reads
```faux complet
ia "locale" sur l'appareil

agent "secretaire" avec ia "locale" :
    consignes "Tu ranges les notes."
    peut lire note

page "carnet" :
    titre "Carnet"
    variable reponse = ""
    champ "message"
    bouton "Envoyer"
    texte reponse
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "secretaire" champ "message" dans reponse
```

## Le site, les langues et le reste | The site, languages and the rest | site

### Présenter le site | Describe the site
```humalis racine
site :
    nom "Le Comptoir"
    description "Une cuisine de saison au cœur de la ville, ouverte du lundi au samedi."
    logo "./logo.svg"
    adresse "https://lecomptoir.fr"
```

### Présenter une page aux moteurs de recherche | Describe a page to search engines
```humalis page
apercu :
    titre "Qui sommes-nous"
    description "L'histoire du Comptoir, une cuisine de saison née en 2020 au cœur de la ville."
```

### Cacher une page aux moteurs de recherche | Hide a page from search engines
```humalis page
apercu :
    indexation non
```

### Traduire | Translate
```humalis racine
langues :
    francais
    anglais

page "bonjour" :
    selecteur de langue
    titre "Bienvenue" en anglais "Welcome"
```

### Donner à chaque langue sa propre adresse (`/en/…`) | Give each language its own address (`/en/…`)
```humalis racine
langues : francais, anglais avec adresse par langue

page "bonjour" :
    titre "Bienvenue" en anglais "Welcome"
```

### Traduire en espagnol, portugais, swahili ou lingala | Translate into Spanish, Portuguese, Swahili or Lingala
```humalis racine
langues : francais, espagnol, swahili

page "bonjour" :
    titre "Bienvenue" en espagnol "Bienvenido" en swahili "Karibu"
```

### Lire les données d'un fichier | Read data from a file
```humalis racine
utiliser donnees "clients" depuis "./clients.csv"
```

### Écrire une fonction | Write a function
```humalis racine
fonction prix_ttc avec montant :
    rendre montant * 1,2

page "tarif" :
    calcul ttc = prix_ttc(50)
    texte "{ttc en euros}"
```

### Écrire un composant | Write a component
```humalis racine
composant "Fiche" :
    parametre nom
    texte nom

page "vitrine" :
    Fiche avec nom "Livre"
```

### Ajouter une scène 3D | Add a 3D scene
```humalis racine
utiliser module "Scene3D" depuis "./modules/Scene3D"

page "accueil" :
    Scene3D avec couleur "#c1e928"
```

### Écrire un test | Write a test
```humalis racine
page "salut" :
    bouton "Dire bonjour"
    quand l'utilisateur clique sur "Dire bonjour" :
        afficher "Bonjour !"

test "le bouton dit bonjour" de page "salut" :
    cliquer sur "Dire bonjour"
    verifier que texte "Bonjour !" est visible
```

## Les jeux | Games | jeux

### Dessiner une scène en 2D | Draw a 2D scene
```humalis complet
page "dessin" :
    variable x = 120
    scene "ciel" de 400 par 300 avec description "Un soleil au-dessus d'une colline" et fond "#bfe3ff" :
        cercle a x, 90 de rayon 50 avec couleur jaune
        rectangle a 0, 220 de 400 par 80 avec couleur vert
```

### Faire bouger à chaque image : `ecart` est le temps écoulé, en secondes | Move every frame: `ecart` is the elapsed time, in seconds
```humalis complet
page "dessin" :
    variable x = 0
    scene "ciel" de 400 par 300 avec description "Un soleil qui traverse le ciel" :
        cercle a x, 90 de rayon 30 avec couleur jaune
    a chaque image :
        changer x par x + 60 * ecart
```

### Lire le clavier et la manette | Read the keyboard and the gamepad
```humalis complet
page "jeu" :
    variable x = 200
    scene "terrain" de 400 par 300 avec description "Une raquette en bas du terrain" :
        rectangle a x, 270 de 80 par 12 avec couleur blanc
    a chaque image :
        si la touche "gauche" est enfoncee ou le bouton "gauche" de la manette est enfonce :
            changer x par x - 300 * ecart
        changer x par x + 300 * axe horizontal de la manette * ecart
```

### Savoir si deux formes se touchent | Know whether two shapes touch
```humalis complet
page "jeu" :
    variable raquette = fiche avec x 160 et y 270 et largeur 80 et hauteur 12
    variable balle = fiche avec x 200 et y 100 et rayon 8 et vy 200
    scene "terrain" de 400 par 300 avec description "Une balle qui tombe sur une raquette" :
        rectangle a raquette.x, raquette.y de raquette.largeur par raquette.hauteur avec couleur blanc
        cercle a balle.x, balle.y de rayon balle.rayon avec couleur jaune
    a chaque image :
        changer balle.y par balle.y + balle.vy * ecart
        si balle touche raquette :
            changer balle.vy par -(valeur absolue de balle.vy)
            jouer le son "rebond.wav"
```

### Une scène en 3D : caméra, objets, lumières | A 3D scene: camera, objects, lights
```humalis complet
page "garage" :
    materiau "chrome" avec couleur "#d8d8e0" et metal 1 et rugosite 0,15
    scene 3d "garage" de 800 par 500 avec description "Une boule de chrome sur un sol" et fond "ciel" :
        camera a 0, 2, 6 regardant 0, 1, 0 avec champ de vision 60 degres
        plan a 0, 0, 0 de 20 par 20
        sphere a 0, 1, 0 de rayon 1 avec materiau "chrome"
        lumiere du soleil venant de 1, -2, -1 avec intensite 3
        lumiere ambiante 0,25
```

### Réaliser une séquence cinématographique en 3D | Direct a 3D cinematic sequence
```humalis complet
page "visite" :
    variable sujet = fiche avec x 0 et y 1 et z 0
    bouton "Rejouer"
    scene 3d "visite" de 960 par 540 avec description "Une séquence en 3D" :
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

### Éclairer en studio : projecteur et panneau lumineux | Studio lighting: spotlight and area panel
```humalis complet
page "studio" :
    scene 3d "studio" de 960 par 540 avec description "Un cube éclairé par un projecteur et un panneau lumineux" :
        camera a 0, 2,5, 7 regardant 0, 1, 0
        projecteur a -3, 4, 2 regardant 0, 1, 0 avec angle 35 degres et intensite 4 et couleur "#ffe6c4" et portee 16 metres et ombres
        panneau lumineux a 3, 3, 2 de 3 par 1,5 regardant 0, 1, 0 avec intensite 3 et couleur "#d8ecff" et portee 14 metres
        plan a 0, 0, 0 de 16 par 16 avec couleur "#808080"
        cube a 0, 1, 0 de 2 par 2 par 2 avec couleur "#d8d8e0"
```

### Compiler une scène 3D en projet Unreal Engine 5.9 | Compile a 3D scene into an Unreal Engine 5.9 project
```terminal
humalis compile studio.humalis --cible unreal --sortie studio-ue
sh studio-ue/construire.sh --apercu
```

### Rendre la séquence en vidéo cinématographique (Unreal Engine 5.9 + FFmpeg) et convertir un .blend | Render the sequence as a cinematic video (Unreal Engine 5.9 + FFmpeg) and convert a .blend
```terminal
humalis importer-blender villa.blend --sortie villa.glb
humalis compile visite.humalis --cible unreal --sortie visite-ue
humalis filmer visite.humalis --sequence visite --cible unreal --sortie visite.mp4 --qualite cinema
humalis filmer visite.humalis --sequence visite --cible unreal --format prores --sortie visite.mov
```

### Faire du jeu un projet Godot, puis l'exporter (bureau, web, Android et l'AAB du Play Store, iOS) | Turn the game into a Godot project, then export it (desktop, web, Android and the Play Store AAB, iOS)
```terminal
humalis compile jeu.humalis --cible godot --sortie jeu-godot
godot --path jeu-godot
sh jeu-godot/publier.sh macos
sh jeu-godot/publier.sh web
sh jeu-godot/publier.sh play
```

### Poser dans le jeu un composant écrit à la main pour Godot | Place a hand-written component for Godot in the game
```humalis racine
utiliser composant "Ocean" sur web "./ocean.js" et sur godot "./ocean.gd"

page "plage" :
    scene 3d "plage" de 960 par 540 avec description "Une plage au coucher du soleil" :
        camera a 0, 4, 9 regardant 0, 0, 0
        Ocean a 0, 0, 0 avec hauteur des vagues 0,5
```

### Faire du jeu un projet Unreal Engine (module C++), le compiler puis le lancer | Turn the game into an Unreal Engine project (C++ module), build it, then run it
```terminal
humalis compile jeu.humalis --cible unreal --sortie jeu-unreal
sh jeu-unreal/construire.sh
sh jeu-unreal/jouer.sh
sh jeu-unreal/jouer.sh --hors-ecran 300
```

### Empaqueter le jeu Unreal pour macOS, iOS ou Android (Windows : publier.ps1) | Package the Unreal game for macOS, iOS or Android (Windows: publier.ps1)
```terminal
sh jeu-unreal/publier.sh macos
HUMALIS_EQUIPE=ABCDE12345 sh jeu-unreal/publier.sh ios
sh jeu-unreal/publier.sh android
```

### Jouer dans les salons depuis Unreal : l'origine à autoriser sur le serveur | Play in rooms from Unreal: the origin to allow on the server
```terminal
humalis compile jeu.humalis --cible unreal --sortie jeu-unreal --serveur https://jeux.exemple.fr
HUMALIS_WEBSOCKET_ORIGINES=http://jeux.exemple.fr
```

### Filmer l'exemple « La Villa et le Coupé » | Film the example, the Villa and the Coupé
```terminal
humalis lancer exemples/cinema/villa/villa.humalis
humalis filmer exemples/cinema/villa/villa.humalis --cible unreal --qualite apercu --sortie villa.mp4
```

### Poser dans le jeu un acteur C++ écrit à la main pour Unreal | Place a hand-written C++ actor for Unreal in the game
```humalis racine
utiliser composant "Ocean" sur web "./ocean.js" et sur unreal "./natif/Ocean.cpp"

page "plage" :
    scene 3d "plage" de 960 par 540 avec description "Une plage au coucher du soleil" :
        camera a 0, 4, 9 regardant 0, 0, 0
        Ocean a 0, 0, 0 avec hauteur des vagues 0,5
    a chaque image :
        tourner la camera de 0,1
```

## Les programmes | Programs | programmes

### Écrire un programme en ligne de commande | Write a command-line program
```humalis complet
programme :
    afficher "Bonjour"
```

### Lire ses arguments et un fichier | Read its arguments and a file
```humalis complet
programme :
    si arguments est vide :
        afficher erreur "Donnez le fichier à lire"
        quitter avec le code 2
    calcul chemin = element 1 de arguments
    lire le fichier chemin dans contenu
    calcul lignes = decouper contenu par "{a la ligne}"
    afficher "{nombre de lignes} lignes"
```

### Écrire dans un fichier | Write to a file
```humalis complet
programme :
    variable compte = dictionnaire vide
    changer valeur de "pommes" dans compte par 3
    ecrire en json de compte dans le fichier "compte.json"
    ajouter "fini" au fichier "journal.txt"
```

### Lancer, ou compiler en code machine et en WebAssembly | Run, or compile to machine code and WebAssembly
```terminal
humalis lancer mots.humalis -- texte.txt
humalis compile mots.humalis --cible programme --natif --sortie mots
humalis compile mots.humalis --cible programme --wasm --sortie mots-wasm
```

## Les tableaux de données | Data tables | tableaux

### Lire un fichier de données et le résumer | Read a data file and summarise it
```humalis complet
programme :
    variable produits = lire tableau "produits.csv"
    variable bilan = resume de produits :
        calcul total = somme de prix
        calcul combien = nombre de produits
        regroupe par nom
    afficher bilan
```

### Filtrer, trier, garder les premiers | Filter, sort, keep the first ones
```humalis complet
programme :
    variable produits = lire tableau "produits.csv"
    afficher les 10 premiers de (trier (produits dont prix est superieur a 5) par prix decroissant)
```

### Montrer un tableau dans une page, 50 lignes à la fois | Show a table in a page, 50 rows at a time
```humalis complet
page "analyse" :
    calcul produits = lire tableau "produits.csv"
    calcul chers = trier produits par prix decroissant
    si chers est en chargement :
        texte "Calcul en cours…"
    texte "Total : {somme de produits.prix}"
    tableau chers par 50
```

### Lire le fichier choisi par la personne | Read the file the person chose
```humalis complet
type produit :
    nom : texte
    prix : nombre

page "import" :
    variable choisi = rien
    fichier "Choisir un fichier" dans choisi accepte ".csv"
    calcul produits (tableau de produit) = lire tableau choisi
    tableau produits par 50
```

### Importer un fichier dans les données du serveur | Import a file into the server's data
```humalis complet
serveur "boutique" :
    donnee produit :
        nom : texte
        prix : nombre
    route "produits" :
        tout le monde peut lire produit
        seul admin peut creer produit
    tous les jours a 4 h :
        pour chaque l dans lire tableau "imports/produits.csv" :
            creer produit avec nom = l.nom et prix = l.prix
```

## Les cartes et les robots | Boards and robots | cartes

### Nommer ses broches et démarrer la carte | Name its pins and start the board
```humalis complet
branchements :
    voyant sur la broche 2 en sortie

micrologiciel pour "esp32-s3" :
    allumer voyant
    afficher "démarrage"
```

### Faire clignoter avec une minuterie | Blink with a timer
```humalis complet
branchements :
    voyant sur la broche 2 en sortie

toutes les 500 millisecondes :
    basculer voyant

micrologiciel pour "esp32-s3" :
    allumer voyant
```

### Réagir à un bouton | React to a button
```humalis complet
branchements :
    voyant sur la broche 2 en sortie
    bouton sur la broche 0 en entree, tiree vers le haut

quand bouton descend :
    basculer voyant

micrologiciel pour "esp32-s3" :
    eteindre voyant
```

### Une tâche en temps réel, avec son échéance | A real-time task, with its deadline
```humalis complet
branchements :
    ventilateur sur la broche 6 en modulation a 25 kilohertz, entre 0 et 90 %
    sonde sur la broche 1 en analogique

tache mesure toutes les 100 millisecondes, priorite haute, au plus 5 millisecondes :
    si tension de sonde est plus grand que 1,5 volts :
        regler ventilateur a 80 %
    sinon :
        regler ventilateur a 20 %

micrologiciel pour "esp32-s3" :
    afficher "démarrage"
```

### Compiler pour la carte, ou l'essayer sans matériel | Compile for the board, or try it without hardware
```terminal
humalis lancer ventilation.humalis
humalis compile ventilation.humalis --cible carte --sortie ventilation-esp32
```

### Un nœud ROS 2 qui reçoit et publie | A ROS 2 node that receives and publishes
```humalis complet
noeud "base_mobile" :
    parametre vitesse_max = 0,5 metres par seconde
    variable odometrie (Odometry)

    recevoir commande (Twist) sur "/cmd_vel" :
        variable v = commande.lineaire.x
        si v est superieur a vitesse_max :
            changer v par vitesse_max
        changer odometrie.vitesse.lineaire.x par v

    publier odometrie sur "/odom" toutes les 100 millisecondes
```

### Arrêter les moteurs quand les ordres cessent | Stop the motors when orders stop
```humalis complet
noeud "base_mobile" :
    variable odometrie (Odometry)

    recevoir commande (Twist) sur "/cmd_vel" :
        changer odometrie.vitesse.lineaire.x par commande.lineaire.x

    publier odometrie sur "/odom" toutes les 100 millisecondes

superviser base_mobile :
    si aucune commande depuis 500 millisecondes :
        changer odometrie.vitesse.lineaire.x par 0 metres par seconde
        arreter les moteurs
```

### Décrire le robot pour le simulateur | Describe the robot for the simulator
```humalis complet
robot "base" :
    chassis : boite de 30 par 14 par 8 centimetres, 2 kilogrammes
    roue gauche : cylindre de 3,5 centimetres de rayon et 2 centimetres de large, 60 grammes, a -4, 8, -2 centimetres
    moteur gauche : fait tourner roue gauche, 0,3 newtons metres au plus, commande par moteur_gauche et sens_gauche
    codeur gauche : sur roue gauche, 20 fentes par tour, vers codeur_gauche
    laser : sur le chassis a 0, 0, 6 centimetres, 360 rayons, de 0,1 a 8 metres, publie sur "/scan"
    contact : a l'avant du chassis, vers pare_chocs
```

### Un monde simulé | A simulated world
```humalis complet
monde "salle" :
    sol de 8 par 6 metres avec frottement 0,9
    cube "mur" a 0, -0,4, 0,25 de 0,1 par 2,4 par 0,5 metres
    cube "caisse" a 2, 1,6, 0,1 de 0,2 par 0,2 par 0,2 metres avec couleur rouge et masse 0,5
    robot "base" a -2,5, 0, 0 metres regardant vers 1, 0, 0
```

### Lancer les programmes dans le monde | Run the programs in the world
```terminal
humalis lancer base-mobile.humalis cerveau.humalis --monde salle.humalis --voir
humalis lancer base-mobile.humalis cerveau.humalis --monde salle.humalis --pendant 40 secondes --vitesse max
```

### Le monde dans Gazebo | The world in Gazebo
```terminal
humalis compile base-mobile.humalis cerveau.humalis --monde salle.humalis --cible gazebo --sortie salle-gz
cd salle-gz && docker compose up
```

### La simulation dans une page | The simulation in a page
```humalis complet
page "atelier" :
    simulation "salle" avec base_mobile et cerveau de 800 par 450
    bouton "Recommencer"
    quand l'utilisateur clique sur "Recommencer" :
        recommencer la simulation "salle"
```

### Vérifier en simulation | Check in simulation
```humalis complet
test "la base évite le mur" dans le monde "salle" avec base_mobile et cerveau :
    simuler pendant 10 secondes
    verifier qu'aucun contact n'a eu lieu entre "base" et "mur"
    verifier que la position de "base" en x est inferieure a 2,8 metres
    verifier que l'etat de base_mobile est egal a "normal"
```

## Les commandes | Commands | commandes

### Installer et créer un projet | Install and create a project
```terminal
npm install -g humalis
humalis nouveau mon-projet
```

### Lancer un fichier tout de suite, sans rien installer | Run a file right away, without installing anything
```terminal
humalis lancer mon-fichier.humalis
```

### Voir le site pendant que tu écris | See the site as you write
```terminal
humalis developper
```

### Chercher les erreurs | Look for errors
```terminal
humalis verifier mon-projet.humalis
```

### Remettre en forme | Tidy the formatting
```terminal
humalis formater mon-projet.humalis
```

### Lancer les tests | Run the tests
```terminal
humalis tester
```

### Mettre à jour l'application de bureau installée | Update the installed desktop app
```humalis racine
mises a jour depuis "https://telechargements.exemple.fr/boutique"

page "accueil" :
    titre "Boutique"
```

### Produire le projet : web, apple, android, windows, linux, serveur, programme, carte, ros2, godot ou unreal | Build the project: web, apple, android, windows, linux, serveur, programme, carte, ros2, godot or unreal
```terminal
humalis compile mon-projet.humalis --cible web --sortie mon-site
humalis compile mon-projet.humalis --cible web --statique --sortie mon-site-statique
humalis compile mon-projet.humalis --cible linux --sortie mon-application
```

### Un programme en ligne de commande | A command-line program
```humalis racine
programme :
    calcul chemin = element 1 de arguments
    lire le fichier chemin dans contenu
    afficher "{longueur de contenu} caractères"
    ecrire contenu dans le fichier "copie.txt"
    ajouter "copié" au fichier "journal.txt"
    quitter avec le code 0
```

```terminal
humalis compile mots.humalis --cible programme --sortie mots
node mots/programme.mjs texte.txt
humalis lancer mots.humalis -- texte.txt
```

## Le calcul scientifique | Scientific computing | calcul-scientifique

### Résoudre un système linéaire et trouver les valeurs propres | Solve a linear system and find eigenvalues
```humalis complet
programme :
    variable m = matrice [[3, 2], [1, 4]]
    variable x = resoudre systeme m et [7, 9]
    variable sym = matrice [[4, 1], [1, 3]]
    variable vp = valeurs propres de sym
    variable propre = vecteurs propres de sym
    afficher "{joindre x avec ", "}"
```

### Décomposer une matrice (LU, QR, Cholesky, SVD) | Factor a matrix (LU, QR, Cholesky, SVD)
```humalis complet
programme :
    variable m = matrice [[4, 1], [1, 3]]
    variable lu = decomposition lu de m
    variable qr = decomposition qr de m
    variable chol = decomposition cholesky de m
    variable svd = decomposition svd de m
    afficher "{element 1, 1 de chol} ; {joindre svd.valeurs avec ", "}"
```

### Calculer un spectre et une transformée de Fourier | Compute a spectrum and a Fourier transform
```humalis complet
programme :
    variable signal = [1, 0, -1, 0, 1, 0, -1, 0]
    variable amp = spectre de signal
    variable tf = transformee de fourier de signal
    variable retour = transformee inverse de fourier de tf
    afficher "{element 3 de amp} ; {joindre retour avec ", "}"
```

### Résoudre une équation différentielle (standard ou raide) | Solve an ordinary differential equation (standard or stiff)
```humalis complet
fonction ressort avec t (nombre) et y (liste de nombres) rend liste de nombres :
    rendre [element 2 de y, -4 * element 1 de y - 0,5 * element 2 de y]

programme :
    variable traj = resoudre equation differentielle ressort depuis [1, 0] de 0 a 2 avec pas 1
    variable raide = resoudre equation differentielle (t et y donne [-100 * element 1 de y]) depuis [1] de 0 a 1 avec pas 0,5 methode raide
    afficher "{nombre de traj}, {nombre de raide}"
```

### Statistiques avancées : variance, quantiles, corrélation, régression et test de Student | Advanced statistics: variance, quantiles, correlation, regression and Student's t-test
```humalis complet
programme :
    variable xs = [1, 2, 3, 4]
    variable ys = [2,1, 3,9, 6,2, 8,0]
    variable v = variance de xs
    variable s = ecart type echantillon de xs
    variable q = quantile 0,5 de xs
    variable cov = covariance de xs et ys
    variable corr = correlation de xs et ys
    variable reg = regression lineaire de xs et ys
    variable test = test de student de [10, 11, 10,5] et [14, 15, 14,5]
    afficher "{v}, {s}, {q}, {cov}, {corr}, {reg.pente}, {test.p}"
```

## Les pièges | Common traps | pieges

### Une comparaison a besoin de `est` | A comparison needs `est`
```faux page
si note > 10 :
    texte "Bien"
```
```humalis page
si note est superieure a 10 :
    texte "Bien"
```

### `est` a besoin d'une comparaison | `est` needs a comparison
```faux page
si note est bonne :
    texte "Bien"
```
```humalis page
si note est superieure a 10 :
    texte "Bien"
```

### Pas d'égal pour changer une valeur | No equals sign to change a value
```faux action
note = 3
```
```humalis action
changer note par 3
```

### `changer` va toujours avec `par` | `changer` always goes with `par`
```faux action
changer note en 3
```
```humalis action
changer note par 3
```

### Une variable se déclare avec `=` | A variable is declared with `=`
```faux page
variable compte vaut 3
```
```humalis page
variable compte = 3
```

### Un seul `avec` par élément | Only one `avec` per element
```faux page
texte "Bonjour" avec couleur bleu avec taille grande
```
```humalis page
texte "Bonjour" avec couleur bleu et taille grande
```

### Pas de virgule entre les options | No comma between options
```faux page
texte "Bonjour" avec couleur bleu, taille grande
```
```humalis page
texte "Bonjour" avec couleur bleu et taille grande
```

### Le texte d'un bouton va entre guillemets | A button's text goes in quotes
```faux page
bouton Valider
```
```humalis page
bouton "Valider"
```

### Le nom d'une page va entre guillemets | A page name goes in quotes
```faux page
lien "Contact" vers contact
```
```humalis page
lien "Contact" vers "contact"
```

### Pour changer de page : `rediriger vers` | To change page: `rediriger vers`
```faux action
aller vers "contact"
```
```humalis action
rediriger vers "contact"
```

### Un clic s'écrit toujours pareil | A click is always written the same way
```faux page
quand on clique sur "Commander" :
    afficher "Bien"
```
```humalis page
quand l'utilisateur clique sur "Commander" :
    afficher "Bien"
```

### Pour parcourir : `pour chaque … dans` | To go through a list: `pour chaque … dans`
```faux page
pour chaque p de panier :
    texte p
```
```humalis page
pour chaque p dans panier :
    texte p
```

### Pas de « alors » : le bloc s'ouvre par `:` | No « alors »: the block opens with `:`
```faux page
si note est superieure a 10 alors :
    texte "Bien"
```
```humalis page
si note est superieure a 10 :
    texte "Bien"
```

### Une requête s'écrit `envoyer requete vers` | A request is written `envoyer requete vers`
```faux action
envoyer "produits" dans produits
```
```humalis action
envoyer requete vers "produits" dans produits
```

### Une durée s'écrit en toutes lettres | A duration is written in full
```faux action
afficher "Prêt" pendant 3 s
```
```humalis action
afficher "Prêt" pendant 3 secondes
```

### Capturer une erreur | Capture an error

```humalis
quand une erreur arrive :
    envoyer requete vers "https://erreurs.exemple.fr/v1/envoi" avec message = erreur.message et pile = erreur.pile
```

### Montrer un tableau depuis un événement | Show a table from an event
```faux complet
page "analyse" :
    calcul produits = lire tableau "produits.csv"
    bouton "Voir"
    quand l'utilisateur clique sur "Voir" :
        tableau produits par 50
```

## Médias | Media | medias

### Enregistrer ou recadrer | Record or crop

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

## Déboguer | Debugging | deboguer

### Noter une valeur pendant le développement | Log a value during development

```humalis
page "panier" :
    variable panier = ["Livre", "Stylo"]
    variable total = 42.5
    bouton "Payer"
    quand l'utilisateur clique sur "Payer" :
        noter panier et total
        noter "Après paiement" et total * 2
```

### La ligne Humalis d'une erreur | The Humalis line of an error

```humalis
quand une erreur arrive :
    envoyer requete vers "https://erreurs.exemple.fr/v1/envoi" avec message = erreur.message et ligne = erreur.ligne et pile = erreur.pile
```

### L'inspecteur : variables, requêtes, droits refusés | The inspector: variables, requests, denied permissions

```terminal
humalis developper
```

## Optimisation | Optimisation | optimisation

### Optimiser un modèle linéaire ou en nombres entiers | Optimise a linear or mixed-integer model

```humalis
programme :
    variable plan = optimiser :
        choisir chaises (nombre entier entre 0 et 100)
        choisir tables (nombre entier entre 0 et 100)
        maximiser 30 * chaises + 50 * tables
        contrainte chaises + 2 * tables est inferieur ou egal a 120
        contrainte 2 * chaises + tables est inferieur ou egal a 100
        en au plus 5 secondes
    afficher "{plan.statut} : {plan.objectif}"
```

### Résoudre un fichier modèle .lp ou .mps | Solve a .lp or .mps model file

```humalis
programme :
    variable resultat = resoudre fichier modele "modeles/production.mps" en au plus 30 secondes
    afficher "{resultat.statut} : {resultat.objectif}"
```

### Contraintes combinatoires (CP-SAT) | Combinatorial constraints (CP-SAT)

```humalis
programme :
    variable plan = optimiser :
        choisir alice (booleen)
        choisir bruno (booleen)
        choisir claire (booleen)
        contrainte au moins 2 parmi [alice, bruno, claire]
        contrainte si alice alors non bruno
        en au plus 5 secondes
    afficher plan.statut
```

### Planifier des tournées de véhicules | Plan vehicle routes

```humalis
type client :
    nom : texte
    colis : nombre entier
    ouverture : nombre entier
    fermeture : nombre entier

programme :
    variable clients = [client avec nom "Boulangerie" et colis 12 et ouverture 0 et fermeture 120, client avec nom "Épicerie" et colis 8 et ouverture 60 et fermeture 240]
    variable trajets = matrice [[0, 5, 8], [5, 0, 4], [8, 4, 0]]
    variable plan = planifier tournees :
        depot 1
        arrets clients
        vehicules 2 avec capacite 25
        distances trajets
        demande colis
        fenetres de ouverture a fermeture
        duree de service 10
        en au plus 5 secondes
    afficher "{plan.statut} : {plan.distance_totale}"
```

### Planifier un emploi du temps | Schedule tasks on resources

```humalis
type operation :
    nom : texte
    duree : nombre entier
    poste : texte

programme :
    variable ops = [operation avec nom "Découpe" et duree 30 et poste "scie", operation avec nom "Assemblage" et duree 45 et poste "etabli"]
    variable horaire = planifier emploi du temps :
        taches ops avec duree duree et ressource poste
        horizon 120
        ordre "Découpe" avant "Assemblage"
        minimiser duree totale
        en au plus 5 secondes
    afficher "{horaire.statut} : {horaire.duree_totale}"
```

### Affecter des ressources à des créneaux | Assign resources to slots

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
    afficher "{rep.statut} : {rep.cout_total}"
```

### Optimiser dans une page web et sur le serveur | Optimise in a web page and on the server

```humalis
page "atelier" :
    titre "Atelier"
    variable statut = ""
    variable gain = 0
    texte "{statut} : {gain} €"
    bouton "Calculer"
    quand l'utilisateur clique sur "Calculer" :
        variable plan = optimiser :
            choisir chaises (nombre entier entre 0 et 100)
            choisir tables (nombre entier entre 0 et 100)
            maximiser 30 * chaises + 50 * tables
            contrainte chaises + 2 * tables est inferieur ou egal a 120
            contrainte 2 * chaises + tables est inferieur ou egal a 100
            en au plus 5 secondes
        changer statut par plan.statut
        changer gain par plan.objectif

serveur "atelier" :
    roles gerant
    donnee planning :
        statut : texte
        distance_totale : nombre
    route "plannings" :
        connecte peut lire planning
        seul gerant peut creer planning
        seul gerant peut faire "calculer_tournees" sur planning :
            calcul d = matrice [[0, 4, 8], [4, 0, 6], [8, 6, 0]]
            calcul tour = planifier tournees :
                depot 1
                vehicules 1
                distances d
                en au plus 10 secondes
            changer planning.statut par tour.statut
            changer planning.distance_totale par tour.distance_totale
```

### Contrainte non linéaire dans optimiser | Non-linear constraint in optimiser

```faux complet
programme :
    variable plan = optimiser :
        choisir x (nombre entre 0 et 10)
        choisir y (nombre entre 0 et 10)
        contrainte x * y est inferieur ou egal a 20
    afficher plan.statut
```

### Cycle de précédences dans un emploi du temps | Precedence cycle in a schedule

```faux complet
type operation :
    nom : texte
    duree : nombre entier

programme :
    variable ops = [operation avec nom "A" et duree 10, operation avec nom "B" et duree 20]
    variable horaire = planifier emploi du temps :
        taches ops avec duree duree
        horizon 60
        ordre "A" avant "B"
        ordre "B" avant "A"
    afficher horaire.statut
```

## La vision par ordinateur | Computer vision | vision

### Traiter une image et détecter taches, lignes et codes QR | Process an image and detect blobs, lines and QR codes

```humalis complet
programme :
    lire les octets du fichier "scene.png" dans img
    variable gris = niveaux de gris de img
    variable petite = gris redimensionnee a 320 par 240
    variable douce = flou de petite de 5 pixels
    variable contours = bords de douce
    variable p = pixel de img a 10, 20
    variable taches = taches de couleur rouge dans img
    variable precises = taches de couleur "#d03030" a 20 pres dans img
    variable cible = la plus grande de taches
    variable segs = lignes dans contours
    variable qrs = codes qr dans img
    afficher "{petite.largeur}x{petite.hauteur} p={p.rouge} t={nombre de precises} s={cible.surface} l={nombre de segs} q={nombre de qrs}"
    enregistrer contours dans "vue.png"
```

### Suivre une tache sur un robot ROS 2 | Track a colour blob on a ROS 2 robot

```humalis complet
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

### Marqueurs, étalonnage, objets ONNX et flux optique | Markers, calibration, ONNX objects and optical flow

```humalis complet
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

## Calcul symbolique | Symbolic maths | symbolique

### Symboles, formules exactes et export LaTeX | Symbols, exact formulas and LaTeX export

```humalis complet
programme :
    symbole x, y
    variable f = (1 / 3) * puissance de x par 3 - 3 * x + 1
    variable g = lire formule "sin(x)^2 + cos(x)^2"
    variable eq = g est equivalente a 1
    afficher "{f} ; {en latex de f} ; {eq}"
```

### Dérivées, simplification, factorisation, substitution et évaluation | Derivatives, simplification, factoring, substitution and evaluation

```humalis complet
programme :
    symbole x, y
    variable f = puissance de x par 3 - 3 * x + 1
    variable df = derivee de f par rapport a x
    variable d2f = derivee d'ordre 2 de f par rapport a x
    variable p = developper (puissance de (x + 1) par 3)
    variable q = factoriser (puissance de x par 2 - 1)
    variable s = simplifier (puissance de (sinus de x) par 2 + puissance de (cosinus de x) par 2)
    variable h = substituer x par y + 1 dans df
    variable v = evaluer df avec x = 2
    variable grad = gradient de (puissance de x par 2 + x * y) par rapport a [x, y]
    variable c = valeur numerique de (pi / 6)
    afficher "{df} ; {d2f} ; {p} ; {q} ; {s} ; {h} ; {v} ; {joindre grad avec ", "} ; {c}"
```

### Équations, systèmes, intégrales, séries et limites | Equations, systems, integrals, series and limits

```humalis complet
programme :
    symbole x, y
    variable r = resoudre equation (puissance de x par 2 - 5 * x + 6) est egal a 0 pour x
    variable rc = resoudre equation (puissance de x par 2 + 1) est egal a 0 pour x dans les complexes
    variable sys = resoudre equations [x + y est egal a 5, 2 * x - y est egal a 1] pour [x, y]
    variable prim = primitive de (3 * puissance de x par 2 + cosinus de x) par rapport a x
    variable aire = integrale de (3 * puissance de x par 2 + cosinus de x) par rapport a x de 0 a pi
    variable dl = serie de (sinus de x) par rapport a x autour de 0 a l'ordre 5
    variable lim1 = limite de (sinus de x / x) quand x tend vers 0
    variable lim2 = limite de (1 / x) quand x tend vers 0 par la droite
    variable lim3 = limite de ((2 * x + 1) / (x + 3)) quand x tend vers infini
    afficher "{joindre r avec ", "} ; {joindre rc avec ", "} ; x={valeur de "x" dans sys} ; {prim} ; {aire} ; {dl} ; {lim1} ; {lim2} ; {lim3}"
```

### Convertir en fonction numérique, web et serveur | Convert to numeric function, web and server

```humalis complet
programme :
    symbole x
    variable potentiel = (1 / 2) * puissance de x par 2
    variable force = en fonction de x de (-1 * (derivee de potentiel par rapport a x))
    variable vals = transformer [-1, 0, 1] avec force
    afficher joindre vals avec ", "
```

```humalis complet
page "calculatrice" :
    titre "Calculatrice symbolique"
    variable saisie = "x^3 - 3*x + 1"
    variable resultat = ""
    champ saisie avec indice "Formule en x"
    texte resultat
    bouton "Dériver"
    quand l'utilisateur clique sur "Dériver" :
        symbole x
        variable f = lire formule saisie
        variable df = derivee de f par rapport a x
        changer resultat par "{df}"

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

### Formule malformée dans lire formule | Malformed expression in lire formule

```faux complet
programme :
    variable f = lire formule "x^2 + (3*x"
    afficher f
```

