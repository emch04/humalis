import { describe, it, expect } from 'vitest';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import type { NoeudVue } from '../src/ri/types.js';

/**
 * « width: min(760px, 100%) » dans une page dessinée : toute la largeur, au plus 760. Avant, le pourcentage était
 * perdu et la colonne gardait 760 points sur un téléphone de 402, coupée par l'écran.
 */
const bloc = (classes: string[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps: [], ligne: 1 }) as NoeudVue;
const style = (css: string) => {
  const b = bloc(['b']);
  const exact = new CssExact([{ css }], new Set());
  const code = exact.resoudre([b], { largeur: 402, hauteur: 874 }).de(b)!.code;
  const table = new Map([...exact.swift().matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1], JSON.parse(m[2])]));
  return table.get(/StylesDessines\.(s\d+)/.exec(code)![1]);
};

describe('min() et max() avec un pourcentage', () => {
  it('« min(760px, 100%) » : 100 %, au plus 760', () => {
    const s = style('.b{box-sizing:border-box;width:min(760px, 100%)}');
    expect(s.la).toEqual({ c: 100 });
    expect(s.lM).toEqual({ p: 760 });
  });
  it('dans l’autre ordre, et pour la hauteur', () => {
    expect(style('.b{box-sizing:border-box;width:min(100%, 48rem)}').lM).toEqual({ p: 768 });
    const h = style('.b{box-sizing:border-box;height:min(400px, 80%)}');
    expect(h.ha).toEqual({ c: 80 });
    expect(h.hM).toEqual({ p: 400 });
  });
  it('« max(200px, 50%) » : 50 %, au moins 200', () => {
    const s = style('.b{box-sizing:border-box;width:max(200px, 50%)}');
    expect(s.la).toEqual({ c: 50 });
    expect(s.lm).toEqual({ p: 200 });
  });
  it('un max-width plus petit, écrit avant, reste la borne', () => {
    expect(style('.b{box-sizing:border-box;max-width:600px;width:min(760px, 100%)}').lM).toEqual({ p: 600 });
  });
  it('sans pourcentage, le calcul reste un nombre', () => {
    expect(style('.b{box-sizing:border-box;width:min(760px, 300px)}').la).toEqual({ p: 300 });
  });
});
