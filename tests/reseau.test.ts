import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { demarrer, type MachineLancee } from '../src/machine/lancer.js';
import { erreurs, programme } from './analyse/aide.js';
import { installerSiBesoin, dossierDEssai } from './aide-installation.js';

// Le réseau : les sockets TCP et UDP et le client WebSocket d'un programme, le bloc « websocket » d'un serveur (la
// machine de « humalis lancer » et le serveur produit). Chaque échange passe par de vrais ports, en local.

/** Un port libre de la machine. */
async function portLibre(): Promise<number> {
  return new Promise((ok) => {
    const serveur = createServer();
    serveur.listen(0, () => {
      const { port } = serveur.address() as { port: number };
      serveur.close(() => ok(port));
    });
  });
}

/** Le programme produit, lancé par Node avec ses arguments ; rend sa sortie quand il a fini. */
function lancerProgramme(source: string, args: string[] = [], dossier = mkdtempSync(join(tmpdir(), 'humalis-reseau-'))) {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'reseau', source: 'reseau.humalis' }).get('programme.mjs')!);
  const enfant = spawn(process.execPath, ['programme.mjs', ...args], { cwd: dossier });
  let sortie = '';
  let erreur = '';
  enfant.stdout.on('data', (m: Buffer) => (sortie += m.toString('utf8')));
  enfant.stderr.on('data', (m: Buffer) => (erreur += m.toString('utf8')));
  const fini = new Promise<{ code: number | null; sortie: string; erreur: string }>((ok) => enfant.on('close', (code) => {
    rmSync(dossier, { recursive: true, force: true });
    ok({ code, sortie, erreur });
  }));
  const attendreSortie = async (texte: string) => {
    const fin = Date.now() + 10000;
    while (!sortie.includes(texte) && Date.now() < fin) await new Promise((ok) => setTimeout(ok, 20));
  };
  return { fini, attendreSortie, arreter: () => enfant.kill() };
}

