// Revue de sécurité 4.0.0, zone 6 (R400-Z6-3) : un mot inconnu très long, ou un fuseau horaire écrit très long, dans un
// fichier .humalis piégé. Pour proposer « Peut-être … ? », le compilateur comparait lettre à lettre ce mot à chaque nom
// connu (le vocabulaire, les 400 fuseaux IANA) : 60 à 70 µs par lettre, soit plus d'une minute pour un mot d'un million
// de lettres, à chaque frappe dans l'éditeur (diagnostics, serveur de langage), à chaque « humalis compile ».
//
// Rejouer : npx vitest run tests/revue-400/z6-suggestions-longues.test.ts
import { describe, it, expect } from 'vitest';
import { compilerProjet } from '../../src/fichiers.js';
import { distanceEdition, nomProche, proposerNom } from '../../src/analyse/suggestions.js';

const compiler = (source: string) => {
  const debut = performance.now();
  const resultat = compilerProjet(undefined, () => undefined, source);
  return { ms: performance.now() - debut, messages: resultat.diagnostics.map((d) => d.message) };
};

describe('R400-Z6-3 : les suggestions ne coûtent pas plus cher qu’un mot long', () => {
  it('un mot inconnu de 300 000 lettres se compile en moins de 2 s', () => {
    const { ms, messages } = compiler(`page "a" :\n    titre "A"\n    ${'a'.repeat(300_000)}\n`);
    // Avant la correction : environ 20 s.
    expect(ms).toBeLessThan(2_000);
    expect(messages.join('\n')).toMatch(/instruction inconnue/);
  });

  it('un fuseau horaire écrit sur 100 000 lettres se compile en moins de 2 s', () => {
    const { ms, messages } = compiler(`programme :\n    afficher heure de maintenant a "${'a'.repeat(100_000)}"\n`);
    // Avant la correction : environ 6 s.
    expect(ms).toBeLessThan(2_000);
    expect(messages.join('\n')).toMatch(/fuseau .* est inconnu/);
  });

  it('les suggestions ordinaires ne changent pas', () => {
    expect(nomProche('totla', ['total', 'titre'])).toBe('total');
    expect(nomProche('prix', ['Prix'])).toBeUndefined();
    expect(nomProche('compteur', ['compteurs', 'conteur'])).toBe('compteurs');
    expect(nomProche('abc', ['abcdef'])).toBeUndefined();
    expect(nomProche('élève', ['eleves'])).toBe('eleves');
    expect(proposerNom('eleve', ['élève'])).toMatch(/Peut-être « élève »/);
    expect(distanceEdition('totla', 'total')).toBe(1);
    expect(distanceEdition('chat', 'chien')).toBe(3);
    expect(distanceEdition('a', 'abcdef', 2)).toBe(3);
    const { messages } = compiler('programme :\n    afficher heure de maintenant a "Asia/Tokio"\n');
    expect(messages.join('\n')).toMatch(/Asia\/Tokio.*Asia\/Tokyo/);
  });
});
