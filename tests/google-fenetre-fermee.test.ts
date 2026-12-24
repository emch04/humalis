import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { portLibre } from './api-existante/aide-web.js';
import { SANS_NAVIGATEUR, chromium, construireWeb, programme, projetWeb } from './revue-400/aide-z7.js';

/** Fermer la fenêtre de Google rendait les boutons trois minutes plus tard. Google est joué ici : rien ne sort de la machine. */
let site: Server, base = '', navigateur: any, recus: string[] = [];
const pause = (ms: number) => new Promise((fin) => setTimeout(fin, ms));
const jusqua = async (vrai: () => boolean | Promise<boolean>, ms = 7000) => { for (const fin = Date.now() + ms; Date.now() < fin; await pause(80)) if (await vrai()) return true; return false; };

describe.skipIf(SANS_NAVIGATEUR)('la fenêtre de Google', () => {
  beforeAll(async () => {
    const dist = await construireWeb('fenetre-google', projetWeb(programme('serveur "boutique" :', '>connexion google', '>donnee commande :', '>>nom : texte', '>route "commandes" :', '>>seul admin peut lire commande', '',
      'page "accueil" :', '>titre "Connexion"', '>variable etat = "prêt"', '>texte "État {etat}"', '>bouton "Continuer avec Google"', '>quand l\'utilisateur clique sur "Continuer avec Google" :', '>>changer etat par "attente"', '>>essayer :', '>>>se connecter avec google', '>>>changer etat par "entré"', '>>si erreur :', '>>>changer etat par raison')));
    const port = await portLibre();
    base = `http://localhost:${port}`;
    site = createServer((req, res) => {
      const chemin = new URL(req.url!, base).pathname;
      req.resume().on('end', () => {
        const repondre = (s: number, d: unknown) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(d)); };
        if (chemin === '/auth/google') { if (req.method === 'POST') recus.push('POST'); return repondre(200, req.method === 'POST' ? { data: {} } : { clientId: 'essai.apps' }); }
        if (chemin === '/auth/me') return recus.length ? repondre(200, { data: { id: 'a' } }) : repondre(401, {});
        if (chemin.startsWith('/auth/') || chemin.startsWith('/api/')) return repondre(401, {});
        const f = [join(dist, chemin), join(dist, chemin, 'index.html')].find((x) => existsSync(x) && statSync(x).isFile());
        res.writeHead(f ? 200 : 404, { 'content-type': ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' } as Record<string, string>)[extname(f ?? '')] ?? 'text/plain' });
        res.end(f ? readFileSync(f) : '');
      });
    });
    await new Promise<void>((pret) => site.listen(port, 'localhost', pret));
    navigateur = await chromium();
  }, 200_000);
  afterAll(async () => { await navigateur?.close(); site?.closeAllConnections(); site?.close(); });

  it('fermée, la connexion s’arrête aussitôt ; restée ouverte, elle attend et aboutit', async () => {
    const c = await navigateur.newContext();
    await c.route((u: URL) => u.hostname !== 'localhost', (r: any) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>Google</title>' }));
    const p = await c.newPage();
    const etat = (): Promise<string> => p.evaluate(() => /État (.*)/.exec(document.body.innerText)?.[1] ?? '');
    const ouvrir = async () => { const [f] = await Promise.all([c.waitForEvent('page'), p.getByRole('button', { name: 'Continuer avec Google' }).click()]); await f.waitForLoadState(); return f; };
    await p.goto(`${base}/`);
    await (await ouvrir()).close();
    expect(await jusqua(async () => (await etat()).includes('annulée'))).toBe(true);
    const fenetre = await ouvrir();
    await pause(3500);
    expect(await etat()).toBe('attente');
    const envoi = new URL(fenetre.url()).searchParams.get('state');
    await p.evaluate((etat: string) => { new BroadcastChannel('humalis-google').postMessage({ etat, idToken: 'jeton' }); }, envoi);
    expect(await jusqua(async () => (await etat()) === 'entré')).toBe(true);
    expect(recus).toEqual(['POST']);
    await c.close();
  }, 40_000);
});
