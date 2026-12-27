import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { bibliothequesC, genererProgrammeC } from '../src/cibles/c/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Le C produit se construit aussi ailleurs que sur un Mac : sur un PC (x86-64) en C11 strict, où « asm » n'existe pas, et avec gcc,
 * qui signale ce que clang laisse passer (un tampon de date jugé trop court, une variable relue après un retour d'erreur).
 */
const dossiers: string[] = [];
afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));

function produire(source: string): { dossier: string; maths: string[]; liens: string[] } {
  const c = compiler(source);
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const dossier = mkdtempSync(join(tmpdir(), 'c-linux-'));
  dossiers.push(dossier);
  const fichiers = genererProgrammeC(c.application!, { nom: 'essai', source: 'essai.humalis' });
  for (const [chemin, contenu] of fichiers) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  return { dossier, maths: [...fichiers.keys()].filter((f) => f.startsWith('maths/') && f.endsWith('.c')).sort(), liens: bibliothequesC(c.application!).map((b) => `-l${b}`) };
}

const MATHS = programme('programme :', '>variable x = 2', '>afficher exponentielle de x', '>afficher tangente de x', '>afficher puissance de x par 0,5', '>afficher logarithme de x');
const TOUT = [
  readFileSync(new URL('./cible-c/relances.humalis', import.meta.url), 'utf8'),
  readFileSync(new URL('./cible-c/erreurs.humalis', import.meta.url), 'utf8'),
  readFileSync(new URL('./cible-c/dates.humalis', import.meta.url), 'utf8'),
];

const gcc = [process.env.CC, 'gcc-16', 'gcc-15', 'gcc-14', 'gcc'].find((nom) => {
  if (!nom) return false;
  const v = spawnSync(nom, ['--version'], { encoding: 'utf8' });
  return v.status === 0 && /Free Software Foundation/.test(v.stdout);
});
// Sur un Mac, clang sait viser un PC ; ailleurs, la machine en est un.
const versPc = process.platform === 'darwin' ? ['--target=x86_64-apple-macos13'] : [];
const ccPresent = spawnSync('cc', ['--version']).status === 0;

describe('le C produit se construit sous Linux', () => {
  it.skipIf(!ccPresent)('les fonctions mathématiques exactes se compilent en C11 strict sur un PC', () => {
    const { dossier, maths } = produire(MATHS);
    expect(maths.length).toBeGreaterThan(5);
    // Une ligne réservée à gcc sur un PC, que clang ne lit pas : « asm » n'est pas un mot du C11 strict, « __asm__ » passe partout.
    for (const f of readdirSync(join(dossier, 'maths'))) expect(readFileSync(join(dossier, 'maths', f), 'utf8'), f).not.toMatch(/\basm\s*\(/);
    for (const f of maths) {
      const r = spawnSync('cc', [...versPc, '-std=c11', '-ffp-contract=off', '-Wall', '-Wextra', '-fsyntax-only', f], { cwd: dossier, encoding: 'utf8' });
      expect(`${f} : ${r.stderr}`).toBe(`${f} : `);
    }
  }, 60_000);

  for (const [i, source] of TOUT.entries()) for (const niveau of ['-O1', '-O2']) {
    it.skipIf(!gcc)(`gcc ne signale rien (programme ${i + 1}, ${niveau})`, () => {
      const { dossier, maths, liens } = produire(source);
      const r = spawnSync(gcc!, [niveau, '-std=c11', '-ffp-contract=off', '-pthread', '-Wall', '-Wextra', '-o', 'programme', 'programme.c', 'humalis.c', ...maths, ...liens], { cwd: dossier, encoding: 'utf8' });
      expect(r.stderr.split('\n').filter((l) => /warning|error/.test(l) && !l.startsWith('ld:'))).toEqual([]);
      expect(r.status).toBe(0);
    }, 120_000);
  }
});
