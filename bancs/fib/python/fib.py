"""Fibonacci récursif en Python. Usage : python3 fib.py <n>"""
import sys
import time


def fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)


n = int(sys.argv[1])
debut = time.perf_counter_ns()
r = fib(n)
ms = (time.perf_counter_ns() - debut) / 1e6
print(f"fib={r} calcul_ms={ms:.3f}")
