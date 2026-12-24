import { execFileSync, spawnSync } from 'node:child_process';
import { beforeAll, describe, expect, it } from 'vitest';
import { jouer } from './aide-serveur-produit.js';

/**
 * Un vrai serveur produit, sur une base PostgreSQL qui a déjà ses comptes, ses sessions et ses tables, attaqué : un mot de passe volé après
 * sa réinitialisation, un jeton fermé par l'autre application, une session prolongée sans fin, le dernier gérant qu'on retire, des colonnes
 * que le programme ne nomme pas, un jeton fait pour un autre service.
 */
const BASE = process.env.HUMALIS_ESSAI_ATTAQUES ?? 'postgres://localhost:5432/humalis_revue_test';
const psql = (sql: string, base: string) => spawnSync('psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-c', sql, base], { encoding: 'utf8' });
const avecPostgres = psql('SELECT 1', BASE.replace(/\/[^/]*$/, '/postgres')).status === 0;

const SOURCE = `serveur "commerce" :
    emails
    mot de passe oublie vers "accueil"
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique dans la table "shops" :
        nom : texte dans la colonne "name"
        cree_le : date dans la colonne "created_at" au depart maintenant
    donnee membre par boutique dans la table "memberships" :
        identifiant dans les colonnes "shop_id" et "account_id"
        boutique : boutique dans la colonne "shop_id"
        compte : texte dans la colonne "account_id"
        role : texte
        cree_le : date dans la colonne "created_at" au depart maintenant
    route "boutiques" a l'adresse "/boutiques" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier boutique
    route "membres" :
        ses membres peuvent lire membre
        seul gerant peut modifier membre
        seul gerant peut supprimer membre

page "accueil" :
    titre "A"
`;

