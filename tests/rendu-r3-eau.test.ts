// Le rendu réaliste, palier R3 : l'eau (phrase 69). Les vagues (somme de vagues de Gerstner) et la couleur de l'eau
// sont écrites une fois dans le sous-ensemble de WGSL ; on les vérifie en les exécutant.
import { describe, it, expect } from 'vitest';
import { nuanceurEnJs } from '../src/cibles/commun/nuanceur-js.js';
import { EAU, AMPLITUDE_VAGUES } from '../src/cibles/commun/eau.js';

type V = number[];
const f = nuanceurEnJs<{
  deplacementVaguesHumalis: (p: V, temps: number, force: number) => V;
  normaleVaguesHumalis: (p: V, temps: number, force: number) => V;
  fresnelEauHumalis: (cosinus: number) => number;
  couleurEauHumalis: (fond: V, profonde: V, epaisseur: number) => V;
  ecumeHumalis: (epaisseur: number, crete: number) => number;
}>(EAU);

describe('R3 — 15. Les vagues de l’eau', () => {
  it('« vagues 0 » : une eau immobile, un miroir', () => {
    for (const t of [0, 1.7, 30]) {
      expect(f.deplacementVaguesHumalis([3, -2], t, 0)).toEqual([0, 0, 0]);
      const n = f.normaleVaguesHumalis([3, -2], t, 0);
      expect(n[0]).toBeCloseTo(0, 9);
      expect(n[1]).toBeCloseTo(1, 9);
      expect(n[2]).toBeCloseTo(0, 9);
    }
  });

  it('la hauteur des vagues reste sous AMPLITUDE_VAGUES × force', () => {
    for (const force of [0.1, 0.3, 1]) {
      let max = 0;
      for (let i = 0; i < 400; i++) {
        const d = f.deplacementVaguesHumalis([Math.sin(i) * 50, Math.cos(i * 1.3) * 50], i * 0.13, force);
        max = Math.max(max, Math.abs(d[1]!));
      }
      expect(max).toBeLessThanOrEqual(AMPLITUDE_VAGUES * force + 1e-9);
      expect(max).toBeGreaterThan(AMPLITUDE_VAGUES * force * 0.3);
    }
  });

  it('la normale est celle de la surface déplacée (dérivée numérique)', () => {
    const surface = (x: number, z: number, t: number, force: number) => {
      const d = f.deplacementVaguesHumalis([x, z], t, force);
      return [x + d[0]!, d[1]!, z + d[2]!];
    };
    for (const [x, z, t] of [[1.2, 3.4, 0.5], [-7, 2, 3.1], [10, -4, 12]] as const) {
      const e = 1e-4;
      const a = surface(x, z, t, 0.6), dx = surface(x + e, z, t, 0.6), dz = surface(x, z + e, t, 0.6);
      const u = [dx[0]! - a[0]!, dx[1]! - a[1]!, dx[2]! - a[2]!];
      const v = [dz[0]! - a[0]!, dz[1]! - a[1]!, dz[2]! - a[2]!];
      let n = [v[1]! * u[2]! - v[2]! * u[1]!, v[2]! * u[0]! - v[0]! * u[2]!, v[0]! * u[1]! - v[1]! * u[0]!];
      const l = Math.hypot(n[0]!, n[1]!, n[2]!);
      n = n.map((c) => c / l);
      const calc = f.normaleVaguesHumalis([x, z], t, 0.6);
      calc.forEach((c, i) => expect(c).toBeCloseTo(n[i]!, 3));
    }
  });

  it('Fresnel de l’eau : 0,02 de face, 1 en rasant', () => {
    expect(f.fresnelEauHumalis(1)).toBeCloseTo(0.02, 2);
    expect(f.fresnelEauHumalis(0)).toBeCloseTo(1, 6);
  });

  it('la couleur selon l’épaisseur : le fond près du bord, la couleur profonde au large ; l’écume au contact', () => {
    const fond = [0.8, 0.7, 0.5], profonde = [0.05, 0.2, 0.25];
    expect(f.couleurEauHumalis(fond, profonde, 0)).toEqual(fond);
    f.couleurEauHumalis(fond, profonde, 50).forEach((c, i) => expect(c).toBeCloseTo(profonde[i]!, 2));
    expect(f.ecumeHumalis(0.01, 0)).toBeGreaterThan(0.5);
    expect(f.ecumeHumalis(3, 0)).toBe(0);
  });
});
