/**
 * Une copie stricte de fdlibm en TypeScript (sans opération fusionnée : JavaScript arrondit chaque opération), la
 * référence des essais de `humalis.gd` (cible Godot, étape G5). Elle suit, opération par opération, la même source que
 * le portage GDScript (src/base/ieee754.cc de V8), et prend ses constantes dans CONSTANTES_FDLIBM.
 *
 * Licence de fdlibm : Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved. Developed at SunSoft, a Sun
 * Microsystems, Inc. business. Permission to use, copy, modify, and distribute this software is freely granted,
 * provided that this notice is preserved. Adaptation de V8 : Copyright 2016 the V8 project authors (licence de type BSD).
 */
import { CONSTANTES_FDLIBM } from '../src/cibles/godot/fdlibm.js';

const vue = new DataView(new ArrayBuffer(8));
const haut = (d: number) => (vue.setFloat64(0, d), vue.getInt32(0));
const bas = (d: number) => (vue.setFloat64(0, d), vue.getUint32(4));
export const mots = (h: number, l: number) => (vue.setUint32(0, h >>> 0), vue.setUint32(4, l >>> 0), vue.getFloat64(0));
const avecBas = (d: number, l: number) => (vue.setFloat64(0, d), vue.setUint32(4, l >>> 0), vue.getFloat64(0));
const avecHaut = (d: number, h: number) => (vue.setFloat64(0, d), vue.setUint32(0, h >>> 0), vue.getFloat64(0));
const foisDeux = (x: number, n: number) => {
  while (n > 1000) { x *= mots(0x7fe00000, 0); n -= 1023; }
  while (n < -1000) { x *= mots(0x00100000, 0); n += 1022; }
  return x * mots((0x3ff + n) * 0x100000, 0);
};

const K = Object.fromEntries(CONSTANTES_FDLIBM.map(([nom, h, l]) => [nom.replace(/^_fd_/, ''), mots(h, l)])) as Record<string, number>;
const DEUX_SUR_PI = [0xa2f983, 0x6e4e44, 0x1529fc, 0x2757d1, 0xf534dd, 0xc0db62, 0x95993c, 0x439041, 0xfe5163, 0xabdebb, 0xc561b7, 0x246e3a, 0x424dd2, 0xe00649, 0x2eea09, 0xd1921c, 0xfe1deb, 0x1cb129, 0xa73ee8, 0x8235f5, 0x2ebb44, 0x84e99c, 0x7026b4, 0x5f7e41, 0x3991d6, 0x398353, 0x39f49c, 0x845f8b, 0xbdf928, 0x3b1ff8, 0x97ffde, 0x05980f, 0xef2f11, 0x8b5a0a, 0x6d1f6d, 0x367ecf, 0x27cb09, 0xb74f46, 0x3f669e, 0x5fea2d, 0x7527ba, 0xc7ebe5, 0xf17b3d, 0x0739f7, 0x8a5292, 0xea6bfb, 0x5fb11f, 0x8d5d08, 0x560330, 0x46fc7b, 0x6babf0, 0xcfbc20, 0x9af436, 0x1da9e3, 0x91615e, 0xe61b08, 0x659985, 0x5f14a0, 0x68408d, 0xffd880, 0x4d7327, 0x310606, 0x1556ca, 0x73a8c9, 0x60e27b, 0xc08c6b];
const NPIO2_HAUT = [0x3ff921fb, 0x400921fb, 0x4012d97c, 0x401921fb, 0x401f6a7a, 0x4022d97c, 0x4025fdbb, 0x402921fb, 0x402c463a, 0x402f6a7a, 0x4031475c, 0x4032d97c, 0x40346b9c, 0x4035fdbb, 0x40378fdb, 0x403921fb, 0x403ab41b, 0x403c463a, 0x403dd85a, 0x403f6a7a, 0x40407e4c, 0x4041475c, 0x4042106c, 0x4042d97c, 0x4043a28c, 0x40446b9c, 0x404534ac, 0x4045fdbb, 0x4046c6cb, 0x40478fdb, 0x404858eb, 0x404921fb];
const PIO2 = ['PIO2_0', 'PIO2_24', 'PIO2_48', 'PIO2_72', 'PIO2_96', 'PIO2_120', 'PIO2_144', 'PIO2_168'].map((n) => K[n]!);
const D24 = 16777216, DM24 = 1 / 16777216;
const tronque = (x: number) => Math.trunc(x);

