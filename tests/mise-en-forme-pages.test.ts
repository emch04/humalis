import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { erreurs, programme } from './analyse/aide.js';
import { chromium, construireWeb, ecrireStatique, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';

/** « texte m.contenu avec mise en forme » dans les pages : la phrase, le code de chaque application, et les attaques jouées dans un navigateur. */
const PAGE = (texte = 'texte reponse avec mise en forme et annonce', ...autres: string[]) => programme('page "accueil" :', '>variable reponse = "Voici **un** <b>point</b> {1 + 1} et [x](javascript:alert(1))"', '>titre "Essai"', `>${texte}`, '>champ texte long "Recu"', '>bouton "Montrer"', '>quand l\'utilisateur clique sur "Montrer" :', '>>changer reponse par champ "Recu"', ...autres);
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' } as never;
const tout = (f: Map<string, unknown>, motif = /./) => [...f].filter(([n, v]) => typeof v === 'string' && motif.test(n)).map(([, v]) => v).join('\n');
const refus = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)[0] ?? '';

describe('« avec mise en forme » : la phrase', () => {
  it('se lit sur un texte, seule ou avec d’autres options, dans une boucle comme dans une page', () => {
    expect(erreurs(PAGE())).toEqual([]);
    for (const t of ['texte reponse avec mise en forme', 'texte reponse avec style "bulle" et mise en forme et couleur bleu', 'texte "Dit : {reponse}" avec mise en forme', 'texte reponse avec mise en forme et style "bulle" si reponse est vide']) expect(refus(PAGE(t)), t).toBe('');
    expect(refus(programme('page "accueil" :', '>variable messages = ["a"]', '>titre "T"', '>pour chaque m dans messages :', '>>texte m avec mise en forme'))).toBe('');
  });
  it('ailleurs que sur un texte, ou mal écrite, elle est refusée avec sa ligne', () => {
    expect(refus(PAGE('titre reponse avec mise en forme'))).toMatch(/^4 : « avec mise en forme » ne vaut que pour un texte \(ici, titre\)/);
    expect(refus(PAGE('bouton "Ok" avec mise en forme'))).toMatch(/^4 : .*\(ici, bouton\)/);
    expect(refus(PAGE('texte reponse avec mise'))).toMatch(/^4 : .*« avec mise en forme »/);
    expect(refus(PAGE('texte reponse avec mise en page'))).toMatch(/^4 : .*« avec mise en forme »/);
  });
  it('une variable peut toujours s’appeler « mise » ou « forme »', () => {
    expect(refus(programme('page "accueil" :', '>variable mise = 3', '>variable forme = "ronde"', '>titre "T"', '>texte "{mise} {forme}"'))).toBe('');
  });
  it('chaque application a son élément, et seulement si une page s’en sert', () => {
    const a = compiler(PAGE()).application! as never, sans = compiler(PAGE('texte reponse')).application! as never;
    expect(tout(genererProjetApple(a, options).fichiers, /PageAccueil/)).toContain('TexteMisEnFormeHumalis(texte: reponse)');
    expect(tout(genererProjetAndroid(a, options).fichiers, /PageAccueil/)).toContain('TexteMisEnFormeHumalis(texte(reponse)');
    expect(tout(genererProjetWindows(a, options).fichiers, /PageAccueil/)).toContain('TexteMisEnForme.Vue(() =>');
    for (const f of [genererProjetApple(sans, options).fichiers, genererProjetAndroid(sans, options).fichiers, genererProjetWindows(sans, options).fichiers, projetWeb(PAGE('texte reponse')), genererProjetStatique(sans, options)]) expect(tout(f as Map<string, unknown>)).not.toMatch(/MiseEnForme|mettreEnForme/);
  });
  it('« `code` » écrit dans le programme reste du code', () => {
    expect(tout(projetWeb(PAGE('texte "Tape `npm` pour {reponse}" avec mise en forme')), /couches/)).toContain('Tape \\`npm\\` pour');
  });
  it('le HTML de départ est déjà mis en forme, et échappé', () => {
    for (const html of [tout(projetWeb(PAGE()), /index\.html$/), tout(genererProjetStatique(compiler(PAGE()).application! as never, options) as never, /\.html$/)]) {
      expect(html).toContain('Voici <strong>un</strong> &lt;b&gt;point&lt;/b&gt; 2 et x');
      expect(html).not.toMatch(/javascript:alert|<b>/);
    }
  });
});

