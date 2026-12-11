import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetGodot } from '../src/cibles/godot/projet.js';
import { ECLAIRAGE, GLSL_PIXELS, GLSL_PIXELS_R1 } from '../src/cibles/commun/nuanceurs.js';
import { GLSL_PIXELS_HD, GLSL_PIXELS_R1_HD } from '../src/cibles/commun/rendu-realiste.js';
import { versIndirecte } from '../src/cibles/commun/lumiere-indirecte.js';
import { versReflets } from '../src/cibles/commun/reflets.js';
import { versFines } from '../src/cibles/commun/matieres-fines.js';
import { LUMIERES_STUDIO, versStudio } from '../src/cibles/commun/lumieres-studio.js';
import { nuanceurEnJs } from '../src/cibles/commun/nuanceur-js.js';
import { MSL, MSL_HD, MSL_MATIERE, MSL_MATIERE_HD } from '../src/cibles/apple/jeux3d.js';
import { HLSL, HLSL_HD, HLSL_MATIERE, HLSL_MATIERE_HD } from '../src/cibles/windows/jeux3d.js';

const SOURCE_STUDIO = [
  'page "studio" :',
  '    titre "Studio"',
  '    scene 3d "studio" de 960 par 540 avec description "Une scène avec projecteur et panneau lumineux" :',
  '        camera a 0, 2, 8 regardant 0, 1, 0',
  '        projecteur a 4, 3,2, 2 regardant 4, 0, 2 avec angle 45 degres et intensite 8 et couleur "#fff1d6" et portee 15 metres et ombres',
  '        panneau lumineux a 0, 4, 2 de 4 par 1,5 regardant 0, 0,8, 0 avec intensite 6 et couleur "#f7fbff" et portee 18 metres',
  '        plan a 0, 0, 0 de 20 par 20 avec couleur "#cccccc"',
  '        cube a 0, 0,5, 0 de 1 par 1 par 1 avec couleur "#b0141c"',
].join('\n');

const SOURCE_STUDIO_DYNAMIQUE = [
  'page "studio" :',
  '    variable px = 4',
  '    titre "Studio dynamique"',
  '    scene 3d "studio" de 960 par 540 avec description "Une scène dynamique avec projecteur et panneau" :',
  '        camera a 0, 2, 8 regardant 0, 1, 0',
  '        projecteur a px, 3, 2 regardant 0, 0, 0 avec angle 40 degres et intensite 8',
  '        panneau lumineux a 0, 4, px de 3 par 1,2 regardant 0, 0, 0 avec intensite 6',
  '        plan a 0, 0, 0 de 20 par 20 avec couleur "#cccccc"',
  '    a chaque image :',
  '        changer px par px + 0,01',
].join('\n');

