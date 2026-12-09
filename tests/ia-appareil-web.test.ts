import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { executerDansChromium } from '../src/outils/tests-web.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';
import { playwright, SANS_NAVIGATEUR } from './revue-400/aide-z7.js';

/**
 * Étape IA5 — Essais réels dans Chromium (Playwright) :
 * - modèle du système (API Prompt `window.LanguageModel`) : flux au fil de l'eau et « comme demande » ;
 * - modèle GGUF (`avec le modele "modeles/petit.gguf"`) : téléchargement vérifié par SHA-256 + faux moteur GGUF,
 *   et refus d'une empreinte fausse ;
 * - repli `sinon sur le serveur` : quand l'appareil ne peut pas, la question part vers `/auth/ia` (avec droits : 401/403
 *   refusé, utilisateur autorisé servi au fil de l'eau) ;
 * - `humalis tester` (`executerDansChromium`) avec `avec une ia simulee qui repond "…"` sans serveur.
 */

const PROGRAMME = `ia "locale" sur l'appareil
ia "assistant" sur l'appareil sinon sur le serveur
ia "maison" sur l'appareil avec le modele "modeles/petit.gguf"

type demande :
    produit : texte
    quantite : nombre
    urgent : booleen

serveur "carnet" :
    ia "assistant"
    connecte peut demander a ia
    donnee note :
        texte : texte
    route "notes" :
        connecte peut lire note

page "notes" :
    titre "Notes"
    variable notes = "Acheter 3 vélos urgents"
    variable resume = ""
    variable fiche = rien
    texte "Résumé : {resume}"
    texte "Produit : {fiche.produit}"
    texte "Quantité : {fiche.quantite}"
    bouton "Local"
    bouton "Fiche"
    bouton "Repli"
    bouton "Modele"
    quand l'utilisateur clique sur "Local" :
        demander a ia "locale" "Résume : {notes}" dans resume
    quand l'utilisateur clique sur "Fiche" :
        demander a ia "locale" "Extrais : {notes}" comme demande dans fiche
    quand l'utilisateur clique sur "Repli" :
        demander a ia "assistant" "Aide : {notes}" dans resume
    quand l'utilisateur clique sur "Modele" :
        demander a ia "maison" "Résume : {notes}" dans resume
`;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

const FAUX_GGUF = Buffer.from('GGUF\x03\x00\x00\x00modele-essai-chromium-ia5');
const SHA_GGUF = createHash('sha256').update(FAUX_GGUF).digest('hex');

const describeWeb = SANS_NAVIGATEUR ? describe.skip : describe;

