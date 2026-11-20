import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

/**
 * Pages dessinées sur iPhone : les écarts avec le site, relevés en comparant les deux à la même largeur.
 */
const SOURCE = [
  'utiliser style "./site.css"',
  '',
  'page "accueil" dessinee pour 1440 par 900 :',
  '    titre "Accueil"',
  '    ligne avec style "compte" :',
  '        bouton icone "plus" avec nom "Ajouter des fichiers"',
  '        bouton "Voir la fiche" avec style "clair"',
  '        bouton "Souple" avec style "souple"',
  '    section "Reprendre" :',
  '        soustitre "Plus bas"',
  '        texte "Rien"',
  '        texte "Un long résumé" avec style "court"',
  '',
].join('\n');

const CSS = [
  '.clair{height:46px;padding:0 20px}',
  '.souple{display:flex;height:46px}',
  '.humalis-section > h2{font-size:22px}',
  'h1{font-size:40px}',
  '.court{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}',
].join('\n');

const { application, diagnostics } = compiler(SOURCE);
const { fichiers } = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis', fichiersStyle: new Map([['./site.css', CSS]]) });
const page = fichiers.get('Essai/Pages/PageAccueil.swift')!;
const dessin = fichiers.get('Essai/Humalis/Dessin.swift')!;
const table = new Map([...dessin.matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1], JSON.parse(m[2]) as Record<string, unknown>]));
/** Le style (en clair) de l'élément dont l'identifiant suit « .itemHumalis(…) » dans la page iPhone. */
const styleDe = (identifiant: string) => {
  const ios = page.split('#else')[1]!;
  const avant = ios.slice(0, ios.indexOf(`.accessibilityIdentifier("${identifiant}")`));
  const ref = [...avant.matchAll(/\.itemHumalis\((?:varianteHumalis\()?StylesDessines\.(s\d+)/g)].at(-1)![1]!;
  return table.get(ref)!;
};

describe('les pages dessinées suivent le site sur iPhone', () => {
  it('compile', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });

  it('un bouton à icône seule ne montre que son icône ; son nom reste pour VoiceOver', () => {
    // Aucune ligne de texte visible avec ce nom (il ne reste que dans accessibilityLabel).
    expect(page).not.toMatch(/^\s*Text\(verbatim: "Ajouter des fichiers"\)\s*$/m);
    expect(page).toContain('.accessibilityLabel(Text(verbatim: "Ajouter des fichiers"))');
  });

  it('après le titre de la page, le titre d’une section est un h2, comme sur le site', () => {
    expect(styleDe('titre_accueil').t).toBe(40);
    expect(styleDe('titre_reprendre').t).toBe(22);
  });

  it('un soustitre sans niveau reste un h2', () => {
    expect(styleDe('soustitre_plus_bas').t).toBe(22);
  });

  it('le contenu d’un bouton est centré en hauteur, sauf en flex ou en grille', () => {
    expect(styleDe('bouton_voir_la_fiche').cv).toBe(true);
    expect(styleDe('bouton_souple').cv).toBeUndefined();
    expect(dessin).toMatch(/s\.cv == true/);
  });

  it('un interligne plus serré que la police tient sur plusieurs lignes (iOS 26, macOS 26)', () => {
    expect(dessin).toContain('.lineHeight(.exact(points:');
    expect(dessin).toMatch(/#available\(iOS 26(\.0)?, macOS 26(\.0)?/);
  });

  it('« -webkit-line-clamp » coupe le texte au nombre de lignes, comme sur le site', () => {
    expect(styleDe('texte_un_long_resume').lc).toBe(3);
    expect(dessin).toContain('s.lc');
  });
});
