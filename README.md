<p align="center">
  <img src="https://cdn.jsdelivr.net/npm/humalis@1/docs/logo/humalis-logo-carte.svg" alt="Humalis" width="360">
</p>

<p align="center"><strong>Français</strong> · <a href="README.en.md">English</a></p>

<p align="center">
  <a href="https://www.npmjs.com/package/humalis"><img src="https://img.shields.io/npm/v/humalis" alt="npm"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-Humalis%201.1-c1e928" alt="Licence"></a>
  <a href="https://github.com/emch04/astratra"><img src="https://img.shields.io/badge/serveur-Astratra-6f42c1" alt="Astratra"></a>
  <a href="https://hub.xerj.org/contributors/emch04"><img src="https://hub.xerj.org/contributors/emch04/badge.svg" alt="XERJ Corpus Hub contributor"></a>
</p>

# Humalis

**Un langage de programmation, en français, pour tout créer.**

Sites, applications, serveurs, jeux, programmes et objets connectés : tu écris en phrases, Humalis en fait du code natif et rapide, sur chaque plateforme.

**[humalis.dev](https://humalis.dev)** : la documentation, l'antisèche, les exemples et un bac à sable pour essayer sans rien installer.

```humalis
serveur "boutique" :
    donnee produit :
        nom : texte
        prix : nombre
    route "produits" :
        tout le monde peut lire produit
        seul admin peut creer produit

page "accueil" :
    titre "Nos produits"
    variable produits = []
    quand la page se charge :
        envoyer requete vers "produits" dans produits
    pour chaque produit dans produits :
        texte "{produit.nom} : {produit.prix en euros}"
    bouton "Commander"
    quand l'utilisateur clique sur "Commander" :
        afficher "Merci pour ta commande !"
```

Une base de données, un serveur avec ses droits, une page : tout est dans ce fichier.

## Commencer

Il faut [Node.js](https://nodejs.org) 24 ou plus récent.

```sh
npm install -g humalis
humalis nouveau mon-projet
cd mon-projet
humalis developper
```

Ton site tourne sur ton ordinateur et change à chaque enregistrement.

## Ce que tu peux créer

- **Des sites et des applications** : pages, formulaires, tableaux, graphiques, cartes, plusieurs langues, mode sombre, et ton propre CSS.
- **Leur serveur** : base de données, comptes, droits, paiement, e-mails, notifications, fichiers et PDF.
- **De l'IA** : des réponses qui s'écrivent en direct, des agents avec leurs outils et leur budget, la dictée et la conversation à voix haute.
- **Du hors ligne** : l'application s'ouvre sans réseau et envoie les changements à son retour.
- **Des jeux et des scènes 3D** : dans le navigateur, avec Godot ou avec Unreal Engine.
- **Des programmes et des objets** : outils en ligne de commande, cartes ESP32, robots ROS 2.

## Une source, plusieurs cibles

```sh
humalis compile mon-projet.humalis --cible apple --sortie mon-app
```

| Cible | Ce que tu obtiens |
|---|---|
| `web` | un site léger, une page HTML par adresse ; avec `--statique`, des fichiers prêts à déposer |
| `apple` | une application SwiftUI pour iPhone, iPad et Mac |
| `android` | une application Kotlin et Jetpack Compose |
| `windows` | une application C# et WPF pour Windows 10 et 11 |
| `linux` | une application Electron, qui tourne aussi sur Mac et Windows |
| `serveur` | un serveur Node, avec les packs [Astratra](https://github.com/emch04/astratra) |
| `programme` | un programme pour Node ; en code machine avec `--natif`, en WebAssembly avec `--wasm` |
| `godot` | un jeu pour Godot 4.6 ou plus récent |
| `unreal` | une scène ou un jeu pour Unreal Engine 5.9 |
| `carte` | le micrologiciel d'une carte ESP32 |
| `ros2`, `gazebo` | un robot ROS 2, et son monde simulé |

Chaque dossier produit contient un `LISEZMOI.md` qui dit comment le lancer et le publier. Le code est lisible, et il est à toi.

## Les commandes

| Commande | Ce qu'elle fait |
|---|---|
| `humalis nouveau <nom>` | crée un projet |
| `humalis essayer` | ouvre une ligne de commande : tu tapes une phrase, tu vois le résultat |
| `humalis developper` | lance le site et le met à jour à chaque enregistrement |
| `humalis lancer <fichier>` | fait tourner un fichier tout de suite, serveur compris, sans rien installer |
| `humalis verifier <fichier>` | montre les erreurs, avec leur ligne |
| `humalis tester` | joue les tests écrits en Humalis |
| `humalis formater <fichier>` | remet le fichier en forme |
| `humalis compile <fichier> --cible …` | produit le projet d'une cible |

Les erreurs sont en français, et proposent souvent la correction :

```
Erreur, ligne 3 : le texte utilise {totl}, mais la variable « totl » n'est pas déclarée. Peut-être « total » ?
```

## Ton éditeur

Humalis a une extension pour [VS Code](https://marketplace.visualstudio.com/items?itemName=emch04.humalis), [Cursor, VSCodium et Windsurf](https://open-vsx.org/extension/emch04/humalis), les éditeurs [JetBrains](https://plugins.jetbrains.com/plugin/36215), [Visual Studio](https://marketplace.visualstudio.com/items?itemName=emch04.humalis-visualstudio) et Sublime Text.

## Avec une IA

Donne [`llms.txt`](https://humalis.dev/llms.txt) à ton assistant : la grammaire et les pièges du langage y sont résumés. Le paquet contient aussi la compétence [`competences/humalis`](competences/humalis/SKILL.md), à copier dans celles de ton outil.

## Licence

[Licence Humalis](LICENSE) : tu peux utiliser, modifier et partager Humalis gratuitement, mais pas le vendre. Copyright 2026 Les auteurs de Humalis ; Humalis a été créé par emch04 (voir [`NOTICE`](NOTICE)).

Le code que Humalis produit (sites, applications, serveurs) t'appartient, sans aucune obligation. Le nom « Humalis » et son logo ne sont pas couverts par la licence.