describeWeb('IA5 — Page web réelle dans Chromium (système, GGUF vérifié, repli serveur, IA simulée)', () => {
  let dossierWeb: string;
  let serveurHttp: Server;
  let baseUrl: string;
  let autoriserServeur = true;
  let appelsServeur: { ia?: string; question?: unknown }[] = [];
  let servirMauvaisGguf = false;

  beforeAll(async () => {
    const r = compiler(PROGRAMME);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    serveurHttp = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname === '/modeles/petit.gguf') {
        const octets = servirMauvaisGguf ? Buffer.from('GGUF-CORROMPU') : FAUX_GGUF;
        res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': String(octets.length) });
        res.end(octets);
        return;
      }
      if (url.pathname === '/auth/me') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(autoriserServeur ? { id: 'u1', email: 'a@b.fr', role: 'utilisateur' } : null));
        return;
      }
      if (url.pathname === '/auth/ia' && req.method === 'POST') {
        let corps = '';
        req.on('data', (c) => (corps += c));
        req.on('end', () => {
          if (!autoriserServeur) {
            res.writeHead(401, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ erreur: 'connectez-vous pour interroger l’IA' }));
            return;
          }
          appelsServeur.push(JSON.parse(corps));
          res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
          res.write('data: {"t":"Réponse "}\n\n');
          setTimeout(() => {
            res.write('data: {"t":"du serveur."}\n\n');
            res.end();
          }, 40);
        });
        return;
      }
      const dist = join(dossierWeb, 'dist');
      let chemin = join(dist, url.pathname === '/' ? 'index.html' : url.pathname);
      if (existsSync(chemin) && !extname(chemin)) chemin = join(chemin, 'index.html');
      if (existsSync(chemin)) {
        res.writeHead(200, { 'content-type': MIME[extname(chemin)] ?? 'application/octet-stream' });
        res.end(readFileSync(chemin));
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((ok) => serveurHttp.listen(0, '127.0.0.1', () => ok()));
    const port = (serveurHttp.address() as { port: number }).port;
    baseUrl = `http://127.0.0.1:${port}`;

    dossierWeb = dossierDEssai('ia5-web');
    rmSync(join(dossierWeb, 'src'), { recursive: true, force: true });
    rmSync(join(dossierWeb, 'public'), { recursive: true, force: true });
    rmSync(join(dossierWeb, 'dist'), { recursive: true, force: true });
    const fichiers = genererProjetMoteur(r.application!, {
      nom: 'notes',
      source: 'notes.humalis',
      modelesIa: {
        'modeles/petit.gguf': { adresse: `${baseUrl}/modeles/petit.gguf`, sha256: SHA_GGUF, tailleMaxMo: 10 },
      },
    });
    // Retire @wllama/wllama du package.json d'essai pour construire hors ligne avec Vite (les essais utilisent le faux moteur injectable)
    const pkg = JSON.parse(fichiers.get('package.json')!);
    delete pkg.dependencies?.['@wllama/wllama'];
    fichiers.set('package.json', JSON.stringify(pkg, null, 2) + '\n');
    for (const [chemin, contenu] of fichiers) {
      const complet = join(dossierWeb, chemin);
      mkdirSync(join(complet, '..'), { recursive: true });
      writeFileSync(complet, contenu);
    }
    installerSiBesoin(dossierWeb);
    execFileSync('npx', ['vite', 'build'], { cwd: dossierWeb, stdio: 'pipe' });
  }, 120_000);

  afterAll(async () => {
    if (serveurHttp) await new Promise<void>((ok) => serveurHttp.close(() => ok()));
  });

  it('modèle du système (LanguageModel) : streaming au fil de l’eau et sortie structurée « comme demande »', async () => {
    const nav = await playwright()!.chromium.launch();
    try {
      const ctx = await nav.newContext();
      const page = await ctx.newPage();
      await page.addInitScript(() => {
        (window as any).LanguageModel = {
          async availability() { return 'available'; },
          async create() {
            return {
              promptStreaming() {
                return new ReadableStream({
                  async start(ctrl) {
                    ctrl.enqueue('Notes ');
                    await new Promise((r) => setTimeout(r, 40));
                    ctrl.enqueue('résumées localement.');
                    ctrl.close();
                  },
                });
              },
              async prompt(_invite: string, opts?: { responseConstraint?: unknown }) {
                if (opts?.responseConstraint) return JSON.stringify({ produit: 'vélo', quantite: 3, urgent: true });
                return 'ok';
              },
              destroy() {},
            };
          },
        };
      });
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Local' }).click();
      await page.getByText('Notes résumées localement.').waitFor({ timeout: 5000 });

      await page.getByRole('button', { name: 'Fiche' }).click();
      await page.getByText(/Produit\s*:\s*vélo/).waitFor({ timeout: 5000 });
      await page.getByText(/Quantité\s*:\s*3/).waitFor({ timeout: 5000 });
    } finally {
      await nav.close();
    }
  }, 30_000);

  it('repli « sinon sur le serveur » : passe par /auth/ia quand l’appareil est indisponible, en respectant les droits', async () => {
    appelsServeur = [];
    const nav = await playwright()!.chromium.launch();
    try {
      const ctx = await nav.newContext();
      const page = await ctx.newPage();
      await page.addInitScript(() => {
        (window as any).LanguageModel = { async availability() { return 'unavailable'; } };
      });
      // 1. Utilisateur non connecté → 401 refusé, aucun texte inventé
      autoriserServeur = false;
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Repli' }).click();
      await page.getByText(/Connectez-vous/i).waitFor({ timeout: 5000 });
      expect(appelsServeur).toHaveLength(0);

      // 2. Utilisateur connecté → repli serveur réussi, IA nommée "assistant" transmise
      autoriserServeur = true;
      await page.getByRole('button', { name: 'Repli' }).click();
      await page.getByText('Réponse du serveur.').waitFor({ timeout: 5000 });
      expect(appelsServeur).toHaveLength(1);
      expect(appelsServeur[0]!.ia).toBe('assistant');
    } finally {
      await nav.close();
    }
  }, 30_000);

  it('modèle GGUF : télécharge avec empreinte vérifiée et refuse un fichier falsifié', async () => {
    const nav = await playwright()!.chromium.launch();
    try {
      const ctx = await nav.newContext();
      const page = await ctx.newPage();
      await page.addInitScript(() => {
        (window as any).__humalisMoteurGguf = async ({ octets, surTexte }: { octets: Uint8Array; surTexte: (t: string) => void }) => {
          surTexte(`GGUF (${octets.byteLength} o) : résumé local.`);
          return `GGUF (${octets.byteLength} o) : résumé local.`;
        };
      });
      // 1. Fichier altéré → refus clair par empreinte
      servirMauvaisGguf = true;
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Modele' }).click();
      await page.getByText(/empreinte/i).waitFor({ timeout: 5000 });

      // 2. Fichier exact → accepté et inférence locale affichée
      servirMauvaisGguf = false;
      await page.getByRole('button', { name: 'Modele' }).click();
      await page.getByText(`GGUF (${FAUX_GGUF.length} o) : résumé local.`).waitFor({ timeout: 5000 });
    } finally {
      await nav.close();
    }
  }, 30_000);

  it('humalis tester (IA simulée) fonctionne sur une page avec « ia "locale" sur l’appareil » sans serveur', async () => {
    const sourceTest = `ia "locale" sur l'appareil

page "notes" :
    titre "Notes"
    variable resume = ""
    texte resume
    bouton "Résumer"
    quand l'utilisateur clique sur "Résumer" :
        demander a ia "locale" "Résume" dans resume

test "résume en local" de page "notes" :
    avec une ia simulee qui repond "Résumé simulé en local."
    cliquer sur "Résumer"
    verifier que texte "Résumé simulé en local." est visible
`;
    const ast = analyserSyntaxe(analyser(sourceTest));
    const cas = ast.tests.map((t) => ({ fichier: 'notes.humalis', test: t as typeof t & { page: string } }));
    const r = compiler(sourceTest);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const dossierSim = dossierDEssai('ia5-sim');
    rmSync(join(dossierSim, 'src'), { recursive: true, force: true });
    rmSync(join(dossierSim, 'dist'), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetMoteur(r.application!, { nom: 'sim', source: 'sim.humalis' })) {
      const complet = join(dossierSim, chemin);
      mkdirSync(join(complet, '..'), { recursive: true });
      writeFileSync(complet, contenu);
    }
    installerSiBesoin(dossierSim);
    execFileSync('npx', ['vite', 'build'], { cwd: dossierSim, stdio: 'pipe' });

    const srv = createServer((req, res) => {
      const dist = join(dossierSim, 'dist');
      const p = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
      const brut = join(dist, p === '/' ? 'index.html' : p);
      const f = existsSync(brut) && extname(brut) ? brut : existsSync(join(brut, 'index.html')) ? join(brut, 'index.html') : join(dist, 'index.html');
      if (existsSync(f)) {
        res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' });
        res.end(readFileSync(f));
      } else { res.writeHead(404); res.end(); }
    });
    await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', () => ok()));
    const port = (srv.address() as { port: number }).port;
    try {
      const res = await executerDansChromium(dossierSim, `http://127.0.0.1:${port}`, cas, true);
      expect(res.every((x) => x.succes), res.map((x) => x.message).join('\n')).toBe(true);
    } finally {
      await new Promise<void>((ok) => srv.close(() => ok()));
    }
  }, 60_000);
});
