import { describe, it, expect } from 'vitest';
import { completerSource, type Completion } from '../src/langage/completion.js';
import { survoler } from '../src/langage/survol.js';
import { indexDe, col } from './aide-langage.js';

// Les méthodes et les rôles dans l'éditeur (1er décembre 2026) : la complétion après un point, le survol d'une méthode.

const SOURCE = [
  'role affichable :',
  '    fonction description rend texte',
  '',
  'type compte qui respecte affichable :',
  '    titulaire : texte',
  '    solde : nombre',
  '',
  '    fonction deposer avec montant (nombre) :',
  '        changer solde par solde + montant',
  '',
  '    fonction description rend texte :',
  '        rendre "{titulaire}"',
  '',
  'programme :',
  '    variable mien = compte avec titulaire "Camille" et solde 10',
  '    mien.deposer(5)',
  '    afficher mien.‸',
].join('\n');

function completerA(texte: string): Completion {
  const lignes = texte.split('\n');
  const ligne = lignes.findIndex((l) => l.includes('‸')) + 1;
  const colonne = lignes[ligne - 1]!.indexOf('‸') + 1;
  return completerSource(texte.replace('‸', ''), ligne, colonne, undefined, () => undefined);
}

describe('l’éditeur : méthodes et rôles', () => {
  it('propose les méthodes et les champs après un point', () => {
    const libelles = completerA(SOURCE).propositions.map((p) => p.libelle);
    expect(libelles).toContain('deposer');
    expect(libelles).toContain('description');
    expect(libelles).toContain('solde');
  });

  it('ne propose pas les fonctions produites (compte__deposer)', () => {
    const debutDeLigne = SOURCE.replace('    afficher mien.‸', '    ‸');
    expect(completerA(debutDeLigne).propositions.map((p) => p.libelle).filter((l) => l.includes('__'))).toEqual([]);
  });

  it('le survol d’une méthode montre sa ligne', () => {
    const source = SOURCE.replace('‸', 'solde');
    const survol = survoler(indexDe(source), 16, col(source, 16, 'deposer'))?.markdown ?? '';
    expect(survol).toContain('méthode du type « compte »');
    expect(survol).toContain('fonction deposer avec montant (nombre) :');
  });
});
