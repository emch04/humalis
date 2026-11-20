import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { DESSIN_SWIFT } from '../src/cibles/apple/dessin.js';

/**
 * Pages dessinées : le contenu d'un onglet est dans « .humalis-onglets-panneau », comme sur le site
 * (seul le bouton porte « .humalis-onglet ») ; les marges d'éléments posés sur une même ligne comptent.
 */
const SOURCE = ['page "accueil" dessinee pour 1440 par 900 :', '    onglets :', '        onglet "Manga" :', '            texte "Un texte qui passe à la ligne"', ''].join('\n');
const { application, diagnostics } = compiler(SOURCE);
const { fichiers } = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis' });
const page = fichiers.get('Essai/Pages/PageAccueil.swift')!;
const ios = page.split('#else')[1] ?? page;
const dessin = fichiers.get('Essai/Humalis/Dessin.swift')!;
const table = new Map([...dessin.matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1], JSON.parse(m[2]) as { nw?: boolean }]));

describe('onglets et lignes dans une page dessinée', () => {
  it('compile', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
  it('le texte d’un onglet passe à la ligne (il n’hérite pas du « nowrap » du bouton d’onglet)', () => {
    const avant = ios.slice(0, ios.indexOf('.accessibilityIdentifier("texte_un_texte_qui_passe_a_la_ligne")'));
    const ref = [...avant.matchAll(/\.itemHumalis\((?:varianteHumalis\()?StylesDessines\.(s\d+)/g)].at(-1)![1]!;
    expect(table.get(ref)!.nw).toBeUndefined();
  });
  it('les marges d’un élément en ligne comptent', () => {
    expect(DESSIN_SWIFT).toContain('margeG');
  });
});
