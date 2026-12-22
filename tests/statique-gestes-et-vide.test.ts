import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { programme } from './analyse/aide.js';
import { ecrireStatique, playwright, SANS_NAVIGATEUR, servir, siteStatique, type Site } from './revue-400/aide-z7.js';

/** Site statique : un geste sur un bloc répond, et une variable encore vide ne s'écrit jamais « null ». */
const SOURCE = programme('page "accueil" a l\'adresse "/" :', '>titre "A"', '>variable vu = rien', '>texte "[{vu}]"',
  '>bloc "zone" :', '>>texte "Glisse ici, sur toute cette longue ligne de texte"', '>quand l\'utilisateur glisse vers la gauche sur "zone" :', '>>changer vu par "gauche"');

it('la page livrée ne montre pas « null »', () => {
  const html = [...siteStatique(SOURCE)].filter(([n]) => n.endsWith('.html')).map(([, c]) => String(c)).join('\n');
  expect(html).toContain('[]');
  expect(html).not.toContain('null');
});

describe.skipIf(SANS_NAVIGATEUR)('dans un navigateur', () => {
  let site: Site, nav: any;
  beforeAll(async () => { site = await servir(ecrireStatique('gestes', siteStatique(SOURCE)), { entetes: false }); nav = await (playwright() as any).chromium.launch(); }, 60_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); });
  it('la page se dessine et le geste répond', async () => {
    const p = await nav.newPage();
    const fautes: string[] = [];
    p.on('pageerror', (e: Error) => fautes.push(e.message));
    await p.goto(site.url); await p.waitForLoadState('networkidle');
    expect(fautes).toEqual([]);
    const b = await p.getByText('Glisse ici').boundingBox();
    await p.mouse.move(b.x + 250, b.y + 8); await p.mouse.down(); await p.mouse.move(b.x + 40, b.y + 10, { steps: 4 }); await p.mouse.up();
    await p.getByText('[gauche]').waitFor({ timeout: 3000 });
  }, 30_000);
});
