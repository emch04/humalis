import { beforeAll, expect, it } from 'vitest';
import { executerNodeEtC } from '../outils-symbolique.js';
import { lire } from './programmes.js';

let sorties: string[][];
beforeAll(() => {
  const { node, c } = executerNodeEtC(lire('symbolique.humalis'));
  sorties = [node, c].map(s => {
    expect(s.statut, s.stderr).toBe(0);
    return s.stdout.trim().split('\n');
  });
}, 60000);

it('affiche directement les formules et les listes de racines', () => {
  for (const l of sorties) {
    expect(l[0]).toBe('-4*x + 4*x^3 + 3*cos(3*x)');
    expect(l).toContain('[ -3, 1, 4 ]');
  }
});
it('explique en français le refus du logarithme négatif', () => {
  for (const l of sorties) {
    expect(l.join('\n')).not.toContain('Not Implemented');
    expect(l.join('\n')).toContain('domaine réel');
  }
});
it('redérive deux primitives et contrôle les intégrales et limites', () => {
  for (const l of sorties) {
    expect(l[1]).toBe('-4 + 12*x^2 - 9*sin(3*x)');
    expect(l.slice(3, 7)).toEqual(['0', '-3*pi^2 + pi^5', '-infini', 'infini']);
    expect(l[7]).toContain("n'existe pas");
    expect(l[21]).toContain('ne converge pas');
    expect(l.slice(24)).toEqual(['atan(x)', '0', '(1/2)*pi']);
  }
});
it('développe autour de zéro et de un', () => {
  for (const l of sorties) {
    expect(l[8]).toBe('1 + 2*x + 2*x^2 + (4/3)*x^3 + (2/3)*x^4');
    expect(l[9]).toBe('-1 + x + (-1/2)*(-1 + x)^2 + (1/3)*(-1 + x)^3');
  }
});
it('conserve les racines distinctes et exclut le pôle', () => {
  for (const l of sorties) {
    expect(l.slice(10, 13)).toEqual(['-3, 1, 4', '0', '-3*I, 3*I']);
    expect(l[20]).toBe('-3');
  }
});
it('respecte le signe et la singularité du logarithme', () => {
  for (const l of sorties) {
    expect([l[14], l[16]]).toEqual(['3', '5']);
    expect(Number(l[18])).toBeCloseTo(Math.log(4), 14);
    expect(l[22]).toContain('infini');
  }
});
