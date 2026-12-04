import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { ecrireSiChange } from '../../src/outils/ecriture.js';

const dossiers: string[] = [];
afterEach(() => { for (const dossier of dossiers.splice(0)) rmSync(dossier, { recursive: true, force: true }); });

it('conserve le fichier identique, son inode et sa date de modification', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-ecriture-'));
  dossiers.push(dossier);
  const fichier = join(dossier, 'vite.config.ts');
  writeFileSync(fichier, 'export default {}\n');
  const avant = statSync(fichier);
  expect(ecrireSiChange(fichier, 'export default {}\n')).toBe(false);
  const apres = statSync(fichier);
  expect([apres.ino, apres.mtimeMs]).toEqual([avant.ino, avant.mtimeMs]);
  expect(readFileSync(fichier, 'utf8')).toBe('export default {}\n');
});