describe('P2 et P3 : calcul PBR partagé et transformations de nuanceurs', () => {
  const f = nuanceurEnJs<{
    eclairementStudioHumalis: (
      p: number[],
      n: number[],
      v: number[],
      base: number[],
      metal: number,
      rugosite: number,
      pos: number[],
      dir: number[],
      col: number[],
      axeU: number[],
      axeV: number[],
    ) => number[];
  }>(ECLAIRAGE + LUMIERES_STUDIO);

  it('projecteur éclaire dans son cône, s’adoucit au bord et s’éteint hors du cône', () => {
    const pos = [0, 4, 0, 15];
    const cosExt = Math.cos((45 * Math.PI) / 360);
    const cosInt = Math.cos((45 * 0.8 * Math.PI) / 360);
    const dir = [0, -1, 0, cosExt];
    const col = [8, 8, 8, cosInt];
    const zero = [0, 0, 0, 0];

    const centre = f.eclairementStudioHumalis([0, 0, 0], [0, 1, 0], [0, 1, 0], [0.8, 0.8, 0.8], 0, 0.5, pos, dir, col, zero, zero);
    const bord = f.eclairementStudioHumalis([1.5, 0, 0], [0, 1, 0], [0, 1, 0], [0.8, 0.8, 0.8], 0, 0.5, pos, dir, col, zero, zero);
    const dehors = f.eclairementStudioHumalis([4, 0, 0], [0, 1, 0], [0, 1, 0], [0.8, 0.8, 0.8], 0, 0.5, pos, dir, col, zero, zero);

    expect(centre[0]).toBeGreaterThan(0.1);
    expect(bord[0]).toBeGreaterThan(0);
    expect(bord[0]).toBeLessThan(centre[0]!);
    expect(dehors[0]).toBe(0);
  });

  it('panneau lumineux éclaire devant sa face émissive et reste noir derrière', () => {
    const pos = [0, 4, 0, 18];
    const dir = [0, -1, 0, -2];
    const col = [6, 6, 6, 0];
    const axeU = [1, 0, 0, 2]; // largeur 4 m
    const axeV = [0, 0, 1, 0.75]; // hauteur 1,5 m

    const devant = f.eclairementStudioHumalis([0, 0, 0], [0, 1, 0], [0, 1, 0], [0.8, 0.8, 0.8], 0, 0.4, pos, dir, col, axeU, axeV);
    const lateral = f.eclairementStudioHumalis([1.8, 0, 0], [0, 1, 0], [0, 1, 0], [0.8, 0.8, 0.8], 0, 0.4, pos, dir, col, axeU, axeV);
    const derriere = f.eclairementStudioHumalis([0, 6, 0], [0, -1, 0], [0, -1, 0], [0.8, 0.8, 0.8], 0, 0.4, pos, dir, col, axeU, axeV);

    expect(devant[0]).toBeGreaterThan(0.05);
    expect(lateral[0]).toBeGreaterThan(0.04);
    expect(derriere[0]).toBe(0);
  });

  it('versStudio transforme sans erreur toutes les variantes de nuanceurs GLSL, MSL et HLSL (y compris R1, R2, R3, R4)', () => {
    for (const s of [
      GLSL_PIXELS,
      GLSL_PIXELS_HD,
      GLSL_PIXELS_R1,
      GLSL_PIXELS_R1_HD,
      versIndirecte(GLSL_PIXELS_R1_HD, 'glsl'),
      versReflets(versIndirecte(GLSL_PIXELS_R1_HD, 'glsl'), 'glsl'),
      versFines(GLSL_PIXELS_R1_HD, 'glsl'),
    ]) {
      const out = versStudio(s, 'glsl');
      expect(out).toContain('eclairementStudioHumalis');
      expect(out).toContain('uNombreStudio');
    }
    for (const s of [
      MSL,
      MSL_HD,
      MSL_MATIERE,
      MSL_MATIERE_HD,
      versIndirecte(MSL_MATIERE_HD, 'msl'),
      versReflets(versIndirecte(MSL_MATIERE_HD, 'msl'), 'msl'),
      versFines(MSL_MATIERE_HD, 'msl'),
    ]) {
      const out = versStudio(s, 'msl');
      expect(out).toContain('eclairementStudioHumalis');
      expect(out).toContain('constant float4* studio [[buffer(4)]]');
    }
    for (const s of [
      HLSL,
      HLSL_HD,
      HLSL_MATIERE,
      HLSL_MATIERE_HD,
      versIndirecte(HLSL_MATIERE_HD, 'hlsl'),
      versReflets(versIndirecte(HLSL_MATIERE_HD, 'hlsl'), 'hlsl'),
      versFines(HLSL_MATIERE_HD, 'hlsl'),
    ]) {
      const out = versStudio(s, 'hlsl');
      expect(out).toContain('eclairementStudioHumalis');
      expect(out).toContain('cbuffer StudioHumalis : register(b9)');
    }
  });
});

