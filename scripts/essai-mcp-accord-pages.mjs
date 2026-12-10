#!/usr/bin/env node
/**
 * « peut utiliser les outils de "meteo" avec accord » (avant IA9), de bout en bout : le programme
 * scripts/essais-agents/meteo-accord.humalis est compilé en serveur (construit et lancé pour de vrai sur une base SQLite)
 * et en page web (construite par Vite, servie à la même adresse que le serveur). Un vrai serveur MCP « meteo » est fait
 * avec le @astratra/mcp que le serveur produit vient d'installer ; il compte ses appels. Dans Chromium (Playwright, par
 * NODE_PATH) :
 *   1. la personne demande la météo : la carte d'accord s'affiche (outil, serveur MCP, arguments) ; l'outil extérieur
 *      n'est PAS appelé ;
 *   2. « Accepter » : l'outil est appelé une fois ;
 *   3. l'agent reprend et donne la température dans la page ;
 *   4. une seconde demande, « Refuser » : rien n'est appelé, l'agent en prend acte.
 *
 * L'IA : sans réglage, un faux service compatible OpenAI, déterministe ; avec HUMALIS_ESSAI_IA_ADRESSE (jusqu'à /v1),
 * HUMALIS_ESSAI_IA_MODELE et HUMALIS_ESSAI_IA_FORMAT (défaut « openai »), un vrai service, par exemple un modèle local
 * sans clé (Ollama, LM Studio, llama.cpp). HUMALIS_ESSAI_ACCORD_TRAVAIL : dossier de travail (captures comprises). Échoue s'il ne vérifie rien.
 */
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as attendre } from 'node:timers/promises';

const racine = resolve(import.meta.dirname, '..');
const travail = process.env.HUMALIS_ESSAI_ACCORD_TRAVAIL ?? join(tmpdir(), 'humalis-essai-mcp-accord');
const PORT = 4989;
const PORT_SERVEUR = 4990;
const ADMIN = 'admin@essai.test';
const MOT_DE_PASSE = 'Admin-Essai-2026!';
const JETON_METEO = 'jeton-meteo-' + randomBytes(12).toString('hex');
const adresseIa = (process.env.HUMALIS_ESSAI_IA_ADRESSE ?? '').trim();
const modeleIa = (process.env.HUMALIS_ESSAI_IA_MODELE ?? '').trim();
const formatIa = (process.env.HUMALIS_ESSAI_IA_FORMAT ?? 'openai').trim();
if (adresseIa && !modeleIa) {
  console.error('HUMALIS_ESSAI_IA_ADRESSE demande aussi HUMALIS_ESSAI_IA_MODELE : cet essai ne choisit aucun modèle.');
  process.exit(1);
}

const source = join(racine, 'scripts/essais-agents/meteo-accord.humalis');
const dossierServeur = join(travail, 'serveur');
const dossierWeb = join(travail, 'web');
mkdirSync(travail, { recursive: true });
rmSync(join(dossierServeur, 'src'), { recursive: true, force: true });
rmSync(join(dossierWeb, 'src'), { recursive: true, force: true });
const cli = join(racine, 'dist/cli.js');
const etape = (texte) => console.log(`… ${texte}`);
etape('construction du compilateur');
execFileSync('npm', ['run', 'build'], { cwd: racine, stdio: 'ignore' });
etape('serveur produit : compilation, installation, construction');
execFileSync('node', [cli, 'compile', source, '--cible', 'serveur', '--sortie', dossierServeur], { stdio: 'ignore' });
execFileSync('npm', ['install', '--no-audit', '--no-fund', '--prefer-offline'], { cwd: dossierServeur, stdio: 'ignore' });
execFileSync('npm', ['run', 'build'], { cwd: dossierServeur, stdio: 'ignore' });
etape('page web : compilation, installation, construction');
execFileSync('node', [cli, 'compile', source, '--cible', 'web', '--sortie', dossierWeb], { stdio: 'ignore' });
execFileSync('npm', ['install', '--no-audit', '--no-fund', '--prefer-offline'], { cwd: dossierWeb, stdio: 'ignore' });
execFileSync('npm', ['run', 'build'], { cwd: dossierWeb, stdio: 'ignore' });

