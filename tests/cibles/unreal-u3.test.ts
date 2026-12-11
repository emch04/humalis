import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { compilerProjet } from '../../src/fichiers.js';
import { convertirEtalonnage } from '../../src/ri/etalonnages.js';
import { convertirTerrain } from '../../src/ri/terrain.js';
import { chargerMorceaux3d } from '../../src/ri/hscene.js';
import { genererProjetUnreal } from '../../src/cibles/unreal/projet.js';
import { hlutVersLutPng256x16, hterrVersGlb } from '../../src/cibles/unreal/ressources.js';
import { trouverUnreal, verifierMetalToolchainMac } from '../../src/cibles/unreal/outils.js';
import type { InfoMedia } from '../../src/ri/medias.js';

const lireTexte = (c: string) => (existsSync(c) ? readFileSync(c, 'utf8') : undefined);
const lireOctets = (c: string) => (existsSync(c) ? Uint8Array.from(readFileSync(c)) : undefined);

describe('Zone 8 (U3) : ressources Unreal (LUT .cube → PNG 256×16, terrain .hterr → .glb)', () => {
  it('convertit soir-dore.cube (.hlut) en PNG 256×16 valide pour PostProcessVolume', () => {
    const cube = readFileSync(resolve('exemples/jeux/cinema/soir-dore.cube'), 'utf8');
    const hlut = convertirEtalonnage(cube, 'soir-dore.cube');
    const png = hlutVersLutPng256x16(hlut);
    // Signature PNG + IHDR 256 × 16
    expect(Array.from(png.subarray(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const vue = new DataView(png.buffer, png.byteOffset, png.byteLength);
    expect(vue.getUint32(16, false)).toBe(256);
    expect(vue.getUint32(20, false)).toBe(16);
  });

  it('convertit vallee.png (.hterr) en maillage .glb glTF 2.0 valide', () => {
    const dossier = resolve('exemples/jeux/foret');
    const hterr = convertirTerrain('vallee.png', (c) => lireOctets(join(dossier, c)), {
      largeur: 260,
      profondeur: 260,
      hauteur: 32,
      origine: [0, 0, 0],
    });
    const glb = hterrVersGlb(hterr.octets, { ox: 0, oy: 0, oz: 0, largeur: 260, profondeur: 260, hauteur: 32 });
    const vue = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
    expect(String.fromCharCode(glb[0]!, glb[1]!, glb[2]!, glb[3]!)).toBe('glTF');
    expect(vue.getUint32(4, true)).toBe(2);
    expect(vue.getUint32(8, true)).toBe(glb.byteLength);
  });
});

describe('Zone 8 (U3) : génération projet Unreal sur cinema, patio, foret, village et vitrine', () => {
  it('cinema : assemble les 2 scènes (« sans » et « avec »), rendu realiste, mise au point et table .cube', () => {
    const dossier = resolve('exemples/jeux/cinema');
    const r = compilerProjet(join(dossier, 'cinema.humalis'), lireTexte);
    expect(r.application).toBeDefined();
    const hlut = convertirEtalonnage(readFileSync(join(dossier, 'soir-dore.cube'), 'utf8'), 'soir-dore.cube');
    const medias = new Map<string, InfoMedia>([
      ['soir-dore.cube', { octets: hlut.byteLength, genre: 'etalonnage', contenu: Buffer.from(hlut).toString('base64') }],
    ]);
    const fichiers3d = new Map([['atelier.glb', readFileSync(join(dossier, 'atelier.glb')).toString('base64')]]);
    const { fichiers, diagnostics } = genererProjetUnreal(r.application!, { nom: 'cinema', source: 'cinema.humalis', medias, fichiers3d });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const donnees = JSON.parse(fichiers.get('Scripts/donnees_scene.json')!) as {
      scenes: Array<{
        scene: { nom: string; realiste: boolean; reglagesRealiste?: { etalonnage?: { image: string; force: number } } };
        camera: { miseAuPoint?: { distanceCm: number; flou: number } };
      }>;
    };
    expect(donnees.scenes).toHaveLength(2);
    const avec = donnees.scenes.find((s) => s.scene.nom === 'avec')!;
    expect(avec).toBeDefined();
    expect(avec.scene.realiste).toBe(true);
    expect(avec.scene.reglagesRealiste?.etalonnage?.force).toBeCloseTo(0.6, 2);
    expect(avec.scene.reglagesRealiste?.etalonnage?.image).toMatch(/^Medias\/etalonnages\/.*\.png$/);
    expect(fichiers.has(avec.scene.reglagesRealiste!.etalonnage!.image)).toBe(true);
    expect(avec.camera.miseAuPoint).toBeDefined();
    expect(avec.camera.miseAuPoint!.distanceCm).toBeGreaterThan(500);
    expect(avec.camera.miseAuPoint!.flou).toBeCloseTo(0.4, 2);
  });

  it('patio : assemble les 3 scènes, lumiere indirecte, qui suit le soleil, reflets, eau et rayons', () => {
    const dossier = resolve('exemples/jeux/patio');
    const r = compilerProjet(join(dossier, 'patio.humalis'), lireTexte);
    expect(r.application).toBeDefined();
    const { fichiers, diagnostics } = genererProjetUnreal(r.application!, { nom: 'patio', source: 'patio.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const donnees = JSON.parse(fichiers.get('Scripts/donnees_scene.json')!) as {
      scenes: Array<{
        scene: { nom: string; lumiereIndirecte: boolean; lumiereIndirecteSuitSoleil?: boolean };
        reflets: Array<{ position: { x: number; y: number; z: number } }>;
        eaux: Array<{ vagues: number }>;
        brouillard?: { rayons?: boolean };
      }>;
    };
    expect(donnees.scenes).toHaveLength(3);
    const avec = donnees.scenes.find((s) => s.scene.nom === 'avec')!;
    expect(avec.scene.lumiereIndirecte).toBe(true);
    expect(avec.reflets).toHaveLength(1);
    expect(avec.eaux).toHaveLength(1);
    expect(avec.eaux[0]!.vagues).toBeCloseTo(0.08, 2);
    expect(avec.brouillard?.rayons).toBe(true);

    const journee = donnees.scenes.find((s) => s.scene.nom === 'journee')!;
    expect(journee.scene.lumiereIndirecteSuitSoleil).toBe(true);
  });

  it('foret : génère le terrain .glb avec matériau de pente et le groupe d’instances HISM', () => {
    const dossier = resolve('exemples/jeux/foret');
    const r = compilerProjet(join(dossier, 'foret.humalis'), lireTexte);
    expect(r.application).toBeDefined();
    const hterr = convertirTerrain('vallee.png', (c) => lireOctets(join(dossier, c)), {
      largeur: 260,
      profondeur: 260,
      hauteur: 32,
      origine: [0, 0, 0],
    });
    const medias = new Map<string, InfoMedia>([
      ['vallee.png', { octets: hterr.octets.byteLength, genre: 'terrain', contenu: Buffer.from(hterr.octets).toString('base64') }],
    ]);
    const fichiers3d = new Map([
      ['sapin.glb', readFileSync(join(dossier, 'sapin.glb')).toString('base64')],
      ['sapin-loin.glb', readFileSync(join(dossier, 'sapin-loin.glb')).toString('base64')],
      ['tour.glb', readFileSync(join(dossier, 'tour.glb')).toString('base64')],
      ['tour-loin.glb', readFileSync(join(dossier, 'tour-loin.glb')).toString('base64')],
    ]);
    const { fichiers, diagnostics } = genererProjetUnreal(r.application!, { nom: 'foret', source: 'foret.humalis', medias, fichiers3d });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const donnees = JSON.parse(fichiers.get('Scripts/donnees_scene.json')!) as {
      terrains: Array<{ fichier: string; materiau?: string; materiauPente?: string }>;
      instances: Array<{ fichier: string; portee: number; transformations: unknown[]; modeleLointain?: string }>;
    };
    expect(donnees.terrains).toHaveLength(1);
    expect(donnees.terrains[0]!.materiau).toBe('herbe');
    expect(donnees.terrains[0]!.materiauPente).toBe('roche');
    expect(fichiers.has(donnees.terrains[0]!.fichier)).toBe(true);
    expect(donnees.instances).toHaveLength(1);
    expect(donnees.instances[0]!.portee).toBe(240);
    expect(donnees.instances[0]!.transformations.length).toBeGreaterThanOrEqual(1);
    expect(donnees.instances[0]!.modeleLointain).toContain('sapin-loin.glb');
  });

  it('village : développe les décors .hscene et résout les repères', () => {
    const dossier = resolve('exemples/jeux/village');
    const r = compilerProjet(join(dossier, 'village.humalis'), lireTexte);
    expect(r.application).toBeDefined();
    const morceaux = chargerMorceaux3d(r.application!, (c) => lireTexte(join(dossier, c)));
    expect(morceaux.erreurs).toEqual([]);
    const fichiers3d = new Map([
      ['maison.glb', readFileSync(join(dossier, 'maison.glb')).toString('base64')],
      ['moulin.glb', readFileSync(join(dossier, 'moulin.glb')).toString('base64')],
      ['sapin.glb', readFileSync(join(dossier, 'sapin.glb')).toString('base64')],
    ]);
    const { fichiers, diagnostics } = genererProjetUnreal(r.application!, {
      nom: 'village',
      source: 'village.humalis',
      medias: morceaux.medias,
      fichiers3d,
    });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const donnees = JSON.parse(fichiers.get('Scripts/donnees_scene.json')!) as {
      formes: Array<{ genre: string; fichier?: string }>;
      instances: Array<{ fichier: string; transformations: unknown[] }>;
    };
    const modelesVillage = donnees.formes.filter((f) => f.genre === 'modele').map((f) => f.fichier);
    expect(modelesVillage.some((m) => m?.includes('maison.glb'))).toBe(true);
    expect(modelesVillage.some((m) => m?.includes('moulin.glb'))).toBe(true);
    expect(donnees.instances.some((inst) => inst.fichier.includes('sapin.glb'))).toBe(true);
  });

  it('vitrine : sérialise le vent et les instances feuillage', () => {
    const dossier = resolve('exemples/jeux/vitrine');
    const r = compilerProjet(join(dossier, 'vitrine.humalis'), lireTexte);
    expect(r.application).toBeDefined();
    const fichiers3d = new Map([['sapin.glb', readFileSync(join(dossier, 'sapin.glb')).toString('base64')]]);
    const { fichiers } = genererProjetUnreal(r.application!, { nom: 'vitrine', source: 'vitrine.humalis', fichiers3d });
    const donnees = JSON.parse(fichiers.get('Scripts/donnees_scene.json')!) as {
      scene: { vent?: { force: number } };
      instances: Array<{ feuillage?: boolean; transformations: unknown[] }>;
      eaux: Array<{ vagues: number }>;
    };
    expect(donnees.scene.vent?.force).toBeCloseTo(0.5, 2);
    expect(donnees.instances[0]?.feuillage).toBe(true);
    expect(donnees.instances[0]?.transformations).toHaveLength(4);
    expect(donnees.eaux).toHaveLength(1);
  });
});

describe('Zone 8 (U3) : essais réels dans Unreal Engine 5.9 sans fenêtre (cinema, patio, foret, village)', () => {
  const cli = resolve('dist/cli.js');
  const ue = process.env.HUMALIS_UNREAL ? trouverUnreal({ env: process.env }) : undefined;
  const testerReel = Boolean(existsSync(cli) && ue && ue.ok);
  const metalPret = testerReel ? verifierMetalToolchainMac().installe : false;

  const lancerCompileUnreal = (exempleRel: string, nomSortie: string) => {
    const dossier = join(tmpdir(), `humalis-ue-u3-${nomSortie}-${Date.now()}`);
    rmSync(dossier, { recursive: true, force: true });
    mkdirSync(dossier, { recursive: true });
    const sortie = join(dossier, nomSortie);
    const res = spawnSync(process.execPath, [cli, 'compile', resolve(exempleRel), '--cible', 'unreal', '--sortie', sortie], {
      encoding: 'utf8',
      timeout: 360_000,
      maxBuffer: 64 * 1024 * 1024,
    });
    return { dossier, sortie, res };
  };

  it.runIf(testerReel)(
    'cinema : import réel UE 5.9, rendu realiste (Lumen, halo, LUT .cube) et mise au point relus en Python',
    () => {
      const { dossier, sortie, res } = lancerCompileUnreal('exemples/jeux/cinema/cinema.humalis', 'cinema-ue');
      try {
        expect(res.status, res.stderr).toBe(0);
        expect(existsSync(join(sortie, 'Content', 'Cartes', 'Principale.umap'))).toBe(true);
        expect(existsSync(join(sortie, 'Content', 'Cartes', 'Avec.umap'))).toBe(true);
        const rapport = JSON.parse(readFileSync(join(sortie, 'Saved', 'humalis-import.json'), 'utf8')) as {
          cartes: Record<
            string,
            {
              acteurs: number;
              post_process?: {
                lumen_gi: boolean;
                bloom_intensity: number;
                color_grading_intensity: number;
                color_grading_lut: boolean;
              };
              camera?: { focus_method: string; manual_focus_distance: number };
            }
          >;
        };
        const avec = rapport.cartes.avec;
        expect(avec).toBeDefined();
        expect(avec!.acteurs).toBeGreaterThan(10);
        expect(avec!.post_process?.lumen_gi).toBe(true);
        expect(avec!.post_process?.color_grading_lut).toBe(true);
        expect(avec!.post_process?.color_grading_intensity).toBeCloseTo(0.6, 1);
        expect(avec!.camera?.focus_method).toContain('MANUAL');
        expect(avec!.camera?.manual_focus_distance).toBeGreaterThan(500);
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
    },
    360_000,
  );

  it.runIf(testerReel)(
    'patio : import réel UE 5.9, lumiere indirecte, qui suit le soleil, BoxReflectionCapture, eau et brouillard volumétrique',
    () => {
      const { dossier, sortie, res } = lancerCompileUnreal('exemples/jeux/patio/patio.humalis', 'patio-ue');
      try {
        expect(res.status, res.stderr).toBe(0);
        expect(existsSync(join(sortie, 'Content', 'Cartes', 'Principale.umap'))).toBe(true);
        expect(existsSync(join(sortie, 'Content', 'Cartes', 'Avec.umap'))).toBe(true);
        expect(existsSync(join(sortie, 'Content', 'Cartes', 'Journee.umap'))).toBe(true);
        const rapport = JSON.parse(readFileSync(join(sortie, 'Saved', 'humalis-import.json'), 'utf8')) as {
          cartes: Record<
            string,
            {
              acteurs: number;
              reflets: unknown[];
              eaux: Array<{ blend_mode: string }>;
              brouillard?: { volumetric_fog: boolean };
              post_process?: { lumen_gi: boolean; lumen_update_speed?: number };
            }
          >;
        };
        expect(rapport.cartes.avec?.post_process?.lumen_gi).toBe(true);
        expect(rapport.cartes.avec?.reflets.length).toBe(1);
        expect(rapport.cartes.avec?.eaux.length).toBe(1);
        expect(rapport.cartes.avec?.eaux[0]?.blend_mode).toContain('TRANSLUCENT');
        expect(rapport.cartes.avec?.brouillard?.volumetric_fog).toBe(true);
        expect(rapport.cartes.journee?.post_process?.lumen_update_speed).toBeGreaterThanOrEqual(4);
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
    },
    360_000,
  );

  it.runIf(testerReel)(
    'foret : import réel UE 5.9, terrain vallee.png + matériau de pente et instances HISM',
    () => {
      const { dossier, sortie, res } = lancerCompileUnreal('exemples/jeux/foret/foret.humalis', 'foret-ue');
      try {
        expect(res.status, res.stderr).toBe(0);
        expect(existsSync(join(sortie, 'Content', 'Cartes', 'Principale.umap'))).toBe(true);
        const rapport = JSON.parse(readFileSync(join(sortie, 'Saved', 'humalis-import.json'), 'utf8')) as {
          terrains: Array<{ label: string; materiau_pente?: string }>;
          instances: Array<{ count: number; cull_distance_max: number }>;
        };
        expect(rapport.terrains.length).toBe(1);
        expect(rapport.terrains[0]?.materiau_pente).toBe('roche');
        expect(rapport.instances.length).toBe(1);
        expect(rapport.instances[0]?.count).toBeGreaterThanOrEqual(1);
        expect(rapport.instances[0]?.cull_distance_max).toBe(24000);
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
    },
    360_000,
  );

  it.runIf(testerReel)(
    'village : import réel UE 5.9, décors .hscene (maison, moulin, sapins) et repères',
    () => {
      const { dossier, sortie, res } = lancerCompileUnreal('exemples/jeux/village/village.humalis', 'village-ue');
      try {
        expect(res.status, res.stderr).toBe(0);
        expect(existsSync(join(sortie, 'Content', 'Cartes', 'Principale.umap'))).toBe(true);
        const rapport = JSON.parse(readFileSync(join(sortie, 'Saved', 'humalis-import.json'), 'utf8')) as {
          acteurs: number;
          modeles_importes: Record<string, number>;
          instances: Array<{ count: number }>;
        };
        expect(rapport.acteurs).toBeGreaterThan(8);
        expect(Object.keys(rapport.modeles_importes).some((k) => k.includes('maison.glb'))).toBe(true);
        expect(Object.keys(rapport.modeles_importes).some((k) => k.includes('moulin.glb'))).toBe(true);
        expect(rapport.instances.some((inst) => inst.count > 0)).toBe(true);
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
    },
    360_000,
  );

  it.runIf(testerReel && metalPret)(
    'rendu hors écran PNG (-RenderOffScreen) sur patio (exécuté seulement si MetalToolchain est installé)',
    () => {
      const { dossier, sortie, res } = lancerCompileUnreal('exemples/jeux/patio/patio.humalis', 'patio-capture');
      try {
        expect(res.status, res.stderr).toBe(0);
        const cap = spawnSync(
          ue!.editeurCmd,
          [join(sortie, 'Patio.uproject'), '-Unattended', '-NoSplash', '-RenderOffScreen', `-ExecutePythonScript=${join(sortie, 'Scripts', 'capturer_apercu.py')}`],
          { encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024 },
        );
        expect(cap.status, cap.stderr).toBe(0);
        expect(existsSync(join(sortie, 'Rendus', 'apercu.png'))).toBe(true);
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
    },
    360_000,
  );
});
