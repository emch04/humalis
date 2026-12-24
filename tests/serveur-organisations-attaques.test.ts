import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';
import { jouer } from './aide-serveur-produit.js';

/**
 * Attaques d'un serveur de boutiques : limite de créations, « quand … est modifie » et journal scellé. Le vrai serveur produit, sur
 * SQLite et PostgreSQL (table tenue par Humalis, puis table qui existait déjà et qu'un autre programme remplit aussi).
 */
const ADMIN = process.env.HUMALIS_ESSAI_POSTGRES ?? 'postgres://localhost:5432/postgres';
const avecPostgres = spawnSync('psql', ['-X', '-q', '-t', '-A', '-c', 'SELECT 1', ADMIN], { encoding: 'utf8' }).status === 0;

const LIMITE = `serveur "ateliers" :
    donnee passage :
        compte : texte
        cree_le : date au depart maintenant
    donnee trace :
        quoi : texte
    donnee atelier :
        nom : texte de 1 a 40 caracteres
        auteur : texte au depart ""
        cree_le : date au depart maintenant
    route "ateliers" :
        connecte peut creer atelier
        connecte peut lire atelier
        connecte peut modifier atelier
        connecte peut supprimer atelier
        quand atelier est cree :
            changer atelier.auteur par utilisateur.id
            creer passage avec compte = utilisateur.id
            calcul recents = nombre de atelier ou auteur est utilisateur.id et cree_le est superieur a maintenant moins 1 heure
            calcul passages = nombre de passage ou compte est utilisateur.id et cree_le est superieur a maintenant moins 1 heure
            si recents est superieur a 3 ou passages est superieur a 5 :
                refuser 429 "Trop d'ateliers"
        quand atelier est modifie :
            creer trace avec quoi = "renommé en {atelier.nom}"

page "accueil" :
    titre "A"
`;
const ATTAQUE_LIMITE = (stockages: string[]) => String.raw`
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
const usersStore = createMemoryUsersStore();
for (const nom of ['awa', 'chef']) await usersStore.create({ email: nom + '@essai.test', role: nom === 'chef' ? 'admin' : 'user', passwordHash: await hashPassword('Motdepasse-2026!') });
const stockages = { ${stockages.map((s) => `${s}: creerStockageMemoire()`).join(', ')} };
const srv = creerServeur({ jwtSecret: 'a'.repeat(48), usersStore, stockages }).listen(0), base = 'http://127.0.0.1:' + srv.address().port;
const q = async (m, chemin, corps, jeton) => { const x = await fetch(base + chemin, { method: m, headers: { 'content-type': 'application/json', 'x-humalis-mobile': '1', ...(jeton ? { authorization: 'Bearer ' + jeton } : {}) }, ...(corps === undefined ? {} : { body: JSON.stringify(corps) }) }); return { statut: x.status, corps: await x.json().catch(() => null) }; };
const entrer = async (nom) => (await q('POST', '/auth/login', { email: nom + '@essai.test', password: 'Motdepasse-2026!' })).corps.data.token;
const awa = await entrer('awa'), chef = await entrer('chef'), r = {};
const creer = (jeton = awa) => q('POST', '/api/ateliers', { nom: 'Bois' }, jeton);
const un = (await creer()).corps; await creer(); await creer();
r.quatrieme = (await creer()).statut;
// Reculer la date de création sortirait ces ateliers de l'heure : la date vient du serveur, pour tout le monde.
const vieux = '2001-01-01T00:00:00.000Z';
r.reculer = [await q('PATCH', '/api/ateliers/' + un.id, { creeLe: vieux }, awa), await q('PATCH', '/api/ateliers/' + un.id, { nom: 'Pin', creeLe: vieux }, awa), await q('PATCH', '/api/ateliers/' + un.id, { creeLe: vieux }, chef), await q('POST', '/api/ateliers', { nom: 'X', creeLe: vieux }, chef)].map((x) => x.statut);
r.gardee = (await stockages.atelier.trouver(un.id)).creeLe === un.creeLe;
// Une modification vide n'en est pas une.
r.vide = await q('PATCH', '/api/ateliers/' + un.id, {}, awa); r.traces = (await stockages.trace.lister()).length;
r.nom = (await q('PATCH', '/api/ateliers/' + un.id, { nom: 'Pin' }, awa)).statut; r.tracesApres = (await stockages.trace.lister()).map((t) => t.quoi);
// Supprimer puis recréer : les ateliers partis ne se comptent plus, les passages si.
r.encore = []; for (let i = 0; i < 6; i++) { const [a] = (await q('GET', '/api/ateliers', undefined, awa)).corps; if (a) await q('DELETE', '/api/ateliers/' + a.id, undefined, awa); r.encore.push((await creer()).statut); }
srv.close(); console.log(JSON.stringify(r));
`;

