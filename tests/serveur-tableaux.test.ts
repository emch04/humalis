/**
 * Les tableaux de données dans le serveur (zone « données et analyse », D7 : les tâches et les actions), sur un vrai
 * serveur produit :
 * - une action importe le CSV du projet dans les données (une fiche par ligne choisie), et calcule un bilan
 *   (« nombre de », « somme de t.prix », un tableau nommé, une valeur reçue par l'action), avec les mêmes valeurs que le
 *   programme Node ; sans DuckDB (HUMALIS_DONNEES=repli) et avec lui (@duckdb/node-api, installé avec le serveur) ;
 * - une tâche planifiée qui lit un tableau se construit (TypeScript strict) ;
 * - les attaques : un chemin venu de la requête, absolu ou en « .. » est refusé à la compilation ; à l'exécution, un
 *   lien symbolique qui sort du dossier des tableaux, un fichier hors du dossier, une adresse en https et un réglage
 *   changé après le verrouillage sont refusés.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { compilerProjet } from '../src/fichiers.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { installerSiBesoin, dossierDEssai } from './aide-installation.js';

const JEU = resolve(import.meta.dirname, 'donnees', 'jeu');

const SOURCE = `serveur "boutique" :
    donnee vente :
        region : texte
        prix : nombre
    donnee bilan :
        nom : texte
        combien : nombre
        total : nombre
        chers : nombre
    route "ventes" :
        tout le monde peut lire vente
        seul admin peut creer vente
    route "bilans" :
        tout le monde peut lire bilan
        seul admin peut creer bilan
        seul admin peut faire "importer" sur bilan avec seuil : nombre :
            calcul ventes = lire tableau "donnees/ventes.csv"
            pour chaque l dans ventes dont prix est superieur a seuil et region est "Corse" :
                creer vente avec region = l.region et prix = l.prix
            changer bilan.combien par nombre de ventes
            changer bilan.total par somme de ventes.prix
            changer bilan.chers par nombre de (ventes dont prix est superieur a seuil)
        seul admin peut faire "compter" sur bilan :
            calcul tout = lire tableau "donnees/ventes.csv"
            changer bilan.chers par nombre de (tout dont prix est superieur a bilan.total)
    tous les jours a 4 h :
        calcul compte = nombre de (lire tableau "donnees/ventes.csv")
        creer bilan avec nom = "nuit" et combien = compte et total = 0 et chers = 0
`;

/** Compile un serveur dont les fichiers de données sont à côté (le jeu de référence sous donnees/). */
function compilerAvecLeJeu(source: string) {
  const dossier = dossierDEssai('serveur-tableaux-source');
  rmSync(dossier, { recursive: true, force: true });
  mkdirSync(join(dossier, 'donnees'), { recursive: true });
  cpSync(JEU, join(dossier, 'donnees'), { recursive: true });
  const principal = join(dossier, 'boutique.humalis');
  writeFileSync(principal, source);
  return compilerProjet(principal, (chemin) => { try { return readFileSync(chemin, 'utf8'); } catch { return undefined; } }, source, {
    lireMorceau: (chemin) => { try { return { octets: new Uint8Array(readFileSync(chemin)), complet: true }; } catch { return undefined; } },
  });
}

const erreurs = (source: string) => compilerAvecLeJeu(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);

