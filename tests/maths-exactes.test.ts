import { describe, it, expect } from 'vitest';
import { writeFileSync } from 'node:fs';
import * as M from '../src/cibles/commun/maths-exactes.js';
import { reference, arrondiExact, pi, valeurPrecise, type FonctionExacte } from './aide-maths-reference.js';
import { bits, ecrit, corpus, casDuCorpus, corpusPuissance, piresCas, FONCTIONS, type Cas } from './aide-maths-corpus.js';

// Les fonctions mathématiques arrondies exactement (décision du responsable, 6 décembre) : la copie TypeScript, qui
// sert de modèle aux autres cibles. Chaque résultat est comparé, bit pour bit, à la référence en entiers BigInt
// (tests/aide-maths-reference.ts), elle-même confrontée à mpmath sur 200 bits et plus.

export const EXACTES: Record<FonctionExacte, (x: number, y: number) => number> = {
  sin: (x) => M.sinus(x),
  cos: (x) => M.cosinus(x),
  tan: (x) => M.tangente(x),
  asin: (x) => M.arcSinus(x),
  acos: (x) => M.arcCosinus(x),
  atan: (x) => M.arcTangente(x),
  exp: (x) => M.exponentielle(x),
  log: (x) => M.logarithme(x),
  atan2: (y, x) => M.arcTangente2(y, x),
};

function ecarts(cas: Cas[], calcul: (c: Cas) => number) {
  const compte: Record<string, number> = Object.fromEntries(FONCTIONS.map((f) => [f, 0]));
  const exemples: string[] = [];
  for (const c of cas) {
    const attendu = ecrit(reference(c.f, c.x, c.y));
    const obtenu = ecrit(calcul(c));
    if (attendu !== obtenu) {
      compte[c.f]!++;
      if (exemples.length < 8) exemples.push(`${c.f}(${c.x}${c.f === 'atan2' ? `, ${c.y}` : ''}) [${bits(c.x)}${c.f === 'atan2' ? ` ${bits(c.y)}` : ''}] : ${obtenu}, attendu ${attendu}`);
    }
  }
  return { compte, exemples };
}

describe('la référence (BigInt)', () => {
  it('π et ln 2 : leurs premiers chiffres, et l’arrondi exact des milieux (vers le pair) et des sous-normaux', () => {
    expect(arrondiExact(pi(300), 300)).toBe(Math.PI);
    expect(arrondiExact(3n, 1)).toBe(1.5);
    // 2^53 + 1 est un milieu : vers 2^53 (pair) ; 2^53 + 3 : vers 2^53 + 4.
    expect(arrondiExact((1n << 53n) + 1n, 0)).toBe(2 ** 53);
    expect(arrondiExact((1n << 53n) + 3n, 0)).toBe(2 ** 53 + 4);
    expect(arrondiExact(1n, 1074)).toBe(Number.MIN_VALUE);
    expect(arrondiExact(1n, 1075)).toBe(0); // le milieu entre 0 et le plus petit sous-normal : vers 0
    expect(arrondiExact(3n, 1076)).toBe(Number.MIN_VALUE);
  });

  it('les cas particuliers de JavaScript', () => {
    for (const f of FONCTIONS) {
      for (const x of [NaN, Infinity, -Infinity, 0, -0, 1, -1, 2, -2]) {
        const js = f === 'atan2' ? (y: number) => Math.atan2(x, y) : () => (Math as unknown as Record<string, (v: number) => number>)[f]!(x);
        if (f === 'atan2') {
          for (const y of [NaN, Infinity, -Infinity, 0, -0, 1, -1]) expect(ecrit(reference(f, x, y)), `atan2(${x}, ${y})`).toBe(ecrit(js(y)));
        } else if (!Number.isFinite(x) || x === 0 || (f !== 'exp' && f !== 'cos' && f !== 'sin' && f !== 'tan' && f !== 'atan' && Math.abs(x) >= 1)) {
          expect(ecrit(reference(f, x)), `${f}(${x})`).toBe(ecrit(js(0)));
        }
      }
    }
  });
});

