/**
 * Les mots de l'embarqué (niveaux 1 et 4, validés par le responsable le 1er décembre 2026) : le micrologiciel d'une carte, ses
 * broches, ses tâches en temps réel, ses interruptions, son chien de garde et ses listes bornées. Seule la cible
 * « carte » les traduit (un projet ESP-IDF, ou la carte simulée) ; les autres cibles refusent un micrologiciel.
 */
import type { EntreeVocabulaire, Traduction } from './types.js';

const BRANCHEMENTS = `branchements :
    led sur la broche 2 en sortie
    bouton sur la broche 0 en entree, tiree vers le haut
    ventilateur sur la broche 5 en modulation a 25 kilohertz, entre 0 et 80 %
    sonde sur la broche 4 en analogique
`;
/** Le niveau 3 : une messagerie, un bloc bluetooth, une variable montrée au téléphone. */
const MESSAGERIE = 'messagerie "mqtts://messages.exemple:8883" :\n    quand un message arrive sur "station/commandes" :\n        afficher message';
const BLUETOOTH = 'variable temperature = 21,5\nvariable intervalle = 30 avec memorisee\n\nbluetooth "Station" :\n    service "181A" :\n        caracteristique temperature "2A6E" en lecture et en notification\n        caracteristique intervalle "2A21" en lecture et en ecriture';
const CLE = '-----BEGIN PUBLIC KEY----- MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE -----END PUBLIC KEY-----';

/** Un micrologiciel complet : les branchements, `haut` (tâches, variables…), puis le démarrage. */
const CARTE = (haut = '') => `${BRANCHEMENTS}\n${haut ? `${haut}\n\n` : ''}micrologiciel pour "esp32-s3" :\n    allumer led`;
const TACHE = (...lignes: string[]) => CARTE(`tache t toutes les 1 seconde :\n${lignes.map((l) => `    ${l}`).join('\n')}`);

/** Le web et le bureau refusent un micrologiciel (la cible « carte » seule le traduit) ; ni serveur ni statique. */
function carte(produit: string) {
  const refus: Traduction = { produit: '(cible carte seulement)', note: 'refusé : un micrologiciel se compile avec --cible carte' };
  return { web: refus, desktop: refus, serveur: null, statique: null, note: produit } as const;
}

function mot(entree: { mot: string; accentue?: string; variantes?: string[]; categorie: EntreeVocabulaire['categorie']; concept: string; produit: string; description: string; exemple: string; contextes?: EntreeVocabulaire['contextes'] }): EntreeVocabulaire {
  const { produit, variantes, contextes, ...reste } = entree;
  const { note, ...cibles } = carte(produit);
  return { variantes: variantes ?? [], contextes: contextes ?? ['declaration'], statut: 'supporte', etape: 9, couvre: [], cibles, note: `cible carte : ${note}`, ...reste };
}

/** Les nombres du matériel valent sur toutes les cibles (un entier de 32 bits sans signe). */
const PROGRAMME = (ligne: string) => `programme :\n    variable statut = 0x0C\n    variable brut = [0x01, 0x02]\n    afficher ${ligne}`;
function nombreDuMateriel(entree: { mot: string; accentue?: string; produit: string; description: string; exemple: string }): EntreeVocabulaire {
  const { produit, ...reste } = entree;
  const traduction: Traduction = { produit };
  return { variantes: [], categorie: 'valeur', concept: `embarque.binaire.${entree.mot}`, contextes: ['declaration'], statut: 'supporte', etape: 9, couvre: [], cibles: { web: traduction, desktop: traduction, serveur: null, statique: traduction }, ...reste };
}

