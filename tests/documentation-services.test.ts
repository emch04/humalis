// La documentation de l'API d'un projet en services (décidé par le responsable le 3 décembre 2026) : une adresse par
// service, pas de fusion. /documentation devient une page d'accueil qui liste les services documentés ; chaque service
// est servi à /documentation/<service> et /openapi/<service>.json, sous « humalis lancer » comme derrière le relais
// « entree ». Un projet à un seul serveur ne change pas (/openapi.json et /documentation).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer, request, type Server } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { fichiersEntree } from '../src/cibles/serveur/entree.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { variableDuService } from '../src/cibles/serveur/services.js';
import { adresseDocumentationService, cheminDocumentationServices } from '../src/cibles/serveur/openapi.js';

/** Trois services : deux documentés (l'un pour les admins seulement), un sans documentation. */
const PROJET_DOCUMENTE = readFileSync(new URL('./documentation-services.humalis', import.meta.url), 'utf8');

describe('les adresses de la documentation d’un projet en services', () => {
  it('le nom d’un service donne une adresse sûre : minuscules sans accent, chiffres et tirets', () => {
    expect(adresseDocumentationService('Catalogue été')).toBe('catalogue-ete');
    expect(adresseDocumentationService("L'atelier 2")).toBe('l-atelier-2');
    expect(adresseDocumentationService('identites')).toBe('identites');
  });

  it('lit chaque adresse, et refuse tout ce qui n’en est pas une', () => {
    expect(cheminDocumentationServices('/documentation')).toEqual({ genre: 'accueil' });
    expect(cheminDocumentationServices('/Documentation/')).toEqual({ genre: 'accueil' });
    expect(cheminDocumentationServices('/documentation/catalogue-ete')).toEqual({ genre: 'page', service: 'catalogue-ete' });
    expect(cheminDocumentationServices('/openapi/catalogue-ete.json')).toEqual({ genre: 'schema', service: 'catalogue-ete' });
    // Un projet en services n'a pas de document commun : /openapi.json n'est servi par personne.
    expect(cheminDocumentationServices('/openapi.json')).toEqual({ genre: 'inconnu' });
    for (const attaque of ['/documentation/../api/articles', '/documentation/..', '/documentation/%2e%2e/api', '/openapi/../api/articles.json',
      '/openapi/catalogue-ete', '/openapi/catalogue-ete.json/x', '/documentation/a/b', '/documentation/a%2fb', '/documentation/-x', '/openapi/.json']) {
      expect(cheminDocumentationServices(attaque), attaque).toEqual({ genre: 'inconnu' });
    }
    expect(cheminDocumentationServices('/api/articles')).toBeUndefined();
    expect(cheminDocumentationServices('/documentations')).toBeUndefined();
  });

  it('la page d’un service mène à son document et à l’accueil du projet ; un seul serveur ne change pas', () => {
    const page = (source: string, nom: string) => {
      const s = compiler(source).application!.serveurs.find((x) => x.nom === nom)!;
      return genererProjetServeur(s, { nom: 'p', source: 'p.humalis' }).get('src/humalis/documentation.ts')!;
    };
    const enServices = page(PROJET_DOCUMENTE, 'Catalogue été');
    expect(enServices).toContain('href=\\"/openapi/catalogue-ete.json\\"');
    expect(enServices).toContain('href=\\"/documentation\\"');
    const seul = page("serveur \"boutique\" :\n    documentation de l'api\n    donnee article :\n        nom : texte\n    route \"articles\" :\n        tout le monde peut lire article\n", 'boutique');
    expect(seul).toContain('href=\\"/openapi.json\\"');
    expect(seul).not.toContain('href=\\"/documentation\\"');
  });

  it('un nom de service qui ne garde aucune lettre latine ni chiffre est refusé : il ne donnerait aucune adresse', () => {
    const r = compiler(PROJET_DOCUMENTE.replace('serveur "stock" :', 'serveur "Ωμέγα" :'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([
      expect.stringContaining('« Ωμέγα » ne donne aucune adresse'),
    ]);
  });
});

// ─── Le relais « entree » produit, lancé pour de vrai devant deux faux services ─────────────────────────────────────

/** Un faux service : il note chaque chemin reçu et répond son nom, avec le cookie qu'il a reçu. */
function fauxService(nom: string, recus: string[]): Promise<{ serveur: Server; adresse: string }> {
  return new Promise((ok) => {
    const serveur = createServer((req, res) => {
      recus.push(`${req.method} ${req.url}`);
      const json = req.url === '/openapi.json';
      res.writeHead(200, { 'content-type': json ? 'application/json' : 'text/html', 'x-service': nom })
        .end(json ? JSON.stringify({ service: nom, cookie: req.headers.cookie ?? null }) : `<p>${nom}</p>`);
    });
    serveur.listen(0, '127.0.0.1', () => ok({ serveur, adresse: `http://127.0.0.1:${(serveur.address() as { port: number }).port}` }));
  });
}

/** Une requête au chemin brut : fetch normaliserait « .. » avant de l'envoyer, un attaquant non. */
const brut = (base: string, chemin: string, methode = 'GET'): Promise<number> => new Promise((ok, echec) => {
  const { hostname, port } = new URL(base);
  request({ hostname, port, path: chemin, method: methode }, (r) => { r.resume(); ok(r.statusCode ?? 0); }).on('error', echec).end();
});

const portLibre = (): Promise<number> => new Promise((ok) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const port = (s.address() as { port: number }).port;
    s.close(() => ok(port));
  });
});

