import { describe, it, expect } from 'vitest';
import { CssExact } from '../src/cibles/apple/css-exact.js';
import { DESSIN_SWIFT } from '../src/cibles/apple/dessin.js';
import type { NoeudVue } from '../src/ri/types.js';

/** « grid-auto-rows » et « grid-auto-flow: dense » dans une page dessinée. */
const bloc = (classes: string[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps: [], ligne: 1 }) as NoeudVue;

describe('la grille : rangées implicites et placement serré', () => {
  const g = bloc(['g']);
  const exact = new CssExact([{ css: '.g{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:74px;grid-auto-flow:row dense}' }], new Set());
  const code = exact.resoudre([g], { largeur: 402, hauteur: 874 }).de(g)!.code;
  const table = new Map([...exact.swift().matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1], JSON.parse(m[2])]));
  const style = table.get(/StylesDessines\.(s\d+)/.exec(code)![1]);

  it('lit la hauteur des rangées implicites', () => {
    expect(style.ra).toEqual([{ m: { p: 74 } }]);
  });
  it('lit le placement serré', () => {
    expect(style.dn).toBe(true);
  });
  it('le moteur s’en sert', () => {
    expect(DESSIN_SWIFT).toContain('s.ra');
    expect(DESSIN_SWIFT).toContain('s.dn == true');
  });
});
