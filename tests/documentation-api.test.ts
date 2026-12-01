/**
 * La documentation de l'API (groupe B, B4) : `openapi.json` toujours écrit à côté du serveur, servi seulement avec
 * « documentation de l'api » (et « pour admin »), avec la page /documentation ; les commentaires au-dessus d'une
 * route, d'une donnée ou d'une action deviennent leur description.
 */
import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { commentaireAuDessus } from '../src/cibles/serveur/openapi.js';
import { documenter, enMarkdown } from '../src/outils/documenter.js';

const SOURCE = [
  'serveur "boutique" :',
  '    # Un article du catalogue.',
  '    donnee article :',
  '        nom : texte',
  '        prix : nombre entre 0 et 1000',
  '        stock : nombre',
  '    # Le catalogue : tout le monde le lit,',
  '    # seul un admin le change.',
  '    route "articles" :',
  '        tout le monde peut lire article',
  '        seul admin peut modifier article',
  '        # Remet le stock à zéro.',
  '        seul admin peut faire "solder" sur article :',
  '            changer article.stock par 0',
  '',
  'page "a" :',
  '    titre "A"',
].join('\n');

const generer = (source: string, texte = true) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return genererProjetServeur(r.application!.serveurs[0]!, { nom: 'boutique', source: 'boutique.humalis', ...(texte ? { texteSource: source } : {}) });
};

describe('openapi.json', () => {
  it('est toujours écrit, en OpenAPI 3.1, avec chaque opération permise', () => {
    const doc = JSON.parse(generer(SOURCE).get('openapi.json')!);
    expect(doc.openapi).toBe('3.1.0');
    expect(Object.keys(doc.paths['/api/articles'])).toEqual(['get', 'post']);
    expect(Object.keys(doc.paths['/api/articles/{id}'])).toEqual(['get', 'patch', 'delete']);
    expect(doc.paths['/api/articles/faire/solder/{id}'].patch.operationId).toBe('solder_articles');
    expect(doc.paths['/sante'].get.security).toEqual([]);
  });

  it('dit qui peut appeler chaque opération, d’après les règles', () => {
    const doc = JSON.parse(generer(SOURCE).get('openapi.json')!);
    expect(doc.paths['/api/articles'].get.security).toEqual([]);
    expect(doc.paths['/api/articles'].get.description).toContain('Qui peut : Tout le monde.');
    expect(doc.paths['/api/articles/{id}'].patch.description).toContain('Un admin seulement.');
    expect(doc.paths['/api/articles/{id}'].patch.security).toEqual([{ jeton: [] }, { session: [] }]);
  });

  it('décrit les données : types, bornes, identifiant décidé par le serveur', () => {
    const doc = JSON.parse(generer(SOURCE).get('openapi.json')!);
    const article = doc.components.schemas.Article;
    expect(article.properties.id).toEqual({ type: 'string', readOnly: true });
    expect(article.properties.prix).toMatchObject({ type: 'number', minimum: 0, maximum: 1000 });
    expect(article.required).toEqual(['id', 'nom', 'prix', 'stock']);
  });

  it('prend les commentaires au-dessus d’une route, d’une donnée et d’une action', () => {
    const doc = JSON.parse(generer(SOURCE).get('openapi.json')!);
    expect(doc.components.schemas.Article.description).toBe('Un article du catalogue.');
    expect(doc.paths['/api/articles'].get.description).toContain('Le catalogue : tout le monde le lit,\nseul un admin le change.');
    expect(doc.paths['/api/articles/faire/solder/{id}'].patch.description).toContain('Remet le stock à zéro.');
  });

  it('sans le texte du fichier : pas de description inventée', () => {
    const doc = JSON.parse(generer(SOURCE, false).get('openapi.json')!);
    expect(doc.components.schemas.Article.description).toBeUndefined();
  });

  it('commentaireAuDessus ne prend que les lignes collées', () => {
    expect(commentaireAuDessus('# a\n\n# b\n# c\nroute', 5)).toBe('b\nc');
    expect(commentaireAuDessus('x\nroute', 2)).toBeUndefined();
  });
});

