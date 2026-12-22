import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { calculerGraphique } from '../src/cibles/commun/graphique/geometrie.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { chromium, construireWeb, ecrireStatique, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';
import { erreurs, programme } from './analyse/aide.js';

/** « graphique en courbe douce et remplie ventes … » : la courbe passe par les mêmes points, arrondie, avec un fond qui s'efface. */
const page = (ligne: string, ...avant: string[]) => programme(...avant, 'page "accueil" :', '>titre "Ventes"',
  '>variable ventes = [fiche avec mois "Janvier" et montant 120, fiche avec mois "Février" et montant 180, fiche avec mois "Mars" et montant 150]', `>${ligne}`);
const TROUEE = 'graphique en courbe douce et remplie [fiche avec mois "A" et montant 1, fiche avec mois "B" et montant 4, fiche avec mois "C" et montant rien, fiche avec mois "D" et montant 2, fiche avec mois "E" et montant 5] avec etiquette mois et valeur montant et description "Un mois manque."';
const DOUCE = 'graphique en courbe douce et remplie ventes avec etiquette mois et valeur montant et description "Les ventes montent."';
const DROITE = DOUCE.replace('douce et remplie ', '');
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' } as never;
const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return r.application! as never;
};
const dansLaPage = (f: Map<string, unknown>) => [...f].filter(([n]) => /(PageAccueil\.\w+|couches\/accueil\.js|pages\/accueil\.js)$/.test(n)).map(([, v]) => String(v)).join('\n');

describe('la géométrie : la même pour le site, le bureau et les pages dessinées', () => {
  const config = { genre: 'courbe' as const, etiquette: 'm', series: [{ nom: 'V', valeur: 'v' }] };
  const lignes = (valeurs: (number | null)[]) => valeurs.map((v, i) => ({ m: `M${i}`, v }));
  const formes = (valeurs: (number | null)[], c = {}) => calculerGraphique({ ...config, ...c }, lignes(valeurs), String, 640).formes;
  const douce = { douce: true, remplie: true };

  it('passe par les mêmes points et garde ses repères ; le fond descend jusqu’à zéro, dessiné dessous', () => {
    const droite = formes([1, 5, 2, 2]);
    const f = formes([1, 5, 2, 2], douce);
    expect(f.filter((x) => x.role === 'repere')).toEqual(droite.filter((x) => x.role === 'repere'));
    const courbe = f.find((x) => x.role === 'courbe') as { d: string };
    const points = (droite.find((x) => x.role === 'courbe') as { d: string }).d.replace('M ', '').split(' L ');
    expect(courbe.d.startsWith(`M ${points[0]} C `)).toBe(true);
    expect(courbe.d.split(' C ').slice(1).map((s) => s.split(' ').slice(4).join(' '))).toEqual(points.slice(1));
    const aire = f.find((x) => x.role === 'aire') as { d: string };
    const zero = (f.find((x) => x.role === 'axe') as { y1: number }).y1;
    expect(aire.d).toBe(`${courbe.d} L ${points[3]!.split(' ')[0]} ${zero} L ${points[0]!.split(' ')[0]} ${zero} Z`);
    expect(f.findIndex((x) => x.role === 'aire')).toBeLessThan(f.findIndex((x) => x.role === 'courbe'));
  });
  it('n’invente jamais un sommet : entre deux valeurs, la courbe reste entre elles', () => {
    for (const valeurs of [[0, 0, 10, 10, 0], [1, 100, 99, 100, 1], [-5, 5, -5], [3, 3, 3], [0, 1, 1000, 1001]]) {
      const d = (formes(valeurs, douce).find((x) => x.role === 'courbe') as { d: string }).d;
      const [depart, ...morceaux] = d.replace('M ', '').split(' C ').map((s) => s.split(' ').map(Number));
      let y0 = depart![1]!;
      for (const [, a, , b, , y1] of morceaux as [number, number, number, number, number, number][]) {
        for (let t = 0; t <= 1; t += 0.05) {
          const y = (1 - t) ** 3 * y0 + 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3 * y1;
          expect(y).toBeGreaterThanOrEqual(Math.min(y0, y1) - 0.05);
          expect(y).toBeLessThanOrEqual(Math.max(y0, y1) + 0.05);
        }
        y0 = y1;
      }
    }
  });
  it('une valeur qui manque coupe la courbe et son fond ; un point seul n’a que son repère', () => {
    const f = formes([1, 2, null, 4, null, 5, 6], douce);
    expect(f.filter((x) => x.role === 'courbe')).toHaveLength(2);
    expect(f.filter((x) => x.role === 'aire')).toHaveLength(2);
    expect(f.filter((x) => x.role === 'repere')).toHaveLength(5);
  });
  it('sans les deux mots, rien ne change', () => {
    expect(formes([1, 5, 2]).some((x) => x.role === 'aire')).toBe(false);
    expect((formes([1, 5, 2]).find((x) => x.role === 'courbe') as { d: string }).d).toMatch(/^M [\d.]+ [\d.]+( L [\d.]+ [\d.]+){2}$/);
  });
});

