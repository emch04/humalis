"""Calcule les résultats attendus des tableaux de données, deux fois : par pandas et par DuckDB.

Pour chaque cas, la réponse de pandas et celle de DuckDB (SQL écrit ici à la main, indépendamment du compilateur)
doivent s'accorder ; sinon le script s'arrête et dit où. L'accord est rangé dans `attendus/<cas>.json`, commité : la
suite d'essais de Humalis compare ensuite chaque programme de `programmes/` à ces fichiers, sans Python.

Il faut pandas, duckdb et pyarrow (un environnement à part suffit) :
    python -m venv env && env/bin/pip install pandas duckdb pyarrow
    env/bin/python tests/donnees/oracles.py

Les règles de sens retenues pour Humalis (et appliquées ici aux deux références) :
- l'ordre des textes est l'ordre français (collation ICU « fr ») ; un tri à égalité garde l'ordre du fichier ;
- les groupes viennent dans l'ordre de leur première apparition ;
- les valeurs manquantes sont ignorées par les calculs ; la somme d'un ensemble vide vaut 0, la moyenne rien ;
- l'écart type est celui de la population ;
- l'arrondi d'un demi s'éloigne de zéro.
"""

import csv
import json
import math
import os
import sys
from decimal import ROUND_HALF_UP, Decimal, getcontext
from fractions import Fraction

import duckdb
import numpy as np
import pandas as pd

ICI = os.path.dirname(os.path.abspath(__file__))
JEU = os.path.join(ICI, 'jeu')
ATTENDUS = os.path.join(ICI, 'attendus')

con = duckdb.connect()
getcontext().prec = 100  # des sommes et produits exacts
con.sql("SET TimeZone = 'UTC'")


def chemin(nom):
    return os.path.join(JEU, nom).replace("'", "''")


# ─── Les lectures, des deux côtés ─────────────────────────────────────────────

VENTES_TYPES = "{'id': 'BIGINT', 'date_vente': 'DATE', 'client_id': 'BIGINT', 'region': 'VARCHAR', 'produit': 'VARCHAR', 'quantite': 'BIGINT', 'prix': 'DOUBLE', 'remise': 'DOUBLE'}"
CLIENTS_TYPES = "{'client_id': 'BIGINT', 'nom': 'VARCHAR', 'ville': 'VARCHAR', 'anciennete': 'DOUBLE'}"
MAGASINS_TYPES = "{'code': 'VARCHAR', 'magasins': 'BIGINT', 'surface': 'BIGINT'}"


def sql_ventes():
    # Une case vide d'une colonne de textes est un texte vide (coalesce) ; force_not_null de DuckDB 2.0.1 vise la
    # mauvaise colonne quand la lecture ne garde que certaines colonnes, d'où ce détour.
    return (f"(SELECT * REPLACE (coalesce(region, '') AS region, coalesce(produit, '') AS produit) FROM read_csv('{chemin('ventes.csv')}', "
            f"delim=';', header=true, decimal_separator=',', columns={VENTES_TYPES}) WITH ORDINALITY)")


def sql_clients():
    return (f"(SELECT * REPLACE (coalesce(nom, '') AS nom, coalesce(ville, '') AS ville) FROM read_csv('{chemin('clients.csv')}', "
            f"delim=',', header=true, columns={CLIENTS_TYPES}) WITH ORDINALITY)")


def sql_magasins():
    return f"(SELECT * FROM read_csv('{chemin('magasins.csv')}', delim=';', header=true, columns={MAGASINS_TYPES}) WITH ORDINALITY)"


def pd_ventes():
    t = pd.read_csv(os.path.join(JEU, 'ventes.csv'), sep=';', decimal=',', dtype={'date_vente': str})
    t['remise'] = t['remise'].astype('float64')
    return t


def pd_clients():
    t = pd.read_csv(os.path.join(JEU, 'clients.csv'), sep=',', keep_default_na=False, na_values=[''])
    # Une case vide d'une colonne de textes reste un texte vide, comme dans Humalis.
    t['ville'] = t['ville'].fillna('')
    return t


def pd_magasins():
    return pd.read_csv(os.path.join(JEU, 'magasins.csv'), sep=';')


def cle_fr(serie):
    """La clé de tri française d'une colonne de textes, calculée par la même collation ICU."""
    valeurs = list(serie)
    cles = con.execute("SELECT icu_sort_key(v, 'fr') FROM unnest($1::VARCHAR[]) WITH ORDINALITY AS u(v, o) ORDER BY o",
                       [valeurs]).fetchall()
    return pd.Series([c[0] for c in cles], index=serie.index)


def trier_pd(t, cles):
    """Tri stable sur plusieurs clés (colonne, décroissant), textes dans l'ordre français."""
    t = t.copy()
    t['__ordre'] = range(len(t))
    noms, sens = [], []
    for colonne, decroissant in cles:
        nom = '__cle_' + colonne
        t[nom] = t[colonne] if pd.api.types.is_numeric_dtype(t[colonne]) else cle_fr(t[colonne])
        noms.append(nom)
        sens.append(not decroissant)
    t = t.sort_values(noms + ['__ordre'], ascending=sens + [True], kind='stable', na_position='last')
    return t.drop(columns=noms + ['__ordre'])


