import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique, LISTES_JS } from '../src/cibles/statique/projet.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { elementHumalis, nombreHumalis } from '../src/cibles/serveur/valeurs-serveur.js';
import { programme, erreurs } from './analyse/aide.js';

// « element 2 de notes », « changer element 2 de notes par … », « liste de 3 fois 0 », « racine de x »,
// « reste de a par b », « quotient de a par b » ; dans une fonction, « pour chaque n de 1 a fin » n'a pas de plafond
// et une liste à elle change sur place.
const CALCULS = programme(
  '# Le tri fusion ascendant : deux passes par tour, de « source » vers « but » puis l’inverse.',
  'fonction tri_fusion avec nombres :',
  '>variable n = nombre de nombres',
  '>variable source = nombres',
  '>variable but = liste de n fois 0',
  '>variable largeur = 1',
  '>tant que largeur est inferieur a n :',
  '>>variable debut = 1',
  '>>tant que debut est inferieur ou egal a n :',
  '>>>variable milieu = debut + largeur',
  '>>>si milieu est superieur a n + 1 :',
  '>>>>changer milieu par n + 1',
  '>>>variable fin = debut + 2 * largeur',
  '>>>si fin est superieur a n + 1 :',
  '>>>>changer fin par n + 1',
  '>>>variable i = debut',
  '>>>variable j = milieu',
  '>>>variable k = debut',
  '>>>tant que k est inferieur a fin :',
  '>>>>si j est superieur ou egal a fin ou (i est inferieur a milieu et element i de source est inferieur ou egal a element j de source) :',
  '>>>>>changer element k de but par element i de source',
  '>>>>>changer i par i + 1',
  '>>>>sinon :',
  '>>>>>changer element k de but par element j de source',
  '>>>>>changer j par j + 1',
  '>>>>changer k par k + 1',
  '>>>changer debut par fin',
  '>>changer largeur par largeur * 2',
  '>>si largeur est superieur ou egal a n :',
  '>>>rendre but',
  '>>changer debut par 1',
  '>>tant que debut est inferieur ou egal a n :',
  '>>>variable milieu = debut + largeur',
  '>>>si milieu est superieur a n + 1 :',
  '>>>>changer milieu par n + 1',
  '>>>variable fin = debut + 2 * largeur',
  '>>>si fin est superieur a n + 1 :',
  '>>>>changer fin par n + 1',
  '>>>variable i = debut',
  '>>>variable j = milieu',
  '>>>variable k = debut',
  '>>>tant que k est inferieur a fin :',
  '>>>>si j est superieur ou egal a fin ou (i est inferieur a milieu et element i de but est inferieur ou egal a element j de but) :',
  '>>>>>changer element k de source par element i de but',
  '>>>>>changer i par i + 1',
  '>>>>sinon :',
  '>>>>>changer element k de source par element j de but',
  '>>>>>changer j par j + 1',
  '>>>>changer k par k + 1',
  '>>>changer debut par fin',
  '>>changer largeur par largeur * 2',
  '>rendre source',
  '',
  'fonction carres avec n :',
  '>variable resultat = []',
  '>pour chaque i de 1 a n :',
  '>>ajouter i * i à resultat',
  '>rendre resultat',
  '',
  'fonction gardee_puis_changee :',
  '>variable l = [1, 2]',
  '>variable gardee = l',
  '>ajouter 3 à l',
  '>changer element 1 de l par 9',
  '>rendre fiche avec gardee gardee et l l',
  '',
  'fonction mesures avec x et y :',
  '>rendre [racine de x, reste de x par y, quotient de x par y, reste de -7 par 2, quotient de -7 par 2]',
  '',
  'fonction lire avec l et position :',
  '>rendre element position de l',
  '',
  'page "accueil" :',
  '>titre "Accueil"',
  '>variable notes = [12, 15, 9]',
  '>variable reste = 4',
  '>calcul deuxieme = element 2 de notes',
  '>calcul zeros = liste de 3 fois 0',
  '>texte "{deuxieme} {nombre de zeros} {reste}"',
  '>bouton "Changer"',
  '>quand l\'utilisateur clique sur "Changer" :',
  '>>changer element 1 de notes par 18',
  '>pour chaque element dans notes :',
  '>>texte "{element}"',
);

const application = () => {
  const r = compiler(CALCULS);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};

