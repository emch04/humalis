import { stripTypeScriptTypes } from 'node:module';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { appliquerGeneraliste, generalisteTs } from '../src/cibles/web/generaliste.js';

type Outils = { [nom: string]: (...arguments_: any[]) => any };
const noms = [
  'lireXml', 'creerXml', 'nomXml', 'enfantsXml', 'enfantsXmlNom', 'premierEnfantXml',
  'attributXml', 'aAttributXml', 'texteXml', 'ajouterXml', 'enXml',
] as const;

describe.each(['JavaScript', 'TypeScript'])('Le moteur XML en %s', (langage) => {
  function outils(): Outils {
    if (langage === 'JavaScript') {
      return Object.fromEntries(noms.map((nom) => [nom, (...arguments_: unknown[]) => appliquerGeneraliste(nom, arguments_)]));
    }
    const source = generalisteTs().replace(/^export /gm, '');
    const retour = noms.map((nom) => `${nom}: ${nom}Humalis`).join(', ');
    return new Function(`${stripTypeScriptTypes(source)}\nreturn { ${retour} };`)() as Outils;
  }

  it('lit le texte mêlé et les noms préfixés dans l’ordre du flux', () => {
    const { lireXml, nomXml, enfantsXml, enfantsXmlNom, premierEnfantXml, attributXml, aAttributXml, texteXml } = outils();
    const document = lireXml(
      `\uFEFF<?xml version="1.0" encoding="UTF-8"?>\r\n<!-- avant --><?flux prêt?><rss xmlns:atom="urn:flux" titre="">
        <atom:link href='https://exemple.fr/flux?a=1&amp;b=2'/>
        <item>Avant <b>fort</b> après<![CDATA[ <brut> &suite; ]]>&#x1F680;&#33;</item>
        <item>Second</item></rss><!-- après -->`, 8,
    );
    expect(nomXml(document, 9)).toBe('rss');
    expect(enfantsXml(document, 10).map((e: unknown) => nomXml(e, 10))).toEqual(['atom:link', 'item', 'item']);
    expect(enfantsXmlNom('item', document, 11).map((e: unknown) => texteXml(e, 11))).toEqual(['Avant fort après <brut> &suite; 🚀!', 'Second']);
    expect(enfantsXmlNom('link', document, 12)).toEqual([]);
    const lien = premierEnfantXml('atom:link', document, 13);
    expect(attributXml('href', lien, 14)).toBe('https://exemple.fr/flux?a=1&b=2');
    expect(attributXml('xmlns:atom', document, 15)).toBe('urn:flux');
    expect(attributXml('titre', document, 16)).toBe('');
    expect(aAttributXml(document, 'titre', 17)).toBe(true);
    expect(aAttributXml(document, 'absent', 18)).toBe(false);
    expect(attributXml('absent', document, 19)).toBeUndefined();
    expect(premierEnfantXml('absent', document, 20)).toBeUndefined();
  });

  it('construit puis relit du XML échappé sans perdre les caractères d’attribut', () => {
    const { creerXml, ajouterXml, enXml, lireXml, attributXml, texteXml } = outils();
    const commande = creerXml('rés:commande', 'A & B < C > D\r', [['id', '42'], ['étiquette', 'A\tB\nC\rD "<&>\'']], 31);
    const ligne = creerXml('ligne', 'Crayon', [], 32);
    ajouterXml(ligne, commande, 33);
    const xml = enXml(commande, 34);
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('id="42" étiquette="A&#9;B&#10;C&#13;D &quot;&lt;&amp;&gt;&apos;"');
    expect(xml).toContain('A &amp; B &lt; C &gt; D&#13;<ligne>Crayon</ligne>');
    const relu = lireXml(xml, 35);
    expect(attributXml('étiquette', relu, 36)).toBe('A\tB\nC\rD "<&>\'');
    expect(texteXml(relu, 37)).toBe('A & B < C > D\rCrayon');
  });

  it('normalise les retours à la ligne du document et les blancs des attributs XML', () => {
    const { lireXml, attributXml, texteXml } = outils();
    const document = lireXml('<élément a="A\r\nB\tC\rD&#13;">a\r\nb\rc</élément>', 45);
    expect(attributXml('a', document, 46)).toBe('A B C D\r');
    expect(texteXml(document, 47)).toBe('a\nb\nc');
  });

  it('refuse toute DTD et garde sa mention dans un commentaire ou une section CDATA', () => {
    const { lireXml, texteXml } = outils();
    expect(() => lireXml('<!DOCTYPE flux><flux/>', 51)).toThrow(/ligne 51.*DOCTYPE/i);
    const document = lireXml('<!-- <!DOCTYPE flux> --><flux><![CDATA[<!DOCTYPE flux>]]></flux>', 52);
    expect(texteXml(document, 53)).toBe('<!DOCTYPE flux>');
  });

  it('accepte 256 éléments imbriqués puis refuse le suivant à la ligne Humalis', () => {
    const { lireXml, enXml, ajouterXml, creerXml } = outils();
    const imbrique = (profondeur: number) => '<n>'.repeat(profondeur - 1) + '<n/>' + '</n>'.repeat(profondeur - 1);
    const document = lireXml(imbrique(256), 61);
    expect(enXml(document, 62)).toContain(imbrique(256));
    expect(() => lireXml(imbrique(257), 63)).toThrow(/ligne 63.*256/i);
    const parent = creerXml('racine', null, [], 64);
    expect(() => ajouterXml(document, parent, 65)).toThrow(/ligne 65.*256/i);
    expect(enXml(parent, 66)).toContain('<racine/>');
  });

  it('conserve la profondeur si un descendant reçoit une nouvelle référence d’état', () => {
    const { lireXml, premierEnfantXml, ajouterXml } = outils();
    const document = lireXml('<n>'.repeat(255) + '<feuille/>' + '</n>'.repeat(255), 67);
    let descendant = document;
    for (let niveau = 1; niveau < 255; niveau++) descendant = premierEnfantXml('n', descendant, 68);
    const referenceEtat = { ...premierEnfantXml('feuille', descendant, 68) };
    expect(() => ajouterXml(lireXml('<enfant/>', 69), referenceEtat, 69)).toThrow(/ligne 69.*256/i);
  });

  it('ajoute une copie de l’enfant, même si les deux éléments sont le même objet', () => {
    const { lireXml, ajouterXml, texteXml } = outils();
    const enfant = lireXml('<feuille>debut</feuille>', 71);
    const parent = lireXml('<racine/>', 72);
    ajouterXml(enfant, parent, 73);
    ajouterXml(enfant, enfant, 74);
    expect(texteXml(parent, 75)).toBe('debut');
    expect(texteXml(enfant, 76)).toBe('debutdebut');
  });

  it.each([
    ['deux racines', '<a/><b/>'],
    ['une balise finale incorrecte', '<a><b></a></b>'],
    ['un attribut répété', '<a x="1" x="2"/>'],
    ['un attribut sans guillemets', '<a x=1/>'],
    ['un espace absent entre attributs', '<a x="1"y="2"/>'],
    ['une entité inconnue', '<a>&inconnue;</a>'],
    ['une entité incomplète', '<a>&amp</a>'],
    ['un caractère interdit', '<a>&#0;</a>'],
    ['un caractère Unicode hors limites', '<a>&#x110000;</a>'],
    ['un caractère nul dans le texte', '<a>\0</a>'],
    ['un commentaire incomplet', '<a><!-- suite</a>'],
    ['un commentaire contenant un double tiret', '<a><!-- a--b --></a>'],
    ['une section CDATA incomplète', '<a><![CDATA[suite</a>'],
    ['une fin CDATA dans le texte ordinaire', '<a>abc]]></a>'],
    ['un caractère de balise dans un attribut', '<a x="<"/>'],
    ['un texte après la racine', '<a/> fin'],
    ['un nom XML invalide', '<1a/>'],
    ['une déclaration XML mal placée', '<a><?xml version="1.0"?></a>'],
  ])('refuse %s à la ligne Humalis', (_, document) => {
    expect(() => outils().lireXml(document, 81)).toThrow(/ligne 81.*XML/i);
  });

  it('refuse les noms, attributs et caractères invalides à la construction', () => {
    const { creerXml } = outils();
    expect(() => creerXml('<nom>', null, [], 91)).toThrow(/ligne 91.*nom/i);
    expect(() => creerXml('nom', null, [['a', '1'], ['a', '2']], 92)).toThrow(/ligne 92.*attribut/i);
    expect(() => creerXml('nom', 'texte\uD800', [], 93)).toThrow(/ligne 93.*caractère/i);
  });
});

