import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * « se connecter avec google par "auth/externe" de la source "atelier" [avec code champ "Code d’invitation"] » : la connexion Google
 * ou Apple vers une API existante. Sous le préfixe : GET fournisseurs (les identifiants de client par appareil), POST nonce (émis
 * par le serveur, à usage unique), puis POST google ou apple avec { idToken, nonce, code? } ; la réponse ouvre la session comme une
 * connexion par mot de passe. Un refus (403 non_invite, autre_adresse) est dit tel que l'API l'écrit. Sans « par … », rien ne change.
 */
const SOURCE = ['source "atelier" :', '>adresse "https://api.exemple.org"', '>session astratra', ''];
const PAGE = (ligne: string, avant: string[] = []) => programme(...SOURCE, 'page "connexion" :', '>titre "Connexion"', ...avant, '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :', `>>${ligne}`);
const GOOGLE = PAGE('se connecter avec google par "auth/externe" de la source "atelier" avec code champ "Code d\'invitation"', ['>champ texte "Code d\'invitation"']);
const APPLE = PAGE('se connecter avec apple par "auth/externe" de la source "atelier"');
const app = (s: string) => compiler(s).application!;
const tout = (f: Map<string, unknown>, motif: RegExp) => [...f].filter(([n]) => motif.test(n)).map(([, c]) => String(c)).join('\n');
const options = { nom: 'Essai', source: 'a.humalis' };

afterEach(() => vi.unstubAllGlobals());

describe('connexion Google et Apple par une source — l’analyse', () => {
  it('les trois formes passent', () => {
    expect(erreurs(GOOGLE)).toEqual([]);
    expect(erreurs(APPLE)).toEqual([]);
    expect(erreurs(PAGE('se connecter avec google par "auth/externe" de la source "atelier"'))).toEqual([]);
  });
  it('une source inconnue, ou sans session : refusée avec la ligne', () => {
    expect(erreurs(PAGE('se connecter avec google par "auth/externe" de la source "autre"')).join('\n')).toContain('aucune source « autre »');
    expect(erreurs(programme('source "s" :', '>adresse "https://a.org"', '', 'page "p" :', '>titre "P"', '>bouton "X"', '>quand l\'utilisateur clique sur "X" :', '>>se connecter avec apple par "auth" de la source "s"')).join('\n')).toContain('la source « s » ne donne pas de session');
  });
  it('« par » sans source : une phrase qui dit comment l’écrire', () => {
    expect(compiler(PAGE('se connecter avec google par "auth/externe"')).diagnostics.map((d) => d.message).join('\n')).toContain('se connecter avec google par "auth/externe" de la source "…"');
  });
});

