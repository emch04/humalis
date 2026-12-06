"""Fabrique le jeu de référence des tableaux de données (zone « données et analyse »).

N'utilise que la bibliothèque standard de Python : `python3 tests/donnees/fabriquer.py` réécrit les fichiers de
`tests/donnees/jeu/`, toujours identiques (graine fixe). Les Parquet sont tirés des mêmes données par `oracles.py`.

Les données sont inventées : des régions, des produits et des clients numérotés, sans aucun nom réel de personne.
Elles contiennent exprès les cas difficiles : accents et majuscules pour l'ordre français, textes égaux pour le tri
stable, valeurs manquantes, virgule décimale, demis négatifs pour l'arrondi, clés de jointure sans correspondance.
"""

import csv
import json
import os
import random

ICI = os.path.dirname(os.path.abspath(__file__))
JEU = os.path.join(ICI, 'jeu')

REGIONS = ['Nord', 'Île-de-France', 'Sud', 'Est', 'Ouest', 'Auvergne-Rhône-Alpes', 'est']
PRODUITS = ['Écharpe', 'eclair', 'Éclair', 'Zèbre', 'abricot', 'Abricot', 'Cœur', 'coeur', 'Bougie', 'élan']


def virgule(nombre):
    """Un nombre écrit à la française : virgule décimale."""
    return repr(nombre).replace('.', ',')


def fabriquer():
    os.makedirs(JEU, exist_ok=True)
    hasard = random.Random(20261206)

    # ventes.csv : séparateur « ; », virgule décimale, des remises manquantes.
    lignes = []
    for i in range(1, 2001):
        mois = hasard.randint(1, 12)
        jour = hasard.randint(1, 28)
        annee = 2025 if hasard.random() < 0.3 else 2026
        quantite = hasard.randint(1, 9)
        # Des prix à deux décimales, et quelques demis exacts pour l'arrondi.
        prix = round(hasard.uniform(0.5, 250.0), 2) if i % 50 else [2.5, -2.5, 0.25, -0.25][i // 50 % 4] + 10.0
        remise = '' if hasard.random() < 0.15 else virgule(round(hasard.choice([0.0, 0.05, 0.1, 0.2]), 2))
        lignes.append({
            'id': i,
            'date_vente': f'{annee:04d}-{mois:02d}-{jour:02d}',
            'client_id': hasard.randint(1, 230),  # les clients 201 à 230 n'existent pas dans clients.csv
            'region': hasard.choice(REGIONS),
            'produit': hasard.choice(PRODUITS),
            'quantite': quantite,
            'prix': virgule(prix),
            'remise': remise,
        })
    # Une région où toutes les remises manquent : la somme vaut 0, la moyenne rien.
    for ligne in lignes[-12:]:
        ligne['region'] = 'Corse'
        ligne['remise'] = ''
    with open(os.path.join(JEU, 'ventes.csv'), 'w', newline='', encoding='utf-8') as f:
        ecrivain = csv.DictWriter(f, fieldnames=list(lignes[0]), delimiter=';', lineterminator='\n')
        ecrivain.writeheader()
        ecrivain.writerows(lignes)

    # clients.csv : séparateur « , », point décimal ; les clients 1 à 200 (et 240 à 245, qui n'ont rien acheté).
    clients = []
    for c in list(range(1, 201)) + list(range(240, 246)):
        clients.append({
            'client_id': c,
            'nom': f'Client {c:03d}',
            'ville': hasard.choice(['Lyon', 'Lille', 'Brest', 'Nancy', 'Pau', '']),
            'anciennete': round(hasard.uniform(0, 12), 1),
        })
    with open(os.path.join(JEU, 'clients.csv'), 'w', newline='', encoding='utf-8') as f:
        ecrivain = csv.DictWriter(f, fieldnames=list(clients[0]), delimiter=',', lineterminator='\n')
        ecrivain.writeheader()
        ecrivain.writerows(clients)

    # magasins.csv : la clé s'appelle autrement (« code ») que dans les ventes (« region »).
    with open(os.path.join(JEU, 'magasins.csv'), 'w', newline='', encoding='utf-8') as f:
        f.write('code;magasins;surface\n')
        for code, nombre, surface in [('Nord', 4, 1200), ('Sud', 2, 800), ('Est', 3, 950), ('Bretagne', 1, 300)]:
            f.write(f'{code};{nombre};{surface}\n')

    # mots.csv : l'ordre français (accents, majuscules, ligatures, égalités).
    mots = ['eclair', 'Éclair', 'éclair', 'Eclair', 'abricot', 'Abricot', 'âne', 'Ane', 'zèbre', 'Zèbre', 'cœur',
            'coeur', 'Cœur', 'élan', 'elan', 'Élan', 'côte', 'cote', 'coté', 'côté', 'eclair', 'abricot']
    with open(os.path.join(JEU, 'mots.csv'), 'w', newline='', encoding='utf-8') as f:
        f.write('rang;mot\n')
        for rang, mot in enumerate(mots, start=1):
            f.write(f'{rang};{mot}\n')

    # vide.csv : un en-tête, aucune ligne.
    with open(os.path.join(JEU, 'vide.csv'), 'w', newline='', encoding='utf-8') as f:
        f.write('id;prix\n')

    # evenements.json : un tableau d'objets, avec des valeurs absentes (null).
    evenements = []
    for i in range(1, 61):
        evenements.append({
            'numero': i,
            'genre': hasard.choice(['visite', 'achat', 'retour']),
            'duree': None if i % 7 == 0 else round(hasard.uniform(1, 600), 1),
            'jour': f'2026-{hasard.randint(1, 12):02d}-{hasard.randint(1, 28):02d}',
        })
    with open(os.path.join(JEU, 'evenements.json'), 'w', encoding='utf-8') as f:
        json.dump(evenements, f, ensure_ascii=False, indent=1)
        f.write('\n')


if __name__ == '__main__':
    fabriquer()
