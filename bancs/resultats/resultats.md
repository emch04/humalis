# Résultats des bancs

Mesurés le 2026-11-29 15:34 : Apple M4, 10 cœurs, 16.0 Go, macOS 27.3 (26C5047e).

| Outil | Version |
|---|---|
| Humalis | 3.1.0 (commit 74a3c27) |
| Node | v24.16.0 |
| Python | Python 3.14.4 |
| Rust | rustc 1.99.0 (b940084d7 2026-09-28) |
| Go | go version go1.27.4 darwin/arm64 |
| C++ | Apple clang version 21.0.0 (clang-2100.4.1.1) |
| rolldown | rolldown v1.2.4 |
| autocannon | autocannon v8.0.0 |
| oha | oha 1.17.0 |
| hyperfine | hyperfine 2.0.0 |

## Compilation, taille et lignes de code

| Banc | Langage | Lignes | Compilation (ms) | Produit | Taille (Ko) |
|---|---|---:|---:|---|---:|
| tri | Humalis | 55 | 188,2 (135,0 + 53,1 assemblage) | `.construit/humalis-tri.mjs` | 2,7 |
| tri | JavaScript | 46 | 0,0 | `tri/js/tri.mjs` | 2,0 |
| tri | Python | 60 | 0,0 | `tri/python/tri.py` | 2,0 |
| tri | Rust | 69 | 186,2 | `rust-tri` | 500,4 |
| tri | Go | 79 | 1 390,0 ; cache rempli : 37,0 | `go-tri` | 2 423,9 |
| tri | C++ | 56 | 416,4 | `cpp-tri` | 35,9 |
| fib | Humalis | 6 | 186,8 (133,2 + 53,7 assemblage) | `.construit/humalis-fib.mjs` | 0,1 |
| fib | JavaScript | 9 | 0,0 | `fib/js/fib.mjs` | 0,3 |
| fib | Python | 11 | 0,0 | `fib/python/fib.py` | 0,3 |
| fib | Rust | 14 | 97,7 | `rust-fib` | 498,5 |
| fib | Go | 20 | 1 388,7 ; cache rempli : 37,6 | `go-fib` | 2 389,7 |
| fib | C++ | 12 | 332,8 | `cpp-fib` | 32,8 |
| arbres | Humalis | 22 | 190,9 (137,6 + 53,3 assemblage) | `.construit/humalis-arbres.mjs` | 0,3 |
| arbres | JavaScript | 23 | 0,0 | `arbres/js/arbres.mjs` | 0,8 |
| arbres | Python | 27 | 0,0 | `arbres/python/arbres.py` | 0,8 |
| arbres | Rust | 40 | 108,7 | `rust-arbres` | 498,9 |
| arbres | Go | 43 | 1 426,7 ; cache rempli : 37,1 | `go-arbres` | 2 389,8 |
| arbres | C++ | 33 | 341,1 | `cpp-arbres` | 33,2 |
| spectral | Humalis | 34 | 192,0 (135,8 + 56,2 assemblage) | `.construit/humalis-spectral.mjs` | 2,8 |
| spectral | JavaScript | 43 | 0,0 | `spectral/js/spectral.mjs` | 1,2 |
| spectral | Python | 40 | 0,0 | `spectral/python/spectral.py` | 1,0 |
| spectral | Rust | 49 | 127,9 | `rust-spectral` | 498,5 |
| spectral | Go | 59 | 1 402,4 ; cache rempli : 38,3 | `go-spectral` | 2 389,7 |
| spectral | C++ | 44 | 352,9 | `cpp-spectral` | 33,9 |
| bonjour | Humalis | 4 | 186,3 (132,8 + 53,5 assemblage) | `.construit/humalis-bonjour.mjs` | 0,0 |
| bonjour | JavaScript | 1 | 0,0 | `bonjour/js/bonjour.mjs` | 0,0 |
| bonjour | Python | 1 | 0,0 | `bonjour/python/bonjour.py` | 0,0 |
| bonjour | Rust | 3 | 78,0 | `rust-bonjour` | 459,5 |
| bonjour | Go | 5 | 1 411,8 ; cache rempli : 37,8 | `go-bonjour` | 2 372,8 |
| bonjour | C++ | 4 | 41,4 | `cpp-bonjour` | 32,6 |

## Tri tout fait du langage

Temps du tri seul (mesuré par le programme), temps total du processus (lecture du fichier et démarrage compris), mémoire maximale.

