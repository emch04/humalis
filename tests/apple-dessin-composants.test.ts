import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

/**
 * Pages dessinées : un composant écrit en Humalis est dessiné à sa place, avec le CSS de la page
 * (comme sur le site, où son contenu est écrit à l'endroit de l'appel) ; « object-fit » choisit
 * l'ajustement d'une image.
 */
const SOURCE = [
  'utiliser style "./site.css"',
  '',
  'composant "Legende" :',
  '    parametre nom',
  '    parametre etat',
  '    lien nom vers "fiche" avec style "tuile-nom"',
  '    texte etat avec style "discret"',
  '',
  'page "accueil" dessinee pour 1440 par 900 :',
  '    variable series = ["Frieren", "Dandadan"]',
  '    pour chaque s dans series :',
  '        colonne avec style "tuile" :',
  '            bloc avec style "couverture" :',
  '                image "images/a.png" avec description "Affiche"',
  '            Legende avec nom s et etat "Tome 1"',
  '',
  'page "fiche" :',
  '    titre "Fiche"',
  '    Legende avec nom "Seul" et etat "Tome 2"',
  '',
].join('\n');

const CSS = 'a{color:#0000ff}.tuile{color:#445566}a.tuile-nom{color:inherit}.legende-vide{color:#112233}.couverture img{width:100%;height:100%;object-fit:cover}';

const { application, diagnostics } = compiler(SOURCE);
const { fichiers } = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis', fichiersStyle: new Map([['./site.css', CSS]]) });
const page = fichiers.get('Essai/Pages/PageAccueil.swift')!;
const ios = page.split('#else')[1] ?? '';
const dessin = fichiers.get('Essai/Humalis/Dessin.swift')!;
const table = new Map([...dessin.matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1], JSON.parse(m[2]) as Record<string, unknown>]));

describe('pages dessinées : composants et images', () => {
  it('compile', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });

  it('le composant est écrit à sa place, ses paramètres en constantes', () => {
    expect(ios).not.toMatch(/\bLegende\(/);
    expect(ios).toMatch(/let nom(: String)? = s\b/);
  });

  it('son lien suit le CSS de la page (sélecteur composé)', () => {
    const avant = ios.slice(0, ios.indexOf('.accessibilityIdentifier("lien_ligne_6")'));
    expect(avant.length).toBeGreaterThan(0);
    const ref = [...avant.matchAll(/\.itemHumalis\((?:varianteHumalis\()?StylesDessines\.(s\d+)/g)].at(-1)![1]!;
    // « a.tuile-nom { color: inherit } » passe après « a { color: blue } » : la couleur du parent.
    expect(table.get(ref)!.c).toEqual([0.267, 0.333, 0.4, 1]);
  });

  it('« object-fit: cover » remplit la place de l’image', () => {
    expect(ios).toContain('ajustement: .remplir');
  });

  it('hors page dessinée, le composant reste une vue à part', () => {
    expect([...fichiers.keys()].some((k) => k.startsWith('Essai/Composants/') && k.includes('Legende'))).toBe(true);
  });
});
