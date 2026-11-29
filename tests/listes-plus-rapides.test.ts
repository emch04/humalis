import { describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique, LISTES_JS } from '../src/cibles/statique/projet.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { trierNombres } from '../src/cibles/web/valeurs.js';
import { programme } from './analyse/aide.js';

// Le code produit plus rapide, sans rien changer à ce que fait un programme (bancs/RAPPORT.md, pistes 1 et 2) :
// « trier » une liste de nombres passe par un tableau typé, et une position qu'on sait dans la liste se lit directement.

const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};

const cibles = [
  ['moteur', (source: string) => genererProjetMoteur(application(source), { nom: 'a', source: 'a.humalis' }).get('src/humalis/fonctions.js')!],
  ['statique', (source: string) => genererProjetStatique(application(source), { nom: 'a', source: 'a.humalis' }).get('fonctions.js')!],
] as const;

/** Les fonctions produites, exécutées avec les outils des listes de humalis.js. */
function executer(fonctionsJs: string): Record<string, (...a: unknown[]) => unknown> {
  const sansImports = fonctionsJs.replace(/^import .*$/gm, '').replace(/^export /gm, '');
  const noms = [...sansImports.matchAll(/^function (\w+)\(/gm)].map((m) => m[1]);
  return new Function(`${LISTES_JS}\n${sansImports}\nreturn { ${noms.join(', ')} };`)();
}

/** Le corps d'une fonction produite, de « function nom( » à la suivante. */
const corpsDe = (code: string, nom: string) => {
  const debut = code.indexOf(`function ${nom}(`);
  const suite = code.slice(debut + 1).search(/\n(export )?function /);
  return code.slice(debut, suite === -1 ? undefined : debut + 1 + suite);
};

// ─── Piste 2 : les positions sûres ───────────────────────────────────────────

const PRODUITS = programme(
  '# Le produit d’une matrice par un vecteur, comme dans spectral-norm.',
  'fonction produit avec u :',
  '>variable n = nombre de u',
  '>variable v = liste de n fois 0',
  '>pour chaque i de 1 a n :',
  '>>variable somme = 0',
  '>>pour chaque j de 1 a nombre de u :',
  '>>>changer somme par somme + element j de u / (i + j)',
  '>>changer element i de v par somme',
  '>rendre v',
  '',
  'fonction somme_de avec l :',
  '>variable total = 0',
  '>pour chaque i de 1 a nombre de l :',
  '>>changer total par total + element i de l',
  '>rendre total',
  '',
  '# Les cas où la position reste vérifiée.',
  'fonction borne_fixe avec l :',
  '>variable total = 0',
  '>pour chaque i de 1 a 3 :',
  '>>changer total par total + element i de l',
  '>rendre total',
  '',
  'fonction taille_changee avec l :',
  '>variable n = nombre de l',
  '>changer n par n + 1',
  '>variable total = 0',
  '>pour chaque i de 1 a n :',
  '>>changer total par total + element i de l',
  '>rendre total',
  '',
  'fonction liste_qui_grandit avec l :',
  '>variable total = 0',
  '>pour chaque i de 1 a nombre de l :',
  '>>ajouter 1 à l',
  '>>changer total par total + element i de l',
  '>rendre total',
  '',
  'fonction liste_remplacee avec l :',
  '>variable total = 0',
  '>pour chaque i de 1 a nombre de l :',
  '>>changer l par [1]',
  '>>changer total par total + element i de l',
  '>rendre total',
  '',
  'fonction copie_qui_grandit avec l :',
  '>variable m = l',
  '>ajouter 5 à m',
  '>variable total = 0',
  '>pour chaque i de 1 a nombre de m :',
  '>>changer total par total + element i de l',
  '>rendre total',
  '',
  'fonction depuis_zero avec l :',
  '>variable total = 0',
  '>pour chaque i de 0 a nombre de l :',
  '>>changer total par total + element i de l',
  '>rendre total',
  '',
  'fonction autre_liste avec l et m :',
  '>variable total = 0',
  '>pour chaque i de 1 a nombre de m :',
  '>>changer total par total + element i de l',
  '>rendre total',
  '',
  'fonction position_decalee avec l :',
  '>variable total = 0',
  '>pour chaque i de 1 a nombre de l :',
  '>>changer total par total + element (i + 1) de l',
  '>rendre total',
  '',
  'fonction boucle_interieure avec l :',
  '>variable total = 0',
  '>pour chaque i de 1 a nombre de l :',
  '>>pour chaque k de 1 a i + 1 :',
  '>>>changer total par total + element k de l',
  '>rendre total',
  '',
  'page "accueil" :',
  '>titre "Accueil"',
  '>variable notes = [12, 15, 9]',
  '>variable total = 0',
  '>bouton "Additionner"',
  '>quand l\'utilisateur clique sur "Additionner" :',
  '>>pour chaque i de 1 a nombre de notes :',
  '>>>changer total par total + element i de notes',
  '>texte "{total}"',
);

describe('les positions sûres, lues sans vérification', () => {
  for (const [cible, fonctionsDe] of cibles) {
    it(`${cible} : « pour chaque i de 1 a nombre de l » lit et écrit directement, et le résultat ne change pas`, () => {
      const code = fonctionsDe(PRODUITS);
      const produit = corpsDe(code, 'produit');
      expect(produit).toContain('u[j - 1]');
      expect(produit).toContain('v[i - 1] = somme;');
      expect(produit).not.toContain('elementHumalis');
      expect(corpsDe(code, 'sommeDe')).toContain('l[i - 1]');
      const { produit: f, sommeDe } = executer(code);
      const u = [3, 1, 4, 1, 5];
      const attendu = u.map((_, i) => u.reduce((s, x, j) => s + x / (i + 1 + j + 1), 0));
      expect(f(u)).toEqual(attendu);
      expect(u).toEqual([3, 1, 4, 1, 5]);
      expect(sommeDe([1, 2, 3.5])).toBe(6.5);
      expect(sommeDe([])).toBe(0);
    });

    it(`${cible} : ailleurs, la position reste vérifiée, avec l'erreur qui dit pourquoi`, () => {
      const code = fonctionsDe(PRODUITS);
      for (const nom of ['borneFixe', 'tailleChangee', 'listeQuiGrandit', 'listeRemplacee', 'copieQuiGrandit', 'depuisZero', 'autreListe', 'positionDecalee', 'boucleInterieure']) {
        expect(corpsDe(code, nom), nom).toContain('elementHumalis(');
      }
      const f = executer(code);
      expect(() => f.borneFixe([1, 2])).toThrow('« element 3 de … » : la liste a 2 éléments, de la position 1 à 2.');
      expect(() => f.tailleChangee([1, 2])).toThrow('« element 3 de … »');
      expect(f.listeQuiGrandit([1, 2])).toBe(3);
      expect(() => f.listeRemplacee([4, 5])).toThrow('« element 2 de … » : la liste a 1 élément');
      expect(() => f.copieQuiGrandit([1, 2])).toThrow('« element 3 de … »');
      expect(() => f.depuisZero([1])).toThrow('« element 0 de … »');
      expect(() => f.autreListe([1], [1, 2])).toThrow('« element 2 de … »');
      expect(() => f.positionDecalee([1, 2])).toThrow('« element 3 de … »');
      expect(() => f.boucleInterieure([1, 2])).toThrow('« element 3 de … »');
    });
  }

  it('moteur : la boucle d’une page garde sa vérification', () => {
    const projet = genererProjetMoteur(application(PRODUITS), { nom: 'a', source: 'a.humalis' });
    const page = [...projet].find(([chemin]) => /couches\/accueil\.js$/.test(chemin))?.[1] ?? '';
    expect(page).toContain('elementHumalis(i, ');
  });

  it('React : les fonctions lisent directement une position sûre (en TypeScript)', () => {
    const fonctions = genererProjetWeb(application(PRODUITS), { nom: 'a' }).get('src/humalis/fonctions.ts')!;
    expect(corpsDe(fonctions, 'produit')).toContain('u[j - 1]');
    expect(corpsDe(fonctions, 'borneFixe')).toContain('elementHumalis(i, l)');
  });
});

// ─── Piste 1 : trier des nombres avec un tableau typé ───────────────────────

const TRIS = programme(
  'fonction croissant avec l :',
  '>rendre trier l',
  '',
  'fonction decroissant avec l :',
  '>rendre trier l decroissant',
  '',
  'page "accueil" :',
  '>titre "Accueil"',
  '>variable notes = [12, 9, 15, 9.5]',
  '>variable noms = ["Zoé", "Émile", "Anna"]',
  '>variable produits = [fiche avec nom "Livre" et prix 12, fiche avec nom "Stylo" et prix 2]',
  '>calcul triees = trier notes',
  '>calcul inverses = trier notes decroissant',
  '>calcul alphabetique = trier noms',
  '>calcul moins_chers = trier produits par prix',
  '>texte "{premier de triees} {premier de inverses} {premier de alphabetique}"',
  '>pour chaque p dans moins_chers :',
  '>>texte "{p.nom}"',
);

/** Le tri d'avant, celui que trierNombresHumalis doit rendre à l'identique. */
const avant = (l: unknown[], decroissant: boolean) => [...l].sort(decroissant ? (x, y) => (y as number) - (x as number) : (x, y) => (x as number) - (y as number));

/** Des listes à pièges : entiers, grands entiers, virgules, infinis, NaN, -0, textes, rien, mélanges. */
function listesAEssayer(): unknown[][] {
  let graine = 12345;
  const hasard = () => ((graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648);
  return [
    [],
    [7],
    [3, 1, 2],
    [5, 5, 5, 1],
    [-3, 2, -1, 0, 2 ** 31 - 1, -(2 ** 31)],
    [2 ** 31, 1, 2 ** 40, -(2 ** 31) - 1],
    [1.5, 1, 0.25, -2.75, 1e-300, 1e300],
    [Infinity, -Infinity, 0, 3],
    [Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER, Number.MAX_VALUE, Number.MIN_VALUE],
    [0, -0, 1, -0, 0],
    [-0, 3, 0.5],
    [3, NaN, 1, 2],
    [NaN, NaN],
    ['10', '9', '1'],
    [10, '9', 1],
    [3, undefined, 1],
    [3, null, 1],
    [true, 0, 2],
    Array.from({ length: 2000 }, () => Math.floor(hasard() * 1000)),
    Array.from({ length: 2000 }, () => (hasard() - 0.5) * 1e6),
    Array.from({ length: 2000 }, () => Math.floor((hasard() - 0.5) * 2 ** 33)),
  ];
}

const identiques = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

describe('trier une liste de nombres avec un tableau typé', () => {
  it('le code produit appelle trierNombresHumalis pour des nombres sans champ, et garde le comparateur ailleurs', () => {
    const code = genererProjetMoteur(application(TRIS), { nom: 'a', source: 'a.humalis' });
    const fonctions = code.get('src/humalis/fonctions.js')!;
    expect(fonctions).toContain('return trierNombresHumalis(l);');
    expect(fonctions).toContain('return trierNombresHumalis(l, true);');
    const page = [...code].find(([chemin]) => /couches\/accueil\.js$/.test(chemin))?.[1] ?? '';
    expect(page).toContain('trierNombresHumalis(notes.v)');
    expect(page).toContain('trierNombresHumalis(notes.v, true)');
    expect(page).toContain(".localeCompare(y, 'fr')");
    expect(page).toContain('x.prix - y.prix');
  });

  it('React : l’outil est écrit dans humalis/outils.ts et importé', () => {
    const projet = genererProjetWeb(application(TRIS), { nom: 'a' });
    expect(projet.get('src/humalis/outils.ts')).toContain('export function trierNombresHumalis<T = any>(liste: T[], decroissant = false): T[]');
    expect(projet.get('src/humalis/fonctions.ts')).toContain('trierNombresHumalis');
    expect(projet.get('src/humalis/fonctions.ts')).toMatch(/import \{[^}]*trierNombresHumalis[^}]*\} from '\.\/outils';/);
  });

  for (const [cible, fonctionsDe] of cibles) {
    it(`${cible} : exactement le même résultat que le tri d'avant, NaN, -0 et textes compris`, () => {
      const { croissant, decroissant } = executer(fonctionsDe(TRIS));
      for (const liste of listesAEssayer()) {
        const copie = liste.slice();
        expect(identiques(croissant(liste) as unknown[], avant(liste, false)), JSON.stringify(liste.slice(0, 8))).toBe(true);
        expect(identiques(decroissant(liste) as unknown[], avant(liste, true)), JSON.stringify(liste.slice(0, 8))).toBe(true);
        expect(identiques(liste, copie)).toBe(true);
      }
    });
  }

  it('le HTML calculé à la compilation trie de la même façon', () => {
    for (const liste of listesAEssayer()) {
      expect(identiques(trierNombres(liste, false), avant(liste, false))).toBe(true);
      expect(identiques(trierNombres(liste, true), avant(liste, true))).toBe(true);
    }
    const html = genererProjetStatique(application(TRIS), { nom: 'a', source: 'a.humalis' }).get('index.html')!;
    expect(html).toContain('9 15 Anna');
  });

  it('les trous d’une liste deviennent « undefined », à la fin, comme avant', () => {
    const { croissant } = executer(cibles[0][1](TRIS));
    // eslint-disable-next-line no-sparse-arrays
    const trouee = [3, , 1];
    expect(identiques(croissant(trouee) as unknown[], avant(trouee, false))).toBe(true);
  });
});

