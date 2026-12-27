/**
 * Le code produit par « quand une erreur arrive », exécuté : le relais du serveur, la capture du serveur, celle des pages et
 * celle du processus principal d'Electron. Les rapports trafiqués et trop gros sont essayés ici.
 */
import { stripTypeScriptTypes } from 'node:module';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { captureClient, codeCaptureNavigateur, codeCaptureNode } from '../src/cibles/capture-erreurs.js';
import { codeCaptureErreurs, codeRelaisErreurs } from '../src/cibles/serveur/capture-erreurs.js';

const CLE = `jeton secret depuis l'environnement "ERREURS_CLE" dans l'entete "X-Cle"\n`;
const IMBRIQUE = `calcul pile = transformer erreur.appels avec (appel donne (fiche avec fichier appel.fichier et fonction appel.fonction et ligne appel.ligne et app appel.du_projet))
calcul exception = fiche avec type erreur.type et message erreur.message et pile pile
calcul evenement = fiche avec type "erreur" et id identifiant unique et horodatage erreur.date et niveau "erreur" et exception exception
calcul contexte = fiche avec environnement "production" et plateforme erreur.plateforme et version erreur.version
`;
const REQUETE = `avec version = 1 et contexte = contexte et evenements = [evenement]\n`;
const VERS_ENV = `envoyer requete vers l'environnement "ERREURS_ADRESSE" `;
const DIRECT = `envoyer requete vers "https://erreurs.exemple.fr/v1" `;
const decaler = (bloc: string, n: number) => bloc.trimEnd().split('\n').map((l) => ' '.repeat(n) + l).join('\n') + '\n';
const API = `    donnee note :\n        titre : texte\n    route "notes" :\n        tout le monde peut lire note\n`;
const enPage = (bloc: string) => `quand une erreur arrive :\n${decaler(bloc, 4)}serveur "api" :\n${API}page "accueil" :\n    titre "Accueil"\n`;
const enServeur = (bloc: string) => `serveur "api" :\n    quand une erreur arrive :\n${decaler(bloc, 8)}${API}page "accueil" :\n    titre "Accueil"\n`;
const lire = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};
const attendre = () => new Promise((r) => setTimeout(r, 5));
interface Appele { url: string; options: { headers: Record<string, string>; body: string; redirect?: string; signal?: unknown } }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;

/** Le relais produit ; express est remplacé : le corps arrive déjà en texte. */
async function relais(bloc = CLE + IMBRIQUE + VERS_ENV + REQUETE, env: Record<string, string> = { ERREURS_ADRESSE: 'https://suivi.exemple.fr/e', ERREURS_CLE: 'cle-tres-secrete' }) {
  const code = stripTypeScriptTypes(codeRelaisErreurs(lire(enPage(bloc)).serveurs[0]!.relaisErreurs!).replace("import express, { type RequestHandler } from 'express';", 'const express = { text: () => (_a: unknown, _b: unknown, suite: () => void) => suite() };')).replace('export const relaisErreurs', 'module.exports.relaisErreurs');
  const appels: Appele[] = [];
  const avertissements: string[] = [];
  const module = { exports: {} as { relaisErreurs: ((req: unknown, res: unknown) => void)[] } };
  new Function('module', 'process', 'fetch', 'console', code)(module, { env }, async (url: URL, options: never) => { appels.push({ url: String(url), options }); return { ok: true }; }, { warn: (m: string) => avertissements.push(m) });
  const recevoir = async (corps: unknown) => {
    let statut = 0;
    const res = { status: (s: number) => { statut = s; return res; }, end: () => res };
    const req = { ip: '1.2.3.4', headers: {}, body: typeof corps === 'string' ? corps : JSON.stringify(corps) };
    let i = 0;
    const next = () => {
      const fn = module.exports.relaisErreurs[i++] as ((a: unknown, b: unknown, c?: () => void) => void) | undefined;
      if (fn) fn(req, res, next);
    };
    next();
    await attendre();
    return statut;
  };
  /** Le corps envoyé au système de suivi pour ce rapport. */
  const relayer = async (rapport: Record<string, unknown>) => {
    const avant = appels.length;
    expect(await recevoir({ message: 'Panne', ...rapport })).toBe(204);
    expect(appels).toHaveLength(avant + 1);
    return JSON.parse(appels.at(-1)!.options.body);
  };
  return { recevoir, relayer, appels, avertissements };
}

