import { expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

// Vu sur un vrai Windows : « Aucune donnée à afficher. » était collé au coin de la carte, sans le cadre ni la marge du site.
it('le message d’un graphique vide prend son propre style, avec ce que le CSS en change', () => {
  const { application, diagnostics } = compiler('utiliser style "./e.css"\n\npage "accueil" dessinee pour 390 par 800 :\n    variable v = [0, 0]\n    graphique en courbe v avec etiquettes ["a", "b"] et description "D"\n');
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const produire = (css: string) => genererProjetWindows(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', css]]) } as never).fichiers as Map<string, unknown>;
  const page = String(produire('p{margin:0}').get('Pages/PageAccueil.cs'));
  expect(page).toMatch(/"vide"/);
  expect(String(produire('p{margin:0}').get('Humalis/GraphiqueDessine.cs'))).toContain('if (g.Vide) return new object?[] { Dessin.Boite(() => S("vide"), Dessin.Texte(() => S("vide"), () => mots().Aucune)) };');
  const styles = (css: string) => String(produire(css).get('Humalis/StylesDessines.cs'));
  expect(styles('.humalis-page .humalis-graphique-vide{padding:0 21px 17px}')).toMatch(/\\"pa\\":\[0,21,17,21\]/);
});

it('une page se mesure de nouveau en paraissant : sa hauteur visible a pu changer avant que quelqu’un écoute', () => {
  const { application } = compiler('page "accueil" :\n    titre "A"\n');
  const interface_ = String((genererProjetWindows(application!, { nom: 'Essai', source: 'a.humalis' } as never).fichiers as Map<string, unknown>).get('Humalis/Interface.cs'));
  const suivre = /public static void SuivreLaHauteur[\s\S]*?e\.Unloaded/.exec(interface_)?.[0] ?? '';
  expect(suivre).toMatch(/e\.Loaded \+=[\s\S]*suivie\.ScrollChanged \+= Changee;[\s\S]*e\.InvalidateMeasure\(\); \};/);
});
