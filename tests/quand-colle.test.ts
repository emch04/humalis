import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { erreurs, programme } from './analyse/aide.js';
import { construireWeb, ecrireStatique, playwright, projetWeb, SANS_NAVIGATEUR, servir, siteStatique, type Site } from './revue-400/aide-z7.js';

/** « quand l'utilisateur colle un fichier dans "Message" dans piece : » : une image ou un fichier collé au clavier dans un champ. */
const page = (...lignes: string[]) => programme('page "accueil" a l\'adresse "/" :', '>titre "A"', ...lignes);
const collage = (champ: string, variable = 'variable piece = rien') => page(`>${variable}`, `>${champ}`, '>quand l\'utilisateur colle un fichier dans "M" dans piece :', '>>afficher "oui"');

describe('quand l’utilisateur colle un fichier — la phrase', () => {
  it('vaut pour les champs où l’on écrit', () => {
    for (const champ of ['champ "M"', 'champ texte long "M"', 'champ email "M"']) expect(erreurs(collage(champ)), champ).toEqual([]);
  });
  it('la variable reçoit un fichier : son nom, sa taille et son type se lisent', () => {
    expect(erreurs(page('>variable piece = rien', '>champ "M"', '>quand l\'utilisateur colle un fichier dans "M" dans piece :', '>>afficher "{piece.nom} {piece.taille} {piece.mime}"'))).toEqual([]);
    expect(erreurs(collage('champ "M"', 'variable piece = 3')).join()).toMatch(/elle reçoit un fichier\. Déclarez variable piece = rien/);
    expect(erreurs(collage('champ "M"', 'variable autre = rien'))).toHaveLength(1);
  });
  it('une case, une liste, un mot de passe ou un bouton est refusé', () => {
    for (const champ of ['case a cocher "M"', 'liste deroulante "M" parmi ["a"]', 'champ date "M"', 'champ mot de passe "M"']) expect(erreurs(collage(champ)).join(), champ).toMatch(/on ne colle pas de fichier dans « M »/);
    expect(erreurs(collage('bouton "M"'))).toHaveLength(1);
  });
  it('la phrase incomplète donne la phrase entière', () => {
    const dit = (ligne: string) => { try { return erreurs(page('>variable piece = rien', '>champ "M"', `>quand l'utilisateur ${ligne} :`, '>>afficher "x"')).join(); } catch (e) { return (e as Error).message; } };
    for (const ligne of ['colle dans "M"', 'colle un fichier dans "M"', 'colle une image']) expect(dit(ligne), ligne).toMatch(/quand l'utilisateur colle un fichier dans "Message" dans piece :/);
  });
  it('les applications natives l’écrivent : le champ écoute le collage, la variable reçoit le fichier, page ordinaire ou dessinée', () => {
    const ordinaire = collage('champ texte long "M"');
    const dessinee = ordinaire.replace('page "accueil" a l\'adresse "/" :', 'page "accueil" a l\'adresse "/" dessinee pour 1280 par 820 :');
    expect(dessinee).not.toBe(ordinaire);
    const attendu = {
      apple: [/\.collerFichiersHumalis \{ (await )?quandColleM\(\) \}/, /if let humalisColle = CollageHumalis\.fichier \{\s+piece = humalisColle/, 'Collage.swift'],
      android: [/AvecCollage\(\{ quandColleM\(\) \}/, /CollageHumalis\.fichier\?\.let \{ piece = it \}/, 'Collage.kt'],
      windows: [/colle: c => CollageHumalis\.Suivre\(c, \(\) => QuandOnColleDansChampM\(\)\)/, /if \(CollageHumalis\.Fichier is \{ \} hColle\d*\) /, 'Humalis/Collage.cs'],
    } as const;
    const generer = { apple: genererProjetApple, android: genererProjetAndroid, windows: genererProjetWindows } as unknown as Record<string, (a: unknown, o: unknown) => { fichiers: Map<string, unknown>; diagnostics: { gravite: string; message: string }[] }>;
    for (const source of [ordinaire, dessinee]) for (const cible of ['apple', 'android', 'windows'] as const) {
      const { application, diagnostics } = compiler(source, { cible } as never);
      expect(diagnostics.filter((d) => d.gravite === 'erreur'), cible).toEqual([]);
      const projet = generer[cible]!(application!, { nom: 'Essai', source: 'a.humalis' });
      expect(projet.diagnostics.filter((d) => d.gravite === 'erreur'), cible).toEqual([]);
      const [ecoute, recoit, fichier] = attendu[cible];
      const code = [...projet.fichiers].filter(([n]) => !n.endsWith(fichier.split('/').at(-1)!)).map(([, v]) => v).filter((v): v is string => typeof v === 'string').join('\n');
      expect(code, cible).toMatch(ecoute);
      expect(code, cible).toMatch(recoit);
      expect([...projet.fichiers.keys()].some((n) => n.endsWith(fichier)), cible).toBe(true);
    }
    // Une application qui n'en parle pas n'emporte rien.
    const sans = page('>champ "M"');
    for (const cible of ['apple', 'android', 'windows'] as const) expect([...generer[cible]!(compiler(sans, { cible } as never).application!, { nom: 'Essai', source: 'a.humalis' }).fichiers.keys()].some((n) => /Collage\.\w+$/.test(n)), cible).toBe(false);
  });
});

const SOURCE = page(
  '>variable piece = rien', '>variable vus = ""',
  '>champ texte long "Message"',
  '>quand l\'utilisateur colle un fichier dans "Message" dans piece :', '>>attendre 50 millisecondes', '>>changer vus par "{vus} {piece.nom}:{piece.mime}:{piece.taille}"',
  '>champ "Autre"',
  '>texte "[{vus}]"', '>si piece n\'est pas rien :', '>>image piece.apercu avec description "La pièce"',
);

describe.skipIf(SANS_NAVIGATEUR).each(['web', 'statique'] as const)('quand l’utilisateur colle un fichier — dans un navigateur, cible %s', (cible) => {
  let site: Site, nav: any;
  beforeAll(async () => {
    site = await servir(cible === 'web' ? await construireWeb('quand-colle', projetWeb(SOURCE)) : ecrireStatique('quand-colle-statique', siteStatique(SOURCE)), { entetes: false });
    nav = await (playwright() as any).chromium.launch();
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); });

  it('l’image arrive dans la variable, le texte se colle comme avant, un autre champ n’écoute pas', async () => {
    const contexte = await nav.newContext();
    await contexte.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(site.url).origin });
    const p = await contexte.newPage();
    const fautes: string[] = [];
    p.on('pageerror', (e: Error) => fautes.push(e.message));
    await p.goto(site.url);
    await p.waitForLoadState('networkidle');
    const vus = async () => /\[(.*)\]/.exec((await p.locator('main').innerText()).replace(/\s+/g, ' '))![1]!.trim();
    // Une vraie image dans le presse-papiers, collée avec le raccourci du clavier.
    const copierImage = () => p.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 4; c.height = 3;
      c.getContext('2d')!.fillRect(0, 0, 4, 3);
      const blob = await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/png'));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    });
    await copierImage();
    await p.getByLabel('Autre').click();
    await p.keyboard.press('ControlOrMeta+V');
    await p.waitForTimeout(200);
    expect(await vus()).toBe('');
    await p.getByLabel('Message').click();
    await p.keyboard.press('ControlOrMeta+V');
    await p.waitForTimeout(400);
    expect(await vus()).toMatch(/^image\.png:image\/png:\d+$/);
    expect(await p.getByRole('img', { name: 'La pièce' }).evaluate((i: any) => i.naturalWidth)).toBe(4);
    // Du texte seul : il s'écrit dans le champ, rien d'autre.
    await p.evaluate(() => navigator.clipboard.writeText('bonjour'));
    await p.getByLabel('Message').click();
    await p.keyboard.press('ControlOrMeta+V');
    expect(await p.getByLabel('Message').inputValue()).toContain('bonjour');
    const avant = await vus();
    // Un tableur copie son texte et une image du tableau : c'est le texte que la personne veut. Deux fichiers : l'un après l'autre.
    const coller = (textes: string[], noms: string[]) => p.getByLabel('Message').evaluate((champ: any, [t, n]: [string[], string[]]) => {
      const d = new DataTransfer();
      for (const x of t) d.setData('text/plain', x);
      for (const x of n) d.items.add(new File(['abc'], x, { type: 'application/pdf' }));
      return champ.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
    }, [textes, noms] as [string[], string[]]);
    expect(await coller(['1\t2'], ['tableau.png'])).toBe(true);
    await p.waitForTimeout(200);
    expect(await vus()).toBe(avant);
    expect(await coller([], ['a.pdf', 'b.pdf'])).toBe(false);
    await p.waitForTimeout(500);
    expect(await vus()).toBe(`${avant} a.pdf:application/pdf:3 b.pdf:application/pdf:3`);
    // Un fichier copié dans le gestionnaire de fichiers porte aussi son nom en texte : c'est le fichier que la personne veut.
    expect(await coller(['c.pdf'], ['c.pdf'])).toBe(false);
    await p.waitForTimeout(300);
    expect(await vus()).toBe(`${avant} a.pdf:application/pdf:3 b.pdf:application/pdf:3 c.pdf:application/pdf:3`);
    expect(fautes).toEqual([]);
  }, 60_000);
});

