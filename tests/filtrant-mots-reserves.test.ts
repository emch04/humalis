import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme, erreurs, analyse } from './analyse/aide.js';

/**
 * Les noms après « filtrant par » sont ceux de l'API (« ?page=2 », « ?date=… ») : un mot réservé du langage y est un nom
 * comme un autre. Avant, « filtrant par page = 2 » était refusé (« page est un mot réservé du langage »).
 */
const PROGRAMME = (filtre: string) => programme(
  'source "centrale" :',
  '>adresse "https://centrale.example.com"',
  '>donnee Execution :',
  '>>id : texte',
  '>route "agents" :',
  '>>lire une liste de Execution',
  'page "essai" :',
  '>variable lus = []',
  '>variable n = 2',
  '>titre "Essai"',
  '>quand la page se charge :',
  `>>envoyer requete vers "agents" de la source "centrale" filtrant par ${filtre} dans lus`,
);
const RESERVES = 'page = n et date = "2026-12-18" et mode = "court" et serveur = "s1" et fichier = "a.txt" et titre = "x"';

describe('filtrant par : les noms de l’API, mots réservés compris', () => {
  it('l’analyse accepte page, date, mode, serveur, fichier, titre', () => {
    expect(erreurs(PROGRAMME(RESERVES))).toEqual([]);
  });

  it('le web envoie chaque paramètre sous son nom', () => {
    const page = String(genererProjetMoteur(compiler(PROGRAMME(RESERVES)).application, { nom: 'e', adresse: 'http://localhost', source: 'a' }).get('src/couches/essai.js'));
    expect(page).toContain("filtres: { page: n.v, date: '2026-12-18', mode: 'court', serveur: 's1', fichier: 'a.txt', titre: 'x' }");
  });

  it('Apple, Android et Windows aussi', () => {
    const app = compiler(PROGRAMME(RESERVES)).application;
    const options = { nom: 'e', source: 'e.humalis', adresse: 'https://e.exemple.org' };
    const tout = (f: Map<string, unknown>) => [...f.values()].filter((v): v is string => typeof v === 'string').join('\n');
    for (const code of [tout(genererProjetApple(app, options).fichiers), tout(genererProjetAndroid(app, options as never).fichiers), tout(genererProjetWindows(app, options as never).fichiers)]) {
      for (const nom of ['page', 'date', 'mode', 'serveur', 'fichier', 'titre']) expect(code).toMatch(new RegExp(`"${nom}"\\)?\\s*(:|to|,)`));
    }
  });

  it('un nom manquant reste refusé avec la ligne', () => {
    expect(() => analyse(PROGRAMME('= 2'))).toThrow(/Ligne 12 : il manque le nom du paramètre/);
  });
});
