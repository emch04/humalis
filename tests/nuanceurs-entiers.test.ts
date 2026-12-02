/**
 * Les réglages entiers des nuanceurs (« uniform int ») se règlent avec glUniform1i sur Android, comme gl.uniform1i
 * sur le web. En OpenGL ES, régler un entier avec glUniform1f est refusé sans bruit (GL_INVALID_OPERATION) : la
 * valeur reste à 0. Défaut trouvé en jouant l'étape 5F : la roche des pentes du terrain (5C, « materiau de pente »)
 * ne s'affichait pas sur l'émulateur Android, parce que uPenteActive était réglé en nombre à virgule.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as nuanceurs from '../src/cibles/commun/nuanceurs.js';

/** Les noms des réglages déclarés « uniform int » dans les nuanceurs GLSL communs. */
function reglagesEntiers(): string[] {
  const noms = new Set<string>();
  for (const valeur of Object.values(nuanceurs)) {
    if (typeof valeur !== 'string') continue;
    for (const m of valeur.matchAll(/uniform\s+int\s+(u\w+)\s*;/g)) noms.add(m[1]!);
  }
  return [...noms];
}

describe('les réglages entiers des nuanceurs sur Android', () => {
  const android = readFileSync(new URL('../src/cibles/android/jeux3d.ts', import.meta.url), 'utf8');
  const entiers = reglagesEntiers();

  it('les nuanceurs déclarent bien des réglages entiers (dont uPenteActive)', () => {
    expect(entiers).toContain('uPenteActive');
  });

  it.each(entiers)('%s ne se règle jamais avec glUniform1f', (nom) => {
    const enVirgule = new RegExp(`glUniform1f\\([^;\\n]*"${nom}"`);
    expect(android).not.toMatch(enVirgule);
  });
});
