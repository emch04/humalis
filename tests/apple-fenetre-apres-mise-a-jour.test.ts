import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

// macOS rouvre la fenêtre d'avant sous le nom que lui donnait la version d'avant. SwiftUI tire ce nom du code de la fenêtre : après une mise à jour, il ne
// le reconnaît plus, et l'application s'ouvrait sans aucune fenêtre (vu sur une vraie application, coupée net puis mise à jour).
const app = (source: string): string => {
  const fichiers = genererProjetApple(compiler(source).application!, { nom: 'Essai', source: 'a.humalis', adresse: 'http://localhost' } as never).fichiers as Map<string, unknown>;
  return String([...fichiers].find(([n]) => n.endsWith('EssaiApp.swift'))![1]);
};

describe('la fenêtre du Mac après une mise à jour', () => {
  it('l’application n’attend pas la fenêtre d’une version d’avant', () => {
    const code = app('page "accueil" :\n    titre "Accueil"\n');
    const avant = code.split('var body: some Scene')[0]!;
    expect(avant).toMatch(/#if os\(macOS\)\n[^#]*UserDefaults\.standard\.register\(defaults: \["ApplePersistenceIgnoreState": true\]\)\n {4}#endif/);
  });
});
