# Les bancs écrits en Humalis

Un seul fichier par banc : le calcul (les mêmes fonctions que `../fib`, `../arbres`, `../spectral` et `../tri` dans
les autres langages), avec un bloc `programme :` qui lit ses arguments. `tri.humalis` lit le fichier binaire
d'entiers du banc avec « lire les octets du fichier » et « entier de », puis trie de deux façons (le tri du langage
et le tri fusion écrit à la main). Chaque fichier est compilé deux fois : en code machine (`--cible programme --natif`, la ligne
« Humalis (C) ») et pour Node (`--cible programme`, la ligne « Humalis »).

```sh
node dist/cli.js compile bancs/humalis/fib.humalis --cible programme --natif --sortie /tmp/fib-c
/tmp/fib-c/programme 35
node dist/cli.js compile bancs/humalis/fib.humalis --cible programme --sortie /tmp/fib-node
node /tmp/fib-node/programme.mjs 35
```

## Les mesures

La série complète du 5 décembre 2026 (MacBook Air M4, machine au repos), face aux autres langages, est dans
[`../RAPPORT.md`](../RAPPORT.md) : spectral-norm 24,1 ms, binary-trees 74,7 ms, Fibonacci 23,4 ms, démarrage 2,0 ms.
Le tableau ci-dessous est plus ancien : il mesure le temps total du processus, avant et après le 1er décembre.

Mac mini M4, macOS 27.3, `cc -O2` (Apple clang 21), Node 24.16, rustc et clang++ `-O2`. Le temps de tout le
processus (démarrage compris), en millisecondes, médiane de 7 lancements. Chaque programme donne le même résultat
que Humalis en JavaScript.

| banc | Humalis C, avant | Humalis C, après | Humalis JS | C++ | Rust | Go |
|---|---|---|---|---|---|---|
| fib(35) | 666 | **28** | 86 | 18 | 18 | 24 |
| arbres 16 | 1 704 | **252** | 134 | 286 | 252 | 133 |
| spectral 1000 | 1 804 | **60** | 87 | 39 | 29 | 37 |
| démarrage (« Bonjour ») | 1,3 | 1,6 | | | | |

« Avant » : le 1er décembre au matin, quand toutes les valeurs passaient par le type générique. Go n'est pas installé
sur cette machine : sa colonne reprend la mesure de `../RAPPORT.md` (hyperfine, la même machine). Le démarrage est
mesuré avec un lanceur Node (environ 1 ms de plus qu'hyperfine) ; il ne change pas.

## Ce qui a changé

- **Les types connus deviennent des types C.** Une variable, un paramètre ou un retour de type `nombre` ou
  `booleen` (écrit, ou déduit des appels comme le fait la RI) devient un `double` ou un `bool`. `fib` s'écrit
  `static double fib(double n)`, sans valeur générique, sans vérification de sorte et sans cadre.
- **Les mêmes nombres que JavaScript.** Un `nombre entier` reste un `double` vérifié sans virgule (à l'entrée et au
  `rendre`, avec le message de la fonction) : au-delà de 2^53, les résultats sont ceux de Node.
- **Sans cadre quand c'est possible.** Une fonction sans case de pile, sans `essayer` et sans valeur intermédiaire
  dans une boucle n'ouvre pas de cadre ; `h_ligne` n'est posée que devant ce qui peut échouer, et rendue à la sortie.
- **Les lectures ne gardent rien.** `element i de l` et `f.champ` sont lus sans compter de référence ; un paramètre que
  la fonction ne change pas est lu tel quel, sans copie.
- **Les fiches tiennent en un bloc.** Les clés et les valeurs d'une fiche sont dans le même bloc que la fiche ; les
  blocs rendus sont repris par les fiches suivantes (sauf sous AddressSanitizer, qui doit voir chaque accès) ; les
  clés d'une fiche écrite sont trouvées une fois, au premier passage.
- **Un seul fil quand il n'y a pas de tâche.** Sans `lancer tache`, les variables de l'exécution sont de simples
  globales.

- **Les fiches à forme fixe.** Une fiche écrite dont chaque champ garde toujours la même sorte (une fiche de même forme
  ou rien, un nombre, un booléen) devient une structure C : `fiche avec gauche … et droite …` est un
  `struct HF_1 { HObjet tete; HF_1 *gauche, *droite; }`, prise dans la réserve des petits blocs, lue par un pointeur et
  libérée sans récursion. L'analyse est en liste blanche : une valeur de forme ne peut qu'être lue par `.champ`, testée
  par `est rien`, rendue, passée à une fonction qui attend sa forme, ou gardée dans une variable ; tout autre usage
  garde la fiche générique. Là où une valeur générique est attendue (afficher, une liste, JSON), elle est convertie,
  avec les mêmes clés dans le même ordre.

`arbres` 16 en C, depuis les fiches à forme fixe : 75 ms, contre 263 ms avant (hyperfine, MacBook Air M4, la même
machine pour les deux mesures).
