import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { construireWeb, ecrireStatique, playwright, programme, projetWeb, SANS_NAVIGATEUR, servir, siteStatique, type Site } from './revue-400/aide-z7.js';

/** La page introuvable par défaut reste lisible : au milieu, avec un lien qu'on voit et qu'on touche, quel que soit l'écran. */
const SOURCE = programme('langues : francais, anglais', 'page "accueil" :', '>titre "Accueil" en anglais "Home"');

describe.skipIf(SANS_NAVIGATEUR).each(['web', 'statique'] as const)('la page introuvable par défaut, cible %s', (cible) => {
  let site: Site, nav: any;
  beforeAll(async () => {
    site = await servir(cible === 'web' ? await construireWeb('introuvable', projetWeb(SOURCE)) : ecrireStatique('introuvable-statique', siteStatique(SOURCE)), { entetes: false });
    nav = await (playwright() as any).chromium.launch();
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); });

  it.each([[390, 844], [1280, 800]])('à %i sur %i, même si le CSS du projet retire toutes les marges', async (width, height) => {
    const p = await nav.newPage({ viewport: { width, height } });
    await p.goto(`${site.url}/404.html`);
    await p.addStyleTag({ content: 'body, main { margin: 0; padding: 0; } a { color: inherit; text-decoration: none; }' });
    const vu = await p.evaluate(() => { const r = (s: string) => document.querySelector(s)!.getBoundingClientRect(); const t = r('h1'), l = r('main a, a[href]'); return { gauche: t.left, droite: innerWidth - t.right, haut: t.top, lien: l.height, souligne: getComputedStyle(document.querySelector('.humalis-introuvable a')!).textDecorationLine, large: document.documentElement.scrollWidth <= innerWidth }; });
    expect(vu.gauche).toBeGreaterThan(20);
    expect(Math.abs(vu.gauche - vu.droite)).toBeLessThan(2);
    expect(vu.haut).toBeGreaterThan(60);
    expect(vu.lien).toBeGreaterThanOrEqual(40);
    expect([vu.souligne, vu.large]).toEqual(['underline', true]);
    await p.close();
  }, 30_000);
});
