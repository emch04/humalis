// Le rendu réaliste, palier R3 : les reflets à l'écran (phrase 68 avec « rendu realiste », ordinateur : choix C4).
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { nuanceurEnJs } from '../src/cibles/commun/nuanceur-js.js';
import { ECRAN, versEcran, glslEcran } from '../src/cibles/commun/reflets-ecran.js';
import { versReflets } from '../src/cibles/commun/reflets.js';
import { versIndirecte } from '../src/cibles/commun/lumiere-indirecte.js';
import { GLSL_PIXELS_HD, GLSL_PIXELS_R1_HD } from '../src/cibles/commun/rendu-realiste.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';

type V = number[];

describe('R3 — reflets à l’écran : les fonctions communes', () => {
  const f = nuanceurEnJs<{ composerEcranHumalis: (c: V, t: V, p: V, tr: V, k: number) => V; fonduBordsEcranHumalis: (uv: V) => number; fonduRugositeEcranHumalis: (r: number) => number; fonduDirectionEcranHumalis: (r: V) => number }>(ECRAN);
  it('sans confiance, l’image ne change pas ; avec, le terme du lieu est remplacé par ce que l’écran trouve', () => {
    expect(f.composerEcranHumalis([0.5, 0.4, 0.3], [0.1, 0.1, 0.1], [0.8, 0.8, 0.8], [1, 0, 0], 0)).toEqual([0.5, 0.4, 0.3]);
    const r = f.composerEcranHumalis([0.5, 0.4, 0.3], [0.1, 0.1, 0.1], [0.8, 0.8, 0.8], [1, 0, 0], 1);
    [0.5 - 0.1 + 0.8, 0.4 - 0.1, 0.3 - 0.1].forEach((v, i) => expect(r[i]).toBeCloseTo(v, 6));
  });
  it('fondus : bords de l’image, rugosité (rien au-delà de 0,6), rayons qui reviennent vers la caméra', () => {
    expect(f.fonduBordsEcranHumalis([0.5, 0.5])).toBe(1);
    expect(f.fonduBordsEcranHumalis([0, 0.5])).toBe(0);
    expect(f.fonduRugositeEcranHumalis(0.05)).toBe(1);
    expect(f.fonduRugositeEcranHumalis(0.6)).toBe(0);
    expect(f.fonduDirectionEcranHumalis([0, 0, -1])).toBe(1);
    expect(f.fonduDirectionEcranHumalis([0, 0, 1])).toBe(0);
  });
});

describe('R3 — reflets à l’écran : les programmes « écran »', () => {
  const variantes: [string, string][] = [
    ['HD + lieux', versReflets(GLSL_PIXELS_HD, 'glsl')],
    ['R1 HD + lieux', versReflets(GLSL_PIXELS_R1_HD, 'glsl')],
    ['HD + indirecte + lieux', versReflets(versIndirecte(GLSL_PIXELS_HD, 'glsl'), 'glsl')],
    ['R1 HD + indirecte + lieux', versReflets(versIndirecte(GLSL_PIXELS_R1_HD, 'glsl'), 'glsl')],
  ];
  for (const [nom, source] of variantes) {
    it(`${nom} : trois sorties, le terme ajouté une fois, le poids pour une lumière de 1`, () => {
      const e = versEcran(source, 'glsl');
      expect(e).toMatch(/layout\(location = 2\) out vec4 sortiePoids;/);
      expect(e.match(/c \+= termeReflet/g)).toHaveLength(1);
      expect(e).toMatch(/poidsReflet = refletEnvironnementHumalis\(n, v, base, metal, rugosite, vec3\(1\.0\)\)/);
      expect(e).toMatch(/sortieTerme = vec4\(termeReflet \* transmisEcran, rugosite\);/);
      if (nom.includes('indirecte')) expect(e).toMatch(/termeReflet = refletEnvironnementHumalis\(n, v, base, metal, rugosite, env\) \* cielSondes/);
    });
  }

  const glslc = ['/opt/homebrew/bin/glslc', '/usr/local/bin/glslc'].find((c) => existsSync(c));
  it.skipIf(!glslc)('glslc accepte les programmes « écran » et la passe', () => {
    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'ecran-'));
    const sources: [string, string][] = [...variantes.map(([n, s], i) => [`v${i}.frag`, versEcran(s, 'glsl')] as [string, string]), ['passe.frag', glslEcran()]];
    for (const [nom, source] of sources) {
      const f = join(dossier, nom);
      writeFileSync(f, source.replace('#version 300 es', '#version 310 es'));
      execFileSync(glslc!, ['--target-env=opengl', '-fauto-map-locations', '-fauto-bind-uniforms', '-c', f, '-o', join(dossier, `${nom}.spv`)], { stdio: 'pipe' });
    }
  });
});

