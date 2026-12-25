import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';

// Sur Android, le compilateur de Kotlin garde toute l'application en mémoire : une grande application manquait de place (« Java heap space »).
const memoire = (composants: number, reglage = /kotlin\.daemon\.jvmargs=-Xmx(\d+)m/): string | undefined => {
  const source = [...Array.from({ length: composants }, (_, i) => `composant "C${i}" :\n    texte "x"\n`), 'page "accueil" :', '    titre "A"', ...Array.from({ length: composants }, (_, i) => `    C${i}`)].join('\n');
  const { fichiers } = genererProjetAndroid(compiler(source).application!, { nom: 'Essai', source: 'a.humalis' } as never);
  return reglage.exec(String((fichiers as Map<string, unknown>).get('gradle.properties')))?.[1];
};

describe('la mémoire donnée à Kotlin, sur Android', () => {
  it('une petite application garde le réglage de Gradle ; une grande en reçoit davantage', () => {
    expect(memoire(3)).toBeUndefined();
    expect(memoire(1100)).toBe('6144');
    // Le tri du code (R8) se fait dans Gradle : lui aussi.
    expect(memoire(3, /org\.gradle\.jvmargs=-Xmx(\d+)m/)).toBe('2048');
    expect(memoire(1100, /org\.gradle\.jvmargs=-Xmx(\d+)m/)).toBe('4096');
  }, 60_000);
});
