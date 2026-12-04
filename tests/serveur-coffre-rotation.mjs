// Le changement d'ENCRYPTION_KEY sans coupure, joué sur le coffre des clés d'un vrai serveur produit (SQLite).
// Chaque promesse tenue écrit « ✓ … » ; la première non tenue arrête le scénario.
import assert from 'node:assert/strict';
import { createCipheriv, randomBytes } from 'node:crypto';
import express from 'express';
import { fieldKeyIdOf } from '@astratra/security';
import { ouvrirSqlite } from './dist/src/humalis/sqlite.js';
import { creerMagasinCles, ouvrirCoffre } from './dist/src/humalis/coffre.js';
import { coffreDouble, creerMagasinSecuritePostgres, reecrireSecretsDouble } from './dist/src/humalis/securite.js';

const ok = (nom) => console.log('✓ ' + nom);
const A = Buffer.alloc(32, 1).toString('base64');
const B = Buffer.alloc(32, 2).toString('base64');
const C = Buffer.alloc(32, 3).toString('hex');
const MOT = 'HUMALIS_EMAILS_MOT_DE_PASSE';

/** Ce que le serveur écrit pendant fn, sans le montrer. */
async function journal(fn) {
  const lignes = [];
  const garde = { log: console.log, warn: console.warn, error: console.error };
  console.log = console.warn = console.error = (...m) => lignes.push(m.map(String).join(' '));
  try {
    return { valeur: await fn(), lignes: lignes.join('\n') };
  } finally {
    Object.assign(console, garde);
  }
}

