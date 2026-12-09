import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { createServer, request, type Server } from 'node:http';
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { fichiersEntree } from '../src/cibles/serveur/entree.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';
import { attendrePret, portsLibres } from './aide-ports.js';
import { playwright, SANS_NAVIGATEUR } from './revue-400/aide-z7.js';

/**
 * IA4, suites : une page parle à l'agent d'un AUTRE service que celui des comptes, pour de vrai. Deux services produits
 * (« comptes » garde les comptes, « conseil » a l'IA, les commandes et l'agent), le relais « entree » devant eux, et la
 * vraie page web dans Chromium, à la même adresse que le relais. La session du service des comptes vaut chez
 * « conseil » (jetons ES256) ; la question, la demande d'accord (avec le libellé de la fiche), « Accepter » et la suite
 * de l'agent passent par le relais ; les droits sont ceux de « conseil ».
 */
const PROGRAMME = `serveur "comptes" :
    roles gerant
    donnee annonce :
        texte : texte
    route "annonces" :
        tout le monde peut lire annonce
        seul admin peut creer annonce

serveur "conseil" :
    comptes du serveur "comptes"
    ia
    donnee commande :
        article : texte
        statut : texte au depart "ouverte"
    route "commandes" :
        connecte peut lire commande
        seul admin peut creer commande
        seul gerant peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"
    agent "conseiller" :
        consignes "Tu aides à suivre les commandes."
        peut lire commande
        peut faire "rembourser" sur commande avec accord
        se souvient des conversations
    route "aide" :
        connecte peut parler a agent "conseiller"

page "aide" :
    variable reponse = ""
    titre "Aide"
    champ "question"
    bouton "Envoyer"
    texte reponse
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "conseiller" champ "question" dans reponse
`;

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
const ADMIN = { email: 'admin@essai.test', motDePasse: 'Essai-Solide-2026!' };

