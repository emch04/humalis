import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { executerDansChromium } from '../src/outils/tests-web.js';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';
import { playwright, SANS_NAVIGATEUR } from './revue-400/aide-z7.js';

/**
 * Étape IA4 — P11 dans un VRAI navigateur Chromium (Playwright) contre un VRAI serveur Humalis produit (SQLite) :
 * - question -> réponse au fil de l'eau + continuité de conversation (même conversationId) ;
 * - demande d'accord affichée d'elle-même -> Accepter (action exécutée) / Refuser (rien fait) ;
 * - essais d'attaque et négatifs : page sans session (401), accord d'un autre compte (403), accord rejoué (409),
 *   accord expiré (410), erreur 409/429/503, réponse géante coupée, flux coupé en cours de route ;
 * - IA simulée P17 dans Chromium sans réseau (qui repond + qui demande).
 *
 * Rejouer :
 *   NODE_PATH=<node_modules avec playwright> PLAYWRIGHT_BROWSERS_PATH=<cache playwright> npx vitest run tests/agents-pages-web.test.ts
 */

const PROGRAMME = `serveur "boutique" :
    roles gerant
    ia "rapide"
    donnee produit :
        nom : texte
        prix : nombre
    donnee commande :
        code : texte en secret
        article : texte
        total : nombre
        statut : texte au depart "ouverte"
    route "produits" :
        tout le monde peut lire produit
        seul admin peut creer produit
    route "commandes" :
        connecte peut lire commande
        connecte peut creer commande
        seul gerant peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"

    agent "conseiller" avec ia "rapide" :
        consignes "Tu aides les clients à choisir un produit et à suivre leur commande."
        peut lire produit
        peut lire commande
        peut faire "rembourser" sur commande avec accord
        au plus 10 etapes
        au plus 2 euros par conversation
        se souvient des conversations

    route "aide" :
        connecte peut parler a agent "conseiller"

page "aide" :
    titre "Aide"
    variable reponse = ""
    champ "question"
    bouton "Envoyer"
    bouton "Sortir"
    texte reponse
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "conseiller" champ "question" dans reponse
    quand l'utilisateur clique sur "Sortir" :
        se deconnecter
`;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

/** Lance un petit serveur de pilotage qui monte le vrai serveur Humalis produit + les fichiers statiques du web bâti sur la même origine. */
const LANCEUR_SERVEUR = String.raw`
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { ouvrirCoffre } from './dist/src/humalis/coffre.js';
import { creerStockageSqlite, ouvrirSqlite, transactionSqlite } from './dist/src/humalis/sqlite.js';
import { magasinAccordsSqlite, magasinConversationsSqlite } from './dist/src/humalis/agents.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const webDist = process.env.WEB_DIST;
let maintenant = Date.now();

const sqlite = ouvrirSqlite(':memory:');
const stockages = {
  produit: creerStockageSqlite(sqlite, 'produit'),
  commande: creerStockageSqlite(sqlite, 'commande'),
};
const transaction = transactionSqlite(sqlite, stockages);
const magasinConversations = magasinConversationsSqlite(sqlite);
const magasinAccords = magasinAccordsSqlite(sqlite);

const usersStore = createMemoryUsersStore();
const mdp = await hashPassword('MotDePasse-Essai-2026!');
const admin = await usersStore.create({ email: 'admin@b.test', passwordHash: mdp, role: 'admin' });
const gerant1 = await usersStore.create({ email: 'gerant1@b.test', passwordHash: mdp, role: 'gerant' });
const gerant2 = await usersStore.create({ email: 'gerant2@b.test', passwordHash: mdp, role: 'gerant' });
const client1 = await usersStore.create({ email: 'client1@b.test', passwordHash: mdp, role: 'utilisateur' });

const coffre = await ouvrirCoffre(null, { ENCRYPTION_KEY: Buffer.alloc(32, 9).toString('base64') });
const app = creerServeur({
  jwtSecret: 'secret-de-test-humalis-ia4-web-au-moins-32-caracteres',
  usersStore,
  stockages,
  transaction,
  magasinConversations,
  magasinAccords,
  coffre,
});

// État de contrôle de l'essai (permet de simuler une coupure réseau, un 409, un 503 ou l'expiration d'un accord).
let couperProchainFlux = false;
let statutForce = null;
let erreurForcee = '';

const serveur = createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  if (u.pathname === '/__essai/etat' && req.method === 'POST') {
    let b = '';
    req.on('data', (d) => (b += d));
    req.on('end', async () => {
      const data = JSON.parse(b || '{}');
      if ('couperProchainFlux' in data) couperProchainFlux = Boolean(data.couperProchainFlux);
      if ('statutForce' in data) { statutForce = data.statutForce; erreurForcee = data.erreurForcee ?? ''; }
      if (data.expirerAccords) {
        await magasinAccords.expire(Date.now() + 3600_000);
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    return;
  }
  if (u.pathname === '/__essai/commandes' && req.method === 'GET') {
    stockages.commande.lister({ egal: {}, limite: 50 }).then((liste) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(liste));
    });
    return;
  }
  if (u.pathname === '/__essai/accords' && req.method === 'GET') {
    magasinAccords.list({ limit: 50 }).then((liste) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(liste));
    });
    return;
  }
  if (u.pathname === '/api/aide' && req.method === 'POST') {
    if (statutForce !== null) {
      const s = statutForce;
      const e = erreurForcee;
      statutForce = null;
      erreurForcee = '';
      res.writeHead(s, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ erreur: e }));
      return;
    }
    if (couperProchainFlux) {
      couperProchainFlux = false;
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
      res.write('data: ' + JSON.stringify({ t: 'Début de réponse…' }) + '\n\n');
      setTimeout(() => res.end(), 40);
      return;
    }
  }
  // Routes serveur API/auth : Express réel
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/auth/') || u.pathname === '/sante') {
    return app(req, res);
  }
  // Sinon : fichiers statiques de la vraie page web bâtie par Vite
  let rel = u.pathname === '/' || u.pathname === '/aide' ? '/index.html' : u.pathname;
  let chemin = join(webDist, rel);
  if (!existsSync(chemin)) chemin = join(webDist, 'index.html');
  res.writeHead(200, { 'content-type': MIME[extname(chemin)] ?? 'application/octet-stream' });
  res.end(readFileSync(chemin));
});

await stockages.produit.creer({ nom: 'Vélo rouge', prix: 450 });
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
const port = serveur.address().port;

// Les commandes passent par la vraie route du serveur : le champ « en secret » y est chiffré, comme en production.
const base = 'http://127.0.0.1:' + port;
const connexion = await (await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-humalis-mobile': '1' }, body: JSON.stringify({ email: 'admin@b.test', password: 'MotDePasse-Essai-2026!' }) })).json();
const entetes = { 'content-type': 'application/json', authorization: 'Bearer ' + connexion.data.token };
const creerCommande = async (f) => (await fetch(base + '/api/commandes', { method: 'POST', headers: entetes, body: JSON.stringify(f) })).json();
const cmd1 = await creerCommande({ code: 'CODE-SECRET-1', article: 'Vélo rouge', total: 450 });
const cmd2 = await creerCommande({ code: 'CODE-SECRET-2', article: 'Casque bleu', total: 120 });
const cmd3 = await creerCommande({ code: 'CODE-SECRET-3', article: 'Gourde', total: 80 });
const cmd4 = await creerCommande({ code: 'CODE-SECRET-4', article: 'Sonnette', total: 15 });
if (!cmd4.id) throw new Error('commandes non créées : ' + JSON.stringify(cmd4));
process.stdout.write(JSON.stringify({ port, commandes: [cmd1.id, cmd2.id, cmd3.id, cmd4.id], comptes: { admin: admin.id, gerant1: gerant1.id, gerant2: gerant2.id, client1: client1.id } }) + '\n');
process.on('SIGTERM', () => { serveur.close(); sqlite.fermer(); process.exit(0); });
`;