/** Les fonctions produites, exécutées avec les outils des listes (ceux de humalis.js et de humalis/outils.js). */
function executer(fonctionsJs: string): Record<string, (...a: unknown[]) => unknown> {
  const sansImports = fonctionsJs.replace(/^import .*$/gm, '').replace(/^export /gm, '');
  const noms = [...sansImports.matchAll(/^function (\w+)\(/gm)].map((m) => m[1]);
  return new Function(`${LISTES_JS}\n${sansImports}\nreturn { ${noms.join(', ')} };`)();
}

describe('listes par position et calculs sur les nombres — l’analyse', () => {
  it('accepte les nouvelles tournures, et « reste », « liste », « element » restent des noms ordinaires', () => {
    expect(erreurs(CALCULS)).toEqual([]);
  });

  it('dit pourquoi une position ou un nombre ne convient pas', () => {
    const page = (...lignes: string[]) => programme('page "a" :', '>titre "A"', '>variable notes = [1, 2]', ...lignes.map((l) => `>${l}`));
    expect(erreurs(page('calcul x = element "un" de notes', 'texte "{x}"'))).toEqual(['4 : « element … de » attend une position en nombre (element 1 de nombres) ; cette valeur est un texte.']);
    expect(erreurs(page('calcul x = element 0 de notes', 'texte "{x}"'))).toEqual(['4 : « element 0 de » : la position est un nombre entier, à partir de 1 (element 1 de nombres est le premier).']);
    expect(erreurs(page('calcul x = liste de 2,5 fois 0', 'texte "{nombre de x}"'))).toEqual(['4 : « liste de 2.5 fois » : le nombre d\'éléments est un entier, zéro ou plus.']);
    expect(erreurs(page('calcul x = quotient de 7 par 0', 'texte "{x}"'))).toEqual(['4 : « quotient de … par 0 » : on ne divise pas par zéro.']);
    expect(erreurs(page('calcul x = racine de -4', 'texte "{x}"'))).toEqual(['4 : « racine de -4 » : un nombre négatif n\'a pas de racine.']);
  });
});

describe('listes par position et calculs sur les nombres — exécutés pour de vrai', () => {
  for (const [cible, fonctionsDe] of [
    ['moteur', () => genererProjetMoteur(application(), { nom: 'a', source: 'a.humalis' }).get('src/humalis/fonctions.js')!],
    ['statique', () => genererProjetStatique(application(), { nom: 'a', source: 'a.humalis' }).get('fonctions.js')!],
  ] as const) {
    it(`${cible} : le tri fusion écrit en Humalis trie, et la liste reçue ne bouge pas`, () => {
      const { triFusion } = executer(fonctionsDe());
      let graine = 7;
      for (const n of [0, 1, 2, 3, 7, 8, 9, 100, 1000]) {
        const liste = Array.from({ length: n }, () => (graine = (graine * 1103515245 + 12345) % 2147483648) % 1000);
        const avant = liste.slice();
        expect(triFusion(liste)).toEqual(avant.slice().sort((a, b) => a - b));
        expect(liste).toEqual(avant);
      }
    });

    it(`${cible} : « pour chaque n de 1 a fin » n'a pas de plafond dans une fonction, et « ajouter » remplit sur place`, () => {
      const code = fonctionsDe();
      expect(code).toContain('resultat.push(');
      expect(code).not.toContain('Math.min(10000');
      const { carres } = executer(code);
      const liste = carres(20_000) as number[];
      expect(liste).toHaveLength(20_000);
      expect(liste[19_999]).toBe(400_000_000);
    });

    it(`${cible} : une autre variable ne voit pas les changements faits sur place`, () => {
      const { gardeeEtChangee, gardeePuisChangee } = executer(fonctionsDe()) as Record<string, (...a: unknown[]) => unknown>;
      expect((gardeePuisChangee ?? gardeeEtChangee)()).toEqual({ gardee: [1, 2], l: [9, 2, 3] });
    });

    it(`${cible} : racine, reste et quotient ; une position hors de la liste dit pourquoi`, () => {
      const { mesures, lire } = executer(fonctionsDe());
      expect(mesures(17, 5)).toEqual([Math.sqrt(17), 2, 3, -1, -3]);
      expect(lire([4, 5, 6], 3)).toBe(6);
      expect(() => lire([4, 5, 6], 4)).toThrow('« element 4 de … » : la liste a 3 éléments, de la position 1 à 3.');
      expect(() => lire([], 1)).toThrow('la liste est vide');
      expect(() => lire([4], 1.5)).toThrow('la position est un nombre entier');
      expect(() => mesures(17, 0)).toThrow('on ne divise pas par zéro');
      expect(() => mesures(-1, 2)).toThrow('un nombre négatif n\'a pas de racine');
    });
  }

  it('moteur : dans une page, « changer element … de » donne une nouvelle liste, et la boucle de la page garde son plafond', () => {
    const fichiers = genererProjetMoteur(application(), { nom: 'a', source: 'a.humalis' });
    const page = [...fichiers].filter(([nom]) => nom.endsWith('.js') && nom.includes('accueil')).map(([, code]) => code).join('\n');
    expect(page).toMatch(/notes\.v = avecElementHumalis\(notes\.v, 1, 18\)|= avecElementHumalis\(/);
    expect(page).toContain('elementHumalis(2, ');
    expect(page).toContain('listeHumalis(3, 0)');
  });

  it('serveur : element et les calculs sur les nombres', () => {
    expect(elementHumalis(2, ['a', 'b'])).toBe('b');
    expect(() => elementHumalis(3, ['a', 'b'])).toThrow('« element 3 de … » : la liste a 2 éléments, de la position 1 à 2.');
    expect(nombreHumalis('racine', 9)).toBe(3);
    expect(nombreHumalis('reste', -7, 2)).toBe(-1);
    expect(nombreHumalis('quotient', -7, 2)).toBe(-3);
    expect(() => nombreHumalis('quotient', 1, 0)).toThrow('on ne divise pas par zéro');
  });

  it('serveur : une tâche lit une position et calcule une racine', () => {
    const source = programme(
      'serveur "mesures" :',
      '>donnee mesure :',
      '>>valeur : nombre',
      '>route "mesures" :',
      '>>tout le monde peut lire mesure',
      '>>seul admin peut modifier mesure',
      '>tous les jours a 4 h :',
      '>>calcul cote = racine de (element 2 de [4, 9, 16])',
      '>>creer mesure avec valeur = reste de cote par 2',
      '',
      'page "accueil" :',
      '>titre "Accueil"',
    );
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = [...genererProjetServeur(r.application!.serveurs[0], { nom: 'mesures', source: 'mesures.humalis' }).values()].join('\n');
    expect(code).toContain('nombreHumalis("racine", elementHumalis(2, [4, 9, 16]))');
    expect(code).toContain('nombreHumalis("reste", ');
    expect(code).toContain('export const elementHumalis');
  });
});

describe('listes par position et calculs sur les nombres — les autres cibles', () => {
  it('React : les outils sont écrits et importés', () => {
    const fichiers = genererProjetWeb(application(), { nom: 'a', adresse: 'https://a.cd', source: 'a.humalis' });
    const fonctions = fichiers.get('src/humalis/fonctions.ts')!;
    expect(fonctions).toContain("import { elementHumalis, avecElementHumalis, listeHumalis, racineHumalis, resteHumalis, quotientHumalis } from './outils';");
    expect(fonctions).toMatch(/for \(let i = 1, i\$fin = Math\.floor\(n\); i <= i\$fin; i\+\+\)/);
    expect(fichiers.get('src/humalis/outils.ts')).toContain('export function elementHumalis<T = any>(position: number, liste: T[]): T {');
  });

  // L'exemple du dépôt appelle ses fonctions avec des listes de nombres : les listes y sont typées ([Double]).
  const exemple = () => compiler(readFileSync(new URL('../exemples/listes-et-nombres.humalis', import.meta.url), 'utf8')).application!;

  it('Apple : position, liste, calculs et boucle sans plafond en Swift', () => {
    const { fichiers, diagnostics } = genererProjetApple(exemple(), { nom: 'a', source: 'a.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = [...fichiers.values()].join('\n');
    // Dans une fonction qui transmet ses erreurs (« throws ») : les variantes qui lèvent, que « essayer » peut rattraper.
    expect(code).toContain('try changerElementHumalisEssai(&but, k, (try elementHumalisEssai(i, source)))');
    expect(code).toContain('for n in tousLesEntiers(2, limite) {');
    expect(code).toContain('func elementHumalis<T>(_ position: Double, _ liste: [T]) -> T {');
    // Après « return source », pas de « return [] » qui ne servirait jamais (les repères #sourceLocation ne comptent pas).
    expect(code).not.toMatch(/return source\n(\s*#sourceLocation\(\)\n)?\s*return \[\]/);
  });

  it('Apple : une liste de type inconnu (un paramètre sans appel) change aussi par position', () => {
    const { fichiers, diagnostics } = genererProjetApple(application(), { nom: 'a', source: 'a.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect([...fichiers.values()].join('\n')).toContain('try changerElementHumalisEssai(&source, k, ValeurHumalis((try elementHumalisEssai(i, but))))');
  });

  it('Android : sur place dans une fonction (ArrayList), boucle sans plafond', () => {
    const { fichiers } = genererProjetAndroid(exemple(), { nom: 'a', source: 'a.humalis' });
    const code = [...fichiers.values()].join('\n');
    expect(code).toContain('but = changerElementSurPlace(but, k, elementHumalis(i, source))');
    expect(code).toContain('for (n in tousLesEntiers(2.0, limite)) {');
    expect(code).toContain('trouves = ajouterSurPlace(trouves, n)');
    expect(code).toContain('fun elementHumalis(position: Any?, l: Any?): Any? {');
  });

  it('Windows : sur place dans une fonction, boucle sans plafond', () => {
    const { fichiers } = genererProjetWindows(exemple(), { nom: 'a', source: 'a.humalis' });
    const code = [...fichiers.values()].join('\n');
    expect(code).toContain('but = V.ChangerElementSurPlace(but, k, V.Element(i, source));');
    expect(code).toContain('in V.TousLesEntiers(2d, limite))');
    expect(code).toContain('public static object? Element(object? position, object? liste)');
  });
});
