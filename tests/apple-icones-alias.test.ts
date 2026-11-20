import { describe, it, expect } from 'vitest';
import { nomIcone, SYMBOLES } from '../src/cibles/apple/icones.js';

/** Une icône donnée par un autre de ses noms (« fichier » pour « document ») a son vrai dessin sur Apple. */
describe('les autres noms des icônes sur Apple', () => {
  it('« fichier » est le dessin de « document »', () => {
    expect(SYMBOLES.document).toBeDefined();
    expect(nomIcone('fichier')).toBe(SYMBOLES.document);
  });
  it('le nom canonique ne change pas', () => {
    expect(nomIcone('document')).toBe(SYMBOLES.document);
    expect(nomIcone('maison')).toBe('house');
  });
  it('une icône inconnue garde le point d’interrogation', () => {
    expect(nomIcone('pas-une-icone-du-tout')).toBe('questionmark.square');
  });
});
