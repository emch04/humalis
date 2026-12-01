// Vérifie en vrai le niveau 2 des jeux dans le moteur web : compile exemples/jeux/plateforme/plateforme.humalis,
// l'assemble avec Vite, le sert, puis le joue dans Chromium : les tuiles de Tiled sont dessinées, le héros tombe
// et s'arrête sur le sol (« deplacer … sans traverser »), court (animation), la caméra le suit, il saute et
// ramasse des pièces (particules, son, vibration demandée), et le doigt le fait courir et sauter.
//
// Lancer : npm run build && node scripts/essai-plateforme.mjs [dossier-de-travail]
// Il faut Playwright : npm i --no-save playwright (ou NODE_PATH vers un dossier qui l'a déjà).
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, symlinkSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const travail = resolve(process.argv[2] ?? join(tmpdir(), 'humalis-essai-plateforme'));
mkdirSync(travail, { recursive: true });
const racine = process.cwd();
const require = createRequire(import.meta.url);
const { chromium } = require(require.resolve('playwright', { paths: [racine, ...(process.env.NODE_PATH ?? '').split(':').filter(Boolean)] }));

const problemes = [];
const verifier = (condition, message) => {
  if (!condition) problemes.push(message);
  console.log(`${condition ? '✓' : '✗'} ${message}`);
};

const dossier = join(travail, 'plateforme');
execFileSync('node', [join(racine, 'dist/cli.js'), 'compile', join(racine, 'exemples/jeux/plateforme/plateforme.humalis'), '--cible', 'web', '--sortie', dossier], { stdio: ['ignore', 'ignore', 'inherit'] });
if (!existsSync(join(dossier, 'node_modules'))) symlinkSync(join(racine, 'node_modules'), join(dossier, 'node_modules'));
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

const navigateur = await chromium.launch();
const page = await navigateur.newPage({ viewport: { width: 900, height: 900 } });
const erreurs = [];
page.on('pageerror', (e) => erreurs.push(e.message));
page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
// La vibration : Chromium sans manette n'en a pas ; on note seulement qu'elle n'a rien cassé.
await page.goto(adresse);
await page.waitForSelector('canvas.humalis-scene');
await page.waitForTimeout(1200);

/** La couleur d'un point de la scène (coordonnées de la scène à l'écran, 640 × 384). */
const couleur = (x, y) =>
  page.evaluate(([x, y]) => {
    const toile = document.querySelector('canvas.humalis-scene');
    const k = toile.width / 640;
    return [...toile.getContext('2d').getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data].slice(0, 3);
  }, [x, y]);
const proche = (c, cible, ecart = 40) => c.every((v, i) => Math.abs(v - cible[i]) <= ecart);

/** Le milieu des pixels du corps du héros (bleu), en coordonnées de la scène à l'écran ; undefined s'il n'est pas visible. */
const heros = () =>
  page.evaluate(() => {
    const toile = document.querySelector('canvas.humalis-scene');
    const k = toile.width / 640;
    const d = toile.getContext('2d').getImageData(0, 0, toile.width, toile.height).data;
    let sx = 0, sy = 0, n = 0;
    for (let y = 0; y < toile.height; y += 2) {
      for (let x = 0; x < toile.width; x += 2) {
        const i = (y * toile.width + x) * 4;
        if (Math.abs(d[i] - 40) < 30 && Math.abs(d[i + 1] - 90) < 30 && Math.abs(d[i + 2] - 200) < 30) {
          sx += x;
          sy += y;
          n++;
        }
      }
    }
    return n ? { x: sx / n / k, y: sy / n / k } : undefined;
  });
const pieces = async () => Number((await page.textContent('main')).match(/Pièces\s*:\s*(\d+)/)?.[1] ?? -1);

// Les tuiles : l'herbe en haut du sol (rangée 10, y de 320 à 329), la terre en dessous.
verifier(proche(await couleur(100, 323), [76, 175, 80]), "les tuiles de Tiled sont dessinées : l'herbe du sol");
verifier(proche(await couleur(100, 370), [150, 96, 56]), 'et la terre en dessous');
verifier(proche(await couleur(100, 50), [143, 211, 255]), 'le fond de la scène au-dessus');

