import { describe, it, expect } from 'vitest';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { DESSIN_SWIFT } from '../src/cibles/apple/dessin.js';
import type { NoeudVue } from '../src/ri/types.js';

/** « aspect-ratio » dans une page dessinée : la hauteur suit la largeur. */
const bloc = (classes: string[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps: [], ligne: 1 }) as NoeudVue;
const style = (css: string) => {
  const b = bloc(['b']);
  const exact = new CssExact([{ css }], new Set());
  const code = exact.resoudre([b], { largeur: 402, hauteur: 874 }).de(b)!.code;
  const table = new Map([...exact.swift().matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1], JSON.parse(m[2])]));
  return table.get(/StylesDessines\.(s\d+)/.exec(code)![1]);
};

describe('aspect-ratio', () => {
  it('lit « 3 / 2 » et « 1.5 »', () => {
    expect(style('.b{aspect-ratio:3 / 2}').rt).toBe(1.5);
    expect(style('.b{aspect-ratio:1.5}').rt).toBe(1.5);
    expect(style('.b{aspect-ratio:auto}').rt).toBeUndefined();
  });
  it('le moteur en tire la hauteur', () => {
    expect(DESSIN_SWIFT).toContain('s.rt');
  });
});
