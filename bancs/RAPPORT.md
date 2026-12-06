# Humalis face à Rust, Go, C++, JavaScript et Python

Des bancs d'essai lancés pour de vrai, avec les mêmes données et le même algorithme dans chaque langage. La série
complète décrite ici a été mesurée dans la nuit du 5 décembre 2026, machine au repos, sur un MacBook Air M4 (10 cœurs,
16 Go, macOS 27.3), avec Humalis 4.0.0. Les chiffres complets (écarts types, minimums et
maximums, tailles de 100 000 et 1 million, versions exactes des outils) sont dans
[`resultats/resultats.md`](resultats/resultats.md) et [`resultats/resultats.json`](resultats/resultats.json) ;
tout se relance avec [`lancer-tout.sh`](lancer-tout.sh).

## En bref

Humalis apparaît deux fois dans les tableaux, compilé depuis **le même fichier** ([`humalis/`](humalis/)) :
**Humalis (C)**, compilé en C par `--cible programme --natif` puis `cc -O2`, et **Humalis**, compilé en JavaScript par
`--cible programme` et lancé par Node (voir [« Les deux Humalis »](#les-deux-humalis)).

- **Compilé en C, Humalis est premier sur deux bancs de calcul.** spectral-norm : 23,7 ms, contre 26,2 en Rust,
  34,2 en Go et 34,3 en C++. binary-trees : 74,3 ms, contre 121 en Go, 234 en Rust et 251 en C++ (écrits sans
  arène). Toutes les sommes de contrôle sont identiques dans toutes les colonnes.
- **Il démarre aussi vite que C++ et Rust** : 1,9 ms pour un programme qui écrit « Bonjour », contre 2,1 et 2,3
  (hyperfine : 1,3 ms, contre 1,1 et 1,3). C'est une égalité, pas une avance.
- **Sur Fibonacci, il est quatrième** : 23,3 ms, derrière Go (20,2) ; C++ et Rust font 15 à 16 ms.
- **Le tri reste loin du podium dans la cible C.** Le tri du langage sur 10 millions d'entiers prend 1 685 ms
  en C, derrière Python (1 610) : la cible C n'a pas encore de listes de nombres typées, chaque valeur passe par le
  type générique. Le tri fusion écrit à la main : 3 471 ms en C, contre 0,64 à 0,70 s pour C++, Rust et Go.
  C'est la piste numéro 1.
- **Sur Node, Humalis reste proche de JavaScript écrit à la main** : binary-trees 80,6 ms contre 77,6,
  spectral-norm 60,6 contre 49,0, et son tri du langage (246 ms pour 10 millions, par un tableau typé) bat Go, Python
  et `Array.sort`. **Fibonacci y est plus lent** (78,8 ms contre 53,2) : le fichier commun déclare
  `n (nombre entier)`, ce qui rend la cible C rapide mais ajoute sur Node un contrôle d'entier à chaque appel (le même
  programme sans ce type : 80 ms au total au lieu de 98).
- **La mémoire de la cible C est celle d'un programme natif** : 1,5 à 1,7 Mo sur Fibonacci, spectral-norm et le
  démarrage, 9,6 Mo sur binary-trees (Rust 5,7, Go 15,8). Sur Node, Humalis pèse comme JavaScript (48 à 91 Mo).
- **Le serveur, à sécurité égale, est à 10 % d'Express** : 40 662 requêtes par seconde, contre 44 997 pour
  Express 5 avec la même pile de sécurité (pack `@astratra/saas-kit`). Avec quatre exemplaires (module `cluster`,
  100 connexions) : 101 517 contre 117 924. Sans aucune protection, Express seul fait 81 598, `node:http` 133 721 et
  Go 187 123. Le serveur Humalis prend plus de mémoire sous la charge (285 Mo contre 157 pour un processus).
- **Les limites par défaut tiennent** : sous la même charge, le serveur Humalis refuse l'essentiel des requêtes
  (c'est voulu) et sa mémoire reste à 131 Mo. Le défaut du 29 novembre (785 Mo dans le limiteur) ne se reproduit plus.
- **Compilation** : 0,22 à 0,23 s pour Humalis vers JavaScript, 1,2 s vers un binaire (dont `cc -O2`), contre 0,04 à
  0,44 s pour C++, 0,08 à 0,19 s pour Rust et 1,4 à 1,5 s pour Go à froid. Un binaire de la cible C pèse 241 à 257 Ko
  (C++ : 33 à 36 Ko, Rust : 460 à 500 Ko, Go : 2,4 Mo) ; le JavaScript produit, 108 à 111 Ko (la bibliothèque
  d'Humalis comprise), plus Node.
- **Expressivité** : à algorithme égal, Humalis s'écrit en autant ou moins de lignes que JavaScript et Python, et
  nettement moins que Rust, Go et C++, lecture des données comprise (binary-trees : 23 lignes, contre 23 en
  JavaScript, 27 en Python, 33 en C++, 40 en Rust et 43 en Go).

## Les deux Humalis

**Un seul fichier par banc.** Les fichiers de [`humalis/`](humalis/) contiennent le calcul et un bloc
`programme :` qui lit ses arguments (et, pour le tri, le fichier binaire des données avec « lire les octets du
fichier » et « entier de »). Le même fichier est compilé deux fois :

- **Humalis (C)** : `humalis compile … --cible programme --natif` produit le C et le compile avec `cc -O2` ; le programme tourne
  sans Node ;
- **Humalis** : `humalis compile … --cible programme` produit un seul fichier JavaScript (`programme.mjs`), lancé par
  Node. Il n'y a plus de lanceur écrit à la main : la lecture des données et l'écriture du résultat sont du Humalis.

Les deux écrivent seulement leur résultat. Leur temps de calcul est estimé par leur temps total moins le démarrage
d'un programme vide produit par Humalis pour la même cible (environ 1,5 ms en C, 25 ms sur Node), mesuré de la même
façon. Pour le tri : le temps total moins celui du même programme qui lit le fichier sans trier. Ces mesures sont
marquées d'une étoile dans les résultats complets.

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
| **Humalis (C)** | **23,7** | **74,3** | **23,3** |
| Rust | 26,2 | 233,8 | 15,9 |
| C++ | 34,3 | 251,1 | 15,4 |
| Go | 34,2 | 121,4 | 20,2 |
| JavaScript | 49,0 | 77,6 | 53,2 |
| **Humalis** (sur Node) | **60,6** | **80,6** | **78,8** |
| Python | 3 187,3 | 1 520,1 | 554,4 |

### Tri de 10 millions d'entiers

Temps du tri seul, puis la mémoire maximale du processus.

| Langage | Tri du langage | Mémoire (Mo) | Tri fusion écrit à la main | Mémoire (Mo) |
|---|---:|---:|---:|---:|
| Rust | 111,7 | 78,0 | 640,9 | 154,4 |
| JavaScript (`Int32Array`) | 169,7 | 128,0 | — | — |
| C++ | 172,3 | 141,9 | 635,8 | 218,2 |
| **Humalis** (sur Node) | **245,5** | **608,2** | **2 571,4** | **777,8** |
| Go | 668,6 | 81,4 | 701,4 | 157,8 |
| Python | 1 609,8 | 509,4 | 13 757,0 | 624,9 |
| **Humalis (C)** | **1 684,8** | **614,2** | **3 471,0** | **614,2** |
| JavaScript | 1 896,9 | 522,5 | 1 742,3 | 550,9 |

Le tri du langage n'est pas le même algorithme d'un langage à l'autre (TimSort, pdqsort, introsort, tableau typé) ;
seul le tri fusion l'est. Sur Node, le temps du tri d'Humalis est la différence de deux temps totaux d'environ 2 s
(lecture du fichier comprise) : il est moins précis que les autres (écart type : 49 ms sur le tri du langage).

### Démarrage et mémoire

Un programme qui écrit « Bonjour », lancé 30 fois.

| Langage | Total (ms) | hyperfine (ms) | Mémoire (Mo) |
|---|---:|---:|---:|
| **Humalis (C)** | **1,9** | **1,3** | **1,5** |
| C++ | 2,1 | 1,1 | 1,4 |
| Rust | 2,3 | 1,3 | 1,6 |
| Go | 2,4 | 1,7 | 4,0 |
| Python | 13,7 | 12,6 | 12,2 |
| JavaScript | 23,2 | 21,7 | 45,6 |
| **Humalis** (sur Node) | **25,4** | **24,4** | **47,7** |

### Serveur HTTP

`GET /api/messages`, 50 connexions (100 pour quatre exemplaires), 10 s mesurées avec oha, sur la même machine.

| Serveur | Requêtes/s | p99 (ms) | Non 2xx | Mémoire au repos → après la charge (Mo) |
|---|---:|---:|---:|---:|
| JavaScript (`node:http`) × 4 | 190 325 | 1,52 | 0 | 298,2 → 420,0 |
| Go (`net/http`) | 187 123 | 1,79 | 0 | 8,6 → 20,5 |
| Express 5 seul × 4 | 171 618 | 1,86 | 0 | 306,0 → 422,2 |
| JavaScript (`node:http`) | 133 721 | 0,73 | 0 | 62,3 → 106,4 |
| Express 5 + même sécurité × 4 | 117 924 | 2,46 | 0 | 358,9 → 669,1 |
| **Humalis × 4** | **101 517** | **3,10** | 0 | **419,1 → 1 150,0** |
| Express 5 seul | 81 598 | 1,19 | 0 | 64,6 → 107,1 |
| **Humalis** (limites par défaut) | 46 412 | 2,11 | **464 171** | 92,8 → 130,6 |
| Express 5 + même sécurité | 44 997 | 2,16 | 0 | 77,4 → 157,1 |
| **Humalis** | **40 662** | **2,36** | 0 | **93,7 → 284,6** |
| Python (`http.server`) | 32 367 | 5,34 | 0 | 21,5 → 26,9 |
| **Humalis** (SQLite) | 27 447 | 3,54 | 0 | 94,9 → 279,3 |

« Express 5 + même sécurité » : Express 5 avec le pack `@astratra/saas-kit`, la pile de sécurité du serveur Humalis.
Go emploie déjà tous les cœurs ; Node en emploie un par processus, d'où les lignes « × 4 » (module `cluster`). La
mémoire compte tous les exemplaires. Le serveur Humalis démarre en 123 à 181 ms (Express seul : 65 ms ; `node:http` :
51 ms).

### Compilation, taille, lignes de code

| Langage | Compilation (ms) | Taille produite | Lignes : tri | Fibonacci | binary-trees | spectral-norm |
|---|---:|---|---:|---:|---:|---:|
| **Humalis** (sur Node) | **218 à 233** | **108 à 111 Ko** de JavaScript (+ Node) | **75** | **7** | **23** | **35** |
| **Humalis (C)** | **1 175 à 1 248** (dont `cc -O2`) | **241 à 257 Ko** | **75** | **7** | **23** | **35** |
| JavaScript | — | le source (0,3 à 2 Ko) + Node | 46 | 9 | 23 | 43 |
| Python | — | le source + Python | 60 | 11 | 27 | 40 |
| Rust | 81 à 192 | 460 à 500 Ko | 69 | 14 | 40 | 49 |
| C++ | 41 à 442 | 33 à 36 Ko | 56 | 12 | 33 | 44 |
| Go | 1 402 à 1 522 à froid, 36 à 37 cache rempli | 2,4 Mo | 79 | 20 | 43 | 59 |

Les deux lignes Humalis viennent du même fichier, lecture des données et écriture du résultat comprises, comme dans
les autres langages.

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
- **Temps** : chaque programme mesure lui-même son calcul (horloge monotone), sauf les deux Humalis (voir plus haut) ; le
  script mesure en plus le temps total du processus. Un passage à vide, puis 11 passages (100 000), 7 (1 million),
  5 (10 millions ; 3 pour le tri fusion en Python) ; on donne la médiane et l'écart type.
- **Mémoire** : la mémoire résidente maximale du processus, lue par `/usr/bin/time -l`.
- **Démarrage** : 30 lancements, sans `/usr/bin/time` ; contre-mesure avec `hyperfine -N --warmup 3 --runs 30`.
- **Compilation** : trois compilations, médiane. Rust : `rustc -C opt-level=3` ; C++ : `clang++ -std=c++20 -O3` ;
  Go : `go build`, à froid (cache vidé) et cache rempli ; Humalis : `humalis compile --cible programme`, ou
  `humalis compile --cible programme --natif` (avec `cc -O2`).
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
- **Le temps de calcul d'Humalis est estimé** (temps total moins un démarrage à vide), alors que les autres
  programmes le mesurent eux-mêmes : le langage n'a pas encore de chronomètre précis. En C, le démarrage retiré est
  d'environ 1,5 ms et l'écart d'estimation reste petit ; sur Node, il est d'environ 25 ms et pèse davantage sur les
  bancs courts.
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
2. **Ne pas vérifier un entier que l'on sait entier**, sur Node : dans `fib`, `n - 1` et la somme de deux résultats
   entiers sont forcément entiers, le contrôle à chaque appel pourrait être retiré à la compilation (environ 18 ms sur
   Fibonacci).
3. **Lire les octets d'un fichier plus vite sur Node** : lire 10 millions d'entiers avec « entier de » prend environ
   1,9 s, contre environ 0,4 s quand le lanceur d'avant lisait un tableau typé.
4. **La mémoire du serveur sous la charge** : 285 Mo contre 157 pour Express avec le même pack. À chercher avec un
   profil de tas.
5. **Mesurer les cibles Swift, Kotlin et C#**, avec les mêmes programmes.
6. **Un chronomètre dans le langage**, pour que chaque programme Humalis mesure son calcul lui-même, comme les autres
   (une phrase nouvelle : à valider d'abord).
7. **Échanger deux listes sans les recopier**, par une petite analyse de durée de vie : le tri fusion « avec
   échange », plus naturel, deviendrait aussi rapide que la version en deux passes.
8. **Une série de référence sur un serveur loué à processeurs dédiés**, pour ne pas dépendre d'un portable.

## Ce qui a été accéléré, en bref

- **29 et 30 novembre** (Humalis sur Node) : pour que ces bancs soient possibles, le langage a reçu la lecture et
  l'écriture par position, `liste de n fois`, racine, reste, quotient, des boucles sans plafond dans les fonctions et
  `ajouter` sur place (avant, une boucle s'arrêtait sans rien dire à 10 000 tours). Puis `trier` une liste de
  nombres passe par un tableau typé (10 millions : 1 917 → 216 ms), une position que l'on sait dans la liste est lue
  sans vérification (spectral-norm : 130 → 59,5 ms), et la vérification restante a été allégée (tri fusion : −10 %).
- **1er décembre** (cible C) : les types connus deviennent des types C (`double`, `bool`), les fonctions sans cadre,
  les lectures sans compteur de références (Fibonacci : 666 → 28 ms, temps total ; voir [`humalis/LISEZMOI.md`](humalis/LISEZMOI.md)).
- **5 décembre** : dans la cible C, les multiplications-additions fusionnées sont interdites (`0.1 * 10 - 1` valait
  5.55e-17 au lieu de 0, comme dans Node), les compteurs de boucle sont des entiers et les listes lues des vues en `double`
  (spectral-norm : 24 ms) ; les fiches à forme fixe deviennent des structures C (binary-trees : 263 → 75 ms) ;
  « entier de » sur des octets ne recopie plus tout le fichier à chaque appel (lire 100 000 entiers : 160 s →
  0,28 s). Le serveur passe de 30 500 à 40 500 requêtes par seconde pour un processus, et la compilation de 0,32 à
  0,22 s.
- **5 décembre, dans la nuit** : le lanceur JavaScript des bancs est retiré. Chaque banc n'a plus qu'un fichier
  Humalis, compilé pour Node (`--cible programme`) et en C (`--cible programme --natif`).
