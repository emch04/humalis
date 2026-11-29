# Résultats des bancs

Mesurés le 2026-11-29 16:09 : Apple M4, 10 cœurs, 16.0 Go, macOS 27.3 (26C5047e).

| Outil | Version |
|---|---|
| Humalis | 3.1.0 (commit c9de93d) |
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
| tri | Humalis | 55 | 220,9 (159,6 + 61,3 assemblage) | `.construit/humalis-tri.mjs` | 2,9 |
| tri | JavaScript | 46 | 0,0 | `tri/js/tri.mjs` | 2,0 |
| tri | Python | 60 | 0,0 | `tri/python/tri.py` | 2,0 |
| tri | Rust | 69 | 220,7 | `rust-tri` | 500,4 |
| tri | Go | 79 | 1 758,2 ; cache rempli : 44,1 | `go-tri` | 2 423,9 |
| tri | C++ | 56 | 489,0 | `cpp-tri` | 35,9 |
| fib | Humalis | 6 | 213,8 (153,7 + 60,0 assemblage) | `.construit/humalis-fib.mjs` | 0,1 |
| fib | JavaScript | 9 | 0,0 | `fib/js/fib.mjs` | 0,3 |
| fib | Python | 11 | 0,0 | `fib/python/fib.py` | 0,3 |
| fib | Rust | 14 | 111,0 | `rust-fib` | 498,5 |
| fib | Go | 20 | 1 676,7 ; cache rempli : 44,4 | `go-fib` | 2 389,7 |
| fib | C++ | 12 | 389,6 | `cpp-fib` | 32,8 |
| arbres | Humalis | 22 | 219,0 (156,9 + 62,1 assemblage) | `.construit/humalis-arbres.mjs` | 0,3 |
| arbres | JavaScript | 23 | 0,0 | `arbres/js/arbres.mjs` | 0,8 |
| arbres | Python | 27 | 0,0 | `arbres/python/arbres.py` | 0,8 |
| arbres | Rust | 40 | 121,4 | `rust-arbres` | 498,9 |
| arbres | Go | 43 | 1 656,1 ; cache rempli : 44,7 | `go-arbres` | 2 389,8 |
| arbres | C++ | 33 | 362,8 | `cpp-arbres` | 33,2 |
| spectral | Humalis | 34 | 209,1 (146,5 + 62,6 assemblage) | `.construit/humalis-spectral.mjs` | 2,7 |
| spectral | JavaScript | 43 | 0,0 | `spectral/js/spectral.mjs` | 1,2 |
| spectral | Python | 40 | 0,0 | `spectral/python/spectral.py` | 1,0 |
| spectral | Rust | 49 | 151,3 | `rust-spectral` | 498,5 |
| spectral | Go | 59 | 1 629,9 ; cache rempli : 41,8 | `go-spectral` | 2 389,7 |
| spectral | C++ | 44 | 372,3 | `cpp-spectral` | 33,9 |
| bonjour | Humalis | 4 | 191,0 (137,1 + 53,9 assemblage) | `.construit/humalis-bonjour.mjs` | 0,0 |
| bonjour | JavaScript | 1 | 0,0 | `bonjour/js/bonjour.mjs` | 0,0 |
| bonjour | Python | 1 | 0,0 | `bonjour/python/bonjour.py` | 0,0 |
| bonjour | Rust | 3 | 80,6 | `rust-bonjour` | 459,5 |
| bonjour | Go | 5 | 1 523,4 ; cache rempli : 39,2 | `go-bonjour` | 2 372,8 |
| bonjour | C++ | 4 | 42,3 | `cpp-bonjour` | 32,6 |

## Tri tout fait du langage

Temps du tri seul (mesuré par le programme), temps total du processus (lecture du fichier et démarrage compris), mémoire maximale.

