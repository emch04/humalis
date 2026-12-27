import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { portLibre } from './api-existante/aide-web.js';
import { SANS_NAVIGATEUR, chromium, construireWeb, programme, projetWeb } from './revue-400/aide-z7.js';

/**
 * Un ordinateur partagé, le vrai site dans un vrai navigateur, un vrai serveur à cookies. A sort sans réseau, ou pendant qu'une réponse
 * est en route, ou avec un second onglet ouvert ; B s'assoit. Rien d'A ne se voit, ne reste dans l'onglet, ni ne revient.
 */
let api: Server, base = '', dist = '', navigateur: any;
let sessions = new Map<string, string>(), sortieCoupee = false, lenteur = 0, numero = 0;
const SOURCE = () => programme(
  'variable fiche_lue = rien avec partagee', 'variable brouillon = "" avec partagee', 'variable formule = "" avec partagee', 'variable allure = "claire" avec partagee et memorisee', '',
  'source "s" :', `>adresse "${base}/api"`, '>session astratra', '>donnee fiche :', '>>nom : texte', '>route "secret" :', '>>lire une fiche', '',
  'page "accueil" reservee a connecte sinon vers "entree" :', '>titre "Chez moi"', '>quand la page se charge :', '>>envoyer requete vers "secret" de la source "s" dans fiche_lue',
  '>si fiche_lue est different de rien :', '>>texte fiche_lue.nom', '>texte "Brouillon [{brouillon}] formule [{formule}] allure [{allure}]"',
  '>bouton "Noter"', '>quand l\'utilisateur clique sur "Noter" :', '>>changer brouillon par "a moi"', '>>changer allure par "sombre"',
  '>bouton "Relire"', '>quand l\'utilisateur clique sur "Relire" :', '>>envoyer requete vers "secret" de la source "s" dans fiche_lue',
  '>bouton "Sortir"', '>quand l\'utilisateur clique sur "Sortir" :', '>>se deconnecter', '>>rediriger vers "entree"', '',
  'page "libre" :', '>titre "Libre"', '>quand la page se charge :', '>>envoyer requete vers "secret" de la source "s" dans fiche_lue', '>si fiche_lue est different de rien :', '>>texte fiche_lue.nom', '',
  'page "entree" :', '>titre "Entrée"', '>texte "Brouillon [{brouillon}] formule [{formule}] allure [{allure}]"', '>champ email "Adresse"', '>champ mot de passe "Mot de passe"',
  '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :', '>>se connecter avec champ "Adresse" et champ "Mot de passe"', '>>rediriger vers "accueil"',
  '>bouton "Choisir"', '>quand l\'utilisateur clique sur "Choisir" :', '>>changer formule par "pro"',
);
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const pause = (ms: number) => new Promise((fin) => setTimeout(fin, ms));
const jusqua = async (vrai: () => boolean | Promise<boolean>, ms = 9000) => { for (const fin = Date.now() + ms; Date.now() < fin; await pause(60)) if (await vrai()) return true; return false; };

