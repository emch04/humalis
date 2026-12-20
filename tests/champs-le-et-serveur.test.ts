import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { analyse, erreurs, programme } from './analyse/aide.js';

const sourceAvecChamp = (nomChamp: string) => programme(
  'source "centrale" :',
  '>adresse "https://centrale.example.com"',
  '>donnee mesure :',
  `>>${nomChamp} : texte`,
  '>route "mesures" :',
  '>>lire une liste de mesure',
  'page "essai" :',
  '>variable mesures = []',
  '>variable dernier = ""',
  '>titre "Essai"',
  '>quand la page se charge :',
  '>>envoyer requete vers "mesures" de la source "centrale" dans mesures',
  '>>si nombre de mesures est superieur a 0 :',
  `>>>changer dernier par (element 1 de mesures).${nomChamp}`,
  '>pour chaque m dans mesures :',
  `>>texte m.${nomChamp}`,
  '>texte dernier',
);

describe('défaut 5 : un champ nommé « le » dans une donnée', () => {
  it('est accepté à l’analyse et compilé sur le web, Apple, Android et Windows', () => {
    const code = sourceAvecChamp('le');
    expect(erreurs(code)).toEqual([]);
    const app = compiler(code).application;
    const options = { nom: 'e', source: 'e.humalis', adresse: 'https://e.exemple.org' };
    const pageWeb = String(genererProjetMoteur(app, options).get('src/couches/essai.js'));
    expect(pageWeb).toContain('.le');
    expect(genererProjetApple(app, options).fichiers.size).toBeGreaterThan(0);
    expect(genererProjetAndroid(app, options as never).fichiers.size).toBeGreaterThan(0);
    expect(genererProjetWindows(app, options as never).fichiers.size).toBeGreaterThan(0);
  });

  it('« m.le » suivi d’une condition garde le bon champ', () => {
    const code = programme(
      'source "centrale" :',
      '>adresse "https://centrale.example.com"',
      '>donnee mesure :',
      '>>le : texte',
      '>route "mesures" :',
      '>>lire une liste de mesure',
      'page "essai" :',
      '>variable mesures = []',
      '>variable ok = faux',
      '>titre "Essai"',
      '>pour chaque m dans mesures :',
      '>>si m.le est egal a "2026-01-01" :',
      '>>>texte "oui"',
      '>texte ok',
    );
    expect(erreurs(code)).toEqual([]);
  });

  it('« le » reste un petit mot ignoré pour une variable', () => {
    const code = programme(
      'page "essai" :',
      '>variable le = "x"',
      '>texte "ok"',
    );
    expect(() => analyse(code)).toThrow(/« le » est un petit mot ignoré par Humalis/);
  });
});

describe('défaut 6 : un champ nommé « serveur » dans une donnée', () => {
  it('est accepté à l’analyse et compilé sur le web, Apple, Android et Windows', () => {
    const code = sourceAvecChamp('serveur');
    expect(erreurs(code)).toEqual([]);
    const app = compiler(code).application;
    const options = { nom: 'e', source: 'e.humalis', adresse: 'https://e.exemple.org' };
    const pageWeb = String(genererProjetMoteur(app, options).get('src/couches/essai.js'));
    expect(pageWeb).toContain('.serveur');
    expect(genererProjetApple(app, options).fichiers.size).toBeGreaterThan(0);
    expect(genererProjetAndroid(app, options as never).fichiers.size).toBeGreaterThan(0);
    expect(genererProjetWindows(app, options as never).fichiers.size).toBeGreaterThan(0);
  });

  it('le bloc « serveur "…" : » continue de fonctionner', () => {
    const code = programme(
      'serveur "api" :',
      '>donnee mesure :',
      '>>serveur : texte',
      '>route "mesures" :',
      '>>tout le monde peut lire mesure',
      'page "essai" :',
      '>titre "Essai"',
    );
    expect(erreurs(code)).toEqual([]);
  });

  it('« serveur » reste un mot réservé pour une variable', () => {
    const code = programme(
      'page "essai" :',
      '>variable serveur = "x"',
      '>texte "ok"',
    );
    expect(() => analyse(code)).toThrow(/« serveur » est un mot réservé du langage/);
  });
});
