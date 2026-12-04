import { beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { Machine } from '../src/machine/machine.js';
import { jouer, type Reponse } from './aide-serveur-produit.js';

/**
 * « invitations vers "https://…" » et « mot de passe oublie vers "https://…" » : un serveur partagé entre plusieurs
 * applications envoie ses liens vers une adresse complète, au lieu d'exiger la même page dans chaque application
 * qui l'inclut. Le jeton reste dans le fragment (#jeton=…), et seul https:// est accepté.
 */
const ADRESSE = 'https://compte.exemple.fr/bienvenue';
const OUBLI = 'https://compte.exemple.fr/nouveau-mot-de-passe';

const source = (invitations: string, oublie = OUBLI) => `serveur "comptes" :
    emails
    invitations vers "${invitations}"
    mot de passe oublie vers "${oublie}"
    route "equipe" :
        seul admin peut lire comptes

page "accueil" :
    titre "Accueil"
`;

const erreurs = (texte: string) =>
  compiler(texte)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => d.message);

describe('« invitations vers » et « mot de passe oublie vers » une adresse complète', () => {
  it('une adresse https:// est acceptée sans page du même nom dans l’application', () => {
    expect(erreurs(source(ADRESSE))).toEqual([]);
  });

  it('le serveur produit garde l’adresse telle quelle pour les deux liens', () => {
    const { application } = compiler(source(ADRESSE));
    const fichiers = genererProjetServeur(application!.serveurs[0]!, { nom: 'comptes', source: 'comptes.humalis' });
    const tout = [...fichiers.values()].join('\n');
    expect(tout).toContain(`pageInvitation: ${JSON.stringify(ADRESSE)}`);
    expect(tout).toContain(`pageOublie: ${JSON.stringify(OUBLI)}`);
  });

  it('une page de l’application reste une page, et une page absente reste refusée', () => {
    expect(erreurs(source('bienvenue', 'bienvenue'))[0]).toContain('« invitations vers "bienvenue" » : cette page n\'existe pas.');
  });

  it.each([
    ['http://compte.exemple.fr/bienvenue', 'ne voyage qu’en https://'],
    ['https://compte.exemple.fr/bienvenue#suite', 'sans « # »'],
    ['https://compte.exemple.fr/bien venue', 'n’est pas une adresse valable'],
    ['https://nom:secret@compte.exemple.fr/bienvenue', 'sans identifiants'],
    ['https:///bienvenue', 'n’est pas une adresse valable'],
  ])('refuse « %s »', (adresse, attendu) => {
    const messages = erreurs(source(adresse));
    expect(messages.length).toBe(1);
    expect(messages[0]).toContain(attendu);
  });

  it('« inscription libre … vers » reste une page de l’application', () => {
    const texte = `serveur "comptes" :
    emails
    roles client
    inscription libre comme client vers "${ADRESSE}"

page "accueil" :
    titre "Accueil"
`;
    expect(erreurs(texte).join('\n')).toContain('« inscription libre » ouvre une page de l’application');
  });

  it('« humalis lancer » envoie aussi le lien vers l’adresse', async () => {
    const machine = new Machine({ adresse: () => 'http://localhost:5173' });
    const charge = await machine.charger(source(ADRESSE));
    expect(charge.ok, machine.erreurs).toBe(true);
    const serveur = machine.serveur!;
    const admin = serveur.comptesDEssai[0]!.email;
    // Comme un navigateur : le cookie CSRF reçu à la première visite, renvoyé dans l'en-tête.
    const premiere = await machine.traiter({ methode: 'GET', chemin: '/auth/me', requete: new URLSearchParams(), entetes: {} });
    const csrf = /astratra_csrf=([^;]+)/.exec(([] as string[]).concat(premiere.entetes['set-cookie'] ?? []).join(';'))![1]!;
    const oubli = await machine.traiter({ methode: 'POST', chemin: '/auth/forgot-password', requete: new URLSearchParams(), entetes: { cookie: `astratra_csrf=${csrf}`, 'x-csrf-token': csrf }, corps: { email: admin } });
    expect(oubli.statut).toBe(200);
    const email = [...serveur.boite].reverse().find((e) => e.a === admin);
    expect(email?.lien).toMatch(new RegExp(`^${OUBLI.replace(/[.]/g, '\\.')}#jeton=[0-9a-f]{64}$`));
  });
});

