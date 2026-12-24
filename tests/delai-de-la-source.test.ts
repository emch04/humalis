import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

/** « delai 5 secondes » : le même temps partout. Sur Windows, il était lu en millisecondes : chaque appel échouait aussitôt. */
describe('le délai d’une source', () => {
  const application = compiler(programme('source "api" :', '>adresse "https://api.exemple.fr"', '>delai 5 secondes', '', 'page "a" :', '>titre "A"', '>variable v = rien', '>quand la page se charge :', '>>envoyer requete vers "x" de la source "api" dans v')).application!;
  const lire = (fichiers: Map<string, unknown>, nom: string) => String([...fichiers].find(([c]) => c.endsWith(`/${nom}`))![1]);
  const options = { nom: 'Essai', source: 'a.humalis' } as never;
  it.each([
    ['Windows', () => lire(genererProjetWindows(application, options).fichiers, 'Sources.cs'), /Delai: 5000\b/],
    ['Apple', () => lire(genererProjetApple(application, options).fichiers, 'Sources.swift'), /delai: 5000\b/],
    ['Android', () => lire(genererProjetAndroid(application, options).fichiers, 'Sources.kt'), /delai = 5000\b/],
  ])('%s : cinq mille millisecondes', (_, ecrire, attendu) => expect(ecrire()).toMatch(attendu));
});
