# @humalis/calcul

Bibliothèque officielle de statistiques, bornes, interpolation et distances, écrite en Humalis pur.

## Installer

```sh
npm install @humalis/calcul
```

## Utilisation

```humalis
utiliser paquet "@humalis/calcul"
```

## Fonctions fournies

| Fonction | Rôle |
|---|---|
| `borner(valeur, min, max)` | Ramène un nombre dans l'intervalle `[min, max]` |
| `interpoler(depart, arrivee, facteur)` | Interpolation linéaire entre deux bornes |
| `proportion(valeur, depart, arrivee)` | Position relative d'une valeur dans un intervalle (`0` si bornes égales) |
| `pourcentage(partie, total)` | Pourcentage (`0` si `total` vaut `0`) |
| `arrondir_au_pas(valeur, pas)` | Arrondit au multiple de `pas` le plus proche |
| `resume_statistique(valeurs)` | Rend un type `statistique` complet (`compte`, `somme`, `moyenne`, `mediane`, `minimum`, `maximum`, `ecart_type`) |
| `distance_2d(x1, y1, x2, y2)` | Distance euclidienne dans le plan |
| `distance_3d(x1, y1, z1, x2, y2, z2)` | Distance euclidienne dans l'espace |
| `centile(valeurs, rang)` | Centile (`0` à `100`) par interpolation linéaire |
| `variance(valeurs)` | Variance d'une liste de nombres non vide |
| `etendue(valeurs)` | Écart entre le maximum et le minimum |

La médiane et l'écart type de toute la population sont déjà dans le langage : `mediane de notes`, `ecart type de notes`.

## Licence

[Licence Humalis](https://github.com/emch04/humalis/blob/main/LICENSE), la même que celle du langage. Documentation : [humalis.dev](https://humalis.dev).
