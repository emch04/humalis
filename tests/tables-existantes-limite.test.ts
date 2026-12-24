import { spawnSync } from 'node:child_process';
import { beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { jouer } from './aide-serveur-produit.js';

/**
 * Une base qui existe déjà : au plus trois boutiques par personne et deux par heure, et l'essai de quatorze jours écrit avec la boutique,
 * dans une table dont l'identifiant est celui de la boutique. Attaqué par des créations simultanées et par des valeurs envoyées.
 */
const ADMIN = process.env.HUMALIS_ESSAI_POSTGRES ?? 'postgres://localhost:5432/postgres';
const avecPostgres = spawnSync('psql', ['-X', '-q', '-t', '-A', '-c', 'SELECT 1', ADMIN], { encoding: 'utf8' }).status === 0;

const SOURCE = `serveur "commerce" :
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique dans la table "shops" :
        nom : texte de 1 a 40 caracteres dans la colonne "name"
        cree_le : date dans la colonne "created_at" au depart maintenant
    donnee membre par boutique dans la table "memberships" :
        identifiant dans les colonnes "shop_id" et "account_id"
        boutique : boutique dans la colonne "shop_id"
        compte : texte dans la colonne "account_id"
        role : texte
        cree_le : date dans la colonne "created_at" au depart maintenant
    donnee abonnement par boutique dans la table "plans" :
        identifiant dans la colonne "shop_id"
        boutique : boutique dans la colonne "shop_id"
        statut : texte dans la colonne "status"
        debut : date dans la colonne "trial_start"
        fin : date dans la colonne "trial_end"
    route "boutiques" a l'adresse "/boutiques" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier boutique
        quand boutique est cree :
            calcul total = nombre de membre ou compte est utilisateur.id et role est "gerant"
            calcul recentes = nombre de membre ou compte est utilisateur.id et role est "gerant" et cree_le est superieur a maintenant moins 1 heure
            si total est superieur a 3 ou recentes est superieur a 2 :
                refuser 429 "Trop de boutiques créées"
            creer abonnement avec boutique = boutique.id et statut = "essai" et debut = maintenant et fin = maintenant plus 336 heures
            si boutique.nom est "interdit" :
                refuser 422 "Ce nom est réservé"
    route "abonnements" :
        ses membres peuvent lire abonnement
        seul gerant peut modifier abonnement

page "accueil" :
    titre "A"
`;

/** Le même serveur, qui note chaque création dans « passage » et compte les passages : partir ou supprimer n'efface rien. */
const PASSAGES = SOURCE
  .replace('    route "boutiques" a', '    donnee passage dans la table "passages" :\n        compte : texte dans la colonne "account_id"\n        cree_le : date dans la colonne "created_at" au depart maintenant\n    route "boutiques" a')
  .replace('            calcul recentes = nombre de membre ou compte est utilisateur.id et role est "gerant" et', '            creer passage avec compte = utilisateur.id\n            calcul recentes = nombre de passage ou compte est utilisateur.id et');
const PIEGE = () => SCENARIO().replace(/r\.ensemble = [\s\S]*?r\.ben = ma\.statut;/, () => String.raw`
await pool.query('CREATE TABLE IF NOT EXISTS passages (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), account_id TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())');
// Créer, supprimer, recommencer, douze fois.
r.suite = [];
for (let i = 0; i < 12; i++) {
  const x = await q('POST', '/boutiques', { nom: 'T' + i }, awa); r.suite.push(x.statut);
  const mienne = (await q('GET', '/boutiques', undefined, awa)).corps[0]; if (mienne) await q('DELETE', '/boutiques/' + mienne.id, undefined, awa);
}
// Les mêmes gestes, tous ensemble, par quelqu'un d'autre ; puis les refus n'ont laissé aucun passage de trop.
r.ensemble = statuts(await Promise.all(Array.from({ length: 12 }, (_, i) => q('POST', '/boutiques', { nom: 'E' + i }, ben))));
r.passages = await n('SELECT count(*) n FROM passages');
r.restent = await n('SELECT count(*) n FROM memberships WHERE account_id = $1', [ids.awa]);`).replace("CREATE TABLE plans", "CREATE TABLE passages (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), account_id TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()); CREATE TABLE plans");

const SCENARIO = () => String.raw`
import pg from 'pg';
import stores from '@astratra/store-postgres';
import { hashPassword } from '@astratra/security';
import { readFileSync } from 'node:fs';
const nom = 'humalis_essai_limite_' + process.pid + '_' + Date.now(), r = {};
const admin = new pg.Pool({ connectionString: ${JSON.stringify(ADMIN)}, max: 1 });
await admin.query('CREATE DATABASE ' + nom);
const adresse = new URL(${JSON.stringify(ADMIN)}); adresse.pathname = '/' + nom;
const pool = new pg.Pool({ connectionString: adresse.href });
for (const b of [admin, pool]) b.on('error', () => {});
console.warn = () => {}; console.error = () => {};
await pool.query("CREATE TABLE shops (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()); CREATE TABLE memberships (shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE, account_id TEXT NOT NULL, role TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (shop_id, account_id)); CREATE TABLE plans (shop_id UUID PRIMARY KEY REFERENCES shops(id) ON DELETE CASCADE, status TEXT NOT NULL, trial_start TIMESTAMPTZ NOT NULL, trial_end TIMESTAMPTZ NOT NULL)");
const { creerServeur } = await import('./dist/src/serveur.js');
const { creerStockageTable, lireTablesExistantes } = await import('./dist/src/humalis/tables.js');
const { transactionPostgres } = await import('./dist/src/humalis/logique.js');
const TABLES = new Function('return ' + /const TABLES_EXISTANTES = (\{[\s\S]*?\n\});/.exec(readFileSync('dist/src/demarrer.js', 'utf8'))[1])();
await lireTablesExistantes(pool, Object.values(TABLES));
const usersStore = stores.createPostgresUsersStore({ pool }), ids = {};
for (const n of ['awa', 'ben']) ids[n] = String((await usersStore.create({ email: n + '@essai.test', role: 'user', passwordHash: await hashPassword('Motdepasse-2026!') })).id);
const magasins = (base) => Object.fromEntries(Object.entries(TABLES).map(([n, d]) => [n, creerStockageTable(base, d)]));
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions-2026', usersStore, stockages: magasins(pool), transaction: transactionPostgres(pool, magasins) });
const http = app.listen(0, '127.0.0.1'); await new Promise((ok) => http.once('listening', ok));
const q = async (m, chemin, corps, jeton) => { const x = await fetch('http://127.0.0.1:' + http.address().port + chemin, { method: m, headers: { 'content-type': 'application/json', 'x-humalis-mobile': '1', ...(jeton ? { authorization: 'Bearer ' + jeton } : {}) }, ...(corps === undefined ? {} : { body: JSON.stringify(corps) }) }); return { statut: x.status, corps: await x.json().catch(() => null) }; };
const jeton = async (n) => (await q('POST', '/auth/login', { email: n + '@essai.test', password: 'Motdepasse-2026!' })).corps.data.token;
const awa = await jeton('awa'), ben = await jeton('ben');
const n = async (sql, v = []) => Number((await pool.query(sql, v)).rows[0].n);
const statuts = (l) => l.map((x) => x.statut).sort().join(',');

r.ensemble = statuts(await Promise.all(Array.from({ length: 15 }, (_, i) => q('POST', '/boutiques', { nom: 'A' + i }, awa))));
r.lignes = [await n('SELECT count(*) n FROM shops'), await n('SELECT count(*) n FROM memberships'), await n('SELECT count(*) n FROM plans')];
r.quatorze = await n("SELECT count(*) n FROM plans WHERE status = 'essai' AND trial_end - trial_start BETWEEN interval '335 hours 59 minutes' AND interval '336 hours 1 minute' AND abs(extract(epoch FROM now() - trial_start)) < 60");
await pool.query("UPDATE memberships SET created_at = now() - interval '61 minutes'");
r.plusTard = statuts(await Promise.all(Array.from({ length: 5 }, (_, i) => q('POST', '/boutiques', { nom: 'B' + i }, awa))));
// Un refus après l'écriture de l'essai : ni boutique, ni place, ni abonnement.
r.interdit = await q('POST', '/boutiques', { nom: 'interdit' }, ben);
r.reste = [await n("SELECT count(*) n FROM shops WHERE name = 'interdit'"), await n('SELECT count(*) n FROM memberships WHERE account_id = $1', [ids.ben])];
// Ce que le client envoie en plus ne passe pas.
r.envoye = [];
for (const plus of [{ compte: ids.awa }, { statut: 'payant' }, { id: '00000000-0000-4000-8000-000000000001' }, { utilisateur: { id: ids.awa } }]) r.envoye.push((await q('POST', '/boutiques', { nom: 'C', ...plus }, ben)).statut >= 400 ? 'refusé' : 'ignoré');
r.chezAwa = await n('SELECT count(*) n FROM memberships WHERE account_id = $1', [ids.awa]);
const ma = (await q('POST', '/boutiques', { nom: 'Chez Ben' }, ben)), sienne = String((await pool.query('SELECT shop_id FROM memberships WHERE account_id = $1 LIMIT 1', [ids.awa])).rows[0].shop_id);
const mienne = String((await pool.query('SELECT shop_id FROM memberships WHERE account_id = $1 LIMIT 1', [ids.ben])).rows[0].shop_id);
// L'abonnement d'une boutique ne devient jamais celui d'une autre, et celui d'une autre ne se lit pas.
r.deplacer = (await q('PATCH', '/api/abonnements/' + mienne, { boutique: sienne }, ben)).statut >= 400;
r.lire = [(await q('GET', '/api/abonnements/' + mienne, undefined, ben)).statut, (await q('GET', '/api/abonnements/' + sienne, undefined, ben)).statut];
r.seconde = (await q('POST', '/api/abonnements', { boutique: mienne, statut: 'payant', debut: '2026-01-01', fin: '2036-01-01' }, ben)).statut >= 400;
const s = magasins(pool).abonnement;
r.direct = [await s.modifier(mienne, { boutique: sienne }).then(() => 'changé', (e) => e.statusCode), (await s.modifier(mienne, { boutique: mienne.toUpperCase(), statut: 'fini' })).statut];
r.ben = ma.statut;
http.close(); await pool.end(); await admin.query('DROP DATABASE IF EXISTS ' + nom + ' WITH (FORCE)'); await admin.end();
console.log(JSON.stringify(r)); process.exit(0);
`;

describe('« identifiant dans la colonne » et une fiche par boutique', () => {
  const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);
  it('un champ qui désigne une fiche partage la colonne de l’identifiant ; un autre champ, non', () => {
    expect(erreurs(SOURCE)).toEqual([]);
    expect(erreurs(SOURCE.replace('statut : texte dans la colonne "status"', 'statut : texte dans la colonne "shop_id"')).join('\n')).toContain('« shop_id »');
    expect(erreurs(SOURCE.replace('        statut : texte dans la colonne "status"\n', '        statut : texte dans la colonne "status"\n        autre : boutique dans la colonne "shop_id"\n')).join('\n')).toContain('« shop_id »');
  });
});

