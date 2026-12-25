/** « avec ancre "…" » sur un élément, pas seulement sur un bloc : le lien y mène vraiment. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { construireWeb, playwright, programme, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';

const ANCRES = ['titre', 'texte', 'lien', 'bouton', 'champ', 'condition'];
const SOURCE = programme(
  'page "accueil" :',
  '>titre "Aide"',
  ...ANCRES.map((a) => `>lien "Aller ${a}" vers "accueil#mon-${a}"`),
  '>lien "Aller ici" vers "#mon-texte"',
  ...Array.from({ length: 30 }, (_, i) => `>texte "Ligne ${i}"`),
  '>soustitre "Installer" avec ancre "mon-titre"',
  '>texte "Le texte" avec ancre "mon-texte"',
  '>lien "Le lien" vers "accueil" avec ancre "mon-lien"',
  '>bouton "Le bouton" avec ancre "mon-bouton"',
  '>champ "Le champ" avec ancre "mon-champ"',
  '>variable ouvert = vrai',
  '>si ouvert :',
  '>>soustitre "Sous condition" avec ancre "mon-condition"',
  ...Array.from({ length: 40 }, (_, i) => `>texte "Suite ${i}"`),
);

it('la page écrite d’avance porte chaque repère, une seule fois', () => {
  const html = String(projetWeb(SOURCE).get('index.html'));
  for (const a of ANCRES) expect(html.split(`id="mon-${a}"`).length - 1, a).toBe(1);
});

describe.skipIf(SANS_NAVIGATEUR)('dans un navigateur', () => {
  let site: Site, nav: any;
  beforeAll(async () => {
    site = await servir(await construireWeb('ancre-sur-un-element', projetWeb(SOURCE)), { entetes: false });
    nav = await (playwright() as any).chromium.launch();
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); });

  it.each([...ANCRES.map((a) => [`Aller ${a}`, `mon-${a}`]), ['Aller ici', 'mon-texte']])('« %s » défile jusqu’à sa cible', async (nom, id) => {
    const p = await nav.newPage({ viewport: { width: 900, height: 500 } });
    await p.goto(site.url); await p.waitForLoadState('networkidle');
    await p.getByRole('link', { name: nom, exact: true }).click();
    await expect.poll(() => p.evaluate((i: string) => { const y = document.getElementById(i)?.getBoundingClientRect().top; return y !== undefined && y >= -1 && y < 120; }, id)).toBe(true);
    await p.close();
  });
});
