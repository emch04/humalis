# @humalis/pilotes

**En essai :** ces pilotes ne viennent encore que d'un seul projet (la station de mesure de l'embarqué). Ils peuvent changer avant de devenir établis.

Les pilotes de composants pour une carte électronique, écrits en Humalis pur. Un fichier par composant ; seuls les pilotes branchés entrent dans le micrologiciel.
Vérifiés sur la carte simulée (registres et trames de la fiche technique) et compilés pour l'ESP32-S3 avec ESP-IDF.

## Utilisation

```humalis
utiliser paquet "@humalis/pilotes" version "1.0"

branchements :
    bus i2c capteurs : donnees 8, horloge 9, a 400 kilohertz
    meteo sur le bus capteurs en bme280
    liaison serie air : emission 17, reception 18, a 9600 bauds
    particules sur la liaison air en pms5003

micrologiciel pour "esp32-s3" :
    meteo.preparer()
```

## Pilotes fournis

| Pilote | Composant | Branchement | Fonctions |
|---|---|---|---|
| `bme280` | BME280 : température, pression, humidité | bus i2c, adresse 0x76 (0x77 quand SDO est relié au 3,3 V) | `preparer()`, `mesurer()`, `temperature()` (degrés Celsius), `pression()` (hectopascals), `humidite()` (pourcents) |
| `pms5003` | PMS5003 : particules fines PM1, PM2,5 et PM10 | liaison série à 9600 bauds | `mesurer()`, `pm1()`, `pm25()`, `pm10()` (microgrammes par mètre cube, en nombres pour l'instant), `trames_lues()`, `trames_refusees()` |

La version est écrite deux fois, dans `paquet.humalis` et dans `package.json` : changez les deux ensemble.
