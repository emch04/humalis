// R400-Z9-1 — Caches client (« humalis:lectures » dans sessionStorage et « cacheDesSources » en mémoire) non vidés à
// la déconnexion ou au changement de compte sur poste partagé.
//
// Rejouer :
//   NODE_PATH=<node_modules avec playwright> PLAYWRIGHT_BROWSERS_PATH=<cache playwright> TMPDIR=<tmp> HUMALIS_CACHE=<cache> npx vitest run tests/revue-400/z9-1-deconnexion-caches-navigateur.test.ts
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { spawn } from 'node:child_process';
import { extname, join, normalize, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { attendrePret, portsLibres } from '../aide-ports.js';
import { ADMIN, arreterGroupe, connecter, envEmails, fauxSmtp, inviter, lancerGroupe, MOT_DE_PASSE, pause, requete, toutArreter } from './aide.mjs';
import { preparerServeur } from './aide-essais.js';
import { SANS_NAVIGATEUR, chromium, construireWeb, programme, projetWeb } from './aide-z7.js';

const SERVEUR_SOURCE = programme(
  'serveur "coffre" :',
  '>invitations vers "accueil"',
  '>emails',
  '>donnee note par compte :',
  '>>titre : texte',
  '>route "notes" :',
  '>>connecte peut lire et creer note',
  '>>connecte peut modifier note',
  '',
  'page "accueil" :',
  '>titre "Accueil"',
  '>texte "ok"',
);

const frontendAvecSource = (base: string) =>
  programme(
    'source "coffre" :',
    `>adresse "${base}"`,
    '>enveloppe ""',
    '>session astratra',
    '>cache 60 secondes',
    '>donnee note :',
    '>>titre : texte',
    '>route "api/notes" :',
    '>>lire une liste de note',
    '',
    'page "accueil" :',
    '>variable notes = []',
    '>titre "Accueil"',
    '>si utilisateur est connecte :',
    '>>texte "Session active"',
    '>champ texte "Email"',
    '>champ texte "Mot de passe"',
    '>bouton "Connexion"',
    '>quand l\'utilisateur clique sur "Connexion" :',
    '>>se connecter avec champ "Email" et champ "Mot de passe"',
    '>bouton "Lire notes"',
    '>quand l\'utilisateur clique sur "Lire notes" :',
    '>>envoyer requete vers "api/notes" de la source "coffre" dans notes',
    '>bouton "Sortir"',
    '>quand l\'utilisateur clique sur "Sortir" :',
    '>>se deconnecter',
    '>pour chaque n dans notes :',
    '>>texte "{n.titre}"',
  );

const FRONTEND_ROUTES = programme(
  'serveur "coffre" :',
  '>invitations vers "accueil"',
  '>emails',
  '>donnee note par compte :',
  '>>titre : texte',
  '>route "notes" :',
  '>>connecte peut lire et creer note',
  '>>connecte peut modifier note',
  '',
  'page "accueil" :',
  '>variable notes = []',
  '>titre "Accueil"',
  '>champ texte "Email"',
  '>champ texte "Mot de passe"',
  '>bouton "Connexion"',
  '>quand l\'utilisateur clique sur "Connexion" :',
  '>>se connecter avec champ "Email" et champ "Mot de passe"',
  '>bouton "Sortir"',
  '>quand l\'utilisateur clique sur "Sortir" :',
  '>>se deconnecter',
  '>lien "Notes" vers "notes"',
  '',
  'page "notes" :',
  '>variable notes = []',
  '>quand la page se charge :',
  '>>envoyer requete vers "/api/notes" dans notes',
  '>titre "Notes"',
  '>pour chaque n dans notes :',
  '>>texte "{n.titre}"',
);

const TYPES_MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};

