import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { extname, join } from 'node:path';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import { sinus, cosinus } from '../src/cibles/commun/maths-exactes.js';
import { focaleEnChamp } from '../src/cibles/commun/camera-cinema.js';
import { courbeSequence, evaluerSpline, evaluerSequence } from '../src/cibles/commun/sequence-calcul.js';
import { jouerSurLeMoteur3d } from './aide-godot-jeux3d.js';

const DEMO_SEQUENCE = [
  'page "demo" :',
  '    variable voiture = fiche avec x 0 et y 0 et z 6 et rotation 0',
  '    variable parcours = [fiche avec x 5 et y 2 et z 10, fiche avec x 10 et y 3 et z 12, fiche avec x 16 et y 4 et z 16]',
  '    titre "Démo Séquence"',
  '    scene 3d "demo" de 960 par 540 avec description "Présentation d’une scène 3d" :',
  '        ciel avec heure 16,5 et nuages 0,2',
  '        lumiere du soleil venant de 0,7, -0,6, 0,4 avec intensite 3',
  '        lumiere ambiante 0,25',
  '        camera a 18, 4, 22 regardant 0, 2, 0 avec focale 35 millimetres',
  '        plan a 0, 0, 0 de 40 par 40 avec couleur "#5c6670"',
  '        cube a voiture.x, voiture.y, voiture.z de 2 par 1 par 4 avec couleur "#c62828"',
  '        cube a 0, 1,5, 0 de 4 par 3 par 3 avec couleur "#e0d8c8"',
  '    sequence "presentation" de 960 par 540 a 24 images par seconde :',
  '        qualite apercu',
  '        plan "arrivee" de 0 a 4 secondes :',
  '            deplacer camera de 18, 4, 22 vers 6, 2,5, 10 regardant 0, 2, 0 avec courbe douce',
  '            regler focale a 35 millimetres',
  '            animer heure du ciel de 16,5 vers 18,5',
  '            fondu depuis noir pendant 0,8 seconde',
  '        plan "voiture" de 4 a 8 secondes :',
  '            tourner camera autour de voiture a 5 metres et hauteur 1,6 metres de -30 a 45 degres',
  '            animer focale de 35 vers 85 millimetres',
  '            fondu vers noir pendant 1 seconde',
  '        plan "depart" de 8 a 10 secondes :',
  '            deplacer camera sur chemin parcours regardant voiture avec courbe douce',
  '            deplacer voiture de 0, 0, 6 vers 8, 0, 6 avec courbe douce',
  '            tourner voiture de 0, 0, 0 vers 0, 15, 0 degres avec courbe douce',
  '            regler focale a 50 millimetres et ouverture a 2,8',
].join('\n');

function trouverPlaywright(): string | undefined {
  const req = createRequire(import.meta.url);
  try {
    return req.resolve('playwright', { paths: [process.cwd(), ...(process.env.NODE_PATH ?? '').split(':').filter(Boolean)] });
  } catch {
    return undefined;
  }
}

const CHEMIN_PLAYWRIGHT = trouverPlaywright();

