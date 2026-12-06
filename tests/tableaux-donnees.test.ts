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
  if (nom === 'parquet' && moteur === 'repli') {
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

  it('refuse les tableaux avec --wasm, avec la ligne', () => {
    const r = compiler(avecType('    afficher nombre de ventes\n'));
    expect(verifierPourC(r.application!, 'x.humalis', { wasm: true })[0]?.message).toMatch(/demandent DuckDB, dans un programme natif/);
  });
});
