# Résultats des bancs

Mesurés le 2026-12-05 22:32 : Apple M4, 10 cœurs, 16.0 Go, macOS 27.3 (26C5056a).

| Outil | Version |
|---|---|
| Humalis | 4.0.0 (commit f5772075) |
| Node | v24.16.0 |
| Python | Python 3.14.4 |
| Rust | rustc 1.99.0 (b940084d7 2026-09-28) |
| Go | go version go1.27.4 darwin/arm64 |
| C++ | Apple clang version 21.0.0 (clang-2100.4.1.1) |
| rolldown | rolldown v1.2.4 |
| autocannon | autocannon v8.0.0 |
| oha | oha 1.16.0 |
| hyperfine | hyperfine 2.0.0 |

## Compilation, taille et lignes de code

| Banc | Langage | Lignes | Compilation (ms) | Produit | Taille (Ko) |
|---|---|---:|---:|---|---:|
| tri | Humalis | 55 | 302,7 (243,9 + 58,8 assemblage) | `.construit/humalis-tri.mjs` | 3,2 |
| tri | JavaScript | 46 | 0,0 | `tri/js/tri.mjs` | 2,0 |
| tri | Python | 60 | 0,0 | `tri/python/tri.py` | 2,0 |
| tri | Rust | 69 | 198,7 | `rust-tri` | 500,4 |
| tri | Go | 79 | 1 653,9 ; cache rempli : 39,3 | `go-tri` | 2 407,8 |
| tri | C++ | 56 | 464,1 | `cpp-tri` | 35,9 |
| tri | Humalis (C) | 75 | 1 308,9 | `.construit/c-tri/programme` | 257,2 |
| fib | Humalis | 6 | 284,8 (231,3 + 53,4 assemblage) | `.construit/humalis-fib.mjs` | 0,1 |
| fib | JavaScript | 9 | 0,0 | `fib/js/fib.mjs` | 0,3 |
| fib | Python | 11 | 0,0 | `fib/python/fib.py` | 0,3 |
| fib | Rust | 14 | 100,1 | `rust-fib` | 498,5 |
| fib | Go | 20 | 1 423,2 ; cache rempli : 37,8 | `go-fib` | 2 389,7 |
| fib | C++ | 12 | 337,0 | `cpp-fib` | 32,8 |
| fib | Humalis (C) | 7 | 1 180,0 | `.construit/c-fib/programme` | 241,1 |
| arbres | Humalis | 22 | 281,2 (227,5 + 53,8 assemblage) | `.construit/humalis-arbres.mjs` | 0,3 |
| arbres | JavaScript | 23 | 0,0 | `arbres/js/arbres.mjs` | 0,8 |
| arbres | Python | 27 | 0,0 | `arbres/python/arbres.py` | 0,8 |
| arbres | Rust | 40 | 109,5 | `rust-arbres` | 498,9 |
| arbres | Go | 43 | 1 421,3 ; cache rempli : 37,2 | `go-arbres` | 2 389,8 |
| arbres | C++ | 33 | 342,9 | `cpp-arbres` | 33,2 |
| arbres | Humalis (C) | 23 | 1 192,9 | `.construit/c-arbres/programme` | 257,2 |
| spectral | Humalis | 34 | 285,3 (229,7 + 55,6 assemblage) | `.construit/humalis-spectral.mjs` | 3,0 |
| spectral | JavaScript | 43 | 0,0 | `spectral/js/spectral.mjs` | 1,2 |
| spectral | Python | 40 | 0,0 | `spectral/python/spectral.py` | 1,0 |
| spectral | Rust | 49 | 125,9 | `rust-spectral` | 498,5 |
| spectral | Go | 59 | 1 420,2 ; cache rempli : 35,9 | `go-spectral` | 2 389,7 |
| spectral | C++ | 44 | 359,8 | `cpp-spectral` | 33,9 |
| spectral | Humalis (C) | 35 | 1 199,4 | `.construit/c-spectral/programme` | 257,2 |
| bonjour | Humalis | 4 | 278,7 (223,8 + 54,9 assemblage) | `.construit/humalis-bonjour.mjs` | 0,0 |
| bonjour | JavaScript | 1 | 0,0 | `bonjour/js/bonjour.mjs` | 0,0 |
| bonjour | Python | 1 | 0,0 | `bonjour/python/bonjour.py` | 0,0 |
| bonjour | Rust | 3 | 78,8 | `rust-bonjour` | 459,5 |
| bonjour | Go | 5 | 1 409,1 ; cache rempli : 36,8 | `go-bonjour` | 2 372,8 |
| bonjour | C++ | 4 | 41,2 | `cpp-bonjour` | 32,6 |
| bonjour | Humalis (C) | 2 | 1 172,0 | `.construit/c-bonjour/programme` | 241,0 |

