// Le rendu réaliste, palier R4d : le vent (phrase 72, choix C16 à C18), écrit une fois en WGSL et vérifié en l'exécutant.
import { describe, it, expect } from 'vitest';
import { nuanceurEnJs } from '../src/cibles/commun/nuanceur-js.js';
import { traduireNuanceur } from '../src/cibles/commun/nuanceurs.js';
import { VENT } from '../src/cibles/commun/vent.js';

type V = number[];
const f = nuanceurEnJs<{ ventHumalis: (position: V, ancre: V, hauteur: number, plie: number, temps: number, vent: V) => V; normaleVentHumalis: (n: V, d: V, taille: number) => V }>(VENT);
const longueur = (d: V) => Math.hypot(...d);
const EST = [1, 0];

describe('R4d — le vent en WGSL', () => {
  it('rien sans vent, rien au pied du modèle, rien là où la peinture dit de ne pas plier', () => {
    expect(longueur(f.ventHumalis([0, 5, 0], [0, 0, 0], 1, -1, 3.2, [1, 0, 0, 8]))).toBe(0);
    expect(longueur(f.ventHumalis([0, 0, 0], [0, 0, 0], 0, -1, 3.2, [1, 0, 1.5, 8]))).toBeCloseTo(0, 12);
    expect(longueur(f.ventHumalis([0, 8, 0], [0, 0, 0], 1, 0, 3.2, [1, 0, 1.5, 8]))).toBeCloseTo(0, 12);
  });
  it('la cime plie plus que le milieu (hauteur relative au carré) et dans le sens du vent, en moyenne', () => {
    let cime = 0, milieu = 0, sens = 0;
    for (let t = 0; t < 40; t += 0.37) {
      const c = f.ventHumalis([0, 8, 0], [2, 0, 3], 1, -1, t, [EST[0]!, EST[1]!, 1, 8]);
      cime += longueur(c);
      milieu += longueur(f.ventHumalis([0, 4, 0], [2, 0, 3], 0.5, -1, t, [EST[0]!, EST[1]!, 1, 8]));
      sens += c[0]!;
    }
    expect(cime).toBeGreaterThan(milieu * 2.5);
    expect(sens).toBeGreaterThan(0);
  });
  it('borné : même en tempête, la cime ne s’écarte pas de plus d’un quart de la hauteur du modèle', () => {
    for (let t = 0; t < 60; t += 0.13) {
      for (const plie of [-1, 1]) {
        const d = f.ventHumalis([1, 8, 1], [t, 0, -t], 1, plie, t, [0.6, 0.8, 2, 8]);
        expect(longueur(d)).toBeLessThanOrEqual(8 * 0.25);
      }
    }
  });
  it('deux arbres voisins ne bougent pas ensemble (la phase vient de leur place)', () => {
    const a = f.ventHumalis([0, 8, 0], [0, 0, 0], 1, -1, 5, [1, 0, 1, 8]);
    const b = f.ventHumalis([0, 8, 0], [3, 0, 4], 1, -1, 5, [1, 0, 1, 8]);
    expect(Math.abs(a[0]! - b[0]!)).toBeGreaterThan(1e-3);
  });
  it('la normale penche avec le feuillage, et reste unitaire', () => {
    const n = f.normaleVentHumalis([0, 1, 0], [0.8, 0, 0], 8);
    expect(longueur(n)).toBeCloseTo(1, 9);
    expect(n[0]!).toBeGreaterThan(0);
    expect(f.normaleVentHumalis([0, 1, 0], [0, 0, 0], 8)).toEqual([0, 1, 0]);
  });
  it('se traduit en GLSL, MSL et HLSL', () => {
    for (const langue of ['glsl', 'msl', 'hlsl'] as const) expect(traduireNuanceur(VENT, langue)).toContain('ventHumalis');
  });
});
