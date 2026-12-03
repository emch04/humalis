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