def arrondi(x, chiffres):
    """Le nombre tel qu'il s'écrit (1,005 donne 1,01), la moitié s'éloignant de zéro : calcul décimal exact."""
    if x is None or pd.isna(x):
        return None
    return float(Decimal(repr(float(x))).quantize(Decimal(1).scaleb(-chiffres), ROUND_HALF_UP)) + 0.0


# ─── Les mises en forme communes ──────────────────────────────────────────────

def propre(v):
    if v is None:
        return None
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (np.floating, float)):
        v = float(v)
        if math.isnan(v):
            return None
        return int(v) if v.is_integer() and abs(v) < 2 ** 53 else v
    if isinstance(v, (np.bool_,)):
        return bool(v)
    if hasattr(v, 'isoformat'):
        return v.isoformat()[:10]
    if v is pd.NaT:
        return None
    return v


def lignes_pd(t):
    return [{k: propre(v) for k, v in ligne.items()} for ligne in t.to_dict(orient='records')]


def lignes_sql(requete, parametres=None):
    resultat = con.execute(requete, parametres or [])
    noms = [d[0] for d in resultat.description]
    return [{n: propre(v) for n, v in zip(noms, ligne)} for ligne in resultat.fetchall()]


def egales(a, b, ou):
    if isinstance(a, float) or isinstance(b, float):
        if a is None or b is None:
            return a is None and b is None
        return math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-12)
    return a == b


def comparer(nom, pandas, sql):
    if isinstance(pandas, dict) and 'lignes' in pandas:
        a, b = pandas['lignes'], sql['lignes']
        if len(a) != len(b):
            sys.exit(f'{nom} : pandas rend {len(a)} lignes, DuckDB {len(b)}')
        for i, (x, y) in enumerate(zip(a, b)):
            if list(x) != list(y):
                sys.exit(f'{nom}, ligne {i + 1} : colonnes {list(x)} contre {list(y)}')
            for k in x:
                if not egales(x[k], y[k], nom):
                    sys.exit(f'{nom}, ligne {i + 1}, {k} : pandas {x[k]!r}, DuckDB {y[k]!r}')
    elif not egales(pandas.get('valeur'), sql.get('valeur'), nom) or pandas.get('erreur') != sql.get('erreur'):
        sys.exit(f'{nom} : pandas {pandas!r}, DuckDB {sql!r}')


# ─── Les cas ──────────────────────────────────────────────────────────────────
# Chaque cas : (nom, calcul pandas, calcul DuckDB). Le programme Humalis du même nom est dans programmes/.

CAS = []


def cas(nom):
    def ranger(f):
        CAS.append((nom, f))
        return f
    return ranger


SANS_ORDRE = 'id, date_vente, client_id, region, produit, quantite, prix, remise'


@cas('lecture')
def _():
    p = pd_ventes().head(30)
    s = lignes_sql(f'SELECT {SANS_ORDRE} FROM {sql_ventes()} ORDER BY ordinality LIMIT 30')
    return {'lignes': lignes_pd(p)}, {'lignes': s}


@cas('nombre_lignes')
def _():
    return {'valeur': len(pd_ventes())}, {'valeur': lignes_sql(f'SELECT count(*) AS n FROM {sql_ventes()}')[0]['n']}


@cas('filtre')
def _():
    t = pd_ventes()
    p = t[(t.region == 'Nord') & (t.quantite > 2) & (t.prix <= 100)]
    s = lignes_sql(f"SELECT {SANS_ORDRE} FROM {sql_ventes()} WHERE region = 'Nord' AND quantite > 2 AND prix <= 100 ORDER BY ordinality")
    return {'lignes': lignes_pd(p)}, {'lignes': s}


@cas('filtre_manques')
def _():
    # Une comparaison avec une valeur manquante est fausse ; « est different de » garde les manques.
    t = pd_ventes()
    p = t[(t.remise > 0.05) | (t.region == 'Corse')][['id', 'remise']]
    q = t[(t.remise != 0.1) | t.remise.isna()][['id', 'remise']].head(40)
    s1 = lignes_sql(f"SELECT id, remise FROM {sql_ventes()} WHERE remise > 0.05 OR region = 'Corse' ORDER BY ordinality")
    s2 = lignes_sql(f"SELECT id, remise FROM {sql_ventes()} WHERE remise IS DISTINCT FROM 0.1 ORDER BY ordinality LIMIT 40")
    return {'lignes': lignes_pd(p) + lignes_pd(q)}, {'lignes': s1 + s2}


@cas('tri')
def _():
    p = trier_pd(pd_ventes(), [('region', False), ('prix', True)]).head(60)
    s = lignes_sql(f'SELECT {SANS_ORDRE} FROM {sql_ventes()} ORDER BY region COLLATE fr, prix DESC, ordinality LIMIT 60')
    return {'lignes': lignes_pd(p)}, {'lignes': s}


