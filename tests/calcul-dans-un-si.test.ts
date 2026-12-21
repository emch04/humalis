/**
 * Défaut 91 : « un calcul posé dans un si ou une boucle disparaît du code produit ». Chaque calcul local, dans un si,
 * un sinon, une boucle, un si dans une boucle, l'en-tête commun, un composant et un événement, est écrit par les cinq
 * cibles des pages, à l'endroit où il est lu.
 */
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

const SOURCE = programme(
  'variable panier = [1, 2] avec partagee',
  '',
  'entete :',
  '>si nombre de panier est superieur a 0 :',
  '>>calcul compte_entete = nombre de panier',
  '>>texte "{compte_entete} articles"',
  '',
  'composant "Carte" :',
  '>parametre prix',
  '>si prix est superieur a 5 :',
  '>>calcul remise_carte = prix * 2',
  '>>texte "{remise_carte}"',
  '>sinon :',
  '>>calcul hausse_carte = prix * 3',
  '>>texte "{hausse_carte}"',
  '',
  'page "accueil" :',
  '>variable lignes = [3, 8]',
  '>variable total = 0',
  '>titre "Essai"',
  '>pour chaque l dans lignes :',
  '>>si l est superieur a 5 :',
  '>>>calcul cher_boucle = l * 10',
  '>>>texte "{cher_boucle}"',
  '>Carte avec prix 7',
  '>texte "{total}"',
  '>bouton "Calculer"',
  '>quand l\'utilisateur clique sur "Calculer" :',
  '>>pour chaque l dans lignes :',
  '>>>calcul dix_action = l * 10',
  '>>>changer total par total + dix_action',
);

const CALCULS = ['compteEntete', 'remiseCarte', 'hausseCarte', 'cherBoucle', 'dixAction'];
const tout = (fichiers: Map<string, unknown>) => [...fichiers.values()].filter((v): v is string => typeof v === 'string').join('\n');

describe('défaut 91 : un calcul dans un si ou une boucle est écrit partout', () => {
  const r = compiler(SOURCE);
  it('verifier ne dit rien', () => {
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  });
  const cibles: [string, () => string][] = [
    ['web', () => tout(genererProjetMoteur(r.application!, { nom: 'essai', source: 'a.humalis' }))],
    ['statique', () => tout(genererProjetStatique(r.application!, { nom: 'essai', source: 'a.humalis' }))],
    ['apple', () => tout(genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis' }).fichiers)],
    ['android', () => tout(genererProjetAndroid(r.application!, { nom: 'Essai', source: 'a.humalis' }).fichiers)],
    ['windows', () => tout(genererProjetWindows(r.application!, { nom: 'Essai', source: 'a.humalis' }).fichiers)],
  ];
  for (const [nom, code] of cibles) {
    it(`${nom} : chaque calcul est déclaré, puis lu`, () => {
      const c = code();
      for (const calcul of CALCULS) {
        const declare = new RegExp(`\\b(?:const|let|val|var|object\\?|Double|double)\\s+${calcul}\\b|\\b${calcul}(?::\\s*[A-Za-z?]+)?\\s*=`);
        expect(c, `${calcul} déclaré`).toMatch(declare);
        expect(c.split(calcul).length - 1, `${calcul} lu après sa déclaration`).toBeGreaterThanOrEqual(2);
      }
    });
  }
});
