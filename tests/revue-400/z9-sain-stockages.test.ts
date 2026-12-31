// Vérification Z9 — Vérifié sain : isolation d'IndexedDB (« donnee locale » chiffrée et synchronisée) entre
// comptes sur poste partagé, nettoyage de localStorage (« humalis-hors-ligne:* ») à la déconnexion, et destruction de
// la base IndexedDB (et sa clé AES-GCM) à la suppression de compte (« supprimer mon compte »).
//
// Rejouer :
//   NODE_PATH=<node_modules avec playwright> PLAYWRIGHT_BROWSERS_PATH=<cache playwright> TMPDIR=<tmp> HUMALIS_CACHE=<cache> npx vitest run tests/revue-400/z9-sain-stockages.test.ts
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { spawn } from 'node:child_process';
import { extname, join, normalize, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { attendrePret, portsLibres } from '../aide-ports.js';
import { ADMIN, arreterGroupe, connecter, envEmails, fauxSmtp, inviter, lancerGroupe, MOT_DE_PASSE, pause, toutArreter } from './aide.mjs';
import { preparerServeur } from './aide-essais.js';
import { SANS_NAVIGATEUR, chromium, construireWeb, programme, projetWeb } from './aide-z7.js';

const PROGRAMME = programme(
  'serveur "coffre" :',
  '>invitations vers "accueil"',
  '>emails',
  '>donnee note par compte :',
  '>>titre : texte',
  '>route "notes" :',
  '>>connecte peut lire et creer note',
  '>>connecte peut modifier note',
  '>>connecte peut supprimer note',
  '>route "moi" :',
  '>>connecte peut supprimer son compte',
  '',
  'donnee locale notes avec chiffree :',
  '>titre : texte',
  '>synchronisee avec "notes"',
  '',
  'page "accueil" :',
  '>variable cacheNotes = [] avec hors ligne',
  '>titre "Stockages"',
  '>quand la page se charge :',
  '>>envoyer requete vers "/api/notes" dans cacheNotes',
  '>si utilisateur est connecte :',
  '>>texte "Session active"',
  '>>champ texte "Titre"',
  '>>bouton "Ajouter"',
  '>>quand l\'utilisateur clique sur "Ajouter" :',
  '>>>ajouter fiche avec titre champ "Titre" a notes',
  '>>bouton "Sortir"',
  '>>quand l\'utilisateur clique sur "Sortir" :',
  '>>>se deconnecter',
  '>>champ texte "Mot de passe suppression"',
  '>>bouton "Supprimer"',
  '>>quand l\'utilisateur clique sur "Supprimer" :',
  '>>>supprimer mon compte avec champ "Mot de passe suppression"',
  '>sinon :',
  '>>champ texte "Email"',
  '>>champ texte "Mot de passe"',
  '>>bouton "Connexion"',
  '>>quand l\'utilisateur clique sur "Connexion" :',
  '>>>se connecter avec champ "Email" et champ "Mot de passe"',
  '>pour chaque n dans notes :',
  '>>texte "{n.titre}"',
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
      JWT_SECRET: 'i'.repeat(48),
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
  await attendrePret(enfant, 'npm start z9-sain-stockages');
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
  return {
    base: `http://127.0.0.1:${port}`,
    fermer: () => {
      serveur.closeAllConnections();
      return new Promise<void>((ok) => serveur.close(() => ok()));
    },
  };
}

describe.skipIf(SANS_NAVIGATEUR)('Z9 — Vérifié sain : IndexedDB (donnee locale chiffree/synchronisee) et localStorage après déconnexion', { timeout: 180_000 }, () => {
  let smtp: Awaited<ReturnType<typeof fauxSmtp>>;
  let enfant: ReturnType<typeof spawn>;
  let frontal: Awaited<ReturnType<typeof servirFrontal>>;
  let navigateur: any;
  let aliceId = '';

  beforeAll(async () => {
    const dossier = preparerServeur(PROGRAMME, 'z9-sain-stockages');
    smtp = await fauxSmtp();
    const apiPort = (await portsLibres(1))[0]!;
    const lance = await demarrerNpmStart(dossier, envEmails(smtp), apiPort);
    enfant = lance.enfant;

    const admin = await connecter(lance.base, ADMIN);
    const alice = await inviter(lance.base, smtp, admin.entetes, 'alice@essai.test', 'user');
    aliceId = alice.id;
    await inviter(lance.base, smtp, admin.entetes, 'bob@essai.test', 'user');

    const distWeb = await construireWeb('z9-sain-stockages-web', projetWeb(PROGRAMME));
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

  it('à la déconnexion : IndexedDB d’Alice est isolée de Bob/visiteur, humalis-hors-ligne:* est purgé, et supprimerMonCompte supprime la base IndexedDB', async () => {
    const contexte = await navigateur.newContext();
    const page = await contexte.newPage();
    await page.goto(`${frontal.base}/`);

    // Déposer une marque hors-ligne simulée pour vérifier sa purge à la déconnexion.
    await page.evaluate(() => localStorage.setItem('humalis-hors-ligne:test', '{"secret":"alice"}'));

    await page.getByLabel('Email').fill('alice@essai.test');
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Connexion' }).click();
    await page.waitForSelector('text=Session active', { timeout: 10_000 });

    await page.getByLabel('Titre').fill('Fiche locale confidentielle Alice');
    await page.getByRole('button', { name: 'Ajouter' }).click();
    await page.waitForSelector('text=Fiche locale confidentielle Alice', { timeout: 10_000 });
    await pause(500);

    // Déconnexion : le visiteur suivant ne voit aucune donnée d'Alice et localStorage humalis-hors-ligne:* est effacé.
    await page.getByRole('button', { name: 'Sortir' }).click();
    // L'écran se vide avec la session, sans attendre la base suivante.
    expect(await page.evaluate(() => new Promise<string>((ok) => {
      const voir = () => (document.body.innerText.includes('Session active') ? requestAnimationFrame(voir) : ok(document.querySelector('main')!.innerText));
      voir();
    }))).not.toContain('Fiche locale confidentielle Alice');
    await pause(400);

    expect(await page.locator('main').innerText()).not.toContain('Fiche locale confidentielle Alice');
    const clesHorsLigne = await page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('humalis-hors-ligne:')));
    expect(clesHorsLigne).toEqual([]);

    // Vérifier aussi qu'en inspectant l'objet stocké en IndexedDB pour Alice, les valeurs sont chiffrées (pas en clair dans fiches).
    const basesAvantSuppression = await page.evaluate(async (id) => {
      const dbs = await indexedDB.databases();
      const dAlice = dbs.find((d) => d.name?.endsWith(':' + id));
      if (!dAlice?.name) return { trouve: false, clair: false };
      const brut = await new Promise<string>((ok) => {
        const r = indexedDB.open(dAlice.name!);
        r.onsuccess = () => {
          const tx = r.result.transaction(['fiches']);
          const req = tx.objectStore('fiches').getAll();
          req.onsuccess = () => { r.result.close(); ok(JSON.stringify(req.result)); };
        };
      });
      return { trouve: true, clair: brut.includes('Fiche locale confidentielle Alice') };
    }, aliceId);
    expect(basesAvantSuppression).toEqual({ trouve: true, clair: false });

    // Bob se connecte : ne voit rien d'Alice.
    await page.getByLabel('Email').fill('bob@essai.test');
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Connexion' }).click();
    await page.waitForSelector('text=Session active', { timeout: 10_000 });
    await pause(400);
    expect(await page.locator('main').innerText()).not.toContain('Fiche locale confidentielle Alice');
    await page.getByRole('button', { name: 'Sortir' }).click();
    await page.waitForFunction(() => !document.body.innerText.includes('Session active'));

    // Alice se reconnecte et supprime son compte : sa base IndexedDB (clé comprise) disparaît.
    await page.getByLabel('Email').fill('alice@essai.test');
    await page.getByLabel('Mot de passe', { exact: true }).fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Connexion' }).click();
    await page.waitForSelector('text=Session active', { timeout: 10_000 });
    await page.getByLabel('Mot de passe suppression').fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Supprimer' }).click();
    await page.waitForFunction(() => !document.body.innerText.includes('Session active'));
    await pause(400);

    const basesApresSuppression = await page.evaluate(async (id) => {
      const dbs = await indexedDB.databases();
      return dbs.some((d) => d.name?.endsWith(':' + id));
    }, aliceId);
    expect(basesApresSuppression).toBe(false);
    await contexte.close();
  });
});
