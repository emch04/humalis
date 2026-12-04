// Revue de sécurité 4.0.0, zone 6 (R400-Z6-7) : le panneau de « humalis developper » (port du site + 1) sert
// l'inspecteur, dont le script contient le chemin absolu du projet (donc le nom du compte de la machine). Il refuse une
// page d'un autre site, mais une page servie par un autre port de localhost est du même site : chargé par une balise
// <script>, l'inspecteur n'envoie pas d'« Origin » et s'exécute chez elle, qui lit le chemin dans ses liens.
//
// Rejouer : npm run build && npx vitest run tests/revue-400/z6-developper-panneau.test.ts
// (Chromium : celui de Playwright dans ~/Library/Caches/ms-playwright, ou HUMALIS_CHROMIUM=<chemin>.)
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

function chromium(): string | undefined {
  if (process.env.HUMALIS_CHROMIUM) return process.env.HUMALIS_CHROMIUM;
  const cache = join(homedir(), 'Library', 'Caches', 'ms-playwright');
  if (!existsSync(cache)) return undefined;
  for (const d of readdirSync(cache).filter((n) => n.startsWith('chromium_headless_shell-')).sort().reverse()) {
    for (const sous of readdirSync(join(cache, d))) {
      const exe = join(cache, d, sous, 'chrome-headless-shell');
      if (existsSync(exe)) return exe;
    }
  }
  return undefined;
}
const CHROMIUM = chromium();
const CLI = resolve('dist/cli.js');
const PORT = 41000 + Math.floor(Math.random() * 2000) * 2;

let projet: string;
let developpeur: ChildProcess | undefined;
let hostile: Server;
let portHostile: number;
const rapports: ((r: Record<string, unknown>) => void)[] = [];

const page = `<!doctype html><meta charset="utf-8"><body><script>
  // La page prépare de fausses « couches » de variables : l'inspecteur y fabrique ses liens vers les fichiers.
  window.__humalisCouches = [{ page: 'x', lieu: 'app.humalis:1', variables: {} }];
</script>
<script src="http://localhost:${PORT + 1}/inspecteur.js"></script>
<script>
  setTimeout(async () => {
    let chemin = 'rien';
    try {
      const etat = window.__humalisInspecteur;
      if (etat) { etat.ouvert = true; etat.onglet = 'variables'; window.dispatchEvent(new Event('humalis:couches')); }
      const lien = document.getElementById('humalis-inspecteur')?.shadowRoot?.querySelector('a.lieu');
      chemin = lien ? decodeURI(lien.getAttribute('href')) : (etat ? 'script exécuté, aucun lien' : 'script refusé');
    } catch (e) { chemin = 'erreur : ' + e.message; }
    await fetch('/rapport', { method: 'POST', body: JSON.stringify({ chemin }) });
  }, 1500);
</script>`;

beforeAll(async () => {
  if (!CHROMIUM) return;
  projet = mkdtempSync(join(tmpdir(), 'humalis-r400-z6-developper-'));
  writeFileSync(join(projet, 'app.humalis'), 'page "accueil" :\n    titre "Accueil"\n    variable n = 1\n    texte "{n}"\n');
  // Le site produit d'abord, puis les dépendances du dépôt (Vite) à sa place : pas d'installation par le réseau.
  const sortie = join(projet, '.humalis', 'web');
  mkdirSync(join(projet, '.humalis'), { recursive: true });
  spawnSync(process.execPath, [CLI, 'compile', 'app.humalis', '--cible', 'web', '--sortie', sortie, '--diagnostics-port', String(PORT + 1)], { cwd: projet });
  symlinkSync(resolve('node_modules'), join(sortie, 'node_modules'));
  developpeur = spawn(process.execPath, [CLI, 'developper', 'app.humalis', '--port', String(PORT)], { cwd: projet, detached: true, stdio: 'ignore' });
  const fin = Date.now() + 30_000;
  for (;;) {
    try { if ((await fetch(`http://localhost:${PORT + 1}/diagnostics`, { headers: { origin: `http://localhost:${PORT}` } })).status === 200) break; } catch { /* pas encore */ }
    if (Date.now() > fin) throw new Error('humalis developper n’a pas démarré');
    await new Promise((ok) => setTimeout(ok, 300));
  }
  hostile = createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/rapport') {
      let corps = '';
      req.on('data', (d: Buffer) => { corps += d.toString(); });
      req.on('end', () => { res.end('ok'); rapports.shift()?.(JSON.parse(corps) as Record<string, unknown>); });
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(page);
  });
  await new Promise<void>((ok) => hostile.listen(0, '127.0.0.1', ok));
  portHostile = (hostile.address() as { port: number }).port;
}, 90_000);

