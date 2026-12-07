/**
 * La référence des fonctions mathématiques arrondies exactement (cible Godot) : sinus, cosinus, tangente, arc sinus,
 * arc cosinus, arc tangente, atan2, exponentielle et logarithme calculés en haute précision (des nombres flottants en
 * BigInt, 400 bits), puis arrondis au plus près en nombres de 64 bits. C'est la vérité des essais de humalis.gd ;
 * elle est indépendante du code GDScript (autre arithmétique, autres algorithmes), et recoupée à la main avec mpmath
 * et avec Chrome (voir le compte rendu).
 *
 * Les grands nombres : x = m · 2^e, m entier (BigInt) de P bits environ.
 */

const P = 400n;
const PN = 400;

/** Un flottant en grande précision : m · 2^e. */
export interface G {
  m: bigint;
  e: number;
}

const bits = (m: bigint): number => (m === 0n ? 0 : (m < 0n ? -m : m).toString(2).length);

/** Ramène la mantisse à P bits (troncature vers zéro : l'erreur relative reste sous 2^-399). */
export function norm(a: G): G {
  if (a.m === 0n) return { m: 0n, e: 0 };
  const b = bits(a.m);
  if (b > PN) {
    const d = b - PN;
    return { m: a.m >> BigInt(d), e: a.e + d };
  }
  if (b < PN) {
    const d = PN - b;
    return { m: a.m << BigInt(d), e: a.e - d };
  }
  return a;
}
// Le décalage arithmétique vers la droite d'un BigInt négatif arrondit vers -∞ ; on travaille en valeur absolue.
function decaler(m: bigint, d: number): bigint {
  if (d >= 0) return m << BigInt(d);
  return m < 0n ? -((-m) >> BigInt(-d)) : m >> BigInt(-d);
}

export const G = {
  depuis(x: number): G {
    if (x === 0) return { m: 0n, e: 0 };
    const v = new DataView(new ArrayBuffer(8));
    v.setFloat64(0, x);
    const tout = v.getBigUint64(0);
    const signe = tout >> 63n ? -1n : 1n;
    const champ = Number((tout >> 52n) & 0x7ffn);
    let m = tout & ((1n << 52n) - 1n);
    let e: number;
    if (champ === 0) e = -1074;
    else {
      m |= 1n << 52n;
      e = champ - 1075;
    }
    return norm({ m: signe * m, e });
  },
  entier(n: bigint | number): G {
    return norm({ m: BigInt(n), e: 0 });
  },
  mul(a: G, b: G): G {
    return norm({ m: a.m * b.m, e: a.e + b.e });
  },
  add(a: G, b: G): G {
    if (a.m === 0n) return b;
    if (b.m === 0n) return a;
    const e = Math.min(a.e, b.e);
    // On garde au plus 2P bits sous le plus grand : au-delà, le plus petit ne compte pas.
    const haut = Math.max(a.e + bits(a.m), b.e + bits(b.m));
    const bas = Math.max(e, haut - 2 * PN - 8);
    return norm({ m: decaler(a.m, a.e - bas) + decaler(b.m, b.e - bas), e: bas });
  },
  sub(a: G, b: G): G {
    return G.add(a, { m: -b.m, e: b.e });
  },
  div(a: G, b: G): G {
    if (b.m === 0n) throw new Error('division par zéro');
    const s = 2 * PN + 8;
    return norm({ m: (a.m << BigInt(s)) / b.m, e: a.e - b.e - s });
  },
  divEntier(a: G, n: bigint | number): G {
    return G.div(a, G.entier(n));
  },
  sqrt(a: G): G {
    if (a.m < 0n) throw new Error('racine d’un nombre négatif');
    if (a.m === 0n) return a;
    // √(m·2^e) : e rendu pair, m étendu, racine entière.
    let m = a.m;
    let e = a.e;
    if (e % 2 !== 0) {
      m <<= 1n;
      e -= 1;
    }
    const ajout = 2 * PN + 8;
    m <<= BigInt(ajout * 2);
    e -= ajout * 2;
    let r = 1n << BigInt(Math.ceil(bits(m) / 2) + 1);
    for (;;) {
      const t = (r + m / r) >> 1n;
      if (t >= r) break;
      r = t;
    }
    while (r * r > m) r -= 1n;
    return norm({ m: r, e: e / 2 });
  },
  abs(a: G): G {
    return { m: a.m < 0n ? -a.m : a.m, e: a.e };
  },
  neg(a: G): G {
    return { m: -a.m, e: a.e };
  },
  signe(a: G): number {
    return a.m === 0n ? 0 : a.m < 0n ? -1 : 1;
  },
  /** Le nombre de 64 bits le plus proche (arrondi au plus près, à égalité le pair), sous-normaux et infinis compris. */
  arrondi(a: G): number {
    if (a.m === 0n) return 0;
    const negatif = a.m < 0n;
    const m = negatif ? -a.m : a.m;
    const exp = a.e + bits(m) - 1;
    // Le poids du dernier bit gardé : 53 bits, moins pour un sous-normal.
    const lsb = Math.max(exp - 52, -1074);
    const d = lsb - a.e;
    let q: bigint;
    if (d > 0) {
      q = m >> BigInt(d);
      const reste = m - (q << BigInt(d));
      const moitie = 1n << BigInt(d - 1);
      if (reste > moitie || (reste === moitie && (q & 1n) === 1n)) q += 1n;
    } else q = m << BigInt(-d);
    const resultat = lsb > 971 ? (q === 0n ? 0 : Infinity) : Number(q) * 2 ** lsb;
    return negatif ? -resultat : resultat;
  },
};

