import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

/**
 * Les petites phrases demandées par une vraie application (une bibliothèque de mangas et de vidéos) :
 * chacune vérifiée sur le web, le site statique, le moteur de « humalis lancer », le bureau, Apple, Android et Windows.
 */
const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};
const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);
const tout = (fichiers: Map<string, string>) => [...fichiers.values()].join('\n');
const options = { nom: 'essai', source: 'essai.humalis' };
const natif = (produit: { fichiers: Map<string, string>; diagnostics: { gravite: string; message: string }[] }) => {
  expect(produit.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return tout(produit.fichiers);
};
const cibles = (source: string) => {
  const a = compile(source);
  return {
    web: tout(genererProjetWeb(a, { ...options, adresse: 'https://essai.test' })),
    statique: tout(genererProjetStatique(a, options)),
    moteur: tout(genererProjetMoteur(a, options)),
    bureau: tout(genererProjetDesktop(a, options)),
    apple: natif(genererProjetApple(a, options)),
    android: natif(genererProjetAndroid(a, options)),
    windows: natif(genererProjetWindows(a, options)),
  };
};

describe('« bouton "E" avec description "Ouvrir le profil" »', () => {
  const source = programme('page "accueil" :', '>titre "Accueil"', '>bouton "E" avec description "Ouvrir le profil"', '>quand l\'utilisateur clique sur "E" :', '>>afficher "Profil"');

  it('donne son nom au lecteur d’écran sur chaque cible, le texte restant visible', () => {
    const c = cibles(source);
    expect(c.web).toMatch(/<button type="button"[^>]*aria-label="Ouvrir le profil"[^>]*>E<\/button>/);
    expect(c.bureau).toMatch(/<button type="button"[^>]*aria-label="Ouvrir le profil"[^>]*>E<\/button>/);
    expect(c.statique).toMatch(/<button[^>]*aria-label="Ouvrir le profil"[^>]*>E<\/button>/);
    expect(c.statique).toContain("'aria-label': 'Ouvrir le profil'");
    expect(c.moteur).toContain('Ouvrir le profil');
    expect(c.apple).toContain('.accessibilityLabel(Text(verbatim: "Ouvrir le profil"))');
    expect(c.android).toContain('semantics { contentDescription = "Ouvrir le profil" }');
    expect(c.windows).toContain('nom: () => "Ouvrir le profil"');
    expect(c.windows).toContain('AutomationProperties.SetName(b, (nom ?? texte)())');
  });

  it('traduit la description dans chaque langue', () => {
    const c = cibles(programme('langues :', '>francais', '>anglais', '', 'page "accueil" :', '>titre "Accueil"', '>bouton "E" avec description "Ouvrir le profil" en anglais "Open the profile"'));
    expect(c.web).toContain('Open the profile');
    expect(c.apple).toContain('"en": "Open the profile"');
    expect(c.android).toContain('"en" to "Open the profile"');
    expect(c.windows).toContain('("en", "Open the profile")');
  });

  it('ne vaut pas pour un titre', () => {
    expect(erreurs(programme('page "accueil" :', '>titre "Accueil" avec description "x"')).join('\n')).toContain('« description » se règle seulement sur');
  });
});
