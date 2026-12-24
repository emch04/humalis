import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { MYSQL } from '../src/cibles/serveur/mysql.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';

/**
 * Sans base : ce que le serveur produit envoie à MySQL et à MariaDB. Les essais sur une vraie base (HUMALIS_ESSAI_MYSQL) ne tournent
 * pas partout ; celui-ci garde partout ce qu'ils ont trouvé.
 */
describe('les requêtes des comptes, traduites pour MySQL', () => {
  it('« data = $5::jsonb » compare deux valeurs JSON dans la condition, et range telle quelle dans une écriture', async () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-traduction-'));
    try {
      writeFileSync(join(d, 'mysql.mjs'), ts.transpileModule(MYSQL, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText.replace(/^import .* from '\.\/.*';$/gm, ''));
      const { versMysql } = (await import(pathToFileURL(join(d, 'mysql.mjs')).href)) as { versMysql(texte: string, mariadb?: boolean): string };
      const texte = 'UPDATE comptes SET data = $3::jsonb WHERE id = $4 AND data = $5::jsonb';
      expect(versMysql(texte)).toBe("UPDATE comptes SET data = $3 WHERE id = $4 AND data = JSON_EXTRACT($5, '$')");
      expect(versMysql(texte, true)).toBe('UPDATE comptes SET data = $3 WHERE id = $4 AND JSON_EQUALS(data, $5)');
    } finally { rmSync(d, { recursive: true, force: true }); }
  });
  it('créer une table ne prend pas une connexion du serveur', () => {
    expect(MYSQL).toMatch(/const forme = async[^\n]*\n\s*const connexion = await mysql\.createConnection/);
  });
  it('un serveur à double authentification déclare le paquet de ses codes, même sans e-mails', () => {
    const { application } = compiler('serveur "a" :\n    double authentification\n    donnee note :\n        texte_note : texte\n    route "notes" :\n        connecte peut lire note\n\npage "accueil" :\n    titre "A"\n');
    const fichiers = genererProjetServeur(application!.serveurs[0]!, { nom: 'a', source: 'a.humalis' });
    expect(JSON.parse(String(fichiers.get('package.json'))).dependencies).toHaveProperty('@astratra/notify');
  });
});