describe.skipIf(SANS_NAVIGATEUR)('IA4 — P11 : vraie page web dans Chromium contre un vrai serveur produit', () => {
  let fauxIa: Server;
  let enfant: ChildProcess;
  let navigateur: any;
  let urlSite = '';
  let commandesIds: string[] = [];
  let modeIa = 'flux';
  // Les flux lents du faux service qui sont allés jusqu'au bout (ou que la page a coupés).
  let fluxLentsFinis = 0;
  let cibleRembourser = '';
  const historiquesIa: Array<{ messages: Array<{ role: string; content: string }> }> = [];

  beforeAll(async () => {
    const { application, diagnostics } = compiler(PROGRAMME);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    // 1. Faux service IA (compatible OpenAI) pour piloter flux lent, mémoire, accord et réponse géante.
    fauxIa = createServer((req, res) => {
      let brut = '';
      req.on('data', (d) => (brut += d));
      req.on('end', () => {
        const corps = JSON.parse(brut || '{}');
        historiquesIa.push(corps);
        // Le dernier message est un résultat d'outil : l'agent répond ; sinon il (re)demande l'outil (la mémoire garde les tours d'avant).
        const derniers = corps.messages ?? [];
        // IA4 : après la décision de la personne, le serveur ajoute sa note ; l'agent conclut au fil de l'eau.
        const dernierMessage = derniers[derniers.length - 1] ?? {};
        const dernierTexte = typeof dernierMessage.content === 'string' ? dernierMessage.content : JSON.stringify(dernierMessage.content ?? '');
        if (dernierMessage.role === 'user' && dernierTexte.startsWith('Note du serveur')) {
          const conclusion = dernierTexte.includes('a accepté') ? 'C’est fait : la commande est remboursée.' : 'Entendu, je ne rembourse pas.';
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          for (const mot of conclusion.match(/\S+\s*/g)!) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: mot }, finish_reason: null }] })}\n\n`);
          res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] })}\n\n`);
          res.end('data: [DONE]\n\n');
          return;
        }
        const aOutil = derniers.length > 0 && derniers[derniers.length - 1].role === 'tool';
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        if (modeIa === 'flux') {
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Première partie ' }, finish_reason: null }] })}\n\n`);
          setTimeout(() => {
            res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'et suite au fil de l’eau.' }, finish_reason: 'stop' }] })}\n\n`);
            res.write(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 100, completion_tokens: 50 } })}\n\n`);
            res.end('data: [DONE]\n\n');
          }, 180);
          return;
        }
        if (modeIa === 'memoire') {
          const questions = (corps.messages ?? []).filter((m: { role: string }) => m.role === 'user').map((m: { content: string }) => m.content).join(' || ');
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Mémoire : ' + questions }, finish_reason: 'stop' }] })}\n\n`);
          res.end('data: [DONE]\n\n');
          return;
        }
        if (modeIa === 'rembourser') {
          if (!aOutil) {
            res.write(`data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c_remb', function: { name: 'faire_rembourser_commande', arguments: JSON.stringify({ id: cibleRembourser }) } }] }, finish_reason: 'tool_calls' }] })}\n\n`);
          } else {
            res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Je propose de rembourser la commande ' + cibleRembourser + '.' }, finish_reason: 'stop' }] })}\n\n`);
          }
          res.end('data: [DONE]\n\n');
          return;
        }
        if (modeIa === 'lent') {
          // Un premier morceau, puis la suite une seconde et demie plus tard : le temps de se déconnecter au milieu.
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Début lent ' }, finish_reason: null }] })}\n\n`);
          let fini = false;
          const finir = () => { if (!fini) { fini = true; fluxLentsFinis++; } };
          res.on('close', finir);
          setTimeout(() => {
            if (!res.writableEnded && !res.destroyed) {
              res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'et fin lente.' }, finish_reason: 'stop' }] })}\n\n`);
              res.end('data: [DONE]\n\n');
            }
            finir();
          }, 1500);
          return;
        }
        if (modeIa === 'injection') {
          // Une cible et un texte piégés : la page doit les montrer comme du texte, jamais comme du HTML.
          if (!aOutil) {
            res.write(`data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c_inj', function: { name: 'faire_rembourser_commande', arguments: JSON.stringify({ id: '<img src=x onerror="window.__pirate=1">' }) } }] }, finish_reason: 'tool_calls' }] })}\n\n`);
          } else {
            res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: '<b>gras</b><img src=x onerror="window.__pirate=2">' }, finish_reason: 'stop' }] })}\n\n`);
          }
          res.end('data: [DONE]\n\n');
          return;
        }
        if (modeIa === 'cher') {
          // Le service compte 2 000 000 jetons d'entrée et 1 000 000 de sortie : 0,5 × 2 + 1,5 × 1 = 2,5 € > 2 €.
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Réponse coûteuse.' }, finish_reason: 'stop' }] })}\n\n`);
          res.write(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 2_000_000, completion_tokens: 1_000_000 } })}\n\n`);
          res.end('data: [DONE]\n\n');
          return;
        }
        if (modeIa === 'geant') {
          for (let i = 0; i < 60; i++) {
            res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Z'.repeat(4000) }, finish_reason: null }] })}\n\n`);
          }
          res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] })}\n\n`);
          res.end('data: [DONE]\n\n');
          return;
        }
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'OK' }, finish_reason: 'stop' }] })}\n\n`);
        res.end('data: [DONE]\n\n');
      });
    });
    await new Promise<void>((ok) => fauxIa.listen(0, '127.0.0.1', ok));
    const portIa = (fauxIa.address() as { port: number }).port;

    // 2. Construit le vrai serveur produit.
    const dossierServeur = dossierDEssai('humalis-ia4-serveur');
    mkdirSync(dossierServeur, { recursive: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'boutique', source: 'boutique.humalis' })) {
      const complet = join(dossierServeur, chemin);
      mkdirSync(resolve(complet, '..'), { recursive: true });
      writeFileSync(complet, contenu);
    }
    installerSiBesoin(dossierServeur);
    execFileSync('npm', ['run', 'build'], { cwd: dossierServeur, stdio: 'pipe' });
    writeFileSync(join(dossierServeur, 'lancer-essai.mjs'), LANCEUR_SERVEUR);

    // 3. Construit la vraie page web (moteur Humalis + Vite).
    const dossierWeb = dossierDEssai('humalis-ia4-web');
    mkdirSync(dossierWeb, { recursive: true });
    for (const [chemin, contenu] of genererProjetMoteur(application!, { nom: 'boutique', source: 'boutique.humalis' })) {
      const complet = join(dossierWeb, chemin);
      mkdirSync(resolve(complet, '..'), { recursive: true });
      writeFileSync(complet, contenu);
    }
    installerSiBesoin(dossierWeb);
    execFileSync('npm', ['run', 'build'], { cwd: dossierWeb, stdio: 'pipe' });

    // 4. Lance le serveur produit + fichiers statiques web sur la même origine.
    enfant = spawn(process.execPath, ['lancer-essai.mjs'], {
      cwd: dossierServeur,
      env: {
        ...process.env,
        WEB_DIST: join(dossierWeb, 'dist'),
        HUMALIS_IA_RAPIDE_ADRESSE: `http://127.0.0.1:${portIa}/v1`,
        HUMALIS_IA_RAPIDE_MODELE: 'm-rapide',
        HUMALIS_IA_RAPIDE_PRIX_ENTREE: '0.5',
        HUMALIS_IA_RAPIDE_PRIX_SORTIE: '1.5',
        HUMALIS_IA_PAR_HEURE: '200',
        // L'essai se connecte une vingtaine de fois depuis la même adresse.
        HUMALIS_LIMITE_CONNEXION: '200',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const info = await new Promise<{ port: number; commandes: string[] }>((ok, echec) => {
      let err = '';
      enfant.stderr?.on('data', (d) => { err += String(d); if (process.env.HUMALIS_ESSAI_JOURNAL) process.stderr.write(d); });
      // Le serveur peut écrire d'abord ses propres messages (le coffre, par exemple) : on attend la ligne JSON du lanceur.
      let sortie = '';
      enfant.stdout?.on('data', (d) => {
        sortie += String(d);
        const ligne = sortie.split('\n').find((l) => l.startsWith('{"port"'));
        if (ligne) ok(JSON.parse(ligne));
      });
      enfant.once('exit', (code) => echec(new Error(`Serveur arrêté (${code}) : ${err}`)));
    });
    urlSite = `http://127.0.0.1:${info.port}`;
    commandesIds = info.commandes;

    const pw = playwright()!;
    try {
      navigateur = await pw.chromium.launch({ channel: 'chromium' });
    } catch {
      navigateur = await pw.chromium.launch();
    }
  }, 180_000);

  afterAll(async () => {
    await navigateur?.close();
    enfant?.kill('SIGTERM');
    await new Promise<void>((ok) => (fauxIa ? fauxIa.close(() => ok()) : ok()));
  });

  async function ouvrirConnecte(email: string) {
    const contexte = await navigateur.newContext();
    const page = await contexte.newPage();
    await page.goto(`${urlSite}/aide`, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('question', { exact: true }).waitFor({ state: 'visible', timeout: 10_000 });
    // Connecte le compte dans le contexte navigateur (pose les cookies HttpOnly + astratra_csrf).
    const ok = await page.evaluate(async (e: string) => {
      await fetch('/auth/me', { credentials: 'same-origin' });
      const r = await fetch('/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email: e, password: 'MotDePasse-Essai-2026!' }),
      });
      return r.ok;
    }, email);
    expect(ok).toBe(true);
    return { contexte, page };
  }

  async function statutCommande(id: string): Promise<string> {
    const liste = (await (await fetch(`${urlSite}/__essai/commandes`)).json()) as Array<{ id: string; statut: string }>;
    return liste.find((c) => c.id === id)!.statut;
  }

  it('diffuse la réponse au fil de l’eau et garde la conversation d’un envoi à l’autre', async () => {
    const { contexte, page } = await ouvrirConnecte('client1@b.test');
    page.on('pageerror', (e: Error) => console.error('PAGEERROR:', e));
    page.on('console', (m: any) => { if (m.type() === 'error') console.error('CONSOLE:', m.text()); });
    try {
      modeIa = 'flux';
      await page.getByLabel('question', { exact: true }).fill('Premier message');
      await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
      // Vérifie l'arrivée au fil de l'eau (premier morceau visible avant le second).
      await page.getByText('Première partie', { exact: false }).waitFor({ state: 'visible', timeout: 5000 });
      await page.getByText('Première partie et suite au fil de l’eau.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });

      // Deuxième message sur la même page : la conversation continue avec le même conversationId !
      modeIa = 'memoire';
      await page.getByLabel('question', { exact: true }).fill('Deuxième message');
      await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await page.getByText('Mémoire : Premier message || Deuxième message', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
    } finally {
      await contexte.close();
    }
  }, 30_000);

  /** Les décisions envoyées par la page (POST /api/aide/accords/:id) : aucune ne part sans un clic. */
  function suivreDecisions(page: any): string[] {
    const vues: string[] = [];
    page.on('request', (r: any) => { if (r.method() === 'POST' && /\/api\/aide\/accords\//.test(r.url())) vues.push(r.postData() ?? ''); });
    return vues;
  }

  async function texteDe(locator: any): Promise<string> {
    return String((await locator.textContent()) ?? '');
  }

  it('affiche la demande d’accord : Accepter exécute l’action ; Refuser ne fait rien', async () => {
    const { contexte, page } = await ouvrirConnecte('gerant1@b.test');
    const decisions = suivreDecisions(page);
    try {
      // 1. Accepter, sur la commande 1.
      modeIa = 'rembourser';
      cibleRembourser = commandesIds[0]!;
      await page.getByLabel('question', { exact: true }).fill('Rembourse la première commande');
      await page.getByRole('button', { name: 'Envoyer', exact: true }).click();

      // La carte d'accord apparaît d'elle-même : ce qui sera fait, sur quelle fiche.
      const carte = page.locator('.humalis-accord-agent').first();
      await carte.waitFor({ state: 'visible', timeout: 5000 });
      const contenu = await texteDe(carte);
      expect(contenu).toContain('conseiller');
      expect(contenu).toContain('rembourser');
      expect(contenu).toContain('commande');
      // La fiche est dite par un champ lisible (le premier champ de texte qui n'est pas secret), pas par son identifiant.
      expect(contenu).toContain('Vélo rouge');
      expect(contenu).not.toContain(cibleRembourser);
      expect(contenu).not.toContain('CODE-SECRET');
      expect(await page.getByRole('alertdialog').count()).toBe(1);
      // La réponse de l'agent arrive quand même, sous la carte.
      await page.getByText('Je propose de rembourser la commande ' + cibleRembourser + '.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });

      // Rien n'est fait ni envoyé avant le geste de la personne, même après un délai.
      await page.waitForTimeout(400);
      expect(decisions).toEqual([]);
      expect(await statutCommande(cibleRembourser)).toBe('ouverte');

      await carte.getByRole('button', { name: 'Accepter', exact: true }).click();
      await page.getByText(/Accord donné.*rembourser/i).waitFor({ state: 'visible', timeout: 5000 });
      await carte.waitFor({ state: 'detached', timeout: 5000 });
      expect(decisions).toEqual([JSON.stringify({ decision: 'approuver' })]);
      expect(await statutCommande(cibleRembourser)).toBe('remboursee');
      // L'agent reprend la conversation : la note du serveur lui donne la fiche après l'action, il conclut au fil de l'eau.
      await page.getByText('C’est fait : la commande est remboursée.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
      const note = historiquesIa[historiquesIa.length - 1]!.messages.at(-1)!.content;
      expect(note).toContain('a accepté');
      expect(note).toContain('remboursee');
      expect(note).toContain('UNTRUSTED_DATA');

      // 2. Refuser, sur la commande 2 (dans la même conversation).
      cibleRembourser = commandesIds[1]!;
      await page.getByLabel('question', { exact: true }).fill('Rembourse la deuxième commande');
      await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
      const carte2 = page.locator('.humalis-accord-agent').first();
      await carte2.waitFor({ state: 'visible', timeout: 5000 });
      expect(await texteDe(carte2)).toContain('Casque bleu');
      await carte2.getByRole('button', { name: 'Refuser', exact: true }).click();
      await page.getByText(/Action.*rembourser.*refusée/i).waitFor({ state: 'visible', timeout: 5000 });
      // Après « Refuser », l'agent le sait aussi.
      await page.getByText('Entendu, je ne rembourse pas.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
      expect(historiquesIa[historiquesIa.length - 1]!.messages.at(-1)!.content).toContain('a refusé');
      await carte2.waitFor({ state: 'detached', timeout: 5000 });
      expect(decisions[1]).toBe(JSON.stringify({ decision: 'refuser' }));
      expect(await statutCommande(cibleRembourser)).toBe('ouverte');
      const accords = (await (await fetch(`${urlSite}/__essai/accords`)).json()) as Array<{ status: string }>;
      expect(accords.map((a) => a.status).sort()).toEqual(['approved', 'rejected']);
      // Aucun champ secret n'est jamais parti vers le modèle (ni dans la note de reprise, ni ailleurs).
      expect(JSON.stringify(historiquesIa)).not.toContain('CODE-SECRET');
    } finally {
      await contexte.close();
    }
  }, 30_000);

  it('réaffiche au rechargement les demandes encore en attente du compte, jamais celles d’un autre compte', async () => {
    const { contexte, page } = await ouvrirConnecte('gerant1@b.test');
    const { contexte: ctxAutre, page: autre } = await ouvrirConnecte('gerant2@b.test');
    const { contexte: ctxAdmin, page: admin } = await ouvrirConnecte('admin@b.test');
    try {
      modeIa = 'rembourser';
      cibleRembourser = commandesIds[3]!;
      await page.getByLabel('question', { exact: true }).fill('Rembourse la sonnette');
      await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await page.locator('.humalis-accord-agent').first().waitFor({ state: 'visible', timeout: 5000 });

      // La page rechargée relit les demandes en attente de son compte et les montre de nouveau.
      await page.reload({ waitUntil: 'domcontentloaded' });
      const revenue = page.locator('.humalis-accord-agent').first();
      await revenue.waitFor({ state: 'visible', timeout: 10_000 });
      expect(await texteDe(revenue)).toContain('Sonnette');
      expect(await page.locator('.humalis-accord-agent').count()).toBe(1);

      // Un autre compte du même rôle, et même un admin, ne la voient jamais réapparaître chez eux.
      for (const p of [autre, admin]) {
        await p.reload({ waitUntil: 'domcontentloaded' });
        await p.getByLabel('question', { exact: true }).waitFor({ state: 'visible', timeout: 10_000 });
        await p.waitForTimeout(800);
        expect(await p.locator('.humalis-accord-agent').count()).toBe(0);
      }
      const vuParAutre = await autre.evaluate(async () => (await fetch('/api/aide/accords?pour=moi', { credentials: 'same-origin' })).json());
      expect(vuParAutre).toEqual([]);

      // Accepter sur la carte réaffichée : l'action est faite, et la conclusion de l'agent est dite.
      await revenue.getByRole('button', { name: 'Accepter', exact: true }).click();
      await page.getByText('C’est fait : la commande est remboursée.', { exact: false }).first().waitFor({ state: 'visible', timeout: 5000 });
      expect(await statutCommande(cibleRembourser)).toBe('remboursee');
      // Plus rien en attente : un nouveau rechargement ne montre plus de carte.
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByLabel('question', { exact: true }).waitFor({ state: 'visible', timeout: 10_000 });
      await page.waitForTimeout(800);
      expect(await page.locator('.humalis-accord-agent').count()).toBe(0);
    } finally {
      await contexte.close();
      await ctxAutre.close();
      await ctxAdmin.close();
    }
  }, 45_000);

  it('oublie la conversation à la déconnexion : le compte suivant repart d’une conversation neuve', async () => {
    const { contexte, page } = await ouvrirConnecte('client1@b.test');
    const envois: Array<Record<string, unknown>> = [];
    page.on('request', (r: any) => { if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/aide') envois.push(JSON.parse(r.postData() ?? '{}')); });
    try {
      modeIa = 'flux';
      await page.getByLabel('question', { exact: true }).fill('Bonjour');
      await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await page.getByText('Première partie et suite au fil de l’eau.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
      modeIa = 'memoire';
      await page.getByLabel('question', { exact: true }).fill('Encore');
      await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await expect.poll(() => envois.length).toBe(2);
      expect(envois[0]!.conversationId).toBeUndefined();
      expect(typeof envois[1]!.conversationId).toBe('string');
      // La seconde réponse a son propre texte : on attend qu'elle soit là (pas un texte déjà affiché par la première).
      await page.getByText('Mémoire : Bonjour || Encore', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
      modeIa = 'flux';

      // Déconnexion par la page, puis un autre compte sur le même onglet.
      await Promise.all([page.waitForResponse((r: any) => r.url().endsWith('/auth/me')), page.getByRole('button', { name: 'Sortir', exact: true }).click()]);
      const ok = await page.evaluate(async () => (await fetch('/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ email: 'gerant2@b.test', password: 'MotDePasse-Essai-2026!' }) })).ok);
      expect(ok).toBe(true);
      await page.getByLabel('question', { exact: true }).fill('Je suis un autre compte');
      await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await expect.poll(() => envois.length).toBe(3);
      // L'identifiant de la conversation d'avant n'est pas renvoyé (le serveur l'aurait de toute façon refusé en 404).
      expect(envois[2]!.conversationId).toBeUndefined();
      await page.getByText('Première partie et suite au fil de l’eau.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
    } finally {
      await contexte.close();
    }
  }, 30_000);

  it('la déconnexion pendant une réponse en cours coupe le flux : rien de l’ancienne conversation ne revient', async () => {
    const { contexte, page } = await ouvrirConnecte('client1@b.test');
    const envois: Array<Record<string, unknown>> = [];
    page.on('request', (r: any) => { if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/aide') envois.push(JSON.parse(r.postData() ?? '{}')); });
    try {
      // Une conversation existe déjà (son identifiant est gardé par la page).
      modeIa = 'flux';
      await page.getByLabel('question', { exact: true }).fill('Bonjour');
      await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await page.getByText('Première partie et suite au fil de l’eau.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
      // Une réponse lente commence ; la personne se déconnecte au milieu.
      modeIa = 'lent';
      const finisAvant = fluxLentsFinis;
      await page.getByLabel('question', { exact: true }).fill('Une question longue');
      await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await page.getByText('Début lent', { exact: false }).waitFor({ state: 'visible', timeout: 5000 });
      await Promise.all([page.waitForResponse((r: any) => r.url().endsWith('/auth/me')), page.getByRole('button', { name: 'Sortir', exact: true }).click()]);
      // On attend que le flux lent soit terminé côté service (coupé, ou allé au bout) : plus rien ne peut arriver après.
      await expect.poll(() => fluxLentsFinis, { timeout: 5000 }).toBe(finisAvant + 1);
      await page.waitForTimeout(300);
      // La suite de l'ancienne réponse n'est jamais écrite dans la page après la déconnexion, et aucune erreur n'est dite.
      expect(await page.getByText('et fin lente.', { exact: false }).count()).toBe(0);
      expect(await page.getByText('interrompue', { exact: false }).count()).toBe(0);
      // Un autre compte sur le même onglet repart d'une conversation neuve.
      const ok = await page.evaluate(async () => (await fetch('/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ email: 'gerant2@b.test', password: 'MotDePasse-Essai-2026!' }) })).ok);
      expect(ok).toBe(true);
      modeIa = 'flux';
      await page.getByLabel('question', { exact: true }).fill('Je suis un autre compte');
      await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await expect.poll(() => envois.length).toBe(3);
      expect(envois[2]!.conversationId).toBeUndefined();
      await page.getByText('Première partie et suite au fil de l’eau.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
    } finally {
      await contexte.close();
    }
  }, 30_000);

  it('ATTAQUES et NÉGATIFS : sans session, sans droit, accord d’un autre compte, expiré, rejoué, injection HTML, budget, 409/503, réponse géante, flux coupé', async () => {
    // 1. Page sans session : l'erreur est dite, rien ne part vers l'IA.
    const ctxAnonyme = await navigateur.newContext();
    try {
      const pageAnonyme = await ctxAnonyme.newPage();
      await pageAnonyme.goto(`${urlSite}/aide`, { waitUntil: 'domcontentloaded' });
      await pageAnonyme.getByLabel('question', { exact: true }).waitFor({ state: 'visible', timeout: 10_000 });
      const avant = historiquesIa.length;
      await pageAnonyme.getByLabel('question', { exact: true }).fill('Bonjour sans compte');
      await pageAnonyme.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await pageAnonyme.getByText('Connectez-vous pour parler à cet agent.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
      expect(historiquesIa.length).toBe(avant);
    } finally {
      await ctxAnonyme.close();
    }

    // 2. Un client sans le droit « rembourser » : aucune demande d'accord, rien n'est fait.
    {
      const { contexte, page } = await ouvrirConnecte('client1@b.test');
      try {
        modeIa = 'rembourser';
        cibleRembourser = commandesIds[2]!;
        await page.getByLabel('question', { exact: true }).fill('Rembourse la commande 3');
        await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
        await page.getByText('Je propose de rembourser la commande ' + cibleRembourser + '.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
        expect(await page.locator('.humalis-accord-agent').count()).toBe(0);
        expect(await statutCommande(cibleRembourser)).toBe('ouverte');
      } finally {
        await contexte.close();
      }
    }

    const { contexte: ctxG1, page: pageG1 } = await ouvrirConnecte('gerant1@b.test');
    const { contexte: ctxG2, page: pageG2 } = await ouvrirConnecte('gerant2@b.test');
    try {
      // 3. Accord demandé pour gerant1 : gerant2 (autre compte, même rôle) ne peut ni le voir ni le donner.
      modeIa = 'rembourser';
      cibleRembourser = commandesIds[2]!;
      await pageG1.getByLabel('question', { exact: true }).fill('Rembourse la commande 3');
      await pageG1.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await pageG1.locator('.humalis-accord-agent').first().waitFor({ state: 'visible', timeout: 5000 });
      expect(await pageG2.locator('.humalis-accord-agent').count()).toBe(0);
      const accords = (await (await fetch(`${urlSite}/__essai/accords`)).json()) as Array<{ id: string; status: string }>;
      const enAttente = accords.find((a) => a.status === 'pending')!;
      expect(enAttente).toBeDefined();
      const tentative = await pageG2.evaluate(async (id: string) => {
        const csrf = document.cookie.match(/(?:^|; )astratra_csrf=([^;]*)/)?.[1] ?? '';
        const r = await fetch(`/api/aide/accords/${encodeURIComponent(id)}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': decodeURIComponent(csrf) }, credentials: 'same-origin', body: JSON.stringify({ decision: 'approuver' }) });
        return r.status;
      }, enAttente.id);
      expect(tentative).toBe(403);
      // Sans jeton CSRF, même gerant1 est refusé.
      const sansCsrf = await pageG1.evaluate(async (id: string) => (await fetch(`/api/aide/accords/${encodeURIComponent(id)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ decision: 'approuver' }) })).status, enAttente.id);
      expect(sansCsrf).toBe(403);
      expect(await statutCommande(cibleRembourser)).toBe('ouverte');

      // 4. L'accord expire avant le clic : la page le dit, la carte s'en va, rien n'est fait.
      await fetch(`${urlSite}/__essai/etat`, { method: 'POST', body: JSON.stringify({ expirerAccords: true }) });
      await pageG1.locator('.humalis-accord-agent').first().getByRole('button', { name: 'Accepter', exact: true }).click();
      await pageG1.getByText(/expiré/i).first().waitFor({ state: 'visible', timeout: 5000 });
      await pageG1.locator('.humalis-accord-agent').first().waitFor({ state: 'detached', timeout: 5000 });
      expect(await statutCommande(cibleRembourser)).toBe('ouverte');

      // 5. Accord déjà tranché ailleurs (autre onglet) : le clic sur la carte dit « déjà traité ».
      await pageG1.getByLabel('question', { exact: true }).fill('Rembourse encore la commande 3');
      await pageG1.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await pageG1.locator('.humalis-accord-agent').first().waitFor({ state: 'visible', timeout: 5000 });
      const accords2 = (await (await fetch(`${urlSite}/__essai/accords`)).json()) as Array<{ id: string; status: string }>;
      const aRejouer = accords2.find((a) => a.status === 'pending')!;
      const premier = await pageG1.evaluate(async (id: string) => {
        const csrf = document.cookie.match(/(?:^|; )astratra_csrf=([^;]*)/)?.[1] ?? '';
        return (await fetch(`/api/aide/accords/${encodeURIComponent(id)}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': decodeURIComponent(csrf) }, credentials: 'same-origin', body: JSON.stringify({ decision: 'refuser' }) })).status;
      }, aRejouer.id);
      expect(premier).toBe(200);
      await pageG1.locator('.humalis-accord-agent').first().getByRole('button', { name: 'Accepter', exact: true }).click();
      await pageG1.getByText(/déjà été traité/i).first().waitFor({ state: 'visible', timeout: 5000 });
      expect(await statutCommande(cibleRembourser)).toBe('ouverte');

      // 6. Injection HTML par le modèle (cible d'un accord, texte de la réponse) : montrée comme du texte.
      modeIa = 'injection';
      await pageG1.getByLabel('question', { exact: true }).fill('Rembourse la commande piégée');
      await pageG1.getByRole('button', { name: 'Envoyer', exact: true }).click();
      const piegee = pageG1.locator('.humalis-accord-agent').first();
      await piegee.waitFor({ state: 'visible', timeout: 5000 });
      expect(await texteDe(piegee)).toContain('<img src=x onerror="window.__pirate=1">');
      await pageG1.getByText('<b>gras</b><img src=x onerror="window.__pirate=2">', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
      expect(await pageG1.locator('img[onerror], b').count()).toBe(0);
      // Accepter sur une fiche qui n'existe pas : une erreur claire, rien n'est fait.
      await piegee.getByRole('button', { name: 'Accepter', exact: true }).click();
      await pageG1.waitForTimeout(500);
      expect(await pageG1.evaluate(() => (window as unknown as { __pirate?: number }).__pirate)).toBeUndefined();
      const statuts = ((await (await fetch(`${urlSite}/__essai/commandes`)).json()) as Array<{ statut: string }>).map((c) => c.statut);
      expect(statuts.filter((x) => x === 'remboursee')).toHaveLength(2);

      // 7. Le budget de la conversation (2 euros), dépassé pour de vrai : le serveur refuse la question suivante (429).
      modeIa = 'cher';
      await pageG1.getByLabel('question', { exact: true }).fill('Question coûteuse');
      await pageG1.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await pageG1.getByText('Réponse coûteuse.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
      const avantBudget = historiquesIa.length;
      await pageG1.getByLabel('question', { exact: true }).fill('Encore une');
      await pageG1.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await pageG1.getByText('Le budget de cette conversation (2 euros) est atteint.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
      expect(historiquesIa.length).toBe(avantBudget);

      // 8. Une fiche modifiée entre-temps (409) et un service absent (503) : la page montre le message du serveur.
      // Ces deux réponses sont posées par le lanceur d'essai devant le vrai serveur (la page ne fait que les afficher).
      for (const [statut, texte] of [
        [409, 'la fiche a changé entre-temps : rien n’a été modifié'],
        [503, "le prix des jetons de l'IA n'est pas réglé : HUMALIS_IA_RAPIDE_PRIX_ENTREE"],
      ] as const) {
        await fetch(`${urlSite}/__essai/etat`, { method: 'POST', body: JSON.stringify({ statutForce: statut, erreurForcee: texte }) });
        await pageG1.getByLabel('question', { exact: true }).fill(`Essai ${statut}`);
        await pageG1.getByRole('button', { name: 'Envoyer', exact: true }).click();
        await pageG1.getByText(texte.charAt(0).toUpperCase() + texte.slice(1) + '.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
      }
      // Une erreur sans message (un 403 de la protection CSRF ou des droits) : la page le dit avec ses mots.
      await fetch(`${urlSite}/__essai/etat`, { method: 'POST', body: JSON.stringify({ statutForce: 403, erreurForcee: '' }) });
      await pageG1.getByLabel('question', { exact: true }).fill('Essai 403');
      await pageG1.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await pageG1.getByText("Vous n'avez pas le droit de parler à cet agent.", { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
    } finally {
      await ctxG1.close();
      await ctxG2.close();
    }

    // 9. Réponse géante (coupée sans bloquer la page) et flux coupé en cours de route, dans une conversation neuve.
    const { contexte: ctx3, page: page3 } = await ouvrirConnecte('gerant2@b.test');
    try {
      modeIa = 'geant';
      await page3.getByLabel('question', { exact: true }).fill('Écris un roman géant');
      await page3.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await page3.getByText(/trop longue/i).first().waitFor({ state: 'visible', timeout: 10000 });

      await fetch(`${urlSite}/__essai/etat`, { method: 'POST', body: JSON.stringify({ couperProchainFlux: true }) });
      await page3.getByLabel('question', { exact: true }).fill('Flux coupé');
      await page3.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await page3.getByText("La réponse de l'agent a été interrompue avant la fin.", { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
      // La page reste utilisable après la coupure.
      modeIa = 'flux';
      await page3.getByLabel('question', { exact: true }).fill('Et maintenant ?');
      await page3.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await page3.getByText('Première partie et suite au fil de l’eau.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
    } finally {
      await ctx3.close();
    }
  }, 60_000);

  it('IA simulée P17 dans Chromium sans réseau (qui repond et qui demande)', async () => {
    const dossierWeb = dossierDEssai('humalis-ia4-web');
    const dist = join(dossierWeb, 'dist');
    // Sert uniquement le web statique (AUCUN serveur d'agent ni réseau IA !).
    const statique = createServer((req, res) => {
      const u = new URL(req.url!, 'http://127.0.0.1');
      let rel = u.pathname === '/' || u.pathname === '/aide' ? '/index.html' : u.pathname;
      let chemin = join(dist, rel);
      if (!existsSync(chemin)) chemin = join(dist, 'index.html');
      res.writeHead(200, { 'content-type': MIME[extname(chemin)] ?? 'application/octet-stream' });
      res.end(readFileSync(chemin));
    });
    await new Promise<void>((ok) => statique.listen(0, '127.0.0.1', ok));
    const portStat = (statique.address() as { port: number }).port;
    try {
      const sourceTests = `
test "réponse simulée de l'agent" de page "aide" :
    avec une ia simulee qui repond "Je vous conseille le vélo rouge."
    remplir champ "question" avec "Quel vélo ?"
    cliquer sur "Envoyer"
    verifier que texte "Je vous conseille le vélo rouge." est visible

test "demande d'accord simulée de l'agent" de page "aide" :
    avec une ia simulee qui demande "rembourser" sur la commande 3
    avec une ia simulee qui repond "Je propose de rembourser la commande 3."
    avec une ia simulee qui repond "C'est fait, la commande 3 est remboursée."
    remplir champ "question" avec "Rembourse la commande 3"
    cliquer sur "Envoyer"
    verifier que texte "Je propose de rembourser la commande 3." est visible
    verifier que texte "Accepter" est visible
    cliquer sur "Accepter"
    verifier que texte "C'est fait, la commande 3 est remboursée." est visible
`;
      const cas = analyserSyntaxe(analyser(sourceTests)).tests.map((t) => ({ fichier: 'aide.test.humalis', test: t as any }));
      // Exécute exactement le moteur de « humalis tester » (executerDansChromium) en pointant vers le Playwright disponible.
      const dossierFakePkg = dossierDEssai('humalis-ia4-tester-pkg');
      mkdirSync(dossierFakePkg, { recursive: true });
      // Crée un lien temporaire uniquement si NODE_PATH fournit playwright.
      const pwDir = (process.env.NODE_PATH ?? '').split(':').find((d) => d && existsSync(join(d, 'playwright')));
      if (pwDir) {
        const nm = join(dossierFakePkg, 'node_modules');
        rmSync(nm, { recursive: true, force: true });
        writeFileSync(join(dossierFakePkg, 'package.json'), '{"name":"pw-bridge","private":true}\n');
        execFileSync('ln', ['-s', pwDir, nm]);
      }
      const resultats = await executerDansChromium(dossierFakePkg, `http://127.0.0.1:${portStat}`, cas, true, [{ adresse: '/api/aide', agent: 'conseiller' }]);
      expect(resultats.length).toBeGreaterThanOrEqual(11);
      expect(resultats.filter((r) => !r.succes)).toEqual([]);
    } finally {
      await new Promise<void>((ok) => statique.close(() => ok()));
    }
  }, 30_000);
});