describe.skipIf(SANS_NAVIGATEUR)('deux personnes sur le même navigateur', () => {
  beforeAll(async () => {
    const port = await portLibre();
    base = `http://localhost:${port}`;
    dist = await construireWeb('deux-personnes', projetWeb(SOURCE()));
    api = createServer((req, res) => {
      let corps = '';
      req.on('data', (m) => { corps += m; }).on('end', async () => {
        const chemin = new URL(req.url!, base).pathname, sid = /(?:^|; )sid=([^;]+)/.exec(req.headers.cookie ?? '')?.[1], compte = sid ? sessions.get(sid) : undefined;
        const repondre = (statut: number, d: unknown, entetes: Record<string, string | string[]> = {}) => { res.writeHead(statut, { 'content-type': 'application/json', 'cache-control': 'no-store', ...entetes }); res.end(JSON.stringify(d)); };
        if (chemin === '/api/auth/login') { const neuf = `s${++numero}`; sessions.set(neuf, JSON.parse(corps).email[0]); return repondre(200, { data: {} }, { 'set-cookie': [`sid=${neuf}; Path=/; HttpOnly; SameSite=Lax`, 'astratra_csrf=x; Path=/'] }); }
        if (chemin === '/api/auth/me') return compte ? repondre(200, { data: { id: compte } }) : repondre(401, {});
        if (chemin === '/api/auth/logout') {
          if (sortieCoupee) return void req.socket.destroy();
          if (!compte) return repondre(401, {});
          sessions.delete(sid!);
          return repondre(200, {}, { 'set-cookie': 'sid=; Path=/; Max-Age=0; HttpOnly' });
        }
        if (chemin === '/api/secret') { await pause(lenteur); return compte ? repondre(200, { data: { nom: `secret de ${compte}` } }) : repondre(401, {}); }
        if (chemin.startsWith('/api/')) return repondre(404, {});
        const fichier = [join(dist, chemin), join(dist, chemin, 'index.html'), join(dist, `${chemin}.html`)].find((f) => existsSync(f) && statSync(f).isFile()) ?? join(dist, '404.html');
        res.writeHead(200, { 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream' });
        res.end(readFileSync(fichier));
      });
    });
    await new Promise<void>((pret) => api.listen(port, 'localhost', pret));
    navigateur = await chromium();
  }, 300_000);
  beforeEach(() => { sessions = new Map(); sortieCoupee = false; lenteur = 0; });
  afterAll(async () => { await navigateur?.close(); api?.closeAllConnections(); api?.close(); });

  const texte = (p: any): Promise<string> => p.evaluate(() => (document.querySelector('main:not([hidden])') as HTMLElement | null)?.innerText ?? '');
  const garde = (p: any): Promise<string> => p.evaluate(() => JSON.stringify({ ...sessionStorage }));
  const toucher = (p: any, nom: string) => p.getByRole('button', { name: nom, exact: true }).click();
  const entrer = async (p: any, qui: string) => { await p.goto(`${base}/entree`); await p.getByLabel('Adresse').fill(`${qui}@essai.test`); await p.getByRole('textbox', { name: 'Mot de passe' }).fill('x'); await toucher(p, 'Entrer'); };
  const chez = (p: any, qui: string) => jusqua(async () => (await texte(p)).includes(`secret de ${qui}`));
  const dehors = (p: any) => jusqua(async () => (await texte(p)).includes('Entrée'));
  const dehors2 = async (p: any) => (await texte(p)).includes('Entrée');
  const ouvrir = async () => { const c = await navigateur.newContext(); return { c, p: await c.newPage() }; };

  it('S2 : sortie sans réseau : personne n’est connecté, même après un rechargement ; la session se ferme dès que le serveur répond', async () => {
    const { c, p } = await ouvrir();
    await entrer(p, 'a');
    expect(await chez(p, 'a')).toBe(true);
    sortieCoupee = true;
    await toucher(p, 'Sortir');
    expect(await dehors(p)).toBe(true);
    await p.goto(`${base}/`);
    await pause(1200);
    expect(await texte(p)).not.toContain('secret de a');
    expect(await dehors(p)).toBe(true);
    expect(sessions.size).toBe(1);
    // Une page ouverte à tous lit avec le même cookie : il vit encore, mais plus rien ne part avec lui.
    await p.goto(`${base}/libre`);
    await pause(1200);
    expect(await texte(p)).toContain('Libre');
    expect(await texte(p) + await garde(p)).not.toContain('secret de a');
    sortieCoupee = false;
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    expect(await jusqua(() => sessions.size === 0)).toBe(true);
    await c.close();
  }, 60_000);

  it('S2 : la sortie en attente ne ferme jamais la session de la personne suivante', async () => {
    const { c, p } = await ouvrir();
    await entrer(p, 'a');
    await chez(p, 'a');
    sortieCoupee = true;
    await toucher(p, 'Sortir');
    await dehors(p);
    await entrer(p, 'b');
    expect(await chez(p, 'b')).toBe(true);
    sortieCoupee = false;
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await pause(4000);
    expect([...sessions.values()]).toContain('b');
    await p.goto(`${base}/`);
    expect(await chez(p, 'b')).toBe(true);
    await c.close();
  }, 60_000);

  it('S3 : les autres onglets suivent la sortie, puis le changement de compte', async () => {
    const { c, p } = await ouvrir();
    await entrer(p, 'a');
    await chez(p, 'a');
    const q = await c.newPage();
    await q.goto(`${base}/`);
    expect(await chez(q, 'a')).toBe(true);
    await toucher(p, 'Sortir');
    expect(await dehors(q)).toBe(true);
    expect(await garde(q)).not.toContain('secret de a');
    // B entre dans le premier onglet pendant que le second montre encore une page d'A (l'annonce de la sortie manquée).
    await entrer(q, 'a');
    await chez(q, 'a');
    await c.clearCookies();
    await entrer(p, 'b');
    expect(await chez(p, 'b')).toBe(true);
    expect(await jusqua(async () => !(await texte(q)).includes('secret de a'))).toBe(true);
    await c.close();
  }, 60_000);

  it('S6 : une réponse partie avant la sortie n’écrit plus rien, ni à l’écran de B ni dans l’onglet', async () => {
    const { c, p } = await ouvrir();
    lenteur = 1500;
    await entrer(p, 'a');
    await jusqua(async () => (await texte(p)).includes('Chez moi'));
    await toucher(p, 'Sortir');
    await dehors(p);
    lenteur = 4000;
    await entrer(p, 'b');
    let vu = '';
    for (const fin = Date.now() + 3000; Date.now() < fin; await pause(80)) vu += await texte(p) + await garde(p);
    expect(vu).toContain('Chez moi');
    expect(vu).not.toContain('secret de a');
    expect(await chez(p, 'b')).toBe(true);
    await c.close();
  }, 60_000);

  it('S6 : la même, sans recharger la page entre la sortie et la réponse', async () => {
    const { c, p } = await ouvrir();
    lenteur = 1500;
    await entrer(p, 'a');
    await jusqua(async () => (await texte(p)).includes('Chez moi'));
    await toucher(p, 'Sortir');
    await dehors(p);
    await pause(2200);
    expect(await garde(p)).not.toContain('secret de a');
    await c.close();
  }, 60_000);

  it('S7 : derrière une autre fenêtre, la page d’une personne connectée ne montre rien ; au retour, tout est là, saisie comprise', async () => {
    const { c, p } = await ouvrir();
    const passer = (etat: string) => p.evaluate((e: string) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => e }); document.dispatchEvent(new Event('visibilitychange')); }, etat);
    const opacite = () => p.evaluate(() => getComputedStyle(document.documentElement).opacity);
    await p.goto(`${base}/entree`);
    await p.getByLabel('Adresse').fill('en cours');
    // Personne n'est connecté : rien à cacher.
    await passer('hidden');
    expect(await opacite()).toBe('1');
    await passer('visible');
    await entrer(p, 'a');
    await chez(p, 'a');
    await p.evaluate(() => { const d = document.createElement('dialog'); d.id = 'f'; d.textContent = 'code secret'; const s = document.createElement('input'); d.append(s); document.body.append(d); d.showModal(); s.focus(); });
    await passer('hidden');
    expect(await opacite()).toBe('0');
    expect(await p.evaluate(() => getComputedStyle(document.querySelector('#f')!).opacity)).toBe('0');
    await passer('visible');
    expect([await opacite(), await p.evaluate(() => getComputedStyle(document.querySelector('#f')!).opacity), await p.evaluate(() => document.activeElement?.tagName)]).toEqual(['1', '1', 'INPUT']);
    expect(await texte(p)).toContain('secret de a');
    await c.close();
  }, 60_000);

  it('S5 : ce que la personne avait rempli part avec elle ; ce qu’un visiteur a choisi survit à sa connexion ; « memorisee » reste', async () => {
    const { c, p } = await ouvrir();
    await p.goto(`${base}/entree`);
    await toucher(p, 'Choisir');
    await p.getByLabel('Adresse').fill('a@essai.test');
    await p.getByRole('textbox', { name: 'Mot de passe' }).fill('x');
    await toucher(p, 'Entrer');
    await chez(p, 'a');
    expect(await texte(p)).toContain('formule [pro]');
    await toucher(p, 'Noter');
    expect(await jusqua(async () => (await texte(p)).includes('Brouillon [a moi]'))).toBe(true);
    await toucher(p, 'Sortir');
    await dehors(p);
    expect(await texte(p)).toContain('Brouillon [] formule [] allure [sombre]');
    expect(await garde(p)).not.toContain('a moi');
    await c.close();
  }, 60_000);

  it('S5 : la session finie pendant que la page était fermée, le rechargement efface ce qui restait dans l’onglet', async () => {
    const { c, p } = await ouvrir();
    await entrer(p, 'a');
    await chez(p, 'a');
    await toucher(p, 'Noter');
    await jusqua(async () => (await garde(p)).includes('a moi'));
    sessions.clear();
    await p.goto(`${base}/`);
    expect(await dehors(p)).toBe(true);
    expect(await jusqua(async () => { const g = await garde(p); return !g.includes('a moi') && !g.includes('secret de a'); }, 3000)).toBe(true);
    await c.close();
  }, 60_000);

  it('session fermée depuis un autre appareil : la première demande refusée ramène à la connexion, le dit une fois, et rien d’A ne reste', async () => {
    const { c, p } = await ouvrir();
    await entrer(p, 'a');
    expect(await chez(p, 'a')).toBe(true);
    sessions.clear();
    await toucher(p, 'Relire');
    expect(await dehors(p)).toBe(true);
    expect(await texte(p) + await garde(p)).not.toContain('secret de a');
    expect(await p.locator('.humalis-message').allInnerTexts()).toEqual([expect.stringMatching(/session a expiré/)]);
    // De retour, la même personne retrouve sa page.
    await p.getByLabel('Adresse').fill('a@essai.test');
    await p.getByRole('textbox', { name: 'Mot de passe' }).fill('x');
    await toucher(p, 'Entrer');
    expect(await chez(p, 'a')).toBe(true);
    await c.close();
  }, 60_000);

  it('un serveur en panne au même moment ne chasse personne', async () => {
    const { c, p } = await ouvrir();
    await entrer(p, 'a');
    expect(await chez(p, 'a')).toBe(true);
    await p.route('**/api/secret', (q: any) => q.fulfill({ status: 401, contentType: 'application/json', body: '{"message":"non"}' }));
    await p.route('**/api/auth/me', (q: any) => q.fulfill({ status: 503, body: 'non' }));
    await toucher(p, 'Relire');
    await pause(900);
    expect(await texte(p)).toContain('Chez moi');
    await c.close();
  }, 60_000);

  it.each([
    ['une erreur 500', { status: 500, contentType: 'application/json', body: '{"message":"Panne"}' }],
    ['la page d’un portail Wi-Fi', { status: 200, contentType: 'text/html', body: '<html>Bienvenue sur le Wi-Fi</html>' }],
  ])('à l’ouverture, %s à la place du compte : la personne connectée n’est pas prise pour sortie', async (_nom, reponse) => {
    const { c, p } = await ouvrir();
    await entrer(p, 'a');
    expect(await chez(p, 'a')).toBe(true);
    let pannes = 2;
    await p.route('**/api/auth/me', (q: any) => (pannes-- > 0 ? q.fulfill(reponse) : q.continue()));
    await p.goto(`${base}/`);
    await pause(700);
    expect(await dehors2(p)).toBe(false);
    expect(await chez(p, 'a')).toBe(true);
    await c.close();
  }, 60_000);
});
