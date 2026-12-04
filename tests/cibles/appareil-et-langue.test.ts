import { describe, it, expect } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { programme } from '../analyse/aide.js';

const pagesAvec = (fichiers: Map<string, string>) => [...fichiers.entries()].filter(([chemin]) => chemin.includes('pages/'));

describe('« appareil. » dans un texte', () => {
  // Défaut rencontré sur le site public : une phrase finissant par « … ton appareil. » faisait importer un fichier jamais produit.
  const application = () => compiler(programme('page "accueil" :', '>titre "Accueil"', '>texte "Le choix reste sur ton appareil."')).application!;

  it('moteur : une phrase ne fait pas importer les fonctions de l’appareil', () => {
    const fichiers = genererProjetMoteur(application(), { nom: 'e', source: 'e.humalis' });
    for (const [chemin, contenu] of pagesAvec(fichiers)) expect(contenu, chemin).not.toContain('humalis/appareil');
  });
});
