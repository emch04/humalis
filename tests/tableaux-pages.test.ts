/**
 * Les tableaux de données dans les pages (zone « données et analyse », étape D8) : les phrases (`tableau t par 50`,
 * `calcul … (tableau de …)`, `lire tableau choisi`), ce que la compilation refuse, le code produit pour le web et le
 * bureau, et le moteur du navigateur (src/humalis/tableaux.js), lancé ici dans Node avec un `fetch` et un document
 * simulés : mêmes résultats que le programme Node, « en chargement », « erreur de », rien à montrer sans fichier choisi.
 *
 * DuckDB-WASM ne tourne pas dans Node (il lui faut un Worker du navigateur) : il est essayé dans un vrai navigateur et
 * dans l'application de bureau (compte rendu de la zone).
 */
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compilerProjet } from '../src/fichiers.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { verifierTableauxPourLaCible } from '../src/cibles/tableaux-refus.js';
import { travailleurHorsLigne } from '../src/cibles/publication.js';
import type { Application } from '../src/ri/types.js';
import { dossierDEssai } from './aide-installation.js';

const JEU = resolve(import.meta.dirname, 'donnees', 'jeu');

/** Compile un fichier écrit dans un dossier qui contient le jeu de référence (ventes.csv, ventes.parquet…). */
function compilerAvecLeJeu(source: string) {
  const parent = dossierDEssai('tableaux-pages');
  mkdirSync(parent, { recursive: true });
  const dossier = mkdtempSync(join(parent, 'c-'));
  cpSync(JEU, dossier, { recursive: true });
  const principal = join(dossier, 'page.humalis');
  writeFileSync(principal, source);
  try {
    const r = compilerProjet(principal, (chemin) => (existsSync(chemin) && statSync(chemin).isFile() ? readFileSync(chemin, 'utf8') : undefined), source, {
      lireMorceau: (chemin) => (existsSync(chemin) ? { octets: new Uint8Array(readFileSync(chemin)), complet: true } : undefined),
    });
    return { ...r, erreurs: r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`) };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const PAGE = `type vente :
    region : texte
    quantite : nombre entier
    prix : decimal

page "analyse" :
    titre "Analyse"
    calcul ventes = lire tableau "ventes.csv"
    calcul bilan = resume de ventes :
        calcul chiffre = somme de prix
        calcul combien = nombre de ventes
        regroupe par region
    calcul total = somme de ventes.prix
    si bilan est en chargement :
        texte "Calcul en cours…"
    si bilan est en erreur :
        texte erreur de bilan
    texte "Total : {total}"
    tableau bilan par 3
`;

describe('les phrases des tableaux dans une page', () => {
  it('« tableau bilan par 3 », « est en chargement » et « erreur de » sur un calcul de tableau', () => {
    expect(compilerAvecLeJeu(PAGE).erreurs).toEqual([]);
  });

  it('« par » donne un nombre entier de lignes', () => {
    const r = compilerAvecLeJeu(PAGE.replace('tableau bilan par 3', 'tableau bilan par 2.5'));
    expect(r.erreurs.join('\n')).toMatch(/« par » donne combien de lignes montrer à la fois, un nombre entier/);
  });

  it('un tableau ne se montre pas depuis un événement', () => {
    const r = compilerAvecLeJeu(PAGE + `    bouton "Voir"\n    quand l'utilisateur clique sur "Voir" :\n        tableau bilan par 3\n`);
    expect(r.erreurs.join('\n')).toMatch(/dans un événement, rangez le tableau dans une variable de la page/);
  });

  it('« calcul gros (tableau de bilan) = requete sql : » donne ses colonnes par le type', () => {
    const r = compilerAvecLeJeu(`type bilan :
    region : texte
    chiffre : nombre

page "analyse" :
    calcul ventes = lire tableau "ventes.parquet"
    variable seuil = 100
    calcul gros (tableau de bilan) = requete sql :
        SELECT region, sum(quantite * prix) AS chiffre
        FROM ventes
        WHERE prix > {seuil}
        GROUP BY region
    tableau trier gros par region par 5
`);
    expect(r.erreurs).toEqual([]);
  });

  it('« lire tableau choisi » lit un fichier choisi dans la page, avec le type de ses lignes', () => {
    const debut = `type vente :
    region : texte
    prix : decimal

page "choisi" :
    variable choisi = rien
    fichier "Choisir un fichier" dans choisi accepte ".csv", ".parquet"
`;
    expect(compilerAvecLeJeu(debut + '    calcul ventes (tableau de vente) = lire tableau choisi\n    tableau ventes par 10\n').erreurs).toEqual([]);
    expect(compilerAvecLeJeu(debut + '    calcul ventes = lire tableau choisi\n    tableau ventes par 10\n').erreurs.join('\n'))
      .toMatch(/un fichier choisi n’est connu qu’à l’exécution : donnez la forme de ses lignes avec un type/);
  });

  it('un graphique se dessine à partir d’un tableau, par ses lignes', () => {
    const r = compilerAvecLeJeu(PAGE + '    graphique en barres bilan avec etiquette region et valeur chiffre et description "Le chiffre par région."\n');
    expect(r.erreurs).toEqual([]);
    const couche = [...site(r.application!, false)].find(([nom]) => nom.startsWith('src/couches/'))![1];
    expect(couche).toMatch(/humalisGraphique\.dessiner\(\{[^]*valeurs: \[bilan\(\)\]/);
  });

  it('le site statique refuse encore les tableaux d’une page, avec la ligne ; web, bureau, Apple, Android et Windows les lisent', () => {
    const r = compilerAvecLeJeu(PAGE);
    const refus = verifierTableauxPourLaCible(r.application!, 'statique');
    expect(refus.length).toBeGreaterThan(0);
    expect(refus[0]!.message).toMatch(/dans les pages web, de bureau, Apple, Android et Windows/);
    for (const cible of ['web', 'desktop', 'apple', 'android', 'windows']) expect(verifierTableauxPourLaCible(r.application!, cible)).toEqual([]);
  });
});

/** Le site d'une page : sans extensions (exécuteur de repli), ou avec (DuckDB-WASM). */
function site(application: Application, avecDuckdb: boolean) {
  const extensions = new Map(['icu', 'parquet', 'json'].map((e) => [`${e}.duckdb_extension.wasm`, Buffer.from('extension')]));
  return genererProjetMoteur(application, {
    nom: 'analyse',
    source: 'analyse.humalis',
    donneesTableaux: new Map([['ventes.csv', readFileSync(join(JEU, 'ventes.csv'))]]),
    ...(avecDuckdb ? { extensionsDuckdb: extensions } : {}),
  });
}

describe('le code produit pour le web et le bureau', () => {
  const application = () => compilerAvecLeJeu(PAGE).application!;

  it('un calcul de tableau devient un calcul attendu, et l’élément tableau lit son état', () => {
    const fichiers = site(application(), false);
    const couche = [...fichiers].find(([nom]) => nom.startsWith('src/couches/'))![1];
    expect(couche).toContain('const bilanReq = signal(REPOS_TABLEAU);');
    expect(couche).toContain('const bilan = calculAttenduHumalis(() => tableauHumalis({');
    expect(couche).toContain("tableauDonneesHumalis(r[");
    expect(couche).toContain("{ parPage: 3, id: 'tableau-");
    expect(couche).toContain('etat: bilanReq });');
    expect(couche).toContain("bilanReq.v.statut === 'chargement'");
    // Les fonctions qu'appellent les descripteurs viennent de tableaux.js.
    expect(couche).toMatch(/import \{[^}]*\bagregerHumalis\b[^}]*\} from '\.\.\/humalis\/tableaux\.js';/);
  });

  it('sans extensions, ni DuckDB ni WebAssembly : les données recopiées, le calcul en mémoire', () => {
    const fichiers = site(application(), false);
    expect(fichiers.get('src/humalis/tableaux.js')).toContain("Ce site n'embarque pas DuckDB-WASM");
    expect(fichiers.get('src/humalis/tableaux.js')).not.toContain('@duckdb/duckdb-wasm');
    expect(fichiers.has('public/humalis/donnees/ventes.csv')).toBe(true);
    expect(JSON.parse(fichiers.get('package.json')!).dependencies?.['@duckdb/duckdb-wasm']).toBeUndefined();
    expect([...fichiers.keys()].some((f) => f.startsWith('public/humalis/duckdb/'))).toBe(false);
  });

  it('avec extensions, DuckDB-WASM épinglé, ses extensions hébergées par le site, l’installation automatique coupée', () => {
    const fichiers = site(application(), true);
    const js = fichiers.get('src/humalis/tableaux.js')!;
    expect(JSON.parse(fichiers.get('package.json')!).dependencies['@duckdb/duckdb-wasm']).toBe('1.33.1-dev57.0');
    for (const e of ['icu', 'parquet', 'json']) expect(fichiers.has(`public/humalis/duckdb/v1.5.4/wasm_eh/${e}.duckdb_extension.wasm`)).toBe(true);
    expect(js).toContain('SET autoinstall_known_extensions = false');
    expect(js).toContain('SET autoload_known_extensions = false');
    expect(js).toContain('SET lock_configuration = true');
    expect(js).toContain("'humalis/duckdb'");
    expect(js).not.toMatch(/extensions\.duckdb\.org|https?:\/\/(?!localhost)/);
  });

  it('LICENCES-TIERCES.md accompagne DuckDB-WASM (site et bureau), et lui seul', () => {
    const avec = site(application(), true).get('LICENCES-TIERCES.md')!;
    expect(avec).toContain('Copyright 2018-2025 Stichting DuckDB Foundation');
    expect(avec).toContain('| apache-arrow 17.0.0 | Apache-2.0 |');
    expect(avec).toContain('| Zstandard | BSD-3-Clause |');
    expect(site(application(), false).has('LICENCES-TIERCES.md')).toBe(false);
    const extensions = new Map(['icu', 'parquet', 'json'].map((e) => [`${e}.duckdb_extension.wasm`, Buffer.from('extension')]));
    expect(genererProjetDesktop(application(), { nom: 'analyse', source: 'analyse.humalis', extensionsDuckdb: extensions }).has('LICENCES-TIERCES.md')).toBe(true);
  });

  it('le programme natif lié à DuckDB porte aussi ses licences', () => {
    const r = compilerAvecLeJeu('programme :\n    variable ventes = lire tableau "ventes.csv"\n    afficher nombre de ventes\n');
    expect(r.erreurs).toEqual([]);
    const c = genererProgrammeC(r.application!, { nom: 'p', source: 'p.humalis' });
    expect(c.get('LICENCES-TIERCES.md')).toContain('bibliothèque C de DuckDB');
  });

  it('les en-têtes du site permettent WebAssembly seulement quand DuckDB-WASM est embarqué', () => {
    const politique = (f: Map<string, string>) => /Content-Security-Policy: ([^\n]*)/.exec(f.get('public/_headers')!)![1]!;
    expect(politique(site(application(), true))).toMatch(/script-src 'self' 'wasm-unsafe-eval'/);
    expect(politique(site(application(), false))).not.toContain('wasm-unsafe-eval');
  });

  it('le bureau reçoit les mêmes fichiers ; WebAssembly n’est permis que si DuckDB-WASM part', () => {
    const extensions = new Map(['icu', 'parquet', 'json'].map((e) => [`${e}.duckdb_extension.wasm`, Buffer.from('extension')]));
    const avec = genererProjetDesktop(application(), { nom: 'analyse', source: 'analyse.humalis', donneesTableaux: new Map([['ventes.csv', readFileSync(join(JEU, 'ventes.csv'))]]), extensionsDuckdb: extensions });
    expect(avec.get('electron/principal.ts')).toContain(`"script-src 'self' 'wasm-unsafe-eval'"`);
    expect(avec.has('public/humalis/donnees/ventes.csv')).toBe(true);
    // Vite l'emballe dans l'application, comme les autres bibliothèques des pages.
    expect(JSON.parse(avec.get('package.json')!).devDependencies['@duckdb/duckdb-wasm']).toBe('1.33.1-dev57.0');
    const sans = genererProjetDesktop(application(), { nom: 'analyse', source: 'analyse.humalis' });
    expect(sans.get('electron/principal.ts')).toContain(`"script-src 'self'"`);
    expect(sans.get('electron/principal.ts')).not.toContain('wasm-unsafe-eval');
  });

  it('« hors ligne » garde les données et DuckDB, et retrouve un module malgré « Vary: Origin »', () => {
    const travailleur = travailleurHorsLigne('v1', [''], 'Pas de réseau');
    const ignores = new RegExp(/const IGNORES = (\/.*\/);/.exec(travailleur)![1]!.slice(1, -1));
    expect(ignores.test('/humalis/donnees/ventes.csv')).toBe(false);
    expect(ignores.test('/humalis/duckdb/v1.5.4/wasm_eh/icu.duckdb_extension.wasm')).toBe(false);
    expect(ignores.test('/humalis/erreurs')).toBe(true);
    expect(ignores.test('/api/ventes')).toBe(true);
    expect(travailleur).toContain("'humalis:garder'");
    expect(travailleur).toContain('ignoreVary: true');
  });
});

