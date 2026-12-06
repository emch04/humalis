/**
 * Les tableaux de données (zone « données et analyse »). Chaque programme de tests/donnees/programmes est compilé, lancé
 * sur le jeu de référence (tests/donnees/jeu), et son résultat comparé à tests/donnees/attendus : des réponses
 * calculées deux fois, par pandas et par DuckDB, qui s'accordent (tests/donnees/oracles.py).
 *
 * L'exécuteur de repli tourne toujours. DuckDB tourne quand HUMALIS_DUCKDB donne le dossier où « @duckdb/node-api » est
 * installé (npm install @duckdb/node-api dans ce dossier).
 */
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { closeSync, cpSync, existsSync, fstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, readSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { compilerProjet } from '../src/fichiers.js';
import { genererProgramme, verifierPourLeProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC, verifierPourC } from '../src/cibles/c/projet.js';
import { schemaCsv, schemaJson, schemaParquet } from '../src/donnees/schema.js';
import { dossierDEssai } from './aide-installation.js';

const DONNEES = resolve(import.meta.dirname, 'donnees');
const PROGRAMMES = readdirSync(join(DONNEES, 'programmes')).filter((f) => f.endsWith('.humalis')).map((f) => f.replace(/\.humalis$/, '')).sort();
const DUCKDB = process.env.HUMALIS_DUCKDB;
/** Le dossier de la bibliothèque C de DuckDB (duckdb.h et libduckdb), pour le programme natif. */
const DUCKDB_C = process.env.HUMALIS_DUCKDB_C;
const CC_PRESENT = !spawnSync(process.env.CC || 'cc', ['--version']).error;

/** Compile un fichier comme la commande « humalis compile » : les fichiers de données sont lus à côté de lui. */
function compilerDansLeDossier(dossier: string, fichier: string) {
  const principal = join(dossier, fichier);
  return compilerProjet(principal, (chemin) => (existsSync(chemin) && statSync(chemin).isFile() ? readFileSync(chemin, 'utf8') : undefined), readFileSync(principal, 'utf8'), {
    lireMorceau: (chemin, ou, taille) => {
      if (!existsSync(chemin)) return undefined;
      const descripteur = openSync(chemin, 'r');
      try {
        const total = fstatSync(descripteur).size;
        const n = Math.min(taille, total);
        const octets = new Uint8Array(n);
        readSync(descripteur, octets, 0, n, ou === 'debut' ? 0 : total - n);
        return { octets, complet: n === total };
      } finally {
        closeSync(descripteur);
      }
    },
  });
}

/** Deux résultats égaux : les nombres à 1e-9 près en relatif (l'ordre des additions change d'un moteur à l'autre). */
function egaux(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return a === b || Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b)) || Math.abs(a - b) < 1e-12;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => egaux(x, b[i]));
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a).sort();
    const kb = Object.keys(b).sort();
    return egaux(ka, kb) && ka.every((k) => egaux((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
  }
  return a === b;
}

/** Lance un programme de référence avec un moteur ; rend ce qu'il écrit (r1.json, r2.json…) ou ce qu'il affiche. */
function lancer(nom: string, moteur: 'repli' | 'duckdb') {
  const parent = dossierDEssai('tableaux-donnees');
  mkdirSync(parent, { recursive: true });
  const dossier = mkdtempSync(join(parent, `${nom}-`));
  try {
    cpSync(join(DONNEES, 'jeu'), dossier, { recursive: true });
    cpSync(join(DONNEES, 'programmes', `${nom}.humalis`), join(dossier, `${nom}.humalis`));
    const r = compilerDansLeDossier(dossier, `${nom}.humalis`);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierPourLeProgramme(r.application!)).toEqual([]);
    writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom, source: `${nom}.humalis` }).get('programme.mjs')!);
    const env = { ...process.env, ...(moteur === 'repli' ? { HUMALIS_DONNEES: 'repli' } : { HUMALIS_DONNEES: '', HUMALIS_DUCKDB: DUCKDB }) };
    const lance = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', env });
    const sorties = readdirSync(dossier).filter((f) => /^r\d+\.json$/.test(f)).sort((a, b) => parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10));
    const lignes = sorties.flatMap((f) => {
      const valeur = JSON.parse(readFileSync(join(dossier, f), 'utf8'));
      return Array.isArray(valeur) ? valeur : [valeur];
    });
    return { lance, lignes, sorties };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

function verifier(nom: string, moteur: 'repli' | 'duckdb'): void {
  const attendu = JSON.parse(readFileSync(join(DONNEES, 'attendus', `${nom}.json`), 'utf8'));
  const { lance, lignes, sorties } = lancer(nom, moteur);
  if (nom.includes('parquet') && moteur === 'repli') {
    // Sans DuckDB, un Parquet ne se lit pas : le programme le dit, avec la ligne.
    expect(lance.status).toBe(1);
    expect(lance.stderr).toMatch(/lire un fichier Parquet demande DuckDB \(ligne 2\)/);
    return;
  }
  expect(lance.stderr).toBe('');
  expect(lance.status).toBe(0);
  const obtenu = sorties.length ? { lignes } : { valeur: JSON.parse(lance.stdout.trim()) };
  if (!egaux(obtenu, attendu)) {
    const a = attendu.lignes ?? [attendu.valeur];
    const o = obtenu.lignes ?? [obtenu.valeur];
    const i = a.findIndex((x: unknown, k: number) => !egaux(x, o[k]));
    expect({ ligne: i + 1, obtenu: o[i], lignes: o.length }).toEqual({ ligne: i + 1, obtenu: a[i], lignes: a.length });
  }
}

