/** « langues : … avec adresse par langue » : dans un en-tête, un lien « sans traduction » se réveille à sa place, comme les autres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { construireWeb, playwright, programme, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';

const SOURCE = programme(
  'langues : francais, anglais avec adresse par langue',
  '',
  'entete :',
  '>lien "La Boutique" sans traduction vers "accueil"',
  '>ligne :',
  '>>lien "Offres" en anglais "Deals" vers "accueil#offres"',
  '>>lien "Aide" en anglais "Help" vers "aide"',
  '>ligne :',
  '>>si langue est anglais :',
  '>>>bouton "FR" sans traduction avec nom "vers_francais"',
  ">>>quand l'utilisateur clique sur \"vers_francais\" :",
  '>>>>changer langue par francais',
  '>>sinon :',
  '>>>bouton "EN" sans traduction avec nom "vers_anglais"',
  ">>>quand l'utilisateur clique sur \"vers_anglais\" :",
  '>>>>changer langue par anglais',
  '',
  'page "accueil" :',
  '>titre "Bienvenue" en anglais "Welcome"',
  '>section avec ancre "offres" :',
  '>>texte "Les offres" en anglais "The deals"',
  '>variable ouvert = vrai',
  '>si ouvert :',
  '>>lien "Blog" sans traduction vers "aide"',
  '>>lien "Aide complète" en anglais "Full help" vers "aide"',
  '',
  'page "aide" :',
  '>titre "Besoin d’aide ?" en anglais "Need help?"',
);

describe.skipIf(SANS_NAVIGATEUR)('un lien « sans traduction » dans l’en-tête et dans un « si » déjà vrai', () => {
  let site: Site, nav: any;
  beforeAll(async () => {
    site = await servir(await construireWeb('adresse-par-langue-entete', projetWeb(SOURCE)), { entetes: false });
    nav = await (playwright() as any).chromium.launch();
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); });

  it.each([
    ['/', ['La Boutique|/', 'Offres|/#offres', 'Aide|/aide'], ['Blog|/aide', 'Aide complète|/aide'], 'EN', '/en/'],
    ['/en/', ['La Boutique|/en/', 'Deals|/en/#offres', 'Help|/en/aide'], ['Blog|/en/aide', 'Full help|/en/aide'], 'FR', '/'],
  ] as const)('%s : chaque lien garde son texte et son adresse, et la langue se change', async (depart, entete, page, bouton, arrivee) => {
    const p = await nav.newPage();
    const erreurs: string[] = [];
    p.on('pageerror', (e: Error) => erreurs.push(e.message));
    await p.goto(site.url + depart); await p.waitForLoadState('networkidle');
    const liens = (ou: string) => p.locator(`${ou} a`).evaluateAll((l: HTMLAnchorElement[]) => l.map((a) => `${a.textContent}|${a.getAttribute('href')!.replace(/^\/en(?=$|#)/, '/en/')}`));
    expect(await liens('header')).toEqual(entete);
    expect(await liens('main')).toEqual(page);
    expect(erreurs).toEqual([]);
    await p.getByRole('button', { name: bouton }).click();
    await expect.poll(() => new URL(p.url()).pathname.replace(/\/?$/, '/')).toBe(arrivee);
    expect(erreurs).toEqual([]);
    await p.close();
  });
});
