import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { compiler } from '../../src/compilateur.js';
import { COMPTE_SECURISE_JS } from '../../src/cibles/commun/donnees-comptes-web.js';
import { SESSION_ACTIVE_JS } from '../../src/cibles/commun/session-active-web.js';
import { serveurJs } from '../../src/cibles/moteur/serveur.js';

const programme = `source "boutique" :
    adresse "https://boutique.exemple"
    enveloppe "data"
    erreur dans "message"
    session astratra
    donnee produit :
        id : texte
    route "api/produits" :
        lire une liste de produit dans "produits"

page "accueil" :
    titre "Bonjour"
`;

const compilation = compiler(programme);
const application = compilation.application!;
if (!application) throw new Error('le programme de test ne compile pas : ' + JSON.stringify(compilation.diagnostics));

const messages: [string, string, unknown?][] = [];
const signalUrl = 'data:text/javascript,' + encodeURIComponent('export const nettoyer = () => {}; export const signal = (v) => ({ get v() { return v; }, set v(n) { v = n; } });');
const outilsUrl = 'data:text/javascript,' + encodeURIComponent("export const afficherMessage = (...args) => globalThis.__messages.push(args);");
const clientUrl = 'data:text/javascript,' + encodeURIComponent(`export class SessionExpiredError extends Error {}
export const createSessionClient = ({ request, refresh }) => ({ call: async (_chemin, lancer) => {
  try { return await request('', lancer); }
  catch (erreur) { if (erreur.status !== 401) throw erreur; await refresh(); return request('', lancer); }
} });`);

async function charger(code: string) {
  const prepare = code
    .replace("'./moteur.js'", JSON.stringify(signalUrl))
    .replace("'./outils.js'", JSON.stringify(outilsUrl))
    .replace("'@astratra/client'", JSON.stringify(clientUrl))
    .replace("'./compte-securise.js'", JSON.stringify('data:text/javascript,' + encodeURIComponent(COMPTE_SECURISE_JS)))
    .replace("'./session-active.js'", JSON.stringify('data:text/javascript,' + encodeURIComponent(SESSION_ACTIVE_JS)))
    .replaceAll('import.meta.env', '({})');
  return import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(prepare)}#${Math.random()}`) as Promise<any>;
}

function reponse(corps: unknown, statut = 200, entetes: Record<string, string> = {}) {
  return new Response(JSON.stringify(corps), { status: statut, headers: entetes });
}

afterEach(() => { vi.unstubAllGlobals(); messages.length = 0; });

