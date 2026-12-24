import { beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';

/**
 * Un voleur a copié le jeton de renouvellement d'une application (une sauvegarde, un appareil prêté). La personne se déconnecte : le
 * voleur rejoue ce jeton sur un vrai serveur produit. Le jeton court est signé ici, déjà expiré, comme celui d'une application qui a dormi.
 */
const SOURCE = 'serveur "carnet" :\n    donnee note par compte :\n        titre : texte\n    route "notes" :\n        connecte peut lire note\n        connecte peut creer note\n\npage "a" :\n    titre "A"\n';
const SCENARIO = `
import { createHmac } from 'node:crypto';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
const secret = 'Essai-Solide-2026!', jwtSecret = 'secret-de-test-assez-long-pour-les-sessions';
const usersStore = createMemoryUsersStore();
await usersStore.create({ email: 'a@essai.test', role: 'utilisateur', passwordHash: await hashPassword(secret) });
const app = creerServeur({ jwtSecret, usersStore, stockages: { note: creerStockageMemoire() } });
const ecoute = app.listen(0, '127.0.0.1');
await new Promise((pret) => ecoute.once('listening', pret));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const entetes = { 'content-type': 'application/json', 'x-humalis-mobile': '1' };
const poster = async (chemin, corps, jeton) => { const r = await fetch(base + chemin, { method: 'POST', headers: { ...entetes, ...(jeton ? { authorization: 'Bearer ' + jeton } : {}) }, body: JSON.stringify(corps) }); return { statut: r.status, corps: await r.json().catch(() => null) }; };
const lire = async (jeton) => (await fetch(base + '/api/notes', { headers: { ...entetes, authorization: 'Bearer ' + jeton } })).status;
const entrer = async () => (await poster('/auth/login', { email: 'a@essai.test', password: secret })).corps.data;
const expirer = (jeton) => {
  const [tete, corps] = jeton.split('.');
  const passe = JSON.parse(Buffer.from(corps, 'base64url').toString());
  const neuf = tete + '.' + Buffer.from(JSON.stringify({ ...passe, iat: passe.iat - 7200, exp: passe.iat - 3600 })).toString('base64url');
  return neuf + '.' + createHmac('sha256', jwtSecret).update(neuf).digest('base64url');
};
const r = {};
let s = await entrer();
r.avant = await lire(s.token);
r.sortie = (await poster('/auth/logout', {}, s.token)).statut;
r.volApresSortie = (await poster('/auth/refresh', { refreshToken: s.refreshToken })).statut;
s = await entrer();
r.algorithme = JSON.parse(Buffer.from(s.token.split('.')[0], 'base64url')).alg;
r.expire = await lire(expirer(s.token));
r.sortieExpiree = (await poster('/auth/logout', {}, expirer(s.token))).statut;
// Ce que fait l'application après ce refus : une dernière fois, puis elle ferme.
const dernier = (await poster('/auth/refresh', { refreshToken: s.refreshToken })).corps.data;
r.sortieRenouvelee = (await poster('/auth/logout', {}, dernier.token)).statut;
r.volAncien = (await poster('/auth/refresh', { refreshToken: s.refreshToken })).statut;
r.volNeuf = (await poster('/auth/refresh', { refreshToken: dernier.refreshToken })).statut;
r.sortieDUnAutre = (await poster('/auth/logout', {})).statut;
ecoute.close(); ecoute.closeAllConnections();
console.log(JSON.stringify(r));
`;
let r: Record<string, number | string>;

describe('après une déconnexion, un jeton copié ne rouvre rien (vrai serveur produit)', () => {
  beforeAll(() => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = dossierDEssai('humalis-attaques-deconnexion');
    for (const d of ['src', 'dist']) rmSync(join(dossier, d), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'carnet', source: 'carnet.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    writeFileSync(join(dossier, 'scenario.mjs'), SCENARIO);
    installerSiBesoin(dossier);
    execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
    r = JSON.parse(execFileSync('node', ['scenario.mjs'], { cwd: dossier, encoding: 'utf8' }).trim().split('\n').at(-1)!) as typeof r;
  }, 300_000);

  it('jeton court encore bon : la déconnexion ferme toute la session', () => {
    expect([r.avant, r.sortie, r.volApresSortie]).toEqual([200, 200, 401]);
  });
  it('jeton court expiré : il ne lit rien et ne ferme rien ; après le dernier renouvellement, les deux jetons sont morts', () => {
    expect([r.expire, r.sortieExpiree]).toEqual([401, 401]);
    expect([r.sortieRenouvelee, r.volAncien, r.volNeuf]).toEqual([200, 401, 401]);
  });
  it('sans jeton, personne ne déconnecte personne', () => { expect(r.sortieDUnAutre).toBe(401); });
});
