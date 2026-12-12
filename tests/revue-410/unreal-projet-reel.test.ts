import { afterAll, describe, expect, it } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OPTIONS_UNREAL_FERMEES, trouverFfmpeg, trouverUnreal, verifierMetalToolchainMac } from '../../src/cibles/unreal/outils.js';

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

/** Les prises réseau d'un programme, vues par lsof (« -iUDP », ou « -iTCP -sTCP:LISTEN ») : la colonne NAME (« *:6666 »). */
function prises(pid: string, ...filtre: string[]): string[] {
  const r = spawnSync('lsof', ['-nP', '-a', '-p', pid, ...filtre], { encoding: 'utf8' });
  return r.stdout.split('\n').slice(1).filter(Boolean).map((ligne) => ligne.trim().split(/\s+/).slice(8).join(' '));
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
    const serveursDeTraces = new Set<string>();
    let editeursVus = 0;
    const minuterie = setInterval(() => {
      // Les éditeurs lancés pour ce projet (le nom du dossier, tiré au hasard, les désigne).
      const pids = spawnSync('pgrep', ['-f', `UnrealEditor.*${basename(d)}`], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
      editeursVus += pids.length;
      for (const pid of pids) {
        for (const prise of prises(pid, '-iUDP')) udp.add(prise);
        for (const prise of prises(pid, '-iTCP', '-sTCP:LISTEN')) ecoutes.add(prise);
        // Le serveur de traces qu'Unreal lance pour lui (« UnrealTraceServer fork --sponsor=<éditeur> ») écoute sur le réseau.
        if (spawnSync('pgrep', ['-f', `UnrealTraceServer.*--sponsor[= ]${pid}( |$)`], { encoding: 'utf8' }).stdout.trim() !== '') serveursDeTraces.add(pid);
        for (const prise of prises(pid, '-iTCP')) if (prise.includes('->')) sortants.add(prise.replace(/^.*->/, '').replace(/ \(.*$/, ''));
      }
    }, 1000);
    const code = await new Promise<number | null>((resolve) => enfant.on('close', resolve));
    clearInterval(minuterie);
    const vues = `Prises vues pendant le rendu — UDP : ${JSON.stringify([...udp])} ; TCP à l'écoute : ${JSON.stringify([...ecoutes])} ; TCP appelés : ${JSON.stringify([...sortants])}`;
    console.error(vues);
    // Pour le compte rendu : HUMALIS_JOURNAL_RESEAU=<fichier> garde ce qui a été vu.
    if (process.env.HUMALIS_JOURNAL_RESEAU) appendFileSync(process.env.HUMALIS_JOURNAL_RESEAU, `${vues} ; serveurs de traces : ${serveursDeTraces.size}\n`);
    expect(code, erreurs.slice(-2000)).toBe(0);
    expect(existsSync(join(d, 'film.mp4'))).toBe(true);
    // L'essai a bien regardé l'éditeur pendant qu'il tournait.
    expect(editeursVus).toBeGreaterThan(5);
    // Aucune prise UDP ouverte à tout le réseau (« *:6666 », « *:53412 »…).
    expect([...udp].filter((prise) => prise.startsWith('*:'))).toEqual([]);
    // Le serveur de traces d'Unreal (ports 1981 et 1989, ouverts au réseau) n'a pas été lancé pour ce rendu.
    expect([...serveursDeTraces]).toEqual([]);
    // Reste une écoute TCP que le moteur ouvre toujours et qu'aucune option ne ferme : sa commande de traces (1985, ou un
    // port voisin s'il est pris). Elle ne lance rien : elle règle l'envoi des traces. Rien d'autre n'écoute hors de la machine.
    expect([...ecoutes].filter((prise) => !/^(127\.0\.0\.1|\[::1\]|localhost):/.test(prise)).length).toBeLessThanOrEqual(1);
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

describe.skipIf(!pret)('avec le vrai Unreal Engine : un dossier reçu avec du code, et les statistiques d\'Epic', () => {
  it('un « Content/Python/init_unreal.py » déjà là est lancé par Unreal : la commande l\'a dit avant ; un projet repris sans lui ne dit rien', () => {
    const d = dossier();
    const humalis = () => spawnSync(process.execPath, [cli, 'compile', 'film.humalis', '--cible', 'unreal', '--sortie', 'projet'], { cwd: d, encoding: 'utf8', timeout: 1_200_000, maxBuffer: 64 * 1024 * 1024 });
    writeFileSync(join(d, 'film.humalis'), scene('film'));
    const neuf = humalis();
    expect(neuf.status, neuf.stderr.slice(-1500)).toBe(0);
    expect(neuf.stderr).not.toContain('Attention :');
    // Ce qu'Unreal a écrit lui-même dans le projet (Saved/Config, Content, Binaries…) ne fait rien dire.
    const repris = humalis();
    expect(repris.status, repris.stderr.slice(-1500)).toBe(0);
    expect(repris.stderr).not.toContain('Attention :');
    const temoin = join(d, 'temoin.txt');
    mkdirSync(join(d, 'projet', 'Content', 'Python'));
    writeFileSync(join(d, 'projet', 'Content', 'Python', 'init_unreal.py'), `open(${JSON.stringify(temoin)}, "w").write("lancé")\n`);
    const recu = humalis();
    expect(recu.status, recu.stderr.slice(-1500)).toBe(0);
    expect(readFileSync(temoin, 'utf8')).toBe('lancé');
    expect(recu.stderr).toMatch(/Attention : [^]*Content\/Python\/init_unreal\.py/);
  }, 3_000_000);

  it.skipIf(process.platform !== 'darwin')('les statistiques d\'usage ne partent pas, et le choix enregistré par l\'utilisateur dans l\'éditeur reste en place', () => {
    const d = dossier();
    writeFileSync(join(d, 'film.humalis'), scene('film'));
    expect(spawnSync(process.execPath, [cli, 'compile', 'film.humalis', '--cible', 'unreal', '--sans-importer', '--sortie', 'projet'], { cwd: d }).status).toBe(0);
    const script = join(d, 'quitter.py');
    writeFileSync(script, 'import unreal\nunreal.SystemLibrary.quit_editor()\n');
    // Un compte d'essai : le dossier personnel du programme est déplacé, jamais celui de la machine.
    for (const choix of ['aucun', 'False']) {
      const compte = join(d, `compte-${choix}`);
      const reglages = join(compte, 'Library', 'Application Support', 'Epic', 'UnrealEngine', '5.9', 'Saved', 'Config', 'MacEditor', 'EditorSettings.ini');
      mkdirSync(join(reglages, '..'), { recursive: true });
      if (choix !== 'aucun') writeFileSync(reglages, `[/Script/UnrealEd.AnalyticsPrivacySettings]\nbSendUsageData=${choix}\n\n`);
      const r = spawnSync((ue as { editeurCmd: string }).editeurCmd, [join(d, 'projet', 'Film.uproject'), '-Unattended', '-NoSplash', ...OPTIONS_UNREAL_FERMEES, '-RenderOffScreen', `-ExecutePythonScript=${script}`, '-stdout'], { encoding: 'utf8', timeout: 900_000, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, CFFIXED_USER_HOME: compte } });
      const envois = r.stdout.split('\n').filter((ligne) => /LogHttp.*datarouter\.ol\.epicgames\.com/.test(ligne));
      if (choix === 'aucun') {
        // L'éditeur essaie (c'est son réglage par défaut) ; chaque requête est refusée sur place, sans un octet envoyé.
        expect(envois.length, r.stdout.slice(-2000)).toBeGreaterThan(0);
        for (const envoi of envois) expect(envoi).toMatch(/completed with reason 'Other' after 0\.00s/);
      } else {
        expect(envois).toEqual([]);
        expect(existsSync(reglages)).toBe(true);
        expect(readFileSync(reglages, 'utf8')).toMatch(/bSendUsageData=False/);
      }
    }
  }, 3_000_000);
});