describe('P2 et P3 sur toutes les cibles 3D (web, Apple, Android, Windows, Godot)', () => {
  it('web/bureau : émet les formes projecteur/panneau et les fonctions shader studio', () => {
    const r = compiler(SOURCE_STUDIO);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetMoteur(r.application!, { nom: 'studio', source: 'studio.humalis' });
    const jeux3d = fichiers.get('src/humalis/jeux3d.js') as string;
    const tout = [...fichiers.values()].filter((v): v is string => typeof v === 'string').join('\n');
    expect(tout).toContain("'projecteur'");
    expect(tout).toContain("'panneau'");
    expect(jeux3d).toContain('eclairementStudioHumalis');
    expect(jeux3d).toContain('uNombreStudio');
  });

  it('Apple (Metal/Swift) : émet les formes et le buffer studio Metal', () => {
    const r = compiler(SOURCE_STUDIO);
    const { fichiers, diagnostics } = genererProjetApple(r.application!, { nom: 'studio', source: 'studio.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const jeux3d = [...fichiers.entries()].find(([k]) => k.endsWith('Jeux3D.swift'))?.[1] as string;
    const tout = [...fichiers.values()].filter((v): v is string => typeof v === 'string').join('\n');
    expect(tout).toContain('"projecteur"');
    expect(tout).toContain('"panneau"');
    expect(jeux3d).toContain('eclairementStudioHumalis');
    expect(jeux3d).toContain('bibStudioMsl');
  });

  it('Android (OpenGL ES/Kotlin) : émet les formes et les uniforms studio GLSL', () => {
    const r = compiler(SOURCE_STUDIO);
    const { fichiers, diagnostics } = genererProjetAndroid(r.application!, { nom: 'studio', source: 'studio.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const jeux3d = [...fichiers.entries()].find(([k]) => k.endsWith('/Jeux3D.kt'))?.[1] as string;
    const tout = [...fichiers.values()].filter((v): v is string => typeof v === 'string').join('\n');
    expect(tout).toContain('"projecteur"');
    expect(tout).toContain('"panneau"');
    expect(jeux3d).toContain('eclairementStudioHumalis');
    expect(jeux3d).toContain('uNombreStudio');
  });

  it('Windows (Direct3D 11/C#) : émet les formes et le cbuffer studio HLSL', () => {
    const r = compiler(SOURCE_STUDIO);
    const { fichiers, diagnostics } = genererProjetWindows(r.application!, { nom: 'studio', source: 'studio.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const jeux3d = fichiers.get('Humalis/Jeux3D.cs') as string;
    const tout = [...fichiers.values()].filter((v): v is string => typeof v === 'string').join('\n');
    expect(tout).toContain('"projecteur"');
    expect(tout).toContain('"panneau"');
    expect(jeux3d).toContain('eclairementStudioHumalis');
    expect(jeux3d).toContain('Matiere3dHumalis.VersStudio');
  });

  it('Godot 4.6 : traduit projecteur et panneau lumineux en SpotLight3D (statique .tscn et dynamique .gd)', () => {
    const rStat = compiler(SOURCE_STUDIO);
    const gStat = genererProjetGodot(rStat.application!, { nom: 'studio', source: 'studio.humalis' });
    expect(gStat.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const tscn = gStat.fichiers.get('principale.tscn') as string;
    expect(tscn).toContain('type="SpotLight3D"');
    expect(tscn).toContain('name="Projecteur_');
    expect(tscn).toContain('spot_angle = 22.5');
    expect(tscn).toContain('shadow_enabled = true');
    expect(tscn).toContain('name="Panneau_');
    expect(tscn).toContain('light_size =');

    const rDyn = compiler(SOURCE_STUDIO_DYNAMIQUE);
    const gDyn = genererProjetGodot(rDyn.application!, { nom: 'studio', source: 'studio.humalis' });
    expect(gDyn.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const gd = gDyn.fichiers.get('humalis_jeux3d.gd') as string;
    expect(gd).toContain('SpotLight3D');
    expect(gd).toContain('"projecteur"');
    expect(gd).toContain('"panneau"');
  });
});

// Un projecteur ou un panneau lumineux doit compiler pour de vrai, pas seulement apparaître dans le texte produit :
// le bloc des lumières de studio nommait un type qui n'existait sur aucune cible native (trouvé le 11 déc. 2026).
// Le projet Windows est compilé par .NET (le plus rapide des compilateurs natifs disponibles sur un Mac).
const DOTNET_STUDIO = process.env.HUMALIS_DOTNET ?? 'dotnet';
const dotnetStudio = () => spawnSync(DOTNET_STUDIO, ['--version'], { stdio: 'ignore' }).status === 0;
describe.skipIf(!dotnetStudio())('P2 et P3 : le projet Windows avec projecteur et panneau se compile (.NET)', () => {
  it('dotnet build réussit', () => {
    const { application, diagnostics } = compiler(SOURCE_STUDIO);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers } = genererProjetWindows(application!, { nom: 'studio', source: 'studio.humalis' });
    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-studio-win-'));
    try {
      for (const [chemin, contenu] of fichiers) {
        mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
        writeFileSync(join(dossier, chemin), contenu.startsWith('__HUMALIS_BINAIRE__:') ? Buffer.from(contenu.slice(20), 'base64') : contenu);
      }
      const csproj = [...fichiers.keys()].find((k) => k.endsWith('.csproj'))!;
      const r = spawnSync(DOTNET_STUDIO, ['build', join(dossier, csproj), '-p:EnableWindowsTargeting=true', '-nologo', '-v', 'q'], { encoding: 'utf8' });
      expect(r.status, `${r.stdout}\n${r.stderr}`).toBe(0);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 600_000);
});