## Tri tout fait du langage

Temps du tri seul (mesuré par le programme ; \* pour Humalis (C) : temps total moins celui du même programme qui lit sans trier), temps total du processus (lecture du fichier et démarrage compris), mémoire maximale.

| Éléments | Langage | Tri (ms, médiane ± écart) | Total (ms, médiane) | Mémoire max (Mo) | Passages |
|---:|---|---:|---:|---:|---:|
| 100 000 | Rust | 1,0 ± 0,2 | 5,4 | 2,5 | 11 |
| 100 000 | JavaScript (Int32Array) | 1,4 ± 0,0 | 30,1 | 51,9 | 11 |
| 100 000 | C++ | 1,6 ± 0,6 | 6,9 | 2,4 | 11 |
| 100 000 | Humalis | 2,6 ± 0,0 | 33,3 | 57,8 | 11 |
| 100 000 | Go | 4,8 ± 0,1 | 9,2 | 4,9 | 11 |
| 100 000 | Python | 8,2 ± 0,0 | 32,3 | 18,0 | 11 |
| 100 000 | Humalis (C) | 11,1 * ± 0,2 | 18,1 | 7,1 | 11 |
| 100 000 | JavaScript | 13,8 ± 0,1 | 43,6 | 56,6 | 11 |
| 1 000 000 | Rust | 9,5 ± 0,0 | 17,2 | 9,3 | 7 |
| 1 000 000 | C++ | 15,3 ± 0,0 | 31,0 | 13,2 | 7 |
| 1 000 000 | JavaScript (Int32Array) | 15,4 ± 0,1 | 63,8 | 59,1 | 7 |
| 1 000 000 | Humalis | 21,8 ± 1,3 | 87,2 | 121,8 | 7 |
| 1 000 000 | Go | 56,6 ± 0,0 | 65,7 | 12,4 | 7 |
| 1 000 000 | Python | 108,7 ± 0,6 | 246,0 | 61,2 | 7 |
| 1 000 000 | Humalis (C) | 137,7 * ± 0,4 | 171,9 | 57,2 | 7 |
| 1 000 000 | JavaScript | 164,5 ± 0,5 | 228,7 | 114,5 | 7 |
| 10 000 000 | Rust | 107,7 ± 0,1 | 149,0 | 78,0 | 5 |
| 10 000 000 | JavaScript (Int32Array) | 166,9 ± 0,1 | 404,0 | 128,0 | 5 |
| 10 000 000 | C++ | 166,9 ± 0,2 | 292,5 | 141,9 | 5 |
| 10 000 000 | Humalis | 212,5 ± 0,7 | 583,5 | 588,2 | 5 |
| 10 000 000 | Go | 652,4 ± 1,4 | 701,8 | 81,3 | 5 |
| 10 000 000 | Python | 1 501,7 ± 2,3 | 3 192,5 | 509,4 | 5 |
| 10 000 000 | Humalis (C) | 1 651,9 * ± 3,1 | 1 959,8 | 614,2 | 5 |
| 10 000 000 | JavaScript | 1 856,5 ± 7,4 | 2 226,2 | 522,4 | 5 |

## Même tri fusion écrit à la main

Temps du tri seul (mesuré par le programme ; \* pour Humalis (C) : temps total moins celui du même programme qui lit sans trier), temps total du processus (lecture du fichier et démarrage compris), mémoire maximale.