describe('les programmes de référence rendent les résultats de pandas et de DuckDB', () => {
  it.each(PROGRAMMES)('%s (exécuteur de repli)', (nom) => verifier(nom, 'repli'), 60_000);
  it.skipIf(!DUCKDB).each(PROGRAMMES)('%s (DuckDB)', (nom) => verifier(nom, 'duckdb'), 60_000);
});

describe('les colonnes d’un fichier, lues à la compilation', () => {
  it('devine le séparateur, la virgule décimale, les noms et les types d’un CSV', () => {
    const lu = schemaCsv('Réf;Prix TTC (€);Date;Payé;Nom\n1;12,5;2026-01-02;true;"Awa; et cie"\n2;;2026-02-30;false;\n', {}, true);
    expect(lu.separateur).toBe(';');
    expect(lu.virguleDecimale).toBe(true);
    expect(lu.colonnes).toEqual([
      { nom: 'ref', type: 'entier', source: 'Réf' },
      { nom: 'prix_ttc', type: 'nombre', source: 'Prix TTC (€)' },
      { nom: 'date', type: 'texte', source: 'Date' },
      { nom: 'paye', type: 'booleen', source: 'Payé' },
      { nom: 'nom', type: 'texte', source: 'Nom' },
    ]);
    // Le 30 février n'est pas une date : la colonne reste un texte. Avec « , », le point est décimal.
    expect(schemaCsv('a,b\n1,2.5\n', {}, true).colonnes).toEqual([{ nom: 'a', type: 'entier' }, { nom: 'b', type: 'nombre' }]);
    expect(schemaCsv('a,a\n1,2\n', {}, true).colonnes.map((c) => c.nom)).toEqual(['a', 'a_2']);
    expect(schemaCsv('1;2\n3;4\n', { sansEntete: true }, true).colonnes.map((c) => c.nom)).toEqual(['colonne_1', 'colonne_2']);
  });

  it('lit un JSON (liste d’objets ou une ligne par objet)', () => {
    expect(schemaJson('[{"n": 1, "x": 1.5, "j": "2026-01-01", "b": true, "t": null}, {"n": 2, "x": 2}]', false, true).colonnes).toEqual([
      { nom: 'n', type: 'entier' }, { nom: 'x', type: 'nombre' }, { nom: 'j', type: 'date' }, { nom: 'b', type: 'booleen' }, { nom: 't', type: 'texte' },
    ]);
    expect(schemaJson('{"a": 1}\n{"a": 2}\n', true, true).colonnes).toEqual([{ nom: 'a', type: 'entier' }]);
    expect(() => schemaJson('[{"a": [1]}]', false, true)).toThrow(/imbriquées/);
  });

  it('lit le schéma rangé à la fin d’un Parquet, et dit combien d’octets il manque', () => {
    const octets = new Uint8Array(readFileSync(join(DONNEES, 'jeu', 'ventes.parquet')));
    const lu = schemaParquet(octets);
    expect(lu).toEqual({ format: 'parquet', colonnes: [
      { nom: 'id', type: 'entier' }, { nom: 'date_vente', type: 'date' }, { nom: 'client_id', type: 'entier' }, { nom: 'region', type: 'texte' },
      { nom: 'produit', type: 'texte' }, { nom: 'quantite', type: 'entier' }, { nom: 'prix', type: 'nombre' }, { nom: 'remise', type: 'nombre' },
    ] });
    expect(schemaParquet(octets.subarray(octets.length - 20))).toHaveProperty('manque');
    // Une colonne DECIMAL(10, 2) (l'export d'une base de données) est une colonne décimale exacte.
    expect(schemaParquet(new Uint8Array(readFileSync(join(DONNEES, 'jeu', 'ventes_decimales.parquet'))))).toEqual({ format: 'parquet', colonnes: [
      { nom: 'id', type: 'entier' }, { nom: 'region', type: 'texte' }, { nom: 'prix', type: 'decimal' },
    ] });
    expect(() => schemaParquet(new TextEncoder().encode('pas un parquet du tout'))).toThrow(/PAR1/);
  });
});

/** Un programme avec un type de lignes : il compile sans fichier (le type donne les colonnes). */
const avecType = (corps: string) => `type vente :
    region : texte
    prix : nombre
    quantite : nombre entier
    jour : date

programme :
    variable ventes (tableau de vente) = lire tableau "ventes.csv"
${corps}`;

const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);

