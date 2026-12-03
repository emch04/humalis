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
  it('borné : même en tempête, la cime ne s’écarte pas de plus de 30 % de la hauteur du modèle', () => {
    for (let t = 0; t < 60; t += 0.13) {
      for (const plie of [-1, 1]) {
        const d = f.ventHumalis([1, 8, 1], [t, 0, -t], 1, plie, t, [0.6, 0.8, 2, 8]);
        expect(longueur(d)).toBeLessThanOrEqual(8 * 0.3);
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

// ─── La variante « vent » des programmes de sommets (modèles avec feuillage, ombres comprises : choix C18) ───
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { GLSL_OMBRE_SOMMETS, GLSL_OMBRE_SOMMETS_DECOUPE, GLSL_OMBRE_SOMMETS_INSTANCES, GLSL_OMBRE_SOMMETS_INSTANCES_DECOUPE, GLSL_SOMMETS, GLSL_SOMMETS_INSTANCES, GLSL_SOMMETS_INSTANCES_R1, GLSL_SOMMETS_R1 } from '../src/cibles/commun/nuanceurs.js';
import { VENT_MODELE, remplacementsVent, versVent } from '../src/cibles/commun/vent.js';
import { appliquerFines } from '../src/cibles/commun/matieres-fines.js';

describe('R4d — le vent d’un modèle', () => {
  const g = nuanceurEnJs<{ ventModeleHumalis: (p: V, ancre: V, echelle: number, yModele: number, plie: number, vent: V, boite: V) => V }>(VENT + VENT_MODELE);
  it('la hauteur relative vient de la boîte du modèle, la peinture ne compte que si le modèle en a', () => {
    const vent = [1, 0, 1, 0];
    const pied = g.ventModeleHumalis([0, 0, 0], [0, 0, 0], 1, 0, 0.9, vent, [3, 0, 8, 0]);
    expect(Math.hypot(...pied)).toBeCloseTo(0, 12);
    // Peint à 0 (ne plie pas) : rien, même à la cime ; sans peinture, la cime plie.
    expect(Math.hypot(...g.ventModeleHumalis([0, 8, 0], [0, 0, 0], 1, 8, 0, vent, [3, 0, 8, 1]))).toBeCloseTo(0, 12);
    expect(Math.hypot(...g.ventModeleHumalis([0, 8, 0], [0, 0, 0], 1, 8, 0, vent, [3, 0, 8, 0]))).toBeGreaterThan(0.05);
    // À l'échelle 2, le même modèle plie deux fois plus loin.
    const a = g.ventModeleHumalis([0, 8, 0], [0, 0, 0], 1, 8, -1, vent, [3, 0, 8, 0]);
    const b = g.ventModeleHumalis([0, 8, 0], [0, 0, 0], 2, 8, -1, vent, [3, 0, 8, 0]);
    expect(b[0]! / a[0]!).toBeCloseTo(2, 9);
  });
});

describe('R4d — la variante « vent » des programmes de sommets', () => {
  const programmes: [string, string][] = [
    ['formes', GLSL_SOMMETS], ['instances', GLSL_SOMMETS_INSTANCES], ['formes R1', GLSL_SOMMETS_R1], ['instances R1', GLSL_SOMMETS_INSTANCES_R1],
    ['ombre', GLSL_OMBRE_SOMMETS], ['ombre instances', GLSL_OMBRE_SOMMETS_INSTANCES], ['ombre découpe', GLSL_OMBRE_SOMMETS_DECOUPE], ['ombre instances découpe', GLSL_OMBRE_SOMMETS_INSTANCES_DECOUPE],
  ];
  for (const [nom, source] of programmes) {
    it(`${nom} : la place plie au vent (et la normale avec elle), comme le moteur l’applique`, () => {
      const s = versVent(source, 'glsl');
      expect(s).toMatch(/ventModeleHumalis\(/);
      expect(s).toMatch(/layout\(location = 9\) in float aPlie;/);
      if (!nom.startsWith('ombre')) expect(s).toMatch(/normaleVentHumalis\(/);
      expect(appliquerFines(source, remplacementsVent('glsl'))).toBe(s);
    });
  }
  it('un programme sans place à plier est refusé clairement', () => {
    expect(() => versVent('#version 300 es\nuniform mat4 uModele;\nvoid main() {}\n', 'glsl')).toThrow(/vent/);
  });
  const glslc = ['/opt/homebrew/bin/glslc', '/usr/local/bin/glslc'].find((c) => existsSync(c));
  it.skipIf(!glslc)('glslc accepte chaque programme de sommets « vent »', () => {
    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'vent-'));
    programmes.forEach(([, s], i) => {
      const f = join(dossier, `v${i}.vert`);
      writeFileSync(f, versVent(s, 'glsl').replace('#version 300 es', '#version 310 es'));
      execFileSync(glslc!, ['--target-env=opengl', '-fauto-map-locations', '-fauto-bind-uniforms', '-c', f, '-o', join(dossier, `v${i}.spv`)], { stdio: 'pipe' });
    });
  }, 60000);
});

import { GLSL_EAU_PIXELS_HD_VENT, GLSL_EAU_PIXELS_VENT, GLSL_EAU_SOMMETS_VENT, angleVentEau } from '../src/cibles/commun/eau.js';
describe('R4d — les vagues suivent le vent (choix C16)', () => {
  it('l’angle tourne la vague principale (0,8 ; 0,6) vers le vent ; sans rotation, rien ne change', () => {
    const [c, s] = angleVentEau(0.8, 0.6);
    expect(c).toBeCloseTo(1, 12);
    expect(s).toBeCloseTo(0, 12);
    const [c2, s2] = angleVentEau(-0.6, 0.8);
    expect(0.8 * c2 - 0.6 * s2).toBeCloseTo(-0.6, 9);
    expect(0.8 * s2 + 0.6 * c2).toBeCloseTo(0.8, 9);
  });
  it('les programmes de l’eau au vent tournent le plan, le déplacement et la normale', () => {
    expect(GLSL_EAU_SOMMETS_VENT).toMatch(/vec2 qVent = vec2\(uVentEau\.x \* p\.xz\.x/);
    expect(GLSL_EAU_SOMMETS_VENT).toMatch(/uniform vec2 uVentEau;/);
    expect(GLSL_EAU_PIXELS_VENT).toMatch(/vec3 n = normalize\(vec3\(uVentEau\.x \* n0\.x/);
    expect(GLSL_EAU_PIXELS_HD_VENT).toMatch(/normaleVaguesHumalis\(vec2\(uVentEau/);
  });
  const glslc = ['/opt/homebrew/bin/glslc', '/usr/local/bin/glslc'].find((c) => existsSync(c));
  it.skipIf(!glslc)('glslc accepte l’eau au vent', () => {
    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'eau-vent-'));
    for (const [nom, source] of [['s.vert', GLSL_EAU_SOMMETS_VENT], ['p.frag', GLSL_EAU_PIXELS_VENT], ['h.frag', GLSL_EAU_PIXELS_HD_VENT]] as const) {
      const f = join(dossier, nom);
      writeFileSync(f, source.replace('#version 300 es', '#version 310 es'));
      execFileSync(glslc!, ['--target-env=opengl', '-fauto-map-locations', '-fauto-bind-uniforms', '-c', f, '-o', join(dossier, `${nom}.spv`)], { stdio: 'pipe' });
    }
  });
});
