import { describe, it, expect } from 'vitest';
import { DESSIN_SWIFT } from '../src/cibles/apple/dessin.js';

/**
 * « overflow: hidden » coupe le dessin d'une boîte, sans changer ce qui reçoit les touchers. Avec
 * `clipShape`, une image coupée placée en absolu prenait les touchers destinés au lien posé au-dessus
 * d'elle (une tuile illustrée ne s'ouvrait plus) ; un masque coupe le dessin seul.
 */
describe('une boîte coupée ne prend pas les touchers', () => {
  const coupe = DESSIN_SWIFT.slice(DESSIN_SWIFT.indexOf('private struct CoupeHumalis'), DESSIN_SWIFT.indexOf('private struct PolygoneCoupe'));
  it('coupe par un masque', () => {
    expect(coupe).toContain('content.mask { forme }');
  });
  it('sans clipShape', () => {
    expect(coupe).not.toContain('clipShape');
  });
});