describe('les phrases des tableaux, vérifiées à la compilation', () => {
  it('accepte les phrases validées', () => {
    expect(erreurs(avecType(`    variable nord = ventes dont region est "Nord" et prix est superieur a 10
    variable triees = trier nord par region puis par prix decroissant
    variable courtes = colonnes region et prix de triees
    variable calculees = courtes avec colonne double = prix * 2 et colonne triple = double + prix
    variable renommees = calculees avec la colonne montant a la place de prix
    variable sans_trou = (ventes sans manquants de prix) en remplissant les manquants de quantite par 0
    variable bilan = resume de ventes :
        calcul chiffre = somme de prix * quantite
        calcul combien = nombre de ventes
        calcul ratio = (somme de prix) / (nombre de ventes)
        regroupe par region et debut de mois de jour
    variable total = resume de ventes :
        calcul chiffre = somme de prix
    afficher total.chiffre
    afficher compter ventes par region
    afficher statistiques de ventes
    afficher colonnes de ventes
    afficher tableau croise de ventes par region et mois de jour avec somme de prix
    afficher joindre ventes et bilan par region
    afficher nombre de manquants de ventes.prix
    afficher mediane de ventes.prix
    pour chaque l dans les 3 premiers de ventes :
        afficher l.region
    ecrire bilan dans le fichier "bilan.csv"
`))).toEqual([]);
  });

  it('refuse une colonne inconnue, avec les colonnes du tableau', () => {
    expect(erreurs(avecType('    afficher ventes dont regoin est "Nord"\n'))[0]).toMatch(/regoin/);
    expect(erreurs(avecType('    afficher trier ventes par prixx\n'))[0]).toMatch(/pas de colonne « prixx ».*region, prix, quantite, jour/);
    expect(erreurs(avecType('    afficher colonnes region et taille de ventes\n'))[0]).toMatch(/pas de colonne « taille »/);
  });

  it('refuse ce qui ne se calcule pas sur une ligne, et dit quoi écrire', () => {
    expect(erreurs(avecType('    afficher trier ventes\n'))[0]).toMatch(/dit par quelle colonne/);
    expect(erreurs(avecType('    variable b = resume de ventes :\n        calcul x = prix\n'))[0]).toMatch(/une colonne se lit dans un calcul/);
    expect(erreurs(avecType('    variable c = tableau croise de ventes par region et jour avec somme de prix\n    afficher c dont region est "Nord"\n'))[0]).toMatch(/tableau croisé/);
    expect(erreurs(avecType('    afficher joindre ventes et ventes par region\n'))[0]).toMatch(/les deux tableaux ont une colonne « prix »/);
    expect(erreurs(avecType('    afficher ventes avec colonne x = initiales de region\n'))[0]).toMatch(/initiales de/);
    expect(erreurs(avecType('    afficher ventes en remplissant les manquants de prix par "rien"\n'))[0]).toMatch(/type nombre/);
  });

  it('demande un type quand le fichier n’est pas là à la compilation', () => {
    expect(erreurs('programme :\n    variable t = lire tableau "absent.csv"\n    afficher nombre de t\n')[0]).toMatch(/donnez la forme de ses lignes avec un type/);
    expect(erreurs('programme :\n    variable c = "x.csv"\n    variable t = lire tableau c\n')[0]).toMatch(/n’est connu qu’à l’exécution/);
  });

  it('écrit le moteur des tableaux seulement si le programme s’en sert', () => {
    const sans = compiler('programme :\n    afficher 1\n');
    expect(genererProgramme(sans.application!, { nom: 'x', source: 'x.humalis' }).get('programme.mjs')).not.toMatch(/TableauHumalis/);
    const avec = compiler(avecType('    afficher nombre de ventes\n'));
    const code = genererProgramme(avec.application!, { nom: 'x', source: 'x.humalis' }).get('programme.mjs')!;
    expect(code).toMatch(/class TableauHumalis/);
    // Les valeurs du programme sont des paramètres, jamais collées dans le texte SQL.
    const filtre = compiler(avecType('    variable r = "Nord"\n    afficher nombre de (ventes dont region est egal a r)\n'));
    expect(genererProgramme(filtre.application!, { nom: 'x', source: 'x.humalis' }).get('programme.mjs')!).toMatch(/sql: 'SELECT \* FROM \{0\} WHERE \("region" IS NOT DISTINCT FROM \?\{0\}\)'/);
  });
});

