import { describe, it, expect } from 'vitest';
import { DESSIN_SWIFT } from '../src/cibles/apple/dessin.js';

/**
 * Une page dessinée ouverte par-dessus une autre garde le bouton retour du système (l'icône seule) et
 * le geste de balayage pour revenir : la barre de navigation reste, transparente, au lieu d'être cachée.
 */
describe('le retour natif dans une page dessinée sur iPhone', () => {
  const ios = DESSIN_SWIFT.slice(DESSIN_SWIFT.indexOf('struct PageDessineeHumalis'));
  it('la barre de navigation n’est plus cachée', () => {
    expect(ios).not.toContain('.toolbar(.hidden, for: .navigationBar)');
  });
  it('elle est transparente, sans titre', () => {
    expect(ios).toContain('.toolbarBackground(.hidden, for: .navigationBar)');
    expect(ios).toContain('.navigationBarTitleDisplayMode(.inline)');
  });
});
