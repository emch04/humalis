# Résultats des bancs

Mesurés le 2026-12-01 08:53 : Apple M4, 10 cœurs, 16.0 Go, macOS 27.3 (26C5047e).

| Outil | Version |
|---|---|
| Humalis | 3.1.0 (commit ed22aa5) |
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
| tri | Humalis | 55 | 213,2 (154,3 + 59,0 assemblage) | `.construit/humalis-tri.mjs` | 3,0 |
| tri | JavaScript | 46 | 0,0 | `tri/js/tri.mjs` | 2,0 |
| tri | Python | 60 | 0,0 | `tri/python/tri.py` | 2,0 |
| tri | Rust | 69 | 193,7 | `rust-tri` | 500,4 |
| tri | Go | 79 | 3 459,0 ; cache rempli : 45,9 | `go-tri` | 2 423,9 |
| tri | C++ | 56 | 547,6 | `cpp-tri` | 35,9 |
| fib | Humalis | 6 | 216,3 (158,3 + 58,1 assemblage) | `.construit/humalis-fib.mjs` | 0,1 |
| fib | JavaScript | 9 | 0,0 | `fib/js/fib.mjs` | 0,3 |
| fib | Python | 11 | 0,0 | `fib/python/fib.py` | 0,3 |
| fib | Rust | 14 | 104,7 | `rust-fib` | 498,5 |
| fib | Go | 20 | 3 133,1 ; cache rempli : 43,5 | `go-fib` | 2 389,7 |
| fib | C++ | 12 | 436,1 | `cpp-fib` | 32,8 |
| arbres | Humalis | 22 | 236,7 (178,0 + 58,7 assemblage) | `.construit/humalis-arbres.mjs` | 0,3 |
| arbres | JavaScript | 23 | 0,0 | `arbres/js/arbres.mjs` | 0,8 |
| arbres | Python | 27 | 0,0 | `arbres/python/arbres.py` | 0,8 |
| arbres | Rust | 40 | 132,9 | `rust-arbres` | 498,9 |
| arbres | Go | 43 | 3 178,9 ; cache rempli : 42,4 | `go-arbres` | 2 389,8 |
| arbres | C++ | 33 | 365,8 | `cpp-arbres` | 33,2 |
| spectral | Humalis | 34 | 216,0 (157,5 + 58,5 assemblage) | `.construit/humalis-spectral.mjs` | 2,7 |
| spectral | JavaScript | 43 | 0,0 | `spectral/js/spectral.mjs` | 1,2 |
| spectral | Python | 40 | 0,0 | `spectral/python/spectral.py` | 1,0 |
| spectral | Rust | 49 | 162,6 | `rust-spectral` | 498,5 |
| spectral | Go | 59 | 3 076,0 ; cache rempli : 42,8 | `go-spectral` | 2 389,7 |
| spectral | C++ | 44 | 369,6 | `cpp-spectral` | 33,9 |
| bonjour | Humalis | 4 | 210,9 (153,5 + 57,4 assemblage) | `.construit/humalis-bonjour.mjs` | 0,0 |
| bonjour | JavaScript | 1 | 0,0 | `bonjour/js/bonjour.mjs` | 0,0 |
| bonjour | Python | 1 | 0,0 | `bonjour/python/bonjour.py` | 0,0 |
| bonjour | Rust | 3 | 82,8 | `rust-bonjour` | 459,5 |
| bonjour | Go | 5 | 3 128,0 ; cache rempli : 41,0 | `go-bonjour` | 2 372,8 |
| bonjour | C++ | 4 | 45,1 | `cpp-bonjour` | 32,6 |

## Tri tout fait du langage

Temps du tri seul (mesuré par le programme), temps total du processus (lecture du fichier et démarrage compris), mémoire maximale.