// Le héros est tombé de y = 200 et s'est posé sur le sol (y = 320 − 32) : son corps entre 301 et 312.
let h = await heros();
verifier(h !== undefined && Math.abs(h.x - 76) < 6 && Math.abs(h.y - 306) < 6, `le héros tombe et s'arrête sur le sol (corps vers ${h ? `${Math.round(h.x)}, ${Math.round(h.y)}` : 'invisible'})`);
await page.waitForTimeout(500);
const encore = await heros();
verifier(encore !== undefined && Math.abs(encore.y - h.y) < 1, 'il reste posé, sans traverser');

// Contre le mur de gauche (la colonne 0, de 0 à 32) : il s'arrête à x = 32.
await page.keyboard.down('ArrowLeft');
await page.waitForTimeout(700);
await page.keyboard.up('ArrowLeft');
h = await heros();
verifier(h !== undefined && Math.abs(h.x - 43.5) < 3, `le mur de la carte l'arrête (corps vers ${h ? Math.round(h.x) : 'invisible'})`);

/** Une empreinte des pixels autour du héros : elle change quand ses jambes bougent. */
const empreinte = (x, y) =>
  page.evaluate(([x, y]) => {
    const toile = document.querySelector('canvas.humalis-scene');
    const k = toile.width / 640;
    const d = toile.getContext('2d').getImageData(Math.round((x - 16) * k), Math.round((y - 4) * k), Math.round(32 * k), Math.round(24 * k)).data;
    let e = 0;
    for (let i = 0; i < d.length; i += 4) e = (e * 31 + d[i] + d[i + 1] * 7 + d[i + 2] * 13) >>> 0;
    return e;
  }, [x, y]);

// Il court à droite : la caméra le suit, il reste au milieu de l'écran (x ≈ 320).
await page.keyboard.down('ArrowRight');
await page.waitForTimeout(1800);
h = await heros();
verifier(h !== undefined && Math.abs(h.x - 320) < 20, `la caméra suit le héros : il reste au milieu de l'écran (${h ? Math.round(h.x) : 'invisible'})`);
verifier(!proche(await couleur(76, 306), [40, 90, 200]), 'le décor a défilé : le héros a quitté sa place de départ');
const empreintes = new Set();
for (let i = 0; i < 6; i++) {
  const ici = await heros();
  if (ici) empreintes.add(await empreinte(ici.x, ici.y));
  await page.waitForTimeout(45);
}
verifier(empreintes.size >= 2, `il court : l'animation fait bouger ses jambes (${empreintes.size} images différentes)`);
// Il saute en courant : les pièces à y = 200 sont à portée de saut.
await page.keyboard.down('Space');
let capture = false;
for (let t = 0; t < 2500; t += 40) {
  if (!capture && (await pieces()) > 0) {
    capture = true;
    await page.waitForTimeout(60);
    await page.screenshot({ path: join(travail, 'particules.png'), clip: await (await page.$('canvas.humalis-scene')).boundingBox() });
  }
  await page.waitForTimeout(40);
}
await page.keyboard.up('Space');
await page.keyboard.up('ArrowRight');
const ramassees = await pieces();
verifier(ramassees > 0, `il saute et ramasse des pièces (${ramassees})`);

// Le doigt : posé en haut à droite du héros, il le fait courir et sauter.
await page.goto(adresse);
await page.waitForSelector('canvas.humalis-scene');
await page.waitForTimeout(1200);
const toile = await page.$('canvas.humalis-scene');
const boite = await toile.boundingBox();
const k = boite.width / 640;
await page.mouse.move(boite.x + 600 * k, boite.y + 40 * k);
await page.mouse.down();
await page.waitForTimeout(400);
h = await heros();
verifier(h !== undefined && (h.x > 90 || h.y < 300), `le doigt fait courir et sauter le héros (corps vers ${h ? `${Math.round(h.x)}, ${Math.round(h.y)}` : 'invisible'})`);
await page.waitForTimeout(1600);
await page.mouse.up();
await page.waitForTimeout(800);
const apres = await heros();
await page.waitForTimeout(300);
const arrete = await heros();
verifier(apres !== undefined && arrete !== undefined && Math.abs(apres.x - arrete.x) < 1 && Math.abs(apres.y - arrete.y) < 1, 'le doigt levé, le héros s’arrête');

verifier(erreurs.length === 0, `aucune erreur dans la page${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
await page.screenshot({ path: join(travail, 'plateforme.png') });
await navigateur.close();
serveur.close();
if (problemes.length) {
  console.log(`\n${problemes.length} problème(s). Capture : ${join(travail, 'plateforme.png')}`);
  process.exit(1);
}
console.log(`\nLe niveau 2 des jeux marche dans Chromium. Capture : ${join(travail, 'plateforme.png')}`);
