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
import { genererProgramme } from '../../src/cibles/programme/projet.js';
import { genererProgrammeC } from '../../src/cibles/c/projet.js';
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
});
