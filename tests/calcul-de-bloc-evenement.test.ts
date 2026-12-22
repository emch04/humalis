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
/** Un calcul de bloc se lit au moment où il sert, comme un calcul de la page : jamais avant le « si » qui le protège, jamais figé. */
const MOMENT = programme(
  'type Dossier :', '>nom : texte', '',
  'page "accueil" avec filtre rayon :', '>titre "Essai"', '>variable choisie = 7', '>variable vu = "rien"', '>variable autre = 0',
  '>variable dossiers = [Dossier avec nom "a"]', '>texte "Vu : [{vu}]"',
  '>bloc :', '>>calcul premier = element 1 de dossiers', '>>calcul double = choisie * 2', '>>calcul rayon_lu = "rayon {rayon}"',
  '>>bouton "Vider"', '>>quand l\'utilisateur clique sur "Vider" :', '>>>changer dossiers par []', '>>>changer vu par "vide"', '>>>si nombre de dossiers est superieur a 0 :', '>>>>changer vu par premier.nom',
  '>>bouton "Vide deja"', '>>quand l\'utilisateur clique sur "Vide deja" :', '>>>changer vu par "passe"', '>>>si nombre de dossiers est superieur a 0 :', '>>>>changer vu par "{premier.nom}"',
  '>>bouton "Plus tard"', '>>quand l\'utilisateur clique sur "Plus tard" :', '>>>apres 1 seconde :', '>>>>changer vu par "tard {double}"', '>>>changer choisie par 100',
  '>>bouton "Pause"', '>>quand l\'utilisateur clique sur "Pause" :', '>>>attendre 1 seconde', '>>>changer vu par "pause {double}"',
  '>>bouton "Mettre 3"', '>>quand l\'utilisateur clique sur "Mettre 3" :', '>>>changer choisie par 3',
  '>>bouton "Rayon"', '>>quand l\'utilisateur clique sur "Rayon" :', '>>>changer rayon par "livres"', '>>>changer vu par rayon_lu',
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

describe.skipIf(SANS_NAVIGATEUR)('un calcul de bloc se lit au moment où il sert', () => {
  const sites: Record<string, Site> = {};
  let nav: any;
  beforeAll(async () => {
    sites.web = await servir(await construireWeb('calcul-moment-web', projetWeb(MOMENT)));
    sites.statique = await servir(ecrireStatique('calcul-moment-statique', genererProjetStatique(application(MOMENT) as never, options) as never));
    nav = await chromium();
  }, 240_000);
  afterAll(async () => { await nav?.close(); for (const s of Object.values(sites)) await s.fermer(); });
  for (const cible of ['web', 'statique']) {
    it(`${cible} : après un « si », une minuterie, une attente et un filtre`, async () => {
      const page = await (await nav.newContext()).newPage();
      const fautes: string[] = [];
      page.on('pageerror', (e: Error) => fautes.push(e.message));
      page.on('console', (m: any) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) fautes.push(m.text()); });
      await page.goto(sites[cible]!.url);
      await page.waitForTimeout(400);
      const vu = async () => /Vu : \[(.*?)\]/.exec((await page.locator('main').innerText()).replace(/\s+/g, ' '))?.[1];
      const cliquer = async (nom: string, attente = 150) => { await page.getByRole('button', { name: nom, exact: true }).click(); await page.waitForTimeout(attente); return vu(); };
      expect(await cliquer('Rayon')).toBe('rayon livres');
      expect(await cliquer('Plus tard', 1300)).toBe('tard 200');
      await page.getByRole('button', { name: 'Pause', exact: true }).click();
      await cliquer('Mettre 3', 1300);
      expect(await vu()).toBe('pause 6');
      expect(await cliquer('Vider')).toBe('vide');
      expect(await cliquer('Vide deja')).toBe('passe');
      expect(fautes).toEqual([]);
    }, 60_000);
  }
});

