import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme, erreurs } from './analyse/aide.js';

/**
 * « date et heure "{demain} 00:00" a fuseau horaire » : la date mise dans le texte restait habillée en français
 * (« 19 décembre 2026 00:00 ») et l'exécution échouait. Dans « date et heure », une valeur s'écrit telle quelle : une date
 * garde AAAA-MM-JJ, un nombre n'a pas d'espace de milliers.
 */
const PROGRAMME = programme(
  'page "essai" :',
  '>calcul demain = aujourd\'hui plus 1 jour',
  '>calcul minuit = date et heure "{demain} 00:00" a fuseau horaire',
  '>variable annee = 2026',
  '>calcul nouvel_an = date et heure "{annee}-01-01 00:00" a "Europe/Paris"',
  '>titre "Essai"',
  '>texte "{minuit} {nouvel_an} {demain}"',
);

describe('date et heure : une valeur dans le texte s’écrit telle quelle', () => {
  it('l’analyse accepte le programme', () => {
    expect(erreurs(PROGRAMME)).toEqual([]);
  });

  it('le web : la date et le nombre ne sont pas habillés dans « date et heure », mais le restent dans la page', () => {
    const page = String(genererProjetMoteur(compiler(PROGRAMME).application, { nom: 'e', adresse: 'http://localhost', source: 'a' }).get('src/couches/essai.js'));
    expect(page).toContain('dateEtHeureHumalis(`${demain()} 00:00`');
    expect(page).toContain('dateEtHeureHumalis(`${annee.v}-01-01 00:00`');
    expect(page).toContain('formaterDate(demain())');
  });

  it('Apple, Android et Windows non plus', () => {
    const app = compiler(PROGRAMME).application;
    const options = { nom: 'e', source: 'e.humalis', adresse: 'https://e.exemple.org' };
    const tout = (f: Map<string, unknown>) => [...f.values()].filter((v): v is string => typeof v === 'string').join('\n');
    for (const code of [tout(genererProjetApple(app, options).fichiers), tout(genererProjetAndroid(app, options as never).fichiers), tout(genererProjetWindows(app, options as never).fichiers)]) {
      const lignes = code.split('\n').filter((l) => /dateEtHeureHumalis|DateEtHeure\(/.test(l) && /00:00/.test(l));
      expect(lignes.length).toBeGreaterThanOrEqual(2);
      for (const l of lignes) expect(l).not.toMatch(/formaterDate|FormaterDate|formaterNombre|FormaterNombre/);
    }
  });
});
