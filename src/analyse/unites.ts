/**
 * Les unités de mesure : « 100 metres », « 20 secondes », « 3 kilogrammes ». Le compilateur suit la
 * dimension de chaque nombre : « distance / duree » est une vitesse, additionner des mètres et des secondes est une
 * erreur, et « {d en kilometres} » convertit à l'affichage. À l'exécution, une mesure est un simple nombre, rangé dans
 * l'unité de base (mètre, kilogramme, seconde, ampère, radian) : rien ne coûte de plus.
 */

/**
 * Les exposants des unités de base : mètre, kilogramme, seconde, ampère, radian, degré Celsius, lux, octet, pourcent.
 * La température a pour base le degré Celsius (sans kelvin : pas de décalage à suivre) ; le pourcent est sa propre
 * dimension, pour qu'une humidité s'affiche « 65 % » et ne se mélange pas à un nombre sans unité.
 */
export type Dimension = readonly [number, number, number, number, number, number, number, number, number];

export interface UniteDeMesure {
  /** Le mot écrit au singulier, sans accent : « kilometre », « degre celsius ». */
  mot: string;
  /** Le pluriel : « kilometres », « degres celsius ». */
  pluriel: string;
  /** Combien d'unités de base dans une unité : un kilomètre vaut 1000 mètres. */
  facteur: number;
  dimension: Dimension;
  /** Ce qui s'affiche après le nombre : « km ». */
  symbole: string;
}

const BASES = ['m', 'kg', 's', 'A', 'rad', '°C', 'lx', 'o', '%'] as const;
type Base = (typeof BASES)[number];
/** Une dimension écrite par ses exposants : dim({ m: 1, s: -1 }) est une vitesse. */
const dim = (exposants: Partial<Record<Base, number>>): Dimension => BASES.map((b) => exposants[b] ?? 0) as unknown as Dimension;

const LONGUEUR = dim({ m: 1 });
const MASSE = dim({ kg: 1 });
const TEMPS = dim({ s: 1 });
const COURANT = dim({ A: 1 });
const ANGLE = dim({ rad: 1 });
const TEMPERATURE = dim({ '°C': 1 });
const ECLAIREMENT = dim({ lx: 1 });
const MEMOIRE = dim({ o: 1 });
const POURCENTAGE = dim({ '%': 1 });
const FREQUENCE = dim({ s: -1 });
/** Un angle, et un nombre sans unité : pour les vérifications de l'analyse. */
export const DIMENSION_ANGLE = ANGLE;
export const SANS_UNITE = dim({});
const FORCE = dim({ m: 1, kg: 1, s: -2 });
const PUISSANCE = dim({ m: 2, kg: 1, s: -3 });
const TENSION = dim({ m: 2, kg: 1, s: -3, A: -1 });
const RESISTANCE = dim({ m: 2, kg: 1, s: -3, A: -2 });
const ENERGIE = dim({ m: 2, kg: 1, s: -2 });
const PRESSION = dim({ m: -1, kg: 1, s: -2 });

const u = (mot: string, facteur: number, dimension: Dimension, symbole: string, pluriel = `${mot}s`): UniteDeMesure => ({ mot, pluriel, facteur, dimension, symbole });

