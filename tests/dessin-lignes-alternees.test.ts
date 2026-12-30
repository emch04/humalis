import { describe, expect, it } from 'vitest';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import type { NoeudVue } from '../src/ri/types.js';

// « :nth-child(even) » dans un « pour chaque » : une ligne sur deux a son style, comme sur le site.
const bloc = (classe: string, ...corps: NoeudVue[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes: [classe], corps, ligne: 1 }) as unknown as NoeudVue;
const liste = (...corps: NoeudVue[]): NoeudVue => ({ type: 'repetition', liste: { type: 'variable', nom: 'l' }, variable: 'x', corps, ligne: 1 }) as unknown as NoeudVue;
/** La largeur de chaque ligne d'une liste de `n`, telle que le code produit la choisit. */
function largeurs(css: string, vue: NoeudVue[], ligne: NoeudVue, n: number): (number | undefined)[] {
  const exact = new CssExact([{ css }], new Set()), code = exact.resoudreVariantes(vue, { largeur: 800, hauteur: 600 }, 'windows').de(ligne)!.code;
  const table = new Map(exact.table.map((t) => [`StylesDessines.${t.nom}`, JSON.parse(t.json).la?.p as number | undefined]));
  const lus = [...code.matchAll(/StylesDessines\.s\d+/g)].map(([nom]) => table.get(nom));
  return Array.from({ length: n }, (_, i) => {
    const seule = i === 0 ? (n === 1 ? 0 : 1) : i === n - 1 ? 2 : 3;
    if (code.startsWith('rangAlterneHumalis(')) return lus[i % 2 === 1 ? (i === n - 1 ? 4 : 5) : seule];
    return code.startsWith('rangHumalis(') ? lus[seule] : lus[0];
  });
}
const L = 10, P = 20;

describe('une ligne sur deux d’une liste', () => {
  it('paires et impaires', () => {
    const ligne = bloc('r');
    expect(largeurs('.r{width:10px} .r:nth-child(even){width:20px}', [bloc('t', liste(ligne))], ligne, 5)).toEqual([L, P, L, P, L]);
    const autre = bloc('r');
    expect(largeurs('.r{width:10px} .r:nth-child(2n+1){width:20px}', [bloc('t', liste(autre))], autre, 4)).toEqual([P, L, P, L]);
  });
  it('une ligne de titre écrite avant la liste décale le compte', () => {
    const ligne = bloc('r');
    expect(largeurs('.r{width:10px} .r:nth-child(even){width:20px}', [bloc('t', bloc('titre'), liste(ligne))], ligne, 4)).toEqual([P, L, P, L]);
  });
  it('avec « :last-child » par-dessus, et une seule ligne', () => {
    const ligne = bloc('r'), css = '.r{width:10px} .r:nth-child(even){width:20px} .r:last-child{width:30px}';
    expect(largeurs(css, [bloc('t', liste(ligne))], ligne, 4)).toEqual([L, P, L, 30]);
    expect(largeurs(css, [bloc('t', liste(ligne))], ligne, 1)).toEqual([30]);
  });
  it('ce que la ligne contient suit la même règle', () => {
    const dedans = bloc('c');
    expect(largeurs('.c{width:10px} .r:nth-child(even) .c{width:20px}', [bloc('t', liste(bloc('r', dedans)))], dedans, 4)).toEqual([L, P, L, P]);
  });
  it('sans ligne sur deux, le code ne change pas', () => {
    const ligne = bloc('r'), exact = new CssExact([{ css: '.r{width:10px} .r:first-child{width:20px}' }], new Set());
    expect(exact.resoudreVariantes([bloc('t', liste(ligne))], { largeur: 800, hauteur: 600 }, 'macos').de(ligne)!.code).toMatch(/^rangHumalis\(/);
  });
});