| Éléments | Langage | Tri (ms, médiane ± écart) | Total (ms, médiane) | Mémoire max (Mo) | Passages |
|---:|---|---:|---:|---:|---:|
| 100 000 | Rust | 1,0 ± 0,3 | 8,3 | 2,5 | 11 |
| 100 000 | JavaScript (Int32Array) | 1,4 ± 0,0 | 33,8 | 52,3 | 11 |
| 100 000 | C++ | 1,6 ± 0,3 | 8,8 | 2,8 | 11 |
| 100 000 | Humalis | 2,7 ± 0,1 | 37,0 | 57,9 | 11 |
| 100 000 | Go | 5,0 ± 0,2 | 12,9 | 5,0 | 11 |
| 100 000 | Python | 8,9 ± 0,3 | 36,8 | 19,0 | 11 |
| 100 000 | JavaScript | 14,3 ± 0,1 | 48,5 | 57,1 | 11 |
| 1 000 000 | Rust | 10,5 ± 0,5 | 21,2 | 9,4 | 7 |
| 1 000 000 | C++ | 15,4 ± 0,4 | 31,9 | 13,2 | 7 |
| 1 000 000 | JavaScript (Int32Array) | 15,4 ± 0,1 | 64,9 | 59,4 | 7 |
| 1 000 000 | Humalis | 23,0 ± 2,3 | 92,6 | 121,9 | 7 |
| 1 000 000 | Go | 57,6 ± 0,8 | 67,6 | 12,4 | 7 |
| 1 000 000 | Python | 119,2 ± 4,0 | 299,3 | 62,2 | 7 |
| 1 000 000 | JavaScript | 169,9 ± 1,4 | 240,4 | 114,9 | 7 |
| 10 000 000 | Rust | 108,5 ± 0,6 | 152,3 | 78,0 | 5 |
| 10 000 000 | JavaScript (Int32Array) | 167,3 ± 0,3 | 408,0 | 128,4 | 5 |
| 10 000 000 | C++ | 167,8 ± 0,4 | 295,6 | 141,9 | 5 |
| 10 000 000 | Humalis | 216,0 ± 1,8 | 601,1 | 588,3 | 5 |
| 10 000 000 | Go | 653,7 ± 1,0 | 706,5 | 81,4 | 5 |
| 10 000 000 | Python | 1 599,5 ± 9,5 | 3 513,3 | 510,3 | 5 |
| 10 000 000 | JavaScript | 1 863,8 ± 10,0 | 2 242,0 | 522,7 | 5 |

## Même tri fusion écrit à la main

Temps du tri seul (mesuré par le programme), temps total du processus (lecture du fichier et démarrage compris), mémoire maximale.

| Éléments | Langage | Tri (ms, médiane ± écart) | Total (ms, médiane) | Mémoire max (Mo) | Passages |
|---:|---|---:|---:|---:|---:|
| 100 000 | C++ | 4,5 ± 0,0 | 9,6 | 3,2 | 11 |
| 100 000 | Rust | 4,5 ± 0,0 | 9,2 | 3,3 | 11 |
| 100 000 | Go | 5,0 ± 0,0 | 9,9 | 5,7 | 11 |
| 100 000 | JavaScript | 13,4 ± 0,1 | 45,2 | 58,4 | 11 |
| 100 000 | Humalis | 22,8 ± 0,7 | 54,8 | 61,5 | 11 |
| 100 000 | Python | 68,0 ± 0,4 | 93,4 | 20,3 | 11 |
| 1 000 000 | C++ | 54,5 ± 0,1 | 70,9 | 20,9 | 7 |
| 1 000 000 | Rust | 55,3 ± 0,1 | 63,9 | 17,1 | 7 |
| 1 000 000 | Go | 59,6 ± 0,2 | 69,4 | 16,8 | 7 |
| 1 000 000 | JavaScript | 147,4 ± 0,3 | 212,7 | 115,8 | 7 |
| 1 000 000 | Humalis | 194,7 ± 3,0 | 260,5 | 130,0 | 7 |
| 1 000 000 | Python | 922,7 ± 4,6 | 1 066,0 | 75,5 | 7 |
| 10 000 000 | C++ | 663,9 ± 7,7 | 800,2 | 218,2 | 5 |
| 10 000 000 | Rust | 670,5 ± 16,1 | 718,1 | 154,4 | 5 |
| 10 000 000 | Go | 733,4 ± 7,3 | 788,8 | 157,8 | 5 |
| 10 000 000 | JavaScript | 1 723,9 ± 4,6 | 2 112,5 | 551,1 | 5 |
| 10 000 000 | Humalis | 2 539,0 ± 41,5 | 2 924,1 | 701,4 | 5 |
| 10 000 000 | Python | 14 555,6 ± 1 889,1 | 16 266,5 | 625,9 | 3 |

## Fibonacci récursif (35)

