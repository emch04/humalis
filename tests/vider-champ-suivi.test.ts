import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { chromium, construireWeb, ecrireStatique, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * Un champ suivi par « quand l'utilisateur ecrit dans », hors d'un formulaire, se vide par « vider champ "…" » : la
 * saisie disparaît, l'événement ne part pas, et la personne peut écrire de nouveau.
 */
const PROGRAMME = programme(
  'page "accueil" :',
  '>variable saisie = ""',
  '>titre "Essai"',
  '>champ "Ressource"',
  '>quand l\'utilisateur ecrit dans "Ressource" :',
  '>>changer saisie par champ "Ressource"',
  '>texte "Saisie : [{saisie}]"',
  '>bouton "Vider"',
  '>quand l\'utilisateur clique sur "Vider" :',
  '>>vider champ "Ressource"',
  '>>changer saisie par ""',
);
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' } as never;

it('le programme se compile', () => {
  expect(erreurs(PROGRAMME)).toEqual([]);
});

describe.skipIf(SANS_NAVIGATEUR)('vider un champ suivi par « ecrit dans » : dans un navigateur', () => {
  const sites: Record<string, Site> = {};
  let nav: any;
  beforeAll(async () => {
    sites.web = await servir(await construireWeb('vider-champ-web', projetWeb(PROGRAMME)));
    sites.statique = await servir(ecrireStatique('vider-champ-statique', genererProjetStatique(compiler(PROGRAMME).application! as never, options) as never));
    nav = await chromium();
  }, 240_000);
  afterAll(async () => { await nav?.close(); for (const s of Object.values(sites)) await s.fermer(); });

  for (const cible of ['web', 'statique']) {
    it(`${cible} : écrire, vider, puis écrire de nouveau`, async () => {
      const page = await (await nav.newContext()).newPage();
      const fautes: string[] = [];
      page.on('pageerror', (e: Error) => fautes.push(e.message));
      await page.goto(sites[cible]!.url);
      await page.waitForTimeout(400);
      const champ = page.getByLabel('Ressource');
      const texte = async () => (await page.locator('main').innerText()).replace(/\s+/g, ' ');
      await champ.fill('abc');
      await page.waitForTimeout(200);
      expect(await texte()).toContain('Saisie : [abc]');
      await page.getByText('Vider').click();
      await page.waitForTimeout(200);
      expect(await champ.inputValue()).toBe('');
      expect(await texte()).toContain('Saisie : []');
      await champ.pressSequentially('xy');
      await page.waitForTimeout(200);
      expect(await champ.inputValue()).toBe('xy');
      expect(await texte()).toContain('Saisie : [xy]');
      expect(fautes).toEqual([]);
    }, 120_000);
  }
});
