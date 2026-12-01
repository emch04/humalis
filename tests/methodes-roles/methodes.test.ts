import { describe, it, expect } from 'vitest';
import { programme, lancer, erreursDe, COMPTE } from './aide.js';

// Les méthodes des types (plan du 1er décembre 2026, tâches 2 et 3) : dépliées en fonctions, appelées avec un point.

const avec = (...lignes: string[]) => programme(...COMPTE, 'programme :', '>variable mien = compte avec titulaire "Camille" et solde 10', ...lignes.map((l) => `>${l}`));

describe('méthodes — le comportement', () => {
  it('une méthode qui change range la fiche changée dans la variable', () => {
    expect(lancer(avec('mien.deposer(5)', 'afficher mien.solde')).sortie).toBe('15\n');
  });

  it('une méthode lit les champs par leur nom', () => {
    expect(lancer(avec('afficher mien.description()')).sortie).toBe('Camille : 10\n');
  });

  it('une méthode appelle une méthode sœur sans point', () => {
    expect(lancer(avec('mien.doubler()', 'afficher mien.solde')).sortie).toBe('20\n');
  });

  it('une méthode qui change et rend : la valeur, et la fiche rangée', () => {
    expect(lancer(avec('variable ok = mien.retirer(4)', 'afficher ok', 'afficher mien.solde', 'variable non = mien.retirer(100)', 'afficher non', 'afficher mien.solde')).sortie).toBe('vrai\n6\nfaux\n6\n');
  });

  it('« ce compte » rend la fiche entière', () => {
    expect(lancer(avec('variable copie = mien.moi_meme()', 'afficher copie.titulaire')).sortie).toBe('Camille\n');
  });

  it('une méthode qui change, sur un élément de liste et sur un champ à deux niveaux', () => {
    const source = programme(
      ...COMPTE,
      'type banque :',
      '>nom : texte',
      '>principal : compte',
      '',
      'programme :',
      '>variable comptes = [compte avec titulaire "Camille" et solde 10, compte avec titulaire "Rey" et solde 3]',
      '>(element 2 de comptes).deposer(7)',
      '>afficher (element 2 de comptes).solde',
      '>variable b = banque avec nom "B" et principal (compte avec titulaire "Lou" et solde 1)',
      '>b.principal.deposer(4)',
      '>afficher b.principal.solde',
    );
    expect(lancer(source).sortie).toBe('10\n5\n');
  });

  it('une méthode d’un type à plusieurs formes lit les champs de chaque forme', () => {
    const source = programme(
      'type figure :',
      '>cercle avec rayon : nombre',
      '>rectangle avec largeur : nombre et hauteur : nombre',
      '',
      '>fonction aire rend nombre :',
      '>>selon cette figure :',
      '>>>cas cercle :',
      '>>>>rendre 3 * rayon * rayon',
      '>>>cas rectangle :',
      '>>>>rendre largeur * hauteur',
      '',
      'programme :',
      '>variable f = cercle avec rayon 2',
      '>afficher f.aire()',
      '>variable r = rectangle avec largeur 3 et hauteur 4',
      '>afficher r.aire()',
    );
    expect(lancer(source).sortie).toBe('12\n12\n');
  });
});

describe('méthodes — les refus', () => {
  it('un paramètre qui porte le nom d’un champ', () => {
    expect(erreursDe(programme('type compte :', '>solde : nombre', '', '>fonction fixer avec solde (nombre) :', '>>changer solde par 0', '', 'programme :', '>afficher 1'))[0]).toContain('« solde » est déjà un champ du type « compte »');
  });

  it('une variable locale qui porte le nom d’un champ', () => {
    expect(erreursDe(programme('type compte :', '>solde : nombre', '', '>fonction double rend nombre :', '>>variable solde = 2', '>>rendre solde', '', 'programme :', '>afficher 1'))[0]).toContain('« solde » est déjà un champ du type « compte »');
  });

  it('une méthode qui porte le nom d’un champ', () => {
    expect(erreursDe(programme('type compte :', '>solde : nombre', '', '>fonction solde rend nombre :', '>>rendre 1', '', 'programme :', '>afficher 1'))[0]).toContain('porte le nom d\'un champ du type « compte »');
  });

  it('deux méthodes du même nom', () => {
    expect(erreursDe(programme('type compte :', '>solde : nombre', '', '>fonction lire rend nombre :', '>>rendre 1', '', '>fonction lire rend nombre :', '>>rendre 2', '', 'programme :', '>afficher 1'))[0]).toContain('a deux méthodes « lire »');
  });

  it('un nom produit déjà pris par une fonction', () => {
    expect(erreursDe(programme('fonction compte__lire :', '>rendre 1', '', 'type compte :', '>solde : nombre', '', '>fonction lire rend nombre :', '>>rendre 2', '', 'programme :', '>afficher 1'))[0]).toContain('« compte__lire » est déjà pris');
  });

  it('une méthode qui ne rend rien et ne change rien', () => {
    expect(erreursDe(programme('type compte :', '>solde : nombre', '', '>fonction rien_du_tout :', '>>variable x = 1', '', 'programme :', '>afficher 1'))[0]).toContain('ne rend rien et ne change aucun champ');
  });

  it('« ajouter … a » un champ liste', () => {
    expect(erreursDe(programme('type compte :', '>historique : liste de nombres', '', '>fonction noter_depot avec montant (nombre) :', '>>ajouter montant a historique', '', 'programme :', '>afficher 1'))[0]).toContain('écrivez « changer historique par … »');
  });
});