describe('serveur du moteur', () => {
  it('omet les sources et la session absentes du programme', () => {
    const simple = compiler('page "accueil" :\n    titre "Bonjour"\n').application!;
    const code = serveurJs({ application: simple, session: false, sessionDuServeur: false });
    expect(code).not.toContain('const SOURCES =');
    expect(code).not.toContain('export const utilisateur');
    expect(code).not.toContain('export async function televerser');
  });

  it('charge un module simple et partage deux lectures simultanées', async () => {
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('document', { cookie: 'astratra_csrf=jeton%20test' });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
    const fetch = vi.fn().mockResolvedValue(reponse([{ id: 1 }], 200, { 'Cache-Control': 'public, max-age=30' }));
    vi.stubGlobal('fetch', fetch);
    const code = serveurJs({ application, session: false, sessionDuServeur: false });
    expect(code).not.toContain("from 'react'");
    expect(code).not.toContain('export const utilisateur');
    expect(code).not.toContain('export async function televerser');
    const module = await charger(code);
    const [a, b] = await Promise.all([module.serveur.lire('/api/produits', []), module.serveur.lire('/api/produits', [])]);
    expect([a, b]).toEqual([[{ id: 1 }], [{ id: 1 }]]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(module.derniereRequete('liste')()).toBe(true);
    const premiere = module.derniereRequete('liste');
    module.derniereRequete('liste');
    expect(premiere()).toBe(false);
  });

  it('envoie le CSRF, garde la valeur en échec et compte les refus', async () => {
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('document', { cookie: 'astratra_csrf=jeton%20test' });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
    const fetch = vi.fn().mockResolvedValueOnce(reponse({ erreur: 'prix invalide' }, 400));
    vi.stubGlobal('fetch', fetch);
    const { serveur } = await charger(serveurJs({ application, session: false, sessionDuServeur: false }));
    expect(await serveur.envoyer('/api/produits', { prix: 4 }, { ancien: true })).toEqual({ ancien: true });
    expect(fetch.mock.calls[0][1].headers.get('x-csrf-token')).toBe('jeton test');
    expect(fetch.mock.calls[0][1].body).toBe('{"prix":4}');
    expect(serveur.raison()).toBe('Prix invalide.');
    expect(serveur.echecs()).toBe(1);
    expect(messages).toEqual([['Prix invalide.', 'erreur', undefined]]);
  });

  it('lit une source avec enveloppe, filtre, état et cookies', async () => {
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('document', { cookie: 'astratra_csrf=abc' });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
    const fetch = vi.fn().mockResolvedValue(reponse({ data: { produits: [{ id: 2 }] } }));
    vi.stubGlobal('fetch', fetch);
    const { serveur, REPOS } = await charger(serveurJs({ application, session: false, sessionDuServeur: false }));
    const etats: unknown[] = [];
    const valeur = await serveur.lire('api/produits', [], { source: 'boutique', filtres: { categorie: 'livres', vide: null }, dans: 'produits', suivi: (etat: unknown) => etats.push(etat) });
    expect(valeur).toEqual([{ id: 2 }]);
    expect(fetch.mock.calls[0][0]).toBe('https://boutique.exemple/api/produits?categorie=livres');
    expect(fetch.mock.calls[0][1].credentials).toBe('include');
    expect(etats).toEqual([{ statut: 'chargement', message: '' }, REPOS]);
  });

  it('met à jour les accesseurs réactifs de la session', async () => {
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('document', { cookie: '' });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reponse({ data: { id: 'u1', email: 'a@b.fr', role: 'admin' } })));
    const code = serveurJs({ application, session: true, sessionDuServeur: false });
    const { utilisateur, relireSession } = await charger(code);
    expect(utilisateur.pret).toBe(false);
    await relireSession();
    expect(utilisateur.personne.id).toBe('u1');
    expect(utilisateur.pret).toBe(true);
    expect(utilisateur.connecte).toBe(true);
    expect(utilisateur.admin).toBe(true);
  });

  it('garde la valeur sur un 404 local et donne la phrase du 401', async () => {
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('document', { cookie: '' });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(reponse({}, 404)).mockResolvedValueOnce(reponse({}, 401)));
    const { serveur } = await charger(serveurJs({ application, session: false, sessionDuServeur: false }));
    expect(await serveur.lire('/api/absent', ['ancien'])).toEqual(['ancien']);
    expect(serveur.echecs()).toBe(0);
    expect(await serveur.lire('/api/prive', null)).toBeNull();
    expect(serveur.raison()).toBe('Connectez-vous pour continuer.');
    expect(messages).toEqual([['Connectez-vous pour continuer.', 'erreur', undefined]]);
  });

  it('partage puis garde la lecture d’une source et signale son 404', async () => {
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('document', { cookie: '' });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
    const avecCache = structuredClone(application);
    avecCache.sources[0].cache = 30;
    avecCache.sources[0].essais = 0;
    const fetch = vi.fn().mockResolvedValueOnce(reponse({ data: { produits: [1] } })).mockResolvedValueOnce(reponse({}, 404));
    vi.stubGlobal('fetch', fetch);
    const { serveur } = await charger(serveurJs({ application: avecCache, session: false, sessionDuServeur: false }));
    const options = { source: 'boutique', dans: 'produits' };
    expect(await serveur.lire('api/produits', [], options)).toEqual([1]);
    expect(await serveur.lire('api/produits', [], options)).toEqual([1]);
    expect(fetch).toHaveBeenCalledTimes(1);
    const etats: unknown[] = [];
    expect(await serveur.lire('api/absent', ['ancien'], { source: 'boutique', suivi: (etat: unknown) => etats.push(etat) })).toEqual(['ancien']);
    expect(etats.at(-1)).toEqual({ statut: 'introuvable', message: "Ce que vous cherchez n'existe pas." });
    expect(serveur.echecs()).toBe(1);
  });

  it('renouvelle une session locale sur 401 avant de relire', async () => {
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('document', { cookie: '' });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const sansSource = compiler('page "accueil" :\n    titre "Bonjour"\n').application!;
    const fetch = vi.fn()
      .mockResolvedValueOnce(reponse({}, 401))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(reponse([{ id: 3 }]));
    vi.stubGlobal('fetch', fetch);
    const { serveur } = await charger(serveurJs({ application: sansSource, session: true, sessionDuServeur: true }));
    expect(await serveur.lire('/api/produits', [])).toEqual([{ id: 3 }]);
    expect(fetch.mock.calls.map((appel) => appel[0])).toEqual(['/api/produits', '/auth/refresh', '/api/produits']);
    expect(messages).toEqual([]);
  });

  it('réessaie une lecture de source, jamais un envoi refusé', async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal('__messages', messages);
      vi.stubGlobal('document', { cookie: '' });
      vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
      const avecEssai = structuredClone(application);
      avecEssai.sources[0].essais = 1;
      const fetch = vi.fn()
        .mockResolvedValueOnce(reponse({}, 503))
        .mockResolvedValueOnce(reponse({ data: { produits: [2] } }))
        .mockResolvedValueOnce(reponse({ message: 'refusé' }, 503));
      vi.stubGlobal('fetch', fetch);
      const { serveur } = await charger(serveurJs({ application: avecEssai, session: false, sessionDuServeur: false }));
      const lecture = serveur.lire('api/produits', [], { source: 'boutique', dans: 'produits' });
      await vi.runAllTimersAsync();
      expect(await lecture).toEqual([2]);
      expect(await serveur.envoyer('api/produits', { nom: 'x' }, null, { source: 'boutique', silencieux: true })).toBeNull();
      expect(fetch).toHaveBeenCalledTimes(3);
      expect(messages).toEqual([]);
    } finally { vi.useRealTimers(); }
  });

  it('téléverse un fichier avec progression et le CSRF de la source', async () => {
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('document', { cookie: 'astratra_csrf=photo%20jeton' });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
    const fichier = compiler(readFileSync('exemples/fichier.humalis', 'utf8')).application!;
    expect(fichier).toBeDefined();
    class Xhr {
      static dernier: Xhr;
      upload: { onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void } = {};
      onload?: () => void;
      responseText = '{"data":{"fichier":"/photos/1.jpg"}}';
      status = 201;
      withCredentials = false;
      timeout = 0;
      entetes = new Map<string, string>();
      constructor() { Xhr.dernier = this; }
      open(_methode: string, _adresse: string) {}
      setRequestHeader(nom: string, valeur: string) { this.entetes.set(nom, valeur); }
      send(_corps: unknown) { this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 }); this.onload?.(); }
    }
    vi.stubGlobal('XMLHttpRequest', Xhr);
    const { televerser } = await charger(serveurJs({ application: fichier, session: false, sessionDuServeur: false }));
    expect(televerser).toBeTypeOf('function');
    const progression: number[] = [];
    const suivi: unknown[] = [];
    const choisi = { nom: 'photo.jpg', brut: new Blob(['a'], { type: 'image/jpeg' }) };
    expect(await televerser(choisi, 'api/shop/photos', { source: 'boutique', corpsBrut: true, progression: (n: number) => progression.push(n), suivi: (e: unknown) => suivi.push(e) }, null)).toBe('/photos/1.jpg');
    expect(Xhr.dernier.entetes.get('x-csrf-token')).toBe('photo jeton');
    expect(Xhr.dernier.withCredentials).toBe(true);
    expect(progression).toEqual([0, 50, 100]);
    expect(suivi.at(-1)).toEqual({ statut: 'repos', message: '' });
  });

  it('respecte le silence et le message 429 de la source', async () => {
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('document', { cookie: '' });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
    const sansEssai = structuredClone(application);
    sansEssai.sources[0].essais = 0;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(reponse({}, 429)).mockResolvedValueOnce(reponse({}, 429)));
    const { serveur } = await charger(serveurJs({ application: sansEssai, session: false, sessionDuServeur: false }));
    const temoin = { tait: true };
    expect(await serveur.lire('api/produits', [], { source: 'boutique', temoin })).toEqual([]);
    expect(serveur.raison()).toBe('Trop de demandes en peu de temps. Patientez un moment, puis réessayez.');
    expect(messages).toEqual([]);
    expect(temoin).toEqual({ tait: true, refuse: true, raison: serveur.raison(), statut: 429 });
    await serveur.lire('api/produits', [], { source: 'boutique' });
    expect(messages).toEqual([['Trop de demandes en peu de temps. Patientez un moment, puis réessayez.', 'erreur', undefined]]);
  });

  it('réduit une image choisie avant de l’envoyer en JSON', async () => {
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
    const toile = { width: 0, height: 0, getContext: () => ({ fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() }), toDataURL: () => 'data:image/jpeg;base64,photo' };
    vi.stubGlobal('document', { cookie: '', createElement: () => toile });
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 960, height: 480 }));
    const fetch = vi.fn().mockResolvedValue(reponse({ ok: true }));
    vi.stubGlobal('fetch', fetch);
    const { serveur } = await charger(serveurJs({ application, session: false, sessionDuServeur: false }));
    const brut = new File(['photo'], 'photo.png', { type: 'image/png' });
    await serveur.envoyer('/api/produits', { photo: { brut } }, null);
    expect([toile.width, toile.height]).toEqual([480, 240]);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ photo: 'data:image/jpeg;base64,photo' });
  });

  it('force une lecture fraîche après un envoi sur la même route', async () => {
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('document', { cookie: '' });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
    const fetch = vi.fn()
      .mockResolvedValueOnce(reponse([1], 200, { 'Cache-Control': 'public, max-age=30' }))
      .mockResolvedValueOnce(reponse({ id: 2 }))
      .mockResolvedValueOnce(reponse([1, 2]));
    vi.stubGlobal('fetch', fetch);
    const { serveur } = await charger(serveurJs({ application, session: false, sessionDuServeur: false }));
    await serveur.lire('/api/produits', []);
    await serveur.envoyer('/api/produits', { id: 2 }, null);
    expect(await serveur.lire('/api/produits', [])).toEqual([1, 2]);
    expect(fetch.mock.calls[2][1].cache).toBe('no-cache');
  });

  it('après une action (« faire »), la liste de sa route et toutes les autres lectures sont relues au serveur (essai du 4 déc. par le relais)', async () => {
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('document', { cookie: '' });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
    const fetch = vi.fn()
      .mockResolvedValueOnce(reponse([{ stock: 5 }], 200, { 'Cache-Control': 'public, max-age=30' }))
      .mockResolvedValueOnce(reponse([], 200, { 'Cache-Control': 'public, max-age=30' }))
      .mockResolvedValueOnce(reponse({ id: '7' }))
      .mockResolvedValueOnce(reponse([{ stock: 3 }]))
      .mockResolvedValueOnce(reponse([{ produit: '7' }]));
    vi.stubGlobal('fetch', fetch);
    const { serveur } = await charger(serveurJs({ application, session: false, sessionDuServeur: false }));
    await serveur.lire('/api/produits', []);
    await serveur.lire('/api/mouvements', []);
    // « faire "reserver" sur p » : PATCH /api/produits/faire/reserver/7. La liste /api/produits a changé, et l'action
    // a pu changer d'autres routes (un mouvement créé, un autre service prévenu) : aucune lecture ne vient du cache.
    await serveur.modifier('/api/produits/faire/reserver', '7', {});
    expect(fetch.mock.calls[2][0]).toContain('/api/produits/faire/reserver/7');
    expect(await serveur.lire('/api/produits', [])).toEqual([{ stock: 3 }]);
    await serveur.lire('/api/mouvements', []);
    expect(fetch.mock.calls[3][1].cache).toBe('no-cache');
    expect(fetch.mock.calls[4][1].cache).toBe('no-cache');
  });

  it('applique le jeton public et le remplacement PUT d’une source', async () => {
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('document', { cookie: 'astratra_csrf=csrf' });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
    const avecJeton = structuredClone(application);
    avecJeton.sources[0].jetonPublic = { valeur: 'public', place: { genre: 'parametre', nom: 'cle' } };
    const fetch = vi.fn().mockResolvedValueOnce(reponse({ data: { id: 'a b' } })).mockResolvedValueOnce(reponse({ data: { id: 'a b' } }));
    vi.stubGlobal('fetch', fetch);
    const { serveur } = await charger(serveurJs({ application: avecJeton, session: false, sessionDuServeur: false }));
    expect(await serveur.lireUn('api/produits/:id', 'a b', null, { source: 'boutique' })).toEqual({ id: 'a b' });
    await serveur.modifier('api/produits/:id', 'a b', { nom: 'Livre' }, { source: 'boutique', remplacement: true });
    expect(fetch.mock.calls.map((appel) => appel[0])).toEqual([
      'https://boutique.exemple/api/produits/a%20b?cle=public',
      'https://boutique.exemple/api/produits/a%20b?cle=public',
    ]);
    expect(fetch.mock.calls[1][1].method).toBe('PUT');
    expect(fetch.mock.calls[1][1].headers.get('x-csrf-token')).toBe('csrf');
  });

  it('effectue la connexion, les actions du compte et la déconnexion', async () => {
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('document', { cookie: 'astratra_csrf=abc' });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
    const replaceState = vi.fn();
    vi.stubGlobal('window', { location: { hash: '#jeton=lien', pathname: '/', search: '' }, history: { replaceState } });
    const fetch = vi.fn((adresse: string) => {
      if (adresse.endsWith('/auth/me')) return Promise.resolve(reponse({ data: { id: 'u1', role: 'membre' } }));
      return Promise.resolve(reponse({ ok: true }));
    });
    vi.stubGlobal('fetch', fetch);
    const { utilisateur } = await charger(serveurJs({ application, session: true, sessionDuServeur: false }));
    expect(await utilisateur.seConnecter('a@b.fr', 'secret')).toBe(true);
    expect(utilisateur.connecte).toBe(true);
    expect(await utilisateur.inviter('b@c.fr', 'membre')).toBe(true);
    expect(await utilisateur.demanderLienMotDePasse('a@b.fr')).toBe(true);
    expect(await utilisateur.choisirMotDePasse('nouveau')).toBe(true);
    expect(await utilisateur.changerMotDePasse('ancien', 'nouveau')).toBe(true);
    await utilisateur.seDeconnecter();
    expect(replaceState).toHaveBeenCalledWith(null, '', '/');
    expect(fetch.mock.calls.some((appel) => appel[0] === 'https://boutique.exemple/auth/logout')).toBe(true);
    expect(fetch.mock.calls.find((appel) => appel[0] === 'https://boutique.exemple/auth/login')?.[1].headers.get('x-csrf-token')).toBe('abc');
  });
});

