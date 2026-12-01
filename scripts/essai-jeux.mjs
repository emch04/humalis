// Vérifie en vrai les jeux du moteur web : compile exemples/jeux/casse-briques.humalis, l'assemble avec
// Vite, le sert, puis le joue dans Chromium (la balle avance, les touches tenues poussent la raquette,
// le doigt la place, une brique cassée compte un point, la partie se perd, le son part après un geste).
//
// Lancer : npm run build && node scripts/essai-jeux.mjs [dossier-de-travail]
// Il faut Playwright : npm i --no-save playwright (ou NODE_PATH vers un dossier qui l'a déjà).
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const travail = resolve(process.argv[2] ?? join(tmpdir(), 'humalis-essai-jeux'));
mkdirSync(travail, { recursive: true });
const racine = process.cwd();
const require = createRequire(import.meta.url);
const { chromium } = require(require.resolve('playwright', { paths: [racine, ...(process.env.NODE_PATH ?? '').split(':').filter(Boolean)] }));

const problemes = [];
const verifier = (condition, message) => {
  if (!condition) problemes.push(message);
  console.log(`${condition ? '✓' : '✗'} ${message}`);
};

const dossier = join(travail, 'casse-briques');
execFileSync('node', [join(racine, 'dist/cli.js'), 'compile', join(racine, 'exemples/jeux/casse-briques.humalis'), '--cible', 'web', '--sortie', dossier], { stdio: ['ignore', 'ignore', 'inherit'] });
if (!existsSync(join(dossier, 'node_modules'))) symlinkSync(join(racine, 'node_modules'), join(dossier, 'node_modules'));
execFileSync('npx', ['vite', 'build', '--logLevel', 'warn'], { cwd: dossier, stdio: 'inherit' });
let site = join(dossier, 'dist');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.wav': 'audio/wav', '.json': 'application/json' };
const demandes = [];
const serveur = createServer((requete, reponse) => {
  const chemin = decodeURIComponent(new URL(requete.url, 'http://x').pathname);
  demandes.push(chemin);
  let fichier = join(site, chemin);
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

const navigateur = await chromium.launch();
const page = await navigateur.newPage({ viewport: { width: 900, height: 900 } });
const erreurs = [];
page.on('pageerror', (e) => erreurs.push(e.message));
page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
await page.goto(adresse);
await page.waitForSelector('canvas.humalis-scene');

/** Les colonnes blanches d'une ligne de la scène (la raquette), en unités de la scène. */
const raquette = () =>
  page.evaluate(() => {
    const c = document.querySelector('canvas.humalis-scene');
    const d = c.getContext('2d').getImageData(0, Math.round((566 * c.height) / 600), c.width, 1).data;
    const blancs = [];
    for (let x = 0; x < c.width; x++) if (d[x * 4] > 240 && d[x * 4 + 1] > 240 && d[x * 4 + 2] > 240) blancs.push(x);
    return blancs.length ? Math.round((blancs[0] * 800) / c.width) : null;
  });
const description = () => page.$eval('canvas.humalis-scene', (c) => c.getAttribute('aria-label'));
const texte = () => page.textContent('main');

verifier((await description()).includes('27 briques'), 'la description de la scène suit les briques (27 au départ)');
const fps = await page.evaluate(() => new Promise((ok) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 500) requestAnimationFrame(f); else ok(n * 2); }; requestAnimationFrame(f); }));
console.log(`  (${fps} images par seconde dans ce navigateur)`);

// Les touches tenues : 420 par seconde vers la gauche, pendant une demi-seconde (environ 210).
const avant = await raquette();
await page.keyboard.down('ArrowLeft');
await page.waitForTimeout(500);
await page.keyboard.up('ArrowLeft');
await page.waitForTimeout(100);
const apres = await raquette();
verifier(avant === 350 && apres !== null && avant - apres > 150 && avant - apres < 260, `la flèche gauche tenue pousse la raquette (${avant} → ${apres})`);

// Une brique cassée : la balle part vers le haut, elle touche le mur en moins de deux secondes.
await page.waitForTimeout(1600);
verifier(/Points\s: [1-9]/.test(await texte()), 'une brique touchée par la balle est cassée et compte un point');
verifier(!(await description()).includes('27 briques'), 'la brique cassée disparaît de la scène');

// Le doigt (la souris) : la raquette se place sous le point touché.
const boite = await page.$eval('canvas.humalis-scene', (c) => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, l: r.width, h: r.height }; });
await page.mouse.move(boite.x + boite.l * 0.8, boite.y + boite.h * 0.5);
await page.mouse.down();
await page.waitForTimeout(150);
const placee = await raquette();
await page.mouse.up();
verifier(placee !== null && Math.abs(placee - 590) < 30, `le doigt place la raquette sous lui (${placee}, attendu vers 590)`);

// Perdre : la partie s’arrête, le texte « Perdu » est dessiné, le meilleur score est gardé.
await page.waitForFunction(() => /meilleur\s: [1-9]/.test(document.querySelector('main').textContent), null, { timeout: 20000 }).catch(() => {});
verifier(/meilleur\s: [1-9]/.test(await texte()), 'perdre arrête la partie et garde le meilleur score');
const garde = await page.evaluate(() => Object.keys(localStorage).some((k) => k.endsWith(':meilleur')));
verifier(garde, 'le meilleur score est mémorisé sur l’appareil');

// Le son : il part d'un clic (un geste), depuis le fichier recopié à côté du site.
const sonore = join(travail, 'son');
mkdirSync(sonore, { recursive: true });
writeFileSync(join(sonore, 'son.humalis'), 'page "son" :\n    titre "Son"\n    scene "s" de 100 par 100 avec description "Un carré" :\n        rectangle a 10, 10 de 80 par 80 avec couleur rouge\n    bouton "Jouer"\n    quand l\'utilisateur clique sur "Jouer" :\n        jouer le son "rebond.wav" avec volume 0,5\n');
copyFileSync(join(racine, 'exemples/jeux/rebond.wav'), join(sonore, 'rebond.wav'));
const dossierSon = join(travail, 'son-site');
execFileSync('node', [join(racine, 'dist/cli.js'), 'compile', join(sonore, 'son.humalis'), '--cible', 'web', '--sortie', dossierSon], { stdio: ['ignore', 'ignore', 'inherit'] });
if (!existsSync(join(dossierSon, 'node_modules'))) symlinkSync(join(racine, 'node_modules'), join(dossierSon, 'node_modules'));
execFileSync('npx', ['vite', 'build', '--logLevel', 'warn'], { cwd: dossierSon, stdio: 'inherit' });
site = join(dossierSon, 'dist');
demandes.length = 0;
await page.goto(adresse);
await page.waitForSelector('canvas.humalis-scene');
verifier(!demandes.includes('/audio/rebond.wav'), 'aucun son n’est chargé avant le geste de la personne');
await page.click('text=Jouer');
await page.waitForTimeout(500);
verifier(demandes.includes('/audio/rebond.wav'), 'le son est demandé au serveur au clic, depuis le fichier recopié');

verifier(erreurs.length === 0, `aucune erreur dans la page${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await navigateur.close();
serveur.close();
if (problemes.length) {
  console.log(`\n${problemes.length} problème(s).`);
  process.exit(1);
}
console.log('\nLes jeux du moteur web marchent dans Chromium.');