describe('le relais construit le corps imbriqué', () => {
  it('avec les seuls champs de l’erreur, la clé et l’adresse du .env', async () => {
    const { relayer, appels } = await relais();
    const date = new Date(Date.now() - 3_600_000).toISOString();
    const corps = await relayer({ type: 'TypeError', date, plateforme: 'ios', version: '2.1', appels: [{ fichier: 'boutique.humalis', fonction: 'payer', ligne: 12, du_projet: true }, { fichier: '/assets/a.js', fonction: '', ligne: 3, du_projet: false }] });
    expect(corps).toEqual({
      version: 1,
      contexte: { environnement: 'production', plateforme: 'ios', version: '2.1' },
      evenements: [{ type: 'erreur', id: expect.stringMatching(UUID), horodatage: date, niveau: 'erreur', exception: { type: 'TypeError', message: 'Panne', pile: [{ fichier: 'boutique.humalis', fonction: 'payer', ligne: 12, app: true }, { fichier: '/assets/a.js', fonction: '', ligne: 3, app: false }] } }],
    });
    expect(appels[0]!.options.headers).toEqual({ 'content-type': 'application/json', 'X-Cle': 'cle-tres-secrete' });
    expect(appels[0]!.options.redirect).toBe('error');
    expect(appels[0]!.options.body).not.toContain('cle-tres-secrete');
  });

  it('chaque rapport a son identifiant, et un même calcul lu deux fois donne la même valeur', async () => {
    const { relayer } = await relais(`${CLE}calcul id = identifiant unique\n${VERS_ENV}avec a1 = id et a2 = [id]\n`);
    const premier = await relayer({});
    expect(premier.a2).toEqual([premier.a1]);
    expect((await relayer({ message: 'Autre' })).a1).not.toBe(premier.a1);
  });

  it('la pile inversée, dans l’ordre d’un format qui veut le plus ancien d’abord', async () => {
    const { relayer } = await relais(`${CLE}${VERS_ENV}avec cadres = inverse de (transformer erreur.appels avec (appel donne appel.fonction))\n`);
    expect(await relayer({ appels: ['c', 'b', 'a'].map((fonction) => ({ fichier: 'x', fonction, ligne: 1, du_projet: true })) })).toEqual({ cadres: ['a', 'b', 'c'] });
  });
});