const UNITES: UniteDeMesure[] = [
  u('metre', 1, LONGUEUR, 'm'),
  u('kilometre', 1000, LONGUEUR, 'km'),
  u('centimetre', 0.01, LONGUEUR, 'cm'),
  u('millimetre', 0.001, LONGUEUR, 'mm'),
  // Un volume, pour une concentration : « 12 microgrammes par metre cube » (les particules fines d'un capteur).
  u('metre cube', 1, dim({ m: 3 }), 'm³', 'metres cubes'),
  u('gramme', 0.001, MASSE, 'g'),
  u('kilogramme', 1, MASSE, 'kg'),
  u('microgramme', 1e-9, MASSE, 'µg'),
  u('seconde', 1, TEMPS, 's'),
  u('minute', 60, TEMPS, 'min'),
  u('heure', 3600, TEMPS, 'h'),
  u('milliseconde', 0.001, TEMPS, 'ms'),
  u('microseconde', 0.000001, TEMPS, 'µs'),
  u('degre', Math.PI / 180, ANGLE, '°'),
  u('radian', 1, ANGLE, 'rad'),
  u('tour', 2 * Math.PI, ANGLE, 'tr'),
  u('degre celsius', 1, TEMPERATURE, '°C', 'degres celsius'),
  u('volt', 1, TENSION, 'V'),
  u('millivolt', 0.001, TENSION, 'mV'),
  u('ampere', 1, COURANT, 'A'),
  u('milliampere', 0.001, COURANT, 'mA'),
  u('ohm', 1, RESISTANCE, 'Ω'),
  u('watt', 1, PUISSANCE, 'W'),
  u('joule', 1, ENERGIE, 'J'),
  u('wattheure', 3600, ENERGIE, 'Wh'),
  u('newton', 1, FORCE, 'N'),
  u('pascal', 1, PRESSION, 'Pa'),
  u('hectopascal', 100, PRESSION, 'hPa'),
  u('hertz', 1, FREQUENCE, 'Hz', 'hertz'),
  u('kilohertz', 1000, FREQUENCE, 'kHz', 'kilohertz'),
  u('megahertz', 1_000_000, FREQUENCE, 'MHz', 'megahertz'),
  // Le débit d'une liaison série : des symboles par seconde.
  u('baud', 1, FREQUENCE, 'Bd'),
  u('lux', 1, ECLAIREMENT, 'lx', 'lux'),
  // Un kilooctet vaut 1024 octets, comme la mémoire d'une carte se compte.
  u('octet', 1, MEMOIRE, 'o'),
  u('kilooctet', 1024, MEMOIRE, 'ko'),
  u('pourcent', 1, POURCENTAGE, '%'),
];

/** Les mots des unités, au singulier et au pluriel. */
export const MOTS_DES_UNITES: string[] = UNITES.flatMap((u) => [u.mot, u.pluriel]);

const sansAccent = (mot: string) => mot.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** L'unité qu'écrit ce mot (« kilometres », « degrés », « degres celsius »), s'il en écrit une. */
export function uniteDeMesure(mot: string): UniteDeMesure | undefined {
  const lu = sansAccent(mot).trim().replace(/\s+/gu, ' ');
  return UNITES.find((u) => u.mot === lu || u.pluriel === lu);
}

/** Les unités écrites en deux mots, dont le premier est aussi une unité seule : « degres celsius ». */
export function uniteEnDeuxMots(premier: string, second: string): UniteDeMesure | undefined {
  const deux = uniteDeMesure(`${premier} ${second}`);
  return deux && deux.mot.includes(' ') ? deux : undefined;
}

/** L'unité d'une mesure écrite : un mot (« metres »), deux (« degres celsius ») ou composée (« tours par minute »). */
export function mesureEcrite(unite: string): { facteur: number; dimension: Dimension; symbole: string } {
  return uniteComposee(unite) ?? (() => { throw new Error(`unité inconnue : ${unite}`); })();
}

/**
 * Une mesure écrite, dans l'unité de base : « 3 kilometres » vaut 3000. L'arrondi à quinze chiffres enlève le bruit
 * d'un facteur décimal (3,3 millimètres : 0,0033). Un angle en degrés ou en tours n'en a pas : son facteur vient de pi,
 * et l'arrondir fausserait l'angle (« sinus de 30 degres » différait de « sinus de (x * 1 degre) »).
 */
export function enUniteDeBase(valeur: number, unite: string): number {
  const { facteur, dimension } = mesureEcrite(unite);
  const depuisPi = dimension[BASES.indexOf('rad')] !== 0 && facteur !== 1;
  return depuisPi ? valeur * facteur : Number((valeur * facteur).toPrecision(15));
}

/**
 * Une unité composée, écrite après « en » : « kilometres », « kilometres par heure », « metres par seconde par
 * seconde ». `undefined` quand un mot n'est pas une unité.
 */
export function uniteComposee(texte: string): { facteur: number; dimension: Dimension; symbole: string } | undefined {
  const morceaux = texte.trim().split(/\s+par\s+/u);
  const unites = morceaux.map((m) => uniteDeMesure(m));
  if (!unites.length || unites.some((u) => !u)) return undefined;
  const [premiere, ...diviseurs] = unites as UniteDeMesure[];
  let facteur = premiere.facteur;
  let dimension = premiere.dimension;
  for (const d of diviseurs) {
    facteur /= d.facteur;
    dimension = diviserDimensions(dimension, d.dimension);
  }
  const symbole = diviseurs.length ? `${premiere.symbole}/${diviseurs.map((d) => d.symbole).join('/')}` : premiere.symbole;
  return { facteur, dimension, symbole };
}