describe('R3 — reflets à l’écran : le web', () => {
  const src = (lignes: string[]) => programme('page "galerie" :', '>materiau "sol" avec couleur "#c8ccd2" et metal 1 et rugosite 0,05', '>titre "Galerie"', '>scene 3d "galerie" de 960 par 540 avec description "Une galerie" :', '>>camera a 0, 2, 8 regardant 0, 1, 0', '>>plan a 0, 0, 0 de 12 par 12 avec materiau "sol"', ...lignes.map((l) => `>>${l}`));
  const web = (lignes: string[]) => genererProjetMoteur(compiler(src(lignes)).application!, { nom: 'galerie', source: 'galerie.humalis' });

  it('lieu de reflets sans rendu réaliste : pas de reflets à l’écran', () => {
    const f = web(['reflets a 0, 2, 0 dans 12 par 4 par 12 metres']);
    expect(f.get('src/humalis/jeux3d.js') as string).not.toMatch(/sortiesEcran|activerEcran/);
  });

  it('rendu réaliste sans lieu de reflets : la chaîne d’avant, octet pour octet', () => {
    const f = web(['rendu realiste']);
    expect(f.get('src/humalis/realiste.js') as string).not.toMatch(/sortiesEcran|passeEcran|PROGRAMMES\.ecran|ecranActif/);
  });

  it('rendu réaliste et lieu de reflets : la scène écrit trois sorties, la passe est dans la chaîne avant le lissage', () => {
    const f = web(['rendu realiste', 'reflets a 0, 2, 0 dans 12 par 4 par 12 metres']);
    const js = f.get('src/humalis/jeux3d.js') as string;
    const r = f.get('src/humalis/realiste.js') as string;
    expect(js).toMatch(/m\.chaine\.activerEcran\(\)/);
    expect(js).toMatch(/m\.chaine\.sortiesEcran\(true\)/);
    expect(js).toContain(JSON.stringify(versEcran(versReflets(GLSL_PIXELS_HD, 'glsl'), 'glsl')).slice(0, 80));
    expect(r).toMatch(/PROGRAMMES\.ecran = /);
    expect(r.indexOf('passeEcran(o)')).toBeLessThan(r.indexOf('passeLissage(o);\n'));
    expect(js + r).not.toMatch(/@ecran|@realiste|@reflets/);
  });
});

import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { HLSL_REALISTE } from '../src/cibles/windows/rendu-realiste.js';
import { HLSL_HD, HLSL_MATIERE_HD } from '../src/cibles/windows/rendu-realiste.js';
import { MSL_HD, MSL_MATIERE_HD } from '../src/cibles/apple/rendu-realiste.js';
import { hlslEcran } from '../src/cibles/commun/reflets-ecran.js';