@cas('tri_mots')
def _():
    t = pd.read_csv(os.path.join(JEU, 'mots.csv'), sep=';')
    p = trier_pd(t, [('mot', False)])
    q = trier_pd(t, [('mot', True)])
    base = f"(SELECT * FROM read_csv('{chemin('mots.csv')}', delim=';', header=true, columns={{'rang': 'BIGINT', 'mot': 'VARCHAR'}}) WITH ORDINALITY)"
    s1 = lignes_sql(f'SELECT rang, mot FROM {base} ORDER BY mot COLLATE fr, ordinality')
    s2 = lignes_sql(f'SELECT rang, mot FROM {base} ORDER BY mot COLLATE fr DESC, ordinality')
    return {'lignes': lignes_pd(p) + lignes_pd(q)}, {'lignes': s1 + s2}


@cas('colonnes')
def _():
    t = pd_ventes()
    p = pd.concat([t[['region', 'produit', 'prix']].head(10), t.drop(columns=['remise', 'client_id']).head(10).rename(columns={})], ignore_index=True)
    a = lignes_pd(t[['region', 'produit', 'prix']].head(10))
    b = lignes_pd(t.drop(columns=['remise', 'client_id']).head(10))
    s1 = lignes_sql(f'SELECT region, produit, prix FROM {sql_ventes()} ORDER BY ordinality LIMIT 10')
    s2 = lignes_sql(f'SELECT id, date_vente, region, produit, quantite, prix FROM {sql_ventes()} ORDER BY ordinality LIMIT 10')
    del p
    return {'lignes': a + b}, {'lignes': s1 + s2}


@cas('colonne_calculee')
def _():
    t = pd_ventes()
    t['total'] = t.quantite * t.prix
    t['annee'] = t.date_vente.str[:4].astype(int)
    t['net'] = t.total * (1 - t.remise)
    p = t[['id', 'total', 'annee', 'net']].head(40)
    s = lignes_sql(f'SELECT id, quantite * prix AS total, year(date_vente) AS annee, quantite * prix * (1 - remise) AS net '
                   f'FROM {sql_ventes()} ORDER BY ordinality LIMIT 40')
    return {'lignes': lignes_pd(p)}, {'lignes': s}


@cas('arrondi')
def _():
    t = pd_ventes()
    t = t[t.id % 50 == 0].copy()
    t['ecart'] = t.prix - 10
    t['a0'] = [arrondi(x, 0) for x in t.ecart]
    t['a1'] = [arrondi(x, 1) for x in t.ecart]
    p = t[['id', 'ecart', 'a0', 'a1']]
    s = lignes_sql(f'SELECT id, prix - 10 AS ecart, sign(prix - 10) * round(abs(prix - 10)) AS a0, sign(prix - 10) * round(abs(prix - 10) * 10) / 10 AS a1 '
                   f'FROM {sql_ventes()} WHERE id % 50 = 0 ORDER BY ordinality')
    return {'lignes': lignes_pd(p)}, {'lignes': s}


@cas('arrondi_deux')
def _():
    # 516,795 est en réalité 516,79499… : Humalis arrondit le nombre tel qu'il s'écrit (516,8), et non round(x, 2).
    t = pd_ventes()
    t['x'] = t.quantite * t.prix * (1 - t.remise.fillna(0)) - 300
    t['a2'] = [arrondi(x, 2) for x in t.x]
    p = t[['id', 'a2']]
    s = lignes_sql(f'SELECT id, CAST(CAST(CAST(x AS VARCHAR) AS DECIMAL(38, 2)) AS DOUBLE) AS a2 FROM (SELECT id, ordinality, quantite * prix * (1 - coalesce(remise, 0)) - 300 AS x '
                   f'FROM {sql_ventes()}) ORDER BY ordinality')
    return {'lignes': lignes_pd(p)}, {'lignes': s}


def resume_pd(t, cles, calculs):
    """Un résumé par groupe, dans l'ordre d'apparition ; `calculs` : nom → fonction d'un groupe."""
    t = t.copy()
    t['__ordre'] = range(len(t))
    lignes = []
    if not cles:
        return [{nom: propre(f(t)) for nom, f in calculs.items()}]
    for valeurs, groupe in t.groupby(cles, sort=False, dropna=False):
        valeurs = valeurs if isinstance(valeurs, tuple) else (valeurs,)
        ligne = {c: propre(v) for c, v in zip(cles, valeurs)}
        ligne.update({nom: propre(f(groupe)) for nom, f in calculs.items()})
        ligne['__premier'] = groupe['__ordre'].min()
        lignes.append(ligne)
    lignes.sort(key=lambda l: l['__premier'])
    for l in lignes:
        del l['__premier']
    return lignes


def moyenne(serie):
    serie = serie.dropna()
    return None if len(serie) == 0 else serie.mean()


def ecart_type(serie):
    serie = serie.dropna()
    return None if len(serie) == 0 else serie.std(ddof=0)


def mediane(serie):
    serie = serie.dropna()
    return None if len(serie) == 0 else serie.median()


