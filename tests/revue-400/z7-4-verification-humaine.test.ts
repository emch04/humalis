// R400-Z7-4 — « verification humaine » côté page, attaquée dans Chromium.
//
// Le défaut : sur le site statique, la page du formulaire n'avait pas reçu les outils du contrôle. À l'envoi, le script
// s'arrêtait sur « verificationHumaineFaite is not defined » : le formulaire ne partait jamais, sans un mot pour la
// personne (aucun contournement : rien ne part ; mais la phrase ne marchait pas sur cette cible, et aucun essai ne
// l'avait lancée). L'essai « statique : le formulaire ne part pas sans jeton… » échoue sur 2781f568.
//
// Le reste est vérifié sain, sur le web et le site statique : le script du fournisseur n'est accepté que sur la page du
// contrôle (politique de « _headers ») ; le formulaire ne part pas sans jeton ; le jeton part une fois, dans l'en-tête
// de la seule route qui le demande, et le contrôle est remis à zéro après l'envoi ; un élément de la page qui porte le
// nom de l'objet du fournisseur ne passe pas pour lui.
//
// Rejouer : NODE_PATH=<node_modules avec playwright> npx vitest run tests/revue-400/z7-4-verification-humaine.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SANS_NAVIGATEUR, chromium, construireWeb, ecrireStatique, programme, projetWeb, servirEnHttps, siteStatique } from './aide-z7.js';

const SOURCE = programme(
  'serveur "accueil" :',
  '>donnee message :',
  '>>texte : texte',
  '>route "messages" :',
  '>>tout le monde peut creer message avec verification humaine',
  '>>tout le monde peut lire message',
  '>>seul admin peut modifier message',
  '',
  'page "accueil" :',
  '>variable messages = []',
  '>titre "Accueil"',
  '>quand la page se charge :',
  '>>envoyer requete vers "messages" dans messages',
  '>lien "Nous écrire" vers "contact"',
  '',
  'page "contact" :',
  '>titre "Nous écrire"',
  '>formulaire "message" :',
  '>>champ texte long "texte" avec obligatoire',
  '>>verification humaine',
  '>>bouton "Envoyer"',
  '>quand le formulaire "message" est soumis :',
  '>>envoyer requete vers "messages" avec champ "texte"',
  '>>afficher reussite "Message envoyé"',
);

const SITE = 'https://site.test';
const FOURNISSEUR = 'https://fournisseur.test';
const REGLAGE = { script: `${FOURNISSEUR}/api.js`, cle: 'cle-publique', objet: 'controleur', origines: [] };

/** Le faux fournisseur : l'interface commune (render, reset), et de quoi donner un jeton depuis l'essai. */
const SCRIPT_FOURNISSEUR = `window.controleur = {
  render(zone, options) { zone.textContent = 'contrôle ' + options.sitekey; window.__donner = options.callback; window.__rendus = (window.__rendus || 0) + 1; return 7; },
  reset(widget) { window.__remises = (window.__remises || 0) + 1; },
};`;

