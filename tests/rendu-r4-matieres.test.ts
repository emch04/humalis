// Le rendu réaliste, palier R4b : les matières fines (vernis, velours, translucidité), écrites une fois en WGSL dans
// la même fonction de matière que R1 (plan R4 § 8 : un seul modèle de matière), vérifiées en les exécutant.
import { describe, it, expect } from 'vitest';
import { nuanceurEnJs } from '../src/cibles/commun/nuanceur-js.js';
import { ECLAIRAGE, traduireNuanceur } from '../src/cibles/commun/nuanceurs.js';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { MATIERES_FINES, RUGOSITE_VERNIS } from '../src/cibles/commun/matieres-fines.js';

type V = number[];
const f = nuanceurEnJs<{
  lumiereHumalis: (n: V, v: V, l: V, couleur: V, base: V, metal: number, rugosite: number) => V;
  fresnelVernisHumalis: (nv: number, vernis: number) => number;
  vernisHumalis: (n: V, v: V, l: V, couleur: V, vernis: number, rugosite: number) => V;
  veloursHumalis: (n: V, v: V, l: V, couleur: V, teinte: V, rugosite: number) => V;
  translucideHumalis: (n: V, v: V, l: V, couleur: V, base: V, translucidite: number, epaisseur: number) => V;
  lumiereFineHumalis: (f0: V, f1: V, f2: V, f3: V, n: V, v: V, l: V, couleur: V, base: V, metal: number, rugosite: number) => V;
}>(ECLAIRAGE + MATIERES_FINES);

const norme = (a: V) => {
  const l = Math.hypot(...a);
  return a.map((x) => x / l);
};
const N = [0, 0, 1];
const BLANC = [1, 1, 1];
const RIEN = [0, 0, 0, 0];
/** Une direction de l'hémisphère au-dessus de n = z, par ses angles. */
const dir = (theta: number, phi = 0) => [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)];

