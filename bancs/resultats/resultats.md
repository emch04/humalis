# Résultats des bancs

Mesurés le 2026-12-05 23:48 : Apple M4, 10 cœurs, 16.0 Go, macOS 27.3 (26C5056a).

| Outil | Version |
|---|---|
| Humalis | 4.0.0 (commit d36e4030) |
| Node | v24.16.0 |
| Python | Python 3.14.4 |
| Rust | rustc 1.99.0 (b940084d7 2026-09-28) |
| Go | go version go1.27.4 darwin/arm64 |
| C++ | Apple clang version 21.0.0 (clang-2100.4.1.1) |
| autocannon | autocannon v8.0.0 |
| oha | oha 1.16.0 |
| hyperfine | hyperfine 2.0.0 |

## Compilation, taille et lignes de code

| Banc | Langage | Lignes | Compilation (ms) | Produit | Taille (Ko) |
|---|---|---:|---:|---|---:|
| tri | Humalis | 75 | 233,2 | `.construit/programme-tri/programme.mjs` | 110,8 |
| tri | JavaScript | 46 | 0,0 | `tri/js/tri.mjs` | 2,0 |
| tri | Python | 60 | 0,0 | `tri/python/tri.py` | 2,0 |
| tri | Rust | 69 | 191,7 | `rust-tri` | 500,4 |
| tri | Go | 79 | 1 522,1 ; cache rempli : 37,0 | `go-tri` | 2 407,8 |
| tri | C++ | 56 | 442,4 | `cpp-tri` | 35,9 |
| tri | Humalis (C) | 75 | 1 248,0 | `.construit/c-tri/programme` | 257,2 |
| fib | Humalis | 7 | 222,4 | `.construit/programme-fib/programme.mjs` | 108,5 |
| fib | JavaScript | 9 | 0,0 | `fib/js/fib.mjs` | 0,3 |
| fib | Python | 11 | 0,0 | `fib/python/fib.py` | 0,3 |
| fib | Rust | 14 | 101,7 | `rust-fib` | 498,5 |
| fib | Go | 20 | 1 438,4 ; cache rempli : 37,0 | `go-fib` | 2 389,7 |
| fib | C++ | 12 | 342,8 | `cpp-fib` | 32,8 |
| fib | Humalis (C) | 7 | 1 194,4 | `.construit/c-fib/programme` | 241,1 |
| arbres | Humalis | 23 | 222,3 | `.construit/programme-arbres/programme.mjs` | 109,0 |
| arbres | JavaScript | 23 | 0,0 | `arbres/js/arbres.mjs` | 0,8 |
| arbres | Python | 27 | 0,0 | `arbres/python/arbres.py` | 0,8 |
| arbres | Rust | 40 | 110,1 | `rust-arbres` | 498,9 |
| arbres | Go | 43 | 1 407,5 ; cache rempli : 36,0 | `go-arbres` | 2 389,8 |
| arbres | C++ | 33 | 342,1 | `cpp-arbres` | 33,2 |
| arbres | Humalis (C) | 23 | 1 192,6 | `.construit/c-arbres/programme` | 257,2 |
| spectral | Humalis | 35 | 219,0 | `.construit/programme-spectral/programme.mjs` | 109,4 |
| spectral | JavaScript | 43 | 0,0 | `spectral/js/spectral.mjs` | 1,2 |
| spectral | Python | 40 | 0,0 | `spectral/python/spectral.py` | 1,0 |
| spectral | Rust | 49 | 126,1 | `rust-spectral` | 498,5 |
| spectral | Go | 59 | 1 401,5 ; cache rempli : 36,2 | `go-spectral` | 2 389,7 |
| spectral | C++ | 44 | 362,8 | `cpp-spectral` | 33,9 |
| spectral | Humalis (C) | 35 | 1 227,4 | `.construit/c-spectral/programme` | 257,2 |
| bonjour | Humalis | 2 | 218,4 | `.construit/programme-bonjour/programme.mjs` | 108,2 |
| bonjour | JavaScript | 1 | 0,0 | `bonjour/js/bonjour.mjs` | 0,0 |
| bonjour | Python | 1 | 0,0 | `bonjour/python/bonjour.py` | 0,0 |
| bonjour | Rust | 3 | 81,2 | `rust-bonjour` | 459,5 |
| bonjour | Go | 5 | 1 428,0 ; cache rempli : 36,6 | `go-bonjour` | 2 372,8 |
| bonjour | C++ | 4 | 41,2 | `cpp-bonjour` | 32,6 |
| bonjour | Humalis (C) | 2 | 1 174,8 | `.construit/c-bonjour/programme` | 241,0 |

