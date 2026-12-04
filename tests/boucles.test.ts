import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { programme, erreurs } from './analyse/aide.js';

// Plan du langage de base (tâche 1) : tant que, repeter n fois, arreter, passer au suivant, selon … cas.
const JEU = programme(
  'fonction ecart avec depart et fin :',
  '>variable n = depart',
  '>variable pas = 0',
  '>tant que n est inferieur a fin :',
  '>>changer n par n + 1',
  '>>changer pas par pas + 1',
  '>rendre pas',
  '',
  'page "jeu" :',
  '>variable etoiles = []',
  '>variable jour = "samedi"',
  '>variable message = ""',
  '>calcul distance = ecart(2, 9)',
  '>texte "{message} {distance}"',
  '>bouton "Jouer"',
  '>quand l\'utilisateur clique sur "Jouer" :',
  '>>repeter 3 fois :',
  '>>>ajouter "★" à etoiles',
  '>>pour chaque e dans etoiles :',
  '>>>si e est egal a "" :',
  '>>>>passer au suivant',
  '>>>si e est egal a "stop" :',
  '>>>>arreter',
  '>>selon jour :',
  '>>>cas "samedi" ou "dimanche" :',
  '>>>>changer message par "Fermé"',
  '>>>cas "lundi" :',
  '>>>>changer message par "Ouvert l\'après-midi"',
  '>>>sinon :',
  '>>>>changer message par "Ouvert"',
);

describe('boucles et choix — l’analyse', () => {
  it('accepte tant que, repeter, arreter, passer au suivant et selon dans un événement ou une fonction', () => {
    expect(erreurs(JEU)).toEqual([]);
  });

  it('refuse arreter et passer au suivant hors d’une boucle', () => {
    expect(
      erreurs(programme('page "a" :', '>bouton "Go"', '>quand l\'utilisateur clique sur "Go" :', '>>arreter', '>>passer au suivant')),
    ).toEqual([
      '4 : « arreter » s\'écrit dans une boucle (pour chaque, tant que, repeter).',
      '5 : « passer au suivant » s\'écrit dans une boucle (pour chaque, tant que, repeter).',
    ]);
  });

  it('refuse tant que et repeter dans la page : la page affiche, l’événement calcule', () => {
    expect(erreurs(programme('page "a" :', '>repeter 3 fois :', '>>texte "x"'))[0]).toBe(
      '2 : « repeter » s\'écrit dans un événement ou une fonction : dans la page, « pour chaque » affiche une liste.',
    );
  });

  it('repeter attend un nombre', () => {
    expect(erreurs(programme('page "a" :', '>bouton "Go"', '>quand l\'utilisateur clique sur "Go" :', '>>repeter "trois" fois :', '>>>afficher "x"'))).toEqual([
      '4 : « repeter » attend un nombre de fois ; cette valeur est un texte.',
    ]);
  });

  it('avertit d’une boucle tant que dont la condition ne change jamais', () => {
    const source = programme('page "a" :', '>variable n = 0', '>bouton "Go"', '>quand l\'utilisateur clique sur "Go" :', '>>tant que n est inferieur a 3 :', '>>>afficher "x"');
    expect(compiler(source).diagnostics).toContainEqual({
      gravite: 'avertissement',
      message: 'cette boucle ne change jamais « n » : elle risque de ne jamais s\'arrêter.',
      ligne: 5,
    });
  });
});

describe('boucles et choix — ce que produit chaque cible', () => {

  it('site statique : le même JavaScript, et le HTML de départ calcule la fonction', () => {
    const fichiers = genererProjetStatique(compiler(JEU).application!, { nom: 'a', source: 'a.humalis' });
    expect(fichiers.get('fonctions.js')).toContain('  while (n < fin) {');
    expect(fichiers.get('index.html')).toContain('> 7</p>');
  });

  it('un champ placé dans une boucle a son propre état par copie (moteur)', async () => {
    const { genererProjetMoteur } = await import('../src/cibles/moteur/projet.js');
    const src = programme(
      'page "notes" :',
      '>titre "Notes"',
      '>variable items = ["A", "B"]',
      '>pour chaque item dans items :',
      '>>texte item',
      '>>champ "Note"',
      '>>bouton "Voir"',
      '>>quand l\'utilisateur clique sur "Voir" :',
      '>>>afficher champ "Note"',
    );
    const fichiers = genererProjetMoteur(compiler(src).application!, { nom: 'notes', source: 'notes.humalis' });
    const couche = fichiers.get('src/couches/notes.js')!;
    const avantChaque = couche.slice(0, couche.indexOf('chaque('));
    const dansChaque = couche.slice(couche.indexOf('chaque('));
    expect(avantChaque).not.toContain('const champNote = signal(');
    expect(dansChaque).toContain('const champNote = signal(');
    expect(couche).toContain('quandCliqueVoir(item.v, champNote)');

    /* Cas négatif : un champ hors boucle reste déclaré à la racine de la couche */
    const hors = programme('page "hors" :', '>titre "Hors"', '>champ "Nom"', '>pour chaque item dans ["A"] :', '>>texte item');
    const coucheHors = genererProjetMoteur(compiler(hors).application!, { nom: 'hors', source: 'hors.humalis' }).get('src/couches/hors.js')!;
    expect(coucheHors.slice(0, coucheHors.indexOf('chaque('))).toContain('const champNom = signal(');
  });
});
