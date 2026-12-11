import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { compiler } from '../../src/compilateur.js';
import { compilerProjet } from '../../src/fichiers.js';
import { genererProjetUnreal } from '../../src/cibles/unreal/projet.js';
import { octetsAEcrire } from '../../src/cibles/binaire.js';
import { trouverUnreal } from '../../src/cibles/unreal/outils.js';

const SOURCE_STUDIO_U2 = [
  'page "studio" :',
  '    materiau "carrosserie" avec couleur "#b0141c" et metal 0,6 et rugosite 0,4 et vernis 1',
  '    materiau "verre" avec couleur "#ffffff" et rugosite 0 et transparence 0,9 et refraction 1,5',
  '    materiau "fauteuil" avec couleur "#3b1f5c" et velours 0,8',
  '    materiau "feuille" avec couleur "#5f8f3a" et translucidite 0,6',
  '    titre "Studio U2"',
  '    scene 3d "studio" de 1920 par 1080 avec description "Un studio auto avec projecteur, panneau lumineux et matières PBR R4" :',
  '        camera a 0, 2,5, 9 regardant 0, 1, 0 avec champ de vision 50 degres',
  '        ciel avec heure 17,5 et nuages 0,25',
  '        brouillard entre 25 et 180 metres avec couleur "#c9b9a8"',
  '        projecteur a 4, 3,2, 2 regardant 4, 0, 2 avec angle 45 degres et intensite 8 et couleur "#fff1d6" et portee 15 metres et ombres',
  '        panneau lumineux a 0, 4, 2 de 4 par 1,5 regardant 0, 0,8, 0 avec intensite 6 et couleur "#f7fbff" et portee 18 metres et ombres',
  '        plan a 0, 0, 0 de 30 par 30 avec couleur "#d9cbb3"',
  '        cube a -2, 0,6, 0 de 3 par 1,2 par 1,6 avec materiau "carrosserie"',
  '        sphere a 1,5, 0,9, 1 de rayon 0,8 avec materiau "verre"',
  '        cube a 3,5, 0,5, -1 de 1,2 par 1 par 1,2 avec materiau "fauteuil"',
  '        cube a 0, 1, -4 de 4 par 2 par 0,15 avec materiau "feuille"',
].join('\n');

