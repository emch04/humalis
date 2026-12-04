import { beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { attendrePret, portLibre } from './aide-ports.js';
import { installerSiBesoin, dossierDEssai } from './aide-installation.js';

/**
 * « en cache pendant … », « vider le cache de "…" » et Redis (17 novembre 2026), sur un vrai serveur produit :
 * - en mémoire : une lecture gardée resservie, une écriture (route, action) qui la vide avant de répondre, une copie
 *   par compte quand la donnée est séparée, un résumé, et une API extérieure appelée une seule fois par la passerelle ;
 * - avec Redis (HUMALIS_ESSAI_REDIS et HUMALIS_ESSAI_POSTGRES) : deux exemplaires du serveur partagent le cache et les
 *   limites de requêtes, et une écriture sur l'un vide le cache de l'autre.
 */
const SOURCE = readFileSync(new URL('./serveur-cache.humalis', import.meta.url), 'utf8');

const SCENARIO = `
import { createServer } from 'node:http';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';

// Une API extérieure factice : elle compte ses appels et retient la clé reçue (ajoutée par la passerelle). Avec
// « ?echo=1 », elle renvoie sa clé dans sa réponse : la passerelle ne doit ni la transmettre ni la garder.
let appelsMeteo = 0;
let cleRecue = null;
const api = createServer((req, res) => {
  appelsMeteo++;
  const adresse = new URL(req.url, 'http://x');
  cleRecue = adresse.searchParams.get('key');
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ jours: [{ jour: 'lundi', ...(adresse.searchParams.get('echo') ? { cle: cleRecue } : {}) }] }));
});
await new Promise((pret) => api.listen(0, '127.0.0.1', pret));
process.env.HUMALIS_SOURCE_METEO = 'http://127.0.0.1:' + api.address().port;
process.env.METEO_CLE = 'cle-essai-secrete';
// Une valeur qui n'est pas un entier (revue Codex : elle faisait tourner l'éviction sans fin) : la valeur par défaut la remplace.
process.env.HUMALIS_CACHE_MAX = '0.5';
const { creerServeur } = await import('./dist/src/serveur.js');
const { creerStockageMemoire } = await import('./dist/src/humalis/stockage.js');

const secret = 'Essai-Solide-2026!';
const usersStore = createMemoryUsersStore();
const passwordHash = await hashPassword(secret);
const ids = {};
for (const [email, role] of [['gerant@essai.test', 'gerant'], ['lecteur.a@essai.test', 'lecteur'], ['lecteur.b@essai.test', 'lecteur'], ['auteur@essai.test', 'lecteur']]) ids[email] = (await usersStore.create({ email, role, passwordHash })).id;
const { cacheHumalis, lieuDeLaBase } = await import('./dist/src/humalis/cache.js');
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages: { livre: creerStockageMemoire(), note: creerStockageMemoire(), avis: creerStockageMemoire() } });
const ecoute = app.listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const json = { 'content-type': 'application/json' };
const qui = async (email) => ({ ...json, authorization: 'Bearer ' + (await (await fetch(base + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email, password: secret }) })).json()).data.token });
const appel = async (methode, chemin, entetes = json, corps) => {
  const reponse = await fetch(base + chemin, { method: methode, headers: entetes, body: corps === undefined ? undefined : JSON.stringify(corps) });
  return { statut: reponse.status, garde: reponse.headers.get('x-humalis-cache') === 'garde', corps: await reponse.json().catch(() => null) };
};
const [gerant, a, b] = await Promise.all(['gerant', 'lecteur.a', 'lecteur.b'].map((n) => qui(n + '@essai.test')));
const r = {};
r.livres1 = await appel('GET', '/api/livres');
r.livres2 = await appel('GET', '/api/livres');
r.cree = await appel('POST', '/api/livres', gerant, { titre: 'Neuf', prix: 12 });
r.livres3 = await appel('GET', '/api/livres');
r.livres4 = await appel('GET', '/api/livres');
r.solde = await appel('PATCH', '/api/livres/faire/solder/' + r.cree.corps.id, gerant, {});
r.livres5 = await appel('GET', '/api/livres');
r.resume1 = await appel('GET', '/api/livres/resume', gerant);
r.resume2 = await appel('GET', '/api/livres/resume', gerant);
await appel('POST', '/api/livres', gerant, { titre: 'Autre', prix: 30 });
r.resume3 = await appel('GET', '/api/livres/resume', gerant);
r.resumeLecteur = await appel('GET', '/api/livres/resume', a);
await appel('POST', '/api/notes', a, { texte: 'de A' });
await appel('POST', '/api/notes', b, { texte: 'de B' });
r.notesA1 = await appel('GET', '/api/notes', a);
r.notesB1 = await appel('GET', '/api/notes', b);
r.notesA2 = await appel('GET', '/api/notes', a);
r.notesB2 = await appel('GET', '/api/notes', b);
// Une copie gardée juste après une écriture sert encore une fois l'annonce groupée partie (100 ms plus tard) : un
// serveur seul ne revide pas son propre cache en recevant sa propre annonce (essai instable sous charge, 3 déc.).
await appel('POST', '/api/notes', a, { texte: 'encore de A' });
r.notesA3 = await appel('GET', '/api/notes', a);
await new Promise((suite) => setTimeout(suite, 300));
r.notesA4 = await appel('GET', '/api/notes', a);
r.meteo1 = await appel('GET', '/api/passerelle/meteo/previsions');
r.meteo2 = await appel('GET', '/api/passerelle/meteo/previsions', a);
r.appelsApresDeux = appelsMeteo;
r.cleRecue = cleRecue;
r.meteoAutre = await appel('GET', '/api/passerelle/meteo/previsions?ville=lyon');
r.appelsApresTrois = appelsMeteo;
// Une API qui renvoie sa clé : refusée, jamais gardée (le second appel repasse par l'API).
r.echo1 = await appel('GET', '/api/passerelle/meteo/previsions?echo=1');
r.echo2 = await appel('GET', '/api/passerelle/meteo/previsions?echo=1');
r.appelsApresEcho = appelsMeteo;
// Des paramètres que la liste ne comprend pas : la même copie, pas une nouvelle à chaque fois.
await appel('GET', '/api/livres?inutile=1');
r.inutile2 = await appel('GET', '/api/livres?inutile=2');
r.filtre = await appel('GET', '/api/livres?titre=Neuf');
// Un rôle qui change : la copie gardée pour l'ancien rôle ne sert plus.
await appel('GET', '/api/notes', a);
await usersStore.update(ids['lecteur.a@essai.test'], { role: 'gerant' });
const aGerant = await qui('lecteur.a@essai.test');
r.notesApresRole = await appel('GET', '/api/notes', aGerant);
// Un compte supprimé : ses avis rendus anonymes ne se relisent plus dans le cache.
const auteur = await qui('auteur@essai.test');
await appel('POST', '/api/avis', auteur, { texte: 'mon avis' });
await appel('GET', '/api/avis');
r.avisGarde = await appel('GET', '/api/avis');
r.suppression = await appel('POST', '/auth/suppression-compte', auteur, { motDePasse: secret });
r.avisApres = await appel('GET', '/api/avis');
r.idAuteur = ids['auteur@essai.test'];
// Une lecture rejouée à l'intérieur du serveur (la synchronisation) : sa réponse interne n'a pas « type ». Une copie
// est d'abord gardée pour cette même adresse : avant la correction, la lecture interne la trouvait et plantait.
await appel('GET', '/api/livres');
await appel('GET', '/api/livres');
r.interne = await Promise.race([
  new Promise((fin) => {
    const reponse = { statusCode: 200, set: () => reponse, json: () => fin('json appelé sans passer par next'), send: () => fin('copie envoyée') };
    Promise.resolve(cacheHumalis.lecture('livre', 300, undefined, [])({ method: 'GET', query: {}, baseUrl: '/api/livres', path: '/', originalUrl: '/api/livres' }, reponse, () => fin('next'))).catch((e) => fin('plantage : ' + e.message));
  }),
  new Promise((fin) => setTimeout(() => fin('bloquée'), 3000)),
]);
// Le préfixe des clés Redis : ni utilisateur, ni mot de passe, ni paramètre secret ; deux bases restent deux.
r.lieux = [
  lieuDeLaBase('postgres://lecteur:motdepasse-secret@/base?host=/var/run/postgresql'),
  lieuDeLaBase('postgres://lecteur:motdepasse-secret@relais/base?host=db-a'),
  lieuDeLaBase('postgres://lecteur:motdepasse-secret@relais/base?host=db-b'),
  lieuDeLaBase('mysql://lecteur:motdepasse-secret@hote:3306/base?password=motdepasse-secret&ssl-mode=REQUIRED&sslkey=/cle.pem'),
];
console.log(JSON.stringify(r));
ecoute.close();
api.close();
process.exit(0);
`;

function produire(dossier: string): void {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  for (const sousDossier of ['src', 'dist', 'tests', 'scripts']) rmSync(join(dossier, sousDossier), { recursive: true, force: true });
  for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'librairie', source: 'librairie.humalis' })) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  installerSiBesoin(dossier);
  execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
}

