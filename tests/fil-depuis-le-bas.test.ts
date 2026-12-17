import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { erreurs, programme } from './analyse/aide.js';
import { chromium, construireWeb, ecrireStatique, projetWeb, SANS_NAVIGATEUR, servir, type Site } from './revue-400/aide-z7.js';

/**
 * « colonne avec defilement interne depuis le bas : » : un fil s'ouvre sur sa fin, suit ce qui s'ajoute et un dernier message
 * qui grandit, ne bouge plus quand la personne remonte, et repart quand elle revient en bas.
 */
const FIL = (zone = 'colonne avec defilement interne depuis le bas :') => programme(
  'page "accueil" :', '>variable messages = ["M1", "M2", "M3", "M4", "M5", "M6", "M7", "M8", "M9", "M10", "M11", "M12", "M13", "M14", "M15", "M16", "M17", "M18", "M19", "M20", "M21", "M22", "M23", "M24", "M25", "M26", "M27", "M28", "M29", "M30"]',
  '>variable reponse = "Début"', '>ligne avec hauteur ecran :', `>>${zone}`, '>>>pour chaque m dans messages :', '>>>>texte m', '>>>texte reponse',
  '>bouton "Ajouter"', '>quand l\'utilisateur clique sur "Ajouter" :', '>>ajouter "Nouveau" a messages',
  '>bouton "Repondre"', '>quand l\'utilisateur clique sur "Repondre" :', '>>toutes les 250 millisecondes :', '>>>changer reponse par "{reponse} et encore quelques mots qui font grandir la dernière réponse"',
);
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' } as never;
const tout = (f: Map<string, unknown>, motif = /./) => [...f].filter(([n, v]) => typeof v === 'string' && motif.test(n)).map(([, v]) => v).join('\n');

