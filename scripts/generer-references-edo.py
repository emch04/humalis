"""Recalcule tests/donnees/edo-grands-problemes.json avec SciPy 1.18 et NumPy 2.5.

Lancer ce script avec le Python du venv SciPy depuis n'importe quel dossier.
Les tolérances des références sont plus serrées que celles des solveurs Humalis.
"""
import json
from pathlib import Path

import numpy as np
import scipy
from scipy.integrate import solve_ivp
from scipy.sparse import lil_matrix

RTOL = 1e-12
ATOL = 1e-14


def reference(nom, f, y0, fin, pas, methode, *, sparsity=None, exacte=None):
    temps = np.minimum(np.arange(int(fin / pas) + 1) * pas, fin)
    if temps[-1] < fin:
        temps = np.append(temps, fin)
    options = {} if sparsity is None else {"jac_sparsity": sparsity}
    resultat = solve_ivp(
        f, (0, fin), y0, method=methode, rtol=RTOL, atol=ATOL,
        dense_output=True, **options,
    )
    if not resultat.success:
        raise RuntimeError(f"{nom} : {resultat.message}")
    etats = resultat.sol(temps).T
    donnees = {
        "methode": methode,
        "pasSortie": pas,
        "pasSciPy": len(resultat.t) - 1,
        "points": [{"t": float(t), "y": y.tolist()} for t, y in zip(temps, etats)],
    }
    if exacte is not None:
        donnees["exacte"] = [exacte(t).tolist() for t in temps]
        np.testing.assert_allclose(etats, donnees["exacte"], rtol=2e-11, atol=2e-13)
    return donnees


def robertson(t, y):
    a, b, c = y
    ba = 0.04 * a - 1e4 * b * c
    bc = 3e7 * b * b
    return [-ba, ba - bc, bc]


def van_der_pol(t, y):
    x, v = y
    return [v, 1000 * (1 - x * x) * v - x]


def lorenz(t, y):
    x, v, z = y
    return [10 * (v - x), x * (28 - z) - v, x * v - (8 / 3) * z]


def brusselator(n):
    # n inconnues = n / 2 points intérieurs, état entrelacé (u, v).
    # Bords de Dirichlet u=1, v=3 sur [0,1], A=1, B=3.
    m = n // 2
    x = np.arange(1, m + 1) / (m + 1)
    y0 = np.column_stack((
        1 + 0.2 * np.sin(np.pi * x) + 0.05 * (-1.0) ** np.arange(m),
        3 + 0.1 * np.sin(2 * np.pi * x),
    )).ravel()
    diffusion = np.array([0.02, 0.01]) * (m + 1) ** 2

    def f(t, y):
        uv = y.reshape(m, 2)
        u, v = uv.T
        bords = np.vstack(([1, 3], uv, [1, 3]))
        reaction = u * u * v
        return (np.column_stack((1 - 4 * u + reaction, 3 * u - reaction))
                + diffusion * (bords[:-2] - 2 * uv + bords[2:])).ravel()

    structure = lil_matrix((n, n), dtype=bool)
    for i in range(n):
        for j in (i, i ^ 1, i - 2, i + 2):
            if 0 <= j < n:
                structure[i, j] = True
    return reference(f"brusselator-{n}", f, y0, 2, 0.5, "Radau",
                     sparsity=structure.tocsr())


def oscillateurs(t, y):
    x, v = y.reshape(-1, 2).T
    laplacien = np.roll(x, 1) - 2 * x + np.roll(x, -1)
    return np.column_stack((v, -x + 0.4 * laplacien)).ravel()


def lineaire(t, y):
    return [-2 * y[0], -0.5 * y[1]]


def exacte(t):
    return np.array([np.exp(-2 * t), 2 * np.exp(-0.5 * t)])


def main():
    y_oscillateurs = np.zeros(200)
    y_oscillateurs[0], y_oscillateurs[101] = 1, 0.5
    cas = {
        "robertson": reference("robertson", robertson, [1, 0, 0], 1e5, 25000, "Radau"),
        "van-der-pol": reference("van-der-pol", van_der_pol, [2, 0], 3000, 25, "Radau"),
        "lorenz": reference("lorenz", lorenz, [1, 1, 1], 4, 0.25, "RK45"),
        "brusselator-100": brusselator(100),
        "brusselator-500": brusselator(500),
        "oscillateurs-200": reference(
            "oscillateurs-200", oscillateurs, y_oscillateurs, 20, 2, "RK45",
        ),
        "lineaire": reference("lineaire", lineaire, [1, 2], 3.25, 0.5, "RK45",
                              exacte=exacte),
    }
    donnees = {"scipy": scipy.__version__, "numpy": np.__version__, "rtol": RTOL,
               "atol": ATOL, "cas": cas}
    chemin = Path(__file__).resolve().parents[1] / "tests/donnees/edo-grands-problemes.json"
    with chemin.open("w", encoding="utf-8") as sortie:
        json.dump(donnees, sortie, indent=2, allow_nan=False)
        sortie.write("\n")


if __name__ == "__main__":
    main()
