# Humalis pour VS Code

[Humalis](https://humalis.dev) est un langage en français pour tout programmer : des sites, des applications mobiles et de bureau, des serveurs, des jeux, des programmes, le micrologiciel d'une carte électronique et des robots.

Cette extension vous aide à l'écrire. Elle signale vos erreurs pendant que vous tapez, explique chaque mot du langage et complète ce que vous écrivez.

```humalis
page "accueil" :
    titre "Bienvenue"
    variable visites = 0
    bouton "Ajouter"
    quand l'utilisateur clique sur "Ajouter" :
        changer visites par visites + 1
    texte "{visites} visites"
```

## Ce qu'elle fait

- **Les erreurs en direct.** Le compilateur est inclus dans l'extension : rien d'autre à installer. Une erreur est soulignée en rouge et un avertissement en jaune, à la bonne ligne, avec une explication en français. Un fichier utilisé par un autre (`utiliser fichier "…"`) est vérifié avec tout son projet.
- **Une fiche sur chaque mot.** Survolez un mot pour lire ce qu'il fait, avec un exemple et ce qu'il produit sur chaque cible. Survolez une variable, une page ou une route pour voir où elle est déclarée.
- **Une complétion qui suit la place du curseur.** Dans une page, les éléments et les événements. Dans un serveur, ses données et ses routes. Après `avec`, les options et les styles. Dans `vers "…"`, vos pages. Après `p.`, les champs de la donnée et les méthodes de son type.
- **Aller à la déclaration** (F12 ou Ctrl+clic) : d'une variable à sa déclaration, d'un lien à sa page, d'une requête à sa route, y compris d'un fichier à l'autre.
- **Le plan du document** (Ctrl+Maj+O) : pages, composants, types et leurs méthodes, programme, serveur avec ses données et ses routes.
- **La coloration du code**, jusqu'aux textes et aux `{variable}`. Une variable qui porte le nom d'un mot du langage reste colorée comme une variable.
- **Le débogueur.** Posez un point d'arrêt dans la marge d'un fichier `.humalis`, puis F5 (ou « Humalis : Déboguer ce fichier ») : le programme s'arrête sur votre ligne, avance pas à pas d'une ligne Humalis à l'autre et montre ses variables. Pour le site (Chrome ou Edge, avec `humalis developper`), le serveur (Node) et l'application Mac (lldb, fourni avec Xcode). Dans `launch.json` : `"type": "humalis"`, `"cible": "web"`, `"serveur"` ou `"apple"`, et `"programme"`.
- **La mise en forme** avec la commande « Formater le document », la même que `humalis formater`. Un fichier qui contient une erreur n'est pas modifié.
- **Quelques aides à l'écriture** : l'indentation après une ligne qui finit par `:`, la fermeture de `""`, `[]` et `{}`, et des extraits pour `page`, `variable`, `si`, `sinon`, `pour` et `quand`, ainsi que pour les nouveautés : `discussion`, `appel`, `reunion`, `en-direct`, `widget`, `donnee-locale`, `cle-acces`, `media`, `erreur`, `composant-natif` et `style-natif`.

## Tout le langage

L'extension connaît le langage de Humalis 4.1.0, y compris les constructions les plus récentes :

- **Les programmes :** `programme :`, `arguments`, `lire le fichier … dans …`, `ecrire … dans le fichier …`, `quitter avec le code …`, les options de la ligne de commande, et `--cible programme` (Node, code machine avec `--natif`, ou WebAssembly avec `--wasm`).
- **Les types :** `type compte :` et ses champs, ses méthodes (`mien.deposer(5)`), les rôles (`role affichable :`), les tuples, `(client ou rien)`, `(nombre entier)`, les décimaux exacts et les unités (`100 metres`, `{v en kilometres par heure}`).
- **Les jeux :** `scene "terrain" de 800 par 600 :`, `a chaque image :`, `scene 3d`, `rendu realiste`, la physique, le son 3D, `salon "circuit" jusqu'a 4 joueurs`, et `sur la carte graphique`.
- **Les cartes électroniques :** `branchements :`, `micrologiciel pour "esp32-s3" :`, les tâches en temps réel, `quand bouton descend :`, les bus et leurs pilotes, et `--cible carte`.
- **Les robots :** `noeud "base_mobile" :`, `recevoir … sur "/cmd_vel" :`, `publier … toutes les 100 millisecondes`, `superviser base_mobile :`, et `--cible ros2`.
- **L'intelligence artificielle :** `ia "rapide"`, `ia "locale" sur l'appareil sinon sur le serveur`, `demander a ia … comme demande`, `classer … parmi …`, `agent "coach" avec ia "locale" :`, `parler a agent "coach"`, et `transcrire note dans texte_dit`.
- **Les données et les calculs :** `lire tableau "ventes.csv"`, `resume de … :`, `requete sql :`, `optimiser :`, `planifier tournees :`, `symbole x` et `derivee de f par rapport a x`, `resoudre equation differentielle …`.
- **La vision et les robots simulés :** `taches de couleur rouge dans img`, `codes qr dans img`, `objets dans img avec le modele "…"`, `robot "base" :`, `monde "salle" :` et `simulation "salle"`.
- **Le cinéma et les moteurs de jeu :** `sequence "visite" de 1920 par 1080 a 24 images par seconde :`, `--cible godot` et `--cible unreal`.
- **Les tâches et le réseau :** `lancer tache f(x) dans t`, les canaux, le calcul `en parallele`, TCP, UDP et WebSocket.

- **Les cibles natives :** `--cible apple`, `--cible android`, `--cible windows`, et les portes de sortie `utiliser composant "Carte" sur apple "….swift" et sur android "….kt" et sur windows "….cs"`, `paquet android`, `paquet windows`, `utiliser style "….swift" sur apple`.
- **Le temps réel :** `discussion "support" entre client et agent`, `appeler en video contact`, `decrocher`, `raccrocher`, `salle "classe" pour eleve et professeur animee par professeur`, `reunion "classe"`, `couper micro de p`.
- **Les formes d'application :** `widget`, `activite en direct`, `tuile`, `commande vocale`, `clavier`, `raccourcis de l'icone`, `menu clic droit`, `page "x" sur montre`, `page "x" dans la barre du systeme`.
- **Les médias :** `enregistrer audio dans note`, `enregistrer video dans clip`, `scanner document dans facture`, `recadrer photo`.
- **Les données et les comptes :** `donnee locale notes avec chiffree :`, `synchronisee avec "notes"`, `connexion par cle d'acces`, `double authentification`, `ajouter cle d'acces`.
- **Les erreurs :** `quand une erreur arrive :`, avec `erreur.message`, `erreur.pile`, `erreur.ligne`, `erreur.page` et `erreur.version` ; `noter panier et total` écrit des valeurs dans la console du développement.
- **Les styles écrits en Humalis :** `style "carte" :` puis une propriété par ligne (`fond blanc`, `arrondi 12`, `ombre douce`).
- **Les conditions et les champs :** `si actif :`, `bouton "Payer" avec desactive si panier est vide`, `champ "Référence" avec desactive`, `champ "Nom" avec valeur nom`, `lien "Notre site" vers site`, `video "presentation.mp4" avec commandes`.
- **Les textes :** `{a la ligne}`, `{prix en lettres}`, `{jour en date longue avec majuscule}`, `initiales de nom`.
- **Le serveur :** `seul son auteur peut modifier et supprimer avis`, `donnees de depart pour produit :`, `telephone : texte (avant "tel")`.
- **Les langues :** `langues : francais, anglais avec adresse par langue`, et l'espagnol, le portugais, le swahili et le lingala.
- **Les messages d'un site :** `erreurs pendant 5 secondes`.
- **Les comptes :** `emails`, `invitations vers "bienvenue"`, `mot de passe oublie vers "bienvenue"`, `seul admin peut lire comptes`, et dans les pages `inviter champ "Adresse" comme admin`, `demander un lien de mot de passe pour champ "Email"`, `choisir le mot de passe avec champ "Nouveau"`.
- **Ce que le serveur décide :** `au depart "en_attente"`, `calcule somme prix de produit par refs`, `au plus prix de zone par commune`, `liste de texte du site`, `non vide`.
- **Les routes :** `tout le monde peut lire suivi par identifiant`, et `quand commande est cree :` suivi de `envoyer email …` ou `creer … avec … dans …`.

## Pour commencer

1. Installez l'extension.
2. Créez un fichier `accueil.humalis` et collez l'exemple ci-dessus.
3. Survolez `bouton` pour lire sa fiche, puis retirez une espace au début d'une ligne : l'erreur apparaît aussitôt.

Pour compiler et lancer votre programme, il vous faut la commande `humalis` :

```bash
npm install -g humalis
```

Les tests écrits en Humalis (`*.test.humalis`) se lancent depuis le terminal avec `humalis tester`.

Le guide complet est sur [humalis.dev](https://humalis.dev).

## Avec un autre éditeur

Le même serveur de langage (LSP) est livré avec Humalis : `npm install -g humalis` (Node 24 ou plus récent) installe la commande, qu'un éditeur lance ainsi :

```bash
humalis editeur --stdio
```

Il offre les mêmes erreurs en direct, le survol, la complétion, la déclaration, le plan, la coloration des noms et la mise en forme. Les extensions et les réglages des autres éditeurs sont dans le dossier [`editeur`](https://github.com/emch04/humalis/tree/main/editeur) du dépôt :

| Éditeur | Dans le dépôt |
|---|---|
| IntelliJ IDEA, Android Studio, WebStorm, Rider, PyCharm | `editeur/jetbrains` (extension, avec LSP4IJ) |
| Zed | `editeur/zed` (extension) |
| Visual Studio 2022 (17.14) et 2026 | `editeur/visual-studio` (extension) |
| Neovim 0.11 ou plus récent | `editeur/neovim/humalis.lua` |
| Helix 25.07 ou plus récent | `editeur/helix/languages.toml` |
| Emacs 29 ou plus récent (eglot) | `editeur/emacs/humalis-mode.el` |
| Sublime Text 4 (module LSP) | `editeur/sublime/Humalis` |

La coloration des mots du langage dans Zed, Helix et Neovim vient de la grammaire tree-sitter de `editeur/tree-sitter-humalis`.

## Licence

Voir le fichier [LICENSE](LICENSE).