describe('les fonctions arrondies exactement (copie TypeScript), contre la référence', () => {
  it('les cas particuliers et les nombres délicats', () => {
    const xs = corpus(0, 1);
    const { compte, exemples } = ecarts(casDuCorpus(xs, [...xs].reverse()), (c) => EXACTES[c.f](c.x, c.y));
    expect(exemples).toEqual([]);
    expect(compte).toEqual(Object.fromEntries(FONCTIONS.map((f) => [f, 0])));
  }, 600_000);

  it('les pires cas d’arrondi publiés (CORE-MATH)', () => {
    const { compte, exemples } = ecarts(piresCas(), (c) => EXACTES[c.f](c.x, c.y));
    expect(exemples).toEqual([]);
    expect(compte).toEqual(Object.fromEntries(FONCTIONS.map((f) => [f, 0])));
  }, 600_000);

  it('20 000 tirages par fonction', () => {
    const xs = corpus(20_000, 2026).slice(-20_000);
    const ys = corpus(20_000, 12).slice(-20_000);
    const { compte, exemples } = ecarts(casDuCorpus(xs, ys), (c) => EXACTES[c.f](c.x, c.y));
    expect(exemples).toEqual([]);
    expect(compte).toEqual(Object.fromEntries(FONCTIONS.map((f) => [f, 0])));
  }, 600_000);

  it('le chemin lent seul rend le même résultat (il sert dès que le chemin rapide ne sait pas arrondir)', () => {
    const xs = corpus(3_000, 77).slice(-3_000);
    const ys = corpus(3_000, 78).slice(-3_000);
    const { compte, exemples } = ecarts([...casDuCorpus(xs, ys), ...piresCas().filter((_, i) => i % 10 === 0)], (c) => M.cheminLent(c.f, c.x, c.y));
    expect(exemples).toEqual([]);
    expect(compte).toEqual(Object.fromEntries(FONCTIONS.map((f) => [f, 0])));
  }, 600_000);
});

describe('les chemins précis : leur erreur réelle, loin sous la borne de leur test d’arrondi', () => {
  // Les chemins précis (en double-double) testent l'arrondi avec une borne d'erreur estimée (2^-97 en relatif, et
  // quelques termes absolus). On mesure ici l'erreur réelle contre la référence sur 400 bits : elle doit rester sous
  // le huitième de la borne, sur des tirages, les nombres délicats et les pires cas.
  it('erreur / borne ≤ 1/8, sur 3 000 tirages par fonction, les nombres délicats et un pire cas sur deux', () => {
    const xs = corpus(3_000, 31).slice(-3_000);
    const ys = corpus(3_000, 32).slice(-3_000);
    const delicats = corpus(0, 3).filter((_, i) => i % 3 === 0);
    const cas = [...casDuCorpus([...xs, ...delicats], [...ys, ...[...delicats].reverse()]), ...piresCas().filter((_, i) => i % 2 === 0)];
    const pire: Record<string, number> = {};
    let mesures = 0;
    for (const c of cas) {
      const [h, l, eps] = M.cheminPrecis(c.f, c.x, c.y);
      if (!Number.isFinite(h) || !Number.isFinite(eps)) continue;
      const v = valeurPrecise(c.f, c.x, c.y);
      // h + l − valeur, en rationnels exacts : chaque nombre de 64 bits vaut m · 2^-1074 · 2^k ; on prend l'échelle S.
      const S = Math.max(v.S, 1200);
      const versS = (d: number) => {
        const [m, e] = decomposerBig(d);
        return e + S >= 0 ? m << BigInt(e + S) : m >> BigInt(-(e + S));
      };
      const valeur = (v.negatif ? -v.N : v.N) << BigInt(S - v.S);
      const ecart = versS(h) + versS(l) - valeur;
      const ratio = Number((ecart < 0n ? -ecart : ecart) * 1_000_000n / (versS(eps) + 1n)) / 1_000_000;
      pire[c.f] = Math.max(pire[c.f] ?? 0, ratio);
      mesures++;
    }
    expect(mesures).toBeGreaterThan(5_000);
    // HUMALIS_MESURES=<fichier> : y écrire les mesures.
    if (process.env.HUMALIS_MESURES) writeFileSync(process.env.HUMALIS_MESURES, JSON.stringify({ mesures, pire }));
    for (const [f, r] of Object.entries(pire)) expect(r, `${f} : erreur / borne = ${r}`).toBeLessThanOrEqual(1 / 8);
  }, 900_000);
});

