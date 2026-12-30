import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { APPAREIL_JS } from '../../src/cibles/commun/appareil-web.js';
import { COMPTE_SECURISE_JS } from '../../src/cibles/commun/donnees-comptes-web.js';
import { SESSION_ACTIVE_JS } from '../../src/cibles/commun/session-active-web.js';
import { MOTEUR_JS } from '../../src/cibles/moteur/execution.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { serveurJs } from '../../src/cibles/moteur/serveur.js';
import { genererProjetStatique } from '../../src/cibles/statique/projet.js';

const CODE_BASE = `serveur "s" :
    donnee fiche :
        titre : texte
    route "fiches" :
        connecte peut lire fiche

page "connexion" :
    titre "Connexion"
    champ texte "Email"
    champ mot de passe "Mot de passe"
    bouton "Entrer"
    quand l'utilisateur clique sur "Entrer" :
        se connecter avec champ "Email" et champ "Mot de passe"

page "fiche" reservee a connecte sinon vers "connexion" avec parametre id :
    titre "Fiche"
    lien "Accueil" vers "connexion"
    bouton "Sortir"
    quand l'utilisateur clique sur "Sortir" :
        se deconnecter
`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('C11 — résistance du routeur web et de la lecture CSRF aux séquences % mal encodées', () => {
  it('moteur/outils : une ancre #%E0%A4%A ou un paramètre /fiche/%E0%A4%A ne bloque pas enregistrer() ni devoiler() sur une page réservée', async () => {
    const { application } = compiler(CODE_BASE);
    expect(application).toBeDefined();
    const fichiers = genererProjetMoteur(application!, { nom: 'app', source: 'app.humalis' });
    const navigationBrut = fichiers.get('src/humalis/navigation.js')!;

    const attributsMain = new Map<string, string>([['hidden', '']]);
    const mainEl = {
      setAttribute: (k: string, v: string) => void attributsMain.set(k, v),
      removeAttribute: (k: string) => void attributsMain.delete(k),
    };
    const emplacement = { firstChild: {} };
    let donneesChargees = false;

    const bus = new EventTarget();
    vi.stubGlobal('window', bus);
    vi.stubGlobal('addEventListener', bus.addEventListener.bind(bus));
    vi.stubGlobal('removeEventListener', bus.removeEventListener.bind(bus));
    vi.stubGlobal('dispatchEvent', bus.dispatchEvent.bind(bus));
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }));
    vi.stubGlobal('location', {
      origin: 'https://app.exemple.test',
      href: 'https://app.exemple.test/fiche/%E0%A4%A#%E0%A4%A',
      pathname: '/fiche/%E0%A4%A',
      search: '',
      hash: '#%E0%A4%A',
      protocol: 'https:',
      assign: () => {},
    });
    vi.stubGlobal('history', {
      scrollRestoration: 'auto',
      state: null,
      replaceState: () => {},
      pushState: () => {},
    });
    vi.stubGlobal('navigator', { onLine: true, connection: { saveData: true } });
    vi.stubGlobal('requestAnimationFrame', (fn: () => void) => {
      fn();
      return 1;
    });
    vi.stubGlobal('MutationObserver', class {
      observe() {}
    });
    vi.stubGlobal('document', {
      hidden: false,
      body: {},
      head: { querySelectorAll: () => [], append: () => {} },
      documentElement: { lang: 'fr', dataset: {}, classList: { toggle: () => {} } },
      getElementById: () => null,
      querySelector: (sel: string) => (sel === 'main' ? mainEl : sel === '[data-c="0"]' ? emplacement : null),
      querySelectorAll: () => [],
      addEventListener: () => {},
    });

    const moteurStub = 'data:text/javascript,' + encodeURIComponent(MOTEUR_JS);
    const serveurStub = 'data:text/javascript,' + encodeURIComponent(
      'export const relireSession = async () => {}; export const utilisateur = { connecte: true, admin: false, personne: { id: "u1", role: "user" } };',
    );

    const outilsStub = 'data:text/javascript,' + encodeURIComponent('export const afficherMessage = () => {}; export const relireLangue = () => {}; export const relirePartages = () => {};');
    const codeNav = navigationBrut
      .replace("import './site.js';\n", '')
      .replace("'./moteur.js'", JSON.stringify(moteurStub))
      .replace("'./outils.js'", JSON.stringify(outilsStub))
      .replace("'./serveur.js'", JSON.stringify(serveurStub))
      .replaceAll('import.meta.env', '({ BASE_URL: "/" })');

    const mod = (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(codeNav)}#${Math.random()}`)) as {
      enregistrer: (adresse: string, couches: unknown[], options: unknown) => void;
    };

    let parametreRecu: unknown = null;
    expect(() =>
      mod.enregistrer(
        '/fiche',
        [
          [
            'fiche',
            (_noeud: unknown, ctx: { parametres: Record<string, string> }) => {
              parametreRecu = ctx.parametres.id;
              return {
                auChargement: () => {
                  donneesChargees = true;
                },
              };
            },
            ['id'],
          ],
        ],
        { reservee: { qui: 'connecte', sinon: '/connexion' } },
      ),
    ).not.toThrow();

    await new Promise((r) => setTimeout(r, 20));
    expect(attributsMain.has('hidden')).toBe(false);
    expect(donneesChargees).toBe(true);
    expect(typeof parametreRecu).toBe('string');
  });

  it('moteur/serveur : un cookie astratra_csrf=%E0%A4%A placé en tête ne bloque pas POST /auth/logout et retombe sur le jeton valide', async () => {
    const { application } = compiler(CODE_BASE);
    const bus = new EventTarget();
    let dernierCsrfRecu: string | null = null;
    vi.stubGlobal('addEventListener', bus.addEventListener.bind(bus));
    vi.stubGlobal('removeEventListener', bus.removeEventListener.bind(bus));
    vi.stubGlobal('dispatchEvent', bus.dispatchEvent.bind(bus));
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    vi.stubGlobal('document', {
      cookie: 'astratra_csrf=%E0%A4%A; astratra_csrf=jeton-valide-123',
      documentElement: { lang: 'fr' },
      addEventListener: () => {},
    });
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/auth/logout')) dernierCsrfRecu = new Headers(init?.headers).get('x-csrf-token');
      return new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } });
    });

    const signalUrl = 'data:text/javascript,' + encodeURIComponent('export const nettoyer = () => {}; export const signal = (v) => ({ get v() { return v; }, set v(n) { v = n; } });');
    const outilsUrl = 'data:text/javascript,' + encodeURIComponent('export const afficherMessage = () => {};');
    const clientUrl = 'data:text/javascript,' + encodeURIComponent('export class SessionExpiredError extends Error {} export const createSessionClient = (o) => ({ call: (c, l) => o.request(c, l), refresh: o.refresh });');
    const codeServeur = serveurJs({ application: application!, session: true, sessionDuServeur: true })
      .replace("'@astratra/client'", JSON.stringify(clientUrl))
      .replace("'./moteur.js'", JSON.stringify(signalUrl))
      .replace("'./outils.js'", JSON.stringify(outilsUrl))
      .replace("'./compte-securise.js'", JSON.stringify('data:text/javascript,' + encodeURIComponent(COMPTE_SECURISE_JS)))
      .replace("'./session-active.js'", JSON.stringify('data:text/javascript,' + encodeURIComponent(SESSION_ACTIVE_JS)))
      .replaceAll('import.meta.env', '({})');

    const modServeur = (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(codeServeur)}#${Math.random()}`)) as {
      utilisateur: { seDeconnecter: () => Promise<void> };
    };
    await expect(modServeur.utilisateur.seDeconnecter()).resolves.toBeUndefined();
    expect(dernierCsrfRecu).toBe('jeton-valide-123');
  });

  it('appareil-web : la file hors ligne ne lève pas URIError avec astratra_csrf=%E0%A4%A', async () => {
    let csrfAppareil: string | null = null;
    const stockageMap = new Map<string, string>();
    const localAppareil = {
      getItem: (c: string) => stockageMap.get(c) ?? null,
      setItem: (c: string, v: string) => void stockageMap.set(c, v),
      removeItem: (c: string) => void stockageMap.delete(c),
    };
    const codeAppareil = APPAREIL_JS.replaceAll('import.meta.env', '({})').replace(/^export /gm, '');
    const appareil = new Function('window', 'localStorage', 'document', 'navigator', 'crypto', 'fetch', `${codeAppareil}\nreturn appareil;`)(
      { addEventListener: () => {}, dispatchEvent: () => {} },
      localAppareil,
      { cookie: 'astratra_csrf=%E0%A4%A; astratra_csrf=jeton-appareil' },
      { onLine: true },
      crypto,
      async (_url: string, init?: RequestInit) => {
        csrfAppareil = new Headers(init?.headers).get('x-csrf-token');
        return new Response('{}', { status: 200 });
      },
    ) as { envoyerHorsLigne: (methode: string, adresse: string, corps: unknown) => Promise<boolean> };

    await appareil.envoyerHorsLigne('POST', '/api/fiches', { titre: 'test' });
    expect(csrfAppareil).toBe('jeton-appareil');
  });

  it('statique : humalis.utilisateur.seDeconnecter() ne lève pas URIError avec astratra_csrf=%E0%A4%A', async () => {
    const { application } = compiler(CODE_BASE);
    let csrfStatique: string | null = null;
    const bus = new EventTarget();
    const localVide = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    const fichiersStatique = genererProjetStatique(application!, { nom: 'fiches', source: 'fiches.humalis' });
    const humalisCode = fichiersStatique.get('humalis/humalis.js')!;
    const docStatique = {
      cookie: 'astratra_csrf=%E0%A4%A; astratra_csrf=jeton-statique',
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
    const fetchStatique = async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/auth/logout')) csrfStatique = new Headers(init?.headers).get('x-csrf-token');
      return new Response('{}', { status: 200 });
    };
    const humalisStatique = new Function(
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
      { fetch: fetchStatique, dispatchEvent: () => {}, addEventListener: () => {}, navigator: { onLine: true } },
      docStatique,
      localVide,
      localVide,
      { onLine: true },
      { href: 'https://app.exemple.test/', pathname: '/', search: '', hash: '' },
      () => {},
      () => {},
      CustomEvent,
      undefined,
      Headers,
      fetchStatique,
    ) as { utilisateur: { seDeconnecter: () => Promise<void> } };

    await expect(humalisStatique.utilisateur.seDeconnecter()).resolves.toBeUndefined();
    expect(csrfStatique).toBe('jeton-statique');
  });
});
