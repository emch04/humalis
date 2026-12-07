/**
 * La référence des fonctions mathématiques arrondies exactement : la valeur mathématique exacte, arrondie au plus
 * près en nombre de 64 bits (à égalité, vers le nombre pair).
 *
 * Le calcul se fait en entiers BigInt, en virgule fixe (un entier N vaut N / 2^S), avec une borne d'erreur tenue à
 * chaque opération. Si l'intervalle [N - E, N + E] ne s'arrondit pas en un seul nombre, on recommence avec deux fois
 * plus de chiffres (la boucle de Ziv) : comme ces fonctions ne rendent jamais un nombre exact ni un milieu exact hors
 * des cas particuliers (traités à part), la boucle s'arrête toujours.
 *
 * Ce code est écrit à part des fonctions qu'il vérifie : aucune table, π par la formule de Machin, ln 2 par la série
 * de l'argument tangente hyperbolique, d'autres réductions d'argument. Il est lent (de 20 µs à quelques ms par
 * appel) et ne sert qu'aux essais. Les cas particuliers suivent la norme de JavaScript (ECMAScript, § Math).
 */

export type FonctionExacte = 'sin' | 'cos' | 'tan' | 'asin' | 'acos' | 'atan' | 'exp' | 'log' | 'atan2' | 'pow';

const vue = new DataView(new ArrayBuffer(8));

/** |x| = m · 2^e, pour x fini et non nul. */
function decomposer(x: number): { m: bigint; e: number } {
  vue.setFloat64(0, Math.abs(x));
  const b = vue.getBigUint64(0);
  const be = Number(b >> 52n);
  const f = b & ((1n << 52n) - 1n);
  return be === 0 ? { m: f, e: -1074 } : { m: f | (1n << 52n), e: be - 1075 };
}

function longueur(n: bigint): number {
  return n === 0n ? 0 : n.toString(2).length;
}

/** Le plancher de log2 |x|, pour x fini et non nul. */
function exposant(x: number): number {
  const { m, e } = decomposer(x);
  return longueur(m) - 1 + e;
}

/** m · 2^(e + S), tronqué vers le bas (exact quand e + S ≥ 0). */
function aEchelle(m: bigint, e: number, S: number): bigint {
  const d = e + S;
  return d >= 0 ? m << BigInt(d) : m >> BigInt(-d);
}

const un = (S: number) => 1n << BigInt(S);
/** a · b à l'échelle S, tronqué vers zéro (une unité d'erreur au plus). */
const mul = (a: bigint, b: bigint, S: number) => (a * b) / (1n << BigInt(S));
/** a / b à l'échelle S (une unité d'erreur au plus). */
const div = (a: bigint, b: bigint, S: number) => (a << BigInt(S)) / b;
const abs = (a: bigint) => (a < 0n ? -a : a);

