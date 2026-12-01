import { describe, it, expect } from 'vitest';
import { programme, lancer, erreursDe } from './methodes-roles/aide.js';

// Les suites paresseuses (groupe A, validé par le responsable le 1er décembre 2026) : « rend suite de nombres », « produire n »,
// « pour chaque n dans pairs(1000000) », « lignes du fichier "gros.csv" ».

const PAIRS = [
  'fonction pairs avec maximum (nombre) rend suite de nombres :',
  '>pour chaque n de 0 a maximum :',
  '>>si reste de n par 2 est egal a 0 :',
  '>>>produire n',
  '',
];

describe('les suites paresseuses', () => {
  it('une suite produite à la demande : arrêtée tôt, elle ne calcule pas le reste', () => {
    const source = programme(
      'fonction compter_jusqua avec maximum (nombre) rend suite de nombres :',
      '>pour chaque n de 1 a maximum :',
      '>>produire n',
      '',
      'programme :',
      '>variable vus = 0',
      '>pour chaque n dans compter_jusqua(100000000) :',
      '>>si n est superieur a 3 :',
      '>>>arreter',
      '>>changer vus par vus + 1',
      '>>afficher n',
      '>afficher "vus : {vus}"',
    );
    const r = lancer(source);
    expect(r.sortie).toBe('1\n2\n3\nvus : 3\n');
  }, 20_000);

  it('les valeurs, dans l’ordre, jusqu’au bout', () => {
    expect(lancer(programme(...PAIRS, 'programme :', '>pour chaque n dans pairs(6) :', '>>afficher n')).sortie).toBe('0\n2\n4\n6\n');
  });

  it('« passer au suivant » dans une boucle sur une suite', () => {
    expect(lancer(programme(...PAIRS, 'programme :', '>pour chaque n dans pairs(8) :', '>>si n est egal a 4 :', '>>>passer au suivant', '>>afficher n')).sortie).toBe('0\n2\n6\n8\n');
  });

  it('une suite qui en lit une autre', () => {
    const source = programme(...PAIRS, 'fonction carres_pairs avec maximum (nombre) rend suite de nombres :', '>pour chaque n dans pairs(maximum) :', '>>produire n * n', '', 'programme :', '>pour chaque c dans carres_pairs(4) :', '>>afficher c');
    expect(lancer(source).sortie).toBe('0\n4\n16\n');
  });

  it('les lignes d’un fichier, une à une', () => {
    const source = programme('programme :', '>ecrire "" dans le fichier "gros.csv"', '>ajouter "un" au fichier "gros.csv"', '>ajouter "deux" au fichier "gros.csv"', '>ajouter "trois" au fichier "gros.csv"', '>pour chaque ligne dans lignes du fichier "gros.csv" :', '>>si ligne est egal a "trois" :', '>>>arreter', '>>afficher ligne');
    expect(lancer(source).sortie).toBe('un\ndeux\n');
  });

  it('une suite rangée dans une variable, puis parcourue', () => {
    expect(lancer(programme(...PAIRS, 'programme :', '>variable s = pairs(4)', '>pour chaque n dans s :', '>>afficher n')).sortie).toBe('0\n2\n4\n');
  });
});

describe('les suites — les refus', () => {
  it('« produire » hors d’une fonction qui rend une suite', () => {
    expect(erreursDe(programme('fonction f avec n (nombre) rend nombre :', '>produire n', '>rendre n', '', 'programme :', '>afficher f(1)'))[0]).toContain('« produire » s’écrit dans une fonction qui « rend suite de … »');
  });

  it('une fonction qui rend une suite ne « rend » pas de valeur', () => {
    expect(erreursDe(programme('fonction f avec n (nombre) rend suite de nombres :', '>produire n', '>rendre n', '', 'programme :', '>afficher 1'))[0]).toContain('une fonction qui rend une suite');
  });

  it('une valeur produite du mauvais type', () => {
    expect(erreursDe(programme('fonction f avec n (nombre) rend suite de nombres :', '>produire "x"', '', 'programme :', '>afficher 1'))[0]).toContain('produit un texte');
  });
});