const pageXml = `fonction assembler rend texte :
    variable flux = xml "flux"
    ajouter xml "article" avec texte "Première feuille" a flux
    rendre texte de flux

page "Catalogue" :
    variable racine = lire xml "<catalogue>Départ</catalogue>"
    calcul resume = assembler()
    titre "Catalogue"
    texte "{resume}"
    texte "{texte de racine}"
    bouton "Ajouter"
    quand l'utilisateur clique sur "Ajouter" :
        ajouter xml "article" avec texte "Deuxième feuille" a racine
        ajouter xml "article" avec texte "Troisième feuille" a racine
`;

describe('L’assemblage du XML dans une page', () => {
  function application() {
    const resultat = compiler(pageXml);
    expect(resultat.diagnostics.filter(d => d.gravite === 'erreur')).toEqual([]);
    return resultat.application!;
  }
  const options = { nom: 'catalogue', source: 'catalogue.humalis' };

  it('évalue les ajouts faits dans une fonction pour le HTML de départ statique', () => {
    const fichiers = genererProjetStatique(application(), options);
    const html = [...fichiers].filter(([nom]) => nom.endsWith('.html')).map(([, contenu]) => contenu).join('\n');
    expect(html).toContain('Première feuille');
    expect(html).toContain('Départ');
    expect(() => new Function(fichiers.get('humalis/humalis.js')!)).not.toThrow();
  });

  it('produit deux mises à jour successives de l’état React', () => {
    const fichiers = genererProjetWeb(application(), options);
    const page = [...fichiers].filter(([nom]) => nom.endsWith('.tsx') && nom.includes('Catalogue')).map(([, contenu]) => contenu).join('\n');
    expect(page).toMatch(/racineMaj = \{ \.\.\.ajouterXmlHumalis\(creerXmlHumalis\('article', 'Deuxième feuille'.*racineMaj, 14\) \}/);
    expect(page).toMatch(/racineMaj = \{ \.\.\.ajouterXmlHumalis\(creerXmlHumalis\('article', 'Troisième feuille'.*racineMaj, 15\) \}/);
    expect(page.match(/setRacine\(racineMaj\)/g)).toHaveLength(2);
  });

  it('réécrit le signal pour que le moteur actualise le document visible', () => {
    const fichiers = genererProjetMoteur(application(), options);
    const page = [...fichiers].filter(([nom]) => nom.endsWith('.js') && nom.includes('catalogue')).map(([, contenu]) => contenu).join('\n');
    expect(page).toMatch(/racine\.v = \{ \.\.\.ajouterXmlHumalis\(creerXmlHumalis\('article', 'Deuxième feuille'.*racine\.v, 14\) \}/);
    expect(page).toMatch(/racine\.v = \{ \.\.\.ajouterXmlHumalis\(creerXmlHumalis\('article', 'Troisième feuille'.*racine\.v, 15\) \}/);
  });
});