const ATTAQUES = [
  '<script>window.pirate = 1</script>', '<img src=x onerror="window.pirate = 1">', '<svg onload="window.pirate=1">', '<iframe srcdoc="<script>parent.pirate=1</script>"></iframe>', '&lt;img src=x onerror=window.pirate=1&gt;',
  '[a](javascript:window.pirate=1)', '[a](  javascript:window.pirate=1)', '[a](JaVaScRiPt:window.pirate=1)', '[a](java\tscript:window.pirate=1)', '[a](&#106;avascript:window.pirate=1)', '[a](<javascript:window.pirate=1>)', '[a](data:text/html,<script>opener.pirate=1</script>)', '[a](vbscript:x)', '[a](//pirate.example)', '[a](https://banque.example@pirate.example)',
  '[a](https://exemple.org/"onclick="window.pirate=1)', "[a](https://exemple.org/'onclick='window.pirate=1)", '[a](https://exemple.org "x\\" onclick=\\"window.pirate=1")', '[<img src=x onerror=window.pirate=1>](https://exemple.org)', '![x](https://pirate.example/pisteur.png)', '![x](x" onerror="window.pirate=1)', '[![x](https://pirate.example/p.png)](https://exemple.org)',
  '```"><script>window.pirate=1</script>\n</code></pre><script>window.pirate=1</script>\n```', '`</code><script>window.pirate=1</script>`', '# <script>window.pirate=1</script>', '- <img src=x onerror=window.pirate=1>', '**<b onmouseover=window.pirate=1>gras</b>**', '<https://pirate.example/<script>>', '{{constructor.constructor("window.pirate=1")()}}', '${window.pirate=1}',
];