## Tri tout fait du langage

Temps du tri seul (mesuré par le programme ; \* pour Humalis et Humalis (C) : temps total moins celui du même programme qui lit sans trier), temps total du processus (lecture du fichier et démarrage compris), mémoire maximale.

| Éléments | Langage | Tri (ms, médiane ± écart) | Total (ms, médiane) | Mémoire max (Mo) | Passages |
|---:|---|---:|---:|---:|---:|
| 100 000 | Rust | 0,9 ± 0,2 | 5,3 | 2,5 | 11 |
| 100 000 | C++ | 1,4 ± 0,2 | 6,4 | 2,4 | 11 |
| 100 000 | JavaScript (Int32Array) | 1,4 ± 0,0 | 29,5 | 51,9 | 11 |
| 100 000 | Humalis | 1,7 * ± 1,3 | 58,6 | 67,4 | 11 |
| 100 000 | Go | 4,8 ± 0,1 | 9,3 | 4,9 | 11 |
| 100 000 | Python | 8,2 ± 0,1 | 32,5 | 18,0 | 11 |
| 100 000 | Humalis (C) | 11,5 * ± 0,1 | 18,2 | 7,1 | 11 |
| 100 000 | JavaScript | 13,8 ± 0,1 | 44,3 | 56,6 | 11 |
| 1 000 000 | Rust | 9,5 ± 0,0 | 17,2 | 9,3 | 7 |
| 1 000 000 | C++ | 15,3 ± 0,1 | 31,1 | 13,2 | 7 |
| 1 000 000 | JavaScript (Int32Array) | 15,5 ± 0,1 | 63,7 | 59,1 | 7 |
| 1 000 000 | Humalis | 24,0 * ± 2,7 | 247,5 | 144,2 | 7 |
| 1 000 000 | Go | 56,6 ± 0,1 | 65,7 | 12,4 | 7 |
| 1 000 000 | Python | 108,4 ± 0,8 | 240,1 | 61,2 | 7 |
| 1 000 000 | Humalis (C) | 137,9 * ± 0,8 | 172,3 | 57,2 | 7 |
| 1 000 000 | JavaScript | 164,7 ± 0,6 | 229,8 | 114,5 | 7 |
| 10 000 000 | Rust | 111,7 ± 0,2 | 155,5 | 78,0 | 5 |
| 10 000 000 | JavaScript (Int32Array) | 169,7 ± 0,5 | 412,9 | 128,0 | 5 |
| 10 000 000 | C++ | 172,3 ± 1,5 | 303,5 | 141,9 | 5 |
| 10 000 000 | Humalis | 245,5 * ± 49,1 | 2 160,2 | 608,2 | 5 |
| 10 000 000 | Go | 668,6 ± 1,2 | 720,4 | 81,4 | 5 |
| 10 000 000 | Python | 1 609,8 ± 24,9 | 3 403,0 | 509,4 | 5 |
| 10 000 000 | Humalis (C) | 1 684,8 * ± 7,7 | 2 002,7 | 614,2 | 5 |
| 10 000 000 | JavaScript | 1 896,9 ± 7,5 | 2 276,2 | 522,5 | 5 |

## Même tri fusion écrit à la main

Temps du tri seul (mesuré par le programme ; \* pour Humalis et Humalis (C) : temps total moins celui du même programme qui lit sans trier), temps total du processus (lecture du fichier et démarrage compris), mémoire maximale.

