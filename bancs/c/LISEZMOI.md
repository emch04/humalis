# Les bancs de calcul, compilés par la cible C de Humalis

Les mêmes fonctions que `../fib`, `../arbres` et `../spectral`, avec un bloc `programme :` qui lit `n` dans les
arguments : la cible C les compile en code machine (`humalis compile … --cible c`), comme Rust, Go et C++.
Le tri n'y est pas : il lit un fichier binaire d'entiers, ce qu'un programme Humalis ne fait pas.
