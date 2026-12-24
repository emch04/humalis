import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { installerSiBesoin } from './aide-installation.js';

/**
 * « journal scelle action par boutique » : le vrai serveur produit, démarré comme en production sur SQLite, PostgreSQL et une table
 * PostgreSQL qui existait déjà, puis attaqué dans sa base et par ses adresses. La chaîne est celle de @astratra/security.
 */
const ADMIN = process.env.HUMALIS_ESSAI_POSTGRES ?? 'postgres://localhost:5432/postgres';
const avecPostgres = spawnSync('psql', ['-X', '-q', '-t', '-A', '-c', 'SELECT 1', ADMIN], { encoding: 'utf8' }).status === 0;

const source = (existante: boolean) => `serveur "commerce" :
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique${existante ? ' dans la table "shops"' : ''} :
        nom : texte de 1 a 60 caracteres${existante ? ' dans la colonne "name"' : ''}
    donnee membre par boutique${existante ? ' dans la table "memberships"' : ''} :
${existante ? '        identifiant dans les colonnes "shop_id" et "account_id"\n        boutique : boutique dans la colonne "shop_id"\n' : ''}        compte : texte${existante ? ' dans la colonne "account_id"' : ''}
        role : texte
    journal scelle action par boutique${existante ? ' dans la table "audit_log"' : ''} a l'adresse "/boutiques/:boutique/journal" :
${existante ? '        boutique dans la colonne "shop_id"\n' : ''}        "boutique.creation" donne "Boutique {nom} créée" en anglais "Shop {nom} created"
        "boutique.renommage" donne "Boutique renommée en {nom}" en anglais "Shop renamed to {nom}"
        "boutique.solde" donne "Solde de {montant}"
        "membre.relance" donne "{compte} relancé"
        seul gerant peut lire action
    route "boutiques" a l'adresse "/boutiques" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier boutique
        seuls gerant et vendeur peuvent faire "solder" sur boutique avec montant : nombre :
            creer action avec type = "boutique.solde" et montant = montant et niveau = "critique"
            si montant est superieur a 100 :
                refuser "Trop"
        quand boutique est cree :
            creer action avec type = "boutique.creation" et nom = boutique.nom
            si boutique.nom est "interdit" :
                refuser 422 "Ce nom est réservé"
        quand boutique est modifiee :
            creer action avec type = "boutique.renommage" et nom = boutique.nom
    route "membres" :
        ses membres peuvent lire membre
        seul gerant peut creer membre
        seul gerant peut faire "relancer" sur membre :
            creer action avec type = "membre.relance" et compte = membre.compte

page "accueil" :
    titre "A"
`;

