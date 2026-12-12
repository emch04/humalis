import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProgramme } from '../../src/cibles/programme/projet.js';
import { lire } from './programmes.js';

const DUCKDB = process.env.HUMALIS_DUCKDB;
const RAISON = 'DuckDB absent : HUMALIS_DUCKDB donne le dossier qui contient node_modules/@duckdb/node-api';
let repli: string, moteur: string;
beforeAll(() => {
  const { application, diagnostics } = compiler(lire('donnees.humalis'));
  if (!application) throw new Error(diagnostics.map(d => d.message).join('\n'));
  const cwd = mkdtempSync(join(tmpdir(), 'tableaux-'));
  try {
    for (const [nom, contenu] of genererProgramme(application, { nom: 'mesures', source: 'donnees.humalis' })) {
      writeFileSync(join(cwd, nom), contenu);
    }
    for (const nom of ['mesures.csv', 'tarifs.csv']) writeFileSync(join(cwd, nom), lire(nom));
    const lancer = (mode: string) => {
      const r = spawnSync(process.execPath, ['programme.mjs'], {
        cwd, encoding: 'utf8', timeout: 30000,
        env: { ...process.env, HUMALIS_DONNEES: mode, HUMALIS_DONNEES_TRACE: '1' },
      });
      expect(r.status, r.stderr).toBe(0);
      if (mode === 'repli') expect(r.stderr).toBe('');
      else expect(r.stderr, 'Indiquer le moteur local avec HUMALIS_DUCKDB').toContain('[DuckDB ');
      return r.stdout;
    };
    repli = lancer('repli');
    moteur = DUCKDB ? lancer('') : '';
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}, 60000);

it.skipIf(!DUCKDB)(`rend exactement le même texte avec les deux moteurs${DUCKDB ? '' : ` (${RAISON})`}`, () => {
  expect(moteur).toBe(repli);
});
it.each(['repli', ...(DUCKDB ? ['SQL'] : [])])('arrondit la colonne calculée avec le moteur %s', mode => {
  const lignes = (mode === 'repli' ? repli : moteur).trim().split('\n');
  expect(lignes.slice(-6, -1).map(l => l.trim().split(/\s+/).pop())).toEqual(['1.01', '2.01', '4.01', '3.01', '5.01']);
});
it('respecte doublons, manques, groupes et dates', () => {
  const lignes = repli.trim().split('\n').map(l => l.trim().replace(/ +/g, ' '));
  expect(lignes.filter(l => l.endsWith(' lignes'))).toEqual([
    '4 lignes', '4 lignes', '4 lignes', '8 lignes', '10 lignes', '12 lignes', '4 lignes', '2 lignes', '2 lignes', '5 lignes',
  ]);
  expect(lignes.filter(l => l.startsWith('2024-02-29'))).toEqual(Array(3).fill(['2024-02-29 2 u 2 5', '2024-02-29 2 u 2 6']).flat());
  expect(lignes.filter(l => l.startsWith('2024-03-04 v'))).toEqual(Array(3).fill('2024-03-04 v 7'));
  expect(lignes).toContain('2 18 6 3.265986323710904');
  expect(lignes).toContain('2 8 10');
  expect(lignes).toContain('2024-02-26 17');
  expect(lignes).toContain('2024-03-04 20');
  expect(lignes).toContain('2024-03-01 35');
  expect(lignes.slice(-11, -8)).toEqual(['6.5', '2.91070819942883', '1']);
});

/** L'arrondi d'une colonne, par le SQL que le compilateur écrit et par le repli, sur des nombres choisis et au hasard. */
it.skipIf(!DUCKDB).each([0, 2, 3, 7])('arrondit comme le repli avec DuckDB, à %s chiffres, y compris les nombres minuscules', (chiffres) => {
  const nombres = [5.9e-7, -7.7e-10, 5e-324, 1.005, -1.005, 1.0049999999999997, 2.675, 142.785, 0.5, -0.5, 2.5, 0.49999999999999994, 1.725e308, 0.0005, 0.00000005,
    1234567890.125, 9007199254740991.5, 1099511627776.005, 368337371726045.6, 1e22];
  let graine = 7;
  const hasard = () => (graine = (graine * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 400; i++) nombres.push(i % 2 ? Number(`${Math.floor(hasard() * 10 ** (1 + (i % 9)))}5e-${chiffres + 1}`) : (hasard() * 2 - 1) * 10 ** Math.floor(hasard() * 26 - 10));
  const source = `type ligne :\n    n : nombre\nprogramme :\n    variable t (tableau de ligne) = lire tableau "n.csv"\n    variable u = t avec colonne r = arrondi de n a ${chiffres} chiffres\n    pour chaque l dans u :\n        afficher en json de l.r\n`;
  const { application, diagnostics } = compiler(source);
  if (!application) throw new Error(diagnostics.map((d) => d.message).join('\n'));
  const cwd = mkdtempSync(join(tmpdir(), 'arrondi-sql-'));
  try {
    for (const [nom, contenu] of genererProgramme(application, { nom: 'n', source: 'n.humalis' })) writeFileSync(join(cwd, nom), contenu);
    writeFileSync(join(cwd, 'n.csv'), `n\n${nombres.join('\n')}\n`);
    const [a, b] = ['repli', ''].map((mode) => {
      const r = spawnSync(process.execPath, ['programme.mjs'], { cwd, encoding: 'utf8', timeout: 30000, env: { ...process.env, HUMALIS_DONNEES: mode, HUMALIS_DONNEES_TRACE: '1' } });
      expect(r.status, r.stderr).toBe(0);
      if (mode === '') expect(r.stderr).toContain('[DuckDB ');
      return r.stdout.trim().split('\n');
    });
    expect(a).toHaveLength(nombres.length);
    expect(b!.flatMap((v, i) => (v === a![i] ? [] : [`${nombres[i]} : ${v} au lieu de ${a![i]}`]))).toEqual([]);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
