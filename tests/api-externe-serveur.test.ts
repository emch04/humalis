import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { lireApiExterne } from '../src/cibles/serveur/api-externe.js';
import { codeTaches } from '../src/cibles/serveur/logique.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { verifierEnvoi } from '../src/machine/serveur/base.js';
import { demarrer } from '../src/machine/lancer.js';
import { Machine } from '../src/machine/machine.js';
import { erreurs, programme } from './analyse/aide.js';

const adressee = `envoyer requete vers l'environnement "API_ESSAI"`;
const entete = [
  'serveur "catalogue" :',
  '>donnee serie :',
  '>>titre : texte',
  '>>anilist : nombre',
  '>route "series" :',
  '>>tout le monde peut lire serie',
  '>>tout le monde peut creer serie',
];
const importation = [
  'pour chaque m dans reponse.data.Page.media :',
  '>creer serie avec titre = m.title.romaji et anilist = m.id',
];
const tache = (...lignes: string[]) => programme(...entete, '>tous les jours a 4 h :', ...lignes.map((l) => '>>' + l));
const requeteGraphQL = 'query { Page { media { id title { romaji } } } }';
const source = tache(`${adressee} avec query = "${requeteGraphQL}" et page_lue = 2 dans reponse`, ...importation);
const json = { data: { Page: { media: [{ id: 42, title: { romaji: 'Série A' } }, { id: 17, title: { romaji: 'Série B' } }] } } };
const ligneGET = `${adressee} dans reponse`;
const emplacements = [
  ['action', '>>seul admin peut faire "importer" sur serie :'],
  ['création', '>>quand serie est cree :'],
] as const;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function produire(code: string) {
  const { application, diagnostics } = compiler(code);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return genererProjetServeur(application!.serveurs[0], { nom: 'catalogue', source: 'catalogue.humalis' });
}

async function preparerMachine(code: string) {
  const journal: string[] = [];
  const machine = new Machine({ adresse: () => 'http://localhost:5173', lireApiExterne, journal: (ligne) => journal.push(ligne) });
  await machine.charger(code);
  expect(machine.erreurs).toBe('');
  const serveur = machine.serveur!;
  const lancer = () => serveur.lancerTache(serveur.etat().taches[0]);
  const lire = async () => {
    const r = await machine.traiter({ methode: 'GET', chemin: '/api/series', requete: new URLSearchParams(), entetes: {} });
    expect(r.statut).toBe(200);
    return JSON.parse(String(r.corps));
  };
  return { machine, lancer, lire, journal };
}

describe('analyse des appels extérieurs du serveur', () => {
  it('accepte le POST, le GET HTTPS et une liste de valeurs', () => {
    expect(erreurs(source)).toEqual([]);
    expect(erreurs(tache('envoyer requete vers "https://exemple.test" dans reponse', ...importation))).toEqual([]);
    expect(erreurs(tache('pour chaque m dans [1, 2] :', '>creer serie avec titre = "Série" et anilist = m'))).toEqual([]);
  });

  it.each(emplacements)('accepte une lecture dans une %s', (_, debut) => {
    expect(erreurs(programme(...entete, debut, '>>>' + ligneGET, ...importation.map((l) => '>>>' + l)))).toEqual([]);
  });

  it('refuse HTTP en dur et conserve la capture sans résultat', () => {
    expect(compiler(tache('envoyer requete vers "http://exemple.test" dans reponse')).diagnostics[0].message).toContain('adresse HTTPS complète');
    expect(erreurs(tache(`${adressee} avec message = "erreur"`))[0]).toContain('s’écrit seulement dans');
    const capture = (instruction: string) => programme(...entete, '>quand une erreur arrive :', '>>' + instruction);
    expect(erreurs(capture(`${adressee} avec message = erreur.message`))).toEqual([]);
    expect(erreurs(capture(`${adressee} avec message = erreur.message dans reponse`))[0]).toContain('la requête s’écrit sans « dans »');
  });

  it('garde les filtres de données et refuse de filtrer une liste JSON comme une donnée', () => {
    expect(erreurs(tache('pour chaque s dans serie ou anilist est 42 :', '>supprimer s'))).toEqual([]);
    expect(erreurs(tache(ligneGET, 'pour chaque m dans reponse.data ou id est 42 :', '>noter m'))[0]).toContain('filtres');
  });
});

