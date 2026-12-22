import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { styles } from '../src/cibles/web/projet.js';
import type { NoeudVue } from '../src/ri/types.js';

const css = (source: string): string => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.severite === 'erreur')).toEqual([]);
  return genererProjetMoteur(application!, { nom: 'a' }).get('src/humalis/styles.css')!;
};
const PAGE = 'page "accueil" :\n    titre "Accueil"\n    lien "Suite" vers "accueil"\n';
const bloc = (regle: string, css: string) => new RegExp(`(^|\\n)${regle.replace(/[.]/g, '\\.')} \\{([^}]*)\\}`).exec(css)?.[2] ?? '';

describe('la largeur de la page', () => {
  it('sans « largeur » dans le thème, la page n’a aucune limite', () => {
    expect(bloc('.humalis-page', css(PAGE))).not.toContain('max-width');
    expect(css(PAGE)).not.toContain('48rem');
  });

  it('« largeur pleine » est acceptée et donne max-width: none', () => {
    expect(css('theme :\n    largeur pleine\n\n' + PAGE)).toContain('.humalis-page { max-width: none; }');
  });

  it('« largeur etroite » et « largeur large » restent des limites', () => {
    expect(css('theme :\n    largeur etroite\n\n' + PAGE)).toContain('.humalis-page { max-width: 36rem; }');
    expect(css('theme :\n    largeur large\n\n' + PAGE)).toContain('.humalis-page { max-width: 72rem; }');
  });

  it('la page ne se réduit pas à son contenu dans une racine flex (en-tête fixe) : elle prend toute la largeur', () => {
    // Sans max-width, « margin: 0 auto » ne change rien à la largeur d'un enfant de colonne flex : il s'étire.
    const page = bloc('.humalis-page', css(PAGE));
    expect(page).toContain('width: 100%');
    expect(page).toContain('box-sizing: border-box');
    expect(page).not.toContain('max-width');
  });
});

describe('la règle des liens', () => {
  it('ne vise que les liens produits par Humalis (data-humalis), pas ceux d’un module JavaScript', () => {
    const feuille = css(PAGE);
    expect(feuille).toContain(':where(.humalis-page) a:where([data-humalis]) { display: table;');
    expect(feuille).not.toContain(':where(.humalis-page) a { display: table');
  });

  it('la page dessinée sur Apple reprend toujours le lien de base', () => {
    const lien = { type: 'element', genre: 'lien', options: [], classes: [], texte: 'Réglages', ligne: 1 } as unknown as NoeudVue;
    const exact = new CssExact([{ css: '' }], new Set(), styles(false, false));
    const code = exact.resoudre([lien], { largeur: 402, hauteur: 874 }, 'page', 'ios').de(lien)!.code;
    const table = new Map([...exact.swift().matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1], JSON.parse(m[2])]));
    expect(table.get(/StylesDessines\.(s\d+)/.exec(code)![1]).d).toBe('block');
  });
});
