import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { playwright, SANS_NAVIGATEUR, ecrireStatique, servir, siteStatique } from './revue-400/aide-z7.js';

/**
 * Un calcul de bloc qui peut échouer (« element 1 de lignes ») et que l'affichage lit sous un « si » : évalué avant ce « si »,
 * une liste vide fermait l'application dès l'ouverture de la page.
 */
const SOURCE = programme(
  'fonction initiale avec mot :', '>si mot est "" :', '>>refuser "vide"', '>rendre caractere 1 de mot', '',
  'page "accueil" a l\'adresse "/" :', '>variable lignes = []', '>variable total = 0', '>titre "A"', '>bouton "Ajouter"',
  ">quand l'utilisateur clique sur \"Ajouter\" :", '>>ajouter "Un" à lignes', '>>changer total par total + 1',
  '>bloc :', '>>calcul premier = element 1 de lignes', '>>calcul double = total * 2', '>>calcul deux = "{premier} et {premier}"',
  '>>si total est superieur a 0 :', '>>>texte "[{premier}]"', '>>>texte deux', '>>texte "({double})"',
  '>pour chaque l dans lignes :', '>>calcul lettre = initiale(l)', '>>si l n\'est pas "" :', '>>>texte "<{lettre}>"',
);
const application = () => {
  const c = compiler(SOURCE);
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return c.application!;
};
const o = { nom: 'Essai', source: 'a.humalis' } as never;
const page = (f: Map<string, unknown>, nom: RegExp) => String([...f].find(([n]) => nom.test(n))![1]);

describe('un calcul de bloc qui peut échouer, dans l’affichage', () => {
  it.each([
    ['Apple', () => page(genererProjetApple(application(), o).fichiers, /PageAccueil\.swift$/), /elementHumalis\(/, /\(total > 0/],
    ['Android', () => page(genererProjetAndroid(application(), o).fichiers, /PageAccueil\.kt$/), /elementHumalis\(/, /if \(/],
    ['Windows', () => page(genererProjetWindows(application(), o).fichiers, /PageAccueil\.cs$/), /V\.Element\(/, /UI\.Si\(|\? /],
    ['site statique', () => page(genererProjetStatique(application(), o), /index\.js$|accueil\.js$/), /elementHumalis\(/, /total > 0/],
  ])('%s : n’est lu que derrière le « si » qui le protège', (_nom, produire, lecture, garde) => {
    const vue = produire();
    // Une seule fois dans la page, et après la garde.
    expect(vue.match(new RegExp(lecture.source, 'g'))!.length).toBe(1);
    expect(vue.search(lecture)).toBeGreaterThan(vue.search(garde));
    expect(vue).toMatch(/(?:let|val|const|object\?) premier_?\b[^\n]* = /);
  });
  it('lu sans condition, il reste où il est écrit ; sous plusieurs conditions, il se fait une fois si l’une d’elles est vraie', () => {
    const page2 = (...lignes: string[]) => page(genererProjetApple(compiler(programme('page "accueil" :', '>variable lignes = ["a"]', '>variable n = 1', '>titre "A"', '>bloc :', '>>calcul premier = element 1 de lignes', ...lignes)).application!, o).fichiers, /PageAccueil\.swift$/);
    const libre = page2('>>texte premier', '>>si n est superieur a 0 :', '>>>texte premier');
    expect(libre.match(/elementHumalis\(/g)!.length).toBe(1);
    expect(libre.search(/elementHumalis\(/)).toBeLessThan(libre.search(/if \(?n > 0/));
    const branches = page2('>>si n est superieur a 0 :', '>>>texte premier', '>>>si n est superieur a 1 :', '>>>>texte "{premier} !"', '>>sinon :', '>>>texte "rien"', '>>si n est egal a 5 :', '>>>texte premier');
    expect(branches.match(/elementHumalis\(/g)!.length).toBe(1);
    expect(branches).toMatch(/let premier\b[^\n]* = [^\n]*n > 0[^\n]*\|\|[^\n]*n == 5[^\n]*\?[^\n]*elementHumalis\(/);
    const choix = page2('>>texte ("{premier}" si n est superieur a 0 sinon "aucun")');
    expect(choix).toMatch(/n > 0\)? \? [^:]*elementHumalis\(/);
  });
  it('un calcul sans risque garde son nom et n’est fait qu’une fois', () => {
    expect(page(genererProjetApple(application(), o).fichiers, /PageAccueil\.swift$/)).toMatch(/let double: Double = /);
    expect(page(genererProjetAndroid(application(), o).fichiers, /PageAccueil\.kt$/)).toMatch(/val double\w*: Any\? = /);
  });
  it.skipIf(SANS_NAVIGATEUR)('site statique, dans un navigateur : la page s’ouvre avec une liste vide, puis suit la liste', async () => {
    const site = await servir(ecrireStatique('calcul-affichage', siteStatique(SOURCE)), { entetes: false });
    const nav = await (playwright() as any).chromium.launch();
    try {
      const p = await (await nav.newContext()).newPage(), fautes: string[] = [];
      p.on('pageerror', (e: Error) => fautes.push(e.message));
      await p.goto(site.url);
      await p.getByText('(0)', { exact: true }).waitFor({ timeout: 5000 });
      await p.getByRole('button', { name: 'Ajouter' }).click();
      for (const t of ['[Un]', 'Un et Un', '(2)', '<U>']) await p.getByText(t, { exact: true }).waitFor({ timeout: 5000 });
      expect(fautes).toEqual([]);
    } finally { await nav.close(); await site.fermer(); }
  }, 60_000);
});
