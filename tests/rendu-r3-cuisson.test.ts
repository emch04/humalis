// Le rendu réaliste, palier R3 : la lumière indirecte calculée à la compilation (phrase 67).
// - le sous-ensemble de WGSL des nuanceurs, exécuté en JavaScript (le ciel cuit est celui que dessine la carte) ;
// - l'arbre de boîtes et le lancer de rayons, écrits à la main ;
// - la cuisson des sondes sur des cas dont on connaît la réponse ;
// - le fichier .hlum.
import { describe, it, expect } from 'vitest';
import { nuanceurEnJs } from '../src/cibles/commun/nuanceur-js.js';
import { ATMOSPHERE, ECLAIRAGE } from '../src/cibles/commun/nuanceurs.js';
import { REALISTE } from '../src/cibles/commun/rendu-realiste.js';

type F = (...a: unknown[]) => number & number[];

describe('R3 — 5. Le sous-ensemble de WGSL exécuté en JavaScript', () => {
  const f = nuanceurEnJs<Record<string, F>>(ECLAIRAGE + ATMOSPHERE);

  it('les fonctions de la lumière donnent les valeurs calculées à la main', () => {
    expect(f.ggxHumalis!(1, 0.5)).toBeCloseTo(0.25 / (Math.PI * 0.0625), 6);
    const fini = f.finirHumalis!([1, 1, 1]) as unknown as number[];
    for (const c of fini) expect(c).toBeCloseTo(Math.pow(0.5, 0.4545454), 6);
    expect(f.attenuationHumalis!(10, 10)).toBe(0);
    expect(f.brouillardHumalis!([1, 0, 0], 50, 0, 100, [0, 0, 1])).toEqual([0.5, 0, 0.5]);
  });

  it('le ciel physique : zénith de midi, soleil au zénith, sans nuages (formule refaite à la main)', () => {
    const c = f.cielPhysiqueHumalis!([0, 1, 0], [0, 1, 0], 0) as unknown as number[];
    // hauteur 1 → courbe 0 : zénith pur (jour = 1, soir = 0), plus halo et disque du soleil (cosTheta = 1).
    const jour = 1;
    const soir = Math.max(0, Math.min(1, 1 - Math.abs(1 - 0.04) / 0.26));
    expect(soir).toBe(0);
    const halo = 1 * (0.25 + 0.65 * soir) * 1;
    const disque = 6 * 1;
    const teinte = [1.0, 0.96, 0.88];
    const zenith = [0.11, 0.32, 0.82];
    c.forEach((v, i) => expect(v).toBeCloseTo(zenith[i]! * jour + teinte[i]! * (halo + disque), 5));
  });

  it('les nuages et le « var » réaffecté dans un « if » (resultat = mix(…))', () => {
    const sans = f.cielPhysiqueHumalis!([0.3, 0.8, 0.2], [0.5, 0.5, 0], 0) as unknown as number[];
    const avec = f.cielPhysiqueHumalis!([0.3, 0.8, 0.2], [0.5, 0.5, 0], 1) as unknown as number[];
    expect(avec).not.toEqual(sans);
    for (const v of avec) expect(Number.isFinite(v)).toBe(true);
  });

  it('les fonctions de R2 : composantes, « var » réaffecté, cross', () => {
    const r = nuanceurEnJs<Record<string, F>>(REALISTE);
    expect(r.luminanceHumalis!([1, 1, 1])).toBeCloseTo(1, 6);
    const n = r.normaleProfondeurHumalis!([0, 0, -1], [-1, 0, -1], [1, 0, -1], [0, -1, -1], [0, 1, -1]) as unknown as number[];
    expect(n).toEqual([0, 0, 1]);
  });

  it('boucles, tableaux locaux, composantes affectées, entiers', () => {
    const g = nuanceurEnJs<Record<string, F>>(`
fn sommeHumalis(n: i32) -> f32 {
  var s: f32 = 0.0;
  for (var i: i32 = 0; i < n; i = i + 1) {
    s += f32(i);
  }
  return s;
}
fn pileHumalis() -> i32 {
  var pile: array<i32, 4>;
  var haut: i32 = 0;
  pile[haut] = 7;
  haut += 1;
  pile[haut] = 9;
  var total: i32 = 0;
  loop {
    if (haut < 0) { break; }
    total = total + pile[haut];
    haut -= 1;
  }
  return total + 7 / 2;
}
fn composanteHumalis() -> vec3f {
  var v: vec3f = vec3f(1.0);
  v.y = 5.0;
  v.x += 2.0;
  return v;
}
`);
    expect(g.sommeHumalis!(5)).toBe(10);
    expect(g.pileHumalis!()).toBe(16 + 3);
    expect(g.composanteHumalis!()).toEqual([3, 5, 1]);
  });
});