/**
 * Le renouvellement de session du moteur, face à un double fidèle du pack @astratra/client : un seul renouvellement
 * pour plusieurs requêtes refusées en même temps, la requête relancée une fois, et seul un refus (400, 401, 403)
 * du renouvellement ferme la session.
 */
describe('serveur du moteur — le renouvellement de session', () => {
  const doubleDuPack = 'data:text/javascript,' + encodeURIComponent(`export class SessionExpiredError extends Error {}
export function createSessionClient({ request, refresh, currentSubject = () => null }) {
  let enCours = null;
  return {
    async call(chemin, lancer) {
      const auteur = currentSubject(), parti = () => auteur !== null && currentSubject() !== auteur;
      try {
        return await request(chemin, lancer);
      } catch (erreur) {
        if (erreur.status !== 401) throw erreur;
        if (parti()) throw new SessionExpiredError();
        enCours ??= Promise.resolve().then(refresh).finally(() => { enCours = null; });
        try {
          await enCours;
        } catch (refus) {
          if (parti()) throw new SessionExpiredError();
          if (![400, 401, 403].includes(refus.status)) throw refus;
          throw new SessionExpiredError();
        }
        if (parti()) throw new SessionExpiredError();
        return request(chemin, lancer);
      }
    },
  };
}`);
  const sansSource = compiler('page "accueil" :\n    titre "Bonjour"\n').application!;
  let stockage: Map<string, string>;
  const chargerAvecLePack = async () => {
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('document', { cookie: '' });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} });
    stockage = new Map();
    vi.stubGlobal('localStorage', { getItem: (c: string) => stockage.get(c) ?? null, setItem: (c: string, v: string) => void stockage.set(c, v), removeItem: (c: string) => void stockage.delete(c) });
    const code = serveurJs({ application: sansSource, session: true, sessionDuServeur: true }).replace("'@astratra/client'", JSON.stringify(doubleDuPack));
    return charger(code);
  };

  it('plusieurs requêtes refusées en même temps : un seul renouvellement, puis chacune relancée une fois', async () => {
    const { serveur } = await chargerAvecLePack();
    let valide = false;
    const fetch = vi.fn(async (adresse: string) => {
      if (adresse === '/auth/refresh') {
        valide = true;
        return new Response(null, { status: 204 });
      }
      return valide ? reponse([adresse]) : reponse({}, 401);
    });
    vi.stubGlobal('fetch', fetch);
    const lues = await Promise.all([serveur.lire('/api/a', []), serveur.lire('/api/b', []), serveur.lire('/api/c', [])]);
    expect(lues).toEqual([['/api/a'], ['/api/b'], ['/api/c']]);
    expect(fetch.mock.calls.filter(([adresse]) => adresse === '/auth/refresh')).toHaveLength(1);
    const renouvellement = fetch.mock.calls.find(([adresse]) => adresse === '/auth/refresh')![1] as RequestInit;
    expect(renouvellement).toMatchObject({ method: 'POST', credentials: 'same-origin' });
    // La langue de la page part avec chaque appel (Accept-Language).
    expect(new Headers(renouvellement.headers).get('Accept-Language')).toBe('fr');
    expect(messages).toEqual([]);
  });

  it('session expirée : le message clair une seule fois, la personne oubliée, la trace effacée', async () => {
    const { serveur, utilisateur } = await chargerAvecLePack();
    stockage.set('humalis.session', '1');
    vi.stubGlobal('fetch', async () => reponse({}, 401));
    await Promise.all([serveur.lire('/api/a', []), serveur.lire('/api/b', [])]);
    expect(messages.map(([texte]) => texte)).toEqual(['Votre session a expiré. Connectez-vous de nouveau.']);
    expect(utilisateur.connecte).toBe(false);
    expect(stockage.size).toBe(0);
  });

  it('une demande d’Alice refusée quand Bob est connecté : ni renvoyée sous Bob, ni fin de la session de Bob', async () => {
    const bus = new EventTarget();
    vi.stubGlobal('addEventListener', bus.addEventListener.bind(bus));
    vi.stubGlobal('dispatchEvent', bus.dispatchEvent.bind(bus));
    const { serveur, utilisateur } = await chargerAvecLePack();
    let qui: string | null = null, repondre!: () => void;
    const lente = new Promise<void>((ok) => { repondre = ok; });
    const recues: string[] = [];
    vi.stubGlobal('fetch', async (adresse: string, init: RequestInit = {}) => {
      recues.push(`${init.method ?? 'GET'} ${adresse} ${qui}`);
      if (adresse === '/auth/login') { qui = JSON.parse(String(init.body)).email; return reponse({ data: {} }); }
      if (adresse === '/auth/logout') { qui = null; return reponse({}); }
      if (adresse === '/auth/me') return qui ? reponse({ data: { id: qui, email: qui } }) : reponse({}, 401);
      if (adresse === '/auth/refresh') return qui ? new Response(null, { status: 204 }) : reponse({}, 401);
      const auteur = qui;
      if (auteur === 'alice') await lente;
      return auteur === 'alice' ? reponse({}, 401) : reponse({ ok: auteur });
    });
    expect(await utilisateur.seConnecter('alice', 'x')).toBe(true);
    const envoi = serveur.envoyer('/api/virements', { montant: 5 });
    await new Promise((ok) => setTimeout(ok, 5));
    await utilisateur.seDeconnecter();
    expect(await utilisateur.seConnecter('bob', 'x')).toBe(true);
    messages.length = 0;
    recues.length = 0;
    repondre();
    await envoi;
    expect(recues).toEqual([]);
    expect(utilisateur.personne?.id).toBe('bob');
    expect(messages).toEqual([]);
  });

  it('un visiteur qui ne s’est jamais connecté : « connectez-vous », pas « expirée »', async () => {
    const { serveur } = await chargerAvecLePack();
    vi.stubGlobal('fetch', async () => reponse({}, 401));
    await serveur.lire('/api/a', []);
    expect(messages.map(([texte]) => texte)).toEqual(['Connectez-vous pour continuer.']);
  });

  it('une coupure du réseau pendant le renouvellement ne ferme pas la session', async () => {
    const { serveur } = await chargerAvecLePack();
    stockage.set('humalis.session', '1');
    vi.stubGlobal('fetch', async (adresse: string) => {
      if (adresse === '/auth/refresh') throw new TypeError('réseau coupé');
      return reponse({}, 401);
    });
    await serveur.lire('/api/a', []);
    expect(messages.map(([texte]) => texte)).toEqual(["Le serveur n'a pas répondu. Réessayez dans un instant."]);
    expect(stockage.get('humalis.session')).toBe('1');
  });

  it('une limite atteinte (429) ne ferme pas la session non plus, et ne montre pas un mot technique', async () => {
    const { serveur } = await chargerAvecLePack();
    stockage.set('humalis.session', '1');
    vi.stubGlobal('fetch', async (adresse: string) => reponse({}, adresse === '/auth/refresh' ? 429 : 401));
    await serveur.lire('/api/a', []);
    expect(messages.map(([texte]) => texte)).toEqual(["Le serveur n'a pas répondu. Réessayez dans un instant."]);
    expect(stockage.get('humalis.session')).toBe('1');
  });
});

