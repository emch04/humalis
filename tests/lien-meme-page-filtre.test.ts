import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { chromium, construireWeb, ecrireStatique, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * Un lien vers la même page avec un autre filtre est une navigation : « quand la page se charge » repart, comme après
 * un rechargement. Avant, sur le web, seule l'adresse changeait : une page qui recopie un filtre au chargement gardait
 * l'ancien état. Les flèches de l'historique font de même ; « changer fiche par … » reste un changement dans la page.
 */
const PROGRAMME = programme(
  'variable choisie = "" avec partagee',
  'page "accueil" avec filtre fiche :',
  '>variable chargements = 0',
  '>quand la page se charge :',
  '>>changer chargements par chargements + 1',
  '>>si fiche n\'est pas rien :',
  '>>>changer choisie par fiche',
  '>>sinon :',
  '>>>changer choisie par ""',
  '>titre "Essai"',
  '>texte "Chargements : {chargements}"',
  '>si choisie est egal a "" :',
  '>>lien "Ouvrir la fiche 1" vers "accueil" avec fiche "f1"',
  '>sinon :',
  '>>texte "Fiche ouverte : {choisie}"',
  '>>lien "Retour" vers "accueil"',
  '>bouton "Filtre f2"',
  '>quand l\'utilisateur clique sur "Filtre f2" :',
  '>>changer fiche par "f2"',
  '>texte "Filtre : {fiche}"',
);
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' } as never;

const tout = (f: Map<string, unknown>, motif: RegExp) => [...f].filter(([n, c]) => motif.test(n) && typeof c === 'string').map(([, c]) => String(c)).join('\n');

it('le programme se compile', () => {
  expect(erreurs(PROGRAMME)).toEqual([]);
});

it('Apple : la page d’entrée empilée par un lien avec un filtre lance son chargement ; la racine garde sa règle', () => {
  const swift = tout(genererProjetApple(compiler(PROGRAMME).application!, options).fichiers, /\.swift$/);
  // Avant, « static let accueilHumalis: Route = .accueil » : Swift le refusait, la page d'entrée à filtres ne se construisait pas.
  expect(swift).toContain('static let accueilHumalis: Route = .accueil()');
  // Chaque page posée dans la pile sait si elle est couverte : la racine l'est dès que la pile n'est plus vide, celle du dessus ne l'est pas.
  expect(swift).toMatch(/EtageHumalis\(cachee: \{ !Routeur\.commun\.chemin\.isEmpty \}\) \{ PageAccueil\(\) \}\s*\.navigationDestination\(for: Route\.self\) \{ route in route\.etage\./);
  expect(swift).toContain('.tacheHumalis(auRetour: true) { await auChargement() }');
});

it('Android : le chargement repart quand le filtre reçu par l’adresse change', () => {
  const kt = tout(genererProjetAndroid(compiler(PROGRAMME).application!, options).fichiers, /PageAccueil\.kt$/);
  expect(kt).toContain('LaunchedEffect(fiche_Lu, toursDePageHumalis()) { auChargement() }');
});

describe.skipIf(SANS_NAVIGATEUR)('un lien vers la même page avec un autre filtre : dans un navigateur', () => {
  const sites: Record<string, Site> = {};
  let nav: any;
  beforeAll(async () => {
    sites.web = await servir(await construireWeb('lien-filtre-web', projetWeb(PROGRAMME)));
    sites.statique = await servir(ecrireStatique('lien-filtre-statique', genererProjetStatique(compiler(PROGRAMME).application! as never, options) as never));
    nav = await chromium();
  }, 240_000);
  afterAll(async () => { await nav?.close(); for (const s of Object.values(sites)) await s.fermer(); });

  for (const cible of ['web', 'statique']) {
    it(`${cible} : le lien, le retour, puis les flèches de l’historique relancent le chargement`, async () => {
      const page = await (await nav.newContext()).newPage();
      const fautes: string[] = [];
      page.on('pageerror', (e: Error) => fautes.push(e.message));
      const texte = async () => (await page.locator('main').innerText()).replace(/\s+/g, ' ');
      await page.goto(sites[cible]!.url);
      await page.waitForTimeout(400);
      expect(await texte()).toContain('Ouvrir la fiche 1');

      await page.getByText('Ouvrir la fiche 1').click();
      await page.waitForTimeout(500);
      expect(page.url()).toContain('fiche=f1');
      expect(await texte()).toContain('Fiche ouverte : f1');

      await page.getByText('Retour').click();
      await page.waitForTimeout(500);
      expect(await texte()).toContain('Ouvrir la fiche 1');

      await page.goBack();
      await page.waitForTimeout(500);
      expect(await texte()).toContain('Fiche ouverte : f1');
      await page.goBack();
      await page.waitForTimeout(500);
      expect(await texte()).toContain('Ouvrir la fiche 1');
      expect(fautes).toEqual([]);
    }, 120_000);
  }

  for (const cible of ['web', 'statique']) it(`${cible} : « changer fiche par … » reste dans la page, sans relancer le chargement`, async () => {
    const page = await (await nav.newContext()).newPage();
    await page.goto(sites[cible]!.url);
    await page.waitForTimeout(400);
    const texte = async () => (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    expect(await texte()).toContain('Chargements : 1');
    await page.getByText('Filtre f2').click();
    await page.waitForTimeout(400);
    expect(page.url()).toContain('fiche=f2');
    expect(await texte()).toContain('Filtre : f2');
    expect(await texte()).toContain('Chargements : 1');
    await page.goBack();
    await page.waitForTimeout(400);
    expect(await texte()).toContain('Chargements : 1');
    expect(await texte()).not.toContain('Filtre : f2');
  }, 120_000);
});
