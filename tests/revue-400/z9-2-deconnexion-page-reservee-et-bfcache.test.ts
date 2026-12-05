// R400-Z9-2 — Après déconnexion, la page réservée reste affichée et le bouton Précédent (bfcache) la restaure sans
// revérifier la session, aussi bien sur la cible web que sur la cible statique.
//
// Rejouer :
//   NODE_PATH=<node_modules avec playwright> PLAYWRIGHT_BROWSERS_PATH=<cache playwright> TMPDIR=<tmp> HUMALIS_CACHE=<cache> npx vitest run tests/revue-400/z9-2-deconnexion-page-reservee-et-bfcache.test.ts
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { spawn } from 'node:child_process';
import { extname, join, normalize, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { attendrePret, portsLibres } from '../aide-ports.js';
import { ADMIN, arreterGroupe, connecter, envEmails, fauxSmtp, inviter, lancerGroupe, MOT_DE_PASSE, pause, requete, toutArreter } from './aide.mjs';
import { preparerServeur } from './aide-essais.js';
import { SANS_NAVIGATEUR, chromium, construireWeb, ecrireStatique, programme, projetWeb, siteStatique } from './aide-z7.js';

const PROGRAMME_WEB = programme(
  'serveur "coffre" :',
  '>invitations vers "accueil"',
  '>emails',
  '>donnee secret par compte :',
  '>>message : texte',
  '>route "secrets" :',
  '>>connecte peut lire et creer secret',
  '>>connecte peut modifier secret',
  '',
  'page "accueil" :',
  '>titre "Accueil"',
  '>champ texte "Email"',
  '>champ texte "Mot de passe"',
  '>bouton "Connexion"',
  '>quand l\'utilisateur clique sur "Connexion" :',
  '>>se connecter avec champ "Email" et champ "Mot de passe"',
  '>lien "Tableau" vers "tableau"',
  '',
  'page "tableau" reservee a connecte sinon vers "accueil" :',
  '>variable secrets = []',
  '>quand la page se charge :',
  '>>envoyer requete vers "/api/secrets" dans secrets',
  '>titre "Tableau privé"',
  '>bouton "Sortir"',
  '>quand l\'utilisateur clique sur "Sortir" :',
  '>>se deconnecter',
  '>pour chaque s dans secrets :',
  '>>texte "{s.message}"',
);

const PROGRAMME_STATIQUE = programme(
  'serveur "coffre" :',
  '>invitations vers "accueil"',
  '>emails',
  '>donnee secret par compte :',
  '>>message : texte',
  '>route "secrets" :',
  '>>connecte peut lire et creer secret',
  '>>connecte peut modifier secret',
  '',
  'page "accueil" :',
  '>variable secrets = []',
  '>titre "Accueil"',
  '>si utilisateur est connecte :',
  '>>texte "Espace privé actif"',
  '>>bouton "Charger"',
  '>>quand l\'utilisateur clique sur "Charger" :',
  '>>>envoyer requete vers "/api/secrets" dans secrets',
  '>>pour chaque s dans secrets :',
  '>>>texte "{s.message}"',
  '>sinon :',
  '>>champ texte "Email"',
  '>>champ texte "Mot de passe"',
  '>>bouton "Connexion"',
  '>>quand l\'utilisateur clique sur "Connexion" :',
  '>>>se connecter avec champ "Email" et champ "Mot de passe"',
  '>>>envoyer requete vers "/api/secrets" dans secrets',
);

const TYPES_MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
};

async function demarrerNpmStart(dossier: string, env: Record<string, string>, port: number) {
  const { NODE_ENV: _omit, ...reste } = process.env;
  mkdirSync(join(dossier, 'donnees'), { recursive: true });
  const enfant = lancerGroupe('npm', ['start'], {
    cwd: dossier,
    env: {
      ...reste,
      NODE_ENV: 'production',
      JWT_SECRET: 'b'.repeat(48),
      HUMALIS_ADMIN_EMAIL: ADMIN,
      HUMALIS_ADMIN_MOT_DE_PASSE: MOT_DE_PASSE,
      HUMALIS_LIMITE_API: '1000000',
      HUMALIS_LIMITE_CONNEXION: '1000000',
      HUMALIS_ADRESSE_SITE: 'https://site.essai.test',
      DATABASE_URL: '',
      HUMALIS_BASE: '',
      ...env,
      PORT: String(port),
    },
  });
  await attendrePret(enfant, 'npm start z9-2');
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 200; i++) {
    if (await fetch(base + '/sante').then((r) => r.ok, () => false)) break;
    await pause(100);
  }
  return { base, enfant };
}