| Langage | Calcul (ms, médiane ± écart) | Total (ms) | Mémoire max (Mo) |
|---|---:|---:|---:|
| C++ | 15,3 ± 1,0 | 20,6 | 1,4 |
| Rust | 16,0 ± 1,2 | 20,9 | 1,7 |
| Go | 20,1 ± 1,2 | 25,3 | 4,2 |
| JavaScript | 52,9 ± 1,1 | 84,1 | 49,5 |
| Humalis | 57,4 ± 4,1 | 88,4 | 50,3 |
| Python | 591,3 ± 54,8 | 611,8 | 13,5 |

## binary-trees (16)

| Langage | Calcul (ms, médiane ± écart) | Total (ms) | Mémoire max (Mo) | Résultat |
|---|---:|---:|---:|---|
| Humalis | 80,6 ± 2,1 | 112,8 | 90,3 | 14723759 |
| JavaScript | 81,8 ± 2,5 | 112,2 | 89,2 | 14723759 |
| Go | 128,5 ± 3,3 | 135,4 | 15,7 | 14723759 |
| Rust | 181,2 ± 6,3 | 187,4 | 5,8 | 14723759 |
| C++ | 203,4 ± 22,0 | 208,9 | 5,5 | 14723759 |
| Python | 1 719,0 ± 106,2 | 1 737,2 | 61,7 | 14723759 |

## spectral-norm (1000)

| Langage | Calcul (ms, médiane ± écart) | Total (ms) | Mémoire max (Mo) | Résultat |
|---|---:|---:|---:|---|
| Rust | 26,4 ± 0,4 | 32,1 | 1,7 | 1.274224148 |
| Go | 35,0 ± 0,4 | 41,4 | 4,5 | 1.274224148 |
| C++ | 36,6 ± 6,6 | 42,7 | 1,5 | 1.274224148 |
| JavaScript | 49,7 ± 3,9 | 77,6 | 52,7 | 1.274224148 |
| Humalis | 59,6 ± 3,8 | 88,0 | 53,6 | 1.274224148 |
| Python | 3 286,4 ± 28,2 | 3 308,5 | 13,9 | 1.274224148 |

## Démarrage (« Bonjour »)

| Langage | Total (ms, médiane ± écart) | Min | Max | hyperfine (ms, médiane ± écart) | Mémoire max (Mo) |
|---|---:|---:|---:|---:|---:|
| C++ | 2,5 ± 0,8 | 1,8 | 5,4 | 1,2 ± 0,1 | 1,4 |
| Rust | 2,6 ± 1,4 | 2,0 | 8,3 | 1,3 ± 0,1 | 1,6 |
| Go | 2,8 ± 0,3 | 2,4 | 3,7 | 1,9 ± 0,3 | 4,0 |
| Python | 14,8 ± 0,3 | 14,3 | 15,7 | 13,6 ± 0,2 | 13,1 |
| JavaScript | 24,9 ± 0,8 | 23,8 | 26,7 | 22,5 ± 0,8 | 45,7 |
| Humalis | 28,4 ± 10,7 | 25,4 | 86,0 | 24,5 ± 2,0 | 46,7 |

## Serveur HTTP (GET /api/messages, 50 connexions, oha)

| Serveur | Requêtes/s | Latence moyenne (ms) | p99 (ms) | Réponses non 2xx | Démarrage (ms) | Mémoire au repos (Mo) | Après la charge (Mo) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Go (net/http) | 178 795 | 0,28 | 2,13 | 0 | 1 416,7 | 9,5 | 21,6 |
| JavaScript (node:http) | 122 334 | 0,41 | 0,82 | 0 | 53,2 | 58,7 | 102,9 |
| JavaScript (Express 5 seul) | 78 086 | 0,64 | 1,26 | 0 | 66,6 | 64,5 | 107,4 |
| Python (http.server) | 33 373 | 1,48 | 5,12 | 0 | 131,7 | 22,6 | 29,0 |
| Humalis (mémoire, limite de débit levée) | 30 410 | 1,64 | 3,15 | 0 | 436,8 | 90,6 | 279,9 |
| Humalis (mémoire, limites par défaut) | 29 807 | 1,68 | 3,22 | 298 110 | 674,1 | 90,7 | 776,6 |
| Humalis (SQLite, limite de débit levée) | 21 613 | 2,31 | 4,48 | 0 | 298,3 | 92,8 | 281,2 |