const BUS = `branchements :
    led sur la broche 2 en sortie
    bus i2c capteurs : donnees 8, horloge 9, a 400 kilohertz
    bus spi ecran : horloge 12, donnees 11, retour 13, choix 10, a 20 megahertz
    liaison serie gps : emission 17, reception 18, a 9600 bauds
    thermo sur le bus capteurs en tmp102

pilote tmp102 sur i2c a l'adresse 0x48 :
    lectures : nombre

    fonction temperature rend degres celsius :
        lire 2 octets au registre 0x00 dans brut
        changer lectures par lectures + 1
        variable brute = entier de brut 1 a 2, poids fort d'abord, signe
        rendre (quotient de brute par 16) * 0,0625 degres celsius
`;
const TACHE_BUS = (...lignes: string[]) => `${BUS}\ntache t toutes les 1 seconde :\n${lignes.map((l) => `    ${l}`).join('\n')}\n\nmicrologiciel pour "esp32-s3" :\n    allumer led`;

export const ENTREES_EMBARQUE: EntreeVocabulaire[] = [
  nombreDuMateriel({ mot: 'binaire', produit: '(a & b) >>> 0, (a | b) >>> 0, ~a >>> 0', description: '« statut et binaire 0x08 », « statut ou binaire 0x01 », « non binaire masque » : les opérations bit à bit, sur des entiers de 32 bits sans signe (de 0 à 4294967295). Elles passent après le calcul ; 0x76 (hexadécimal) et 0b1010 (binaire) s\'écrivent tels quels.', exemple: PROGRAMME('statut et binaire 0x08') }),
  nombreDuMateriel({ mot: 'exclusif', produit: '(a ^ b) >>> 0', description: '« statut ou exclusif 0xFF » : le ou exclusif bit à bit.', exemple: PROGRAMME('statut ou exclusif 0xFF') }),
  nombreDuMateriel({ mot: 'decale', accentue: 'décale', produit: '(a << n) >>> 0, a >>> n', description: '« 1 decale de 4 a gauche », « brut decale de 4 a droite » : un décalage de 0 à 31 bits ; les bits qui sortent sont perdus.', exemple: PROGRAMME('1 decale de 4 a gauche') }),
  nombreDuMateriel({ mot: 'bit', produit: '((a >>> n) & 1) === 1', description: '« bit 3 de statut » : vrai quand le bit 3 (le premier est le bit 0) vaut 1 ; « si bit 3 de statut : ».', exemple: PROGRAMME('bit 3 de statut') }),
  nombreDuMateriel({ mot: 'poids', produit: 'les octets assemblés en un entier', description: '« entier de brut 1 a 2, poids fort d\'abord » (ou « poids faible d\'abord ») : de 1 à 6 octets d\'une liste en un entier ; « , signe » le lit en complément à deux.', exemple: PROGRAMME('entier de brut 1 a 2, poids fort d\'abord') }),
  nombreDuMateriel({ mot: 'faible', produit: 'le premier octet est le plus faible', description: '« entier de brut 1 a 2, poids faible d\'abord ».', exemple: PROGRAMME('entier de brut 1 a 2, poids faible d\'abord') }),
  nombreDuMateriel({ mot: 'abord', accentue: 'abord', produit: 'l\'ordre des octets', description: '« poids fort d\'abord », « poids faible d\'abord ».', exemple: PROGRAMME('entier de brut 1 a 2, poids fort d\'abord') }),
  nombreDuMateriel({ mot: 'signe', produit: 'le complément à deux', description: '« entier de brut 1 a 2, poids fort d\'abord, signe » : un entier signé (0xFFFE vaut -2).', exemple: PROGRAMME('entier de brut 1 a 2, poids fort d\'abord, signe') }),
  mot({ mot: 'bus', categorie: 'structure', concept: 'embarque.bus', produit: 'i2c_new_master_bus, spi_bus_initialize', description: '« bus i2c capteurs : donnees 8, horloge 9, a 400 kilohertz », « bus spi ecran : horloge 12, donnees 11, retour 13, choix 10, a 20 megahertz » dans les branchements ; « meteo sur le bus capteurs en bme280 » y branche un appareil.', exemple: TACHE_BUS('afficher thermo.temperature()') }),
  mot({ mot: 'i2c', categorie: 'option', concept: 'embarque.i2c', produit: 'i2c_master', description: 'Un bus à deux fils (données, horloge) où chaque composant a son adresse (0x08 à 0x77) : capteurs, petits écrans. « ecrire [0xF4, 0x27] sur capteurs a 0x76 », « lire 6 octets de capteurs a 0x76 au registre 0xF7 dans brut ».', exemple: TACHE_BUS('ecrire [0xF4, 0x27] sur capteurs a 0x50') }),
  mot({ mot: 'spi', categorie: 'option', concept: 'embarque.spi', produit: 'spi_master', description: 'Un bus rapide à quatre fils (horloge, données, retour, choix) : chaque octet envoyé en fait revenir un. « echanger donnees avec ecran dans retour ».', exemple: TACHE_BUS('echanger [1, 2] avec ecran dans retour') }),
  mot({ mot: 'liaison', categorie: 'structure', concept: 'embarque.liaisonSerie', produit: 'uart_driver_install', description: '« liaison serie gps : emission 17, reception 18, a 9600 bauds » : une liaison série (UART) ; « lire une ligne de gps dans phrase », « ecrire "AT" sur gps ».', exemple: TACHE_BUS('lire une ligne de gps dans phrase', 'afficher phrase') }),
  mot({ mot: 'pilote', categorie: 'structure', concept: 'embarque.pilote', produit: 'des fonctions C sur l\'appareil en cours', description: '« pilote bme280 sur i2c a l\'adresse 0x76 : » puis ses champs (« lectures : nombre ») et ses fonctions : ce qu\'il faut pour parler à un composant. Dans un pilote, « lire 3 octets au registre 0xFA dans brut » et « ecrire [0xF4, 0x27] » visent l\'appareil. Un pilote se range dans un paquet ; un appareil des branchements s\'en sert, et « meteo.temperature() » appelle sa fonction.', exemple: TACHE_BUS('afficher thermo.temperature()') }),
  mot({ mot: 'octet', variantes: ['octets'], categorie: 'valeur', concept: 'embarque.octets', produit: 'une liste d\'entiers de 0 à 255', description: '« lire 6 octets de capteurs a 0x76 dans brut » : des octets, rangés dans une liste ; « (octets) » est leur type dans une fonction.', exemple: TACHE_BUS('lire 2 octets de capteurs a 0x50 dans brut', 'afficher brut') }),
  mot({ mot: 'echanger', accentue: 'échanger', categorie: 'action', concept: 'embarque.echanger', produit: 'spi_device_polling_transmit', description: '« echanger donnees avec ecran dans retour » : envoie des octets sur un bus spi et reçoit autant d\'octets.', exemple: TACHE_BUS('echanger [1, 2] avec ecran dans retour') }),
  mot({ mot: 'registre', categorie: 'option', concept: 'embarque.registre', produit: 'i2c_master_transmit_receive', description: '« lire 6 octets de capteurs a 0x76 au registre 0xF7 dans brut » : la case du composant i2c d\'où la lecture part.', exemple: TACHE_BUS('lire 2 octets de capteurs a 0x50 au registre 0x10 dans brut') }),
  mot({ mot: 'micrologiciel', categorie: 'structure', concept: 'embarque.micrologiciel', produit: 'app_main (ESP-IDF) : le démarrage, puis les tâches FreeRTOS', description: '« micrologiciel pour "esp32-s3" : » : ce que fait la carte au démarrage, une fois ; puis les tâches, les interruptions et les minuteries prennent le relais. Cartes : "esp32-s3", "esp32". « humalis compile … --cible carte » écrit le projet ESP-IDF ; « humalis lancer » le fait tourner sur la carte simulée.', exemple: CARTE() }),
  mot({ mot: 'branchements', categorie: 'structure', concept: 'embarque.branchements', produit: 'gpio_config, LEDC, ADC1', description: '« branchements : » puis une broche par ligne : son nom, « sur la broche » et son numéro, puis « en sortie », « en entree », « en modulation » (avec sa fréquence) ou « en analogique ». Le compilateur vérifie que la broche existe sur la carte et n\'est branchée qu\'une fois.', exemple: CARTE() }),
  mot({ mot: 'broche', categorie: 'option', concept: 'embarque.broche', produit: 'un numéro de GPIO', description: '« led sur la broche 2 en sortie » : le numéro de la broche (GPIO) de la carte.', exemple: CARTE() }),
  mot({ mot: 'sortie', categorie: 'option', concept: 'embarque.sortie', produit: 'GPIO_MODE_INPUT_OUTPUT', description: '« en sortie » : une broche tout-ou-rien qu\'on allume, éteint ou bascule (une lampe, un relais).', exemple: CARTE() }),
  mot({ mot: 'entree', accentue: 'entrée', categorie: 'option', concept: 'embarque.entree', produit: 'GPIO_MODE_INPUT', description: '« en entree » : une broche qu\'on lit (un bouton, un contact) ; « tiree vers le haut » ou « vers le bas » lui donne son niveau de repos.', exemple: CARTE() }),
  mot({ mot: 'tiree', accentue: 'tirée', categorie: 'option', concept: 'embarque.tirage', produit: 'GPIO_PULLUP_ENABLE ou GPIO_PULLDOWN_ENABLE', description: '« bouton sur la broche 0 en entree, tiree vers le haut » : la résistance de tirage de l\'entrée. Tirée vers le haut, « bouton est appuye » quand l\'entrée est basse.', exemple: CARTE() }),
  mot({ mot: 'modulation', categorie: 'option', concept: 'embarque.modulation', produit: 'LEDC (ledc_timer_config, ledc_channel_config)', description: '« ventilateur sur la broche 5 en modulation a 25 kilohertz, entre 0 et 80 % » : une modulation de largeur d\'impulsion, sa fréquence et, au besoin, les bornes de son rapport (refusées à la compilation, ramenées et notées à l\'exécution).', exemple: CARTE() }),
  mot({ mot: 'pourcents', accentue: 'pourcents', variantes: ['pourcent'], categorie: 'valeur', concept: 'embarque.pourcent', produit: 'un rapport de 0 à 100', description: '« 60 % » ou « 60 pourcents » : un pourcentage, une unité suivie par le compilateur ; « regler ventilateur a 60 % ».', exemple: TACHE('regler ventilateur a 60 pourcents') }),
  mot({ mot: 'analogique', categorie: 'option', concept: 'embarque.analogique', produit: 'adc_oneshot (ADC1), étalonné', description: '« sonde sur la broche 4 en analogique » : une entrée qui lit une tension (ADC1 ; l\'ADC2 est gardé par le Wi-Fi). « tension de sonde » la rend en volts.', exemple: CARTE() }),
  mot({ mot: 'allumer', categorie: 'action', concept: 'embarque.allumer', produit: 'gpio_set_level(broche, 1)', description: '« allumer led » : met une sortie à 1.', exemple: TACHE('allumer led') }),
  mot({ mot: 'eteindre', accentue: 'éteindre', categorie: 'action', concept: 'embarque.eteindre', produit: 'gpio_set_level(broche, 0)', description: '« eteindre led » : met une sortie à 0.', exemple: TACHE('eteindre led') }),
  mot({ mot: 'basculer', categorie: 'action', concept: 'embarque.basculer', produit: 'gpio_set_level(broche, !état)', description: '« basculer led » : inverse une sortie (aussi « basculer theme » dans une page).', exemple: TACHE('basculer led') }),
  mot({ mot: 'regler', accentue: 'régler', categorie: 'action', concept: 'embarque.regler', produit: 'ledc_set_duty, ledc_update_duty', description: '« regler ventilateur a 60 % » : le rapport d\'une broche en modulation, en pourcents.', exemple: TACHE('regler ventilateur a 60 %') }),
  mot({ mot: 'appuye', accentue: 'appuyé', categorie: 'comparaison', concept: 'embarque.appuye', produit: 'gpio_get_level, selon le tirage', description: '« si bouton est appuye : » : l\'entrée est active (basse si elle est tirée vers le haut). « est haut » et « est bas » lisent le niveau tel quel.', exemple: TACHE('si bouton est appuye :', '    allumer led') }),
  mot({ mot: 'tension', categorie: 'valeur', concept: 'embarque.tension', produit: 'adc_oneshot_get_calibrated_result, en volts', description: '« tension de sonde » : la tension d\'une entrée analogique, une mesure en volts.', exemple: TACHE('variable v = tension de sonde', 'si v est plus grand que 1,5 volts :', '    allumer led') }),
  mot({ mot: 'chien', categorie: 'structure', concept: 'embarque.chienDeGarde', produit: 'esp_task_wdt', description: '« chien de garde 2 secondes » : un tour de tâche qui dure plus fait redémarrer la carte (chaque tâche périodique est suivie pendant son tour, sans rien écrire).', exemple: CARTE('chien de garde 2 secondes') }),
  mot({ mot: 'garde', categorie: 'structure', concept: 'embarque.chienDeGarde', produit: 'esp_task_wdt', description: '« chien de garde 2 secondes ».', exemple: CARTE('chien de garde 2 secondes') }),
  mot({ mot: 'priorite', accentue: 'priorité', categorie: 'option', concept: 'embarque.priorite', produit: 'la priorité FreeRTOS (haute 15, normale 10, basse 5)', description: '« tache regulation toutes les 10 millisecondes, priorite haute : » : quand plusieurs tâches sont prêtes, la plus prioritaire passe d\'abord.', exemple: CARTE('tache t toutes les 10 millisecondes, priorite haute :\n    basculer led') }),
  mot({ mot: 'memoire', accentue: 'mémoire', categorie: 'option', concept: 'embarque.memoire', produit: 'un tableau statique : la zone de la tâche', description: '« tache journal toutes les 1 minute, memoire 16 kilooctets : » : la zone de la tâche, réservée au démarrage (8 ko sans ce réglage). Elle est vidée à chaque tour ; pleine, elle arrête le tour et le journal le dit.', exemple: CARTE('tache t toutes les 1 minute, memoire 16 kilooctets :\n    basculer led') }),
  mot({ mot: 'depasse', accentue: 'dépasse', categorie: 'evenement', concept: 'embarque.depasse', produit: 'esp_timer_get_time autour du tour', description: '« si elle depasse : » dans une tâche qui a une échéance (« au plus 2 millisecondes ») : joué quand un tour a duré plus.', exemple: CARTE('tache t toutes les 10 millisecondes, au plus 2 millisecondes :\n    basculer led\n    si elle depasse :\n        eteindre led') }),
  mot({ mot: 'elle', categorie: 'evenement', concept: 'embarque.depasse', produit: 'esp_timer_get_time autour du tour', description: '« si elle depasse : ».', exemple: CARTE('tache t toutes les 10 millisecondes, au plus 2 millisecondes :\n    basculer led\n    si elle depasse :\n        eteindre led') }),
  mot({ mot: 'booleens', accentue: 'booléens', categorie: 'valeur', concept: 'embarque.listeBornee', produit: 'une liste de booléens de taille fixe', description: '« liste de booleens de 8 au plus » : une liste bornée de booléens (« liste de nombres de 60 au plus », « liste de entiers de 10 au plus »). « ajouter » au-delà de la borne est une erreur qui la dit.', exemple: CARTE('variable etats = liste de booleens de 8 au plus') }),
  // Le niveau 3 (validé par le responsable le 1er décembre 2026) : Wi-Fi, messagerie, Bluetooth, flash, sommeil, mise à jour.
  mot({ mot: 'wifi', categorie: 'evenement', concept: 'embarque.wifi', produit: 'esp_wifi (station), esp_netif, la boucle d\'événements', description: '« se connecter au wifi reseau avec cle_reseau » relie la carte (dix secondes au plus ; sinon une erreur que « essayer » rattrape). Elle se relie seule ensuite. « quand le wifi se coupe : » et « quand le wifi revient : » sont joués à chaque changement.', exemple: CARTE('quand le wifi se coupe :\n    eteindre led\n\ntache t toutes les 1 minute :\n    se connecter au wifi "Atelier" avec "cle"') }),
  mot({ mot: 'revient', categorie: 'evenement', concept: 'embarque.wifi', produit: 'IP_EVENT_STA_GOT_IP', description: '« quand le wifi revient : » : joué quand la carte se relie au réseau après une coupure.', exemple: CARTE('quand le wifi revient :\n    allumer led') }),
  mot({ mot: 'messagerie', categorie: 'structure', concept: 'embarque.messagerie', produit: 'esp-mqtt (le client MQTT d\'Espressif), TLS par le paquet de certificats', description: '« messagerie "mqtts://…" : » puis « quand un message arrive sur "sujet" : » : la carte s\'abonne à ses sujets dès qu\'elle se relie ; « message » est le texte reçu. L\'adresse est un texte écrit ou une variable « avec memorisee en secret ».', exemple: CARTE(MESSAGERIE) }),
  mot({ mot: 'publier', categorie: 'action', concept: 'embarque.publier', produit: 'esp_mqtt_client_enqueue (QoS 1)', description: '« publier temperature sur "station/mesures" » : envoie un texte, un nombre ou un booléen ; le message attend en file que la messagerie soit reliée.', exemple: CARTE(`${MESSAGERIE}\n\nvariable temperature = 21,5\n\ntache t toutes les 1 minute :\n    publier temperature sur "station/mesures"`) }),
  mot({ mot: 'bluetooth', categorie: 'structure', concept: 'embarque.bluetooth', produit: 'NimBLE : un serveur GATT et ses annonces', description: '« bluetooth "Station" : » : le nom sous lequel la carte se présente, puis ses services. Un téléphone lit et écrit les variables de la carte, ou est prévenu quand elles changent.', exemple: CARTE(BLUETOOTH) }),
  mot({ mot: 'service', categorie: 'structure', concept: 'embarque.bluetooth', produit: 'ble_gatt_svc_def', description: '« service "181A" : » : un service Bluetooth, par son identifiant (4 chiffres hexadécimaux pour un service connu, ou un UUID complet).', exemple: CARTE(BLUETOOTH) }),
  mot({ mot: 'caracteristique', accentue: 'caractéristique', categorie: 'structure', concept: 'embarque.caracteristique', produit: 'ble_gatt_chr_def', description: '« caracteristique temperature "2A6E" en lecture et en notification » : une variable de la carte montrée au téléphone, avec son identifiant. Un nombre est codé comme le veut l\'identifiant connu (2A6E : centièmes de degré sur 16 bits).', exemple: CARTE(BLUETOOTH) }),
  mot({ mot: 'lecture', categorie: 'option', concept: 'embarque.caracteristique', produit: 'BLE_GATT_CHR_F_READ', description: '« en lecture » : le téléphone lit la caractéristique.', exemple: CARTE(BLUETOOTH) }),
  mot({ mot: 'ecriture', accentue: 'écriture', categorie: 'option', concept: 'embarque.caracteristique', produit: 'BLE_GATT_CHR_F_WRITE', description: '« en ecriture » : le téléphone écrit la variable (un réglage, le nom du réseau…).', exemple: CARTE(BLUETOOTH) }),
  mot({ mot: 'notifier', categorie: 'action', concept: 'embarque.notifier', produit: 'ble_gatts_chr_updated', description: '« notifier temperature » : prévient le téléphone qui écoute une caractéristique « en notification ».', exemple: CARTE(`${BLUETOOTH}\n\ntache t toutes les 1 seconde :\n    notifier temperature`) }),
  mot({ mot: 'gardee', accentue: 'gardée', categorie: 'option', concept: 'embarque.gardee', produit: 'RTC_DATA_ATTR', description: '« variable reveils = 0 gardee pendant le sommeil » : un nombre ou un booléen qui reste dans la petite mémoire allumée pendant le sommeil profond (il repart de sa valeur de départ quand la carte perd son alimentation).', exemple: CARTE('variable reveils = 0 gardee pendant le sommeil') }),
  mot({ mot: 'sommeil', categorie: 'option', concept: 'embarque.sommeil', produit: 'esp_pm_configure (light_sleep_enable)', description: '« sommeil leger autorise » : la carte s\'endort seule entre deux tours de ses tâches et se réveille à l\'heure ; « gardee pendant le sommeil » parle du sommeil profond.', exemple: CARTE('sommeil leger autorise') }),
  mot({ mot: 'autorise', accentue: 'autorisé', categorie: 'option', concept: 'embarque.sommeil', produit: 'CONFIG_PM_ENABLE, CONFIG_FREERTOS_USE_TICKLESS_IDLE', description: '« sommeil leger autorise ».', exemple: CARTE('sommeil leger autorise') }),
  mot({ mot: 'dormir', categorie: 'action', concept: 'embarque.dormir', produit: 'esp_deep_sleep_start (réveil par minuterie ou par ext0)', description: '« dormir 10 minutes » ou « dormir jusqu\'a ce que bouton descende » : le sommeil profond. La carte redémarre au réveil : les variables gardées et mémorisées restent, le démarrage est rejoué.', exemple: TACHE('dormir 10 minutes') }),
  mot({ mot: 'jusqu', categorie: 'option', concept: 'embarque.dormir', produit: 'esp_sleep_enable_ext0_wakeup', description: '« dormir jusqu\'a ce que bouton descende » : réveillée par une entrée (une broche qui le peut sur la carte).', exemple: TACHE('dormir jusqu\'a ce que bouton descende') }),
  mot({ mot: 'descende', categorie: 'option', concept: 'embarque.dormir', produit: 'ext0, niveau bas', description: '« jusqu\'a ce que bouton descende » : le réveil quand l\'entrée passe au niveau bas (un bouton tiré vers le haut, appuyé).', exemple: TACHE('dormir jusqu\'a ce que bouton descende') }),
  mot({ mot: 'monte', categorie: 'option', concept: 'embarque.dormir', produit: 'ext0, niveau haut', description: '« jusqu\'a ce que bouton monte » : le réveil quand l\'entrée passe au niveau haut.', exemple: TACHE('dormir jusqu\'a ce que bouton monte') }),
  mot({ mot: 'mise', categorie: 'action', concept: 'embarque.miseAJour', produit: 'esp_http_client, esp_ota_*, PSA (SHA-256 et ECDSA P-256)', description: '« mettre a jour depuis "https://…" signee par cle » : télécharge le micrologiciel suivant, vérifie sa signature avant de l\'installer, puis redémarre. « humalis signer » crée les clés et signe le fichier.', exemple: TACHE(`mettre a jour depuis "https://maj.exemple/station.signe.bin" signee par "${CLE}"`) }),
  mot({ mot: 'valider', categorie: 'action', concept: 'embarque.miseAJour', produit: 'esp_ota_mark_app_valid_cancel_rollback', description: '« valider la mise a jour » : la nouvelle version a fait ses preuves (elle s\'est reliée, ses capteurs répondent) ; sans cela, la carte revient à l\'ancienne au prochain redémarrage.', exemple: CARTE('tache t toutes les 1 minute :\n    valider la mise a jour') }),
];