const SCENARIO = String.raw`
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { attendrePret, portLibre } from './aide-ports.ts';
const [genre] = process.argv.slice(2), ADMIN = process.env.ADRESSE_ADMIN, r = {};
const existante = genre === 'existante', enPg = genre !== 'sqlite', nomBase = 'humalis_essai_scelle_' + process.pid + '_' + Date.now();
let pool, admin, sqlite, reglages;
if (enPg) {
  const pg = (await import('pg')).default;
  admin = new pg.Pool({ connectionString: ADMIN, max: 1 });
  await admin.query('CREATE DATABASE ' + nomBase);
  const adresse = new URL(ADMIN); adresse.pathname = '/' + nomBase;
  pool = new pg.Pool({ connectionString: adresse.href });
  for (const b of [admin, pool]) b.on('error', () => {});
  reglages = { DATABASE_URL: adresse.href };
} else {
  rmSync('essai.db', { force: true }); rmSync('essai.db-wal', { force: true }); rmSync('essai.db-shm', { force: true });
  reglages = { HUMALIS_BASE: 'essai.db' };
}
const demarrer = async () => {
  const port = await portLibre();
  const enfant = spawn('node', ['dist/src/demarrer.js'], { stdio: 'pipe', env: { ...process.env, DATABASE_URL: '', HUMALIS_BASE: '', ...reglages, PORT: String(port), JWT_SECRET: 'x'.repeat(40), HUMALIS_ADMIN_EMAIL: 'admin@essai.test', HUMALIS_ADMIN_MOT_DE_PASSE: 'Essai-Solide-2026!' } });
  let sortie = ''; for (const f of [enfant.stdout, enfant.stderr]) f.on('data', (d) => (sortie += d));
  const pret = attendrePret(enfant, 'le serveur').then(() => true, () => false);
  return { enfant, port, pret, sortie: () => sortie, fin: () => new Promise((ok) => { if (enfant.exitCode !== null) ok(); else { enfant.once('exit', ok); enfant.kill('SIGTERM'); } }) };
};
if (existante) {
  await pool.query("CREATE TABLE shops (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL); CREATE TABLE memberships (shop_id UUID NOT NULL REFERENCES shops(id), account_id TEXT NOT NULL, role TEXT NOT NULL, PRIMARY KEY (shop_id, account_id))");
  // Une table qui ne convient pas : le serveur refuse de démarrer et dit tout.
  await pool.query('CREATE TABLE audit_log (seq BIGINT, shop_id UUID NOT NULL, type TEXT, actor TEXT, target TEXT, level TEXT, message TEXT, meta JSONB, context JSONB, previous_hash TEXT, recorded_at TIMESTAMPTZ, tenant TEXT NOT NULL)');
  const refus = await demarrer(); r.demarrage = await refus.pret; await refus.fin(); r.fautes = refus.sortie();
  await pool.query('DROP TABLE audit_log; CREATE TABLE audit_log (seq BIGSERIAL PRIMARY KEY, shop_id UUID NOT NULL REFERENCES shops(id), type TEXT NOT NULL, actor TEXT NOT NULL, target TEXT NOT NULL, level TEXT NOT NULL, message TEXT NOT NULL, meta JSONB NOT NULL, context JSONB NOT NULL, previous_hash TEXT NOT NULL, recorded_at TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, UNIQUE (shop_id, previous_hash))');
}
const serveur = await demarrer();
if (!(await serveur.pret)) { console.log(JSON.stringify({ panne: serveur.sortie() })); process.exit(0); }
const T = existante ? 'audit_log' : 'humalis_scelle_action', G = existante ? 'shop_id' : 'groupe', N = existante ? 'seq' : 'rang';
const { DatabaseSync } = await import('node:sqlite');
const sql = async (texte, valeurs = []) => {
  if (enPg) return (await pool.query(texte, valeurs)).rows;
  const base = new DatabaseSync('essai.db', { timeout: 5000 });
  try { const q = base.prepare(texte.replace(/\$\d+/g, '?')); return /^SELECT/.test(texte) ? q.all(...valeurs) : (q.run(...valeurs), []); } finally { base.close(); }
};
const q = async (m, chemin, corps, jeton, langue = 'fr') => { const x = await fetch('http://127.0.0.1:' + serveur.port + chemin, { method: m, headers: { 'content-type': 'application/json', 'accept-language': langue, 'x-humalis-mobile': '1', ...(jeton ? { authorization: 'Bearer ' + jeton } : {}) }, ...(corps === undefined ? {} : { body: JSON.stringify(corps) }) }); return { statut: x.status, corps: await x.json().catch(() => null), cache: x.headers.get('cache-control') }; };
const MDP = 'Motdepasse-2026!', ids = {}, jetons = {};
// Les comptes, par le magasin du paquet, dans la même base.
const { hashPassword } = await import('@astratra/security');
const { createPostgresUsersStore } = await import('@astratra/store-postgres');
const base = enPg ? pool : (await import('./dist/src/humalis/sqlite.js')).ouvrirSqlite('essai.db');
const comptes = createPostgresUsersStore({ pool: base });
for (const n of ['awa', 'ben', 'eva']) ids[n] = String((await comptes.create({ email: n + '@essai.test', role: 'user', passwordHash: await hashPassword(MDP) })).id);
if (!enPg) base.fermer();
for (const n of ['awa', 'ben', 'eva']) jetons[n] = (await q('POST', '/auth/login', { email: n + '@essai.test', password: MDP })).corps.data.token;
const journal = (id, qui, langue) => q('GET', '/boutiques/' + id + '/journal', undefined, qui && jetons[qui], langue);

const A = (await q('POST', '/boutiques', { nom: 'Atelier' }, jetons.awa)).corps.id, B = (await q('POST', '/boutiques', { nom: 'Bazar' }, jetons.ben)).corps.id;
await sql(existante ? 'INSERT INTO memberships (shop_id, account_id, role) VALUES ($1, $2, $3)' : 'SELECT $1, $2, $3', [A, ids.eva, 'vendeur']);
if (!existante) r.membre = (await q('POST', '/api/membres', { boutique: A, compte: ids.eva, role: 'vendeur' }, jetons.awa)).statut;
await q('PATCH', '/boutiques/' + A, { nom: '{nom} <b>&"' }, jetons.awa);
r.fr = await journal(A, 'awa'); r.en = (await journal(A, 'awa', 'en')).corps.entrees.map((e) => e.message);
r.acces = [(await journal(A, 'eva')).statut, (await journal(A, 'ben')).statut, (await journal(A)).statut, (await journal('nulle-part', 'awa')).statut, (await journal(A + "'--", 'awa')).statut];
r.ecrire = []; for (const m of ['POST', 'PATCH', 'PUT', 'DELETE']) r.ecrire.push((await q(m, '/boutiques/' + A + '/journal', { type: 'boutique.creation' }, jetons.awa)).statut >= 400);
r.identite = (await q('PATCH', '/boutiques/faire/solder/' + A, { montant: 1, acteur: ids.ben, type: 'boutique.creation' }, jetons.eva)).statut;
// Un refus après l'inscription : ni l'action, ni sa trace.
const compter = async (id) => Number((await sql('SELECT count(*) AS n FROM ' + T + ' WHERE ' + G + ' = $1', [id]))[0].n);
const avant = await compter(A);
r.trop = await q('PATCH', '/boutiques/faire/solder/' + A, { montant: 101 }, jetons.eva);
r.interdit = (await q('POST', '/boutiques', { nom: 'interdit' }, jetons.awa)).statut;
r.rien = [await compter(A) - avant, Number((await sql("SELECT count(*) AS n FROM " + T + " WHERE type = 'boutique.creation'"))[0].n)];
// Vingt inscriptions ensemble, par deux personnes : une seule chaîne, sans trou ni fourche.
r.ensemble = (await Promise.all(Array.from({ length: 20 }, (_, i) => q('PATCH', '/boutiques/faire/solder/' + A, { montant: i }, i % 2 ? jetons.eva : jetons.awa)))).filter((x) => x.statut === 200).length;
// Et depuis des fiches différentes de la même boutique, que rien d'autre ne retient.
for (let i = 0; i < 8; i++) { const compte = 'c' + i; if (existante) await sql('INSERT INTO memberships (shop_id, account_id, role) VALUES ($1, $2, $3)', [A, compte, 'vendeur']); else await q('POST', '/api/membres', { boutique: A, compte, role: 'vendeur' }, jetons.awa); }
const membres = (await q('GET', '/api/membres', undefined, jetons.awa)).corps.filter((m) => m.boutique === A);
r.croisees = (await Promise.all([...membres, ...membres].map((m) => q('PATCH', '/api/membres/faire/relancer/' + encodeURIComponent(m.id), {}, jetons.awa)))).map((x) => x.statut).filter((x) => x === 200).length;
// Des caractères que la base réécrirait : l'empreinte tient toujours.
r.etrange = (await q('PATCH', '/boutiques/' + A, { nom: 'a\ud800b' }, jetons.awa)).statut;
await q('PATCH', '/boutiques/' + A, { nom: 'É\u0301 😀 1e21' }, jetons.awa);
await q('PATCH', '/boutiques/faire/solder/' + A, { montant: 1e-7 }, jetons.eva); await q('PATCH', '/boutiques/faire/solder/' + A, { montant: 0.1 + 0.2 }, jetons.eva); await q('PATCH', '/boutiques/faire/solder/' + A, { montant: -0 }, jetons.eva);
const sain = (await journal(A, 'awa')).corps; r.sain = [sain.intact, sain.verifiees === await compter(A), sain.rupture]; r.acteurs = [...new Set(sain.entrees.filter((e) => e.type === 'boutique.solde').map((e) => e.acteur))].sort();
r.ordre = sain.entrees.every((e, i, l) => i === 0 || l[i - 1].seq > e.seq);

// ─── La base retouchée à la main ───
const rangs = (await sql('SELECT ' + N + ' AS n FROM ' + T + ' WHERE ' + G + ' = $1 ORDER BY ' + N, [A])).map((l) => l.n);
const changer = (texte, valeurs) => sql(texte, valeurs).then(() => 'changé', (e) => String(e.message));
r.garde = existante ? null : [await changer('UPDATE ' + T + " SET message = 'x' WHERE " + N + ' = $1', [rangs[1]]), await changer('DELETE FROM ' + T + ' WHERE ' + N + ' = $1', [rangs[1]])];
// Qui possède la base retire la garde : la chaîne le dit encore.
if (!existante) for (const t of enPg ? ['ALTER TABLE ' + T + ' DISABLE TRIGGER USER'] : ['DROP TRIGGER ' + T + '_update', 'DROP TRIGGER ' + T + '_delete']) await sql(t);
const etat = async (id = A, qui = 'awa') => { const j = (await journal(id, qui)).corps; return [j.intact, j.rupture?.raison ?? null, j.rupture?.position ?? null]; };
r.retouches = {};
for (const [colonne, valeur] of [['message', 'autre'], ['actor', ids.ben], ['meta', '{"nom":"autre"}'], ['recorded_at', '2020-01-01T00:00:00.000Z'], ['type', 'boutique.solde'], ['level', 'critique'], ['target', 'x'], ['hash', 'f'.repeat(64)]]) {
  const [ancienne] = await sql('SELECT ' + colonne + ' AS v FROM ' + T + ' WHERE ' + G + ' = $1 AND ' + N + ' = $2', [A, rangs[1]]);
  const remettre = typeof ancienne.v === 'object' ? JSON.stringify(ancienne.v) : ancienne.v;
  await sql('UPDATE ' + T + ' SET ' + colonne + ' = $1 WHERE ' + G + ' = $2 AND ' + N + ' = $3', [valeur, A, rangs[1]]);
  r.retouches[colonne] = await etat();
  await sql('UPDATE ' + T + ' SET ' + colonne + ' = $1 WHERE ' + G + ' = $2 AND ' + N + ' = $3', [remettre, A, rangs[1]]);
}
r.remis = await etat();
// Une inscription retirée au milieu ; puis la chaîne d'une autre boutique, recopiée telle quelle.
await sql('DELETE FROM ' + T + ' WHERE ' + G + ' = $1 AND ' + N + ' = $2', [A, rangs[2]]);
r.retiree = await etat();
await sql('DELETE FROM ' + T + ' WHERE ' + G + ' = $1', [B]);
await sql('DELETE FROM ' + T + ' WHERE ' + G + ' = $1 AND ' + N + ' > $2', [A, rangs[1]]);
await sql('UPDATE ' + T + ' SET ' + G + ' = $1 WHERE ' + G + ' = $2', [B, A]);
r.recopiee = await etat(B, 'ben');
r.vide = await etat();
// Un second exemplaire démarre sur la même base : rien ne se perd.
const second = await demarrer(); r.second = await second.pret; await second.fin();
await serveur.fin(); r.erreurs = /TypeError|unhandled/i.test(serveur.sortie());
if (enPg) { await pool.end(); await admin.query('DROP DATABASE IF EXISTS ' + nomBase + ' WITH (FORCE)'); await admin.end(); }
r.ids = ids; r.A = A;
console.log(JSON.stringify(r)); process.exit(0);
`;

