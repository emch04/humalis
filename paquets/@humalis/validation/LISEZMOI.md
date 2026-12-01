# @humalis/validation

Bibliothèque officielle de validations et de mise en forme de textes et de nombres, écrite en Humalis pur.

## Utilisation

```humalis
utiliser paquet "@humalis/validation"
```

## Fonctions fournies

| Fonction | Rôle |
|---|---|
| `est_non_vide(valeur)` | Vrai si le texte contient autre chose que des espaces |
| `a_longueur_entre(valeur, min, max)` | Vérifie la longueur du texte nettoyé |
| `nettoyer_espaces(valeur)` | Supprime les espaces en trop aux bords et entre les mots |
| `erreur_de_nom(valeur, champ)` | Le message à afficher pour un nom de personne mal écrit (« Le nom ne peut contenir que des lettres… »), ou un texte vide |
| `est_nom_de_personne(valeur)` | Vrai pour un nom de personne bien écrit (lettres et accents, espaces, apostrophes, traits d'union, points ; 60 caractères au plus) |
| `est_email(valeur)` | Vérifie le format d'une adresse e-mail |
| `est_adresse_web(valeur)` | Vérifie une adresse `http://` ou `https://` |

La version est écrite deux fois, dans `paquet.humalis` et dans `package.json` : changez les deux ensemble.

## En essai

Ces fonctions marchent et sont vérifiées, mais elles ne viennent pas encore d'au moins deux vrais projets (la règle des bibliothèques officielles). Elles peuvent changer avant de devenir établies.

| Fonction | Rôle |
|---|---|
| `est_dans_intervalle(valeur, min, max)` | Vérifie qu'un nombre est compris entre `min` et `max` |
| `tronquer(valeur, max)` | Coupe le texte avec `…` s'il dépasse `max` caractères |
| `en_nom_d_adresse(valeur)` | Transforme un titre en identifiant d'adresse (`cafe-the-d-ete`) |
| `est_telephone(valeur)` | Vérifie un numéro de téléphone (8 à 15 chiffres, `+` en tête admis) |
| `est_mot_de_passe_fort(valeur)` | Au moins 8 caractères, 1 majuscule, 1 minuscule et 1 chiffre |
| `verifier_mot_de_passe(valeur)` | Rend un `bilan_validation` (`valide` et `message` en français) |
