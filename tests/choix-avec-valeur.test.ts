import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { analyser } from '../src/lexer/lexer.js';
import { avertissements, erreurs, programme } from './analyse/aide.js';
import { construireWeb, ecrireStatique, playwright, projetWeb, SANS_NAVIGATEUR, servir, siteStatique, type Site } from './revue-400/aide-z7.js';

/**
 * « liste deroulante "Gravité" parmi ["Haute" en anglais "High" valeur "haute", …] » : ce que la personne lit suit sa langue ;
 * ce que la page compare et envoie est la valeur, la même dans toutes les langues.
 */
const LANGUES = ['langues :', '>francais', '>anglais'];
const page = (...lignes: string[]) => programme(...LANGUES, 'page "a" :', '>titre "A" en anglais "A"', ...lignes);
const GRAVITES = '["Haute" en anglais "High" valeur "haute", "Basse" en anglais "Low" valeur "basse"]';
const liste = (parmi: string) => page(`>liste deroulante "Gravité" en anglais "Severity" parmi ${parmi}`);

describe('un choix qui a sa valeur — la phrase', () => {
  const element = (source: string) => (analyserSyntaxe(analyser(source)).pages[0]!.corps[0] as unknown) as { parmi: { elements: { parties: { valeur: string }[] }[] }; etiquettes?: { elements: { versions?: unknown[] }[] } };

  it('se lit dans une liste et dans un choix, sur une ou plusieurs lignes', () => {
    for (const mot of ['liste deroulante', 'choix']) {
      const lu = element(programme('page "a" :', `>${mot} "G" parmi ${GRAVITES}`));
      expect(lu.parmi.elements.map((e) => e.parties[0]!.valeur)).toEqual(['haute', 'basse']);
      expect(lu.etiquettes!.elements.map((e) => e.versions?.length)).toEqual([1, 1]);
    }
    expect(erreurs(liste('["Haute" en anglais "High" valeur "haute",\n        "Basse" en anglais "Low" valeur "basse"]'))).toEqual([]);
  });

  it('un choix sans valeur, dans la même liste, vaut son texte', () => {
    expect(element(programme('page "a" :', '>choix "T" parmi ["S", "Moyen" valeur "M"]')).parmi.elements.map((e) => e.parties[0]!.valeur)).toEqual(['S', 'M']);
  });

  it('sans aucune valeur, la liste reste celle d’avant ; « valeur » reste un nom de variable', () => {
    expect(element(programme('page "a" :', '>choix "T" parmi ["S", "M"]')).etiquettes).toBeUndefined();
    expect(erreurs(programme('page "a" :', '>variable valeur = "S"', '>titre "A"', '>choix "T" parmi [valeur, "M"]'))).toEqual([]);
  });

  it('sans bloc « langues », la valeur s’écrit aussi', () => {
    expect(erreurs(programme('page "a" :', '>titre "A"', '>choix "T" parmi ["Petit" valeur "S", "Grand" valeur "L"]'))).toEqual([]);
  });

  it('se traduit aussi par le bloc « traductions », sans avertissement', () => {
    const source = programme(...LANGUES, 'traductions anglais :', '>"Haute" : "High"', '>"Basse" : "Low"', 'page "a" :', '>titre "A" en anglais "A"', '>liste deroulante "G" en anglais "G" parmi ["Haute" valeur "haute", "Basse" valeur "basse"]');
    expect([erreurs(source), avertissements(source)]).toEqual([[], []]);
  });
});

