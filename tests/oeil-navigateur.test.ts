import { afterAll, describe, expect, it } from 'vitest';
import { chromium, construireWeb, ecrireStatique, projetWeb, SANS_NAVIGATEUR, servir, siteStatique, type Site } from './revue-400/aide-z7.js';

// Une vraie page produite, dans un vrai navigateur : l'œil montre le mot de passe, et l'envoi le cache de nouveau.
const PROGRAMME = [
  'page "accueil" :', '    variable garde = ""', '    titre "Entrée"', '    formulaire "acces" :',
  '        champ mot de passe "Secret" avec obligatoire', '        bouton "Entrer"',
  '    quand le formulaire "acces" est soumis :', '        essayer :', '            refuser "Non."', '        si erreur :', '            changer garde par "refus"',
  '    texte "Garde {garde}"',
].join('\n');

describe.skipIf(SANS_NAVIGATEUR)('l’œil du mot de passe, dans un navigateur', () => {
  let nav: any;
  const sites: Site[] = [];
  afterAll(async () => { await nav?.close(); for (const s of sites) await s.fermer(); }, 60_000);
  it.each(['web', 'statique'])('%s : montre, puis se cache à l’envoi, même refusé', async (cible) => {
    const site = await servir(cible === 'web' ? await construireWeb('oeil', projetWeb(PROGRAMME)) : ecrireStatique('oeil', siteStatique(PROGRAMME)));
    sites.push(site);
    nav ??= await chromium();
    const p = await nav.newPage();
    await p.goto(site.url);
    const champ = p.locator('input').first();
    await champ.fill('un secret');
    expect(await champ.getAttribute('type')).toBe('password');
    await p.locator('.humalis-mot-de-passe-oeil').click();
    expect(await champ.getAttribute('type')).toBe('text');
    await p.getByRole('button', { name: 'Entrer' }).click();
    await p.getByText('Garde refus').waitFor();
    expect(await p.locator('input').first().getAttribute('type')).toBe('password');
  }, 120_000);
});
