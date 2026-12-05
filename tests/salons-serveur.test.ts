import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { demarrer, type MachineLancee } from '../src/machine/lancer.js';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { installerSiBesoin, dossierDEssai } from './aide-installation.js';

// Les salons du multijoueur sur un vrai serveur produit (--cible serveur), construit et lancé : les gardes d'Astratra à
// l'ouverture, et les essais d'attaque (salon plein, faux joueur, messages trop gros ou trop fréquents, événement
// inconnu, message avant l'entrée), avec les jetons signés par @astratra/security.

const SCENARIO = `
import { request } from 'node:http';
import { createHmac } from 'node:crypto';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';

const secret = 'Essai-Solide-2026!';
const usersStore = createMemoryUsersStore();
const passwordHash = await hashPassword(secret);
await usersStore.create({ email: 'un@essai.test', role: 'joueur', passwordHash });
await usersStore.create({ email: 'arbitre@essai.test', role: 'arbitre', passwordHash });
const stockages = { temps: creerStockageMemoire() };
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages });
const ecoute = app.listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const port = ecoute.address().port;
const base = 'http://127.0.0.1:' + port;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const jeton = async (email) => (await (await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: secret }) })).json()).data.token;
const statut = (chemin, entetes = {}) => new Promise((ok) => {
  const r = request(base + chemin, { headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', ...entetes } });
  r.on('upgrade', (_res, socket) => { socket.destroy(); ok(101); });
  r.on('response', (res) => { res.resume(); ok(res.statusCode); });
  r.on('error', () => ok(0));
  r.end();
});
/** Un joueur : ses messages reçus (lus en JSON), sa fermeture (code), et ce qu'il envoie. */
const joueur = (chemin = '/humalis/salons/arene', entetes = {}) => new Promise((ok) => {
  const ws = new WebSocket('ws://127.0.0.1:' + port + chemin, { headers: entetes });
  const j = { ws, recus: [], ferme: new Promise((r) => ws.addEventListener('close', (e) => r(e.code))) };
  j.envoyer = (m) => ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  j.attendre = async (t, n = 1, delai = 3000) => {
    const fin = Date.now() + delai;
    while (j.recus.filter((m) => m.t === t).length < n && Date.now() < fin) await pause(10);
    return j.recus.filter((m) => m.t === t).at(n - 1);
  };
  j.code = () => Promise.race([j.ferme, pause(4000).then(() => 'ouverte')]);
  ws.onmessage = (e) => j.recus.push(JSON.parse(e.data));
  ws.onopen = () => ok(j);
  ws.onerror = () => ok(null);
});
const entrer = async (message) => { const j = await joueur(); j.envoyer({ t: 'entrer', ...message }); await j.attendre('entre', 1, 1500); return j; };
const r = {};

// Les gardes d'Astratra à l'ouverture.
const un = await jeton('un@essai.test');
const arbitre = await jeton('arbitre@essai.test');
r.gardes = {
  ligueSansSession: await statut('/humalis/salons/ligue'),
  ligueArbitre: await statut('/humalis/salons/ligue', { authorization: 'Bearer ' + arbitre }),
  ligueJoueur: await statut('/humalis/salons/ligue', { authorization: 'Bearer ' + un }),
  inconnu: await statut('/humalis/salons/rien'),
  autreSite: await statut('/humalis/salons/arene', { origin: 'https://ailleurs.exemple' }),
  memeSite: await statut('/humalis/salons/arene', { origin: base }),
  arene: await statut('/humalis/salons/arene'),
  lectureOrdinaire: (await fetch(base + '/humalis/salons/arene')).status,
};

// Entrer, se voir, l'événement validé par le serveur, le salon plein.
const a = await entrer({ mode: 'creer' });
const entreeA = await a.attendre('entre');
r.bienvenue = (await a.attendre('ev'))?.d;
const b = await entrer({ mode: 'code', code: entreeA.code.toLowerCase() });
const entreeB = await b.attendre('entre');
r.memeCode = entreeB.code === entreeA.code;
const c = await joueur();
c.envoyer({ t: 'entrer', mode: 'code', code: entreeA.code });
r.plein = { refus: (await c.attendre('refus'))?.code, fermeture: await c.code() };
a.envoyer({ t: 'etat', d: { id: entreeB.id, x: 5, y: 7, nom: 'Camille' } });
const vu = (await b.attendre('etats', 3))?.j ?? [];
r.vuParB = vu.map((x) => ({ id: x.id === entreeA.id ? 'A' : x.id, nom: x.nom, d: x.d }));
a.envoyer({ t: 'ev', n: 'tour', d: { temps: 5 }, s: 1 });
a.envoyer({ t: 'ev', n: 'tour', d: { temps: 12 }, s: 2 });
a.envoyer({ t: 'ev', n: 'coucou', s: 3 });
await b.attendre('ev', 3);
r.evenementsB = b.recus.filter((m) => m.t === 'ev').map((m) => [m.n, m.d, m.de === entreeA.id ? 'A' : m.de]);
r.temps = (await stockages.temps.lister()).map((f) => [f.valeur, f.pilote]);

// Le faux joueur : un jeton signé par une autre clé, un jeton modifié.
const forge = (charge) => {
  const entete = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const corps = Buffer.from(JSON.stringify({ ...charge, aud: 'humalis-salon', exp: Math.floor(Date.now() / 1000) + 600 })).toString('base64url');
  return entete + '.' + corps + '.' + createHmac('sha256', 'une-autre-cle').update(entete + '.' + corps).digest('base64url');
};
const [ent, corps, sig] = entreeA.jeton.split('.');
const modifie = ent + '.' + Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(corps, 'base64url')), j: entreeB.id })).toString('base64url') + '.' + sig;
r.fauxJoueur = [];
for (const faux of [forge({ s: 'arene', i: 'x', j: entreeA.id, c: null }), modifie, 'pas.un.jeton']) {
  const d = await joueur();
  d.envoyer({ t: 'entrer', mode: 'ouvert', reprise: { jeton: faux, recu: 0 } });
  r.fauxJoueur.push([(await d.attendre('refus'))?.code, await d.code()]);
}

// Les messages interdits : chacun ferme la connexion de celui qui l'envoie.
const ferme = async (envoi, avant = true) => {
  const j = avant ? await entrer({ mode: 'ouvert' }) : await joueur();
  await envoi(j);
  const code = await j.code();
  return code;
};
r.abus = {
  avantEntree: await ferme((j) => j.envoyer({ t: 'etat', d: { x: 1 } }), false),
  illisible: await ferme((j) => j.envoyer('{pas du json')),
  evenementInconnu: await ferme((j) => j.envoyer({ t: 'ev', n: 'triche', s: 1 })),
  etatTropGros: await ferme((j) => j.envoyer({ t: 'etat', d: { texte: 'x'.repeat(5000) } })),
  evenementTropGros: await ferme((j) => j.envoyer({ t: 'ev', n: 'coucou', s: 1, d: { texte: 'x'.repeat(17000) } })),
  trameTropGrande: await ferme((j) => j.envoyer('x'.repeat(70 * 1024))),
  etatsTropFrequents: await ferme((j) => { for (let i = 0; i < 130; i++) j.envoyer({ t: 'etat', d: { x: i } }); }),
  evenementsTropFrequents: await ferme((j) => { for (let i = 1; i <= 31; i++) j.envoyer({ t: 'ev', n: 'coucou', s: i }); }),
  nombreImpossible: await ferme((j) => j.envoyer('{"t":"etat","d":{"x":1e999}}')),
};
const lent = await joueur();
await pause(5300);
r.abus.entreeTardive = await lent.code();

// La reprise : B est coupé, A le voit « connecte faux », B revient avec son jeton (même id), A le voit revenir.
b.ws.close();
await pause(1300);
r.coupe = (a.recus.filter((m) => m.t === 'etats').at(-1)?.j ?? []).map((x) => x.connecte);
const b2 = await joueur();
b2.envoyer({ t: 'entrer', mode: 'ouvert', reprise: { jeton: entreeB.jeton, recu: entreeB.s } });
const reprise = await b2.attendre('entre');
r.reprise = { memeId: reprise?.id === entreeB.id, nom: reprise?.nom };
await pause(1300);
r.revenu = (a.recus.filter((m) => m.t === 'etats').at(-1)?.j ?? []).map((x) => x.connecte);
b2.envoyer({ t: 'quitter' });
for (let i = 0; i < 200 && !a.recus.some((m) => m.n === 'depart'); i++) await pause(10);
r.depart = a.recus.find((m) => m.n === 'depart')?.d;

ecoute.closeAllConnections?.();
ecoute.close();
console.log(JSON.stringify(r));
process.exit(0);
`;

