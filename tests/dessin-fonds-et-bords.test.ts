/** Un dégradé rond placé en pixels, une épaisseur de trait qui ne suit pas l'échelle : lus comme un navigateur les lit. */
import { expect, it } from 'vitest';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import type { NoeudVue } from '../src/ri/types.js';

const lire = (css: string) => {
  const bloc = { type: 'bloc', genre: 'bloc', options: [], classes: ['a'], corps: [], ligne: 1 } as unknown as NoeudVue;
  const exact = new CssExact([{ css }], new Set());
  const code = exact.resoudre([bloc], { largeur: 1000, hauteur: 700 }, 'page', 'ios').de(bloc)!.code;
  return JSON.parse(exact.table.find((t) => code.endsWith(`.${t.nom}`))!.json);
};
const centre = (ou: string) => { const { x, y, px, py } = lire(`.a{background:radial-gradient(circle at ${ou}, #c00 0 10px, #fff 10px)}`).fo[0].r; return [x, y, px ?? 0, py ?? 0]; };

it('« circle at … » : des pixels, des parts, des mots', () => {
  expect(centre('15px 15px')).toEqual([0, 0, 15, 15]);
  expect(centre('30% 20px')).toEqual([30, 0, 0, 20]);
  expect(centre('calc(100% - 12px) 50%')).toEqual([100, 50, -12, 0]);
  expect(centre('top left')).toEqual([0, 0, 0, 0]);
  expect(centre('center')).toEqual([50, 50, 0, 0]);
});
it('« vector-effect: non-scaling-stroke »', () => {
  expect(lire('.a{stroke-width:2;vector-effect:non-scaling-stroke}')).toMatchObject({ sw: 2, ve: true });
  expect(lire('.a{stroke-width:2;vector-effect:none}').ve).toBeUndefined();
});
