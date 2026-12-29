/**
 * Essais de la Zone 6 : cibles web, bureau (Electron) et serveur Node.
 * - HiGHS WASM en Web Worker dans un vrai Chromium (Playwright) : interface cliquable pendant un calcul de 2 s ;
 * - OR-Tools sur le web : refus HUM-4092 par défaut, fonctionnement local optionnel si `or-tools-wasm` est fourni ;
 * - Serveur produit compilé (`tsc`) et lancé (mémoire, SQLite, PostgreSQL) : `worker_threads`, OR-Tools async,
 *   droits de route (`@astratra/security`), non-blocage HTTP et file bornée (`HUMALIS_OPTIM_FILS`).
 */
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { codeDuMessage } from '../src/analyse/codes.js';
import { verifierOptimPourLaCible } from '../src/cibles/optim-refus.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import { dossierCacheOptim, lireHighsWeb } from '../src/cibles/commun/optim-natif.js';
import { preparerPaquetOrTools } from '../src/cibles/commun/optim-ortools-installer.js';
import { lireOrToolsWasm, VERSION_ORTOOLS_WASM } from '../src/cibles/commun/optim-ortools-wasm.js';
import { playwright } from './aide-godot-rendu.js';
import { BASES, surBase } from './aide-bases.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';

function ecrireProjet(dossier: string, fichiers: Map<string, string>): void {
  for (const [chemin, contenu] of fichiers) {
    const cible = join(dossier, chemin);
    mkdirSync(dirname(cible), { recursive: true });
    writeFileSync(cible, octetsAEcrire(contenu));
  }
}

function dossierOrToolsWasmLocal(): string | undefined {
  if (process.env.HUMALIS_ORTOOLS_WASM && existsSync(process.env.HUMALIS_ORTOOLS_WASM)) {
    return process.env.HUMALIS_ORTOOLS_WASM;
  }
  const candidat = join(dossierCacheOptim(), 'ortools-wasm', `npm-${VERSION_ORTOOLS_WASM}`);
  if (existsSync(candidat)) return candidat;
  return undefined;
}

const LISTE_220 = `[${Array.from({ length: 220 }, (_, i) => i + 1).join(', ')}]`;

const SOURCE_PAGE_WEB_HIGHS = `page "planning" :
    titre "Plan de production"
    variable resultat = rien
    variable en_cours = faux
    variable clics = 0
    variable resume = "pret"
    variable resume_long = "attente"
    texte "Compteur : {clics}"
    texte "Resultat : {resume}"
    texte "Long : {resume_long}"
    bouton "Compter"
    bouton "Menuiserie"
    bouton "Calcul long" avec desactive si en_cours
    si en_cours :
        texte "Calcul en cours..."
    quand l'utilisateur clique sur "Compter" :
        changer clics par clics + 1
    quand l'utilisateur clique sur "Menuiserie" :
        changer resultat par optimiser :
            choisir chaises (nombre entier entre 0 et 100)
            choisir tables (nombre entier entre 0 et 100)
            maximiser 30 * chaises + 50 * tables
            contrainte chaises + 2 * tables est inferieur ou egal a 120
            contrainte 2 * chaises + tables est inferieur ou egal a 100
            en au plus 5 secondes
        changer resume par "{resultat.statut}:{resultat.objectif}:{resultat.solution.chaises}:{resultat.solution.tables}"
    quand l'utilisateur clique sur "Calcul long" :
        changer en_cours par vrai
        variable n_items = ${LISTE_220}
        variable lourd = optimiser :
            choisir x pour chaque k dans n_items (booleen)
            maximiser somme pour chaque k dans n_items de (((reste de (k * 97 + 31) par 89) + 11) * (x de k))
            contrainte somme pour chaque k dans n_items de (((reste de (k * 53 + 17) par 97) + 10) * (x de k)) est inferieur ou egal a 6100
            contrainte somme pour chaque k dans n_items de (((reste de (k * 71 + 29) par 83) + 10) * (x de k)) est inferieur ou egal a 5400
            contrainte somme pour chaque k dans n_items de (((reste de (k * 43 + 13) par 79) + 10) * (x de k)) est inferieur ou egal a 5100
            contrainte somme pour chaque k dans n_items de (((reste de (k * 61 + 19) par 73) + 10) * (x de k)) est inferieur ou egal a 4800
            en au plus 2 secondes
        changer resume_long par "{lourd.statut}"
        changer en_cours par faux
`;