describe('le code produit pour Apple et Android (D10)', () => {
  const PAGE_NATIVE = PAGE + `    graphique en barres bilan avec etiquette region et valeur chiffre et description "Le chiffre par région."
    variable choisi = rien
    fichier "Choisir" dans choisi accepte ".csv"
    calcul miennes (tableau de vente) = lire tableau choisi
    tableau miennes par 10
`;
  const donnees = new Map([['ventes.csv', readFileSync(join(JEU, 'ventes.csv'))]]);

  it('Apple : l’exécuteur Swift, la ressource, un calcul de fond par tableau, son état, l’élément', () => {
    const r = compilerAvecLeJeu(PAGE_NATIVE);
    expect(r.erreurs).toEqual([]);
    const { fichiers } = genererProjetApple(r.application!, { nom: 'Analyse', source: 'analyse.humalis', donneesTableaux: donnees });
    const nom = (fin: string) => [...fichiers.keys()].find((f) => f.endsWith(fin));
    expect(nom('/Humalis/Tableaux.swift')).toBeDefined();
    expect(nom('/Humalis/TableauxPages.swift')).toBeDefined();
    expect(nom('/Ressources/ventes.csv')).toBeDefined();
    const page = fichiers.get(nom('/PageAnalyse.swift')!)!;
    expect(page).toContain('@State private var bilan: DonneesTableauHumalis? = nil');
    expect(page).toContain('@State private var etatBilan = EtatCalculHumalis()');
    expect(page).toContain('.task(id: cleBilan) { await calculerBilan() }');
    expect(page).toContain('let calcule = try await calculerTableauHumalis(construit)');
    expect(page).toContain('TableauDonneesHumalis(tableau: bilan, etat: etatBilan, parPage: 3)');
    expect(page).toContain('try cheminTableauHumalis(ValeurHumalis(choisi))');
    expect(page).toContain('private var etatTotal: EtatCalculHumalis { .reunir([etatVentes]) }');
    // Le plan nomme les champs des fiches comme la cible (date_vente → dateVente).
    expect(page).toContain('[\\"date_vente\\",\\"date\\",\\"dateVente\\",null]');
    expect(page).not.toContain('EtatRequete()');
  });

  it('Android : l’exécuteur Kotlin, le fichier dans assets/, un calcul de fond par tableau, son état, l’élément', () => {
    const r = compilerAvecLeJeu(PAGE_NATIVE);
    const { fichiers } = genererProjetAndroid(r.application!, { nom: 'analyse', source: 'analyse.humalis', donneesTableaux: donnees });
    const nom = (fin: string) => [...fichiers.keys()].find((f) => f.endsWith(fin));
    expect(nom('/Tableaux.kt')).toBeDefined();
    expect(nom('/TableauxPages.kt')).toBeDefined();
    expect(fichiers.has('app/src/main/assets/ventes.csv')).toBe(true);
    const page = fichiers.get(nom('/PageAnalyse.kt')!)!;
    expect(page).toContain('var bilan by remember { mutableStateOf<DonneesTableauHumalis?>(null) }');
    expect(page).toContain('LaunchedEffect(ventes, etatVentes) {');
    expect(page).toContain('bilan = calculerTableauHumalis(construit)');
    expect(page).toContain('TableauDonneesHumalis(bilan, etatBilan, parPage = 3)');
    expect(page).toContain('LaunchedEffect(choisi) {');
    expect(page).toContain('val etatTotal = reunirEtatsHumalis(listOf(etatVentes))');
    expect(fichiers.get(nom('/TableauxPages.kt')!)).toContain('"${texte(montrees.size.toDouble())} lignes sur');
  });
});

