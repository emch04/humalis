import { beforeAll, describe, expect, it } from 'vitest';
import { jouer } from './aide-serveur-produit.js';

/**
 * Une application garde un envoi « hors ligne » vers une source, et la réponse se perd : elle le renvoie avec la même clé, dans
 * « Idempotency-Key ». Quand la source est un serveur Humalis, il ne fait le travail qu'une fois, et la clé d'une personne ne dit rien
 * à une autre.
 */
const SOURCE = `serveur "carnet" :
    donnee note par compte :
        titre : texte
    route "notes" :
        connecte peut lire note
        connecte peut creer note

page "accueil" :
    titre "Notes"
`;
const SCENARIO = (stockages: string[]) => String.raw`
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
const MDP = 'Motdepasse-2026!', r = {};
console.warn = () => {}; console.error = () => {};
const usersStore = createMemoryUsersStore();
for (const email of ['awa@exemple.cd', 'ben@exemple.cd']) await usersStore.create({ email, role: 'utilisateur', passwordHash: await hashPassword(MDP) });
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages: { ${stockages.map((s) => `${s}: creerStockageMemoire()`).join(', ')} } });
const http = (app.listen ? app : app.app).listen(0, '127.0.0.1');
await new Promise((ok) => http.once('listening', ok));
const base = 'http://127.0.0.1:' + http.address().port;
const q = async (m, chemin, corps, entetes = {}) => { const x = await fetch(base + chemin, { method: m, headers: { 'content-type': 'application/json', ...entetes }, body: corps === undefined ? undefined : JSON.stringify(corps) }); return { statut: x.status, rejoue: x.headers.get('x-humalis-rejoue'), corps: await x.json().catch(() => null) }; };
const entrer = async (email) => ({ authorization: 'Bearer ' + (await q('POST', '/auth/login', { email, password: MDP }, { 'x-humalis-mobile': '1' })).corps.data.token });
const awa = await entrer('awa@exemple.cd'), ben = await entrer('ben@exemple.cd');
const cle = { 'Idempotency-Key': '0b9f3f0e-2f0e-4f0e-9d0e-7a1b2c3d4e5f' };
const notes = async (qui) => (await q('GET', '/api/notes', undefined, qui)).corps.length;
r.un = await q('POST', '/api/notes', { titre: 'a' }, { ...awa, ...cle });
r.deux = await q('POST', '/api/notes', { titre: 'a' }, { ...awa, ...cle });
r.ensemble = (await Promise.all(Array.from({ length: 8 }, () => q('POST', '/api/notes', { titre: 'b' }, { ...awa, 'Idempotency-Key': 'ensemble' })))).map((x) => x.statut).sort();
r.dAwa = await notes(awa);
r.autre = (await q('POST', '/api/notes', { titre: 'autre' }, { ...awa, ...cle })).statut;
r.ben = await q('POST', '/api/notes', { titre: 'a' }, { ...ben, ...cle });
r.deBen = await notes(ben);
r.longue = (await q('POST', '/api/notes', { titre: 'c' }, { ...awa, 'Idempotency-Key': 'x'.repeat(4000) })).statut;
r.sans = [await q('POST', '/api/notes', { titre: 'd' }, awa), await q('POST', '/api/notes', { titre: 'd' }, awa)].map((x) => x.statut);
r.finDAwa = await notes(awa);
console.log(JSON.stringify(r));
process.exit(0);
`;
let r: any;
beforeAll(async () => { r = jouer(SOURCE, 'cle-envoi', SCENARIO, 'memoire'); }, 240_000);
describe('la clé d’un envoi rejoué, sur le serveur produit', () => {
  it('ne fait le travail qu’une fois, même demandé huit fois ensemble', () => {
    expect(r.un.statut).toBe(201);
    expect(r.deux).toMatchObject({ statut: 201, rejoue: '1', corps: r.un.corps });
    expect(r.ensemble.filter((s: number) => s === 201).length).toBeGreaterThan(0);
    expect(r.ensemble.every((s: number) => s === 201 || s === 409)).toBe(true);
    expect(r.dAwa).toBe(2);
  });
  it('ne vaut que pour cette personne et ce contenu', () => {
    expect(r.autre).toBe(422);
    expect(r.ben).toMatchObject({ statut: 201, rejoue: null });
    expect(r.ben.corps.id).not.toBe(r.un.corps.id);
    expect(r.deBen).toBe(1);
  });
  it('trop longue, elle est refusée ; sans elle, rien ne change', () => {
    expect(r.longue).toBe(400);
    expect(r.sans).toEqual([201, 201]);
    expect(r.finDAwa).toBe(4);
  });
});