function reduireGrand(x: number[], y: number[], e0: number, nx: number): number {
  const jk = 4, jp = 4;
  const iq = new Array<number>(20).fill(0), f = new Array<number>(20).fill(0), fq = new Array<number>(20).fill(0), q = new Array<number>(20).fill(0);
  const jx = nx - 1;
  let jv = tronque((e0 - 3) / 24);
  if (jv < 0) jv = 0;
  let q0 = e0 - 24 * (jv + 1);
  let j = jv - jx, i: number, k: number, fw: number, z: number, n: number, ih: number, carry: number;
  const m = jx + jk;
  for (i = 0; i <= m; i++, j++) f[i] = j < 0 ? 0 : DEUX_SUR_PI[j]!;
  for (i = 0; i <= jk; i++) { for (j = 0, fw = 0; j <= jx; j++) fw += x[j]! * f[jx + i - j]!; q[i] = fw; }
  let jz = jk;
  for (;;) {
    for (i = 0, j = jz, z = q[jz]!; j > 0; i++, j--) { fw = tronque(DM24 * z); iq[i] = tronque(z - D24 * fw); z = q[j - 1]! + fw; }
    z = foisDeux(z, q0);
    z -= 8 * Math.floor(z * 0.125);
    n = tronque(z);
    z -= n;
    ih = 0;
    if (q0 > 0) { i = iq[jz - 1]! >> (24 - q0); n += i; iq[jz - 1]! -= i << (24 - q0); ih = iq[jz - 1]! >> (23 - q0); }
    else if (q0 === 0) ih = iq[jz - 1]! >> 23;
    else if (z >= 0.5) ih = 2;
    if (ih > 0) {
      n += 1; carry = 0;
      for (i = 0; i < jz; i++) { j = iq[i]!; if (carry === 0) { if (j !== 0) { carry = 1; iq[i] = 0x1000000 - j; } } else iq[i] = 0xffffff - j; }
      if (q0 === 1) iq[jz - 1]! &= 0x7fffff; else if (q0 === 2) iq[jz - 1]! &= 0x3fffff;
      if (ih === 2) { z = 1 - z; if (carry !== 0) z -= foisDeux(1, q0); }
    }
    if (z === 0) {
      for (j = 0, i = jz - 1; i >= jk; i--) j |= iq[i]!;
      if (j === 0) {
        for (k = 1; jk >= k && iq[jk - k] === 0; k++);
        for (i = jz + 1; i <= jz + k; i++) { f[jx + i] = DEUX_SUR_PI[jv + i]!; for (j = 0, fw = 0; j <= jx; j++) fw += x[j]! * f[jx + i - j]!; q[i] = fw; }
        jz += k;
        continue;
      }
    }
    break;
  }
  if (z === 0) { jz -= 1; q0 -= 24; while (iq[jz] === 0) { jz--; q0 -= 24; } }
  else {
    z = foisDeux(z, -q0);
    if (z >= D24) { fw = tronque(DM24 * z); iq[jz] = tronque(z - D24 * fw); jz += 1; q0 += 24; iq[jz] = fw; }
    else iq[jz] = tronque(z);
  }
  fw = foisDeux(1, q0);
  for (i = jz; i >= 0; i--) { q[i] = fw * iq[i]!; fw *= DM24; }
  for (i = jz; i >= 0; i--) { for (fw = 0, k = 0; k <= jp && k <= jz - i; k++) fw += PIO2[k]! * q[i + k]!; fq[jz - i] = fw; }
  for (fw = 0, i = jz; i >= 0; i--) fw += fq[i]!;
  y[0] = ih === 0 ? fw : -fw;
  fw = fq[0]! - fw;
  for (i = 1; i <= jz; i++) fw += fq[i]!;
  y[1] = ih === 0 ? fw : -fw;
  return n & 7;
}

