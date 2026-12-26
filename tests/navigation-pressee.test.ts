import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { portLibre } from './api-existante/aide-web.js';
import { SANS_NAVIGATEUR, chromium, construireWeb, programme, projetWeb } from './revue-400/aide-z7.js';

/**
 * Une personne pressée : elle touche un lien, puis revient en arrière ou en touche un autre avant que la page ne soit là.
 * L'adresse et la page changent ensemble : une page ne lit jamais l'identifiant d'une autre, et le navigateur ne signale aucune erreur.
 */
let api: Server, base = '', dist = '', navigateur: any, demandes: string[] = [];
const SOURCE = () => programme(
  'variable lue = rien avec partagee', '',
  'source "s" :', `>adresse "${base}/api"`, '>donnee fiche :', '>>nom : texte', '>route "serveurs/:id" :', '>>lire une fiche', '',
  'page "accueil" :', '>titre "Accueil"', '>lien "Problème" vers "probleme" avec id "42"', '>lien "Serveurs" vers "serveurs"', '>lien "Aide" vers "aide"', '',
  'page "probleme" avec filtre id :', '>titre "Problème {id}"', '>lien "Serveurs" vers "serveurs"', '>lien "Aide" vers "aide"', '',
  'page "aide" :', '>titre "Aide"', '>lien "Serveurs" vers "serveurs"', '>lien "Accueil" vers "accueil"', '',
  'page "serveurs" avec filtre id :', '>titre "Serveurs"', '>quand la page se charge :', '>>si id n\'est pas rien :', '>>>envoyer requete vers "serveurs/{id}" de la source "s" dans lue',
  '>lien "Aide" vers "aide"',
);
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const pause = (ms: number) => new Promise((fin) => setTimeout(fin, ms));