const vueBig = new DataView(new ArrayBuffer(8));
/** d = m · 2^e exactement (m entier signé, BigInt). */
function decomposerBig(d: number): [bigint, number] {
  if (d === 0) return [0n, 0];
  vueBig.setFloat64(0, Math.abs(d));
  const b = vueBig.getBigUint64(0);
  const be = Number(b >> 52n);
  const f = b & ((1n << 52n) - 1n);
  const [m, e] = be === 0 ? [f, -1074] : [f | (1n << 52n), be - 1075];
  return [d < 0 ? -m : m, e];
}

describe('la puissance arrondie exactement (copie TypeScript), contre la référence', () => {
  const ecartsPuissance = (cas: Cas[], calcul: (c: Cas) => number) => {
    const exemples: string[] = [];
    let n = 0;
    for (const c of cas) {
      const attendu = ecrit(reference('pow', c.x, c.y));
      const obtenu = ecrit(calcul(c));
      if (attendu !== obtenu) {
        n++;
        if (exemples.length < 8) exemples.push(`pow(${c.x}, ${c.y}) [${bits(c.x)} ${bits(c.y)}] : ${obtenu}, attendu ${attendu}`);
      }
    }
    return { n, exemples };
  };

  it('les cas particuliers de JavaScript (Math.pow), contre la référence', () => {
    for (const c of corpusPuissance(0, 1).slice(0, 29 * 41)) {
      if (Number.isFinite(c.x) && Number.isFinite(c.y) && c.x !== 0 && c.y !== 0 && Math.abs(c.x) !== 1) continue;
      expect(ecrit(reference('pow', c.x, c.y)), `pow(${c.x}, ${c.y})`).toBe(ecrit(Math.pow(c.x, c.y)));
    }
  });

  it('les valeurs exactes, les milieux exacts et 30 000 tirages', () => {
    const { n, exemples } = ecartsPuissance(corpusPuissance(30_000, 2026), (c) => M.puissance(c.x, c.y));
    expect(exemples).toEqual([]);
    expect(n).toBe(0);
  }, 900_000);

  it('le chemin lent seul rend le même résultat', () => {
    const cas = corpusPuissance(2_000, 7).filter((_, i) => i % 3 === 0);
    const { n, exemples } = ecartsPuissance(cas, (c) => M.cheminLent('pow', c.x, c.y));
    expect(exemples).toEqual([]);
    expect(n).toBe(0);
  }, 900_000);

  it('le chemin précis : erreur / borne ≤ 1/8', () => {
    let pire = 0;
    let mesures = 0;
    for (const c of corpusPuissance(5_000, 9)) {
      const [h, l, eps] = M.cheminPrecis('pow', c.x, c.y);
      if (!Number.isFinite(h) || !Number.isFinite(eps) || eps === 0) continue;
      const v = valeurPrecise('pow', Math.abs(c.x), c.y);
      const S = Math.max(v.S, 1200);
      const versS = (d: number) => {
        const [m, e] = decomposerBig(d);
        return e + S >= 0 ? m << BigInt(e + S) : m >> BigInt(-(e + S));
      };
      const valeur = (v.negatif !== h < 0 ? -v.N : v.N) << BigInt(S - v.S);
      const ecart = versS(h) + versS(l) - valeur;
      pire = Math.max(pire, Number((ecart < 0n ? -ecart : ecart) * 1_000_000n / (versS(eps) + 1n)) / 1_000_000);
      mesures++;
    }
    if (process.env.HUMALIS_MESURES) writeFileSync(process.env.HUMALIS_MESURES + '.pow', JSON.stringify({ mesures, pire }));
    expect(mesures).toBeGreaterThan(3_000);
    expect(pire).toBeLessThanOrEqual(1 / 8);
  }, 900_000);
});
