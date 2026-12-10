#!/usr/bin/env node
/**
 * Le point MCP d'une application Humalis sur le vrai parcours OAuth 2.1 (avant IA9), de bout en bout : le serveur produit
 * est compilé, installé, construit et lancé pour de vrai (node dist/src/demarrer.js) sur la base choisie ; un agent
 * extérieur, fait avec le @astratra/mcp que le serveur vient d'installer, suit tout le parcours ; la personne consent
 * dans un vrai navigateur (Chromium, par Playwright trouvé par NODE_PATH) :
 *   1. découverte RFC 9728 puis RFC 8414, demande d'autorisation (PKCE S256, ressource du point MCP) ;
 *   2. Chromium : connexion de la personne, écran de consentement, « Autoriser », retour vers l'agent (code, state, iss) ;
 *   3. l'agent échange le code, appelle « lire_produit » ; rafraîchit (rotation) ; l'ancien jeton de rafraîchissement
 *      réutilisé est refusé et toute l'autorisation tombe ;
 *   4. nouvelle autorisation ; Chromium : la page « Mes agents autorisés », « Retirer » ; l'agent est refusé (401).
 *
 *   node scripts/essai-mcp-oauth.mjs [--base memoire|sqlite|postgres]
 * PostgreSQL : HUMALIS_ESSAI_POSTGRES (une base d'essai est créée puis supprimée). HUMALIS_ESSAI_OAUTH_TRAVAIL : dossier
 * de travail (captures comprises). Échoue s'il ne vérifie rien.
 */
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as attendre } from 'node:timers/promises';

const choix = process.argv.indexOf('--base');
const base = choix > 0 ? process.argv[choix + 1] : 'sqlite';
if (!['memoire', 'sqlite', 'postgres'].includes(base)) {
  console.error('--base attend memoire, sqlite ou postgres.');
  process.exit(1);
}
const postgres = (process.env.HUMALIS_ESSAI_POSTGRES ?? '').trim();
if (base === 'postgres' && !postgres) {
  console.error('--base postgres demande HUMALIS_ESSAI_POSTGRES (par exemple postgres://localhost/postgres).');
  process.exit(1);
}

const racine = resolve(import.meta.dirname, '..');
const travail = process.env.HUMALIS_ESSAI_OAUTH_TRAVAIL ?? join(tmpdir(), 'humalis-essai-mcp-oauth');
const PORT = 4987;
const PORT_RETOUR = 4988;
const ADMIN = 'admin@essai.test';
const MOT_DE_PASSE = 'Admin-Essai-2026!';
const CLIENT = 'https://agent.exemple.test/client.json';
const RETOUR = `http://127.0.0.1:${PORT_RETOUR}/retour`;
const adresse = `http://127.0.0.1:${PORT}`;

const dossier = join(travail, 'serveur');
mkdirSync(travail, { recursive: true });
rmSync(join(dossier, 'src'), { recursive: true, force: true });
const source = join(travail, 'boutique-oauth.humalis');
const { writeFileSync } = await import('node:fs');
writeFileSync(source, `serveur "boutique" :
    donnee produit :
        nom : texte
        prix : nombre
    route "produits" :
        tout le monde peut lire produit
        seul admin peut creer produit

    route "outils" :
        agent externe connecte peut lire produit
`);

const etape = (texte) => console.log(`… ${texte}`);
etape('construction du compilateur');
execFileSync('npm', ['run', 'build'], { cwd: racine, stdio: 'ignore' });
etape('serveur produit : compilation, installation, construction');
execFileSync('node', [join(racine, 'dist/cli.js'), 'compile', source, '--cible', 'serveur', '--sortie', dossier], { stdio: 'ignore' });
execFileSync('npm', ['install', '--no-audit', '--no-fund', '--prefer-offline'], { cwd: dossier, stdio: 'ignore' });
execFileSync('npm', ['run', 'build'], { cwd: dossier, stdio: 'ignore' });
const mcp = await import(pathToFileURL(join(dossier, 'node_modules/@astratra/mcp/src/index.js')).href);

