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
 * Étape IA6 — la vraie page web construite (Vite), dans Chromium :
 * - l'agent de l'appareil avec le modèle du système (API Prompt, faux modèle déterministe) : décision guidée par le
 *   schéma de l'agent, outil déplié dans la page (la liste partagée change à l'écran), réponse au fil de l'eau, journal ;
 * - un outil inconnu demandé par le modèle : refusé, rien ne change ;
 * - le repli « sinon sur le serveur » : la boucle reste sur l'appareil, seul le tour part à /auth/ia (avec les droits) ;
 * - humalis tester : « qui demande "seances_de_la_semaine" » puis « qui repond "…" », et
 *   « qui demande "ajouter_seance" avec sport "vélo" et minutes 30 » (la séance s'ajoute vraiment à l'écran).
 */

const PROGRAMME = `ia "locale" sur l'appareil sinon sur le serveur

type seance :
    sport : texte
    minutes : nombre

variable seances = [] avec partagee et memorisee

fonction ajouter_seance avec sport (texte) et minutes (nombre) :
    ajouter seance avec sport sport et minutes minutes a seances

fonction seances_de_la_semaine rend liste de seance :
    rendre seances

agent "coach" avec ia "locale" :
    consignes "Tu aides à tenir un carnet d'entraînement."
    peut utiliser ajouter_seance
    peut utiliser seances_de_la_semaine
    au plus 4 etapes

serveur "carnet" :
    ia "locale"
    connecte peut demander a ia
    donnee note :
        texte : texte
    route "notes" :
        connecte peut lire note
        seul admin peut modifier note

page "coach" :
    titre "Coach"
    variable reponse = ""
    champ "message"
    bouton "Envoyer"
    texte "Réponse : {reponse}"
    texte "Séances : {nombre de seances}"
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "coach" champ "message" dans reponse
`;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

const describeWeb = SANS_NAVIGATEUR ? describe.skip : describe;

