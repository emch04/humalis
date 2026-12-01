import { describe, it, expect } from 'vitest';
import { programme, lancer, erreursDe } from './methodes-roles/aide.js';

// Les types génériques (groupe A, validé par le responsable le 1er décembre 2026) : « type boite de quelque chose : »,
// « type paire de quelque chose et autre chose : », et leur emploi « boite de nombres », « paire de nombres et textes ».

const BOITE = [
  'type boite de quelque chose :',
  '>contenu : quelque chose',
  '>etiquette : texte',
  '',
  '>fonction ouvrir rend quelque chose :',
  '>>rendre contenu',
  '',
  'fonction lire_nombre avec b (boite de nombres) rend nombre :',
  '>rendre b.contenu',
  '',
];

describe('les types génériques — le comportement', () => {
  it('une boite de nombres, lue par une fonction et par une méthode', () => {
    const source = programme(...BOITE, 'programme :', '>variable b = boite avec contenu 3 et etiquette "trois"', '>afficher lire_nombre(b)', '>afficher b.ouvrir() + 1', '>variable t = boite avec contenu "mot" et etiquette "texte"', '>afficher t.ouvrir()');
    expect(lancer(source).sortie).toBe('3\n4\nmot\n');
  });

  it('une paire de deux sortes', () => {
    const source = programme('type paire de quelque chose et autre chose :', '>premier : quelque chose', '>second : autre chose', '', 'fonction decrire avec p (paire de nombres et textes) rend texte :', '>rendre "{p.premier} {p.second}"', '', 'programme :', '>afficher decrire(paire avec premier 2 et second "chats")');
    expect(lancer(source).sortie).toBe('2 chats\n');
  });

  it('un type générique à plusieurs formes, lu avec « selon »', () => {
    const source = programme(
      'type resultat de quelque chose :',
      '>reussi avec valeur : quelque chose',
      '>echoue avec raison : texte',
      '',
      'fonction moitie avec n (nombre) rend resultat de nombres :',
      '>si reste de n par 2 est egal a 0 :',
      '>>rendre reussi avec valeur n / 2',
      '>rendre echoue avec raison "impair"',
      '',
      'fonction dire avec r (resultat de nombres) rend texte :',
      '>selon r :',
      '>>cas reussi :',
      '>>>rendre "{r.valeur + 1}"',
      '>>cas echoue :',
      '>>>rendre r.raison',
      '',
      'programme :',
      '>afficher dire(moitie(8))',
      '>afficher dire(moitie(7))',
    );
    expect(lancer(source).sortie).toBe('5\nimpair\n');
  });

  it('une liste de boites, et une boite de liste', () => {
    const source = programme(...BOITE, 'programme :', '>variable bs (liste de boites de nombres) = [boite avec contenu 1 et etiquette "a1", boite avec contenu 2 et etiquette "a2"]', '>afficher somme de (transformer bs avec lire_nombre)', '>variable l = boite avec contenu [1, 2, 3] et etiquette "liste"', '>afficher nombre de l.contenu');
    expect(lancer(source).sortie).toBe('3\n3\n');
  });
});

describe('les types génériques — les refus', () => {
  it('une boite de textes donnée là où l’on attend une boite de nombres', () => {
    expect(erreursDe(programme(...BOITE, 'programme :', '>afficher lire_nombre(boite avec contenu "x" et etiquette "y")'))[0]).toContain('boite de nombres');
  });

  it('le résultat d’une méthode générique garde la sorte reçue', () => {
    expect(erreursDe(programme(...BOITE, 'programme :', '>variable b = boite avec contenu 3 et etiquette "trois"', '>variable t (texte) = b.ouvrir()'))[0]).toContain('« t » est un texte');
  });

  it('une même sorte reçoit deux valeurs de sortes différentes', () => {
    expect(erreursDe(programme('type double de quelque chose :', '>gauche : quelque chose', '>droite : quelque chose', '', 'programme :', '>variable d = double avec gauche 1 et droite "x"', '>afficher 1'))[0]).toContain('« quelque chose » reçoit');
  });

  it('le nombre de sortes ne correspond pas', () => {
    expect(erreursDe(programme(...BOITE, 'fonction f avec b (boite de nombres et textes) rend nombre :', '>rendre 1', '', 'programme :', '>afficher 1'))[0]).toContain('le type « boite » a 1 sorte');
  });

  it('des sortes données à un type qui n’en a pas', () => {
    expect(erreursDe(programme('type point :', '>x : nombre', '', 'fonction f avec p (point de nombres) rend nombre :', '>rendre 1', '', 'programme :', '>afficher 1'))[0]).toContain('le type « point » n\'a pas de sorte');
  });

  it('un champ emploie une sorte que le type ne déclare pas', () => {
    expect(erreursDe(programme('type boite :', '>contenu : quelque chose', '', 'programme :', '>afficher 1'))[0]).toContain('écrivez « type boite de quelque chose : »');
  });
});
