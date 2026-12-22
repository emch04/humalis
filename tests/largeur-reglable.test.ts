import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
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
  it('« largeur minimale » est le contraire de « largeur maximale », et attend un nombre', () => {
    const avec = (valeur: string) => compiler(programme('style "copie" :', `>largeur minimale ${valeur}`, 'page "accueil" a l\'adresse "/" :', '>titre "A"', '>bloc avec style "copie" :', '>>texte "x"'));
    // Les déclarations du style : chaque cible les traduit (les applications natives savent lire « min-width »).
    expect(JSON.stringify(avec('360').application)).toContain('["min-width","360px"]');
    const css = avec('360').application!;
    const swift = [...genererProjetApple(css, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map() } as never).fichiers].filter(([n]) => n.endsWith('PageAccueil.swift')).map(([, c]) => String(c)).join();
    expect(swift).toMatch(/#if os\(macOS\)\s+\.frame\(minWidth: 360\)\s+#endif/);
    let dit = '';
    try { dit = avec('grande').diagnostics.map((d) => d.message).join(); } catch (e) { dit = (e as Error).message; }
    expect(dit).toMatch(/« largeur minimale » attend un nombre de points/);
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

// Une ligne de deux blocs, sans CSS à eux : le réglable a sa largeur de départ, le voisin prend toute la place qui reste.
const DEUX = programme('style "conversation" :', '>largeur minimale 320', 'style "copie" :', '>largeur minimale 360', 'page "accueil" a l\'adresse "/" :', '>titre "A"', '>variable l = 600 avec memorisee',
  '>ligne avec style "cadre" :', '>>colonne avec style "conversation" et largeur reglable dans l :', '>>>texte "Conversation"', '>>colonne avec style "copie" :', '>>>texte "Copie [{l}]"');
const CSS_DEUX = '@media (max-width:1100px){.conversation{max-width:50%}}';

describe.skipIf(SANS_NAVIGATEUR).each(['web', 'statique'] as const)('largeur reglable — les deux zones, cible %s', (cible) => {
  let site: Site, nav: any;
  beforeAll(async () => {
    const dossier = cible === 'web' ? await construireWeb('largeur-deux', projetWeb(DEUX)) : ecrireStatique('largeur-deux-statique', siteStatique(DEUX));
    const html = join(dossier, 'index.html');
    writeFileSync(html, readFileSync(html, 'utf8').replace('</head>', `<style>${CSS_DEUX}</style></head>`));
    site = await servir(dossier, { entetes: false });
    nav = await (playwright() as any).chromium.launch();
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); });

  it('le voisin remplit la ligne, chacun garde son minimum, un clic seul ne change rien, le double-clic rend la largeur déclarée', async () => {
    const p = await (await nav.newContext({ viewport: { width: 1400, height: 700 } })).newPage();
    const fautes: string[] = [];
    p.on('pageerror', (e: Error) => fautes.push(e.message));
    await p.goto(site.url); await p.waitForLoadState('networkidle'); await p.waitForTimeout(150);
    const zones = () => p.evaluate(() => { const r = (c: string) => document.querySelector(c)!.getBoundingClientRect(), a = r('.conversation'), b = r('.copie'), k = document.querySelector('.cadre')!, s = getComputedStyle(k); return { reglee: Math.round(a.width), copie: Math.round(b.width), libre: Math.round(k.getBoundingClientRect().right - Number.parseFloat(s.paddingRight) - b.right) }; });
    const poignee = p.locator('.conversation [role=separator]');
    const glisser = async (dx: number) => { const b = await poignee.boundingBox(); await p.mouse.move(b.x + 5, b.y + 5); await p.mouse.down(); await p.mouse.move(b.x + 5 + dx / 2, b.y + 5); await p.mouse.move(b.x + 5 + dx, b.y + 5); await p.mouse.up(); await p.waitForTimeout(80); };
    const depart = await zones();
    expect([depart.reglee, depart.libre]).toEqual([600, 0]);
    await glisser(100);
    const apres = await zones();
    expect([apres.reglee, apres.copie, apres.libre]).toEqual([700, depart.copie - 100, 0]);
    await glisser(2000);
    expect((await zones()).copie).toBeGreaterThanOrEqual(360);
    expect((await zones()).libre).toBe(0);
    await glisser(-2000);
    expect((await zones()).reglee).toBe(320);
    const b = await poignee.boundingBox();
    await p.mouse.click(b.x + 5, b.y + 5); await p.waitForTimeout(60);
    expect((await zones()).reglee).toBe(320);
    await poignee.dblclick(); await p.waitForTimeout(80);
    expect((await zones()).reglee).toBe(600);
    expect(await p.locator('.copie').innerText()).toContain('[600]');
    // Une fenêtre plus petite : la moitié au plus ; la largeur retenue revient avec la place.
    await p.setViewportSize({ width: 1000, height: 700 }); await p.waitForTimeout(200);
    const petite = await zones();
    expect(petite.reglee).toBeLessThanOrEqual(Math.ceil((petite.reglee + petite.copie + 40) / 2));
    expect(petite.libre).toBe(0);
    await p.setViewportSize({ width: 1400, height: 700 }); await p.waitForTimeout(200);
    expect((await zones()).reglee).toBe(600);
    expect(fautes).toEqual([]);
  }, 60_000);
});

