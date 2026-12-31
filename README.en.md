<p align="center">
  <img src="https://cdn.jsdelivr.net/npm/humalis@1/docs/logo/humalis-logo-carte.svg" alt="Humalis" width="360">
</p>

<p align="center"><a href="README.md">Français</a> · <strong>English</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/humalis"><img src="https://img.shields.io/npm/v/humalis" alt="npm"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Humalis%201.1-c1e928" alt="Licence"></a>
  <a href="https://github.com/emch04/astratra"><img src="https://img.shields.io/badge/server-Astratra-6f42c1" alt="Astratra"></a>
  <a href="https://hub.xerj.org/contributors/emch04"><img src="https://hub.xerj.org/contributors/emch04/badge.svg" alt="XERJ Corpus Hub contributor"></a>
</p>

# Humalis

**A programming language, in French, to create anything.**

Websites, apps, servers, games, programs and connected devices: you write in sentences, Humalis turns them into fast native code, on every platform.

**[humalis.dev](https://humalis.dev/en)**: the documentation, the cheat sheet, the examples and a playground to try it without installing anything.

```humalis
serveur "shop" :
    donnee produit :
        nom : texte
        prix : nombre
    route "produits" :
        tout le monde peut lire produit
        seul admin peut creer produit

page "home" :
    titre "Our products"
    variable produits = []
    quand la page se charge :
        envoyer requete vers "produits" dans produits
    pour chaque produit dans produits :
        texte "{produit.nom} : {produit.prix en euros}"
    bouton "Order"
    quand l'utilisateur clique sur "Order" :
        afficher "Thank you for your order!"
```

A database, a server with its access rights, a page: everything is in this file.

## Get started

You need [Node.js](https://nodejs.org) 24 or newer.

```sh
npm install -g humalis
humalis nouveau my-project
cd my-project
humalis developper
```

Your site runs on your computer and changes every time you save.

## What you can create

- **Websites and apps**: pages, forms, tables, charts, maps, several languages, dark mode, and your own CSS.
- **Their server**: database, accounts, access rights, payment, emails, notifications, files and PDFs.
- **AI**: answers written live, agents with their tools and their budget, dictation and spoken conversation.
- **Offline use**: the app opens without a network and sends the changes when it comes back.
- **Games and 3D scenes**: in the browser, with Godot or with Unreal Engine.
- **Programs and devices**: command-line tools, ESP32 boards, ROS 2 robots.

## One source, several targets

```sh
humalis compile my-project.humalis --cible apple --sortie my-app
```

| Target | What you get |
|---|---|
| `web` | a light website, one HTML page per address; with `--statique`, files ready to upload |
| `apple` | a SwiftUI app for iPhone, iPad and Mac |
| `android` | a Kotlin and Jetpack Compose app |
| `windows` | a C# and WPF app for Windows 10 and 11 |
| `linux` | an Electron app, which also runs on Mac and Windows |
| `serveur` | a Node server, with the [Astratra](https://github.com/emch04/astratra) packs |
| `programme` | a program for Node; in machine code with `--natif`, in WebAssembly with `--wasm` |
| `godot` | a game for Godot 4.6 or newer |
| `unreal` | a scene or a game for Unreal Engine 5.9 |
| `carte` | the firmware of an ESP32 board |
| `ros2`, `gazebo` | a ROS 2 robot, and its simulated world |

Every generated folder contains a `LISEZMOI.md` that says how to run it and publish it. The code is readable, and it is yours.

## Commands

| Command | What it does |
|---|---|
| `humalis nouveau <name>` | creates a project |
| `humalis essayer` | opens a command line: you type a sentence, you see the result |
| `humalis developper` | runs the site and updates it every time you save |
| `humalis lancer <file>` | runs a file right away, server included, with nothing to install |
| `humalis verifier <file>` | shows the errors, with their line |
| `humalis tester` | runs the tests written in Humalis |
| `humalis formater <file>` | formats the file |
| `humalis compile <file> --cible …` | produces the project of a target |

Errors are in French, and often suggest the fix:

```
Erreur, ligne 3 : le texte utilise {totl}, mais la variable « totl » n'est pas déclarée. Peut-être « total » ?
```

## Your editor

Humalis has an extension for [VS Code](https://marketplace.visualstudio.com/items?itemName=emch04.humalis), [Cursor, VSCodium and Windsurf](https://open-vsx.org/extension/emch04/humalis), the [JetBrains](https://plugins.jetbrains.com/plugin/36215) editors, [Visual Studio](https://marketplace.visualstudio.com/items?itemName=emch04.humalis-visualstudio) and Sublime Text.

## With an AI

Give [`llms.txt`](https://humalis.dev/llms.txt) to your assistant: it sums up the grammar and the pitfalls of the language. The package also contains the [`competences/humalis`](competences/humalis/SKILL.md) skill, to copy among those of your tool.

## Licence

[Humalis License](LICENSE.en.md) (the French text in [`LICENSE`](LICENSE) is authoritative): you may use, modify and share Humalis free of charge, but not sell it. Copyright 2026 The Humalis authors ("Les auteurs de Humalis"); Humalis was created by emch04 (see [`NOTICE`](NOTICE)).

The code Humalis produces (sites, apps, servers) belongs to you, with no obligations. The "Humalis" name and logo are not covered by the licence.
