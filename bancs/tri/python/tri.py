"""Le banc de tri en Python. Usage : python3 tri.py <standard|fusion> <fichier.bin>"""
import sys
import time
from array import array


def tri_fusion(nombres):
    n = len(nombres)
    source = list(nombres)
    but = [0] * n
    largeur = 1
    while largeur < n:
        # Passe 1 : source → but.
        debut = 0
        while debut < n:
            milieu = min(debut + largeur, n)
            fin = min(debut + 2 * largeur, n)
            i, j = debut, milieu
            for k in range(debut, fin):
                if j >= fin or (i < milieu and source[i] <= source[j]):
                    but[k] = source[i]
                    i += 1
                else:
                    but[k] = source[j]
                    j += 1
            debut = fin
        largeur *= 2
        if largeur >= n:
            return but
        # Passe 2 : but → source.
        debut = 0
        while debut < n:
            milieu = min(debut + largeur, n)
            fin = min(debut + 2 * largeur, n)
            i, j = debut, milieu
            for k in range(debut, fin):
                if j >= fin or (i < milieu and but[i] <= but[j]):
                    source[k] = but[i]
                    i += 1
                else:
                    source[k] = but[j]
                    j += 1
            debut = fin
        largeur *= 2
    return source


def main():
    sorte, fichier = sys.argv[1], sys.argv[2]
    entiers = array("i")
    with open(fichier, "rb") as f:
        entiers.frombytes(f.read())
    nombres = entiers.tolist()
    debut = time.perf_counter_ns()
    if sorte == "fusion":
        triee = tri_fusion(nombres)
    else:
        nombres.sort()
        triee = nombres
    ms = (time.perf_counter_ns() - debut) / 1e6
    somme = 0
    for i, v in enumerate(triee):
        if i > 0 and triee[i - 1] > v:
            raise SystemExit(f"pas trié à la position {i}")
        somme = (somme * 31 + v) % 1000000007
    print(f"n={len(triee)} somme={somme} tri_ms={ms:.3f}")


main()
