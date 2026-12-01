import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

// Défaut trouvé le 1er décembre : après un « selon » (ou un « si … sinon ») dont chaque branche rend ou refuse, Swift et
// C# recevaient encore un « return » final, qu'Xcode et dotnet signalent comme jamais exécuté.

const SOURCE = programme(
  'fonction nom_du_chiffre avec n (nombre) rend texte :',
  '>selon n :',
  '>>cas 1 :',
  '>>>rendre "un"',
  '>>cas 2 :',
  '>>>rendre "deux"',
  '>>sinon :',
  '>>>refuser "trop grand"',
  '',
  'fonction signe avec n (nombre) rend texte :',
  '>si n est superieur a 0 :',
  '>>rendre "positif"',
  '>sinon :',
  '>>rendre "négatif ou nul"',
  '',
  'fonction peut_etre avec n (nombre) rend texte :',
  '>si n est superieur a 0 :',
  '>>rendre "oui"',
  '',
  'page "accueil" :',
  '>titre "{nom_du_chiffre(1)} {signe(2)} {peut_etre(3)}"',
);


describe('la fin d’une fonction native', () => {
  const application = () => compiler(SOURCE).application!;

  it('Swift : pas de « return » après un selon ou un si dont chaque branche finit ; un « return » quand une branche peut continuer', () => {
    const swift = genererProjetApple(application(), { nom: 'a', source: 'a.humalis' }).fichiers.get('A/Humalis/Fonctions.swift') ?? [...genererProjetApple(application(), { nom: 'a', source: 'a.humalis' }).fichiers.entries()].find(([n]) => n.endsWith('Fonctions.swift'))![1];
    const blocs = swift.split('\n@MainActor func ');
    const bloc = (nom: string) => blocs.find((b) => b.startsWith(nom))!;
    expect(bloc('nomDuChiffre')).not.toMatch(/\n\s*return ""\n\}/);
    expect(bloc('signe')).not.toMatch(/\n\s*return ""\n\}/);
    expect(bloc('peutEtre')).toMatch(/return ""/);
  });

  it('C# : pas de « return null » après un selon ou un si dont chaque branche finit', () => {
    const cs = [...genererProjetWindows(application(), { nom: 'a', source: 'a.humalis' }).fichiers.entries()].find(([n]) => n.endsWith('Fonctions.cs'))![1];
    const blocs = cs.split('public static object? ');
    const bloc = (nom: string) => blocs.find((b) => b.startsWith(nom))!;
    expect(bloc('NomDuChiffre')).not.toContain('return null;');
    expect(bloc('Signe')).not.toContain('return null;');
    expect(bloc('PeutEtre')).toContain('return null;');
  });
});
