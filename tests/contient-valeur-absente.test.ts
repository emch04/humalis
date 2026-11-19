import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';

/**
 * « contient », « est dans », « commence par », « finit par » sur une valeur absente : une fiche plus
 * ancienne qu'un champ (« genres » absent) ne fait plus planter tout le filtre. Elle ne correspond pas.
 * Défaut relevé dans une vraie application : « series dont genres contient "Action" » laissait la page Catégories vide.
 */
const SOURCE = [
  'page "categories" :',
  '    variable series = [fiche avec titre "Akira" et genres "Action", fiche avec titre "Monster"]',
  '    variable g = "Action"',
  '    calcul action = series dont genres contient g',
  '    calcul debut = series dont titre commence par "A"',
  '    calcul fin = series dont titre finit par "z"',
  '    pour chaque s dans action :',
  '        texte "{s.titre}"',
  '    texte "{nombre de debut} {nombre de fin}"',
  '',
].join('\n');

const tousLesJs = (fichiers: Map<string, string>) =>
  [...fichiers.entries()].filter(([n]) => n.endsWith('.js') || n.endsWith('.html')).map(([, t]) => t).join('\n');

describe('les comparaisons de texte sur une valeur absente', () => {
  const resultat = compiler(SOURCE);
  it('compile', () => {
    expect(resultat.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
  const js = tousLesJs(genererProjetStatique(resultat.application!, { nom: 'essai', source: 'essai.humalis' }));
  it('le code des pages protège « contient », « commence par » et « finit par »', () => {
    expect(js).toMatch(/genres\?\.includes\(/);
    expect(js).toMatch(/titre\?\.startsWith\(/);
    expect(js).toMatch(/titre\?\.endsWith\(/);
    expect(js).not.toMatch(/genres\.includes\(/);
  });
});