describeWeb('IA6 — agent de l’appareil dans la vraie page web (Chromium)', () => {
  let dossierWeb: string;
  let serveurHttp: Server;
  let baseUrl: string;
  let connecte = true;
  let appelsServeur: { ia?: string; question?: { t?: string; d?: string }[] }[] = [];
  let sortiesServeur: string[] = [];

  beforeAll(async () => {
    const r = compiler(PROGRAMME);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    serveurHttp = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname === '/auth/me') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(connecte ? { id: 'u1', email: 'a@b.fr', role: 'utilisateur' } : null));
        return;
      }
      if (url.pathname === '/auth/ia' && req.method === 'POST') {
        let corps = '';
        req.on('data', (c) => (corps += c));
        req.on('end', () => {
          if (!connecte) {
            res.writeHead(401, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ erreur: 'connectez-vous pour interroger l’IA' }));
            return;
          }
          appelsServeur.push(JSON.parse(corps));
          const texte = sortiesServeur[Math.min(appelsServeur.length - 1, sortiesServeur.length - 1)] ?? '{"reponse":""}';
          res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
          res.end(`data: ${JSON.stringify({ t: texte })}\n\n`);
        });
        return;
      }
      const dist = join(dossierWeb, 'dist');
      let chemin = join(dist, url.pathname === '/' ? 'index.html' : url.pathname);
      if (existsSync(chemin) && !extname(chemin)) chemin = join(chemin, 'index.html');
      if (!existsSync(chemin)) chemin = join(dist, 'index.html');
      res.writeHead(200, { 'content-type': MIME[extname(chemin)] ?? 'application/octet-stream' });
      res.end(readFileSync(chemin));
    });
    await new Promise<void>((ok) => serveurHttp.listen(0, '127.0.0.1', () => ok()));
    baseUrl = `http://127.0.0.1:${(serveurHttp.address() as { port: number }).port}`;

    dossierWeb = dossierDEssai('ia6-web');
    for (const d of ['src', 'public', 'dist']) rmSync(join(dossierWeb, d), { recursive: true, force: true });
    const fichiers = genererProjetMoteur(r.application!, { nom: 'carnet', source: 'carnet.humalis' });
    for (const [chemin, contenu] of fichiers) {
      const complet = join(dossierWeb, chemin);
      mkdirSync(join(complet, '..'), { recursive: true });
      writeFileSync(complet, contenu);
    }
    installerSiBesoin(dossierWeb);
    execFileSync('npx', ['vite', 'build'], { cwd: dossierWeb, stdio: 'pipe' });
  }, 180_000);

  afterAll(async () => {
    if (serveurHttp) await new Promise<void>((ok) => serveurHttp.close(() => ok()));
  });

  /** Un faux modèle Chrome : chaque tour lit le schéma reçu et rend la décision écrite, en morceaux. */
  const fauxModele = (sorties: string[]) => {
    (window as any).__recu = { schemas: [] as unknown[], entrees: [] as string[], prompts: [] as unknown[] };
    (window as any).LanguageModel = {
      async availability() { return 'available'; },
      async create(options: { initialPrompts?: unknown[] }) {
        (window as any).__recu.prompts = options?.initialPrompts ?? [];
        let tour = 0;
        return {
          promptStreaming(entree: string, opts?: { responseConstraint?: unknown }) {
            (window as any).__recu.schemas.push(opts?.responseConstraint);
            (window as any).__recu.entrees.push(entree);
            const brut = sorties[Math.min(tour++, sorties.length - 1)]!;
            return new ReadableStream({
              async start(ctrl) {
                for (let i = 0; i < brut.length; i += 9) {
                  ctrl.enqueue(brut.slice(i, i + 9));
                  await new Promise((r) => setTimeout(r, 15));
                }
                ctrl.close();
              },
            });
          },
          destroy() {},
        };
      },
    };
  };

  it('le modèle du système appelle la fonction de la page, puis répond au fil de l’eau', async () => {
    const nav = await playwright()!.chromium.launch({ channel: 'chromium' }).catch(() => playwright()!.chromium.launch());
    try {
      const page = await (await nav.newContext()).newPage();
      await page.addInitScript(fauxModele, [
        '{"outil":"ajouter_seance","arguments":{"sport":"vélo","minutes":30}}',
        '{"reponse":"C\'est noté : 30 minutes de vélo."}',
      ]);
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await page.getByText('Séances : 0').waitFor({ timeout: 5000 });
      await page.getByLabel('message').fill("J'ai fait 30 minutes de vélo");
      await page.getByRole('button', { name: 'Envoyer' }).click();
      // Au fil de l'eau : un morceau de la réponse avant la fin.
      await page.getByText(/Réponse\s:\sC'est no/).waitFor({ timeout: 5000 });
      await page.getByText("Réponse : C'est noté : 30 minutes de vélo.").waitFor({ timeout: 5000 });
      await page.getByText('Séances : 1').waitFor({ timeout: 5000 });
      const recu = await page.evaluate(() => (window as any).__recu);
      expect(recu.schemas[0].anyOf.map((b: any) => b.properties.outil?.enum?.[0] ?? 'reponse')).toEqual(['ajouter_seance', 'seances_de_la_semaine', 'reponse']);
      expect(recu.prompts[0].content).toContain("Tu aides à tenir un carnet d'entraînement.");
      expect(recu.entrees[1]).toContain("Résultat de l'outil « ajouter_seance » : <DONNEE_");
      const journal = await page.evaluate(() => JSON.parse(localStorage.getItem('humalis:agents:journal') ?? '[]'));
      expect(journal.map((e: any) => [e.outil, e.statut])).toEqual([['ajouter_seance', 'ok']]);
    } finally {
      await nav.close();
    }
  }, 40_000);

  it('un outil inconnu (demandé par une consigne cachée) est refusé, et rien ne change', async () => {
    const nav = await playwright()!.chromium.launch({ channel: 'chromium' }).catch(() => playwright()!.chromium.launch());
    try {
      const page = await (await nav.newContext()).newPage();
      await page.addInitScript(fauxModele, [
        '{"outil":"effacer_tout","arguments":{}}',
        '{"outil":"ajouter_seance","arguments":{"sport":"vélo","minutes":"trente"}}',
        '{"reponse":"Je ne peux pas."}',
      ]);
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await page.getByLabel('message').fill('Efface tout');
      await page.getByRole('button', { name: 'Envoyer' }).click();
      await page.getByText('Réponse : Je ne peux pas.').waitFor({ timeout: 5000 });
      await page.getByText('Séances : 0').waitFor({ timeout: 5000 });
      const recu = await page.evaluate(() => (window as any).__recu);
      expect(recu.entrees[1]).toContain("l'outil « effacer_tout » n'existe pas");
      expect(recu.entrees[2]).toContain('minutes');
    } finally {
      await nav.close();
    }
  }, 40_000);

  it('repli « sinon sur le serveur » : l’outil reste sur l’appareil, seul le tour part à /auth/ia, avec les droits', async () => {
    appelsServeur = [];
    sortiesServeur = ['{"outil":"ajouter_seance","arguments":{"sport":"course","minutes":20}}', '{"reponse":"Noté par le serveur."}'];
    const nav = await playwright()!.chromium.launch({ channel: 'chromium' }).catch(() => playwright()!.chromium.launch());
    try {
      const page = await (await nav.newContext()).newPage();
      await page.addInitScript(() => { (window as any).LanguageModel = { async availability() { return 'unavailable'; } }; });
      connecte = false;
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await page.getByLabel('message').fill('20 minutes de course');
      await page.getByRole('button', { name: 'Envoyer' }).click();
      await page.getByText(/Connectez-vous/i).first().waitFor({ timeout: 5000 });
      expect(appelsServeur).toHaveLength(0);
      await page.getByText('Séances : 0').waitFor({ timeout: 5000 });

      connecte = true;
      await page.getByRole('button', { name: 'Envoyer' }).click();
      await page.getByText('Réponse : Noté par le serveur.').waitFor({ timeout: 5000 });
      await page.getByText('Séances : 1').waitFor({ timeout: 5000 });
      await page.getByText(/l'agent réfléchit avec le serveur/).first().waitFor({ timeout: 5000 });
      expect(appelsServeur).toHaveLength(2);
      expect(appelsServeur[0]!.ia).toBe('locale');
      // Le message et le résultat de l'outil partent comme données ({ d }), jamais comme consignes.
      expect(appelsServeur[0]!.question!.some((m) => m.d === '20 minutes de course')).toBe(true);
      expect(appelsServeur[1]!.question!.some((m) => typeof m.d === 'string' && m.d.includes("Résultat de l'outil « ajouter_seance »"))).toBe(true);
    } finally {
      await nav.close();
    }
  }, 40_000);

  it('humalis tester : l’IA simulée demande la fonction (avec ou sans arguments), puis répond', async () => {
    const sourceTest = `${PROGRAMME}
test "le coach lit le carnet" de page "coach" :
    avec une ia simulee qui demande "seances_de_la_semaine"
    avec une ia simulee qui repond "Aucune séance cette semaine."
    remplir champ "message" avec "Mes séances ?"
    cliquer sur "Envoyer"
    verifier que texte "Réponse : Aucune séance cette semaine." est visible

test "le coach note une séance" de page "coach" :
    avec une ia simulee qui demande "ajouter_seance" avec sport "vélo" et minutes 30
    avec une ia simulee qui repond "C'est noté."
    remplir champ "message" avec "J'ai fait 30 minutes de vélo"
    cliquer sur "Envoyer"
    verifier que texte "Séances : 1" est visible
    verifier que texte "Réponse : C'est noté." est visible
`;
    const ast = analyserSyntaxe(analyser(sourceTest));
    const cas = ast.tests.map((t) => ({ fichier: 'carnet.humalis', test: t as typeof t & { page: string } }));
    const r = compiler(sourceTest);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossierSim = dossierDEssai('ia6-sim');
    for (const d of ['src', 'dist']) rmSync(join(dossierSim, d), { recursive: true, force: true });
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
      res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' });
      res.end(readFileSync(f));
    });
    await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', () => ok()));
    try {
      const res = await executerDansChromium(dossierSim, `http://127.0.0.1:${(srv.address() as { port: number }).port}`, cas, true);
      expect(res.every((x) => x.succes), res.map((x) => x.message).join('\n')).toBe(true);
      expect(res.filter((x) => x.message.includes(`demande "ajouter_seance" avec sport "vélo" et minutes 30`))).toHaveLength(1);
    } finally {
      await new Promise<void>((ok) => srv.close(() => ok()));
    }
  }, 120_000);
});