| Éléments | Langage | Tri (ms, médiane ± écart) | Total (ms, médiane) | Mémoire max (Mo) | Passages |
|---:|---|---:|---:|---:|---:|
| 100 000 | C++ | 4,5 ± 0,0 | 9,5 | 3,2 | 11 |
| 100 000 | Rust | 4,6 ± 0,1 | 9,1 | 3,2 | 11 |
| 100 000 | Go | 5,2 ± 0,1 | 10,1 | 5,7 | 11 |
| 100 000 | JavaScript | 14,9 ± 1,2 | 51,0 | 58,3 | 11 |
| 100 000 | Humalis | 23,2 * ± 6,0 | 81,4 | 70,0 | 11 |
| 100 000 | Humalis (C) | 27,1 * ± 2,0 | 34,0 | 7,9 | 11 |
| 100 000 | Python | 78,7 ± 12,2 | 108,2 | 19,4 | 11 |
| 1 000 000 | C++ | 54,7 ± 0,2 | 70,8 | 20,9 | 7 |
| 1 000 000 | Rust | 55,9 ± 0,5 | 64,2 | 17,0 | 7 |
| 1 000 000 | Go | 60,5 ± 0,2 | 70,1 | 20,3 | 7 |
| 1 000 000 | JavaScript | 149,8 ± 0,4 | 215,3 | 115,6 | 7 |
| 1 000 000 | Humalis | 208,6 * ± 15,0 | 438,9 | 144,8 | 7 |
| 1 000 000 | Humalis (C) | 300,9 * ± 5,0 | 335,8 | 57,2 | 7 |
| 1 000 000 | Python | 966,6 ± 29,7 | 1 108,2 | 74,7 | 7 |
| 10 000 000 | C++ | 635,8 ± 1,6 | 762,7 | 218,2 | 5 |
| 10 000 000 | Rust | 640,9 ± 1,2 | 683,1 | 154,4 | 5 |
| 10 000 000 | Go | 701,4 ± 2,6 | 751,7 | 157,8 | 5 |
| 10 000 000 | JavaScript | 1 742,3 ± 8,0 | 2 129,6 | 550,9 | 5 |
| 10 000 000 | Humalis | 2 571,4 * ± 222,5 | 4 545,7 | 777,8 | 5 |
| 10 000 000 | Humalis (C) | 3 471,0 * ± 14,9 | 3 780,6 | 614,2 | 5 |
| 10 000 000 | Python | 13 757,0 ± 11,0 | 15 287,6 | 624,9 | 3 |

## Fibonacci récursif (35)

| Langage | Calcul (ms, médiane ± écart) | Total (ms) | Mémoire max (Mo) |
|---|---:|---:|---:|
| C++ | 15,4 ± 1,2 | 18,8 | 1,4 |
| Rust | 15,9 ± 1,6 | 19,7 | 1,6 |
| Go | 20,2 ± 0,4 | 24,4 | 4,0 |
| Humalis (C) | 23,3 * ± 1,6 | 26,8 | 1,6 |
| JavaScript | 53,2 ± 3,4 | 79,4 | 48,9 |
| Humalis | 78,8 * ± 3,1 | 106,1 | 51,9 |
| Python | 554,4 ± 5,8 | 571,3 | 12,6 |

## binary-trees (16)

| Langage | Calcul (ms, médiane ± écart) | Total (ms) | Mémoire max (Mo) | Résultat |
|---|---:|---:|---:|---|
| Humalis (C) | 74,3 * ± 0,4 | 77,8 | 9,6 | 14723759 |
| JavaScript | 77,6 ± 0,4 | 106,1 | 89,0 | 14723759 |
| Humalis | 80,6 * ± 1,0 | 107,8 | 91,0 | 14723759 |
| Go | 121,4 ± 0,1 | 126,4 | 15,8 | 14723759 |
| Rust | 233,8 ± 1,1 | 238,6 | 5,7 | 14723759 |
| C++ | 251,1 ± 15,0 | 255,5 | 5,5 | 14723759 |
| Python | 1 520,1 ± 5,5 | 1 537,3 | 60,9 | 14723759 |

## spectral-norm (1000)

| Langage | Calcul (ms, médiane ± écart) | Total (ms) | Mémoire max (Mo) | Résultat |
|---|---:|---:|---:|---|
| Humalis (C) | 23,7 * ± 1,5 | 27,2 | 1,7 | 1.274224148 |
| Rust | 26,2 ± 0,7 | 30,1 | 1,7 | 1.274224148 |
| Go | 34,2 ± 0,0 | 38,4 | 4,5 | 1.274224148 |
| C++ | 34,3 ± 0,1 | 38,0 | 1,5 | 1.274224148 |
| JavaScript | 49,0 ± 3,5 | 74,4 | 52,6 | 1.274224148 |
| Humalis | 60,6 * ± 4,5 | 87,9 | 54,4 | 1.274224148 |
| Python | 3 187,3 ± 5,6 | 3 204,7 | 12,9 | 1.274224148 |

