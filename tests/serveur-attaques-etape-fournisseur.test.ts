import { beforeAll, describe, expect, it } from 'vitest';
import { jouer } from './aide-serveur-produit.js';

/**
 * Un vrai serveur produit, un faux Google et un faux Apple qui signent leurs jetons : un compte qui a une deuxième étape la garde quand il
 * entre par eux. Attaques : sauter l'étape, rejouer son billet, y mettre le code ou l'appareil d'un autre compte, et la finir après que le
 * compte a changé (mot de passe changé, compte retiré).
 */
const SOURCE = `serveur "carnet" :
    emails
    connexion google
    connexion apple
    double authentification par email
    appareils de confiance pendant 30 jours
    donnee note par compte :
        titre : texte
    route "notes" :
        connecte peut lire note
        connecte peut creer note
    route "comptes" :
        seul admin peut lire comptes
        seul admin peut supprimer comptes

page "accueil" :
    titre "Notes"
`;

const SCENARIO = (stockages: string[]) => String.raw`
import { generateKeyPairSync, sign } from 'node:crypto';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
const MDP = 'Motdepasse-2026!', r = {}, ID = 'id-essai.apps.googleusercontent.com', SERVICE = 'essai.exemple.site';
Object.assign(process.env, { ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'), HUMALIS_LIMITE_CONNEXION: '1000', HUMALIS_RELAIS: '1' });
console.warn = () => {}; console.error = () => {};
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const cles = JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'cle', alg: 'RS256', use: 'sig' }] });
const vraiFetch = globalThis.fetch;
globalThis.fetch = (url, o) => /googleapis\.com|appleid\.apple\.com/.test(String(url)) ? Promise.resolve(new Response(cles, { status: 200, headers: { 'content-type': 'application/json' } })) : vraiFetch(url, o);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jeton = (iss, aud, email, sub) => { const t = Math.floor(Date.now() / 1000), c = b64({ alg: 'RS256', kid: 'cle', typ: 'JWT' }) + '.' + b64({ iss, aud, sub, email, email_verified: true, iat: t, exp: t + 600 }); return c + '.' + sign('sha256', Buffer.from(c), privateKey).toString('base64url'); };
const courriels = [], emails = { pret: () => true, envoyer: async (m) => { courriels.push(m); return true; } };
const usersStore = createMemoryUsersStore();
const comptes = {};
for (const [nom, role] of [['awa', 'user'], ['ben', 'user'], ['cle', 'user'], ['dia', 'user'], ['eva', 'user'], ['chef', 'admin']]) comptes[nom] = String((await usersStore.create({ email: nom + '@exemple.cd', role, passwordHash: await hashPassword(MDP) })).id);
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages: { ${stockages.map((s) => `${s}: creerStockageMemoire()`).join(', ')} }, emails, googleClientId: ID, identifiantsApple: () => ({ site: SERVICE }) });
const http = (app.listen ? app : app.app).listen(0, '127.0.0.1');
await new Promise((ok) => http.once('listening', ok));
const base = 'http://127.0.0.1:' + http.address().port, MOBILE = { 'x-humalis-mobile': '1' };
const csrf = /astratra_csrf=([^;]+)/.exec((await fetch(base + '/auth/me')).headers.getSetCookie().join(';'))[1];
const VISITEUR = { ...MOBILE, cookie: 'astratra_csrf=' + csrf, 'x-csrf-token': csrf };
// Chaque demande vient d'une autre adresse : la limite des essais a son propre essai, ici elle cacherait les autres refus.
let visite = 0;
const q = async (m, chemin, corps, entetes = {}) => { const x = await fetch(base + chemin, { method: m, headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.0.' + (++visite >> 8) + '.' + (visite & 255), ...entetes }, body: corps === undefined ? undefined : JSON.stringify(corps) }); return { statut: x.status, corps: await x.json().catch(() => null), cookies: x.headers.getSetCookie().join(';') }; };
const google = (nom, plus = {}, sub = 'g-' + nom) => q('POST', '/auth/google', { idToken: jeton('https://accounts.google.com', ID, nom + '@exemple.cd', sub), ...plus }, VISITEUR);
const apple = (nom, plus = {}) => q('POST', '/auth/apple', { idToken: jeton('https://appleid.apple.com', SERVICE, nom + '@exemple.cd', 'a-' + nom), ...plus }, VISITEUR);
const code = () => /\d{6}/.exec(courriels.at(-1).sujet)[0];
const session = (x) => Boolean(x.corps?.token ?? x.corps?.data?.token) || /(access|refresh|token|session)[^=;]*=[^;]{20}/i.test(x.cookies.replace(/astratra_csrf=[^;]*/g, ''));
const vu = (x) => ({ statut: x.statut, corps: { session: session(x), etape: x.corps?.data?.etape ?? 'aucune', code: x.corps?.code ?? '' } });
const verifier = (j, c, plus = {}) => q('POST', '/auth/double/verifier', { jeton: j, code: c, moyen: 'email', ...plus }, MOBILE);
const proteger = async (nom) => {
  const s = { authorization: 'Bearer ' + (await q('POST', '/auth/login', { email: nom + '@exemple.cd', password: MDP }, MOBILE)).corps.data.token };
  await q('POST', '/auth/double/moyen', { moyen: 'email', motDePasse: MDP }, s);
  await q('POST', '/auth/double/moyen/confirmer', { moyen: 'email', code: code() }, s);
  return s;
};

// Sans deuxième étape, rien ne change.
r.libre = vu(await google('ben'));
const awa = await proteger('awa');
for (const nom of ['cle', 'dia', 'eva']) await proteger(nom);

// ─── Sauter l'étape ───
r.sansLeDire = vu(await google('awa'));
r.appleSansLeDire = vu(await apple('awa'));
r.bizarre = { statut: 0, corps: {} };
for (const v of ['true', 1, [true], { a: 1 }, false]) r.bizarre.corps[JSON.stringify(v)] = vu(await google('awa', { etapeCode: v }));
const avant = courriels.length, un = await google('awa', { etapeCode: true });
r.etape = vu(un);
r.envoye = { statut: 0, corps: { courriels: courriels.length - avant, moyens: un.corps?.data?.moyens ?? null, confiance: un.corps?.data?.confiance ?? 0 } };
const billet = un.corps?.data?.jeton ?? 'aucun', bon = code();
r.billetEnSession = vu(await q('GET', '/api/notes', undefined, { authorization: 'Bearer ' + billet }));
r.billetEnRenouvellement = vu(await q('POST', '/auth/refresh', { refreshToken: billet }, MOBILE));
r.sansCode = vu(await verifier(billet, undefined));
r.billetForge = vu(await verifier(b64({ compte: comptes.awa, fin: Date.now() + 1e6, n: 'x' }) + '.' + billet.split('.')[1], bon));
r.pasEncoreLie = { statut: 0, corps: { sub: (await usersStore.findById(comptes.awa)).googleSubject ?? 'aucun' } };

// ─── Le code et l'appareil d'un autre compte ───
const deCle = await google('cle', { etapeCode: true }), codeCle = code();
r.codeDAutrui = vu(await verifier(billet, codeCle === bon ? '000000' : codeCle));
const entree = await verifier(billet, bon, { confiance: true, nomAppareil: 'Téléphone' });
r.bonCode = vu(entree);
r.lie = { statut: 0, corps: { sub: (await usersStore.findById(comptes.awa)).googleSubject ?? 'aucun' } };
r.autreGoogle = vu(await google('awa', { etapeCode: true }, 'g-voleur'));
// ─── Rejouer le billet ───
r.rejoue = vu(await verifier(billet, bon));
const appareil = entree.corps?.data?.appareil;
r.appareilDAutrui = vu(await google('cle', { etapeCode: true, appareil }));
const deux = await google('awa', { etapeCode: true, appareil });
r.appareilDAwa = vu(deux);
r.appareilTourne = { statut: 0, corps: { neuf: typeof deux.corps?.data?.appareil === 'string' && deux.corps.data.appareil !== appareil } };

// ─── L'étape ouverte, puis le compte changé ───
const deDia = await google('dia', { etapeCode: true }), codeDia = code();
await usersStore.update(comptes.dia, { passwordHash: await hashPassword('Autre-Solide-2026!') });
r.motDePasseChange = vu(await verifier(deDia.corps?.data?.jeton, codeDia));
const chef = { authorization: 'Bearer ' + (await q('POST', '/auth/login', { email: 'chef@exemple.cd', password: MDP }, MOBILE)).corps.data.token };
const deEva = await google('eva', { etapeCode: true }), codeEva = code();
r.retrait = { statut: (await q('DELETE', '/api/comptes/' + comptes.eva, undefined, chef)).statut, corps: {} };
r.compteRetire = vu(await verifier(deEva.corps?.data?.jeton, codeEva));
// Le compte n'a plus d'étape : Google ouvre de nouveau tout de suite.
r.appleEtape = vu(await apple('cle', { etapeCode: true }));
console.log(JSON.stringify(r));
process.exit(0);
`;

