import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';

/**
 * « si moi.prenom est vide » quand « moi » n'est pas encore chargé : la valeur est absente au premier
 * affichage. Le HTML de départ (calculé à la compilation) la compte comme vide, sans planter.
 * Défaut relevé dans une vraie application : « humalis lancer » s'arrêtait (Cannot read properties of undefined).
 */
const SOURCE = [
  'page "profil" :',
  '    variable profil = []',
  '    variable liste = []',
  '    calcul moi = premier de profil',
  '    si moi.prenom est vide :',
  '        titre "Ton compte"',
  '    sinon :',
  '        titre "{moi.prenom}"',
  '    si "a" est dans moi.etiquettes :',
  '        texte "A"',
  '',
].join('\n');

describe('« est vide » sur une valeur absente au premier affichage', () => {
  const resultat = compiler(SOURCE);
  const options = { nom: 'essai', source: 'essai.humalis' };
  it('compile', () => {
    expect(resultat.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
  it('le moteur (humalis lancer) produit la page sans planter, avec le titre de secours', () => {
    const fichiers = genererProjetMoteur(resultat.application!, options);
    expect([...fichiers.values()].join('\n')).toContain('Ton compte');
  });
  it('le site statique aussi', () => {
    expect(() => genererProjetStatique(resultat.application!, options)).not.toThrow();
  });
});
