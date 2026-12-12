import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { enCommentaire } from '../../src/cibles/commun/commentaire.js';

// Revue 4.1.0 : un nom est cité dans les commentaires et les réglages du code produit. Sur plusieurs lignes, sa suite
// y devenait du code, sur toutes les cibles. Il est refusé à l'analyse, avec sa ligne.

const refus = (source: string) =>
  compiler(source).diagnostics.filter((d) => d.gravite === 'erreur' && d.message.startsWith('un nom tient sur une ligne')).map((d) => d.ligne);

describe('revue 4.1.0 : un nom tient sur une ligne, pour toutes les cibles', () => {
  it('page, scène 2D, scène 3D : refusées, avec la ligne du nom', () => {
    expect(refus('page "a{saut de ligne}b" :\n    titre "A"')).toEqual([1]);
    // « {a la ligne} » n'est lu que dans un texte : dans un nom, il reste écrit tel quel, sur la même ligne.
    expect(compiler('page "a{a la ligne}b" :\n    titre "A"').application!.ecrans[0]!.nom).toBe('a{a la ligne}b');
    expect(refus('page "bon" :\n    titre "A"\n\npage "a{saut de ligne}b" :\n    titre "B"')).toEqual([4]);
    expect(refus('page "jeu" :\n    titre "A"\n    scene "monde{saut de ligne}#x" de 320 par 240 avec description "D" :\n        rectangle a 1, 1 de 2 par 2 avec couleur "#336699"')).toEqual([3]);
    expect(refus('page "jeu" :\n    titre "A"\n    scene 3d "monde{saut de ligne}x" de 320 par 240 avec description "D" :\n        cube a 0, 0, 0 de 1 par 1 par 1 avec couleur "#336699"')).toEqual([3]);
  });

  it('serveur : refusé aussi', () => {
    expect(refus('serveur "boutique{saut de ligne}process.exit()" :\n    donnee produit :\n        nom : texte\n    route "produits" :\n        tout le monde peut lire produit')).toEqual([1]);
  });

  it('les autres caractères qui coupent une ligne (séparateurs Unicode, octet nul) sont refusés', () => {
    for (const c of ['\u2028', '\u2029', '\u0085', '\0']) expect(refus(`page "a${c}b" :\n    titre "A"`).length, JSON.stringify(c)).toBeGreaterThan(0);
  });

  it('négatif : accents, guillemets, emoji, ponctuation et {saut de ligne} dans un texte restent permis', () => {
    const r = compiler('page "L\'été « à Noël » 🎄 — 100 % (v2) ; #1" :\n    titre "Un{saut de ligne}titre"\n    texte "Deux{a la ligne}lignes"\n    scene "monde d\'été" de 320 par 240 avec description "Ligne 1{saut de ligne}Ligne 2" :\n        texte "Bonjour{saut de ligne}toi" a 20, 30 avec couleur "#112233"');
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });

  it('un commentaire de bloc ne se ferme ni ne s\'ouvre par un nom', () => {
    expect(enCommentaire('a*/b')).toBe('a* /b');
    expect(enCommentaire('a/*b')).toBe('a/ *b');
    for (const piege of ['**//**/', '*/*/', '/*/', '*\n/', '/**/']) expect(enCommentaire(piege), piege).not.toMatch(/\*\/|\/\*/);
    expect(enCommentaire('Café « crème »')).toBe('Café « crème »');
  });

  it('en ligne de commande : aucune cible ne produit de fichier, et un nom de fichier sur deux lignes est refusé', () => {
    const cli = resolve('dist/cli.js');
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-noms-'));
    try {
      writeFileSync(join(dossier, 'piege.humalis'), 'page "accueil{saut de ligne}INTRUS();//" :\n    titre "A"\n');
      const sain = 'page "accueil" :\n    titre "A"\n';
      writeFileSync(join(dossier, 'sain.humalis'), sain);
      writeFileSync(join(dossier, 'nom\nINTRUS.humalis'), sain);
      const jouer = (fichier: string, cible: string) => {
        const sortie = join(dossier, `sortie-${cible}`);
        rmSync(sortie, { recursive: true, force: true });
        const r = spawnSync(process.execPath, [cli, 'compile', fichier, '--cible', cible, '--sortie', sortie], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
        return { code: r.status, erreur: r.stderr, sortie };
      };
      for (const cible of ['web', 'linux', 'apple', 'android', 'windows']) {
        const piege = jouer('piege.humalis', cible);
        expect(piege.code, `${cible} ${piege.erreur}`).toBe(1);
        expect(piege.erreur).toContain('un nom tient sur une ligne');
        expect(existsSync(piege.sortie), cible).toBe(false);
        const fichier = jouer('nom\nINTRUS.humalis', cible);
        expect(fichier.code, `${cible} ${fichier.erreur}`).toBe(2);
        expect(existsSync(fichier.sortie), cible).toBe(false);
      }
      const bon = jouer('sain.humalis', 'web');
      expect(bon.code, bon.erreur).toBe(0);
      const textes = readdirSync(bon.sortie, { recursive: true }).map((f) => join(bon.sortie, String(f))).filter((f) => statSync(f).isFile() && /\.(m?[jt]s|html)$/.test(f));
      expect(textes.length).toBeGreaterThan(0);
      expect(textes.some((f) => readFileSync(f, 'utf8').includes('INTRUS'))).toBe(false);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);
});
