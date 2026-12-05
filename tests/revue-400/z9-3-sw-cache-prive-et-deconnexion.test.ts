// R400-Z9-3 — Service worker « hors ligne » (« public/hors-ligne.js ») : il met en cache des routes authentifiées ou
// marquées « private » / « no-store » (/openapi.json, /documentation pour admin, /users, /settings, /paiements…) et ne
// les purge pas à la déconnexion.
//
// Rejouer :
//   NODE_PATH=<node_modules avec playwright> PLAYWRIGHT_BROWSERS_PATH=<cache playwright> TMPDIR=<tmp> HUMALIS_CACHE=<cache> npx vitest run tests/revue-400/z9-3-sw-cache-prive-et-deconnexion.test.ts
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { spawn } from 'node:child_process';
import { extname, join, normalize, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { attendrePret, portsLibres } from '../aide-ports.js';
import { ADMIN, arreterGroupe, envEmails, fauxSmtp, lancerGroupe, MOT_DE_PASSE, pause, toutArreter } from './aide.mjs';
import { preparerServeur } from './aide-essais.js';
import { SANS_NAVIGATEUR, chromium, construireWeb, programme, projetWeb } from './aide-z7.js';

const PROGRAMME = programme(
  'site :',
  '>nom "Coffre"',
  '>hors ligne',
  '',
  'serveur "coffre" :',
  '>documentation de l\'api pour admin',
  '>donnee secret :',
  '>>code_interne : texte',
  '>route "secrets" :',
  '>>seul admin peut lire et creer secret',
  '',
  'page "accueil" :',
  '>titre "Coffre"',
  '>champ texte "Email"',
  '>champ texte "Mot de passe"',
  '>bouton "Connexion"',
  '>quand l\'utilisateur clique sur "Connexion" :',
  '>>se connecter avec champ "Email" et champ "Mot de passe"',
  '>bouton "Sortir"',
  '>quand l\'utilisateur clique sur "Sortir" :',
  '>>se deconnecter',
  '',
  'page "aide" :',
  '>titre "Aide publique"',
  '>texte "Document public hors ligne."',
);

const TYPES_MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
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
      JWT_SECRET: 's'.repeat(48),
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
  await attendrePret(enfant, 'npm start z9-3');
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
    if (chemin === '/rapport-prive') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'private, max-age=60' });
      res.end(JSON.stringify({ secret: 'privé' }));
      return;
    }
    if (chemin === '/rapport-no-store') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ secret: 'nostore' }));
      return;
    }
    if (chemin === '/rapport-auth') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ secret: 'auth' }));
      return;
    }
    if (
      chemin.startsWith('/api/') ||
      chemin.startsWith('/auth/') ||
      chemin === '/users' ||
      chemin === '/documentation' ||
      chemin === '/openapi.json'
    ) {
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

describe.skipIf(SANS_NAVIGATEUR)('R400-Z9-3 : service worker hors-ligne ne garde ni routes authentifiées ni no-store/private', { timeout: 180_000 }, () => {
  let smtp: Awaited<ReturnType<typeof fauxSmtp>>;
  let enfant: ReturnType<typeof spawn>;
  let frontal: Awaited<ReturnType<typeof servirFrontal>>;
  let navigateur: any;

  beforeAll(async () => {
    const dossier = preparerServeur(PROGRAMME, 'z9-3-sw');
    smtp = await fauxSmtp();
    const apiPort = (await portsLibres(1))[0]!;
    const lance = await demarrerNpmStart(dossier, envEmails(smtp), apiPort);
    enfant = lance.enfant;
    const distWeb = construireWeb('z9-3-web', projetWeb(PROGRAMME));
    frontal = await servirFrontal(distWeb, apiPort);
    navigateur = await chromium();
  }, 180_000);

  afterAll(async () => {
    await navigateur?.close();
    await frontal?.fermer();
    await arreterGroupe(enfant);
    await smtp?.fermer();
    await toutArreter();
  });

  it('les routes « documentation de l’api pour admin » et « /users » ne sont pas gardées par le service worker après déconnexion', async () => {
    const contexte = await navigateur.newContext();
    const page = await contexte.newPage();
    await page.goto(`${frontal.base}/`);
    // Attendre que le service worker soit actif et contrôle la page.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await page.evaluate(() => navigator.serviceWorker.ready);

    // L'admin se connecte puis consulte /openapi.json, /documentation et /users.
    await page.getByLabel('Email').fill(ADMIN);
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Connexion' }).click();
    await pause(500);

    const lecturesAdmin = await page.evaluate(async () => {
      const api = await fetch('/openapi.json');
      const doc = await fetch('/documentation');
      const users = await fetch('/users');
      const prive = await fetch('/rapport-prive');
      const nostore = await fetch('/rapport-no-store');
      const auth = await fetch('/rapport-auth', { headers: { Authorization: 'Bearer secret-jeton' } });
      return {
        api: api.status,
        ccApi: api.headers.get('cache-control') ?? '',
        doc: doc.status,
        ccDoc: doc.headers.get('cache-control') ?? '',
        users: users.status,
        prive: prive.status,
        nostore: nostore.status,
        auth: auth.status,
      };
    });
    expect(lecturesAdmin).toMatchObject({ api: 200, doc: 200, users: 200, prive: 200, nostore: 200, auth: 200 });
    expect(lecturesAdmin.ccApi).toContain('no-store');
    expect(lecturesAdmin.ccApi).toContain('private');
    expect(lecturesAdmin.ccDoc).toContain('no-store');
    expect(lecturesAdmin.ccDoc).toContain('private');
    await pause(300);

    // Déconnexion.
    await page.getByRole('button', { name: 'Sortir' }).click();
    await pause(500);

    // Vérifier le cache du service worker : aucune route réservée (/openapi.json, /documentation, /users, /rapport-*) ne doit y être.
    const clesCache = await page.evaluate(async () => {
      const noms = await caches.keys();
      const trouvees: string[] = [];
      for (const n of noms) {
        const c = await caches.open(n);
        for (const req of await c.keys()) trouvees.push(new URL(req.url).pathname);
      }
      return trouvees;
    });
    expect(clesCache).not.toContain('/openapi.json');
    expect(clesCache).not.toContain('/documentation');
    expect(clesCache).not.toContain('/users');
    expect(clesCache).not.toContain('/rapport-prive');
    expect(clesCache).not.toContain('/rapport-no-store');
    expect(clesCache).not.toContain('/rapport-auth');

    // Hors réseau après déconnexion, l'attaquant sur le poste ne doit rien lire de la documentation admin,
    // mais les pages publiques (« aide ») et le manifeste continuent de répondre hors ligne.
    await contexte.setOffline(true);
    const apresSortie = await page.evaluate(async () => {
      const lire = async (u: string) => {
        try {
          const r = await fetch(u);
          return { ok: r.ok, statut: r.status, texte: await r.text() };
        } catch {
          return { ok: false, statut: 0, texte: '' };
        }
      };
      return {
        api: await lire('/openapi.json'),
        aide: await lire('/aide/'),
        manifeste: await lire('/manifest.webmanifest'),
      };
    });
    expect(apresSortie.api.ok).toBe(false);
    expect(apresSortie.api.texte).not.toContain('code_interne');
    expect(apresSortie.aide.ok).toBe(true);
    expect(apresSortie.aide.texte).toContain('Aide publique');
    expect(apresSortie.manifeste.ok).toBe(true);
    await contexte.close();
  });
});
