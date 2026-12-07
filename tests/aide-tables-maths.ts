/**
 * Les tables des fonctions mathématiques arrondies exactement de humalis.gd (src/cibles/godot/maths-tables.ts),
 * calculées avec la référence en haute précision (tests/aide-precision.ts). Un essai vérifie que le fichier du
 * compilateur est bien celui que ce calcul écrit.
 */
import { G, LN2, PI, PI_2, PI_LONG, atanG, dd, expG, logG, sinCosG } from './aide-precision.js';

const vue = new DataView(new ArrayBuffer(8));
const mots = (x: number) => (vue.setFloat64(0, x), `0x${vue.getUint32(0).toString(16).padStart(8, '0').toUpperCase()}, 0x${vue.getUint32(4).toString(16).padStart(8, '0').toUpperCase()}`);
/** Un nombre de 64 bits tronqué à `n` bits significatifs. */
function tronque(x: number, n: number): number {
  vue.setFloat64(0, x);
  const b = vue.getBigUint64(0);
  vue.setBigUint64(0, b & ~((1n << BigInt(53 - n)) - 1n));
  return vue.getFloat64(0);
}
const liste = (nombres: number[]) => nombres.map(mots).join(',\n  ');
const ddDe = (a: G) => dd(a);

export function tablesMaths(): string {
  const exp = Array.from({ length: 64 }, (_, j) => ddDe(expG(G.divEntier(G.mul(LN2, G.entier(j)), 64)))).flat();
  const log: number[] = [];
  for (let i = 90; i <= 181; i++) {
    // r : l'inverse du milieu de la case, sur 20 bits (i = 128 : exactement 1).
    const r = i === 128 ? 1 : Math.round((128 / (i + 0.5)) * 2 ** 20) / 2 ** 20;
    const [h, l] = ddDe(G.neg(logG(G.depuis(r))));
    log.push(r, h, l);
  }
  const sinCos: number[] = [];
  for (let j = 0; j <= 50; j++) {
    const { s, c } = sinCosG(G.divEntier(G.entier(j), 64));
    sinCos.push(...ddDe(s), ...ddDe(c));
  }
  const atan = Array.from({ length: 65 }, (_, j) => ddDe(atanG(G.divEntier(G.entier(j), 64)))).flat();
  // 1/n! (n = 0 … 13) et 1/n (n = 1 … 17), en double-double.
  let f = G.entier(1);
  const factorielles: number[] = [];
  for (let n = 0; n <= 13; n++) {
    if (n > 0) f = G.mul(f, G.entier(n));
    factorielles.push(...ddDe(G.div(G.entier(1), f)));
  }
  const inverses = Array.from({ length: 17 }, (_, i) => ddDe(G.div(G.entier(1), G.entier(i + 1)))).flat();
  // ln 2 / 64 en trois morceaux (le premier de 36 bits : k·L1 est exact pour |k| < 2^17) ; ln 2 en deux (42 bits, puis
  // le reste : E·L2_1 est exact pour |E| < 2^11).
  const l64 = G.divEntier(LN2, 64);
  const l1 = tronque(G.arrondi(l64), 36);
  const l2 = G.arrondi(G.sub(l64, G.depuis(l1)));
  const l3 = G.arrondi(G.sub(G.sub(l64, G.depuis(l1)), G.depuis(l2)));
  const ln2h = tronque(G.arrondi(LN2), 42);
  const [ln2l, ln2ll] = ddDe(G.sub(LN2, G.depuis(ln2h)));
  const constantes = [l1, l2, l3, ln2h, ln2l, ln2ll, ...ddDe(PI), ...ddDe(PI_2), G.arrondi(G.div(G.entier(64), LN2))];
  // Les constantes du chemin lent : π et ln 2 sur 400 bits après la virgule, 2/π sur 1 800 bits.
  const hexa = (a: G, n: number) => {
    const m = a.e + n >= 0 ? a.m << BigInt(a.e + n) : a.m >> BigInt(-(a.e + n));
    return m.toString(16).toUpperCase();
  };
  const deuxSurPi = { m: (1n << BigInt(1801 - PI_LONG.e)) / PI_LONG.m, e: -1800 };
  return `/**
 * Les tables des fonctions mathématiques arrondies exactement (humalis.gd, cible Godot) : écrites par
 * tests/aide-tables-maths.ts depuis la référence en haute précision ; un essai vérifie qu'elles n'ont pas changé.
 * Chaque nombre est donné par ses bits (mot haut, mot bas).
 */

/** 2^(j/64), j = 0 … 63, en double-double. */
export const T_EXP = [
  ${liste(exp)},
];

/** Pour i = 90 … 181 : r (l'inverse du milieu de [i/128, (i+1)/128], sur 20 bits), puis -log(r) en double-double. */
export const T_LOG = [
  ${liste(log)},
];

/** Pour j = 0 … 50 : sin(j/64) et cos(j/64), en double-double. */
export const T_SIN_COS = [
  ${liste(sinCos)},
];

/** atan(j/64), j = 0 … 64, en double-double. */
export const T_ATAN = [
  ${liste(atan)},
];

/** 1/n!, n = 0 … 13, en double-double. */
export const T_FACTORIELLES = [
  ${liste(factorielles)},
];

/** 1/n, n = 1 … 17, en double-double. */
export const T_INVERSES = [
  ${liste(inverses)},
];

/** ln2/64 en trois morceaux ; ln 2 en trois ; π et π/2 en double-double ; 64/ln2. */
export const T_CONSTANTES = [
  ${liste(constantes)},
];

/** π et ln 2 multipliés par 2^400, et 2/π par 2^1800 (tronqués), en hexadécimal : le chemin lent. */
export const PI_HEXA = '${hexa(PI, 400)}';
export const LN2_HEXA = '${hexa(LN2, 400)}';
export const DEUX_SUR_PI_HEXA = '${hexa(deuxSurPi, 1800)}';
`;
}
