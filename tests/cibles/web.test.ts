import { describe, it, expect } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { cheminsDesPages } from '../../src/cibles/web/projet.js';
import { pascal, camel, chaine } from '../../src/cibles/web/noms.js';
import { programme } from '../analyse/aide.js';

/** Les briques du web partagées par le moteur Humalis, le site statique et les applications. */
describe('cible web — noms', () => {
  it('nomme composants et variables', () => {
    expect(pascal('liste_produits')).toBe('ListeProduits');
    expect(pascal('accueil')).toBe('Accueil');
    expect(camel('email_valide')).toBe('emailValide');
    expect(camel('prénom')).toBe('prenom');
    expect(camel('class')).toBe('class_');
  });

  it('échappe les chaînes', () => {
    expect(chaine("l'été")).toBe("'l\\'été'");
  });
});

describe('cible web — adresses des pages', () => {
  it('met la page accueil à la racine', () => {
    const { application } = compiler(programme('page "a" :', '>titre "A"', 'page "accueil" :', '>titre "B"'));
    expect([...cheminsDesPages(application!)]).toEqual([
      ['a', '/a'],
      ['accueil', '/'],
    ]);
  });});
