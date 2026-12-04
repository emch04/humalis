import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { dirname, join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { attendrePret, portLibre } from '../aide-ports.js';

/**
 * R400-Z2-9 : derrière un relais HTTPS (`X-Forwarded-Proto: https`, ou connexion chiffrée), `origineAcceptee` ne
 * comparait que `host` sans regarder le schéma `protocol` : une page servie ou interceptée en clair sur
 * `http://jeu.exemple` ouvrait les WebSocket et salons authentifiés (`wss://jeu.exemple`) avec les cookies de session.
 */
const SOURCE = `serveur "jeu" :
    roles joueur
    donnee partie :
        nom : texte
    route "parties" :
        tout le monde peut lire partie
    websocket "prive" pour connecte :
        quand un message arrive :
            envoyer message.texte au client
    salon "ligue" jusqu'a 4 joueurs pour connecte

page "accueil" :
    titre "Ligue"
`;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MOT_DE_PASSE = 'Essai-Solide-2026!';

function statutWs(baseHttp: string, chemin: string, entetes: Record<string, string>): Promise<number> {
  return new Promise((ok) => {
    const req = request(baseHttp + chemin, {
      headers: {
        connection: 'Upgrade',
        upgrade: 'websocket',
        'sec-websocket-version': '13',
        'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==',
        ...entetes,
      },
    });
    req.on('upgrade', (_res, socket) => { socket.destroy(); ok(101); });
    req.on('response', (res) => { res.resume(); ok(res.statusCode ?? 0); });
    req.on('error', () => ok(0));
    req.end();
  });
}

describe('R400-Z2-9 — refus d’une origine http:// non chiffrée vers un WebSocket servi en https (production)', () => {
  const dossier = dossierDEssai('humalis-r400-z2-9');
  let serveur: ChildProcess | undefined;
  let base = '';
  let cookieSession = '';

  beforeAll(async () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const sous of ['src', 'dist', 'tests', 'scripts']) rmSync(join(dossier, sous), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'jeu', source: 'jeu.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    installerSiBesoin(dossier);
    execFileSync('npm', ['run', 'build', '--silent'], { cwd: dossier, stdio: 'pipe' });
    const port = await portLibre();
    const { NODE_ENV: _retire, ...envBase } = process.env;
    void _retire;
    serveur = spawn('npm', ['start', '--silent'], {
      cwd: dossier,
      detached: true,
      env: {
        ...envBase,
        NODE_ENV: 'production',
        PORT: String(port),
        HUMALIS_ECOUTE: '127.0.0.1',
        HUMALIS_RELAIS: '1',
        JWT_SECRET: 's'.repeat(40),
        HUMALIS_ADMIN_EMAIL: 'admin@essai.test',
        HUMALIS_ADMIN_MOT_DE_PASSE: MOT_DE_PASSE,
        HUMALIS_LIMITE_API: '100000',
      },
    });
    await attendrePret(serveur, 'jeu');
    base = `http://127.0.0.1:${port}`;

    const login = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-proto': 'https', 'x-forwarded-host': 'jeu.exemple' },
      body: JSON.stringify({ email: 'admin@essai.test', password: MOT_DE_PASSE }),
    });
    expect(login.status).toBe(200);
    cookieSession = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  }, 120_000);

  afterAll(async () => {
    for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
      try { if (serveur?.pid) process.kill(-serveur.pid, signal); } catch { /* déjà arrêté */ }
      await pause(250);
    }
  });

  it('refuse (403) Origin: http://jeu.exemple avec le cookie de session quand la connexion arrive en https', async () => {
    const relaisHttps = {
      cookie: cookieSession,
      'x-forwarded-proto': 'https',
      'x-forwarded-host': 'jeu.exemple',
      'x-forwarded-for': '203.0.113.10',
    };
    for (const chemin of ['/humalis/salons/ligue', '/ws/prive']) {
      expect(await statutWs(base, chemin, { ...relaisHttps, origin: 'http://jeu.exemple' }), chemin).toBe(403);
      expect(await statutWs(base, chemin, { ...relaisHttps, 'x-forwarded-proto': 'http, https', origin: 'http://jeu.exemple' }), chemin).toBe(403);
      expect(await statutWs(base, chemin, { ...relaisHttps, origin: 'ftp://jeu.exemple' }), chemin).toBe(403);
      expect(await statutWs(base, chemin, { ...relaisHttps, origin: 'https://jeu.exemple' }), chemin).toBe(101);
      expect(await statutWs(base, chemin, { ...relaisHttps, origin: 'https://ailleurs.exemple' }), chemin).toBe(403);
    }
  });

  it('accepte toujours http:// quand la connexion elle-même arrive en http (développement ou réseau local)', async () => {
    const relaisHttp = {
      cookie: cookieSession,
      'x-forwarded-proto': 'http',
      'x-forwarded-host': 'jeu.exemple',
      'x-forwarded-for': '203.0.113.11',
    };
    expect(await statutWs(base, '/humalis/salons/ligue', { ...relaisHttp, origin: 'http://jeu.exemple' })).toBe(101);
  });
});