describe('l’exemple de la zone (exemples/donnees/ventes.humalis)', () => {
  /** Lance l'exemple avec un moteur ; rend ce qu'il affiche et les fichiers qu'il écrit. */
  const lancerExemple = (moteur: 'repli' | 'duckdb') => {
    const parent = dossierDEssai('tableaux-exemple');
    mkdirSync(parent, { recursive: true });
    const dossier = mkdtempSync(join(parent, `${moteur}-`));
    try {
      const source = resolve(import.meta.dirname, '..', 'exemples', 'donnees');
      for (const f of ['ventes.humalis', 'ventes.csv', 'clients.csv']) cpSync(join(source, f), join(dossier, f));
      const r = compilerDansLeDossier(dossier, 'ventes.humalis');
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'ventes', source: 'ventes.humalis' }).get('programme.mjs')!);
      const env = { ...process.env, ...(moteur === 'repli' ? { HUMALIS_DONNEES: 'repli' } : { HUMALIS_DONNEES: '', HUMALIS_DUCKDB: DUCKDB }) };
      const lance = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', env });
      return { lance, fideles: JSON.parse(readFileSync(join(dossier, 'fideles-2026.json'), 'utf8')), bilan: readFileSync(join(dossier, 'bilan-2026.csv'), 'utf8') };
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  };

  it('tourne avec l’exécuteur de repli', () => {
    const { lance, fideles, bilan } = lancerExemple('repli');
    expect(lance.stderr).toBe('');
    expect(lance.status).toBe(0);
    expect(lance.stdout).toMatch(/^2\u202f000 ventes, 330 sans remise connue\n/);
    expect(fideles.length).toBeGreaterThan(100);
    expect(bilan.split('\n')[0]).toBe('region;chiffre;panier_moyen;combien');
  }, 60_000);

  it.skipIf(!DUCKDB)('affiche exactement la même chose avec DuckDB', () => {
    const repli = lancerExemple('repli');
    const duckdb = lancerExemple('duckdb');
    expect(duckdb.lance.stderr).toBe('');
    expect(duckdb.lance.stdout).toBe(repli.lance.stdout);
    expect(egaux(duckdb.fideles, repli.fideles)).toBe(true);
  }, 60_000);
});

/** Un programme décimal : liste, valeurs du programme, fichier au-delà des lignes lues à la compilation, écriture. */
const DECIMAUX = `type article :
    nom : texte
    prix : decimal

type montant :
    libelle : texte
    valeur : decimal

programme :
    variable l (liste de article) = [fiche avec nom "a" et prix (en decimal de "0,10"), fiche avec nom "b" et prix (en decimal de "0,20"), fiche avec nom "c" et prix (en decimal de "1234567890,123456789")]
    variable seuil (decimal) = 0,15
    variable t = en tableau de l
    afficher somme de t.prix
    afficher moyenne de t.prix
    afficher nombre de (t dont prix est superieur a seuil)
    afficher nombre de (t dont prix est egal a 0,1)
    afficher t avec colonne double = prix * 2 et colonne tiers = prix / 3
    ecrire t dans le fichier "t.csv"
    ecrire t dans le fichier "t.json"
    variable montants (tableau de montant) = lire tableau "montants.csv"
    afficher somme de montants.valeur
    afficher les 3 premiers de (trier montants par valeur decroissant)
    pour chaque m dans les 2 premiers de montants :
        afficher m.valeur
`;

/** 30 000 montants à une décimale, puis un à six : au-delà des lignes que la compilation lit. */
const MONTANTS = 'libelle;valeur\n' + Array.from({ length: 30_000 }, (_, i) => `m${i};${i % 7},${i % 10}`).join('\n') + '\ndernier;0,000001\n';

/** Un programme qui écrit CSV, JSON et JSON par lignes aux valeurs difficiles (guillemets, accents, 1e+23, vides). */
const FICHIERS = `type ligne :
    nom : texte
    n : nombre
    k : nombre entier
    ok : booleen
    jour : date
    prix : decimal

programme :
    variable l (liste de ligne) = [fiche avec nom "a;b \\"c\\"" et n 3 et k 12 et ok vrai et jour "2026-01-02" et prix (en decimal de "0,10"), fiche avec nom "é/\\\\ x" et n 0,1 et k -7 et ok faux et jour "2026-02-03" et prix (en decimal de "-0,05"), fiche avec nom "" et n 100000000000000000000000 et k 0 et ok vrai et jour "2026-03-04" et prix (en decimal de "12"), fiche avec nom " espace " et n -2,5 et k 5 et ok faux et jour "2026-04-05" et prix (en decimal de "1234,5")]
    variable t = en tableau de l
    ecrire t dans le fichier "t.csv"
    ecrire t dans le fichier "t.json"
    ecrire t dans le fichier "t.jsonl"
    variable vide = t dont k est superieur a 100
    ecrire vide dans le fichier "vide.json"
    ecrire vide dans le fichier "vide.csv"
    variable c = tableau croise de t par ok et jour avec somme de n
    ecrire c dans le fichier "croise.json"
    ecrire c dans le fichier "croise.csv"
`;
const NOMS_FICHIERS = ['t.csv', 't.json', 't.jsonl', 'vide.json', 'vide.csv', 'croise.json', 'croise.csv'];

