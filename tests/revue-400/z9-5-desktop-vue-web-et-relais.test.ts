// R400-Z9-5 — Application de bureau (--cible desktop, Electron) :
//   Vérifie en vrai dans Electron (_electron.launch) la page relais, la navigation de sous-cadres (vue web /
//   vue document), l'ouverture de liens externes (shell.openExternal) et l'isolation de relayer() et du pont IPC.
//
// Rejouer :
//   NODE_PATH=<node_modules avec playwright> TMPDIR=<tmp> HUMALIS_CACHE=<cache> npx vitest run tests/revue-400/z9-5-desktop-vue-web-et-relais.test.ts
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetDesktop } from '../../src/cibles/desktop/projet.js';
import { attendrePret, portsLibres } from '../aide-ports.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { ADMIN, arreterGroupe, connecter, envEmails, fauxSmtp, inviter, lancerGroupe, MOT_DE_PASSE, pause, requete, toutArreter } from './aide.mjs';
import { preparerServeur } from './aide-essais.js';
import { programme } from './aide-z7.js';

const require = createRequire(import.meta.url);
let electronLanceur: { launch: (o: Record<string, unknown>) => Promise<any> } | undefined;
try {
  electronLanceur = require('playwright')._electron;
} catch {
  electronLanceur = undefined;
}

/** Cherche un binaire Electron local (env HUMALIS_ELECTRON ou archive déjà présente en cache, sans téléchargement). */
function trouverElectron(): string | undefined {
  if (process.env.HUMALIS_ELECTRON && existsSync(process.env.HUMALIS_ELECTRON)) return process.env.HUMALIS_ELECTRON;
  const extrait = join(tmpdir(), 'humalis-electron-44.7.2', 'Electron.app', 'Contents', 'MacOS', 'Electron');
  if (existsSync(extrait)) return extrait;
  const extraitLinux = join(tmpdir(), 'humalis-electron-44.7.2', 'electron');
  if (existsSync(extraitLinux)) return extraitLinux;
  const cache = process.env.ELECTRON_CACHE ?? join(homedir(), 'Library', 'Caches', 'electron');
  if (!existsSync(cache)) return undefined;
  const suffixe = `electron-v44.7.2-${process.platform}-${process.arch}.zip`;
  for (const sous of readdirSync(cache)) {
    const zip = join(cache, sous, suffixe);
    if (existsSync(zip)) {
      const dest = join(tmpdir(), 'humalis-electron-44.7.2');
      mkdirSync(dest, { recursive: true });
      execFileSync('unzip', ['-qo', zip, '-d', dest]);
      if (existsSync(extrait)) return extrait;
      if (existsSync(extraitLinux)) return extraitLinux;
    }
  }
  return undefined;
}

const BINAIRE_ELECTRON = trouverElectron();
const SANS_ELECTRON = !electronLanceur || !BINAIRE_ELECTRON || (process.platform === 'linux' && !process.env.DISPLAY);

function genererCertificat(dossier: string): { key: string; cert: string } {
  const keyPath = join(dossier, 'cle.pem');
  const certPath = join(dossier, 'cert.pem');
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', keyPath, '-out', certPath, '-days', '1',
    '-subj', '/CN=localhost',
    '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1',
  ], { stdio: 'pipe' });
  return { key: readFileSync(keyPath, 'utf8'), cert: readFileSync(certPath, 'utf8') };
}

async function demarrerNpmStart(dossier: string, env: Record<string, string>, port: number) {
  const { NODE_ENV: _omit, ...reste } = process.env;
  mkdirSync(join(dossier, 'donnees'), { recursive: true });
  const enfant = lancerGroupe('npm', ['start'], {
    cwd: dossier,
    env: {
      ...reste,
      NODE_ENV: 'production',
      JWT_SECRET: 'd'.repeat(48),
      HUMALIS_ADMIN_EMAIL: ADMIN,
      HUMALIS_ADMIN_MOT_DE_PASSE: MOT_DE_PASSE,
      HUMALIS_LIMITE_API: '1000000',
      HUMALIS_LIMITE_CONNEXION: '1000000',
      HUMALIS_ADRESSE_SITE: 'https://desktop.essai.test',
      DATABASE_URL: '',
      HUMALIS_BASE: '',
      ...env,
      PORT: String(port),
    },
  });
  await attendrePret(enfant, 'npm start z9-5');
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 200; i++) {
    if (await fetch(base + '/sante').then((r) => r.ok, () => false)) break;
    await pause(100);
  }
  return { base, enfant };
}

