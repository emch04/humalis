// Vérifie en vrai les tableaux de données dans les pages (zone « données et analyse », D8) : compile trois pages
// (un CSV du site ; un Parquet du site, une requête SQL et « hors ligne » ; un fichier choisi), les construit avec
// Vite, les sert avec leurs en-têtes de sécurité (public/_headers, comme Cloudflare Pages), puis les pilote dans
// Chromium : les résultats, « en chargement », « Voir plus », un fichier choisi (CSV et Parquet), le relevé du
// réseau (aucune requête hors du site, service worker et workers compris), la page rouverte sans réseau, les tailles.
//
// Lancer : npm run build && HUMALIS_DUCKDB_EXTENSIONS=… NODE_PATH=… npm run essai:tableaux-pages
//   HUMALIS_DUCKDB_EXTENSIONS : le dossier des extensions icu, parquet et json de DuckDB-WASM v1.5.4 (wasm_eh) ;
//   sans lui, seul le site sans DuckDB est essayé. NODE_PATH : un node_modules qui contient Playwright.
//   HUMALIS_MOTEUR_ESSAI=firefox ou webkit : dans Firefox ou WebKit au lieu de Chromium.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';

const racine = resolve(import.meta.dirname, '..');
const travail = resolve(process.env.HUMALIS_TRAVAIL ?? join(tmpdir(), 'humalis-essai-tableaux-pages'));
const jeu = join(racine, 'tests', 'donnees', 'jeu');
const extensions = process.env.HUMALIS_DUCKDB_EXTENSIONS;

const problemes = [];
const verifier = (condition, message) => {
  if (!condition) problemes.push(message);
  console.log(`${condition ? '✓' : '✗'} ${message}`);
};

