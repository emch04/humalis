import { describe, expect, it } from 'vitest';
import { jouer } from './aide-serveur-produit.js';

/**
 * Le journal scellé en mémoire, et dans une base de documents, MySQL ou MariaDB quand leur adresse est donnée (HUMALIS_ESSAI_DOCUMENTS,
 * HUMALIS_ESSAI_MYSQL, HUMALIS_ESSAI_MARIADB) : des inscriptions simultanées, un refus après écriture, une base retouchée.
 * SQLite et PostgreSQL ont leur essai sur le vrai serveur démarré : journal-scelle.test.ts.
 */
const SOURCE = `serveur "stock" :
    donnee article :
        nom : texte
    journal scelle suivi :
        "article.creation" donne "{nom} ajouté" en anglais "{nom} added"
        "article.vente" donne "{nom} vendu"
        connecte peut lire suivi
    route "articles" :
        connecte peut lire article
        connecte peut creer article
        connecte peut faire "vendre" sur article avec prix : nombre :
            creer suivi avec type = "article.vente" et nom = article.nom et prix = prix
            si prix est inferieur a 0 :
                refuser "Un prix est positif"
        quand article est cree :
            creer suivi avec type = "article.creation" et nom = article.nom

page "accueil" :
    titre "Stock"
`;

const BASES = (['memoire', 'documents', 'mysql', 'mariadb'] as const).filter((b) => b === 'memoire' || process.env[`HUMALIS_ESSAI_${b.toUpperCase()}`]);

const SCENARIO = (genre: string) => String.raw`
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
import { creerScelleDocuments, creerScelleMemoire, creerScelleSql, preparerScellesDocuments, preparerScellesSql } from './dist/src/humalis/journal-scelle.js';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
console.warn = () => {}; console.error = () => {};
const genre = ${JSON.stringify(genre)}, nom = 'humalis_essai_scelle_' + process.pid, r = {};
let stockages, options = {}, retoucher, retirer, fin = async () => {};
if (genre === 'memoire') {
  stockages = { article: creerStockageMemoire(), suivi: creerScelleMemoire() };
} else if (genre === 'documents') {
  const { creerStockageDocuments, ouvrirDocuments, transactionDocuments } = await import('./dist/src/humalis/documents.js');
  const adresse = new URL(process.env.HUMALIS_ESSAI_DOCUMENTS); adresse.pathname = '/' + nom;
  const base = await ouvrirDocuments(adresse.href);
  // Deux exemplaires qui préparent la base ensemble.
  await Promise.all([preparerScellesDocuments(base, ['humalis_scelle_suivi']), preparerScellesDocuments(base, ['humalis_scelle_suivi'])]);
  stockages = { article: creerStockageDocuments(base, 'humalis_article', ['nom']), suivi: creerScelleDocuments(base, 'humalis_scelle_suivi') };
  options = { transaction: transactionDocuments(base, stockages) };
  retoucher = (rang) => base.collection('humalis_scelle_suivi').updateOne({ rang }, { $set: { 'entree.message': 'autre' } });
  retirer = (rang) => base.collection('humalis_scelle_suivi').deleteOne({ rang });
  fin = async () => { await base.db.dropDatabase(); await base.fermer(); };
} else {
  const { creerStockageMysql, ouvrirMysql, transactionMysql } = await import('./dist/src/humalis/mysql.js');
  const mysql = (await import('mysql2/promise')).default, url = process.env['HUMALIS_ESSAI_' + genre.toUpperCase()];
  const admin = await mysql.createConnection(url.replace(/^mariadb:/, 'mysql:'));
  await admin.query('CREATE DATABASE ' + nom);
  const adresse = new URL(url); adresse.pathname = '/' + nom;
  const base = await ouvrirMysql(adresse.href);
  await preparerScellesSql(base, ['humalis_scelle_suivi'], 'mysql');
  stockages = { article: creerStockageMysql(base, 'humalis_article', ['nom']), suivi: creerScelleSql(base, 'humalis_scelle_suivi') };
  options = { transaction: transactionMysql(base, stockages) };
  retoucher = (rang) => base.query("UPDATE humalis_scelle_suivi SET message = 'autre' WHERE rang = $1", [rang]);
  retirer = (rang) => base.query('DELETE FROM humalis_scelle_suivi WHERE rang = $1', [rang]);
  fin = async () => { await base.fermer(); await admin.query('DROP DATABASE ' + nom); await admin.end(); };
}
const usersStore = createMemoryUsersStore();
const id = String((await usersStore.create({ email: 'awa@essai.test', role: 'user', passwordHash: await hashPassword('Motdepasse-2026!') })).id);
const srv = creerServeur({ jwtSecret: 'a'.repeat(48), usersStore, stockages, ...options }).listen(0);
const q = async (m, chemin, corps, jeton, langue = 'fr') => { const x = await fetch('http://127.0.0.1:' + srv.address().port + chemin, { method: m, headers: { 'content-type': 'application/json', 'accept-language': langue, 'x-humalis-mobile': '1', ...(jeton ? { authorization: 'Bearer ' + jeton } : {}) }, ...(corps === undefined ? {} : { body: JSON.stringify(corps) }) }); return { statut: x.status, corps: await x.json().catch(() => null) }; };
const jeton = (await q('POST', '/auth/login', { email: 'awa@essai.test', password: 'Motdepasse-2026!' })).corps.data.token;
const lire = (langue) => q('GET', '/api/journaux/suivi', undefined, jeton, langue).then((x) => x.corps);
// Dix créations ensemble, puis dix ventes ensemble sur dix fiches différentes.
const articles = await Promise.all(Array.from({ length: 10 }, (_, i) => q('POST', '/api/articles', { nom: 'a' + i }, jeton)));
r.crees = articles.filter((a) => a.statut === 201).length;
r.vendus = (await Promise.all(articles.map((a, i) => q('PATCH', '/api/articles/faire/vendre/' + a.corps.id, { prix: i + 0.1 }, jeton)))).filter((a) => a.statut === 200).length;
r.refus = (await q('PATCH', '/api/articles/faire/vendre/' + articles[0].corps.id, { prix: -1 }, jeton)).statut;
const j = await lire(); r.sain = [j.intact, j.verifiees, j.entrees.map((e) => e.seq).join() === Array.from({ length: 20 }, (_, i) => 20 - i).join(), j.entrees.every((e) => e.acteur === id)];
r.anglais = /added$/.test((await lire('en')).entrees.at(-1).message);
r.sansCompte = (await q('GET', '/api/journaux/suivi')).statut;
if (retoucher) { await retirer(20); r.finRetiree = (await lire()).rupture; await retirer(5); const x = await lire(); r.retiree = x.rupture; await retoucher(2); r.retouchee = (await lire()).rupture; }
srv.close(); await fin();
console.log(JSON.stringify(r)); process.exit(0);
`;

describe('le journal scellé, base par base', () => {
  it.each(BASES)('une seule chaîne sans trou, et une retouche se voit : %s', (genre) => {
    const r = jouer(SOURCE, `journal-scelle-${genre}`, () => SCENARIO(genre), 'memoire') as Record<string, any>;
    expect(r).toEqual({
      crees: 10, vendus: 10, refus: 400, sain: [true, 20, true, true], anglais: true, sansCompte: 401,
      ...(genre === 'memoire' ? {} : { finRetiree: { raison: 'broken', position: 19 }, retiree: { raison: 'broken', position: 4 }, retouchee: { raison: 'altered', position: 1 } }),
    });
  }, 240_000);
});
