import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { programme } from './analyse/aide.js';

/**
 * « en meme temps » dans une application Apple, vérifié jusqu'au bout par le compilateur Swift (« swiftc -parse » ne
 * suffit pas : Xcode 27.2 refusait la page entière à l'étape qui vérifie qui lit quoi en même temps).
 */
const SOURCE = programme(
  'page "accueil" :', '>titre "A"', '>variable x = 0', '>variable y = 0', '>variable nom = "o1"', '>variable l = []',
  '>texte "{x} {y} {nom}"',
  '>bouton "Aller"',
  '>quand l\'utilisateur clique sur "Aller" :',
  '>>en meme temps :',
  '>>>changer x par x + 1',
  '>>>changer y par y + 2',
  '>>essayer :',
  '>>>en meme temps :',
  '>>>>envoyer requete vers "https://api.exemple.org/{nom}/un" dans l',
  '>>>>envoyer requete vers "https://api.exemple.org/{nom}/deux" avec titre = nom',
  '>>si erreur :',
  '>>>changer nom par "non"',
);
const swift = process.platform === 'darwin' && spawnSync('xcrun', ['--sdk', 'macosx', 'swiftc', '--version']).status === 0;

describe('« en meme temps » sur Apple', () => {
  it.skipIf(!swift)('la page se compile entièrement en Swift 6', () => {
    const r = compiler(SOURCE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const { fichiers } = genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-en-meme-temps-'));
    try {
      const sources = [...fichiers].filter(([c]) => c.startsWith('Essai/') && c.endsWith('.swift')).map(([c, contenu]) => {
        const nom = c.replaceAll('/', '_');
        writeFileSync(join(dossier, nom), contenu);
        return nom;
      });
      const c = spawnSync('xcrun', ['--sdk', 'macosx', 'swiftc', '-swift-version', '6', '-target', 'arm64-apple-macos15.0', '-parse-as-library', '-wmo', '-emit-sil', '-module-cache-path', join(dossier, 'cache'), '-o', join(dossier, 'sortie.sil'), ...sources], { cwd: dossier, encoding: 'utf8', timeout: 280_000 });
      expect(c.stderr.split('\n').filter((l) => /error:/.test(l))).toEqual([]);
      expect(c.status).toBe(0);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 300_000);
});