describe('un fil qui suit sa fin : le langage', () => {
  it('se lit, seul ou avec d’autres options, sur une colonne, un bloc ou une section', () => {
    for (const zone of ['colonne avec defilement interne depuis le bas :', 'colonne avec defilement interne depuis le bas et espacement petite :', 'bloc avec defilement interne depuis le bas :', 'section "Fil" avec fond gris et defilement interne depuis le bas :', 'colonne avec defilement interne :']) expect(erreurs(FIL(zone)), zone).toEqual([]);
  });
  const refus = (zone: string) => compiler(FIL(zone)).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)[0] ?? '';
  it('une écriture voisine dit la bonne, avec la ligne', () => {
    expect(refus('colonne avec defilement bas :')).toContain('avec defilement interne depuis le bas');
    expect(refus('colonne avec defilement interne depuis le haut :')).toMatch(/^5 : .*attend « le bas », pas « haut »/);
    expect(refus('colonne avec defilement interne depuis :')).toMatch(/attend « le bas »/);
  });
  const application = (zone?: string) => compiler(FIL(zone)).application! as never;
  it('chaque application a une zone qui défile seule, et une qui suit sa fin', () => {
    expect(tout(genererProjetApple(application(), options).fichiers, /PageAccueil/)).toContain('ZoneDefilanteHumalis(depuisLeBas: true) {');
    expect(tout(genererProjetApple(application('colonne avec defilement interne :'), options).fichiers, /PageAccueil/)).toContain('ZoneDefilanteHumalis {');
    expect(tout(genererProjetAndroid(application(), options).fichiers, /PageAccueil/)).toMatch(/ZoneDefilanteHumalis\([^\n]*depuisLeBas = true/);
    expect(tout(genererProjetAndroid(application('colonne avec defilement interne :'), options).fichiers, /PageAccueil/)).toMatch(/ZoneDefilanteHumalis\((?![^\n]*depuisLeBas)/);
    expect(tout(genererProjetWindows(application(), options).fichiers, /PageAccueil/)).toContain('UI.ZoneDefilante(true, ');
    expect(tout(genererProjetWindows(application('colonne avec defilement interne :'), options).fichiers, /PageAccueil/)).toContain('UI.ZoneDefilante(false, ');
  });
});

/** Joué en mouvement : la place du fil est lue à chaque image pendant que la réponse s'écrit. */
describe.skipIf(SANS_NAVIGATEUR)('un fil qui suit sa fin : dans un navigateur', () => {
  const sites: Record<string, Site> = {};
  let nav: any;
  beforeAll(async () => {
    sites.web = await servir(await construireWeb('fil-web', projetWeb(FIL())));
    sites.statique = await servir(ecrireStatique('fil-statique', genererProjetStatique(compiler(FIL()).application! as never, options) as never));
    nav = await chromium();
  }, 180_000);
  afterAll(async () => { await nav?.close(); for (const s of Object.values(sites)) await s.fermer(); });

  const ouvrir = async (cible: string) => {
    const page = await (await nav.newContext({ viewport: { width: 420, height: 500 } })).newPage();
    const fautes: string[] = [];
    page.on('pageerror', (e: Error) => fautes.push(e.message));
    await page.goto(sites[cible]!.url);
    await page.waitForTimeout(400);
    const reste = () => page.evaluate(() => { const z = document.querySelector('.humalis-defilement-bas')!; return Math.round(z.scrollHeight - z.clientHeight - z.scrollTop); });
    const haut = () => page.evaluate(() => Math.round(document.querySelector('.humalis-defilement-bas')!.scrollTop));
    /** Le plus grand écart au bas, et la place, à chaque image dessinée pendant ce temps. */
    const filmer = (ms: number) => page.evaluate(async (duree: number) => {
      const places: number[] = [], restes: number[] = [], hauteurs = new Set<number>(), fin = performance.now() + duree;
      while (performance.now() < fin) {
        await new Promise(requestAnimationFrame);
        const z = document.querySelector('.humalis-defilement-bas')!;
        places.push(Math.round(z.scrollTop)); restes.push(Math.round(z.scrollHeight - z.clientHeight - z.scrollTop)); hauteurs.add(z.scrollHeight);
      }
      return { places: [...new Set(places)], pire: Math.max(...restes), hauteurs: hauteurs.size, images: places.length };
    }, ms);
    const roue = async (dy: number) => { await page.mouse.move(150, 200); await page.mouse.wheel(0, dy); await page.waitForTimeout(250); };
    return { page, fautes, reste, haut, filmer, roue };
  };

  for (const cible of ['web', 'statique']) {
    it(`${cible} : s’ouvre en bas, suit un message de plus et un message qui grandit`, async () => {
      const p = await ouvrir(cible);
      expect(await p.haut()).toBeGreaterThan(100);
      expect(await p.reste()).toBeLessThanOrEqual(1);
      await p.page.getByRole('button', { name: 'Ajouter' }).click();
      await p.page.waitForTimeout(150);
      expect(await p.reste()).toBeLessThanOrEqual(1);
      await p.page.getByRole('button', { name: 'Repondre' }).click();
      const film = await p.filmer(2500);
      expect(film.hauteurs, 'la réponse grandit').toBeGreaterThan(4);
      expect(film.pire, 'jamais décollé du bas, à aucune image').toBeLessThanOrEqual(1);
      expect(p.fautes).toEqual([]);
    }, 60_000);

    it(`${cible} : remontée, la personne lit sans que rien ne bouge ; revenue en bas, le fil repart`, async () => {
      const p = await ouvrir(cible);
      await p.page.getByRole('button', { name: 'Repondre' }).click();
      await p.page.waitForTimeout(400);
      await p.roue(-300);
      const lue = await p.filmer(2000);
      expect(lue.hauteurs, 'la réponse grandit toujours').toBeGreaterThan(3);
      expect(lue.places, 'une seule place pendant toute la lecture').toHaveLength(1);
      await p.roue(100_000);
      const suivie = await p.filmer(2000);
      expect(suivie.hauteurs).toBeGreaterThan(3);
      expect(suivie.pire).toBeLessThanOrEqual(1);
    }, 60_000);

    it(`${cible} : un tout petit geste vers le haut suffit à arrêter le fil`, async () => {
      const p = await ouvrir(cible);
      await p.page.getByRole('button', { name: 'Repondre' }).click();
      await p.page.waitForTimeout(300);
      await p.roue(-12);
      expect((await p.filmer(1500)).places).toHaveLength(1);
    }, 60_000);
  }
  it('web : sans « depuis le bas », la zone s’ouvre en haut et ne suit rien', async () => {
    const site = await servir(await construireWeb('fil-web-simple', projetWeb(FIL('colonne avec defilement interne :'))));
    const page = await nav.newPage();
    await page.goto(site.url);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.querySelector('.humalis-defilement-interne')!.scrollTop)).toBe(0);
    await site.fermer();
  }, 120_000);
});
