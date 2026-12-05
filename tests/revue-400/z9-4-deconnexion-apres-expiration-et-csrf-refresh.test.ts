// R400-Z9-4 — Session en production (directe et via le relais « entree ») :
//   1) POST /auth/logout échoue en 401 si le cookie court « astratra_session » (15 min) a expiré alors que
//      « humalis_renouvellement » (3 j) vit encore : ni la famille de renouvellement n'est révoquée côté serveur, ni le
//      cookie « humalis_renouvellement » n'est effacé dans le navigateur (critique sur --cible statique).
//   2) POST /auth/refresh par cookie « humalis_renouvellement » n'exige aucun jeton « x-csrf-token » (faille CSRF
//      d'origine même-site / formulaire qui fait tourner et brûler le jeton de la victime).
//   3) Vérifications complémentaires : attributs des cookies, fixation/rotation, et CSRF cross-origin (<form>, fetch, SSE, WS).
//
// Rejouer :
//   NODE_PATH=<node_modules avec playwright> PLAYWRIGHT_BROWSERS_PATH=<cache playwright> TMPDIR=<tmp> HUMALIS_CACHE=<cache> npx vitest run tests/revue-400/z9-4-deconnexion-apres-expiration-et-csrf-refresh.test.ts
import { createReadStream, existsSync, mkdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { fichiersEntree } from '../../src/cibles/serveur/entree.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { attendrePret, portsLibres } from '../aide-ports.js';
import { ADMIN, arreterGroupe, connecter, envEmails, fauxSmtp, inviter, lancerGroupe, lancerServices, MOT_DE_PASSE, pause, requete, toutArreter } from './aide.mjs';
import { preparerServeur } from './aide-essais.js';
import { SANS_NAVIGATEUR, chromium, construireWeb, ecrireStatique, programme, projetWeb, siteStatique } from './aide-z7.js';

const PROGRAMME = programme(
  'serveur "sessions" :',
  '>invitations vers "accueil"',
  '>emails',
  '>donnee secret par compte :',
  '>>message : texte',
  '>route "secrets" :',
  '>>connecte peut lire et creer secret',
  '>>connecte peut modifier secret',
  '>websocket "direct" pour connecte :',
  '>>quand un client arrive :',
  '>>>envoyer "bienvenue" au client',
  '',
  'page "accueil" :',
  '>variable secrets = []',
  '>quand la page se charge :',
  '>>envoyer requete vers "/api/secrets" dans secrets en direct',
  '>variable etat = "invite"',
  '>titre "Accueil"',
  '>si utilisateur est connecte :',
  '>>texte "Session active"',
  '>>bouton "Sortir"',
  '>>quand l\'utilisateur clique sur "Sortir" :',
  '>>>se deconnecter',
  '>sinon :',
  '>>champ texte "Email"',
  '>>champ texte "Mot de passe"',
  '>>bouton "Connexion"',
  '>>quand l\'utilisateur clique sur "Connexion" :',
  '>>>se connecter avec champ "Email" et champ "Mot de passe"',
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
  await attendrePret(enfant, 'npm start z9-4');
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
    if (chemin.startsWith('/api/') || chemin.startsWith('/auth/') || chemin.startsWith('/ws/')) {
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
  serveur.on('upgrade', (req, socket, head) => {
    const p = httpRequest({ hostname: '127.0.0.1', port: apiPort, path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${port}` } });
    p.on('response', (r) => {
      socket.write(`HTTP/1.1 ${r.statusCode} ${r.statusMessage}\r\n` + Object.entries(r.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n');
      socket.destroy();
    });
    p.on('upgrade', (r, upstream, uHead) => {
      socket.write(`HTTP/1.1 ${r.statusCode} ${r.statusMessage}\r\n` + Object.entries(r.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n');
      if (uHead.length) socket.write(uHead);
      upstream.pipe(socket);
      socket.pipe(upstream);
    });
    p.on('error', () => socket.destroy());
    if (head.length) p.write(head);
    p.end();
  });
  return {
    base: `http://127.0.0.1:${port}`,
    fermer: () => {
      serveur.closeAllConnections();
      return new Promise<void>((ok) => serveur.close(() => ok()));
    },
  };
}

describe('R400-Z9-4 : déconnexion après expiration d’accès et CSRF sur /auth/refresh', { timeout: 180_000 }, () => {
  let smtp: Awaited<ReturnType<typeof fauxSmtp>>;
  let enfant: ReturnType<typeof spawn>;
  let apiBase: string;
  let apiPort: number;
  let frontalStatique: Awaited<ReturnType<typeof servirFrontal>>;
  let frontalWeb: Awaited<ReturnType<typeof servirFrontal>>;
  let navigateur: any;

  beforeAll(async () => {
    const dossier = preparerServeur(PROGRAMME, 'z9-4-session');
    smtp = await fauxSmtp();
    apiPort = (await portsLibres(1))[0]!;
    const lance = await demarrerNpmStart(dossier, envEmails(smtp), apiPort);
    apiBase = lance.base;
    enfant = lance.enfant;

    const admin = await connecter(apiBase, ADMIN);
    await inviter(apiBase, smtp, admin.entetes, 'alice@essai.test', 'user');

    const distStatique = ecrireStatique('z9-4-statique', siteStatique(PROGRAMME));
    const distWeb = construireWeb('z9-4-web', projetWeb(PROGRAMME));
    frontalStatique = await servirFrontal(distStatique, apiPort);
    frontalWeb = await servirFrontal(distWeb, apiPort);
    if (!SANS_NAVIGATEUR) navigateur = await chromium();
  }, 180_000);

  afterAll(async () => {
    await navigateur?.close();
    await frontalStatique?.fermer();
    await frontalWeb?.fermer();
    await arreterGroupe(enfant);
    await smtp?.fermer();
    await toutArreter();
  });

  it('POST /auth/refresh par cookie exige le jeton CSRF « x-csrf-token »', async () => {
    const login = await fetch(apiBase + '/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'alice@essai.test', password: MOT_DE_PASSE }),
    });
    expect(login.status).toBe(200);
    const cookies = login.headers.getSetCookie();
    const renouvellement = cookies.find((c) => c.startsWith('humalis_renouvellement='))!.split(';')[0];

    // Un attaquant (par ex. formulaire ou sous-domaine même-site) déclenche POST /auth/refresh sans x-csrf-token : doit être refusé (403).
    const csrfVide = await fetch(apiBase + '/auth/refresh', {
      method: 'POST',
      headers: { cookie: renouvellement },
    });
    expect(csrfVide.status).toBe(403);

    // Un faux jeton CSRF est lui aussi refusé sans toucher au jeton légitime.
    const csrfFaux = await fetch(apiBase + '/auth/refresh', {
      method: 'POST',
      headers: { cookie: `${renouvellement}; astratra_csrf=bon-jeton`, 'x-csrf-token': 'faux-jeton' },
    });
    expect(csrfFaux.status).toBe(403);

    // Le jeton légitime de la victime ne doit pas avoir été consommé par la tentative CSRF.
    const amorce = await fetch(apiBase + '/auth/me');
    const csrfVal = /astratra_csrf=([^;]+)/.exec(amorce.headers.getSetCookie().join(';'))![1];
    const legitime = await fetch(apiBase + '/auth/refresh', {
      method: 'POST',
      headers: { cookie: `${renouvellement}; astratra_csrf=${csrfVal}`, 'x-csrf-token': csrfVal },
    });
    expect(legitime.status).toBe(200);
    const nouveauRenouvellement = legitime.headers.getSetCookie().find((c) => c.startsWith('humalis_renouvellement='))!.split(';')[0];
    expect(nouveauRenouvellement).not.toBe(renouvellement);

    // Négatif : client mobile Bearer (sans cookie) continue de rafraîchir dans le corps sans CSRF.
    const mobile = await fetch(apiBase + '/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-humalis-mobile': '1' },
      body: JSON.stringify({ email: 'alice@essai.test', password: MOT_DE_PASSE }),
    });
    const corpsMobile = await mobile.json() as { data?: { refreshToken?: string } };
    expect(typeof corpsMobile.data?.refreshToken).toBe('string');
    const refMobile = await fetch(apiBase + '/auth/refresh', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-humalis-mobile': '1' },
      body: JSON.stringify({ refreshToken: corpsMobile.data!.refreshToken }),
    });
    expect(refMobile.status).toBe(200);
  });

  it('POST /auth/logout direct après expiration de astratra_session exige CSRF et ferme la famille humalis_renouvellement', async () => {
    const login = await fetch(apiBase + '/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'alice@essai.test', password: MOT_DE_PASSE }),
    });
    const renouvellement = login.headers.getSetCookie().find((c) => c.startsWith('humalis_renouvellement='))!.split(';')[0];

    // Sans x-csrf-token, une déconnexion CSRF sur /auth/logout est bloquée (403) et laisse la session active.
    const csrfVide = await fetch(apiBase + '/auth/logout', {
      method: 'POST',
      headers: { cookie: renouvellement },
    });
    expect(csrfVide.status).toBe(403);

    // Avec x-csrf-token valide mais sans astratra_session (expiré), POST /auth/logout répond 200,
    // révoque la famille en base et efface les deux cookies + cache HTTP.
    const amorce = await fetch(apiBase + '/auth/me');
    const csrfVal = /astratra_csrf=([^;]+)/.exec(amorce.headers.getSetCookie().join(';'))![1];
    const sortie = await fetch(apiBase + '/auth/logout', {
      method: 'POST',
      headers: { cookie: `${renouvellement}; astratra_csrf=${csrfVal}`, 'x-csrf-token': csrfVal },
    });
    expect(sortie.status).toBe(200);
    expect(sortie.headers.get('clear-site-data')).toContain('"cache"');
    const setCookies = sortie.headers.getSetCookie().join('\n');
    expect(setCookies).toContain('humalis_renouvellement=;');
    expect(setCookies).toContain('astratra_session=;');

    const rejeu = await fetch(apiBase + '/auth/refresh', {
      method: 'POST',
      headers: { cookie: `${renouvellement}; astratra_csrf=${csrfVal}`, 'x-csrf-token': csrfVal },
    });
    expect(rejeu.status).toBe(401);
  });

  it.skipIf(SANS_NAVIGATEUR)('statique + web : déconnexion après expiration du cookie court astratra_session révoque vraiment la session sur le serveur', async () => {
    const contexte = await navigateur.newContext();
    const page = await contexte.newPage();
    await page.goto(`${frontalStatique.base}/`);
    await page.getByLabel('Email').fill('alice@essai.test');
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Connexion' }).click();
    await page.waitForSelector('text=Session active', { timeout: 10_000 });

    // Après 15 minutes d'inactivité, le cookie astratra_session (Max-Age=900) expire alors que humalis_renouvellement (3 j) reste.
    const cookiesAvant = await contexte.cookies();
    const reste = cookiesAvant.filter((c: { name: string }) => c.name !== 'astratra_session');
    expect(reste.some((c: { name: string }) => c.name === 'humalis_renouvellement')).toBe(true);
    await contexte.clearCookies();
    await contexte.addCookies(reste);

    // Alice clique sur « Sortir » sur le site statique : l'écran lui dit qu'elle est déconnectée.
    await page.getByRole('button', { name: 'Sortir' }).click();
    await page.waitForSelector('text=Connexion', { timeout: 10_000 });

    // Un second utilisateur ouvre l'application web sur la même origine : la session d'Alice ne doit PAS renaître.
    await page.goto(`${frontalWeb.base}/`);
    await pause(800);
    expect(await page.locator('body').innerText()).not.toContain('Session active');
    await contexte.close();
  });

  it.skipIf(SANS_NAVIGATEUR)('attributs des cookies, fixation et CSRF d’une autre origine (form, fetch, SSE, WS)', async () => {
    const login = await fetch(apiBase + '/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'alice@essai.test', password: MOT_DE_PASSE }),
    });
    const setCookies = login.headers.getSetCookie();
    const sess = setCookies.find((c) => c.startsWith('astratra_session='))!;
    const renew = setCookies.find((c) => c.startsWith('humalis_renouvellement='))!;
    expect(sess).toContain('HttpOnly');
    expect(sess).toContain('Secure');
    expect(sess).toContain('SameSite=Lax');
    expect(sess).toContain('Path=/');
    expect(renew).toContain('HttpOnly');
    expect(renew).toContain('Secure');
    expect(renew).toContain('SameSite=Lax');
    expect(renew).toContain('Path=/auth');

    // Fixation : se connecter en fournissant un faux cookie astratra_session pose une nouvelle session valide, et ne reprend pas la valeur fournie.
    const fixe = await fetch(apiBase + '/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: 'astratra_session=fixation-attaquant' },
      body: JSON.stringify({ email: 'alice@essai.test', password: MOT_DE_PASSE }),
    });
    const nouvelleSess = fixe.headers.getSetCookie().find((c) => c.startsWith('astratra_session='))!;
    expect(nouvelleSess).not.toContain('fixation-attaquant');

    // Origine distincte (localhost vs 127.0.0.1 -> cross-site) : form, fetch, SSE et WebSocket échouent.
    const malPort = (await portsLibres(1))[0]!;
    const cibleHost = new URL(frontalWeb.base).host;
    const malServ = createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html>
      <form id="f" method="POST" action="http://${cibleHost}/api/secrets"><input name="message" value="csrf"></form>
      <script>
      window.resultats = {};
      fetch('http://${cibleHost}/api/secrets', { method: 'POST', credentials: 'include', headers: {'content-type':'application/json'}, body: '{"message":"csrf"}' })
        .then(r => { window.resultats.fetch = r.status; }, () => { window.resultats.fetch = 'bloque'; });
      try {
        const es = new EventSource('http://${cibleHost}/api/secrets/direct', { withCredentials: true });
        es.onerror = () => { window.resultats.sse = 'bloque'; es.close(); };
        es.onmessage = () => { window.resultats.sse = 'lu'; es.close(); };
      } catch { window.resultats.sse = 'bloque'; }
      try {
        const ws = new WebSocket('ws://${cibleHost}/ws/direct');
        ws.onmessage = () => { window.resultats.ws = 'ouvert'; };
        ws.onerror = () => { window.resultats.ws = 'bloque'; };
        ws.onclose = () => { window.resultats.ws = window.resultats.ws || 'bloque'; };
      } catch { window.resultats.ws = 'bloque'; }
      </script>`);
    });
    await new Promise<void>((ok) => malServ.listen(malPort, 'localhost', ok));

    const contexte = await navigateur.newContext();
    const page = await contexte.newPage();
    await page.goto(`${frontalWeb.base}/`);
    await page.getByLabel('Email').fill('alice@essai.test');
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Connexion' }).click();
    await page.waitForSelector('text=Session active', { timeout: 10_000 });

    const pageMal = await contexte.newPage();
    await pageMal.goto(`http://localhost:${malPort}/`);
    await pause(800);
    const res = await pageMal.evaluate(() => (window as unknown as { resultats: Record<string, unknown> }).resultats);
    expect(res.fetch).toBe('bloque');
    expect(res.sse).toBe('bloque');
    expect(res.ws).toBe('bloque');

    // Négatif : WebSocket légitime sur la même origine réussit et reçoit « bienvenue ».
    const wsMemeOrigine = await page.evaluate(async () => {
      return await new Promise<string>((ok) => {
        const ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws/direct');
        ws.onmessage = (e) => { ws.close(); ok(String(e.data)); };
        ws.onerror = () => ok('erreur');
        setTimeout(() => ok('delai'), 3000);
      });
    });
    expect(wsMemeOrigine).toBe('bienvenue');

    // Envoi de formulaire cross-origin
    await pageMal.evaluate(() => (document.getElementById('f') as HTMLFormElement).submit());
    await pause(500);
    const secrets = await requete(apiBase, 'GET', '/api/secrets', {
      cookie: sess.split(';')[0],
    });
    expect(JSON.stringify(secrets.j)).not.toContain('csrf');

    await contexte.close();
    malServ.closeAllConnections?.();
    malServ.close();
  });

  it('à travers le relais « entree » : cookies, rotation CSRF et fermeture de session expirée tiennent de bout en bout', async () => {
    const SRC_SERVICES = programme(
      'serveur "comptes" :',
      '>invitations vers "accueil"',
      '>emails',
      '>donnee annonce :',
      '>>texte : texte',
      '>route "annonces" :',
      '>>tout le monde peut lire annonce',
      '>>connecte peut creer annonce',
      '',
      'serveur "notes" :',
      '>comptes du serveur "comptes"',
      '>donnee note par compte :',
      '>>message : texte',
      '>route "notes" :',
      '>>connecte peut lire et creer note',
      '>>connecte peut modifier note',
      '',
      'page "accueil" :',
      '>titre "Ok"',
    );
    const { application, diagnostics } = compiler(SRC_SERVICES);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const racine = dossierDEssai('humalis-revue-400-z9-4-services');
    const serveurs = application!.serveurs;
    for (const s of serveurs) {
      for (const sous of ['src', 'dist', 'tests', 'scripts']) rmSync(join(racine, s.nom, sous), { recursive: true, force: true });
      for (const [chemin, contenu] of genererProjetServeur(s, { nom: s.nom, source: 'services.humalis' })) {
        mkdirSync(dirname(join(racine, s.nom, chemin)), { recursive: true });
        writeFileSync(join(racine, s.nom, chemin), contenu);
      }
    }
    for (const [chemin, contenu] of fichiersEntree(serveurs)) {
      mkdirSync(dirname(join(racine, 'entree', chemin)), { recursive: true });
      writeFileSync(join(racine, 'entree', chemin), contenu);
    }
    const premier = serveurs[0]!.nom;
    installerSiBesoin(join(racine, premier));
    for (const s of serveurs.slice(1)) {
      if (!existsSync(join(racine, s.nom, 'node_modules'))) symlinkSync(join(racine, premier, 'node_modules'), join(racine, s.nom, 'node_modules'));
    }
    for (const s of serveurs) execFileSync('npx', ['tsc'], { cwd: join(racine, s.nom), stdio: 'pipe' });

    const { entree } = await lancerServices(racine, serveurs.map((s) => s.nom), {
      comptes: { ...envEmails(smtp), HUMALIS_ADRESSE_SITE: 'https://entree.essai.test' },
      notes: { HUMALIS_ADRESSE_SITE: 'https://entree.essai.test' },
    });
    const login = await fetch(entree.base + '/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: ADMIN, password: MOT_DE_PASSE }),
    });
    expect(login.status).toBe(200);
    const setCookies = login.headers.getSetCookie();
    const sess = setCookies.find((c) => c.startsWith('astratra_session='))!;
    const renew = setCookies.find((c) => c.startsWith('humalis_renouvellement='))!;
    expect(sess).toContain('HttpOnly');
    expect(sess).toContain('Secure');
    expect(sess).toContain('SameSite=Lax');
    expect(renew).toContain('HttpOnly');
    expect(renew).toContain('Path=/auth');

    const renewCookie = renew.split(';')[0];
    // Sans CSRF derrière entree -> 403.
    const sansCsrf = await fetch(entree.base + '/auth/refresh', { method: 'POST', headers: { cookie: renewCookie } });
    expect(sansCsrf.status).toBe(403);

    // Avec CSRF -> rotation OK, puis logout sans astratra_session révoque bien via entree.
    const amorce = await fetch(entree.base + '/auth/me');
    const csrfVal = /astratra_csrf=([^;]+)/.exec(amorce.headers.getSetCookie().join(';'))![1];
    const okRef = await fetch(entree.base + '/auth/refresh', { method: 'POST', headers: { cookie: `${renewCookie}; astratra_csrf=${csrfVal}`, 'x-csrf-token': csrfVal } });
    expect(okRef.status).toBe(200);
    const renew2 = okRef.headers.getSetCookie().find((c) => c.startsWith('humalis_renouvellement='))!.split(';')[0];

    const out = await fetch(entree.base + '/auth/logout', { method: 'POST', headers: { cookie: `${renew2}; astratra_csrf=${csrfVal}`, 'x-csrf-token': csrfVal } });
    expect(out.status).toBe(200);
    const rejeu = await fetch(entree.base + '/auth/refresh', { method: 'POST', headers: { cookie: `${renew2}; astratra_csrf=${csrfVal}`, 'x-csrf-token': csrfVal } });
    expect(rejeu.status).toBe(401);
  }, 120_000);
});
