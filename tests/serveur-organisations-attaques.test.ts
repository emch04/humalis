import { describe, expect, it } from 'vitest';
import { jouer } from './aide-serveur-produit.js';

/**
 * Attaques d'un serveur de boutiques : limite de créations, « quand … est modifie » et journal scellé. Le vrai serveur produit, sur
 * SQLite et PostgreSQL (table tenue par Humalis, puis table qui existait déjà et qu'un autre programme remplit aussi).
 */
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
