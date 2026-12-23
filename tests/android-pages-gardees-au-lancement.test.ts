/** « preparer » démarre au lancement, quoi que l'application pose autour de sa première page. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { programme } from './analyse/aide.js';

const activite = (...avant: string[]) => {
  const r = compiler(programme('source "api" :', '>adresse "https://api.exemple.fr"', '>session astratra', '', "pages gardees sur l'appareil :", '>preparer "accueil"', '', ...avant,
    'page "accueil" :', '>titre "A"', '>variable lignes = []', '>quand la page se charge :', '>>envoyer requete vers "clients" de la source "api" dans lignes', '>texte "{lignes}"'));
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} ${d.message}`)).toEqual([]);
  const { fichiers } = genererProjetAndroid(pourLaCible(r.application!, 'android'), { nom: 'Essai', source: 'a.humalis' } as never);
  return String([...(fichiers as Map<string, unknown>)].find(([n]) => n.endsWith('MainActivity.kt'))![1]);
};
const DEMARRE = 'LecturesGardees.demarrer(Preparations.pages, Preparations::reperes)';

describe('les pages préparées démarrent au lancement, sur Android', () => {
  it('seules', () => expect(activite()).toContain(DEMARRE));
  it('avec une ouverture', () => expect(activite('ouverture pendant 1 seconde :', '>texte "Bonjour"', '')).toContain(DEMARRE));
  it('avec « vibration legere au toucher »', () => expect(activite('vibration legere au toucher', '')).toContain(DEMARRE));
});
