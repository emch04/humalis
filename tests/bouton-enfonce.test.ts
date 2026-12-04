/**
 * « bouton "G" avec description "Gras" et enfonce si gras » : un bouton à deux états, annoncé enfoncé ou non.
 */
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme, erreurs } from './analyse/aide.js';

const exemple = programme(
  'page "editeur" :',
  '>variable gras = faux',
  '>titre "Éditeur"',
  '>bouton "G" avec description "Gras" et enfonce si gras et style "outil"',
  '>quand l\'utilisateur clique sur "G" :',
  '>>changer gras par non gras',
);
const options = { nom: 'editeur', source: 'editeur.humalis' };

describe('bouton … avec enfonce si …', () => {
  it('se lit comme une option du bouton, avec sa condition', () => {
    const corps = analyserSyntaxe(analyser(exemple)).pages[0].corps;
    const bouton = corps.find((i) => i.type === 'Element' && i.element === 'bouton');
    expect(bouton).toMatchObject({ enfonce: { type: 'Comparaison' }, classes: ['outil'] });
    expect(erreurs(exemple)).toEqual([]);
  });

  it('« avec enfonce » seul vaut toujours enfoncé ; ailleurs que sur un bouton, il est refusé', () => {
    expect(erreurs(programme('page "a" :', '>titre "A"', '>bouton "Toujours" avec enfonce'))).toEqual([]);
    expect(erreurs(programme('page "a" :', '>variable x = vrai', '>titre "A"', '>texte "T" avec enfonce si x')).join('\n')).toMatch(/enfonce.*bouton/);
  });

  it('la condition est vérifiée comme les autres', () => {
    expect(erreurs(programme('page "a" :', '>titre "A"', '>bouton "B" avec enfonce si inconnue')).join('\n')).toMatch(/inconnue/);
  });

  it('le web et le site statique posent aria-pressed, recalculé', () => {
    const application = compiler(exemple).application!;
    const moteur = [...genererProjetMoteur(application, options).values()].join('\n');
    expect(moteur).toMatch(/aria-pressed="false"/);
    expect(moteur).toMatch(/String\(Boolean\(gras\.v\)\)|String\(gras\.v\)/);
    const statique = [...genererProjetStatique(application, options).values()].join('\n');
    expect(statique).toMatch(/'aria-pressed': String\(/);
  });

  it('Apple, Android et Windows annoncent l\'état', () => {
    const application = compiler(exemple).application!;
    const apple = genererProjetApple(application, options);
    expect(apple.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect([...apple.fichiers.values()].join('\n')).toMatch(/\.accessibilityAddTraits\(gras \? \.isSelected : \[\]\)|isSelected/);
    const android = genererProjetAndroid(application, options);
    expect(android.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect([...android.fichiers.values()].join('\n')).toMatch(/selected = /);
    const windows = genererProjetWindows(application, options);
    expect(windows.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect([...windows.fichiers.values()].join('\n')).toMatch(/enfonce: \(\) =>/);
  });
});