describe('le code produit pour Windows (D9)', () => {
  it('l’exécuteur C#, les données à côté de l’application, un calcul de fond par tableau, son état, l’élément', () => {
    const r = compilerAvecLeJeu(PAGE + '    variable choisi = rien\n    fichier "Choisir" dans choisi accepte ".csv"\n    calcul miennes (tableau de vente) = lire tableau choisi\n    tableau miennes par 10\n');
    expect(r.erreurs).toEqual([]);
    const { fichiers } = genererProjetWindows(r.application!, { nom: 'Analyse', source: 'analyse.humalis', donneesTableaux: new Map([['ventes.csv', readFileSync(join(JEU, 'ventes.csv'))]]) });
    expect(fichiers.has('Humalis/Tableaux.cs')).toBe(true);
    expect(fichiers.has('Humalis/TableauxPages.cs')).toBe(true);
    expect(fichiers.has('Donnees/ventes.csv')).toBe(true);
    expect([...fichiers].find(([n]) => n.endsWith('.csproj'))![1]).toContain('ExcludeFromSingleFile="true"');
    const page = [...fichiers].find(([n]) => n.startsWith('Pages/') && n.includes('Analyse'))![1];
    expect(page).toContain('private readonly Signal bilan = new(null);');
    expect(page).toContain('new Effet(() => TableauxPage.Calculer(() => new TableauHumalis(');
    expect(page).toContain('Etat("bilan"), () => new EtatRequete[] { Etat("ventes") }));');
    expect(page).toContain('TableauxPage.Element(() => bilan.Lire() as TableauHumalis, Etat("bilan"), 3)');
    expect(page).toContain('TableauxPage.Chemin(choisi.Lire())');
  });
});

