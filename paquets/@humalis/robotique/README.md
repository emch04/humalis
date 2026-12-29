# @humalis/robotique 2.0.0

Bibliothèque officielle de robotique et de contrôle, écrite en Humalis. Le régulateur, la cinématique et l’odométrie sont utilisés dans l’exemple de la [base mobile](https://github.com/emch04/humalis/blob/main/exemples/robotique/base-mobile.humalis), sur la carte simulée.

## Installer

```sh
npm install @humalis/robotique
```

## Utilisation

```humalis
utiliser paquet "@humalis/robotique" version "2.0"
```

## Types et fonctions

| Élément | Dimensions et comportement |
|---|---|
| `pose_2d` | `x` et `y` en mètres, `angle` en radians. |
| `vitesses_roues` | `gauche` et `droite` en mètres par seconde. |
| `vitesses_differentielles(v, w, entraxe)` | Vitesse linéaire en m/s, vitesse angulaire en rad/s, entraxe positif en mètres. Rend les deux vitesses de roue. |
| `avancer_odometrie(pose, vg, vd, entraxe, dt)` | Vitesses en m/s, entraxe positif en mètres, pas positif en secondes. Rend la pose intégrée au point milieu. |
| `normaliser_angle(angle)` | Reçoit un angle et le ramène dans l’intervalle ]−π, π] en radians. |
| `vitesse_securisee(v, obstacle, arret, ralentissement)` | Vitesse en m/s, distances en mètres. Freine progressivement la marche avant entre les deux seuils et laisse la marche arrière libre. |
| `rampe(actuelle, cible, variation_max)` | Reçoit et rend des pourcentages. La variation maximale est un écart en points de pourcentage par appel. |
| `creer_pid(kp, ki, kd, min, max)` | Crée un `regulateur_pid` à sortie bornée. `kp` est sans unité, `ki` en hertz et `kd` en secondes, pour une entrée et une sortie exprimées en rapports. |
| `pid.calculer(consigne, mesure, dt)` | Calcule une sortie avec anti-emballement de l’intégrale. Consigne et mesure sont des rapports à une même référence et `dt` est une durée positive. |
| `pid.reinitialiser()` | Efface l’intégrale et l’historique de l’erreur. |
| `filtre_passe_bas(precedent, mesure, alpha)` | Filtre exponentiel sur deux nombres normalisés sur la même échelle, avec `alpha` entre 0 et 1. |
| `moyenne_fenetre(valeurs, taille)` | Moyenne des dernières valeurs normalisées. `taille` compte les mesures. |
| `zone_morte(valeur, seuil)` | Ramène à zéro un rapport dont la valeur absolue est inférieure au seuil sur la même échelle. |

## Passer à la version 2

Écrivez les unités dans la cinématique, l’odométrie, le freinage et les durées. Les mesures d’une même dimension peuvent employer des unités différentes, par exemple `500 millisecondes` pour un pas de `0,5 secondes`. Les fonctions `degres_en_radians` et `radians_en_degres` ont été retirées. Pour afficher une conversion d’angle, utilisez `afficher "{180 degres en radians}"`. Dans un calcul, Humalis convertit déjà les angles en radians.

Les types génériques de Humalis acceptent des sortes arbitraires. Ils ne permettent pas de contraindre une sorte à une grandeur numérique et d’en conserver la dimension pendant un calcul. Pour employer le PID avec une vitesse, une tension ou une autre grandeur, divisez la consigne et la mesure par la même référence non nulle, de même dimension.

```humalis
programme :
    variable controle = creer_pid(1,2, 1,5 hertz, 5 millisecondes, -1, 1)
    variable reference = 0,8 metre par seconde
    variable consigne = 0,3 metre par seconde
    variable mesure = 0,22 metre par seconde
    variable sortie = controle.calculer(consigne / reference, mesure / reference, 10 millisecondes)
    variable commande = rampe(0 %, sortie * 100 %, 5 %)
    afficher commande
```

Sur carte, une fiche de pose ou de PID vit dans la mémoire d’un tour. Pour garder la pose ou l’état du PID entre deux tours, rangez les champs nécessaires dans des variables scalaires de la carte, comme dans la base mobile.

## Licence

[Licence Humalis](https://github.com/emch04/humalis/blob/main/LICENSE), la même que celle du langage. Documentation : [humalis.dev](https://humalis.dev).