const dossier = dossierDEssai('humalis-cache');
type Reponse = { statut: number; garde: boolean; corps: unknown };
let journal = '';
let r: Record<string, Reponse> & { appelsApresDeux: number; appelsApresTrois: number; appelsApresEcho: number; cleRecue: string; idAuteur: string; interne: string };

describe('« en cache pendant » sur un vrai serveur produit, en mémoire', () => {
  beforeAll(() => {
    mkdirSync(dossier, { recursive: true });
    produire(dossier);
    writeFileSync(join(dossier, 'scenario.mjs'), SCENARIO);
    const joue = spawnSync('node', ['scenario.mjs'], { cwd: dossier, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    if (joue.status !== 0) throw new Error(joue.stderr);
    journal = joue.stderr;
    r = JSON.parse(joue.stdout.trim().split('\n').pop()!);
  }, 300_000);

  it('une connexion compte une fois dans chaque limite : express-rate-limit ne voit aucun « compté deux fois »', () => {
    expect(journal).not.toContain('ERR_ERL_DOUBLE_COUNT');
  });

  it('une lecture gardée est resservie sans repasser par la base', () => {
    expect(r.livres1).toMatchObject({ statut: 200, garde: false, corps: [] });
    expect(r.livres2).toMatchObject({ statut: 200, garde: true, corps: [] });
  });

  it('une écriture vide le cache avant de répondre : la lecture suivante voit la fiche', () => {
    expect(r.cree.statut).toBe(201);
    expect(r.livres3.garde).toBe(false);
    expect((r.livres3.corps as { titre: string }[]).map((l) => l.titre)).toEqual(['Neuf']);
    expect(r.livres4.garde).toBe(true);
  });

  it('une action (« faire "solder" ») vide aussi le cache', () => {
    expect(r.solde.statut).toBe(200);
    expect(r.livres5.garde).toBe(false);
    expect((r.livres5.corps as { prix: number }[])[0]!.prix).toBe(1);
  });

  it('un résumé se garde, et se recalcule après une écriture ; la garde des droits passe avant le cache', () => {
    expect(r.resume1).toMatchObject({ statut: 200, garde: false });
    expect(r.resume2).toMatchObject({ statut: 200, garde: true, corps: r.resume1.corps });
    expect(r.resume3.garde).toBe(false);
    expect(r.resume3.corps).toMatchObject({ total: 31 });
    expect(r.resumeLecteur.statut).toBe(403);
  });

  it('une donnée séparée par compte : chacun reçoit sa copie, jamais celle d’un autre', () => {
    expect(r.notesA1.corps).toMatchObject([{ texte: 'de A' }]);
    expect(r.notesB1.corps).toMatchObject([{ texte: 'de B' }]);
    expect(r.notesA2).toMatchObject({ garde: true, corps: [{ texte: 'de A' }] });
    expect(r.notesB2).toMatchObject({ garde: true, corps: [{ texte: 'de B' }] });
    expect((r.notesA2.corps as unknown[]).length).toBe(1);
  });

  it('une copie gardée juste après une écriture sert encore après l’annonce groupée : le serveur ne revide pas son cache en s’entendant lui-même', () => {
    expect(r.notesA3.garde).toBe(false);
    expect(r.notesA4).toMatchObject({ statut: 200, garde: true });
    expect((r.notesA4.corps as { texte: string }[]).map((n) => n.texte).sort()).toEqual(['de A', 'encore de A']);
  });

  it('la passerelle d’une source en cache n’appelle l’API extérieure qu’une fois pour tout le monde', () => {
    expect(r.meteo1).toMatchObject({ statut: 200, garde: false, corps: { jours: [{ jour: 'lundi' }] } });
    expect(JSON.stringify(r.meteo1.corps)).not.toContain('cle-essai-secrete');
    expect(r.meteo2).toMatchObject({ statut: 200, garde: true, corps: r.meteo1.corps });
    expect(r.appelsApresDeux).toBe(1);
    // La clé est bien partie vers l'API, et seulement là.
    expect(r.cleRecue).toBe('cle-essai-secrete');
    // D'autres paramètres : une autre réponse, donc un autre appel.
    expect(r.meteoAutre.garde).toBe(false);
    expect(r.appelsApresTrois).toBe(2);
  });

  it('une API qui renvoie sa clé : la réponse est refusée (502) et jamais gardée', () => {
    expect(r.echo1.statut).toBe(502);
    expect(JSON.stringify(r.echo1.corps)).not.toContain('cle-essai-secrete');
    expect(r.echo2).toMatchObject({ statut: 502, garde: false });
    expect(r.appelsApresEcho).toBe(r.appelsApresTrois + 2);
  });

  it('des paramètres que la liste ne comprend pas ne font pas une nouvelle copie ; un vrai filtre, si', () => {
    expect(r.inutile2.garde).toBe(true);
    expect(r.filtre).toMatchObject({ statut: 200, garde: false });
  });

  it('un rôle qui change : la copie gardée pour l’ancien rôle ne sert plus', () => {
    expect(r.notesApresRole).toMatchObject({ statut: 200, garde: false });
  });

  it('un compte supprimé : ses fiches rendues anonymes ne se relisent pas dans le cache', () => {
    expect(r.avisGarde.garde).toBe(true);
    expect(r.suppression.statut).toBeLessThan(300);
    expect(r.avisApres.garde).toBe(false);
    expect(JSON.stringify(r.avisApres.corps)).not.toContain(r.idAuteur as unknown as string);
  });

  it('une lecture rejouée dans le serveur (synchronisation) ne passe pas par le cache, même quand une copie existe', () => {
    expect(r.interne).toBe('next');
  });

  it('le préfixe des clés Redis ne contient aucun secret, et sépare deux bases', () => {
    const lieux = r.lieux as unknown as string[];
    for (const lieu of lieux) {
      expect(lieu).not.toContain('motdepasse');
      expect(lieu).not.toContain('lecteur');
      expect(lieu).not.toContain('/cle.pem');
    }
    expect(lieux[1]).not.toBe(lieux[2]);
    expect(lieux[3]).toContain('ssl-mode=REQUIRED');
  });

  it('un serveur dont seule une source est en cache compile (revue Codex : « direct » manquait)', () => {
    const seule = SOURCE.replace(/        en cache pendant [^\n]*\n/g, '').replace(/        vider le cache de "livres"\n/, '').replace(' dans livres en direct', ' dans livres').replace(/    route "moi" :\n        connecte peut lire et supprimer son compte\n/, '');
    expect(seule).toContain('    en cache pendant 30 minutes');
    const { application, diagnostics } = compiler(seule);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const autre = dossierDEssai('humalis-cache-source-seule');
    rmSync(autre, { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'librairie', source: 'librairie.humalis' })) {
      mkdirSync(dirname(join(autre, chemin)), { recursive: true });
      writeFileSync(join(autre, chemin), contenu);
    }
    symlinkSync(join(dossier, 'node_modules'), join(autre, 'node_modules'));
    expect(() => execFileSync('npx', ['tsc', '--noEmit'], { cwd: autre, stdio: 'pipe' })).not.toThrow();
  }, 120_000);
});

/**
 * Deux exemplaires du serveur, lancés comme en production (npm start), sur la même base PostgreSQL et le même Redis.
 *   HUMALIS_ESSAI_POSTGRES=postgres://…   HUMALIS_ESSAI_REDIS=redis://127.0.0.1:6379 (ou rediss://…)
 */
const POSTGRES = process.env.HUMALIS_ESSAI_POSTGRES;
const REDIS = process.env.HUMALIS_ESSAI_REDIS;

describe.runIf(POSTGRES && REDIS)('avec Redis : deux exemplaires partagent le cache et les limites', () => {
  const lances: ChildProcess[] = [];

  async function lancer(i: number, url: string): Promise<string> {
    // Un port choisi par le système, et la ligne « prêt » de ce serveur-ci : jamais le serveur d'un autre essai.
    const port = await portLibre();
    const enfant = spawn('node', ['dist/src/demarrer.js'], {
      cwd: dossier,
      env: { ...process.env, NODE_ENV: 'production', DATABASE_URL: url, HUMALIS_CACHE_ADRESSE: REDIS, HUMALIS_LIMITE_API: '40', PORT: String(port), JWT_SECRET: 'x'.repeat(40), HUMALIS_ADMIN_EMAIL: 'admin@essai.test', HUMALIS_ADMIN_MOT_DE_PASSE: 'Essai-Solide-2026!', HUMALIS_ADRESSE_SITE: 'http://127.0.0.1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    lances.push(enfant);
    let sortie = '';
    enfant.stdout!.on('data', (d) => (sortie += d));
    enfant.stderr!.on('data', (d) => (sortie += d));
    await attendrePret(enfant, 'le serveur ' + i);
    const base = 'http://127.0.0.1:' + port;
    for (let essai = 0; essai < 100; essai++) {
      if (await fetch(base + '/sante').then((x) => x.ok, () => false)) return base;
      await new Promise((suite) => setTimeout(suite, 200));
    }
    throw new Error('le serveur ' + i + ' ne démarre pas :\n' + sortie);
  }

  it('une lecture gardée par l’un sert à l’autre ; une écriture sur l’un vide le cache de l’autre ; les limites se partagent', async () => {
    mkdirSync(dossier, { recursive: true });
    produire(dossier);
    const nom = 'humalis_cache_' + process.pid;
    const pg = await import(join(dossier, 'node_modules', 'pg', 'lib', 'index.js'));
    const admin = new pg.default.Pool({ connectionString: POSTGRES, max: 1 });
    admin.on('error', () => undefined);
    await admin.query('DROP DATABASE IF EXISTS ' + nom);
    await admin.query('CREATE DATABASE ' + nom);
    const url = new URL(POSTGRES!);
    url.pathname = '/' + nom;
    try {
      const [a, b] = [await lancer(0, url.href), await lancer(1, url.href)];
      // Chaque démarrage abandonne les copies d'avant (une nouvelle époque dans Redis) : on laisse le second finir le sien.
      await new Promise((suite) => setTimeout(suite, 1000));
      const json = { 'content-type': 'application/json' };
      const jeton = (await (await fetch(a + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email: 'admin@essai.test', password: 'Essai-Solide-2026!' }) })).json()).data.token;
      const lire = async (base: string) => {
        const reponse = await fetch(base + '/api/livres');
        return { statut: reponse.status, garde: reponse.headers.get('x-humalis-cache') === 'garde', corps: await reponse.json().catch(() => null) };
      };
      expect((await lire(a)).garde).toBe(false);
      expect((await lire(b)).garde).toBe(true);
      const cree = await fetch(a + '/api/livres', { method: 'POST', headers: { ...json, authorization: 'Bearer ' + jeton }, body: JSON.stringify({ titre: 'Partagé', prix: 5 }) });
      expect(cree.status).toBe(201);
      const apres = await lire(b);
      // Une page « en direct » ouverte sur l'autre exemplaire est prévenue par Redis d'une écriture faite ici.
      const flux = await fetch(b + '/api/livres/direct');
      const lecteur = flux.body!.getReader();
      const recu = (async () => {
        let texte = '';
        while (!texte.includes('data: change')) {
          const { value, done } = await lecteur.read();
          if (done) break;
          texte += new TextDecoder().decode(value);
        }
        return texte.includes('data: change');
      })();
      await new Promise((suite) => setTimeout(suite, 300));
      await fetch(a + '/api/livres', { method: 'POST', headers: { ...json, authorization: 'Bearer ' + jeton }, body: JSON.stringify({ titre: 'Annoncé', prix: 7 }) });
      expect(await Promise.race([recu, new Promise((fin) => setTimeout(() => fin(false), 5000))])).toBe(true);
      await lecteur.cancel();
      expect(apres.garde).toBe(false);
      expect(apres.corps).toMatchObject([{ titre: 'Partagé' }]);
      // 40 requêtes par adresse pour les deux exemplaires ensemble : la limite est comptée dans Redis.
      const statuts: number[] = [];
      for (let i = 0; i < 46; i++) statuts.push((await lire(i % 2 ? a : b)).statut);
      expect(statuts.filter((s) => s === 429).length).toBeGreaterThan(0);
    } finally {
      for (const enfant of lances) enfant.kill();
      await new Promise((suite) => setTimeout(suite, 500));
      await admin.query('DROP DATABASE IF EXISTS ' + nom + ' WITH (FORCE)').catch(() => undefined);
      await admin.end();
    }
  }, 300_000);
});

/**
 * Deux pannes de Redis, sur un vrai Redis lancé dans un conteneur (revue Codex du cache, n°5 et n°16) :
 *   HUMALIS_ESSAI_POSTGRES=…  HUMALIS_ESSAI_REDIS=redis://127.0.0.1:6379  HUMALIS_ESSAI_REDIS_CONTENEUR=<nom du conteneur>
 * - Redis se tait sans couper la connexion (docker pause) : chaque requête répond à temps, depuis la base ;
 * - Redis reste connecté mais refuse d'écrire (REPLICAOF : lecture seule) : un vidage échoue, et aucun exemplaire ne
 *   ressert une copie d'avant l'écriture. Revenu, Redis garde de nouveau les réponses, et aucune n'est ancienne.
 */
const CONTENEUR = process.env.HUMALIS_ESSAI_REDIS_CONTENEUR;

describe.runIf(POSTGRES && REDIS && CONTENEUR)('avec Redis : deux pannes, sur un vrai Redis', () => {
  const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8', stdio: 'pipe' });
  const redisCli = (...args: string[]) => docker('exec', CONTENEUR!, 'redis-cli', ...args).trim();
  const pause = (ms: number) => new Promise((suite) => setTimeout(suite, ms));

  async function deuxExemplaires(nom: string, faire: (a: string, b: string, jeton: string) => Promise<void>): Promise<void> {
    mkdirSync(dossier, { recursive: true });
    if (!existsSync(join(dossier, 'dist', 'src', 'demarrer.js'))) produire(dossier);
    const pg = await import(join(dossier, 'node_modules', 'pg', 'lib', 'index.js'));
    const admin = new pg.default.Pool({ connectionString: POSTGRES, max: 1 });
    admin.on('error', () => undefined);
    await admin.query('DROP DATABASE IF EXISTS ' + nom);
    await admin.query('CREATE DATABASE ' + nom);
    const url = new URL(POSTGRES!);
    url.pathname = '/' + nom;
    const lances: ChildProcess[] = [];
    const lancer = async (i: number) => {
      // Un port choisi par le système, et la ligne « prêt » de ce serveur-ci : jamais le serveur d'un autre essai.
      const port = await portLibre();
      const enfant = spawn('node', ['dist/src/demarrer.js'], {
        cwd: dossier,
        env: { ...process.env, NODE_ENV: 'production', DATABASE_URL: url.href, HUMALIS_CACHE_ADRESSE: REDIS, PORT: String(port), JWT_SECRET: 'x'.repeat(40), HUMALIS_ADMIN_EMAIL: 'admin@essai.test', HUMALIS_ADMIN_MOT_DE_PASSE: 'Essai-Solide-2026!', HUMALIS_ADRESSE_SITE: 'http://127.0.0.1' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      lances.push(enfant);
      let sortie = '';
      enfant.stdout!.on('data', (d) => (sortie += d));
      enfant.stderr!.on('data', (d) => (sortie += d));
      await attendrePret(enfant, 'le serveur ' + i);
      const base = 'http://127.0.0.1:' + port;
      for (let essai = 0; essai < 100; essai++) {
        if (await fetch(base + '/sante').then((x) => x.ok, () => false)) return base;
        await pause(200);
      }
      throw new Error('le serveur ' + i + ' ne démarre pas :\n' + sortie);
    };
    try {
      const [a, b] = [await lancer(0), await lancer(1)];
      await pause(1000);
      const jeton = (await (await fetch(a + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@essai.test', password: 'Essai-Solide-2026!' }) })).json()).data.token;
      await faire(a, b, jeton);
    } finally {
      for (const enfant of lances) enfant.kill();
      await pause(500);
      await admin.query('DROP DATABASE IF EXISTS ' + nom + ' WITH (FORCE)').catch(() => undefined);
      await admin.end();
    }
  }

  /** Une lecture, chronométrée : son statut, si elle vient du cache, les titres lus, sa durée. */
  const lire = async (base: string) => {
    const debut = Date.now();
    const reponse = await fetch(base + '/api/livres', { signal: AbortSignal.timeout(10_000) });
    const corps = (await reponse.json().catch(() => [])) as { titre: string }[];
    return { statut: reponse.status, garde: reponse.headers.get('x-humalis-cache') === 'garde', titres: corps.map((l) => l.titre).sort(), duree: Date.now() - debut };
  };
  const creer = async (base: string, jeton: string, titre: string) => {
    const debut = Date.now();
    const reponse = await fetch(base + '/api/livres', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + jeton }, body: JSON.stringify({ titre, prix: 5 }), signal: AbortSignal.timeout(10_000) });
    return { statut: reponse.status, duree: Date.now() - debut };
  };

  it('Redis se tait sans couper la connexion : chaque requête répond à temps, et rien d’ancien ne revient après', async () => {
    await deuxExemplaires('humalis_cache_pause_' + process.pid, async (a, b, jeton) => {
      expect((await creer(a, jeton, 'Avant')).statut).toBe(201);
      await lire(a);
      expect((await lire(b)).garde).toBe(true);
      docker('pause', CONTENEUR!);
      try {
        // Seul A travaille pendant la panne ; B attend, sans avoir rien demandé à Redis.
        const pendant = [await lire(a), await creer(a, jeton, 'Pendant'), await lire(a)];
        for (const r of pendant) expect(r.duree, JSON.stringify(pendant)).toBeLessThan(3000);
        expect(pendant.map((r) => r.statut)).toEqual([200, 201, 200]);
        expect((pendant[2] as { titres: string[] }).titres).toEqual(['Avant', 'Pendant']);
        expect((await fetch(a + '/sante', { signal: AbortSignal.timeout(3000) })).status).toBeLessThan(600);
      } finally {
        docker('unpause', CONTENEUR!);
      }
      // Revenu : B lit tout de suite, puis les deux, plusieurs secondes ; jamais une copie d'avant « Pendant ».
      const vus: { titres: string[]; garde: boolean }[] = [];
      for (let i = 0; i < 18; i++) {
        vus.push(await lire(i % 3 === 2 ? a : b));
        await pause(i < 4 ? 50 : 500);
      }
      for (const v of vus) expect(v.titres, JSON.stringify(vus)).toEqual(['Avant', 'Pendant']);
      // Et le cache sert de nouveau.
      expect(vus.slice(-6).some((v) => v.garde), JSON.stringify(vus)).toBe(true);
    });
  }, 300_000);

  it('Redis reste connecté mais refuse d’écrire : un vidage échoue, et aucun exemplaire ne ressert une copie d’avant l’écriture', async () => {
    await deuxExemplaires('humalis_cache_lecture_seule_' + process.pid, async (a, b, jeton) => {
      expect((await creer(a, jeton, 'Avant')).statut).toBe(201);
      await lire(a);
      expect((await lire(b)).garde).toBe(true);
      // Lecture seule : Redis devient la copie d'un maître qui n'existe pas ; il garde ses clés et les sert, mais refuse d'écrire.
      redisCli('REPLICAOF', '127.0.0.1', '1');
      try {
        expect(redisCli('SET', 'humalis:essai', '1')).toContain('READONLY');
        expect((await creer(a, jeton, 'Refusé par Redis')).statut).toBe(201);
        const apres = [await lire(b), await lire(a), await lire(b)];
        for (const r of apres) expect(r.titres, JSON.stringify(apres)).toEqual(['Avant', 'Refusé par Redis']);
        // Une écriture sur l'autre exemplaire aussi.
        expect((await creer(b, jeton, 'Encore')).statut).toBe(201);
        for (const r of [await lire(a), await lire(b)]) expect(r.titres).toEqual(['Avant', 'Encore', 'Refusé par Redis']);
      } finally {
        redisCli('REPLICAOF', 'NO', 'ONE');
      }
      const vus: { titres: string[]; garde: boolean }[] = [];
      for (let i = 0; i < 12; i++) {
        vus.push(await lire(i % 2 ? a : b));
        await pause(500);
      }
      for (const v of vus) expect(v.titres, JSON.stringify(vus)).toEqual(['Avant', 'Encore', 'Refusé par Redis']);
      expect(vus.slice(-4).some((v) => v.garde), JSON.stringify(vus)).toBe(true);
    });
  }, 300_000);

  // Vérifications d'avant la revue 4.0.0 (3 déc.) : l'essai ci-dessus échouait à chaque fois sur un vrai Redis. Le
  // vidage raté n'arrêtait le cache que chez l'exemplaire qui écrivait ; l'autre ne l'apprenait que par l'annonce en
  // direct, groupée 100 ms plus tard, et ressertait entre-temps la copie d'avant l'écriture.
  it('Redis en lecture seule : une fiche supprimée sur un exemplaire ne revient jamais chez l’autre, même par dix lectures simultanées lancées dès la réponse', async () => {
    await deuxExemplaires('humalis_cache_suppression_' + process.pid, async (a, b, jeton) => {
      const cree = await fetch(a + '/api/livres', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + jeton }, body: JSON.stringify({ titre: 'Secret', prix: 5 }) });
      expect(cree.status).toBe(201);
      const { id } = (await cree.json()) as { id: string };
      expect((await creer(a, jeton, 'Public')).statut).toBe(201);
      await lire(a);
      expect((await lire(b)).garde).toBe(true);
      redisCli('REPLICAOF', '127.0.0.1', '1');
      try {
        expect(redisCli('SET', 'humalis:essai', '1')).toContain('READONLY');
        const supprime = await fetch(a + '/api/livres/' + id, { method: 'DELETE', headers: { authorization: 'Bearer ' + jeton } });
        expect([200, 204]).toContain(supprime.status);
        const lues = await Promise.all(Array.from({ length: 10 }, () => lire(b)));
        for (const r of lues) expect(r.titres, JSON.stringify(lues)).toEqual(['Public']);
        // Et dans l'autre sens : une écriture sur B, lue aussitôt sur A.
        expect((await creer(b, jeton, 'Nouveau')).statut).toBe(201);
        const surA = await Promise.all(Array.from({ length: 10 }, () => lire(a)));
        for (const r of surA) expect(r.titres, JSON.stringify(surA)).toEqual(['Nouveau', 'Public']);
      } finally {
        redisCli('REPLICAOF', 'NO', 'ONE');
      }
    });
  }, 300_000);
});

describe('l’annonce « en direct » d’une écriture de route ne revide pas le cache (essai instable trouvé le 1er déc.)', () => {
  it('direct.apres annonce avec « parUneRoute » : le vidage a déjà eu lieu avant la réponse ; les actions et les tâches vident toujours', () => {
    const fichiers = genererProjetServeur(compiler(SOURCE).application!.serveurs[0]!, { nom: 'librairie', source: 'serveur-cache.humalis' });
    const direct = [...fichiers.entries()].find(([chemin]) => chemin.endsWith('humalis/direct.ts'))![1];
    expect(direct).toContain("if (!parUneRoute) for (const suiveur of suiveurs) suiveur.local(cle);");
    expect(direct).toMatch(/annoncer\(typeof groupe === 'string' \? cle \+ '\|' \+ groupe : cle, true\)/);
    expect(direct).toContain('annonce: (cle: string): void => annoncer(cle),');
  });
});
