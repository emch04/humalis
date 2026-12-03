// Le rendu réaliste, palier R3 : les nuanceurs de la lumière indirecte (phrase 67).
// - la lecture des sondes, écrite une fois, donne exactement la lumière cuite (même formule que lireSonde) ;
// - les programmes « indirecte » sont tirés des programmes d'avant (base, matière R1, haute dynamique R2) dans les
//   trois langues ; les programmes d'avant ne changent pas.
import { describe, it, expect } from 'vitest';
import { nuanceurEnJs } from '../src/cibles/commun/nuanceur-js.js';
import { SONDES, filtrerAccroche, versIndirecte } from '../src/cibles/commun/lumiere-indirecte.js';
import { GLSL_PIXELS, GLSL_PIXELS_R1 } from '../src/cibles/commun/nuanceurs.js';
import { GLSL_PIXELS_HD, GLSL_PIXELS_R1_HD } from '../src/cibles/commun/rendu-realiste.js';
import { MSL, MSL_MATIERE } from '../src/cibles/apple/jeux3d.js';
import { MSL_HD, MSL_MATIERE_HD } from '../src/cibles/apple/rendu-realiste.js';
import { HLSL, HLSL_MATIERE } from '../src/cibles/windows/jeux3d.js';
import { HLSL_HD, HLSL_MATIERE_HD } from '../src/cibles/windows/rendu-realiste.js';
import { lireSonde, type Grille } from '../src/ri/lumiere/cuisson.js';

type V = number[];

describe('R3 — 10. La lecture des sondes dans le nuanceur', () => {
  const f = nuanceurEnJs<{ coordSondesHumalis: (p: V, n: V, o: V, pas: number, t: V) => V; irradianceHumalis: (r: V, g: V, b: V, n: V) => V }>(SONDES);
  const grille: Grille = { origine: [-2, 0, 1], pas: 0.5, n: [4, 3, 2] };
  const total = 4 * 3 * 2;
  const sh = Float32Array.from({ length: total * 12 }, (_, i) => Math.sin(i * 1.7) * 0.6 + (i % 4 === 0 ? 0.8 : 0));

  /** Ce que fait la carte : filtrage linéaire d'une texture 3D aux centres des texels, bords bloqués. */
  function texture(c: number, uvw: V): V {
    const [nx, ny, nz] = grille.n;
    const f3 = [uvw[0]! * nx - 0.5, uvw[1]! * ny - 0.5, uvw[2]! * nz - 0.5];
    const r = [0, 0, 0, 0];
    for (let k = 0; k < 8; k++) {
      let poids = 1;
      const idx = [0, 1, 2].map((a) => {
        const n = grille.n[a]!;
        const b = Math.floor(f3[a]!);
        const t = f3[a]! - b;
        const haut = (k >> a) & 1;
        poids *= haut ? t : 1 - t;
        return Math.max(0, Math.min(n - 1, b + haut));
      });
      const s = (idx[2]! * ny + idx[1]!) * nx + idx[0]!;
      for (let q = 0; q < 4; q++) r[q]! += sh[s * 12 + c * 4 + q]! * poids;
    }
    return r;
  }

  it('la lumière lue par le nuanceur est celle de lireSonde (cuisson), partout, bords compris', () => {
    const points: [V, V][] = [
      [[-1.3, 0.4, 1.2], [0, 1, 0]],
      [[-0.1, 0.9, 1.4], [0.6, 0.8, 0]],
      [[-5, -3, 9], [0, 0, 1]],
      [[-1.75, 0.25, 1.25], [-0.36, 0.48, 0.8]],
    ];
    for (const [p, n] of points) {
      const uvw = f.coordSondesHumalis(p, n, grille.origine, grille.pas, grille.n);
      const e = f.irradianceHumalis(texture(0, uvw), texture(1, uvw), texture(2, uvw), n);
      const attendu = lireSonde(sh, grille, p[0]!, p[1]!, p[2]!, n[0]!, n[1]!, n[2]!);
      e.forEach((v, i) => expect(v).toBeCloseTo(attendu[i]!, 5));
    }
  });
});

