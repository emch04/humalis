import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { ecrireStatique, playwright, SANS_NAVIGATEUR, servir, siteStatique, type Site } from './revue-400/aide-z7.js';

/**
 * Un calcul de bloc qui peut échouer se fait une fois par affichage, et seulement si quelque chose le lit : sa condition est
 * celle de ses lecteurs. (Une boucle ne peut pas lui cacher une variable : ce nom est déjà refusé.)
 */
const PAGE = (...lignes: string[]) => programme('fonction tirage avec n :', '>rendre hasard entre 1 et n', '',
  'page "accueil" a l\'adresse "/" :', '>variable lignes = []', '>variable groupes = ["interne", "autre"]', '>variable montrer = faux', '>titre "A"',
  '>bouton "Montrer"', ">quand l'utilisateur clique sur \"Montrer\" :", '>>changer montrer par vrai', '>>ajouter "Un" à lignes', '>bloc :', ...lignes.map((l) => `>${l}`), '>texte "fin"');
const CAS: [string, string[], (vu: string) => void, ((vu: string) => void)?][] = [
  ['lu seulement dans une boucle : une fois, le même pour chaque ligne', ['>calcul x = tirage(999)', '>pour chaque g dans groupes :', '>>texte "{g}={x}|"'],
    (vu) => { const n = [...vu.matchAll(/=(\d+)\|/g)].map((m) => m[1]); expect(n).toHaveLength(2); expect(n[0]).toBe(n[1]); }],
  ['lu dans la boucle d’une liste vide : jamais fait', ['>calcul premier = element 1 de lignes', '>pour chaque l dans lignes :', '>>texte "[{l}={premier}]"'],
    (vu) => expect(vu).not.toContain('['), (vu) => expect(vu).toContain('[Un=Un]')],
  ['lu deux fois dans une valeur au choix : une fois', ['>calcul x = tirage(999)', '>texte ("{x}=={x}|" si montrer est vrai sinon "caché")'],
    (vu) => expect(vu).toContain('caché'), (vu) => { const [, a, b] = /(\d+)==(\d+)\|/.exec(vu)!; expect(a).toBe(b); }],
  ['lu par un autre calcul, sous condition : la page s’ouvre', ['>calcul premier = element 1 de lignes', '>calcul etiquette = (premier si nombre de lignes est superieur a 0 sinon "aucun")', '>texte "<{etiquette}>"'],
    (vu) => expect(vu).toContain('<aucun>'), (vu) => expect(vu).toContain('<Un>')],
  ['sous une condition qui dépend de la ligne : seulement pour elle', ['>calcul premier = element 1 de lignes', '>pour chaque g dans groupes :', '>>si g est "absent" :', '>>>texte premier', '>>sinon :', '>>>texte "[{g}]"'],
    (vu) => expect(vu).toContain('[interne]')],
  ['sous le « sinon »', ['>calcul premier = element 1 de lignes', '>si nombre de lignes est 0 :', '>>texte "vide"', '>sinon :', '>>texte "[{premier}]"'],
    (vu) => expect(vu).toContain('vide'), (vu) => expect(vu).toContain('[Un]')],
];
const o = { nom: 'Essai', source: 'a.humalis' } as never;
const app = (lignes: string[]) => {
  const c = compiler(PAGE(...lignes));
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return c.application! as never;
};

describe.skipIf(SANS_NAVIGATEUR)('un calcul gardé par ce qui le lit, dans un navigateur', () => {
  let nav: any;
  beforeAll(async () => { nav = await (playwright() as any).chromium.launch(); }, 60_000);
  afterAll(async () => { await nav?.close(); });
  it.each(CAS)('%s', async (_nom, lignes, avant, apres) => {
    const site: Site = await servir(ecrireStatique('calcul-garde', siteStatique(PAGE(...lignes))), { entetes: false });
    try {
      const p = await (await nav.newContext()).newPage(), fautes: string[] = [];
      p.on('pageerror', (e: Error) => fautes.push(e.message));
      await p.goto(site.url);
      await p.getByText('fin', { exact: true }).waitFor({ timeout: 5000 });
      avant(await p.locator('main').innerText());
      if (apres) {
        await p.getByRole('button', { name: 'Montrer' }).click();
        await p.waitForTimeout(400);
        apres(await p.locator('main').innerText());
      }
      expect(fautes).toEqual([]);
    } finally { await site.fermer(); }
  }, 60_000);
});

describe('un calcul gardé par ce qui le lit, dans les applications', () => {
  const page = (f: Map<string, unknown>, nom: RegExp) => String([...f].find(([n]) => nom.test(n))![1]);
  it.each([
    ['Apple', (a: never) => page(genererProjetApple(a, o).fichiers, /PageAccueil\.swift$/)], ['Android', (a: never) => page(genererProjetAndroid(a, o).fichiers, /PageAccueil\.kt$/)], ['Windows', (a: never) => page(genererProjetWindows(a, o).fichiers, /PageAccueil\.cs$/)],
  ])('%s : le calcul se fait une fois, avant la boucle', (_nom, produire) => {
    for (const [, lignes] of CAS.slice(0, 3)) {
      const vue = produire(app(lignes)), faits = [...vue.matchAll(/tirage\(|elementHumalis\(1|V\.Element\(/gi)];
      expect(faits).toHaveLength(1);
      if (lignes[1]!.includes('pour chaque')) expect(faits[0]!.index).toBeLessThan(vue.search(/ForEach\(|\.forEach|for \(|UI\.Pour\(/));
    }
  });
  it('le repère d’une carte lit un calcul du bloc : les trois projets le déclarent', () => {
    const a = app(['>calcul premier = element 1 de lignes', '>carte "Plan" :', '>>si montrer est vrai :', '>>>marqueur premier avec latitude 48.85 et longitude 2.35']);
    for (const vue of [page(genererProjetApple(a, o).fichiers, /PageAccueil\.swift$/), page(genererProjetAndroid(a, o).fichiers, /PageAccueil\.kt$/), page(genererProjetWindows(a, o).fichiers, /PageAccueil\.cs$/)]) {
      const declare = vue.search(/(?:let|val|object\?) premier_?\b/);
      expect(declare).toBeGreaterThan(0);
      expect(vue.indexOf('premier', declare + 20)).toBeGreaterThan(declare);
      expect(declare).toBeLessThan(vue.search(/48\.85/));
    }
  });
});