| Éléments | Langage | Tri (ms, médiane ± écart) | Total (ms, médiane) | Mémoire max (Mo) | Passages |
|---:|---|---:|---:|---:|---:|
| 100 000 | Rust | 1,0 ± 0,2 | 5,2 | 2,5 | 11 |
| 100 000 | JavaScript (Int32Array) | 1,4 ± 0,0 | 29,8 | 52,2 | 11 |
| 100 000 | C++ | 1,5 ± 0,3 | 6,4 | 2,4 | 11 |
| 100 000 | Go | 4,8 ± 1,3 | 9,5 | 4,9 | 11 |
| 100 000 | Python | 8,2 ± 0,1 | 32,2 | 18,9 | 11 |
| 100 000 | JavaScript | 13,8 ± 0,3 | 44,0 | 56,9 | 11 |
| 100 000 | Humalis | 13,9 ± 0,1 | 45,1 | 58,1 | 11 |
| 1 000 000 | Rust | 9,5 ± 0,1 | 17,3 | 9,4 | 7 |
| 1 000 000 | JavaScript (Int32Array) | 15,3 ± 0,0 | 62,7 | 59,3 | 7 |
| 1 000 000 | C++ | 15,3 ± 0,1 | 30,8 | 13,2 | 7 |
| 1 000 000 | Go | 56,5 ± 0,1 | 65,5 | 12,4 | 7 |
| 1 000 000 | Python | 107,4 ± 0,6 | 236,1 | 62,2 | 7 |
| 1 000 000 | JavaScript | 164,8 ± 1,1 | 229,3 | 114,8 | 7 |
| 1 000 000 | Humalis | 166,6 ± 1,6 | 231,9 | 121,1 | 7 |
| 10 000 000 | Rust | 107,7 ± 0,1 | 149,0 | 78,0 | 5 |
| 10 000 000 | JavaScript (Int32Array) | 166,8 ± 0,2 | 404,2 | 128,4 | 5 |
| 10 000 000 | C++ | 166,8 ± 0,5 | 290,5 | 141,9 | 5 |
| 10 000 000 | Go | 650,8 ± 0,7 | 698,5 | 81,4 | 5 |
| 10 000 000 | Python | 1 490,8 ± 2,3 | 3 151,6 | 510,3 | 5 |
| 10 000 000 | JavaScript | 1 867,8 ± 5,9 | 2 235,6 | 522,7 | 5 |
| 10 000 000 | Humalis | 1 888,0 ± 9,5 | 2 255,6 | 598,9 | 5 |

## Même tri fusion écrit à la main

Temps du tri seul (mesuré par le programme), temps total du processus (lecture du fichier et démarrage compris), mémoire maximale.

| Éléments | Langage | Tri (ms, médiane ± écart) | Total (ms, médiane) | Mémoire max (Mo) | Passages |
|---:|---|---:|---:|---:|---:|
| 100 000 | C++ | 4,4 ± 0,1 | 8,9 | 3,2 | 11 |
| 100 000 | Rust | 4,5 ± 0,1 | 8,5 | 3,3 | 11 |
| 100 000 | Go | 4,9 ± 0,1 | 9,3 | 5,7 | 11 |
| 100 000 | JavaScript | 13,2 ± 0,0 | 43,2 | 58,3 | 11 |
| 100 000 | Humalis | 28,2 ± 0,7 | 59,2 | 61,7 | 11 |
| 100 000 | Python | 67,9 ± 0,2 | 91,6 | 20,3 | 11 |
| 1 000 000 | Rust | 55,6 ± 0,1 | 64,1 | 17,0 | 7 |
| 1 000 000 | C++ | 55,8 ± 1,3 | 73,2 | 20,9 | 7 |
| 1 000 000 | Go | 59,9 ± 0,5 | 69,3 | 16,7 | 7 |
| 1 000 000 | JavaScript | 146,7 ± 0,4 | 209,8 | 115,6 | 7 |
| 1 000 000 | Humalis | 238,6 ± 2,2 | 303,5 | 130,5 | 7 |
| 1 000 000 | Python | 887,9 ± 32,0 | 1 005,4 | 75,6 | 7 |
| 10 000 000 | C++ | 631,3 ± 0,4 | 756,4 | 218,2 | 5 |
| 10 000 000 | Rust | 638,9 ± 0,5 | 681,0 | 154,4 | 5 |
| 10 000 000 | Go | 698,1 ± 1,2 | 747,5 | 157,8 | 5 |
| 10 000 000 | JavaScript | 1 721,1 ± 5,1 | 2 092,6 | 550,9 | 5 |
| 10 000 000 | Humalis | 3 153,7 ± 36,6 | 3 524,9 | 701,1 | 5 |
| 10 000 000 | Python | 13 960,9 ± 16,3 | 15 527,8 | 625,9 | 3 |

