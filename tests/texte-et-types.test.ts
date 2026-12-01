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
