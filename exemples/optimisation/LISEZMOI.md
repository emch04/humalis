# Exemple de la Zone 6 : Optimisation mathématique (« La Boulangerie-Livraison »)

Ce dossier regroupe les exemples complets d'optimisation mathématique avec **HiGHS** (licence MIT) et **Google OR-Tools** (licence Apache 2.0) :

## Exemples courts (O1, O3, O4)

- `production.humalis` : optimisation linéaire et en nombres entiers (HiGHS).
- `tournees.humalis` : tournées de véhicules avec capacités et fenêtres horaires (OR-Tools Routing).
- `atelier.humalis` : ordonnancement d'atelier avec précédences (OR-Tools CP-SAT).

## Projet complet : « La Boulangerie-Livraison »

1. `catalogue.csv` + `boulangerie-production.humalis` (**HiGHS**) : lit le catalogue CSV (farine, beurre, temps de four, marge) et maximise la marge du matin.
2. `boulangerie-tournees.humalis` (**OR-Tools Routing**) : répartit 12 clients (colis et fenêtres horaires) sur 3 camionnettes de capacités différentes (`40`, `35`, `30`).
3. `boulangerie-atelier.humalis` (**OR-Tools CP-SAT**) : ordonnance pétrissage → cuisson → emballage avec pause d'indisponibilité.
4. `boulangerie.humalis` (**Web + Serveur**) :
   - page web `planification` : ajuste les stocks et résout avec HiGHS en direct dans un Web Worker (sans figer l'interface) ;
   - serveur `boulangerie` : calcule les tournées OR-Tools côté serveur dans un fil séparé, avec droits de route (`gerant` calcule, `livreur` consulte).

## Lancer les exemples

```bash
# Programmes CLI (Node ou C natif)
cd exemples/optimisation
humalis lancer boulangerie-production.humalis
humalis lancer boulangerie-tournees.humalis
humalis lancer boulangerie-atelier.humalis

# C natif
humalis compile boulangerie-production.humalis --cible programme --natif

# Application web + serveur
humalis compile boulangerie.humalis --cible web
humalis compile boulangerie.humalis --cible serveur
```
