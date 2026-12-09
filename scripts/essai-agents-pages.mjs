#!/usr/bin/env node
/**
 * Une page parle à un agent (étape IA4, P11) : le programme scripts/essais-agents/conseiller.humalis est compilé en
 * serveur (construit et lancé pour de vrai sur une base SQLite) et en page web (construite par Vite, servie à la même
 * adresse que le serveur). Une commande « Vélo rouge » est créée.
 *
 * L'IA : sans réglage, un faux service compatible OpenAI, déterministe, qui répond au fil de l'eau et, quand la
 * question parle de rembourser, demande l'outil « faire_rembourser_commande » ; avec HUMALIS_ESSAI_IA_ADRESSE
 * (jusqu'à /v1), HUMALIS_ESSAI_IA_MODELE et HUMALIS_ESSAI_IA_FORMAT (défaut « openai »), un vrai service, par exemple
 * un modèle local sans clé (Ollama, LM Studio, llama.cpp).
 *
 *   node scripts/essai-agents-pages.mjs --chromium   la vraie page dans Chromium (Playwright, par NODE_PATH) : connexion,
 *                                                    question, réponse, demande d'accord, Accepter, action faite en base.
 *   node scripts/essai-agents-pages.mjs --attendre   garde le serveur ouvert pour l'iPhone ou Android (Ctrl-C pour finir) ;
 *                                                    compiler alors l'application avec --serveur http://localhost:4985.
 *
 * Compte de l'essai : admin@essai.test, mot de passe Admin-Essai-2026!. HUMALIS_ESSAI_AGENTS_TRAVAIL : dossier de travail.
 * Échoue s'il ne vérifie rien.
 */
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { setTimeout as attendre } from 'node:timers/promises';

const racine = resolve(import.meta.dirname, '..');
const travail = process.env.HUMALIS_ESSAI_AGENTS_TRAVAIL ?? join(tmpdir(), 'humalis-essai-agents-pages');
const mode = process.argv.includes('--chromium') ? 'chromium' : process.argv.includes('--attendre') ? 'attendre' : '';
if (!mode) {
  console.error('Précisez --chromium (la vraie page dans Chromium) ou --attendre (le serveur reste ouvert pour l’iPhone ou Android).');
  process.exit(1);
}
const PORT = 4985;
const PORT_SERVEUR = 4986;
const ADMIN = 'admin@essai.test';
const MOT_DE_PASSE = 'Admin-Essai-2026!';
const adresseIa = (process.env.HUMALIS_ESSAI_IA_ADRESSE ?? '').trim();
const modeleIa = (process.env.HUMALIS_ESSAI_IA_MODELE ?? '').trim();
const formatIa = (process.env.HUMALIS_ESSAI_IA_FORMAT ?? 'openai').trim();
if (adresseIa && !modeleIa) {
  console.error('HUMALIS_ESSAI_IA_ADRESSE demande aussi HUMALIS_ESSAI_IA_MODELE : cet essai ne choisit aucun modèle.');
  process.exit(1);
}

const source = join(racine, 'scripts/essais-agents/conseiller.humalis');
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

// Le faux service d'IA : déterministe, au fil de l'eau (un mot toutes les 250 ms).
let commandeId = '';
const fauxIa = createServer((req, res) => {
  let brut = '';
  req.on('data', (d) => (brut += d));
  req.on('end', async () => {
    const corps = JSON.parse(brut || '{}');
    const messages = corps.messages ?? [];
    const dernier = messages[messages.length - 1] ?? {};
    const question = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
    const ecrire = (o) => res.write(`data: ${JSON.stringify(o)}\n\n`);
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    // Après la décision de la personne, le serveur ajoute sa note : l'agent conclut, sans redemander l'outil.
    const note = dernier.role === 'user' && String(dernier.content ?? '').startsWith('Note du serveur');
    if (note) {
      const conclusion = String(dernier.content).includes('a accepté') ? 'C’est fait : la commande du vélo rouge est remboursée.' : 'Entendu, je ne rembourse pas la commande.';
      for (const mot of conclusion.match(/\S+\s*/g)) {
        ecrire({ choices: [{ delta: { content: mot }, finish_reason: null }] });
        await attendre(250);
      }
      ecrire({ choices: [{ delta: {}, finish_reason: 'stop' }] });
    } else if (/rembours/i.test(String(question)) && dernier.role !== 'tool') {
      ecrire({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'appel-1', function: { name: 'faire_rembourser_commande', arguments: JSON.stringify({ id: commandeId }) } }] }, finish_reason: 'tool_calls' }] });
    } else {
      const texte = dernier.role === 'tool' ? 'Je vous propose de rembourser la commande du vélo rouge : acceptez-vous ?' : 'Votre commande du vélo rouge est bien en route, livraison prévue jeudi.';
      for (const mot of texte.match(/\S+\s*/g)) {
        ecrire({ choices: [{ delta: { content: mot }, finish_reason: null }] });
        await attendre(250);
      }
      ecrire({ choices: [{ delta: {}, finish_reason: 'stop' }] });
    }
    res.end('data: [DONE]\n\n');
  });
});
if (!adresseIa) await new Promise((ok) => fauxIa.listen(0, '127.0.0.1', ok));