// ─── Les constantes ──────────────────────────────────────────────────────

/** π par la formule de Machin, à `n` bits. */
function piBits(n: number): G {
  const s = BigInt(n + 32);
  const un = 1n << s;
  const arctanInv = (k: bigint) => {
    let somme = 0n;
    let terme = un / k;
    const k2 = k * k;
    for (let i = 1n; terme !== 0n; i += 2n) {
      somme += (i % 4n === 1n ? 1n : -1n) * (terme / i);
      terme /= k2;
    }
    return somme;
  };
  return { m: 16n * arctanInv(5n) - 4n * arctanInv(239n), e: -Number(s) };
}
/** ln 2 = 2 atanh(1/3), à `n` bits. */
function ln2Bits(n: number): G {
  const s = BigInt(n + 32);
  const un = 1n << s;
  let somme = 0n;
  let terme = un / 3n;
  for (let i = 1n; terme !== 0n; i += 2n) {
    somme += terme / i;
    terme /= 9n;
  }
  return norm({ m: 2n * somme, e: -Number(s) });
}

/** π avec assez de chiffres pour réduire les plus grands angles (2^1024). */
export const PI_LONG = piBits(2400);
export const PI = norm(PI_LONG);
export const PI_2 = norm({ m: PI.m, e: PI.e - 1 });
export const LN2 = ln2Bits(PN + 40);

// ─── Les fonctions ───────────────────────────────────────────────────────

const PETIT = -(PN + 20);
/** Assez petit pour être négligé devant 1 (sous 2^-(P+20)). */
const negligeable = (a: G) => a.m === 0n || a.e + bits(a.m) < PETIT;

/** e^x par la série de Taylor, x réduit (|x| ≤ ln2/2), puis divisé par 2^10 et élevé au carré 10 fois. */
export function expG(x: G): G {
  const r = { m: x.m, e: x.e - 10 };
  let somme = G.entier(1);
  let terme = G.entier(1);
  for (let i = 1; i < 400; i++) {
    terme = G.divEntier(G.mul(terme, r), i);
    somme = G.add(somme, terme);
    if (negligeable(terme)) break;
  }
  for (let i = 0; i < 10; i++) somme = G.mul(somme, somme);
  return somme;
}

export function exp(x: number): number {
  if (Number.isNaN(x)) return NaN;
  if (x === Infinity) return Infinity;
  if (x === -Infinity) return 0;
  if (x === 0) return 1;
  if (x > 710) return Infinity;
  if (x < -746) return 0;
  const k = Math.round(x / Math.LN2);
  const r = G.sub(G.depuis(x), G.mul(G.entier(k), LN2));
  const v = expG(r);
  return G.arrondi({ m: v.m, e: v.e + k });
}

