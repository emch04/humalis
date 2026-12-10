import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';
import { attendrePret, portLibre } from './aide-ports.js';

/**
 * « Un tour d'agent à la fois par conversation », partagé quand l'application tourne à plusieurs exemplaires.
 *
 * Deux vrais serveurs produits, lancés comme en production (dist/src/demarrer.js), sur la même base PostgreSQL, puis
 * aussi sur le même Redis. Deux tours de la même conversation arrivent en même temps, l'un sur chaque exemplaire
 * (comme la reprise après un accord, quand la décision arrive sur l'autre exemplaire). Le second doit attendre la fin
 * du premier : le faux service d'IA ne les voit jamais en même temps, le second reçoit la réponse du premier dans son
 * historique, et la conversation garde tous ses tours (sans le verrou, le second relit la conversation avant que le
 * premier ne l'enregistre, et l'écrase en l'enregistrant).
 *
 *   HUMALIS_ESSAI_POSTGRES=postgres://…   (et HUMALIS_ESSAI_REDIS=redis://127.0.0.1:6379 pour le verrou dans Redis)
 */
const POSTGRES = process.env.HUMALIS_ESSAI_POSTGRES;
const REDIS = process.env.HUMALIS_ESSAI_REDIS;

const SOURCE = `serveur "aide" :
    ia
    agent "conseiller" :
        consignes "Tu réponds en une phrase."
        se souvient des conversations
    route "aide" :
        connecte peut parler a agent "conseiller"
`;

const ADMIN = 'admin@essai.test';
const MOT_DE_PASSE = 'Essai-Solide-2026!';
const DUREE_REPONSE_MS = 1500;

interface AppelIa { numero: number; debut: number; fin: number; messages: string }

const dossier = dossierDEssai('humalis-agents-verrou-tours');

