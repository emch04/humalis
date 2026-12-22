import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { chromium, construireWeb, ecrireStatique, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * Un « calcul » écrit dans un « si », une boucle ou un bloc n'existait que dans l'affichage de ce bloc : un événement du
 * même bloc qui le lisait arrêtait la page (« t is not defined »), une valeur de départ de champ l'arrêtait à l'ouverture, et
 * Swift, Kotlin et C# refusaient le projet. L'événement refait maintenant les calculs de son bloc, comme il lirait un
 * calcul de la page.
 */
const DEBUT = [
  'type Dossier :', '>nom : texte', '>prix : nombre', '',
  'page "detail" avec parametre id :', '>titre "Détail {id}"', '',
  'page "accueil" :', '>titre "Essai"', '>variable choisie = 7', '>variable vu = "rien"',
  '>variable dossiers = [Dossier avec nom "a" et prix 3, Dossier avec nom "b" et prix 4]', '>texte "Vu : [{vu}]"',
];
const PAGE = programme(
  ...DEBUT,
  // Dans un « si » : un clic, un calcul qui en lit un autre, un « si » dans un « si ».
  '>si choisie est superieur a 5 :',
  '>>calcul double = choisie * 2',
  '>>calcul f = element 1 de dossiers',
  '>>texte "double {double}"',
  '>>bouton "Si"', '>>quand l\'utilisateur clique sur "Si" :', '>>>changer vu par "si {double} {f.nom}"',
  '>>si double est superieur a 1 :', '>>>calcul triple = double + choisie',
  '>>>bouton "Nid"', '>>>quand l\'utilisateur clique sur "Nid" :', '>>>>changer vu par "nid {triple}"',
  // La valeur de départ d'un champ, et la saisie.
  '>>champ "Prénom" avec valeur f.nom', '>>quand l\'utilisateur ecrit dans "Prénom" :', '>>>changer vu par "{champ "Prénom"} de {f.nom}"',
  // Un formulaire.
  '>>formulaire "envoi" :', '>>>champ "Ville" avec obligatoire', '>>>bouton "Envoyer"',
  '>>quand le formulaire "envoi" est soumis :', '>>>changer vu par "{champ "Ville"} {double}"',
  // L'événement change ce que le calcul lit : il lit ensuite la nouvelle valeur, comme avec un calcul de la page.
  '>>bouton "Change"', '>>quand l\'utilisateur clique sur "Change" :', '>>>variable avant = double', '>>>changer choisie par 100', '>>>changer vu par "{avant} puis {double}"',
  '>sinon :', '>>calcul moitie = choisie / 2', '>>bouton "Sinon"', '>>quand l\'utilisateur clique sur "Sinon" :', '>>>changer vu par "sinon {moitie}"',
  '>bouton "Baisser"', '>quand l\'utilisateur clique sur "Baisser" :', '>>changer choisie par 4',
  // Dans une boucle : la ligne et son calcul.
  '>pour chaque d dans dossiers :', '>>calcul cher = d.prix * 10',
  '>>bouton "Ligne {d.nom}" avec nom "ligne"', '>>quand l\'utilisateur clique sur "ligne" :', '>>>changer vu par "ligne {d.nom} {cher}"',
  '>>si d.prix est superieur a 3 :', '>>>calcul tres_cher = cher + 1', '>>>bouton "Plus {d.nom}" avec nom "plus"', '>>>quand l\'utilisateur clique sur "plus" :', '>>>>changer vu par "plus {tres_cher}"',
  // Dans un bloc : une boucle dans l'événement, et un bouton qui mène à une page.
  '>bloc :', '>>calcul noms = transformer dossiers avec (d donne d.nom)',
  '>>bouton "Bloc"', '>>quand l\'utilisateur clique sur "Bloc" :', '>>>changer vu par "bloc"', '>>>pour chaque n dans noms :', '>>>>changer vu par "{vu} {n}"',
  '>>calcul dernier = element 2 de noms', '>>bouton "Voir" vers "detail" avec id dernier',
  // Une variable du bloc, changée par un événement du bloc.
  '>bloc :', '>>variable saisie = ""', '>>champ "Chercher"', '>>quand l\'utilisateur ecrit dans "Chercher" :', '>>>changer saisie par champ "Chercher"', '>>texte "Cherché : [{saisie}]"',
);
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' } as never;
const accueil = (fichiers: Map<string, unknown>) => [...fichiers].filter(([n]) => /PageAccueil\.(swift|kt|cs)$/.test(n)).map(([, v]) => String(v)).join('\n');
const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return r.application!;
};

