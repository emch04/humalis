/**
 * Les unités de mesure (niveau 5) : « 100 metres », « 20 secondes », « 3 kilogrammes ». Le compilateur suit la
 * dimension de chaque nombre : « distance / duree » est une vitesse, additionner des mètres et des secondes est une
 * erreur, et « {d en kilometres} » convertit à l'affichage. À l'exécution, une mesure est un simple nombre, rangé dans
 * l'unité de base (mètre, kilogramme, seconde, ampère, radian) : rien ne coûte de plus.
 */

/** Les exposants des cinq unités de base : mètre, kilogramme, seconde, ampère, radian. */
export type Dimension = readonly [number, number, number, number, number];

export interface UniteDeMesure {
  /** Le mot écrit au singulier, sans accent : « kilometre ». */
  mot: string;
  /** Combien d'unités de base dans une unité : un kilomètre vaut 1000 mètres. */
  facteur: number;
  dimension: Dimension;
  /** Ce qui s'affiche après le nombre : « km ». */
  symbole: string;
}

const LONGUEUR: Dimension = [1, 0, 0, 0, 0];
const MASSE: Dimension = [0, 1, 0, 0, 0];
const TEMPS: Dimension = [0, 0, 1, 0, 0];
const COURANT: Dimension = [0, 0, 0, 1, 0];
const ANGLE: Dimension = [0, 0, 0, 0, 1];
const FORCE: Dimension = [1, 1, -2, 0, 0];
const PUISSANCE: Dimension = [2, 1, -3, 0, 0];
const TENSION: Dimension = [2, 1, -3, -1, 0];

const UNITES: UniteDeMesure[] = [
  { mot: 'metre', facteur: 1, dimension: LONGUEUR, symbole: 'm' },
  { mot: 'kilometre', facteur: 1000, dimension: LONGUEUR, symbole: 'km' },
  { mot: 'centimetre', facteur: 0.01, dimension: LONGUEUR, symbole: 'cm' },
  { mot: 'millimetre', facteur: 0.001, dimension: LONGUEUR, symbole: 'mm' },
  { mot: 'gramme', facteur: 0.001, dimension: MASSE, symbole: 'g' },
  { mot: 'kilogramme', facteur: 1, dimension: MASSE, symbole: 'kg' },
  { mot: 'seconde', facteur: 1, dimension: TEMPS, symbole: 's' },
  { mot: 'minute', facteur: 60, dimension: TEMPS, symbole: 'min' },
  { mot: 'heure', facteur: 3600, dimension: TEMPS, symbole: 'h' },
  { mot: 'degre', facteur: Math.PI / 180, dimension: ANGLE, symbole: '°' },
  { mot: 'radian', facteur: 1, dimension: ANGLE, symbole: 'rad' },
  { mot: 'volt', facteur: 1, dimension: TENSION, symbole: 'V' },
  { mot: 'ampere', facteur: 1, dimension: COURANT, symbole: 'A' },
  { mot: 'watt', facteur: 1, dimension: PUISSANCE, symbole: 'W' },
  { mot: 'newton', facteur: 1, dimension: FORCE, symbole: 'N' },
];

/** Les mots des unités, au singulier et au pluriel. */
export const MOTS_DES_UNITES: string[] = UNITES.flatMap((u) => [u.mot, `${u.mot}s`]);

const sansAccent = (mot: string) => mot.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** L'unité qu'écrit ce mot (« kilometres », « degrés »), s'il en écrit une. */
export function uniteDeMesure(mot: string): UniteDeMesure | undefined {
  const lu = sansAccent(mot);
  return UNITES.find((u) => u.mot === lu || `${u.mot}s` === lu);
}

/**
 * Une unité composée, écrite après « en » : « kilometres », « kilometres par heure », « metres par seconde par
 * seconde ». `undefined` quand un mot n'est pas une unité.
 */
export function uniteComposee(texte: string): { facteur: number; dimension: Dimension; symbole: string } | undefined {
  const morceaux = texte.trim().split(/\s+par\s+/u);
  const unites = morceaux.map((m) => (/^\S+$/u.test(m) ? uniteDeMesure(m) : undefined));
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
];
const BASES = ['m', 'kg', 's', 'A', 'rad'];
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
  [FORCE, 'une force'],
  [PUISSANCE, 'une puissance'],
  [TENSION, 'une tension'],
  [[1, 0, -1, 0, 0], 'une vitesse'],
  [[1, 0, -2, 0, 0], 'une accélération'],
  [[2, 0, 0, 0, 0], 'une surface'],
  [[3, 0, 0, 0, 0], 'un volume'],
];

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
