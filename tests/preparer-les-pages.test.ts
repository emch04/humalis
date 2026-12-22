import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, construireWeb, programme, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';

/**
 * Les pages dont le lien est à l'écran se préparent une par une quand la page ne fait plus rien : le premier clic n'attend plus ni la
 * page ni son code. Un lien plus bas que l'écran attend qu'on y arrive ; une connexion économe ne prépare rien.
 */
const PROGRAMME = programme(
  'page "accueil" a l\'adresse "/" :', '>titre "Accueil"', '>lien "Proche" vers "proche"', '>bloc avec style "loin" :', '>>lien "Lointain" vers "lointain"', '',
  'page "proche" :', '>titre "Proche"', '>lien "Suivant" vers "suivant"', '', 'page "suivant" :', '>titre "Suivant"', '', 'page "lointain" :', '>titre "Lointain"', '',
  'style "loin" :', '>marge 4000 0 0 0',
);

describe.skipIf(SANS_NAVIGATEUR)('préparer les pages visibles, dans Chromium', () => {
  let site: Site, nav: any;
  beforeAll(async () => {
    site = await servir(await construireWeb('preparer-les-pages', projetWeb(PROGRAMME)));
    nav = await chromium();
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); });
  const lues = () => site.demandes.map((d) => /(proche|suivant|lointain)\/?(?:index\.html)?$/.exec(d)?.[1]).filter(Boolean);

  it('sans aucun geste, la page du lien visible arrive ; pas celle d’un lien hors de l’écran', async () => {
    site.demandes.length = 0;
    const page = await nav.newPage();
    await page.goto(site.url);
    await expect.poll(lues, { timeout: 8000 }).toEqual(['proche']);
    // La page suivante : ses liens se préparent à leur tour, et le clic ne redemande pas ce qui est là.
    await page.getByRole('link', { name: 'Proche' }).click();
    await expect.poll(lues, { timeout: 8000 }).toEqual(['proche', 'suivant']);
    await page.close();
  }, 30_000);

  it('une connexion économe ne prépare rien', async () => {
    site.demandes.length = 0;
    const page = await nav.newPage();
    await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '4g' } }));
    await page.goto(site.url);
    await page.waitForTimeout(3000);
    expect(lues()).toEqual([]);
    await page.close();
  }, 30_000);
});