## Fibonacci récursif (35)

| Langage | Calcul (ms, médiane ± écart) | Total (ms) | Mémoire max (Mo) |
|---|---:|---:|---:|
| C++ | 15,0 ± 2,4 | 18,4 | 1,4 |
| Rust | 16,3 ± 1,5 | 20,0 | 1,6 |
| Go | 21,1 ± 0,9 | 25,2 | 4,1 |
| JavaScript | 56,5 ± 4,3 | 81,7 | 49,5 |
| Humalis | 59,6 ± 4,2 | 87,5 | 50,3 |
| Python | 554,3 ± 3,7 | 571,3 | 13,4 |

## binary-trees (16)

| Langage | Calcul (ms, médiane ± écart) | Total (ms) | Mémoire max (Mo) | Résultat |
|---|---:|---:|---:|---|
| Humalis | 77,2 ± 0,3 | 105,4 | 90,2 | 14723759 |
| JavaScript | 77,3 ± 0,2 | 105,1 | 89,2 | 14723759 |
| Go | 121,1 ± 0,3 | 126,3 | 16,2 | 14723759 |
| Rust | 234,0 ± 3,7 | 238,6 | 5,7 | 14723759 |
| C++ | 250,9 ± 16,0 | 255,4 | 5,5 | 14723759 |
| Python | 1 542,3 ± 12,7 | 1 559,7 | 61,7 | 14723759 |

## spectral-norm (1000)

| Langage | Calcul (ms, médiane ± écart) | Total (ms) | Mémoire max (Mo) | Résultat |
|---|---:|---:|---:|---|
| Rust | 26,2 ± 0,8 | 30,0 | 1,7 | 1.274224148 |
| Go | 34,1 ± 0,1 | 38,1 | 4,5 | 1.274224148 |
| C++ | 34,1 ± 0,2 | 37,5 | 1,5 | 1.274224148 |
| JavaScript | 53,7 ± 2,6 | 79,6 | 52,5 | 1.274224148 |
| Humalis | 107,6 ± 11,8 | 135,2 | 54,0 | 1.274224148 |
| Python | 3 183,2 ± 8,7 | 3 200,9 | 13,8 | 1.274224148 |

## Démarrage (« Bonjour »)

| Langage | Total (ms, médiane ± écart) | Min | Max | hyperfine (ms, médiane ± écart) | Mémoire max (Mo) |
|---|---:|---:|---:|---:|---:|
| C++ | 1,9 ± 0,4 | 1,6 | 3,0 | 1,0 ± 0,0 | 1,4 |
| Rust | 2,2 ± 0,9 | 1,8 | 5,6 | 1,2 ± 0,0 | 1,6 |
| Go | 2,4 ± 0,2 | 2,1 | 2,9 | 1,6 ± 0,0 | 4,0 |
| Python | 13,3 ± 0,1 | 12,9 | 13,5 | 12,5 ± 0,1 | 13,1 |
| JavaScript | 22,5 ± 0,5 | 21,9 | 24,1 | 21,0 ± 0,7 | 45,6 |
| Humalis | 23,8 ± 0,8 | 22,7 | 25,9 | 22,5 ± 0,9 | 46,7 |

## Serveur HTTP (GET /api/messages, 50 connexions, oha)

| Serveur | Requêtes/s | Latence moyenne (ms) | p99 (ms) | Réponses non 2xx | Démarrage (ms) | Mémoire au repos (Mo) | Après la charge (Mo) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Go (net/http) | 196 122 | 0,25 | 1,74 | 0 | 338,1 | 9,5 | 21,5 |
| JavaScript (node:http) | 139 854 | 0,36 | 0,70 | 0 | 47,0 | 62,5 | 106,7 |
| JavaScript (Express 5 seul) | 82 049 | 0,61 | 1,18 | 0 | 56,4 | 64,5 | 107,7 |
| Python (http.server) | 32 228 | 1,54 | 5,38 | 0 | 57,0 | 22,4 | 29,1 |
| Humalis (mémoire, limite de débit levée) | 30 875 | 1,62 | 3,12 | 0 | 135,3 | 94,8 | 281,3 |
| Humalis (mémoire, limites par défaut) | 29 867 | 1,67 | 3,24 | 298 716 | 347,0 | 94,2 | 785,3 |
| Humalis (SQLite, limite de débit levée) | 21 588 | 2,32 | 4,49 | 0 | 130,2 | 96,3 | 284,7 |

