import { describe, it, expect } from 'vitest';
import * as M from '../src/cibles/commun/maths-exactes.js';
import * as R from './aide-precision.js';
import { reference, type FonctionExacte } from './aide-maths-reference.js';
import { bits, deBits, ecrit, corpus, casDuCorpus, piresCas } from './aide-maths-corpus.js';

// Une seconde vérification, indépendante : la référence en grands nombres flottants de 400 bits
// (tests/aide-precision.ts, écrite pour la première version de l'arrondi exact dans Godot) et des valeurs calculées
// avec mpmath sur 1 000 bits. La copie TypeScript (src/cibles/commun/maths-exactes.ts) doit les rendre.

type Fonction = Exclude<FonctionExacte, 'pow'>;
const MPMATH: Record<Fonction, string[][]> = {"sin": [["3ff0000000000000", "3feaed548f090cee"], ["4480f0cf064dd592", "bfeb453ab76bf397"], ["400921fb54442d18", "3ca1a62633145c07"], ["3ff921fb54442d18", "3ff0000000000000"]], "cos": [["3ff0000000000000", "3fe14a280fb5068c"], ["4480f0cf064dd592", "3fe0be2cef01c8f4"], ["3ff921fb54442d18", "3c91a62633145c07"], ["4059000000000000", "3feb981dbf665fdf"]], "tan": [["3ff0000000000000", "3ff8eb245cbee3a6"], ["3ff921fb54442d18", "434d02967c31cdb5"], ["4202a05f20000000", "bfe1de000f443f50"], ["bfe0000000000000", "bfe17b4f5bf3474a"]], "asin": [["3fe0000000000000", "3fe0c152382d7366"], ["bfefff2e48e8a71e", "bff8e80e1a01556a"], ["3ee4f8b588e368f1", "3ee4f8b588e4e940"], ["3fe6a09e667f3bcd", "3fe921fb54442d19"]], "acos": [["3fe0000000000000", "3ff0c152382d7366"], ["bfefff2e48e8a71e", "40090504b722c141"], ["3feffffffaa19c47", "3f228950343cef55"], ["3ddb7cdfd9d7bdbb", "3ff921fb543d4de0"]], "atan": [["3ff0000000000000", "3fe921fb54442d18"], ["bff1891c5999999a", "bfea98d487273587"], ["4202a05f20000000", "3ff921fb543d4de0"], ["3fb999999999999a", "3fb983e282e2cc4d"]], "exp": [["3ff0000000000000", "4005bf0a8b145769"], ["bff0000000000000", "3fd78b56362cef38"], ["4086280000000000", "7fdd422d2be5dc9b"], ["c086a450e9b6618f", "000000001a2e517d"]], "log": [["4000000000000000", "3fe62e42fefa39ef"], ["3fe0000000000000", "bfe62e42fefa39ef"], ["01a56e1fc2f8f359", "c085963447f87fb5"], ["0000000000000001", "c0874385446d71c3"]], "atan2": [["3ff0000000000000", "bff0000000000000", "4002d97c7f3321d2"], ["c004000000000000", "3fd3333333333333", "bff738cd060d0db1"], ["01a56e1fc2f8f359", "7e37e43c8800759c", "0000000000000000"], ["4008000000000000", "4010000000000000", "3fe4978fa3269ee1"]]}

const TS: Record<Fonction, (x: number, y: number) => number> = {
  sin: M.sinus, cos: M.cosinus, tan: M.tangente, asin: M.arcSinus, acos: M.arcCosinus, atan: M.arcTangente, exp: M.exponentielle, log: M.logarithme, atan2: M.arcTangente2,
};
const R400 = (f: Fonction, x: number, y: number) => (f === 'atan2' ? R.atan2(x, y) : R[f](x));

describe('une seconde vérification : mpmath sur 1 000 bits et une référence de 400 bits écrite à part', () => {
  it('la copie TypeScript, la référence BigInt et la référence de 400 bits rendent les valeurs de mpmath', () => {
    for (const f of Object.keys(MPMATH) as Fonction[]) {
      for (const v of MPMATH[f]) {
        const attendu = v.at(-1)!;
        const [x, y] = [deBits(v[0]!), v.length > 2 ? deBits(v[1]!) : 0];
        const nom = `${f}(${v.slice(0, -1).map(deBits).join(', ')})`;
        expect(ecrit(TS[f](x, y)), nom).toBe(attendu);
        expect(ecrit(reference(f, x, y)), nom).toBe(attendu);
        expect(ecrit(R400(f, x, y)), nom).toBe(attendu);
      }
    }
  }, 120_000);

  it('la copie TypeScript et la référence de 400 bits s’accordent (3 000 tirages par fonction, nombres délicats, pires cas)', () => {
    const cas = [...casDuCorpus(corpus(3_000, 51).slice(-3_000), corpus(3_000, 52).slice(-3_000)), ...casDuCorpus(corpus(0, 3).filter((_, i) => i % 5 === 0), corpus(0, 4).filter((_, i) => i % 5 === 0)), ...piresCas().filter((_, i) => i % 3 === 0)];
    const ecarts: string[] = [];
    for (const c of cas) {
      const f = c.f as Fonction;
      const a = ecrit(TS[f](c.x, c.y));
      const b = ecrit(R400(f, c.x, c.y));
      if (a === b) continue;
      // Un écart n'est admis que si la référence BigInt (dont la précision monte sans limite) donne raison à la copie :
      // à 400 bits, un rapport d'atan2 qui tombe exactement sur un milieu sous-normal ne se tranche pas.
      if (ecrit(reference(f, c.x, c.y)) !== a) ecarts.push(`${f} ${bits(c.x)} ${bits(c.y)} : copie ${a}, 400 bits ${b}`);
    }
    expect(ecarts).toEqual([]);
  }, 900_000);
});
