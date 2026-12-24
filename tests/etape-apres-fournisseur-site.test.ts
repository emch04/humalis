import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { portLibre } from './api-existante/aide-web.js';
import { SANS_NAVIGATEUR, chromium, construireWeb, programme, projetWeb } from './revue-400/aide-z7.js';

/** Le vrai site produit, dans un navigateur : après Google ou Apple (joués ici), la fenêtre du code s'ouvre, et rien n'est lu avant elle. */
let site: Server, base = '', navigateur: any, recus: Record<string, unknown>[] = [], ouverte = false;
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const APPLE = 'window.AppleID = { auth: { init: (o) => { window.__o = o; }, signIn: async () => ({ authorization: { state: window.__o.state, id_token: "jeton-apple" } }) } };';

describe.skipIf(SANS_NAVIGATEUR)('la fenêtre du code après Google ou Apple', () => {
  beforeAll(async () => {
    const entrer = (nom: string, phrase: string) => [`>bouton "${nom}"`, `>quand l'utilisateur clique sur "${nom}" :`, '>>essayer :', `>>>${phrase}`, '>>>changer etat par "entré"', '>>si erreur :', '>>>changer etat par raison'];
    const dist = await construireWeb('etape-fournisseur', projetWeb(programme('serveur "boutique" :', '>emails', '>connexion google', '>connexion apple', '>double authentification par email', '>appareils de confiance pendant 30 jours', '>donnee commande :', '>>nom : texte', '>route "commandes" :', '>>connecte peut lire commande', '',
      'page "accueil" :', '>titre "Connexion"', '>variable etat = "prêt"', '>texte "État {etat}"', '>si utilisateur est connecte :', '>>texte "Bonjour"', ...entrer('Avec Google', 'se connecter avec google'), ...entrer('Avec Apple', 'se connecter avec apple'))));
    const port = await portLibre();
    base = `http://localhost:${port}`;
    site = createServer((req, res) => {
      const chemin = new URL(req.url!, base).pathname;
      let corps = '';
      req.on('data', (m) => { corps += m; }).on('end', () => {
        const repondre = (s: number, d: unknown) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(d)); };
        if (chemin === '/auth/google' || chemin === '/auth/apple') {
          if (req.method === 'GET') return repondre(200, { clientId: 'essai.apps' });
          recus.push(JSON.parse(corps));
          return repondre(200, { data: { etape: 'code', jeton: 'etape-a', moyens: [{ moyen: 'email', indice: 'a…@exemple.cd' }], confiance: 30 } });
        }
        if (chemin === '/auth/double/verifier') { const lu = JSON.parse(corps); recus.push(lu); if (lu.code !== '123456') return repondre(401, { erreur: 'ce code est incorrect' }); ouverte = true; return repondre(200, { data: {} }); }
        if (chemin === '/auth/me') return ouverte ? repondre(200, { data: { id: 'a' } }) : repondre(401, {});
        if (chemin.startsWith('/auth/') || chemin.startsWith('/api/')) return repondre(401, {});
        const f = [join(dist, chemin), join(dist, chemin, 'index.html')].find((x) => existsSync(x) && statSync(x).isFile());
        res.writeHead(f ? 200 : 404, { 'content-type': TYPES[extname(f ?? '')] ?? 'text/plain' });
        res.end(f ? readFileSync(f) : '');
      });
    });
    await new Promise<void>((pret) => site.listen(port, 'localhost', pret));
    navigateur = await chromium();
  }, 200_000);
  afterAll(async () => { await navigateur?.close(); site?.closeAllConnections(); site?.close(); });

  it.each(['Google', 'Apple'])('%s', async (nom) => {
    recus = []; ouverte = false;
    const c = await navigateur.newContext();
    await c.route((u: URL) => u.hostname !== 'localhost', (r: any) => r.fulfill(r.request().url().includes('appleid') ? { status: 200, contentType: 'text/javascript', body: APPLE } : { status: 200, contentType: 'text/html', body: '<title>Google</title>' }));
    const p = await c.newPage();
    p.setDefaultTimeout(8000);
    const entrer = async () => {
      const bouton = p.getByRole('button', { name: `Avec ${nom}` });
      if (nom === 'Apple') return bouton.click();
      const [f] = await Promise.all([c.waitForEvent('page'), bouton.click()]);
      await f.waitForLoadState();
      const etat = new URL(f.url()).searchParams.get('state');
      await p.evaluate((e: string) => { new BroadcastChannel('humalis-google').postMessage({ etat: e, idToken: 'jeton-google' }); }, etat);
      await f.close();
    };
    await p.goto(`${base}/`);
    await entrer();
    const fenetre = p.getByRole('dialog');
    await fenetre.getByText('a…@exemple.cd').first().waitFor();
    expect(await p.getByText('Bonjour').count()).toBe(0);
    expect(recus[0]).toMatchObject({ idToken: `jeton-${nom.toLowerCase()}`, etapeCode: true });
    // Renoncer ne connecte personne, et la suite de la page ne se fait pas.
    await p.keyboard.press('Escape');
    await fenetre.waitFor({ state: 'detached' });
    expect(await p.getByText('État entré').count() + await p.getByText('Bonjour').count()).toBe(0);
    await entrer();
    await fenetre.locator('input:not([type=checkbox])').fill('000000');
    await fenetre.getByRole('button', { name: 'Vérifier' }).click();
    await fenetre.getByText('Ce code est incorrect.').waitFor();
    await fenetre.locator('input:not([type=checkbox])').fill('123456');
    await fenetre.getByRole('checkbox').check();
    await fenetre.getByRole('button', { name: 'Vérifier' }).click();
    await p.getByText('Bonjour').waitFor();
    await p.getByText('État entré').waitFor();
    expect(recus.at(-1)).toMatchObject({ jeton: 'etape-a', code: '123456', moyen: 'email', confiance: true });
    await c.close();
  }, 60_000);
});
