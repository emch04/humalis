# @humalis/calcul

Bibliothèque officielle de statistiques, bornes, interpolation et distances, écrite en Humalis pur.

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

La version est écrite deux fois, dans `paquet.humalis` et dans `package.json` : changez les deux ensemble.

La médiane et l'écart type de toute la population sont déjà dans le langage : `mediane de notes`, `ecart type de notes`.

## En essai

Ces fonctions marchent et sont vérifiées, mais elles ne viennent pas encore d'au moins deux vrais projets (la règle des bibliothèques officielles). Elles peuvent changer avant de devenir établies.

| Fonction | Rôle |
|---|---|
| `centile(valeurs, rang)` | Centile (`0` à `100`) par interpolation linéaire |
| `variance(valeurs)` | Variance d'une liste de nombres non vide |
| `etendue(valeurs)` | Écart entre le maximum et le minimum |