async function demarrerNpmStart(dossier: string, env: Record<string, string>, port: number) {
  const { NODE_ENV: _omit, ...reste } = process.env;
  mkdirSync(join(dossier, 'donnees'), { recursive: true });
  const enfant = lancerGroupe('npm', ['start'], {
    cwd: dossier,
    env: {
      ...reste,
      NODE_ENV: 'production',
      JWT_SECRET: 'z'.repeat(48),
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
  await attendrePret(enfant, 'npm start z9-1');
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 200; i++) {
    if (await fetch(base + '/sante').then((r) => r.ok, () => false)) break;
    await pause(100);
  }
  return { base, enfant };
}

async function servirFrontal(distDir: string, apiPort: number, cachePriveNotes = false) {
  const port = (await portsLibres(1))[0]!;
  const serveur = createServer((req, res) => {
    const chemin = (req.url ?? '/').split('?')[0];
    if (chemin.startsWith('/api/') || chemin.startsWith('/auth/')) {
      const p = httpRequest(
        { hostname: '127.0.0.1', port: apiPort, path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${port}` } },
        (r) => {
          const headers = { ...r.headers };
          // Simule une passerelle ou route autorisant le cache navigateur privé (« private, max-age=60 ») sur une lecture.
          if (cachePriveNotes && chemin === '/api/notes' && req.method === 'GET' && r.statusCode === 200) {
            headers['cache-control'] = 'private, max-age=60';
          }
          res.writeHead(r.statusCode ?? 502, headers);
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

describe.skipIf(SANS_NAVIGATEUR)('R400-Z9-1 : caches du navigateur vidés à la déconnexion (poste partagé)', { timeout: 180_000 }, () => {
  let smtp: Awaited<ReturnType<typeof fauxSmtp>>;
  let enfant: ReturnType<typeof spawn>;
  let apiPort: number;
  let navigateur: any;
  let webSource: string;
  let webRoutes: string;
  let frontalSource: Awaited<ReturnType<typeof servirFrontal>>;
  let frontalRoutes: Awaited<ReturnType<typeof servirFrontal>>;

  beforeAll(async () => {
    const dossier = preparerServeur(SERVEUR_SOURCE, 'z9-1-caches');
    smtp = await fauxSmtp();
    apiPort = (await portsLibres(1))[0]!;
    const lance = await demarrerNpmStart(dossier, envEmails(smtp), apiPort);
    enfant = lance.enfant;

    const admin = await connecter(lance.base, ADMIN);
    const alice = await inviter(lance.base, smtp, admin.entetes, 'alice@essai.test', 'user');
    const bob = await inviter(lance.base, smtp, admin.entetes, 'bob@essai.test', 'user');
    const csrf = /astratra_csrf=([^;]+)/.exec((await requete(lance.base, 'GET', '/auth/me')).h.get('set-cookie') ?? '')![1];
    await requete(lance.base, 'POST', '/api/notes', { cookie: `${alice.cookie}; astratra_csrf=${csrf}`, 'x-csrf-token': csrf }, { titre: 'Note confidentielle Alice' });
    await requete(lance.base, 'POST', '/api/notes', { cookie: `${bob.cookie}; astratra_csrf=${csrf}`, 'x-csrf-token': csrf }, { titre: 'Note publique Bob' });

    webRoutes = construireWeb('z9-1-web-routes', projetWeb(FRONTEND_ROUTES));
    frontalRoutes = await servirFrontal(webRoutes, apiPort, true);

    // Pour le test source avec cache, le frontal sert lui-même les requêtes vers son adresse.
    const [portPrevu] = await portsLibres(1);
    const s = createServer((req, res) => {
      const chemin = (req.url ?? '/').split('?')[0];
      if (chemin.startsWith('/api/') || chemin.startsWith('/auth/')) {
        const p = httpRequest(
          { hostname: '127.0.0.1', port: apiPort, path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${portPrevu}` } },
          (r) => {
            res.writeHead(r.statusCode ?? 502, r.headers);
            r.pipe(res);
          },
        );
        req.pipe(p);
        return;
      }
      const racine = resolve(webSource);
      let fichier = normalize(join(racine, chemin === '/' ? 'index.html' : chemin));
      if (!fichier.startsWith(racine + '/') || !existsSync(fichier) || !statSync(fichier).isFile()) fichier = join(racine, 'index.html');
      res.writeHead(200, { 'content-type': TYPES_MIME[extname(fichier)] ?? 'application/octet-stream' });
      createReadStream(fichier).pipe(res);
    });
    webSource = construireWeb('z9-1-web-source', projetWeb(frontendAvecSource(`http://127.0.0.1:${portPrevu}`)));
    await new Promise<void>((ok) => s.listen(portPrevu, '127.0.0.1', ok));
    frontalSource = { base: `http://127.0.0.1:${portPrevu}`, fermer: () => new Promise<void>((ok) => s.close(() => ok())) };

    navigateur = await chromium();
  }, 180_000);

  afterAll(async () => {
    await navigateur?.close();
    await frontalRoutes?.fermer();
    await frontalSource?.fermer();
    await arreterGroupe(enfant);
    await smtp?.fermer();
    await toutArreter();
  });

  it('après « se deconnecter », le cache mémoire « cacheDesSources » ne ressert pas les notes d’Alice à Bob', async () => {
    const contexte = await navigateur.newContext();
    const page = await contexte.newPage();
    await page.goto(`${frontalSource.base}/`);
    await page.getByLabel('Email').fill('alice@essai.test');
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Connexion' }).click();
    await page.waitForSelector('text=Session active', { timeout: 10_000 });
    await page.getByRole('button', { name: 'Lire notes' }).click();
    await page.waitForSelector('text=Note confidentielle Alice', { timeout: 10_000 });

    await page.getByRole('button', { name: 'Sortir' }).click();
    await page.waitForFunction(() => !document.body.innerText.includes('Session active'));

    await page.getByLabel('Email').fill('bob@essai.test');
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Connexion' }).click();
    await page.waitForSelector('text=Session active', { timeout: 10_000 });
    await page.getByRole('button', { name: 'Lire notes' }).click();
    await pause(600);

    const contenu = await page.locator('main').innerText();
    expect(contenu).toContain('Note publique Bob');
    expect(contenu).not.toContain('Note confidentielle Alice');
    await contexte.close();
  });

  it('après « se deconnecter », sessionStorage « humalis:lectures » est purgé et ne fuit pas au visiteur suivant', async () => {
    const contexte = await navigateur.newContext();
    const page = await contexte.newPage();
    await page.goto(`${frontalRoutes.base}/`);
    await page.getByLabel('Email').fill('alice@essai.test');
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Connexion' }).click();
    await pause(400);
    await page.getByRole('link', { name: 'Notes' }).click();
    await page.waitForSelector('text=Note confidentielle Alice', { timeout: 10_000 });

    const stockeAvant = await page.evaluate(() => sessionStorage.getItem('humalis:lectures') ?? '');
    expect(stockeAvant).toContain('Note confidentielle Alice');

    await page.goto(`${frontalRoutes.base}/`);
    await page.getByRole('button', { name: 'Sortir' }).click();
    await pause(400);

    const stockeApres = await page.evaluate(() => sessionStorage.getItem('humalis:lectures') ?? '');
    expect(stockeApres).not.toContain('Note confidentielle Alice');

    // Même après rechargement complet sur /notes hors connexion, rien d'Alice ne doit se réafficher.
    await page.goto(`${frontalRoutes.base}/notes`);
    await pause(500);
    expect(await page.locator('main').innerText()).not.toContain('Note confidentielle Alice');
    await contexte.close();
  });

  it('changement direct de compte sans passer par « se deconnecter » : Bob ne reçoit pas non plus le cache d’Alice', async () => {
    const contexte = await navigateur.newContext();
    const page = await contexte.newPage();
    await page.goto(`${frontalSource.base}/`);
    await page.getByLabel('Email').fill('alice@essai.test');
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Connexion' }).click();
    await page.waitForSelector('text=Session active', { timeout: 10_000 });
    await page.getByRole('button', { name: 'Lire notes' }).click();
    await page.waitForSelector('text=Note confidentielle Alice', { timeout: 10_000 });

    // Bob se connecte directement sur le même poste sans cliquer « Sortir ».
    await page.getByLabel('Email').fill('bob@essai.test');
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Connexion' }).click();
    await pause(500);
    await page.getByRole('button', { name: 'Lire notes' }).click();
    await page.waitForSelector('text=Note publique Bob', { timeout: 10_000 });
    expect(await page.locator('main').innerText()).not.toContain('Note confidentielle Alice');
    await contexte.close();
  });
});
