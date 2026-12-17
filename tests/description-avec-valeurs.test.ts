import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * « bouton "OK" avec description "Redémarrer {nom}" » : le lecteur d'écran entendait les accolades. Une description
 * remplace ses valeurs comme un texte, partout où elle s'écrit.
 */
const ELEMENTS = [
  'bouton "OK" avec description "D1 {nom}"',
  'progression mesure avec maximum 100 et description "D2 {mesure}"',
  'icone "panier" avec description "D3 {nom}"',
  'etoiles mesure avec description "D4 {nom}"',
  'compteur mesure avec description "D5 {nom}"',
  'code qr "https://exemple.org" avec description "D6 {nom}"',
  'vue web "https://exemple.org" avec description "D7 {nom}"',
  'image "https://exemple.org/a.png" avec description "D8 {nom}"',
];
const source = (elements = ELEMENTS, tete: string[] = []) => programme(...tete, 'page "accueil" :', '>variable mesure = 34', '>variable nom = "Images"', '>titre "Essai"', ...elements.map((l) => `>${l}`), '>pour chaque ligne_lue dans ["a", "b"] :', '>>bouton "Voir {ligne_lue}" avec description "D9 {ligne_lue}"');
const application = (texte = source()) => {
  const c = compiler(texte);
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return c.application!;
};
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' };
const tout = (f: Map<string, unknown>) => [...f].filter(([c, v]) => typeof v === 'string' && !c.endsWith('.map')).map(([, v]) => v).join('\n');
const CIBLES: [string, (a: never) => string][] = [
  ['web', (a) => tout(genererProjetMoteur(a, options))],
  ['site statique', (a) => tout(genererProjetStatique(a, options as never))],
  ['Apple', (a) => tout(genererProjetApple(a, options).fichiers)],
  ['Android', (a) => tout(genererProjetAndroid(a, options as never).fichiers)],
  ['Windows', (a) => tout(genererProjetWindows(a, options as never).fichiers)],
];

/** La vue web n'existe pas sur Windows : le compilateur le dit. */
const SANS: Record<string, number[]> = { Windows: [7] };

describe('une description avec des valeurs', () => {
  for (const [cible, code] of CIBLES) {
    it(`${cible} : aucune accolade ne reste`, () => {
      const texte = code(application() as never);
      for (let i = 1; i <= 9; i++) {
        if (SANS[cible]?.includes(i)) continue;
        const lignes = texte.split('\n').filter((l) => l.includes(`D${i} `));
        expect(lignes.length, `D${i}`).toBeGreaterThan(0);
        for (const l of lignes) expect(l, `D${i}`).not.toMatch(new RegExp(`D${i} (\\{|' ?[,)]|" ?[,)])`));
      }
    });
    it(`${cible} : avec deux langues aussi`, () => {
      const a = application(programme('langues :', '>francais', '>anglais', '', 'page "accueil" :', '>variable nom = "Images"', '>titre "Essai" en anglais "Try"', '>bouton "OK" en anglais "OK" avec description "Relancer {nom}" en anglais "Restart {nom}"'));
      const texte = code(a as never);
      expect(texte.includes('Restart ')).toBe(true);
      expect(/(Restart|Relancer) \{nom\}/.test(texte)).toBe(false);
    });
  }

  it('une description sans valeur ne change pas', () => {
    const a = application(source(['bouton "OK" avec description "Fixe"']));
    expect(JSON.stringify(a)).not.toContain('descriptionValeur":{"type":"texte","parties":[{"texte":"Fixe"}');
  });

  it('les étoiles et le compteur : la description nomme, la valeur se lit aussi', () => {
    const a = () => application(source(['etoiles mesure avec description "Avis du public"', 'compteur mesure avec description "Places"'])) as never;
    const [apple, android] = [tout(genererProjetApple(a(), options).fichiers), tout(genererProjetAndroid(a(), options as never).fichiers)];
    expect(apple).toMatch(/EtoilesHumalis\([^\n]*description: "Avis du public"\)/);
    expect(apple).toMatch(/struct EtoilesHumalis[\s\S]*?\.accessibilityLabel\(description \?\? lue\)\s*\.accessibilityValue\(description == nil \? "" : lue\)/);
    expect(apple).toContain('.accessibilityLabel(description ?? "Quantité").accessibilityValue(formaterNombre(valeur))');
    expect(android).toMatch(/contentDescription = "Avis du public"; stateDescription = formaterNombre\([^\n]*\) \+ " sur 5"/);
    expect(android).toMatch(/contentDescription = "Places"; stateDescription = texte\(/);
  });

  it('la description d’une fenêtre s’écrit sous son titre, sur Windows comme ailleurs', () => {
    const a = () => application(source(['bouton "Ouvrir"', 'quand l\'utilisateur clique sur "Ouvrir" :', '>montrer "Détails"', 'fenetre "Détails" avec description "Tout savoir" :', '>texte "x"'])) as never;
    for (const [cible, code] of CIBLES) expect(code(a()).includes('Tout savoir'), cible).toBe(true);
    expect(tout(genererProjetWindows(a(), options as never).fichiers)).toMatch(/Fenetre\("[^"]+", "Détails", [^\n]*/);
  });

  it('une fenêtre, dont le titre et la description sont fixes, le dit', () => {
    expect(erreurs(source(['bouton "Ouvrir"', 'quand l\'utilisateur clique sur "Ouvrir" :', '>montrer "Détails"', 'fenetre "Détails" avec description "Sur {nom}" :', '>texte "x"'])).join('\n')).toMatch(/la description d’une fenêtre ne lit pas de valeur/);
  });

  it('une valeur inconnue est refusée', () => {
    for (const element of ['bouton "OK" avec description "Relancer {nomm}"', 'progression mesure avec maximum 100 et description "{mesur}"']) expect(erreurs(source([element])).join('\n'), element).toMatch(/nomm|mesur/);
  });
});