describe('le démarrage du serveur produit branche les websockets et les salons', () => {
  it('demarrer.ts passe les demandes « Upgrade » de son serveur HTTP aux websockets et aux salons', () => {
    // Défaut trouvé en jouant l'arène : demarrer.ts créait son serveur HTTP par createServer(app), sans passer par
    // app.listen où les websockets se branchaient ; en production, ni un websocket ni un salon ne s'ouvrait (426).
    for (const fichier of ['./salons-serveur.humalis', './reseau-serveur.humalis']) {
      const { application } = compiler(readFileSync(new URL(fichier, import.meta.url), 'utf8'));
      const demarrer = genererProjetServeur(application!.serveurs[0]!, { nom: 'jeu', source: 'jeu.humalis' }).get('src/demarrer.ts')!;
      expect(demarrer, fichier).toMatch(/const auditeur = createServer\([^\n]*\bapp as unknown as RequestListener\);\n[^\n]*\n\(app as unknown as \{ brancherWebsockets\?[^\n]*\.brancherWebsockets\?\.\(auditeur\);/);
    }
  });
});

describe('les salons sur un vrai serveur produit (--cible serveur)', () => {
  let r: Record<string, Record<string, unknown> & unknown[]>;
  beforeAll(() => {
    const { application, diagnostics } = compiler(readFileSync(new URL('./salons-serveur.humalis', import.meta.url), 'utf8'));
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = dossierDEssai('humalis-salons-serveur');
    rmSync(join(dossier, 'src'), { recursive: true, force: true });
    rmSync(join(dossier, 'dist'), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'jeu', source: 'jeu.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    writeFileSync(join(dossier, 'scenario.mjs'), SCENARIO);
    installerSiBesoin(dossier);
    execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
    r = JSON.parse(execFileSync('node', ['scenario.mjs'], { cwd: dossier, encoding: 'utf8' }).trim().split('\n').at(-1)!);
  }, 300_000);

  it('les gardes d’une route : « pour joueur » demande une session et le rôle ; 404, 403 pour un autre site, 426', () => {
    expect(r.gardes).toEqual({ ligueSansSession: 401, ligueArbitre: 403, ligueJoueur: 101, inconnu: 404, autreSite: 403, memeSite: 101, arene: 101, lectureOrdinaire: 426 });
  });

  it('un salon créé se rejoint par son code ; le serveur souhaite la bienvenue ; un salon plein refuse (4001)', () => {
    expect(r.bienvenue).toEqual({ nom: 'Joueur 1' });
    expect(r.memeCode).toBe(true);
    expect(r.plein).toEqual({ refus: 'plein', fermeture: 4001 });
  });

  it('les autres voient l’état partagé ; un « id » envoyé par le client est ignoré ; un nom partagé remplace « Joueur N »', () => {
    expect(r.vuParB).toEqual([{ id: 'A', nom: 'Camille', d: { x: 5, y: 7, nom: 'Camille' } }]);
  });

  it('un événement validé par le serveur : refusé sans relais, accepté puis enregistré ; un événement simple est relayé', () => {
    expect(r.evenementsB).toEqual([
      ['bienvenue', { nom: 'Joueur 2' }, 'serveur'],
      ['tour-valide', { temps: 12, rang: 1 }, 'serveur'],
      ['coucou', {}, 'A'],
    ]);
    expect(r.temps).toEqual([[12, 'Camille']]);
  });

  it('faux joueur : un jeton d’une autre clé, modifié ou illisible est refusé (4005)', () => {
    expect(r.fauxJoueur).toEqual([['jeton', 4005], ['jeton', 4005], ['jeton', 4005]]);
  });

  it('les messages interdits ferment la connexion', () => {
    expect(r.abus).toEqual({
      avantEntree: 1008,
      illisible: 1008,
      evenementInconnu: 1008,
      etatTropGros: 1009,
      evenementTropGros: 1009,
      trameTropGrande: 1009,
      etatsTropFrequents: 1008,
      evenementsTropFrequents: 1008,
      nombreImpossible: 1008,
      entreeTardive: 1008,
    });
  });

  it('une coupure garde la place ; la reprise rend le même joueur ; le départ est annoncé', () => {
    expect(r.coupe).toEqual([false]);
    expect(r.reprise).toEqual({ memeId: true, nom: 'Joueur 2' });
    expect(r.revenu).toEqual([true]);
    expect(r.depart).toEqual({ nom: 'Joueur 2' });
  });
});

describe('les salons de la machine (humalis lancer), pour de vrai', () => {
  let lancee: MachineLancee | undefined;
  let dossier: string | undefined;
  afterEach(async () => {
    await lancee?.arreter();
    lancee = undefined;
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  });

  it('deux joueurs se voient, un événement validé par le serveur passe, le salon « pour joueur » demande une session', async () => {
    dossier = mkdtempSync(join(tmpdir(), 'humalis-salons-machine-'));
    const fichier = join(dossier, 'jeu.humalis');
    writeFileSync(fichier, readFileSync(new URL('./salons-serveur.humalis', import.meta.url), 'utf8'));
    lancee = await demarrer(fichier, { port: 0, ouvrir: false, dire: () => undefined });
    const adresse = lancee!.adresse.replace('http', 'ws') + '/humalis/salons/arene';
    const joueur = () => new Promise<{ ws: WebSocket; recus: Record<string, unknown>[]; ferme: Promise<number> }>((ok, ko) => {
      const ws = new WebSocket(adresse);
      const recus: Record<string, unknown>[] = [];
      const ferme = new Promise<number>((r) => ws.addEventListener('close', (e) => r(e.code)));
      ws.onmessage = (e) => recus.push(JSON.parse(String(e.data)));
      ws.onopen = () => ok({ ws, recus, ferme });
      ws.onerror = () => ko(new Error('connexion refusée'));
    });
    const attendre = async (j: { recus: Record<string, unknown>[] }, test: (m: Record<string, unknown>) => boolean) => {
      for (let i = 0; i < 300 && !j.recus.some(test); i++) await new Promise((r) => setTimeout(r, 10));
      return j.recus.find(test);
    };
    const a = await joueur();
    a.ws.send(JSON.stringify({ t: 'entrer', mode: 'ouvert' }));
    const entreeA = (await attendre(a, (m) => m.t === 'entre'))!;
    const b = await joueur();
    b.ws.send(JSON.stringify({ t: 'entrer', mode: 'ouvert' }));
    const entreeB = (await attendre(b, (m) => m.t === 'entre'))!;
    expect(entreeB.code).toBe(entreeA.code);
    a.ws.send(JSON.stringify({ t: 'etat', d: { x: 3, y: 4 } }));
    const vu = (await attendre(b, (m) => m.t === 'etats' && (m.j as { d: { x?: number } }[]).some((x) => x.d.x === 3)))!;
    expect((vu.j as Record<string, unknown>[])[0]).toMatchObject({ id: entreeA.id, nom: 'Joueur 1', connecte: true, d: { x: 3, y: 4 } });
    a.ws.send(JSON.stringify({ t: 'ev', n: 'tour', d: { temps: 15 }, s: 1 }));
    expect((await attendre(b, (m) => m.n === 'tour-valide'))!.d).toEqual({ temps: 15, rang: 1 });
    a.ws.send(JSON.stringify({ t: 'ev', n: 'coucou', s: 2 }));
    expect((await attendre(b, (m) => m.n === 'coucou'))!.de).toBe(entreeA.id);
    // Le salon « ligue » est « pour joueur » : sans session, la machine refuse l'ouverture.
    const refus = await new Promise<string>((ok) => {
      const ws = new WebSocket(lancee!.adresse.replace('http', 'ws') + '/humalis/salons/ligue');
      ws.onopen = () => ok('ouverte');
      ws.onerror = () => ok('refusée');
    });
    expect(refus).toBe('refusée');
    a.ws.close();
    b.ws.close();
  }, 30000);
});

describe.skipIf(!process.env.HUMALIS_ESSAI_REDIS)('salons multi-exemplaires sur un vrai Redis', () => {
  it('deux exemplaires reliés par HUMALIS_CACHE_ADRESSE partagent le même salon', async () => {
    // Le paquet « redis » des serveurs produits (Humalis lui-même n'en dépend pas) : celui d'un serveur produit préparé.
    const { createRequire } = await import('node:module');
    const { join } = await import('node:path');
    const { preparerServeur } = await import('./revue-400/aide-essais.js');
    const dossier = preparerServeur('serveur "salons" :\n    donnee note :\n        texte : texte\n    route "notes" :\n        seul admin peut lire note\n        seul admin peut creer note\n        seul admin peut modifier note\n        seul admin peut supprimer note\n\npage "accueil" :\n    titre "Accueil"\n', 'salons-redis');
    const { createClient } = createRequire(join(dossier, 'package.json'))('redis') as typeof import('redis');
    const url = process.env.HUMALIS_ESSAI_REDIS!;
    const pub = createClient({ url });
    const sub = createClient({ url });
    await pub.connect();
    await sub.connect();
    const canal = `humalis:test:salons:${Date.now()}`;
    const abonnes: Array<(m: string) => void> = [];
    await sub.subscribe(canal, (m) => { for (const f of abonnes) f(m); });
    const relais = {
      publier: (m: string) => pub.publish(canal, m),
      abonner: (f: (m: string) => void) => { abonnes.push(f); },
      garderCode: async (c: string, info: { id: string; nom: string; prive: boolean }) => { await pub.set(`humalis:test:salon:${c}`, JSON.stringify(info), { EX: 60 }); },
      lireCode: async (c: string) => { const v = await pub.get(`humalis:test:salon:${c}`); return v ? JSON.parse(v) : null; },
    };
    const { creerSalons } = await import('../src/reseau/salons.js');
    const regles = { nom: 'circuit', max: 8, cadence: 20, evenementsClients: ['coucou'], evenementsServeur: [], avecPas: false };
    const crochets = { jouer: async () => undefined, signer: (c: any) => JSON.stringify(c), verifier: (j: string) => JSON.parse(j), compter: async () => 1, relais };
    const s1 = creerSalons([regles], crochets);
    const s2 = creerSalons([regles], crochets);
    const msgsA: any[] = [];
    const msgsB: any[] = [];
    const e1 = s1.accueillir('circuit', { id: '1', envoyer: (t) => msgsA.push(JSON.parse(t)), fermer: () => undefined }, null);
    const e2 = s2.accueillir('circuit', { id: '2', envoyer: (t) => msgsB.push(JSON.parse(t)), fermer: () => undefined }, null);
    e1.message(JSON.stringify({ t: 'entrer', mode: 'ouvert' }));
    e2.message(JSON.stringify({ t: 'entrer', mode: 'ouvert' }));
    await new Promise((r) => setTimeout(r, 150));
    e1.message(JSON.stringify({ t: 'etat', d: { x: 99, nom: 'Zoe' } }));
    await new Promise((r) => setTimeout(r, 150));
    expect(msgsB.some((m) => m.t === 'etats' && m.j.some((j: any) => j.nom === 'Zoe' && j.d.x === 99))).toBe(true);
    s1.fermer();
    s2.fermer();
    await sub.quit();
    await pub.quit();
  }, 600_000);
});