describe('serveur du moteur — les lectures gardées', () => {
  const sansSource = compiler('page "accueil" :\n    titre "Bonjour"\n').application!;
  const chargerSansSession = async () => {
    vi.stubGlobal('__messages', messages);
    vi.stubGlobal('document', { cookie: 'astratra_csrf=jeton' });
    const onglet = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (c: string) => onglet.get(c) ?? null, setItem: (c: string, v: string) => void onglet.set(c, v) });
    return { module: await charger(serveurJs({ application: sansSource, session: false, sessionDuServeur: false })), onglet };
  };

  it('seule une lecture publique (max-age) est gardée : jamais celle d’une route réservée (no-store)', async () => {
    const { module, onglet } = await chargerSansSession();
    vi.stubGlobal('fetch', async (adresse: string) =>
      adresse === '/api/produits'
        ? reponse([{ id: 1 }], 200, { 'Cache-Control': 'public, max-age=30' })
        : reponse([{ id: 'secret' }], 200, { 'Cache-Control': 'private, no-store' }),
    );
    expect(await module.serveur.lire('/api/produits', [])).toEqual([{ id: 1 }]);
    expect(await module.serveur.lire('/api/commandes', [])).toEqual([{ id: 'secret' }]);
    expect(module.lectureGardee('/api/produits', [])).toEqual([{ id: 1 }]);
    expect(module.lectureGardee('/api/commandes', [])).toEqual([]);
    expect([...onglet.values()].join()).not.toContain('secret');
  });

  it('un envoi vers une route oublie ses lectures gardées', async () => {
    const { module } = await chargerSansSession();
    vi.stubGlobal('fetch', async (_adresse: string, init: RequestInit) =>
      init.method === 'GET' || init.method === undefined ? reponse([{ id: 1 }], 200, { 'Cache-Control': 'public, max-age=30' }) : reponse({ id: 2 }, 201),
    );
    await module.serveur.lire('/api/produits', []);
    expect(module.lectureGardee('/api/produits', [])).toEqual([{ id: 1 }]);
    await module.serveur.envoyer('/api/produits', { nom: 'x' });
    expect(module.lectureGardee('/api/produits', [])).toEqual([]);
  });
});