describe('la deuxième étape après Google ou Apple, sur un vrai serveur produit', () => {
  type Vu = { statut: number; corps: { session?: boolean; etape?: string; code?: string } & Record<string, any> };
  let r: Record<string, Vu>;
  beforeAll(() => { r = jouer(SOURCE, 'attaques-etape-fournisseur', SCENARIO, 'memoire') as never; }, 240_000);
  const refus = (x: Vu | undefined, statut: number) => expect(x).toMatchObject({ statut, corps: { session: false, etape: 'aucune' } });

  it('un compte sans deuxième étape entre comme avant', () => expect(r.libre).toMatchObject({ statut: 200, corps: { session: true } }));
  it('l’étape ne se saute pas : une application qui ne la connaît pas est refusée, les autres la reçoivent sans aucune session', () => {
    refus(r.sansLeDire, 403);
    refus(r.appleSansLeDire, 403);
    expect(r.sansLeDire!.corps.code).toBe('code_requis');
    for (const x of Object.values(r.bizarre!.corps as Record<string, Vu>)) refus(x, 403);
    expect(r.etape).toEqual({ statut: 200, corps: { session: false, etape: 'code', code: '' } });
    expect(r.appleEtape).toEqual({ statut: 200, corps: { session: false, etape: 'code', code: '' } });
    expect(r.envoye!.corps).toMatchObject({ courriels: 1, confiance: 30, moyens: [{ moyen: 'email' }] });
  });
  it('le billet n’est pas une session, ne se passe pas du code, et ne se forge pas', () => {
    refus(r.billetEnSession, 401);
    refus(r.billetEnRenouvellement, 401);
    for (const x of [r.sansCode, r.billetForge]) refus(x, 401);
  });
  it('le code d’un autre compte est refusé, le bon ouvre ; rejoué, le billet n’ouvre rien', () => {
    refus(r.codeDAutrui, 401);
    expect(r.bonCode).toMatchObject({ statut: 200, corps: { session: true } });
    refus(r.rejoue, 401);
  });
  it('un compte Google ne se lie qu’une fois l’étape passée ; un autre est refusé ensuite', () => {
    expect([r.pasEncoreLie!.corps.sub, r.lie!.corps.sub]).toEqual(['aucun', 'g-awa']);
    refus(r.autreGoogle, 403);
  });
  it('l’appareil de confiance vaut l’étape de son compte seulement', () => {
    expect(r.appareilDAutrui).toMatchObject({ statut: 200, corps: { session: false, etape: 'code' } });
    expect(r.appareilDAwa).toMatchObject({ statut: 200, corps: { session: true } });
    expect(r.appareilTourne!.corps.neuf).toBe(true);
  });
  it('une étape ouverte avant que le compte change ne finit pas', () => {
    refus(r.motDePasseChange, 401);
    expect(r.retrait!.statut).toBeLessThan(300);
    refus(r.compteRetire, 401);
  });
});