const SCENARIO = () => String.raw`
import { createHmac } from 'node:crypto';
import pg from 'pg';
import stores from '@astratra/store-postgres';
import { hashPassword } from '@astratra/security';
const MDP = 'Motdepasse-2026!', NEUF = 'Autre-Solide-2026!', SECRET = 'secret-de-test-assez-long-pour-les-sessions-2026', r = {};
Object.assign(process.env, { HUMALIS_CHAMP_MOT_DE_PASSE: 'password', HUMALIS_JWT_EMETTEUR: 'commerce', HUMALIS_JWT_AUDIENCE: 'commerce', HUMALIS_TABLE_JETONS_REVOQUES: 'revoked_tokens', HUMALIS_TABLE_COMPTES_REVOQUES: 'revoked_accounts', HUMALIS_LIMITE_CONNEXION: '1000', HUMALIS_ADRESSE_SITE: 'https://commerce.essai.test' });
console.warn = () => {}; console.error = () => {};
const pool = new pg.Pool({ connectionString: ${JSON.stringify(BASE)} });
await pool.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public');
await pool.query("CREATE TABLE shops (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL UNIQUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), secret_note TEXT DEFAULT 'cachette'); CREATE TABLE memberships (shop_id UUID NOT NULL REFERENCES shops(id), account_id TEXT NOT NULL, role TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (shop_id, account_id)); CREATE TABLE revoked_tokens (jti TEXT PRIMARY KEY, expire_le TIMESTAMPTZ NOT NULL); CREATE TABLE revoked_accounts (compte_id TEXT PRIMARY KEY, avant_le TIMESTAMPTZ NOT NULL); CREATE TABLE sessions_renouvellement (id UUID PRIMARY KEY, famille UUID NOT NULL, compte_id TEXT NOT NULL, empreinte TEXT NOT NULL UNIQUE, cree_le TIMESTAMPTZ NOT NULL, expire_le TIMESTAMPTZ NOT NULL, consomme_le TIMESTAMPTZ, revoque_le TIMESTAMPTZ)");
const { creerServeur } = await import('./dist/src/serveur.js');
const { comptesExistants, creerStockageTable, lireTablesExistantes, verifierLesSessions } = await import('./dist/src/humalis/tables.js');
const { creerRevocationsPostgres, creerMagasinPostgres } = await import('./dist/src/humalis/renouvellements.js');
const { creerRenouvellement, reglagesDeSession } = await import('./dist/src/humalis/sessions.js');
const { creerMagasinJetons } = await import('./dist/src/humalis/comptes.js');
const { readFileSync } = await import('node:fs');
const TABLES = new Function('return ' + /const TABLES_EXISTANTES = (\{[\s\S]*?\n\});/.exec(readFileSync('dist/src/demarrer.js', 'utf8'))[1])();
await lireTablesExistantes(pool, Object.values(TABLES));

const brut = stores.createPostgresUsersStore({ pool }), usersStore = comptesExistants(brut), ids = {};
for (const nom of ['awa', 'ben', 'eva']) ids[nom] = String((await brut.create({ email: nom + '@essai.test', role: 'membre', password: await hashPassword(MDP) })).id);
const courriels = [], emails = { pret: () => true, envoyer: async (m) => { courriels.push(m); return true; } };
const stockages = Object.fromEntries(Object.entries(TABLES).map(([n, d]) => [n, creerStockageTable(pool, d)]));
const transaction = async (corps) => { const c = await pool.connect(); try { await c.query('BEGIN'); const x = await corps(Object.fromEntries(Object.entries(TABLES).map(([n, d]) => [n, creerStockageTable(c, d)]))); await c.query('COMMIT'); return x; } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); } };
const revocations = creerRevocationsPostgres(pool);
const app = creerServeur({ jwtSecret: SECRET, usersStore, stockages, transaction, revocations, emails, jetons: creerMagasinJetons(null), session: reglagesDeSession({}, creerMagasinPostgres(pool)) });
const http = (app.listen ? app : app.app).listen(0, '127.0.0.1'); await new Promise((ok) => http.once('listening', ok));
const base = 'http://127.0.0.1:' + http.address().port;
const q = async (m, chemin, corps, jeton) => { const x = await fetch(base + chemin, { method: m, headers: { 'content-type': 'application/json', 'x-humalis-mobile': '1', ...(jeton ? { authorization: 'Bearer ' + jeton } : {}) }, body: corps === undefined ? undefined : JSON.stringify(corps) }); return { statut: x.status, corps: await x.json().catch(() => null) }; };
const entrer = (nom, mdp = MDP) => q('POST', '/auth/login', { email: nom + '@essai.test', password: mdp });
const jeton = async (nom, mdp) => (await entrer(nom, mdp)).corps.data.token;

// ─── Un mot de passe volé, puis réinitialisé par sa vraie personne ───
r.avant = (await entrer('awa')).statut;
await q('POST', '/auth/forgot-password', { email: 'awa@essai.test' });
const lien = /#jeton=([0-9a-f]+)/.exec(courriels.at(-1)?.texte ?? '')?.[1];
r.reinitialise = [Boolean(lien), (await q('POST', '/auth/reset-password', { token: lien, password: NEUF })).statut];
await new Promise((ok) => setTimeout(ok, 1100));
r.apresOubli = { ancien: (await entrer('awa')).statut, neuf: (await entrer('awa', NEUF)).statut };
const ben = await jeton('ben');
r.change = (await q('POST', '/auth/mot-de-passe', { actuel: MDP, nouveau: NEUF }, ben)).statut;
await new Promise((ok) => setTimeout(ok, 1100));
r.apresChangement = { ancien: (await entrer('ben')).statut, neuf: (await entrer('ben', NEUF)).statut };

// ─── Un jeton fermé par l'autre application, et un réglage mal écrit ───
await pool.query("INSERT INTO revoked_tokens VALUES ('vole', now() + interval '1 hour')");
r.ferme = await revocations.isRevoked('vole');
r.reglages = {};
for (const nom of ['public.revoked_tokens', 'revoked-tokens', 'revoked_token']) {
  process.env.HUMALIS_TABLE_JETONS_REVOQUES = nom;
  r.reglages[nom] = [await (async () => creerRevocationsPostgres(pool).isRevoked('vole'))().then((x) => (x ? 'fermé' : 'ACCEPTÉ'), () => 'refus'), await verifierLesSessions(pool).then(() => 'démarre', () => 'ne démarre pas')];
}
process.env.HUMALIS_TABLE_JETONS_REVOQUES = 'revoked_tokens';
r.demarre = await verifierLesSessions(pool).then(() => 'oui', (e) => e.message);
r.tables = (await pool.query("SELECT string_agg(table_name, ' ' ORDER BY table_name) AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_name ~ 'ferme|revoked'")).rows[0].t;

// ─── Une session reprise chaque jour ne dépasse jamais trente jours, même après le ménage ───
let jours = 0; const depart = Date.now(), horloge = () => depart + jours * 86_400_000;
const service = creerRenouvellement({ ...reglagesDeSession({}, creerMagasinPostgres(pool)), horloge });
let suite = (await service.issue({ userId: ids.eva })).token;
for (jours = 1; jours <= 60; jours++) { await service.prune(); try { suite = (await service.rotate(suite)).token; } catch { break; } }
r.jours = jours;

// ─── Le dernier gérant, et les colonnes qu'on ne nomme pas ───
const eva = await jeton('eva');
r.enTrop = [];
for (const plus of [{ secret_note: 'volée' }, { created_at: '1999-01-01' }, { cree_le: '1999-01-01' }, { id: '00000000-0000-4000-8000-000000000001' }]) r.enTrop.push((await q('POST', '/boutiques', { nom: 'Atelier ' + Object.keys(plus)[0], ...plus }, eva)).statut);
r.volees = Number((await pool.query("SELECT count(*) AS n FROM shops WHERE secret_note = 'volée' OR created_at < '2020-01-01' OR id = '00000000-0000-4000-8000-000000000001'")).rows[0].n);
const cree = await q('POST', '/boutiques', { nom: 'Atelier' }, eva);
const shop = (await pool.query("SELECT * FROM shops WHERE name = 'Atelier'")).rows[0];
r.creation = [cree.statut, JSON.stringify(cree.corps).includes('cachette')];
const seule = async () => (await pool.query('SELECT role FROM memberships WHERE shop_id = $1', [shop.id])).rows.map((l) => l.role).join(' ');
r.dernier = {};
for (const [nom, id] of [['tel quel', shop.id + '|' + ids.eva], ['majuscules', shop.id.toUpperCase() + '|' + ids.eva], ['encodé', '%2530'.replace('%25', '%') + shop.id.slice(1) + '|' + ids.eva], ['compte encodé', shop.id + '|' + '%' + ids.eva.charCodeAt(0).toString(16) + ids.eva.slice(1)]]) for (const [geste, faire] of [['modifier', (c) => q('PATCH', c, { role: 'vendeur' }, eva)], ['supprimer', (c) => q('DELETE', c, undefined, eva)]]) {
  const x = await faire('/api/membres/' + encodeURIComponent(id));
  r.dernier[geste + ', ' + nom] = [x.statut, await seule()];
  await pool.query("INSERT INTO memberships (shop_id, account_id, role) VALUES ($1, $2, 'gerant') ON CONFLICT (shop_id, account_id) DO UPDATE SET role = 'gerant'", [shop.id, ids.eva]);
}
r.pieges = {};
for (const c of ["/boutiques/' OR 1=1", '/boutiques/' + shop.id + "'--", '/boutiques?secret_note=cachette', '/boutiques?nom=x&secret_note[$ne]=1', '/api/membres/%', '/api/membres/a|b|c', '/api/membres/' + shop.id + '|' + ids.eva + '%00']) { const x = await fetch(base + (c.includes('%') ? c : encodeURI(c)), { headers: { authorization: 'Bearer ' + eva } }); const t = await x.text(); r.pieges[c.replace(shop.id, 'ID').replace(ids.eva, 'EVA')] = [x.status, /secret_note|shops|memberships|syntax|cachette/.test(t)]; }
const double = await q('POST', '/boutiques', { nom: 'Atelier' }, eva);
r.double = [double.statut, /name|shops|key|constraint/i.test(JSON.stringify(double.corps))];

// ─── Des jetons signés avec le même secret, pour un autre service ───
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), t = Math.floor(Date.now() / 1000);
const signer = (plus, tete = { alg: 'HS256', typ: 'JWT' }) => { const c = b64(tete) + '.' + b64({ id: ids.eva, email: 'eva@essai.test', role: 'membre', jti: 'x' + Math.random(), iat: t, exp: t + 600, ...plus }); return c + '.' + createHmac('sha256', SECRET).update(c).digest('base64url'); };
r.jetons = {};
for (const [nom, j] of [['le bon', signer({ iss: 'commerce', aud: 'commerce' })], ['autre émetteur', signer({ iss: 'autre', aud: 'commerce' })], ['autre audience', signer({ iss: 'commerce', aud: 'autre' })], ['sans rien', signer({})], ['fermé ailleurs', signer({ iss: 'commerce', aud: 'commerce', jti: 'vole' })]]) r.jetons[nom] = (await q('GET', '/boutiques', undefined, j)).statut;
console.log(JSON.stringify(r));
process.exit(0);
`;