describe.skipIf(SANS_NAVIGATEUR)('changer de page en se pressant', () => {
  beforeAll(async () => {
    const port = await portLibre();
    base = `http://localhost:${port}`;
    dist = await construireWeb('navigation-pressee', projetWeb(SOURCE()));
    api = createServer((req, res) => {
      const chemin = new URL(req.url!, base).pathname;
      if (chemin.startsWith('/api/')) {
        demandes.push(chemin);
        res.writeHead(404, { 'content-type': 'application/json' });
        return res.end('{}');
      }
      const fichier = [join(dist, chemin), join(dist, chemin, 'index.html'), join(dist, `${chemin}.html`)].find((f) => existsSync(f) && statSync(f).isFile()) ?? join(dist, '404.html');
      res.writeHead(200, { 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream' });
      return res.end(readFileSync(fichier));
    });
    await new Promise<void>((pret) => api.listen(port, 'localhost', pret));
    navigateur = await chromium();
  }, 300_000);
  beforeEach(() => { demandes = []; });
  afterAll(async () => { await navigateur?.close(); api?.closeAllConnections(); api?.close(); });

  /** « lent » : la transition du navigateur n'appelle le changement de page qu'après un temps, comme sur une machine chargée. */
  const ouvrir = async (lent: number) => {
    const c = await navigateur.newContext(), p = await c.newPage(), erreurs: string[] = [];
    p.on('pageerror', (e: Error) => erreurs.push(e.message));
    if (lent) await p.addInitScript((ms: number) => {
      (document as any).startViewTransition = (changer: () => void) => {
        const fini = new Promise<void>((bon, rate) => setTimeout(() => { try { changer(); bon(); } catch (e) { rate(e); } }, ms));
        return { updateCallbackDone: fini, ready: fini, finished: fini };
      };
    }, lent);
    return { c, p, erreurs };
  };
  const toucher = (p: any, nom: string) => p.evaluate((n: string) => ([...document.querySelectorAll('main a')].find((a) => a.textContent === n) as HTMLElement).click(), nom);
  const etat = (p: any): Promise<string> => p.evaluate(() => `${location.pathname.replace(/\/$/, '')}${location.search} ${(document.querySelector('main h1') as HTMLElement).innerText}`);
  /** Le code des pages déjà là : seule la transition sépare le toucher de la page. */
  const preparer = async (p: any) => { for (const n of ['Serveurs', 'Aide', 'Accueil', 'Problème']) { await toucher(p, n); await pause(500); } };

  it('revenir en arrière pendant qu’une page s’ouvre : elle ne lit pas l’identifiant de l’autre', async () => {
    const { c, p } = await ouvrir(350);
    await p.goto(`${base}/`);
    await preparer(p);
    expect(await etat(p)).toBe('/probleme?id=42 Problème 42');
    await toucher(p, 'Serveurs');
    await pause(120);
    await p.evaluate(() => history.back());
    await pause(1500);
    expect(demandes).toEqual([]);
    const fin = await etat(p);
    expect(['/probleme?id=42 Problème 42', ' Accueil']).toContain(fin);
    await c.close();
  }, 60_000);

  it('deux liens touchés coup sur coup : la dernière page gagne, avec son adresse, et « revenir » rend celle d’avant', async () => {
    const { c, p, erreurs } = await ouvrir(200);
    await p.goto(`${base}/`);
    await preparer(p);
    await toucher(p, 'Serveurs');
    await pause(60);
    await toucher(p, 'Aide');
    await pause(1200);
    expect(await etat(p)).toBe('/aide Aide');
    await p.evaluate(() => history.back());
    await pause(1200);
    expect(await etat(p)).toBe('/probleme?id=42 Problème 42');
    expect(erreurs).toEqual([]);
    await c.close();
  }, 60_000);

  it('une transition coupée par la suivante n’est pas une erreur de l’application', async () => {
    const { c, p, erreurs } = await ouvrir(0);
    await p.goto(`${base}/`);
    await preparer(p);
    for (const ecart of [0, 4, 8, 12, 16, 20, 25, 32, 45, 60]) {
      await p.evaluate((ms: number) => new Promise<void>((fin) => {
        const suivre = (n: string) => ([...document.querySelectorAll('main a')].find((a) => a.textContent === n) as HTMLElement | undefined)?.click();
        suivre('Serveurs');
        setTimeout(() => { suivre('Aide'); setTimeout(() => { history.back(); setTimeout(fin, 400); }, ms); }, ms);
      }), ecart);
    }
    await pause(900);
    expect(erreurs).toEqual([]);
    await c.close();
  }, 60_000);

  it('sans réseau, une page jamais ouverte ne remplace pas l’application par l’erreur du navigateur ; « Réessayer » l’ouvre au retour', async () => {
    const { c, p, erreurs } = await ouvrir(0);
    await p.goto(`${base}/`);
    await c.setOffline(true);
    await toucher(p, 'Aide');
    await pause(900);
    expect(await etat(p)).toBe(' Accueil');
    expect(await p.locator('.humalis-message').innerText()).toContain("n'a pas répondu");
    await c.setOffline(false);
    await p.locator('.humalis-message').getByRole('button', { name: 'Réessayer' }).click();
    await pause(900);
    expect(await etat(p)).toBe('/aide Aide');
    expect(erreurs).toEqual([]);
    await c.close();
  }, 60_000);

  it('le site a changé de version : le lien recharge la page, il ne reste pas sans effet', async () => {
    const { c, p } = await ouvrir(0);
    await p.goto(`${base}/`);
    let avant = 1;
    // Le code d'avant n'est plus là : le premier appel tombe sur un 404, le rechargement trouve la page neuve.
    await p.route('**/aide/index.html', (q: any) => (avant-- > 0 ? q.fulfill({ status: 404, body: 'non' }) : q.continue()));
    await toucher(p, 'Aide');
    await pause(1500);
    expect(await etat(p)).toBe('/aide Aide');
    await c.close();
  }, 60_000);
});