describe('R4b — les matières fines en WGSL', () => {
  it('sans réglage fin, la matière est exactement celle de R1', () => {
    for (const [v, l] of [[dir(0.3), dir(0.8, 2)], [dir(1.2, 1), dir(0.1)]] as [V, V][]) {
      const avant = f.lumiereHumalis(N, v, l, BLANC, [0.6, 0.2, 0.1], 0.3, 0.5);
      const fine = f.lumiereFineHumalis(RIEN, RIEN, RIEN, RIEN, N, v, l, BLANC, [0.6, 0.2, 0.1], 0.3, 0.5);
      fine.forEach((x, i) => expect(x).toBeCloseTo(avant[i]!, 12));
    }
  });

  it('vernis : la couche du dessous reçoit ce que le vernis ne renvoie pas (énergie partagée)', () => {
    for (const nv of [0.05, 0.3, 0.7, 1]) {
      const fv = f.fresnelVernisHumalis(nv, 1);
      expect(fv).toBeGreaterThanOrEqual(0.04 - 1e-9);
      expect(fv).toBeLessThanOrEqual(1);
    }
    expect(f.fresnelVernisHumalis(1, 1)).toBeCloseTo(0.04, 6);
    expect(f.fresnelVernisHumalis(0.5, 0)).toBe(0);
    // Lumière reçue sur tout l'hémisphère, vue de face : le vernis n'ajoute presque rien à une surface blanche
    // (au plus ses 4 % de face), il ne crée pas d'énergie.
    const v = dir(0.2);
    let sans = 0, avec = 0;
    const pas = 48;
    for (let i = 0; i < pas; i++) {
      for (let j = 0; j < pas * 2; j++) {
        const theta = ((i + 0.5) / pas) * (Math.PI / 2), phi = ((j + 0.5) / (pas * 2)) * 2 * Math.PI;
        const dw = Math.sin(theta) * (Math.PI / 2 / pas) * (Math.PI / pas);
        const l = dir(theta, phi);
        sans += f.lumiereFineHumalis(RIEN, RIEN, RIEN, RIEN, N, v, l, BLANC, BLANC, 0, 0.5)[0]! * dw;
        avec += f.lumiereFineHumalis([1, RUGOSITE_VERNIS, 0, 0], RIEN, RIEN, RIEN, N, v, l, BLANC, BLANC, 0, 0.5)[0]! * dw;
      }
    }
    expect(avec).toBeLessThanOrEqual(sans + 0.05);
    expect(avec).toBeLessThanOrEqual(1.02);
  });

  it('vernis : un reflet net du soleil là où la base, rugueuse, n’en a pas', () => {
    const v = norme([0.5, 0, 1]), l = norme([-0.5, 0, 1]);
    const base = f.lumiereFineHumalis(RIEN, RIEN, RIEN, RIEN, N, v, l, BLANC, [0.5, 0.05, 0.05], 0, 0.8)[0]!;
    const verni = f.lumiereFineHumalis([1, RUGOSITE_VERNIS, 0, 0], RIEN, RIEN, RIEN, N, v, l, BLANC, [0.5, 0.05, 0.05], 0, 0.8)[0]!;
    expect(verni).toBeGreaterThan(base * 3);
  });

  it('velours : rien de face, le plus fort en rasant', () => {
    const teinte = [0.8, 0.4, 0.2];
    expect(f.veloursHumalis(N, N, N, BLANC, teinte, 0.5)[0]).toBeCloseTo(0, 9);
    // Le soleil d'en haut : vu en rasant, le bord du tissu s'éclaire (le demi-vecteur s'écarte de la normale).
    const rasant = f.veloursHumalis(N, dir(1.45), N, BLANC, teinte, 0.5)[0]!;
    const milieu = f.veloursHumalis(N, dir(0.6), N, BLANC, teinte, 0.5)[0]!;
    expect(rasant).toBeGreaterThan(milieu);
    expect(rasant).toBeGreaterThan(0);
    // Teinté par la couleur donnée.
    const c = f.veloursHumalis(N, dir(1.2), N, BLANC, teinte, 0.5);
    expect(c[1]! / c[0]!).toBeCloseTo(0.5, 6);
  });

  it('translucidité : la lumière de dos traverse ; rien sans le réglage', () => {
    const derriere = [0, 0, -1];
    const v = dir(0.1);
    expect(f.lumiereHumalis(N, v, derriere, BLANC, [0.4, 0.8, 0.3], 0, 0.6)[1]).toBe(0);
    const t = f.translucideHumalis(N, v, derriere, BLANC, [0.4, 0.8, 0.3], 0.6, 0.1);
    expect(t[1]!).toBeGreaterThan(0);
    expect(t[1]! / t[0]!).toBeCloseTo(2, 6);
    expect(f.translucideHumalis(N, v, derriere, BLANC, [0.4, 0.8, 0.3], 0, 0.1)).toEqual([0, 0, 0]);
    // Plus épais, moins de lumière.
    expect(f.translucideHumalis(N, v, derriere, BLANC, [0.4, 0.8, 0.3], 0.6, 0.8)[1]!).toBeLessThan(t[1]!);
    // De face, l'enveloppement adoucit le terminateur : un peu de lumière au-delà de 90°.
    expect(f.translucideHumalis(N, v, dir(1.75), BLANC, [0.4, 0.8, 0.3], 0.6, 0.1)[1]!).toBeGreaterThan(0);
  });
});

describe('R4b — les matières fines dans les trois langues', () => {
  it('se traduisent en GLSL, MSL et HLSL', () => {
    for (const langue of ['glsl', 'msl', 'hlsl'] as const) {
      const s = traduireNuanceur(ECLAIRAGE + MATIERES_FINES, langue);
      expect(s).toContain('lumiereFineHumalis');
      expect(s).not.toMatch(/\bvec3f\b|\bf32\b|\bfn\b/);
    }
  });
  const glslc = ['/opt/homebrew/bin/glslc', '/usr/local/bin/glslc'].find((c) => existsSync(c));
  it.skipIf(!glslc)('glslc accepte la traduction GLSL', () => {
    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'fines-'));
    const fichier = join(dossier, 'fines.frag');
    writeFileSync(fichier, `#version 310 es\nprecision highp float;\n${traduireNuanceur(ECLAIRAGE + MATIERES_FINES, 'glsl')}\nlayout(location = 0) out vec4 sortie;\nvoid main() {\n  vec4 z = vec4(0.0);\n  sortie = vec4(lumiereFineHumalis(z, z, z, z, vec3(0.0, 0.0, 1.0), vec3(0.0, 0.0, 1.0), vec3(0.0, 0.0, 1.0), vec3(1.0), vec3(0.5), 0.0, 0.5), 1.0);\n}\n`);
    execFileSync(glslc!, ['--target-env=opengl', '-c', fichier, '-o', join(dossier, 'fines.spv')], { stdio: 'pipe' });
  });
});

