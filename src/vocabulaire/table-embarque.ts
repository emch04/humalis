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
];
