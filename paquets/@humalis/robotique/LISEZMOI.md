# @humalis/robotique

**En essai :** toute cette bibliothèque ne vient encore que d'un seul projet (le robot de l'embarqué). Elle peut changer avant de devenir établie, notamment pour employer les unités du langage.

Bibliothèque officielle de robotique et de contrôle, écrite en Humalis pur.
Vérifiée en programme (Node) et en C, avec les mêmes résultats. Pas encore sur une carte embarquée : la carte refuse aujourd'hui les fiches dans ses tâches.

## Utilisation

```humalis
utiliser paquet "@humalis/robotique"
```

## Types et fonctions fournis

| Élément | Rôle |
|---|---|
| `creer_pid(kp, ki, kd, min, max)` | Crée un `regulateur_pid` avec méthodes `.calculer(consigne, mesure, dt)` (anti-emballement) et `.reinitialiser()` |
| `filtre_passe_bas(precedent, mesure, alpha)` | Filtre exponentiel de capteur (`alpha` entre `0` et `1`) |
| `moyenne_fenetre(valeurs, taille)` | Moyenne glissante sur les `taille` dernières mesures |
| `zone_morte(valeur, seuil)` | Met à `0` les petites valeurs sous `seuil` |
| `rampe(actuelle, cible, variation_max)` | Limite l'accélération par pas |
| `degres_en_radians(degres)` / `radians_en_degres(radians)` | Conversions d'angles |
| `normaliser_angle(angle)` | Ramène un angle (radians) dans `]-pi, pi]` |
| `vitesses_differentielles(v, w, entraxe)` | Calcule les vitesses `gauche` et `droite` d'un robot différentiel (`vitesses_roues`) |
| `avancer_odometrie(pose, vg, vd, entraxe, dt)` | Met à jour une `pose_2d` (`x`, `y`, `angle`) par intégration au point milieu |
| `vitesse_securisee(v, dist, arret, ralentir)` | Ralentit puis arrête la marche avant à l'approche d'un obstacle (marche arrière libre) |

La version est écrite deux fois, dans `paquet.humalis` et dans `package.json` : changez les deux ensemble.
