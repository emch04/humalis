// Revue 4.0.0, zone 7 — les pages produites (web et site statique), attaquées dans Chromium : vérifiées saines.
//
// Ce qui est essayé : une donnée hostile venue d'une API (le texte d'une fiche, une adresse) dans chaque élément qui
// l'affiche ; la même par un paramètre d'adresse (XSS réfléchie) ; les fiches recopiées dans le HTML à la construction ;
// la politique de contenu réellement servie par « _headers » ; les cartes de sources du site construit.
//
// Rejouer : NODE_PATH=<node_modules avec playwright> npx vitest run tests/revue-400/z7-sain-pages.test.ts
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SANS_NAVIGATEUR, chromium, construireWeb, ecrireStatique, programme, projetWeb, servirEnHttps, siteAttaquant, siteStatique } from './aide-z7.js';

const TERRAIN = programme(
  'source "api" :',
  '>adresse "https://api.exemple.test"',
  '>donnee fiche :',
  '>>id : texte',
  '>>nom : texte',
  '>>adresse : texte',
  '>>html : texte',
  '>>latitude : nombre',
  '>>longitude : nombre',
  '>>montant : nombre',
  '>route "fiches" :',
  '>>lire une liste de fiche',
  '',
  'page "accueil" :',
  '>variable fiches = []',
  '>titre "Terrain"',
  '>quand la page se charge :',
  '>>envoyer requete vers "fiches" de la source "api" dans fiches',
  '>graphique en barres fiches avec etiquette nom et valeur montant et description "Montants"',
  '>graphique en camembert fiches avec etiquette nom et valeur montant et description "Parts"',
  '>carte "Lieux" avec tuiles "https://tuiles.exemple.test/{z}/{x}/{y}.png" et attribution "Tuiles d’essai" :',
  '>>pour chaque f dans fiches :',
  '>>>marqueur f.nom avec latitude f.latitude et longitude f.longitude',
  '>pour chaque f dans fiches :',
  '>>soustitre f.nom',
  '>>texte "Fiche {f.nom}"',
  '>>lien f.nom vers f.adresse',
  '>>lien "Onglet" vers f.adresse avec nouvel onglet',
  '>>image f.adresse avec description f.nom',
  '>>badge f.nom',
  '>>avatar f.nom',
  '>>code qr f.adresse avec description f.nom',
  '>>vue web f.adresse avec description f.nom',
  '>>vue document f.html avec description f.nom',
  '>>video f.adresse avec description f.nom et commandes',
  '>>audio f.adresse avec description f.nom',
  '>>bouton "Dire"',
  '>>quand l\'utilisateur clique sur "Dire" :',
  '>>>afficher "Message {f.nom}"',
  '>>bouton "Aller"',
  '>>quand l\'utilisateur clique sur "Aller" :',
  '>>>rediriger vers f.adresse',
);

const REFLET = programme(
  'page "accueil" :',
  '>titre "Accueil"',
  '>lien "Fiche" vers "fiche" avec id 3',
  '',
  'page "fiche" avec parametre id :',
  '>titre "Fiche {id}"',
  '>texte "Bonjour {id}"',
  '>lien "Suite {id}" vers id',
  '>image id avec description id',
  '>badge id',
  '>code qr id avec description id',
  '>vue web id avec description id',
  '>vue document id avec description id',
  '>video id avec description id et commandes',
  '>bouton "Aller"',
  '>bouton "Dire"',
  '>quand l\'utilisateur clique sur "Aller" :',
  '>>rediriger vers id',
  '>quand l\'utilisateur clique sur "Dire" :',
  '>>afficher "Message {id}"',
);

const HTML = `<b id="z7inj">x</b><img src=x onerror="top.__xss='html'">"'><svg onload="top.__xss='svg'"></textarea></title></script><script>top.__xss='script'</script><!--`;
const ADRESSES = ["javascript:top.__xss='js'", "JaVaScRiPt:top.__xss='js'", "\tjava\nscript:top.__xss='js'", " javascript:top.__xss='js'", "data:text/html,<script>top.__xss='data'</script>", 'vbscript:top.__xss=1', 'https://attaquant.test/x"><b id="z7inj">', "https://attaquant.test/x' onload='top.__xss=1", 'https://attaquant.test/ok'];
const FICHES = ADRESSES.map((adresse, i) => ({ id: String(i), nom: `${HTML}${i}`, adresse, html: `<p>doc</p><script>try { top.__xss = 'doc' } catch (e) {}</script>`, latitude: 48 + i / 100, longitude: 2, montant: 10 + i }));

const SITE = 'https://site.test';
const ATTAQUANT = 'https://attaquant.test';