/** L'événement est dans « sur site : », le champ qu'il écoute est dehors : les applications gardent le champ, jamais l'événement. */
it('« sur site : » retire l’événement des applications, même quand son champ est écrit dehors', () => {
  const source = programme('page "accueil" :', '>titre "A"', '>variable piece = rien', '>champ "M"', '>sur site :', '>>quand l\'utilisateur colle un fichier dans "M" dans piece :', '>>>afficher "oui"', '>sur application :', '>>quand l\'utilisateur ecrit dans "M" :', '>>>afficher "app"');
  const evenements = (cible: string) => pourLaCible(compiler(source).application!, cible).ecrans[0]!.gestionnaires.map((g) => g.declencheur);
  expect(evenements('web')).toEqual(['collage']);
  for (const cible of ['apple', 'android', 'windows']) {
    expect(evenements(cible)).toEqual(['saisie']);
  }
});

/* Vu sur un vrai Windows : un bloc « sur ios » qui remplit le champ le faisait croire retiré, et tous ses événements partaient. */
it('un champ dont une autre plateforme parle garde ses événements', () => {
  const source = programme('page "accueil" :', '>titre "A"', '>variable piece = rien', '>variable frappes = 0', '>champ "M"', '>sur ios :', '>>bouton "Dicter"', '>>quand l\'utilisateur clique sur "Dicter" :', '>>>remplir champ "M" avec "dit"',
    '>quand l\'utilisateur colle un fichier dans "M" dans piece :', '>>afficher "oui"', '>quand l\'utilisateur ecrit dans "M" :', '>>changer frappes par frappes + 1');
  const evenements = (cible: string) => pourLaCible(compiler(source).application!, cible).ecrans[0]!.gestionnaires.map((g) => g.declencheur).sort();
  for (const cible of ['android', 'windows', 'web', 'statique']) expect(evenements(cible), cible).toEqual(['collage', 'saisie']);
  // Le bouton, lui, est bien parti avec son clic.
  expect(evenements('apple')).toContain('collage');
});
