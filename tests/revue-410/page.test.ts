import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetStatique } from '../../src/cibles/statique/projet.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { tableauxJs } from '../../src/cibles/moteur/tableaux.js';
import { SYMBOLIQUE_TRAVAILLEUR_CORPS_JS } from '../../src/cibles/commun/symbolique-web.js';
import { trouverSymboliqueWasm } from '../../src/cibles/commun/symbolique-natif.js';
import { pathToFileURL } from 'node:url';
import { lire } from './programmes.js';

const { application, diagnostics } = compiler(lire('page.humalis'));
if (!application) throw new Error(diagnostics.map(d => d.message).join('\n'));
const options = { nom: 'calculs', source: 'page.humalis' };

it('écrit le résultat dans le HTML statique', () => {
  expect(genererProjetStatique(application, options).get('index.html')).toContain('2, -2 et 1,01');
});

it('exécute sous Node les modules de calcul et de tableau du site généré', () => {
  const fichiers = genererProjetMoteur(application, options);
  const cwd = mkdtempSync(join(tmpdir(), 'calculs-'));
  try {
    mkdirSync(join(cwd, 'src', 'humalis'), { recursive: true });
    for (const nom of ['moteur.js', 'outils.js']) {
      const chemin = 'src/humalis/' + nom;
      writeFileSync(join(cwd, chemin), fichiers.get(chemin)!);
    }
    writeFileSync(join(cwd, 'package.json'), '{"type":"module"}');
    writeFileSync(join(cwd, 'src/humalis/tableaux.js'), tableauxJs({ duckdb: false }));
    const code = `
      import { arrondirNombreHumalis, resoudreSystemeHumalis } from './src/humalis/outils.js';
      import { fonctionLigneHumalis } from './src/humalis/tableaux.js';
      console.log(JSON.stringify([
        resoudreSystemeHumalis([[10001, 10000], [10000, 9999]], [2, 2]),
        arrondirNombreHumalis(1.005, 2), fonctionLigneHumalis('arrondi', [-1.005], 2, 1)
      ]));
    `;
    const sortie = execFileSync(process.execPath, ['--input-type=module', '-e', code], { cwd, encoding: 'utf8' });
    expect(JSON.parse(sortie)).toEqual([[2, -2], 1.01, -1.01]);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

it('explique le logarithme négatif avec le moteur du travailleur web sous Node', async () => {
  const paquet = trouverSymboliqueWasm();
  if (!paquet) throw new Error('Module symbolique local absent.');
  const creer = (await import(pathToFileURL(paquet.mjs).href)).default;
  const module = await creer();
  const calculer = new Function(SYMBOLIQUE_TRAVAILLEUR_CORPS_JS + '\nreturn executerRequeteSymboliqueHumalis;')();
  const calcul = (n: number) => calculer(module, {
    op: 'evaluer', f: { k: 'form', texte: 'ln(x)' },
    paires: [[{ k: 'sym', texte: 'x' }, { k: 'num', valeur: n }]],
  });
  expect(calcul(2).nombre).toBeCloseTo(Math.log(2), 14);
  expect(() => calcul(-2)).toThrow('domaine réel');
});
