/** Pages dessinées : « @media (max-height: 500px) » : une règle qui dépend de la hauteur de l'écran, comme dans un navigateur. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { conditionMedia, CssExact } from '../src/cibles/commun/css-exact.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import type { NoeudVue } from '../src/ri/types.js';

const bloc = (classes: string[], ...corps: NoeudVue[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps, ligne: 1 }) as NoeudVue;
const CSS = '.x{opacity:.9}@media (min-width:701px) and (max-height:500px) and (orientation:landscape){.x{opacity:.5}}';
/** L'opacité à cette taille d'écran, telle que l'application la choisit : la même façon de compter que Dessin.kt. */
function opacite(css: string, largeur: number, hauteur: number, os: 'android' | 'ios' = 'android') {
  const vise = bloc(['x']), exact = new CssExact([{ css }], new Set());
  const code = exact.resoudreVariantes([vise], { largeur: 1440, hauteur: 900, pleine: true }, os).de(vise)!.code;
  const plages = exact.debutsDesPlages(os), hauteurs = exact.debutsDesHauteurs(os);
  const debut = plages.findLastIndex((d) => d <= largeur), debout = hauteur >= largeur ? 1 : 0;
  const i = hauteurs.findIndex((h) => h <= hauteur) * plages.length * (exact.aDuPortrait ? 2 : 1) + (exact.aDuPortrait ? debut * 2 + debout : debut);
  const nomme = exact.choixNommes.find((c) => code.endsWith(`.${c.nom}`));
  const style = nomme ? nomme.themes[0]!.styles[nomme.themes[0]!.debuts.findLastIndex((d) => d <= i)]! : (code.match(/StylesDessines\.(s\d+)/g)!.map((s) => s.slice('StylesDessines.'.length))).at(code.startsWith('varianteHumalis') ? i : 0)!;
  return (JSON.parse(exact.table.find((t) => t.nom === style)!.json) as { op?: number }).op ?? 1;
}

describe('la hauteur de l’écran', () => {
  it('se lit dans la requête', () => {
    expect(conditionMedia('@media (max-height: 500px) and (min-height: 20em)')).toEqual({ hauteurMin: 320, hauteurMax: 500 });
  });
  it('un téléphone tourné suit la règle ; debout, ou sur une tablette, non', () => {
    for (const os of ['android', 'ios'] as const) {
      expect(opacite(CSS, 868, 411, os)).toBe(0.5);
      expect(opacite(CSS, 868, 500, os)).toBe(0.5);
      expect(opacite(CSS, 868, 501, os)).toBe(0.9);
      expect(opacite(CSS, 411, 868, os)).toBe(0.9);
      expect(opacite(CSS, 1280, 800, os)).toBe(0.9);
    }
  });
  it('« min-height », plusieurs hauteurs, et une requête dans une autre', () => {
    const css = '.x{opacity:.1}@media (min-height:400px){.x{opacity:.4}@media (max-height:900px){.x{opacity:.6}}}@media (min-height:1000px){.x{opacity:.8}}';
    expect([399, 400, 900, 901, 1000].map((h) => opacite(css, 500, h))).toEqual([0.1, 0.6, 0.6, 0.4, 0.8]);
  });
  it('sans règle de hauteur, rien ne change : une seule hauteur, et autant de façons de voir la page qu’avant', () => {
    const sans = new CssExact([{ css: '.x{opacity:.9}@media (min-width:701px){.x{opacity:.5}}' }], new Set());
    expect(sans.debutsDesHauteurs('android')).toEqual([0]);
    expect(sans.variantes('android', { largeur: 1440, hauteur: 900 })).toHaveLength(2);
  });
  it('une page à l’échelle garde la hauteur de son dessin', () => {
    const exact = new CssExact([{ css: CSS }], new Set());
    expect(new Set(exact.variantes('macos', { largeur: 1440, hauteur: 900 }).map((v) => v.hauteur))).toEqual(new Set([900]));
  });
  it('les trois applications donnent leurs hauteurs à l’écran', () => {
    const c = compiler('utiliser style "./e.css"\n\npage "accueil" en pleine fenetre dessinee pour 1440 par 900 :\n    texte "Un" avec style "x"\n');
    const options = { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) };
    const tout = (f: Map<string, unknown>) => [...f.values()].map(String).join('\n');
    expect(tout(genererProjetAndroid(c.application!, options).fichiers)).toContain('val hauteurs = doubleArrayOf(500.01, 0.0)');
    expect(tout(genererProjetApple(c.application!, options).fichiers)).toContain('static let hauteurs: [CGFloat] = [500.01, 0]');
    expect(tout(genererProjetWindows(c.application!, options).fichiers)).toContain('Dessin.Hauteurs = new double[] { 500.01, 0 };');
  });
});
