/** Pages dessinées : « color-mix() », calculé comme dans un navigateur, sur toutes les cibles qui dessinent sans navigateur. */
import { describe, expect, it } from 'vitest';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import type { NoeudVue } from '../src/ri/types.js';

const bloc = (classes: string[], ...corps: NoeudVue[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps, ligne: 1 }) as NoeudVue;
function lire(css: string) {
  const vise = bloc(['x']), exact = new CssExact([{ css }], new Set()), entree = exact.resoudre([bloc(['dehors'], vise)], { largeur: 1000, hauteur: 800 }).de(vise)!;
  return { style: JSON.parse(exact.table.find((t) => entree.code.endsWith(`.${t.nom}`))!.json) as Record<string, any>, notes: [...exact.nonRepris.keys()] };
}
const fond = (v: string) => lire(`.x{background:${v}}`).style.fo?.[0]?.c;

describe('color-mix', () => {
  it('une part de noir sur du blanc, dans une variable comme dans la propriété', () => {
    const gris = [0.74, 0.74, 0.74, 1];
    expect(fond('color-mix(in srgb, #000 26%, #fff)')).toEqual(gris);
    expect(lire(':root{--encre:#000;--carte:#fff}.x{--part:color-mix(in srgb, var(--encre) 26%, var(--carte))}.x{background:var(--part)}').style.fo).toEqual([{ c: gris }]);
  });
  it('les parts : absentes, la moitié ; une seule, l’autre complète ; ramenées à cent, ou transparentes en dessous', () => {
    expect(fond('color-mix(in srgb, red, blue)')).toEqual([0.5, 0, 0.5, 1]);
    expect(fond('color-mix(in srgb, red, blue 25%)')).toEqual([0.75, 0, 0.25, 1]);
    expect(fond('color-mix(in srgb, 25% red, blue)')).toEqual([0.25, 0, 0.75, 1]);
    expect(fond('color-mix(in srgb, red 100%, blue 100%)')).toEqual([0.5, 0, 0.5, 1]);
    expect(fond('color-mix(in srgb, red 25%, blue 25%)')).toEqual([0.5, 0, 0.5, 0.5]);
  });
  it('avec « transparent », la couleur garde sa teinte et perd en force', () => {
    expect(fond('color-mix(in srgb, #ff0000 20%, transparent)')).toEqual([1, 0, 0, 0.2]);
    expect(lire('.x{color:#112233;border:1px solid color-mix(in srgb, currentColor 25%, transparent)}').style.bd[0][1]).toEqual([0.067, 0.133, 0.2, 0.25]);
  });
  it('un mélange dans un mélange, dans une ombre, dans un dégradé', () => {
    expect(fond('color-mix(in srgb, color-mix(in srgb, #000, #fff), #fff)')).toEqual([0.75, 0.75, 0.75, 1]);
    expect(JSON.stringify(lire('.x{box-shadow:0 1px 2px color-mix(in srgb, #000 10%, transparent)}').style)).toContain('[0,0,0,0.1]');
    expect(JSON.stringify(lire('.x{background:linear-gradient(color-mix(in srgb, red, blue), #fff)}').style)).toContain('[0.5,0,0.5,1]');
  });
  it('« in oklab » et « in srgb-linear », comme un navigateur les calcule', () => {
    expect(fond('color-mix(in srgb-linear, #000, #fff)')).toEqual([0.735, 0.735, 0.735, 1]);
    // Les valeurs que donne un navigateur : rgb(179, 167, 157) et rgb(99, 99, 99).
    expect(fond('color-mix(in oklab, #123456 30%, #fedcba)')!.map((n: number) => Math.round(n * 255))).toEqual([179, 167, 157, 255]);
    expect(fond('color-mix(in oklab, #000, #fff)')!.map((n: number) => Math.round(n * 255) / (n === 1 ? 255 : 1))).toEqual([99, 99, 99, 1]);
  });
  it('un espace que le dessin ne calcule pas est dit, jamais perdu en silence', () => {
    const lu = lire('.x{background:color-mix(in oklch, red, blue)}');
    expect(lu.style.fo ?? []).toEqual([]);
    expect(lu.notes.join()).toContain('color-mix(in oklch');
  });
});
