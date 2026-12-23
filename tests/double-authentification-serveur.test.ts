import { describe, expect, it } from 'vitest';
import { jouer, type Reponse } from './aide-serveur-produit.js';

/**
 * Les codes par e-mail et par SMS, les appareils de confiance et le code avant de changer le mot de passe, sur le serveur
 * produit : le chemin normal, puis ce qu'essaierait un voleur. En mémoire, dans SQLite, et dans PostgreSQL quand
 * HUMALIS_ESSAI_POSTGRES donne une base.
 */
const SOURCE = `serveur "carnet" :
    emails
    double authentification par application et email et sms
    appareils de confiance pendant 30 jours
    code avant de changer le mot de passe
    donnee note :
        titre : texte
    route "notes" :
        connecte peut lire note

page "accueil" :
    titre "Notes"
`;

const SCENARIO = (genre: string) => String.raw`
import { createServer } from 'node:http';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerMagasinSecuriteMemoire, creerMagasinSecuritePostgres } from './dist/src/humalis/securite.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
const MDP = 'Motdepasse-2026!', NEUF = 'Autre-Solide-2026!';
process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
console.warn = () => {};
const r = {};
let fermer = async () => {};
let magasinSecurite = creerMagasinSecuriteMemoire();
if ('${genre}' === 'sqlite') { const { ouvrirSqlite } = await import('./dist/src/humalis/sqlite.js'); magasinSecurite = creerMagasinSecuritePostgres(ouvrirSqlite(':memory:')); }
if ('${genre}' === 'postgres') {
  const pg = (await import('pg')).default; const admin = new pg.Client(process.env.HUMALIS_ESSAI_POSTGRES); await admin.connect();
  const nom = 'humalis_double_' + process.pid; await admin.query('CREATE DATABASE ' + nom);
  const u = new URL(process.env.HUMALIS_ESSAI_POSTGRES); u.pathname = '/' + nom; const pool = new pg.Pool({ connectionString: u.href });
  magasinSecurite = creerMagasinSecuritePostgres(pool);
  fermer = async () => { await pool.end(); await admin.query('DROP DATABASE ' + nom); await admin.end(); };
}
// Un faux service de SMS, en formulaire, avec ses propres noms de champs.
const smsRecus = [];
const faux = createServer((q, s) => { let t = ''; q.on('data', (c) => (t += c)); q.on('end', () => { smsRecus.push({ t: Object.fromEntries(new URLSearchParams(t)), a: q.headers.authorization }); s.end('{}'); }); });
await new Promise((ok) => faux.listen(0, '127.0.0.1', ok));
Object.assign(process.env, { HUMALIS_SMS_ADRESSE: 'http://127.0.0.1:' + faux.address().port + '/envoi', HUMALIS_SMS_FORMAT: 'formulaire', HUMALIS_SMS_CHAMP_NUMERO: 'To', HUMALIS_SMS_CHAMP_TEXTE: 'Body', HUMALIS_SMS_CHAMPS: 'From=Carnet', HUMALIS_SMS_AUTORISATION: 'Basic abc' });
const courriels = [];
let enPanne = false;
const emails = { pret: () => true, envoyer: async (m) => { if (enPanne) return false; courriels.push(m); return true; } };
const usersStore = createMemoryUsersStore();
for (const email of ['awa@exemple.cd', 'ben@exemple.cd', 'cle@exemple.cd']) await usersStore.create({ email, role: 'utilisateur', passwordHash: await hashPassword(MDP) });
let t = 1_800_000_000_000;
let http, base;
// Un serveur neuf sur les mêmes magasins : la limite des essais par adresse (trente) repart à zéro.
const relancer = async () => {
  http?.close();
  const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages: { note: creerStockageMemoire() }, emails, magasinSecurite, horlogeSecurite: () => t });
  http = (app.listen ? app : app.app).listen(0, '127.0.0.1');
  await new Promise((ok) => http.once('listening', ok));
  base = 'http://127.0.0.1:' + http.address().port;
};
await relancer();
const q = async (m, chemin, corps, entetes = {}) => { const x = await fetch(base + chemin, { method: m, headers: { 'content-type': 'application/json', ...entetes }, body: corps === undefined ? undefined : JSON.stringify(corps) }); const texte = await x.text(); return { statut: x.status, corps: texte ? JSON.parse(texte) : {}, cookies: x.headers.getSetCookie() }; };
const codeDe = (m) => /\d{6}/.exec(m.sujet ?? m)[0];
const entrer = async (email, mdp = MDP, entetes = {}) => q('POST', '/auth/login', { email, password: mdp }, entetes);
const session = (x) => ({ authorization: 'Bearer ' + x.corps.data.token });
const MOBILE = { 'x-humalis-mobile': '1' };

// ─── Awa choisit l'e-mail ───
let awa = session(await entrer('awa@exemple.cd'));
r.sansMotDePasse = await q('POST', '/auth/double/moyen', { moyen: 'email', motDePasse: 'faux' }, awa);
r.ajout = await q('POST', '/auth/double/moyen', { moyen: 'email', motDePasse: MDP }, awa);
r.avantConfirmation = { statut: 0, corps: { ouvre: Boolean((await entrer('awa@exemple.cd')).corps.data.token) } };
r.pasDeSecretVide = await q('POST', '/auth/double/confirmer', { code: '000000' }, awa);
r.confirme = await q('POST', '/auth/double/moyen/confirmer', { moyen: 'email', code: codeDe(courriels.at(-1)) }, awa);
const secours = r.confirme.corps.codesSecours;
r.secretVide = await q('POST', '/auth/double/confirmer', { code: '328482' }, awa);
r.etat = await q('GET', '/auth/double', undefined, awa);
r.etape = await entrer('awa@exemple.cd');
const jeton = r.etape.corps.data.jeton, bon = codeDe(courriels.at(-1));
r.mauvais = await q('POST', '/auth/double/verifier', { jeton, code: bon === '111111' ? '222222' : '111111' });
r.ouvert = await q('POST', '/auth/double/verifier', { jeton, code: bon, confiance: true, nomAppareil: 'Navigateur' });
r.rejoue = await q('POST', '/auth/double/verifier', { jeton, code: bon });
// Le code d'un but ne sert pas à un autre.
t += 16 * 60_000;
await q('POST', '/auth/double/envoyer', { moyen: 'email' }, awa);
const reglage = codeDe(courriels.at(-1));
const j2 = (await entrer('awa@exemple.cd')).corps.data.jeton;
r.autreBut = await q('POST', '/auth/double/verifier', { jeton: j2, code: reglage });
r.expire = await (async () => { const c = codeDe(courriels.at(-1)); t += 4 * 60_000; const j = (await entrer('awa@exemple.cd')).corps.data.jeton; const vieux = codeDe(courriels.at(-1)); t += 11 * 60_000; const k = (await entrer('awa@exemple.cd')).corps.data.jeton; return q('POST', '/auth/double/verifier', { jeton: k, code: vieux === codeDe(courriels.at(-1)) ? '000000' : vieux }); })();
// Cinq erreurs ferment ; le bon code ne passe plus, un code de secours oui.
t += 16 * 60_000;
const j3 = (await entrer('awa@exemple.cd')).corps.data.jeton, juste = codeDe(courriels.at(-1));
for (let i = 0; i < 5; i++) await q('POST', '/auth/double/verifier', { jeton: j3, code: String((Number(juste) + i + 1) % 1_000_000).padStart(6, '0') });
r.ferme = await q('POST', '/auth/double/verifier', { jeton: j3, code: juste });
r.parSecours = await q('POST', '/auth/double/verifier', { jeton: j3, code: secours[0] });
r.secoursDeuxFois = await q('POST', '/auth/double/verifier', { jeton: j3, code: secours[0] });
await relancer();
// Trois envois par quart d'heure.
t += 16 * 60_000;
const avant = courriels.length, j4 = (await entrer('awa@exemple.cd')).corps.data.jeton;
const envois = []; for (let i = 0; i < 4; i++) envois.push((await q('POST', '/auth/double/envoyer', { jeton: j4, moyen: 'email' })).statut);
r.envois = { statut: 0, corps: { envois, partis: courriels.length - avant } };
r.envoiSansJeton = await q('POST', '/auth/double/envoyer', { moyen: 'email' });
r.moyenInactif = await q('POST', '/auth/double/envoyer', { jeton: j4, moyen: 'sms' });

await relancer();
// ─── Ben choisit le SMS, depuis une application ───
let ben = session(await entrer('ben@exemple.cd'));
r.sansPays = await q('POST', '/auth/double/moyen', { moyen: 'sms', numero: '06 12 34 56 78', motDePasse: MDP }, ben);
r.sms = await q('POST', '/auth/double/moyen', { moyen: 'sms', numero: '+33 6 12 34 56 78', motDePasse: MDP }, ben);
r.smsRecu = { statut: 0, corps: { ...smsRecus.at(-1).t, a: smsRecus.at(-1).a } };
await q('POST', '/auth/double/moyen/confirmer', { moyen: 'sms', code: codeDe(smsRecus.at(-1).t.Body) }, ben);
r.numeroChiffre = { statut: 0, corps: { clair: JSON.stringify(await magasinSecurite.protection.moyens(String((await usersStore.findByEmail('ben@exemple.cd')).id))).includes('612345678') } };
r.etapeSms = await entrer('ben@exemple.cd');
const connecte = await q('POST', '/auth/double/verifier', { jeton: r.etapeSms.corps.data.jeton, code: codeDe(smsRecus.at(-1).t.Body), confiance: true, nomAppareil: 'iPhone' }, MOBILE);
const premier = connecte.corps.data.appareil;
r.appareil = await q('POST', '/auth/appareil/connexion', { appareil: premier }, MOBILE);
const second = r.appareil.corps.data.appareil;
r.appareilNavigateur = await q('POST', '/auth/appareil/connexion', { appareil: second });
r.trafique = await q('POST', '/auth/appareil/connexion', { appareil: second.slice(0, -2) + 'zz' }, MOBILE);
r.liste = await q('GET', '/auth/appareils-confiance', undefined, session(r.appareil));
// Le premier secret, copié puis rejoué plus tard : tout se ferme.
t += 60_000;
r.copie = await q('POST', '/auth/appareil/connexion', { appareil: premier }, MOBILE);
r.apresCopie = await q('POST', '/auth/appareil/connexion', { appareil: second }, MOBILE);
r.sessionFermee = await q('GET', '/auth/appareils-confiance', undefined, session(r.appareil));

await relancer();
// ─── L'appareil de confiance dans un navigateur : le mot de passe reste, la deuxième étape disparaît ───
t += 16 * 60_000;
const e5 = await entrer('awa@exemple.cd');
const o5 = await q('POST', '/auth/double/verifier', { jeton: e5.corps.data.jeton, code: codeDe(courriels.at(-1)), confiance: true });
const cookie = (x) => x.cookies.filter((c) => c.startsWith('humalis_appareil=')).at(-1);
r.cookie = { statut: 0, corps: { cookie: cookie(o5), visible: JSON.stringify(o5.corps).includes('appareil') } };
const c1 = cookie(o5).split(';')[0];
const direct = await entrer('awa@exemple.cd', MDP, { cookie: c1 });
r.direct = { statut: direct.statut, corps: { session: Boolean(direct.corps.data?.token), renouvellementVisible: JSON.stringify(direct.corps).includes('refreshToken') } };
r.mauvaisMotDePasse = await entrer('awa@exemple.cd', 'Faux-2026!', { cookie: cookie(direct).split(';')[0] });
const pourAutre = await entrer('ben@exemple.cd', MDP, { cookie: cookie(direct).split(';')[0] });
r.autreCompte = { statut: pourAutre.statut, corps: { session: Boolean(pourAutre.corps.data?.token) } };

await relancer();
// ─── Changer le mot de passe ───
t += 16 * 60_000;
awa = session(await entrer('awa@exemple.cd', MDP, { cookie: cookie(direct).split(';')[0] }));
r.changerSansCode = await q('POST', '/auth/mot-de-passe', { actuel: MDP, nouveau: NEUF }, awa);
r.actuelFaux = await q('POST', '/auth/mot-de-passe', { actuel: 'faux', nouveau: NEUF, code: codeDe(courriels.at(-1)) }, awa);
r.changerMauvaisCode = await q('POST', '/auth/mot-de-passe', { actuel: MDP, nouveau: NEUF, code: '12' }, awa);
r.changer = await q('POST', '/auth/mot-de-passe', { actuel: MDP, nouveau: NEUF, code: codeDe(courriels.at(-1)) }, awa);
await new Promise((ok) => setTimeout(ok, 50));
r.prevenue = { statut: 0, corps: { sujet: courriels.at(-1).sujet } };
const apres = await entrer('awa@exemple.cd', NEUF, { cookie: cookie(direct).split(';')[0] });
r.appareilOublie = { statut: apres.statut, corps: { etape: apres.corps.data.etape } };

await relancer();
// ─── Une panne d'envoi ne laisse entrer personne, et ne dit pas le contraire ───
t += 16 * 60_000; enPanne = true;
const p = await entrer('awa@exemple.cd', NEUF);
r.panne = { statut: p.statut, corps: { session: Boolean(p.corps.data.token), etape: p.corps.data.etape } };
r.panneEnvoi = await q('POST', '/auth/double/envoyer', { jeton: p.corps.data.jeton, moyen: 'email' });
enPanne = false;
// Retirer le dernier moyen : la connexion redevient simple.
t += 16 * 60_000;
const p2 = await entrer('awa@exemple.cd', NEUF);
awa = session(await q('POST', '/auth/double/verifier', { jeton: p2.corps.data.jeton, code: codeDe(courriels.at(-1)) }));
r.retirerSansCode = await q('POST', '/auth/double/moyen/retirer', { moyen: 'email', code: '000000' }, awa);
await q('POST', '/auth/double/envoyer', { moyen: 'email' }, awa);
r.retirer = await q('POST', '/auth/double/moyen/retirer', { moyen: 'email', code: codeDe(courriels.at(-1)) }, awa);
r.simple = { statut: 0, corps: { session: Boolean((await entrer('awa@exemple.cd', NEUF)).corps.data.token), codes: await magasinSecurite.double.compterCodes(String((await usersStore.findByEmail('awa@exemple.cd')).id)) } };
http.close(); faux.close(); await fermer();
console.log(JSON.stringify(r));
process.exit(0);
`;