// ─── La variante « fines » des programmes de pixels (choix C11 : une seule variante) ───
import { ATMOSPHERE, GLSL_PIXELS, GLSL_PIXELS_R1 } from '../src/cibles/commun/nuanceurs.js';
import { REFLET_FIN, TAILLE_MATIERE_FINE, remplacementsFines, versFines, appliquerFines } from '../src/cibles/commun/matieres-fines.js';
import { GLSL_PIXELS_R1_HD } from '../src/cibles/commun/rendu-realiste.js';
import { versIndirecte } from '../src/cibles/commun/lumiere-indirecte.js';
import { versReflets } from '../src/cibles/commun/reflets.js';
import { versEcran } from '../src/cibles/commun/reflets-ecran.js';
import { MSL_MATIERE, MSL_MATIERE_HD } from '../src/cibles/apple/jeux3d.js';
import { HLSL_MATIERE, HLSL_MATIERE_HD } from '../src/cibles/windows/jeux3d.js';

describe('R4b — le reflet et l’ambiance des matières fines', () => {
  const g = nuanceurEnJs<{
    refletEnvironnementHumalis: (n: V, v: V, base: V, metal: number, rugosite: number, env: V) => V;
    refletFinHumalis: (f0: V, n: V, v: V, base: V, metal: number, rugosite: number, env: V, envVernis: V) => V;
    ambianteFineHumalis: (c: V, f1: V, f2: V) => V;
  }>(ECLAIRAGE + ATMOSPHERE + MATIERES_FINES + REFLET_FIN);
  it('sans vernis, le reflet est celui de R1 ; avec, la base cède au vernis ce qu’il renvoie', () => {
    const v = dir(0.4), base = [0.6, 0.1, 0.1], env = [0.3, 0.5, 0.9], envV = [1, 1, 1];
    const avant = g.refletEnvironnementHumalis(N, v, base, 0, 0.7, env);
    g.refletFinHumalis(RIEN, N, v, base, 0, 0.7, env, envV).forEach((x, i) => expect(x).toBeCloseTo(avant[i]!, 12));
    const fv = f.fresnelVernisHumalis(Math.cos(0.4), 1);
    const verni = g.refletFinHumalis([1, RUGOSITE_VERNIS, 0, 0], N, v, base, 0, 0.7, env, envV);
    verni.forEach((x, i) => expect(x).toBeCloseTo(avant[i]! * (1 - fv) + envV[i]! * fv, 9));
  });
  it('sans velours ni translucidité, aucune ambiance de plus', () => {
    expect(g.ambianteFineHumalis([0.2, 0.3, 0.4], RIEN, RIEN)).toEqual([0, 0, 0]);
    expect(g.ambianteFineHumalis([0.2, 0.3, 0.4], RIEN, [1, 0.1, 0, 0])[1]).toBeGreaterThan(0);
  });
});