// Le vrai serveur MCP « meteo » : il compte ses appels et garde le jeton reçu.
const mcp = await import(pathToFileURL(join(dossierServeur, 'node_modules/@astratra/mcp/src/index.js')).href);
const appelsMeteo = [];
let jetonRecu = '';
const meteoHandler = mcp.createStreamableHttpHandler({
  createServer: () => {
    const s = mcp.createMcpServer({ name: 'meteo', version: '1.0.0' });
    s.tool(
      {
        name: 'prevision',
        description: 'Prévision météo du jour pour une ville.',
        inputSchema: { type: 'object', properties: { ville: { type: 'string', description: 'Nom de la ville' } }, required: ['ville'] },
      },
      (args) => {
        appelsMeteo.push(args);
        return { content: [{ type: 'text', text: `Prévision pour ${args.ville} : soleil, 23 °C, vent faible.` }] };
      },
    );
    return s;
  },
});
const serveurMeteo = createServer((req, res) => {
  jetonRecu = String(req.headers.authorization ?? '');
  void meteoHandler(req, res);
});
await new Promise((ok) => serveurMeteo.listen(0, '127.0.0.1', ok));

// Le faux service d'IA : déterministe, au fil de l'eau.
const fauxIa = createServer((req, res) => {
  let brut = '';
  req.on('data', (d) => (brut += d));
  req.on('end', async () => {
    const corps = JSON.parse(brut || '{}');
    const messages = corps.messages ?? [];
    const dernier = messages[messages.length - 1] ?? {};
    const ecrire = (o) => res.write(`data: ${JSON.stringify(o)}\n\n`);
    const dire = async (texte) => {
      for (const mot of texte.match(/\S+\s*/g)) {
        ecrire({ choices: [{ delta: { content: mot }, finish_reason: null }] });
        await attendre(150);
      }
      ecrire({ choices: [{ delta: {}, finish_reason: 'stop' }] });
    };
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const note = dernier.role === 'user' && String(dernier.content ?? '').startsWith('Note du serveur');
    if (note) await dire(String(dernier.content).includes('a accepté') ? 'Il fait 23 °C à Lyon, en plein soleil.' : 'Entendu, je ne consulte pas la météo.');
    else if (dernier.role === 'tool') await dire('Je dois d’abord avoir votre accord pour consulter la météo.');
    else ecrire({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'appel-' + Date.now(), function: { name: 'mcp_meteo_prevision', arguments: JSON.stringify({ ville: 'Lyon' }) } }] }, finish_reason: 'tool_calls' }] });
    res.end('data: [DONE]\n\n');
  });
});
if (!adresseIa) await new Promise((ok) => fauxIa.listen(0, '127.0.0.1', ok));

