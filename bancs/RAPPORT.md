# Humalis face à Rust, Go, C++, JavaScript et Python

Des bancs d'essai lancés pour de vrai sur un Mac mini M4, avec les mêmes données et le même algorithme
dans chaque langage. Les chiffres complets, passage par passage, sont dans
[`resultats/resultats.md`](resultats/resultats.md) et [`resultats/resultats.json`](resultats/resultats.json) ;
tout se relance avec [`lancer-tout.sh`](lancer-tout.sh).

## En bref

Mesuré le 29 novembre 2026 sur ce Mac (Apple M4), toutes les sommes de contrôle identiques dans les six langages.
Le tri tout fait et spectral-norm ont été remesurés le même jour, après les deux premières accélérations du code
produit (commit `c9de93d`, voir [« Ce qui a été accéléré »](#ce-qui-a-été-accéléré)) :

- **Humalis va presque aussi vite que JavaScript écrit à la main**, quand le code produit est direct :
  Fibonacci (+6 %), binary-trees (égalité), démarrage (+1,3 ms). C'est attendu : le code produit *est* du
  JavaScript qui tourne sur V8.
- **Son tri tout fait est désormais 8,7 fois plus rapide que celui de JavaScript** (`Array.sort` avec
  comparateur) : `trier` une liste de nombres passe par un tableau typé, trié en natif (216 ms pour 10 millions,
  contre 1 882 ms ; avant : 1 917 ms). Il reste à 1,3 fois `Int32Array` écrit à la main.
- **spectral-norm va aussi vite que JavaScript** (59,5 ms contre 49 à 54 ms ; avant : 130 ms) : une position qui
  vient de `pour chaque i de 1 a nombre de liste` est lue sans vérification.
- **Le tri fusion reste 1,8 fois plus lent que JavaScript** : il lit ses listes dans des boucles `tant que`, dont
  le compilateur ne peut pas prouver les bornes ; chaque `element i de liste` y vérifie encore sa position.
- **Face aux langages compilés en code machine**, Humalis (comme JavaScript) est 3 à 17 fois plus lent pour le
  calcul pur (tri fusion de 10 millions : 3,1 s contre 0,64 s en Rust et en C++, 0,70 s en Go) et prend 3 à 33 fois
  plus de mémoire (Node seul pèse déjà 46 Mo au démarrage). Seul binary-trees fait exception : le ramasse-miettes
  de V8 alloue plus vite que `malloc`, et Humalis y bat Rust et C++ écrits sans arène.
- **Face à Python**, Humalis est 4 à 30 fois plus rapide sur les boucles écrites à la main (tri fusion,
  Fibonacci, spectral-norm, binary-trees), et son tri tout fait bat désormais celui de Python, écrit en C
  (0,22 s contre 1,49 s pour 10 millions ; avant : 1,9 s).
- **Le serveur Humalis traite environ 31 000 requêtes par seconde**, soit 2,7 fois moins qu'Express 5 seul,
  4,5 fois moins que `node:http` et 6,4 fois moins que Go : c'est le prix de la pile de sécurité (sessions,
  CSRF, en-têtes, limites, ETag), à peu près le débit de `http.server` de Python. Avec ses **limites par défaut**,
  il refuse l'essentiel d'une charge de 10 s (c'est voulu) mais sa mémoire monte à **785 Mo** : un défaut à
  regarder dans le limiteur.
- **La compilation est rapide** (environ 190 ms pour `humalis compile` et l'assemblage, autant que `rustc -O`
  sur ces petits programmes, moins que `clang++ -O3` ou `go build` à froid), et le JavaScript produit est
  minuscule (0,1 à 2,8 Ko), mais il faut Node pour l'exécuter (120 Mo).
- **Expressivité** : à algorithme égal, Humalis s'écrit en autant ou moins de lignes que JavaScript et Python,
  et nettement moins que Rust, Go et C++ (binary-trees : 22 lignes, contre 23, 27, 40, 43, 33). Exception : le
  tri fusion (55 lignes) ; la sémantique par valeur empêche d'écrire la fusion dans une fonction qui change sa
  liste sur place, il faut la recopier deux fois.
- **Pour que ces bancs soient possibles, il a fallu compléter le langage** (avec l'accord du mainteneur) : lecture et
  écriture par position, `liste de n fois`, racine, reste, quotient, boucles sans plafond dans les fonctions,
  `ajouter` sur place. Avant, un tri écrit à la main était impossible, et une boucle s'arrêtait sans rien dire
  à 10 000 tours.

## Ce qu'on mesure vraiment

Humalis ne produit pas de code machine : il compile un fichier `.humalis` en JavaScript lisible, qui tourne
sur Node (V8) pour le serveur et dans le navigateur pour le site. Les calculs écrits en Humalis sont donc des
fonctions JavaScript produites par le compilateur. La comparaison la plus juste est :

- **Humalis compilé** face à **JavaScript écrit à la main** : même moteur (V8), la différence est ce que le
  compilateur ajoute ou retire ;
- puis face à **Rust, C++, Go** (compilés en code machine optimisé) et **Python** (interprété).

Comment un programme Humalis est lancé ici :

1. `humalis compile banc.humalis --cible web` (le moteur Humalis par défaut) ;
2. `rolldown --minify` assemble `src/humalis/fonctions.js` en un seul fichier, comme la construction d'un site,
   qui ne garde que ce qui sert ;
3. un petit lanceur JavaScript ([`outils/lanceur-humalis.mjs`](outils/lanceur-humalis.mjs)) lit le fichier de
   données, appelle la fonction écrite en Humalis et écrit le résultat. **Humalis n'a pas encore de programme en
   ligne de commande** (pas de lecture de fichier ni d'écriture dans le terminal à l'exécution) : seul le calcul
   chronométré est du Humalis. Le temps total et la mémoire comprennent ce lanceur.

Pour le serveur HTTP, la cible `serveur` produit un vrai serveur Node : Express 5 et les packs de sécurité
Astratra (sessions, CSRF, limites de débit, en-têtes, ETag). On le compare à Express 5 seul, à `node:http` seul,
à `http.server` de Python et à `net/http` de Go.

## Ce qu'il a fallu ajouter à Humalis pour que la comparaison soit juste

Au départ, Humalis ne pouvait écrire ni un tri à la main, ni un calcul sur une grande liste :

| Manque constaté (essayé pour de vrai) | Conséquence |
|---|---|
| Pas d'accès par position dans une liste, ni en lecture ni en écriture | aucun tri écrit à la main possible ; seul `trier` existait |
| `pour chaque i de 1 a n` fabriquait un tableau et **s'arrêtait sans rien dire à 10 000 tours** | résultat faux au-delà de 10 000 |
| `ajouter x à l` recopiait toute la liste à chaque ajout (`l = [...l, x]`) | remplir 1 million d'éléments : quadratique, hors de portée |
| Ni reste, ni division entière, ni racine carrée | pas de calcul numérique classique |
| Les fonctions compilées lisaient `document` au chargement | impossibles à charger hors d'un navigateur (Node, test, worker) |

Avec l'accord du mainteneur, et après validation de chaque phrase, le langage a reçu (commit `74a3c27`) :

- `element i de liste`, `changer element i de liste par valeur` (la première position est 1, comme
  `premier de` et `pour chaque n de 1 a …`) ; hors de la liste, une erreur qui dit pourquoi ;
- `liste de n fois valeur` ;
- `racine de x`, `reste de a par b`, `quotient de a par b` ;
- dans une fonction : `pour chaque n de 1 a fin` devient une vraie boucle, sans tableau ni plafond (les pages et
  le serveur gardent leur plafond) ; une liste à la fonction change **sur place** (`ajouter`, `changer element`) ;
  une liste reçue est recopiée une fois au début, et une autre variable ne voit jamais ces changements (la
  sémantique par valeur de Humalis est gardée) ;
- les défauts corrigés en chemin : `outils.js` ne lit plus `document` au chargement ; Swift n'ajoute plus un
  `return` inutile après le dernier ; un paramètre changé devient une variable en Swift et en Kotlin.

Ces ajouts marchent sur toutes les cibles : web (moteur Humalis, site statique, React), Apple (Swift), Android
(Kotlin), Windows (C#) et le serveur. Ce qui a été vérifié pour de vrai :

- `npm test` : 18 essais nouveaux (dont l'exécution réelle du tri fusion produit, sur le moteur et le site
  statique), et toute la suite du dépôt (6 429 essais) ;
- l'exemple [`exemples/listes-et-nombres.humalis`](../exemples/listes-et-nombres.humalis) compilé par **Xcode**
  (Debug et Release), **Gradle** (Kotlin) et **.NET** (C#) avec `scripts/verifier-natifs.mjs` ;
- le même exemple ouvert dans un navigateur avec `humalis lancer` : les boutons « Trier » et « Mettre 20 en
  premier » marchent, sans erreur dans la console.

Pas vérifié : les applications natives n'ont pas été **lancées** avec ces phrases (compilées seulement) ; la
cible React n'a pas été construite par Vite avec elles (le code produit est vérifié par les essais).

## Résultats

Les tableaux complets (avec les écarts types, les minimums et maximums, les tailles de 100 000 et 1 million) sont
dans [`resultats/resultats.md`](resultats/resultats.md). Ici, l'essentiel ; les temps sont des médianes. Le tri et
spectral-norm y sont ceux du passage d'après l'accélération (commit `c9de93d`, l'en-tête du fichier le nomme) ;
Fibonacci, binary-trees, le démarrage et le serveur HTTP viennent du premier passage (commit `74a3c27`), que ces
changements ne touchent pas.

### Tri de 100 000, 1 million et 10 millions d'entiers

Temps du tri seul, en millisecondes (le programme le mesure lui-même ; la lecture du fichier n'y est pas).

| Langage | Tri tout fait 100 000 | 1 million | 10 millions | Tri fusion 100 000 | 1 million | 10 millions |
|---|---:|---:|---:|---:|---:|---:|
| Rust | 1,0 | 9,5 | 108 | 4,5 | 56 | 639 |
| C++ | 1,5 | 15,3 | 167 | 4,4 | 56 | 631 |
| Go | 4,8 | 56,5 | 651 | 4,9 | 60 | 698 |
| JavaScript | 13,8 | 165 | 1 868 | 13,2 | 147 | 1 721 |
| JavaScript (`Int32Array`, tri natif) | 1,4 | 15,5 | 167 | — | — | — |
| **Humalis** | **2,6** | **22,1** | **216** | **28,5** | **239** | **3 064** |
| Humalis avant l'accélération | 13,9 | 167 | 1 888 | 28,2 | 239 | 3 154 |
| Python | 8,2 | 107 | 1 491 | 67,9 | 888 | 13 961 |

### Mémoire maximale (Mo), temps de démarrage

| Langage | Tri tout fait, 10 millions | Tri fusion, 10 millions | « Bonjour » : démarrage (ms) | « Bonjour » : mémoire (Mo) |
|---|---:|---:|---:|---:|
| Rust | 78 | 154 | 2,2 | 1,6 |
| C++ | 142 | 218 | 1,9 | 1,4 |
| Go | 81 | 158 | 2,4 | 4,0 |
| JavaScript | 523 | 551 | 22,5 | 45,6 |
| **Humalis** | **578** | **736** | **23,8** | **46,7** |
| Python | 510 | 626 | 13,3 | 13,1 |

La mémoire de Humalis et de JavaScript vient surtout de V8 et des tableaux de nombres « en boîte » (8 octets et
plus par élément, contre 4 pour un `i32`). Humalis en prend un peu plus que JavaScript : `trier` recopie la liste
avant de la trier (sémantique par valeur) et passe par un tableau typé le temps du tri, et le tri fusion recopie la
liste reçue. hyperfine donne les mêmes
temps de démarrage, à une milliseconde près (voir les résultats complets).

### Autres calculs

Temps du calcul seul, en millisecondes.

| Langage | Fibonacci récursif (35) | binary-trees (16) | spectral-norm (1 000) |
|---|---:|---:|---:|
| Rust | 16,3 | 234 | 26,2 |
| C++ | 15,0 | 251 | 34,1 |
| Go | 21,1 | 121 | 34,1 |
| JavaScript | 56,5 | 77,3 | 53,7 |
| **Humalis** | **59,6** | **77,2** | **59,5** (avant : 107,6) |
| Python | 554 | 1 542 | 3 183 |

### Serveur HTTP

`GET /api/messages`, 50 connexions pendant 10 s (oha), même machine.

| Serveur | Requêtes/s | Latence moyenne (ms) | p99 (ms) | Refusées (non 2xx) | Mémoire au repos → après la charge (Mo) |
|---|---:|---:|---:|---:|---:|
| Go (`net/http`) | 196 122 | 0,25 | 1,74 | 0 | 9,5 → 21,5 |
| JavaScript (`node:http`) | 139 854 | 0,36 | 0,70 | 0 | 62,5 → 106,7 |
| JavaScript (Express 5 seul) | 82 049 | 0,61 | 1,18 | 0 | 64,5 → 107,7 |
| Python (`http.server`) | 32 228 | 1,54 | 5,38 | 0 | 22,4 → 29,1 |
| **Humalis** (mémoire, limite de débit levée) | **30 875** | **1,62** | **3,12** | 0 | 94,8 → 281,3 |
| **Humalis** (mémoire, limites par défaut) | 29 867 | 1,67 | 3,24 | **298 716** | 94,2 → **785,3** |
| **Humalis** (SQLite, limite de débit levée) | 21 588 | 2,32 | 4,49 | 0 | 96,3 → 284,7 |

Le serveur Humalis démarre en 130 ms environ (Express seul : 56 ms ; `node:http` : 47 ms). Deux démarrages
mesurés à 340 ms (Go, et Humalis avec ses limites par défaut) sont des passages uniques, sans doute le premier
lancement d'un binaire neuf vérifié par macOS : à ne pas lire comme une tendance.

### Compilation, taille, lignes de code

| Langage | Compilation (ms) | Taille produite | Lignes : tri | Fibonacci | binary-trees | spectral-norm |
|---|---:|---|---:|---:|---:|---:|
| **Humalis** | **186 à 192** (dont 53 d'assemblage) | **0,1 à 2,8 Ko** de JavaScript (+ Node, 120 Mo) | **55** | **6** | **22** | **34** |
| JavaScript | — | le source (0,3 à 2 Ko) + Node | 46 | 9 | 23 | 43 |
| Python | — | le source + Python | 60 | 11 | 27 | 40 |
| Rust | 78 à 186 | 460 à 500 Ko | 69 | 14 | 40 | 49 |
| C++ | 41 à 416 | 33 à 36 Ko | 56 | 12 | 33 | 44 |
| Go | 1 390 à froid, 37 cache rempli | 2,4 Mo | 79 | 20 | 43 | 59 |

Les lignes de Humalis ne contiennent ni la lecture du fichier ni l'écriture du résultat (elles sont dans le
lanceur) ; celles des autres langages les contiennent (5 à 15 lignes selon le langage).

## Ce qui a été accéléré

Les deux premières pistes de la fin de ce rapport, faites le 29 novembre (commit `c9de93d`). Elles ne changent rien
à ce que fait un programme : ce sont des changements du code produit, sans nouvelle phrase.

**1. `trier` une liste de nombres passe par un tableau typé.** `trier notes` (des nombres, sans `par champ`)
devient `trierNombresHumalis(notes)` au lieu de `[...notes].sort((x, y) => x - y)`. L'outil parcourt la liste une
fois : si ce sont tous des nombres, ni NaN ni -0, il les trie en natif dans un `Int32Array` (des entiers sur 32
bits) ou un `Float64Array`, puis les recopie dans la nouvelle liste ; sinon, il reprend exactement le tri d'avant.
Le résultat est donc le même dans tous les cas. Le type n'a pas besoin d'être connu à la compilation : la liste
reçue par `tri_standard` est un paramètre sans type, et c'est la vérification à l'exécution qui décide.

- **Pourquoi NaN et -0 gardent l'ancien tri** : avec `x - y`, NaN rend un comparateur incohérent et -0 vaut 0
  (l'ordre d'arrivée reste), alors qu'un tableau typé range NaN à la fin et -0 avant 0. Un texte (`"10"`), `rien`
  ou un trou de la liste ne sont pas des nombres : ancien tri aussi.
- **Partout** : le moteur Humalis, le site statique (et le HTML calculé à la compilation), React ; la même phrase
  sur Apple, Android et Windows n'a pas changé.
- **Essayé** : 21 listes à pièges (entiers, grands entiers, virgules, infinis, NaN, -0, textes, `rien`, vrai/faux,
  mélanges, 2 000 nombres au hasard), dans les deux sens, comparées élément par élément (`Object.is`) au tri d'avant.

**2. Une position qu'on sait dans la liste est lue sans vérification.** Dans une fonction, `element i de l` (et
`changer element i de l par v`) s'écrit `l[i - 1]` au lieu de `elementHumalis(i, l)` quand :

- `i` vient de `pour chaque i de 1 a fin` (un début entier, 1 ou plus), et `i` n'est jamais changé ;
- `fin` est la taille de `l` : `nombre de l`, ou une variable `n = nombre de l`, ou `l` a été créée par
  `liste de n fois …` ;
- ni `l` ni `n` ne changent dans la fonction : déclarées une fois, jamais `changer l par …`, ni `ajouter`, ni
  `retirer`, et jamais recopiées telles quelles dans une autre variable (`variable m = l` : `m` pourrait être la même
  liste et grandir).

Au moindre doute (une autre borne, une liste qui grandit, une action inconnue dans la fonction), la position reste
vérifiée, avec l'erreur qui dit pourquoi. L'analyse est dans [`src/ri/positions.ts`](../src/ri/positions.ts) ; 9
fonctions d'essai où la lecture directe serait fausse vérifient que l'erreur reste
([`tests/listes-plus-rapides.test.ts`](../tests/listes-plus-rapides.test.ts)).

| Banc (temps du calcul, médiane) | Avant | Après | Gain | JavaScript à la main |
|---|---:|---:|---:|---:|
| Tri tout fait, 100 000 | 14,0 ms | 2,6 ms | × 5,4 | 13,9 ms (`Int32Array` : 1,4) |
| Tri tout fait, 1 million | 167 ms | 22,1 ms | × 7,6 | 167 ms (`Int32Array` : 15,5) |
| Tri tout fait, 10 millions | 1 917 ms | 216 ms | × 8,9 | 1 882 ms (`Int32Array` : 167) |
| spectral-norm (1 000) | 130 ms | 59,5 ms | × 2,2 | 49 à 54 ms |
| Tri fusion, 10 millions | 3 220 ms | 3 064 ms | égal (bruit) | 1 722 ms |

« Avant » et « après » ont été mesurés à une heure d'intervalle, le même jour, avec le même script
(`BANCS_SEUL=tri,spectral bancs/lancer-tout.sh`). Le « avant » de spectral-norm (130 ms) est plus lent que celui
du premier passage (107,6 ms) : c'est le même code, l'écart vient de la machine ; le gain se lit entre deux passages
faits l'un après l'autre. La mémoire ne change pas (tri tout fait de 10 millions : 578 Mo, contre 628 au passage
d'avant).

**Ce qui n'a pas marché : une vérification « plus légère » ailleurs.** Pour le tri fusion, six versions de
`elementHumalis` ont été essayées (sans `Number.isInteger`, lecture d'abord puis vérification si `undefined`, sortie
de l'erreur dans une autre fonction…). Celles qui gardent exactement le même comportement gagnent 0 à 12 %, dans le
bruit des mesures. La seule qui gagne nettement (environ 25 %) ne donne plus la même erreur pour une liste qui
vaut `rien`. Elle n'est pas gardée. Sans aucune vérification, le tri fusion produit prendrait 103 ms pour 1 million
au lieu de 232 : l'écart restant vient bien des vérifications, et seule une analyse des bornes des boucles
`tant que` le comblerait.

### La vérification des positions, allégée (30 novembre 2026)

`element i de l` et `changer element i de l par v` vérifient toujours la position (un entier, de 1 à la
taille de la liste), avec la même erreur en français. La vérification ne fait plus qu'une soustraction et
des comparaisons entières (`(i | 0) === i`), au lieu de `Number.isInteger` et d'un chaînage optionnel.

Mesuré sur le tri fusion du banc, avec un petit script à part (`node mesurer.mjs`, médiane de 7 passages,
mêmes données que le banc), sur la même machine :

| Éléments | Avant | Après | JavaScript écrit à la main |
|---:|---:|---:|---:|
| 1 million | 283 ms | 253 ms | 162 ms |
| 10 millions | 3 678 ms | 3 435 ms | 1 875 ms |

Le gain est d'environ 10 %. L'écart avec le JavaScript écrit à la main reste d'environ 1,6 à 1,8 fois :
c'est le prix des vérifications de position dans la boucle la plus chargée. Une variante qui lit la case
et ne vérifie que si elle est vide n'a pas fait mieux de façon constante (260 ms et 3 056 ms), et
accepterait une position écrite en texte : elle n'est pas gardée. Le banc complet n'a pas été relancé
pour cette mesure.

## Méthode

- **Machine** : Mac mini, Apple M4 (10 cœurs), 16 Go, macOS 27.3, sur secteur ; les autres sessions au repos.
  Les versions exactes des outils sont en tête de [`resultats/resultats.md`](resultats/resultats.md).
- **Outils ajoutés pour ces bancs**, avec l'accord du mainteneur, tous sur le disque des bancs, dans `bancs/.outils` (ignoré par
  git), rien dans le dossier personnel ni dans Homebrew : Go 1.27.4 (archive officielle de go.dev, somme SHA-256
  vérifiée), hyperfine 2.0.0 et oha 1.17.0 (compilés par `cargo install --locked` depuis crates.io).
- **Données** : des entiers de 0 à 999 999 999 tirés par xorshift32 à graine fixe
  ([`outils/generer-donnees.mjs`](outils/generer-donnees.mjs)), écrits une fois en binaire et lus par tous les
  programmes. Chaque programme trie, **vérifie que la liste est triée**, puis écrit une somme de contrôle
  (`somme = (somme × 31 + x) mod 1 000 000 007` sur la liste triée) : le script s'arrête si elle diffère d'un
  langage à l'autre. Fibonacci, binary-trees et spectral-norm doivent aussi écrire le même résultat partout.
- **Deux tris** : le tri **tout fait** de chaque langage (`trier` en Humalis, `Array.prototype.sort` avec
  comparateur en JavaScript, `list.sort()` en Python, `sort_unstable` en Rust, `std::sort` en C++,
  `slices.Sort` en Go) — ce ne sont **pas** les mêmes algorithmes (TimSort, pdqsort, introsort) ; puis **le même
  tri fusion ascendant écrit à la main**, ligne pour ligne, dans les six langages (deux passes par tour,
  `source → but` puis `but → source`, sans échanger les listes : voir plus bas pourquoi).
- **Temps** : chaque programme mesure lui-même son calcul (horloge monotone) ; le script mesure en plus le
  temps total du processus (démarrage, lecture du fichier, calcul, vérification). Un passage à vide, puis 11
  passages (100 000), 7 (1 million), 5 (10 millions ; 3 pour le tri fusion en Python) ; on donne la médiane et
  l'écart type.
- **Mémoire** : la mémoire résidente maximale du processus, lue par `/usr/bin/time -l`.
- **Démarrage** : 30 lancements d'un programme qui écrit « Bonjour », sans `/usr/bin/time` ; contre-mesure avec
  `hyperfine -N --warmup 3 --runs 30`.
- **Compilation** : trois compilations, médiane. Rust : `rustc -C opt-level=3` (le réglage de
  `cargo --release`) ; C++ : `clang++ -std=c++20 -O3` ; Go : `go build`, à froid (cache vidé : la bibliothèque
  standard est recompilée) et cache rempli ; Humalis : `humalis compile` puis l'assemblage ; JavaScript et Python
  se lancent tels quels.
- **Lignes de code** : les lignes ni vides ni de commentaire. Attention : les programmes Humalis ne contiennent
  que le calcul, la lecture du fichier et l'écriture du résultat étant dans le lanceur ; les autres langages les
  contiennent.
- **HTTP** : `GET /api/messages`, qui rend `[{"id": "1", "texte": "Bonjour"}]` (le serveur Humalis ajoute ses
  en-têtes de sécurité et son ETag). oha, 50 connexions, 2 s de mise en route puis 10 s mesurées, sur la même
  machine que le serveur.

## Ce qui est vérifié, et ce qui ne l'est pas

**Vérifié pour de vrai, sur ce Mac :**

- chaque programme a tourné dans les six langages, plusieurs fois, et tous écrivent la même somme de contrôle
  (tri) ou le même résultat (Fibonacci : 9 227 465 ; binary-trees : 14 723 759 ; spectral-norm : 1.274224148) ;
- chaque tri vérifie que sa liste est triée avant d'écrire sa somme ;
- les nouvelles phrases de Humalis : 18 essais dédiés, dont l'exécution du tri fusion produit (moteur et site
  statique) ; l'exemple compilé par Xcode, Gradle et .NET ; essayé dans un navigateur ; la suite complète du
  dépôt passe (298 fichiers, 6 429 essais, 10 sautés comme avant). Des essais verts ne prouvent pas tout : ils
  disent que ce qui est essayé marche ;
- le serveur Humalis du banc HTTP est le vrai serveur produit par `--cible serveur`, installé et construit.

**Pas vérifié :**

- d'autres machines, d'autres systèmes, et Node avec d'autres réglages (par exemple `--max-semi-space-size`) ;
- le serveur Humalis avec PostgreSQL ou MySQL (seulement la mémoire et SQLite) ;
- les applications Apple, Android et Windows **lancées** avec les nouvelles phrases (elles sont compilées, pas
  exécutées) ;
- la cause exacte de la montée de mémoire du limiteur (le symptôme est mesuré, pas le code d'Astratra) ;
- Rust et C++ côté HTTP (pas de serveur dans leur bibliothèque standard).

## Les limites de cette comparaison

- **Un seul Mac, une seule journée.** Les écarts types sont petits, mais d'autres machines (x86, Linux, moins de
  mémoire) peuvent changer l'ordre.
- **Le tri tout fait n'est pas le même algorithme** d'un langage à l'autre ; seul le tri fusion l'est.
- **Le tri fusion est écrit sans échange de listes**, pour qu'il soit identique en Humalis : à cause de sa
  sémantique par valeur, `changer source par but` recopie la liste (sinon une autre variable verrait les
  changements faits sur place). Dans les autres langages, échanger deux vecteurs ne coûte rien ; la version
  écrite ici ne leur fait rien perdre, mais un programmeur Rust ou C++ l'écrirait peut-être autrement.
- **Les entrées et sorties de Humalis passent par un lanceur JavaScript** : le temps total et la mémoire de
  Humalis contiennent Node et ce lanceur, comme ceux de JavaScript.
- **Bornes vérifiées** : Humalis, Rust, Go et Python vérifient chaque position lue dans une liste (Humalis et Rust
  sautent celles qu'ils savent justes, comme dans une boucle sur la taille de la liste) ; JavaScript ne le fait pas
  (une case absente rend `undefined`), C++ non plus (`operator[]`).
- **Le tri tout fait de Humalis n'est plus celui de JavaScript** : pour des nombres, c'est le tri natif d'un tableau
  typé (comme la ligne « JavaScript (`Int32Array`) »), plus un parcours de vérification et une recopie.
- **oha tourne sur la même machine** que le serveur et prend lui-même du processeur ; les débits sont des ordres
  de grandeur, comparables entre eux, pas des maximums absolus.
- **Pas de Rust ni de C++ côté HTTP** : leurs bibliothèques standard n'ont pas de serveur HTTP. Il faudrait
  télécharger hyper, axum ou Boost.Beast ; ce n'est pas fait.
- **Pas encore exprimable en Humalis**, donc pas mesuré : lire et écrire du JSON (il n'y a pas de `lire json` ni
  d'écriture JSON dans une page ou une fonction), découper un texte en mots (pas de `decouper`), et tout
  programme en ligne de commande (lecture de fichier, terminal).

## Pistes concrètes pour rendre le code produit par Humalis plus rapide

Classées de la plus rentable à la plus lourde, d'après ce que les bancs montrent.

1. **Fait le 29 novembre** (voir [« Ce qui a été accéléré »](#ce-qui-a-été-accéléré)). **Trier une liste de nombres avec un tableau typé.** `trier nombres` devient
   `[...nombres].sort((x, y) => x - y)` : un tri générique avec un appel de fonction par comparaison. Le
   compilateur sait souvent que la liste ne contient que des nombres (type inféré) : il pourrait produire
   `Array.from(Float64Array.from(nombres).sort())`, trié en natif par V8. Les bancs donnent l'ordre de grandeur :
   JavaScript avec `Int32Array` trie 10 millions d'entiers environ dix fois plus vite que `Array.sort` avec
   comparateur (voir le tableau du tri tout fait). C'est le gain le plus gros pour le moins de travail.
2. **Fait pour `pour chaque` le 29 novembre ; la vérification plus légère n'a rien gagné.** **Ne pas vérifier une position que l'on sait juste.** `element i de liste` passe par `elementHumalis`, qui
   vérifie à chaque lecture que la position est entière et dans la liste : c'est l'essentiel de l'écart entre
   Humalis et JavaScript écrit à la main sur le tri fusion. Quand `i` vient de `pour chaque i de 1 a nombre de
   liste` et que la liste ne change pas de taille dans la boucle, le compilateur peut écrire `liste[i - 1]`
   directement (élimination des vérifications de bornes, comme Rust le fait avec ses itérateurs). Ailleurs, une
   vérification plus légère suffit (`liste[i - 1]`, puis l'erreur seulement si le résultat est `undefined`).
3. **Échanger deux listes sans les recopier.** La sémantique par valeur oblige aujourd'hui à recopier une liste
   dans `changer source par but` si `but` change ensuite sur place. Une petite analyse de durée de vie
   (« `but` est réaffecté juste après, personne d'autre ne le garde ») permettrait de déplacer la liste au lieu
   de la copier : le tri fusion « avec échange », plus naturel, deviendrait aussi rapide que la version en deux
   passes.
4. **Préallouer `liste de n fois v`.** Elle remplit aujourd'hui la liste avec `push` ; pour un nombre,
   `new Array(n).fill(v)` ou un tableau typé, quand le type est sûr, évitent les agrandissements successifs.
5. **Alléger le serveur sur les lectures publiques.** Le serveur Humalis traite environ deux fois et demie moins
   de requêtes par seconde qu'Express 5 seul (voir le tableau HTTP) : chaque `GET` public traverse toute la pile
   de sécurité (en-têtes, cookies de session, CSRF, limiteur, ETag, sérialisation). Pistes : garder le JSON
   sérialisé et son ETag tant que la donnée ne change pas, ne pas lire la session sur une route que « tout le
   monde peut lire », mesurer chaque intermédiaire Astratra avec `--cpu-prof` pour trouver le plus coûteux.
6. **Surveiller la mémoire du limiteur de débit.** Avec les limites par défaut, la charge de 10 s fait refuser la
   plupart des requêtes (429, c'est voulu) mais la mémoire du serveur grimpe nettement plus que sans limite
   (voir le tableau HTTP) : le limiteur garde trace de chaque requête refusée. À regarder dans Astratra
   (compteur par fenêtre plutôt qu'une liste d'horodatages).
7. **Un programme en ligne de commande.** Une cible « commande » (lire un fichier, écrire dans le terminal)
   supprimerait le lanceur JavaScript des bancs, et ouvrirait Humalis aux scripts.
8. **Les pages aussi.** Dans une page, `ajouter` recopie encore toute la liste (c'est ce qui permet à la page de
   voir le changement) et `pour chaque n de 1 a …` reste plafonné à 10 000. Une structure de liste persistante,
   ou des changements groupés dans un même événement, garderaient la réactivité sans le coût quadratique.
