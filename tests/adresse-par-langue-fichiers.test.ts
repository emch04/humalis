/** « langues : … avec adresse par langue » : seules les pages du site prennent « /en » ; un lien vers un fichier garde son adresse. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { construireWeb, playwright, programme, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';

const lien = (nom: string, vers: string) => `>lien "${nom}" en anglais "${nom}" vers ${vers}`;
const SOURCE = programme(
  'langues : francais, anglais avec adresse par langue',
  '',
  'page "accueil" :',
  '>titre "Bienvenue" en anglais "Welcome"',
  '>variable fichier = "/telechargements/notes.txt"',
  '>variable derniere = "/telechargements/derniere-version"',
  '>variable voulue = "/menu/"',
  '>variable plat = "2.5"',
  lien('Installer', '"/telechargements/essai.msi"'),
  lien('Presse', '"/presse.pdf?version=2"'),
  lien('Sans extension', 'derniere'),
  lien('Notes', 'fichier'),
  lien('Carte', '"menu"'),
  lien('Carte lue', 'voulue'),
  lien('Plat', '"plat" avec id plat'),
  '>variable ouvert = faux',
  '>bouton "Montrer" en anglais "Show"',
  '>quand l\'utilisateur clique sur "Montrer" :',
  '>>changer ouvert par vrai',
  '>si ouvert :',
  `>${lien('Carte tardive', '"menu"')}`,
  '',
  'page "menu" :',
  '>titre "La carte" en anglais "The menu"',
  '',
  'page "plat" avec parametre id :',
  '>titre "Un plat" en anglais "A dish"',
);
const ATTENDUS: Record<string, [francais: string, anglais: string]> = {
  Installer: ['/telechargements/essai.msi', '/telechargements/essai.msi'],
  Presse: ['/presse.pdf?version=2', '/presse.pdf?version=2'],
  'Sans extension': ['/telechargements/derniere-version', '/telechargements/derniere-version'],
  Notes: ['/telechargements/notes.txt', '/telechargements/notes.txt'],
  Carte: ['/menu', '/en/menu'],
  'Carte lue': ['/menu/', '/en/menu/'],
  // Une valeur avec un point reste une page.
  Plat: ['/plat/2.5', '/en/plat/2.5'],
};

describe('la page écrite d’avance', () => {
  const fichiers = projetWeb(SOURCE);
  it.each([['index.html', 0], ['en/index.html', 1]] as const)('%s : les fichiers gardent leur adresse', (nom, rang) => {
    const html = String(fichiers.get(nom));
    for (const n of ['Installer', 'Presse', 'Carte']) expect(html, n).toContain(`href="${ATTENDUS[n]![rang]}"`);
    expect(html).not.toMatch(/href="\/en\/(telechargements|presse)/);
  });
});

describe.skipIf(SANS_NAVIGATEUR)('dans un navigateur', () => {
  let site: Site, nav: any;
  beforeAll(async () => {
    const dossier = await construireWeb('adresse-par-langue-fichiers', projetWeb(SOURCE));
    mkdirSync(join(dossier, 'telechargements'), { recursive: true });
    writeFileSync(join(dossier, 'telechargements/notes.txt'), 'Les notes');
    site = await servir(dossier, { entetes: false });
    nav = await (playwright() as any).chromium.launch();
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); });
  it.each([['/', 0], ['/en/', 1]] as const)('%s : chaque lien mène où il faut', async (depart, rang) => {
    const p = await nav.newPage();
    await p.goto(site.url + depart); await p.waitForLoadState('networkidle');
    for (const [n, voulus] of Object.entries(ATTENDUS)) await expect.poll(() => p.getByRole('link', { name: n, exact: true }).getAttribute('href'), { message: n }).toBe(voulus[rang]);
    // Un lien né dans le navigateur porte aussi sa langue : ouvert dans un autre onglet, il y reste.
    await p.getByRole('button', { name: rang ? 'Show' : 'Montrer' }).click();
    expect(await p.getByRole('link', { name: 'Carte tardive' }).getAttribute('href')).toBe(rang ? '/en/menu' : '/menu');
    await p.getByRole('link', { name: 'Carte', exact: true }).click();
    await p.getByRole('heading', { name: rang ? 'The menu' : 'La carte' }).waitFor();
    expect(new URL(p.url()).pathname.replace(/\/$/, '')).toBe(rang ? '/en/menu' : '/menu');
    await p.goBack();
    await p.getByRole('link', { name: 'Notes', exact: true }).click();
    await p.waitForURL('**/telechargements/notes.txt');
    expect(new URL(p.url()).pathname).toBe('/telechargements/notes.txt');
    expect(await p.textContent('body')).toContain('Les notes');
    await p.close();
  });
});