const baseSqlite = join(travail, `meteo-${Date.now()}.sqlite`);
const serveur = spawn('node', ['dist/src/demarrer.js'], {
  cwd: dossierServeur,
  env: {
    ...process.env,
    PORT: String(PORT_SERVEUR),
    JWT_SECRET: randomBytes(32).toString('hex'),
    HUMALIS_ADMIN_EMAIL: ADMIN,
    HUMALIS_ADMIN_MOT_DE_PASSE: MOT_DE_PASSE,
    HUMALIS_BASE: baseSqlite,
    HUMALIS_IA_ADRESSE: adresseIa || `http://127.0.0.1:${fauxIa.address().port}/v1`,
    HUMALIS_IA_MODELE: modeleIa || 'modele-essai',
    HUMALIS_IA_FORMAT: formatIa,
    HUMALIS_IA_PAR_HEURE: '200',
    HUMALIS_MCP_METEO_ADRESSE: `http://127.0.0.1:${serveurMeteo.address().port}/mcp`,
    HUMALIS_MCP_METEO_JETON: JETON_METEO,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let journal = '';
serveur.stdout.on('data', (d) => (journal += d));
serveur.stderr.on('data', (d) => (journal += d));

// La page et le serveur à la même adresse : les fichiers construits par Vite, et /api, /auth vers le serveur produit.
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const dist = join(dossierWeb, 'dist');
const facade = createServer((req, res) => {
  const chemin = new URL(req.url, 'http://x').pathname;
  if (/^\/(api|auth|sante|humalis)(\/|$)/.test(chemin) && !chemin.startsWith('/humalis/notifications')) {
    const vers = request({ host: '127.0.0.1', port: PORT_SERVEUR, path: req.url, method: req.method, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(res);
    });
    vers.on('error', () => { res.writeHead(502); res.end(); });
    req.pipe(vers);
    return;
  }
  let fichier = join(dist, chemin);
  if (!fichier.startsWith(dist) || !existsSync(fichier) || chemin.endsWith('/')) fichier = join(dist, 'index.html');
  res.writeHead(200, { 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream' });
  res.end(readFileSync(fichier));
});
await new Promise((ok) => facade.listen(PORT, '127.0.0.1', ok));
const base = `http://localhost:${PORT}`;

let verifications = 0;
const fin = async (code) => {
  serveur.kill('SIGTERM');
  facade.close();
  fauxIa.close();
  serveurMeteo.close();
  await attendre(200);
  for (const f of [baseSqlite, baseSqlite + '-wal', baseSqlite + '-shm']) rmSync(f, { force: true });
  process.exit(code);
};

try {
  let pret = false;
  for (let i = 0; i < 80 && !pret; i++) {
    pret = await fetch(`http://127.0.0.1:${PORT_SERVEUR}/sante`).then((r) => r.ok, () => false);
    if (!pret) await attendre(250);
  }
  if (!pret) throw new Error(`Le serveur produit ne s’est pas lancé :\n${journal}`);
  const connexion = await (await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-humalis-mobile': '1' }, body: JSON.stringify({ email: ADMIN, password: MOT_DE_PASSE }) })).json();
  const entetes = { 'content-type': 'application/json', authorization: `Bearer ${connexion.data.token}` };
  console.log(`Serveur prêt : ${base} (IA : ${adresseIa ? `${modeleIa} sur ${adresseIa}` : 'faux service de l’essai'}).`);

  const require = createRequire(import.meta.url);
  let playwright;
  try { playwright = require('playwright'); } catch { throw new Error('Playwright est introuvable : NODE_PATH doit mener à un node_modules qui le contient.'); }
  const navigateur = await playwright.chromium.launch({ channel: 'chromium' }).catch(() => playwright.chromium.launch());
  try {
    const page = await navigateur.newPage();
    page.on('pageerror', (e) => console.error(`Erreur de la page : ${e.message}`));
    await page.goto(`${base}/aide`, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('email', { exact: true }).waitFor({ state: 'visible', timeout: 15_000 });
    await page.getByLabel('email', { exact: true }).fill(ADMIN);
    await page.getByLabel('mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
    await page.getByLabel('question', { exact: true }).waitFor({ state: 'visible', timeout: 10_000 });
    const delai = adresseIa ? 300_000 : 20_000;
    const lire = async () => (await page.locator('body').innerText()).replace(/\s+/g, ' ');

    // 1. La demande : la carte d'accord s'affiche ; l'outil extérieur n'est pas appelé.
    const demander = async () => {
      await page.getByLabel('question', { exact: true }).fill('Quel temps fait-il à Lyon aujourd’hui ? Utilise l’outil de prévision météo.');
      await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
      const carte = page.locator('.humalis-accord-agent').first();
      await carte.waitFor({ state: 'visible', timeout: delai }).catch(async () => {
        throw new Error(`Aucune carte d'accord : l'agent a répondu « ${(await lire()).slice(0, 600)} »`);
      });
      return carte;
    };
    const debut = Date.now();
    const carte = await demander();
    const contenu = (await carte.innerText()).replace(/\s+/g, ' ');
    await attendre(1500);
    if (!contenu.includes('prevision') || !contenu.includes('serveur MCP « meteo »') || !/ville : .*Lyon/i.test(contenu)) throw new Error(`La carte d'accord ne dit pas ce qui sera appelé : ${contenu}`);
    if (appelsMeteo.length !== 0) throw new Error('L’outil extérieur a été appelé avant l’accord.');
    verifications++;
    console.log(`✓ 1. carte d'accord en ${Math.round((Date.now() - debut) / 1000)} s, outil extérieur pas appelé : ${contenu}`);
    await page.screenshot({ path: join(travail, 'accord-mcp-carte.png'), fullPage: true });

    // 2. Accepter : un appel, avec le jeton du .env.
    await carte.getByRole('button', { name: 'Accepter', exact: true }).click();
    await page.getByText(/Accord donné/).waitFor({ state: 'visible', timeout: 15_000 });
    for (let i = 0; i < 50 && appelsMeteo.length === 0; i++) await attendre(100);
    if (appelsMeteo.length !== 1 || !/Lyon/i.test(String(appelsMeteo[0].ville)) || jetonRecu !== 'Bearer ' + JETON_METEO) throw new Error(`Appels du serveur MCP après l’accord : ${JSON.stringify(appelsMeteo)}`);
    verifications++;
    console.log(`✓ 2. « Accepter » : outil extérieur appelé une fois (${JSON.stringify(appelsMeteo[0])}), avec le jeton du .env`);

    // 3. L'agent reprend et donne la température, dans la page.
    let conclusion = '';
    let derniereVue;
    for (const t0 = Date.now(); !conclusion && Date.now() - t0 < delai; ) {
      const liste = await (await fetch(`${base}/api/aide/conversations`, { headers: entetes })).json();
      const derniere = Array.isArray(liste) && liste.length ? await (await fetch(`${base}/api/aide/conversations/${liste[liste.length - 1].id}`, { headers: entetes })).json() : null;
      derniereVue = derniere;
      const messages = derniere?.messages ?? [];
      const note = messages.map((m) => m.role === 'user' && String(m.text ?? '').startsWith('Note du serveur')).lastIndexOf(true);
      const apres = note >= 0 ? messages.slice(note + 1).find((m) => m.role === 'assistant' && String(m.text ?? '').trim()) : undefined;
      if (apres) conclusion = String(apres.text).replace(/\s+/g, ' ').trim();
      else await attendre(1000);
    }
    if (!/23/.test(conclusion)) {
      const fin = JSON.stringify({ messages: (derniereVue?.messages ?? []).slice(-4), etapes: (derniereVue?.etapes ?? []).slice(-4) }).slice(0, 3000);
      throw new Error(`L’agent ne donne pas la température après l’accord : « ${conclusion} » ; page : « ${(await lire()).slice(0, 400)} » ; fin de la conversation : ${fin}`);
    }
    let vu = '';
    for (const t0 = Date.now(); Date.now() - t0 < 10_000; await attendre(300)) {
      vu = await lire();
      if (vu.includes(conclusion.slice(0, 30))) break;
    }
    if (!vu.includes(conclusion.slice(0, 30))) throw new Error(`La conclusion n’est pas dans la page : « ${conclusion} »`);
    verifications++;
    console.log(`✓ 3. l'agent reprend, dans la page : ${conclusion.slice(0, 200)}`);
    await page.screenshot({ path: join(travail, 'accord-mcp-accepte.png'), fullPage: true });

    // 4. Une seconde demande, Refuser : rien n'est appelé.
    const carte2 = await demander();
    await carte2.getByRole('button', { name: 'Refuser', exact: true }).click();
    await page.locator('.humalis-accord-agent').first().waitFor({ state: 'detached', timeout: 15_000 }).catch(() => {});
    await attendre(1500);
    if (appelsMeteo.length !== 1) throw new Error('L’outil extérieur a été appelé malgré le refus.');
    verifications++;
    console.log('✓ 4. seconde demande, « Refuser » : aucun appel de plus');
    console.log(`Captures : ${travail}/accord-mcp-*.png`);
  } finally {
    await navigateur.close();
  }
} catch (erreur) {
  console.error(`✗ ${erreur.message}`);
  await fin(1);
}
console.log(verifications ? `Tout est vérifié (${verifications}).` : 'Rien n’a été vérifié.');
await fin(verifications ? 0 : 1);