describe.skipIf(!avecPostgres)('une limite et un essai, dans une base qui existe déjà', () => {
  let r: Record<string, any>;
  beforeAll(() => { r = jouer(SOURCE, 'existantes-limite', SCENARIO, 'memoire'); }, 240_000);
  it('quinze créations en même temps n’en gardent que deux, chacune avec sa place et son essai de quatorze jours', () => {
    expect(r.ensemble).toBe([201, 201, ...Array(13).fill(429)].join(','));
    expect(r.lignes).toEqual([2, 2, 2]);
    expect(r.quatorze).toBe(2);
    expect(r.plusTard).toBe('201,429,429,429,429');
  });
  it('compter les places gardées se contourne en supprimant ; compter les passages, non', () => {
    const passages = jouer(PASSAGES, 'existantes-passages', PIEGE, 'memoire') as Record<string, any>, places = jouer(SOURCE, 'existantes-limite', PIEGE, 'memoire') as Record<string, any>;
    // Le piège : douze sur douze. La règle ne voit que ce qui reste.
    expect(places.suite).toEqual(Array(12).fill(201));
    expect(passages.suite).toEqual([201, 201, ...Array(10).fill(429)]);
    expect([places.ensemble, passages.ensemble]).toEqual(Array(2).fill([201, 201, ...Array(10).fill(429)].join(',')));
    expect([passages.passages, places.passages, passages.restent]).toEqual([4, 0, 0]);
  }, 240_000);
  it('un refus après l’écriture ne laisse rien', () => {
    expect(r.interdit).toEqual({ statut: 422, corps: { erreur: 'Ce nom est réservé' } });
    expect(r.reste).toEqual([0, 0]);
  });
  it('l’identité envoyée ne compte pas, et l’abonnement reste à sa boutique', () => {
    expect(r.envoye).toEqual(['refusé', 'refusé', 'refusé', 'refusé']);
    expect(r.chezAwa).toBe(3);
    expect(r.ben).toBe(201);
    expect(r.deplacer).toBe(true);
    expect(r.lire).toEqual([200, 404]);
    expect(r.seconde).toBe(true);
    expect(r.direct).toEqual([400, 'fini']);
  });
});
