/**
 * Un « deroulant » posé dans un « menu » devient un sous-menu : « Ressources ▾ » ouvre ses liens. Sur le web, un bouton
 * (aria-expanded, aria-controls) ouvre un panneau au clic ou au clavier ; Échap le referme et rend le focus à l'entrée ;
 * un clic à côté le referme ; un seul est ouvert à la fois. Dans un menu vertical ou replié, c'est une section dépliée.
 * Apple : un Menu ; Android : un DropdownMenu ; Windows : un menu à la flèche ; en colonne, une section dépliable.
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique, SOUS_MENUS_JS } from '../src/cibles/statique/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';
import { chromium, SANS_NAVIGATEUR } from './revue-400/aide-z7.js';

const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);
const tout = (fichiers: Map<string, unknown>) => [...fichiers.values()].filter((v): v is string => typeof v === 'string').join('\n');

const PAGES = ['accueil', 'tarifs', 'documentation', 'aide', 'blog'].map((p) => `page "${p}" :\n    titre "${p}"\n`).join('\n');
const SITE = `${programme(
  'entete :',
  '>menu repliable :',
  '>>lien "Accueil" vers "accueil"',
  '>>lien "Tarifs" vers "tarifs"',
  '>>deroulant "Ressources" :',
  '>>>lien "Documentation" vers "documentation"',
  '>>>lien "Aide" vers "aide"',
  '>>>lien "Blog" vers "blog"',
  '>>>lien "État du service" vers "https://etat.exemple.fr"',
  '>>deroulant "À propos" :',
  '>>>lien "Équipe" vers "accueil"',
)}\n\n${PAGES}`;

const GUIDE = programme(
  'page "guide" :',
  '>menu vertical :',
  '>>lien "Commencer" vers "guide"',
  '>>deroulant "Les pages" :',
  '>>>lien "Les éléments" vers "guide"',
  '>titre "Le guide"',
);

const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return r.application!;
};

describe('un sous-menu : ce que dit verifier', () => {
  it('accepte un deroulant de liens dans un menu, en ligne, replié ou vertical', () => {
    expect(erreurs(SITE)).toEqual([]);
    expect(erreurs(GUIDE)).toEqual([]);
  });

  it('refuse autre chose que des liens, un deuxième niveau, « avec ouvert », et un sous-menu vide', () => {
    const menu = (...lignes: string[]) => erreurs(programme('page "p" :', '>menu :', '>>lien "P" vers "p"', ...lignes, '>titre "P"'));
    expect(menu('>>deroulant "R" :', '>>>texte "Bonjour"')[0]).toBe('5 : un sous-menu (un deroulant dans un menu) ne contient que des liens : « texte » n’y va pas.');
    expect(menu('>>deroulant "R" :', '>>>lien "A" vers "p"', '>>>deroulant "S" :', '>>>>lien "B" vers "p"')[0]).toBe('6 : un sous-menu ne s’ouvre pas dans un autre : un seul niveau, pour que le clavier et le téléphone s’y retrouvent.');
    expect(menu('>>deroulant "R" avec ouvert :', '>>>lien "A" vers "p"')[0]).toBe('4 : un sous-menu s’ouvre au clic : « avec ouvert » ne s’y écrit pas.');
    expect(menu('>>deroulant "R" :')[0]).toBe('4 : le sous-menu « R » n’a aucun lien.');
    // Hors d'un menu, un deroulant garde son sens.
    expect(erreurs(programme('page "p" :', '>titre "P"', '>deroulant "R" avec ouvert :', '>>texte "Bonjour"'))).toEqual([]);
  });
});

describe('un sous-menu : le web', () => {
  it('le site : un bouton qui contrôle un panneau caché, et le script des sous-menus', () => {
    const fichiers = genererProjetMoteur(application(SITE), { nom: 'essai', source: 'a.humalis' });
    const code = tout(fichiers);
    expect(code).toMatch(/<div class="humalis-sous-menu"><button type="button" id="([\w-]+)-titre"[^>]*aria-expanded="false" aria-controls="\1-zone"[^>]*class="humalis-sous-menu-bouton"[^>]*>/);
    expect(code).toMatch(/<div id="[\w-]+-zone" aria-labelledby="[\w-]+-titre" class="humalis-sous-menu-liste" hidden[^>]*>/);
    expect(code).toContain('Les sous-menus');
    expect(code).toContain('.humalis-sous-menu-liste');
  });

  it('le site statique : le même balisage, et le même script', () => {
    const fichiers = genererProjetStatique(application(SITE), { nom: 'essai', source: 'a.humalis' });
    const code = tout(fichiers);
    expect(code).toContain('class="humalis-sous-menu-bouton"');
    expect(code).toContain('Les sous-menus');
    // Le script se lit sans erreur (une erreur casserait tout humalis.js).
    expect(() => new Function(SOUS_MENUS_JS)).not.toThrow();
    expect(SOUS_MENUS_JS).toContain("replace(/(?:\\/index)?(?:\\.html)?\\/*$/, '')");
  });

  it.skipIf(SANS_NAVIGATEUR)('dans un vrai navigateur : clic, clavier, Échap, clic à côté, un seul ouvert, page active', { timeout: 120_000 }, async () => {
    const fichiers = genererProjetStatique(application(SITE), { nom: 'essai', source: 'a.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-sous-menu-'));
    for (const [chemin, contenu] of fichiers) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu as string);
    }
    const navigateur = await chromium();
    try {
      const page = await (await navigateur.newContext({ viewport: { width: 1200, height: 700 } })).newPage();
      const erreursPage: string[] = [];
      page.on('pageerror', (e: Error) => erreursPage.push(e.message));
      await page.goto(pathToFileURL(join(dossier, 'aide.html')).href);
      // Le site statique se redessine juste après l'événement : on lit l'état et le focus un instant plus tard.
      const etat = async () => (await page.waitForTimeout(60), page.evaluate(() => [...document.querySelectorAll('.humalis-sous-menu')].map((s) => ({
        ouvert: s.querySelector('.humalis-sous-menu-bouton')!.getAttribute('aria-expanded'),
        cache: s.querySelector('.humalis-sous-menu-liste')!.hasAttribute('hidden'),
        actif: s.classList.contains('humalis-actif'),
      }))));
      const focus = async () => (await page.waitForTimeout(60), page.evaluate(() => document.activeElement?.textContent?.trim()));
      // La page « aide » est dans « Ressources » : l'entrée est marquée, et le lien porte aria-current.
      expect((await etat())[0]).toEqual({ ouvert: 'false', cache: true, actif: true });
      expect(await page.evaluate(() => document.querySelector('.humalis-sous-menu-liste a[aria-current="page"]')?.textContent?.trim())).toBe('Aide');
      // Au clic : il s'ouvre ; un deuxième sous-menu ouvert referme le premier.
      await page.click('text=Ressources');
      expect((await etat())[0]).toMatchObject({ ouvert: 'true', cache: false });
      await page.click('text=À propos');
      expect((await etat()).map((e) => e.ouvert)).toEqual(['false', 'true']);
      // Un clic à côté referme tout.
      await page.mouse.click(1000, 600);
      expect((await etat()).map((e) => e.ouvert)).toEqual(['false', 'false']);
      // Au clavier : la flèche du bas ouvre et va au premier lien, puis de lien en lien ; Fin, Début.
      await page.focus('.humalis-sous-menu-bouton');
      await page.keyboard.press('ArrowDown');
      expect((await etat())[0].ouvert).toBe('true');
      expect(await focus()).toBe('Documentation');
      await page.keyboard.press('ArrowDown');
      expect(await focus()).toBe('Aide');
      await page.keyboard.press('End');
      expect(await focus()).toBe('État du service');
      await page.keyboard.press('ArrowDown');
      expect(await focus()).toBe('Documentation');
      await page.keyboard.press('Home');
      expect(await focus()).toBe('Documentation');
      await page.keyboard.press('ArrowUp');
      expect(await focus()).toBe('État du service');
      // Échap referme et rend le focus à l'entrée.
      await page.keyboard.press('Escape');
      expect((await etat())[0].ouvert).toBe('false');
      expect(await focus()).toBe('Ressources');
      // Comme Safari, qui ne donne pas le focus à un bouton cliqué : Échap referme quand même après un clic de souris.
      await page.evaluate("document.activeElement.blur(); addEventListener('mousedown', (e) => e.preventDefault(), { capture: true, once: true })");
      await page.click('.humalis-sous-menu-bouton');
      expect((await etat())[0].ouvert).toBe('true');
      await page.keyboard.press('Escape');
      expect((await etat())[0].ouvert).toBe('false');
      expect(await focus()).toBe('Ressources');
      // Entrée ouvre ; Tab qui sort du sous-menu le referme.
      await page.keyboard.press('Enter');
      expect((await etat())[0].ouvert).toBe('true');
      for (let i = 0; i < 5; i++) await page.keyboard.press('Tab');
      expect((await etat())[0].ouvert).toBe('false');
      expect(erreursPage).toEqual([]);
    } finally {
      await navigateur.close();
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});

describe('un sous-menu : les applications', () => {
  it('Apple : un Menu en ligne, une section dépliable en colonne et dans la barre latérale', () => {
    const ligne = tout(genererProjetApple(application(SITE), { nom: 'Essai', source: 'a.humalis' }).fichiers);
    expect(ligne).toMatch(/Menu \{[\s\S]*?Button\(/);
    expect(ligne).toContain('GroupeMenu(');
    const colonne = tout(genererProjetApple(application(GUIDE), { nom: 'Essai', source: 'a.humalis' }).fichiers);
    expect(colonne).toMatch(/DisclosureGroup|DeroulantHumalis/);
  });

  it('Android : un DropdownMenu en ligne, une section dépliable en colonne', () => {
    const ligne = tout(genererProjetAndroid(application(SITE), { nom: 'Essai', source: 'a.humalis' }).fichiers);
    expect(ligne).toContain('DropdownMenu(');
    expect(ligne).toContain('DropdownMenuItem(');
    const colonne = tout(genererProjetAndroid(application(GUIDE), { nom: 'Essai', source: 'a.humalis' }).fichiers);
    expect(colonne).not.toContain('DropdownMenu(');
    expect(colonne).toMatch(/Text\(if \(vrai\(\w+\)\) "−" else "\+"/);
  });

  it('Windows : un menu à la flèche en ligne, une section dépliable en colonne', () => {
    const ligne = tout(genererProjetWindows(application(SITE), { nom: 'Essai', source: 'a.humalis' }).fichiers);
    expect(ligne).toContain('UI.SousMenu(');
    const colonne = tout(genererProjetWindows(application(GUIDE), { nom: 'Essai', source: 'a.humalis' }).fichiers);
    expect(colonne).toContain('UI.Deroulant(');
  });
});
