import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { programme, erreurs } from './analyse/aide.js';

const OPTIONS = { nom: 'b', adresse: 'https://b.cd', source: 'b.humalis' };

// Les défauts relevés en écrivant Boutique Démo et le site (humalis-notes, 2026-10-30-defauts-trouves), repris le 10 novembre.
describe('défauts repris le 10 novembre', () => {
  it('une date saisie dans un « champ date » puis copiée dans une fiche garde son format', () => {
    const source = programme(
      'page "p" :',
      '>titre "P"',
      '>variable inscrits = []',
      '>formulaire "f" :',
      '>>champ "Nom"',
      '>>champ date "Naissance"',
      '>>bouton "Ok"',
      '>quand le formulaire "f" est soumis :',
      '>>ajouter fiche avec jour champ "Naissance" et nom champ "Nom" à inscrits',
      '>pour chaque x dans inscrits :',
      '>>texte "{x.jour}, {x.nom}"',
    );
    expect(erreurs(source)).toEqual([]);
    const moteur = [...genererProjetMoteur(compiler(source).application!, OPTIONS).values()].join('\n');
    expect(moteur).toContain('formaterDate(x.v.jour)');
    expect(moteur).not.toContain('formaterDate(x.v.nom)');
    const apple = [...genererProjetApple(compiler(source).application!, OPTIONS).fichiers.values()].join('\n');
    expect(apple).toContain('formaterDate(x.jour)');
  });

  it('deux champs de même libellé, l’un dans « si », l’autre dans « sinon », ne sont pas des doublons', () => {
    const source = programme(
      'page "p" :',
      '>titre "P"',
      '>variable ouvert = faux',
      '>formulaire "f" :',
      '>>si ouvert est vrai :',
      '>>>champ "Nom"',
      '>>sinon :',
      '>>>champ "Nom"',
      '>>bouton "Envoyer"',
      '>quand le formulaire "f" est soumis :',
      '>>afficher "Fait"',
    );
    expect(compiler(source).diagnostics.map((d) => d.message)).toEqual([]);
    // Après le « si », un même libellé redevient un doublon ; dans une même branche aussi.
    const apres = programme('page "p" :', '>titre "P"', '>variable ouvert = faux', '>formulaire "f" :', '>>si ouvert est vrai :', '>>>champ "Nom"', '>>sinon :', '>>>champ "Nom"', '>>champ "Nom"', '>>bouton "Envoyer"');
    expect(compiler(apres).diagnostics.map((d) => d.message).join('\n')).toMatch(/deux champs du même formulaire portent « Nom »/);
    const meme = programme('page "p" :', '>titre "P"', '>variable ouvert = faux', '>formulaire "f" :', '>>si ouvert est vrai :', '>>>champ "Nom"', '>>>champ "Nom"', '>>bouton "Envoyer"');
    expect(compiler(meme).diagnostics.map((d) => d.message).join('\n')).toMatch(/deux champs du même formulaire portent « Nom »/);
  });

  it('« arrondi de (moyenne de …) a 0 chiffres » est accepté (déjà corrigé, gardé par ce test)', () => {
    const source = programme('page "p" :', '>variable notes = [12, 15]', '>calcul m = arrondi de (moyenne de notes) a 0 chiffres', '>titre "P"', '>texte "{m}"');
    expect(erreurs(source)).toEqual([]);
    expect(JSON.stringify(compiler(source).application!.ecrans[0])).toContain('"chiffres":0');
  });

});