const GENRES = ['memoire', 'sqlite', ...(process.env.HUMALIS_ESSAI_POSTGRES ? ['postgres'] : [])];
describe.each(GENRES)('la double authentification sur le serveur produit (%s)', (genre) => {
  let r: Record<string, Reponse>;
  it('joue le scénario', () => { r = jouer(SOURCE, `double-${genre}`, () => SCENARIO(genre), 'memoire'); }, 300_000);
  const statuts = (...noms: string[]) => Object.fromEntries(noms.map((n) => [n, r[n]!.statut]));

  it('l\'e-mail : le mot de passe d\'abord, un code ensuite, et rien avant la confirmation', () => {
    expect(statuts('sansMotDePasse', 'ajout', 'confirme', 'mauvais', 'ouvert', 'rejoue')).toEqual({ sansMotDePasse: 403, ajout: 200, confirme: 200, mauvais: 401, ouvert: 200, rejoue: 401 });
    expect(r.ajout!.corps).toEqual({ indice: 'a•••@e•••.cd' });
    expect(r.avantConfirmation!.corps.ouvre).toBe(true);
    expect(r.confirme!.corps.codesSecours).toHaveLength(10);
    expect(r.etape!.corps.data).toMatchObject({ etape: 'code', moyens: [{ moyen: 'email', indice: 'a•••@e•••.cd' }], confiance: 30 });
    expect(JSON.stringify(r.etape!.corps)).not.toContain('token');
    expect(r.etat!.corps).toMatchObject({ actif: true, application: false, codesRestants: 10 });
  });

  it('un compte protégé par e-mail n\'a pas de secret vide à confirmer', () => {
    expect(statuts('pasDeSecretVide', 'secretVide')).toEqual({ pasDeSecretVide: 400, secretVide: 400 });
  });

  it('un code ne sert qu\'à son but, vit dix minutes, et cinq erreurs ferment', () => {
    expect(statuts('autreBut', 'expire', 'ferme', 'parSecours', 'secoursDeuxFois')).toEqual({ autreBut: 401, expire: 401, ferme: 429, parSecours: 200, secoursDeuxFois: 401 });
  });

  it('trois envois par quart d\'heure, et jamais sans preuve', () => {
    expect(r.envois!.corps).toEqual({ envois: [200, 200, 429, 429], partis: 3 });
    expect(statuts('envoiSansJeton', 'moyenInactif')).toEqual({ envoiSansJeton: 401, moyenInactif: 400 });
  });

  it('le SMS part vers le service choisi, le numéro reste chiffré', () => {
    expect(r.sansPays!.statut).toBe(400);
    expect(r.sms!.corps).toEqual({ indice: '•• •• 78' });
    expect(r.smsRecu!.corps).toMatchObject({ To: '+33612345678', From: 'Carnet', a: 'Basic abc' });
    expect(r.smsRecu!.corps.Body).toMatch(/^\d{6} est votre code/);
    expect(r.numeroChiffre!.corps.clair).toBe(false);
    expect(r.etapeSms!.corps.data).toMatchObject({ moyens: [{ moyen: 'sms', indice: '•• •• 78' }] });
  });

  it('un appareil de confiance ouvre la session ; une copie ferme tout', () => {
    expect(statuts('appareil', 'appareilNavigateur', 'trafique', 'copie', 'apresCopie', 'sessionFermee')).toEqual({ appareil: 200, appareilNavigateur: 401, trafique: 401, copie: 401, apresCopie: 401, sessionFermee: 401 });
    expect(r.liste!.corps).toMatchObject([{ nom: 'iPhone' }]);
    expect(JSON.stringify(r.liste!.corps)).not.toMatch(/empreinte|marque|avant/);
  });

  it('dans un navigateur, l\'appareil évite l\'étape, jamais le mot de passe, et la page ne le voit pas', () => {
    expect(r.cookie!.corps.cookie).toMatch(/HttpOnly; SameSite=Strict/);
    expect(r.cookie!.corps.visible).toBe(false);
    expect(r.direct!.corps).toEqual({ session: true, renouvellementVisible: false });
    expect(r.mauvaisMotDePasse!.statut).toBe(401);
    expect(r.autreCompte!.corps.session).toBe(false);
  });

  it('changer le mot de passe demande un code, prévient, et oublie les appareils', () => {
    expect(statuts('changerSansCode', 'actuelFaux', 'changerMauvaisCode', 'changer')).toEqual({ changerSansCode: 403, actuelFaux: 403, changerMauvaisCode: 401, changer: 200 });
    expect(r.changerSansCode!.corps).toMatchObject({ codeRequis: true, indice: 'a•••@e•••.cd' });
    expect(r.prevenue!.corps.sujet).toMatch(/a changé/);
    expect(r.appareilOublie!.corps.etape).toBe('code');
  });

  it('une panne d\'envoi ne laisse entrer personne ; retirer le dernier moyen demande un code', () => {
    expect(r.panne!.corps).toEqual({ session: false, etape: 'code' });
    expect(statuts('panneEnvoi', 'retirerSansCode', 'retirer')).toEqual({ panneEnvoi: 502, retirerSansCode: 401, retirer: 204 });
    expect(r.simple!.corps).toEqual({ session: true, codes: 0 });
  });
});
