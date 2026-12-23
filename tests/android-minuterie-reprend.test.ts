import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';

// « toutes les 1 seconde tant que … », posée par la page : elle se tait quand la condition est fausse et reprend quand elle redevient
// vraie, comme sur le site. Sur Android, fausse à l'ouverture de la page, elle ne repartait jamais : une attente ne se relisait pas.
const page = (corps: string) => {
  const { application, diagnostics } = compiler(`page "a" :\n    variable attend = faux\n    variable compte = 0\n    texte "{compte}"\n${corps}`);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const { fichiers } = genererProjetAndroid(application!, { nom: 'Essai', source: 'a.humalis' } as never) as unknown as { fichiers: Map<string, unknown> };
  return [...fichiers].filter(([c]) => c.endsWith('.kt')).map(([, t]) => String(t)).join('\n');
};

describe('une minuterie de page', () => {
  it('attend sa condition au lieu de finir', () => {
    const kt = page('    toutes les 1 seconde tant que attend est vrai :\n        changer compte par compte + 1\n');
    expect(kt).toMatch(/while \(true\) \{ delay\(1000(\.0)?\.toLong\(\)\); vieHumalis\.devant\(\); if \([^)]*attend/);
  });
  it('lancée par un geste, elle finit avec sa condition', () => {
    const kt = page('    bouton "Aller" avec nom "aller"\n    quand l\'utilisateur clique sur "aller" :\n        toutes les 1 seconde tant que attend est vrai :\n            changer compte par compte + 1\n');
    expect(kt).toMatch(/while \([^)]*attend[^{]*\{ delay\(/);
    expect(kt).not.toMatch(/while \(true\) \{ delay\(1000/);
  });
});