afterAll(() => {
  hostile?.close();
  if (developpeur?.pid) { try { process.kill(-developpeur.pid, 'SIGTERM'); } catch { /* déjà arrêté */ } }
  if (projet) rmSync(projet, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

async function ouvrir(adresse: string): Promise<Record<string, unknown>> {
  const profil = mkdtempSync(join(tmpdir(), 'humalis-r400-z6-chromium-'));
  const rapport = new Promise<Record<string, unknown>>((ok) => rapports.push(ok));
  const navigateur = spawn(CHROMIUM!, ['--headless', '--disable-gpu', '--no-first-run', `--user-data-dir=${profil}`, adresse], { stdio: 'ignore' });
  try {
    return await Promise.race([rapport, new Promise<never>((_, non) => setTimeout(() => non(new Error('pas de rapport')), 45_000))]);
  } finally {
    const fini = new Promise((ok) => navigateur.once('exit', ok));
    navigateur.kill('SIGKILL');
    await fini;
    rmSync(profil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

describe.skipIf(!CHROMIUM)('R400-Z6-7 : le panneau de « humalis developper » face à une page d’un autre port', () => {
  for (const [genre, hote] of [['le même site (localhost, autre port)', 'localhost'], ['un autre site (127.0.0.1, autre port)', '127.0.0.1']] as const) {
    it(`depuis ${genre}, la page ne lit pas le chemin du projet`, async () => {
      const r = await ouvrir(`http://${hote}:${portHostile}/`);
      expect(String(r.chemin)).not.toContain(projet);
      expect(r.chemin).toBe('script refusé');
    }, 60_000);
  }

  it('témoin : le site en développement, lui, a bien son inspecteur', async () => {
    const r = await fetch(`http://localhost:${PORT + 1}/inspecteur.js`, { headers: { origin: `http://localhost:${PORT}` } });
    expect(r.status).toBe(200);
    expect(await r.text()).toContain(JSON.stringify(projet));
    // Sans origine (une balise script ordinaire, un autre programme) ou avec celle d'un autre port : refusé.
    expect((await fetch(`http://localhost:${PORT + 1}/inspecteur.js`)).status).toBe(403);
    expect((await fetch(`http://localhost:${PORT + 1}/inspecteur.js`, { headers: { origin: `http://localhost:${PORT + 7}` } })).status).toBe(403);
    expect((await fetch(`http://localhost:${PORT + 1}/diagnostics`, { headers: { origin: 'null' } })).status).toBe(403);
  });

  it('témoin dans Chromium : la page du site en développement charge son inspecteur et voit ses liens', async () => {
    const reponse = await fetch(`http://localhost:${PORT}/`);
    const html = await reponse.text();
    expect(html).toContain(`<script crossorigin src="http://localhost:${PORT + 1}/inspecteur.js">`);
    const profil = mkdtempSync(join(tmpdir(), 'humalis-r400-z6-chromium-'));
    // La page du site, ouverte dans Chromium : l'inspecteur s'y installe (window.__humalisInspecteur).
    const sortie = spawnSync(CHROMIUM!, ['--headless', '--disable-gpu', '--no-first-run', `--user-data-dir=${profil}`, '--virtual-time-budget=5000', '--dump-dom', `http://localhost:${PORT}/`], { encoding: 'utf8', timeout: 45_000 });
    rmSync(profil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    expect(sortie.stdout).toContain('id="humalis-inspecteur"');
  }, 60_000);
});