describe('le relais ne croit rien de ce qu’il reçoit', () => {
  const BRUT = `${CLE}${VERS_ENV}avec t = erreur.type et d = erreur.date et p = erreur.plateforme et a1 = erreur.appels et m = erreur.message et f = erreur.ligne\n`;

  it('des champs absents ou d’un autre type prennent une valeur neutre', async () => {
    const { relayer } = await relais(BRUT);
    const cas = [{}, { type: 12, date: 12, plateforme: ['web'], appels: 'x', ligne: {} }, { type: null, date: null, plateforme: null, appels: null }, { type: '', date: '', plateforme: '', appels: { length: 3, 0: { fichier: 'x' } } }];
    for (let i = 0; i < cas.length; i++) {
      const avant = Date.now();
      const corps = await relayer({ message: `Panne ${i}`, ...cas[i] });
      expect(corps).toMatchObject({ t: 'Erreur', p: 'web', a1: [], f: '' });
      expect(corps.d).toMatch(ISO);
      expect(Date.parse(corps.d)).toBeGreaterThanOrEqual(avant);
    }
  });

  it('la plateforme vient d’une liste fermée', async () => {
    const { relayer } = await relais(BRUT);
    for (const p of ['web', 'ios', 'android', 'bureau']) expect((await relayer({ plateforme: p, message: p })).p).toBe(p);
    for (const p of ['windows', 'WEB', '__proto__', 'constructor', '<script>']) expect((await relayer({ plateforme: p, message: p })).p).toBe('web');
  });

  it('la date est bornée : ni dans le futur, ni plus vieille que trente jours, ni mal écrite', async () => {
    const { relayer } = await relais(BRUT);
    const lue = async (date: string) => Date.parse((await relayer({ date, message: 'm' + date.slice(0, 40) })).d);
    const jour = 86_400_000;
    expect(await lue('2999-01-01T00:00:00Z')).toBeLessThanOrEqual(Date.now());
    const vieille = await lue('1970-01-01T00:00:00.000Z');
    expect(Math.abs(vieille - (Date.now() - 30 * jour))).toBeLessThan(5000);
    for (const faux of ['hier', '2026-13-45T99:99:99Z', '2026-01-01', '0', '+275760-09-13T00:00:00.001Z', 'x'.repeat(5000)]) expect(Math.abs(await lue(faux) - Date.now()), faux.slice(0, 40)).toBeLessThan(5000);
    const hier = new Date(Date.now() - jour).toISOString();
    expect(await lue(hier)).toBe(Date.parse(hier));
  });

  it('cent appels au plus, chacun vérifié champ par champ, sans rien de plus', async () => {
    const { relayer } = await relais(BRUT);
    expect((await relayer({ appels: Array.from({ length: 5000 }, (_, i) => ({ fichier: 'f' + i, fonction: 'g', ligne: i, du_projet: true })) })).a1).toHaveLength(100);
    const { a1 } = await relayer({ message: 'types', appels: [null, 1, 'x', [], [1], { fichier: 1, fonction: {}, ligne: '12', du_projet: 'true', cle: 'volée', adresse: 'https://ailleurs' }, { fichier: 'f'.repeat(9000), fonction: 'g'.repeat(9000), ligne: 1.5, du_projet: 1 }, { fichier: 'x', fonction: 'y', ligne: -4, du_projet: true }, { fichier: 'x', fonction: 'y', ligne: 1e300, du_projet: true }] });
    expect(a1).toHaveLength(4);
    expect(a1[0]).toEqual({ fichier: '', fonction: '', ligne: 0, du_projet: false });
    expect(a1[1].fichier.length).toBeLessThanOrEqual(300);
    expect(a1[1].fonction.length).toBeLessThanOrEqual(200);
    expect(a1[1]).toMatchObject({ ligne: 0, du_projet: false });
    expect(a1[2].ligne).toBe(0);
    expect(a1[3].ligne).toBe(0);
    expect((await relayer({ message: 'type long', type: 'T'.repeat(5000) })).t).toHaveLength(100);
  });

  it('chaque texte est masqué : secrets, paramètres d’adresse, dossier personnel', async () => {
    const { relayer } = await relais(BRUT);
    const corps = await relayer({
      message: 'token=abc123 dans /Users/jeanne/site/a.js',
      type: 'password: hunter2',
      appels: [
        { fichier: '/Users/jeanne/projets/site/app.ts', fonction: 'secret=abc123', ligne: 1, du_projet: true },
        { fichier: 'C:\\Users\\Jeanne Martin\\site\\app.cs', fonction: 'f', ligne: 1, du_projet: true },
        { fichier: '/home/jeanne/site/app.js?cle=abc123&x=hunter2', fonction: 'f', ligne: 1, du_projet: true },
        { fichier: 'file:///home/jeanne/a.js', fonction: 'f', ligne: 1, du_projet: true },
        { fichier: '/home/jeanne', fonction: 'at f (/var/home/jeanne/x.js:1:2)', ligne: 1, du_projet: true },
      ],
    });
    expect(JSON.stringify(corps)).not.toMatch(/jeanne|Martin|abc123|hunter2/i);
    expect(corps.a1[0].fichier).toBe('/Users/[masqué]/projets/site/app.ts');
    expect(corps.a1[1].fichier).toBe('C:\\Users\\[masqué]\\site\\app.cs');
    // Une page « /home/… » d'un site n'est pas un dossier personnel.
    expect((await relayer({ message: 'GET https://exemple.fr/home/panier.js' })).m).toBe('GET https://exemple.fr/home/panier.js');
  });

  it('un rapport trafiqué ne pollue ni les objets ni les en-têtes', async () => {
    const { recevoir, appels } = await relais(BRUT);
    expect(await recevoir('{"message":"m","__proto__":{"type":"Pollue"},"constructor":{"prototype":{"x":1}},"entetes":{"X-Cle":"autre"},"adresse":"https://ailleurs.exemple.fr"}')).toBe(204);
    expect(JSON.parse(appels[0]!.options.body).t).toBe('Erreur');
    expect(({} as Record<string, unknown>).x).toBeUndefined();
    expect(appels[0]!.url).toBe('https://suivi.exemple.fr/e');
    expect(appels[0]!.options.headers['X-Cle']).toBe('cle-tres-secrete');
  });
});

