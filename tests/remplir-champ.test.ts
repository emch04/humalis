/**
 * « remplir champ "Adresse" avec habituelle » : une action écrit une valeur dans un champ (en face de « vider champ »).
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
  'page "livraison" :',
  '>variable habituelle = "12 rue des Lilas"',
  '>variable abonne = vrai',
  '>titre "Livraison"',
  '>formulaire "livraison" :',
  '>>champ "Adresse" avec obligatoire',
  '>>champ nombre "Étage"',
  '>>case a cocher "Lettre d\'information"',
  '>>bouton "Valider"',
  '>bouton "Mon adresse habituelle"',
  '>quand l\'utilisateur clique sur "Mon adresse habituelle" :',
  '>>remplir champ "Adresse" avec habituelle',
  '>>remplir champ "Étage" avec 3',
  '>>remplir champ "Lettre d\'information" avec abonne',
  '>quand le formulaire "livraison" est soumis :',
  '>>afficher "{champ "Adresse"}"',
);

const options = { nom: 'livraison', source: 'livraison.humalis' };

describe('remplir champ … avec …', () => {
  it('se lit comme une action sur un champ, avec une valeur', () => {
    const corps = analyserSyntaxe(analyser(exemple)).pages[0].corps;
    const evenement = corps.find((i) => i.type === 'Evenement' && i.corps.some((a) => a.type === 'Action' && a.action === 'remplirChamp'));
    expect(evenement).toMatchObject({ corps: [{ type: 'Action', action: 'remplirChamp', arguments: [{ type: 'Champ', nom: 'Adresse' }, { type: 'Reference', nom: 'habituelle' }] }, {}, {}] });
  });

  it('se compile sans erreur', () => {
    expect(erreurs(exemple)).toEqual([]);
  });

  it('refuse un champ qui n\'existe pas, et une phrase sans « avec »', () => {
    expect(erreurs(programme('page "m" :', '>bouton "E"', '>quand l\'utilisateur clique sur "E" :', '>>remplir champ "Absent" avec "x"')).length).toBeGreaterThan(0);
    const sansAvec = compiler(programme('page "m" :', '>champ "A"', '>bouton "E"', '>quand l\'utilisateur clique sur "E" :', '>>remplir champ "A"'));
    expect(sansAvec.diagnostics.map((d) => d.message).join('\n')).toMatch(/« avec » puis la valeur/);
  });

  it('refuse une variable inconnue comme valeur', () => {
    expect(erreurs(programme('page "m" :', '>champ "A"', '>bouton "E"', '>quand l\'utilisateur clique sur "E" :', '>>remplir champ "A" avec inconnue')).join('\n')).toMatch(/inconnue/);
  });

  it('se refuse hors d\'un événement', () => {
    expect(erreurs(programme('page "m" :', '>champ "A"', '>remplir champ "A" avec "x"')).length).toBeGreaterThan(0);
  });

  it('un nom « remplir » reste possible', () => {
    expect(erreurs(programme('page "m" :', '>variable remplir = 1', '>texte "{remplir}"'))).toHaveLength(0);
  });

  it('le web et le site statique écrivent la valeur dans le champ, selon sa sorte', () => {
    const application = compiler(exemple).application!;
    const moteur = [...genererProjetMoteur(application, options).values()].join('\n');
    expect(moteur).toMatch(/= habituelle\.v;|= String\(habituelle\.v\)|habituelle\.v\b.*;/);
    expect(moteur).toMatch(/= Boolean\(abonne\.v\);/);
    const statique = [...genererProjetStatique(application, options).values()].join('\n');
    expect(statique).toMatch(/= Boolean\(abonne\);/);
    expect(statique).toMatch(/= "3";|= '3';/);
  });

  it('les applications Apple, Android et Windows écrivent la valeur dans le champ', () => {
    const application = compiler(exemple).application!;
    const apple = genererProjetApple(application, options);
    expect(apple.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect([...apple.fichiers.values()].join('\n')).toMatch(/= habituelle\b/);
    const android = genererProjetAndroid(application, options);
    expect(android.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect([...android.fichiers.values()].join('\n')).toMatch(/= vrai\(abonne\)/);
    const windows = genererProjetWindows(application, options);
    expect(windows.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect([...windows.fichiers.values()].join('\n')).toMatch(/\.Ecrire\(V\.B\(/);
  });
});