@cas('resume_region')
def _():
    t = pd_ventes()
    p = resume_pd(t, ['region'], {
        'chiffre': lambda g: (g.quantite * g.prix).sum(),
        'panier_moyen': lambda g: moyenne(g.quantite * g.prix),
        'combien': lambda g: len(g),
        'premier_achat': lambda g: g.date_vente.min(),
        'remise_totale': lambda g: g.remise.sum(),
        'remise_moyenne': lambda g: moyenne(g.remise),
        'prix_median': lambda g: mediane(g.prix),
        'dispersion': lambda g: ecart_type(g.prix),
        'plus_grande': lambda g: g.quantite.max(),
    })
    s = lignes_sql(f'SELECT region, sum(quantite * prix) AS chiffre, avg(quantite * prix) AS panier_moyen, count(*) AS combien, '
                   f'min(date_vente) AS premier_achat, coalesce(sum(remise), 0) AS remise_totale, avg(remise) AS remise_moyenne, '
                   f'median(prix) AS prix_median, stddev_pop(prix) AS dispersion, max(quantite) AS plus_grande '
                   f'FROM {sql_ventes()} GROUP BY region ORDER BY min(ordinality)')
    return {'lignes': p}, {'lignes': s}


@cas('resume_global')
def _():
    t = pd_ventes()
    p = resume_pd(t, [], {'chiffre': lambda g: (g.quantite * g.prix).sum(), 'combien': lambda g: len(g),
                          'remise_moyenne': lambda g: moyenne(g.remise)})
    s = lignes_sql(f'SELECT sum(quantite * prix) AS chiffre, count(*) AS combien, avg(remise) AS remise_moyenne FROM {sql_ventes()}')
    return {'lignes': p}, {'lignes': s}


@cas('resume_deux_cles')
def _():
    t = pd_ventes()
    t = t[t.date_vente.str[:4] == '2026'].copy()
    t['mois'] = t.date_vente.str[5:7].astype(int)
    p = resume_pd(t, ['region', 'mois'], {'combien': lambda g: len(g), 'quantites': lambda g: g.quantite.sum()})
    s = lignes_sql(f'SELECT region, month(date_vente) AS mois, count(*) AS combien, sum(quantite) AS quantites FROM {sql_ventes()} '
                   f'WHERE year(date_vente) = 2026 GROUP BY region, month(date_vente) ORDER BY min(ordinality)')
    return {'lignes': p}, {'lignes': s}


@cas('debut_de_mois')
def _():
    t = pd_ventes()
    t['debut_de_mois'] = t.date_vente.str[:7] + '-01'
    p = resume_pd(t, ['debut_de_mois'], {'combien': lambda g: len(g)})
    s = lignes_sql(f"SELECT CAST(date_trunc('month', date_vente) AS DATE) AS debut_de_mois, count(*) AS combien FROM {sql_ventes()} "
                   f"GROUP BY 1 ORDER BY min(ordinality)")
    return {'lignes': p}, {'lignes': s}


@cas('compter_par')
def _():
    t = pd_ventes()
    p = resume_pd(t, ['region'], {'combien': lambda g: len(g)})
    rang = {l['region']: i for i, l in enumerate(p)}
    p.sort(key=lambda l: (-l['combien'], rang[l['region']]))
    s = lignes_sql(f'SELECT region, count(*) AS combien FROM {sql_ventes()} GROUP BY region ORDER BY combien DESC, min(ordinality)')
    return {'lignes': p}, {'lignes': s}


@cas('jointure')
def _():
    v, c = pd_ventes(), pd_clients()
    v = v[['id', 'client_id', 'prix']]
    interne = v.merge(c[['client_id', 'nom', 'ville']], on='client_id', how='inner', sort=False)
    s = lignes_sql(f'SELECT v.id, v.client_id, v.prix, c.nom, c.ville FROM {sql_ventes()} v JOIN {sql_clients()} c USING (client_id) '
                   f'ORDER BY v.ordinality, c.ordinality')
    return {'lignes': lignes_pd(interne)}, {'lignes': s}


@cas('jointure_gauche')
def _():
    v, c = pd_ventes(), pd_clients()
    v = v[['id', 'client_id', 'prix']]
    gauche = v.merge(c[['client_id', 'nom']], on='client_id', how='left', sort=False)
    s = lignes_sql(f'SELECT v.id, v.client_id, v.prix, c.nom FROM {sql_ventes()} v LEFT JOIN {sql_clients()} c USING (client_id) '
                   f'ORDER BY v.ordinality, c.ordinality')
    return {'lignes': lignes_pd(gauche)}, {'lignes': s}