describe('code du serveur produit', () => {
  it('produit un appel attendu, une boucle et règle l’adresse dans le fichier d’environnement', () => {
    const produit = produire(source);
    expect(produit.get('src/serveur.ts')).toMatch(/await lireApiExterne[\s\S]+for \(const[\s\S]+listeApiExterne/);
    expect(produit.get('.env.exemple')).toContain('\nAPI_ESSAI=');
    const transport = produit.get('src/humalis/api-externe.ts');
    expect(transport).toContain('fetch(');
    expect(transport).toMatch(/timeout\((?:10_000|10000|1e4)\)/);
    expect(transport).toContain('getReader');
  });

  it('exécute le corps de tâche produit sur les réponses de l’API', async () => {
    const produit = produire(source);
    const code = produit.get('src/humalis/api-externe.ts')!;
    const { lireApiExterne, listeApiExterne, champApiExterne } = await import(`data:text/javascript;base64,${Buffer.from(stripTypeScriptTypes(code)).toString('base64')}`);
    const corps = codeTaches(compiler(source).application!.serveurs[0]).replace('lancerTaches<typeof stockages>', 'lancerTaches');
    const fiches: unknown[] = [];
    let lancer!: () => Promise<void>;
    const lancerTaches = ([t]: { travail: (travail: unknown, magasin: unknown) => Promise<void> }[]) => {
      lancer = () => t.travail({}, { serie: { creer: (fiche: unknown) => fiches.push(fiche) } });
    };
    new Function('reclamerTache', 'lancerTaches', 'transaction', 'lireApiExterne', 'listeApiExterne', 'champApiExterne', 'Refus', 'noter', 'verifierEnvoi', stripTypeScriptTypes(corps))(
      true, lancerTaches, undefined, lireApiExterne, listeApiExterne, champApiExterne, Error, () => undefined, verifierEnvoi,
    );
    vi.stubEnv('API_ESSAI', 'https://exemple.test/catalogue');
    const fetch = vi.spyOn(globalThis, 'fetch');
    fetch.mockResolvedValueOnce(new Response('erreur', { status: 500 }));
    await expect(lancer()).rejects.toThrow('HTTP 500');
    fetch.mockResolvedValueOnce(new Response('non JSON'));
    await expect(lancer()).rejects.toThrow('JSON invalide');
    fetch.mockResolvedValueOnce(new Response(' '.repeat(5_000_001)));
    await expect(lancer()).rejects.toThrow('5 Mo');
    expect(fiches).toEqual([]);
    fetch.mockResolvedValueOnce(Response.json(json));
    await lancer();
    expect(fiches).toEqual([{ titre: 'Série A', anilist: 42 }, { titre: 'Série B', anilist: 17 }]);
  });

  it('exécute le module de transport généré', async () => {
    const code = produire(source).get('src/humalis/api-externe.ts')!;
    const { lireApiExterne } = await import(`data:text/javascript;base64,${Buffer.from(stripTypeScriptTypes(code)).toString('base64')}`);
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json(json));
    expect(await lireApiExterne(Error, 'https://exemple.test', { page_lue: 2 })).toEqual(json);
    expect(fetch).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      method: 'POST', body: '{"page_lue":2}', signal: expect.any(AbortSignal),
    }));
  });
});

