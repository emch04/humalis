import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { installerSiBesoin } from './aide-installation.js';

/**
 * Un vrai serveur produit devant des tables créées à la main, comme celles d'une application déjà en service. Se joue quand
 * HUMALIS_ESSAI_POSTGRES donne un PostgreSQL où créer une base (postgres://localhost/postgres) : la base est neuve, puis effacée.
 */
const ADMIN = process.env.HUMALIS_ESSAI_POSTGRES;
const NOM = `humalis_tables_${process.pid}`;
const PORT = 20000 + (process.pid % 20000);
const ADRESSE = `http://127.0.0.1:${PORT}`;
const DOSSIER = join(tmpdir(), 'humalis-tables-existantes');
const A = '00000000-0000-4000-8000-00000000000a', B = '00000000-0000-4000-8000-00000000000b';
const ID = { a: '00000000-0000-4000-8000-0000000000a1', b: '00000000-0000-4000-8000-0000000000b1' };

const PROGRAMME = `serveur "commerce" :
    roles gerant
    donnee boutique dans la table "shops" :
        nom : texte dans la colonne "name"
        creeLe : date dans la colonne "created_at" au depart maintenant
    donnee commande par boutique dans la table "public.orders" :
        identifiant dans la colonne "order_id"
        boutique : boutique dans la colonne "shop_id"
        total : nombre
        statut : texte dans la colonne "state" au depart "ouverte"
        creeLe : date dans la colonne "created_at" au depart maintenant
    route "commandes" :
        seul gerant peut lire commande
        seul gerant peut creer commande
        seul gerant peut modifier commande
        seul gerant peut supprimer commande
        seul gerant peut faire "rembourser" sur commande :
            si commande.statut est egal a "remboursee" :
                refuser "Déjà remboursée"
            changer commande.statut par "remboursee"
            creer commande avec total = 0 - commande.total
        seul gerant peut faire "retirer" sur commande avec montant : nombre :
            changer commande.total par commande.total - montant
            si commande.total est inferieur a 0 :
                refuser "Montant trop élevé"
        seul gerant peut lire "resume" de commande ou total est superieur a 0 :
            calcul recette = somme de total
            calcul combien = nombre de commande
            regroupe par statut
`;

const SCHEMA = `
CREATE TABLE shops (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), secret_note TEXT);
CREATE TABLE orders (order_id BIGSERIAL PRIMARY KEY, shop_id UUID NOT NULL REFERENCES shops(id), total NUMERIC(10,2) NOT NULL CHECK (total < 100000), state TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL, marge_interne INT);
CREATE INDEX orders_shop ON orders (shop_id);
INSERT INTO shops (id, name, secret_note) VALUES ('${A}', 'Boutique A', 'ne pas montrer'), ('${B}', 'Boutique B', 'ne pas montrer');
INSERT INTO orders (shop_id, total, state, created_at, marge_interne) VALUES ('${A}', 10.50, 'ouverte', '2026-01-01', 60), ('${A}', 20, 'payee', '2026-01-02', 61), ('${B}', 99, 'ouverte', '2026-01-03', 62);`;

const psql = (sql: string, base = NOM) => execFileSync('psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-c', sql, adresseDe(base)], { encoding: 'utf8' }).trim();
const adresseDe = (base: string) => { const u = new URL(ADMIN!); u.pathname = `/${base}`; return u.href; };