const SOURCE_SERVEUR_OPTIM = `serveur "atelier" :
    roles gerant et employe
    donnee planning :
        nom : texte
        statut : texte
        gain : nombre
        chaises : nombre
        tables : nombre
        distance : nombre
        duree_edt : nombre
    route "plannings" :
        connecte peut lire planning
        connecte peut creer planning
        seul gerant peut faire "optimiser_production" sur planning :
            calcul plan = optimiser :
                choisir chaises (nombre entier entre 0 et 100)
                choisir tables (nombre entier entre 0 et 100)
                maximiser 30 * chaises + 50 * tables
                contrainte chaises + 2 * tables est inferieur ou egal a 120
                contrainte 2 * chaises + tables est inferieur ou egal a 100
                en au plus 5 secondes
            changer planning.statut par plan.statut
            changer planning.gain par plan.objectif
            changer planning.chaises par plan.solution.chaises
            changer planning.tables par plan.solution.tables
        seul gerant peut faire "planifier_tournees" sur planning :
            calcul trajets = matrice [[0, 5, 8, 6], [5, 0, 4, 7], [8, 4, 0, 3], [6, 7, 3, 0]]
            calcul res = planifier tournees :
                depot 1
                distances trajets
                vehicules 2
                en au plus 5 secondes
            changer planning.statut par res.statut
            changer planning.distance par res.distance_totale
        seul gerant peut faire "calcul_long" sur planning :
            calcul items = ${LISTE_220}
            calcul lourd = optimiser :
                choisir x pour chaque k dans items (booleen)
                maximiser somme pour chaque k dans items de (((reste de (k * 97 + 31) par 89) + 11) * (x de k))
                contrainte somme pour chaque k dans items de (((reste de (k * 53 + 17) par 97) + 10) * (x de k)) est inferieur ou egal a 6100
                contrainte somme pour chaque k dans items de (((reste de (k * 71 + 29) par 83) + 10) * (x de k)) est inferieur ou egal a 5400
                contrainte somme pour chaque k dans items de (((reste de (k * 43 + 13) par 79) + 10) * (x de k)) est inferieur ou egal a 5100
                contrainte somme pour chaque k dans items de (((reste de (k * 61 + 19) par 73) + 10) * (x de k)) est inferieur ou egal a 4800
                en au plus 2 secondes
            changer planning.statut par lourd.statut
`;