\* Humalis et Humalis (C) écrivent seulement leur résultat : leur calcul est estimé par leur temps total moins le démarrage d'un programme vide produit par Humalis pour la même cible (Node ou C), mesuré de la même façon.

## Démarrage (« Bonjour »)

| Langage | Total (ms, médiane ± écart) | Min | Max | hyperfine (ms, médiane ± écart) | Mémoire max (Mo) |
|---|---:|---:|---:|---:|---:|
| Humalis (C) | 1,9 ± 0,1 | 1,8 | 2,0 | 1,3 ± 0,0 | 1,5 |
| C++ | 2,1 ± 1,0 | 1,7 | 6,2 | 1,1 ± 0,0 | 1,4 |
| Rust | 2,3 ± 0,8 | 1,9 | 5,4 | 1,3 ± 0,0 | 1,6 |
| Go | 2,4 ± 0,1 | 2,2 | 2,6 | 1,7 ± 0,1 | 4,0 |
| Python | 13,7 ± 0,5 | 13,3 | 15,4 | 12,6 ± 0,2 | 12,2 |
| JavaScript | 23,2 ± 0,6 | 22,4 | 24,6 | 21,7 ± 0,7 | 45,6 |
| Humalis | 25,4 ± 0,7 | 24,8 | 27,1 | 24,4 ± 0,7 | 47,7 |

## Serveur HTTP (GET /api/messages, 50 connexions, oha)

À armes égales : « Express 5 + sécurité saas-kit » a la même pile de sécurité que le serveur Humalis ; « × 4 » : 4 exemplaires (module cluster) et 100 connexions, Go emploie déjà tous les cœurs. La mémoire compte tous les exemplaires.

| Serveur | Requêtes/s | Latence moyenne (ms) | p99 (ms) | Réponses non 2xx | Démarrage (ms) | Mémoire au repos (Mo) | Après la charge (Mo) |
|---|---:|---:|---:|---:|---:|---:|---:|
| JavaScript (node:http) × 4 | 190 325 | 0,52 | 1,52 | 0 | 75,0 | 298,2 | 420,0 |
| Go (net/http) | 187 123 | 0,27 | 1,79 | 0 | 235,7 | 8,6 | 20,5 |
| Go (net/http), 100 connexions | 186 635 | 0,53 | 3,14 | 0 | 13,3 | 8,7 | 22,4 |
| JavaScript (Express 5 seul) × 4 | 171 618 | 0,58 | 1,86 | 0 | 89,0 | 306,0 | 422,2 |
| JavaScript (node:http) | 133 721 | 0,37 | 0,73 | 0 | 51,1 | 62,3 | 106,4 |
| JavaScript (Express 5 + sécurité saas-kit) × 4 | 117 924 | 0,85 | 2,46 | 0 | 155,5 | 358,9 | 669,1 |
| Humalis (mémoire, limite de débit levée) × 4 | 101 517 | 0,98 | 3,10 | 0 | 181,0 | 419,1 | 1 150,0 |
| JavaScript (Express 5 seul) | 81 598 | 0,61 | 1,19 | 0 | 64,7 | 64,6 | 107,1 |
| Humalis (mémoire, limites par défaut) | 46 412 | 1,08 | 2,11 | 464 171 | 375,2 | 92,8 | 130,6 |
| JavaScript (Express 5 + sécurité saas-kit) | 44 997 | 1,11 | 2,16 | 0 | 105,2 | 77,4 | 157,1 |
| Humalis (mémoire, limite de débit levée) | 40 662 | 1,23 | 2,36 | 0 | 123,1 | 93,7 | 284,6 |
| Python (http.server) | 32 367 | 1,53 | 5,34 | 0 | 74,7 | 21,5 | 26,9 |
| Humalis (SQLite, limite de débit levée) | 27 447 | 1,82 | 3,54 | 0 | 127,4 | 94,9 | 279,3 |