/** La racine carrée entière (le plancher de √n). */
function racine(n: bigint): bigint {
  if (n < 2n) return n;
  let x = 1n << BigInt(Math.ceil(longueur(n) / 2));
  for (;;) {
    const y = (x + n / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
}

// ─── Les constantes ─────────────────────────────────────────────────────

/** atan(1/k) à l'échelle S, par une série alternée ; l'erreur est au plus le nombre de termes. */
function atanInverse(k: bigint, S: number): bigint {
  const k2 = k * k;
  let terme = un(S) / k;
  let somme = terme;
  for (let n = 1n, signe = -1n; terme !== 0n; n++, signe = -signe) {
    terme /= k2;
    somme += (signe * terme) / (2n * n + 1n);
  }
  return somme;
}

/** atanh(1/k) à l'échelle S. */
function atanhInverse(k: bigint, S: number): bigint {
  const k2 = k * k;
  let terme = un(S) / k;
  let somme = terme;
  for (let n = 1n; terme !== 0n; n++) {
    terme /= k2;
    somme += terme / (2n * n + 1n);
  }
  return somme;
}

const GARDE_CONSTANTES = 40;
let piGarde = { S: 0, v: 0n };
let ln2Garde = { S: 0, v: 0n };

/** π à l'échelle S, à trois unités près : 16 atan(1/5) − 4 atan(1/239) (Machin), calculé avec 40 bits de plus. */
export function pi(S: number): bigint {
  if (piGarde.S < S + GARDE_CONSTANTES) {
    const T = 2 * (S + GARDE_CONSTANTES) + 64;
    piGarde = { S: T, v: 16n * atanInverse(5n, T) - 4n * atanInverse(239n, T) };
  }
  return piGarde.v >> BigInt(piGarde.S - S);
}

/** ln 2 = 2 atanh(1/3), à l'échelle S, à trois unités près. */
export function ln2(S: number): bigint {
  if (ln2Garde.S < S + GARDE_CONSTANTES) {
    const T = 2 * (S + GARDE_CONSTANTES) + 64;
    ln2Garde = { S: T, v: 2n * atanhInverse(3n, T) };
  }
  return ln2Garde.v >> BigInt(ln2Garde.S - S);
}

// ─── L'arrondi au plus près ─────────────────────────────────────────────

function deuxPuissance(u: number): number {
  // 2^u exactement, pour −1074 ≤ u ≤ 1023.
  if (u >= -1022) {
    vue.setBigUint64(0, BigInt(u + 1023) << 52n);
    return vue.getFloat64(0);
  }
  vue.setBigUint64(0, 1n << BigInt(u + 1074));
  return vue.getFloat64(0);
}

/** N · 2^−S (N ≥ 0) arrondi au plus près, à égalité vers le nombre pair, en nombre de 64 bits. */
export function arrondiExact(N: bigint, S: number): number {
  if (N === 0n) return 0;
  const L = longueur(N);
  const e2 = L - 1 - S; // N · 2^−S est dans [2^e2, 2^(e2+1))
  if (e2 > 1023) return Infinity;
  const u = Math.max(e2 - 52, -1074); // le poids du dernier bit du résultat
  const decalage = S + u;
  let q: bigint;
  if (decalage <= 0) q = N << BigInt(-decalage);
  else {
    q = N >> BigInt(decalage);
    const reste = N - (q << BigInt(decalage));
    const moitie = 1n << BigInt(decalage - 1);
    if (reste > moitie || (reste === moitie && (q & 1n) === 1n)) q++;
  }
  if (q === 0n) return 0;
  if (q === 1n << 53n) {
    if (u + 53 > 1023) return Infinity;
    return deuxPuissance(u + 53);
  }
  return Number(q) * deuxPuissance(u);
}

/** Un résultat calculé : |valeur| ∈ [N − E, N + E] · 2^−S, et son signe. */
interface Calcul {
  N: bigint;
  S: number;
  E: bigint;
  negatif: boolean;
}

function arrondiSur(c: Calcul): number | undefined {
  if (c.N - c.E <= 0n) return undefined;
  const bas = arrondiExact(c.N - c.E, c.S);
  const haut = arrondiExact(c.N + c.E, c.S);
  if (bas !== haut) return undefined;
  return c.negatif ? -bas : bas;
}

// ─── Les séries ─────────────────────────────────────────────────────────

/** sin r et cos r à l'échelle S, pour |r| ≤ 1 : leur erreur est au plus `E` unités (sans celle de r). */
function sinCos(R: bigint, S: number): { s: bigint; c: bigint; E: bigint } {
  const R2 = mul(R, R, S);
  let terme = R;
  let s = R;
  let n = 0n;
  let termes = 0n;
  for (let k = 1n; terme !== 0n; k++) {
    terme = mul(terme, R2, S) / ((2n * k) * (2n * k + 1n));
    s += k % 2n === 1n ? -terme : terme;
    n++;
  }
  termes = n;
  terme = un(S);
  let c = un(S);
  n = 0n;
  for (let k = 1n; terme !== 0n; k++) {
    terme = mul(terme, R2, S) / ((2n * k - 1n) * (2n * k));
    c += k % 2n === 1n ? -terme : terme;
    n++;
  }
  if (n > termes) termes = n;
  return { s, c, E: 3n * termes + 6n };
}

/** atan t à l'échelle S, pour 0 ≤ t ≤ 1 ; rend la valeur et sa borne d'erreur (celle de t comprise : `Et`). */
function atanReduit(T: bigint, S: number, Et: bigint): { v: bigint; E: bigint } {
  // Trois fois t ← t / (1 + √(1 + t²)) : atan t = 8 atan t', avec t' ≤ tan(π/32).
  let E = Et;
  const UN = un(S);
  for (let i = 0; i < 3; i++) {
    const r = racine((UN + mul(T, T, S)) << BigInt(S));
    T = div(T, UN + r, S);
    E = E / 2n + 3n;
  }
  const T2 = mul(T, T, S);
  let terme = T;
  let somme = T;
  let n = 0n;
  for (let k = 1n; terme !== 0n; k++) {
    terme = mul(terme, T2, S);
    somme += (k % 2n === 1n ? -terme : terme) / (2n * k + 1n);
    n++;
  }
  return { v: 8n * somme, E: 8n * (E + 2n * n + 4n) };
}

// ─── Les fonctions, à une précision donnée ──────────────────────────────

function calculer(f: FonctionExacte, x: number, y: number, P: number): Calcul {
  switch (f) {
    case 'exp': {
      const k = Math.round(x / Math.LN2);
      const S = P + 64;
      const T = S + 24;
      const { m, e } = decomposer(x);
      const X = x < 0 ? -aEchelle(m, e, T) - 1n : aEchelle(m, e, T); // à une unité près, par défaut
      const R = (X - BigInt(k) * ln2(T)) >> 24n; // |erreur| ≤ (1 + 3|k|)/2^24 + 1 < 2 unités
      let terme = un(S);
      let somme = un(S);
      let n = 0n;
      for (let i = 1n; terme !== 0n; i++) {
        terme = mul(terme, R, S) / i;
        somme += terme;
        n++;
      }
      // exp(r ± 2 unités) : au plus 2 · 1,5 unités ; la série : au plus 2 unités par terme.
      return { N: somme, S: S - k, E: 2n * n + 8n, negatif: false };
    }
    case 'log': {
      const S = P + 64 + 64;
      const { v, E } = logSigne(x, S);
      return { N: abs(v), S, E, negatif: v < 0n };
    }
    case 'pow': {
      // x^y = exp(y · log x), x > 0, hors des valeurs exactes (traitées à part) ; log x assez précis pour que
      // y · log x soit sûr à 2 unités près (échelle T).
      const S = P + 64;
      const T = S + 24;
      const dy = decomposer(y);
      const SL = Math.max(T + dy.e + longueur(dy.m) + 16, 96);
      const L = logSigne(x, SL);
      const d = SL - dy.e - T;
      let Z = (y < 0 ? -1n : 1n) * dy.m * L.v;
      Z = Z >= 0n ? Z >> BigInt(d) : -((-Z) >> BigInt(d));
      const zd = Number(Z >> BigInt(Math.max(0, longueur(abs(Z)) - 60))) * 2 ** (Math.max(0, longueur(abs(Z)) - 60) - T);
      const k = Math.round(zd / Math.LN2);
      const R = (Z - BigInt(k) * ln2(T)) >> 24n;
      let terme = un(S);
      let somme = un(S);
      let n = 0n;
      for (let i = 1n; terme !== 0n; i++) {
        terme = mul(terme, R, S) / i;
        somme += terme;
        n++;
      }
      return { N: somme, S: S - k, E: 2n * n + 8n, negatif: false };
    }
    case 'sin':
    case 'cos':
    case 'tan': {
      const { m, e } = decomposer(x);
      const ex = exposant(x);
      const S = P + 128 + Math.max(0, -ex);
      const W = S + Math.max(0, ex + 2) + 24;
      const P2 = pi(W) >> 1n; // π/2 à 2 unités près (à l'échelle W)
      const XW = aEchelle(m, e, W); // exact
      const q = (2n * XW + P2) / (2n * P2); // l'entier le plus proche de |x| / (π/2), ou presque
      const R = (XW - q * P2) >> BigInt(W - S); // erreur ≤ 2q / 2^(W−S) + 1 < 2 unités
      const { s, c, E: Eserie } = sinCos(R, S);
      const E = Eserie + 2n;
      const quadrant = Number(q % 4n);
      const sinus = [s, c, -s, -c][quadrant]!;
      const cosinus = [c, -s, -c, s][quadrant]!;
      if (f === 'sin') return { N: abs(sinus), S, E, negatif: (sinus < 0n) !== x < 0 };
      if (f === 'cos') return { N: abs(cosinus), S, E, negatif: cosinus < 0n };
      // tan = sin / cos, et sa borne : (E + |t| E) / |cos| + 1, majorée par excès.
      const t = div(sinus, cosinus, S);
      const ac = abs(cosinus) - E;
      if (ac <= 0n) return { N: 1n, S, E: 2n, negatif: false }; // trop près d'un pôle : on recommence plus loin
      const Et = ((E << BigInt(S)) + abs(t) * E) / ac + 2n;
      return { N: abs(t), S, E: Et, negatif: (t < 0n) !== x < 0 };
    }
    case 'atan': {
      const { m, e } = decomposer(x);
      const ex = exposant(x);
      if (ex < 0) {
        const S = P + 64 + Math.max(0, -ex);
        const r = atanReduit(aEchelle(m, e, S), S, 0n);
        return { N: r.v, S, E: r.E, negatif: x < 0 };
      }
      const S = P + 64;
      const inverse = (un(2 * S)) / aEchelle(m, e, S); // à une unité près
      const r = atanReduit(inverse, S, 1n);
      return { N: (pi(S) >> 1n) - r.v, S, E: r.E + 2n, negatif: x < 0 };
    }
    case 'asin':
    case 'acos': {
      const { m, e } = decomposer(x);
      const ex = exposant(x);
      const S = P + 64 + Math.max(0, -ex);
      const A = aEchelle(m, e, S); // exact
      const C = racine((un(2 * S) - A * A)); // √(1 − x²) à l'échelle S, à une unité près
      const demiPi = pi(S) >> 1n;
      const pres = 2n * A * A <= un(2 * S); // |x| ≤ 1/√2
      if (f === 'asin') {
        const r = pres ? atanReduit(div(A, C, S), S, 3n) : atanReduit(div(C, A, S), S, 3n);
        return pres ? { N: r.v, S, E: r.E, negatif: x < 0 } : { N: demiPi - r.v, S, E: r.E + 2n, negatif: x < 0 };
      }
      const r = pres ? atanReduit(div(A, C, S), S, 3n) : atanReduit(div(C, A, S), S, 3n);
      const acosAbs = pres ? demiPi - r.v : r.v; // acos |x|
      return x < 0 ? { N: pi(S) - acosAbs, S, E: r.E + 6n, negatif: false } : { N: acosAbs, S, E: r.E + 2n, negatif: false };
    }
    case 'atan2': {
      // atan2(y, x), y et x finis et non nuls.
      const dy = decomposer(y);
      const dx = decomposer(x);
      const petit = Math.abs(y) <= Math.abs(x);
      const [num, den] = petit ? [dy, dx] : [dx, dy];
      const logRapport = longueur(num.m) + num.e - (longueur(den.m) + den.e);
      const S = P + 64 + (x > 0 ? Math.max(0, -logRapport) : 0);
      const d = num.e - den.e + S;
      const T = d >= 0 ? (num.m << BigInt(d)) / den.m : num.m / (den.m << BigInt(-d));
      const r = atanReduit(T, S, 1n);
      const a = petit ? r.v : (pi(S) >> 1n) - r.v; // atan |y/x|
      const v = x > 0 ? a : pi(S) - a;
      return { N: v, S, E: r.E + 6n, negatif: y < 0 };
    }
  }
}

/** log x (x > 0) à l'échelle S, signé : |log x − v/2^S| ≤ E/2^S. */
function logSigne(x: number, S: number): { v: bigint; E: bigint } {
  const { m, e } = decomposer(x);
  const L = longueur(m);
  let E2 = e + L - 1; // x = u · 2^E2, 1 ≤ u < 2
  let U = aEchelle(m, -(L - 1), S); // exact
  if (U * U > 2n * un(S) * un(S)) {
    U >>= 1n; // exact : U a au plus 53 bits significatifs, S > 53
    E2 += 1;
  }
  const UN = un(S);
  const T = div(U - UN, U + UN, S);
  const T2 = mul(T, T, S);
  let terme = T;
  let somme = T;
  let n = 0n;
  for (let k = 1n; terme !== 0n; k++) {
    terme = mul(terme, T2, S);
    somme += terme / (2n * k + 1n);
    n++;
  }
  // t à une unité près : log u à 2,1 unités ; la série : 2 unités par terme (doublées) ; ln 2 : 3 unités par 2.
  return { v: 2n * somme + BigInt(E2) * ln2(S), E: 4n * n + 3n * BigInt(Math.abs(E2)) + 12n };
}

/** num / (den · 2^S) (num, den > 0) arrondi au plus près, exactement (un bit collant pour le reste). */
function arrondiRationnel(num: bigint, den: bigint, S: number): number {
  const K = Math.max(0, 140 + longueur(den) - longueur(num));
  const q = (num << BigInt(K)) / den;
  const reste = (num << BigInt(K)) - q * den;
  return arrondiExact(2n * q + (reste === 0n ? 0n : 1n), K + 1 + S);
}

/** La racine 2^k-ième entière de m, si elle est exacte. */
function racineExacte(m: bigint, k: number): bigint | undefined {
  let r = m;
  for (let i = 0; i < k; i++) {
    const s = racine(r);
    if (s * s !== r) return undefined;
    r = s;
  }
  return r;
}

/** x^y (x > 0, x ≠ 1, y fini non nul) quand c'est un rationnel : son arrondi exact ; sinon undefined. */
function puissanceRationnelle(x: number, y: number): number | undefined {
  let { m, e } = decomposer(x);
  while ((m & 1n) === 0n) {
    m >>= 1n;
    e++;
  }
  if (Number.isInteger(y)) {
    if (m === 1n) return arrondiExact(1n, -Math.max(-5000, Math.min(5000, e * y)));
    if (Math.abs(y) > 4096) return undefined;
    const p = m ** BigInt(Math.abs(y));
    if (y > 0) return arrondiExact(p, -e * y);
    return arrondiRationnel(1n, p, -e * y);
  }
  // y = n / 2^k, n impair.
  const dy = decomposer(y);
  let n = dy.m;
  let k = -dy.e;
  while ((n & 1n) === 0n) {
    n >>= 1n;
    k--;
  }
  if (k > 64 || e % 2 ** k !== 0) return undefined;
  const E = (e / 2 ** k) * Number(n) * (y < 0 ? -1 : 1);
  if (m === 1n) return arrondiExact(1n, -Math.max(-5000, Math.min(5000, E)));
  if (k > 6) return undefined;
  const r = racineExacte(m, k);
  if (r === undefined || n > 4096n) return undefined;
  const p = r ** n;
  return y > 0 ? arrondiExact(p, -E) : arrondiRationnel(1n, p, -E);
}

// ─── Les cas particuliers (ECMAScript, § 21.3.2) ────────────────────────

function particulier(f: FonctionExacte, x: number, y: number): number | undefined {
  if (f === 'pow') {
    // Number::exponentiate (ECMAScript § 6.1.6.1.3) ; x est la base, y l'exposant.
    if (Number.isNaN(y)) return NaN;
    if (y === 0) return 1;
    if (Number.isNaN(x)) return NaN;
    const ay = Math.abs(y);
    const impair = Number.isInteger(ay) && ay < 2 ** 53 && ay % 2 === 1;
    if (x === Infinity) return y > 0 ? Infinity : 0;
    if (x === -Infinity) return y > 0 ? (impair ? -Infinity : Infinity) : impair ? -0 : 0;
    if (Object.is(x, 0)) return y > 0 ? 0 : Infinity;
    if (Object.is(x, -0)) return y > 0 ? (impair ? -0 : 0) : impair ? -Infinity : Infinity;
    if (ay === Infinity) {
      if (Math.abs(x) === 1) return NaN;
      return Math.abs(x) > 1 === y > 0 ? Infinity : 0;
    }
    if (x < 0 && !Number.isInteger(y)) return NaN;
    return undefined;
  }
  const nan = Number.isNaN(x) || (f === 'atan2' && Number.isNaN(y));
  if (nan) return NaN;
  switch (f) {
    case 'sin':
    case 'tan':
      if (!Number.isFinite(x)) return NaN;
      if (x === 0) return x;
      return undefined;
    case 'cos':
      if (!Number.isFinite(x)) return NaN;
      if (x === 0) return 1;
      return undefined;
    case 'asin':
      if (Math.abs(x) > 1) return NaN;
      if (x === 0) return x;
      return undefined;
    case 'acos':
      if (Math.abs(x) > 1) return NaN;
      if (x === 1) return 0;
      return undefined;
    case 'atan':
      if (x === 0) return x;
      if (x === Infinity) return arrondiExact(pi(200) >> 1n, 200);
      if (x === -Infinity) return -arrondiExact(pi(200) >> 1n, 200);
      return undefined;
    case 'exp':
      if (x === 0) return 1;
      if (x === Infinity) return Infinity;
      if (x === -Infinity) return 0;
      return undefined;
    case 'log':
      if (x === 0) return -Infinity;
      if (x < 0) return NaN;
      if (x === Infinity) return Infinity;
      if (x === 1) return 0;
      return undefined;
    case 'atan2': {
      const PI = arrondiExact(pi(200), 200);
      const PI2 = arrondiExact(pi(200) >> 1n, 200);
      const PI4 = arrondiExact(pi(200) >> 2n, 200);
      const PI34 = arrondiExact((3n * pi(200)) >> 2n, 200);
      const signe = (v: number) => (y < 0 || Object.is(y, -0) ? -v : v);
      if (y === 0) {
        if (x > 0 || Object.is(x, 0)) return y;
        return signe(PI);
      }
      if (x === 0) return signe(PI2);
      if (Number.isFinite(y)) {
        if (x === Infinity) return signe(0);
        if (x === -Infinity) return signe(PI);
        return undefined;
      }
      if (x === Infinity) return signe(PI4);
      if (x === -Infinity) return signe(PI34);
      return signe(PI2);
    }
  }
}

/**
 * La valeur exacte arrondie au plus près de f(x) (ou de atan2(x, y) : y d'abord, comme Math.atan2). Pour atan2, `x`
 * est l'ordonnée et `y` l'abscisse.
 */
export function reference(f: FonctionExacte, x: number, y = 0): number {
  const [a, b] = f === 'atan2' ? [y, x] : [x, y];
  const p = particulier(f, a, b);
  if (p !== undefined) return p;
  // Hors de toute échelle : exp(x) dépasse le plus grand nombre (x > 710) ou tombe sous la moitié du plus petit
  // (x < −746).
  if (f === 'exp' && x > 710) return Infinity;
  if (f === 'exp' && x < -746) return 0;
  if (f === 'pow') {
    // La base négative (y entier) : le signe à part.
    const signe = x < 0 && Number.isInteger(y) && Math.abs(y) < 2 ** 53 && Math.abs(y) % 2 === 1 ? -1 : 1;
    const ax = Math.abs(x);
    if (ax === 1) return signe;
    const r = puissanceRationnelle(ax, y);
    if (r !== undefined) return signe * r;
    // Une estimation grossière de y · log x : loin au-delà des bornes, le résultat est 0 ou l'infini.
    const z = y * Math.log(ax);
    if (z > 800) return signe * Infinity;
    if (z < -800) return signe * 0;
    for (let P = 160; P <= 8000; P *= 2) {
      const r2 = arrondiSur(calculer('pow', ax, y, P));
      if (r2 !== undefined) return signe * r2;
    }
    throw new Error(`la référence n'a pas su arrondir pow(${x}, ${y})`);
  }
  for (let P = 160; P <= 8000; P *= 2) {
    const r = arrondiSur(calculer(f, a, b, P));
    if (r !== undefined) return r;
  }
  throw new Error(`la référence n'a pas su arrondir ${f}(${x}${f === 'atan2' ? `, ${y}` : ''})`);
}

/**
 * Pour mesurer une erreur : la valeur de f(x) calculée sur P bits et plus (|valeur − (−1)^negatif · N/2^S| ≤ E/2^S),
 * hors des cas particuliers. Pour atan2, `x` est l'ordonnée et `y` l'abscisse.
 */
export function valeurPrecise(f: FonctionExacte, x: number, y = 0, P = 400): { N: bigint; S: number; E: bigint; negatif: boolean } {
  const [a, b] = f === 'atan2' ? [y, x] : [x, y];
  return calculer(f, a, b, P);
}
