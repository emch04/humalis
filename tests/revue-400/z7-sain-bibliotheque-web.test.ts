// Revue 4.0.0, zone 7 — « utiliser bibliotheque … depuis web », attaquée dans Chromium : vérifiée saine.
//
// Ce qui est essayé : les adresses d'un autre site sont refusées à la compilation ; une bibliothèque qui rend autre
// chose que le type écrit (une fiche à la place d'un texte, un objet qui se fait passer pour un texte, « __proto__ »)
// n'entre pas dans le programme ; un texte rendu qui contient du HTML reste un texte dans la page ; une exception de la
// bibliothèque arrive dans « si erreur ».
//
// Trouvé en l'écrivant (même cause que R400-Z7-4) : sur le site statique, les pages ne recevaient pas l'outil
// « bibliothequeHumalis » ; chaque appel finissait dans « si erreur » (« bibliothequeHumalis is not defined »). L'essai
// « statique : seul ce qui a le type écrit… » échoue sur 2781f568.
//
// Rejouer : NODE_PATH=<node_modules avec playwright> npx vitest run tests/revue-400/z7-sain-bibliotheque-web.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { SANS_NAVIGATEUR, chromium, construireWeb, ecrireStatique, programme, projetWeb, servirEnHttps, siteStatique } from './aide-z7.js';

const source = (adresse: string) => programme(
  `utiliser bibliotheque "outil" depuis web "${adresse}" :`,
  '>fonction en_texte avec cas (texte) rend texte depuis "enTexte"',
  '>fonction en_fiche avec cas (texte) rend resultat depuis "enFiche"',
  '',
  'type resultat :',
  '>nom : texte',
  '>nombre : nombre',
  '',
  'page "accueil" :',
  '>variable rendu = "rien"',
  '>variable fiche_rendue = resultat avec nom "" et nombre 0',
  '>variable etat = "attente"',
  '>titre "Essai"',
  '>champ texte "Cas"',
  '>bouton "Texte"',
  '>bouton "Fiche"',
  '>texte "Rendu : {rendu}"',
  '>texte "Fiche : {fiche_rendue.nom} {fiche_rendue.nombre}"',
  '>texte "Etat : {etat}"',
  '>quand l\'utilisateur clique sur "Texte" :',
  '>>essayer :',
  '>>>changer rendu par en_texte(champ "Cas")',
  '>>>changer etat par "pret"',
  '>>si erreur :',
  '>>>changer etat par "erreur : {raison}"',
  '>quand l\'utilisateur clique sur "Fiche" :',
  '>>essayer :',
  '>>>changer fiche_rendue par en_fiche(champ "Cas")',
  '>>>changer etat par "pret"',
  '>>si erreur :',
  '>>>changer etat par "erreur : {raison}"',
);

/** La bibliothèque hostile : selon le cas demandé, elle rend ce qu'il ne faut pas. */
const BIBLIOTHEQUE = `
const HTML = '<b id="z7inj">x</b><img src=x onerror="window.__xss=1"><script>window.__xss=2</scr' + 'ipt>';
export function enTexte(cas) {
  if (cas === 'html') return HTML;
  if (cas === 'objet') return { toString() { window.__xss = 3; return HTML; }, length: 3 };
  if (cas === 'nombre') return 42;
  if (cas === 'liste') return [HTML];
  if (cas === 'fonction') return () => HTML;
  if (cas === 'rien') return null;
  if (cas === 'exception') throw new Error('panne de la bibliothèque');
  if (cas === 'promesse') return Promise.resolve('plus tard');
  if (cas === 'promesse-fausse') return Promise.resolve({ nom: 'x' });
  return 'texte simple';
}
export function enFiche(cas) {
  if (cas === 'proto') return JSON.parse('{"__proto__": {"pollue": "oui"}, "constructor": {"prototype": {"pollue2": "oui"}}, "nom": "fiche", "nombre": 7}');
  if (cas === 'accesseur') return { get nom() { throw new Error('accesseur piégé'); }, nombre: 1 };
  if (cas === 'types') return { nom: { toString: () => HTML }, nombre: '7' };
  if (cas === 'infini') return { nom: 'x', nombre: Infinity };
  if (cas === 'texte') return 'pas une fiche';
  if (cas === 'html') return { nom: HTML, nombre: 1, autre: HTML };
  return { nom: 'fiche', nombre: 7 };
}
`;

const SITE = 'https://site.test';