/** Lance FICHIERS avec un moteur (ou le programme natif) ; rend le texte de chaque fichier écrit. */
function fichiersEcrits(moteur: 'repli' | 'duckdb' | 'c'): Record<string, string> {
  const parent = dossierDEssai('tableaux-fichiers');
  mkdirSync(parent, { recursive: true });
  const dossier = mkdtempSync(join(parent, `${moteur}-`));
  try {
    writeFileSync(join(dossier, 'f.humalis'), FICHIERS);
    if (moteur === 'c') {
      const programme = construireEnC(dossier, 'f.humalis');
      const lance = spawnSync(programme, [], { cwd: dossier, encoding: 'utf8' });
      expect(lance.stderr).toBe('');
    } else {
      const r = compilerDansLeDossier(dossier, 'f.humalis');
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'f', source: 'f.humalis' }).get('programme.mjs')!);
      const env = { ...process.env, ...(moteur === 'repli' ? { HUMALIS_DONNEES: 'repli' } : { HUMALIS_DONNEES: '', HUMALIS_DUCKDB: DUCKDB }) };
      const lance = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', env });
      expect(lance.stderr).toBe('');
    }
    return Object.fromEntries(NOMS_FICHIERS.map((f) => [f, readFileSync(join(dossier, f), 'utf8')]));
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe('les fichiers écrits sont les mêmes, octet pour octet, quel que soit le moteur', () => {
  it('le repli écrit le CSV et le JSON de Humalis (une ligne par objet en JSON)', () => {
    const f = fichiersEcrits('repli');
    expect(f['t.csv']).toBe('nom;n;k;ok;jour;prix\n"a;b ""c""";3;12;true;2026-01-02;0,1\né/\\\\ x;0,1;-7;false;2026-02-03;-0,05\n;1e+23;0;true;2026-03-04;12\n espace ;-2,5;5;false;2026-04-05;1234,5\n');
    expect(f['t.json']!.split('\n')[1]).toBe(' {"nom":"a;b \\"c\\"","n":3,"k":12,"ok":true,"jour":"2026-01-02","prix":"0.1"},');
    expect(f['vide.json']).toBe('[]\n');
    expect(f['vide.csv']).toBe('nom;n;k;ok;jour;prix\n');
  }, 60_000);

  it.skipIf(!DUCKDB)('DuckDB écrit exactement les mêmes fichiers', () => {
    expect(fichiersEcrits('duckdb')).toEqual(fichiersEcrits('repli'));
  }, 60_000);

  it.skipIf(!DUCKDB_C || !CC_PRESENT)('le programme natif écrit exactement les mêmes fichiers', () => {
    expect(fichiersEcrits('c')).toEqual(fichiersEcrits('repli'));
  }, 240_000);
});

describe('les colonnes décimales, exactes de bout en bout', () => {
  const avecDecimal = (corps: string) => `type vente :
    region : texte
    prix : decimal
    quantite : nombre entier
    poids : nombre

programme :
    variable ventes (tableau de vente) = lire tableau "ventes.csv"
${corps}`;

  it('accepte les calculs exacts : somme, moyenne, + - * /, comparaisons, conversions', () => {
    expect(erreurs(avecDecimal(`    variable lignes = ventes avec colonne total = (en decimal de quantite) * prix et colonne moitie = prix / 2 et colonne approche = en nombre de prix
    variable chers = trier (lignes dont prix est superieur a 10,5) par total decroissant
    variable suivi = chers avec colonne cumul = cumul de total et colonne lisse = moyenne glissante de prix sur 3 lignes
    variable bilan = resume de ventes :
        calcul chiffre = somme de prix
        calcul moyen = moyenne de prix
        calcul part = (somme de prix) / 2
        calcul plus_cher = maximum de prix
        regroupe par region
    afficher somme de ventes.prix
    afficher moyenne de ventes.prix
    afficher maximum de ventes.prix
    afficher ventes en remplissant les manquants de prix par 0
    afficher statistiques de ventes
    afficher tableau croise de ventes par region et quantite avec somme de prix
`))).toEqual([]);
  });

  it('refuse la médiane, l’écart type et le mélange avec un nombre, et dit comment convertir', () => {
    expect(erreurs(avecDecimal('    afficher mediane de ventes.prix\n'))[0]).toMatch(/décimale.*en nombre de/);
    expect(erreurs(avecDecimal('    variable b = resume de ventes :\n        calcul e = ecart type de prix\n'))[0]).toMatch(/décimale.*en nombre de/);
    expect(erreurs(avecDecimal('    afficher ventes avec colonne x = prix * poids\n'))[0]).toMatch(/ne mélange pas decimal et nombre/);
    expect(erreurs(avecDecimal('    variable b = resume de ventes :\n        calcul x = (somme de prix) / (somme de poids)\n'))[0]).toMatch(/ne mélange pas decimal et nombre/);
    expect(erreurs(avecDecimal('    afficher ventes avec colonne x = en decimal de poids\n'))[0]).toMatch(/« en decimal de » convertit un nombre entier/);
    expect(erreurs(avecDecimal('    afficher ventes avec colonne x = arrondi de prix\n'))[0]).toMatch(/arrondi de/);
  });

  const lancerDecimaux = (moteur: 'repli' | 'duckdb', source = DECIMAUX, montants = MONTANTS) => {
    const parent = dossierDEssai('tableaux-decimaux');
    mkdirSync(parent, { recursive: true });
    const dossier = mkdtempSync(join(parent, `${moteur}-`));
    try {
      writeFileSync(join(dossier, 'montants.csv'), montants);
      writeFileSync(join(dossier, 'decimaux.humalis'), source);
      const r = compilerDansLeDossier(dossier, 'decimaux.humalis');
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'decimaux', source: 'decimaux.humalis' }).get('programme.mjs')!);
      const env = { ...process.env, ...(moteur === 'repli' ? { HUMALIS_DONNEES: 'repli' } : { HUMALIS_DONNEES: '', HUMALIS_DUCKDB: DUCKDB }) };
      const lance = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', env });
      const lire = (f: string) => (existsSync(join(dossier, f)) ? readFileSync(join(dossier, f), 'utf8') : undefined);
      return { lance, csv: lire('t.csv'), json: lire('t.json') };
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  };

  // La somme exacte des 30 000 montants : chaque i % 7 + (i % 10) / 10, plus 0,000001.
  const somme = Array.from({ length: 30_000 }, (_, i) => (i % 7) * 10 + (i % 10)).reduce((a, b) => a + b, 0);
  const sommeAttendue = `${String(Math.floor(somme / 10)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${somme % 10}00001`;

  it('calcule exactement avec l’exécuteur de repli : liste, valeurs du programme, fichier, écriture', () => {
    const { lance, csv, json } = lancerDecimaux('repli');
    expect(lance.stderr).toBe('');
    const lignes = lance.stdout.split('\n');
    expect(lignes[0]).toBe('1 234 567 890,423456789');
    expect(lignes[1]).toBe('411 522 630,141152263');
    expect(lignes[2]).toBe('2');
    expect(lignes[3]).toBe('1');
    expect(lignes.slice(-3)).toEqual(['0', '1,1', '']);
    expect(lance.stdout).toContain('411 522 630,04115226300000000000'.replace(/0+$/, ''));
    expect(lance.stdout).toContain(sommeAttendue);
    expect(csv).toBe('nom;prix\na;0,1\nb;0,2\nc;1234567890,123456789\n');
    expect(JSON.parse(json!)).toEqual([{ nom: 'a', prix: '0.1' }, { nom: 'b', prix: '0.2' }, { nom: 'c', prix: '1234567890.123456789' }]);
  }, 60_000);

  it.skipIf(!DUCKDB)('rend exactement la même chose avec DuckDB', () => {
    const repli = lancerDecimaux('repli');
    const duckdb = lancerDecimaux('duckdb');
    expect(duckdb.lance.stderr).toBe('');
    expect(duckdb.lance.stdout).toBe(repli.lance.stdout);
    expect(duckdb.csv).toBe(repli.csv);
    expect(JSON.parse(duckdb.json!)).toEqual(JSON.parse(repli.json!));
  }, 60_000);

  it('dit quelle case n’est pas un décimal, avec les deux moteurs', () => {
    const source = 'type montant :\n    libelle : texte\n    valeur : decimal\n\nprogramme :\n    variable montants (tableau de montant) = lire tableau "montants.csv"\n    afficher somme de montants.valeur\n';
    for (const moteur of DUCKDB ? (['repli', 'duckdb'] as const) : (['repli'] as const)) {
      const { lance } = lancerDecimaux(moteur, source, 'libelle;valeur\na;1,5\nb;douze\n');
      expect(lance.status).toBe(1);
      expect(lance.stderr).toMatch(/le fichier « montants\.csv », à sa ligne 3, colonne « valeur » : « douze » n’est pas un nombre décimal/);
    }
  }, 60_000);
});

