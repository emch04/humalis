import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { APPAREIL_JS } from '../../src/cibles/commun/appareil-web.js';
import { COMPTE_SECURISE_JS } from '../../src/cibles/commun/donnees-comptes-web.js';
import { SESSION_ACTIVE_JS } from '../../src/cibles/commun/session-active-web.js';
import { MOTEUR_JS } from '../../src/cibles/moteur/execution.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { serveurJs } from '../../src/cibles/moteur/serveur.js';
import { INSCRIPTION_HORS_LIGNE, travailleurHorsLigne } from '../../src/cibles/publication.js';
import { genererProjetStatique } from '../../src/cibles/statique/projet.js';

const PNG_MIN = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);

function creerStockage() {
  const carte = new Map<string, string>();
  return {
    carte,
    get length() {
      return carte.size;
    },
    key: (i: number) => [...carte.keys()][i] ?? null,
    getItem: (c: string) => carte.get(c) ?? null,
    setItem: (c: string, v: string) => void carte.set(c, String(v)),
    removeItem: (c: string) => void carte.delete(c),
    clear: () => void carte.clear(),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete (globalThis as Record<string, unknown>).humalisMedias;
});

describe('C10 — purge complète des caches et stockages hors ligne après déconnexion ou fin de session', () => {
  it('révoque les URL blob: et purge globalThis.humalisMedias des sources à session lors de la déconnexion', async () => {
    const { application } = compiler(`source "privee" :
    adresse "https://api.privee.test"
    session astratra
    donnee demande :
        texte : texte
    route "scan" :
        creer demande et rend une image

source "publique" :
    adresse "https://cdn.public.test"
    donnee demande_pub :
        texte : texte
    route "affiche" :
        creer demande_pub et rend une image

page "accueil" :
    variable scan = rien
    variable affiche = rien
    titre "Accueil"
    bouton "Voir"
    quand l'utilisateur clique sur "Voir" :
        envoyer requete vers "scan" de la source "privee" avec texte = "secret" dans scan
        envoyer requete vers "affiche" de la source "publique" avec texte = "pub" dans affiche
    image scan avec description "Scan privé"
    image affiche avec description "Affiche publique"
`);

    const bus = new EventTarget();
    const local = creerStockage();
    const session = creerStockage();
    const revoquees: string[] = [];
    let compteurBlob = 0;

    vi.stubGlobal('addEventListener', bus.addEventListener.bind(bus));
    vi.stubGlobal('removeEventListener', bus.removeEventListener.bind(bus));
    vi.stubGlobal('dispatchEvent', bus.dispatchEvent.bind(bus));
    vi.stubGlobal('localStorage', local);
    vi.stubGlobal('sessionStorage', session);
    vi.stubGlobal('document', {
      cookie: 'astratra_csrf=jeton',
      documentElement: { lang: 'fr' },
      addEventListener: () => {},
    });
    vi.stubGlobal('URL', Object.assign(URL, {
      createObjectURL: () => `blob:test/${++compteurBlob}`,
      revokeObjectURL: (u: string) => void revoquees.push(u),
    }));
    vi.stubGlobal('fetch', async (url: string) => {
      if (String(url).endsWith('/auth/logout')) return new Response('{}', { status: 200 });
      if (String(url).endsWith('/auth/me')) return new Response('{}', { status: 401 });
      return new Response(PNG_MIN, { status: 200, headers: { 'content-type': 'image/png' } });
    });

    const signalUrl = 'data:text/javascript,' + encodeURIComponent('export const nettoyer = () => {}; export const signal = (v) => ({ get v() { return v; }, set v(n) { v = n; } });');
    const outilsUrl = 'data:text/javascript,' + encodeURIComponent('export const afficherMessage = () => {};');
    const code = serveurJs({ application: application!, session: true, sessionDuServeur: false })
      .replace("'./moteur.js'", JSON.stringify(signalUrl))
      .replace("'./outils.js'", JSON.stringify(outilsUrl))
      .replace("'./compte-securise.js'", JSON.stringify('data:text/javascript,' + encodeURIComponent(COMPTE_SECURISE_JS)))
      .replace("'./session-active.js'", JSON.stringify('data:text/javascript,' + encodeURIComponent(SESSION_ACTIVE_JS)))
      .replaceAll('import.meta.env', '({})');

    const mod = (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(code)}#${Math.random()}`)) as {
      serveur: { envoyer: (adresse: string, donnees: unknown, actuelle: unknown, options: Record<string, unknown>) => Promise<string> };
      utilisateur: { seDeconnecter: () => Promise<void> };
    };

    const urlPrivee = await mod.serveur.envoyer('scan', { texte: 'secret' }, null, { source: 'privee', rend: 'image' });
    const urlPublique = await mod.serveur.envoyer('affiche', { texte: 'pub' }, null, { source: 'publique', rend: 'image' });
    const medias = (globalThis as unknown as { humalisMedias: Map<string, unknown> }).humalisMedias;
    expect(medias.has(urlPrivee)).toBe(true);
    expect(medias.has(urlPublique)).toBe(true);

    await mod.utilisateur.seDeconnecter();

    expect(revoquees).toContain(urlPrivee);
    expect(medias.has(urlPrivee)).toBe(false);
    expect(medias.has(urlPublique)).toBe(true);
  });

  it('purge humalis-hors-ligne:* et remet à zéro les partages « avec hors ligne » sur humalis:fin-de-session (expiration 401 ou changement de compte)', async () => {
    const bus = new EventTarget();
    const local = creerStockage();
    const session = creerStockage();
    // Object.keys(localStorage) doit voir les clés posées : on expose un Proxy comme dans le navigateur.
    const localProxy = new Proxy(local, {
      ownKeys: () => [...local.carte.keys()],
      getOwnPropertyDescriptor: (_t, k) => (typeof k === 'string' && local.carte.has(k) ? { enumerable: true, configurable: true, value: local.carte.get(k) } : undefined),
    });
    local.setItem('humalis-hors-ligne:app:dossier:notes', '[{"secret":"Alice"}]');

    const codeAppareil = APPAREIL_JS.replaceAll('import.meta.env', '({})').replace(/^export /gm, '');
    new Function('window', 'localStorage', 'document', 'navigator', 'fetch', codeAppareil)(
      { addEventListener: bus.addEventListener.bind(bus), dispatchEvent: bus.dispatchEvent.bind(bus) },
      localProxy,
      { cookie: '' },
      { onLine: true },
      async () => new Response('{}', { status: 200 }),
    );

    // Fin de session par expiration 401 (humalis:fin-de-session, sans clic sur « Se déconnecter »).
    bus.dispatchEvent(new CustomEvent('humalis:fin-de-session', { detail: { partie: true } }));
    expect([...local.carte.keys()].filter((k) => k.startsWith('humalis-hors-ligne:'))).toEqual([]);

    // Variable partagée « avec partagee et hors ligne » : remise à zéro aussi quand quelqu'un part.
    const { application } = compiler(`serveur "s" :
    donnee secret :
        texte : texte
    route "secrets" :
        connecte peut lire secret

variable brouillon_hors_ligne = ["confidentiel-alice"] avec partagee et hors ligne

page "accueil" :
    titre "Accueil"
    champ texte "Email"
    champ mot de passe "Mot de passe"
    bouton "Connexion"
    quand l'utilisateur clique sur "Connexion" :
        se connecter avec champ "Email" et champ "Mot de passe"
    pour chaque b dans brouillon_hors_ligne :
        texte b
`);
    const fichiers = genererProjetMoteur(application!, { nom: 'app', source: 'app.humalis' });
    const partagesCode = fichiers.get('src/humalis/partages.js')!;
    expect(partagesCode).toContain('brouillonHorsLigne.v =');
    expect(partagesCode).toContain('humalis:fin-de-session');
    void session;
  });

  it('cible statique : se déconnecter depuis une autre page efface quand même les partages privés de sessionStorage', async () => {
    const { application } = compiler(`serveur "s" :
    donnee secret :
        texte : texte
    route "secrets" :
        connecte peut lire secret

variable dossiers_prives = [] avec partagee
variable brouillon = "" avec partagee

page "accueil" :
    titre "Accueil"
    bouton "Sortir"
    quand l'utilisateur clique sur "Sortir" :
        se deconnecter

page "dossiers" :
    titre "Dossiers"
    quand la page se charge :
        envoyer requete vers "/api/secrets" dans dossiers_prives
    pour chaque d dans dossiers_prives :
        texte d.texte
    texte brouillon
`);
    const fichiers = genererProjetStatique(application!, { nom: 'coffre', source: 'coffre.humalis' });
    const humalisCode = fichiers.get('humalis/humalis.js')!;

    const local = creerStockage();
    const session = creerStockage();
    session.setItem('humalis:coffre:partage:dossiers_prives', '[{"texte":"Confidentiel Alice"}]');
    session.setItem('humalis:coffre:partage:brouillon', '"Note privée Alice"');

    const bus = new EventTarget();
    const doc = {
      cookie: 'astratra_csrf=jeton',
      documentElement: { lang: 'fr', dataset: {}, classList: { toggle: () => {} } },
      body: { prepend: () => {}, append: () => {} },
      activeElement: null,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => ({
        className: '',
        style: {},
        setAttribute: () => {},
        addEventListener: () => {},
        append: () => {},
        remove: () => {},
      }),
      addEventListener: () => {},
    };
    const humalis = new Function(
      'window',
      'globalThis',
      'document',
      'localStorage',
      'sessionStorage',
      'navigator',
      'location',
      'addEventListener',
      'dispatchEvent',
      'CustomEvent',
      'BroadcastChannel',
      'Headers',
      'fetch',
      `${humalisCode}\nreturn humalis;`,
    )(
      bus,
      { fetch: async () => new Response('{}', { status: 200 }), dispatchEvent: bus.dispatchEvent.bind(bus), addEventListener: bus.addEventListener.bind(bus), navigator: { onLine: true } },
      doc,
      local,
      session,
      { onLine: true },
      { href: 'http://127.0.0.1/index.html', pathname: '/index.html', search: '', hash: '' },
      bus.addEventListener.bind(bus),
      bus.dispatchEvent.bind(bus),
      CustomEvent,
      undefined,
      Headers,
      async () => new Response('{}', { status: 200 }),
    ) as { utilisateur: { personne: unknown; seDeconnecter: () => Promise<void> } };

    // Alice était connectée sur dossiers.html, puis clique sur « Sortir » depuis index.html (qui n'importe pas dossiers_prives).
    humalis.utilisateur.personne = { id: 'alice', role: 'user' };
    await humalis.utilisateur.seDeconnecter();

    expect(session.getItem('humalis:coffre:partage:dossiers_prives')).toBeNull();
    expect(session.getItem('humalis:coffre:partage:brouillon')).toBeNull();
  });

  it('service worker hors ligne : écoute humalis:fin-de-session et purge à la déconnexion les .json/.png dynamiques hors actifs statiques', async () => {
    // 1. L'inscription notifie aussi le service worker lors d'une fin de session (expiration 401 / changement de compte).
    expect(INSCRIPTION_HORS_LIGNE).toContain('humalis:fin-de-session');

    // 2. Exécution du vrai code de travailleurHorsLigne : /v1/factures.json et /fichiers-clients/scan.png doivent partir à la déconnexion,
    //    tandis que les pages publiques et les actifs statiques du site (/assets/app-12345678.js, /humalis/donnees/ref.json) restent.
    const codeSw = travailleurHorsLigne('v1', ['', 'aide/'], '<!doctype html><title>Hors ligne</title>');
    const stockCache = new Map<string, Response>();
    stockCache.set('https://site.test/', new Response('<html></html>'));
    stockCache.set('https://site.test/aide/', new Response('<html></html>'));
    stockCache.set('https://site.test/assets/app-a1b2c3d4.js', new Response('// js'));
    stockCache.set('https://site.test/humalis/donnees/catalogue.json', new Response('[]'));
    stockCache.set('https://site.test/v1/factures-alice.json', new Response('{"secret":"Alice"}'));
    stockCache.set('https://site.test/fichiers-clients/passeport-alice.png', new Response('PNG'));

    const ecouteursMessage: ((ev: { data: unknown; waitUntil: (p: Promise<unknown>) => void }) => void)[] = [];
    const selfSw = {
      registration: { scope: 'https://site.test/' },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
      addEventListener: (nom: string, fn: (ev: any) => void) => {
        if (nom === 'message') ecouteursMessage.push(fn);
      },
    };
    const cachesSw = {
      open: async () => ({
        keys: async () => [...stockCache.keys()].map((u) => new Request(u)),
        delete: async (req: Request | string) => stockCache.delete(typeof req === 'string' ? req : req.url),
        match: async () => undefined,
        put: async () => {},
      }),
      keys: async () => [],
      delete: async () => true,
    };

    new Function('self', 'caches', 'URL', 'Request', 'Response', 'fetch', codeSw)(
      selfSw,
      cachesSw,
      URL,
      Request,
      Response,
      async () => new Response(''),
    );

    const attentes: Promise<unknown>[] = [];
    for (const fn of ecouteursMessage) {
      fn({ data: { type: 'humalis:deconnexion' }, waitUntil: (p) => attentes.push(p) });
    }
    await Promise.all(attentes);

    expect(stockCache.has('https://site.test/')).toBe(true);
    expect(stockCache.has('https://site.test/aide/')).toBe(true);
    expect(stockCache.has('https://site.test/assets/app-a1b2c3d4.js')).toBe(true);
    expect(stockCache.has('https://site.test/humalis/donnees/catalogue.json')).toBe(true);
    expect(stockCache.has('https://site.test/v1/factures-alice.json')).toBe(false);
    expect(stockCache.has('https://site.test/fichiers-clients/passeport-alice.png')).toBe(false);
  });
});