describe.skipIf(SANS_NAVIGATEUR)('un calcul de bloc lu par un événement : dans un navigateur', () => {
  const sites: Record<string, Site> = {};
  let nav: any;
  beforeAll(async () => {
    sites.web = await servir(await construireWeb('calcul-bloc-web', projetWeb(PAGE)));
    sites.statique = await servir(ecrireStatique('calcul-bloc-statique', genererProjetStatique(application(PAGE) as never, options) as never));
    nav = await chromium();
  }, 240_000);
  afterAll(async () => { await nav?.close(); for (const s of Object.values(sites)) await s.fermer(); });

  for (const cible of ['web', 'statique']) {
    it(`${cible} : clic, saisie, formulaire, valeur de départ, boucle et lien`, async () => {
      const page = await (await nav.newContext()).newPage();
      const fautes: string[] = [];
      page.on('pageerror', (e: Error) => fautes.push(e.message));
      await page.goto(sites[cible]!.url);
      await page.waitForTimeout(400);
      const vu = async () => { await page.waitForTimeout(120); return /Vu : \[(.*?)\]/.exec((await page.locator('main').innerText()).replace(/\s+/g, ' '))?.[1]; };
      const cliquer = async (nom: string) => { await page.getByRole('button', { name: nom, exact: true }).click(); return vu(); };
      expect(fautes).toEqual([]);
      expect(await page.getByLabel('Prénom').inputValue()).toBe('a');
      expect(await cliquer('Si')).toBe('si 14 a');
      expect(await cliquer('Nid')).toBe('nid 21');
      await page.getByLabel('Prénom').fill('Zoé');
      expect(await vu()).toBe('Zoé de a');
      await page.getByLabel('Ville').fill('Lyon');
      expect(await cliquer('Envoyer')).toBe('Lyon 14');
      expect(await cliquer('Ligne a')).toBe('ligne a 30');
      expect(await cliquer('Ligne b')).toBe('ligne b 40');
      expect(await cliquer('Plus b')).toBe('plus 41');
      expect(await cliquer('Bloc')).toBe('bloc a b');
      await page.getByLabel('Chercher').fill('livre');
      await page.waitForTimeout(120);
      expect(await page.locator('main').innerText()).toMatch(/Cherché\s: \[livre\]/);
      expect(await cliquer('Change')).toBe('14 puis 200');
      await cliquer('Baisser');
      expect(await cliquer('Sinon')).toBe('sinon 2');
      await page.getByRole('button', { name: 'Voir', exact: true }).click();
      await page.waitForTimeout(400);
      expect(await page.locator('main').innerText()).toContain('Détail b');
      expect(fautes).toEqual([]);
    }, 120_000);
  }
});

describe('un calcul de bloc lu par un événement : les applications', () => {
  it('deux chargements qui lisent le même calcul : chacun a le sien', () => {
    const lire = (n: number) => ['>>quand la page se charge :', `>>>changer vu par "${n} {double}"`];
    const source = programme(...DEBUT, '>si choisie est superieur a 5 :', '>>calcul double = choisie * 2', '>>texte "{double}"', ...lire(1), ...lire(2));
    const web = String(projetWeb(source).get('src/couches/accueil.js'));
    const chargement = /function auChargement\(\) \{\n([\s\S]*?)\n {2}\}/.exec(web)![1]!;
    expect(chargement.match(/const double_? = /g)).toHaveLength(2);
    // Le même nom deux fois dans la même portée arrêtait tout le script.
    expect(() => new Function(chargement)).not.toThrow();
  });

  // La fonction de l'événement refait le calcul avant de le lire.
  it('Apple, Android et Windows : la fonction du clic a ses calculs', () => {
    const a = () => application(PAGE);
    const swift = accueil(genererProjetApple(a() as never, options).fichiers);
    expect(/func quandCliqueNid\(\)[\s\S]*?\n {2}\}/.exec(swift)![0]).toMatch(/let double_?: [\s\S]*let triple: [\s\S]*vu = /);
    expect(/func quandCliqueLigne\([\s\S]*?\n {2}\}/.exec(swift)![0]).toMatch(/let cher: /);
    const kotlin = accueil(genererProjetAndroid(a() as never, options).fichiers);
    expect(/fun quandCliqueNid\(\)[\s\S]*?\n {2,4}\}/.exec(kotlin)![0]).toMatch(/var double[\s\S]*var triple[\s\S]*vu = /);
    const cs = accueil(genererProjetWindows(a() as never, options).fichiers);
    expect(/Task QuandCliqueBoutonNid\(\)[\s\S]*?\n {4}\}/.exec(cs)![0]).toMatch(/double[\s\S]*triple[\s\S]*vu\.Ecrire/);
  });

  it('un événement qui ne lit pas les calculs de son bloc ne change pas', () => {
    const r = application(programme(...DEBUT, '>si choisie est superieur a 5 :', '>>calcul double = choisie * 2', '>>texte "{double}"', '>>bouton "Seul"', '>>quand l\'utilisateur clique sur "Seul" :', '>>>changer vu par "seul"'));
    expect(r.ecrans.find((e) => e.nom === 'accueil')!.gestionnaires[0]!.actions).toHaveLength(1);
  });

  it('le chargement de la page ne connaît pas la ligne d’une boucle : le compilateur le dit', () => {
    const lignes = ['>pour chaque d dans dossiers :', '>>calcul cher = d.prix * 10', '>>texte "{cher}"'];
    for (const lu of ['d.nom', 'cher']) {
      expect(erreurs(programme(...DEBUT, ...lignes, '>>quand la page se charge :', `>>>changer vu par "{${lu}}"`)).join('\n')).toMatch(/« quand la page se charge » .*« (d|cher) ».*composant/);
    }
    expect(erreurs(programme(...DEBUT, ...lignes, '>>quand la page se charge :', '>>>changer vu par "a"'))).toEqual([]);
  });
});