describe.skipIf(SANS_NAVIGATEUR)('« avec mise en forme » : dans un navigateur', () => {
  const sites: Record<string, Site> = {};
  let nav: any;
  beforeAll(async () => {
    sites.web = await servir(await construireWeb('mef-web', projetWeb(PAGE())));
    sites.statique = await servir(ecrireStatique('mef-statique', genererProjetStatique(compiler(PAGE()).application! as never, options) as never));
    nav = await chromium();
  }, 180_000);
  afterAll(async () => { await nav?.close(); for (const s of Object.values(sites)) await s.fermer(); });

  const ouvrir = async (cible: string) => {
    const page = await (await nav.newContext({ viewport: { width: 420, height: 700 } })).newPage();
    const fautes: string[] = [], dehors: string[] = [];
    page.on('pageerror', (e: Error) => fautes.push(e.message));
    page.on('dialog', (d: any) => { fautes.push(`dialogue ${d.message()}`); void d.dismiss(); });
    page.on('request', (r: any) => { if (!r.url().startsWith(sites[cible]!.url)) dehors.push(r.url()); });
    await page.goto(sites[cible]!.url);
    const montrer = async (texte: string) => { await page.locator('textarea').fill(texte); await page.getByRole('button', { name: 'Montrer' }).click(); await page.waitForTimeout(30); };
    const zone = page.locator('.humalis-mise-en-forme');
    return { page, fautes, dehors, montrer, zone };
  };

  for (const cible of ['web', 'statique']) {
    it(`${cible} : aucune attaque ne s’exécute, n’ajoute d’élément ni ne sort de la page`, async () => {
      const p = await ouvrir(cible);
      for (const texte of [...ATTAQUES, ATTAQUES.join('\n\n'), ATTAQUES.join(' ')]) {
        await p.montrer(texte);
        const lu = await p.zone.evaluate((z: Element) => [...z.querySelectorAll('*')].map((e) => [e.tagName, ...[...e.attributes].map((a) => a.name)].join(' ')));
        for (const e of lu) expect(e, texte).toMatch(/^(P|UL|OL( start)?|LI|STRONG|EM|CODE( class)?|PRE tabindex|HR|H[3-6] class|A href target rel)$/);
        for (const a of await p.zone.locator('a').all()) {
          expect(await a.evaluate((e: HTMLAnchorElement) => `${e.protocol}//${e.hostname}`), texte).toMatch(/^https:\/\/(exemple\.org|pirate\.example)$/);
          expect(await a.getAttribute('rel')).toBe('noopener noreferrer nofollow');
        }
      }
      await p.page.waitForTimeout(200);
      expect(await p.page.evaluate(() => (window as never as { pirate?: number }).pirate)).toBeUndefined();
      expect(p.fautes).toEqual([]);
      expect(p.dehors).toEqual([]);
    }, 120_000);

    it(`${cible} : de vrais éléments, lus par un lecteur d’écran`, async () => {
      const p = await ouvrir(cible);
      await p.montrer('## Titre\nUn **gras**\nà la ligne\n\n1. un\n   - sous\n2. deux\n\n```js\na < b\n```\n\n---\n[lien](https://exemple.org)');
      expect(await p.zone.evaluate((z: Element) => z.innerHTML)).toBe('<h4 class="humalis-mef-titre-2">Titre</h4><p>Un <strong>gras</strong>\nà la ligne</p><ol><li>un<ul><li>sous</li></ul></li><li>deux</li></ol><pre tabindex="0"><code>a &lt; b</code></pre><hr><p><a href="https://exemple.org" target="_blank" rel="noopener noreferrer nofollow">lien</a></p>');
      expect(await p.zone.getAttribute('aria-live')).toBe('polite');
      expect(await p.zone.locator('p').first().evaluate((e: Element) => getComputedStyle(e).whiteSpace)).toBe('pre-line');
      await p.montrer('');
      expect(await p.zone.evaluate((z: Element) => z.childNodes.length)).toBe(0);
    }, 60_000);
  }

  it('web : une réponse écrite lettre après lettre ne refait que sa fin, et ne montre jamais un signe', async () => {
    const p = await ouvrir('web');
    const texte = 'Voici **le point** :\n\n```js\nconst une_ligne = "très longue, plus large que le téléphone, pour défiler de côté";\n```\n\n- `a` et *b*\n- fin **du message**';
    const debut = texte.indexOf('- `a`');
    await p.montrer(texte.slice(0, debut));
    await p.page.evaluate(() => { const z = document.querySelector('.humalis-mise-en-forme')!; Object.assign(window, { gardes: [z.children[0], z.children[1]] }); z.querySelector('pre')!.scrollLeft = 60; });
    for (let i = debut + 1; i <= texte.length; i++) {
      await p.page.evaluate((t: string) => { const c = document.querySelector('textarea')!; c.value = t; c.dispatchEvent(new Event('input', { bubbles: true })); [...document.querySelectorAll('button')].find((b) => b.textContent === 'Montrer')!.click(); }, texte.slice(0, i));
      const lu = await p.page.evaluate(() => { const z = document.querySelector('.humalis-mise-en-forme')!, g = (window as never as { gardes: Element[] }).gardes; return { memes: z.children[0] === g[0] && z.children[1] === g[1], place: z.querySelector('pre')!.scrollLeft, fin: [...z.children].slice(2).map((e) => e.textContent).join('') }; });
      expect(lu.memes, texte.slice(0, i)).toBe(true);
      expect(lu.place).toBe(60);
      expect(lu.fin).not.toMatch(/[*`-]/);
    }
    expect(p.fautes).toEqual([]);
  }, 120_000);

  it('web : un texte d’un million de lettres piégées ne bloque pas la page', async () => {
    const p = await ouvrir('web');
    for (const texte of ['*a '.repeat(330_000), '[a]('.repeat(250_000), 'https://'.repeat(125_000)]) {
      const duree = await p.page.evaluate((t: string) => { const c = document.querySelector('textarea')!; c.value = t; c.dispatchEvent(new Event('input', { bubbles: true })); const d = performance.now(); [...document.querySelectorAll('button')].find((b) => b.textContent === 'Montrer')!.click(); return performance.now() - d; }, texte);
      expect(duree).toBeLessThan(4000);
    }
    expect(p.fautes).toEqual([]);
  }, 120_000);
});
