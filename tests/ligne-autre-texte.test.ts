import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { programme } from './analyse/aide.js';
import { construireWeb, chromium, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';

/**
 * Dans « pour chaque », un autre texte est une autre ligne : ce qu'elle contient repart de zéro et se charge de nouveau. C'est
 * ainsi qu'une page se relit quand un filtre ou un compteur change. Une fiche modifiée, elle, garde sa ligne.
 */
const PAGE = programme(
  'variable lectures = 0 avec partagee', '',
  'composant "Contenu" :', '>variable ne = 0', '>quand la page se charge :', '>>changer lectures par lectures + 1', '>>changer ne par lectures', '>texte "contenu {ne}"', '',
  'page "accueil" a l\'adresse "/" :', '>titre "Relire"', '>variable tour = 0', '>variable filtre = "tous"',
  '>pour chaque vue dans ["{filtre} {tour}"] :', '>>Contenu', '>>champ "Note"',
  '>bouton "Actualiser"', '>quand l\'utilisateur clique sur "Actualiser" :', '>>changer tour par tour + 1',
  '>bouton "Filtrer"', '>quand l\'utilisateur clique sur "Filtrer" :', '>>changer filtre par "ouverts"',
);

describe.skipIf(SANS_NAVIGATEUR)('« pour chaque » : un autre texte est une autre ligne — dans un navigateur', () => {
  let site: Site, nav: any;
  beforeAll(async () => { site = await servir(await construireWeb('ligne-autre-texte', projetWeb(PAGE))); nav = await chromium(); }, 240_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); });

  it('le contenu se charge de nouveau à chaque changement, et le champ repart vide', async () => {
    const p = await (await nav.newContext()).newPage();
    await p.goto(site.url);
    const texte = async () => { await p.waitForTimeout(80); return (await p.locator('main').innerText()).replace(/\s+/g, ' '); };
    expect(await texte()).toContain('contenu 1');
    await p.getByLabel('Note').fill('abc');
    await p.getByRole('button', { name: 'Actualiser' }).click();
    expect(await texte()).toContain('contenu 2');
    expect(await p.getByLabel('Note').inputValue()).toBe('');
    await p.getByRole('button', { name: 'Filtrer' }).click();
    expect(await texte()).toContain('contenu 3');
    await p.getByRole('button', { name: 'Filtrer' }).click();
    expect(await texte()).toContain('contenu 3');
  }, 60_000);
});
