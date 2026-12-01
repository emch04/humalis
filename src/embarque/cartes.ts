/**
 * Les cartes que le micrologiciel sait viser : leurs broches, leurs cœurs, leur mémoire, et comment produire le code.
 * Lu par l'analyse (broches permises, mémoire) et par la cible « carte » (projet ESP-IDF, carte simulée).
 */

export interface Carte {
  /** Le nom écrit après « micrologiciel pour » : « esp32-s3 ». */
  nom: string;
  /** Le nom lisible, pour les messages. */
  titre: string;
  /** La cible d'ESP-IDF (`idf.py set-target …`). */
  cibleIdf: string;
  /** La machine de QEMU qui la fait tourner sans carte, s'il y en a une. */
  machineQemu?: string;
  coeurs: number;
  /** Les broches utilisables en sortie, en entrée, en modulation. */
  broches: ReadonlySet<number>;
  /** Les broches en entrée seulement (pas de sortie ni de modulation). */
  entreeSeulement: ReadonlySet<number>;
  /** Les broches réservées (mémoire flash, mémoire externe), avec la raison. */
  reservees: ReadonlyMap<number, string>;
  /** Les broches de l'ADC1 (l'ADC2 sert au Wi-Fi) : numéro de broche → canal. */
  analogiques: ReadonlyMap<number, number>;
  /** La mémoire vive offerte aux zones et aux piles des tâches, en octets. */
  memoire: number;
  /** La fréquence de modulation la plus haute (LEDC, avec 1 bit de résolution). */
  frequenceMax: number;
  /** Les bus que la carte offre : I2C, SPI (hors celui de la flash), liaisons série (hors la console). */
  nombreBus: { i2c: number; spi: number; serie: number };
  /** Les broches qui peuvent réveiller la carte d'un sommeil profond (les broches RTC). */
  reveil: ReadonlySet<number>;
}

const intervalle = (debut: number, fin: number): number[] => Array.from({ length: fin - debut + 1 }, (_, i) => debut + i);

/** L'ESP32-S3 : deux cœurs Xtensa LX7, Wi-Fi et Bluetooth LE. Les broches 26 à 32 servent à la flash ; 33 à 37 à la mémoire externe octale sur les modules qui en ont. */
const ESP32_S3: Carte = {
  nom: 'esp32-s3',
  titre: 'ESP32-S3',
  cibleIdf: 'esp32s3',
  machineQemu: 'esp32s3',
  coeurs: 2,
  broches: new Set([...intervalle(0, 21), ...intervalle(33, 48)]),
  entreeSeulement: new Set(),
  reservees: new Map(intervalle(26, 32).map((n) => [n, 'elle sert à la mémoire flash'])),
  analogiques: new Map(intervalle(1, 10).map((n) => [n, n - 1])),
  memoire: 320 * 1024,
  frequenceMax: 40_000_000,
  nombreBus: { i2c: 2, spi: 2, serie: 2 },
  reveil: new Set(intervalle(0, 21)),
};

/** L'ESP32 : deux cœurs Xtensa LX6. Les broches 6 à 11 servent à la flash ; 34 à 39 sont en entrée seulement. */
const ESP32: Carte = {
  nom: 'esp32',
  titre: 'ESP32',
  cibleIdf: 'esp32',
  machineQemu: 'esp32',
  coeurs: 2,
  broches: new Set([...intervalle(0, 5), ...intervalle(12, 19), 21, 22, 23, 25, 26, 27, 32, 33, ...intervalle(34, 39)]),
  entreeSeulement: new Set(intervalle(34, 39)),
  reservees: new Map(intervalle(6, 11).map((n) => [n, 'elle sert à la mémoire flash'])),
  analogiques: new Map([[36, 0], [37, 1], [38, 2], [39, 3], [32, 4], [33, 5], [34, 6], [35, 7]]),
  memoire: 160 * 1024,
  frequenceMax: 40_000_000,
  nombreBus: { i2c: 2, spi: 2, serie: 2 },
  reveil: new Set([0, 2, 4, 12, 13, 14, 15, 25, 26, 27, 32, 33, 34, 35, 36, 37, 38, 39]),
};

export const CARTES: ReadonlyMap<string, Carte> = new Map([ESP32_S3, ESP32].map((c) => [c.nom, c]));

/**
 * Un ordinateur sous Linux avec ROS 2 (un Raspberry Pi, un PC) : un fichier de nœuds sans « micrologiciel pour … »
 * (niveau 5). Pas de broches ni de bus : les moteurs et les capteurs sont des sujets ROS 2.
 */
export const ROS2: Carte = {
  nom: 'ros2',
  titre: 'ordinateur sous Linux (ROS 2)',
  cibleIdf: '',
  coeurs: 4,
  broches: new Set(),
  entreeSeulement: new Set(),
  reservees: new Map(),
  analogiques: new Map(),
  memoire: 64 * 1024 * 1024,
  frequenceMax: 0,
  nombreBus: { i2c: 0, spi: 0, serie: 0 },
  reveil: new Set(),
};

export function carteNommee(nom: string): Carte | undefined {
  const n = nom.trim().toLowerCase();
  return n === ROS2.nom ? ROS2 : CARTES.get(n);
}

/** Les réglages de mémoire, en octets : la zone d'une tâche et sa pile, celles du démarrage et des événements. */
export const MEMOIRE = {
  zoneTache: 8 * 1024,
  pileTache: 8 * 1024,
  zoneDemarrage: 16 * 1024,
  pileDemarrage: 8 * 1024,
  zoneEvenements: 4 * 1024,
  pileEvenements: 6 * 1024,
  /** La place d'un canal de la carte : 32 valeurs de 16 octets. */
  canal: 32 * 16,
  zoneMin: 2 * 1024,
  zoneMax: 256 * 1024,
};

/** Les priorités FreeRTOS : le Wi-Fi d'ESP-IDF tourne à 23, lwIP à 18, la tâche des minuteries à 22. */
export const PRIORITES = { haute: 15, normale: 10, basse: 5, evenements: 20, supervision: 19 } as const;
