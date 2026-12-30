import { describe, expect, it } from 'vitest';
import vm from 'node:vm';
import { inspecteurJs } from '../../src/outils/inspecteur.js';
import { Machine } from '../../src/machine/machine.js';
import { PANNEAU_HTML } from '../../src/machine/panneau.js';

/** Mini-DOM suffisant pour exécuter inspecteurJs et observer tout ce qui est injecté dans innerHTML. */
function executerInspecteur(dossierSources: string) {
  const ecouteursWin = new Map<string, ((ev: unknown) => void)[]>();
  const creerNoeud = (balise: string) => {
    const enfants: ReturnType<typeof creerNoeud>[] = [];
    const attributs = new Map<string, string>();
    const ecouteurs = new Map<string, ((ev: unknown) => void)[]>();
    let htmlInterne = '';
    const noeud = {
      tagName: balise.toUpperCase(),
      id: '',
      hidden: false,
      textContent: '',
      dataset: {} as Record<string, string>,
      children: enfants,
      get innerHTML() {
        return htmlInterne;
      },
      set innerHTML(v: string) {
        htmlInterne = String(v);
      },
      setAttribute(k: string, v: string) {
        attributs.set(k, String(v));
      },
      getAttribute(k: string) {
        return attributs.get(k) ?? null;
      },
      appendChild(e: ReturnType<typeof creerNoeud>) {
        enfants.push(e);
        return e;
      },
      append(e: ReturnType<typeof creerNoeud>) {
        enfants.push(e);
      },
      addEventListener(nom: string, fn: (ev: unknown) => void) {
        ecouteurs.set(nom, [...(ecouteurs.get(nom) ?? []), fn]);
      },
      querySelector(sel: string) {
        return sousNoeuds.get(sel) ?? creerNoeud('div');
      },
      focus() {},
      attachShadow() {
        return ombre;
      },
    };
    return noeud;
  };

  const bouton = creerNoeud('button');
  const pastille = creerNoeud('span');
  const panneau = creerNoeud('section');
  const onglets = creerNoeud('div');
  const contenu = creerNoeud('div');
  const fermer = creerNoeud('button');
  const sousNoeuds = new Map<string, ReturnType<typeof creerNoeud>>([
    ['.bouton', bouton],
    ['.pastille', pastille],
    ['.panneau', panneau],
    ['[role=tablist]', onglets],
    ['.contenu', contenu],
    ['.fermer', fermer],
  ]);
  const ombre = creerNoeud('shadow');
  const body = creerNoeud('body');

  const fenetre: Record<string, unknown> = {
    __humalisCouches: [],
    fetch: async () => ({
      status: 200,
      clone: () => ({ text: async () => '{"ok":true}' }),
    }),
    addEventListener(nom: string, fn: (ev: unknown) => void) {
      ecouteursWin.set(nom, [...(ecouteursWin.get(nom) ?? []), fn]);
    },
    dispatchEvent(ev: { type: string; detail?: unknown }) {
      for (const fn of ecouteursWin.get(ev.type) ?? []) fn(ev);
    },
  };
  const contexte = vm.createContext({
    window: fenetre,
    document: {
      body,
      createElement: (nom: string) => creerNoeud(nom),
      addEventListener: () => {},
    },
    URL,
    Request: class Request {
      url = '/api/test';
      method = 'GET';
    },
    FormData: class FormData {},
    Blob: class Blob {},
    performance: { now: () => 10 },
    setInterval: () => 0,
    Date,
    encodeURI,
    JSON,
  });

  vm.runInContext(inspecteurJs(dossierSources), contexte);
  return { fenetre, contenu, onglets };
}

