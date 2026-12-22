import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { verifierLargeurPourLaCible } from '../src/cibles/appareil.js';
import { compiler } from '../src/compilateur.js';
import { erreurs, programme } from './analyse/aide.js';
import { construireWeb, ecrireStatique, playwright, projetWeb, SANS_NAVIGATEUR, servir, siteStatique, type Site } from './revue-400/aide-z7.js';

/** « bloc avec largeur reglable dans largeur_historique : » : le bord d'un bloc se glisse, et la variable garde sa largeur. */
const page = (...lignes: string[]) => programme('page "accueil" a l\'adresse "/" :', '>titre "A"', ...lignes);
const bloc = (option: string, variable = 'variable l = rien') => page(`>${variable}`, `>${option} :`, '>>texte "x"');

describe('largeur reglable — la phrase', () => {
  it('vaut pour un bloc, une ligne, une colonne et une grille, avec les autres options', () => {
    for (const genre of ['bloc', 'ligne', 'colonne', 'grille']) expect(erreurs(bloc(`${genre} avec fond gris et largeur reglable dans l et ancre "a"`)), genre).toEqual([]);
    expect(erreurs(bloc('bloc avec largeur reglable dans l', 'variable l = 300 avec memorisee'))).toEqual([]);
    expect(erreurs(bloc('bloc avec largeur reglable dans l', 'variable l = rien avec memorisee'))).toEqual([]);
  });
  it('la variable reçoit un nombre', () => {
    expect(erreurs(bloc('bloc avec largeur reglable dans l', 'variable l = "x"')).join()).toMatch(/« l » est un texte ; elle reçoit une largeur en points\. Déclarez variable l = rien/);
    expect(erreurs(bloc('bloc avec largeur reglable dans l', 'calcul l = 3')).join()).toMatch(/« l »/);
    expect(erreurs(bloc('bloc avec largeur reglable dans l', 'variable m = rien'))).toHaveLength(1);
    expect(erreurs(page('>variable l = rien', '>bloc avec largeur reglable dans l :', '>>texte "{l * 2}"')).join()).toBe('');
  });
  it('sans sa variable, ou sur un autre bloc, le message donne la phrase', () => {
    const dit = (option: string) => { try { return erreurs(bloc(option)).join(); } catch (e) { return (e as Error).message; } };
    expect(dit('bloc avec largeur reglable')).toMatch(/largeur reglable dans largeur_menu/);
    expect(dit('accordeon avec largeur reglable dans l')).toMatch(/se règle sur un bloc, une ligne, une colonne ou une grille/);
  });
  it('les applications gardent la mise en page, et le disent', () => {
    for (const cible of ['apple', 'android', 'windows']) expect(verifierLargeurPourLaCible(compiler(bloc('bloc avec largeur reglable dans l')).application!, cible)).toEqual([expect.objectContaining({ gravite: 'avertissement', ligne: 4, message: expect.stringMatching(/ne se glisse pas encore/) })]);
    for (const cible of ['web', 'desktop', 'statique']) expect(verifierLargeurPourLaCible(compiler(bloc('bloc avec largeur reglable dans l')).application!, cible)).toEqual([]);
  });
});

const CSS = '.cadre{display:flex;height:300px;width:100%} .menu{width:240px;min-width:160px;max-width:400px;box-sizing:border-box} .suite{flex:1;min-width:200px} .fin{width:200px;min-width:100px} @media (max-width:600px){.cadre{display:block}.menu,.fin{width:auto;max-width:none}}';
const SOURCE = programme('page "accueil" a l\'adresse "/" :', '>titre "A"',
  '>variable gauche = rien avec memorisee', '>variable droite = rien', '>variable tours = 0',
  '>bloc avec style "cadre" :',
  '>>bloc avec style "menu" et largeur reglable dans gauche :', '>>>texte "Menu"',
  '>>bloc avec style "suite" :', '>>>texte "Suite [{gauche}] [{droite}] {tours}"',
  '>>bloc avec style "fin" et largeur reglable dans droite :', '>>>texte "Fin"',
  '>bouton "Tour"', '>quand l\'utilisateur clique sur "Tour" :', '>>changer tours par tours + 1',
  '>bouton "Poser"', '>quand l\'utilisateur clique sur "Poser" :', '>>changer gauche par 220',
);

