import { describe, it, expect } from 'vitest';
import { DESSIN_SWIFT } from '../src/cibles/apple/dessin.js';

/**
 * Une page dessinée ouverte par-dessus une autre, sur iPhone : comme le site au téléphone, pas de barre de navigation du
 * système (son bouton retour doublait le lien retour de la page, et la barre comptait dans la zone sûre : un grand vide
 * en haut). Le geste de balayage depuis le bord gauche ramène toujours à la page d'avant.
 */
describe('le retour natif dans une page dessinée sur iPhone', () => {
  const debut = DESSIN_SWIFT.indexOf('struct PageDessineeHumalis');
  const ios = DESSIN_SWIFT.slice(debut, DESSIN_SWIFT.indexOf('#endif', DESSIN_SWIFT.indexOf('#else', debut)));
  it('la barre de navigation du système est cachée', () => {
    expect(ios).toContain('.toolbar(.hidden, for: .navigationBar)');
    expect(ios).not.toContain('.toolbarBackground(.hidden, for: .navigationBar)');
  });
  it('le balayage pour revenir reste', () => {
    expect(ios).toContain('.background(BalayageRetourHumalis())');
  });
});
