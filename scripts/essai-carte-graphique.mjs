// Vérifie en vrai la carte graphique du moteur web : compile exemples/carte-graphique.humalis, l'assemble avec
// Vite, puis clique ses boutons dans Chromium deux fois : avec WebGPU (la carte de la machine), puis sans (le
// processeur). Les deux doivent afficher les mêmes résultats.
//
// Lancer : npm run build && node scripts/essai-carte-graphique.mjs [dossier-de-travail]
// Il faut Playwright : npm i --no-save playwright (ou NODE_PATH vers un dossier qui l'a déjà).
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, symlinkSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const travail = resolve(process.argv[2] ?? join(tmpdir(), 'humalis-essai-carte'));
mkdirSync(travail, { recursive: true });
const racine = process.cwd();
const require = createRequire(import.meta.url);
const { chromium } = require(require.resolve('playwright', { paths: [racine, ...(process.env.NODE_PATH ?? '').split(':').filter(Boolean)] }));

const problemes = [];
const verifier = (condition, message) => {
  if (!condition) problemes.push(message);
  console.log(`${condition ? '✓' : '✗'} ${message}`);
};

const dossier = join(travail, 'carte');
execFileSync('node', [join(racine, 'dist/cli.js'), 'compile', join(racine, 'exemples/carte-graphique.humalis'), '--cible', 'web', '--sortie', dossier], { stdio: ['ignore', 'ignore', 'inherit'] });
if (!existsSync(join(dossier, 'node_modules'))) symlinkSync(join(racine, 'node_modules'), join(dossier, 'node_modules'));
execFileSync('npx', ['vite', 'build', '--logLevel', 'warn'], { cwd: dossier, stdio: 'inherit' });
const site = join(dossier, 'dist');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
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

const resultats = [];
for (const carte of [true, false]) {
  const navigateur = await chromium.launch({ args: carte ? ['--enable-unsafe-webgpu', '--enable-features=WebGPU'] : ['--disable-webgpu', '--disable-gpu'] });
  const page = await navigateur.newPage();
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.goto(`http://localhost:${serveur.address().port}/`);
  const adaptateur = await page.evaluate(async () => {
    try {
      const a = await navigator.gpu?.requestAdapter();
      return a ? `${a.info?.vendor ?? 'oui'} ${a.info?.architecture ?? ''}`.trim() : 'aucun';
    } catch {
      return 'aucun';
    }
  });
  console.log(`\n${carte ? 'Avec WebGPU' : 'Sans WebGPU'} (adaptateur : ${adaptateur})`);
  await page.click('text=Une génération');
  await page.click('text=Calculer');
  await page.waitForFunction(() => /Racines : 1, 2, 3, 4/.test(document.querySelector('main').textContent), null, { timeout: 30000 }).catch(() => {});
  const texte = (await page.textContent('main')).replace(/\s+/g, ' ');
  verifier(texte.includes('Grille : 0000000000011100000000000'), 'le jeu de la vie : le clignotant tourne');
  verifier(/Première particule : 1\s?; somme : 100\s?000/.test(texte), 'les particules avancent et leur somme fait 100 000');
  verifier(texte.includes('Produit : 7'), 'le produit de matrices');
  verifier(texte.includes('Racines : 1, 2, 3, 4'), 'transformer avec une fonction écrite sur place');
  verifier(erreurs.length === 0, `aucune erreur dans la page${erreurs.length ? ` : ${erreurs.join(' | ')}` : ''}`);
  resultats.push(texte);
  await navigateur.close();
}
verifier(resultats[0] === resultats[1], 'la carte et le processeur affichent les mêmes résultats');
serveur.close();
if (problemes.length) {
  console.log(`\n${problemes.length} problème(s).`);
  process.exit(1);
}
console.log('\nLa carte graphique du moteur web marche dans Chromium, avec et sans WebGPU.');
