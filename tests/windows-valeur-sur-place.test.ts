/** Windows : une valeur écrite sur place, donnée à un composant dessiné, se compare à « rien » sans erreur ni avertissement du C#. */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

const TESTS = ["valeur n'est pas rien et valeur n'est pas vide", 'valeur est rien et valeur est vide', 'valeur est rien', "valeur n'est pas \"a\" ou valeur est rien", 'valeur est vrai', 'valeur est plus grand que 3'];
const VALEURS = ['""', '"b"', '4', '2,5', 'vrai', 'rien', 'autre'];
const SOURCE = `utiliser style "./e.css"

${TESTS.map((t, i) => `composant "Essai${i}" :\n    parametre valeur\n    si ${t} :\n        texte "oui {valeur}"\n    sinon :\n        texte "non"\n`).join('\n')}
page "accueil" en pleine fenetre dessinee pour 1000 par 600 :
    variable autre = "z"
    titre "A"
${TESTS.flatMap((_, i) => VALEURS.map((v) => `    Essai${i} avec valeur ${v}`)).join('\n')}
`;
const fichiers = () => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return genererProjetWindows(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', '.x { color:red; }']]) } as never).fichiers;
};
const dotnet = process.env.HUMALIS_DOTNET ?? 'dotnet';

describe('une valeur écrite sur place, comparée à « rien »', () => {
  it('la question se pose à l’exécution ; une variable garde sa forme', () => {
    const page = String([...fichiers()].find(([c]) => c.endsWith('PageAccueil.cs'))![1]);
    expect(page).not.toMatch(/\((?:"[^"]*"|\d[\w.]*|true|false|\(object\?\)null)\)* is null/);
    expect(page).toMatch(/V\.Rien\(\(?""\)?\)/);
    expect(page).toMatch(/autre\.Lire\(\)\)* is null/);
  });
  it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('l’application se construit sans erreur ni avertissement', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-sur-place-'));
    try {
      for (const [nom, contenu] of fichiers()) { mkdirSync(dirname(join(d, nom)), { recursive: true }); writeFileSync(join(d, nom), contenu as string); }
      const r = spawnSync(dotnet, ['build', '-c', 'Debug', '-p:EnableWindowsTargeting=true', '-p:UseSharedCompilation=false', '-v', 'q', '-nologo'], { cwd: d, encoding: 'utf8', timeout: 230_000 });
      expect(r.stdout.split('\n').filter((l) => /\b(error|warning) [A-Z]+\d+/.test(l)).slice(0, 5)).toEqual([]);
      expect(r.status, r.stdout.slice(-800)).toBe(0);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);
});