| Éléments | Langage | Tri (ms, médiane ± écart) | Total (ms, médiane) | Mémoire max (Mo) | Passages |
|---:|---|---:|---:|---:|---:|
| 100 000 | Rust | 1,0 ± 0,4 | 5,6 | 2,5 | 11 |
| 100 000 | JavaScript (Int32Array) | 1,4 ± 0,0 | 30,3 | 52,2 | 11 |
| 100 000 | C++ | 1,5 ± 0,3 | 6,2 | 2,4 | 11 |
| 100 000 | Humalis | 2,6 ± 0,0 | 33,4 | 57,8 | 11 |
| 100 000 | Go | 4,8 ± 0,1 | 9,4 | 5,0 | 11 |
| 100 000 | Python | 8,2 ± 0,1 | 32,7 | 19,0 | 11 |
| 100 000 | JavaScript | 13,9 ± 0,1 | 44,9 | 56,8 | 11 |
| 1 000 000 | Rust | 9,5 ± 0,0 | 17,3 | 9,3 | 7 |
| 1 000 000 | C++ | 15,5 ± 0,7 | 32,0 | 13,2 | 7 |
| 1 000 000 | JavaScript (Int32Array) | 15,5 ± 0,1 | 64,8 | 59,4 | 7 |
| 1 000 000 | Humalis | 22,1 ± 2,2 | 88,4 | 121,7 | 7 |
| 1 000 000 | Go | 58,2 ± 2,1 | 68,0 | 12,5 | 7 |
| 1 000 000 | Python | 109,8 ± 1,8 | 258,6 | 62,2 | 7 |
| 1 000 000 | JavaScript | 166,7 ± 0,6 | 231,8 | 114,8 | 7 |
| 10 000 000 | Rust | 107,7 ± 0,1 | 149,3 | 78,0 | 5 |
| 10 000 000 | C++ | 167,0 ± 0,1 | 292,3 | 141,9 | 5 |
| 10 000 000 | JavaScript (Int32Array) | 167,2 ± 0,6 | 405,3 | 128,3 | 5 |
| 10 000 000 | Humalis | 215,6 ± 1,8 | 594,7 | 551,3 | 5 |
| 10 000 000 | Go | 652,9 ± 0,3 | 702,0 | 81,4 | 5 |
| 10 000 000 | Python | 1 501,9 ± 3,1 | 3 200,5 | 510,3 | 5 |
| 10 000 000 | JavaScript | 1 881,5 ± 14,0 | 2 245,5 | 522,7 | 5 |

## Même tri fusion écrit à la main

Temps du tri seul (mesuré par le programme), temps total du processus (lecture du fichier et démarrage compris), mémoire maximale.

| Éléments | Langage | Tri (ms, médiane ± écart) | Total (ms, médiane) | Mémoire max (Mo) | Passages |
|---:|---|---:|---:|---:|---:|
| 100 000 | C++ | 4,5 ± 0,0 | 9,1 | 3,2 | 11 |
| 100 000 | Rust | 4,5 ± 0,0 | 8,6 | 3,2 | 11 |
| 100 000 | Go | 4,9 ± 0,1 | 9,4 | 5,7 | 11 |
| 100 000 | JavaScript | 13,2 ± 0,1 | 43,6 | 58,4 | 11 |
| 100 000 | Humalis | 28,5 ± 0,5 | 59,5 | 61,5 | 11 |
| 100 000 | Python | 68,1 ± 0,3 | 92,4 | 20,4 | 11 |
| 1 000 000 | C++ | 54,5 ± 0,2 | 70,6 | 20,9 | 7 |
| 1 000 000 | Rust | 55,5 ± 0,5 | 63,8 | 17,0 | 7 |
| 1 000 000 | Go | 61,0 ± 5,5 | 71,0 | 16,7 | 7 |
| 1 000 000 | JavaScript | 147,3 ± 0,4 | 211,7 | 115,6 | 7 |
| 1 000 000 | Humalis | 238,5 ± 3,5 | 304,0 | 130,5 | 7 |
| 1 000 000 | Python | 900,9 ± 5,2 | 1 025,2 | 75,5 | 7 |
| 10 000 000 | C++ | 631,7 ± 0,3 | 756,5 | 218,2 | 5 |
| 10 000 000 | Rust | 637,8 ± 0,8 | 679,7 | 154,4 | 5 |
| 10 000 000 | Go | 700,2 ± 1,8 | 749,4 | 157,8 | 5 |
| 10 000 000 | JavaScript | 1 722,3 ± 1,7 | 2 107,3 | 551,0 | 5 |
| 10 000 000 | Humalis | 3 064,3 ± 28,9 | 3 443,4 | 701,9 | 5 |
| 10 000 000 | Python | 13 832,2 ± 91,3 | 15 373,5 | 625,9 | 3 |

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
| Rust | 26,2 ± 1,2 | 30,0 | 1,7 | 1.274224148 |
| Go | 34,2 ± 0,1 | 38,2 | 4,5 | 1.274224148 |
| C++ | 34,3 ± 0,7 | 37,7 | 1,5 | 1.274224148 |
| JavaScript | 49,0 ± 0,3 | 74,7 | 52,6 | 1.274224148 |
| Humalis | 59,5 ± 3,0 | 85,5 | 53,5 | 1.274224148 |
| Python | 3 180,2 ± 21,0 | 3 197,9 | 13,9 | 1.274224148 |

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

