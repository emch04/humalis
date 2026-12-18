import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { chromium, SANS_NAVIGATEUR } from './revue-400/aide-z7.js';

/**
 * Les fenêtres de la sécurité du compte (clé d'accès, double authentification) portaient leurs styles en ligne : le CSS du projet
 * ne pouvait pas les dessiner. Leurs règles sont maintenant dans la feuille de Humalis, sous des classes humalis-securite-…, et la
 * feuille du projet, chargée après, les remplace.
 */
const SOURCE = programme('utiliser style "./site.css"', '', 'source "centrale" :', '>adresse "https://api.exemple.org"', '>session astratra', '',
  'page "accueil" :', '>titre "Accueil"', '>si utilisateur est connecte :', '>>texte "Bienvenue"', '>bouton "Clé"', '>quand l\'utilisateur clique sur "Clé" :', '>>ajouter une cle d\'acces');
const SITE = '.humalis-securite { border-radius: 0; } .humalis-securite-principal { background: rgb(200, 0, 0); }';
const fichiers = genererProjetMoteur(compiler(SOURCE).application!, { nom: 'e', adresse: 'http://localhost', source: 'a.humalis', fichiersStyle: new Map([['./site.css', SITE]]) } as never);
const js = fichiers.get('src/humalis/compte-securise.js') as string;
const base = fichiers.get('src/humalis/styles.css') as string;

describe('les fenêtres de sécurité suivent le CSS', () => {
  it('plus de style écrit dans le code (seul l’affichage du code QR dessiné reste)', () => {
    expect(js).not.toContain('style.cssText');
    expect([...js.matchAll(/\.style\.\w+/g)].map((m) => m[0])).toEqual(['.style.display']);
  });
  it('la feuille de Humalis porte leurs règles ; celle du projet se charge après', () => {
    for (const regle of ['.humalis-securite {', '.humalis-securite-bouton {', '.humalis-securite-principal {', '.humalis-securite-champ input {', '.humalis-securite-codes {']) expect(base).toContain(regle);
    const html = fichiers.get('index.html') as string;
    expect(html.indexOf('/src/humalis/styles.css')).toBeLessThan(html.indexOf('/src/styles/site.css'));
  });

  describe.skipIf(SANS_NAVIGATEUR)('dans Chromium, avec le vrai code de la fenêtre', () => {
    let nav: any;
    beforeAll(async () => { nav = await chromium(); }, 120_000);
    afterAll(async () => { await nav?.close(); });
    const ouvrir = async (feuilles: string[]) => {
      const page = await (await nav.newContext()).newPage();
      await page.setContent(`<!doctype html><html><head>${feuilles.map((f) => `<style>${f}</style>`).join('')}</head><body></body></html>`);
      // Les fonctions de la fenêtre, telles que compte-securise.js les écrit.
      const outils = ['function ouvrirFenetre', 'function paragraphe', 'function bouton', 'function saisie'].map((debut) => /^.*$/s.exec(js.slice(js.indexOf(debut), js.indexOf('\n}\n', js.indexOf(debut)) + 3))![0]).join('\n');
      return page.evaluate(`(() => { ${outils}
        const f = ouvrirFenetre('Essai', () => {});
        const ok = bouton('Continuer', true, () => {}), autre = bouton('Annuler', false, () => {});
        f.corps.append(paragraphe('Texte'), saisie('Code', {}).label, ok, autre);
        const d = document.querySelector('dialog'), s = (e) => getComputedStyle(e);
        return { rayon: s(d).borderTopLeftRadius, largeur: d.getBoundingClientRect().width, grille: s(d).display, principal: s(ok).backgroundColor, rayonBouton: s(autre).borderTopLeftRadius, entree: s(d.querySelector('input')).paddingTop };
      })()`);
    };
    it('la feuille de Humalis seule : la fenêtre dessinée comme avant', async () => {
      const lu = await ouvrir([base]);
      expect(lu).toMatchObject({ rayon: '12px', grille: 'grid', rayonBouton: '8px', entree: '10px' });
      expect(lu.largeur).toBeGreaterThan(300);
    });
    it('avec le CSS du projet : ses règles l’emportent', async () => {
      const lu = await ouvrir([base, SITE]);
      expect(lu).toMatchObject({ rayon: '0px', principal: 'rgb(200, 0, 0)' });
    });
  });
});