function reduire(x: number, y: number[]): number {
  const hx = haut(x), ix = hx & 0x7fffffff;
  let z: number, w: number, t: number, r: number, n: number;
  if (ix <= 0x3fe921fb) { y[0] = x; y[1] = 0; return 0; }
  if (ix < 0x4002d97c) {
    if (hx > 0) {
      z = x - K.PIO2_1!;
      if (ix !== 0x3ff921fb) { y[0] = z - K.PIO2_1T!; y[1] = (z - y[0]) - K.PIO2_1T!; } else { z -= K.PIO2_2!; y[0] = z - K.PIO2_2T!; y[1] = (z - y[0]) - K.PIO2_2T!; }
      return 1;
    }
    z = x + K.PIO2_1!;
    if (ix !== 0x3ff921fb) { y[0] = z + K.PIO2_1T!; y[1] = (z - y[0]) + K.PIO2_1T!; } else { z += K.PIO2_2!; y[0] = z + K.PIO2_2T!; y[1] = (z - y[0]) + K.PIO2_2T!; }
    return -1;
  }
  if (ix <= 0x413921fb) {
    t = Math.abs(x); n = tronque(t * K.INVPIO2! + 0.5); const fn = n;
    r = t - fn * K.PIO2_1!; w = fn * K.PIO2_1T!;
    if (n < 32 && ix !== NPIO2_HAUT[n - 1]) y[0] = r - w;
    else {
      const j = ix >> 20; y[0] = r - w; let i = j - ((haut(y[0]) >> 20) & 0x7ff);
      if (i > 16) {
        t = r; w = fn * K.PIO2_2!; r = t - w; w = fn * K.PIO2_2T! - ((t - r) - w); y[0] = r - w; i = j - ((haut(y[0]) >> 20) & 0x7ff);
        if (i > 49) { t = r; w = fn * K.PIO2_3!; r = t - w; w = fn * K.PIO2_3T! - ((t - r) - w); y[0] = r - w; }
      }
    }
    y[1] = (r - y[0]) - w;
    if (hx < 0) { y[0] = -y[0]; y[1] = -y[1]; return -n; }
    return n;
  }
  if (ix >= 0x7ff00000) { y[0] = y[1] = x - x; return 0; }
  z = avecBas(0, bas(x));
  const e0 = (ix >> 20) - 1046;
  z = avecHaut(z, ix - e0 * 0x100000);
  const tx = [0, 0, 0];
  for (let i = 0; i < 2; i++) { tx[i] = tronque(z); z = (z - tx[i]!) * D24; }
  tx[2] = z;
  let nx = 3;
  while (tx[nx - 1] === 0) nx--;
  n = reduireGrand(tx, y, e0, nx);
  if (hx < 0) { y[0] = -y[0]; y[1] = -y[1]; return -n; }
  return n;
}