describe.skipIf(SANS_NAVIGATEUR).each(['web', 'statique'] as const)('largeur reglable — dans un navigateur, cible %s', (cible) => {
  let site: Site, nav: any;
  beforeAll(async () => {
    const dossier = cible === 'web' ? await construireWeb('largeur-reglable', projetWeb(SOURCE)) : ecrireStatique('largeur-statique', siteStatique(SOURCE));
    const html = join(dossier, 'index.html');
    writeFileSync(html, readFileSync(html, 'utf8').replace('</head>', `<style>${CSS}</style></head>`));
    site = await servir(dossier, { entetes: false });
    nav = await (playwright() as any).chromium.launch();
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); });

  it('se glisse, se règle au clavier, s’arrête aux limites du CSS, revient au départ et se retient', async () => {
    const contexte = await nav.newContext({ viewport: { width: 1000, height: 700 } });
    const p = await contexte.newPage();
    const fautes: string[] = [];
    p.on('pageerror', (e: Error) => fautes.push(e.message));
    const ouvrir = async () => {
      await p.goto(site.url); await p.waitForLoadState('networkidle'); await p.waitForTimeout(150);
    };
    await ouvrir();
    const large = (c: string) => p.locator(c).evaluate((e: any) => Math.round(e.getBoundingClientRect().width));
    const poignee = (c: string) => p.locator(`${c} [role=separator]`);
    const glisser = async (c: string, dx: number) => {
      const b = await poignee(c).boundingBox();
      await p.mouse.move(b.x + b.width / 2, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + b.width / 2 + dx / 2, b.y + 50); await p.mouse.move(b.x + b.width / 2 + dx, b.y + 60); await p.mouse.up(); await p.waitForTimeout(80);
    };
    const vu = async () => /Suite (\[.*\]) \d/.exec(await p.locator('.suite').innerText())![1];
    expect([await large('.menu'), await vu()]).toEqual([240, '[] []']);
    await glisser('.menu', 60);
    expect([await large('.menu'), await vu()]).toEqual([300, '[300] []']);
    await glisser('.menu', 500);
    expect(await large('.menu')).toBe(400);
    await glisser('.menu', -900);
    expect(await large('.menu')).toBe(160);
    // Le bloc de droite se tire par son bord gauche.
    await glisser('.fin', -50);
    expect(await large('.fin')).toBe(250);
    // Au clavier : 20 points, 80 avec Majuscule ; Début revient à la largeur du CSS.
    await poignee('.menu').focus();
    expect(await poignee('.menu').getAttribute('aria-label')).toBe('Régler la largeur');
    expect(await poignee('.menu').getAttribute('aria-orientation')).toBe('vertical');
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(60);
    expect(await large('.menu')).toBe(180);
    await p.keyboard.press('Shift+ArrowRight'); await p.waitForTimeout(60);
    expect([await large('.menu'), await poignee('.menu').getAttribute('aria-valuenow')]).toEqual([260, '260']);
    await p.keyboard.press('Home'); await p.waitForTimeout(60);
    expect([await large('.menu'), await vu()]).toEqual([240, '[] [250]']);
    // Un autre événement redessine la page : les largeurs restent. Une largeur posée par la page se voit aussi.
    await p.getByRole('button', { name: 'Tour' }).click(); await p.waitForTimeout(80);
    expect(await large('.fin')).toBe(250);
    await p.getByRole('button', { name: 'Poser' }).click(); await p.waitForTimeout(80);
    expect(await large('.menu')).toBe(220);
    await poignee('.menu').dblclick(); await p.waitForTimeout(80);
    expect(await large('.menu')).toBe(240);
    // « avec memorisee » : la largeur revient à la prochaine visite.
    await glisser('.menu', 40);
    await ouvrir();
    expect([await large('.menu'), await large('.fin')]).toEqual([280, 200]);
    // Fenêtre étroite, blocs l'un sous l'autre : plus de poignée, chaque bloc prend sa place ; la largeur revient ensuite.
    await p.setViewportSize({ width: 500, height: 700 }); await p.waitForTimeout(200);
    expect(await poignee('.menu').isVisible()).toBe(false);
    expect(await large('.menu')).toBeGreaterThan(400);
    await p.setViewportSize({ width: 1000, height: 700 }); await p.waitForTimeout(200);
    expect(await large('.menu')).toBe(280);
    expect(fautes).toEqual([]);
  }, 60_000);
});