describe('Zone 8 (U2) : projecteur, panneau lumineux, PBR R1/R4, Nanite et atmosphère dans Unreal', () => {
  it('sérialise ASpotLight, ARectLight et les matières R4 (vernis, réfraction, velours, translucidité) dans donnees_scene.json', () => {
    const r = compiler(SOURCE_STUDIO_U2);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers, diagnostics } = genererProjetUnreal(r.application!, { nom: 'studio-u2', source: 'studio.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(diagnostics.filter((d) => d.message.includes('projecteur') || d.message.includes('panneau'))).toEqual([]);

    const donnees = JSON.parse(fichiers.get('Scripts/donnees_scene.json')!) as {
      lumieres: Array<Record<string, unknown>>;
      materiaux: Record<string, Record<string, unknown>>;
    };
    const proj = donnees.lumieres.find((l) => l.genre === 'projecteur');
    expect(proj).toBeDefined();
    expect(proj!.angle).toBe(45);
    expect(proj!.portee).toBe(15);
    expect(proj!.ombres).toBe(true);
    expect(proj!.position).toEqual({ x: -200, y: 400, z: 320 });

    const pan = donnees.lumieres.find((l) => l.genre === 'panneau');
    expect(pan).toBeDefined();
    expect(pan!.largeur).toBe(4);
    expect(pan!.hauteur).toBe(1.5);
    expect(pan!.portee).toBe(18);
    expect(pan!.ombres).toBe(true);

    expect(donnees.materiaux.carrosserie?.vernis).toBe(1);
    expect(donnees.materiaux.verre?.refraction).toBe(1.5);
    expect(donnees.materiaux.fauteuil?.velours).toBe(0.8);
    expect(donnees.materiaux.feuille?.translucidite).toBe(0.6);

    const py = fichiers.get('Scripts/construire_projet.py')!;
    expect(py).toContain('unreal.SpotLight');
    expect(py).toContain('unreal.RectLight');
    expect(py).toContain('nanite_settings');
    expect(py).toContain('MSM_CLEAR_COAT');
    expect(py).toContain('MP_REFRACTION');
  });

  it('génère le projet Unreal pour exemples/jeux/vitrine avec toutes les matières R4', () => {
    const lire = (c: string) => (existsSync(c) ? readFileSync(c, 'utf8') : undefined);
    const r = compilerProjet('exemples/jeux/vitrine/vitrine.humalis', lire);
    expect(r.application).toBeDefined();
    const { fichiers, diagnostics } = genererProjetUnreal(r.application!, { nom: 'vitrine', source: 'vitrine.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const donnees = JSON.parse(fichiers.get('Scripts/donnees_scene.json')!) as {
      materiaux: Record<string, Record<string, unknown>>;
    };
    expect(donnees.materiaux.carrosserie?.vernis).toBe(1);
    expect(donnees.materiaux.verre?.refraction).toBe(1.5);
    expect(donnees.materiaux.fauteuil?.velours).toBe(0.8);
    expect(donnees.materiaux.feuille?.translucidite).toBe(0.6);
  });

  const ue = process.env.HUMALIS_UNREAL ? trouverUnreal() : undefined;
  const testerReel = Boolean(ue && ue.ok);

  it.runIf(testerReel)(
    'essai réel Unreal 5.9 sans fenêtre : assemble Studio U2 (ASpotLight, ARectLight, PBR R4) et lit les réglages dans l’éditeur',
    () => {
      const dossier = join(tmpdir(), `humalis-ue-u2-studio-${Date.now()}`);
      rmSync(dossier, { recursive: true, force: true });
      mkdirSync(dossier, { recursive: true });
      try {
        const r = compiler(SOURCE_STUDIO_U2);
        const { fichiers } = genererProjetUnreal(r.application!, { nom: 'StudioU2', source: 'studio.humalis' });
        for (const [rel, contenu] of fichiers) {
          const dest = join(dossier, rel);
          mkdirSync(resolve(dest, '..'), { recursive: true });
          writeFileSync(dest, contenu, 'utf8');
        }
        if (!ue || !ue.ok) throw new Error('Unreal indisponible');
        execFileSync(
          ue.editeurCmd,
          [join(dossier, 'StudioU2.uproject'), '-run=pythonscript', `-script=${join(dossier, 'Scripts', 'construire_projet.py')}`, '-Unattended', '-NoSplash', '-stdout'],
          { encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024 },
        );
        const rapport = JSON.parse(readFileSync(join(dossier, 'Saved', 'humalis-import.json'), 'utf8')) as {
          projecteurs: Array<{ outer_cone_angle: number; attenuation_radius: number; cast_shadows: boolean }>;
          panneaux: Array<{ source_width: number; source_height: number; attenuation_radius: number; cast_shadows: boolean }>;
          materiaux: Record<string, { blend_mode: string; shading_model: string }>;
        };
        expect(rapport.projecteurs).toHaveLength(1);
        expect(rapport.projecteurs[0]!.outer_cone_angle).toBeCloseTo(22.5, 1);
        expect(rapport.projecteurs[0]!.attenuation_radius).toBeCloseTo(1500, 0);
        expect(rapport.projecteurs[0]!.cast_shadows).toBe(true);

        expect(rapport.panneaux).toHaveLength(1);
        expect(rapport.panneaux[0]!.source_width).toBeCloseTo(400, 0);
        expect(rapport.panneaux[0]!.source_height).toBeCloseTo(150, 0);
        expect(rapport.panneaux[0]!.attenuation_radius).toBeCloseTo(1800, 0);
        expect(rapport.panneaux[0]!.cast_shadows).toBe(true);

        expect(rapport.materiaux.carrosserie?.shading_model).toContain('CLEAR_COAT');
        expect(rapport.materiaux.verre?.blend_mode).toContain('TRANSLUCENT');
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
    },
    300_000,
  );

  it.runIf(testerReel)(
    'essai réel Unreal 5.9 sans fenêtre : importe atelier.glb par Interchange et active Nanite automatiquement',
    () => {
      const dossier = join(tmpdir(), `humalis-ue-u2-atelier-${Date.now()}`);
      rmSync(dossier, { recursive: true, force: true });
      mkdirSync(dossier, { recursive: true });
      try {
        const dossierAtelier = resolve('exemples/jeux/atelier');
        const r = compilerProjet(join(dossierAtelier, 'atelier.humalis'), (c) => (existsSync(c) ? readFileSync(c, 'utf8') : undefined));
        const fichiers3d = new Map([['atelier.glb', readFileSync(join(dossierAtelier, 'atelier.glb')).toString('base64')]]);
        const { fichiers } = genererProjetUnreal(r.application!, { nom: 'AtelierU2', source: 'atelier.humalis', fichiers3d });
        for (const [rel, contenu] of fichiers) {
          const dest = join(dossier, rel);
          mkdirSync(resolve(dest, '..'), { recursive: true });
          writeFileSync(dest, octetsAEcrire(contenu));
        }
        if (!ue || !ue.ok) throw new Error('Unreal indisponible');
        execFileSync(
          ue.editeurCmd,
          [join(dossier, 'AtelierU2.uproject'), '-run=pythonscript', `-script=${join(dossier, 'Scripts', 'construire_projet.py')}`, '-Unattended', '-NoSplash', '-stdout'],
          { encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024 },
        );
        const rapport = JSON.parse(readFileSync(join(dossier, 'Saved', 'humalis-import.json'), 'utf8')) as {
          modeles_importes: Record<string, number>;
          nanite_actifs: number;
          acteurs: number;
        };
        expect(rapport.modeles_importes['Medias/modeles/atelier.glb']).toBeGreaterThan(0);
        expect(rapport.nanite_actifs).toBeGreaterThan(0);
        expect(rapport.acteurs).toBeGreaterThan(10);
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
    },
    300_000,
  );
});
