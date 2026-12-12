/**
 * Essais de la Zone 6, étape O8 : l'exemple complet « La Boulangerie-Livraison » (`exemples/optimisation/`)
 * vérifié sur Node, C natif, Web, Serveur (compilé et exécuté), Apple, Android et Windows.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { verifierOptimPourLaCible } from '../src/cibles/optim-refus.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import { lireHighsWeb, preparerHighsNpm, preparerLibHighsNative } from '../src/cibles/commun/optim-natif.js';
import { preparerEnveloppeOrTools } from '../src/cibles/commun/optim-ortools-natif.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';

const DOSSIER_EXEMPLE = join(process.cwd(), 'exemples', 'optimisation');

function executerNode(fichier: string, copierCsv = false): string {
  const source = readFileSync(join(DOSSIER_EXEMPLE, fichier), 'utf8');
  const res = compiler(source);
  expect(res.diagnostics.filter((d) => d.gravite === 'erreur'), `erreurs compilation ${fichier}`).toEqual([]);
  const dir = mkdtempSync(join(tmpdir(), 'humalis-o8-node-'));
  try {
    const highs = preparerHighsNpm({ horsLigne: true });
    const fichiers = genererProgramme(res.application!, { nom: 'boulangerie', source: fichier });
    for (const [chemin, contenu] of fichiers) {
      const dest = join(dir, chemin);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, contenu);
    }
    if (copierCsv) copyFileSync(join(DOSSIER_EXEMPLE, 'catalogue.csv'), join(dir, 'catalogue.csv'));
    const out = spawnSync('node', [join(dir, 'programme.mjs')], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, HUMALIS_HIGHS_JS: highs.mjs },
      timeout: 30_000,
    });
    if (out.status !== 0) throw new Error(`${fichier} (Node) a échoué :\n${out.stderr}\n${out.stdout}`);
    return out.stdout;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function executerC(fichier: string, copierCsv = false): string | null {
  const source = readFileSync(join(DOSSIER_EXEMPLE, fichier), 'utf8');
  const res = compiler(source);
  expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const fichiers = genererProgrammeC(res.application!, { nom: 'boulangerie', source: fichier });
  const aHighs = fichiers.has('humalis-optim.c');
  const aOr = fichiers.has('humalis-ortools.cpp');
  const aTableaux = fichiers.has('humalis-tableaux.c');
  const duckdbDir = process.env.HUMALIS_DUCKDB_C || process.env.DUCKDB_C;
  if (aTableaux && (!duckdbDir || !existsSync(join(duckdbDir, 'duckdb.h')))) {
    expect(fichiers.has('programme.c')).toBe(true);
    expect(fichiers.has('humalis-optim.c')).toBe(true);
    expect(fichiers.has('humalis-tableaux.c')).toBe(true);
    return null;
  }
  const highs = aHighs ? preparerLibHighsNative({ horsLigne: true }) : undefined;
  const ortools = aOr ? preparerEnveloppeOrTools({ horsLigne: true }) : undefined;
  const dir = mkdtempSync(join(tmpdir(), 'humalis-o8-c-'));
  try {
    for (const [chemin, contenu] of fichiers) {
      const dest = join(dir, chemin);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, contenu);
    }
    if (copierCsv) copyFileSync(join(DOSSIER_EXEMPLE, 'catalogue.csv'), join(dir, 'catalogue.csv'));
    const bin = join(dir, 'boulangerie');
    const cSources = [...fichiers.keys()].filter((f) => f.endsWith('.c')).map((f) => join(dir, f));
    const cppLib = process.platform === 'darwin' ? '-lc++' : '-lstdc++';
    const args = [
      '-O2',
      `-I${dir}`,
      ...(highs ? [`-I${highs.dossierInclude}`] : []),
      ...(aTableaux && duckdbDir ? [`-I${duckdbDir}`, `-L${duckdbDir}`, '-lduckdb', `-Wl,-rpath,${duckdbDir}`] : []),
      ...cSources,
      ...(ortools ? [ortools.objetWrapper] : []),
      ...(highs ? [highs.bibliotheque] : []),
      ...(ortools ? ortools.drapeauxLien : [cppLib]),
      '-lm',
      '-o', bin,
    ];
    execFileSync('cc', args, { cwd: dir, stdio: 'pipe', timeout: 60_000 });
    const out = spawnSync(bin, [], { cwd: dir, encoding: 'utf8', timeout: 30_000 });
    if (out.status !== 0) throw new Error(`${fichier} (C) a échoué :\n${out.stderr}\n${out.stdout}`);
    return out.stdout;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('Optimisation Z6 O8 — Exemple complet « La Boulangerie-Livraison »', () => {
  it('1. boulangerie-production.humalis (+ catalogue.csv) : tourne sur Node (et C natif si libduckdb est présent)', () => {
    const sortieNode = executerNode('boulangerie-production.humalis', true);
    const sortieC = executerC('boulangerie-production.humalis', true);

    for (const s of [sortieNode, ...(sortieC !== null ? [sortieC] : [])]) {
      expect(s).toContain('Marge maximale :');
      expect(s).toContain('Pain :');
      expect(s).toContain('Brioche :');
      expect(s).toContain('Tarte :');
    }
    if (sortieC !== null) expect(sortieC.trim()).toBe(sortieNode.trim());
  }, 120_000);

  it('2. boulangerie-tournees.humalis (12 clients, 3 camionnettes) : tourne sur Node et C natif', () => {
    preparerEnveloppeOrTools({ horsLigne: true });
    const sortieNode = executerNode('boulangerie-tournees.humalis');
    const sortieC = executerC('boulangerie-tournees.humalis');
    expect(sortieC).not.toBeNull();

    for (const s of [sortieNode, sortieC!]) {
      expect(s).toContain('Distance totale :');
      expect(s).toContain('Camionnette');
      for (const client of ['Café Nord', 'École Centre', 'Épicerie Gare', 'Hôtel Place', 'Cantine Est', 'Bistrot Port', 'Salon Sud', 'Halles Ouest', 'Crèche Parc', 'Kiosque Pont', 'Maison Vieux-Bourg', 'Auberge Colline']) {
        expect(s).toContain(client);
      }
    }
    expect(sortieC!.trim()).toBe(sortieNode.trim());
  }, 120_000);

  it('3. boulangerie-atelier.humalis (pétrissage -> cuisson -> emballage + pause table) : tourne sur Node et C natif', () => {
    preparerEnveloppeOrTools({ horsLigne: true });
    const sortieNode = executerNode('boulangerie-atelier.humalis');
    const sortieC = executerC('boulangerie-atelier.humalis');
    expect(sortieC).not.toBeNull();

    for (const s of [sortieNode, sortieC!]) {
      expect(s).toContain('Fin de production :');
      expect(s).toContain('Pétrissage pains (petrin)');
      expect(s).toContain('Cuisson pains (four)');
      expect(s).toContain('Emballage pains (table)');
      expect(s).toContain('Cuisson tartes (four)');
    }
    expect(sortieC!.trim()).toBe(sortieNode.trim());
  }, 120_000);

  it('4. boulangerie.humalis : compile sur web, serveur, Apple, Android, Windows et exécute le vrai serveur de tournées', () => {
    const source = readFileSync(join(DOSSIER_EXEMPLE, 'boulangerie.humalis'), 'utf8');
    const res = compiler(source);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    // Vérifications multi-cibles : page HiGHS + serveur OR-Tools acceptés partout sauf statique.
    expect(verifierOptimPourLaCible(res.application!, 'web', { ortoolsWasm: false })).toEqual([]);
    expect(verifierOptimPourLaCible(res.application!, 'serveur')).toEqual([]);
    expect(verifierOptimPourLaCible(res.application!, 'apple')).toEqual([]);
    expect(verifierOptimPourLaCible(res.application!, 'android')).toEqual([]);
    expect(verifierOptimPourLaCible(res.application!, 'windows')).toEqual([]);

    // Génération Web (Web Worker HiGHS local).
    const highsWeb = lireHighsWeb({ horsLigne: true });
    const web = genererProjetMoteur(res.application!, { nom: 'boulangerie', source: 'boulangerie.humalis', highsWeb });
    expect(web.has('src/humalis/optim.js')).toBe(true);
    expect(web.has('public/humalis/optim/travailleur.js')).toBe(true);
    expect(web.has('public/humalis/optim/highs/highs.wasm')).toBe(true);

    // Génération Apple, Android, Windows (client HiGHS).
    expect(genererProjetApple(res.application!, { nom: 'boulangerie', source: 'boulangerie.humalis' }).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(genererProjetAndroid(res.application!, { nom: 'boulangerie', source: 'boulangerie.humalis' }).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(genererProjetWindows(res.application!, { nom: 'boulangerie', source: 'boulangerie.humalis' }).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    // Génération et exécution réelle du serveur « boulangerie » (tournées OR-Tools côté serveur, droits gerant/livreur).
    const dossier = dossierDEssai('humalis-optim-o8-boulangerie');
    rmSync(join(dossier, 'src'), { recursive: true, force: true });
    rmSync(join(dossier, 'dist'), { recursive: true, force: true });
    const fichiersSrv = genererProjetServeur(res.application!.serveurs[0]!, { nom: 'boulangerie', source: 'boulangerie.humalis', highsWeb });
    for (const [chemin, contenu] of fichiersSrv) {
      const dest = join(dossier, chemin);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, octetsAEcrire(contenu));
    }
    const scenario = `
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';

const secret = 'Boulangerie-O8-2026!';
const usersStore = createMemoryUsersStore();
const hash = await hashPassword(secret);
await usersStore.create({ email: 'gerant@pain.test', role: 'gerant', passwordHash: hash });
await usersStore.create({ email: 'livreur@pain.test', role: 'livreur', passwordHash: hash });
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages: { tourneeJour: creerStockageMemoire() } });
const ecoute = app.listen(0);
await new Promise((ok) => ecoute.once('listening', ok));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const json = { 'content-type': 'application/json' };
const login = async (email) => ({ ...json, authorization: 'Bearer ' + (await (await fetch(base + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email, password: secret }) })).json()).data.token });
const [gerant, livreur] = await Promise.all([login('gerant@pain.test'), login('livreur@pain.test')]);
const appel = async (m, p, h, b) => {
  const r = await fetch(base + p, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b) });
  return { statut: r.status, corps: await r.json().catch(() => null) };
};

const cree = await appel('POST', '/api/tournees', gerant, { dateJour: '2026-12-12', statut: 'brouillon', distanceTotale: 0, resume: '' });
const id = cree.corps.id;
const refusLivreur = await appel('PATCH', '/api/tournees/faire/calculer-tournees/' + id, livreur, {});
const calcGerant = await appel('PATCH', '/api/tournees/faire/calculer-tournees/' + id, gerant, {});
const lectureLivreur = await appel('GET', '/api/tournees', livreur);

ecoute.close();
ecoute.closeAllConnections();
console.log(JSON.stringify({ refusLivreur: refusLivreur.statut, calcGerant, lectureLivreur: lectureLivreur.statut }));
`;
    writeFileSync(join(dossier, 'scenario-o8.mjs'), scenario, 'utf8');
    installerSiBesoin(dossier);
    execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
    const sortie = execFileSync('node', ['scenario-o8.mjs'], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
    const r = JSON.parse(sortie.trim().split('\n').at(-1)!);
    expect(r.refusLivreur).toBe(403);
    expect(r.calcGerant.statut).toBe(200);
    expect(r.calcGerant.corps.statut).toBe('trouve');
    expect(r.calcGerant.corps.distanceTotale).toBeGreaterThan(0);
    expect(r.lectureLivreur).toBe(200);
  }, 240_000);
});
