import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { installerSiBesoin } from './aide-installation.js';

const URL_POSTGRES = process.env.HUMALIS_ADRESSE_TEST_PG ?? 'postgres://localhost:5432/humalis_adresses_test';

describe('preuve PostgreSQL — adresses exactes, enveloppes et quand on recoit', () => {
  it.skipIf(!process.env.HUMALIS_ADRESSE_TEST_PG)(
    'lance un vrai serveur produit contre des tables creees a la main dans humalis_adresses_test',
    () => {
      const source = `serveur "commerce" :
    roles gerant
    donnee commande par boutique :
        total : nombre
    donnee trace :
        titre : texte
    route "commandes" a l'adresse "/shops/:boutique/orders" :
        seul gerant peut lire commande
        seul gerant peut modifier commande
        repondre dans "orders" et "order"
    route "traces" a l'adresse "/v1/traces" :
        seul gerant peut lire trace
    quand on recoit POST "/v1/envoi" avec titre : texte :
        tout le monde peut l'appeler
        si titre est "doublon" :
            refuser 409 "Deja recu"
        creer trace avec titre = titre
        repondre 202 avec fiche avec recu vrai et titre titre
    quand on recoit POST "/v1/fermee" :
        repondre 200 avec fiche avec ok vrai
`;
      const { application, diagnostics } = compiler(source);
      expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const serveur = application!.serveurs[0]!;
      const dossier = join(tmpdir(), 'humalis-adresses-postgres-preuve');
      rmSync(join(dossier, 'src'), { recursive: true, force: true });
      rmSync(join(dossier, 'dist'), { recursive: true, force: true });
      for (const [chemin, contenu] of genererProjetServeur(serveur, { nom: 'commerce', source: 'commerce.humalis' })) {
        mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
        writeFileSync(join(dossier, chemin), contenu);
      }

      const scenario = `
import http from 'node:http';
import pg from 'pg';
import { createPostgresUsersStore } from '@astratra/store-postgres';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockagePostgres } from './dist/src/humalis/stockage.js';
import { creerEnvoisPostgres } from './dist/src/humalis/envois.js';
import { creerMagasinPostgres, creerRevocationsPostgres } from './dist/src/humalis/renouvellements.js';
import { reglagesDeSession } from './dist/src/humalis/sessions.js';
import { transactionPostgres } from './dist/src/humalis/logique.js';

const pool = new pg.Pool({ connectionString: ${JSON.stringify(URL_POSTGRES)} });
pool.on('error', () => {});

// Tables créées à la main par l'essai, avec des lignes déjà présentes avant le démarrage du serveur.
await pool.query('DROP TABLE IF EXISTS humalis_commande, humalis_trace');
await pool.query('CREATE TABLE humalis_commande (id TEXT PRIMARY KEY, data JSONB NOT NULL, cree_le TIMESTAMPTZ NOT NULL DEFAULT now())');
await pool.query('CREATE TABLE humalis_trace (id TEXT PRIMARY KEY, data JSONB NOT NULL, cree_le TIMESTAMPTZ NOT NULL DEFAULT now())');
await pool.query('INSERT INTO humalis_commande (id, data) VALUES ($1, $2::jsonb)', ['cmd-init-a', JSON.stringify({ total: 120, boutique: 'shop-a' })]);
await pool.query('INSERT INTO humalis_commande (id, data) VALUES ($1, $2::jsonb)', ['cmd-init-b', JSON.stringify({ total: 350, boutique: 'shop-b' })]);

const usersStore = createPostgresUsersStore({ pool });
const mdp = await hashPassword('MotDePasse-2026!Long');
const creerOuLire = async (email, role, extra = {}) => {
  const existant = await usersStore.findByEmail(email);
  if (existant) return existant;
  return usersStore.create({ email, passwordHash: mdp, role, ...extra });
};
await creerOuLire('gerant-a@exemple.test', 'gerant', { boutique: 'shop-a' });
await creerOuLire('admin@exemple.test', 'admin');

const stockages = {
  commande: creerStockagePostgres(pool, 'humalis_commande', ['total', 'boutique']),
  trace: creerStockagePostgres(pool, 'humalis_trace', ['titre']),
};
const app = creerServeur({
  jwtSecret: 'a'.repeat(48),
  usersStore,
  stockages,
  envois: creerEnvoisPostgres(pool),
  revocations: creerRevocationsPostgres(pool),
  session: reglagesDeSession(process.env, creerMagasinPostgres(pool)),
  transaction: transactionPostgres(pool, (client) => ({
    commande: creerStockagePostgres(client, 'humalis_commande', ['total', 'boutique']),
    trace: creerStockagePostgres(client, 'humalis_trace', ['titre']),
  })),
});

const srv = app.listen(0);
const port = srv.address().port;
const base = 'http://127.0.0.1:' + port;

function brutHttp(methode, cheminBrut, entetes = {}, corps = undefined) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method: methode, path: cheminBrut, headers: entetes }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        let parsed = {};
        try { parsed = data ? JSON.parse(data) : {}; } catch { parsed = { brut: data }; }
        resolve({ statut: res.statusCode, entetes: res.headers, corps: parsed });
      });
    });
    req.on('error', reject);
    if (corps !== undefined) req.write(corps);
    req.end();
  });
}

const rLogin = await fetch(base + '/auth/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'gerant-a@exemple.test', password: 'MotDePasse-2026!Long' }),
});
const setCookies = rLogin.headers.getSetCookie ? rLogin.headers.getSetCookie() : [rLogin.headers.get('set-cookie') ?? ''];
const tokenA = (await rLogin.json()).data.token;
const cookiesSession = setCookies.map((c) => c.split(';')[0]).filter(Boolean);
const rAmorce = await fetch(base + '/shops/shop-a/orders', { headers: { authorization: 'Bearer ' + tokenA } });
const setCookies2 = rAmorce.headers.getSetCookie ? rAmorce.headers.getSetCookie() : [rAmorce.headers.get('set-cookie') ?? ''];
const cookieCsrf = [...setCookies, ...setCookies2].map((c) => c.split(';')[0]).find((c) => c.startsWith('astratra_csrf=')) ?? '';
const jetonCsrf = cookieCsrf.split('=')[1] ?? '';
const jarSession = [...new Set([...cookiesSession, ...(cookieCsrf ? [cookieCsrf] : [])])].join('; ');

const listeA = await brutHttp('GET', '/shops/shop-a/orders', { authorization: 'Bearer ' + tokenA });
const croiseB = await brutHttp('GET', '/shops/shop-b/orders', { authorization: 'Bearer ' + tokenA });
const creeA = await brutHttp('POST', '/shops/shop-a/orders', { authorization: 'Bearer ' + tokenA, 'content-type': 'application/json' }, JSON.stringify({ total: 75 }));
const sqlCommandes = (await pool.query("SELECT id, data FROM humalis_commande WHERE data->>'boutique' = 'shop-a' ORDER BY id")).rows;

const envoiOk = await brutHttp('POST', '/v1/envoi', { cookie: jarSession, 'x-csrf-token': jetonCsrf, 'content-type': 'application/json' }, JSON.stringify({ titre: 'ValidePG' }));
const envoiConflit = await brutHttp('POST', '/v1/envoi', { cookie: jarSession, 'x-csrf-token': jetonCsrf, 'content-type': 'application/json' }, JSON.stringify({ titre: 'doublon' }));
const sqlTraces = (await pool.query('SELECT data FROM humalis_trace')).rows;

const sansRegle = await brutHttp('POST', '/v1/fermee', { authorization: 'Bearer ' + tokenA, 'content-type': 'application/json' }, '{}');
const sessionSansCsrf = await brutHttp('POST', '/shops/shop-a/orders', { cookie: jarSession, 'content-type': 'application/json' }, JSON.stringify({ total: 5 }));
const piegeSlash = await brutHttp('GET', '/shops/shop-a%2fshop-b/orders', { authorization: 'Bearer ' + tokenA });

await new Promise((r) => srv.close(r));
await pool.end();
console.log(JSON.stringify({
  listeA: { statut: listeA.statut, corps: listeA.corps },
  croiseB: { statut: croiseB.statut },
  creeA: { statut: creeA.statut, corps: creeA.corps },
  sqlCommandes,
  envoiOk: { statut: envoiOk.statut, corps: envoiOk.corps },
  envoiConflit: { statut: envoiConflit.statut, corps: envoiConflit.corps },
  sqlTraces,
  sansRegle: { statut: sansRegle.statut },
  sessionSansCsrf: { statut: sessionSansCsrf.statut },
  piegeSlash: { statut: piegeSlash.statut },
}));
`;

      writeFileSync(join(dossier, 'scenario.mjs'), scenario);
      installerSiBesoin(dossier);
      execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
      const resultat = JSON.parse(execFileSync('node', ['scenario.mjs'], { cwd: dossier, encoding: 'utf8' }).trim().split('\n').at(-1)!);

      expect(resultat.listeA.statut).toBe(200);
      expect(Object.keys(resultat.listeA.corps)).toEqual(['orders']);
      expect(resultat.listeA.corps.orders.map((o: { id: string; total: number }) => [o.id, o.total])).toEqual([['cmd-init-a', 120]]);
      expect(resultat.croiseB.statut).toBe(404);
      expect(resultat.creeA.statut).toBe(201);
      expect(Object.keys(resultat.creeA.corps)).toEqual(['order']);
      expect(resultat.creeA.corps.order.total).toBe(75);
      expect(resultat.creeA.corps.order.boutique).toBe('shop-a');
      expect(resultat.sqlCommandes.length).toBe(2);

      expect(resultat.envoiOk.statut).toBe(202);
      expect(resultat.envoiOk.corps).toEqual({ recu: true, titre: 'ValidePG' });
      expect(resultat.envoiConflit.statut).toBe(409);
      expect(resultat.envoiConflit.corps.erreur).toBe('Deja recu');
      expect(resultat.sqlTraces.map((r: { data: { titre: string } }) => r.data.titre)).toEqual(['ValidePG']);

      expect(resultat.sansRegle.statut).toBe(403);
      expect(resultat.sessionSansCsrf.statut).toBe(403);
      expect(resultat.piegeSlash.statut).toBe(400);
    },
    60_000,
  );
});
