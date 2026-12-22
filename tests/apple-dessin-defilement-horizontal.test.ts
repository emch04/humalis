import { describe, it, expect } from 'vitest';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { DESSIN_SWIFT } from '../src/cibles/apple/dessin.js';
import type { NoeudVue } from '../src/ri/types.js';

/** « overflow-x: auto » dans une page dessinée : la rangée défile de gauche à droite, comme sur le site. */
const bloc = (classes: string[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps: [], ligne: 1 }) as NoeudVue;
const style = (css: string) => {
  const b = bloc(['r']);
  const exact = new CssExact([{ css }], new Set());
  const code = exact.resoudre([b], { largeur: 402, hauteur: 874 }).de(b)!.code;
  const table = new Map([...exact.swift().matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1], JSON.parse(m[2])]));
  return table.get(/StylesDessines\.(s\d+)/.exec(code)![1]);
};

describe('le défilement horizontal', () => {
  it('« overflow-x: auto » fait défiler de gauche à droite', () => {
    expect(style('.r{display:flex;overflow-x:auto}').sx).toBe(true);
    expect(style('.r{display:flex;overflow-x:auto}').sc).toBeUndefined();
  });
  it('« overflow: hidden » l’arrête', () => {
    expect(style('.r{overflow-x:auto;overflow:hidden}').sx).toBeUndefined();
  });
  it('le moteur s’en sert', () => {
    expect(DESSIN_SWIFT).toContain('ScrollView(.horizontal)');
    expect(DESSIN_SWIFT).toContain('s.sx == true');
  });
});
