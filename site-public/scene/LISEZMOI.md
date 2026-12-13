# Les scènes du site

Le relief, la neige, le trajet de la caméra et les brumes sont calculés pour ce site.

Les sapins, les rochers, les herbes, le sol, la falaise et le ciel partent de modèles et de photographies de
[Poly Haven](https://polyhaven.com), sous licence [CC0](https://polyhaven.com/license) (domaine public), allégés et enneigés :

| Fichier | Modèle d'origine |
| --- | --- |
| `pres-a.glb`, `loin-a.glb`, `loin-b.glb` | Fir Sapling Medium |
| `loin-c.glb` | Fir Tree 01 |
| `pierre-1.glb`, `pierre-2.glb` | Rock Moss Set 01 |
| `herbe.glb` | Grass Medium 01 |
| `sol.jpg`, `sol-relief.jpg` | Forrest Ground 01 |
| `falaise.jpg`, `falaise-relief.jpg` | Rock Face 03 |
| `ciel.hdr`, l'image de `ciel.js` | Kloppenheim 06 (Pure Sky) |

`vallee-mer.webp` et `vallee-jour.webp` sont des images de la scène elle-même : la première s'affiche pendant que la
scène se charge, la seconde la remplace sur téléphone et pour qui préfère moins d'animations.

## Le village (« Exemples »)

Les chalets, le pont et les lanternes sont modelés pour ce site, avec les matières Wood Trunk Wall, Weathered Planks et Rock
Face 03 ; le ciel vient de Qwantani Dusk 2 (Pure Sky). Poly Haven, CC0.

## La route (« Bancs d'essai »)

La route et les traînées sont calculées pour ce site, avec la matière Asphalt Snow ; les étoiles viennent de Rogland Clear
Night. Poly Haven, CC0. Les vitesses des traînées sont celles du banc spectral-norm : quand la série change, changer `COUREURS`
dans `trainees.js`.

## La Terre (« Pourquoi »)

`terre-jour.webp` et `terre-nuit.webp` sont tirés de trois images de la NASA, dans le domaine public : Blue Marble (terres,
océans et glaces), Blue Marble avec nuages, et les lumières des villes du programme DMSP (1994-1995).

## Les images fixes

`chalet.webp` (« Installer ») et les six `carte-*.webp` (« Exemples ») sont des photos de la scène du village, prises sous
d'autres angles. `perdu.webp` est une photo de la scène de la page introuvable.

## La plaine (page introuvable)

La neige, les pas, le ciel et la brume sont calculés par `neige.js`, sans aucune image. Le panneau est modelé pour ce site avec
la matière Weathered Planks. Poly Haven, CC0.