describe('le réseau : les phrases', () => {
  it('lit les phrases validées', () => {
    expect(erreurs(programme(
      'programme :',
      '>ecouter en tcp sur le port 7000 avec client :',
      '>>recevoir de client dans ligne',
      '>>envoyer "reçu : {ligne}" a client',
      '>>fermer client',
      '>se connecter en tcp a "localhost" port 7000 dans connexion',
      '>envoyer "bonjour" a connexion',
      '>recevoir de connexion dans reponse',
      '>afficher reponse',
      '>fermer connexion',
      ">arreter d'ecouter le port 7000",
      '>ecouter en udp sur le port 7001 avec message :',
      '>>afficher "{message.texte} venu de {message.adresse}"',
      '>>repondre "bien reçu" a message',
      '>envoyer "bonjour" en udp a "localhost" port 7001 dans retour',
      '>envoyer "sans réponse" en udp a "localhost" port 7001',
      '>se connecter en websocket a "ws://localhost:5173/ws/partie" dans ws',
      '>envoyer "coucou" a ws',
    ))).toEqual([]);
  });

  it('refuse une cible qui n’est pas une connexion, un port impossible, une adresse WebSocket incomplète', () => {
    const fautes = erreurs(programme(
      'programme :',
      '>variable n = 3',
      '>envoyer "x" a n',
      '>se connecter en websocket a "http://x" dans c',
      '>ecouter en tcp sur le port 70000 avec cl :',
      '>>fermer cl',
      '>repondre "x" a c',
      '>se connecter en tcp a 12 port "sept" dans d',
    ));
    expect(fautes.join('\n')).toContain('« envoyer … a » vise une connexion ; « n » est un nombre');
    expect(fautes.join('\n')).toContain('attend une adresse complète en ws:// ou wss://');
    expect(fautes.join('\n')).toContain('le port 70000 n\'existe pas');
    expect(fautes.join('\n')).toContain('« repondre » vise un message reçu en UDP');
    expect(fautes.join('\n')).toContain('la machine en texte');
    expect(fautes.join('\n')).toContain('un numéro de port (un nombre)');
  });

  it('le réseau s’écrit dans « programme : » seulement : refusé dans une page et une fonction, avec sa ligne', () => {
    expect(erreurs(programme('page "a" :', '>titre "A"', '>bouton "Ouvrir"', '>quand l\'utilisateur clique sur "Ouvrir" :', '>>se connecter en tcp a "localhost" port 7000 dans c'))[0])
      .toMatch(/^5 : « se connecter en tcp » s'écrit dans le bloc « programme : »/);
    expect(erreurs(programme('fonction f avec x :', '>arreter d\'ecouter le port x', '>rendre 1', '', 'programme :', '>afficher f(7000)'))[0]).toMatch(/^2 : « arreter d'ecouter » s'écrit dans le bloc « programme : »/);
  });


  it('le serveur : « websocket "…" pour … » et « envoyer … au client » / « a tous »', () => {
    const base = ['serveur "jeu" :', '>roles joueur', '>donnee coup :', '>>texte : texte', '>route "coups" :', '>>connecte peut lire coup'];
    expect(erreurs(programme(...base, '>websocket "partie" pour joueur :', '>>quand un message arrive :', '>>>envoyer message.texte a tous', '>>quand un client arrive :', '>>>envoyer "bienvenue" au client'))).toEqual([]);
    expect(erreurs(programme(...base, '>websocket "partie" pour pirate :', '>>quand un message arrive :', '>>>envoyer "x" a tous'))[0]).toContain('« pour pirate » : on écrit tous, connecte, ou un rôle du serveur');
    expect(compiler(programme(...base, '>websocket "partie" :', '>>quand un message arrive :', '>>>envoyer "x" a tous')).diagnostics[0]!.message).toContain('il manque « pour »');
    expect(erreurs(programme(...base, '>websocket "Partie 1" pour tous :', '>>quand un message arrive :', '>>>envoyer "x" a tous'))[0]).toContain('minuscules, chiffres et tirets');
    expect(erreurs(programme(...base, '>tous les jours a 7 h :', '>>envoyer "x" a tous'))[0]).toContain('s\'écrit dans un bloc « websocket "…" pour … : »');
  });
});

describe('le réseau d’un programme, pour de vrai', () => {
  it('TCP : un serveur et un client, chacun dans son programme', async () => {
    const port = await portLibre();
    const serveur = lancerProgramme(programme(
      'programme :',
      '>ecouter en tcp sur le port (en nombre de element 1 de arguments) avec client :',
      '>>recevoir de client dans ligne',
      '>>tant que ligne est different de rien :',
      '>>>si ligne est egal a "fin" :',
      '>>>>envoyer "au revoir" a client',
      '>>>>quitter avec le code 0',
      '>>>envoyer majuscules de ligne a client',
      '>>>recevoir de client dans ligne',
      '>afficher "prêt"',
    ), [String(port)]);
    await serveur.attendreSortie('prêt');
    const client = lancerProgramme(programme(
      'programme :',
      '>se connecter en tcp a "127.0.0.1" port (en nombre de element 1 de arguments) dans connexion',
      '>envoyer "bonjour" a connexion',
      '>recevoir de connexion dans un_retour',
      '>afficher un_retour',
      '>envoyer "fin" a connexion',
      '>recevoir de connexion dans dernier',
      '>afficher dernier',
      '>fermer connexion',
    ), [String(port)]);
    const c = await client.fini;
    expect(c).toMatchObject({ code: 0, sortie: 'BONJOUR\nau revoir\n' });
    const s = await serveur.fini;
    expect(s).toMatchObject({ code: 0, sortie: 'prêt\n' });
  }, 30000);

  it('UDP : un message, sa réponse ; sans réponse, rien au bout de 5 secondes au plus', async () => {
    const port = await portLibre();
    const r = await lancerProgramme(programme(
      'programme :',
      '>calcul port = en nombre de element 1 de arguments',
      '>ecouter en udp sur le port port avec message :',
      '>>si message.texte est egal a "muet" :',
      '>>>afficher "reçu en silence"',
      '>>sinon :',
      '>>>repondre "bien reçu : {message.texte}" a message',
      '>envoyer "bonjour" en udp a "127.0.0.1" port port dans reponse',
      '>afficher reponse',
      '>envoyer "muet" en udp a "127.0.0.1" port port',
      '>attendre 0,2 seconde',
      ">arreter d'ecouter le port port",
    ), [String(port)]).fini;
    expect(r).toMatchObject({ code: 0, sortie: 'bien reçu : bonjour\nreçu en silence\n' });
  }, 30000);

  it('une erreur dit sa ligne Humalis : personne n’écoute, port déjà pris', async () => {
    const port = await portLibre();
    const refuse = await lancerProgramme(programme('programme :', '>afficher "début"', '>se connecter en tcp a "127.0.0.1" port (en nombre de element 1 de arguments) dans c'), [String(port)]).fini;
    expect(refuse.code).toBe(1);
    expect(refuse.erreur).toContain(`« se connecter en tcp » : personne n'écoute sur 127.0.0.1:${port}.`);
    const pris = await lancerProgramme(programme('programme :', '>calcul p = en nombre de element 1 de arguments', '>ecouter en tcp sur le port p avec a_1 :', '>>fermer a_1', '>ecouter en tcp sur le port p avec b_1 :', '>>fermer b_1'), [String(port)]).fini;
    expect(pris.code).toBe(1);
    expect(pris.erreur).toContain('ce programme écoute déjà le port');
  }, 30000);
});

describe('les websockets de la machine (humalis lancer), pour de vrai', () => {
  let lancee: MachineLancee | undefined;
  let dossier: string | undefined;
  afterEach(async () => {
    await lancee?.arreter();
    lancee = undefined;
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  });

  it('le serveur en mémoire sert /ws/partie ; un programme s’y connecte', async () => {
    dossier = mkdtempSync(join(tmpdir(), 'humalis-reseau-machine-'));
    const fichier = join(dossier, 'jeu.humalis');
    writeFileSync(fichier, programme(
      'serveur "jeu" :',
      '>donnee coup :',
      '>>texte : texte',
      '>route "coups" :',
      '>>tout le monde peut lire coup',
      '>websocket "partie" pour tous :',
      '>>quand un client arrive :',
      '>>>envoyer "bienvenue" au client',
      '>>quand un message arrive :',
      '>>>creer coup avec texte = message.texte',
      '>>>calcul combien = nombre de coup',
      '>>>envoyer "{message.texte} ({combien} coups)" a tous',
      '>>quand un client part :',
      '>>>envoyer "un joueur est parti" a tous',
      '',
      'page "accueil" :',
      '>titre "Jeu"',
    ));
    lancee = await demarrer(fichier, { port: 0, ouvrir: false, dire: () => undefined });
    const port = new URL(lancee!.adresse).port;
    const r = await lancerProgramme(programme(
      'programme :',
      '>calcul adresse = "ws://localhost:{element 1 de arguments}/ws/partie"',
      '>se connecter en websocket a adresse dans connexion',
      '>recevoir de connexion dans accueil',
      '>afficher accueil',
      '>se connecter en websocket a adresse dans autre',
      '>recevoir de autre dans accueil_autre',
      '>envoyer "coucou" a connexion',
      '>recevoir de connexion dans echo',
      '>afficher echo',
      '>recevoir de autre dans echo_autre',
      '>afficher "l\'autre aussi : {echo_autre}"',
      '>fermer connexion',
      '>recevoir de autre dans depart',
      '>afficher depart',
      '>fermer autre',
    ), [port]).fini;
    expect(r).toMatchObject({ code: 0, sortie: 'bienvenue\ncoucou (1 coups)\nl\'autre aussi : coucou (1 coups)\nun joueur est parti\n' });
    expect(await (await fetch(`${lancee!.adresse}/api/coups`)).json()).toMatchObject([{ texte: 'coucou' }]);
    // Une adresse qui n'est pas un websocket : 404 ; une lecture ordinaire de /ws/partie n'ouvre rien.
    const inconnu = await lancerProgramme(programme('programme :', '>se connecter en websocket a "ws://localhost:{element 1 de arguments}/ws/rien" dans c'), [port]).fini;
    expect(inconnu.erreur).toContain('ne répond pas, ou refuse la connexion');
  }, 30000);
});

/** Une demande de websocket « à la main », pour lire le statut d'un refus (le WebSocket de Node ne le donne pas). */
function demande(base: string, chemin: string, entetes: Record<string, string> = {}): Promise<number> {
  return new Promise((ok) => {
    const r = request(base + chemin, { headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', ...entetes } });
    r.on('upgrade', (_res, socket) => {
      socket.destroy();
      ok(101);
    });
    r.on('response', (res) => {
      res.resume();
      ok(res.statusCode ?? 0);
    });
    r.on('error', () => ok(0));
    r.end();
  });
}

const SCENARIO = `
import { request } from 'node:http';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';

const secret = 'Essai-Solide-2026!';
const usersStore = createMemoryUsersStore();
const passwordHash = await hashPassword(secret);
await usersStore.create({ email: 'un@essai.test', role: 'joueur', passwordHash });
await usersStore.create({ email: 'deux@essai.test', role: 'joueur', passwordHash });
await usersStore.create({ email: 'arbitre@essai.test', role: 'arbitre', passwordHash });
const stockages = { coup: creerStockageMemoire() };
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages });
const ecoute = app.listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const port = ecoute.address().port;
const base = 'http://127.0.0.1:' + port;
const jeton = async (email) => (await (await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: secret }) })).json()).data.token;
const statut = (chemin, entetes = {}) => new Promise((ok) => {
  const r = request(base + chemin, { headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', ...entetes } });
  r.on('upgrade', (_res, socket) => { socket.destroy(); ok(101); });
  r.on('response', (res) => { res.resume(); ok(res.statusCode); });
  r.on('error', () => ok(0));
  r.end();
});
const ouvrir = (chemin, entetes = {}) => new Promise((ok) => {
  const ws = new WebSocket('ws://127.0.0.1:' + port + chemin, { headers: entetes });
  const recus = [];
  const suivants = [];
  ws.onmessage = (e) => { const attente = suivants.shift(); if (attente) attente(e.data); else recus.push(e.data); };
  ws.onopen = () => ok({ ws, recevoir: () => recus.length ? Promise.resolve(recus.shift()) : new Promise((r) => suivants.push(r)), ferme: new Promise((r) => ws.addEventListener('close', (e) => r(e.code))) });
  ws.onerror = () => ok(null);
});
const [un, deux, arbitre] = [await jeton('un@essai.test'), await jeton('deux@essai.test'), await jeton('arbitre@essai.test')];
const r = {};
r.sansSession = await statut('/ws/partie');
r.mauvaisRole = await statut('/ws/partie', { authorization: 'Bearer ' + arbitre });
r.inconnu = await statut('/ws/rien', { authorization: 'Bearer ' + un });
r.autreSite = await statut('/ws/partie', { authorization: 'Bearer ' + un, origin: 'https://ailleurs.exemple' });
r.memeSite = await statut('/ws/partie', { authorization: 'Bearer ' + un, origin: base });
r.lectureOrdinaire = (await fetch(base + '/ws/partie', { headers: { authorization: 'Bearer ' + un } })).status;
r.salonSansSession = await statut('/ws/salon');
const a = await ouvrir('/ws/partie', { authorization: 'Bearer ' + un });
const b = await ouvrir('/ws/partie', { authorization: 'Bearer ' + deux });
r.bienvenue = [await a.recevoir(), await b.recevoir()];
a.ws.send('coucou');
r.diffusion = [await a.recevoir(), await b.recevoir()];
a.ws.send('refus');
a.ws.send('encore');
r.apresRefus = [await a.recevoir(), await b.recevoir()];
r.fiches = (await stockages.coup.lister()).map((f) => f.texte);
a.ws.close();
r.depart = await b.recevoir();
b.ws.send(new Uint8Array([1, 2, 3]));
r.binaire = await b.ferme;
const c = await ouvrir('/ws/partie', { authorization: 'Bearer ' + un });
await c.recevoir();
c.ws.send('x'.repeat(70 * 1024));
r.tropGrand = await c.ferme;
const s = await ouvrir('/ws/salon');
s.ws.send('salut');
r.salon = await s.recevoir();
s.ws.close();
await s.ferme;
ecoute.close();
ecoute.closeAllConnections();
console.log(JSON.stringify(r));
process.exit(0);
`;

describe('les websockets d’un vrai serveur produit (--cible serveur)', () => {
  let r: Record<string, unknown>;
  beforeAll(() => {
    const { application, diagnostics } = compiler(readFileSync(new URL('./reseau-serveur.humalis', import.meta.url), 'utf8'));
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = dossierDEssai('humalis-websocket-serveur');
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

  it('les gardes d’une route : session, rôle ; 404 pour un nom inconnu ; une lecture ordinaire reçoit 426', () => {
    expect([r.sansSession, r.mauvaisRole, r.inconnu, r.lectureOrdinaire, r.salonSansSession]).toEqual([401, 403, 404, 426, 101]);
  });
  it('une page d’un autre site ne l’ouvre pas ; la même origine, si', () => {
    expect([r.autreSite, r.memeSite]).toEqual([403, 101]);
  });
  it('« au client », « a tous », dans une transaction : un refus n’écrit rien et n’envoie rien', () => {
    expect(r.bienvenue).toEqual(['bienvenue', 'bienvenue']);
    expect(r.diffusion).toEqual(['coucou (1 coups)', 'coucou (1 coups)']);
    expect(r.apresRefus).toEqual(['encore (2 coups)', 'encore (2 coups)']);
    expect(r.fiches).toEqual(['coucou', 'encore']);
    expect(r.depart).toBe('un joueur est parti');
    expect(r.salon).toBe('écho : salut');
  });
  it('un message binaire (1003) ou trop grand (1009) ferme la connexion', () => {
    expect([r.binaire, r.tropGrand]).toEqual([1003, 1009]);
  });
});

describe('la machine refuse une demande qui n’est pas un vrai websocket', () => {
  it('sans clé : 400', async () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-reseau-machine-'));
    const fichier = join(dossier, 'jeu.humalis');
    writeFileSync(fichier, programme('serveur "jeu" :', '>websocket "partie" pour connecte :', '>>quand un message arrive :', '>>>envoyer message.texte a tous', '', 'page "accueil" :', '>titre "Jeu"'));
    const lancee = await demarrer(fichier, { port: 0, ouvrir: false, dire: () => undefined });
    try {
      const base = lancee!.adresse;
      expect(await demande(base, '/ws/partie', { 'sec-websocket-key': 'court' })).toBe(400);
      expect(await demande(base, '/ws/partie')).toBe(401);
      expect(await demande(base, '/ws/partie', { origin: 'https://ailleurs.exemple' })).toBe(403);
    } finally {
      await lancee?.arreter();
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 30000);
});