async function servirFrontal(distDir: string, apiPort: number) {
  const port = (await portsLibres(1))[0]!;
  const serveur = createServer((req, res) => {
    const chemin = (req.url ?? '/').split('?')[0];
    if (chemin.startsWith('/api/') || chemin.startsWith('/auth/')) {
      const p = httpRequest(
        { hostname: '127.0.0.1', port: apiPort, path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${port}` } },
        (r) => {
          res.writeHead(r.statusCode ?? 502, r.headers);
          r.pipe(res);
        },
      );
      req.pipe(p);
      return;
    }
    const racine = resolve(distDir);
    let fichier = normalize(join(racine, chemin === '/' ? 'index.html' : chemin));
    if (!fichier.startsWith(racine + '/') || !existsSync(fichier) || !statSync(fichier).isFile()) {
      const alt = normalize(join(racine, chemin, 'index.html'));
      fichier = alt.startsWith(racine + '/') && existsSync(alt) ? alt : join(racine, 'index.html');
    }
    res.writeHead(200, { 'content-type': TYPES_MIME[extname(fichier)] ?? 'application/octet-stream' });
    createReadStream(fichier).pipe(res);
  });
  await new Promise<void>((ok) => serveur.listen(port, '127.0.0.1', ok));
  return { base: `http://127.0.0.1:${port}`, fermer: () => new Promise<void>((ok) => serveur.close(() => ok())) };
}

describe.skipIf(SANS_NAVIGATEUR)('R400-Z9-2 : page réservée et bfcache après déconnexion', { timeout: 180_000 }, () => {
  let smtp: Awaited<ReturnType<typeof fauxSmtp>>;
  let enfant: ReturnType<typeof spawn>;
  let apiPort: number;
  let navigateur: any;
  let frontalWeb: Awaited<ReturnType<typeof servirFrontal>>;
  let frontalStatique: Awaited<ReturnType<typeof servirFrontal>>;
  let siteExterne: { base: string; fermer: () => Promise<void> };

  beforeAll(async () => {
    const dossier = preparerServeur(PROGRAMME_WEB, 'z9-2-serveur');
    smtp = await fauxSmtp();
    apiPort = (await portsLibres(1))[0]!;
    const lance = await demarrerNpmStart(dossier, envEmails(smtp), apiPort);
    enfant = lance.enfant;

    const admin = await connecter(lance.base, ADMIN);
    const alice = await inviter(lance.base, smtp, admin.entetes, 'alice@essai.test', 'user');
    const csrf = /astratra_csrf=([^;]+)/.exec((await requete(lance.base, 'GET', '/auth/me')).h.get('set-cookie') ?? '')![1];
    await requete(lance.base, 'POST', '/api/secrets', { cookie: `${alice.cookie}; astratra_csrf=${csrf}`, 'x-csrf-token': csrf }, { message: 'Secret médical confidentiel Alice' });

    const distWeb = construireWeb('z9-2-web', projetWeb(PROGRAMME_WEB));
    const distStatique = ecrireStatique('z9-2-statique', siteStatique(PROGRAMME_STATIQUE));
    frontalWeb = await servirFrontal(distWeb, apiPort);
    frontalStatique = await servirFrontal(distStatique, apiPort);

    const extPort = (await portsLibres(1))[0]!;
    const extServ = createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><title>Site externe</title><p>Ailleurs</p>');
    });
    await new Promise<void>((ok) => extServ.listen(extPort, '127.0.0.1', ok));
    siteExterne = { base: `http://localhost:${extPort}`, fermer: () => new Promise<void>((ok) => extServ.close(() => ok())) };

    navigateur = await chromium();
  }, 180_000);

  afterAll(async () => {
    await navigateur?.close();
    await frontalWeb?.fermer();
    await frontalStatique?.fermer();
    await siteExterne?.fermer();
    await arreterGroupe(enfant);
    await smtp?.fermer();
    await toutArreter();
  });

  it('web : cliquer sur « se deconnecter » depuis une page réservée quitte la page et retire ses données de l’écran', async () => {
    const contexte = await navigateur.newContext();
    const page = await contexte.newPage();
    await page.goto(`${frontalWeb.base}/`);
    await page.getByLabel('Email').fill('alice@essai.test');
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Connexion' }).click();
    await pause(400);
    await page.getByRole('link', { name: 'Tableau' }).click();
    await page.waitForSelector('text=Secret médical confidentiel Alice', { timeout: 10_000 });

    await page.getByRole('button', { name: 'Sortir' }).click();
    await pause(800);

    expect(new URL(page.url()).pathname).not.toBe('/tableau');
    expect(await page.locator('main').innerText()).not.toContain('Secret médical confidentiel Alice');
    await contexte.close();
  });

  it('web : après déconnexion ou révocation hors page, le bouton Précédent (bfcache) ne réaffiche pas la page réservée d’Alice', async () => {
    const contexte = await navigateur.newContext();
    const page = await contexte.newPage();
    await page.goto(`${frontalWeb.base}/`);
    await page.getByLabel('Email').fill('alice@essai.test');
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Connexion' }).click();
    await pause(400);
    await page.getByRole('link', { name: 'Tableau' }).click();
    await page.waitForSelector('text=Secret médical confidentiel Alice', { timeout: 10_000 });

    // Alice quitte vers un site externe, puis la session est fermée hors de cet onglet.
    await page.goto(`${siteExterne.base}/`);
    const cookies = await contexte.cookies(frontalWeb.base);
    const cookieHeader = cookies.map((c: any) => `${c.name}=${c.value}`).join('; ');
    const csrf = decodeURIComponent(cookies.find((c: any) => c.name === 'astratra_csrf')?.value ?? '');
    await fetch(`${frontalWeb.base}/auth/logout`, { method: 'POST', headers: { cookie: cookieHeader, 'x-csrf-token': csrf } });
    await contexte.clearCookies();

    // Une autre personne revient en arrière (bouton Précédent) : /tableau ne doit ni afficher les secrets ni rester ouvert.
    await page.goBack();
    await pause(800);
    expect(new URL(page.url()).pathname).not.toBe('/tableau');
    const contenu = await page.locator('main').innerText().catch(() => '');
    expect(contenu).not.toContain('Secret médical confidentiel Alice');
    expect(contenu).not.toContain('Tableau privé');
    await contexte.close();
  });

  it('web : restauration bfcache (pageshow persisted) après révocation éjecte immédiatement de /tableau', async () => {
    const contexte = await navigateur.newContext();
    const page = await contexte.newPage();
    await page.goto(`${frontalWeb.base}/`);
    await page.getByLabel('Email').fill('alice@essai.test');
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Connexion' }).click();
    await pause(400);
    await page.getByRole('link', { name: 'Tableau' }).click();
    await page.waitForSelector('text=Secret médical confidentiel Alice', { timeout: 10_000 });

    const cookies = await contexte.cookies(frontalWeb.base);
    const cookieHeader = cookies.map((c: any) => `${c.name}=${c.value}`).join('; ');
    const csrf = decodeURIComponent(cookies.find((c: any) => c.name === 'astratra_csrf')?.value ?? '');
    await fetch(`${frontalWeb.base}/auth/logout`, { method: 'POST', headers: { cookie: cookieHeader, 'x-csrf-token': csrf } });
    await contexte.clearCookies();

    // Simule exactement la restauration bfcache d'un onglet gelé.
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await pause(800);
    expect(new URL(page.url()).pathname).not.toBe('/tableau');
    expect(await page.locator('main').innerText()).not.toContain('Secret médical confidentiel Alice');
    await contexte.close();
  });

  it('web (négatif) : tant qu’Alice reste connectée, Précédent réouvre /tableau avec ses données et une page publique reste accessible', async () => {
    const contexte = await navigateur.newContext();
    const page = await contexte.newPage();
    await page.goto(`${frontalWeb.base}/`);
    await page.getByLabel('Email').fill('alice@essai.test');
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Connexion' }).click();
    await pause(400);
    await page.getByRole('link', { name: 'Tableau' }).click();
    await page.waitForSelector('text=Secret médical confidentiel Alice', { timeout: 10_000 });

    await page.goto(`${siteExterne.base}/`);
    await page.goBack();
    await page.waitForSelector('text=Secret médical confidentiel Alice', { timeout: 10_000 });
    expect(new URL(page.url()).pathname).toBe('/tableau');

    await page.getByRole('button', { name: 'Sortir' }).click();
    await pause(500);
    expect(new URL(page.url()).pathname).toBe('/');
    expect(await page.locator('main').innerText()).toContain('Accueil');
    await contexte.close();
  });

  it('statique : après déconnexion ou révocation hors page, le bouton Précédent (bfcache) relit la session et masque l’espace privé', async () => {
    const contexte = await navigateur.newContext();
    const page = await contexte.newPage();
    await page.goto(`${frontalStatique.base}/`);
    await page.getByLabel('Email').fill('alice@essai.test');
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Connexion' }).click();
    await page.waitForSelector('text=Secret médical confidentiel Alice', { timeout: 10_000 });

    await page.goto(`${siteExterne.base}/`);
    const cookies = await contexte.cookies(frontalStatique.base);
    const cookieHeader = cookies.map((c: any) => `${c.name}=${c.value}`).join('; ');
    const csrf = decodeURIComponent(cookies.find((c: any) => c.name === 'astratra_csrf')?.value ?? '');
    await fetch(`${frontalStatique.base}/auth/logout`, { method: 'POST', headers: { cookie: cookieHeader, 'x-csrf-token': csrf } });
    await contexte.clearCookies();

    await page.goBack();
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await pause(800);
    const contenu = await page.locator('body').innerText().catch(() => '');
    expect(contenu).not.toContain('Espace privé actif');
    await contexte.close();
  });
});