describe.skipIf(SANS_NAVIGATEUR)('IA4 — une page parle à l’agent d’un autre service (comptes communs, relais « entree »)', () => {
  const enfants: ChildProcess[] = [];
  const journaux: Record<string, string> = {};
  let fauxIa: Server;
  let facade: Server;
  let navigateur: any;
  let urlSite = '';
  let urlEntree = '';
  let commandeId = '';

  beforeAll(async () => {
    const { application, diagnostics } = compiler(PROGRAMME);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const action = application!.ecrans[0]!.gestionnaires[0]!.actions[0] as { route: string };
    expect(action.route).toBe('/api/aide');
    const dossier = dossierDEssai('humalis-ia4-services');
    for (const s of application!.serveurs) {
      const ici = join(dossier, s.nom);
      for (const sous of ['src', 'dist']) rmSync(join(ici, sous), { recursive: true, force: true });
      for (const [chemin, contenu] of genererProjetServeur(s, { nom: s.nom, source: 'boutique.humalis' })) {
        mkdirSync(dirname(join(ici, chemin)), { recursive: true });
        writeFileSync(join(ici, chemin), contenu);
      }
    }
    for (const [chemin, contenu] of fichiersEntree(application!.serveurs)) {
      mkdirSync(dirname(join(dossier, 'entree', chemin)), { recursive: true });
      writeFileSync(join(dossier, 'entree', chemin), contenu);
    }
    installerSiBesoin(join(dossier, 'conseil'));
    rmSync(join(dossier, 'comptes', 'node_modules'), { recursive: true, force: true });
    if (readFileSync(join(dossier, 'comptes', 'package.json'), 'utf8') === readFileSync(join(dossier, 'conseil', 'package.json'), 'utf8')) {
      symlinkSync(join(dossier, 'conseil', 'node_modules'), join(dossier, 'comptes', 'node_modules'));
    } else installerSiBesoin(join(dossier, 'comptes'));
    for (const s of ['comptes', 'conseil']) execFileSync('npx', ['tsc'], { cwd: join(dossier, s), stdio: 'pipe' });
    const web = join(dossier, 'web');
    rmSync(join(web, 'src'), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetMoteur(application!, { nom: 'aide', source: 'boutique.humalis' })) {
      mkdirSync(dirname(join(web, chemin)), { recursive: true });
      writeFileSync(join(web, chemin), contenu);
    }
    installerSiBesoin(web);
    execFileSync('npm', ['run', 'build'], { cwd: web, stdio: 'pipe' });

    // Le faux service d'IA : demande « rembourser » sur la commande, puis conclut après la note du serveur.
    fauxIa = createServer((req, res) => {
      let brut = '';
      req.on('data', (d) => (brut += d));
      req.on('end', () => {
        const messages = (JSON.parse(brut || '{}').messages ?? []) as Array<{ role: string; content?: unknown }>;
        const dernier = messages[messages.length - 1] ?? { role: '' };
        const texte = typeof dernier.content === 'string' ? dernier.content : '';
        const ecrire = (o: object) => res.write(`data: ${JSON.stringify(o)}\n\n`);
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        if (dernier.role === 'user' && texte.startsWith('Note du serveur')) ecrire({ choices: [{ delta: { content: texte.includes('a accepté') ? 'Remboursement fait.' : 'Rien fait.' }, finish_reason: 'stop' }] });
        else if (dernier.role === 'tool') ecrire({ choices: [{ delta: { content: 'Je propose de rembourser.' }, finish_reason: 'stop' }] });
        else ecrire({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'faire_rembourser_commande', arguments: JSON.stringify({ id: commandeId }) } }] }, finish_reason: 'tool_calls' }] });
        res.end('data: [DONE]\n\n');
      });
    });
    await new Promise<void>((ok) => fauxIa.listen(0, '127.0.0.1', ok));

    // Les clés comme dans un vrai projet en services : jetons des comptes (ES256), paires des services (hybride).
    const pem = { privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } } as const;
    const b64 = (t: string) => Buffer.from(t).toString('base64');
    const jetons = generateKeyPairSync('ec', { namedCurve: 'P-256', ...pem });
    const paire = () => ({ ec: generateKeyPairSync('ec', { namedCurve: 'P-256', ...pem }), ml: generateKeyPairSync('ml-dsa-65', pem) });
    const cles = { comptes: paire(), conseil: paire() };
    const [portComptes, portConseil, portEntree, portSite] = await portsLibres(4);
    const commun = {
      HUMALIS_SERVICE_COMPTES: `http://127.0.0.1:${portComptes}`,
      HUMALIS_SERVICE_CONSEIL: `http://127.0.0.1:${portConseil}`,
      HUMALIS_SERVICE_COMPTES_CLE: b64(cles.comptes.ec.publicKey) + ',' + b64(cles.comptes.ml.publicKey),
      HUMALIS_SERVICE_CONSEIL_CLE: b64(cles.conseil.ec.publicKey) + ',' + b64(cles.conseil.ml.publicKey),
      HUMALIS_COMPTES_CLE_PUBLIQUE: b64(jetons.publicKey),
      HUMALIS_LIMITE_CONNEXION: '100',
    };
    const propres: Record<string, Record<string, string>> = {
      comptes: { PORT: String(portComptes), JWT_SECRET: 'j'.repeat(40), HUMALIS_COMPTES_CLE_PRIVEE: b64(jetons.privateKey), HUMALIS_ADMIN_EMAIL: ADMIN.email, HUMALIS_ADMIN_MOT_DE_PASSE: ADMIN.motDePasse },
      conseil: { PORT: String(portConseil), HUMALIS_IA_ADRESSE: `http://127.0.0.1:${(fauxIa.address() as { port: number }).port}/v1`, HUMALIS_IA_MODELE: 'm' },
    };
    const prets: Promise<void>[] = [];
    for (const nom of ['comptes', 'conseil'] as const) {
      const e = spawn('node', ['dist/src/demarrer.js'], { cwd: join(dossier, nom), env: { ...process.env, ...commun, ...propres[nom], HUMALIS_SERVICE_CLE_PRIVEE: b64(cles[nom].ec.privateKey) + ',' + b64(cles[nom].ml.privateKey) } });
      journaux[nom] = '';
      e.stdout!.on('data', (d) => (journaux[nom] += d));
      e.stderr!.on('data', (d) => (journaux[nom] += d));
      enfants.push(e);
      prets.push(attendrePret(e, nom));
    }
    const relais = spawn('node', ['entree.mjs'], { cwd: join(dossier, 'entree'), env: { ...process.env, ...commun, PORT: String(portEntree) } });
    journaux.entree = '';
    relais.stdout!.on('data', (d) => (journaux.entree += d));
    relais.stderr!.on('data', (d) => (journaux.entree += d));
    enfants.push(relais);
    prets.push(attendrePret(relais, 'le relais « entree »'));
    await Promise.all(prets);
    urlEntree = `http://127.0.0.1:${portEntree}`;
    for (let i = 0; i < 200 && !(await fetch(urlEntree + '/sante').then((r) => r.ok, () => false)); i++) await new Promise((p) => setTimeout(p, 150));

    // La page et le relais à la même adresse : les fichiers de Vite, et /api, /auth vers le relais.
    const dist = join(web, 'dist');
    facade = createServer((req, res) => {
      const chemin = new URL(req.url!, 'http://x').pathname;
      if (/^\/(api|auth|sante)(\/|$)/.test(chemin)) {
        const vers = request({ host: '127.0.0.1', port: portEntree, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res); });
        vers.on('error', () => { res.writeHead(502); res.end(); });
        req.pipe(vers);
        return;
      }
      let fichier = join(dist, chemin);
      if (!existsSync(fichier) || chemin.endsWith('/')) fichier = join(dist, 'index.html');
      res.writeHead(200, { 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream' });
      res.end(readFileSync(fichier));
    });
    await new Promise<void>((ok) => facade.listen(portSite, '127.0.0.1', ok));
    urlSite = `http://127.0.0.1:${portSite}`;

    // Une commande, créée par l'admin chez « conseil », par le relais (jeton du service des comptes).
    const connexion = await (await fetch(urlEntree + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-humalis-mobile': '1' }, body: JSON.stringify({ email: ADMIN.email, password: ADMIN.motDePasse }) })).json() as { data?: { token?: string } };
    expect(connexion.data?.token).toBeTruthy();
    const creee = await (await fetch(urlEntree + '/api/commandes', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + connexion.data!.token }, body: JSON.stringify({ article: 'Vélo rouge' }) })).json() as { id?: string };
    expect(creee.id, JSON.stringify(creee) + journaux.conseil).toBeTruthy();
    commandeId = creee.id!;

    const pw = playwright()!;
    navigateur = await pw.chromium.launch({ channel: 'chromium' }).catch(() => pw.chromium.launch());
  }, 300_000);

  afterAll(async () => {
    await navigateur?.close();
    for (const e of enfants) e.kill('SIGTERM');
    await new Promise<void>((ok) => (facade ? facade.close(() => ok()) : ok()));
    await new Promise<void>((ok) => (fauxIa ? fauxIa.close(() => ok()) : ok()));
  });

  const statut = async () => {
    const connexion = await (await fetch(urlEntree + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-humalis-mobile': '1' }, body: JSON.stringify({ email: ADMIN.email, password: ADMIN.motDePasse }) })).json() as { data: { token: string } };
    return ((await (await fetch(`${urlEntree}/api/commandes/${commandeId}`, { headers: { authorization: 'Bearer ' + connexion.data.token } })).json()) as { statut: string }).statut;
  };

  it('la page connectée au service des comptes parle à l’agent de « conseil » : accord, Accepter, suite de l’agent', async () => {
    const contexte = await navigateur.newContext();
    const page = await contexte.newPage();
    try {
      await page.goto(`${urlSite}/aide`, { waitUntil: 'domcontentloaded' });
      await page.getByLabel('question', { exact: true }).waitFor({ state: 'visible', timeout: 15_000 });
      // Sans session : le service de l'agent refuse, la page le dit.
      await page.getByLabel('question', { exact: true }).fill('Bonjour');
      await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
      await page.getByText('Connectez-vous pour parler à cet agent.', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });

      // Connexion au service des comptes (par le relais) : la session vaut chez « conseil ».
      const connecte = await page.evaluate(async (c: { email: string; motDePasse: string }) => (await fetch('/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ email: c.email, password: c.motDePasse }) })).ok, ADMIN);
      expect(connecte).toBe(true);
      await page.getByLabel('question', { exact: true }).fill('Rembourse ma commande');
      await page.getByRole('button', { name: 'Envoyer', exact: true }).click();
      const carte = page.locator('.humalis-accord-agent').first();
      await carte.waitFor({ state: 'visible', timeout: 10_000 });
      expect(await carte.textContent()).toContain('Vélo rouge');
      expect(await statut()).toBe('ouverte');
      await carte.getByRole('button', { name: 'Accepter', exact: true }).click();
      await page.getByText('Remboursement fait.', { exact: true }).waitFor({ state: 'visible', timeout: 10_000 });
      expect(await statut()).toBe('remboursee');
    } catch (erreur) {
      throw new Error(`${(erreur as Error).message}\n--- conseil ---\n${journaux.conseil.slice(-3000)}\n--- entree ---\n${journaux.entree.slice(-1500)}`);
    } finally {
      await contexte.close();
    }
  }, 60_000);
});
