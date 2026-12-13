// Le code montré en haut de l'accueil du site doit marcher pour qui le recopie : il est compilé tel quel, dans une page.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { compiler } from '../src/compilateur.js';

describe('l’accueil du site', () => {
  it('le code du paysage se compile tel quel', () => {
    const lignes = readFileSync('site-public/pages/accueil.humalis', 'utf8').split('\n');
    const debut = lignes.findIndex((l) => l.includes('avec style "aube-code')) + 2;
    const marge = /^ */.exec(lignes[debut]!)![0];
    const fin = lignes.findIndex((l, i) => i >= debut && l.trim() !== '' && !l.startsWith(marge));
    const code = lignes.slice(debut, fin).map((l) => '    ' + l.slice(marge.length));
    expect(code[0]).toContain('scene 3d');
    const { application, diagnostics } = compiler(['page "a" :', '    titre "Aube"', '    variable foret = [fiche avec x 0 et y 0 et z 0]', ...code, ''].join('\n'));
    expect(diagnostics.map((d) => d.message)).toEqual([]);
    expect(application).toBeDefined();
  });
});
