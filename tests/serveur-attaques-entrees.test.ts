import { beforeAll, describe, expect, it } from 'vitest';
import { jouer } from './aide-serveur-produit.js';

/**
 * Un vrai serveur produit, et des demandes tordues : du JSON très profond, une route ouverte à tous qu'on veut remplir, des clients qui
 * envoient lettre par lettre, et des réponses secrètes qu'un cache garderait. Rien ne passe, et le serveur sert toujours les autres.
 */
const SOURCE = `serveur "carnet" :
    emails
    double authentification par application
    donnee avis :
        texte : texte
    donnee note par compte :
        titre : texte
    route "avis" :
        tout le monde peut creer avis
        tout le monde peut lire avis
    route "notes" :
        connecte peut lire note
        connecte peut creer note

page "accueil" :
    titre "Avis"
`;
const SCENARIO = (stockages: string[]) => String.raw`
import { connect } from 'node:net';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
const MDP = 'Motdepasse-2026!', r = {};
process.env.HUMALIS_RELAIS = '1'; // Un relais devant : l'adresse du visiteur est la sienne, pas celle de cette machine, que la limite épargne.
process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
console.warn = () => {}; console.error = () => {};
const usersStore = createMemoryUsersStore();
await usersStore.create({ email: 'awa@exemple.cd', role: 'user', passwordHash: await hashPassword(MDP) });
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages: { ${stockages.map((s) => `${s}: creerStockageMemoire()`).join(', ')} } });
const http = (app.listen ? app : app.app).listen(0, '127.0.0.1');
await new Promise((ok) => http.once('listening', ok));
const port = http.address().port, base = 'http://127.0.0.1:' + port;
const q = async (m, chemin, corps, entetes = {}) => { const x = await fetch(base + chemin, { method: m, headers: { 'content-type': 'application/json', 'x-humalis-mobile': '1', ...entetes }, body: corps === undefined ? undefined : typeof corps === 'string' ? corps : JSON.stringify(corps) }); return { statut: x.status, corps: await x.json().catch(() => null), cache: x.headers.get('cache-control') ?? '' }; };

// Un visiteur, comme un navigateur : le jeton du formulaire reçu à la première visite.
const csrf = /astratra_csrf=([^;]+)/.exec((await fetch(base + '/auth/me')).headers.getSetCookie().join(';'))[1], visiteur = { cookie: 'astratra_csrf=' + csrf, 'x-csrf-token': csrf };

// ─── Du JSON très profond, partout où l'on peut écrire sans être connecté ───
const profond = (n) => '['.repeat(n) + ']'.repeat(n), objets = (n) => '{"a":'.repeat(n) + '1' + '}'.repeat(n);
r.profond = {};
for (const chemin of ['/api/avis', '/auth/login', '/auth/refresh', '/auth/double/verifier']) for (const [nom, t] of [['listes', profond(40000)], ['objets', objets(15000)], ['dans un champ', '{"texte":' + profond(40000) + ',"email":' + profond(3000) + ',"password":"x"}']]) r.profond[chemin + ' ' + nom] = (await q('POST', chemin, t, visiteur)).statut;
// Une injection cachée devant un JSON trop profond pour le pare-feu : elle ne passe à aucune profondeur.
r.cachee = [];
for (const n of [10, 500, 1000, 1500, 2000, 4000, 8000, 20000]) r.cachee.push((await q('POST', '/api/avis', '{"texte":"\' UNION SELECT a FROM b","z":' + profond(n) + '}', visiteur)).statut);
r.debout = (await q('GET', '/api/avis')).statut;

// ─── Des clients qui envoient lettre par lettre ───
const lents = Array.from({ length: 200 }, () => { const s = connect(port, '127.0.0.1'); s.on('error', () => {}); s.write('POST /api/avis HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: 90000\r\n\r\n{'); return s; });
await new Promise((ok) => setTimeout(ok, 300));
const debut = Date.now();
r.pendantLesLents = [(await q('GET', '/api/avis')).statut, Date.now() - debut < 3000];
r.delais = [http.headersTimeout > 0 && http.headersTimeout <= 60000, http.requestTimeout > 0 && http.requestTimeout <= 300000];
for (const s of lents) s.destroy();

// ─── Des réponses secrètes ───
const s = (await q('POST', '/auth/login', { email: 'awa@exemple.cd', password: MDP })).corps.data, awa = { authorization: 'Bearer ' + s.token };
r.secrets = {};
for (const [nom, x] of [['notes', await q('GET', '/api/notes', undefined, awa)], ['moi', await q('GET', '/auth/me', undefined, awa)], ['double', await q('GET', '/auth/double', undefined, awa)], ['secret', await q('POST', '/auth/double/activer', { motDePasse: MDP }, awa)]]) r.secrets[nom] = [x.statut, /no-store|private/.test(x.cache)];

// ─── Remplir une route ouverte à tous ───
const statuts = {};
for (let i = 0; i < 400; i++) { const x = await q('POST', '/api/avis', { texte: 'x' }, { ...visiteur, 'x-forwarded-for': '198.51.100.7' }); statuts[x.statut] = (statuts[x.statut] ?? 0) + 1; }
r.remplir = statuts;
r.trop = (await q('POST', '/api/avis', { texte: 'x'.repeat(2_000_000) }, visiteur)).statut;
console.log(JSON.stringify(r));
process.exit(0);
`;

describe('des demandes tordues, sur un vrai serveur produit', () => {
  let r: any;
  beforeAll(() => { r = jouer(SOURCE, 'attaques-entrees', SCENARIO, 'memoire'); }, 240_000);
  it('un JSON très profond est refusé, ne cache aucune injection au pare-feu, et laisse le serveur debout', () => {
    for (const [nom, statut] of Object.entries(r.profond as Record<string, number>)) expect([nom, statut >= 400]).toEqual([nom, true]);
    expect((r.cachee as number[]).filter((s) => s < 400)).toEqual([]);
    expect([r.cachee[0], r.debout]).toEqual([403, 200]);
  });
  it('deux cents clients très lents n’empêchent pas les autres d’être servis, et ils ont un délai', () => {
    expect(r.pendantLesLents).toEqual([200, true]);
    expect(r.delais).toEqual([true, true]);
  });
  it('ce qui est à une personne ne se garde dans aucun cache', () => {
    for (const [nom, x] of Object.entries(r.secrets as Record<string, unknown[]>)) expect([nom, ...x]).toEqual([nom, 200, true]);
  });
  it('une route ouverte à tous s’arrête : au plus trois cents envois par adresse et par quart d’heure, et rien de démesuré', () => {
    expect(r.remplir[201]).toBeLessThanOrEqual(300);
    expect(r.remplir[429]).toBeGreaterThanOrEqual(100);
    expect(r.trop).toBeGreaterThanOrEqual(400);
    expect(r.trop).toBeLessThan(500);
  });
});