const baseSqlite = join(travail, `conseiller-${Date.now()}.sqlite`);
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
await new Promise((ok) => facade.listen(PORT, '0.0.0.0', ok));
const base = `http://localhost:${PORT}`;

let verifications = 0;
const fin = async (code) => {
  serveur.kill('SIGTERM');
  facade.close();
  fauxIa.close();
  await attendre(200);
  rmSync(baseSqlite, { force: true });
  process.exit(code);
};
process.on('SIGINT', () => void fin(verifications ? 0 : 1));

try {
  let pret = false;
  for (let i = 0; i < 80 && !pret; i++) {
    pret = await fetch(`http://127.0.0.1:${PORT_SERVEUR}/sante`).then((r) => r.ok, () => false);
    if (!pret) await attendre(250);
  }
  if (!pret) throw new Error(`Le serveur produit ne s’est pas lancé :\n${journal}`);
  // Le jeton d'une connexion ne dure que quelques minutes : on se reconnecte quand le serveur répond 401 (pas à chaque
  // relecture, la limite des tentatives de connexion le refuserait).
  const connecter = async () => {
    const connexion = await (await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-humalis-mobile': '1' }, body: JSON.stringify({ email: ADMIN, password: MOT_DE_PASSE }) })).json();
    if (!connexion.data?.token) throw new Error(`Connexion de l’admin refusée : ${JSON.stringify(connexion)}`);
    return { 'content-type': 'application/json', authorization: `Bearer ${connexion.data.token}` };
  };
  let entetes = await connecter();
  await fetch(`${base}/api/produits`, { method: 'POST', headers: entetes, body: JSON.stringify({ nom: 'Vélo rouge', prix: 450 }) });
  const commande = await (await fetch(`${base}/api/commandes`, { method: 'POST', headers: entetes, body: JSON.stringify({ article: 'Vélo rouge', total: 450 }) })).json();
  if (!commande.id) throw new Error(`La commande n’a pas été créée : ${JSON.stringify(commande)}`);
  commandeId = commande.id;
  const statut = async () => {
    let reponse = await fetch(`${base}/api/commandes/${commandeId}`, { headers: entetes });
    if (reponse.status === 401) { entetes = await connecter(); reponse = await fetch(`${base}/api/commandes/${commandeId}`, { headers: entetes }); }
    return (await reponse.json()).statut;
  };
  console.log(`Serveur prêt : ${base} (IA : ${adresseIa ? `${modeleIa} sur ${adresseIa}` : 'faux service de l’essai'}) ; commande ${commandeId} « ${await statut()} ».`);

  if (mode === 'attendre') {
    console.log(`Compte : ${ADMIN} / ${MOT_DE_PASSE}. Questions : « Où en est ma commande ? », puis « Rembourse ma commande ${commandeId} ».`);
    console.log('Le serveur reste ouvert : Ctrl-C pour finir. L’état de la commande est relu toutes les 5 secondes.');
    let vu = await statut();
    for (;;) {
      await attendre(5000);
      const maintenant = await statut().catch(() => vu);
      if (maintenant !== vu) { console.log(`La commande passe de « ${vu} » à « ${maintenant} ».`); vu = maintenant; verifications++; }
    }
  }

  // La vraie page dans Chromium.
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

    const delai = adresseIa ? 240_000 : 20_000;
    // 1. Une question : la réponse arrive au fil de l'eau (plusieurs états du texte vus avant la fin).
    await page.getByLabel('question', { exact: true }).fill('Où en est ma commande de vélo rouge ? Lis mes commandes pour répondre.');
    const debut = Date.now();
    await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
    // Le texte de la page est relu toutes les 150 ms : la réponse est finie quand il ne bouge plus depuis 3 secondes.
    const lire = async () => (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    const initial = await lire();
    const etats = new Set();
    let texte = initial, change = 0;
    while (Date.now() - debut < delai) {
      const lu = await lire();
      if (lu !== texte) { texte = lu; change = Date.now(); etats.add(lu); }
      if (change && Date.now() - change > 3000) break;
      await attendre(150);
    }
    console.log(`✓ 1. réponse en ${Math.round((Date.now() - debut) / 1000)} s, ${etats.size} états du texte vus (au fil de l'eau) : ${texte.slice(0, 200)}`);
    if (etats.size < 3) throw new Error('La réponse n’est pas arrivée au fil de l’eau.');
    verifications++;
    await page.screenshot({ path: join(travail, 'chromium-reponse.png'), fullPage: true });

    // 2. Une demande de remboursement : la carte d'accord s'affiche ; rien n'est fait avant « Accepter ».
    await page.getByLabel('question', { exact: true }).fill(`Rembourse ma commande d'identifiant ${commandeId} : appelle ton outil faire_rembourser_commande avec cet identifiant.`);
    await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
    const carte = page.locator('.humalis-accord-agent').first();
    await carte.waitFor({ state: 'visible', timeout: delai });
    const contenu = await carte.innerText();
    if (!contenu.includes('rembourser') || !/v[ée]lo rouge/i.test(contenu)) throw new Error(`La carte d'accord ne dit pas ce qui sera fait : ${contenu}`);
    await attendre(1000);
    if ((await statut()) !== 'ouverte') throw new Error('La commande a changé avant l’accord.');
    console.log(`✓ 2. demande d'accord affichée, commande encore « ouverte » : ${contenu.replace(/\s+/g, ' ')}`);
    verifications++;
    await page.screenshot({ path: join(travail, 'chromium-accord.png'), fullPage: true });

    // 3. Accepter : l'action est faite en base.
    await carte.getByRole('button', { name: 'Accepter', exact: true }).click();
    await page.getByText(/Accord donné/).waitFor({ state: 'visible', timeout: 10_000 });
    const apres = await statut();
    if (apres !== 'remboursee') throw new Error(`La commande n’est pas remboursée après l’accord (« ${apres} »).`);
    console.log('✓ 3. « Accepter » : la commande est « remboursee » en base.');
    verifications++;
    // 4. L'agent reprend la conversation : le serveur enregistre sa conclusion après la note de l'accord, et la page la montre.
    const lireJson = async (chemin) => {
      let r = await fetch(base + chemin, { headers: entetes });
      if (r.status === 401) { entetes = await connecter(); r = await fetch(base + chemin, { headers: entetes }); }
      return r.json();
    };
    let conclusion = '';
    for (const debutSuite = Date.now(); !conclusion && Date.now() - debutSuite < delai; ) {
      const liste = await lireJson('/api/aide/conversations');
      const derniere = Array.isArray(liste) && liste.length ? await lireJson('/api/aide/conversations/' + liste[liste.length - 1].id) : null;
      const messages = derniere?.messages ?? [];
      const note = messages.map((m) => m.role === 'user' && String(m.text ?? '').startsWith('Note du serveur')).lastIndexOf(true);
      const apres = note >= 0 ? messages.slice(note + 1).find((m) => m.role === 'assistant' && String(m.text ?? '').trim()) : undefined;
      if (apres) conclusion = String(apres.text).replace(/\s+/g, ' ').trim();
      else await attendre(1000);
    }
    if (!conclusion) throw new Error('L’agent n’a pas repris la conversation après l’accord.');
    let suite = '';
    for (const debutVue = Date.now(); Date.now() - debutVue < 10_000; await attendre(300)) {
      suite = await lire();
      if (suite.includes(conclusion.slice(0, 40))) break;
    }
    if (!suite.includes(conclusion.slice(0, 40))) throw new Error(`La conclusion de l’agent n’est pas dans la page : « ${conclusion} »`);
    console.log(`✓ 4. l'agent conclut après « Accepter », dans la page : ${conclusion.slice(0, 220)}`);
    verifications++;
    await page.screenshot({ path: join(travail, 'chromium-accepte.png'), fullPage: true });
    console.log(`Captures : ${travail}/chromium-*.png`);
  } finally {
    await navigateur.close();
  }
} catch (erreur) {
  console.error(`✗ ${erreur.message}`);
  await fin(1);
}
console.log(verifications ? `Tout est vérifié (${verifications}).` : 'Rien n’a été vérifié.');
await fin(verifications ? 0 : 1);
