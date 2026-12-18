import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

/** « confirmer … avec oui "Refuser" et non "Garder" » : la question passait en anglais, pas ses deux boutons. */
const SOURCE = (traductions: string[]) => programme('langues : francais, anglais', '', 'traductions anglais :', ...traductions, '',
  'page "accueil" :', '>titre "Essai" en anglais "Test"', '>bouton "Effacer" en anglais "Delete"', '>quand l\'utilisateur clique sur "Effacer" :',
  '>>confirmer "Tout effacer ?" en anglais "Delete everything?" avec oui "Refuser" et non "Garder" :', '>>>afficher "fait" en anglais "done"',
  '>bouton "Simple" en anglais "Simple"', '>quand l\'utilisateur clique sur "Simple" :', '>>confirmer "Sûr ?" en anglais "Sure?" :', '>>>afficher "oui" en anglais "yes"');
const options = { nom: 'Essai', source: 'a.humalis' };
const tout = (fichiers: Map<string, unknown>, motif: RegExp) => [...fichiers].filter(([n]) => motif.test(n)).map(([, c]) => String(c)).join('\n');
afterEach(() => { vi.unstubAllGlobals(); });

describe('les boutons de « confirmer » dans la langue de la personne', () => {
  const r = compiler(SOURCE(['>"Refuser" : "Decline"', '>"Garder" : "Keep"']));
  it('compile, sans avertissement de traduction ni entrée du bloc « inutile »', () => {
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    expect(r.diagnostics.map((d) => d.message).filter((m) => /Refuser|Garder|ne sert/.test(m))).toEqual([]);
  });
  it('web : les mots du bloc, et « Oui » et « Non » de Humalis', () => {
    const web = tout(genererProjetMoteur(r.application!, { nom: 'essai', adresse: 'http://localhost', source: 'a.humalis' }), /couches\/accueil\.js$/);
    expect(web).toContain("{ oui: t({ fr: 'Refuser', en: 'Decline' }), non: t({ fr: 'Garder', en: 'Keep' }) }");
    expect(web).toContain("{ oui: t({ fr: 'Oui', en: 'Yes' }), non: t({ fr: 'Non', en: 'No' }) }");
  });
  it('Apple, Android et Windows', () => {
    expect(tout(genererProjetApple(r.application as never, options).fichiers, /PageAccueil\.swift$/)).toMatch(/oui: t\(\["fr": "Refuser", "en": "Decline"\]\), non: t\(\["fr": "Garder", "en": "Keep"\]\)/);
    expect(tout(genererProjetAndroid(r.application as never, options).fichiers, /PageAccueil\.kt$/)).toMatch(/confirmer\([^\n]*Decline[^\n]*Keep/);
    expect(tout(genererProjetWindows(r.application as never, options).fichiers, /PageAccueil\.cs$/)).toMatch(/Confirmer\([^\n]*Decline[^\n]*Keep/);
  });
  it('une version manquante est dite', () => {
    const sans = compiler(SOURCE(['>"Refuser" : "Decline"']));
    expect(sans.diagnostics.map((d) => d.message).filter((m) => m.includes('confirmer'))).toEqual(['le bouton « Garder » de « confirmer » n\'a pas de version anglaise : ajoutez-le au bloc « traductions anglais ».']);
  });
});