describe('Optimisation Z6 O5 — cibles web, bureau et serveur', () => {
  it('1. Refus HUM explicites par cible (statique HUM-4091, OR-Tools web HUM-4092, OR-Tools mobile HUM-4093)', () => {
    const resHighs = compiler(SOURCE_PAGE_WEB_HIGHS);
    expect(resHighs.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierOptimPourLaCible(resHighs.application!, 'web')).toEqual([]);
    expect(verifierOptimPourLaCible(resHighs.application!, 'desktop')).toEqual([]);

    const refusStatique = verifierOptimPourLaCible(resHighs.application!, 'statique');
    expect(refusStatique.length).toBeGreaterThan(0);
    expect(codeDuMessage(refusStatique[0]!.message)).toBe('HUM-4091');

    const resOrToolsWeb = compiler(`page "tournees" :
    titre "Tournées"
    variable res = rien
    bouton "Lancer"
    quand l'utilisateur clique sur "Lancer" :
        variable d = matrice [[0, 5], [5, 0]]
        changer res par planifier tournees :
            distances d
            vehicules 1
`);
    expect(resOrToolsWeb.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const refusWebSans = verifierOptimPourLaCible(resOrToolsWeb.application!, 'web', { ortoolsWasm: false });
    expect(refusWebSans).toHaveLength(1);
    expect(codeDuMessage(refusWebSans[0]!.message)).toBe('HUM-4092');
    expect(refusWebSans[0]!.message).toContain('serveur');
    expect(refusWebSans[0]!.message).toContain('HUMALIS_ORTOOLS_WASM');

    expect(verifierOptimPourLaCible(resOrToolsWeb.application!, 'web', { ortoolsWasm: true })).toEqual([]);
    expect(verifierOptimPourLaCible(resOrToolsWeb.application!, 'desktop', { ortoolsWasm: true })).toEqual([]);

    for (const mobile of ['apple', 'android']) {
      const refusMobile = verifierOptimPourLaCible(resOrToolsWeb.application!, mobile);
      expect(refusMobile).toHaveLength(1);
      expect(codeDuMessage(refusMobile[0]!.message)).toBe('HUM-4093');
      expect(refusMobile[0]!.message).toContain('serveur');
    }

    // Projet mixte (page HiGHS + serveur OR-Tools) : la cible web ne vérifie que la partie client.
    const mixte = compiler(SOURCE_PAGE_WEB_HIGHS + '\n' + SOURCE_SERVEUR_OPTIM);
    expect(mixte.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierOptimPourLaCible(mixte.application!, 'web', { ortoolsWasm: false })).toEqual([]);
    expect(verifierOptimPourLaCible(mixte.application!, 'serveur')).toEqual([]);
  });

  it('2. Génère les projets web et bureau avec HiGHS local en Web Worker (zéro CDN) et CSP wasm-unsafe-eval', () => {
    const res = compiler(SOURCE_PAGE_WEB_HIGHS);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const highsWeb = lireHighsWeb({ horsLigne: true });

    const web = genererProjetMoteur(res.application!, { nom: 'planning-web', source: 'planning.humalis', highsWeb });
    expect(web.has('src/humalis/optim.js')).toBe(true);
    expect(web.has('public/humalis/optim/travailleur.js')).toBe(true);
    expect(web.has('public/humalis/optim/highs/highs.mjs')).toBe(true);
    expect(web.has('public/humalis/optim/highs/highs.wasm')).toBe(true);
    expect(web.has('LICENCES-TIERCES.md')).toBe(true);
    expect(web.get('public/_headers')).toContain("'wasm-unsafe-eval'");
    expect(web.get('public/_headers')).toContain("worker-src 'self' blob:");
    expect(web.get('src/humalis/optim.js')).not.toMatch(/https?:\/\//);
    expect(web.get('public/humalis/optim/travailleur.js')).not.toMatch(/https?:\/\//);
    expect(web.get('src/couches/planning.js')).toContain('await optimiserHumalis(');

    const bureau = genererProjetDesktop(res.application!, { nom: 'planning-bureau', source: 'planning.humalis', highsWeb });
    expect(bureau.has('src/humalis/optim.js')).toBe(true);
    expect(bureau.has('public/humalis/optim/travailleur.js')).toBe(true);
    expect(bureau.has('public/humalis/optim/highs/highs.wasm')).toBe(true);

    // Une page sans optimisation n'embarque rien.
    const simple = compiler('page "accueil" :\n    titre "Bonjour"\n');
    const webSimple = genererProjetMoteur(simple.application!, { nom: 'simple', source: 'simple.humalis' });
    expect(webSimple.has('src/humalis/optim.js')).toBe(false);
    expect(webSimple.has('public/humalis/optim/travailleur.js')).toBe(false);
  });

  it.skipIf(!playwright())('3. Playwright Chromium : HiGHS tourne en Web Worker, résultats exacts et interface cliquable pendant 2 s de calcul', async () => {
    const pw = playwright()!;
    const res = compiler(SOURCE_PAGE_WEB_HIGHS);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const highsWeb = lireHighsWeb({ horsLigne: true });
    const fichiers = genererProjetMoteur(res.application!, { nom: 'planning-chromium', source: 'planning.humalis', highsWeb });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-optim-o5-chromium-'));
    ecrireProjet(dossier, fichiers);

    const serveur = createServer((req, resHttp) => {
      const url = (req.url ?? '/').split('?')[0]!;
      let chemin: string;
      if (url === '/' || url === '/index.html') chemin = join(dossier, 'index.html');
      else if (url.startsWith('/humalis/')) chemin = join(dossier, 'public', url.slice(1));
      else chemin = join(dossier, url.slice(1));
      try {
        const octets = readFileSync(chemin);
        const type = chemin.endsWith('.wasm')
          ? 'application/wasm'
          : chemin.endsWith('.js') || chemin.endsWith('.mjs')
            ? 'text/javascript; charset=utf-8'
            : chemin.endsWith('.css')
              ? 'text/css; charset=utf-8'
              : chemin.endsWith('.html')
                ? 'text/html; charset=utf-8'
                : 'application/octet-stream';
        resHttp.writeHead(200, { 'content-type': type });
        resHttp.end(octets);
      } catch {
        resHttp.writeHead(404);
        resHttp.end('introuvable');
      }
    });

    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', () => ok()));
    const { port } = serveur.address() as { port: number };
    const navigateur = await pw.chromium.launch({ headless: true });
    try {
      const page = await navigateur.newPage();
      const erreurs: string[] = [];
      const journaux: string[] = [];
      page.on('pageerror', (e: Error) => erreurs.push(e.message));
      page.on('console', (m: { type: () => string; text: () => string }) => {
        if (m.type() === 'error') journaux.push(m.text());
      });

      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });

      // 1) Vérification d'un MILP exact (menuiserie).
      await page.getByRole('button', { name: 'Menuiserie' }).click();
      await page.waitForFunction(() => document.body.innerText.includes('optimal:3130:26:47') || document.body.innerText.includes('optimal:3 130:26:47'), { timeout: 30_000 });
      const texteMenuiserie = await page.locator('body').innerText();
      expect(texteMenuiserie.replace(/[\u00a0\u202f ]/g, '')).toContain('Resultat:optimal:3130:26:47');

      // 2) Calcul long (~2 s) dans le Web Worker : pendant le calcul, l'interface reste cliquable.
      const btnLong = page.getByRole('button', { name: 'Calcul long' });
      const btnCompter = page.getByRole('button', { name: 'Compter' });
      await btnLong.click();
      await page.waitForFunction(() => document.body.innerText.includes('Calcul en cours...'), { timeout: 5_000 });

      // On clique 5 fois sur « Compter » pendant que HiGHS calcule dans le Web Worker.
      let clicsPendantCalcul = 0;
      for (let i = 1; i <= 5; i++) {
        await btnCompter.click();
        await page.waitForFunction((attendu: number) => document.body.innerText.replace(/[\u00a0\u202f]/g, ' ').includes(`Compteur : ${attendu}`), i, { timeout: 5_000 });
        const encoreEnCours = await page.evaluate(() => document.body.innerText.includes('Calcul en cours...'));
        if (encoreEnCours) clicsPendantCalcul++;
        await page.waitForTimeout(150);
      }
      // Au moins un clic (et en pratique tous) a été servi et affiché pendant que le calcul tournait dans le Web Worker.
      expect(clicsPendantCalcul).toBeGreaterThanOrEqual(1);

      // Le calcul se termine proprement et réactive le bouton.
      try {
        await page.waitForFunction(() => !document.body.innerText.includes('Calcul en cours...'), { timeout: 20_000 });
      } catch (e) {
        const body = await page.locator('body').innerText();
        throw new Error(`Timeout fin calcul long. erreurs=${JSON.stringify(erreurs)} console=${JSON.stringify(journaux)} body=${JSON.stringify(body)}`, { cause: e });
      }
      const texteFinal = (await page.locator('body').innerText()).replace(/[\u00a0\u202f]/g, ' ');
      expect(texteFinal).toContain('Compteur : 5');
      expect(texteFinal).toMatch(/Long : (optimal|realisable|temps depasse|impossible)/);
      expect(erreurs).toEqual([]);
    } finally {
      await navigateur.close();
      await new Promise<void>((ok) => serveur.close(() => ok()));
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it.skipIf(!playwright() || !dossierOrToolsWasmLocal())('4. Playwright Chromium : option locale or-tools-wasm (CP-SAT, emploi du temps et tournées en Web Worker)', async () => {
    const pw = playwright()!;
    const dossierWasm = dossierOrToolsWasmLocal()!;
    const sourceOrWeb = `type tache_atelier :
    nom : texte
    duree : nombre entier
    poste : texte

page "planif" :
    titre "OR-Tools local"
    variable resultat = "attente"
    texte resultat
    bouton "Calculer"
    quand l'utilisateur clique sur "Calculer" :
        variable cp = optimiser :
            choisir c1 (nombre entier entre 1 et 3)
            choisir c2 (nombre entier entre 1 et 3)
            choisir c3 (nombre entier entre 1 et 3)
            contrainte tous differents parmi [c1, c2, c3]
            contrainte c1 est egal a 1
            contrainte c2 est egal a 2
            en au plus 5 secondes
        variable ops = [tache_atelier avec nom "Decoupe" et duree 30 et poste "scie", tache_atelier avec nom "Assemblage" et duree 45 et poste "etabli", tache_atelier avec nom "Vernis" et duree 25 et poste "etabli"]
        variable horaire = planifier emploi du temps :
            taches ops avec duree duree et ressource poste
            horizon 200
            ordre "Decoupe" avant "Assemblage"
            ordre "Assemblage" avant "Vernis"
            minimiser duree totale
            en au plus 5 secondes
        variable trajets = matrice [[0, 5, 8], [5, 0, 4], [8, 4, 0]]
        variable tourn = planifier tournees :
            depot 1
            distances trajets
            vehicules 1
            en au plus 5 secondes
        changer resultat par "CP={cp.statut}:{cp.solution.c3}|EDT={horaire.statut}:{horaire.duree_totale}|VRP={tourn.statut}:{tourn.distance_totale}"
`;
    const res = compiler(sourceOrWeb);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const luWasm = lireOrToolsWasm(dossierWasm, { cpsat: true, routing: true });
    expect(luWasm.fichiers).toBeDefined();

    const fichiers = genererProjetMoteur(res.application!, {
      nom: 'ortools-wasm-web',
      source: 'ortools.humalis',
      ortoolsWasm: luWasm.fichiers!,
    });
    expect(fichiers.has('public/humalis/optim/ortools/browser/cp-sat.js')).toBe(true);
    expect(fichiers.has('public/humalis/optim/ortools/browser/routing.js')).toBe(true);
    expect(fichiers.get('LICENCES-TIERCES.md')).toContain('or-tools-wasm');

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-ortools-wasm-chromium-'));
    ecrireProjet(dossier, fichiers);

    const serveur = createServer((req, resHttp) => {
      const url = (req.url ?? '/').split('?')[0]!;
      let chemin: string;
      if (url === '/' || url === '/index.html') chemin = join(dossier, 'index.html');
      else if (url.startsWith('/humalis/')) chemin = join(dossier, 'public', url.slice(1));
      else chemin = join(dossier, url.slice(1));
      try {
        const octets = readFileSync(chemin);
        const type = chemin.endsWith('.wasm')
          ? 'application/wasm'
          : chemin.endsWith('.js') || chemin.endsWith('.mjs')
            ? 'text/javascript; charset=utf-8'
            : chemin.endsWith('.css')
              ? 'text/css; charset=utf-8'
              : chemin.endsWith('.html')
                ? 'text/html; charset=utf-8'
                : 'application/octet-stream';
        resHttp.writeHead(200, { 'content-type': type });
        resHttp.end(octets);
      } catch {
        resHttp.writeHead(404);
        resHttp.end('introuvable');
      }
    });

    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', () => ok()));
    const { port } = serveur.address() as { port: number };
    const navigateur = await pw.chromium.launch({ headless: true });
    try {
      const page = await navigateur.newPage();
      const erreurs: string[] = [];
      const journaux: string[] = [];
      page.on('pageerror', (e: Error) => erreurs.push(e.message));
      page.on('console', (m: { type: () => string; text: () => string }) => {
        if (m.type() === 'error') journaux.push(m.text());
      });
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Calculer' }).click();
      try {
        await page.waitForFunction(() => document.body.innerText.includes('CP='), { timeout: 60_000 });
      } catch (e) {
        const body = await page.locator('body').innerText();
        throw new Error(`Timeout or-tools-wasm. erreurs=${JSON.stringify(erreurs)} console=${JSON.stringify(journaux)} body=${JSON.stringify(body)}`, { cause: e });
      }
      const texte = await page.locator('body').innerText();
      expect(texte).toContain('CP=optimal:3|EDT=optimal:100|VRP=trouve:17');
      expect(erreurs).toEqual([]);
    } finally {
      await navigateur.close();
      await new Promise<void>((ok) => serveur.close(() => ok()));
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);
});

const SCENARIO_SERVEUR = `
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';

const secret = 'Essai-Optim-O5-2026!';
const usersStore = createMemoryUsersStore();
const passwordHash = await hashPassword(secret);
await usersStore.create({ email: 'gerant@atelier.test', role: 'gerant', passwordHash });
await usersStore.create({ email: 'employe@atelier.test', role: 'employe', passwordHash });
const stockages = { planning: creerStockageMemoire() };
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages });
const ecoute = app.listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const json = { 'content-type': 'application/json' };
const qui = async (email) => ({ ...json, authorization: 'Bearer ' + (await (await fetch(base + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email, password: secret }) })).json()).data.token });
const appel = async (methode, chemin, entetes, corps) => {
  const t0 = performance.now();
  const reponse = await fetch(base + chemin, { method: methode, headers: entetes, body: corps === undefined ? undefined : JSON.stringify(corps) });
  return { statut: reponse.status, ms: Math.round(performance.now() - t0), corps: await reponse.json().catch(() => null) };
};

const [gerant, employe] = await Promise.all([qui('gerant@atelier.test'), qui('employe@atelier.test')]);
const cree = await appel('POST', '/api/plannings', gerant, { nom: 'Demain', statut: 'nouveau', gain: 0, chaises: 0, tables: 0, distance: 0, dureeEdt: 0 });
if (cree.statut !== 201) throw new Error('POST /api/plannings a échoué : ' + JSON.stringify(cree));
const id = cree.corps.id;

const r = {};
// 1. Droits de la route : anonyme -> 401, employe -> 403, gerant -> 200.
r.anonyme = await appel('PATCH', '/api/plannings/faire/optimiser-production/' + id, json, {});
r.employe = await appel('PATCH', '/api/plannings/faire/optimiser-production/' + id, employe, {});
r.gerantHighs = await appel('PATCH', '/api/plannings/faire/optimiser-production/' + id, gerant, {});

// 2. OR-Tools Routing sur le serveur produit.
r.gerantTournees = await appel('PATCH', '/api/plannings/faire/planifier-tournees/' + id, gerant, {});

// 3. Non-blocage HTTP pendant un calcul long (~2 s) dans worker_threads.
const promLong = appel('PATCH', '/api/plannings/faire/calcul-long/' + id, gerant, {});
await new Promise((ok) => setTimeout(ok, 150));
const pings = [];
for (let k = 0; k < 3; k++) {
  pings.push(await appel('GET', '/api/plannings', gerant));
  await new Promise((ok) => setTimeout(ok, 120));
}
r.long = await promLong;
r.pings = pings.map((p) => ({ statut: p.statut, ms: p.ms }));

// 4. File bornée : HUMALIS_OPTIM_FILS=1, HUMALIS_OPTIM_FILE_MAX=1 -> 4 appels simultanés sur 4 fiches : 2 acceptés (200), 2 rejetés (503).
const idsRafale = [];
for (let k = 0; k < 4; k++) {
  const f = await appel('POST', '/api/plannings', gerant, { nom: 'Rafale-' + k, statut: 'nouveau', gain: 0, chaises: 0, tables: 0, distance: 0, dureeEdt: 0 });
  idsRafale.push(f.corps.id);
}
process.env.HUMALIS_OPTIM_FILS = '1';
process.env.HUMALIS_OPTIM_FILE_MAX = '1';
const rafale = await Promise.all(idsRafale.map((fid) => appel('PATCH', '/api/plannings/faire/calcul-long/' + fid, gerant, {})));
r.rafaleStatuts = rafale.map((x) => x.statut);
r.apresRafale = await appel('GET', '/api/plannings', gerant);

ecoute.close();
ecoute.closeAllConnections();
console.log(JSON.stringify(r));
`;

describe.each(BASES)('Optimisation Z6 O5 — vrai serveur produit (%s)', (_nom, base) => {
  // Le moteur de cette machine, préparé ici : l'essai ne compte pas sur ce qu'un autre a laissé dans le cache.
  let paquet = '';
  beforeAll(() => { paquet = preparerPaquetOrTools(); }, 600_000);

  it('exécute HiGHS (worker_threads) et OR-Tools async, respecte les droits de route, ne bloque pas HTTP et borne la file', () => {
    const { application, diagnostics } = compiler(SOURCE_SERVEUR_OPTIM);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = dossierDEssai('humalis-optim-o5-serveur');
    rmSync(join(dossier, 'src'), { recursive: true, force: true });
    rmSync(join(dossier, 'dist'), { recursive: true, force: true });

    const highsWeb = lireHighsWeb({ horsLigne: true });
    const fichiers = genererProjetServeur(application!.serveurs[0]!, {
      nom: 'atelier',
      source: 'atelier.humalis',
      highsWeb,
    });
    expect(fichiers.has('src/humalis/optim.mjs')).toBe(true);
    expect(fichiers.has('optim/highs/highs.wasm')).toBe(true);
    expect(fichiers.get('.env.exemple')).toContain('HUMALIS_OPTIM_FILS=');
    ecrireProjet(dossier, fichiers);
    cpSync(paquet, join(dossier, 'optim', 'ortools', `${process.platform}-${process.arch}`), { recursive: true });

    writeFileSync(join(dossier, 'scenario.mjs'), surBase(SCENARIO_SERVEUR, base));
    installerSiBesoin(dossier);
    execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
    const sortie = execFileSync('node', ['scenario.mjs'], {
      cwd: dossier,
      encoding: 'utf8',
      timeout: 180_000,
      env: { ...process.env },
    });
    const r = JSON.parse(sortie.trim().split('\n').at(-1)!);

    expect(r.anonyme.statut).toBe(401);
    expect(r.employe.statut).toBe(403);
    expect(r.gerantHighs.statut).toBe(200);
    expect(r.gerantHighs.corps.statut).toBe('optimal');
    expect(r.gerantHighs.corps.gain).toBe(3130);
    expect(r.gerantHighs.corps.chaises).toBe(26);
    expect(r.gerantHighs.corps.tables).toBe(47);

    expect(r.gerantTournees.statut).toBe(200);
    expect(r.gerantTournees.corps.statut).toBe('trouve');
    expect(r.gerantTournees.corps.distance).toBe(18);

    expect(r.long.statut).toBe(200);
    expect(r.pings.every((p: { statut: number; ms: number }) => p.statut === 200 && p.ms < 500)).toBe(true);

    // File bornée (1 actif + 1 en file => 2 acceptés en 200, 2 rejetés proprement en 503 sans crasher le serveur).
    expect(r.rafaleStatuts.filter((s: number) => s === 200)).toHaveLength(2);
    expect(r.rafaleStatuts.filter((s: number) => s === 503)).toHaveLength(2);
    expect(r.apresRafale.statut).toBe(200);
  }, 240_000);
});
