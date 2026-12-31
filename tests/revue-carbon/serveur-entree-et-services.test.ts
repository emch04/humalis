import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { connect } from 'node:net';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { fichiersEntree } from '../../src/cibles/serveur/entree.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { ecouterLocal, racineEssais } from './aide-serveur.js';

// Un vrai serveur démarre ici : cinq secondes ne suffisent pas toujours sur une machine occupée.
vi.setConfig({ testTimeout: 60_000 });

const PROGRAMME = `serveur "comptes" :
    documentation de l'api pour admin
    donnee profil :
        nom : texte
    route "profils" :
        connecte peut lire profil

serveur "assistant" :
    comptes du serveur "comptes"
    donnee dossier :
        titre : texte
        valide : booleen au depart faux
    route "dossiers" :
        connecte peut lire dossier
        connecte peut modifier dossier
        connecte peut faire "valider" sur dossier :
            changer dossier.valide par vrai
    route "mcp-dossiers" :
        agent externe connecte peut faire "valider" sur dossier avec accord

page "accueil" :
    titre "Accueil"
`;

function requeteBrute(port: number, texte: string): Promise<{ statut: number; corps: string }> {
  return new Promise((resoudre, rejeter) => {
    const sock = connect(port, '127.0.0.1', () => {
      sock.write(texte);
    });
    let recu = '';
    sock.setEncoding('utf8');
    sock.setTimeout(1500, () => {
      sock.destroy();
      const m = /^HTTP\/1\.[01] (\d{3})/.exec(recu);
      const sep = recu.indexOf('\r\n\r\n');
      resoudre({ statut: m ? Number(m[1]) : 0, corps: sep >= 0 ? recu.slice(sep + 4) : '' });
    });
    sock.on('data', (m) => {
      recu += m;
    });
    sock.on('error', rejeter);
    sock.on('end', () => {
      const m = /^HTTP\/1\.[01] (\d{3})/.exec(recu);
      const sep = recu.indexOf('\r\n\r\n');
      resoudre({ statut: m ? Number(m[1]) : 0, corps: sep >= 0 ? recu.slice(sep + 4) : '' });
    });
  });
}

