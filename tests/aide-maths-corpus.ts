/**
 * Les corpus des essais des fonctions mathématiques arrondies exactement : des tirages au hasard (graine fixe), les
 * nombres délicats (multiples de π/2, bornes des réductions, sous-normaux, ±0, ±∞, NaN…) et les pires cas d'arrondi
 * publiés (tests/donnees/maths-pires-cas.txt).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FonctionExacte } from './aide-maths-reference.js';

const vue = new DataView(new ArrayBuffer(8));

/** Les 64 bits d'un nombre, en hexadécimal (16 chiffres). */
export const bits = (x: number) => (vue.setFloat64(0, x), vue.getUint32(0).toString(16).padStart(8, '0') + vue.getUint32(4).toString(16).padStart(8, '0'));
/** Le nombre de 16 chiffres hexadécimaux. */
export function deBits(h: string): number {
  vue.setUint32(0, parseInt(h.slice(0, 8), 16));
  vue.setUint32(4, parseInt(h.slice(8, 16), 16));
  return vue.getFloat64(0);
}
/** Un NaN s'écrit d'une seule façon : JavaScript ne distingue pas leurs bits. */
export const ecrit = (x: number) => (Number.isNaN(x) ? 'nan' : bits(x));

export function suivant(x: number): number {
  vue.setFloat64(0, x);
  vue.setBigUint64(0, vue.getBigUint64(0) + 1n);
  return vue.getFloat64(0);
}
export function precedent(x: number): number {
  vue.setFloat64(0, x);
  vue.setBigUint64(0, vue.getBigUint64(0) - 1n);
  return vue.getFloat64(0);
}

/** Un tirage au hasard reproductible (mulberry32). */
export function hasard(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Les nombres délicats : multiples de 90° et de π/2, très grands, très petits, négatifs, bornes des réductions. */
export function delicats(): number[] {
  const l: number[] = [0, -0, Infinity, -Infinity, NaN, Number.MIN_VALUE, -Number.MIN_VALUE, Number.MAX_VALUE, -Number.MAX_VALUE, 2.2250738585072014e-308, -2.2250738585072014e-308, 1, -1, 0.5, -0.5, 2, 1e-300, 1e300, -1e300, 2 ** -26, 2 ** -27, 2 ** -28, 2 ** -54, 2 ** -53, 2 ** 31, 2 ** 52, 2 ** 53, 2 ** 1023];
  const RAD = Math.PI / 180;
  for (let k = -1440; k <= 1440; k++) {
    l.push(k * RAD, (k * 90) * RAD, ((k * 90) * RAD) / 2, (k * Math.PI) / 2, (k * Math.PI) / 4, k * Math.PI, k, k / 1440);
  }
  for (const p of [1e5, 1e8, 1e10, 1e15, 1e20, 1e22, 1e50, 1e100, 1e200, 1e308]) for (const s of [1, -1]) l.push(s * p, s * p * Math.PI);
  // Autour des bornes : π/4, 3π/4, 2^31 (réductions), exp (709,78…, −745,13…, −708,39…), ±1 et 1/2 (asin, acos),
  // 1 (log), 2^-26 et 2^-27 (petits arguments).
  const bornes = [Math.PI / 4, (3 * Math.PI) / 4, Math.PI / 2, Math.PI, 2 ** 31, 2 ** 31 * Math.PI, 709.782712893384, -745.1332191019411, -708.3964185322641, 0.5 * Math.LN2, 1.5 * Math.LN2, 1, 0.5, 2 ** -26, 2 ** -27, deBits('3e57137449123ef6'), deBits('3f7b21c475e6362a'), deBits('4062ded8e34a9035'), deBits('434d02967c31cdb5'), 1 - 1 / 512, 1 + 1 / 512, Math.SQRT2, Math.SQRT1_2];
  for (const b of bornes) {
    let x = b;
    let y = b;
    for (let i = 0; i < 20; i++) {
      l.push(x, -x, y, -y);
      x = suivant(x);
      y = precedent(y);
    }
  }
  for (let e = -1074; e < 1024; e += 7) l.push(2 ** e, -(2 ** e));
  return l;
}

/** Le corpus : des angles de jeu (degrés convertis), des nombres de tous ordres, des bits au hasard. */
export function corpus(n: number, graine: number): number[] {
  const a = hasard(graine);
  const l = delicats();
  for (let i = 0; i < n; i++) {
    switch (i % 6) {
      case 0: l.push((a() - 0.5) * 720 * (Math.PI / 180)); break;
      case 1: l.push((a() - 0.5) * 40); break;
      case 2: l.push((a() - 0.5) * 2.2); break;
      case 3: l.push((a() - 0.5) * 10 ** (a() * 40 - 20)); break;
      case 4: l.push(1 + (a() - 0.5) * 2 ** -(a() * 50)); break;
      default: {
        vue.setUint32(0, (a() * 2 ** 32) >>> 0);
        vue.setUint32(4, (a() * 2 ** 32) >>> 0);
        l.push(vue.getFloat64(0));
      }
    }
  }
  return l;
}

/** Un essai : la fonction, et ses arguments (atan2 : y, puis x). */
export interface Cas {
  f: FonctionExacte;
  x: number;
  y: number;
}

/** Les pires cas d'arrondi publiés (un tirage fixe des fichiers du projet CORE-MATH). */
export function piresCas(): Cas[] {
  const texte = readFileSync(join(import.meta.dirname, 'donnees', 'maths-pires-cas.txt'), 'utf8');
  const l: Cas[] = [];
  for (const ligne of texte.split('\n')) {
    if (!ligne || ligne.startsWith('#')) continue;
    const [f, a, b] = ligne.split(' ');
    l.push({ f: f as FonctionExacte, x: deBits(a!), y: b ? deBits(b) : 0 });
  }
  return l;
}

export const FONCTIONS: FonctionExacte[] = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'exp', 'log', 'atan2'];