const SCENARIO = () => `
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
import { creerEmails } from './dist/src/humalis/emails.js';
import { creerMagasinJetons } from './dist/src/humalis/comptes.js';

// Sans HUMALIS_ADRESSE_SITE : le lien a déjà son adresse, il part quand même.
delete process.env.HUMALIS_ADRESSE_SITE;
process.env.HUMALIS_LIMITE_CONNEXION = '1000';
const secret = 'Essai-Solide-2026!';
const boite = [];
const emails = creerEmails({ nom: 'Comptes', env: { HUMALIS_EMAILS_HOTE: 'localhost', HUMALIS_EMAILS_PORT: '2525', HUMALIS_EMAILS_EXPEDITEUR: 'envoi@essai.test' }, transport: async (_r, envoi) => { boite.push(envoi); } });
const usersStore = createMemoryUsersStore();
const passwordHash = await hashPassword(secret);
await usersStore.create({ email: 'admin@essai.test', role: 'admin', passwordHash });
await usersStore.create({ email: 'awa@essai.test', role: 'user', passwordHash });
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages: {}, emails, jetons: creerMagasinJetons(null) });
const ecoute = app.listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const json = { 'content-type': 'application/json' };
const r = {};

const oubli = await fetch(base + '/auth/forgot-password', { method: 'POST', headers: json, body: JSON.stringify({ email: 'awa@essai.test' }) });
await new Promise((fini) => setTimeout(fini, 200));
const pourAwa = boite.find((e) => e.a.includes('awa@essai.test'));
r.oubli = { statut: oubli.status, corps: { texte: pourAwa?.texte ?? null, html: pourAwa?.html ?? null } };

// L'admin invite, comme un navigateur : le cookie CSRF de la première visite, puis celui de la session.
const csrf = /astratra_csrf=([^;]+)/.exec((await fetch(base + '/auth/me')).headers.getSetCookie().join(';'))[1];
const connexion = await fetch(base + '/auth/login', { method: 'POST', headers: { ...json, cookie: 'astratra_csrf=' + csrf, 'x-csrf-token': csrf }, body: JSON.stringify({ email: 'admin@essai.test', password: secret }) });
const posees = connexion.headers.getSetCookie().map((c) => c.split(';')[0]);
const jeton = (/astratra_csrf=([^;]+)/.exec(posees.join(';')) ?? [null, csrf])[1];
const cookies = [...posees.filter((c) => !c.startsWith('astratra_csrf=')), 'astratra_csrf=' + jeton].join('; ');
const invitation = await fetch(base + '/auth/invitations', { method: 'POST', headers: { ...json, cookie: cookies, 'x-csrf-token': jeton }, body: JSON.stringify({ email: 'nouveau@essai.test' }) });
const pourNouveau = boite.find((e) => e.a.includes('nouveau@essai.test'));
r.invitation = { statut: invitation.status, corps: { reponse: await invitation.json().catch(() => null), texte: pourNouveau?.texte ?? null } };
ecoute.close();
ecoute.closeAllConnections();
console.log(JSON.stringify(r));
`;

describe('sur un vrai serveur produit', () => {
  let r: Record<string, Reponse>;
  beforeAll(() => {
    r = jouer(source(ADRESSE), 'lien-adresse', SCENARIO, 'memoire');
  }, 300_000);

  it('le lien du mot de passe oublié part vers l’adresse, le jeton dans le fragment, sans HUMALIS_ADRESSE_SITE', () => {
    expect(r.oubli!.statut).toBe(200);
    expect(String(r.oubli!.corps.texte)).toMatch(/https:\/\/compte\.exemple\.fr\/nouveau-mot-de-passe#jeton=[0-9a-f]{64}/);
    expect(String(r.oubli!.corps.html)).toContain('href="https://compte.exemple.fr/nouveau-mot-de-passe#jeton=');
  });

  it('l’invitation part vers l’adresse', () => {
    expect(r.invitation!.statut).toBe(200);
    expect(String(r.invitation!.corps.texte)).toMatch(/https:\/\/compte\.exemple\.fr\/bienvenue#jeton=[0-9a-f]{64}/);
  });
});