function noyauSin(x: number, y: number, iy: number): number {
  if ((haut(x) & 0x7fffffff) < 0x3e400000 && tronque(x) === 0) return x;
  const z = x * x, v = z * x, r = K.S2! + z * (K.S3! + z * (K.S4! + z * (K.S5! + z * K.S6!)));
  return iy === 0 ? x + v * (K.S1! + z * r) : x - ((z * (0.5 * y - v * r) - y) - v * K.S1!);
}
function noyauCos(x: number, y: number): number {
  const ix = haut(x) & 0x7fffffff;
  if (ix < 0x3e400000 && tronque(x) === 0) return 1;
  const z = x * x, r = z * (K.C1! + z * (K.C2! + z * (K.C3! + z * (K.C4! + z * (K.C5! + z * K.C6!)))));
  if (ix < 0x3fd33333) return 1 - (0.5 * z - (z * r - x * y));
  const qx = ix > 0x3fe90000 ? 0.28125 : mots(ix - 0x00200000, 0);
  return (1 - qx) - ((0.5 * z - qx) - (z * r - x * y));
}
function noyauTan(x: number, y: number, iy: number): number {
  const hx = haut(x), ix = hx & 0x7fffffff;
  let z: number, w: number, v: number, s: number;
  if (ix < 0x3e300000 && tronque(x) === 0) {
    if (((ix | bas(x)) | (iy + 1)) === 0) return 1 / Math.abs(x);
    if (iy === 1) return x;
    w = x + y; z = avecBas(w, 0); v = y - (z - x);
    const a = -1 / w, t = avecBas(a, 0); s = 1 + t * z;
    return t + a * (s + t * v);
  }
  if (ix >= 0x3fe59428) { if (hx < 0) { x = -x; y = -y; } z = K.PIO4! - x; w = K.PIO4LO! - y; x = z + w; y = 0; }
  z = x * x; w = z * z;
  let r = K.T1! + w * (K.T3! + w * (K.T5! + w * (K.T7! + w * (K.T9! + w * K.T11!))));
  v = z * (K.T2! + w * (K.T4! + w * (K.T6! + w * (K.T8! + w * (K.T10! + w * K.T12!)))));
  s = z * x;
  r = y + z * (s * (r + v) + y);
  r += K.T0! * s;
  w = x + r;
  if (ix >= 0x3fe59428) { v = iy; return (1 - ((hx >> 30) & 2)) * (v - 2 * (x - (w * w / (w + v) - r))); }
  if (iy === 1) return w;
  z = avecBas(w, 0); v = r - (z - x);
  const a = -1 / w, t = avecBas(a, 0); s = 1 + t * z;
  return t + a * (s + t * v);
}

export function sin(x: number): number {
  const ix = haut(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) return noyauSin(x, 0, 0);
  if (ix >= 0x7ff00000) return x - x;
  const y = [0, 0];
  switch (reduire(x, y) & 3) {
    case 0: return noyauSin(y[0]!, y[1]!, 1);
    case 1: return noyauCos(y[0]!, y[1]!);
    case 2: return -noyauSin(y[0]!, y[1]!, 1);
    default: return -noyauCos(y[0]!, y[1]!);
  }
}
export function cos(x: number): number {
  const ix = haut(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) return noyauCos(x, 0);
  if (ix >= 0x7ff00000) return x - x;
  const y = [0, 0];
  switch (reduire(x, y) & 3) {
    case 0: return noyauCos(y[0]!, y[1]!);
    case 1: return -noyauSin(y[0]!, y[1]!, 1);
    case 2: return -noyauCos(y[0]!, y[1]!);
    default: return noyauSin(y[0]!, y[1]!, 1);
  }
}
export function tan(x: number): number {
  const ix = haut(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) return noyauTan(x, 0, 1);
  if (ix >= 0x7ff00000) return x - x;
  const y = [0, 0];
  const n = reduire(x, y);
  return noyauTan(y[0]!, y[1]!, 1 - ((n & 1) << 1));
}

