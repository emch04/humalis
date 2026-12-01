import { describe, it, expect } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetStatique } from '../../src/cibles/statique/projet.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { programme, COMPTE } from './aide.js';

// Une méthode qui change, appelée dans un événement d'une page : l'appel devient « changer mien par … », que la page
// suit comme tout changement de variable. Le clic lui-même se vérifie dans le navigateur (exemples/methodes-et-roles).

const PAGE = programme(
  ...COMPTE,
  'page "accueil" :',
  '>variable mien = compte avec titulaire "Camille" et solde 10',
  '>titre "Compte"',
  '>texte "{mien.description()}"',
  '>bouton "Déposer"',
  '>quand l\'utilisateur clique sur "Déposer" :',
  '>>mien.deposer(5)',
);

describe('méthodes dans une page', () => {
  it('compile sans erreur, et l’événement range la fiche changée', () => {
    const r = compiler(PAGE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const statique = [...genererProjetStatique(r.application!, { nom: 'm', source: 'm.humalis' }).values()].join('\n');
    expect(statique).toMatch(/compte_*[dD]eposer\(/);
    expect(statique).toMatch(/compte_*[dD]escription\(/);
    const moteur = [...genererProjetMoteur(compiler(PAGE).application!, { nom: 'm', source: 'm.humalis' }).values()].join('\n');
    expect(moteur).toMatch(/compte_*[dD]eposer\(/);
  });
});
