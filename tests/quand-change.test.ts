import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { erreurs, programme } from './analyse/aide.js';
import { construireWeb, ecrireStatique, playwright, projetWeb, SANS_NAVIGATEUR, servir, siteStatique, type Site } from './revue-400/aide-z7.js';

/** « quand l'utilisateur change "Niveau" : » : une case, un choix, une liste, une date ou une heure que la personne change. */
const page = (...lignes: string[]) => programme('page "accueil" a l\'adresse "/" :', '>titre "A"', ...lignes);
const evenement = (champ: string, nom: string) => page(`>${champ}`, `>quand l'utilisateur change "${nom}" :`, '>>afficher "oui"');

describe('quand l’utilisateur change — la phrase', () => {
  it('vaut pour une case, un choix, une liste, une date et une heure', () => {
    for (const champ of ['case a cocher "N"', 'choix "N" parmi ["a", "b"]', 'liste deroulante "N" parmi ["a", "b"]', 'champ date "N"', 'champ heure "N"']) expect(erreurs(evenement(champ, 'N')), champ).toEqual([]);
  });
  it('un champ où l’on écrit garde ses mots, et le compilateur les donne', () => {
    for (const champ of ['champ "N"', 'champ nombre "N"', 'champ texte long "N"', 'champ mot de passe "N"']) expect(erreurs(evenement(champ, 'N')).join(), champ).toMatch(/on écrit dans « N » : utilisez « ecrit dans "N" »/);
  });
  it('un bouton, ou rien de ce nom, est refusé', () => {
    expect(erreurs(evenement('bouton "N"', 'N')).join()).toMatch(/« change "N" » attend une case à cocher, un choix, une liste déroulante, une date ou une heure/);
    expect(erreurs(evenement('case a cocher "M"', 'N'))).toHaveLength(1);
  });
  it('« ecrit dans » une case renvoie vers « change »', () => {
    expect(erreurs(page('>case a cocher "N"', '>quand l\'utilisateur ecrit dans "N" :', '>>afficher "x"')).join()).toMatch(/quand l'utilisateur change "N" :/);
  });
});

const SOURCE = page(
  '>variable vus = ""', '>variable lignes = ["un", "deux"]',
  '>liste deroulante "Niveau" parmi ["Facile" valeur "f", "Dur" valeur "d"]', '>quand l\'utilisateur change "Niveau" :', '>>changer vus par "{vus} niveau={champ "Niveau"}"',
  '>choix "Taille" parmi ["S", "M"] avec valeur "S"', '>quand l\'utilisateur change "Taille" :', '>>changer vus par "{vus} taille={champ "Taille"}"',
  '>case a cocher "Seul"', '>quand l\'utilisateur change "Seul" :', '>>si champ "Seul" est vrai :', '>>>changer vus par "{vus} seul=oui"', '>>sinon :', '>>>changer vus par "{vus} seul=non"',
  '>champ date "Jour"', '>quand l\'utilisateur change "Jour" :', '>>changer vus par "{vus} jour={champ "Jour"}"',
  '>pour chaque l dans lignes :', '>>case a cocher "Fait"', '>>quand l\'utilisateur change "Fait" :', '>>>changer vus par "{vus} ligne={l}"',
  '>bouton "Poser"', '>quand l\'utilisateur clique sur "Poser" :', '>>remplir champ "Niveau" avec "f"', '>>remplir champ "Seul" avec vrai',
  '>texte "[{vus}]"',
);

describe('quand l’utilisateur change — les applications', () => {
  const app = () => { const c = compiler(SOURCE); expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]); return c.application!; };
  const o = { nom: 'Essai', source: 'a.humalis' } as never;
  const tout = (f: Map<string, unknown>, fin: string) => [...f].filter(([n]) => n.endsWith(fin)).map(([, c]) => String(c)).join('\n');
  it('une page qui n’a qu’une case embarque ce qui suit ses changements', () => {
    const c = compiler(page('>variable vu = ""', '>texte vu', '>case a cocher "Seul"', '>quand l\'utilisateur change "Seul" :', '>>changer vu par "oui"'));
    expect(tout(genererProjetApple(c.application!, o).fichiers, '/Champs.swift')).toContain('func suiviHumalis');
  });
  it('seul le geste de la personne appelle l’événement, avec la ligne de la boucle', () => {
    const swift = tout(genererProjetApple(app(), o).fichiers, '.swift');
    expect(swift).toMatch(/choisi: suiviHumalis\(\$champNiveau\) \{ quandChangeNiveau\(\) \}/);
    expect(swift).toMatch(/Toggle\(isOn: suiviHumalis\(\$champSeul\) \{ quandChangeSeul\(\) \}\)/);
    expect(swift).toMatch(/suiviHumalis\(\$champFait\w*\[cleLigneL\]\) \{ quandChangeFait\w*\(l\w*, cleLigneL\) \}/);
    expect(swift).not.toMatch(/onChange\(of: champ(Niveau|Seul)/);
    const kotlin = tout(genererProjetAndroid(app(), o).fichiers, '.kt');
    expect(kotlin).toMatch(/val changeChampNiveau = champNiveau != it; champNiveau = it; if \(changeChampNiveau\) portee\.launch \{ quandChangeNiveau\(\) \}/);
    expect(kotlin).toMatch(/quandChangeFait\w*\(l, cleLigneL\)/);
    const cs = tout(genererProjetWindows(app(), o).fichiers, '.cs');
    expect(cs).toMatch(/UI\.Champ\("[^"]+", "Niveau".*change: \(\) => UI\.Lancer\(\(\) => QuandChange\w*Niveau\(\)\)/);
    expect(cs).not.toMatch(/champNiveau\.Change \+=/);
  });
});

describe.skipIf(SANS_NAVIGATEUR).each(['web', 'statique'] as const)('quand l’utilisateur change — dans un navigateur, cible %s', (cible) => {
  let site: Site, nav: any;
  beforeAll(async () => {
    site = await servir(cible === 'web' ? await construireWeb('quand-change', projetWeb(SOURCE)) : ecrireStatique('quand-change-statique', siteStatique(SOURCE)), { entetes: false });
    nav = await (playwright() as any).chromium.launch();
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); });

  it('la nouvelle valeur est déjà là ; une valeur posée par la page ne compte pas', async () => {
    const p = await (await nav.newContext()).newPage();
    const fautes: string[] = [];
    p.on('pageerror', (e: Error) => fautes.push(e.message));
    await p.goto(site.url);
    await p.waitForLoadState('networkidle');
    const lu = (t: string) => p.getByText(`[${t}]`, { exact: true }).waitFor({ timeout: 5000 });
    await p.locator('select').selectOption({ label: 'Dur' });
    await lu(' niveau=d');
    await p.getByRole('radio', { name: 'M' }).check();
    await lu(' niveau=d taille=M');
    await p.getByRole('checkbox', { name: 'Seul' }).check();
    await p.getByRole('checkbox', { name: 'Seul' }).uncheck();
    await lu(' niveau=d taille=M seul=oui seul=non');
    await p.locator('input[type=date]').fill('2026-12-22');
    await p.locator('input[type=date]').blur();
    await lu(' niveau=d taille=M seul=oui seul=non jour=2026-12-22');
    await p.getByRole('checkbox', { name: 'Fait' }).nth(1).check();
    const fin = ' niveau=d taille=M seul=oui seul=non jour=2026-12-22 ligne=deux';
    await lu(fin);
    await p.getByRole('button', { name: 'Poser' }).click();
    await p.waitForTimeout(200);
    await lu(fin);
    expect(await p.locator('select').inputValue()).toBe('f');
    expect(fautes).toEqual([]);
  }, 60_000);
});
