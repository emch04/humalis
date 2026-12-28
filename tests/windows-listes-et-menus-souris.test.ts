/**
 * Page dessinée, Windows : une liste déroulante et un menu s'ouvrent à la souris. Le thème de Windows réduisait à rien le bouton invisible de
 * la liste, et un bouton sans action déclarait le clic traité avant que son menu ne le voie. Vérifié sur un vrai Windows ; ici, ce qui
 * les en empêchait ne revient pas dans le code produit.
 */
import { describe, expect, it } from 'vitest';
import { DESSIN_CS } from '../src/cibles/windows/bibliotheque/dessin.js';

const methode = (debut: string) => { const i = DESSIN_CS.indexOf(debut); expect(i, debut).toBeGreaterThan(0); return DESSIN_CS.slice(i, DESSIN_CS.indexOf('\n    }\n', i)); };

describe('listes et menus dessinés, sur Windows', () => {
  it('le bouton qui ouvre la liste couvre toute la liste, quel que soit le thème', () => {
    const bouton = /<ToggleButton [^>]*IsDropDownOpen[^>]*>/.exec(methode('public static FrameworkElement Liste('))?.[0] ?? '';
    for (const attribut of ['HorizontalAlignment', 'VerticalAlignment']) expect(bouton).toMatch(new RegExp(`${attribut}=\\\\?"Stretch`));
  });
  it('un clic dans la boîte, à côté du texte, ouvre aussi la liste', () => {
    const liste = methode('public static FrameworkElement Liste(');
    expect(liste).toContain('boite.Touchable = true;');
    expect(liste).toMatch(/MouseLeftButtonDown \+= [^\n]*IsDropDownOpen = true/);
  });
  it('un bouton sans action laisse passer le clic : le menu posé dessus s’ouvre', () => {
    expect(methode('public static BoutonDessine Bouton(')).toMatch(/if \(clic is not null\) b\.Click \+= /);
  });
});
