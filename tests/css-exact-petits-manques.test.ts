/** Le CSS courant d'un site, lu par les pages dessinées : couleurs, côtés logiques, bords séparés, écarts, arrondis, sens, rotation. */
import { describe, expect, it } from 'vitest';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import type { NoeudVue } from '../src/ri/types.js';

type Os = 'macos' | 'ios' | 'android' | 'windows';
const bloc = (classes: string[], ...corps: NoeudVue[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps, ligne: 1 }) as NoeudVue;
function lire(regles: string, { os = 'macos' as Os, sombre = false, tout = '' } = {}) {
  const b = bloc(['x']), exact = new CssExact([{ css: `.x{${regles}}${tout}` }], new Set());
  const lu = exact.resoudre([b], { largeur: 1000, hauteur: 800 }, 'page', os, sombre);
  const style = JSON.parse(exact.table.find((t) => lu.de(b)!.code.endsWith(`.${t.nom}`))!.json) as Record<string, any>;
  return { style, exact };
}
const s = (regles: string, o?: Parameters<typeof lire>[1]) => lire(regles, o).style;
const octets = (c: number[]) => c.map((n, i) => (i < 3 ? Math.round(n * 255) : n));

describe('les couleurs', () => {
  it.each([
    ['crimson', [220, 20, 60, 1]], ['navy', [0, 0, 128, 1]], ['RebeccaPurple', [102, 51, 153, 1]],
    ['hsl(120 50% 50%)', [64, 191, 64, 1]], ['hsla(210, 100%, 50%, .5)', [0, 128, 255, 0.5]], ['hsl(0.5turn 100% 25% / 20%)', [0, 128, 128, 0.2]],
    ['hwb(120 20% 40%)', [51, 153, 51, 1]], ['oklch(62.8% 0.2577 29.23)', [255, 0, 0, 1]], ['oklab(0.628 0.2249 0.1258 / .4)', [255, 0, 0, 0.4]],
    ['rgb(50% 0% 100%)', [128, 0, 255, 1]], ['rgb(10 20 30 / 50%)', [10, 20, 30, 0.5]],
    ['color-mix(in oklch, #ff0000, #0000ff)', [186, 0, 194, 1]], ['color-mix(in hsl, #ff0000, #00ff00)', [255, 255, 0, 1]],
  ])('%s', (ecrit, attendu) => {
    const lu = octets(s(`color:${ecrit}`).c);
    lu.forEach((n, i) => expect(Math.abs(n - (attendu as number[])[i]!), `${ecrit} → ${lu}`).toBeLessThanOrEqual(i < 3 ? 1 : 0.005));
  });
  it('« light-dark() » suit le thème, dans un fond et un bord aussi', () => {
    const r = 'color:light-dark(#112233, rgb(1 2 3));background:light-dark(white, black);border:1px solid light-dark(red, blue)';
    expect([octets(s(r).c), octets(s(r).fo[0].c), octets(s(r).bd[0][1])]).toEqual([[17, 34, 51, 1], [255, 255, 255, 1], [255, 0, 0, 1]]);
    expect([octets(s(r, { sombre: true }).c), octets(s(r, { sombre: true }).bd[0][1])]).toEqual([[1, 2, 3, 1], [0, 0, 255, 1]]);
  });
  it('une couleur illisible est dite, jamais perdue en silence', () => {
    expect(JSON.stringify([...lire('color:color(display-p3 1 0 0)').exact.nonRepris])).toContain('display-p3');
  });
});

