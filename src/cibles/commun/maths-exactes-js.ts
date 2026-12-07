/**
 * Versions JavaScript (runtime web, Node, statique, jeux) et TypeScript strict (serveur) des fonctions mathématiques
 * arrondies exactement, dérivées automatiquement de `src/cibles/commun/maths-exactes.ts` par
 * `node scripts/generer-maths-js.mjs`.
 *
 * Initialisation paresseuse : les tables base 64 ne sont décodées qu'au premier appel, et l'assembleur peut éliminer
 * tout le bloc si aucune fonction mathématique n'est employée.
 */
import { ASIN_CC, ATAN_A, ATAN_C, BITS_CONSTANTES, EXP_T0, EXP_T1, LN2_BITS, LOG_INVERSE, LOG_LOG_INV, PI_BITS, SC_U1, SC_U2 } from './maths-exactes-tables.js';

/** Les 10 fonctions mathématiques exactes exposées dans le runtime JS/TS. */
export const NOMS_MATHS_EXACTES = [
  'sinusExactHumalis',
  'cosinusExactHumalis',
  'tangenteExactHumalis',
  'arcSinusExactHumalis',
  'arcCosinusExactHumalis',
  'arcTangenteExactHumalis',
  'atan2ExactHumalis',
  'exponentielleExacteHumalis',
  'logarithmeExactHumalis',
  'puissanceExacteHumalis',
] as const;