const rapportAsin = (z: number) => (z * (K.PS0! + z * (K.PS1! + z * (K.PS2! + z * (K.PS3! + z * (K.PS4! + z * K.PS5!)))))) / (1 + z * (K.QS1! + z * (K.QS2! + z * (K.QS3! + z * K.QS4!))));
export function asin(x: number): number {
  const hx = haut(x), ix = hx & 0x7fffffff;
  let t: number;
  if (ix >= 0x3ff00000) {
    if (((ix - 0x3ff00000) | bas(x)) === 0) return x * K.PIO2_HI! + x * K.PIO2_LO!;
    return NaN;
  }
  if (ix < 0x3fe00000) {
    if (ix < 0x3e400000) return x;
    t = x * x;
    return x + x * rapportAsin(t);
  }
  let w = 1 - Math.abs(x);
  t = w * 0.5;
  let p = t * (K.PS0! + t * (K.PS1! + t * (K.PS2! + t * (K.PS3! + t * (K.PS4! + t * K.PS5!)))));
  let q = 1 + t * (K.QS1! + t * (K.QS2! + t * (K.QS3! + t * K.QS4!)));
  const s = Math.sqrt(t);
  if (ix >= 0x3fef3333) { w = p / q; t = K.PIO2_HI! - (2 * (s + s * w) - K.PIO2_LO!); }
  else {
    w = avecBas(s, 0);
    const c = (t - w * w) / (s + w), r = p / q;
    p = 2 * s * r - (K.PIO2_LO! - 2 * c);
    q = K.PIO4! - 2 * w;
    t = K.PIO4! - (p - q);
  }
  return hx > 0 ? t : -t;
}
export function acos(x: number): number {
  const hx = haut(x), ix = hx & 0x7fffffff;
  if (ix >= 0x3ff00000) {
    if (((ix - 0x3ff00000) | bas(x)) === 0) return hx > 0 ? 0 : K.PI! + 2 * K.PIO2_LO!;
    return NaN;
  }
  if (ix < 0x3fe00000) {
    if (ix <= 0x3c600000) return K.PIO2_HI! + K.PIO2_LO!;
    const z = x * x;
    return K.PIO2_HI! - (x - (K.PIO2_LO! - x * rapportAsin(z)));
  }
  if (hx < 0) {
    const z = (1 + x) * 0.5, s = Math.sqrt(z), w = rapportAsin(z) * s - K.PIO2_LO!;
    return K.PI! - 2 * (s + w);
  }
  const z = (1 - x) * 0.5, s = Math.sqrt(z), df = avecBas(s, 0), c = (z - df * df) / (s + df), w = rapportAsin(z) * s + c;
  return 2 * (df + w);
}
const ATANHI = ['ATANHI0', 'ATANHI1', 'ATANHI2', 'ATANHI3'].map((n) => K[n]!), ATANLO = ['ATANLO0', 'ATANLO1', 'ATANLO2', 'ATANLO3'].map((n) => K[n]!);
export function atan(x: number): number {
  const hx = haut(x), ix = hx & 0x7fffffff;
  let id = -1;
  if (ix >= 0x44100000) {
    if (ix > 0x7ff00000 || (ix === 0x7ff00000 && bas(x) !== 0)) return x + x;
    return hx > 0 ? ATANHI[3]! + ATANLO[3]! : -ATANHI[3]! - ATANLO[3]!;
  }
  if (ix < 0x3fdc0000) { if (ix < 0x3e400000) return x; }
  else {
    x = Math.abs(x);
    if (ix < 0x3ff30000) {
      if (ix < 0x3fe60000) { id = 0; x = (2 * x - 1) / (2 + x); } else { id = 1; x = (x - 1) / (x + 1); }
    } else if (ix < 0x40038000) { id = 2; x = (x - 1.5) / (1 + 1.5 * x); } else { id = 3; x = -1 / x; }
  }
  let z = x * x;
  const w = z * z;
  const s1 = z * (K.AT0! + w * (K.AT2! + w * (K.AT4! + w * (K.AT6! + w * (K.AT8! + w * K.AT10!)))));
  const s2 = w * (K.AT1! + w * (K.AT3! + w * (K.AT5! + w * (K.AT7! + w * K.AT9!))));
  if (id < 0) return x - x * (s1 + s2);
  z = ATANHI[id]! - ((x * (s1 + s2) - ATANLO[id]!) - x);
  return hx < 0 ? -z : z;
}
export function atan2(y: number, x: number): number {
  const hx = haut(x), lx = bas(x), ix = hx & 0x7fffffff, hy = haut(y), ly = bas(y), iy = hy & 0x7fffffff;
  if ((ix | (lx !== 0 ? 1 : 0)) > 0x7ff00000 || (iy | (ly !== 0 ? 1 : 0)) > 0x7ff00000) return x + y;
  if (hx === 0x3ff00000 && lx === 0) return atan(y);
  let m = ((hy >> 31) & 1) | ((hx >> 30) & 2);
  if ((iy | ly) === 0) return m <= 1 ? y : m === 2 ? K.PI! : -K.PI!;
  if ((ix | lx) === 0) return hy < 0 ? -K.PIO2_HI! : K.PIO2_HI!;
  if (ix === 0x7ff00000) {
    if (iy === 0x7ff00000) return [K.PIO4!, -K.PIO4!, 3 * K.PIO4!, -3 * K.PIO4!][m]!;
    return [0, -0, K.PI!, -K.PI!][m]!;
  }
  if (iy === 0x7ff00000) return hy < 0 ? -K.PIO2_HI! : K.PIO2_HI!;
  const k = (iy - ix) >> 20;
  let z: number;
  if (k > 60) { z = K.PIO2_HI! + 0.5 * K.PI_LO!; m &= 1; }
  else if (hx < 0 && k < -60) z = 0;
  else z = atan(Math.abs(y / x));
  switch (m) {
    case 0: return z;
    case 1: return -z;
    case 2: return K.PI! - (z - K.PI_LO!);
    default: return (z - K.PI_LO!) - K.PI!;
  }
}
export function exp(x: number): number {
  let hx = haut(x) >>> 0;
  const xsb = (hx >>> 31) & 1;
  hx &= 0x7fffffff;
  let hi = 0, lo = 0, k = 0;
  if (hx >= 0x40862e42) {
    if (hx >= 0x7ff00000) { if (((hx & 0xfffff) | bas(x)) !== 0) return x + x; return xsb === 0 ? x : 0; }
    if (x > K.O_SEUIL!) return Infinity;
    if (x < K.U_SEUIL!) return 0;
  }
  if (hx > 0x3fd62e42) {
    if (hx < 0x3ff0a2b2) {
      if (x === 1) return K.E!;
      hi = x - (xsb === 0 ? K.LN2HI! : -K.LN2HI!); lo = xsb === 0 ? K.LN2LO! : -K.LN2LO!; k = 1 - xsb - xsb;
    } else {
      k = tronque(K.INVLN2! * x + (xsb === 0 ? 0.5 : -0.5));
      hi = x - k * K.LN2HI!; lo = k * K.LN2LO!;
    }
    x = hi - lo;
  } else if (hx < 0x3e300000) return 1 + x;
  const t = x * x;
  const deuxK = k >= -1021 ? mots(0x3ff00000 + k * 0x100000, 0) : mots(0x3ff00000 + (k + 1000) * 0x100000, 0);
  const c = x - t * (K.P1! + t * (K.P2! + t * (K.P3! + t * (K.P4! + t * K.P5!))));
  if (k === 0) return 1 - ((x * c) / (c - 2) - x);
  const y = 1 - ((lo - (x * c) / (2 - c)) - hi);
  if (k >= -1021) return k === 1024 ? y * 2 * K.DEUX_1023! : y * deuxK;
  return y * deuxK * K.DEUX_M1000!;
}
export function log(x: number): number {
  let hx = haut(x);
  const lx = bas(x);
  let k = 0;
  if (hx < 0x00100000) {
    if (((hx & 0x7fffffff) | lx) === 0) return -Infinity;
    if (hx < 0) return NaN;
    k -= 54; x *= K.DEUX_54!; hx = haut(x);
  }
  if (hx >= 0x7ff00000) return x + x;
  k += (hx >> 20) - 1023;
  hx &= 0x000fffff;
  let i = (hx + 0x95f64) & 0x100000;
  x = avecHaut(x, hx | (i ^ 0x3ff00000));
  k += i >> 20;
  const f = x - 1, dk = k;
  if ((0x000fffff & (2 + hx)) < 3) {
    if (f === 0) return k === 0 ? 0 : dk * K.LN2HI! + dk * K.LN2LO!;
    const r = f * f * (0.5 - K.TIERS! * f);
    return k === 0 ? f - r : dk * K.LN2HI! - ((r - dk * K.LN2LO!) - f);
  }
  const s = f / (2 + f), z = s * s;
  i = hx - 0x6147a;
  const w = z * z, j = 0x6b851 - hx;
  const t1 = w * (K.LG2! + w * (K.LG4! + w * K.LG6!)), t2 = z * (K.LG1! + w * (K.LG3! + w * (K.LG5! + w * K.LG7!)));
  i |= j;
  const r = t2 + t1;
  if (i > 0) {
    const hfsq = 0.5 * f * f;
    return k === 0 ? f - (hfsq - s * (hfsq + r)) : dk * K.LN2HI! - ((hfsq - (s * (hfsq + r) + dk * K.LN2LO!)) - f);
  }
  return k === 0 ? f - s * (f - r) : dk * K.LN2HI! - ((s * (f - r) - dk * K.LN2LO!) - f);
}