export const multiplierDimensions = (a: Dimension, b: Dimension): Dimension => a.map((x, i) => x + b[i]!) as unknown as Dimension;
export const diviserDimensions = (a: Dimension, b: Dimension): Dimension => a.map((x, i) => x - b[i]!) as unknown as Dimension;
export const memesDimensions = (a: Dimension, b: Dimension): boolean => a.every((x, i) => x === b[i]);
export const sansDimension = (a: Dimension): boolean => a.every((x) => x === 0);

const NOMMEES: [Dimension, string][] = [
  [FORCE, 'N'],
  [PUISSANCE, 'W'],
  [TENSION, 'V'],
  [RESISTANCE, 'Ω'],
  [ENERGIE, 'J'],
  [PRESSION, 'Pa'],
  [FREQUENCE, 'Hz'],
];
const EXPOSANTS: Record<string, string> = { '2': '²', '3': '³', '4': '⁴' };

/** Le symbole de l'unité de base d'une dimension : « m/s », « kg·m/s² », « N ». */
export function symboleDe(dimension: Dimension): string {
  const nommee = NOMMEES.find(([d]) => memesDimensions(d, dimension));
  if (nommee) return nommee[1];
  const partie = (signe: 1 | -1) =>
    dimension
      .map((x, i) => [x * signe, BASES[i]!] as const)
      .filter(([x]) => x > 0)
      .map(([x, b]) => (x === 1 ? b : `${b}${EXPOSANTS[String(x)] ?? `^${x}`}`))
      .join('·');
  const haut = partie(1);
  const bas = partie(-1);
  return bas ? `${haut || '1'}/${bas}` : haut;
}

const NOMS_DIMENSIONS: [Dimension, string][] = [
  [LONGUEUR, 'une longueur'],
  [MASSE, 'une masse'],
  [TEMPS, 'une durée'],
  [COURANT, 'un courant'],
  [ANGLE, 'un angle'],
  [TEMPERATURE, 'une température'],
  [ECLAIREMENT, 'un éclairement'],
  [MEMOIRE, 'une taille en mémoire'],
  [POURCENTAGE, 'un pourcentage'],
  [FREQUENCE, 'une fréquence'],
  [FORCE, 'une force'],
  [PUISSANCE, 'une puissance'],
  [TENSION, 'une tension'],
  [RESISTANCE, 'une résistance'],
  [ENERGIE, 'une énergie'],
  [PRESSION, 'une pression'],
  [dim({ m: 1, s: -1 }), 'une vitesse'],
  [dim({ m: 1, s: -2 }), 'une accélération'],
  [dim({ rad: 1, s: -1 }), 'une vitesse de rotation'],
  [dim({ m: 2 }), 'une surface'],
  [dim({ m: 3 }), 'un volume'],
  [dim({ kg: 1, m: -3 }), 'une concentration'],
]

/** « une longueur », « une vitesse », ou « un nombre en m·s » : pour les messages d'erreur. */
export function decrireDimension(dimension: Dimension | undefined): string {
  if (!dimension || sansDimension(dimension)) return 'un nombre sans unité';
  const nom = NOMS_DIMENSIONS.find(([d]) => memesDimensions(d, dimension));
  return nom ? `${nom[1]} (${symboleDe(dimension)})` : `un nombre en ${symboleDe(dimension)}`;
}

/** Une durée en millisecondes, pour « attendre 2 secondes » et « pendant 10 secondes ». */
export const estUnTemps = (dimension: Dimension): boolean => memesDimensions(dimension, TEMPS);

/** Le mot de l'unité de base d'une dimension, pour un conseil : « metres », « secondes » ; sinon son symbole. */
export function motDeLUnite(dimension: Dimension): string {
  const base = UNITES.find((u) => u.facteur === 1 && memesDimensions(u.dimension, dimension));
  return base ? `${base.mot}s` : symboleDe(dimension);
}
