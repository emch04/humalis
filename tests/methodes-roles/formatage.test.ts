import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { formaterSource } from '../../src/outils/formatage.js';

describe('le formatage des méthodes et des rôles', () => {
  it('normalise une méthode mal espacée, et reste idempotent', () => {
    const source = 'type compte :\n    solde : nombre\n\n    fonction double rend nombre :\n        rendre solde*2\n\nprogramme :\n    variable mien = compte avec solde 3\n    afficher mien.double()\n';
    const formate = formaterSource(source);
    expect(formate).toContain('        rendre solde * 2');
    expect(formaterSource(formate)).toBe(formate);
  });

  it('laisse l’exemple tel quel', () => {
    const exemple = readFileSync(new URL('../../exemples/methodes-et-roles.humalis', import.meta.url), 'utf8');
    expect(formaterSource(exemple)).toBe(exemple);
  });
});
