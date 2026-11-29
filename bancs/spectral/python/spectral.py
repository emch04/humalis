"""spectral-norm en Python. Usage : python3 spectral.py <n>"""
import math
import sys
import time


def coefficient(i, j):
    return 1 / ((i + j) * (i + j + 1) / 2 + i + 1)


def a_fois(u):
    n = len(u)
    v = [0.0] * n
    for i in range(n):
        somme = 0.0
        for j in range(n):
            somme += coefficient(i, j) * u[j]
        v[i] = somme
    return v


def transposee_fois(u):
    n = len(u)
    v = [0.0] * n
    for i in range(n):
        somme = 0.0
        for j in range(n):
            somme += coefficient(j, i) * u[j]
        v[i] = somme
    return v


def spectral(n):
    u = [1.0] * n
    v = [0.0] * n
    for _ in range(10):
        v = transposee_fois(a_fois(u))
        u = transposee_fois(a_fois(v))
    vbv = 0.0
    vv = 0.0
    for i in range(n):
        vbv += u[i] * v[i]
        vv += v[i] * v[i]
    return math.sqrt(vbv / vv)


n = int(sys.argv[1])
debut = time.perf_counter_ns()
r = spectral(n)
ms = (time.perf_counter_ns() - debut) / 1e6
print(f"resultat={r:.9f} calcul_ms={ms:.3f}")