describe('un calcul de bloc lu par un événement : les applications', () => {
  it('deux chargements lisent le même calcul, chacun à sa place', () => {
    const lire = (n: number) => ['>>quand la page se charge :', `>>>changer vu par "${n} {double}"`];
    const source = programme(...DEBUT, '>si choisie est superieur a 5 :', '>>calcul double = choisie * 2', '>>texte "{double}"', ...lire(1), ...lire(2));
    const web = String(projetWeb(source).get('src/couches/accueil.js'));
    const chargement = /function auChargement\(\) \{\n([\s\S]*?)\n {2}\}/.exec(web)![1]!;
    expect(chargement.match(/choisie\.v \* 2/g)).toHaveLength(2);
    expect(() => new Function(chargement)).not.toThrow();
  });

  // Là où le calcul est lu, chaque cible lit son expression.
  it('Apple, Android et Windows : le clic lit le calcul là où il sert', () => {
    const a = () => application(PAGE);
    const swift = accueil(genererProjetApple(a() as never, options).fichiers);
    expect(/func quandCliqueNid\(\)[\s\S]*?\n {2}\}/.exec(swift)![0]).toMatch(/vu = .*choisie \* 2.*\+ choisie/);
    expect(/func quandCliqueLigne\([\s\S]*?\n {2}\}/.exec(swift)![0]).toMatch(/vu = .*d\.prix \* 10/);
    const kotlin = accueil(genererProjetAndroid(a() as never, options).fichiers);
    expect(/fun quandCliqueNid\(\)[\s\S]*?\n {2,4}\}/.exec(kotlin)![0]).toMatch(/vu = .*choisie.*2.*choisie/);
    const cs = accueil(genererProjetWindows(a() as never, options).fichiers);
    expect(/Task QuandCliqueBoutonNid\(\)[\s\S]*?\n {4}\}/.exec(cs)![0]).toMatch(/vu\.Ecrire\(.*choisie\.Lire\(\).*2.*choisie\.Lire\(\)/);
  });

  it('un calcul que seul un événement lit n’est pas évalué par l’affichage', () => {
    const source = programme(...DEBUT, '>bloc :', '>>calcul premier = element 1 de dossiers', '>>calcul nom_du_premier = premier.nom', '>>calcul montre = choisie * 2', '>>texte "{montre}"', '>>bouton "Lire"', '>>quand l\'utilisateur clique sur "Lire" :', '>>>changer vu par nom_du_premier');
    for (const generer of [genererProjetApple, genererProjetAndroid, genererProjetWindows]) {
      const code = accueil(generer(application(source) as never, options).fichiers);
      expect(code).not.toMatch(/premier/i);
      expect(code).toMatch(/montre/);
    }
  });

  it('« en meme temps » garde ses seules branches, et la suite lit la valeur du moment', () => {
    const source = programme(...DEBUT.slice(0, 7), 'source "api" :', '>adresse "https://api.exemple.org"', '', ...DEBUT.slice(7),
      '>variable lue = 0', '>bloc :', '>>calcul double = choisie * 2', '>>bouton "Lire"', '>>quand l\'utilisateur clique sur "Lire" :',
      '>>>en meme temps :', '>>>>envoyer requete vers "/un" de la source "api" dans choisie', '>>>>envoyer requete vers "/deux" de la source "api" dans lue', '>>>changer vu par "{double}"');
    const actions = application(source).ecrans.find((e) => e.nom === 'accueil')!.gestionnaires.at(-1)!.actions as unknown as { type: string; corps: { type: string }[] }[];
    expect(actions.map((x) => x.type)).toEqual(['enMemeTemps', 'affectation']);
    expect(actions[0]!.corps.map((x) => x.type)).toEqual(['requete', 'requete']);
    expect(JSON.stringify(actions[1])).toContain('"nom":"choisie"');
  });

  it('un calcul ne se change pas et ne s’envoie pas comme un fichier : le compilateur le dit', () => {
    const avec = (...corps: string[]) => erreurs(programme(...DEBUT, '>bloc :', '>>calcul noms = transformer dossiers avec (d donne d.nom)', '>>bouton "Lire"', '>>quand l\'utilisateur clique sur "Lire" :', ...corps));
    for (const action of ['ajouter "c" a noms', 'retirer "a" de noms', 'changer noms par []']) expect(avec(`>>>${action}`).join('\n'), action).toMatch(/noms/);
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
