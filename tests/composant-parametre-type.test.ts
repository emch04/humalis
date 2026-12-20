import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { erreurs, programme } from './analyse/aide.js';

const COMP_VALIDE = programme(
  'composant "Compteur" :',
  '>parametre total (nombre)',
  '>texte "{total}"',
  'page "accueil" :',
  '>variable n = 42',
  '>titre "Essai"',
  '>Compteur avec total n',
);

const COMP_MAUVAIS_TYPE = programme(
  'composant "Compteur" :',
  '>parametre total (nombre)',
  '>texte "{total}"',
  'page "accueil" :',
  '>titre "Essai"',
  '>Compteur avec total "quarante-deux"',
);

const options = { nom: 'e', source: 'e.humalis', adresse: 'https://e.exemple.org' };

describe('lié au 25 : parametre total (nombre) dans un composant', () => {
  it('accepte le paramètre typé et compile sur le web, Apple, Android et Windows', () => {
    expect(erreurs(COMP_VALIDE)).toEqual([]);
    const app = compiler(COMP_VALIDE).application;
    expect(genererProjetMoteur(app, options).size).toBeGreaterThan(0);
    expect(genererProjetApple(app, options).fichiers.size).toBeGreaterThan(0);
    expect(genererProjetAndroid(app, options as never).fichiers.size).toBeGreaterThan(0);
    expect(genererProjetWindows(app, options as never).fichiers.size).toBeGreaterThan(0);
  });

  it('contrôle le type reçu à l’usage du composant', () => {
    expect(erreurs(COMP_MAUVAIS_TYPE).join('\n')).toMatch(/attend un nombre pour « total »/);
  });

  it('le type déclaré sert aussi à la mise en forme du nombre dans le composant', () => {
    const code = programme(
      'composant "Montant" :',
      '>parametre total (nombre)',
      '>texte "{total} €"',
      'page "accueil" :',
      '>variable prix = 1234.5',
      '>titre "Essai"',
      '>Montant avec total prix',
    );
    expect(erreurs(code)).toEqual([]);
    const app = compiler(code).application;
    const comp = String(genererProjetMoteur(app, options).get('src/couches/composants.js') ?? [...genererProjetMoteur(app, options).values()].join('\n'));
    expect(comp).toContain('formaterNombre');
  });
});
