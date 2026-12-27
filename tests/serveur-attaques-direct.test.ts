import { beforeAll, describe, expect, it } from 'vitest';
import { BASES } from './aide-bases.js';
import { jouer } from './aide-serveur-produit.js';

/**
 * Un vrai serveur produit, attaqué par des chemins de côté : une seule personne qui prend toutes les places du temps réel, une adresse
 * e-mail écrite avec une lettre jumelle (le signe kelvin « K » devient « k »), des paramètres répétés ou imbriqués, un verbe déguisé.
 */
const SOURCE = `serveur "carnet" :
    emails
    roles client
    inscription libre comme client vers "confirmation"
    mot de passe oublie vers "nouveau"
    donnee note par compte :
        titre : texte
        rang : nombre
    donnee avis :
        texte_avis : texte
    route "notes" :
        connecte peut lire note
        connecte peut creer note
        connecte peut modifier note
        connecte peut supprimer note
    route "avis" :
        tout le monde peut lire avis
        admin peut creer avis

page "accueil" :
    variable notes = []
    variable liste_avis = []
    titre "Notes"
    quand la page se charge :
        envoyer requete vers "/api/notes" dans notes en direct
        envoyer requete vers "/api/avis" dans liste_avis en direct

page "confirmation" :
    titre "Confirmation"
    quand la page se charge :
        confirmer mon adresse

page "nouveau" :
    titre "Nouveau mot de passe"
    champ mot de passe "Nouveau"
    bouton "Choisir"
    quand l'utilisateur clique sur "Choisir" :
        choisir le mot de passe avec champ "Nouveau"
`;

const SCENARIO = (stockages: string[]) => String.raw`
import http from 'node:http';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
import { creerMagasinJetons } from './dist/src/humalis/comptes.js';
const MDP = 'Motdepasse-2026!', r = {};
process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
process.env.HUMALIS_ADRESSE_SITE = 'https://carnet.exemple.cd';
console.warn = () => {}; console.error = () => {};
const courriels = [], emails = { pret: () => true, envoyer: async (m) => { courriels.push(m); return true; } };
const usersStore = createMemoryUsersStore();
for (const [email, role] of [['kevin@exemple.cd', 'utilisateur'], ['ben@exemple.cd', 'utilisateur'], ['chef@exemple.cd', 'admin']]) await usersStore.create({ email, role, passwordHash: await hashPassword(MDP) });
const stockages = { ${stockages.map((s) => `${s}: creerStockageMemoire()`).join(', ')} };
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages, emails, jetons: creerMagasinJetons(null) });
const serveur = (app.listen ? app : app.app).listen(0, '127.0.0.1');
await new Promise((ok) => serveur.once('listening', ok));
const port = serveur.address().port, base = 'http://127.0.0.1:' + port, MOBILE = { 'x-humalis-mobile': '1' };
const q = async (m, chemin, corps, entetes = {}) => { const x = await fetch(base + chemin, { method: m, headers: { 'content-type': 'application/json', ...entetes }, body: corps === undefined ? undefined : JSON.stringify(corps) }); const t = await x.text(); let c = {}; try { c = JSON.parse(t); } catch { c = { texte: t.slice(0, 200) }; } return { statut: x.status, corps: Array.isArray(c) ? { liste: c } : c }; };
const jeton = async (email) => ({ ...MOBILE, authorization: 'Bearer ' + (await q('POST', '/auth/login', { email, password: MDP }, MOBILE)).corps.data.token });
const ouverts = [];
const ecouter = (chemin, entetes) => new Promise((fin) => { const d = http.get({ port, host: '127.0.0.1', path: chemin, headers: entetes, agent: false }, (s) => { ouverts.push(d); s.resume(); fin(s.statusCode); }); d.on('error', () => fin(0)); });
const plusieurs = async (n, chemin, entetes) => { const statuts = []; for (let i = 0; i < n; i += 20) statuts.push(...await Promise.all(Array.from({ length: Math.min(20, n - i) }, () => ecouter(chemin, entetes)))); return statuts; };
const ben = await jeton('ben@exemple.cd'), kevin = await jeton('kevin@exemple.cd');

// ─── Une seule personne prend toutes les places du temps réel ───
const prises = await plusieurs(130, '/api/notes/direct', ben);
r.placesDUnCompte = { statut: 0, corps: { ouvertes: prises.filter((s) => s === 200).length, refus: [...new Set(prises.filter((s) => s !== 200))] } };
r.lAutreEcoute = { statut: await ecouter('/api/notes/direct', kevin), corps: {} };
for (const d of ouverts.splice(0)) d.destroy();
await new Promise((ok) => setTimeout(ok, 200));
r.placesRendues = { statut: await ecouter('/api/notes/direct', ben), corps: {} };
// La même chose sans compte, sur une route ouverte à tous.
const anonymes = await plusieurs(130, '/api/avis/direct', {});
r.placesDUneAdresse = { statut: 0, corps: { ouvertes: anonymes.filter((s) => s === 200).length } };
r.leCompteEcoute = { statut: await ecouter('/api/notes/direct', kevin), corps: {} };
for (const d of ouverts.splice(0)) d.destroy();

// ─── Une adresse jumelle : « K » (kelvin) devient « k » en minuscules ───
const JUMELLE = '\u212Aevin@exemple.cd';
r.oubli = await q('POST', '/auth/forgot-password', { email: JUMELLE }, MOBILE);
await new Promise((ok) => setTimeout(ok, 150));
r.destinataires = { statut: 0, corps: { a: courriels.map((c) => [c.a].flat().join()) } };
r.inscriptionJumelle = await q('POST', '/auth/inscription', { email: JUMELLE, password: MDP }, MOBILE);
r.connexionJumelle = await q('POST', '/auth/login', { email: JUMELLE, password: 'Autre-2026!xx' }, MOBILE);

// ─── Paramètres répétés, imbriqués, démesurés ───
const note = await q('POST', '/api/notes', { titre: 'Secret de Kevin', rang: 1 }, kevin), id = note.corps.id;
r.note = note;
r.parametres = { statut: 0, corps: { statuts: await Promise.all(['?titre=a&titre=b', '?titre[]=a', '?titre[$ne]=x', '?compte=' + id, '?par=1e9&page=-1', '?' + 'a=1&'.repeat(3000), '?titre=%E0%A4%A', '?__proto__[x]=1'].map(async (p) => { const x = await q('GET', '/api/notes' + p, undefined, ben); return [x.statut, JSON.stringify(x.corps).includes('Kevin')]; })) } };

// ─── Un verbe déguisé, HEAD, et l'identifiant d'un autre ───
r.deguise = await q('POST', '/api/notes/' + id, {}, { ...ben, 'x-http-method-override': 'DELETE' });
r.parAutre = await q('PATCH', '/api/notes/' + id, { titre: 'volé' }, ben);
r.efface = await q('DELETE', '/api/notes/' + id, undefined, ben);
r.head = { statut: (await fetch(base + '/api/notes', { method: 'HEAD' })).status, corps: {} };
r.gardee = await q('GET', '/api/notes', undefined, kevin);
r.nombres = { statut: 0, corps: { statuts: await Promise.all([{ titre: 'x', rang: '1' }, { titre: ['x'], rang: 1 }, { titre: { toString: 'x' }, rang: 1 }, { titre: 'x', rang: null }, { titre: 'x', rang: 1, id: 'choisi', compte: 'autre', creeLe: 0 }].map(async (c) => (await q('POST', '/api/notes', c, ben)).statut)) } };
r.debout = await q('GET', '/sante');
console.log(JSON.stringify(r));
process.exit(0);
`;

