/** Pages dessinées : le texte que le CSS ajoute (« content: "€ " ») se voit, comme sur le site. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import type { NoeudVue } from '../src/ri/types.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const ecrit = (contenu: string, os: 'macos' | 'android' | 'windows' = 'macos') => {
  const b = { type: 'bloc', genre: 'bloc', options: [], classes: ['x'], corps: [], ligne: 1 } as unknown as NoeudVue;
  const exact = new CssExact([{ css: `:root{--m:"km"}.x::before{content:${contenu}}` }], new Set()), lu = exact.resoudre([b], { largeur: 900, hauteur: 700 }, 'page', os);
  const code = lu.de(b)!.avant;
  return { style: code && JSON.parse(exact.table.find((t) => code.endsWith(`.${t.nom}`))!.json), exact };
};
describe('le CSS', () => {
  it.each([['"€ "', '€ '], ["'Prix : '", 'Prix : '], ['"\\201C" "a"', '“a'], ['"\\203A  x"', '› x'], ['"dit \\"oui\\""', 'dit "oui"'], ['open-quote', '“'], ['var(--m)', 'km'], ['"›" / "suite"', '›']])('content: %s', (contenu, texte) => {
    for (const os of ['macos', 'android', 'windows'] as const) expect(ecrit(contenu, os).style.ct).toBe(texte);
  });
  it('sans « display », il se lit dans la ligne de son mot : « 8 clés · 2 à revoir »', () => {
    for (const os of ['macos', 'android', 'windows'] as const) expect(ecrit('"·";margin-right:6px', os).style).toMatchObject({ d: 'block', ix: true, ct: '·' });
    expect(ecrit('"·";position:absolute').style).not.toHaveProperty('ix');
    expect(ecrit('"·";display:flex').style).not.toHaveProperty('ix');
  });
  it('un ornement vide reste une boîte ; une image ou un attribut est dit, un compteur jamais avancé vaut zéro', () => {
    expect(ecrit('""').style).not.toHaveProperty('ct');
    expect(ecrit('none').style).toBeUndefined();
    expect(JSON.stringify([...ecrit('attr(title)').exact.nonRepris])).toContain('attr(title)');
    expect(ecrit('counter(n)').style).toMatchObject({ ct: '0' });
  });
});

const SOURCE = 'utiliser style "./e.css"\n\npage "accueil" en pleine fenetre dessinee pour 900 par 700 :\n    titre "A"\n    texte "12" avec style "prix"\n    bouton "Suite" avec style "suite"\n    texte "nu" avec style "point"\n';
const CSS = '.prix::before{content:"€ "}.suite::after{content:" ›"}.point::before{content:"";width:6px;height:6px;background:red}';
const produire = (generer: unknown) => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) }).fichiers].map(([c, t]) => [c, String(t)]));
};
it('chaque cible écrit le texte, et lui seul', () => {
  const swift = [...produire(genererProjetApple)].find(([c]) => c.endsWith('PageAccueil.swift'))![1];
  expect(swift.match(/OrnementEcritHumalis\(/g)!.length).toBe(swift.match(/Text\(verbatim: "12"\)|TexteCalculeHumalis\("12"/g)!.length * 2);
  expect(swift).toContain('EmptyView()');
  expect([...produire(genererProjetAndroid)].find(([c]) => c.endsWith('/Dessin.kt'))![1]).toContain('style.motsDOrnement?.let { TexteDessine(style, it) }');
  expect([...produire(genererProjetWindows)].find(([c]) => c.endsWith('Humalis/Dessin.cs'))![1]).toContain('style().Mots');
});
it.skipIf(manqueCompose())('Android : le Kotlin produit se compile', () => { expect(compilerCompose(produire(genererProjetAndroid))).toEqual([]); }, 300_000);
