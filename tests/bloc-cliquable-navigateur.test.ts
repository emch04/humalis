import { afterAll, describe, expect, it } from 'vitest';
import { chromium, construireWeb, ecrireStatique, projetWeb, SANS_NAVIGATEUR, servir, siteStatique, type Site } from './revue-400/aide-z7.js';

// Une vraie page produite, dans un vrai navigateur : tout le bloc se clique, sauf ses propres boutons.
const PROGRAMME = [
  'style :', '    .carte { padding: 40px; }', 'page "accueil" :', '    variable vu = ""', '    variable ferme = faux', '    titre "Planètes"',
  '    ligne avec nom "Ouvrir Lune" et cliquable et style "carte" :', '        texte "La Lune"', '        bouton "Ôter"', '        case a cocher "Suivre" avec interrupteur',
  '    quand l\'utilisateur clique sur "Ouvrir Lune" :', '        changer vu par "{vu}O"',
  '    quand l\'utilisateur clique sur "Ôter" :', '        changer vu par "{vu}S"',
  '    texte "Vu [{vu}]"',
].join('\n');

describe.skipIf(SANS_NAVIGATEUR)('un bloc cliquable et un interrupteur, dans un navigateur', () => {
  let nav: any;
  const sites: Site[] = [];
  afterAll(async () => { await nav?.close(); for (const s of sites) await s.fermer(); }, 60_000);
  it.each(['web', 'statique'])('%s : la souris, le clavier et le lecteur d’écran', async (cible) => {
    const site = await servir(cible === 'web' ? await construireWeb('cliquable', projetWeb(PROGRAMME)) : ecrireStatique('cliquable', siteStatique(PROGRAMME)));
    sites.push(site);
    nav ??= await chromium();
    const p = await nav.newPage();
    await p.goto(site.url);
    const vu = (texte: string) => p.getByText(`Vu [${texte}]`, { exact: true }).waitFor({ timeout: 5000 });
    // Sur le texte, dans la marge du bloc, puis sur le bouton du bloc.
    const boite = await p.locator('.humalis-cliquable').boundingBox();
    const texte = await p.getByText('La Lune').boundingBox();
    await p.mouse.click(texte.x + texte.width / 2, texte.y + texte.height / 2);
    await vu('O');
    await p.mouse.click(boite.x + 5, boite.y + 5);
    await vu('OO');
    await p.getByRole('button', { name: 'Ôter' }).click();
    await vu('OOS');
    // L'interrupteur du bloc garde son clic, et se lit comme un interrupteur.
    const bascule = p.getByRole('switch', { name: 'Suivre' });
    expect(await bascule.isChecked()).toBe(false);
    await bascule.click();
    expect(await p.getByRole('switch', { name: 'Suivre' }).isChecked()).toBe(true);
    await vu('OOS');
    expect((await p.getByRole('switch', { name: 'Suivre' }).boundingBox()).width).toBeCloseTo(40, 0);
    // Au clavier, sous son nom.
    await p.getByRole('button', { name: 'Ouvrir Lune' }).focus();
    await p.keyboard.press('Enter');
    await vu('OOSO');
  }, 120_000);
});
