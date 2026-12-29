# @humalis/interface

Bibliothèque officielle de composants d'interface réutilisables, écrite en Humalis pur.
Chaque composant utilise le vocabulaire neutre de Humalis : il se compile sur le web, en site statique, sur Apple (SwiftUI), Android (Jetpack Compose), Windows (WPF) et Linux (Electron).

## Installer

```sh
npm install @humalis/interface
```

## Utilisation

```humalis
utiliser paquet "@humalis/interface"

page "tableau" :
    titre "Tableau de bord"
    EnteteSection avec titre_section "Activité" et description "Vue d'ensemble du mois"
    grille avec colonnes 3 et espacement moyenne :
        Indicateur avec libelle "Élèves" et valeur "420" et detail "+18 ce mois"
        Indicateur avec libelle "Présence" et valeur "96 %" et detail "Stable"
        Indicateur avec libelle "Moyenne" et valeur "14,8 / 20" et detail ""
    CarteInfo avec titre_carte "Rentrée" et description "Les emplois du temps sont prêts." et etiquette "Nouveau"
```

## Composants fournis

| Composant | Paramètres | Rôle |
|---|---|---|
| `CarteInfo` | `titre_carte`, `description`, `etiquette` | Carte encadrée avec sous-titre, badge facultatif et texte |
| `Indicateur` | `libelle`, `valeur`, `detail` | Tuile de chiffre clé pour tableaux de bord |
| `EtatVide` | `titre_vide`, `message` | Bloc centré affiché quand une liste est vide |
| `BandeauInfo` | `titre_bandeau`, `message` | Encart d'information mis en valeur |
| `EnteteSection` | `titre_section`, `description` | En-tête de section avec sous-titre et description facultative |

## Licence

[Licence Humalis](https://github.com/emch04/humalis/blob/main/LICENSE), la même que celle du langage. Documentation : [humalis.dev](https://humalis.dev).