describe('les tableaux dans le serveur : la compilation', () => {
  it('une action et une tâche lisent un tableau du projet', () => {
    expect(erreurs(SOURCE)).toEqual([]);
  });

  it('un chemin venu de la requête, calculé, absolu ou qui sort du projet est refusé', () => {
    const avec = (ligne: string) => SOURCE.replace('calcul ventes = lire tableau "donnees/ventes.csv"', ligne);
    expect(erreurs(avec('calcul ventes = lire tableau "donnees/{seuil}.csv"')).join('\n')).toMatch(/dont le chemin est écrit tel quel/);
    expect(erreurs(avec('calcul ventes = lire tableau bilan.nom')).join('\n')).toMatch(/dont le chemin est écrit tel quel/);
    expect(erreurs(avec('calcul ventes = lire tableau "/etc/passwd"')).join('\n')).toMatch(/avec un chemin relatif qui n'en sort pas/);
    expect(erreurs(avec('calcul ventes = lire tableau "../secret.csv"')).join('\n')).toMatch(/avec un chemin relatif qui n'en sort pas/);
  });

  it('le LISEZMOI du serveur dit où il lit ses tableaux, et comment DuckDB s’installe et se règle', () => {
    const { application } = compilerAvecLeJeu(SOURCE);
    const fichiers = new Map(genererProjetServeur(application!.serveurs[0]!, { nom: 'boutique', source: 'boutique.humalis' }));
    const lisezmoi = fichiers.get('LISEZMOI.md')!;
    expect(lisezmoi).toContain('## Les tableaux de données');
    for (const mot of ['donnees-tableaux/', '@duckdb/node-api', 'HUMALIS_DOSSIER_TABLEAUX', 'HUMALIS_DUCKDB_MEMOIRE', 'HUMALIS_DUCKDB_FILS', 'HUMALIS_DONNEES=repli', 'LICENCES-TIERCES.md']) expect(lisezmoi).toContain(mot);
  });

  it('un serveur qui ne lit aucun tableau n’en parle pas dans son LISEZMOI', () => {
    const { application } = compilerAvecLeJeu('serveur "simple" :\n    donnee note :\n        titre : texte\n    route "notes" :\n        tout le monde peut lire note\n');
    const fichiers = new Map(genererProjetServeur(application!.serveurs[0]!, { nom: 'simple', source: 'simple.humalis' }));
    expect(fichiers.get('LISEZMOI.md')).not.toContain('Les tableaux de données');
  });

  it('une colonne inconnue est dite avec la ligne, comme dans un programme', () => {
    const r = compilerAvecLeJeu(SOURCE.replace('changer bilan.total par somme de ventes.prix', 'changer bilan.total par somme de ventes.prx'));
    const e = r.diagnostics.filter((d) => d.gravite === 'erreur');
    expect(e.length).toBeGreaterThan(0);
    expect(e[0]!.ligne).toBe(21);
    expect(e[0]!.message).toMatch(/le tableau n.a pas de colonne « prx »/);
  });
});


const SCENARIO = `
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
const { creerServeur } = await import('./dist/src/serveur.js');
const { creerStockageMemoire } = await import('./dist/src/humalis/stockage.js');
const secret = 'Essai-Solide-2026!';
const usersStore = createMemoryUsersStore();
await usersStore.create({ email: 'admin@essai.test', role: 'admin', passwordHash: await hashPassword(secret) });
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages: { vente: creerStockageMemoire(), bilan: creerStockageMemoire() } });
const ecoute = app.listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const json = { 'content-type': 'application/json' };
const admin = { ...json, authorization: 'Bearer ' + (await (await fetch(base + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email: 'admin@essai.test', password: secret }) })).json()).data.token };
const appel = async (methode, chemin, entetes = json, corps) => {
  const reponse = await fetch(base + chemin, { method: methode, headers: entetes, body: corps === undefined ? undefined : JSON.stringify(corps) });
  return { statut: reponse.status, corps: await reponse.json().catch(() => null) };
};
const r = {};
r.cree = await appel('POST', '/api/bilans', admin, { nom: 'essai', combien: 0, total: 0, chers: 0 });
r.importe = await appel('PATCH', '/api/bilans/faire/importer/' + r.cree.corps.id, admin, { seuil: 100 });
r.bilans = await appel('GET', '/api/bilans');
r.ventes = await appel('GET', '/api/ventes');
// Un champ de la fiche de l'action (« bilan.total ») lu dans le tableau.
r.autre = await appel('POST', '/api/bilans', admin, { nom: 'seuil', combien: 0, total: 100, chers: 0 });
r.compte = await appel('PATCH', '/api/bilans/faire/compter/' + r.autre.corps.id, admin, {});
r.bilans2 = await appel('GET', '/api/bilans');
console.log(JSON.stringify(r));
ecoute.close();
process.exit(0);
`;

const dossier = dossierDEssai('humalis-serveur-tableaux');

/** La référence : les ventes de Corse au-dessus de 100, le nombre, la somme et les chères, lues dans le CSV. */
function reference() {
  const lignes = readFileSync(join(JEU, 'ventes.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(';'));
  const prix = (l: string[]) => (l[6] === '' ? null : Number(l[6]!.replace(',', '.')));
  const valeurs = lignes.map(prix).filter((p): p is number => p !== null);
  return {
    combien: lignes.length,
    total: valeurs.reduce((a, b) => a + b, 0),
    chers: valeurs.filter((p) => p > 100).length,
    corse: lignes.filter((l) => l[3] === 'Corse' && (prix(l) ?? 0) > 100).length,
  };
}

function jouer(env: Record<string, string>) {
  const joue = spawnSync('node', ['scenario.mjs'], { cwd: dossier, encoding: 'utf8', env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  if (joue.status !== 0) throw new Error(joue.stderr);
  return JSON.parse(joue.stdout.trim().split('\n').pop()!);
}

describe('les tableaux dans un vrai serveur produit', () => {
  beforeAll(() => {
    const { application, diagnostics } = compilerAvecLeJeu(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    mkdirSync(dossier, { recursive: true });
    for (const sousDossier of ['src', 'dist', 'tests', 'scripts', 'donnees-tableaux']) rmSync(join(dossier, sousDossier), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'boutique', source: 'boutique.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    // Ce que la commande recopie : le fichier lu, sous donnees-tableaux/ (cli.ts, joindreDonneesDuServeur).
    mkdirSync(join(dossier, 'donnees-tableaux', 'donnees'), { recursive: true });
    cpSync(join(JEU, 'ventes.csv'), join(dossier, 'donnees-tableaux', 'donnees', 'ventes.csv'));
    installerSiBesoin(dossier);
    execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
    writeFileSync(join(dossier, 'scenario.mjs'), SCENARIO);
  }, 600_000);

  it('le projet porte les licences de DuckDB (LICENCES-TIERCES.md)', () => {
    expect(readFileSync(join(dossier, 'LICENCES-TIERCES.md'), 'utf8')).toContain('Ce serveur calcule ses tableaux de données avec DuckDB');
  });

  it('le projet déclare DuckDB en dépendance facultative, et ses réglages dans .env.exemple', () => {
    expect(JSON.parse(readFileSync(join(dossier, 'package.json'), 'utf8')).optionalDependencies).toEqual({ '@duckdb/node-api': '2.0.1-r.1' });
    const env = readFileSync(join(dossier, '.env.exemple'), 'utf8');
    for (const nom of ['HUMALIS_DOSSIER_TABLEAUX=', 'HUMALIS_DUCKDB_MEMOIRE=', 'HUMALIS_DUCKDB_FILS=']) expect(env).toContain(nom);
  });

  for (const [nom, env] of [['exécuteur de repli', { HUMALIS_DONNEES: 'repli' }], ['DuckDB', { HUMALIS_DONNEES: '' }]] as const) {
    it(`une action importe et calcule, avec les valeurs du CSV (${nom})`, () => {
      const r = jouer(env);
      const attendu = reference();
      expect(r.importe.statut).toBe(200);
      const bilan = r.bilans.corps.find((b: { nom: string }) => b.nom === 'essai');
      expect(bilan.combien).toBe(attendu.combien);
      expect(bilan.total).toBeCloseTo(attendu.total, 6);
      expect(bilan.chers).toBe(attendu.chers);
      expect(r.ventes.corps).toHaveLength(attendu.corse);
      expect(r.ventes.corps.every((v: { region: string; prix: number }) => v.region === 'Corse' && v.prix > 100)).toBe(true);
      expect(r.compte.statut).toBe(200);
      expect(r.bilans2.corps.find((b: { nom: string }) => b.nom === 'seuil').chers).toBe(attendu.chers);
    }, 120_000);
  }

  it('à l’exécution : ni lien qui sort du dossier, ni fichier hors du dossier, ni réseau, ni réglage changé', () => {
    rmSync(join(dossier, 'donnees-tableaux', 'fuite.csv'), { force: true });
    symlinkSync('/etc/hosts', join(dossier, 'donnees-tableaux', 'fuite.csv'));
    writeFileSync(join(dossier, 'attaques.mjs'), `
const { attendreTableauHumalis, tableauHumalis } = await import('./src/humalis/tableaux.mjs');
const r = {};
const essayer = async (nom, f) => { try { r[nom] = 'passé : ' + JSON.stringify(await attendreTableauHumalis(f)); } catch (e) { r[nom] = 'refusé : ' + e.message; } };
await essayer('lien', () => tableauHumalis({ op: 'lire', ligne: 1, colonnes: [['a', 'texte']], format: 'csv', valeurs: ['fuite.csv'] }).nombre());
await essayer('dehors', () => tableauHumalis({ op: 'lire', ligne: 2, colonnes: [['a', 'texte']], valeurs: ['../package.json'] }).nombre());
const sql = (requete) => tableauHumalis({ op: 'sql', ligne: 3, colonnes: [['n', 'texte']], requete, tables: [], valeurs: [] }).nombre();
await essayer('fichier', () => sql("SELECT content AS n FROM read_text('/etc/hosts')"));
await essayer('reseau', () => sql("SELECT * FROM read_csv('https://exemple.test/a.csv')"));
await essayer('reglage', () => sql("SELECT 1 AS n FROM (SELECT set_config('enable_external_access', 'true', false))"));
console.log(JSON.stringify(r));
process.exit(0);
`);
    const joue = spawnSync('node', ['attaques.mjs'], { cwd: dossier, encoding: 'utf8', env: { ...process.env, HUMALIS_DONNEES: '' } });
    const r = JSON.parse(joue.stdout.trim().split('\n').pop()!);
    expect(r.lien).toMatch(/^refusé : .*seulement les fichiers du dossier des tableaux/);
    expect(r.dehors).toMatch(/^refusé : .*seulement les fichiers du dossier des tableaux/);
    expect(r.fichier).toMatch(/^refusé : .*(disabled|désactiv)/i);
    expect(r.reseau).toMatch(/^refusé : /);
    expect(r.reglage).toMatch(/^refusé : /);
  }, 120_000);
});
