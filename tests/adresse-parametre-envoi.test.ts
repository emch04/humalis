import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { erreurs, programme } from './analyse/aide.js';

const CODE = programme(
  'source "centrale" :',
  '>adresse "https://centrale.example.com"',
  '>donnee envoi :',
  '>>texte : texte',
  '>route "v1/envoi" :',
  '>>creer envoi',
  'page "essai" :',
  '>variable repere = "a b/c"',
  '>titre "Essai"',
  '>quand la page se charge :',
  '>>envoyer requete vers "v1/envoi?cle={repere}" de la source "centrale" avec texte = "x"',
);

const options = { nom: 'e', source: 'e.humalis', adresse: 'https://e.exemple.org' };
const tout = (f: Map<string, unknown>) => [...f.values()].filter((v): v is string => typeof v === 'string').join('\n');

describe('défaut 56 : un paramètre après « ? » dans l’adresse d’un envoi', () => {
  it('trouve la route v1/envoi à l’analyse', () => {
    expect(erreurs(CODE)).toEqual([]);
  });

  it('Web : l’adresse est construite avec adresseAvec et encode la valeur', () => {
    const app = compiler(CODE).application;
    const page = String(genererProjetMoteur(app, options).get('src/couches/essai.js'));
    expect(page).toContain("adresseAvec(['v1/envoi?cle=', ''], repere.v)");
  });

  it('Apple, Android et Windows : compilent et encodent le paramètre', () => {
    const app = compiler(CODE).application;
    expect(tout(genererProjetApple(app, options).fichiers)).toContain('"v1/envoi?cle="');
    expect(tout(genererProjetAndroid(app, options as never).fichiers)).toContain('"v1/envoi?cle="');
    expect(tout(genererProjetWindows(app, options as never).fichiers)).toContain('"v1/envoi?cle="');
  });

  it('une adresse avec un paramètre et un segment dynamique reste vérifiée', () => {
    const code = programme(
      'source "centrale" :',
      '>adresse "https://centrale.example.com"',
      '>donnee envoi :',
      '>>texte : texte',
      '>route "v1/inconnue" :',
      '>>creer envoi',
      'page "essai" :',
      '>variable repere = "a"',
      '>titre "Essai"',
      '>quand la page se charge :',
      '>>envoyer requete vers "v1/envoi?cle={repere}" de la source "centrale" avec texte = "x"',
    );
    expect(erreurs(code).join('\n')).toContain('aucune route');
  });
});