describe('R4b — la variante « fines » de chaque programme « matière »', () => {
  const glsl: [string, string][] = [
    ['R1', GLSL_PIXELS_R1], ['R1 HD', GLSL_PIXELS_R1_HD],
    ['R1 indirecte', versIndirecte(GLSL_PIXELS_R1, 'glsl')], ['R1 HD indirecte', versIndirecte(GLSL_PIXELS_R1_HD, 'glsl')],
    ['R1 lieux', versReflets(GLSL_PIXELS_R1, 'glsl')], ['R1 indirecte lieux', versReflets(versIndirecte(GLSL_PIXELS_R1, 'glsl'), 'glsl')],
    ['R1 HD lieux', versReflets(GLSL_PIXELS_R1_HD, 'glsl')], ['R1 HD indirecte lieux', versReflets(versIndirecte(GLSL_PIXELS_R1_HD, 'glsl'), 'glsl')],
    ['R1 HD lieux écran', versEcran(versReflets(GLSL_PIXELS_R1_HD, 'glsl'), 'glsl')],
    ['R1 HD indirecte lieux écran', versEcran(versReflets(versIndirecte(GLSL_PIXELS_R1_HD, 'glsl'), 'glsl'), 'glsl')],
  ];
  const deriver = (s: string, l: 'msl' | 'hlsl', hd: string): [string, string][] => [
    ['R1', s], ['R1 HD', hd], ['R1 indirecte', versIndirecte(s, l)], ['R1 HD indirecte', versIndirecte(hd, l)],
    ['R1 lieux', versReflets(s, l)], ['R1 HD indirecte lieux', versReflets(versIndirecte(hd, l), l)],
    ['R1 HD lieux écran', versEcran(versReflets(hd, l), l)], ['R1 HD indirecte lieux écran', versEcran(versReflets(versIndirecte(hd, l), l), l)],
  ];
  const msl = deriver(MSL_MATIERE, 'msl', MSL_MATIERE_HD);
  const hlsl = deriver(HLSL_MATIERE, 'hlsl', HLSL_MATIERE_HD);
  const toutes = [...glsl.map(([n, s]) => ['glsl', n, s] as const), ...msl.map(([n, s]) => ['msl', n, s] as const), ...hlsl.map(([n, s]) => ['hlsl', n, s] as const)];

  for (const [langue, nom, source] of toutes) {
    it(`${langue} ${nom} : les deux lumières, le reflet et l’ambiance passent par la matière fine`, () => {
      const s = versFines(source, langue);
      const m = langue === 'msl' ? 'matiere' : 'uMatiere';
      expect(s.match(/c \+= lumiereFineHumalis\(/g)).toHaveLength(2);
      expect(s).not.toMatch(/c \+= lumiereHumalis\(/);
      expect(s).toContain(`lumiereFineHumalis(${m}[12], ${m}[13], ${m}[14], ${m}[15], `);
      expect(s).not.toMatch(/refletEnvironnementHumalis\(n, v, base, metal, rugosite, env\)/);
      expect(s).toMatch(/refletFinHumalis\(/);
      expect(s).toMatch(/envVernis = /);
      expect(s).toMatch(/ambianteFineHumalis\(c, /);
      if (langue !== 'msl') expect(s).toContain(`uMatiere[${TAILLE_MATIERE_FINE}];`);
      if (nom.includes('lieux')) expect(s).toMatch(/envVernis = refletsLieuxHumalis\(envVernis, /);
      // Le moteur applique les mêmes remplacements à l'exécution (sans vérification) : même résultat.
      expect(appliquerFines(source, remplacementsFines(langue))).toBe(s);
    });
  }

  it('un programme sans matière R1 est refusé clairement', () => {
    expect(() => versFines(GLSL_PIXELS, 'glsl')).toThrow(/matière fine/);
  });

  const glslc = ['/opt/homebrew/bin/glslc', '/usr/local/bin/glslc'].find((c) => existsSync(c));
  it.skipIf(!glslc)('glslc accepte chaque variante « fines » (GLSL, et HLSL par son frontal)', () => {
    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'fines-var-'));
    glsl.forEach(([, s], i) => {
      const fichier = join(dossier, `g${i}.frag`);
      writeFileSync(fichier, versFines(s, 'glsl').replace('#version 300 es', '#version 310 es'));
      execFileSync(glslc!, ['--target-env=opengl', '-fauto-map-locations', '-fauto-bind-uniforms', '-c', fichier, '-o', join(dossier, `g${i}.spv`)], { stdio: 'pipe' });
    });
    hlsl.forEach(([, s], i) => {
      const fichier = join(dossier, `h${i}.hlsl`);
      writeFileSync(fichier, versFines(s, 'hlsl'));
      execFileSync(glslc!, ['-x', 'hlsl', '-fshader-stage=frag', '-fentry-point=pixelsHumalis', '-c', fichier, '-o', join(dossier, `h${i}.spv`)], { stdio: 'pipe' });
    });
  }, 60000);

  const swift = process.platform === 'darwin' && (() => { try { execFileSync('xcrun', ['--find', 'swift'], { stdio: 'pipe' }); return true; } catch { return false; } })();
  it.skipIf(!swift)('Metal compile chaque variante « fines » (makeLibrary sur ce Mac)', () => {
    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'fines-msl-'));
    const fichiers = msl.map(([, s], i) => { const p = join(dossier, `m${i}.metal`); writeFileSync(p, versFines(s, 'msl')); return p; });
    const script = join(dossier, 'compiler.swift');
    writeFileSync(script, [
      'import Metal',
      'import Foundation',
      'let appareil = MTLCreateSystemDefaultDevice()!',
      'for chemin in CommandLine.arguments.dropFirst() {',
      '  let source = try! String(contentsOfFile: chemin, encoding: .utf8)',
      '  do { let bib = try appareil.makeLibrary(source: source, options: nil); _ = bib.makeFunction(name: "pixelsHumalis")! }',
      '  catch { print("\\(chemin) : \\(error)"); exit(1) }',
      '}',
      'print("ok")',
    ].join('\n'));
    expect(execFileSync('xcrun', ['swift', script, ...fichiers], { stdio: 'pipe', timeout: 180000 }).toString()).toMatch(/ok/);
  }, 200000);
});
