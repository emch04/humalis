import { describe, expect, it } from 'vitest';
import { motDePasseSolide } from '../src/machine/serveur/comptes.js';

describe('mot de passe solide : les lettres accentuées sont des lettres', () => {
  it('une majuscule ou une minuscule avec accent compte, composée ou non', () => {
    for (const mot of ['École 2026!', 'ÀÇÉ 2026é!', 'Œuvre 42 !']) {
      expect(motDePasseSolide(mot)).toBe(true);
      expect(motDePasseSolide(mot.normalize('NFD'))).toBe(true);
    }
  });
  it('il faut toujours les quatre sortes de caractères', () => {
    for (const mot of ['école 2026!', 'ÉCOLE 2026!', 'École bleue!', 'Ecole2026', 'É2a!']) expect(motDePasseSolide(mot)).toBe(false);
  });
});