describe('zone 7, vérifié sain : les adresses d’une bibliothèque web', () => {
  const erreurs = (adresse: string) => compiler(source(adresse)).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);

  it('une bibliothèque ne se charge jamais d’un autre site, ni par une adresse qui remonte', () => {
    for (const adresse of [
      'https://attaquant.test/x.js', 'http://attaquant.test/x.js', '//attaquant.test/x.js', 'HTTPS://attaquant.test/x.js',
      'data:text/javascript,export const enTexte=()=>1', 'blob:https://site.test/1', 'javascript:alert(1)', 'file:///etc/passwd',
      '/outils/../../x.js', './../x.js', '../x.js', '/\\\\attaquant.test/x.js', '/outils/x.js?x=//attaquant.test', '/outils/x.js#x',
      '/ outils/x.js', '', '/', './x.exe', 'attaquant.test:443/x.js', '@/x', 'Marked',
    ]) {
      expect(erreurs(adresse).length, `« ${adresse} » aurait dû être refusée`).toBeGreaterThan(0);
    }
  });

  it('les trois formes permises passent', () => {
    for (const adresse of ['/outils/x.js', './outils/x.js', 'marked', '@org/paquet/sous-chemin']) expect(erreurs(adresse), adresse).toEqual([]);
  });
});

describe.skipIf(SANS_NAVIGATEUR)('zone 7, vérifié sain : ce que rend une bibliothèque web', { timeout: 300_000 }, () => {
  let navigateur: any;
  const dossiers: Record<string, string> = {};
  beforeAll(async () => {
    const statique = siteStatique(source('/outils/x.js'));
    statique.set('outils/x.js', BIBLIOTHEQUE);
    dossiers.statique = ecrireStatique('z7-biblio-statique', statique);
    const web = projetWeb(source('/outils/x.js'));
    web.set('public/outils/x.js', BIBLIOTHEQUE);
    dossiers.web = await construireWeb('z7-biblio-web', web);
    navigateur = await chromium();
  }, 600_000);
  afterAll(async () => { await navigateur?.close(); });

  for (const cible of ['statique', 'web']) {
    it(`${cible} : seul ce qui a le type écrit entre dans le programme, et reste du texte dans la page`, async () => {
      for (const entetes of [false, true]) {
        const contexte = await navigateur.newContext();
        const demandes = await servirEnHttps(contexte, SITE, dossiers[cible], { entetes });
        const page = await contexte.newPage();
        await page.goto(`${SITE}/`);
        const essayer = async (bouton: string, cas: string) => {
          await page.getByLabel('Cas').fill(cas);
          await page.getByRole('button', { name: bouton, exact: true }).click();
          await page.waitForTimeout(500);
          return page.evaluate(() => ({
            // Les espaces insécables de la typographie française redeviennent des espaces.
            texte: document.querySelector('main')!.innerText.replace(/[\u00a0\u202f]/g, ' '),
            xss: (window as any).__xss,
            injecte: document.querySelector('#z7inj') !== null,
            pollue: `${({} as any).pollue}/${({} as any).pollue2}`,
          }));
        };
        const sain = (vu: { xss: unknown; injecte: boolean; pollue: string }, cas: string) => {
          expect(vu.xss, `${cas} : un script de la bibliothèque est passé par le rendu`).toBeUndefined();
          expect(vu.injecte, `${cas} : du HTML est entré dans la page`).toBe(false);
          expect(vu.pollue, `${cas} : l'objet de base est pollué`).toBe('undefined/undefined');
        };

        let vu = await essayer('Texte', 'simple');
        expect(vu.texte).toContain('Rendu : texte simple');
        expect(vu.texte).toContain('Etat : pret');
        // La bibliothèque est chargée une fois, depuis le site.
        expect(demandes.filter((d) => d.endsWith('/outils/x.js'))).toHaveLength(1);

        vu = await essayer('Texte', 'html');
        expect(vu.texte).toContain('Rendu : <b id="z7inj">x</b>');
        sain(vu, 'html');

        vu = await essayer('Texte', 'promesse');
        expect(vu.texte).toContain('Rendu : plus tard');

        for (const cas of ['objet', 'nombre', 'liste', 'fonction', 'rien', 'promesse-fausse']) {
          vu = await essayer('Texte', cas);
          expect(vu.texte, cas).toContain('Rendu : plus tard');
          expect(vu.texte, cas).toMatch(/Etat : erreur : .*au lieu d'un texte/);
          sain(vu, cas);
        }
        vu = await essayer('Texte', 'exception');
        expect(vu.texte).toContain('Etat : erreur : panne de la bibliothèque');

        vu = await essayer('Fiche', 'simple');
        expect(vu.texte).toContain('Fiche : fiche 7');
        vu = await essayer('Fiche', 'proto');
        expect(vu.texte).toContain('Fiche : fiche 7');
        sain(vu, 'proto');
        vu = await essayer('Fiche', 'html');
        expect(vu.texte).toContain('Fiche : <b id="z7inj">x</b>');
        sain(vu, 'fiche html');
        for (const cas of ['accesseur', 'types', 'infini', 'texte']) {
          vu = await essayer('Fiche', cas);
          expect(vu.texte, cas).toMatch(/Etat : erreur : /);
          expect(vu.texte, cas).toContain('Fiche : <b id="z7inj">x</b>');
          sain(vu, cas);
        }
        await contexte.close();
      }
    });
  }
});