// ─── Le moteur du navigateur, dans Node ──────────────────────────────────

/** Un élément du document, juste ce que tableaux.js emploie. */
class FauxElement {
  enfants: FauxElement[] = [];
  attributs = new Map<string, string>();
  ecouteurs = new Map<string, (() => void)[]>();
  textContent = '';
  hidden = false;
  className = '';
  id = '';
  scope = '';
  type = '';
  constructor(public tagName: string) {}
  append(...enfants: FauxElement[]) { this.enfants.push(...enfants); }
  replaceChildren(...enfants: FauxElement[]) { this.enfants = enfants; }
  setAttribute(nom: string, valeur: string) { this.attributs.set(nom, valeur); }
  removeAttribute(nom: string) { this.attributs.delete(nom); }
  addEventListener(nom: string, f: () => void) { this.ecouteurs.set(nom, [...(this.ecouteurs.get(nom) ?? []), f]); }
  click() { for (const f of this.ecouteurs.get('click') ?? []) f(); }
  tous(nom: string): FauxElement[] { return [...(this.tagName === nom ? [this] : []), ...this.enfants.flatMap((e) => e.tous(nom))]; }
}

type Moteur = Record<string, any>;
let dossierMoteur = '';
let tableaux: Moteur;
let moteur: Moteur;
let lectures: string[] = [];
const fetchAvant = globalThis.fetch;
const documentAvant = (globalThis as { document?: unknown }).document;

