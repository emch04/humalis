import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, construireWeb, programme, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';

/**
 * « envoyer fichier photo vers "moi/photo" de la source "…" en corps brut » vers une route « modifier … par remplacement » :
 * l'API reçoit en PUT les octets du fichier, tels quels, avec leur type. Ni JSON, ni formulaire.
 */
describe.skipIf(SANS_NAVIGATEUR)('un fichier envoyé en corps brut, dans un navigateur', () => {
  const recus: { methode: string; type: string; octets: Buffer }[] = [];
  let api: Server;
  let site: Site;
  let nav: any;
  // Tous les octets possibles : un passage par du texte ou du JSON en changerait.
  const octets = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(Array.from({ length: 1024 }, (_, i) => i % 256))]);

  beforeAll(async () => {
    api = createServer((q, r) => {
      const morceaux: Buffer[] = [];
      q.on('data', (m: Buffer) => morceaux.push(m)).on('end', () => {
        r.setHeader('access-control-allow-origin', q.headers.origin ?? '*');
        r.setHeader('access-control-allow-credentials', 'true');
        r.setHeader('access-control-allow-methods', 'GET, PUT');
        r.setHeader('access-control-allow-headers', q.headers['access-control-request-headers'] ?? '*');
        if (q.method === 'OPTIONS') return void r.writeHead(204).end();
        recus.push({ methode: q.method!, type: String(q.headers['content-type']), octets: Buffer.concat(morceaux) });
        r.writeHead(200, { 'content-type': 'application/json' }).end('{"adresse":"moi.png"}');
      });
    });
    await new Promise<void>((ok) => api.listen(0, '127.0.0.1', ok));
    const source = programme('source "api" :', `>adresse "http://localhost:${(api.address() as AddressInfo).port}"`, '>donnee photo :', '>>adresse : texte', '>route "moi/photo" :', '>>modifier photo par remplacement', '',
      'page "accueil" :', '>titre "Profil"', '>variable choisie = rien', '>variable recu = rien', '>fichier "Choisir" dans choisie accepte images avec maximum 5 Mo', '>bouton "Envoyer"',
      '>quand l\'utilisateur clique sur "Envoyer" :', '>>envoyer fichier choisie vers "moi/photo" de la source "api" en corps brut et fichier dans recu', '>si recu est different de rien :', '>>texte "Reçu : {recu.adresse}"');
    site = await servir(await construireWeb('octets-bruts', projetWeb(source)), { entetes: false });
    nav = await chromium();
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); api?.closeAllConnections(); api?.close(); });

  it('le serveur reçoit exactement les octets du fichier', async () => {
    const page = await (await nav.newContext()).newPage();
    await page.goto(site.url);
    await page.locator('input[type=file]').setInputFiles({ name: 'moi.png', mimeType: 'image/png', buffer: octets });
    await page.getByRole('button', { name: 'Envoyer' }).click();
    await page.getByText('Reçu').waitFor({ timeout: 10_000 });
    expect(recus).toHaveLength(1);
    expect(recus[0]!.methode).toBe('PUT');
    expect(recus[0]!.type).toBe('image/png');
    expect(recus[0]!.octets.equals(octets)).toBe(true);
  }, 60_000);
});
