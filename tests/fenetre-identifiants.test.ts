import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { programme } from './analyse/aide.js';
import { chromium, construireWeb, ecrireStatique, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';

/**
 * Une « fenetre » dans un composant répété donnait le même identifiant de titre à chaque ligne (500 fois dans une longue liste), et
 * aria-labelledby visait la première. Chaque exemplaire a maintenant ses propres identifiants.
 */
const SOURCE = () => programme('composant "Fiche" :', '>parametre libelle', '>bouton "Ouvrir {libelle}" avec nom "ouvrir"', '>quand l\'utilisateur clique sur "ouvrir" :', '>>montrer "Détail"',
  '>fenetre "Détail" avec description "La fiche" :', '>>texte libelle', '', 'page "accueil" :', '>titre "Essai"', '>variable noms = ["a", "b", "c"]', '>pour chaque n dans noms :', '>>Fiche avec libelle n');

describe.skipIf(SANS_NAVIGATEUR)('une fenêtre dans un composant répété : des identifiants uniques', () => {
  const sites: Record<string, Site> = {};
  let nav: any;
  beforeAll(async () => {
    sites.web = await servir(await construireWeb('fenetres-web', projetWeb(SOURCE())));
    sites.statique = await servir(ecrireStatique('fenetres-statique', genererProjetStatique(compiler(SOURCE()).application! as never, { nom: 'essai', source: 'a.humalis' } as never) as never));
    nav = await chromium();
  }, 180_000);
  afterAll(async () => { await nav?.close(); for (const s of Object.values(sites)) await s.fermer(); });

  for (const cible of ['web', 'statique']) {
    it(`${cible} : trois fenêtres, trois titres, chacune nommée par le sien`, async () => {
      const page = await (await nav.newContext()).newPage();
      const fautes: string[] = [];
      page.on('pageerror', (e: Error) => fautes.push(e.message));
      await page.goto(sites[cible]!.url);
      await page.waitForTimeout(500);
      const lu = await page.evaluate(() => [...document.querySelectorAll('dialog')].map((d) => ({
        titre: d.getAttribute('aria-labelledby'), description: d.getAttribute('aria-describedby'),
        nomme: document.getElementById(d.getAttribute('aria-labelledby')!)?.closest('dialog') === d,
        decrit: document.getElementById(d.getAttribute('aria-describedby')!)?.closest('dialog') === d,
      })));
      expect(lu).toHaveLength(3);
      expect(new Set(lu.map((d) => d.titre)).size).toBe(3);
      expect(new Set(lu.map((d) => d.description)).size).toBe(3);
      expect(lu.every((d) => d.nomme && d.decrit)).toBe(true);
      const ids = await page.evaluate(() => [...document.querySelectorAll('[id]')].map((e) => e.id));
      expect(ids.length).toBe(new Set(ids).size);
      // Le site statique ne joue pas encore les événements d'un composant (défaut à part) : seule la page web est sans faute.
      if (cible === 'web') expect(fautes).toEqual([]);
    }, 60_000);
  }
});