const BOUTIQUES = (existante: boolean) => `serveur "commerce" :
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique${existante ? ' dans la table "shops"' : ''} :
        nom : texte de 1 a 60 caracteres${existante ? ' dans la colonne "name"' : ''}
    donnee membre par boutique${existante ? ' dans la table "memberships"' : ''} :
${existante ? '        identifiant dans les colonnes "shop_id" et "account_id"\n        boutique : boutique dans la colonne "shop_id"\n' : ''}        compte : texte${existante ? ' dans la colonne "account_id"' : ''}
        role : texte
    journal scelle action par boutique${existante ? ' dans la table "audit_log"' : ''} a l'adresse "/boutiques/:boutique/journal" :
${existante ? '        boutique dans la colonne "shop_id"\n' : ''}        "boutique.creation" donne "Boutique {nom} créée"
        "boutique.renommage" donne "Boutique renommée en {nom}"
        seul gerant peut lire action
    route "boutiques" a l'adresse "/boutiques" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier boutique
        quand boutique est cree :
            creer action avec type = "boutique.creation" et nom = boutique.nom
        quand boutique est modifiee :
            creer action avec type = "boutique.renommage" et nom = boutique.nom

page "accueil" :
    titre "A"
`;
const ATTAQUE_JOURNAL = String.raw`
import { execFileSync, spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { hashEvent } from '@astratra/security';
import { attendrePret, portLibre } from './aide-ports.ts';
const [genre] = process.argv.slice(2), ADMIN = process.env.ADRESSE_ADMIN, r = {}, existante = genre === 'existante', enPg = genre !== 'sqlite';
const T = existante ? 'audit_log' : 'humalis_scelle_action', G = existante ? 'shop_id' : 'groupe', N = existante ? 'seq' : 'rang';
let pool, admin, reglages; const nomBase = 'humalis_essai_attaque_' + process.pid + '_' + Date.now();
for (const f of ['essai.db', 'essai.db-wal', 'essai.db-shm', 'copie.jsonl.gz']) rmSync(f, { force: true });
if (enPg) {
  const pg = (await import('pg')).default; admin = new pg.Pool({ connectionString: ADMIN, max: 1 }); await admin.query('CREATE DATABASE ' + nomBase);
  const adresse = new URL(ADMIN); adresse.pathname = '/' + nomBase; pool = new pg.Pool({ connectionString: adresse.href }); for (const b of [admin, pool]) b.on('error', () => {});
  reglages = { DATABASE_URL: adresse.href, HUMALIS_BASE: '' };
} else reglages = { HUMALIS_BASE: 'essai.db', DATABASE_URL: '' };
if (existante) await pool.query("CREATE TABLE shops (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL); CREATE TABLE memberships (shop_id UUID NOT NULL REFERENCES shops(id), account_id TEXT NOT NULL, role TEXT NOT NULL, PRIMARY KEY (shop_id, account_id)); CREATE TABLE audit_log (seq BIGSERIAL PRIMARY KEY, shop_id UUID NOT NULL, type TEXT NOT NULL, actor TEXT NOT NULL, target TEXT NOT NULL, level TEXT NOT NULL, message TEXT NOT NULL, meta JSONB NOT NULL, context JSONB NOT NULL, previous_hash TEXT NOT NULL, recorded_at TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, UNIQUE (shop_id, previous_hash))");
const demarrer = async () => { const port = await portLibre(), enfant = spawn('node', ['dist/src/demarrer.js'], { stdio: 'pipe', env: { ...process.env, ...reglages, HUMALIS_LIMITE_API: '100000', PORT: String(port), JWT_SECRET: 'x'.repeat(40), HUMALIS_ADMIN_EMAIL: 'admin@essai.test', HUMALIS_ADMIN_MOT_DE_PASSE: 'Essai-Solide-2026!' } }); let sortie = ''; for (const f of [enfant.stdout, enfant.stderr]) f.on('data', (d) => (sortie += d)); await attendrePret(enfant, 'le serveur'); return { port, enfant, sortie: () => sortie, fin: () => new Promise((ok) => { enfant.once('exit', ok); enfant.kill('SIGTERM'); }) }; };
let serveur = await demarrer();
const { DatabaseSync } = await import('node:sqlite');
const sql = async (texte, valeurs = []) => { if (enPg) return (await pool.query(texte, valeurs)).rows; const base = new DatabaseSync('essai.db', { timeout: 5000 }); try { const q = base.prepare(texte.replace(/\$\d+/g, '?')); return /^SELECT/.test(texte) ? q.all(...valeurs) : (q.run(...valeurs), []); } finally { base.close(); } };
const essayer = (texte, valeurs) => sql(texte, valeurs).then(() => 'fait', (e) => (/journal scell/.test(e.message) ? 'refusé' : e.message));
const q = async (m, chemin, corps, jeton) => { const x = await fetch('http://127.0.0.1:' + serveur.port + chemin, { method: m, headers: { 'content-type': 'application/json', 'x-humalis-mobile': '1', ...(jeton ? { authorization: 'Bearer ' + jeton } : {}) }, ...(corps === undefined ? {} : { body: JSON.stringify(corps) }) }); return { statut: x.status, corps: await x.json().catch(() => null) }; };
const jeton = (await q('POST', '/auth/login', { email: 'admin@essai.test', password: 'Essai-Solide-2026!' })).corps.data.token;
const creer = async (nom) => (await q('POST', '/boutiques', { nom }, jeton)).corps.id, renommer = (id, nom) => q('PATCH', '/boutiques/' + id, { nom }, jeton);
const lire = async (id) => (await q('GET', '/boutiques/' + id + '/journal', undefined, jeton)).corps, etat = async (id) => { const j = await lire(id); return [j.intact, j.verifiees, j.rupture?.raison ?? null]; };
const remplir = async (id, n) => { for (let i = 1; i < n; i++) await renommer(id, 'N' + i); };
const garde = async (oui) => { for (const t of existante ? [] : enPg ? [T, 'humalis_scelles_rangs'] : []) await sql('ALTER TABLE ' + t + (oui ? ' ENABLE' : ' DISABLE') + ' TRIGGER USER'); if (!enPg && !oui) for (const t of (await sql("SELECT name FROM sqlite_master WHERE type = 'trigger'"))) await sql('DROP TRIGGER ' + t.name); };

const A = await creer('Alpha'); await remplir(A, 6); r.sain = await etat(A);
if (!existante) {
  // Par la base, avec les droits du serveur : ni vider, ni reculer le compte des inscriptions.
  r.gestes = [...(enPg ? [await essayer('TRUNCATE ' + T), await essayer('TRUNCATE humalis_scelles_rangs'), await essayer('UPDATE humalis_scelles_rangs SET rang = 1')] : []), await essayer('DELETE FROM humalis_scelles_rangs')];
  // Qui lève la garde : des dernières lignes retirées, puis une chaîne vidée et recommencée, se voient encore.
  await garde(false);
  await sql('DELETE FROM ' + T + ' WHERE groupe = $1 AND rang > 4', [A]); r.finRetiree = await etat(A);
  await sql('DELETE FROM ' + T + ' WHERE groupe = $1', [A]); r.videe = await etat(A);
  await renommer(A, 'neuf'); r.recommencee = await etat(A); await garde(true);
}
if (existante) {
  // Un autre programme écrit dans la même table sans partager le verrou : aucune action de Humalis n'échoue.
  const B = await creer('Beta'); const c = await pool.connect();
  const suivre = async (i) => { const { rows: [d] } = await c.query('SELECT hash FROM audit_log WHERE shop_id = $1 ORDER BY seq DESC LIMIT 1', [B]); const e = { type: 'autre', actor: 'autre', target: B, level: 'info', message: 'm' + i, meta: {}, context: { boutique: B }, previousHash: d.hash, recordedAt: new Date().toISOString() }; e.hash = hashEvent(e);
    await c.query('INSERT INTO audit_log (shop_id, type, actor, target, level, message, meta, context, previous_hash, recorded_at, hash) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [B, e.type, e.actor, e.target, e.level, e.message, e.meta, e.context, e.previousHash, e.recordedAt, e.hash]); };
  r.partage = [];
  for (let i = 0; i < 3; i++) {
    // Il a écrit sans valider : le renommage suit la même inscription, attend, et la trouve prise.
    await c.query('BEGIN'); await suivre(i); const attend = renommer(B, 'M' + i); await new Promise((ok) => setTimeout(ok, 300)); await c.query('COMMIT');
    r.partage.push((await attend).statut);
  }
  c.release(); r.partage.push(...(await etat(B)));
}
// Un journal plus long qu'un lot : vérifié en entier, et une ligne changée tout au bout se voit à sa place.
const L = await creer('Longue'); let [{ hash }] = await sql('SELECT hash FROM ' + T + ' WHERE ' + G + ' = $1', [L]); const lignes = [];
for (let i = 2; i <= 4500; i++) { const e = { type: 'boutique.renommage', actor: 'x', target: L, level: 'info', message: 'm', meta: { nom: 'n' + i }, context: { boutique: L }, previousHash: hash, recordedAt: '2026-12-24T00:00:00.000Z' }; e.hash = hash = hashEvent(e); lignes.push([L, ...(existante ? [] : [i]), e.type, e.actor, e.target, e.level, e.message, JSON.stringify(e.meta), JSON.stringify(e.context), e.previousHash, e.recordedAt, e.hash]); }
const colonnes = [G, ...(existante ? [] : [N]), 'type', 'actor', 'target', 'level', 'message', 'meta', 'context', 'previous_hash', 'recorded_at', 'hash'];
if (enPg) for (let i = 0; i < lignes.length; i += 500) { const lot = lignes.slice(i, i + 500); await sql('INSERT INTO ' + T + ' (' + colonnes.join(',') + ') VALUES ' + lot.map((l, k) => '(' + l.map((_, c) => '$' + (k * l.length + c + 1)).join(',') + ')').join(','), lot.flat()); }
else { const base = new DatabaseSync('essai.db', { timeout: 5000 }); base.exec('BEGIN'); const q2 = base.prepare('INSERT INTO ' + T + ' (' + colonnes.join(',') + ') VALUES (' + colonnes.map(() => '?').join(',') + ')'); for (const l of lignes) q2.run(...l); base.exec('COMMIT'); base.close(); }
if (!existante) await sql("UPDATE humalis_scelles_rangs SET rang = 4500 WHERE cle = $1", [T + ':' + L]);
const longue = await lire(L); r.longue = [longue.intact, longue.verifiees, longue.entrees.length, longue.entrees[0].meta.nom, (await Promise.all(Array.from({ length: 5 }, () => etat(L)))).every((e) => e[0] && e[1] === 4500)];
await garde(false); await sql('UPDATE ' + T + " SET message = 'autre' WHERE " + G + ' = $1 AND hash = $2', [L, lignes[4400].at(-1)]); r.auBout = await etat(L); await garde(true);
if (genre === 'postgres') {
  // D'autres exemplaires démarrent pendant que celui-ci inscrit : ni eux, ni ses actions n'échouent. L'un d'eux trouve la garde levée : il la remet.
  const D = await Promise.all(Array.from({ length: 8 }, (_, i) => creer('Charge ' + i))), codes = new Set(); let fini = false;
  const charge = Promise.all(D.map(async (id) => { for (let i = 0; !fini; i++) codes.add((await renommer(id, 'N' + i)).statut); }));
  r.exemplaires = []; const premier = serveur;
  for (let i = 0; i < 5; i++) { if (i === 3) await sql('ALTER TABLE ' + T + ' DISABLE TRIGGER USER'); const autre = await demarrer(); r.exemplaires.push(await etat(D[0]).then((e) => e[0] && autre.enfant.exitCode === null)); await autre.fin(); }
  fini = true; await charge; serveur = premier; r.codes = [...codes]; r.gardeRemise = await essayer('DELETE FROM ' + T);
  // La sauvegarde se restaure par-dessus un journal scellé, et sa garde revient.
  const C = await creer('Copie'); await remplir(C, 3); await serveur.fin(); const env = { ...process.env, ...reglages };
  const dit = execFileSync('node', ['scripts/sauvegarder.mjs', 'copie.jsonl.gz'], { env, encoding: 'utf8' }); const fichier = /Sauvegarde écrite : (\S+)/.exec(dit)[1];
  r.restauration = execFileSync('node', ['scripts/restaurer.mjs', fichier, '--remplacer'], { env, encoding: 'utf8' }).includes('Restauration faite'); rmSync(fichier, { force: true });
  r.gardeApres = [await essayer('TRUNCATE ' + T), await essayer('DELETE FROM ' + T)];
  serveur = await demarrer(); r.copie = await etat(C);
}
await serveur.fin(); r.erreurs = /TypeError|unhandled/i.test(serveur.sortie());
if (enPg) { await pool.end(); await admin.query('DROP DATABASE IF EXISTS ' + nomBase + ' WITH (FORCE)'); await admin.end(); }
console.log(JSON.stringify(r)); process.exit(0);
`;

