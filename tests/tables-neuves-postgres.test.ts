import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { jouer } from './aide-serveur-produit.js';

/**
 * Une base neuve : les tables se créent à la première écriture. Vingt premières écritures arrivent ensemble, dans vingt transactions et
 * sur deux exemplaires du serveur : aucune n'échoue. Et un premier échec (la base coupée) ne condamne pas la suite.
 */
const ADMIN = process.env.HUMALIS_ESSAI_POSTGRES ?? 'postgres://localhost:5432/postgres';
const avecPostgres = spawnSync('psql', ['-X', '-q', '-t', '-A', '-c', 'SELECT 1', ADMIN], { encoding: 'utf8' }).status === 0;

const SOURCE = `serveur "carnet" :
    donnee note :
        numero : texte unique
        titre : texte
    route "notes" :
        connecte peut lire note
        connecte peut creer note
        quand note est cree :
            changer note.titre par "vu"

page "accueil" :
    titre "Carnet"
`;

const SCENARIO = () => String.raw`
import pg from 'pg';
import { creerStockagePostgres } from './dist/src/humalis/stockage.js';
import { transactionPostgres } from './dist/src/humalis/logique.js';
const nom = 'humalis_essai_neuve_' + process.pid + '_' + Date.now();
const admin = new pg.Pool({ connectionString: ${JSON.stringify(ADMIN)}, max: 1 });
await admin.query('CREATE DATABASE ' + nom);
const adresse = new URL(${JSON.stringify(ADMIN)}); adresse.pathname = '/' + nom;
const bases = [new pg.Pool({ connectionString: adresse.href }), new pg.Pool({ connectionString: adresse.href })];
for (const b of [admin, ...bases]) b.on('error', () => {});
const options = { uniques: ['numero'], index: [['titre']] };
const r = {};
const essais = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => transactionPostgres(bases[i % 2], (c) => ({ note: creerStockagePostgres(c, 'humalis_note', ['numero', 'titre'], options), suite: creerStockagePostgres(c, 'humalis_suite', ['titre']) }))(async (s) => {
  // Deux tables, dans un ordre croisé : personne ne reste bloqué.
  if (i % 3) { await s.note.creer({ numero: 'n' + i, titre: 'x' }); await s.suite.creer({ titre: 'x' }); }
  else { await s.suite.creer({ titre: 'x' }); await s.note.creer({ numero: 'n' + i, titre: 'x' }); }
})));
r.echecs = essais.filter((e) => e.status === 'rejected').map((e) => String(e.reason.message));
r.notes = (await creerStockagePostgres(bases[0], 'humalis_note').lister()).length;
r.index = Number((await bases[0].query("SELECT count(*) AS n FROM pg_indexes WHERE tablename = 'humalis_note'")).rows[0].n);
r.double = await creerStockagePostgres(bases[0], 'humalis_note', undefined, options).creer({ numero: 'n1' }).then(() => 'écrit', (e) => String(e.statusCode ?? e.code));
// La première requête tombe, la seconde passe.
let coupee = true;
const capricieuse = { query: (...a) => (coupee ? Promise.reject(new Error('coupée')) : bases[0].query(...a)) };
const apres = creerStockagePostgres(capricieuse, 'humalis_autre');
r.avant = await apres.lister().then(() => 'lu', (e) => e.message);
coupee = false;
r.apres = await apres.lister().then((l) => l.length, (e) => e.message);
for (const b of bases) await b.end();
await admin.query('DROP DATABASE IF EXISTS ' + nom + ' WITH (FORCE)');
await admin.end();
console.log(JSON.stringify(r));
`;

describe.skipIf(!avecPostgres)('des tables neuves dans PostgreSQL', () => {
  it('se créent une seule fois, même demandées par vingt transactions ensemble', () => {
    const r = jouer(SOURCE, 'tables-neuves', SCENARIO, 'memoire') as Record<string, any>;
    expect(r).toEqual({ echecs: [], notes: 20, index: 3, double: expect.stringMatching(/409|23505/), avant: 'coupée', apres: 0 });
  }, 120_000);
});