describe('le relais « entree » expose la documentation de chaque service', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-entree-documentation-'));
  const recus: Record<string, string[]> = { identites: [], 'Catalogue été': [], stock: [] };
  const serveurs: Server[] = [];
  let relais: ChildProcess | undefined;
  let base = '';

  beforeAll(async () => {
    const { application } = compiler(PROJET_DOCUMENTE);
    for (const [chemin, contenu] of fichiersEntree(application!.serveurs)) writeFileSync(join(dossier, chemin), contenu);
    const env: Record<string, string> = {};
    for (const nom of Object.keys(recus)) {
      const f = await fauxService(nom, recus[nom]!);
      serveurs.push(f.serveur);
      env[variableDuService(nom)] = f.adresse;
    }
    const port = await portLibre();
    base = `http://127.0.0.1:${port}`;
    relais = spawn(process.execPath, ['entree.mjs'], { cwd: dossier, env: { ...process.env, ...env, PORT: String(port), HUMALIS_ECOUTE: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    await new Promise<void>((ok, echec) => {
      relais!.stdout!.on('data', (d) => { if (String(d).includes('prêt')) ok(); });
      relais!.once('exit', (code) => echec(new Error(`le relais s'est arrêté (${code})`)));
    });
  }, 20_000);

  afterAll(() => {
    relais?.kill();
    for (const s of serveurs) s.close();
    rmSync(dossier, { recursive: true, force: true });
  });

  it('/documentation est une page d’accueil qui liste les services documentés, sans script', async () => {
    const r = await fetch(`${base}/documentation`);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toMatch(/^text\/html/);
    expect(r.headers.get('content-security-policy')).toBe("default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    const page = await r.text();
    expect(page).toContain('href="/documentation/catalogue-ete"');
    expect(page).toContain('href="/openapi/catalogue-ete.json"');
    expect(page).toContain('href="/documentation/identites"');
    expect(page).toContain('Catalogue été');
    expect(page).toContain('réservée aux admins');
    expect(page).not.toContain('/documentation/stock');
    expect(page).not.toContain('<script');
    expect(Object.values(recus).flat()).toEqual([]);
  });

  it('chaque service garde sa documentation : le relais la lui demande à ses adresses, avec le cookie', async () => {
    const page = await fetch(`${base}/documentation/catalogue-ete`);
    expect(page.status).toBe(200);
    expect(await page.text()).toBe('<p>Catalogue été</p>');
    const schema = await fetch(`${base}/openapi/catalogue-ete.json`, { headers: { cookie: 'astratra_session=abc' } });
    expect(await schema.json()).toEqual({ service: 'Catalogue été', cookie: 'astratra_session=abc' });
    expect((await fetch(`${base}/Documentation/Identites/`)).headers.get('x-service')).toBe('identites');
    expect(recus['Catalogue été']).toEqual(['GET /documentation', 'GET /openapi.json']);
    expect(recus.identites).toEqual(['GET /documentation']);
    expect((await fetch(`${base}/documentation/catalogue-ete`, { method: 'HEAD' })).status).toBe(200);
  });

  it('un service sans documentation, un service inconnu, un chemin détourné : 404, et rien n’atteint un service', async () => {
    const avant = Object.values(recus).flat().length;
    for (const chemin of ['/documentation/stock', '/openapi/stock.json', '/documentation/inconnu', '/openapi.json',
      '/documentation/../api/pieces', '/documentation/..%2fapi%2fpieces', '/openapi/../api/pieces.json', '/documentation/catalogue-ete/x']) {
      expect(await brut(base, chemin), chemin).toBe(404);
    }
    expect(Object.values(recus).flat().length).toBe(avant);
  });

  it('la documentation ne répond qu’aux lectures (GET, HEAD) : 405 sinon', async () => {
    for (const [methode, chemin] of [['POST', '/documentation'], ['POST', '/documentation/catalogue-ete'], ['DELETE', '/openapi/catalogue-ete.json'], ['PUT', '/documentation/identites']]) {
      const r = await fetch(`${base}${chemin}`, { method: methode });
      expect(r.status, `${methode} ${chemin}`).toBe(405);
      expect(r.headers.get('allow')).toBe('GET, HEAD');
    }
    expect(recus['Catalogue été'].filter((l) => !l.startsWith('GET') && !l.startsWith('HEAD'))).toEqual([]);
  });

  it('les routes ordinaires passent toujours au service qui les sert', async () => {
    await fetch(`${base}/api/pieces`);
    expect(recus.stock).toContain('GET /api/pieces');
  });
});
