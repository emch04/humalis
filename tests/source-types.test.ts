import { describe, expect, it } from 'vitest';
import { erreurs, programme } from './analyse/aide.js';

/** Une donnée d'une source est un type de fonction : seule, en liste, ou « ou rien ». */
const SOURCE = (adresse = 'https://api.exemple.org') => ['source "api" :', `>adresse "${adresse}"`, '>donnee mission :', '>>id : texte', '>>etatCourant : texte', '>route "missions" :', '>>lire une liste de mission', '>>creer mission', ''];
const FONCTIONS = [
  'fonction resume avec travail (mission) rend texte :', '>rendre travail.etatCourant', '',
  'fonction premiere avec travaux (liste de missions) rend mission ou rien :', '>si nombre de travaux est 0 :', '>>rendre rien', '>rendre element 1 de travaux', '',
];
const PAGE = ['page "accueil" :', '>variable missions_lues = []', '>titre "A"', '>quand la page se charge :', '>>envoyer requete vers "missions" de la source "api" dans missions_lues', '>pour chaque m dans missions_lues :', '>>texte resume(m)'];
const COMPLET = () => programme(...SOURCE(), ...FONCTIONS, ...PAGE);

describe('une donnée d’une source comme type de fonction', () => {
  it('se lit champ par champ, en liste, et avec « ou rien »', () => {
    expect(erreurs(COMPLET())).toEqual([]);
  });
  it('un champ qui n’existe pas, ou une autre sorte de valeur, est refusé', () => {
    expect(erreurs(programme(...SOURCE(), 'fonction f avec travail (mission) rend texte :', '>rendre travail.etatt', '', 'page "a" :', '>titre "A"')).join('\n')).toMatch(/« etatt » n'existe pas dans la donnée « mission »/);
    expect(erreurs(programme(...SOURCE(), ...FONCTIONS, 'page "a" :', '>titre "A"', '>texte resume("x")')).join('\n')).toMatch(/resume/);
  });
  it('un nom que personne ne déclare reste refusé, et la liste des types montre les données', () => {
    expect(erreurs(programme(...SOURCE(), 'fonction f avec travail (misson) rend texte :', '>rendre "x"', '', 'page "a" :', '>titre "A"')).join('\n')).toMatch(/« misson » n'existe pas.*mission/);
  });
  it('un type déclaré garde son nom, même si une source a une donnée pareille', () => {
    expect(erreurs(programme(...SOURCE(), 'type mission :', '>lieu : texte', '', 'fonction f avec travail (mission) rend texte :', '>rendre travail.lieu', '', 'page "a" :', '>titre "A"'))).toEqual([]);
  });
});
