import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';

const PROGRAMME = `programme :
    variable l = [fiche avec nom "Pain" et n 1, fiche avec nom "Lait" et n 2, fiche avec nom "Eau" et n 3, fiche avec nom "Lait" et n 2]
    variable gardee = l
    variable autre = fiche avec nom "Lait" et n 2
    retirer autre de l
    afficher en json de l
    retirer autre de l
    retirer autre de l
    afficher en json de l
    afficher nombre de gardee
    variable grilles = [[1, 2], [3], [1, 2]]
    retirer [1, 2] de grilles
    afficher en json de grilles
    variable mots = ["a", "b", "a"]
    retirer "a" de mots
    retirer "z" de mots
    afficher en json de mots
`;
const SORTIE = [
  '[{"n":1,"nom":"Pain"},{"n":3,"nom":"Eau"},{"n":2,"nom":"Lait"}]',
  '[{"n":1,"nom":"Pain"},{"n":3,"nom":"Eau"}]',
  '4',
  '[[3],[1,2]]',
  '["b","a"]',
  '',
].join('\n');

function application(source: string) {
  const { application: app, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return app!;
}

/** La sortie du programme, une fois par Node et une fois par le C. */
function sorties(source: string): { node: string; c: string } {
  const options = { nom: 'essai', source: 'essai.humalis' };
  const jouer = (fichiers: Map<string, string>, lancer: (dossier: string) => string) => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-retirer-'));
    try {
      for (const [chemin, contenu] of fichiers) {
        mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
        writeFileSync(join(dossier, chemin), contenu);
      }
      return lancer(dossier);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  };
  const lire = (commande: string, args: string[]) => {
    const r = spawnSync(commande, args, { encoding: 'utf8', timeout: 20_000 });
    expect(r.stderr).toBe('');
    return r.stdout;
  };
  return {
    node: jouer(genererProgramme(application(source), options), (d) => lire(process.execPath, [join(d, 'programme.mjs')])),
    c: jouer(genererProgrammeC(application(source), options), (d) => {
      const c = spawnSync('make', ['-C', d], { encoding: 'utf8', timeout: 110_000 });
      expect(c.status, c.stderr).toBe(0);
      return lire(join(d, 'programme'), []);
    }),
  };
}

describe('une liste compare ses éléments comme « est égal à »', () => {
  it('« retirer » enlève le premier élément égal, pareil en JavaScript et en C', { timeout: 120_000 }, () => {
    expect(sorties(PROGRAMME)).toEqual({ node: SORTIE, c: SORTIE });
  });

  it('« contient » et « est dans » aussi, pareil en JavaScript et en C', { timeout: 120_000 }, () => {
    const source = `programme :
    variable l = [fiche avec nom "Pain" et n 1, fiche avec nom "Lait" et n 2]
    variable lait = fiche avec nom "Lait" et n 2
    variable the = fiche avec nom "The" et n 2
    variable grilles = [[1, 2], [3]]
    variable vue = [1, 2]
    variable mots = ["a", "b"]
    si l contient lait :
        afficher "lait"
    si l contient the :
        afficher "the"
    si lait est dans l :
        afficher "dans"
    si the n'est pas dans l :
        afficher "pas dans"
    si grilles contient vue :
        afficher "grille"
    si mots contient "b" :
        afficher "mot"
    si "bonjour" contient "jour" :
        afficher "morceau"
`;
    const attendu = 'lait\ndans\npas dans\ngrille\nmot\nmorceau\n';
    expect(sorties(source)).toEqual({ node: attendu, c: attendu });
  });

  it('une condition sur un texte ou un nombre garde le code le plus simple', () => {
    const js = genererProgramme(application('programme :\n    variable mots = ["a"]\n    variable l = [fiche avec n 1]\n    variable f = fiche avec n 1\n    si mots contient "a" :\n        afficher "x"\n    si l contient f :\n        afficher "y"\n'), { nom: 'e', source: 'e.humalis' }).get('programme.mjs')!;
    expect(js).toContain("if (mots.includes('a'))");
    expect(js).toContain('if (contientHumalis(l, f))');
  });

  it('dans une page, au départ comme après un clic', () => {
    const { application: app } = compiler('page "a" :\n    titre "A"\n    variable l = [fiche avec n 1]\n    variable f = fiche avec n 1\n    si l contient f :\n        texte "Choisie"\n');
    const fichiers = genererProjetStatique(app!, { nom: 'e', source: 'e.humalis' });
    expect(fichiers.get('index.html')).toContain('Choisie');
    expect([...fichiers].find(([c]) => c.startsWith('pages/'))![1]).toContain('contientHumalis(l, f)');
  });
});
