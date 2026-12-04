import { describe, it, expect } from 'vitest';
import { programme } from '../analyse/aide.js';
import { web, statique, fichier } from './aide.js';

// Avec un bloc « langues », les textes que Humalis écrit lui-même pour les interactions passent par t().
const DEUX_LANGUES = programme(
  'langues :',
  '>francais',
  '>anglais',
  'page "catalogue" :',
  '>variable produits = ["Robe"]',
  '>variable taches = ["Pain", "Lait"]',
  '>titre "Catalogue" en anglais "Catalogue"',
  '>bouton "Copier" en anglais "Copy"',
  '>quand l\'utilisateur clique sur "Copier" :',
  '>>copier "REY-2026"',
  '>>confirmer "Continuer ?" en anglais "Continue?" :',
  '>>>afficher "Fait" en anglais "Done"',
  '>section avec nom "liste" :',
  '>>pour chaque p dans produits :',
  '>>>texte p',
  '>quand l\'utilisateur arrive en bas de "liste" :',
  '>>ajouter "Pagne" a produits',
  '>pour chaque tache dans taches avec deplacement :',
  '>>texte tache',
);

describe('interactions — deux langues', () => {
  it('statique : humalis.js et le bouton « Voir plus »', () => {
    const fichiers = statique(DEUX_LANGUES.replace(/>pour chaque tache dans taches avec deplacement :\n>>texte tache/, '').replace(/ {4}pour chaque tache dans taches avec deplacement :\n {8}texte tache\n?/, ''));
    expect(fichier(fichiers, 'humalis/humalis.js')).toContain("t({ fr: 'Copié', en: 'Copied' })");
    expect(fichier(fichiers, 'pages/catalogue.js')).toContain("t({ fr: 'Voir plus', en: 'See more' })");
  });
});
