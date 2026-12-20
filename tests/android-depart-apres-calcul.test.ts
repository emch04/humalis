import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { programme } from './analyse/aide.js';

/**
 * Défaut 79 : « case a cocher "Allumée" avec valeur copie_r.actif », avec « calcul copie_r = reglages » plus haut. Sur
 * Android, la valeur de départ du champ était pourtant écrite avant la fonction locale du calcul : Kotlin refusait
 * (« Unresolved reference 'copieR' »). Les valeurs de départ viennent maintenant après les calculs.
 */
const SOURCE = programme('type reglage :', '>actif : booleen', '>duree : nombre', '',
  'composant "Reglages" :', '>parametre reglages', '>calcul copie_r = reglages', '>case a cocher "Allumée" avec valeur copie_r.actif', '>champ nombre "Durée" avec valeur copie_r.duree', '>texte "{champ "Durée"}"', '',
  'page "accueil" :', '>variable r = reglage avec actif vrai et duree 3', '>titre "Réglages"', '>Reglages avec reglages r');

describe('Android : la valeur de départ d’un champ lit un calcul du composant', () => {
  const r = compiler(SOURCE);
  const kt = [...genererProjetAndroid(r.application!, { nom: 'Essai', source: 'a.humalis' } as never).fichiers].filter(([n]) => /Reglages\.kt$/.test(n)).map(([, c]) => String(c)).join('\n');
  it('compile', () => expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]));
  it('la fonction du calcul est déclarée avant les valeurs de départ qui la lisent', () => {
    const calcul = kt.indexOf('fun copieR(): Any?');
    expect(calcul).toBeGreaterThan(0);
    for (const depart of [...kt.matchAll(/val (champ\w+Depart) = /g)].map((m) => m.index!)) expect(calcul).toBeLessThan(depart);
  });
  it('les champs eux-mêmes restent déclarés avant les calculs (un calcul peut les lire)', () => {
    expect(kt.indexOf('var champDuree by remember')).toBeLessThan(kt.indexOf('fun copieR(): Any?'));
  });
});