export const MATHS_EXACTES_JS = `
  let _meHumalis;
  function _mathsExactesHumalis() {
    if (_meHumalis) return _meHumalis;
  const SC_U1 = ${JSON.stringify(SC_U1)};
  const SC_U2 = ${JSON.stringify(SC_U2)};
  const EXP_T0 = ${JSON.stringify(EXP_T0)};
  const EXP_T1 = ${JSON.stringify(EXP_T1)};
  const LOG_INVERSE = ${JSON.stringify(LOG_INVERSE)};
  const LOG_LOG_INV = ${JSON.stringify(LOG_LOG_INV)};
  const ATAN_A = ${JSON.stringify(ATAN_A)};
  const ATAN_C = ${JSON.stringify(ATAN_C)};
  const ASIN_CC = ${JSON.stringify(ASIN_CC)};
  const BITS_CONSTANTES = ${JSON.stringify(BITS_CONSTANTES)};
  const PI_BITS = ${JSON.stringify(PI_BITS)};
  const LN2_BITS = ${JSON.stringify(LN2_BITS)};
/**
 * Les fonctions mathématiques arrondies exactement : sinus, cosinus, tangente, arc sinus, arc cosinus, arc tangente,
 * atan2, exponentielle, logarithme et puissance rendent la valeur mathématique exacte, arrondie au plus près en nombre
 * de 64 bits (à égalité, vers le nombre pair), avec les cas particuliers de JavaScript (NaN, ±0, ±∞). C'est la règle
 * de Humalis sur toutes les cibles : le même programme rend les mêmes bits partout, quelle que soit la bibliothèque
 * mathématique du système.
 *
 * Ce module est la copie de référence, en TypeScript, des algorithmes que la cible Godot porte en GDScript
 * (src/cibles/godot/maths-exactes.ts) ; les autres cibles les porteront de la même façon. Il n'emploie que des
 * opérations de la norme IEEE 754 (addition, multiplication, division, racine carrée, toutes arrondies au plus près)
 * et des entiers : aucune opération fusionnée (FMA), aucune fonction de la bibliothèque du système.
 *
 * Trois étages, selon la méthode de Ziv :
 *   1. le chemin rapide, porté de CORE-MATH (voir la licence ci-dessous) : une approximation en double-double et une
 *      borne d'erreur ; si l'intervalle ne s'arrondit qu'en un seul nombre, c'est le résultat (presque toujours) ;
 *   2. un chemin précis, en double-double, environ 2^-100 en relatif ;
 *   3. le chemin lent : des entiers de taille quelconque (membres de 24 bits), en virgule fixe, avec une borne d'erreur
 *      tenue à chaque opération ; la précision double tant que l'arrondi n'est pas sûr. Ces fonctions ne rendent
 *      jamais un milieu exact entre deux nombres (hors des cas particuliers, traités à part) : il s'arrête toujours.
 *
 * Où CORE-MATH emploie une FMA :
 *   - pour le terme d'erreur exact d'un produit, fma(a, b, −a·b) : la méthode de Dekker rend exactement le même nombre ;
 *   - quand le résultat est exact (prouvé par CORE-MATH), par exemple fma(k, −π/2^14, x) : on le calcule exactement
 *     (produit de Dekker, puis soustractions exactes) ;
 *   - sinon (log, atan) : une multiplication et une addition, et la borne d'erreur est élargie de l'arrondi de plus
 *     (justifié à chaque endroit).
 *
 * Licence de CORE-MATH (https://core-math.gitlabpages.inria.fr/), dont viennent les chemins rapides, leurs
 * polynômes, leurs bornes et leurs tables (maths-exactes-tables.ts), le chemin précis de atan (as_atan_refine2) et
 * celui de exp (as_exp_accurate, pour la puissance).
 * Les avis de droits d'auteur des fichiers repris, tels quels :
 *   sin.c : Copyright (c) 2026 Paul Zimmermann and Alexei Sibidanov
 *   cos.c : Copyright (c) 2026 Paul Zimmermann
 *   exp.c : Copyright (c) 2022-2026 Alexei Sibidanov <sibid@uvic.ca>.
 *   log.c : Copyright (c) 2022-2026 INRIA and CERN.
 *   atan.c : Copyright (c) 2023-2026 Alexei Sibidanov <sibid@uvic.ca>.
 *   asin.c : Copyright (c) 2022-2026 Alexei Sibidanov <sibid@uvic.ca>.
 *   acos.c : Copyright (c) 2024-2025 Alexei Sibidanov.
 * La licence de ces fichiers :
 *   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 *   documentation files (the "Software"), to deal in the Software without restriction, including without limitation
 *   the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
 *   to permit persons to whom the Software is furnished to do so, subject to the following conditions:
 *   The above copyright notice and this permission notice shall be included in all copies or substantial portions of
 *   the Software.
 *   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
 *   THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 *   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
 *   CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
 *   IN THE SOFTWARE.
 */
const vue = new DataView(new ArrayBuffer(8));
function lireTable(b64) {
    const brut = atob(b64);
    const t = new Float64Array(brut.length / 8);
    for(let i = 0; i < t.length; i++){
        for(let j = 0; j < 8; j++)vue.setUint8(j, brut.charCodeAt(8 * i + j));
        t[i] = vue.getFloat64(0, true);
    }
    return t;
}
function deuxPuissance(n) {
    if (n < -1022) return deuxPuissance(n + 64) * 5.421010862427522e-20;
    vue.setUint32(0, (n + 1023) * 1048576);
    vue.setUint32(4, 0);
    return vue.getFloat64(0);
}
function fois2(x, n) {
    if (n > 1023) return x * 8.98846567431158e307 * deuxPuissance(n - 1023);
    if (n < -1022) return x * 2.2250738585072014e-308 * deuxPuissance(n + 1022);
    return x * deuxPuissance(n);
}
function hexa(s) {
    const m = /^([+-]?)0x([0-9a-f])(?:\\.([0-9a-f]*))?p([+-]?\\d+)$/i.exec(s);
    if (!m) throw new Error(\`nombre hexadécimal mal écrit : \${s}\`);
    const fraction = m[3] ?? '';
    const mantisse = parseInt(m[2] + fraction, 16);
    const v = mantisse * deuxPuissance(Number(m[4]) - 4 * fraction.length);
    return m[1] === '-' ? -v : v;
}
function exposant(x) {
    vue.setFloat64(0, x);
    const e = vue.getUint32(0) >>> 20 & 0x7ff;
    if (e !== 0) return e - 1023;
    return exposant(x * 18446744073709551616) - 64;
}
const MAGIQUE = 6755399441055744;
const arrondiPair = (v)=>v + MAGIQUE - MAGIQUE;
let bas = 0;
const SCINDE = 134217729;
function resteProduit(a, b, p) {
    let t = SCINDE * a;
    const ah = t - (t - a);
    const al = a - ah;
    t = SCINDE * b;
    const bh = t - (t - b);
    const bl = b - bh;
    return ah * bh - p + ah * bl + al * bh + al * bl;
}
function sommeRapide(a, b) {
    const s = a + b;
    bas = b - (s - a);
    return s;
}
function sommeExacte(a, b) {
    const s = a + b;
    const bb = s - a;
    bas = a - (s - bb) + (b - bb);
    return s;
}
function sommeDD(xh, xl, yh, yl) {
    const s = sommeRapide(xh, yh);
    bas = xl + yl + bas;
    return s;
}
function produitDD(xh, xl, ch, cl) {
    const p = xh * ch;
    bas = xh * cl + xl * ch + resteProduit(xh, ch, p);
    return p;
}
function produitDDRenorme(xh, xl, ch, cl) {
    const ahlh = ch * xl;
    const alhh = cl * xh;
    const ahhh = ch * xh;
    let ahhl = resteProduit(ch, xh, ahhh);
    ahhl += alhh + ahlh;
    return sommeRapide(ahhh, ahhl);
}
function sommeDDAtan(xh, xl, ch, cl) {
    const s = xh + ch;
    const d = s - xh;
    bas = ch - d + (xh + (d - s)) + (xl + cl);
    return s;
}
function quotientDD(ah, al, bh, bl) {
    const q = ah / bh;
    const p = q * bh;
    const reste = ah - p - resteProduit(q, bh, p) + al - q * bl;
    bas = reste / bh;
    return q;
}
function racineDD(h, l) {
    const r = Math.sqrt(h);
    const p = r * r;
    bas = (h - p - resteProduit(r, r, p) + l) * (0.5 / r);
    return r;
}
const U1 = lireTable(SC_U1);
const U2 = lireTable(SC_U2);
const T0 = lireTable(EXP_T0);
const T1 = lireTable(EXP_T1);
const INVERSE = lireTable(LOG_INVERSE);
const LOG_INV = lireTable(LOG_LOG_INV);
const A = lireTable(ATAN_A);
const CA = lireTable(ATAN_C);
const CC = lireTable(ASIN_CC);
const INVPI = hexa('0x1.45f306dc9c883p+12');
const PIH = hexa('-0x1.921fb54442d18p-13');
const PIL = hexa('-0x1.1a62633145c07p-67');
const PIL2 = hexa('0x1.f1976b7ed8fbcp-123');
const SIN_C3 = hexa('0x1.55555553068fp-3');
const COS_C4 = hexa('0x1.55555553bfd3p-5');
const EPS_SIN = hexa('0x1.dep-64');
const EXP_S = hexa('0x1.71547652b82fep+12');
const EXP_L2H = hexa('0x1.62e42ffp-13');
const EXP_L2L = hexa('0x1.718432a1b0e26p-47');
const EXP_C2 = hexa('0x1.55555557e54ffp-3');
const EXP_C3 = hexa('0x1.55555553a12f4p-5');
const EXP_EPS = hexa('0x1.27p-62');
const EXP_MAX = hexa('0x1.62e42fefa39fp+9');
const EXP_MIN = hexa('0x1.74910d52d3052p+9');
const EXP_SOUS = hexa('-0x1.6232bdd7abcd2p+9');
const LOG_P = [
    '0x1p0',
    '-0x1.ffffffffffffap-2',
    '0x1.555555554f4d8p-2',
    '-0x1.0000000537df6p-2',
    '0x1.999a14758b084p-3',
    '-0x1.55362255e0f63p-3'
].map(hexa);
const LOG2_H = hexa('0x1.62e42fefa38p-1');
const LOG2_L = hexa('0x1.ef35793c7673p-45');
const LOG_RACINE2 = 6369051672525773;
const LOG_ERR = hexa('0x1.b8p-69');
const LOG_TINY = [
    '-0x1p-1',
    '0x1.5555555555555p-2',
    '-0x1.fffffffff7999p-3',
    '0x1.9999999a0bbcfp-3',
    '-0x1.5555b5558ae3p-3',
    '0x1.24915abb06a9p-3'
].map(hexa);
const LOG_TINY_EPS = hexa('0x1.d1p-61');
const ATAN_CH = [
    '0x1p+0',
    '-0x1.555555555552bp-2',
    '0x1.9999999069c2p-3',
    '-0x1.248d2c8444ac6p-3'
].map(hexa);
const ATAN_CH2 = [
    '-0x1.5555555555555p-2',
    '0x1.99999999998c1p-3',
    '-0x1.249249176aecp-3',
    '0x1.c711fd121ae8p-4'
].map(hexa);
const ATAN_PETIT = hexa('0x1.b21c475e6362ap-8');
const ATAN_GRAND = hexa('0x1.2ded8e34a9035p+7');
const ATAN_ENORME = hexa('0x1.d02967c31cdb5p+53');
const ATAN_PI256_H = hexa('0x1.921fb54442dp-7');
const ATAN_PI256_L = hexa('0x1.8469898cc517p-55');
const ATAN_E = hexa('0x4.8p-52');
const ATAN_EPSP = hexa('0x1.6p-50');
const ATAN_EPSM = hexa('0x1.6p-51');
const ATAN_R_CH = [
    [
        '-0x1.5555555555555p-2',
        '-0x1.5555555555555p-56'
    ],
    [
        '0x1.999999999999ap-3',
        '-0x1.999999999bcb8p-57'
    ],
    [
        '-0x1.2492492492492p-3',
        '-0x1.249242093c016p-57'
    ]
].map(([h, l])=>[
        hexa(h),
        hexa(l)
    ]);
const ATAN_R_CL = [
    '0x1.c71c71c71c71cp-4',
    '-0x1.745d1745d1265p-4',
    '0x1.3b13b115bcbc4p-4',
    '-0x1.1107c41ad3253p-4'
].map(hexa);
const ATAN_R_PI256 = [
    hexa('0x1.921fb54442dp-7'),
    hexa('0x1.8469898cc518p-55'),
    hexa('-0x1.fc8f8cbb5bf8p-104')
];
const PI_H = hexa('0x1.921fb54442d18p+1');
const PI_L = hexa('0x1.1a62633145c07p-53');
const PI_L2 = hexa('-0x1.f1976b7ed8fbcp-109');
const PI2_H = PI_H / 2;
const PI2_L = PI_L / 2;
const PI2_L2 = PI_L2 / 2;
const ASIN_EPS_GRAND = hexa('0x1.99p-52');
const ASIN_EPS_PETIT = hexa('0x1.77p-52');
const ASIN_TOUT_PETIT = hexa('0x1.7137449123ef6p-26');
const ACOS_EPS_GRAND = hexa('0x1.8cp-52');
const ACOS_EPS_PETIT = hexa('0x1.81p-52');
const ACOS_EPS1 = hexa('0x1.34p-79');
const ACOS_C = hexa('-0x1.5555555555555p-3');
const ACOS_RIEN = hexa('0x1.cb3b3869747f4p-55');
const EPS_PRECIS = deuxPuissance(-97);
const BASE = 16777216;
function gNormaliser(a) {
    while(a.length > 0 && a[a.length - 1] === 0)a.pop();
    return a;
}
function gDepuis(n) {
    const r = [];
    while(n > 0){
        const q = Math.floor(n / BASE);
        r.push(n - q * BASE);
        n = q;
    }
    return r;
}
function gNombre(a) {
    let v = 0;
    for(let i = a.length - 1; i >= 0; i--)v = v * BASE + a[i];
    return v;
}
function gLongueur(a) {
    if (a.length === 0) return 0;
    let t = a[a.length - 1];
    let b = 0;
    while(t > 0){
        b++;
        t = Math.floor(t / 2);
    }
    return (a.length - 1) * 24 + b;
}
function gComparer(a, b) {
    if (a.length !== b.length) return a.length < b.length ? -1 : 1;
    for(let i = a.length - 1; i >= 0; i--)if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    return 0;
}
function gAjouter(a, b) {
    const n = Math.max(a.length, b.length);
    const r = [];
    let retenue = 0;
    for(let i = 0; i < n; i++){
        let t = (a[i] ?? 0) + (b[i] ?? 0) + retenue;
        retenue = t >= BASE ? 1 : 0;
        if (retenue) t -= BASE;
        r.push(t);
    }
    if (retenue) r.push(1);
    return r;
}
function gSoustraire(a, b) {
    const r = [];
    let emprunt = 0;
    for(let i = 0; i < a.length; i++){
        let t = a[i] - (b[i] ?? 0) - emprunt;
        emprunt = t < 0 ? 1 : 0;
        if (emprunt) t += BASE;
        r.push(t);
    }
    return gNormaliser(r);
}
function gEcart(a, b) {
    return gComparer(a, b) >= 0 ? [
        gSoustraire(a, b),
        false
    ] : [
        gSoustraire(b, a),
        true
    ];
}
function gGauche(a, n) {
    if (a.length === 0) return [];
    const membres = Math.floor(n / 24);
    const b = n - membres * 24;
    const p = 2 ** b;
    const r = new Array(membres).fill(0);
    let retenue = 0;
    for(let i = 0; i < a.length; i++){
        const t = a[i] * p + retenue;
        retenue = Math.floor(t / BASE);
        r.push(t - retenue * BASE);
    }
    if (retenue) r.push(retenue);
    return r;
}
function gDroite(a, n) {
    const membres = Math.floor(n / 24);
    if (membres >= a.length) return [];
    const b = n - membres * 24;
    const p = 2 ** b;
    const q = 2 ** (24 - b);
    const r = [];
    for(let i = membres; i < a.length; i++){
        const haut = i + 1 < a.length ? a[i + 1] : 0;
        const bas_ = Math.floor(a[i] / p);
        r.push(bas_ + (haut - Math.floor(haut / p) * p) * q);
    }
    return gNormaliser(r);
}
function gMultiplier(a, b) {
    if (a.length === 0 || b.length === 0) return [];
    const r = new Array(a.length + b.length).fill(0);
    for(let i = 0; i < a.length; i++){
        const ai = a[i];
        if (ai === 0) continue;
        let retenue = 0;
        for(let j = 0; j < b.length; j++){
            const t = r[i + j] + ai * b[j] + retenue;
            retenue = Math.floor(t / BASE);
            r[i + j] = t - retenue * BASE;
        }
        r[i + b.length] = retenue;
    }
    return gNormaliser(r);
}
function gFoisPetit(a, k) {
    if (k === 0) return [];
    const r = [];
    let retenue = 0;
    for(let i = 0; i < a.length; i++){
        const t = a[i] * k + retenue;
        retenue = Math.floor(t / BASE);
        r.push(t - retenue * BASE);
    }
    if (retenue) r.push(retenue);
    return r;
}
function gDiviserPetit(a, k) {
    const r = new Array(a.length).fill(0);
    let reste = 0;
    for(let i = a.length - 1; i >= 0; i--){
        const t = reste * BASE + a[i];
        const q = Math.floor(t / k);
        r[i] = q;
        reste = t - q * k;
    }
    return gNormaliser(r);
}
function gDiviser(a, b) {
    if (gComparer(a, b) < 0) return [];
    if (b.length === 1) return gDiviserPetit(a, b[0]);
    const s = 24 - (gLongueur(b) - (b.length - 1) * 24);
    const v = gGauche(b, s);
    const u = gGauche(a, s);
    const n = v.length;
    if (u.length === a.length) u.push(0);
    while(u.length < a.length + 1)u.push(0);
    const m = u.length - n - 1;
    const q = new Array(m + 1).fill(0);
    const vh = v[n - 1];
    const vn = v[n - 2];
    for(let j = m; j >= 0; j--){
        const num = u[j + n] * BASE + u[j + n - 1];
        let qc = Math.floor(num / vh);
        let rc = num - qc * vh;
        while(qc >= BASE || qc * vn > rc * BASE + u[j + n - 2]){
            qc--;
            rc += vh;
            if (rc >= BASE) break;
        }
        let emprunt = 0;
        let retenue = 0;
        for(let i = 0; i < n; i++){
            const p = qc * v[i] + retenue;
            retenue = Math.floor(p / BASE);
            let t = u[i + j] - (p - retenue * BASE) - emprunt;
            emprunt = t < 0 ? 1 : 0;
            if (emprunt) t += BASE;
            u[i + j] = t;
        }
        let t = u[j + n] - retenue - emprunt;
        if (t < 0) {
            u[j + n] = t + BASE;
            qc--;
            let r = 0;
            for(let i = 0; i < n; i++){
                let w = u[i + j] + v[i] + r;
                r = w >= BASE ? 1 : 0;
                if (r) w -= BASE;
                u[i + j] = w;
            }
            u[j + n] = (u[j + n] + r) % BASE;
        } else u[j + n] = t;
        q[j] = qc;
    }
    return gNormaliser(q);
}
function gRacine(a) {
    const L = gLongueur(a);
    if (L === 0) return [];
    const d = L > 52 ? 2 * Math.floor((L - 52) / 2) : 0;
    const haut = gNombre(gDroite(a, d));
    let x = gGauche(gDepuis(Math.floor(Math.sqrt(haut)) + 2), d / 2);
    for(;;){
        const y = gDroite(gAjouter(x, gDiviser(a, x)), 1);
        if (gComparer(y, x) >= 0) return x;
        x = y;
    }
}
function gBit(a, i) {
    const m = Math.floor(i / 24);
    if (m >= a.length) return false;
    return Math.floor(a[m] / 2 ** (i - m * 24)) % 2 === 1;
}
function gBitsSous(a, i) {
    const m = Math.floor(i / 24);
    for(let k = 0; k < m && k < a.length; k++)if (a[k] !== 0) return true;
    if (m >= a.length) return false;
    const b = i - m * 24;
    return a[m] % 2 ** b !== 0;
}
function gHexa(h) {
    const r = [];
    for(let fin = h.length; fin > 0; fin -= 6)r.push(parseInt(h.slice(Math.max(0, fin - 6), fin), 16));
    return gNormaliser(r);
}
const PI_GRAND = gHexa(PI_BITS);
const LN2_GRAND = gHexa(LN2_BITS);
const unGrand = (S)=>gGauche([
        1
    ], S);
const piG = (S)=>gDroite(PI_GRAND, BITS_CONSTANTES - S);
const ln2G = (S)=>gDroite(LN2_GRAND, BITS_CONSTANTES - S);
const gMul = (a, b, S)=>gDroite(gMultiplier(a, b), S);
const gDiv = (a, b, S)=>gDiviser(gGauche(a, S), b);
function gArrondi(N, S) {
    const L = gLongueur(N);
    if (L === 0) return 0;
    const e2 = L - 1 - S;
    if (e2 > 1023) return Infinity;
    let u = Math.max(e2 - 52, -1074);
    const decalage = S + u;
    let q;
    if (decalage <= 0) q = gNombre(gGauche(N, -decalage));
    else {
        q = gNombre(gDroite(N, decalage));
        if (gBit(N, decalage - 1) && (gBitsSous(N, decalage - 1) || q % 2 === 1)) q++;
    }
    if (q === 9007199254740992) {
        q = 4503599627370496;
        u++;
        if (u + 52 > 1023) return Infinity;
    }
    return q * deuxPuissance(u);
}
function decomposer(x) {
    const ex = exposant(x);
    const e = Math.max(ex - 52, -1074);
    return [
        fois2(Math.abs(x), -e),
        e
    ];
}
function aEchelle(m, e, S) {
    const d = e + S;
    return d >= 0 ? gGauche(gDepuis(m), d) : gDroite(gDepuis(m), -d);
}
function arrondiSur(c) {
    if (gComparer(c.N, c.E) <= 0) return NaN;
    const b = gArrondi(gSoustraire(c.N, c.E), c.S);
    const h = gArrondi(gAjouter(c.N, c.E), c.S);
    if (b !== h) return NaN;
    return c.negatif ? -b : b;
}
function gSinCos(R, S) {
    const R2 = gMul(R, R, S);
    let terme = R;
    let s = R;
    let n = 0;
    for(let k = 1; terme.length > 0; k++){
        terme = gDiviserPetit(gMul(terme, R2, S), 2 * k * (2 * k + 1));
        s = k % 2 === 1 ? gSoustraire(s, terme) : gAjouter(s, terme);
        n++;
    }
    terme = unGrand(S);
    let c = unGrand(S);
    let n2 = 0;
    for(let k = 1; terme.length > 0; k++){
        terme = gDiviserPetit(gMul(terme, R2, S), (2 * k - 1) * (2 * k));
        c = k % 2 === 1 ? gSoustraire(c, terme) : gAjouter(c, terme);
        n2++;
    }
    return {
        s,
        c,
        E: 3 * Math.max(n, n2) + 6
    };
}
function gAtanReduit(T, S, Et) {
    let E = Et;
    const UN = unGrand(S);
    for(let i = 0; i < 3; i++){
        const r = gRacine(gGauche(gAjouter(UN, gMul(T, T, S)), S));
        T = gDiv(T, gAjouter(UN, r), S);
        E = E / 2 + 3;
    }
    const T2 = gMul(T, T, S);
    let terme = T;
    let somme = T;
    let n = 0;
    for(let k = 1; terme.length > 0; k++){
        terme = gMul(terme, T2, S);
        const t = gDiviserPetit(terme, 2 * k + 1);
        somme = k % 2 === 1 ? gSoustraire(somme, t) : gAjouter(somme, t);
        n++;
    }
    return {
        v: gFoisPetit(somme, 8),
        E: 8 * (Math.ceil(E) + 2 * n + 4)
    };
}
function gSigne(a, na, b, nb) {
    if (na === nb) return [
        gAjouter(a, b),
        na
    ];
    const [d, inverse] = gEcart(a, b);
    return [
        d,
        inverse ? nb : na
    ];
}
function calculer(f, x, y, P) {
    switch(f){
        case 'exp':
            {
                const S = P + 64;
                const T = S + 24;
                const [m, e] = decomposer(x);
                let X = aEchelle(m, e, T);
                if (x < 0) X = gAjouter(X, [
                    1
                ]);
                return gExp(X, x < 0, T, S);
            }
        case 'log':
            {
                const S = P + 128;
                const r = gLog(x, S);
                return {
                    N: r.v,
                    S,
                    E: gDepuis(r.E),
                    negatif: r.negatif
                };
            }
        case 'pow':
            {
                const S = P + 64;
                const T = S + 24;
                const [my, ey] = decomposer(y);
                const ly = gLongueur(gDepuis(my));
                const SL = Math.max(T + ey + ly + 16, 96);
                const L = gLog(x, SL);
                const d = SL - ey - T;
                const Z = gDroite(gMultiplier(gDepuis(my), L.v), d);
                return gExp(Z, L.negatif !== y < 0, T, S);
            }
        case 'sin':
        case 'cos':
        case 'tan':
            {
                const [m, e] = decomposer(x);
                const ex = exposant(x);
                const S = P + 128 + Math.max(0, -ex);
                const W = S + Math.max(0, ex + 2) + 24;
                const P2 = gDroite(piG(W), 1);
                const XW = aEchelle(m, e, W);
                const q = gDiviser(gAjouter(gGauche(XW, 1), P2), gGauche(P2, 1));
                const [Rw, rNegatif] = gEcart(XW, gMultiplier(q, P2));
                const R = gDroite(Rw, W - S);
                const { s, c, E: Es } = gSinCos(R, S);
                const E = Es + 2;
                const quadrant = (q[0] ?? 0) % 4;
                const sinus = [
                    [
                        s,
                        rNegatif
                    ],
                    [
                        c,
                        false
                    ],
                    [
                        s,
                        !rNegatif
                    ],
                    [
                        c,
                        true
                    ]
                ][quadrant];
                const cosinus = [
                    [
                        c,
                        false
                    ],
                    [
                        s,
                        !rNegatif
                    ],
                    [
                        c,
                        true
                    ],
                    [
                        s,
                        rNegatif
                    ]
                ][quadrant];
                if (f === 'sin') return {
                    N: sinus[0],
                    S,
                    E: gDepuis(E),
                    negatif: sinus[1] !== x < 0
                };
                if (f === 'cos') return {
                    N: cosinus[0],
                    S,
                    E: gDepuis(E),
                    negatif: cosinus[1]
                };
                const t = gDiv(sinus[0], cosinus[0], S);
                if (gComparer(cosinus[0], gDepuis(E)) <= 0) return {
                    N: [
                        1
                    ],
                    S,
                    E: [
                        2
                    ],
                    negatif: false
                };
                const Et = gAjouter(gDiviser(gAjouter(gGauche(gDepuis(E), S), gFoisPetit(t, E)), gSoustraire(cosinus[0], gDepuis(E))), [
                    2
                ]);
                return {
                    N: t,
                    S,
                    E: Et,
                    negatif: sinus[1] !== cosinus[1] !== x < 0
                };
            }
        case 'atan':
            {
                const [m, e] = decomposer(x);
                const ex = exposant(x);
                if (ex < 0) {
                    const S = P + 64 + Math.max(0, -ex);
                    const r = gAtanReduit(aEchelle(m, e, S), S, 0);
                    return {
                        N: r.v,
                        S,
                        E: gDepuis(r.E),
                        negatif: x < 0
                    };
                }
                const S = P + 64;
                const r = gAtanReduit(gDiviser(unGrand(2 * S), aEchelle(m, e, S)), S, 1);
                return {
                    N: gSoustraire(gDroite(piG(S), 1), r.v),
                    S,
                    E: gDepuis(r.E + 2),
                    negatif: x < 0
                };
            }
        case 'asin':
        case 'acos':
            {
                const [m, e] = decomposer(x);
                const ex = exposant(x);
                const S = P + 64 + Math.max(0, -ex);
                const Ax = aEchelle(m, e, S);
                const A2 = gMultiplier(Ax, Ax);
                const C = gRacine(gSoustraire(unGrand(2 * S), A2));
                const demiPi = gDroite(piG(S), 1);
                const pres = gComparer(gGauche(A2, 1), unGrand(2 * S)) <= 0;
                const r = pres ? gAtanReduit(gDiv(Ax, C, S), S, 3) : gAtanReduit(gDiv(C, Ax, S), S, 3);
                if (f === 'asin') {
                    return pres ? {
                        N: r.v,
                        S,
                        E: gDepuis(r.E),
                        negatif: x < 0
                    } : {
                        N: gSoustraire(demiPi, r.v),
                        S,
                        E: gDepuis(r.E + 2),
                        negatif: x < 0
                    };
                }
                const acosAbs = pres ? gSoustraire(demiPi, r.v) : r.v;
                return x < 0 ? {
                    N: gSoustraire(piG(S), acosAbs),
                    S,
                    E: gDepuis(r.E + 6),
                    negatif: false
                } : {
                    N: acosAbs,
                    S,
                    E: gDepuis(r.E + 2),
                    negatif: false
                };
            }
        case 'atan2':
            {
                const [my, ey] = decomposer(x);
                const [mx, ex] = decomposer(y);
                const petit = Math.abs(x) <= Math.abs(y);
                const [nm, ne, dm, de] = petit ? [
                    my,
                    ey,
                    mx,
                    ex
                ] : [
                    mx,
                    ex,
                    my,
                    ey
                ];
                const logRapport = gLongueur(gDepuis(nm)) + ne - (gLongueur(gDepuis(dm)) + de);
                const S = P + 64 + (y > 0 ? Math.max(0, -logRapport) : 0);
                const d = ne - de + S;
                const T = d >= 0 ? gDiviser(gGauche(gDepuis(nm), d), gDepuis(dm)) : gDiviser(gDepuis(nm), gGauche(gDepuis(dm), -d));
                const r = gAtanReduit(T, S, 1);
                const a = petit ? r.v : gSoustraire(gDroite(piG(S), 1), r.v);
                const v = y > 0 ? a : gSoustraire(piG(S), a);
                return {
                    N: v,
                    S,
                    E: gDepuis(r.E + 6),
                    negatif: x < 0
                };
            }
    }
}
function gLog(x, S) {
    const [m, e] = decomposer(x);
    const L = gLongueur(gDepuis(m));
    let E2 = e + L - 1;
    let U = aEchelle(m, -(L - 1), S);
    if (gComparer(gMultiplier(U, U), unGrand(2 * S + 1)) > 0) {
        U = gDroite(U, 1);
        E2 += 1;
    }
    const UN = unGrand(S);
    const [D, tNegatif] = gEcart(U, UN);
    const T = gDiv(D, gAjouter(U, UN), S);
    const T2 = gMul(T, T, S);
    let terme = T;
    let somme = T;
    let n = 0;
    for(let k = 1; terme.length > 0; k++){
        terme = gMul(terme, T2, S);
        somme = gAjouter(somme, gDiviserPetit(terme, 2 * k + 1));
        n++;
    }
    const [v, negatif] = gSigne(gFoisPetit(somme, 2), tNegatif, gFoisPetit(ln2G(S), Math.abs(E2)), E2 < 0);
    return {
        v,
        negatif,
        E: 4 * n + 3 * Math.abs(E2) + 12
    };
}
function gExp(Z, zNegatif, T, S) {
    const L = gLongueur(Z);
    const d = Math.max(0, L - 53);
    const zd = fois2(gNombre(gDroite(Z, d)), d - T);
    const k = Math.floor((zNegatif ? -zd : zd) / 0.6931471805599453 + 0.5);
    let [R, rNegatif] = gSigne(Z, zNegatif, gFoisPetit(ln2G(T), Math.abs(k)), k > 0);
    R = gDroite(R, T - S);
    let terme = unGrand(S);
    let somme = unGrand(S);
    let n = 0;
    for(let i = 1; terme.length > 0; i++){
        terme = gDiviserPetit(gMul(terme, R, S), i);
        somme = rNegatif && i % 2 === 1 ? gSoustraire(somme, terme) : gAjouter(somme, terme);
        n++;
    }
    return {
        N: somme,
        S: S - k,
        E: gDepuis(2 * n + 8),
        negatif: false
    };
}
function ziv(f, x, y) {
    if (forcerPrecis) return NaN;
    let c = calculer(f, x, y, 160);
    for(let P = 160;; P *= 2){
        if (P > 160) c = calculer(f, x, y, P);
        const r = arrondiSur(c);
        if (!Number.isNaN(r) || P >= 2560) return Number.isNaN(r) ? c.negatif ? -gArrondi(c.N, c.S) : gArrondi(c.N, c.S) : r;
    }
}
function quotientMinuscule(num, den) {
    const en = exposant(num);
    const ed = exposant(den);
    const nn = fois2(num, -en);
    const dd = fois2(den, -ed);
    const qh = nn / dd;
    const ph = qh * dd;
    const reste = nn - ph - resteProduit(qh, dd, ph);
    const E = en - ed;
    const eq = E + exposant(qh);
    if (eq >= -1022) return fois2(qh, E);
    if (eq < -1076) return 0;
    const a = qh * deuxPuissance(1074 + E);
    const fl = Math.floor(a);
    const f = a - fl;
    let n = fl;
    if (f > 0.5 || f === 0.5 && reste > 0) n = fl + 1;
    return n * 5e-324;
}
let rSinH = 0;
let rSinL = 0;
let rCosH = 0;
let rCosL = 0;
let rImpair = 0;
function sinCosRapides(ax) {
    const k = arrondiPair(INVPI * ax);
    const ph = k * PIH;
    const rh = ax + ph + resteProduit(k, PIH, ph);
    const rl = k * PIL;
    const r = rh + rl;
    const r2 = r * r;
    rImpair = Math.floor(k / 16384) % 2;
    const i1 = 4 * (Math.floor(k / 128) % 128);
    const i2 = 4 * (k % 128);
    const s1h = produitDD(U1[i1], U1[i1 + 1], U2[i2 + 2], U2[i2 + 3]);
    const s1l = bas;
    const s2h = produitDD(U2[i2], U2[i2 + 1], U1[i1 + 2], U1[i1 + 3]);
    const s2l = bas;
    const Sh = sommeDD(s1h, s1l, s2h, s2l);
    const Sl = bas;
    const c1h = produitDD(U1[i1 + 2], U1[i1 + 3], U2[i2 + 2], U2[i2 + 3]);
    const c1l = bas;
    const c2h = produitDD(U2[i2], U2[i2 + 1], U1[i1], U1[i1 + 1]);
    const c2l = bas;
    const Ch2 = sommeDD(c1h, c1l, -c2h, -c2l);
    const Cl2 = bas;
    const Ch = U1[i1 + 2] * U2[i2 + 2] - U1[i1] * U2[i2];
    const Sh2 = U1[i1] * U2[i2 + 2] + U1[i1 + 2] * U2[i2];
    const sh = r * (1.0 - SIN_C3 * r2);
    const ch = r2 * (-0.5 + COS_C4 * r2);
    rSinH = Sh;
    rSinL = Sl + Sh * ch + Ch * sh;
    rCosH = Ch2;
    rCosL = Cl2 + Ch2 * ch - Sh2 * sh;
}
let pSinH = 0;
let pSinL = 0;
let pCosH = 0;
let pCosL = 0;
let pSinMag = 0;
let pCosMag = 0;
function sinCosPrecis(ax) {
    const k = arrondiPair(INVPI * ax);
    const ph = k * PIH;
    const rh = ax + ph + resteProduit(k, PIH, ph);
    const qh = k * PIL;
    const ql = resteProduit(k, PIL, qh);
    const r0 = sommeExacte(rh, qh);
    const r0l = bas + (ql + k * PIL2);
    const r = sommeRapide(r0, r0l);
    const rl = bas;
    const r2h = r * r;
    const r2l = resteProduit(r, r, r2h) + 2 * r * rl;
    let v = r2h * (0.008333333333333333 - r2h * 0.0001984126984126984);
    let th = sommeRapide(-0.16666666666666666, v);
    let tl = bas - 9.25185853854297e-18;
    let uh = produitDD(r2h, r2l, th, tl);
    let ul = bas;
    const wh = produitDD(r, rl, uh, ul);
    const wl = bas;
    const Sh = sommeDD(r, rl, wh, wl);
    const Sl = bas;
    v = r2h * (0.041666666666666664 - r2h * 0.001388888888888889);
    th = sommeRapide(-0.5, v);
    tl = bas;
    uh = produitDD(r2h, r2l, th, tl);
    ul = bas;
    const Ch = sommeDD(1, 0, uh, ul);
    const Cl = bas;
    const i1 = 4 * (Math.floor(k / 128) % 128);
    const i2 = 4 * (k % 128);
    const a = produitDD(U1[i1], U1[i1 + 1], U2[i2 + 2], U2[i2 + 3]);
    const al = bas;
    const b = produitDD(U1[i1 + 2], U1[i1 + 3], U2[i2], U2[i2 + 1]);
    const bl = bas;
    const STh = sommeExacte(a, b);
    const STl = bas + (al + bl);
    const c = produitDD(U1[i1 + 2], U1[i1 + 3], U2[i2 + 2], U2[i2 + 3]);
    const cl = bas;
    const d = produitDD(U1[i1], U1[i1 + 1], U2[i2], U2[i2 + 1]);
    const dl = bas;
    const CTh = sommeExacte(c, -d);
    const CTl = bas + (cl - dl);
    const p1 = produitDD(STh, STl, Ch, Cl);
    const p1l = bas;
    const p2 = produitDD(CTh, CTl, Sh, Sl);
    const p2l = bas;
    pSinH = sommeExacte(p1, p2);
    pSinL = bas + (p1l + p2l);
    pSinMag = Math.abs(p1) + Math.abs(p2);
    const q1 = produitDD(CTh, CTl, Ch, Cl);
    const q1l = bas;
    const q2 = produitDD(STh, STl, Sh, Sl);
    const q2l = bas;
    pCosH = sommeExacte(q1, -q2);
    pCosL = bas + (q1l - q2l);
    pCosMag = Math.abs(q1) + Math.abs(q2);
    const h = sommeRapide(pSinH, pSinL);
    pSinL = bas;
    pSinH = h;
    const g = sommeRapide(pCosH, pCosL);
    pCosL = bas;
    pCosH = g;
    if (Math.floor(k / 16384) % 2 === 1) {
        pSinH = -pSinH;
        pSinL = -pSinL;
        pCosH = -pCosH;
        pCosL = -pCosL;
    }
}
const epsPrecisSinCos = (mag)=>EPS_PRECIS * mag + 2.4e-35;
function arrondiTeste(h, l, eps) {
    const lb = h + (l - eps);
    const ub = h + (l + eps);
    return lb === ub ? lb : NaN;
}
let forcerPrecis = false;
let echelleRetenue = 0;
let precisRetenu = [
    NaN,
    NaN,
    NaN
];
function testeRapide(h, l, eps) {
    return forcerPrecis ? NaN : arrondiTeste(h, l, eps);
}
function testePrecis(h, l, eps) {
    if (forcerPrecis) precisRetenu = [
        h,
        l,
        eps
    ];
    return arrondiTeste(h, l, eps);
}
const SIN_PETIT = [
    '-0x1.5555555555555p-3',
    '-0x1.55554b00de7e8p-57',
    '0x1.111111110848p-7'
].map(hexa);
function sinPetitPrecis(x) {
    const c0 = SIN_PETIT[0];
    const c1 = SIN_PETIT[1];
    const c2 = SIN_PETIT[2];
    const x2h = x * x;
    const x2l = resteProduit(x, x, x2h);
    let h = c2 * x2h;
    h += c1;
    h = sommeRapide(c0, h);
    let l = bas;
    h = produitDD(h, l, x2h, x2l);
    l = bas;
    h = produitDD(h, l, x, 0);
    l = bas;
    h = sommeRapide(x, h);
    l += bas;
    return testePrecis(h, l, Math.abs(x) * EPS_PRECIS);
}
const SIN_PA = [
    '-0x1.5555555555555p-3',
    '0x1.1111111111111p-7',
    '-0x1.a01a01a01a01ap-13',
    '0x1.71de3a556c734p-19'
].map(hexa);
const TAN_PA = [
    '0x1.5555555555555p-2',
    '0x1.1111111111111p-3',
    '0x1.ba1ba1ba1ba1cp-5',
    '0x1.664f4882c10fap-6',
    '0x1.226e355e6c23dp-7'
].map(hexa);
const EPS_PETIT_ARG = deuxPuissance(-49);
const PETIT_ARG = 0.03125;
function petitArgument(x, P) {
    const x2 = x * x;
    let p = P[P.length - 1];
    for(let i = P.length - 2; i >= 0; i--)p = P[i] + x2 * p;
    const f = x * x2 * p;
    const e = Math.abs(f) * EPS_PETIT_ARG;
    const ub = f + e + x;
    const lb = f - e + x;
    return ub === lb && !forcerPrecis ? ub : NaN;
}
function sinus(x) {
    const ax = Math.abs(x);
    if (!(ax < Infinity)) return NaN;
    if (ax < 1.4901161193847656e-8) return x;
    if (ax < PETIT_ARG) {
        let r = petitArgument(x, SIN_PA);
        if (!Number.isNaN(r)) return r;
        if (ax < 1.52587890625e-5) r = sinPetitPrecis(x);
        else {
            sinCosPrecis(ax);
            r = testePrecis(pSinH, pSinL, epsPrecisSinCos(pSinMag));
            if (!Number.isNaN(r) && x < 0) r = -r;
        }
        if (!Number.isNaN(r)) return r;
    } else if (ax < 2147483648) {
        sinCosRapides(ax);
        const negatif = x < 0 !== (rImpair === 1);
        let r = testeRapide(rSinH, rSinL, EPS_SIN);
        if (!Number.isNaN(r)) return negatif ? -r : r;
        if (ax < 1.52587890625e-5) {
            r = sinPetitPrecis(x);
            if (!Number.isNaN(r)) return r;
        } else {
            sinCosPrecis(ax);
            r = testePrecis(pSinH, pSinL, epsPrecisSinCos(pSinMag));
            if (!Number.isNaN(r)) return x < 0 ? -r : r;
        }
    }
    return ziv('sin', x, 0);
}
function cosinus(x) {
    const ax = Math.abs(x);
    if (!(ax < Infinity)) return NaN;
    if (ax < 7.450580596923828e-9) return 1;
    if (ax < 2147483648) {
        sinCosRapides(ax);
        let r = testeRapide(rCosH, rCosL, EPS_SIN);
        if (!Number.isNaN(r)) return rImpair === 1 ? -r : r;
        sinCosPrecis(ax);
        r = testePrecis(pCosH, pCosL, epsPrecisSinCos(pCosMag));
        if (!Number.isNaN(r)) return r;
    }
    return ziv('cos', x, 0);
}
function tangente(x) {
    const ax = Math.abs(x);
    if (!(ax < Infinity)) return NaN;
    if (ax < 7.450580596923828e-9) return x;
    if (ax < PETIT_ARG) {
        const r = petitArgument(x, TAN_PA);
        if (!Number.isNaN(r)) return r;
    }
    if (ax < 2147483648) {
        if (ax >= PETIT_ARG) {
            sinCosRapides(ax);
            const nh = sommeExacte(rSinH, rSinL);
            const nl = bas;
            const dh = sommeExacte(rCosH, rCosL);
            const dl = bas;
            const t = quotientDD(nh, nl, dh, dl);
            const tl = bas;
            const eps = (EPS_SIN + Math.abs(t) * EPS_SIN) / Math.abs(dh) * 1.0000001 + Math.abs(t) * 7.888609052210118e-31;
            const r = testeRapide(t, tl, eps);
            if (!Number.isNaN(r)) return x < 0 ? -r : r;
        }
        sinCosPrecis(ax);
        const t = quotientDD(pSinH, pSinL, pCosH, pCosL);
        const tl = bas;
        const es = epsPrecisSinCos(pSinMag);
        const ec = epsPrecisSinCos(pCosMag);
        const eps = (es + Math.abs(t) * ec) / Math.abs(pCosH) * 1.0000001 + Math.abs(t) * 7.888609052210118e-31;
        const r = testePrecis(t, tl, eps);
        if (!Number.isNaN(r)) return x < 0 ? -r : r;
    }
    return ziv('tan', x, 0);
}
function exponentielle(x) {
    const ax = Math.abs(x);
    if (ax <= 5.551115123125783e-17) return 1.0 + x;
    if (Number.isNaN(x)) return NaN;
    if (ax >= EXP_MAX) {
        if (ax === Infinity) return x < 0 ? 0 : Infinity;
        if (x > 0) return Infinity;
        if (ax >= EXP_MIN) return 0;
    }
    const t = arrondiPair(x * EXP_S);
    const jt = t;
    const i0 = 2 * ((Math.floor(jt / 64) % 64 + 64) % 64);
    const i1 = 2 * ((jt % 64 + 64) % 64);
    const ie = Math.floor(jt / 4096);
    const th = produitDD(T0[i0 + 1], T0[i0], T1[i1 + 1], T1[i1]);
    const tl = bas;
    const dx = x - EXP_L2H * t + EXP_L2L * t;
    const dx2 = dx * dx;
    const p = 1 + dx * 0.5 + dx2 * (EXP_C2 + dx * EXP_C3);
    let fh = th;
    const tx = th * dx;
    let fl = tl + tx * p;
    if (x < EXP_SOUS) {
        const c2 = deuxPuissance(-ie - 1022);
        fh = sommeRapide(c2, fh);
        fl += bas;
        const ub = fh + (fl + EXP_EPS);
        const lb = fh + (fl - EXP_EPS);
        if (ub !== lb) return ziv('exp', x, 0);
        return (lb - c2) * deuxPuissance(ie + 64) * 5.421010862427522e-20;
    }
    const ub = fh + (fl + EXP_EPS);
    const lb = fh + (fl - EXP_EPS);
    if (ub !== lb) return ziv('exp', x, 0);
    return ie > 1023 ? lb * deuxPuissance(ie - 1) * 2 : lb * deuxPuissance(ie);
}
function logMinuscule(x) {
    if (x === 1) return 0;
    const c = LOG_TINY;
    const r = x - 1;
    const r2 = r * r;
    const p6 = c[4] + r * c[5];
    let p4 = c[2] + r * c[3];
    let p2 = c[0] + r * c[1];
    p4 = p4 + r2 * p6;
    p2 = p2 + r2 * p4;
    const h = sommeRapide(r, r2 * p2);
    const l = bas;
    const lb = h + (l - LOG_TINY_EPS * r);
    const ub = h + (l + LOG_TINY_EPS * r);
    if (lb === ub) return lb;
    return ziv('log', x, 0);
}
function logarithme(x) {
    if (!(x > 0)) return x === 0 ? -Infinity : NaN;
    if (x === Infinity) return Infinity;
    if (x >= 0.998046875 && x < 1.001953125) return logMinuscule(x);
    let e = exposant(x);
    const m = fois2(x, 52 - e);
    const c = m >= LOG_RACINE2 ? 1 : 0;
    e += c;
    const i = Math.floor(m / (c ? 17592186044416 : 8796093022208));
    const y = m * 2.220446049250313e-16 * (c ? 0.5 : 1);
    const j = i - 362;
    const r = INVERSE[j];
    const l1 = LOG_INV[2 * j];
    const l2 = LOG_INV[2 * j + 1];
    const ry = r * y;
    const z = ry - 1.0 + resteProduit(r, y, ry);
    const P = LOG_P;
    const z2 = z * z;
    const p45 = P[5] * z + P[4];
    const p23 = P[3] * z + P[2];
    let ph = p45 * z2 + p23;
    ph = ph * z + P[1];
    ph *= z2;
    const ee = e;
    const h = sommeRapide(ee * LOG2_H + l1, z);
    let l = bas;
    l = ph + (l + l2);
    l = ee * LOG2_L + l;
    const gauche = h + (l - LOG_ERR);
    const droite = h + (l + LOG_ERR);
    if (gauche === droite) return gauche;
    return ziv('log', x, 0);
}
function indiceAtan(ax) {
    vue.setFloat64(0, ax);
    const haut = vue.getUint32(0);
    const ic = 3 * ((haut >>> 19) - 2030);
    const ut = haut >>> 3 & 0xffff;
    const ut2 = Math.floor(ut * ut / 65536);
    return Math.floor((CA[ic] * 65536 + ut * CA[ic + 1] - ut2 * CA[ic + 2]) / 33554432);
}
let aH = 0;
let aL = 0;
let aE = 0;
function atanMorceaux(x) {
    const ax = Math.abs(x);
    const signe = x < 0 ? -1 : 1;
    let h;
    if (ax > ATAN_GRAND) {
        aH = signe * PI2_H;
        aL = signe * PI2_L;
        h = -1 / x;
    } else {
        const i = indiceAtan(ax);
        const ta = signe * A[2 * i];
        const id = signe * i;
        aL = signe * A[2 * i + 1] + ATAN_PI256_L * id;
        h = (x - ta) / (1 + x * ta);
        aH = ATAN_PI256_H * id;
    }
    const h2 = h * h;
    const h4 = h2 * h2;
    const ch = ATAN_CH;
    const f = ch[0] + h2 * ch[1] + h4 * (ch[2] + h2 * ch[3]);
    aL = h * f + aL;
    aE = h * ATAN_E;
}
let dH = 0;
let dL = 0;
let dMag = 0;
function atanPrecis(qh, ql) {
    const i = qh < ATAN_PETIT ? 0 : indiceAtan(qh);
    let h;
    let hl;
    if (i === 0) {
        h = qh;
        hl = ql;
    } else {
        const ta = A[2 * i];
        const zta = qh * ta;
        const ztal = resteProduit(qh, ta, zta) + ql * ta;
        const zmta = sommeExacte(qh - ta, ql);
        const zmtal = bas;
        const v = 1 + zta;
        const dv = 1 - v;
        const ev = dv + zta - (dv + v - 1) + ztal;
        const r = 1.0 / v;
        const rv = r * v;
        const rl = (1.0 - rv - resteProduit(r, v, rv) - ev * r) * r;
        h = r * zmta;
        hl = resteProduit(r, zmta, h) + rl * zmta + r * zmtal;
    }
    const h2 = produitDDRenorme(h, hl, h, hl);
    const h2l = bas;
    const h4 = h2 * h2;
    const h3 = produitDDRenorme(h, hl, h2, h2l);
    const h3l = bas;
    const cl = ATAN_R_CL;
    let fl = h2 * (cl[0] + h2 * cl[1] + h4 * (cl[2] + h2 * cl[3]));
    const c = ATAN_R_CH;
    let ch = c[2][0] + fl;
    let cll = c[2][0] - ch + fl + c[2][1];
    for(let k = 1; k >= 0; k--){
        ch = produitDDRenorme(h2, h2l, ch, cll);
        cll = bas;
        const th = ch + c[k][0];
        const tl = c[k][0] - th + ch;
        ch = th;
        cll += tl + c[k][1];
    }
    const f = produitDDRenorme(h3, h3l, ch, cll);
    fl = bas;
    let ah;
    let al;
    let at;
    if (i === 0) {
        ah = h;
        al = f;
        at = fl + hl;
    } else {
        const df = A[2 * i + 1];
        ah = ATAN_R_PI256[0] * i;
        al = ATAN_R_PI256[1] * i;
        at = ATAN_R_PI256[2] * i;
        al = sommeDDAtan(al, at, df, 0);
        at = bas;
        al = sommeDDAtan(al, at, h, hl);
        at = bas;
        al = sommeDDAtan(al, at, f, fl);
        at = bas;
    }
    const v0 = sommeRapide(ah, al);
    let v2 = bas;
    const v1 = sommeExacte(v2, at);
    v2 = bas;
    dH = v0;
    dL = v1 + v2;
    dMag = Math.abs(ah) + Math.abs(al) + Math.abs(h);
}
function arcTangente(x) {
    const ax = Math.abs(x);
    if (Number.isNaN(x)) return NaN;
    if (ax < ATAN_PETIT) {
        if (ax < 7.450580596923828e-9) return x;
        const ch2 = ATAN_CH2;
        const x2 = x * x;
        const x3 = x * x2;
        const x4 = x2 * x2;
        const f = x3 * (ch2[0] + x2 * ch2[1] + x4 * (ch2[2] + x2 * ch2[3]));
        const ub = f + f * ATAN_EPSP + x;
        const lb = f - f * ATAN_EPSM + x;
        if (ub === lb && !forcerPrecis) return ub;
        atanPrecis(ax, 0);
        const r = testePrecis(dH, dL, EPS_PRECIS * dMag);
        if (!Number.isNaN(r)) return x < 0 ? -r : r;
        return ziv('atan', x, 0);
    }
    if (ax >= ATAN_ENORME) return x < 0 ? -(PI2_H + PI2_L) : PI2_H + PI2_L;
    atanMorceaux(x);
    const ub = aL + aE + aH;
    const lb = aL - aE + aH;
    if (ub === lb && !forcerPrecis) return ub;
    if (ax <= 1) {
        atanPrecis(ax, 0);
        const r = testePrecis(dH, dL, EPS_PRECIS * dMag);
        if (!Number.isNaN(r)) return x < 0 ? -r : r;
    } else {
        const qh = 1 / ax;
        const p = qh * ax;
        const ql = (1 - p - resteProduit(qh, ax, p)) / ax;
        atanPrecis(qh, ql);
        const h = sommeRapide(PI2_H, -dH);
        const l = bas + (PI2_L - dL) + PI2_L2;
        const r = testePrecis(h, l, EPS_PRECIS * (dMag + PI2_H));
        if (!Number.isNaN(r)) return x < 0 ? -r : r;
    }
    return ziv('atan', x, 0);
}
function arcTangente2(y, x) {
    if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
    const negatif = y < 0 || Object.is(y, -0);
    const s = (v)=>negatif ? -v : v;
    const ax = Math.abs(x);
    const ay = Math.abs(y);
    if (ay === 0) return x > 0 || Object.is(x, 0) ? y : s(PI_H);
    if (ax === 0) return s(PI2_H);
    if (ay === Infinity) return s(ax === Infinity ? x > 0 ? PI_H / 4 : 2.356194490192345 : PI2_H);
    if (ax === Infinity) return x > 0 ? s(0) : s(PI_H);
    const echange = ay > ax;
    const num = echange ? ax : ay;
    const den = echange ? ay : ax;
    const ecart = exposant(num) - exposant(den);
    if (ecart <= -62) {
        if (!echange && x > 0) return s(quotientMinuscule(num, den));
        const q = num / den;
        const [oh, ol] = echange ? [
            PI2_H,
            PI2_L
        ] : [
            PI_H,
            PI_L
        ];
        const signeQ = echange ? x > 0 ? -1 : 1 : -1;
        const h = sommeRapide(oh, signeQ * q);
        const l = bas + ol;
        const r = arrondiTeste(h, l, Math.abs(q) * 2.220446049250313e-16 + 1e-31);
        if (!Number.isNaN(r)) return s(r);
        return ziv('atan2', y, x);
    }
    const k = den > 1e150 ? 2.2250738585072014e-308 * 4503599627370496 : den < 1e-150 ? 4503599627370496 * 4503599627370496 : 1;
    const nn = num * k;
    const dd = den * k;
    const qh = nn / dd;
    const ph = qh * dd;
    const ql = (nn - ph - resteProduit(qh, dd, ph)) / dd;
    let ah;
    let al;
    let e;
    if (qh < ATAN_PETIT) {
        const q2 = qh * qh;
        const f = qh * q2 * (ATAN_CH2[0] + q2 * ATAN_CH2[1] + q2 * q2 * (ATAN_CH2[2] + q2 * ATAN_CH2[3]));
        ah = qh;
        al = f + ql;
        e = Math.abs(f) * ATAN_EPSP + Math.abs(ql) * (q2 + 2.220446049250313e-16) + qh * 1.2e-32;
    } else {
        atanMorceaux(qh);
        ah = aH;
        al = aL + ql / (1 + qh * qh);
        e = Math.abs(aE) + Math.abs(ql) * 2.220446049250313e-16 + Math.abs(al) * 1.1102230246251565e-16;
    }
    let oh = 0;
    let ol = 0;
    let sgn = 1;
    if (echange) {
        oh = PI2_H;
        ol = PI2_L;
        sgn = -1;
    }
    if (x < 0) {
        oh = PI_H - oh;
        ol = PI_L - ol;
        sgn = -sgn;
    }
    let h = sommeExacte(oh, sgn * ah);
    let l = bas + (ol + sgn * al);
    let r = testeRapide(h, l, e + Math.abs(l) * 1.1102230246251565e-16 + (oh !== 0 ? 2e-32 : 0));
    if (!Number.isNaN(r)) return s(r);
    atanPrecis(qh, ql);
    h = sommeExacte(oh, sgn * dH);
    l = bas + (ol + sgn * dL);
    r = testePrecis(h, l, EPS_PRECIS * (dMag + Math.abs(oh)) + (oh !== 0 ? 1e-32 : 0));
    if (!Number.isNaN(r)) return s(r);
    return ziv('atan2', y, x);
}
function asinAcosPrecis(x, acos) {
    const ax = Math.abs(x);
    let h;
    let l;
    let mag;
    if (ax <= 0.5) {
        const p = ax * ax;
        const d = sommeRapide(1, -p);
        const dl = bas - resteProduit(ax, ax, p);
        const c = racineDD(d, dl);
        const cl = bas;
        const q = quotientDD(ax, 0, c, cl);
        atanPrecis(q, bas);
        if (!acos) {
            h = dH;
            l = dL;
            mag = dMag;
            return testePrecis(h, l, EPS_PRECIS * mag) * (x < 0 ? -1 : 1);
        }
        const sg = x < 0 ? 1 : -1;
        h = sommeExacte(PI2_H, sg * dH);
        l = bas + (PI2_L + sg * dL);
        return testePrecis(h, l, EPS_PRECIS * (dMag + PI2_H) + 1e-32);
    }
    const n = 1 - ax;
    const dh = sommeExacte(1, ax);
    const dl = bas;
    const q = quotientDD(n, 0, dh, dl);
    const t = racineDD(q, bas);
    atanPrecis(t, bas);
    const a2h = 2 * dH;
    const a2l = 2 * dL;
    if (acos && x > 0) return testePrecis(a2h, a2l, 2 * EPS_PRECIS * dMag);
    if (acos) {
        h = sommeRapide(PI_H, -a2h);
        l = bas + (PI_L - a2l);
        return testePrecis(h, l, 2 * EPS_PRECIS * dMag + EPS_PRECIS * PI_H + 1e-31);
    }
    h = sommeRapide(PI2_H, -a2h);
    l = bas + (PI2_L - a2l);
    return testePrecis(h, l, 2 * EPS_PRECIS * dMag + EPS_PRECIS * PI2_H + 1e-32) * (x < 0 ? -1 : 1);
}
function asinNoyau(z, zl, t, jd, f0h, f0l, eps) {
    const j = 8 * jd;
    const c = CC;
    const t2 = t * t;
    const d = t * (c[j + 2] + t * c[j + 3] + t2 * (c[j + 4] + t * c[j + 5] + t2 * (c[j + 6] + t * c[j + 7])));
    let fh = c[j];
    let fl = c[j + 1] + d;
    fh = produitDD(z, zl, fh, fl);
    fl = bas;
    fh = sommeDD(f0h, f0l, fh, fl);
    fl = bas;
    return testeRapide(fh, fl, eps);
}
function arcSinus(x) {
    const ax = Math.abs(x);
    if (!(ax <= 1)) return NaN;
    let t;
    let z;
    let zl;
    let jd;
    let f0h;
    let f0l;
    let eps;
    if (ax > 0.5) {
        f0h = x < 0 ? -PI2_H : PI2_H;
        f0l = x < 0 ? -PI2_L : PI2_L;
        if (ax === 1) return f0h + f0l;
        t = 2 - 2 * ax;
        jd = arrondiPair(t * 32);
        z = Math.sqrt(t) * (x < 0 ? 1 : -1);
        const zz = z * z;
        zl = (zz - t + resteProduit(z, z, zz)) * (-0.5 / t * z);
        t = 0.25 * t - jd * 0.0078125;
        eps = Math.abs(z * t) * ASIN_EPS_GRAND;
    } else {
        if (ax < ASIN_TOUT_PETIT) return x;
        f0h = 0;
        f0l = 0;
        t = x * x;
        jd = arrondiPair(t * 128);
        const xx = x * x;
        t = xx - jd * 0.0078125 + resteProduit(x, x, xx);
        z = x;
        zl = 0;
        eps = Math.abs(z * t) * ASIN_EPS_PETIT;
    }
    const r = asinNoyau(z, zl, t, jd, f0h, f0l, eps);
    if (!Number.isNaN(r)) return r;
    const p = asinAcosPrecis(x, false);
    if (!Number.isNaN(p)) return p;
    return ziv('asin', x, 0);
}
function arcCosinus(x) {
    const ax = Math.abs(x);
    if (!(ax <= 1)) return NaN;
    let t;
    let z;
    let zl;
    let jd;
    let f0h;
    let f0l;
    let eps;
    if (ax > 0.5) {
        f0h = x < 0 ? PI_H : 0;
        f0l = x < 0 ? PI_L : 0;
        if (ax === 1) return f0h + f0l;
        t = 2 - 2 * ax;
        jd = arrondiPair(t * 32);
        z = Math.sqrt(t) * (x < 0 ? -1 : 1);
        const zz = z * z;
        zl = (zz - t + resteProduit(z, z, zz)) * (-0.5 / t * z);
        t = 0.25 * t - jd * 0.0078125;
        eps = Math.abs(z * t) * ACOS_EPS_GRAND + 2.465190328815662e-32;
    } else {
        f0h = PI2_H;
        f0l = PI2_L;
        if (ax <= 3.0517578125e-5) {
            const v = ax <= ACOS_RIEN ? 0 : x * x * (ACOS_C * x);
            const h = sommeRapide(f0h, -x);
            const l = v + (bas + f0l);
            const lb = h + (l - ACOS_EPS1);
            const ub = h + (l + ACOS_EPS1);
            if (lb === ub && !forcerPrecis) return lb;
            const p = asinAcosPrecis(x, true);
            return Number.isNaN(p) ? ziv('acos', x, 0) : p;
        }
        t = x * x;
        jd = arrondiPair(t * 128);
        const xx = x * x;
        t = xx - jd * 0.0078125 + resteProduit(x, x, xx);
        z = -x;
        zl = 0;
        eps = z * t * ACOS_EPS_PETIT;
    }
    const r = asinNoyau(z, zl, t, jd, f0h, f0l, eps);
    if (!Number.isNaN(r)) return r;
    const p = asinAcosPrecis(x, true);
    if (!Number.isNaN(p)) return p;
    return ziv('acos', x, 0);
}
const LOG_Q = [
    '0x1.999999999999ap-3',
    '-0x1.5555555555555p-3',
    '0x1.2492492492492p-3',
    '-0x1.0000000000000p-3',
    '0x1.c71c71c71c71cp-4',
    '-0x1.999999999999ap-4',
    '0x1.745d1745d1746p-4'
].map(hexa);
const TIERS_H = hexa('0x1.5555555555555p-2');
const TIERS_L = hexa('0x1.5555555555555p-56');
const LOG2_LL = hexa('0x1.f97b57a079a19p-103');
const EXPA_CH = [
    [
        '0x1p+0',
        '0x0p+0'
    ],
    [
        '0x1p-1',
        '0x1.712f72ecec2cfp-99'
    ],
    [
        '0x1.5555555555555p-3',
        '0x1.5555555554d07p-57'
    ],
    [
        '0x1.5555555555555p-5',
        '0x1.55194d28275dap-59'
    ],
    [
        '0x1.1111111111111p-7',
        '0x1.12faa0e1c0f7bp-63'
    ],
    [
        '0x1.6c16c16da6973p-10',
        '-0x1.4ba45ab25d2a3p-64'
    ],
    [
        '0x1.a01a019eb7f31p-13',
        '-0x1.9091d845ecd36p-67'
    ]
].map(([a, b])=>[
        hexa(a),
        hexa(b)
    ]);
const EXP_L2LL = hexa('0x1.9ff0342542fc3p-102');
const EPS_LOGDD = deuxPuissance(-92);
const EPS_EXPDD = deuxPuissance(-97);
let lH = 0;
let lL = 0;
function logDD(a) {
    let e = exposant(a);
    const m = fois2(a, 52 - e);
    const c = m >= LOG_RACINE2 ? 1 : 0;
    e += c;
    const i = Math.floor(m / (c ? 17592186044416 : 8796093022208));
    const y = m * 2.220446049250313e-16 * (c ? 0.5 : 1);
    const j = i - 362;
    const r = INVERSE[j];
    const l1 = LOG_INV[2 * j];
    const l2 = LOG_INV[2 * j + 1];
    const ry = r * y;
    const z = ry - 1.0 + resteProduit(r, y, ry);
    const q = LOG_Q;
    const Q = q[0] + z * (q[1] + z * (q[2] + z * (q[3] + z * (q[4] + z * (q[5] + z * q[6])))));
    let ph = z * Q;
    let pl = resteProduit(z, Q, ph);
    let th = sommeRapide(-0.25, ph);
    let tl = bas + pl;
    ph = z * th;
    pl = resteProduit(z, th, ph) + z * tl;
    th = sommeRapide(TIERS_H, ph);
    tl = bas + (TIERS_L + pl);
    ph = z * th;
    pl = resteProduit(z, th, ph) + z * tl;
    th = sommeRapide(-0.5, ph);
    tl = bas + pl;
    ph = z * th;
    pl = resteProduit(z, th, ph) + z * tl;
    th = sommeRapide(1, ph);
    tl = bas + pl;
    const L1h = z * th;
    const L1l = resteProduit(z, th, L1h) + z * tl;
    const A = e * LOG2_H + l1;
    const bh = e * LOG2_L;
    const bl = resteProduit(e, LOG2_L, bh) + e * LOG2_LL;
    const h1 = sommeExacte(A, L1h);
    const e1 = bas;
    const h2 = sommeExacte(h1, bh);
    const e2 = bas;
    lH = sommeRapide(h2, e1 + e2 + (l2 + L1l) + bl);
    lL = bas;
}
let xH = 0;
let xL = 0;
let xE = 0;
function expDD(zh, zl) {
    const t = arrondiPair(zh * EXP_S);
    const i0 = 2 * ((Math.floor(t / 64) % 64 + 64) % 64);
    const i1 = 2 * ((t % 64 + 64) % 64);
    xE = Math.floor(t / 4096);
    const th = produitDD(T0[i0 + 1], T0[i0], T1[i1 + 1], T1[i1]);
    const tl = bas;
    const dx = zh - EXP_L2H * t;
    let dxl = EXP_L2L * t;
    const dxll = EXP_L2LL * t + resteProduit(EXP_L2L, t, dxl);
    const dx1 = sommeExacte(dx, dxl);
    const dxh = sommeExacte(dx1, bas + dxll + zl);
    dxl = bas;
    let fh = EXPA_CH[6][0];
    let fl = EXPA_CH[6][1];
    for(let i = 5; i >= 0; i--){
        const p = produitDD(dxh, dxl, fh, fl);
        const pl = bas;
        fh = sommeExacte(EXPA_CH[i][0], p);
        fl = bas + (EXPA_CH[i][1] + pl);
    }
    const gh = produitDD(dxh, dxl, fh, fl);
    const gl = bas;
    const g2 = produitDD(gh, gl, th, tl);
    const g2l = bas;
    xH = sommeDD(th, tl, g2, g2l);
    xL = bas;
}
function puissanceDeDeux(E) {
    if (E > 1023) return Infinity;
    if (E >= -1074) return deuxPuissance(E);
    return 0;
}
function puissanceExacte(a, y) {
    let [ma, ea] = decomposer(a);
    while(ma % 2 === 0){
        ma /= 2;
        ea++;
    }
    let [my, ey] = decomposer(y);
    while(my % 2 === 0){
        my /= 2;
        ey++;
    }
    const signeY = y < 0 ? -1 : 1;
    let base = ma;
    let n = 0;
    let E = 0;
    if (ey >= 0) {
        if (ma === 1) {
            if (ey > 20) return puissanceDeDeux(signeY * ea > 0 ? 4096 : -4096);
            return puissanceDeDeux(Math.max(-4096, Math.min(4096, ea * y)));
        }
        if (y < 0 || ey > 6 || exposant(ma) * y > 54) return NaN;
        n = y;
        E = ea * y;
    } else {
        const k = -ey;
        if (k > 60) return NaN;
        const dk = 2 ** k;
        if (ea % dk !== 0) return NaN;
        if (ma === 1) return puissanceDeDeux(Math.max(-4096, Math.min(4096, ea / dk * my * signeY)));
        if (k > 5 || y < 0) return NaN;
        for(let i = 0; i < k; i++){
            const s = Math.floor(Math.sqrt(base));
            if (s * s !== base) return NaN;
            base = s;
        }
        if (exposant(base) * my > 54) return NaN;
        n = my;
        E = ea / dk * my;
    }
    let P = [
        1
    ];
    for(let i = 0; i < n; i++)P = gMultiplier(P, gDepuis(base));
    return gArrondi(P, -E);
}
function puissanceEntiere(a, n) {
    let k = Math.abs(n);
    let bh = a;
    let bl = 0;
    let rh = 1;
    let rl = 0;
    for(;;){
        if (k % 2 === 1) {
            const p = produitDD(rh, rl, bh, bl);
            rh = sommeRapide(p, bas);
            rl = bas;
        }
        k = Math.floor(k / 2);
        if (k === 0) break;
        const q = produitDD(bh, bl, bh, bl);
        bh = sommeRapide(q, bas);
        bl = bas;
    }
    if (n < 0) {
        const q = quotientDD(1, 0, rh, rl);
        rh = sommeRapide(q, bas);
        rl = bas;
    }
    if (!(rh > 9.332636185032189e-302 && rh < 1.0715086071862673e301)) return NaN;
    echelleRetenue = 0;
    return testePrecis(rh, rl, Math.abs(rh) * EPS_PRECIS);
}
function puissancePositive(a, y) {
    if (Math.abs(y) <= 64 && Math.floor(y) === y) {
        const r = puissanceEntiere(a, y);
        if (!Number.isNaN(r)) return r;
        if (forcerPrecis) return NaN;
    }
    logDD(a);
    const zh = y * lH;
    const zl = resteProduit(y, lH, zh) + y * lL;
    if (zh > 2000) return Infinity;
    if (zh < -2000) return 0;
    if (Math.abs(zh) <= 708) {
        expDD(zh, zl);
        const eps = Math.abs(xH) * (Math.abs(y) * EPS_LOGDD + EPS_EXPDD + Math.abs(zh) * deuxPuissance(-102));
        echelleRetenue = xE;
        const r = testePrecis(xH, xL, eps);
        if (!Number.isNaN(r)) return r * deuxPuissance(xE);
    }
    if (forcerPrecis) return NaN;
    const exacte = puissanceExacte(a, y);
    if (!Number.isNaN(exacte)) return exacte;
    return ziv('pow', a, y);
}
function puissance(x, y) {
    if (Number.isNaN(y)) return NaN;
    if (y === 0) return 1;
    if (Number.isNaN(x)) return NaN;
    const ay = Math.abs(y);
    const entier = ay < Infinity && Math.floor(ay) === ay;
    const impair = entier && ay < 9007199254740992 && ay % 2 === 1;
    if (x === Infinity) return y > 0 ? Infinity : 0;
    if (x === -Infinity) return y > 0 ? impair ? -Infinity : Infinity : impair ? -0 : 0;
    if (x === 0) {
        const negatif = Object.is(x, -0) && impair;
        if (y > 0) return negatif ? -0 : 0;
        return negatif ? -Infinity : Infinity;
    }
    const ax = Math.abs(x);
    if (ay === Infinity) {
        if (ax === 1) return NaN;
        return ax > 1 === y > 0 ? Infinity : 0;
    }
    if (x < 0 && !entier) return NaN;
    const signe = x < 0 && impair ? -1 : 1;
    if (y === 1) return x;
    if (y === -1) return 1 / x;
    if (y === 2) return x * x;
    if (y === 0.5) return Math.sqrt(x);
    if (ax === 1) return signe;
    return signe * puissancePositive(ax, y);
}
const FONCTIONS = {
    pow: puissance,
    sin: sinus,
    cos: cosinus,
    tan: tangente,
    asin: arcSinus,
    acos: arcCosinus,
    atan: arcTangente,
    exp: exponentielle,
    log: logarithme,
    atan2: (x, y)=>arcTangente2(x, y)
};
function cheminLent(f, x, y = 0) {
    const ax = Math.abs(x);
    const trivial = !Number.isFinite(x) || x === 0 || f === 'sin' && ax < 1.4901161193847656e-8 || f === 'tan' && ax < 7.450580596923828e-9 || f === 'cos' && ax < 7.450580596923828e-9 || f === 'atan' && (ax < 7.450580596923828e-9 || ax >= ATAN_ENORME) || f === 'asin' && (ax < ASIN_TOUT_PETIT || ax >= 1) || f === 'acos' && ax >= 1 || f === 'exp' && (ax <= 5.551115123125783e-17 || x >= EXP_MAX || x <= -EXP_MIN) || f === 'log' && (x < 0 || x === 1) || f === 'atan2' && (!Number.isFinite(y) || y === 0 || ax <= Math.abs(y) && y > 0 && exposant(ax) - exposant(Math.abs(y)) <= -62);
    if (f === 'pow') {
        const ay = Math.abs(y);
        if (!Number.isFinite(x) || !Number.isFinite(y) || x === 0 || y === 0 || ax === 1 || x < 0 || ay === 1 || y === 2 || y === 0.5) return puissance(x, y);
        const exacte = puissanceExacte(ax, y);
        if (!Number.isNaN(exacte)) return exacte;
        logDD(ax);
        if (Math.abs(y * lH) > 1500) return puissance(x, y);
        return ziv('pow', ax, y);
    }
    if (trivial) return FONCTIONS[f](x, y);
    return ziv(f, x, y);
}
function cheminPrecis(f, x, y = 0) {
    precisRetenu = [
        NaN,
        NaN,
        NaN
    ];
    forcerPrecis = true;
    try {
        FONCTIONS[f](x, y);
    } finally{
        forcerPrecis = false;
    }
    const echelle = echelleRetenue;
    echelleRetenue = 0;
    let [h, l, eps] = precisRetenu;
    precisRetenu = [
        NaN,
        NaN,
        NaN
    ];
    if (f === 'pow') {
        const s = deuxPuissance(echelle);
        [h, l, eps] = [
            h * s,
            l * s,
            eps * s
        ];
        const ay = Math.abs(y);
        if (x < 0 && Number.isInteger(ay) && ay % 2 === 1) return [
            -h,
            -l,
            eps
        ];
        return [
            h,
            l,
            eps
        ];
    }
    const impaire = f === 'sin' && Math.abs(x) >= 1.52587890625e-5 || f === 'tan' || f === 'atan' || f === 'asin';
    const negatif = f === 'atan2' ? x < 0 : impaire && x < 0;
    return negatif ? [
        -h,
        -l,
        eps
    ] : [
        h,
        l,
        eps
    ];
}
    _meHumalis = { sinus, cosinus, tangente, arcSinus, arcCosinus, arcTangente, arcTangente2, exponentielle, logarithme, puissance };
    return _meHumalis;
  }
  function sinusExactHumalis(x) { return (_meHumalis || _mathsExactesHumalis()).sinus(x); }
  function cosinusExactHumalis(x) { return (_meHumalis || _mathsExactesHumalis()).cosinus(x); }
  function tangenteExactHumalis(x) { return (_meHumalis || _mathsExactesHumalis()).tangente(x); }
  function arcSinusExactHumalis(x) { return (_meHumalis || _mathsExactesHumalis()).arcSinus(x); }
  function arcCosinusExactHumalis(x) { return (_meHumalis || _mathsExactesHumalis()).arcCosinus(x); }
  function arcTangenteExactHumalis(x) { return (_meHumalis || _mathsExactesHumalis()).arcTangente(x); }
  function atan2ExactHumalis(y, x) { return (_meHumalis || _mathsExactesHumalis()).arcTangente2(y, x); }
  function exponentielleExacteHumalis(x) { return (_meHumalis || _mathsExactesHumalis()).exponentielle(x); }
  function logarithmeExactHumalis(x) { return (_meHumalis || _mathsExactesHumalis()).logarithme(x); }
  function puissanceExacteHumalis(x, y) { return (_meHumalis || _mathsExactesHumalis()).puissance(x, y); }
`;

