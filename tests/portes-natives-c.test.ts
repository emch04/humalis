import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compilerProjet } from '../src/fichiers.js';
import { genererProgrammeC, verifierBibliothequesHorsC } from '../src/cibles/c/projet.js';
import { genererMicrologiciel } from '../src/cibles/carte/projet.js';

const declaration = (chemin = './natif/mesure.c', symbole = 'mesurer') => `utiliser code c "${chemin}" :
    fonction mesure avec valeur (nombre entier) rend degres celsius depuis "${symbole}"
`;
const programme = 'programme :\n    afficher mesure(42)\n';
const carte = 'micrologiciel pour "esp32-s3" :\n    afficher mesure(42)\n';
const fichiers = new Map([
  ['/atelier/natif/mesure.c', '#include "mesure.h"\ndouble mesurer(int v) { return v + 0.5; }\n'],
  ['/atelier/natif/mesure.h', 'double mesurer(int v);\n'],
]);
const compiler = (code: string) => compilerProjet('/atelier/atelier.humalis', (chemin) => fichiers.get(chemin), code);
const options = { nom: 'atelier', source: 'atelier.humalis' };

describe('les portes du C', () => {
  it('copie le C et son en-tête et les ajoute au Makefile', () => {
    const resultat = compiler(declaration() + programme);
    expect(resultat.diagnostics).toEqual([]);
    const produit = genererProgrammeC(resultat.application!, options);
    const c = [...produit.keys()].find((nom) => nom.endsWith('/mesure.c'))!;
    expect(produit.get(c)).toEqual(fichiers.get('/atelier/natif/mesure.c'));
    expect(produit.get(c.replace(/\.c$/, '.h'))).toEqual(fichiers.get('/atelier/natif/mesure.h'));
    expect(produit.get('Makefile')).toContain(c);
    expect(produit.get('programme.c')).toContain('extern double mesurer(int);');
  });

  it.skipIf(spawnSync('make', ['--version']).status !== 0 || spawnSync(process.env.CC || 'cc', ['--version']).status !== 0)('construit et lance le programme avec le Makefile produit', () => {
    const chemin = new URL('../exemples/portes-natives/code-c.humalis', import.meta.url).pathname;
    const resultat = compilerProjet(chemin, (f) => {
      try { return readFileSync(f, 'utf8'); } catch { return undefined; }
    });
    expect(resultat.diagnostics).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-natif-'));
    try {
      for (const [nom, contenu] of genererProgrammeC(resultat.application!, options)) {
        const destination = join(dossier, nom);
        mkdirSync(dirname(destination), { recursive: true });
        writeFileSync(destination, contenu);
      }
      const make = spawnSync('make', [], { cwd: dossier, encoding: 'utf8' });
      expect(make.status, make.stderr).toBe(0);
      const sortie = spawnSync(join(dossier, 'programme'), [], { encoding: 'utf8' });
      expect(sortie.status).toBe(0);
      expect(sortie.stdout).toMatch(/42,5\s+°C/);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 30_000);

  it('ajoute le C aux sources ESP-IDF et lie la bibliothèque demandée', () => {
    const resultat = compiler(declaration() + `utiliser bibliotheque "controle" :
    fonction sonder rend nombre depuis "sonder"
` + carte);
    expect(resultat.diagnostics).toEqual([]);
    const produit = genererMicrologiciel(resultat.application!, { ...options, simulee: false });
    expect(produit.get('main/CMakeLists.txt')).toMatch(/SRCS .*mesure\.c/);
    expect(produit.get('main/CMakeLists.txt')).toMatch(/target_link_libraries\(\$\{COMPONENT_LIB\} PRIVATE .*controle/);
  });

  it('lie aussi une bibliothèque C en l’absence de source ajoutée', () => {
    const resultat = compiler(`utiliser bibliotheque "controle" :
    fonction mesure avec valeur (nombre entier) rend nombre depuis "sonder"
` + carte);
    expect(resultat.diagnostics).toEqual([]);
    const produit = genererMicrologiciel(resultat.application!, { ...options, simulee: false });
    expect(produit.get('main/CMakeLists.txt')).toContain('target_link_libraries(${COMPONENT_LIB} PRIVATE controle)');
  });

  it.each([
    ['../mesure.c', 'mesurer', 1, /chemin relatif/],
    ['./natif/absent.c', 'mesurer', 1, /introuvable/],
    ['./natif/mesure.c', 'mesurer();', 2, /nom de fonction C/],
    ['./natif/mesure.c', 'return', 2, /nom de fonction C/],
  ] as const)('refuse %s avec le symbole %s', (chemin, symbole, ligne, message) => {
    const resultat = compiler(declaration(chemin, symbole) + programme);
    expect(resultat.application).toBeUndefined();
    expect(resultat.diagnostics).toContainEqual(expect.objectContaining({ ligne, message: expect.stringMatching(message) }));
  });

  it('refuse la porte sur les autres cibles avec la ligne', () => {
    const resultat = compiler(declaration() + programme);
    expect(resultat.diagnostics).toEqual([]);
    expect(verifierBibliothequesHorsC(resultat.application!, 'web')).toContainEqual(expect.objectContaining({ ligne: 2, message: expect.stringContaining('--cible carte') }));
  });
});