describe('un choix qui a sa valeur — les fautes', () => {
  it('une traduction sans valeur : la valeur manque', () => {
    expect(erreurs(liste('["Haute" en anglais "High", "Basse"]')).join('\n')).toMatch(/elle ne se traduit pas\. Donnez-lui une valeur, écrite après la traduction : valeur "haute"/);
    expect(erreurs(liste('["Haute" en anglais "High", "Basse" en anglais "Low" valeur "basse"]')).join('\n')).toMatch(/Donnez-lui une valeur/);
  });

  it('une valeur est un texte simple, jamais vide, jamais écrite deux fois, et vient après la traduction', () => {
    expect(() => analyserSyntaxe(analyser(liste('["Haute" valeur 3, "Basse" valeur "b"]')))).toThrow(/la valeur d'un choix s'écrit entre guillemets/);
    expect(() => analyserSyntaxe(analyser(liste('["Haute" valeur "{x}", "Basse" valeur "b"]')))).toThrow(/la valeur d'un choix s'écrit entre guillemets, sans \{variable\}/);
    expect(() => analyserSyntaxe(analyser(liste('["Haute" valeur "", "Basse" valeur "b"]')))).toThrow(/avec indice "Toutes"/);
    // Sans « valeur », le texte est la valeur : vide, il se confondrait avec « rien choisi ».
    for (const vide of ['""', '"   "']) expect(() => analyserSyntaxe(analyser(liste(`[${vide}, "Haute" valeur "haute"]`)))).toThrow(/avec indice "Toutes"/);
    expect(() => analyserSyntaxe(analyser(liste('["Haute" valeur "h", "Basse" valeur "h"]')))).toThrow(/deux choix ont la valeur « h »/);
    expect(() => analyserSyntaxe(analyser(liste('["Haute" valeur "h" en anglais "High", "Basse" valeur "b"]')))).toThrow(/la traduction s'écrit avant la valeur/);
  });

  it('l’entête et le pied sont vérifiés comme les pages', () => {
    for (const place of ['entete', 'pied']) {
      const source = programme(...LANGUES, `${place} :`, '>liste deroulante "Tri" en anglais "Sort" parmi ["Récent" en anglais "Recent", "Ancien" en anglais "Old"]', 'page "a" :', '>titre "A" en anglais "A"');
      expect(erreurs(source).join('\n'), place).toMatch(/elle ne se traduit pas\. Donnez-lui une valeur/);
    }
  });

  it('un choix montré sans version est signalé comme les autres textes', () => {
    expect(avertissements(liste('["Haute" valeur "haute", "Basse" en anglais "Low" valeur "basse"]')).join('\n')).toMatch(/« Haute » n'a pas de version anglaise/);
  });

  it('une liste sans valeur que le bloc « traductions » traduit : la valeur envoyée change avec la langue, et c’est dit', () => {
    const source = programme(...LANGUES, 'traductions anglais :', '>"Haute" : "High"', 'page "a" :', '>titre "A" en anglais "A"', '>choix "G" en anglais "G" parmi ["Haute", "B2"]');
    expect(avertissements(source).join('\n')).toMatch(/la valeur envoyée change avec la langue.*"Haute" valeur "haute"/);
  });

  it('une valeur qui est aussi un texte traduit : la comparer échouerait dans l’autre langue', () => {
    const source = programme(...LANGUES, 'traductions anglais :', '>"Haute" : "High"', 'page "a" :', '>titre "A" en anglais "A"', '>choix "G" en anglais "G" parmi ["Haute" valeur "Haute", "Basse" en anglais "Low" valeur "basse"]');
    expect(avertissements(source).join('\n')).toMatch(/la valeur « Haute » est aussi un texte traduit/);
  });
});

const SOURCE = programme(
  ...LANGUES, 'traductions anglais :', '>"Tout le monde" : "Everyone"',
  'page "accueil" a l\'adresse "/" :', '>variable n = 2', '>variable envoye = "rien"', '>titre "Alerte" en anglais "Alert"', '>selecteur de langue',
  '>formulaire "alerte" :',
  '>>liste deroulante "Gravité" en anglais "Severity" parmi ["Haute" en anglais "High" valeur "haute", "Basse ({n})" en anglais "Low ({n})" valeur "basse"]',
  '>>choix "Public" en anglais "Audience" parmi ["Tout le monde" valeur "tous", "Moi" en anglais "Me" valeur "moi"] avec valeur "moi"',
  '>>bouton "Envoyer" en anglais "Send"',
  '>quand le formulaire "alerte" est soumis :', '>>changer envoye par "{champ "Gravité"}/{champ "Public"}"',
  '>texte "[{envoye}]" sans traduction',
  '>si champ "Gravité" est "haute" :', '>>texte "Urgent" en anglais "Urgent now"',
);

describe('un choix qui a sa valeur — chaque cible', () => {
  const application = () => { const c = compiler(SOURCE); expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]); return c.application!; };
  const tout = (fichiers: Map<string, unknown>, fin: string) => [...fichiers].filter(([n]) => n.endsWith(fin)).map(([, c]) => String(c)).join('\n');

  it('Apple, Android et Windows reçoivent les valeurs et leurs textes à part', () => {
    const o = { nom: 'Essai', source: 'a.humalis' } as never;
    const swift = tout(genererProjetApple(application(), o).fichiers, '.swift');
    expect(swift).toMatch(/ListeHumalis\(libelle: .*valeurs: \["haute", "basse"\], etiquettes: \[/);
    expect(swift).toMatch(/ChoixHumalis\(libelle: .*valeurs: \["tous", "moi"\], etiquettes: \[/);
    expect(swift).toMatch(/"en": "High"/);
    const kotlin = tout(genererProjetAndroid(application(), o).fichiers, '.kt');
    expect(kotlin).toMatch(/choixAvecEtiquettes\(listOf<Any\?>\("haute", "basse"\), listOf<Any\?>\(/);
    expect(tout(genererProjetWindows(application(), o).fichiers, '.cs')).toMatch(/parmi: \(\) => .*"haute".*etiquettes: \(\) => .*"High"/);
  });
});

describe.skipIf(SANS_NAVIGATEUR).each(['web', 'statique'] as const)('un choix qui a sa valeur — dans un navigateur, cible %s', (cible) => {
  let site: Site, nav: any;
  beforeAll(async () => {
    site = await servir(cible === 'web' ? await construireWeb('choix-valeur', projetWeb(SOURCE)) : ecrireStatique('choix-valeur-statique', siteStatique(SOURCE)), { entetes: false });
    nav = await (playwright() as any).chromium.launch();
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); });

  it('montre le texte de la langue, compare et envoie la valeur, et garde le choix quand la langue change', async () => {
    const p = await (await nav.newContext({ locale: 'fr-FR' })).newPage();
    const fautes: string[] = [];
    p.on('pageerror', (e: Error) => fautes.push(e.message));
    await p.goto(site.url);
    await p.waitForLoadState('networkidle');
    const options = () => p.locator('form select option').allTextContents();
    expect((await options()).slice(1)).toEqual(['Haute', 'Basse (2)']);
    expect(await p.locator('fieldset label').allTextContents()).toEqual(['Tout le monde', 'Moi']);
    expect(await p.getByRole('radio', { name: 'Moi' }).isChecked()).toBe(true);
    await p.locator('form select').selectOption({ label: 'Haute' });
    // Le site statique ne redessine pas la page à chaque frappe : il compare au prochain événement.
    if (cible === 'web') await p.getByText('Urgent').waitFor();
    await p.getByRole('button', { name: 'Envoyer' }).click();
    await p.getByText('[haute/moi]').waitFor();

    // L'envoi a vidé le formulaire.
    await p.locator('form select').selectOption({ label: 'Haute' });
    const langue = p.locator('select').filter({ hasText: 'English' });
    await langue.selectOption({ label: 'English' });
    await p.getByRole('button', { name: 'Send' }).waitFor();
    expect((await options()).slice(1)).toEqual(['High', 'Low (2)']);
    expect(await p.locator('fieldset label').allTextContents()).toEqual(['Everyone', 'Me']);
    if (cible === 'web') expect(await p.locator('form select').inputValue()).toBe('haute');
    await p.locator('form select').selectOption({ label: 'High' });
    if (cible === 'web') await p.getByText('Urgent now').waitFor();
    await p.getByRole('radio', { name: 'Everyone' }).check();
    await p.getByRole('button', { name: 'Send' }).click();
    await p.getByText('[haute/tous]').waitFor();
    expect(fautes).toEqual([]);
  }, 60_000);
});

describe.skipIf(SANS_NAVIGATEUR).each(['web', 'statique'] as const)('l’étiquette d’un choix lit les variables de la page, cible %s', (cible) => {
  it('même quand elles s’appellent « valeur » ou « rang »', async () => {
    const source = programme('page "accueil" :', '>titre "Essai"', '>variable valeur = "Urgent"', '>variable rang = 5',
      '>liste deroulante "Niveau" parmi ["{valeur} {rang}" valeur "haute", "Basse" valeur "basse"]', '>choix "Pour" parmi ["{valeur} {rang}" valeur "moi", "Tous" valeur "tous"]',
      '>bouton "Monter"', '>quand l\'utilisateur clique sur "Monter" :', '>>changer rang par 6');
    const site = await servir(cible === 'web' ? await construireWeb('choix-noms', projetWeb(source)) : ecrireStatique('choix-noms-statique', siteStatique(source)), { entetes: false });
    const nav = await (playwright() as any).chromium.launch();
    try {
      const p = await nav.newPage();
      await p.goto(site.url);
      await p.waitForLoadState('networkidle');
      for (const attendu of ['Urgent 5', 'Urgent 6']) {
        expect((await p.locator('select option').allTextContents()).slice(1)).toEqual([attendu, 'Basse']);
        expect(await p.locator('fieldset label').allTextContents()).toEqual([attendu, 'Tous']);
        await p.getByRole('button', { name: 'Monter' }).click();
        await p.waitForTimeout(150);
      }
    } finally { await nav.close(); await site.fermer(); }
  }, 180_000);
});