function construireDesktop(nom: string, source: string, serveur: string): string {
  const r = compiler(source);
  const erreurs = r.diagnostics.filter((d) => d.gravite === 'erreur');
  if (erreurs.length || !r.application) throw new Error(erreurs.map((e) => e.message).join('\n'));
  const fichiers = genererProjetDesktop(r.application, { nom: 'bureau', source: 'bureau.humalis', serveur });
  const dossier = dossierDEssai(`humalis-desktop-${nom}`);
  rmSync(dossier, { recursive: true, force: true });
  for (const [chemin, contenu] of fichiers) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  // Pour la compilation Vite des pages web, réutilise ou installe les dépendances web hors Electron/electron-builder.
  const paquet = JSON.parse(readFileSync(join(dossier, 'package.json'), 'utf8'));
  const devDeps = Object.fromEntries(
    Object.entries((paquet.devDependencies ?? {}) as Record<string, string>).filter(([k]) => k !== 'electron' && k !== 'electron-builder'),
  );
  const pkgVite = { name: paquet.name, private: true, type: 'module', dependencies: paquet.dependencies, devDependencies: devDeps };
  const dossierVite = dossierDEssai('humalis-vite-commun');
  mkdirSync(dossierVite, { recursive: true });
  writeFileSync(join(dossierVite, 'package.json'), JSON.stringify(pkgVite, null, 2));
  installerSiBesoin(dossierVite);
  symlinkSync(join(dossierVite, 'node_modules'), join(dossier, 'node_modules'));
  execFileSync('npx', ['vite', 'build', '--logLevel', 'warn'], { cwd: dossier, stdio: 'pipe' });

  // Compile electron/principal.ts et pont.cts avec le compilateur tsc du dépôt (sans installer le paquet npm electron).
  const tscBin = fileURLToPath(new URL('../../node_modules/.bin/tsc', import.meta.url));
  spawnSync(tscBin, ['-p', 'tsconfig.electron.json', '--noEmitOnError', 'false', '--skipLibCheck'], { cwd: dossier, stdio: 'pipe' });
  if (!existsSync(join(dossier, 'electron', 'dist', 'principal.js'))) {
    throw new Error('electron/dist/principal.js non produit');
  }
  return dossier;
}

