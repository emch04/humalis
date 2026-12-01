// Vérifie en vrai la 3D et la physique du moteur web (niveaux 3 et 4 des jeux) : compile
// exemples/jeux/garage/garage.humalis, installe ses paquets (dont jolt-physics), l'assemble avec Vite, le sert, puis le
// joue dans Chromium (WebGL 2, par SwiftShader sans carte) : le ciel, le sol, la voiture et les caisses tombées sont
// dessinés, les modèles s'animent, la voiture avance, freine, recule jusqu'au mur (un vrai contact), la caméra ne
// traverse pas le mur, et rien ne casse.
//
// Lancer : npm run build && node scripts/essai-garage.mjs [dossier-de-travail]
// Il faut Playwright : npm i --no-save playwright (ou NODE_PATH vers un dossier qui l'a déjà).
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const travail = resolve(process.argv[2] ?? join(tmpdir(), 'humalis-essai-garage'));
mkdirSync(travail, { recursive: true });
const racine = process.cwd();
const require = createRequire(import.meta.url);
const { chromium } = require(require.resolve('playwright', { paths: [racine, ...(process.env.NODE_PATH ?? '').split(':').filter(Boolean)] }));

const problemes = [];
const verifier = (condition, message) => {
  if (!condition) problemes.push(message);
  console.log(`${condition ? '✓' : '✗'} ${message}`);
};

const dossier = join(travail, 'garage');
execFileSync('node', [join(racine, 'dist/cli.js'), 'compile', join(racine, 'exemples/jeux/garage/garage.humalis'), '--cible', 'web', '--sortie', dossier], { stdio: ['ignore', 'ignore', 'inherit'] });
if (!existsSync(join(dossier, 'node_modules', 'jolt-physics'))) execFileSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: dossier, stdio: 'inherit' });
execFileSync('npx', ['vite', 'build', '--logLevel', 'warn'], { cwd: dossier, stdio: 'inherit' });
const site = join(dossier, 'dist');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.wav': 'audio/wav', '.png': 'image/png' };
const serveur = createServer((requete, reponse) => {
  let fichier = join(site, decodeURIComponent(new URL(requete.url, 'http://x').pathname));
  if (existsSync(fichier) && statSync(fichier).isDirectory()) fichier = join(fichier, 'index.html');
  if (!existsSync(fichier)) {
    reponse.writeHead(404);
    reponse.end();
    return;
  }
  reponse.writeHead(200, { 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream' });
  reponse.end(readFileSync(fichier));
});
await new Promise((ok) => serveur.listen(0, ok));
const adresse = `http://localhost:${serveur.address().port}/`;

const navigateur = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await navigateur.newPage({ viewport: { width: 900, height: 800 } });
const erreurs = [];
page.on('pageerror', (e) => erreurs.push(e.message));
page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
await page.goto(adresse);
await page.waitForSelector('canvas.humalis-scene');
await page.waitForTimeout(2500);

/** Les pixels de la scène, réduits à 160 × 100 : une capture de l'écran, relue dans la page (le canvas WebGL ne garde pas son dessin). */
const pixels = async () => {
  const toile = await page.$('canvas.humalis-scene');
  const png = await page.screenshot({ clip: await toile.boundingBox() });
  return page.evaluate(async (b64) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + b64;
    await image.decode();
    const copie = document.createElement('canvas');
    copie.width = 160;
    copie.height = 100;
    const ctx = copie.getContext('2d');
    ctx.drawImage(image, 0, 0, 160, 100);
    return [...ctx.getImageData(0, 0, 160, 100).data];
  }, png.toString('base64'));
};
const pixel = (p, x, y) => p.slice((y * 160 + x) * 4, (y * 160 + x) * 4 + 3);
const rougeAuMilieu = (p) => {
  let n = 0;
  for (let y = 30; y < 90; y++) for (let x = 50; x < 110; x++) { const [r, g, b] = pixel(p, x, y); if (r > 90 && r > g * 1.8 && r > b * 1.8) n++; }
  return n;
};
const ecart = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
const heurts = async () => Number((await page.textContent('main')).match(/Heurts\s*:\s*(\d+)/)?.[1] ?? -1);

let p = await pixels();
const [r0, g0, b0] = pixel(p, 80, 3);
verifier(b0 > 150 && b0 > r0 + 40, `le ciel est dessiné en haut (${r0}, ${g0}, ${b0})`);
const [rs, gs, bs] = pixel(p, 140, 95);
verifier(Math.abs(rs - gs) < 25 && Math.abs(gs - bs) < 25 && rs > 80, `le sol de béton est dessiné en bas (${rs}, ${gs}, ${bs})`);
verifier(rougeAuMilieu(p) > 100, `la voiture rouge (modèle glTF) est au milieu (${rougeAuMilieu(p)} pixels rouges)`);

// Sans rien toucher, les modèles s'animent (les roues tournent) : l'image change.
const avant = await pixels();
await page.waitForTimeout(400);
verifier(ecart(avant, await pixels()) > 0.05, 'les modèles s’animent : l’image change sans que rien ne bouge');

// Les caisses sont tombées devant la voiture (le bois, au milieu de l'image).
let bois = 0;
for (let y = 10; y < 60; y++) for (let x = 60; x < 100; x++) { const [r, g, b] = pixel(p, x, y); if (r > 70 && r < 200 && g > 40 && g < r * 0.85 && b < g * 0.7) bois++; }
verifier(bois > 20, `les caisses de bois sont tombées devant la voiture (${bois} pixels)`);

const kmh = async () => Number((await page.textContent('main')).match(/(\d+)\s*km\/h/)?.[1] ?? -1);
// La voiture avance sur ses roues, puis freine.
await page.keyboard.down('ArrowUp');
await page.waitForTimeout(1500);
const lancee = await kmh();
await page.keyboard.up('ArrowUp');
verifier(lancee > 5, `la voiture avance (${lancee} km/h)`);
await page.keyboard.down('Space');
await page.waitForTimeout(2500);
await page.keyboard.up('Space');
verifier((await kmh()) < 3, `elle freine jusqu’à l’arrêt (${await kmh()} km/h)`);

// Elle recule jusqu'au mur : le choc compte (un vrai contact), et la caméra reste devant le mur.
await page.keyboard.down('ArrowDown');
for (let i = 0; i < 20 && (await heurts()) === 0; i++) await page.waitForTimeout(500);
await page.keyboard.up('ArrowDown');
verifier((await heurts()) > 0, `la voiture recule jusqu’au mur et le heurte (${await heurts()})`);
await page.waitForTimeout(800);
p = await pixels();
verifier(rougeAuMilieu(p) > 100, 'la caméra ne traverse pas le mur : elle monte au-dessus de la voiture, qu’on voit toujours');

verifier(erreurs.length === 0, `aucune erreur dans la page${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await page.screenshot({ path: join(travail, 'garage.png') });
await navigateur.close();
serveur.close();
if (problemes.length) {
  console.log(`\n${problemes.length} problème(s). Capture : ${join(travail, 'garage.png')}`);
  process.exit(1);
}
console.log(`\nLa 3D et la physique du moteur web marchent dans Chromium. Capture : ${join(travail, 'garage.png')}`);
