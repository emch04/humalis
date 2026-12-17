import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { verifierPourLeStatique } from '../src/cibles/statique/projet.js';
import { chromium, construireWeb, projetWeb, SANS_NAVIGATEUR, servir } from './revue-400/aide-z7.js';
import { pageJouable } from './aide-page-web.js';
import { programme } from './analyse/aide.js';

/**
 * Dans un composant, « avec valeur … » était ignoré sans un mot : le champ restait vide, et le formulaire renvoyait un prénom
 * vide qui effaçait le vrai. Même règle que dans une page : le champ prend sa valeur, la suit quand elle arrive plus tard,
 * garde ce que la personne a tapé, et y revient après l'envoi.
 */
const COMPOSANT = [
  '>variable abonne = vrai', '>calcul ville_de = "{pays} ville"',
  '>case a cocher "Un" avec valeur vrai', '>liste deroulante "Trois" parmi ["A", "B"] avec valeur "B"', '>choix "Taille" parmi ["S", "M"] avec valeur "M"', '>champ code "Code" avec valeur "x = 1"',
  '>champ texte long "Bio" avec valeur compte.profil.bio', '>champ "Prenom" avec valeur compte.profil.prenom', '>champ "Ville" avec valeur ville_de', '>champ nombre "Age" avec valeur 12', '>champ date "Jour" avec valeur "2026-12-17"', '>champ email "Mail" avec valeur "a@b.cd"',
  '>formulaire "f" :', '>>case a cocher "Deux" avec valeur abonne', '>>champ "Huit" avec valeur pays', '>>si pays est egal a "CD" :', '>>>case a cocher "Neuf" avec valeur vrai', '>>>liste deroulante "Dix" parmi ["A", "B"] avec valeur "A"', '>>bouton "Envoyer"',
  '>quand le formulaire "f" est soumis :', '>>afficher "{champ "Huit"}"',
  '>fenetre "F" :', '>>case a cocher "Six" avec valeur abonne', '>>champ "Sept" avec valeur compte.profil.prenom', '>bouton "Ouvrir"', '>quand l\'utilisateur clique sur "Ouvrir" :', '>>montrer "F"',
];
const ORDRE = ['Un', 'Trois', 'Taille', 'Code', 'Bio', 'Prenom', 'Ville', 'Age', 'Jour', 'Mail', 'Deux', 'Huit', 'Neuf', 'Dix', 'Six', 'Sept'];
const DEPARTS = [true, 'B', 'M', 'x = 1', 'Bio', 'Ada', 'CD ville', '12', '2026-12-17', 'a@b.cd', true, 'CD', true, 'A', true, 'Ada'];
const VU = { profil: { prenom: 'Ada', bio: 'Bio' } };
const SOURCE = programme('serveur "s" :', '>donnee note :', '>>texte : texte', '>route "notes" :', '>>tout le monde peut lire note', '', 'composant "Fiche" :', '>parametre compte', '>parametre pays', ...COMPOSANT, '', 'page "accueil" :', '>variable profil = fiche avec prenom "Ada" et bio "Bio"', '>variable compte = fiche avec profil profil', '>variable notes = []', '>titre "Essai"', '>quand la page se charge :', '>>envoyer requete vers "notes" dans notes', '>Fiche avec compte compte et pays "CD"');
const jouer = (compte: unknown) => pageJouable(SOURCE, () => ({}), 'accueil', { nom: 'Fiche', proprietes: { compte, pays: 'CD' } });
/** Les champs par leur nom (ceux d'un « si » et les boutons d'un « choix » se lisent dans le navigateur). */
const champs = (p: Awaited<ReturnType<typeof pageJouable>>) => {
  const noms = [...p.page.matchAll(/^  modele\(r\[\d+\], champ(\w+?)\b/gm)].map((m) => m[1]!);
  return new Map(noms.map((n, i) => [n, p.champs[i]!]));
};
afterEach(() => { vi.unstubAllGlobals(); });

describe('« avec valeur » dans un composant', () => {
  it('chaque sorte de champ prend sa valeur : seul, dans un formulaire, un « si », une fenêtre', async () => {
    const c = champs(await jouer(VU));
    expect(ORDRE.filter((n) => c.has(n))).toEqual(ORDRE.filter((n) => !['Taille', 'Neuf', 'Dix'].includes(n)));
    for (const [i, n] of ORDRE.entries()) if (c.has(n)) expect(c.get(n)!.v, n).toBe(DEPARTS[i]);
  });
  it('la valeur arrive plus tard, ou manque : le champ se remplit, sans effacer ce qui est tapé', async () => {
    for (const vide of [null, undefined, {}, { profil: null }]) {
      const p = await jouer(vide);
      const c = champs(p);
      expect([c.get('Prenom')!.v, c.get('Bio')!.v]).toEqual(['', '']);
      c.get('Bio')!.v = 'tapée avant';
      p.proprietes.compte!.v = VU;
      expect([c.get('Prenom')!.v, c.get('Bio')!.v, c.get('Sept')!.v]).toEqual(['Ada', 'tapée avant', 'Ada']);
      p.proprietes.compte!.v = { profil: { prenom: 'Grace', bio: 'Autre' } };
      expect([c.get('Prenom')!.v, c.get('Bio')!.v]).toEqual(['Grace', 'tapée avant']);
      vi.unstubAllGlobals();
    }
  });
  it('après l’envoi, les champs du formulaire reviennent à leur valeur de départ', async () => {
    const p = await jouer(VU);
    const c = champs(p);
    c.get('Huit')!.v = 'FR';
    c.get('Deux')!.v = false;
    expect(await p.jouer('quandSoumisF')).toEqual(['info FR']);
    expect([c.get('Huit')!.v, c.get('Deux')!.v]).toEqual(['CD', true]);
  });
  it('site statique : un composant avec des champs est refusé, avec sa ligne', () => {
    const a = compiler(programme('composant "C" :', '>parametre p', '>champ "Nom" avec valeur p', '', 'page "accueil" :', '>titre "T"', '>C avec p "x"')).application!;
    expect(verifierPourLeStatique(a as never).map((d) => `${d.gravite} ${d.ligne} : ${d.message}`).join('\n')).toMatch(/erreur 1 : .*composant « C ».*variables, champs ou événements/);
  });
  it.skipIf(SANS_NAVIGATEUR)('dans un vrai navigateur', async () => {
    const site = await servir(await construireWeb('depart-composant', projetWeb(SOURCE)));
    const nav = await chromium();
    try {
      const page = await (await nav.newContext()).newPage();
      await page.goto(site.url);
      await page.waitForTimeout(400);
      const lire = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-humalis^="champ_"]')].filter((e) => (e as HTMLInputElement).type !== 'radio').map((e) => [(e as HTMLElement).dataset.humalis!.slice(6), (e as HTMLInputElement).type === 'checkbox' ? (e as HTMLInputElement).checked : (e as HTMLInputElement).value])));
      const attendu = Object.fromEntries(ORDRE.map((n, i) => [n.toLowerCase(), DEPARTS[i]]).filter(([n]) => n !== 'taille'));
      expect(await lire()).toEqual(attendu);
      expect(await page.evaluate(() => (document.querySelector('input[type=radio]:checked') as HTMLInputElement)?.value)).toBe('M');
    } finally { await nav.close(); await site.fermer(); }
  }, 120_000);
});