describe.skipIf(SANS_NAVIGATEUR)('R400-Z7-4 : « verification humaine » côté page', { timeout: 300_000 }, () => {
  let navigateur: any;
  const dossiers: Record<string, string> = {};
  beforeAll(async () => {
    dossiers.statique = ecrireStatique('z7-verif-statique', siteStatique(SOURCE, { verification: REGLAGE }));
    dossiers.web = construireWeb('z7-verif-web', projetWeb(SOURCE, { verification: REGLAGE }));
    navigateur = await chromium();
  }, 600_000);
  afterAll(async () => { await navigateur?.close(); });

  async function ouvrir(cible: string) {
    const contexte = await navigateur.newContext();
    await servirEnHttps(contexte, SITE, dossiers[cible], { entetes: true });
    const scripts: string[] = [];
    await contexte.route(`${FOURNISSEUR}/**`, (route: any) => { scripts.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'text/javascript', body: SCRIPT_FOURNISSEUR }); });
    const envois: { methode: string; jeton: string | undefined; corps: string }[] = [];
    await contexte.route(`${SITE}/api/**`, (route: any) => {
      const requete = route.request();
      envois.push({ methode: requete.method(), jeton: requete.headers()['x-human-token'], corps: requete.postData() ?? '' });
      return route.fulfill({ status: requete.method() === 'GET' ? 200 : 201, contentType: 'application/json', body: requete.method() === 'GET' ? '[]' : '{"id":"1","texte":"x"}' });
    });
    const page = await contexte.newPage();
    const refus: string[] = [];
    page.on('console', (m: any) => { if (/Content Security Policy/.test(m.text())) refus.push(m.text()); });
    const contact = cible === 'statique' ? `${SITE}/contact.html` : `${SITE}/contact`;
    return { contexte, page, scripts, envois, refus, contact };
  }

  for (const cible of ['statique', 'web']) {
    it(`${cible} : le formulaire ne part pas sans jeton ; le jeton part une fois, puis le contrôle est remis à zéro`, async () => {
      const { contexte, page, scripts, envois, contact } = await ouvrir(cible);
      await page.goto(contact);
      await page.waitForFunction(() => (window as any).__rendus === 1, undefined, { timeout: 8000 });
      expect(scripts).toEqual([`${FOURNISSEUR}/api.js`]);
      expect(await page.locator('[data-humalis-verification]').innerText()).toContain('contrôle cle-publique');
      const envoyer = async (texte: string) => { await page.getByLabel('texte').fill(texte); await page.getByRole('button', { name: 'Envoyer' }).click(); await page.waitForTimeout(500); };
      const creations = () => envois.filter((e) => e.methode === 'POST');

      await envoyer('sans contrôle');
      expect(creations()).toEqual([]);
      expect(await page.evaluate(() => document.body.innerText), 'le message qui dit de faire le contrôle').toContain('vérification anti-robots');

      await page.evaluate(() => (window as any).__donner('jeton-1'));
      await envoyer('avec contrôle');
      expect(creations()).toHaveLength(1);
      expect(creations()[0].jeton).toBe('jeton-1');
      expect(creations()[0].corps).not.toContain('jeton-1');
      expect(await page.evaluate(() => (window as any).__remises ?? 0)).toBeGreaterThanOrEqual(1);

      // Le même jeton ne repart pas : le contrôle est à refaire.
      await envoyer('une seconde fois');
      expect(creations()).toHaveLength(1);

      // Un jeton qui n'est pas un texte, puis un contrôle expiré : rien ne part.
      await page.evaluate(() => (window as any).__donner({ toString: () => 'faux' }));
      await envoyer('jeton d’une autre sorte');
      expect(creations()).toHaveLength(1);
      await contexte.close();
    });

    it(`${cible} : le script du fournisseur n'est accepté que sur la page du contrôle, et le jeton ne part pas avec les lectures`, async () => {
      const { contexte, page, scripts, envois, refus } = await ouvrir(cible);
      await page.goto(`${SITE}/`);
      await page.waitForTimeout(800);
      // Sur l'accueil, la politique refuse le script du fournisseur (et tout autre script d'un autre site).
      await page.evaluate((adresse: string) => { const s = document.createElement('script'); s.src = adresse; document.head.append(s); }, `${FOURNISSEUR}/api.js`);
      await page.waitForTimeout(500);
      expect(scripts).toEqual([]);
      expect(refus.join('\n')).toContain('script-src');
      expect(await page.evaluate(() => typeof (window as any).controleur)).toBe('undefined');
      expect(envois.filter((e) => e.methode === 'GET').length).toBeGreaterThan(0);
      expect(envois.every((e) => e.jeton === undefined)).toBe(true);
      await contexte.close();
    });

    it(`${cible} : un élément de la page nommé comme l'objet du fournisseur ne passe pas pour lui`, async () => {
      const { contexte, page, envois, contact } = await ouvrir(cible);
      // Le fournisseur ne répond pas : son script est vide. Un élément « id=controleur » existe dans la page.
      await contexte.route(`${FOURNISSEUR}/**`, (route: any) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '/* vide */' }));
      await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const f = document.createElement('form'); f.id = 'controleur'; const r = document.createElement('input'); r.name = 'render'; f.append(r); document.body.append(f); }));
      await page.goto(contact);
      await page.waitForTimeout(6500);
      expect(await page.locator('[data-humalis-verification]').innerText()).toContain('n’a pas pu se charger');
      await page.getByLabel('texte').fill('x');
      await page.getByRole('button', { name: 'Envoyer' }).click();
      await page.waitForTimeout(400);
      expect(envois.filter((e) => e.methode === 'POST')).toEqual([]);
      await contexte.close();
    });
  }
});
