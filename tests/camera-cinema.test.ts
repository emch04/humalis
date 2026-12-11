import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetGodot } from '../src/cibles/godot/projet.js';
import { arcTangente } from '../src/cibles/commun/maths-exactes.js';
import { focaleEnChamp, flouDeOuverture } from '../src/cibles/commun/camera-cinema.js';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import type { FormeRI, SceneRI } from '../src/ri/jeux.js';
import { jouerSurLeMoteur3d, jouerDansGodot3d } from './aide-godot-jeux3d.js';

const GODOT = process.env.HUMALIS_GODOT;

function compilerPage(lignesScene: string, avant = '') {
  const source = [
    'page "studio" :',
    ...(avant ? avant.split('\n').map((l) => `    ${l}`) : []),
    '    titre "Studio"',
    '    scene 3d "studio" de 1280 par 720 avec description "Studio photo" :',
    ...lignesScene.split('\n').map((l) => `        ${l}`),
  ].join('\n');
  return compiler(source);
}

function erreursDe(lignesScene: string, avant = ''): string[] {
  return compilerPage(lignesScene, avant)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => d.message);
}

describe('P1 — caméra cinéma (focale et ouverture)', () => {
  it('convertit exactement la focale plein format (36 × 24 mm) en angle de champ vertical', () => {
    for (const f of [10, 24, 35, 50, 85, 135, 200, 300]) {
      const attendu = 2 * arcTangente(12 / f) * (180 / Math.PI);
      expect(focaleEnChamp(f)).toBe(attendu);
    }
    // 200 mm et 300 mm descendent sous 10° : ne doivent pas être coupés à 10°.
    expect(focaleEnChamp(200)).toBeLessThan(7);
    expect(focaleEnChamp(300)).toBeLessThan(5);
    expect(focaleEnChamp(300)).toBeGreaterThan(4.5);
  });

  it('convertit l’ouverture en flou de mise au point (f/2,8 = 0,5 ; f/1,4 = 1 ; f/16 ≈ 0,0875)', () => {
    expect(flouDeOuverture(2.8)).toBeCloseTo(0.5, 12);
    expect(flouDeOuverture(1.4)).toBe(1);
    expect(flouDeOuverture(1)).toBe(1);
    expect(flouDeOuverture(8)).toBeCloseTo(1.4 / 8, 12);
    expect(flouDeOuverture(22)).toBeCloseTo(1.4 / 22, 12);
  });

  it('accepte focale et ouverture sur camera a … regardant … et camera qui suit …', () => {
    const r1 = compilerPage('camera a 12, 2,5, 16 regardant 0, 1,5, 0 avec focale 35 millimetres et ouverture 2,8\ncube a 0, 0, 0 de 1 par 1 par 1');
    expect(r1.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const scene = r1.application!.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
    const cam = scene.corps[0] as FormeRI;
    expect(cam.genre).toBe('vue');
    expect(cam.focale).toEqual({ type: 'nombre', valeur: 35 });
    expect(cam.ouverture).toEqual({ type: 'nombre', valeur: 2.8 });

    const r2 = compilerPage(
      'camera qui suit voiture a 6 metres derriere avec focale 50 millimetres\ncube a voiture.x, voiture.y, voiture.z de 2 par 1 par 4',
      'variable voiture = fiche avec x 0 et y 0 et z 0',
    );
    expect(r2.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const scene2 = r2.application!.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
    const cam2 = scene2.corps[0] as FormeRI;
    expect(cam2.genre).toBe('poursuite');
    expect(cam2.focale).toEqual({ type: 'nombre', valeur: 50 });

    // Unité courte « mm », ouverture seule, champ de vision + ouverture, variables dynamiques.
    expect(erreursDe('camera a 0, 2, 8 regardant 0, 0, 0 avec focale 85 mm\ncube a 0, 0, 0 de 1 par 1 par 1')).toEqual([]);
    expect(erreursDe('camera a 0, 2, 8 regardant 0, 0, 0 avec ouverture 2,8\ncube a 0, 0, 0 de 1 par 1 par 1')).toEqual([]);
    expect(erreursDe('camera a 0, 2, 8 regardant 0, 0, 0 avec champ de vision 60 degres et ouverture 4\ncube a 0, 0, 0 de 1 par 1 par 1')).toEqual([]);
    expect(erreursDe('camera a 0, 2, 8 regardant 0, 0, 0 avec focale f millimetres et ouverture o\ncube a 0, 0, 0 de 1 par 1 par 1', 'variable f = 50\nvariable o = 2,8')).toEqual([]);
  });

  it('refuse focale avec champ de vision, les valeurs hors bornes et les mauvaises unités', () => {
    expect(erreursDe('camera a 0, 2, 8 regardant 0, 0, 0 avec champ de vision 60 degres et focale 35 millimetres\ncube a 0, 0, 0 de 1 par 1 par 1').join('\n')).toMatch(/focale.*champ de vision|champ de vision.*focale/i);
    expect(erreursDe('camera a 0, 2, 8 regardant 0, 0, 0 avec focale 35 millimetres et champ de vision 60 degres\ncube a 0, 0, 0 de 1 par 1 par 1').join('\n')).toMatch(/focale.*champ de vision|champ de vision.*focale/i);
    expect(erreursDe('camera a 0, 2, 8 regardant 0, 0, 0 avec focale 5 millimetres\ncube a 0, 0, 0 de 1 par 1 par 1').join('\n')).toMatch(/10.*300/);
    expect(erreursDe('camera a 0, 2, 8 regardant 0, 0, 0 avec focale 400 millimetres\ncube a 0, 0, 0 de 1 par 1 par 1').join('\n')).toMatch(/10.*300/);
    expect(erreursDe('camera a 0, 2, 8 regardant 0, 0, 0 avec ouverture 0,5\ncube a 0, 0, 0 de 1 par 1 par 1').join('\n')).toMatch(/1.*22/);
    expect(erreursDe('camera a 0, 2, 8 regardant 0, 0, 0 avec ouverture 32\ncube a 0, 0, 0 de 1 par 1 par 1').join('\n')).toMatch(/1.*22/);
    expect(erreursDe('camera a 0, 2, 8 regardant 0, 0, 0 avec focale "large" millimetres\ncube a 0, 0, 0 de 1 par 1 par 1').join('\n')).toMatch(/nombre/i);
    expect(erreursDe('camera a 0, 2, 8 regardant 0, 0, 0 avec ouverture "petite"\ncube a 0, 0, 0 de 1 par 1 par 1').join('\n')).toMatch(/nombre/i);
    expect(erreursDe('camera a 0, 2, 8 regardant 0, 0, 0 avec focale 35 degres\ncube a 0, 0, 0 de 1 par 1 par 1').join('\n')).toMatch(/millimetres|mm|ne va pas/i);
    expect(erreursDe('cube a 0, 0, 0 de 1 par 1 par 1 avec focale 35 millimetres').join('\n')).toMatch(/ne se règle pas ici/i);
  });

  it('produit la conversion exacte sur les cinq cibles (web, Apple, Android, Windows et Godot)', () => {
    const r = compilerPage([
      'rendu realiste',
      'mise au point a 8 metres',
      'camera a 12, 2,5, 16 regardant 0, 1,5, 0 avec focale 35 millimetres et ouverture 2,8',
      'cube a 0, 0, 0 de 1 par 1 par 1',
    ].join('\n'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const app = r.application!;
    const opts = { nom: 'studio', source: 'studio.humalis' };

    const web = genererProjetMoteur(app, opts);
    const webAll = [...web.values()].filter((v): v is string => typeof v === 'string').join('\n');
    expect(web.get('src/humalis/jeux3d.js') as string).toContain('arcTangenteExactHumalis');
    expect(webAll).toContain('fc: 35');
    expect(webAll).toContain('ou: 2.8');

    const apple = genererProjetApple(app, opts).fichiers;
    const swiftAll = [...apple.values()].filter((v): v is string => typeof v === 'string').join('\n');
    expect(swiftAll).toContain('arcTangenteExactHumalis');
    expect(swiftAll).toContain('focale: 35');
    expect(swiftAll).toContain('ouverture: 2.8');

    const android = genererProjetAndroid(app, opts).fichiers;
    const ktAll = [...android.values()].filter((v): v is string => typeof v === 'string').join('\n');
    expect(ktAll).toContain('arcTangenteExactHumalis');
    expect(ktAll).toContain('focale = nombre(35.0)');
    expect(ktAll).toContain('ouverture = nombre(2.8)');

    const windows = genererProjetWindows(app, opts).fichiers;
    const csAll = [...windows.values()].filter((v): v is string => typeof v === 'string').join('\n');
    expect(csAll).toContain('MathsExactes.ArcTangente');
    expect(csAll).toMatch(/Focale = .*35/);
    expect(csAll).toMatch(/Ouverture = .*2\.8/);

    const godot = genererProjetGodot(app, opts).fichiers;
    const gdJeux3d = godot.get('humalis_jeux3d.gd') as string;
    const gdJeu = godot.get('jeu.gd') as string;
    const tscn = godot.get('principale.tscn') as string;
    expect(gdJeux3d).toContain('H.arc_tangente_js');
    expect(gdJeu).toContain('"focale": 35');
    expect(gdJeu).toContain('"ouverture": 2.8');
    // Dans principale.tscn, la caméra statique a le champ exact correspondant à 35 mm (~37.8493°).
    expect(tscn).toMatch(/fov = 37\.849/);
  });

  it('calcule au bit près le même angle de champ dans le moteur web pour 35 mm et 200 mm', () => {
    for (const f of [35, 200]) {
      const r = compilerPage(`camera a 10, 3, 12 regardant 0, 1, 0 avec focale ${f} millimetres et ouverture 2,8\ncube a 0, 0, 0 de 1 par 1 par 1`);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const web = genererProjetMoteur(r.application!, { nom: 'studio', source: 'studio.humalis' });
      const textes = new Map<string, string>();
      for (const [k, v] of web) if (typeof v === 'string') textes.set(k, v);
      const dossier = mkdtempSync(join(tmpdir(), 'humalis-p1-web-'));
      try {
        const images = jouerSurLeMoteur3d(textes, dossier, 'src/couches/studio.js', { images: 2, entrees: [], largeur: 1280, hauteur: 720 }) as { camera: { champ: number } }[];
        expect(images[0]!.camera.champ).toBe(focaleEnChamp(f));
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
    }
  });

  it.runIf(GODOT)('calcule le même angle de champ dans Godot (35 mm et 200 mm)', () => {
    for (const f of [35, 200]) {
      const r = compilerPage(`camera a 10, 3, 12 regardant 0, 1, 0 avec focale ${f} millimetres et ouverture 2,8\ncube a 0, 0, 0 de 1 par 1 par 1`);
      const { fichiers } = genererProjetGodot(r.application!, { nom: 'studio', source: 'studio.humalis' });
      const dossier = mkdtempSync(join(tmpdir(), 'humalis-p1-godot-'));
      try {
        for (const [chemin, contenu] of fichiers) {
          const cible = join(dossier, chemin);
          mkdirSync(dirname(cible), { recursive: true });
          const binaire = octetsAEcrire(contenu);
          if (binaire) writeFileSync(cible, binaire);
          else writeFileSync(cible, contenu as string);
        }
        const images = jouerDansGodot3d(GODOT!, dossier, { images: 2, entrees: [] }) as { camera: { champ: number } }[];
        expect(images[0]!.camera.champ).toBeCloseTo(focaleEnChamp(f), 4);
      } finally {
        rmSync(dossier, { recursive: true, force: true });
      }
    }
  });
});