| Éléments | Langage | Tri (ms, médiane ± écart) | Total (ms, médiane) | Mémoire max (Mo) | Passages |
|---:|---|---:|---:|---:|---:|
| 100 000 | C++ | 4,5 ± 0,0 | 9,2 | 3,2 | 11 |
| 100 000 | Rust | 4,5 ± 0,0 | 8,7 | 3,2 | 11 |
| 100 000 | Go | 5,0 ± 0,0 | 9,4 | 5,7 | 11 |
| 100 000 | JavaScript | 13,3 ± 0,0 | 44,0 | 58,2 | 11 |
| 100 000 | Humalis | 22,6 ± 0,8 | 53,5 | 61,4 | 11 |
| 100 000 | Humalis (C) | 25,1 * ± 0,3 | 31,8 | 7,1 | 11 |
| 100 000 | Python | 68,4 ± 0,9 | 92,7 | 19,4 | 11 |
| 1 000 000 | C++ | 54,5 ± 0,1 | 70,4 | 20,9 | 7 |
| 1 000 000 | Rust | 55,2 ± 0,0 | 63,1 | 17,0 | 7 |
| 1 000 000 | Go | 59,7 ± 0,2 | 68,7 | 20,1 | 7 |
| 1 000 000 | JavaScript | 147,1 ± 0,3 | 210,5 | 115,6 | 7 |
| 1 000 000 | Humalis | 190,8 ± 4,6 | 254,3 | 130,2 | 7 |
| 1 000 000 | Humalis (C) | 293,8 * ± 0,5 | 327,9 | 57,2 | 7 |
| 1 000 000 | Python | 898,7 ± 3,9 | 1 024,7 | 74,5 | 7 |
| 10 000 000 | C++ | 631,5 ± 1,3 | 756,3 | 218,2 | 5 |
| 10 000 000 | Rust | 637,6 ± 0,3 | 679,8 | 154,3 | 5 |
| 10 000 000 | Go | 698,6 ± 0,7 | 748,4 | 157,7 | 5 |
| 10 000 000 | JavaScript | 1 719,5 ± 1,7 | 2 091,9 | 513,9 | 5 |
| 10 000 000 | Humalis | 2 507,1 ± 37,4 | 2 877,6 | 701,4 | 5 |
| 10 000 000 | Humalis (C) | 3 468,3 * ± 20,3 | 3 775,9 | 614,2 | 5 |
| 10 000 000 | Python | 13 773,8 ± 10,9 | 15 320,3 | 625,0 | 3 |

## Fibonacci récursif (35)

| Langage | Calcul (ms, médiane ± écart) | Total (ms) | Mémoire max (Mo) |
|---|---:|---:|---:|
| C++ | 15,2 ± 1,6 | 18,6 | 1,4 |
| Rust | 15,6 ± 1,6 | 19,2 | 1,6 |
| Go | 21,7 ± 0,7 | 25,8 | 4,1 |
| Humalis (C) | 23,4 * ± 1,9 | 26,8 | 1,6 |
| Humalis | 56,3 ± 3,6 | 82,7 | 50,1 |
| JavaScript | 56,8 ± 4,2 | 81,3 | 49,0 |
| Python | 556,6 ± 10,1 | 573,6 | 12,5 |

## binary-trees (16)

| Langage | Calcul (ms, médiane ± écart) | Total (ms) | Mémoire max (Mo) | Résultat |
|---|---:|---:|---:|---|
| Humalis (C) | 74,7 * ± 0,5 | 78,1 | 9,6 | 14723759 |
| Humalis | 76,7 ± 0,6 | 105,1 | 90,2 | 14723759 |
| JavaScript | 76,8 ± 0,1 | 104,0 | 89,1 | 14723759 |
| Go | 121,0 ± 0,5 | 126,1 | 15,9 | 14723759 |
| Rust | 238,9 ± 3,3 | 243,7 | 5,7 | 14723759 |
| C++ | 253,1 ± 4,6 | 257,6 | 5,5 | 14723759 |
| Python | 1 573,6 ± 28,7 | 1 590,9 | 60,7 | 14723759 |

## spectral-norm (1000)

| Langage | Calcul (ms, médiane ± écart) | Total (ms) | Mémoire max (Mo) | Résultat |
|---|---:|---:|---:|---|
| Humalis (C) | 24,1 * ± 1,7 | 27,5 | 1,7 | 1.274224148 |
| Rust | 26,3 ± 0,9 | 30,1 | 1,7 | 1.274224148 |
| Go | 34,2 ± 0,0 | 38,5 | 4,5 | 1.274224148 |
| C++ | 34,4 ± 0,3 | 37,9 | 1,5 | 1.274224148 |
| JavaScript | 50,7 ± 4,5 | 79,7 | 52,5 | 1.274224148 |
| Humalis | 59,5 ± 2,7 | 86,0 | 53,6 | 1.274224148 |
| Python | 3 186,8 ± 17,1 | 3 203,9 | 12,9 | 1.274224148 |