function preparer(existante: boolean): string {
  const { application, diagnostics } = compiler(BOUTIQUES(existante));
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const dossier = dossierDEssai(`humalis-attaque-scelle${existante ? '-existante' : ''}`);
  for (const d of ['src', 'dist']) rmSync(join(dossier, d), { recursive: true, force: true });
  for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'commerce', source: 'commerce.humalis' })) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  writeFileSync(join(dossier, 'attaque.mjs'), ATTAQUE_JOURNAL);
  copyFileSync(new URL('./aide-ports.ts', import.meta.url), join(dossier, 'aide-ports.ts'));
  installerSiBesoin(dossier);
  execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
  return dossier;
}
const attaquer = (dossier: string, genre: string) => JSON.parse(execFileSync('node', ['attaque.mjs', genre], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env: { ...process.env, ADRESSE_ADMIN: ADMIN } }).trim().split('\n').at(-1)!) as Record<string, unknown>;

describe('la limite de créations et « quand … est modifie »', () => {
  it('ni date reculée, ni modification vide, ni suppression puis création', () => {
    const r = jouer(LIMITE, 'attaque-limite', ATTAQUE_LIMITE, 'memoire') as unknown as Record<string, unknown>;
    expect(r.quatrieme).toBe(429);
    expect(r.reculer).toEqual([400, 400, 400, 400]);
    expect(r.gardee).toBe(true);
    expect((r.vide as { statut: number }).statut).toBe(400);
    expect(r.traces).toBe(0);
    expect([r.nom, r.tracesApres]).toEqual([200, ['renommé en Pin']]);
    // Trois passages déjà : deux de plus, puis plus rien, même en ayant tout supprimé.
    expect(r.encore).toEqual([201, 201, 429, 429, 429, 429]);
  }, 240_000);
});

