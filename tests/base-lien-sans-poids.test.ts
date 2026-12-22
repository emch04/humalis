import { describe, it, expect } from 'vitest';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import type { NoeudVue } from '../src/ri/types.js';
import { styles } from '../src/cibles/web/projet.js';

/**
 * Le style de base d'un lien (« il va à la ligne ») ne doit jamais l'emporter sur une classe de l'application :
 * « :where(.humalis-page) a » ne pèse que son « a ».
 */
/** La base que le site pose, et que la page dessinée reprend. */
const BASE = styles(false, false);
const style = (css: string) => {
  const lien = { type: 'element', genre: 'lien', options: [], classes: ['outil'], texte: 'Réglages', ligne: 1 } as unknown as NoeudVue;
  const exact = new CssExact([{ css }], new Set(), BASE);
  const code = exact.resoudre([lien], { largeur: 402, hauteur: 874 }, 'page', 'ios').de(lien)!.code;
  const table = new Map([...exact.swift().matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1], JSON.parse(m[2])]));
  return table.get(/StylesDessines\.(s\d+)/.exec(code)![1]);
};

describe('le lien de base', () => {
  it('va à la ligne quand l’application ne dit rien', () => {
    const s = style('');
    expect(s.d).toBe('block');
    expect(s.ma).toEqual([{ p: 12 }, { p: 0 }, { p: 12 }, { p: 0 }]);
  });
  it('une seule classe de l’application l’emporte', () => {
    const s = style('.outil { display: inline-flex; align-items: center; margin: 0; height: 30px }');
    expect(s.d).toBe('flex');
    expect(s.ix).toBe(true);
    expect(s.ma).toEqual([{ p: 0 }, { p: 0 }, { p: 0 }, { p: 0 }]);
  });
});
