# Exemple de la Zone 7 : Calcul symbolique exact (« Étude de fonction et mécanique »)

Ce dossier regroupe les exemples de calcul symbolique exact avec **SymEngine 0.15.0** (`boostmp`, licence MIT, zéro dépendance LGPL) et la couche C++ MIT d'intégration, factorisation et limites :

## Exemples courts (Y2, Y5)

- `derivees.humalis` : dérivées d'ordre 1 et 2, gradient, développement, substitution simultanée, évaluation numérique et équivalence algébrique exacte.
- `analyse.humalis` : primitives exactes, intégrales définies, séries de Taylor et limites (finies, à droite/gauche, ±infini).

## Projet complet : « Étude de fonction et mécanique » (Y7)

1. `etude-fonction.humalis` (**Web, Bureau, Apple, Android, Windows**) : page interactive qui lit une formule saisie par l'utilisateur (`x^3 - 3*x + 1`), calcule en Web Worker la dérivée première et seconde, la factorisation, les points critiques exacts (`resoudre equation`), l'intégrale définie de `0` à `2`, le développement de Taylor à l'ordre 5, les limites en ±infini, l'écriture LaTeX, et trace la courbe et sa tangente dans un graphique Humalis via `en fonction de x de`.
2. `mecanique.humalis` (**Programme Node et C natif, pont Z7 → Z2**) : part de l'énergie potentielle exacte `V(x) = (1/2) x^2 + (1/4) x^4`, dérive symboliquement la force `F(x) = -dV/dx`, calcule ses équilibres et le travail exact de `0` à `1`, convertit `F(x)` et `V(x)` en fonctions numériques (`en fonction de x de`) et intègre la trajectoire par `resoudre equation differentielle` (Zone 2) en vérifiant la conservation de l'énergie mécanique.

## Lancer les exemples

```bash
cd exemples/symbolique

# Programmes (Node WebAssembly ou C natif)
humalis lancer derivees.humalis
humalis lancer analyse.humalis
humalis lancer mecanique.humalis
humalis compile mecanique.humalis --cible programme --natif

# Page web interactive (SymEngine WASM dans un Web Worker)
humalis compile etude-fonction.humalis --cible web
```