@cas('jointure_complete')
def _():
    m = pd_magasins()
    t = pd_ventes()
    r = resume_pd(t, ['region'], {'combien': lambda g: len(g)})
    r = pd.DataFrame(r)
    # Les lignes de gauche dans leur ordre, puis celles de droite sans correspondance, dans leur ordre.
    complete = r.merge(m, left_on='region', right_on='code', how='outer', sort=False, indicator=True)
    gauche = complete[complete._merge != 'right_only']
    droite = complete[complete._merge == 'right_only']
    gauche = gauche.set_index('region', drop=False).loc[r.region].reset_index(drop=True)
    droite = droite.set_index('code', drop=False).loc[[x for x in m.code if x not in set(r.region)]].reset_index(drop=True)
    p = pd.concat([gauche, droite], ignore_index=True)[['region', 'combien', 'code', 'magasins', 'surface']]
    p['magasins'] = p['magasins'].astype('Int64').astype(object).where(p['magasins'].notna(), None)
    p['surface'] = p['surface'].astype('Int64').astype(object).where(p['surface'].notna(), None)
    p['combien'] = p['combien'].astype('Int64').astype(object).where(p['combien'].notna(), None)
    s = lignes_sql(f'WITH r AS (SELECT region, count(*) AS combien, min(ordinality) AS o FROM {sql_ventes()} GROUP BY region) '
                   f'SELECT r.region, r.combien, m.code, m.magasins, m.surface FROM r FULL JOIN {sql_magasins()} m ON r.region = m.code '
                   f'ORDER BY r.o NULLS LAST, m.ordinality')
    return {'lignes': lignes_pd(p)}, {'lignes': s}


@cas('manquants')
def _():
    t = pd_ventes()
    n = int(t.remise.isna().sum())
    sans = t.dropna(subset=['remise'])[['id', 'remise']].head(20)
    remplis = t.assign(remise=t.remise.fillna(0))[['id', 'remise']].head(20)
    tous = pd_clients()
    # « sans manquants » : une ligne qui a un manque dans n'importe quelle colonne ; un texte vide n'est pas un manque.
    complets = tous.dropna()[['client_id']].head(5)
    s_n = lignes_sql(f'SELECT count(*) - count(remise) AS n FROM {sql_ventes()}')[0]['n']
    s1 = lignes_sql(f'SELECT id, remise FROM {sql_ventes()} WHERE remise IS NOT NULL ORDER BY ordinality LIMIT 20')
    s2 = lignes_sql(f'SELECT id, coalesce(remise, 0) AS remise FROM {sql_ventes()} ORDER BY ordinality LIMIT 20')
    s3 = lignes_sql(f'SELECT client_id FROM {sql_clients()} WHERE COLUMNS(*) IS NOT NULL ORDER BY ordinality LIMIT 5')
    return ({'lignes': [{'manquants': n}] + lignes_pd(sans) + lignes_pd(remplis) + lignes_pd(complets)},
            {'lignes': [{'manquants': s_n}] + s1 + s2 + s3})


@cas('statistiques')
def _():
    t = pd_ventes()
    lignes_p, lignes_s = [], []
    for colonne in ['id', 'client_id', 'quantite', 'prix', 'remise']:
        x = t[colonne]
        d = x.dropna()
        lignes_p.append({'colonne': colonne, 'nombre': int(d.count()), 'manquants': int(x.isna().sum()),
                         'minimum': propre(d.min()), 'maximum': propre(d.max()), 'moyenne': propre(d.mean()),
                         'ecart_type': propre(d.std(ddof=0)), 'premier_quartile': propre(d.quantile(0.25)),
                         'mediane': propre(d.median()), 'troisieme_quartile': propre(d.quantile(0.75))})
        lignes_s += lignes_sql(f"SELECT '{colonne}' AS colonne, count({colonne}) AS nombre, count(*) - count({colonne}) AS manquants, "
                               f'min({colonne}) AS minimum, max({colonne}) AS maximum, avg({colonne}) AS moyenne, '
                               f'stddev_pop({colonne}) AS ecart_type, quantile_cont({colonne}, 0.25) AS premier_quartile, '
                               f'median({colonne}) AS mediane, quantile_cont({colonne}, 0.75) AS troisieme_quartile FROM {sql_ventes()}')
    return {'lignes': lignes_p}, {'lignes': lignes_s}


@cas('colonne_liste')
def _():
    t = pd_ventes()
    p = list(dict.fromkeys(t.region))
    s = [l['region'] for l in lignes_sql(f'SELECT region FROM {sql_ventes()} GROUP BY region ORDER BY min(ordinality)')]
    m1 = t.prix.mean()
    m2 = lignes_sql(f'SELECT avg(prix) AS m FROM {sql_ventes()}')[0]['m']
    return {'lignes': [{'regions': p, 'moyenne': propre(m1)}]}, {'lignes': [{'regions': s, 'moyenne': m2}]}


@cas('croise')
def _():
    t = pd_ventes()
    t = t[t.region.isin(['Nord', 'Sud', 'Corse'])]
    regions = list(dict.fromkeys(t.region))
    produits = sorted(set(t.produit), key=lambda m: cle_fr(pd.Series([m]))[0])
    lignes_p = []
    for r in regions:
        ligne = {'region': r}
        for pr in produits:
            g = t[(t.region == r) & (t.produit == pr)]
            ligne[pr] = int(g.quantite.sum()) if len(g) else None
        lignes_p.append(ligne)
    colonnes = ', '.join(f"sum(quantite) FILTER (WHERE produit = $p{i}) AS \"{pr}\"" for i, pr in enumerate(produits))
    parametres = {f'p{i}': pr for i, pr in enumerate(produits)}
    s = lignes_sql(f"SELECT region, {colonnes} FROM {sql_ventes()} WHERE region IN ('Nord', 'Sud', 'Corse') "
                   f'GROUP BY region ORDER BY min(ordinality)', parametres)
    return {'lignes': lignes_p}, {'lignes': s}


