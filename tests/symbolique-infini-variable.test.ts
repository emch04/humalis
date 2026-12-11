// Un programme qui a sa propre variable « infini » (écrit avant le calcul symbolique) garde le sens de sa variable :
// la constante symbolique « infini » ne s'applique que si aucune variable de ce nom n'existe.
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { utiliseSymbolique } from '../src/ri/symbolique.js';

const avecVariable = ['programme :', '    variable zero = 0', '    variable infini = 1 / zero', '    afficher [infini, 2]', ''].join('\n');
const sansVariable = ['programme :', '    variable f = infini', '    afficher f', ''].join('\n');

describe('« infini » : la variable du programme passe avant la constante symbolique', () => {
  it('une variable « infini » reste une variable (aucun calcul symbolique)', () => {
    const r = compiler(avecVariable);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(utiliseSymbolique([r.application!.programme, r.application!.fonctions])).toBe(false);
  });

  it('sans variable de ce nom, « infini » reste la constante symbolique', () => {
    const r = compiler(sansVariable);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(utiliseSymbolique([r.application!.programme, r.application!.fonctions])).toBe(true);
  });
});