describe('« requete sql : », la porte de sortie vers DuckDB', () => {
  const SQL = `type bilan_region :
    region : texte
    chiffre : nombre
    combien : nombre entier

programme :
    variable ventes = lire tableau "ventes.csv"
    variable seuil = 100
    variable piege = "Nord' OR 1=1 --"
    variable en_sql (tableau de bilan_region) = requete sql :
        -- le même calcul que le résumé ci-dessous
        SELECT region, sum(quantite * prix) AS chiffre, count(*) AS combien
        FROM ventes
        WHERE prix > {seuil}
        GROUP BY region
        ORDER BY chiffre DESC
    variable en_phrases = resume de ventes dont prix est superieur a seuil :
        calcul chiffre = somme de quantite * prix
        calcul combien = nombre de ventes
        regroupe par region
    ecrire en_sql dans le fichier "r1.json"
    ecrire trier en_phrases par chiffre decroissant dans le fichier "r2.json"
    variable injection (tableau de bilan_region) = requete sql :
        SELECT region, 0.0 AS chiffre, count(*) AS combien FROM ventes WHERE region = {piege} GROUP BY region
    afficher nombre de injection
`;

  const lancerSql = (moteur: 'repli' | 'duckdb') => {
    const parent = dossierDEssai('tableaux-sql');
    mkdirSync(parent, { recursive: true });
    const dossier = mkdtempSync(join(parent, `${moteur}-`));
    try {
      cpSync(join(DONNEES, 'jeu', 'ventes.csv'), join(dossier, 'ventes.csv'));
      writeFileSync(join(dossier, 'sql.humalis'), SQL);
      const r = compilerDansLeDossier(dossier, 'sql.humalis');
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'sql', source: 'sql.humalis' }).get('programme.mjs')!);
      const env = { ...process.env, ...(moteur === 'repli' ? { HUMALIS_DONNEES: 'repli' } : { HUMALIS_DONNEES: '', HUMALIS_DUCKDB: DUCKDB }) };
      const lance = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', env });
      const lire = (f: string) => (existsSync(join(dossier, f)) ? JSON.parse(readFileSync(join(dossier, f), 'utf8')) : undefined);
      return { lance, sql: lire('r1.json'), phrases: lire('r2.json') };
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  };

  it.skipIf(!DUCKDB)('rend le résultat des phrases, et une valeur liée ne s’injecte pas', () => {
    const { lance, sql, phrases } = lancerSql('duckdb');
    expect(lance.stderr).toBe('');
    expect(sql.length).toBe(8);
    expect(egaux(sql, phrases)).toBe(true);
    // « Nord' OR 1=1 -- » est une valeur comparée telle quelle : aucune région ne s'appelle ainsi.
    expect(lance.stdout.trim()).toBe('0');
  }, 60_000);

  it('sans DuckDB, dit qu’il le faut, avec la ligne', () => {
    const { lance } = lancerSql('repli');
    expect(lance.status).toBe(1);
    expect(lance.stderr).toMatch(/« requete sql » demande DuckDB \(ligne 10\)/);
  }, 60_000);

  it('refuse à la compilation ce qui n’est pas une seule requête de lecture, ou une valeur collée dans le texte', () => {
    const avecSql = (...lignes: string[]) => avecType(['    variable b (tableau de vente) = requete sql :', ...lignes.map((l) => '        ' + l), '    afficher b', ''].join('\n'));
    expect(erreurs(avecSql('SELECT * FROM ventes'))).toEqual([]);
    expect(erreurs(avecSql('INSTALL httpfs'))[0]).toMatch(/commence par SELECT, WITH ou FROM \(et non INSTALL\)/);
    expect(erreurs(avecSql("ATTACH 'autre.db'"))[0]).toMatch(/et non ATTACH/);
    expect(erreurs(avecSql('SELECT * FROM ventes; DROP TABLE ventes'))[0]).toMatch(/une seule requête/);
    expect(erreurs(avecSql("SELECT * FROM ventes WHERE region = '{r}'"))[0]).toMatch(/entre apostrophes serait collée/);
    expect(erreurs(avecType('    variable b = requete sql :\n        SELECT * FROM ventes\n    afficher b\n'))[0]).toMatch(/le compilateur ne lit pas le SQL/);
  });
});