@cas('json')
def _():
    t = pd.read_json(os.path.join(JEU, 'evenements.json'), dtype={'jour': str})
    p = resume_pd(t, ['genre'], {'combien': lambda g: len(g), 'duree_moyenne': lambda g: moyenne(g.duree),
                                 'sans_duree': lambda g: int(g.duree.isna().sum())})
    s = lignes_sql(f"SELECT genre, count(*) AS combien, avg(duree) AS duree_moyenne, count(*) - count(duree) AS sans_duree "
                   f"FROM (SELECT * FROM read_json('{chemin('evenements.json')}', columns={{'numero': 'BIGINT', 'genre': 'VARCHAR', "
                   f"'duree': 'DOUBLE', 'jour': 'DATE'}}) WITH ORDINALITY) GROUP BY genre ORDER BY min(ordinality)")
    return {'lignes': p}, {'lignes': s}


@cas('vide')
def _():
    t = pd.read_csv(os.path.join(JEU, 'vide.csv'), sep=';')
    base = f"(SELECT * FROM read_csv('{chemin('vide.csv')}', delim=';', header=true, columns={{'id': 'BIGINT', 'prix': 'DOUBLE'}}))"
    s = lignes_sql(f'SELECT count(*) AS nombre, coalesce(sum(prix), 0) AS somme FROM {base}')[0]
    return {'lignes': [{'nombre': len(t), 'somme': propre(t.prix.sum())}]}, {'lignes': [s]}


@cas('fenetres')
def _():
    # Cumul, rang, ligne précédente et suivante, moyenne glissante (manques ignorés), dans l'ordre d'un tri stable.
    t = pd_ventes()
    nord = trier_pd(t[t.region == 'Nord'], [('date_vente', False), ('id', False)]).reset_index(drop=True)
    nord['cumul'] = nord.quantite.cumsum()
    nord['rang'] = nord.prix.rank(method='min', ascending=False).astype(int)
    nord['ecart'] = nord.prix - nord.prix.shift(1)
    nord['apres'] = nord.prix.shift(-1)
    nord['lisse'] = nord.remise.rolling(3, min_periods=1).mean()
    p1 = nord[['id', 'cumul', 'rang', 'ecart', 'apres', 'lisse']].head(60)
    tous = trier_pd(t, [('date_vente', False), ('id', False)]).reset_index(drop=True)
    tous['cumul_region'] = tous.groupby('region', sort=False).quantite.cumsum()
    tous['rang_region'] = tous.groupby('region', sort=False).prix.rank(method='min').astype(int)
    p2 = tous[['id', 'region', 'cumul_region', 'rang_region']].head(80)
    base = f'(SELECT *, row_number() OVER (ORDER BY date_vente, id) AS o FROM {sql_ventes()})'
    s1 = lignes_sql(f"SELECT id, sum(quantite) OVER (ORDER BY o ROWS UNBOUNDED PRECEDING) AS cumul, rank() OVER (ORDER BY prix DESC) AS rang, "
                    f"prix - lag(prix) OVER (ORDER BY o) AS ecart, lead(prix) OVER (ORDER BY o) AS apres, "
                    f"avg(remise) OVER (ORDER BY o ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS lisse FROM {base} WHERE region = 'Nord' ORDER BY o LIMIT 60")
    s2 = lignes_sql(f"SELECT id, region, sum(quantite) OVER (PARTITION BY region ORDER BY o ROWS UNBOUNDED PRECEDING) AS cumul_region, "
                    f"rank() OVER (PARTITION BY region ORDER BY prix) AS rang_region FROM {base} ORDER BY o LIMIT 80")
    return {'lignes': lignes_pd(p1) + lignes_pd(p2)}, {'lignes': s1 + s2}


def fabriquer_parquet():
    """ventes.parquet : les mêmes données que ventes.csv, écrites par DuckDB."""
    destination = os.path.join(JEU, 'ventes.parquet').replace("'", "''")
    con.sql(f"COPY (SELECT {SANS_ORDRE} FROM {sql_ventes()} ORDER BY ordinality) TO '{destination}' (FORMAT parquet)")


@cas('parquet')
def _():
    # Le Parquet rend exactement le CSV : même nombre de lignes, mêmes 30 premières.
    p = pd.read_parquet(os.path.join(JEU, 'ventes.parquet')).head(30)
    p['date_vente'] = p['date_vente'].astype(str)
    s = lignes_sql(f"SELECT {SANS_ORDRE} FROM (SELECT * FROM read_parquet('{chemin('ventes.parquet')}') WITH ORDINALITY) ORDER BY ordinality LIMIT 30")
    return {'lignes': lignes_pd(p)}, {'lignes': s}


# ─── Les décimaux exacts ──────────────────────────────────────────────────────
# Une colonne « decimal » garde chaque chiffre : les références sont calculées ici en entiers exacts (Python), avec les
# règles de Humalis (src/cibles/web/decimaux-octets.ts), et recoupées par DuckDB (DECIMAL exact pour les sommes,
# minimums et produits ; la division et la moyenne de DuckDB rendent un nombre à virgule, comparé à 1e-12 près). Dans
# les résultats, un décimal s'écrit comme en JSON dans Humalis : un texte canonique à point (« 12.5 »).