describe('les côtés logiques', () => {
  it('marges, espaces, bords, places et tailles', () => {
    expect(s('padding-inline-start:22px;padding-block-end:7px').pa).toEqual([0, 0, 7, 22]);
    expect(s('margin-inline-end:9px;margin-block-start:auto').ma).toEqual(['auto', { p: 9 }, { p: 0 }, { p: 0 }]);
    expect(s('border-inline-start:3px solid red').bd.map((b: any) => b && b[0])).toEqual([null, null, null, 3]);
    expect(s('position:absolute;inset-inline-end:4px;inset-block:1px 2px')).toMatchObject({ ri: { p: 4 }, to: { p: 1 }, bo: { p: 2 } });
    expect(s('inline-size:80px;max-block-size:50px')).toMatchObject({ la: { p: 80 }, hM: { p: 50 } });
    expect(s('border-start-end-radius:6px').ar).toEqual([0, 6, 0, 0]);
  });
});

describe('les bords écrits séparément', () => {
  const bords = (r: string) => s(r).bd?.map((b: any) => b && [b[0], ...octets(b[1])]) ?? null;
  it('trait, épaisseur et couleur, dans n’importe quel ordre', () => {
    expect(bords('border-style:solid;border-width:2px;border-color:#1a7f37')).toEqual(Array(4).fill([2, 26, 127, 55, 1]));
    expect(bords('border-color:#1a7f37;border-width:2px;border-style:solid')).toEqual(Array(4).fill([2, 26, 127, 55, 1]));
    expect(bords('border-bottom-style:solid;border-bottom-width:1px;color:red')).toEqual([null, null, [1, 255, 0, 0, 1], null]);
  });
  it('sans trait, rien ; et « border: 0 » ou « none » les efface', () => {
    expect(bords('border-width:2px;border-color:red')).toBeNull();
    expect(bords('border:2px solid red;border:0')).toBeNull();
    expect(bords('border:2px solid red;border-style:none')).toBeNull();
    expect(bords('border:2px solid red;border-width:0 0 1px')).toEqual([null, null, [1, 255, 0, 0, 1], null]);
  });
});

describe('les écarts, les arrondis, le sens, la rotation', () => {
  it('un écart qui suit l’écran ou le bloc garde sa mesure', () => {
    expect(s('display:flex;gap:clamp(12px, 2.5vw, 32px)').gm).toEqual([{ mx: [{ p: 12 }, { mn: [{ w: 2.5 }, { p: 32 }] }] }, { mx: [{ p: 12 }, { mn: [{ w: 2.5 }, { p: 32 }] }] }]);
    expect(s('display:flex;gap:8px 5%')).toMatchObject({ gl: 8, gm: [null, { c: 5 }] });
    expect(s('display:flex;gap:5%;gap:10px')).toMatchObject({ gl: 10, gc: 10 });
    expect(s('display:flex;gap:5%;gap:10px').gm).toBeUndefined();
  });
  it('un arrondi en part de la boîte', () => {
    expect(s('width:160px;height:80px;border-radius:25%').ar).toEqual([20, 20, 20, 20]);
    expect(s('width:160px;height:80px;border-top-left-radius:20%').ar).toEqual([16, 0, 0, 0]);
    expect(s('border-radius:50%').ar).toEqual([99999, 99999, 99999, 99999]);
    expect(JSON.stringify([...lire('border-radius:25%').exact.nonRepris])).toContain('25%');
  });
  it('« row-reverse », « column-reverse » et « wrap-reverse »', () => {
    expect(s('display:flex;flex-direction:row-reverse')).toMatchObject({ col: false, rv: true });
    expect(s('display:flex;flex-flow:column-reverse wrap-reverse')).toMatchObject({ col: true, rv: true, wr: true, wv: true });
    expect(s('display:flex;flex-direction:row-reverse;flex-direction:row').rv).toBeUndefined();
  });
  it('« rotate » et un point fixe en pixels', () => {
    expect(s('rotate:-4deg').ro2).toBe(-4);
    expect(s('rotate:.25turn').ro2).toBe(90);
    expect(s('width:200px;height:100px;transform-origin:20px 100px;scale:2').oo).toEqual([10, 100]);
  });
  it('« capitalize »', () => { expect(s('text-transform:capitalize').cas).toBe('m'); });
});