describe('machine et transport JSON', () => {
  it('attend le POST, garde les clés et enregistre chaque élément', async () => {
    vi.stubEnv('API_ESSAI', 'https://exemple.test/catalogue');
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json(json));
    const { machine, lancer, lire } = await preparerMachine(source);
    try {
      expect(await lancer()).toEqual({ ok: true });
      expect(fetch).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
        method: 'POST', body: JSON.stringify({ query: requeteGraphQL, page_lue: 2 }),
      }));
      expect(await lire()).toMatchObject([{ titre: 'Série A', anilist: 42 }, { titre: 'Série B', anilist: 17 }]);
    } finally { machine.arreter(); }
  });

  it.each([
    ['HTTP 500', () => new Response('', { status: 500 }), /HTTP 500/],
    ['le JSON invalide', () => new Response('pas du JSON'), /JSON invalide/],
    ['plus de 5 Mo sans longueur annoncée', () => new Response(' '.repeat(5_000_001)), /5 Mo/],
    ['une valeur qui ne donne pas une liste', () => Response.json({ data: { Page: { media: {} } } }), /attend une liste/],
  ] as const)('arrête et journalise la tâche pour %s', async (_, repondre, message) => {
    vi.stubEnv('API_ESSAI', 'https://exemple.test/catalogue');
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(repondre()).mockResolvedValueOnce(Response.json(json));
    const { machine, lancer, lire, journal } = await preparerMachine(tache(ligneGET, ...importation));
    try {
      expect(await lancer()).toEqual({ ok: false, erreur: expect.stringMatching(message) });
      expect(journal.some((ligne) => /tâche.*échoué/.test(ligne) && message.test(ligne))).toBe(true);
      expect(await lire()).toEqual([]);
      expect(await lancer()).toEqual({ ok: true });
      expect(await lire()).toHaveLength(2);
      expect(fetch).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'GET', body: undefined }));
    } finally { machine.arreter(); }
  });

  it('accepte exactement 5 Mo et refuse une longueur annoncée supérieure', async () => {
    vi.stubEnv('API_ESSAI', 'https://exemple.test/catalogue');
    const texte = JSON.stringify(json);
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(texte, { headers: { 'content-length': '5000001' } }))
      .mockResolvedValueOnce(new Response(texte + ' '.repeat(5_000_000 - Buffer.byteLength(texte))));
    const { machine, lancer, lire } = await preparerMachine(tache(ligneGET, ...importation));
    try {
      expect(await lancer()).toEqual({ ok: false, erreur: expect.stringMatching(/5 Mo/) });
      expect(await lancer()).toEqual({ ok: true });
      expect(await lire()).toHaveLength(2);
    } finally { machine.arreter(); }
  });

  it('conserve une création concurrente quand la tâche est annulée', async () => {
    vi.stubEnv('API_ESSAI', 'https://exemple.test/catalogue');
    let recu!: () => void;
    const requetePartie = new Promise<void>((ok) => { recu = ok; });
    let repondre!: (reponse: Response) => void;
    const differee = new Promise<Response>((ok) => { repondre = ok; });
    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(() => {
      recu();
      return differee;
    });
    const { machine, lancer, lire } = await preparerMachine(tache(ligneGET, ...importation));
    try {
      const accueil = await machine.traiter({ methode: 'GET', chemin: '/api/series', requete: new URLSearchParams(), entetes: {} });
      const cookies = ([] as string[]).concat(accueil.entetes['set-cookie'] ?? []);
      const csrf = cookies.find((c) => c.startsWith('astratra_csrf='))!.split(';')[0];
      const tacheEnCours = lancer();
      await requetePartie;
      const creation = machine.traiter({ methode: 'POST', chemin: '/api/series', requete: new URLSearchParams(),
        entetes: { cookie: csrf, 'x-csrf-token': csrf.split('=')[1] }, corps: { titre: 'Autre création', anilist: 10 } });
      await new Promise<void>((ok) => setImmediate(ok));
      repondre(new Response('', { status: 500 }));
      expect((await creation).statut).toBe(201);
      expect(await tacheEnCours).toEqual({ ok: false, erreur: expect.stringMatching(/HTTP 500/) });
      expect(await lire()).toMatchObject([{ titre: 'Autre création', anilist: 10 }]);
    } finally {
      repondre(new Response('', { status: 500 }));
      machine.arreter();
    }
  });

  it('arrête aussi la lecture du corps au terme du délai', async () => {
    vi.stubEnv('API_ESSAI', 'https://exemple.test/catalogue');
    const controle = new AbortController();
    const delai = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controle.signal);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, options) => new Response(new ReadableStream({
      start(lecteur) {
        options!.signal!.addEventListener('abort', () => lecteur.error(options!.signal!.reason));
        controle.abort();
      },
    })));
    const { machine, lancer } = await preparerMachine(tache(ligneGET, ...importation));
    try {
      expect(await lancer()).toEqual({ ok: false, erreur: expect.stringMatching(/10 secondes/) });
      expect(delai).toHaveBeenCalledWith(10_000);
    } finally { machine.arreter(); }
  });

  it('annule la fiche si le déclencheur après création échoue', async () => {
    vi.stubEnv('API_ESSAI', 'https://exemple.test/catalogue');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 500 })).mockResolvedValueOnce(Response.json(json));
    const code = programme(...entete, '>>quand serie est cree :', '>>>' + ligneGET, ...importation.map((l) => '>>>' + l));
    const { machine, lire } = await preparerMachine(code);
    try {
      const accueil = await machine.traiter({ methode: 'GET', chemin: '/api/series', requete: new URLSearchParams(), entetes: {} });
      const cookies = ([] as string[]).concat(accueil.entetes['set-cookie'] ?? []);
      const csrf = cookies.find((c) => c.startsWith('astratra_csrf='))!.split(';')[0];
      const creer = () => machine.traiter({ methode: 'POST', chemin: '/api/series', requete: new URLSearchParams(),
        entetes: { cookie: csrf, 'x-csrf-token': csrf.split('=')[1] }, corps: { titre: 'Catalogue', anilist: 0 } });
      expect(await creer()).toMatchObject({ statut: 400, corps: expect.stringContaining('HTTP 500') });
      expect(await lire()).toEqual([]);
      expect((await creer()).statut).toBe(201);
      expect(await lire()).toMatchObject([{ titre: 'Catalogue' }, { titre: 'Série A' }, { titre: 'Série B' }]);
    } finally { machine.arreter(); }
  });

  it('annule tout l’import si un élément JSON ne respecte pas les champs de la donnée', async () => {
    vi.stubEnv('API_ESSAI', 'https://exemple.test/catalogue');
    const media = [json.data.Page.media[0], { ...json.data.Page.media[1], id: 'invalide' }];
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json({ data: { Page: { media } } }));
    const { machine, lancer, lire } = await preparerMachine(tache(ligneGET, ...importation));
    try {
      expect(await lancer()).toEqual({ ok: false, erreur: expect.stringMatching(/anilist.*nombre/) });
      expect(await lire()).toEqual([]);
    } finally { machine.arreter(); }
  });

  it('branche le transport dans humalis lancer', async () => {
    vi.stubEnv('API_ESSAI', 'https://exemple.test/catalogue');
    const appel = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json(json));
    vi.spyOn(Server.prototype, 'listen').mockImplementation(function (this: Server, ...argumentsEcoute: unknown[]) {
      (argumentsEcoute.at(-1) as () => void)();
      return this;
    });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-api-lancer-'));
    const fichier = join(dossier, 'catalogue.humalis');
    writeFileSync(fichier, source);
    const lancee = await demarrer(fichier, { port: 5173, ouvrir: false, dire: () => undefined });
    try {
      expect(lancee).toBeDefined();
      expect(lancee!.machine.limites()).toEqual([]);
      const serveur = lancee!.machine.serveur!;
      expect(await serveur.lancerTache(serveur.etat().taches[0])).toEqual({ ok: true });
      expect(appel).toHaveBeenCalledTimes(1);
    } finally {
      await lancee?.arreter();
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('affiche une limite et ne lance aucun appel dans l’aperçu sans réseau', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const machine = new Machine({ adresse: () => 'http://localhost:5173' });
    try {
      expect((await machine.charger(tache(ligneGET, ...importation))).ok).toBe(true);
      expect(machine.limites()).toContainEqual(expect.objectContaining({
        fonction: expect.stringContaining('envoyer requete'),
        traitement: 'refuse',
        emplacement: expect.stringContaining('ligne 9'),
      }));
      const serveur = machine.serveur!;
      expect(await serveur.lancerTache(serveur.etat().taches[0])).toEqual({
        ok: false, erreur: expect.stringMatching(/API externes.*aperçu/),
      });
      expect(fetch).not.toHaveBeenCalled();
    } finally { machine.arreter(); }
  });

  it('peut appeler une vraie API HTTP locale réglée dans l’environnement', async ({ skip }) => {
    const api = createServer((_req, res) => res.end(JSON.stringify(json)));
    try {
      await new Promise<void>((ok, echec) => api.once('error', echec).listen(0, '127.0.0.1', ok));
    } catch (erreur) {
      if (['EPERM', 'EACCES'].includes((erreur as NodeJS.ErrnoException).code ?? '')) return skip('Écoute locale interdite');
      throw erreur;
    }
    const adresse = api.address();
    if (!adresse || typeof adresse === 'string') throw new Error('Adresse du serveur d’essai absente');
    vi.stubEnv('API_ESSAI', `http://127.0.0.1:${adresse.port}`);
    try {
      const { machine, lancer, lire } = await preparerMachine(tache(ligneGET, ...importation));
      try {
        expect(await lancer()).toEqual({ ok: true });
        expect(await lire()).toHaveLength(2);
      } finally { machine.arreter(); }
    } finally {
      await new Promise<void>((ok) => api.close(() => ok()));
    }
  });
});
