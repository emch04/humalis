import { afterAll, describe, expect, it } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { trouverFfmpeg, trouverUnreal, verifierMetalToolchainMac } from '../../src/cibles/unreal/outils.js';

// Revue 4.1.0, recherche d'attaques sur la cible Unreal : ce qui ne se prouve que dans le vrai moteur. Ces essais se
// lancent avec HUMALIS_UNREAL (le dossier d'Unreal Engine 5.9), après « npm run build », un seul Unreal à la fois :
//   HUMALIS_UNREAL="…/UE_5.9" npx vitest run --maxWorkers=1 tests/revue-410/unreal-projet-reel.test.ts
// Sans HUMALIS_UNREAL ils sont sautés (et comptés comme tels) : ils ne prouvent alors rien.

const cli = fileURLToPath(new URL('../../dist/cli.js', import.meta.url));
const ue = process.env.HUMALIS_UNREAL ? trouverUnreal({ env: process.env }) : undefined;
const pret = Boolean(ue?.ok) && existsSync(cli) && verifierMetalToolchainMac().installe && Boolean(trouverFfmpeg()) && process.platform !== 'win32';

const dossiers: string[] = [];
function dossier(): string {
  const d = mkdtempSync(join(tmpdir(), 'humalis-reel-'));
  dossiers.push(d);
  return d;
}
afterAll(() => {
  for (const d of dossiers) rmSync(d, { recursive: true, force: true });
});

const scene = (nom: string) => `page "salon" :
    titre "${nom}"
    scene 3d "${nom}" de 320 par 180 avec description "${nom}" :
        camera a 0, 2, 6 regardant 0, 0, 0
        lumiere du soleil venant de 1, -2, -1 avec intensite 3
        cube a 0, 0, 0 de 1 par 1 par 1 avec couleur "#c0392b"
    sequence "${nom}" de 320 par 180 a 12 images par seconde :
        qualite apercu
        plan "${nom}" de 0 a 1 secondes :
            deplacer camera de 0, 2, 6 vers 2, 2, 6 regardant 0, 0, 0
`;

/** Les prises réseau d'un programme, vues par lsof (« -iUDP », ou « -iTCP -sTCP:LISTEN ») : la colonne NAME. */
function prises(pid: string, ...filtre: string[]): string[] {
  const r = spawnSync('lsof', ['-nP', '-a', '-p', pid, ...filtre], { encoding: 'utf8' });
  return r.stdout.split('\n').slice(1).filter(Boolean).map((ligne) => ligne.trim().split(/\s+/).slice(7).join(' '));
}

describe.skipIf(!pret)('avec le vrai Unreal Engine : ce que l\'éditeur ouvre sur le réseau pendant un rendu', () => {
  it('humalis filmer : l\'éditeur n\'écoute sur aucun port UDP (le bus de messages 230.0.0.1:6666 accepte des commandes de console)', async () => {
    const d = dossier();
    writeFileSync(join(d, 'film.humalis'), scene('film'));
    const enfant = spawn(process.execPath, [cli, 'filmer', 'film.humalis', '--qualite', 'apercu', '--echauffement', '0', '--projet', 'projet', '--sortie', 'film.mp4'], { cwd: d, stdio: ['ignore', 'ignore', 'pipe'] });
    let erreurs = '';
    enfant.stderr.on('data', (morceau: Buffer) => { erreurs += morceau.toString('utf8'); });
    const udp = new Set<string>();
    const ecoutes = new Set<string>();
    // Les adresses que l'éditeur appelle (statistiques d'Epic, par exemple) : notées pour le compte rendu, sans exigence.
    const sortants = new Set<string>();
    let editeursVus = 0;
    const minuterie = setInterval(() => {
      // Les éditeurs lancés pour ce projet (le nom du dossier, tiré au hasard, les désigne).
      const pids = spawnSync('pgrep', ['-f', `UnrealEditor.*${basename(d)}`], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
      editeursVus += pids.length;
      for (const pid of pids) {
        for (const prise of prises(pid, '-iUDP')) udp.add(prise);
        for (const prise of prises(pid, '-iTCP', '-sTCP:LISTEN')) ecoutes.add(prise);
        for (const prise of prises(pid, '-iTCP')) if (prise.includes('->')) sortants.add(prise.replace(/^.*->/, '').replace(/ \(.*$/, ''));
      }
    }, 1000);
    const code = await new Promise<number | null>((resolve) => enfant.on('close', resolve));
    clearInterval(minuterie);
    console.error(`Prises vues pendant le rendu — UDP : ${JSON.stringify([...udp])} ; TCP à l'écoute : ${JSON.stringify([...ecoutes])} ; TCP appelés : ${JSON.stringify([...sortants])}`);
    expect(code, erreurs.slice(-2000)).toBe(0);
    expect(existsSync(join(d, 'film.mp4'))).toBe(true);
    // L'essai a bien regardé l'éditeur pendant qu'il tournait.
    expect(editeursVus).toBeGreaterThan(5);
    // Aucune prise UDP ouverte à tout le réseau (« *:6666 », « *:53412 »…).
    expect([...udp].filter((prise) => prise.startsWith('*:'))).toEqual([]);
    // Aucune écoute TCP ouverte au réseau non plus (une écoute sur 127.0.0.1 reste sur la machine).
    expect([...ecoutes].filter((prise) => !/^(127\.0\.0\.1|\[::1\]|localhost):/.test(prise))).toEqual([]);
  }, 1_500_000);
});

describe.skipIf(!pret)('avec le vrai Unreal Engine : un dossier dont le chemin porte « .py »', () => {
  const humalis = (args: string[], cwd: string) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8', timeout: 1_200_000, maxBuffer: 64 * 1024 * 1024 });

  it('« demo.py films » à côté d\'un fichier « demo.py » : Unreal ne lance jamais ce fichier', () => {
    const d = dossier();
    const temoin = join(d, 'temoin.txt');
    // Le fichier que le greffon Python d'Unreal lançait, en coupant le chemin du script au premier « .py ».
    writeFileSync(join(d, 'demo.py'), `open(${JSON.stringify(temoin)}, "w").write("lancé par Unreal")\n`);
    mkdirSync(join(d, 'demo.py films'));
    writeFileSync(join(d, 'demo.py films', 'film.humalis'), scene('film'));
    const r = humalis(['compile', 'film.humalis', '--cible', 'unreal', '--sortie', 'sortie'], join(d, 'demo.py films'));
    expect(existsSync(temoin)).toBe(false);
    expect(r.status, r.stderr.slice(-1500)).toBe(1);
    expect(r.stderr).toMatch(/« \.py »/);
    expect(existsSync(join(d, 'demo.py films', 'sortie'))).toBe(false);
  }, 1_500_000);

  it('usage normal : dans « scène [1] été », le niveau est bien assemblé par le script du projet', () => {
    const d = dossier();
    const ici = join(d, 'scène [1] été');
    mkdirSync(ici);
    writeFileSync(join(ici, 'film.humalis'), scene('scène [1] été'));
    const r = humalis(['compile', 'film.humalis', '--cible', 'unreal', '--sortie', 'sortie'], ici);
    expect(r.status, r.stderr.slice(-1500)).toBe(0);
    expect(existsSync(join(ici, 'sortie', 'Content', 'Cartes', 'Principale.umap'))).toBe(true);
    expect(existsSync(join(ici, 'sortie', 'Saved', 'humalis-import.json'))).toBe(true);
  }, 1_500_000);
});
