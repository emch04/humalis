import { beforeAll, describe, expect, it } from 'vitest';
import { jouer } from './aide-serveur-produit.js';

/**
 * Un vrai serveur produit : un téléphone dont la session est finie (sortie, « se déconnecter partout », mot de passe changé, jeton volé
 * rejoué, compte retiré) ne reçoit plus les notifications de ce compte. Les autres appareils, et ceux des autres comptes, restent.
 */
const SOURCE = `serveur "carnet" :
    emails
    donnee note par compte :
        titre : texte
    route "notes" :
        connecte peut lire note
    route "comptes" :
        seul admin peut lire comptes
        seul admin peut supprimer comptes

page "accueil" :
    titre "Notes"
    bouton "Prévenir"
    quand l'utilisateur clique sur "Prévenir" :
        activer notifications
`;
const SCENARIO = (stockages: string[]) => String.raw`
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
const MDP = 'Motdepasse-2026!', NEUF = 'Autre-Solide-2026!', r = {}, appareils = creerStockageMemoire();
Object.assign(process.env, { HUMALIS_LIMITE_CONNEXION: '1000', HUMALIS_RELAIS: '1' });
console.warn = () => {}; console.error = () => {};
const vraie = Date.now; let avance = 0; Date.now = () => vraie() + avance;
const usersStore = createMemoryUsersStore(), ids = {};
for (const [nom, role] of [['awa', 'user'], ['ben', 'user'], ['chef', 'admin']]) ids[nom] = String((await usersStore.create({ email: nom + '@exemple.cd', role, passwordHash: await hashPassword(MDP) })).id);
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, appareils, stockages: { ${stockages.map((s) => `${s}: creerStockageMemoire()`).join(', ')} } });
const http = (app.listen ? app : app.app).listen(0, '127.0.0.1');
await new Promise((ok) => http.once('listening', ok));
const base = 'http://127.0.0.1:' + http.address().port;
let visite = 0;
const q = async (m, chemin, corps, jeton) => { const x = await fetch(base + chemin, { method: m, headers: { 'content-type': 'application/json', 'x-humalis-mobile': '1', 'x-forwarded-for': '10.0.0.' + ++visite, ...(jeton ? { authorization: 'Bearer ' + jeton } : {}) }, body: corps === undefined ? undefined : JSON.stringify(corps) }); return { statut: x.status, corps: await x.json().catch(() => null) }; };
const cle = (nom) => (nom + '-').padEnd(140, 'x');
/** Une personne entre sur un téléphone, et y active les notifications. */
const telephone = async (nom, appareil, mdp = MDP) => { const s = (await q('POST', '/auth/login', { email: nom + '@exemple.cd', password: mdp })).corps.data; const i = await q('POST', '/auth/appareils', { android: cle(appareil) }, s.token); if (i.statut !== 201) throw new Error('inscription ' + i.statut); return s; };
const la = async () => (await appareils.lister({ egal: {} })).map((a) => a.cle.split('-')[0]).sort().join(' ');
const noter = async (nom, faire) => { const x = await faire(); r[nom] = { statut: x?.statut ?? 0, corps: { la: await la() } }; /* Une fermeture vaut pour la seconde entière : la personne revient après. */ await new Promise((ok) => setTimeout(ok, 1100)); };

await telephone('ben', 'ben1');
const [un, deux] = [await telephone('awa', 'awa1'), await telephone('awa', 'awa2')];
await noter('depart', async () => {});
await noter('sortie', () => q('POST', '/auth/logout', {}, un.token));
const trois = await telephone('awa', 'awa3');
await noter('partout', () => q('POST', '/auth/logout-all', {}, trois.token));
const [garde, vole] = [await telephone('awa', 'awa4'), await telephone('awa', 'awa5')];
let change;
await noter('motDePasse', async () => (change = await q('POST', '/auth/mot-de-passe', { actuel: MDP, nouveau: NEUF }, garde.token)));
await noter('sortieApres', () => q('POST', '/auth/logout', {}, change.corps.token));
// Un jeton de renouvellement volé, déjà employé, revient après le délai de grâce : la session se ferme.
const six = await telephone('awa', 'awa6', NEUF);
const tourne = await q('POST', '/auth/refresh', { refreshToken: six.refreshToken });
await noter('tourne', async () => tourne);
avance = 60_000;
await noter('rejoue', () => q('POST', '/auth/refresh', { refreshToken: six.refreshToken }));
await telephone('awa', 'awa7', NEUF);
const chef = (await q('POST', '/auth/login', { email: 'chef@exemple.cd', password: MDP })).corps.data.token;
await noter('retire', () => q('DELETE', '/api/comptes/' + ids.awa, undefined, chef));
console.log(JSON.stringify(r));
process.exit(0);
`;

describe('un téléphone dont la session est finie ne reçoit plus rien', () => {
  let r: Record<string, { statut: number; corps: { la: string } }>;
  beforeAll(() => { r = jouer(SOURCE, 'attaques-notifications', SCENARIO, 'memoire') as never; }, 240_000);
  const vu = (nom: string) => [r[nom]!.statut < 300, r[nom]!.corps.la];
  it('la sortie retire cet appareil seulement ; « se déconnecter partout » les retire tous', () => {
    expect(vu('depart')).toEqual([true, 'awa1 awa2 ben1']);
    expect(vu('sortie')).toEqual([true, 'awa2 ben1']);
    expect(vu('partout')).toEqual([true, 'ben1']);
  });
  it('un mot de passe changé garde l’appareil d’où il est changé, avec sa nouvelle session', () => {
    expect(vu('motDePasse')).toEqual([true, 'awa4 ben1']);
    expect(vu('sortieApres')).toEqual([true, 'ben1']);
  });
  it('un jeton volé rejoué, ou un compte retiré, emporte l’appareil', () => {
    expect(vu('tourne')).toEqual([true, 'awa6 ben1']);
    expect([r.rejoue!.statut, r.rejoue!.corps.la]).toEqual([401, 'ben1']);
    expect(vu('retire')).toEqual([true, 'ben1']);
  });
});