describe('la phrase', () => {
  it('se lit, seule ou avec plusieurs séries', () => {
    expect(erreurs(page(DOUCE))).toEqual([]);
    expect(erreurs(page('graphique en courbe douce et remplie ventes avec etiquette mois et description "Deux séries." :') + '\n        serie "Ventes" valeur montant avec couleur bleu\n        serie "Bis" valeur montant')).toEqual([]);
  });
  it('une liste qui s’appelle « douce » reste une liste', () => {
    const source = programme('page "accueil" :', '>titre "A"', '>variable douce = [1, 2]', '>graphique en courbe douce avec description "Deux points."');
    expect(erreurs(source)).toEqual([]);
    expect((application(source) as any).ecrans[0].vue.find((n: any) => n.type === 'graphique').remplie).toBeUndefined();
  });
  it('« douce » ou « remplie » seule : le message donne la phrase entière', () => {
    const dit = (ligne: string) => compiler(page(ligne)).diagnostics.map((d) => d.message).join('\n');
    for (const mot of ['douce', 'remplie', 'remplie et douce']) expect(dit(DOUCE.replace('douce et remplie', mot))).toMatch(/graphique en courbe douce et remplie/);
    expect(dit(DOUCE.replace('en courbe', 'en barres'))).toMatch(/graphique en courbe douce et remplie/);
  });
});

describe('chaque cible', () => {
  const cibles: [string, (a: never) => Map<string, unknown>, RegExp][] = [
    ['web', (a) => genererProjetMoteur(a, options), /douce: true, remplie: true/],
    ['statique', (a) => genererProjetStatique(a, options), /douce: true, remplie: true/],
    ['apple', (a) => genererProjetApple(a, options).fichiers, /GraphiqueHumalis\([^\n]*adoucie: true/],
    ['android', (a) => genererProjetAndroid(a, options).fichiers, /GraphiqueHumalis\([^\n]*adoucie = true/],
    ['windows', (a) => genererProjetWindows(a, options).fichiers, /GraphiqueFabrique\.Creer\([^\n]*adoucie: true/],
  ];
  for (const [nom, produire, motif] of cibles) {
    it(`${nom} : la page le demande, et une courbe droite ne change pas`, () => {
      expect(dansLaPage(produire(application(page(DOUCE))))).toMatch(motif);
      expect(dansLaPage(produire(application(page(DROITE))))).not.toMatch(/douce|adoucie|remplie/);
    });
  }
  it('une page dessinée sur Apple : la géométrie du site, et le style de chaque partie', () => {
    const f = genererProjetApple(application(page(DOUCE).replace('page "accueil" :', 'page "accueil" dessinee pour 390 par 800 :')), options).fichiers;
    expect(dansLaPage(f)).toMatch(/GraphiqueDessineHumalis\([^\n]*adoucie: true, styles: \[/);
  });
});

describe.skipIf(SANS_NAVIGATEUR)('dans un navigateur', () => {
  const sites: Record<string, Site> = {};
  let nav: any;
  const source = page(DOUCE) + `\n    ${DROITE}\n    ${TROUEE}`;
  beforeAll(async () => {
    sites.web = await servir(await construireWeb('courbe-douce-web', projetWeb(source)));
    sites.statique = await servir(ecrireStatique('courbe-douce-statique', genererProjetStatique(application(source), options) as never));
    nav = await chromium();
  }, 240_000);
  afterAll(async () => { await nav?.close(); for (const s of Object.values(sites)) await s.fermer(); });
  for (const cible of ['web', 'statique']) {
    it(`${cible} : le fond est peint sous la courbe, large et étroit ; la courbe droite n’en a pas`, async () => {
      for (const width of [1000, 390]) {
        const p = await (await nav.newContext({ viewport: { width, height: 900 } })).newPage();
        const fautes: string[] = [];
        p.on('pageerror', (e: Error) => fautes.push(e.message));
        await p.goto(sites[cible]!.url);
        await p.waitForTimeout(500);
        const lu = await p.evaluate(() => [...document.querySelectorAll('figure')].map((f) => {
          const aire = [...f.querySelectorAll('.humalis-graphique-aire')].find((a) => (a as SVGGraphicsElement).getClientRects().length > 0) as SVGPathElement | undefined;
          if (!aire) return null;
          const fond = document.getElementById(/#([^"')]+)/.exec(getComputedStyle(aire).fill)![1]!)!;
          const arret = fond.querySelector('stop')!;
          return { visible: fond.getClientRects !== undefined && aire.getBBox().height > 20, couleur: getComputedStyle(arret).stopColor, trait: getComputedStyle(f.querySelector('.humalis-graphique-courbe')!).stroke };
        }));
        expect(lu).toHaveLength(3);
        expect(lu[0]!.visible).toBe(true);
        expect(lu[0]!.couleur).toBe(lu[0]!.trait);
        expect(lu[1]).toBeNull();
        const doubles = await p.evaluate(() => { const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); return ids.filter((id, i) => ids.indexOf(id) !== i); });
        expect(doubles).toEqual([]);
        expect(fautes).toEqual([]);
        await p.close();
      }
    }, 60_000);
  }
});