/** Ce qu'une page ne doit jamais montrer après avoir affiché des données hostiles. */
const etat = (page: any) => page.evaluate(() => ({
  xss: (window as any).__xss,
  injecte: document.querySelector('#z7inj') !== null,
  adresses: [...document.querySelectorAll('[href], [src], [action], [formaction], [data], [srcdoc]')]
    .flatMap((e) => ['href', 'src', 'action', 'formaction', 'data'].map((a) => e.getAttribute(a) ?? ''))
    .filter((a) => /^\s*(javascript|data:text|vbscript)/i.test(a.replace(/[\t\n\r]/g, ''))),
  gestionnaires: [...document.querySelectorAll('*')].flatMap((e) => [...e.attributes].filter((a) => /^on/i.test(a.name)).map((a) => a.name)),
}));

describe.skipIf(SANS_NAVIGATEUR)('zone 7, vérifié sain : les pages produites', { timeout: 600_000 }, () => {
  let navigateur: any;
  const dossiers: Record<string, string> = {};
  beforeAll(async () => {
    dossiers.terrain = await construireWeb('z7-pages-terrain', projetWeb(TERRAIN));
    dossiers.prerendu = await construireWeb('z7-pages-prerendu', projetWeb(TERRAIN, { donnees: new Map([['accueil:fiches', FICHES]]) }));
    dossiers.reflet = ecrireStatique('z7-pages-reflet', siteStatique(REFLET));
    navigateur = await chromium();
  }, 600_000);
  afterAll(async () => { await navigateur?.close(); });

  async function ouvrir(dossier: string, entetes: boolean, options: Record<string, unknown> = {}) {
    const contexte = await navigateur.newContext(options);
    await contexte.route('https://**', (route: any) => route.fulfill({ status: 404, body: '' }));
    await servirEnHttps(contexte, SITE, dossier, { entetes });
    await siteAttaquant(contexte, ATTAQUANT);
    await contexte.route('https://api.exemple.test/**', (route: any) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(FICHES) }));
    const page = await contexte.newPage();
    return { contexte, page };
  }

  for (const entetes of [false, true]) {
    it(`XSS stockée, ${entetes ? 'avec' : 'sans'} « _headers » : une fiche hostile reste du texte dans chaque élément, et aucune adresse de script ne passe`, async () => {
      const { contexte, page } = await ouvrir(dossiers.terrain, entetes);
      await page.goto(`${SITE}/`);
      await page.waitForTimeout(2500);
      // Les fiches sont affichées : le texte hostile est là, comme texte.
      expect(await page.evaluate(() => document.querySelector('main')!.innerText)).toContain('<b id="z7inj">x</b>');
      expect(await page.locator('h2').count()).toBe(FICHES.length);
      let vu = await etat(page);
      expect(vu, 'après le dessin').toEqual({ xss: undefined, injecte: false, adresses: [], gestionnaires: [] });
      // Les messages (« afficher ») et les redirections vers une adresse de script.
      for (let i = 0; i < 6; i++) {
        await page.getByRole('button', { name: 'Dire', exact: true }).nth(i).click();
        await page.getByRole('button', { name: 'Aller', exact: true }).nth(i).click();
        await page.waitForTimeout(250);
        if (!page.url().startsWith(`${SITE}/`) || page.url() !== `${SITE}/`) { await page.goto(`${SITE}/`); await page.waitForTimeout(1500); }
      }
      vu = await etat(page);
      expect(vu, 'après les messages et les redirections').toEqual({ xss: undefined, injecte: false, adresses: [], gestionnaires: [] });
      await contexte.close();
    });

    it(`fiches recopiées à la construction, ${entetes ? 'avec' : 'sans'} « _headers » : le HTML prérendu ne porte ni élément ni script de la fiche, même sans JavaScript`, async () => {
      const html = readFileSync(join(dossiers.prerendu, 'index.html'), 'utf8');
      // Les fiches sont bien dans le fichier, échappées.
      expect(html).toContain('&lt;b id=&quot;z7inj&quot;&gt;x&lt;/b&gt;');
      expect(html).not.toContain('<b id="z7inj">');
      expect(html).not.toMatch(/<script>top\.__xss/);
      for (const javascript of [false, true]) {
        const { contexte, page } = await ouvrir(dossiers.prerendu, entetes, { javaScriptEnabled: javascript });
        await page.goto(`${SITE}/`);
        await page.waitForTimeout(javascript ? 2000 : 500);
        // Sans JavaScript aussi, on lit le document tel que le navigateur l'a compris (l'outil de l'essai l'interroge).
        expect(await etat(page), javascript ? 'avec JavaScript' : 'sans JavaScript').toEqual({ xss: undefined, injecte: false, adresses: [], gestionnaires: [] });
        expect(await page.evaluate(() => document.querySelector('main')!.textContent)).toContain('<b id="z7inj">x</b>');
        await contexte.close();
      }
    });
  }

  it('XSS réfléchie (site statique) : un paramètre d’adresse hostile reste du texte', async () => {
    for (const charge of [HTML, ...ADRESSES]) {
      const { contexte, page } = await ouvrir(dossiers.reflet, false);
      await page.goto(`${SITE}/fiche.html?id=${encodeURIComponent(charge)}`);
      await page.waitForTimeout(700);
      expect(await page.locator('h1').innerText(), charge).toContain('Fiche');
      for (const nom of ['Dire', 'Aller']) {
        await page.getByRole('button', { name: nom, exact: true }).click().catch(() => {});
        await page.waitForTimeout(250);
      }
      if (page.url().startsWith(SITE)) expect(await etat(page), charge).toEqual({ xss: undefined, injecte: false, adresses: [], gestionnaires: [] });
      else expect(page.url().startsWith('https://'), page.url()).toBe(true);
      await contexte.close();
    }
  });

  it('la politique de contenu servie par « _headers » refuse un script ajouté à la page, d’où qu’il vienne', async () => {
    const { contexte, page } = await ouvrir(dossiers.terrain, true);
    const refus: string[] = [];
    page.on('console', (m: any) => { if (/Content Security Policy/.test(m.text())) refus.push(m.text()); });
    const reponse = await page.goto(`${SITE}/`);
    const politique: string = reponse.headers()['content-security-policy'];
    expect(politique).toContain("script-src 'self'");
    expect(politique).not.toMatch(/script-src[^;]*('unsafe-inline'|'unsafe-eval'|https:|\*)/);
    expect(politique).toContain("object-src 'none'");
    expect(politique).toContain("base-uri 'self'");
    expect(politique).toContain("form-action 'self'");
    expect(politique).toContain("frame-ancestors 'self'");
    // Comme si une donnée avait réussi à ajouter du HTML : rien de ce qu'il porte ne tourne.
    const tente = await page.evaluate(async (attaquant: string) => {
      const zone = document.createElement('div');
      zone.innerHTML = `<img src=x onerror="window.__xss='gestionnaire'"><a id="z7lien" href="javascript:window.__xss='lien'">x</a><base href="${attaquant}/">`;
      document.body.append(zone);
      const ecrit = document.createElement('script'); ecrit.textContent = "window.__xss = 'ecrit'"; document.body.append(ecrit);
      const externe = document.createElement('script'); externe.src = `${attaquant}/x.js`; document.body.append(externe);
      const donnee = document.createElement('script'); donnee.src = "data:text/javascript,window.__xss='data'"; document.body.append(donnee);
      (document.getElementById('z7lien') as HTMLAnchorElement).click();
      await new Promise((fini) => setTimeout(fini, 600));
      return { xss: (window as any).__xss, base: document.baseURI };
    }, ATTAQUANT);
    expect(tente).toEqual({ xss: undefined, base: `${SITE}/` });
    expect(refus.length).toBeGreaterThanOrEqual(4);
    await contexte.close();
  });

  it('le site construit ne publie ni carte de sources ni source Humalis', () => {
    const fichiers: string[] = [];
    const parcourir = (dossier: string): void => {
      for (const nom of readdirSync(dossier)) {
        const chemin = join(dossier, nom);
        if (statSync(chemin).isDirectory()) parcourir(chemin); else fichiers.push(chemin);
      }
    };
    parcourir(dossiers.terrain);
    expect(fichiers.filter((f) => /\.(map|humalis|ts)$/.test(f))).toEqual([]);
    for (const f of fichiers.filter((x) => /\.(js|css|html)$/.test(x))) {
      const contenu = readFileSync(f, 'utf8');
      expect(contenu, f).not.toContain('sourceMappingURL');
      expect(contenu, f).not.toContain('sourcesContent');
      // Aucune phrase du programme ne traîne dans les fichiers servis.
      expect(contenu, f).not.toContain('envoyer requete vers');
    }
    // La table des lignes (pour les erreurs) ne nomme que le fichier, sans chemin de la machine ni contenu.
    const table = join(dossiers.terrain, 'humalis-lignes.json');
    expect(existsSync(table)).toBe(true);
    const lue = JSON.parse(readFileSync(table, 'utf8')) as { fichiers: string[]; tables: Record<string, number[]> };
    for (const nom of lue.fichiers) expect(nom, 'un nom de fichier Humalis, sans chemin de la machine').toMatch(/^(?!\/)(?!.*\.\.)[A-Za-z0-9_./-]+\.humalis$/);
    expect(Object.keys(lue)).toEqual(['fichiers', 'tables']);
    for (const t of Object.values(lue.tables)) expect(t.every((n) => Number.isInteger(n))).toBe(true);
  });
});
