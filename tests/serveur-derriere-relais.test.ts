// Derrière un relais (HUMALIS_RELAIS) : le serveur garde ses connexions plus longtemps que lui. nginx et les
// répartiteurs d'AWS gardent une connexion inactive 60 secondes, Caddy 2 minutes ; un serveur qui la ferme avant eux
// reçoit un jour un envoi sur une connexion qu'il vient de fermer, et le visiteur lit une erreur 502.
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { fichiersEntree } from '../src/cibles/serveur/entree.js';
import { attendrePret, portsLibres } from './aide-ports.js';
import { preparerServeur } from './revue-400/aide-essais.js';

const SERVEUR = `serveur "notes" :
    donnee note :
        texte : texte
    route "notes" :
        tout le monde peut lire note

page "a" :
    titre "A"
`;
const SERVICES = `serveur "un" :
    donnee article :
        texte : texte
    route "un" :
        tout le monde peut lire article

serveur "deux" :
    donnee avis :
        texte : texte
    route "deux" :
        tout le monde peut lire avis

page "a" :
    titre "A"
`;

const enfants: ChildProcess[] = [];
async function lancer(dossier: string, fichier: string, env: Record<string, string>): Promise<{ port: number; enfant: ChildProcess }> {
  const port = (await portsLibres(1))[0]!;
  const enfant = spawn(process.execPath, [fichier], { cwd: dossier, env: { ...process.env, JWT_SECRET: 's'.repeat(48), DATABASE_URL: '', HUMALIS_BASE: '', HUMALIS_RELAIS: '', NODE_ENV: 'development', ...env, PORT: String(port) } });
  enfants.push(enfant);
  await attendrePret(enfant, fichier);
  return { port, enfant };
}

/** Une connexion tenue comme par un relais : une requête, une attente, puis une autre. Rend le nombre de réponses reçues. */
const reponsesApres = (port: number, chemin: string, attente: number) => new Promise<number>((fin) => {
  const client = connect(port, '127.0.0.1');
  const requete = `GET ${chemin} HTTP/1.1\r\nHost: essai\r\n\r\n`;
  let reponses = 0;
  client.on('data', (d) => {
    reponses += (String(d).match(/HTTP\/1\.1 \d+/g) ?? []).length;
    if (reponses === 2) client.destroy();
  });
  client.on('error', () => undefined);
  client.on('close', () => fin(reponses));
  client.write(requete);
  setTimeout(() => client.write(requete), attente);
});

/** Le temps que met un programme à s'arrêter, d'un SIGTERM à sa fin. */
async function arret(enfant: ChildProcess): Promise<{ code: number | null; secondes: number }> {
  const debut = performance.now();
  enfant.kill('SIGTERM');
  const [code] = (await once(enfant, 'exit')) as [number | null];
  return { code, secondes: (performance.now() - debut) / 1000 };
}

const pause = (ms: number) => new Promise((fin) => setTimeout(fin, ms));
afterAll(() => enfants.forEach((e) => e.kill('SIGKILL')));

describe('le serveur produit', { timeout: 60_000 }, () => {
  let dossier = '';
  beforeAll(() => { dossier = preparerServeur(SERVEUR, 'derriere-relais'); }, 180_000);

  it('garde la connexion de son relais, et ferme celle d’un visiteur direct après quelques secondes', async () => {
    const [direct, derriere] = await Promise.all([lancer(dossier, 'dist/src/demarrer.js', {}), lancer(dossier, 'dist/src/demarrer.js', { HUMALIS_RELAIS: '1' })]);
    expect(await Promise.all([reponsesApres(direct.port, '/api/notes', 8000), reponsesApres(derriere.port, '/api/notes', 8000)])).toEqual([1, 2]);
  });

  it('une connexion gardée ne retarde pas l’arrêt propre', async () => {
    const { port, enfant } = await lancer(dossier, 'dist/src/demarrer.js', { HUMALIS_RELAIS: '1' });
    const tenue = reponsesApres(port, '/api/notes', 60_000);
    await pause(500);
    const { code, secondes } = await arret(enfant);
    expect(code).toBe(0);
    expect(secondes).toBeLessThan(2);
    expect(await tenue).toBe(1);
  });
});

describe('le relais « entree »', { timeout: 60_000 }, () => {
  let dossier = '';
  let service: Server;
  let env: Record<string, string> = {};
  beforeAll(async () => {
    const { application } = compiler(SERVICES);
    dossier = mkdtempSync(join(tmpdir(), 'humalis-entree-'));
    for (const [chemin, contenu] of fichiersEntree(application!.serveurs)) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    // Un service d'essai : « lent » répond après une seconde et demie, « direct » ne finit jamais.
    service = createServer((req, res) => {
      if (req.url!.includes('direct')) return void res.writeHead(200, { 'content-type': 'text/event-stream' }).write('data: 1\n\n');
      setTimeout(() => res.end('ok'), req.url!.includes('lent') ? 1500 : 0);
    });
    await new Promise<void>((pret) => service.listen(0, '127.0.0.1', pret));
    const adresse = `http://127.0.0.1:${(service.address() as { port: number }).port}`;
    env = { HUMALIS_SERVICE_UN: adresse, HUMALIS_SERVICE_DEUX: adresse };
  });
  afterAll(() => { service?.closeAllConnections(); service?.close(); rmSync(dossier, { recursive: true, force: true }); });

  it('garde aussi la connexion du relais placé devant lui, seulement s’il y en a un', async () => {
    const [direct, derriere] = await Promise.all([lancer(dossier, 'entree.mjs', env), lancer(dossier, 'entree.mjs', { ...env, HUMALIS_RELAIS: '1' })]);
    expect(await Promise.all([reponsesApres(direct.port, '/api/un', 8000), reponsesApres(derriere.port, '/api/un', 8000)])).toEqual([1, 2]);
  });

  it('s’arrête dès que la requête en cours est finie, sans attendre la connexion gardée', async () => {
    const { port, enfant } = await lancer(dossier, 'entree.mjs', { ...env, HUMALIS_RELAIS: '1' });
    const tenue = reponsesApres(port, '/api/un/lent', 60_000);
    await pause(400);
    const { code, secondes } = await arret(enfant);
    expect(code).toBe(0);
    expect(secondes).toBeGreaterThan(0.8);
    expect(secondes).toBeLessThan(3);
    expect(await tenue).toBe(1);
  });

  it('une lecture en direct, qui ne finit jamais, n’empêche pas l’arrêt', async () => {
    const { port, enfant } = await lancer(dossier, 'entree.mjs', { ...env, HUMALIS_RELAIS: '1', HUMALIS_ARRET_SECONDES: '2' });
    const tenue = reponsesApres(port, '/api/un/direct', 60_000);
    await pause(400);
    const { code, secondes } = await arret(enfant);
    expect(code).toBe(0);
    expect(secondes).toBeLessThan(3.5);
    await tenue;
  });
});
