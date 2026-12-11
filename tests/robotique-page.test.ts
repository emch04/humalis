import { describe, it, expect } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { simulationsDeLApplication, verifierSimulationPourLaCible } from '../src/robotique/simulation-page.js';
import { construireProgrammeWasm } from '../src/robotique/lanceur.js';
import { dossierCacheHumalis } from '../src/cibles/commun/whisper-natif.js';
import { VERSION_MUJOCO } from '../src/robotique/mujoco.js';
import { dossierDEssai } from './aide-installation.js';

// Zone 5, S6 : la simulation dans une page (§ 5.6) : « simulation "salle" avec base_mobile et cerveau de 800 par 450 »
// et « recommencer la simulation "salle" ». MuJoCo et les programmes (compilés par Emscripten) tournent dans la page,
// le moteur 3d de Humalis dessine le monde.

const ATELIER = readFileSync(new URL('../exemples/robotique/atelier.humalis', import.meta.url), 'utf8');
const erreurs = (source: string) => {
  try { analyserSyntaxe(analyser(source)); } catch (e) { return [(e as Error).message]; }
  return compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);
};

describe('simulation "…" dans une page : la langue', () => {
  it('lit l\'élément et l\'action, et les porte jusqu\'à la représentation intermédiaire', () => {
    const p = analyserSyntaxe(analyser(ATELIER));
    const corps = p.pages[0]!.corps;
    expect(corps.find((i) => i.type === 'SimulationPage')).toEqual({ type: 'SimulationPage', monde: 'salle', avec: ['base_mobile', 'cerveau'], largeur: 800, hauteur: 450, ligne: 8 });
    const r = compiler(ATELIER);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(simulationsDeLApplication(r.application!)).toEqual({
      simulations: [{ monde: 'salle', avec: ['base_mobile', 'cerveau'], largeur: 800, hauteur: 450, ligne: 8 }],
      recommencees: [{ monde: 'salle', ligne: 11 }],
    });
  });

  it('refuse une taille mal écrite, l\'élément dans un événement, l\'action hors d\'un événement', () => {
    expect(erreurs('page "a" :\n    simulation "salle" avec base_mobile de 800\n')[0]).toMatch(/la taille a une largeur et une hauteur ; on écrit : simulation "salle" avec base_mobile et cerveau de 800 par 450/);
    expect(erreurs('page "a" :\n    bouton "B"\n    quand l\'utilisateur clique sur "B" :\n        simulation "salle" de 800 par 450\n')).toEqual(['4 : « simulation "salle" » est un élément de page : écrivez-le dans le corps de la page, pas dans un événement ni une fonction.']);
    expect(erreurs('page "a" :\n    simulation "salle" de 800 par 450\n    recommencer la simulation "salle"\n')).toEqual(['3 : « recommencer la simulation » ne s\'utilise que dans un événement (quand …).']);
  });

  it('la cible web seulement ; « recommencer » demande une simulation de ce nom', () => {
    const a = compiler(ATELIER).application!;
    expect(verifierSimulationPourLaCible(a, 'web')).toEqual([]);
    for (const cible of ['apple', 'android', 'windows', 'desktop', 'statique', 'godot']) {
      expect(verifierSimulationPourLaCible(a, cible).map((d) => d.message)).toEqual(['« simulation "salle" » tourne dans une page web (MuJoCo et les programmes en WebAssembly) : compilez avec --cible web ; les autres cibles ne la montrent pas encore.']);
    }
    const b = compiler(ATELIER.replace('recommencer la simulation "salle"', 'recommencer la simulation "cour"')).application!;
    expect(verifierSimulationPourLaCible(b, 'web').map((d) => d.message)).toEqual(['« recommencer la simulation "cour" » : aucune page ne montre ce monde (simulation "cour" avec … de 800 par 450).']);
  });

  it('la page produite : une toile, son module, le cœur du monde, le moteur 3d, les fichiers de la commande', () => {
    const a = compiler(ATELIER).application!;
    const fichiers = genererProjetMoteur(a, { nom: 'atelier', source: 'atelier.humalis', simulations: new Map<string, string | Buffer>([['simulation/salle/monde.json', '{}'], ['mujoco/mujoco.wasm', Buffer.from([0, 97, 115, 109])]]) });
    const page = [...fichiers.entries()].find(([n]) => n.startsWith('src/couches/'))![1];
    expect(page).toContain("simulationHumalis(");
    expect(page).toContain("monde: 'salle', largeur: 800, hauteur: 450");
    expect(page).toContain("void recommencerSimulationHumalis('salle');");
    expect(page).toMatch(/import \{[^}]*simulationHumalis[^}]*\} from '\.\.\/humalis\/simulation\.js'/);
    expect(fichiers.get('src/humalis/simulation.js')).toContain("import { simulerMonde, programmeWasm } from './monde.js';");
    expect(fichiers.get('src/humalis/monde.js')).toContain('export async function simulerMonde(o)');
    expect(fichiers.has('src/humalis/jeux3d.js')).toBe(true);
    expect(fichiers.get('public/humalis/simulation/salle/monde.json')).toBe('{}');
    expect(fichiers.has('public/humalis/mujoco/mujoco.wasm')).toBe(true);
  });

  it('refuse clairement un nœud qui voit : la vision (OpenCV) ne tourne pas encore dans une page', () => {
    const chemin = 'exemples/robotique/chercheur.humalis';
    const r = compiler(readFileSync(chemin, 'utf8'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fait = construireProgrammeWasm({ chemin, application: r.application! }, join(dossierDEssai('robotique-page'), 'vision'), '/emsdk-absent', '/cache-absent');
    expect(fait.erreur).toBe("chercheur.humalis : la vision (taches, lignes, marqueurs…) ne tourne pas encore dans une page : OpenCV n'y est pas compilé en WebAssembly. Lancez ce nœud dans le monde avec « humalis lancer … --monde … ».");
  });
});