describe.skipIf(!avecPostgres)('une base qui existe déjà, attaquée', () => {
  let r: any;
  beforeAll(() => {
    const nom = new URL(BASE).pathname.slice(1);
    if (psql(`SELECT 1 FROM pg_database WHERE datname = '${nom}'`, BASE.replace(/\/[^/]*$/, '/postgres')).stdout.trim() !== '1') execFileSync('createdb', [nom], { stdio: 'pipe' });
    r = jouer(SOURCE, 'attaques-tables', SCENARIO, 'memoire');
  }, 240_000);
  it('un mot de passe réinitialisé ou changé remplace l’ancien, quel que soit le champ où la base le garde', () => {
    expect([r.avant, r.reinitialise]).toEqual([200, [true, 200]]);
    expect(r.apresOubli).toEqual({ ancien: 401, neuf: 200 });
    expect(r.change).toBe(200);
    expect(r.apresChangement).toEqual({ ancien: 401, neuf: 200 });
  });
  it('un nom de table mal écrit arrête le serveur, au lieu d’oublier les jetons fermés', () => {
    expect(r.ferme).toBe(true);
    for (const [nom, x] of Object.entries(r.reglages)) expect([nom, x]).toEqual([nom, ['refus', 'ne démarre pas']]);
    expect(r.demarre).toBe('oui');
    expect(r.tables).toBe('revoked_accounts revoked_tokens');
  });
  it('une session finit trente jours après la connexion, même reprise chaque jour', () => expect(r.jours).toBeLessThanOrEqual(31));
  it('le dernier gérant reste, comment qu’on écrive son identifiant', () => {
    for (const [nom, [statut, reste]] of Object.entries(r.dernier as Record<string, [number, string]>)) expect([nom, statut >= 400, reste]).toEqual([nom, true, 'gerant']);
  });
  it('une colonne que le programme ne nomme pas ne s’écrit pas, ne se lit pas et ne se devine pas', () => {
    expect(r.volees).toBe(0);
    expect(r.creation).toEqual([201, false]);
    for (const [nom, [statut, fuite]] of Object.entries(r.pieges as Record<string, [number, boolean]>)) expect([nom, statut < 500, fuite]).toEqual([nom, true, false]);
    expect(r.double).toEqual([409, false]);
  });
  it('un jeton fait pour un autre service, ou fermé ailleurs, n’ouvre rien', () => {
    expect(r.jetons).toEqual({ 'le bon': 200, 'autre émetteur': 401, 'autre audience': 401, 'sans rien': 401, 'fermé ailleurs': 401 });
  });
});
