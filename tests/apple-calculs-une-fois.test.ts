import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

/**
 * Sur Apple, un calcul est une propriété recalculée à chaque lecture. Lu dans le test d'un « dont », il était
 * recalculé pour chaque élément ; lue dans une boucle, la liste l'était pour chaque ligne (et chaque variante de
 * style). Avec quelques centaines de fiches, la page se figeait.
 */
const SOURCE = [
  'utiliser style "./site.css"',
  '',
  'page "recherche" dessinee pour 1440 par 900 :',
  '    variable series = [fiche avec titre "Alpha" et note 3, fiche avec titre "Beta" et note 5, fiche avec titre "Gamma" et note 1]',
  '    variable q = ""',
  '    calcul trouves = series dont titre contient q',
  '    calcul meilleur = premier de trouves',
  '    calcul autres = trouves dont titre est différent de meilleur.titre',
  '    calcul seuil = 2',
  '    calcul bonne = premier de series dont note est supérieur à seuil',
  '    calcul simples = series dont note est supérieur à 2',
  '    texte "{bonne.titre}"',
  '    colonne avec style "liste" :',
  '        pour chaque s dans autres :',
  '            texte s.titre avec style "ligne"',
  '',
].join('\n');

const CSS = '.liste .ligne{border-top:1px solid #ccc}.liste .ligne:first-child{border-top:0}';

const { application, diagnostics } = compiler(SOURCE);
const { fichiers } = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis', fichiersStyle: new Map([['./site.css', CSS]]) });
const page = fichiers.get('Essai/Pages/PageRecherche.swift')!;

describe('un calcul lu une seule fois', () => {
  it('compile', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });

  it('un calcul lu dans le test d’un « dont » est lu une fois, avant le filtre', () => {
    expect(page).toMatch(/var autres: .*\.filter \{ \[meilleur = meilleur\] in /);
  });

  it('de même dans « premier de … dont »', () => {
    expect(page).toMatch(/var bonne: .*\.first \{ \[seuil = seuil\] in /);
  });

  it('un test qui ne lit aucun calcul reste tel quel', () => {
    expect(page).toMatch(/var simples: .*\.filter \{ \(\$0\.note > 2\) \}/);
    // Une variable d'état se lit sans calcul : elle n'est pas capturée.
    expect(page).not.toMatch(/\[q = q\]/);
  });

  it('une boucle lit sa liste une fois : le rang de chaque ligne vient du total calculé avant', () => {
    expect(page).toContain('ForEach(enumererHumalis(autres, boucle: 1), id: \\.cle)');
    expect(page).toMatch(/\{ indexS, s, totalS, cleS in/);
    expect(page).toContain('rangHumalis(indexS, totalS,');
    // Le numéro de la boucle est le même pour le Mac et l'iPhone : leur code reste comparable.
    expect(new Set([...page.matchAll(/boucle: (\d+)/g)].map((m) => m[1])).size).toBe(1);
    expect(page).not.toContain('autres.count, StylesDessines');
  });

  it('la bibliothèque a enumererHumalis', () => {
    const tout = [...fichiers.values()].join('\n');
    expect(tout).toMatch(/func enumererHumalis<C: Collection>\(_ c: C, boucle: Int, .*\) -> \[\(offset: Int, element: C\.Element, total: Int, cle: String\)\]/);
  });
});