// La base : un fichier SQLite, ou une base PostgreSQL d'essai créée pour l'occasion.
let reglageBase = {};
let nettoyerBase = async () => {};
if (base === 'sqlite') {
  const fichier = join(travail, `oauth-${Date.now()}.sqlite`);
  reglageBase = { HUMALIS_BASE: fichier };
  nettoyerBase = async () => { for (const f of [fichier, fichier + '-wal', fichier + '-shm']) rmSync(f, { force: true }); };
} else if (base === 'postgres') {
  const { default: pg } = await import(pathToFileURL(join(dossier, 'node_modules/pg/lib/index.js')).href);
  const nomBase = 'humalis_essai_oauth_' + randomBytes(4).toString('hex');
  const admin = new pg.Client({ connectionString: postgres });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${nomBase}`);
  await admin.end();
  const url = new URL(postgres);
  url.pathname = '/' + nomBase;
  reglageBase = { DATABASE_URL: url.toString() };
  nettoyerBase = async () => {
    const a = new pg.Client({ connectionString: postgres });
    await a.connect();
    await a.query(`DROP DATABASE IF EXISTS ${nomBase} WITH (FORCE)`);
    await a.end();
  };
}

// Le retour de l'agent (son adresse de redirection) : il garde ce que le navigateur lui rapporte.
let rapporte;
const retour = createServer((req, res) => {
  rapporte = new URL(req.url, RETOUR).searchParams;
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end('<!doctype html><title>Agent</title><p>L’agent a reçu la réponse : vous pouvez fermer cette page.</p>');
});
await new Promise((ok) => retour.listen(PORT_RETOUR, '127.0.0.1', ok));

const serveur = spawn('node', ['dist/src/demarrer.js'], {
  cwd: dossier,
  env: {
    ...process.env,
    PORT: String(PORT),
    JWT_SECRET: randomBytes(32).toString('hex'),
    HUMALIS_ADMIN_EMAIL: ADMIN,
    HUMALIS_ADMIN_MOT_DE_PASSE: MOT_DE_PASSE,
    HUMALIS_ADRESSE: adresse,
    HUMALIS_MCP_CLIENTS: JSON.stringify([{ client_id: CLIENT, redirect_uris: [RETOUR], client_name: 'Agent de l’essai' }]),
    ...reglageBase,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let journal = '';
serveur.stdout.on('data', (d) => (journal += d));
serveur.stderr.on('data', (d) => (journal += d));

let verifications = 0;
const ok = (texte) => { verifications++; console.log(`✓ ${texte}`); };
const formulaire = (champs) => fetch(adresse + '/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(champs) });
const lireProduits = async (jeton) => {
  const c = mcp.createMcpClient({ name: 'agent-essai', version: '1.0.0' }, { timeoutMs: 5000 });
  try {
    await c.connect(mcp.createStreamableHttpClientTransport(adresse + '/api/outils', { token: jeton }));
    return JSON.stringify(await c.callTool({ name: 'lire_produit', arguments: {} }));
  } catch (e) {
    return 'refus : ' + String(e?.message ?? e);
  } finally {
    await c.close().catch(() => {});
  }
};

try {
  let pret = false;
  for (let i = 0; i < 80 && !pret; i++) {
    pret = await fetch(adresse + '/sante').then((r) => r.ok, () => false);
    if (!pret) await attendre(250);
  }
  if (!pret) throw new Error(`Le serveur produit ne s’est pas lancé :\n${journal}`);
  const connexion = await (await fetch(adresse + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-humalis-mobile': '1' }, body: JSON.stringify({ email: ADMIN, password: MOT_DE_PASSE }) })).json();
  await fetch(adresse + '/api/produits', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + connexion.data.token }, body: JSON.stringify({ nom: 'Vélo rouge', prix: 450 }) });
  console.log(`Serveur prêt : ${adresse} (base : ${base}).`);

  // 1. L'agent découvre le serveur d'autorisation à partir du refus du point MCP.
  const refus = await fetch(adresse + '/api/outils', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });
  const prm = await mcp.discoverProtectedResourceMetadata(adresse + '/api/outils', { wwwAuthenticate: refus.headers.get('www-authenticate') ?? undefined });
  const as = await mcp.discoverAuthorizationServerMetadata(prm.authorization_servers[0]);
  if (refus.status !== 401 || as.issuer !== adresse + '/oauth' || !as.code_challenge_methods_supported.includes('S256')) throw new Error('Découverte inattendue : ' + JSON.stringify({ statut: refus.status, as }));
  ok(`1. découverte : 401 au point MCP, ressource ${prm.resource}, serveur d’autorisation ${as.issuer} (PKCE S256)`);

  const require = createRequire(import.meta.url);
  let playwright;
  try { playwright = require('playwright'); } catch { throw new Error('Playwright est introuvable : NODE_PATH doit mener à un node_modules qui le contient.'); }
  const navigateur = await playwright.chromium.launch({ channel: 'chromium' }).catch(() => playwright.chromium.launch());
  try {
    const contexte = await navigateur.newContext();
    // La personne se connecte à l'application dans ce navigateur (le cookie de session reste dans le navigateur).
    const login = await contexte.request.post(adresse + '/auth/login', { data: { email: ADMIN, password: MOT_DE_PASSE } });
    if (!login.ok()) throw new Error('Connexion dans le navigateur refusée : ' + login.status());
    const page = await contexte.newPage();

    const autoriser = async (capture) => {
      const pkce = mcp.createPkceChallenge();
      const state = randomBytes(16).toString('base64url');
      const url = mcp.buildAuthorizationUrl({ authorizationEndpoint: as.authorization_endpoint, clientId: CLIENT, redirectUri: RETOUR, resource: prm.resource, codeChallenge: pkce.codeChallenge, state, scope: 'mcp' });
      rapporte = undefined;
      await page.goto(url);
      await page.getByRole('button', { name: 'Autoriser', exact: true }).waitFor({ state: 'visible', timeout: 10_000 });
      const texte = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
      if (capture) await page.screenshot({ path: join(travail, capture), fullPage: true });
      await page.getByRole('button', { name: 'Autoriser', exact: true }).click();
      for (let i = 0; i < 50 && !rapporte; i++) await attendre(100);
      if (!rapporte) throw new Error('Le navigateur n’est pas revenu vers l’agent.');
      const { code } = mcp.validateAuthorizationResponse(rapporte, { expectedState: state, expectedIssuer: as.issuer });
      const jetons = await (await formulaire({ grant_type: 'authorization_code', code, code_verifier: pkce.codeVerifier, client_id: CLIENT, redirect_uri: RETOUR, resource: prm.resource })).json();
      if (!jetons.access_token) throw new Error('Échange du code refusé : ' + JSON.stringify(jetons));
      return { texte, jetons };
    };

    // 2. Consentement dans Chromium.
    const premier = await autoriser('oauth-consentement.png');
    if (!premier.texte.includes('agent.exemple.test') || !premier.texte.includes('lire « produit »')) throw new Error('Écran de consentement inattendu : ' + premier.texte);
    ok(`2. Chromium : « ${premier.texte.slice(0, 170)}… » → « Autoriser » → retour vers l’agent (state et iss vérifiés)`);

    // 3. L'agent appelle un outil ; rafraîchit ; l'ancien jeton de rafraîchissement réutilisé fait tomber l'autorisation.
    const lu = await lireProduits(premier.jetons.access_token);
    if (!lu.includes('Vélo rouge')) throw new Error('Lecture MCP inattendue : ' + lu);
    const suivant = await (await formulaire({ grant_type: 'refresh_token', refresh_token: premier.jetons.refresh_token, client_id: CLIENT, resource: prm.resource })).json();
    const reutilise = await (await formulaire({ grant_type: 'refresh_token', refresh_token: premier.jetons.refresh_token, client_id: CLIENT, resource: prm.resource })).json();
    const apres = await lireProduits(suivant.access_token);
    if (!suivant.access_token || reutilise.error !== 'invalid_grant' || !apres.startsWith('refus')) throw new Error('Rotation inattendue : ' + JSON.stringify({ suivant: Boolean(suivant.access_token), reutilise, apres }));
    ok('3. l’agent lit « Vélo rouge » par lire_produit ; rafraîchi ; l’ancien jeton de rafraîchissement réutilisé → invalid_grant, l’autorisation entière tombe');

    // 4. La page « Mes agents autorisés » : « Retirer ».
    const second = await autoriser();
    if (!(await lireProduits(second.jetons.access_token)).includes('Vélo rouge')) throw new Error('La nouvelle autorisation ne marche pas.');
    await page.goto(adresse + '/oauth/autorisations');
    const bouton = page.getByRole('button', { name: 'Retirer l’accès de agent.exemple.test' }).first();
    await bouton.waitFor({ state: 'visible', timeout: 10_000 });
    await page.screenshot({ path: join(travail, 'oauth-autorisations.png'), fullPage: true });
    const avant = await page.getByRole('button', { name: /^Retirer l’accès/ }).count();
    await bouton.click();
    for (let i = 0; i < 50 && (await page.getByRole('button', { name: /^Retirer l’accès/ }).count()) >= avant; i++) await attendre(100);
    const refuse = await lireProduits(second.jetons.access_token);
    if (!refuse.startsWith('refus')) throw new Error('L’agent marche encore après le retrait : ' + refuse);
    ok(`4. « Mes agents autorisés » : ${avant} accès listé(s), « Retirer » → l’agent est refusé`);
    console.log(`Captures : ${travail}/oauth-*.png`);
  } finally {
    await navigateur.close();
  }
} catch (erreur) {
  console.error(`✗ ${erreur.message}`);
  verifications = 0;
} finally {
  serveur.kill('SIGTERM');
  retour.close();
  await attendre(300);
  await nettoyerBase().catch((e) => console.error('Nettoyage de la base : ' + e.message));
}
console.log(verifications ? `\nTout est vérifié (${verifications}).` : 'Rien n’a été vérifié.');
process.exit(verifications ? 0 : 1);
