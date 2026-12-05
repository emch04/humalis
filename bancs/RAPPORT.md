# Humalis face à Rust, Go, C++, JavaScript et Python

Des bancs d'essai lancés pour de vrai, avec les mêmes données et le même algorithme dans chaque langage. La série
complète décrite ici a été mesurée le 5 décembre 2026 au soir, machine au repos, sur un MacBook Air M4 (10 cœurs,
16 Go, macOS 27.3), avec Humalis 4.0.0 (commit `f5772075`). Les chiffres complets (écarts types, minimums et
maximums, tailles de 100 000 et 1 million, versions exactes des outils) sont dans
[`resultats/resultats.md`](resultats/resultats.md) et [`resultats/resultats.json`](resultats/resultats.json) ;
tout se relance avec [`lancer-tout.sh`](lancer-tout.sh).

## En bref

Humalis apparaît deux fois dans les tableaux : **Humalis (C)**, le programme compilé en C par `--cible c` puis
`cc -O2`, et **Humalis**, le calcul compilé en JavaScript, qui tourne sur Node (voir
[« Les deux Humalis »](#les-deux-humalis)).

- **Compilé en C, Humalis est premier sur deux bancs de calcul.** spectral-norm : 24,1 ms, contre 26,3 en Rust,
  34,2 en Go et 34,4 en C++. binary-trees : 74,7 ms, contre 121 en Go, 239 en Rust et 253 en C++ (écrits sans
  arène). Toutes les sommes de contrôle sont identiques dans les sept colonnes.
- **Il démarre aussi vite que C++ et Rust** : 2,0 ms pour un programme qui écrit « Bonjour », contre 2,1 et 2,2
  (hyperfine : 1,3 ms, contre 1,1 et 1,3). C'est une égalité, pas une avance.
- **Sur Fibonacci, il est quatrième** : 23,4 ms, juste derrière Go (21,7) ; C++ et Rust font 15 ms.
- **Le tri reste loin du podium dans la cible C.** Le tri du langage sur 10 millions d'entiers prend 1 652 ms
  en C, derrière Python (1 502) : la cible C n'a pas encore de listes de nombres typées, chaque valeur passe par le
  type générique. Le tri fusion écrit à la main : 3 468 ms en C, contre 0,63 à 0,70 s pour C++, Rust et Go.
  C'est la piste numéro 1.
- **Compilé en JavaScript, Humalis va aussi vite que JavaScript écrit à la main** quand le code produit est direct
  (binary-trees 76,7 ms contre 76,8 ; Fibonacci 56,3 contre 56,8), et son tri du langage (212 ms pour 10 millions,
  par un tableau typé) bat Go, Python et `Array.sort`.
- **La mémoire de la cible C est celle d'un programme natif** : 1,5 à 1,7 Mo sur Fibonacci, spectral-norm et le
  démarrage, 9,6 Mo sur binary-trees (Rust 5,7, Go 15,9). Sur Node, Humalis pèse comme JavaScript (46 à 90 Mo).
- **Le serveur, à sécurité égale, est à 11 % d'Express** : 40 312 requêtes par seconde, contre 45 521 pour
  Express 5 avec la même pile de sécurité (pack `@astratra/saas-kit`). Avec quatre exemplaires (module `cluster`,
  100 connexions) : 92 713 contre 114 192. Sans aucune protection, Express seul fait 81 471, `node:http` 131 298 et
  Go 181 574. Le serveur Humalis prend plus de mémoire sous la charge (285 Mo contre 157 pour un processus).
- **Les limites par défaut tiennent** : sous la même charge, le serveur Humalis refuse l'essentiel des requêtes
  (c'est voulu) et sa mémoire reste à 131 Mo. Le défaut du 29 novembre (785 Mo dans le limiteur) ne se reproduit plus.
- **Compilation** : 0,28 à 0,30 s pour Humalis vers JavaScript (assemblage compris), 1,2 à 1,3 s vers un binaire
  (dont `cc -O2`), contre 0,04 à 0,46 s pour C++, 0,08 à 0,20 s pour Rust et 1,4 s pour Go à froid. Un binaire de la
  cible C pèse 241 à 257 Ko (C++ : 33 à 36 Ko, Rust : 460 à 500 Ko, Go : 2,4 Mo).
- **Expressivité** : à algorithme égal, Humalis s'écrit en autant ou moins de lignes que JavaScript et Python, et
  nettement moins que Rust, Go et C++ (binary-trees : 22 lignes, contre 23 en JavaScript, 27 en Python, 33 en C++,
  40 en Rust et 43 en Go).

## Les deux Humalis

**Humalis (C).** Les fichiers de [`c/`](c/) contiennent le même calcul que ceux des autres dossiers, avec un bloc
`programme :` qui lit ses arguments (et, pour le tri, le fichier binaire des données avec « lire les octets du
fichier » et « entier de »). `humalis compile … --cible c` produit le C et le compile avec `cc -O2` : le programme
tourne sans Node. Il écrit seulement son résultat ; son temps de calcul est estimé par son temps total moins le
démarrage d'un programme C vide produit par Humalis, mesuré de la même façon. Pour le tri : le temps total moins
celui du même programme qui lit le fichier sans trier. Ces mesures sont marquées d'une étoile dans les résultats
complets.

**Humalis (sur Node).** `humalis compile banc.humalis --cible web`, puis `rolldown --minify` assemble les fonctions
en un seul fichier, comme la construction d'un site. Un petit lanceur JavaScript
([`outils/lanceur-humalis.mjs`](outils/lanceur-humalis.mjs)) lit le fichier de données, appelle la fonction écrite
en Humalis et écrit le résultat : seul le calcul chronométré est du Humalis. Le temps total et la mémoire comprennent
ce lanceur et Node.

**Le serveur.** La cible `serveur` produit un vrai serveur Node : Express 5 et les packs de sécurité Astratra
(sessions, CSRF, limites de débit, en-têtes, ETag). Il est comparé à Express 5 avec la même pile de sécurité
([`http/js/express-securite.mjs`](http/js/express-securite.mjs)), à Express 5 seul, à `node:http`, à
`http.server` de Python et à `net/http` de Go. Pour la mesure, la limite de débit d'Humalis est levée
(`HUMALIS_LIMITE_API`), sauf sur la ligne « limites par défaut ».

## Résultats

Les temps sont des médianes, en millisecondes.

### Calcul

| Langage | spectral-norm (1 000) | binary-trees (16) | Fibonacci récursif (35) |
|---|---:|---:|---:|
| **Humalis (C)** | **24,1** | **74,7** | **23,4** |
| Rust | 26,3 | 238,9 | 15,6 |
| C++ | 34,4 | 253,1 | 15,2 |
| Go | 34,2 | 121,0 | 21,7 |
| JavaScript | 50,7 | 76,8 | 56,8 |
| **Humalis** (sur Node) | **59,5** | **76,7** | **56,3** |
| Python | 3 186,8 | 1 573,6 | 556,6 |

### Tri de 10 millions d'entiers

Temps du tri seul, puis la mémoire maximale du processus.

| Langage | Tri du langage | Mémoire (Mo) | Tri fusion écrit à la main | Mémoire (Mo) |
|---|---:|---:|---:|---:|
| Rust | 107,7 | 78,0 | 637,6 | 154,3 |
| C++ | 166,9 | 141,9 | 631,5 | 218,2 |
| JavaScript (`Int32Array`) | 166,9 | 128,0 | — | — |
| **Humalis** (sur Node) | **212,5** | **588,2** | **2 507,1** | **701,4** |
| Go | 652,4 | 81,3 | 698,6 | 157,7 |
| Python | 1 501,7 | 509,4 | 13 773,8 | 625,0 |
| **Humalis (C)** | **1 651,9** | **614,2** | **3 468,3** | **614,2** |
| JavaScript | 1 856,5 | 522,4 | 1 719,5 | 513,9 |

Le tri du langage n'est pas le même algorithme d'un langage à l'autre (TimSort, pdqsort, introsort, tableau typé) ;
seul le tri fusion l'est.

### Démarrage et mémoire

Un programme qui écrit « Bonjour », lancé 30 fois.

| Langage | Total (ms) | hyperfine (ms) | Mémoire (Mo) |
|---|---:|---:|---:|
| **Humalis (C)** | **2,0** | **1,3** | **1,5** |
| C++ | 2,1 | 1,1 | 1,4 |
| Rust | 2,2 | 1,3 | 1,6 |
| Go | 2,4 | 1,7 | 4,0 |
| Python | 13,9 | 12,9 | 12,3 |
| JavaScript | 23,4 | 22,0 | 45,6 |
| **Humalis** (sur Node) | **24,6** | **23,1** | **46,6** |

### Serveur HTTP

`GET /api/messages`, 50 connexions (100 pour quatre exemplaires), 10 s mesurées avec oha, sur la même machine.

| Serveur | Requêtes/s | p99 (ms) | Non 2xx | Mémoire au repos → après la charge (Mo) |
|---|---:|---:|---:|---:|
| JavaScript (`node:http`) × 4 | 189 083 | 1,58 | 0 | 298,8 → 412,5 |
| Go (`net/http`) | 181 574 | 2,06 | 0 | 8,7 → 20,9 |
| Express 5 seul × 4 | 162 236 | 1,86 | 0 | 305,9 → 419,5 |
| JavaScript (`node:http`) | 131 298 | 0,75 | 0 | 62,4 → 106,6 |
| Express 5 + même sécurité × 4 | 114 192 | 2,42 | 0 | 360,2 → 672,2 |
| **Humalis × 4** | **92 713** | **3,27** | 0 | **419,2 → 1 140,8** |
| Express 5 seul | 81 471 | 1,20 | 0 | 64,4 → 106,9 |
| **Humalis** (limites par défaut) | 46 629 | 2,09 | **466 375** | 93,7 → 130,5 |
| Express 5 + même sécurité | 45 521 | 2,13 | 0 | 77,5 → 157,0 |
| **Humalis** | **40 312** | **2,38** | 0 | **93,5 → 284,7** |
| Python (`http.server`) | 32 994 | 5,16 | 0 | 21,5 → 29,4 |
| **Humalis** (SQLite) | 27 375 | 3,55 | 0 | 95,3 → 280,6 |

« Express 5 + même sécurité » : Express 5 avec le pack `@astratra/saas-kit`, la pile de sécurité du serveur Humalis.
Go emploie déjà tous les cœurs ; Node en emploie un par processus, d'où les lignes « × 4 » (module `cluster`). La
mémoire compte tous les exemplaires. Le serveur Humalis démarre en 124 à 179 ms (Express seul : 64 ms ; `node:http` :
36 ms).

### Compilation, taille, lignes de code

| Langage | Compilation (ms) | Taille produite | Lignes : tri | Fibonacci | binary-trees | spectral-norm |
|---|---:|---|---:|---:|---:|---:|
| **Humalis** (sur Node) | **279 à 303** (dont 54 à 59 d'assemblage) | **0,1 à 3,2 Ko** de JavaScript (+ Node) | **55** | **6** | **22** | **34** |
| **Humalis (C)** | **1 172 à 1 309** (dont `cc -O2`) | **241 à 257 Ko** | **75** | **7** | **23** | **35** |
| JavaScript | — | le source (0,3 à 2 Ko) + Node | 46 | 9 | 23 | 43 |
| Python | — | le source + Python | 60 | 11 | 27 | 40 |
| Rust | 79 à 199 | 460 à 500 Ko | 69 | 14 | 40 | 49 |
| C++ | 41 à 464 | 33 à 36 Ko | 56 | 12 | 33 | 44 |
| Go | 1 409 à 1 654 à froid, 36 à 39 cache rempli | 2,4 Mo | 79 | 20 | 43 | 59 |

Les lignes d'Humalis sur Node ne contiennent ni la lecture du fichier ni l'écriture du résultat (elles sont dans le
lanceur) ; celles d'Humalis (C) et des autres langages les contiennent.

## Méthode

- **Machine** : MacBook Air M4 (10 cœurs, 16 Go), macOS 27.3, sur secteur, les autres travaux arrêtés. Les versions
  exactes des outils sont en tête de [`resultats/resultats.md`](resultats/resultats.md).
- **Outils des bancs** : tous dans `bancs/.outils` (ignoré par git), rien dans le dossier personnel ni dans
  Homebrew : Go (archive officielle de go.dev, somme SHA-256 vérifiée), hyperfine et oha (compilés par
  `cargo install --locked` depuis crates.io).
- **Données** : des entiers de 0 à 999 999 999 tirés par xorshift32 à graine fixe
  ([`outils/generer-donnees.mjs`](outils/generer-donnees.mjs)), écrits une fois en binaire et lus par tous les
  programmes. Chaque programme trie, **vérifie que la liste est triée**, puis écrit une somme de contrôle
  (`somme = (somme × 31 + x) mod 1 000 000 007` sur la liste triée) : le script s'arrête si elle diffère d'un
  langage à l'autre. Fibonacci, binary-trees et spectral-norm doivent aussi écrire le même résultat partout
  (9 227 465 ; 14 723 759 ; 1.274224148).
- **Deux tris** : le tri **du langage** (`trier` en Humalis, `Array.prototype.sort` avec comparateur en
  JavaScript, `list.sort()` en Python, `sort_unstable` en Rust, `std::sort` en C++, `slices.Sort` en Go), puis
  **le même tri fusion ascendant écrit à la main**, ligne pour ligne, dans chaque langage (deux passes par tour,
  `source → but` puis `but → source`, sans échanger les listes).
- **Temps** : chaque programme mesure lui-même son calcul (horloge monotone), sauf Humalis (C) (voir plus haut) ; le
  script mesure en plus le temps total du processus. Un passage à vide, puis 11 passages (100 000), 7 (1 million),
  5 (10 millions ; 3 pour le tri fusion en Python) ; on donne la médiane et l'écart type.
- **Mémoire** : la mémoire résidente maximale du processus, lue par `/usr/bin/time -l`.
- **Démarrage** : 30 lancements, sans `/usr/bin/time` ; contre-mesure avec `hyperfine -N --warmup 3 --runs 30`.
- **Compilation** : trois compilations, médiane. Rust : `rustc -C opt-level=3` ; C++ : `clang++ -std=c++20 -O3` ;
  Go : `go build`, à froid (cache vidé) et cache rempli ; Humalis : `humalis compile` puis l'assemblage, ou
  `humalis compile --cible c` (avec `cc -O2`).
- **Lignes de code** : les lignes ni vides ni de commentaire.
- **HTTP** : `GET /api/messages`, qui rend `[{"id": "1", "texte": "Bonjour"}]` (le serveur Humalis ajoute ses
  en-têtes de sécurité et son ETag). oha, 2 s de mise en route puis 10 s mesurées.

## Ce qui est vérifié, et ce qui ne l'est pas

**Vérifié pour de vrai, sur ce Mac :**

- chaque programme a tourné dans chaque langage, plusieurs fois, et tous écrivent la même somme de contrôle ou le
  même résultat ; chaque tri vérifie que sa liste est triée ;
- la cible C est essayée par la suite du dépôt (`tests/cible-c.test.ts`) : chaque programme d'essai, compilé en C
  et pour Node, doit écrire exactement la même chose des deux côtés ;
- le serveur Humalis du banc HTTP est le vrai serveur produit par `--cible serveur`, installé et construit ;
- la série a été lancée machine au repos ; des mesures prises pendant d'autres travaux donnaient des temps nettement
  plus longs, elles ne sont pas gardées.

**Pas vérifié :**

- une autre machine : la référence prévue sur un serveur loué à processeurs dédiés (Linux, x86) n'est pas faite ;
- les cibles Swift, Kotlin et C# : elles ne sont pas mesurées ici ;
- le serveur Humalis avec PostgreSQL ou MySQL (seulement la mémoire et SQLite) ;
- Rust et C++ côté HTTP (pas de serveur dans leur bibliothèque standard).

## Les limites de cette comparaison

- **Une seule machine, une seule soirée.** Les écarts types sont petits, mais d'autres machines (x86, Linux, moins
  de mémoire) peuvent changer l'ordre.
- **Le temps de calcul d'Humalis (C) est estimé** (temps total moins un démarrage à vide), alors que les autres
  programmes le mesurent eux-mêmes. Le démarrage d'un binaire C est d'environ 1,5 ms : l'écart d'estimation reste
  petit devant les calculs mesurés.
- **Le tri du langage n'est pas le même algorithme** d'un langage à l'autre ; seul le tri fusion l'est.
- **Le tri fusion est écrit sans échange de listes**, pour qu'il soit identique en Humalis : à cause de sa
  sémantique par valeur, `changer source par but` recopie la liste. Un programmeur Rust ou C++ l'écrirait peut-être
  autrement.
- **binary-trees en Rust et en C++ est écrit sans arène**, avec une allocation par nœud, comme dans les autres
  langages ; une arène les rendrait nettement plus rapides.
- **Bornes vérifiées** : Humalis, Rust, Go et Python vérifient chaque position lue dans une liste (Humalis et Rust
  sautent celles qu'ils savent justes) ; JavaScript et C++ (`operator[]`) ne le font pas.
- **oha tourne sur la même machine** que le serveur et prend lui-même du processeur ; les débits sont des ordres de
  grandeur, comparables entre eux, pas des maximums absolus.

## Pistes pour aller plus vite

1. **Des listes de nombres typées dans la cible C.** Le tri y passe aujourd'hui par le type générique (une valeur en
   boîte par élément) : une liste dont tous les éléments sont des nombres, écrite comme lue, et des boucles
   `tant que` comptées, deviendraient un tableau de `double`. C'est ce qui manque pour mettre les deux tris au
   niveau de C++ et Rust.
2. **La mémoire du serveur sous la charge** : 285 Mo contre 157 pour Express avec le même pack. À chercher avec un
   profil de tas.
3. **Mesurer les cibles Swift, Kotlin et C#**, avec les mêmes programmes.
4. **Humalis sur Node par `--cible programme`**, sans lanceur JavaScript : la cible existe depuis la 4.0.0 et lit
   fichiers et arguments elle-même.
5. **Échanger deux listes sans les recopier**, par une petite analyse de durée de vie : le tri fusion « avec
   échange », plus naturel, deviendrait aussi rapide que la version en deux passes.
6. **Une série de référence sur un serveur loué à processeurs dédiés**, pour ne pas dépendre d'un portable.

## Ce qui a été accéléré, en bref

- **29 et 30 novembre** (Humalis sur Node) : pour que ces bancs soient possibles, le langage a reçu la lecture et
  l'écriture par position, `liste de n fois`, racine, reste, quotient, des boucles sans plafond dans les fonctions et
  `ajouter` sur place (avant, une boucle s'arrêtait sans rien dire à 10 000 tours). Puis `trier` une liste de
  nombres passe par un tableau typé (10 millions : 1 917 → 216 ms), une position que l'on sait dans la liste est lue
  sans vérification (spectral-norm : 130 → 59,5 ms), et la vérification restante a été allégée (tri fusion : −10 %).
- **1er décembre** (cible C) : les types connus deviennent des types C (`double`, `bool`), les fonctions sans cadre,
  les lectures sans compteur de références (Fibonacci : 666 → 28 ms, temps total ; voir [`c/LISEZMOI.md`](c/LISEZMOI.md)).
- **5 décembre** : dans la cible C, les multiplications-additions fusionnées sont interdites (`0.1 * 10 - 1` valait
  5.55e-17 au lieu de 0, comme dans Node), les compteurs de boucle sont des entiers et les listes lues des vues en `double`
  (spectral-norm : 24 ms) ; les fiches à forme fixe deviennent des structures C (binary-trees : 263 → 75 ms) ;
  « entier de » sur des octets ne recopie plus tout le fichier à chaque appel (lire 100 000 entiers : 160 s →
  0,28 s). Le serveur passe de 30 500 à 40 500 requêtes par seconde pour un processus, et la compilation de 0,32 à
  0,22 s.