describe('le journal scellé attaqué par sa base', () => {
  const cas = [['SQLite', 'sqlite', true], ['PostgreSQL', 'postgres', avecPostgres], ['une table qui existait déjà', 'existante', avecPostgres]] as const;
  for (const [nom, genre, possible] of cas) {
    it.skipIf(!possible)(nom, () => {
      const r = attaquer(preparer(genre === 'existante'), genre);
      expect(r.sain).toEqual([true, 6, null]);
      if (genre !== 'existante') {
        expect(new Set(r.gestes as string[])).toEqual(new Set(['refusé']));
        expect([r.finRetiree, r.videe, r.recommencee]).toEqual([[false, 4, 'broken'], [false, 0, 'broken'], [false, 0, 'broken']]);
      } else expect(r.partage).toEqual([200, 200, 200, true, 7, null]);
      expect(r.longue).toEqual([true, 4500, 50, 'n4500', true]);
      expect(r.auBout).toEqual([false, 4402 - 1, 'altered']);
      if (genre === 'postgres') expect([r.exemplaires, r.codes, r.gardeRemise]).toEqual([[true, true, true, true, true], [200], 'refusé']);
      if (genre === 'postgres') expect([r.restauration, r.gardeApres, r.copie]).toEqual([true, ['refusé', 'refusé'], [true, 3, null]]);
      expect(r.erreurs).toBe(false);
    }, 300_000);
  }
});