describe('R3 — 11. Les programmes « indirecte »', () => {
  const programmes: [string, string, 'glsl' | 'msl' | 'hlsl'][] = [
    ['GLSL', GLSL_PIXELS, 'glsl'], ['GLSL R1', GLSL_PIXELS_R1, 'glsl'], ['GLSL HD', GLSL_PIXELS_HD, 'glsl'], ['GLSL R1 HD', GLSL_PIXELS_R1_HD, 'glsl'],
    ['MSL', MSL, 'msl'], ['MSL R1', MSL_MATIERE, 'msl'], ['MSL HD', MSL_HD, 'msl'], ['MSL R1 HD', MSL_MATIERE_HD, 'msl'],
    ['HLSL', HLSL, 'hlsl'], ['HLSL R1', HLSL_MATIERE, 'hlsl'], ['HLSL HD', HLSL_HD, 'hlsl'], ['HLSL R1 HD', HLSL_MATIERE_HD, 'hlsl'],
  ];

  for (const [nom, source, langue] of programmes) {
    it(`${nom} : la lumière des sondes remplace l’ambiance automatique, le ciel visible atténue son reflet`, () => {
      expect(source).not.toMatch(/Sondes|sondes/);
      const v = versIndirecte(source, langue);
      expect(v).toMatch(/irradianceHumalis\(/);
      expect(v).toMatch(/coordSondesHumalis\(/);
      expect(v).toMatch(/c = \((uAmbiante|l\.ambiante\.rgb|uAmbiante\.rgb) \+ irradianceSondes\) \* base/);
      expect(v).toMatch(/refletEnvironnementHumalis\(n, v, base, metal, rugosite, env\) \* cielSondes/);
      expect(v.match(/coordSondes = /g)).toHaveLength(1);
    });
  }

  it('GLSL : la précision des textures 3D est déclarée (obligatoire en GLSL ES 3.00)', () => {
    expect(versIndirecte(GLSL_PIXELS, 'glsl')).toMatch(/precision highp sampler3D;/);
  });

  it('un programme sans la ligne de l’ambiance est refusé clairement', () => {
    expect(() => versIndirecte('precision highp float;\nout vec4 sortie;\nvoid main() {}', 'glsl')).toThrow(/ambiance est introuvable/);
  });
});

describe('R3 — 12. Les points d’accroche', () => {
  it('filtrerAccroche garde, retire ou remplace les lignes marquées', () => {
    const s = ['a', '// @indirecte:debut', 'b', '// @indirecte:fin', 'c // @indirecte', 'd // @!indirecte', 'e'].join('\n');
    expect(filtrerAccroche(s, 'indirecte', false)).toBe('a\nd\ne');
    expect(filtrerAccroche(s, 'indirecte', true)).toBe('a\nb\nc\ne');
    expect(filtrerAccroche('x // @eau', 'indirecte', true)).toBe('x // @eau');
  });
});

import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';

describe('R3 — 13. Le web reçoit la lumière indirecte', () => {
  const scene = (lignes: string[]) =>
    programme('page "patio" :', '>titre "Patio"', '>scene 3d "patio" de 960 par 540 avec description "Un patio" :', '>>camera a 0, 2, 8 regardant 0, 1, 0', '>>plan a 0, 0, 0 de 12 par 12', ...lignes.map((l) => `>>${l}`));
  const web = (src: string) => genererProjetMoteur(compiler(src).application!, { nom: 'patio', source: 'patio.humalis' });
  const texte = (f: Map<string, string | Uint8Array>) => [...f.values()].filter((v): v is string => typeof v === 'string').join('\n');

  it('sans la phrase : aucune trace des sondes', () => {
    expect(texte(web(scene([])))).not.toMatch(/sondesIndirectes|@indirecte|uSondes|\.hlum/);
  });

  it('avec la phrase : la scène reçoit son .hlum, le moteur ses programmes « indirecte » et ses textures 3D', () => {
    const f = web(scene(['lumiere indirecte']));
    const page = texte(f);
    expect(page).toMatch(/indirecte: ["']\/lumiere\/scene-patio\.hlum["']/);
    const js3d = f.get('src/humalis/jeux3d.js') as string;
    expect(js3d).toMatch(/function sondesIndirectes\(m, adresse, redessiner\)/);
    expect(js3d).toMatch(/gl\.TEXTURE_3D/);
    expect(js3d).toMatch(/uSondesOrigine/);
    expect(js3d).not.toMatch(/@indirecte|@!realiste|@realiste/);
    expect(js3d).toContain(JSON.stringify(versIndirecte(GLSL_PIXELS, 'glsl')).slice(0, 60));
  });

  it('avec le rendu réaliste aussi : les variantes « haute dynamique » des programmes « indirecte »', () => {
    const js3d = web(scene(['rendu realiste', 'lumiere indirecte'])).get('src/humalis/jeux3d.js') as string;
    expect(js3d).toMatch(/const pixels = hd \?/);
    expect(js3d).toContain(JSON.stringify(versIndirecte(GLSL_PIXELS_HD, 'glsl')).slice(0, 60));
  });
});

import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { MSL_IND, MSL_HD_IND } from '../src/cibles/apple/jeux3d.js';

describe('R3 — 14. Apple reçoit la lumière indirecte', () => {
  const scene = (lignes: string[]) =>
    programme('page "patio" :', '>titre "Patio"', '>scene 3d "patio" de 960 par 540 avec description "Un patio" :', '>>camera a 0, 2, 8 regardant 0, 1, 0', '>>plan a 0, 0, 0 de 12 par 12', ...lignes.map((l) => `>>${l}`));
  const apple = (src: string) => genererProjetApple(compiler(src).application!, { nom: 'patio', source: 'patio.humalis' }).fichiers;
  const texte = (f: Map<string, string | Uint8Array>) => [...f.values()].filter((v): v is string => typeof v === 'string').join('\n');

  it('sans la phrase : aucune trace des sondes', () => {
    expect(texte(apple(scene([])))).not.toMatch(/SondesHumalis|@indirecte|activerIndirecte|\.hlum/);
  });

  it('avec la phrase : la scène reçoit son .hlum, le moteur ses bibliothèques « indirecte » et ses textures 3D', () => {
    const f = apple(scene(['lumiere indirecte']));
    expect(texte(f)).toMatch(/indirecte: "scene-patio\.hlum"/);
    const swift = [...f.entries()].find(([c]) => c.endsWith('Jeux3D.swift'))![1] as string;
    expect(swift).toMatch(/final class SondesHumalis/);
    expect(swift).toMatch(/textureType = \.type3D/);
    expect(swift).toMatch(/func activerIndirecte\(/);
    expect(swift).not.toMatch(/@indirecte|@!indirecte|@realiste/);
    expect(swift).toContain(JSON.stringify(MSL_IND).slice(0, 80));
  });

  it('avec le rendu réaliste aussi : la bibliothèque « haute dynamique » des sondes', () => {
    const f = apple(scene(['rendu realiste', 'lumiere indirecte']));
    const swift = [...f.entries()].find(([c]) => c.endsWith('Jeux3D.swift'))![1] as string;
    expect(swift).toContain(JSON.stringify(MSL_HD_IND).slice(0, 80));
  });
});
