import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { programme } from './analyse/aide.js';

/**
 * « variable videos = [] » puis « fichier "Choisir" dans videos » : un seul fichier choisi, qui part vide.
 * Sur Apple, « FichierChoisi = [] » ne compilait pas : la variable part maintenant à nil, comme avec « rien ».
 * Relevé dans une vraie application (la page d'import d'une bibliothèque de mangas).
 */
describe('un fichier choisi dont la valeur de départ est une liste vide (Apple)', () => {
  const { application, diagnostics } = compiler(
    programme('page "import" :', '>titre "Import"', '>variable videos = []', '>fichier "Choisir des vidéos" dans videos accepte ".mkv"', '>si videos est pas rien :', '>>texte videos.nom'),
  );
  it('compile', () => expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]));
  const produit = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis' });
  const code = [...produit.fichiers.values()].join('\n');
  it('part à nil, comme un fichier pas encore choisi', () => {
    expect(produit.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(code).toContain('@State private var videos: FichierChoisi? = nil');
    expect(code).not.toContain('FichierChoisi = []');
  });
});
