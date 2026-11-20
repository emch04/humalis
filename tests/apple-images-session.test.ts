import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

/**
 * Une image du serveur du projet (« /api/photos/…/fichier ») part avec la session de la personne
 * connectée, comme les requêtes : une photo réservée à son compte s'affiche dans l'application.
 */
describe('les images du serveur du projet sur Apple', () => {
  const { application } = compiler('page "accueil" :\n    image "/api/photos/1/fichier" avec description "Photo"\n');
  const { fichiers } = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis' });
  const images = [...fichiers.entries()].find(([, c]) => c.includes('struct ImageHumalis: View'))![1];
  it('ajoutent le jeton de la session', () => {
    expect(images).toContain('Coffre.lire("humalis.jeton")');
    expect(images).toContain('forHTTPHeaderField: "Authorization"');
  });
});
