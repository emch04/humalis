// Le rendu réaliste, palier R3 : les reflets d'un lieu (phrase 68). La correction selon la boîte (le rayon réfléchi
// prolongé jusqu'à la paroi, puis la direction depuis le centre du lieu) et le fondu au bord sont écrits une fois en
// WGSL ; on les vérifie en les exécutant.
import { describe, it, expect } from 'vitest';
import { nuanceurEnJs } from '../src/cibles/commun/nuanceur-js.js';
import { REFLETS } from '../src/cibles/commun/reflets.js';

type V = number[];
const f = nuanceurEnJs<{
  directionBoiteHumalis: (p: V, r: V, centre: V, demi: V) => V;
  poidsBoiteHumalis: (p: V, centre: V, demi: V) => number;
}>(REFLETS);

describe('R3 — 17. Les reflets d’un lieu', () => {
  it('au centre du lieu, la direction est celle du rayon réfléchi', () => {
    const d = f.directionBoiteHumalis([0, 2, 0], [0.6, 0, 0.8], [0, 2, 0], [10, 3, 10]);
    d.forEach((c, i) => expect(c).toBeCloseTo([0.6, 0, 0.8][i]!, 6));
  });

  it('près d’un mur, la direction vise le point du mur touché vu du centre', () => {
    // Point à 8 m à droite du centre, rayon vers la droite : il touche le mur x = 10 au même endroit que le point visé.
    const d = f.directionBoiteHumalis([8, 2, 0], [1, 0, 0], [0, 2, 0], [10, 3, 10]);
    d.forEach((c, i) => expect(c).toBeCloseTo([1, 0, 0][i]!, 6));
    // Rayon en biais depuis un point décalé : le point touché est (10, 2, 2), vu du centre (10, 0, 2) normalisé.
    const e = f.directionBoiteHumalis([8, 2, 0], [Math.SQRT1_2, 0, Math.SQRT1_2], [0, 2, 0], [10, 3, 10]);
    const l = Math.hypot(10, 2);
    e.forEach((c, i) => expect(c).toBeCloseTo([10 / l, 0, 2 / l][i]!, 5));
  });

  it('le poids : 1 au cœur du lieu, 0 dehors, un fondu sur le dernier dixième', () => {
    expect(f.poidsBoiteHumalis([0, 2, 0], [0, 2, 0], [10, 3, 10])).toBe(1);
    expect(f.poidsBoiteHumalis([11, 2, 0], [0, 2, 0], [10, 3, 10])).toBe(0);
    const bord = f.poidsBoiteHumalis([9.5, 2, 0], [0, 2, 0], [10, 3, 10]);
    expect(bord).toBeGreaterThan(0);
    expect(bord).toBeLessThan(1);
  });
});

import { versReflets } from '../src/cibles/commun/reflets.js';
import { versIndirecte } from '../src/cibles/commun/lumiere-indirecte.js';
import { GLSL_PIXELS, GLSL_PIXELS_R1 } from '../src/cibles/commun/nuanceurs.js';
import { MSL, MSL_MATIERE } from '../src/cibles/apple/jeux3d.js';
import { HLSL, HLSL_MATIERE } from '../src/cibles/windows/jeux3d.js';

describe('R3 — 18. Les programmes « reflets »', () => {
  const cas: [string, string, 'glsl' | 'msl' | 'hlsl'][] = [['GLSL', GLSL_PIXELS, 'glsl'], ['GLSL R1', GLSL_PIXELS_R1, 'glsl'], ['MSL', MSL, 'msl'], ['MSL R1', MSL_MATIERE, 'msl'], ['HLSL', HLSL, 'hlsl'], ['HLSL R1', HLSL_MATIERE, 'hlsl']];
  for (const [nom, source, langue] of cas) {
    it(`${nom} : le reflet du ciel passe par les lieux, seul ou avec la lumière indirecte`, () => {
      expect(source).not.toMatch(/refletsLieuxHumalis/);
      for (const v of [versReflets(source, langue), versReflets(versIndirecte(source, langue), langue)]) {
        expect(v).toMatch(/env = refletsLieuxHumalis\(env, /);
        expect(v).toMatch(/directionBoiteHumalis/);
      }
    });
  }
});