def decimal_texte(texte):
    """Une case d'un CSV à la française (« 12,50 ») en décimal exact ; vide : rien."""
    texte = texte.strip()
    return None if texte == '' else Decimal(texte.replace(',', '.'))


def canonique(d):
    """Le texte d'un décimal comme Humalis l'écrit en JSON : sans exposant ni zéro final."""
    if d is None:
        return None
    t = format(d, 'f')
    if '.' in t:
        t = t.rstrip('0').rstrip('.')
    return '0' if t in ('', '-0') else t


def division_humalis(a, b):
    """La division de Humalis : le quotient exact arrondi à 20 décimales (moins si la partie entière dépasse 8
    chiffres, pour tenir en 28), un demi loin de zéro."""
    num = Fraction(a) / Fraction(b)
    negatif = num < 0
    n, d = abs(num.numerator), num.denominator
    entier = n // d
    chiffres = 0 if entier == 0 else len(str(entier))
    for e in range(min(20, 28 - chiffres), -1, -1):
        x = n * 10 ** e
        c = x // d + (1 if 2 * (x % d) >= d else 0)
        if c < 10 ** 28:
            return Decimal(-c if negatif else c).scaleb(-e)
    raise ValueError('décimal trop grand')


def moyenne_humalis(valeurs):
    valeurs = [v for v in valeurs if v is not None]
    return None if not valeurs else division_humalis(sum(valeurs, Decimal(0)), len(valeurs))


def dec_ventes():
    """ventes.csv lu à la main : prix et remise en décimaux exacts."""
    with open(os.path.join(JEU, 'ventes.csv'), encoding='utf-8', newline='') as f:
        return [{'id': int(l['id']), 'region': l['region'], 'quantite': int(l['quantite']),
                 'prix': decimal_texte(l['prix']), 'remise': decimal_texte(l['remise'])}
                for l in csv.DictReader(f, delimiter=';')]


VENTES_DECIMALES = ("(SELECT * FROM read_csv('{}', delim=';', header=true, decimal_separator=',', "
                    "columns={{'id': 'BIGINT', 'date_vente': 'DATE', 'client_id': 'BIGINT', 'region': 'VARCHAR', 'produit': 'VARCHAR', "
                    "'quantite': 'BIGINT', 'prix': 'DECIMAL(18,2)', 'remise': 'DECIMAL(18,2)'}}) WITH ORDINALITY)")


def sql_ventes_decimales():
    return VENTES_DECIMALES.format(chemin('ventes.csv'))


def sql_decimaux(requete):
    """Une requête DuckDB ; ses décimaux (Decimal) en texte canonique, ses autres valeurs comme ailleurs."""
    resultat = con.execute(requete)
    noms = [x[0] for x in resultat.description]
    return [{n: (canonique(v) if isinstance(v, Decimal) else propre(v)) for n, v in zip(noms, ligne)} for ligne in resultat.fetchall()]


def recouper(exact, approche, ou):
    """Une valeur exacte (texte) et le nombre à virgule de DuckDB : d'accord à 1e-12 près, sinon arrêt."""
    if exact is None or approche is None:
        if exact is not approche:
            sys.exit(f'{ou} : exact {exact!r}, DuckDB {approche!r}')
        return
    if not math.isclose(float(exact), float(approche), rel_tol=1e-12, abs_tol=1e-15):
        sys.exit(f'{ou} : exact {exact!r}, DuckDB {approche!r}')


@cas('decimaux_resume')
def _():
    ventes = dec_ventes()
    groupes = {}
    for l in ventes:
        groupes.setdefault(l['region'], []).append(l)
    p = []
    for region, g in groupes.items():
        remises = [l['remise'] for l in g if l['remise'] is not None]
        p.append({'region': region, 'chiffre': canonique(sum((l['prix'] for l in g), Decimal(0))),
                  'prix_moyen': canonique(moyenne_humalis([l['prix'] for l in g])),
                  'plus_cher': canonique(max(l['prix'] for l in g)), 'moins_cher': canonique(min(l['prix'] for l in g)),
                  'remise_totale': canonique(sum(remises, Decimal(0))), 'remise_moyenne': canonique(moyenne_humalis(remises)),
                  'combien': len(g)})
    prix = [l['prix'] for l in ventes]
    p.append({'total': canonique(sum(prix, Decimal(0))), 'moyen': canonique(moyenne_humalis(prix))})
    s = sql_decimaux(f'SELECT region, sum(prix) AS chiffre, avg(prix) AS prix_moyen, max(prix) AS plus_cher, min(prix) AS moins_cher, '
                     f'coalesce(sum(remise), 0) AS remise_totale, avg(remise) AS remise_moyenne, count(*) AS combien '
                     f'FROM {sql_ventes_decimales()} GROUP BY region ORDER BY min(ordinality)')
    s += sql_decimaux(f'SELECT sum(prix) AS total, avg(prix) AS moyen FROM {sql_ventes_decimales()}')
    # DuckDB : la moyenne en nombre à virgule ; recoupée avec l'exacte, qui est rangée.
    for x, y in zip(p, s):
        for k in ('prix_moyen', 'remise_moyenne', 'moyen'):
            if k in x:
                recouper(x[k], y[k], f'decimaux_resume, {k}')
                y[k] = x[k]
    return {'lignes': p}, {'lignes': s}