describe('le web : le vrai transport, exécuté', () => {
  const lancer = async (reponses: Record<string, () => Response>, code?: string) => {
    const f = genererProjetMoteur(app(GOOGLE), { nom: 'e', adresse: 'http://localhost', source: 'a.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-externe-'));
    writeFileSync(join(dossier, 'package.json'), '{ "type": "module" }');
    const serveurJs = (f.get('src/humalis/serveur.js') as string).replaceAll('import.meta.env', '({})')
      .replace(/^import \{ createSessionClient, SessionExpiredError \} from '@astratra\/client';$/m, 'class SessionExpiredError extends Error {}\nconst createSessionClient = () => ({});');
    for (const [, noms, module] of serveurJs.matchAll(/import \{([^}]*)\} from '\.\/([\w-]+)\.js'/g)) {
      writeFileSync(join(dossier, `${module}.js`), noms!.split(',').map((n) => n.trim().split(' as ')[0]!).filter(Boolean).map((n) => `export const ${n} = ${n === 'signal' ? '(v) => ({ v })' : n === 'afficherMessage' ? '(m) => globalThis.__dits.push(m)' : n === 'creerCompteSecurise' ? '() => ({})' : '(...a) => undefined'};`).join('\n'));
    }
    writeFileSync(join(dossier, 'serveur.js'), serveurJs);
    const appels: { url: string; methode: string; corps: unknown }[] = [], dits: string[] = [];
    vi.stubGlobal('__dits', dits);
    vi.stubGlobal('document', { cookie: 'astratra_csrf=x' });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal('location', { origin: 'http://localhost' });
    let canal: { onmessage?: (e: unknown) => void } = {};
    vi.stubGlobal('BroadcastChannel', class { constructor() { canal = this as never; } close() {} });
    vi.stubGlobal('window', { location: { origin: 'http://localhost' }, open: (url: string) => { const etat = new URL(url).searchParams.get('state'); setTimeout(() => canal.onmessage?.({ data: { etat, idToken: 'jeton-google' } }), 0); return {}; } });
    vi.stubGlobal('fetch', async (url: string, o: RequestInit = {}) => {
      const chemin = new URL(url).pathname;
      appels.push({ url: chemin, methode: o.method ?? 'GET', corps: typeof o.body === 'string' ? JSON.parse(o.body) : undefined });
      const r = reponses[`${o.method ?? 'GET'} ${chemin}`];
      return r ? r() : new Response('{}', { status: 200 });
    });
    const { utilisateur } = (await import(/* @vite-ignore */ pathToFileURL(join(dossier, 'serveur.js')).href)) as { utilisateur: { seConnecterAvecGoogle: (e: boolean, x: unknown) => Promise<boolean> } };
    const ok = await utilisateur.seConnecterAvecGoogle(false, { prefixe: 'auth/externe', code });
    return { ok, appels, dits };
  };
  const FOURNISSEURS = () => new Response(JSON.stringify({ disponible: true, google: { web: 'client-web', ios: 'client-ios' }, apple: null }), { status: 200 });
  const NONCE = () => new Response(JSON.stringify({ nonce: 'n-serveur', expireLe: 'x', pkce: { verificateur: 'v', defi: 'd', methode: 'S256' } }), { status: 200 });

  it('fournisseurs, nonce du serveur, puis le jeton avec le code ; la session s’ouvre', async () => {
    const { ok, appels } = await lancer({ 'GET /auth/externe/fournisseurs': FOURNISSEURS, 'POST /auth/externe/nonce': NONCE, 'POST /auth/externe/google': () => new Response(JSON.stringify({ success: true, data: { token: 't', user: {} } }), { status: 200 }) }, 'INV-123');
    expect(ok).toBe(true);
    const jeton = appels.find((a) => a.url === '/auth/externe/google');
    expect(jeton?.corps).toEqual({ idToken: 'jeton-google', nonce: 'n-serveur', code: 'INV-123', etapeCode: true });
    expect(appels.map((a) => `${a.methode} ${a.url}`).slice(0, 2)).toEqual(['GET /auth/externe/fournisseurs', 'POST /auth/externe/nonce']);
  });
  it('sans code : le corps n’en porte pas', async () => {
    const { appels } = await lancer({ 'GET /auth/externe/fournisseurs': FOURNISSEURS, 'POST /auth/externe/nonce': NONCE });
    expect(appels.find((a) => a.url === '/auth/externe/google')?.corps).toEqual({ idToken: 'jeton-google', nonce: 'n-serveur', etapeCode: true });
  });
  it('un refus de l’API est dit tel quel (403 non_invite)', async () => {
    const { ok, dits } = await lancer({ 'GET /auth/externe/fournisseurs': FOURNISSEURS, 'POST /auth/externe/nonce': NONCE, 'POST /auth/externe/google': () => new Response(JSON.stringify({ code: 'non_invite', message: 'Ce compte n’a pas d’invitation.' }), { status: 403 }) });
    expect(ok).toBe(false);
    expect(dits).toEqual(['Ce compte n’a pas d’invitation.']);
  });
  it('pas de client web, ou la fonction indisponible : « pas encore réglée », rien ne part', async () => {
    const { ok, dits, appels } = await lancer({ 'GET /auth/externe/fournisseurs': () => new Response(JSON.stringify({ disponible: false, google: null, apple: null }), { status: 200 }) });
    expect(ok).toBe(false);
    expect(dits).toEqual(["La connexion avec Google n'est pas encore réglée sur le serveur."]);
    expect(appels.some((a) => a.url.endsWith('/nonce'))).toBe(false);
  });
  it('la page passe le préfixe et la valeur du champ du code', () => {
    const page = genererProjetMoteur(app(GOOGLE), { nom: 'e', adresse: 'http://localhost', source: 'a.humalis' }).get('src/couches/connexion.js') as string;
    expect(page).toMatch(/await utilisateur\.seConnecterAvecGoogle\(false, \{ prefixe: 'auth\/externe', code: [^}]+\}\)/);
  });
});

