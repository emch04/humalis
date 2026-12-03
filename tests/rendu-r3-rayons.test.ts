// Le rendu réaliste, palier R3 : les rayons du soleil dans le brouillard (phrase 70). La diffusion (Henyey–Greenstein),
// la densité tirée des bornes du brouillard et la marche le long du rayon sont écrites une fois en WGSL ; on les
// vérifie en les exécutant.
import { describe, it, expect } from 'vitest';
import { nuanceurEnJs } from '../src/cibles/commun/nuanceur-js.js';
import { RAYONS, PAS_RAYONS, ANISOTROPIE_RAYONS } from '../src/cibles/commun/rayons.js';

const f = nuanceurEnJs<{
  phaseRayonsHumalis: (cosTheta: number, g: number) => number;
  densiteBrouillardHumalis: (debut: number, fin: number) => number;
  diffusionPasHumalis: (visible: number, phase: number, densite: number, longueur: number, transmission: number) => number;
  tramageRayonsHumalis: (x: number, y: number, image: number) => number;
}>(RAYONS);

describe('R3 — 16. Les rayons du soleil', () => {
  it('la phase de Henyey–Greenstein : somme 1 sur la sphère, plus forte face au soleil', () => {
    let somme = 0;
    const n = 2000;
    for (let i = 0; i < n; i++) {
      const c = -1 + (2 * (i + 0.5)) / n;
      somme += f.phaseRayonsHumalis(c, ANISOTROPIE_RAYONS) * 2 * Math.PI * (2 / n);
    }
    expect(somme).toBeCloseTo(1, 2);
    expect(f.phaseRayonsHumalis(1, ANISOTROPIE_RAYONS)).toBeGreaterThan(f.phaseRayonsHumalis(-1, ANISOTROPIE_RAYONS) * 10);
    expect(f.phaseRayonsHumalis(0.3, 0)).toBeCloseTo(1 / (4 * Math.PI), 6);
  });

  it('la densité : un brouillard plus proche est plus dense ; nulle sans brouillard', () => {
    expect(f.densiteBrouillardHumalis(20, 160)).toBeGreaterThan(f.densiteBrouillardHumalis(40, 400));
    expect(f.densiteBrouillardHumalis(50, 50)).toBe(0);
  });

  it('un pas dans l’ombre n’ajoute rien ; un pas au soleil ajoute la lumière diffusée, atténuée', () => {
    expect(f.diffusionPasHumalis(0, 0.2, 0.05, 1, 1)).toBe(0);
    expect(f.diffusionPasHumalis(1, 0.2, 0.05, 1, 0.5)).toBeCloseTo(0.2 * 0.05 * 1 * 0.5, 9);
  });

  it('le tramage décale le départ de chaque pixel entre 0 et 1, et change à chaque image', () => {
    const a = f.tramageRayonsHumalis(10, 7, 0), b = f.tramageRayonsHumalis(10, 7, 1);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(1);
    expect(a).not.toBe(b);
    expect(PAS_RAYONS).toBe(24);
  });
});