describe('C22 — XSS DOM dans l’inspecteur de développement et durcissement de /__machine', () => {
  it('échappe la méthode HTTP, les lieux Humalis et les guillemets de dossier dans inspecteurJs', async () => {
    const { fenetre, contenu } = executerInspecteur('/projets/L"Atelier\'Test');
    const etat = fenetre.__humalisInspecteur as { ouvert: boolean; onglet: string };
    etat.ouvert = true;

    // 1) Méthode HTTP contenant du HTML injecté dans fetch() (toUpperCase() produit <IMG SRC=X ONERROR=...>)
    etat.onglet = 'requetes';
    const fetchIntercepte = fenetre.fetch as (u: string, o?: Record<string, unknown>) => Promise<unknown>;
    await fetchIntercepte('/api/articles', { method: 'POST"><img src=x onerror=alert(1)>' });
    expect(contenu.innerHTML).not.toMatch(/<(?:img|svg|script)\b/i);
    expect(contenu.innerHTML).toContain('POST&quot;&gt;&lt;IMG');

    // 2) Lieu malformé (avec HTML après « : » ou sans « : », plus guillemets dans DOSSIER)
    etat.onglet = 'variables';
    fenetre.__humalisCouches = [
      {
        page: 'Accueil',
        lieu: 'app.humalis:12"><img src=x onerror=alert(2)>',
        variables: {
          compteur: { boite: () => 42, lieu: '<svg onload=alert(3)>' },
          propre: { boite: () => 1, lieu: 'app.humalis:12' },
        },
      },
    ];
    (fenetre.dispatchEvent as (e: unknown) => void)({ type: 'humalis:couches' });
    expect(contenu.innerHTML).not.toMatch(/<(?:img|svg|script)\b/i);
    expect(contenu.innerHTML).toContain('&lt;img src=x onerror=alert(2)&gt;');
    expect(contenu.innerHTML).toContain('&lt;svg onload=alert(3)&gt;');
    // Le lien VS Code valide échappe bien %22 et %27 dans DOSSIER sans casser l'attribut href="..."
    expect(contenu.innerHTML).toContain('href="vscode://file/projets/L%22Atelier%27Test/app.humalis:12"');
  });

  it('protège /__machine contre l’encadrement (clickjacking), les lectures/actions inter-origines et les liens javascript:', async () => {
    const machine = new Machine({
      adresse: () => 'http://localhost:43210',
      principal: '/tmp/essai.humalis',
      lire: () => undefined,
      ressources: { style: () => undefined, media: () => undefined, police: () => undefined, imageSite: () => undefined, listerDossier: () => undefined },
    });
    await machine.charger([
      'serveur "app" :',
      '    comptes avec inscription libre',
      '    roles : admin, membre',
      'page "accueil" :',
      '    titre "Accueil"',
    ].join('\n'));

    try {
      // 1) GET /__machine doit interdire l'encadrement par iframe (X-Frame-Options + CSP frame-ancestors 'none').
      const page = await machine.traiter({
        methode: 'GET',
        chemin: '/__machine',
        requete: new URLSearchParams(),
        entetes: { host: 'localhost:43210' },
      });
      expect(page.statut).toBe(200);
      expect(page.entetes['x-frame-options']).toBe('DENY');
      expect(page.entetes['content-security-policy']).toContain("frame-ancestors 'none'");

      // 2) GET /__machine/etat.json (qui contient les mots de passe des comptes d'essai) doit refuser Sec-Fetch-Site: cross-site
      //    ainsi qu'une Origin d'un autre port localhost.
      const etatCrossSite = await machine.traiter({
        methode: 'GET',
        chemin: '/__machine/etat.json',
        requete: new URLSearchParams(),
        entetes: { host: 'localhost:43210', 'sec-fetch-site': 'cross-site' },
      });
      expect(etatCrossSite.statut).toBe(403);

      const etatAutrePort = await machine.traiter({
        methode: 'GET',
        chemin: '/__machine/etat.json',
        requete: new URLSearchParams(),
        entetes: { host: 'localhost:43210', origin: 'http://localhost:59999' },
      });
      expect(etatAutrePort.statut).toBe(403);

      // 3) POST /__machine/boite/vider avec x-humalis-machine: 1 mais Origin d'un autre port ou Sec-Fetch-Site: cross-site doit être refusé.
      const postAutreOrigine = await machine.traiter({
        methode: 'POST',
        chemin: '/__machine/boite/vider',
        requete: new URLSearchParams(),
        entetes: { host: 'localhost:43210', 'x-humalis-machine': '1', origin: 'http://localhost:59999' },
        corps: {},
      });
      expect(postAutreOrigine.statut).toBe(403);

      // Témoin : depuis la même origine (ou sans Origin/Sec-Fetch-Site en requête locale directe), /__machine/etat.json répond 200.
      const etatMemeOrigine = await machine.traiter({
        methode: 'GET',
        chemin: '/__machine/etat.json',
        requete: new URLSearchParams(),
        entetes: { host: 'localhost:43210', origin: 'http://localhost:43210', 'sec-fetch-site': 'same-origin' },
      });
      expect(etatMemeOrigine.statut).toBe(200);

      // 4) Dans PANNEAU_HTML, un envoi de boîte portant un lien javascript: ne doit jamais produire <a href="javascript:...">.
      const script = /<script>([\s\S]*)<\/script>/.exec(PANNEAU_HTML)?.[1] ?? '';
      const liensCrees: string[] = [];
      const creerEl = (tag: string) => {
        const attrs: Record<string, string> = {};
        return {
          tag,
          textContent: '',
          firstChild: null,
          onclick: null,
          onsubmit: null,
          setAttribute(k: string, v: string) {
            attrs[k] = v;
            if (tag === 'a' && k === 'href') liensCrees.push(v);
          },
          appendChild() {},
          removeChild() {},
        };
      };
      const blocs = new Map<string, ReturnType<typeof creerEl>>(
        ['limites', 'comptes', 'boite', 'actions', 'donnees', 'vider', 'nouveau-compte', 'message-compte'].map((id) => [id, creerEl('div')]),
      );
      let etatSimule = {
        limites: [],
        comptes: [],
        comptesDEssai: {},
        boite: [
          { genre: 'email', a: 'a@b.fr', sujet: 'Piège', texte: 'x', lien: 'javascript:alert(1)', quand: Date.now() },
          { genre: 'email', a: 'a@b.fr', sujet: 'Sain', texte: 'y', lien: 'http://localhost:43210/reinitialiser?j=1', quand: Date.now() },
        ],
        taches: [],
        paiements: [],
        donnees: [],
      };
      const ctxPanneau = vm.createContext({
        document: {
          createElement: (t: string) => creerEl(t),
          getElementById: (id: string) => blocs.get(id) ?? creerEl('div'),
        },
        fetch: async () => ({ json: async () => etatSimule }),
        EventSource: class { addEventListener() {} },
        setInterval: () => 0,
        Date,
        JSON,
        encodeURIComponent,
      });
      vm.runInContext(script, ctxPanneau);
      await new Promise((r) => setTimeout(r, 20));
      expect(liensCrees).toEqual(['http://localhost:43210/reinitialiser?j=1']);
    } finally {
      machine.arreter();
    }
  });
});
