// Les phrases du 5 déc. (unique, index, en secret, file d'attente, avant chaque requete, et le renommage « (avant "…") » qui existait déjà) sur un vrai serveur
// produit, lancé comme « npm start » en production, dans une vraie base.
//   node langage-bases.mjs <dossier v1> <dossier v2> <sqlite|postgres|mysql|mariadb|documents>
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as A from './aide.mjs';

const [dossier1, dossier2, genre] = process.argv.slice(2);
const r = {};
const base = await A.baseNeuve(genre, dossier1);
const cle = Buffer.alloc(32, 7).toString('base64');
const env = { ...base.env, ENCRYPTION_KEY: cle };
// SQLite : un chemin absolu, pour que la version 2 (autre dossier) relise le même fichier.
if (env.HUMALIS_BASE) env.HUMALIS_BASE = join(dossier1, env.HUMALIS_BASE);
const TELEPHONE = '0611223344-secret';

/** Le contenu brut de la base, tel qu'un voleur de disque ou de sauvegarde le lirait. */
async function brut(table) {
  const paquet = createRequire(join(dossier1, 'package.json'));
  if (genre === 'sqlite') {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(env.HUMALIS_BASE);
    const lignes = db.prepare(`SELECT * FROM ${table}`).all();
    const index = db.prepare(`SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = '${table}'`).all().map((x) => x.name);
    db.close();
    return { texte: JSON.stringify(lignes), index };
  }
  if (genre === 'postgres') {
    const pg = paquet('pg');
    const c = new pg.Client({ connectionString: env.DATABASE_URL });
    await c.connect();
    const lignes = (await c.query(`SELECT * FROM ${table}`)).rows;
    const index = (await c.query('SELECT indexdef FROM pg_indexes WHERE tablename = $1', [table])).rows.map((x) => x.indexdef);
    await c.end();
    return { texte: JSON.stringify(lignes), index };
  }
  if (genre === 'mysql' || genre === 'mariadb') {
    const mysql = paquet('mysql2/promise');
    const c = await mysql.createConnection(env.DATABASE_URL.replace(/^mariadb:/, 'mysql:'));
    const [lignes] = await c.query(`SELECT * FROM ${table}`);
    const [index] = await c.query('SELECT INDEX_NAME, COLUMN_NAME, NON_UNIQUE FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ?', [table]);
    await c.end();
    return { texte: JSON.stringify(lignes), index: index.map((x) => `${x.INDEX_NAME}:${x.COLUMN_NAME}:${x.NON_UNIQUE}`) };
  }
  const { MongoClient } = paquet('mongodb');
  const c = new MongoClient(env.DATABASE_URL);
  await c.connect();
  const col = c.db().collection(table);
  const lignes = await col.find({}).toArray();
  const index = (await col.indexes()).map((x) => JSON.stringify({ cle: x.key, unique: Boolean(x.unique) }));
  await c.close();
  return { texte: JSON.stringify(lignes), index };
}

try {
  // La version 1 : création, doublons, secret, file d'attente, traitement avant les requêtes.
  const S = await A.lancer(dossier1, env);
  const admin = await A.connecter(S.base, A.ADMIN);
  const creer = (corps) => A.requete(S.base, 'POST', '/api/clients', admin.entetes, corps);
  const awa = await creer({ email: 'awa@essai.test', nom: 'Awa', telephone: TELEPHONE, ville: 'Lyon' });
  r.creation = { s: awa.s, telephoneRelu: awa.j?.telephone };
  r.doublon = (await creer({ email: 'awa@essai.test', nom: 'Autre', telephone: '1', ville: 'Lyon' })).s;
  r.course = (await Promise.all([1, 2].map(() => creer({ email: 'course@essai.test', nom: 'C', telephone: '2', ville: 'Nice' })))).map((x) => x.s).sort();
  const liste = await A.requete(S.base, 'GET', '/api/clients', admin.entetes);
  r.liste = { nombre: Array.isArray(liste.j) ? liste.j.length : liste.j, telephone: Array.isArray(liste.j) ? liste.j.find((c) => c.email === 'awa@essai.test')?.telephone : null };

  // Un second exemplaire du serveur sur la même base (pas pour SQLite, qui ne sert qu'un exemplaire).
  const T = genre === 'sqlite' ? null : await A.lancer(dossier1, env);
  if (T) {
    const admin2 = await A.connecter(T.base, A.ADMIN);
    await Promise.all([
      A.requete(S.base, 'POST', '/api/clients', admin.entetes, { email: 'deux1@essai.test', nom: 'D1', telephone: '3', ville: 'Paris' }),
      A.requete(T.base, 'POST', '/api/clients', admin2.entetes, { email: 'deux2@essai.test', nom: 'D2', telephone: '4', ville: 'Paris' }),
    ]);
  }
  const creees = T ? 4 : 2;
  // La file d'attente : une trace par client créé, ni plus ni moins, même avec deux exemplaires.
  let traces = [];
  for (let i = 0; i < 60; i++) {
    traces = (await A.requete(S.base, 'GET', '/api/traces', admin.entetes)).j;
    if (Array.isArray(traces) && traces.length >= creees) break;
    await A.pause(250);
  }
  await A.pause(2500);
  traces = (await A.requete(S.base, 'GET', '/api/traces', admin.entetes)).j;
  r.file = { attendues: creees, traces: Array.isArray(traces) ? traces.length : traces };

  // « avant chaque requete vers "notes" » : la version 1 de l'application est refusée, les autres passent ; une écriture
  // refusée par la sécurité (sans jeton CSRF) l'est avant ce traitement.
  r.avant = {
    vieille: (await A.requete(S.base, 'GET', '/api/notes', { 'x-version': '1' })).s,
    neuve: (await A.requete(S.base, 'GET', '/api/notes', { 'x-version': '2' })).s,
    autreRoute: (await A.requete(S.base, 'GET', '/api/clients', { ...admin.entetes, 'x-version': '1' })).s,
    sansDroit: (await A.requete(S.base, 'POST', '/api/notes', { 'x-version': '1' }, { texte: 'x' })).s,
  };

  const client = await brut('humalis_client');
  r.brut = { enClair: client.texte.includes(TELEPHONE), lu: client.texte.length > 10, index: client.index };
  S.arreter();
  T?.arreter();
  await A.pause(500);

  // La version 2 : « commune : texte autrefois "ville" ». Les fiches gardent leur valeur ; un second démarrage ne
  // rejoue rien.
  for (const tour of [1, 2]) {
    const V = await A.lancer(dossier2, env);
    const a = await A.connecter(V.base, A.ADMIN);
    const lus = (await A.requete(V.base, 'GET', '/api/clients', a.entetes)).j;
    const awa2 = Array.isArray(lus) ? lus.find((c) => c.email === 'awa@essai.test') : null;
    r['migration' + tour] = { commune: awa2?.commune ?? null, ville: awa2?.ville ?? null, telephone: awa2?.telephone ?? null, nombre: Array.isArray(lus) ? lus.length : lus };
    V.arreter();
    await A.pause(500);
  }
  r.indexV2 = (await brut('humalis_client')).index;
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur).slice(0, 1500);
} finally {
  A.toutArreter();
  await base.effacer();
}
console.log(JSON.stringify(r));