describe('« documentation de l’api »', () => {
  it('sans la phrase : rien n’est servi', () => {
    const serveur = generer(SOURCE).get('src/serveur.ts')!;
    expect(serveur).not.toContain("'/openapi.json'");
    expect(serveur).not.toContain("'/documentation'");
  });

  it('avec la phrase : GET /openapi.json et la page /documentation, pour tout le monde', () => {
    const fichiers = generer(SOURCE.replace('serveur "boutique" :\n', 'serveur "boutique" :\n    documentation de l\'api\n'));
    const serveur = fichiers.get('src/serveur.ts')!;
    expect(serveur).toContain("routeDocumentation.get('/openapi.json', ...acces.toutLeMonde,");
    expect(serveur).toContain("routeDocumentation.get('/documentation', ...acces.toutLeMonde,");
    const page = fichiers.get('src/humalis/documentation.ts')!;
    expect(page).toContain('<span class=\\"verbe patch\\">PATCH</span>');
    expect(page).not.toMatch(/<script/i);
  });

  it('« pour admin » : réservée aux admins', () => {
    const serveur = generer(SOURCE.replace('serveur "boutique" :\n', 'serveur "boutique" :\n    documentation de l\'api pour admin\n')).get('src/serveur.ts')!;
    expect(serveur).toContain("routeDocumentation.get('/openapi.json', ...acces.seulAdmin,");
    expect(serveur).toContain("routeDocumentation.get('/documentation', ...acces.seulAdmin,");
  });

  it('refuse un autre public que admin', () => {
    const r = compiler(SOURCE.replace('serveur "boutique" :\n', 'serveur "boutique" :\n    documentation de l\'api pour client\n'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message).join('\n')).toContain('« documentation de l\'api pour admin »');
  });
});

describe('humalis documenter', () => {
  const PAQUET = [
    'paquet "mesures" version "1.2.0"',
    '',
    '# Une distance parcourue.',
    'type trajet :',
    '    depart : texte',
    '    kilometres : nombre',
    '',
    '# Double un nombre.',
    '# Utile pour les essais.',
    'fonction double avec n (nombre) rend nombre :',
    '    rendre n * 2',
    '',
    'fonction pourcentage avec part (nombre entre 0 et 100) et total (nombre) rend nombre :',
    '    exige que total est plus grand que 0',
    '    rendre part / total',
    '',
    'interne fonction cachee rend nombre :',
    '    rendre 1',
    '',
    'test "double" :',
    '    verifier que double(2) vaut 4',
  ].join('\n');

  it('rend les fonctions et les types, sans ce qui est interne', () => {
    const doc = documenter(PAQUET, 'paquet.humalis');
    expect(doc.titre).toBe('mesures');
    expect(doc.version).toBe('1.2.0');
    expect(doc.fonctions.map((f) => f.nom)).toEqual(['double', 'pourcentage']);
    expect(doc.types[0]).toMatchObject({ nom: 'trajet', description: 'Une distance parcourue.', champs: [{ nom: 'depart', type: 'texte' }, { nom: 'kilometres', type: 'nombre' }] });
  });

  it('dit les types, les contrats, les commentaires et les essais qui servent d’exemples', () => {
    const doc = documenter(PAQUET, 'paquet.humalis');
    const [double, pourcentage] = doc.fonctions;
    expect(double).toMatchObject({ parametres: [{ nom: 'n', type: 'nombre' }], retour: 'nombre', description: 'Double un nombre.\nUtile pour les essais.' });
    expect(double!.exemples).toEqual(['test "double" :\n    verifier que double(2) vaut 4']);
    expect(pourcentage!.parametres[0]).toEqual({ nom: 'part', type: 'nombre entre 0 et 100' });
    expect(pourcentage!.contrats).toEqual(['exige que total est plus grand que 0']);
  });

  it('en Markdown : un titre, la signature écrite comme dans le langage', () => {
    const md = enMarkdown(documenter(PAQUET, 'paquet.humalis'));
    expect(md).toMatch(/^# mesures 1\.2\.0\n/);
    expect(md).toContain('```humalis\nfonction pourcentage avec part (nombre entre 0 et 100) et total (nombre) rend nombre\n```');
    expect(md).toContain('- exige que total est plus grand que 0');
    expect(md).toContain('| `kilometres` | nombre |');
    expect(md).not.toContain('cachee');
  });
});