describe('Lecteur déterministe de séquence (calcul pur et moteur Humalis)', () => {
  it('évalue exactement courbe douce, linéaire, Catmull-Rom, orbite, focale, heure, objets et fondus', () => {
    expect(courbeSequence(0, 'douce')).toBe(0);
    expect(courbeSequence(0.25, 'douce')).toBe(0.25 * 0.25 * (3 - 2 * 0.25));
    expect(courbeSequence(0.5, 'douce')).toBe(0.5);
    expect(courbeSequence(1, 'douce')).toBe(1);
    expect(courbeSequence(0.25, 'lineaire')).toBe(0.25);

    const pts: [number, number, number][] = [[5, 2, 10], [10, 3, 12], [16, 4, 16]];
    expect(evaluerSpline(pts, 0)).toEqual([5, 2, 10]);
    expect(evaluerSpline(pts, 0.5)).toEqual([10, 3, 12]);
    expect(evaluerSpline(pts, 1)).toEqual([16, 4, 16]);

    const r = compiler(DEMO_SEQUENCE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const seq = r.application!.ecrans[0]!.sequences![0]!;
    const etatInit = {
      voiture: { x: 0, y: 0, z: 6, rotation: 0 },
      parcours: [{ x: 5, y: 2, z: 10 }, { x: 10, y: 3, z: 12 }, { x: 16, y: 4, z: 16 }],
    };

    // t = 0 : début du plan 1, fondu depuis noir = 1, focale = 35 mm, heure = 16,5
    const e0 = evaluerSequence(seq, 0, etatInit);
    expect(e0.plan).toBe('arrivee');
    expect(e0.camera?.oeil).toEqual([18, 4, 22]);
    expect(e0.camera?.cible).toEqual([0, 2, 0]);
    expect(e0.focale).toBe(35);
    expect(e0.champ).toBe(focaleEnChamp(35));
    expect(e0.heure).toBe(16.5);
    expect(e0.fonduNoir).toBe(1);

    // t = 1 : quart du plan 1 (u = 0.25, courbe douce k = 0.15625), fondu terminé = 0
    const e1 = evaluerSequence(seq, 1, etatInit);
    const k1 = 0.25 * 0.25 * (3 - 0.5);
    expect(e1.camera?.oeil).toEqual([18 + (6 - 18) * k1, 4 + (2.5 - 4) * k1, 22 + (10 - 22) * k1]);
    expect(e1.heure).toBe(16.5 + (18.5 - 16.5) * 0.25);
    expect(e1.fonduNoir).toBe(0);

    // t = 6 : milieu du plan 2 (orbite autour de voiture (0, 0, 6), u = 0.5, angle = 7.5°, focale animée = 60 mm)
    const e6 = evaluerSequence(seq, 6, etatInit);
    const rad6 = 7.5 * (Math.PI / 180);
    expect(e6.plan).toBe('voiture');
    expect(e6.camera?.oeil).toEqual([sinus(rad6) * 5, 1.6, 6 + cosinus(rad6) * 5]);
    expect(e6.camera?.cible).toEqual([0, 0, 6]);
    expect(e6.focale).toBe(60);
    expect(e6.champ).toBe(focaleEnChamp(60));
    expect(e6.fonduNoir).toBe(0);

    // t = 7.5 : milieu du fondu vers noir (0.5 s avant fin à 8 s) -> fonduNoir = 0.5
    const e75 = evaluerSequence(seq, 7.5, etatInit);
    expect(e75.fonduNoir).toBeCloseTo(0.5, 12);

    // t = 9 : milieu du plan 3 (chemin parcours à k = 0.5 → [10, 3, 12], voiture déplacée à [4, 0, 6], tournée à [0, 7.5, 0])
    const e9 = evaluerSequence(seq, 9, etatInit);
    expect(e9.plan).toBe('depart');
    expect(e9.camera?.oeil).toEqual([10, 3, 12]);
    expect(e9.camera?.cible).toEqual([4, 0, 6]); // regarde la voiture déplacée !
    expect(e9.positions['voiture']).toEqual([4, 0, 6]);
    expect(e9.rotations['voiture']).toEqual([0, 7.5, 0]);
    expect(e9.focale).toBe(50);
    expect(e9.ouverture).toBe(2.8);
  });

  it('produit les mêmes positions de caméra et focales au bit près dans le moteur web (60 Hz)', () => {
    const r = compiler(DEMO_SEQUENCE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const seq = r.application!.ecrans[0]!.sequences![0]!;
    const etatInit = {
      voiture: { x: 0, y: 0, z: 6, rotation: 0 },
      parcours: [{ x: 5, y: 2, z: 10 }, { x: 10, y: 3, z: 12 }, { x: 16, y: 4, z: 16 }],
    };

    const web = genererProjetMoteur(r.application!, { nom: 'demo', source: 'demo.humalis' });
    expect(web.has('src/humalis/sequence.js')).toBe(true);
    const textes = new Map<string, string>();
    for (const [k, v] of web) if (typeof v === 'string') textes.set(k, v);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-seq-web-'));
    try {
      // jouerSurLeMoteur3d appelle pas() puis releve() : l'image i correspond à t = (i + 1) / 60 s.
      const images = jouerSurLeMoteur3d(textes, dossier, 'src/couches/demo.js', { images: 540, entrees: [], largeur: 960, hauteur: 540 }) as {
        camera: { oeil: number[]; cible: number[]; champ: number };
        formes: { g: string; m: number[] }[];
      }[];
      for (const idx of [0, 59, 359, 539]) {
        const attendu = evaluerSequence(seq, (idx + 1) / 60, etatInit);
        const img = images[idx]!;
        expect(img.camera.champ).toBe(attendu.champ);
        expect(img.camera.oeil).toEqual(attendu.camera!.oeil);
        expect(img.camera.cible).toEqual(attendu.camera!.cible);
      }
      // À t = 9s (idx 539), le cube ancré sur voiture est à x = 4, y = 0, z = 6.
      const cubeVoiture = images[539]!.formes[1]!;
      expect(cubeVoiture.m[12]).toBe(4);
      expect(cubeVoiture.m[13]).toBe(0);
      expect(cubeVoiture.m[14]).toBe(6);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('supporte « jouer la sequence "…" » déclenchée par un événement', () => {
    const src = [
      'page "jeu" :',
      '    titre "Jeu"',
      '    scene 3d "monde" de 800 par 600 avec description "Monde 3d" :',
      '        camera a 0, 2, 10 regardant 0, 0, 0',
      '        cube a 0, 0, 0 de 1 par 1 par 1',
      '    sequence "intro" :',
      '        plan "zoom" de 0 a 2 secondes :',
      '            deplacer camera de 0, 2, 10 vers 0, 2, 4 regardant 0, 0, 0 avec lineaire',
      '            regler focale a 50 millimetres',
      '    quand la page se charge :',
      '        jouer la sequence "intro"',
    ].join('\n');
    const r = compiler(src);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const web = genererProjetMoteur(r.application!, { nom: 'jeu', source: 'jeu.humalis' });
    const couche = web.get('src/couches/jeu.js') as string;
    expect(couche).toContain('jouerSequenceHumalis');
  });

  it.runIf(CHEMIN_PLAYWRIGHT && process.env.HUMALIS_ESSAI_PLAYWRIGHT !== '0')(
    'joue la page de démonstration dans Chromium (Playwright) sans erreur et déplace la caméra',
    async () => {
      const r = compiler(DEMO_SEQUENCE);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const web = genererProjetMoteur(r.application!, { nom: 'demo', source: 'demo.humalis' });
      const dossier = mkdtempSync(join(tmpdir(), 'humalis-seq-pw-'));
      let serveur: ReturnType<typeof createServer> | undefined;
      try {
        for (const [chemin, contenu] of web) {
          const cible = join(dossier, chemin);
          mkdirSync(join(cible, '..'), { recursive: true });
          const b = octetsAEcrire(contenu);
          if (b) writeFileSync(cible, b);
          else writeFileSync(cible, contenu as string);
        }
        symlinkSync(join(process.cwd(), 'node_modules'), join(dossier, 'node_modules'));
        execFileSync(join(process.cwd(), 'node_modules/.bin/vite'), ['build', '--configLoader', 'native'], { cwd: dossier, stdio: 'pipe' });

        const dist = join(dossier, 'dist');
        const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
        serveur = createServer((req, res) => {
          const u = (req.url ?? '/').split('?')[0]!;
          if (u === '/favicon.ico') { res.writeHead(204); res.end(); return; }
          const fichier = join(dist, u === '/' ? 'index.html' : u);
          try {
            const octets = readFileSync(fichier);
            res.writeHead(200, { 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream' });
            res.end(octets);
          } catch {
            res.writeHead(404);
            res.end();
          }
        });
        await new Promise<void>((ok) => serveur!.listen(0, '127.0.0.1', ok));
        const port = (serveur.address() as { port: number }).port;

        const req = createRequire(import.meta.url);
        const { chromium } = req(CHEMIN_PLAYWRIGHT!);
        const navigateur = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
        try {
          const page = await navigateur.newPage({ viewport: { width: 1024, height: 700 } });
          const erreurs: string[] = [];
          page.on('pageerror', (e: Error) => erreurs.push(e.message));
          page.on('console', (m: { type(): string; text(): string }) => {
            if (m.type() === 'error') erreurs.push(m.text());
          });
          await page.goto(`http://127.0.0.1:${port}/`);
          await page.waitForSelector('canvas.humalis-scene');
          await page.waitForFunction(() => Boolean((window as unknown as { __humalisSequence?: unknown }).__humalisSequence));

          // Cherche à t = 1s (plan arrivee) puis t = 6s (plan voiture) puis t = 9s (plan depart) et capture les pixels.
          const lireEtatEtCapture = async (t: number) => {
            const etat = await page.evaluate((temps: number) => {
              const api = (window as unknown as { __humalisSequence: { allerA(t: number): unknown } }).__humalisSequence;
              return api.allerA(temps);
            }, t);
            await page.waitForTimeout(120);
            const toile = await page.$('canvas.humalis-scene');
            const png = await page.screenshot({ clip: await toile!.boundingBox() });
            return { etat: etat as { plan: string; focale: number; champ: number; camera: { oeil: number[]; cible: number[] }; fonduNoir: number }, png };
          };

          const c0 = await lireEtatEtCapture(0);
          expect(c0.etat.fonduNoir).toBe(1);

          const c1 = await lireEtatEtCapture(1);
          expect(c1.etat.plan).toBe('arrivee');
          expect(c1.etat.focale).toBe(35);
          expect(c1.etat.champ).toBe(focaleEnChamp(35));
          expect(c1.etat.fonduNoir).toBe(0);

          const c6 = await lireEtatEtCapture(6);
          expect(c6.etat.plan).toBe('voiture');
          expect(c6.etat.focale).toBe(60);
          expect(c6.etat.champ).toBe(focaleEnChamp(60));

          const c9 = await lireEtatEtCapture(9);
          expect(c9.etat.plan).toBe('depart');
          expect(c9.etat.camera.oeil).toEqual([10, 3, 12]);
          expect(c9.etat.camera.cible).toEqual([4, 0, 6]);

          // Les images capturées changent réellement entre t = 0 (noir), t = 1, t = 6 et t = 9.
          expect(Buffer.compare(c0.png, c1.png)).not.toBe(0);
          expect(Buffer.compare(c1.png, c6.png)).not.toBe(0);
          expect(Buffer.compare(c6.png, c9.png)).not.toBe(0);
          expect(erreurs).toEqual([]);
        } finally {
          await navigateur.close();
        }
      } finally {
        serveur?.close();
        rmSync(dossier, { recursive: true, force: true });
      }
    },
    60000,
  );
});
