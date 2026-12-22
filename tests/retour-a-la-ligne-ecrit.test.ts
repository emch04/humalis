import { describe, expect, it } from 'vitest';
import { avertissements, erreurs, programme } from './analyse/aide.js';

/**
 * « decouper saisie par "\n" » coupait sur les deux caractères « \ » et « n », sans rien dire : une zone de plusieurs lignes
 * n'était jamais découpée. Le compilateur le signale, avec la bonne écriture.
 */
const page = (...lignes: string[]) => programme('page "accueil" :', '>titre "A"', '>variable saisie = "x"', ...lignes);
const vus = (...lignes: string[]) => avertissements(page(...lignes)).filter((m) => m.includes('« \\'));

describe('« \\n » et « \\t » dans un texte', () => {
  it('« \\n » : écrire {saut de ligne}', () => {
    expect(vus('>calcul lignes = decouper saisie par "\\n"', '>texte "{nombre de lignes}"')).toEqual(['4 : « \\n » s’écrit tel quel dans un texte (deux caractères). Pour passer à la ligne, écrivez {saut de ligne}.']);
    expect(vus('>texte "un\\ndeux"')).toHaveLength(1);
    expect(vus('>texte "un\\r\\ndeux"')).toHaveLength(1);
    expect(vus('>texte "{saut de ligne}un"')).toEqual([]);
  });
  it('« \\t » : taper une tabulation', () => {
    expect(vus('>texte "un\\tdeux"')).toEqual(['4 : « \\t » s’écrit tel quel dans un texte (deux caractères). Pour une tabulation, tapez-la entre les guillemets avec la touche Tab.']);
    expect(vus('>texte "un\tdeux"')).toEqual([]);
  });
  it('dans une fonction, un événement et les accolades d’un texte', () => {
    expect(avertissements(programme('fonction couper avec x (texte) rend liste de textes :', '>rendre decouper x par "\\n"', '', 'page "accueil" :', '>titre "A"', '>calcul c = couper("a")', '>texte "{nombre de c}"', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>copier "a\\nb"')).filter((m) => m.includes('« \\')).map((m) => m.split(' ')[0])).toEqual(['2', '10']);
    expect(vus('>texte "{nombre de (decouper saisie par "\\n")}"')).toHaveLength(1);
  });
  it('un chemin de Windows, une formule et un morceau de code gardent leurs barres', () => {
    expect(vus('>texte "C:\\nouveau\\textes"', '>texte "\\\\serveur\\notes"', '>texte "La formule \\theta \\neq \\times"', '>texte "Écrire `\\n` en JavaScript"', '>texte "{code "\\n"}"')).toEqual([]);
  });
  it('le programme se compile toujours', () => expect(erreurs(page('>texte "un\\ndeux"'))).toEqual([]));
});