describe.runIf(POSTGRES)('un tour à la fois par conversation, sur deux exemplaires', () => {
  let serveurIa: Server;
  let adresseIa = '';
  const appels: AppelIa[] = [];
  const lances: ChildProcess[] = [];

  beforeAll(async () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    for (const sousDossier of ['src', 'dist']) rmSync(join(dossier, sousDossier), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'aide', source: 'aide.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    installerSiBesoin(dossier);
    execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });

    // Un faux service d'IA (format OpenAI, en flux) qui met 1,5 s à répondre et note quand il travaille.
    serveurIa = createServer((req, res) => {
      let brut = '';
      req.on('data', (d) => (brut += d));
      req.on('end', async () => {
        const appel: AppelIa = { numero: appels.length + 1, debut: Date.now(), fin: 0, messages: brut };
        appels.push(appel);
        await new Promise((ok) => setTimeout(ok, DUREE_REPONSE_MS));
        appel.fin = Date.now();
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: 'Réponse numéro ' + appel.numero + '.' }, finish_reason: 'stop' }] }) + '\n\n');
        res.end('data: [DONE]\n\n');
      });
    });
    await new Promise<void>((ok) => serveurIa.listen(0, '127.0.0.1', ok));
    adresseIa = 'http://127.0.0.1:' + (serveurIa.address() as { port: number }).port + '/v1';
  }, 180_000);

  afterAll(async () => {
    for (const enfant of lances) enfant.kill();
    await new Promise<void>((ok) => (serveurIa ? serveurIa.close(() => ok()) : ok()));
  });

  async function lancer(nom: string, base: string, redis: string | undefined): Promise<string> {
    const port = await portLibre();
    const enfant = spawn('node', ['dist/src/demarrer.js'], {
      cwd: dossier,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        DATABASE_URL: base,
        ...(redis ? { HUMALIS_CACHE_ADRESSE: redis } : { HUMALIS_CACHE_ADRESSE: '' }),
        PORT: String(port),
        JWT_SECRET: 'secret-commun-aux-deux-exemplaires-'.padEnd(48, 'x'),
        HUMALIS_ADMIN_EMAIL: ADMIN,
        HUMALIS_ADMIN_MOT_DE_PASSE: MOT_DE_PASSE,
        HUMALIS_ADRESSE_SITE: 'http://127.0.0.1',
        HUMALIS_IA_ADRESSE: adresseIa,
        HUMALIS_IA_MODELE: 'modele-essai',
        HUMALIS_IA_PAR_HEURE: '1000',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    lances.push(enfant);
    let sortie = '';
    enfant.stdout!.on('data', (d) => (sortie += d));
    enfant.stderr!.on('data', (d) => (sortie += d));
    await attendrePret(enfant, nom);
    const adresse = 'http://127.0.0.1:' + port;
    for (let essai = 0; essai < 100; essai++) {
      if (await fetch(adresse + '/sante').then((x) => x.ok, () => false)) return adresse;
      await new Promise((suite) => setTimeout(suite, 200));
    }
    throw new Error(nom + ' ne démarre pas :\n' + sortie);
  }

  /** Un tour de l'agent sur un exemplaire : rend l'identifiant de la conversation et le texte reçu. */
  async function parler(adresse: string, jeton: string, message: string, conversationId?: string): Promise<{ statut: number; conversation?: string; texte: string }> {
    const reponse = await fetch(adresse + '/api/aide', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + jeton },
      body: JSON.stringify({ message, ...(conversationId ? { conversationId } : {}) }),
    });
    const brut = await reponse.text();
    const evenements = brut.split('\n\n').filter((l) => l.startsWith('data: ')).map((l) => JSON.parse(l.slice(6)));
    return { statut: reponse.status, conversation: evenements.find((e) => e.fin)?.fin?.conversation, texte: evenements.map((e) => e.t ?? '').join('') };
  }

  const variantes: Array<{ nom: string; redis: string | undefined }> = [{ nom: 'PostgreSQL seul', redis: undefined }, ...(REDIS ? [{ nom: 'Redis et PostgreSQL', redis: REDIS }] : [])];

  for (const variante of variantes) {
    it(`deux tours de la même conversation, un sur chaque exemplaire, passent l'un après l'autre (${variante.nom})`, async () => {
      appels.length = 0;
      const nomBase = 'humalis_tours_' + process.pid + '_' + (variante.redis ? 'redis' : 'pg');
      const pg = await import(join(dossier, 'node_modules', 'pg', 'lib', 'index.js'));
      const admin = new pg.default.Pool({ connectionString: POSTGRES, max: 1 });
      admin.on('error', () => undefined);
      await admin.query('DROP DATABASE IF EXISTS ' + nomBase + ' WITH (FORCE)');
      await admin.query('CREATE DATABASE ' + nomBase);
      const url = new URL(POSTGRES!);
      url.pathname = '/' + nomBase;
      const avant = lances.length;
      try {
        const a = await lancer('l’exemplaire A', url.href, variante.redis);
        const b = await lancer('l’exemplaire B', url.href, variante.redis);
        const connexion = await (await fetch(a + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: ADMIN, password: MOT_DE_PASSE }) })).json();
        const jeton: string = connexion.data.token;

        // La conversation s'ouvre sur A.
        const premier = await parler(a, jeton, 'Bonjour');
        expect(premier.statut).toBe(200);
        expect(premier.conversation).toBeTruthy();

        // Deux tours de cette conversation arrivent presque ensemble : l'un sur A, l'autre sur B.
        const surA = parler(a, jeton, 'Question posée sur A', premier.conversation);
        await new Promise((ok) => setTimeout(ok, 150));
        const surB = parler(b, jeton, 'Question posée sur B', premier.conversation);
        const [tourA, tourB] = await Promise.all([surA, surB]);
        expect(tourA.statut).toBe(200);
        expect(tourB.statut).toBe(200);
        expect(appels).toHaveLength(3);

        // Le faux service d'IA ne les a jamais vus en même temps : le second tour a attendu la fin du premier, et il
        // reçoit son historique (la question et la réponse du premier).
        const [, deuxieme, troisieme] = appels;
        expect(troisieme!.debut).toBeGreaterThanOrEqual(deuxieme!.fin);
        expect(troisieme!.messages).toContain('Réponse numéro 2.');

        // La conversation garde les trois tours, dans l'ordre (aucun n'a écrasé l'autre).
        const lue = await (await fetch(b + '/api/aide/conversations/' + premier.conversation, { headers: { authorization: 'Bearer ' + jeton } })).json();
        const textes = (lue.messages as Array<{ text?: string; content?: unknown }>).map((m) => m.text ?? (typeof m.content === 'string' ? m.content : JSON.stringify(m.content)));
        expect(textes.filter((t) => t.includes('Question posée sur A') || t.includes('Question posée sur B'))).toHaveLength(2);
        expect(textes.filter((t) => t.startsWith('Réponse numéro'))).toHaveLength(3);

        // Le lieu du verrou : Redis quand il est réglé (la table de PostgreSQL ne sert pas), sinon PostgreSQL.
        const base = new pg.default.Pool({ connectionString: url.href, max: 1 });
        base.on('error', () => undefined);
        const table = (await base.query("SELECT to_regclass('humalis_agents_tours') AS t")).rows[0].t;
        await base.end();
        if (variante.redis) expect(table).toBeNull();
        else expect(table).toBe('humalis_agents_tours');
      } finally {
        for (const enfant of lances.splice(avant)) enfant.kill();
        await new Promise((ok) => setTimeout(ok, 300));
        await admin.query('DROP DATABASE IF EXISTS ' + nomBase + ' WITH (FORCE)').catch(() => undefined);
        await admin.end();
      }
    }, 120_000);
  }
});