function preparer(existante: boolean): string {
  const { application, diagnostics } = compiler(source(existante));
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const dossier = join(tmpdir(), `humalis-journal-scelle${existante ? '-existante' : ''}`);
  for (const d of ['src', 'dist']) rmSync(join(dossier, d), { recursive: true, force: true });
  for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'commerce', source: 'commerce.humalis' })) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  writeFileSync(join(dossier, 'scenario.mjs'), SCENARIO);
  copyFileSync(new URL('./aide-ports.ts', import.meta.url), join(dossier, 'aide-ports.ts'));
  installerSiBesoin(dossier);
  execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
  return dossier;
}

const cas = [['SQLite', 'sqlite', true], ['PostgreSQL', 'postgres', avecPostgres], ['une table PostgreSQL qui existait déjà', 'existante', avecPostgres]] as const;
for (const [nom, genre, possible] of cas) {
  describe.skipIf(!possible)(`le journal scellé dans ${nom}`, () => {
    let r: Record<string, any>;
    beforeAll(() => {
      const dossier = preparer(genre === 'existante');
      r = JSON.parse(execFileSync('node', ['--disable-warning=ExperimentalWarning', 'scenario.mjs', genre], { cwd: dossier, encoding: 'utf8', env: { ...process.env, ADRESSE_ADMIN: ADMIN }, maxBuffer: 1 << 26 }).trim().split('\n').at(-1)!);
      expect(r.panne).toBeUndefined();
    }, 300_000);

    it('garde qui a fait quoi, dans la langue de la personne, sans garder la réponse en cache', () => {
      const [renommage, creation] = r.fr.corps.entrees;
      expect([r.fr.statut, r.fr.corps.intact, r.fr.corps.rupture]).toEqual([200, true, null]);
      expect(r.fr.cache).toContain('no-store');
      expect(Object.keys(creation)).toEqual(['seq', 'type', 'acteur', 'cible', 'niveau', 'message', 'meta', 'le', 'hash']);
      expect([creation.type, creation.acteur, creation.cible, creation.message]).toEqual(['boutique.creation', r.ids.awa, r.A, 'Boutique Atelier créée']);
      // Un nom qui ressemble au texte ne le relance pas.
      expect(renommage.message).toBe('Boutique renommée en {nom} <b>&"');
      expect(r.en).toEqual(['Shop renamed to {nom} <b>&"', 'Shop Atelier created']);
    });
    it('se lit par le bon rôle de la bonne boutique, et ne s’écrit par aucune adresse', () => {
      expect(r.acces).toEqual([403, 404, 401, 404, 404]);
      expect(r.ecrire).toEqual([true, true, true, true]);
      expect(r.identite).toBeGreaterThanOrEqual(400);
      expect(r.acteurs).toEqual([r.ids.awa, r.ids.eva].sort());
    });
    it('un refus emporte la trace avec l’action', () => {
      expect(r.trop).toMatchObject({ statut: 400, corps: { erreur: 'Trop' } });
      expect(r.interdit).toBe(422);
      expect(r.rien).toEqual([0, 2]);
    });
    it('vingt inscriptions en même temps et des caractères étranges gardent une seule chaîne', () => {
      expect(r.ensemble).toBe(20);
        expect(r.croisees).toBe(20);
      expect(r.sain).toEqual([true, true, null]);
      expect(r.ordre).toBe(true);
    });
    it('une ligne changée, retirée ou recopiée d’une autre boutique se voit', () => {
      if (genre !== 'existante') for (const refus of r.garde) expect(refus).toContain('journal scellé');
      for (const [colonne, etat] of Object.entries(r.retouches)) expect([colonne, etat]).toEqual([colonne, [false, 'altered', 1]]);
      expect(r.remis).toEqual([true, null, null]);
      expect(r.retiree).toEqual([false, 'broken', 2]);
      expect(r.recopiee).toEqual([false, 'altered', 0]);
      // Humalis compte à part les inscriptions de ses propres tables : un journal vidé ne passe pas pour neuf.
      expect(r.vide).toEqual(genre === 'existante' ? [true, null, null] : [false, 'broken', 0]);
      expect([r.second, r.erreurs]).toEqual([true, false]);
    });
    if (genre === 'existante') it('une table qui ne convient pas arrête le démarrage et dit tout', () => {
      expect(r.demarrage).toBe(false);
      for (const mot of ['« hash » manque', '« recorded_at »', 'timestamp with time zone', '« seq »', '« tenant »']) expect(r.fautes).toContain(mot);
    });
  });
}