// Le vrai essai : la page compilée (programmes par Emscripten), construite par Vite, ouverte dans Chromium.
const emsdk = process.env.EMSDK;
const navigateurs = process.env.PLAYWRIGHT_BROWSERS_PATH;
const mujocoEnCache = existsSync(join(dossierCacheHumalis(), 'mujoco', `wasm-${VERSION_MUJOCO}`, 'package', 'mujoco.js'));
const possible = Boolean(emsdk && existsSync(join(emsdk, 'emsdk_env.sh')) && navigateurs && existsSync(navigateurs) && mujocoEnCache);

describe.skipIf(!possible)('simulation "…" dans Chromium (emsdk, Playwright)', { timeout: 600_000 }, () => {
  it('la base roule dans la page, le moteur 3d la dessine, « Recommencer » la ramène au départ', async () => {
    const racine = dossierDEssai('robotique-page');
    mkdirSync(racine, { recursive: true });
    const sortie = mkdtempSync(join(racine, 'atelier-'));
    const cli = spawnSync('npx', ['tsx', 'src/cli.ts', 'compile', 'exemples/robotique/atelier.humalis', '--cible', 'web', '--sortie', sortie], { encoding: 'utf8' });
    expect(cli.status, cli.stderr).toBe(0);
    for (const f of ['base-mobile.mjs', 'base-mobile.wasm', 'cerveau.mjs', 'cerveau.wasm', 'monde.json']) expect(existsSync(join(sortie, 'public/humalis/simulation/salle', f))).toBe(true);
    expect(spawnSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: sortie, encoding: 'utf8' }).status).toBe(0);
    expect(spawnSync('npm', ['install', '--no-save', '--no-audit', '--no-fund', 'playwright@1.63.0'], { cwd: sortie, encoding: 'utf8' }).status).toBe(0);
    expect(spawnSync('npm', ['run', 'build'], { cwd: sortie, encoding: 'utf8' }).status).toBe(0);
    const serveur = spawn(join(sortie, 'node_modules/.bin/vite'), ['preview', '--host', '127.0.0.1', '--port', '4318', '--strictPort'], { cwd: sortie });
    const { chromium } = createRequire(join(sortie, 'package.json'))('playwright') as { chromium: { launch: (o: object) => Promise<any> } };
    await new Promise((ok) => setTimeout(ok, 2500));
    const navigateur = await chromium.launch({ channel: 'chromium' });
    try {
      const page = await navigateur.newPage({ viewport: { width: 1000, height: 700 } });
      const fautes: string[] = [];
      page.on('pageerror', (e: Error) => fautes.push(e.message));
      await page.goto('http://127.0.0.1:4318/');
      await page.waitForFunction(() => (document.querySelector('canvas.humalis-simulation') as HTMLCanvasElement | null)?.dataset.etat === 'en-cours', null, { timeout: 60_000 });
      const rapport = () => page.evaluate(() => (document.querySelector('canvas.humalis-simulation') as any).humalisSimulation.rapport());
      await page.waitForTimeout(5000);
      const r = await rapport();
      expect(r.temps).toBeGreaterThan(3);
      expect(r.robots.base.x).toBeGreaterThan(-2.5 + 0.8);
      expect(r.etats).toEqual({ base_mobile: 'normal', cerveau: 'normal' });
      const journal: string[] = await page.evaluate(() => (document.querySelector('canvas.humalis-simulation') as any).humalisSimulation.journal());
      expect(journal.some((l) => /monde : \/scan : distance devant/.test(l))).toBe(true);
      // Le moteur 3d a dessiné : la capture de la toile n'est pas une image uniforme (qui se compresse en quelques
      // centaines d'octets).
      const capture: Buffer = await page.locator('canvas.humalis-simulation').screenshot();
      expect(capture.length).toBeGreaterThan(8000);
      await page.getByRole('button', { name: 'Recommencer' }).click();
      await page.waitForTimeout(1500);
      const apres = await rapport();
      expect(apres.temps).toBeLessThan(r.temps);
      expect(apres.robots.base.x).toBeLessThan(r.robots.base.x);
      expect(fautes).toEqual([]);
    } finally {
      await navigateur.close();
      serveur.kill();
      rmSync(sortie, { recursive: true, force: true });
    }
  });
});
