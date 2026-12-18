import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { programme, erreurs } from './analyse/aide.js';

/**
 * « calcul ok = valide(n) et n est inferieur a 10 » : « et est de trop sur cette ligne, après ) ». Un appel de fonction
 * est une condition comme une autre : « et » et « ou » le suivent.
 */
const PROGRAMME = (calcul: string) => programme(
  'fonction valide avec n (nombre) rend booleen :',
  '>rendre n est superieur a 0',
  'page "essai" :',
  '>variable n = 3',
  `>calcul ok = ${calcul}`,
  '>titre "Essai"',
  '>si ok :',
  '>>texte "oui"',
);

describe('un appel de fonction suivi de « et » ou « ou »', () => {
  for (const calcul of [
    'valide(n) et n est inferieur a 10',
    'valide(n) ou n est inferieur a 10',
    'n est inferieur a 10 et valide(n)',
    'valide(n) et valide(n - 1)',
    'non valide(n) ou valide(n)',
  ]) {
    it(`« ${calcul} »`, () => {
      expect(erreurs(PROGRAMME(calcul))).toEqual([]);
    });
  }

  it('le web garde l’ordre : l’appel, puis la comparaison', () => {
    const page = String(genererProjetMoteur(compiler(PROGRAMME('valide(n) et n est inferieur a 10')).application, { nom: 'e', adresse: 'http://localhost', source: 'a' }).get('src/couches/essai.js'));
    expect(page).toContain("(valide(n.v) === true && n.v < 10)");
  });

  it('dans un « si » aussi', () => {
    const source = programme(
      'fonction valide avec n (nombre) rend booleen :',
      '>rendre n est superieur a 0',
      'page "essai" :',
      '>variable n = 3',
      '>titre "Essai"',
      '>si valide(n) et n est inferieur a 10 :',
      '>>texte "oui"',
    );
    expect(erreurs(source)).toEqual([]);
  });
});