function chargerPlaywright() {
  for (const dossier of (process.env.NODE_PATH ?? '').split(':').filter(Boolean)) {
    if (existsSync(join(dossier, 'playwright'))) return createRequire(join(dossier, 'x.js'))('playwright');
  }
  throw new Error('Playwright est introuvable : mettez NODE_PATH vers un node_modules qui le contient.');
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.csv': 'text/csv', '.webmanifest': 'application/manifest+json' };

/** Sert un site construit, avec les en-têtes de son fichier _headers (la politique de contenu comprise). */
async function servir(dossier) {
  const entetes = {};
  const fichierEntetes = join(dossier, '_headers');
  if (existsSync(fichierEntetes)) {
    for (const ligne of readFileSync(fichierEntetes, 'utf8').split('\n')) {
      const m = /^\s+([A-Za-z-]+): (.*)$/.exec(ligne);
      if (m) entetes[m[1]] = m[2];
    }
  }
  const serveur = createServer((requete, reponse) => {
    let chemin = decodeURIComponent(new URL(requete.url, 'http://x').pathname);
    if (chemin.endsWith('/')) chemin += 'index.html';
    let fichier = join(dossier, chemin);
    if (!fichier.startsWith(dossier) || !existsSync(fichier) || statSync(fichier).isDirectory()) {
      reponse.writeHead(404, entetes);
      return reponse.end();
    }
    reponse.writeHead(200, { ...entetes, 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream', vary: 'Origin' });
    reponse.end(requete.method === 'HEAD' ? undefined : readFileSync(fichier));
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  return { adresse: `http://127.0.0.1:${serveur.address().port}`, arreter: () => new Promise((ok) => serveur.close(ok)) };
}

const PAGES = {
  csv: `type vente :
    region : texte
    prix : decimal

page "analyse" :
    titre "Les ventes"
    calcul ventes = lire tableau "ventes.csv"
    calcul bilan = resume de ventes :
        calcul chiffre = somme de prix
        calcul combien = nombre de ventes
        regroupe par region
    si bilan est en chargement :
        texte "Calcul en cours…"
    texte "Total : {somme de ventes.prix}"
    tableau bilan par 3
    graphique en barres bilan avec etiquette region et valeur chiffre en euros et description "Le chiffre par région."
`,
  parquet: `site :
    nom "Ventes"
    hors ligne

type bilan :
    region : texte
    chiffre : nombre

page "analyse" :
    titre "Ventes en Parquet"
    calcul ventes = lire tableau "ventes.parquet"
    variable seuil = 100
    calcul gros (tableau de bilan) = requete sql :
        SELECT region, sum(quantite * prix) AS chiffre
        FROM ventes
        WHERE prix > {seuil}
        GROUP BY region
    calcul ordre = trier gros par region
    texte "Lignes : {nombre de ventes}"
    tableau ordre par 5
`,
  choisi: `type vente :
    region : texte
    prix : nombre

page "choisi" :
    variable choisi = rien
    titre "Vos ventes"
    fichier "Choisir un fichier de ventes" dans choisi accepte ".csv", ".parquet"
    calcul ventes (tableau de vente) = lire tableau choisi
    calcul bilan = resume de ventes :
        calcul chiffre = somme de prix
        calcul combien = nombre de ventes
        regroupe par region
    si bilan est en erreur :
        texte erreur de bilan
    tableau bilan par 3
`,
};

/** Compile une page avec le jeu de référence à côté, puis construit le site avec Vite. */
function construire(nom, avecDuckdb) {
  const source = join(travail, nom);
  rmSync(source, { recursive: true, force: true });
  mkdirSync(source, { recursive: true });
  cpSync(jeu, source, { recursive: true });
  writeFileSync(join(source, 'page.humalis'), PAGES[nom]);
  const site = join(travail, `${nom}-site`);
  rmSync(join(site, 'src'), { recursive: true, force: true });
  rmSync(join(site, 'public'), { recursive: true, force: true });
  const env = { ...process.env };
  if (!avecDuckdb) delete env.HUMALIS_DUCKDB_EXTENSIONS;
  execFileSync(process.execPath, [join(racine, 'dist/cli.js'), 'compile', join(source, 'page.humalis'), '--cible', 'web', '--sortie', site], { env, stdio: ['ignore', 'ignore', 'inherit'] });
  execFileSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: site, stdio: 'ignore' });
  execFileSync('npx', ['vite', 'build'], { cwd: site, stdio: 'ignore' });
  return join(site, 'dist');
}

/**
 * Les erreurs de la console d'une page. Un « Failed to load resource » ne compte que s'il vient d'une adresse du site
 * autre que /favicon.ico : le Chromium complet demande cette icône de lui-même quand la page n'en déclare pas.
 */
function erreursDeLaPage(page) {
  const erreurs = [];
  const manquants = [];
  page.on('response', (r) => { if (r.status() >= 400 && new URL(r.url()).pathname !== '/favicon.ico') manquants.push(`${r.status()} ${r.url()}`); });
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (/^Failed to load resource/.test(m.text())) return;
    erreurs.push(m.text());
  });
  page.on('pageerror', (e) => erreurs.push(e.message));
  return { liste: () => [...erreurs, ...manquants] };
}

/** Toutes les requêtes d'un contexte (page, service worker, workers) qui ne vont pas au site. */
function releverLeReseau(contexte, adresse) {
  const hors = [];
  contexte.on('request', (r) => { if (!r.url().startsWith(adresse) && !r.url().startsWith('blob:') && !r.url().startsWith('data:')) hors.push(r.url()); });
  return hors;
}

/** Attend qu'un texte paraisse dans la page (chaque calcul arrive à son heure : un texte en ligne est une requête de plus). */
// Les espaces insécables du français (« Total : », « 2 000 ») sont lus comme des espaces.
const attendreTexte = (page, motif) => page.waitForFunction((m) => new RegExp(m).test((document.querySelector('main')?.textContent ?? '').replace(/[\u00a0\u202f]/g, ' ')), motif.source, { timeout: 60_000 }).then(() => true, () => false);

const lignesDuTableau = (page) => page.locator('.humalis-tableau-donnees table:not([hidden]) tbody tr');
const texteDuTableau = (page) => page.locator('.humalis-tableau-donnees').innerText();

async function essaiCsv(navigateur, dist, avecDuckdb) {
  const nom = avecDuckdb ? 'CSV du site, DuckDB-WASM' : 'CSV du site, exécuteur de repli';
  const { adresse, arreter } = await servir(dist);
  const contexte = await navigateur.newContext();
  const hors = releverLeReseau(contexte, adresse);
  const page = await contexte.newPage();
  const console_ = erreursDeLaPage(page);
  await page.goto(adresse);
  await lignesDuTableau(page).first().waitFor({ timeout: 60_000 });
  const total = await attendreTexte(page, /Total : 244 469,37/);
  verifier(total, `${nom} : le total de la page est celui du programme (244 469,37)${total ? '' : ' : ' + await page.locator('main').innerText()}`);
  verifier((await lignesDuTableau(page).count()) === 3 && (await texteDuTableau(page)).includes('3 lignes sur 8'), `${nom} : « tableau bilan par 3 » montre 3 lignes sur 8`);
  const titres = await page.getByRole('columnheader').allInnerTexts();
  verifier(titres.join('|') === 'region|chiffre|combien', `${nom} : les en-têtes sont les colonnes (${titres.join(', ')})`);
  const graphique = await page.waitForFunction(() => {
    const table = document.querySelector('figure.humalis-graphique table');
    return table && table.querySelectorAll('tbody tr').length === 8 && table.textContent.includes('Auvergne-Rhône-Alpes');
  }, null, { timeout: 60_000 }).then(() => true, () => false);
  verifier(graphique, `${nom} : « graphique en barres bilan » dessine les 8 régions du tableau`);
  await page.getByRole('button', { name: 'Voir plus' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.humalis-tableau-donnees tbody tr').length === 6);
  verifier(true, `${nom} : « Voir plus » montre 3 lignes de plus`);
  verifier(console_.liste().length === 0, `${nom} : aucune erreur dans la console${console_.liste().length ? ' : ' + console_.liste().join(' | ') : ''}`);
  verifier(hors.length === 0, `${nom} : aucune requête hors du site${hors.length ? ' : ' + hors.join(', ') : ''}`);
  await contexte.close();
  await arreter();
}

async function essaiParquet(navigateur, dist) {
  const nom = 'Parquet du site, SQL, hors ligne';
  const { adresse, arreter } = await servir(dist);
  const contexte = await navigateur.newContext({ serviceWorkers: 'allow' });
  const hors = releverLeReseau(contexte, adresse);
  const page = await contexte.newPage();
  const console_ = erreursDeLaPage(page);
  await page.goto(adresse);
  await lignesDuTableau(page).first().waitFor({ timeout: 60_000 });
  const lignes = await attendreTexte(page, /Lignes : 2 000/);
  verifier(lignes, `${nom} : le Parquet est lu par DuckDB-WASM (2 000 lignes)`);
  const tri = await attendreTexte(page, /Auvergne-Rhône-Alpes\s*151 362,64\s*Corse\s*6 337,3\s*est\s*134 922,27\s*Est\s*136 754,23/);
  verifier(tri, `${nom} : la requête SQL et le tri dans l'ordre français (extension icu du site)${tri ? '' : ' : ' + await page.locator('main').innerText()}`);
  verifier(console_.liste().length === 0, `${nom} : aucune erreur dans la console, la politique de contenu du site appliquée${console_.liste().length ? ' : ' + console_.liste().join(' | ') : ''}`);
  // Le service worker garde ce que la page a chargé : il faut le laisser finir.
  await page.waitForFunction(async () => {
    const cache = await caches.open((await caches.keys())[0] ?? 'aucun');
    const gardes = (await cache.keys()).map((r) => new URL(r.url).pathname);
    return gardes.some((g) => g.endsWith('.wasm') && g.includes('/assets/')) && gardes.includes('/humalis/donnees/ventes.parquet') && gardes.filter((g) => g.startsWith('/humalis/duckdb/')).length === 3;
  }, null, { timeout: 60_000 }).catch(() => undefined);
  verifier(hors.length === 0, `${nom} : aucune requête hors du site, service worker et workers compris${hors.length ? ' : ' + hors.join(', ') : ''}`);
  await contexte.setOffline(true);
  const horsLigne = await contexte.newPage();
  await horsLigne.goto(adresse);
  const rouverte = (await lignesDuTableau(horsLigne).first().waitFor({ timeout: 60_000 }).then(() => true, () => false)) && (await attendreTexte(horsLigne, /Lignes : 2 000/));
  verifier(rouverte, `${nom} : sans réseau, la page se rouvre et recalcule avec DuckDB-WASM${rouverte ? '' : ' : ' + await horsLigne.locator('body').innerText()}`);
  await contexte.close();
  await arreter();
}

async function essaiChoisi(navigateur, dist, avecDuckdb) {
  const nom = avecDuckdb ? 'fichier choisi, DuckDB-WASM' : 'fichier choisi, exécuteur de repli';
  const { adresse, arreter } = await servir(dist);
  const contexte = await navigateur.newContext();
  const hors = releverLeReseau(contexte, adresse);
  const lus = [];
  contexte.on('request', (r) => r.url().includes('/humalis/donnees/') && lus.push(r.url()));
  const page = await contexte.newPage();
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.goto(adresse);
  await page.waitForTimeout(1000);
  verifier(!(await page.locator('main').innerText()).includes('erreur') && (await lignesDuTableau(page).count()) === 0, `${nom} : rien de choisi, rien à montrer, sans erreur`);
  await page.locator('input[type=file]').setInputFiles(join(jeu, 'ventes.csv'));
  await lignesDuTableau(page).first().waitFor({ timeout: 60_000 });
  verifier((await texteDuTableau(page)).includes('3 lignes sur 8'), `${nom} : un CSV choisi est lu sur l'appareil`);
  if (avecDuckdb) {
    await page.locator('input[type=file]').setInputFiles(join(jeu, 'ventes.parquet'));
    await page.waitForFunction(() => document.querySelector('.humalis-tableau-donnees').innerText.includes('151 362,64') === false && document.querySelector('.humalis-tableau-donnees tbody tr'), null, { timeout: 60_000 });
    await page.waitForTimeout(1500);
    verifier((await texteDuTableau(page)).includes('3 lignes sur 8'), `${nom} : un Parquet choisi est lu par DuckDB-WASM`);
  }
  verifier(lus.length === 0, `${nom} : le fichier choisi n'est jamais envoyé ni téléchargé`);
  verifier(hors.length === 0 && erreurs.length === 0, `${nom} : aucune requête hors du site, aucune erreur${[...hors, ...erreurs].length ? ' : ' + [...hors, ...erreurs].join(' | ') : ''}`);
  await contexte.close();
  await arreter();
}

/** La taille d'un dossier construit, et ce que pèsent le moteur, DuckDB et les extensions (bruts et compressés). */
function tailles(dist) {
  const lignes = [];
  const parcourir = (dossier) => readdirSync(dossier).flatMap((f) => (statSync(join(dossier, f)).isDirectory() ? parcourir(join(dossier, f)) : [join(dossier, f)]));
  let total = 0;
  for (const f of parcourir(dist)) {
    const brut = statSync(f).size;
    total += brut;
    if (brut > 100_000) lignes.push(`${f.slice(dist.length + 1)} : ${(brut / 1e6).toFixed(2)} Mo (${(gzipSync(readFileSync(f)).length / 1e6).toFixed(2)} Mo compressé)`);
  }
  return { total, lignes };
}

const pw = chargerPlaywright();
mkdirSync(travail, { recursive: true });
// HUMALIS_MOTEUR_ESSAI=firefox ou webkit : les mêmes pages dans Firefox ou WebKit (les navigateurs de Playwright).
const moteur = process.env.HUMALIS_MOTEUR_ESSAI;
if (moteur && moteur !== 'firefox' && moteur !== 'webkit') throw new Error(`HUMALIS_MOTEUR_ESSAI=${moteur} : firefox ou webkit attendu.`);
// Sinon le Chromium complet de Playwright : son « headless shell » (Playwright 1.65, Chromium 159) ne fait tourner aucun
// requestAnimationFrame, même sur une page vide, et chaque clic y attend sans fin qu'un bouton soit « stable ».
const navigateur = moteur ? await pw[moteur].launch() : await pw.chromium.launch({ channel: 'chromium' }).catch(() => pw.chromium.launch());
console.log(`Navigateur : ${moteur ?? 'chromium'} ${navigateur.version()}`);
try {
  // Un navigateur qui ne dessine aucune image fausserait tout l'essai : on le dit, au lieu d'accuser la page.
  const vide = await navigateur.newPage();
  const dessine = await vide.evaluate(() => Promise.race([new Promise((ok) => requestAnimationFrame(() => ok(true))), new Promise((ok) => setTimeout(() => ok(false), 3000))]));
  await vide.close();
  if (!dessine) throw new Error(`ce Chromium (${navigateur.version()}) ne dessine aucune image (requestAnimationFrame ne tourne pas, même sur une page vide) : l'essai ne peut pas cliquer. Prenez le Chromium complet de Playwright (npx playwright install chromium).`);
  const repli = construire('csv', false);
  await essaiCsv(navigateur, repli, false);
  const choisiRepli = construire('choisi', false);
  await essaiChoisi(navigateur, choisiRepli, false);
  console.log(`  Site sans DuckDB : ${(tailles(repli).total / 1e6).toFixed(2)} Mo en tout.`);
  if (extensions) {
    const avec = construire('csv', true);
    await essaiCsv(navigateur, avec, true);
    const parquet = construire('parquet', true);
    await essaiParquet(navigateur, parquet);
    await essaiChoisi(navigateur, construire('choisi', true), true);
    const t = tailles(parquet);
    console.log(`  Site avec DuckDB-WASM : ${(t.total / 1e6).toFixed(2)} Mo en tout, dont :`);
    for (const l of t.lignes) console.log(`    ${l}`);
  } else {
    console.log('  HUMALIS_DUCKDB_EXTENSIONS n’est pas réglé : DuckDB-WASM n’est pas essayé.');
  }
} finally {
  await navigateur.close();
}
if (problemes.length) {
  console.error(`\n${problemes.length} vérification(s) en échec.`);
  process.exit(1);
}
console.log('\nTout est vérifié.');
