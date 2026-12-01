import { describe, it, expect } from 'vitest';
import { programme, lancer } from './methodes-roles/aide.js';

// Défaut trouvé le 1er décembre : une valeur d'un type déclaré écrite dans les accolades d'un texte
// (« {abscisse(point avec x 3)} ») n'était pas comprise : les accolades se lisaient sans les types du fichier.

describe('un type déclaré dans les accolades d’un texte', () => {
  it('une fiche d’un type, et une forme, s’écrivent dans un texte', () => {
    const source = programme(
      'type point :',
      '>x : nombre',
      '',
      'type figure :',
      '>cercle avec rayon : nombre',
      '>vide',
      '',
      'fonction abscisse avec p (point) rend nombre :',
      '>rendre p.x',
      '',
      'fonction taille avec f (figure) rend nombre :',
      '>selon f :',
      '>>cas cercle :',
      '>>>rendre f.rayon',
      '>>cas vide :',
      '>>>rendre 0',
      '',
      'programme :',
      '>afficher "{abscisse(point avec x 3)} et {taille(cercle avec rayon 2)}"',
    );
    expect(lancer(source).sortie).toBe('3 et 2\n');
  });
});

// Défaut trouvé le 1er décembre : « somme de (…) » n'était pas lu (la parenthèse n'ouvrait pas la valeur).
describe('« somme de (…) », « moyenne de (…) », « minimum de (…) », « maximum de (…) »', () => {
  it('une valeur entre parenthèses après l’opération', () => {
    const source = programme('programme :', '>variable l = [1, 2, 3]', '>afficher somme de (transformer l avec (n donne n * 2))', '>afficher maximum de (filtrer l avec (n donne n est inferieur a 3))', '>afficher moyenne de (l)', '>afficher minimum de (transformer l avec (n donne n + 1))');
    expect(lancer(source).sortie).toBe('12\n2\n2\n2\n');
  });
});

describe('une fonction nommée comme une opération', () => {
  it('« moyenne(10, 4) », collé à la parenthèse, appelle la fonction « moyenne » écrite par l’auteur', () => {
    const source = programme('fonction moyenne avec total et compte :', '>rendre total / compte', '', 'programme :', '>afficher moyenne(10, 4)', '>afficher moyenne de [1, 3]');
    expect(lancer(source).sortie).toBe('2.5\n2\n');
  });
});

// Défaut trouvé le 1er décembre : le compteur de « repeter … fois » s'appelait « fois » dans le JavaScript produit, et
// cachait une variable « fois » de l'auteur (la boucle ne tournait jamais).
describe('« repeter fois fois » avec une variable nommée « fois »', () => {
  it('la boucle tourne autant de fois que la variable le dit', () => {
    expect(lancer(programme('programme :', '>variable fois = 3', '>repeter fois fois :', '>>afficher "tour"')).sortie).toBe('tour\ntour\ntour\n');
  });
});

describe('une variable nommée comme une opération (défaut trouvé à la fusion des décimaux)', () => {
  it('« somme - 2 » et « (somme - 2) * 3 » lisent la variable « somme » ; « somme de [1, 2] » reste l’opération', () => {
    const source = programme('programme :', '>variable somme = 10', '>afficher somme - 2', '>afficher (somme - 2) * 3', '>variable moyenne = 4', '>afficher moyenne + 1', '>afficher somme de [1, 2]');
    expect(lancer(source).sortie).toBe('8\n24\n5\n3\n');
  });
});