/** log(x) = e·ln2 + 2 atanh((m - 1)/(m + 1)), m ∈ [√½, √2). */
export function log(x: number): number {
  if (Number.isNaN(x) || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return Infinity;
  if (x === 1) return 0;
  return G.arrondi(logG(G.depuis(x)));
}

/** Le logarithme d'un grand nombre positif. */
export function logG(a: G): G {
  // a = m·2^k, m ∈ [√½, √2).
  let k = a.e + bits(a.m) - 1;
  let m: G = { m: a.m, e: a.e - k };
  if (G.arrondi(m) > Math.SQRT2) {
    k += 1;
    m = { m: m.m, e: m.e - 1 };
  }
  const t = G.div(G.sub(m, G.entier(1)), G.add(m, G.entier(1)));
  const t2 = G.mul(t, t);
  let somme = t;
  let puissance = t;
  for (let i = 3; i < 2000; i += 2) {
    puissance = G.mul(puissance, t2);
    const terme = G.divEntier(puissance, i);
    somme = G.add(somme, terme);
    if (negligeable(terme)) break;
  }
  return G.add(G.mul(G.entier(k), LN2), { m: somme.m, e: somme.e + 1 });
}

/** x réduit modulo π/2 : n (mod 4) et le reste r, |r| ≤ π/4 (π de 2 400 bits : assez jusqu'à 2^1024). */
function reduire(x: number): { n: number; r: G } {
  const a = G.depuis(x);
  if (Math.abs(x) < Math.PI / 4) return { n: 0, r: a };
  // n = round(x / (π/2)) exactement, avec π long.
  const piLong2 = { m: PI_LONG.m, e: PI_LONG.e - 1 };
  // x / (π/2) en entier : x = m·2^e ; m·2^e·2^s / (π/2 · 2^s).
  const s = 2500;
  const num = decaler(a.m, a.e + s);
  const den = decaler(piLong2.m, piLong2.e + s);
  let n = num / den;
  const reste = num - n * den;
  // Arrondi au plus proche.
  if (2n * (reste < 0n ? -reste : reste) > den) n += num < 0n ? -1n : 1n;
  // r = x - n·π/2, avec π long (l'annulation garde assez de bits).
  const r = { m: num - n * den, e: -s };
  return { n: Number(((n % 4n) + 4n) % 4n), r: norm(r) };
}

export function sinCosG(r: G): { s: G; c: G } {
  const r2 = G.mul(r, r);
  let s = r;
  let c = G.entier(1);
  let ts = r;
  let tc = G.entier(1);
  for (let i = 1; i < 500; i++) {
    ts = G.neg(G.divEntier(G.mul(ts, r2), (2 * i) * (2 * i + 1)));
    tc = G.neg(G.divEntier(G.mul(tc, r2), (2 * i - 1) * (2 * i)));
    s = G.add(s, ts);
    c = G.add(c, tc);
    if (negligeable(ts) && negligeable(tc)) break;
  }
  return { s, c };
}

function sinCosNombre(x: number): { s: G; c: G } {
  const { n, r } = reduire(x);
  const { s, c } = sinCosG(r);
  switch (n) {
    case 0: return { s, c };
    case 1: return { s: c, c: G.neg(s) };
    case 2: return { s: G.neg(s), c: G.neg(c) };
    default: return { s: G.neg(c), c: s };
  }
}

export function sin(x: number): number {
  if (!Number.isFinite(x)) return NaN;
  if (x === 0) return x;
  return G.arrondi(sinCosNombre(x).s);
}
export function cos(x: number): number {
  if (!Number.isFinite(x)) return NaN;
  return G.arrondi(sinCosNombre(x).c);
}
export function tan(x: number): number {
  if (!Number.isFinite(x)) return NaN;
  if (x === 0) return x;
  const { s, c } = sinCosNombre(x);
  return G.arrondi(G.div(s, c));
}

/** atan(t), t ≥ 0 : 1/t au-delà de 1, deux réductions de moitié, puis la série. */
export function atanG(t: G): G {
  if (t.m === 0n) return t;
  if (G.arrondi(t) > 1) return G.sub(PI_2, atanG(G.div(G.entier(1), t)));
  let u = t;
  for (let i = 0; i < 3; i++) u = G.div(u, G.add(G.entier(1), G.sqrt(G.add(G.entier(1), G.mul(u, u)))));
  const u2 = G.mul(u, u);
  let somme = u;
  let puissance = u;
  for (let i = 3; i < 4000; i += 2) {
    puissance = G.neg(G.mul(puissance, u2));
    const terme = G.divEntier(puissance, i);
    somme = G.add(somme, terme);
    if (negligeable(terme) || terme.e + bits(terme.m) < u.e + bits(u.m) - PN - 20) break;
  }
  return { m: somme.m, e: somme.e + 3 };
}

export function atan(x: number): number {
  if (Number.isNaN(x)) return NaN;
  if (x === 0) return x;
  if (x === Infinity) return G.arrondi(PI_2);
  if (x === -Infinity) return -G.arrondi(PI_2);
  const a = atanG(G.abs(G.depuis(x)));
  return G.arrondi(x < 0 ? G.neg(a) : a);
}

export function asin(x: number): number {
  if (Number.isNaN(x) || Math.abs(x) > 1) return NaN;
  if (x === 0) return x;
  const a = G.abs(G.depuis(x));
  const r = Math.abs(x) === 1 ? PI_2 : atanG(G.div(a, G.sqrt(G.sub(G.entier(1), G.mul(a, a)))));
  return G.arrondi(x < 0 ? G.neg(r) : r);
}

export function acos(x: number): number {
  if (Number.isNaN(x) || Math.abs(x) > 1) return NaN;
  if (x === 1) return 0;
  if (x === -1) return G.arrondi(PI);
  // acos x = 2 atan(√((1 - x)/(1 + x))).
  const a = G.depuis(x);
  const q = G.sqrt(G.div(G.sub(G.entier(1), a), G.add(G.entier(1), a)));
  const r = atanG(q);
  return G.arrondi({ m: r.m, e: r.e + 1 });
}

export function atan2(y: number, x: number): number {
  if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
  const sy = Object.is(y, -0) || y < 0 ? -1 : 1;
  if (y === 0) {
    if (x > 0 || Object.is(x, 0)) return y;
    return sy * G.arrondi(PI);
  }
  if (x === 0) return sy * G.arrondi(PI_2);
  if (!Number.isFinite(x)) {
    if (!Number.isFinite(y)) return sy * G.arrondi(x > 0 ? G.divEntier(PI, 4) : G.mul(G.divEntier(PI, 4), G.entier(3)));
    return x > 0 ? sy * 0 : sy * G.arrondi(PI);
  }
  if (!Number.isFinite(y)) return sy * G.arrondi(PI_2);
  const q = G.div(G.abs(G.depuis(y)), G.abs(G.depuis(x)));
  const a = atanG(q);
  return sy * G.arrondi(x > 0 ? a : G.sub(PI, a));
}

/** Un grand nombre en double-double : le nombre de 64 bits le plus proche, puis celui du reste. */
export function dd(a: G): [number, number] {
  const h = G.arrondi(a);
  return [h, G.arrondi(G.sub(a, G.depuis(h)))];
}

/** Les chiffres hexadécimaux d'un grand nombre positif < 4, après la virgule : `n` bits (tronqués). */
export function hexaApresVirgule(a: G, n: number): string {
  const f = decaler(a.m, a.e + n) & ((1n << BigInt(n)) - 1n);
  return f.toString(16).padStart(Math.ceil(n / 4), '0');
}

/** Les bits d'un nombre (mot haut puis mot bas), en hexadécimal. */
export function bitsDe(x: number): string {
  const v = new DataView(new ArrayBuffer(8));
  v.setFloat64(0, x);
  return v.getUint32(0).toString(16).padStart(8, '0') + v.getUint32(4).toString(16).padStart(8, '0');
}