describe('R3 — reflets à l’écran : Windows', () => {
  const src = (lignes: string[]) => programme('page "galerie" :', '>materiau "sol" avec couleur "#c8ccd2" et metal 1 et rugosite 0,05', '>titre "Galerie"', '>scene 3d "galerie" de 960 par 540 avec description "Une galerie" :', '>>camera a 0, 2, 8 regardant 0, 1, 0', '>>plan a 0, 0, 0 de 12 par 12 avec materiau "sol"', ...lignes.map((l) => `>>${l}`));
  const windows = (lignes: string[]) => genererProjetWindows(compiler(src(lignes)).application!, { nom: 'galerie', source: 'galerie.humalis' }).fichiers;

  it('rendu réaliste sans lieu : la chaîne d’avant ; avec un lieu : trois cibles et la passe avant le lissage', () => {
    expect(windows(['rendu realiste']).get('Humalis/Realiste.cs') as string).not.toMatch(/ActiverEcran|ecranRealiste/);
    const f = windows(['rendu realiste', 'reflets a 0, 2, 0 dans 12 par 4 par 12 metres']);
    const r = f.get('Humalis/Realiste.cs') as string;
    const j = f.get('Humalis/Jeux3D.cs') as string;
    expect(r).toMatch(/public void ActiverEcran\(\)/);
    expect(r.indexOf('"ecranRealiste", invProj')).toBeLessThan(r.indexOf('Passe(h.Rtv, h.L, h.H, "lissageRealiste"'));
    expect(j).toMatch(/chaine\?\.SortiesEcran\(true\)/);
    expect(j).toMatch(/if \(ecranLieux\) chaine\?\.ActiverEcran\(\);/);
    expect(r + j).not.toMatch(/@ecran|@realiste|@reflets/);
  });

  const glslc = ['/opt/homebrew/bin/glslc', '/usr/local/bin/glslc'].find((c) => existsSync(c));
  it.skipIf(!glslc)('glslc (frontal HLSL) accepte la passe et les programmes « écran »', () => {
    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'ecran-hlsl-'));
    const passe = join(dossier, 'passe.hlsl');
    writeFileSync(passe, HLSL_REALISTE + hlslEcran());
    execFileSync(glslc!, ['-x', 'hlsl', '-fshader-stage=frag', '-fentry-point=ecranRealiste', '-c', passe, '-o', join(dossier, 'passe.spv')], { stdio: 'pipe' });
    [HLSL_HD, HLSL_MATIERE_HD].forEach((s, i) => {
      const f = join(dossier, `v${i}.hlsl`);
      writeFileSync(f, versEcran(versReflets(versIndirecte(s, 'hlsl'), 'hlsl'), 'hlsl'));
      execFileSync(glslc!, ['-x', 'hlsl', '-fshader-stage=frag', '-fentry-point=pixelsHumalis', '-c', f, '-o', join(dossier, `v${i}.spv`)], { stdio: 'pipe' });
    });
  });

  it('MSL : la fonction de pixels rend trois couleurs', () => {
    for (const s of [MSL_HD, MSL_MATIERE_HD]) {
      const e = versEcran(versReflets(versIndirecte(s, 'msl'), 'msl'), 'msl');
      expect(e).toMatch(/struct SortieEcranHumalis \{ float4 couleur \[\[color\(0\)\]\]; float4 terme \[\[color\(1\)\]\]; float4 poids \[\[color\(2\)\]\]; \};\nfragment SortieEcranHumalis pixelsHumalis\(/);
      expect(e.match(/return sortieEcran;/g)).toHaveLength(1);
    }
  });
});

import { genererProjetApple } from '../src/cibles/apple/projet.js';

describe('R3 — reflets à l’écran : Apple (Mac seulement)', () => {
  const src = (lignes: string[]) => programme('page "galerie" :', '>materiau "sol" avec couleur "#c8ccd2" et metal 1 et rugosite 0,05', '>titre "Galerie"', '>scene 3d "galerie" de 960 par 540 avec description "Une galerie" :', '>>camera a 0, 2, 8 regardant 0, 1, 0', '>>plan a 0, 0, 0 de 12 par 12 avec materiau "sol"', ...lignes.map((l) => `>>${l}`));
  const apple = (lignes: string[]) => genererProjetApple(compiler(src(lignes)).application!, { nom: 'galerie', source: 'galerie.humalis' }).fichiers;
  const trouver = (f: Map<string, string | Uint8Array>, fin: string) => [...f.entries()].find(([c]) => c.endsWith(fin))![1] as string;

  it('rendu réaliste sans lieu : la chaîne d’avant ; avec un lieu : passe à trois sorties pour les opaques, reprise ensuite', () => {
    expect(trouver(apple(['rendu realiste']), 'Realiste.swift')).not.toMatch(/activerEcran|ecranRealiste/);
    const f = apple(['rendu realiste', 'reflets a 0, 2, 0 dans 12 par 4 par 12 metres']);
    const r = trouver(f, 'Realiste.swift');
    const j = trouver(f, 'Jeux3D.swift');
    expect(r).toMatch(/func activerEcran\(\) -> Bool/);
    expect(r).toMatch(/if telephone \{ return false \}/);
    expect(j).toMatch(/chaine\?\.passeOpaques\(\)/);
    expect(j).toMatch(/chaine\?\.passeReprise\(\)/);
    expect(j).toMatch(/d\.dessiner\(encCourant, contexte\)/);
    expect(r + j).not.toMatch(/@ecran|@realiste|@reflets|@indirecte|@eau/);
  });
});
