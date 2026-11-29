"""binary-trees en Python. Usage : python3 arbres.py <n>"""
import sys
import time


def arbre(profondeur):
    if profondeur == 0:
        return {"gauche": None, "droite": None}
    return {"gauche": arbre(profondeur - 1), "droite": arbre(profondeur - 1)}


def compter(noeud):
    if noeud["gauche"] is None:
        return 1
    return 1 + compter(noeud["gauche"]) + compter(noeud["droite"])


def arbres(n):
    longue = arbre(n)
    total = 0
    d = 4
    while d <= n:
        iterations = 1
        for _ in range(n - d + 4):
            iterations *= 2
        for _ in range(iterations):
            total += compter(arbre(d))
        d += 2
    return total + compter(longue)


n = int(sys.argv[1])
debut = time.perf_counter_ns()
r = arbres(n)
ms = (time.perf_counter_ns() - debut) / 1e6
print(f"resultat={r} calcul_ms={ms:.3f}")