// ─── React : le TypeScript produit passe en mode strict (le projet React est en « strict: true ») ──────────

describe('React : les listes lues par position passent TypeScript strict', () => {
  it('une liste de type inconnu (paramètre d’une fonction jamais appelée) et une liste vide qui se remplit', () => {
    const source = programme(
      'fonction plus_petit_d_abord avec l :',
      '>variable source = l',
      '>variable n = nombre de source',
      '>si n est superieur ou egal a 2 et element 2 de source est inferieur a element 1 de source :',
      '>>variable premier = element 1 de source',
      '>>changer element 1 de source par element 2 de source',
      '>>changer element 2 de source par premier',
      '>rendre trier source',
      '',
      'fonction pairs_jusqua avec limite :',
      '>variable trouves = []',
      '>pour chaque n de 1 a limite :',
      '>>si reste de n par 2 est egal a 0 :',
      '>>>ajouter n à trouves',
      '>retirer 2 de trouves',
      '>rendre trouves',
      '',
      'page "accueil" :',
      '>titre "Accueil"',
    );
    const projet = genererProjetWeb(application(source), { nom: 'a' });
    const fonctions = projet.get('src/humalis/fonctions.ts')!;
    expect(fonctions).toContain('let trouves: number[] = [];');
    expect(projet.get('src/humalis/outils.ts')).toContain('export function elementHumalis<T = any>(position: number, liste: T[]): T {');
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-strict-'));
    try {
      writeFileSync(join(dossier, 'fonctions.ts'), fonctions);
      writeFileSync(join(dossier, 'outils.ts'), projet.get('src/humalis/outils.ts')!);
      const tsc = join(process.cwd(), 'node_modules', '.bin', 'tsc');
      const options = ['--ignoreConfig', '--noEmit', '--strict', '--target', 'es2022', '--module', 'esnext', '--moduleResolution', 'bundler', '--lib', 'es2022,dom'];
      const r = spawnSync(tsc, [...options, join(dossier, 'fonctions.ts')], { encoding: 'utf8' });
      expect(r.stdout + r.stderr).toBe('');
      expect(r.status).toBe(0);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);
});