describe('Relais « entree » et routes /auth/agents/accords d’un service secondaire', () => {
  let dossierEntree = '';
  let enfantEntree: ChildProcess | undefined;
  let portEntree = 0;
  let serveurEchoComptes: Server | undefined;
  let serveurEchoAssistant: Server | undefined;
  let serveurEchoSite: Server | undefined;
  let dernierRecuPar: { service: string; url: string; entetes: Record<string, unknown> } | undefined;

  beforeAll(async () => {
    const { application, diagnostics } = compiler(PROGRAMME);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    dossierEntree = join(racineEssais(), 'entree-' + Date.now());
    for (const [chemin, contenu] of fichiersEntree(application!.serveurs)) {
      const complet = join(dossierEntree, chemin);
      mkdirSync(dirname(complet), { recursive: true });
      writeFileSync(complet, contenu);
    }

    const creerEcho = async (nom: string) => {
      const s = createServer((req, res) => {
        dernierRecuPar = { service: nom, url: req.url ?? '', entetes: req.headers };
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ service: nom, url: req.url }));
      });
      await new Promise<void>((ok) => s.listen(0, '127.0.0.1', () => ok()));
      return { s, url: `http://127.0.0.1:${(s.address() as { port: number }).port}` };
    };
    const c = await creerEcho('comptes');
    const a = await creerEcho('assistant');
    const site = await creerEcho('site');
    serveurEchoComptes = c.s;
    serveurEchoAssistant = a.s;
    serveurEchoSite = site.s;

    // Port libre pour entree.mjs
    const probe = createServer();
    await new Promise<void>((ok) => probe.listen(0, '127.0.0.1', () => ok()));
    portEntree = (probe.address() as { port: number }).port;
    await new Promise<void>((ok) => probe.close(() => ok()));

    enfantEntree = spawn(process.execPath, ['entree.mjs'], {
      cwd: dossierEntree,
      env: {
        ...process.env,
        PORT: String(portEntree),
        HUMALIS_ECOUTE: '127.0.0.1',
        HUMALIS_SERVICE_COMPTES: c.url,
        HUMALIS_SERVICE_ASSISTANT: a.url,
        HUMALIS_ENTREE_SITE: site.url,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const debut = Date.now();
    for (;;) {
      try {
        const r = await fetch(`http://127.0.0.1:${portEntree}/api/dossiers`);
        if (r.status === 200) break;
      } catch {
        // pas encore prêt
      }
      if (Date.now() - debut > 10_000) throw new Error('entree.mjs ne démarre pas');
      await new Promise((ok) => setTimeout(ok, 50));
    }
  });

  afterAll(async () => {
    enfantEntree?.kill('SIGTERM');
    for (const s of [serveurEchoComptes, serveurEchoAssistant, serveurEchoSite]) {
      s?.closeAllConnections?.();
      s?.close();
    }
  });

  it('laisse passer /auth/agents/accords sur un service qui ne garde pas les comptes', async () => {
    const { application } = compiler(PROGRAMME);
    const srvAssistant = application!.serveurs.find((s) => s.nom === 'assistant')!;
    const fichiers = genererProjetServeur(srvAssistant, { nom: 'assistant', source: 'p.humalis' });
    const dossier = join(racineEssais(), 'srv-assistant-' + Date.now());
    for (const [chemin, contenu] of fichiers) {
      const complet = join(dossier, chemin);
      mkdirSync(dirname(complet), { recursive: true });
      writeFileSync(complet, contenu);
    }
    const textePkg = fichiers.get('package.json')!;
    const cacheDeps = join(racineEssais(), 'deps-assistant-mcp-v2');
    const marque = join(cacheDeps, 'node_modules', '.pret');
    if (!existsSync(marque)) {
      mkdirSync(cacheDeps, { recursive: true });
      writeFileSync(join(cacheDeps, 'package.json'), textePkg);
      execFileSync('npm', ['install', '--prefer-offline', '--no-audit', '--no-fund'], { cwd: cacheDeps, stdio: 'pipe' });
      writeFileSync(marque, 'ok');
    }
    symlinkSync(join(cacheDeps, 'node_modules'), join(dossier, 'node_modules'));
    try {
      execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe', encoding: 'utf8' });
    } catch (e) {
      const err = e as { stdout?: string; stderr?: string };
      throw new Error('tsc assistant :\n' + (err.stdout ?? '') + '\n' + (err.stderr ?? ''));
    }

    const { creerServeur } = (await import(pathToFileURL(join(dossier, 'dist/src/serveur.js')).href)) as {
      creerServeur: (o: Record<string, unknown>) => unknown;
    };
    const { creerStockageMemoire } = (await import(pathToFileURL(join(dossier, 'dist/src/humalis/stockage.js')).href)) as {
      creerStockageMemoire: () => unknown;
    };
    const { createMemoryUsersStore } = (await import(
      pathToFileURL(join(dossier, 'node_modules/@astratra/saas-kit/src/index.js')).href
    )) as { createMemoryUsersStore: () => unknown };
    const { signJwt } = (await import(pathToFileURL(join(dossier, 'node_modules/@astratra/security/src/index.js')).href)) as {
      signJwt: (p: Record<string, unknown>, s: string, o: Record<string, unknown>) => string;
    };

    const paireJetons = generateKeyPairSync('ec', {
      namedCurve: 'P-256',
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    const app = creerServeur({
      jwtSecret: 'inutilise-quand-cleDesJetons-est-la-mais-assez-long-2026',
      cleDesJetons: paireJetons.publicKey,
      usersStore: createMemoryUsersStore(),
      stockages: { dossier: creerStockageMemoire() },
    });
    const ecoute = await ecouterLocal(app);
    try {
      const jeton = signJwt({ id: 'u-1', email: 'alice@exemple.test', role: 'utilisateur', jti: 'j-1' }, paireJetons.privateKey, {
        algorithm: 'ES256',
        expiresIn: '15m',
      });
      // /auth/login doit rester bloqué (404 : tenu par « comptes »), mais /auth/agents/accords doit répondre 200.
      expect((await fetch(`${ecoute.url}/auth/login`, { method: 'POST' })).status).toBe(404);
      const accords = await fetch(`${ecoute.url}/auth/agents/accords`, {
        headers: { authorization: `Bearer ${jeton}` },
      });
      expect(accords.status).toBe(200);
      expect(await accords.json()).toEqual([]);
    } finally {
      await ecoute.fermer();
    }
  }, 60_000);

  it('route /auth/AGENTS/accords et /auth/%61gents/accords vers le service assistant et bloque /%6fpenapi.json', async () => {
    const rMaj = await requeteBrute(portEntree, 'GET /auth/AGENTS/accords HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n');
    expect(rMaj.statut).toBe(200);
    expect(dernierRecuPar?.service).toBe('assistant');

    const rEnc = await requeteBrute(portEntree, 'GET /auth/%61gents/accords HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n');
    expect(rEnc.statut).toBe(200);
    expect(dernierRecuPar?.service).toBe('assistant');

    // /openapi.json est bloqué (404) sur le relais multi-services ; /%6fpenapi.json ne doit pas fuir vers HUMALIS_ENTREE_SITE.
    const rDoc = await requeteBrute(portEntree, 'GET /%6fpenapi.json HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n');
    expect(rDoc.statut).toBe(404);
  });

  it('refuse (404) les traversées .. dans le relais, laisse passer une barre encodée dans un identifiant et retire les en-têtes nommés dans Connection', async () => {
    const trav = await requeteBrute(portEntree, 'GET /api/dossiers/../../interne HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n');
    expect(trav.statut).toBe(404);
    dernierRecuPar = undefined;
    for (const chemin of ['/api/dossiers/..%2f..%2finterne', '/api/dossiers/a%2f..%2finterne', '/api/dossiers/%2e%2e/interne', '/api/dossiers/..%5cinterne', '/api/dossiers/%00', '/api/dossiers/%E0%A4%A']) {
      expect((await requeteBrute(portEntree, `GET ${chemin} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`)).statut, chemin).toBe(404);
    }
    expect(dernierRecuPar).toBeUndefined();
    const barre = await requeteBrute(portEntree, 'GET /api/dossiers/a%2Fb HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n');
    expect(barre.statut).toBe(200);
    expect(dernierRecuPar).toBeDefined();

    const hop = await requeteBrute(
      portEntree,
      'GET /api/dossiers HTTP/1.1\r\nHost: localhost\r\nConnection: close, x-interne-hop\r\nX-Interne-Hop: secret\r\n\r\n',
    );
    expect(hop.statut).toBe(200);
    expect(dernierRecuPar?.service).toBe('assistant');
    expect(dernierRecuPar?.entetes['x-interne-hop']).toBeUndefined();
  });
});