/** Enregistre une valeur par les routes du coffre, comme l'admin dans /auth/cles. */
async function enregistrer(coffre, cle, valeur) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { id: 'admin' };
    next();
  });
  app.use('/cles', coffre.routes((_req, _res, next) => next()));
  const serveur = app.listen(0);
  try {
    const reponse = await fetch(`http://127.0.0.1:${serveur.address().port}/cles/${cle}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ value: valeur }) });
    assert.equal(reponse.status, 200, await reponse.text());
  } finally {
    serveur.close();
  }
}

const ligne = async (magasin, cle) => (await magasin.findAll()).find((l) => l.key === cle)?.value;
const cleDe = (valeur) => valeur.split('.')[1];
const ouvrir = (env, magasin) => journal(() => ouvrirCoffre(null, env, magasin));

// 1. Une valeur rangée avec l'ancienne clé, puis ENCRYPTION_KEY change.
const magasin = creerMagasinCles(ouvrirSqlite(':memory:'));
const { valeur: coffreA, lignes: ouvertureA } = await ouvrir({ ENCRYPTION_KEY: A }, magasin);
assert.ok(coffreA, ouvertureA);
assert.match(ouvertureA, new RegExp(`clé ${fieldKeyIdOf(A)}`), 'le journal donne l’identifiant de la clé courante');
await enregistrer(coffreA, MOT, 'mdp-ancien');
assert.equal(cleDe(await ligne(magasin, MOT)), fieldKeyIdOf(A));

const envB = { ENCRYPTION_KEY: B, HUMALIS_COFFRE_ANCIENNES_CLES: A };
const { valeur: coffreB, lignes: ouvertureB } = await ouvrir(envB, magasin);
assert.ok(coffreB, ouvertureB);
assert.equal(envB[MOT], 'mdp-ancien', ouvertureB);
ok('une valeur chiffrée avec l’ancienne clé reste lue');

assert.equal(cleDe(await ligne(magasin, MOT)), fieldKeyIdOf(B));
assert.match(ouvertureB, /1 valeur réécrite avec la clé courante/);
assert.match(ouvertureB, /HUMALIS_COFFRE_ANCIENNES_CLES peut être retirée/);
ok('l’ancienne valeur est réécrite avec la nouvelle clé au démarrage');

await enregistrer(coffreB, 'HUMALIS_EMAILS_UTILISATEUR', 'awa');
assert.equal(cleDe(await ligne(magasin, 'HUMALIS_EMAILS_UTILISATEUR')), fieldKeyIdOf(B));
ok('une nouvelle valeur prend la nouvelle clé');

const envSeule = { ENCRYPTION_KEY: B };
const { lignes: ouvertureSeule } = await ouvrir(envSeule, magasin);
assert.equal(envSeule[MOT], 'mdp-ancien', ouvertureSeule);
assert.equal(envSeule.HUMALIS_EMAILS_UTILISATEUR, 'awa');
ok('l’ancienne clé retirée, tout reste lu');

// 2. Une clé révoquée : refusée, même encore listée ; la valeur n'est pas écrasée.
const magasinR = creerMagasinCles(ouvrirSqlite(':memory:'));
await enregistrer((await ouvrir({ ENCRYPTION_KEY: A }, magasinR)).valeur, MOT, 'mdp-fuite');
const avantR = await ligne(magasinR, MOT);
const envR = { ENCRYPTION_KEY: B, HUMALIS_COFFRE_ANCIENNES_CLES: A, HUMALIS_COFFRE_CLES_REVOQUEES: ` ${fieldKeyIdOf(A)} ,autre` };
const { valeur: coffreR, lignes: ouvertureR } = await ouvrir(envR, magasinR);
assert.ok(coffreR, ouvertureR);
assert.equal(envR[MOT], undefined);
assert.equal(await ligne(magasinR, MOT), avantR);
assert.match(ouvertureR, /1 valeur illisible \(HUMALIS_EMAILS_MOT_DE_PASSE\)/);
assert.doesNotMatch(ouvertureR, /peut être retirée/);
ok('une clé révoquée est refusée, et rien n’est écrasé');

const { valeur: coffreRevoque, lignes: ouvertureRevoquee } = await ouvrir({ ENCRYPTION_KEY: A, HUMALIS_COFFRE_CLES_REVOQUEES: fieldKeyIdOf(A) }, magasinR);
assert.equal(coffreRevoque, null);
assert.match(ouvertureRevoquee, /ENCRYPTION_KEY est révoquée \(HUMALIS_COFFRE_CLES_REVOQUEES\)/);
ok('une ENCRYPTION_KEY révoquée laisse le coffre fermé');

// 3. Une ancienne clé illisible, ou plusieurs anciennes clés (base64 et hexadécimal, ordre quelconque).
const { valeur: coffreFaux, lignes: ouvertureFausse } = await ouvrir({ ENCRYPTION_KEY: B, HUMALIS_COFFRE_ANCIENNES_CLES: 'trop-courte' }, magasin);
assert.equal(coffreFaux, null);
assert.match(ouvertureFausse, /HUMALIS_COFFRE_ANCIENNES_CLES : chaque clé doit faire 32 octets/);
const magasinC = creerMagasinCles(ouvrirSqlite(':memory:'));
await enregistrer((await ouvrir({ ENCRYPTION_KEY: C }, magasinC)).valeur, MOT, 'mdp-c');
const envPlusieurs = { ENCRYPTION_KEY: B, HUMALIS_COFFRE_ANCIENNES_CLES: `${A}, ${C}, ${B}` };
await ouvrir(envPlusieurs, magasinC);
assert.equal(envPlusieurs[MOT], 'mdp-c');
assert.equal(cleDe(await ligne(magasinC, MOT)), fieldKeyIdOf(B));
ok('plusieurs anciennes clés, en base64 ou en hexadécimal');

// 4. L'ancien format d'avant la v2 (iv.étiquette.chiffré) : lu jusqu'à la date, et réécrit en v2.
const iv = randomBytes(12);
const chiffreur = createCipheriv('aes-256-gcm', Buffer.from(A, 'base64'), iv);
const chiffre = Buffer.concat([chiffreur.update('mdp-v1', 'utf8'), chiffreur.final()]);
const magasinV1 = creerMagasinCles(ouvrirSqlite(':memory:'));
await magasinV1.upsert({ key: MOT, value: [iv, chiffreur.getAuthTag(), chiffre].map((o) => o.toString('base64url')).join('.'), secret: true, updatedBy: null });
const envV1 = { ENCRYPTION_KEY: B, HUMALIS_COFFRE_ANCIENNES_CLES: A, HUMALIS_COFFRE_ANCIEN_FORMAT_JUSQUA: '2999-01-01' };
await ouvrir(envV1, magasinV1);
assert.equal(envV1[MOT], 'mdp-v1');
assert.equal(cleDe(await ligne(magasinV1, MOT)), fieldKeyIdOf(B));
ok('l’ancien format est lu jusqu’à la date, puis réécrit en v2 avec la nouvelle clé');

// 5. La double authentification : ses secrets sont réécrits avec la nouvelle clé au démarrage.
const base = ouvrirSqlite(':memory:');
const securite = creerMagasinSecuritePostgres(base);
await securite.double.preparer('u1', coffreDouble({ ENCRYPTION_KEY: A }).chiffre.encrypt('secret-u1'));
await securite.double.activer('u1', 3, ['e1']);
await securite.double.preparer('u2', coffreDouble({ ENCRYPTION_KEY: B }).chiffre.encrypt('secret-u2'));
const avantU1 = (await securite.double.lire('u1')).secret;
const { valeur: compte, lignes: journalDouble } = await journal(() => reecrireSecretsDouble(securite, { ENCRYPTION_KEY: B, HUMALIS_COFFRE_ANCIENNES_CLES: A }));
assert.deepEqual(compte, { reecrits: 1, illisibles: 0 }, journalDouble);
const apresU1 = await securite.double.lire('u1');
assert.notEqual(apresU1.secret, avantU1);
assert.equal(apresU1.actif, true);
assert.equal(apresU1.dernierPas, 3);
assert.match(journalDouble, /double authentification : 1 secret réécrit/);
const { valeur: seule } = await journal(() => reecrireSecretsDouble(securite, { ENCRYPTION_KEY: B }));
assert.deepEqual(seule, { reecrits: 0, illisibles: 0 });
// Un secret sous une clé révoquée reste tel quel, et se compte.
await securite.double.preparer('u3', coffreDouble({ ENCRYPTION_KEY: A }).chiffre.encrypt('secret-u3'));
const { valeur: revoque, lignes: journalRevoque } = await journal(() => reecrireSecretsDouble(securite, { ENCRYPTION_KEY: B, HUMALIS_COFFRE_ANCIENNES_CLES: A, HUMALIS_COFFRE_CLES_REVOQUEES: fieldKeyIdOf(A) }));
assert.deepEqual(revoque, { reecrits: 0, illisibles: 1 }, journalRevoque);
assert.match(journalRevoque, /1 secret illisible/);
// Un secret remplacé entre la lecture et l'écriture n'est pas écrasé.
assert.equal(await securite.double.remplacerSecret('u1', 'pas-le-bon', 'x'), false);
assert.equal(await securite.double.remplacerSecret('u1', apresU1.secret, coffreDouble({ ENCRYPTION_KEY: B }).chiffre.reencrypt(apresU1.secret)), true);
ok('les secrets de la double authentification sont réécrits avec la nouvelle clé');

console.log('Le changement de clé tient.');
process.exit(0);