/** Construit un programme natif (C) dans le dossier, avec la bibliothèque de DuckDB ; rend le chemin du programme. */
function construireEnC(dossier: string, fichier: string): string {
  const r = compilerDansLeDossier(dossier, fichier);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  expect(verifierPourC(r.application!, fichier)).toEqual([]);
  const sortie = join(dossier, 'c');
  mkdirSync(sortie, { recursive: true });
  for (const [nom, contenu] of genererProgrammeC(r.application!, { nom: 'essai', source: fichier })) writeFileSync(join(sortie, nom), contenu);
  const m = spawnSync('make', [`DUCKDB_C=${DUCKDB_C}`, `CC=${process.env.CC || 'cc'}`], { cwd: sortie, encoding: 'utf8' });
  expect(m.status, m.stderr).toBe(0);
  // Le C produit se construit sans un avertissement.
  expect(m.stderr).not.toMatch(/warning|error/);
  return join(sortie, 'programme');
}

describe.skipIf(!DUCKDB_C || !CC_PRESENT)('le programme natif (C) sur DuckDB', () => {
  it.each(PROGRAMMES)('%s rend les résultats de pandas et de DuckDB', (nom) => {
    const attendu = JSON.parse(readFileSync(join(DONNEES, 'attendus', `${nom}.json`), 'utf8'));
    const parent = dossierDEssai('tableaux-c');
    mkdirSync(parent, { recursive: true });
    const dossier = mkdtempSync(join(parent, `${nom}-`));
    try {
      cpSync(join(DONNEES, 'jeu'), dossier, { recursive: true });
      cpSync(join(DONNEES, 'programmes', `${nom}.humalis`), join(dossier, `${nom}.humalis`));
      const programme = construireEnC(dossier, `${nom}.humalis`);
      const lance = spawnSync(programme, [], { cwd: dossier, encoding: 'utf8' });
      expect(lance.stderr).toBe('');
      expect(lance.status).toBe(0);
      const sorties = readdirSync(dossier).filter((f) => /^r\d+\.json$/.test(f)).sort((a, b) => parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10));
      const obtenu = sorties.length
        ? { lignes: sorties.flatMap((f) => { const v = JSON.parse(readFileSync(join(dossier, f), 'utf8')); return Array.isArray(v) ? v : [v]; }) }
        : { valeur: JSON.parse(lance.stdout.trim()) };
      expect(egaux(obtenu, attendu)).toBe(true);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 240_000);

  it.skipIf(!DUCKDB)('l’exemple de la zone affiche exactement ce qu’affiche le programme Node', () => {
    const parent = dossierDEssai('tableaux-c');
    mkdirSync(parent, { recursive: true });
    const dossier = mkdtempSync(join(parent, 'exemple-'));
    try {
      const source = resolve(import.meta.dirname, '..', 'exemples', 'donnees');
      for (const f of ['ventes.humalis', 'ventes.csv', 'clients.csv']) cpSync(join(source, f), join(dossier, f));
      const programme = construireEnC(dossier, 'ventes.humalis');
      const c = spawnSync(programme, [], { cwd: dossier, encoding: 'utf8' });
      const r = compilerDansLeDossier(dossier, 'ventes.humalis');
      writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'ventes', source: 'ventes.humalis' }).get('programme.mjs')!);
      const node = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', env: { ...process.env, HUMALIS_DONNEES: '', HUMALIS_DUCKDB: DUCKDB } });
      expect(c.stderr).toBe('');
      expect(c.stdout).toBe(node.stdout);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 240_000);

  it.skipIf(!DUCKDB)('les décimaux (liste, valeurs du programme, fichier, écriture) : exactement comme le programme Node', () => {
    const parent = dossierDEssai('tableaux-c');
    mkdirSync(parent, { recursive: true });
    const dossier = mkdtempSync(join(parent, 'decimaux-'));
    try {
      writeFileSync(join(dossier, 'montants.csv'), MONTANTS);
      writeFileSync(join(dossier, 'decimaux.humalis'), DECIMAUX);
      const programme = construireEnC(dossier, 'decimaux.humalis');
      const c = spawnSync(programme, [], { cwd: dossier, encoding: 'utf8' });
      const csvC = readFileSync(join(dossier, 't.csv'), 'utf8');
      const jsonC = JSON.parse(readFileSync(join(dossier, 't.json'), 'utf8'));
      const r = compilerDansLeDossier(dossier, 'decimaux.humalis');
      writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'decimaux', source: 'decimaux.humalis' }).get('programme.mjs')!);
      const node = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', env: { ...process.env, HUMALIS_DONNEES: '', HUMALIS_DUCKDB: DUCKDB } });
      expect(c.stderr).toBe('');
      expect(c.stdout).toBe(node.stdout);
      expect(csvC).toBe(readFileSync(join(dossier, 't.csv'), 'utf8'));
      expect(jsonC).toEqual(JSON.parse(readFileSync(join(dossier, 't.json'), 'utf8')));
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 240_000);

  it('refuse les tableaux avec --wasm, avec la ligne', () => {
    const r = compiler(avecType('    afficher nombre de ventes\n'));
    expect(verifierPourC(r.application!, 'x.humalis', { wasm: true })[0]?.message).toMatch(/demandent DuckDB, dans un programme natif/);
  });
});

