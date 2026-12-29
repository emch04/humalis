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

/* Vu sur un vrai Windows : dans une zone qui défile de côté, le fond d'une ligne s'arrêtait à la fin de son texte. En CSS, le contenu
   d'une telle zone est au moins aussi large qu'elle. */
describe('une zone qui défile de côté, sur Windows', () => {
  it('son contenu, plus étroit qu’elle, prend toute sa largeur ; plus large, il garde la sienne', () => {
    expect(methode('    private PlacesDessin Calculer(')).toMatch(/if \(style\.DefileCote\) deroule\.AuMoins\(w!\.Value\);/);
    expect(methode('    protected override Size MeasureOverride(Size dispo)')).toMatch(/if \(l is null && places\.Taille\.L < auMoins\) places = Calculer\(auMoins, h, libre\);/);
  });
});

/* Vu sur un vrai Windows : une fenêtre de recherche s'ouvrait avec le clavier sur le premier résultat, pas dans son champ (posé
   devant la liste par « z-index »). WPF suit l'ordre de peinture ; un navigateur suit l'ordre de la page. */
describe('l’ordre du clavier, sur Windows', () => {
  it('suit la page, même quand « z-index » ou une place absolue changent ce qui se peint devant', () => {
    const ordre = methode('    internal void Ordonner()');
    expect(ordre).toMatch(/Panel\.GetZIndex\(e\) != 0/);
    expect(ordre).toMatch(/KeyboardNavigation\.SetTabIndex\(Children\[i\], i\)/);
    expect(ordre).toMatch(/GetTabNavigation\(d\) == KeyboardNavigationMode\.Continue\) KeyboardNavigation\.SetTabNavigation\(d, KeyboardNavigationMode\.Local\)/);
    expect(methode('    internal void Composer()')).toMatch(/Ordonner\(\);\s+Changer\(this\);/);
    expect(methode('    public static T Poser<T>(')).toMatch(/Panel\.SetZIndex\(element, plan\);\s+\(element\.GetValue\(HoteProperty\) as BoiteDessinee\)\?\.Ordonner\(\);/);
  });
});

/* Vu sur un vrai Windows : un menu replié (« scrollbar-width: none ») gardait la barre du menu ouvert. */
it('une zone qui défile montre ou cache sa barre quand son style change, sur Windows', () => {
  expect(methode('    public BoiteDessinee(Func<StyleDessine> style, object?[] contenu')).toMatch(/else if \(deroule is not null\) \{ deroule\.style = Deroule\(s\); MontrerBarre\(\); \}/);
  expect(methode('    private void MontrerBarre()')).toMatch(/if \(zone is not null && !style\.DefileCote\) zone\.VerticalScrollBarVisibility = style\.SansBarre \? ScrollBarVisibility\.Hidden : ScrollBarVisibility\.Auto;/);
});

/* Vu sur un vrai Windows : le menu d'une liste s'ouvrait plus étroit que son champ et décalé, et le cadre du clavier entourait le
   texte au lieu du champ. */
it('le menu d’une liste et le cadre du clavier suivent le champ entier, sur Windows', () => {
  const liste = methode('public static FrameworkElement Liste(');
  expect(liste).toMatch(/champ\.DropDownOpened \+= [\s\S]*PlacementTarget = boite;[\s\S]*MinWidth = boite\.ActualWidth;/);
  expect(liste).toMatch(/boite\.SizeChanged \+= [\s\S]*champ\.FocusVisualStyle = CadreDuClavier\(/);
});
