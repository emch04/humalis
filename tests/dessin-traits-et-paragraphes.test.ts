/** Pages dessinées : le trait d'un texte souligné (couleur, genre, épaisseur, distance), le retrait, l'équilibre et la justification d'un paragraphe. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { compiler } from '../src/compilateur.js';
import type { NoeudVue } from '../src/ri/types.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

function styleDe(regle: string, os: 'macos' | 'android' | 'windows' = 'android') {
  const noeud = { type: 'bloc', genre: 'bloc', options: [], classes: ['c'], corps: [], ligne: 1 } as unknown as NoeudVue;
  const exact = new CssExact([{ css: `.c { ${regle} }` }], new Set()), code = exact.resoudre([noeud], { largeur: 1440, hauteur: 900 }, 'page', os).de(noeud)!.code;
  return { style: JSON.parse(exact.table.find((t) => code.endsWith(`.${t.nom}`))!.json) as Record<string, unknown>, nonRepris: [...exact.nonRepris.keys()] };
}
describe('ce que le CSS dit du trait et du paragraphe', () => {
  it('le raccourci « text-decoration » et ses propriétés une à une', () => {
    expect(styleDe('text-decoration: underline wavy #f00 2px; text-underline-offset: 0.25em').style).toMatchObject({ td: 'u', tds: 'w', tdc: [1, 0, 0, 1], tde: 2, uo: 4 });
    expect(styleDe('text-decoration: line-through; text-decoration-style: double; text-decoration-color: #00f; text-decoration-thickness: 3px').style).toMatchObject({ td: 'b', tds: 'l', tdc: [0, 0, 1, 1], tde: 3 });
    // Le raccourci efface ce qui le précède, et rien ne reste sans trait.
    const efface = styleDe('text-decoration: underline wavy red; text-decoration: none; text-underline-offset: 3px').style;
    expect([efface.td, efface.tds, efface.tdc, efface.uo]).toEqual([undefined, undefined, undefined, undefined]);
  });
  it('retrait, équilibre, justification, coupure des mots', () => {
    expect(styleDe('text-indent: 2em; text-wrap: balance; text-align: justify; hyphens: auto').style).toMatchObject({ ti: 32, ba: true, ta: 'j', hy: true });
    expect(styleDe('text-align: justify', 'macos').nonRepris.join()).toContain('justify');
    expect(styleDe('text-align: justify', 'windows').nonRepris).toEqual([]);
  });
});

const produire = (generer: unknown) => {
  const { application } = compiler('utiliser style "./e.css"\n\npage "accueil" dessinee pour 900 par 700 :\n    titre "A"\n    texte "Un texte" avec style "t"\n');
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', '.t{text-decoration:underline wavy red;text-indent:20px;text-wrap:balance}']]) }).fichiers].map(([c, t]) => [c, String(t)]));
};
it('Apple : le trait passe par un tracé, et par celui du système avant iOS 18', () => {
  const s = [...produire(genererProjetApple).values()].join('\n');
  expect(s).toMatch(/if #available\(iOS 18\.0, macOS 15\.0, \*\) \{ mis\(content\)\.textRenderer\(TraitDuTexteHumalis/);
});
it.skipIf(manqueCompose())('Android : le Kotlin produit se compile', () => { expect(compilerCompose(produire(genererProjetAndroid))).toEqual([]); }, 300_000);