describe('la construction du programme natif qui lit des tableaux', () => {
  it('le LISEZMOI donne la commande cc complète : humalis-tableaux.c, l’en-tête et la bibliothèque de DuckDB', () => {
    const r = compiler(avecType('    afficher nombre de ventes\n'));
    const lisezmoi = genererProgrammeC(r.application!, { nom: 'x', source: 'x.humalis' }).get('LISEZMOI.md')!;
    expect(lisezmoi).toContain('cc -O2 -std=c11 -ffp-contract=off -pthread -I/dossier/de/duckdb -o programme programme.c humalis.c humalis-tableaux.c');
    expect(lisezmoi).toContain('-L/dossier/de/duckdb -lduckdb -Wl,-rpath,/dossier/de/duckdb');
  });

  const cli = new URL('../dist/cli.js', import.meta.url).pathname;
  const compilerNatif = (env: Record<string, string | undefined>) => {
    const parent = dossierDEssai('tableaux-commande');
    mkdirSync(parent, { recursive: true });
    const dossier = mkdtempSync(join(parent, 'natif-'));
    try {
      writeFileSync(join(dossier, 'f.humalis'), FICHIERS);
      const fini = spawnSync(process.execPath, [cli, 'compile', 'f.humalis', '--cible', 'programme', '--natif', '--sortie', 'sortie'], { cwd: dossier, encoding: 'utf8', env: { ...process.env, HUMALIS_DUCKDB_C: '', DUCKDB_C: '', ...env } });
      const lance = fini.status === 0 ? spawnSync(join(dossier, 'sortie', 'programme'), [], { cwd: dossier, encoding: 'utf8' }) : undefined;
      return { fini, lance, ecrit: existsSync(join(dossier, 't.json')) };
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  };

  it.skipIf(!existsSync(cli))('sans la bibliothèque C de DuckDB, la commande dit laquelle manque et comment la donner', () => {
    const { fini } = compilerNatif({});
    expect(fini.status).toBe(1);
    expect(fini.stderr).toMatch(/il se lie à la bibliothèque C de DuckDB \(duckdb\.h et libduckdb\), introuvable dans « .*sortie\/duckdb »/);
    expect(fini.stderr).toMatch(/HUMALIS_DUCKDB_C/);
    expect(fini.stderr).not.toMatch(/utiliser bibliotheque/);
  }, 120_000);

  it.skipIf(!existsSync(cli) || !DUCKDB_C || !CC_PRESENT)('avec HUMALIS_DUCKDB_C, la commande construit le programme, qui tourne', () => {
    const { fini, lance, ecrit } = compilerNatif({ HUMALIS_DUCKDB_C: DUCKDB_C });
    expect(fini.stderr).toMatch(/Pour le lancer/);
    expect(fini.status).toBe(0);
    expect(lance!.stderr).toBe('');
    expect(ecrit).toBe(true);
  }, 240_000);
});