describe('Apple, Android et Windows', () => {
  it('Apple : les routes de l’API, le jeton du système, puis la session', () => {
    const swift = tout(genererProjetApple(app(GOOGLE) as never, options).fichiers, /\.swift$/);
    expect(swift).toContain('func seConnecterParAPI(_ fournisseur: String, prefixe: String, code: String?) async throws {');
    expect(swift).toMatch(/Session\.commun\.seConnecterParAPI\("google", prefixe: "auth\/externe", code: /);
    expect(tout(genererProjetApple(app(APPLE) as never, options).fichiers, /\.swift$/)).toMatch(/Session\.commun\.seConnecterParAPI\("apple", prefixe: "auth\/externe", code: nil\)/);
  });
  it('Android : Google par le gestionnaire d’identifiants ; Apple, que l’API ne propose pas sur Android, le dit', () => {
    const kt = tout(genererProjetAndroid(app(GOOGLE) as never, options).fichiers, /\.kt$/);
    expect(kt).toContain('suspend fun seConnecterParAPI(fournisseur: String, prefixe: String, code: String?) {');
    expect(kt).toMatch(/seConnecterParAPI\("google", "auth\/externe", /);
  });
  // Défaut 77 : la phrase se compile pour Windows. Google : la connexion d'une application installée
  // (tests/windows-connexion-google.test.ts) ; Apple : ces routes n'ont pas de retour https pour Windows, l'application le dit.
  it('Windows : Google par le navigateur du système ; Apple le dit, et la compilation l’avertit', () => {
    const google = genererProjetWindows(app(GOOGLE) as never, options);
    expect(google.diagnostics.filter((x) => x.gravite === 'erreur').map((x) => x.message)).toEqual([]);
    expect(tout(google.fichiers, /\.cs$/)).toContain('ConnexionGoogleHumalis.SeConnecterParAPI("auth/externe", ');
    const apple = genererProjetWindows(app(APPLE) as never, options);
    expect(apple.diagnostics.filter((x) => x.gravite === 'erreur').map((x) => x.message)).toEqual([]);
    expect(apple.diagnostics.some((x) => x.gravite === 'avertissement' && x.message.includes('« se connecter avec apple par … » sur Windows'))).toBe(true);
    expect(tout(apple.fichiers, /\.cs$/)).toContain("La connexion avec Apple n'est pas proposée sur Windows par ce serveur.");
  });
  it('Windows : dans « essayer », le refus d’Apple part comme une erreur, avec sa raison', () => {
    const essai = programme(...SOURCE, 'page "connexion" :', '>titre "Connexion"', '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :',
      '>>essayer :', '>>>se connecter avec apple par "auth/externe" de la source "atelier"', '>>si erreur :', '>>>afficher erreur raison');
    const cs = tout(genererProjetWindows(app(essai) as never, options).fichiers, /\.cs$/);
    expect(cs).toContain('if (Messages.Refuser("La connexion avec Apple n\'est pas proposée sur Windows par ce serveur.", true)) return;');
  });
});