describe.runIf(ADMIN)('un serveur produit devant des tables qui existent déjà', () => {
  let serveur: ChildProcess | undefined, sorties = '';
  const produire = (programme: string) => {
    const { application, diagnostics } = compiler(programme);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const d of ['src', 'dist']) rmSync(join(DOSSIER, d), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'commerce', source: 'commerce.humalis' })) {
      mkdirSync(dirname(join(DOSSIER, chemin)), { recursive: true });
      writeFileSync(join(DOSSIER, chemin), contenu);
    }
    installerSiBesoin(DOSSIER);
    execFileSync('npx', ['tsc'], { cwd: DOSSIER, stdio: 'pipe' });
  };
  const env = { ...process.env, NODE_ENV: 'test', DATABASE_URL: '', JWT_SECRET: 'secret-de-test-assez-long-pour-les-sessions', PORT: String(PORT), HUMALIS_ECOUTE: '127.0.0.1', HUMALIS_ADMIN_EMAIL: 'admin@essai.test', HUMALIS_ADMIN_MOT_DE_PASSE: 'Essai-Solide-2026!', HUMALIS_LIMITE_CONNEXION: '1000', HUMALIS_LIMITE_API: '100000' };
  const demarrer = () => { env.DATABASE_URL = adresseDe(NOM); return spawn('node', ['dist/src/demarrer.js'], { cwd: DOSSIER, env }); };
  const jetons: Record<string, string> = {};
  const appel = async (qui: string, methode: string, chemin: string, corps?: unknown) => {
    const r = await fetch(ADRESSE + chemin, { method: methode, headers: { 'content-type': 'application/json', ...(jetons[qui] ? { authorization: `Bearer ${jetons[qui]}` } : {}) }, ...(corps === undefined ? {} : { body: JSON.stringify(corps) }) });
    return { statut: r.status, corps: await r.json().catch(() => null) as never as Record<string, unknown> & Record<string, unknown>[] };
  };

  beforeAll(async () => {
    psql(`CREATE DATABASE ${NOM}`, new URL(ADMIN!).pathname.slice(1));
    psql(SCHEMA);
    produire(PROGRAMME);
    serveur = demarrer();
    for (const flux of [serveur.stdout!, serveur.stderr!]) flux.on('data', (m: Buffer) => { sorties += m.toString(); });
    for (let i = 0; i < 100 && !sorties.includes('prêt'); i++) await new Promise((f) => setTimeout(f, 100));
    expect(sorties).toContain('prêt');
    const connecter = async (email: string) => (await appel('', 'POST', '/auth/login', { email, password: 'Essai-Solide-2026!' })).corps as never as { data: { token: string } };
    jetons.admin = (await connecter('admin@essai.test')).data.token;
    // Deux gérants, chacun dans sa boutique : le même mot de passe que l'administrateur.
    for (const [qui, boutique] of [['a', A], ['b', B]] as const) {
      psql(`INSERT INTO astratra_users (id, email, role, data) SELECT '${ID[qui]}', '${qui}@essai.test', 'gerant', data || '{"id":"${ID[qui]}","email":"${qui}@essai.test","role":"gerant","boutique":"${boutique}"}'::jsonb FROM astratra_users WHERE email = 'admin@essai.test'`);
      jetons[qui] = (await connecter(`${qui}@essai.test`)).data.token;
    }
  }, 180_000);

  afterAll(() => {
    serveur?.kill();
    try { psql(`DROP DATABASE IF EXISTS ${NOM} WITH (FORCE)`, new URL(ADMIN!).pathname.slice(1)); } catch { /* la base part avec le serveur d'essai */ }
  });

  it('ne lit que sa boutique, dans l’ordre de création, et ne montre jamais une colonne que le programme ne nomme pas', async () => {
    const r = await appel('a', 'GET', '/api/commandes');
    expect(r.statut).toBe(200);
    expect(r.corps.map((c) => [c.id, c.total, c.statut])).toEqual([['1', 10.5, 'ouverte'], ['2', 20, 'payee']]);
    expect(JSON.stringify(r.corps)).not.toMatch(/marge|secret|shop_id|60/);
  });

  it('la fiche d’une autre boutique est introuvable : lire, modifier, supprimer, agir', async () => {
    for (const [methode, chemin, corps] of [['GET', '/api/commandes/3'], ['PUT', '/api/commandes/3', { total: 1 }], ['DELETE', '/api/commandes/3'], ['PATCH', '/api/commandes/faire/rembourser/3', {}]] as const) {
      expect([methode, (await appel('a', methode, chemin, corps)).statut]).toEqual([methode, 404]);
    }
    expect(psql('SELECT total, state FROM orders WHERE order_id = 3')).toBe('99.00|ouverte');
  });

  it('crée dans la boutique de la personne, jamais dans celle qu’elle envoie ; la base donne le numéro et garde son type', async () => {
    const r = await appel('a', 'POST', '/api/commandes', { total: 12.25, boutique: B, statut: 'payee', marge_interne: 1, shop_id: B, id: 999 });
    if (r.statut === 201) {
      expect(psql(`SELECT shop_id, total, state, marge_interne IS NULL FROM orders WHERE order_id = ${Number(r.corps.id)}`)).toBe(`${A}|12.25|ouverte|t`);
    } else expect(r.statut).toBe(400);
    const juste = await appel('a', 'POST', '/api/commandes', { total: 7 });
    expect(juste.statut).toBe(201);
    expect(juste.corps).toMatchObject({ total: 7, statut: 'ouverte' });
    expect(psql(`SELECT shop_id FROM orders WHERE order_id = ${Number(juste.corps.id)}`)).toBe(A);
  });

  it('identifiants et valeurs piégés : jamais une erreur de la base, jamais une autre ligne', async () => {
    for (const id of ["1' OR '1'='1", '1;DROP TABLE orders', '99999999999999999999', '1.0', ' 1', '01', '1 ', 'abc', '%00', '-1']) {
      expect([id, (await appel('a', 'GET', `/api/commandes/${id === '%00' ? id : encodeURIComponent(id)}`)).statut >= 400]).toEqual([id, true]);
      expect((await appel('a', 'GET', `/api/commandes/${id === '%00' ? id : encodeURIComponent(id)}`)).statut).toBeLessThan(500);
    }
    // Refusée par une contrainte de la base (CHECK) : dit sans citer ni la contrainte ni la colonne.
    const refus = await appel('a', 'POST', '/api/commandes', { total: 5_000_000 });
    expect(refus.statut).toBe(400);
    expect(JSON.stringify(refus.corps)).not.toMatch(/orders|check|constraint|numeric/i);
    expect(psql('SELECT count(*) > 3 FROM orders')).toBe('t');
  });

  it('une action fait tout ou rien, dans une seule transaction', async () => {
    const avant = psql(`SELECT count(*) FROM orders WHERE shop_id = '${A}'`);
    expect((await appel('a', 'PATCH', '/api/commandes/faire/retirer/1', { montant: 50 })).statut).toBeGreaterThanOrEqual(400);
    expect(psql('SELECT total FROM orders WHERE order_id = 1')).toBe('10.50');
    const r = await appel('a', 'PATCH', '/api/commandes/faire/rembourser/1', {});
    expect(r.statut).toBeLessThan(300);
    expect(psql('SELECT state FROM orders WHERE order_id = 1')).toBe('remboursee');
    expect(Number(psql(`SELECT count(*) FROM orders WHERE shop_id = '${A}'`))).toBe(Number(avant) + 1);
    expect((await appel('a', 'PATCH', '/api/commandes/faire/rembourser/1', {})).statut).toBeGreaterThanOrEqual(400);
  });

  it('deux gestes en même temps ne se perdent pas', async () => {
    const retraits = await Promise.all(Array.from({ length: 6 }, () => appel('a', 'PATCH', '/api/commandes/faire/retirer/2', { montant: 3 })));
    expect(retraits.map((r) => r.statut < 300)).toEqual(Array(6).fill(true));
    expect(psql('SELECT total FROM orders WHERE order_id = 2')).toBe('2.00');
  });

  it('un résumé se calcule sur sa boutique', async () => {
    const r = await appel('b', 'GET', '/api/commandes/resume');
    expect(r.corps).toEqual([{ statut: 'ouverte', recette: 99, combien: 1 }]);
  });

  it('n’a rien créé ni changé dans les tables existantes', () => {
    expect(psql(`SELECT string_agg(column_name || ':' || udt_name, ',' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_name = 'orders'`)).toBe('order_id:int8,shop_id:uuid,total:numeric,state:text,created_at:timestamptz,marge_interne:int4');
    expect(psql(`SELECT string_agg(indexname, ',' ORDER BY indexname) FROM pg_indexes WHERE tablename = 'orders'`)).toBe('orders_pkey,orders_shop');
    expect(psql(`SELECT count(*) FROM information_schema.tables WHERE table_name LIKE 'humalis_commande%' OR table_name LIKE 'humalis_boutique%'`)).toBe('0');
  });

  it('refuse de démarrer devant une table qui ne convient pas, en nommant tout ce qui manque et la ligne du programme', async () => {
    serveur!.kill();
    psql('ALTER TABLE orders RENAME COLUMN state TO etat');
    psql('ALTER TABLE shops ALTER COLUMN name TYPE JSONB USING to_jsonb(name)');
    const essai = demarrer();
    let dit = '';
    for (const flux of [essai.stdout!, essai.stderr!]) flux.on('data', (m: Buffer) => { dit += m.toString(); });
    const code = await new Promise<number | null>((f) => { essai.on('exit', f); setTimeout(() => { essai.kill(); }, 8000); });
    expect(code).toBe(1);
    expect(dit).toContain('la colonne « state » n\'existe pas dans la table « public.orders » (champ statut de commande, ligne 10).');
    expect(dit).toContain('la colonne « name » de la table « shops » est de type jsonb');
    expect(dit).not.toContain('prêt');
  }, 20_000);
});
