/**
 * Essais d'attaque de la zone « données » (revue 4.1.0).
 * Chaque bloc prouve un défaut avant correction, puis la fermeture de la classe de défauts et les cas sains voisins.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { compilerProjet } from '../../src/fichiers.js';
import { compiler } from '../../src/compilateur.js';
import { genererProgramme } from '../../src/cibles/programme/projet.js';
import { genererProgrammeC } from '../../src/cibles/c/projet.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { TABLEAUX_SWIFT } from '../../src/cibles/apple/tableaux.js';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { tableauxJs } from '../../src/cibles/moteur/tableaux.js';
import { donneesDesTableaux } from '../../src/donnees/fichiers-pages.js';
import { schemaParquet } from '../../src/donnees/schema.js';

function dansDossierTemporaire(fn: (racine: string) => void): void {
  const racine = mkdtempSync(join(tmpdir(), 'humalis-revue-donnees-'));
  try {
    fn(racine);
  } finally {
    rmSync(racine, { recursive: true, force: true });
  }
}

describe('Revue 4.1.0 — Données : attaques', () => {
  it('Constat 1 : donneesDesTableaux refuse un lien symbolique (fichier ou dossier) et une traversée avec antislashs hors du projet', () => {
    dansDossierTemporaire((racine) => {
      const exterieur = join(racine, 'exterieur');
      const projet = join(racine, 'projet');
      mkdirSync(exterieur, { recursive: true });
      mkdirSync(join(projet, 'sous'), { recursive: true });
      writeFileSync(join(exterieur, 'secret.csv'), 'cle\nTOP_SECRET\n');
      writeFileSync(join(projet, 'sain.csv'), 'a\n1\n');
      writeFileSync(join(projet, 'sous', 'ok.csv'), 'b\n2\n');
      symlinkSync(join(exterieur, 'secret.csv'), join(projet, 'fuite.csv'));
      symlinkSync(exterieur, join(projet, 'lien-dossier'));

      const riLien = [
        { op: 'lire', ligne: 1, chemin: { type: 'texte', parties: [{ texte: 'fuite.csv' }] } },
        { op: 'lire', ligne: 2, chemin: { type: 'texte', parties: [{ texte: 'lien-dossier/secret.csv' }] } },
        { op: 'lire', ligne: 3, chemin: { type: 'texte', parties: [{ texte: 'sain.csv' }] } },
        { op: 'lire', ligne: 4, chemin: { type: 'texte', parties: [{ texte: 'sous/ok.csv' }] } },
      ];
      const resLien = donneesDesTableaux(riLien, projet);
      expect(resLien.fichiers.has('fuite.csv')).toBe(false);
      expect(resLien.fichiers.has('lien-dossier/secret.csv')).toBe(false);
      expect(resLien.erreurs.length).toBe(2);
      expect(resLien.fichiers.has('sain.csv')).toBe(true);
      expect(resLien.fichiers.has('sous/ok.csv')).toBe(true);

      const riTravers = [
        { op: 'lire', ligne: 5, chemin: { type: 'texte', parties: [{ texte: 'sous\\..\\..\\exterieur\\secret.csv' }] } },
      ];
      const resTravers = donneesDesTableaux(riTravers, projet);
      expect(resTravers.fichiers.size).toBe(0);
      expect(resTravers.erreurs.length).toBe(1);
    });
  });

  it('Constat 2 : schemaParquet borne la taille annoncée, la profondeur Thrift et les boucles de saut', () => {
    const creerParquet = (meta: Uint8Array, longueurAnnoncee?: number): Uint8Array => {
      const sortie = new Uint8Array(meta.length + 8);
      sortie.set(meta, 0);
      const v = new DataView(sortie.buffer);
      v.setUint32(meta.length, longueurAnnoncee ?? meta.length, true);
      sortie.set([0x50, 0x41, 0x52, 0x31], meta.length + 4); // PAR1
      return sortie;
    };

    // 1. Taille > 16 Mio (2 Gio) : ne doit pas renvoyer { manque: 2 Gio }.
    expect(() => schemaParquet(creerParquet(new Uint8Array(16), 0x7fffffff))).toThrow(/taille|Parquet/i);

    // 2. Taille avec bit 31 à 1 (0xffffffff = -1 signé) : ne doit pas lire un intervalle négatif.
    expect(() => schemaParquet(creerParquet(new Uint8Array(16), 0xffffffff))).toThrow(/taille|Parquet/i);

    // 3. Liste Thrift de booléens à 0 octet annoncée à 100 millions avant un schéma valide.
    // Champ 1 (delta=1, type=9 liste) : 0x19 ; entête liste (n=15, elem=1 bool) : 0xf1 ; varint(100_000_000) = [0x80, 0xc2, 0xd7, 0x2f]
    // Champ 2 (delta=1, type=9 liste) : 0x19 ; entête liste (n=2, elem=12 struct) : 0x2c
    //   Elem 0 (racine "r", num_children=1): nom(4,8)=0x48 + 1 + 'r' ; num_children(5-4=1,5)=0x15 + zigzag(1)=0x02 ; fin=0x00
    //   Elem 1 ("x", INT64=2): type(1,5)=0x15 + zigzag(2)=0x04 ; nom(4-1=3,8)=0x38 + 1 + 'x' ; fin=0x00
    // Fin FileMetaData : 0x00
    const metaBoucle = new Uint8Array([
      0x19, 0xf1, 0x80, 0xc2, 0xd7, 0x2f,
      0x19, 0x2c,
      0x48, 0x01, 0x72, 0x15, 0x02, 0x00,
      0x15, 0x04, 0x38, 0x01, 0x78, 0x00,
      0x00,
    ]);
    const debutBoucle = performance.now();
    expect(() => schemaParquet(creerParquet(metaBoucle))).toThrow(/Parquet/i);
    expect(performance.now() - debutBoucle).toBeLessThan(100);

    // 4. Profondeur excessive de structures imbriquées : pas de RangeError (débordement de pile).
    const profondeur = 12_000;
    const metaProfonde = new Uint8Array(profondeur * 2);
    for (let i = 0; i < profondeur; i++) metaProfonde[i] = 0x1c;
    let erreurProfonde: unknown;
    try {
      schemaParquet(creerParquet(metaProfonde));
    } catch (e) {
      erreurProfonde = e;
    }
    expect(erreurProfonde).toBeInstanceOf(Error);
    expect(erreurProfonde).not.toBeInstanceOf(RangeError);

    // Cas sain voisin : un schéma minimal valide reste lu normalement.
    const metaSain = new Uint8Array([
      0x29, 0x2c,
      0x48, 0x01, 0x72, 0x15, 0x02, 0x00,
      0x15, 0x04, 0x38, 0x01, 0x78, 0x00,
      0x00,
    ]);
    expect(schemaParquet(creerParquet(metaSain))).toEqual({
      format: 'parquet',
      colonnes: [{ nom: 'x', type: 'entier' }],
    });
  });

  it('Constat 3 : l’export CSV neutralise les formules de tableur (=, +, -, @, tab) sans altérer les nombres négatifs', () => {
    dansDossierTemporaire((dossier) => {
      const source = `type entree :
    nom : texte
    prix : decimal

programme :
    variable t (tableau de entree) = lire tableau "entree.csv"
    ecrire t dans le fichier "sortie.csv"
`;
      const entree = [
        'nom;prix',
        '"=CMD|\'/C calc\'!A0";-5',
        '+1+1;-0,25',
        '-2+3;12',
        '@SUM(1,1);0',
        '"\t=1+1";1,5',
        'client normal;-3,5',
        '',
      ].join('\n');
      const principal = join(dossier, 'essai.humalis');
      writeFileSync(principal, source);
      writeFileSync(join(dossier, 'entree.csv'), entree);
      const r = compilerProjet(principal, (c) => (existsSync(c) && statSync(c).isFile() ? readFileSync(c, 'utf8') : undefined), source, {
        lireMorceau: (c) => (existsSync(c) ? { octets: new Uint8Array(readFileSync(c)), complet: true } : undefined),
      });
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'essai', source: 'essai.humalis' }).get('programme.mjs')!);

      let sortieRef = '';
      for (const envExtra of [{ HUMALIS_DONNEES: 'repli' }, { HUMALIS_DONNEES: '' }]) {
        const lance = spawnSync(process.execPath, ['programme.mjs'], {
          cwd: dossier,
          encoding: 'utf8',
          env: { ...process.env, ...envExtra },
        });
        expect(lance.status, lance.stderr).toBe(0);
        const sortie = readFileSync(join(dossier, 'sortie.csv'), 'utf8');
        if (!sortieRef) sortieRef = sortie;
        const lignes = sortie.trimEnd().split('\n').slice(1);
        expect(lignes[0]).toBe("'=CMD|'/C calc'!A0;-5");
        expect(lignes[1]).toBe("'+1+1;-0,25");
        expect(lignes[2]).toBe("'-2+3;12");
        expect(lignes[3]).toBe("'@SUM(1,1);0");
        expect(lignes[4]).toBe("'\t=1+1;1,5");
        expect(lignes[5]).toBe('client normal;-3,5');
      }

      const duckdbC = process.env.HUMALIS_DUCKDB_C;
      expect(Boolean(duckdbC && existsSync(duckdbC))).toBe(true);
      const dossierC = join(dossier, 'c');
      mkdirSync(dossierC, { recursive: true });
      for (const [nom, contenu] of genererProgrammeC(r.application!, { nom: 'essai', source: 'essai.humalis' })) writeFileSync(join(dossierC, nom), contenu);
      const m = spawnSync('make', [`DUCKDB_C=${duckdbC}`, `CC=${process.env.CC || 'cc'}`], { cwd: dossierC, encoding: 'utf8' });
      expect(m.status, m.stderr).toBe(0);
      const execC = spawnSync(join(dossierC, 'programme'), [], { cwd: dossier, encoding: 'utf8' });
      expect(execC.status, execC.stderr).toBe(0);
      const sortieC = readFileSync(join(dossier, 'sortie.csv'), 'utf8');
      expect(sortieC).toBe(sortieRef);
    });
  }, 60_000);

  it('Suite Constat 3 : téléphones et nombres textuels inchangés, formules et scalaires Swift protégés (Node repli, DuckDB, C, Swift)', () => {
    dansDossierTemporaire((dossier) => {
      const source = `type entree :
    nom : texte
    prix : nombre

programme :
    variable t (tableau de entree) = lire tableau "entree.json"
    ecrire t dans le fichier "sortie.csv"
`;
      const lignesEntree = [
        // Inchangés : téléphones, nombres en texte, tiret seul, vrais nombres
        { nom: '+33 6 12 34 56 78', prix: -5 },
        { nom: '+33 (0)6-12-34', prix: -5.2 },
        { nom: '-5', prix: 0 },
        { nom: '-5,2', prix: 12 },
        { nom: '-', prix: -0.25 },
        { nom: '+33\u00a06\u202f12\u200934', prix: 13 },
        // Protégés : formules et débuts composés (tab, CR, CRLF, accent combinant, + puis saut de ligne + formule)
        { nom: '=1+1', prix: 1 },
        { nom: '@SUM(A1)', prix: 2 },
        { nom: '+1+1', prix: 3 },
        { nom: '-A1', prix: 4 },
        { nom: "+CMD|' /C calc'!A0", prix: 5 },
        { nom: '-2+3', prix: 6 },
        { nom: '\t=1+1', prix: 7 },
        { nom: '\r=1+1', prix: 8 },
        { nom: '\r\n=1+1', prix: 9 },
        { nom: '=\u03011+1', prix: 10 },
        { nom: '+336\n=1+1', prix: 11 },
      ];
      const principal = join(dossier, 'essai.humalis');
      writeFileSync(principal, source);
      writeFileSync(join(dossier, 'entree.json'), JSON.stringify(lignesEntree));
      const r = compilerProjet(principal, (c) => (existsSync(c) && statSync(c).isFile() ? readFileSync(c, 'utf8') : undefined), source, {
        lireMorceau: (c) => (existsSync(c) ? { octets: new Uint8Array(readFileSync(c)), complet: true } : undefined),
      });
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'essai', source: 'essai.humalis' }).get('programme.mjs')!);

      const attendu = [
        'nom;prix',
        '+33 6 12 34 56 78;-5',
        '+33 (0)6-12-34;-5,2',
        '-5;0',
        '-5,2;12',
        '-;-0,25',
        '+33\u00a06\u202f12\u200934;13',
        "'=1+1;1",
        "'@SUM(A1);2",
        "'+1+1;3",
        "'-A1;4",
        "'+CMD|' /C calc'!A0;5",
        "'-2+3;6",
        "'\t=1+1;7",
        '"\'\r=1+1";8',
        '"\'\r\n=1+1";9',
        "'=\u03011+1;10",
        '"\'+336\n=1+1";11',
        '',
      ].join('\n');

      // 1. Node repli et Node DuckDB
      let sortieRef = '';
      for (const envExtra of [{ HUMALIS_DONNEES: 'repli' }, { HUMALIS_DONNEES: '' }]) {
        const lance = spawnSync(process.execPath, ['programme.mjs'], {
          cwd: dossier,
          encoding: 'utf8',
          env: { ...process.env, ...envExtra },
        });
        expect(lance.status, lance.stderr).toBe(0);
        const sortie = readFileSync(join(dossier, 'sortie.csv'), 'utf8');
        expect(sortie).toBe(attendu);
        if (!sortieRef) sortieRef = sortie;
      }

      // 2. Programme natif C (DUCKDB_C)
      const duckdbC = process.env.HUMALIS_DUCKDB_C;
      expect(Boolean(duckdbC && existsSync(duckdbC))).toBe(true);
      const dossierC = join(dossier, 'c');
      mkdirSync(dossierC, { recursive: true });
      for (const [nom, contenu] of genererProgrammeC(r.application!, { nom: 'essai', source: 'essai.humalis' })) writeFileSync(join(dossierC, nom), contenu);
      const m = spawnSync('make', [`DUCKDB_C=${duckdbC}`, `CC=${process.env.CC || 'cc'}`], { cwd: dossierC, encoding: 'utf8' });
      expect(m.status, m.stderr).toBe(0);
      const execC = spawnSync(join(dossierC, 'programme'), [], { cwd: dossier, encoding: 'utf8' });
      expect(execC.status, execC.stderr).toBe(0);
      expect(readFileSync(join(dossier, 'sortie.csv'), 'utf8')).toBe(sortieRef);

      // 3. Moteur Swift (Apple)
      expect(spawnSync('swiftc', ['--version'], { encoding: 'utf8' }).status).toBe(0);
      const dossierSwift = join(dossier, 'swift');
      mkdirSync(dossierSwift, { recursive: true });
      const projetApple = genererProjetApple(compiler('page "accueil" :\n    titre "A"\n').application!, { nom: 'Essai', source: 'e.humalis' }).fichiers;
      for (const [chemin, contenu] of projetApple) if (/\/Humalis\/(Valeurs|Formats)\.swift$/.test(chemin)) writeFileSync(join(dossierSwift, chemin.split('/').pop()!), contenu);
      writeFileSync(join(dossierSwift, 'Tableaux.swift'), TABLEAUX_SWIFT);
      writeFileSync(join(dossierSwift, 'main.swift'), `import Foundation
let d = DonneesTableauHumalis(
    plan: ["op": "lire", "colonnes": [["nom", "texte"], ["prix", "nombre"]], "format": "json"],
    valeurs: [.texte("entree.json")]
)
try d.ecrire("sortie-swift.csv")
`);
      const compilSwift = spawnSync('swiftc', ['-swift-version', '6', '-O', 'Valeurs.swift', 'Formats.swift', 'Tableaux.swift', 'main.swift', '-o', 'essai-swift'], { cwd: dossierSwift, encoding: 'utf8', timeout: 600_000 });
      expect(compilSwift.stderr).toBe('');
      expect(compilSwift.status).toBe(0);
      const execSwift = spawnSync(join(dossierSwift, 'essai-swift'), [], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      expect(execSwift.stderr).toBe('');
      expect(execSwift.status).toBe(0);
      expect(readFileSync(join(dossier, 'sortie-swift.csv'), 'utf8')).toBe(sortieRef);
    });
  }, 600_000);

  it('Constat 4 : le fichier nommé et lui seul, adresses http/s3, accès fichiers en requete sql, lecture partielle web et repli mobile', async () => {
    // 1. « requete sql : » refuse read_csv, read_parquet, glob, WITH ... COPY/DELETE, et scan par chaîne.
    dansDossierTemporaire((dossier) => {
      const principal = join(dossier, 'essai.humalis');
      writeFileSync(join(dossier, 'ventes.csv'), 'nom;prix\na;1\n');
      for (const sqlInterdit of [
        'SELECT nom, 1.0 AS prix FROM read_csv(\'/etc/passwd\')',
        'FROM read_parquet(\'https://127.0.0.1:9999/evil.parquet\')',
        'SELECT file AS nom, 1.0 AS prix FROM glob(\'*.csv\')',
        'SELECT * FROM \'ventes.csv\'',
        'SELECT * FROM "read_csv"(\'ventes.csv\')',
        'SELECT * FROM "dossier/ventes.csv"',
        'SELECT * FROM ventes, \'ventes.csv\'',
        'SELECT * FROM ventes JOIN \'ventes.csv\' USING (nom)',
        'SELECT * FROM query(\'SELECT 1\')',
        'SELECT * FROM (FROM /* caché */ \'ventes.csv\')',
        'SELECT name AS nom, 1.0 AS prix FROM duckdb_settings()',
      ]) {
        const src = `type vente :\n    nom : texte\n    prix : nombre\n\nprogramme :\n    variable ventes (tableau de vente) = lire tableau "ventes.csv"\n    variable r (tableau de vente) = requete sql :\n        ${sqlInterdit}\n    afficher nombre de r\n`;
        const r = compilerProjet(principal, (c) => (existsSync(c) && statSync(c).isFile() ? readFileSync(c, 'utf8') : undefined), src, {
          lireMorceau: (c) => (existsSync(c) ? { octets: new Uint8Array(readFileSync(c)), complet: true } : undefined),
        });
        expect(r.diagnostics.some((d) => d.gravite === 'erreur'), `SQL accepté à tort : ${sqlInterdit}`).toBe(true);
      }

      // Cas sain voisin : SELECT avec EXTRACT(... FROM ...) / TRIM(... FROM ...) reste accepté.
      const srcSain = `type vente :\n    nom : texte\n    prix : nombre\n\nprogramme :\n    variable ventes (tableau de vente) = lire tableau "ventes.csv"\n    variable r (tableau de vente) = requete sql :\n        SELECT TRIM(' ' FROM nom) AS nom, EXTRACT(YEAR FROM DATE '2026-01-01') + prix AS prix FROM ventes\n    afficher nombre de r\n`;
      const rSain = compilerProjet(principal, (c) => (existsSync(c) && statSync(c).isFile() ? readFileSync(c, 'utf8') : undefined), srcSain, {
        lireMorceau: (c) => (existsSync(c) ? { octets: new Uint8Array(readFileSync(c)), complet: true } : undefined),
      });
      expect(rSain.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    });

    // 2. Exécution Node (repli, DuckDB) et C : le fichier nommé, lui seul, est lu (« ventes [2026].csv » lisait « ventes 2.csv »,
    // « *.csv » tout le dossier) ; une adresse n'est jamais ouverte.
    dansDossierTemporaire((dossier) => {
      const duckdbC = process.env.HUMALIS_DUCKDB_C;
      expect(Boolean(duckdbC && existsSync(duckdbC))).toBe(true);
      const noms = ['*.csv', 'ventes [2026].csv', 'prix ?.csv', 'été « 1 ».csv'];
      noms.forEach((nom, i) => writeFileSync(join(dossier, nom), `nom;prix\n${['etoile', 'crochets', 'question', 'accents'][i]};1\n`));
      writeFileSync(join(dossier, 'ventes 2.csv'), 'nom;prix\nautre;2\n');
      writeFileSync(join(dossier, 'prix 9.csv'), 'nom;prix\nautre;2\n');
      const jouer = (chemin: string) => {
        const source = `type vente :\n    nom : texte\n    prix : nombre\n\nprogramme :\n    variable c = ${JSON.stringify(chemin)}\n    variable t (tableau de vente) = lire tableau c\n    pour chaque v dans t :\n        afficher v.nom\n`;
        const principal = join(dossier, 'glob.humalis');
        writeFileSync(principal, source);
        const r = compilerProjet(principal, (c) => (existsSync(c) && statSync(c).isFile() ? readFileSync(c, 'utf8') : undefined), source);
        expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
        writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'glob', source: 'glob.humalis' }).get('programme.mjs')!);
        const dossierC = mkdtempSync(join(dossier, 'c-'));
        for (const [nom, contenu] of genererProgrammeC(r.application!, { nom: 'glob', source: 'glob.humalis' })) writeFileSync(join(dossierC, nom), contenu);
        const m = spawnSync('make', [`DUCKDB_C=${duckdbC}`, `CC=${process.env.CC || 'cc'}`], { cwd: dossierC, encoding: 'utf8' });
        expect(m.status, m.stderr).toBe(0);
        return [
          ...['repli', ''].map((HUMALIS_DONNEES) => spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', env: { ...process.env, HUMALIS_DONNEES } })),
          spawnSync(join(dossierC, 'programme'), [], { cwd: dossier, encoding: 'utf8' }),
        ];
      };
      noms.forEach((nom, i) => {
        for (const r of jouer(nom)) expect(r.stdout.trim(), `${nom} ${r.stderr}`).toBe(['etoile', 'crochets', 'question', 'accents'][i]);
      });
      for (const r of jouer('https://127.0.0.1:9999/a.csv')) {
        expect(r.status).not.toBe(0);
        expect(r.stderr).toMatch(/est une adresse/);
      }
    });

    // 2 bis. Une requête qui écrirait échoue dans DuckDB, sans rien écrire ; le SQL ordinaire passe (replace, une colonne « load »…).
    dansDossierTemporaire((dossier) => {
      writeFileSync(join(dossier, 'ventes.csv'), 'nom;prix;load\nParis;10;3\nLyon;20;4\n');
      const jouer = (sql: string) => {
        const source = `type vente :\n    nom : texte\n    prix : nombre\n    load : nombre\n\ntype rendu :\n    nom : texte\n    prix : nombre\n\nprogramme :\n    variable ventes (tableau de vente) = lire tableau "ventes.csv"\n    variable r (tableau de rendu) = requete sql :\n        ${sql}\n    pour chaque v dans r :\n        afficher "{v.nom} {v.prix}"\n`;
        const principal = join(dossier, 'sql.humalis');
        writeFileSync(principal, source);
        const r = compilerProjet(principal, (c) => (existsSync(c) && statSync(c).isFile() ? readFileSync(c, 'utf8') : undefined), source, { lireMorceau: (c) => (existsSync(c) ? { octets: new Uint8Array(readFileSync(c)), complet: true } : undefined) });
        expect(r.diagnostics.filter((d) => d.gravite === 'erreur'), sql).toEqual([]);
        writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'sql', source: 'sql.humalis' }).get('programme.mjs')!);
        return spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', env: { ...process.env, HUMALIS_DONNEES: '' } });
      };
      for (const sql of ["WITH x AS (SELECT * FROM ventes) COPY x TO 'fuite.csv'", 'WITH x AS (SELECT 1) DELETE FROM ventes', "WITH x AS (SELECT 1) INSERT INTO ventes VALUES ('a', 1, 1)"]) expect(jouer(sql).status, sql).not.toBe(0);
      expect(existsSync(join(dossier, 'fuite.csv'))).toBe(false);
      for (const [sql, attendu] of [
        ["SELECT replace(nom, 'Paris', 'Lille') AS nom, prix FROM ventes ORDER BY prix LIMIT 1", 'Lille 10'],
        ['SELECT nom, load AS prix FROM ventes ORDER BY load DESC LIMIT 1', 'Lyon 4'],
        ["SELECT nom, prix FROM ventes WHERE nom IS DISTINCT FROM 'Paris'", 'Lyon 20'],
        ["SELECT nom, prix FROM ventes WHERE nom IS NOT DISTINCT FROM 'Paris'", 'Paris 10'],
        ['SELECT * EXCLUDE (load) REPLACE (prix * 2 AS prix) FROM ventes ORDER BY prix LIMIT 1', 'Paris 20'],
        ["SELECT nom, prix FROM ventes WHERE nom IN ('COPY', 'SET x', 'read_csv(1)', 'Lyon') -- FROM 'x.csv'", 'Lyon 20'],
        ["SELECT TRIM('P' FROM nom) AS nom, prix /* FROM 'x.csv' */ FROM ventes ORDER BY prix LIMIT 1", 'aris 10'],
      ] as const) {
        const r = jouer(sql);
        expect(r.stdout.trim(), `${sql} ${r.stderr}`).toBe(attendu);
      }
    });

    // 3. Page web : premiereLigneHumalis ne lit que les premiers 64 Kio d'un fichier choisi via slice().
    const debutScript = tableauxJs({ duckdb: false });
    expect(debutScript).toContain('brut.slice(0, 65536).text()');

    // 4. Apple et Android : cheminTableauHumalis ne renvoie jamais un chemin arbitraire brut s'il est absent du paquet.
    dansDossierTemporaire((dossier) => {
      const source = `type vente :\n    nom : texte\n\npage "accueil" :\n    calcul t (tableau de vente) = lire tableau "absent.csv"\n    tableau t par 10\n`;
      const principal = join(dossier, 'app.humalis');
      writeFileSync(principal, source);
      const r = compilerProjet(principal, (c) => (existsSync(c) && statSync(c).isFile() ? readFileSync(c, 'utf8') : undefined), source);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const { fichiers: apple } = genererProjetApple(r.application!, { nom: 'essai', source: 'app.humalis' });
      const swift = [...apple.entries()].find(([k]) => k.endsWith('/TableauxPages.swift'))?.[1] ?? '';
      expect(swift).toContain('func cheminTableauHumalis');
      expect(swift).toContain('throw NSError(domain: "Humalis"');
      const { fichiers: android } = genererProjetAndroid(r.application!, { nom: 'essai', source: 'app.humalis' });
      const kotlin = [...android.entries()].find(([k]) => k.endsWith('/TableauxPages.kt'))?.[1] ?? '';
      expect(kotlin).toContain('fun cheminTableauHumalis');
      expect(kotlin).toContain('throw IllegalArgumentException');
    });
  }, 60_000);

  it('Constat 5 : commentaire -- final en requete sql et divergence repli vs DuckDB (date invalide, guillemet ouvert, entier 1e30)', () => {
    // 1. requete sql avec commentaire -- final : doit réussir dans DuckDB Node et C.
    dansDossierTemporaire((dossier) => {
      writeFileSync(join(dossier, 'ventes.csv'), 'nom;prix\na;2\n');
      const source = `type vente :\n    nom : texte\n    prix : nombre\n\nprogramme :\n    variable ventes (tableau de vente) = lire tableau "ventes.csv"\n    variable r (tableau de vente) = requete sql :\n        SELECT nom, prix FROM ventes -- fin sans saut de ligne\n    afficher nombre de r\n`;
      const principal = join(dossier, 'sql-com.humalis');
      writeFileSync(principal, source);
      const r = compilerProjet(principal, (c) => (existsSync(c) && statSync(c).isFile() ? readFileSync(c, 'utf8') : undefined), source, {
        lireMorceau: (c) => (existsSync(c) ? { octets: new Uint8Array(readFileSync(c)), complet: true } : undefined),
      });
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'sql', source: 'sql-com.humalis' }).get('programme.mjs')!);
      const lance = spawnSync(process.execPath, ['programme.mjs'], {
        cwd: dossier,
        encoding: 'utf8',
        env: { ...process.env, HUMALIS_DONNEES: '' },
      });
      expect(lance.status, lance.stderr).toBe(0);
      expect(lance.stdout.trim()).toBe('1');
    });

    // 2. Divergences repli vs DuckDB : le repli doit refuser les mêmes entrées invalides que DuckDB.
    dansDossierTemporaire((dossier) => {
      const lancer = (humalis: string, moteur: 'repli' | 'duckdb') => {
        const principal = join(dossier, 'essai.humalis');
        writeFileSync(principal, humalis);
        const r = compilerProjet(principal, (c) => (existsSync(c) && statSync(c).isFile() ? readFileSync(c, 'utf8') : undefined), humalis, {
          lireMorceau: (c) => (existsSync(c) ? { octets: new Uint8Array(readFileSync(c)), complet: true } : undefined),
        });
        expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
        writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'essai', source: 'essai.humalis' }).get('programme.mjs')!);
        return spawnSync(process.execPath, ['programme.mjs'], {
          cwd: dossier,
          encoding: 'utf8',
          env: { ...process.env, HUMALIS_DONNEES: moteur === 'repli' ? 'repli' : '' },
        });
      };

      // 2a. Date invalide ("2026-02-30") via « en tableau de » + « debut de mois »
      const srcDateInvalide = `type evt :\n    jour : date\n\nprogramme :\n    variable f (liste de evt) = [fiche avec jour "2026-02-30"]\n    variable t = en tableau de f\n    variable d = t avec colonne m = debut de mois de jour\n    afficher d\n`;
      expect(lancer(srcDateInvalide, 'duckdb').status).not.toBe(0);
      expect(lancer(srcDateInvalide, 'repli').status).not.toBe(0);

      // Cas sain voisin : date valide ("2026-03-14") -> identique sur repli et DuckDB.
      const srcDateSaine = `type evt :\n    jour : date\n\nprogramme :\n    variable f (liste de evt) = [fiche avec jour "2026-03-14"]\n    variable t = en tableau de f\n    variable d = t avec colonne m = debut de mois de jour\n    afficher d\n`;
      const resDateRepli = lancer(srcDateSaine, 'repli');
      const resDateDuck = lancer(srcDateSaine, 'duckdb');
      expect(resDateRepli.status, resDateRepli.stderr).toBe(0);
      expect(resDateDuck.status, resDateDuck.stderr).toBe(0);
      expect(resDateRepli.stdout).toContain('2026-03-01');
      expect(resDateDuck.stdout).toContain('2026-03-01');

      // 2b. CSV à guillemet non fermé
      writeFileSync(join(dossier, 'ouvert.csv'), 'nom;prix\n"non ferme;1\n');
      const srcCsv = `type vente :\n    nom : texte\n    prix : nombre\n\nprogramme :\n    variable t (tableau de vente) = lire tableau "ouvert.csv"\n    afficher nombre de t\n`;
      expect(lancer(srcCsv, 'duckdb').status).not.toBe(0);
      expect(lancer(srcCsv, 'repli').status).not.toBe(0);

      // 2c. JSON avec entier 1e30 hors entier sûr
      writeFileSync(join(dossier, 'grand.json'), '[{"k": 1e30}]');
      const srcJson = `type ent :\n    k : nombre entier\n\nprogramme :\n    variable t (tableau de ent) = lire tableau "grand.json"\n    afficher t\n`;
      expect(lancer(srcJson, 'duckdb').status).not.toBe(0);
      expect(lancer(srcJson, 'repli').status).not.toBe(0);
    });

    // 3. Cache web DuckDB-WASM : NaN et null ne doivent pas avoir la même clé.
    const webScript = tableauxJs({ duckdb: true });
    expect(webScript).not.toContain("'q' + sql + '\\u0000' + JSON.stringify(valeurs)");
  }, 60_000);
});