/** Les essais d'un corpus pour toutes les fonctions : chaque nombre, et pour atan2 des couples (y, x). */
export function casDuCorpus(xs: number[], ys: number[]): Cas[] {
  const l: Cas[] = [];
  for (const f of FONCTIONS) {
    for (let i = 0; i < xs.length; i++) {
      // Les fonctions qui ne connaissent que [−1, 1] : on y ramène la moitié des nombres.
      const x = (f === 'asin' || f === 'acos') && i % 2 === 1 && Number.isFinite(xs[i]!) ? xs[i]! % 1 : xs[i]!;
      l.push({ f, x, y: ys[i]! });
    }
  }
  return l;
}

/** Le corpus de la puissance : des couples (base, exposant). */
export function corpusPuissance(n: number, graine: number): Cas[] {
  const a = hasard(graine);
  const l: Cas[] = [];
  const bases = [0, -0, Infinity, -Infinity, NaN, 1, -1, 2, -2, 0.5, -0.5, 3, -3, 10, Math.E, Math.PI, 1e-300, 1e300, Number.MIN_VALUE, Number.MAX_VALUE, 1 + 2 ** -52, 1 - 2 ** -53, 1 + 1e-10, 0.1, 7, 1.5, -1.5, 2 ** -537, 2 ** 511];
  const exposants = [0, -0, Infinity, -Infinity, NaN, 1, -1, 2, -2, 0.5, -0.5, 3, -3, 1 / 3, 1.5, -1.5, 2.5, 10, -10, 0.1, 100, 1074, 1075, -1074, -1075, 1e10, -1e10, 1e-10, 2 ** -60, 7, 63, 64, 53, 54, 1023, 1024, 0.25, 0.125, 2 ** 52 + 1, 2 ** 53, 2 ** 60];
  for (const x of bases) for (const y of exposants) l.push({ f: 'pow', x, y });
  // Des valeurs exactes et des milieux exacts : 3^34 et 5^23 ont 54 bits (milieux) ; (2^18 − 1)^(3/2) aussi ;
  // r^(1/2), r^(3/2), r^(1/4)… pour des carrés et des puissances quatrièmes parfaits.
  l.push({ f: 'pow', x: 3, y: 34 }, { f: 'pow', x: 5, y: 23 }, { f: 'pow', x: (2 ** 18 - 1) ** 2, y: 1.5 }, { f: 'pow', x: -3, y: 34 }, { f: 'pow', x: -3, y: 33 }, { f: 'pow', x: 3, y: -34 }, { f: 'pow', x: 0.5, y: 1075 }, { f: 'pow', x: 0.5, y: 1074 }, { f: 'pow', x: 2, y: -1075 }, { f: 'pow', x: 2, y: 1023.5 }, { f: 'pow', x: 4, y: 511.75 });
  for (let r = 3; r < 3000; r += 2) {
    l.push({ f: 'pow', x: r * r, y: 1.5 }, { f: 'pow', x: r * r, y: 0.5 }, { f: 'pow', x: r * r * r * r, y: 0.75 }, { f: 'pow', x: r * r * r * r, y: 0.25 }, { f: 'pow', x: (r * r) / 1024, y: 2.5 }, { f: 'pow', x: r, y: Math.floor(54 / Math.log2(r)) }, { f: 'pow', x: r, y: Math.floor(54 / Math.log2(r)) + 1 });
  }
  for (let i = 0; i < n; i++) {
    let x: number;
    let y: number;
    switch (i % 9) {
      case 0: x = a() * 10; y = (a() - 0.5) * 20; break;
      case 1: x = a() * 2; y = Math.floor((a() - 0.5) * 80); break;
      case 2: x = 0.5 + a(); y = (a() - 0.5) * 400; break;
      case 3: x = 10 ** ((a() - 0.5) * 60); y = (a() - 0.5) * 16; break;
      case 4: x = a() * 100; y = [0.5, 1.5, 2.5, -0.5, 1 / 3, 0.25, 3, -2, -3, 4][Math.floor(a() * 10)]!; break;
      case 5: x = -a() * 10; y = Math.floor((a() - 0.5) * 40); break;
      case 6: x = 1 + (a() - 0.5) * 2 ** -(a() * 40); y = (a() - 0.5) * 10 ** (a() * 12); break;
      case 7: x = Math.floor(a() * 1000) + 1; y = Math.floor((a() - 0.3) * 40); break;
      default: x = 10 ** ((a() - 0.5) * 600); y = (a() - 0.5) * 4; break;
    }
    l.push({ f: 'pow', x, y });
  }
  return l;
}
