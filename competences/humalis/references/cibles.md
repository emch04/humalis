# Construire et lancer chaque cible

`humalis verifier` dit si le programme est juste ; il ne dit pas si l'application démarre. Pour chaque cible visée,
compile, construis avec l'outil de la plateforme, puis lance. Le détail est dans
[le guide, « Les commandes »](../../../docs/guide.md) et « Ce que chaque cible sait faire ».

## Le web

```sh
humalis lancer app.humalis                              # en local, avec rechargement
humalis compile app.humalis --cible web --sortie site   # le site à publier
humalis compile app.humalis --cible web --statique --sortie site
```

Preuve : la page s'ouvre dans un navigateur, sans erreur dans la console, et ses actions marchent.

## Apple (iPhone, iPad, Mac)

```sh
humalis compile app.humalis --cible apple --sortie apple --equipe ABCDE12345
```

Puis ouvre le projet `.xcodeproj` produit dans Xcode (ou construis avec `xcodebuild`), et lance-le sur le simulateur
et, si possible, sur un vrai appareil. Un vrai iPhone a bien moins de mémoire de pile que le simulateur : c'est là que
sortent certains défauts.

Preuve : l'application se construit, démarre et reste ouverte ; ses écrans s'affichent en clair et en sombre.

## Android

```sh
humalis compile app.humalis --cible android --sortie android
cd android && gradle assembleDebug
```

Preuve : Gradle finit par « BUILD SUCCESSFUL » et produit l'APK ; l'application démarre sur un émulateur ou un
appareil.

## Windows

```sh
humalis compile app.humalis --cible windows --sortie windows
cd windows && dotnet build
```

Le projet (C# et WPF) se construit aussi sur un Mac, mais il ne se lance que sous Windows 10 ou 11.

Preuve : `dotnet build` finit sans erreur, puis l'application s'ouvre sous Windows.

## Le serveur

```sh
humalis compile app.humalis --cible serveur --sortie serveur
cd serveur && npm install
cp .env.exemple .env      # puis remplir ce que le fichier demande
npm test                  # vérifie chaque règle d'accès
npm run build && npm start
```

Preuve : `npm test` passe (chaque droit de route est essayé), puis le serveur répond.

## Un programme en ligne de commande

```sh
humalis lancer programme.humalis -- arguments
humalis compile programme.humalis --cible programme --sortie programme
humalis compile programme.humalis --cible programme --natif --sortie programme   # en C
```

Preuve : le programme rend le bon résultat et le bon code de sortie.