describe.each(BASES)('chemins de côté, sur un vrai serveur produit %s', (_nom, base) => {
  let r: ReturnType<typeof jouer>;
  beforeAll(() => {
    // Lu au démarrage du serveur produit : peu de places, pour les remplir vite.
    process.env.HUMALIS_DIRECT_MAX = '120';
    try { r = jouer(SOURCE, 'attaques-direct', SCENARIO, base); } finally { delete process.env.HUMALIS_DIRECT_MAX; }
  }, 240_000);

  it('une seule personne ne prend pas toutes les places du temps réel ; fermées, elles se rendent', () => {
    expect(r.placesDUnCompte!.corps.ouvertes).toBeLessThanOrEqual(40);
    expect(r.placesDUnCompte!.corps.refus).toEqual([429]);
    expect(r.lAutreEcoute!.statut).toBe(200);
    expect(r.placesRendues!.statut).toBe(200);
  });
  it('une seule adresse sans compte non plus', () => {
    expect(r.placesDUneAdresse!.corps.ouvertes).toBeLessThanOrEqual(60);
    expect(r.leCompteEcoute!.statut).toBe(200);
  });
  it('le lien de mot de passe part à l’adresse du compte, jamais à l’adresse jumelle qui a été tapée', () => {
    expect(r.oubli!.statut).toBe(200);
    expect(r.destinataires!.corps.a).toEqual(['kevin@exemple.cd']);
    expect(r.connexionJumelle!.statut).toBe(401);
    expect(r.inscriptionJumelle!.statut).toBeLessThan(500);
  });
  it('des paramètres tordus ne montrent rien d’un autre et ne font jamais une erreur du serveur', () => {
    for (const [statut, fuite] of r.parametres!.corps.statuts as [number, boolean][]) { expect(statut).toBeLessThan(500); expect(fuite).toBe(false); }
  });
  it('un verbe déguisé, l’identifiant d’un autre, un champ mal typé : refusés', () => {
    expect([r.deguise!.statut, r.parAutre!.statut, r.efface!.statut].every((s) => s >= 400 && s < 500)).toBe(true);
    expect(r.head!.statut).toBe(401);
    expect(JSON.stringify(r.gardee!.corps)).toContain('Secret de Kevin');
    expect(r.nombres!.corps.statuts).toEqual([400, 400, 400, 400, 400]);
    expect(r.debout!.statut).toBe(200);
  });
});