/** Attend que les promesses en cours (fichiers, calculs) soient tenues et que la page se soit mise à jour. */
const patienter = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};

beforeAll(async () => {
  const application = compilerAvecLeJeu(PAGE).application!;
  const fichiers = site(application, false);
  dossierMoteur = mkdtempSync(join(dossierDEssai('tableaux-pages'), 'moteur-'));
  for (const nom of ['moteur.js', 'outils.js', 'tableaux.js']) writeFileSync(join(dossierMoteur, nom), fichiers.get(`src/humalis/${nom}`)!);
  (globalThis as { document?: unknown }).document = { createElement: (nom: string) => new FauxElement(nom), documentElement: { dataset: {} } };
  globalThis.fetch = (async (adresse: string) => {
    lectures.push(String(adresse));
    const nom = String(adresse).replace(/^\/humalis\/donnees\//, '');
    const chemin = join(JEU, decodeURIComponent(nom));
    if (!existsSync(chemin)) return new Response('', { status: 404 });
    return new Response(readFileSync(chemin));
  }) as typeof fetch;
  moteur = await import(pathToFileURL(join(dossierMoteur, 'moteur.js')).href);
  tableaux = await import(pathToFileURL(join(dossierMoteur, 'tableaux.js')).href);
});

afterAll(() => {
  globalThis.fetch = fetchAvant;
  (globalThis as { document?: unknown }).document = documentAvant;
  if (dossierMoteur) rmSync(dossierMoteur, { recursive: true, force: true });
});

/** Les descripteurs que la page écrit pour « lire tableau » puis « resume de ventes … regroupe par region ». */
function descripteurs(fichier: unknown) {
  const { tableauHumalis, agregerHumalis } = tableaux;
  const colonnes = [['id', 'entier'], ['date_vente', 'date', 'dateVente'], ['client_id', 'entier', 'clientId'], ['region', 'texte'], ['produit', 'texte'], ['quantite', 'entier'], ['prix', 'nombre'], ['remise', 'nombre']];
  const lire = () => tableauHumalis({ op: 'lire', ligne: 8, colonnes, format: 'csv', separateur: ';', virguleDecimale: true, valeurs: [fichier] });
  const resume = (source: unknown) => tableauHumalis({
    op: 'resume',
    ligne: 9,
    colonnes: [['region', 'texte'], ['chiffre', 'nombre'], ['combien', 'entier']],
    cles: [['region', (l: { region: string }) => l.region]],
    calculs: [['chiffre', (g: unknown[]) => agregerHumalis('somme', g, (l: { prix: number }) => l.prix)], ['combien', (g: unknown[]) => g.length]],
    source: tableauHumalis({ op: 'source', ligne: 9, colonnes, valeurs: [source] }),
    sql: 'SELECT "region" AS "region", coalesce(sum("prix"), 0) AS "chiffre", count(*) AS "combien", min(__rang) AS __rang FROM {0} GROUP BY "region"',
  });
  return { lire, resume };
}

/** Le même bilan, calculé par le programme Node (exécuteur de repli) : la référence. */
function bilanDuProgramme(): unknown[] {
  const parent = dossierDEssai('tableaux-pages');
  const dossier = mkdtempSync(join(parent, 'programme-'));
  try {
    cpSync(JEU, dossier, { recursive: true });
    const source = `programme :
    variable ventes = lire tableau "ventes.csv"
    variable bilan = resume de ventes :
        calcul chiffre = somme de prix
        calcul combien = nombre de ventes
        regroupe par region
    ecrire bilan dans le fichier "bilan.json"
`;
    const principal = join(dossier, 'p.humalis');
    writeFileSync(principal, source);
    const r = compilerProjet(principal, (chemin) => (existsSync(chemin) && statSync(chemin).isFile() ? readFileSync(chemin, 'utf8') : undefined), source, {
      lireMorceau: (chemin) => (existsSync(chemin) ? { octets: new Uint8Array(readFileSync(chemin)), complet: true } : undefined),
    });
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'p', source: 'p.humalis' }).get('programme.mjs')!);
    const lance = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', env: { ...process.env, HUMALIS_DONNEES: 'repli' } });
    expect(lance.stderr).toBe('');
    return JSON.parse(readFileSync(join(dossier, 'bilan.json'), 'utf8'));
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe('le moteur des tableaux dans la page (exécuteur de repli)', () => {
  it('un calcul de tableau passe par « chargement », puis rend le résultat du programme Node', async () => {
    const { signal, effet } = moteur;
    const { calculAttenduHumalis, REPOS_TABLEAU } = tableaux;
    const { lire, resume } = descripteurs('ventes.csv');
    lectures = [];
    const ventesReq = signal(REPOS_TABLEAU);
    const ventes = calculAttenduHumalis(lire, ventesReq);
    const bilanReq = signal(REPOS_TABLEAU);
    const bilan = calculAttenduHumalis(() => resume(ventes()), bilanReq);
    const etats: string[] = [];
    effet(() => etats.push(bilanReq.v.statut));
    expect(bilanReq.v.statut).toBe('chargement');
    await patienter();
    expect(bilanReq.v).toEqual(REPOS_TABLEAU);
    expect(etats).toEqual(['chargement', 'repos']);
    // Un seul téléchargement du fichier, sans requête HEAD (que « hors ligne » ne garde pas).
    expect(lectures).toEqual(['/humalis/donnees/ventes.csv']);
    const lignes = bilan().lignesDe(0, 100);
    expect(JSON.parse(JSON.stringify(lignes))).toEqual(bilanDuProgramme());
  });

  it('« tableau bilan par 3 » : un vrai tableau, ses en-têtes, « Chargement… », puis « Voir plus »', async () => {
    const { signal } = moteur;
    const { calculAttenduHumalis, tableauDonneesHumalis, REPOS_TABLEAU } = tableaux;
    // « ./ventes.csv » : le même fichier sous un autre nom, que la réserve n'a pas encore (le premier essai l'a lu).
    const { lire, resume } = descripteurs('./ventes.csv');
    const ventes = calculAttenduHumalis(lire, signal(REPOS_TABLEAU));
    const bilanReq = signal(REPOS_TABLEAU);
    const bilan = calculAttenduHumalis(() => resume(ventes()), bilanReq);
    const cadre = new FauxElement('div');
    tableauDonneesHumalis(cadre, () => bilan(), { parPage: 3, id: 'tableau-1', etat: bilanReq });
    const [table, etat, bouton] = cadre.enfants as [FauxElement, FauxElement, FauxElement];
    // Le calcul n'est pas fini : « Chargement… », le tableau occupé.
    await Promise.resolve();
    expect(etat.textContent).toBe('Chargement…');
    await patienter();
    expect(table.hidden).toBe(false);
    expect(table.id).toBe('tableau-1');
    expect(table.tous('th').map((th) => [th.textContent, th.scope])).toEqual([['region', 'col'], ['chiffre', 'col'], ['combien', 'col']]);
    expect(table.tous('th').map((th) => th.className)).toEqual(['', 'humalis-nombre', 'humalis-nombre']);
    expect(table.tous('tr')).toHaveLength(4);
    expect(etat.textContent).toBe('3 lignes sur 8');
    expect(bouton.hidden).toBe(false);
    bouton.click();
    await patienter();
    expect(table.tous('tr')).toHaveLength(7);
    bouton.click();
    await patienter();
    expect(table.tous('tr')).toHaveLength(9);
    expect(bouton.hidden).toBe(true);
    expect(etat.textContent).toBe('');
  });

  it('un texte qui lit un tableau sans calcul attendu attend, puis se relance quand le fichier est là', async () => {
    const { effet } = moteur;
    // « texte "Lignes : {nombre de ventes}" » : la lecture attend le fichier, dont l'arrivée ne change aucune variable.
    const { lire } = descripteurs('././ventes.csv');
    const erreurs: unknown[] = [];
    const reportAvant = (globalThis as { reportError?: unknown }).reportError;
    (globalThis as { reportError?: unknown }).reportError = (e: unknown) => erreurs.push(e);
    let texte = '';
    try {
      effet(() => { texte = 'Lignes : ' + lire().nombre(); });
      expect(texte).toBe('');
      await patienter();
      expect(texte).toBe('Lignes : 2000');
      expect(erreurs).toEqual([]);
    } finally {
      (globalThis as { reportError?: unknown }).reportError = reportAvant;
    }
  });

  it('un fichier absent : « erreur de bilan » le dit, le tableau se cache', async () => {
    const { signal } = moteur;
    const { calculAttenduHumalis, tableauDonneesHumalis, REPOS_TABLEAU } = tableaux;
    const { lire, resume } = descripteurs('absent.csv');
    const ventes = calculAttenduHumalis(lire, signal(REPOS_TABLEAU));
    const bilanReq = signal(REPOS_TABLEAU);
    const bilan = calculAttenduHumalis(() => resume(ventes()), bilanReq);
    const cadre = new FauxElement('div');
    tableauDonneesHumalis(cadre, () => bilan(), { parPage: 3, id: 'tableau-2', etat: bilanReq });
    await patienter();
    expect(bilanReq.v.statut).toBe('erreur');
    expect(bilanReq.v.message).toMatch(/le fichier « absent\.csv » n’existe pas \(ligne 8\)/);
    const [table, etat] = cadre.enfants as [FauxElement, FauxElement];
    expect(table.hidden).toBe(true);
    expect(etat.textContent).toBe(bilanReq.v.message);
  });

  it('sans fichier choisi, rien à montrer : ni erreur ni chargement ; le fichier choisi se lit ensuite sur place', async () => {
    const { signal, effet } = moteur;
    const { calculAttenduHumalis, tableauDonneesHumalis, REPOS_TABLEAU } = tableaux;
    const choisi = signal(null);
    const ventesReq = signal(REPOS_TABLEAU);
    const ventes = calculAttenduHumalis(() => descripteurs(choisi.v).lire(), ventesReq);
    const bilanReq = signal(REPOS_TABLEAU);
    const bilan = calculAttenduHumalis(() => descripteurs(null).resume(ventes()), bilanReq);
    const cadre = new FauxElement('div');
    tableauDonneesHumalis(cadre, () => bilan(), { parPage: 50, id: 'tableau-3', etat: bilanReq });
    // Un texte de la page qui lit le tableau se tait aussi (le moteur ne signale pas d'erreur).
    const erreurs: unknown[] = [];
    const reportAvant = (globalThis as { reportError?: unknown }).reportError;
    (globalThis as { reportError?: unknown }).reportError = (e: unknown) => erreurs.push(e);
    let texte = '';
    try {
      effet(() => { texte = 'Lignes : ' + bilan().nombre(); });
      await patienter();
      expect(bilanReq.v).toEqual(REPOS_TABLEAU);
      expect(ventesReq.v).toEqual(REPOS_TABLEAU);
      const [table, etat] = cadre.enfants as [FauxElement, FauxElement];
      expect(table.hidden).toBe(true);
      expect(etat.textContent).toBe('');
      expect(texte).toBe('');
      // La personne choisit un fichier : il est lu sur l'appareil (sa méthode text), jamais téléchargé.
      lectures = [];
      const contenu = readFileSync(join(JEU, 'ventes.csv'), 'utf8');
      choisi.v = { nom: 'mes-ventes.csv', taille: contenu.length, type: 'csv', apercu: '', brut: { text: async () => contenu } };
      await patienter();
      expect(lectures).toEqual([]);
      expect(table.hidden).toBe(false);
      expect(table.tous('tr')).toHaveLength(9);
      expect(texte).toBe('Lignes : 8');
      expect(erreurs).toEqual([]);
    } finally {
      (globalThis as { reportError?: unknown }).reportError = reportAvant;
    }
  });
});