export const MATHS_EXACTES_TS = `
interface MathsExactesHumalis {
  sinus(x: number): number;
  cosinus(x: number): number;
  tangente(x: number): number;
  arcSinus(x: number): number;
  arcCosinus(x: number): number;
  arcTangente(x: number): number;
  arcTangente2(y: number, x: number): number;
  exponentielle(x: number): number;
  logarithme(x: number): number;
  puissance(x: number, y: number): number;
}
let _meHumalis: MathsExactesHumalis | undefined;
function _mathsExactesHumalis(): MathsExactesHumalis {
  if (_meHumalis) return _meHumalis;
  const SC_U1 = ${JSON.stringify(SC_U1)};
  const SC_U2 = ${JSON.stringify(SC_U2)};
  const EXP_T0 = ${JSON.stringify(EXP_T0)};
  const EXP_T1 = ${JSON.stringify(EXP_T1)};
  const LOG_INVERSE = ${JSON.stringify(LOG_INVERSE)};
  const LOG_LOG_INV = ${JSON.stringify(LOG_LOG_INV)};
  const ATAN_A = ${JSON.stringify(ATAN_A)};
  const ATAN_C = ${JSON.stringify(ATAN_C)};
  const ASIN_CC = ${JSON.stringify(ASIN_CC)};
  const BITS_CONSTANTES = ${JSON.stringify(BITS_CONSTANTES)};
  const PI_BITS = ${JSON.stringify(PI_BITS)};
  const LN2_BITS = ${JSON.stringify(LN2_BITS)};
/**
 * Les fonctions mathématiques arrondies exactement : sinus, cosinus, tangente, arc sinus, arc cosinus, arc tangente,
 * atan2, exponentielle, logarithme et puissance rendent la valeur mathématique exacte, arrondie au plus près en nombre
 * de 64 bits (à égalité, vers le nombre pair), avec les cas particuliers de JavaScript (NaN, ±0, ±∞). C'est la règle
 * de Humalis sur toutes les cibles : le même programme rend les mêmes bits partout, quelle que soit la bibliothèque
 * mathématique du système.
 *
 * Ce module est la copie de référence, en TypeScript, des algorithmes que la cible Godot porte en GDScript
 * (src/cibles/godot/maths-exactes.ts) ; les autres cibles les porteront de la même façon. Il n'emploie que des
 * opérations de la norme IEEE 754 (addition, multiplication, division, racine carrée, toutes arrondies au plus près)
 * et des entiers : aucune opération fusionnée (FMA), aucune fonction de la bibliothèque du système.
 *
 * Trois étages, selon la méthode de Ziv :
 *   1. le chemin rapide, porté de CORE-MATH (voir la licence ci-dessous) : une approximation en double-double et une
 *      borne d'erreur ; si l'intervalle ne s'arrondit qu'en un seul nombre, c'est le résultat (presque toujours) ;
 *   2. un chemin précis, en double-double, environ 2^-100 en relatif ;
 *   3. le chemin lent : des entiers de taille quelconque (membres de 24 bits), en virgule fixe, avec une borne d'erreur
 *      tenue à chaque opération ; la précision double tant que l'arrondi n'est pas sûr. Ces fonctions ne rendent
 *      jamais un milieu exact entre deux nombres (hors des cas particuliers, traités à part) : il s'arrête toujours.
 *
 * Où CORE-MATH emploie une FMA :
 *   - pour le terme d'erreur exact d'un produit, fma(a, b, −a·b) : la méthode de Dekker rend exactement le même nombre ;
 *   - quand le résultat est exact (prouvé par CORE-MATH), par exemple fma(k, −π/2^14, x) : on le calcule exactement
 *     (produit de Dekker, puis soustractions exactes) ;
 *   - sinon (log, atan) : une multiplication et une addition, et la borne d'erreur est élargie de l'arrondi de plus
 *     (justifié à chaque endroit).
 *
 * Licence de CORE-MATH (https://core-math.gitlabpages.inria.fr/), dont viennent les chemins rapides, leurs
 * polynômes, leurs bornes et leurs tables (maths-exactes-tables.ts), le chemin précis de atan (as_atan_refine2) et
 * celui de exp (as_exp_accurate, pour la puissance).
 * Les avis de droits d'auteur des fichiers repris, tels quels :
 *   sin.c : Copyright (c) 2026 Paul Zimmermann and Alexei Sibidanov
 *   cos.c : Copyright (c) 2026 Paul Zimmermann
 *   exp.c : Copyright (c) 2022-2026 Alexei Sibidanov <sibid@uvic.ca>.
 *   log.c : Copyright (c) 2022-2026 INRIA and CERN.
 *   atan.c : Copyright (c) 2023-2026 Alexei Sibidanov <sibid@uvic.ca>.
 *   asin.c : Copyright (c) 2022-2026 Alexei Sibidanov <sibid@uvic.ca>.
 *   acos.c : Copyright (c) 2024-2025 Alexei Sibidanov.
 * La licence de ces fichiers :
 *   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 *   documentation files (the "Software"), to deal in the Software without restriction, including without limitation
 *   the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
 *   to permit persons to whom the Software is furnished to do so, subject to the following conditions:
 *   The above copyright notice and this permission notice shall be included in all copies or substantial portions of
 *   the Software.
 *   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
 *   THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 *   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
 *   CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
 *   IN THE SOFTWARE.
 */

// ─── Les bits et les constantes ─────────────────────────────────────────

const vue = new DataView(new ArrayBuffer(8));

/** Une table de nombres de 64 bits (base 64, petit-boutiste). */
function lireTable(b64: string): Float64Array {
  const brut = atob(b64);
  const t = new Float64Array(brut.length / 8);
  for (let i = 0; i < t.length; i++) {
    for (let j = 0; j < 8; j++) vue.setUint8(j, brut.charCodeAt(8 * i + j));
    t[i] = vue.getFloat64(0, true);
  }
  return t;
}

/** 2^n, exactement, pour −1074 ≤ n ≤ 1023. */
function deuxPuissance(n: number): number {
  if (n < -1022) return deuxPuissance(n + 64) * 5.421010862427522e-20; // × 2^−64, exact
  vue.setUint32(0, (n + 1023) * 1048576);
  vue.setUint32(4, 0);
  return vue.getFloat64(0);
}

/** x · 2^n, exactement quand le résultat est représentable (en deux pas si 2^n ne l'est pas). */
function fois2(x: number, n: number): number {
  if (n > 1023) return x * 8.98846567431158e307 * deuxPuissance(n - 1023);
  if (n < -1022) return x * 2.2250738585072014e-308 * deuxPuissance(n + 1022);
  return x * deuxPuissance(n);
}

/** Un nombre écrit en hexadécimal comme en C (« 0x1.921fb54442d18p+1 »), lu exactement. */
function hexa(s: string): number {
  const m = /^([+-]?)0x([0-9a-f])(?:\\.([0-9a-f]*))?p([+-]?\\d+)$/i.exec(s);
  if (!m) throw new Error(\`nombre hexadécimal mal écrit : \${s}\`);
  const fraction = m[3] ?? '';
  const mantisse = parseInt(m[2]! + fraction, 16); // au plus 53 bits : exact
  const v = mantisse * deuxPuissance(Number(m[4]) - 4 * fraction.length);
  return m[1] === '-' ? -v : v;
}

/** Le plancher de log2 |x|, pour x fini et non nul (sous-normaux compris). */
function exposant(x: number): number {
  vue.setFloat64(0, x);
  const e = (vue.getUint32(0) >>> 20) & 0x7ff;
  if (e !== 0) return e - 1023;
  return exposant(x * 18446744073709551616) - 64; // × 2^64
}

/** L'entier le plus proche, à égalité vers le pair, pour |v| < 2^51 (l'arrondi de la somme fait le travail). */
const MAGIQUE = 6755399441055744; // 0x1.8p52
const arrondiPair = (v: number) => v + MAGIQUE - MAGIQUE;

// ─── Les opérations exactes ─────────────────────────────────────────────

/** Le second résultat des opérations exactes ci-dessous (la partie basse). */
let bas = 0;
const SCINDE = 134217729; // 2^27 + 1 (Veltkamp)

/** a·b − p exactement, pour p = a·b arrondi : le terme fma(a, b, −p) de CORE-MATH, par la méthode de Dekker. */
function resteProduit(a: number, b: number, p: number): number {
  let t = SCINDE * a;
  const ah = t - (t - a);
  const al = a - ah;
  t = SCINDE * b;
  const bh = t - (t - b);
  const bl = b - bh;
  return ((ah * bh - p) + ah * bl + al * bh) + al * bl;
}

/** a + b = s + bas exactement, quand |a| ≥ |b| (fasttwosum). */
function sommeRapide(a: number, b: number): number {
  const s = a + b;
  bas = b - (s - a);
  return s;
}

/** a + b = s + bas exactement, sans condition (twosum). */
function sommeExacte(a: number, b: number): number {
  const s = a + b;
  const bb = s - a;
  bas = (a - (s - bb)) + (b - bb);
  return s;
}

/** (xh + xl) + (yh + yl), |xh| ≥ |yh| (fastsum de CORE-MATH). */
function sommeDD(xh: number, xl: number, yh: number, yl: number): number {
  const s = sommeRapide(xh, yh);
  bas = (xl + yl) + bas;
  return s;
}

/** (xh + xl)·(ch + cl), sans xl·cl (muldd de CORE-MATH). */
function produitDD(xh: number, xl: number, ch: number, cl: number): number {
  const p = xh * ch;
  bas = (xh * cl + xl * ch) + resteProduit(xh, ch, p);
  return p;
}

/** Le produit de atan.c (muldd_acc) : le résultat renormalisé. */
function produitDDRenorme(xh: number, xl: number, ch: number, cl: number): number {
  const ahlh = ch * xl;
  const alhh = cl * xh;
  const ahhh = ch * xh;
  let ahhl = resteProduit(ch, xh, ahhh);
  ahhl += alhh + ahlh;
  return sommeRapide(ahhh, ahhl);
}

/** La somme de atan.c (adddd). */
function sommeDDAtan(xh: number, xl: number, ch: number, cl: number): number {
  const s = xh + ch;
  const d = s - xh;
  bas = ((ch - d) + (xh + (d - s))) + (xl + cl);
  return s;
}

/** Le quotient (ah + al) / (bh + bl) en double-double ; |al| ≤ ulp(ah), |bl| ≤ ulp(bh). */
function quotientDD(ah: number, al: number, bh: number, bl: number): number {
  const q = ah / bh;
  const p = q * bh;
  const reste = ((ah - p) - resteProduit(q, bh, p) + al) - q * bl;
  bas = reste / bh;
  return q;
}

/** √(h + l) en double-double. */
function racineDD(h: number, l: number): number {
  const r = Math.sqrt(h);
  const p = r * r;
  bas = (((h - p) - resteProduit(r, r, p)) + l) * (0.5 / r);
  return r;
}

// ─── Les tables et les constantes de CORE-MATH ──────────────────────────

const U1 = lireTable(SC_U1);
const U2 = lireTable(SC_U2);
const T0 = lireTable(EXP_T0);
const T1 = lireTable(EXP_T1);
const INVERSE = lireTable(LOG_INVERSE);
const LOG_INV = lireTable(LOG_LOG_INV);
const A = lireTable(ATAN_A);
const CA = lireTable(ATAN_C);
const CC = lireTable(ASIN_CC);

// sin, cos (sin.c, cos.c).
const INVPI = hexa('0x1.45f306dc9c883p+12'); // |INVPI/2^14 − 1/π| < 2^-55.496
const PIH = hexa('-0x1.921fb54442d18p-13'); // |2^14·(PIH + PIL) + π| < 2^-108.041
const PIL = hexa('-0x1.1a62633145c07p-67');
const PIL2 = hexa('0x1.f1976b7ed8fbcp-123'); // la troisième part : PIH + PIL + PIL2 = −π/2^14 à 2^-176 près
const SIN_C3 = hexa('0x1.55555553068fp-3');
const COS_C4 = hexa('0x1.55555553bfd3p-5');
const EPS_SIN = hexa('0x1.dep-64');
// exp (exp.c).
const EXP_S = hexa('0x1.71547652b82fep+12');
const EXP_L2H = hexa('0x1.62e42ffp-13');
const EXP_L2L = hexa('0x1.718432a1b0e26p-47');
const EXP_C2 = hexa('0x1.55555557e54ffp-3');
const EXP_C3 = hexa('0x1.55555553a12f4p-5');
const EXP_EPS = hexa('0x1.27p-62');
const EXP_MAX = hexa('0x1.62e42fefa39fp+9');
const EXP_MIN = hexa('0x1.74910d52d3052p+9');
const EXP_SOUS = hexa('-0x1.6232bdd7abcd2p+9');
// log (log.c).
const LOG_P = ['0x1p0', '-0x1.ffffffffffffap-2', '0x1.555555554f4d8p-2', '-0x1.0000000537df6p-2', '0x1.999a14758b084p-3', '-0x1.55362255e0f63p-3'].map(hexa);
const LOG2_H = hexa('0x1.62e42fefa38p-1');
const LOG2_L = hexa('0x1.ef35793c7673p-45');
const LOG_RACINE2 = 6369051672525773; // 0x16a09e667f3bcd : √2 · 2^52, arrondi
/**
 * La borne du chemin rapide de log.c est 0x1.b6p-69. Ici, quatre fma du polynôme et la dernière, e·log2_l + l, sont
 * faites en deux arrondis : l'arrondi de plus vaut au plus 2^-64 sur p23 (porté à ph puis multiplié par z·z2 < 2^-26),
 * 2^-65 sur p45, 2^-64 sur ph·z + P1 (multiplié par z2 < 2^-17.7), et 2^-87 sur e·log2_l : moins de 2^-80 en tout.
 * La borne devient 0x1.b8p-69 (0x1.b6p-69 + 2^-80 < 0x1.b7p-69).
 */
const LOG_ERR = hexa('0x1.b8p-69');
const LOG_TINY = ['-0x1p-1', '0x1.5555555555555p-2', '-0x1.fffffffff7999p-3', '0x1.9999999a0bbcfp-3', '-0x1.5555b5558ae3p-3', '0x1.24915abb06a9p-3'].map(hexa);
const LOG_TINY_EPS = hexa('0x1.d1p-61');
// atan (atan.c).
const ATAN_CH = ['0x1p+0', '-0x1.555555555552bp-2', '0x1.9999999069c2p-3', '-0x1.248d2c8444ac6p-3'].map(hexa);
const ATAN_CH2 = ['-0x1.5555555555555p-2', '0x1.99999999998c1p-3', '-0x1.249249176aecp-3', '0x1.c711fd121ae8p-4'].map(hexa);
const ATAN_PETIT = hexa('0x1.b21c475e6362ap-8');
const ATAN_GRAND = hexa('0x1.2ded8e34a9035p+7');
const ATAN_ENORME = hexa('0x1.d02967c31cdb5p+53');
const ATAN_PI256_H = hexa('0x1.921fb54442dp-7');
const ATAN_PI256_L = hexa('0x1.8469898cc517p-55');
/**
 * atan.c borne l'erreur par h·0x3.fp-52 ; ici al = h·f + al est fait en deux arrondis (fma(h, f, al) dans
 * CORE-MATH) : l'arrondi de plus vaut au plus |h·f|·2^-53 ≤ |h|·2^-53 (f ≤ 1). La borne devient h·0x4.8p-52.
 */
const ATAN_E = hexa('0x4.8p-52');
const ATAN_EPSP = hexa('0x1.6p-50');
const ATAN_EPSM = hexa('0x1.6p-51');
const ATAN_R_CH = [['-0x1.5555555555555p-2', '-0x1.5555555555555p-56'], ['0x1.999999999999ap-3', '-0x1.999999999bcb8p-57'], ['-0x1.2492492492492p-3', '-0x1.249242093c016p-57']].map(([h, l]) => [hexa(h!), hexa(l!)] as const);
const ATAN_R_CL = ['0x1.c71c71c71c71cp-4', '-0x1.745d1745d1265p-4', '0x1.3b13b115bcbc4p-4', '-0x1.1107c41ad3253p-4'].map(hexa);
const ATAN_R_PI256 = [hexa('0x1.921fb54442dp-7'), hexa('0x1.8469898cc518p-55'), hexa('-0x1.fc8f8cbb5bf8p-104')] as const;
// π, π/2 en trois parts.
const PI_H = hexa('0x1.921fb54442d18p+1');
const PI_L = hexa('0x1.1a62633145c07p-53');
const PI_L2 = hexa('-0x1.f1976b7ed8fbcp-109');
const PI2_H = PI_H / 2;
const PI2_L = PI_L / 2;
const PI2_L2 = PI_L2 / 2;
// asin, acos (asin.c, acos.c).
const ASIN_EPS_GRAND = hexa('0x1.99p-52');
const ASIN_EPS_PETIT = hexa('0x1.77p-52');
const ASIN_TOUT_PETIT = hexa('0x1.7137449123ef6p-26');
const ACOS_EPS_GRAND = hexa('0x1.8cp-52');
const ACOS_EPS_PETIT = hexa('0x1.81p-52');
const ACOS_EPS1 = hexa('0x1.34p-79');
const ACOS_C = hexa('-0x1.5555555555555p-3');
const ACOS_RIEN = hexa('0x1.cb3b3869747f4p-55');
// Les chemins précis : leur erreur est sous 2^-100 en relatif ; leur test d'arrondi prend 2^-97, huit fois plus large.
// Mesurée contre la référence (tests/maths-exactes.test.ts), l'erreur réelle reste sous 6 % de cette borne (sinus)
// et sous 3 % pour les autres fonctions.
const EPS_PRECIS = deuxPuissance(-97);

// ─── Le chemin lent : des entiers de taille quelconque ──────────────────

/** Un entier positif ou nul : ses membres de 24 bits, du plus faible au plus fort, sans zéro en tête ([] vaut 0). */
type Grand = number[];
const BASE = 16777216;

function gNormaliser(a: Grand): Grand {
  while (a.length > 0 && a[a.length - 1] === 0) a.pop();
  return a;
}

function gDepuis(n: number): Grand {
  const r: Grand = [];
  while (n > 0) {
    const q = Math.floor(n / BASE);
    r.push(n - q * BASE);
    n = q;
  }
  return r;
}

/** La valeur de a, exacte si a < 2^53. */
function gNombre(a: Grand): number {
  let v = 0;
  for (let i = a.length - 1; i >= 0; i--) v = v * BASE + a[i]!;
  return v;
}

function gLongueur(a: Grand): number {
  if (a.length === 0) return 0;
  let t = a[a.length - 1]!;
  let b = 0;
  while (t > 0) {
    b++;
    t = Math.floor(t / 2);
  }
  return (a.length - 1) * 24 + b;
}

function gComparer(a: Grand, b: Grand): number {
  if (a.length !== b.length) return a.length < b.length ? -1 : 1;
  for (let i = a.length - 1; i >= 0; i--) if (a[i] !== b[i]) return a[i]! < b[i]! ? -1 : 1;
  return 0;
}

function gAjouter(a: Grand, b: Grand): Grand {
  const n = Math.max(a.length, b.length);
  const r: Grand = [];
  let retenue = 0;
  for (let i = 0; i < n; i++) {
    let t = (a[i] ?? 0) + (b[i] ?? 0) + retenue;
    retenue = t >= BASE ? 1 : 0;
    if (retenue) t -= BASE;
    r.push(t);
  }
  if (retenue) r.push(1);
  return r;
}

/** a − b, pour a ≥ b. */
function gSoustraire(a: Grand, b: Grand): Grand {
  const r: Grand = [];
  let emprunt = 0;
  for (let i = 0; i < a.length; i++) {
    let t = a[i]! - (b[i] ?? 0) - emprunt;
    emprunt = t < 0 ? 1 : 0;
    if (emprunt) t += BASE;
    r.push(t);
  }
  return gNormaliser(r);
}

/** |a − b|, et vrai si a < b. */
function gEcart(a: Grand, b: Grand): [Grand, boolean] {
  return gComparer(a, b) >= 0 ? [gSoustraire(a, b), false] : [gSoustraire(b, a), true];
}

/** a · 2^n. */
function gGauche(a: Grand, n: number): Grand {
  if (a.length === 0) return [];
  const membres = Math.floor(n / 24);
  const b = n - membres * 24;
  const p = 2 ** b;
  const r: Grand = new Array(membres).fill(0);
  let retenue = 0;
  for (let i = 0; i < a.length; i++) {
    const t = a[i]! * p + retenue;
    retenue = Math.floor(t / BASE);
    r.push(t - retenue * BASE);
  }
  if (retenue) r.push(retenue);
  return r;
}

/** Le plancher de a / 2^n. */
function gDroite(a: Grand, n: number): Grand {
  const membres = Math.floor(n / 24);
  if (membres >= a.length) return [];
  const b = n - membres * 24;
  const p = 2 ** b;
  const q = 2 ** (24 - b);
  const r: Grand = [];
  for (let i = membres; i < a.length; i++) {
    const haut = i + 1 < a.length ? a[i + 1]! : 0;
    const bas_ = Math.floor(a[i]! / p);
    r.push(bas_ + (haut - Math.floor(haut / p) * p) * q);
  }
  return gNormaliser(r);
}

function gMultiplier(a: Grand, b: Grand): Grand {
  if (a.length === 0 || b.length === 0) return [];
  const r: Grand = new Array(a.length + b.length).fill(0);
  for (let i = 0; i < a.length; i++) {
    const ai = a[i]!;
    if (ai === 0) continue;
    let retenue = 0;
    for (let j = 0; j < b.length; j++) {
      const t = r[i + j]! + ai * b[j]! + retenue;
      retenue = Math.floor(t / BASE);
      r[i + j] = t - retenue * BASE;
    }
    r[i + b.length] = retenue;
  }
  return gNormaliser(r);
}

/** a · k, pour 0 ≤ k < 2^24. */
function gFoisPetit(a: Grand, k: number): Grand {
  if (k === 0) return [];
  const r: Grand = [];
  let retenue = 0;
  for (let i = 0; i < a.length; i++) {
    const t = a[i]! * k + retenue;
    retenue = Math.floor(t / BASE);
    r.push(t - retenue * BASE);
  }
  if (retenue) r.push(retenue);
  return r;
}

/** Le plancher de a / k, pour 0 < k < 2^24. */
function gDiviserPetit(a: Grand, k: number): Grand {
  const r: Grand = new Array(a.length).fill(0);
  let reste = 0;
  for (let i = a.length - 1; i >= 0; i--) {
    const t = reste * BASE + a[i]!;
    const q = Math.floor(t / k);
    r[i] = q;
    reste = t - q * k;
  }
  return gNormaliser(r);
}

/** Le plancher de a / b, b > 0 (Knuth, algorithme D). */
function gDiviser(a: Grand, b: Grand): Grand {
  if (gComparer(a, b) < 0) return [];
  if (b.length === 1) return gDiviserPetit(a, b[0]!);
  const s = 24 - (gLongueur(b) - (b.length - 1) * 24);
  const v = gGauche(b, s);
  const u = gGauche(a, s);
  const n = v.length;
  if (u.length === a.length) u.push(0);
  while (u.length < a.length + 1) u.push(0);
  const m = u.length - n - 1;
  const q: Grand = new Array(m + 1).fill(0);
  const vh = v[n - 1]!;
  const vn = v[n - 2]!;
  for (let j = m; j >= 0; j--) {
    const num = u[j + n]! * BASE + u[j + n - 1]!;
    let qc = Math.floor(num / vh);
    let rc = num - qc * vh;
    while (qc >= BASE || qc * vn > rc * BASE + u[j + n - 2]!) {
      qc--;
      rc += vh;
      if (rc >= BASE) break;
    }
    let emprunt = 0;
    let retenue = 0;
    for (let i = 0; i < n; i++) {
      const p = qc * v[i]! + retenue;
      retenue = Math.floor(p / BASE);
      let t = u[i + j]! - (p - retenue * BASE) - emprunt;
      emprunt = t < 0 ? 1 : 0;
      if (emprunt) t += BASE;
      u[i + j] = t;
    }
    let t = u[j + n]! - retenue - emprunt;
    if (t < 0) {
      // qc était trop grand d'une unité : on rajoute v.
      u[j + n] = t + BASE;
      qc--;
      let r = 0;
      for (let i = 0; i < n; i++) {
        let w = u[i + j]! + v[i]! + r;
        r = w >= BASE ? 1 : 0;
        if (r) w -= BASE;
        u[i + j] = w;
      }
      u[j + n] = (u[j + n]! + r) % BASE;
    } else u[j + n] = t;
    q[j] = qc;
  }
  return gNormaliser(q);
}

/** Le plancher de √a. */
function gRacine(a: Grand): Grand {
  const L = gLongueur(a);
  if (L === 0) return [];
  // Un premier nombre au-dessus de √a, à 26 bits près, puis Newton (qui décroît vers le plancher).
  const d = L > 52 ? 2 * Math.floor((L - 52) / 2) : 0;
  const haut = gNombre(gDroite(a, d));
  let x = gGauche(gDepuis(Math.floor(Math.sqrt(haut)) + 2), d / 2);
  for (;;) {
    const y = gDroite(gAjouter(x, gDiviser(a, x)), 1);
    if (gComparer(y, x) >= 0) return x;
    x = y;
  }
}

/** Vrai si le bit i de a vaut 1. */
function gBit(a: Grand, i: number): boolean {
  const m = Math.floor(i / 24);
  if (m >= a.length) return false;
  return Math.floor(a[m]! / 2 ** (i - m * 24)) % 2 === 1;
}

/** Vrai si l'un des bits 0 … i − 1 de a vaut 1. */
function gBitsSous(a: Grand, i: number): boolean {
  const m = Math.floor(i / 24);
  for (let k = 0; k < m && k < a.length; k++) if (a[k] !== 0) return true;
  if (m >= a.length) return false;
  const b = i - m * 24;
  return a[m]! % 2 ** b !== 0;
}

function gHexa(h: string): Grand {
  const r: Grand = [];
  for (let fin = h.length; fin > 0; fin -= 6) r.push(parseInt(h.slice(Math.max(0, fin - 6), fin), 16));
  return gNormaliser(r);
}

const PI_GRAND = gHexa(PI_BITS);
const LN2_GRAND = gHexa(LN2_BITS);
const unGrand = (S: number) => gGauche([1], S);
/** π à l'échelle S (une unité près, par défaut). */
const piG = (S: number) => gDroite(PI_GRAND, BITS_CONSTANTES - S);
const ln2G = (S: number) => gDroite(LN2_GRAND, BITS_CONSTANTES - S);
/** a·b à l'échelle S (tronqué). */
const gMul = (a: Grand, b: Grand, S: number) => gDroite(gMultiplier(a, b), S);
/** a/b à l'échelle S (tronqué). */
const gDiv = (a: Grand, b: Grand, S: number) => gDiviser(gGauche(a, S), b);

/** N · 2^−S (N ≥ 0) arrondi au plus près, à égalité vers le pair. */
function gArrondi(N: Grand, S: number): number {
  const L = gLongueur(N);
  if (L === 0) return 0;
  const e2 = L - 1 - S;
  if (e2 > 1023) return Infinity;
  let u = Math.max(e2 - 52, -1074);
  const decalage = S + u;
  let q: number;
  if (decalage <= 0) q = gNombre(gGauche(N, -decalage));
  else {
    q = gNombre(gDroite(N, decalage));
    if (gBit(N, decalage - 1) && (gBitsSous(N, decalage - 1) || q % 2 === 1)) q++;
  }
  if (q === 9007199254740992) {
    q = 4503599627370496;
    u++;
    if (u + 52 > 1023) return Infinity;
  }
  return q * deuxPuissance(u);
}

/** |x| = m · 2^e : m entier (au plus 53 bits). */
function decomposer(x: number): [m: number, e: number] {
  const ex = exposant(x);
  const e = Math.max(ex - 52, -1074);
  return [fois2(Math.abs(x), -e), e];
}

/** m · 2^(e + S), tronqué (exact quand e + S ≥ 0). */
function aEchelle(m: number, e: number, S: number): Grand {
  const d = e + S;
  return d >= 0 ? gGauche(gDepuis(m), d) : gDroite(gDepuis(m), -d);
}

/** Un résultat du chemin lent : |valeur| ∈ [N − E, N + E] · 2^−S. */
interface Calcul {
  N: Grand;
  S: number;
  E: Grand;
  negatif: boolean;
}

/** Le nombre qu'arrondit tout l'intervalle, ou NaN s'il en arrondit deux. */
function arrondiSur(c: Calcul): number {
  if (gComparer(c.N, c.E) <= 0) return NaN;
  const b = gArrondi(gSoustraire(c.N, c.E), c.S);
  const h = gArrondi(gAjouter(c.N, c.E), c.S);
  if (b !== h) return NaN;
  return c.negatif ? -b : b;
}

/** sin r et cos r (r ≥ 0, r ≤ 1) à l'échelle S ; leur erreur, sans celle de r, est au plus \`E\` unités. */
function gSinCos(R: Grand, S: number): { s: Grand; c: Grand; E: number } {
  const R2 = gMul(R, R, S);
  let terme = R;
  let s = R;
  let n = 0;
  for (let k = 1; terme.length > 0; k++) {
    terme = gDiviserPetit(gMul(terme, R2, S), 2 * k * (2 * k + 1));
    s = k % 2 === 1 ? gSoustraire(s, terme) : gAjouter(s, terme);
    n++;
  }
  terme = unGrand(S);
  let c = unGrand(S);
  let n2 = 0;
  for (let k = 1; terme.length > 0; k++) {
    terme = gDiviserPetit(gMul(terme, R2, S), (2 * k - 1) * (2 * k));
    c = k % 2 === 1 ? gSoustraire(c, terme) : gAjouter(c, terme);
    n2++;
  }
  return { s, c, E: 3 * Math.max(n, n2) + 6 };
}

/** atan t (0 ≤ t ≤ 1) à l'échelle S ; \`Et\` : l'erreur de t, en unités. */
function gAtanReduit(T: Grand, S: number, Et: number): { v: Grand; E: number } {
  // Trois fois t ← t / (1 + √(1 + t²)) : atan t = 8 atan t', t' ≤ tan(π/32).
  let E = Et;
  const UN = unGrand(S);
  for (let i = 0; i < 3; i++) {
    const r = gRacine(gGauche(gAjouter(UN, gMul(T, T, S)), S));
    T = gDiv(T, gAjouter(UN, r), S);
    E = E / 2 + 3;
  }
  const T2 = gMul(T, T, S);
  let terme = T;
  let somme = T;
  let n = 0;
  for (let k = 1; terme.length > 0; k++) {
    terme = gMul(terme, T2, S);
    const t = gDiviserPetit(terme, 2 * k + 1);
    somme = k % 2 === 1 ? gSoustraire(somme, t) : gAjouter(somme, t);
    n++;
  }
  return { v: gFoisPetit(somme, 8), E: 8 * (Math.ceil(E) + 2 * n + 4) };
}

/** a ± b, où a et b portent un signe (vrai : négatif). */
function gSigne(a: Grand, na: boolean, b: Grand, nb: boolean): [Grand, boolean] {
  if (na === nb) return [gAjouter(a, b), na];
  const [d, inverse] = gEcart(a, b);
  return [d, inverse ? nb : na];
}

type FonctionExacte = 'sin' | 'cos' | 'tan' | 'asin' | 'acos' | 'atan' | 'exp' | 'log' | 'atan2' | 'pow';

/** Le chemin lent, à une précision donnée (P bits, plus une garde), pour un argument fini et non trivial. */
function calculer(f: FonctionExacte, x: number, y: number, P: number): Calcul {
  switch (f) {
    case 'exp': {
      const S = P + 64;
      const T = S + 24;
      const [m, e] = decomposer(x);
      let X = aEchelle(m, e, T);
      if (x < 0) X = gAjouter(X, [1]); // le plancher de x à l'échelle T, en valeur absolue
      return gExp(X, x < 0, T, S);
    }
    case 'log': {
      const S = P + 128;
      const r = gLog(x, S);
      return { N: r.v, S, E: gDepuis(r.E), negatif: r.negatif };
    }
    case 'pow': {
      // x^y = exp(y · log x), x > 0 : log x sur assez de bits pour que y · log x soit sûr à 2 unités près (échelle T).
      const S = P + 64;
      const T = S + 24;
      const [my, ey] = decomposer(y);
      const ly = gLongueur(gDepuis(my));
      const SL = Math.max(T + ey + ly + 16, 96);
      const L = gLog(x, SL); // son erreur L.E reste sous 2^16 unités
      const d = SL - ey - T; // ≥ ly + 16 : l'erreur de my · L devient au plus 1 + L.E / 2^16 unités
      const Z = gDroite(gMultiplier(gDepuis(my), L.v), d);
      return gExp(Z, L.negatif !== y < 0, T, S);
    }
    case 'sin':
    case 'cos':
    case 'tan': {
      const [m, e] = decomposer(x);
      const ex = exposant(x);
      const S = P + 128 + Math.max(0, -ex);
      const W = S + Math.max(0, ex + 2) + 24;
      const P2 = gDroite(piG(W), 1);
      const XW = aEchelle(m, e, W);
      const q = gDiviser(gAjouter(gGauche(XW, 1), P2), gGauche(P2, 1));
      const [Rw, rNegatif] = gEcart(XW, gMultiplier(q, P2));
      const R = gDroite(Rw, W - S);
      const { s, c, E: Es } = gSinCos(R, S);
      const E = Es + 2;
      const quadrant = (q[0] ?? 0) % 4;
      // sin et cos de r (signés), puis du quadrant.
      const sinus: [Grand, boolean] = [[s, rNegatif], [c, false], [s, !rNegatif], [c, true]][quadrant] as [Grand, boolean];
      const cosinus: [Grand, boolean] = [[c, false], [s, !rNegatif], [c, true], [s, rNegatif]][quadrant] as [Grand, boolean];
      if (f === 'sin') return { N: sinus[0], S, E: gDepuis(E), negatif: sinus[1] !== x < 0 };
      if (f === 'cos') return { N: cosinus[0], S, E: gDepuis(E), negatif: cosinus[1] };
      const t = gDiv(sinus[0], cosinus[0], S);
      if (gComparer(cosinus[0], gDepuis(E)) <= 0) return { N: [1], S, E: [2], negatif: false }; // trop près d'un pôle
      const Et = gAjouter(gDiviser(gAjouter(gGauche(gDepuis(E), S), gFoisPetit(t, E)), gSoustraire(cosinus[0], gDepuis(E))), [2]);
      return { N: t, S, E: Et, negatif: (sinus[1] !== cosinus[1]) !== x < 0 };
    }
    case 'atan': {
      const [m, e] = decomposer(x);
      const ex = exposant(x);
      if (ex < 0) {
        const S = P + 64 + Math.max(0, -ex);
        const r = gAtanReduit(aEchelle(m, e, S), S, 0);
        return { N: r.v, S, E: gDepuis(r.E), negatif: x < 0 };
      }
      const S = P + 64;
      const r = gAtanReduit(gDiviser(unGrand(2 * S), aEchelle(m, e, S)), S, 1);
      return { N: gSoustraire(gDroite(piG(S), 1), r.v), S, E: gDepuis(r.E + 2), negatif: x < 0 };
    }
    case 'asin':
    case 'acos': {
      const [m, e] = decomposer(x);
      const ex = exposant(x);
      const S = P + 64 + Math.max(0, -ex);
      const Ax = aEchelle(m, e, S);
      const A2 = gMultiplier(Ax, Ax);
      const C = gRacine(gSoustraire(unGrand(2 * S), A2));
      const demiPi = gDroite(piG(S), 1);
      const pres = gComparer(gGauche(A2, 1), unGrand(2 * S)) <= 0; // |x| ≤ 1/√2
      const r = pres ? gAtanReduit(gDiv(Ax, C, S), S, 3) : gAtanReduit(gDiv(C, Ax, S), S, 3);
      if (f === 'asin') {
        return pres ? { N: r.v, S, E: gDepuis(r.E), negatif: x < 0 } : { N: gSoustraire(demiPi, r.v), S, E: gDepuis(r.E + 2), negatif: x < 0 };
      }
      const acosAbs = pres ? gSoustraire(demiPi, r.v) : r.v;
      return x < 0 ? { N: gSoustraire(piG(S), acosAbs), S, E: gDepuis(r.E + 6), negatif: false } : { N: acosAbs, S, E: gDepuis(r.E + 2), negatif: false };
    }
    case 'atan2': {
      // atan2(x, y) : x est l'ordonnée, y l'abscisse (comme Math.atan2(x, y)).
      const [my, ey] = decomposer(x);
      const [mx, ex] = decomposer(y);
      const petit = Math.abs(x) <= Math.abs(y);
      const [nm, ne, dm, de] = petit ? [my, ey, mx, ex] : [mx, ex, my, ey];
      const logRapport = gLongueur(gDepuis(nm)) + ne - (gLongueur(gDepuis(dm)) + de);
      const S = P + 64 + (y > 0 ? Math.max(0, -logRapport) : 0);
      const d = ne - de + S;
      const T = d >= 0 ? gDiviser(gGauche(gDepuis(nm), d), gDepuis(dm)) : gDiviser(gDepuis(nm), gGauche(gDepuis(dm), -d));
      const r = gAtanReduit(T, S, 1);
      const a = petit ? r.v : gSoustraire(gDroite(piG(S), 1), r.v);
      const v = y > 0 ? a : gSoustraire(piG(S), a);
      return { N: v, S, E: gDepuis(r.E + 6), negatif: x < 0 };
    }
  }
}

/** log x (x > 0 fini) à l'échelle S : |log x − (±v)| ≤ E unités. */
function gLog(x: number, S: number): { v: Grand; negatif: boolean; E: number } {
  const [m, e] = decomposer(x);
  const L = gLongueur(gDepuis(m));
  let E2 = e + L - 1;
  let U = aEchelle(m, -(L - 1), S);
  if (gComparer(gMultiplier(U, U), unGrand(2 * S + 1)) > 0) {
    U = gDroite(U, 1);
    E2 += 1;
  }
  const UN = unGrand(S);
  const [D, tNegatif] = gEcart(U, UN);
  const T = gDiv(D, gAjouter(U, UN), S);
  const T2 = gMul(T, T, S);
  let terme = T;
  let somme = T;
  let n = 0;
  for (let k = 1; terme.length > 0; k++) {
    terme = gMul(terme, T2, S);
    somme = gAjouter(somme, gDiviserPetit(terme, 2 * k + 1));
    n++;
  }
  const [v, negatif] = gSigne(gFoisPetit(somme, 2), tNegatif, gFoisPetit(ln2G(S), Math.abs(E2)), E2 < 0);
  // t à une unité près : log u à 2,1 unités ; la série : 2 unités par terme (doublées) ; ln 2 : une unité par 2.
  return { v, negatif, E: 4 * n + 3 * Math.abs(E2) + 12 };
}

/**
 * exp z, pour z = ±Z/2^T connu à 2 unités près (T ≥ S + 24, |z| < 2000) : r = z − k·ln 2 à l'échelle S (à 2 unités
 * près), puis la série de Taylor ; le résultat vaut N · 2^(k − S).
 */
function gExp(Z: Grand, zNegatif: boolean, T: number, S: number): Calcul {
  const L = gLongueur(Z);
  const d = Math.max(0, L - 53);
  const zd = fois2(gNombre(gDroite(Z, d)), d - T);
  const k = Math.floor((zNegatif ? -zd : zd) / 0.6931471805599453 + 0.5);
  let [R, rNegatif] = gSigne(Z, zNegatif, gFoisPetit(ln2G(T), Math.abs(k)), k > 0);
  R = gDroite(R, T - S);
  let terme = unGrand(S);
  let somme = unGrand(S);
  let n = 0;
  for (let i = 1; terme.length > 0; i++) {
    terme = gDiviserPetit(gMul(terme, R, S), i);
    somme = rNegatif && i % 2 === 1 ? gSoustraire(somme, terme) : gAjouter(somme, terme);
    n++;
  }
  // exp(r ± 2 unités) : au plus 3 unités ; la série : au plus 2 unités par terme.
  return { N: somme, S: S - k, E: gDepuis(2 * n + 8), negatif: false };
}

/** La boucle de Ziv : 160 bits, puis deux fois plus tant que l'arrondi n'est pas sûr. */
function ziv(f: FonctionExacte, x: number, y: number): number {
  if (forcerPrecis) return NaN;
  let c = calculer(f, x, y, 160);
  for (let P = 160; ; P *= 2) {
    if (P > 160) c = calculer(f, x, y, P);
    const r = arrondiSur(c);
    if (!Number.isNaN(r) || P >= 2560) return Number.isNaN(r) ? (c.negatif ? -gArrondi(c.N, c.S) : gArrondi(c.N, c.S)) : r;
  }
}

// ─── atan2 quand le rapport est minuscule ───────────────────────────────

/**
 * L'arrondi au plus près de num/den (num, den > 0 ; le quotient vaut moins de 2^-60) quand la fonction rend une
 * valeur un peu plus petite que lui (atan q = q − q³/3 + …, l'écart relatif est sous 2^-120) : c'est l'arrondi de q,
 * sauf si q tombe exactement sur un milieu (seulement parmi les sous-normaux), où il va vers zéro.
 * Dans les nombres normaux, q n'est jamais un milieu et s'en écarte d'au moins 2^-107 en relatif : l'écart de la
 * fonction ne change pas l'arrondi.
 */
function quotientMinuscule(num: number, den: number): number {
  const en = exposant(num);
  const ed = exposant(den);
  const nn = fois2(num, -en); // dans [1, 2)
  const dd = fois2(den, -ed);
  const qh = nn / dd;
  const ph = qh * dd;
  const reste = (nn - ph) - resteProduit(qh, dd, ph); // exact
  const E = en - ed;
  const eq = E + exposant(qh);
  if (eq >= -1022) return fois2(qh, E);
  if (eq < -1076) return 0;
  // Sous-normal : la grille vaut 2^-1074, soit 2^(−1074−E) à l'échelle de qh.
  const a = qh * deuxPuissance(1074 + E);
  const fl = Math.floor(a);
  const f = a - fl;
  let n = fl;
  if (f > 0.5 || (f === 0.5 && reste > 0)) n = fl + 1;
  return n * 5e-324;
}

// ─── sin, cos, tan ──────────────────────────────────────────────────────

/** Le sinus et le cosinus de |x| du chemin rapide de CORE-MATH (sin.c et cos.c), sans leur signe. */
let rSinH = 0;
let rSinL = 0;
let rCosH = 0;
let rCosL = 0;
let rImpair = 0;
function sinCosRapides(ax: number): void {
  const k = arrondiPair(INVPI * ax);
  // rh = fma(k, PIH, ax), exact (CORE-MATH) : ax + k·PIH est représentable, ax + RN(k·PIH) est exacte (Sterbenz).
  const ph = k * PIH;
  const rh = (ax + ph) + resteProduit(k, PIH, ph);
  const rl = k * PIL;
  const r = rh + rl;
  const r2 = r * r;
  rImpair = Math.floor(k / 16384) % 2;
  const i1 = 4 * (Math.floor(k / 128) % 128);
  const i2 = 4 * (k % 128);
  const s1h = produitDD(U1[i1]!, U1[i1 + 1]!, U2[i2 + 2]!, U2[i2 + 3]!);
  const s1l = bas;
  const s2h = produitDD(U2[i2]!, U2[i2 + 1]!, U1[i1 + 2]!, U1[i1 + 3]!);
  const s2l = bas;
  const Sh = sommeDD(s1h, s1l, s2h, s2l);
  const Sl = bas;
  const c1h = produitDD(U1[i1 + 2]!, U1[i1 + 3]!, U2[i2 + 2]!, U2[i2 + 3]!);
  const c1l = bas;
  const c2h = produitDD(U2[i2]!, U2[i2 + 1]!, U1[i1]!, U1[i1 + 1]!);
  const c2l = bas;
  const Ch2 = sommeDD(c1h, c1l, -c2h, -c2l);
  const Cl2 = bas;
  const Ch = U1[i1 + 2]! * U2[i2 + 2]! - U1[i1]! * U2[i2]!;
  const Sh2 = U1[i1]! * U2[i2 + 2]! + U1[i1 + 2]! * U2[i2]!;
  const sh = r * (1.0 - SIN_C3 * r2);
  const ch = r2 * (-0.5 + COS_C4 * r2);
  rSinH = Sh;
  rSinL = Sl + Sh * ch + Ch * sh;
  rCosH = Ch2;
  rCosL = Cl2 + Ch2 * ch - Sh2 * sh;
}

/**
 * Le chemin précis du sinus et du cosinus de |x| (|x| < 2^31), en double-double : la même réduction que le chemin
 * rapide, avec une troisième part de π/2^14 ; sin r et cos r par leurs séries (|r| < 2^-13.3) ; les tables U1 et U2.
 * Rend les deux, et pour chacun la somme des valeurs absolues de ses deux termes (rMag), qui borne son erreur.
 */
let pSinH = 0;
let pSinL = 0;
let pCosH = 0;
let pCosL = 0;
let pSinMag = 0;
let pCosMag = 0;
function sinCosPrecis(ax: number): void {
  const k = arrondiPair(INVPI * ax);
  const ph = k * PIH;
  const rh = (ax + ph) + resteProduit(k, PIH, ph);
  const qh = k * PIL;
  const ql = resteProduit(k, PIL, qh);
  const r0 = sommeExacte(rh, qh);
  const r0l = bas + (ql + k * PIL2);
  const r = sommeRapide(r0, r0l);
  const rl = bas;
  const r2h = r * r;
  const r2l = resteProduit(r, r, r2h) + 2 * r * rl;
  // sin r = r (1 + r² (−1/6 + r² (1/120 − r²/5040)))
  let v = r2h * (0.008333333333333333 - r2h * 0.0001984126984126984);
  let th = sommeRapide(-0.16666666666666666, v);
  let tl = bas - 9.25185853854297e-18; // −1/6 = −0x1.5555555555555p-3 − 0x1.5555555555555p-57
  let uh = produitDD(r2h, r2l, th, tl);
  let ul = bas;
  const wh = produitDD(r, rl, uh, ul);
  const wl = bas;
  const Sh = sommeDD(r, rl, wh, wl);
  const Sl = bas;
  // cos r = 1 + r² (−1/2 + r² (1/24 − r²/720))
  v = r2h * (0.041666666666666664 - r2h * 0.001388888888888889);
  th = sommeRapide(-0.5, v);
  tl = bas;
  uh = produitDD(r2h, r2l, th, tl);
  ul = bas;
  const Ch = sommeDD(1, 0, uh, ul);
  const Cl = bas;
  // sin et cos de t1 + t2.
  const i1 = 4 * (Math.floor(k / 128) % 128);
  const i2 = 4 * (k % 128);
  const a = produitDD(U1[i1]!, U1[i1 + 1]!, U2[i2 + 2]!, U2[i2 + 3]!);
  const al = bas;
  const b = produitDD(U1[i1 + 2]!, U1[i1 + 3]!, U2[i2]!, U2[i2 + 1]!);
  const bl = bas;
  const STh = sommeExacte(a, b);
  const STl = bas + (al + bl);
  const c = produitDD(U1[i1 + 2]!, U1[i1 + 3]!, U2[i2 + 2]!, U2[i2 + 3]!);
  const cl = bas;
  const d = produitDD(U1[i1]!, U1[i1 + 1]!, U2[i2]!, U2[i2 + 1]!);
  const dl = bas;
  const CTh = sommeExacte(c, -d);
  const CTl = bas + (cl - dl);
  // sin x = ST·cos r + CT·sin r ; cos x = CT·cos r − ST·sin r.
  const p1 = produitDD(STh, STl, Ch, Cl);
  const p1l = bas;
  const p2 = produitDD(CTh, CTl, Sh, Sl);
  const p2l = bas;
  pSinH = sommeExacte(p1, p2);
  pSinL = bas + (p1l + p2l);
  pSinMag = Math.abs(p1) + Math.abs(p2);
  const q1 = produitDD(CTh, CTl, Ch, Cl);
  const q1l = bas;
  const q2 = produitDD(STh, STl, Sh, Sl);
  const q2l = bas;
  pCosH = sommeExacte(q1, -q2);
  pCosL = bas + (q1l - q2l);
  pCosMag = Math.abs(q1) + Math.abs(q2);
  const h = sommeRapide(pSinH, pSinL);
  pSinL = bas;
  pSinH = h;
  const g = sommeRapide(pCosH, pCosL);
  pCosL = bas;
  pCosH = g;
  if (Math.floor(k / 16384) % 2 === 1) {
    pSinH = -pSinH;
    pSinL = -pSinL;
    pCosH = -pCosH;
    pCosL = -pCosL;
  }
}

/** L'erreur absolue du chemin précis du sinus et du cosinus, pour des termes de somme \`mag\` (r à 2^-118 près). */
const epsPrecisSinCos = (mag: number) => EPS_PRECIS * mag + 2.4e-35; // 2^-115

/** L'arrondi de h + l à eps près, ou NaN s'il n'est pas sûr. */
function arrondiTeste(h: number, l: number, eps: number): number {
  const lb = h + (l - eps);
  const ub = h + (l + eps);
  return lb === ub ? lb : NaN;
}

// Pour les essais (cheminPrecis) : sauter les chemins rapide et lent, et garder ce que teste le chemin précis.
let forcerPrecis = false;
let echelleRetenue = 0;
let precisRetenu: [number, number, number] = [NaN, NaN, NaN];
/** Le test d'arrondi d'un chemin rapide. */
function testeRapide(h: number, l: number, eps: number): number {
  return forcerPrecis ? NaN : arrondiTeste(h, l, eps);
}
/** Le test d'arrondi d'un chemin précis. */
function testePrecis(h: number, l: number, eps: number): number {
  if (forcerPrecis) precisRetenu = [h, l, eps];
  return arrondiTeste(h, l, eps);
}

const SIN_PETIT = ['-0x1.5555555555555p-3', '-0x1.55554b00de7e8p-57', '0x1.111111110848p-7'].map(hexa);
/** sin pour |x| < 2^-16, chemin précis de sin.c (sin_small_accurate), erreur relative sous 2^-100. */
function sinPetitPrecis(x: number): number {
  const c0 = SIN_PETIT[0]!;
  const c1 = SIN_PETIT[1]!;
  const c2 = SIN_PETIT[2]!;
  const x2h = x * x;
  const x2l = resteProduit(x, x, x2h);
  let h = c2 * x2h;
  h += c1;
  h = sommeRapide(c0, h);
  let l = bas;
  h = produitDD(h, l, x2h, x2l);
  l = bas;
  h = produitDD(h, l, x, 0);
  l = bas;
  h = sommeRapide(x, h);
  l += bas;
  return testePrecis(h, l, Math.abs(x) * EPS_PRECIS);
}

const SIN_PA = ['-0x1.5555555555555p-3', '0x1.1111111111111p-7', '-0x1.a01a01a01a01ap-13', '0x1.71de3a556c734p-19'].map(hexa);
const TAN_PA = ['0x1.5555555555555p-2', '0x1.1111111111111p-3', '0x1.ba1ba1ba1ba1cp-5', '0x1.664f4882c10fap-6', '0x1.226e355e6c23dp-7'].map(hexa);
const EPS_PETIT_ARG = deuxPuissance(-49);
/** Le seuil des petits arguments du sinus et de la tangente : 2^-5. */
const PETIT_ARG = 0.03125;

/**
 * Les petits arguments du sinus et de la tangente (2^-27 ≤ |x| < 2^-5), par le même test que le petit cas de atan.c :
 * la fonction vaut x + f, avec f = x³·P(x²), P le développement de Taylor (sin : jusqu'à x^9, le terme suivant vaut
 * moins de 2^-62 de f ; tan : jusqu'à x^11, moins de 2^-56). Les arrondis de f (x², x³, P et le produit) et ses
 * coefficients font au plus 4,6·2^-53 de |f| ; la borne 2^-49·|f| couvre aussi l'arrondi de f ± borne. Ce chemin
 * n'est pas dans CORE-MATH, dont le test, en erreur absolue (2^-62,9), échoue souvent quand le résultat est petit.
 */
function petitArgument(x: number, P: number[]): number {
  const x2 = x * x;
  let p = P[P.length - 1]!;
  for (let i = P.length - 2; i >= 0; i--) p = P[i]! + x2 * p;
  const f = (x * x2) * p;
  const e = Math.abs(f) * EPS_PETIT_ARG;
  const ub = (f + e) + x;
  const lb = (f - e) + x;
  return ub === lb && !forcerPrecis ? ub : NaN;
}

function sinus(x: number): number {
  const ax = Math.abs(x);
  if (!(ax < Infinity)) return NaN;
  if (ax < 1.4901161193847656e-8) return x; // |x| < 2^-26 : sin x s'arrondit en x
  if (ax < PETIT_ARG) {
    let r = petitArgument(x, SIN_PA);
    if (!Number.isNaN(r)) return r;
    if (ax < 1.52587890625e-5) r = sinPetitPrecis(x);
    else {
      sinCosPrecis(ax);
      r = testePrecis(pSinH, pSinL, epsPrecisSinCos(pSinMag));
      if (!Number.isNaN(r) && x < 0) r = -r;
    }
    if (!Number.isNaN(r)) return r;
  } else if (ax < 2147483648) {
    sinCosRapides(ax);
    const negatif = (x < 0) !== (rImpair === 1);
    let r = testeRapide(rSinH, rSinL, EPS_SIN);
    if (!Number.isNaN(r)) return negatif ? -r : r;
    if (ax < 1.52587890625e-5) {
      r = sinPetitPrecis(x);
      if (!Number.isNaN(r)) return r;
    } else {
      sinCosPrecis(ax);
      r = testePrecis(pSinH, pSinL, epsPrecisSinCos(pSinMag));
      if (!Number.isNaN(r)) return x < 0 ? -r : r;
    }
  }
  return ziv('sin', x, 0);
}

function cosinus(x: number): number {
  const ax = Math.abs(x);
  if (!(ax < Infinity)) return NaN;
  if (ax < 7.450580596923828e-9) return 1; // |x| < 2^-27 : cos x s'arrondit en 1
  if (ax < 2147483648) {
    sinCosRapides(ax);
    let r = testeRapide(rCosH, rCosL, EPS_SIN);
    if (!Number.isNaN(r)) return rImpair === 1 ? -r : r;
    sinCosPrecis(ax);
    r = testePrecis(pCosH, pCosL, epsPrecisSinCos(pCosMag));
    if (!Number.isNaN(r)) return r;
  }
  return ziv('cos', x, 0);
}

function tangente(x: number): number {
  const ax = Math.abs(x);
  if (!(ax < Infinity)) return NaN;
  if (ax < 7.450580596923828e-9) return x; // |x| < 2^-27 : tan x s'arrondit en x
  if (ax < PETIT_ARG) {
    const r = petitArgument(x, TAN_PA);
    if (!Number.isNaN(r)) return r;
  }
  if (ax < 2147483648) {
    if (ax >= PETIT_ARG) {
      // Le chemin rapide : les sinus et cosinus de CORE-MATH (erreur absolue EPS_SIN chacun), et leur quotient.
      sinCosRapides(ax);
      const nh = sommeExacte(rSinH, rSinL);
      const nl = bas;
      const dh = sommeExacte(rCosH, rCosL);
      const dl = bas;
      const t = quotientDD(nh, nl, dh, dl);
      const tl = bas;
      const eps = ((EPS_SIN + Math.abs(t) * EPS_SIN) / Math.abs(dh)) * 1.0000001 + Math.abs(t) * 7.888609052210118e-31; // 2^-100
      const r = testeRapide(t, tl, eps);
      if (!Number.isNaN(r)) return x < 0 ? -r : r;
    }
    // Le chemin précis.
    sinCosPrecis(ax);
    const t = quotientDD(pSinH, pSinL, pCosH, pCosL);
    const tl = bas;
    const es = epsPrecisSinCos(pSinMag);
    const ec = epsPrecisSinCos(pCosMag);
    const eps = ((es + Math.abs(t) * ec) / Math.abs(pCosH)) * 1.0000001 + Math.abs(t) * 7.888609052210118e-31;
    const r = testePrecis(t, tl, eps);
    if (!Number.isNaN(r)) return x < 0 ? -r : r;
  }
  return ziv('tan', x, 0);
}

// ─── exp ────────────────────────────────────────────────────────────────

function exponentielle(x: number): number {
  const ax = Math.abs(x);
  if (ax <= 5.551115123125783e-17) return 1.0 + x; // |x| ≤ 2^-54 (NaN compris : la comparaison est fausse)
  if (Number.isNaN(x)) return NaN;
  if (ax >= EXP_MAX) {
    if (ax === Infinity) return x < 0 ? 0 : Infinity;
    if (x > 0) return Infinity;
    if (ax >= EXP_MIN) return 0;
  }
  const t = arrondiPair(x * EXP_S);
  const jt = t;
  const i0 = 2 * (((Math.floor(jt / 64) % 64) + 64) % 64);
  const i1 = 2 * (((jt % 64) + 64) % 64);
  const ie = Math.floor(jt / 4096);
  const th = produitDD(T0[i0 + 1]!, T0[i0]!, T1[i1 + 1]!, T1[i1]!);
  const tl = bas;
  const dx = (x - EXP_L2H * t) + EXP_L2L * t;
  const dx2 = dx * dx;
  const p = (1 + dx * 0.5) + dx2 * (EXP_C2 + dx * EXP_C3);
  let fh = th;
  const tx = th * dx;
  let fl = tl + tx * p;
  if (x < EXP_SOUS) {
    // Le résultat est sous-normal : on ajoute 2^(−ie−1022) pour que l'arrondi tombe à 2^-1074, puis on le retire.
    const c2 = deuxPuissance(-ie - 1022);
    fh = sommeRapide(c2, fh);
    fl += bas;
    const ub = fh + (fl + EXP_EPS);
    const lb = fh + (fl - EXP_EPS);
    if (ub !== lb) return ziv('exp', x, 0);
    return (lb - c2) * deuxPuissance(ie + 64) * 5.421010862427522e-20;
  }
  const ub = fh + (fl + EXP_EPS);
  const lb = fh + (fl - EXP_EPS);
  if (ub !== lb) return ziv('exp', x, 0);
  return ie > 1023 ? lb * deuxPuissance(ie - 1) * 2 : lb * deuxPuissance(ie);
}

// ─── log ────────────────────────────────────────────────────────────────

/** Le chemin rapide de log.c pour |log x| petit (1 − 1/512 ≤ x < 1 + 1/512). */
function logMinuscule(x: number): number {
  if (x === 1) return 0;
  const c = LOG_TINY;
  const r = x - 1;
  const r2 = r * r;
  const p6 = c[4]! + r * c[5]!;
  let p4 = c[2]! + r * c[3]!;
  let p2 = c[0]! + r * c[1]!;
  p4 = p4 + r2 * p6;
  p2 = p2 + r2 * p4;
  const h = sommeRapide(r, r2 * p2);
  const l = bas;
  const lb = h + (l - LOG_TINY_EPS * r);
  const ub = h + (l + LOG_TINY_EPS * r);
  if (lb === ub) return lb;
  return ziv('log', x, 0);
}

function logarithme(x: number): number {
  if (!(x > 0)) return x === 0 ? -Infinity : NaN;
  if (x === Infinity) return Infinity;
  if (x >= 0.998046875 && x < 1.001953125) return logMinuscule(x);
  let e = exposant(x);
  // x = m · 2^(e − 52), m entier de 53 bits
  const m = fois2(x, 52 - e);
  // Le chemin rapide de log.c (cr_log_fast).
  const c = m >= LOG_RACINE2 ? 1 : 0;
  e += c;
  const i = Math.floor(m / (c ? 17592186044416 : 8796093022208)); // m >> 44 ou m >> 43
  const y = (m * 2.220446049250313e-16) * (c ? 0.5 : 1); // x normalisé dans [1, 2), puis divisé par 2
  const j = i - 362;
  const r = INVERSE[j]!;
  const l1 = LOG_INV[2 * j]!;
  const l2 = LOG_INV[2 * j + 1]!;
  // z = fma(r, y, −1), exact (CORE-MATH) : r·y − 1 est représentable ; RN(r·y) − 1 est exacte (Sterbenz).
  const ry = r * y;
  const z = (ry - 1.0) + resteProduit(r, y, ry);
  const P = LOG_P;
  const z2 = z * z;
  const p45 = P[5]! * z + P[4]!;
  const p23 = P[3]! * z + P[2]!;
  let ph = p45 * z2 + p23;
  ph = ph * z + P[1]!;
  ph *= z2;
  const ee = e;
  // e·log2_h + l1 est exact (CORE-MATH), sans fma.
  const h = sommeRapide(ee * LOG2_H + l1, z);
  let l = bas;
  l = ph + (l + l2);
  l = ee * LOG2_L + l;
  const gauche = h + (l - LOG_ERR);
  const droite = h + (l + LOG_ERR);
  if (gauche === droite) return gauche;
  return ziv('log', x, 0);
}

// ─── atan, atan2 ────────────────────────────────────────────────────────

/**
 * L'indice j de la table A (tan(π·j/256) le plus proche de |x|) pour ATAN_PETIT ≤ |x| ≤ ATAN_GRAND : l'approximation
 * quadratique par morceaux de atan.c, lue sur les bits de |x|.
 */
function indiceAtan(ax: number): number {
  vue.setFloat64(0, ax);
  const haut = vue.getUint32(0);
  const ic = 3 * ((haut >>> 19) - 2030);
  const ut = (haut >>> 3) & 0xffff;
  const ut2 = Math.floor((ut * ut) / 65536);
  return Math.floor((CA[ic]! * 65536 + ut * CA[ic + 1]! - ut2 * CA[ic + 2]!) / 33554432); // >> (16 + 9)
}

/**
 * Les morceaux du chemin rapide de atan.c, pour ATAN_PETIT ≤ |x| < ATAN_ENORME : atan x ∈ ah + al ± e (le petit cas
 * de atan.c a son propre test, dans arcTangente).
 */
let aH = 0;
let aL = 0;
let aE = 0;
function atanMorceaux(x: number): void {
  const ax = Math.abs(x);
  const signe = x < 0 ? -1 : 1;
  let h: number;
  if (ax > ATAN_GRAND) {
    aH = signe * PI2_H;
    aL = signe * PI2_L;
    h = -1 / x;
  } else {
    const i = indiceAtan(ax);
    const ta = signe * A[2 * i]!;
    const id = signe * i;
    aL = signe * A[2 * i + 1]! + ATAN_PI256_L * id;
    h = (x - ta) / (1 + x * ta);
    aH = ATAN_PI256_H * id;
  }
  const h2 = h * h;
  const h4 = h2 * h2;
  const ch = ATAN_CH;
  const f = (ch[0]! + h2 * ch[1]!) + h4 * (ch[2]! + h2 * ch[3]!);
  aL = h * f + aL;
  aE = h * ATAN_E;
}

/** Le chemin précis de atan (as_atan_refine2 de atan.c, sur un argument double-double q = qh + ql, 0 ≤ q ≤ 1). */
let dH = 0;
let dL = 0;
let dMag = 0;
function atanPrecis(qh: number, ql: number): void {
  // L'indice de la table : celui du chemin rapide (as_atan_refine2 le tire de l'approximation du chemin rapide).
  const i = qh < ATAN_PETIT ? 0 : indiceAtan(qh);
  let h: number;
  let hl: number;
  if (i === 0) {
    h = qh;
    hl = ql;
  } else {
    const ta = A[2 * i]!;
    const zta = qh * ta;
    const ztal = resteProduit(qh, ta, zta) + ql * ta;
    const zmta = sommeExacte(qh - ta, ql); // qh − ta est exacte (Sterbenz : ta est proche de qh)
    const zmtal = bas;
    const v = 1 + zta;
    const dv = 1 - v;
    const ev = (dv + zta) - ((dv + v) - 1) + ztal;
    const r = 1.0 / v;
    const rv = r * v;
    const rl = (((1.0 - rv) - resteProduit(r, v, rv)) - ev * r) * r;
    h = r * zmta;
    hl = resteProduit(r, zmta, h) + rl * zmta + r * zmtal;
  }
  const h2 = produitDDRenorme(h, hl, h, hl);
  const h2l = bas;
  const h4 = h2 * h2;
  const h3 = produitDDRenorme(h, hl, h2, h2l);
  const h3l = bas;
  const cl = ATAN_R_CL;
  let fl = h2 * ((cl[0]! + h2 * cl[1]!) + h4 * (cl[2]! + h2 * cl[3]!));
  // polydd de atan.c, degré 3 en h2.
  const c = ATAN_R_CH;
  let ch = c[2]![0] + fl;
  let cll = (c[2]![0] - ch) + fl + c[2]![1];
  for (let k = 1; k >= 0; k--) {
    ch = produitDDRenorme(h2, h2l, ch, cll);
    cll = bas;
    const th = ch + c[k]![0];
    const tl = (c[k]![0] - th) + ch;
    ch = th;
    cll += tl + c[k]![1];
  }
  const f = produitDDRenorme(h3, h3l, ch, cll);
  fl = bas;
  let ah: number;
  let al: number;
  let at: number;
  if (i === 0) {
    // L'argument est ici un double-double : sa partie basse hl s'ajoute à la troisième part (CORE-MATH, sur un
    // argument double, a hl = 0).
    ah = h;
    al = f;
    at = fl + hl;
  } else {
    const df = A[2 * i + 1]!;
    ah = ATAN_R_PI256[0] * i;
    al = ATAN_R_PI256[1] * i;
    at = ATAN_R_PI256[2] * i;
    al = sommeDDAtan(al, at, df, 0);
    at = bas;
    al = sommeDDAtan(al, at, h, hl);
    at = bas;
    al = sommeDDAtan(al, at, f, fl);
    at = bas;
  }
  const v0 = sommeRapide(ah, al);
  let v2 = bas;
  const v1 = sommeExacte(v2, at);
  v2 = bas;
  dH = v0;
  dL = v1 + v2;
  dMag = Math.abs(ah) + Math.abs(al) + Math.abs(h);
}

function arcTangente(x: number): number {
  const ax = Math.abs(x);
  if (Number.isNaN(x)) return NaN;
  if (ax < ATAN_PETIT) {
    if (ax < 7.450580596923828e-9) return x; // |x| < 2^-27 (et ±0)
    // Le petit cas de atan.c.
    const ch2 = ATAN_CH2;
    const x2 = x * x;
    const x3 = x * x2;
    const x4 = x2 * x2;
    const f = x3 * ((ch2[0]! + x2 * ch2[1]!) + x4 * (ch2[2]! + x2 * ch2[3]!));
    const ub = (f + f * ATAN_EPSP) + x;
    const lb = (f - f * ATAN_EPSM) + x;
    if (ub === lb && !forcerPrecis) return ub;
    atanPrecis(ax, 0);
    const r = testePrecis(dH, dL, EPS_PRECIS * dMag);
    if (!Number.isNaN(r)) return x < 0 ? -r : r;
    return ziv('atan', x, 0);
  }
  if (ax >= ATAN_ENORME) return x < 0 ? -(PI2_H + PI2_L) : PI2_H + PI2_L;
  atanMorceaux(x);
  const ub = (aL + aE) + aH;
  const lb = (aL - aE) + aH;
  if (ub === lb && !forcerPrecis) return ub;
  // Le chemin précis, sur q = |x| (ou 1/|x| au-delà de 1, et π/2 − atan q).
  if (ax <= 1) {
    atanPrecis(ax, 0);
    const r = testePrecis(dH, dL, EPS_PRECIS * dMag);
    if (!Number.isNaN(r)) return x < 0 ? -r : r;
  } else {
    const qh = 1 / ax;
    const p = qh * ax;
    const ql = ((1 - p) - resteProduit(qh, ax, p)) / ax;
    atanPrecis(qh, ql);
    const h = sommeRapide(PI2_H, -dH);
    const l = bas + (PI2_L - dL) + PI2_L2;
    const r = testePrecis(h, l, EPS_PRECIS * (dMag + PI2_H));
    if (!Number.isNaN(r)) return x < 0 ? -r : r;
  }
  return ziv('atan', x, 0);
}

/** atan2(y, x), comme Math.atan2. */
function arcTangente2(y: number, x: number): number {
  if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
  const negatif = y < 0 || Object.is(y, -0);
  const s = (v: number) => (negatif ? -v : v);
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  // Les cas particuliers (ECMAScript, Math.atan2).
  if (ay === 0) return x > 0 || Object.is(x, 0) ? y : s(PI_H);
  if (ax === 0) return s(PI2_H);
  if (ay === Infinity) return s(ax === Infinity ? (x > 0 ? PI_H / 4 : 2.356194490192345) : PI2_H);
  if (ax === Infinity) return x > 0 ? s(0) : s(PI_H);
  const echange = ay > ax;
  const num = echange ? ax : ay;
  const den = echange ? ay : ax;
  const ecart = exposant(num) - exposant(den);
  if (ecart <= -62) {
    // Le rapport q = num/den vaut moins de 2^-61.
    if (!echange && x > 0) return s(quotientMinuscule(num, den));
    const q = num / den; // à |q|·2^-53 près (ou 2^-1075 s'il est sous-normal : négligeable devant π/2)
    // π − q (x < 0, |y| petit), ou π/2 ∓ q (|x| petit) : le double-double et une petite borne.
    const [oh, ol] = echange ? [PI2_H, PI2_L] : [PI_H, PI_L];
    const signeQ = echange ? (x > 0 ? -1 : 1) : -1;
    const h = sommeRapide(oh, signeQ * q);
    const l = bas + ol;
    const r = arrondiTeste(h, l, Math.abs(q) * 2.220446049250313e-16 + 1e-31);
    if (!Number.isNaN(r)) return s(r);
    return ziv('atan2', y, x);
  }
  // Le rapport q ∈ [2^-62, 1], en double-double : qh = num/den, ql = reste/den (le reste est exact).
  const k = den > 1e150 ? 2.2250738585072014e-308 * 4503599627370496 : den < 1e-150 ? 4503599627370496 * 4503599627370496 : 1; // une échelle commune : 2^-970 ou 2^104
  const nn = num * k;
  const dd = den * k;
  const qh = nn / dd;
  const ph = qh * dd;
  const ql = ((nn - ph) - resteProduit(qh, dd, ph)) / dd;
  // Le chemin rapide : celui de atan.c sur qh, puis atan(qh + ql) = atan(qh) + ql/(1 + qh²) (à |ql|²·qh près).
  let ah: number;
  let al: number;
  let e: number;
  if (qh < ATAN_PETIT) {
    // atan q = q − q³/3 + q⁵/5 − … (|q| < 0,0067), en double, et sa borne.
    const q2 = qh * qh;
    const f = qh * q2 * ((ATAN_CH2[0]! + q2 * ATAN_CH2[1]!) + q2 * q2 * (ATAN_CH2[2]! + q2 * ATAN_CH2[3]!));
    ah = qh;
    al = f + ql;
    // ql/(1 + q²) remplacé par ql : l'écart vaut au plus |ql|·q².
    e = Math.abs(f) * ATAN_EPSP + Math.abs(ql) * (q2 + 2.220446049250313e-16) + qh * 1.2e-32;
  } else {
    atanMorceaux(qh);
    ah = aH;
    al = aL + ql / (1 + qh * qh);
    e = Math.abs(aE) + Math.abs(ql) * 2.220446049250313e-16 + Math.abs(al) * 1.1102230246251565e-16;
  }
  // L'angle : atan q, ou π/2 − atan q (échange), puis π − angle (x < 0).
  let oh = 0;
  let ol = 0;
  let sgn = 1;
  if (echange) {
    oh = PI2_H;
    ol = PI2_L;
    sgn = -1;
  }
  if (x < 0) {
    oh = PI_H - oh;
    ol = PI_L - ol;
    sgn = -sgn;
  }
  let h = sommeExacte(oh, sgn * ah);
  let l = bas + (ol + sgn * al);
  let r = testeRapide(h, l, e + Math.abs(l) * 1.1102230246251565e-16 + (oh !== 0 ? 2e-32 : 0));
  if (!Number.isNaN(r)) return s(r);
  // Le chemin précis.
  atanPrecis(qh, ql);
  h = sommeExacte(oh, sgn * dH);
  l = bas + (ol + sgn * dL);
  r = testePrecis(h, l, EPS_PRECIS * (dMag + Math.abs(oh)) + (oh !== 0 ? 1e-32 : 0));
  if (!Number.isNaN(r)) return s(r);
  return ziv('atan2', y, x);
}

// ─── asin, acos ─────────────────────────────────────────────────────────

/** Le chemin précis de asin |x| et acos x, par atan en double-double (voir arcSinus, arcCosinus). */
function asinAcosPrecis(x: number, acos: boolean): number {
  const ax = Math.abs(x);
  let h: number;
  let l: number;
  let mag: number;
  if (ax <= 0.5) {
    // asin x = atan(x / √(1 − x²)) ; acos x = π/2 − asin x.
    const p = ax * ax;
    const d = sommeRapide(1, -p);
    const dl = bas - resteProduit(ax, ax, p);
    const c = racineDD(d, dl);
    const cl = bas;
    const q = quotientDD(ax, 0, c, cl);
    atanPrecis(q, bas);
    if (!acos) {
      h = dH;
      l = dL;
      mag = dMag;
      return testePrecis(h, l, EPS_PRECIS * mag) * (x < 0 ? -1 : 1);
    }
    const sg = x < 0 ? 1 : -1;
    h = sommeExacte(PI2_H, sg * dH);
    l = bas + (PI2_L + sg * dL);
    return testePrecis(h, l, EPS_PRECIS * (dMag + PI2_H) + 1e-32);
  }
  // |x| > 1/2 : avec t = √((1 − |x|)/(1 + |x|)), asin |x| = π/2 − 2 atan t et acos |x| = 2 atan t.
  const n = 1 - ax; // exact (Sterbenz)
  const dh = sommeExacte(1, ax);
  const dl = bas;
  const q = quotientDD(n, 0, dh, dl);
  const t = racineDD(q, bas);
  atanPrecis(t, bas);
  const a2h = 2 * dH;
  const a2l = 2 * dL;
  if (acos && x > 0) return testePrecis(a2h, a2l, 2 * EPS_PRECIS * dMag);
  if (acos) {
    h = sommeRapide(PI_H, -a2h);
    l = bas + (PI_L - a2l);
    return testePrecis(h, l, 2 * EPS_PRECIS * dMag + EPS_PRECIS * PI_H + 1e-31);
  }
  h = sommeRapide(PI2_H, -a2h);
  l = bas + (PI2_L - a2l);
  return testePrecis(h, l, 2 * EPS_PRECIS * dMag + EPS_PRECIS * PI2_H + 1e-32) * (x < 0 ? -1 : 1);
}

/** Le cœur commun de asin.c et acos.c : x·(cc[j][0] + cc[j][1] + t·P(t)), avec t = x² − j/128. */
function asinNoyau(z: number, zl: number, t: number, jd: number, f0h: number, f0l: number, eps: number): number {
  const j = 8 * jd;
  const c = CC;
  const t2 = t * t;
  const d = t * ((c[j + 2]! + t * c[j + 3]!) + t2 * ((c[j + 4]! + t * c[j + 5]!) + t2 * (c[j + 6]! + t * c[j + 7]!)));
  let fh = c[j]!;
  let fl = c[j + 1]! + d;
  fh = produitDD(z, zl, fh, fl);
  fl = bas;
  fh = sommeDD(f0h, f0l, fh, fl);
  fl = bas;
  return testeRapide(fh, fl, eps);
}

function arcSinus(x: number): number {
  const ax = Math.abs(x);
  if (!(ax <= 1)) return NaN;
  let t: number;
  let z: number;
  let zl: number;
  let jd: number;
  let f0h: number;
  let f0l: number;
  let eps: number;
  if (ax > 0.5) {
    f0h = x < 0 ? -PI2_H : PI2_H;
    f0l = x < 0 ? -PI2_L : PI2_L;
    if (ax === 1) return f0h + f0l;
    t = 2 - 2 * ax;
    jd = arrondiPair(t * 32);
    z = Math.sqrt(t) * (x < 0 ? 1 : -1);
    const zz = z * z;
    zl = ((zz - t) + resteProduit(z, z, zz)) * ((-0.5 / t) * z); // fma(z, z, −t) exactement : z² − t est représentable
    t = 0.25 * t - jd * 0.0078125;
    eps = Math.abs(z * t) * ASIN_EPS_GRAND;
  } else {
    if (ax < ASIN_TOUT_PETIT) return x; // fma(2^-55, x, x) s'arrondit en x
    f0h = 0;
    f0l = 0;
    t = x * x;
    jd = arrondiPair(t * 128);
    const xx = x * x;
    t = (xx - jd * 0.0078125) + resteProduit(x, x, xx); // fma(x, x, −j/128) : la soustraction est exacte (Sterbenz)
    z = x;
    zl = 0;
    eps = Math.abs(z * t) * ASIN_EPS_PETIT;
  }
  const r = asinNoyau(z, zl, t, jd, f0h, f0l, eps);
  if (!Number.isNaN(r)) return r;
  const p = asinAcosPrecis(x, false);
  if (!Number.isNaN(p)) return p;
  return ziv('asin', x, 0);
}

function arcCosinus(x: number): number {
  const ax = Math.abs(x);
  if (!(ax <= 1)) return NaN;
  let t: number;
  let z: number;
  let zl: number;
  let jd: number;
  let f0h: number;
  let f0l: number;
  let eps: number;
  if (ax > 0.5) {
    f0h = x < 0 ? PI_H : 0;
    f0l = x < 0 ? PI_L : 0;
    if (ax === 1) return f0h + f0l;
    t = 2 - 2 * ax;
    jd = arrondiPair(t * 32);
    z = Math.sqrt(t) * (x < 0 ? -1 : 1);
    const zz = z * z;
    zl = ((zz - t) + resteProduit(z, z, zz)) * ((-0.5 / t) * z);
    t = 0.25 * t - jd * 0.0078125;
    eps = Math.abs(z * t) * ACOS_EPS_GRAND + 2.465190328815662e-32; // 2^-105
  } else {
    f0h = PI2_H;
    f0l = PI2_L;
    if (ax <= 3.0517578125e-5) {
      // |x| ≤ 2^-15
      const v = ax <= ACOS_RIEN ? 0 : (x * x) * (ACOS_C * x);
      const h = sommeRapide(f0h, -x);
      const l = v + (bas + f0l);
      const lb = h + (l - ACOS_EPS1);
      const ub = h + (l + ACOS_EPS1);
      if (lb === ub && !forcerPrecis) return lb;
      const p = asinAcosPrecis(x, true);
      return Number.isNaN(p) ? ziv('acos', x, 0) : p;
    }
    t = x * x;
    jd = arrondiPair(t * 128);
    const xx = x * x;
    t = (xx - jd * 0.0078125) + resteProduit(x, x, xx);
    z = -x;
    zl = 0;
    eps = (z * t) * ACOS_EPS_PETIT;
  }
  const r = asinNoyau(z, zl, t, jd, f0h, f0l, eps);
  if (!Number.isNaN(r)) return r;
  const p = asinAcosPrecis(x, true);
  if (!Number.isNaN(p)) return p;
  return ziv('acos', x, 0);
}

// ─── La puissance ───────────────────────────────────────────────────────
//
// La règle : Math.pow rend aussi la valeur exacte arrondie au plus près. Dans Chrome et Node, elle vient de la
// bibliothèque du système (sur un Mac, celle d'Apple, qui se trompe d'un bit sur 0,17 % des cas mesurés, 205^7
// compris) : elle n'est la même nulle part. On calcule x^y = exp(y · log x) en double-double : log x sur les tables de
// log.c et la série de log(1 + z) (2^-95 près, en absolu), exp sur le chemin précis de exp.c (as_exp_accurate),
// puis le test d'arrondi. Les résultats exacts et les milieux exacts (x^y dyadique de 54 bits au plus : y entier,
// ou x puissance 2^k-ième parfaite et y = n/2^k) sont repérés et arrondis exactement : la boucle de Ziv ne saurait
// pas les trancher. Les autres passent par le chemin lent.

const LOG_Q = ['0x1.999999999999ap-3', '-0x1.5555555555555p-3', '0x1.2492492492492p-3', '-0x1.0000000000000p-3', '0x1.c71c71c71c71cp-4', '-0x1.999999999999ap-4', '0x1.745d1745d1746p-4'].map(hexa);
const TIERS_H = hexa('0x1.5555555555555p-2');
const TIERS_L = hexa('0x1.5555555555555p-56');
const LOG2_LL = hexa('0x1.f97b57a079a19p-103');
const EXPA_CH = [['0x1p+0', '0x0p+0'], ['0x1p-1', '0x1.712f72ecec2cfp-99'], ['0x1.5555555555555p-3', '0x1.5555555554d07p-57'], ['0x1.5555555555555p-5', '0x1.55194d28275dap-59'], ['0x1.1111111111111p-7', '0x1.12faa0e1c0f7bp-63'], ['0x1.6c16c16da6973p-10', '-0x1.4ba45ab25d2a3p-64'], ['0x1.a01a019eb7f31p-13', '-0x1.9091d845ecd36p-67']].map(([a, b]) => [hexa(a!), hexa(b!)] as const);
const EXP_L2LL = hexa('0x1.9ff0342542fc3p-102');
/**
 * Les bornes d'erreur de logDD (absolue) et de expDD (relative). La table de log.c est à 2^-97 près ; la série et les
 * arrondis ajoutent un peu. Mesurée contre la référence (tests/maths-exactes.test.ts), l'erreur de logDD atteint
 * 2^-95,4 et celle de expDD 2^-105 : les bornes 2^-92 et 2^-97 gardent une marge de huit fois au moins.
 */
const EPS_LOGDD = deuxPuissance(-92);
const EPS_EXPDD = deuxPuissance(-97);

/** log a (a > 0 fini) en double-double : lH + lL. */
let lH = 0;
let lL = 0;
function logDD(a: number): void {
  let e = exposant(a);
  const m = fois2(a, 52 - e);
  const c = m >= LOG_RACINE2 ? 1 : 0;
  e += c;
  const i = Math.floor(m / (c ? 17592186044416 : 8796093022208));
  const y = (m * 2.220446049250313e-16) * (c ? 0.5 : 1);
  const j = i - 362;
  const r = INVERSE[j]!;
  const l1 = LOG_INV[2 * j]!;
  const l2 = LOG_INV[2 * j + 1]!;
  const ry = r * y;
  const z = (ry - 1.0) + resteProduit(r, y, ry); // exact : |z| < 0,0022
  // log(1 + z) = z·(1 + z·(−1/2 + z·(1/3 + z·(−1/4 + z·Q)))), Q = 1/5 − z/6 + … + z⁶/11 ; z¹²/12 < 2^-102.
  const q = LOG_Q;
  const Q = q[0]! + z * (q[1]! + z * (q[2]! + z * (q[3]! + z * (q[4]! + z * (q[5]! + z * q[6]!)))));
  let ph = z * Q;
  let pl = resteProduit(z, Q, ph);
  let th = sommeRapide(-0.25, ph);
  let tl = bas + pl;
  ph = z * th;
  pl = resteProduit(z, th, ph) + z * tl;
  th = sommeRapide(TIERS_H, ph);
  tl = bas + (TIERS_L + pl);
  ph = z * th;
  pl = resteProduit(z, th, ph) + z * tl;
  th = sommeRapide(-0.5, ph);
  tl = bas + pl;
  ph = z * th;
  pl = resteProduit(z, th, ph) + z * tl;
  th = sommeRapide(1, ph);
  tl = bas + pl;
  const L1h = z * th;
  const L1l = resteProduit(z, th, L1h) + z * tl;
  // log a = e·ln 2 + (l1 + l2) + log(1 + z) ; e·LOG2_H + l1 est exact (log.c).
  const A = e * LOG2_H + l1;
  const bh = e * LOG2_L;
  const bl = resteProduit(e, LOG2_L, bh) + e * LOG2_LL;
  const h1 = sommeExacte(A, L1h);
  const e1 = bas;
  const h2 = sommeExacte(h1, bh);
  const e2 = bas;
  lH = sommeRapide(h2, ((e1 + e2) + (l2 + L1l)) + bl);
  lL = bas;
}

/** exp(zh + zl) en double-double (|zh| ≤ 708) : (xH + xL)·2^xE ; le chemin précis de exp.c (as_exp_accurate). */
let xH = 0;
let xL = 0;
let xE = 0;
function expDD(zh: number, zl: number): void {
  const t = arrondiPair(zh * EXP_S);
  const i0 = 2 * (((Math.floor(t / 64) % 64) + 64) % 64);
  const i1 = 2 * (((t % 64) + 64) % 64);
  xE = Math.floor(t / 4096);
  const th = produitDD(T0[i0 + 1]!, T0[i0]!, T1[i1 + 1]!, T1[i1]!);
  const tl = bas;
  const dx = zh - EXP_L2H * t; // exact
  let dxl = EXP_L2L * t;
  const dxll = EXP_L2LL * t + resteProduit(EXP_L2L, t, dxl);
  const dx1 = sommeExacte(dx, dxl);
  // La partie basse de z (jusqu'à un demi-ulp de zh, bien plus que celui de dx) s'ajoute ici, puis on renormalise :
  // le produit double-double qui suit néglige le produit des parties basses.
  const dxh = sommeExacte(dx1, (bas + dxll) + zl);
  dxl = bas;
  // f = Σ ch[i]·dx^i (Horner en double-double ; exp.c emploie une FMA double-double, ici un produit puis une somme).
  let fh = EXPA_CH[6]![0];
  let fl = EXPA_CH[6]![1];
  for (let i = 5; i >= 0; i--) {
    const p = produitDD(dxh, dxl, fh, fl);
    const pl = bas;
    fh = sommeExacte(EXPA_CH[i]![0], p);
    fl = bas + (EXPA_CH[i]![1] + pl);
  }
  // exp(dx) − 1 = dx · f ; exp z = 2^(t/2^12) · exp(dx).
  const gh = produitDD(dxh, dxl, fh, fl);
  const gl = bas;
  const g2 = produitDD(gh, gl, th, tl);
  const g2l = bas;
  xH = sommeDD(th, tl, g2, g2l);
  xL = bas;
}

/** 2^E arrondi au plus près (E entier) : 2^-1075 est le milieu entre 0 et 2^-1074, il va vers 0 (pair). */
function puissanceDeDeux(E: number): number {
  if (E > 1023) return Infinity;
  if (E >= -1074) return deuxPuissance(E);
  return 0;
}

/**
 * x^y quand il est dyadique et assez court pour être un nombre ou un milieu exact (a > 0, a ≠ 1, y fini et non nul) :
 * son arrondi exact ; sinon NaN. Avec a = ma·2^ea et y = my·2^ey (ma et my impairs) :
 *   - y entier : x^y est dyadique si y > 0, ou si ma = 1 ; il ne peut être un nombre ou un milieu que si ma^y a 54 bits
 *     au plus (y·log2 ma ≤ 54) ;
 *   - y = my/2^k (k ≥ 1) : x^y = ma^(my/2^k)·2^(ea·my/2^k) n'est dyadique que si 2^k divise ea et si ma est une
 *     puissance 2^k-ième parfaite r^(2^k) (alors k ≤ 5, car r ≥ 3 et ma < 2^53), et my > 0 (ou ma = 1).
 */
function puissanceExacte(a: number, y: number): number {
  let [ma, ea] = decomposer(a);
  while (ma % 2 === 0) {
    ma /= 2;
    ea++;
  }
  let [my, ey] = decomposer(y);
  while (my % 2 === 0) {
    my /= 2;
    ey++;
  }
  const signeY = y < 0 ? -1 : 1;
  let base = ma;
  let n = 0; // l'exposant entier de la base
  let E = 0; // l'exposant de 2 du résultat
  if (ey >= 0) {
    // y entier.
    if (ma === 1) {
      if (ey > 20) return puissanceDeDeux(signeY * ea > 0 ? 4096 : -4096);
      return puissanceDeDeux(Math.max(-4096, Math.min(4096, ea * y)));
    }
    // ma ≥ 2^(b−1) : ma^y ≥ 2^((b−1)·y) a plus de 54 bits dès que (b − 1)·y > 54.
    if (y < 0 || ey > 6 || exposant(ma) * y > 54) return NaN;
    n = y;
    E = ea * y;
  } else {
    const k = -ey;
    if (k > 60) return NaN; // 2^k ne divise pas ea (|ea| < 2^11) : x^y n'est pas dyadique
    const dk = 2 ** k;
    if (ea % dk !== 0) return NaN;
    if (ma === 1) return puissanceDeDeux(Math.max(-4096, Math.min(4096, (ea / dk) * my * signeY)));
    if (k > 5 || y < 0) return NaN;
    for (let i = 0; i < k; i++) {
      const s = Math.floor(Math.sqrt(base));
      if (s * s !== base) return NaN;
      base = s;
    }
    if (exposant(base) * my > 54) return NaN;
    n = my;
    E = (ea / dk) * my;
  }
  let P: Grand = [1];
  for (let i = 0; i < n; i++) P = gMultiplier(P, gDepuis(base));
  return gArrondi(P, -E);
}

/**
 * a^n pour un exposant entier, 2 ≤ |n| ≤ 64 : l'élévation au carré en double-double (au plus 12 produits, chacun à
 * 2^-104 près en relatif, et l'inverse pour n < 0) ; borne 2^-97 en relatif, plus de dix fois l'erreur possible. NaN si
 * l'arrondi n'est pas sûr ou si le résultat sort de [2^-1000, 2^1000] (là où le double-double perd sa partie basse).
 */
function puissanceEntiere(a: number, n: number): number {
  let k = Math.abs(n);
  let bh = a;
  let bl = 0;
  let rh = 1;
  let rl = 0;
  for (;;) {
    if (k % 2 === 1) {
      const p = produitDD(rh, rl, bh, bl);
      rh = sommeRapide(p, bas);
      rl = bas;
    }
    k = Math.floor(k / 2);
    if (k === 0) break;
    const q = produitDD(bh, bl, bh, bl);
    bh = sommeRapide(q, bas);
    bl = bas;
  }
  if (n < 0) {
    const q = quotientDD(1, 0, rh, rl);
    rh = sommeRapide(q, bas);
    rl = bas;
  }
  if (!(rh > 9.332636185032189e-302 && rh < 1.0715086071862673e301)) return NaN;
  echelleRetenue = 0;
  return testePrecis(rh, rl, Math.abs(rh) * EPS_PRECIS);
}

/** |x|^y, pour a = |x| > 0 fini, a ≠ 1, y fini et non nul. */
function puissancePositive(a: number, y: number): number {
  if (Math.abs(y) <= 64 && Math.floor(y) === y) {
    const r = puissanceEntiere(a, y);
    if (!Number.isNaN(r)) return r;
    if (forcerPrecis) return NaN;
  }
  logDD(a);
  const zh = y * lH;
  const zl = resteProduit(y, lH, zh) + y * lL;
  if (zh > 2000) return Infinity;
  if (zh < -2000) return 0;
  if (Math.abs(zh) <= 708) {
    expDD(zh, zl);
    // L'erreur relative : celle de z (|y|·EPS_LOGDD, et l'arrondi de y·log a), puis celle de expDD.
    const eps = Math.abs(xH) * (Math.abs(y) * EPS_LOGDD + EPS_EXPDD + Math.abs(zh) * deuxPuissance(-102));
    echelleRetenue = xE;
    const r = testePrecis(xH, xL, eps);
    if (!Number.isNaN(r)) return r * deuxPuissance(xE); // exact : le résultat est un nombre normal
  }
  if (forcerPrecis) return NaN;
  const exacte = puissanceExacte(a, y);
  if (!Number.isNaN(exacte)) return exacte;
  return ziv('pow', a, y);
}

/** Math.pow de JavaScript (ECMAScript, Number::exponentiate), arrondi exactement. */
function puissance(x: number, y: number): number {
  if (Number.isNaN(y)) return NaN;
  if (y === 0) return 1;
  if (Number.isNaN(x)) return NaN;
  const ay = Math.abs(y);
  const entier = ay < Infinity && Math.floor(ay) === ay;
  const impair = entier && ay < 9007199254740992 && ay % 2 === 1;
  if (x === Infinity) return y > 0 ? Infinity : 0;
  if (x === -Infinity) return y > 0 ? (impair ? -Infinity : Infinity) : impair ? -0 : 0;
  if (x === 0) {
    const negatif = Object.is(x, -0) && impair;
    if (y > 0) return negatif ? -0 : 0;
    return negatif ? -Infinity : Infinity;
  }
  const ax = Math.abs(x);
  if (ay === Infinity) {
    if (ax === 1) return NaN;
    return ax > 1 === y > 0 ? Infinity : 0;
  }
  if (x < 0 && !entier) return NaN;
  const signe = x < 0 && impair ? -1 : 1;
  if (y === 1) return x;
  if (y === -1) return 1 / x;
  if (y === 2) return x * x;
  if (y === 0.5) return Math.sqrt(x);
  if (ax === 1) return signe;
  return signe * puissancePositive(ax, y);
}

// ─── Le chemin lent seul (pour les essais) ──────────────────────────────

const FONCTIONS: Record<FonctionExacte, (x: number, y: number) => number> = {
  pow: puissance,
  sin: sinus, cos: cosinus, tan: tangente, asin: arcSinus, acos: arcCosinus, atan: arcTangente, exp: exponentielle, log: logarithme, atan2: (x, y) => arcTangente2(x, y),
};

/**
 * Le chemin lent seul, sans les chemins rapide et précis : il doit rendre le même résultat. Les cas particuliers et
 * les arguments triviaux (où le chemin rapide rend directement son résultat) passent par la fonction elle-même.
 * Pour atan2, \`x\` est l'ordonnée et \`y\` l'abscisse (comme Math.atan2(x, y)).
 */
function cheminLent(f: FonctionExacte, x: number, y = 0): number {
  const ax = Math.abs(x);
  const trivial =
    !Number.isFinite(x) ||
    x === 0 ||
    (f === 'sin' && ax < 1.4901161193847656e-8) ||
    (f === 'tan' && ax < 7.450580596923828e-9) ||
    (f === 'cos' && ax < 7.450580596923828e-9) ||
    (f === 'atan' && (ax < 7.450580596923828e-9 || ax >= ATAN_ENORME)) ||
    (f === 'asin' && (ax < ASIN_TOUT_PETIT || ax >= 1)) ||
    (f === 'acos' && ax >= 1) ||
    (f === 'exp' && (ax <= 5.551115123125783e-17 || x >= EXP_MAX || x <= -EXP_MIN)) ||
    (f === 'log' && (x < 0 || x === 1)) ||
    (f === 'atan2' && (!Number.isFinite(y) || y === 0 || (ax <= Math.abs(y) && y > 0 && exposant(ax) - exposant(Math.abs(y)) <= -62)));
  if (f === 'pow') {
    // Les cas particuliers, les cas d'une opération, les résultats exacts et hors d'échelle passent par la fonction.
    const ay = Math.abs(y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x === 0 || y === 0 || ax === 1 || x < 0 || ay === 1 || y === 2 || y === 0.5) return puissance(x, y);
    const exacte = puissanceExacte(ax, y);
    if (!Number.isNaN(exacte)) return exacte;
    logDD(ax);
    if (Math.abs(y * lH) > 1500) return puissance(x, y);
    return ziv('pow', ax, y);
  }
  if (trivial) return FONCTIONS[f](x, y);
  return ziv(f, x, y);
}

/**
 * Pour les essais : le chemin précis seul, sur un argument où il sert. Rend sa valeur h + l et la borne d'erreur
 * qu'il emploie dans son test d'arrondi (des NaN quand la fonction n'a pas de chemin précis à cet endroit).
 */
function cheminPrecis(f: FonctionExacte, x: number, y = 0): [number, number, number] {
  precisRetenu = [NaN, NaN, NaN];
  forcerPrecis = true;
  try {
    FONCTIONS[f](x, y);
  } finally {
    forcerPrecis = false;
  }
  const echelle = echelleRetenue;
  echelleRetenue = 0;
  let [h, l, eps] = precisRetenu;
  precisRetenu = [NaN, NaN, NaN];
  if (f === 'pow') {
    const s = deuxPuissance(echelle);
    [h, l, eps] = [h * s, l * s, eps * s];
    const ay = Math.abs(y);
    if (x < 0 && Number.isInteger(ay) && ay % 2 === 1) return [-h, -l, eps];
    return [h, l, eps];
  }
  // Le signe que la fonction applique après le test (fonctions impaires ; atan2 : celui de y).
  const impaire = (f === 'sin' && Math.abs(x) >= 1.52587890625e-5) || f === 'tan' || f === 'atan' || f === 'asin';
  const negatif = f === 'atan2' ? x < 0 : impaire && x < 0;
  return negatif ? [-h, -l, eps] : [h, l, eps];
}
  _meHumalis = { sinus, cosinus, tangente, arcSinus, arcCosinus, arcTangente, arcTangente2, exponentielle, logarithme, puissance };
  return _meHumalis;
}
export function sinusExactHumalis(x: number): number { return (_meHumalis || _mathsExactesHumalis()).sinus(x); }
export function cosinusExactHumalis(x: number): number { return (_meHumalis || _mathsExactesHumalis()).cosinus(x); }
export function tangenteExactHumalis(x: number): number { return (_meHumalis || _mathsExactesHumalis()).tangente(x); }
export function arcSinusExactHumalis(x: number): number { return (_meHumalis || _mathsExactesHumalis()).arcSinus(x); }
export function arcCosinusExactHumalis(x: number): number { return (_meHumalis || _mathsExactesHumalis()).arcCosinus(x); }
export function arcTangenteExactHumalis(x: number): number { return (_meHumalis || _mathsExactesHumalis()).arcTangente(x); }
export function atan2ExactHumalis(y: number, x: number): number { return (_meHumalis || _mathsExactesHumalis()).arcTangente2(y, x); }
export function exponentielleExacteHumalis(x: number): number { return (_meHumalis || _mathsExactesHumalis()).exponentielle(x); }
export function logarithmeExactHumalis(x: number): number { return (_meHumalis || _mathsExactesHumalis()).logarithme(x); }
export function puissanceExacteHumalis(x: number, y: number): number { return (_meHumalis || _mathsExactesHumalis()).puissance(x, y); }
`;
