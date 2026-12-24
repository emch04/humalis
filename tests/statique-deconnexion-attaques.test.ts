import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { portLibre } from './api-existante/aide-web.js';
import { SANS_NAVIGATEUR, chromium, ecrireStatique, programme, siteStatique } from './revue-400/aide-z7.js';

/** Les mêmes attaques que site-deconnexion-attaques.test.ts, sur la cible « statique » : une page HTML par adresse, sa propre session. */
const SOURCE = programme(
  'variable fiches = [] avec partagee', 'variable brouillon = "" avec partagee', 'variable formule = "" avec partagee', '',
  'serveur "s" :', '>donnee fiche par compte :', '>>nom : texte', '>route "fiches" :', '>>connecte peut lire fiche', '',
  'page "accueil" :', '>titre "Chez moi"', '>quand la page se charge :', '>>envoyer requete vers "/api/fiches" dans fiches', '>si utilisateur est connecte :', '>>texte "Session ouverte"', '>sinon :', '>>texte "Personne"',
  '>pour chaque f dans fiches :', '>>texte f.nom', '>texte "Brouillon [{brouillon}] formule [{formule}]"',
  '>bouton "Noter"', '>quand l\'utilisateur clique sur "Noter" :', '>>changer brouillon par "a moi"', '>bouton "Choisir"', '>quand l\'utilisateur clique sur "Choisir" :', '>>changer formule par "pro"',
  '>bouton "Sortir"', '>quand l\'utilisateur clique sur "Sortir" :', '>>se deconnecter',
  '>champ email "Adresse"', '>champ mot de passe "Mot de passe"', '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :', '>>se connecter avec champ "Adresse" et champ "Mot de passe"', '>>envoyer requete vers "/api/fiches" dans fiches',
);
let api: Server, base = '', dossier = '', navigateur: any, sessions = new Map<string, string>(), sortieCoupee = false, lenteur = 0, numero = 0;
const pause = (ms: number) => new Promise((fin) => setTimeout(fin, ms));
const jusqua = async (vrai: () => boolean | Promise<boolean>, ms = 7000) => { for (const fin = Date.now() + ms; Date.now() < fin; await pause(60)) if (await vrai().valueOf()) return true; return false; };

describe.skipIf(SANS_NAVIGATEUR)('site statique : deux personnes sur le même navigateur', () => {
  beforeAll(async () => {
    const port = await portLibre();
    base = `http://localhost:${port}`;
    dossier = ecrireStatique('deux-personnes-statique', siteStatique(SOURCE));
    api = createServer((req, res) => {
      let corps = '';
      req.on('data', (m) => { corps += m; }).on('end', async () => {
        const chemin = new URL(req.url!, base).pathname, sid = /(?:^|; )sid=([^;]+)/.exec(req.headers.cookie ?? '')?.[1], compte = sid ? sessions.get(sid) : undefined;
        const repondre = (statut: number, d: unknown, entetes: Record<string, string | string[]> = {}) => { res.writeHead(statut, { 'content-type': 'application/json', 'cache-control': 'no-store', ...entetes }); res.end(JSON.stringify(d)); };
        if (chemin === '/auth/login') { const neuf = `s${++numero}`; sessions.set(neuf, JSON.parse(corps).email[0]); return repondre(200, { data: {} }, { 'set-cookie': [`sid=${neuf}; Path=/; HttpOnly`, 'astratra_csrf=x; Path=/'] }); }
        if (chemin === '/auth/me') return compte ? repondre(200, { data: { id: compte } }) : repondre(401, {});
        if (chemin === '/auth/logout') { if (sortieCoupee) return void req.socket.destroy(); if (!compte) return repondre(401, {}); sessions.delete(sid!); return repondre(200, {}); }
        if (chemin === '/api/fiches') { await pause(lenteur); return compte ? repondre(200, [{ id: '1', nom: `secret de ${compte}` }]) : repondre(401, {}); }
        if (chemin.startsWith('/auth/') || chemin.startsWith('/api/')) return repondre(401, {});
        const fichier = [join(dossier, chemin), join(dossier, chemin, 'index.html'), join(dossier, `${chemin}.html`)].find((f) => existsSync(f) && statSync(f).isFile());
        res.writeHead(fichier ? 200 : 404, { 'content-type': ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' } as Record<string, string>)[extname(fichier ?? '')] ?? 'text/plain' });
        res.end(fichier ? readFileSync(fichier) : '');
      });
    });
    await new Promise<void>((pret) => api.listen(port, 'localhost', pret));
    navigateur = await chromium();
  }, 120_000);
  beforeEach(() => { sessions = new Map(); sortieCoupee = false; lenteur = 0; });
  afterAll(async () => { await navigateur?.close(); api?.closeAllConnections(); api?.close(); });

  const texte = (p: any): Promise<string> => p.evaluate(() => (document.querySelector('main:not([hidden])') as HTMLElement | null)?.innerText ?? '').catch(() => '');
  const garde = (p: any): Promise<string> => p.evaluate(() => JSON.stringify({ ...sessionStorage }));
  const toucher = (p: any, nom: string) => p.getByRole('button', { name: nom, exact: true }).click();
  const entrer = async (p: any, qui: string) => { await p.getByLabel('Adresse').fill(`${qui}@essai.test`); await p.getByRole('textbox', { name: 'Mot de passe' }).fill('x'); await toucher(p, 'Entrer'); };
  const chez = (p: any, qui: string) => jusqua(async () => (await texte(p)).includes(`secret de ${qui}`));
  const ouvrir = async () => { const c = await navigateur.newContext(); const p = await c.newPage(); await p.goto(`${base}/`); return { c, p }; };

  it('sortie sans réseau : personne après un rechargement, et la session se ferme au retour', async () => {
    const { c, p } = await ouvrir();
    await entrer(p, 'a');
    expect(await chez(p, 'a')).toBe(true);
    sortieCoupee = true;
    await toucher(p, 'Sortir');
    await pause(400);
    await p.goto(`${base}/`);
    expect(await jusqua(async () => (await texte(p)).includes('Personne'))).toBe(true);
    expect(await texte(p)).not.toContain('secret de a');
    sortieCoupee = false;
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    expect(await jusqua(() => sessions.size === 0)).toBe(true);
    await c.close();
  }, 40_000);

  it('l’autre onglet suit la sortie', async () => {
    const { c, p } = await ouvrir();
    await entrer(p, 'a');
    await chez(p, 'a');
    const q = await c.newPage();
    await q.goto(`${base}/`);
    expect(await chez(q, 'a')).toBe(true);
    await toucher(p, 'Sortir');
    expect(await jusqua(async () => { const t = await texte(q); return t.includes('Personne') && !t.includes('secret de a'); })).toBe(true);
    await c.close();
  }, 40_000);

  it('une réponse d’avant la sortie n’écrit plus rien ; le brouillon part, le choix du visiteur survit à sa connexion', async () => {
    const { c, p } = await ouvrir();
    await toucher(p, 'Choisir');
    await entrer(p, 'a');
    await chez(p, 'a');
    expect(await texte(p)).toContain('formule [pro]');
    await toucher(p, 'Noter');
    lenteur = 1200;
    await entrer(p, 'a');
    await pause(300);
    await toucher(p, 'Sortir');
    await pause(1800);
    expect(await texte(p)).toContain('Brouillon [] formule []');
    expect(await texte(p) + await garde(p)).not.toMatch(/secret de a|a moi/);
    await c.close();
  }, 40_000);
});