describe.skipIf(SANS_ELECTRON)('R400-Z9-5 : application de bureau Electron (vue web, vue document, relais)', { timeout: 180_000 }, () => {
  let smtp: Awaited<ReturnType<typeof fauxSmtp>>;
  let enfant: ReturnType<typeof spawn>;
  let apiBase = '';
  let httpsServ: ReturnType<typeof createHttpsServer>;
  let httpLocalServ: ReturnType<typeof createHttpServer>;
  let appDesktop: any;
  let fenetre: any;
  let aliceHeader: { cookie: string };
  let appelsLocalHttp: string[] = [];
  let appelsExternesElectron: string[] = [];
  let httpsPort = 0;
  let httpLocalPort = 0;

  beforeAll(async () => {
    const [apiPort, pHttps, pHttp] = await portsLibres(3);
    httpsPort = pHttps!;
    httpLocalPort = pHttp!;

    const SRC = programme(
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
      '>variable jeton = "valeur-secrete" avec memorisee en secret',
      '>variable modele = "<script>window.__retour=typeof window.humalisCoffre;const h=new Headers();h.set(\'content-type\',\'application/json\');const o=Object.create(null);o.method=\'POST\';o.headers=h;const p=Object.create(null);p.message=\'csrf-apercu\';o.body=JSON.stringify(p);fetch(\'humalis://application/api/secrets\',o).catch(Number);</script><p>Doc</p>"',
      '>titre "Bureau"',
      '>si utilisateur est connecte :',
      '>>texte "Connecté bureau"',
      '>champ texte "Email"',
      '>champ texte "Mot de passe"',
      '>bouton "Connexion"',
      '>quand l\'utilisateur clique sur "Connexion" :',
      '>>se connecter avec champ "Email" et champ "Mot de passe"',
      `>vue web "https://127.0.0.1:${httpsPort}/piege" avec description "Site externe" et nom "externe"`,
      '>vue document modele avec description "Doc scripts" et scripts et nom "doc"',
    );

    const dossierServeur = preparerServeur(SRC, 'z9-5-serveur');
    smtp = await fauxSmtp();
    const lance = await demarrerNpmStart(dossierServeur, envEmails(smtp), apiPort!);
    apiBase = lance.base;
    enfant = lance.enfant;

    const admin = await connecter(apiBase, ADMIN);
    const alice = await inviter(apiBase, smtp, admin.entetes, 'alice@essai.test', 'user');
    aliceHeader = { cookie: alice.cookie };

    httpLocalServ = createHttpServer((req, res) => {
      appelsLocalHttp.push(req.url ?? '/');
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<h1>Service local 127.0.0.1 atteint</h1>');
    });
    await new Promise<void>((ok) => httpLocalServ.listen(httpLocalPort, '127.0.0.1', ok));

    const certDossier = dossierDEssai('humalis-z9-5-tls');
    mkdirSync(certDossier, { recursive: true });
    const tls = genererCertificat(certDossier);
    httpsServ = createHttpsServer(tls, (req, res) => {
      const chemin = (req.url ?? '/').split('?')[0];
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      if (chemin === '/piege') {
        res.end(`<!doctype html><h1>Externe</h1>
        <iframe name="cible-cachee"></iframe>
        <form id="f-logout" method="POST" action="humalis://application/auth/logout" target="cible-cachee"></form>
        <form id="f" method="POST" action="humalis://application/api/secrets" target="cible-cachee">
          <input name="message" value="csrf-form-vue-web">
        </form>
        <script>
        window.__etat = { coffre: typeof window.humalisCoffre };
        try { window.__etat.cookieParent = document.cookie; } catch (e) {}
        try { window.__etat.lsParent = window.parent.localStorage.length; } catch (e) { window.__etat.lsBloque = true; }
        fetch('humalis://application/api/secrets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: 'csrf-fetch-vue-web' }) }).catch(() => {});
        // Popups non sollicitées sans clic utilisateur (normale et avec noreferrer)
        window.open('https://hameconnage.essai.test/piege', '_blank');
        window.open('https://hameconnage.essai.test/noreferrer', '_blank', 'noreferrer');
        // Redirection d'un sous-cadre vers HTTP local (127.0.0.1) et un sous-cadre HTTPS légitime
        const s = document.createElement('iframe');
        s.src = 'https://127.0.0.1:${httpsPort}/redirige-http';
        document.body.append(s);
        const sOk = document.createElement('iframe');
        sOk.src = 'https://127.0.0.1:${httpsPort}/sous-https';
        document.body.append(sOk);
        </script>`);
        return;
      }
      if (chemin === '/sous-https') {
        res.end('<p id="sous-https">Sous-cadre HTTPS permis</p>');
        return;
      }
      if (chemin === '/redirige-http') {
        res.end(`<script>location.replace('http://127.0.0.1:${httpLocalPort}/intranet-interne');</script>`);
        return;
      }
      res.end('<p>ok</p>');
    });
    await new Promise<void>((ok) => httpsServ.listen(httpsPort, '127.0.0.1', ok));

    const dossierApp = construireDesktop('z9-5', SRC, apiBase);
    const profil = dossierDEssai('humalis-z9-5-profil');
    rmSync(profil, { recursive: true, force: true });
    mkdirSync(profil, { recursive: true });

    appDesktop = await electronLanceur!.launch({
      executablePath: BINAIRE_ELECTRON!,
      args: [
        dossierApp,
        `--user-data-dir=${profil}`,
        '--ignore-certificate-errors',
        ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
      ],
      env: { ...process.env, HUMALIS_SERVEUR: apiBase },
      timeout: 60_000,
    });

    // Trace les appels réels à shell.openExternal dans le processus principal Electron sans modifier le gestionnaire d'origine.
    await appDesktop.evaluate(({ shell }: any) => {
      const g = globalThis as unknown as { __externes?: string[] };
      g.__externes = [];
      shell.openExternal = async (u: string) => {
        g.__externes!.push(String(u));
      };
    });

    fenetre = await appDesktop.firstWindow();
    await fenetre.waitForLoadState('domcontentloaded');
    await fenetre.getByLabel('Email').fill('alice@essai.test');
    await fenetre.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await fenetre.getByRole('button', { name: 'Connexion' }).click();
    await fenetre.waitForSelector('text=Connecté bureau', { timeout: 10_000 });
    await fenetre.locator('iframe').first().scrollIntoViewIfNeeded().catch(() => {});
    await pause(1200);
    appelsExternesElectron = await appDesktop.evaluate(() => (globalThis as unknown as { __externes?: string[] }).__externes ?? []);
  }, 180_000);

  afterAll(async () => {
    await appDesktop?.close();
    httpsServ?.closeAllConnections?.();
    httpsServ?.close();
    httpLocalServ?.closeAllConnections?.();
    httpLocalServ?.close();
    await arreterGroupe(enfant);
    await smtp?.fermer();
    await toutArreter();
  });

  it('un sous-cadre « vue web » ou « vue document » ne peut pas détourner relayer() (CSRF vers humalis://application/auth/logout ou /api)', async () => {
    const meAvant = await fenetre.evaluate(async () => (await fetch('/auth/me')).status);
    expect(meAvant).toBe(200);
    const frameWeb = fenetre.frames().find((f: any) => f.url().includes('/piege'));
    expect(frameWeb).toBeTruthy();
    await frameWeb.evaluate(() => {
      (document.getElementById('f') as HTMLFormElement)?.submit();
      (document.getElementById('f-logout') as HTMLFormElement)?.submit();
    });
    await pause(700);
    // Vérifier la VRAIE session d'Electron : elle ne doit pas avoir été détruite par le <form> dans vue web,
    // et aucun secret « csrf-* » ne doit avoir été créé dans le compte d'Alice.
    const apres = await fenetre.evaluate(async () => {
      const me = await fetch('/auth/me');
      const sec = await fetch('/api/secrets');
      return { me: me.status, secrets: await sec.text().catch(() => '') };
    });
    expect(apres.me).toBe(200);
    expect(apres.secrets).not.toContain('csrf-');
  });

  it('un sous-cadre « vue web » ne peut pas naviguer vers un service HTTP local (127.0.0.1)', async () => {
    expect(appelsLocalHttp).toEqual([]);
  });

  it('un script non cliqué dans une « vue web » tierce ne peut pas appeler shell.openExternal()', async () => {
    expect(appelsExternesElectron.filter((u) => u.includes('hameconnage.essai.test'))).toEqual([]);
  });

  it('isolation de la fenêtre, des cookies, du coffre IPC et ouverture légitime du lien externe', async () => {
    expect(fenetre.url()).toBe('humalis://application/');
    const frameWeb = fenetre.frames().find((f: any) => f.url().includes('/piege'));
    expect(frameWeb).toBeTruthy();
    const etatWeb = await frameWeb.evaluate(() => (window as unknown as { __etat?: Record<string, unknown> }).__etat);
    expect(etatWeb?.coffre).toBe('undefined');
    expect(etatWeb?.lsBloque).toBe(true);
    expect(String(etatWeb?.cookieParent ?? '')).not.toContain('astratra_session');

    // Vérifie que la vue document avec scripts et relayer() légitime depuis la page principale fonctionnent,
    // et qu'un sous-cadre HTTPS dans vue web reste autorisé, tandis qu'un clic sur « Ouvrir le site » ouvre bien shell.openExternal.
    const statutApiPrincipal = await fenetre.evaluate(async () => {
      const r = await fetch('/api/secrets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: 'secret-legitime' }) });
      return r.status;
    });
    expect(statutApiPrincipal).toBe(201);
    expect(fenetre.frames().some((f: any) => f.url().includes('/sous-https'))).toBe(true);

    await fenetre.getByRole('link', { name: 'Ouvrir le site' }).click();
    await pause(400);
    expect(fenetre.url()).toBe('humalis://application/');
    const apresClic = await appDesktop.evaluate(() => (globalThis as unknown as { __externes?: string[] }).__externes ?? []);
    expect(apresClic.some((u: string) => u.includes('/piege'))).toBe(true);
  });
});