\* Humalis (C) écrit seulement son résultat : son calcul est estimé par son temps total moins le démarrage d'un programme C vide produit par Humalis, mesuré de la même façon.

## Démarrage (« Bonjour »)

| Langage | Total (ms, médiane ± écart) | Min | Max | hyperfine (ms, médiane ± écart) | Mémoire max (Mo) |
|---|---:|---:|---:|---:|---:|
| Humalis (C) | 2,0 ± 0,1 | 1,7 | 2,2 | 1,3 ± 0,0 | 1,5 |
| C++ | 2,1 ± 0,6 | 1,7 | 3,9 | 1,1 ± 0,0 | 1,4 |
| Rust | 2,2 ± 0,9 | 1,9 | 5,6 | 1,3 ± 0,1 | 1,6 |
| Go | 2,4 ± 0,1 | 2,2 | 2,9 | 1,7 ± 0,0 | 4,0 |
| Python | 13,9 ± 0,2 | 13,5 | 14,2 | 12,9 ± 0,2 | 12,3 |
| JavaScript | 23,4 ± 0,6 | 22,8 | 24,9 | 22,0 ± 1,0 | 45,6 |
| Humalis | 24,6 ± 0,7 | 23,5 | 26,0 | 23,1 ± 0,8 | 46,6 |

## Serveur HTTP (GET /api/messages, 50 connexions, oha)

À armes égales : « Express 5 + sécurité saas-kit » a la même pile de sécurité que le serveur Humalis ; « × 4 » : 4 exemplaires (module cluster) et 100 connexions, Go emploie déjà tous les cœurs. La mémoire compte tous les exemplaires.

| Serveur | Requêtes/s | Latence moyenne (ms) | p99 (ms) | Réponses non 2xx | Démarrage (ms) | Mémoire au repos (Mo) | Après la charge (Mo) |
|---|---:|---:|---:|---:|---:|---:|---:|
| JavaScript (node:http) × 4 | 189 083 | 0,53 | 1,58 | 0 | 73,7 | 298,8 | 412,5 |
| Go (net/http) | 181 574 | 0,27 | 2,06 | 0 | 113,7 | 8,7 | 20,9 |
| Go (net/http), 100 connexions | 180 517 | 0,55 | 3,39 | 0 | 13,3 | 8,8 | 22,6 |
| JavaScript (Express 5 seul) × 4 | 162 236 | 0,61 | 1,86 | 0 | 89,0 | 305,9 | 419,5 |
| JavaScript (node:http) | 131 298 | 0,38 | 0,75 | 0 | 36,1 | 62,4 | 106,6 |
| JavaScript (Express 5 + sécurité saas-kit) × 4 | 114 192 | 0,87 | 2,42 | 0 | 154,3 | 360,2 | 672,2 |
| Humalis (mémoire, limite de débit levée) × 4 | 92 713 | 1,08 | 3,27 | 0 | 178,5 | 419,2 | 1 140,8 |
| JavaScript (Express 5 seul) | 81 471 | 0,61 | 1,20 | 0 | 64,1 | 64,4 | 106,9 |
| Humalis (mémoire, limites par défaut) | 46 629 | 1,07 | 2,09 | 466 375 | 124,3 | 93,7 | 130,5 |
| JavaScript (Express 5 + sécurité saas-kit) | 45 521 | 1,10 | 2,13 | 0 | 102,8 | 77,5 | 157,0 |
| Humalis (mémoire, limite de débit levée) | 40 312 | 1,24 | 2,38 | 0 | 126,8 | 93,5 | 284,7 |
| Python (http.server) | 32 994 | 1,50 | 5,16 | 0 | 38,8 | 21,5 | 29,4 |
| Humalis (SQLite, limite de débit levée) | 27 375 | 1,83 | 3,55 | 0 | 142,9 | 95,3 | 280,6 |

