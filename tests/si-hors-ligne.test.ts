import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { programme } from './analyse/aide.js';
import { atelier, serveurCoupe, type ServeurCoupe } from './aide-serveur-coupe.js';
import { pageJouable } from './aide-page-web.js';
import { atelierHorsLigne } from './aide-si-hors-ligne.js';

const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);
const GARDEES = "pages gardees sur l'appareil";

describe('« si hors ligne » et « derniere lecture »', () => {
  it('s’écrivent dans une page, un calcul, un texte, avec « sinon », « et » et « ou »', () => {
    expect(erreurs(programme(GARDEES, '', 'variable ouvert = vrai avec partagee', '', 'page "accueil" :', '>titre "A"',
      '>si hors ligne :', '>>si derniere lecture est rien :', '>>>texte "Hors ligne"', '>>sinon :', '>>>texte "Hors ligne, lu à {heure de derniere lecture}"', '>sinon :', '>>texte "En ligne"',
      '>si hors ligne et ouvert :', '>>texte "Les deux"', '>si ouvert ou hors ligne :', '>>texte "L\'un"',
      '>calcul etat = "Hors ligne" si hors ligne sinon "En ligne"', '>texte etat', '>bloc avec style "gris" si hors ligne :', '>>texte "x"',
      '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>si hors ligne :', '>>>afficher "Plus tard"'))).toEqual([]);
  });
  it('sans « pages gardees sur l’appareil », l’erreur dit quoi ajouter', () => {
    expect(erreurs(programme('page "accueil" :', '>titre "A"', '>si hors ligne :', '>>texte "x"'))).toEqual([expect.stringMatching(/^3 : « hors ligne » .*« pages gardees sur l'appareil »/)]);
    expect(erreurs(programme('page "accueil" :', '>titre "A"', '>si derniere lecture est rien :', '>>texte "x"'))).toEqual([expect.stringMatching(/^3 : « derniere lecture » .*« pages gardees sur l'appareil »/)]);
  });
  it('dans un programme en ligne de commande, l’erreur le dit', () => {
    expect(erreurs(programme(GARDEES, '', 'programme :', '>si hors ligne :', '>>afficher "x"'))).toEqual([expect.stringMatching(/^4 : « hors ligne » se lit dans une page/)]);
  });
  it('ne changent rien à « hors ligne » au bout d’un envoi, ni aux noms de la personne', () => {
    expect(erreurs(atelier('https://api.exemple.fr'))).toEqual([]);
    expect(erreurs(programme('page "accueil" :', '>titre "A"', '>variable lecture = "x"', '>variable derniere = "y"', '>si derniere est "y" :', '>>texte lecture'))).toEqual([]);
  });
});

const options = { nom: 'Essai', source: 'a.humalis', adresse: 'http://localhost' } as never;
const tout = (fichiers: Map<string, unknown>) => [...fichiers].filter(([n]) => /\.(js|swift|kt|cs)$/.test(n)).map(([, c]) => String(c)).join('\n');
const PRODUIRE = {
  web: (s: string) => tout(genererProjetMoteur(pourLaCible(compiler(s).application!, 'web'), options)),
  apple: (s: string) => tout(genererProjetApple(pourLaCible(compiler(s).application!, 'apple'), options).fichiers),
  android: (s: string) => tout(genererProjetAndroid(pourLaCible(compiler(s).application!, 'android'), options).fichiers),
  windows: (s: string) => tout(genererProjetWindows(pourLaCible(compiler(s).application!, 'windows'), options).fichiers),
};
describe.each(Object.entries(PRODUIRE))('sur %s', (cible, produire) => {
  it('la page lit l’état affiché, et le message automatique ne se montre plus', () => {
    const avec = produire(atelierHorsLigne('https://api.exemple.fr')), sans = produire(atelier('https://api.exemple.fr'));
    expect(avec).toMatch({ web: /horsLigne\(\)/, apple: /HorsLigneHumalis\.commun\.oui/, android: /HorsLigneHumalis\.oui/, windows: /HorsLigneHumalis\.Oui/ }[cible]!);
    expect(avec).toMatch({ web: /derniereLecture\(\)/, apple: /HorsLigneHumalis\.commun\.derniereLecture/, android: /HorsLigneHumalis\.derniereLecture/, windows: /HorsLigneHumalis\.DerniereLecture/ }[cible]!);
    // Le programme le dit à sa façon : la phrase automatique ne part plus sur une coupure.
    expect(avec).toMatch(/Dit par le programme/);
    expect(sans).not.toMatch(/Dit par le programme|HorsLigneHumalis/);
  });
});

describe('dans la vraie page, devant un vrai serveur', () => {
  let s: ServeurCoupe;
  const vrai = globalThis.fetch;
  beforeEach(async () => { s = await serveurCoupe(); vi.stubGlobal('navigator', { onLine: true }); });
  afterEach(async () => { vi.unstubAllGlobals(); globalThis.fetch = vrai; await s.couper().catch(() => {}); });
  it('dit l’heure de la dernière lecture pendant la coupure, sans autre message, puis se tait au retour', async () => {
    const p = await pageJouable(atelierHorsLigne(s.base), () => ({}), 'accueil', undefined, { cookie: () => 'qui=ada', garde: new Map() });
    const etat = async () => { await p.jouer('quandCliqueEtat'); return p.valeur('suite'); };
    expect(await etat()).toBe('en ligne, jamais lu');
    await p.preparer();
    await p.charger();
    expect(await etat()).toMatch(/^en ligne, lu à \d\d:\d\d$/);
    const lue = (await etat() as string).slice(-5);
    await s.couper();
    await p.charger();
    expect(p.messages).toEqual([]);
    expect(await etat()).toBe(`hors ligne, lu à ${lue}`);
    await s.rallumer();
    await vi.waitFor(async () => expect(await etat()).toMatch(/^en ligne/), { timeout: 12_000, interval: 200 });
  }, 30_000);
});
