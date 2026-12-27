#!/usr/bin/env node
/**
 * Importe les 10 fonctions binary64 de CORE-MATH (licence MIT) et génère
 * `src/cibles/c/maths-core-math.ts` (fichiers `maths/*` pour les cibles C, Wasm, carte et ROS 2).
 *
 * Usage :
 *   node scripts/importer-core-math.mjs <chemin-vers-core-math>
 * ou avec la variable d'environnement CORE_MATH_DIR.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourceCoreMath = process.argv[2] || process.env.CORE_MATH_DIR;
if (!sourceCoreMath) {
  console.error('Indiquez le dossier des sources CORE-MATH en argument ou via CORE_MATH_DIR.');
  process.exit(1);
}
const bin64 = join(sourceCoreMath, 'src', 'binary64');

// Lecture des tables de maths-exactes-tables.ts pour alimenter maths/repli32.c sans duplication.
const tablesTs = readFileSync(join(racine, 'src/cibles/commun/maths-exactes-tables.ts'), 'utf8');

function extraireConstChaine(nom) {
  const re = new RegExp(`export const ${nom}\\s*=\\s*([\\s\\S]*?);`);
  const m = re.exec(tablesTs);
  if (!m) throw new Error(`Constante ${nom} introuvable dans maths-exactes-tables.ts`);
  const morceaux = [...m[1].matchAll(/'([^']*)'/g)].map((x) => x[1]);
  return morceaux.join('');
}

function extraireConstNombre(nom) {
  const re = new RegExp(`export const ${nom}\\s*=\\s*(\\d+);`);
  const m = re.exec(tablesTs);
  if (!m) throw new Error(`Constante ${nom} introuvable dans maths-exactes-tables.ts`);
  return Number(m[1]);
}

function doubleVersHexC(d) {
  if (Object.is(d, 0)) return '0x0p+0';
  if (Object.is(d, -0)) return '-0x0p+0';
  const neg = d < 0;
  const buf = new ArrayBuffer(8);
  const f64 = new Float64Array(buf);
  const u64 = new BigUint64Array(buf);
  f64[0] = Math.abs(d);
  const bits = u64[0];
  const exp = Number((bits >> 52n) & 0x7ffn);
  const frac = bits & ((1n << 52n) - 1n);
  let lead, e;
  if (exp === 0) {
    lead = '0';
    e = -1022;
  } else {
    lead = '1';
    e = exp - 1023;
  }
  const hex = frac.toString(16).padStart(13, '0').replace(/0+$/, '');
  const corps = hex ? `0x${lead}.${hex}p${e >= 0 ? '+' : ''}${e}` : `0x${lead}p${e >= 0 ? '+' : ''}${e}`;
  return neg ? `-${corps}` : corps;
}

function b64VersTableauDoubleC(nom, b64) {
  const buf = Buffer.from(b64, 'base64');
  const n = buf.length / 8;
  const vals = [];
  for (let i = 0; i < n; i++) vals.push(doubleVersHexC(buf.readDoubleLE(8 * i)));
  const lignes = [];
  for (let i = 0; i < vals.length; i += 4) {
    lignes.push('  ' + vals.slice(i, i + 4).join(', ') + (i + 4 < vals.length ? ',' : ''));
  }
  return `static const double ${nom}[${n}] = {\n${lignes.join('\n')}\n};`;
}

function hexaVersMembres24C(nom, hex) {
  const membres = [];
  for (let fin = hex.length; fin > 0; fin -= 6) {
    membres.push(parseInt(hex.slice(Math.max(0, fin - 6), fin), 16));
  }
  while (membres.length > 0 && membres[membres.length - 1] === 0) membres.pop();
  const lignes = [];
  for (let i = 0; i < membres.length; i += 8) {
    lignes.push('  ' + membres.slice(i, i + 8).map((v) => `0x${v.toString(16).padStart(6, '0')}U`).join(', ') + (i + 8 < membres.length ? ',' : ''));
  }
  return `static const uint32_t ${nom}[${membres.length}] = {\n${lignes.join('\n')}\n};\n#define ${nom}_LEN ${membres.length}`;
}

// ─── Adaptation minimale des fichiers CORE-MATH C ───────────────────────

const BLOC_U128 = /#if [^\n]*\r?\ntypedef unsigned _BitInt\(128\) u128;\r?\n#else\r?\ntypedef unsigned __int128 u128;\r?\n#endif/g;

function adapterCoreMath(contenu, options = {}) {
  let s = contenu.replace(/\r\n/g, '\n');
  // 1. Inclure humalis_cm_compat.h juste après le premier #include <stdint.h> ou <fenv.h> ou <errno.h> ou <stdio.h>
  if (!options.sansCompat) {
    s = s.replace(/^(#include <(?:stdint|fenv|errno|stdio|inttypes)\.h>[^\n]*)$/m, '#include "humalis_cm_compat.h"\n$1');
  }
  // 2. Remplacer la définition de u128 par celle de humalis_cm_compat.h (sans warning -pedantic)
  s = s.replace(BLOC_U128, '/* u128 fourni par humalis_cm_compat.h */');
  // 3. Garder #pragma STDC FENV_ACCESS ON hors WASI (clang WASI émet -Wignored-pragmas)
  s = s.replace(/^#pragma STDC FENV_ACCESS ON$/gm, '#if !defined(__wasi__)\n#pragma STDC FENV_ACCESS ON\n#endif');
  // 3 bis. « asm » n'existe pas en C11 strict : gcc sur un PC refusait de compiler (« __asm__ » marche partout)
  s = s.replace(/\basm\(/g, '__asm__(');
  // 4. Renommer les en-têtes internes qui se télescopent entre log/ et pow/ et atan2/
  if (options.remplacements) {
    for (const [de, vers] of options.remplacements) {
      s = s.replaceAll(de, vers);
    }
  }
  // 5. Si le fichier exige u128, le garder sous #if H_CM_HAS_U128 (sur ESP32 32 bits, repli32.c fournit ces 6 fonctions)
  if (options.gardeU128) {
    // Préserver le bloc de licence tout en haut du fichier
    const finLicence = s.indexOf('*/');
    const entete = finLicence >= 0 ? s.slice(0, finLicence + 2) + '\n' : '';
    const corps = finLicence >= 0 ? s.slice(finLicence + 2) : s;
    s = `${entete}#include "humalis_cm_compat.h"\n#if H_CM_HAS_U128\n${corps}\n#else\ntypedef int h_cm_vide_${options.gardeU128};\n#endif\n`;
  }
  return s;
}

const fichiers = new Map();

// 1. humalis_cm_compat.h
fichiers.set('maths/humalis_cm_compat.h', `/* Compatibilité C11 / WASI / 32 bits pour les sources CORE-MATH (Humalis). */
#ifndef HUMALIS_CM_COMPAT_H
#define HUMALIS_CM_COMPAT_H

#if defined(__clang__)
#pragma STDC FP_CONTRACT OFF
#endif

#include <stdint.h>
#include <fenv.h>

#if defined(H_MATHS_REPLI32)
#  define H_CM_HAS_U128 0
#elif defined(__SIZEOF_INT128__)
#  define H_CM_HAS_U128 1
__extension__ typedef unsigned __int128 u128;
#elif defined(__clang__) && __clang_major__ >= 14
#  define H_CM_HAS_U128 1
__extension__ typedef unsigned _BitInt(128) u128;
#else
#  define H_CM_HAS_U128 0
#endif

/* WASI (musl wasm32) ne définit pas les modes d'arrondi ni les drapeaux d'exception autres que FE_TONEAREST. */
#ifndef FE_TONEAREST
#define FE_TONEAREST 0
#endif
#ifndef FE_DOWNWARD
#define FE_DOWNWARD 1
#endif
#ifndef FE_UPWARD
#define FE_UPWARD 2
#endif
#ifndef FE_TOWARDZERO
#define FE_TOWARDZERO 3
#endif
#ifndef FE_INVALID
#define FE_INVALID 0
#endif
#ifndef FE_DIVBYZERO
#define FE_DIVBYZERO 0
#endif
#ifndef FE_OVERFLOW
#define FE_OVERFLOW 0
#endif
#ifndef FE_UNDERFLOW
#define FE_UNDERFLOW 0
#endif
#ifndef FE_INEXACT
#define FE_INEXACT 0
#endif

#endif
`);

// 2. humalis_maths.h
fichiers.set('maths/humalis_maths.h', `/* Les 10 fonctions mathématiques arrondies exactement (Humalis / CORE-MATH). */
#ifndef HUMALIS_MATHS_H
#define HUMALIS_MATHS_H

double h_sinus_exact(double x);
double h_cosinus_exact(double x);
double h_tangente_exact(double x);
double h_asin_exact(double x);
double h_acos_exact(double x);
double h_atan_exact(double x);
double h_atan2_exact(double y, double x);
double h_exp_exact(double x);
double h_log_exact(double x);
double h_puissance_exact(double x, double y);

#endif
`);

// 3. humalis_maths.c
fichiers.set('maths/humalis_maths.c', `/* Point d'entrée unique des 10 fonctions mathématiques exactes (CORE-MATH + règles ECMAScript de pow). */
#include "humalis_maths.h"
#include <math.h>

double cr_sin(double x);
double cr_cos(double x);
double cr_tan(double x);
double cr_asin(double x);
double cr_acos(double x);
double cr_atan(double x);
double cr_atan2(double y, double x);
double cr_exp(double x);
double cr_log(double x);
double cr_pow(double x, double y);

double h_sinus_exact(double x) { return cr_sin(x); }
double h_cosinus_exact(double x) { return cr_cos(x); }
double h_tangente_exact(double x) { return cr_tan(x); }
double h_asin_exact(double x) { return cr_asin(x); }
double h_acos_exact(double x) { return cr_acos(x); }
double h_atan_exact(double x) { return cr_atan(x); }
double h_atan2_exact(double y, double x) { return cr_atan2(y, x); }
double h_exp_exact(double x) { return cr_exp(x); }
double h_log_exact(double x) { return cr_log(x); }

double h_puissance_exact(double x, double y) {
  /* Règles ECMAScript (Math.pow) là où C99/IEEE 754 diffèrent : 1^NaN = NaN, (±1)^±Inf = NaN, x^0 = 1. */
  if (isnan(y)) return NAN;
  if (y == 0.0) return 1.0;
  if (fabs(x) == 1.0 && isinf(y)) return NAN;
  return cr_pow(x, y);
}
`);

// 4. Les 10 fonctions CORE-MATH et leurs en-têtes internes
const lireCm = (rel) => readFileSync(join(bin64, rel), 'utf8');

fichiers.set('maths/sin.c', adapterCoreMath(lireCm('sin/sin.c'), { gardeU128: 'sin' }));
fichiers.set('maths/cos.c', adapterCoreMath(lireCm('cos/cos.c'), { gardeU128: 'cos' }));
fichiers.set('maths/tan.c', adapterCoreMath(lireCm('tan/tan.c'), { gardeU128: 'tan' }));
fichiers.set('maths/asin.c', adapterCoreMath(lireCm('asin/asin.c')));
fichiers.set('maths/acos.c', adapterCoreMath(lireCm('acos/acos.c')));
fichiers.set('maths/atan.c', adapterCoreMath(lireCm('atan/atan.c')));
fichiers.set('maths/atan2_tint.h', adapterCoreMath(lireCm('atan2/tint.h')));
fichiers.set('maths/atan2.c', adapterCoreMath(lireCm('atan2/atan2.c'), {
  gardeU128: 'atan2',
  remplacements: [['#include "tint.h"', '#include "atan2_tint.h"']],
}));
fichiers.set('maths/exp.c', adapterCoreMath(lireCm('exp/exp.c')));
fichiers.set('maths/log_dint.h', adapterCoreMath(lireCm('log/dint.h')));
fichiers.set('maths/log.c', adapterCoreMath(lireCm('log/log.c'), {
  gardeU128: 'log',
  remplacements: [['#include "dint.h"', '#include "log_dint.h"']],
}));
fichiers.set('maths/pow_dint.h', adapterCoreMath(lireCm('pow/dint.h')));
fichiers.set('maths/pow_qint.h', adapterCoreMath(lireCm('pow/qint.h')));
fichiers.set('maths/pow.h', adapterCoreMath(lireCm('pow/pow.h'), {
  remplacements: [
    ['#include "dint.h"', '#include "pow_dint.h"'],
    ['#include "qint.h"', '#include "pow_qint.h"'],
  ],
}));
fichiers.set('maths/pow.c', adapterCoreMath(lireCm('pow/pow.c'), { gardeU128: 'pow' }));

// 5. maths/repli32.c : portage C11 pur (sans entier 128 bits) des 6 fonctions (sin, cos, tan, atan2, log, pow)
// pour les processeurs 32 bits sans __int128 ni _BitInt(128) (ESP32 Xtensa / RISC-V).
const bitsConstantes = extraireConstNombre('BITS_CONSTANTES');
const tablesC = [
  b64VersTableauDoubleC('SC_U1', extraireConstChaine('SC_U1')),
  b64VersTableauDoubleC('SC_U2', extraireConstChaine('SC_U2')),
  b64VersTableauDoubleC('EXP_T0', extraireConstChaine('EXP_T0')),
  b64VersTableauDoubleC('EXP_T1', extraireConstChaine('EXP_T1')),
  b64VersTableauDoubleC('LOG_INVERSE', extraireConstChaine('LOG_INVERSE')),
  b64VersTableauDoubleC('LOG_LOG_INV', extraireConstChaine('LOG_LOG_INV')),
  b64VersTableauDoubleC('ATAN_A', extraireConstChaine('ATAN_A')),
  b64VersTableauDoubleC('ATAN_C', extraireConstChaine('ATAN_C')),
  hexaVersMembres24C('PI_GRAND_MEMBRES', extraireConstChaine('PI_BITS')),
  hexaVersMembres24C('LN2_GRAND_MEMBRES', extraireConstChaine('LN2_BITS')),
].join('\n\n');

const repli32C = `/*
 * Repli C11 pur sans entier 128 bits pour sin, cos, tan, atan2, log et pow (processeurs 32 bits, ex. ESP32).
 * Portage fidèle de src/cibles/commun/maths-exactes.ts : opérations IEEE 754 + Dekker + grands entiers en membres
 * de 24 bits (uint32_t / uint64_t), totalement réentrant (aucun état global mutable).
 *
 * Licence de CORE-MATH (https://core-math.gitlabpages.inria.fr/), dont viennent les chemins rapides, leurs
 * polynômes, leurs bornes et leurs tables :
 *   sin.c : Copyright (c) 2026 Paul Zimmermann and Alexei Sibidanov
 *   cos.c : Copyright (c) 2026 Paul Zimmermann
 *   exp.c : Copyright (c) 2022-2026 Alexei Sibidanov <sibid@uvic.ca>.
 *   log.c : Copyright (c) 2022-2026 INRIA and CERN.
 *   atan.c : Copyright (c) 2023-2026 Alexei Sibidanov <sibid@uvic.ca>.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the "Software"), to deal in the Software without restriction, including without limitation
 * the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
 * to permit persons to whom the Software is furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all copies or substantial portions of
 * the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
 * THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
 * CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
 * IN THE SOFTWARE.
 */
#include "humalis_cm_compat.h"

#if H_CM_HAS_U128
typedef int h_cm_vide_repli32;
#else

#include <math.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#define R32_BITS_CONSTANTES ${bitsConstantes}
#define R32_BASE 16777216U
#define R32_MASK 0xffffffU

${tablesC}

/* ─── Outils IEEE 754 et double-double (sans FMA) ─────────────────────── */

typedef struct { double h, l; } DD;

static double deux_puissance(int n) {
  if (n < -1022) return deux_puissance(n + 64) * 0x1p-64;
  uint64_t u = (uint64_t)(n + 1023) << 52;
  double d;
  memcpy(&d, &u, 8);
  return d;
}

static double fois2(double x, int n) {
  if (n > 1023) return x * 0x1p+1023 * deux_puissance(n - 1023);
  if (n < -1022) return x * 0x1p-1022 * deux_puissance(n + 1022);
  return x * deux_puissance(n);
}

static int exposant(double x) {
  uint64_t u;
  memcpy(&u, &x, 8);
  int e = (int)((u >> 52) & 0x7ffU);
  if (e != 0) return e - 1023;
  return exposant(x * 0x1p+64) - 64;
}

static void decomposer(double x, uint64_t *m_out, int *e_out) {
  double ax = fabs(x);
  int ex = exposant(ax);
  int e = ex - 52;
  if (e < -1074) e = -1074;
  *m_out = (uint64_t)fois2(ax, -e);
  *e_out = e;
}

static double arrondi_pair(double v) {
  const double magique = 0x1.8p+52;
  return (v + magique) - magique;
}

static double reste_produit(double a, double b, double p) {
  const double scinde = 134217729.0;
  double t = scinde * a;
  double ah = t - (t - a);
  double al = a - ah;
  t = scinde * b;
  double bh = t - (t - b);
  double bl = b - bh;
  return ((ah * bh - p) + ah * bl + al * bh) + al * bl;
}

static DD somme_rapide(double a, double b) {
  double s = a + b;
  DD r = { s, b - (s - a) };
  return r;
}

static DD somme_exacte(double a, double b) {
  double s = a + b;
  double bb = s - a;
  DD r = { s, (a - (s - bb)) + (b - bb) };
  return r;
}

static DD somme_dd(double xh, double xl, double yh, double yl) {
  DD s = somme_rapide(xh, yh);
  s.l = (xl + yl) + s.l;
  return s;
}

static DD produit_dd(double xh, double xl, double ch, double cl) {
  double p = xh * ch;
  DD r = { p, (xh * cl + xl * ch) + reste_produit(xh, ch, p) };
  return r;
}

static DD produit_dd_renorme(double xh, double xl, double ch, double cl) {
  double ahlh = ch * xl;
  double alhh = cl * xh;
  double ahhh = ch * xh;
  double ahhl = reste_produit(ch, xh, ahhh) + alhh + ahlh;
  return somme_rapide(ahhh, ahhl);
}

static DD somme_dd_atan(double xh, double xl, double ch, double cl) {
  double s = xh + ch;
  double d = s - xh;
  DD r = { s, ((ch - d) + (xh + (d - s))) + (xl + cl) };
  return r;
}

static DD quotient_dd(double ah, double al, double bh, double bl) {
  double q = ah / bh;
  double p = q * bh;
  double reste = ((ah - p) - reste_produit(q, bh, p) + al) - q * bl;
  DD r = { q, reste / bh };
  return r;
}

static double arrondi_teste(double h, double l, double eps) {
  double lb = h + (l - eps);
  double ub = h + (l + eps);
  return lb == ub ? lb : NAN;
}

/* ─── Arène et grands entiers en membres de 24 bits ───────────────────── */

typedef struct HBloc { struct HBloc *suiv; uint32_t data[]; } HBloc;
typedef struct { HBloc *tete; } HArene;
typedef struct { uint32_t *d; int n; } Grand;

static void arene_liberer(HArene *ar) {
  HBloc *b = ar->tete;
  while (b) {
    HBloc *s = b->suiv;
    free(b);
    b = s;
  }
  ar->tete = NULL;
}

static Grand g_allouer(HArene *ar, int n) {
  if (n <= 0) { Grand z = { NULL, 0 }; return z; }
  HBloc *b = (HBloc *)malloc(sizeof(HBloc) + (size_t)n * sizeof(uint32_t));
  if (!b) abort();
  b->suiv = ar->tete;
  ar->tete = b;
  memset(b->data, 0, (size_t)n * sizeof(uint32_t));
  Grand r = { b->data, n };
  return r;
}

static Grand g_normaliser(Grand a) {
  while (a.n > 0 && a.d[a.n - 1] == 0) a.n--;
  return a;
}

static Grand g_depuis(HArene *ar, uint64_t n) {
  if (n == 0) { Grand z = { NULL, 0 }; return z; }
  Grand r = g_allouer(ar, 3);
  int k = 0;
  while (n > 0) {
    r.d[k++] = (uint32_t)(n & R32_MASK);
    n >>= 24;
  }
  r.n = k;
  return r;
}

static uint64_t g_nombre(Grand a) {
  uint64_t v = 0;
  for (int i = a.n - 1; i >= 0; i--) v = (v << 24) | a.d[i];
  return v;
}

static int g_longueur(Grand a) {
  if (a.n == 0) return 0;
  uint32_t t = a.d[a.n - 1];
  int b = 0;
  while (t > 0) { b++; t >>= 1; }
  return (a.n - 1) * 24 + b;
}

static int g_comparer(Grand a, Grand b) {
  if (a.n != b.n) return a.n < b.n ? -1 : 1;
  for (int i = a.n - 1; i >= 0; i--) {
    if (a.d[i] != b.d[i]) return a.d[i] < b.d[i] ? -1 : 1;
  }
  return 0;
}

static Grand g_ajouter(HArene *ar, Grand a, Grand b) {
  int n = a.n > b.n ? a.n : b.n;
  if (n == 0) { Grand z = { NULL, 0 }; return z; }
  Grand r = g_allouer(ar, n + 1);
  uint32_t ret = 0;
  for (int i = 0; i < n; i++) {
    uint32_t t = (i < a.n ? a.d[i] : 0U) + (i < b.n ? b.d[i] : 0U) + ret;
    ret = t >= R32_BASE ? 1U : 0U;
    if (ret) t -= R32_BASE;
    r.d[i] = t;
  }
  if (ret) r.d[n] = 1U;
  return g_normaliser(r);
}

static Grand g_soustraire(HArene *ar, Grand a, Grand b) {
  if (a.n == 0) { Grand z = { NULL, 0 }; return z; }
  Grand r = g_allouer(ar, a.n);
  int32_t emp = 0;
  for (int i = 0; i < a.n; i++) {
    int32_t t = (int32_t)a.d[i] - (int32_t)(i < b.n ? b.d[i] : 0U) - emp;
    emp = t < 0 ? 1 : 0;
    if (emp) t += (int32_t)R32_BASE;
    r.d[i] = (uint32_t)t;
  }
  return g_normaliser(r);
}

static Grand g_ecart(HArene *ar, Grand a, Grand b, bool *neg) {
  if (g_comparer(a, b) >= 0) { *neg = false; return g_soustraire(ar, a, b); }
  *neg = true;
  return g_soustraire(ar, b, a);
}

static Grand g_gauche(HArene *ar, Grand a, int n) {
  if (a.n == 0) { Grand z = { NULL, 0 }; return z; }
  int m = n / 24;
  int b = n - m * 24;
  Grand r = g_allouer(ar, m + a.n + 1);
  if (b == 0) {
    memcpy(r.d + m, a.d, (size_t)a.n * sizeof(uint32_t));
    return g_normaliser(r);
  }
  uint32_t ret = 0;
  for (int i = 0; i < a.n; i++) {
    uint64_t t = ((uint64_t)a.d[i] << b) | ret;
    r.d[m + i] = (uint32_t)(t & R32_MASK);
    ret = (uint32_t)(t >> 24);
  }
  r.d[m + a.n] = ret;
  return g_normaliser(r);
}

static Grand g_droite(HArene *ar, Grand a, int n) {
  int m = n / 24;
  if (m >= a.n) { Grand z = { NULL, 0 }; return z; }
  int b = n - m * 24;
  int rn = a.n - m;
  Grand r = g_allouer(ar, rn);
  if (b == 0) {
    memcpy(r.d, a.d + m, (size_t)rn * sizeof(uint32_t));
    return g_normaliser(r);
  }
  int q = 24 - b;
  uint32_t mask = (1U << b) - 1U;
  for (int i = 0; i < rn; i++) {
    uint32_t lo = a.d[m + i] >> b;
    uint32_t hi = (m + i + 1 < a.n) ? ((a.d[m + i + 1] & mask) << q) : 0U;
    r.d[i] = lo | hi;
  }
  return g_normaliser(r);
}

static Grand g_multiplier(HArene *ar, Grand a, Grand b) {
  if (a.n == 0 || b.n == 0) { Grand z = { NULL, 0 }; return z; }
  Grand r = g_allouer(ar, a.n + b.n);
  for (int i = 0; i < a.n; i++) {
    uint64_t ai = a.d[i];
    if (ai == 0) continue;
    uint64_t ret = 0;
    for (int j = 0; j < b.n; j++) {
      uint64_t t = (uint64_t)r.d[i + j] + ai * (uint64_t)b.d[j] + ret;
      r.d[i + j] = (uint32_t)(t & R32_MASK);
      ret = t >> 24;
    }
    r.d[i + b.n] = (uint32_t)ret;
  }
  return g_normaliser(r);
}

static Grand g_fois_petit(HArene *ar, Grand a, uint32_t k) {
  if (a.n == 0 || k == 0) { Grand z = { NULL, 0 }; return z; }
  Grand r = g_allouer(ar, a.n + 1);
  uint64_t ret = 0;
  for (int i = 0; i < a.n; i++) {
    uint64_t t = (uint64_t)a.d[i] * (uint64_t)k + ret;
    r.d[i] = (uint32_t)(t & R32_MASK);
    ret = t >> 24;
  }
  r.d[a.n] = (uint32_t)ret;
  return g_normaliser(r);
}

static Grand g_diviser_petit(HArene *ar, Grand a, uint32_t k) {
  if (a.n == 0) { Grand z = { NULL, 0 }; return z; }
  Grand r = g_allouer(ar, a.n);
  uint64_t reste = 0;
  for (int i = a.n - 1; i >= 0; i--) {
    uint64_t t = (reste << 24) | a.d[i];
    uint64_t q = t / k;
    r.d[i] = (uint32_t)q;
    reste = t - q * k;
  }
  return g_normaliser(r);
}

static Grand g_diviser(HArene *ar, Grand a, Grand b) {
  if (g_comparer(a, b) < 0) { Grand z = { NULL, 0 }; return z; }
  if (b.n == 1) return g_diviser_petit(ar, a, b.d[0]);
  int s = 24 - (g_longueur(b) - (b.n - 1) * 24);
  Grand v = g_gauche(ar, b, s);
  Grand u0 = g_gauche(ar, a, s);
  int n = v.n;
  int un = u0.n > a.n ? u0.n : a.n + 1;
  Grand u = g_allouer(ar, un);
  if (u0.n > 0) memcpy(u.d, u0.d, (size_t)u0.n * sizeof(uint32_t));
  int m = un - n - 1;
  Grand q = g_allouer(ar, m + 1);
  uint64_t vh = v.d[n - 1];
  uint64_t vn = v.d[n - 2];
  for (int j = m; j >= 0; j--) {
    uint64_t num = ((uint64_t)u.d[j + n] << 24) | u.d[j + n - 1];
    uint64_t qc = num / vh;
    uint64_t rc = num - qc * vh;
    while (qc >= R32_BASE || qc * vn > (rc << 24) + u.d[j + n - 2]) {
      qc--;
      rc += vh;
      if (rc >= R32_BASE) break;
    }
    int32_t emp = 0;
    uint64_t ret = 0;
    for (int i = 0; i < n; i++) {
      uint64_t p = qc * (uint64_t)v.d[i] + ret;
      ret = p >> 24;
      int32_t t = (int32_t)u.d[i + j] - (int32_t)(p & R32_MASK) - emp;
      emp = t < 0 ? 1 : 0;
      if (emp) t += (int32_t)R32_BASE;
      u.d[i + j] = (uint32_t)t;
    }
    int32_t t = (int32_t)u.d[j + n] - (int32_t)ret - emp;
    if (t < 0) {
      u.d[j + n] = (uint32_t)(t + (int32_t)R32_BASE);
      qc--;
      uint32_t r2 = 0;
      for (int i = 0; i < n; i++) {
        uint32_t w = u.d[i + j] + v.d[i] + r2;
        r2 = w >= R32_BASE ? 1U : 0U;
        if (r2) w -= R32_BASE;
        u.d[i + j] = w;
      }
      u.d[j + n] = (u.d[j + n] + r2) & R32_MASK;
    } else {
      u.d[j + n] = (uint32_t)t;
    }
    q.d[j] = (uint32_t)qc;
  }
  return g_normaliser(q);
}

static Grand g_racine(HArene *ar, Grand a) {
  int L = g_longueur(a);
  if (L == 0) { Grand z = { NULL, 0 }; return z; }
  int d = L > 52 ? 2 * ((L - 52) / 2) : 0;
  uint64_t haut = g_nombre(g_droite(ar, a, d));
  Grand x = g_gauche(ar, g_depuis(ar, (uint64_t)floor(sqrt((double)haut)) + 2ULL), d / 2);
  for (;;) {
    Grand y = g_droite(ar, g_ajouter(ar, x, g_diviser(ar, a, x)), 1);
    if (g_comparer(y, x) >= 0) return x;
    x = y;
  }
}

static bool g_bit(Grand a, int i) {
  int m = i / 24;
  if (m >= a.n) return false;
  return ((a.d[m] >> (i - m * 24)) & 1U) != 0;
}

static bool g_bits_sous(Grand a, int i) {
  int m = i / 24;
  for (int k = 0; k < m && k < a.n; k++) if (a.d[k] != 0) return true;
  if (m >= a.n) return false;
  int b = i - m * 24;
  return (a.d[m] & ((1U << b) - 1U)) != 0;
}

static Grand un_grand(HArene *ar, int S) {
  Grand un = g_depuis(ar, 1);
  return g_gauche(ar, un, S);
}

static Grand pi_g(HArene *ar, int S) {
  Grand p = { (uint32_t *)PI_GRAND_MEMBRES, PI_GRAND_MEMBRES_LEN };
  return g_droite(ar, p, R32_BITS_CONSTANTES - S);
}

static Grand ln2_g(HArene *ar, int S) {
  Grand l = { (uint32_t *)LN2_GRAND_MEMBRES, LN2_GRAND_MEMBRES_LEN };
  return g_droite(ar, l, R32_BITS_CONSTANTES - S);
}

static Grand g_mul(HArene *ar, Grand a, Grand b, int S) {
  return g_droite(ar, g_multiplier(ar, a, b), S);
}

static Grand g_div(HArene *ar, Grand a, Grand b, int S) {
  return g_diviser(ar, g_gauche(ar, a, S), b);
}

static double g_arrondi(HArene *ar, Grand N, int S) {
  int L = g_longueur(N);
  if (L == 0) return 0.0;
  int e2 = L - 1 - S;
  if (e2 > 1023) return INFINITY;
  int u = e2 - 52;
  if (u < -1074) u = -1074;
  int dec = S + u;
  uint64_t q;
  if (dec <= 0) q = g_nombre(g_gauche(ar, N, -dec));
  else {
    q = g_nombre(g_droite(ar, N, dec));
    if (g_bit(N, dec - 1) && (g_bits_sous(N, dec - 1) || (q & 1ULL))) q++;
  }
  if (q == 9007199254740992ULL) {
    q = 4503599627370496ULL;
    u++;
    if (u + 52 > 1023) return INFINITY;
  }
  return (double)q * deux_puissance(u);
}

static Grand a_echelle(HArene *ar, uint64_t m, int e, int S) {
  int d = e + S;
  return d >= 0 ? g_gauche(ar, g_depuis(ar, m), d) : g_droite(ar, g_depuis(ar, m), -d);
}

static Grand g_signe(HArene *ar, Grand a, bool na, Grand b, bool nb, bool *neg_out) {
  if (na == nb) { *neg_out = na; return g_ajouter(ar, a, b); }
  bool inv = false;
  Grand d = g_ecart(ar, a, b, &inv);
  *neg_out = inv ? nb : na;
  return d;
}

typedef struct { Grand N; int S; Grand E; bool negatif; } Calcul;

static double arrondi_sur(HArene *ar, Calcul c) {
  if (g_comparer(c.N, c.E) <= 0) return NAN;
  double b = g_arrondi(ar, g_soustraire(ar, c.N, c.E), c.S);
  double h = g_arrondi(ar, g_ajouter(ar, c.N, c.E), c.S);
  if (b != h) return NAN;
  return c.negatif ? -b : b;
}

static void g_sin_cos(HArene *ar, Grand R, int S, Grand *s_out, Grand *c_out, uint32_t *e_out) {
  Grand R2 = g_mul(ar, R, R, S);
  Grand terme = R, s = R;
  uint32_t n = 0;
  for (uint32_t k = 1; terme.n > 0; k++) {
    terme = g_diviser_petit(ar, g_mul(ar, terme, R2, S), 2U * k * (2U * k + 1U));
    s = (k & 1U) ? g_soustraire(ar, s, terme) : g_ajouter(ar, s, terme);
    n++;
  }
  terme = un_grand(ar, S);
  Grand c = terme;
  uint32_t n2 = 0;
  for (uint32_t k = 1; terme.n > 0; k++) {
    terme = g_diviser_petit(ar, g_mul(ar, terme, R2, S), (2U * k - 1U) * (2U * k));
    c = (k & 1U) ? g_soustraire(ar, c, terme) : g_ajouter(ar, c, terme);
    n2++;
  }
  *s_out = s;
  *c_out = c;
  *e_out = 3U * (n > n2 ? n : n2) + 6U;
}

static Grand g_atan_reduit(HArene *ar, Grand T, int S, double Et, uint32_t *e_out) {
  double E = Et;
  Grand UN = un_grand(ar, S);
  for (int i = 0; i < 3; i++) {
    Grand r = g_racine(ar, g_gauche(ar, g_ajouter(ar, UN, g_mul(ar, T, T, S)), S));
    T = g_div(ar, T, g_ajouter(ar, UN, r), S);
    E = E * 0.5 + 3.0;
  }
  Grand T2 = g_mul(ar, T, T, S);
  Grand terme = T, somme = T;
  uint32_t n = 0;
  for (uint32_t k = 1; terme.n > 0; k++) {
    terme = g_mul(ar, terme, T2, S);
    Grand t = g_diviser_petit(ar, terme, 2U * k + 1U);
    somme = (k & 1U) ? g_soustraire(ar, somme, t) : g_ajouter(ar, somme, t);
    n++;
  }
  *e_out = 8U * ((uint32_t)ceil(E) + 2U * n + 4U);
  return g_fois_petit(ar, somme, 8U);
}

static Grand g_log(HArene *ar, double x, int S, bool *neg_out, uint32_t *e_out) {
  uint64_t m; int e;
  decomposer(x, &m, &e);
  int L = g_longueur(g_depuis(ar, m));
  int E2 = e + L - 1;
  Grand U = a_echelle(ar, m, -(L - 1), S);
  if (g_comparer(g_multiplier(ar, U, U), un_grand(ar, 2 * S + 1)) > 0) {
    U = g_droite(ar, U, 1);
    E2 += 1;
  }
  Grand UN = un_grand(ar, S);
  bool t_neg = false;
  Grand D = g_ecart(ar, U, UN, &t_neg);
  Grand T = g_div(ar, D, g_ajouter(ar, U, UN), S);
  Grand T2 = g_mul(ar, T, T, S);
  Grand terme = T, somme = T;
  uint32_t n = 0;
  for (uint32_t k = 1; terme.n > 0; k++) {
    terme = g_mul(ar, terme, T2, S);
    somme = g_ajouter(ar, somme, g_diviser_petit(ar, terme, 2U * k + 1U));
    n++;
  }
  uint32_t ae2 = (uint32_t)(E2 < 0 ? -E2 : E2);
  Grand v = g_signe(ar, g_fois_petit(ar, somme, 2U), t_neg, g_fois_petit(ar, ln2_g(ar, S), ae2), E2 < 0, neg_out);
  *e_out = 4U * n + 3U * ae2 + 12U;
  return v;
}

static Calcul g_exp(HArene *ar, Grand Z, bool z_neg, int T, int S) {
  int L = g_longueur(Z);
  int d = L > 53 ? L - 53 : 0;
  double zd = fois2((double)g_nombre(g_droite(ar, Z, d)), d - T);
  int k = (int)floor((z_neg ? -zd : zd) / 0.6931471805599453 + 0.5);
  bool r_neg = false;
  uint32_t ak = (uint32_t)(k < 0 ? -k : k);
  Grand R = g_signe(ar, Z, z_neg, g_fois_petit(ar, ln2_g(ar, T), ak), k > 0, &r_neg);
  R = g_droite(ar, R, T - S);
  Grand terme = un_grand(ar, S);
  Grand somme = terme;
  uint32_t n = 0;
  for (uint32_t i = 1; terme.n > 0; i++) {
    terme = g_diviser_petit(ar, g_mul(ar, terme, R, S), i);
    somme = (r_neg && (i & 1U)) ? g_soustraire(ar, somme, terme) : g_ajouter(ar, somme, terme);
    n++;
  }
  Calcul res = { somme, S - k, g_depuis(ar, 2U * n + 8U), false };
  return res;
}

typedef enum { F_SIN, F_COS, F_TAN, F_LOG, F_ATAN2, F_POW } R32F;

static Calcul calculer(HArene *ar, R32F f, double x, double y, int P) {
  if (f == F_LOG) {
    int S = P + 128;
    bool neg = false; uint32_t e = 0;
    Grand v = g_log(ar, x, S, &neg, &e);
    Calcul r = { v, S, g_depuis(ar, e), neg };
    return r;
  }
  if (f == F_POW) {
    int S = P + 64;
    int T = S + 24;
    uint64_t my; int ey;
    decomposer(y, &my, &ey);
    int ly = g_longueur(g_depuis(ar, my));
    int SL = T + ey + ly + 16;
    if (SL < 96) SL = 96;
    bool lneg = false; uint32_t le = 0;
    Grand Lv = g_log(ar, x, SL, &lneg, &le);
    (void)le;
    int d = SL - ey - T;
    Grand Z = g_droite(ar, g_multiplier(ar, g_depuis(ar, my), Lv), d);
    return g_exp(ar, Z, lneg != (y < 0.0), T, S);
  }
  if (f == F_ATAN2) {
    uint64_t my, mx; int ey, ex;
    decomposer(x, &my, &ey);
    decomposer(y, &mx, &ex);
    bool petit = fabs(x) <= fabs(y);
    uint64_t nm = petit ? my : mx, dm = petit ? mx : my;
    int ne = petit ? ey : ex, de = petit ? ex : ey;
    int log_rap = g_longueur(g_depuis(ar, nm)) + ne - (g_longueur(g_depuis(ar, dm)) + de);
    int S = P + 64 + ((y > 0.0 && -log_rap > 0) ? -log_rap : 0);
    int d = ne - de + S;
    Grand T = d >= 0
      ? g_diviser(ar, g_gauche(ar, g_depuis(ar, nm), d), g_depuis(ar, dm))
      : g_diviser(ar, g_depuis(ar, nm), g_gauche(ar, g_depuis(ar, dm), -d));
    uint32_t re = 0;
    Grand rv = g_atan_reduit(ar, T, S, 1.0, &re);
    Grand a = petit ? rv : g_soustraire(ar, g_droite(ar, pi_g(ar, S), 1), rv);
    Grand v = y > 0.0 ? a : g_soustraire(ar, pi_g(ar, S), a);
    Calcul r = { v, S, g_depuis(ar, re + 6U), x < 0.0 };
    return r;
  }
  /* sin, cos, tan */
  uint64_t m; int e;
  decomposer(x, &m, &e);
  int ex = exposant(x);
  int S = P + 128 + (ex < 0 ? -ex : 0);
  int W = S + (ex + 2 > 0 ? ex + 2 : 0) + 24;
  Grand P2 = g_droite(ar, pi_g(ar, W), 1);
  Grand XW = a_echelle(ar, m, e, W);
  Grand q = g_diviser(ar, g_ajouter(ar, g_gauche(ar, XW, 1), P2), g_gauche(ar, P2, 1));
  bool r_neg = false;
  Grand Rw = g_ecart(ar, XW, g_multiplier(ar, q, P2), &r_neg);
  Grand R = g_droite(ar, Rw, W - S);
  Grand s, c; uint32_t es = 0;
  g_sin_cos(ar, R, S, &s, &c, &es);
  uint32_t E = es + 2U;
  unsigned quad = (q.n > 0 ? q.d[0] : 0U) & 3U;
  Grand sn, cn; bool s_neg, c_neg;
  switch (quad) {
    case 0: sn = s; s_neg = r_neg;  cn = c; c_neg = false; break;
    case 1: sn = c; s_neg = false;  cn = s; c_neg = !r_neg; break;
    case 2: sn = s; s_neg = !r_neg; cn = c; c_neg = true; break;
    default: sn = c; s_neg = true;  cn = s; c_neg = r_neg; break;
  }
  if (f == F_SIN) { Calcul r = { sn, S, g_depuis(ar, E), s_neg != (x < 0.0) }; return r; }
  if (f == F_COS) { Calcul r = { cn, S, g_depuis(ar, E), c_neg }; return r; }
  Grand Eg = g_depuis(ar, E);
  if (g_comparer(cn, Eg) <= 0) { Calcul r = { g_depuis(ar, 1), S, g_depuis(ar, 2), false }; return r; }
  Grand t = g_div(ar, sn, cn, S);
  Grand num = g_ajouter(ar, g_gauche(ar, Eg, S), g_fois_petit(ar, t, E));
  Grand Et = g_ajouter(ar, g_diviser(ar, num, g_soustraire(ar, cn, Eg)), g_depuis(ar, 2));
  Calcul r = { t, S, Et, (s_neg != c_neg) != (x < 0.0) };
  return r;
}

static double ziv(R32F f, double x, double y) {
  for (int P = 160; ; P *= 2) {
    HArene ar = { NULL };
    Calcul c = calculer(&ar, f, x, y, P);
    double r = arrondi_sur(&ar, c);
    if (!isnan(r) || P >= 2560) {
      double fin = isnan(r) ? (c.negatif ? -g_arrondi(&ar, c.N, c.S) : g_arrondi(&ar, c.N, c.S)) : r;
      arene_liberer(&ar);
      return fin;
    }
    arene_liberer(&ar);
  }
}

/* ─── Constantes des chemins rapide et précis ─────────────────────────── */

static const double INVPI = 0x1.45f306dc9c883p+12;
static const double PIH = -0x1.921fb54442d18p-13;
static const double PIL = -0x1.1a62633145c07p-67;
static const double PIL2 = 0x1.f1976b7ed8fbcp-123;
static const double SIN_C3 = 0x1.55555553068fp-3;
static const double COS_C4 = 0x1.55555553bfd3p-5;
static const double EPS_SIN = 0x1.dep-64;
static const double EPS_PRECIS = 0x1p-97;

static const double PI_H = 0x1.921fb54442d18p+1;
static const double PI_L = 0x1.1a62633145c07p-53;
static const double PI2_H = 0x1.921fb54442d18p+0;
static const double PI2_L = 0x1.1a62633145c07p-54;

static const double EXP_S = 0x1.71547652b82fep+12;
static const double EXP_L2H = 0x1.62e42ffp-13;
static const double EXP_L2L = 0x1.718432a1b0e26p-47;
static const double EXP_L2LL = 0x1.9ff0342542fc3p-102;

static const double LOG2_H = 0x1.62e42fefa38p-1;
static const double LOG2_L = 0x1.ef35793c7673p-45;
static const double LOG2_LL = 0x1.f97b57a079a19p-103;
static const uint64_t LOG_RACINE2 = 6369051672525773ULL;
static const double LOG_ERR = 0x1.b8p-69;
static const double LOG_TINY_EPS = 0x1.d1p-61;
static const double LOG_P[6] = {
  0x1p+0, -0x1.ffffffffffffap-2, 0x1.555555554f4d8p-2,
  -0x1.0000000537df6p-2, 0x1.999a14758b084p-3, -0x1.55362255e0f63p-3
};
static const double LOG_TINY[6] = {
  -0x1p-1, 0x1.5555555555555p-2, -0x1.fffffffff7999p-3,
  0x1.9999999a0bbcfp-3, -0x1.5555b5558ae3p-3, 0x1.24915abb06a9p-3
};
static const double LOG_Q[7] = {
  0x1.999999999999ap-3, -0x1.5555555555555p-3, 0x1.2492492492492p-3,
  -0x1.0000000000000p-3, 0x1.c71c71c71c71cp-4, -0x1.999999999999ap-4,
  0x1.745d1745d1746p-4
};

static const double ATAN_CH[4] = { 0x1p+0, -0x1.555555555552bp-2, 0x1.9999999069c2p-3, -0x1.248d2c8444ac6p-3 };
static const double ATAN_CH2[4] = { -0x1.5555555555555p-2, 0x1.99999999998c1p-3, -0x1.249249176aecp-3, 0x1.c711fd121ae8p-4 };
static const double ATAN_PETIT = 0x1.b21c475e6362ap-8;
static const double ATAN_GRAND = 0x1.2ded8e34a9035p+7;
static const double ATAN_PI256_H = 0x1.921fb54442dp-7;
static const double ATAN_PI256_L = 0x1.8469898cc517p-55;
static const double ATAN_E = 0x4.8p-52;
static const double ATAN_EPSP = 0x1.6p-50;
static const double ATAN_R_CH[3][2] = {
  { -0x1.5555555555555p-2, -0x1.5555555555555p-56 },
  {  0x1.999999999999ap-3, -0x1.999999999bcb8p-57 },
  { -0x1.2492492492492p-3, -0x1.249242093c016p-57 }
};
static const double ATAN_R_CL[4] = { 0x1.c71c71c71c71cp-4, -0x1.745d1745d1265p-4, 0x1.3b13b115bcbc4p-4, -0x1.1107c41ad3253p-4 };
static const double ATAN_R_PI256[3] = { 0x1.921fb54442dp-7, 0x1.8469898cc518p-55, -0x1.fc8f8cbb5bf8p-104 };

/* ─── sin, cos, tan ───────────────────────────────────────────────────── */

typedef struct { double sh, sl, ch, cl; int impair; } SinCosR;
typedef struct { double sh, sl, ch, cl, smag, cmag; } SinCosP;

static SinCosR sin_cos_rapides(double ax) {
  double k = arrondi_pair(INVPI * ax);
  double ph = k * PIH;
  double rh = (ax + ph) + reste_produit(k, PIH, ph);
  double rl = k * PIL;
  double r = rh + rl;
  double r2 = r * r;
  uint64_t ku = (uint64_t)k;
  int impair = (int)((ku >> 14) & 1U);
  size_t i1 = (size_t)(4U * ((ku >> 7) & 127U));
  size_t i2 = (size_t)(4U * (ku & 127U));
  DD s1 = produit_dd(SC_U1[i1], SC_U1[i1 + 1], SC_U2[i2 + 2], SC_U2[i2 + 3]);
  DD s2 = produit_dd(SC_U2[i2], SC_U2[i2 + 1], SC_U1[i1 + 2], SC_U1[i1 + 3]);
  DD S = somme_dd(s1.h, s1.l, s2.h, s2.l);
  DD c1 = produit_dd(SC_U1[i1 + 2], SC_U1[i1 + 3], SC_U2[i2 + 2], SC_U2[i2 + 3]);
  DD c2 = produit_dd(SC_U2[i2], SC_U2[i2 + 1], SC_U1[i1], SC_U1[i1 + 1]);
  DD C2 = somme_dd(c1.h, c1.l, -c2.h, -c2.l);
  double Ch = SC_U1[i1 + 2] * SC_U2[i2 + 2] - SC_U1[i1] * SC_U2[i2];
  double Sh2 = SC_U1[i1] * SC_U2[i2 + 2] + SC_U1[i1 + 2] * SC_U2[i2];
  double sh = r * (1.0 - SIN_C3 * r2);
  double ch = r2 * (-0.5 + COS_C4 * r2);
  SinCosR res = { S.h, S.l + S.h * ch + Ch * sh, C2.h, C2.l + C2.h * ch - Sh2 * sh, impair };
  return res;
}

static SinCosP sin_cos_precis(double ax) {
  double k = arrondi_pair(INVPI * ax);
  double ph = k * PIH;
  double rh = (ax + ph) + reste_produit(k, PIH, ph);
  double qh = k * PIL;
  double ql = reste_produit(k, PIL, qh);
  DD r0 = somme_exacte(rh, qh);
  DD rr = somme_rapide(r0.h, r0.l + (ql + k * PIL2));
  double r2h = rr.h * rr.h;
  double r2l = reste_produit(rr.h, rr.h, r2h) + 2.0 * rr.h * rr.l;
  double v = r2h * (0.008333333333333333 - r2h * 0.0001984126984126984);
  DD t = somme_rapide(-0.16666666666666666, v);
  t.l -= 9.25185853854297e-18;
  DD u = produit_dd(r2h, r2l, t.h, t.l);
  DD w = produit_dd(rr.h, rr.l, u.h, u.l);
  DD S = somme_dd(rr.h, rr.l, w.h, w.l);
  v = r2h * (0.041666666666666664 - r2h * 0.001388888888888889);
  t = somme_rapide(-0.5, v);
  u = produit_dd(r2h, r2l, t.h, t.l);
  DD C = somme_dd(1.0, 0.0, u.h, u.l);
  uint64_t ku = (uint64_t)k;
  size_t i1 = (size_t)(4U * ((ku >> 7) & 127U));
  size_t i2 = (size_t)(4U * (ku & 127U));
  DD a = produit_dd(SC_U1[i1], SC_U1[i1 + 1], SC_U2[i2 + 2], SC_U2[i2 + 3]);
  DD b = produit_dd(SC_U1[i1 + 2], SC_U1[i1 + 3], SC_U2[i2], SC_U2[i2 + 1]);
  DD ST = somme_exacte(a.h, b.h); ST.l += a.l + b.l;
  DD c = produit_dd(SC_U1[i1 + 2], SC_U1[i1 + 3], SC_U2[i2 + 2], SC_U2[i2 + 3]);
  DD d = produit_dd(SC_U1[i1], SC_U1[i1 + 1], SC_U2[i2], SC_U2[i2 + 1]);
  DD CT = somme_exacte(c.h, -d.h); CT.l += c.l - d.l;
  DD p1 = produit_dd(ST.h, ST.l, C.h, C.l);
  DD p2 = produit_dd(CT.h, CT.l, S.h, S.l);
  DD ps = somme_exacte(p1.h, p2.h); ps.l += p1.l + p2.l;
  double smag = fabs(p1.h) + fabs(p2.h);
  DD q1 = produit_dd(CT.h, CT.l, C.h, C.l);
  DD q2 = produit_dd(ST.h, ST.l, S.h, S.l);
  DD pc = somme_exacte(q1.h, -q2.h); pc.l += q1.l - q2.l;
  double cmag = fabs(q1.h) + fabs(q2.h);
  ps = somme_rapide(ps.h, ps.l);
  pc = somme_rapide(pc.h, pc.l);
  if ((ku >> 14) & 1U) { ps.h = -ps.h; ps.l = -ps.l; pc.h = -pc.h; pc.l = -pc.l; }
  SinCosP res = { ps.h, ps.l, pc.h, pc.l, smag, cmag };
  return res;
}

static double eps_precis_sc(double mag) { return EPS_PRECIS * mag + 2.4e-35; }

static double sin_petit_precis(double x) {
  const double c0 = -0x1.5555555555555p-3, c1 = -0x1.55554b00de7e8p-57, c2 = 0x1.111111110848p-7;
  double x2h = x * x;
  double x2l = reste_produit(x, x, x2h);
  DD hl = somme_rapide(c0, c2 * x2h + c1);
  hl = produit_dd(hl.h, hl.l, x2h, x2l);
  hl = produit_dd(hl.h, hl.l, x, 0.0);
  DD s = somme_rapide(x, hl.h);
  return arrondi_teste(s.h, hl.l + s.l, fabs(x) * EPS_PRECIS);
}

static double petit_argument(double x, const double *P, int n) {
  double x2 = x * x;
  double p = P[n - 1];
  for (int i = n - 2; i >= 0; i--) p = P[i] + x2 * p;
  double f = (x * x2) * p;
  double e = fabs(f) * 0x1p-49;
  double ub = (f + e) + x;
  double lb = (f - e) + x;
  return ub == lb ? ub : NAN;
}

static const double SIN_PA[4] = { -0x1.5555555555555p-3, 0x1.1111111111111p-7, -0x1.a01a01a01a01ap-13, 0x1.71de3a556c734p-19 };
static const double TAN_PA[5] = { 0x1.5555555555555p-2, 0x1.1111111111111p-3, 0x1.ba1ba1ba1ba1cp-5, 0x1.664f4882c10fap-6, 0x1.226e355e6c23dp-7 };

double cr_sin(double x) {
  double ax = fabs(x);
  if (!(ax < INFINITY)) return NAN;
  if (ax < 0x1p-26) return x;
  if (ax < 0.03125) {
    double r = petit_argument(x, SIN_PA, 4);
    if (!isnan(r)) return r;
    if (ax < 0x1p-16) r = sin_petit_precis(x);
    else {
      SinCosP p = sin_cos_precis(ax);
      r = arrondi_teste(p.sh, p.sl, eps_precis_sc(p.smag));
      if (!isnan(r) && x < 0.0) r = -r;
    }
    if (!isnan(r)) return r;
  } else if (ax < 2147483648.0) {
    SinCosR q = sin_cos_rapides(ax);
    bool neg = (x < 0.0) != (q.impair == 1);
    double r = arrondi_teste(q.sh, q.sl, EPS_SIN);
    if (!isnan(r)) return neg ? -r : r;
    SinCosP p = sin_cos_precis(ax);
    r = arrondi_teste(p.sh, p.sl, eps_precis_sc(p.smag));
    if (!isnan(r)) return x < 0.0 ? -r : r;
  }
  return ziv(F_SIN, x, 0.0);
}

double cr_cos(double x) {
  double ax = fabs(x);
  if (!(ax < INFINITY)) return NAN;
  if (ax < 0x1p-27) return 1.0;
  if (ax < 2147483648.0) {
    SinCosR q = sin_cos_rapides(ax);
    double r = arrondi_teste(q.ch, q.cl, EPS_SIN);
    if (!isnan(r)) return q.impair == 1 ? -r : r;
    SinCosP p = sin_cos_precis(ax);
    r = arrondi_teste(p.ch, p.cl, eps_precis_sc(p.cmag));
    if (!isnan(r)) return r;
  }
  return ziv(F_COS, x, 0.0);
}

double cr_tan(double x) {
  double ax = fabs(x);
  if (!(ax < INFINITY)) return NAN;
  if (ax < 0x1p-27) return x;
  if (ax < 0.03125) {
    double r = petit_argument(x, TAN_PA, 5);
    if (!isnan(r)) return r;
  }
  if (ax < 2147483648.0) {
    if (ax >= 0.03125) {
      SinCosR q = sin_cos_rapides(ax);
      DD n = somme_exacte(q.sh, q.sl);
      DD d = somme_exacte(q.ch, q.cl);
      DD t = quotient_dd(n.h, n.l, d.h, d.l);
      double eps = ((EPS_SIN + fabs(t.h) * EPS_SIN) / fabs(d.h)) * 1.0000001 + fabs(t.h) * 0x1p-100;
      double r = arrondi_teste(t.h, t.l, eps);
      if (!isnan(r)) return x < 0.0 ? -r : r;
    }
    SinCosP p = sin_cos_precis(ax);
    DD t = quotient_dd(p.sh, p.sl, p.ch, p.cl);
    double es = eps_precis_sc(p.smag), ec = eps_precis_sc(p.cmag);
    double eps = ((es + fabs(t.h) * ec) / fabs(p.ch)) * 1.0000001 + fabs(t.h) * 0x1p-100;
    double r = arrondi_teste(t.h, t.l, eps);
    if (!isnan(r)) return x < 0.0 ? -r : r;
  }
  return ziv(F_TAN, x, 0.0);
}

/* ─── log ─────────────────────────────────────────────────────────────── */

static double log_minuscule(double x) {
  if (x == 1.0) return 0.0;
  double r = x - 1.0, r2 = r * r;
  double p6 = LOG_TINY[4] + r * LOG_TINY[5];
  double p4 = (LOG_TINY[2] + r * LOG_TINY[3]) + r2 * p6;
  double p2 = (LOG_TINY[0] + r * LOG_TINY[1]) + r2 * p4;
  DD hl = somme_rapide(r, r2 * p2);
  double lb = hl.h + (hl.l - LOG_TINY_EPS * r);
  double ub = hl.h + (hl.l + LOG_TINY_EPS * r);
  if (lb == ub) return lb;
  return ziv(F_LOG, x, 0.0);
}

double cr_log(double x) {
  if (!(x > 0.0)) return x == 0.0 ? -INFINITY : NAN;
  if (x == INFINITY) return INFINITY;
  if (x >= 0.998046875 && x < 1.001953125) return log_minuscule(x);
  int e = exposant(x);
  uint64_t m = (uint64_t)fois2(x, 52 - e);
  int c = m >= LOG_RACINE2 ? 1 : 0;
  e += c;
  int i = (int)(m >> (c ? 44 : 43));
  double y = ((double)m * 0x1p-52) * (c ? 0.5 : 1.0);
  int j = i - 362;
  double r = LOG_INVERSE[j];
  double l1 = LOG_LOG_INV[2 * j], l2 = LOG_LOG_INV[2 * j + 1];
  double ry = r * y;
  double z = (ry - 1.0) + reste_produit(r, y, ry);
  double z2 = z * z;
  double p45 = LOG_P[5] * z + LOG_P[4];
  double p23 = LOG_P[3] * z + LOG_P[2];
  double ph = ((p45 * z2 + p23) * z + LOG_P[1]) * z2;
  double ee = (double)e;
  DD hl = somme_rapide(ee * LOG2_H + l1, z);
  double l = ee * LOG2_L + (ph + (hl.l + l2));
  double gauche = hl.h + (l - LOG_ERR);
  double droite = hl.h + (l + LOG_ERR);
  if (gauche == droite) return gauche;
  return ziv(F_LOG, x, 0.0);
}

/* ─── atan2 ───────────────────────────────────────────────────────────── */

static int indice_atan(double ax) {
  uint64_t u;
  memcpy(&u, &ax, 8);
  uint32_t haut = (uint32_t)(u >> 32);
  size_t ic = (size_t)(3U * ((haut >> 19) - 2030U));
  uint64_t ut = (haut >> 3) & 0xffffU;
  uint64_t ut2 = (ut * ut) >> 16;
  return (int)floor((ATAN_C[ic] * 65536.0 + (double)ut * ATAN_C[ic + 1] - (double)ut2 * ATAN_C[ic + 2]) / 33554432.0);
}

typedef struct { double h, l, e; } AtanM;
static AtanM atan_morceaux(double x) {
  double ax = fabs(x);
  double sgn = x < 0.0 ? -1.0 : 1.0;
  double aH, aL, h;
  if (ax > ATAN_GRAND) {
    aH = sgn * PI2_H;
    aL = sgn * PI2_L;
    h = -1.0 / x;
  } else {
    int i = indice_atan(ax);
    double ta = sgn * ATAN_A[2 * i];
    double id = sgn * (double)i;
    aL = sgn * ATAN_A[2 * i + 1] + ATAN_PI256_L * id;
    h = (x - ta) / (1.0 + x * ta);
    aH = ATAN_PI256_H * id;
  }
  double h2 = h * h, h4 = h2 * h2;
  double f = (ATAN_CH[0] + h2 * ATAN_CH[1]) + h4 * (ATAN_CH[2] + h2 * ATAN_CH[3]);
  AtanM r = { aH, h * f + aL, h * ATAN_E };
  return r;
}

typedef struct { double h, l, mag; } AtanP;
static AtanP atan_precis(double qh, double ql) {
  int i = qh < ATAN_PETIT ? 0 : indice_atan(qh);
  double h, hl;
  if (i == 0) {
    h = qh; hl = ql;
  } else {
    double ta = ATAN_A[2 * i];
    double zta = qh * ta;
    double ztal = reste_produit(qh, ta, zta) + ql * ta;
    DD zmta = somme_exacte(qh - ta, ql);
    double v = 1.0 + zta;
    double dv = 1.0 - v;
    double ev = (dv + zta) - ((dv + v) - 1.0) + ztal;
    double r = 1.0 / v;
    double rv = r * v;
    double rl = (((1.0 - rv) - reste_produit(r, v, rv)) - ev * r) * r;
    h = r * zmta.h;
    hl = reste_produit(r, zmta.h, h) + rl * zmta.h + r * zmta.l;
  }
  DD h2 = produit_dd_renorme(h, hl, h, hl);
  double h4 = h2.h * h2.h;
  DD h3 = produit_dd_renorme(h, hl, h2.h, h2.l);
  double fl = h2.h * ((ATAN_R_CL[0] + h2.h * ATAN_R_CL[1]) + h4 * (ATAN_R_CL[2] + h2.h * ATAN_R_CL[3]));
  double ch = ATAN_R_CH[2][0] + fl;
  double cll = (ATAN_R_CH[2][0] - ch) + fl + ATAN_R_CH[2][1];
  for (int k = 1; k >= 0; k--) {
    DD p = produit_dd_renorme(h2.h, h2.l, ch, cll);
    double th = p.h + ATAN_R_CH[k][0];
    double tl = (ATAN_R_CH[k][0] - th) + p.h;
    ch = th;
    cll = p.l + tl + ATAN_R_CH[k][1];
  }
  DD f = produit_dd_renorme(h3.h, h3.l, ch, cll);
  double ah, al, at;
  if (i == 0) {
    ah = h; al = f.h; at = f.l + hl;
  } else {
    double df = ATAN_A[2 * i + 1];
    ah = ATAN_R_PI256[0] * (double)i;
    al = ATAN_R_PI256[1] * (double)i;
    at = ATAN_R_PI256[2] * (double)i;
    DD s = somme_dd_atan(al, at, df, 0.0);
    s = somme_dd_atan(s.h, s.l, h, hl);
    s = somme_dd_atan(s.h, s.l, f.h, f.l);
    al = s.h; at = s.l;
  }
  DD v0 = somme_rapide(ah, al);
  DD v1 = somme_exacte(v0.l, at);
  AtanP res = { v0.h, v1.h + v1.l, fabs(ah) + fabs(al) + fabs(h) };
  return res;
}

static double quotient_minuscule(double num, double den) {
  int en = exposant(num), ed = exposant(den);
  double nn = fois2(num, -en), dd = fois2(den, -ed);
  double qh = nn / dd;
  double ph = qh * dd;
  double reste = (nn - ph) - reste_produit(qh, dd, ph);
  int E = en - ed;
  int eq = E + exposant(qh);
  if (eq >= -1022) return fois2(qh, E);
  if (eq < -1076) return 0.0;
  double a = qh * deux_puissance(1074 + E);
  double fl = floor(a);
  double f = a - fl;
  double n = fl;
  if (f > 0.5 || (f == 0.5 && reste > 0.0)) n = fl + 1.0;
  return n * 0x1p-1074;
}

double cr_atan2(double y, double x) {
  if (isnan(x) || isnan(y)) return NAN;
  bool neg = signbit(y) != 0;
  double ax = fabs(x), ay = fabs(y);
  if (ay == 0.0) return (!signbit(x)) ? y : (neg ? -PI_H : PI_H);
  if (ax == 0.0) return neg ? -PI2_H : PI2_H;
  if (ay == INFINITY) {
    double v = ax == INFINITY ? (x > 0.0 ? PI_H * 0.25 : 2.356194490192345) : PI2_H;
    return neg ? -v : v;
  }
  if (ax == INFINITY) {
    double v = x > 0.0 ? 0.0 : PI_H;
    return neg ? -v : v;
  }
  bool echange = ay > ax;
  double num = echange ? ax : ay;
  double den = echange ? ay : ax;
  if (exposant(num) - exposant(den) <= -62) {
    if (!echange && x > 0.0) { double r = quotient_minuscule(num, den); return neg ? -r : r; }
    double q = num / den;
    double oh = echange ? PI2_H : PI_H, ol = echange ? PI2_L : PI_L;
    double sq = echange ? (x > 0.0 ? -1.0 : 1.0) : -1.0;
    DD hl = somme_rapide(oh, sq * q);
    double r = arrondi_teste(hl.h, hl.l + ol, fabs(q) * 0x1p-52 + 1e-31);
    if (!isnan(r)) return neg ? -r : r;
    return ziv(F_ATAN2, y, x);
  }
  double k = den > 1e150 ? 0x1p-970 : den < 1e-150 ? 0x1p+104 : 1.0;
  double nn = num * k, dd = den * k;
  double qh = nn / dd;
  double ph = qh * dd;
  double ql = ((nn - ph) - reste_produit(qh, dd, ph)) / dd;
  double ah, al, e;
  if (qh < ATAN_PETIT) {
    double q2 = qh * qh;
    double f = qh * q2 * ((ATAN_CH2[0] + q2 * ATAN_CH2[1]) + q2 * q2 * (ATAN_CH2[2] + q2 * ATAN_CH2[3]));
    ah = qh; al = f + ql;
    e = fabs(f) * ATAN_EPSP + fabs(ql) * (q2 + 0x1p-52) + qh * 1.2e-32;
  } else {
    AtanM m = atan_morceaux(qh);
    ah = m.h; al = m.l + ql / (1.0 + qh * qh);
    e = fabs(m.e) + fabs(ql) * 0x1p-52 + fabs(al) * 0x1p-53;
  }
  double oh = 0.0, ol = 0.0, sgn = 1.0;
  if (echange) { oh = PI2_H; ol = PI2_L; sgn = -1.0; }
  if (x < 0.0) { oh = PI_H - oh; ol = PI_L - ol; sgn = -sgn; }
  DD hl = somme_exacte(oh, sgn * ah);
  double l = hl.l + (ol + sgn * al);
  double r = arrondi_teste(hl.h, l, e + fabs(l) * 0x1p-53 + (oh != 0.0 ? 2e-32 : 0.0));
  if (!isnan(r)) return neg ? -r : r;
  AtanP ap = atan_precis(qh, ql);
  hl = somme_exacte(oh, sgn * ap.h);
  l = hl.l + (ol + sgn * ap.l);
  r = arrondi_teste(hl.h, l, EPS_PRECIS * (ap.mag + fabs(oh)) + (oh != 0.0 ? 1e-32 : 0.0));
  if (!isnan(r)) return neg ? -r : r;
  return ziv(F_ATAN2, y, x);
}

/* ─── pow ─────────────────────────────────────────────────────────────── */

static const double EXPA_CH[7][2] = {
  { 0x1p+0, 0x0p+0 },
  { 0x1p-1, 0x1.712f72ecec2cfp-99 },
  { 0x1.5555555555555p-3, 0x1.5555555554d07p-57 },
  { 0x1.5555555555555p-5, 0x1.55194d28275dap-59 },
  { 0x1.1111111111111p-7, 0x1.12faa0e1c0f7bp-63 },
  { 0x1.6c16c16da6973p-10, -0x1.4ba45ab25d2a3p-64 },
  { 0x1.a01a019eb7f31p-13, -0x1.9091d845ecd36p-67 }
};

static DD log_dd(double a) {
  int e = exposant(a);
  uint64_t m = (uint64_t)fois2(a, 52 - e);
  int c = m >= LOG_RACINE2 ? 1 : 0;
  e += c;
  int i = (int)(m >> (c ? 44 : 43));
  double y = ((double)m * 0x1p-52) * (c ? 0.5 : 1.0);
  int j = i - 362;
  double r = LOG_INVERSE[j];
  double l1 = LOG_LOG_INV[2 * j], l2 = LOG_LOG_INV[2 * j + 1];
  double ry = r * y;
  double z = (ry - 1.0) + reste_produit(r, y, ry);
  double Q = LOG_Q[0] + z * (LOG_Q[1] + z * (LOG_Q[2] + z * (LOG_Q[3] + z * (LOG_Q[4] + z * (LOG_Q[5] + z * LOG_Q[6])))));
  double ph = z * Q, pl = reste_produit(z, Q, ph);
  DD t = somme_rapide(-0.25, ph); t.l += pl;
  ph = z * t.h; pl = reste_produit(z, t.h, ph) + z * t.l;
  t = somme_rapide(0x1.5555555555555p-2, ph); t.l += 0x1.5555555555555p-56 + pl;
  ph = z * t.h; pl = reste_produit(z, t.h, ph) + z * t.l;
  t = somme_rapide(-0.5, ph); t.l += pl;
  ph = z * t.h; pl = reste_produit(z, t.h, ph) + z * t.l;
  t = somme_rapide(1.0, ph); t.l += pl;
  double L1h = z * t.h, L1l = reste_produit(z, t.h, L1h) + z * t.l;
  double ee = (double)e;
  double A = ee * LOG2_H + l1;
  double bh = ee * LOG2_L;
  double bl = reste_produit(ee, LOG2_L, bh) + ee * LOG2_LL;
  DD h1 = somme_exacte(A, L1h);
  DD h2 = somme_exacte(h1.h, bh);
  return somme_rapide(h2.h, ((h1.l + h2.l) + (l2 + L1l)) + bl);
}

typedef struct { double h, l; int e; } ExpDD;
static ExpDD exp_dd(double zh, double zl) {
  double t = arrondi_pair(zh * EXP_S);
  int ie = (int)floor(t / 4096.0);
  int64_t ti = (int64_t)t;
  int64_t t_mod = ti - (int64_t)ie * 4096;
  size_t i0 = (size_t)(2 * (t_mod >> 6));
  size_t i1 = (size_t)(2 * (t_mod & 63));
  DD th = produit_dd(EXP_T0[i0 + 1], EXP_T0[i0], EXP_T1[i1 + 1], EXP_T1[i1]);
  double dx = zh - EXP_L2H * t;
  double dxl = EXP_L2L * t;
  double dxll = EXP_L2LL * t + reste_produit(EXP_L2L, t, dxl);
  DD dx1 = somme_exacte(dx, dxl);
  DD dxh = somme_exacte(dx1.h, (dx1.l + dxll) + zl);
  double fh = EXPA_CH[6][0], fl = EXPA_CH[6][1];
  for (int i = 5; i >= 0; i--) {
    DD p = produit_dd(dxh.h, dxh.l, fh, fl);
    DD s = somme_exacte(EXPA_CH[i][0], p.h);
    fh = s.h; fl = s.l + (EXPA_CH[i][1] + p.l);
  }
  DD g = produit_dd(dxh.h, dxh.l, fh, fl);
  DD g2 = produit_dd(g.h, g.l, th.h, th.l);
  DD s = somme_dd(th.h, th.l, g2.h, g2.l);
  ExpDD res = { s.h, s.l, ie };
  return res;
}

static double puissance_de_deux(int E) {
  if (E > 1023) return INFINITY;
  if (E >= -1074) return deux_puissance(E);
  return 0.0;
}

static double puissance_exacte(double a, double y) {
  uint64_t ma, my; int ea, ey;
  decomposer(a, &ma, &ea);
  while ((ma & 1ULL) == 0ULL) { ma >>= 1; ea++; }
  decomposer(y, &my, &ey);
  while ((my & 1ULL) == 0ULL) { my >>= 1; ey++; }
  int sgn_y = y < 0.0 ? -1 : 1;
  uint64_t base = ma;
  uint64_t n = 0;
  int64_t E = 0;
  if (ey >= 0) {
    if (ma == 1ULL) {
      if (ey > 20) return puissance_de_deux((sgn_y * ea > 0) ? 4096 : -4096);
      double prod = (double)ea * y;
      int ep = prod > 4096.0 ? 4096 : prod < -4096.0 ? -4096 : (int)prod;
      return puissance_de_deux(ep);
    }
    if (y < 0.0 || ey > 6 || (double)exposant((double)ma) * y > 54.0) return NAN;
    n = (uint64_t)y;
    E = (int64_t)ea * (int64_t)n;
  } else {
    int k = -ey;
    if (k > 60) return NAN;
    int64_t dk = (int64_t)(1ULL << k);
    if ((int64_t)ea % dk != 0) return NAN;
    if (ma == 1ULL) {
      double prod = (double)((int64_t)ea / dk) * (double)my * (double)sgn_y;
      int ep = prod > 4096.0 ? 4096 : prod < -4096.0 ? -4096 : (int)prod;
      return puissance_de_deux(ep);
    }
    if (k > 5 || y < 0.0) return NAN;
    for (int i = 0; i < k; i++) {
      uint64_t s = (uint64_t)floor(sqrt((double)base));
      while ((s + 1ULL) * (s + 1ULL) <= base) s++;
      while (s * s > base) s--;
      if (s * s != base) return NAN;
      base = s;
    }
    if ((double)exposant((double)base) * (double)my > 54.0) return NAN;
    n = my;
    E = ((int64_t)ea / dk) * (int64_t)my;
  }
  HArene ar = { NULL };
  Grand P = g_depuis(&ar, 1);
  Grand B = g_depuis(&ar, base);
  for (uint64_t i = 0; i < n; i++) P = g_multiplier(&ar, P, B);
  double r = g_arrondi(&ar, P, (int)(-E));
  arene_liberer(&ar);
  return r;
}

static double puissance_entiere(double a, int n) {
  int k = n < 0 ? -n : n;
  DD b = { a, 0.0 }, r = { 1.0, 0.0 };
  for (;;) {
    if (k & 1) {
      DD p = produit_dd(r.h, r.l, b.h, b.l);
      r = somme_rapide(p.h, p.l);
    }
    k >>= 1;
    if (k == 0) break;
    DD q = produit_dd(b.h, b.l, b.h, b.l);
    b = somme_rapide(q.h, q.l);
  }
  if (n < 0) {
    DD q = quotient_dd(1.0, 0.0, r.h, r.l);
    r = somme_rapide(q.h, q.l);
  }
  if (!(r.h > 9.332636185032189e-302 && r.h < 1.0715086071862673e301)) return NAN;
  return arrondi_teste(r.h, r.l, fabs(r.h) * EPS_PRECIS);
}

static double puissance_positive(double a, double y) {
  if (fabs(y) <= 64.0 && floor(y) == y) {
    double r = puissance_entiere(a, (int)y);
    if (!isnan(r)) return r;
  }
  DD l = log_dd(a);
  double zh = y * l.h;
  double zl = reste_produit(y, l.h, zh) + y * l.l;
  if (zh > 2000.0) return INFINITY;
  if (zh < -2000.0) return 0.0;
  if (fabs(zh) <= 708.0) {
    ExpDD x = exp_dd(zh, zl);
    double eps = fabs(x.h) * (fabs(y) * 0x1p-92 + EPS_PRECIS + fabs(zh) * 0x1p-102);
    double r = arrondi_teste(x.h, x.l, eps);
    if (!isnan(r)) return r * deux_puissance(x.e);
  }
  double exacte = puissance_exacte(a, y);
  if (!isnan(exacte)) return exacte;
  return ziv(F_POW, a, y);
}

double cr_pow(double x, double y) {
  if (isnan(y)) return NAN;
  if (y == 0.0) return 1.0;
  if (isnan(x)) return NAN;
  double ay = fabs(y);
  bool entier = ay < INFINITY && floor(ay) == ay;
  bool impair = entier && ay < 9007199254740992.0 && (((uint64_t)ay & 1ULL) == 1ULL);
  if (x == INFINITY) return y > 0.0 ? INFINITY : 0.0;
  if (x == -INFINITY) return y > 0.0 ? (impair ? -INFINITY : INFINITY) : (impair ? -0.0 : 0.0);
  if (x == 0.0) {
    bool neg = (signbit(x) != 0) && impair;
    if (y > 0.0) return neg ? -0.0 : 0.0;
    return neg ? -INFINITY : INFINITY;
  }
  double ax = fabs(x);
  if (ay == INFINITY) {
    if (ax == 1.0) return NAN;
    return (ax > 1.0) == (y > 0.0) ? INFINITY : 0.0;
  }
  if (x < 0.0 && !entier) return NAN;
  double sgn = (x < 0.0 && impair) ? -1.0 : 1.0;
  if (y == 1.0) return x;
  if (y == -1.0) return 1.0 / x;
  if (y == 2.0) return x * x;
  if (y == 0.5) return sqrt(x);
  if (ax == 1.0) return sgn;
  return sgn * puissance_positive(ax, y);
}

#endif
`;

fichiers.set('maths/repli32.c', repli32C);

// ─── Écriture de src/cibles/c/maths-core-math.ts ────────────────────────

const sources = [...fichiers.keys()].filter((k) => k.endsWith('.c')).sort();
const entrees = [...fichiers.entries()].sort(([a], [b]) => a.localeCompare(b));

const sortieTs = `/**
 * Fichiers C des 10 fonctions mathématiques arrondies exactement (CORE-MATH MIT + repli C11 32 bits).
 * Généré par \`scripts/importer-core-math.mjs\` — ne pas modifier à la main.
 */

export const SOURCES_MATHS_C: readonly string[] = ${JSON.stringify(sources)};

export const FICHIERS_MATHS_C: Readonly<Record<string, string>> = {
${entrees.map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n')}
};
`;

const cibleTs = join(racine, 'src/cibles/c/maths-core-math.ts');
writeFileSync(cibleTs, sortieTs);
console.log(`Écrit ${cibleTs} (${entrees.length} fichiers, ${sources.length} unités .c, ${(sortieTs.length / 1024).toFixed(1)} Ko).`);