@cas('decimaux_calculs')
def _():
    lignes = []
    for l in dec_ventes():
        remise = l['remise'] if l['remise'] is not None else Decimal(0)
        total = l['quantite'] * l['prix']
        ecart = l['prix'] - 125
        lignes.append({**l, 'remise': remise, 'total': total, 'net': total - total * remise,
                       'unitaire': division_humalis(l['prix'], l['quantite']), 'ecart': ecart, 'tiers': division_humalis(ecart, 3)})
    cheres = sorted([l for l in lignes if l['prix'] > Decimal('200.5')], key=lambda l: (-l['total'], l['id']))[:40]
    p1 = [{'id': l['id'], 'region': l['region'], 'total': canonique(l['total']), 'net': canonique(l['net']),
           'unitaire': canonique(l['unitaire']), 'tiers': canonique(l['tiers'])} for l in cheres]
    nord = sorted([l for l in lignes if l['region'] == 'Nord'], key=lambda l: l['id'])
    p2, cumul = [], Decimal(0)
    for i, l in enumerate(nord[:50]):
        cumul += l['net']
        p2.append({'id': l['id'], 'cumul': canonique(cumul), 'lisse': canonique(moyenne_humalis([x['prix'] for x in nord[max(0, i - 2):i + 1]]))})
    base = (f"(SELECT id, region, ordinality, prix, quantite * prix AS total, quantite * prix - quantite * prix * coalesce(remise, 0) AS net, "
            f"prix / quantite AS unitaire, (prix - 125) / 3 AS tiers FROM {sql_ventes_decimales()})")
    s1 = sql_decimaux(f'SELECT id, region, total, net, unitaire, tiers FROM {base} WHERE prix > 200.5 ORDER BY total DESC, id LIMIT 40')
    s2 = sql_decimaux(f'SELECT id, sum(net) OVER (ORDER BY id ROWS UNBOUNDED PRECEDING) AS cumul, '
                      f'avg(prix) OVER (ORDER BY id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS lisse '
                      f"FROM {base} WHERE region = 'Nord' ORDER BY id LIMIT 50")
    for x, y in zip(p1 + p2, s1 + s2):
        for k in ('unitaire', 'tiers', 'lisse'):
            if k in x:
                recouper(x[k], y[k], f'decimaux_calculs, {k}')
                y[k] = x[k]
    return {'lignes': p1 + p2}, {'lignes': s1 + s2}


def fabriquer_parquet_decimal():
    """ventes_decimales.parquet : id, region et prix en DECIMAL(10, 2), comme l'exporte une base de données."""
    destination = os.path.join(JEU, 'ventes_decimales.parquet').replace("'", "''")
    con.sql(f"COPY (SELECT id, region, CAST(prix AS DECIMAL(10, 2)) AS prix FROM {sql_ventes_decimales()} ORDER BY ordinality) "
            f"TO '{destination}' (FORMAT parquet)")


@cas('decimaux_parquet')
def _():
    t = pd.read_parquet(os.path.join(JEU, 'ventes_decimales.parquet'))
    groupes = {}
    for region, prix in zip(t.region, t.prix):
        groupes.setdefault(region, []).append(prix)
    p = [{'region': r, 'chiffre': canonique(sum(g, Decimal(0))), 'moyen': canonique(moyenne_humalis(g))} for r, g in groupes.items()]
    p += [{'id': int(i), 'prix': canonique(x)} for i, x in zip(t.id[:20], t.prix[:20])]
    fichier = f"(SELECT * FROM read_parquet('{chemin('ventes_decimales.parquet')}') WITH ORDINALITY)"
    s = sql_decimaux(f'SELECT region, sum(prix) AS chiffre, avg(prix) AS moyen FROM {fichier} GROUP BY region ORDER BY min(ordinality)')
    for x, y in zip(p, s):
        recouper(x['moyen'], y['moyen'], 'decimaux_parquet, moyen')
        y['moyen'] = x['moyen']
    s += sql_decimaux(f'SELECT id, prix FROM {fichier} ORDER BY ordinality LIMIT 20')
    return {'lignes': p}, {'lignes': s}


def principal():
    os.makedirs(ATTENDUS, exist_ok=True)
    fabriquer_parquet()
    fabriquer_parquet_decimal()
    for nom, calcul in CAS:
        pandas, sql = calcul()
        comparer(nom, pandas, sql)
        with open(os.path.join(ATTENDUS, f'{nom}.json'), 'w', encoding='utf-8') as f:
            json.dump(sql, f, ensure_ascii=False, indent=1)
            f.write('\n')
        print(f'{nom} : pandas et DuckDB s\'accordent')


if __name__ == '__main__':
    principal()
