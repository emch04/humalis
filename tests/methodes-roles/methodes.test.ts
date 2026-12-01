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
    const oui = (nom: string) => [`si ${nom} :`, `>afficher "oui"`, 'sinon :', '>afficher "non"'];
    expect(lancer(avec('variable ok = mien.retirer(4)', ...oui('ok'), 'afficher mien.solde', 'variable refus = mien.retirer(100)', ...oui('refus'), 'afficher mien.solde')).sortie).toBe('oui\n6\nnon\n6\n');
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
      '>variable deuxieme = element 2 de comptes',
      '>afficher deuxieme.solde',
      '>variable b = banque avec nom "B" et principal (compte avec titulaire "Lou" et solde 1)',
      '>b.principal.deposer(4)',
      '>afficher b.principal.solde',
    );
    expect(lancer(source).sortie).toBe('10\n5\n');
  });

  it('un mot entre guillemets, dans les accolades d’un texte, n’est pas pris pour un champ', () => {
    const source = programme('type compte :', '>titulaire : texte', '>solde : nombre', '', '>fonction etiquette rend texte :', '>>rendre "{remplacer "solde" par "reste" dans titulaire} ({solde})"', '', 'programme :', '>variable mien = compte avec titulaire "solde de Camille" et solde 4', '>afficher mien.etiquette()');
    expect(lancer(source).sortie).toBe('reste de Camille (4)\n');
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

  it('un nom produit qui ressemble à une fonction écrite (compte_lire s\'écrit compteLire en JavaScript)', () => {
    expect(erreursDe(programme('fonction compte_lire :', '>rendre 1', '', 'type compte :', '>solde : nombre', '', '>fonction lire rend nombre :', '>>rendre 2', '', 'programme :', '>afficher 1'))[0]).toContain('« compte_lire » est trop proche');
  });

  it('une méthode qui ne rend rien et ne change rien', () => {
    expect(erreursDe(programme('type compte :', '>solde : nombre', '', '>fonction rien_du_tout :', '>>variable x = 1', '', 'programme :', '>afficher 1'))[0]).toContain('ne rend rien et ne change aucun champ');
  });

  it('« ajouter … a » un champ liste', () => {
    expect(erreursDe(programme('type compte :', '>historique : liste de nombres', '', '>fonction noter_depot avec montant (nombre) :', '>>ajouter montant a historique', '', 'programme :', '>afficher 1'))[0]).toContain('écrivez « changer historique par … »');
  });
});

describe('appels de méthodes — les refus', () => {
  const avec = (...lignes: string[]) => erreursDe(programme(...COMPTE, 'programme :', '>variable mien = compte avec titulaire "Camille" et solde 10', ...lignes.map((l) => `>${l}`)));

  it('une méthode inconnue, avec une suggestion', () => {
    expect(avec('mien.deposr(5)')[0]).toContain('le type « compte » n\'a pas de méthode « deposr »');
    expect(avec('mien.deposr(5)')[0]).toContain('deposer');
  });

  it('une méthode qui change, appelée sur une valeur de passage', () => {
    expect(avec('(compte avec titulaire "Lou" et solde 1).deposer(5)')[0]).toContain('elle s\'appelle sur une variable, un champ');
  });

  it('une méthode qui change et rend, appelée au milieu d’un calcul', () => {
    expect(avec('afficher 1 + mien.retirer(2)')[0]).toContain('rangez d\'abord le résultat dans une variable');
  });

  it('une méthode qui change sans rendre, employée comme valeur', () => {
    expect(avec('variable x = mien.deposer(2)')[0]).toContain('s\'appelle seule sur une ligne');
  });

  it('une méthode sur une valeur dont on ne connaît pas le type', () => {
    expect(erreursDe(programme(...COMPTE, 'fonction verser avec c et m :', '>rendre c.description()', '', 'programme :', '>afficher 1'))[0]).toContain('écrivez son type');
  });

  it('une méthode qui rend sans rien changer, seule sur une ligne', () => {
    expect(avec('mien.description()')[0]).toContain('rend une valeur sans rien changer');
  });

  it('un calcul ne peut pas appeler une méthode qui change', () => {
    expect(avec('calcul ok = mien.retirer(1)')[0]).toContain('un calcul se recalcule seul');
  });
});