describe('le démarrage dit qu’aucun rapport ne partira', () => {
  const adresses = ['http://suivi.exemple.fr/e', 'suivi.exemple.fr', 'https://', 'ftp://suivi.exemple.fr'];
  it('adresse sans HTTPS : dans le relais et dans la capture du serveur, sans montrer l’adresse', async () => {
    for (const adresse of adresses) {
      const r = await relais(undefined, { ERREURS_ADRESSE: adresse, ERREURS_CLE: 'c' });
      expect(r.avertissements, adresse).toHaveLength(1);
      expect(r.avertissements[0]).toContain('ERREURS_ADRESSE n\'est pas une adresse HTTPS complète');
      expect(r.avertissements[0]).not.toContain('suivi.exemple');
      expect(await r.recevoir({ message: 'Panne' })).toBe(204);
      expect(r.appels).toEqual([]);
      expect((await serveur({ ERREURS_ADRESSE: adresse, ERREURS_CLE: 'c' })).avertissements).toEqual(r.avertissements);
    }
  });
  it('une variable que les pages et le serveur partagent n’est annoncée qu’une fois', async () => {
    const { genererProjetServeur } = await import('../src/cibles/serveur/projet.js');
    const bloc = CLE + IMBRIQUE + VERS_ENV + REQUETE;
    const partage = enServeur(bloc).replace('page "accueil"', `${enPage(bloc).split('serveur "api"')[0]}page "accueil"`);
    const fichiers = genererProjetServeur(lire(partage).serveurs[0]!, { nom: 'Essai', source: 'essai.humalis' });
    expect(fichiers.get('src/humalis/capture-erreurs.ts')).toContain('for (const nom of ["ERREURS_ADRESSE","ERREURS_CLE"])');
    expect(fichiers.get('src/humalis/relais-erreurs.ts')).not.toContain('console.warn');
    // Les noms propres aux pages, eux, sont toujours annoncés par le relais.
    const autres = genererProjetServeur(lire(partage.replace(/^( {4})(jeton|envoyer)(.*)"ERREURS_/gm, '$1$2$3"PAGES_')).serveurs[0]!, { nom: 'Essai', source: 'essai.humalis' });
    expect(autres.get('src/humalis/relais-erreurs.ts')).toContain('for (const nom of ["PAGES_ADRESSE","PAGES_CLE"])');
  }, 30_000);
  it('rien n’est dit quand tout est réglé', async () => {
    expect((await relais()).avertissements).toEqual([]);
    expect((await relais(undefined, { ERREURS_ADRESSE: ' HTTPS://suivi.exemple.fr/e ', ERREURS_CLE: 'c' })).avertissements).toEqual([]);
  });
});

/** La capture du serveur produit, avec de fausses lignes Humalis (le module lignes.ts a ses propres essais). */
async function serveur(env: Record<string, string> = { ERREURS_ADRESSE: 'https://suivi.exemple.fr/e', ERREURS_CLE: 'c' }, bloc = CLE + IMBRIQUE + VERS_ENV + REQUETE) {
  const produit = codeCaptureErreurs(lire(enServeur(bloc)).serveurs[0]!);
  const code = stripTypeScriptTypes(produit)
    .replace(/import \{[^}]*\} from '\.\/lignes\.js';/, "const erreurDuJournal = (e) => e; const pileHumalis = (p) => p.replace(/[^\\s()]*\\/(\\w+\\.humalis):(\\d+):\\d+/g, 'ligne $2 de $1'); const ligneHumalis = () => 'api.humalis:7';")
    .replace('export async function rapporterErreur', 'module.exports.rapporterErreur = rapporterErreur; async function rapporterErreur')
    .replace('export function', 'function');
  const appels: Appele[] = [];
  const avertissements: string[] = [];
  const module = { exports: {} as { rapporterErreur: (e: unknown, page?: string) => Promise<void> } };
  new Function('module', 'process', 'fetch', 'console', code)(module, { env, on: () => undefined, cwd: () => '/srv/app' }, async (url: URL, options: never) => { appels.push({ url: String(url), options }); return { ok: true }; }, { warn: (m: string) => avertissements.push(m) });
  return { rapporter: module.exports.rapporterErreur, appels, avertissements };
}

const PILE_NODE = (message: string) => `RangeError: ${message}
    at payer (file:///srv/app/humalis-sources/api.humalis:7:3)
    at async Object.suivre [as f] (file:///srv/app/dist/src/serveur.js:40:12)
    at Layer.handle (/srv/app/node_modules/express/lib/router.js:95:5)
    at new Promise (<anonymous>)
    at file:///home/jeanne/autre.js:3:1
    at node:internal/process/task_queues:105:5`;

describe('la capture du serveur', () => {
  it('envoie le corps imbriqué, la pile en liste et l’instant de l’erreur', async () => {
    const { rapporter, appels } = await serveur();
    const erreur = Object.assign(new RangeError('trop grand'), { stack: PILE_NODE('trop grand') });
    const avant = Date.now();
    await rapporter(erreur, '/payer');
    const corps = JSON.parse(appels[0]!.options.body);
    expect(corps.contexte.plateforme).toBe('serveur');
    const [e] = corps.evenements;
    expect(Date.parse(e.horodatage)).toBeGreaterThanOrEqual(avant - 1);
    expect(e.exception).toEqual({ type: 'RangeError', message: 'trop grand', pile: [
      { fichier: 'api.humalis', fonction: 'payer', ligne: 7, app: true },
      { fichier: 'dist/src/serveur.js', fonction: 'Object.suivre [as f]', ligne: 40, app: false },
      { fichier: 'node_modules/express/lib/router.js', fonction: 'Layer.handle', ligne: 95, app: false },
      { fichier: '/home/[masqué]/autre.js', fonction: '', ligne: 3, app: false },
      { fichier: 'node:internal/process/task_queues', fonction: '', ligne: 105, app: false },
    ] });
  });

  it('lit les lignes particulières de V8 : parenthèses dans un dossier, code évalué, constructeur', async () => {
    const { rapporter, appels } = await serveur();
    await rapporter(Object.assign(new Error('x'), { stack: 'Error: x\n    at ouvrir (/srv/app/Boutique (1)/a.js:3:4)\n    at /srv/app/Boutique (1)/b.js:5:6\n    at Timeout.eval [as _onTimeout] (eval at evaluate (:370:30), <anonymous>:1:28)\n    at new Panier (/srv/app/c.js:7:8)' }));
    expect(JSON.parse(appels[0]!.options.body).evenements[0].exception.pile).toEqual([
      { fichier: 'Boutique (1)/a.js', fonction: 'ouvrir', ligne: 3, app: false },
      { fichier: 'Boutique (1)/b.js', fonction: '', ligne: 5, app: false },
      { fichier: '<anonymous>', fonction: 'Timeout.eval [as _onTimeout]', ligne: 1, app: false },
      { fichier: 'c.js', fonction: 'new Panier', ligne: 7, app: false },
    ]);
  });

  it('un message qui imite une pile n’y ajoute aucun appel', async () => {
    const { rapporter, appels } = await serveur();
    const message = 'refusé\n    at faux (/etc/passwd:1:1)\nx@/etc/shadow:2:2';
    await rapporter(Object.assign(new RangeError(message), { stack: PILE_NODE(message) }));
    expect(appels[0]!.options.body).not.toMatch(/"fichier":"\/etc/);
    expect(JSON.parse(appels[0]!.options.body).evenements[0].exception.pile).toHaveLength(5);
  });

  it('une pile illisible donne une liste vide, une valeur jetée qui n’est pas une erreur le type « Erreur »', async () => {
    const { rapporter, appels } = await serveur();
    for (const jetee of [Object.assign(new Error('a'), { stack: undefined }), Object.assign(new Error('b'), { stack: 'n’importe quoi' }), Object.assign(new Error('c'), { stack: 42, name: 12 })]) await rapporter(jetee);
    expect(appels.map((a) => JSON.parse(a.options.body).evenements[0].exception.pile)).toEqual([[], [], []]);
    await rapporter('un simple texte');
    const corps = JSON.parse(appels.at(-1)!.options.body);
    expect(corps.evenements[0].exception.message).toBe('Erreur inconnue');
    expect(JSON.parse(appels[2]!.options.body).evenements[0].exception.type).toBe('Erreur');
  });

  it('une pile immense est lue sans attendre et coupée à cent appels', async () => {
    const { rapporter, appels } = await serveur();
    const debut = performance.now();
    await rapporter(Object.assign(new Error('boucle'), { stack: 'Error: boucle\n' + '    at f (/a/b.js:1:1)\n'.repeat(200_000) }));
    await rapporter(Object.assign(new Error('ligne'), { stack: `Error: ligne\n    at ${' ('.repeat(300_000)}` }));
    expect(performance.now() - debut).toBeLessThan(1000);
    expect(JSON.parse(appels[0]!.options.body).evenements[0].exception.pile).toHaveLength(100);
  });

  it('un texte avec des valeurs de l’erreur reste possible', async () => {
    const { rapporter, appels } = await serveur(undefined, `${CLE}${VERS_ENV}avec texte = "Panne : {erreur.message} ({erreur.type})"\n`);
    await rapporter(new TypeError('x'));
    expect(JSON.parse(appels[0]!.options.body)).toEqual({ texte: 'Panne : x (TypeError)' });
  });
});

/** Une page : le script de capture, et une pile du navigateur choisie. */
async function page(bloc: string, options: { lignes?: boolean; plateforme?: 'web' | 'bureau'; crypto?: unknown } = {}) {
  const code = codeCaptureNavigateur(captureClient(lire(enPage(bloc)).formes), '1.0.0', "'https://api.exemple.fr'", options.plateforme);
  const appels: Appele[] = [];
  const fenetre = {
    onerror: null as unknown as (m: string, s: string, l: number, c: number, e?: unknown) => void,
    addEventListener: () => undefined,
    ...(options.lignes === false ? {} : { humalisLignes: { traduire: async (pile: string) => ({ pile: pile.replace(/https:\/\/site\.fr\/assets\/accueil\.js:1:200/g, 'ligne 9 de ma boutique.humalis'), ligne: 'ma boutique.humalis:9' }) } }),
  };
  new Function('window', 'location', 'fetch', 'crypto', code)(fenetre, { pathname: '/panier', host: 'site.fr' }, async (url: string, o: never) => { appels.push({ url, options: o }); return { ok: true }; }, options.crypto ?? crypto);
  const jeter = async (stack: unknown, message = 'Panne', Classe: ErrorConstructor = TypeError as never) => {
    fenetre.onerror(message, '', 1, 1, Object.assign(new Classe(message), { stack }));
    await attendre();
    return JSON.parse(appels.at(-1)!.options.body);
  };
  return { jeter, appels, fenetre };
}
const PILE_CHROME = 'TypeError: Panne\n    at payer (https://site.fr/assets/accueil.js:1:200)\n    at async https://site.fr/humalis/moteur.js?v=abc123:4:2\n    at https://cdn.exemple.org/lib.js:7:1';
const PILE_FIREFOX = 'payer@https://site.fr/assets/accueil.js:1:200\nasync*@https://site.fr/humalis/moteur.js?v=abc123:4:2\n@https://cdn.exemple.org/lib.js:7:1\n';
const ATTENDUS = [
  { fichier: 'ma boutique.humalis', fonction: 'payer', ligne: 9, app: true },
  { fichier: '/humalis/moteur.js', fonction: expect.any(String), ligne: 4, app: false },
  { fichier: 'https://cdn.exemple.org/lib.js', fonction: '', ligne: 7, app: false },
];

describe('la capture d’une page', () => {
  it.each([['Chrome', PILE_CHROME], ['Firefox et Safari', PILE_FIREFOX]])('envoie elle-même le corps imbriqué, sans clé secrète (%s)', async (_nom, pile) => {
    const { jeter, appels } = await page(IMBRIQUE + DIRECT + REQUETE);
    const corps = await jeter(pile);
    expect(appels[0]!.url).toBe('https://erreurs.exemple.fr/v1');
    expect(corps.contexte).toEqual({ environnement: 'production', plateforme: 'web', version: '1.0.0' });
    expect(corps.evenements[0]).toMatchObject({ id: expect.stringMatching(UUID), horodatage: expect.stringMatching(ISO), exception: { type: 'TypeError', message: 'Panne', pile: ATTENDUS } });
    expect(JSON.stringify(corps)).not.toContain('abc123');
  });

  it('au relais, n’envoie que les champs de l’erreur : ni la forme du corps, ni la clé', async () => {
    const { jeter, appels } = await page(CLE + IMBRIQUE + VERS_ENV + REQUETE);
    const corps = await jeter(PILE_CHROME);
    expect(appels[0]!.url).toBe('https://api.exemple.fr/humalis/erreurs');
    expect(Object.keys(corps).sort()).toEqual(['appels', 'date', 'ligne', 'message', 'page', 'pile', 'plateforme', 'type', 'version']);
    expect(corps.appels[0]).toEqual({ fichier: 'ma boutique.humalis', fonction: 'payer', ligne: 9, du_projet: true });
    // Ce que la page envoie, le relais l'accepte tel quel.
    const { relayer } = await relais();
    expect((await relayer(corps)).evenements[0].exception.pile).toEqual(ATTENDUS);
  });

  it('la forme plate n’envoie rien de nouveau au relais', async () => {
    const { jeter } = await page(`${CLE}${VERS_ENV}avec message = erreur.message et pile = erreur.pile\n`);
    expect(Object.keys(await jeter(PILE_CHROME)).sort()).toEqual(['ligne', 'message', 'page', 'pile', 'version']);
  });

  it('un rapport au relais tient dans ses 16 ko : les appels les plus anciens partent d’abord', async () => {
    const { jeter, appels } = await page(CLE + IMBRIQUE + VERS_ENV + REQUETE);
    const longue = Array.from({ length: 300 }, (_, i) => `    at f${i} (https://site.fr/${'é'.repeat(150)}/${i}.js:1:1)`).join('\n');
    const corps = await jeter(`TypeError: Panne\n${longue}`);
    expect(Buffer.byteLength(appels[0]!.options.body)).toBeLessThanOrEqual(16_000);
    expect(corps.appels.length).toBeGreaterThan(3);
    expect(corps.appels[0].fonction).toBe('f0');
    // Même sans appel à retirer, un message et une pile de caractères longs passent.
    await jeter('TypeError: x\n' + '\u0001'.repeat(5000), '\u0001'.repeat(5000));
    expect(Buffer.byteLength(appels[1]!.options.body)).toBeLessThanOrEqual(16_000);
  });

  it('sans table des lignes (site statique), le code des pages est du projet, celui de Humalis non', async () => {
    const { jeter } = await page(IMBRIQUE + DIRECT + REQUETE, { lignes: false });
    const { pile } = (await jeter(PILE_CHROME)).evenements[0].exception;
    expect(pile.map((a: { fichier: string; app: boolean }) => [a.fichier, a.app])).toEqual([['/assets/accueil.js', true], ['/humalis/moteur.js', false], ['https://cdn.exemple.org/lib.js', false]]);
  });

  it('dans une fenêtre d’Electron, la plateforme est « bureau »', async () => {
    const { jeter } = await page(IMBRIQUE + DIRECT + REQUETE, { plateforme: 'bureau' });
    expect((await jeter(PILE_CHROME)).contexte.plateforme).toBe('bureau');
  });

  it('une erreur sans objet (script d’ailleurs) garde sa position, jamais celle du script de capture', async () => {
    const { fenetre, appels } = await page(IMBRIQUE + DIRECT + REQUETE);
    fenetre.onerror('Script error.', '', 0, 0);
    await attendre();
    fenetre.onerror('Oups', 'https://site.fr/assets/accueil.js', 1, 200);
    await attendre();
    const piles = appels.map((a) => JSON.parse(a.options.body).evenements[0].exception.pile);
    expect(piles[0]).toEqual([]);
    expect(piles[1]).toEqual([{ fichier: 'ma boutique.humalis', fonction: '', ligne: 9, app: true }]);
  });

  it('l’avertissement « ResizeObserver » du navigateur n’est pas une panne de l’application ; une vraie erreur du même nom, si', async () => {
    const { fenetre, appels, jeter } = await page(IMBRIQUE + DIRECT + REQUETE);
    fenetre.onerror('ResizeObserver loop completed with undelivered notifications.', 'https://site.fr/curie', 0, 0);
    fenetre.onerror('ResizeObserver loop limit exceeded', 'https://site.fr/curie', 0, 0);
    await attendre();
    expect(appels).toEqual([]);
    await jeter(PILE_CHROME, 'ResizeObserver loop completed with undelivered notifications.');
    expect(appels).toHaveLength(1);
  });

  it('sur une adresse sans HTTPS, l’identifiant unique marche encore', async () => {
    const { jeter } = await page(IMBRIQUE + DIRECT + REQUETE, { crypto: { getRandomValues: (t: Uint8Array) => crypto.getRandomValues(t) } });
    expect((await jeter(PILE_CHROME)).evenements[0].id).toMatch(UUID);
  });

  it('un champ nommé __proto__ part comme les autres', async () => {
    const { jeter, appels } = await page(`${DIRECT}avec a1 = (fiche avec __proto__ erreur.type)\n`);
    await jeter(PILE_CHROME);
    expect(appels[0]!.options.body).toBe('{"a1":{"__proto__":"TypeError"}}');
  });
});

describe('le processus principal d’Electron', () => {
  it('envoie le corps imbriqué avec la plateforme « bureau »', async () => {
    const code = codeCaptureNode(captureClient(lire(enPage(IMBRIQUE + DIRECT + REQUETE)).formes)).replace('export async function rapporterErreur', 'module.exports.f = rapporterErreur; async function rapporterErreur');
    const appels: Appele[] = [];
    const module = { exports: {} as { f: (e: unknown) => Promise<void> } };
    new Function('module', 'process', 'fetch', stripTypeScriptTypes(code))(module, { on: () => undefined, cwd: () => '/' }, async (url: string, options: never) => { appels.push({ url, options }); });
    await module.exports.f(Object.assign(new TypeError('x'), { stack: 'TypeError: x\n    at ouvrir (file:///Users/jeanne/App.app/Contents/Resources/app.asar/dist/principal.js:3:4)' }));
    const corps = JSON.parse(appels[0]!.options.body);
    expect(corps.contexte.plateforme).toBe('bureau');
    expect(corps.evenements[0].exception.pile).toEqual([{ fichier: '/Users/[masqué]/App.app/Contents/Resources/app.asar/dist/principal.js', fonction: 'ouvrir', ligne: 3, app: false }]);
  });
});

/** Une panne en entraîne souvent une autre : celles qui arrivent pendant un envoi attendent leur tour, aucune n'est perdue. */
describe('plusieurs erreurs au même moment', () => {
  const noms = (corps: string[]) => corps.map((c) => JSON.parse(c).evenements[0].exception.message);
  /** Un service lent : chaque envoi finit quand on le lui dit. */
  function lent() {
    const corps: string[] = [], finir: (() => void)[] = [];
    let ensemble = 0, leplus = 0;
    const envoi = async (_url: unknown, o: { body: string }) => { corps.push(o.body); leplus = Math.max(leplus, ++ensemble); await new Promise<void>((ok) => finir.push(ok)); ensemble -= 1; return { ok: true }; };
    const tout = async () => { for (let i = 0; i < 80; i++) { await attendre(); finir.shift()?.(); } };
    return { corps, envoi, tout, leplus: () => leplus };
  }
  const panne = (message: string) => Object.assign(new TypeError(message), { stack: `TypeError: ${message}\n    at payer (https://site.fr/assets/${message}.js:1:2)` });

  it('dans une page : chacune part, une seule à la fois, dans l’ordre', async () => {
    const s = lent();
    const fenetre = { onerror: null as unknown as (...a: unknown[]) => void, addEventListener: () => undefined };
    new Function('window', 'location', 'fetch', 'crypto', codeCaptureNavigateur(captureClient(lire(enPage(IMBRIQUE + DIRECT + REQUETE)).formes)))(fenetre, { pathname: '/', host: 'site.fr' }, s.envoi, crypto);
    for (const m of ['un', 'deux', 'trois']) fenetre.onerror(m, '', 1, 1, panne(m));
    await s.tout();
    expect(noms(s.corps)).toEqual(['un', 'deux', 'trois']);
    expect(s.leplus()).toBe(1);
  });

  it('une avalanche s’arrête à vingt en attente, et la suivante part encore après', async () => {
    const s = lent();
    const fenetre = { onerror: null as unknown as (...a: unknown[]) => void, addEventListener: () => undefined };
    new Function('window', 'location', 'fetch', 'crypto', codeCaptureNavigateur(captureClient(lire(enPage(IMBRIQUE + DIRECT + REQUETE)).formes)))(fenetre, { pathname: '/', host: 'site.fr' }, s.envoi, crypto);
    for (let i = 0; i < 100; i++) fenetre.onerror(`p${i}`, '', 1, 1, panne(`p${i}`));
    await s.tout();
    expect(s.corps).toHaveLength(20);
    fenetre.onerror('apres', '', 1, 1, panne('apres'));
    await s.tout();
    expect(noms(s.corps).at(-1)).toBe('apres');
  });

  it('dans le processus principal d’Electron et sur le serveur', async () => {
    const s = lent();
    const code = codeCaptureNode(captureClient(lire(enPage(IMBRIQUE + DIRECT + REQUETE)).formes)).replace('export async function rapporterErreur', 'module.exports.f = rapporterErreur; async function rapporterErreur');
    const module = { exports: {} as { f: (e: unknown) => Promise<void> } };
    new Function('module', 'process', 'fetch', stripTypeScriptTypes(code))(module, { on: () => undefined, cwd: () => '/' }, s.envoi);
    const bureau = Promise.all(['un', 'deux'].map((m) => module.exports.f(panne(m))));
    await s.tout(); await bureau;
    expect(noms(s.corps)).toEqual(['un', 'deux']);

    const { rapporter, appels } = await serveur();
    await Promise.all(['a', 'b', 'c'].map((m) => rapporter(panne(m))));
    expect(noms(appels.map((a) => a.options.body))).toEqual(['a', 'b', 'c']);
  });
});
