---
name: humalis
description: Écrire, vérifier et corriger des programmes Humalis (fichiers .humalis), le langage en français qui produit un site web, des applications Apple, Android et Windows, un serveur, un programme, un jeu ou le micrologiciel d'une carte. À utiliser pour créer ou modifier un fichier .humalis, lire une erreur du compilateur Humalis, ou construire et lancer une cible.
license: Licence Humalis, voir le fichier LICENSE du dépôt
---

# Écrire du Humalis

Humalis est un langage en français. Un fichier `.humalis` décrit des pages, des données, un serveur, un programme ou
un jeu ; `humalis compile … --cible …` en tire l'application de chaque plateforme. Cette page dit **comment
travailler** ; la grammaire est ailleurs, et il faut s'y fier plutôt qu'à sa mémoire :

- [llms.txt](../../llms.txt) : la grammaire en une page, avec un exemple complet qui compile, les phrases
  d'événements, d'actions et d'options, et les pièges fréquents. À lire une fois au début.
- [docs/guide.md](../../docs/guide.md) : le guide complet, par sujet (pages, serveur, fichiers, langues, commandes,
  ce que chaque cible sait faire). À chercher par titre, pas à lire en entier.
- [exemples/](../../exemples) : des projets complets qui compilent.
- [Construire et lancer chaque cible](references/cibles.md) : ce qui prouve qu'une application tourne vraiment.

## La boucle de travail

1. **Partir d'un exemple qui compile** (llms.txt, le guide, `exemples/`), puis l'adapter. Ne jamais assembler des mots
   isolés en espérant une phrase valide.
2. **Vérifier après chaque modification** : `humalis verifier fichier.humalis`. C'est rapide : lance-le souvent.
   - `--cible apple` (ou `android`, `windows`, `web`…) signale ce qu'une cible ne sait pas faire.
   - `--exigeant` ajoute les avertissements utiles avant une mise en production.
   - `--json` donne les diagnostics sous une forme facile à lire par programme.
3. **Lire l'erreur, puis corriger la ligne qu'elle cite.** Chaque message donne le fichier, la ligne, et souvent la
   phrase à écrire à la place. Ne réécris pas tout le fichier pour une erreur.
4. **Mettre en forme** : `humalis formater fichier.humalis` (ou `--verifier` pour seulement contrôler).
5. **Essayer** :
   - `humalis lancer fichier.humalis` : ouvre le site ou lance le programme en local ;
   - `humalis essayer` : une invite où chaque ligne Humalis donne son résultat ;
   - `humalis tester` : lance les fichiers `*.test.humalis` dans un vrai navigateur.
6. **Construire pour de vrai chaque cible visée** (voir [les cibles](references/cibles.md)). Une vérification verte ne
   prouve pas qu'une application démarre : seule la construction (Xcode, Gradle, dotnet…) et le lancement le
   prouvent.

Un défaut ne compte comme corrigé que lorsque la commande qui le montrait passe, et que la cible concernée se construit.

## Les règles d'écriture qui piègent le plus

- Indentation par **4 espaces**, jamais de tabulation. Une phrase qui finit par « : » ouvre un bloc indenté.
- Hors des guillemets, l'apostrophe est **droite** : `quand l'utilisateur clique sur`, jamais `l’utilisateur`.
- Les accents des mots du langage sont facultatifs (`créer` ou `creer`) ; les textes entre guillemets gardent les leurs.
- Les mots de liaison (`le`, `la`, `de`, `a`, `un`…) ne peuvent pas nommer une variable.
- Dans `{nom}`, les accolades n'acceptent qu'un nom de variable, sans calcul : calcule d'abord dans une variable.
- Un événement (`quand …`) s'écrit sous l'élément qu'il vise, jamais seul.
- Le vocabulaire est neutre : `bouton`, `page`, `texte`, `bloc`. Jamais `div`, `View` ou un autre mot de plateforme.
- Dans une application en plusieurs langues, chaque texte a sa version : `titre "Mes notes" en anglais "My notes"`.

## Ce qu'il ne faut jamais faire

- **Inventer une phrase.** Si une tournure n'est ni dans llms.txt ni dans le guide, cherche encore ; si elle n'existe
  pas, dis-le et propose-la, sans la deviner ni la contourner avec du code d'une plateforme.
- **Affaiblir un contrat pour faire passer la vérification** : élargir des bornes `entre … et …`, retirer un
  `exige que`, ouvrir les droits d'une route, supprimer un `essayer`. Si un contrat ne tient pas, dis lequel et
  pourquoi.
- **Inventer de la sécurité.** La connexion, les droits et les sessions passent par les phrases du serveur
  (`connecte peut creer avis`, `seul admin peut modifier produit`, `session astratra`), jamais par du code écrit à la
  main.
- **Ignorer un avertissement** d'accessibilité (une image sans `description`) ou de traduction : corrige-le.
- **Annoncer qu'une application marche** sans l'avoir construite et lancée sur sa cible.

## Trois exemples qui compilent

Un serveur avec ses droits, et une page qui lit et ajoute des notes :

```humalis
serveur "carnet" :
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
        afficher "Note ajoutée"
```

Une fonction avec son contrat (des bornes, et une condition exigée), dans un programme en ligne de commande :

```humalis
fonction moyenne avec total et compte (nombre entre 1 et 1000) rend nombre :
    exige que total est plus grand que 0
    rendre total / compte

programme :
    afficher moyenne(120, 4)
```

Une page en deux langues, avec un formulaire d'ajout ouvert par un bouton, dans une fenêtre qu'on peut fermer :

```humalis
langues : francais, anglais

page "projets" :
    titre "Mes projets" en anglais "My projects"
    bouton "Ajouter" en anglais "Add"
    quand l'utilisateur clique sur "Ajouter" :
        montrer "Nouveau projet"
    fenetre "Nouveau projet" :
        formulaire "projet" :
            champ "Nom" en anglais "Name" avec obligatoire
            bouton "Créer" en anglais "Create"
        quand le formulaire "projet" est soumis :
            afficher "Projet créé" en anglais "Project created"
            cacher "Nouveau projet"
```
